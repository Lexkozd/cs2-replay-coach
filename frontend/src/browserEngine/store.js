import { createInitialBenchmarks, RANK_TIERS, STAT_KEYS } from './benchmarks'
import { buildMatchInsights, getFocusPlayer } from './coaching'
import { parseDemInBrowser } from './demParser'

const STORAGE_KEY = 'cs2_replay_coach_browser_v1'

function defaultState() {
  return {
    nextProfileId: 1,
    nextMatchId: 1,
    profiles: [],
    matches: [],
    benchmarks: createInitialBenchmarks(),
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return defaultState()
    return {
      nextProfileId: parsed.nextProfileId || 1,
      nextMatchId: parsed.nextMatchId || 1,
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      benchmarks: parsed.benchmarks || createInitialBenchmarks(),
    }
  } catch {
    return defaultState()
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function serializeProfile(state, profile) {
  const matchCount = state.matches.filter((m) => m.profile_id === profile.id).length
  return { ...profile, match_count: matchCount }
}

function serializeMatchSummary(state, match) {
  const focus = getFocusPlayer(match)
  const benchMap = state.benchmarks[match.rank_tier] || createInitialBenchmarks()[match.rank_tier]
  const insights = buildMatchInsights(match, benchMap, match.rank_tier)
  return {
    id: match.id,
    profile_id: match.profile_id,
    filename: match.filename,
    map_name: match.map_name,
    played_at: match.played_at,
    rank_tier: match.rank_tier,
    score_team: match.score_team,
    score_enemy: match.score_enemy,
    result: match.result,
    total_rounds: match.total_rounds,
    source: match.source,
    focus_player_name: focus?.player_name || 'Unknown',
    focus_player_steamid: match.focus_player_steamid,
    player_count: match.players.length,
    kills: focus?.kills || 0,
    deaths: focus?.deaths || 0,
    assists: focus?.assists || 0,
    kd_ratio: focus?.kd_ratio || 0,
    adr: focus?.adr || 0,
    kast_pct: focus?.kast_pct || 0,
    overall_percentile: insights.overall_percentile ?? 50,
    grade: insights.grade ?? 'B',
  }
}

function updateCrowdsourcedBenchmarks(state, rankTier, players) {
  const peers = players.filter((p) => !p.is_focus_player)
  if (!peers.length) return 0
  const tierBench = state.benchmarks[rankTier]
  if (!tierBench) return 0

  const nNew = peers.length
  for (const statKey of STAT_KEYS) {
    const bench = tierBench[statKey]
    if (!bench) continue
    const values = peers.map((p) => Number(p[statKey] ?? 0))
    const nOld = bench.static_sample_count + bench.crowd_sample_count
    const oldMean = bench.mean
    const oldVar = bench.std_dev ** 2
    const batchMean = values.reduce((a, b) => a + b, 0) / nNew
    const batchVar = values.reduce((a, v) => a + (v - batchMean) ** 2, 0) / nNew
    const nTotal = nOld + nNew
    const combinedMean = (nOld * oldMean + nNew * batchMean) / nTotal
    const combinedVar =
      (nOld * (oldVar + (oldMean - combinedMean) ** 2) +
        nNew * (batchVar + (batchMean - combinedMean) ** 2)) /
      nTotal
    const combinedStd = Math.max(0.05, Math.sqrt(combinedVar))
    const z25 = 0.6745
    const sign = bench.higher_is_better ? 1 : -1

    bench.mean = Math.round(combinedMean * 100) / 100
    bench.std_dev = Math.round(combinedStd * 100) / 100
    bench.p50 = Math.round(combinedMean * 100) / 100
    bench.p25 = Math.round((combinedMean - sign * z25 * combinedStd) * 100) / 100
    bench.p75 = Math.round((combinedMean + sign * z25 * combinedStd) * 100) / 100
    bench.crowd_sample_count += nNew
  }
  return nNew
}

export const browserStore = {
  async getHealth() {
    return {
      status: 'ok',
      demoparser2_available: true,
      parser_engine: 'browser-wasm',
      rank_tiers: RANK_TIERS,
    }
  },

  async getProfiles() {
    const state = loadState()
    return state.profiles.map((p) => serializeProfile(state, p))
  },

  async createProfile({ display_name, steam_id = '', rank_tier = '10k-15k (Blue)' }) {
    const cleaned = String(display_name || '').trim()
    if (!cleaned) throw new Error('In-game CS2 display name is required.')
    if (!RANK_TIERS.includes(rank_tier)) throw new Error('Invalid rank tier.')
    const state = loadState()
    const now = new Date().toISOString()
    const profile = {
      id: state.nextProfileId++,
      display_name: cleaned,
      steam_id: String(steam_id || '').trim(),
      rank_tier,
      created_at: now,
      updated_at: now,
    }
    state.profiles.push(profile)
    saveState(state)
    return serializeProfile(state, profile)
  },

  async updateProfile(profileId, { display_name, steam_id, rank_tier }) {
    const state = loadState()
    const profile = state.profiles.find((p) => p.id === Number(profileId))
    if (!profile) throw new Error('Profile not found.')
    if (display_name !== undefined) {
      const cleaned = String(display_name).trim()
      if (!cleaned) throw new Error('In-game CS2 display name cannot be empty.')
      profile.display_name = cleaned
    }
    if (steam_id !== undefined) profile.steam_id = String(steam_id).trim()
    if (rank_tier !== undefined) {
      if (!RANK_TIERS.includes(rank_tier)) throw new Error('Invalid rank tier.')
      profile.rank_tier = rank_tier
    }
    profile.updated_at = new Date().toISOString()
    saveState(state)
    return serializeProfile(state, profile)
  },

  async deleteProfile(profileId) {
    const state = loadState()
    const id = Number(profileId)
    state.profiles = state.profiles.filter((p) => p.id !== id)
    state.matches = state.matches.filter((m) => m.profile_id !== id)
    saveState(state)
    return { deleted: id }
  },

  async getMatches(profileId) {
    const state = loadState()
    const list = profileId
      ? state.matches.filter((m) => m.profile_id === Number(profileId))
      : state.matches
    return [...list]
      .sort((a, b) => new Date(b.played_at) - new Date(a.played_at) || b.id - a.id)
      .map((m) => serializeMatchSummary(state, m))
  },

  async getMatch(matchId) {
    const state = loadState()
    const match = state.matches.find((m) => m.id === Number(matchId))
    if (!match) throw new Error('Match not found.')
    return {
      ...serializeMatchSummary(state, match),
      players: match.players,
    }
  },

  async getMatchInsights(matchId, rankTier) {
    const state = loadState()
    const match = state.matches.find((m) => m.id === Number(matchId))
    if (!match) throw new Error('Match not found.')
    const tier = rankTier || match.rank_tier
    if (!RANK_TIERS.includes(tier)) throw new Error('Invalid rank tier.')
    const benchMap = state.benchmarks[tier] || createInitialBenchmarks()[tier]
    return buildMatchInsights(match, benchMap, tier)
  },

  async getTrends(profileId, rankTier) {
    const state = loadState()
    const tier = rankTier || '10k-15k (Blue)'
    if (!RANK_TIERS.includes(tier)) throw new Error('Invalid rank tier.')
    const list = profileId
      ? state.matches.filter((m) => m.profile_id === Number(profileId))
      : state.matches
    const sorted = [...list].sort(
      (a, b) => new Date(a.played_at) - new Date(b.played_at) || a.id - b.id,
    )
    const benchMap = state.benchmarks[tier] || createInitialBenchmarks()[tier]
    const benchAvgs = {}
    const statMeta = {}
    for (const k of STAT_KEYS) {
      benchAvgs[k] = Math.round(benchMap[k].mean * 100) / 100
      statMeta[k] = {
        label: benchMap[k].label,
        unit: benchMap[k].unit,
        higher_is_better: benchMap[k].higher_is_better,
      }
    }

    const points = sorted
      .map((m) => {
        const focus = getFocusPlayer(m)
        if (!focus) return null
        const d = new Date(m.played_at)
        const shortDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        const mapShort = m.map_name.replace(/^de_/, '')
        const point = {
          match_id: m.id,
          label: `${mapShort.charAt(0).toUpperCase() + mapShort.slice(1)} (${shortDate})`,
          short_label: `${mapShort.slice(0, 3).toUpperCase()} ${shortDate}`,
          map_name: m.map_name,
          result: m.result,
          rank_tier: m.rank_tier,
          played_at: m.played_at,
        }
        for (const k of STAT_KEYS) point[k] = Number(focus[k] ?? 0)
        return point
      })
      .filter(Boolean)

    return { rank_tier: tier, benchmarks: benchAvgs, stat_meta: statMeta, points }
  },

  async getBenchmarks(rankTier) {
    const state = loadState()
    if (rankTier) return Object.values(state.benchmarks[rankTier] || {})
    return Object.values(state.benchmarks).flatMap((tierObj) => Object.values(tierObj))
  },

  async uploadDemo(file, profileId, rankTier, focusPlayer, onProgress) {
    const state = loadState()
    const profile = state.profiles.find((p) => p.id === Number(profileId))
    if (!profile) throw new Error('Player profile not found.')
    const targetTier = String(rankTier || '').trim() || profile.rank_tier
    if (!RANK_TIERS.includes(targetTier)) throw new Error('Invalid rank tier.')

    const parsed = await parseDemInBrowser(file, {
      focusPlayerQuery: String(focusPlayer || '').trim() || profile.steam_id || profile.display_name,
      secondaryQuery: profile.display_name,
      onProgress,
    })

    const now = new Date().toISOString()
    const match = {
      id: state.nextMatchId++,
      profile_id: profile.id,
      filename: file.name,
      map_name: parsed.map_name,
      played_at: now,
      rank_tier: targetTier,
      score_team: parsed.score_team,
      score_enemy: parsed.score_enemy,
      result: parsed.result,
      total_rounds: parsed.total_rounds,
      source: 'browser_wasm',
      focus_player_steamid: parsed.focus_player_steamid,
      players: parsed.players,
      created_at: now,
    }
    state.matches.push(match)
    const peersAdded = updateCrowdsourcedBenchmarks(state, targetTier, match.players)
    saveState(state)

    const benchMap = state.benchmarks[targetTier] || createInitialBenchmarks()[targetTier]
    const insights = buildMatchInsights(match, benchMap, targetTier)
    return {
      match: serializeMatchSummary(state, match),
      insights,
      crowd_peers_added: peersAdded,
    }
  },

  async deleteMatch(matchId) {
    const state = loadState()
    const id = Number(matchId)
    state.matches = state.matches.filter((m) => m.id !== id)
    saveState(state)
    return { deleted: id }
  },

  async getWatcherStatus() {
    return {
      watch_dir: '',
      default_rank_tier: '10k-15k (Blue)',
      enabled: false,
      last_scan_at: null,
      last_scan_added: 0,
      ingested_files: [],
      browser_only: true,
    }
  },

  async configureWatcher() {
    throw new Error('Folder Auto-Watcher requires the local desktop launcher (Start-CS2ReplayCoach.bat). Use Drag & Drop .dem here in browser mode.')
  },

  async scanWatcher() {
    throw new Error('Folder Auto-Watcher requires the local desktop launcher (Start-CS2ReplayCoach.bat). Use Drag & Drop .dem here in browser mode.')
  },
}
