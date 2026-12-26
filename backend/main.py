from contextlib import asynccontextmanager
from datetime import datetime, timezone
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
from backend.database import SessionLocal, get_db, init_db
from backend.models import Match, PlayerProfile, PlayerStat, RankBenchmark
from backend.parser import (
    DEMOPARSER2_AVAILABLE,
    DemoParseError,
    parse_replay_file,
    update_crowdsourced_benchmarks,
)
from backend.seed import RANK_TIERS, STAT_KEYS, seed_database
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


app = FastAPI(title="CS2 Replay Coach API", version="1.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProfileCreatePayload(BaseModel):
    display_name: str
    steam_id: str = ""
    rank_tier: str = "10k-15k (Blue)"


class ProfileUpdatePayload(BaseModel):
    display_name: str | None = None
    steam_id: str | None = None
    rank_tier: str | None = None


class WatcherConfigPayload(BaseModel):
    watch_dir: str = ""
    default_rank_tier: str = "10k-15k (Blue)"
    profile_id: int | None = None
    enabled: bool = False


class WatcherScanPayload(BaseModel):
    profile_id: int | None = None


def _serialize_profile(db: Session, profile: PlayerProfile) -> dict[str, Any]:
    match_count = db.query(Match).filter(Match.profile_id == profile.id).count()
    return {
        "id": profile.id,
        "display_name": profile.display_name,
        "steam_id": profile.steam_id or "",
        "rank_tier": profile.rank_tier,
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
    return {
        "id": match.id,
        "profile_id": match.profile_id,
        "filename": match.filename,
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
        "kills": focus.kills if focus else 0,
        "deaths": focus.deaths if focus else 0,
        "assists": focus.assists if focus else 0,
        "kd_ratio": focus.kd_ratio if focus else 0.0,
        "adr": focus.adr if focus else 0.0,
        "kast_pct": focus.kast_pct if focus else 0.0,
        "overall_percentile": insights.get("overall_percentile", 50.0),
        "grade": insights.get("grade", "B"),
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "demoparser2_available": DEMOPARSER2_AVAILABLE,
        "rank_tiers": RANK_TIERS,
    }


# ---------- Profiles ----------

@app.get("/api/profiles")
def list_profiles(db: Session = Depends(get_db)):
    profiles = db.query(PlayerProfile).order_by(PlayerProfile.created_at.asc(), PlayerProfile.id.asc()).all()
    return [_serialize_profile(db, p) for p in profiles]


@app.post("/api/profiles")
def create_profile(payload: ProfileCreatePayload, db: Session = Depends(get_db)):
    display_name = payload.display_name.strip()
    if not display_name:
        raise HTTPException(status_code=400, detail="In-game CS2 display name is required.")
    if payload.rank_tier not in RANK_TIERS:
        raise HTTPException(status_code=400, detail=f"Invalid rank tier. Choose from: {RANK_TIERS}")

    now = datetime.now(timezone.utc)
    profile = PlayerProfile(
        display_name=display_name,
        steam_id=payload.steam_id.strip() or None,
        rank_tier=payload.rank_tier,
        created_at=now,
        updated_at=now,
    )
    db.add(profile)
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


# ---------- Matches & Insights ----------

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

    now = datetime.now(timezone.utc)
    match = Match(
        profile_id=profile.id,
        filename=filename,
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
    db.commit()
    db.refresh(match)

    peers_added = update_crowdsourced_benchmarks(db, target_tier, stat_rows)
    insights = build_match_insights(db, match)

    return {
        "match": _serialize_match_summary(db, match),
        "insights": insights,
        "crowd_peers_added": peers_added,
    }


@app.delete("/api/matches/{match_id}")
def delete_match(match_id: int, db: Session = Depends(get_db)):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found.")
    db.delete(match)
    db.commit()
    return {"deleted": match_id}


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

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        if full_path:
            candidate = (FRONTEND_DIST / full_path).resolve()
            try:
                candidate.relative_to(FRONTEND_DIST)
            except ValueError:
                raise HTTPException(status_code=404, detail="Not found.")
            if candidate.is_file():
                return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
