import * as THREE from 'three';
import { part, merge, paintGradientY, lumpify } from '../util/geo.js';
import { toon, addWind } from './materials.js';
import { waveHeight } from './water.js';
import { addPost } from './colliders.js';

// Shared low-poly plant and rock builders. Areas decide *where* things go and
// hand spot lists to these, which bake them into instanced meshes.

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export function compose(x, y, z, ry, s, sy = s, rx = 0, rz = 0) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(s, sy, s);
  return _m.compose(_p, _q, _s);
}

export const DEFAULT_FLORA = {
  pine: ['#2f7a4a', '#3a8b52', '#48a05d', '#57b067'],
  oak: ['#5aa64a', '#6cb852', '#4f9a44', '#7fc75c'],
  oak2: ['#7cb648', '#8fc653', '#6aa53f', '#a3d164'],
  birch: ['#a9d15a', '#c2df6c', '#93c24d'],
  bush: ['#4f9a44', '#62ad4e', '#3f8a3e'],
  bush2: ['#6ab04c', '#7fc25a', '#5a9e46'],
};

// ---------- geometry ----------
export function pineGeo(rng, palette, tall = 1) {
  const parts = [];
  const trunkH = 1.3 * tall;
  parts.push(part(new THREE.CylinderGeometry(0.2, 0.3, trunkH, 6), '#6e4a30', { y: trunkH / 2 }));
  const tiers = 3 + (rng() < 0.5 ? 1 : 0) + (tall > 1.2 ? 1 : 0);
  let y = trunkH * 0.65, r = 1.9, h = 2.3 * tall;
  for (let i = 0; i < tiers; i++) {
    parts.push(part(new THREE.ConeGeometry(r, h, 8), palette.pine[i % palette.pine.length], { y: y + h / 2, ry: rng() * 3 }));
    y += h * 0.52;
    r *= 0.72;
    h *= 0.86;
  }
  return merge(parts);
}

export function roundTreeGeo(rng, colors, trunkColor = '#7a5236') {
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

export function bushGeo(rng, colors) {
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

export function grassTuftGeo(rng) {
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

export function reedClusterGeo(rng) {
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

export function logGeo() {
  const parts = [];
  parts.push(part(new THREE.CylinderGeometry(0.32, 0.36, 4.2, 9), '#7b5434', { rz: Math.PI / 2 }));
  parts.push(part(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 9), '#d9b27a', { x: 2.11, rz: Math.PI / 2 }));
  parts.push(part(new THREE.CylinderGeometry(0.34, 0.34, 0.02, 9), '#d9b27a', { x: -2.11, rz: Math.PI / 2 }));
  parts.push(part(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 5), '#7b5434', { x: 0.7, y: 0.4, rz: -0.6 }));
  return merge(parts);
}

// ---------- instanced fields ----------
// spots: [{x, y, z}] — mixes pines and broadleaf trees; pineShare 0..1
export function forest(rng, spots, flora = DEFAULT_FLORA, pineShare = 0.4) {
  const group = new THREE.Group();
  const pines = [pineGeo(rng, flora), pineGeo(rng, flora), pineGeo(rng, flora, 1.35)];
  const broad = [roundTreeGeo(rng, flora.oak), roundTreeGeo(rng, flora.oak2), roundTreeGeo(rng, flora.birch, '#ece6da')];
  const variants = [...pines, ...broad];
  const mat = addWind(toon(0xffffff, { vertexColors: true }), 0.0035, 0.8);
  const buckets = variants.map(() => []);
  spots.forEach((s) => {
    const v = rng() < pineShare ? Math.floor(rng() * pines.length) : pines.length + Math.floor(rng() * broad.length);
    buckets[v].push(s);
  });
  buckets.forEach((list, vi) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(variants[vi], mat, list.length);
    list.forEach((s, i) => {
      const sc = (s.scale ?? 1) * (0.85 + rng() * 0.7);
      mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * Math.PI * 2, sc, sc * (0.9 + rng() * 0.25)));
      // Walk radius follows the foliage at head height, not just the trunk, so
      // the player can't stand inside a pine's low skirt or a broadleaf crown.
      addPost(s.x, s.z, (vi < pines.length ? 1.15 : 0.7) * sc, { boat: false });
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  return group;
}

export function bushes(rng, spots, flora = DEFAULT_FLORA) {
  const group = new THREE.Group();
  const geos = [bushGeo(rng, flora.bush), bushGeo(rng, flora.bush2)];
  const mat = addWind(toon(0xffffff, { vertexColors: true }), 0.02, 1);
  geos.forEach((g, vi) => {
    const list = spots.filter((_, i) => i % 2 === vi);
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((s, i) => {
      const sc = s.s ?? 0.8 + rng() * 0.8;
      mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * 6, sc));
      addPost(s.x, s.z, 0.85 * sc, { boat: false }); // bushes are solid too
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

// spots: [{x, y, z, s, sy}]
export function grass(rng, spots) {
  const mat = addWind(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), 0.55, 1.2);
  const mesh = new THREE.InstancedMesh(grassTuftGeo(rng), mat, Math.max(1, spots.length));
  spots.forEach((s, i) => {
    mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * 6, s.s, s.sy));
    _c.setHSL(0.22 + rng() * 0.06, 0.32 + rng() * 0.16, 0.44 + rng() * 0.14);
    mesh.setColorAt(i, _c);
  });
  mesh.count = spots.length;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

export function flowers(rng, spots) {
  const group = new THREE.Group();
  const stem = new THREE.CylinderGeometry(0.012, 0.012, 0.36, 3);
  stem.translate(0, 0.18, 0);
  const bloom = new THREE.IcosahedronGeometry(0.06, 0);
  bloom.translate(0, 0.38, 0);
  const n = Math.max(1, spots.length);
  const stemMesh = new THREE.InstancedMesh(stem, toon('#4f8a3a'), n);
  const bloomMesh = new THREE.InstancedMesh(bloom, toon(0xffffff), n);
  const colors = ['#ffffff', '#ffd54a', '#ff8fb1', '#b28dff', '#ff6f61', '#fff1a8'];
  spots.forEach((s, i) => {
    const m = compose(s.x, s.y, s.z, rng() * 6, 0.8 + rng() * 0.7);
    stemMesh.setMatrixAt(i, m);
    bloomMesh.setMatrixAt(i, m);
    bloomMesh.setColorAt(i, _c.set(colors[Math.floor(rng() * colors.length)]));
  });
  stemMesh.count = bloomMesh.count = spots.length;
  stemMesh.frustumCulled = bloomMesh.frustumCulled = false;
  group.add(stemMesh, bloomMesh);
  return group;
}

export function reeds(rng, spots) {
  const geos = [reedClusterGeo(rng), reedClusterGeo(rng)];
  const mat = addWind(toon(0xffffff, { vertexColors: true }), 0.03, 1.1);
  const group = new THREE.Group();
  geos.forEach((g, vi) => {
    const list = spots.filter((_, i) => i % 2 === vi);
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((s, i) => mesh.setMatrixAt(i, compose(s.x, s.y, s.z, rng() * 6, s.s ?? 0.8 + rng() * 0.5)));
    mesh.castShadow = true;
    group.add(mesh);
  });
  return group;
}

// list: [{x, z, ry, s, flower}] — bobs on the swell
export function lilyPads(rng, list) {
  const padGeo = new THREE.CircleGeometry(0.5, 14, 0.35, Math.PI * 2 - 0.7);
  padGeo.rotateX(-Math.PI / 2);
  const pads = new THREE.InstancedMesh(padGeo, toon(0xffffff, { side: THREE.DoubleSide }), Math.max(1, list.length));
  const flowerParts = [];
  const petal = new THREE.ConeGeometry(0.06, 0.2, 4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    flowerParts.push(part(petal, i % 2 ? '#ffd1e3' : '#ff9fc4', { x: Math.cos(a) * 0.07, y: 0.08, z: Math.sin(a) * 0.07, rx: Math.sin(a) * 0.6, rz: -Math.cos(a) * 0.6 }));
  }
  flowerParts.push(part(new THREE.IcosahedronGeometry(0.045, 0), '#ffd54a', { y: 0.08 }));
  const flowerList = list.filter((l) => l.flower);
  const flowersMesh = new THREE.InstancedMesh(merge(flowerParts), toon(0xffffff, { vertexColors: true }), Math.max(1, flowerList.length));
  pads.count = list.length;
  flowersMesh.count = flowerList.length;
  list.forEach((l, i) => pads.setColorAt(i, _c.setHSL(0.27 + rng() * 0.06, 0.5, 0.36 + rng() * 0.1)));
  pads.frustumCulled = flowersMesh.frustumCulled = false;
  pads.receiveShadow = true;
  const group = new THREE.Group();
  group.add(pads, flowersMesh);
  return {
    group,
    update(t, focus) {
      list.forEach((l, i) => {
        // skip far pads, they won't be seen bobbing
        if (focus && Math.abs(l.x - focus.x) + Math.abs(l.z - focus.z) > 140 && t > 0.5) return;
        pads.setMatrixAt(i, compose(l.x, waveHeight(l.x, l.z, t) + 0.025, l.z, l.ry + Math.sin(t * 0.3 + i) * 0.05, l.s, 1));
      });
      flowerList.forEach((l, i) => flowersMesh.setMatrixAt(i, compose(l.x, waveHeight(l.x, l.z, t) + 0.03, l.z, l.ry, 1)));
      pads.instanceMatrix.needsUpdate = true;
      flowersMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// spots: [{x, y, z, s}]; tint picks the stone color
export function rocks(rng, spots, tint = () => _c.setHSL(0.1 + rng() * 0.05, 0.08 + rng() * 0.06, 0.52 + rng() * 0.14)) {
  const group = new THREE.Group();
  const geos = [0, 1, 2].map((i) => lumpify(new THREE.IcosahedronGeometry(1, 0), 0.5, i + 7));
  const mat = toon(0xffffff); // non-indexed geometry already gives faceted normals
  geos.forEach((g, vi) => {
    const list = spots.filter((_, i) => i % 3 === vi);
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, compose(s.x, s.y + s.s * 0.15, s.z, rng() * 6, s.s, s.s * (s.flat ?? 0.55 + rng() * 0.3), rng() * 0.3, rng() * 0.3));
      mesh.setColorAt(i, tint(s));
      // solid underfoot: the player walks around a stone instead of through it
      // (boats keep the terrain-shaped boulders they already bump off)
      if (s.s >= 0.2) addPost(s.x, s.z, 0.8 * s.s, { boat: false });
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}
