import * as THREE from 'three';
import { toon, addOutlines } from '../world/materials.js';
import { damp } from '../util/noise.js';

// Chunky low-poly person built from primitives. Faces +z. Feet at y = 0.
// Every joint is a Group so poses can be blended per frame.

const DEFAULT_LOOK = {
  skin: '#f2c49b', cheek: '#f29b8b', shirt: '#d9503f', vest: '#6b7f3a', pants: '#3f5f8f', boots: '#5a3a24',
  hat: 'bucket', hatColor: '#d8c07f', hatBand: '#7a5a3a', hair: '#6b4426', beard: null,
};

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

const _ik = new THREE.Vector3();

export function createCharacter(look = {}) {
  const L = { ...DEFAULT_LOOK, ...look };
  const mats = {
    skin: toon(L.skin), shirt: toon(L.shirt), vest: toon(L.vest), pants: toon(L.pants),
    boots: toon(L.boots), hat: toon(L.hatColor), band: toon(L.hatBand), hair: toon(L.hair),
    eye: new THREE.MeshBasicMaterial({ color: '#1d1a18' }), cheek: toon(L.cheek), white: toon('#ffffff'),
  };
  const root = new THREE.Group();
  const body = new THREE.Group(); // bobs while walking
  root.add(body);

  // legs: hip -> thigh, knee -> shin, ankle -> boot
  const legs = [];
  const knees = [];
  const ankles = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.12, 0.8, 0);
    hip.add(mesh(new THREE.CapsuleGeometry(0.09, 0.22, 4, 8), mats.pants, 0, -0.18, 0));
    const knee = new THREE.Group();
    knee.position.y = -0.37;
    hip.add(knee);
    knee.add(mesh(new THREE.SphereGeometry(0.088, 8, 6), mats.pants));
    knee.add(mesh(new THREE.CapsuleGeometry(0.084, 0.2, 4, 8), mats.pants, 0, -0.17, 0));
    const ankle = new THREE.Group();
    ankle.position.y = -0.37;
    knee.add(ankle);
    ankle.add(mesh(new THREE.BoxGeometry(0.17, 0.13, 0.27), mats.boots, 0, 0, 0.04));
    body.add(hip);
    legs.push(hip);
    knees.push(knee);
    ankles.push(ankle);
  }

  // torso
  const torso = new THREE.Group();
  torso.position.y = 0.86;
  body.add(torso);
  const chest = mesh(new THREE.CapsuleGeometry(0.235, 0.3, 4, 12), mats.vest, 0, 0.3, 0);
  chest.scale.set(1, 1, 0.85);
  torso.add(chest);
  const belt = mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.07, 12), mats.boots, 0, 0.08, 0);
  belt.scale.z = 0.85;
  torso.add(belt);
  // shirt peeking out at the front, vest pockets
  const placket = mesh(new THREE.BoxGeometry(0.1, 0.36, 0.05), mats.shirt, 0, 0.36, 0.19);
  torso.add(placket);
  for (const sx of [-1, 1]) torso.add(mesh(new THREE.BoxGeometry(0.11, 0.1, 0.04), mats.band, sx * 0.12, 0.3, 0.19));
  const collar = mesh(new THREE.TorusGeometry(0.11, 0.04, 6, 12), mats.shirt, 0, 0.6, 0);
  collar.rotation.x = Math.PI / 2;
  torso.add(collar);

  // head
  const neck = new THREE.Group();
  neck.position.y = 0.66;
  torso.add(neck);
  const head = new THREE.Group();
  head.position.y = 0.14;
  neck.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.2, 16, 12), mats.skin));
  head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), mats.skin, 0, -0.01, 0.2));
  const eyes = [];
  for (const sx of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.026, 8, 6), mats.eye, sx * 0.075, 0.035, 0.18);
    eye.scale.y = 1.3;
    eye.userData.noOutline = true;
    head.add(eye);
    eyes.push(eye);
    const cheek = mesh(new THREE.SphereGeometry(0.035, 8, 6), mats.cheek, sx * 0.12, -0.04, 0.155);
    cheek.scale.set(1, 0.6, 0.4);
    cheek.userData.noOutline = true;
    head.add(cheek);
    head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), mats.skin, sx * 0.195, 0, 0));
  }
  const hair = mesh(new THREE.SphereGeometry(0.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.hair, 0, 0.0, -0.02);
  hair.rotation.x = -0.5;
  head.add(hair);
  if (L.beard) {
    const beard = mesh(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), toon(L.beard), 0, -0.04, 0.05);
    head.add(beard);
    const stache = mesh(new THREE.CapsuleGeometry(0.03, 0.1, 3, 6), toon(L.beard), 0, -0.06, 0.19);
    stache.rotation.z = Math.PI / 2;
    head.add(stache);
  }
  if (L.hat === 'bucket') {
    head.add(mesh(new THREE.CylinderGeometry(0.17, 0.205, 0.15, 14), mats.hat, 0, 0.15, 0));
    head.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.025, 18), mats.hat, 0, 0.085, 0));
    head.add(mesh(new THREE.CylinderGeometry(0.206, 0.206, 0.04, 14), mats.band, 0, 0.1, 0));
    // a little lure pinned to the hat band
    const pin = mesh(new THREE.SphereGeometry(0.025, 6, 4), toon('#ff8a3d'), 0.14, 0.12, 0.13);
    head.add(pin);
  } else if (L.hat === 'captain') {
    head.add(mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.12, 16), mats.hat, 0, 0.17, -0.01));
    head.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16), mats.band, 0, 0.115, -0.01));
    const visor = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12, 1, false, -Math.PI / 2, Math.PI), mats.band, 0, 0.09, 0.1);
    visor.rotation.x = 0.15;
    head.add(visor);
    head.add(mesh(new THREE.SphereGeometry(0.03, 6, 4), toon('#f2b134'), 0, 0.15, 0.2));
  } else if (L.hat === 'cap') {
    head.add(mesh(new THREE.SphereGeometry(0.21, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.hat, 0, 0.04, 0));
    const brim = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 12, 1, false, -Math.PI / 2, Math.PI), mats.band, 0, 0.05, 0.12);
    head.add(brim);
  }

  // arms
  const arms = [];
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.3, 0.5, 0);
    torso.add(shoulder);
    shoulder.add(mesh(new THREE.SphereGeometry(0.08, 8, 6), mats.shirt));
    shoulder.add(mesh(new THREE.CapsuleGeometry(0.068, 0.2, 4, 8), mats.shirt, 0, -0.15, 0));
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    elbow.add(mesh(new THREE.CapsuleGeometry(0.062, 0.18, 4, 8), mats.shirt, 0, -0.12, 0));
    const hand = new THREE.Group();
    hand.position.y = -0.27;
    elbow.add(hand);
    hand.add(mesh(new THREE.SphereGeometry(0.072, 10, 8), mats.skin));
    arms.push({ shoulder, elbow, hand });
  }

  addOutlines(root, 0.013);
  let blinkIn = 2 + Math.random() * 3;
  let blinkT = 0;

  // pose = target joint angles, blended every frame
  const pose = {
    lShoulderX: 0, lShoulderZ: 0.08, lElbowX: -0.15,
    rShoulderX: 0, rShoulderZ: -0.08, rElbowX: -0.15,
    lLegX: 0, rLegX: 0, lKneeX: 0, rKneeX: 0, lAnkleX: 0, rAnkleX: 0, spineX: 0, spineY: 0, headX: 0, headY: 0, bodyY: 0,
  };
  const cur = { ...pose };

  return {
    root,
    body,
    torso,
    head,
    arms: { left: arms[0], right: arms[1] },
    legs,
    knees,
    ankles,
    pose,
    // Blend current joints toward pose. speed is a damping rate.
    apply(dt, speed = 12) {
      for (const k in pose) cur[k] = damp(cur[k], pose[k], speed, dt);
      blinkIn -= dt;
      if (blinkIn <= 0) {
        blinkT = 0.13;
        blinkIn = 2.2 + Math.random() * 3.5;
      }
      blinkT = Math.max(0, blinkT - dt);
      eyes.forEach((e) => (e.scale.y = blinkT > 0 ? 0.15 : 1.3));
      arms[0].shoulder.rotation.set(cur.lShoulderX, 0, cur.lShoulderZ);
      arms[0].elbow.rotation.x = cur.lElbowX;
      arms[1].shoulder.rotation.set(cur.rShoulderX, 0, cur.rShoulderZ);
      arms[1].elbow.rotation.x = cur.rElbowX;
      legs[0].rotation.x = cur.lLegX;
      legs[1].rotation.x = cur.rLegX;
      knees[0].rotation.x = cur.lKneeX;
      knees[1].rotation.x = cur.rKneeX;
      ankles[0].rotation.x = cur.lAnkleX;
      ankles[1].rotation.x = cur.rAnkleX;
      torso.rotation.set(cur.spineX, cur.spineY, 0);
      head.rotation.set(cur.headX, cur.headY, 0);
      body.position.y = cur.bodyY;
    },
    snap() {
      Object.assign(cur, pose);
    },
    // Put hand i (0 = the arm at -x, 1 = +x) on a world point, blended in by w.
    // Exact for the rig: shoulder rotates X then Z, the elbow bends about X.
    // With memo (an object the caller keeps, emptied when it stops reaching),
    // each joint turns at most maxStep radians from the last call, so a target
    // passing near the shoulder can't snap the arm round in one frame.
    reach(i, target, w = 1, memo = null, maxStep = 0.12) {
      const a = arms[i], pre = i ? 'r' : 'l';
      torso.updateWorldMatrix(true, false);
      const v = torso.worldToLocal(_ik.copy(target)).sub(a.shoulder.position);
      const U = 0.3, F = 0.27;
      const d = Math.min(U + F - 0.002, Math.max(0.1, v.length()));
      v.setLength(d);
      const e = Math.acos(Math.min(1, Math.max(-1, (U * U + F * F - d * d) / (2 * U * F)))) - Math.PI;
      const hy = -U - F * Math.cos(e), hz = -F * Math.sin(e);
      const R = Math.hypot(v.y, v.z), del = Math.atan2(v.y, v.z);
      const c = Math.acos(Math.min(1, Math.max(-1, hz / R)));
      // two ways to swing the shoulder: the one nearer arms-forward, or, while
      // tracking a moving target (memo), the one nearer last frame's answer so
      // the arm never flips from one to the other mid-reach
      const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
      const s1 = wrap(c - del), s2 = wrap(-c - del);
      const ref = memo && memo[pre + 'ShoulderX'] !== undefined ? memo[pre + 'ShoulderX'] : -1;
      const sx = Math.abs(wrap(s1 - ref)) < Math.abs(wrap(s2 - ref)) ? s1 : s2;
      const wy = v.y * Math.cos(sx) + v.z * Math.sin(sx);
      const sz = Math.atan2(-v.x / hy, wy / hy);
      cur[pre + 'ShoulderX'] += (sx - cur[pre + 'ShoulderX']) * w;
      cur[pre + 'ShoulderZ'] += (sz - cur[pre + 'ShoulderZ']) * w;
      cur[pre + 'ElbowX'] += (e - cur[pre + 'ElbowX']) * w;
      if (memo) {
        for (const k of ['ShoulderX', 'ShoulderZ', 'ElbowX']) {
          const key = pre + k;
          if (memo[key] !== undefined) cur[key] = memo[key] + Math.max(-maxStep, Math.min(maxStep, cur[key] - memo[key]));
          memo[key] = cur[key];
        }
      }
      a.shoulder.rotation.set(cur[pre + 'ShoulderX'], 0, cur[pre + 'ShoulderZ']);
      a.elbow.rotation.x = cur[pre + 'ElbowX'];
    },
  };
}
