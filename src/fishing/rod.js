import * as THREE from 'three';
import { toon } from '../world/materials.js';

const SEGMENTS = 9;
const ROD_LENGTH = 2.3;

// A rod made of a chain of segments so it can bend under tension.
export function createRod() {
  const root = new THREE.Group();
  const segLen = ROD_LENGTH / SEGMENTS;
  const blankMat = toon('#8a6a44');
  const corkMat = toon('#c9a06a');
  const segs = [];
  let parent = root;
  for (let i = 0; i < SEGMENTS; i++) {
    const g = new THREE.Group();
    g.position.y = i === 0 ? 0 : segLen;
    const r0 = 0.026 - (i / SEGMENTS) * 0.019;
    const r1 = 0.026 - ((i + 1) / SEGMENTS) * 0.019;
    const geo = new THREE.CylinderGeometry(r1, r0, segLen, 6);
    geo.translate(0, segLen / 2, 0);
    const m = new THREE.Mesh(geo, i === 0 ? corkMat : blankMat);
    m.castShadow = true;
    g.add(m);
    if (i > 1 && i % 2 === 0) {
      const guide = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 4, 8), toon('#d8dde2'));
      guide.position.set(0, segLen * 0.5, 0.025);
      g.add(guide);
    }
    parent.add(g);
    segs.push(g);
    parent = g;
  }
  // butt cap
  const butt = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), toon('#3a2a1e'));
  butt.position.y = -0.17;
  root.add(butt);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.3, 8), corkMat);
  handle.position.y = -0.05;
  root.add(handle);

  // reel slung under the rod near the handle
  const reel = new THREE.Group();
  reel.position.set(0, 0.2, 0.07);
  const reelMat = toon('#8f8a80');
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 14), reelMat);
  spool.rotation.z = Math.PI / 2;
  spool.castShadow = true;
  reel.add(spool);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.02), reelMat);
  foot.position.z = -0.04;
  reel.add(foot);
  const crank = new THREE.Group();
  crank.position.x = -0.045; // on the cranking hand's side, away from the rod hand
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.08), toon('#3a3a3a'));
  arm.position.z = 0.04;
  crank.add(arm);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 4), toon('#1f1f1f'));
  knob.position.set(-0.015, 0, 0.08);
  crank.add(knob);
  reel.add(crank);
  root.add(reel);

  const tip = new THREE.Object3D();
  tip.position.y = segLen;
  segs[SEGMENTS - 1].add(tip);

  return {
    root,
    tip,
    crank,
    setColors(blank, reelColor) {
      blankMat.color.set(blank);
      reelMat.color.set(reelColor);
    },
    // bend: radians spread across the rod, more at the tip
    setBend(bend, side = 0) {
      for (let i = 1; i < SEGMENTS; i++) {
        const w = (i / SEGMENTS) ** 1.6;
        segs[i].rotation.x = bend * w * 0.42;
        segs[i].rotation.z = side * w * 0.3;
      }
    },
  };
}
