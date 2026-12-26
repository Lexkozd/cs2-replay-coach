import math
from typing import Any

from sqlalchemy.orm import Session

from backend.models import Match, PlayerStat, RankBenchmark
from backend.seed import STAT_KEYS

STRENGTH_TIPS = {
    "adr": "Your raw damage output on {map} is creating constant HP pressure. Convert that chip damage into site executes by calling fast trades right after heavy exchanges.",
    "kast_pct": "Strong round-to-round impact on {map}. You rarely disappear in a round—keep taking late-round space and anchoring off your teammates' utility.",
    "hs_pct": "Crisp crosshair placement is winning clean rifles duels on {map}. Keep playing tight head-height angles and avoid over-committing to wide sprays.",
    "kd_ratio": "High duel efficiency is giving your team consistent man-advantages. Stay disciplined in post-plants so you preserve that edge until round end.",
    "opening_duel_win_pct": "You are repeatedly cracking open rounds early on {map}. Tell your team when you are taking the opening contact so they can immediately swing behind you.",
    "utility_damage_per_round": "Great grenade value on {map}. Your HE and molotov timing is softening chokepoints before gunfights even start—keep prioritizing early utility.",
    "flash_assists_per_match": "Your pop-flashes are directly setting up free kills for teammates. Keep calling 'flashing in 3-2-1' so your entry keeps capitalizing.",
    "untraded_death_pct": "Excellent spacing and trade discipline on {map}. Even when you fall, you put your team in position to immediately reclaim the kill.",
}

FOCUS_TIPS = {
    "adr": "Low damage output suggests passive positioning or lost sprays on {map}. Warm up 10 minutes on DM focusing on 5-bullet bursts and take at least one proactive mid/map-control duel per T half.",
    "kast_pct": "Too many empty rounds with zero kills, assists, or trades. Play closer to your pack on {map}, ask for a flash before dry-peeking, and save/re-position earlier in losing 2v4s.",
    "hs_pct": "Body-shot bias is costing close duels. Practice pre-aim Workshop maps for {map} angles and verify your crosshair sits at head height before every corner swing.",
    "kd_ratio": "You're taking low-percentage gunfights or fighting wounded. Reset angles after firing 3–4 bullets, abuse cover between bursts, and avoid re-peeking AWPs on {map}.",
    "opening_duel_win_pct": "Early exits are hurting round win odds. Swap passive opening lines on {map} or request a teammate support flash before contesting first contact.",
    "utility_damage_per_round": "Leaving free damage in your buy menu. On {map}, throw early-round HE grenades into default chokepoints and save a molotov to delay bomb plants or flush anchor corners.",
    "flash_assists_per_match": "Your flashes aren't converting into kills. Practice 2 instant pop-flashes on {map} that bounce off entry walls and verbally call them right as teammates swing.",
    "untraded_death_pct": "Too many isolated deaths where no teammate can refrag you on {map}. Enforce the 'one-corner rule'—stay within 1–2 seconds of a teammate's line of sight before taking dry duels.",
}


def compute_percentile(value: float, mean: float, std_dev: float, higher_is_better: bool) -> float:
    safe_std = max(float(std_dev), 1e-6)
    z = (float(value) - float(mean)) / safe_std
    if not higher_is_better:
        z = -z
    pct = 0.5 * (1.0 + math.erf(z / math.sqrt(2.0))) * 100.0
    return round(max(1.0, min(99.0, pct)), 1)


def _ordinal(val: float) -> str:
    n = int(round(val))
    if 11 <= (abs(n) % 100) <= 13:
        return f"{n}th"
    return f"{n}{({1: 'st', 2: 'nd', 3: 'rd'}).get(abs(n) % 10, 'th')}"


def _grade_from_percentile(pct: float) -> str:
    if pct >= 82:
        return "S"
    if pct >= 68:
        return "A"
    if pct >= 52:
        return "B"
    if pct >= 38:
        return "C"
    return "D"


def _format_val(val: float, unit: str, stat_key: str) -> str:
    if stat_key == "kd_ratio":
        return f"{val:.2f}"
    if unit == "%":
        return f"{val:.1f}%"
    if unit == "dmg":
        return f"{val:.1f}"
    return f"{val:.1f}"


def _build_card(entry: dict, map_name: str, is_strength: bool, threshold_met: bool) -> dict:
    key = entry["stat_key"]
    template = STRENGTH_TIPS[key] if is_strength else FOCUS_TIPS[key]
    tip = template.format(map=map_name.replace("de_", "").capitalize())
    delta = round(entry["player_value"] - entry["rank_avg"], 2)

    if is_strength:
        badge = "Elite >75th" if threshold_met else "Solid"
    else:
        badge = "Key Leak <35th" if threshold_met else "Room to Grow"

    return {
        **entry,
        "badge": badge,
        "threshold_met": threshold_met,
        "delta": delta,
        "tip": tip,
        "impact_label": "High" if entry["win_correlation"] >= 0.80 else "Medium",
    }


def get_focus_player(match: Match) -> PlayerStat | None:
    for p in match.player_stats:
        if p.is_focus_player or p.steam_id == match.focus_player_steamid:
            return p
    return match.player_stats[0] if match.player_stats else None


def build_match_insights(
    db: Session,
    match: Match,
    rank_tier_override: str | None = None,
) -> dict[str, Any]:
    target_tier = rank_tier_override or match.rank_tier
    focus = get_focus_player(match)
    if focus is None:
        return {"error": "Match has no player stats."}

    benchmarks = (
        db.query(RankBenchmark)
        .filter(RankBenchmark.rank_tier == target_tier)
        .all()
    )
    bench_map = {b.stat_key: b for b in benchmarks}

    stat_entries = []
    weighted_sum = 0.0
    weight_total = 0.0
    total_static = 0
    total_crowd = 0

    for stat_key in STAT_KEYS:
        bench = bench_map.get(stat_key)
        if not bench:
            continue
        player_val = round(float(getattr(focus, stat_key)), 2)
        pct = compute_percentile(player_val, bench.mean, bench.std_dev, bench.higher_is_better)

        if pct >= 75.0:
            status = "strength"
        elif pct <= 35.0:
            status = "focus"
        else:
            status = "average"

        priority_score = round(bench.win_correlation * max(0.0, 50.0 - pct), 2)
        if pct <= 35.0:
            priority_score = round(bench.win_correlation * (35.0 - pct + 15.0), 2)

        entry = {
            "stat_key": stat_key,
            "label": bench.label,
            "category": bench.category,
            "unit": bench.unit,
            "higher_is_better": bench.higher_is_better,
            "win_correlation": bench.win_correlation,
            "player_value": player_val,
            "player_display": _format_val(player_val, bench.unit, stat_key),
            "rank_avg": round(bench.mean, 2),
            "rank_avg_display": _format_val(bench.mean, bench.unit, stat_key),
            "p25": round(bench.p25, 2),
            "p50": round(bench.p50, 2),
            "p75": round(bench.p75, 2),
            "percentile": pct,
            "rank_avg_percentile": 50.0,
            "status": status,
            "priority_score": priority_score,
            "static_sample_count": bench.static_sample_count,
            "crowd_sample_count": bench.crowd_sample_count,
        }
        stat_entries.append(entry)
        weighted_sum += pct * bench.win_correlation
        weight_total += bench.win_correlation
        total_static = max(total_static, bench.static_sample_count)
        total_crowd = max(total_crowd, bench.crowd_sample_count)

    overall_percentile = round(weighted_sum / weight_total, 1) if weight_total > 0 else 50.0
    grade = _grade_from_percentile(overall_percentile)

    # Top 3 Strengths: >75th first, pad with >=55th if needed
    strict_strengths = sorted(
        [e for e in stat_entries if e["percentile"] >= 75.0],
        key=lambda e: e["percentile"],
        reverse=True,
    )
    strengths_cards = [_build_card(e, match.map_name, True, True) for e in strict_strengths[:3]]
    if len(strengths_cards) < 3:
        used_keys = {c["stat_key"] for c in strengths_cards}
        padding = sorted(
            [e for e in stat_entries if e["stat_key"] not in used_keys and e["percentile"] >= 55.0],
            key=lambda e: e["percentile"],
            reverse=True,
        )
        for e in padding[: 3 - len(strengths_cards)]:
            strengths_cards.append(_build_card(e, match.map_name, True, False))

    # Top 3 Focus Areas: <35th ranked by win_correlation * deficit, pad with <55th if needed
    strength_keys = {c["stat_key"] for c in strengths_cards}
    strict_focus = sorted(
        [e for e in stat_entries if e["percentile"] <= 35.0],
        key=lambda e: e["priority_score"],
        reverse=True,
    )
    focus_cards = [_build_card(e, match.map_name, False, True) for e in strict_focus[:3]]
    if len(focus_cards) < 3:
        used_keys = strength_keys | {c["stat_key"] for c in focus_cards}
        padding = sorted(
            [e for e in stat_entries if e["stat_key"] not in used_keys and e["percentile"] < 55.0],
            key=lambda e: e["priority_score"],
            reverse=True,
        )
        for e in padding[: 3 - len(focus_cards)]:
            focus_cards.append(_build_card(e, match.map_name, False, False))

    top_strength_label = strengths_cards[0]["label"] if strengths_cards else "Balanced play"
    top_focus_label = focus_cards[0]["label"] if focus_cards else "Consistency"
    summary = (
        f"{_ordinal(overall_percentile)} percentile overall for {target_tier} — "
        f"lean on your {top_strength_label}, and prioritize fixing {top_focus_label} first."
    )

    return {
        "match_id": match.id,
        "map_name": match.map_name,
        "match_rank_tier": match.rank_tier,
        "compared_rank_tier": target_tier,
        "focus_player_name": focus.player_name,
        "focus_player_steamid": focus.steam_id,
        "overall_percentile": overall_percentile,
        "grade": grade,
        "summary": summary,
        "static_sample_count": total_static,
        "crowd_sample_count": total_crowd,
        "total_benchmark_samples": total_static + total_crowd,
        "stats": stat_entries,
        "strengths": strengths_cards,
        "focus_areas": focus_cards,
    }
