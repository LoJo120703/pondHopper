import { heightAt, waterDepthAt, wadeSpotAt, WADE_SPOTS } from './terrain.js';
import { makeStair, stairY } from '../../world/stairs.js';

// Wren's mill on the west bank of the mill pool. Heading h faces (sin h, 0, cos h):
// PI/2 = east (toward the river), PI = north (upstream).
export const DECK_Y = 0.95;
export const MILL_ZONE = { x: -36, z: 4, r: 21 }; // where you can walk on the mill bank
export const DOCK = { minX: -25.6, maxX: -18.8, minZ: 2.8, maxZ: 5.2 };
export const PLATFORM = { minX: -18.8, maxX: -14.8, minZ: 0.6, maxZ: 7.4 };
export const SHACK = { x: -37, z: 9, w: 5.2, d: 4.4, rotY: Math.PI / 2 };
export const SHOP_SPOT = { x: SHACK.x + SHACK.d / 2 + 1.4, z: SHACK.z };
export const MILLHOUSE = { x: -26, z: -9, w: 7, d: 8 }; // w along x, d along z
export const WHEEL = { x: -19.7, z: -9, r: 3.1, axleY: 2.5 };
export const SPAWN = { x: -31, z: 5.5, heading: Math.PI / 2 };
export const BOAT_MOOR = { x: -16.8, z: PLATFORM.maxZ + 1.35, heading: Math.PI / 2 };
export const LANTERN = { x: -26.4, z: 6 };
export const BENCH = { x: -30, z: 12.5, rotY: Math.PI / 2 };
export const WOODPILE = { x: -31, z: -13 };

// the dock overlaps the platform so there's no unwalkable seam where they join
const deckRects = [
  { minX: DOCK.minX, maxX: DOCK.maxX + 0.6, minZ: DOCK.minZ + 0.2, maxZ: DOCK.maxZ - 0.2 },
  { minX: PLATFORM.minX + 0.2, maxX: PLATFORM.maxX - 0.25, minZ: PLATFORM.minZ + 0.25, maxZ: PLATFORM.maxZ - 0.25 },
];

export const OBSTACLES = [
  { minX: SHACK.x - SHACK.d / 2 - 0.9, maxX: SHACK.x + SHACK.d / 2 + 0.7, minZ: SHACK.z - SHACK.w / 2 - 0.4, maxZ: SHACK.z + SHACK.w / 2 + 0.9 },
  { minX: MILLHOUSE.x - MILLHOUSE.w / 2 - 0.3, maxX: MILLHOUSE.x + MILLHOUSE.w / 2 + 0.3, minZ: MILLHOUSE.z - MILLHOUSE.d / 2 - 0.3, maxZ: MILLHOUSE.z + MILLHOUSE.d / 2 + 0.3 },
  { kind: 'circle', x: LANTERN.x, z: LANTERN.z, r: 0.3 },
  { kind: 'circle', x: BENCH.x, z: BENCH.z, r: 1.1 },
  { kind: 'circle', x: WOODPILE.x, z: WOODPILE.z, r: 1.3 },
];

const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

// steps from the land end of the dock down onto the bank
export const STAIRS = [makeStair({ along: 'x', dir: -1, start: DOCK.minX, across: [DOCK.minZ + 0.1, DOCK.maxZ - 0.1], deckY: DECK_Y, ground: heightAt })];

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

export const MAX_WADE = 0.62;

// on foot: the mill bank, the dock, and the gravel bars (knee-deep at most)
// Outside the walkable zone (dry land you just aren't allowed onto, as
// opposed to water or a prop). The player slows near it and gets a hint.
export function pastWalkEdge(x, z) {
  return !onDeck(x, z) && Math.hypot(x - MILL_ZONE.x, z - MILL_ZONE.z) >= MILL_ZONE.r && !wadeSpotAt(x, z, 6) && heightAt(x, z) > 0.15;
}
export const WALK_EDGE_LINE = 'Too steep and overgrown to get through there.';

export function walkable(x, z) {
  if (onDeck(x, z)) return true;
  const h = heightAt(x, z);
  if (Math.hypot(x - MILL_ZONE.x, z - MILL_ZONE.z) < MILL_ZONE.r) return h > 0.15 && !blocked(x, z);
  if (wadeSpotAt(x, z, 6)) return h > -MAX_WADE && h < 2.2;
  return false;
}

export function wading(x, z) {
  return !onDeck(x, z) && waterDepthAt(x, z) > 0.05;
}

export function groundY(x, z) {
  const s = stairY(STAIRS, x, z);
  if (s !== null) return s;
  return onDeck(x, z) ? DECK_Y : heightAt(x, z);
}

// Where you'd hop out of a boat at (x, z): the nearest wadeable spot on a bar.
export function wadeLanding(x, z) {
  const w = wadeSpotAt(x, z, 9);
  if (!w) return null;
  let best = null, bd = Infinity;
  for (let a = 0; a < 24; a++) {
    for (const r of [1.4, 2.2, 3.2, 4.4]) {
      const px = x + Math.cos((a / 24) * Math.PI * 2) * r, pz = z + Math.sin((a / 24) * Math.PI * 2) * r;
      if (!wadeSpotAt(px, pz, 6)) continue;
      const d = waterDepthAt(px, pz);
      if (d > 0.5 || d < -0.4) continue;
      if (r < bd) {
        bd = r;
        best = { x: px, z: pz, spot: w };
      }
    }
  }
  return best;
}

export const DOCK_SOLIDS = [
  { minX: DOCK.minX, maxX: DOCK.maxX + 0.1, minZ: DOCK.minZ - 0.15, maxZ: DOCK.maxZ + 0.15 },
  { minX: PLATFORM.minX - 0.15, maxX: PLATFORM.maxX + 0.15, minZ: PLATFORM.minZ - 0.15, maxZ: PLATFORM.maxZ + 0.15 },
  { minX: WHEEL.x - 1.4, maxX: WHEEL.x + 1.4, minZ: WHEEL.z - WHEEL.r - 0.4, maxZ: WHEEL.z + WHEEL.r + 0.4 },
];

export const DECK_STEP_RECTS = [
  { minX: DOCK.minX + 1.2, maxX: DOCK.maxX, minZ: DOCK.minZ + 0.35, maxZ: DOCK.maxZ - 0.35, y: DECK_Y },
  { minX: PLATFORM.minX + 0.4, maxX: PLATFORM.maxX - 0.4, minZ: PLATFORM.minZ + 0.4, maxZ: PLATFORM.maxZ - 0.4, y: DECK_Y },
];

export { WADE_SPOTS };
