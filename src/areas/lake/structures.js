import * as THREE from 'three';
import { addPost as addCollider } from '../../world/colliders.js';
import { mulberry32 } from '../../util/noise.js';
import { part, merge, textTexture } from '../../util/geo.js';
import { toon } from '../../world/materials.js';
import { waveHeight } from '../../world/water.js';
import { heightAt, POINT, CHANNEL } from './terrain.js';
import { DECK_Y, DOCK, PLATFORM, FIRE, TENT, TABLE, FLAG, LANTERN, SHACK, SIGN } from './layout.js';

const PLANKS = ['#a98a6a', '#9c7d5e', '#b39473', '#93765a', '#a88866'];
const box = new THREE.BoxGeometry(1, 1, 1);

function meshOf(parts, shadows = true) {
  const m = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  m.castShadow = shadows;
  m.receiveShadow = true;
  return m;
}

// Weathered grey-brown marina dock with a T end and cleats.
export function createLakeDock() {
  const rng = mulberry32(21);
  const pick = () => PLANKS[Math.floor(rng() * PLANKS.length)];
  const parts = [];
  const run = (cx, width, z0, z1) => {
    for (let z = z0; z < z1 - 0.05; z += 0.42) {
      parts.push(part(box, pick(), { x: cx + (rng() - 0.5) * 0.04, y: DECK_Y - 0.05 + rng() * 0.016, z: z + 0.19, sx: width + rng() * 0.08, sy: 0.09, sz: 0.37, ry: (rng() - 0.5) * 0.02 }));
    }
  };
  run(DOCK.x, DOCK.width, DOCK.zEnd, DOCK.zLand);
  run(PLATFORM.x, PLATFORM.width, PLATFORM.zMin, PLATFORM.zMax);
  const post = new THREE.CylinderGeometry(0.12, 0.14, 1, 8);
  const addPost = (x, z, top) => {
    const bottom = heightAt(x, z) - 0.4;
    parts.push(part(post, '#4d3a2a', { x, y: (top + bottom) / 2, z, sy: top - bottom }));
  };
  for (let z = DOCK.zEnd + 0.4; z <= DOCK.zLand; z += 2.6) {
    addPost(DOCK.x - DOCK.width / 2 - 0.04, z, DECK_Y - 0.06);
    addPost(DOCK.x + DOCK.width / 2 + 0.04, z, DECK_Y - 0.06);
  }
  const pw = PLATFORM.width / 2 + 0.05;
  for (const [x, z] of [[-pw, PLATFORM.zMin], [pw, PLATFORM.zMin], [-pw, PLATFORM.zMax], [pw, PLATFORM.zMax]]) {
    addPost(PLATFORM.x + x, z, DECK_Y + 0.6);
    addCollider(PLATFORM.x + x, z, 0.14);
  }
  for (const sx of [-1, 1]) {
    parts.push(part(box, '#7d6450', { x: DOCK.x + sx * (DOCK.width / 2 + 0.03), y: DECK_Y - 0.13, z: (DOCK.zEnd + DOCK.zLand) / 2, sx: 0.07, sy: 0.2, sz: DOCK.zLand - DOCK.zEnd }));
    parts.push(part(box, '#7d6450', { x: PLATFORM.x + sx * (PLATFORM.width / 2 + 0.03), y: DECK_Y - 0.13, z: (PLATFORM.zMin + PLATFORM.zMax) / 2, sx: 0.07, sy: 0.2, sz: PLATFORM.zMax - PLATFORM.zMin }));
  }
  // cleats + bumpers along the mooring side
  for (const z of [-5.6, -3]) {
    parts.push(part(box, '#3a3d40', { x: PLATFORM.x + PLATFORM.width / 2 - 0.2, y: DECK_Y + 0.05, z, sx: 0.08, sy: 0.06, sz: 0.36 }));
    parts.push(part(new THREE.CylinderGeometry(0.1, 0.1, 0.45, 8), '#f1f1ee', { x: PLATFORM.x + PLATFORM.width / 2 + 0.1, y: DECK_Y - 0.35, z }));
  }
  // red fuel cans + a life ring on a post
  for (const [x, z] of [[DOCK.x - 0.7, 12.2], [DOCK.x - 0.7, 12.8]]) {
    parts.push(part(box, '#d9503f', { x, y: DECK_Y + 0.2, z, sx: 0.32, sy: 0.4, sz: 0.24 }));
    parts.push(part(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 6), '#f2b134', { x: x + 0.08, y: DECK_Y + 0.44, z }));
  }
  parts.push(part(new THREE.TorusGeometry(0.28, 0.07, 6, 16), '#ff6b3d', { x: PLATFORM.x - pw, y: DECK_Y + 0.35, z: PLATFORM.zMin, ry: Math.PI / 2 }));
  // steps up from the beach
  const sy0 = heightAt(DOCK.x, DOCK.zLand + 0.6);
  parts.push(part(box, '#7d6450', { x: DOCK.x, y: sy0 + 0.08, z: DOCK.zLand + 0.6, sx: DOCK.width - 0.2, sy: 0.3, sz: 0.6 }));
  return meshOf(parts);
}

// Campfire: stone ring, crossed logs, flickering flames and a warm light.
export function createCampfire() {
  const group = new THREE.Group();
  const y = heightAt(FIRE.x, FIRE.z);
  group.position.set(FIRE.x, y, FIRE.z);
  const parts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push(part(new THREE.IcosahedronGeometry(0.22, 0), i % 2 ? '#8c8a84' : '#a09d96', { x: Math.cos(a) * 0.8, y: 0.08, z: Math.sin(a) * 0.8, sy: 0.7 }));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    parts.push(part(new THREE.CylinderGeometry(0.09, 0.1, 1.1, 6), '#5a3a24', { y: 0.15, rz: Math.PI / 2, ry: a, rx: 0.15 }));
  }
  // log benches around the fire
  for (const [a, len] of [[0.6, 2.2], [2.5, 1.8], [4.4, 2]]) {
    parts.push(part(new THREE.CylinderGeometry(0.25, 0.27, len, 8), '#7b5434', { x: Math.cos(a) * 2.5, y: 0.25, z: Math.sin(a) * 2.5, rz: Math.PI / 2, ry: -a + Math.PI / 2 }));
  }
  group.add(meshOf(parts));
  const flames = [];
  const fMat1 = new THREE.MeshBasicMaterial({ color: '#ffb02e' });
  const fMat2 = new THREE.MeshBasicMaterial({ color: '#ff6a2a' });
  const fMat3 = new THREE.MeshBasicMaterial({ color: '#fff2a8' });
  [[0, 0.65, 0.32, fMat2], [0.12, 0.5, 0.22, fMat1], [-0.1, 0.45, 0.2, fMat1], [0.02, 0.35, 0.12, fMat3]].forEach(([x, h, r, m], i) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), m);
    f.position.set(x, 0.25 + h / 2, (i - 1.5) * 0.05);
    group.add(f);
    flames.push({ f, h, base: f.position.y });
  });
  const light = new THREE.PointLight('#ffa24a', 2, 14, 1.4);
  light.position.set(0, 1.0, 0);
  group.add(light);
  return {
    group,
    light,
    smoke: new THREE.Vector3(FIRE.x, y + 1.2, FIRE.z),
    update(t) {
      flames.forEach((fl, i) => {
        const s = 0.8 + Math.sin(t * (9 + i * 3) + i) * 0.15 + Math.sin(t * 23 + i * 2) * 0.08;
        fl.f.scale.set(1, s, 1);
        fl.f.position.y = fl.base * (0.95 + (s - 0.8) * 0.4);
        fl.f.rotation.y = t * (1 + i * 0.4);
      });
      light.userData.flicker = 0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 29) * 0.07;
    },
  };
}

export function createCampProps() {
  const parts = [];
  // A-frame tent
  const tent = new THREE.Group();
  const canvas = toon('#ff8a3d', { side: THREE.DoubleSide });
  const half = new THREE.PlaneGeometry(2.6, 1.9);
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(half, canvas);
    p.position.set(sx * 0.62, 0.72, 0);
    p.rotation.set(0, Math.PI / 2, sx * 0.6);
    p.rotation.order = 'YZX';
    p.castShadow = p.receiveShadow = true;
    tent.add(p);
  }
  const back = new THREE.Shape([new THREE.Vector2(-1.2, 0), new THREE.Vector2(1.2, 0), new THREE.Vector2(0, 1.55)]);
  const backMesh = new THREE.Mesh(new THREE.ShapeGeometry(back), toon('#e0702a', { side: THREE.DoubleSide }));
  backMesh.position.z = -1.3;
  tent.add(backMesh);
  const door = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1.2)])), toon('#5a3a24', { side: THREE.DoubleSide }));
  door.position.z = 1.29;
  tent.add(door);
  const flap = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-1.2, 0), new THREE.Vector2(-0.45, 0), new THREE.Vector2(0, 1.55)])), toon('#ff9d55', { side: THREE.DoubleSide }));
  flap.position.z = 1.31;
  tent.add(flap);
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.8, 5), toon('#7b5434'));
  ridge.rotation.x = Math.PI / 2;
  ridge.position.y = 1.52;
  tent.add(ridge);
  tent.position.set(TENT.x, heightAt(TENT.x, TENT.z), TENT.z);
  tent.rotation.y = TENT.rotY;

  // picnic table
  const tx = TABLE.x, tz = TABLE.z, ty = heightAt(tx, tz);
  const tp = [];
  tp.push(part(box, '#a8744a', { y: 0.78, sx: 1.9, sy: 0.07, sz: 0.85 }));
  for (const sz of [-1, 1]) tp.push(part(box, '#9c6b42', { y: 0.45, z: sz * 0.7, sx: 1.9, sy: 0.06, sz: 0.3 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) tp.push(part(box, '#7a5030', { x: sx * 0.75, y: 0.4, z: sz * 0.32, sx: 0.07, sy: 0.85, sz: 0.07, rx: sz * 0.45 }));
  tp.push(part(new THREE.CylinderGeometry(0.12, 0.1, 0.22, 10), '#f1f1ee', { x: 0.4, y: 0.92 }));
  tp.push(part(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), '#3fa7d6', { x: -0.3, y: 0.87, z: 0.15 }));
  const table = meshOf(tp);
  table.position.set(tx, ty, tz);
  table.rotation.y = TABLE.rotY;

  // flag pole with a pennant
  const fy = heightAt(FLAG.x, FLAG.z);
  parts.push(part(new THREE.CylinderGeometry(0.05, 0.07, 6, 8), '#e9e6df', { x: FLAG.x, y: fy + 3, z: FLAG.z }));
  parts.push(part(new THREE.SphereGeometry(0.1, 8, 6), '#f2b134', { x: FLAG.x, y: fy + 6.05, z: FLAG.z }));
  const pennant = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.6, 0.35), new THREE.Vector2(0, 0.7)])), toon('#3fa7d6', { side: THREE.DoubleSide }));
  pennant.position.set(FLAG.x, fy + 5.1, FLAG.z);

  // firewood pile + axe stump beside the marina
  for (let i = 0; i < 7; i++) {
    const row = i < 4 ? 0 : 1;
    parts.push(part(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 7), '#7b5434', { x: SHACK.x + 2.9, y: heightAt(SHACK.x + 2.9, SHACK.z - 2) + 0.14 + row * 0.24, z: SHACK.z - 2.6 + (i % 4) * 0.27 + row * 0.13, rz: Math.PI / 2 }));
  }
  parts.push(part(new THREE.CylinderGeometry(0.3, 0.33, 0.5, 9), '#8a6240', { x: SHACK.x + 2.4, y: heightAt(SHACK.x + 2.4, SHACK.z - 4) + 0.25, z: SHACK.z - 4 }));

  // lantern post at the head of the dock
  const lx = LANTERN.x, lz = LANTERN.z, ly = heightAt(lx, lz);
  parts.push(part(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 6), '#4d3a2a', { x: lx, y: ly + 1.2, z: lz }));
  parts.push(part(box, '#4d3a2a', { x: lx + 0.25, y: ly + 2.35, z: lz, sx: 0.55, sy: 0.07, sz: 0.07 }));
  parts.push(part(new THREE.ConeGeometry(0.17, 0.14, 4), '#2f2a26', { x: lx + 0.5, y: ly + 2.27, z: lz, ry: Math.PI / 4 }));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.2, 0.17), new THREE.MeshBasicMaterial({ color: '#ffd27a' }));
  glass.position.set(lx + 0.5, ly + 2.12, lz);
  const lamp = new THREE.PointLight('#ffcf7a', 0, 9, 1.6);
  lamp.position.copy(glass.position);

  // welcome sign
  const signPost = part(box, '#4d3a2a', { x: SIGN.x, y: heightAt(SIGN.x, SIGN.z) + 0.7, z: SIGN.z, sx: 0.1, sy: 1.4, sz: 0.1 });
  parts.push(signPost);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.6), toon(0xffffff, {
    map: textTexture(['LAKE MIRREN', 'camp island'], { width: 420, height: 150, font: '700 48px Fredoka, sans-serif', bg: '#f3e2b8', fg: '#2f4a7a', border: '#4d3a2a', radius: 14 }),
    side: THREE.DoubleSide,
  }));
  sign.position.set(SIGN.x, heightAt(SIGN.x, SIGN.z) + 1.45, SIGN.z);
  addCollider(SIGN.x, SIGN.z, 0.12); // the post
  sign.rotation.y = 0.25;

  const group = new THREE.Group();
  group.add(meshOf(parts), tent, table, pennant, glass, lamp, sign);
  return {
    group,
    lamp,
    update(t) {
      pennant.rotation.y = Math.sin(t * 1.3) * 0.25 + 0.4;
      pennant.scale.x = 1 + Math.sin(t * 5) * 0.06;
    },
  };
}

// String lights from the marina porch to the dock lantern. Bulbs glow at night.
export function createStringLights(from, to, sag = 0.6) {
  const n = 14;
  const bulbs = [];
  const group = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const p = new THREE.Vector3().lerpVectors(from, to, k);
    p.y -= Math.sin(k * Math.PI) * sag;
    pts.push(p);
  }
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 4), toon('#2f2a26'));
  group.add(wire);
  const colors = ['#ffd27a', '#ff9f7a', '#9fe3ff', '#c8ff9a', '#ffb3e0'];
  for (let i = 1; i < n; i++) {
    const m = new THREE.MeshBasicMaterial({ color: colors[i % colors.length] });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), m);
    b.position.copy(pts[i]).y -= 0.08;
    group.add(b);
    bulbs.push({ m, base: new THREE.Color(colors[i % colors.length]) });
  }
  return {
    group,
    setGlow(night) {
      // dim pastel by day, bright (bloom-catching) at night
      bulbs.forEach((b) => b.m.color.copy(b.base).multiplyScalar(0.55 + night * 1.4));
    },
  };
}

// Striped little lighthouse at the end of Rocky Point.
export function createLighthouse() {
  const x = POINT.bx - 6, z = POINT.bz + 1;
  const y = heightAt(x, z);
  const parts = [];
  const levels = 5;
  for (let i = 0; i < levels; i++) {
    const r0 = 1.3 - i * 0.12, r1 = 1.3 - (i + 1) * 0.12;
    parts.push(part(new THREE.CylinderGeometry(r1, r0, 1.4, 14), i % 2 ? '#d9503f' : '#f4f1e8', { y: 0.7 + i * 1.4 }));
  }
  const top = 0.7 + levels * 1.4 - 0.7;
  parts.push(part(new THREE.CylinderGeometry(0.95, 0.95, 0.15, 14), '#2f3437', { y: top + 0.1 }));
  parts.push(part(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 12), '#2f3437', { y: top + 1.15 }));
  parts.push(part(new THREE.ConeGeometry(0.7, 0.8, 12), '#d9503f', { y: top + 1.6 }));
  parts.push(part(box, '#f4f1e8', { x: 1.35, y: 1, z: 0, sx: 0.08, sy: 1.6, sz: 0.7 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(part(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4), '#2f3437', { x: Math.cos(a) * 0.5, y: top + 0.65, z: Math.sin(a) * 0.5 }));
  }
  const mesh = meshOf(parts);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff2c4' }));
  lamp.position.y = top + 0.65;
  const light = new THREE.PointLight('#ffe9a8', 0, 40, 1.2);
  light.position.y = top + 0.65;
  const group = new THREE.Group();
  group.add(mesh, lamp, light);
  group.position.set(x, y - 0.1, z);
  return {
    group,
    light,
    setNight(night) {
      lamp.material.color.set('#fff2c4').multiplyScalar(0.6 + night * 1.6);
    },
  };
}

// Red/green cans marking both edges of the deep channel; they bob on the swell.
export function createBuoys() {
  const spots = [];
  for (let i = 0; i < CHANNEL.length - 1; i++) {
    const [ax, az] = CHANNEL[i], [bx, bz] = CHANNEL[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let s = 10; s < len; s += 24) {
      const k = s / len;
      const cx = ax + (bx - ax) * k, cz = az + (bz - az) * k;
      spots.push({ x: cx + nx * 16, z: cz + nz * 16, red: true }, { x: cx - nx * 16, z: cz - nz * 16, red: false });
      addCollider(cx + nx * 16, cz + nz * 16, 0.42, { walk: false });
      addCollider(cx - nx * 16, cz - nz * 16, 0.42, { walk: false });
    }
  }
  const geo = merge([
    part(new THREE.CylinderGeometry(0.32, 0.4, 0.9, 10), '#ffffff', { y: 0.35 }),
    part(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 10), '#2f3437', { y: -0.05 }),
    part(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 5), '#2f3437', { y: 1.05 }),
  ]);
  const mesh = new THREE.InstancedMesh(geo, toon(0xffffff, { vertexColors: true }), spots.length);
  const c = new THREE.Color();
  spots.forEach((s, i) => mesh.setColorAt(i, c.set(s.red ? '#e2574c' : '#3fae6a')));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  return {
    mesh,
    update(t) {
      spots.forEach((s, i) => {
        e.set(Math.sin(t * 1.3 + i) * 0.08, 0, Math.cos(t * 1.1 + i) * 0.08);
        q.setFromEuler(e);
        p.set(s.x, waveHeight(s.x, s.z, t), s.z);
        m.compose(p, q, sc);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// A far-shore cabin with its own little dock, for a sense of place.
export function createCabin(x, z, rotY) {
  const y = heightAt(x, z);
  const parts = [];
  parts.push(part(box, '#8a5a3a', { y: 1.3, sx: 4, sy: 2.6, sz: 3.2 }));
  const roof = new THREE.Shape([new THREE.Vector2(-2.4, 0), new THREE.Vector2(2.4, 0), new THREE.Vector2(0, 1.6)]);
  parts.push(part(new THREE.ExtrudeGeometry(roof, { depth: 3.8, bevelEnabled: false }), '#3a5a7a', { y: 2.6, z: -1.9 }));
  parts.push(part(box, '#ffd27a', { x: 0.8, y: 1.5, z: 1.61, sx: 0.7, sy: 0.6, sz: 0.04 }));
  parts.push(part(box, '#5a3a24', { x: -0.8, y: 1.0, z: 1.61, sx: 0.7, sy: 1.6, sz: 0.04 }));
  parts.push(part(box, '#6b6f72', { x: 1.3, y: 3.6, z: -0.6, sx: 0.4, sy: 1.4, sz: 0.4 }));
  const m = meshOf(parts);
  m.position.set(x, y - 0.1, z);
  m.rotation.y = rotY;
  return { mesh: m, chimney: new THREE.Vector3(x, y + 4.5, z) };
}
