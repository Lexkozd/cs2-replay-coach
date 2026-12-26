import { browserStore } from './browserEngine/store'

let resolvedMode = null // 'browser' | 'server'
let modePromise = null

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

  // Matches & Analytics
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
