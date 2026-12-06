import * as THREE from 'three';
import { damp, dampAngle, clamp } from './util/noise.js';
import { AREA } from './world/area.js';

// Third-person rig. yaw is the direction the camera looks: forward = (sin yaw, 0, cos yaw).
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.yaw = Math.PI;
    this.pitch = 0.36;
    this.dist = 7.5;
    this.userDist = 7.5;
    this.side = 0.75;
    this.height = 1.5;
    this.focus = new THREE.Vector3();
    this.cur = { yaw: this.yaw, pitch: this.pitch, dist: this.dist, side: this.side, height: this.height };
    this.curFocus = new THREE.Vector3();
    this.mode = 'follow';
    this.shake = 0;
    this.intro = null;
    this._v = new THREE.Vector3();
    this._ray = new THREE.Ray();
    this._hit = new THREE.Vector3();
    this.obstacles = []; // Box3s the camera won't pass through
    this.ceilings = []; // {minX,maxX,minZ,maxZ,bottom}: overhead spans (a bridge) to duck under
    this.duck = 0; // how far the camera is currently pulled down under a ceiling
    this.fov = camera.fov;
    this.fovTarget = camera.fov;
  }

  startIntro(duration = 3.6, from = null) {
    this.intro = { t: 0, duration, from: from ? from.clone() : null };
  }

  kickFov(amount) {
    this.fov += amount;
  }

  addShake(a) {
    this.shake = Math.min(1, this.shake + a);
  }

  // input: { dragX, dragY, zoom, keyYaw }
  update(dt, focus, input, opts = {}) {
    const c = this.cur;
    if (input) {
      this.yaw -= input.dragX * 0.005;
      this.pitch = clamp(this.pitch + input.dragY * 0.003, 0.05, 1.1);
      this.yaw -= (input.keyYaw || 0) * dt * 1.8;
      if (input.zoom) this.userDist = clamp(this.userDist + input.zoom * 0.004, 3.5, 13);
    }
    if (opts.followYaw !== undefined) this.yaw = dampAngle(this.yaw, opts.followYaw, opts.followStrength ?? 1.5, dt);

    let targetDist = this.userDist, targetPitch = this.pitch, targetSide = 0.75, targetHeight = 1.5, targetYaw = this.yaw;
    if (this.mode === 'reel') {
      targetDist = Math.max(this.userDist, 8.5);
      targetPitch = Math.max(this.pitch, 0.38);
      targetSide = 0.4;
    } else if (this.mode === 'show') {
      targetYaw = opts.showYaw ?? this.yaw;
      targetDist = this.showDist || 3.4;
      targetPitch = 0.16 + (this.showDist || 3.4) * 0.02;
      targetSide = -0.35;
      targetHeight = 1.35;
    } else if (this.mode === 'boat') {
      targetDist = Math.max(this.userDist, 7.5) + (opts.extraDist || 0);
      targetHeight = 1.3;
      targetSide = 0.2;
    }
    if (this.mode === 'show') c.yaw = dampAngle(c.yaw, targetYaw, 3, dt);
    else c.yaw = dampAngle(c.yaw, targetYaw, 10, dt);
    c.pitch = damp(c.pitch, targetPitch, 6, dt);
    c.dist = damp(c.dist, targetDist, 5, dt);
    c.side = damp(c.side, targetSide, 4, dt);
    c.height = damp(c.height, targetHeight, 4, dt);
    this.curFocus.x = damp(this.curFocus.x, focus.x, 9, dt);
    this.curFocus.y = damp(this.curFocus.y, focus.y, 6, dt);
    this.curFocus.z = damp(this.curFocus.z, focus.z, 9, dt);

    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const rx = -fz, rz = fx; // right vector
    const tx = this.curFocus.x + rx * c.side;
    const ty = this.curFocus.y + c.height;
    const tz = this.curFocus.z + rz * c.side;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    let px = tx - fx * c.dist * cp;
    let py = ty + c.dist * sp;
    let pz = tz - fz * c.dist * cp;

    if (this.intro) {
      // swoop down from high above the pond
      this.intro.t += dt;
      const k = clamp(this.intro.t / this.intro.duration, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      const f = this.intro.from;
      const sx = f ? f.x : tx - fx * 40, sy = f ? f.y : ty + 26, sz = f ? f.z : tz - fz * 40;
      px = sx + (px - sx) * e;
      py = sy + (py - sy) * e;
      pz = sz + (pz - sz) * e;
      if (k >= 1) this.intro = null;
    }

    // pull in front of solid things (the shack) instead of clipping into them
    if (!this.intro && this.obstacles.length) {
      this._ray.origin.set(tx, ty, tz);
      this._v.set(px - tx, py - ty, pz - tz);
      const len = this._v.length();
      this._ray.direction.copy(this._v).divideScalar(len);
      let hitDist = len;
      for (const box of this.obstacles) {
        if (box.containsPoint(this._ray.origin)) continue;
        const hit = this._ray.intersectBox(box, this._hit);
        if (hit) hitDist = Math.min(hitDist, hit.distanceTo(this._ray.origin));
      }
      if (hitDist < len) {
        const d = Math.max(0.6, hitDist - 0.35);
        px = tx + this._ray.direction.x * d;
        py = ty + this._ray.direction.y * d;
        pz = tz + this._ray.direction.z * d;
      }
    }

    // ducking under a bridge: when the focus or the camera is beneath (or nearly
    // beneath) an overhead span, keep the camera below its underside, eased in
    // and out over a few metres so it glides down and back up
    if (!this.intro && this.ceilings.length) {
      let want = 0;
      for (const c of this.ceilings) {
        if (ty > c.bottom - 0.3) continue; // up on top of it, not under
        const reach = (x, z) => {
          const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ);
          return 1 - clamp(Math.hypot(dx, dz) / 4, 0, 1);
        };
        const k = Math.max(reach(px, pz), reach(tx, tz));
        const cap = c.bottom - 0.5;
        if (k > 0 && py > cap) want = Math.max(want, (py - cap) * k * k * (3 - 2 * k));
      }
      this.duck = damp(this.duck, want, 6, dt);
      py -= this.duck;
    }

    const floor = Math.max(AREA.heightAt(px, pz), 0) + 0.45;
    if (py < floor) py = floor;
    this.camera.position.set(px, py, pz);
    this.camera.lookAt(tx, ty - 0.1, tz);

    // gentle FOV breathing for casts and catches
    this.fov = damp(this.fov, this.fovTarget, 5, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    if (this.shake > 0) {
      const s = this.shake * this.shake * 0.12;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.shake = Math.max(0, this.shake - dt * 2.5);
    }
  }
}
