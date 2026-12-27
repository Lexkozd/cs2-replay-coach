import { computePercentile } from '../browserEngine/coaching'

const STAT_FORMATS = {
  adr: (v) => `${Number(v).toFixed(1)}`,
  kast_pct: (v) => `${Number(v).toFixed(1)}%`,
  hs_pct: (v) => `${Number(v).toFixed(1)}%`,
  kd_ratio: (v) => `${Number(v).toFixed(2)}`,
  opening_duel_win_pct: (v) => `${Number(v).toFixed(1)}%`,
  utility_damage_per_round: (v) => `${Number(v).toFixed(1)}`,
  flash_assists_per_match: (v) => `${Number(v).toFixed(1)}`,
  untraded_death_pct: (v) => `${Number(v).toFixed(1)}%`,
}

function mean(arr) {
  if (!arr.length) return 0
  return arr.reduce((sum, x) => sum + Number(x || 0), 0) / arr.length
}

function stdDev(arr) {
  if (arr.length < 2) return 0
  const m = mean(arr)
  const variance = arr.reduce((sum, x) => sum + (Number(x || 0) - m) ** 2, 0) / arr.length
  return Math.sqrt(variance)
}

function gradeFromScore(score) {
  if (score >= 82) return 'S'
  if (score >= 68) return 'A'
  if (score >= 52) return 'B'
  if (score >= 36) return 'C'
  return 'D'
}

/**
 * Hybrid CS2 Stat Engine:
 * Fuses local parsed .dem replays WITH live online crawled player intelligence
 * (FACEIT public CS2 stats, Steam Community HTML crawler, Leetify API, Valve CS2 API).
 * Works with local demos only, online crawl only, or both blended together!
 */
export function computeCareerStatEngine(
  matches = [],
  benchmarks = [],
  rankTier = '10k-15k (Blue)',
  onlineIntel = null,
) {
  const benchByKey = {}
  for (const b of benchmarks || []) {
    benchByKey[b.stat_key] = b
  }

  const totalMatches = matches.length
  const onlineKpis = onlineIntel?.aggregated_kpis || {}
  const onlineMaps = Array.isArray(onlineIntel?.online_maps) ? onlineIntel.online_maps : []
  const hasOnlineKpis = Object.keys(onlineKpis).length > 0

  if (totalMatches === 0 && !hasOnlineKpis) {
    return {
      mode: 'empty',
      totalMatches: 0,
      onlineMatches: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      winRate: 0,
      coachRating: 0,
      grade: '—',
      totalKills: 0,
      totalDeaths: 0,
      totalAssists: 0,
      averages: {},
      radarStats: [],
      pillars: [],
      mapBreakdown: [],
      strengths: [],
      focusAreas: [],
      rankTier,
    }
  }

  const mode =
    totalMatches > 0 && hasOnlineKpis
      ? 'hybrid'
      : hasOnlineKpis
      ? 'online'
      : 'local'

  const localWins = matches.filter((m) => m.result === 'WIN').length
  const localLosses = matches.filter((m) => m.result === 'LOSS').length
  const localTies = matches.filter((m) => m.result === 'TIE').length

  const onlineMatches = Number(onlineIntel?.faceit?.matches || 0)
  const onlineWins = Number(onlineIntel?.faceit?.wins || 0)
  const onlineLosses = Math.max(0, onlineMatches - onlineWins)

  const wins = totalMatches > 0 ? localWins : onlineWins
  const losses = totalMatches > 0 ? localLosses : onlineLosses
  const ties = totalMatches > 0 ? localTies : 0
  const winRate =
    totalMatches > 0 && hasOnlineKpis && onlineKpis.win_rate !== undefined
      ? ((localWins / totalMatches) * 100 * 0.65 + Number(onlineKpis.win_rate) * 0.35)
      : totalMatches > 0
      ? (localWins / totalMatches) * 100
      : Number(onlineKpis.win_rate || 0)

  const totalKills = matches.reduce((s, m) => s + Number(m.kills || 0), 0)
  const totalDeaths = matches.reduce((s, m) => s + Number(m.deaths || 0), 0)
  const totalAssists = matches.reduce((s, m) => s + Number(m.assists || 0), 0)

  const kpiKeys = [
    'kast_pct',
    'adr',
    'untraded_death_pct',
    'kd_ratio',
    'opening_duel_win_pct',
    'utility_damage_per_round',
    'flash_assists_per_match',
    'hs_pct',
  ]

  const averages = {}
  const statSources = {}
  for (const key of kpiKeys) {
    const benchMean = Number(benchByKey[key]?.mean ?? 50)
    const hasLocal = totalMatches > 0
    const localVal = hasLocal ? mean(matches.map((m) => Number(m[key] ?? 0))) : null
    const onlineVal = onlineKpis[key] !== undefined && onlineKpis[key] !== null ? Number(onlineKpis[key]) : null

    if (hasLocal && onlineVal !== null) {
      // Blend 65% local .dem precision + 35% online crawled career sample
      averages[key] = localVal * 0.65 + onlineVal * 0.35
      statSources[key] = 'Hybrid'
    } else if (hasLocal) {
      averages[key] = localVal
      statSources[key] = 'Local .dem'
    } else if (onlineVal !== null) {
      averages[key] = onlineVal
      statSources[key] = 'Online Crawl'
    } else {
      averages[key] = benchMean
      statSources[key] = 'Rank Baseline'
    }
  }

  const radarStats = kpiKeys.map((key) => {
    const b = benchByKey[key] || {
      stat_key: key,
      label: key,
      category: 'Combat',
      higher_is_better: key !== 'untraded_death_pct',
      mean: averages[key],
      std_dev: 10,
      p25: 0,
      p75: 100,
      win_correlation: 0.5,
    }
    const val = averages[key]
    const pct = computePercentile(val, b.mean, b.std_dev, b.higher_is_better)
    const fmt = STAT_FORMATS[key] || ((x) => Number(x).toFixed(1))
    const status = pct >= 75 ? 'strength' : pct <= 35 ? 'focus' : 'average'

    return {
      stat_key: key,
      label: b.label,
      category: b.category,
      source: statSources[key],
      higher_is_better: b.higher_is_better,
      win_correlation: b.win_correlation,
      player_value: Math.round(val * 100) / 100,
      player_display: fmt(val),
      rank_avg_display: fmt(b.mean),
      p25: fmt(b.p25),
      p75: fmt(b.p75),
      percentile: pct,
      status,
    }
  })

  const pctMap = Object.fromEntries(radarStats.map((s) => [s.stat_key, s.percentile]))

  const adrStd = stdDev(matches.map((m) => Number(m.adr || 0)))
  const kastStd = stdDev(matches.map((m) => Number(m.kast_pct || 0)))
  let consistencyScore = 60
  let consistencyDetail = 'Upload 2+ demos or crawl online maps'
  if (totalMatches >= 2) {
    consistencyScore = Math.max(15, Math.min(98, Math.round(100 - adrStd * 1.6 - kastStd * 1.2)))
    consistencyDetail = `±${adrStd.toFixed(1)} ADR spread (${totalMatches} demos)`
  } else if (onlineMaps.length >= 2) {
    const mapWrStd = stdDev(onlineMaps.map((x) => Number(x.win_rate || 50)))
    consistencyScore = Math.max(25, Math.min(95, Math.round(92 - mapWrStd * 1.5)))
    consistencyDetail = `±${mapWrStd.toFixed(1)}% map WR spread (${onlineMaps.length} maps)`
  }

  const pillars = [
    {
      key: 'firepower',
      label: 'Firepower',
      score: Math.round(pctMap.adr * 0.55 + pctMap.kd_ratio * 0.45),
      detail: `${averages.adr.toFixed(1)} ADR · ${averages.kd_ratio.toFixed(2)} K/D`,
      source: statSources.adr,
      color: 'magenta',
    },
    {
      key: 'aim',
      label: 'Aim & Duels',
      score: Math.round(pctMap.hs_pct * 0.45 + pctMap.opening_duel_win_pct * 0.55),
      detail: `${averages.hs_pct.toFixed(1)}% HS · ${averages.opening_duel_win_pct.toFixed(0)}% Entry`,
      source: statSources.hs_pct,
      color: 'coral',
    },
    {
      key: 'impact',
      label: 'Round Impact',
      score: Math.round(pctMap.kast_pct),
      detail: `${averages.kast_pct.toFixed(1)}% KAST`,
      source: statSources.kast_pct,
      color: 'green',
    },
    {
      key: 'trading',
      label: 'Trade Discipline',
      score: Math.round(pctMap.untraded_death_pct),
      detail: `${averages.untraded_death_pct.toFixed(1)}% untraded deaths`,
      source: statSources.untraded_death_pct,
      color: 'gold',
    },
    {
      key: 'utility',
      label: 'Utility Impact',
      score: Math.round(pctMap.utility_damage_per_round * 0.6 + pctMap.flash_assists_per_match * 0.4),
      detail: `${averages.utility_damage_per_round.toFixed(1)} util/rd · ${averages.flash_assists_per_match.toFixed(1)} fl`,
      source: statSources.utility_damage_per_round,
      color: 'blue',
    },
    {
      key: 'consistency',
      label: 'Consistency',
      score: consistencyScore,
      detail: consistencyDetail,
      source: totalMatches >= 2 ? 'Local .dem' : onlineMaps.length >= 2 ? 'Online Crawl' : 'Baseline',
      color: 'paper',
    },
  ]

  const weightedSum = radarStats.reduce((s, r) => s + r.percentile * (r.win_correlation || 0.5), 0)
  const totalWeight = radarStats.reduce((s, r) => s + (r.win_correlation || 0.5), 0) || 1
  const coachRating = Math.round((weightedSum / totalWeight) * 10) / 10
  const grade = gradeFromScore(coachRating)

  // Merge Local .dem Map Pool + Online Crawled FACEIT Map Pool
  const mapMap = {}
  for (const om of onlineMaps) {
    const key = om.map_name || 'unknown'
    mapMap[key] = {
      map_name: key,
      source: 'Online Crawl',
      matches: Number(om.matches || 0),
      wins: Number(om.wins || 0),
      losses: Number(om.losses || 0),
      ties: 0,
      winRate: Number(om.win_rate || 0),
      avgAdr: Number(om.avg_adr || 0),
      avgKast: null,
      avgKd: Number(om.avg_kd || 0),
      avgHs: Number(om.avg_hs || 0),
    }
  }

  const localGroups = {}
  for (const m of matches) {
    const key = m.map_name || 'unknown'
    if (!localGroups[key]) localGroups[key] = []
    localGroups[key].push(m)
  }
  for (const [key, list] of Object.entries(localGroups)) {
    const mWins = list.filter((x) => x.result === 'WIN').length
    const mLosses = list.filter((x) => x.result === 'LOSS').length
    const mTies = list.filter((x) => x.result === 'TIE').length
    const existing = mapMap[key]
    if (existing) {
      mapMap[key] = {
        ...existing,
        source: 'Hybrid',
        matches: existing.matches + list.length,
        wins: existing.wins + mWins,
        losses: existing.losses + mLosses,
        ties: mTies,
        winRate: ((existing.wins + mWins) / Math.max(1, existing.matches + list.length)) * 100,
        avgAdr: existing.avgAdr > 0 ? existing.avgAdr * 0.4 + mean(list.map((x) => x.adr)) * 0.6 : mean(list.map((x) => x.adr)),
        avgKast: mean(list.map((x) => x.kast_pct)),
        avgKd: existing.avgKd > 0 ? existing.avgKd * 0.4 + mean(list.map((x) => x.kd_ratio)) * 0.6 : mean(list.map((x) => x.kd_ratio)),
        avgHs: mean(list.map((x) => x.hs_pct)),
      }
    } else {
      mapMap[key] = {
        map_name: key,
        source: 'Local .dem',
        matches: list.length,
        wins: mWins,
        losses: mLosses,
        ties: mTies,
        winRate: (mWins / list.length) * 100,
        avgAdr: mean(list.map((x) => x.adr)),
        avgKast: mean(list.map((x) => x.kast_pct)),
        avgKd: mean(list.map((x) => x.kd_ratio)),
        avgHs: mean(list.map((x) => x.hs_pct)),
      }
    }
  }

  const mapBreakdown = Object.values(mapMap).sort(
    (a, b) => b.matches - a.matches || b.winRate - a.winRate,
  )

  const measuredStats = radarStats.filter((s) => s.source !== 'Rank Baseline')
  const strengths = [...measuredStats]
    .filter((s) => s.percentile >= 60)
    .sort((a, b) => b.percentile - a.percentile)
    .slice(0, 3)

  const focusAreas = [...measuredStats]
    .filter((s) => s.percentile <= 45)
    .sort((a, b) => (100 - b.percentile) * b.win_correlation - (100 - a.percentile) * a.win_correlation)
    .slice(0, 3)

  return {
    mode,
    totalMatches,
    onlineMatches,
    wins,
    losses,
    ties,
    winRate,
    coachRating,
    grade,
    totalKills,
    totalDeaths,
    totalAssists,
    averages,
    radarStats,
    pillars,
    mapBreakdown,
    strengths,
    focusAreas,
    rankTier,
  }
}
