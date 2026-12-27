from __future__ import annotations

from html.parser import HTMLParser
import re
import time
from typing import Any

import httpx

from backend.http_utils import get_system_ssl_context

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
VALVE_REPLAY_URL_RE = re.compile(
    r"https?://replay\d+\.valve\.net/730/[^\s\"'<>]+\.dem(?:\.bz2)?",
    re.IGNORECASE,
)
STEAMID64_RE = re.compile(r"\b(7656\d{13})\b")

MAP_NAME_NORMALIZE = {
    "mirage": "de_mirage",
    "dust ii": "de_dust2",
    "dust2": "de_dust2",
    "anubis": "de_anubis",
    "inferno": "de_inferno",
    "ancient": "de_ancient",
    "nuke": "de_nuke",
    "overpass": "de_overpass",
    "vertigo": "de_vertigo",
    "train": "de_train",
    "office": "cs_office",
    "italy": "cs_italy",
    "mills": "de_mills",
    "thera": "de_thera",
    "edinburgh": "de_edin",
    "basalt": "de_basalt",
}

DEFAULT_GCPD_TABS = (
    "matchhistorypremier",
    "matchhistorycompetitivepermap",
    "matchhistorywingman",
)


def normalize_steam_cookie(raw_cookie: str | None) -> str:
    """Accept either a raw steamLoginSecure value or a full Cookie header string."""
    cleaned = (raw_cookie or "").strip()
    if not cleaned:
        return ""
    if cleaned.lower().startswith("cookie:"):
        cleaned = cleaned[7:].strip()
    if "=" not in cleaned:
        return f"steamLoginSecure={cleaned}"
    if "steamloginsecure=" not in cleaned.lower():
        return f"steamLoginSecure={cleaned}"
    return cleaned


def _normalize_map(raw: str) -> str:
    cleaned = re.sub(r"^(Premier|Competitive|Wingman|Scrimmage)\s+", "", (raw or "").strip(), flags=re.I)
    low = cleaned.lower().strip()
    if low.startswith(("de_", "cs_")):
        return low
    for k, v in MAP_NAME_NORMALIZE.items():
        if k in low:
            return v
    if not low:
        return "de_mirage"
    return f"de_{re.sub(r'[^a-z0-9]+', '_', low).strip('_')}"


def _detect_mode(raw: str, tab_name: str = "") -> str:
    low = (raw or "").lower()
    if "premier" in low or "premier" in tab_name:
        return "Premier"
    if "wingman" in low or "wingman" in tab_name:
        return "Wingman"
    if "competitive" in low or "competitive" in tab_name:
        return "Competitive"
    return "Valve Match"


def _int_safe(raw: str | None) -> int:
    m = re.search(r"-?\d+", str(raw or ""))
    return int(m.group(0)) if m else 0


class _GcpdTableExtractor(HTMLParser):
    """Lightweight stdlib HTML parser for Valve's csgo_scoreboard_inner_left / _right tables."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.left_tables: list[dict[str, Any]] = []
        self.right_tables: list[dict[str, Any]] = []
        self._table_stack: list[dict[str, Any] | None] = []
        self._active_table: dict[str, Any] | None = None
        self._current_row: dict[str, Any] | None = None
        self._current_cell: dict[str, Any] | None = None
        self._current_href: str = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        t = tag.lower()
        cls = attr_map.get("class", "")

        if t == "table":
            if "csgo_scoreboard_inner_left" in cls:
                tbl = {"kind": "left", "rows": [], "demo_url": ""}
                self._table_stack.append(tbl)
                self._active_table = tbl
            elif "csgo_scoreboard_inner_right" in cls:
                tbl = {"kind": "right", "rows": []}
                self._table_stack.append(tbl)
                self._active_table = tbl
            else:
                self._table_stack.append(None)
            return

        if self._active_table is None:
            return

        if t == "tr":
            self._current_row = {"cells": [], "score_text": ""}
        elif t in ("td", "th") and self._current_row is not None:
            self._current_cell = {
                "text": [],
                "hrefs": [],
                "is_score": "csgo_scoreboard_score" in cls,
            }
        elif t == "a":
            href = attr_map.get("href", "").strip()
            if href:
                if self._active_table["kind"] == "left" and "valve.net/730/" in href.lower():
                    self._active_table["demo_url"] = href
                if self._current_cell is not None:
                    self._current_cell["hrefs"].append(href)

    def handle_data(self, data: str) -> None:
        if self._current_cell is not None and data:
            self._current_cell["text"].append(data)

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in ("td", "th") and self._current_cell is not None and self._current_row is not None:
            txt = re.sub(r"\s+", " ", "".join(self._current_cell["text"])).strip()
            self._current_row["cells"].append(
                {
                    "text": txt,
                    "hrefs": self._current_cell["hrefs"],
                    "is_score": self._current_cell["is_score"],
                }
            )
            if self._current_cell["is_score"]:
                self._current_row["score_text"] = txt
            self._current_cell = None
        elif t == "tr" and self._current_row is not None and self._active_table is not None:
            if self._current_row["cells"]:
                self._active_table["rows"].append(self._current_row)
            self._current_row = None
        elif t == "table" and self._table_stack:
            popped = self._table_stack.pop()
            if popped is not None:
                if popped["kind"] == "left":
                    self.left_tables.append(popped)
                else:
                    self.right_tables.append(popped)
            # Restore nearest enclosing tracked table if any
            self._active_table = next((x for x in reversed(self._table_stack) if x is not None), None)


def parse_gcpd_html(
    html_text: str,
    focus_steam_id: str = "",
    focus_player_name: str = "",
    tab_name: str = "",
) -> list[dict[str, Any]]:
    """
    Parse Valve Steam Personal Game Data (GCPD) HTML into structured CS2 matches
    with 10-player scoreboards and direct http://replayXXX.valve.net/730/...dem.bz2 URLs.
    """
    text = (html_text or "").strip()
    if not text:
        return []

    extractor = _GcpdTableExtractor()
    try:
        extractor.feed(text)
    except Exception:
        pass

    results: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    focus_sid = (focus_steam_id or "").strip()
    focus_name_low = (focus_player_name or "").strip().lower()

    for idx, left in enumerate(extractor.left_tables):
        right = extractor.right_tables[idx] if idx < len(extractor.right_tables) else None
        left_lines = [
            " ".join(c["text"] for c in row["cells"]).strip()
            for row in left["rows"]
            if row["cells"]
        ]
        demo_url = (left.get("demo_url") or "").strip()
        if not demo_url:
            for row in left["rows"]:
                for c in row["cells"]:
                    for h in c["hrefs"]:
                        if "valve.net/730/" in h.lower():
                            demo_url = h
                            break

        raw_title = left_lines[0] if left_lines else "Valve Match"
        map_name = _normalize_map(raw_title)
        mode = _detect_mode(raw_title, tab_name)

        date_line = next((ln for ln in left_lines if re.search(r"\d{4}-\d{2}-\d{2}", ln)), left_lines[1] if len(left_lines) > 1 else "")
        dur_line = next((ln for ln in left_lines if "duration" in ln.lower()), "")
        dur_m = re.search(r"(\d+):(\d+)", dur_line)
        duration_mins = int(dur_m.group(1)) if dur_m else None

        score_a: int | None = None
        score_b: int | None = None
        team_a: list[dict[str, Any]] = []
        team_b: list[dict[str, Any]] = []
        in_team_b = False
        focus_stats: dict[str, Any] | None = None

        if right:
            for row in right["rows"]:
                score_txt = row.get("score_text", "")
                if score_txt:
                    sm = re.search(r"(\d+)\s*:\s*(\d+)", score_txt)
                    if sm:
                        score_a = int(sm.group(1))
                        score_b = int(sm.group(2))
                    in_team_b = True
                    continue

                cells = row["cells"]
                if len(cells) < 7:
                    continue
                name = cells[0]["text"].strip()
                if not name or name.lower() == "player name":
                    continue
                sid = ""
                for h in cells[0]["hrefs"]:
                    m_sid = STEAMID64_RE.search(h)
                    if m_sid:
                        sid = m_sid.group(1)
                        break

                kills = _int_safe(cells[2]["text"])
                assists = _int_safe(cells[3]["text"])
                deaths = _int_safe(cells[4]["text"])
                mvp_raw = cells[5]["text"]
                mvps = _int_safe(mvp_raw) if re.search(r"\d", mvp_raw) else (1 if "★" in mvp_raw else 0)
                hs_pct = _int_safe(cells[6]["text"])

                is_focus = bool(
                    (focus_sid and sid and sid == focus_sid)
                    or (focus_name_low and name.lower() == focus_name_low)
                )
                p_obj = {
                    "name": name,
                    "steam_id": sid,
                    "is_focus": is_focus,
                    "rating": None,
                    "adr": None,
                    "kills": kills,
                    "assists": assists,
                    "deaths": deaths,
                    "diff": kills - deaths,
                    "kd": round(kills / max(1, deaths), 2),
                    "hs": None,
                    "hs_pct": hs_pct,
                    "mvps": mvps,
                    "multi_3k": None,
                    "multi_4k": None,
                    "multi_5k": None,
                }
                if is_focus and focus_stats is None:
                    focus_stats = p_obj

                if in_team_b:
                    team_b.append(p_obj)
                else:
                    team_a.append(p_obj)

        focus_in_a = any(p["is_focus"] for p in team_a)
        focus_in_b = any(p["is_focus"] for p in team_b)
        my_score = score_a
        enemy_score = score_b
        if focus_in_b and not focus_in_a:
            my_score, enemy_score = score_b, score_a

        outcome = ""
        if my_score is not None and enemy_score is not None:
            outcome = "WIN" if my_score > enemy_score else ("LOSS" if my_score < enemy_score else "TIE")

        teams = []
        if team_a:
            teams.append({"name": f"Team {team_a[0]['name']}", "score": score_a if score_a is not None else "—", "players": team_a})
        if team_b:
            teams.append({"name": f"Team {team_b[0]['name']}", "score": score_b if score_b is not None else "—", "players": team_b})

        if demo_url:
            seen_urls.add(demo_url)
        m_id = re.search(r"/(\d+)_(\d+)\.dem", demo_url, re.I)
        match_id = m_id.group(1) if m_id else f"{int(time.time())}-{idx}"

        results.append(
            {
                "id": f"gcpd-{match_id}",
                "source": "steam_server",
                "mode": mode,
                "map_name": map_name,
                "raw_title": raw_title,
                "date": date_line,
                "duration_mins": duration_mins,
                "score_team": my_score,
                "score_enemy": enemy_score,
                "score_display": f"{my_score} - {enemy_score}" if my_score is not None and enemy_score is not None else "—",
                "outcome": outcome,
                "demo_url": demo_url,
                "focus_stats": focus_stats,
                "teams": teams,
            }
        )

    # Also capture any bare http://replayXXX.valve.net/730/...dem(.bz2) URLs not inside tables
    for raw_url in VALVE_REPLAY_URL_RE.findall(text):
        cleaned_url = raw_url.strip()
        if cleaned_url in seen_urls:
            continue
        seen_urls.add(cleaned_url)
        m_id = re.search(r"/(\d+)_(\d+)\.dem", cleaned_url, re.I)
        mid = m_id.group(1) if m_id else str(len(results))
        results.append(
            {
                "id": f"valve-url-{mid}",
                "source": "steam_server",
                "mode": _detect_mode("", tab_name),
                "map_name": "Valve Match",
                "raw_title": f"Valve Match #{mid[-6:]}",
                "date": "",
                "duration_mins": None,
                "score_team": None,
                "score_enemy": None,
                "score_display": f"#{mid[-6:]}",
                "outcome": "",
                "demo_url": cleaned_url,
                "focus_stats": None,
                "teams": [],
            }
        )

    return results


def aggregate_gcpd_matches(matches: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute aggregated CS2 stats & per-map breakdown from parsed Steam GCPD matches."""
    wins = sum(1 for m in matches if m.get("outcome") == "WIN")
    losses = sum(1 for m in matches if m.get("outcome") == "LOSS")
    ties = sum(1 for m in matches if m.get("outcome") == "TIE")
    decided = wins + losses + ties

    total_k = 0
    total_d = 0
    total_a = 0
    hs_samples: list[float] = []
    map_buckets: dict[str, list[dict[str, Any]]] = {}

    for m in matches:
        fs = m.get("focus_stats")
        if fs:
            total_k += int(fs.get("kills") or 0)
            total_d += int(fs.get("deaths") or 0)
            total_a += int(fs.get("assists") or 0)
            if fs.get("hs_pct") is not None:
                hs_samples.append(float(fs["hs_pct"]))
        mname = m.get("map_name") or ""
        if mname.startswith(("de_", "cs_")):
            map_buckets.setdefault(mname, []).append(m)

    avg_kd = round(total_k / max(1, total_d), 2) if (total_k or total_d) else 0.0
    avg_hs = round(sum(hs_samples) / len(hs_samples), 1) if hs_samples else 0.0
    win_rate = round((wins / decided) * 100.0, 1) if decided > 0 else 0.0
    recent_form = [
        "W" if m["outcome"] == "WIN" else ("L" if m["outcome"] == "LOSS" else "T")
        for m in matches[:8]
        if m.get("outcome") in {"WIN", "LOSS", "TIE"}
    ]

    maps_summary: list[dict[str, Any]] = []
    for mname, mlist in map_buckets.items():
        mw = sum(1 for x in mlist if x.get("outcome") == "WIN")
        ml = sum(1 for x in mlist if x.get("outcome") == "LOSS")
        mk = sum(int((x.get("focus_stats") or {}).get("kills") or 0) for x in mlist)
        md = sum(int((x.get("focus_stats") or {}).get("deaths") or 0) for x in mlist)
        mhs = [float(x["focus_stats"]["hs_pct"]) for x in mlist if x.get("focus_stats") and x["focus_stats"].get("hs_pct") is not None]
        maps_summary.append(
            {
                "map_name": mname,
                "matches": len(mlist),
                "wins": mw,
                "losses": ml,
                "win_rate": round((mw / max(1, len(mlist))) * 100.0, 1),
                "avg_kd": round(mk / max(1, md), 2) if (mk or md) else 0.0,
                "avg_hs": round(sum(mhs) / len(mhs), 1) if mhs else 0.0,
                "avg_adr": 0.0,
            }
        )
    maps_summary.sort(key=lambda x: (-x["matches"], -x["win_rate"]))

    demo_urls = [m["demo_url"] for m in matches if m.get("demo_url")]

    return {
        "matches_count": len(matches),
        "wins": wins,
        "losses": losses,
        "ties": ties,
        "win_rate": win_rate,
        "total_kills": total_k,
        "total_deaths": total_d,
        "total_assists": total_a,
        "avg_kd": avg_kd,
        "avg_hs": avg_hs,
        "recent_form": recent_form,
        "demo_urls": demo_urls,
        "demo_urls_count": len(demo_urls),
        "maps": maps_summary,
        "matches": matches,
    }


def _looks_like_steam_login(html_text: str, final_url: str) -> bool:
    url_low = (final_url or "").lower()
    if "/login" in url_low:
        return True
    low = (html_text or "").lower()
    if "csgo_scoreboard_inner_left" in low or "generic_kv_table" in low or "valve.net/730/" in low:
        return False
    return (
        "g_strsteamlogin" in low
        or 'id="loginform"' in low
        or "sign in to steam" in low
        or "you must be signed in" in low
        or "steam community :: error" in low
    )


def scan_steam_personal_game_data(
    steam_id: str,
    steam_session_cookie: str = "",
    focus_player_name: str = "",
    tabs: tuple[str, ...] = DEFAULT_GCPD_TABS,
    html_override: str = "",
) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    """
    Scan Valve's Steam Personal CS2 Game Data (GCPD) pages for `steam_id`:
      https://steamcommunity.com/profiles/{steam_id}/gcpd/730?tab=matchhistorypremier
      https://steamcommunity.com/profiles/{steam_id}/gcpd/730?tab=matchhistorycompetitivepermap
      https://steamcommunity.com/profiles/{steam_id}/gcpd/730?tab=matchhistorywingman
    Requires either the user's own Steam session cookie (steamLoginSecure) or saved GCPD HTML.
    """
    t0 = time.perf_counter()
    sid = (steam_id or "").strip()
    primary_url = (
        f"https://steamcommunity.com/profiles/{sid}/gcpd/730?tab=matchhistorypremier"
        if sid
        else "https://steamcommunity.com/my/gcpd/730?tab=matchhistorypremier"
    )

    if html_override and html_override.strip():
        parsed = parse_gcpd_html(
            html_override,
            focus_steam_id=sid,
            focus_player_name=focus_player_name,
            tab_name="uploaded_html",
        )
        agg = aggregate_gcpd_matches(parsed)
        return agg, {
            "id": "steam_gcpd",
            "name": "Steam Personal CS2 Game Data",
            "status": "ok" if parsed else "not_found",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": (
                f"Parsed {agg['matches_count']} match(es) & {agg['demo_urls_count']} Steam server demo link(s)."
                if parsed
                else "No CS2 match tables or replay.valve.net links found in HTML."
            ),
            "url": primary_url,
        }

    if not sid:
        return None, {
            "id": "steam_gcpd",
            "name": "Steam Personal CS2 Game Data",
            "status": "skipped",
            "latency_ms": 0,
            "detail": "No SteamID64 resolved.",
            "url": primary_url,
        }

    cookie_hdr = normalize_steam_cookie(steam_session_cookie)
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Language": "en-US,en;q=0.9",
    }
    if cookie_hdr:
        headers["Cookie"] = cookie_hdr

    ctx = get_system_ssl_context()
    all_matches: list[dict[str, Any]] = []
    seen_keys: set[str] = set()
    auth_blocked = False
    tabs_ok: list[str] = []

    try:
        with httpx.Client(timeout=15.0, follow_redirects=True, headers=headers, verify=ctx) as client:
            for tab in tabs:
                tab_url = f"https://steamcommunity.com/profiles/{sid}/gcpd/730?tab={tab}"
                res = client.get(tab_url)
                if res.status_code == 429:
                    return None, {
                        "id": "steam_gcpd",
                        "name": "Steam Personal CS2 Game Data",
                        "status": "rate_limited",
                        "latency_ms": int((time.perf_counter() - t0) * 1000),
                        "detail": "Steam Personal Game Data rate-limited this request (429).",
                        "url": primary_url,
                    }
                if _looks_like_steam_login(res.text, str(res.url)):
                    auth_blocked = True
                    break
                if res.status_code == 200:
                    tabs_ok.append(tab)
                    parsed_tab = parse_gcpd_html(
                        res.text,
                        focus_steam_id=sid,
                        focus_player_name=focus_player_name,
                        tab_name=tab,
                    )
                    for m in parsed_tab:
                        dedup_key = m.get("demo_url") or f"{m.get('date')}|{m.get('map_name')}|{m.get('score_display')}"
                        if dedup_key not in seen_keys:
                            seen_keys.add(dedup_key)
                            all_matches.append(m)
    except Exception as exc:
        return None, {
            "id": "steam_gcpd",
            "name": "Steam Personal CS2 Game Data",
            "status": "error",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "detail": f"Steam GCPD scan error: {exc}",
            "url": primary_url,
        }

    latency = int((time.perf_counter() - t0) * 1000)

    if auth_blocked and not all_matches:
        detail = (
            "Steam redirected to sign-in — your steamLoginSecure cookie is expired or belongs to another Steam account."
            if cookie_hdr
            else "Valve requires your Steam login session for Personal Game Data. Add your steamLoginSecure cookie in Profile Setup for automatic scanning, or click Source → Ctrl+S to import the .html page."
        )
        return None, {
            "id": "steam_gcpd",
            "name": "Steam Personal CS2 Game Data",
            "status": "auth_required",
            "latency_ms": latency,
            "detail": detail,
            "url": primary_url,
        }

    agg = aggregate_gcpd_matches(all_matches)
    agg["tabs_scanned"] = tabs_ok

    if not all_matches:
        return agg, {
            "id": "steam_gcpd",
            "name": "Steam Personal CS2 Game Data",
            "status": "not_found",
            "latency_ms": latency,
            "detail": f"Authenticated ({len(tabs_ok)} tabs scanned), but 0 recent Premier/Competitive/Wingman matches were listed.",
            "url": primary_url,
        }

    return agg, {
        "id": "steam_gcpd",
        "name": "Steam Personal CS2 Game Data",
        "status": "ok",
        "latency_ms": latency,
        "detail": f"Scanned {agg['matches_count']} match(es) ({agg['demo_urls_count']} Steam server demos) · {agg['win_rate']}% WR · {agg['avg_kd']} K/D",
        "url": primary_url,
    }
