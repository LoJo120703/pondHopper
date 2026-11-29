import * as THREE from 'three';
import { mulberry32, fbm } from '../util/noise.js';
import { part, merge, paintGradientY, lumpify } from '../util/geo.js';
import { toon, addWind } from './materials.js';
import { heightAt, shoreDistance, shoreRadius, pathMask, clearingMask, SHORE_Z } from './terrain.js';
import { waveHeight } from './water.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function compose(x, y, z, ry, s, sy = s, rx = 0, rz = 0) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(s, sy, s);
  return _m.compose(_p, _q, _s);
}

// Keep the dock, clearing and path free of clutter.
function reserved(x, z, pad = 0) {
  if (Math.abs(x) < 5 + pad && z > SHORE_Z - 22 - pad && z < SHORE_Z + 4) return true; // dock + boat lane
  if (x > 1 - pad && x < 12 + pad && z > SHORE_Z - 25 && z < SHORE_Z - 12) return true; // mooring
  if (clearingMask(x, z) > 0.35 - pad * 0.05) return true;
  if (pathMask(x, z) > 0.02) return true;
  return false;
}

// ---------- trees ----------
function pineGeo(rng, palette) {
  const parts = [];
  const trunkH = 1.3;
  parts.push(part(new THREE.CylinderGeometry(0.2, 0.3, trunkH, 6), '#6e4a30', { y: trunkH / 2 }));
  const tiers = 3 + (rng() < 0.5 ? 1 : 0);
  let y = trunkH * 0.65, r = 1.9, h = 2.3;
  for (let i = 0; i < tiers; i++) {
    parts.push(part(new THREE.ConeGeometry(r, h, 8), palette.pine[i % palette.pine.length], { y: y + h / 2, ry: rng() * 3 }));
    y += h * 0.52;
    r *= 0.72;
    h *= 0.86;
  }
  return merge(parts);
}

function roundTreeGeo(rng, colors, trunkColor = '#7a5236') {
  const parts = [];
  const trunkH = 2.2;
  parts.push(part(new THREE.CylinderGeometry(0.18, 0.28, trunkH, 6), trunkColor, { y: trunkH / 2 }));
  parts.push(part(new THREE.CylinderGeometry(0.07, 0.11, 1.2, 5), trunkColor, { x: 0.35, y: trunkH * 0.75, rz: -0.8 }));
  const blob = new THREE.IcosahedronGeometry(1, 1);
  const n = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng();
    const rr = i === 0 ? 0 : 0.9 + rng() * 0.4;
    const s = i === 0 ? 1.65 : 1.0 + rng() * 0.45;
    parts.push(part(lumpify(blob.clone(), 0.18, i + 1), colors[i % colors.length], {
      x: Math.cos(a) * rr, y: trunkH + 1.0 + (i === 0 ? 0.5 : rng() * 0.9), z: Math.sin(a) * rr, sx: s, sy: s * 0.9, sz: s,
    }));
  }
  return merge(parts);
}

function bushGeo(rng, colors) {
  const parts = [];
  const blob = new THREE.IcosahedronGeometry(1, 1);
  const n = 3 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) {
    const s = 0.55 + rng() * 0.35;
    parts.push(part(lumpify(blob.clone(), 0.2, i + 3), colors[i % colors.length], {
      x: (i - n / 2) * 0.55 + rng() * 0.2, y: s * 0.6, z: (rng() - 0.5) * 0.6, sx: s, sy: s * 0.85, sz: s,
    }));
  }
  return merge(parts);
}

function scatterTrees(rng, count) {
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

function buildTrees(rng, palette) {
  const group = new THREE.Group();
  const variants = [
    pineGeo(rng, palette),
    pineGeo(rng, palette),
    roundTreeGeo(rng, palette.oak),
    roundTreeGeo(rng, palette.oak2),
    roundTreeGeo(rng, palette.birch, '#ece6da'),
  ];
  const mat = addWind(toon(0xffffff, { vertexColors: true }), 0.0035, 0.8);
  const spots = scatterTrees(rng, 360);
  const buckets = variants.map(() => []);
  spots.forEach((s) => buckets[Math.floor(rng() * variants.length)].push(s));
  buckets.forEach((list, vi) => {
    const mesh = new THREE.InstancedMesh(variants[vi], mat, list.length);
    list.forEach((s, i) => {
      const sc = 0.85 + rng() * 0.7;
      mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * Math.PI * 2, sc, sc * (0.9 + rng() * 0.25)));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });

  // bushes hug the shore and the clearing edge
  const bushes = [bushGeo(rng, palette.bush), bushGeo(rng, palette.bush2)];
  const bushSpots = [];
  for (let i = 0; i < 900 && bushSpots.length < 170; i++) {
    const a = rng() * Math.PI * 2;
    const r = 60 + rng() * 45;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const d = shoreDistance(x, z);
    if (d > -2.2 || reserved(x, z, 0.5)) continue;
    bushSpots.push({ x, z, y: heightAt(x, z) - 0.05 });
  }
  // a few framing the clearing
  [[-7.5, SHORE_Z + 13], [12.5, SHORE_Z + 13.5], [-8.5, SHORE_Z + 5], [13, SHORE_Z + 4], [10.5, SHORE_Z + 14.5]].forEach(([x, z]) =>
    bushSpots.push({ x, z, y: heightAt(x, z) - 0.05 }));
  const bMat = addWind(toon(0xffffff, { vertexColors: true }), 0.02, 1);
  bushes.forEach((g, vi) => {
    const list = bushSpots.filter((_, i) => i % 2 === vi);
    const mesh = new THREE.InstancedMesh(g, bMat, list.length);
    list.forEach((s, i) => mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * 6, 0.8 + rng() * 0.8)));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

// ---------- grass, flowers ----------
function grassTuftGeo(rng) {
  const pos = [];
  const blades = 6;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rng() * 0.5;
    const h = 0.32 + rng() * 0.28;
    const w = 0.05;
    const ox = Math.cos(a) * 0.07, oz = Math.sin(a) * 0.07;
    const lean = 0.12 + rng() * 0.1;
    const tx = ox + Math.cos(a) * lean, tz = oz + Math.sin(a) * lean;
    const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, tx, h, tz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = new Float32Array(pos.length);
  for (let i = 0; i < n.length; i += 3) n[i + 1] = 1; // up-normals: soft, even shading
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  paintGradientY(g, '#4d8f3a', '#b8e07a', 0, 0.55);
  return g;
}

function buildGrass(rng) {
  const geo = grassTuftGeo(rng);
  const mat = addWind(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), 0.55, 1.2);
  const COUNT = 9000;
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  let n = 0;
  for (let i = 0; i < COUNT * 6 && n < COUNT; i++) {
    // bias towards the clearing so the area you walk in feels lush
    const near = rng() < 0.45;
    const x = near ? 2 + (rng() - 0.5) * 34 : (rng() - 0.5) * 240;
    const z = near ? SHORE_Z + 6 + (rng() - 0.5) * 26 : (rng() - 0.5) * 240;
    const d = shoreDistance(x, z);
    if (d > -0.9) continue;
    if (pathMask(x, z) > 0.2) continue;
    if (Math.abs(x) < 1.6 && z < SHORE_Z + 4) continue; // under dock
    if (x > 4.6 && x < 10.4 && Math.abs(z - (SHORE_Z + 8.5)) < 3.4) continue; // shack
    const patchy = fbm(x * 0.15, z * 0.15, 2);
    if (patchy < 0.38 && rng() < 0.7) continue;
    // shorter, "mowed" grass right where you walk
    const mow = 1 - clearingMask(x, z) * 0.45;
    const s = (0.5 + rng() * 0.55) * mow;
    mesh.setMatrixAt(n, compose(x, heightAt(x, z) - 0.02, z, rng() * 6, s, s * (0.6 + patchy * 0.8)));
    _c.setHSL(0.22 + rng() * 0.06, 0.32 + rng() * 0.16, 0.44 + rng() * 0.14);
    mesh.setColorAt(n, _c);
    n++;
  }
  mesh.count = n;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function buildFlowers(rng) {
  const group = new THREE.Group();
  const stem = new THREE.CylinderGeometry(0.012, 0.012, 0.36, 3);
  stem.translate(0, 0.18, 0);
  const bloom = new THREE.IcosahedronGeometry(0.06, 0);
  bloom.translate(0, 0.38, 0);
  const stemMesh = new THREE.InstancedMesh(stem, toon('#4f8a3a'), 700);
  const bloomMesh = new THREE.InstancedMesh(bloom, toon(0xffffff), 700);
  const colors = ['#ffffff', '#ffd54a', '#ff8fb1', '#b28dff', '#ff6f61', '#fff1a8'];
  let n = 0;
  for (let i = 0; i < 6000 && n < 700; i++) {
    const near = rng() < 0.5;
    const x = near ? 2 + (rng() - 0.5) * 30 : (rng() - 0.5) * 200;
    const z = near ? SHORE_Z + 7 + (rng() - 0.5) * 22 : (rng() - 0.5) * 200;
    if (shoreDistance(x, z) > -1.5 || pathMask(x, z) > 0.1) continue;
    if (x > 4.4 && x < 10.6 && Math.abs(z - (SHORE_Z + 8.5)) < 3.6) continue;
    if (fbm(x * 0.2 + 3, z * 0.2, 2) < 0.52) continue;
    const m = compose(x, heightAt(x, z) - 0.02, z, rng() * 6, 0.8 + rng() * 0.7);
    stemMesh.setMatrixAt(n, m);
    bloomMesh.setMatrixAt(n, m);
    bloomMesh.setColorAt(n, _c.set(colors[Math.floor(rng() * colors.length)]));
    n++;
  }
  stemMesh.count = bloomMesh.count = n;
  stemMesh.frustumCulled = bloomMesh.frustumCulled = false;
  group.add(stemMesh, bloomMesh);
  return group;
}

// ---------- shore life ----------
function reedClusterGeo(rng) {
  const parts = [];
  const blade = new THREE.BoxGeometry(0.035, 1, 0.035);
  const n = 7 + Math.floor(rng() * 5);
  for (let i = 0; i < n; i++) {
    const h = 1.1 + rng() * 1.1;
    const x = (rng() - 0.5) * 0.7, z = (rng() - 0.5) * 0.7;
    const g = part(blade, '#5e9a3e', { x, y: h / 2, z, sy: h, rx: (rng() - 0.5) * 0.25, rz: (rng() - 0.5) * 0.25 });
    paintGradientY(g, '#3f7a35', '#9ccc5c', 0, h);
    parts.push(g);
    if (rng() < 0.35) {
      parts.push(part(new THREE.CapsuleGeometry(0.055, 0.22, 2, 6), '#6b4426', { x, y: h * 0.82, z }));
    }
  }
  return merge(parts);
}

function buildReeds(rng) {
  const geo = reedClusterGeo(rng);
  const geo2 = reedClusterGeo(rng);
  const mat = addWind(toon(0xffffff, { vertexColors: true }), 0.03, 1.1);
  const group = new THREE.Group();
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
  [geo, geo2].forEach((g, vi) => {
    const list = spots.filter((_, i) => i % 2 === vi);
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((s, i) => mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * 6, 0.8 + rng() * 0.5)));
    mesh.castShadow = true;
    group.add(mesh);
  });
  return group;
}

function buildLilies(rng) {
  const padGeo = new THREE.CircleGeometry(0.5, 14, 0.35, Math.PI * 2 - 0.7);
  padGeo.rotateX(-Math.PI / 2);
  const pads = new THREE.InstancedMesh(padGeo, toon(0xffffff, { side: THREE.DoubleSide }), 220);
  const flowerParts = [];
  const petal = new THREE.ConeGeometry(0.06, 0.2, 4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    flowerParts.push(part(petal, i % 2 ? '#ffd1e3' : '#ff9fc4', { x: Math.cos(a) * 0.07, y: 0.08, z: Math.sin(a) * 0.07, rx: Math.sin(a) * 0.6, rz: -Math.cos(a) * 0.6 }));
  }
  flowerParts.push(part(new THREE.IcosahedronGeometry(0.045, 0), '#ffd54a', { y: 0.08 }));
  const flowers = new THREE.InstancedMesh(merge(flowerParts), toon(0xffffff, { vertexColors: true }), 40);
  const list = [];
  for (let g = 0; g < 34; g++) {
    const th = rng() * Math.PI * 2;
    const dIn = 4 + rng() * 10;
    const r = shoreRadius(th) - dIn;
    const cx = Math.cos(th) * r, cz = Math.sin(th) * r;
    if (reserved(cx, cz, 3)) continue;
    const n = 3 + Math.floor(rng() * 6);
    for (let k = 0; k < n && list.length < 220; k++) {
      list.push({ x: cx + (rng() - 0.5) * 3.2, z: cz + (rng() - 0.5) * 3.2, ry: rng() * 6, s: 0.6 + rng() * 0.8, flower: rng() < 0.18 });
    }
  }
  // a little cluster visible from the dock
  for (let k = 0; k < 6; k++) list.push({ x: -6 - rng() * 3, z: SHORE_Z - 6 - rng() * 4, ry: rng() * 6, s: 0.7 + rng() * 0.6, flower: k === 2 });
  pads.count = list.length;
  list.forEach((l, i) => pads.setColorAt(i, _c.setHSL(0.27 + rng() * 0.06, 0.5, 0.36 + rng() * 0.1)));
  const flowerList = list.filter((l) => l.flower).slice(0, 40);
  flowers.count = flowerList.length;
  pads.frustumCulled = flowers.frustumCulled = false;
  pads.receiveShadow = true;
  const group = new THREE.Group();
  group.add(pads, flowers);
  return {
    group,
    update(t) {
      list.forEach((l, i) => {
        const y = waveHeight(l.x, l.z, t) + 0.025;
        pads.setMatrixAt(i, compose(l.x, y, l.z, l.ry + Math.sin(t * 0.3 + i) * 0.05, l.s, 1));
      });
      flowerList.forEach((l, i) => flowers.setMatrixAt(i, compose(l.x, waveHeight(l.x, l.z, t) + 0.03, l.z, l.ry, 1)));
      pads.instanceMatrix.needsUpdate = true;
      flowers.instanceMatrix.needsUpdate = true;
    },
  };
}

function buildRocks(rng) {
  const group = new THREE.Group();
  const geos = [0, 1, 2].map((i) => lumpify(new THREE.IcosahedronGeometry(1, 0), 0.5, i + 7));
  const mat = toon(0xffffff); // non-indexed geometry already gives faceted normals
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
  spots.push({ x: -6.5, z: SHORE_Z + 1.2, y: heightAt(-6.5, SHORE_Z + 1.2), s: 1.0 });
  spots.push({ x: -5.6, z: SHORE_Z + 0.4, y: heightAt(-5.6, SHORE_Z + 0.4), s: 0.55 });
  spots.push({ x: 11.8, z: SHORE_Z + 1.5, y: heightAt(11.8, SHORE_Z + 1.5), s: 0.8 });
  geos.forEach((g, vi) => {
    const list = spots.filter((_, i) => i % 3 === vi);
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, compose(s.x, s.y + s.s * 0.15, s.z, rng() * 6, s.s, s.s * (0.55 + rng() * 0.3), rng() * 0.3, rng() * 0.3));
      mesh.setColorAt(i, _c.setHSL(0.1 + rng() * 0.05, 0.08 + rng() * 0.06, 0.52 + rng() * 0.14));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

function buildLog() {
  const parts = [];
  parts.push(part(new THREE.CylinderGeometry(0.32, 0.36, 4.2, 9), '#7b5434', { rz: Math.PI / 2 }));
  parts.push(part(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 9), '#d9b27a', { x: 2.11, rz: Math.PI / 2 }));
  parts.push(part(new THREE.CylinderGeometry(0.34, 0.34, 0.02, 9), '#d9b27a', { x: -2.11, rz: Math.PI / 2 }));
  parts.push(part(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 5), '#7b5434', { x: 0.7, y: 0.4, rz: -0.6 }));
  const mesh = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  const x = -12, z = SHORE_Z + 2.5;
  mesh.position.set(x, heightAt(x, z) + 0.25, z);
  mesh.rotation.y = 0.5;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export const DEFAULT_FLORA = {
  pine: ['#2f7a4a', '#3a8b52', '#48a05d', '#57b067'],
  oak: ['#5aa64a', '#6cb852', '#4f9a44', '#7fc75c'],
  oak2: ['#7cb648', '#8fc653', '#6aa53f', '#a3d164'],
  birch: ['#a9d15a', '#c2df6c', '#93c24d'],
  bush: ['#4f9a44', '#62ad4e', '#3f8a3e'],
  bush2: ['#6ab04c', '#7fc25a', '#5a9e46'],
};

export function createProps(flora = DEFAULT_FLORA) {
  const rng = mulberry32(1337);
  const group = new THREE.Group();
  group.add(buildTrees(rng, flora));
  group.add(buildGrass(rng));
  group.add(buildFlowers(rng));
  group.add(buildReeds(rng));
  group.add(buildRocks(rng));
  group.add(buildLog());
  const lilies = buildLilies(rng);
  group.add(lilies.group);
  return {
    group,
    update(t) {
      lilies.update(t);
    },
  };
}
