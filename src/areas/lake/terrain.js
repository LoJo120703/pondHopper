import * as THREE from 'three';
import { fbm, smoothstep } from '../../util/noise.js';
import { createTerrainMesh } from '../../world/terrain-mesh.js';
import { WATER_LEVEL } from '../../world/water.js';

// Lake Mirren's shape is built from signed distances (positive = water):
// a big main basin unioned with a weedy bay, minus a rocky headland and islands.

const MAIN = { x: 0, z: -40 };
const BAY = { x: -165, z: 10, r: 58 };
export const POINT = { ax: 152, az: -30, bx: 86, bz: -21, r: 12 }; // rocky headland
export const CAMP = { x: 0, z: 30, r: 19 }; // the island you arrive on
export const ISLETS = [
  { x: -72, z: -92, r: 8 },
  { x: 62, z: -112, r: 6 },
  { x: -48, z: 44, r: 4.5 },
];
// Deep channel trench, as a polyline through the north of the lake.
export const CHANNEL = [
  [-28, -22],
  [6, -78],
  [12, -108],
  [38, -150],
];
export const DEEPEST = { x: 10, z: -102 };

function mainRadius(th) {
  return 142 + 14 * Math.sin(2 * th + 0.4) + 9 * Math.sin(3 * th + 1.7) + 5 * Math.sin(5 * th + 0.2) + 3 * Math.sin(7 * th + 2.3);
}

function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

export function channelDist(x, z) {
  let d = Infinity;
  for (let i = 0; i < CHANNEL.length - 1; i++) d = Math.min(d, segDist(x, z, CHANNEL[i][0], CHANNEL[i][1], CHANNEL[i + 1][0], CHANNEL[i + 1][1]));
  return d;
}

export function pointDist(x, z) {
  return segDist(x, z, POINT.ax, POINT.az, POINT.bx, POINT.bz);
}

function islandEdge(x, z, isl, wobble) {
  const th = Math.atan2(z - isl.z, x - isl.x);
  const r = isl.r * (1 + wobble * (0.12 * Math.sin(3 * th + isl.x) + 0.07 * Math.sin(5 * th + isl.z)));
  return Math.hypot(x - isl.x, z - isl.z) - r;
}

// Approximate metres from the shoreline: positive in the water, negative on land.
export function shoreDistance(x, z) {
  const rm = Math.hypot(x - MAIN.x, z - MAIN.z);
  const dMain = mainRadius(Math.atan2(z - MAIN.z, x - MAIN.x)) - rm;
  const thb = Math.atan2(z - BAY.z, x - BAY.x);
  const dBay = BAY.r + 6 * Math.sin(3 * thb + 1) + 3 * Math.sin(5 * thb) - Math.hypot(x - BAY.x, z - BAY.z);
  let d = Math.max(dMain, dBay);
  d = Math.min(d, pointDist(x, z) - POINT.r);
  d = Math.min(d, islandEdge(x, z, CAMP, 1));
  for (const isl of ISLETS) d = Math.min(d, islandEdge(x, z, isl, 1));
  return d;
}

export function inBay(x, z) {
  return Math.hypot(x - BAY.x, z - BAY.z) < BAY.r + 4 && x < -105;
}

const LAND_BASE = 0.3;

export function heightAt(x, z) {
  const d = shoreDistance(x, z);
  if (d >= 0) {
    // underwater: gentle shelf, then a basin; the bay stays shallow, the
    // headland drops off fast, and the channel trench cuts deep
    const nearPoint = 1 - smoothstep(14, 40, pointDist(x, z));
    const shelf = 0.9 * smoothstep(0, 4 - nearPoint * 2.5, d);
    let basin = 6.5 * Math.pow(smoothstep(3, 46 - nearPoint * 30, d), 1.05);
    const bay = smoothstep(BAY.r + 10, BAY.r - 10, Math.hypot(x - BAY.x, z - BAY.z));
    basin = basin * (1 - bay) + 1.6 * smoothstep(2, 14, d) * bay;
    const ch = 1 - smoothstep(5, 24, channelDist(x, z));
    const deepest = 1 - smoothstep(4, 26, Math.hypot(x - DEEPEST.x, z - DEEPEST.z));
    const trench = (8 * ch + 2.5 * deepest) * smoothstep(6, 26, d);
    const bumps = (fbm(x * 0.06 + 11, z * 0.06 - 4, 3) - 0.5) * 1.4 * smoothstep(5, 22, d);
    return LAND_BASE - shelf - basin - trench + bumps;
  }
  const out = -d;
  const slope = out * 0.06;
  // mountains rise well back from the water
  const hills = Math.pow(fbm(x * 0.008 + 3.7, z * 0.008 - 1.3, 4), 1.4) * 70 * smoothstep(18, 150, out);
  const lumps = (fbm(x * 0.09, z * 0.09, 3) - 0.5) * 0.8 * smoothstep(2, 10, out);
  // a craggy rise along the rocky headland
  const crag = 3.5 * (1 - smoothstep(0, POINT.r, pointDist(x, z))) * (0.75 + fbm(x * 0.3, z * 0.3, 2) * 0.5);
  // camp island is flat and grassy, with a soft hump in the middle
  const camp = Math.hypot(x - CAMP.x, z - CAMP.z) < CAMP.r + 3;
  if (camp) return LAND_BASE + Math.min(out, 10) * 0.07 + lumps * 0.25;
  return LAND_BASE + slope + hills + lumps + crag;
}

export function waterDepthAt(x, z) {
  return WATER_LEVEL - heightAt(x, z);
}

const C = {
  deep: new THREE.Color('#34503f'),
  mud: new THREE.Color('#66704a'),
  wetSand: new THREE.Color('#b29a68'),
  sand: new THREE.Color('#ddc791'),
  pebble: new THREE.Color('#a8a090'),
  grassA: new THREE.Color('#86b85e'),
  grassB: new THREE.Color('#5f9a4d'),
  grassC: new THREE.Color('#a8c972'),
  forest: new THREE.Color('#4d7d43'),
  rock: new THREE.Color('#8c8a84'),
  rockDark: new THREE.Color('#6d6b66'),
  alpine: new THREE.Color('#7e8f6a'),
  weed: new THREE.Color('#4f6a33'),
  dirt: new THREE.Color('#b9946a'),
};
const _c = new THREE.Color();

export function colorAt(x, z, h, out) {
  const d = shoreDistance(x, z);
  const n1 = fbm(x * 0.04, z * 0.04, 3);
  const n2 = fbm(x * 0.3 + 5, z * 0.3 - 2, 2);
  const rocky = 1 - smoothstep(POINT.r - 2, POINT.r + 22, pointDist(x, z));
  if (d > 0.9) {
    out.copy(C.wetSand).lerp(C.mud, smoothstep(0.9, 4, d)).lerp(C.deep, smoothstep(5, 26, d));
    if (inBay(x, z)) out.lerp(C.weed, 0.55 * smoothstep(1, 4, d));
    out.lerp(C.rockDark, rocky * 0.6);
    return out;
  }
  out.copy(C.grassB).lerp(C.grassA, smoothstep(0.35, 0.6, n1)).lerp(C.grassC, smoothstep(0.62, 0.8, n2) * 0.5);
  out.lerp(C.forest, smoothstep(10, 40, -d) * 0.6);
  // high slopes turn alpine, then bare rock
  out.lerp(C.alpine, smoothstep(14, 34, h) * 0.8);
  out.lerp(C.rock, smoothstep(30, 55, h) * (0.5 + n2 * 0.5));
  out.lerp(rocky > 0.5 ? C.rock : C.pebble, rocky * (0.55 + n2 * 0.4));
  // beaches: sandy on the camp island, pebbly elsewhere
  const camp = Math.hypot(x - CAMP.x, z - CAMP.z) < CAMP.r + 4;
  const beach = 1 - smoothstep(-0.4 + n2 * 0.6, (camp ? 2.6 : 1.6) + n2 * 1.2, -d);
  out.lerp(camp ? C.sand : _c.copy(C.sand).lerp(C.pebble, 0.5), beach);
  if (d > 0) out.lerp(C.wetSand, smoothstep(0, 0.9, d));
  // worn paths on the camp island
  if (camp) {
    // dock head -> crossroads -> marina, plus a spur to the campfire
    const onPath = (Math.abs(x - 2) < 1.1 && z > 12 && z < 29.6) || (Math.abs(z - 29) < 1.1 && x > -3 && x < 7);
    if (onPath) out.lerp(_c.copy(C.dirt).lerp(C.wetSand, n2 * 0.4), 0.7);
    const fire = 1 - smoothstep(2, 4.5, Math.hypot(x + 5, z - 33));
    if (fire > 0) out.lerp(C.dirt, fire * 0.8);
  }
  return out;
}

export function createTerrain() {
  return createTerrainMesh({ heightAt, colorAt, center: [-30, -40], spacing: 1.25, denseRadius: 235, outerRadius: 760, growth: 0.07, segments: 680 });
}
