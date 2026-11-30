import * as THREE from 'three';
import { fbm, smoothstep } from '../../util/noise.js';
import { createTerrainMesh } from '../../world/terrain-mesh.js';

export { WATER_LEVEL } from '../../world/water.js';
import { WATER_LEVEL } from '../../world/water.js';
const LAND_BASE = 0.25;

// The pond is a wobbly circle around the origin. Everything in the world keys
// off this shoreline, so it is the single source of truth for land vs water.
export function shoreRadius(theta) {
  return 58 + 7 * Math.sin(2 * theta + 0.6) + 4.5 * Math.sin(3 * theta + 2.1) + 2.2 * Math.sin(5 * theta + 0.3);
}

// Approximate metres from the shoreline: positive in the water, negative on land.
export function shoreDistance(x, z) {
  return shoreRadius(Math.atan2(z, x)) - Math.hypot(x, z);
}

export const SHORE_Z = shoreRadius(Math.PI / 2);
const CLEARING = { x: 2, z: SHORE_Z + 8 };

// Dirt path that leads from the dock clearing off into the woods.
export function pathCenterX(z) {
  return Math.sin((z - SHORE_Z) * 0.06) * 4;
}
export function pathMask(x, z) {
  if (z < SHORE_Z + 1) return 0;
  const fadeIn = smoothstep(SHORE_Z + 1, SHORE_Z + 3, z);
  return (1 - smoothstep(0.9, 1.6, Math.abs(x - pathCenterX(z)))) * fadeIn;
}

export function clearingMask(x, z) {
  return 1 - smoothstep(9, 17, Math.hypot(x - CLEARING.x, z - CLEARING.z));
}

export function heightAt(x, z) {
  const d = shoreDistance(x, z);
  if (d >= 0) {
    const shelf = 0.9 * smoothstep(0, 3.5, d);
    const basin = 7.2 * Math.pow(smoothstep(2, 52, d), 1.1);
    const bumps = (fbm(x * 0.07 + 11, z * 0.07 - 4, 3) - 0.5) * 1.2 * smoothstep(4, 20, d);
    return LAND_BASE - shelf - basin + bumps;
  }
  const out = -d;
  const flat = clearingMask(x, z);
  const slope = out * 0.05 * (1 - flat * 0.6);
  const hills = Math.pow(fbm(x * 0.012 + 3.7, z * 0.012 - 1.3, 4), 1.6) * 30 * smoothstep(12, 75, out);
  const lumps = (fbm(x * 0.09, z * 0.09, 3) - 0.5) * 0.7 * smoothstep(2, 10, out) * (1 - flat * 0.85);
  return LAND_BASE + slope + hills + lumps;
}

export function waterDepthAt(x, z) {
  return WATER_LEVEL - heightAt(x, z);
}

const C = {
  deep: new THREE.Color('#3f5a43'),
  mud: new THREE.Color('#6f7a4c'),
  wetSand: new THREE.Color('#b79f6a'),
  sand: new THREE.Color('#e6d099'),
  grassA: new THREE.Color('#8fbd62'),
  grassB: new THREE.Color('#6a9f4f'),
  grassC: new THREE.Color('#b0cf78'),
  hill: new THREE.Color('#5b8a48'),
  dirt: new THREE.Color('#c29b67'),
  dirtDark: new THREE.Color('#a77f50'),
};
const _c = new THREE.Color();

function colorAt(x, z, h, d, out) {
  if (d > 0.9) {
    out.copy(C.wetSand).lerp(C.mud, smoothstep(0.9, 4, d)).lerp(C.deep, smoothstep(4, 22, d));
    return out;
  }
  // grass with large and small scale variation
  const n1 = fbm(x * 0.045, z * 0.045, 3);
  const n2 = fbm(x * 0.35 + 5, z * 0.35 - 2, 2);
  out.copy(C.grassB).lerp(C.grassA, smoothstep(0.35, 0.6, n1)).lerp(C.grassC, smoothstep(0.62, 0.8, n2) * 0.6);
  out.lerp(C.hill, smoothstep(3, 18, h) * 0.8);
  // beach band
  const beach = 1 - smoothstep(-0.4 + n2 * 0.6, 1.8 + n2 * 1.2, -d);
  out.lerp(C.sand, beach);
  if (d > 0) out.lerp(C.wetSand, smoothstep(0, 0.9, d));
  // dirt path
  const p = pathMask(x, z);
  if (p > 0) {
    _c.copy(C.dirt).lerp(C.dirtDark, n2);
    out.lerp(_c, p);
  }
  // packed dirt around the shack
  const pad = 1 - smoothstep(2.5, 5.5, Math.hypot((x - 5.2) * 0.8, z - (SHORE_Z + 8.5)));
  if (pad > 0) out.lerp(C.dirt, pad * 0.75);
  return out;
}

export function createTerrain() {
  return createTerrainMesh({ heightAt, colorAt: (x, z, h, out) => colorAt(x, z, h, shoreDistance(x, z), out) });
}
