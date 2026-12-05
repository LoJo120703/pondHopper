import * as THREE from 'three';
import { createCharacter } from './character.js';
import { createRod } from '../fishing/rod.js';
import { AREA } from '../world/area.js';
import { walkOverlap } from '../world/colliders.js';
import { damp, dampAngle, clamp } from '../util/noise.js';

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _grip = new THREE.Vector3();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _eu = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const ROD_IN_HAND = { pos: new THREE.Vector3(0, -0.02, 0.02), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(2.45, 0, 0)) };
const ROD_IN_HOLDER = { pos: new THREE.Vector3(0, 0.06, 0), quat: new THREE.Quaternion() };
const ROD_HANDOFF = 1.05; // seconds to put the rod in the holder (or take it out)
const ROD_GRIP_UP = 0.55; // the hand takes the rod this far up from its butt in the holder
const ease = (x) => x * x * (3 - 2 * x);

const WALK = 3.0;
const RUN = 5.2;
const SLIDE_ANGLES = [0, 0.35, 0.7, 1.05, 1.35];
export const BODY_R = 0.28; // keeps railings and posts out of the character's body
const SEAT_KNEE = 1.1; // seated in a boat, shins hang down from the seat

export class Player {
  constructor(game) {
    this.slideSign = 1;
    this.edgePushT = 0;
    this.edgeHintCool = 0;
    this.game = game;
    this.char = createCharacter();
    this.root = this.char.root;
    game.scene.add(this.root);

    this.rod = createRod();
    // rod sits in the right fist, angled up and forward
    this.rod.root.rotation.set(2.45, 0, 0);
    this.rod.root.position.set(0, -0.02, 0.02);
    this.rod.root.userData.portable = true; // survives the boat model being rebuilt
    this.char.arms.right.hand.add(this.rod.root);

    this.pos = new THREE.Vector3(AREA.spawn.x, AREA.groundY(AREA.spawn.x, AREA.spawn.z), AREA.spawn.z);
    this.heading = AREA.spawn.heading;
    this.aimHeading = null;
    this.speed = 0;
    this.moveAng = this.heading;
    this.turnVel = 0;
    this.accelLean = 0;
    this.bank = 0;
    this.rodBob = 0;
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
    this.oarHold = 0; // 0..1, how firmly the hands are on the oar grips
    this.stowT = 0; // > 0 while the rod should ride in the boat's rod holder
    this.rodState = 'hand'; // hand | toHolder | stowed | toHand
    this.rodK = 0; // 0..1 through a hand-off
    this.rodReach = 0; // 0..1, how far the right arm is reaching for the holder
    this.rodFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
    this.reachMemo = {}; // last arm angles while reaching for the holder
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
    this.onWheel = false; // set again each frame while driving at a console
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
    // bank into turns on foot (settles upright in the boat)
    if (this.mode !== 'foot') this.bank = damp(this.bank, 0, 8, dt);
    // aboard, ride the boat's pitch and roll (eased in as you board, out as you step off)
    const boat = this.game.boat;
    this.boatTilt = damp(this.boatTilt || 0, this.mode === 'boat' && !this.transition ? 1 : 0, 6, dt);
    if (this.boatTilt > 0.001) {
      _qa.setFromEuler(_eu.set(boat.pitch * this.boatTilt, boat.heading, boat.roll * this.boatTilt, 'YXZ'));
      _qb.setFromAxisAngle(_up, wrapAngle(this.heading - boat.heading));
      this.root.quaternion.copy(_qa).multiply(_qb);
      this.root.rotation.z += this.bank;
    } else {
      this.root.rotation.set(0, this.heading, this.bank);
    }
    if (this.rodReach > 0) {
      const standing = this.game.boat.parts?.standDrive || this.game.boat.poling;
      p.spineX += this.rodReach * (standing ? 0.4 : 0.34);
    }
    this.char.apply(dt, this.mode === 'foot' ? 11 : 14);
    // rowing: hands on the oar grips
    const onOars = this.mode === 'boat' && !this.transition && boat.oars?.length && !boat.poling &&
      boat.rowing > 0.05 && this.fishingState === 'idle' && !this.showing;
    this.oarHold = damp(this.oarHold, onOars ? 1 : 0, 10, dt);
    if (this.oarHold > 0.01 && boat.oars?.length) {
      this.root.updateWorldMatrix(true, true);
      boat.oars.forEach(({ oar, sx }) => this.char.reach(sx < 0 ? 0 : 1, oar.userData.grip.getWorldPosition(_grip), this.oarHold));
    }
    this.rod.root.visible = !this.showing;
    this.updateRodStow(dt);
  }

  // While rowing, poling or under power the rod rides in the boat's rod holder;
  // it comes back to hand once the boat settles, or right away to fish. The
  // right hand carries it there and back: reach, hand it over, let go.
  updateRodStow(dt) {
    const boat = this.game.boat;
    const fishingIdle = this.fishingState === 'idle' && !this.showing && this.castFlick < 0.05;
    const driving = this.mode === 'boat' && !this.transition && boat.rodHolder && fishingIdle &&
      (boat.rowing > 0.05 || boat.poling || Math.abs(boat.throttle || 0) > 0.05 || boat.speedAbs > 0.9);
    if (driving) this.stowT = 0.7;
    else this.stowT = fishingIdle && this.mode === 'boat' ? Math.max(0, this.stowT - dt) : 0;
    const want = this.stowT > 0 && !!boat.rodHolder;
    const root = this.rod.root;
    const hand = this.char.arms.right.hand;
    const holder = boat.rodHolder;
    this.rodReach = 0;
    if (this.rodState === 'hand' || this.rodState === 'stowed') this.reachMemo = {};

    // off the boat, or the holder went away (boat swapped): straight to hand
    if (this.mode !== 'boat' || !holder) {
      if (this.rodState !== 'hand') this.setRodIn(hand, ROD_IN_HAND);
      this.rodState = 'hand';
      return;
    }
    // fishing can't wait for a slow hand-off: grab it quickly
    const urgent = !fishingIdle;
    if (this.rodState === 'hand' && want) this.startHandoff('toHolder');
    if (this.rodState === 'stowed' && !want) this.startHandoff('toHand');
    if (this.rodState === 'toHolder' || this.rodState === 'toHand') {
      this.rodK = Math.min(1, this.rodK + dt / (urgent ? ROD_HANDOFF * 0.5 : ROD_HANDOFF));
    }

    const k = this.rodK;
    if (this.rodState === 'toHolder') {
      if (k < 0.5) {
        // carry it over: the hand reaches for the holder while the rod turns
        // in the hand to line up with the tube
        const w = ease(k / 0.5);
        this.rodReach = w;
        this.reachHolder(w);
        this.holderPoseInHand(_p, _q);
        // step from last frame's pose toward the target (arriving at w = 1):
        // the turn can be near half a revolution, and a straight blend from
        // the start would flip direction as the arm moves
        const step = Math.min(1, (w - this.rodW) / Math.max(1e-4, 1 - this.rodW));
        this.rodW = w;
        root.position.lerp(_p, step);
        root.quaternion.slerp(_q, step);
      } else {
        // arm first (the pose eased it off the holder since last frame), then
        // let go of the rod right where the hand has it
        const w = ease((k - 0.5) / 0.5);
        this.rodReach = 1 - w;
        this.reachHolder(1 - w);
        if (root.parent !== holder) holder.attach(root);
        root.position.lerp(ROD_IN_HOLDER.pos, Math.min(1, w * 2));
        root.quaternion.slerp(ROD_IN_HOLDER.quat, Math.min(1, w * 2));
        if (k >= 1) this.rodState = 'stowed';
      }
    } else if (this.rodState === 'toHand') {
      if (k < 0.5) {
        // reach for it, rod still sitting in the holder
        const w = ease(k / 0.5);
        this.rodReach = w;
        this.reachHolder(w);
        this.setRodPose(ROD_IN_HOLDER);
      } else {
        // bring it back, sliding the grip down to the handle
        const w = ease((k - 0.5) / 0.5);
        this.rodReach = 1 - w;
        if (root.parent !== hand) {
          this.reachHolder(1); // hand on the rod, then pick it up where it is
          hand.attach(root);
          this.rodFrom.pos.copy(root.position);
          this.rodFrom.quat.copy(root.quaternion);
        }
        this.reachHolder(1 - w);
        root.position.lerpVectors(this.rodFrom.pos, ROD_IN_HAND.pos, w);
        root.quaternion.slerpQuaternions(this.rodFrom.quat, ROD_IN_HAND.quat, w);
        if (k >= 1) this.rodState = 'hand';
      }
    } else if (this.rodState === 'stowed') {
      // held here every frame: the fishing pose keeps easing the rod's tilt
      this.setRodPose(ROD_IN_HOLDER);
    }
  }

  startHandoff(dir) {
    this.rodState = dir;
    this.rodK = 0;
    this.rodW = 0;
    this.rodFrom.pos.copy(this.rod.root.position);
    this.rodFrom.quat.copy(this.rod.root.quaternion);
  }

  setRodIn(parent, pose) {
    parent.add(this.rod.root);
    this.setRodPose(pose);
  }

  setRodPose(pose) {
    this.rod.root.position.copy(pose.pos);
    this.rod.root.quaternion.copy(pose.quat);
  }

  // Right hand toward the spot on the rod it holds when the rod is in the holder.
  reachHolder(w) {
    if (w <= 0.001) return;
    const holder = this.game.boat.rodHolder;
    holder.updateWorldMatrix(true, false);
    _grip.set(0, ROD_IN_HOLDER.pos.y + ROD_GRIP_UP, 0).applyMatrix4(holder.matrixWorld);
    this.root.updateWorldMatrix(true, true);
    this.char.reach(1, _grip, w, this.reachMemo);
    this.char.arms.right.hand.updateWorldMatrix(true, false);
  }

  // Where the rod would sit in the right hand if it were already in the holder.
  holderPoseInHand(pos, quat) {
    const holder = this.game.boat.rodHolder;
    const hand = this.char.arms.right.hand;
    _m.compose(ROD_IN_HOLDER.pos, ROD_IN_HOLDER.quat, _s.set(1, 1, 1));
    _m.premultiply(holder.matrixWorld);
    _m.premultiply(_m.clone().copy(hand.matrixWorld).invert());
    _m.decompose(pos, quat, _s);
  }

  // Move along moveDir. At an edge, slide along it (trying directions turned
  // further and further from the one pressed, slower the more it bends), and
  // near the edge of the walkable zone wade to a stop as if through brush.
  walkStep(dt) {
    // stuck inside something (a prop you landed in, say): hop out to the nearest open spot
    if (!AREA.walkable(this.pos.x, this.pos.z) && this.unstick()) return;
    const dx = this.moveDir.x, dz = this.moveDir.z;
    const px = this.pos.x, pz = this.pos.z;
    let step = this.speed * dt;
    // soft edge: slow down over the last metre before the zone ends
    const edge = AREA.pastWalkEdge;
    let edgeAhead = false;
    if (edge) {
      for (const look of [0.35, 0.7, 1.05]) {
        if (edge(px + dx * look, pz + dz * look)) {
          step *= 0.3 + 0.7 * (look - 0.35) / 0.7;
          edgeAhead = look <= 0.7;
          break;
        }
      }
    }
    let moved = false, bend = 0;
    // never move deeper into a rail or post (but always allow backing out of one)
    const overlap0 = walkOverlap(px, pz, BODY_R);
    const clear = (x, z) => AREA.walkable(x, z) && walkOverlap(x, z, BODY_R) <= Math.max(0, overlap0 - 1e-4) + 1e-6;
    for (const a of SLIDE_ANGLES) {
      const ang = a * this.slideSign;
      const c = Math.cos(ang), s = Math.sin(ang);
      const rx = dx * c + dz * s, rz = -dx * s + dz * c;
      const k = step * Math.cos(ang);
      for (const sign of a ? [1, -1] : [1]) {
        const ex = sign === 1 ? rx : dx * c - dz * s, ez = sign === 1 ? rz : dx * s + dz * c;
        const nx = px + ex * k, nz = pz + ez * k;
        if (clear(nx, nz)) {
          this.pos.x = nx;
          this.pos.z = nz;
          if (a && sign === -1) this.slideSign = -this.slideSign; // keep sliding the same way next frame
          moved = true;
          bend = a;
          break;
        }
      }
      if (moved) break;
    }
    // leaning into it (stuck, or turned hard aside), not just walking along it
    const pushing = (edgeAhead || (edge && edge(px + dx * 0.5, pz + dz * 0.5))) && (!moved || bend >= 0.7);
    // keep leaning on an invisible edge and the area says why you can't go on
    this.edgePushT = pushing ? this.edgePushT + dt : Math.max(0, this.edgePushT - dt * 0.5);
    this.edgeHintCool = Math.max(0, this.edgeHintCool - dt);
    if (this.edgePushT > 0.6 && this.edgeHintCool <= 0 && AREA.walkEdgeLine) {
      this.game.ui?.toast(AREA.walkEdgeLine, 'info', 3000);
      this.edgeHintCool = 12;
      this.edgePushT = 0;
    }
  }

  // Move to the nearest spot you can stand on, searching outward in rings.
  unstick() {
    for (let r = 0.2; r <= 3; r += 0.2) {
      const n = Math.max(8, Math.round(r * 16));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const x = this.pos.x + Math.sin(a) * r, z = this.pos.z + Math.cos(a) * r;
        if (AREA.walkable(x, z) && walkOverlap(x, z, BODY_R) <= 0) {
          this.pos.x = x;
          this.pos.z = z;
          return true;
        }
      }
    }
    return false;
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
    const wants = !!(mx || mz);
    const run = input.down('ShiftLeft') || input.down('ShiftRight');
    let target = wants ? (run ? RUN : WALK) : 0;

    // Steer the direction of travel round toward the input instead of snapping
    // to it: quick from a standstill, wider arcs at a run. A hard about-face
    // plants the feet and pivots.
    let turnLeft = 0;
    if (wants) {
      const want = Math.atan2(mx, mz);
      if (this.speed < 0.2) this.moveAng = dampAngle(this.moveAng, want, 12, dt);
      turnLeft = wrapAngle(want - this.moveAng);
      const rate = this.speed < 0.2 ? 10 : 7 - 3 * clamp((this.speed - WALK) / (RUN - WALK), 0, 1);
      const step = clamp(turnLeft * (1 - Math.exp(-8 * dt)), -rate * dt, rate * dt);
      this.moveAng += step;
      turnLeft -= step;
      // slow down through a turn, and nearly stop to turn right round
      target *= Math.abs(turnLeft) > 2.1 ? 0.25 : 0.6 + 0.4 * Math.max(0, Math.cos(turnLeft));
      // from a standstill, turn to face the way first, then step off
      if (this.speed < 1) target *= clamp(Math.cos(turnLeft) * 1.4 - 0.2, 0.12, 1);
    }
    // ease up to speed, and a little quicker back down
    const prevSpeed = this.speed;
    this.speed = damp(this.speed, target, target > this.speed ? 3.2 : 5, dt);
    if (this.speed < 0.02 && !wants) this.speed = 0;
    this.moveDir = { x: Math.sin(this.moveAng), z: Math.cos(this.moveAng) };

    if (this.speed > 0.02) {
      const before = this.heading;
      this.heading = dampAngle(this.heading, this.moveAng, 9, dt);
      this.turnVel = damp(this.turnVel, wrapAngle(this.heading - before) / Math.max(dt, 1e-4), 8, dt);
      this.walkStep(dt);
    } else {
      this.turnVel = damp(this.turnVel, 0, 8, dt);
      if (this.aimHeading !== null && this.fishingState !== 'show') this.heading = dampAngle(this.heading, this.aimHeading, 6, dt);
      this.moveAng = this.heading;
    }
    const yBefore = this.pos.y;
    this.pos.y = damp(this.pos.y, AREA.groundY(this.pos.x, this.pos.z), 14, dt);
    // climbing: how fast the feet are rising (+) or dropping (-) on steps, smoothed
    // so the pose holds through each tread instead of flickering between risers
    const onStairs = AREA.onStairs?.(this.pos.x, this.pos.z) ?? false;
    const vy = (this.pos.y - yBefore) / Math.max(dt, 1e-4);
    this.climb = damp(this.climb || 0, onStairs && this.speed > 0.2 ? clamp(vy / 0.9, -1, 1) : 0, onStairs ? 5 : 8, dt);

    // walk cycle: stride, bounce and arm swing all grow with speed, so starting
    // and stopping blend through small steps instead of popping
    const walkK = clamp(this.speed / WALK, 0, 1);
    const runK = clamp((this.speed - WALK) / (RUN - WALK), 0, 1);
    if (this.speed > 0.02) this.walkPhase += dt * (1.6 + this.speed * 2.1);
    const sw = Math.sin(this.walkPhase);
    const cw = Math.cos(this.walkPhase);
    const amp = 0.5 * walkK + 0.22 * runK;
    p.lLegX = sw * amp;
    p.rLegX = -sw * amp;
    // a leg bends at the knee as it swings through (left swings while cos < 0),
    // and stays a touch soft while it carries the weight
    const kneeAmp = 0.75 * walkK + 0.65 * runK;
    const soft = 0.06 + 0.1 * walkK + 0.12 * runK;
    p.lKneeX = soft + kneeAmp * Math.max(0, -cw) ** 1.5;
    p.rKneeX = soft + kneeAmp * Math.max(0, cw) ** 1.5;
    // keep the boots roughly level, toes lifting a little on the swing
    // on stairs: going up, the swinging leg lifts high (hip and knee) to clear
    // the next tread; going down, the leading knee bends to lower onto it
    const up = Math.max(0, this.climb), down = Math.max(0, -this.climb);
    if (up > 0.01 || down > 0.01) {
      const lSwing = Math.max(0, -cw), rSwing = Math.max(0, cw);
      p.lLegX += -0.55 * up * lSwing - 0.18 * up - 0.12 * down * lSwing;
      p.rLegX += -0.55 * up * rSwing - 0.18 * up - 0.12 * down * rSwing;
      p.lKneeX += 0.7 * up * lSwing + 0.12 * up + 0.35 * down * rSwing;
      p.rKneeX += 0.7 * up * rSwing + 0.12 * up + 0.35 * down * lSwing;
    }
    p.lAnkleX = -(p.lLegX + p.lKneeX) * 0.75 - 0.12 * walkK * Math.max(0, -cw);
    p.rAnkleX = -(p.rLegX + p.rKneeX) * 0.75 - 0.12 * walkK * Math.max(0, cw);
    const armSwing = -sw * (0.4 * walkK + 0.25 * runK);
    p.lShoulderX = 0.05 * (1 - walkK) + armSwing;
    // elbow bends more as the arm comes forward, and stays bent at a run
    p.lElbowX = -0.18 - 0.2 * walkK - 0.75 * runK - 0.3 * walkK * Math.max(0, -armSwing);
    this.rodBob = sw * (0.06 * walkK + 0.05 * runK);
    // the hips dip as the knees bend; a little lower overall at a run
    p.bodyY = Math.abs(cw) * (0.035 * walkK + 0.03 * runK) - 0.015 * walkK - 0.04 * runK + Math.sin(t * 1.8) * 0.006 * (1 - walkK);
    // lean forward to get going and at a run, back a touch when pulling up
    this.accelLean = damp(this.accelLean, clamp(((this.speed - prevSpeed) / Math.max(dt, 1e-4)) * 0.025, -0.1, 0.12), 6, dt);
    p.spineX = 0.04 * walkK + 0.09 * runK + this.accelLean + 0.16 * up - 0.05 * down;
    // look into the turn ahead of the body, and bank a little into it
    p.headY = clamp(turnLeft * 0.35 + this.turnVel * 0.06, -0.45, 0.45);
    this.bank = damp(this.bank, clamp(-this.turnVel * this.speed * 0.012, -0.12, 0.12), 6, dt);
    if (this.speed > 0.6) {
      const stepIdx = Math.floor(this.walkPhase / Math.PI);
      if (stepIdx !== this.lastStep) {
        this.lastStep = stepIdx;
        this.game.audio.footstep(AREA.onDeck(this.pos.x, this.pos.z) || onStairs ? 'wood' : AREA.wading?.(this.pos.x, this.pos.z) ? 'water' : 'grass');
      }
    } else this.lastStep = Math.floor(this.walkPhase / Math.PI);
    p.lShoulderZ = 0.08;
  }


  updateInBoat(dt, t, p) {
    const boat = this.game.boat;
    boat.seatWorld(this.pos);
    // twist on the seat to face the cast direction while fishing
    let want = boat.heading;
    if (this.fishingState !== 'idle' && this.fishingState !== 'charging' && this.castHeading !== undefined) want = this.castHeading;
    // at a console the driver faces the bow until they start a cast
    else if (boat.parts.standDrive && this.fishingState === 'idle') want = boat.heading;
    else if (this.aimHeading !== null && boat.speedAbs < 0.6) want = this.aimHeading;
    this.heading = dampAngle(this.heading, want, 6, dt);
    if (boat.poling) {
      // standing up on the poling platform, both hands working the pole
      p.lLegX = p.rLegX = 0;
      p.lKneeX = p.rKneeX = 0.12;
      p.lAnkleX = p.rAnkleX = -0.1;
      p.bodyY = -0.02;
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
    if (boat.parts.standDrive) {
      // standing at a center console, hands on the wheel, knees soft for the chop
      const sway = Math.sin(t * 2.1) * 0.03 * Math.min(1, boat.speedAbs / 4);
      p.lLegX = p.rLegX = -0.05;
      p.lKneeX = p.rKneeX = 0.16 + Math.min(0.12, boat.speedAbs * 0.01);
      p.lAnkleX = p.rAnkleX = -0.08;
      p.bodyY = -0.02 - Math.min(0.03, boat.speedAbs * 0.003);
      p.spineX = 0.15 + sway;
      if (this.fishingState === 'idle' && !this.showing) {
        const st = boat.steer || 0;
        // measured on the rig: puts the hands on the rim at 9 and 3 o'clock
        p.lShoulderX = -0.35 + st * 0.1;
        p.rShoulderX = -0.35 - st * 0.1;
        p.lShoulderZ = 0.3;
        p.rShoulderZ = -0.3;
        p.lElbowX = p.rElbowX = -0.35;
        this.onWheel = true;
      }
      return;
    }
    p.lLegX = p.rLegX = -1.45;
    p.lKneeX = p.rKneeX = SEAT_KNEE;
    p.lAnkleX = p.rAnkleX = 1.45 - SEAT_KNEE; // boots flat on the floor
    p.bodyY = -0.38;
    if (boat.rowing > 0.05) {
      // the hands ride the oar grips (solved in update); lean into the push
      // as the grips go forward and sit back up at the catch
      const d = (boat.oarDrive[0] + boat.oarDrive[1]) / 2;
      const reachOut = -Math.cos(boat.rowPhase) * d;
      p.lShoulderX = p.rShoulderX = -1.2;
      p.lShoulderZ = 0.3;
      p.rShoulderZ = -0.3;
      p.lElbowX = p.rElbowX = -0.6;
      p.spineX = 0.1 + reachOut * 0.16;
    } else {
      p.lShoulderX = -0.2;
      p.lShoulderZ = 0.15;
      p.lElbowX = -0.6;
      p.spineX = boat.kind === 'motor' ? -0.06 - Math.min(0.12, boat.speedAbs * 0.01) : 0;
    }
  }

  poseJump(p, k) {
    const j = Math.sin(k * Math.PI);
    p.lLegX = -0.7 * j;
    p.rLegX = 0.2 * j;
    p.lKneeX = 0.9 * j;
    p.rKneeX = 0.6 * j;
    p.lAnkleX = p.rAnkleX = -0.2 * j;
    p.lShoulderX = -1.2 * Math.sin(k * Math.PI);
    p.bodyY = 0;
  }

  updateFishingPose(dt, t, p) {
    const s = this.fishingState;
    const rowingNow = this.mode === 'boat' && this.game.boat.rowing > 0.05 && s === 'idle';
    this.castFlick = damp(this.castFlick, 0, 6, dt);
    // tip the rod back over the shoulder while charging, whip it forward on release
    const rodTilt = s === 'charging' ? 2.45 - this.chargePower * 0.55 : 2.45 + Math.max(0, this.castFlick) * 0.5;
    // (only while it rests in the hand; the holder hand-off poses it itself)
    if (this.rodState === 'hand') this.rod.root.rotation.x = damp(this.rod.root.rotation.x, rodTilt, s === 'charging' ? 10 : 18, dt);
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
    } else if (this.onWheel) {
      // both hands are on the console wheel (set in updateInBoat)
    } else {
      const bob = this.mode === 'foot' ? this.rodBob : 0;
      p.rShoulderX = -0.75 + bob;
      p.rShoulderZ = -0.12;
      p.rElbowX = -0.9 - bob * 0.8;
      p.spineY = 0;
    }
  }
}
