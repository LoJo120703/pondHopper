// Fish species and how hard each rarity tier fights on the reel.

export const RARITIES = {
  common: { label: 'Common', color: '#9fb0b8', stars: 1, weight: 60 },
  uncommon: { label: 'Uncommon', color: '#5cc46b', stars: 2, weight: 26 },
  rare: { label: 'Rare', color: '#4aa3ff', stars: 3, weight: 10 },
  epic: { label: 'Epic', color: '#b06bff', stars: 4, weight: 3.4 },
  legendary: { label: 'Legendary', color: '#ffb627', stars: 5, weight: 0.8 },
};
export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

// Rhythm tuning per tier. stamina = reel hits needed to land the fish.
export const FIGHT = {
  common: { bpm: 84, lead: 1.75, stamina: 9, tensionMiss: 0.16, runPressure: 0.05, runChance: 0.12, offbeat: 0.0, density: 0 },
  uncommon: { bpm: 92, lead: 1.6, stamina: 13, tensionMiss: 0.165, runPressure: 0.06, runChance: 0.22, offbeat: 0.15, density: 1 },
  rare: { bpm: 100, lead: 1.45, stamina: 17, tensionMiss: 0.19, runPressure: 0.08, runChance: 0.3, offbeat: 0.3, density: 2 },
  epic: { bpm: 110, lead: 1.3, stamina: 22, tensionMiss: 0.225, runPressure: 0.1, runChance: 0.36, offbeat: 0.45, density: 3 },
  legendary: { bpm: 122, lead: 1.15, stamina: 30, tensionMiss: 0.27, runPressure: 0.12, runChance: 0.42, offbeat: 0.55, density: 4 },
};

// How much of the reel's timing bonus and the line's snap bonus works on each
// rarity (1 = all of it). Big fish shrug off fancy gear, so they stay a skill test.
export const GEAR_GRIP = { common: 1, uncommon: 0.85, rare: 0.4, epic: 0.2, legendary: 0.2 };

// Final surge: once a fish is `at` of the way reeled in it fights back harder.
// bpm = tempo multiplier, runAdd = extra chance of runs, pressure = run tension
// multiplier, missMul = how much more a miss hurts, offbeatAdd = more off-beat
// notes, density = extra pattern difficulty tiers.
// Tuned with scripts/sim-difficulty.mjs: a skilled player with the best gear
// lands epics ~65-70% and legendaries ~35% of the time.
export const SURGE = {
  rare: { at: 0.62, bpm: 1.2, runAdd: 0.1, pressure: 1.25, missMul: 1.6, offbeatAdd: 0.3, density: 1 },
  epic: { at: 0.6, bpm: 1.25, runAdd: 0.14, pressure: 1.35, missMul: 2.1, offbeatAdd: 0.3, density: 1 },
  legendary: { at: 0.55, bpm: 1.28, runAdd: 0.18, pressure: 1.45, missMul: 1.8, offbeatAdd: 0.3, density: 1 },
};

// minOut = metres from the shoreline before this fish shows up.
// size = display length in metres (a little exaggerated for the cartoon look).
export const POND_FISH = [
  {
    id: 'bluegill', name: 'Bluegill', rarity: 'common', value: 6, lbs: [0.2, 0.9], minOut: 0, size: 0.42, shape: 'panfish',
    colors: { back: '#36606e', side: '#7ea39b', belly: '#f2a94e', fin: '#3e5f6a', accent: '#1d2f3a' }, pattern: 'bars-faint', ear: '#1d2f3a',
    blurb: 'The friendliest fish in the pond. Will bite at a sneeze.',
  },
  {
    id: 'pumpkinseed', name: 'Pumpkinseed', rarity: 'common', value: 8, lbs: [0.2, 0.8], minOut: 0, size: 0.4, shape: 'panfish',
    colors: { back: '#5d7a3c', side: '#d9a441', belly: '#f6c25a', fin: '#8a8a3a', accent: '#2f8fae' }, pattern: 'speckle', ear: '#e0442e',
    blurb: 'Dressed for a party. Look for the little red ear spot.',
  },
  {
    id: 'perch', name: 'Yellow Perch', rarity: 'common', value: 11, lbs: [0.3, 1.2], minOut: 4, size: 0.5, shape: 'perch',
    colors: { back: '#5f7a2f', side: '#e5c64a', belly: '#f6eed2', fin: '#e8823a', accent: '#3d4a22' }, pattern: 'bars',
    blurb: 'Stripy and a little smug about it. Travels in gangs.',
  },
  {
    id: 'crappie', name: 'Black Crappie', rarity: 'uncommon', value: 20, lbs: [0.5, 2], minOut: 6, size: 0.52, shape: 'panfish',
    colors: { back: '#3e4f4a', side: '#c9d2c3', belly: '#eef1e6', fin: '#55625c', accent: '#2a3431' }, pattern: 'spots',
    blurb: 'Silver with ink splotches. Hangs out near sunken wood.',
  },
  {
    id: 'bass', name: 'Largemouth Bass', rarity: 'uncommon', value: 32, lbs: [1, 5], minOut: 10, size: 0.7, shape: 'bass',
    colors: { back: '#3d6b35', side: '#86ad5c', belly: '#eef0cf', fin: '#4d7a3d', accent: '#2a4a26' }, pattern: 'stripe',
    blurb: 'All mouth and attitude. Hits hard and jumps harder.',
  },
  {
    id: 'catfish', name: 'Channel Catfish', rarity: 'rare', value: 58, lbs: [2, 12], minOut: 16, size: 0.85, shape: 'catfish',
    colors: { back: '#4c5a66', side: '#8f9ba5', belly: '#eef0ef', fin: '#5a6670', accent: '#2b333a' }, pattern: 'spots-small',
    blurb: 'Whiskered bottom dweller. Smells dinner from across the pond.', fight: { missMul: 1.3, runAdd: 0.05 },
  },
  {
    id: 'koi', name: 'Runaway Koi', rarity: 'epic', value: 140, lbs: [3, 10], minOut: 22, size: 0.75, shape: 'koi',
    colors: { back: '#ff7a2f', side: '#fff3e6', belly: '#fff8f0', fin: '#ffb37a', accent: '#d9361e' }, pattern: 'koi',
    blurb: "Escaped from somebody's fancy garden. Has no regrets.", fight: { bpmAdd: 6, missMul: 1.45, runAdd: 0.12 },
  },
  {
    id: 'whiskers', name: 'Old Whiskers', rarity: 'legendary', value: 480, lbs: [28, 46], minOut: 40, size: 1.5, shape: 'catfish',
    colors: { back: '#2f3a33', side: '#6f7d62', belly: '#d8d6b8', fin: '#3a463c', accent: '#1d241f' }, pattern: 'spots-small',
    blurb: 'Pond legend. Gil swears this one stole his lunch in 1987.', fight: { missMul: 1.3, staminaMul: 1.1 },
  },
];

// Lake Mirren. Bigger, tougher fish (fightMods) and new note types:
// holds = chance per bar of a long keep-scrolling note, doubles = quick pairs.
const LAKE_FIGHT = { bpmAdd: 10, staminaMul: 1.25, missMul: 1.45 };
export const LAKE_FISH = [
  {
    id: 'rockbass', name: 'Rock Bass', rarity: 'common', value: 14, lbs: [0.3, 1.4], size: 0.42, shape: 'panfish',
    colors: { back: '#5a4a2e', side: '#9a7a4a', belly: '#e8d6a8', fin: '#6b5636', accent: '#3a2a18' }, pattern: 'spots', ear: '#c0392b',
    blurb: 'Red-eyed and grumpy. Guards every rock in the shallows.', fight: { ...LAKE_FIGHT, doubles: 0.15 },
  },
  {
    id: 'cisco', name: 'Cisco', rarity: 'common', value: 16, lbs: [0.5, 2], size: 0.5, shape: 'trout',
    colors: { back: '#4a6a7a', side: '#c9d6dc', belly: '#f4f6f6', fin: '#8aa0aa', accent: '#3a4a52' }, pattern: 'none',
    blurb: "Silver schooling fish. The lake trout's favourite snack.", fight: { ...LAKE_FIGHT },
  },
  {
    id: 'pickerel', name: 'Chain Pickerel', rarity: 'common', value: 18, lbs: [0.8, 3], size: 0.62, shape: 'pike',
    colors: { back: '#4f6a3a', side: '#a8b86a', belly: '#eef0d6', fin: '#7a8a4a', accent: '#2f3f22' }, pattern: 'chain',
    blurb: 'Skinny cousin of the pike, wrapped in a chain-link pattern.', fight: { ...LAKE_FIGHT, holds: 0.15 },
  },
  {
    id: 'pike', name: 'Northern Pike', rarity: 'uncommon', value: 48, lbs: [3, 16], size: 0.95, shape: 'pike',
    colors: { back: '#3d5a33', side: '#7d9a55', belly: '#eef0cf', fin: '#8a6a3a', accent: '#e8e6b0' }, pattern: 'pike-spots',
    blurb: 'All teeth and ambush. Lurks at the edge of the weeds.', fight: { ...LAKE_FIGHT, holds: 0.35 },
  },
  {
    id: 'smallmouth', name: 'Smallmouth Bass', rarity: 'uncommon', value: 42, lbs: [1, 6], size: 0.62, shape: 'bass',
    colors: { back: '#6b5a2e', side: '#a8884a', belly: '#efe6c4', fin: '#7a6a3a', accent: '#4a3a1a' }, pattern: 'bars',
    blurb: 'Bronze bruiser. Fights twice its weight and loves to jump.', fight: { ...LAKE_FIGHT, doubles: 0.35, runAdd: 0.1 },
  },
  {
    id: 'walleye', name: 'Walleye', rarity: 'rare', value: 72, lbs: [2, 10], size: 0.75, shape: 'perch',
    colors: { back: '#6b6a2e', side: '#c9b45a', belly: '#f2ecd6', fin: '#8a7a3a', accent: '#4a4a1a' }, pattern: 'bars-faint', nightly: true,
    blurb: 'Glassy eyes made for the dark. Bites best at dusk and night.', fight: { ...LAKE_FIGHT, doubles: 0.45 },
  },
  {
    id: 'laketrout', name: 'Lake Trout', rarity: 'rare', value: 85, lbs: [4, 22], size: 0.9, shape: 'trout',
    colors: { back: '#4a5a5f', side: '#8a9a9a', belly: '#f0f0ea', fin: '#c9774a', accent: '#e8ecea' }, pattern: 'pale-spots',
    blurb: 'Cold-water cruiser from the deep. Long runs, deep dives.', fight: { ...LAKE_FIGHT, runAdd: 0.15, holds: 0.15 },
  },
  {
    id: 'tigermuskie', name: 'Tiger Muskie', rarity: 'epic', value: 230, lbs: [10, 30], size: 1.2, shape: 'pike',
    colors: { back: '#4a5a3a', side: '#a9b08a', belly: '#f0eedc', fin: '#a0603a', accent: '#2f3a22' }, pattern: 'tiger',
    blurb: 'Half pike, half muskie, all attitude.', fight: { ...LAKE_FIGHT, holds: 0.45, doubles: 0.2, missMul: 1.75 },
  },
  {
    id: 'sturgeon', name: 'Lake Sturgeon', rarity: 'epic', value: 260, lbs: [20, 70], size: 1.4, shape: 'sturgeon',
    colors: { back: '#5a5248', side: '#8a8274', belly: '#d8d2c2', fin: '#5a5248', accent: '#c9c2b0' }, pattern: 'scutes',
    blurb: 'A living fossil. Slow, heavy and impossibly strong.', fight: { ...LAKE_FIGHT, holds: 0.6, staminaMul: 1.45, missMul: 1.85 },
  },
  {
    id: 'oldmirra', name: 'Old Mirra', rarity: 'legendary', value: 1200, lbs: [45, 72], size: 1.6, shape: 'pike',
    colors: { back: '#24382a', side: '#5f7a4a', belly: '#dcd8b0', fin: '#7a4a2a', accent: '#1a2416' }, pattern: 'tiger',
    blurb: 'Lake legend. Bea swears it once dragged the ferry off course.', fight: { ...LAKE_FIGHT, holds: 0.45, doubles: 0.3, missMul: 1.75 },
  },
];

export const FISH_BY_ID = Object.fromEntries([...POND_FISH, ...LAKE_FISH].map((f) => [f.id, f]));

// out = metres from shore at the bobber. hotspot adds a rare-leaning boost.
export function pickFish(out, lure, hotspot, night = false, rng = Math.random) {
  const outFactor = {
    common: Math.max(0.35, 1.3 - out * 0.022),
    uncommon: 0.7 + Math.min(out, 30) * 0.02,
    rare: Math.max(0, out - 12) * 0.06,
    epic: Math.max(0, out - 20) * 0.045,
    legendary: Math.max(0, out - 38) * 0.09,
  };
  const weights = RARITY_ORDER.map((r) => {
    let w = RARITIES[r].weight * outFactor[r] * (lure.rarityMult?.[r] ?? 1);
    if (hotspot && r !== 'common') w *= 1.8;
    // whiskered bottom-feeders come up to feed after dark
    if (night && (r === 'rare' || r === 'legendary')) w *= 1.7;
    const pool = POND_FISH.filter((f) => f.rarity === r && f.minOut <= out);
    return pool.length ? w : 0;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  let rarity = 'common';
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      rarity = RARITY_ORDER[i];
      break;
    }
  }
  const pool = POND_FISH.filter((f) => f.rarity === rarity && f.minOut <= out);
  const species = pool[Math.floor(rng() * pool.length)] || POND_FISH[0];
  const t = Math.pow(rng(), 1.7);
  const lbs = species.lbs[0] + (species.lbs[1] - species.lbs[0]) * t;
  return { species, lbs: Math.round(lbs * 10) / 10, sizeT: t };
}

export function fishValue(species, sizeT) {
  return Math.round(species.value * (0.8 + sizeT * 0.6));
}
