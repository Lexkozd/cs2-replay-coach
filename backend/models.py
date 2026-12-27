from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from backend.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PlayerProfile(Base):
    __tablename__ = "player_profiles"

    id = Column(Integer, primary_key=True, index=True)
    display_name = Column(String, nullable=False)
    steam_id = Column(String, nullable=True)
    rank_tier = Column(String, nullable=False)

    # Steam & external stats integration fields (optional)
    steam_auth_code = Column(String, nullable=True)
    last_share_code = Column(String, nullable=True)
    steam_api_key = Column(String, nullable=True)
    steam_session_cookie = Column(Text, nullable=True)
    leetify_api_key = Column(String, nullable=True)
    faceit_api_key = Column(String, nullable=True)
    csstats_snapshot_json = Column(Text, nullable=True)

    created_at = Column(DateTime, nullable=False, default=_utcnow)
    updated_at = Column(DateTime, nullable=False, default=_utcnow, onupdate=_utcnow)

    matches = relationship(
        "Match",
        back_populates="profile",
        cascade="all, delete-orphan",
    )
    steam_matches = relationship(
        "SteamMatch",
        back_populates="profile",
        cascade="all, delete-orphan",
    )


class Match(Base):
    __tablename__ = "matches"

    id = Column(Integer, primary_key=True, index=True)
    profile_id = Column(
        Integer,
        ForeignKey("player_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    filename = Column(String, nullable=True)
    dem_file_path = Column(String, nullable=True)
    map_name = Column(String, nullable=False, index=True)
    played_at = Column(DateTime, nullable=False, default=_utcnow)
    rank_tier = Column(String, nullable=False, index=True)
    score_team = Column(Integer, nullable=False)
    score_enemy = Column(Integer, nullable=False)
    result = Column(String, nullable=False)  # WIN | LOSS | TIE
    total_rounds = Column(Integer, nullable=False)
    source = Column(String, nullable=False, default="demo_upload")
    focus_player_steamid = Column(String, nullable=False)
    custom_label = Column(String, nullable=True)
    color_tag = Column(String, nullable=True)
    tags_json = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    is_favorite = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False, default=_utcnow)

    profile = relationship("PlayerProfile", back_populates="matches")
    player_stats = relationship(
        "PlayerStat",
        back_populates="match",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    replay = relationship(
        "MatchReplay",
        back_populates="match",
        uselist=False,
        cascade="all, delete-orphan",
    )


class MatchReplay(Base):
    __tablename__ = "match_replays"

    match_id = Column(
        Integer,
        ForeignKey("matches.id", ondelete="CASCADE"),
        primary_key=True,
    )
    replay_gzip = Column(LargeBinary, nullable=False)

    match = relationship("Match", back_populates="replay")


class SteamMatch(Base):
    __tablename__ = "steam_matches"

    id = Column(Integer, primary_key=True, index=True)
    profile_id = Column(
        Integer,
        ForeignKey("player_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    share_code = Column(String, nullable=False)
    match_id_decoded = Column(String, nullable=True)
    outcome_id_decoded = Column(String, nullable=True)
    token_decoded = Column(String, nullable=True)
    status = Column(String, nullable=False, default="DISCOVERED")  # DISCOVERED | ANALYZED
    demo_url = Column(String, nullable=True)
    linked_match_id = Column(Integer, nullable=True)
    discovered_at = Column(DateTime, nullable=False, default=_utcnow)

    profile = relationship("PlayerProfile", back_populates="steam_matches")


class PlayerStat(Base):
    __tablename__ = "player_stats"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, ForeignKey("matches.id", ondelete="CASCADE"), nullable=False, index=True)
    steam_id = Column(String, nullable=False, index=True)
    player_name = Column(String, nullable=False)
    team = Column(String, nullable=False)  # CT | T
    is_focus_player = Column(Boolean, nullable=False, default=False)

    # 8 Core CS2 KPIs
    adr = Column(Float, nullable=False, default=0.0)
    kast_pct = Column(Float, nullable=False, default=0.0)
    hs_pct = Column(Float, nullable=False, default=0.0)
    kd_ratio = Column(Float, nullable=False, default=0.0)
    opening_duel_win_pct = Column(Float, nullable=False, default=50.0)
    utility_damage_per_round = Column(Float, nullable=False, default=0.0)
    flash_assists_per_match = Column(Float, nullable=False, default=0.0)
    untraded_death_pct = Column(Float, nullable=False, default=0.0)

    # Raw counts
    kills = Column(Integer, nullable=False, default=0)
    deaths = Column(Integer, nullable=False, default=0)
    assists = Column(Integer, nullable=False, default=0)
    headshots = Column(Integer, nullable=False, default=0)
    total_damage = Column(Float, nullable=False, default=0.0)
    opening_kills = Column(Integer, nullable=False, default=0)
    opening_deaths = Column(Integer, nullable=False, default=0)
    utility_damage = Column(Float, nullable=False, default=0.0)
    enemies_flashed = Column(Integer, nullable=False, default=0)
    untraded_deaths = Column(Integer, nullable=False, default=0)

    match = relationship("Match", back_populates="player_stats")


class RankBenchmark(Base):
    __tablename__ = "rank_benchmarks"
    __table_args__ = (
        UniqueConstraint("rank_tier", "stat_key", name="uq_rank_tier_stat_key"),
    )

    id = Column(Integer, primary_key=True, index=True)
    rank_tier = Column(String, nullable=False, index=True)
    stat_key = Column(String, nullable=False, index=True)
    label = Column(String, nullable=False)
    category = Column(String, nullable=False)  # Combat | Decision-Making
    unit = Column(String, nullable=False, default="")
    higher_is_better = Column(Boolean, nullable=False, default=True)
    win_correlation = Column(Float, nullable=False, default=0.5)

    mean = Column(Float, nullable=False)
    std_dev = Column(Float, nullable=False)
    p25 = Column(Float, nullable=False)
    p50 = Column(Float, nullable=False)
    p75 = Column(Float, nullable=False)

    static_sample_count = Column(Integer, nullable=False, default=500)
    crowd_sample_count = Column(Integer, nullable=False, default=0)
