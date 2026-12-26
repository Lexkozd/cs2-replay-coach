const fs = require('fs');
const {
  parseHeader,
  parseEvent,
  parsePlayerInfo,
  parseTicks,
} = require('@laihoe/demoparser2');

function safeCall(fn, fallback) {
  try {
    const res = fn();
    return res == null ? fallback : res;
  } catch {
    return fallback;
  }
}

function main() {
  const filePath = process.argv[2];
  if (!filePath || !fs.existsSync(filePath)) {
    process.stderr.write('Demo file path is missing or does not exist.\n');
    process.exit(1);
  }

  let header;
  try {
    header = parseHeader(filePath);
    if (!header || typeof header !== 'object') {
      throw new Error('Empty demo header returned.');
    }
  } catch (err) {
    process.stderr.write(`Invalid or corrupted CS2 .dem file: ${err?.message || err}\n`);
    process.exit(1);
  }

  const player_info = safeCall(() => parsePlayerInfo(filePath), []);
  const player_death = safeCall(
    () =>
      parseEvent(
        filePath,
        'player_death',
        ['team_num', 'team_name', 'X', 'Y', 'Z'],
        ['total_rounds_played', 'is_warmup_period']
      ),
    []
  );
  const player_hurt = safeCall(
    () =>
      parseEvent(
        filePath,
        'player_hurt',
        ['team_num', 'team_name'],
        ['total_rounds_played', 'is_warmup_period']
      ),
    []
  );
  const player_blind = safeCall(
    () =>
      parseEvent(
        filePath,
        'player_blind',
        ['team_num', 'team_name'],
        ['total_rounds_played', 'is_warmup_period']
      ),
    []
  );
  const round_start = safeCall(
    () =>
      parseEvent(
        filePath,
        'round_start',
        [],
        ['total_rounds_played', 'is_warmup_period']
      ),
    []
  );
  const round_end = safeCall(
    () =>
      parseEvent(
        filePath,
        'round_end',
        [],
        ['total_rounds_played', 'is_warmup_period']
      ),
    []
  );

  // Utility & bomb events for 2D tactical replay
  const smokes = safeCall(
    () => parseEvent(filePath, 'smokegrenade_detonate', [], ['total_rounds_played', 'is_warmup_period']),
    []
  );
  const infernos = safeCall(
    () => parseEvent(filePath, 'inferno_startburn', [], ['total_rounds_played', 'is_warmup_period']),
    []
  );
  const flashes = safeCall(
    () => parseEvent(filePath, 'flashbang_detonate', [], ['total_rounds_played', 'is_warmup_period']),
    []
  );
  const hes = safeCall(
    () => parseEvent(filePath, 'hegrenade_detonate', [], ['total_rounds_played', 'is_warmup_period']),
    []
  );
  const bomb_planted = safeCall(
    () => parseEvent(filePath, 'bomb_planted', ['X', 'Y', 'Z'], ['total_rounds_played', 'is_warmup_period']),
    []
  );
  const bomb_defused = safeCall(
    () => parseEvent(filePath, 'bomb_defused', ['X', 'Y', 'Z'], ['total_rounds_played', 'is_warmup_period']),
    []
  );
  const bomb_exploded = safeCall(
    () => parseEvent(filePath, 'bomb_exploded', ['X', 'Y', 'Z'], ['total_rounds_played', 'is_warmup_period']),
    []
  );

  // Capture final scoreboard snapshot at the last non-warmup round_end tick
  let final_ticks = [];
  let sampled_ticks = [];
  const validRoundEnds = Array.isArray(round_end)
    ? round_end.filter((r) => !r.is_warmup_period && typeof r.tick === 'number')
    : [];
  const validRoundStarts = Array.isArray(round_start)
    ? round_start.filter((r) => !r.is_warmup_period && typeof r.tick === 'number')
    : [];

  if (validRoundEnds.length > 0) {
    const lastTick = Math.max(...validRoundEnds.map((r) => r.tick));
    const firstTick = validRoundStarts.length > 0
      ? Math.min(...validRoundStarts.map((r) => r.tick))
      : Math.min(...validRoundEnds.map((r) => r.tick));

    final_ticks = safeCall(
      () =>
        parseTicks(
          filePath,
          ['team_num', 'team_name', 'team_rounds_total'],
          undefined,
          [lastTick]
        ),
      []
    );

    // Sample 4 Hz (every 16 ticks) capped at ~6000 ticks for very long OT matches
    const span = Math.max(16, lastTick - firstTick);
    const step = Math.max(16, Math.ceil(span / 6000 / 16) * 16);
    const wantedTicks = [];
    for (let t = firstTick; t <= lastTick; t += step) {
      wantedTicks.push(t);
    }
    if (wantedTicks.length > 0) {
      sampled_ticks = safeCall(
        () =>
          parseTicks(
            filePath,
            ['X', 'Y', 'Z', 'yaw', 'health', 'is_alive', 'team_num', 'total_rounds_played'],
            undefined,
            wantedTicks
          ),
        []
      );
    }
  }

  process.stdout.write(
    JSON.stringify({
      header,
      player_info,
      player_death,
      player_hurt,
      player_blind,
      round_start,
      round_end,
      smokes,
      infernos,
      flashes,
      hes,
      bomb_planted,
      bomb_defused,
      bomb_exploded,
      final_ticks,
      sampled_ticks,
    })
  );
}

main();
