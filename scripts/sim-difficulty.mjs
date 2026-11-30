// Monte-Carlo check of reel difficulty: simulated players with human-like timing
// jitter fight fish with starter, pond-best and lake-best gear.
// Usage: node scripts/sim-difficulty.mjs [trials] [pond|lake|all]

// minimal browser stubs so RhythmGame can be constructed in Node
globalThis.innerWidth = 1600;
globalThis.innerHeight = 900;
globalThis.devicePixelRatio = 1;
globalThis.addEventListener = () => {};
globalThis.performance ??= { now: () => Date.now() };

const { RhythmGame } = await import('../src/fishing/rhythm.js');
const { POND_FISH, LAKE_FISH } = await import('../src/data/fish.js');

const fakeCanvas = { getContext: () => ({}), style: {}, width: 0, height: 0 };
const PLAYERS = { skilled: { sigma: 0.035, slip: 0.03 }, average: { sigma: 0.055, slip: 0.08 }, casual: { sigma: 0.075, slip: 0.15 } };

function gauss() {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function fight(species, player, gear) {
  let clock = 0;
  const audio = { now: () => clock, startGroove() {}, stopGroove() {}, hitNote() {}, miss() {}, reelClick() {} };
  const r = new RhythmGame(fakeCanvas, audio);
  r.draw = () => {};
  let result = null;
  r.onEnd = (x) => (result = x);
  r.start({ species, rarity: species.rarity, window: gear.window, strength: gear.strength });
  const plan = new Map();
  let prev = null;
  let holdPlan = null;
  let nextHoldTick = 0;
  while (!result && clock < 300) {
    clock += 1 / 120;
    r.update(1 / 120);
    for (const n of r.notes) {
      if (plan.has(n)) continue;
      // fast passages and direction switches are where real players slip
      const gap = prev ? n.t - prev.t : 1;
      const switched = prev && prev.dir !== n.dir && gap < 0.45;
      const s = player.sigma * (gap < 0.26 ? 1.45 : 1);
      const attempt = Math.random() < (gap < 0.26 ? 0.9 : 0.97);
      const dir = switched && Math.random() < 0.1 ? -n.dir : n.dir;
      plan.set(n, { press: attempt ? n.t + gauss() * s : null, dir, done: false });
      prev = n;
    }
    if (r.hold) {
      // keep scrolling, occasionally hesitating long enough to slip
      if (!holdPlan || holdPlan.note !== r.hold.note) {
        const dur = r.hold.end - clock;
        holdPlan = { note: r.hold.note, pauseAt: Math.random() < player.slip ? clock + Math.random() * dur : Infinity };
        nextHoldTick = clock + 0.08;
      }
      const paused = clock > holdPlan.pauseAt && clock < holdPlan.pauseAt + 0.45;
      if (clock >= nextHoldTick) {
        if (!paused) r.input(1);
        nextHoldTick = clock + 0.06 + Math.random() * 0.06;
      }
      continue;
    }
    for (const [, p] of plan) {
      if (p.press !== null && !p.done && clock >= p.press) {
        p.done = true;
        r.input(p.dir);
      }
    }
  }
  return { result, time: clock };
}

const trials = Number(process.argv[2] || 30);
const which = process.argv[3] || 'all';
const gears = {
  starter: { window: 1, strength: 1 },
  pondBest: { window: 1.4, strength: 1.5 },
  lakeBest: { window: 1.7, strength: 1.95 },
};
const species = [];
if (which !== 'lake') for (const r of ['common', 'uncommon', 'rare', 'epic', 'legendary']) species.push(POND_FISH.find((f) => f.rarity === r && f.id !== 'catfish') || POND_FISH.find((f) => f.rarity === r));
if (which !== 'pond') species.push(...LAKE_FISH);
const rows = [];
for (const sp of species) {
  for (const [gName, gear] of Object.entries(gears)) {
    const row = { fish: sp.name, rarity: sp.rarity, gear: gName };
    for (const [pName, player] of Object.entries(PLAYERS)) {
      let caught = 0, time = 0;
      for (let i = 0; i < trials; i++) {
        const f = fight(sp, player, gear);
        if (f.result === 'caught') caught++;
        time += f.time;
      }
      row[pName] = `${Math.round((caught / trials) * 100)}% ${Math.round(time / trials)}s`;
    }
    rows.push(row);
  }
}
console.table(rows);
