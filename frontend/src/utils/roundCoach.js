function formatClock(tick, startTick, tickrate = 64) {
  const secs = Math.max(0, Math.round((tick - startTick) / tickrate))
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * Deterministic Round-by-Round Coaching Engine.
 * Inspects every round in `replay_2d` for the focus player and generates
 * per-round "What You Did Right" and "What You Did Wrong / Fix" coaching callouts.
 */
export function analyzeRoundsForCoach(replay, matchDetail) {
  if (!replay || !Array.isArray(replay.rounds) || replay.rounds.length === 0) {
    return null
  }

  const tickrate = replay.tickrate || 64
  const tradeWindowTicks = Math.round(tickrate * 5.0)
  const players = replay.players || []
  const focusPlayer =
    players.find((p) => p.is_focus) ||
    players.find(
      (p) =>
        matchDetail?.focus_player_steamid &&
        String(p.steamid) === String(matchDetail.focus_player_steamid),
    ) ||
    players[0]

  if (!focusPlayer) return null
  const focusIdx = focusPlayer.idx

  let greatRounds = 0
  let mistakeRounds = 0
  let openingKills = 0
  let openingDeaths = 0
  let untradedDeaths = 0
  let tradedDeaths = 0
  let multiKillRounds = 0
  let survivedRounds = 0

  const analyzedRounds = replay.rounds.map((r, roundArrayIdx) => {
    const kills = [...(r.kills || [])].sort((a, b) => a.t - b.t)
    const bombEvents = r.bombEvents || []
    const grenades = r.grenades || []
    const startTick = r.startTick || 0

    const myKills = kills.filter((k) => k.attIdx === focusIdx)
    const myDeath = kills.find((k) => k.vicIdx === focusIdx) || null
    const firstKill = kills[0] || null

    // Determine focus player's team in this round (accounts for MR12 half-time swap)
    let myTeam = ''
    if (myKills[0]?.attTeam) myTeam = myKills[0].attTeam
    else if (myDeath?.vicTeam) myTeam = myDeath.vicTeam
    else {
      const sampleFrame = (r.frames || [])[0]
      const tuple = sampleFrame?.p?.find((pt) => pt[0] === focusIdx)
      if (tuple) myTeam = tuple[6] === 3 ? 'CT' : tuple[6] === 2 ? 'T' : ''
    }

    const wonRound = Boolean(myTeam && r.winner && myTeam === r.winner)
    const lostRound = Boolean(myTeam && r.winner && myTeam !== r.winner)
    const survived = !myDeath
    if (survived) survivedRounds += 1

    const gotOpeningKill = Boolean(firstKill && firstKill.attIdx === focusIdx)
    const sufferedOpeningDeath = Boolean(firstKill && firstKill.vicIdx === focusIdx)
    if (gotOpeningKill) openingKills += 1
    if (sufferedOpeningDeath) openingDeaths += 1

    const hsCount = myKills.filter((k) => k.hs).length
    if (myKills.length >= 2) multiKillRounds += 1

    // Trade check: if I died, did a teammate kill my killer within 5 seconds?
    let wasTraded = false
    let tradedBy = ''
    if (myDeath && myDeath.attIdx !== undefined && myDeath.attIdx !== null) {
      const refrag = kills.find(
        (k) =>
          k.t >= myDeath.t &&
          k.t <= myDeath.t + tradeWindowTicks &&
          k.vicIdx === myDeath.attIdx &&
          k.attTeam === myDeath.vicTeam &&
          k.attIdx !== focusIdx,
      )
      if (refrag) {
        wasTraded = true
        tradedBy = refrag.attName || 'a teammate'
        tradedDeaths += 1
      } else {
        untradedDeaths += 1
      }
    }

    // Check if I traded a fallen teammate (killed an enemy within 5s of them killing my teammate)
    let iGotTradeKill = false
    for (const mk of myKills) {
      const recentTeamDeath = kills.find(
        (k) =>
          k.t <= mk.t &&
          mk.t - k.t <= tradeWindowTicks &&
          k.vicTeam === mk.attTeam &&
          k.attIdx === mk.vicIdx,
      )
      if (recentTeamDeath) {
        iGotTradeKill = true
        break
      }
    }

    const bombPlanted = bombEvents.find((b) => b.type === 'planted')
    const bombDefused = bombEvents.find((b) => b.type === 'defused')
    const diedBeforePlant = Boolean(myDeath && bombPlanted && myDeath.t < bombPlanted.t)
    const earlyDeathSecs = myDeath ? Math.round((myDeath.t - startTick) / tickrate) : null

    const whatWentRight = []
    const whatWentWrong = []

    // Positives
    if (gotOpeningKill) {
      whatWentRight.push(
        `Won the opening duel at ${formatClock(firstKill.t, startTick, tickrate)} vs ${firstKill.vicName} (${firstKill.weapon}${firstKill.hs ? ' · HS' : ''}) — gave your team a 5v4 advantage.`,
      )
    }
    if (myKills.length >= 3) {
      whatWentRight.push(
        `Huge ${myKills.length}K round${hsCount ? ` (${hsCount} HS)` : ''} — single-handedly swung round control.`,
      )
    } else if (myKills.length === 2) {
      whatWentRight.push(
        `Multi-kill impact (2K${hsCount ? `, ${hsCount} HS` : ''}) — converted your position into multiple picks.`,
      )
    } else if (myKills.length === 1 && !gotOpeningKill) {
      const k = myKills[0]
      whatWentRight.push(
        `Found a clean frag at ${formatClock(k.t, startTick, tickrate)} on ${k.vicName} (${k.weapon}${k.hs ? ' · HS' : ''}).`,
      )
    }
    if (iGotTradeKill) {
      whatWentRight.push('Fast refrag — you immediately traded a teammate death within 5 seconds.')
    }
    if (wasTraded && myDeath) {
      whatWentRight.push(
        `Good spacing: when you fell at ${formatClock(myDeath.t, startTick, tickrate)}, ${tradedBy} immediately traded the kill.`,
      )
    }
    if (survived && wonRound) {
      whatWentRight.push('Survived the winning round, preserving your weapon and economy.')
    }

    // Negatives / Actionable Fixes
    if (sufferedOpeningDeath && myDeath) {
      whatWentWrong.push(
        `Opening death at ${formatClock(myDeath.t, startTick, tickrate)} to ${myDeath.attName || 'enemy'} (${myDeath.weapon}). Avoid dry-peeking first contact without a pop-flash or teammate swing.`,
      )
    }
    if (myDeath && !wasTraded && myKills.length === 0) {
      whatWentWrong.push(
        `Untraded 0-kill death at ${formatClock(myDeath.t, startTick, tickrate)} — no teammate could refrag within 5s. Tighten spacing to 1–2 seconds behind a teammate.`,
      )
    } else if (myDeath && !wasTraded && !sufferedOpeningDeath) {
      whatWentWrong.push(
        `Died isolated at ${formatClock(myDeath.t, startTick, tickrate)} (${myDeath.weapon}) with no trade available. After getting a frag, fall back to a crossfire angle instead of re-peeking solo.`,
      )
    }
    if (earlyDeathSecs !== null && earlyDeathSecs <= 22 && !gotOpeningKill && myKills.length === 0) {
      whatWentWrong.push(
        `Eliminated early (${earlyDeathSecs}s into the round). Let utility settle and gather info before committing to an early duel.`,
      )
    }
    if (diedBeforePlant && myTeam === 'CT' && myKills.length === 0) {
      whatWentWrong.push(
        'Fell on CT before the bomb plant without taking one with you — use smokes/mollies to delay the execute and play for retake info.',
      )
    }
    if (survived && lostRound && myKills.length === 0) {
      whatWentWrong.push(
        'Survived a lost round with 0 frags — check if you rotated too late or stayed too passive during the site hit.',
      )
    }
    if (myKills.length === 0 && !myDeath && !wonRound && whatWentWrong.length === 0) {
      whatWentWrong.push('Low round involvement — look to throw support flashes or take map control earlier.')
    }

    // Verdict classification
    let verdict = 'SOLID'
    if (
      myKills.length >= 2 ||
      (gotOpeningKill && wonRound) ||
      (whatWentRight.length >= 2 && whatWentWrong.length === 0)
    ) {
      verdict = 'GREAT'
      greatRounds += 1
    } else if (
      sufferedOpeningDeath ||
      (myDeath && !wasTraded && myKills.length === 0) ||
      whatWentWrong.length >= 2
    ) {
      verdict = 'MISTAKE'
      mistakeRounds += 1
    } else if (whatWentRight.length === 0 && whatWentWrong.length === 0) {
      verdict = 'QUIET'
    }

    return {
      round: r.round,
      roundIdx: roundArrayIdx,
      winner: r.winner || '',
      myTeam,
      wonRound,
      lostRound,
      killsCount: myKills.length,
      hsCount,
      died: Boolean(myDeath),
      survived,
      gotOpeningKill,
      sufferedOpeningDeath,
      wasTraded,
      bombPlanted: Boolean(bombPlanted),
      bombDefused: Boolean(bombDefused),
      utilCount: grenades.length,
      verdict,
      whatWentRight,
      whatWentWrong,
      events: kills
        .filter((k) => k.attIdx === focusIdx || k.vicIdx === focusIdx)
        .map((k) => ({
          clock: formatClock(k.t, startTick, tickrate),
          isKill: k.attIdx === focusIdx,
          otherName: k.attIdx === focusIdx ? k.vicName : k.attName || 'World',
          weapon: k.weapon,
          hs: Boolean(k.hs),
        })),
    }
  })

  return {
    focusPlayerName: focusPlayer.name || matchDetail?.focus_player_name || 'You',
    totalRounds: analyzedRounds.length,
    greatRounds,
    mistakeRounds,
    openingKills,
    openingDeaths,
    untradedDeaths,
    tradedDeaths,
    multiKillRounds,
    survivedRounds,
    rounds: analyzedRounds,
  }
}
