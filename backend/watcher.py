from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from backend.models import Match, PlayerProfile, PlayerStat
from backend.parser import DemoParseError, parse_replay_file, update_crowdsourced_benchmarks

SUPPORTED_EXTENSIONS = (".dem",)


class ReplayFolderWatcher:
    def __init__(self) -> None:
        self.watch_dir: str = ""
        self.default_rank_tier: str = "10k-15k (Blue)"
        self.profile_id: int | None = None
        self.enabled: bool = False
        self.last_scan_at: str | None = None
        self.last_scan_added: int = 0
        self.ingested_files: list[str] = []

    def configure(
        self,
        watch_dir: str,
        default_rank_tier: str,
        enabled: bool,
        profile_id: int | None = None,
    ) -> dict[str, Any]:
        self.watch_dir = watch_dir.strip()
        self.default_rank_tier = default_rank_tier
        self.enabled = enabled
        self.profile_id = profile_id
        return self.status()

    def status(self) -> dict[str, Any]:
        return {
            "watch_dir": self.watch_dir,
            "default_rank_tier": self.default_rank_tier,
            "profile_id": self.profile_id,
            "enabled": self.enabled,
            "last_scan_at": self.last_scan_at,
            "last_scan_added": self.last_scan_added,
            "ingested_files": self.ingested_files[-20:],
        }

    def scan(self, db: Session, profile_id: int | None = None) -> dict[str, Any]:
        self.last_scan_at = datetime.now(timezone.utc).isoformat()
        target_profile_id = profile_id if profile_id is not None else self.profile_id

        if not self.watch_dir:
            self.last_scan_added = 0
            return {"added": 0, "skipped": 0, "errors": ["No watch folder configured."], **self.status()}

        if target_profile_id is None:
            self.last_scan_added = 0
            return {"added": 0, "skipped": 0, "errors": ["No player profile selected for watcher."], **self.status()}

        profile = db.query(PlayerProfile).filter(PlayerProfile.id == target_profile_id).first()
        if not profile:
            self.last_scan_added = 0
            return {"added": 0, "skipped": 0, "errors": ["Selected player profile was not found."], **self.status()}

        folder = Path(self.watch_dir)
        if not folder.exists() or not folder.is_dir():
            self.last_scan_added = 0
            return {"added": 0, "skipped": 0, "errors": [f"Folder does not exist: {folder}"], **self.status()}

        existing = {
            row[0]
            for row in db.query(Match.filename)
            .filter(Match.profile_id == profile.id, Match.filename.isnot(None))
            .all()
        }
        added = 0
        skipped = 0
        errors: list[str] = []

        candidates = [
            p for p in sorted(folder.iterdir())
            if p.is_file() and p.name.lower().endswith(SUPPORTED_EXTENSIONS)
        ]

        rank_tier = self.default_rank_tier or profile.rank_tier
        for path in candidates:
            if path.name in existing:
                skipped += 1
                continue
            try:
                parsed, source = parse_replay_file(
                    path,
                    focus_player_query=profile.steam_id or profile.display_name,
                    secondary_query=profile.display_name,
                )
                now = datetime.now(timezone.utc)
                match = Match(
                    profile_id=profile.id,
                    filename=path.name,
                    map_name=parsed["map_name"],
                    played_at=now,
                    rank_tier=rank_tier,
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
                update_crowdsourced_benchmarks(db, rank_tier, stat_rows)
                self.ingested_files.append(path.name)
                added += 1
            except DemoParseError as exc:
                db.rollback()
                errors.append(f"{path.name}: {exc}")

        self.last_scan_added = added
        return {"added": added, "skipped": skipped, "errors": errors, **self.status()}


watcher = ReplayFolderWatcher()
