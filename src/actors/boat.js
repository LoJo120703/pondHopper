import * as THREE from 'three';
import { toon } from '../world/materials.js';
import { waveHeight } from '../world/water.js';
import { AREA } from '../world/area.js';
import { part, merge } from '../util/geo.js';
import { damp, clamp } from '../util/noise.js';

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

function hullGeometry(spec, painted) {
  const NS = 30, NU = spec.NU;
  const pos = [], col = [];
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
  const outside = new THREE.Mesh(hullGeometry(spec, true), toon(0xffffff, { vertexColors: true, side: THREE.FrontSide }));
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

function createOar() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 2.1, 6), toon('#d9b27a'));
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.75;
  shaft.castShadow = true;
  g.add(shaft);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.16), toon('#3f9aa0'));
  blade.position.x = 1.65;
  blade.castShadow = true;
  g.add(blade);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.22, 6), toon('#8d5c36'));
  grip.rotation.z = Math.PI / 2;
  grip.position.x = -0.22;
  g.add(grip);
  g.userData.blade = blade;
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
  for (const sx of [-1, 1]) parts.push(part(box, '#5a5d63', { x: sx * (S.halfWidth(0.47) + 0.02), y: S.rimY(0.47) + 0.06, z: -S.L / 2 + 0.47 * S.L, sx: 0.05, sy: 0.12, sz: 0.05 }));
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
    pivot.position.set(sx * (S.halfWidth(0.47) + 0.02), S.rimY(0.47) + 0.1, -S.L / 2 + 0.47 * S.L);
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
  const motor = new THREE.Group();
  motor.position.set(0, S.rimY(0) + 0.06, -S.L / 2 - 0.08);
  const mParts = [];
  mParts.push(part(new THREE.CapsuleGeometry(0.2, 0.22, 4, 10), '#2f3437', { y: 0.2, z: -0.12, sx: 0.85, sz: 1.15 }));
  mParts.push(part(box, '#e2574c', { y: 0.2, z: -0.12, sx: 0.36, sy: 0.05, sz: 0.5 }));
  mParts.push(part(box, '#3a4044', { y: -0.25, z: -0.1, sx: 0.12, sy: 0.7, sz: 0.16 }));
  mParts.push(part(box, '#2f3437', { y: -0.68, z: -0.12, sx: 0.14, sy: 0.14, sz: 0.36 }));
  mParts.push(part(box, '#3a4044', { y: -0.48, z: -0.14, sx: 0.04, sy: 0.08, sz: 0.3 }));
  // tiller arm reaching forward to the driver
  mParts.push(part(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), '#2f3437', { x: 0.12, y: 0.15, z: 0.28, rx: Math.PI / 2 - 0.25 }));
  mParts.push(part(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 8), '#d9503f', { x: 0.12, y: 0.22, z: 0.58, rx: Math.PI / 2 - 0.25 }));
  const motorMesh = new THREE.Mesh(merge(mParts), toon(0xffffff, { vertexColors: true }));
  motorMesh.castShadow = true;
  motor.add(motorMesh);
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
  group.add(motor);

  return {
    spec: S,
    motor,
    prop,
    seatLocal: new THREE.Vector3(-0.12, S.rimY(0.14) - 0.08, -S.L / 2 + 0.14 * S.L + 0.05),
    sternLocal: -S.L / 2 - 0.3,
  };
}

// ---------------------------------------------------------------------------

export class Boat {
  // kind: 'row' (oars) or 'motor' (outboard engine)
  constructor(game, kind = 'row') {
    this.game = game;
    this.kind = kind;
    this.group = new THREE.Group();
    this.parts = kind === 'motor' ? buildJonBoat(this.group) : buildRowboat(this.group);
    this.spec = this.parts.spec;
    this.oars = this.parts.oars || [];
    this.seatLocal = this.parts.seatLocal;
    const moor = AREA.boatMoor;
    this.pos = new THREE.Vector3(moor.x, 0, moor.z);
    this.heading = moor.heading;
    this.speed = 0;
    this.angVel = 0;
    this.rowPhase = 0;
    this.rowing = 0;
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
    game.scene.add(this.group);
  }

  get topSpeed() {
    return this.kind === 'motor' ? 6 * Math.pow(this.engineHP / 5, 0.45) : 3.4;
  }

  setOwned(v) {
    this.owned = v;
    this.group.visible = v;
  }

  seatWorld(out) {
    this.group.updateMatrixWorld(true);
    return out.copy(this.seatLocal).applyMatrix4(this.group.matrixWorld);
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
    return this.hullPoints().some((p) => {
      if (AREA.waterDepthAt(p.x, p.z) < 0.4) return true;
      return AREA.dockSolids.some((s) => p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ);
    });
  }

  // drive: { throttle -1..1, turn -1..1 } or null when nobody is aboard
  update(dt, t, drive) {
    if (!this.owned) return;
    const throttle = drive ? drive.throttle : 0;
    const turn = drive ? drive.turn : 0;
    if (this.kind === 'motor') this.driveMotor(dt, throttle, turn, !!drive);
    else this.driveOars(dt, throttle, turn);

    const oldX = this.pos.x, oldZ = this.pos.z, oldH = this.heading;
    this.heading += this.angVel * dt;
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.z += Math.cos(this.heading) * this.speed * dt;
    if (this.collides()) {
      this.pos.x = oldX;
      this.pos.z = oldZ;
      this.heading = oldH;
      if (Math.abs(this.speed) > 0.6) {
        this.game.audio.bump(Math.min(1, Math.abs(this.speed) / 6));
        this.game.cam.addShake(Math.min(0.7, 0.15 + Math.abs(this.speed) * 0.06));
      }
      this.speed *= -0.25;
      this.angVel *= -0.3;
    }
    this.speedAbs = Math.abs(this.speed);

    // bob on the swell; motor boats lift their bow when planing
    const h = waveHeight(this.pos.x, this.pos.z, t);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const hb = waveHeight(this.pos.x + fx, this.pos.z + fz, t);
    const hs = waveHeight(this.pos.x - fz * 0.6, this.pos.z + fx * 0.6, t);
    const lift = this.kind === 'motor' ? Math.min(0.1, this.speedAbs * 0.012) * Math.sign(this.speed) : this.speed * 0.015;
    const chop = this.kind === 'motor' ? Math.sin(t * 9) * 0.006 * Math.min(1, this.speedAbs / 5) : 0;
    this.pitch = damp(this.pitch, (h - hb) * 0.9 - lift + chop, 4, dt);
    this.roll = damp(this.roll, (hs - h) * 1.2 + this.angVel * (this.kind === 'motor' ? -0.05 : 0.06) + Math.sin(t * 1.1) * 0.012, 4, dt);
    this.pos.y = h + 0.18 + Math.sin(t * 1.4) * 0.012 + (this.kind === 'motor' ? Math.min(0.06, this.speedAbs * 0.006) : 0);
    this.group.position.copy(this.pos);
    this.group.rotation.set(this.pitch, this.heading, this.roll, 'YXZ');

    if (this.kind === 'motor') this.animateMotor(dt, t);
    else this.animateOars();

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

  driveOars(dt, throttle, turn) {
    const active = Math.abs(throttle) > 0 || Math.abs(turn) > 0;
    this.rowing = damp(this.rowing, active ? 1 : 0, 6, dt);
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

  animateOars() {
    this.oars.forEach(({ pivot, sx }) => {
      const ph = this.rowPhase;
      const sweep = this.rowing * Math.cos(ph) * 0.55;
      // deeper in the water during the power half of the stroke
      const dip = 0.2 + this.rowing * Math.sin(ph) * 0.2 + (1 - this.rowing) * 0.1;
      pivot.rotation.set(0, sx * sweep, -sx * dip);
    });
  }

  animateMotor(dt, t) {
    this.parts.motor.rotation.y = this.steer * 0.45;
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
