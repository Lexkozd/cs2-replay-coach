const STEAM_GCPD_KEY = 'cs2_replay_coach_steam_gcpd_v1'
const VALVE_REPLAY_URL_RE = /https?:\/\/replay\d+\.valve\.net\/730\/[^\s"'<>]+\.dem(?:\.bz2)?/gi

const MAP_NAME_NORMALIZE = {
  mirage: 'de_mirage',
  'dust ii': 'de_dust2',
  dust2: 'de_dust2',
  anubis: 'de_anubis',
  inferno: 'de_inferno',
  ancient: 'de_ancient',
  nuke: 'de_nuke',
  overpass: 'de_overpass',
  vertigo: 'de_vertigo',
  train: 'de_train',
  office: 'cs_office',
  italy: 'cs_italy',
}

function normalizeMap(raw) {
  const cleaned = String(raw || '')
    .replace(/^Premier\s+/i, '')
    .replace(/^Competitive\s+/i, '')
    .replace(/^Wingman\s+/i, '')
    .trim()
    .toLowerCase()
  if (cleaned.startsWith('de_') || cleaned.startsWith('cs_')) return cleaned
  for (const [k, v] of Object.entries(MAP_NAME_NORMALIZE)) {
    if (cleaned.includes(k)) return v
  }
  return cleaned ? `de_${cleaned.replace(/\s+/g, '_')}` : 'de_mirage'
}

function parseIntSafe(v) {
  const n = parseInt(String(v || '').replace(/[^\d-]/g, ''), 10)
  return Number.isFinite(n) ? n : 0
}

/**
 * Parses Valve's official Steam Personal Game Data HTML page
 * (https://steamcommunity.com/my/gcpd/730?tab=matchhistorypremier or matchhistorycompetitivepermap)
 * OR a plain list of http://replayXXX.valve.net/730/...dem.bz2 Steam server URLs.
 */
export function parseSteamGcpdInput(rawInput, focusPlayerName = '', focusSteamId = '') {
  const text = String(rawInput || '').trim()
  if (!text) return []

  const results = []
  const seenUrls = new Set()

  // 1. Try structured HTML parsing (Steam GCPD match tables)
  if (typeof DOMParser !== 'undefined' && text.includes('<')) {
    try {
      const doc = new DOMParser().parseFromString(text, 'text/html')
      // Each match in Steam GCPD has a left summary table (csgo_scoreboard_inner_left) and right scoreboard table (csgo_scoreboard_inner_right)
      const leftTables = Array.from(doc.querySelectorAll('table.csgo_scoreboard_inner_left'))
      const rightTables = Array.from(doc.querySelectorAll('table.csgo_scoreboard_inner_right'))

      for (let i = 0; i < leftTables.length; i += 1) {
        const left = leftTables[i]
        const right = rightTables[i]
        const leftRows = Array.from(left.querySelectorAll('tr')).map((tr) => tr.textContent.trim())
        const linkEl = left.querySelector('a[href*="valve.net/730/"]')
        const demoUrl = linkEl?.getAttribute('href')?.trim() || ''

        const rawMapLine = leftRows[0] || 'CS2 Match'
        const mapName = normalizeMap(rawMapLine)
        const dateLine = leftRows.find((r) => /\d{4}-\d{2}-\d{2}/.test(r)) || leftRows[1] || ''
        const durationLine = leftRows.find((r) => /Match Duration/i.test(r)) || ''
        const durMatch = durationLine.match(/(\d+):(\d+)/)
        const durationMins = durMatch ? Number(durMatch[1]) : null

        // Parse 10-player scoreboard + score row from right table
        let scoreA = null
        let scoreB = null
        const teamAPlayers = []
        const teamBPlayers = []
        let inTeamB = false

        if (right) {
          const rows = Array.from(right.querySelectorAll('tr'))
          for (const tr of rows) {
            const scoreCell = tr.querySelector('.csgo_scoreboard_score')
            if (scoreCell) {
              const sm = scoreCell.textContent.trim().match(/(\d+)\s*:\s*(\d+)/)
              if (sm) {
                scoreA = Number(sm[1])
                scoreB = Number(sm[2])
              }
              inTeamB = true
              continue
            }

            const cells = Array.from(tr.querySelectorAll('td'))
            if (cells.length < 7) continue
            const nameAnchor = tr.querySelector('a.linkTitle') || cells[0].querySelector('a')
            const name = (nameAnchor?.textContent || cells[0].textContent || '').trim()
            if (!name || name === 'Player Name') continue
            const href = nameAnchor?.getAttribute('href') || ''
            const sidMatch = href.match(/7656\d{13}/)
            const sid = sidMatch ? sidMatch[0] : ''
            const kills = parseIntSafe(cells[2]?.textContent)
            const assists = parseIntSafe(cells[3]?.textContent)
            const deaths = parseIntSafe(cells[4]?.textContent)
            const mvpText = cells[5]?.textContent || ''
            const mvps = mvpText.includes('★')
              ? parseIntSafe(mvpText) || 1
              : parseIntSafe(mvpText)
            const hsPct = parseIntSafe(cells[6]?.textContent)

            const isFocus =
              (focusSteamId && sid && sid === String(focusSteamId)) ||
              (focusPlayerName && name.toLowerCase() === focusPlayerName.trim().toLowerCase())

            const playerObj = {
              name,
              steam_id: sid,
              is_focus: Boolean(isFocus),
              rating: null,
              adr: null,
              kills,
              assists,
              deaths,
              diff: kills - deaths,
              kd: Math.round((kills / Math.max(1, deaths)) * 100) / 100,
              hs: null,
              hs_pct: hsPct,
              mvps,
              multi_3k: null,
              multi_4k: null,
              multi_5k: null,
            }

            if (inTeamB) teamBPlayers.push(playerObj)
            else teamAPlayers.push(playerObj)
          }
        }

        const focusInA = teamAPlayers.some((p) => p.is_focus)
        const focusInB = teamBPlayers.some((p) => p.is_focus)
        let myScore = scoreA
        let enemyScore = scoreB
        if (focusInB && !focusInA) {
          myScore = scoreB
          enemyScore = scoreA
        }

        let outcome = ''
        if (myScore !== null && enemyScore !== null) {
          outcome = myScore > enemyScore ? 'WIN' : myScore < enemyScore ? 'LOSS' : 'TIE'
        }

        const teams = []
        if (teamAPlayers.length) {
          teams.push({
            name: `Team ${teamAPlayers[0].name}`,
            score: scoreA ?? '—',
            players: teamAPlayers,
          })
        }
        if (teamBPlayers.length) {
          teams.push({
            name: `Team ${teamBPlayers[0].name}`,
            score: scoreB ?? '—',
            players: teamBPlayers,
          })
        }

        if (demoUrl) seenUrls.add(demoUrl)
        const matchIdFromUrl = demoUrl.match(/\/(\d+)_(\d+)\.dem/i)?.[1] || `${Date.now()}-${i}`
        results.push({
          id: `gcpd-${matchIdFromUrl}`,
          source: 'steam_server',
          map_name: mapName,
          raw_title: rawMapLine,
          date: dateLine,
          duration_mins: durationMins,
          score_team: myScore,
          score_enemy: enemyScore,
          score_display:
            myScore !== null && enemyScore !== null ? `${myScore} - ${enemyScore}` : '—',
          outcome,
          demo_url: demoUrl,
          teams,
        })
      }
    } catch {
      // Fall back to regex URL scan below
    }
  }

  // 2. Also pick up any raw http://replayXXX.valve.net/730/...dem.bz2 URLs in the text
  const rawMatches = text.match(VALVE_REPLAY_URL_RE) || []
  for (const url of rawMatches) {
    const cleanedUrl = url.trim()
    if (seenUrls.has(cleanedUrl)) continue
    seenUrls.add(cleanedUrl)
    const idMatch = cleanedUrl.match(/\/(\d+)_(\d+)\.dem/i)
    const matchId = idMatch ? idMatch[1] : String(Date.now())
    results.push({
      id: `valve-url-${matchId}`,
      source: 'steam_server',
      map_name: 'Valve Match',
      raw_title: `Valve Match #${matchId.slice(-6)}`,
      date: '',
      duration_mins: null,
      score_team: null,
      score_enemy: null,
      score_display: `#${matchId.slice(-6)}`,
      outcome: '',
      demo_url: cleanedUrl,
      teams: [],
    })
  }

  return results
}

export function getStoredSteamServerMatches(profileId) {
  try {
    const raw = localStorage.getItem(STEAM_GCPD_KEY)
    const all = raw ? JSON.parse(raw) : {}
    const list = all[String(profileId)]
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveStoredSteamServerMatches(profileId, newItems = []) {
  try {
    const raw = localStorage.getItem(STEAM_GCPD_KEY)
    const all = raw ? JSON.parse(raw) : {}
    const existing = Array.isArray(all[String(profileId)]) ? all[String(profileId)] : []
    const byKey = new Map()
    for (const item of [...newItems, ...existing]) {
      const k = item.demo_url || item.id
      if (!byKey.has(k)) byKey.set(k, item)
    }
    const merged = Array.from(byKey.values()).slice(0, 50)
    all[String(profileId)] = merged
    localStorage.setItem(STEAM_GCPD_KEY, JSON.stringify(all))
    return merged
  } catch {
    return newItems
  }
}

export function removeStoredSteamServerMatch(profileId, itemId) {
  try {
    const raw = localStorage.getItem(STEAM_GCPD_KEY)
    const all = raw ? JSON.parse(raw) : {}
    const existing = Array.isArray(all[String(profileId)]) ? all[String(profileId)] : []
    const filtered = existing.filter((x) => x.id !== itemId)
    all[String(profileId)] = filtered
    localStorage.setItem(STEAM_GCPD_KEY, JSON.stringify(all))
    return filtered
  } catch {
    return []
  }
}
