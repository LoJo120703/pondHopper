import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { toon } from '../world/materials.js';
import { uiScale } from '../ui/scale.js';
import { waveHeight } from '../world/water.js';
import { AREA } from '../world/area.js';
import { fishValue, RARITIES } from '../data/fish.js';
import { createFishMesh, animateFish, createFishShadow } from './fishModel.js';
import { RhythmGame } from './rhythm.js';
import { damp, clamp } from '../util/noise.js';

const LINE_POINTS = 40;
const FLY_POWER = [0.32, 0.58, 0.8, 1.0]; // cast distance by good false casts
const MIN_CAST = 3;
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _ray = new THREE.Raycaster();
const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _ndc = new THREE.Vector2();

function createBobber() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#e8433a'));
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#ffffff'));
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 5), toon('#e8433a'));
  stem.position.y = 0.14;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 4, 16), toon('#2b2b2b'));
  band.rotation.x = Math.PI / 2;
  [top, bottom, stem, band].forEach((m) => {
    m.castShadow = true;
    g.add(m);
  });
  return g;
}

// Topwater popper. Nose (cupped face, line tie) points along +z.
function createPlug(color) {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.13, 4, 12), toon(color));
  body.rotation.x = Math.PI / 2;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.041, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#fff6e0'));
  belly.scale.set(1, 0.9, 2.4);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.03, 14), toon('#2b2b2b'));
  face.position.z = 0.106;
  const eyeMat = toon('#1d1a18');
  const ringMat = toon('#ffd54a');
  [-1, 1].forEach((s) => {
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), ringMat);
    ring.position.set(s * 0.034, 0.014, 0.06);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), eyeMat);
    eye.position.set(s * 0.04, 0.015, 0.064);
    g.add(ring, eye);
  });
  const hookMat = toon('#3a4044');
  [0.03, -0.07].forEach((z) => {
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 4, 10, Math.PI * 1.4), hookMat);
    hook.position.set(0, -0.058, z);
    hook.rotation.y = Math.PI / 2;
    g.add(hook);
  });
  // feathered tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 8), toon('#e8433a'));
  tail.rotation.x = Math.PI / 2;
  tail.position.z = -0.13;
  [body, belly, face, tail].forEach((m) => {
    m.castShadow = true;
    g.add(m);
  });
  g.visible = false;
  return g;
}

function createReticle() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 40), mat);
  const outline = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.84, 40), new THREE.MeshBasicMaterial({ color: '#4a3626', transparent: true, opacity: 0.45, depthWrite: false }));
  ring.add(outline);
  outline.renderOrder = 4;
  ring.rotation.x = -Math.PI / 2;
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), mat);
  dot.rotation.x = -Math.PI / 2;
  g.add(ring, dot);
  g.renderOrder = 5;
  ring.renderOrder = dot.renderOrder = 5;
  g.userData.mat = mat;
  g.userData.ring = ring;
  return g;
}

export class Fishing {
  constructor(game) {
    this.game = game;
    const { scene, audio } = game;
    this.state = 'idle';
    this.stateT = 0;

    this.bobber = createBobber();
    scene.add(this.bobber);
    this.bobPos = new THREE.Vector3();
    this.bobVel = new THREE.Vector3();
    this.bobDip = 0;

    this.plug = createPlug('#c6e04a');
    scene.add(this.plug);
    this.topwater = false;
    this.plugVel = 0; // m/s toward the angler after a pop
    this.plugPitch = 0;
    this.plugPitchV = 0;
    this.lastPop = -1;
    this.clock = 0;

    // screen-space thick line so the fishing line reads at any resolution
    this.lineGeo = new LineGeometry();
    this.lineGeo.setPositions(new Float32Array(LINE_POINTS * 3));
    this.lineMat = new LineMaterial({ color: '#f4efe2', linewidth: 2, transparent: true, opacity: 0.95, worldUnits: false });
    this.line = new Line2(this.lineGeo, this.lineMat);
    this.line.frustumCulled = false;
    scene.add(this.line);

    this.reticle = createReticle();
    this.reticle.visible = false;
    scene.add(this.reticle);
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false }), 18);
    this.dots.frustumCulled = false;
    this.dots.count = 0;
    this.dots.renderOrder = 5;
    scene.add(this.dots);

    this.shadow = createFishShadow(1);
    scene.add(this.shadow);
    this.shadowPos = new THREE.Vector3();
    this.shadowHeading = 0;
    this.shadowOpacity = 0;

    this.rhythm = new RhythmGame(document.getElementById('rhythm'), audio);
    this.rhythm.onEnd = (r) => this.onReelEnd(r);
    this.rhythm.onHit = (n) => this.onNoteHit(n);
    this.rhythm.onMiss = () => this.onNoteMiss();
    this.rhythm.onSurge = () => this.onSurge();

    this.aim = { dir: new THREE.Vector3(0, 0, -1), valid: false };
    this.castFrom = new THREE.Vector3();
    this.castTo = new THREE.Vector3();
    this.homePos = new THREE.Vector3();
    this.fishPos = new THREE.Vector3();
    this.power = 0;
    this.powerDir = 1;
    this.hooked = null;
    this.caughtMesh = null;
    this.reelSpin = 0;
    this.creakT = 0;
    this.thrashT = 0;
  }

  get busy() {
    return this.state !== 'idle';
  }

  setState(s) {
    this.state = s;
    this.stateT = 0;
  }

  // ---------- input from the wheel ----------
  onWheelTick(dir) {
    if (this.state === 'reeling') {
      this.rhythm.input(dir);
      this.reelSpin += dir * 1.4;
      return true;
    }
    if (this.topwater && this.state === 'waiting') {
      if (dir > 0) this.popPlug();
      return true; // the wheel works the plug, so it doesn't zoom
    }
    if (this.state === 'bite' && dir > 0) {
      this.hook();
      return true;
    }
    if (this.state === 'nibble' && dir > 0) {
      this.spook();
      return true;
    }
    return false;
  }

  // ---------- helpers ----------
  tipWorld(out) {
    return this.game.player.rod.tip.getWorldPosition(out);
  }

  castOrigin() {
    return this.game.player.pos;
  }

  updateAim() {
    const { camera, input, player } = this.game;
    _ndc.set((input.mouse.x / innerWidth) * 2 - 1, -(input.mouse.y / innerHeight) * 2 + 1);
    _ray.setFromCamera(_ndc, camera);
    const hit = _ray.ray.intersectPlane(_plane, _v);
    const o = this.castOrigin();
    if (hit) _v.sub(o);
    else camera.getWorldDirection(_v);
    _v.y = 0;
    if (_v.lengthSq() < 0.01) _v.set(Math.sin(player.heading), 0, Math.cos(player.heading));
    this.aim.dir.copy(_v.normalize());
  }

  landingFor(power) {
    const range = this.game.gear().rod.castRange;
    const d = MIN_CAST + (range - MIN_CAST) * power;
    return _v2.copy(this.castOrigin()).addScaledVector(this.aim.dir, d).setY(0);
  }

  landingValid(p) {
    if (AREA.waterDepthAt(p.x, p.z) < 0.35) return false;
    return !AREA.dockSolids.some((r) => p.x > r.minX - 0.3 && p.x < r.maxX + 0.3 && p.z > r.minZ - 0.3 && p.z < r.maxZ + 0.3);
  }

  // faint dotted guide on the water: cast direction out to the rod's max range
  showAimGuide(t) {
    const range = this.game.gear().rod.castRange;
    const o = this.castOrigin();
    const n = 12;
    const m = new THREE.Matrix4();
    let shown = 0;
    for (let i = 0; i < n; i++) {
      const d = MIN_CAST + ((range - MIN_CAST) * i) / (n - 1);
      const x = o.x + this.aim.dir.x * d, z = o.z + this.aim.dir.z * d;
      if (AREA.waterDepthAt(x, z) < 0.2) continue;
      const s = i === n - 1 ? 2.2 : 1 + 0.25 * Math.sin(t * 4 - i * 0.6);
      m.makeScale(s, 0.3, s).setPosition(x, waveHeight(x, z, t) + 0.03, z);
      this.dots.setMatrixAt(shown++, m);
    }
    this.dots.count = shown;
    this.dots.material.opacity = 0.4;
    this.dots.instanceMatrix.needsUpdate = true;
  }

  showArc(from, to, visible) {
    if (!visible) {
      this.dots.count = 0;
      return;
    }
    const n = 16;
    const dist = from.distanceTo(to);
    const h = 1.6 + dist * 0.16;
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / (n + 1);
      _v.lerpVectors(from, to, k);
      _v.y = from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * h;
      m.makeTranslation(_v.x, _v.y, _v.z);
      this.dots.setMatrixAt(i, m);
    }
    this.dots.count = n;
    this.dots.material.opacity = 0.75;
    this.dots.instanceMatrix.needsUpdate = true;
  }

  // ---------- state machine ----------
  update(dt, t) {
    const g = this.game;
    const { input, player, ui, audio } = g;
    this.stateT += dt;
    this.clock = t;
    // the lure is locked in once it leaves the rod
    if (this.state === 'idle' || this.state === 'charging') {
      const gear = g.gear();
      this.topwater = !!gear.lure.topwater;
      this.flyRig = !!gear.rod.fly;
    }
    const tip = this.tipWorld(new THREE.Vector3());
    const canFish = g.canFish();

    // pull the line back in: right click any time it's out, left click while just waiting
    if ((this.state === 'waiting' || this.state === 'nibble') && (input.mouse.rightPressed || (input.mouse.leftPressed && this.state === 'waiting' && !g.uiBlocking()))) {
      this.retrieve();
    }

    switch (this.state) {
      case 'idle': {
        this.dangle(dt, tip);
        this.reticle.visible = false;
        this.showArc(null, null, false);
        if (!canFish || input.mouse.right) break;
        this.updateAim();
        player.aimHeading = Math.atan2(this.aim.dir.x, this.aim.dir.z);
        this.showAimGuide(t);
        if (input.mouse.leftPressed && !g.uiBlocking()) {
          const gear = g.gear();
          if (!!gear.rod.fly !== !!gear.lure.fly) {
            ui.toast(gear.rod.fly ? 'A fly rod needs a fly. Tie one on in your tackle box (I)' : 'Flies need a fly rod. Swap rods in your tackle box (I)', 'warn', 2600);
            audio.ui('deny');
            break;
          }
          this.setState('charging');
          this.power = 0;
          this.powerDir = 1;
          this.flyCast = !!gear.rod.fly;
          if (this.flyCast) this.startFlyCast();
          audio.resume();
        }
        break;
      }
      case 'charging': {
        this.dangle(dt, tip);
        this.updateAim();
        player.aimHeading = Math.atan2(this.aim.dir.x, this.aim.dir.z);
        if (this.flyCast) {
          if (this.updateFlyCast(dt, tip, t)) break;
        } else {
          this.power += this.powerDir * dt * 1.05;
          if (this.power >= 1) {
            this.power = 1;
            this.powerDir = -1;
          } else if (this.power <= 0) {
            this.power = 0;
            this.powerDir = 1;
          }
        }
        const land = this.landingFor(this.power);
        const valid = this.landingValid(land);
        this.reticle.visible = true;
        this.reticle.position.set(land.x, waveHeight(land.x, land.z, t) + 0.03, land.z);
        this.reticle.userData.mat.color.set(valid ? '#ffffff' : '#ff6b5a');
        this.reticle.userData.ring.scale.setScalar(1 + Math.sin(t * 8) * 0.06);
        this.showArc(tip, land, true);
        if (!this.flyCast) ui.showPower(this.power);
        g.cam.fovTarget = 52 - this.power * 4;
        if (input.mouse.rightPressed || !canFish) {
          ui.hidePower();
          g.cam.fovTarget = 52;
          this.flyCast = false;
          this.setState('idle');
        } else if (!this.flyCast && (input.mouse.leftReleased || !input.mouse.left)) {
          this.cast(tip, land.clone(), valid);
        }
        break;
      }
      case 'flying': {
        const k = clamp(this.stateT / this.castDur, 0, 1);
        this.bobPos.lerpVectors(this.castFrom, this.castTo, k);
        this.bobPos.y = this.castFrom.y + (this.castTo.y - this.castFrom.y) * k + Math.sin(k * Math.PI) * this.castH;
        if (k >= 1) this.land(t);
        break;
      }
      case 'waiting':
      case 'nibble':
      case 'bite':
        this.updateWaiting(dt, t);
        break;
      case 'hooked':
        this.floatBobber(dt, t, -0.08);
        if (this.stateT > 0.5) this.startReel();
        break;
      case 'reeling':
        this.updateReeling(dt, t);
        break;
      case 'landing':
        this.updateLanding(dt, t);
        break;
      case 'show':
        if (this.caughtMesh) {
          const m = this.caughtMesh;
          player.showAnchor(m.position);
          m.rotation.set(0, player.heading + Math.PI / 2, Math.sin(t * 2.5) * 0.08);
          animateFish(m, t, 0.6, 0.5 + Math.sin(t * 3) * 0.3);
        }
        if (this.stateT > 0.6 && (input.mouse.leftPressed || input.hit('KeyF') || input.hit('Space') || input.hit('Enter'))) this.finishShow();
        break;
      case 'retrieving': {
        const k = clamp(this.stateT / 0.45, 0, 1);
        this.bobPos.lerpVectors(this.castTo, tip, k * k);
        this.bobPos.y += Math.sin(k * Math.PI) * 0.6;
        if (k >= 1) {
          this.bobVel.set(0, 0, 0);
          this.setState('idle');
        }
        break;
      }
      case 'snapped':
        this.dangle(dt, tip);
        if (this.stateT > 1.0) this.setState('idle');
        break;
      default:
    }

    // keep the pendulum's history in sync while something else drives the bobber
    if (this.bobPrev && !['idle', 'charging', 'snapped'].includes(this.state)) this.bobPrev.copy(this.bobPos);
    this.updateShadow(dt, t);
    this.bobber.position.copy(this.bobPos);
    const lureVisible = this.state !== 'snapped' && this.state !== 'show' && this.state !== 'landing';
    this.bobber.visible = lureVisible && !this.topwater;
    // fly rods use a small orange strike indicator instead of the big bobber
    if (this.flyRig !== this._bobberFly) {
      this._bobberFly = this.flyRig;
      this.bobber.scale.setScalar(this.flyRig ? 0.5 : 1);
      this.bobber.children[0].material.color.set(this.flyRig ? '#ff9f1c' : '#e8433a');
    }
    this.plug.visible = lureVisible && this.topwater;
    if (this.plug.visible) this.updatePlugPose(dt, tip);
    this.updateLine(tip, t);
    this.updateRodPose(dt, t);
    this.rhythm.update(dt);
  }

  // Verlet pendulum hanging from the rod tip (stable even when the tip jumps).
  dangle(dt, tip) {
    const L = 0.55;
    if (!this.bobPrev) this.bobPrev = this.bobPos.clone();
    const len0 = this.bobPos.distanceTo(tip);
    if (!isFinite(len0) || len0 > 3) {
      this.bobPos.copy(tip).y -= L;
      this.bobPrev.copy(this.bobPos);
    }
    _v.subVectors(this.bobPos, this.bobPrev).multiplyScalar(Math.exp(-2.5 * dt));
    if (this.bobVel.lengthSq() > 0) {
      // one-off kicks (e.g. after a snap) come in through bobVel
      _v.addScaledVector(this.bobVel, dt);
      this.bobVel.set(0, 0, 0);
    }
    this.bobPrev.copy(this.bobPos);
    this.bobPos.add(_v);
    this.bobPos.y -= 9.8 * dt * dt;
    _v.subVectors(this.bobPos, tip);
    const len = _v.length();
    if (len > L) this.bobPos.copy(tip).addScaledVector(_v, L / len);
  }

  // ---------- fly casting ----------
  // Click on the beat to false cast: each good one feeds out more line (up to 3).
  // Stop clicking and the next forward stroke shoots it. A click off the beat
  // throws a tailing loop that lands short.
  startFlyCast() {
    const reel = this.game.gear().reel;
    this.fly = { ph: 0, good: 0, used: 0, period: 0.9, win: 0.13 + (reel.window - 1) * 0.12 };
    this.power = FLY_POWER[0];
    this.game.audio.whoosh();
  }

  updateFlyCast(dt, tip, t) {
    const { input, ui, audio, player } = this.game;
    const f = this.fly;
    const prevBeat = Math.floor(f.ph);
    f.ph += dt / f.period;
    const beat = Math.round(f.ph); // nearest forward stop
    const off = Math.abs(f.ph - beat) * f.period; // seconds from it
    if (Math.floor(f.ph) > prevBeat) audio.ui('tap');
    const shoot = (power, msg, kind) => {
      this.power = power;
      ui.hidePower();
      if (msg) ui.toast(msg, kind, 1500);
      const land = this.landingFor(this.power);
      this.flyCast = false;
      this.cast(tip, land.clone(), this.landingValid(land));
    };
    if (input.mouse.leftPressed && !this.game.uiBlocking()) {
      if (beat >= 1 && off <= f.win && f.used < beat) {
        f.used = beat;
        f.good++;
        this.power = FLY_POWER[f.good];
        player.castFlick = 0.6;
        audio.whoosh();
        if (f.good >= 3) {
          shoot(1, null);
          return true;
        }
      } else if (f.ph > 0.25) {
        shoot(FLY_POWER[f.good] * 0.6, 'Tailing loop! Click on the beat.', 'warn');
        return true;
      }
    }
    // a whole beat went by without a click: shoot what you've got
    if (f.ph > f.used + 1 + f.win / f.period && f.ph > 1 + f.win / f.period) {
      shoot(FLY_POWER[f.good], f.good === 0 ? 'Short cast. Click on the beat to feed out line.' : null, 'warn');
      return true;
    }
    const frac = f.ph - Math.floor(f.ph);
    ui.showPower(frac);
    ui.setPowerLabel(`FALSE CAST ${'●'.repeat(f.good)}${'○'.repeat(3 - f.good)}`);
    this.flySwing = 0.5 + 0.5 * Math.cos(f.ph * Math.PI * 2);
    return false;
  }

  // rivers carry the float downstream while you wait
  driftWithCurrent(dt) {
    if (!AREA.currentAt) return false;
    const c = AREA.currentAt(this.bobPos.x, this.bobPos.z);
    if (Math.abs(c.x) + Math.abs(c.z) < 0.01) return false;
    const nx = this.bobPos.x + c.x * 0.85 * dt, nz = this.bobPos.z + c.z * 0.85 * dt;
    const o = this.castOrigin();
    if (!this.landingValid(_v2.set(nx, 0, nz))) {
      this.game.ui.toast('Your line drifted into the shallows. Cast again!', 'warn', 1800);
      return true;
    }
    if (Math.hypot(nx - o.x, nz - o.z) > this.game.gear().rod.castRange + 10) {
      this.game.ui.toast('Drifted out of range. Cast upstream and let it come to you!', 'warn', 2200);
      return true;
    }
    this.bobPos.x = nx;
    this.bobPos.z = nz;
    if (Math.random() < dt * 2) this.game.world.water.addRipple(nx, nz, 0.25);
    return false;
  }

  cast(tip, land, valid) {
    const { audio, ui, player } = this.game;
    ui.hidePower();
    this.perfectCast = this.power > 0.93;
    if (this.perfectCast) ui.toast('Perfect cast!', 'gold', 1200);
    this.castFrom.copy(tip);
    this.castTo.copy(land);
    this.castValid = valid;
    const dist = tip.distanceTo(land);
    this.castDur = 0.55 + dist * 0.022;
    this.castH = 1.6 + dist * 0.16;
    this.reticle.visible = false;
    this.showArc(null, null, false);
    player.castFlick = 1;
    this.game.cam.fovTarget = 52;
    this.game.cam.kickFov(5 + this.power * 3);
    player.castHeading = Math.atan2(this.aim.dir.x, this.aim.dir.z);
    audio.whoosh();
    audio.zing(this.castDur);
    AREA.onCast?.(this.game);
    this.setState('flying');
  }

  land(t) {
    const { audio, world, ui } = this.game;
    const p = this.castTo;
    if (!this.castValid) {
      audio.plop(0.5);
      ui.toast("Can't fish there! Aim for open water.", 'warn', 1800);
      this.retrieve();
      return;
    }
    world.particles.splash(p.x, p.z, 0.45);
    world.water.addRipple(p.x, p.z, 1);
    audio.plop(1);
    this.bobPos.set(p.x, waveHeight(p.x, p.z, t), p.z);
    // the bait this cast fishes; a single-use bait is spent as it hits the water
    this.castLure = this.game.gear().lure;
    this.game.useBait(this.castLure);
    this.newFish();
    // sight fishing: a cast landed just ahead of a cruising fish gets eaten fast
    const sight = AREA.onCastLand?.(p, this.game.gear().lure);
    if (sight) {
      this.hooked = sight.hooked;
      this.waitTimer = 0.7 + Math.random() * 0.6;
      this.nibbles = 0;
      this.approach = sight.approach;
      this.shadowScale = 0.45 + sight.hooked.species.size * 0.9;
      ui.toast(`Perfect lead! The ${sight.hooked.species.name.toLowerCase()} is on it...`, 'good', 1400);
    }
    this.setState('waiting');
    if (this.topwater) {
      this.plugVel = 0;
      this.lastPop = -1;
      ui.toast('Scroll ↓ to pop the plug!', 'good', 1500);
    }
  }

  // ---------- topwater plug ----------
  // Each scroll-down chugs the plug toward you. A steady cadence draws fish in
  // fastest; spamming or letting it sit works far less.
  popPlug() {
    const { world, audio } = this.game;
    const gap = this.lastPop < 0 ? 1 : this.clock - this.lastPop;
    this.lastPop = this.clock;
    const cadence = gap < 0.18 ? 0.3 : gap > 1.6 ? 0.7 : 1;
    if (!this.fleeing) this.waitTimer -= 0.6 * cadence;
    this.plugVel = 1.7;
    this.plugPitchV += 9;
    this.game.player.reelJerk = 1;
    this.reelSpin += 1.4;
    audio.chug(0.6 + cadence * 0.4);
    world.particles.splash(this.bobPos.x, this.bobPos.z, 0.3);
    world.water.addRipple(this.bobPos.x, this.bobPos.z, 0.55);
  }

  // slide toward the angler after a pop; reel back in once it's close
  updatePlugDrift(dt) {
    if (this.plugVel <= 0.01) return false;
    const home = this.castOrigin();
    _v.set(home.x - this.bobPos.x, 0, home.z - this.bobPos.z);
    const d = _v.length();
    const step = Math.min(d, this.plugVel * dt);
    this.plugVel *= Math.exp(-6 * dt);
    const nx = this.bobPos.x + (_v.x / d) * step, nz = this.bobPos.z + (_v.z / d) * step;
    if (d < 2.6 || !this.landingValid(_v2.set(nx, 0, nz))) return true;
    this.bobPos.x = nx;
    this.bobPos.z = nz;
    return false;
  }

  updatePlugPose(dt, tip) {
    const p = this.plug;
    p.position.copy(this.bobPos);
    const inWater = !['idle', 'charging', 'flying', 'retrieving'].includes(this.state);
    let rest = -0.35; // tail sits low in the water
    let heading;
    if (inWater) {
      const home = this.castOrigin();
      heading = Math.atan2(home.x - this.bobPos.x, home.z - this.bobPos.z);
      p.position.y -= 0.015;
    } else {
      // hanging nose-up from the line
      rest = -Math.PI / 2;
      heading = this.game.player.heading;
      p.position.y = Math.min(p.position.y + 0.1, tip.y);
    }
    // springy nose dig on each pop
    this.plugPitchV += (-120 * (this.plugPitch - rest) - 10 * this.plugPitchV) * dt;
    this.plugPitch += this.plugPitchV * dt;
    p.rotation.set(this.plugPitch, heading, 0);
  }

  newFish(spooked = false) {
    const gear = this.game.gear();
    const lure = this.castLure || gear.lure;
    const p = this.castTo;
    this.hooked = AREA.pickFish({ x: p.x, z: p.z, lure, night: this.game.isNight(), dayT: this.game.dayT, wading: this.game.player.mode === 'foot' });
    const rarityWait = { common: 0, uncommon: 0.8, rare: 1.6, epic: 2.4, legendary: 3.2 }[this.hooked.species.rarity];
    // salt areas slow down freshwater baits
    const areaMult = AREA.lureWaitMult?.(lure) ?? 1;
    this.waitTimer = (2.6 + Math.random() * 4.5 + rarityWait) * lure.waitMult * areaMult * (this.perfectCast ? 0.6 : 1) + (spooked ? 1.5 : 0);
    if (spooked) AREA.onRetrieve?.();
    this.perfectCast = false;
    // trout on a fly just rise and sip it, with barely a nibble first
    this.nibbles = this.flyRig ? Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * (this.hooked.species.rarity === 'common' ? 2 : 3));
    this.approach = Math.random() * Math.PI * 2;
    this.shadowScale = 0.45 + this.hooked.species.size * 0.9;
    this.fleeing = false;
  }

  updateWaiting(dt, t) {
    const { ui, audio, world, input } = this.game;
    this.bobDip = damp(this.bobDip, this.state === 'bite' ? 0.3 : 0, this.state === 'bite' ? 18 : 6, dt);
    if (this.state !== 'bite' && this.driftWithCurrent(dt)) {
      this.retrieve();
      return;
    }
    this.floatBobber(dt, t, -this.bobDip);
    if (this.state === 'waiting' && this.topwater) {
      // a plug sitting still only rarely gets looked at
      if (!this.fleeing) this.waitTimer -= dt * 0.2;
      if (this.updatePlugDrift(dt)) {
        ui.toast('Worked it back to the shallows. Cast again!', 'warn', 1600);
        this.retrieve();
      } else if (this.waitTimer <= 0) this.blowUp();
    } else if (this.state === 'waiting') {
      this.waitTimer -= dt;
      if (this.waitTimer <= 0) {
        this.setState('nibble');
        this.nibbleT = 0.35;
      }
    } else if (this.state === 'nibble') {
      this.nibbleT -= dt;
      if (this.nibbleT <= 0) {
        if (this.nibbles > 0) {
          this.nibbles--;
          this.bobDip = 0.12;
          audio.plop(0.6);
          world.water.addRipple(this.bobPos.x, this.bobPos.z, 0.5);
          this.nibbleT = 0.6 + Math.random() * 0.8;
        } else {
          this.setState('bite');
          this.biteWindow = 1.0;
          audio.bite();
          if (this.flyRig) {
            // a rise: rings spreading out, a little sip of spray
            audio.plop(0.9);
            world.particles.splash(this.bobPos.x, this.bobPos.z, 0.35);
            world.water.addRipple(this.bobPos.x, this.bobPos.z, 1.7);
          } else {
            world.particles.splash(this.bobPos.x, this.bobPos.z, 0.6);
            world.water.addRipple(this.bobPos.x, this.bobPos.z, 1.3);
          }
          ui.showBite(true);
        }
      }
      if (input.mouse.leftPressed && !this.game.uiBlocking()) this.spook();
    } else if (this.state === 'bite') {
      this.biteWindow -= dt;
      ui.positionBite(this.bobPos, this.game.camera);
      if (input.mouse.leftPressed || input.hit('Space')) this.hook();
      else if (this.biteWindow <= 0) {
        ui.showBite(false);
        ui.toast('It got away... watch for the big dip!', 'warn', 1800);
        this.fleeing = true;
        this.newFish(true);
        this.setState('waiting');
      }
    }
  }

  // topwater strike: no nibbles, the fish explodes on the plug
  blowUp() {
    const { ui, audio, world, cam } = this.game;
    this.plugVel = 0;
    this.setState('bite');
    this.biteWindow = 1.0;
    audio.splash(1.1);
    audio.bite();
    world.particles.splash(this.bobPos.x, this.bobPos.z, 1.3);
    world.water.addRipple(this.bobPos.x, this.bobPos.z, 1.7);
    cam.addShake(0.25);
    ui.showBite(true);
  }

  spook() {
    const { ui } = this.game;
    ui.toast('Too early! Wait for the big dip.', 'warn', 1600);
    this.fleeing = true;
    this.newFish(true);
    this.setState('waiting');
  }

  floatBobber(dt, t, extra = 0) {
    const p = this.bobPos;
    p.y = waveHeight(p.x, p.z, t) + 0.01 + extra + Math.sin(t * 2.2) * 0.01;
  }

  retrieve() {
    const { ui, audio } = this.game;
    ui.showBite(false);
    AREA.onRetrieve?.();
    this.castTo.copy(this.bobPos);
    this.shadowOpacity = Math.min(this.shadowOpacity, 0.2);
    this.fleeing = true;
    audio.zing(0.4);
    this.setState('retrieving');
  }

  hook() {
    const { ui, audio, cam, world } = this.game;
    ui.showBite(false);
    AREA.onHooked?.();
    ui.toast('Hooked!', 'good', 900);
    audio.splash(0.8);
    cam.addShake(0.5);
    cam.kickFov(3);
    world.particles.splash(this.bobPos.x, this.bobPos.z, 0.9);
    this.game.player.castFlick = -1;
    this.fishPos.copy(this.bobPos).setY(0);
    this.setState('hooked');
  }

  startReel() {
    const g = this.game;
    const gear = g.gear();
    this.homePos.copy(g.player.pos).addScaledVector(this.aim.dir, 1.6).setY(0);
    if (AREA.waterDepthAt(this.homePos.x, this.homePos.z) < 0.3) this.homePos.copy(this.homePos).addScaledVector(this.aim.dir, 1.5);
    this.reelFrom = this.fishPos.clone();
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.rhythm.start({
      species: this.hooked.species,
      rarity: this.hooked.species.rarity,
      window: gear.reel.window,
      strength: gear.line.strength,
      offsetMs: g.save.data.settings.offsetMs || 0,
    });
    g.cam.mode = g.player.mode === 'boat' ? 'boat' : 'reel';
    this.setState('reeling');
  }

  onNoteHit(n) {
    const { world } = this.game;
    this.game.player.reelJerk = n.dir > 0 ? 1 : -1;
    if (n.dir < 0) world.water.addRipple(this.fishPos.x, this.fishPos.z, 0.6);
  }

  onSurge() {
    const { world, cam } = this.game;
    cam.addShake(0.45);
    world.particles.splash(this.fishPos.x, this.fishPos.z, 1.4);
    world.water.addRipple(this.fishPos.x, this.fishPos.z, 1.6);
  }

  onNoteMiss() {
    const { world, cam } = this.game;
    cam.addShake(0.25);
    world.particles.splash(this.fishPos.x, this.fishPos.z, 0.7);
    world.water.addRipple(this.fishPos.x, this.fishPos.z, 1);
  }

  updateReeling(dt, t) {
    const { world, audio } = this.game;
    const r = this.rhythm;
    const k = r.ratio;
    const running = r.phaseAt(audio.now()) === 'run';
    // fish slides toward home as progress grows; surges away on runs
    _v.lerpVectors(this.reelFrom, this.homePos, k * 0.92);
    const away = _v2.subVectors(this.reelFrom, this.homePos).normalize();
    const perp = new THREE.Vector3(-away.z, 0, away.x);
    const sway = Math.sin(t * (running ? 2.2 : 0.9)) * (running ? 2.4 : 1.2) * (1 - k * 0.7) * this.side;
    _v.addScaledVector(perp, sway);
    if (running) _v.addScaledVector(away, 2.5 * (1 - k));
    // keep the fish in water
    if (AREA.waterDepthAt(_v.x, _v.z) < 0.3) _v.copy(this.fishPos);
    this.fishPos.x = damp(this.fishPos.x, _v.x, running ? 2.5 : 1.6, dt);
    this.fishPos.z = damp(this.fishPos.z, _v.z, running ? 2.5 : 1.6, dt);
    this.bobPos.set(this.fishPos.x, 0, this.fishPos.z);
    this.floatBobber(dt, t, -0.06 - Math.abs(Math.sin(t * 7)) * 0.03);

    this.thrashT -= dt;
    if (this.thrashT <= 0) {
      this.thrashT = running ? 0.35 : 0.9 + Math.random() * 0.8;
      world.particles.splash(this.fishPos.x, this.fishPos.z, running ? 0.6 : 0.35);
      world.water.addRipple(this.fishPos.x, this.fishPos.z, running ? 0.9 : 0.5);
    }
    // fish breaches when it starts a run
    if (running && !this.wasRunning && (this.hooked.species.rarity !== 'common' || Math.random() < 0.4)) this.startBreach();
    this.wasRunning = running;
    this.updateBreach(dt, t);

    // a fish running across an oyster bar saws at the line
    if (AREA.oysterAt && running && AREA.oysterAt(this.fishPos.x, this.fishPos.z, 1.5) && AREA.waterDepthAt(this.fishPos.x, this.fishPos.z) < 1.2) {
      const line = this.game.gear().line;
      r.tension += (dt * 0.22 * (line.abrasion ? 0.3 : 1)) / line.strength;
      if (!this.oysterWarned) {
        this.oysterWarned = true;
        this.game.ui.toast(line.abrasion ? "It's running through the oysters! Your leader's holding..." : "It's dragging the line over the oysters! Land it fast!", 'warn', 2000);
      }
    } else if (!running) this.oysterWarned = false;

    this.creakT -= dt;
    if (r.tension > 0.7 && this.creakT <= 0) {
      this.creakT = 0.25;
      audio.creak(r.tension);
    }
  }

  startBreach() {
    const { world, audio } = this.game;
    if (!this.fightMesh) {
      this.fightMesh = createFishMesh(this.hooked.species);
      this.game.scene.add(this.fightMesh);
    }
    const away = Math.atan2(this.fishPos.x - this.homePos.x, this.fishPos.z - this.homePos.z);
    this.breach = { t: 0, dur: 0.75 + this.hooked.species.size * 0.25, dir: away + (Math.random() - 0.5) * 1.6, h: 0.7 + this.hooked.species.size * 0.6 };
    world.particles.splash(this.fishPos.x, this.fishPos.z, 1);
    world.water.addRipple(this.fishPos.x, this.fishPos.z, 1.3);
    audio.splash(0.9);
  }

  updateBreach(dt, t) {
    const b = this.breach;
    if (!b || !this.fightMesh) return;
    b.t += dt;
    const k = Math.min(1, b.t / b.dur);
    const m = this.fightMesh;
    m.visible = true;
    m.position.set(this.fishPos.x + Math.sin(b.dir) * (k - 0.5) * 1.2, Math.sin(k * Math.PI) * b.h - 0.15, this.fishPos.z + Math.cos(b.dir) * (k - 0.5) * 1.2);
    m.rotation.set(-Math.cos(k * Math.PI) * 1.0, b.dir, Math.sin(t * 20) * 0.3);
    animateFish(m, t, 1, 1);
    this.shadowOpacity *= 0.9;
    if (k >= 1) {
      const { world, audio } = this.game;
      world.particles.splash(m.position.x, m.position.z, 1.1);
      world.water.addRipple(m.position.x, m.position.z, 1.4);
      audio.splash(1);
      m.visible = false;
      this.breach = null;
    }
  }

  clearFightMesh() {
    if (this.fightMesh) {
      this.game.scene.remove(this.fightMesh);
      this.fightMesh = null;
    }
    this.breach = null;
    this.wasRunning = false;
  }

  onReelEnd(result) {
    this.clearFightMesh();
    const g = this.game;
    if (result === 'caught') {
      this.setState('landing');
      const sp = this.hooked.species;
      this.caughtMesh = createFishMesh(sp);
      // a touch bigger than life so it reads on screen
      this.caughtMesh.scale.setScalar(Math.min(1.5, sp.size * (1.35 + this.hooked.sizeT * 0.3)));
      g.cam.showDist = 2.6 + this.caughtMesh.scale.x * 2.2;
      g.scene.add(this.caughtMesh);
      this.landFrom = this.fishPos.clone().setY(0);
      g.audio.splash(1.2);
      g.world.particles.splash(this.fishPos.x, this.fishPos.z, 1.3);
      g.world.water.addRipple(this.fishPos.x, this.fishPos.z, 1.5);
      g.cam.addShake(0.3);
      g.cam.kickFov(6);
    } else {
      this.setState('snapped');
      g.audio.snap();
      g.cam.addShake(0.8);
      g.ui.toast('SNAP! The line broke...', 'bad', 2200);
      g.save.data.stats.snapped++;
      g.save.write();
      g.cam.mode = g.player.mode === 'boat' ? 'boat' : 'follow';
      this.fleeing = true;
      this.bobPos.copy(this.tipWorld(new THREE.Vector3()));
      this.bobVel.set(0, 3, 0);
      setTimeout(() => this.rhythm.hide(), 600);
    }
  }

  updateLanding(dt, t) {
    const g = this.game;
    const k = clamp(this.stateT / 0.85, 0, 1);
    const hands = g.player.showAnchor(new THREE.Vector3());
    const m = this.caughtMesh;
    m.position.lerpVectors(this.landFrom, hands, k);
    m.position.y += Math.sin(k * Math.PI) * 2.2;
    m.rotation.set(-Math.PI / 2 + k * Math.PI * 2.5, g.player.heading + Math.PI / 2, 0);
    animateFish(m, t, 1, 1);
    if (k >= 1) this.beginShow();
  }

  beginShow() {
    const g = this.game;
    const { species, lbs, sizeT } = this.hooked;
    // a fight with zero misses earns a bonus
    const flawless = this.rhythm.stats.miss === 0;
    const value = Math.round(fishValue(species, sizeT) * (flawless ? 1.25 : 1));
    const res = g.recordCatch(species, lbs, value);
    this.setState('show');
    g.player.showing = true;
    g.cam.mode = 'show';
    this.rhythm.hide();
    const stars = RARITIES[species.rarity].stars;
    g.audio.fanfare(stars);
    setTimeout(() => g.audio.coin(Math.min(8, Math.ceil(value / 15))), 450);
    if (stars >= 3) g.world.particles.sparkle(g.player.pos.x, g.player.pos.y + 1.6, g.player.pos.z, 30 + stars * 10);
    g.ui.showCatch({ species, lbs, value, flawless, isNew: res.isNew, best: res.best, record: res.record, stats: this.rhythm.stats, maxCombo: this.rhythm.maxCombo });
  }

  finishShow() {
    const g = this.game;
    g.ui.hideCatch();
    g.player.showing = false;
    g.cam.mode = g.player.mode === 'boat' ? 'boat' : 'follow';
    if (this.caughtMesh) {
      g.scene.remove(this.caughtMesh);
      this.caughtMesh = null;
    }
    this.bobPos.copy(this.tipWorld(new THREE.Vector3()));
    this.bobVel.set(0, 0, 0);
    g.audio.ui('close');
    this.setState('idle');
  }

  // shadow of the fish: approaches during the wait, fights on the line
  updateShadow(dt, t) {
    const s = this.shadow;
    let targetOpacity = 0;
    const p = this.shadowPos;
    if (this.hooked && ['waiting', 'nibble', 'bite', 'hooked', 'reeling'].includes(this.state)) {
      const scale = this.shadowScale;
      s.scale.setScalar(scale);
      if (this.state === 'waiting') {
        const lead = 3.2;
        if (this.waitTimer < lead && !this.fleeing) {
          const k = 1 - this.waitTimer / lead;
          const r = 0.6 + (1 - k) * 5;
          const a = this.approach + Math.sin(t * 0.8) * 0.3;
          const tx = this.bobPos.x + Math.sin(a) * r, tz = this.bobPos.z + Math.cos(a) * r;
          if (this.shadowOpacity < 0.02) p.set(tx, 0, tz);
          p.x = damp(p.x, tx, 3, dt);
          p.z = damp(p.z, tz, 3, dt);
          targetOpacity = 0.42 * Math.min(1, k * 2);
          this.shadowHeading = Math.atan2(this.bobPos.x - p.x, this.bobPos.z - p.z);
        } else if (this.fleeing) {
          p.x += Math.sin(this.shadowHeading) * dt * 6;
          p.z += Math.cos(this.shadowHeading) * dt * 6;
          if (this.shadowOpacity < 0.03) this.fleeing = false;
        }
      } else if (this.state === 'nibble' || this.state === 'bite') {
        const r = this.state === 'bite' ? 0.15 : 0.45 + Math.sin(t * 5) * 0.15;
        const tx = this.bobPos.x + Math.sin(this.approach) * r, tz = this.bobPos.z + Math.cos(this.approach) * r;
        p.x = damp(p.x, tx, 6, dt);
        p.z = damp(p.z, tz, 6, dt);
        targetOpacity = 0.5;
        this.shadowHeading = Math.atan2(this.bobPos.x - p.x, this.bobPos.z - p.z);
      } else {
        // on the line: face away from the angler, wiggle hard
        const behindX = this.fishPos.x - this.homePos.x, behindZ = this.fishPos.z - this.homePos.z;
        const want = Math.atan2(behindX, behindZ);
        this.shadowHeading = want + Math.sin(t * 11) * 0.35;
        p.x = this.fishPos.x + Math.sin(want) * scale * 0.4;
        p.z = this.fishPos.z + Math.cos(want) * scale * 0.4;
        targetOpacity = 0.55;
      }
    } else if (this.fleeing || this.state === 'snapped' || this.state === 'retrieving') {
      p.x += Math.sin(this.shadowHeading) * dt * 7;
      p.z += Math.cos(this.shadowHeading) * dt * 7;
    }
    this.shadowOpacity = damp(this.shadowOpacity, targetOpacity, 3, dt);
    s.material.opacity = this.shadowOpacity;
    s.visible = this.shadowOpacity > 0.01;
    s.position.set(p.x, waveHeight(p.x, p.z, t) + 0.02, p.z);
    s.rotation.y = this.shadowHeading;
  }

  updateLine(tip, t) {
    const seg = this.lineGeo.attributes.instanceStart.data;
    const arr = seg.array;
    const show = this.state !== 'snapped' && this.state !== 'show' && this.state !== 'landing';
    this.line.visible = show;
    if (!show) return;
    const end = this.bobPos;
    const dist = tip.distanceTo(end);
    let sag = 0;
    if (this.state === 'flying') sag = dist * 0.1;
    else if (['waiting', 'nibble'].includes(this.state)) sag = dist * 0.09;
    else if (this.state === 'bite') sag = dist * 0.03;
    else if (this.state === 'reeling') sag = dist * 0.035 * (1 - Math.min(1, this.rhythm.tension * 1.3));
    // segments are stored as [start xyz, end xyz] pairs
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i < LINE_POINTS; i++) {
      const k = i / (LINE_POINTS - 1);
      const x = tip.x + (end.x - tip.x) * k;
      let y = tip.y + (end.y - tip.y) * k - Math.sin(k * Math.PI) * sag;
      const z = tip.z + (end.z - tip.z) * k;
      if (sag > 0 && k > 0.05) y = Math.max(y, waveHeight(x, z, t) + 0.005);
      if (i > 0) arr.set([px, py, pz, x, y, z], (i - 1) * 6);
      px = x;
      py = y;
      pz = z;
    }
    seg.needsUpdate = true;
    this.lineMat.resolution.set(innerWidth, innerHeight);
    this.lineMat.linewidth = 2.2 * uiScale();
    const tension = this.state === 'reeling' ? this.rhythm.tension : 0;
    this.lineMat.color.set(tension > 0.72 ? '#ffb3a8' : this.game.gear().line.color);
  }

  updateRodPose(dt, t) {
    const { player } = this.game;
    let bend = 0.05;
    let side = 0;
    if (this.state === 'reeling') {
      bend = 0.5 + this.rhythm.tension * 1.4 + Math.sin(t * 13) * 0.05 * this.rhythm.tension;
      side = Math.sin(t * 0.9) * 0.4 * this.side;
    } else if (this.state === 'hooked') bend = 1.3;
    else if (this.state === 'bite') bend = 0.4 + Math.sin(t * 20) * 0.08;
    else if (this.state === 'nibble') bend = 0.15 + this.bobDip * 1.5;
    else if (this.state === 'waiting') bend = 0.12;
    this.rodBend = damp(this.rodBend || 0, bend, 10, dt);
    player.rod.setBend(this.rodBend, side);
    this.reelSpin *= Math.exp(-dt * 3);
    player.rod.crank.rotation.x += (this.state === 'retrieving' ? -25 : -this.reelSpin * 12) * dt;
    player.fishingState = this.state;
    player.tension = this.state === 'reeling' ? this.rhythm.tension : 0;
    player.chargePower = this.state === 'charging' ? (this.flyCast ? this.flySwing ?? 0.5 : this.power) : 0;
  }
}
