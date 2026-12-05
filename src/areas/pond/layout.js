import { SHORE_Z, heightAt } from './terrain.js';
import { makeStair, stairY } from '../../world/stairs.js';

// Where the hand-placed set pieces live. Heading convention used everywhere:
// heading h faces the direction (sin h, 0, cos h), so h = PI faces north (-z),
// out over the pond.
export const DECK_Y = 0.95;
export const DOCK = { x: 0, width: 2.6, zLand: SHORE_Z + 3.4, zEnd: SHORE_Z - 15 };
export const PLATFORM = { width: 7, zMin: SHORE_Z - 20.5, zMax: SHORE_Z - 15 };
export const SHACK = { x: 7.8, z: SHORE_Z + 8.5, w: 5.2, d: 4.4, rotY: -Math.PI / 2 };
export const SHOP_SPOT = { x: SHACK.x - SHACK.d / 2 - 1.4, z: SHACK.z };
export const SPAWN = { x: -0.8, z: SHORE_Z + 6, heading: Math.PI };
export const BOAT_MOOR = { x: PLATFORM.width / 2 + 1.05, z: SHORE_Z - 18.2, heading: Math.PI };
export const BOARD_SPOT = { x: PLATFORM.width / 2 - 0.45, z: BOAT_MOOR.z };

const deckRects = [
  { minX: -DOCK.width / 2 + 0.2, maxX: DOCK.width / 2 - 0.2, minZ: DOCK.zEnd - 0.1, maxZ: DOCK.zLand + 0.4 },
  { minX: -PLATFORM.width / 2 + 0.25, maxX: PLATFORM.width / 2 - 0.25, minZ: PLATFORM.zMin + 0.25, maxZ: PLATFORM.zMax },
];
const landRect = { minX: -8, maxX: 14, minZ: SHORE_Z - 2, maxZ: SHORE_Z + 17 };

// Things you bump into while walking around the clearing.
export const OBSTACLES = [
  { minX: SHACK.x - SHACK.d / 2 - 0.75, maxX: SHACK.x + SHACK.d / 2 + 0.4, minZ: SHACK.z - SHACK.w / 2 - 0.4, maxZ: SHACK.z + SHACK.w / 2 + 0.9 },
  { kind: 'circle', x: -2.2, z: SHORE_Z + 4.5, r: 0.45 }, // lantern post
  { minX: -6.2, maxX: -3.8, minZ: SHORE_Z + 9.2, maxZ: SHORE_Z + 10.4 }, // bench
];

const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

// steps from the end of the dock down onto the grass
export const STAIRS = [makeStair({ along: 'z', dir: 1, start: DOCK.zLand, across: [DOCK.x - DOCK.width / 2 + 0.15, DOCK.x + DOCK.width / 2 - 0.15], deckY: DECK_Y, ground: heightAt })];

export function onDeck(x, z) {
  return deckRects.some((r) => inRect(r, x, z));
}

export function blocked(x, z, radius = 0.3) {
  for (const o of OBSTACLES) {
    if (o.kind === 'circle') {
      if (Math.hypot(x - o.x, z - o.z) < o.r + radius) return true;
    } else if (x > o.minX - radius && x < o.maxX + radius && z > o.minZ - radius && z < o.maxZ + radius) {
      return true;
    }
  }
  return false;
}

// Outside the walkable zone (dry land you just aren't allowed onto, as
// opposed to water or a prop). The player slows near it and gets a hint.
export function pastWalkEdge(x, z) {
  return !onDeck(x, z) && !inRect(landRect, x, z) && heightAt(x, z) >= 0.22;
}
export const WALK_EDGE_LINE = 'The brush is too thick to push through that way.';

export function walkable(x, z) {
  if (onDeck(x, z)) return true;
  if (!inRect(landRect, x, z)) return false;
  if (heightAt(x, z) < 0.22) return false;
  return !blocked(x, z);
}

export function groundY(x, z) {
  const s = stairY(STAIRS, x, z);
  if (s !== null) return s;
  return onDeck(x, z) ? DECK_Y : heightAt(x, z);
}

// Dock footprint for boat collisions (slightly padded).
export const DOCK_SOLIDS = [
  { minX: -DOCK.width / 2 - 0.15, maxX: DOCK.width / 2 + 0.15, minZ: DOCK.zEnd, maxZ: DOCK.zLand + 2 },
  { minX: -PLATFORM.width / 2 - 0.15, maxX: PLATFORM.width / 2 + 0.15, minZ: PLATFORM.zMin - 0.15, maxZ: PLATFORM.zMax },
];
