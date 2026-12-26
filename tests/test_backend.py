import os
from pathlib import Path
import sys
import tempfile

import pytest

# Isolate tests on a temp SQLite database before importing app modules
_TMP_DB = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_TMP_DB.close()
os.environ["CS2_COACH_DB_URL"] = f"sqlite:///{Path(_TMP_DB.name).as_posix()}"

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from fastapi.testclient import TestClient

from backend.coaching import compute_percentile
from backend.database import SessionLocal, init_db
from backend.main import app
from backend.models import Match, PlayerProfile, PlayerStat, RankBenchmark
import backend.parser as parser_mod
from backend.seed import RANK_TIERS, seed_database

FIXTURE_PATH = PROJECT_ROOT / "tests" / "fixtures" / "sample_mirage_match.cs2demo.json"


@pytest.fixture(scope="module")
def client():
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    with TestClient(app) as c:
        yield c


def test_health_and_demoparser2_available(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["demoparser2_available"] is True
    assert parser_mod.DEMOPARSER2_AVAILABLE is True
    assert data["rank_tiers"] == RANK_TIERS


def test_seed_has_benchmarks_only_and_no_example_matches():
    db = SessionLocal()
    try:
        assert db.query(RankBenchmark).count() == 40
        assert db.query(Match).count() == 0
        assert db.query(PlayerProfile).count() == 0
    finally:
        db.close()


def test_percentile_direction_inversion():
    assert compute_percentile(90, 76, 12, True) > 80
    assert compute_percentile(60, 76, 12, True) < 20
    assert compute_percentile(50, 67, 10, False) > 90
    assert compute_percentile(85, 67, 10, False) < 10
    assert compute_percentile(999, 50, 10, True) == 99.0
    assert compute_percentile(-999, 50, 10, True) == 1.0


def test_profile_crud(client):
    res = client.post(
        "/api/profiles",
        json={"display_name": "Sasha", "steam_id": "76561198000000001", "rank_tier": "10k-15k (Blue)"},
    )
    assert res.status_code == 200
    profile = res.json()
    assert profile["display_name"] == "Sasha"
    assert profile["steam_id"] == "76561198000000001"
    assert profile["rank_tier"] == "10k-15k (Blue)"
    assert profile["match_count"] == 0

    listed = client.get("/api/profiles").json()
    assert len(listed) == 1

    patched = client.patch(
        f"/api/profiles/{profile['id']}",
        json={"rank_tier": "15k-20k (Purple)"},
    )
    assert patched.status_code == 200
    assert patched.json()["rank_tier"] == "15k-20k (Purple)"

    # Delete a temporary second profile
    p2 = client.post(
        "/api/profiles",
        json={"display_name": "Alt", "rank_tier": "5k-10k (Light Blue)"},
    ).json()
    del_res = client.delete(f"/api/profiles/{p2['id']}")
    assert del_res.status_code == 200
    assert len(client.get("/api/profiles").json()) == 1


def test_upload_rejects_json_and_invalid_dem(client):
    profile = client.get("/api/profiles").json()[0]

    # Reject .json files explicitly
    res_json = client.post(
        "/api/demos/upload",
        files={"file": ("sample_mirage_match.cs2demo.json", b"{}", "application/json")},
        data={"profile_id": str(profile["id"])},
    )
    assert res_json.status_code == 400
    assert ".dem" in res_json.json()["detail"].lower()

    # Reject invalid .dem binary
    res_dem = client.post(
        "/api/demos/upload",
        files={"file": ("broken_replay.dem", b"not a valid cs2 dem binary", "application/octet-stream")},
        data={"profile_id": str(profile["id"])},
    )
    assert res_dem.status_code == 400
    assert "dem" in res_dem.json()["detail"].lower()


def test_dem_upload_insights_trends_and_crowdsourced_benchmarks(client, monkeypatch):
    profile = client.get("/api/profiles").json()[0]
    tier = "10k-15k (Blue)"

    before = client.get("/api/benchmarks", params={"rank_tier": tier}).json()
    before_crowd = before[0]["crowd_sample_count"]

    # Feed real sample event data through the .dem extraction hook
    monkeypatch.setattr(
        parser_mod,
        "extract_events_from_dem",
        lambda _path: parser_mod.extract_events_from_json(FIXTURE_PATH),
    )

    res = client.post(
        "/api/demos/upload",
        files={"file": ("mirage_match.dem", b"stub-dem-bytes", "application/octet-stream")},
        data={"profile_id": str(profile["id"]), "rank_tier": tier},
    )
    assert res.status_code == 200
    payload = res.json()
    match_id = payload["match"]["id"]
    assert payload["match"]["profile_id"] == profile["id"]
    assert payload["match"]["map_name"] == "de_mirage"
    assert payload["match"]["player_count"] == 10
    assert payload["crowd_peers_added"] == 9

    after = client.get("/api/benchmarks", params={"rank_tier": tier}).json()
    assert after[0]["crowd_sample_count"] == before_crowd + 9

    # Profile match filtering
    matches = client.get("/api/matches", params={"profile_id": profile["id"]}).json()
    assert len(matches) == 1
    assert matches[0]["id"] == match_id

    # Insights & rank tier override
    ins = client.get(f"/api/matches/{match_id}/insights").json()
    assert len(ins["stats"]) == 8
    low_pct = client.get(f"/api/matches/{match_id}/insights", params={"rank_tier": RANK_TIERS[0]}).json()["overall_percentile"]
    high_pct = client.get(f"/api/matches/{match_id}/insights", params={"rank_tier": RANK_TIERS[-1]}).json()["overall_percentile"]
    assert low_pct > high_pct

    # Trends scoped to profile
    trends = client.get("/api/trends", params={"profile_id": profile["id"], "rank_tier": tier}).json()
    assert len(trends["points"]) == 1
    assert trends["points"][0]["match_id"] == match_id

    # Deleting profile cascades its matches
    del_prof = client.delete(f"/api/profiles/{profile['id']}")
    assert del_prof.status_code == 200
    assert client.get("/api/matches").json() == []
