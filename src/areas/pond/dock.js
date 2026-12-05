import * as THREE from 'three';
import { addPost as addCollider } from '../../world/colliders.js';
import { mulberry32 } from '../../util/noise.js';
import { part, merge, textTexture } from '../../util/geo.js';
import { toon } from '../../world/materials.js';
import { heightAt, SHORE_Z } from './terrain.js';
import { DECK_Y, DOCK, PLATFORM } from './layout.js';

const PLANKS = ['#b98455', '#ad7a4c', '#c18f5f', '#a37045', '#b4804f', '#c9976a'];

export function createDock() {
  const rng = mulberry32(7);
  const pick = () => PLANKS[Math.floor(rng() * PLANKS.length)];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const parts = [];

  const plankRun = (x0, width, z0, z1) => {
    for (let z = z0; z < z1 - 0.05; z += 0.42) {
      parts.push(part(box, pick(), {
        x: x0 + (rng() - 0.5) * 0.05, y: DECK_Y - 0.05 + rng() * 0.018, z: z + 0.19,
        sx: width + rng() * 0.1, sy: 0.09, sz: 0.37, ry: (rng() - 0.5) * 0.025, rz: (rng() - 0.5) * 0.012,
      }));
    }
  };
  plankRun(0, DOCK.width, DOCK.zEnd, DOCK.zLand);
  plankRun(0, PLATFORM.width, PLATFORM.zMin, PLATFORM.zMax);

  // under-frame
  const len = DOCK.zLand - DOCK.zEnd;
  const midZ = (DOCK.zLand + DOCK.zEnd) / 2;
  for (const sx of [-1, 1]) {
    parts.push(part(box, '#6b4529', { x: sx * (DOCK.width / 2 - 0.25), y: DECK_Y - 0.22, z: midZ, sx: 0.16, sy: 0.24, sz: len }));
    parts.push(part(box, '#8d5c36', { x: sx * (DOCK.width / 2 + 0.03), y: DECK_Y - 0.13, z: midZ, sx: 0.07, sy: 0.2, sz: len }));
    parts.push(part(box, '#8d5c36', { x: sx * (PLATFORM.width / 2 + 0.03), y: DECK_Y - 0.13, z: (PLATFORM.zMin + PLATFORM.zMax) / 2, sx: 0.07, sy: 0.2, sz: PLATFORM.zMax - PLATFORM.zMin }));
  }
  parts.push(part(box, '#8d5c36', { y: DECK_Y - 0.13, z: PLATFORM.zMin - 0.03, sx: PLATFORM.width + 0.1, sy: 0.2, sz: 0.07 }));
  for (const sx of [-1, 1]) {
    parts.push(part(box, '#8d5c36', { x: sx * (PLATFORM.width / 4 + DOCK.width / 4 + 0.03), y: DECK_Y - 0.13, z: PLATFORM.zMax + 0.03, sx: (PLATFORM.width - DOCK.width) / 2, sy: 0.2, sz: 0.07 }));
  }

  // pilings
  const post = new THREE.CylinderGeometry(0.13, 0.15, 1, 8);
  const cap = new THREE.SphereGeometry(0.15, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const addPost = (x, z, top, withCap) => {
    const bottom = heightAt(x, z) - 0.4;
    const h = top - bottom;
    parts.push(part(post, '#5b3b24', { x, y: bottom + h / 2, z, sy: h }));
    if (withCap) parts.push(part(cap, '#4a2f1d', { x, y: top, z }));
    if (top > DECK_Y) addCollider(x, z, 0.15);
  };
  for (let z = DOCK.zEnd + 0.4; z <= DOCK.zLand; z += 2.6) {
    addPost(-DOCK.width / 2 - 0.05, z, DECK_Y - 0.06, false);
    addPost(DOCK.width / 2 + 0.05, z, DECK_Y - 0.06, false);
  }
  const pw = PLATFORM.width / 2 + 0.06;
  [[-pw, PLATFORM.zMin], [pw, PLATFORM.zMin], [-pw, PLATFORM.zMax], [pw, PLATFORM.zMax]].forEach(([x, z]) => addPost(x, z, DECK_Y + 0.7, true));
  addPost(pw, (PLATFORM.zMin + PLATFORM.zMax) / 2, DECK_Y + 0.45, true);
  addPost(-pw, (PLATFORM.zMin + PLATFORM.zMax) / 2, DECK_Y - 0.06, false);
  addPost(-DOCK.width / 2 - 0.05, DOCK.zLand - 0.3, DECK_Y + 0.55, true);
  addPost(DOCK.width / 2 + 0.05, DOCK.zLand - 0.3, DECK_Y + 0.55, true);

  // ladder off the end of the platform
  const lx = -1.6, lz = PLATFORM.zMin - 0.12;
  for (const sx of [-0.28, 0.28]) parts.push(part(box, '#7a5030', { x: lx + sx, y: DECK_Y - 0.6, z: lz, sx: 0.07, sy: 1.9, sz: 0.07 }));
  for (let i = 0; i < 4; i++) parts.push(part(box, '#9a6a40', { x: lx, y: DECK_Y - 0.15 - i * 0.38, z: lz, sx: 0.56, sy: 0.05, sz: 0.06 }));

  // steps from the grass onto the deck
  const sy0 = heightAt(0, DOCK.zLand + 0.6);
  parts.push(part(box, '#a37045', { y: (sy0 + DECK_Y) / 2 - 0.12, z: DOCK.zLand + 0.55, sx: DOCK.width - 0.3, sy: 0.1, sz: 0.5 }));
  parts.push(part(box, '#6b4529', { y: sy0 + 0.05, z: DOCK.zLand + 0.6, sx: DOCK.width - 0.2, sy: 0.3, sz: 0.6 }));

  const group = new THREE.Group();
  const mesh = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  const props = createDockProps();
  group.add(props);
  group.userData.lamp = props.userData.lamp;
  group.userData.glass = props.userData.glass;
  return group;
}

function createDockProps() {
  const group = new THREE.Group();
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const y = DECK_Y;

  // tackle box
  const tx = -2.6, tz = PLATFORM.zMax - 1.0;
  parts.push(part(box, '#3f8a5a', { x: tx, y: y + 0.13, z: tz, sx: 0.55, sy: 0.26, sz: 0.32, ry: 0.3 }));
  parts.push(part(box, '#2f6d46', { x: tx, y: y + 0.27, z: tz, sx: 0.57, sy: 0.04, sz: 0.34, ry: 0.3 }));
  parts.push(part(box, '#d8c27a', { x: tx, y: y + 0.32, z: tz, sx: 0.22, sy: 0.04, sz: 0.04, ry: 0.3 }));

  // bucket
  const bx = -2.0, bz = PLATFORM.zMax - 1.6;
  parts.push(part(new THREE.CylinderGeometry(0.2, 0.16, 0.36, 12, 1, true), '#9aa7b0', { x: bx, y: y + 0.18, z: bz }));
  parts.push(part(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 12), '#5a6a72', { x: bx, y: y + 0.02, z: bz }));
  parts.push(part(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 12), '#3d7ea6', { x: bx, y: y + 0.28, z: bz }));
  parts.push(part(new THREE.TorusGeometry(0.2, 0.012, 4, 16, Math.PI), '#6b7780', { x: bx, y: y + 0.36, z: bz }));

  // coiled rope at the mooring post
  for (let i = 0; i < 3; i++) {
    parts.push(part(new THREE.TorusGeometry(0.22 - i * 0.03, 0.035, 5, 14), '#cfb383', { x: PLATFORM.width / 2 - 0.5, y: y + 0.04 + i * 0.06, z: (PLATFORM.zMin + PLATFORM.zMax) / 2 + 0.6, rx: Math.PI / 2 }));
  }

  // stool on the platform
  const sx = 1.8, sz = PLATFORM.zMin + 1.3;
  parts.push(part(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 10), '#c18f5f', { x: sx, y: y + 0.45, z: sz }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    parts.push(part(box, '#7a5030', { x: sx + Math.cos(a) * 0.14, y: y + 0.22, z: sz + Math.sin(a) * 0.14, sx: 0.04, sy: 0.45, sz: 0.04, rx: Math.sin(a) * 0.15, rz: -Math.cos(a) * 0.15 }));
  }

  // lantern post at the head of the dock
  const lpx = -2.2, lpz = SHORE_Z + 4.5, ly = heightAt(lpx, lpz);
  parts.push(part(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 6), '#5b3b24', { x: lpx, y: ly + 1.2, z: lpz }));
  parts.push(part(box, '#5b3b24', { x: lpx + 0.25, y: ly + 2.35, z: lpz, sx: 0.55, sy: 0.07, sz: 0.07 }));
  parts.push(part(box, '#2f2a26', { x: lpx + 0.5, y: ly + 2.0, z: lpz, sx: 0.22, sy: 0.04, sz: 0.22 }));
  parts.push(part(new THREE.ConeGeometry(0.17, 0.14, 4), '#2f2a26', { x: lpx + 0.5, y: ly + 2.27, z: lpz, ry: Math.PI / 4 }));
  // signpost pointing to the shop
  parts.push(part(box, '#6b4529', { x: 2.2, y: heightAt(2.2, SHORE_Z + 4.2) + 0.6, z: SHORE_Z + 4.2, sx: 0.09, sy: 1.2, sz: 0.09 }));

  const mesh = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.2, 0.17), new THREE.MeshBasicMaterial({ color: '#ffd27a' }));
  glass.position.set(lpx + 0.5, ly + 2.12, lpz);
  group.add(glass);
  const lamp = new THREE.PointLight('#ffcf7a', 0, 9, 1.6);
  lamp.position.copy(glass.position);
  group.add(lamp);
  group.userData.lamp = lamp;
  group.userData.glass = glass;

  // two-faced sign so the arrow reads correctly (and points the right way) from both sides
  const arrow = new THREE.Group();
  const signOpts = { width: 360, height: 100, font: '700 46px Fredoka, sans-serif', radius: 12 };
  const front = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.36), toon(0xffffff, { map: textTexture('BAIT SHOP →', signOpts) }));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.36), toon(0xffffff, { map: textTexture('← BAIT SHOP', signOpts) }));
  back.rotation.y = Math.PI;
  front.position.z = 0.01;
  back.position.z = -0.01;
  front.castShadow = true;
  arrow.add(front, back);
  arrow.position.set(2.2, heightAt(2.2, SHORE_Z + 4.2) + 1.05, SHORE_Z + 4.2);
  arrow.rotation.y = -0.35;
  group.add(arrow);
  return group;
}
