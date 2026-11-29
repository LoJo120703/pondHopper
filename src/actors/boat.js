import * as THREE from 'three';
import { toon } from '../world/materials.js';
import { waveHeight } from '../world/water.js';
import { waterDepthAt } from '../world/terrain.js';
import { BOAT_MOOR, DOCK_SOLIDS } from '../world/layout.js';
import { part, merge } from '../util/geo.js';
import { damp, clamp } from '../util/noise.js';

const L = 3.6;
const W = 1.45;
const D = 0.5;

function halfWidth(t) {
  // t: 0 = stern transom, 1 = bow tip
  if (t < 0.55) return (W / 2) * (0.8 + 0.2 * Math.sin((t / 0.55) * Math.PI / 2));
  return (W / 2) * Math.max(0.03, Math.pow(Math.cos(((t - 0.55) / 0.45) * Math.PI / 2), 0.75));
}
function rimY(t) {
  return 0.06 + 0.2 * Math.pow(Math.max(0, t - 0.45) / 0.55, 2) + 0.04 * Math.pow(1 - t, 2);
}
function depthAt(t) {
  return D * (t < 0.6 ? 1 : 1 - 0.5 * Math.pow((t - 0.6) / 0.4, 2));
}

function hullGeometry(withStripes) {
  const NS = 28, NU = 14;
  const pos = [], col = [];
  const paint = new THREE.Color('#3f9aa0'), stripe = new THREE.Color('#fff6e6'), bottom = new THREE.Color('#c4553e');
  const c = new THREE.Color();
  for (let j = 0; j <= NS; j++) {
    const t = j / NS;
    const z = -L / 2 + t * L;
    const hw = halfWidth(t), rim = rimY(t), dep = depthAt(t);
    for (let k = 0; k <= NU; k++) {
      const phi = -Math.PI / 2 + (k / NU) * Math.PI;
      const x = hw * Math.sin(phi);
      const y = rim - dep * Math.pow(Math.cos(phi), 0.7);
      pos.push(x, y, z);
      const a = Math.abs(phi);
      if (withStripes && a > 1.42) c.copy(stripe);
      else if (withStripes && a < 0.5) c.copy(bottom);
      else c.copy(paint);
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
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function transomGeometry() {
  const NU = 14;
  const pts = [];
  const t = 0, z = -L / 2;
  for (let k = 0; k <= NU; k++) {
    const phi = -Math.PI / 2 + (k / NU) * Math.PI;
    pts.push(new THREE.Vector2(halfWidth(t) * Math.sin(phi), rimY(t) - depthAt(t) * Math.pow(Math.cos(phi), 0.7)));
  }
  const shape = new THREE.Shape(pts);
  const g = new THREE.ShapeGeometry(shape);
  g.translate(0, 0, z);
  return g;
}

function rimCurve(sx) {
  const pts = [];
  for (let j = 0; j <= 20; j++) {
    const t = j / 20;
    pts.push(new THREE.Vector3(sx * halfWidth(t), rimY(t) + 0.01, -L / 2 + t * L));
  }
  return new THREE.CatmullRomCurve3(pts);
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

export class Boat {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    const hullOut = new THREE.Mesh(hullGeometry(true), toon(0xffffff, { vertexColors: true, side: THREE.FrontSide }));
    const hullIn = new THREE.Mesh(hullGeometry(false), toon('#c99a64', { side: THREE.BackSide }));
    hullOut.castShadow = true;
    hullOut.receiveShadow = hullIn.receiveShadow = true;
    const transom = new THREE.Mesh(transomGeometry(), toon('#3f9aa0', { side: THREE.DoubleSide }));
    this.group.add(hullOut, hullIn, transom);

    // Invisible lid at the gunwale that writes depth only. It draws after the
    // opaque pass but before the water, so the pond never shows inside the hull.
    const lidPts = [];
    for (let j = 0; j <= 24; j++) lidPts.push(new THREE.Vector2(halfWidth(j / 24) - 0.02, -L / 2 + (j / 24) * L));
    for (let j = 24; j >= 0; j--) lidPts.push(new THREE.Vector2(-halfWidth(j / 24) + 0.02, -L / 2 + (j / 24) * L));
    const lidGeo = new THREE.ShapeGeometry(new THREE.Shape(lidPts));
    lidGeo.rotateX(Math.PI / 2);
    const lid = new THREE.Mesh(lidGeo, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true, side: THREE.DoubleSide }));
    lid.position.y = 0.05;
    lid.renderOrder = 0;
    this.group.add(lid);

    const parts = [];
    const box = new THREE.BoxGeometry(1, 1, 1);
    // floorboards
    for (let i = -3; i <= 3; i++) {
      parts.push(part(box, i % 2 ? '#b98455' : '#a8744a', { x: i * 0.11, y: -D + 0.1, z: 0, sx: 0.1, sy: 0.03, sz: L * 0.62 }));
    }
    // seats (thwarts)
    for (const [t, c] of [[0.18, '#a8744a'], [0.47, '#b98455'], [0.74, '#a8744a']]) {
      const z = -L / 2 + t * L;
      parts.push(part(box, c, { y: rimY(t) - 0.14, z, sx: halfWidth(t) * 2 - 0.06, sy: 0.05, sz: 0.3 }));
    }
    // oarlocks
    for (const sx of [-1, 1]) parts.push(part(box, '#5a5d63', { x: sx * (halfWidth(0.47) + 0.02), y: rimY(0.47) + 0.06, z: -L / 2 + 0.47 * L, sx: 0.05, sy: 0.12, sz: 0.05 }));
    const fittings = new THREE.Mesh(merge(parts), toon(0xffffff, { vertexColors: true }));
    fittings.receiveShadow = true;
    fittings.castShadow = true;
    this.group.add(fittings);
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TubeGeometry(rimCurve(sx), 30, 0.035, 5, false), toon('#8d5c36'));
      rim.castShadow = true;
      this.group.add(rim);
    }
    // name on the transom
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), toon('#ff8a3d'));
    ring.position.set(0.35, rimY(0.74) - 0.05, -L / 2 + 0.74 * L);
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);

    this.oars = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * (halfWidth(0.47) + 0.02), rimY(0.47) + 0.1, -L / 2 + 0.47 * L);
      const oar = createOar();
      oar.scale.x = sx;
      pivot.add(oar);
      this.group.add(pivot);
      this.oars.push({ pivot, oar, sx });
    }

    this.seatLocal = new THREE.Vector3(0, rimY(0.47) - 0.12, -L / 2 + 0.47 * L - 0.05);
    this.pos = new THREE.Vector3(BOAT_MOOR.x, 0, BOAT_MOOR.z);
    this.heading = BOAT_MOOR.heading;
    this.speed = 0;
    this.angVel = 0;
    this.rowPhase = 0;
    this.rowing = 0;
    this.wakeT = 0;
    this.owned = false;
    this.group.visible = false;
    this.speedAbs = 0;
    this.pitch = 0;
    this.roll = 0;
    game.scene.add(this.group);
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
    const pts = [];
    for (const [a, b] of [[1.75, 0], [-1.75, 0], [0.9, 0.5], [0.9, -0.5], [-0.9, 0.7], [-0.9, -0.7], [0, 0.75], [0, -0.75]]) {
      pts.push({ x: this.pos.x + f.x * a + r.x * b, z: this.pos.z + f.z * a + r.z * b });
    }
    return pts;
  }

  collides() {
    return this.hullPoints().some((p) => {
      if (waterDepthAt(p.x, p.z) < 0.4) return true;
      return DOCK_SOLIDS.some((s) => p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ);
    });
  }

  // drive: { throttle -1..1, turn -1..1 } or null when nobody is aboard
  update(dt, t, drive) {
    if (!this.owned) return;
    const throttle = drive ? drive.throttle : 0;
    const turn = drive ? drive.turn : 0;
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

    const oldX = this.pos.x, oldZ = this.pos.z, oldH = this.heading;
    this.heading += this.angVel * dt;
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.z += Math.cos(this.heading) * this.speed * dt;
    if (this.collides()) {
      this.pos.x = oldX;
      this.pos.z = oldZ;
      this.heading = oldH;
      if (Math.abs(this.speed) > 0.6) {
        this.game.audio.footstep('wood');
        this.game.cam.addShake(0.2);
      }
      this.speed *= -0.25;
      this.angVel *= -0.3;
    }
    this.speedAbs = Math.abs(this.speed);

    // bob on the swell
    const h = waveHeight(this.pos.x, this.pos.z, t);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const hb = waveHeight(this.pos.x + fx, this.pos.z + fz, t);
    const hs = waveHeight(this.pos.x - fz * 0.6, this.pos.z + fx * 0.6, t);
    this.pitch = damp(this.pitch, (h - hb) * 0.9 - this.speed * 0.015, 4, dt);
    this.roll = damp(this.roll, (hs - h) * 1.2 + this.angVel * 0.06 + Math.sin(t * 1.1) * 0.012, 4, dt);
    this.pos.y = h + 0.18 + Math.sin(t * 1.4) * 0.012;
    this.group.position.copy(this.pos);
    this.group.rotation.set(this.pitch, this.heading, this.roll, 'YXZ');

    // oars: sweep back and forth, blades dip on the pull
    this.oars.forEach(({ pivot, sx }) => {
      const ph = this.rowPhase;
      const sweep = this.rowing * Math.cos(ph) * 0.55;
      // deeper in the water during the power half of the stroke
      const dip = 0.2 + this.rowing * Math.sin(ph) * 0.2 + (1 - this.rowing) * 0.1;
      pivot.rotation.set(0, sx * sweep, -sx * dip);
    });

    // wake ripples behind the stern
    this.wakeT -= dt;
    if (this.speedAbs > 0.35 && this.wakeT <= 0) {
      this.wakeT = 0.45 - Math.min(0.2, this.speedAbs * 0.05);
      this.game.world.water.addRipple(this.pos.x - fx * 1.9, this.pos.z - fz * 1.9, 0.5 + this.speedAbs * 0.2);
    }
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
