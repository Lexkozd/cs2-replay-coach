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
import backend.main as main_mod
from backend.models import Match, PlayerProfile, RankBenchmark
import backend.parser as parser_mod
from backend.seed import RANK_TIERS, seed_database
from backend.steam_sync import SteamSyncError, decode_share_code

FIXTURE_PATH = PROJECT_ROOT / "tests" / "fixtures" / "sample_mirage_match.cs2demo.json"
VALID_SAMPLE_SHARE_CODE = "CSGO-O4J4E-z7P2A-334aF-9bKqB-x6zQN"


@pytest.fixture(scope="module")
def client():
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    with TestClient(main_mod.app) as c:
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


def test_decode_share_code_valid_and_invalid():
    decoded = decode_share_code(VALID_SAMPLE_SHARE_CODE)
    assert decoded["share_code"] == VALID_SAMPLE_SHARE_CODE
    assert decoded["match_id"].isdigit()
    assert decoded["outcome_id"].isdigit()
    assert decoded["token"].isdigit()
    assert decoded["steam_launch_url"].startswith("steam://rungame/730/")

    with pytest.raises(SteamSyncError):
        decode_share_code("NOT-A-VALID-CODE")


def test_profile_crud_and_tokens(client):
    res = client.post(
        "/api/profiles",
        json={
            "display_name": "Sasha",
            "steam_id": "76561198000000001",
            "rank_tier": "10k-15k (Blue)",
            "steam_auth_code": "ABCD-12345-EFGH",
        },
    )
    assert res.status_code == 200
    profile = res.json()
    assert profile["display_name"] == "Sasha"
    assert profile["steam_auth_code"] == "ABCD-12345-EFGH"

    patched = client.patch(
        f"/api/profiles/{profile['id']}",
        json={
            "rank_tier": "15k-20k (Purple)",
            "csstats_snapshot": {"rating": 1.18, "adr": 84.2, "kd": 1.21},
        },
    )
    assert patched.status_code == 200
    assert patched.json()["rank_tier"] == "15k-20k (Purple)"
    assert patched.json()["csstats_snapshot"]["rating"] == 1.18


def test_steam_sync_and_external_stats_endpoints(client, monkeypatch):
    profile = client.get("/api/profiles").json()[0]

    # Add share code manually
    add_res = client.post(
        "/api/steam/matches",
        json={"profile_id": profile["id"], "share_code": VALID_SAMPLE_SHARE_CODE},
    )
    assert add_res.status_code == 200
    sm_id = add_res.json()["id"]
    assert add_res.json()["status"] == "DISCOVERED"

    listed = client.get("/api/steam/matches", params={"profile_id": profile["id"]}).json()
    assert len(listed) == 1

    # Mock sync endpoint
    monkeypatch.setattr(
        main_mod,
        "sync_steam_matches",
        lambda sid, auth, last, key: [decode_share_code("CSGO-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE")],
    )
    sync_res = client.post(
        "/api/steam/sync-matches",
        json={
            "profile_id": profile["id"],
            "steam_id": "76561198000000001",
            "auth_code": "AUTH-TEST-123",
            "last_share_code": VALID_SAMPLE_SHARE_CODE,
            "api_key": "STEAM-KEY-TEST",
        },
    )
    assert sync_res.status_code == 200
    assert sync_res.json()["added"] == 1

    # Mock Leetify & Steam stats endpoints
    monkeypatch.setattr(
        main_mod,
        "fetch_leetify_profile",
        lambda sid, key: {"steam64_id": sid, "profile": {"name": "Sasha", "winrate": 0.56}, "recent_matches": []},
    )
    l_res = client.post("/api/external/leetify", json={"steam_id": "76561198000000001", "api_key": "test"})
    assert l_res.status_code == 200
    assert l_res.json()["profile"]["winrate"] == 0.56

    monkeypatch.setattr(
        main_mod,
        "fetch_steam_cs2_stats",
        lambda sid, key: {"steam64_id": sid, "kills": 1200, "deaths": 1000, "kd_ratio": 1.2},
    )
    s_res = client.post("/api/external/steam-stats", json={"steam_id": "76561198000000001", "api_key": "test"})
    assert s_res.status_code == 200
    assert s_res.json()["kd_ratio"] == 1.2

    # Mock Stat Engine online crawler endpoint
    monkeypatch.setattr(
        main_mod,
        "crawl_player_online",
        lambda query, steam_api_key="", **kwargs: {
            "query": query,
            "resolved_steam_id": "76561198386265483",
            "display_name": "donk666",
            "sources": [{"id": "faceit_public", "status": "ok"}],
            "aggregated_kpis": {"adr": 113.8, "kd_ratio": 1.45, "hs_pct": 60.0},
            "online_maps": [{"map_name": "de_mirage", "matches": 973, "win_rate": 68.0}],
        },
    )
    c_res = client.post("/api/stat-engine/crawl", json={"query": "76561198386265483"})
    assert c_res.status_code == 200
    assert c_res.json()["display_name"] == "donk666"
    assert c_res.json()["aggregated_kpis"]["adr"] == 113.8

    # Live monitor status & configure + batch demo crawl endpoint
    mon_status = client.get("/api/monitor/status")
    assert mon_status.status_code == 200
    assert mon_status.json()["enabled"] is False

    mon_cfg = client.post(
        "/api/monitor/configure",
        json={"enabled": False, "profile_id": profile["id"], "interval_seconds": 90},
    )
    assert mon_cfg.status_code == 200
    assert mon_cfg.json()["interval_seconds"] == 90

    batch_res = client.post(
        "/api/stat-engine/crawl-demos",
        json={"profile_id": profile["id"], "max_demos": 2},
    )
    assert batch_res.status_code == 200
    assert "discovered_urls" in batch_res.json()

    client.delete(f"/api/steam/matches/{sm_id}")


def test_profile_with_share_code_and_sync_preserves_starting_code(client, monkeypatch):
    alt_code = "CSGO-O4J4E-z7P2A-334aF-9bKqB-x6zQN"
    res = client.post(
        "/api/profiles",
        json={
            "display_name": "AutoSyncPlayer",
            "steam_id": "76561198000000099",
            "rank_tier": "10k-15k (Blue)",
            "steam_auth_code": "AUTH-AUTO-999",
            "last_share_code": f"steam://rungame/730/76561202255233023/+csgo_download_match%20{alt_code}",
            "steam_api_key": "STEAM-KEY-999",
        },
    )
    assert res.status_code == 200
    p = res.json()
    assert p["last_share_code"] == alt_code

    # Starting share code must appear immediately without needing a separate manual add
    initial_matches = client.get("/api/steam/matches", params={"profile_id": p["id"]}).json()
    assert len(initial_matches) == 1
    assert initial_matches[0]["share_code"] == alt_code

    # Delete it and verify sync-matches re-adds the starting share code even when Valve returns 0 newer codes
    client.delete(f"/api/steam/matches/{initial_matches[0]['id']}")
    assert client.get("/api/steam/matches", params={"profile_id": p["id"]}).json() == []

    monkeypatch.setattr(main_mod, "sync_steam_matches", lambda sid, auth, last, key: [])
    sync_res = client.post(
        "/api/steam/sync-matches",
        json={"profile_id": p["id"]},
    )
    assert sync_res.status_code == 200
    sync_data = sync_res.json()
    assert sync_data["added"] == 1
    assert sync_data["starting_code_decoded"]["share_code"] == alt_code
    assert len(sync_data["matches"]) == 1
    assert sync_data["matches"][0]["share_code"] == alt_code

    client.delete(f"/api/profiles/{p['id']}")


def test_upload_rejects_json_and_invalid_dem(client):
    profile = client.get("/api/profiles").json()[0]
    res_json = client.post(
        "/api/demos/upload",
        files={"file": ("sample.cs2demo.json", b"{}", "application/json")},
        data={"profile_id": str(profile["id"])},
    )
    assert res_json.status_code == 400

    res_dem = client.post(
        "/api/demos/upload",
        files={"file": ("broken_replay.dem", b"not a valid cs2 dem binary", "application/octet-stream")},
        data={"profile_id": str(profile["id"])},
    )
    assert res_dem.status_code == 400
    assert "dem" in res_dem.json()["detail"].lower()


def test_dem_upload_saves_replay_2d_and_insights(client, monkeypatch):
    profile = client.get("/api/profiles").json()[0]
    tier = "10k-15k (Blue)"

    def fake_extract(_path):
        header, deaths, hurts, blinds, round_ends, extra_meta = parser_mod.extract_events_from_json(FIXTURE_PATH)
        extra_meta["sampled_ticks"] = [
            {
                "steamid": "76561198000000001",
                "tick": 1000,
                "total_rounds_played": 0,
                "X": -1000,
                "Y": 200,
                "Z": -100,
                "yaw": 90,
                "health": 100,
                "is_alive": True,
                "team_num": 3,
            },
            {
                "steamid": "76561198000000001",
                "tick": 1016,
                "total_rounds_played": 0,
                "X": -950,
                "Y": 260,
                "Z": -100,
                "yaw": 75,
                "health": 100,
                "is_alive": True,
                "team_num": 3,
            },
        ]
        return header, deaths, hurts, blinds, round_ends, extra_meta

    monkeypatch.setattr(parser_mod, "extract_events_from_dem", fake_extract)

    res = client.post(
        "/api/demos/upload",
        files={"file": ("mirage_match.dem", b"stub-dem-bytes", "application/octet-stream")},
        data={"profile_id": str(profile["id"]), "rank_tier": tier},
    )
    assert res.status_code == 200
    payload = res.json()
    match_id = payload["match"]["id"]
    assert payload["match"]["has_replay"] is True
    assert payload["crowd_peers_added"] == 9

    replay_res = client.get(f"/api/matches/{match_id}/replay")
    assert replay_res.status_code == 200
    replay_data = replay_res.json()
    assert replay_data["map_name"] == "de_mirage"
    assert len(replay_data["rounds"]) >= 1
    assert len(replay_data["rounds"][0]["frames"]) == 2

    # Customize match label, color tag, tags, notes, and favorite
    patch_res = client.patch(
        f"/api/matches/{match_id}",
        json={
            "custom_label": "5-Stack Mirage Comeback",
            "color_tag": "magenta",
            "tags": ["Clutch", "5-Stack", "VOD Review"],
            "notes": "Fix A-ramp smoke timing on round 7",
            "is_favorite": True,
        },
    )
    assert patch_res.status_code == 200
    patched_match = patch_res.json()
    assert patched_match["custom_label"] == "5-Stack Mirage Comeback"
    assert patched_match["color_tag"] == "magenta"
    assert patched_match["tags"] == ["Clutch", "5-Stack", "VOD Review"]
    assert patched_match["notes"] == "Fix A-ramp smoke timing on round 7"
    assert patched_match["is_favorite"] is True

    # Cleanup
    assert client.delete(f"/api/profiles/{profile['id']}").status_code == 200
    assert client.get("/api/matches").json() == []


def test_steam_gcpd_html_parsing_and_scan_endpoint(client):
    sample_gcpd_html = """
    <html><body>
      <table class="csgo_scoreboard_inner_left">
        <tr><td>Premier Mirage</td></tr>
        <tr><td>2026-12-26 21:05:12 GMT</td></tr>
        <tr><td>Match Duration: 36:14</td></tr>
        <tr><td><a href="http://replay142.valve.net/730/003681234567890123456_1234567890.dem.bz2">Download GOTV Replay</a></td></tr>
      </table>
      <table class="csgo_scoreboard_inner_right">
        <tr><th>Player Name</th><th>Ping</th><th>K</th><th>A</th><th>D</th><th>MVPs</th><th>HSP</th><th>Score</th></tr>
        <tr>
          <td><a class="linkTitle" href="https://steamcommunity.com/profiles/76561198000000777">Lexkozd</a></td>
          <td>24</td><td>24</td><td>5</td><td>12</td><td>★4</td><td>58%</td><td>60</td>
        </tr>
        <tr><td class="csgo_scoreboard_score" colspan="8">13 : 8</td></tr>
        <tr>
          <td><a class="linkTitle" href="https://steamcommunity.com/profiles/76561198000000888">EnemyOne</a></td>
          <td>31</td><td>15</td><td>2</td><td>18</td><td>★1</td><td>40%</td><td>38</td>
        </tr>
      </table>
    </body></html>
    """
    res = client.post(
        "/api/steam/gcpd/scan",
        json={
            "steam_id": "76561198000000777",
            "focus_player_name": "Lexkozd",
            "html_content": sample_gcpd_html,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["source"]["status"] == "ok"
    assert len(body["matches"]) == 1
    m = body["matches"][0]
    assert m["map_name"] == "de_mirage"
    assert m["score_display"] == "13 - 8"
    assert m["outcome"] == "WIN"
    assert m["demo_url"] == "http://replay142.valve.net/730/003681234567890123456_1234567890.dem.bz2"
    assert len(m["teams"]) == 2
    assert m["teams"][0]["players"][0]["is_focus"] is True
    assert body["data"]["avg_kd"] == 2.0
    assert body["data"]["avg_hs"] == 58.0


def test_direct_dem_download_to_pc_endpoint(client, monkeypatch, tmp_path):
    p_res = client.post(
        "/api/profiles",
        json={"display_name": "DirectDemPlayer", "steam_id": "76561198000000555", "rank_tier": "10k-15k (Blue)"},
    )
    assert p_res.status_code == 200
    pid = p_res.json()["id"]

    monkeypatch.setattr(main_mod, "get_demo_downloads_dir", lambda: tmp_path)

    def fake_download(url, dest_dir):
        out = dest_dir / "valve_direct_test.dem"
        out.write_bytes(b"PBDEMS2-test-payload")
        return out

    monkeypatch.setattr(main_mod, "download_demo_from_url", fake_download)

    dl_res = client.post(
        "/api/steam/download-and-analyze",
        json={
            "profile_id": pid,
            "demo_url": "http://replay142.valve.net/730/valve_direct_test.dem.bz2",
            "analyze": False,
        },
    )
    assert dl_res.status_code == 200
    data = dl_res.json()
    assert data["filename"] == "valve_direct_test.dem"
    assert data["download_file_url"] == "/api/demos/file/valve_direct_test.dem"

    file_res = client.get(data["download_file_url"])
    assert file_res.status_code == 200
    assert file_res.content == b"PBDEMS2-test-payload"

    client.delete(f"/api/profiles/{pid}")


