import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

// Bakes a transformed, vertex-colored copy of a primitive so many parts can be
// merged into one draw call. All parts become non-indexed with no uvs.
export function part(geometry, color, t = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (g.attributes.uv1) g.deleteAttribute('uv1');
  _e.set(t.rx || 0, t.ry || 0, t.rz || 0);
  _q.setFromEuler(_e);
  _p.set(t.x || 0, t.y || 0, t.z || 0);
  _s.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
  _m.compose(_p, _q, _s);
  g.applyMatrix4(_m);
  if (!g.attributes.color) paint(g, color);
  return g;
}

export function paint(g, color) {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

// Vertical color gradient, used for grass blades, reeds, and fish bellies.
export function paintGradientY(g, bottom, top, yMin, yMax) {
  const a = new THREE.Color(bottom), b = new THREE.Color(top), c = new THREE.Color();
  const pos = g.attributes.position;
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) - yMin) / (yMax - yMin)));
    c.copy(a).lerp(b, t);
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export function merge(parts) {
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

// Jitters vertices by position so duplicated (non-indexed) verts stay welded.
export function lumpify(g, amount, seed = 1) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 12.9898 * seed + y * 78.233 + z * 37.719) * 43758.5453;
    const k = 1 + ((n - Math.floor(n)) - 0.5) * amount;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function textTexture(lines, opts = {}) {
  const {
    width = 512, height = 128, bg = '#f3e2b8', fg = '#6b3f22',
    font = '700 64px Fredoka, "Trebuchet MS", sans-serif', border = '#8a5a34', radius = 18,
    lineHeight = 1.1,
  } = opts;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    roundRect(g, 4, 4, width - 8, height - 8, radius);
    g.fill();
    if (border) {
      g.lineWidth = 8;
      g.strokeStyle = border;
      g.stroke();
    }
  }
  g.fillStyle = fg;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const arr = Array.isArray(lines) ? lines : [lines];
  const size = parseInt(font.match(/(\d+)px/)[1], 10);
  const total = (arr.length - 1) * size * lineHeight;
  arr.forEach((l, i) => g.fillText(l, width / 2, height / 2 - total / 2 + i * size * lineHeight + 2));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
