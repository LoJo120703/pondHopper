import * as THREE from 'three';
import { fbm, smoothstep, mulberry32 } from '../../util/noise.js';
import { createGridTerrainMesh } from '../../world/terrain-mesh.js';
import { WATER_LEVEL } from '../../world/water.js';

// Bramble River runs from a waterfall in the north (upstream, -z) down past
// the mill to the south (+z). Control points go downstream -> upstream:
// [x, z, half-width, bed depth, current m/s].
const CTRL = [
  [24, 178, 14, 0.0, 0.6], // fades into the shallows past the bridge
  [18, 130, 18, 2.2, 0.8],
  [4, 72, 20, 3.0, 0.6], // under the covered bridge
  [-4, 20, 24, 4.2, 0.35], // mill pool
  [4, -30, 20, 3.2, 0.6],
  [26, -80, 16, 2.1, 1.1],
  [46, -122, 15, 1.7, 1.3], // gravel bar on the inside of this bend
  [40, -170, 15, 3.0, 1.1], // deep run
  [12, -212, 14, 2.8, 1.3],
  [-12, -246, 10, 1.15, 2.9], // rapids
  [-8, -280, 9, 1.05, 3.3],
  [8, -316, 12, 2.2, 1.6], // riffle below the rapids
  [6, -360, 16, 3.4, 0.8],
  [-2, -404, 30, 6.5, 0.3], // canyon pool
  [-6, -442, 10, 2.4, 0.6], // plunge under the falls
];

export const MILL = { x: -41, z: 10, r: 24 }; // flat bank the mill sits on
export const FALLS = { x: -6, z: -452, top: 15, width: 13 };
export const BRIDGE_Z = 72;
export const RAPIDS = { z0: -232, z1: -296 };

// Wade spots: gravel bars you can stand on knee-deep.
export const WADE_SPOTS = [
  { id: 'lowerbar', name: 'Gravel Bar', x: 32, z: -124, r: 12 },
  { id: 'riffle', name: 'Middle Riffle', x: 9, z: -302, r: 9 },
  { id: 'canyonbar', name: 'Canyon Pool', x: 22, z: -392, r: 13 },
];

// ---------- centreline ----------
const N = 520;
const PX = new Float32Array(N), PZ = new Float32Array(N), HW = new Float32Array(N), DEP = new Float32Array(N), SPD = new Float32Array(N);
const FX = new Float32Array(N), FZ = new Float32Array(N);
(() => {
  const curve = new THREE.CatmullRomCurve3(CTRL.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const p = curve.getPointAt(u);
    PX[i] = p.x;
    PZ[i] = p.z;
    // attributes follow the control point spacing in parameter space
    const f = u * (CTRL.length - 1);
    const a = Math.min(CTRL.length - 2, Math.floor(f)), k = f - a;
    const s = k * k * (3 - 2 * k);
    HW[i] = CTRL[a][2] + (CTRL[a + 1][2] - CTRL[a][2]) * s;
    DEP[i] = CTRL[a][3] + (CTRL[a + 1][3] - CTRL[a][3]) * s;
    SPD[i] = CTRL[a][4] + (CTRL[a + 1][4] - CTRL[a][4]) * s;
  }
  // flow points downstream, i.e. toward lower indices
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
    const dx = PX[a] - PX[b], dz = PZ[a] - PZ[b];
    const l = Math.hypot(dx, dz) || 1;
    FX[i] = dx / l;
    FZ[i] = dz / l;
  }
})();

// spatial buckets of nearby segments so queries stay cheap
const CELL = 12, GX0 = -260, GZ0 = -560, GW = 50, GH = 70, REACH = 75;
const grid = Array.from({ length: GW * GH }, () => []);
for (let i = 0; i < N - 1; i++) {
  const minX = Math.min(PX[i], PX[i + 1]) - REACH, maxX = Math.max(PX[i], PX[i + 1]) + REACH;
  const minZ = Math.min(PZ[i], PZ[i + 1]) - REACH, maxZ = Math.max(PZ[i], PZ[i + 1]) + REACH;
  for (let cz = Math.max(0, Math.floor((minZ - GZ0) / CELL)); cz <= Math.min(GH - 1, Math.floor((maxZ - GZ0) / CELL)); cz++) {
    for (let cx = Math.max(0, Math.floor((minX - GX0) / CELL)); cx <= Math.min(GW - 1, Math.floor((maxX - GX0) / CELL)); cx++) grid[cz * GW + cx].push(i);
  }
}
const COARSE = [];
for (let i = 0; i < N - 1; i += 6) COARSE.push(i);

const Q = { shore: 0, lat: 0, d: 0, hw: 0, dep: 0, spd: 0, fx: 0, fz: 1, t: 0 };
// Nearest point on the centreline. Fills and returns the shared Q object.
export function river(x, z) {
  const cx = Math.floor((x - GX0) / CELL), cz = Math.floor((z - GZ0) / CELL);
  const list = cx >= 0 && cz >= 0 && cx < GW && cz < GH && grid[cz * GW + cx].length ? grid[cz * GW + cx] : COARSE;
  let best = Infinity, bi = 0, bt = 0;
  for (let n = 0; n < list.length; n++) {
    const i = list[n];
    const ax = PX[i], az = PZ[i], vx = PX[i + 1] - ax, vz = PZ[i + 1] - az;
    let t = ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (ax + vx * t), dz = z - (az + vz * t);
    const d = dx * dx + dz * dz;
    if (d < best) {
      best = d;
      bi = i;
      bt = t;
    }
  }
  const i = bi, t = bt, j = i + 1;
  Q.d = Math.sqrt(best);
  Q.hw = HW[i] + (HW[j] - HW[i]) * t;
  Q.dep = DEP[i] + (DEP[j] - DEP[i]) * t;
  Q.spd = SPD[i] + (SPD[j] - SPD[i]) * t;
  Q.fx = FX[i] + (FX[j] - FX[i]) * t;
  Q.fz = FZ[i] + (FZ[j] - FZ[i]) * t;
  Q.t = (i + t) / (N - 1);
  // the ends of the river close off with rounded caps
  Q.shore = Q.hw - Q.d;
  // signed lateral offset: + is river-right looking downstream
  const ax = PX[i] + (PX[j] - PX[i]) * t, az = PZ[i] + (PZ[j] - PZ[i]) * t;
  Q.lat = (x - ax) * -Q.fz + (z - az) * Q.fx;
  return Q;
}

// ---------- rapids boulders ----------
// Rocks poke out of the rapids along the sides, leaving a wide, gently bending
// tongue of deep water down the middle that any boat can run.
export const BOULDERS = [];
(() => {
  const rng = mulberry32(77);
  for (let i = 0; i < N; i++) {
    const z = PZ[i];
    if (z > RAPIDS.z0 + 6 || z < RAPIDS.z1 - 4) continue;
    const lane = Math.sin(i * 0.045) * HW[i] * 0.18;
    for (let k = 0; k < 2; k++) {
      if (rng() > 0.7) continue;
      const lat = (rng() * 2 - 1) * HW[i] * 0.85;
      if (Math.abs(lat - lane) < 6.2) continue;
      const nx = -FZ[i], nz = FX[i];
      const bx = PX[i] + nx * lat, bz = PZ[i] + nz * lat;
      // keep the tail of the rapids by the riffle bar open
      if (WADE_SPOTS.some((w) => Math.hypot(bx - w.x, bz - w.z) < w.r + 9)) continue;
      BOULDERS.push({ x: bx, z: bz, r: 0.9 + rng() * 1.1 });
    }
  }
  // a few landmark rocks elsewhere in the shallows
  for (const [x, z, r] of [[52, -112, 1.4], [27, -140, 0.9], [-14, -400, 1.6], [24, -380, 1.1], [14, -322, 1.2]]) BOULDERS.push({ x, z, r });
})();

function boulderLift(x, z) {
  let lift = 0;
  for (const b of BOULDERS) {
    const dx = x - b.x, dz = z - b.z;
    if (Math.abs(dx) > b.r * 1.3 || Math.abs(dz) > b.r * 1.3) continue;
    const k = 1 - Math.hypot(dx, dz) / (b.r * 1.25);
    if (k > 0) lift = Math.max(lift, k);
  }
  return lift;
}

export function wadeSpotAt(x, z, pad = 0) {
  for (const w of WADE_SPOTS) if (Math.hypot(x - w.x, z - w.z) < w.r + pad) return w;
  return null;
}

// ---------- height ----------
const LAND_BASE = 0.35;

export function heightAt(x, z) {
  return heightFromQ(x, z, river(x, z));
}

function heightFromQ(x, z, q) {
  const shore = q.shore;
  let h;
  if (shore >= 0) {
    const across = Math.pow(smoothstep(0.5, q.hw * 0.75, shore), 0.9);
    h = LAND_BASE - 0.8 * smoothstep(0, 1.4, shore) - q.dep * across;
    h += (fbm(x * 0.15 + 3, z * 0.15, 2) - 0.5) * 0.35 * across;
    // gravel bars: a wide knee-deep shelf
    for (const w of WADE_SPOTS) {
      const dr = Math.hypot(x - w.x, z - w.z) / w.r;
      if (dr > 1.15) continue;
      const barH = -(0.16 + 0.32 * smoothstep(0.45, 1.0, dr)) + (fbm(x * 0.4, z * 0.4, 2) - 0.5) * 0.08;
      if (h < barH) h += (barH - h) * (1 - smoothstep(0.85, 1.12, dr));
    }
    const lift = boulderLift(x, z);
    if (lift > 0) h = Math.max(h, h + (0.75 - h) * Math.min(1, lift * 1.6));
    return h;
  }
  const out = -shore;
  // the mill sits on a flat grassy bank
  const millD = Math.hypot(x - MILL.x, z - MILL.z);
  const lumps = (fbm(x * 0.09, z * 0.09, 3) - 0.5) * 0.7 * smoothstep(2, 10, out);
  let land = LAND_BASE + out * 0.07 + lumps;
  land += Math.pow(fbm(x * 0.009 + 1.3, z * 0.009 - 2.2, 4), 1.5) * 60 * smoothstep(25, 170, out);
  // canyon walls close in upstream
  const canyon = smoothstep(-300, -360, z);
  if (canyon > 0) {
    const wall = (16 + fbm(x * 0.05, z * 0.05, 3) * 14) * smoothstep(1.5, 9, out);
    // the gravel beaches by the wade spots stay low
    const beach = 1 - smoothstep(4, 14, Math.min(...WADE_SPOTS.map((w) => Math.hypot(x - w.x, z - w.z) - w.r)));
    land = Math.max(land, LAND_BASE + wall * canyon * (1 - beach * 0.85));
  }
  // cliff behind the falls
  if (z < FALLS.z + 1) land = Math.max(land, FALLS.top * smoothstep(FALLS.z + 1, FALLS.z - 1.6, z) + (fbm(x * 0.1, z * 0.1, 2) - 0.5) * 1.5);
  if (millD < MILL.r) land = land * smoothstep(MILL.r - 6, MILL.r, millD) + (LAND_BASE + Math.min(out, 10) * 0.04) * (1 - smoothstep(MILL.r - 6, MILL.r, millD));
  return land;
}

export function waterDepthAt(x, z) {
  return WATER_LEVEL - heightAt(x, z);
}

export function shoreDistance(x, z) {
  return river(x, z).shore;
}

// Surface current as a velocity in m/s ({x, z}); zero on land and in the shallows.
const _cur = { x: 0, z: 0 };
export function currentAt(x, z, out = _cur) {
  sampleWater(x, z, out);
  return out;
}

// Depth and current in one river lookup (the water shader bakes both).
// Fills out.x/out.z with the current and out.depth with the water depth.
export function sampleWater(x, z, out) {
  const q = river(x, z);
  const fx = q.fx, fz = q.fz, spd = q.spd, lat = q.lat, hw = q.hw, shore = q.shore;
  const depth = WATER_LEVEL - heightFromQ(x, z, q);
  out.depth = depth;
  if (shore <= 0 || depth <= 0) {
    out.x = out.z = 0;
    return out;
  }
  const lateral = Math.max(0, 1 - Math.pow(Math.abs(lat) / hw, 2));
  const v = spd * (0.25 + 0.75 * lateral) * smoothstep(0.1, 1.0, depth);
  out.x = fx * v;
  out.z = fz * v;
  return out;
}

// ---------- colour ----------
const C = {
  deep: new THREE.Color('#3a4f44'),
  bed: new THREE.Color('#7d7656'),
  gravel: new THREE.Color('#b7a98a'),
  pebble: new THREE.Color('#a8a090'),
  sand: new THREE.Color('#d6c393'),
  grassA: new THREE.Color('#86b85e'),
  grassB: new THREE.Color('#5f9a4d'),
  grassC: new THREE.Color('#a8c972'),
  forest: new THREE.Color('#4d7d43'),
  rock: new THREE.Color('#9a8270'),
  rockDark: new THREE.Color('#6d5d52'),
  rockRed: new THREE.Color('#b0745a'),
  dirt: new THREE.Color('#b9946a'),
  boulder: new THREE.Color('#8c8a84'),
};
const _c = new THREE.Color();

export function colorAt(x, z, h, out) {
  const q = river(x, z);
  const d = q.shore;
  const n1 = fbm(x * 0.04, z * 0.04, 3);
  const n2 = fbm(x * 0.3 + 5, z * 0.3 - 2, 2);
  const bar = WADE_SPOTS.some((w) => Math.hypot(x - w.x, z - w.z) < w.r + 3);
  if (d > 0.6) {
    out.copy(C.gravel).lerp(C.bed, smoothstep(0.4, 1.6, -h)).lerp(C.deep, smoothstep(1.6, 5, -h));
    if (bar) out.lerp(C.pebble, 0.5 * (1 - smoothstep(0.4, 0.9, -h)));
    if (boulderLift(x, z) > 0.2) out.copy(C.boulder);
    return out;
  }
  out.copy(C.grassB).lerp(C.grassA, smoothstep(0.35, 0.6, n1)).lerp(C.grassC, smoothstep(0.62, 0.8, n2) * 0.5);
  out.lerp(C.forest, smoothstep(10, 40, -d) * 0.6);
  // canyon: banded red rock on the steep walls
  const canyon = smoothstep(-300, -360, z);
  if (canyon > 0 && h > 2) {
    const band = 0.5 + 0.5 * Math.sin(h * 1.3 + n2 * 2);
    _c.copy(C.rock).lerp(C.rockRed, band * 0.6).lerp(C.rockDark, smoothstep(0.6, 0.8, n2) * 0.4);
    out.lerp(_c, canyon * smoothstep(2, 5, h));
  }
  out.lerp(C.rock, smoothstep(28, 50, h) * (0.5 + n2 * 0.5));
  // pebbly beaches along the water, gravel on the bars
  const beach = 1 - smoothstep(-0.3 + n2 * 0.5, 1.8 + n2 * 1.2, -d);
  out.lerp(bar ? C.gravel : _c.copy(C.sand).lerp(C.pebble, 0.55), beach);
  if (d > 0) out.lerp(C.gravel, smoothstep(0, 0.6, d));
  // worn paths around the mill
  const millD = Math.hypot(x - MILL.x, z - MILL.z);
  if (millD < MILL.r) {
    const path = (Math.abs(z - 4) < 1.2 && x > -36 && x < -26) || (Math.abs(x + 33) < 1.1 && z > -4 && z < 14);
    if (path) out.lerp(_c.copy(C.dirt).lerp(C.gravel, n2 * 0.4), 0.7);
  }
  return out;
}

export function createTerrain() {
  return createGridTerrainMesh({
    heightAt,
    colorAt,
    core: { minX: -120, maxX: 150, minZ: -490, maxZ: 200 },
    spacing: 1.4,
    outer: 650,
    growth: 0.09,
  });
}
