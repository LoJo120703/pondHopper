import { baseHeight, waterDepthAt, HAMMOCK } from './terrain.js';
import { makeStair, stairY } from '../../world/stairs.js';

// Dot's Fish Camp stands on stilts on the west bank of Camp Creek, right where
// it opens onto the flats. A boardwalk runs back across the marsh to the
// hammock, and a float dock holds the boats.
// Heading h faces (sin h, 0, cos h): 0 = south, toward the flats.
export const DECK_Y = 1.75; // stilt deck height above mean water
export const FLOAT_Y = 0.36; // the float dock rides on the water
export const DECK = { minX: -8, maxX: 1, minZ: 26.5, maxZ: 39 };
export const GANGWAY = { minX: 1, maxX: 4.2, minZ: 31.8, maxZ: 33.6 };
export const FLOAT = { minX: 4.2, maxX: 11, minZ: 31.4, maxZ: 34 };
export const BOARDWALK = { minX: -31, maxX: -8, minZ: 35.2, maxZ: 37 };
export const SHACK = { x: -3.2, z: 30, w: 5.2, d: 4.4, rotY: 0 };
export const SHOP_SPOT = { x: SHACK.x, z: SHACK.z + SHACK.d / 2 + 1.4 };
export const SPAWN = { x: -1.5, z: 36.5, heading: 0 };
// off the end of the fuel float, bow pointing north up Oyster Pass toward the
// open bay, so you can idle straight out instead of turning in the narrow creek
export const BOAT_MOOR = { x: FLOAT.maxX + 1.6, z: (FLOAT.minZ + FLOAT.maxZ) / 2, heading: 0 };
export const FUEL = { x: 10.2, z: 32 };
// the DOT'S FISH CAMP sign, where the boardwalk meets the hammock, facing the camp
export const CAMP_SIGN = { x: BOARDWALK.minX - 1.6, z: BOARDWALK.minZ - 1.5 };
export const BENCH = { x: -6.2, z: 37.8 };
export const TRAPS = { x: -6.8, z: 33.4 };
export { HAMMOCK };

// steps off the end of the boardwalk down onto the hammock
export const STAIRS = [makeStair({ along: 'x', dir: -1, start: BOARDWALK.minX, across: [BOARDWALK.minZ, BOARDWALK.maxZ], deckY: DECK_Y, ground: baseHeight, depth: 0.42 })];

const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

const DECKS = [
  { ...DECK, kind: 'deck' },
  { ...BOARDWALK, maxX: BOARDWALK.maxX + 0.4, kind: 'deck' },
  { ...GANGWAY, kind: 'gangway' },
  { ...FLOAT, kind: 'float' },
];

export function onDeck(x, z) {
  return DECKS.some((r) => inRect(r, x, z));
}

const OBSTACLES = [
  { minX: SHACK.x - SHACK.w / 2 - 0.2, maxX: SHACK.x + SHACK.w / 2 + 0.2, minZ: SHACK.z - SHACK.d / 2 - 0.3, maxZ: SHACK.z + SHACK.d / 2 + 0.55 },
  { kind: 'circle', x: FUEL.x, z: FUEL.z, r: 0.5 },
  { kind: 'circle', x: BENCH.x, z: BENCH.z, r: 0.7 },
  { kind: 'circle', x: TRAPS.x, z: TRAPS.z, r: 0.9 },
];

function blocked(x, z, radius = 0.3) {
  for (const o of OBSTACLES) {
    if (o.kind === 'circle') {
      if (Math.hypot(x - o.x, z - o.z) < o.r + radius) return true;
    } else if (x > o.minX - radius && x < o.maxX + radius && z > o.minZ - radius && z < o.maxZ + radius) return true;
  }
  return false;
}

// on foot: the camp deck, the boardwalk, the float dock and the hammock
// Outside the walkable zone (dry land you just aren't allowed onto, as
// opposed to water or a prop). The player slows near it and gets a hint.
export function pastWalkEdge(x, z) {
  return !onDeck(x, z) && Math.hypot(x - HAMMOCK.x, z - HAMMOCK.z) >= HAMMOCK.r - 1.5 && baseHeight(x, z) > 0;
}
export const WALK_EDGE_LINE = "Nothin' out there but sucking marsh mud. Stay on the boards, hon.";

export function walkable(x, z) {
  if (onDeck(x, z)) return !blocked(x, z);
  if (Math.hypot(x - HAMMOCK.x, z - HAMMOCK.z) < HAMMOCK.r - 1.5) return baseHeight(x, z) > 0.45;
  return false;
}

export function wading() {
  return false;
}

export function groundY(x, z) {
  const s = stairY(STAIRS, x, z);
  if (s !== null) return s;
  if (inRect(FLOAT, x, z)) return FLOAT_Y;
  if (inRect(GANGWAY, x, z)) {
    const k = (x - GANGWAY.minX) / (GANGWAY.maxX - GANGWAY.minX);
    return DECK_Y + (FLOAT_Y - DECK_Y) * k;
  }
  if (inRect(DECK, x, z) || inRect(BOARDWALK, x, z) || (x > BOARDWALK.maxX - 0.1 && x < BOARDWALK.maxX + 0.5 && z > BOARDWALK.minZ && z < BOARDWALK.maxZ)) return DECK_Y;
  return baseHeight(x, z);
}

// boats bump into the stilts and the float
export const DOCK_SOLIDS = [
  { minX: FLOAT.minX - 0.1, maxX: FLOAT.maxX + 0.15, minZ: FLOAT.minZ - 0.15, maxZ: FLOAT.maxZ + 0.15 },
  { minX: DECK.minX, maxX: DECK.maxX + 0.2, minZ: DECK.minZ, maxZ: DECK.maxZ + 0.2 },
];

// where you step off a boat (only the float: the deck is too high)
export const DECK_STEP_RECTS = [
  { minX: FLOAT.minX + 0.4, maxX: FLOAT.maxX - 0.4, minZ: FLOAT.minZ + 0.4, maxZ: FLOAT.maxZ - 0.4, y: FLOAT_Y },
];

export { waterDepthAt };
