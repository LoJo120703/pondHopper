import * as THREE from 'three';
import { mulberry32 } from '../../util/noise.js';
import { part, merge, textTexture } from '../../util/geo.js';
import { toon } from '../../world/materials.js';
import { addPost, addRail } from '../../world/colliders.js';
import { waveHeight } from '../../world/water.js';
import { baseHeight, CREEK_PATHS, OYSTERS } from './terrain.js';
import { DECK_Y, FLOAT_Y, DECK, GANGWAY, FLOAT, BOARDWALK, FUEL, BENCH, TRAPS, CAMP_SIGN, STAIRS } from './layout.js';
import { stairParts } from '../../world/stairs.js';

// Weathered, sun-bleached planks: old Florida fish camp.
const PLANKS = ['#b9ab92', '#a99a80', '#c4b79e', '#9e8f76', '#b3a488'];
const box = new THREE.BoxGeometry(1, 1, 1);
const post = new THREE.CylinderGeometry(0.13, 0.15, 1, 8);

function meshOf(parts, shadows = true) {
  const m = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  m.castShadow = shadows;
  m.receiveShadow = true;
  return m;
}

// Stilt deck + boardwalk + railings.
export function createCampDeck() {
  const rng = mulberry32(51);
  const pick = () => PLANKS[Math.floor(rng() * PLANKS.length)];
  const parts = [];
  // deck planks run along x
  for (let z = DECK.minZ; z < DECK.maxZ - 0.05; z += 0.42) {
    parts.push(part(box, pick(), { x: (DECK.minX + DECK.maxX) / 2, y: DECK_Y - 0.05 + rng() * 0.015, z: z + 0.19, sx: DECK.maxX - DECK.minX + rng() * 0.06, sy: 0.09, sz: 0.37 }));
  }
  // boardwalk planks run across it
  for (let x = BOARDWALK.minX; x < BOARDWALK.maxX - 0.05; x += 0.42) {
    parts.push(part(box, pick(), { x: x + 0.19, y: DECK_Y - 0.05 + rng() * 0.015, z: (BOARDWALK.minZ + BOARDWALK.maxZ) / 2, sx: 0.37, sy: 0.09, sz: BOARDWALK.maxZ - BOARDWALK.minZ + rng() * 0.06 }));
  }
  // stilts down into the mud
  const stilt = (x, z, top = DECK_Y - 0.08) => {
    const bottom = baseHeight(x, z) - 0.6;
    parts.push(part(post, '#6b5a48', { x, y: (top + bottom) / 2, z, sy: top - bottom }));
    // barnacle band just above the mud line
    parts.push(part(new THREE.CylinderGeometry(0.17, 0.17, 0.35, 8), '#d8d2c0', { x, y: Math.max(bottom + 0.8, -0.2), z }));
  };
  for (let x = DECK.minX + 0.2; x <= DECK.maxX; x += 2.25) for (let z = DECK.minZ + 0.2; z <= DECK.maxZ; z += 3.1) stilt(x, z);
  for (let x = BOARDWALK.minX + 0.6; x < BOARDWALK.maxX; x += 2.6) {
    stilt(x, BOARDWALK.minZ + 0.1);
    stilt(x, BOARDWALK.maxZ - 0.1);
  }
  // cross-bracing under the deck
  for (let x = DECK.minX + 0.2; x <= DECK.maxX; x += 4.5) parts.push(part(box, '#7a6852', { x, y: DECK_Y - 0.9, z: (DECK.minZ + DECK.maxZ) / 2, sx: 0.08, sy: 0.12, sz: DECK.maxZ - DECK.minZ, rx: 0.12 }));
  // railings, leaving gaps for the boardwalk and the gangway
  const rail = (ax, az, bx, bz) => {
    addRail(ax, az, bx, bz, 0.06);
    const len = Math.hypot(bx - ax, bz - az);
    const ry = Math.atan2(bx - ax, bz - az);
    parts.push(part(box, '#e8e2d0', { x: (ax + bx) / 2, y: DECK_Y + 0.95, z: (az + bz) / 2, sx: 0.09, sy: 0.08, sz: len, ry }));
    parts.push(part(box, '#d8d0bc', { x: (ax + bx) / 2, y: DECK_Y + 0.5, z: (az + bz) / 2, sx: 0.06, sy: 0.06, sz: len, ry }));
    for (let s = 0; s <= len + 0.01; s += 1.5) {
      const k = len ? s / len : 0;
      parts.push(part(box, '#e8e2d0', { x: ax + (bx - ax) * k, y: DECK_Y + 0.5, z: az + (bz - az) * k, sx: 0.1, sy: 1, sz: 0.1 }));
    }
  };
  rail(DECK.minX, DECK.maxZ, DECK.maxX, DECK.maxZ); // south, over the flats
  rail(DECK.maxX, DECK.maxZ, DECK.maxX, GANGWAY.maxZ); // east, around the gangway gap
  rail(DECK.maxX, GANGWAY.minZ, DECK.maxX, DECK.minZ);
  rail(DECK.minX, DECK.minZ, DECK.minX, BOARDWALK.minZ); // west, around the boardwalk
  rail(DECK.minX, BOARDWALK.maxZ, DECK.minX, DECK.maxZ);
  // low rails along the boardwalk
  for (const z of [BOARDWALK.minZ, BOARDWALK.maxZ]) {
    addRail(BOARDWALK.minX, z, BOARDWALK.maxX, z, 0.05);
    parts.push(part(box, '#cfc6b0', { x: (BOARDWALK.minX + BOARDWALK.maxX) / 2, y: DECK_Y + 0.6, z, sx: BOARDWALK.maxX - BOARDWALK.minX, sy: 0.07, sz: 0.07 }));
    for (let x = BOARDWALK.minX + 0.6; x < BOARDWALK.maxX; x += 2.6) parts.push(part(box, '#cfc6b0', { x, y: DECK_Y + 0.3, z, sx: 0.09, sy: 0.6, sz: 0.09 }));
  }
  // steps down off the end of the boardwalk onto the hammock
  for (const s of STAIRS) parts.push(...stairParts(s, part, box, ['#cfc6b0', '#d8d0bc']));
  // camp clutter: bench, stacked crab traps, a fish-cleaning table, a hanging scale
  parts.push(part(box, '#8a6a4a', { x: BENCH.x, y: DECK_Y + 0.42, z: BENCH.z, sx: 1.6, sy: 0.08, sz: 0.45 }));
  for (const dx of [-0.65, 0.65]) parts.push(part(box, '#6b5236', { x: BENCH.x + dx, y: DECK_Y + 0.2, z: BENCH.z, sx: 0.08, sy: 0.4, sz: 0.4 }));
  for (let i = 0; i < 5; i++) {
    const x = TRAPS.x + (i % 2) * 0.75 - 0.35, y = DECK_Y + 0.25 + Math.floor(i / 2) * 0.48, z = TRAPS.z + (i === 4 ? 0.2 : 0);
    parts.push(part(box, '#c9a23a', { x, y, z, sx: 0.66, sy: 0.44, sz: 0.66 }));
    parts.push(part(box, '#3a3d40', { x, y: y + 0.23, z, sx: 0.7, sy: 0.03, sz: 0.7 }));
  }
  parts.push(part(box, '#e8e2d0', { x: -6.5, y: DECK_Y + 0.85, z: 28.5, sx: 1.4, sy: 0.08, sz: 0.7 }));
  for (const dx of [-0.6, 0.6]) parts.push(part(box, '#cfc6b0', { x: -6.5 + dx, y: DECK_Y + 0.42, z: 28.5, sx: 0.08, sy: 0.84, sz: 0.6 }));
  // weigh station: gallows post, scale and a big hook
  parts.push(part(box, '#6b5a48', { x: 0.7, y: DECK_Y + 1.3, z: 38.6, sx: 0.16, sy: 2.6, sz: 0.16 }));
  parts.push(part(box, '#6b5a48', { x: 1.2, y: DECK_Y + 2.5, z: 38.6, sx: 1.1, sy: 0.14, sz: 0.14 }));
  parts.push(part(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 14), '#e2574c', { x: 1.6, y: DECK_Y + 2.1, z: 38.6, rx: Math.PI / 2 }));
  parts.push(part(new THREE.TorusGeometry(0.1, 0.02, 4, 10, Math.PI * 1.4), '#8f8a80', { x: 1.6, y: DECK_Y + 1.82, z: 38.6 }));
  return meshOf(parts);
}

// Hand-painted sign at the head of the boardwalk.
export function createCampSign() {
  const g = new THREE.Group();
  // a plank board with a painted face on each side, so it reads right from both ways
  const face = toon(0xffffff, {
    map: textTexture(["DOT'S", 'FISH CAMP'], { width: 512, height: 192, bg: '#2f7a8a', fg: '#fff6e0', border: '#e8e2d0', font: '700 64px Fredoka, sans-serif', radius: 18 }),
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.96, 0.06), toon('#e8e2d0'));
  slab.position.y = 2.1;
  g.add(slab);
  for (const side of [1, -1]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), face);
    f.position.set(0, 2.1, side * 0.032);
    if (side < 0) f.rotation.y = Math.PI;
    g.add(f);
  }
  for (const dx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.5, 6), toon('#6b5a48'));
    p.position.set(dx * 1.31, 1.25, 0);
    g.add(p);
  }
  g.position.set(CAMP_SIGN.x, baseHeight(CAMP_SIGN.x, CAMP_SIGN.z), CAMP_SIGN.z);
  addPost(CAMP_SIGN.x, CAMP_SIGN.z - 1.31, 0.12, { boat: false });
  addPost(CAMP_SIGN.x, CAMP_SIGN.z + 1.31, 0.12, { boat: false });
  g.rotation.y = Math.PI / 2;
  return g;
}

// The float dock and fuel pump: they ride on the water, so NOT in the land group.
export function createFloatDock() {
  const rng = mulberry32(77);
  const pick = () => PLANKS[Math.floor(rng() * PLANKS.length)];
  const parts = [];
  for (let x = FLOAT.minX; x < FLOAT.maxX - 0.05; x += 0.42) {
    parts.push(part(box, pick(), { x: x + 0.19, y: FLOAT_Y - 0.05 + rng() * 0.015, z: (FLOAT.minZ + FLOAT.maxZ) / 2, sx: 0.37, sy: 0.09, sz: FLOAT.maxZ - FLOAT.minZ + rng() * 0.06 }));
  }
  // white foam billets underneath
  for (let x = FLOAT.minX + 0.9; x < FLOAT.maxX; x += 2.2) parts.push(part(box, '#eceae2', { x, y: FLOAT_Y - 0.3, z: (FLOAT.minZ + FLOAT.maxZ) / 2, sx: 1.6, sy: 0.4, sz: FLOAT.maxZ - FLOAT.minZ - 0.3 }));
  // tire bumpers + cleats along the mooring side
  for (const x of [6.4, 9, 10.6]) {
    parts.push(part(new THREE.TorusGeometry(0.22, 0.09, 6, 12), '#26272a', { x, y: FLOAT_Y - 0.15, z: FLOAT.maxZ + 0.08 }));
    parts.push(part(box, '#3a3d40', { x, y: FLOAT_Y + 0.04, z: FLOAT.maxZ - 0.2, sx: 0.34, sy: 0.06, sz: 0.08 }));
  }
  // fuel pump
  parts.push(part(box, '#e2574c', { x: FUEL.x, y: FLOAT_Y + 0.62, z: FUEL.z, sx: 0.55, sy: 1.2, sz: 0.4 }));
  parts.push(part(box, '#f4f1e8', { x: FUEL.x, y: FLOAT_Y + 0.95, z: FUEL.z + 0.21, sx: 0.4, sy: 0.3, sz: 0.02 }));
  parts.push(part(box, '#1d1d22', { x: FUEL.x - 0.3, y: FLOAT_Y + 0.7, z: FUEL.z, sx: 0.08, sy: 0.25, sz: 0.12 }));
  parts.push(part(new THREE.TorusGeometry(0.3, 0.03, 4, 10, Math.PI), '#1d1d22', { x: FUEL.x - 0.45, y: FLOAT_Y + 0.45, z: FUEL.z, ry: Math.PI / 2 }));
  // guide pilings the float slides up and down on
  for (const [x, z] of [[FLOAT.minX + 0.4, FLOAT.minZ - 0.25], [FLOAT.maxX - 0.2, FLOAT.minZ - 0.25]]) {
    addPost(x, z, 0.15);
    parts.push(part(post, '#6b5a48', { x, y: 0.4, z, sy: 4.2 }));
    parts.push(part(new THREE.ConeGeometry(0.16, 0.14, 8), '#e8e2d0', { x, y: 2.56, z }));
  }
  // a cooler and a bait well
  parts.push(part(box, '#f1f1ee', { x: 5.2, y: FLOAT_Y + 0.22, z: 32.2, sx: 0.7, sy: 0.42, sz: 0.45 }));
  parts.push(part(box, '#3fa7d6', { x: 5.2, y: FLOAT_Y + 0.45, z: 32.2, sx: 0.72, sy: 0.06, sz: 0.47 }));
  parts.push(part(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 12), '#4f9fa0', { x: 7.2, y: FLOAT_Y + 0.25, z: 31.9 }));
  return meshOf(parts);
}

// Gangway sloping from the deck down to the float.
export function createGangway() {
  const len = GANGWAY.maxX - GANGWAY.minX;
  const width = GANGWAY.maxZ - GANGWAY.minZ;
  const parts = [];
  for (let x = 0; x < len; x += 0.35) parts.push(part(box, PLANKS[Math.floor(x * 7) % PLANKS.length], { x: x + 0.16, y: -0.05, sx: 0.3, sy: 0.06, sz: width }));
  for (const z of [-width / 2, width / 2]) {
    addRail(GANGWAY.minX, GANGWAY.minZ + width / 2 + z, GANGWAY.maxX, GANGWAY.minZ + width / 2 + z, 0.05);
    parts.push(part(box, '#e8e2d0', { x: len / 2, y: 0.85, z, sx: len, sy: 0.07, sz: 0.07 }));
    for (let x = 0.2; x < len; x += 1) parts.push(part(box, '#e8e2d0', { x, y: 0.42, z, sx: 0.07, sy: 0.85, sz: 0.07 }));
  }
  const mesh = meshOf(parts);
  const pivot = new THREE.Group();
  pivot.add(mesh);
  pivot.position.set(GANGWAY.minX, 0, (GANGWAY.minZ + GANGWAY.maxZ) / 2);
  return {
    group: pivot,
    update() {
      const top = DECK_Y;
      pivot.position.y = top;
      const drop = FLOAT_Y - top;
      const ang = Math.atan2(drop, len);
      pivot.rotation.z = ang;
      mesh.scale.x = Math.hypot(drop, len) / len;
    },
  };
}

// Channel day markers on pilings: red triangles right, green squares left,
// heading in from the bay. Pelicans sit on a few of them.
export function createChannelMarkers() {
  const ch = CREEK_PATHS.find((c) => c.channel).samples;
  const spots = [];
  let acc = 0;
  for (let i = 1; i < ch.length; i++) {
    acc += Math.hypot(ch[i].x - ch[i - 1].x, ch[i].z - ch[i - 1].z);
    if (acc < 34) continue;
    acc = 0;
    const a = ch[i - 1], b = ch[i];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    const off = b.hw + 1.5;
    spots.push({ x: b.x + nx * off, z: b.z + nz * off, red: false, ry: Math.atan2(b.x - a.x, b.z - a.z) });
    spots.push({ x: b.x - nx * off, z: b.z - nz * off, red: true, ry: Math.atan2(b.x - a.x, b.z - a.z) });
  }
  const parts = [];
  const birds = [];
  spots.forEach((s, i) => {
    const bottom = baseHeight(s.x, s.z) - 0.5;
    addPost(s.x, s.z, 0.15, { walk: false });
    parts.push(part(post, '#5d4d3c', { x: s.x, y: (2.6 + bottom) / 2, z: s.z, sy: 2.6 - bottom }));
    const signY = 2.2;
    if (s.red) {
      const tri = new THREE.CylinderGeometry(0, 0.5, 0.08, 3);
      parts.push(part(tri, '#e2574c', { x: s.x, y: signY, z: s.z, rx: Math.PI / 2, ry: s.ry }));
    } else parts.push(part(box, '#3fae6a', { x: s.x, y: signY, z: s.z, sx: 0.7, sy: 0.7, sz: 0.06, ry: s.ry }));
    parts.push(part(box, '#f4f1e8', { x: s.x, y: signY - 0.5, z: s.z, sx: 0.3, sy: 0.18, sz: 0.05, ry: s.ry }));
    if (i % 3 === 1) birds.push({ x: s.x, z: s.z, y: 2.62, ry: s.ry + 1.2 });
  });
  const group = new THREE.Group();
  group.add(meshOf(parts));
  birds.forEach((b) => {
    const p = createPelican();
    p.position.set(b.x, b.y, b.z);
    p.rotation.y = b.ry;
    group.add(p);
  });
  return { group, spots };
}

export function createPelican() {
  const parts = [];
  parts.push(part(new THREE.CapsuleGeometry(0.2, 0.42, 4, 8), '#8f8a80', { y: 0.38, z: -0.05, rx: Math.PI / 2 - 0.5 }));
  parts.push(part(new THREE.CapsuleGeometry(0.08, 0.36, 3, 6), '#f1ece0', { y: 0.72, z: 0.18, rx: 0.3 }));
  parts.push(part(new THREE.SphereGeometry(0.11, 8, 6), '#f4e6b8', { y: 0.95, z: 0.24 }));
  parts.push(part(new THREE.ConeGeometry(0.05, 0.5, 5), '#d9a85a', { y: 0.88, z: 0.52, rx: Math.PI / 2 + 0.35 }));
  parts.push(part(new THREE.SphereGeometry(0.07, 6, 5), '#c99a5a', { y: 0.8, z: 0.4, sx: 0.8, sy: 0.6, sz: 1.8 }));
  for (const sx of [-1, 1]) parts.push(part(new THREE.SphereGeometry(0.02, 5, 4), '#1d1a18', { x: sx * 0.08, y: 0.98, z: 0.3 }));
  for (const sx of [-1, 1]) parts.push(part(box, '#6b6660', { x: sx * 0.17, y: 0.42, z: -0.12, sx: 0.05, sy: 0.28, sz: 0.55, rx: -0.4 }));
  parts.push(part(box, '#3a3632', { x: 0, y: 0.18, z: -0.42, sx: 0.18, sy: 0.04, sz: 0.2, rx: -0.6 }));
  const m = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  m.castShadow = true;
  return m;
}

// Old dock pilings poking out of the flats, slowly growing oysters.
export function createOldPilings() {
  const rng = mulberry32(5);
  const parts = [];
  for (const o of OYSTERS.slice(0, 8)) {
    if (rng() < 0.4) continue;
    for (let i = 0; i < 3 + Math.floor(rng() * 3); i++) {
      const x = o.x + (rng() - 0.5) * 6, z = o.z + 4 + rng() * 4;
      const bottom = baseHeight(x, z) - 0.6;
      const top = 0.6 + rng() * 1.2;
      addPost(x, z, 0.17, { walk: false });
      parts.push(part(post, rng() < 0.5 ? '#5d4d3c' : '#6b5a48', { x, y: (top + bottom) / 2, z, sy: top - bottom, rx: (rng() - 0.5) * 0.12, rz: (rng() - 0.5) * 0.12 }));
      parts.push(part(new THREE.CylinderGeometry(0.19, 0.2, 0.5, 7), '#cfc8b4', { x, y: bottom + 0.75, z }));
    }
  }
  return meshOf(parts);
}

// Crab-trap floats bobbing on the flats.
export function createCrabFloats() {
  const rng = mulberry32(12);
  const spots = [];
  for (let i = 0; i < 400 && spots.length < 26; i++) {
    const x = -160 + rng() * 340, z = 70 + rng() * 140;
    const h = baseHeight(x, z);
    if (h > -0.5 || h < -2.3) continue;
    spots.push({ x, z, c: rng() < 0.5 ? '#ff8a3d' : '#f2d23a', p: rng() * 6 });
    addPost(x, z, 0.18, { walk: false });
  }
  const geo = merge([
    part(new THREE.SphereGeometry(0.17, 10, 8), '#ffffff', { y: 0.06, sy: 0.75 }),
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 5), '#ffffff', { y: 0.25 }),
  ]);
  const mesh = new THREE.InstancedMesh(geo, toon(0xffffff, { vertexColors: true }), spots.length);
  const c = new THREE.Color();
  spots.forEach((s, i) => mesh.setColorAt(i, c.set(s.c)));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  return {
    mesh,
    update(t) {
      spots.forEach((s, i) => {
        e.set(Math.sin(t * 1.5 + s.p) * 0.15, 0, Math.cos(t * 1.2 + s.p) * 0.15);
        q.setFromEuler(e);
        p.set(s.x, waveHeight(s.x, s.z, t), s.z);
        m.compose(p, q, sc);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// Boundary buoys: white cans with an orange band, strung across the bay at
// x = ±edge wherever the water is deep enough to float one.
export function createBoundaryBuoys(edge) {
  const spots = [];
  for (const x of [-edge, edge]) {
    for (let z = -40; z < 340; z += 11) {
      if (baseHeight(x, z) < -0.45) {
        spots.push({ x, z, p: (z * 0.37) % 6.28 });
        addPost(x, z, 0.32, { walk: false });
      }
    }
  }
  const geo = merge([
    part(new THREE.CylinderGeometry(0.28, 0.32, 0.5, 10), '#f4f1e8', { y: 0.15 }),
    part(new THREE.CylinderGeometry(0.29, 0.29, 0.16, 10), '#ff7a2f', { y: 0.32 }),
    part(new THREE.ConeGeometry(0.29, 0.28, 10), '#f4f1e8', { y: 0.54 }),
    part(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 5), '#5d5d5d', { y: 0.9 }),
    part(new THREE.SphereGeometry(0.07, 8, 6), '#ff7a2f', { y: 1.16 }),
  ]);
  const mesh = new THREE.InstancedMesh(geo, toon(0xffffff, { vertexColors: true }), spots.length);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  return {
    mesh,
    update(t) {
      spots.forEach((s, i) => {
        e.set(Math.sin(t * 1.1 + s.p) * 0.12, 0, Math.cos(t * 0.9 + s.p) * 0.12);
        q.setFromEuler(e);
        p.set(s.x, waveHeight(s.x, s.z, t) - 0.08, s.z);
        m.compose(p, q, sc);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// Lamp post on the deck corner for the string lights.
export function createDeckLamp() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.8, 6), toon('#5d4d3c'));
  pole.position.y = 1.4;
  g.add(pole);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd08a' }));
  lamp.position.y = 2.85;
  g.add(lamp);
  const light = new THREE.PointLight('#ffc070', 0, 14, 1.6);
  light.position.y = 2.7;
  g.add(light);
  g.position.set(DECK.maxX - 0.3, DECK_Y, DECK.maxZ - 0.3);
  return { group: g, light, top: new THREE.Vector3(DECK.maxX - 0.3, DECK_Y + 2.8, DECK.maxZ - 0.3) };
}
