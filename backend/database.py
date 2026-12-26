import os
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "cs2_coach.db"


def get_database_url() -> str:
    env_url = os.getenv("CS2_COACH_DB_URL")
    if env_url:
        return env_url
    return f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"


engine = create_engine(
    get_database_url(),
    connect_args={"check_same_thread": False},
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _migrate_sqlite_columns() -> None:
    """Safely add new optional columns to existing SQLite player_profiles tables."""
    if not str(engine.url).startswith("sqlite"):
        return
    new_columns = [
        ("steam_auth_code", "VARCHAR"),
        ("last_share_code", "VARCHAR"),
        ("steam_api_key", "VARCHAR"),
        ("leetify_api_key", "VARCHAR"),
        ("csstats_snapshot_json", "TEXT"),
    ]
    with engine.begin() as conn:
        rows = conn.execute(text("PRAGMA table_info(player_profiles)")).fetchall()
        existing = {row[1] for row in rows}
        for col_name, col_type in new_columns:
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE player_profiles ADD COLUMN {col_name} {col_type}"))


def init_db():
    from backend import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _migrate_sqlite_columns()
