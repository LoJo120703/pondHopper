import * as THREE from 'three';
import { createCharacter } from './character.js';
import { createRod } from '../fishing/rod.js';
import { AREA } from '../world/area.js';
import { damp, dampAngle, clamp } from '../util/noise.js';

const WALK = 3.0;
const RUN = 5.2;

export class Player {
  constructor(game) {
    this.game = game;
    this.char = createCharacter();
    this.root = this.char.root;
    game.scene.add(this.root);

    this.rod = createRod();
    // rod sits in the right fist, angled up and forward
    this.rod.root.rotation.set(2.45, 0, 0);
    this.rod.root.position.set(0, -0.02, 0.02);
    this.char.arms.right.hand.add(this.rod.root);

    this.pos = new THREE.Vector3(AREA.spawn.x, AREA.groundY(AREA.spawn.x, AREA.spawn.z), AREA.spawn.z);
    this.heading = AREA.spawn.heading;
    this.aimHeading = null;
    this.speed = 0;
    this.walkPhase = 0;
    this.lastStep = 0;
    this.mode = 'foot';
    this.transition = null;
    this.fishingState = 'idle';
    this.tension = 0;
    this.chargePower = 0;
    this.castFlick = 0;
    this.reelJerk = 0;
    this.showing = false;
    this.rowPhase = 0;
    this.rowing = 0;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
  }

  // world point in front of the chest where a caught fish is held up
  showAnchor(out) {
    const f = Math.sin(this.heading), c = Math.cos(this.heading);
    const y = this.mode === 'boat' ? this.pos.y + 0.75 : this.pos.y + 1.08;
    return out.set(this.pos.x + f * 0.55, y, this.pos.z + c * 0.55);
  }

  boardBoat(boat) {
    const from = this.pos.clone();
    this.transition = { t: 0, dur: 0.7, from, kind: 'board', boat };
    this.mode = 'transition';
    this.game.audio.footstep('wood');
  }

  leaveBoat(target) {
    this.transition = { t: 0, dur: 0.7, from: this.pos.clone(), to: target.clone(), kind: 'leave' };
    this.mode = 'transition';
  }

  update(dt, t, input, camYaw, canMove) {
    const p = this.char.pose;
    if (this.mode === 'transition') {
      const tr = this.transition;
      tr.t += dt;
      const k = clamp(tr.t / tr.dur, 0, 1);
      const to = tr.kind === 'board' ? tr.boat.seatWorld(new THREE.Vector3()) : tr.to;
      this.pos.lerpVectors(tr.from, to, k);
      this.pos.y += Math.sin(k * Math.PI) * 0.7;
      if (tr.kind === 'board') this.heading = dampAngle(this.heading, tr.boat.heading, 8, dt);
      if (k >= 1) {
        this.mode = tr.kind === 'board' ? 'boat' : 'foot';
        this.transition = null;
        this.game.audio.footstep('wood');
        if (this.mode === 'boat') this.game.onBoarded();
        else this.game.onLeftBoat();
      }
      this.poseJump(p, k);
    } else if (this.mode === 'boat') {
      this.updateInBoat(dt, t, p);
    } else {
      this.updateOnFoot(dt, t, input, camYaw, canMove, p);
    }

    this.updateFishingPose(dt, t, p);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    this.rod.root.visible = !this.showing;
    this.char.apply(dt, 14);
  }

  updateOnFoot(dt, t, input, camYaw, canMove, p) {
    let mx = 0, mz = 0;
    if (canMove) {
      const ix = input.axis('KeyA', 'KeyD');
      const iz = input.axis('KeyS', 'KeyW');
      if (ix || iz) {
        const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
        const rx = -fz, rz = fx;
        mx = fx * iz + rx * ix;
        mz = fz * iz + rz * ix;
        const l = Math.hypot(mx, mz);
        mx /= l;
        mz /= l;
      }
    }
    const run = input.down('ShiftLeft') || input.down('ShiftRight');
    const target = mx || mz ? (run ? RUN : WALK) : 0;
    this.speed = damp(this.speed, target, 10, dt);
    if (this.speed > 0.05 && (mx || mz)) {
      this.moveDir = { x: mx, z: mz };
      this.heading = dampAngle(this.heading, Math.atan2(mx, mz), 12, dt);
    }
    if (this.speed > 0.05 && this.moveDir) {
      const step = this.speed * dt;
      const nx = this.pos.x + this.moveDir.x * step;
      const nz = this.pos.z + this.moveDir.z * step;
      // slide along walls by trying each axis on its own
      if (AREA.walkable(nx, nz)) {
        this.pos.x = nx;
        this.pos.z = nz;
      } else if (AREA.walkable(nx, this.pos.z)) this.pos.x = nx;
      else if (AREA.walkable(this.pos.x, nz)) this.pos.z = nz;
    } else if (!(mx || mz) && this.aimHeading !== null && this.fishingState !== 'show') {
      this.heading = dampAngle(this.heading, this.aimHeading, 8, dt);
    }
    this.pos.y = damp(this.pos.y, AREA.groundY(this.pos.x, this.pos.z), 14, dt);

    // walk cycle
    const moving = this.speed > 0.3;
    if (moving) {
      this.walkPhase += dt * this.speed * 2.6;
      const s = Math.sin(this.walkPhase);
      p.lLegX = s * 0.6;
      p.rLegX = -s * 0.6;
      p.lShoulderX = -s * 0.45;
      p.bodyY = Math.abs(Math.cos(this.walkPhase)) * 0.045;
      p.spineX = 0.05 + (this.speed > 4 ? 0.08 : 0);
      const stepIdx = Math.floor(this.walkPhase / Math.PI);
      if (stepIdx !== this.lastStep) {
        this.lastStep = stepIdx;
        this.game.audio.footstep(AREA.onDeck(this.pos.x, this.pos.z) ? 'wood' : AREA.wading?.(this.pos.x, this.pos.z) ? 'water' : 'grass');
      }
    } else {
      p.lLegX = p.rLegX = 0;
      p.lShoulderX = 0.05;
      p.bodyY = Math.sin(t * 1.8) * 0.006;
      p.spineX = 0;
    }
    p.lShoulderZ = 0.08;
    p.lElbowX = -0.2;
  }

  updateInBoat(dt, t, p) {
    const boat = this.game.boat;
    boat.seatWorld(this.pos);
    // twist on the seat to face the cast direction while fishing
    let want = boat.heading;
    if (this.fishingState !== 'idle' && this.fishingState !== 'charging' && this.castHeading !== undefined) want = this.castHeading;
    else if (this.aimHeading !== null && boat.speedAbs < 0.6) want = this.aimHeading;
    this.heading = dampAngle(this.heading, want, 6, dt);
    if (boat.poling) {
      // standing up on the poling platform, both hands working the pole
      p.lLegX = p.rLegX = 0;
      p.bodyY = 0;
      if (this.fishingState === 'idle') {
        const ph = boat.poleT % 1;
        const push = Math.sin(ph * Math.PI * 2);
        p.lShoulderX = -1.7 + push * 0.3;
        p.rShoulderX = -1.1 + push * 0.35;
        p.lShoulderZ = 0.25;
        p.rShoulderZ = -0.25;
        p.lElbowX = p.rElbowX = -0.5;
        p.spineX = 0.12 + push * 0.08;
      }
      return;
    }
    p.lLegX = p.rLegX = -1.45;
    p.bodyY = -0.38;
    if (boat.rowing > 0.05) {
      // both hands on the oars, pulling in a loop
      const ph = boat.rowPhase;
      const pull = Math.sin(ph);
      p.lShoulderX = p.rShoulderX = -1.15 - pull * 0.45;
      p.lShoulderZ = 0.55;
      p.rShoulderZ = -0.55;
      p.lElbowX = p.rElbowX = -0.4 - Math.max(0, pull) * 0.7;
      p.spineX = 0.12 - pull * 0.22;
    } else {
      p.lShoulderX = -0.2;
      p.lShoulderZ = 0.15;
      p.lElbowX = -0.6;
      p.spineX = boat.kind === 'motor' ? -0.06 - Math.min(0.12, boat.speedAbs * 0.01) : 0;
    }
  }

  poseJump(p, k) {
    p.lLegX = -0.6 * Math.sin(k * Math.PI);
    p.rLegX = 0.3 * Math.sin(k * Math.PI);
    p.lShoulderX = -1.2 * Math.sin(k * Math.PI);
    p.bodyY = 0;
  }

  updateFishingPose(dt, t, p) {
    const s = this.fishingState;
    const rowingNow = this.mode === 'boat' && this.game.boat.rowing > 0.05 && s === 'idle';
    this.castFlick = damp(this.castFlick, 0, 6, dt);
    // tip the rod back over the shoulder while charging, whip it forward on release
    const rodTilt = s === 'charging' ? 2.45 - this.chargePower * 0.55 : 2.45 + Math.max(0, this.castFlick) * 0.5;
    this.rod.root.rotation.x = damp(this.rod.root.rotation.x, rodTilt, s === 'charging' ? 10 : 18, dt);
    this.reelJerk = damp(this.reelJerk, 0, 10, dt);
    if (this.showing) {
      p.lShoulderX = p.rShoulderX = -1.0;
      p.lShoulderZ = 0.06;
      p.rShoulderZ = -0.06;
      p.lElbowX = p.rElbowX = -0.45;
      p.spineX = -0.08;
      p.headX = 0.15;
      return;
    }
    p.headX = 0;
    if (rowingNow) return;
    if (this.mode === 'boat' && this.game.boat.poling && s === 'idle' && this.castFlick < 0.05) return;
    if (s === 'charging') {
      const k = this.chargePower;
      p.rShoulderX = -0.8 - k * 1.35;
      p.rShoulderZ = -0.2 - k * 0.15;
      p.rElbowX = -0.9 - k * 0.5;
      if (this.mode !== 'boat') p.spineX = -0.1 * k;
      p.spineY = 0.25 * k;
    } else if (this.castFlick > 0.05) {
      p.rShoulderX = -0.4 - (1 - this.castFlick) * 0.3;
      p.rElbowX = -0.4;
      p.spineY = -0.15 * this.castFlick;
      if (this.mode !== 'boat') p.spineX = 0.15 * this.castFlick;
    } else if (s === 'reeling' || s === 'hooked' || s === 'bite' || s === 'nibble' || s === 'waiting') {
      const lift = s === 'reeling' ? this.tension * 0.5 : 0;
      p.rShoulderX = -0.65 - lift - this.reelJerk * 0.15 - (s === 'hooked' ? 0.6 : 0);
      p.rShoulderZ = -0.15;
      p.rElbowX = -0.85;
      // left hand on the reel handle
      p.lShoulderX = -0.75;
      p.lShoulderZ = 0.45;
      p.lElbowX = -1.25 + Math.sin(this.rod.crank.rotation.x) * 0.15;
      if (this.mode !== 'boat') p.spineX = -0.12 * this.tension;
      p.spineY = 0;
    } else {
      p.rShoulderX = -0.75;
      p.rShoulderZ = -0.12;
      p.rElbowX = -0.9;
      p.spineY = 0;
    }
  }
}
