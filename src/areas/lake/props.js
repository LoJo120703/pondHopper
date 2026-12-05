import * as THREE from 'three';
import { mulberry32, fbm } from '../../util/noise.js';
import { lumpify } from '../../util/geo.js';
import { toon, addWind } from '../../world/materials.js';
import { waveHeight } from '../../world/water.js';
import { forest, bushes, grass, flowers, reeds, lilyPads, rocks, compose, DEFAULT_FLORA } from '../../world/flora.js';
import { heightAt, shoreDistance, pointDist, inBay, CAMP, ISLETS, POINT } from './terrain.js';
import { DOCK, SHACK, FIRE, TENT, TABLE, SIGN } from './layout.js';

const LAKE_FLORA = {
  ...DEFAULT_FLORA,
  pine: ['#2b6e46', '#347d4c', '#3f8f56', '#4c9d60'],
  oak: ['#5a9f4a', '#68ad50', '#4f9444', '#78bd58'],
};

const _c = new THREE.Color();
const camp = (x, z) => Math.hypot(x - CAMP.x, z - CAMP.z);

// keep paths, buildings and the dock lane clear on the camp island
function campReserved(x, z) {
  if (Math.abs(x - DOCK.x) < 2.6 && z < 31) return true;
  if (Math.abs(z - 29) < 1.8 && x > -4 && x < 12) return true;
  if (Math.abs(x - SHACK.x) < 4.2 && Math.abs(z - SHACK.z) < 4.2) return true;
  if (Math.hypot(x - FIRE.x, z - FIRE.z) < 4) return true;
  if (Math.hypot(x - TENT.x, z - TENT.z) < 2.6) return true;
  if (Math.hypot(x - TABLE.x, z - TABLE.z) < 2) return true;
  if (Math.hypot(x - SIGN.x, z - SIGN.z) < 3.2) return true; // keep the welcome sign in the open
  return false;
}

function shoreTrees(rng) {
  const spots = [];
  for (let tries = 0; tries < 30000 && spots.length < 1000; tries++) {
    const a = rng() * Math.PI * 2;
    const r = 120 + Math.pow(rng(), 0.8) * 230;
    const x = -30 + Math.cos(a) * r, z = -40 + Math.sin(a) * r;
    const d = shoreDistance(x, z);
    if (d > -5) continue;
    if (pointDist(x, z) < POINT.r + 2) continue; // headland is bare rock
    const h = heightAt(x, z);
    if (h > 48) continue; // treeline
    const density = fbm(x * 0.025 + 9, z * 0.025, 3);
    if (rng() > density * 1.7 * Math.min(1, (-d - 4) / 12)) continue;
    spots.push({ x, z, y: h - 0.15, scale: 1 + Math.min(0.5, -d / 120) });
  }
  return spots;
}

function islandTrees(rng) {
  const spots = [];
  // islets: a few pines each
  for (const isl of ISLETS) {
    const n = Math.max(2, Math.round(isl.r * 0.7));
    for (let i = 0; i < n * 6 && spots.filter((s) => s.isl === isl).length < n; i++) {
      const a = rng() * Math.PI * 2, r = rng() * isl.r * 0.65;
      const x = isl.x + Math.cos(a) * r, z = isl.z + Math.sin(a) * r;
      if (shoreDistance(x, z) > -1.5) continue;
      spots.push({ x, z, y: heightAt(x, z) - 0.1, isl, scale: 0.9 + rng() * 0.4 });
    }
  }
  // camp island: trees around the edges, open in the middle
  for (let i = 0; i < 400 && spots.filter((s) => s.camp).length < 18; i++) {
    const a = rng() * Math.PI * 2, r = 9 + rng() * 9;
    const x = CAMP.x + Math.cos(a) * r, z = CAMP.z + Math.sin(a) * r;
    if (shoreDistance(x, z) > -2.5 || campReserved(x, z)) continue;
    if (z < 20 && Math.abs(x - DOCK.x) < 8) continue; // keep the view from the dock open
    if (spots.some((s) => s.camp && Math.hypot(s.x - x, s.z - z) < 3.5)) continue;
    spots.push({ x, z, y: heightAt(x, z) - 0.1, camp: true, scale: 0.85 + rng() * 0.35 });
  }
  return spots;
}

function campGrass(rng) {
  const spots = [];
  for (let i = 0; i < 40000 && spots.length < 6000; i++) {
    const near = rng() < 0.55;
    const a = rng() * Math.PI * 2;
    const r = near ? Math.sqrt(rng()) * (CAMP.r + 2) : 60 + rng() * 140;
    const x = near ? CAMP.x + Math.cos(a) * r : -30 + Math.cos(a) * (120 + rng() * 40);
    const z = near ? CAMP.z + Math.sin(a) * r : -40 + Math.sin(a) * (120 + rng() * 40);
    const d = shoreDistance(x, z);
    if (d > -0.9) continue;
    if (near && campReserved(x, z) && rng() < 0.85) continue;
    if (!near && (d < -25 || heightAt(x, z) > 20)) continue;
    const patchy = fbm(x * 0.15, z * 0.15, 2);
    if (patchy < 0.36 && rng() < 0.7) continue;
    const s = 0.5 + rng() * 0.55;
    spots.push({ x, y: heightAt(x, z) - 0.02, z, s, sy: s * (0.6 + patchy * 0.8) });
  }
  return spots;
}

function campFlowers(rng) {
  const spots = [];
  for (let i = 0; i < 4000 && spots.length < 260; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * CAMP.r;
    const x = CAMP.x + Math.cos(a) * r, z = CAMP.z + Math.sin(a) * r;
    if (shoreDistance(x, z) > -1.5 || campReserved(x, z)) continue;
    if (fbm(x * 0.25 + 3, z * 0.25, 2) < 0.5) continue;
    spots.push({ x, y: heightAt(x, z) - 0.02, z });
  }
  return spots;
}

function shoreReeds(rng) {
  const spots = [];
  for (let c = 0; c < 260; c++) {
    // stands of reeds, much thicker in the weedy bay
    const inTheBay = rng() < 0.45;
    let x, z;
    for (let k = 0; k < 30; k++) {
      const a = rng() * Math.PI * 2;
      x = inTheBay ? -165 + Math.cos(a) * (40 + rng() * 30) : -30 + Math.cos(a) * (60 + rng() * 120);
      z = inTheBay ? 10 + Math.sin(a) * (40 + rng() * 30) : -40 + Math.sin(a) * (60 + rng() * 120);
      const d = shoreDistance(x, z);
      if (d > -0.8 && d < 2.2) break;
      x = null;
    }
    if (x === null || x === undefined) continue;
    if (camp(x, z) < CAMP.r + 6 && (campReserved(x, z) || (z < 22 && Math.abs(x - DOCK.x) < 9))) continue;
    if (pointDist(x, z) < POINT.r + 4) continue;
    const len = 3 + Math.floor(rng() * 6);
    for (let k = 0; k < len; k++) {
      const rx = x + (rng() - 0.5) * 3, rz = z + (rng() - 0.5) * 3;
      const d = shoreDistance(rx, rz);
      if (d < -1 || d > 2.6) continue;
      spots.push({ x: rx, z: rz, y: Math.max(heightAt(rx, rz), -0.9) - 0.05 });
    }
  }
  return spots;
}

function lilies(rng) {
  const list = [];
  // the bay is carpeted; a few clumps elsewhere
  for (let g = 0; g < 70 && list.length < 520; g++) {
    const bay = g < 50;
    let cx, cz;
    for (let k = 0; k < 30; k++) {
      cx = bay ? -165 + (rng() - 0.5) * 100 : -30 + (rng() - 0.5) * 260;
      cz = bay ? 10 + (rng() - 0.5) * 100 : -40 + (rng() - 0.5) * 260;
      const d = shoreDistance(cx, cz);
      if (bay ? inBay(cx, cz) && d > 2.5 : d > 4 && d < 14 && camp(cx, cz) > CAMP.r + 8) break;
      cx = null;
    }
    if (cx === null) continue;
    const n = bay ? 6 + Math.floor(rng() * 8) : 3 + Math.floor(rng() * 4);
    for (let k = 0; k < n; k++) {
      list.push({ x: cx + (rng() - 0.5) * 5, z: cz + (rng() - 0.5) * 5, ry: rng() * 6, s: 0.6 + rng() * 0.9, flower: rng() < 0.15 });
    }
  }
  return list;
}

// floating weed mats in the bay — lumpy green-brown blobs breaking the surface
function weedMats(rng) {
  const spots = [];
  for (let i = 0; i < 3000 && spots.length < 140; i++) {
    const x = -165 + (rng() - 0.5) * 110, z = 10 + (rng() - 0.5) * 110;
    if (!inBay(x, z) || shoreDistance(x, z) < 3) continue;
    spots.push({ x, z, s: 0.5 + rng() * 1.1, ry: rng() * 6 });
  }
  const geo = lumpify(new THREE.IcosahedronGeometry(1, 1), 0.35, 4);
  const mesh = new THREE.InstancedMesh(geo, addWind(toon(0xffffff), 0.0, 1), spots.length);
  spots.forEach((s, i) => mesh.setColorAt(i, _c.setHSL(0.18 + rng() * 0.07, 0.38, 0.26 + rng() * 0.1)));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    update(t) {
      spots.forEach((s, i) => mesh.setMatrixAt(i, compose(s.x, waveHeight(s.x, s.z, t) - 0.05, s.z, s.ry, s.s, s.s * 0.18)));
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function boulders(rng) {
  const spots = [];
  // headland: big grey boulders on land and spires in the water around it
  for (let i = 0; i < 2500 && spots.length < 140; i++) {
    const t = rng();
    const ax = POINT.ax + (POINT.bx - POINT.ax) * t, az = POINT.az + (POINT.bz - POINT.az) * t;
    const a = rng() * Math.PI * 2, r = rng() * (POINT.r + 16);
    const x = ax + Math.cos(a) * r, z = az + Math.sin(a) * r;
    const d = shoreDistance(x, z);
    if (d > 10) continue;
    spots.push({ x, z, y: heightAt(x, z), s: d > 0 ? 0.6 + rng() * 1.6 : 0.8 + rng() * 2.2, grey: true });
  }
  // shoreline rocks around the lake
  for (let i = 0; i < 6000 && spots.length < 420; i++) {
    const a = rng() * Math.PI * 2, r = 80 + rng() * 140;
    const x = -30 + Math.cos(a) * r, z = -40 + Math.sin(a) * r;
    const d = shoreDistance(x, z);
    if (d < -4 || d > 1.2) continue;
    if (camp(x, z) < CAMP.r + 3 && campReserved(x, z)) continue;
    spots.push({ x, z, y: heightAt(x, z), s: 0.3 + rng() * 0.9 });
  }
  // a few on the camp island beach
  for (const [x, z, s] of [[-14, 18, 1.1], [-15.5, 19.2, 0.6], [14, 40, 0.9], [-6, 46, 0.7]]) spots.push({ x, z, y: heightAt(x, z), s });
  return rocks(rng, spots, (s) => (s.grey ? _c.setHSL(0.6, 0.04 + rng() * 0.04, 0.5 + rng() * 0.16) : _c.setHSL(0.1 + rng() * 0.05, 0.08 + rng() * 0.06, 0.5 + rng() * 0.14)));
}

export function createLakeProps() {
  const rng = mulberry32(4242);
  const group = new THREE.Group();
  group.add(forest(rng, shoreTrees(rng), LAKE_FLORA, 0.72));
  group.add(forest(rng, islandTrees(rng), LAKE_FLORA, 0.55));
  const bushSpots = [];
  for (let i = 0; i < 4000 && bushSpots.length < 260; i++) {
    const near = rng() < 0.15;
    const a = rng() * Math.PI * 2;
    const r = near ? 8 + rng() * 11 : 100 + rng() * 120;
    const x = near ? CAMP.x + Math.cos(a) * r : -30 + Math.cos(a) * r;
    const z = near ? CAMP.z + Math.sin(a) * r : -40 + Math.sin(a) * r;
    const d = shoreDistance(x, z);
    if (d > -1.8 || d < -30 || (near && campReserved(x, z))) continue;
    if (pointDist(x, z) < POINT.r) continue;
    bushSpots.push({ x, z, y: heightAt(x, z) - 0.05 });
  }
  group.add(bushes(rng, bushSpots, LAKE_FLORA));
  group.add(grass(rng, campGrass(rng)));
  group.add(flowers(rng, campFlowers(rng)));
  group.add(reeds(rng, shoreReeds(rng)));
  group.add(boulders(rng));
  const pads = lilyPads(rng, lilies(rng));
  group.add(pads.group);
  const weeds = weedMats(rng);
  group.add(weeds.mesh);
  return {
    group,
    update(t, focus) {
      pads.update(t, focus);
      weeds.update(t);
    },
  };
}
