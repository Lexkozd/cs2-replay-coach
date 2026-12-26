from sqlalchemy.orm import Session

from backend.models import RankBenchmark

RANK_TIERS = [
    "0-5k (Grey)",
    "5k-10k (Light Blue)",
    "10k-15k (Blue)",
    "15k-20k (Purple)",
    "20k+ (Pink/Red)",
]

STAT_METADATA = {
    "kast_pct": {
        "label": "KAST %",
        "category": "Decision-Making",
        "unit": "%",
        "higher_is_better": True,
        "win_correlation": 0.92,
    },
    "adr": {
        "label": "ADR",
        "category": "Combat",
        "unit": "dmg",
        "higher_is_better": True,
        "win_correlation": 0.88,
    },
    "untraded_death_pct": {
        "label": "Untraded Deaths %",
        "category": "Decision-Making",
        "unit": "%",
        "higher_is_better": False,
        "win_correlation": 0.84,
    },
    "kd_ratio": {
        "label": "K/D Ratio",
        "category": "Combat",
        "unit": "",
        "higher_is_better": True,
        "win_correlation": 0.82,
    },
    "opening_duel_win_pct": {
        "label": "Opening Duel Win %",
        "category": "Combat",
        "unit": "%",
        "higher_is_better": True,
        "win_correlation": 0.78,
    },
    "utility_damage_per_round": {
        "label": "Utility Dmg / Rd",
        "category": "Decision-Making",
        "unit": "dmg",
        "higher_is_better": True,
        "win_correlation": 0.71,
    },
    "flash_assists_per_match": {
        "label": "Flash Assists",
        "category": "Decision-Making",
        "unit": "",
        "higher_is_better": True,
        "win_correlation": 0.65,
    },
    "hs_pct": {
        "label": "Headshot %",
        "category": "Combat",
        "unit": "%",
        "higher_is_better": True,
        "win_correlation": 0.58,
    },
}

STAT_KEYS = list(STAT_METADATA.keys())

# (mean, std_dev, p25, p50, p75) per CS2 Premier rank tier
BENCHMARK_TABLE = {
    "0-5k (Grey)": {
        "adr": (63.0, 14.0, 53.6, 63.0, 72.4),
        "kast_pct": (61.5, 9.0, 55.4, 61.5, 67.6),
        "hs_pct": (32.0, 10.0, 25.3, 32.0, 38.7),
        "kd_ratio": (0.86, 0.24, 0.70, 0.86, 1.02),
        "opening_duel_win_pct": (44.0, 16.0, 33.2, 44.0, 54.8),
        "utility_damage_per_round": (2.2, 1.8, 1.0, 2.2, 3.4),
        "flash_assists_per_match": (1.1, 1.0, 0.4, 1.1, 1.8),
        "untraded_death_pct": (78.0, 11.0, 85.4, 78.0, 70.6),
    },
    "5k-10k (Light Blue)": {
        "adr": (70.0, 13.5, 60.9, 70.0, 79.1),
        "kast_pct": (65.5, 8.5, 59.8, 65.5, 71.2),
        "hs_pct": (37.5, 9.5, 31.1, 37.5, 43.9),
        "kd_ratio": (0.94, 0.23, 0.78, 0.94, 1.10),
        "opening_duel_win_pct": (47.5, 15.0, 37.4, 47.5, 57.6),
        "utility_damage_per_round": (3.4, 2.0, 2.1, 3.4, 4.7),
        "flash_assists_per_match": (1.8, 1.2, 1.0, 1.8, 2.6),
        "untraded_death_pct": (72.5, 10.5, 79.6, 72.5, 65.4),
    },
    "10k-15k (Blue)": {
        "adr": (76.5, 12.5, 68.1, 76.5, 84.9),
        "kast_pct": (69.5, 7.8, 64.2, 69.5, 74.8),
        "hs_pct": (43.0, 9.0, 36.9, 43.0, 49.1),
        "kd_ratio": (1.02, 0.22, 0.87, 1.02, 1.17),
        "opening_duel_win_pct": (50.0, 14.0, 40.6, 50.0, 59.4),
        "utility_damage_per_round": (4.8, 2.2, 3.3, 4.8, 6.3),
        "flash_assists_per_match": (2.6, 1.3, 1.7, 2.6, 3.5),
        "untraded_death_pct": (67.0, 10.0, 73.7, 67.0, 60.3),
    },
    "15k-20k (Purple)": {
        "adr": (82.5, 11.5, 74.7, 82.5, 90.3),
        "kast_pct": (73.0, 7.0, 68.3, 73.0, 77.7),
        "hs_pct": (48.0, 8.5, 42.3, 48.0, 53.7),
        "kd_ratio": (1.10, 0.21, 0.96, 1.10, 1.24),
        "opening_duel_win_pct": (53.0, 13.0, 44.2, 53.0, 61.8),
        "utility_damage_per_round": (6.2, 2.3, 4.6, 6.2, 7.8),
        "flash_assists_per_match": (3.5, 1.5, 2.5, 3.5, 4.5),
        "untraded_death_pct": (61.0, 9.5, 67.4, 61.0, 54.6),
    },
    "20k+ (Pink/Red)": {
        "adr": (89.0, 11.0, 81.6, 89.0, 96.4),
        "kast_pct": (76.8, 6.5, 72.4, 76.8, 81.2),
        "hs_pct": (53.5, 8.0, 48.1, 53.5, 58.9),
        "kd_ratio": (1.20, 0.20, 1.07, 1.20, 1.33),
        "opening_duel_win_pct": (56.5, 12.0, 48.4, 56.5, 64.6),
        "utility_damage_per_round": (7.8, 2.4, 6.2, 7.8, 9.4),
        "flash_assists_per_match": (4.6, 1.7, 3.5, 4.6, 5.7),
        "untraded_death_pct": (54.5, 9.0, 60.6, 54.5, 48.4),
    },
}


def seed_database(db: Session) -> dict:
    """Seed only static CS2 Premier rank benchmark baselines (no example matches)."""
    seeded_benchmarks = 0

    if db.query(RankBenchmark).count() == 0:
        for tier in RANK_TIERS:
            tier_data = BENCHMARK_TABLE[tier]
            for stat_key in STAT_KEYS:
                mean, std_dev, p25, p50, p75 = tier_data[stat_key]
                meta = STAT_METADATA[stat_key]
                db.add(
                    RankBenchmark(
                        rank_tier=tier,
                        stat_key=stat_key,
                        label=meta["label"],
                        category=meta["category"],
                        unit=meta["unit"],
                        higher_is_better=meta["higher_is_better"],
                        win_correlation=meta["win_correlation"],
                        mean=mean,
                        std_dev=std_dev,
                        p25=p25,
                        p50=p50,
                        p75=p75,
                        static_sample_count=500,
                        crowd_sample_count=0,
                    )
                )
                seeded_benchmarks += 1
        db.commit()

    return {"benchmarks": seeded_benchmarks}
