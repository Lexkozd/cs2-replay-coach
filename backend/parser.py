import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
from typing import Any

from sqlalchemy.orm import Session

from backend.models import PlayerStat, RankBenchmark
from backend.seed import STAT_KEYS

UTILITY_WEAPONS = {"hegrenade", "inferno", "molotov", "incgrenade"}
TRADE_WINDOW_TICKS = 320  # ~5 seconds at 64 tick
FLASH_ASSIST_WINDOW_TICKS = 256  # ~4 seconds at 64 tick
MIN_FLASH_DURATION = 1.5

def _resource_base() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent


BRIDGE_DIR = _resource_base() / "dem_bridge"
BRIDGE_SCRIPT = BRIDGE_DIR / "extract_dem.cjs"
BRIDGE_MODULE = BRIDGE_DIR / "node_modules" / "@laihoe" / "demoparser2"
PORTABLE_NODE = Path.home() / ".local" / "node" / ("node.exe" if sys.platform == "win32" else "node")


def _find_node_exe() -> str | None:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        bundled = Path(sys._MEIPASS) / "node_bin" / "node.exe"
        if bundled.exists():
            return str(bundled)
    if PORTABLE_NODE.exists():
        return str(PORTABLE_NODE)
    return shutil.which("node")


def is_parser_available() -> bool:
    return bool(_find_node_exe() and BRIDGE_SCRIPT.exists() and BRIDGE_MODULE.exists())


NODE_EXE = _find_node_exe()
DEMOPARSER2_AVAILABLE = is_parser_available()


class DemoParseError(Exception):
    """Raised when a replay file cannot be parsed into valid CS2 events."""


def _clean_steamid(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, float) and math.isnan(value):
        return None
    text = str(value).strip()
    if text.endswith(".0") and text[:-2].isdigit():
        text = text[:-2]
    if not text or text in {"0", "nan", "None", "null"}:
        return None
    return text


def _normalize_team(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, float) and math.isnan(value):
        return None
    if isinstance(value, (int, float)):
        if int(value) == 2:
            return "T"
        if int(value) == 3:
            return "CT"
    text = str(value).strip().upper()
    if text in {"CT", "COUNTERTERRORIST", "COUNTER-TERRORIST", "3"}:
        return "CT"
    if text in {"T", "TERRORIST", "2"}:
        return "T"
    return None


def _pick_team(row: dict, prefix: str) -> str | None:
    for key in (f"{prefix}_team", f"{prefix}_team_name", f"{prefix}_team_num"):
        if key in row and row[key] is not None:
            team = _normalize_team(row[key])
            if team:
                return team
    return None


def _safe_float(value: Any, default: float = 0.0) -> float:
    if value is None:
        return default
    try:
        num = float(value)
        return default if math.isnan(num) else num
    except (TypeError, ValueError):
        return default


def _safe_int(value: Any, default: int = 0) -> int:
    if value is None:
        return default
    try:
        num = float(value)
        return default if math.isnan(num) else int(num)
    except (TypeError, ValueError):
        return default


def _safe_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    if isinstance(value, float) and math.isnan(value):
        return False
    if isinstance(value, (int, float)):
        return bool(int(value))
    return str(value).strip().lower() in {"true", "1", "yes"}


def _to_records(obj: Any) -> list[dict]:
    """Convert polars/pandas DataFrames or sequence payloads to list[dict]."""
    if obj is None:
        return []
    if isinstance(obj, list):
        return [r for r in obj if isinstance(r, dict)]
    if hasattr(obj, "to_dicts") and callable(obj.to_dicts):
        return list(obj.to_dicts())
    if hasattr(obj, "to_dict") and callable(obj.to_dict):
        try:
            return list(obj.to_dict(orient="records"))
        except TypeError:
            return list(obj.to_dict())
    return []


def extract_events_from_dem(
    file_path: Path,
) -> tuple[dict, list[dict], list[dict], list[dict], list[dict], dict]:
    node_exe = _find_node_exe()
    if not node_exe or not BRIDGE_SCRIPT.exists() or not BRIDGE_MODULE.exists():
        raise DemoParseError("@laihoe/demoparser2 Node bridge is not installed in this environment.")

    try:
        run_kwargs: dict[str, Any] = {
            "capture_output": True,
            "text": True,
            "encoding": "utf-8",
            "errors": "replace",
            "timeout": 120,
            "check": False,
        }
        if sys.platform == "win32":
            run_kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        proc = subprocess.run(
            [node_exe, str(BRIDGE_SCRIPT), str(file_path)],
            **run_kwargs,
        )
    except subprocess.TimeoutExpired as exc:
        raise DemoParseError("Timed out while parsing the CS2 .dem file (over 120s).") from exc
    except Exception as exc:
        raise DemoParseError(f"Failed to launch CS2 demo parser bridge: {exc}") from exc

    if proc.returncode != 0:
        err_msg = (proc.stderr or proc.stdout or "").strip()
        raise DemoParseError(err_msg or "Invalid or corrupted CS2 .dem file.")

    try:
        payload = json.loads(proc.stdout)
    except Exception as exc:
        raise DemoParseError(f"Could not decode parser output JSON: {exc}") from exc

    if not isinstance(payload, dict):
        raise DemoParseError("Unexpected output format from CS2 demo parser.")

    header = payload.get("header") or {}
    deaths = _to_records(payload.get("player_death"))
    hurts = _to_records(payload.get("player_hurt"))
    blinds = _to_records(payload.get("player_blind"))
    round_ends = _to_records(payload.get("round_end"))
    extra_meta = {
        "player_info": _to_records(payload.get("player_info")),
        "final_ticks": _to_records(payload.get("final_ticks")),
        "sampled_ticks": _to_records(payload.get("sampled_ticks")),
        "round_start": _to_records(payload.get("round_start")),
        "smokes": _to_records(payload.get("smokes")),
        "infernos": _to_records(payload.get("infernos")),
        "flashes": _to_records(payload.get("flashes")),
        "hes": _to_records(payload.get("hes")),
        "bomb_planted": _to_records(payload.get("bomb_planted")),
        "bomb_defused": _to_records(payload.get("bomb_defused")),
        "bomb_exploded": _to_records(payload.get("bomb_exploded")),
    }

    if not deaths and not hurts:
        raise DemoParseError("Demo parsed header, but contained no player_death or player_hurt events.")

    return header, deaths, hurts, blinds, round_ends, extra_meta


def extract_events_from_json(
    file_path: Path,
) -> tuple[dict, list[dict], list[dict], list[dict], list[dict], dict]:
    try:
        payload = json.loads(file_path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise DemoParseError(f"Invalid JSON replay fixture: {exc}") from exc

    if not isinstance(payload, dict):
        raise DemoParseError("JSON replay fixture must be an object with event arrays.")

    header = payload.get("header") or {}
    deaths = _to_records(payload.get("player_death"))
    hurts = _to_records(payload.get("player_hurt"))
    blinds = _to_records(payload.get("player_blind"))
    round_ends = _to_records(payload.get("round_end"))
    extra_meta = {
        "player_info": _to_records(payload.get("player_info")),
        "final_ticks": _to_records(payload.get("final_ticks")),
        "sampled_ticks": _to_records(payload.get("sampled_ticks")),
        "round_start": _to_records(payload.get("round_start")),
        "smokes": _to_records(payload.get("smokes")),
        "infernos": _to_records(payload.get("infernos")),
        "flashes": _to_records(payload.get("flashes")),
        "hes": _to_records(payload.get("hes")),
        "bomb_planted": _to_records(payload.get("bomb_planted")),
        "bomb_defused": _to_records(payload.get("bomb_defused")),
        "bomb_exploded": _to_records(payload.get("bomb_exploded")),
    }

    if not deaths and not hurts:
        raise DemoParseError("JSON replay fixture must contain 'player_death' or 'player_hurt' events.")

    return header, deaths, hurts, blinds, round_ends, extra_meta


def _ensure_player(players: dict[str, dict], steam_id: str, name: Any, team: Any) -> dict:
    if steam_id not in players:
        players[steam_id] = {
            "steam_id": steam_id,
            "player_name": str(name).strip() if name else f"Player_{steam_id[-4:]}",
            "team_votes": {"CT": 0, "T": 0},
            "final_team": None,
            "kills": 0,
            "deaths": 0,
            "assists": 0,
            "headshots": 0,
            "total_damage": 0.0,
            "utility_damage": 0.0,
            "opening_kills": 0,
            "opening_deaths": 0,
            "enemies_flashed": 0,
            "flash_assists": 0,
            "untraded_deaths": 0,
            "dead_rounds": set(),
            "kill_rounds": set(),
            "assist_rounds": set(),
            "traded_rounds": set(),
        }
    entry = players[steam_id]
    if name and str(name).strip() and entry["player_name"].startswith("Player_"):
        entry["player_name"] = str(name).strip()
    norm_team = _normalize_team(team)
    if norm_team in {"CT", "T"}:
        entry["team_votes"][norm_team] += 1
    return entry


def _resolve_round(row: dict, fallback_idx: int) -> int:
    if "total_rounds_played" in row and row["total_rounds_played"] is not None:
        return _safe_int(row["total_rounds_played"], fallback_idx)
    if "round" in row and row["round"] is not None:
        return _safe_int(row["round"], fallback_idx)
    return fallback_idx


def _is_warmup(row: dict) -> bool:
    return _safe_bool(row.get("is_warmup_period"))


def aggregate_match_stats(
    header: dict,
    deaths_df: Any,
    hurts_df: Any,
    blinds_df: Any,
    round_ends_df: Any,
    focus_player_query: str | None = None,
    secondary_query: str | None = None,
    extra_meta: dict | None = None,
) -> dict:
    players: dict[str, dict] = {}
    deaths_by_round: dict[int, list[dict]] = {}
    rounds_seen: set[int] = set()
    meta = extra_meta or {}

    # 0. Seed roster from player_info & final_ticks when available
    for info in _to_records(meta.get("player_info")):
        sid = _clean_steamid(info.get("steamid") or info.get("steam_id"))
        if not sid:
            continue
        team = _normalize_team(info.get("team_name") or info.get("team_num") or info.get("team_number"))
        _ensure_player(players, sid, info.get("name") or info.get("player_name"), team)

    final_ct_score = None
    final_t_score = None
    for tick_row in _to_records(meta.get("final_ticks")):
        sid = _clean_steamid(tick_row.get("steamid") or tick_row.get("steam_id"))
        team = _normalize_team(tick_row.get("team_name") or tick_row.get("team_num"))
        if sid:
            entry = _ensure_player(players, sid, tick_row.get("name") or tick_row.get("player_name"), team)
            if team in {"CT", "T"}:
                entry["final_team"] = team
        rounds_total = tick_row.get("team_rounds_total")
        if rounds_total is not None and team in {"CT", "T"}:
            score_val = _safe_int(rounds_total, 0)
            if team == "CT":
                final_ct_score = max(final_ct_score or 0, score_val)
            else:
                final_t_score = max(final_t_score or 0, score_val)

    # 1. Process deaths (skip warmup)
    death_records = [r for r in _to_records(deaths_df) if not _is_warmup(r)]
    death_records.sort(key=lambda r: _safe_int(r.get("tick"), 0))
    victim_death_ticks: dict[tuple[int, str], list[int]] = {}

    for idx, row in enumerate(death_records):
        rnd = _resolve_round(row, idx)
        rounds_seen.add(rnd)
        tick = _safe_int(row.get("tick"), idx * 64)

        att_id = _clean_steamid(row.get("attacker_steamid"))
        vic_id = _clean_steamid(row.get("user_steamid"))
        ast_id = _clean_steamid(row.get("assister_steamid"))
        att_team = _pick_team(row, "attacker")
        vic_team = _pick_team(row, "user")
        is_hs = _safe_bool(row.get("headshot"))
        is_flash_assist = _safe_bool(row.get("assistedflash"))

        if att_id:
            att = _ensure_player(players, att_id, row.get("attacker_name"), att_team)
            if vic_id and att_id != vic_id and (att_team is None or vic_team is None or att_team != vic_team):
                att["kills"] += 1
                att["kill_rounds"].add(rnd)
                if is_hs:
                    att["headshots"] += 1

        if vic_id:
            vic = _ensure_player(players, vic_id, row.get("user_name"), vic_team)
            vic["deaths"] += 1
            vic["dead_rounds"].add(rnd)
            victim_death_ticks.setdefault((rnd, vic_id), []).append(tick)

        if ast_id and ast_id != vic_id:
            ast = _ensure_player(players, ast_id, row.get("assister_name"), None)
            ast["assists"] += 1
            ast["assist_rounds"].add(rnd)
            if is_flash_assist:
                ast["flash_assists"] += 1

        deaths_by_round.setdefault(rnd, []).append(
            {
                "tick": tick,
                "attacker_id": att_id,
                "attacker_team": att_team,
                "victim_id": vic_id,
                "victim_team": vic_team,
                "is_flash_assist": is_flash_assist,
                "assister_id": ast_id,
            }
        )

    # 2. Opening duels & traded / untraded deaths
    for rnd, r_deaths in deaths_by_round.items():
        r_deaths.sort(key=lambda d: d["tick"])
        for d in r_deaths:
            if d["attacker_id"] and d["victim_id"] and d["attacker_id"] != d["victim_id"]:
                players[d["attacker_id"]]["opening_kills"] += 1
                players[d["victim_id"]]["opening_deaths"] += 1
                break

        for i, d in enumerate(r_deaths):
            vic_id = d["victim_id"]
            att_id = d["attacker_id"]
            if not vic_id:
                continue
            traded = False
            if att_id and att_id != vic_id:
                for later in r_deaths[i + 1 :]:
                    if later["tick"] - d["tick"] > TRADE_WINDOW_TICKS:
                        break
                    if later["victim_id"] == att_id and later["attacker_id"] != att_id:
                        traded = True
                        break
            if traded:
                players[vic_id]["traded_rounds"].add(rnd)
            else:
                players[vic_id]["untraded_deaths"] += 1

    # 3. Process damage events (skip warmup)
    hurt_records = [r for r in _to_records(hurts_df) if not _is_warmup(r)]
    for idx, row in enumerate(hurt_records):
        rnd = _resolve_round(row, idx)
        rounds_seen.add(rnd)
        att_id = _clean_steamid(row.get("attacker_steamid"))
        vic_id = _clean_steamid(row.get("user_steamid"))
        att_team = _pick_team(row, "attacker")
        vic_team = _pick_team(row, "user")
        dmg = max(0.0, min(100.0, _safe_float(row.get("dmg_health"), 0.0)))
        weapon = str(row.get("weapon") or "").strip().lower().removeprefix("weapon_")

        if att_id:
            att = _ensure_player(players, att_id, row.get("attacker_name"), att_team)
            is_team_damage = att_team and vic_team and att_team == vic_team
            if vic_id and att_id != vic_id and not is_team_damage:
                att["total_damage"] += dmg
                if weapon in UTILITY_WEAPONS:
                    att["utility_damage"] += dmg

        if vic_id:
            _ensure_player(players, vic_id, row.get("user_name"), vic_team)

    # 4. Process flash blind events (skip warmup, avoid double counting assistedflash)
    already_flash_credited = set()
    for rnd, r_deaths in deaths_by_round.items():
        for d in r_deaths:
            if d["is_flash_assist"] and d["victim_id"]:
                already_flash_credited.add((rnd, d["victim_id"]))

    blind_records = [r for r in _to_records(blinds_df) if not _is_warmup(r)]
    for idx, row in enumerate(blind_records):
        rnd = _resolve_round(row, idx)
        tick = _safe_int(row.get("tick"), 0)
        att_id = _clean_steamid(row.get("attacker_steamid"))
        vic_id = _clean_steamid(row.get("user_steamid"))
        att_team = _pick_team(row, "attacker")
        vic_team = _pick_team(row, "user")
        duration = _safe_float(row.get("blind_duration"), 0.0)

        if not att_id or not vic_id or att_id == vic_id:
            continue
        if att_team and vic_team and att_team == vic_team:
            continue
        att = _ensure_player(players, att_id, row.get("attacker_name"), att_team)
        if duration >= 0.8:
            att["enemies_flashed"] += 1

        if duration >= MIN_FLASH_DURATION and (rnd, vic_id) not in already_flash_credited:
            death_ticks = victim_death_ticks.get((rnd, vic_id), [])
            if any(0 <= (dt - tick) <= FLASH_ASSIST_WINDOW_TICKS for dt in death_ticks):
                att["flash_assists"] += 1
                already_flash_credited.add((rnd, vic_id))

    # 5. Compute rounds & scores (prefer exact engine team_rounds_total for MR12 side swaps)
    if final_ct_score is not None and final_t_score is not None and (final_ct_score + final_t_score) > 0:
        ct_wins = final_ct_score
        t_wins = final_t_score
        total_rounds = ct_wins + t_wins
    else:
        ct_wins = 0
        t_wins = 0
        round_end_records = [r for r in _to_records(round_ends_df) if not _is_warmup(r)]
        for row in round_end_records:
            winner = _normalize_team(row.get("winner"))
            if winner == "CT":
                ct_wins += 1
            elif winner == "T":
                t_wins += 1
        if ct_wins + t_wins > 0:
            total_rounds = ct_wins + t_wins
        else:
            total_rounds = max(1, len(rounds_seen))
            ct_wins = total_rounds // 2 + (total_rounds % 2)
            t_wins = total_rounds - ct_wins

    all_rounds_set = set(range(total_rounds)) if total_rounds > len(rounds_seen) else rounds_seen
    if not all_rounds_set:
        all_rounds_set = {0}

    # 6. Finalize KPI records (keep players who actually participated in the match)
    player_results = []
    for steam_id, p in players.items():
        if p["kills"] == 0 and p["deaths"] == 0 and p["total_damage"] == 0 and p["final_team"] is None:
            continue
        team = p["final_team"] or ("CT" if p["team_votes"]["CT"] >= p["team_votes"]["T"] else "T")
        kills = p["kills"]
        deaths = p["deaths"]
        assists = p["assists"]
        headshots = p["headshots"]

        survived_rounds = all_rounds_set - p["dead_rounds"]
        kast_rounds = p["kill_rounds"] | p["assist_rounds"] | survived_rounds | p["traded_rounds"]
        kast_pct = round(min(100.0, (len(kast_rounds) / max(len(all_rounds_set), 1)) * 100.0), 1)

        adr = round(p["total_damage"] / max(total_rounds, 1), 1)
        hs_pct = round((headshots / kills * 100.0) if kills > 0 else 0.0, 1)
        kd_ratio = round(kills / max(deaths, 1), 2)
        op_total = p["opening_kills"] + p["opening_deaths"]
        opening_duel_win_pct = round((p["opening_kills"] / op_total * 100.0) if op_total > 0 else 50.0, 1)
        util_dpr = round(p["utility_damage"] / max(total_rounds, 1), 1)
        flash_assists = round(float(p["flash_assists"]), 1)
        untraded_pct = round((p["untraded_deaths"] / deaths * 100.0) if deaths > 0 else 0.0, 1)

        player_results.append(
            {
                "steam_id": steam_id,
                "player_name": p["player_name"],
                "team": team,
                "is_focus_player": False,
                "adr": adr,
                "kast_pct": kast_pct,
                "hs_pct": hs_pct,
                "kd_ratio": kd_ratio,
                "opening_duel_win_pct": opening_duel_win_pct,
                "utility_damage_per_round": util_dpr,
                "flash_assists_per_match": flash_assists,
                "untraded_death_pct": untraded_pct,
                "kills": kills,
                "deaths": deaths,
                "assists": assists,
                "headshots": headshots,
                "total_damage": round(p["total_damage"], 1),
                "opening_kills": p["opening_kills"],
                "opening_deaths": p["opening_deaths"],
                "utility_damage": round(p["utility_damage"], 1),
                "enemies_flashed": p["enemies_flashed"],
                "untraded_deaths": p["untraded_deaths"],
            }
        )

    if not player_results:
        raise DemoParseError("No players could be extracted from the replay events.")

    # Select focus player using explicit queries (e.g. SteamID64, then Display Name)
    focus_idx = None
    for candidate in (focus_player_query, secondary_query):
        if focus_idx is not None or not candidate or not candidate.strip():
            continue
        q = candidate.strip().lower()
        for i, pr in enumerate(player_results):
            if pr["steam_id"].lower() == q or pr["player_name"].lower() == q:
                focus_idx = i
                break
        if focus_idx is None:
            for i, pr in enumerate(player_results):
                if q in pr["player_name"].lower():
                    focus_idx = i
                    break

    if focus_idx is None:
        focus_idx = max(range(len(player_results)), key=lambda i: (player_results[i]["kills"], player_results[i]["adr"]))

    player_results[focus_idx]["is_focus_player"] = True
    focus_player = player_results[focus_idx]
    focus_team = focus_player["team"]

    if focus_team == "CT":
        score_team, score_enemy = ct_wins, t_wins
    else:
        score_team, score_enemy = t_wins, ct_wins

    if score_team > score_enemy:
        result = "WIN"
    elif score_team < score_enemy:
        result = "LOSS"
    else:
        result = "TIE"

    map_name = str(header.get("map_name") or "de_mirage").strip() or "de_mirage"

    return {
        "map_name": map_name,
        "total_rounds": total_rounds,
        "score_team": score_team,
        "score_enemy": score_enemy,
        "result": result,
        "focus_player_steamid": focus_player["steam_id"],
        "players": sorted(player_results, key=lambda p: (not p["is_focus_player"], p["team"], -p["kills"])),
    }


def _build_replay_2d(
    map_name: str,
    players_list: list[dict],
    deaths: list[dict],
    round_ends: list[dict],
    extra_meta: dict,
) -> dict | None:
    sampled_ticks = _to_records(extra_meta.get("sampled_ticks"))
    if not sampled_ticks:
        return None

    roster = [
        {
            "idx": idx,
            "steam_id": p["steam_id"],
            "name": p["player_name"],
            "is_focus": bool(p["is_focus_player"]),
        }
        for idx, p in enumerate(players_list)
    ]
    sid_to_idx = {r["steam_id"]: r["idx"] for r in roster}

    rounds_map: dict[int, dict] = {}

    def get_round_bucket(rnd: int) -> dict:
        if rnd not in rounds_map:
            rounds_map[rnd] = {
                "round": rnd + 1,
                "winner": None,
                "startTick": None,
                "endTick": None,
                "frames": [],
                "kills": [],
                "grenades": [],
                "bombEvents": [],
            }
        return rounds_map[rnd]

    for row in [r for r in _to_records(extra_meta.get("round_start")) if not _is_warmup(r)]:
        rnd = _resolve_round(row, 0)
        b = get_round_bucket(rnd)
        t = _safe_int(row.get("tick"), 0)
        if b["startTick"] is None or t < b["startTick"]:
            b["startTick"] = t

    for row in [r for r in _to_records(round_ends) if not _is_warmup(r)]:
        rnd = _resolve_round(row, 0)
        b = get_round_bucket(rnd)
        t = _safe_int(row.get("tick"), 0)
        winner = _normalize_team(row.get("winner"))
        if winner:
            b["winner"] = winner
        if b["endTick"] is None or t > b["endTick"]:
            b["endTick"] = t

    # Group sampled tick rows into frames per round
    frames_by_round_tick: dict[tuple[int, int], list[list]] = {}
    for row in sampled_ticks:
        sid = _clean_steamid(row.get("steamid") or row.get("steam_id"))
        if not sid or sid not in sid_to_idx:
            continue
        x = row.get("X")
        y = row.get("Y")
        if x is None or y is None:
            continue
        rnd = _resolve_round(row, 0)
        t = _safe_int(row.get("tick"), 0)
        team = _normalize_team(row.get("team_num") or row.get("team_name"))
        team_code = 3 if team == "CT" else 2 if team == "T" else 0
        alive = 1 if _safe_bool(row.get("is_alive")) else 0
        hp = max(0, min(100, _safe_int(row.get("health"), 0)))
        frames_by_round_tick.setdefault((rnd, t), []).append(
            [
                sid_to_idx[sid],
                round(_safe_float(x, 0.0)),
                round(_safe_float(y, 0.0)),
                round(_safe_float(row.get("Z"), 0.0)),
                round(_safe_float(row.get("yaw"), 0.0)),
                hp,
                team_code,
                alive,
            ]
        )

    for (rnd, t), plist in sorted(frames_by_round_tick.items(), key=lambda kv: (kv[0][0], kv[0][1])):
        b = get_round_bucket(rnd)
        b["frames"].append({"t": t, "p": plist})

    # Kills
    for row in [r for r in _to_records(deaths) if not _is_warmup(r)]:
        rnd = _resolve_round(row, 0)
        b = get_round_bucket(rnd)
        att_id = _clean_steamid(row.get("attacker_steamid"))
        vic_id = _clean_steamid(row.get("user_steamid"))
        b["kills"].append(
            {
                "t": _safe_int(row.get("tick"), 0),
                "attIdx": sid_to_idx.get(att_id, -1) if att_id else -1,
                "attName": str(row.get("attacker_name") or ""),
                "attTeam": _pick_team(row, "attacker") or "",
                "vicIdx": sid_to_idx.get(vic_id, -1) if vic_id else -1,
                "vicName": str(row.get("user_name") or ""),
                "vicTeam": _pick_team(row, "user") or "",
                "weapon": str(row.get("weapon") or "").removeprefix("weapon_"),
                "hs": _safe_bool(row.get("headshot")),
                "ax": round(_safe_float(row.get("attacker_X"), 0.0)),
                "ay": round(_safe_float(row.get("attacker_Y"), 0.0)),
                "vx": round(_safe_float(row.get("user_X"), 0.0)),
                "vy": round(_safe_float(row.get("user_Y"), 0.0)),
            }
        )

    # Grenades
    grenade_specs = [
        ("smokes", "smoke", 1152),     # ~18s
        ("infernos", "molotov", 448),  # ~7s
        ("flashes", "flash", 48),      # ~0.75s
        ("hes", "he", 48),             # ~0.75s
    ]
    for meta_key, gtype, duration in grenade_specs:
        for row in [r for r in _to_records(extra_meta.get(meta_key)) if not _is_warmup(r)]:
            x = row.get("x") if "x" in row else row.get("X")
            y = row.get("y") if "y" in row else row.get("Y")
            if x is None or y is None:
                continue
            rnd = _resolve_round(row, 0)
            t = _safe_int(row.get("tick"), 0)
            get_round_bucket(rnd)["grenades"].append(
                {
                    "type": gtype,
                    "t": t,
                    "endT": t + duration,
                    "x": round(_safe_float(x, 0.0)),
                    "y": round(_safe_float(y, 0.0)),
                    "z": round(_safe_float(row.get("z") if "z" in row else row.get("Z"), 0.0)),
                }
            )

    # Bomb events
    for meta_key, btype in [
        ("bomb_planted", "planted"),
        ("bomb_defused", "defused"),
        ("bomb_exploded", "exploded"),
    ]:
        for row in [r for r in _to_records(extra_meta.get(meta_key)) if not _is_warmup(r)]:
            rnd = _resolve_round(row, 0)
            x = row.get("user_X") or row.get("X") or row.get("x") or 0
            y = row.get("user_Y") or row.get("Y") or row.get("y") or 0
            get_round_bucket(rnd)["bombEvents"].append(
                {
                    "type": btype,
                    "t": _safe_int(row.get("tick"), 0),
                    "x": round(_safe_float(x, 0.0)),
                    "y": round(_safe_float(y, 0.0)),
                }
            )

    rounds = []
    for rnd in sorted(rounds_map.keys()):
        b = rounds_map[rnd]
        if not b["frames"]:
            continue
        b["frames"].sort(key=lambda f: f["t"])
        b["kills"].sort(key=lambda k: k["t"])
        b["grenades"].sort(key=lambda g: g["t"])
        b["bombEvents"].sort(key=lambda e: e["t"])
        if b["startTick"] is None:
            b["startTick"] = b["frames"][0]["t"]
        if b["endTick"] is None:
            b["endTick"] = b["frames"][-1]["t"]
        rounds.append(b)

    if not rounds:
        return None

    return {
        "map_name": map_name,
        "tickrate": 64,
        "players": roster,
        "rounds": rounds,
    }


def parse_replay_file(
    file_path: Path,
    focus_player_query: str | None = None,
    secondary_query: str | None = None,
) -> tuple[dict, str]:
    lower_name = file_path.name.lower()
    if not lower_name.endswith(".dem"):
        raise DemoParseError("Only CS2 .dem replay files are supported.")

    try:
        header, deaths, hurts, blinds, round_ends, extra_meta = extract_events_from_dem(file_path)
        source = "demo_upload"
        parsed = aggregate_match_stats(
            header=header,
            deaths_df=deaths,
            hurts_df=hurts,
            blinds_df=blinds,
            round_ends_df=round_ends,
            focus_player_query=focus_player_query,
            secondary_query=secondary_query,
            extra_meta=extra_meta,
        )
        parsed["replay_2d"] = _build_replay_2d(
            map_name=parsed["map_name"],
            players_list=parsed["players"],
            deaths=deaths,
            round_ends=round_ends,
            extra_meta=extra_meta,
        )
    except DemoParseError:
        raise
    except (KeyboardInterrupt, SystemExit):
        raise
    except BaseException as exc:
        raise DemoParseError(f"Failed to parse CS2 .dem replay: {exc}") from exc

    return parsed, source


def update_crowdsourced_benchmarks(
    db: Session,
    rank_tier: str,
    lobby_players: list[PlayerStat],
) -> int:
    """Fold non-focus lobby players (the other 9 players in the demo) into RankBenchmarks."""
    peers = [p for p in lobby_players if not p.is_focus_player]
    if not peers:
        return 0

    benchmarks = (
        db.query(RankBenchmark)
        .filter(RankBenchmark.rank_tier == rank_tier)
        .all()
    )
    bench_map = {b.stat_key: b for b in benchmarks}
    n_new = len(peers)

    for stat_key in STAT_KEYS:
        bench = bench_map.get(stat_key)
        if not bench:
            continue
        values = [float(getattr(p, stat_key)) for p in peers]
        n_old = bench.static_sample_count + bench.crowd_sample_count
        old_mean = bench.mean
        old_var = bench.std_dev ** 2

        new_mean_batch = sum(values) / n_new
        batch_var = sum((v - new_mean_batch) ** 2 for v in values) / n_new

        n_total = n_old + n_new
        combined_mean = (n_old * old_mean + n_new * new_mean_batch) / n_total
        combined_var = (
            n_old * (old_var + (old_mean - combined_mean) ** 2)
            + n_new * (batch_var + (new_mean_batch - combined_mean) ** 2)
        ) / n_total
        combined_std = max(0.05, math.sqrt(combined_var))

        z25 = 0.6745
        sign = 1.0 if bench.higher_is_better else -1.0
        bench.mean = round(combined_mean, 2)
        bench.std_dev = round(combined_std, 2)
        bench.p50 = round(combined_mean, 2)
        bench.p25 = round(combined_mean - sign * z25 * combined_std, 2)
        bench.p75 = round(combined_mean + sign * z25 * combined_std, 2)
        bench.crowd_sample_count += n_new

    db.commit()
    return n_new
