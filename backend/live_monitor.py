from datetime import datetime, timezone
from pathlib import Path
import shutil
import tempfile
import threading
import time
from typing import Any, Callable

import httpx
from sqlalchemy.orm import Session

from backend.coaching import build_match_insights
from backend.database import SessionLocal
from backend.http_utils import get_system_ssl_context
from backend.models import Match, PlayerProfile, SteamMatch
from backend.parser import DemoParseError, parse_replay_file
from backend.steam_gcpd import scan_steam_personal_game_data
from backend.steam_sync import SteamSyncError, decode_share_code, download_demo_from_url, sync_steam_matches
from backend.watcher import watcher


def _format_map(raw: str) -> str:
    return (raw or "Unknown").replace("de_", "").replace("_", " ").title()


def send_discord_notification(
    webhook_url: str,
    match_summary: dict[str, Any],
    insights: dict[str, Any],
    review_url: str,
) -> tuple[bool, str]:
    """Send a rich Discord webhook notification with a direct clickable link to the demo review."""
    cleaned = (webhook_url or "").strip()
    if not cleaned.startswith(("https://discord.com/api/webhooks/", "https://discordapp.com/api/webhooks/")):
        return False, "Webhook URL must start with https://discord.com/api/webhooks/..."

    map_label = _format_map(match_summary.get("map_name", ""))
    result = match_summary.get("result", "MATCH")
    score = f"{match_summary.get('score_team', 0)}-{match_summary.get('score_enemy', 0)}"
    kda = f"{match_summary.get('kills', 0)}/{match_summary.get('deaths', 0)}/{match_summary.get('assists', 0)}"
    adr = round(float(match_summary.get("adr", 0.0)), 1)
    kast = round(float(match_summary.get("kast_pct", 0.0)), 1)
    grade = match_summary.get("grade", "B")

    strengths = insights.get("strengths") or []
    focus = insights.get("focus_areas") or []
    top_good = strengths[0]["label"] if strengths else "Solid fundamentals"
    top_fix = focus[0]["label"] if focus else "Keep consistency high"

    color = 0x22864B if result == "WIN" else (0xC86455 if result == "LOSS" else 0xE6007E)
    embed = {
        "title": f"CS2 Demo Ready: {map_label} — {result} {score} (Grade {grade})",
        "url": review_url or None,
        "description": (
            f"**Summary:** {insights.get('summary', 'Your CS2 match has been parsed and reviewed.')}\n\n"
            f"[**Open Round-by-Round Coach & 2D Replay**]({review_url})"
            if review_url
            else insights.get("summary", "Your CS2 match has been parsed.")
        ),
        "color": color,
        "fields": [
            {"name": "K/D/A", "value": kda, "inline": True},
            {"name": "ADR", "value": str(adr), "inline": True},
            {"name": "KAST %", "value": f"{kast}%", "inline": True},
            {"name": "Top Strength", "value": top_good, "inline": True},
            {"name": "Top Focus Area", "value": top_fix, "inline": True},
        ],
        "footer": {"text": "CS2 Replay Coach 2 · Automated Post-Match Review"},
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    try:
        with httpx.Client(timeout=10.0, verify=get_system_ssl_context()) as client:
            res = client.post(cleaned, json={"embeds": [embed]})
            if res.status_code in {200, 204}:
                return True, "Discord notification sent."
            return False, f"Discord webhook returned HTTP {res.status_code}."
    except Exception as exc:
        return False, f"Discord webhook error: {exc}"


def crawl_and_scan_online_demos(
    db: Session,
    profile: PlayerProfile,
    save_parsed_match_fn: Callable,
    serialize_match_fn: Callable,
    max_demos: int = 5,
    extra_urls: list[str] | None = None,
    rank_tier: str = "",
) -> dict[str, Any]:
    """
    Crawl available online demos for `profile` (Valve Steam server replay.valve.net URLs, Steam share code URLs,
    plus any extra pasted URLs), download & parse up to `max_demos` unimported ones, and return results.
    """
    target_tier = (rank_tier or "").strip() or profile.rank_tier
    candidates: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    crawl_notes: list[str] = []

    # 1. Scan Steam Personal CS2 Game Data (GCPD: Premier, Competitive, Wingman) for this SteamID64
    gcpd_matches: list[dict[str, Any]] = []
    if profile.steam_id:
        gcpd_data, gcpd_src = scan_steam_personal_game_data(
            steam_id=profile.steam_id,
            steam_session_cookie=profile.steam_session_cookie or "",
            focus_player_name=profile.display_name or "",
        )
        if gcpd_data and gcpd_data.get("matches"):
            gcpd_matches = gcpd_data["matches"]
            added_from_gcpd = 0
            for gm in gcpd_matches:
                d_url = (gm.get("demo_url") or "").strip()
                if d_url.startswith(("http://", "https://")) and d_url not in seen_urls:
                    seen_urls.add(d_url)
                    candidates.append(
                        {
                            "url": d_url,
                            "source": "steam_gcpd",
                            "label": f"{gm.get('map_name', 'CS2')} ({gm.get('score_display', '')})",
                        }
                    )
                    added_from_gcpd += 1
            crawl_notes.append(
                f"Steam Personal Game Data: {len(gcpd_matches)} match(es) scanned, {added_from_gcpd} direct Steam server demo URL(s)."
            )
        else:
            crawl_notes.append(f"Steam Personal Game Data: {gcpd_src.get('detail', 'No matches found.')}")

    # 2. Extra pasted Steam / Valve replay server URLs (http://replay*.valve.net/730/*.dem.bz2)
    for u in extra_urls or []:
        cleaned = (u or "").strip()
        if cleaned.startswith(("http://", "https://")) and cleaned not in seen_urls:
            seen_urls.add(cleaned)
            candidates.append({"url": cleaned, "source": "steam_server", "label": Path(cleaned.split("?")[0]).name})

    # 3. Steam Match Auth forward walk + any SteamMatch records with Valve replay server demo_url
    if profile.steam_id and profile.steam_auth_code and profile.last_share_code and profile.steam_api_key:
        try:
            discovered = sync_steam_matches(
                profile.steam_id,
                profile.steam_auth_code,
                profile.last_share_code,
                profile.steam_api_key,
                max_pages=20,
            )
            existing_codes = {
                r[0]
                for r in db.query(SteamMatch.share_code).filter(SteamMatch.profile_id == profile.id).all()
            }
            new_codes = 0
            for item in discovered:
                if item["share_code"] not in existing_codes:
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
                    new_codes += 1
            if discovered:
                profile.last_share_code = discovered[-1]["share_code"]
            db.commit()
            crawl_notes.append(f"Steam Match Auth walked: {new_codes} new share code(s) discovered.")
        except SteamSyncError as exc:
            crawl_notes.append(f"Steam sync note: {exc}")

    steam_rows = (
        db.query(SteamMatch)
        .filter(SteamMatch.profile_id == profile.id, SteamMatch.status != "ANALYZED")
        .all()
    )
    for sm in steam_rows:
        if sm.demo_url and sm.demo_url.strip() not in seen_urls:
            seen_urls.add(sm.demo_url.strip())
            candidates.append(
                {
                    "url": sm.demo_url.strip(),
                    "source": "steam_match",
                    "steam_match_id": sm.id,
                    "label": sm.share_code,
                }
            )

    # Filter already-imported filenames to avoid duplicates
    existing_filenames = {
        (r[0] or "").lower()
        for r in db.query(Match.filename).filter(Match.profile_id == profile.id).all()
    }

    imported: list[dict[str, Any]] = []
    skipped = 0
    errors: list[str] = []

    for item in candidates:
        if len(imported) >= max_demos:
            break
        raw_name = Path(item["url"].split("?")[0]).name or "online_match.dem"
        dem_name = raw_name[:-4] if raw_name.lower().endswith(".bz2") else raw_name
        if not dem_name.lower().endswith(".dem"):
            dem_name += ".dem"

        if dem_name.lower() in existing_filenames:
            skipped += 1
            continue

        tmp_dir = Path(tempfile.mkdtemp(prefix="cs2_crawl_dem_"))
        try:
            dem_path = download_demo_from_url(item["url"], tmp_dir)
            parsed, source = parse_replay_file(
                dem_path,
                focus_player_query=profile.steam_id or profile.display_name,
                secondary_query=profile.display_name,
            )
            match, peers_added = save_parsed_match_fn(
                db,
                profile,
                dem_path.name,
                target_tier,
                parsed,
                source,
            )
            if item.get("steam_match_id"):
                sm_row = db.query(SteamMatch).filter(SteamMatch.id == item["steam_match_id"]).first()
                if sm_row:
                    sm_row.status = "ANALYZED"
                    sm_row.linked_match_id = match.id
                    db.commit()

            existing_filenames.add(dem_path.name.lower())
            summary = serialize_match_fn(db, match)
            imported.append(summary)
        except (SteamSyncError, DemoParseError) as exc:
            errors.append(f"{item.get('label') or dem_name}: {exc}")
        except Exception as exc:
            errors.append(f"{item.get('label') or dem_name}: {exc}")
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)

    return {
        "discovered_urls": len(candidates),
        "gcpd_matches_found": len(gcpd_matches),
        "gcpd_matches": gcpd_matches,
        "imported_count": len(imported),
        "skipped_count": skipped,
        "imported_matches": imported,
        "errors": errors,
        "notes": crawl_notes,
        "scanned_at": datetime.now(timezone.utc).isoformat(),
    }


class LiveMatchMonitor:
    """
    Background post-match monitor that polls online demos + local CS2 replays folder
    and emits instant notifications (in-app / browser push / optional Discord webhook)
    with a direct clickable link to the demo's Round-by-Round Coach & 2D Replay.
    """

    def __init__(self) -> None:
        self.enabled: bool = False
        self.profile_id: int | None = None
        self.interval_seconds: int = 60
        self.discord_webhook_url: str = ""
        self.app_base_url: str = "https://lexkozd.github.io/cs2-replay-coach/"
        self.last_check_at: str | None = None
        self.last_check_summary: str = ""
        self.notifications: list[dict[str, Any]] = []
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._save_fn: Callable | None = None
        self._serialize_fn: Callable | None = None

    def bind_helpers(self, save_fn: Callable, serialize_fn: Callable) -> None:
        self._save_fn = save_fn
        self._serialize_fn = serialize_fn

    def _build_review_url(self, match_id: int, profile_id: int) -> str:
        base = (self.app_base_url or "https://lexkozd.github.io/cs2-replay-coach/").strip()
        sep = "&" if "?" in base else "?"
        return f"{base}{sep}demo={match_id}&profile={profile_id}&tab=rounds"

    def status(self) -> dict[str, Any]:
        with self._lock:
            return {
                "enabled": self.enabled,
                "profile_id": self.profile_id,
                "interval_seconds": self.interval_seconds,
                "discord_webhook_configured": bool(self.discord_webhook_url.strip()),
                "app_base_url": self.app_base_url,
                "last_check_at": self.last_check_at,
                "last_check_summary": self.last_check_summary,
                "notifications": list(self.notifications[:20]),
            }

    def configure(
        self,
        enabled: bool,
        profile_id: int | None = None,
        interval_seconds: int = 60,
        discord_webhook_url: str | None = None,
        app_base_url: str | None = None,
    ) -> dict[str, Any]:
        with self._lock:
            self.enabled = bool(enabled)
            if profile_id is not None:
                self.profile_id = profile_id
            self.interval_seconds = max(30, min(600, int(interval_seconds or 60)))
            if discord_webhook_url is not None:
                self.discord_webhook_url = discord_webhook_url.strip()
            if app_base_url is not None and app_base_url.strip():
                self.app_base_url = app_base_url.strip()

        if self.enabled:
            self._ensure_thread()
        else:
            self._stop_event.set()
        return self.status()

    def _ensure_thread(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="cs2-live-monitor")
        self._thread.start()

    def _loop(self) -> None:
        while not self._stop_event.is_set():
            if self.enabled and self.profile_id:
                db = SessionLocal()
                try:
                    self.check_now(db, profile_id=self.profile_id)
                except Exception:
                    pass
                finally:
                    db.close()
            # Sleep in 1s increments so stop_event wakes quickly
            for _ in range(self.interval_seconds):
                if self._stop_event.is_set() or not self.enabled:
                    break
                time.sleep(1)

    def check_now(self, db: Session, profile_id: int | None = None) -> dict[str, Any]:
        target_pid = profile_id or self.profile_id
        if not target_pid:
            return {"added": 0, "new_notifications": [], "message": "No profile selected for live monitor."}
        profile = db.query(PlayerProfile).filter(PlayerProfile.id == target_pid).first()
        if not profile:
            return {"added": 0, "new_notifications": [], "message": "Profile not found."}
        if not self._save_fn or not self._serialize_fn:
            return {"added": 0, "new_notifications": [], "message": "Monitor helpers not bound."}

        new_matches: list[dict[str, Any]] = []

        # 1. Check online demos (Steam replay.valve.net URLs + Steam Match Auth)
        crawl_res = crawl_and_scan_online_demos(
            db,
            profile,
            self._save_fn,
            self._serialize_fn,
            max_demos=3,
        )
        new_matches.extend(crawl_res.get("imported_matches") or [])

        # 2. Check local replays folder if watcher is configured
        if watcher.watch_dir:
            before_ids = {
                r[0]
                for r in db.query(Match.id).filter(Match.profile_id == profile.id).all()
            }
            watcher.scan(db, profile_id=profile.id)
            after_matches = (
                db.query(Match)
                .filter(Match.profile_id == profile.id)
                .order_by(Match.id.desc())
                .all()
            )
            for m in after_matches:
                if m.id not in before_ids:
                    new_matches.append(self._serialize_fn(db, m))

        created_notifs: list[dict[str, Any]] = []
        for summary in new_matches:
            m_obj = db.query(Match).filter(Match.id == summary["id"]).first()
            ins = build_match_insights(db, m_obj) if m_obj else {}
            review_url = self._build_review_url(summary["id"], profile.id)
            notif = {
                "id": f"match-{summary['id']}-{int(time.time())}",
                "match_id": summary["id"],
                "profile_id": profile.id,
                "map_name": summary["map_name"],
                "result": summary["result"],
                "score": f"{summary['score_team']}-{summary['score_enemy']}",
                "kda": f"{summary['kills']}/{summary['deaths']}/{summary['assists']}",
                "adr": summary["adr"],
                "grade": summary.get("grade", "B"),
                "summary": ins.get("summary", ""),
                "review_url": review_url,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            created_notifs.append(notif)

            if self.discord_webhook_url:
                send_discord_notification(self.discord_webhook_url, summary, ins, review_url)

        now_iso = datetime.now(timezone.utc).isoformat()
        with self._lock:
            self.last_check_at = now_iso
            self.last_check_summary = (
                f"Imported {len(created_notifs)} new match(es)"
                if created_notifs
                else f"Checked at {now_iso[11:19]} UTC — up to date"
            )
            if created_notifs:
                self.notifications = (created_notifs + self.notifications)[:20]

        return {
            "added": len(created_notifs),
            "new_notifications": created_notifs,
            "crawl_notes": crawl_res.get("notes") or [],
            "errors": crawl_res.get("errors") or [],
            "status": self.status(),
        }


live_monitor = LiveMatchMonitor()
