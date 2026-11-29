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
    blurb: 'Whiskered bottom dweller. Smells dinner from across the pond.',
  },
  {
    id: 'koi', name: 'Runaway Koi', rarity: 'epic', value: 140, lbs: [3, 10], minOut: 22, size: 0.75, shape: 'koi',
    colors: { back: '#ff7a2f', side: '#fff3e6', belly: '#fff8f0', fin: '#ffb37a', accent: '#d9361e' }, pattern: 'koi',
    blurb: "Escaped from somebody's fancy garden. Has no regrets.",
  },
  {
    id: 'whiskers', name: 'Old Whiskers', rarity: 'legendary', value: 480, lbs: [28, 46], minOut: 40, size: 1.5, shape: 'catfish',
    colors: { back: '#2f3a33', side: '#6f7d62', belly: '#d8d6b8', fin: '#3a463c', accent: '#1d241f' }, pattern: 'spots-small',
    blurb: 'Pond legend. Gil swears this one stole his lunch in 1987.',
  },
];

export const FISH_BY_ID = Object.fromEntries(POND_FISH.map((f) => [f.id, f]));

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
