import * as THREE from 'three';
import { mulberry32 } from '../util/noise.js';
import { part, merge, textTexture } from '../util/geo.js';
import { toon } from './materials.js';
import { heightAt, SHORE_Z } from './terrain.js';
import { DECK_Y, DOCK, PLATFORM, SHACK } from './layout.js';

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

// ---------- bait shack ----------
export function createShack() {
  const rng = mulberry32(99);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const parts = [];
  const { w, d } = SHACK;
  const wallH = 2.7;
  const floorY = 0.35;
  const boards = ['#c98a5a', '#bf7f50', '#d1966a', '#b9784b'];
  const board = () => boards[Math.floor(rng() * boards.length)];

  // raised floor
  parts.push(part(box, '#7a5030', { y: floorY / 2, sx: w + 0.4, sy: floorY, sz: d + 0.4 }));
  parts.push(part(box, '#a37045', { y: floorY + 0.02, z: d / 2 + 0.55, sx: w + 0.4, sy: 0.06, sz: 1.1 }));

  // walls of vertical boards; the front has a counter window
  const bw = 0.32;
  const win = { x0: -1.55, x1: 1.55, y0: floorY + 1.0, y1: floorY + 2.15 };
  for (let x = -w / 2 + bw / 2; x < w / 2; x += bw) {
    const c = board();
    // back
    parts.push(part(box, c, { x, y: floorY + wallH / 2, z: -d / 2 + 0.06, sx: bw - 0.02, sy: wallH, sz: 0.12 }));
    // front, split around the window
    if (x > win.x0 && x < win.x1) {
      parts.push(part(box, c, { x, y: floorY + (win.y0 - floorY) / 2, z: d / 2 - 0.06, sx: bw - 0.02, sy: win.y0 - floorY, sz: 0.12 }));
      parts.push(part(box, c, { x, y: (win.y1 + floorY + wallH) / 2, z: d / 2 - 0.06, sx: bw - 0.02, sy: floorY + wallH - win.y1, sz: 0.12 }));
    } else {
      parts.push(part(box, c, { x, y: floorY + wallH / 2, z: d / 2 - 0.06, sx: bw - 0.02, sy: wallH, sz: 0.12 }));
    }
  }
  for (let z = -d / 2 + bw / 2; z < d / 2; z += bw) {
    const c = board();
    parts.push(part(box, c, { x: -w / 2 + 0.06, y: floorY + wallH / 2, z, sx: 0.12, sy: wallH, sz: bw - 0.02 }));
    parts.push(part(box, c, { x: w / 2 - 0.06, y: floorY + wallH / 2, z, sx: 0.12, sy: wallH, sz: bw - 0.02 }));
  }
  // dark interior so the window reads as depth
  parts.push(part(box, '#4a2f22', { y: floorY + wallH / 2, z: -d / 2 + 0.14, sx: w - 0.3, sy: wallH - 0.1, sz: 0.04 }));
  // corner trims
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => parts.push(part(box, '#f1e4c8', { x: sx * w / 2, y: floorY + wallH / 2, z: sz * d / 2, sx: 0.16, sy: wallH, sz: 0.16 })));
  // window frame + counter
  parts.push(part(box, '#f1e4c8', { y: win.y1 + 0.06, z: d / 2 + 0.02, sx: win.x1 - win.x0 + 0.3, sy: 0.12, sz: 0.1 }));
  for (const x of [win.x0 - 0.08, win.x1 + 0.08]) parts.push(part(box, '#f1e4c8', { x, y: (win.y0 + win.y1) / 2, z: d / 2 + 0.02, sx: 0.12, sy: win.y1 - win.y0, sz: 0.1 }));
  parts.push(part(box, '#8d5c36', { y: win.y0 - 0.02, z: d / 2 + 0.2, sx: win.x1 - win.x0 + 0.5, sy: 0.1, sz: 0.55 }));
  parts.push(part(box, '#6b4529', { x: -1.2, y: win.y0 - 0.25, z: d / 2 + 0.38, sx: 0.08, sy: 0.4, sz: 0.08, rx: 0.6 }));
  parts.push(part(box, '#6b4529', { x: 1.2, y: win.y0 - 0.25, z: d / 2 + 0.38, sx: 0.08, sy: 0.4, sz: 0.08, rx: 0.6 }));

  // shelves inside with colorful stock
  for (let s = 0; s < 2; s++) {
    const sy = floorY + 1.25 + s * 0.55;
    parts.push(part(box, '#8d5c36', { y: sy, z: -d / 2 + 0.35, sx: w - 0.6, sy: 0.05, sz: 0.4 }));
    for (let i = 0; i < 9; i++) {
      const c = ['#e2574c', '#f2b134', '#3fa7d6', '#59cd90', '#ffffff', '#b07cc6'][Math.floor(rng() * 6)];
      const h = 0.15 + rng() * 0.2;
      parts.push(part(box, c, { x: -w / 2 + 0.6 + i * 0.47 + rng() * 0.1, y: sy + h / 2 + 0.03, z: -d / 2 + 0.35, sx: 0.18 + rng() * 0.12, sy: h, sz: 0.2 }));
    }
  }
  // a few rods leaning in the back corner
  for (let i = 0; i < 4; i++) parts.push(part(new THREE.CylinderGeometry(0.015, 0.025, 2.2, 4), ['#2b3a55', '#e0b13a', '#c0392b', '#8a6a44'][i], { x: w / 2 - 0.4 - i * 0.12, y: floorY + 1.1, z: -d / 2 + 0.3, rz: 0.12 + i * 0.03 }));

  // gable roof
  const roofRise = 1.1, overhang = 0.55;
  const slope = Math.atan2(roofRise, d / 2);
  const roofLen = Math.hypot(roofRise, d / 2) + overhang;
  const roofTop = floorY + wallH + roofRise;
  for (const sz of [-1, 1]) {
    parts.push(part(box, '#3f8f8f', {
      y: roofTop - Math.sin(slope) * roofLen / 2 + 0.05, z: sz * Math.cos(slope) * roofLen / 2,
      sx: w + overhang * 2, sy: 0.14, sz: roofLen, rx: sz * slope,
    }));
    // shingle lines
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      parts.push(part(box, '#357a7a', {
        y: roofTop - Math.sin(slope) * roofLen * t + 0.13, z: sz * Math.cos(slope) * roofLen * t,
        sx: w + overhang * 2 + 0.02, sy: 0.04, sz: 0.08, rx: sz * slope,
      }));
    }
  }
  parts.push(part(box, '#2e6a6a', { y: roofTop + 0.08, sx: w + overhang * 2 + 0.04, sy: 0.14, sz: 0.24 }));
  // gable ends (triangles)
  const tri = new THREE.Shape();
  tri.moveTo(-d / 2, 0);
  tri.lineTo(d / 2, 0);
  tri.lineTo(0, roofRise);
  tri.closePath();
  const triGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.1, bevelEnabled: false });
  for (const sx of [-1, 1]) parts.push(part(triGeo, '#d1966a', { x: sx * (w / 2 - 0.06) - 0.05 * sx, y: floorY + wallH, ry: Math.PI / 2 * sx }));
  // chimney pipe
  parts.push(part(new THREE.CylinderGeometry(0.12, 0.12, 1.0, 8), '#5a5d63', { x: w / 2 - 0.9, y: roofTop, z: -0.7 }));
  parts.push(part(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 8), '#45474c', { x: w / 2 - 0.9, y: roofTop + 0.52, z: -0.7 }));

  // striped awning over the counter
  const stripes = 8;
  const awW = win.x1 - win.x0 + 0.7;
  for (let i = 0; i < stripes; i++) {
    parts.push(part(box, i % 2 ? '#fff4e0' : '#e2574c', {
      x: -awW / 2 + (i + 0.5) * (awW / stripes), y: win.y1 + 0.42, z: d / 2 + 0.45,
      sx: awW / stripes + 0.005, sy: 0.05, sz: 0.95, rx: 0.42,
    }));
    // scalloped edge
    parts.push(part(new THREE.CylinderGeometry(awW / stripes / 2, awW / stripes / 2, 0.05, 8, 1, false, 0, Math.PI), i % 2 ? '#fff4e0' : '#e2574c', {
      x: -awW / 2 + (i + 0.5) * (awW / stripes), y: win.y1 + 0.22, z: d / 2 + 0.88, rx: Math.PI / 2 + 0.42, ry: 0,
    }));
  }

  // crates and barrel beside the shack
  const crate = (x, y, z, s, ry) => {
    parts.push(part(box, '#b9874f', { x, y: y + s / 2, z, sx: s, sy: s, sz: s, ry }));
    parts.push(part(box, '#8d5c36', { x, y: y + s / 2, z, sx: s + 0.02, sy: s * 0.18, sz: s + 0.02, ry }));
  };
  crate(-w / 2 - 0.6, 0, d / 2 + 0.2, 0.7, 0.2);
  crate(-w / 2 - 0.55, 0.7, d / 2 + 0.25, 0.5, -0.3);
  crate(-w / 2 - 0.4, 0, d / 2 - 0.75, 0.6, 0.5);
  parts.push(part(new THREE.CylinderGeometry(0.33, 0.33, 0.85, 12), '#8d5c36', { x: w / 2 + 0.55, y: 0.43, z: d / 2 - 0.1 }));
  for (const yy of [0.18, 0.68]) parts.push(part(new THREE.CylinderGeometry(0.345, 0.345, 0.06, 12), '#4a4d52', { x: w / 2 + 0.55, y: yy, z: d / 2 - 0.1 }));

  const group = new THREE.Group();
  const mesh = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // painted sign above the awning
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.7, 0.08),
    [0, 0, 0, 0, 1, 0].map((i) => (i ? toon(0xffffff, { map: textTexture('BAIT & TACKLE', { width: 680, height: 140, font: '700 74px Fredoka, sans-serif', bg: '#fff1cf', fg: '#7a3f22', border: '#7a4a2a' }) }) : toon('#7a4a2a'))),
  );
  sign.position.set(0, floorY + wallH + 0.35, d / 2 + 0.1);
  sign.castShadow = true;
  group.add(sign);

  // fish-shaped shingle on the side wall
  const fishShape = new THREE.Shape();
  fishShape.moveTo(-0.55, 0);
  fishShape.quadraticCurveTo(-0.1, 0.32, 0.4, 0.05);
  fishShape.lineTo(0.62, 0.22);
  fishShape.lineTo(0.58, -0.2);
  fishShape.lineTo(0.4, -0.05);
  fishShape.quadraticCurveTo(-0.1, -0.32, -0.55, 0);
  const fishSign = new THREE.Mesh(new THREE.ExtrudeGeometry(fishShape, { depth: 0.05, bevelEnabled: false }), toon('#f2b134'));
  fishSign.position.set(w / 2 + 0.02, floorY + 1.9, 0.6);
  fishSign.rotation.y = Math.PI / 2;
  fishSign.scale.setScalar(1.3);
  group.add(fishSign);

  // chalkboard by the counter
  const chalk = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.95), toon(0xffffff, {
    map: textTexture(['TODAY', 'worms', 'fresh!', '~ Gil'], { width: 256, height: 320, bg: '#33433a', fg: '#f4f1e4', border: '#8d5c36', font: '600 50px Fredoka, sans-serif', radius: 10 }),
  }));
  chalk.position.set(win.x1 + 0.85, floorY + 0.55, d / 2 + 0.9);
  chalk.rotation.set(-0.18, -0.25, 0);
  group.add(chalk);
  const easel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.05), toon('#6b4529'));
  easel.position.set(win.x1 + 0.85, floorY + 0.45, d / 2 + 0.98);
  easel.rotation.x = 0.25;
  group.add(easel);

  const warm = new THREE.PointLight('#ffd08a', 3, 6, 1.5);
  warm.position.set(0, floorY + 2.2, 0.3);
  group.add(warm);

  group.position.set(SHACK.x, heightAt(SHACK.x, SHACK.z) - 0.12, SHACK.z);
  group.rotation.y = SHACK.rotY;
  return {
    group,
    floorY,
    chimneyLocal: new THREE.Vector3(w / 2 - 0.9, roofTop + 0.6, -0.7),
    counterLocal: new THREE.Vector3(0, floorY, d / 2 - 0.7),
    light: warm,
  };
}
