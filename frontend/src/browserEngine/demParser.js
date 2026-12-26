import { DemoReader, EntityMode } from 'cs2parser/browser'

const UTILITY_WEAPONS = new Set(['hegrenade', 'inferno', 'molotov', 'incgrenade'])
const TRADE_WINDOW_TICKS = 320 // ~5s at 64 tick
const FLASH_ASSIST_WINDOW_TICKS = 256 // ~4s at 64 tick
const MIN_FLASH_DURATION = 1.5
const REPLAY_SAMPLE_INTERVAL = 16 // 4 Hz at 64 tick

function normalizeTeam(value) {
  if (value === 2 || value === '2') return 'T'
  if (value === 3 || value === '3') return 'CT'
  const text = String(value || '').trim().toUpperCase()
  if (text === 'CT' || text === 'COUNTERTERRORIST' || text === 'COUNTER-TERRORIST') return 'CT'
  if (text === 'T' || text === 'TERRORIST') return 'T'
  return null
}

function cleanSteamId(value) {
  if (value == null) return null
  const text = String(value).trim()
  if (!text || text === '0' || text === 'NaN' || text === 'null' || text === 'undefined') {
    return null
  }
  return text
}

function round1(v) {
  return Math.round(v * 10) / 10
}

function round2(v) {
  return Math.round(v * 100) / 100
}

function ensurePlayer(map, steamId, name, team) {
  if (!map.has(steamId)) {
    map.set(steamId, {
      steam_id: steamId,
      player_name: name && String(name).trim() ? String(name).trim() : `Player_${steamId.slice(-4)}`,
      team_votes: { CT: 0, T: 0 },
      final_team: null,
      kills: 0,
      deaths: 0,
      assists: 0,
      headshots: 0,
      total_damage: 0,
      utility_damage: 0,
      opening_kills: 0,
      opening_deaths: 0,
      enemies_flashed: 0,
      flash_assists: 0,
      untraded_deaths: 0,
      dead_rounds: new Set(),
      kill_rounds: new Set(),
      assist_rounds: new Set(),
      traded_rounds: new Set(),
    })
  }
  const entry = map.get(steamId)
  if (name && String(name).trim() && entry.player_name.startsWith('Player_')) {
    entry.player_name = String(name).trim()
  }
  if (team === 'CT' || team === 'T') {
    entry.team_votes[team] += 1
  }
  return entry
}

function extractActor(playerHelper, parserPlayers, rawUserId) {
  let steamId = cleanSteamId(playerHelper?.steamId)
  let name = playerHelper?.name || ''
  const team = normalizeTeam(playerHelper?.teamNumber)
  const pos = playerHelper?.position || null

  if (!steamId && typeof rawUserId === 'number' && rawUserId >= 0) {
    const slot = rawUserId & 0xff
    const info = slot !== 0xff ? parserPlayers?.[slot] : null
    steamId = cleanSteamId(info?.steamid)
    if (!name && info?.name) name = info.name
  }
  return {
    steamId,
    name,
    team,
    x: pos ? Math.round(pos.x) : 0,
    y: pos ? Math.round(pos.y) : 0,
    z: pos ? Math.round(pos.z) : 0,
  }
}

export async function parseDemInBrowser(
  file,
  { focusPlayerQuery = '', secondaryQuery = '', onProgress = null } = {},
) {
  if (!file || !file.name.toLowerCase().endsWith('.dem')) {
    throw new Error('Only CS2 .dem replay files are supported.')
  }

  let mapName = 'de_mirage'
  try {
    const header = await DemoReader.parseHeaderAsync(file)
    if (header?.map_name) mapName = String(header.map_name).trim()
  } catch {
    // Fallback below
  }

  if (!mapName || mapName === 'de_mirage') {
    try {
      const serverInfo = await DemoReader.parseServerInfoAsync(file)
      if (serverInfo?.map_name) mapName = String(serverInfo.map_name).trim()
    } catch {
      // keep header map name
    }
  }

  const parser = new DemoReader({ entities: EntityMode.GAMEPLAY })
  const deaths = []
  const hurts = []
  const blinds = []
  const roundEnds = []
  const roundsSeen = new Set()

  // 2D Replay collectors
  const rawFrames = []
  const rawRoundStarts = []
  const rawGrenades = []
  const rawBombEvents = []
  const sidIdxMap = new Map()
  const getSidTempIdx = (sid) => {
    if (!sidIdxMap.has(sid)) sidIdxMap.set(sid, sidIdxMap.size)
    return sidIdxMap.get(sid)
  }

  const getIsWarmup = () => Boolean(parser.gameRules?.isWarmup)
  const getRoundIndex = () => {
    const rp = parser.gameRules?.roundsPlayed
    return typeof rp === 'number' && rp >= 0 ? rp : 0
  }

  if (typeof onProgress === 'function' && file.size > 0) {
    let lastPct = -1
    parser.on('progress', (bytesParsed) => {
      const pct = Math.min(99, Math.max(0, Math.round((bytesParsed / file.size) * 100)))
      if (pct !== lastPct) {
        lastPct = pct
        onProgress(pct)
      }
    })
  }

  // Sample 4 Hz positions for 2D tactical replay
  let lastSampledTick = -999
  parser.on('tickend', () => {
    if (getIsWarmup()) return
    const tick = Number(parser.currentTick ?? 0)
    if (tick - lastSampledTick < REPLAY_SAMPLE_INTERVAL) return
    lastSampledTick = tick
    const round = getRoundIndex()
    const ctrls = parser.playerControllers
    if (!ctrls?.length) return
    const p = []
    for (const ctrl of ctrls) {
      if (ctrl.isHLTV) continue
      const sid = cleanSteamId(ctrl.steamId)
      if (!sid) continue
      const pos = ctrl.position
      if (!pos) continue
      const teamNum = ctrl.teamNumber === 3 ? 3 : ctrl.teamNumber === 2 ? 2 : 0
      if (!teamNum) continue
      const yaw = Math.round(Number(ctrl.eyeAngles?.yaw ?? 0))
      const hp = Math.max(0, Math.min(100, Math.round(Number(ctrl.health ?? 0))))
      const alive = ctrl.isAlive ? 1 : 0
      p.push([getSidTempIdx(sid), Math.round(pos.x), Math.round(pos.y), Math.round(pos.z), yaw, hp, teamNum, alive])
    }
    if (p.length > 0) {
      rawFrames.push({ round, t: tick, p })
    }
  })

  parser.gameEvents.on('round_start', () => {
    if (getIsWarmup()) return
    rawRoundStarts.push({ round: getRoundIndex(), t: Number(parser.currentTick ?? 0) })
  })

  parser.gameEvents.on('player_death', (event) => {
    if (getIsWarmup()) return
    const round = getRoundIndex()
    roundsSeen.add(round)
    const tick = Number(parser.currentTick ?? 0)
    const att = extractActor(event.attackerPlayer, parser.players, event.attacker)
    const vic = extractActor(event.player, parser.players, event.userid)
    const ast = extractActor(event.assisterPlayer, parser.players, event.assister)
    deaths.push({
      tick,
      round,
      attId: att.steamId,
      attName: att.name,
      attTeam: att.team,
      vicId: vic.steamId,
      vicName: vic.name,
      vicTeam: vic.team,
      astId: ast.steamId,
      astName: ast.name,
      weapon: String(event.weapon || '').replace(/^weapon_/, ''),
      headshot: Boolean(event.headshot),
      assistedflash: Boolean(event.assistedflash),
      ax: att.x,
      ay: att.y,
      vx: vic.x,
      vy: vic.y,
    })
  })

  parser.gameEvents.on('player_hurt', (event) => {
    if (getIsWarmup()) return
    const round = getRoundIndex()
    roundsSeen.add(round)
    const att = extractActor(event.attackerPlayer, parser.players, event.attacker)
    const vic = extractActor(event.player, parser.players, event.userid)
    hurts.push({
      round,
      attId: att.steamId,
      attName: att.name,
      attTeam: att.team,
      vicId: vic.steamId,
      vicName: vic.name,
      vicTeam: vic.team,
      weapon: String(event.weapon || '').trim().toLowerCase().replace(/^weapon_/, ''),
      dmg: Math.max(0, Math.min(100, Number(event.dmg_health ?? 0))),
    })
  })

  parser.gameEvents.on('player_blind', (event) => {
    if (getIsWarmup()) return
    const round = getRoundIndex()
    const tick = Number(parser.currentTick ?? 0)
    const att = extractActor(event.attackerPlayer, parser.players, event.attacker)
    const vic = extractActor(event.player, parser.players, event.userid)
    blinds.push({
      tick,
      round,
      attId: att.steamId,
      attName: att.name,
      attTeam: att.team,
      vicId: vic.steamId,
      vicTeam: vic.team,
      duration: Number(event.blind_duration ?? 0),
    })
  })

  const recordGrenade = (type, duration) => (event) => {
    if (getIsWarmup()) return
    const x = Number(event.x ?? 0)
    const y = Number(event.y ?? 0)
    const z = Number(event.z ?? 0)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    const t = Number(parser.currentTick ?? 0)
    rawGrenades.push({
      round: getRoundIndex(),
      type,
      t,
      endT: t + duration,
      x: Math.round(x),
      y: Math.round(y),
      z: Math.round(z),
    })
  }
  parser.gameEvents.on('smokegrenade_detonate', recordGrenade('smoke', 1152))
  parser.gameEvents.on('inferno_startburn', recordGrenade('molotov', 448))
  parser.gameEvents.on('flashbang_detonate', recordGrenade('flash', 48))
  parser.gameEvents.on('hegrenade_detonate', recordGrenade('he', 48))

  const recordBomb = (type) => (event) => {
    if (getIsWarmup()) return
    const actor = extractActor(event.player, parser.players, event.userid)
    rawBombEvents.push({
      round: getRoundIndex(),
      type,
      t: Number(parser.currentTick ?? 0),
      x: actor.x,
      y: actor.y,
    })
  }
  parser.gameEvents.on('bomb_planted', recordBomb('planted'))
  parser.gameEvents.on('bomb_defused', recordBomb('defused'))
  parser.gameEvents.on('bomb_exploded', recordBomb('exploded'))

  parser.gameEvents.on('round_end', (event) => {
    if (getIsWarmup()) return
    const winner = normalizeTeam(event.winner)
    if (winner) {
      roundEnds.push({ winner, round: getRoundIndex(), t: Number(parser.currentTick ?? 0) })
    }
  })

  try {
    await parser.parseDemo(file.stream())
  } catch (err) {
    throw new Error(`Invalid or corrupted CS2 .dem file: ${err?.message || err}`)
  }

  if (typeof onProgress === 'function') onProgress(100)

  if (deaths.length === 0 && hurts.length === 0) {
    throw new Error('Demo parsed, but contained no match combat events. Make sure this is a valid CS2 match replay.')
  }

  const playersMap = new Map()

  for (const ctrl of parser.playerControllers || []) {
    if (ctrl.isHLTV) continue
    const sid = cleanSteamId(ctrl.steamId)
    if (!sid) continue
    const team = normalizeTeam(ctrl.teamNumber)
    const entry = ensurePlayer(playersMap, sid, ctrl.name, team)
    if (team === 'CT' || team === 'T') entry.final_team = team
  }

  let finalCtScore = null
  let finalTScore = null
  for (const t of parser.teams || []) {
    const side = normalizeTeam(t.teamNumber)
    if (side === 'CT') finalCtScore = Number(t.score ?? 0)
    if (side === 'T') finalTScore = Number(t.score ?? 0)
  }

  // 1. Deaths
  deaths.sort((a, b) => a.tick - b.tick)
  const deathsByRound = new Map()
  const victimDeathTicks = new Map()
  const alreadyFlashCredited = new Set()

  for (const d of deaths) {
    if (d.attId) {
      const att = ensurePlayer(playersMap, d.attId, d.attName, d.attTeam)
      if (d.vicId && d.attId !== d.vicId && (!d.attTeam || !d.vicTeam || d.attTeam !== d.vicTeam)) {
        att.kills += 1
        att.kill_rounds.add(d.round)
        if (d.headshot) att.headshots += 1
      }
    }
    if (d.vicId) {
      const vic = ensurePlayer(playersMap, d.vicId, d.vicName, d.vicTeam)
      vic.deaths += 1
      vic.dead_rounds.add(d.round)
      const k = `${d.round}:${d.vicId}`
      if (!victimDeathTicks.has(k)) victimDeathTicks.set(k, [])
      victimDeathTicks.get(k).push(d.tick)
      if (d.assistedflash) alreadyFlashCredited.add(k)
    }
    if (d.astId && d.astId !== d.vicId) {
      const ast = ensurePlayer(playersMap, d.astId, d.astName, null)
      ast.assists += 1
      ast.assist_rounds.add(d.round)
      if (d.assistedflash) ast.flash_assists += 1
    }

    if (!deathsByRound.has(d.round)) deathsByRound.set(d.round, [])
    deathsByRound.get(d.round).push(d)
  }

  // 2. Opening duels & traded / untraded deaths
  for (const rDeaths of deathsByRound.values()) {
    rDeaths.sort((a, b) => a.tick - b.tick)
    for (const d of rDeaths) {
      if (d.attId && d.vicId && d.attId !== d.vicId) {
        playersMap.get(d.attId).opening_kills += 1
        playersMap.get(d.vicId).opening_deaths += 1
        break
      }
    }
    for (let i = 0; i < rDeaths.length; i += 1) {
      const d = rDeaths[i]
      if (!d.vicId) continue
      let traded = false
      if (d.attId && d.attId !== d.vicId) {
        for (let j = i + 1; j < rDeaths.length; j += 1) {
          const later = rDeaths[j]
          if (later.tick - d.tick > TRADE_WINDOW_TICKS) break
          if (later.vicId === d.attId && later.attId !== d.attId) {
            traded = true
            break
          }
        }
      }
      const victim = playersMap.get(d.vicId)
      if (traded) victim.traded_rounds.add(d.round)
      else victim.untraded_deaths += 1
    }
  }

  // 3. Damage
  for (const h of hurts) {
    if (h.attId) {
      const att = ensurePlayer(playersMap, h.attId, h.attName, h.attTeam)
      const isTeamDamage = h.attTeam && h.vicTeam && h.attTeam === h.vicTeam
      if (h.vicId && h.attId !== h.vicId && !isTeamDamage) {
        att.total_damage += h.dmg
        if (UTILITY_WEAPONS.has(h.weapon)) {
          att.utility_damage += h.dmg
        }
      }
    }
    if (h.vicId) ensurePlayer(playersMap, h.vicId, h.vicName, h.vicTeam)
  }

  // 4. Flash blinds
  for (const b of blinds) {
    if (!b.attId || !b.vicId || b.attId === b.vicId) continue
    if (b.attTeam && b.vicTeam && b.attTeam === b.vicTeam) continue
    const att = ensurePlayer(playersMap, b.attId, b.attName, b.attTeam)
    if (b.duration >= 0.8) att.enemies_flashed += 1
    const key = `${b.round}:${b.vicId}`
    if (b.duration >= MIN_FLASH_DURATION && !alreadyFlashCredited.has(key)) {
      const dTicks = victimDeathTicks.get(key) || []
      if (dTicks.some((dt) => dt - b.tick >= 0 && dt - b.tick <= FLASH_ASSIST_WINDOW_TICKS)) {
        att.flash_assists += 1
        alreadyFlashCredited.add(key)
      }
    }
  }

  // 5. Final score & round count
  let ctWins = 0
  let tWins = 0
  let totalRounds = 1
  if (finalCtScore !== null && finalTScore !== null && finalCtScore + finalTScore > 0) {
    ctWins = finalCtScore
    tWins = finalTScore
    totalRounds = ctWins + tWins
  } else {
    for (const re of roundEnds) {
      if (re.winner === 'CT') ctWins += 1
      if (re.winner === 'T') tWins += 1
    }
    if (ctWins + tWins > 0) {
      totalRounds = ctWins + tWins
    } else {
      totalRounds = Math.max(1, roundsSeen.size)
      ctWins = Math.ceil(totalRounds / 2)
      tWins = totalRounds - ctWins
    }
  }

  const allRounds = new Set(
    totalRounds > roundsSeen.size ? Array.from({ length: totalRounds }, (_, i) => i) : roundsSeen,
  )
  if (allRounds.size === 0) allRounds.add(0)

  // 6. Build player KPI records
  const playerResults = []
  for (const p of playersMap.values()) {
    if (p.kills === 0 && p.deaths === 0 && p.total_damage === 0 && !p.final_team) continue
    const team = p.final_team || (p.team_votes.CT >= p.team_votes.T ? 'CT' : 'T')
    const kastSet = new Set([...p.kill_rounds, ...p.assist_rounds, ...p.traded_rounds])
    for (const rnd of allRounds) {
      if (!p.dead_rounds.has(rnd)) kastSet.add(rnd)
    }

    const opTotal = p.opening_kills + p.opening_deaths
    playerResults.push({
      steam_id: p.steam_id,
      player_name: p.player_name,
      team,
      is_focus_player: false,
      adr: round1(p.total_damage / Math.max(totalRounds, 1)),
      kast_pct: round1(Math.min(100, (kastSet.size / Math.max(allRounds.size, 1)) * 100)),
      hs_pct: round1(p.kills > 0 ? (p.headshots / p.kills) * 100 : 0),
      kd_ratio: round2(p.kills / Math.max(p.deaths, 1)),
      opening_duel_win_pct: round1(opTotal > 0 ? (p.opening_kills / opTotal) * 100 : 50),
      utility_damage_per_round: round1(p.utility_damage / Math.max(totalRounds, 1)),
      flash_assists_per_match: round1(p.flash_assists),
      untraded_death_pct: round1(p.deaths > 0 ? (p.untraded_deaths / p.deaths) * 100 : 0),
      kills: p.kills,
      deaths: p.deaths,
      assists: p.assists,
      headshots: p.headshots,
      total_damage: round1(p.total_damage),
      opening_kills: p.opening_kills,
      opening_deaths: p.opening_deaths,
      utility_damage: round1(p.utility_damage),
      enemies_flashed: p.enemies_flashed,
      untraded_deaths: p.untraded_deaths,
    })
  }

  if (playerResults.length === 0) {
    throw new Error('No players could be extracted from the demo file.')
  }

  // Pick focus player
  let focusIdx = -1
  for (const candidate of [focusPlayerQuery, secondaryQuery]) {
    if (focusIdx !== -1 || !candidate || !candidate.trim()) continue
    const q = candidate.trim().toLowerCase()
    focusIdx = playerResults.findIndex(
      (pr) => pr.steam_id.toLowerCase() === q || pr.player_name.toLowerCase() === q,
    )
    if (focusIdx === -1) {
      focusIdx = playerResults.findIndex((pr) => pr.player_name.toLowerCase().includes(q))
    }
  }
  if (focusIdx === -1) {
    focusIdx = 0
    for (let i = 1; i < playerResults.length; i += 1) {
      if (
        playerResults[i].kills > playerResults[focusIdx].kills ||
        (playerResults[i].kills === playerResults[focusIdx].kills &&
          playerResults[i].adr > playerResults[focusIdx].adr)
      ) {
        focusIdx = i
      }
    }
  }

  playerResults[focusIdx].is_focus_player = true
  const focusPlayer = playerResults[focusIdx]
  const scoreTeam = focusPlayer.team === 'CT' ? ctWins : tWins
  const scoreEnemy = focusPlayer.team === 'CT' ? tWins : ctWins
  const result = scoreTeam > scoreEnemy ? 'WIN' : scoreTeam < scoreEnemy ? 'LOSS' : 'TIE'

  playerResults.sort((a, b) => {
    if (a.is_focus_player !== b.is_focus_player) return a.is_focus_player ? -1 : 1
    if (a.team !== b.team) return a.team.localeCompare(b.team)
    return b.kills - a.kills
  })

  // Assemble compact 2D replay payload
  const finalRoster = playerResults.map((p, idx) => ({
    idx,
    steam_id: p.steam_id,
    name: p.player_name,
    is_focus: Boolean(p.is_focus_player),
  }))
  const finalIdxBySid = new Map(finalRoster.map((r) => [r.steam_id, r.idx]))
  const tempToFinalIdx = new Map()
  for (const [sid, tIdx] of sidIdxMap.entries()) {
    if (finalIdxBySid.has(sid)) tempToFinalIdx.set(tIdx, finalIdxBySid.get(sid))
  }

  const roundsMap = new Map()
  const getBucket = (rnd) => {
    if (!roundsMap.has(rnd)) {
      roundsMap.set(rnd, {
        round: rnd + 1,
        winner: null,
        startTick: null,
        endTick: null,
        frames: [],
        kills: [],
        grenades: [],
        bombEvents: [],
      })
    }
    return roundsMap.get(rnd)
  }

  for (const rs of rawRoundStarts) {
    const b = getBucket(rs.round)
    if (b.startTick === null || rs.t < b.startTick) b.startTick = rs.t
  }
  for (const re of roundEnds) {
    const b = getBucket(re.round)
    b.winner = re.winner
    if (b.endTick === null || re.t > b.endTick) b.endTick = re.t
  }
  for (const fr of rawFrames) {
    const mapped = []
    for (const tuple of fr.p) {
      const fIdx = tempToFinalIdx.get(tuple[0])
      if (fIdx === undefined) continue
      mapped.push([fIdx, tuple[1], tuple[2], tuple[3], tuple[4], tuple[5], tuple[6], tuple[7]])
    }
    if (mapped.length > 0) getBucket(fr.round).frames.push({ t: fr.t, p: mapped })
  }
  for (const d of deaths) {
    getBucket(d.round).kills.push({
      t: d.tick,
      attIdx: d.attId ? (finalIdxBySid.get(d.attId) ?? -1) : -1,
      attName: d.attName || '',
      attTeam: d.attTeam || '',
      vicIdx: d.vicId ? (finalIdxBySid.get(d.vicId) ?? -1) : -1,
      vicName: d.vicName || '',
      vicTeam: d.vicTeam || '',
      weapon: d.weapon || '',
      hs: d.headshot,
      ax: d.ax,
      ay: d.ay,
      vx: d.vx,
      vy: d.vy,
    })
  }
  for (const g of rawGrenades) {
    getBucket(g.round).grenades.push({ type: g.type, t: g.t, endT: g.endT, x: g.x, y: g.y, z: g.z })
  }
  for (const be of rawBombEvents) {
    getBucket(be.round).bombEvents.push({ type: be.type, t: be.t, x: be.x, y: be.y })
  }

  const replayRounds = []
  for (const rnd of [...roundsMap.keys()].sort((a, b) => a - b)) {
    const b = roundsMap.get(rnd)
    if (b.frames.length === 0) continue
    b.frames.sort((a, c) => a.t - c.t)
    b.kills.sort((a, c) => a.t - c.t)
    b.grenades.sort((a, c) => a.t - c.t)
    b.bombEvents.sort((a, c) => a.t - c.t)
    if (b.startTick === null) b.startTick = b.frames[0].t
    if (b.endTick === null) b.endTick = b.frames[b.frames.length - 1].t
    replayRounds.push(b)
  }

  const replay_2d = replayRounds.length
    ? { map_name: mapName || 'de_mirage', tickrate: 64, players: finalRoster, rounds: replayRounds }
    : null

  return {
    map_name: mapName || 'de_mirage',
    total_rounds: totalRounds,
    score_team: scoreTeam,
    score_enemy: scoreEnemy,
    result,
    focus_player_steamid: focusPlayer.steam_id,
    players: playerResults.map((p, idx) => ({ id: idx + 1, ...p })),
    replay_2d,
  }
}
