import { heightAt, CAMP } from './terrain.js';
import { makeStair, stairY } from '../../world/stairs.js';

// Camp island set pieces. Heading h faces (sin h, 0, cos h): PI = north.
export const DECK_Y = 0.95;
export const DOCK = { x: 2, width: 2.4, zLand: 15, zEnd: -2 };
export const PLATFORM = { x: 2, width: 5, zMin: -6.5, zMax: -2 };
export const SHACK = { x: 9, z: 29, w: 5.2, d: 4.4, rotY: -Math.PI / 2 };
export const SHOP_SPOT = { x: SHACK.x - SHACK.d / 2 - 1.4, z: SHACK.z };
export const SPAWN = { x: 2, z: 22, heading: Math.PI };
// far enough off the platform for the widest hull (bass boat)
export const BOAT_MOOR = { x: PLATFORM.x + PLATFORM.width / 2 + 1.25, z: -4.2, heading: Math.PI };
export const FIRE = { x: -5, z: 33 };
export const TENT = { x: -9.5, z: 40, rotY: 2.4 };
export const TABLE = { x: -1, z: 39.5, rotY: 0.3 };
export const FLAG = { x: -11, z: 24 };
export const LANTERN = { x: 0.2, z: 16.5 };
export const SIGN = { x: -1.6, z: 18 }; // "Lake Mirren" welcome sign by the dock

const deckRects = [
  { minX: DOCK.x - DOCK.width / 2 + 0.2, maxX: DOCK.x + DOCK.width / 2 - 0.2, minZ: DOCK.zEnd - 0.1, maxZ: DOCK.zLand + 0.4 },
  { minX: PLATFORM.x - PLATFORM.width / 2 + 0.25, maxX: PLATFORM.x + PLATFORM.width / 2 - 0.25, minZ: PLATFORM.zMin + 0.25, maxZ: PLATFORM.zMax },
];

export const OBSTACLES = [
  { minX: SHACK.x - SHACK.d / 2 - 0.75, maxX: SHACK.x + SHACK.d / 2 + 0.6, minZ: SHACK.z - SHACK.w / 2 - 0.4, maxZ: SHACK.z + SHACK.w / 2 + 0.9 },
  { kind: 'circle', x: FIRE.x, z: FIRE.z, r: 1.3 },
  { kind: 'circle', x: TENT.x, z: TENT.z, r: 2.0 },
  { kind: 'circle', x: TABLE.x, z: TABLE.z, r: 1.3 },
  { kind: 'circle', x: FLAG.x, z: FLAG.z, r: 0.3 },
  { kind: 'circle', x: LANTERN.x, z: LANTERN.z, r: 0.3 },
];

const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

// steps from the end of the dock down onto the beach
export const STAIRS = [makeStair({ along: 'z', dir: 1, start: DOCK.zLand, across: [DOCK.x - DOCK.width / 2 + 0.1, DOCK.x + DOCK.width / 2 - 0.1], deckY: DECK_Y, ground: heightAt })];

export function onDeck(x, z) {
  return deckRects.some((r) => inRect(r, x, z));
}

function blocked(x, z, radius = 0.3) {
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
  return !onDeck(x, z) && Math.hypot(x - CAMP.x, z - CAMP.z) > CAMP.r + 4 && heightAt(x, z) >= 0.22;
}
export const WALK_EDGE_LINE = "That's the edge of camp. The rest of the island is all thicket.";

export function walkable(x, z) {
  if (onDeck(x, z)) return true;
  if (Math.hypot(x - CAMP.x, z - CAMP.z) > CAMP.r + 4) return false;
  if (heightAt(x, z) < 0.22) return false;
  return !blocked(x, z);
}

export function groundY(x, z) {
  const s = stairY(STAIRS, x, z);
  if (s !== null) return s;
  return onDeck(x, z) ? DECK_Y : heightAt(x, z);
}

export const DOCK_SOLIDS = [
  { minX: DOCK.x - DOCK.width / 2 - 0.15, maxX: DOCK.x + DOCK.width / 2 + 0.15, minZ: DOCK.zEnd, maxZ: DOCK.zLand + 2 },
  { minX: PLATFORM.x - PLATFORM.width / 2 - 0.15, maxX: PLATFORM.x + PLATFORM.width / 2 + 0.15, minZ: PLATFORM.zMin - 0.15, maxZ: PLATFORM.zMax },
];

export const DECK_STEP_RECTS = [
  { minX: DOCK.x - DOCK.width / 2 + 0.35, maxX: DOCK.x + DOCK.width / 2 - 0.35, minZ: DOCK.zEnd, maxZ: 10, y: DECK_Y },
  { minX: PLATFORM.x - PLATFORM.width / 2 + 0.4, maxX: PLATFORM.x + PLATFORM.width / 2 - 0.4, minZ: PLATFORM.zMin + 0.4, maxZ: PLATFORM.zMax - 0.2, y: DECK_Y },
];
