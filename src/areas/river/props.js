import * as THREE from 'three';
import { mulberry32, fbm } from '../../util/noise.js';
import { forest, bushes, grass, flowers, reeds, lilyPads, rocks, DEFAULT_FLORA } from '../../world/flora.js';
import { heightAt, river, BOULDERS, WADE_SPOTS, MILL, BRIDGE_Z } from './terrain.js';
import { SHACK, MILLHOUSE, DOCK, PLATFORM, MILL_ZONE, LANTERN, BENCH, WOODPILE } from './layout.js';

const RIVER_FLORA = {
  ...DEFAULT_FLORA,
  pine: ['#2b6e46', '#2f7448', '#3a8350', '#466f3e'],
  oak: ['#5a9f4a', '#6aa84c', '#4f9444', '#83b858'],
  birch: ['#9fc75a', '#b2d16a', '#8fbf50', '#c8d97a'],
};

const _c = new THREE.Color();
const X0 = -170, X1 = 210, Z0 = -520, Z1 = 240;

// keep the mill grounds, paths and the dock lane clear
function reserved(x, z) {
  if (Math.hypot(x - MILL_ZONE.x, z - MILL_ZONE.z) < MILL_ZONE.r - 3) return true;
  if (Math.abs(x - SHACK.x) < 4.5 && Math.abs(z - SHACK.z) < 4.5) return true;
  if (Math.abs(x - MILLHOUSE.x) < 6 && Math.abs(z - MILLHOUSE.z) < 7) return true;
  if (x > DOCK.minX - 3 && x < PLATFORM.maxX + 2 && z > PLATFORM.minZ - 2 && z < PLATFORM.maxZ + 3) return true;
  if (Math.abs(z - BRIDGE_Z) < 6 && river(x, z).shore > -12) return true;
  if (WADE_SPOTS.some((w) => Math.hypot(x - w.x, z - w.z) < w.r + 4)) return true;
  return false;
}

function bankTrees(rng) {
  const spots = [];
  for (let tries = 0; tries < 40000 && spots.length < 1400; tries++) {
    const x = X0 + rng() * (X1 - X0), z = Z0 + rng() * (Z1 - Z0);
    const q = river(x, z);
    if (q.shore > -4) continue;
    if (reserved(x, z)) continue;
    const h = heightAt(x, z);
    if (h > 44) continue;
    const out = -q.shore;
    // canyon walls stay mostly bare until the rim
    const canyon = z < -330 && h > 3 && out < 14;
    if (canyon && rng() > 0.15) continue;
    const density = fbm(x * 0.03 + 9, z * 0.03, 3);
    if (rng() > density * 1.6 * Math.min(1, (out - 3) / 10)) continue;
    spots.push({ x, z, y: h - 0.15, scale: 1 + Math.min(0.5, out / 120) });
  }
  return spots;
}

function millTrees() {
  // a few big shade trees around the mill
  return [[-48, -6], [-52, 12], [-44, 22], [-30, 22], [-40, -16]].map(([x, z]) => ({ x, z, y: heightAt(x, z) - 0.15, scale: 1.3 }));
}

function millGrass(rng) {
  const out = [];
  for (let i = 0; i < 9000 && out.length < 1300; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (MILL_ZONE.r + 4);
    const x = MILL_ZONE.x + Math.cos(a) * r, z = MILL_ZONE.z + Math.sin(a) * r;
    if (river(x, z).shore > -0.5) continue;
    if (Math.abs(x - SHACK.x) < 3.4 && Math.abs(z - SHACK.z) < 3.4) continue;
    if (Math.abs(x - MILLHOUSE.x) < 4 && Math.abs(z - MILLHOUSE.z) < 4.6) continue;
    if (Math.abs(z - 4) < 1.3 && x > -36 && x < -24) continue; // path to the dock
    if (Math.abs(x + 33) < 1.2 && z > -4 && z < 14) continue;
    if ([LANTERN, BENCH, WOODPILE].some((o) => Math.hypot(x - o.x, z - o.z) < 1.2)) continue;
    out.push({ x, z, y: heightAt(x, z), s: 0.7 + rng() * 0.7, sy: 0.6 + rng() * 0.8 });
  }
  return out;
}

function millFlowers(rng) {
  const out = [];
  for (let i = 0; i < 3000 && out.length < 180; i++) {
    const x = MILL_ZONE.x + (rng() - 0.5) * 40, z = MILL_ZONE.z + (rng() - 0.5) * 40;
    if (river(x, z).shore > -1 || Math.hypot(x - MILL_ZONE.x, z - MILL_ZONE.z) > MILL_ZONE.r + 2) continue;
    if (Math.abs(z - 4) < 1.4 && x > -36 && x < -24) continue;
    if (Math.abs(x - SHACK.x) < 3.4 && Math.abs(z - SHACK.z) < 3.4) continue;
    if (Math.abs(x - MILLHOUSE.x) < 4.2 && Math.abs(z - MILLHOUSE.z) < 4.8) continue;
    if (fbm(x * 0.2, z * 0.2, 2) < 0.55) continue;
    out.push({ x, z, y: heightAt(x, z) });
  }
  return out;
}

function bankReeds(rng) {
  const out = [];
  for (let i = 0; i < 30000 && out.length < 520; i++) {
    const x = X0 + rng() * (X1 - X0), z = Z0 + rng() * (Z1 - Z0);
    const q = river(x, z);
    if (q.shore < -0.4 || q.shore > 1.6) continue;
    if (q.spd > 1.2) continue; // only in the slow water
    if (reserved(x, z) && !(Math.hypot(x - MILL.x, z - MILL.z) > 18)) continue;
    out.push({ x, z, y: heightAt(x, z), s: 0.7 + rng() * 0.6 });
  }
  return out;
}

function riverRocks(rng) {
  const spots = BOULDERS.map((b) => ({ x: b.x, z: b.z, y: Math.max(heightAt(b.x, b.z) - 0.4, -1.2), s: b.r * 1.05, grey: true, flat: 0.75 }));
  // stones along the banks, thicker in the canyon and rapids
  for (let i = 0; i < 40000 && spots.length < 700; i++) {
    const x = X0 + rng() * (X1 - X0), z = Z0 + rng() * (Z1 - Z0);
    const q = river(x, z);
    if (q.shore > 1.2 || q.shore < -5) continue;
    if (Math.hypot(x - MILL_ZONE.x, z - MILL_ZONE.z) < MILL_ZONE.r && q.shore < 0) continue;
    if (x > DOCK.minX - 2 && x < PLATFORM.maxX + 2 && z > -14 && z < 10) continue;
    const rough = z < -228 ? 1 : 0.3;
    if (rng() > rough) continue;
    spots.push({ x, z, y: heightAt(x, z), s: 0.3 + rng() * (z < -330 ? 1.6 : 0.9), grey: z < -228 });
  }
  // gravel bar cobbles
  for (const w of WADE_SPOTS) {
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2, r = w.r * (0.6 + rng() * 0.6);
      const x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r;
      spots.push({ x, z, y: heightAt(x, z), s: 0.25 + rng() * 0.35 });
    }
  }
  return rocks(rng, spots, (s) => (s.grey ? _c.setHSL(0.07, 0.06 + rng() * 0.05, 0.48 + rng() * 0.14) : _c.setHSL(0.09 + rng() * 0.04, 0.1 + rng() * 0.06, 0.52 + rng() * 0.14)));
}

function eddyLilies(rng) {
  // lily pads only in the sleepy edges of the mill pool
  const out = [];
  for (let i = 0; i < 6000 && out.length < 60; i++) {
    const x = -30 + rng() * 60, z = -30 + rng() * 90;
    const q = river(x, z);
    if (q.shore < 1.5 || q.shore > 6) continue;
    if (x > DOCK.minX - 2 && x < PLATFORM.maxX + 3 && z > -14 && z < 11) continue;
    if (Math.abs(z - BRIDGE_Z) < 5) continue;
    out.push({ x, z, ry: rng() * 6, s: 0.6 + rng() * 0.6, flower: rng() < 0.2 });
  }
  return out;
}

export function createRiverProps() {
  const rng = mulberry32(9191);
  const group = new THREE.Group();
  group.add(forest(rng, bankTrees(rng), RIVER_FLORA, 0.6));
  group.add(forest(rng, millTrees(), RIVER_FLORA, 0.1));
  const bushSpots = [];
  for (let i = 0; i < 9000 && bushSpots.length < 420; i++) {
    const x = X0 + rng() * (X1 - X0), z = Z0 + rng() * (Z1 - Z0);
    const q = river(x, z);
    if (q.shore > -1.5 || q.shore < -28 || reserved(x, z)) continue;
    if (heightAt(x, z) > 6 && z < -330) continue;
    bushSpots.push({ x, z, y: heightAt(x, z) - 0.05 });
  }
  group.add(bushes(rng, bushSpots, RIVER_FLORA));
  group.add(grass(rng, millGrass(rng)));
  group.add(flowers(rng, millFlowers(rng)));
  group.add(reeds(rng, bankReeds(rng)));
  group.add(riverRocks(rng));
  const pads = lilyPads(rng, eddyLilies(rng));
  group.add(pads.group);
  return {
    group,
    update(t, focus) {
      pads.update(t, focus);
    },
  };
}
