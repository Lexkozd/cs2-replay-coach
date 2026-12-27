from typing import Any

import httpx

from backend.http_utils import get_system_ssl_context

LEETIFY_BASE = "https://api-public.cs-prod.leetify.com"
STEAM_STATS_URL = "https://api.steampowered.com/ISteamUserStats/GetUserStatsForGame/v2/"


class ExternalStatsError(Exception):
    """Raised when an external stats provider request fails."""


def fetch_leetify_profile(steam_id: str, api_key: str) -> dict[str, Any]:
    sid = (steam_id or "").strip()
    key = (api_key or "").strip()
    if not sid:
        raise ExternalStatsError("SteamID64 is required to fetch Leetify stats.")
    if not key:
        raise ExternalStatsError("A Leetify Public API key is required (get one free at leetify.com/app/developer).")

    headers = {
        "_leetify_key": key,
        "Authorization": f"Bearer {key}",
        "Accept": "application/json",
    }

    with httpx.Client(timeout=15.0, verify=get_system_ssl_context()) as client:
        try:
            prof_res = client.get(f"{LEETIFY_BASE}/v3/profile", params={"steam64_id": sid}, headers=headers)
        except httpx.HTTPError as exc:
            raise ExternalStatsError(f"Failed to reach Leetify API: {exc}") from exc

        if prof_res.status_code == 401:
            raise ExternalStatsError("Leetify API key was rejected (401 Unauthorized).")
        if prof_res.status_code == 404:
            raise ExternalStatsError("No public Leetify profile found for this SteamID64.")
        if prof_res.status_code == 429:
            raise ExternalStatsError("Leetify API rate limit hit (429). Please retry shortly.")
        if prof_res.status_code != 200:
            raise ExternalStatsError(f"Leetify API returned HTTP {prof_res.status_code}.")

        profile = prof_res.json() if prof_res.content else {}

        recent_matches: list[dict[str, Any]] = []
        try:
            m_res = client.get(f"{LEETIFY_BASE}/v3/profile/matches", params={"steam64_id": sid}, headers=headers)
            if m_res.status_code == 200 and m_res.content:
                raw_matches = m_res.json()
                if isinstance(raw_matches, list):
                    recent_matches = raw_matches[:15]
                elif isinstance(raw_matches, dict):
                    recent_matches = (raw_matches.get("matches") or raw_matches.get("data") or [])[:15]
        except Exception:
            pass

    raw_list = recent_matches or (profile.get("recent_matches") or [])[:15]
    normalized = [_normalize_leetify_match(m, sid) for m in raw_list if isinstance(m, dict)]

    return {
        "steam64_id": sid,
        "profile": profile,
        "recent_matches": normalized,
    }


def _normalize_leetify_match(m: dict[str, Any], steam_id: str) -> dict[str, Any]:
    """Attach consistent score, K/D/A, outcome, replay_url, and match_url fields."""
    out = dict(m)
    match_id = str(m.get("id") or m.get("gameId") or m.get("match_id") or "")
    out["id"] = match_id
    out["map_name"] = m.get("map_name") or m.get("mapName") or m.get("map") or "unknown"
    out["data_source"] = m.get("data_source") or m.get("dataSource") or "matchmaking"
    out["finished_at"] = m.get("finished_at") or m.get("finishedAt") or m.get("date") or None
    out["replay_url"] = m.get("replay_url") or m.get("replayUrl") or m.get("demo_url") or ""
    out["match_url"] = f"https://leetify.com/app/match-details/{match_id}" if match_id else ""

    # Find focus player inside stats list if available
    player_row = None
    stats_list = m.get("stats")
    if isinstance(stats_list, list):
        for s in stats_list:
            if isinstance(s, dict) and str(s.get("steam64_id") or s.get("steamId") or "") == steam_id:
                player_row = s
                break

    score_team = None
    score_enemy = None
    raw_score = m.get("score")
    if isinstance(raw_score, (list, tuple)) and len(raw_score) >= 2:
        score_team, score_enemy = raw_score[0], raw_score[1]
    elif isinstance(m.get("team_scores"), list) and len(m["team_scores"]) >= 2:
        ts = m["team_scores"]
        my_team_num = player_row.get("initial_team_number") if player_row else None
        if my_team_num is not None:
            mine = next((t.get("score") for t in ts if t.get("team_number") == my_team_num), None)
            theirs = next((t.get("score") for t in ts if t.get("team_number") != my_team_num), None)
            if mine is not None and theirs is not None:
                score_team, score_enemy = mine, theirs
        if score_team is None:
            score_team = ts[0].get("score")
            score_enemy = ts[1].get("score")

    out["score_team"] = score_team
    out["score_enemy"] = score_enemy
    out["score_display"] = (
        f"{score_team}-{score_enemy}"
        if score_team is not None and score_enemy is not None
        else ""
    )

    raw_outcome = str(m.get("outcome") or m.get("result") or "").upper()
    if raw_outcome in {"WIN", "W"}:
        outcome = "WIN"
    elif raw_outcome in {"LOSS", "L", "LOSE"}:
        outcome = "LOSS"
    elif raw_outcome in {"TIE", "DRAW", "T"}:
        outcome = "TIE"
    elif score_team is not None and score_enemy is not None:
        outcome = "WIN" if score_team > score_enemy else ("LOSS" if score_team < score_enemy else "TIE")
    else:
        outcome = ""
    out["outcome"] = outcome

    if player_row:
        kills = player_row.get("total_kills", player_row.get("kills"))
        deaths = player_row.get("total_deaths", player_row.get("deaths"))
        assists = player_row.get("total_assists", player_row.get("assists"))
        if kills is not None and deaths is not None:
            out["kills"] = int(kills)
            out["deaths"] = int(deaths)
            out["assists"] = int(assists or 0)
            out["kda_display"] = f"{out['kills']}/{out['deaths']}/{out['assists']}"
    return out


def fetch_steam_cs2_stats(steam_id: str, api_key: str) -> dict[str, Any]:
    sid = (steam_id or "").strip()
    key = (api_key or "").strip()
    if not sid:
        raise ExternalStatsError("SteamID64 is required to fetch Steam CS2 stats.")
    if not key:
        raise ExternalStatsError("Steam Web API Key is required (steamcommunity.com/dev/apikey).")

    try:
        with httpx.Client(timeout=15.0, verify=get_system_ssl_context()) as client:
            res = client.get(
                STEAM_STATS_URL,
                params={"appid": "730", "key": key, "steamid": sid},
            )
    except httpx.HTTPError as exc:
        raise ExternalStatsError(f"Failed to reach Steam Web API: {exc}") from exc

    if res.status_code == 403:
        raise ExternalStatsError(
            "Steam API denied access (403). Check your API key and ensure CS2 Game Details are Public in Steam Privacy Settings."
        )
    if res.status_code != 200:
        raise ExternalStatsError(f"Steam Web API returned HTTP {res.status_code}.")

    data = res.json() if res.content else {}
    raw_stats = (data.get("playerstats") or {}).get("stats") or []
    stat_map = {item["name"]: item["value"] for item in raw_stats if "name" in item and "value" in item}

    kills = int(stat_map.get("total_kills", 0))
    deaths = int(stat_map.get("total_deaths", 0))
    headshots = int(stat_map.get("total_kills_headshot", 0))
    wins = int(stat_map.get("total_wins", 0))
    rounds = int(stat_map.get("total_rounds_played", 0))
    mvps = int(stat_map.get("total_mvps", 0))
    damage = int(stat_map.get("total_damage_done", 0))
    time_played_sec = int(stat_map.get("total_time_played", 0))
    matches_played = int(stat_map.get("total_matches_played", 0))
    matches_won = int(stat_map.get("total_matches_won", 0))

    return {
        "steam64_id": sid,
        "kills": kills,
        "deaths": deaths,
        "kd_ratio": round(kills / max(deaths, 1), 2),
        "headshots": headshots,
        "hs_pct": round((headshots / kills * 100.0) if kills else 0.0, 1),
        "wins": wins,
        "rounds_played": rounds,
        "win_pct": round((wins / rounds * 100.0) if rounds else 0.0, 1),
        "matches_played": matches_played,
        "matches_won": matches_won,
        "mvps": mvps,
        "total_damage": damage,
        "time_played_hours": round(time_played_sec / 3600.0, 1),
    }
