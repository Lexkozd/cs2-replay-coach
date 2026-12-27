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

function isStaticPagesUrl(url) {
  try {
    const u = new URL(url)
    return u.hostname.endsWith('github.io')
  } catch {
    return false
  }
}

export function getCustomBackendUrl() {
  try {
    const val = (localStorage.getItem(BACKEND_URL_KEY) || '').trim().replace(/\/+$/, '')
    if (!val || isStaticPagesUrl(val)) return ''
    return val
  } catch {
    return ''
  }
}

export function setCustomBackendUrl(url) {
  try {
    const cleaned = String(url || '').trim().replace(/\/+$/, '')
    if (cleaned && !isStaticPagesUrl(cleaned)) localStorage.setItem(BACKEND_URL_KEY, cleaned)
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

  let teams = Array.isArray(m.teams) ? m.teams : []
  if (!teams.length && Array.isArray(m.stats) && m.stats.length) {
    const buckets = new Map()
    const totalRounds =
      scoreTeam !== null && scoreEnemy !== null ? Number(scoreTeam) + Number(scoreEnemy) : 0
    for (const s of m.stats) {
      if (!s || typeof s !== 'object') continue
      const tnum = s.initial_team_number ?? 0
      const k = Number(s.total_kills ?? s.kills ?? 0)
      const d = Number(s.total_deaths ?? s.deaths ?? 0)
      const a = Number(s.total_assists ?? s.assists ?? 0)
      const hs = Number(s.total_hs_kills ?? s.headshots ?? 0)
      const dmg = Number(s.total_damage ?? 0)
      const rds = Number(s.rounds_count ?? 0) || totalRounds
      const adr = Number(s.dpr ?? 0) || (rds > 0 ? dmg / rds : 0)
      const hsPct = Number(s.hs_pct ?? 0) || (k > 0 ? (hs / k) * 100 : 0)
      const lrRaw = s.leetify_rating
      const lrVal =
        typeof lrRaw === 'number'
          ? Math.round((Math.abs(lrRaw) <= 1 ? lrRaw * 100 : lrRaw) * 100) / 100
          : null
      if (!buckets.has(tnum)) buckets.set(tnum, [])
      buckets.get(tnum).push({
        name: s.name || s.steam64_id || 'Player',
        steam_id: String(s.steam64_id || s.steamId || ''),
        is_focus: String(s.steam64_id || s.steamId || '') === String(steamId || ''),
        rating: lrVal,
        adr: Math.round(adr * 10) / 10,
        kills: k,
        assists: a,
        deaths: d,
        diff: k - d,
        kd: Math.round((k / Math.max(1, d)) * 100) / 100,
        hs,
        hs_pct: Math.round(hsPct * 10) / 10,
        mvps: Number(s.mvps ?? 0),
        multi_3k: Number(s.multi3k ?? 0),
        multi_4k: Number(s.multi4k ?? 0),
        multi_5k: Number(s.multi5k ?? 0),
        util_dmg: Math.round(Number(s.he_foes_damage_avg ?? 0)),
      })
    }
    const tsLookup = new Map()
    if (Array.isArray(m.team_scores)) {
      for (const ts of m.team_scores) {
        if (ts) tsLookup.set(ts.team_number, ts.score)
      }
    }
    teams = Array.from(buckets.entries()).map(([tnum, plist], idx) => {
      plist.sort((p1, p2) => (p2.rating ?? -999) - (p1.rating ?? -999) || p2.kills - p1.kills)
      return {
        team_number: tnum,
        name: plist[0]?.name ? `Team ${plist[0].name}` : `Team ${idx + 1}`,
        score: tsLookup.has(tnum) ? tsLookup.get(tnum) : idx === 0 ? scoreTeam : scoreEnemy,
        players: plist,
      }
    })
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
    teams,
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
    const mode = await detectMode()
    const base = mode === 'server' ? '' : getCustomBackendUrl()
    if (mode === 'server' || base) {
      try {
        return await requestJson(`${base}/api/external/leetify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ steam_id, api_key }),
        })
      } catch (err) {
        // If backend/companion returned 404/405 or network error, fall through to direct browser Leetify API (CORS-enabled)
        const msg = String(err?.message || '')
        if (!msg.includes('(404)') && !msg.includes('(405)') && !msg.toLowerCase().includes('fetch')) {
          throw err
        }
      }
    }
    // Direct browser request to Leetify Public API (Access-Control-Allow-Origin: *)
    if (!steam_id?.trim()) throw new Error('SteamID64 is required to fetch Leetify stats.')
    if (!api_key?.trim()) throw new Error('A Leetify Public API key is required (leetify.com/app/developer).')
    try {
      const headers = {
        _leetify_key: api_key.trim(),
        Authorization: `Bearer ${api_key.trim()}`,
        Accept: 'application/json',
      }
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
        'Leetify blocked the direct browser request (CORS). Run Start-CS2ReplayCoach.bat locally or configure the Companion Backend URL in Profile Setup.',
      )
    }
  },

  fetchSteamLifetimeStats: async ({ steam_id, api_key }) => {
    const mode = await detectMode()
    const base = mode === 'server' ? '' : getCustomBackendUrl()
    if (mode === 'browser' && !base) {
      throw new Error(
        'Steam Web API blocks direct browser requests (CORS). Run Start-CS2ReplayCoach.bat locally or set your Companion Backend URL in Profile Setup.',
      )
    }
    return requestJson(`${base}/api/external/steam-stats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ steam_id, api_key }),
    })
  },

  // Online Multi-Source Stat Engine Crawler (Steam HTML + FACEIT + Leetify + Valve API)
  crawlPlayerOnline: async ({ query, steam_api_key = '', leetify_api_key = '' }) => {
    const cleaned = String(query || '').trim()
    if (!cleaned) {
      throw new Error('Enter a SteamID64, Steam profile URL, or FACEIT nickname to crawl.')
    }
    const mode = await detectMode()
    const base = mode === 'server' ? '' : getCustomBackendUrl()
    let backendOutdatedHint = ''

    if (mode === 'server' || base) {
      try {
        return await requestJson(`${base}/api/stat-engine/crawl`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: cleaned,
            steam_api_key,
            leetify_api_key,
          }),
        })
      } catch (err) {
        const msg = String(err?.message || '')
        // Gracefully fall back instead of throwing "Request failed (405)" if local server is an older build or unreachable
        if (msg.includes('(404)') || msg.includes('(405)')) {
          backendOutdatedHint =
            'Your local server needs a quick restart (close & re-run Start-CS2ReplayCoach.bat) to activate the new Steam & FACEIT web crawlers.'
        } else if (msg.toLowerCase().includes('fetch') || msg.toLowerCase().includes('network')) {
          backendOutdatedHint =
            'Could not reach local crawler — run Start-CS2ReplayCoach.bat to enable Steam & FACEIT web crawling.'
        } else {
          throw err
        }
      }
    }

    // In-browser fallback crawler: runs CORS-friendly Leetify crawl directly & reports clear status for HTML crawlers
    const sidMatch = cleaned.match(/\b(7656\d{13})\b/)
    const resolvedSteamId = sidMatch ? sidMatch[1] : ''
    const companionMsg =
      backendOutdatedHint ||
      'Requires local crawler (Start-CS2ReplayCoach.bat) — browsers block cross-origin HTML/FACEIT crawling.'
    const sources = [
      {
        id: 'steam_web',
        name: 'Steam Community Crawler',
        status: 'needs_companion',
        latency_ms: 0,
        detail: companionMsg,
        url: resolvedSteamId ? `https://steamcommunity.com/profiles/${resolvedSteamId}/` : '',
      },
      {
        id: 'faceit_public',
        name: 'FACEIT CS2 Crawler',
        status: 'needs_companion',
        latency_ms: 0,
        detail: companionMsg,
        url: '',
      },
    ]

    let leetifyData = null
    if (resolvedSteamId && leetify_api_key?.trim()) {
      const t0 = performance.now()
      try {
        leetifyData = await api.fetchLeetifyStats({
          steam_id: resolvedSteamId,
          api_key: leetify_api_key,
        })
        const ranks = leetifyData?.profile?.ranks || {}
        sources.push({
          id: 'leetify_api',
          name: 'Leetify Public API',
          status: 'ok',
          latency_ms: Math.round(performance.now() - t0),
          detail: `Premier ${ranks.premier || '—'} · ${(leetifyData.recent_matches || []).length} recent matches`,
          url: `https://leetify.com/app/profile/${resolvedSteamId}`,
        })
      } catch (err) {
        sources.push({
          id: 'leetify_api',
          name: 'Leetify Public API',
          status: 'error',
          latency_ms: Math.round(performance.now() - t0),
          detail: err.message || 'Leetify request failed.',
          url: `https://leetify.com/app/profile/${resolvedSteamId}`,
        })
      }
    } else {
      sources.push({
        id: 'leetify_api',
        name: 'Leetify Public API',
        status: 'skipped',
        latency_ms: 0,
        detail: 'Add your free Leetify API key in Profile Setup to crawl Leetify directly in-browser.',
        url: resolvedSteamId ? `https://leetify.com/app/profile/${resolvedSteamId}` : 'https://leetify.com/',
      })
    }

    sources.push({
      id: 'valve_cs2_api',
      name: 'Valve CS2 Lifetime API',
      status: steam_api_key?.trim() ? 'needs_companion' : 'skipped',
      latency_ms: 0,
      detail: steam_api_key?.trim()
        ? companionMsg
        : 'Add a Steam Web API key in Profile Setup.',
      url: '',
    })

    const lp = leetifyData?.profile || {}
    const lr = lp.rating || {}
    const lRanks = lp.ranks || {}
    const aggregatedKpis = {}
    if (typeof lp.winrate === 'number') {
      aggregatedKpis.win_rate = Math.round((lp.winrate <= 1 ? lp.winrate * 100 : lp.winrate) * 10) / 10
    }
    if (typeof lr.positioning === 'number') {
      aggregatedKpis.kast_pct = Math.round(Math.max(55, Math.min(86, 62 + lr.positioning * 0.22)) * 10) / 10
      aggregatedKpis.untraded_death_pct = Math.round(Math.max(38, Math.min(78, 74 - lr.positioning * 0.28)) * 10) / 10
    }
    if (typeof lr.aim === 'number') {
      aggregatedKpis.adr = Math.round(Math.max(55, Math.min(115, 58 + lr.aim * 0.48)) * 10) / 10
      aggregatedKpis.hs_pct = Math.round(Math.max(28, Math.min(68, 30 + lr.aim * 0.34)) * 10) / 10
    }
    if (typeof lr.utility === 'number') {
      aggregatedKpis.utility_damage_per_round = Math.round(Math.max(2, Math.min(16, 2.5 + lr.utility * 0.11)) * 10) / 10
    }

    return {
      query: cleaned,
      resolved_steam_id: resolvedSteamId,
      display_name: lp.name || cleaned,
      avatar_url: '',
      country: '',
      crawled_at: new Date().toISOString(),
      sources,
      identity: {
        steam_level: null,
        cs2_hours: null,
        vac_banned: false,
        game_banned: false,
        faceit_level: lRanks.faceit ?? null,
        faceit_elo: null,
        faceit_nickname: '',
        faceit_region: '',
        premier_rating: lRanks.premier ?? null,
        recent_form: [],
        current_streak: 0,
        longest_streak: 0,
      },
      aggregated_kpis: aggregatedKpis,
      online_maps: [],
      steam: null,
      faceit: null,
      leetify: leetifyData,
      valve_stats: null,
      browser_limited: true,
    }
  },

  // Multi-Demo Online Crawler + Live Match Monitor & Notifications
  crawlAndScanDemos: async ({ profile_id, max_demos = 5, extra_urls = [], rank_tier = '' }) => {
    const mode = await detectMode()
    const base = mode === 'server' ? '' : getCustomBackendUrl()
    if (mode === 'browser' && !base) {
      throw new Error(
        'Batch downloading & parsing multiple online .dem.bz2 demos requires your local crawler (run Start-CS2ReplayCoach.bat and click Connect Local Crawler).',
      )
    }
    return requestJson(`${base}/api/stat-engine/crawl-demos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile_id, max_demos, extra_urls, rank_tier }),
    })
  },
  getMonitorStatus: async () => {
    const mode = await detectMode()
    const base = mode === 'server' ? '' : getCustomBackendUrl()
    if (mode === 'browser' && !base) {
      return {
        enabled: false,
        browser_only: true,
        discord_webhook_configured: false,
        last_check_at: null,
        last_check_summary: '',
        notifications: [],
      }
    }
    try {
      return await requestJson(`${base}/api/monitor/status`)
    } catch {
      return {
        enabled: false,
        browser_only: true,
        discord_webhook_configured: false,
        last_check_at: null,
        last_check_summary: '',
        notifications: [],
      }
    }
  },
  configureMonitor: async (payload) => {
    const mode = await detectMode()
    const base = mode === 'server' ? '' : getCustomBackendUrl()
    if (mode === 'browser' && !base) {
      throw new Error('Server-side background monitoring & Discord webhooks require Start-CS2ReplayCoach.bat locally.')
    }
    return requestJson(`${base}/api/monitor/configure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  checkMonitorNow: async (profileId) => {
    const mode = await detectMode()
    const base = mode === 'server' ? '' : getCustomBackendUrl()
    if (mode === 'browser' && !base) {
      throw new Error('Live backend scan requires Start-CS2ReplayCoach.bat locally.')
    }
    return requestJson(`${base}/api/monitor/check-now`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile_id: profileId ?? null }),
    })
  },
  testDiscordWebhook: async ({ discord_webhook_url, app_base_url }) => {
    const mode = await detectMode()
    const base = mode === 'server' ? '' : getCustomBackendUrl()
    if (mode === 'browser' && !base) {
      throw new Error('Sending Discord webhooks requires Start-CS2ReplayCoach.bat locally.')
    }
    return requestJson(`${base}/api/monitor/test-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ discord_webhook_url, app_base_url }),
    })
  },

  // FACEIT Official Data API v4 (CORS-enabled directly from GitHub Pages!)
  fetchFaceitMatches: async ({ steam_id = '', nickname = '', api_key = '' }) => {
    const key = String(api_key || '').trim()
    if (!key) {
      throw new Error('Enter a free FACEIT Data API key (developers.faceit.com) to load your FACEIT match history & demo links.')
    }
    const headers = { Authorization: `Bearer ${key}`, Accept: 'application/json' }

    // 1. Resolve FACEIT player by SteamID64 or nickname
    let playerUrl = ''
    if (steam_id?.trim()) {
      playerUrl = `https://open.faceit.com/data/v4/players?game=cs2&game_player_id=${encodeURIComponent(steam_id.trim())}`
    } else if (nickname?.trim()) {
      playerUrl = `https://open.faceit.com/data/v4/players?nickname=${encodeURIComponent(nickname.trim())}`
    } else {
      throw new Error('Provide your SteamID64 or FACEIT nickname to fetch FACEIT matches.')
    }

    const pRes = await fetch(playerUrl, { headers })
    if (pRes.status === 401 || pRes.status === 403) {
      throw new Error('FACEIT API key rejected (401/403). Create a free Client/Server API key at developers.faceit.com.')
    }
    if (pRes.status === 404) {
      throw new Error('No FACEIT CS2 player found for this SteamID64 / nickname.')
    }
    if (!pRes.ok) throw new Error(`FACEIT API returned HTTP ${pRes.status}.`)
    const player = await pRes.json()
    const playerId = player.player_id

    // 2. Fetch recent CS2 match history
    const hRes = await fetch(
      `https://open.faceit.com/data/v4/players/${encodeURIComponent(playerId)}/history?game=cs2&limit=20`,
      { headers },
    )
    if (!hRes.ok) throw new Error(`FACEIT match history returned HTTP ${hRes.status}.`)
    const hData = await hRes.json()
    const items = Array.isArray(hData?.items) ? hData.items : []

    const matches = items.map((m) => {
      const f1 = m.teams?.faction1
      const f2 = m.teams?.faction2
      const inF1 = (f1?.players || []).some((p) => p.player_id === playerId)
      const winnerFaction = m.results?.winner
      const s1 = m.results?.score?.faction1
      const s2 = m.results?.score?.faction2
      const myScore = inF1 ? s1 : s2
      const enemyScore = inF1 ? s2 : s1
      const outcome =
        winnerFaction && ((inF1 && winnerFaction === 'faction1') || (!inF1 && winnerFaction === 'faction2'))
          ? 'WIN'
          : winnerFaction
          ? 'LOSS'
          : ''
      const durationMins =
        m.started_at && m.finished_at
          ? Math.max(1, Math.round((m.finished_at - m.started_at) / 60))
          : null

      return {
        id: m.match_id,
        source: 'faceit',
        map_name: m.voting?.map?.pick?.[0] || m.competition_name || 'CS2 Match',
        competition_name: m.competition_name || 'FACEIT 5v5',
        finished_at: m.finished_at ? new Date(m.finished_at * 1000).toISOString() : null,
        duration_mins: durationMins,
        score_team: myScore ?? null,
        score_enemy: enemyScore ?? null,
        score_display: myScore !== undefined && enemyScore !== undefined ? `${myScore} - ${enemyScore}` : '',
        outcome,
        match_url: (m.faceit_url || '').replace('{lang}', 'en'),
        demo_url: '',
        teams: [
          {
            name: f1?.nickname || 'Faction 1',
            score: s1 ?? '—',
            players: (f1?.players || []).map((p) => ({
              name: p.nickname,
              steam_id: p.game_player_id || '',
              avatar: p.avatar || '',
              is_focus: p.player_id === playerId,
            })),
          },
          {
            name: f2?.nickname || 'Faction 2',
            score: s2 ?? '—',
            players: (f2?.players || []).map((p) => ({
              name: p.nickname,
              steam_id: p.game_player_id || '',
              avatar: p.avatar || '',
              is_focus: p.player_id === playerId,
            })),
          },
        ],
      }
    })

    return {
      player: {
        player_id: playerId,
        nickname: player.nickname,
        avatar: player.avatar,
        elo: player.games?.cs2?.faceit_elo,
        level: player.games?.cs2?.skill_level,
      },
      matches,
    }
  },

  fetchFaceitMatchDetail: async ({ match_id, api_key, focus_player_id = '' }) => {
    const key = String(api_key || '').trim()
    if (!key || !match_id) return null
    const headers = { Authorization: `Bearer ${key}`, Accept: 'application/json' }

    const [detailRes, statsRes] = await Promise.all([
      fetch(`https://open.faceit.com/data/v4/matches/${encodeURIComponent(match_id)}`, { headers }),
      fetch(`https://open.faceit.com/data/v4/matches/${encodeURIComponent(match_id)}/stats`, { headers }),
    ])

    const detail = detailRes.ok ? await detailRes.json() : {}
    const statsJson = statsRes.ok ? await statsRes.json() : {}
    const round0 = statsJson?.rounds?.[0] || {}
    const mapName = round0?.round_stats?.Map || detail?.voting?.map?.pick?.[0] || ''
    const demoUrl = Array.isArray(detail?.demo_url) ? detail.demo_url[0] || '' : detail?.demo_url || ''

    const teams = (round0?.teams || []).map((t) => {
      const players = (t.players || []).map((p) => {
        const ps = p.player_stats || {}
        const k = Number(ps.Kills || 0)
        const d = Number(ps.Deaths || 0)
        const a = Number(ps.Assists || 0)
        return {
          name: p.nickname,
          steam_id: p.player_id || '',
          is_focus: p.player_id === focus_player_id,
          rating: ps['K/R Ratio'] ? Number(ps['K/R Ratio']) : null,
          adr: Number(ps.ADR || 0),
          kills: k,
          assists: a,
          deaths: d,
          diff: k - d,
          kd: Number(ps['K/D Ratio'] || (k / Math.max(1, d)).toFixed(2)),
          hs: Number(ps.Headshots || 0),
          hs_pct: Number(ps['Headshots %'] || 0),
          mvps: Number(ps.MVPs || 0),
          multi_3k: Number(ps['Triple Kills'] || 0),
          multi_4k: Number(ps['Quadro Kills'] || 0),
          multi_5k: Number(ps['Penta Kills'] || 0),
          util_dmg: Number(ps['Utility Damage'] || 0),
        }
      })
      players.sort((x, y) => y.kills - x.kills)
      return {
        name: t.team_stats?.Team || t.team_id || 'Team',
        score: t.team_stats?.['Final Score'] ?? '—',
        players,
      }
    })

    return {
      map_name: mapName,
      demo_url: demoUrl,
      teams,
    }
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
