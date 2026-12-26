import { STAT_KEYS } from './benchmarks'

const STRENGTH_TIPS = {
  adr: 'Your raw damage output on {map} is creating constant HP pressure. Convert that chip damage into site executes by calling fast trades right after heavy exchanges.',
  kast_pct: "Strong round-to-round impact on {map}. You rarely disappear in a round—keep taking late-round space and anchoring off your teammates' utility.",
  hs_pct: 'Crisp crosshair placement is winning clean rifles duels on {map}. Keep playing tight head-height angles and avoid over-committing to wide sprays.',
  kd_ratio: 'High duel efficiency is giving your team consistent man-advantages. Stay disciplined in post-plants so you preserve that edge until round end.',
  opening_duel_win_pct: 'You are repeatedly cracking open rounds early on {map}. Tell your team when you are taking the opening contact so they can immediately swing behind you.',
  utility_damage_per_round: 'Great grenade value on {map}. Your HE and molotov timing is softening chokepoints before gunfights even start—keep prioritizing early utility.',
  flash_assists_per_match: "Your pop-flashes are directly setting up free kills for teammates. Keep calling 'flashing in 3-2-1' so your entry keeps capitalizing.",
  untraded_death_pct: 'Excellent spacing and trade discipline on {map}. Even when you fall, you put your team in position to immediately reclaim the kill.',
}

const FOCUS_TIPS = {
  adr: 'Low damage output suggests passive positioning or lost sprays on {map}. Warm up 10 minutes on DM focusing on 5-bullet bursts and take at least one proactive mid/map-control duel per T half.',
  kast_pct: 'Too many empty rounds with zero kills, assists, or trades. Play closer to your pack on {map}, ask for a flash before dry-peeking, and save/re-position earlier in losing 2v4s.',
  hs_pct: 'Body-shot bias is costing close duels. Practice pre-aim Workshop maps for {map} angles and verify your crosshair sits at head height before every corner swing.',
  kd_ratio: "You're taking low-percentage gunfights or fighting wounded. Reset angles after firing 3–4 bullets, abuse cover between bursts, and avoid re-peeking AWPs on {map}.",
  opening_duel_win_pct: 'Early exits are hurting round win odds. Swap passive opening lines on {map} or request a teammate support flash before contesting first contact.',
  utility_damage_per_round: 'Leaving free damage in your buy menu. On {map}, throw early-round HE grenades into default chokepoints and save a molotov to delay bomb plants or flush anchor corners.',
  flash_assists_per_match: "Your flashes aren't converting into kills. Practice 2 instant pop-flashes on {map} that bounce off entry walls and verbally call them right as teammates swing.",
  untraded_death_pct: "Too many isolated deaths where no teammate can refrag you on {map}. Enforce the 'one-corner rule'—stay within 1–2 seconds of a teammate's line of sight before taking dry duels.",
}

// Abramowitz & Stegun 7.1.26 approximation (max error < 1.5e-7)
function erf(x) {
  const sign = x >= 0 ? 1 : -1
  const ax = Math.abs(x)
  const a1 = 0.254829592
  const a2 = -0.284496736
  const a3 = 1.421413741
  const a4 = -1.453152027
  const a5 = 1.061405429
  const p = 0.3275911
  const t = 1.0 / (1.0 + p * ax)
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax)
  return sign * y
}

function round1(v) {
  return Math.round(v * 10) / 10
}

function round2(v) {
  return Math.round(v * 100) / 100
}

export function computePercentile(value, mean, stdDev, higherIsBetter) {
  const safeStd = Math.max(Number(stdDev), 1e-6)
  let z = (Number(value) - Number(mean)) / safeStd
  if (!higherIsBetter) z = -z
  const pct = 0.5 * (1.0 + erf(z / Math.SQRT2)) * 100.0
  return round1(Math.max(1.0, Math.min(99.0, pct)))
}

function ordinal(val) {
  const n = Math.round(val)
  if (Math.abs(n) % 100 >= 11 && Math.abs(n) % 100 <= 13) return `${n}th`
  const suffix = { 1: 'st', 2: 'nd', 3: 'rd' }[Math.abs(n) % 10] || 'th'
  return `${n}${suffix}`
}

export function gradeFromPercentile(pct) {
  if (pct >= 82) return 'S'
  if (pct >= 68) return 'A'
  if (pct >= 52) return 'B'
  if (pct >= 38) return 'C'
  return 'D'
}

function formatVal(val, unit, statKey) {
  if (statKey === 'kd_ratio') return Number(val).toFixed(2)
  if (unit === '%') return `${Number(val).toFixed(1)}%`
  return Number(val).toFixed(1)
}

function formatMapLabel(mapName) {
  const clean = String(mapName || 'mirage').replace(/^de_/, '')
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

function buildCard(entry, mapName, isStrength, thresholdMet) {
  const template = isStrength ? STRENGTH_TIPS[entry.stat_key] : FOCUS_TIPS[entry.stat_key]
  const tip = template.replaceAll('{map}', formatMapLabel(mapName))
  const badge = isStrength
    ? (thresholdMet ? 'Elite >75th' : 'Solid')
    : (thresholdMet ? 'Key Leak <35th' : 'Room to Grow')
  return {
    ...entry,
    badge,
    threshold_met: thresholdMet,
    delta: round2(entry.player_value - entry.rank_avg),
    tip,
    impact_label: entry.win_correlation >= 0.8 ? 'High' : 'Medium',
  }
}

export function getFocusPlayer(match) {
  if (!match?.players?.length) return null
  return (
    match.players.find((p) => p.is_focus_player || p.steam_id === match.focus_player_steamid) ||
    match.players[0]
  )
}

export function buildMatchInsights(match, benchMap, targetTier) {
  const focus = getFocusPlayer(match)
  if (!focus) return { error: 'Match has no player stats.' }

  const statEntries = []
  let weightedSum = 0
  let weightTotal = 0
  let totalStatic = 0
  let totalCrowd = 0

  for (const statKey of STAT_KEYS) {
    const bench = benchMap?.[statKey]
    if (!bench) continue
    const playerVal = round2(Number(focus[statKey] ?? 0))
    const pct = computePercentile(playerVal, bench.mean, bench.std_dev, bench.higher_is_better)
    const status = pct >= 75 ? 'strength' : pct <= 35 ? 'focus' : 'average'

    let priorityScore = round2(bench.win_correlation * Math.max(0, 50 - pct))
    if (pct <= 35) {
      priorityScore = round2(bench.win_correlation * (35 - pct + 15))
    }

    statEntries.push({
      stat_key: statKey,
      label: bench.label,
      category: bench.category,
      unit: bench.unit,
      higher_is_better: bench.higher_is_better,
      win_correlation: bench.win_correlation,
      player_value: playerVal,
      player_display: formatVal(playerVal, bench.unit, statKey),
      rank_avg: round2(bench.mean),
      rank_avg_display: formatVal(bench.mean, bench.unit, statKey),
      p25: round2(bench.p25),
      p50: round2(bench.p50),
      p75: round2(bench.p75),
      percentile: pct,
      rank_avg_percentile: 50.0,
      status,
      priority_score: priorityScore,
      static_sample_count: bench.static_sample_count,
      crowd_sample_count: bench.crowd_sample_count,
    })

    weightedSum += pct * bench.win_correlation
    weightTotal += bench.win_correlation
    totalStatic = Math.max(totalStatic, bench.static_sample_count)
    totalCrowd = Math.max(totalCrowd, bench.crowd_sample_count)
  }

  const overallPercentile = weightTotal > 0 ? round1(weightedSum / weightTotal) : 50.0
  const grade = gradeFromPercentile(overallPercentile)

  const strictStrengths = statEntries
    .filter((e) => e.percentile >= 75)
    .sort((a, b) => b.percentile - a.percentile)
  const strengthsCards = strictStrengths.slice(0, 3).map((e) => buildCard(e, match.map_name, true, true))
  if (strengthsCards.length < 3) {
    const used = new Set(strengthsCards.map((c) => c.stat_key))
    const padding = statEntries
      .filter((e) => !used.has(e.stat_key) && e.percentile >= 55)
      .sort((a, b) => b.percentile - a.percentile)
    for (const e of padding.slice(0, 3 - strengthsCards.length)) {
      strengthsCards.push(buildCard(e, match.map_name, true, false))
    }
  }

  const strengthKeys = new Set(strengthsCards.map((c) => c.stat_key))
  const strictFocus = statEntries
    .filter((e) => e.percentile <= 35)
    .sort((a, b) => b.priority_score - a.priority_score)
  const focusCards = strictFocus.slice(0, 3).map((e) => buildCard(e, match.map_name, false, true))
  if (focusCards.length < 3) {
    const used = new Set([...strengthKeys, ...focusCards.map((c) => c.stat_key)])
    const padding = statEntries
      .filter((e) => !used.has(e.stat_key) && e.percentile < 55)
      .sort((a, b) => b.priority_score - a.priority_score)
    for (const e of padding.slice(0, 3 - focusCards.length)) {
      focusCards.push(buildCard(e, match.map_name, false, false))
    }
  }

  const topStrength = strengthsCards[0]?.label || 'Balanced play'
  const topFocus = focusCards[0]?.label || 'Consistency'
  const summary = `${ordinal(overallPercentile)} percentile overall for ${targetTier} — lean on your ${topStrength}, and prioritize fixing ${topFocus} first.`

  return {
    match_id: match.id,
    map_name: match.map_name,
    match_rank_tier: match.rank_tier,
    compared_rank_tier: targetTier,
    focus_player_name: focus.player_name,
    focus_player_steamid: focus.steam_id,
    overall_percentile: overallPercentile,
    grade,
    summary,
    static_sample_count: totalStatic,
    crowd_sample_count: totalCrowd,
    total_benchmark_samples: totalStatic + totalCrowd,
    stats: statEntries,
    strengths: strengthsCards,
    focus_areas: focusCards,
  }
}
