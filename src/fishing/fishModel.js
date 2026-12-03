import * as THREE from 'three';
import { toon, addOutlines } from '../world/materials.js';
import { valueNoise } from '../util/noise.js';

// Body proportions per silhouette (half-extents of a unit-length fish).
const SHAPES = {
  panfish: { w: 0.15, h: 0.36, headZ: 0.22, tail: 0.32, dorsal: 0.24 },
  perch: { w: 0.14, h: 0.24, headZ: 0.25, tail: 0.3, dorsal: 0.2 },
  bass: { w: 0.16, h: 0.25, headZ: 0.25, tail: 0.32, dorsal: 0.18, bigMouth: true },
  catfish: { w: 0.17, h: 0.17, headZ: 0.3, tail: 0.28, dorsal: 0.14, whiskers: true, flatHead: true },
  koi: { w: 0.15, h: 0.22, headZ: 0.26, tail: 0.34, dorsal: 0.12, longFins: true },
  trout: { w: 0.13, h: 0.2, headZ: 0.27, tail: 0.3, dorsal: 0.15, adipose: true },
  pike: { w: 0.11, h: 0.15, headZ: 0.3, tail: 0.28, dorsal: 0.13, bigMouth: true },
  sturgeon: { w: 0.12, h: 0.13, headZ: 0.3, tail: 0.36, dorsal: 0.1, whiskers: true, flatHead: true },
  drum: { w: 0.15, h: 0.24, headZ: 0.26, tail: 0.3, dorsal: 0.2 },
  flounder: { w: 0.05, h: 0.4, headZ: 0.22, tail: 0.24, dorsal: 0.1 },
  jack: { w: 0.14, h: 0.33, headZ: 0.24, tail: 0.38, dorsal: 0.16, forked: true },
  mackerel: { w: 0.1, h: 0.16, headZ: 0.3, tail: 0.34, dorsal: 0.12, forked: true },
  shark: { w: 0.13, h: 0.14, headZ: 0.3, tail: 0.4, dorsal: 0.34, flatHead: true, shark: true },
};

function bodyColor(sp, x, y, z, out) {
  const c = sp.colors;
  const back = new THREE.Color(c.back), side = new THREE.Color(c.side), belly = new THREE.Color(c.belly);
  const ny = y; // -1..1 within the body
  if (ny > 0.15) out.copy(side).lerp(back, Math.min(1, (ny - 0.15) / 0.5));
  else out.copy(belly).lerp(side, Math.min(1, Math.max(0, (ny + 0.55) / 0.7)));
  const accent = new THREE.Color(c.accent);
  switch (sp.pattern) {
    case 'bars':
      if (ny > -0.3 && Math.sin(z * 26) > 0.35) out.lerp(accent, 0.75);
      break;
    case 'bars-faint':
      if (ny > -0.2 && Math.sin(z * 22) > 0.5) out.lerp(accent, 0.35);
      break;
    case 'stripe':
      if (Math.abs(ny - 0.05 + Math.sin(z * 18) * 0.05) < 0.12 && z < 0.3) out.lerp(accent, 0.8);
      break;
    case 'spots':
      if (valueNoise(x * 30 + 3, z * 30 + y * 20) > 0.72 && ny > -0.4) out.lerp(accent, 0.85);
      break;
    case 'spots-small':
      if (valueNoise(x * 55, z * 55 + y * 40) > 0.8 && ny > -0.2) out.lerp(accent, 0.7);
      break;
    case 'speckle':
      if (valueNoise(x * 45 + 9, z * 45 + y * 30) > 0.75) out.lerp(accent, 0.6);
      break;
    case 'trout-spots':
    case 'pale-spots':
      if (valueNoise(x * 40 + 5, z * 40 + y * 26) > 0.74 && ny > -0.25) out.lerp(accent, 0.85);
      break;
    case 'pike-spots':
      if (valueNoise(x * 18, z * 55 + y * 9) > 0.7 && ny > -0.35) out.lerp(accent, 0.75);
      break;
    case 'rainbow':
      if (Math.abs(ny - 0.02) < 0.16) out.lerp(new THREE.Color(c.spot2 || '#e86a8a'), 0.7);
      if (valueNoise(x * 50 + 2, z * 50 + y * 30) > 0.8 && ny > -0.15) out.lerp(accent, 0.8);
      break;
    case 'brown':
      if (valueNoise(x * 34 + 1, z * 34 + y * 22) > 0.74 && ny > -0.35) out.lerp(accent, 0.8);
      else if (valueNoise(x * 30 + 40, z * 30 + y * 18) > 0.84 && ny > -0.2 && ny < 0.35) out.lerp(new THREE.Color(c.spot2 || '#d9442e'), 0.85);
      break;
    case 'brook':
      // wormy markings on the back, red dots on the flanks
      if (ny > 0.25 && Math.abs(Math.sin(z * 34 + Math.sin(x * 30) * 2.2)) < 0.3) out.lerp(accent, 0.7);
      else if (ny > -0.3 && valueNoise(x * 36 + 9, z * 36 + y * 20) > 0.82) out.lerp(new THREE.Color(c.spot2 || '#e2503a'), 0.85);
      break;
    case 'golden':
      if (Math.abs(ny - 0.0) < 0.12) out.lerp(new THREE.Color(c.spot2 || '#e2503a'), 0.8);
      if (ny > -0.2 && Math.sin(z * 22) > 0.6) out.lerp(accent, 0.35);
      break;
    case 'chain':
      if (ny > -0.3 && Math.abs(Math.sin(z * 30) * Math.sin(ny * 9 + x * 6)) < 0.18) out.lerp(accent, 0.7);
      break;
    case 'tiger':
      if (ny > -0.35 && Math.sin(z * 24 + Math.sin(ny * 6) * 1.6) > 0.35) out.lerp(accent, 0.75);
      break;
    case 'scutes':
      if ((Math.abs(ny - 0.55) < 0.08 || Math.abs(ny + 0.05) < 0.06) && Math.sin(z * 40) > 0) out.lerp(accent, 0.8);
      break;
    case 'tailspot':
    case 'tailspots': {
      // a redfish's black eye-spot(s) at the base of the tail
      const spots = sp.pattern === 'tailspots' ? [[-0.38, 0.05], [-0.3, 0.22], [-0.22, -0.02]] : [[-0.36, 0.08]];
      if (spots.some(([sz, sy]) => Math.hypot((z - sz) * 1.4, ny - sy) < 0.13)) out.set(c.accent);
      break;
    }
    case 'mottled':
      if (valueNoise(x * 14 + 3, z * 14 + y * 10) > 0.62) out.lerp(accent, 0.6);
      else if (valueNoise(x * 40, z * 40 + y * 30) > 0.82) out.lerp(new THREE.Color('#f2eee0'), 0.5);
      break;
    case 'koi': {
      const n = valueNoise(z * 7 + 2, y * 5 + x * 3);
      if (n > 0.5) out.set(c.back);
      else out.set(c.side);
      if (valueNoise(z * 9 + 20, y * 7) > 0.78) out.set(c.accent);
      break;
    }
    default:
  }
  return out;
}

function finShape(points) {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateY(-Math.PI / 2); // shape x -> world z
  return g;
}

export function createFishMesh(sp) {
  const shape = SHAPES[sp.shape] || SHAPES.perch;
  const root = new THREE.Group();
  const finMat = toon(sp.colors.fin, { side: THREE.DoubleSide });

  // body: a stretched sphere with tapered tail end
  const geo = new THREE.SphereGeometry(0.5, 18, 12);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // taper toward the tail (-z), fuller toward the head
    const t = z + 0.5; // 0 tail -> 1 head
    const taper = 0.35 + 0.65 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62 + 0.25);
    const ny = y / 0.5;
    x *= shape.w * 2 * taper;
    y *= shape.h * 2 * taper;
    if (shape.flatHead && t > 0.6) y *= 1 - (t - 0.6) * 0.6;
    bodyColor(sp, x / (shape.w * 2), ny, z, c);
    pos.setXYZ(i, x, y, z);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true }));
  body.castShadow = true;
  root.add(body);
  addOutlines(body, 0.018);

  // tail pivots at the back so it can wag
  const tail = new THREE.Group();
  tail.position.z = -0.47;
  const tl = shape.tail;
  const tailPts = shape.shark
    ? [[0, 0], [-tl, tl * 1.0], [-tl * 0.55, 0.02], [-tl * 0.6, -tl * 0.45]] // long upper lobe
    : shape.forked
      ? [[0, 0], [-tl, tl * 0.9], [-tl * 0.42, 0], [-tl, -tl * 0.9]]
      : [[0, 0], [-tl, tl * 0.75], [-tl * 0.72, 0], [-tl, -tl * 0.75]];
  const tailMesh = new THREE.Mesh(finShape(tailPts), finMat);
  tail.add(tailMesh);
  root.add(tail);

  // dorsal + belly fins
  const dh = shape.dorsal;
  const dorsal = new THREE.Mesh(finShape(shape.shark ? [[0.1, 0], [-0.08, dh], [-0.14, dh * 0.85], [-0.12, 0]] : [[0.2, 0], [0.05, dh], [-0.25, dh * 0.55], [-0.32, 0]]), finMat);
  dorsal.position.y = shape.h * 0.82;
  root.add(dorsal);
  const anal = new THREE.Mesh(finShape([[-0.05, 0], [-0.15, -dh * 0.45], [-0.3, -dh * 0.3], [-0.3, 0]]), finMat);
  anal.position.y = -shape.h * 0.7;
  root.add(anal);
  if (shape.adipose) {
    // the little fleshy fin trout carry near the tail
    const adi = new THREE.Mesh(finShape([[-0.26, 0], [-0.3, dh * 0.32], [-0.36, 0]]), finMat);
    adi.position.y = shape.h * 0.55;
    root.add(adi);
  }

  // pectoral fins that flap
  const pecs = [];
  for (const sx of [-1, 1]) {
    const pl = shape.longFins ? 0.22 : 0.14;
    const pg = new THREE.PlaneGeometry(pl, pl * 0.6);
    pg.translate(0, -pl * 0.3, -pl * 0.4);
    const pec = new THREE.Mesh(pg, finMat);
    pec.position.set(sx * shape.w * 0.9, -shape.h * 0.25, 0.18);
    pec.rotation.set(0, sx * 0.4, sx * 0.5);
    root.add(pec);
    pecs.push(pec);
  }

  // eyes
  const eyeWhite = toon('#ffffff');
  const pupil = new THREE.MeshBasicMaterial({ color: '#111111' });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), eyeWhite);
    eye.position.set(sx * shape.w * 0.72, shape.h * 0.28, 0.32);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), pupil);
    p.position.set(sx * 0.03, 0.005, 0.02);
    eye.add(p);
    root.add(eye);
    if (sp.ear) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), toon(sp.ear));
      ear.scale.set(0.4, 1, 1.3);
      ear.position.set(sx * shape.w * 0.86, shape.h * 0.1, 0.17);
      root.add(ear);
    }
  }

  if (shape.bigMouth) {
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(shape.w * 1.3, 0.02, 0.08), new THREE.MeshBasicMaterial({ color: '#2a2a22' }));
    mouth.position.set(0, -0.02, 0.44);
    root.add(mouth);
  }
  if (shape.whiskers) {
    const wMat = toon(sp.colors.accent);
    for (const sx of [-1, 1]) {
      for (const k of [0, 1]) {
        const wg = new THREE.CylinderGeometry(0.006, 0.01, 0.28, 4);
        wg.translate(0, -0.14, 0);
        const wh = new THREE.Mesh(wg, wMat);
        wh.position.set(sx * 0.06, -0.02 - k * 0.03, 0.46);
        wh.rotation.set(-1.2 + k * 0.3, 0, sx * (0.9 + k * 0.4));
        root.add(wh);
      }
    }
  }

  const holder = new THREE.Group();
  holder.add(root);
  holder.scale.setScalar(sp.size);
  holder.userData = { tail, pecs, root, phase: Math.random() * 6 };
  return holder;
}

// Wag the tail; speed 0..1 scales the frequency.
export function animateFish(fish, t, speed = 0.5, flop = 0) {
  const u = fish.userData;
  const f = 4 + speed * 12;
  u.tail.rotation.y = Math.sin(t * f + u.phase) * (0.35 + speed * 0.3 + flop * 0.3);
  u.pecs.forEach((p, i) => (p.rotation.x = Math.sin(t * f * 0.7 + i * 1.5) * 0.35));
  u.root.rotation.y = Math.sin(t * f + u.phase - 1) * (0.06 + flop * 0.25);
  u.root.rotation.z = flop * Math.sin(t * 9) * 0.25;
}

// Flat dark silhouette that sits on the water surface.
const shadowGeoCache = new Map();
export function createFishShadow(scale = 1) {
  const key = 'base';
  if (!shadowGeoCache.has(key)) {
    const s = new THREE.Shape();
    s.moveTo(0, 0.5);
    s.bezierCurveTo(0.16, 0.38, 0.17, -0.05, 0.05, -0.3);
    s.lineTo(0.16, -0.52);
    s.lineTo(0, -0.42);
    s.lineTo(-0.16, -0.52);
    s.lineTo(-0.05, -0.3);
    s.bezierCurveTo(-0.17, -0.05, -0.16, 0.38, 0, 0.5);
    const g = new THREE.ShapeGeometry(s, 12);
    g.rotateX(-Math.PI / 2); // shape +y -> world -z
    g.rotateY(Math.PI); // head toward +z to match fish meshes
    shadowGeoCache.set(key, g);
  }
  const mat = new THREE.MeshBasicMaterial({ color: '#0f2f3d', transparent: true, opacity: 0.0, depthWrite: false });
  const mesh = new THREE.Mesh(shadowGeoCache.get(key), mat);
  mesh.renderOrder = 2;
  mesh.scale.setScalar(scale);
  return mesh;
}
