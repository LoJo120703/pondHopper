// Saltmarsh tides. Two highs and two lows a day, but each cycle runs a little
// longer than half a day, so the high tide creeps later every day (like real
// tides), and some dawns are flooded while others are drained.
//
// The water surface never moves: everything else does. The land (terrain,
// grass, camp stilts) is shifted down by `level`, which reads as the water
// rising. Floating things (boats, the float dock, bobbers) stay put.

export const TIDE_RANGE = 0.38; // metres either side of mean water
const PERIOD = 0.5175; // in days: ~12h25m, so highs drift ~50 game-minutes a day

export const TIDE = {
  clock: 0, // days since the tide clock started (saved)
  level: 0, // metres above mean; + floods the grass, - drains the creeks
  rate: 0, // metres per game-day; > 0 rising
};

export function tideAt(clock) {
  return TIDE_RANGE * Math.sin((clock / PERIOD) * Math.PI * 2);
}

export function setTideClock(clock) {
  TIDE.clock = clock;
  TIDE.level = tideAt(clock);
  TIDE.rate = (TIDE_RANGE * Math.PI * 2 / PERIOD) * Math.cos((clock / PERIOD) * Math.PI * 2);
}

// How long (in days) until the next high and the next low.
export function nextTurns(clock = TIDE.clock) {
  const ph = (((clock / PERIOD) % 1) + 1) % 1; // 0 = mean, rising
  const toHigh = ((0.25 - ph + 1) % 1) * PERIOD;
  const toLow = ((0.75 - ph + 1) % 1) * PERIOD;
  return { toHigh, toLow };
}

// Short label for the HUD.
export function tideStage(level = TIDE.level, rate = TIDE.rate) {
  const k = level / TIDE_RANGE;
  if (k > 0.85) return 'High';
  if (k < -0.85) return 'Low';
  return rate > 0 ? 'Flooding' : 'Ebbing';
}
