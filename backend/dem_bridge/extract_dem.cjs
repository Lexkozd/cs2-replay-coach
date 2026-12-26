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
        ['team_num', 'team_name'],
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

  // Capture final scoreboard snapshot at the last non-warmup round_end tick
  let final_ticks = [];
  const validRoundEnds = Array.isArray(round_end)
    ? round_end.filter((r) => !r.is_warmup_period && typeof r.tick === 'number')
    : [];
  if (validRoundEnds.length > 0) {
    const lastTick = Math.max(...validRoundEnds.map((r) => r.tick));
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
  }

  process.stdout.write(
    JSON.stringify({
      header,
      player_info,
      player_death,
      player_hurt,
      player_blind,
      round_end,
      final_ticks,
    })
  );
}

main();
