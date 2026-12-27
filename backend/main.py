from contextlib import asynccontextmanager
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import shutil
import sys
import tempfile
from typing import Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.coaching import build_match_insights, get_focus_player
from backend.crawler import crawl_player_online
from backend.database import SessionLocal, get_db, init_db
from backend.external_stats import (
    ExternalStatsError,
    fetch_leetify_profile,
    fetch_steam_cs2_stats,
)
from backend.live_monitor import (
    crawl_and_scan_online_demos,
    live_monitor,
    send_discord_notification,
)
from backend.models import Match, MatchReplay, PlayerProfile, PlayerStat, RankBenchmark, SteamMatch
from backend.parser import (
    DEMOPARSER2_AVAILABLE,
    DemoParseError,
    parse_replay_file,
    update_crowdsourced_benchmarks,
)
from backend.seed import RANK_TIERS, STAT_KEYS, seed_database
from backend.steam_gcpd import scan_steam_personal_game_data
from backend.steam_sync import (
    SteamSyncError,
    decode_share_code,
    download_demo_from_url,
    get_demo_downloads_dir,
    sync_steam_matches,
)
from backend.watcher import watcher


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(title="CS2 Replay Coach API", version="1.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://lexkozd.github.io",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProfileCreatePayload(BaseModel):
    display_name: str
    steam_id: str = ""
    rank_tier: str = "10k-15k (Blue)"
    steam_auth_code: str = ""
    last_share_code: str = ""
    steam_api_key: str = ""
    steam_session_cookie: str = ""
    leetify_api_key: str = ""
    faceit_api_key: str = ""


class ProfileUpdatePayload(BaseModel):
    display_name: str | None = None
    steam_id: str | None = None
    rank_tier: str | None = None
    steam_auth_code: str | None = None
    last_share_code: str | None = None
    steam_api_key: str | None = None
    steam_session_cookie: str | None = None
    leetify_api_key: str | None = None
    faceit_api_key: str | None = None
    csstats_snapshot: dict[str, Any] | None = None


class WatcherConfigPayload(BaseModel):
    watch_dir: str = ""
    default_rank_tier: str = "10k-15k (Blue)"
    profile_id: int | None = None
    enabled: bool = False


class WatcherScanPayload(BaseModel):
    profile_id: int | None = None


class SteamMatchCreatePayload(BaseModel):
    profile_id: int
    share_code: str
    demo_url: str = ""


class SteamSyncPayload(BaseModel):
    profile_id: int
    steam_id: str = ""
    auth_code: str = ""
    last_share_code: str = ""
    api_key: str = ""


class SteamDownloadAnalyzePayload(BaseModel):
    profile_id: int
    demo_url: str
    rank_tier: str = ""
    steam_match_id: int | None = None
    analyze: bool = True


class SteamResolveShareCodePayload(BaseModel):
    profile_id: int
    steam_match_id: int | None = None
    share_code: str = ""
    download_and_analyze: bool = False


class ExternalLeetifyPayload(BaseModel):
    steam_id: str
    api_key: str


class ExternalSteamStatsPayload(BaseModel):
    steam_id: str
    api_key: str


class StatEngineCrawlPayload(BaseModel):
    query: str
    steam_api_key: str = ""
    steam_session_cookie: str = ""
    focus_player_name: str = ""
    leetify_api_key: str = ""


class SteamGcpdScanPayload(BaseModel):
    profile_id: int | None = None
    steam_id: str = ""
    steam_session_cookie: str = ""
    focus_player_name: str = ""
    html_content: str = ""


class CrawlDemosPayload(BaseModel):
    profile_id: int
    max_demos: int = 5
    extra_urls: list[str] = []
    rank_tier: str = ""


class LiveMonitorConfigPayload(BaseModel):
    enabled: bool = False
    profile_id: int | None = None
    interval_seconds: int = 60
    discord_webhook_url: str | None = None
    app_base_url: str | None = None


class LiveMonitorCheckPayload(BaseModel):
    profile_id: int | None = None


class TestWebhookPayload(BaseModel):
    discord_webhook_url: str
    app_base_url: str = "https://lexkozd.github.io/cs2-replay-coach/"


class MatchUpdatePayload(BaseModel):
    custom_label: str | None = None
    color_tag: str | None = None
    tags: list[str] | None = None
    notes: str | None = None
    is_favorite: bool | None = None
    rank_tier: str | None = None


def _parse_tags_json(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(t).strip() for t in parsed if str(t).strip()][:12]
    except Exception:
        pass
    return []


def _parse_csstats_json(raw: str | None) -> dict[str, Any] | None:
    if not raw:
        return None
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def _serialize_profile(db: Session, profile: PlayerProfile) -> dict[str, Any]:
    match_count = db.query(Match).filter(Match.profile_id == profile.id).count()
    return {
        "id": profile.id,
        "display_name": profile.display_name,
        "steam_id": profile.steam_id or "",
        "rank_tier": profile.rank_tier,
        "steam_auth_code": profile.steam_auth_code or "",
        "last_share_code": profile.last_share_code or "",
        "steam_api_key": profile.steam_api_key or "",
        "steam_session_cookie": profile.steam_session_cookie or "",
        "leetify_api_key": profile.leetify_api_key or "",
        "faceit_api_key": profile.faceit_api_key or "",
        "csstats_snapshot": _parse_csstats_json(profile.csstats_snapshot_json),
        "match_count": match_count,
        "created_at": profile.created_at.isoformat() if profile.created_at else None,
        "updated_at": profile.updated_at.isoformat() if profile.updated_at else None,
    }


def _serialize_player(p: PlayerStat) -> dict[str, Any]:
    return {
        "id": p.id,
        "steam_id": p.steam_id,
        "player_name": p.player_name,
        "team": p.team,
        "is_focus_player": p.is_focus_player,
        "adr": p.adr,
        "kast_pct": p.kast_pct,
        "hs_pct": p.hs_pct,
        "kd_ratio": p.kd_ratio,
        "opening_duel_win_pct": p.opening_duel_win_pct,
        "utility_damage_per_round": p.utility_damage_per_round,
        "flash_assists_per_match": p.flash_assists_per_match,
        "untraded_death_pct": p.untraded_death_pct,
        "kills": p.kills,
        "deaths": p.deaths,
        "assists": p.assists,
        "headshots": p.headshots,
        "total_damage": p.total_damage,
        "opening_kills": p.opening_kills,
        "opening_deaths": p.opening_deaths,
        "utility_damage": p.utility_damage,
        "enemies_flashed": p.enemies_flashed,
        "untraded_deaths": p.untraded_deaths,
    }


def _serialize_match_summary(db: Session, match: Match) -> dict[str, Any]:
    focus = get_focus_player(match)
    insights = build_match_insights(db, match)
    has_replay = db.query(MatchReplay.match_id).filter(MatchReplay.match_id == match.id).first() is not None
    has_dem_file = bool(match.dem_file_path and Path(match.dem_file_path).is_file())
    return {
        "id": match.id,
        "profile_id": match.profile_id,
        "filename": match.filename,
        "dem_file_path": match.dem_file_path or "",
        "has_dem_file": has_dem_file,
        "map_name": match.map_name,
        "played_at": match.played_at.isoformat() if match.played_at else None,
        "rank_tier": match.rank_tier,
        "score_team": match.score_team,
        "score_enemy": match.score_enemy,
        "result": match.result,
        "total_rounds": match.total_rounds,
        "source": match.source,
        "focus_player_name": focus.player_name if focus else "Unknown",
        "focus_player_steamid": match.focus_player_steamid,
        "player_count": len(match.player_stats),
        "has_replay": has_replay,
        "kills": focus.kills if focus else 0,
        "deaths": focus.deaths if focus else 0,
        "assists": focus.assists if focus else 0,
        "kd_ratio": focus.kd_ratio if focus else 0.0,
        "adr": focus.adr if focus else 0.0,
        "kast_pct": focus.kast_pct if focus else 0.0,
        "hs_pct": focus.hs_pct if focus else 0.0,
        "opening_duel_win_pct": focus.opening_duel_win_pct if focus else 50.0,
        "utility_damage_per_round": focus.utility_damage_per_round if focus else 0.0,
        "flash_assists_per_match": focus.flash_assists_per_match if focus else 0.0,
        "untraded_death_pct": focus.untraded_death_pct if focus else 50.0,
        "custom_label": match.custom_label or "",
        "color_tag": match.color_tag or "",
        "tags": _parse_tags_json(match.tags_json),
        "notes": match.notes or "",
        "is_favorite": bool(match.is_favorite),
        "overall_percentile": insights.get("overall_percentile", 50.0),
        "grade": insights.get("grade", "B"),
    }


def _serialize_steam_match(sm: SteamMatch) -> dict[str, Any]:
    launch_url = ""
    try:
        launch_url = decode_share_code(sm.share_code)["steam_launch_url"]
    except SteamSyncError:
        pass
    return {
        "id": sm.id,
        "profile_id": sm.profile_id,
        "share_code": sm.share_code,
        "match_id_decoded": sm.match_id_decoded or "",
        "outcome_id_decoded": sm.outcome_id_decoded or "",
        "token_decoded": sm.token_decoded or "",
        "status": sm.status,
        "demo_url": sm.demo_url or "",
        "linked_match_id": sm.linked_match_id,
        "steam_launch_url": launch_url,
        "discovered_at": sm.discovered_at.isoformat() if sm.discovered_at else None,
    }


def _save_parsed_match(
    db: Session,
    profile: PlayerProfile,
    filename: str,
    target_tier: str,
    parsed: dict[str, Any],
    source: str,
    dem_file_path: str | None = None,
) -> tuple[Match, int]:
    now = datetime.now(timezone.utc)
    match = Match(
        profile_id=profile.id,
        filename=filename,
        dem_file_path=dem_file_path,
        map_name=parsed["map_name"],
        played_at=now,
        rank_tier=target_tier,
        score_team=parsed["score_team"],
        score_enemy=parsed["score_enemy"],
        result=parsed["result"],
        total_rounds=parsed["total_rounds"],
        source=source,
        focus_player_steamid=parsed["focus_player_steamid"],
        created_at=now,
    )
    db.add(match)
    db.flush()

    stat_rows = [PlayerStat(match_id=match.id, **p) for p in parsed["players"]]
    db.add_all(stat_rows)

    replay_2d = parsed.get("replay_2d")
    if replay_2d:
        compressed = gzip.compress(json.dumps(replay_2d, separators=(",", ":")).encode("utf-8"))
        db.add(MatchReplay(match_id=match.id, replay_gzip=compressed))

    db.commit()
    db.refresh(match)

    peers_added = update_crowdsourced_benchmarks(db, target_tier, stat_rows)
    return match, peers_added


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "demoparser2_available": DEMOPARSER2_AVAILABLE,
        "crawler_available": True,
        "parser_engine": "node-demoparser2",
        "rank_tiers": RANK_TIERS,
    }


# ---------- Profiles ----------

@app.get("/api/profiles")
def list_profiles(db: Session = Depends(get_db)):
    profiles = db.query(PlayerProfile).order_by(PlayerProfile.created_at.asc(), PlayerProfile.id.asc()).all()
    return [_serialize_profile(db, p) for p in profiles]


def _extract_share_code(raw: str | None) -> str:
    text = (raw or "").strip()
    if not text:
        return ""
    import re
    m = re.search(
        r"CSGO-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}",
        text,
        re.IGNORECASE,
    )
    return m.group(0) if m else text


def _ensure_steam_match_row(db: Session, profile_id: int, raw_code: str | None) -> tuple[bool, dict[str, str] | None]:
    cleaned = _extract_share_code(raw_code)
    if not cleaned:
        return False, None
    try:
        decoded = decode_share_code(cleaned)
    except SteamSyncError:
        return False, None

    existing = (
        db.query(SteamMatch)
        .filter(
            SteamMatch.profile_id == profile_id,
            SteamMatch.share_code == decoded["share_code"],
        )
        .first()
    )
    if existing:
        return False, decoded

    db.add(
        SteamMatch(
            profile_id=profile_id,
            share_code=decoded["share_code"],
            match_id_decoded=decoded["match_id"],
            outcome_id_decoded=decoded["outcome_id"],
            token_decoded=decoded["token"],
            status="DISCOVERED",
        )
    )
    return True, decoded


@app.post("/api/profiles")
def create_profile(payload: ProfileCreatePayload, db: Session = Depends(get_db)):
    display_name = payload.display_name.strip()
    if not display_name:
        raise HTTPException(status_code=400, detail="In-game CS2 display name is required.")
    if payload.rank_tier not in RANK_TIERS:
        raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")

    cleaned_share_code = _extract_share_code(payload.last_share_code)
    now = datetime.now(timezone.utc)
    profile = PlayerProfile(
        display_name=display_name,
        steam_id=payload.steam_id.strip() or None,
        rank_tier=payload.rank_tier,
        steam_auth_code=payload.steam_auth_code.strip() or None,
        last_share_code=cleaned_share_code or None,
        steam_api_key=payload.steam_api_key.strip() or None,
        steam_session_cookie=payload.steam_session_cookie.strip() or None,
        leetify_api_key=payload.leetify_api_key.strip() or None,
        faceit_api_key=payload.faceit_api_key.strip() or None,
        created_at=now,
        updated_at=now,
    )
    db.add(profile)
    db.flush()
    if cleaned_share_code:
        _ensure_steam_match_row(db, profile.id, cleaned_share_code)
    db.commit()
    db.refresh(profile)
    return _serialize_profile(db, profile)


@app.patch("/api/profiles/{profile_id}")
def update_profile(profile_id: int, payload: ProfileUpdatePayload, db: Session = Depends(get_db)):
    profile = db.query(PlayerProfile).filter(PlayerProfile.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found.")

    if payload.display_name is not None:
        cleaned = payload.display_name.strip()
        if not cleaned:
            raise HTTPException(status_code=400, detail="In-game CS2 display name cannot be empty.")
        profile.display_name = cleaned
    if payload.steam_id is not None:
        profile.steam_id = payload.steam_id.strip() or None
    if payload.rank_tier is not None:
        if payload.rank_tier not in RANK_TIERS:
            raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")
        profile.rank_tier = payload.rank_tier
    if payload.steam_auth_code is not None:
        profile.steam_auth_code = payload.steam_auth_code.strip() or None
    if payload.last_share_code is not None:
        cleaned_share_code = _extract_share_code(payload.last_share_code)
        profile.last_share_code = cleaned_share_code or None
        if cleaned_share_code:
            _ensure_steam_match_row(db, profile.id, cleaned_share_code)
    if payload.steam_api_key is not None:
        profile.steam_api_key = payload.steam_api_key.strip() or None
    if payload.steam_session_cookie is not None:
        profile.steam_session_cookie = payload.steam_session_cookie.strip() or None
    if payload.leetify_api_key is not None:
        profile.leetify_api_key = payload.leetify_api_key.strip() or None
    if payload.faceit_api_key is not None:
        profile.faceit_api_key = payload.faceit_api_key.strip() or None
    if payload.csstats_snapshot is not None:
        profile.csstats_snapshot_json = json.dumps(payload.csstats_snapshot)

    profile.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(profile)
    return _serialize_profile(db, profile)


@app.delete("/api/profiles/{profile_id}")
def delete_profile(profile_id: int, db: Session = Depends(get_db)):
    profile = db.query(PlayerProfile).filter(PlayerProfile.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found.")
    db.delete(profile)
    db.commit()
    return {"deleted": profile_id}


# ---------- Matches, Insights & 2D Replay ----------

@app.get("/api/matches")
def list_matches(
    profile_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Match)
    if profile_id is not None:
        query = query.filter(Match.profile_id == profile_id)
    matches = query.order_by(Match.played_at.desc(), Match.id.desc()).all()
    return [_serialize_match_summary(db, m) for m in matches]


@app.get("/api/matches/{match_id}")
def get_match(match_id: int, db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found.")
    summary = _serialize_match_summary(db, match)
    sorted_players = sorted(
        match.player_stats,
        key=lambda p: (not p.is_focus_player, p.team, -p.kills),
    )
    return {
        **summary,
        "players": [_serialize_player(p) for p in sorted_players],
    }


@app.get("/api/matches/{match_id}/replay")
def get_match_replay(match_id: int, db: Session = Depends(get_db)):
    replay = db.query(MatchReplay).filter(MatchReplay.match_id == match_id).first()
    if not replay:
        raise HTTPException(
            status_code=404,
            detail="No 2D replay telemetry saved for this match. Re-upload the .dem file to generate it.",
        )
    try:
        return json.loads(gzip.decompress(replay.replay_gzip).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to read replay payload: {exc}") from exc


@app.get("/api/matches/{match_id}/insights")
def get_match_insights(
    match_id: int,
    rank_tier: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found.")
    if rank_tier and rank_tier not in RANK_TIERS:
        raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")
    return build_match_insights(db, match, rank_tier_override=rank_tier)


@app.get("/api/benchmarks")
def get_benchmarks(
    rank_tier: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(RankBenchmark)
    if rank_tier:
        if rank_tier not in RANK_TIERS:
            raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")
        query = query.filter(RankBenchmark.rank_tier == rank_tier)
    rows = query.all()
    return [
        {
            "rank_tier": b.rank_tier,
            "stat_key": b.stat_key,
            "label": b.label,
            "category": b.category,
            "unit": b.unit,
            "higher_is_better": b.higher_is_better,
            "win_correlation": b.win_correlation,
            "mean": b.mean,
            "std_dev": b.std_dev,
            "p25": b.p25,
            "p50": b.p50,
            "p75": b.p75,
            "static_sample_count": b.static_sample_count,
            "crowd_sample_count": b.crowd_sample_count,
        }
        for b in rows
    ]


@app.get("/api/trends")
def get_trends(
    profile_id: int | None = Query(default=None),
    rank_tier: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    target_tier = rank_tier or "10k-15k (Blue)"
    if target_tier not in RANK_TIERS:
        raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")

    query = db.query(Match)
    if profile_id is not None:
        query = query.filter(Match.profile_id == profile_id)
    matches = query.order_by(Match.played_at.asc(), Match.id.asc()).all()

    benchmarks = db.query(RankBenchmark).filter(RankBenchmark.rank_tier == target_tier).all()
    bench_avgs = {b.stat_key: round(b.mean, 2) for b in benchmarks}
    bench_meta = {
        b.stat_key: {
            "label": b.label,
            "unit": b.unit,
            "higher_is_better": b.higher_is_better,
        }
        for b in benchmarks
    }

    points = []
    for m in matches:
        focus = get_focus_player(m)
        if not focus:
            continue
        short_date = m.played_at.strftime("%b %d") if m.played_at else f"#{m.id}"
        point = {
            "match_id": m.id,
            "label": f"{m.map_name.replace('de_', '').capitalize()} ({short_date})",
            "short_label": f"{m.map_name.replace('de_', '')[:3].upper()} {short_date}",
            "map_name": m.map_name,
            "result": m.result,
            "rank_tier": m.rank_tier,
            "played_at": m.played_at.isoformat() if m.played_at else None,
        }
        for key in STAT_KEYS:
            point[key] = round(float(getattr(focus, key)), 2)
        points.append(point)

    return {
        "rank_tier": target_tier,
        "benchmarks": bench_avgs,
        "stat_meta": bench_meta,
        "points": points,
    }


@app.post("/api/demos/upload")
async def upload_demo(
    file: UploadFile = File(...),
    profile_id: int = Form(...),
    rank_tier: str = Form(""),
    focus_player: str = Form(""),
    db: Session = Depends(get_db),
):
    profile = db.query(PlayerProfile).filter(PlayerProfile.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Player profile not found.")

    target_tier = rank_tier.strip() or profile.rank_tier
    if target_tier not in RANK_TIERS:
        raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")

    filename = file.filename or "uploaded_demo"
    if not filename.lower().endswith(".dem"):
        raise HTTPException(
            status_code=400,
            detail="Only CS2 .dem replay files are supported.",
        )

    primary_query = focus_player.strip() or (profile.steam_id or profile.display_name)
    secondary_query = profile.display_name

    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".dem") as tmp:
            temp_path = Path(tmp.name)
            shutil.copyfileobj(file.file, tmp)

        parsed, source = parse_replay_file(
            temp_path,
            focus_player_query=primary_query,
            secondary_query=secondary_query,
        )
    except DemoParseError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        if temp_path and temp_path.exists():
            temp_path.unlink(missing_ok=True)

    match, peers_added = _save_parsed_match(db, profile, filename, target_tier, parsed, source)
    insights = build_match_insights(db, match)

    return {
        "match": _serialize_match_summary(db, match),
        "insights": insights,
        "crowd_peers_added": peers_added,
    }


@app.patch("/api/matches/{match_id}")
def update_match(match_id: int, payload: MatchUpdatePayload, db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found.")

    if payload.custom_label is not None:
        match.custom_label = payload.custom_label.strip()[:80] or None
    if payload.color_tag is not None:
        cleaned_color = payload.color_tag.strip().lower()
        if cleaned_color in {"", "magenta", "green", "coral", "gold", "blue"}:
            match.color_tag = cleaned_color or None
    if payload.tags is not None:
        cleaned_tags = []
        seen = set()
        for t in payload.tags:
            val = str(t).strip()[:28]
            if val and val.lower() not in seen:
                cleaned_tags.append(val)
                seen.add(val.lower())
        match.tags_json = json.dumps(cleaned_tags[:12])
    if payload.notes is not None:
        match.notes = payload.notes.strip()[:1000] or None
    if payload.is_favorite is not None:
        match.is_favorite = bool(payload.is_favorite)
    if payload.rank_tier is not None:
        if payload.rank_tier not in RANK_TIERS:
            raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")
        match.rank_tier = payload.rank_tier

    db.commit()
    db.refresh(match)
    return _serialize_match_summary(db, match)


@app.delete("/api/matches/{match_id}")
def delete_match(match_id: int, db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found.")
    db.delete(match)
    db.commit()
    return {"deleted": match_id}


# ---------- Steam Match Auth Sync ----------

@app.get("/api/steam/matches")
def list_steam_matches(
    profile_id: int = Query(...),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(SteamMatch)
        .filter(SteamMatch.profile_id == profile_id)
        .order_by(SteamMatch.discovered_at.desc(), SteamMatch.id.desc())
        .all()
    )
    return [_serialize_steam_match(r) for r in rows]


@app.post("/api/steam/matches")
def add_steam_match(payload: SteamMatchCreatePayload, db: Session = Depends(get_db)):
    profile = db.query(PlayerProfile).filter(PlayerProfile.id == payload.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Player profile not found.")
    try:
        decoded = decode_share_code(payload.share_code)
    except SteamSyncError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    existing = (
        db.query(SteamMatch)
        .filter(
            SteamMatch.profile_id == profile.id,
            SteamMatch.share_code == decoded["share_code"],
        )
        .first()
    )
    if existing:
        if payload.demo_url.strip():
            existing.demo_url = payload.demo_url.strip()
            db.commit()
            db.refresh(existing)
        return _serialize_steam_match(existing)

    sm = SteamMatch(
        profile_id=profile.id,
        share_code=decoded["share_code"],
        match_id_decoded=decoded["match_id"],
        outcome_id_decoded=decoded["outcome_id"],
        token_decoded=decoded["token"],
        demo_url=payload.demo_url.strip() or None,
        status="DISCOVERED",
    )
    db.add(sm)
    profile.last_share_code = decoded["share_code"]
    db.commit()
    db.refresh(sm)
    return _serialize_steam_match(sm)


@app.post("/api/steam/sync-matches")
def sync_steam_matches_endpoint(payload: SteamSyncPayload, db: Session = Depends(get_db)):
    profile = db.query(PlayerProfile).filter(PlayerProfile.id == payload.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Player profile not found.")

    steam_id = payload.steam_id.strip() or (profile.steam_id or "")
    auth_code = payload.auth_code.strip() or (profile.steam_auth_code or "")
    last_code = _extract_share_code(payload.last_share_code or (profile.last_share_code or ""))
    api_key = payload.api_key.strip() or (profile.steam_api_key or "")

    try:
        discovered = sync_steam_matches(steam_id, auth_code, last_code, api_key)
    except SteamSyncError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    added = 0
    starting_added, starting_decoded = _ensure_steam_match_row(db, profile.id, last_code)
    if starting_added:
        added += 1

    existing_codes = {
        r[0]
        for r in db.query(SteamMatch.share_code)
        .filter(SteamMatch.profile_id == profile.id)
        .all()
    }
    if starting_decoded:
        existing_codes.add(starting_decoded["share_code"])

    for item in discovered:
        if item["share_code"] in existing_codes:
            continue
        db.add(
            SteamMatch(
                profile_id=profile.id,
                share_code=item["share_code"],
                match_id_decoded=item["match_id"],
                outcome_id_decoded=item["outcome_id"],
                token_decoded=item["token"],
                status="DISCOVERED",
            )
        )
        existing_codes.add(item["share_code"])
        added += 1

    # Persist credentials & newest known code
    profile.steam_id = steam_id or profile.steam_id
    profile.steam_auth_code = auth_code or profile.steam_auth_code
    profile.steam_api_key = api_key or profile.steam_api_key
    profile.last_share_code = discovered[-1]["share_code"] if discovered else last_code
    db.commit()

    all_rows = (
        db.query(SteamMatch)
        .filter(SteamMatch.profile_id == profile.id)
        .order_by(SteamMatch.discovered_at.desc(), SteamMatch.id.desc())
        .all()
    )
    return {
        "added": added,
        "starting_code_decoded": starting_decoded,
        "matches": [_serialize_steam_match(r) for r in all_rows],
    }


@app.get("/api/demos/file/{filename}")
def download_saved_dem_file(filename: str):
    """Stream an uncompressed .dem file from the local downloads folder straight to the user's PC."""
    safe_name = Path(filename).name
    if not safe_name.lower().endswith(".dem"):
        raise HTTPException(status_code=400, detail="Only .dem files can be downloaded.")
    dem_dir = get_demo_downloads_dir().resolve()
    target = (dem_dir / safe_name).resolve()
    try:
        target.relative_to(dem_dir)
    except ValueError:
        raise HTTPException(status_code=403, detail="Invalid filename.")
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Saved .dem file not found on disk.")
    return FileResponse(
        path=str(target),
        media_type="application/octet-stream",
        filename=safe_name,
    )


@app.get("/api/matches/{match_id}/download-dem")
def download_match_dem_file(match_id: int, db: Session = Depends(get_db)):
    """Download the saved uncompressed .dem file for an analyzed match."""
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found.")
    candidate: Path | None = None
    if match.dem_file_path and Path(match.dem_file_path).is_file():
        candidate = Path(match.dem_file_path)
    elif match.filename:
        fallback = get_demo_downloads_dir() / Path(match.filename).name
        if fallback.is_file():
            candidate = fallback
    if not candidate:
        raise HTTPException(
            status_code=404,
            detail="The raw .dem file for this match is not stored in Downloads\\CS2ReplayCoach_Demos.",
        )
    return FileResponse(
        path=str(candidate),
        media_type="application/octet-stream",
        filename=candidate.name,
    )


@app.post("/api/steam/download-and-analyze")
def download_and_analyze_demo(payload: SteamDownloadAnalyzePayload, db: Session = Depends(get_db)):
    profile = db.query(PlayerProfile).filter(PlayerProfile.id == payload.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Player profile not found.")

    target_tier = payload.rank_tier.strip() or profile.rank_tier
    if target_tier not in RANK_TIERS:
        raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")

    dem_dir = get_demo_downloads_dir()
    try:
        dem_path = download_demo_from_url(payload.demo_url, dem_dir)
    except SteamSyncError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    download_file_url = f"/api/demos/file/{dem_path.name}"

    if not payload.analyze:
        return {
            "saved_path": str(dem_path),
            "filename": dem_path.name,
            "download_file_url": download_file_url,
            "match": None,
            "insights": None,
            "crowd_peers_added": 0,
        }

    try:
        parsed, source = parse_replay_file(
            dem_path,
            focus_player_query=profile.steam_id or profile.display_name,
            secondary_query=profile.display_name,
        )
        match, peers_added = _save_parsed_match(
            db,
            profile,
            dem_path.name,
            target_tier,
            parsed,
            source,
            dem_file_path=str(dem_path),
        )
    except DemoParseError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if payload.steam_match_id is not None:
        sm = db.query(SteamMatch).filter(SteamMatch.id == payload.steam_match_id).first()
        if sm:
            sm.status = "ANALYZED"
            sm.linked_match_id = match.id
            sm.demo_url = payload.demo_url.strip()
            db.commit()

    insights = build_match_insights(db, match)
    return {
        "saved_path": str(dem_path),
        "filename": dem_path.name,
        "download_file_url": download_file_url,
        "match": _serialize_match_summary(db, match),
        "insights": insights,
        "crowd_peers_added": peers_added,
    }


@app.post("/api/steam/resolve-share-code")
def resolve_share_code_to_steam_demo(payload: SteamResolveShareCodePayload, db: Session = Depends(get_db)):
    """Resolve a CSGO-... share code to its direct Valve replayXXX.valve.net URL via Steam Personal CS2 Game Data."""
    profile = db.query(PlayerProfile).filter(PlayerProfile.id == payload.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Player profile not found.")

    sm_row = None
    if payload.steam_match_id is not None:
        sm_row = db.query(SteamMatch).filter(SteamMatch.id == payload.steam_match_id).first()

    target_match_id = (sm_row.match_id_decoded if sm_row else "") or ""
    if not target_match_id and payload.share_code.strip():
        try:
            target_match_id = decode_share_code(payload.share_code.strip())["match_id"]
        except SteamSyncError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    resolved_url = (sm_row.demo_url if sm_row else "") or ""

    if not resolved_url and profile.steam_id:
        gcpd_data, gcpd_src = scan_steam_personal_game_data(
            steam_id=profile.steam_id,
            steam_session_cookie=profile.steam_session_cookie or "",
            focus_player_name=profile.display_name or "",
        )
        for gm in (gcpd_data or {}).get("matches") or []:
            d_url = (gm.get("demo_url") or "").strip()
            if d_url and target_match_id and target_match_id in d_url:
                resolved_url = d_url
                break
        if resolved_url and sm_row:
            sm_row.demo_url = resolved_url
            db.commit()
        if not resolved_url:
            raise HTTPException(
                status_code=400,
                detail=(
                    gcpd_src.get("detail")
                    or "Could not match this share code to an active Steam server replay URL. Add your Steam Session Cookie (steamLoginSecure) in Profile Setup or import your Steam Personal Game Data .html page."
                ),
            )

    if not resolved_url:
        raise HTTPException(
            status_code=400,
            detail="No direct Steam server URL found for this share code yet. Import your Steam Personal Game Data page or set your Steam Session Cookie in Profile Setup.",
        )

    if payload.download_and_analyze:
        return download_and_analyze_demo(
            SteamDownloadAnalyzePayload(
                profile_id=profile.id,
                demo_url=resolved_url,
                rank_tier=profile.rank_tier,
                steam_match_id=sm_row.id if sm_row else None,
                analyze=True,
            ),
            db=db,
        )

    return {"demo_url": resolved_url, "match_id": target_match_id}


@app.delete("/api/steam/matches/{steam_match_id}")
def delete_steam_match(steam_match_id: int, db: Session = Depends(get_db)):
    sm = db.query(SteamMatch).filter(SteamMatch.id == steam_match_id).first()
    if not sm:
        raise HTTPException(status_code=404, detail="Steam match record not found.")
    db.delete(sm)
    db.commit()
    return {"deleted": steam_match_id}


# ---------- External Stats (Leetify & Steam) ----------

@app.post("/api/external/leetify")
def external_leetify(payload: ExternalLeetifyPayload):
    try:
        return fetch_leetify_profile(payload.steam_id, payload.api_key)
    except ExternalStatsError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/external/steam-stats")
def external_steam_stats(payload: ExternalSteamStatsPayload):
    try:
        return fetch_steam_cs2_stats(payload.steam_id, payload.api_key)
    except ExternalStatsError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/steam/gcpd/scan")
def steam_gcpd_scan(payload: SteamGcpdScanPayload, db: Session = Depends(get_db)):
    steam_id = (payload.steam_id or "").strip()
    cookie = (payload.steam_session_cookie or "").strip()
    focus_name = (payload.focus_player_name or "").strip()

    if payload.profile_id is not None:
        profile = db.query(PlayerProfile).filter(PlayerProfile.id == payload.profile_id).first()
        if profile:
            steam_id = steam_id or (profile.steam_id or "")
            cookie = cookie or (profile.steam_session_cookie or "")
            focus_name = focus_name or (profile.display_name or "")

    data, source = scan_steam_personal_game_data(
        steam_id=steam_id,
        steam_session_cookie=cookie,
        focus_player_name=focus_name,
        html_override=payload.html_content or "",
    )
    # Cross-link discovered replayXXX.valve.net URLs onto any matching SteamMatch share-code rows
    if payload.profile_id is not None and data and data.get("matches"):
        url_by_mid: dict[str, str] = {}
        for gm in data["matches"]:
            d_url = (gm.get("demo_url") or "").strip()
            if not d_url:
                continue
            import re as _re
            m_id = _re.search(r"/0*(\d+)_\d+\.dem", d_url, _re.I)
            if m_id:
                url_by_mid[m_id.group(1)] = d_url
        if url_by_mid:
            rows = (
                db.query(SteamMatch)
                .filter(SteamMatch.profile_id == payload.profile_id)
                .all()
            )
            changed = False
            for r in rows:
                mid = (r.match_id_decoded or "").lstrip("0")
                if mid and mid in url_by_mid and not r.demo_url:
                    r.demo_url = url_by_mid[mid]
                    changed = True
            if changed:
                db.commit()
    return {
        "steam_id": steam_id,
        "source": source,
        "data": data,
        "matches": (data or {}).get("matches") or [],
    }


@app.post("/api/stat-engine/crawl")
def stat_engine_crawl(payload: StatEngineCrawlPayload, db: Session = Depends(get_db)):
    cookie = (payload.steam_session_cookie or "").strip()
    focus_name = (payload.focus_player_name or "").strip()
    # Auto-use saved steam_session_cookie from matching profile if not explicitly provided
    if not cookie and payload.query.strip():
        matching = (
            db.query(PlayerProfile)
            .filter(PlayerProfile.steam_id == payload.query.strip())
            .first()
        )
        if matching:
            cookie = matching.steam_session_cookie or ""
            focus_name = focus_name or (matching.display_name or "")
    try:
        return crawl_player_online(
            query=payload.query,
            steam_api_key=payload.steam_api_key,
            steam_session_cookie=cookie,
            focus_player_name=focus_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/stat-engine/crawl-demos")
def stat_engine_crawl_demos(payload: CrawlDemosPayload, db: Session = Depends(get_db)):
    profile = db.query(PlayerProfile).filter(PlayerProfile.id == payload.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Player profile not found.")
    return crawl_and_scan_online_demos(
        db=db,
        profile=profile,
        save_parsed_match_fn=_save_parsed_match,
        serialize_match_fn=_serialize_match_summary,
        max_demos=max(1, min(10, int(payload.max_demos or 5))),
        extra_urls=payload.extra_urls,
        rank_tier=payload.rank_tier,
    )


# ---------- Live Match Auto-Monitor & Notifications ----------

live_monitor.bind_helpers(_save_parsed_match, _serialize_match_summary)


@app.get("/api/monitor/status")
def get_monitor_status():
    return live_monitor.status()


@app.post("/api/monitor/configure")
def configure_monitor(payload: LiveMonitorConfigPayload):
    return live_monitor.configure(
        enabled=payload.enabled,
        profile_id=payload.profile_id,
        interval_seconds=payload.interval_seconds,
        discord_webhook_url=payload.discord_webhook_url,
        app_base_url=payload.app_base_url,
    )


@app.post("/api/monitor/check-now")
def monitor_check_now(payload: LiveMonitorCheckPayload | None = None, db: Session = Depends(get_db)):
    pid = payload.profile_id if payload else None
    return live_monitor.check_now(db, profile_id=pid)


@app.post("/api/monitor/test-webhook")
def monitor_test_webhook(payload: TestWebhookPayload):
    ok, msg = send_discord_notification(
        payload.discord_webhook_url,
        {
            "map_name": "de_mirage",
            "result": "WIN",
            "score_team": 13,
            "score_enemy": 9,
            "kills": 22,
            "deaths": 14,
            "assists": 6,
            "adr": 92.4,
            "kast_pct": 77.3,
            "grade": "A",
        },
        {
            "summary": "Test notification from CS2 Replay Coach 2 — your post-match alerts are ready!",
            "strengths": [{"label": "KAST %"}],
            "focus_areas": [{"label": "Untraded Deaths %"}],
        },
        payload.app_base_url,
    )
    if not ok:
        raise HTTPException(status_code=400, detail=msg)
    return {"ok": True, "detail": msg}


# ---------- Watcher ----------

@app.get("/api/watcher/status")
def get_watcher_status():
    return watcher.status()


@app.post("/api/watcher/configure")
def configure_watcher(payload: WatcherConfigPayload):
    if payload.default_rank_tier not in RANK_TIERS:
        raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")
    return watcher.configure(
        payload.watch_dir,
        payload.default_rank_tier,
        payload.enabled,
        profile_id=payload.profile_id,
    )


@app.post("/api/watcher/scan")
def scan_watcher_folder(
    payload: WatcherScanPayload | None = None,
    db: Session = Depends(get_db),
):
    profile_id = payload.profile_id if payload else None
    return watcher.scan(db, profile_id=profile_id)


# ---------- Static Frontend SPA (for standalone .exe / production build) ----------

def _resolve_frontend_dist() -> Path | None:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        candidate = Path(sys._MEIPASS) / "frontend_dist"
    else:
        candidate = Path(__file__).resolve().parent.parent / "frontend" / "dist"
    if (candidate / "index.html").exists():
        return candidate.resolve()
    return None


FRONTEND_DIST = _resolve_frontend_dist()
if FRONTEND_DIST is not None:
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
        app.mount("/cs2-replay-coach/assets", StaticFiles(directory=str(assets_dir)), name="gh_pages_assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        normalized = full_path
        if normalized.startswith("cs2-replay-coach/"):
            normalized = normalized[len("cs2-replay-coach/"):]
        if normalized:
            candidate = (FRONTEND_DIST / normalized).resolve()
            try:
                candidate.relative_to(FRONTEND_DIST)
            except ValueError:
                raise HTTPException(status_code=404, detail="Not found.")
            if candidate.is_file():
                return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
