import * as THREE from 'three';

// One clock shared by every shader that animates (water, wind, etc).
export const sharedUniforms = { uTime: { value: 0 } };

let gradientMap = null;
function getGradient() {
  if (gradientMap) return gradientMap;
  // Four soft bands: gives the cel-shaded look without going too harsh.
  const data = new Uint8Array([110, 170, 220, 255]);
  gradientMap = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

export function toon(color = 0xffffff, opts = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: getGradient(), ...opts });
}

// Sways vertices by their local height. Works for plain and instanced meshes.
export function addWind(material, strength = 0.08, speed = 1) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 windWorld = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        windWorld = instanceMatrix * windWorld;
      #endif
      windWorld = modelMatrix * windWorld;
      float windH = max(transformed.y, 0.0);
      float windT = uTime * ${speed.toFixed(3)};
      float gust = 0.6 + 0.4 * sin(windT * 0.37 + windWorld.x * 0.02);
      float sway = windH * windH * ${strength.toFixed(4)} * gust;
      transformed.x += sin(windT * 1.7 + windWorld.x * 0.35 + windWorld.z * 0.21) * sway;
      transformed.z += cos(windT * 1.3 + windWorld.x * 0.27 + windWorld.z * 0.33) * sway * 0.6;`
    );
  };
  material.customProgramCacheKey = () => `wind-${strength}-${speed}`;
  return material;
}

// Inverted-hull cartoon outline: back faces pushed out along their normals.
const outlineMats = new Map();
export function outlineMaterial(thickness = 0.012, color = '#3b2a1d') {
  const key = `${thickness}-${color}`;
  if (outlineMats.has(key)) return outlineMats.get(key);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uThickness: { value: thickness } },
    vertexShader: /* glsl */ `
      uniform float uThickness;
      void main() {
        vec3 p = position + normal * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  outlineMats.set(key, m);
  return m;
}

// Adds an outline shell to every mesh under root (skips ones flagged noOutline).
export function addOutlines(root, thickness = 0.012, color) {
  const meshes = [];
  root.traverse((o) => {
    if (o.isMesh && !o.userData.noOutline && !o.userData.isOutline) meshes.push(o);
  });
  for (const m of meshes) {
    const s = new THREE.Mesh(m.geometry, outlineMaterial(thickness, color));
    s.userData.isOutline = true;
    s.castShadow = false;
    m.add(s);
  }
}
