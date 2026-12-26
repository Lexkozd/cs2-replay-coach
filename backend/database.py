import os
from pathlib import Path

from sqlalchemy import create_engine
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


def init_db():
    from backend import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
