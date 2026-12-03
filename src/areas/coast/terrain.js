import * as THREE from 'three';
import { fbm, smoothstep } from '../../util/noise.js';
import { createGridTerrainMesh } from '../../world/terrain-mesh.js';
import { TIDE } from './tide.js';

// Saltmarsh Coast: a Florida Panhandle marsh flat. North (-z) is the mainland
// pine flatwoods, then a wide spartina marsh cut by winding tidal creeks, then
// the grass flats, the bay, and a barrier island out on the horizon (+z).
//
// Every height here is at MEAN tide. heightAt() subtracts the tide level, so
// the land sinks as the water "rises" (see tide.js).

// ---------- creeks ----------
// [x, z, half-width, bed depth] from the head of the creek down to its mouth.
const CREEKS = [
  { id: 'camp', name: 'Camp Creek', pts: [[-62, -150, 2.6, 0.5], [-40, -112, 3.2, 0.55], [-50, -72, 3.8, 0.75], [-22, -42, 4.6, 0.95], [-8, -10, 5.8, 1.2], [8, 14, 7, 1.5], [12, 46, 8, 1.8]] },
  { id: 'channel', name: 'Oyster Pass Channel', channel: true, pts: [[12, 44, 8, 1.8], [20, 92, 9, 2.2], [38, 150, 10, 2.5], [66, 222, 12, 2.7], [86, 300, 14, 2.9]] },
  { id: 'east', name: 'Redfish Creek', pts: [[172, -160, 2.4, 0.45], [140, -112, 3, 0.55], [162, -62, 3.8, 0.75], [130, -12, 4.8, 1.0], [150, 40, 6, 1.3], [160, 78, 7, 1.45]] },
  { id: 'west', name: 'Mullet Creek', pts: [[-182, -150, 2.4, 0.45], [-150, -102, 3, 0.55], [-172, -52, 3.8, 0.75], [-132, 0, 5, 1.05], [-150, 50, 6, 1.3], [-140, 84, 7, 1.45]] },
  { id: 'trib', name: 'Camp Creek', pts: [[64, -92, 2, 0.4], [40, -62, 2.5, 0.5], [12, -52, 3, 0.65], [-20, -42, 4, 0.9]] },
  { id: 'trib2', name: 'Mullet Creek', pts: [[-88, -24, 2, 0.4], [-108, 6, 2.5, 0.55], [-131, 2, 3, 0.8]] },
];
export const CREEK_MOUTHS = [
  { x: 12, z: 46, name: 'Camp Creek Mouth' },
  { x: 160, z: 78, name: 'Redfish Creek Mouth' },
  { x: -140, z: 84, name: 'Mullet Creek Mouth' },
];

// Oyster bars: [x, z, length, half-width, angle]. They poke out at low tide and
// hide just under the surface at high tide, waiting for a careless prop.
export const OYSTERS = [
  [36, 66, 14, 2.1, 0.6], [-14, 60, 10, 1.8, -0.4],
  [182, 92, 16, 2.2, 0.9], [138, 98, 10, 1.8, -0.2],
  [-118, 100, 14, 2.1, 0.3], [-162, 104, 9, 1.8, 1.2],
  [80, 122, 18, 2.3, 1.4], [-62, 132, 12, 2, 0.2], [118, 156, 10, 1.9, 0.8], [-18, 178, 14, 2.2, 1.0],
  [-96, 60, 8, 1.6, 0.7], [104, 58, 9, 1.7, -0.6],
].map(([x, z, len, hw, a]) => ({ x, z, len, hw, a, dx: Math.cos(a), dz: Math.sin(a) }));

export const HAMMOCK = { x: -42, z: 34, r: 13 }; // shell-mound island behind the camp
export const BARRIER_Z = 318;

// ---------- the analytic base (everything except creeks and oyster bars) ----------
export function flatsEdge(x) {
  return 40 + 22 * Math.sin(x * 0.012) + (fbm(x * 0.008 + 2, 1.7, 3) - 0.5) * 40;
}
function mainlandEdge(x) {
  return -178 + (fbm(x * 0.008 + 5, 3.1, 3) - 0.5) * 70;
}

const MARSH = 0.16;

function baseAnalytic(x, z) {
  const marsh = MARSH + (fbm(x * 0.05, z * 0.05, 3) - 0.5) * 0.14;
  let h;
  const d = z - flatsEdge(x);
  if (d < 0) {
    h = marsh;
    const m = mainlandEdge(x) - z;
    if (m > -6) h = Math.max(h, 0.2 + smoothstep(-6, 40, m) * 1.2 + (fbm(x * 0.06, z * 0.06, 2) - 0.5) * 0.3 * smoothstep(0, 20, m));
  } else {
    const flats = -0.62 + (fbm(x * 0.04 + 11, z * 0.04, 3) - 0.5) * 0.55;
    h = marsh + (flats - marsh) * smoothstep(0, 14, d);
    h -= smoothstep(130, 230, d) * 2.3;
    // little spartina islands scattered over the flats
    const isl = fbm(x * 0.018 + 7, z * 0.018 - 3, 3);
    if (d > 18 && d < 150 && isl > 0.63) h = Math.max(h, h + (marsh - h) * smoothstep(0.63, 0.68, isl));
  }
  // the barrier island and the gulf beyond it
  const bz = BARRIER_Z + (fbm(x * 0.01, 9.2, 3) - 0.5) * 24;
  const across = Math.abs(z - bz);
  if (across < 40) {
    const dune = 0.4 + (1 - smoothstep(6, 30, across)) * (1.4 + fbm(x * 0.05, z * 0.05, 3) * 3.2);
    h = Math.max(h, h + (dune - h) * (1 - smoothstep(18, 34, across)));
  }
  if (z > bz + 30) h = Math.min(h, -3.2);
  // the hammock: a low shell mound with live oaks and cabbage palms
  const hd = Math.hypot(x - HAMMOCK.x, z - HAMMOCK.z);
  if (hd < HAMMOCK.r + 4) h = Math.max(h, MARSH + 0.75 * (1 - smoothstep(HAMMOCK.r - 6, HAMMOCK.r + 3, hd)) + (fbm(x * 0.2, z * 0.2, 2) - 0.5) * 0.12);
  return h;
}

// ---------- baked heightfield (creeks + oysters stamped in) ----------
const X0 = -300, Z0 = -260, CELL = 0.8, NX = 751, NZ = 751;
const H = new Float32Array(NX * NZ);
const CS = new Float32Array(NX * NZ).fill(99); // signed distance to the nearest creek bank (- = in the creek)
const CID = new Uint8Array(NX * NZ); // which creek (index + 1), when near one
const OY = new Uint8Array(NX * NZ); // oyster shell cover, 0..255

function sampleCreek(c) {
  const curve = new THREE.CatmullRomCurve3(c.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.max(8, Math.round(curve.getLength() / 2));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = curve.getPointAt(u);
    const f = u * (c.pts.length - 1);
    const a = Math.min(c.pts.length - 2, Math.floor(f)), k = f - a;
    const s = k * k * (3 - 2 * k);
    out.push({ x: p.x, z: p.z, hw: c.pts[a][2] + (c.pts[a + 1][2] - c.pts[a][2]) * s, bed: c.pts[a][3] + (c.pts[a + 1][3] - c.pts[a][3]) * s });
  }
  return out;
}

export const CREEK_PATHS = CREEKS.map((c) => ({ ...c, samples: sampleCreek(c) }));
const BED = new Float32Array(NX * NZ); // creek bed depth at the nearest creek point

(() => {
  // 1) creek distance field, stamped segment by segment
  CREEK_PATHS.forEach((c, ci) => {
    const S = c.samples;
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i], b = S[i + 1];
      const reach = Math.max(a.hw, b.hw) + 6;
      const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - X0) / CELL));
      const i1 = Math.min(NX - 1, Math.ceil((Math.max(a.x, b.x) + reach - X0) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach - Z0) / CELL));
      const j1 = Math.min(NZ - 1, Math.ceil((Math.max(a.z, b.z) + reach - Z0) / CELL));
      const vx = b.x - a.x, vz = b.z - a.z, vv = vx * vx + vz * vz || 1;
      for (let j = j0; j <= j1; j++) {
        const z = Z0 + j * CELL;
        for (let ii = i0; ii <= i1; ii++) {
          const x = X0 + ii * CELL;
          let t = ((x - a.x) * vx + (z - a.z) * vz) / vv;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
          // banks wobble a little so the creeks don't look ruled
          const hw = a.hw + (b.hw - a.hw) * t;
          const s = d - hw * (0.9 + 0.2 * fbm(x * 0.15, z * 0.15, 2));
          const k = j * NX + ii;
          if (s < CS[k]) {
            CS[k] = s;
            CID[k] = ci + 1;
            BED[k] = a.bed + (b.bed - a.bed) * t;
          }
        }
      }
    }
  });
  // 2) heights
  for (let j = 0; j < NZ; j++) {
    const z = Z0 + j * CELL;
    for (let i = 0; i < NX; i++) {
      const x = X0 + i * CELL;
      const k = j * NX + i;
      let h = baseAnalytic(x, z);
      const s = CS[k];
      if (s < 3) {
        const bed = -BED[k];
        if (s < 0) {
          // full depth a few metres in from the bank
          const inside = -0.05 + (bed + 0.05) * smoothstep(0, 2.8, -s) + (fbm(x * 0.3, z * 0.3, 2) - 0.5) * 0.1;
          h = Math.min(h, inside);
        } else {
          // a muddy slope down into the creek
          h = Math.min(h, -0.05 + (h + 0.05) * smoothstep(0, 3, s));
        }
      }
      H[k] = h;
    }
  }
  // 3) oyster bars, kept out of the creek channels so boats can always get through
  for (const o of OYSTERS) {
    const reach = o.len / 2 + o.hw + 2;
    const i0 = Math.max(0, Math.floor((o.x - reach - X0) / CELL)), i1 = Math.min(NX - 1, Math.ceil((o.x + reach - X0) / CELL));
    const j0 = Math.max(0, Math.floor((o.z - reach - Z0) / CELL)), j1 = Math.min(NZ - 1, Math.ceil((o.z + reach - Z0) / CELL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = X0 + i * CELL, z = Z0 + j * CELL;
        const k = j * NX + i;
        const along = (x - o.x) * o.dx + (z - o.z) * o.dz;
        const across = -(x - o.x) * o.dz + (z - o.z) * o.dx;
        const wob = (fbm(x * 0.4 + o.x, z * 0.4, 2) - 0.5) * 0.9;
        const e = Math.hypot(Math.max(0, Math.abs(along) - o.len / 2) / 1.2, (across + wob * 0.6) / o.hw);
        if (e > 1.25) continue;
        const k1 = 1 - smoothstep(0.55, 1.25, e);
        if (CS[k] < 1.5 && CREEK_PATHS[CID[k] - 1]?.channel) continue;
        const top = 0.12 + (fbm(x * 0.9, z * 0.9, 2) - 0.5) * 0.14;
        if (H[k] < top) H[k] += (top - H[k]) * k1;
        OY[k] = Math.max(OY[k], Math.round(k1 * 255));
      }
    }
  }
})();

function cellAt(x, z) {
  const i = Math.round((x - X0) / CELL), j = Math.round((z - Z0) / CELL);
  if (i < 0 || j < 0 || i >= NX || j >= NZ) return -1;
  return j * NX + i;
}

// Height at mean tide.
export function baseHeight(x, z) {
  const fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
  if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return baseAnalytic(x, z);
  const i = Math.floor(fx), j = Math.floor(fz);
  const u = fx - i, v = fz - j;
  const k = j * NX + i;
  const a = H[k], b = H[k + 1], c = H[k + NX], d = H[k + NX + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Live height: the land sinks as the tide comes in.
export function heightAt(x, z) {
  return baseHeight(x, z) - TIDE.level;
}

export function waterDepthAt(x, z) {
  return -heightAt(x, z);
}

// Rough "metres from shore" (only used to fade motes and pick ambient spots).
export function shoreDistance(x, z) {
  return waterDepthAt(x, z) * 8;
}

// 0..1 oyster cover under (x, z)
export function oysterCover(x, z) {
  const k = cellAt(x, z);
  return k < 0 ? 0 : OY[k] / 255;
}

export function oysterAt(x, z, pad = 0) {
  for (const o of OYSTERS) {
    const along = (x - o.x) * o.dx + (z - o.z) * o.dz;
    const across = -(x - o.x) * o.dz + (z - o.z) * o.dx;
    if (Math.abs(along) < o.len / 2 + pad && Math.abs(across) < o.hw + pad) return o;
  }
  return null;
}

// Which creek (if any) is at (x, z): { creek, s } where s < 0 means inside it.
export function creekAt(x, z) {
  const k = cellAt(x, z);
  if (k < 0 || !CID[k]) return null;
  return { creek: CREEK_PATHS[CID[k] - 1], s: CS[k] };
}

// A gentle tidal flow: in through the creeks on the flood, out on the ebb.
// Returns m/s. The skiff drifts with it while you pole.
const _flow = { x: 0, z: 0 };
export function tideFlowAt(x, z, out = _flow) {
  const c = creekAt(x, z);
  out.x = out.z = 0;
  if (!c || c.s > 2) {
    // open flats: a slow push toward or away from the marsh
    const k = TIDE.rate * 0.05;
    out.z = -k;
    return out;
  }
  // along the creek: find the downstream direction from the nearest samples
  const S = c.creek.samples;
  let bi = 0, bd = Infinity;
  for (let i = 0; i < S.length; i += 2) {
    const d = (S[i].x - x) ** 2 + (S[i].z - z) ** 2;
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  const a = S[Math.max(0, bi - 1)], b = S[Math.min(S.length - 1, bi + 1)];
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const speed = -TIDE.rate * 0.18; // ebb (falling) flows out toward the mouth
  out.x = ((b.x - a.x) / l) * speed;
  out.z = ((b.z - a.z) / l) * speed;
  return out;
}

// ---------- colour ----------
const C = {
  channel: new THREE.Color('#4a5a4a'),
  mud: new THREE.Color('#6e5f47'),
  mudWet: new THREE.Color('#5d523f'),
  sand: new THREE.Color('#cdb98a'),
  sandWhite: new THREE.Color('#efe6cc'),
  seagrass: new THREE.Color('#4f6e36'),
  spartina: new THREE.Color('#9db659'),
  spartinaGold: new THREE.Color('#bcb766'),
  needlerush: new THREE.Color('#6b7a4c'),
  shell: new THREE.Color('#d2c7ae'),
  oyster: new THREE.Color('#c4bdaa'),
  oysterDark: new THREE.Color('#7a7466'),
  pineStraw: new THREE.Color('#a88a5c'),
  wiregrass: new THREE.Color('#8fa451'),
  dune: new THREE.Color('#c9c08a'),
};

export function colorAt(x, z, h, out) {
  const n1 = fbm(x * 0.035, z * 0.035, 3);
  const n2 = fbm(x * 0.25 + 5, z * 0.25 - 2, 2);
  const hb = h; // meshes are built at mean tide
  if (hb < 0.02) {
    // under water at mean tide: sand, seagrass beds and mud
    out.copy(C.sand).lerp(C.seagrass, smoothstep(0.5, 0.62, n1) * smoothstep(0.15, 0.4, -hb) * (1 - smoothstep(1.4, 2.2, -hb)));
    out.lerp(C.mud, smoothstep(0.55, 0.75, n2) * 0.4);
    out.lerp(C.channel, smoothstep(1.0, 2.4, -hb));
    const c = creekAt(x, z);
    if (c && c.s < 1.5) out.lerp(C.mudWet, 0.55);
  } else {
    // marsh: spartina with darker needlerush patches, golden where it's dry
    out.copy(C.spartina).lerp(C.spartinaGold, smoothstep(0.45, 0.65, n2) * 0.6).lerp(C.needlerush, smoothstep(0.58, 0.7, n1) * 0.8);
    const edge = Math.min(1, hb / 0.06);
    out.lerp(C.mud, 1 - edge);
    // mainland flatwoods: pine straw and wiregrass
    out.lerp(C.wiregrass, smoothstep(0.35, 0.7, hb) * 0.8).lerp(C.pineStraw, smoothstep(0.8, 1.2, hb) * (0.4 + n2 * 0.4));
    // shell mound
    const hd = Math.hypot(x - HAMMOCK.x, z - HAMMOCK.z);
    if (hd < HAMMOCK.r) out.lerp(C.shell, (1 - smoothstep(HAMMOCK.r - 5, HAMMOCK.r, hd)) * (0.35 + n2 * 0.3));
    // barrier island: white sand and dune grass
    const bz = BARRIER_Z + (fbm(x * 0.01, 9.2, 3) - 0.5) * 24;
    if (Math.abs(z - bz) < 40) out.lerp(C.sandWhite, 1 - smoothstep(10, 30, Math.abs(z - bz))).lerp(C.dune, smoothstep(1.2, 2.5, hb) * 0.5 * smoothstep(0.4, 0.6, n2));
  }
  const oy = oysterCover(x, z);
  if (oy > 0.05) out.lerp(n2 > 0.55 ? C.oysterDark : C.oyster, Math.min(1, oy * 1.4));
  return out;
}

export function createTerrain() {
  return createGridTerrainMesh({
    heightAt: baseHeight,
    colorAt,
    core: { minX: -300, maxX: 300, minZ: -260, maxZ: 345 },
    spacing: 1.5,
    outer: 700,
    growth: 0.09,
  });
}
