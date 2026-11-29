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
