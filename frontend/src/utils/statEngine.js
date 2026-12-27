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
 * Custom local CS2 Stat Engine:
 * Aggregates parsed .dem match history + Premier rank benchmarks into:
 * - Composite Coach Rating (0-100) + letter grade
 * - 6 Skill Pillars (Firepower, Aim, Trade Discipline, Round Impact, Utility, Consistency)
 * - Career KPI averages & rank percentiles (for Radar + Benchmarks overlay)
 * - Per-map performance breakdown
 * - Career Strengths & Focus Areas
 */
export function computeCareerStatEngine(matches = [], benchmarks = [], rankTier = '10k-15k (Blue)') {
  const benchByKey = {}
  for (const b of benchmarks || []) {
    benchByKey[b.stat_key] = b
  }

  const totalMatches = matches.length
  if (totalMatches === 0) {
    return {
      totalMatches: 0,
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

  const wins = matches.filter((m) => m.result === 'WIN').length
  const losses = matches.filter((m) => m.result === 'LOSS').length
  const ties = matches.filter((m) => m.result === 'TIE').length
  const winRate = (wins / totalMatches) * 100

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
  for (const key of kpiKeys) {
    averages[key] = mean(matches.map((m) => Number(m[key] ?? 0)))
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

  // Consistency score from match-to-match ADR + KAST stability
  const adrStd = stdDev(matches.map((m) => Number(m.adr || 0)))
  const kastStd = stdDev(matches.map((m) => Number(m.kast_pct || 0)))
  const consistencyScore =
    totalMatches < 2
      ? 60
      : Math.max(15, Math.min(98, Math.round(100 - adrStd * 1.6 - kastStd * 1.2)))

  const pillars = [
    {
      key: 'firepower',
      label: 'Firepower',
      score: Math.round((pctMap.adr * 0.55 + pctMap.kd_ratio * 0.45)),
      detail: `${averages.adr.toFixed(1)} ADR · ${averages.kd_ratio.toFixed(2)} K/D`,
      color: 'magenta',
    },
    {
      key: 'aim',
      label: 'Aim & Duels',
      score: Math.round((pctMap.hs_pct * 0.45 + pctMap.opening_duel_win_pct * 0.55)),
      detail: `${averages.hs_pct.toFixed(1)}% HS · ${averages.opening_duel_win_pct.toFixed(0)}% Open`,
      color: 'coral',
    },
    {
      key: 'impact',
      label: 'Round Impact',
      score: Math.round(pctMap.kast_pct),
      detail: `${averages.kast_pct.toFixed(1)}% KAST across ${totalMatches}g`,
      color: 'green',
    },
    {
      key: 'trading',
      label: 'Trade Discipline',
      score: Math.round(pctMap.untraded_death_pct),
      detail: `${averages.untraded_death_pct.toFixed(1)}% untraded deaths`,
      color: 'gold',
    },
    {
      key: 'utility',
      label: 'Utility Impact',
      score: Math.round((pctMap.utility_damage_per_round * 0.6 + pctMap.flash_assists_per_match * 0.4)),
      detail: `${averages.utility_damage_per_round.toFixed(1)} util/rd · ${averages.flash_assists_per_match.toFixed(1)} fl`,
      color: 'blue',
    },
    {
      key: 'consistency',
      label: 'Consistency',
      score: consistencyScore,
      detail: totalMatches < 2 ? 'Upload 2+ demos to measure' : `±${adrStd.toFixed(1)} ADR spread`,
      color: 'paper',
    },
  ]

  const weightedSum = radarStats.reduce((s, r) => s + r.percentile * (r.win_correlation || 0.5), 0)
  const totalWeight = radarStats.reduce((s, r) => s + (r.win_correlation || 0.5), 0) || 1
  const coachRating = Math.round((weightedSum / totalWeight) * 10) / 10
  const grade = gradeFromScore(coachRating)

  // Map Pool Breakdown
  const mapGroups = {}
  for (const m of matches) {
    const k = m.map_name || 'unknown'
    if (!mapGroups[k]) mapGroups[k] = []
    mapGroups[k].push(m)
  }
  const mapBreakdown = Object.entries(mapGroups)
    .map(([mapName, list]) => {
      const mWins = list.filter((x) => x.result === 'WIN').length
      const mLosses = list.filter((x) => x.result === 'LOSS').length
      const mTies = list.filter((x) => x.result === 'TIE').length
      return {
        map_name: mapName,
        matches: list.length,
        wins: mWins,
        losses: mLosses,
        ties: mTies,
        winRate: (mWins / list.length) * 100,
        avgAdr: mean(list.map((x) => x.adr)),
        avgKast: mean(list.map((x) => x.kast_pct)),
        avgKd: mean(list.map((x) => x.kd_ratio)),
        avgHs: mean(list.map((x) => x.hs_pct)),
        avgPercentile: mean(list.map((x) => x.overall_percentile)),
        avgTeamScore: mean(list.map((x) => x.score_team)),
        avgEnemyScore: mean(list.map((x) => x.score_enemy)),
      }
    })
    .sort((a, b) => b.matches - a.matches || b.winRate - a.winRate)

  const strengths = [...radarStats]
    .filter((s) => s.percentile >= 60)
    .sort((a, b) => b.percentile - a.percentile)
    .slice(0, 3)

  const focusAreas = [...radarStats]
    .filter((s) => s.percentile <= 45)
    .sort((a, b) => (100 - b.percentile) * b.win_correlation - (100 - a.percentile) * a.win_correlation)
    .slice(0, 3)

  return {
    totalMatches,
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
