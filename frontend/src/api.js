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
  getHealth: () => requestJson('/api/health'),

  // Profiles
  getProfiles: () => requestJson('/api/profiles'),
  createProfile: (payload) =>
    requestJson('/api/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateProfile: (profileId, payload) =>
    requestJson(`/api/profiles/${profileId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteProfile: (profileId) =>
    requestJson(`/api/profiles/${profileId}`, { method: 'DELETE' }),

  // Matches & Analytics
  getMatches: (profileId) => {
    const q = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : ''
    return requestJson(`/api/matches${q}`)
  },
  getMatch: (matchId) => requestJson(`/api/matches/${matchId}`),
  getMatchInsights: (matchId, rankTier) => {
    const q = rankTier ? `?rank_tier=${encodeURIComponent(rankTier)}` : ''
    return requestJson(`/api/matches/${matchId}/insights${q}`)
  },
  getTrends: (profileId, rankTier) => {
    const params = new URLSearchParams()
    if (profileId) params.set('profile_id', String(profileId))
    if (rankTier) params.set('rank_tier', rankTier)
    const qs = params.toString()
    return requestJson(`/api/trends${qs ? `?${qs}` : ''}`)
  },
  getBenchmarks: (rankTier) => {
    const q = rankTier ? `?rank_tier=${encodeURIComponent(rankTier)}` : ''
    return requestJson(`/api/benchmarks${q}`)
  },

  // Demo Upload (.dem only)
  uploadDemo: (file, profileId, rankTier, focusPlayer) => {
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
  deleteMatch: (matchId) =>
    requestJson(`/api/matches/${matchId}`, { method: 'DELETE' }),

  // Folder Watcher
  getWatcherStatus: () => requestJson('/api/watcher/status'),
  configureWatcher: (payload) =>
    requestJson('/api/watcher/configure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  scanWatcher: (profileId) =>
    requestJson('/api/watcher/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile_id: profileId ?? null }),
    }),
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
