import * as THREE from 'three';
import { toon } from './materials.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

// Pooled instanced blobs: water droplets, smoke puffs, sparkles.
class Pool {
  constructor(geo, mat, max, { gravity = -9, drag = 0.5, grow = 0 } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.max = max;
    this.gravity = gravity;
    this.drag = drag;
    this.grow = grow;
    this.items = [];
  }

  spawn(x, y, z, vx, vy, vz, size, life) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push({ x, y, z, vx, vy, vz, size, life, age: 0 });
  }

  update(dt, floorY = -Infinity) {
    const keep = [];
    for (const p of this.items) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy += this.gravity * dt;
      const k = Math.exp(-this.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < floorY && p.vy < 0) continue;
      keep.push(p);
    }
    this.items = keep;
    keep.forEach((p, i) => {
      const t = p.age / p.life;
      const s = p.size * (this.grow ? 1 + t * this.grow : 1 - t * t) * Math.min(1, p.age * 30);
      _p.set(p.x, p.y, p.z);
      _s.set(s, s, s);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
    });
    this.mesh.count = keep.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function createParticles(scene) {
  const drops = new Pool(new THREE.IcosahedronGeometry(1, 0), toon('#e9f8ff'), 400, { gravity: -11, drag: 0.6 });
  const smoke = new Pool(new THREE.IcosahedronGeometry(1, 1), toon('#e8e4e0', { transparent: true, opacity: 0.75 }), 60, { gravity: 0.35, drag: 0.4, grow: 2.2 });
  const sparkles = new Pool(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#fff3b0' }), 150, { gravity: -2.5, drag: 1.4 });
  scene.add(drops.mesh, smoke.mesh, sparkles.mesh);

  return {
    splash(x, z, strength = 1, y = 0.02) {
      const n = Math.round(10 + strength * 14);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (0.6 + Math.random() * 1.6) * strength;
        drops.spawn(x, y, z, Math.cos(a) * sp, (2.5 + Math.random() * 2.5) * Math.sqrt(strength), Math.sin(a) * sp, 0.035 + Math.random() * 0.04 * strength, 0.5 + Math.random() * 0.4);
      }
    },
    drip(x, y, z, n = 4) {
      for (let i = 0; i < n; i++) drops.spawn(x + (Math.random() - 0.5) * 0.2, y, z + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.6, Math.random() * 0.5, (Math.random() - 0.5) * 0.6, 0.03, 0.6);
    },
    // sideways sheet of spray thrown off a moving bow
    spray(x, z, vx, vz, strength = 1) {
      const n = Math.round(2 + strength * 4);
      for (let i = 0; i < n; i++) {
        drops.spawn(x, 0.1, z, vx * (0.6 + Math.random() * 0.6), 1.2 + Math.random() * 1.8 * strength, vz * (0.6 + Math.random() * 0.6), 0.03 + Math.random() * 0.04, 0.4 + Math.random() * 0.3);
      }
    },
    puff(x, y, z) {
      smoke.spawn(x, y, z, 0.25 + Math.random() * 0.15, 0.4, (Math.random() - 0.5) * 0.15, 0.14 + Math.random() * 0.06, 4 + Math.random());
    },
    sparkle(x, y, z, n = 20, spread = 2.5) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = Math.random() * spread;
        sparkles.spawn(x, y, z, Math.cos(a) * sp, 1.5 + Math.random() * 2.5, Math.sin(a) * sp, 0.03 + Math.random() * 0.03, 0.7 + Math.random() * 0.6);
      }
    },
    update(dt) {
      drops.update(dt, -0.05);
      smoke.update(dt);
      sparkles.update(dt);
    },
  };
}
