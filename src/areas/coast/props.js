import * as THREE from 'three';
import { mulberry32, fbm } from '../../util/noise.js';
import { part, merge, paintGradientY, lumpify } from '../../util/geo.js';
import { toon, addWind } from '../../world/materials.js';
import { compose, forest, rocks, DEFAULT_FLORA, roundTreeGeo } from '../../world/flora.js';
import { baseHeight, creekAt, OYSTERS, HAMMOCK, BARRIER_Z, flatsEdge } from './terrain.js';
import { DECK, BOARDWALK, FLOAT, CAMP_SIGN } from './layout.js';
import { addPost } from '../../world/colliders.js';

const COAST_FLORA = {
  ...DEFAULT_FLORA,
  pine: ['#3f6e3a', '#4a7a40', '#557f45', '#3a6436'],
  oak: ['#3f6a36', '#4a7840', '#3a6232', '#557f45'],
  oak2: ['#4f7a3a', '#5a8642', '#46703a', '#628e4a'],
  birch: ['#4a7240', '#557e48', '#406a38'],
};

const _c = new THREE.Color();

// keep the camp, boardwalk and float clear
function reserved(x, z) {
  if (x > DECK.minX - 2 && x < FLOAT.maxX + 3 && z > DECK.minZ - 2 && z < DECK.maxZ + 3) return true;
  if (x > BOARDWALK.minX - 1 && x < BOARDWALK.maxX && z > BOARDWALK.minZ - 1.4 && z < BOARDWALK.maxZ + 1.4) return true;
  return false;
}

// Thin flat blades fanning out of a clump: spartina (green-gold) or
// black needlerush (taller, darker, spikier).
function marshClumpGeo(rng, { blades = 14, h0 = 0.7, h1 = 1.25, lean = 0.25, bottom = '#4f6a2e', top = '#d4cf7a' }) {
  const pos = [];
  for (let i = 0; i < blades; i++) {
    const a = rng() * Math.PI * 2;
    const r = rng() * 0.32;
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    const h = h0 + rng() * (h1 - h0);
    const w = 0.035 + rng() * 0.02;
    const la = rng() * Math.PI * 2, l = lean * (0.4 + rng() * 0.8);
    const tx = ox + Math.cos(la) * l, tz = oz + Math.sin(la) * l;
    const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, tx, h, tz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = new Float32Array(pos.length);
  for (let i = 0; i < n.length; i += 3) n[i + 1] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  paintGradientY(g, bottom, top, 0, h1);
  return g;
}

function instanced(geo, mat, spots, rng, shadows = false) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
  spots.forEach((s, i) => mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * 6.3, s.s, s.sy ?? s.s)));
  mesh.count = spots.length;
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function marshGrass(rng) {
  const spartina = [], rush = [];
  const R = 210;
  for (let i = 0; i < 160000 && spartina.length + rush.length < 15000; i++) {
    const x = (rng() * 2 - 1) * R, z = -130 + rng() * 260;
    const h = baseHeight(x, z);
    if (h < 0.06 || h > 0.5) continue;
    if (reserved(x, z)) continue;
    if (Math.hypot(x - HAMMOCK.x, z - HAMMOCK.z) < HAMMOCK.r - 2) continue;
    // thickest along the creek banks and the flats edge, where you see it from the boat
    const c = creekAt(x, z);
    const nearWater = (c && c.s < 6) || Math.abs(z - flatsEdge(x)) < 10 || h < 0.1;
    const keep = nearWater ? 1 : 0.18 + 0.3 * fbm(x * 0.05, z * 0.05, 2);
    if (rng() > keep) continue;
    const dark = fbm(x * 0.035, z * 0.035, 3) > 0.58;
    const s = 0.8 + rng() * 0.5;
    (dark ? rush : spartina).push({ x, y: h - 0.05, z, s, sy: s * (0.85 + rng() * 0.3) });
  }
  const group = new THREE.Group();
  const mat = addWind(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), 0.09, 1.3);
  const sp = [marshClumpGeo(rng, {}), marshClumpGeo(rng, { top: '#c9d27a', bottom: '#5a7a34' })];
  const ru = marshClumpGeo(rng, { blades: 16, h0: 1.0, h1: 1.6, lean: 0.1, bottom: '#3d4a2c', top: '#7f8a5a' });
  group.add(instanced(sp[0], mat, spartina.filter((_, i) => i % 2 === 0), rng));
  group.add(instanced(sp[1], mat, spartina.filter((_, i) => i % 2 === 1), rng));
  group.add(instanced(ru, mat, rush, rng));
  return group;
}

// Cabbage palm: a ringed trunk with a round crown of drooping fronds.
function palmGeo(rng, tall = 1) {
  const parts = [];
  const H = (4.2 + rng() * 2.2) * tall;
  const bend = (rng() - 0.5) * 0.5;
  const segs = 6;
  let x = 0, y = 0;
  for (let i = 0; i < segs; i++) {
    const l = H / segs;
    const a = bend * (i / segs);
    parts.push(part(new THREE.CylinderGeometry(0.17, 0.2, l, 7), i % 2 ? '#8a7a62' : '#7a6a54', { x: x + Math.sin(a) * l / 2, y: y + l / 2, rz: -a }));
    x += Math.sin(a) * l;
    y += Math.cos(a) * l;
  }
  // boot of old frond bases under the crown
  parts.push(part(new THREE.CylinderGeometry(0.32, 0.2, 0.6, 7), '#8f7a52', { x, y: y - 0.2 }));
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.3;
    const droop = 0.3 + rng() * 0.6;
    const len = 1.6 + rng() * 0.6;
    const leaf = new THREE.ConeGeometry(0.42, len, 4, 1);
    leaf.scale(1, 1, 0.18);
    leaf.translate(0, len / 2, 0);
    const g = part(leaf, i % 2 ? '#4f7a3a' : '#5f8a44', { x, y: y + 0.15, rz: -(Math.PI / 2 - droop), ry: a });
    // ConeGeometry built along +y; rotate it out sideways then spin around the trunk
    parts.push(g);
  }
  return merge(parts);
}

function palms(rng, spots) {
  const geos = [palmGeo(rng), palmGeo(rng, 1.2), palmGeo(rng, 0.85)];
  const mat = addWind(toon(0xffffff, { vertexColors: true }), 0.004, 0.9);
  const group = new THREE.Group();
  geos.forEach((g, vi) => {
    const list = spots.filter((_, i) => i % geos.length === vi);
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * 6.3, s.s ?? 1));
      addPost(s.x, s.z, 0.28 * (s.s ?? 1), { boat: false }); // palm trunk
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

// Live oak draped in spanish moss.
function liveOakGeo(rng) {
  const base = roundTreeGeo(rng, COAST_FLORA.oak, '#5d4d3c');
  base.scale(1.35, 0.85, 1.35);
  const moss = [];
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2, r = 0.8 + rng() * 1.4;
    const g = new THREE.ConeGeometry(0.16, 0.9 + rng() * 0.5, 4);
    g.rotateX(Math.PI); // hanging down
    moss.push(part(g, '#a9ad92', { x: Math.cos(a) * r, y: 2.6 + rng() * 0.4, z: Math.sin(a) * r }));
  }
  return merge([base, ...moss]);
}

function hammockTrees(rng) {
  const palmSpots = [], oakSpots = [];
  for (let i = 0; i < 400; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (HAMMOCK.r - 1);
    const x = HAMMOCK.x + Math.cos(a) * r, z = HAMMOCK.z + Math.sin(a) * r;
    if (reserved(x, z)) continue;
    // keep a clearing in the middle and a path from the boardwalk
    if (Math.hypot(x - HAMMOCK.x, z - HAMMOCK.z) < 5) continue;
    if (Math.abs(z - 36) < 2.4 && x > HAMMOCK.x) continue;
    // and the camp sign: room around it, and a clear view of it from the boardwalk
    if (Math.hypot(x - CAMP_SIGN.x, z - CAMP_SIGN.z) < 5.5) continue;
    if (x > CAMP_SIGN.x - 3 && z > CAMP_SIGN.z - 4 && z < 38) continue;
    if (rng() < 0.6 && palmSpots.length < 14) palmSpots.push({ x, z, y: baseHeight(x, z) - 0.1, s: 0.9 + rng() * 0.3 });
    else if (oakSpots.length < 4 && r > 7) oakSpots.push({ x, z, y: baseHeight(x, z) - 0.1 });
  }
  return { palmSpots, oakSpots };
}

function mainlandTrees(rng) {
  const pines = [], palmsOut = [], oaks = [];
  for (let i = 0; i < 30000 && pines.length < 900; i++) {
    const x = -420 + rng() * 840, z = -420 + rng() * 260;
    const h = baseHeight(x, z);
    if (h < 0.5) continue;
    const d = fbm(x * 0.02 + 3, z * 0.02, 3);
    if (rng() > d * 1.5) continue;
    if (rng() < 0.12) palmsOut.push({ x, z, y: h - 0.1, s: 1 });
    else if (rng() < 0.1) oaks.push({ x, z, y: h - 0.1 });
    else pines.push({ x, z, y: h - 0.15, scale: 1.25 + rng() * 0.4 });
  }
  // palm islands out in the marsh (little hammocks)
  for (let i = 0; i < 6000 && palmsOut.length < 160; i++) {
    const x = -260 + rng() * 520, z = -120 + rng() * 150;
    const h = baseHeight(x, z);
    if (h < 0.12 || h > 0.4 || reserved(x, z)) continue;
    if (fbm(x * 0.03 + 40, z * 0.03, 3) < 0.66) continue;
    palmsOut.push({ x, z, y: h - 0.1, s: 0.8 + rng() * 0.4 });
  }
  // the barrier island: a few wind-bent palms
  for (let i = 0; i < 4000 && palmsOut.length < 230; i++) {
    const x = -500 + rng() * 1000, z = BARRIER_Z - 30 + rng() * 60;
    const h = baseHeight(x, z);
    if (h < 1.0) continue;
    if (rng() > 0.25) continue;
    palmsOut.push({ x, z, y: h - 0.1, s: 1 + rng() * 0.3 });
  }
  return { pines, palmsOut, oaks };
}

function seaOats(rng) {
  const out = [];
  for (let i = 0; i < 20000 && out.length < 2500; i++) {
    const x = -450 + rng() * 900, z = BARRIER_Z - 34 + rng() * 68;
    const h = baseHeight(x, z);
    if (h < 0.5) continue;
    out.push({ x, y: h - 0.05, z, s: 1.2 + rng() * 0.6 });
  }
  const geo = marshClumpGeo(rng, { blades: 10, h0: 0.6, h1: 1.1, lean: 0.35, bottom: '#8a8a52', top: '#e6d79a' });
  return instanced(geo, addWind(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), 0.12, 1.5), out, rng);
}

function oysterClusters(rng) {
  const spots = [];
  for (const o of OYSTERS) {
    const n = Math.round(o.len * 4);
    for (let i = 0; i < n; i++) {
      const along = (rng() - 0.5) * o.len, across = (rng() - 0.5) * o.hw * 1.4;
      const x = o.x + o.dx * along - o.dz * across, z = o.z + o.dz * along + o.dx * across;
      spots.push({ x, z, y: baseHeight(x, z) - 0.04, s: 0.12 + rng() * 0.18, flat: 0.45 });
    }
  }
  return rocks(rng, spots, () => _c.setHSL(0.11, 0.08 + rng() * 0.05, 0.62 + rng() * 0.16));
}

export function createCoastProps() {
  const rng = mulberry32(4242);
  const group = new THREE.Group();
  group.add(marshGrass(rng));
  const { palmSpots, oakSpots } = hammockTrees(rng);
  const { pines, palmsOut, oaks } = mainlandTrees(rng);
  group.add(palms(rng, [...palmSpots, ...palmsOut]));
  const oakGeo = liveOakGeo(rng);
  const oakMesh = new THREE.InstancedMesh(oakGeo, addWind(toon(0xffffff, { vertexColors: true }), 0.003, 0.8), Math.max(1, oakSpots.length + oaks.length));
  [...oakSpots, ...oaks].forEach((s, i) => {
    const sc = 1 + rng() * 0.3;
    oakMesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * 6.3, sc));
    addPost(s.x, s.z, 0.38 * sc, { boat: false }); // live oak trunk
  });
  oakMesh.castShadow = oakMesh.receiveShadow = true;
  group.add(oakMesh);
  group.add(forest(rng, pines, COAST_FLORA, 1));
  group.add(seaOats(rng));
  group.add(oysterClusters(rng));
  return { group };
}
