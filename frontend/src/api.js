import { browserStore } from './browserEngine/store'

const BACKEND_URL_KEY = 'cs2_replay_coach_backend_url'
let resolvedMode = null // 'browser' | 'server'
let modePromise = null

const SHARE_CODE_EXTRACT_RE = /CSGO-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}/i

export function extractShareCode(raw) {
  const text = String(raw || '').trim()
  const match = text.match(SHARE_CODE_EXTRACT_RE)
  return match ? match[0] : text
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
      return {
        steam64_id: steam_id.trim(),
        profile,
        recent_matches: (profile.recent_matches || []).slice(0, 12),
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
