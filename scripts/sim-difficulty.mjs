// Monte-Carlo check of reel difficulty: simulated players with human-like timing
// jitter fight every rarity with starter and top-tier gear.
// Usage: node scripts/sim-difficulty.mjs [trials]

// minimal browser stubs so RhythmGame can be constructed in Node
globalThis.innerWidth = 1600;
globalThis.innerHeight = 900;
globalThis.devicePixelRatio = 1;
globalThis.addEventListener = () => {};
globalThis.performance ??= { now: () => Date.now() };

const { RhythmGame } = await import('../src/fishing/rhythm.js');
const { POND_FISH } = await import('../src/data/fish.js');

const fakeCanvas = { getContext: () => ({}), style: {}, width: 0, height: 0 };

function gauss() {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function fight(species, sigma, gear) {
  let clock = 0;
  const audio = { now: () => clock, startGroove() {}, stopGroove() {}, hitNote() {}, miss() {} };
  const r = new RhythmGame(fakeCanvas, audio);
  r.draw = () => {};
  let result = null;
  r.onEnd = (x) => (result = x);
  r.start({ species, rarity: species.rarity, window: gear.window, strength: gear.strength });
  const plan = new Map();
  let prev = null;
  while (!result && clock < 240) {
    clock += 1 / 120;
    r.update(1 / 120);
    for (const n of r.notes) {
      if (plan.has(n)) continue;
      // fast passages and direction switches are where real players slip
      const gap = prev ? n.t - prev.t : 1;
      const switched = prev && prev.dir !== n.dir && gap < 0.45;
      const s = sigma * (gap < 0.26 ? 1.45 : 1);
      const attempt = Math.random() < (gap < 0.26 ? 0.9 : 0.97);
      const dir = switched && Math.random() < 0.1 ? -n.dir : n.dir;
      plan.set(n, { press: attempt ? n.t + gauss() * s : null, dir, done: false });
      prev = n;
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

const trials = Number(process.argv[2] || 40);
const gears = { starter: { window: 1, strength: 1 }, mid: { window: 1.25, strength: 1.3 }, best: { window: 1.4, strength: 1.5 } };
const players = { skilled: 0.035, average: 0.055, casual: 0.075 };
const rows = [];
for (const rarity of ['common', 'uncommon', 'rare', 'epic', 'legendary']) {
  const species = POND_FISH.find((f) => f.rarity === rarity && f.id !== 'catfish') || POND_FISH.find((f) => f.rarity === rarity);
  for (const [gName, gear] of Object.entries(gears)) {
    const row = { rarity, gear: gName };
    for (const [pName, sigma] of Object.entries(players)) {
      let caught = 0, time = 0;
      for (let i = 0; i < trials; i++) {
        const f = fight(species, sigma, gear);
        if (f.result === 'caught') caught++;
        time += f.time;
      }
      row[pName] = `${Math.round((caught / trials) * 100)}% ${Math.round(time / trials)}s`;
    }
    rows.push(row);
  }
}
console.table(rows);
