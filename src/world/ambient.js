import * as THREE from 'three';
import { toon } from './materials.js';
import { waveHeight } from './water.js';
import { createFishMesh, animateFish, createFishShadow } from '../fishing/fishModel.js';
import { AREA } from './area.js';

// shadows / jumps come from the current area's open water
const randomWaterPoint = (minOut, maxOut, near) => AREA.waterPoint(minOut, maxOut, near);

function createBird() {
  const g = new THREE.Group();
  const mat = toon('#3b3f4a');
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.35, 3, 6), mat);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const wings = [];
  for (const sx of [-1, 1]) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.15, sx * 0.9, 0, -0.05, 0, 0, -0.2], 3));
    wg.computeVertexNormals();
    const w = new THREE.Mesh(wg, toon('#4a4f5c', { side: THREE.DoubleSide }));
    g.add(w);
    wings.push(w);
  }
  g.userData.wings = wings;
  return g;
}

function createDragonfly() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.22, 2, 5), toon('#2fb5a8'));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const wingMat = new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const wings = [];
  for (const sx of [-1, 1]) {
    for (const off of [0.04, -0.03]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.05), wingMat);
      w.position.set(sx * 0.1, 0.01, off);
      w.rotation.x = -Math.PI / 2;
      g.add(w);
      wings.push(w);
    }
  }
  g.userData.wings = wings;
  return g;
}

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,250,220,0.6)');
  grd.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Pollen / dust motes drifting in the warm light around the player.
function createMotes() {
  const N = 260;
  const R = 22;
  const pos = new Float32Array(N * 3);
  const seeds = [];
  for (let i = 0; i < N; i++) {
    seeds.push({ x: (Math.random() - 0.5) * 2 * R, y: 0.3 + Math.random() * 4.5, z: (Math.random() - 0.5) * 2 * R, p: Math.random() * 100, s: 0.2 + Math.random() * 0.5 });
  }
  const geo = new THREE.BufferGeometry();
  const col = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // additive blending, so a darker vertex colour = a fainter mote
  const mat = new THREE.PointsMaterial({ size: 0.09, vertexColors: true, map: softDot(), color: '#fff3c4', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  return {
    points,
    setColor(c, night) {
      mat.color.copy(c);
      mat.size = 0.09 + night * 0.07;
      mat.opacity = 0.85 + night * 0.15;
    },
    update(t, focus) {
      for (let i = 0; i < N; i++) {
        const s = seeds[i];
        // wrap motes around the player so there are always some nearby
        let x = s.x + Math.sin(t * 0.13 * s.s + s.p) * 2.2 + t * 0.25 * s.s;
        let z = s.z + Math.cos(t * 0.11 * s.s + s.p * 1.3) * 2.2;
        x = ((((x - focus.x) % (2 * R)) + 3 * R) % (2 * R)) - R + focus.x;
        z = ((((z - focus.z) % (2 * R)) + 3 * R) % (2 * R)) - R + focus.z;
        pos[i * 3] = x;
        pos[i * 3 + 1] = s.y + focus.y + Math.sin(t * 0.4 * s.s + s.p) * 0.4;
        pos[i * 3 + 2] = z;
        // motes (fireflies at night) hang around the shore, not out over open water
        const out = AREA.shoreDistance(x, z);
        const fade = out < 2 ? 1 : out > 9 ? 0 : 1 - (out - 2) / 7;
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = fade;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}

export function createAmbient(scene, water, particles) {
  const group = new THREE.Group();
  scene.add(group);
  const motes = createMotes();
  group.add(motes.points);

  // birds circling high over the pond
  const birds = [];
  for (let i = 0; i < 6; i++) {
    const b = createBird();
    b.userData.r = 30 + Math.random() * 25;
    b.userData.h = 22 + Math.random() * 14;
    b.userData.a = Math.random() * Math.PI * 2;
    b.userData.s = 0.09 + Math.random() * 0.05;
    const bc = AREA.birdCenter;
    b.userData.cx = bc.x + (Math.random() - 0.5) * bc.r;
    b.userData.cz = bc.z + (Math.random() - 0.5) * bc.r;
    b.scale.setScalar(1.2);
    group.add(b);
    birds.push(b);
  }

  // dragonflies near the reeds by the dock
  const flies = [];
  for (let i = 0; i < 4; i++) {
    const f = createDragonfly();
    f.userData.home = AREA.dragonflyHomes[i % AREA.dragonflyHomes.length].clone();
    f.userData.target = f.userData.home.clone();
    f.userData.wait = Math.random() * 2;
    f.position.copy(f.userData.home);
    group.add(f);
    flies.push(f);
  }

  // wandering fish shadows in the shallows
  const shadows = [];
  for (let i = 0; i < 7; i++) {
    const s = createFishShadow(0.5 + Math.random() * 0.5);
    const p = randomWaterPoint(3, 30);
    s.position.set(p.x, 0.03, p.z);
    s.userData = { target: randomWaterPoint(3, 30), speed: 0.4 + Math.random() * 0.5, heading: 0, opacity: 0 };
    group.add(s);
    shadows.push(s);
  }

  // occasional jumping fish
  const jumpers = AREA.fish.filter((f) => f.rarity === 'common' || f.rarity === 'uncommon').slice(0, 5).map((sp) => {
    const m = createFishMesh(sp);
    m.visible = false;
    group.add(m);
    return m;
  });
  let jumpTimer = 4;
  let jump = null;

  let smokeTimer = 0;
  // Hotspot bubbles that swell and pop (the dark deep-hole tint is in the water shader).
  const BUBBLES = 36;
  const bubbleMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#e8fbff', transparent: true, opacity: 0.85 }),
    BUBBLES,
  );
  bubbleMesh.frustumCulled = false;
  bubbleMesh.renderOrder = 3;
  group.add(bubbleMesh);
  const bubbles = Array.from({ length: BUBBLES }, () => ({ life: 0, age: 1, x: 0, z: 0, s: 0 }));
  const _bm = new THREE.Matrix4();
  let bubbleTimer = 0;
  let chimneys = [];

  return {
    group,
    setMoteColor(c, night) {
      motes.setColor(c, night);
    },
    setChimneys(list) {
      chimneys = list;
    },
    // keepAway: point to steer shadows away from (e.g. the bobber when not biting)
    update(dt, t, focus) {
      if (focus) motes.update(t, focus);
      birds.forEach((b) => {
        const u = b.userData;
        u.a += dt * u.s;
        const x = u.cx + Math.cos(u.a) * u.r, z = u.cz + Math.sin(u.a) * u.r;
        b.position.set(x, u.h + Math.sin(t * 0.5 + u.r) * 1.5, z);
        b.rotation.y = -u.a;
        b.rotation.z = 0.25;
        const flap = Math.sin(t * 9 + u.r) * 0.6 * (Math.sin(t * 0.7 + u.r) > -0.2 ? 1 : 0.1);
        u.wings[0].rotation.z = flap;
        u.wings[1].rotation.z = -flap;
      });

      flies.forEach((f) => {
        const u = f.userData;
        u.wait -= dt;
        if (u.wait <= 0) {
          u.wait = 0.6 + Math.random() * 2.2;
          u.target.set(u.home.x + (Math.random() - 0.5) * 5, 0.4 + Math.random() * 1.2, u.home.z + (Math.random() - 0.5) * 4);
        }
        const dx = u.target.x - f.position.x, dz = u.target.z - f.position.z;
        f.position.lerp(u.target, 1 - Math.exp(-dt * 4));
        if (Math.abs(dx) + Math.abs(dz) > 0.05) f.rotation.y = Math.atan2(dx, dz);
        f.position.y += Math.sin(t * 7 + u.home.x) * 0.003;
        u.wings.forEach((w, i) => (w.rotation.y = Math.sin(t * 60 + i) * 0.4));
      });

      shadows.forEach((s) => {
        const u = s.userData;
        const dx = u.target.x - s.position.x, dz = u.target.z - s.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 1) u.target = randomWaterPoint(3, 30);
        const want = Math.atan2(dx, dz);
        let diff = ((want - u.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        u.heading += diff * Math.min(1, dt * 1.5);
        const sp = u.speed * (0.7 + 0.3 * Math.sin(t * 2 + u.speed * 10));
        s.position.x += Math.sin(u.heading) * sp * dt;
        s.position.z += Math.cos(u.heading) * sp * dt;
        s.position.y = waveHeight(s.position.x, s.position.z, t) + 0.015;
        s.rotation.y = u.heading + Math.sin(t * 6 + u.speed * 20) * 0.12;
        // only show when close enough to read, fade by depth
        const camD = focus ? Math.hypot(s.position.x - focus.x, s.position.z - focus.z) : 0;
        const vis = camD < 35 && AREA.waterDepthAt(s.position.x, s.position.z) > 0.4 ? 0.28 : 0;
        u.opacity += (vis - u.opacity) * Math.min(1, dt * 2);
        s.material.opacity = u.opacity;
      });

      jumpTimer -= dt;
      if (!jump && jumpTimer <= 0 && focus) {
        jumpTimer = 5 + Math.random() * 9;
        const p = randomWaterPoint(6, 40, focus);
        const fish = jumpers[Math.floor(Math.random() * jumpers.length)];
        jump = { fish, x: p.x, z: p.z, t: 0, dir: Math.random() * Math.PI * 2, h: 0.6 + Math.random() * 0.5 };
        fish.visible = true;
        particles.splash(p.x, p.z, 0.5);
        water.addRipple(p.x, p.z, 0.8);
      }
      if (jump) {
        jump.t += dt;
        const T = 0.75;
        const k = jump.t / T;
        const f = jump.fish;
        const fx = Math.sin(jump.dir), fz = Math.cos(jump.dir);
        f.position.set(jump.x + fx * k * 1.2, Math.sin(k * Math.PI) * jump.h - 0.1, jump.z + fz * k * 1.2);
        f.rotation.set(-Math.cos(k * Math.PI) * 1.1, jump.dir, 0);
        animateFish(f, t, 1, 0.5);
        if (k >= 1) {
          particles.splash(f.position.x, f.position.z, 0.6);
          water.addRipple(f.position.x, f.position.z, 1);
          f.visible = false;
          jump = null;
        }
      }

      if (chimneys.length) {
        smokeTimer -= dt;
        if (smokeTimer <= 0) {
          smokeTimer = (0.55 + Math.random() * 0.4) / chimneys.length;
          const c = chimneys[Math.floor(Math.random() * chimneys.length)];
          particles.puff(c.x, c.y, c.z);
        }
      }

      bubbleTimer -= dt;
      if (bubbleTimer <= 0) {
        bubbleTimer = 0.12;
        const h = AREA.hotspots[Math.floor(Math.random() * AREA.hotspots.length)];
        const b = bubbles.find((q) => q.age >= q.life);
        if (b) {
          const ang = Math.random() * Math.PI * 2, r = Math.random() * h.r * 0.55;
          Object.assign(b, { x: h.x + Math.cos(ang) * r, z: h.z + Math.sin(ang) * r, age: 0, life: 0.8 + Math.random() * 1.2, s: 0.07 + Math.random() * 0.11 });
        }
      }
      bubbles.forEach((b, i) => {
        if (b.age < b.life) {
          b.age += dt;
          const k = b.age / b.life;
          if (b.age >= b.life) {
            particles.drip(b.x, 0.05, b.z, 2);
            if (Math.random() < 0.3) water.addRipple(b.x, b.z, 0.3);
          }
          const s = b.age < b.life ? b.s * Math.min(1, k * 4) * (1 + k * 0.3) : 0;
          _bm.makeScale(s, s * 0.8, s).setPosition(b.x, waveHeight(b.x, b.z, t), b.z);
        } else _bm.makeScale(0, 0, 0);
        bubbleMesh.setMatrixAt(i, _bm);
      });
      bubbleMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
