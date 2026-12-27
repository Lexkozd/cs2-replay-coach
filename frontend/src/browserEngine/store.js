import { createInitialBenchmarks, RANK_TIERS, STAT_KEYS } from './benchmarks'
import { buildMatchInsights, getFocusPlayer } from './coaching'
import { parseDemInBrowser } from './demParser'
import { deleteReplay, deleteReplays, getReplay, saveReplay } from './replayDb'
import { decodeShareCode } from './shareCode'

const STORAGE_KEY = 'cs2_replay_coach_browser_v1'

function defaultState() {
  return {
    nextProfileId: 1,
    nextMatchId: 1,
    nextSteamMatchId: 1,
    profiles: [],
    matches: [],
    steamMatches: [],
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
      nextSteamMatchId: parsed.nextSteamMatchId || 1,
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      steamMatches: Array.isArray(parsed.steamMatches) ? parsed.steamMatches : [],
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
  return {
    steam_auth_code: '',
    last_share_code: '',
    steam_api_key: '',
    steam_session_cookie: '',
    leetify_api_key: '',
    faceit_api_key: '',
    csstats_snapshot: null,
    ...profile,
    match_count: matchCount,
  }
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
    has_replay: Boolean(match.has_replay),
    kills: focus?.kills || 0,
    deaths: focus?.deaths || 0,
    assists: focus?.assists || 0,
    kd_ratio: focus?.kd_ratio || 0,
    adr: focus?.adr || 0,
    kast_pct: focus?.kast_pct || 0,
    hs_pct: focus?.hs_pct || 0,
    opening_duel_win_pct: focus?.opening_duel_win_pct ?? 50,
    utility_damage_per_round: focus?.utility_damage_per_round || 0,
    flash_assists_per_match: focus?.flash_assists_per_match || 0,
    untraded_death_pct: focus?.untraded_death_pct ?? 50,
    custom_label: match.custom_label || '',
    color_tag: match.color_tag || '',
    tags: Array.isArray(match.tags) ? match.tags : [],
    notes: match.notes || '',
    is_favorite: Boolean(match.is_favorite),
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

const SHARE_CODE_EXTRACT_RE = /CSGO-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}/i

function extractShareCode(raw) {
  const text = String(raw || '').trim()
  const match = text.match(SHARE_CODE_EXTRACT_RE)
  return match ? match[0] : text
}

function ensureSteamMatchRecord(state, profileId, rawCode) {
  const cleaned = extractShareCode(rawCode)
  if (!cleaned) return null
  let decoded
  try {
    decoded = decodeShareCode(cleaned)
  } catch {
    return null
  }
  const existing = state.steamMatches.find(
    (sm) => sm.profile_id === Number(profileId) && sm.share_code === decoded.share_code,
  )
  if (existing) return existing
  const record = {
    id: state.nextSteamMatchId++,
    profile_id: Number(profileId),
    share_code: decoded.share_code,
    match_id_decoded: decoded.match_id,
    outcome_id_decoded: decoded.outcome_id,
    token_decoded: decoded.token,
    steam_launch_url: decoded.steam_launch_url,
    status: 'DISCOVERED',
    demo_url: '',
    linked_match_id: null,
    discovered_at: new Date().toISOString(),
  }
  state.steamMatches.push(record)
  return record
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

  async createProfile({
    display_name,
    steam_id = '',
    rank_tier = '10k-15k (Blue)',
    steam_auth_code = '',
    last_share_code = '',
    steam_api_key = '',
    steam_session_cookie = '',
    leetify_api_key = '',
    faceit_api_key = '',
  }) {
    const cleaned = String(display_name || '').trim()
    if (!cleaned) throw new Error('In-game CS2 display name is required.')
    if (!RANK_TIERS.includes(rank_tier)) throw new Error('Invalid rank tier.')
    const state = loadState()
    const now = new Date().toISOString()
    const cleanedShareCode = extractShareCode(last_share_code)
    const profile = {
      id: state.nextProfileId++,
      display_name: cleaned,
      steam_id: String(steam_id || '').trim(),
      rank_tier,
      steam_auth_code: String(steam_auth_code || '').trim(),
      last_share_code: cleanedShareCode,
      steam_api_key: String(steam_api_key || '').trim(),
      steam_session_cookie: String(steam_session_cookie || '').trim(),
      leetify_api_key: String(leetify_api_key || '').trim(),
      faceit_api_key: String(faceit_api_key || '').trim(),
      csstats_snapshot: null,
      created_at: now,
      updated_at: now,
    }
    state.profiles.push(profile)
    if (cleanedShareCode) {
      ensureSteamMatchRecord(state, profile.id, cleanedShareCode)
    }
    saveState(state)
    return serializeProfile(state, profile)
  },

  async updateProfile(profileId, updates) {
    const state = loadState()
    const profile = state.profiles.find((p) => p.id === Number(profileId))
    if (!profile) throw new Error('Profile not found.')
    if (updates.display_name !== undefined) {
      const cleaned = String(updates.display_name).trim()
      if (!cleaned) throw new Error('In-game CS2 display name cannot be empty.')
      profile.display_name = cleaned
    }
    if (updates.steam_id !== undefined) profile.steam_id = String(updates.steam_id).trim()
    if (updates.rank_tier !== undefined) {
      if (!RANK_TIERS.includes(updates.rank_tier)) throw new Error('Invalid rank tier.')
      profile.rank_tier = updates.rank_tier
    }
    if (updates.steam_auth_code !== undefined) profile.steam_auth_code = String(updates.steam_auth_code).trim()
    if (updates.last_share_code !== undefined) {
      const cleanedShareCode = extractShareCode(updates.last_share_code)
      profile.last_share_code = cleanedShareCode
      if (cleanedShareCode) {
        ensureSteamMatchRecord(state, profile.id, cleanedShareCode)
      }
    }
    if (updates.steam_api_key !== undefined) profile.steam_api_key = String(updates.steam_api_key).trim()
    if (updates.steam_session_cookie !== undefined) profile.steam_session_cookie = String(updates.steam_session_cookie).trim()
    if (updates.leetify_api_key !== undefined) profile.leetify_api_key = String(updates.leetify_api_key).trim()
    if (updates.faceit_api_key !== undefined) profile.faceit_api_key = String(updates.faceit_api_key).trim()
    if (updates.csstats_snapshot !== undefined) profile.csstats_snapshot = updates.csstats_snapshot
    profile.updated_at = new Date().toISOString()
    saveState(state)
    return serializeProfile(state, profile)
  },

  async deleteProfile(profileId) {
    const state = loadState()
    const id = Number(profileId)
    const removedMatchIds = state.matches.filter((m) => m.profile_id === id).map((m) => m.id)
    state.profiles = state.profiles.filter((p) => p.id !== id)
    state.matches = state.matches.filter((m) => m.profile_id !== id)
    state.steamMatches = state.steamMatches.filter((sm) => sm.profile_id !== id)
    saveState(state)
    await deleteReplays(removedMatchIds)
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

  async getMatchReplay(matchId) {
    const data = await getReplay(matchId)
    if (!data) {
      throw new Error('No 2D replay telemetry saved for this match. Re-upload the .dem file to generate it.')
    }
    return data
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
    const matchId = state.nextMatchId++
    const hasReplay = Boolean(parsed.replay_2d)
    if (hasReplay) {
      await saveReplay(matchId, parsed.replay_2d)
    }

    const match = {
      id: matchId,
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
      has_replay: hasReplay,
      focus_player_steamid: parsed.focus_player_steamid,
      custom_label: '',
      color_tag: '',
      tags: [],
      notes: '',
      is_favorite: false,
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

  async updateMatch(matchId, updates = {}) {
    const state = loadState()
    const match = state.matches.find((m) => m.id === Number(matchId))
    if (!match) throw new Error('Match not found.')
    if (updates.custom_label !== undefined) {
      match.custom_label = String(updates.custom_label || '').trim().slice(0, 80)
    }
    if (updates.color_tag !== undefined) {
      const c = String(updates.color_tag || '').trim().toLowerCase()
      if (['', 'magenta', 'green', 'coral', 'gold', 'blue'].includes(c)) {
        match.color_tag = c
      }
    }
    if (updates.tags !== undefined && Array.isArray(updates.tags)) {
      const seen = new Set()
      const cleaned = []
      for (const raw of updates.tags) {
        const val = String(raw || '').trim().slice(0, 28)
        if (val && !seen.has(val.toLowerCase())) {
          cleaned.push(val)
          seen.add(val.toLowerCase())
        }
      }
      match.tags = cleaned.slice(0, 12)
    }
    if (updates.notes !== undefined) {
      match.notes = String(updates.notes || '').trim().slice(0, 1000)
    }
    if (updates.is_favorite !== undefined) {
      match.is_favorite = Boolean(updates.is_favorite)
    }
    if (updates.rank_tier !== undefined) {
      if (!RANK_TIERS.includes(updates.rank_tier)) throw new Error('Invalid rank tier.')
      match.rank_tier = updates.rank_tier
    }
    saveState(state)
    return serializeMatchSummary(state, match)
  },

  async deleteMatch(matchId) {
    const state = loadState()
    const id = Number(matchId)
    state.matches = state.matches.filter((m) => m.id !== id)
    saveState(state)
    await deleteReplay(id)
    return { deleted: id }
  },

  // Steam Share Code tracking (local decoding in browser mode)
  async getSteamMatches(profileId) {
    const state = loadState()
    return state.steamMatches
      .filter((sm) => sm.profile_id === Number(profileId))
      .sort((a, b) => new Date(b.discovered_at) - new Date(a.discovered_at) || b.id - a.id)
  },

  async addSteamMatch({ profile_id, share_code, demo_url = '' }) {
    const decoded = decodeShareCode(share_code)
    const state = loadState()
    const profile = state.profiles.find((p) => p.id === Number(profile_id))
    if (!profile) throw new Error('Profile not found.')

    const existing = state.steamMatches.find(
      (sm) => sm.profile_id === profile.id && sm.share_code === decoded.share_code,
    )
    if (existing) {
      if (demo_url.trim()) existing.demo_url = demo_url.trim()
      saveState(state)
      return existing
    }

    const record = {
      id: state.nextSteamMatchId++,
      profile_id: profile.id,
      share_code: decoded.share_code,
      match_id_decoded: decoded.match_id,
      outcome_id_decoded: decoded.outcome_id,
      token_decoded: decoded.token,
      steam_launch_url: decoded.steam_launch_url,
      status: 'DISCOVERED',
      demo_url: demo_url.trim(),
      linked_match_id: null,
      discovered_at: new Date().toISOString(),
    }
    state.steamMatches.push(record)
    profile.last_share_code = decoded.share_code
    saveState(state)
    return record
  },

  async deleteSteamMatch(steamMatchId) {
    const state = loadState()
    const id = Number(steamMatchId)
    state.steamMatches = state.steamMatches.filter((sm) => sm.id !== id)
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
    throw new Error('Folder Auto-Watcher requires the local desktop launcher (Start-CS2ReplayCoach.bat).')
  },

  async scanWatcher() {
    throw new Error('Folder Auto-Watcher requires the local desktop launcher (Start-CS2ReplayCoach.bat).')
  },
}
