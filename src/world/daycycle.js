import * as THREE from 'three';

// Time of day runs 0..1. The sun rises at 0, sets at SUNSET, then the moon
// takes over. Keyframes are blended so every moment has its own palette.
export const DAY_LENGTH = 840; // seconds of real time per full day
export const SUNSET = 0.68;

const K = (t, o) => ({ t, ...o });
const KEYS = [
  K(0.0, { name: 'Dawn', skyTop: '#4c62a0', skyMid: '#b9a3c8', horizon: '#ffbf9e', skyGround: '#a9a58e', fog: '#d8bfb8', sun: '#ffcfa4', sunI: 0.35, hemiSky: '#c8c1e6', hemiGround: '#6a6a55', hemiI: 0.9, waterShallow: '#56bfb4', waterMid: '#2f8ea4', waterDeep: '#22557a', waterSky: '#dcc3d2', exposure: 0.95, lamp: 1.2, stars: 0.25, motes: '#fff0cc' }),
  K(0.08, { name: 'Morning', skyTop: '#3f86d4', skyMid: '#9ccaee', horizon: '#ffe2bf', skyGround: '#c9d9b0', fog: '#dfe8d6', sun: '#fff1d6', sunI: 2.1, hemiSky: '#d2e8ff', hemiGround: '#7b8f55', hemiI: 1.25, waterShallow: '#5ad2c0', waterMid: '#27a2b0', waterDeep: '#1b5f7f', waterSky: '#cde8f2', exposure: 1.0, lamp: 0, stars: 0, motes: '#fff3c4' }),
  K(0.3, { name: 'Midday', skyTop: '#3a84dc', skyMid: '#8fc6ef', horizon: '#e9f2e6', skyGround: '#c9d9b0', fog: '#dde9e0', sun: '#fffbea', sunI: 2.7, hemiSky: '#d6ecff', hemiGround: '#7b8f55', hemiI: 1.3, waterShallow: '#5ad6c4', waterMid: '#25a6b6', waterDeep: '#1a6286', waterSky: '#cfeaf5', exposure: 1.0, lamp: 0, stars: 0, motes: '#fffbe0' }),
  K(0.5, { name: 'Golden hour', skyTop: '#3f86d4', skyMid: '#86c0ea', horizon: '#ffd9ae', skyGround: '#c9d9b0', fog: '#dfe3cc', sun: '#fff1d2', sunI: 2.6, hemiSky: '#cfe6ff', hemiGround: '#7b8f55', hemiI: 1.35, waterShallow: '#5ad2c0', waterMid: '#27a2b0', waterDeep: '#1b5f7f', waterSky: '#c3e4f2', exposure: 1.0, lamp: 0, stars: 0, motes: '#fff3c4' }),
  K(0.62, { name: 'Sunset', skyTop: '#3a5aa6', skyMid: '#d99ea6', horizon: '#ff9a62', skyGround: '#b8a383', fog: '#e6b49b', sun: '#ffb070', sunI: 1.9, hemiSky: '#e9c3c8', hemiGround: '#6f6a4a', hemiI: 1.1, waterShallow: '#58bcb2', waterMid: '#2e8aa3', waterDeep: '#244f78', waterSky: '#f0b9a6', exposure: 1.0, lamp: 0.6, stars: 0, motes: '#ffd9a0' }),
  K(0.69, { name: 'Dusk', skyTop: '#23336a', skyMid: '#6c5a94', horizon: '#d9826f', skyGround: '#6b6a72', fog: '#86788f', sun: '#ff9f80', sunI: 0.12, hemiSky: '#8f88b8', hemiGround: '#3d4038', hemiI: 0.85, waterShallow: '#3f8f92', waterMid: '#245f80', waterDeep: '#183a5e', waterSky: '#8a7aa6', exposure: 1.0, lamp: 2.5, stars: 0.35, motes: '#e6ff9a' }),
  K(0.78, { name: 'Night', skyTop: '#0a1230', skyMid: '#18264f', horizon: '#33406b', skyGround: '#1c2433', fog: '#24304d', sun: '#c4d6ff', sunI: 0.55, hemiSky: '#5262a0', hemiGround: '#1b2630', hemiI: 0.7, waterShallow: '#2a6d78', waterMid: '#174a66', waterDeep: '#0d2a45', waterSky: '#3c5283', exposure: 1.05, lamp: 4.5, stars: 1, motes: '#d4ff7a' }),
  K(0.93, { name: 'Night', skyTop: '#0c1533', skyMid: '#1d2a55', horizon: '#3d4573', skyGround: '#1c2433', fog: '#28324f', sun: '#c4d6ff', sunI: 0.45, hemiSky: '#5262a0', hemiGround: '#1b2630', hemiI: 0.7, waterShallow: '#2a6d78', waterMid: '#174a66', waterDeep: '#0d2a45', waterSky: '#3c5283', exposure: 1.05, lamp: 4.5, stars: 1, motes: '#d4ff7a' }),
  K(0.985, { name: 'Dawn', skyTop: '#2b3c78', skyMid: '#7e78a8', horizon: '#e9a58e', skyGround: '#7f7f80', fog: '#a596a6', sun: '#ffb89a', sunI: 0.08, hemiSky: '#a59fcf', hemiGround: '#4a4c40', hemiI: 0.8, waterShallow: '#4aa7a6', waterMid: '#286f8e', waterDeep: '#1b4468', waterSky: '#b49cb6', exposure: 1.0, lamp: 2.5, stars: 0.6, motes: '#f0f7c0' }),
];
const COLOR_KEYS = Object.keys(KEYS[0]).filter((k) => typeof KEYS[0][k] === 'string' && k !== 'name');
for (const key of KEYS) for (const c of COLOR_KEYS) key[c] = new THREE.Color(key[c]);

const out = { name: '' };
for (const c of COLOR_KEYS) out[c] = new THREE.Color();

// Blended palette at time t (shared object, copy what you need).
export function sampleDay(t) {
  t = ((t % 1) + 1) % 1;
  let i = 0;
  while (i < KEYS.length - 1 && KEYS[i + 1].t <= t) i++;
  const a = KEYS[i];
  const b = KEYS[(i + 1) % KEYS.length];
  const span = (b.t > a.t ? b.t : b.t + 1) - a.t;
  let k = (t - a.t) / span;
  k = k * k * (3 - 2 * k);
  for (const c of COLOR_KEYS) out[c].copy(a[c]).lerp(b[c], k);
  for (const n of ['sunI', 'hemiI', 'exposure', 'lamp', 'stars']) out[n] = a[n] + (b[n] - a[n]) * k;
  out.name = k < 0.5 ? a.name : b.name;
  return out;
}

// Direction toward the light: the sun by day, the moon by night. Both arc
// across the northern sky so the view over the pond is backlit and pretty.
export function lightDirAt(t, target = new THREE.Vector3()) {
  t = ((t % 1) + 1) % 1;
  if (t < SUNSET) {
    const th = (t / SUNSET) * Math.PI;
    target.set(Math.cos(th), Math.sin(th) * 0.72 + 0.04, -0.55);
  } else {
    const th = ((t - SUNSET) / (1 - SUNSET)) * Math.PI;
    target.set(Math.cos(th), Math.sin(th) * 0.5 + 0.06, -0.6);
  }
  return target.normalize();
}

export function isNight(t) {
  t = ((t % 1) + 1) % 1;
  return t > 0.7 || t < 0.02;
}
