import * as THREE from 'three';
import { toon } from './materials.js';

// Polar-grid terrain: dense rings near the play space, coarse toward the
// horizon. heightAt(x, z) and colorAt(x, z, h, outColor) come from the area.
export function createTerrainMesh({ heightAt, colorAt, center = [0, 0], spacing = 0.8, denseRadius = 95, outerRadius = 300, growth = 0.065, segments = 440 }) {
  const radii = [];
  let r = 0;
  while (r < outerRadius) {
    radii.push(r);
    r += r < denseRadius ? spacing : spacing + (r - denseRadius) * growth;
  }
  const SEG = segments;
  const pos = new Float32Array(radii.length * SEG * 3);
  const col = new Float32Array(radii.length * SEG * 3);
  const c = new THREE.Color();
  let k = 0;
  for (let i = 0; i < radii.length; i++) {
    for (let j = 0; j < SEG; j++) {
      const th = (j / SEG) * Math.PI * 2;
      const x = center[0] + Math.cos(th) * radii[i];
      const z = center[1] + Math.sin(th) * radii[i];
      const h = heightAt(x, z);
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      colorAt(x, z, h, c);
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
      k++;
    }
  }
  const index = new Uint32Array((radii.length - 1) * SEG * 6);
  let n = 0;
  for (let i = 0; i < radii.length - 1; i++) {
    for (let j = 0; j < SEG; j++) {
      const a = i * SEG + j;
      const b = i * SEG + ((j + 1) % SEG);
      const cc = (i + 1) * SEG + j;
      const d = (i + 1) * SEG + ((j + 1) % SEG);
      index[n++] = a;
      index[n++] = b;
      index[n++] = cc;
      index[n++] = b;
      index[n++] = d;
      index[n++] = cc;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true }));
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

// Rectangular terrain for long, thin areas (the river): an even grid over the
// core rectangle whose lines spread out toward the horizon on every side.
function axisLines(min, max, spacing, outer, growth) {
  const lines = [];
  for (let v = min; v <= max; v += spacing) lines.push(v);
  let step = spacing, v = min;
  const lo = [];
  while (v > min - outer) {
    step += step * growth;
    v -= step;
    lo.push(v);
  }
  step = spacing;
  v = lines[lines.length - 1];
  const hi = [];
  while (v < max + outer) {
    step += step * growth;
    v += step;
    hi.push(v);
  }
  return [...lo.reverse(), ...lines, ...hi];
}

export function createGridTerrainMesh({ heightAt, colorAt, core, spacing = 1.4, outer = 600, growth = 0.08 }) {
  const xs = axisLines(core.minX, core.maxX, spacing, outer, growth);
  const zs = axisLines(core.minZ, core.maxZ, spacing, outer, growth);
  const W = xs.length, H = zs.length;
  const pos = new Float32Array(W * H * 3);
  const col = new Float32Array(W * H * 3);
  const c = new THREE.Color();
  let k = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = xs[i], z = zs[j];
      const h = heightAt(x, z);
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      colorAt(x, z, h, c);
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
      k++;
    }
  }
  const index = new Uint32Array((W - 1) * (H - 1) * 6);
  let n = 0;
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const a = j * W + i, b = a + 1, d = a + W, e = d + 1;
      index[n++] = a;
      index[n++] = d;
      index[n++] = b;
      index[n++] = b;
      index[n++] = d;
      index[n++] = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true }));
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
