import * as THREE from 'three';
import { mulberry32 } from '../util/noise.js';
import { part, merge } from '../util/geo.js';
import { toon, sharedUniforms } from './materials.js';

export function createSky(palette, sunDir) {
  const geo = new THREE.SphereGeometry(800, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(palette.skyTop) },
      uMid: { value: new THREE.Color(palette.skyMid) },
      uHorizon: { value: new THREE.Color(palette.horizon) },
      uGround: { value: new THREE.Color(palette.skyGround) },
      uSunColor: { value: new THREE.Color(palette.sun) },
      uSunDir: { value: sunDir.clone() },
      uStars: { value: 0 },
      uTime: sharedUniforms.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uHorizon, uGround, uSunColor, uSunDir;
      uniform float uStars, uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.28, h));
        col = mix(col, uTop, smoothstep(0.28, 0.9, h));
        col = mix(col, uGround, smoothstep(0.0, -0.2, h));
        float sd = dot(d, normalize(uSunDir));
        col += uSunColor * (pow(max(sd, 0.0), 10.0) * 0.22 + pow(max(sd, 0.0), 90.0) * 0.45);
        col = mix(col, vec3(1.0, 0.97, 0.88) * 1.5, smoothstep(0.9982, 0.999, sd));
        if (uStars > 0.0 && h > 0.0) {
          vec2 suv = vec2(atan(d.z, d.x) * 90.0, asin(d.y) * 90.0);
          vec2 cell = floor(suv);
          float r = hash(cell);
          if (r > 0.985) {
            vec2 off = vec2(hash(cell + 7.1), hash(cell + 3.3)) - 0.5;
            float dist = length(fract(suv) - 0.5 - off * 0.6);
            float tw = 0.6 + 0.4 * sin(uTime * (1.5 + r * 3.0) + r * 50.0);
            col += vec3(0.95, 0.97, 1.0) * smoothstep(0.12, 0.0, dist) * uStars * tw * smoothstep(0.0, 0.25, h) * 1.6;
          }
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.name = 'sky';
  return mesh;
}

// Puffy low-poly cloud clusters on a slow carousel around the pond.
export function createClouds() {
  const rng = mulberry32(42);
  const group = new THREE.Group();
  const blob = new THREE.IcosahedronGeometry(1, 2);
  const mat = toon(0xffffff, { vertexColors: true, fog: false });
  for (let i = 0; i < 16; i++) {
    const parts = [];
    const n = 4 + Math.floor(rng() * 4);
    for (let k = 0; k < n; k++) {
      const s = 7 + rng() * 9;
      parts.push(part(blob, k % 3 === 0 ? '#f4f1ff' : '#ffffff', {
        x: (k - n / 2) * 8 + rng() * 5,
        y: rng() * 4 + (k > 0 && k < n - 1 ? 3 : 0),
        z: (rng() - 0.5) * 8,
        sx: s * 1.2, sy: s * 0.75, sz: s,
      }));
    }
    // flat bottom row so clouds read as cumulus rather than balls
    parts.push(part(blob, '#e9e6f5', { y: -3, sx: n * 6, sy: 3, sz: 9 }));
    const mesh = new THREE.Mesh(merge(parts), mat);
    const a = (i / 16) * Math.PI * 2 + rng() * 0.3;
    const r = 330 + rng() * 140;
    mesh.position.set(Math.cos(a) * r, 70 + rng() * 70, Math.sin(a) * r);
    mesh.lookAt(0, mesh.position.y, 0);
    mesh.scale.setScalar(0.8 + rng() * 0.6);
    group.add(mesh);
  }
  return {
    group,
    update(dt) {
      group.rotation.y += dt * 0.004;
    },
  };
}
