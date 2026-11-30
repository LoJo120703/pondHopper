import * as THREE from 'three';
import { mulberry32, fbm } from '../../util/noise.js';
import { toon } from '../../world/materials.js';
import { forest, bushes, grass, flowers, reeds, lilyPads, rocks, logGeo, DEFAULT_FLORA } from '../../world/flora.js';
import { heightAt, shoreDistance, shoreRadius, pathMask, clearingMask, SHORE_Z } from './terrain.js';

// Keep the dock, clearing and path free of clutter.
function reserved(x, z, pad = 0) {
  if (Math.abs(x) < 5 + pad && z > SHORE_Z - 22 - pad && z < SHORE_Z + 4) return true; // dock + boat lane
  if (x > 1 - pad && x < 12 + pad && z > SHORE_Z - 25 && z < SHORE_Z - 12) return true; // mooring
  if (clearingMask(x, z) > 0.35 - pad * 0.05) return true;
  if (pathMask(x, z) > 0.02) return true;
  return false;
}

function treeSpots(rng, count) {
  const spots = [];
  let tries = 0;
  while (spots.length < count && tries < count * 40) {
    tries++;
    const a = rng() * Math.PI * 2;
    const r = 62 + Math.pow(rng(), 0.7) * 120;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const d = shoreDistance(x, z);
    if (d > -5) continue;
    if (reserved(x, z, 4)) continue;
    // sparser close to the water, denser in the woods
    const density = fbm(x * 0.03 + 9, z * 0.03, 3);
    if (rng() > density * 1.6 * Math.min(1, (-d - 4) / 14)) continue;
    if (spots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 9)) continue;
    spots.push({ x, z, y: heightAt(x, z) - 0.1 });
  }
  return spots;
}

function bushSpots(rng) {
  const spots = [];
  for (let i = 0; i < 900 && spots.length < 170; i++) {
    const a = rng() * Math.PI * 2;
    const r = 60 + rng() * 45;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (shoreDistance(x, z) > -2.2 || reserved(x, z, 0.5)) continue;
    spots.push({ x, z, y: heightAt(x, z) - 0.05 });
  }
  // a few framing the clearing
  [[-7.5, SHORE_Z + 13], [12.5, SHORE_Z + 13.5], [-8.5, SHORE_Z + 5], [13, SHORE_Z + 4], [10.5, SHORE_Z + 14.5]].forEach(([x, z]) =>
    spots.push({ x, z, y: heightAt(x, z) - 0.05 }));
  return spots;
}

function grassSpots(rng) {
  const spots = [];
  for (let i = 0; i < 54000 && spots.length < 9000; i++) {
    // bias towards the clearing so the area you walk in feels lush
    const near = rng() < 0.45;
    const x = near ? 2 + (rng() - 0.5) * 34 : (rng() - 0.5) * 240;
    const z = near ? SHORE_Z + 6 + (rng() - 0.5) * 26 : (rng() - 0.5) * 240;
    if (shoreDistance(x, z) > -0.9) continue;
    if (pathMask(x, z) > 0.2) continue;
    if (Math.abs(x) < 1.6 && z < SHORE_Z + 4) continue; // under dock
    if (x > 4.6 && x < 10.4 && Math.abs(z - (SHORE_Z + 8.5)) < 3.4) continue; // shack
    const patchy = fbm(x * 0.15, z * 0.15, 2);
    if (patchy < 0.38 && rng() < 0.7) continue;
    // shorter, "mowed" grass right where you walk
    const mow = 1 - clearingMask(x, z) * 0.45;
    const s = (0.5 + rng() * 0.55) * mow;
    spots.push({ x, y: heightAt(x, z) - 0.02, z, s, sy: s * (0.6 + patchy * 0.8) });
  }
  return spots;
}

function flowerSpots(rng) {
  const spots = [];
  for (let i = 0; i < 6000 && spots.length < 700; i++) {
    const near = rng() < 0.5;
    const x = near ? 2 + (rng() - 0.5) * 30 : (rng() - 0.5) * 200;
    const z = near ? SHORE_Z + 7 + (rng() - 0.5) * 22 : (rng() - 0.5) * 200;
    if (shoreDistance(x, z) > -1.5 || pathMask(x, z) > 0.1) continue;
    if (x > 4.4 && x < 10.6 && Math.abs(z - (SHORE_Z + 8.5)) < 3.6) continue;
    if (fbm(x * 0.2 + 3, z * 0.2, 2) < 0.52) continue;
    spots.push({ x, y: heightAt(x, z) - 0.02, z });
  }
  return spots;
}

function reedSpots(rng) {
  const spots = [];
  // reeds grow in stands, so walk the shoreline in clumps
  for (let c = 0; c < 70; c++) {
    const th = rng() * Math.PI * 2;
    const len = 3 + Math.floor(rng() * 6);
    for (let k = 0; k < len; k++) {
      const t = th + (k - len / 2) * 0.012 + (rng() - 0.5) * 0.008;
      const d = -0.8 + rng() * 2.8;
      const r = shoreRadius(t) - d;
      const x = Math.cos(t) * r, z = Math.sin(t) * r;
      if (reserved(x, z, 1)) continue;
      spots.push({ x, z, y: Math.max(heightAt(x, z), -0.9) - 0.05 });
    }
  }
  // a stand right beside the dock for close-up charm
  for (let k = 0; k < 7; k++) spots.push({ x: -3.2 - k * 0.7, z: SHORE_Z - 0.3 + rng() * 1.4, y: -0.1 });
  for (let k = 0; k < 5; k++) spots.push({ x: 6.2 + k * 0.7, z: SHORE_Z - 0.6 + rng() * 1.2, y: -0.1 });
  return spots;
}

function lilyList(rng) {
  const list = [];
  for (let g = 0; g < 34; g++) {
    const th = rng() * Math.PI * 2;
    const r = shoreRadius(th) - (4 + rng() * 10);
    const cx = Math.cos(th) * r, cz = Math.sin(th) * r;
    if (reserved(cx, cz, 3)) continue;
    const n = 3 + Math.floor(rng() * 6);
    for (let k = 0; k < n && list.length < 220; k++) {
      list.push({ x: cx + (rng() - 0.5) * 3.2, z: cz + (rng() - 0.5) * 3.2, ry: rng() * 6, s: 0.6 + rng() * 0.8, flower: rng() < 0.18 });
    }
  }
  // a little cluster visible from the dock
  for (let k = 0; k < 6; k++) list.push({ x: -6 - rng() * 3, z: SHORE_Z - 6 - rng() * 4, ry: rng() * 6, s: 0.7 + rng() * 0.6, flower: k === 2 });
  return list;
}

function rockSpots(rng) {
  const spots = [];
  for (let i = 0; i < 1200 && spots.length < 160; i++) {
    const th = rng() * Math.PI * 2;
    const onShore = rng() < 0.6;
    const d = onShore ? -2.5 + rng() * 3.5 : -4 - rng() * 60;
    const r = shoreRadius(th) - d;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    if (reserved(x, z, 1)) continue;
    spots.push({ x, z, y: heightAt(x, z), s: onShore ? 0.25 + rng() * 0.5 : 0.3 + rng() * 0.9 });
  }
  // a couple of hero boulders by the clearing
  for (const [x, z, s] of [[-6.5, SHORE_Z + 1.2, 1.0], [-5.6, SHORE_Z + 0.4, 0.55], [11.8, SHORE_Z + 1.5, 0.8]]) {
    spots.push({ x, z, y: heightAt(x, z), s });
  }
  return spots;
}

export function createProps(flora = DEFAULT_FLORA) {
  const rng = mulberry32(1337);
  const group = new THREE.Group();
  group.add(forest(rng, treeSpots(rng, 360), flora, 0.4));
  group.add(bushes(rng, bushSpots(rng), flora));
  group.add(grass(rng, grassSpots(rng)));
  group.add(flowers(rng, flowerSpots(rng)));
  group.add(reeds(rng, reedSpots(rng)));
  group.add(rocks(rng, rockSpots(rng)));
  const log = new THREE.Mesh(logGeo(), toon(0xffffff, { vertexColors: true }));
  log.position.set(-12, heightAt(-12, SHORE_Z + 2.5) + 0.25, SHORE_Z + 2.5);
  log.rotation.y = 0.5;
  log.castShadow = log.receiveShadow = true;
  group.add(log);
  const lilies = lilyPads(rng, lilyList(rng));
  group.add(lilies.group);
  return {
    group,
    update(t, focus) {
      lilies.update(t, focus);
    },
  };
}
