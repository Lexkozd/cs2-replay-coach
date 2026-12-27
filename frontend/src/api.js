import { browserStore } from './browserEngine/store'

const BACKEND_URL_KEY = 'cs2_replay_coach_backend_url'
let resolvedMode = null // 'browser' | 'server'
let modePromise = null

const SHARE_CODE_EXTRACT_RE = /CSGO-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}/i
const SAVED_LINKS_KEY = 'cs2_replay_coach_saved_links_v1'

export function extractShareCode(raw) {
  const text = String(raw || '').trim()
  const match = text.match(SHARE_CODE_EXTRACT_RE)
  return match ? match[0] : text
}

export function hasShareCode(raw) {
  return SHARE_CODE_EXTRACT_RE.test(String(raw || ''))
}

export function isHttpDemoUrl(raw) {
  return /^https?:\/\/\S+/i.test(String(raw || '').trim())
}

export async function copyTextToClipboard(text) {
  const value = String(text || '')
  if (!value) return false
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fall back to textarea selection
  }
  try {
    const el = document.createElement('textarea')
    el.value = value
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    el.remove()
    return ok
  } catch {
    return false
  }
}

export function getSavedDownloadLinks(profileId) {
  try {
    const raw = localStorage.getItem(SAVED_LINKS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return profileId
      ? parsed.filter((item) => Number(item.profile_id) === Number(profileId))
      : parsed
  } catch {
    return []
  }
}

export function addSavedDownloadLink(profileId, url, label = '') {
  const cleaned = String(url || '').trim()
  if (!cleaned) return []
  const all = getSavedDownloadLinks(null)
  const existing = all.find(
    (item) => Number(item.profile_id) === Number(profileId) && item.url === cleaned,
  )
  if (!existing) {
    all.unshift({
      id: Date.now(),
      profile_id: Number(profileId),
      url: cleaned,
      label: String(label || '').trim(),
      added_at: new Date().toISOString(),
    })
    try {
      localStorage.setItem(SAVED_LINKS_KEY, JSON.stringify(all.slice(0, 50)))
    } catch {
      // ignore
    }
  }
  return getSavedDownloadLinks(profileId)
}

export function removeSavedDownloadLink(profileId, linkId) {
  const all = getSavedDownloadLinks(null).filter((item) => item.id !== linkId)
  try {
    localStorage.setItem(SAVED_LINKS_KEY, JSON.stringify(all))
  } catch {
    // ignore
  }
  return getSavedDownloadLinks(profileId)
}

export async function probeLocalCompanion(url = 'http://127.0.0.1:8000') {
  const base = String(url || '').trim().replace(/\/+$/, '')
  if (!base) return { ok: false, error: 'Enter a backend URL first.' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const res = await fetch(`${base}/api/health`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!res.ok) return { ok: false, error: `HTTP ${res.status} from ${base}` }
    const data = await res.json()
    if (data?.status === 'ok') {
      setCustomBackendUrl(base)
      return { ok: true, url: base, parserEngine: data.parser_engine || 'node-demoparser2' }
    }
    return { ok: false, error: 'Endpoint responded, but not a CS2 Replay Coach backend.' }
  } catch (err) {
    return {
      ok: false,
      error:
        err?.name === 'AbortError'
          ? `Timed out contacting ${base}. Make sure Start-CS2ReplayCoach.bat is running.`
          : `Could not reach ${base}. Make sure Start-CS2ReplayCoach.bat is running locally.`,
    }
  } finally {
    clearTimeout(timer)
  }
}

export function getCustomBackendUrl() {
  try {
    return (localStorage.getItem(BACKEND_URL_KEY) || '').trim().replace(/\/+$/, '')
  } catch {
    return ''
  }
}

export function setCustomBackendUrl(url) {
  try {
    const cleaned = String(url || '').trim().replace(/\/+$/, '')
    if (cleaned) localStorage.setItem(BACKEND_URL_KEY, cleaned)
    else localStorage.removeItem(BACKEND_URL_KEY)
  } catch {
    // ignore
  }
}

function shouldForceBrowserMode() {
  if (import.meta.env.VITE_STANDALONE_BROWSER === 'true') return true
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) return true
  return false
}

export function isBrowserMode() {
  return resolvedMode === 'browser' || shouldForceBrowserMode()
}

async function detectMode() {
  if (resolvedMode) return resolvedMode
  if (shouldForceBrowserMode()) {
    resolvedMode = 'browser'
    return resolvedMode
  }
  if (!modePromise) {
    modePromise = (async () => {
      try {
        const res = await fetch('/api/health', { headers: { Accept: 'application/json' } })
        const contentType = res.headers.get('content-type') || ''
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json()
          if (data?.status === 'ok') {
            resolvedMode = 'server'
            return resolvedMode
          }
        }
      } catch {
        // Fall back to browser-local WASM engine
      }
      resolvedMode = 'browser'
      return resolvedMode
    })()
  }
  return modePromise
}

function externalApiBase() {
  if (!isBrowserMode()) return ''
  return getCustomBackendUrl()
}

async function requestJson(url, options = {}) {
  const res = await fetch(url, options)
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) detail = data.detail
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail)
  }
  return res.json()
}

function normalizeLeetifyMatch(m, steamId) {
  if (!m || typeof m !== 'object') return m
  const matchId = String(m.id || m.gameId || m.match_id || '')
  const mapName = m.map_name || m.mapName || m.map || 'unknown'
  const dataSource = m.data_source || m.dataSource || 'matchmaking'
  const finishedAt = m.finished_at || m.finishedAt || m.date || null
  const replayUrl = m.replay_url || m.replayUrl || m.demo_url || ''
  const matchUrl = matchId ? `https://leetify.com/app/match-details/${matchId}` : ''

  let playerRow = null
  if (Array.isArray(m.stats)) {
    playerRow =
      m.stats.find((s) => s && String(s.steam64_id || s.steamId || '') === String(steamId || '')) ||
      null
  }

  let scoreTeam = m.score_team ?? null
  let scoreEnemy = m.score_enemy ?? null
  if (scoreTeam === null && Array.isArray(m.score) && m.score.length >= 2) {
    scoreTeam = m.score[0]
    scoreEnemy = m.score[1]
  } else if (scoreTeam === null && Array.isArray(m.team_scores) && m.team_scores.length >= 2) {
    const myTeamNum = playerRow?.initial_team_number
    if (myTeamNum !== undefined && myTeamNum !== null) {
      const mine = m.team_scores.find((t) => t.team_number === myTeamNum)
      const theirs = m.team_scores.find((t) => t.team_number !== myTeamNum)
      if (mine && theirs) {
        scoreTeam = mine.score
        scoreEnemy = theirs.score
      }
    }
    if (scoreTeam === null) {
      scoreTeam = m.team_scores[0]?.score ?? null
      scoreEnemy = m.team_scores[1]?.score ?? null
    }
  }

  const scoreDisplay =
    m.score_display ||
    (scoreTeam !== null && scoreEnemy !== null ? `${scoreTeam}-${scoreEnemy}` : '')

  const rawOutcome = String(m.outcome || m.result || '').toUpperCase()
  let outcome = ''
  if (rawOutcome === 'WIN' || rawOutcome === 'W') outcome = 'WIN'
  else if (rawOutcome === 'LOSS' || rawOutcome === 'L' || rawOutcome === 'LOSE') outcome = 'LOSS'
  else if (rawOutcome === 'TIE' || rawOutcome === 'DRAW' || rawOutcome === 'T') outcome = 'TIE'
  else if (scoreTeam !== null && scoreEnemy !== null) {
    outcome = scoreTeam > scoreEnemy ? 'WIN' : scoreTeam < scoreEnemy ? 'LOSS' : 'TIE'
  }

  let kdaDisplay = m.kda_display || ''
  let kills = m.kills
  let deaths = m.deaths
  let assists = m.assists
  if (!kdaDisplay && playerRow) {
    const k = playerRow.total_kills ?? playerRow.kills
    const d = playerRow.total_deaths ?? playerRow.deaths
    const a = playerRow.total_assists ?? playerRow.assists ?? 0
    if (k !== undefined && d !== undefined) {
      kills = Number(k)
      deaths = Number(d)
      assists = Number(a)
      kdaDisplay = `${kills}/${deaths}/${assists}`
    }
  }

  return {
    ...m,
    id: matchId,
    map_name: mapName,
    data_source: dataSource,
    finished_at: finishedAt,
    replay_url: replayUrl,
    match_url: matchUrl,
    score_team: scoreTeam,
    score_enemy: scoreEnemy,
    score_display: scoreDisplay,
    outcome,
    kills,
    deaths,
    assists,
    kda_display: kdaDisplay,
  }
}

export const api = {
  getHealth: async () => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getHealth()
    return requestJson('/api/health')
  },

  // Profiles
  getProfiles: async () => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getProfiles()
    return requestJson('/api/profiles')
  },
  createProfile: async (payload) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.createProfile(payload)
    return requestJson('/api/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  updateProfile: async (profileId, payload) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.updateProfile(profileId, payload)
    return requestJson(`/api/profiles/${profileId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  deleteProfile: async (profileId) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.deleteProfile(profileId)
    return requestJson(`/api/profiles/${profileId}`, { method: 'DELETE' })
  },

  // Matches, Replay & Analytics
  getMatches: async (profileId) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getMatches(profileId)
    const q = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : ''
    return requestJson(`/api/matches${q}`)
  },
  getMatch: async (matchId) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getMatch(matchId)
    return requestJson(`/api/matches/${matchId}`)
  },
  getMatchReplay: async (matchId) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getMatchReplay(matchId)
    return requestJson(`/api/matches/${matchId}/replay`)
  },
  getMatchInsights: async (matchId, rankTier) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getMatchInsights(matchId, rankTier)
    const q = rankTier ? `?rank_tier=${encodeURIComponent(rankTier)}` : ''
    return requestJson(`/api/matches/${matchId}/insights${q}`)
  },
  getTrends: async (profileId, rankTier) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getTrends(profileId, rankTier)
    const params = new URLSearchParams()
    if (profileId) params.set('profile_id', String(profileId))
    if (rankTier) params.set('rank_tier', rankTier)
    const qs = params.toString()
    return requestJson(`/api/trends${qs ? `?${qs}` : ''}`)
  },
  getBenchmarks: async (rankTier) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getBenchmarks(rankTier)
    const q = rankTier ? `?rank_tier=${encodeURIComponent(rankTier)}` : ''
    return requestJson(`/api/benchmarks${q}`)
  },

  // Demo Upload (.dem only)
  uploadDemo: async (file, profileId, rankTier, focusPlayer, onProgress) => {
    const mode = await detectMode()
    if (mode === 'browser') {
      return browserStore.uploadDemo(file, profileId, rankTier, focusPlayer, onProgress)
    }
    const formData = new FormData()
    formData.append('file', file)
    formData.append('profile_id', String(profileId))
    formData.append('rank_tier', rankTier || '')
    formData.append('focus_player', focusPlayer || '')
    return requestJson('/api/demos/upload', {
      method: 'POST',
      body: formData,
    })
  },
  updateMatch: async (matchId, payload) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.updateMatch(matchId, payload)
    return requestJson(`/api/matches/${matchId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  deleteMatch: async (matchId) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.deleteMatch(matchId)
    return requestJson(`/api/matches/${matchId}`, { method: 'DELETE' })
  },

  // Steam Match Auth Sync
  getSteamMatches: async (profileId) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getSteamMatches(profileId)
    return requestJson(`/api/steam/matches?profile_id=${encodeURIComponent(profileId)}`)
  },
  addSteamMatch: async (payload) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.addSteamMatch(payload)
    return requestJson('/api/steam/matches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  deleteSteamMatch: async (steamMatchId) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.deleteSteamMatch(steamMatchId)
    return requestJson(`/api/steam/matches/${steamMatchId}`, { method: 'DELETE' })
  },
  syncSteamMatches: async (payload) => {
    const base = externalApiBase()
    if (isBrowserMode() && !base) {
      throw new Error(
        'Direct Steam API sync requires your local desktop backend (Start-CS2ReplayCoach.bat) because Valve blocks browser CORS requests. Set your Companion Backend URL below or add CSGO-... share codes manually.',
      )
    }
    return requestJson(`${base}/api/steam/sync-matches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  downloadAndAnalyzeDemo: async (payload) => {
    const base = externalApiBase()
    if (isBrowserMode() && !base) {
      throw new Error(
        'Downloading remote .dem/.dem.bz2 URLs requires your local desktop backend (Start-CS2ReplayCoach.bat) to bypass CORS. Download the demo in CS2 Watch tab and drag & drop it here.',
      )
    }
    return requestJson(`${base}/api/steam/download-and-analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },

  // External Stats (Leetify & Steam Lifetime)
  fetchLeetifyStats: async ({ steam_id, api_key }) => {
    const base = externalApiBase()
    if (!isBrowserMode() || base) {
      return requestJson(`${base}/api/external/leetify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ steam_id, api_key }),
      })
    }
    // Attempt direct browser request to Leetify Public API first
    if (!steam_id?.trim()) throw new Error('SteamID64 is required to fetch Leetify stats.')
    if (!api_key?.trim()) throw new Error('A Leetify Public API key is required (leetify.com/app/developer).')
    try {
      const headers = { _leetify_key: api_key.trim(), Accept: 'application/json' }
      const profRes = await fetch(
        `https://api-public.cs-prod.leetify.com/v3/profile?steam64_id=${encodeURIComponent(steam_id.trim())}`,
        { headers },
      )
      if (!profRes.ok) {
        if (profRes.status === 401) throw new Error('Leetify API key rejected (401 Unauthorized).')
        if (profRes.status === 404) throw new Error('No public Leetify profile found for this SteamID64.')
        throw new Error(`Leetify API returned HTTP ${profRes.status}.`)
      }
      const profile = await profRes.json()
      let recentMatches = []
      try {
        const mRes = await fetch(
          `https://api-public.cs-prod.leetify.com/v3/profile/matches?steam64_id=${encodeURIComponent(steam_id.trim())}`,
          { headers },
        )
        if (mRes.ok) {
          const rawM = await mRes.json()
          if (Array.isArray(rawM)) recentMatches = rawM.slice(0, 15)
          else if (Array.isArray(rawM?.matches)) recentMatches = rawM.matches.slice(0, 15)
          else if (Array.isArray(rawM?.data)) recentMatches = rawM.data.slice(0, 15)
        }
      } catch {
        // Fallback to profile.recent_matches
      }
      const rawList = recentMatches.length ? recentMatches : (profile.recent_matches || []).slice(0, 15)
      return {
        steam64_id: steam_id.trim(),
        profile,
        recent_matches: rawList.map((rm) => normalizeLeetifyMatch(rm, steam_id.trim())),
      }
    } catch (err) {
      if (err.message?.includes('Leetify API') || err.message?.includes('No public')) throw err
      throw new Error(
        'Leetify blocked the direct browser request (CORS). Run Start-CS2ReplayCoach.bat locally or configure the Companion Backend URL in the Settings tab.',
      )
    }
  },

  fetchSteamLifetimeStats: async ({ steam_id, api_key }) => {
    const base = externalApiBase()
    if (isBrowserMode() && !base) {
      throw new Error(
        'Steam Web API blocks direct browser requests (CORS). Run Start-CS2ReplayCoach.bat locally or set your Companion Backend URL in the Settings tab.',
      )
    }
    return requestJson(`${base}/api/external/steam-stats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ steam_id, api_key }),
    })
  },

  // Folder Watcher
  getWatcherStatus: async () => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.getWatcherStatus()
    return requestJson('/api/watcher/status')
  },
  configureWatcher: async (payload) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.configureWatcher(payload)
    return requestJson('/api/watcher/configure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  scanWatcher: async (profileId) => {
    const mode = await detectMode()
    if (mode === 'browser') return browserStore.scanWatcher(profileId)
    return requestJson('/api/watcher/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile_id: profileId ?? null }),
    })
  },
}

export function formatMapName(raw) {
  if (!raw) return 'Unknown'
  return raw.replace(/^de_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function formatShortDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function ordinalSuffix(n) {
  const num = Math.round(Number(n))
  const mod100 = Math.abs(num) % 100
  if (mod100 >= 11 && mod100 <= 13) return 'th'
  switch (Math.abs(num) % 10) {
    case 1: return 'st'
    case 2: return 'nd'
    case 3: return 'rd'
    default: return 'th'
  }
}

export function formatOrdinal(n) {
  const num = Math.round(Number(n))
  return `${num}${ordinalSuffix(num)}`
}
