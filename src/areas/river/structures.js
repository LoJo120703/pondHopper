import * as THREE from 'three';
import { addPost as addCollider } from '../../world/colliders.js';
import { mulberry32 } from '../../util/noise.js';
import { part, merge, textTexture } from '../../util/geo.js';
import { createSignboard } from '../../world/signboard.js';
import { toon } from '../../world/materials.js';
import { sharedUniforms } from '../../world/materials.js';
import { heightAt, FALLS, BRIDGE_Z, river } from './terrain.js';
import { DECK_Y, DOCK, PLATFORM, MILLHOUSE, WHEEL, LANTERN, BENCH, WOODPILE, STAIRS } from './layout.js';
import { stairParts } from '../../world/stairs.js';

const PLANKS = ['#a98a6a', '#9c7d5e', '#b39473', '#93765a', '#a88866'];
const STONES = ['#9a958c', '#8a857c', '#a8a297', '#7f7a72', '#b0aa9e'];
const box = new THREE.BoxGeometry(1, 1, 1);

function meshOf(parts, shadows = true) {
  const m = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  m.castShadow = shadows;
  m.receiveShadow = true;
  return m;
}

// Plank dock out from the mill bank, with a wider mooring platform at the end.
export function createRiverDock() {
  const rng = mulberry32(31);
  const pick = () => PLANKS[Math.floor(rng() * PLANKS.length)];
  const parts = [];
  // planks run across the dock (along z), laid out along x
  const run = (r) => {
    for (let x = r.minX; x < r.maxX - 0.05; x += 0.42) {
      parts.push(part(box, pick(), { x: x + 0.19, y: DECK_Y - 0.05 + rng() * 0.016, z: (r.minZ + r.maxZ) / 2 + (rng() - 0.5) * 0.04, sx: 0.37, sy: 0.09, sz: r.maxZ - r.minZ + rng() * 0.08, ry: (rng() - 0.5) * 0.02 }));
    }
  };
  run(DOCK);
  run(PLATFORM);
  const post = new THREE.CylinderGeometry(0.12, 0.14, 1, 8);
  const addPost = (x, z, top) => {
    const bottom = heightAt(x, z) - 0.4;
    parts.push(part(post, '#4d3a2a', { x, y: (top + bottom) / 2, z, sy: top - bottom }));
  };
  for (let x = DOCK.minX + 1.5; x <= DOCK.maxX; x += 2.4) {
    addPost(x, DOCK.minZ - 0.04, DECK_Y - 0.06);
    addPost(x, DOCK.maxZ + 0.04, DECK_Y - 0.06);
  }
  for (const [x, z] of [[PLATFORM.minX, PLATFORM.minZ], [PLATFORM.maxX, PLATFORM.minZ], [PLATFORM.minX, PLATFORM.maxZ], [PLATFORM.maxX, PLATFORM.maxZ]]) {
    addPost(x, z, DECK_Y + 0.6);
    addCollider(x, z, 0.14);
  }
  // cleats + bumpers on the mooring side
  for (const x of [-18, -15.6]) {
    parts.push(part(box, '#3a3d40', { x, y: DECK_Y + 0.05, z: PLATFORM.maxZ - 0.2, sx: 0.36, sy: 0.06, sz: 0.08 }));
    parts.push(part(new THREE.CylinderGeometry(0.1, 0.1, 0.45, 8), '#f1f1ee', { x, y: DECK_Y - 0.35, z: PLATFORM.maxZ + 0.1 }));
  }
  parts.push(part(new THREE.TorusGeometry(0.28, 0.07, 6, 16), '#ff6b3d', { x: PLATFORM.maxX, y: DECK_Y + 0.35, z: PLATFORM.minZ, ry: 0 }));
  // a wicker creel and a landing net leaning on a post
  parts.push(part(new THREE.CylinderGeometry(0.22, 0.18, 0.34, 10), '#c9a86a', { x: PLATFORM.minX + 0.6, y: DECK_Y + 0.17, z: PLATFORM.minZ + 0.6 }));
  parts.push(part(box, '#8d6a3a', { x: PLATFORM.minX + 0.6, y: DECK_Y + 0.36, z: PLATFORM.minZ + 0.6, sx: 0.46, sy: 0.05, sz: 0.4 }));
  parts.push(part(new THREE.CylinderGeometry(0.018, 0.018, 1.4, 5), '#6b4529', { x: PLATFORM.maxX - 0.2, y: DECK_Y + 0.6, z: PLATFORM.minZ + 0.25, rz: 0.35 }));
  parts.push(part(new THREE.TorusGeometry(0.2, 0.02, 4, 12), '#3a3d40', { x: PLATFORM.maxX - 0.45, y: DECK_Y + 1.25, z: PLATFORM.minZ + 0.25, ry: Math.PI / 2 }));
  // steps down from the bank
  for (const s of STAIRS) parts.push(...stairParts(s, part, box, ['#7d6450', '#8a7058']));
  return meshOf(parts);
}

// Stone-and-timber mill with a water wheel turning in the current.
export function createMill() {
  const rng = mulberry32(55);
  const parts = [];
  const { x: mx, z: mz, w, d } = MILLHOUSE;
  const g0 = Math.min(heightAt(mx - w / 2, mz), heightAt(mx + w / 2, mz), heightAt(mx, mz - d / 2), heightAt(mx, mz + d / 2)) - 0.6;
  const base = 3.2; // stone storey height
  const top = g0 + 0.6 + base;
  // stone ground floor, laid as rough blocks
  for (let y = g0; y < top - 0.05; y += 0.45) {
    for (const side of ['n', 's', 'e', 'w']) {
      const along = side === 'n' || side === 's' ? w : d;
      for (let u = -along / 2; u < along / 2 - 0.05; u += 0.7 + rng() * 0.3) {
        const len = Math.min(0.9, along / 2 - u);
        const c = STONES[Math.floor(rng() * STONES.length)];
        const t = { y: y + 0.22, sy: 0.43, sx: 0.4, sz: 0.4 };
        if (side === 'n' || side === 's') Object.assign(t, { x: mx + u + len / 2, z: mz + (side === 'n' ? -d / 2 : d / 2), sx: len - 0.03 });
        else Object.assign(t, { z: mz + u + len / 2, x: mx + (side === 'w' ? -w / 2 : w / 2), sz: len - 0.03 });
        parts.push(part(box, c, t));
      }
    }
  }
  parts.push(part(box, '#8a857c', { x: mx, y: (g0 + top) / 2, z: mz, sx: w - 0.3, sy: top - g0, sz: d - 0.3 }));
  // timber upper storey
  const upH = 2.6;
  const boards = ['#b98a5a', '#ad7f50', '#c4946a', '#a8784b'];
  for (let u = -w / 2; u < w / 2; u += 0.32) {
    for (const zz of [mz - d / 2 + 0.05, mz + d / 2 - 0.05]) parts.push(part(box, boards[Math.floor(rng() * 4)], { x: mx + u + 0.16, y: top + upH / 2, z: zz, sx: 0.3, sy: upH, sz: 0.12 }));
  }
  for (let u = -d / 2; u < d / 2; u += 0.32) {
    for (const xx of [mx - w / 2 + 0.05, mx + w / 2 - 0.05]) parts.push(part(box, boards[Math.floor(rng() * 4)], { z: mz + u + 0.16, y: top + upH / 2, x: xx, sz: 0.3, sy: upH, sx: 0.12 }));
  }
  // dark corner posts + beam between storeys
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(part(box, '#5b3b24', { x: mx + cx * (w / 2), y: top + upH / 2, z: mz + cz * (d / 2), sx: 0.22, sy: upH + 0.1, sz: 0.22 }));
  parts.push(part(box, '#5b3b24', { x: mx, y: top + 0.05, z: mz, sx: w + 0.3, sy: 0.2, sz: d + 0.3 }));
  // steep roof along z
  const roofY = top + upH;
  const pitch = 0.78;
  const half = w / 2 + 0.5;
  const slope = half / Math.cos(pitch);
  for (const s of [-1, 1]) {
    parts.push(part(box, '#8a3a2a', { x: mx + s * half / 2, y: roofY + Math.tan(pitch) * half / 2, z: mz, sx: slope, sy: 0.16, sz: d + 0.9, rz: -s * pitch }));
    // shingle rows
    for (let k = 0.15; k < 1; k += 0.18) parts.push(part(box, '#7a3022', { x: mx + s * half * k, y: roofY + Math.tan(pitch) * half * (1 - k) + 0.1, z: mz, sx: 0.08, sy: 0.06, sz: d + 0.92, rz: -s * pitch }));
  }
  // gable ends
  const gable = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, Math.tan(pitch) * w / 2)]);
  const gg = new THREE.ShapeGeometry(gable);
  for (const s of [-1, 1]) parts.push(part(gg, '#c4946a', { x: mx, y: roofY, z: mz + s * (d / 2 - 0.02), ry: s > 0 ? 0 : Math.PI }));
  // chimney
  parts.push(part(box, '#8a857c', { x: mx - w / 2 + 1.1, y: roofY + 1.9, z: mz - d / 2 + 1.3, sx: 0.8, sy: 2.4, sz: 0.8 }));
  // door, windows with warm glow panes, a hay loft door
  parts.push(part(box, '#5b3b24', { x: mx - w / 2 - 0.04, y: g0 + 0.6 + 1.05, z: mz + 1.2, sx: 0.1, sy: 2.1, sz: 1.3 }));
  parts.push(part(box, '#7a5030', { x: mx - w / 2 - 0.09, y: g0 + 0.6 + 1.05, z: mz + 1.2, sx: 0.04, sy: 1.9, sz: 0.08 }));
  parts.push(part(box, '#6b4529', { x: mx - w / 2 - 0.04, y: top + 1.3, z: mz, sx: 0.1, sy: 1.5, sz: 1.4 }));
  const winMat = new THREE.MeshStandardMaterial({ color: '#ffd38a', emissive: '#ffb050', emissiveIntensity: 0.4 });
  const wins = [];
  for (const [wx, wz, ry] of [[mx + w / 2 + 0.04, mz - 2, Math.PI / 2], [mx + w / 2 + 0.04, mz + 2, Math.PI / 2], [mx, mz + d / 2 + 0.04, 0]]) {
    parts.push(part(box, '#5b3b24', { x: wx, y: top + 1.4, z: wz, sx: ry ? 0.1 : 1.1, sy: 1.1, sz: ry ? 1.1 : 0.1 }));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), winMat);
    pane.position.set(wx + (ry ? 0.04 : 0), top + 1.4, wz + (ry ? 0 : 0.04));
    pane.rotation.y = ry;
    wins.push(pane);
  }
  // flume: a wooden chute bringing water from upstream onto the wheel
  const flumeY = WHEEL.axleY + WHEEL.r + 0.35;
  parts.push(part(box, '#7a5a3a', { x: WHEEL.x, y: flumeY, z: WHEEL.z - 7.5, sx: 1.1, sy: 0.12, sz: 10 }));
  for (const s of [-1, 1]) parts.push(part(box, '#6b4a2e', { x: WHEEL.x + s * 0.55, y: flumeY + 0.25, z: WHEEL.z - 7.5, sx: 0.08, sy: 0.5, sz: 10 }));
  for (let z = WHEEL.z - 12; z < WHEEL.z - 3; z += 2.6) {
    for (const s of [-1, 1]) {
      const px = WHEEL.x + s * 0.5;
      const bottom = heightAt(px, z) - 0.3;
      parts.push(part(box, '#5b3b24', { x: px, y: (bottom + flumeY) / 2, z, sx: 0.16, sy: flumeY - bottom, sz: 0.16 }));
    }
  }
  // axle housing on the mill wall
  parts.push(part(box, '#5b3b24', { x: (mx + w / 2 + WHEEL.x) / 2 - 0.3, y: WHEEL.axleY, z: WHEEL.z, sx: Math.abs(WHEEL.x - (mx + w / 2)) + 0.4, sy: 0.4, sz: 0.4 }));

  const group = new THREE.Group();
  group.add(meshOf(parts), ...wins);

  // the wheel itself: rim rings, spokes and paddles, turning around x
  const wheel = new THREE.Group();
  const wp = [];
  const R = WHEEL.r;
  for (const s of [-0.45, 0.45]) {
    wp.push(part(new THREE.TorusGeometry(R, 0.09, 6, 36), '#6b4529', { x: s, ry: Math.PI / 2 }));
    wp.push(part(new THREE.TorusGeometry(R * 0.45, 0.07, 6, 20), '#6b4529', { x: s, ry: Math.PI / 2 }));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    for (const s of [-0.45, 0.45]) wp.push(part(box, '#7a5030', { x: s, y: Math.sin(a) * R / 2, z: Math.cos(a) * R / 2, sx: 0.1, sy: 0.1, sz: R, rx: -a }));
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    wp.push(part(box, '#8a6a44', { y: Math.sin(a) * (R - 0.1), z: Math.cos(a) * (R - 0.1), sx: 1.0, sy: 0.5, sz: 0.06, rx: -a }));
  }
  wp.push(part(new THREE.CylinderGeometry(0.16, 0.16, 1.4, 10), '#3a3d40', { rz: Math.PI / 2 }));
  const wheelMesh = meshOf(wp);
  wheel.add(wheelMesh);
  wheel.position.set(WHEEL.x, WHEEL.axleY, WHEEL.z);
  group.add(wheel);

  // water pouring off the flume onto the wheel
  const pourMat = new THREE.MeshBasicMaterial({ color: '#d8f2f6', transparent: true, opacity: 0.55, depthWrite: false });
  const pour = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.4), pourMat);
  pour.position.set(WHEEL.x, flumeY - 0.5, WHEEL.z - R * 0.55);
  pour.rotation.y = Math.PI / 2;
  group.add(pour);

  return {
    group,
    windows: winMat,
    chimney: new THREE.Vector3(mx - w / 2 + 1.1, roofY + 3.2, mz - d / 2 + 1.3),
    wheelSplash: { x: WHEEL.x, z: WHEEL.z + R * 0.6 },
    update(dt, t) {
      // undershot: the paddles at the bottom move downstream (+z) with the current,
      // and the side under the flume comes down with the falling water
      wheel.rotation.x -= dt * 0.55;
      pour.scale.y = 1 + Math.sin(t * 9) * 0.04;
      pourMat.opacity = 0.45 + Math.sin(t * 13) * 0.08;
    },
  };
}

// Red covered bridge over the river just downstream of the mill.
export function createCoveredBridge() {
  const rng = mulberry32(8);
  const parts = [];
  // find the banks at the bridge line
  let west = -40, east = 40;
  for (let x = -40; x < 40; x += 0.5) if (heightAt(x, BRIDGE_Z) < 0) {
    west = x;
    break;
  }
  for (let x = 40; x > -40; x -= 0.5) if (heightAt(x, BRIDGE_Z) < 0) {
    east = x;
    break;
  }
  const x0 = west - 5, x1 = east + 5, L = x1 - x0, cx = (x0 + x1) / 2;
  const deckY = 4.4, W = 4.2, H = 3.4;
  const z = BRIDGE_Z;
  // stone abutments
  for (const ax of [x0 + 2.5, x1 - 2.5]) {
    const g = heightAt(ax, z);
    for (let y = g - 1; y < deckY - 0.2; y += 0.5) parts.push(part(box, STONES[Math.floor(rng() * STONES.length)], { x: ax, y: y + 0.25, z, sx: 5, sy: 0.48, sz: W + 0.8 }));
  }
  // deck + floor beams
  parts.push(part(box, '#6b4a2e', { x: cx, y: deckY - 0.25, z, sx: L, sy: 0.5, sz: W + 0.3 }));
  // board walls with a row of windows
  const red = ['#b6402e', '#a8392a', '#c04a34', '#9e3528'];
  for (const s of [-1, 1]) {
    for (let x = x0; x < x1; x += 0.34) {
      const win = Math.abs(((x - x0) % 4.2) - 2.1) < 0.7;
      const c = red[Math.floor(rng() * red.length)];
      if (win) {
        parts.push(part(box, c, { x: x + 0.17, y: deckY + 0.55, z: z + s * W / 2, sx: 0.32, sy: 1.1, sz: 0.12 }));
        parts.push(part(box, c, { x: x + 0.17, y: deckY + H - 0.5, z: z + s * W / 2, sx: 0.32, sy: 1.0, sz: 0.12 }));
        // white sill and header around each window
        parts.push(part(box, '#f1ece0', { x: x + 0.17, y: deckY + 1.12, z: z + s * (W / 2 + 0.05), sx: 0.36, sy: 0.08, sz: 0.06 }));
        parts.push(part(box, '#f1ece0', { x: x + 0.17, y: deckY + H - 1.02, z: z + s * (W / 2 + 0.05), sx: 0.36, sy: 0.08, sz: 0.06 }));
      } else parts.push(part(box, c, { x: x + 0.17, y: deckY + H / 2, z: z + s * W / 2, sx: 0.32, sy: H, sz: 0.12 }));
    }
    for (let wx = x0 + 2.1; wx < x1; wx += 4.2) {
      for (const e of [-0.72, 0.72]) parts.push(part(box, '#f1ece0', { x: wx + e, y: deckY + (1.12 + H - 1.02) / 2, z: z + s * (W / 2 + 0.05), sx: 0.08, sy: H - 2.14, sz: 0.06 }));
    }
    // white trim
    parts.push(part(box, '#f1ece0', { x: cx, y: deckY + 0.05, z: z + s * (W / 2 + 0.07), sx: L, sy: 0.12, sz: 0.05 }));
    parts.push(part(box, '#f1ece0', { x: cx, y: deckY + H, z: z + s * (W / 2 + 0.07), sx: L, sy: 0.12, sz: 0.05 }));
  }
  // portals: white frames at each end
  for (const ex of [x0, x1]) {
    parts.push(part(box, '#f1ece0', { x: ex, y: deckY + H / 2, z: z - W / 2 + 0.15, sx: 0.2, sy: H, sz: 0.3 }));
    parts.push(part(box, '#f1ece0', { x: ex, y: deckY + H / 2, z: z + W / 2 - 0.15, sx: 0.2, sy: H, sz: 0.3 }));
    parts.push(part(box, '#f1ece0', { x: ex, y: deckY + H - 0.2, z, sx: 0.2, sy: 0.4, sz: W }));
    const gable = new THREE.Shape([new THREE.Vector2(-W / 2 - 0.4, 0), new THREE.Vector2(W / 2 + 0.4, 0), new THREE.Vector2(0, 1.5)]);
    parts.push(part(new THREE.ShapeGeometry(gable), '#a8392a', { x: ex, y: deckY + H, z, ry: Math.PI / 2 }));
    parts.push(part(new THREE.ShapeGeometry(gable), '#a8392a', { x: ex, y: deckY + H, z, ry: -Math.PI / 2 }));
  }
  // grey shingled roof
  const pitch = Math.atan(1.5 / (W / 2 + 0.4));
  const slope = (W / 2 + 0.7) / Math.cos(pitch);
  for (const s of [-1, 1]) parts.push(part(box, '#5d6066', { x: cx, y: deckY + H + 0.75, z: z + s * (W / 4 + 0.15), sx: L + 0.8, sy: 0.14, sz: slope, rx: s * pitch }));
  const group = new THREE.Group();
  group.add(meshOf(parts));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.47), toon(0xffffff, {
    map: textTexture(['BRAMBLE BRIDGE · 1889'], { width: 640, height: 120, font: '700 54px Fredoka, sans-serif', bg: '#f1ece0', fg: '#7a2a1e', border: '#5b3b24', radius: 10 }),
  }));
  // low in the gable so the whole plaque sits inside the roofline
  sign.position.set(x0 - 0.12, deckY + H + 0.33, z);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);
  return { group, rect: { minX: x0, maxX: x1, minZ: z - W / 2 - 0.3, maxZ: z + W / 2 + 0.3 }, underside: deckY - 0.5 };
}

// Waterfall at the head of the canyon pool: a sheet of falling water plus mist.
export function createFalls() {
  const { x, z, top, width } = FALLS;
  const geo = new THREE.PlaneGeometry(width, top + 0.6, 20, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / (top + 0.6) + 0.5; // 0 bottom .. 1 top
    // curls over the lip, then drops straight
    pos.setZ(i, Math.pow(1 - y, 2) * 1.6 + Math.sin(pos.getX(i) * 0.9) * 0.15);
  }
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: sharedUniforms.uTime },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float streak = n(vec2(vUv.x * 26.0, vUv.y * 3.0 + uTime * 2.6));
        streak += 0.5 * n(vec2(vUv.x * 60.0 + 3.0, vUv.y * 6.0 + uTime * 4.0));
        vec3 col = mix(vec3(0.55, 0.78, 0.85), vec3(0.97, 1.0, 1.0), smoothstep(0.55, 1.1, streak));
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float a = (0.55 + 0.4 * smoothstep(0.5, 1.2, streak)) * edge;
        col = mix(col, vec3(1.0), smoothstep(0.12, 0.0, vUv.y) * 0.8);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const sheet = new THREE.Mesh(geo, mat);
  sheet.position.set(x, (top + 0.6) / 2 - 0.3, z + 0.6);
  sheet.renderOrder = 3;
  // rocky lip
  const parts = [];
  const rng = mulberry32(4);
  for (let i = 0; i < 14; i++) {
    const px = x - width / 2 - 2 + rng() * (width + 4);
    parts.push(part(new THREE.IcosahedronGeometry(1, 0), STONES[Math.floor(rng() * STONES.length)], { x: px, y: top - 0.2 + rng() * 0.6, z: z - 0.6 - rng() * 1.5, sx: 1 + rng(), sy: 0.6 + rng() * 0.5, sz: 1 + rng() }));
  }
  const group = new THREE.Group();
  group.add(sheet, meshOf(parts));
  return { group, base: { x, z: z + 2.2 }, width };
}

// Odds and ends on the mill bank: a lantern post, a bench and a woodpile.
export function createMillProps() {
  const parts = [];
  const gy = (x, z) => heightAt(x, z);
  // lantern post by the dock
  const ly = gy(LANTERN.x, LANTERN.z);
  parts.push(part(new THREE.CylinderGeometry(0.07, 0.09, 2.3, 6), '#4d3a2a', { x: LANTERN.x, y: ly + 1.15, z: LANTERN.z }));
  parts.push(part(box, '#4d3a2a', { x: LANTERN.x + 0.25, y: ly + 2.25, z: LANTERN.z, sx: 0.55, sy: 0.07, sz: 0.07 }));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), new THREE.MeshStandardMaterial({ color: '#ffe0a0', emissive: '#ffb050', emissiveIntensity: 0.6 }));
  glass.position.set(LANTERN.x + 0.45, ly + 2.0, LANTERN.z);
  const lamp = new THREE.PointLight('#ffc070', 0, 9, 1.6);
  lamp.position.copy(glass.position);
  // bench facing the river
  const by = gy(BENCH.x, BENCH.z);
  parts.push(part(box, '#9c7d5e', { x: BENCH.x, y: by + 0.45, z: BENCH.z, sx: 0.5, sy: 0.08, sz: 1.8 }));
  parts.push(part(box, '#9c7d5e', { x: BENCH.x - 0.25, y: by + 0.75, z: BENCH.z, sx: 0.08, sy: 0.5, sz: 1.8 }));
  for (const s of [-0.75, 0.75]) parts.push(part(box, '#5b3b24', { x: BENCH.x, y: by + 0.22, z: BENCH.z + s, sx: 0.45, sy: 0.45, sz: 0.08 }));
  // woodpile
  const wy = gy(WOODPILE.x, WOODPILE.z);
  const log = new THREE.CylinderGeometry(0.13, 0.13, 1.1, 7);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 4 - r; i++) parts.push(part(log, i % 2 ? '#8a6a44' : '#7a5a3a', { x: WOODPILE.x - 0.4 + i * 0.27 + r * 0.13, y: wy + 0.13 + r * 0.24, z: WOODPILE.z, rx: Math.PI / 2 }));
  }
  parts.push(part(box, '#6b4529', { x: WOODPILE.x + 0.9, y: wy + 0.25, z: WOODPILE.z + 0.4, sx: 0.5, sy: 0.5, sz: 0.5 }));
  // welcome sign at the head of the dock
  const sign = createSignboard({
    text: ['BRAMBLE RIVER', "wren's mill"],
    tex: { width: 420, height: 150, font: '700 48px Fredoka, sans-serif', bg: '#f3e2b8', fg: '#7a2a1e', border: '#4d3a2a', radius: 14 },
    w: 1.8, h: 0.62, y: 1.45, x: -27.5, z: 1.6, ground: gy, rotY: Math.PI / 2 - 0.3, board: '#4d3a2a',
  });
  const group = new THREE.Group();
  group.add(meshOf(parts), glass, lamp, sign);
  return { group, lamp, lanternTop: new THREE.Vector3(LANTERN.x + 0.45, ly + 2.25, LANTERN.z) };
}

// for prop placement: is this spot inside a structure's footprint?
export function nearRiverCenter(x, z) {
  return river(x, z).shore > -2;
}
