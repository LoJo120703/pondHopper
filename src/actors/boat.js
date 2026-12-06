import * as THREE from 'three';
import { toon, sharedUniforms } from '../world/materials.js';
import { waveHeight } from '../world/water.js';
import { AREA } from '../world/area.js';
import { part, merge } from '../util/geo.js';
import { damp, clamp, smoothstep } from '../util/noise.js';
import { outsideBounds, clampToBounds } from '../world/bounds.js';
import { boatPosts } from '../world/colliders.js';

const _rim = new THREE.Vector3();

// ---------------------------------------------------------------------------
// Hull shapes. A hull is swept along its length (t: 0 = stern, 1 = bow) from a
// cross-section function. section(t, u) returns { x, y, band } where u runs
// from the left gunwale (0) under the keel to the right gunwale (1).
// ---------------------------------------------------------------------------

const ROW = {
  L: 3.6, W: 1.45, D: 0.5,
  halfWidth(t) {
    if (t < 0.55) return (this.W / 2) * (0.8 + 0.2 * Math.sin((t / 0.55) * Math.PI / 2));
    return (this.W / 2) * Math.max(0.03, Math.pow(Math.cos(((t - 0.55) / 0.45) * Math.PI / 2), 0.75));
  },
  rimY(t) {
    return 0.06 + 0.2 * Math.pow(Math.max(0, t - 0.45) / 0.55, 2) + 0.04 * Math.pow(1 - t, 2);
  },
  section(t, u) {
    const phi = -Math.PI / 2 + u * Math.PI;
    const dep = this.D * (t < 0.6 ? 1 : 1 - 0.5 * Math.pow((t - 0.6) / 0.4, 2));
    const a = Math.abs(phi);
    return { x: this.halfWidth(t) * Math.sin(phi), y: this.rimY(t) - dep * Math.pow(Math.cos(phi), 0.7), band: a > 1.42 ? 'stripe' : a < 0.5 ? 'bottom' : 'paint' };
  },
  NU: 14,
  colors: { paint: '#3f9aa0', stripe: '#fff6e6', bottom: '#c4553e', inside: '#c99a64', transom: '#3f9aa0', rim: '#8d5c36' },
  flat: false,
};

// Flat-bottomed aluminium jon boat with a raked, squared-off bow.
const JON_PROFILE = [[-1, 0], [-0.97, 0.5], [-0.88, 0.93], [-0.72, 1], [0, 1], [0.72, 1], [0.88, 0.93], [0.97, 0.5], [1, 0]];
const JON = {
  L: 4.3, W: 1.62, D: 0.52,
  halfWidth(t) {
    return (this.W / 2) * (t > 0.8 ? 1 - 0.24 * Math.pow((t - 0.8) / 0.2, 1.4) : 1);
  },
  rimY(t) {
    return 0.06 + (t > 0.78 ? 0.07 * ((t - 0.78) / 0.22) : 0);
  },
  bottomY(t) {
    return -this.D + (t > 0.68 ? 0.44 * Math.pow((t - 0.68) / 0.32, 1.7) : 0);
  },
  section(t, u) {
    const f = u * (JON_PROFILE.length - 1);
    const i = Math.min(JON_PROFILE.length - 2, Math.floor(f));
    const k = f - i;
    const sx = JON_PROFILE[i][0] + (JON_PROFILE[i + 1][0] - JON_PROFILE[i][0]) * k;
    const sy = JON_PROFILE[i][1] + (JON_PROFILE[i + 1][1] - JON_PROFILE[i][1]) * k;
    const rim = this.rimY(t), yb = this.bottomY(t);
    return { x: sx * this.halfWidth(t), y: rim - sy * (rim - yb), band: sy < 0.16 ? 'stripe' : sy > 0.97 ? 'bottom' : 'paint' };
  },
  NU: 16,
  colors: { paint: '#4f6e52', stripe: '#e9e2c9', bottom: '#5c6266', inside: '#a9b2b6', transom: '#4f6e52', rim: '#7f8a8f' },
  flat: true,
};

// Metal-flake fibreglass bass boat: low and wide, deep-V keel, needle bow.
const BASS_PROFILE = [[-1, 0], [-0.97, 0.3], [-0.84, 0.56], [-0.45, 0.8], [0, 1], [0.45, 0.8], [0.84, 0.56], [0.97, 0.3], [1, 0]];
const BASS = {
  L: 5.3, W: 1.96, D: 0.58,
  halfWidth(t) {
    if (t < 0.55) return (this.W / 2) * (0.93 + 0.07 * Math.sin((t / 0.55) * Math.PI / 2));
    return (this.W / 2) * Math.max(0.02, Math.pow(Math.cos(((t - 0.55) / 0.45) * Math.PI / 2), 0.85));
  },
  rimY(t) {
    return 0.05 + 0.1 * Math.pow(Math.max(0, t - 0.6) / 0.4, 2);
  },
  bottomY(t) {
    return -this.D + 0.4 * Math.pow(Math.max(0, t - 0.62) / 0.38, 1.6);
  },
  section(t, u) {
    const f = u * (BASS_PROFILE.length - 1);
    const i = Math.min(BASS_PROFILE.length - 2, Math.floor(f));
    const k = f - i;
    const sx = BASS_PROFILE[i][0] + (BASS_PROFILE[i + 1][0] - BASS_PROFILE[i][0]) * k;
    const sy = BASS_PROFILE[i][1] + (BASS_PROFILE[i + 1][1] - BASS_PROFILE[i][1]) * k;
    const rim = this.rimY(t), yb = this.bottomY(t);
    const band = sy < 0.1 ? 'stripe' : sy > 0.36 && sy < 0.44 ? 'accent' : sy > 0.66 ? 'bottom' : 'paint';
    return { x: sx * this.halfWidth(t), y: rim - sy * (rim - yb), band };
  },
  NU: 24,
  colors: { paint: '#d63a3f', accent: '#f2b134', stripe: '#f4f1e8', bottom: '#eceae4', inside: '#3d434b', transom: '#d63a3f', rim: '#c9cdd0' },
  flat: false,
  sparkle: true,
};

// Technical poling skiff: long, low and flat, with a shallow V that floats in
// ankle-deep water. draft = how shallow it can run before touching bottom.
const SKIFF_PROFILE = [[-1, 0], [-0.98, 0.35], [-0.9, 0.7], [-0.5, 0.9], [0, 1], [0.5, 0.9], [0.9, 0.7], [0.98, 0.35], [1, 0]];
// where the console wheel sits (above the deck) and how far back the driver stands from it
const SKIFF_WHEEL = { y: 0.86, reach: 0.3 };
const SKIFF = {
  L: 5.5, W: 1.9, D: 0.4,
  draft: 0.2,
  halfWidth(t) {
    if (t < 0.6) return (this.W / 2) * (0.94 + 0.06 * Math.sin((t / 0.6) * Math.PI / 2));
    return (this.W / 2) * Math.max(0.03, Math.pow(Math.cos(((t - 0.6) / 0.4) * Math.PI / 2), 0.8));
  },
  rimY(t) {
    return 0.04 + 0.12 * Math.pow(Math.max(0, t - 0.65) / 0.35, 2);
  },
  bottomY(t) {
    return -this.D + 0.3 * Math.pow(Math.max(0, t - 0.7) / 0.3, 1.5);
  },
  section(t, u) {
    const f = u * (SKIFF_PROFILE.length - 1);
    const i = Math.min(SKIFF_PROFILE.length - 2, Math.floor(f));
    const k = f - i;
    const sx = SKIFF_PROFILE[i][0] + (SKIFF_PROFILE[i + 1][0] - SKIFF_PROFILE[i][0]) * k;
    const sy = SKIFF_PROFILE[i][1] + (SKIFF_PROFILE[i + 1][1] - SKIFF_PROFILE[i][1]) * k;
    const rim = this.rimY(t), yb = this.bottomY(t);
    const band = sy < 0.12 ? 'stripe' : sy > 0.3 && sy < 0.4 ? 'accent' : sy > 0.8 ? 'bottom' : 'paint';
    return { x: sx * this.halfWidth(t), y: rim - sy * (rim - yb), band };
  },
  NU: 24,
  colors: { paint: '#eceae2', accent: '#2f7a8a', stripe: '#2f7a8a', bottom: '#dcd8cc', inside: '#d8d4c8', transom: '#eceae2', rim: '#c9cdd0' },
  flat: false,
};

function hullGeometry(spec, painted) {
  const NS = 30, NU = spec.NU;
  const pos = [], col = [], spark = [];
  const c = new THREE.Color();
  const bands = Object.fromEntries(Object.entries(spec.colors).map(([k, v]) => [k, new THREE.Color(v)]));
  for (let j = 0; j <= NS; j++) {
    const t = j / NS;
    const z = -spec.L / 2 + t * spec.L;
    for (let k = 0; k <= NU; k++) {
      const s = spec.section(t, k / NU);
      pos.push(s.x, s.y, z);
      c.copy(painted ? bands[s.band] : bands.inside);
      col.push(c.r, c.g, c.b);
      spark.push(painted && (s.band === 'paint' || s.band === 'accent') ? 1 : 0);
    }
  }
  const index = [];
  for (let j = 0; j < NS; j++) {
    for (let k = 0; k < NU; k++) {
      const a = j * (NU + 1) + k, b = a + 1, cc = a + NU + 1, d = cc + 1;
      index.push(a, b, cc, b, d, cc);
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sparkle', new THREE.Float32BufferAttribute(spark, 1));
  g.setIndex(index);
  if (spec.flat) g = g.toNonIndexed(); // crisp panel edges for the metal hull
  g.computeVertexNormals();
  return g;
}

// end cap (stern transom, or the jon boat's square bow)
function capGeometry(spec, t) {
  const pts = [];
  for (let k = 0; k <= spec.NU; k++) {
    const s = spec.section(t, k / spec.NU);
    pts.push(new THREE.Vector2(s.x, s.y));
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts));
  g.translate(0, 0, -spec.L / 2 + t * spec.L);
  return g;
}

// Metal-flake paint: tiny flecks that glint as the view angle and time change.
function addMetalFlake(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = `attribute float sparkle;
varying float vSparkle;
varying vec3 vFlakePos;
` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vSparkle = sparkle;
      vFlakePos = position * 38.0;`
    );
    shader.fragmentShader = `uniform float uTime;
varying float vSparkle;
varying vec3 vFlakePos;
` + shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      vec3 flakeCell = floor(vFlakePos);
      float flakeH = fract(sin(dot(flakeCell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      vec3 viewDir = normalize(vViewPosition);
      float glint = fract(flakeH * 17.3 + dot(viewDir, vec3(4.1, 2.7, 3.3)) + uTime * 0.15);
      float flake = step(0.93, flakeH) * smoothstep(0.82, 1.0, glint);
      gl_FragColor.rgb += vec3(1.0, 0.93, 0.8) * flake * vSparkle * 0.85;`
    );
  };
  material.customProgramCacheKey = () => 'metal-flake';
}

function rimCurve(spec, sx) {
  const pts = [];
  for (let j = 0; j <= 20; j++) {
    const t = j / 20;
    pts.push(new THREE.Vector3(sx * spec.halfWidth(t), spec.rimY(t) + 0.01, -spec.L / 2 + t * spec.L));
  }
  return new THREE.CatmullRomCurve3(pts);
}

// Hull shell + inside + caps + a depth-only lid so water never shows inside.
function buildHull(spec, group, { bowCap = false } = {}) {
  const outsideMat = toon(0xffffff, { vertexColors: true, side: THREE.FrontSide });
  if (spec.sparkle) addMetalFlake(outsideMat);
  const outside = new THREE.Mesh(hullGeometry(spec, true), outsideMat);
  const inside = new THREE.Mesh(hullGeometry(spec, false), toon(0xffffff, { vertexColors: true, side: THREE.BackSide }));
  outside.castShadow = true;
  outside.receiveShadow = inside.receiveShadow = true;
  group.add(outside, inside);
  const capMat = toon(spec.colors.transom, { side: THREE.DoubleSide });
  group.add(new THREE.Mesh(capGeometry(spec, 0), capMat));
  if (bowCap) group.add(new THREE.Mesh(capGeometry(spec, 1), capMat));

  // Invisible lid at the gunwale that writes depth only. It draws after the
  // opaque pass but before the water, so the pond never shows inside the hull.
  const lidPts = [];
  for (let j = 0; j <= 24; j++) lidPts.push(new THREE.Vector2(spec.halfWidth(j / 24) - 0.02, -spec.L / 2 + (j / 24) * spec.L));
  for (let j = 24; j >= 0; j--) lidPts.push(new THREE.Vector2(-spec.halfWidth(j / 24) + 0.02, -spec.L / 2 + (j / 24) * spec.L));
  const lidGeo = new THREE.ShapeGeometry(new THREE.Shape(lidPts));
  lidGeo.rotateX(Math.PI / 2);
  const lid = new THREE.Mesh(lidGeo, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true, side: THREE.DoubleSide }));
  lid.position.y = 0.05;
  lid.renderOrder = 0;
  group.add(lid);

  for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TubeGeometry(rimCurve(spec, sx), 30, 0.035, 5, false), toon(spec.colors.rim));
    rim.castShadow = true;
    group.add(rim);
  }
}

// An oar pivots in its oarlock at the group origin: the loom runs inboard to
// the grip (where the rower's hand goes) and outboard to the blade.
const OAR_INBOARD = 0.56;
function createOar() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 2.3, 6), toon('#d9b27a'));
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.65;
  shaft.castShadow = true;
  g.add(shaft);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.16), toon('#3f9aa0'));
  blade.position.x = 1.65;
  blade.castShadow = true;
  g.add(blade);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.22, 6), toon('#8d5c36'));
  grip.rotation.z = Math.PI / 2;
  grip.position.x = -OAR_INBOARD;
  g.add(grip);
  g.userData.blade = blade;
  g.userData.grip = grip;
  return g;
}

function buildRowboat(group) {
  const S = ROW;
  buildHull(S, group);
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (let i = -3; i <= 3; i++) {
    parts.push(part(box, i % 2 ? '#b98455' : '#a8744a', { x: i * 0.11, y: -S.D + 0.1, z: 0, sx: 0.1, sy: 0.03, sz: S.L * 0.62 }));
  }
  for (const [t, c] of [[0.18, '#a8744a'], [0.47, '#b98455'], [0.74, '#a8744a']]) {
    parts.push(part(box, c, { y: S.rimY(t) - 0.14, z: -S.L / 2 + t * S.L, sx: S.halfWidth(t) * 2 - 0.06, sy: 0.05, sz: 0.3 }));
  }
  // oarlocks sit ahead of the rower, who faces the bow and pushes the grips forward
  const LOCK_T = 0.54;
  for (const sx of [-1, 1]) parts.push(part(box, '#5a5d63', { x: sx * (S.halfWidth(LOCK_T) + 0.02), y: S.rimY(LOCK_T) + 0.14, z: -S.L / 2 + LOCK_T * S.L, sx: 0.05, sy: 0.28, sz: 0.05 }));
  const fittings = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  fittings.receiveShadow = fittings.castShadow = true;
  group.add(fittings);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), toon('#ff8a3d'));
  ring.position.set(0.35, S.rimY(0.74) - 0.05, -S.L / 2 + 0.74 * S.L);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  const oars = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * (S.halfWidth(LOCK_T) + 0.02), S.rimY(LOCK_T) + 0.3, -S.L / 2 + LOCK_T * S.L);
    const oar = createOar();
    oar.scale.x = sx;
    pivot.add(oar);
    group.add(pivot);
    oars.push({ pivot, oar, sx });
  }
  return {
    spec: S,
    oars,
    seatLocal: new THREE.Vector3(0, S.rimY(0.47) - 0.12, -S.L / 2 + 0.47 * S.L - 0.05),
    sternLocal: -S.L / 2,
  };
}

function buildJonBoat(group) {
  const S = JON;
  buildHull(S, group, { bowCap: true });
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  // ribbed aluminium floor
  for (let i = -4; i <= 4; i++) parts.push(part(box, i % 2 ? '#9aa3a8' : '#8d969b', { x: i * 0.15, y: -S.D + 0.05, z: -0.3, sx: 0.13, sy: 0.03, sz: S.L * 0.62 }));
  // bench seats
  for (const t of [0.14, 0.5, 0.82]) {
    const z = -S.L / 2 + t * S.L;
    parts.push(part(box, '#b9c1c5', { y: S.rimY(t) - 0.1, z, sx: S.halfWidth(t) * 2 - 0.08, sy: 0.07, sz: 0.34 }));
    parts.push(part(box, '#8d969b', { y: S.rimY(t) - 0.33, z, sx: S.halfWidth(t) * 2 - 0.1, sy: 0.42, sz: 0.04 }));
  }
  // cushion + cooler + rod holders
  parts.push(part(box, '#d9503f', { y: S.rimY(0.14) - 0.04, z: -S.L / 2 + 0.14 * S.L, sx: 0.5, sy: 0.05, sz: 0.3 }));
  parts.push(part(box, '#f1f1ee', { x: 0.42, y: -S.D + 0.26, z: 0.45, sx: 0.42, sy: 0.38, sz: 0.3 }));
  parts.push(part(box, '#3fa7d6', { x: 0.42, y: -S.D + 0.47, z: 0.45, sx: 0.44, sy: 0.06, sz: 0.32 }));
  for (const sx of [-1, 1]) parts.push(part(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6), '#5c6266', { x: sx * (S.halfWidth(0.3) - 0.05), y: S.rimY(0.3) + 0.05, z: -S.L / 2 + 0.3 * S.L, rx: -0.4 }));
  // registration numbers on the bow
  for (const sx of [-1, 1]) parts.push(part(box, '#e9e2c9', { x: sx * (S.halfWidth(0.68) + 0.002), y: S.rimY(0.68) - 0.2, z: -S.L / 2 + 0.68 * S.L, sx: 0.01, sy: 0.08, sz: 0.55 }));
  const fittings = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  fittings.receiveShadow = fittings.castShadow = true;
  group.add(fittings);

  // outboard motor on the transom; pivots to steer, prop spins
  const { motor, prop, cowlMat } = buildOutboard({ tiller: true });
  motor.position.set(0, S.rimY(0) + 0.06, -S.L / 2 - 0.08);
  group.add(motor);

  return {
    spec: S,
    motor,
    prop,
    cowlMat,
    seatLocal: new THREE.Vector3(-0.12, S.rimY(0.14) - 0.08, -S.L / 2 + 0.14 * S.L + 0.05),
    sternLocal: -S.L / 2 - 0.3,
  };
}


// Outboard engine. The cowling takes the engine's colour so upgrades show.
// tiller = small motors are steered by hand; bigger ones from a console.
function buildOutboard({ scale = 1, tiller = false } = {}) {
  const motor = new THREE.Group();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const mParts = [];
  mParts.push(part(box, '#f4f1e8', { y: 0.2, z: -0.12, sx: 0.345, sy: 0.05, sz: 0.48 }));
  mParts.push(part(box, '#3a4044', { y: -0.25, z: -0.1, sx: 0.12, sy: 0.7, sz: 0.16 }));
  mParts.push(part(box, '#2f3437', { y: -0.68, z: -0.12, sx: 0.14, sy: 0.14, sz: 0.36 }));
  mParts.push(part(box, '#3a4044', { y: -0.48, z: -0.14, sx: 0.04, sy: 0.08, sz: 0.3 }));
  if (tiller) {
    // tiller arm reaching forward to the driver
    mParts.push(part(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), '#2f3437', { x: 0.12, y: 0.15, z: 0.28, rx: Math.PI / 2 - 0.25 }));
    mParts.push(part(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 8), '#d9503f', { x: 0.12, y: 0.22, z: 0.58, rx: Math.PI / 2 - 0.25 }));
  } else {
    // console-steered: no handle, just the steering and throttle cables looping
    // out of the front of the cowl and down into the stern
    for (const [cx, k] of [[0.05, 0], [-0.04, 0.02]]) {
      mParts.push(part(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 6), '#1d1d22', { x: cx, y: 0.06 - k, z: 0.12, rx: Math.PI / 2 - 0.2 }));
      mParts.push(part(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6), '#1d1d22', { x: cx, y: -0.04 - k, z: 0.21, rx: 0.15 }));
    }
  }
  const body = new THREE.Mesh(merge(mParts), toon(0xffffff, { vertexColors: true }));
  body.castShadow = true;
  motor.add(body);
  const cowlMat = toon('#2f3437');
  const cowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.22, 4, 10), cowlMat);
  cowl.position.set(0, 0.2, -0.12);
  cowl.scale.set(0.85, 1, 1.15);
  cowl.castShadow = true;
  motor.add(cowl);
  const prop = new THREE.Group();
  prop.position.set(0, -0.68, -0.33);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.015), toon('#c9cdd0'));
    blade.position.y = 0.1;
    const holder = new THREE.Group();
    holder.rotation.z = (i / 3) * Math.PI * 2;
    blade.rotation.y = 0.5;
    holder.add(blade);
    prop.add(holder);
  }
  motor.add(prop);
  motor.scale.setScalar(scale);
  return { motor, prop, cowlMat };
}

// A flat deck that follows the hull's outline between t0 and t1.
function deckGeometry(spec, t0, t1, y, inset = 0.04, thick = 0.06) {
  const pts = [];
  const N = 16;
  for (let j = 0; j <= N; j++) {
    const t = t0 + (t1 - t0) * (j / N);
    pts.push(new THREE.Vector2(spec.halfWidth(t) - inset, -spec.L / 2 + t * spec.L));
  }
  for (let j = N; j >= 0; j--) {
    const t = t0 + (t1 - t0) * (j / N);
    pts.push(new THREE.Vector2(-spec.halfWidth(t) + inset, -spec.L / 2 + t * spec.L));
  }
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: thick, bevelEnabled: false });
  g.rotateX(Math.PI / 2); // shape y -> world z, extrusion points down
  g.translate(0, y, 0);
  return g;
}

function buildBassBoat(group) {
  const S = BASS;
  buildHull(S, group, { bowCap: true });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const zAt = (t) => -S.L / 2 + t * S.L;
  const floorY = S.rimY(0.4) - 0.42;
  const deckY = S.rimY(0.62) - 0.1;
  const rearY = S.rimY(0.1) - 0.1;

  // carpeted casting decks fore and aft, cockpit floor between them
  const carpet = toon('#4a5058');
  for (const [t0, t1, y] of [[0.6, 0.955, deckY], [0.015, 0.2, rearY], [0.2, 0.6, floorY]]) {
    const d = new THREE.Mesh(deckGeometry(S, t0, t1, y), carpet);
    d.receiveShadow = true;
    group.add(d);
  }

  const parts = [];
  // deck faces (the step down into the cockpit) and rod-locker lids
  parts.push(part(box, '#3d434b', { y: (deckY + floorY) / 2, z: zAt(0.6), sx: S.halfWidth(0.6) * 2 - 0.1, sy: deckY - floorY, sz: 0.04 }));
  parts.push(part(box, '#3d434b', { y: (rearY + floorY) / 2, z: zAt(0.2), sx: S.halfWidth(0.2) * 2 - 0.1, sy: rearY - floorY, sz: 0.04 }));
  for (const sx of [-1, 1]) parts.push(part(box, '#565e68', { x: sx * 0.38, y: deckY + 0.005, z: zAt(0.72), sx: 0.42, sy: 0.012, sz: 0.9 }));
  parts.push(part(box, '#565e68', { y: rearY + 0.005, z: zAt(0.1), sx: 0.9, sy: 0.012, sz: 0.4 }));

  // console with dash and gauges (driver side)
  const cz = zAt(0.52), cx = 0.48;
  parts.push(part(box, '#f4f1e8', { x: cx, y: floorY + 0.32, z: cz, sx: 0.56, sy: 0.64, sz: 0.5 }));
  parts.push(part(box, '#d63a3f', { x: cx, y: floorY + 0.65, z: cz, sx: 0.58, sy: 0.04, sz: 0.52 }));
  parts.push(part(box, '#2b2f35', { x: cx, y: floorY + 0.55, z: cz - 0.26, sx: 0.48, sy: 0.18, sz: 0.03, rx: -0.35 }));
  for (const gx of [-0.12, 0.12]) parts.push(part(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), '#f2b134', { x: cx + gx, y: floorY + 0.56, z: cz - 0.28, rx: Math.PI / 2 - 0.35 }));
  // seats on pedestals: driver, passenger, and one up on the front deck
  const seat = (x, y, z) => {
    parts.push(part(new THREE.CylinderGeometry(0.04, 0.05, y - floorY, 8), '#c9cdd0', { x, y: (y + floorY) / 2, z }));
    parts.push(part(box, '#f4f1e8', { x, y: y + 0.04, z, sx: 0.44, sy: 0.1, sz: 0.42 }));
    parts.push(part(box, '#d63a3f', { x, y: y - 0.02, z, sx: 0.46, sy: 0.03, sz: 0.44 }));
    parts.push(part(box, '#f4f1e8', { x, y: y + 0.27, z: z - 0.2, sx: 0.42, sy: 0.4, sz: 0.08, rx: -0.12 }));
    parts.push(part(box, '#d63a3f', { x, y: y + 0.27, z: z - 0.245, sx: 0.3, sy: 0.25, sz: 0.012, rx: -0.12 }));
  };
  const seatY = floorY + 0.42;
  seat(cx, seatY, zAt(0.36));
  seat(-cx, seatY, zAt(0.36));
  seat(0, deckY + 0.36, zAt(0.8));
  // bow trolling motor, nav lights, stern cleats
  parts.push(part(box, '#2b2f35', { y: S.rimY(0.95) + 0.02, z: zAt(0.94), sx: 0.18, sy: 0.06, sz: 0.3 }));
  parts.push(part(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), '#2b2f35', { x: 0.06, y: S.rimY(0.95) - 0.38, z: zAt(0.965) + 0.04, rx: 0.15 }));
  parts.push(part(new THREE.CapsuleGeometry(0.05, 0.16, 3, 8), '#2b2f35', { x: 0.06, y: S.rimY(0.95) - 0.84, z: zAt(0.965) + 0.1, rx: Math.PI / 2 }));
  parts.push(part(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 5), '#c9cdd0', { y: S.rimY(0.99) + 0.14, z: zAt(0.985) }));
  parts.push(part(new THREE.SphereGeometry(0.035, 8, 6), '#f4f1e8', { y: S.rimY(0.99) + 0.29, z: zAt(0.985) }));
  for (const sx of [-1, 1]) {
    parts.push(part(new THREE.SphereGeometry(0.025, 6, 4), sx > 0 ? '#3ec46d' : '#e2574c', { x: sx * 0.05, y: S.rimY(0.97) + 0.03, z: zAt(0.97) }));
    parts.push(part(box, '#c9cdd0', { x: sx * (S.halfWidth(0.08) - 0.08), y: S.rimY(0.08) + 0.02, z: zAt(0.08), sx: 0.04, sy: 0.03, sz: 0.16 }));
  }
  const fittings = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  fittings.receiveShadow = fittings.castShadow = true;
  group.add(fittings);

  // steering wheel (turns as you steer)
  const wheel = new THREE.Group();
  wheel.position.set(cx, floorY + 0.5, cz - 0.3);
  wheel.rotation.x = -0.6;
  const wheelMat = toon('#1d1d22');
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 18), wheelMat));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8), toon('#c9cdd0'));
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.13, 0.012), wheelMat);
    spoke.position.set(Math.sin(a) * 0.065, Math.cos(a) * 0.065, 0);
    spoke.rotation.z = -a;
    wheel.add(spoke);
  }
  const steer = new THREE.Group();
  steer.add(wheel);
  group.add(steer);

  // windshield
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.015), new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.35, depthWrite: false }));
  glass.position.set(cx, floorY + 0.8, cz + 0.12);
  glass.rotation.x = -0.45;
  glass.renderOrder = 4;
  group.add(glass);

  const { motor, prop, cowlMat } = buildOutboard({ scale: 1.45 });
  motor.position.set(0, S.rimY(0) + 0.1, -S.L / 2 - 0.1);
  group.add(motor);

  return {
    spec: S,
    motor,
    prop,
    cowlMat,
    wheel: hub.parent,
    // the character's hips sit ~0.4 above its origin when seated
    seatLocal: new THREE.Vector3(cx, seatY - 0.3, zAt(0.36) + 0.04),
    sternLocal: -S.L / 2 - 0.45,
  };
}

function buildSkiff(group) {
  let rodHolderSpot = null;
  const S = SKIFF;
  buildHull(S, group, { bowCap: true });
  const zAt = (t) => -S.L / 2 + t * S.L;
  const deckY = S.rimY(0.5) - 0.12;
  // one flat non-skid deck end to end (flats skiffs are all deck)
  const deck = new THREE.Mesh(deckGeometry(S, 0.02, 0.96, deckY), toon('#e2ded2'));
  deck.receiveShadow = true;
  group.add(deck);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const parts = [];
  // hatches
  for (const t of [0.12, 0.78]) parts.push(part(box, '#d2cec2', { y: deckY + 0.004, z: zAt(t), sx: 0.9, sy: 0.01, sz: 0.5 }));
  // little center console with a cooler seat in front
  const cz = zAt(0.45);
  parts.push(part(box, '#eceae2', { y: deckY + 0.42, z: cz, sx: 0.62, sy: 0.84, sz: 0.5 }));
  parts.push(part(box, '#2f7a8a', { y: deckY + 0.86, z: cz, sx: 0.64, sy: 0.05, sz: 0.52 }));
  parts.push(part(box, '#2b2f35', { y: deckY + 0.74, z: cz - 0.26, sx: 0.5, sy: 0.18, sz: 0.03, rx: -0.3 }));
  parts.push(part(box, '#f1f1ee', { y: deckY + 0.22, z: cz + 0.62, sx: 0.66, sy: 0.44, sz: 0.42 }));
  parts.push(part(box, '#2f7a8a', { y: deckY + 0.45, z: cz + 0.62, sx: 0.68, sy: 0.05, sz: 0.44 }));
  // poling platform over the outboard: four tubes and a teak top
  const platY = deckY + 0.95, pz = zAt(0.06);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(part(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), '#c9cdd0', { x: sx * 0.32, y: deckY + 0.47, z: pz + sz * 0.25 + 0.15, rx: sz * 0.12 }));
  }
  parts.push(part(box, '#b08a5a', { y: platY, z: pz + 0.15, sx: 0.82, sy: 0.05, sz: 0.62 }));
  parts.push(part(box, '#c9cdd0', { y: platY - 0.03, z: pz + 0.15, sx: 0.86, sy: 0.03, sz: 0.66 }));
  // push pole stowed along the gunwale
  parts.push(part(new THREE.CylinderGeometry(0.02, 0.02, 4.8, 5), '#e8c43a', { x: S.halfWidth(0.5) - 0.12, y: S.rimY(0.5) + 0.04, z: zAt(0.5), rx: Math.PI / 2 }));
  // bow and stern cleats, rod holders on the console
  for (const sx of [-1, 1]) {
    parts.push(part(box, '#c9cdd0', { x: sx * (S.halfWidth(0.1) - 0.1), y: S.rimY(0.1) + 0.02, z: zAt(0.1), sx: 0.04, sy: 0.03, sz: 0.16 }));
    parts.push(part(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), '#5c6266', { x: sx * 0.22, y: deckY + 0.95, z: cz + 0.2, rx: -0.4 }));
    // the starboard one takes the rod while you run (its mouth, tilted like the tube)
    if (sx > 0) rodHolderSpot = { pos: new THREE.Vector3(0.22, deckY + 0.95 + 0.15 * Math.cos(0.4), cz + 0.2 - 0.15 * Math.sin(0.4)), rot: new THREE.Euler(-0.4, 0, 0), bare: true };
  }
  const fittings = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
  fittings.receiveShadow = fittings.castShadow = true;
  group.add(fittings);

  const { motor, prop, cowlMat } = buildOutboard({ scale: 1.25 });
  motor.position.set(0, S.rimY(0) + 0.08, -S.L / 2 - 0.08);
  group.add(motor);

  // steering wheel on the back of the console; the driver stands behind it
  const wheel = new THREE.Group();
  wheel.position.set(0, deckY + SKIFF_WHEEL.y, cz - 0.3);
  wheel.rotation.x = 0.45;
  const wheelMat = toon('#1d1d22');
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 6, 18), wheelMat));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), toon('#c9cdd0'));
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.14, 0.012), wheelMat);
    spoke.position.set(Math.sin(a) * 0.07, Math.cos(a) * 0.07, 0);
    spoke.rotation.z = -a;
    wheel.add(spoke);
  }
  // column from the console face up to the wheel hub
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.16, 6), toon('#2b2f35'));
  column.rotation.x = Math.PI / 2 + 0.45;
  column.position.set(0, deckY + SKIFF_WHEEL.y - 0.03, cz - 0.24);
  group.add(column);
  group.add(wheel);

  // the push pole, held while poling
  const pole = new THREE.Group();
  const poleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 5.2, 6), toon('#e8c43a'));
  poleMesh.position.y = -1.6;
  pole.add(poleMesh);
  const foot = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 6), toon('#2b2f35'));
  foot.position.y = -4.25;
  foot.rotation.x = Math.PI;
  pole.add(foot);
  pole.visible = false;
  group.add(pole);

  return {
    spec: S,
    motor,
    prop,
    cowlMat,
    pole,
    platformY: platY,
    wheel,
    // driving stands at the console (origin at the feet), not on the cooler seat
    rodHolderSpot,
    seatLocal: new THREE.Vector3(0, deckY + 0.02, cz - 0.3 - SKIFF_WHEEL.reach),
    standDrive: true,
    // the character's origin is at its feet when standing
    standLocal: new THREE.Vector3(0, platY + 0.03, pz + 0.15),
    sternLocal: -S.L / 2 - 0.4,
  };
}

// The rod holder the driver drops the rod into: by default clamped inside the
// starboard gunwale just behind the seat, within reach (a boat can name its
// own spot instead, like the skiff's console holder). The returned group's
// origin is the holder's mouth, +y pointing up the tube.
function buildRodHolder(S, group, parts) {
  const holder = new THREE.Group();
  const spot = parts.rodHolderSpot;
  if (spot) {
    holder.position.copy(spot.pos);
    holder.rotation.copy(spot.rot);
    group.add(holder);
    if (spot.bare) return holder;
  } else {
    // beside the driver's hip, where a seated hand can reach
    const z = parts.seatLocal.z + 0.1;
    const t = Math.min(0.95, Math.max(0.05, (z + S.L / 2) / S.L));
    holder.position.set(S.halfWidth(t) - 0.1, S.rimY(t) + 0.03, z);
    holder.rotation.set(-0.3, 0, -0.15); // leaning aft and a little outboard, the way rods ride while you run
  }
  const metal = toon('#b8bec6');
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.26, 10, 1, true), metal);
  tube.position.y = -0.11;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.009, 6, 14), metal);
  lip.rotation.x = Math.PI / 2;
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.07), toon('#5a5d63'));
  clamp.position.set(0.03, -0.05, 0);
  for (const m of [tube, lip, clamp]) {
    m.castShadow = true;
    holder.add(m);
  }
  group.add(holder);
  return holder;
}

const BUILDERS = { row: buildRowboat, jon: buildJonBoat, bass: buildBassBoat, skiff: buildSkiff };

// ---------------------------------------------------------------------------

export class Boat {
  // kind: 'row' (oars) or 'motor' (outboard engine)
  constructor(game, kind = 'row') {
    this.game = game;
    this.kind = kind;
    this.group = new THREE.Group();
    this.model = null;
    this.setModel(kind === 'motor' ? 'jon' : 'row');
    const moor = AREA.boatMoor;
    this.pos = new THREE.Vector3(moor.x, 0, moor.z);
    this.heading = moor.heading;
    this.speed = 0;
    this.angVel = 0;
    this.rowPhase = 0;
    this.rowing = 0;
    this.oarDrive = [0, 0]; // per oar (left x<0, right x>0): +1 pulls ahead, -1 backs water
    this.throttle = 0;
    this.rpm = 0;
    this.steer = 0;
    this.wakeT = 0;
    this.sprayT = 0;
    this.owned = false;
    this.group.visible = false;
    this.speedAbs = 0;
    this.pitch = 0;
    this.roll = 0;
    this.engineHP = 5;
    // rivers: the current carries the boat unless the anchor is down
    this.anchored = false;
    this.drift = new THREE.Vector3();
    this.escape = new THREE.Vector3(); // away from whatever the hull is touching
    this.contact = new THREE.Vector3(); // last known direction out of a collision
    this.stuckT = 0;
    this.recoverT = 0;
    // flats skiff: stand on the platform and pole silently
    this.poling = false;
    this.poleT = 0;
    this.scrapeT = 0;
    this.anchorRope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.6, 5), new THREE.MeshLambertMaterial({ color: '#c9b48a' }));
    this.anchorRope.visible = false;
    game.scene.add(this.group, this.anchorRope);
  }

  setAnchor(down) {
    this.anchored = down;
    if (down) {
      this.speed *= 0.3;
      this.angVel = 0;
    }
  }

  // swap the hull (e.g. jon boat -> bass boat); keeps position and state
  setModel(model) {
    if (model === this.model) return;
    this.model = model;
    // things carried in the boat but owned elsewhere (the stowed rod) come out
    // before the old model is torn down, so they aren't disposed with it
    const portable = [];
    this.group.traverse((o) => o.userData.portable && portable.push(o));
    portable.forEach((o) => o.removeFromParent());
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
    }
    this.parts = BUILDERS[model](this.group);
    this.spec = this.parts.spec;
    this.oars = this.parts.oars || [];
    this.seatLocal = this.parts.seatLocal;
    // rim sample points (for the freeboard guard) and the waterline footprint
    // the water shader cuts out
    {
      const S = this.spec;
      this.rimPoints = [];
      for (const t of [0.02, 0.2, 0.5, 0.8, 0.97]) {
        for (const sx of [-1, 1]) this.rimPoints.push(new THREE.Vector3(sx * S.halfWidth(t) * 0.97, S.rimY(t), -S.L / 2 + t * S.L));
      }
      this.hullWidths = Array.from({ length: 9 }, (_, i) => Math.max(0, S.halfWidth(Math.min(0.99, Math.max(0.01, i / 8))) - 0.06));
      this.rimGuard = 0;
    }
    this.standLocal = this.parts.standLocal || null;
    if (!this.standLocal) this.poling = false;
    this.rodHolder = buildRodHolder(this.spec, this.group, this.parts);
    if (this.engineColor) this.setEngineColor(this.engineColor);
  }

  setEngineColor(color) {
    this.engineColor = color;
    this.parts.cowlMat?.color.set(color);
  }

  // back to the mooring spot at the dock
  moor() {
    const m = AREA.boatMoor;
    this.pos.set(m.x, 0, m.z);
    this.heading = m.heading;
    this.speed = this.angVel = this.throttle = 0;
    this.anchored = false;
    this.drift.set(0, 0, 0);
  }

  get topSpeed() {
    // oyster-scraped hulls lose a bit of speed until they're patched up
    const hull = 1 - 0.45 * (this.game.save?.data.hullDamage || 0);
    return this.kind === 'motor' ? 6 * Math.pow(this.engineHP / 5, 0.45) * hull : 3.4;
  }

  get canPole() {
    return !!this.standLocal;
  }

  setPoling(on) {
    this.poling = on && this.canPole;
    this.throttle = 0;
    if (this.parts.pole) this.parts.pole.visible = this.poling;
  }

  setOwned(v) {
    this.owned = v;
    this.group.visible = v;
    if (!v) this.game.world?.water.setHull?.(null);
  }

  seatWorld(out) {
    this.group.updateMatrixWorld(true);
    return out.copy(this.poling ? this.standLocal : this.seatLocal).applyMatrix4(this.group.matrixWorld);
  }

  hullPoints() {
    const f = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
    const r = { x: -f.z, z: f.x };
    const hl = this.spec.L / 2 - 0.05, hw = this.spec.W / 2;
    const pts = [];
    for (const [a, b] of [[hl, 0], [-hl, 0], [hl * 0.5, hw * 0.7], [hl * 0.5, -hw * 0.7], [-hl * 0.5, hw * 0.95], [-hl * 0.5, -hw * 0.95], [0, hw], [0, -hw]]) {
      pts.push({ x: this.pos.x + f.x * a + r.x * b, z: this.pos.z + f.z * a + r.z * b });
    }
    return pts;
  }

  collides() {
    return this.penetration() > 0;
  }

  // How badly the hull is wedged into shallows, rocks or the dock (0 = floating free).
  // Also leaves the direction away from whatever it's touching in this.escape.
  penetration() {
    let pen = 0;
    let ex = 0, ez = 0;
    // how much water the hull needs: a skiff floats in ankle-deep water, and a
    // pole can push it through even skinnier spots
    const draft = this.poling ? 0.1 : this.spec.draft ?? 0.4;
    this.onOysters = false;
    for (const p of this.hullPoints()) {
      let hit = 0;
      const d = AREA.waterDepthAt(p.x, p.z);
      if (d < draft) {
        hit = draft - d + 0.05;
        if (AREA.oysterAt?.(p.x, p.z)) this.onOysters = true;
      }
      if (AREA.dockSolids.some((s) => p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ)) hit += 0.5;
      if (hit > 0) {
        pen += hit;
        ex += (this.pos.x - p.x) * hit;
        ez += (this.pos.z - p.z) * hit;
      }
    }
    // posts, pilings and buoys: compare each one with the hull's outline
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const L2 = this.spec.L / 2;
    for (const p of boatPosts()) {
      const dx = p.x - this.pos.x, dz = p.z - this.pos.z;
      if (Math.abs(dx) > L2 + 1 || Math.abs(dz) > L2 + 1) continue;
      const along = dx * fx + dz * fz;
      if (Math.abs(along) > L2 + p.r) continue;
      const side = Math.abs(dx * fz - dz * fx);
      const t = Math.min(1, Math.max(0, along / this.spec.L + 0.5));
      let o = this.spec.halfWidth(t) + p.r - side;
      if (Math.abs(along) > L2) o = Math.min(o, L2 + p.r - Math.abs(along));
      if (o <= 0) continue;
      const hit = o * 8 // stiff: posts barely give;
      pen += hit;
      const d = Math.hypot(dx, dz) || 1;
      ex -= (dx / d) * hit;
      ez -= (dz / d) * hit;
    }
    const l = Math.hypot(ex, ez);
    this.escape.set(l > 1e-4 ? ex / l : 0, 0, l > 1e-4 ? ez / l : 0);
    return pen;
  }

  // drive: { throttle -1..1, turn -1..1 } or null when nobody is aboard
  update(dt, t, drive) {
    if (!this.owned) return;
    const throttle = drive ? drive.throttle : 0;
    const turn = drive ? drive.turn : 0;
    if (this.poling) this.drivePole(dt, throttle, turn, !!drive);
    else if (this.kind === 'motor') this.driveMotor(dt, throttle, turn, !!drive);
    else this.driveOars(dt, throttle, turn);
    this.scrapeT = Math.max(0, this.scrapeT - dt);

    // the river pushes you downstream while you're aboard; an anchor holds you still
    if (AREA.currentAt && drive && !this.anchored) {
      const c = AREA.currentAt(this.pos.x, this.pos.z);
      this.drift.x = damp(this.drift.x, c.x, 1.5, dt);
      this.drift.z = damp(this.drift.z, c.z, 1.5, dt);
    } else {
      this.drift.x = damp(this.drift.x, 0, 3, dt);
      this.drift.z = damp(this.drift.z, 0, 3, dt);
    }
    // past the edge of the map a current pushes you back in, harder the further you go
    const out = AREA.bounds && drive ? outsideBounds(AREA.bounds, this.pos.x, this.pos.z) : null;
    if (out && out.s > 0) {
      const push = (this.topSpeed + 1) * 1.6 * smoothstep(0, AREA.bounds.soft ?? 20, out.s);
      this.drift.x = damp(this.drift.x, out.nx * push, 4, dt);
      this.drift.z = damp(this.drift.z, out.nz * push, 4, dt);
      if (out.s > 3 && !this.boundsWarned) {
        this.boundsWarned = true;
        this.game.ui?.toast(AREA.bounds.warning ?? "It's too rough out here. Turn back!", 'warn', 3600);
      }
    } else if (out && this.boundsWarned) this.boundsWarned = false;
    if (this.anchored) {
      this.speed *= Math.exp(-3 * dt);
      this.angVel *= Math.exp(-3 * dt);
    }
    this.moveWithCollisions(dt, !!drive);
    if (AREA.bounds) clampToBounds(AREA.bounds, this.pos);
    this.speedAbs = Math.abs(this.speed);

    // bob on the swell; motor boats lift their bow when planing
    const h = waveHeight(this.pos.x, this.pos.z, t);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const hb = waveHeight(this.pos.x + fx, this.pos.z + fz, t);
    const hs = waveHeight(this.pos.x - fz * 0.6, this.pos.z + fx * 0.6, t);
    const L = this.spec.L;
    // planing: the bow comes up (less on long hulls), pivoting near the stern
    const lift = this.kind === 'motor' ? Math.min(0.36 / L, this.speedAbs * 0.012) * Math.sign(this.speed) : this.speed * 0.015;
    const chop = this.kind === 'motor' ? Math.sin(t * 9) * 0.006 * Math.min(1, this.speedAbs / 5) : 0;
    this.pitch = damp(this.pitch, (h - hb) * 0.9 - lift + chop, 4, dt);
    // motor boats bank into a turn, harder the faster they're going; a rowboat
    // just rocks a little
    const bank = this.kind === 'motor'
      ? clamp(-this.angVel * Math.min(1.5, this.speedAbs / 6) * 0.19, -0.21, 0.21)
      : this.angVel * 0.06;
    this.roll = damp(this.roll, (hs - h) * 1.2 + bank + Math.sin(t * 1.1) * 0.012, 3, dt);
    const plane = this.kind === 'motor' ? Math.min(0.06, this.speedAbs * 0.006) + Math.max(0, -this.pitch) * L * 0.38 : 0;
    this.pos.y = h + 0.18 + Math.sin(t * 1.4) * 0.012 + plane;
    this.group.position.copy(this.pos);
    this.group.rotation.set(this.pitch, this.heading, this.roll, 'YXZ');
    // never let the rim dip under the swell (water would pour over the top)
    this.group.updateMatrix();
    let deficit = 0;
    for (const p of this.rimPoints) {
      _rim.copy(p).applyMatrix4(this.group.matrix);
      deficit = Math.max(deficit, waveHeight(_rim.x, _rim.z, t) + 0.07 - _rim.y);
    }
    this.rimGuard = deficit > this.rimGuard ? deficit : damp(this.rimGuard, deficit, 3, dt);
    this.pos.y += this.rimGuard;
    this.group.position.y = this.pos.y;
    this.game.world?.water.setHull?.({ x: this.pos.x, z: this.pos.z, heading: this.heading, L: L - 0.12, widths: this.hullWidths });

    if (this.kind === 'motor') this.animateMotor(dt, t);
    else this.animateOars();
    if (this.parts.pole) this.animatePole(dt);

    // anchor line off the bow
    this.anchorRope.visible = this.anchored;
    if (this.anchored) {
      const bow = this.spec.L / 2 - 0.35;
      this.anchorRope.position.set(this.pos.x + fx * bow, this.pos.y - 0.5, this.pos.z + fz * bow);
      this.anchorRope.rotation.set(0.35 * Math.cos(this.heading), 0, -0.35 * Math.sin(this.heading));
    }
    // a little wake trails off a boat sitting in the current
    if (this.anchored && AREA.currentAt) {
      const c = AREA.currentAt(this.pos.x, this.pos.z);
      if (Math.hypot(c.x, c.z) > 0.6 && Math.random() < dt * 3) this.game.world.water.addRipple(this.pos.x + c.x * 0.8, this.pos.z + c.z * 0.8, 0.4);
    }

    // wake ripples behind the stern, spray off the bow when fast
    this.wakeT -= dt;
    if (this.speedAbs > 0.35 && this.wakeT <= 0) {
      this.wakeT = Math.max(0.16, 0.45 - this.speedAbs * 0.04);
      const back = this.parts.sternLocal - 0.3;
      this.game.world.water.addRipple(this.pos.x + fx * back, this.pos.z + fz * back, 0.5 + Math.min(1, this.speedAbs * 0.12));
    }
    if (this.kind === 'motor' && this.speedAbs > 3.5) {
      this.sprayT -= dt;
      if (this.sprayT <= 0) {
        this.sprayT = 0.06;
        const bow = this.spec.L / 2 - 0.4;
        for (const side of [-1, 1]) {
          const px = this.pos.x + fx * bow - fz * side * 0.75, pz = this.pos.z + fz * bow + fx * side * 0.75;
          this.game.world.particles.spray(px, pz, -fz * side * 2.2 - fx * 0.5, fx * side * 2.2 - fz * 0.5, Math.min(1, this.speedAbs / 10));
        }
      }
    }
  }

  // Move, turn and drift, but never wedge the hull deeper into rocks or shallows.
  // The hull may graze a rock, and any move that doesn't make things worse is
  // allowed, so a pinned boat can always turn or slide free. If it stays stuck,
  // it swings round to face up or down river and sidesteps toward deeper water.
  moveWithCollisions(dt, aboard) {
    const GRAZE = 0.12;
    const pen0 = this.penetration();
    if (pen0 > 0) this.contact.copy(this.escape);
    const allowed = (pen) => pen <= Math.max(pen0 + 1e-4, GRAZE);
    const oldX = this.pos.x, oldZ = this.pos.z, oldH = this.heading;
    const recovering = aboard && this.recoverT > 0;
    if (recovering) {
      // the current lets go while the boat works itself free
      this.drift.set(0, 0, 0);
      this.recover(dt);
      return;
    }
    if (!aboard) this.recoverT = 0;
    let vx = Math.sin(oldH) * this.speed + this.drift.x, vz = Math.cos(oldH) * this.speed + this.drift.z;
    const tryMove = (dh, mx, mz) => {
      this.heading = oldH + dh;
      this.pos.x = oldX + mx * dt;
      this.pos.z = oldZ + mz * dt;
      return allowed(this.penetration());
    };
    const turn = this.angVel * dt;
    let hit = false;
    if (!tryMove(turn, vx, vz)) {
      hit = true;
      // the blocked pose tells us which way the rock is: slide along it instead
      if (this.escape.lengthSq() > 0) this.contact.copy(this.escape);
      const nx = this.contact.x, nz = this.contact.z;
      const into = vx * nx + vz * nz;
      if (into < 0) {
        vx -= nx * into;
        vz -= nz * into;
      }
      const dInto = this.drift.x * nx + this.drift.z * nz;
      if (dInto < 0) {
        this.drift.x -= nx * dInto;
        this.drift.z -= nz * dInto;
      }
      // then try: slide + turn, slide, pivot away from the rock while turning, just turn
      if (!tryMove(turn, vx, vz) && !tryMove(0, vx, vz) && !tryMove(turn, nx * 0.8, nz * 0.8) && !tryMove(turn, 0, 0)) tryMove(0, 0, 0);
      if (Math.abs(this.speed) > 0.6) {
        this.game.audio.bump(Math.min(1, Math.abs(this.speed) / 6));
        this.game.cam.addShake(Math.min(0.7, 0.15 + Math.abs(this.speed) * 0.06));
      }
      // oyster bars chew up a hull that hits them under power
      if (aboard && this.onOysters && Math.abs(this.speed) > 1.4 && this.scrapeT <= 0) this.scrapeOysters(Math.abs(this.speed));
      this.speed *= -0.25;
    }

    const moved = Math.hypot(this.pos.x - oldX, this.pos.z - oldZ);
    const stuck = hit && moved < 0.3 * dt + 0.002 && Math.abs(this.heading - oldH) < 0.2 * dt;
    this.stuckT = stuck ? this.stuckT + dt : Math.max(0, this.stuckT - dt);
    // rivers pin you against rocks, and the flats can leave you high and dry:
    // both get rescued. Elsewhere you can just back off.
    if (aboard && AREA.currentAt && this.stuckT > 0.6) this.startRecovery();
    else if (aboard && AREA.flats && this.stuckT > 1.6) this.startRecovery('Aground! Pushing off toward deeper water...');
  }

  // Find the nearest spot where the hull sits clear, pointing up or down river,
  // with open water just downstream so the current can carry you on. Then glide there.
  startRecovery(msg = 'Hung up on the rocks. Swinging the bow round...') {
    const c = AREA.currentAt ? AREA.currentAt(this.pos.x, this.pos.z) : { x: 0, z: 0 };
    const cl = Math.hypot(c.x, c.z);
    const wrap = (a) => ((a - this.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    let aligned = this.heading;
    if (cl > 0.05) {
      const down = Math.atan2(c.x, c.z);
      aligned = Math.abs(wrap(down)) < Math.abs(wrap(down + Math.PI)) ? down : down + Math.PI;
    }
    const x0 = this.pos.x, z0 = this.pos.z, h0 = this.heading;
    const clearAt = (x, z, h) => {
      this.pos.x = x;
      this.pos.z = z;
      this.heading = h;
      return this.penetration() === 0;
    };
    // score clear spots: close by, but out in deep water rather than a side pocket
    let target = null, bestScore = Infinity;
    for (let r = 0.6; r <= 12; r += 0.6) {
      if (target && r > bestScore + 4) break; // nothing further out can win
      const n = Math.max(8, Math.round(r * 4));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        if (!clearAt(x, z, aligned)) continue;
        if (cl > 0.05 && !clearAt(x + (c.x / cl) * 5, z + (c.z / cl) * 5, aligned)) continue;
        const score = r - 2 * Math.min(2, AREA.waterDepthAt(x, z));
        if (score < bestScore) {
          bestScore = score;
          target = { x, z, h: aligned };
        }
      }
    }
    this.pos.x = x0;
    this.pos.z = z0;
    this.heading = h0;
    this.recoverTarget = target || { x: x0 + this.contact.x * 2, z: z0 + this.contact.z * 2, h: aligned };
    this.recoverT = 4;
    this.stuckT = 0;
    this.drift.set(0, 0, 0);
    this.speed = 0;
    this.angVel = 0;
    this.game.ui.toast(msg, 'info', 1600);
  }

  // Ease toward the clear spot, swinging the bow round as we go. The hull is
  // allowed to scrape over the rock edge while it works itself free.
  recover(dt) {
    const t = this.recoverTarget;
    this.recoverT -= dt;
    const dx = t.x - this.pos.x, dz = t.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, 1.6 * dt);
    if (d > 1e-4) {
      this.pos.x += (dx / d) * step;
      this.pos.z += (dz / d) * step;
    }
    const dh = ((t.h - this.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.heading += Math.max(-1.0 * dt, Math.min(1.0 * dt, dh));
    this.speed = 0;
    if (d < 0.05 && Math.abs(dh) < 0.03) this.recoverT = 0;
  }

  driveOars(dt, throttle, turn) {
    const active = Math.abs(throttle) > 0 || Math.abs(turn) > 0;
    this.rowing = damp(this.rowing, active ? 1 : 0, 6, dt);
    // each oar strokes its own way: both ahead to go forward, both back to
    // reverse, one ahead and one back to spin (+x is the boat's left side)
    this.oars.forEach(({ sx }, i) => {
      const want = active ? clamp(throttle + turn * sx, -1, 1) : this.oarDrive[i];
      this.oarDrive[i] = damp(this.oarDrive[i], want, 8, dt);
    });
    if (active) {
      const prev = this.rowPhase;
      this.rowPhase += dt * Math.PI * 2 * 0.85;
      // power stroke on the first half of the cycle
      const power = Math.max(0, Math.sin(this.rowPhase));
      this.speed += throttle * power * 3.6 * dt;
      this.angVel += -turn * power * 2.4 * dt * (throttle < 0 ? -1 : 1);
      if (Math.floor(prev / (Math.PI * 2)) !== Math.floor(this.rowPhase / (Math.PI * 2))) this.strokeSplash();
    }
    this.speed *= Math.exp(-0.55 * dt);
    this.angVel *= Math.exp(-2.2 * dt);
    this.speed = clamp(this.speed, -1.6, 3.4);
  }

  driveMotor(dt, throttle, turn, aboard) {
    const vmax = this.topSpeed;
    this.throttle = damp(this.throttle, throttle, 3, dt);
    const target = this.throttle > 0 ? vmax * this.throttle : vmax * 0.3 * this.throttle;
    // more horsepower = punchier acceleration
    const accel = Math.abs(throttle) > 0 ? 0.35 + this.engineHP * 0.018 : 0.42;
    this.speed += (target - this.speed) * Math.min(1, accel * dt);
    // steering bites harder with speed, a touch even when idling
    const authority = 0.35 + 0.65 * Math.min(1, this.speedAbs / 4);
    const dir = this.speed < -0.2 ? -1 : 1;
    this.steer = damp(this.steer, turn, 6, dt);
    const wantAng = -this.steer * 1.1 * authority * dir;
    this.angVel = damp(this.angVel, wantAng, 3, dt);
    const load = Math.abs(this.throttle);
    this.rpm = damp(this.rpm, aboard ? 0.18 + load * 0.62 + Math.min(0.2, this.speedAbs / vmax * 0.2) : 0, 4, dt);
    if (aboard) this.game.audio.setEngine(this.rpm, load, this.engineHP);
  }

  // Push pole: slow, silent strokes. W/S push and back, A/D swing the stern.
  drivePole(dt, throttle, turn, aboard) {
    this.rpm = damp(this.rpm, 0, 4, dt);
    this.throttle = 0;
    const active = Math.abs(throttle) > 0 || Math.abs(turn) > 0;
    if (active && aboard) {
      const prev = this.poleT;
      this.poleT += dt * 0.75;
      // the push happens in the middle of each stroke
      const ph = (this.poleT % 1);
      const push = ph > 0.15 && ph < 0.65 ? Math.sin(((ph - 0.15) / 0.5) * Math.PI) : 0;
      this.speed += throttle * push * 1.5 * dt;
      this.angVel += -turn * push * 1.1 * dt;
      if (Math.floor(prev) !== Math.floor(this.poleT)) this.poleSplash();
    }
    this.speed *= Math.exp(-0.35 * dt);
    this.angVel *= Math.exp(-1.8 * dt);
    this.speed = clamp(this.speed, -0.6, 1.5);
  }

  poleSplash() {
    const { world, audio } = this.game;
    audio.oar();
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const back = this.parts.sternLocal - 0.6;
    world.water.addRipple(this.pos.x + fx * back + fz * 0.4, this.pos.z + fz * back - fx * 0.4, 0.45);
  }

  animatePole() {
    const pole = this.parts.pole;
    if (!this.poling) return;
    const ph = this.poleT % 1;
    // plant behind the stern, push, lift and recover forward
    const reach = Math.sin(ph * Math.PI * 2);
    pole.position.set(0.35, this.parts.platformY + 1.45, this.standLocal.z + 0.1);
    pole.rotation.set(-0.35 - reach * 0.28, 0, -0.12);
  }

  scrapeOysters(speed) {
    const s = this.game.save.data;
    const dmg = Math.min(0.25, 0.04 + speed * 0.012);
    s.hullDamage = Math.min(0.9, (s.hullDamage || 0) + dmg);
    this.scrapeT = 1.5;
    this.game.audio.snap();
    this.game.cam.addShake(0.6);
    this.game.world.particles.splash(this.pos.x, this.pos.z, 0.8);
    this.game.ui.toast(`CRUNCH! Oysters gouged the hull (${Math.round(s.hullDamage * 100)}% damage). Dot can patch it.`, 'bad', 3200);
    this.game.save.write();
  }

  animateOars() {
    const ph = this.rowPhase;
    this.oars.forEach(({ pivot, sx }, i) => {
      const d = this.oarDrive[i] * this.rowing;
      // the blade is in the water for the first half of the cycle and moves
      // toward the stern while it is (toward the bow when backing water),
      // then lifts and swings back for the next catch
      const sweep = -d * Math.cos(ph) * 0.42;
      const dip = 0.28 + Math.abs(d) * Math.sin(ph) * 0.22 + (1 - this.rowing) * 0.1;
      pivot.rotation.set(0, sx * sweep, -sx * dip);
    });
  }

  animateMotor(dt, t) {
    this.parts.motor.rotation.y = this.steer * 0.45;
    if (this.parts.wheel) this.parts.wheel.rotation.z = -this.steer * 1.6;
    this.parts.motor.rotation.x = Math.sin(t * 40) * 0.004 * this.rpm;
    this.parts.prop.rotation.z += dt * (8 + this.rpm * 70) * (this.throttle < -0.05 ? -1 : 1) * (this.rpm > 0.05 ? 1 : 0);
  }

  strokeSplash() {
    const { world, audio } = this.game;
    audio.oar();
    this.oars.forEach(({ oar }) => {
      const p = oar.userData.blade.getWorldPosition(new THREE.Vector3());
      world.particles.splash(p.x, p.z, 0.3);
      world.water.addRipple(p.x, p.z, 0.6);
    });
  }
}
