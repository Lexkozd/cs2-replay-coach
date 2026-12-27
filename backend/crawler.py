from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import html as html_lib
import json
import re
import ssl
import time
from typing import Any

import httpx

from backend.external_stats import (
    ExternalStatsError,
    fetch_leetify_profile,
    fetch_steam_cs2_stats,
)
from backend.http_utils import get_system_ssl_context

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) CS2ReplayCoach/2.0"
STEAMID64_RE = re.compile(r"\b(7656\d{13})\b")
STEAM_VANITY_RE = re.compile(r"steamcommunity\.com/id/([^/?#]+)", re.IGNORECASE)


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        return float(str(val).replace(",", "").replace("%", "").strip())
    except Exception:
        return default


def _safe_int(val: Any, default: int = 0) -> int:
    try:
        return int(round(float(str(val).replace(",", "").strip())))
    except Exception:
        return default


def _resolve_identifier(query: str, client: httpx.Client) -> tuple[str, str | None]:
    """
    Resolve a SteamID64, Steam profile URL (/profiles/ or /id/), or FACEIT nickname
    into (steam_id64, faceit_nickname_hint).
    """
    cleaned = (query or "").strip()
    if not cleaned:
        return "", None

    # Direct SteamID64 or /profiles/<steamid64>
    m_sid = STEAMID64_RE.search(cleaned)
    if m_sid:
        return m_sid.group(1), None

    # Steam custom vanity URL: steamcommunity.com/id/<vanity>
    m_vanity = STEAM_VANITY_RE.search(cleaned)
    if m_vanity:
        vanity = m_vanity.group(1)
        try:
            r = client.get(f"https://steamcommunity.com/id/{vanity}/")
            if r.status_code == 200:
                m_data = re.search(r'"steamid"\s*:\s*"(7656\d{13})"', r.text)
                if m_data:
                    return m_data.group(1), None
        except Exception:
            pass
        return "", vanity

    # Otherwise try FACEIT nickname lookup -> extracts CS2 SteamID64 if linked
    try:
        r = client.get(f"https://api.faceit.com/users/v1/nicknames/{cleaned}")
        if r.status_code == 200:
            payload = (r.json() or {}).get("payload") or {}
            cs2 = (payload.get("games") or {}).get("cs2") or {}
            csgo = (payload.get("games") or {}).get("csgo") or {}
            sid = str(cs2.get("game_id") or csgo.get("game_id") or "")
            if STEAMID64_RE.fullmatch(sid):
                return sid, payload.get("nickname") or cleaned
            return "", payload.get("nickname") or cleaned
    except Exception:
        pass

    # Fallback: try as Steam vanity name directly
    try:
        r = client.get(f"https://steamcommunity.com/id/{cleaned}/")
        if r.status_code == 200:
            m_data = re.search(r'"steamid"\s*:\s*"(7656\d{13})"', r.text)
            if m_data:
                return m_data.group(1), cleaned
    except Exception:
        pass

    return "", cleaned


def crawl_steam_community(steam_id: str, client: httpx.Client) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    """Crawl public Steam Community profile HTML + games list for identity, level, VAC, and CS2 hours."""
    t0 = time.perf_counter()
    url = f"https://steamcommunity.com/profiles/{steam_id}/"
    if not steam_id:
        return None, {
            "id": "steam_web",
            "name": "Steam Community Crawler",
            "status": "skipped",
            "latency_ms": 0,
            "detail": "No SteamID64 resolved.",
            "url": "",
        }

    try:
        res = client.get(url)
        latency = int((time.perf_counter() - t0) * 1000)
        if res.status_code == 429:
            return None, {
                "id": "steam_web",
                "name": "Steam Community Crawler",
                "status": "rate_limited",
                "latency_ms": latency,
                "detail": "Steam Community rate-limited this request (429).",
                "url": url,
            }
        if res.status_code != 200:
            return None, {
                "id": "steam_web",
                "name": "Steam Community Crawler",
                "status": "error",
                "latency_ms": latency,
                "detail": f"Steam returned HTTP {res.status_code}.",
                "url": url,
            }

        page = res.text
        is_private = "This profile is private." in page

        name_m = re.search(r'class="actual_persona_name">([^<]+)<', page)
        og_title = re.search(r'<meta\s+property="og:title"\s+content="([^"]+)"', page)
        persona = ""
        if name_m:
            persona = html_lib.unescape(name_m.group(1)).strip()
        elif og_title:
            persona = html_lib.unescape(og_title.group(1)).replace("Steam Community :: ", "").strip()

        avatar_m = re.search(
            r'playerAvatarAutoSizeInner[\s\S]{0,800}?<img[^>]+src="(https://avatars\.[^"]+)"',
            page,
        )
        if not avatar_m:
            avatar_m = re.search(r'<img[^>]+src="(https://avatars\.[^"]+?_full\.jpg)"', page)
        avatar_url = avatar_m.group(1) if avatar_m else ""

        level_m = re.search(r'friendPlayerLevelNum">(\d+)<', page)
        steam_level = int(level_m.group(1)) if level_m else None

        vac_banned = bool(re.search(r"\d+\s+VAC\s+ban", page, re.I))
        game_banned = bool(re.search(r"\d+\s+game\s+ban", page, re.I))

        cs2_hours = None
        hrs_m = re.search(
            r"Counter-Strike 2[\s\S]{0,500}?([\d,]+(?:\.\d+)?)\s*hrs on record",
            page,
            re.I,
        )
        if hrs_m:
            cs2_hours = round(_safe_float(hrs_m.group(1)), 1)

        # Fallback: crawl public /games/?tab=all SSR payload for exact CS2 playtime (appid 730)
        if cs2_hours is None and not is_private:
            try:
                g_res = client.get(f"https://steamcommunity.com/profiles/{steam_id}/games/?tab=all")
                if g_res.status_code == 200:
                    g_text = html_lib.unescape(g_res.text)
                    m_730 = re.search(r'"appid"\s*:\s*730[^}]*"playtime_forever"\s*:\s*(\d+)', g_text)
                    if m_730:
                        cs2_hours = round(int(m_730.group(1)) / 60.0, 1)
            except Exception:
                pass

        data = {
            "steam_id": steam_id,
            "persona_name": persona,
            "avatar_url": avatar_url,
            "steam_level": steam_level,
            "cs2_hours": cs2_hours,
            "vac_banned": vac_banned,
            "game_banned": game_banned,
            "is_private": is_private,
            "profile_url": url,
        }
        status = "private" if is_private else "ok"
        detail = (
            "Steam profile is private (limited fields)."
            if is_private
            else f"Crawled {persona or steam_id}" + (f" · {cs2_hours}h CS2" if cs2_hours is not None else "")
        )
        return data, {
            "id": "steam_web",
            "name": "Steam Community Crawler",
            "status": status,
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": detail,
            "url": url,
        }
    except Exception as exc:
        return None, {
            "id": "steam_web",
            "name": "Steam Community Crawler",
            "status": "error",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": f"Steam crawl error: {exc}",
            "url": url,
        }


def crawl_faceit_public(
    steam_id: str,
    nickname_hint: str | None,
    client: httpx.Client,
) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    """Crawl FACEIT's public v1 user + CS2 stats endpoints (no API key required)."""
    t0 = time.perf_counter()
    try:
        user_payload = None
        if steam_id:
            r = client.get(
                "https://api.faceit.com/users/v1/users",
                params={"game": "cs2", "game_id": steam_id},
            )
            if r.status_code == 200:
                items = (r.json() or {}).get("payload") or []
                if items:
                    user_payload = items[0]

        if user_payload is None and nickname_hint:
            r2 = client.get(f"https://api.faceit.com/users/v1/nicknames/{nickname_hint}")
            if r2.status_code == 200:
                p = (r2.json() or {}).get("payload")
                if isinstance(p, dict) and p.get("id"):
                    user_payload = p

        if not user_payload:
            return None, {
                "id": "faceit_public",
                "name": "FACEIT CS2 Crawler",
                "status": "not_found",
                "latency_ms": int((time.perf_counter() - t0) * 1000),
                "detail": "No public FACEIT CS2 account linked to this player.",
                "url": "",
            }

        faceit_id = user_payload.get("id", "")
        nickname = user_payload.get("nickname", "")
        profile_url = f"https://www.faceit.com/en/players/{nickname}" if nickname else ""
        cs2_game = (user_payload.get("games") or {}).get("cs2") or {}

        # Fetch public CS2 lifetime + per-map stats
        lifetime_raw: dict[str, Any] = {}
        maps_parsed: list[dict[str, Any]] = []
        if faceit_id:
            st_res = client.get(f"https://api.faceit.com/stats/v1/stats/users/{faceit_id}/games/cs2")
            if st_res.status_code == 200 and st_res.content:
                st_json = st_res.json() or {}
                lifetime_raw = st_json.get("lifetime") or {}
                for seg in st_json.get("segments") or []:
                    seg_id = (seg.get("_id") or {}).get("segmentId")
                    if seg_id == "csgo_map" and isinstance(seg.get("segments"), dict):
                        for map_key, mvals in seg["segments"].items():
                            if not isinstance(mvals, dict):
                                continue
                            m_matches = _safe_int(mvals.get("m1"))
                            if m_matches <= 0:
                                continue
                            m_wins = _safe_int(mvals.get("m2"))
                            maps_parsed.append(
                                {
                                    "map_name": map_key,
                                    "matches": m_matches,
                                    "wins": m_wins,
                                    "losses": max(0, m_matches - m_wins),
                                    "win_rate": round(_safe_float(mvals.get("k6"), (m_wins / m_matches) * 100), 1),
                                    "avg_kills": round(_safe_float(mvals.get("k1")), 1),
                                    "avg_deaths": round(_safe_float(mvals.get("k2")), 1),
                                    "avg_kd": round(_safe_float(mvals.get("k5")), 2),
                                    "avg_hs": round(_safe_float(mvals.get("k8")), 1),
                                    "avg_adr": round(_safe_float(mvals.get("k17")), 1),
                                    "entry_win_pct": round(_safe_float(mvals.get("k18")) * 100, 1),
                                    "util_dmg_per_round": round(_safe_float(mvals.get("k25")), 1),
                                }
                            )
                maps_parsed.sort(key=lambda x: (-x["matches"], -x["win_rate"]))

        recent_results = [
            "W" if str(x) == "1" else "L"
            for x in (lifetime_raw.get("s0") or [])
            if str(x) in {"0", "1"}
        ]
        matches_count = _safe_int(lifetime_raw.get("m1"))
        wins_count = _safe_int(lifetime_raw.get("m2"))
        win_rate = round(
            _safe_float(lifetime_raw.get("k6"), (wins_count / matches_count * 100) if matches_count else 0.0),
            1,
        )

        # Normalize FACEIT lifetime metrics
        entry_rate_raw = _safe_float(lifetime_raw.get("k18"))
        entry_win_pct = round(entry_rate_raw * 100 if entry_rate_raw <= 1.0 else entry_rate_raw, 1)

        data = {
            "faceit_id": faceit_id,
            "nickname": nickname,
            "avatar_url": user_payload.get("avatar") or "",
            "country": (user_payload.get("country") or "").upper(),
            "region": cs2_game.get("region") or "",
            "skill_level": cs2_game.get("skill_level"),
            "faceit_elo": cs2_game.get("faceit_elo"),
            "verified": bool(user_payload.get("verified")),
            "profile_url": profile_url,
            "matches": matches_count,
            "wins": wins_count,
            "win_rate": win_rate,
            "avg_kd": round(_safe_float(lifetime_raw.get("k5")), 2),
            "avg_hs": round(_safe_float(lifetime_raw.get("k8")), 1),
            "avg_adr": round(_safe_float(lifetime_raw.get("k17")), 1),
            "entry_win_pct": entry_win_pct,
            "util_dmg_per_round": round(_safe_float(lifetime_raw.get("k25")), 1),
            "flashes_per_match": round(_safe_float(lifetime_raw.get("k26")), 1),
            "current_streak": _safe_int(lifetime_raw.get("s1")),
            "longest_streak": _safe_int(lifetime_raw.get("s2")),
            "recent_results": recent_results,
            "maps": maps_parsed,
        }
        return data, {
            "id": "faceit_public",
            "name": "FACEIT CS2 Crawler",
            "status": "ok",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": f"Lvl {data['skill_level'] or '?'} · {data['faceit_elo'] or '?'} ELO · {matches_count} matches · {len(maps_parsed)} maps",
            "url": profile_url,
        }
    except Exception as exc:
        return None, {
            "id": "faceit_public",
            "name": "FACEIT CS2 Crawler",
            "status": "error",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": f"FACEIT crawl error: {exc}",
            "url": "",
        }


def crawl_leetify_source(steam_id: str, leetify_api_key: str) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    t0 = time.perf_counter()
    url = f"https://leetify.com/app/profile/{steam_id}" if steam_id else "https://leetify.com/"
    if not steam_id or not (leetify_api_key or "").strip():
        return None, {
            "id": "leetify_api",
            "name": "Leetify Public API",
            "status": "skipped",
            "latency_ms": 0,
            "detail": "Add your free Leetify API key in Profile Setup to include Leetify ratings.",
            "url": url,
        }
    try:
        data = fetch_leetify_profile(steam_id, leetify_api_key)
        ranks = (data.get("profile") or {}).get("ranks") or {}
        return data, {
            "id": "leetify_api",
            "name": "Leetify Public API",
            "status": "ok",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": f"Premier {ranks.get('premier') or '—'} · {len(data.get('recent_matches') or [])} recent matches",
            "url": url,
        }
    except ExternalStatsError as exc:
        return None, {
            "id": "leetify_api",
            "name": "Leetify Public API",
            "status": "error",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": str(exc),
            "url": url,
        }


def crawl_valve_stats_source(steam_id: str, steam_api_key: str) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    t0 = time.perf_counter()
    if not steam_id or not (steam_api_key or "").strip():
        return None, {
            "id": "valve_cs2_api",
            "name": "Valve CS2 Lifetime API",
            "status": "skipped",
            "latency_ms": 0,
            "detail": "Add a Steam Web API key in Profile Setup to include Valve lifetime stats.",
            "url": "",
        }
    try:
        data = fetch_steam_cs2_stats(steam_id, steam_api_key)
        return data, {
            "id": "valve_cs2_api",
            "name": "Valve CS2 Lifetime API",
            "status": "ok",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": f"{data.get('kills', 0):,} kills · {data.get('kd_ratio', 0)} K/D · {data.get('time_played_hours', 0)}h",
            "url": f"https://steamcommunity.com/profiles/{steam_id}/",
        }
    except ExternalStatsError as exc:
        return None, {
            "id": "valve_cs2_api",
            "name": "Valve CS2 Lifetime API",
            "status": "error",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": str(exc),
            "url": "",
        }


def crawl_player_online(
    query: str,
    steam_api_key: str = "",
    leetify_api_key: str = "",
) -> dict[str, Any]:
    """Run all public CS2 player crawlers concurrently and fuse into a unified online profile."""
    cleaned = (query or "").strip()
    if not cleaned:
        raise ValueError("Enter a SteamID64, Steam profile URL, or FACEIT nickname to crawl.")

    ctx = get_system_ssl_context()
    headers = {"User-Agent": USER_AGENT, "Accept-Language": "en-US,en;q=0.9"}

    with httpx.Client(timeout=12.0, follow_redirects=True, headers=headers, verify=ctx) as resolve_client:
        resolved_steam_id, faceit_hint = _resolve_identifier(cleaned, resolve_client)

    def _run_steam():
        with httpx.Client(timeout=12.0, follow_redirects=True, headers=headers, verify=ctx) as c:
            return crawl_steam_community(resolved_steam_id, c)

    def _run_faceit():
        with httpx.Client(timeout=12.0, follow_redirects=True, headers=headers, verify=ctx) as c:
            return crawl_faceit_public(resolved_steam_id, faceit_hint, c)

    with ThreadPoolExecutor(max_workers=4) as pool:
        f_steam = pool.submit(_run_steam)
        f_faceit = pool.submit(_run_faceit)
        f_leetify = pool.submit(crawl_leetify_source, resolved_steam_id, leetify_api_key)
        f_valve = pool.submit(crawl_valve_stats_source, resolved_steam_id, steam_api_key)

        steam_data, steam_src = f_steam.result()
        faceit_data, faceit_src = f_faceit.result()
        leetify_data, leetify_src = f_leetify.result()
        valve_data, valve_src = f_valve.result()

    # Fuse identity fields cleanly
    lp = (leetify_data or {}).get("profile") or {}
    lr = lp.get("rating") or {}
    l_ranks = lp.get("ranks") or {}

    display_name = (
        (faceit_data or {}).get("nickname")
        or (steam_data or {}).get("persona_name")
        or lp.get("name")
        or cleaned
    )
    avatar_url = (
        (steam_data or {}).get("avatar_url")
        or (faceit_data or {}).get("avatar_url")
        or ""
    )

    # Fuse normalized online KPIs across FACEIT -> Leetify -> Valve priority
    aggregated_kpis: dict[str, float] = {}
    if faceit_data and faceit_data.get("matches", 0) > 0:
        if faceit_data.get("avg_adr", 0) > 0:
            aggregated_kpis["adr"] = faceit_data["avg_adr"]
        if faceit_data.get("avg_kd", 0) > 0:
            aggregated_kpis["kd_ratio"] = faceit_data["avg_kd"]
        if faceit_data.get("avg_hs", 0) > 0:
            aggregated_kpis["hs_pct"] = faceit_data["avg_hs"]
        if faceit_data.get("entry_win_pct", 0) > 0:
            aggregated_kpis["opening_duel_win_pct"] = faceit_data["entry_win_pct"]
        if faceit_data.get("util_dmg_per_round", 0) > 0:
            aggregated_kpis["utility_damage_per_round"] = faceit_data["util_dmg_per_round"]
        if faceit_data.get("flashes_per_match", 0) > 0:
            aggregated_kpis["flash_assists_per_match"] = faceit_data["flashes_per_match"]
        aggregated_kpis["win_rate"] = faceit_data.get("win_rate", 0.0)

    if valve_data:
        aggregated_kpis.setdefault("kd_ratio", float(valve_data.get("kd_ratio") or 0))
        aggregated_kpis.setdefault("hs_pct", float(valve_data.get("hs_pct") or 0))
        aggregated_kpis.setdefault("win_rate", float(valve_data.get("win_pct") or 0))

    if isinstance(lp.get("winrate"), (int, float)):
        wr = float(lp["winrate"])
        aggregated_kpis.setdefault("win_rate", round(wr * 100 if wr <= 1.0 else wr, 1))

    # Estimate KAST / Trade Discipline when Leetify positioning/aim exist but local .dem doesn't
    if lr:
        if isinstance(lr.get("positioning"), (int, float)):
            # Map Leetify positioning rating (0-100) gently to a KAST/trade signal
            pos = float(lr["positioning"])
            aggregated_kpis.setdefault("kast_pct", round(max(55.0, min(86.0, 62.0 + pos * 0.22)), 1))
            aggregated_kpis.setdefault("untraded_death_pct", round(max(38.0, min(78.0, 74.0 - pos * 0.28)), 1))

    cs2_hours = (
        (steam_data or {}).get("cs2_hours")
        or (valve_data or {}).get("time_played_hours")
    )

    return {
        "query": cleaned,
        "resolved_steam_id": resolved_steam_id,
        "display_name": display_name,
        "avatar_url": avatar_url,
        "country": (faceit_data or {}).get("country") or "",
        "crawled_at": datetime.now(timezone.utc).isoformat(),
        "sources": [steam_src, faceit_src, leetify_src, valve_src],
        "identity": {
            "steam_level": (steam_data or {}).get("steam_level"),
            "cs2_hours": cs2_hours,
            "vac_banned": bool((steam_data or {}).get("vac_banned")),
            "game_banned": bool((steam_data or {}).get("game_banned")),
            "faceit_level": (faceit_data or {}).get("skill_level") or l_ranks.get("faceit"),
            "faceit_elo": (faceit_data or {}).get("faceit_elo"),
            "faceit_nickname": (faceit_data or {}).get("nickname") or "",
            "faceit_region": (faceit_data or {}).get("region") or "",
            "premier_rating": l_ranks.get("premier"),
            "recent_form": (faceit_data or {}).get("recent_results") or [],
            "current_streak": (faceit_data or {}).get("current_streak") or 0,
            "longest_streak": (faceit_data or {}).get("longest_streak") or 0,
        },
        "aggregated_kpis": aggregated_kpis,
        "online_maps": (faceit_data or {}).get("maps") or [],
        "steam": steam_data,
        "faceit": faceit_data,
        "leetify": leetify_data,
        "valve_stats": valve_data,
    }
