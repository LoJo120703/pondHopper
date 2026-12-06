import * as THREE from 'three';
import { mulberry32 } from '../util/noise.js';
import { part, merge, textTexture } from '../util/geo.js';
import { toon } from './materials.js';

// Little wooden shop with a counter window, used for every area's shopkeeper.
const DEFAULTS = {
  w: 5.2, d: 4.4,
  boards: ['#c98a5a', '#bf7f50', '#d1966a', '#b9784b'],
  roof: '#3f8f8f', roofLine: '#357a7a', roofRidge: '#2e6a6a', gable: '#d1966a',
  awning: ['#e2574c', '#fff4e0'],
  sign: 'BAIT & TACKLE', signColors: { bg: '#fff1cf', fg: '#7a3f22', border: '#7a4a2a' },
  emblem: 'fish', emblemColor: '#f2b134',
  chalk: ['TODAY', 'worms', 'fresh!', '~ Gil'],
};

export function createShack(opts) {
  const o = { ...DEFAULTS, ...opts };
  const rng = mulberry32(99);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const parts = [];
  const { w, d } = o;
  const wallH = 2.7;
  const floorY = 0.35;
  const boards = o.boards;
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
    parts.push(part(box, o.roof, {
      y: roofTop - Math.sin(slope) * roofLen / 2 + 0.05, z: sz * Math.cos(slope) * roofLen / 2,
      sx: w + overhang * 2, sy: 0.14, sz: roofLen, rx: sz * slope,
    }));
    // shingle lines
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      parts.push(part(box, o.roofLine, {
        y: roofTop - Math.sin(slope) * roofLen * t + 0.13, z: sz * Math.cos(slope) * roofLen * t,
        sx: w + overhang * 2 + 0.02, sy: 0.04, sz: 0.08, rx: sz * slope,
      }));
    }
  }
  parts.push(part(box, o.roofRidge, { y: roofTop + 0.08, sx: w + overhang * 2 + 0.04, sy: 0.14, sz: 0.24 }));
  // gable ends (triangles)
  const tri = new THREE.Shape();
  tri.moveTo(-d / 2, 0);
  tri.lineTo(d / 2, 0);
  tri.lineTo(0, roofRise);
  tri.closePath();
  const triGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.1, bevelEnabled: false });
  for (const sx of [-1, 1]) parts.push(part(triGeo, o.gable, { x: sx * (w / 2 - 0.06) - 0.05 * sx, y: floorY + wallH, ry: Math.PI / 2 * sx }));
  // chimney pipe
  parts.push(part(new THREE.CylinderGeometry(0.12, 0.12, 1.0, 8), '#5a5d63', { x: w / 2 - 0.9, y: roofTop, z: -0.7 }));
  parts.push(part(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 8), '#45474c', { x: w / 2 - 0.9, y: roofTop + 0.52, z: -0.7 }));

  // striped awning over the counter
  const stripes = 8;
  const awW = win.x1 - win.x0 + 0.7;
  for (let i = 0; i < stripes; i++) {
    parts.push(part(box, i % 2 ? o.awning[1] : o.awning[0], {
      x: -awW / 2 + (i + 0.5) * (awW / stripes), y: win.y1 + 0.42, z: d / 2 + 0.45,
      sx: awW / stripes + 0.005, sy: 0.05, sz: 0.95, rx: 0.42,
    }));
    // scalloped edge
    parts.push(part(new THREE.CylinderGeometry(awW / stripes / 2, awW / stripes / 2, 0.05, 8, 1, false, 0, Math.PI), i % 2 ? o.awning[1] : o.awning[0], {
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
    [0, 0, 0, 0, 1, 0].map((i) => (i ? toon(0xffffff, { map: textTexture(o.sign, { width: 680, height: 140, font: '700 74px Fredoka, sans-serif', ...o.signColors }) }) : toon('#7a4a2a'))),
  );
  // clear of the awning: its top edge reaches ~0.06 above the eave, so the board starts above that
  sign.position.set(0, floorY + wallH + 0.55, d / 2 + 0.1);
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
  const fishSign = o.emblem === 'anchor' ? anchorEmblem(o.emblemColor) : new THREE.Mesh(new THREE.ExtrudeGeometry(fishShape, { depth: 0.05, bevelEnabled: false }), toon(o.emblemColor));
  fishSign.position.set(w / 2 + 0.02, floorY + 1.9, 0.6);
  fishSign.rotation.y = Math.PI / 2;
  fishSign.scale.setScalar(1.3);
  group.add(fishSign);

  // chalkboard by the counter
  const chalk = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.95), toon(0xffffff, {
    map: textTexture(o.chalk, { width: 256, height: 320, bg: '#33433a', fg: '#f4f1e4', border: '#8d5c36', font: '600 50px Fredoka, sans-serif', radius: 10 }),
  }));
  chalk.position.set(win.x1 + 0.85, floorY + 0.55, d / 2 + 0.9);
  chalk.rotation.set(-0.18, -0.25, 0);
  group.add(chalk);
  const easel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.05), toon('#6b4529'));
  // the prop leg stands behind the board so it never crosses the lettering
  easel.position.set(win.x1 + 0.85 + 0.03, floorY + 0.45, d / 2 + 0.62);
  easel.rotation.x = 0.3;
  group.add(easel);

  const warm = new THREE.PointLight('#ffd08a', 3, 6, 1.5);
  warm.position.set(0, floorY + 2.2, 0.3);
  group.add(warm);

  group.position.set(o.x, o.groundY - 0.12, o.z);
  group.rotation.y = o.rotY;
  return {
    group,
    floorY,
    chimneyLocal: new THREE.Vector3(w / 2 - 0.9, roofTop + 0.6, -0.7),
    counterLocal: new THREE.Vector3(0, floorY, d / 2 - 0.7),
    light: warm,
  };
}

function anchorEmblem(color) {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  parts.push(part(box, color, { y: 0.05, sx: 0.08, sy: 0.75, sz: 0.05 }));
  parts.push(part(box, color, { y: 0.32, sx: 0.36, sy: 0.07, sz: 0.05 }));
  parts.push(part(new THREE.TorusGeometry(0.08, 0.025, 6, 12), color, { y: 0.48 }));
  parts.push(part(new THREE.TorusGeometry(0.3, 0.04, 6, 16, Math.PI), color, { y: -0.08, rz: Math.PI }));
  const m = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  return m;
}
