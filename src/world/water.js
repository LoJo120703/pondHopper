import * as THREE from 'three';
export const WATER_LEVEL = 0;
import { sharedUniforms } from './materials.js';

const MAX_DEPTH = 16;
export const MAX_RIPPLES = 24;

// Mirrors the vertex shader so floating things (bobber, boat, pads) ride the swell.
export function waveHeight(x, z, t) {
  return (
    0.045 * Math.sin(0.35 * x + 1.1 * t) +
    0.035 * Math.sin(0.29 * z - 0.9 * t + 1.3) +
    0.02 * Math.sin(0.8 * (x + z) + 1.7 * t)
  );
}

// Rivers: bake depth + current together (one lookup per texel). The flow
// texture stores the current in m/s, mapped from -4..4 into 0..1.
function bakeRiverTextures(sample, minX, minZ, size, RES) {
  const depthData = new Uint8Array(RES * RES);
  const flowData = new Uint8Array(RES * RES * 4);
  const o = { x: 0, z: 0, depth: 0 };
  for (let j = 0; j < RES; j++) {
    for (let i = 0; i < RES; i++) {
      const x = minX + ((i + 0.5) / RES) * size;
      const z = minZ + ((j + 0.5) / RES) * size;
      sample(x, z, o);
      const k = j * RES + i;
      const depth = Math.min(MAX_DEPTH, Math.max(0, o.depth));
      depthData[k] = Math.round(Math.sqrt(depth / MAX_DEPTH) * 255);
      flowData[k * 4] = Math.round(Math.max(0, Math.min(1, o.x / 8 + 0.5)) * 255);
      flowData[k * 4 + 1] = Math.round(Math.max(0, Math.min(1, o.z / 8 + 0.5)) * 255);
      flowData[k * 4 + 2] = 0;
      flowData[k * 4 + 3] = 255;
    }
  }
  const tex = (data, format) => {
    const t = new THREE.DataTexture(data, RES, RES, format, THREE.UnsignedByteType);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  };
  return { depth: tex(depthData, THREE.RedFormat), flow: tex(flowData, THREE.RGBAFormat) };
}

// bias: metres added before encoding, so ground a little above the water still
// has a (negative) depth the shader can use.
function bakeDepthTexture(heightAt, minX, minZ, size, RES, bias = 0) {
  const data = new Uint8Array(RES * RES);
  for (let j = 0; j < RES; j++) {
    for (let i = 0; i < RES; i++) {
      const x = minX + ((i + 0.5) / RES) * size;
      const z = minZ + ((j + 0.5) / RES) * size;
      const depth = Math.min(MAX_DEPTH, Math.max(0, WATER_LEVEL - heightAt(x, z) + bias));
      // sqrt encoding keeps precision in the shallows where the foam lives
      data[j * RES + i] = Math.round(Math.sqrt(depth / MAX_DEPTH) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, RES, RES, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec2 p = world.xz;
    world.y += 0.045 * sin(0.35 * p.x + 1.1 * uTime)
             + 0.035 * sin(0.29 * p.y - 0.9 * uTime + 1.3)
             + 0.02 * sin(0.8 * (p.x + p.y) + 1.7 * uTime);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uDepth;
  uniform vec2 uBoundsMin;
  uniform float uBoundsSize;
  uniform vec3 uShallow;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  uniform vec3 uSky;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec4 uRipples[MAX_RIPPLES];
  uniform vec4 uShadowRects[4];
  uniform vec2 uShadowOffset;
  uniform vec3 uHoles[5];
  // the player's boat: water isn't drawn inside its hull
  uniform vec4 uHull; // x, z, heading, length (length 0 = off)
  uniform float uHullW[9]; // half-widths from stern (0) to bow (8)
  uniform sampler2D uFlow;
  uniform float uFlowOn;
  uniform float uDepthBias;
  uniform float uFlats;
  varying vec3 vWorld;
  #include <common>
  #include <fog_pars_fragment>

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // cartoon caustics: bright webs along the edges of drifting voronoi cells
  vec2 hash22(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  float cellEdge(vec2 p, float t) {
    vec2 i = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = 0.5 + 0.45 * sin(t + 6.2831 * hash22(i + g));
        float d = length(g + o - f);
        if (d < d1) { d2 = d1; d1 = d; }
        else if (d < d2) d2 = d;
      }
    }
    return d2 - d1;
  }
  float caustic(vec2 p, float t) {
    float e = min(cellEdge(p, t), cellEdge(p * 1.35 + 4.0, t * 1.25 + 2.0));
    return 1.0 - smoothstep(0.015, 0.085, e);
  }
  float surf(vec2 p, float t) {
    return vnoise(p * 0.55 + vec2(t * 0.08, t * 0.05)) * 0.6
         + vnoise(p * 1.4 - vec2(t * 0.06, -t * 0.11)) * 0.3
         + vnoise(p * 3.1 + vec2(t * 0.17, t * 0.13)) * 0.1;
  }

  // flowing water: two copies of the surface slide along the current and
  // cross-fade, so the pattern drifts downstream without stretching forever
  vec2 gFlow;
  float gPh0, gPh1, gW;
  float surfAt(vec2 p, float t) {
    if (uFlowOn < 0.5) return surf(p, t);
    vec2 o0 = gFlow * gPh0 * 3.0, o1 = gFlow * gPh1 * 3.0;
    return mix(surf(p - o0, t), surf(p - o1 + 17.3, t), gW);
  }

  void main() {
    vec2 p = vWorld.xz;
    if (uHull.w > 0.0) {
      vec2 d = p - uHull.xy;
      vec2 fwd = vec2(sin(uHull.z), cos(uHull.z));
      float ht = dot(d, fwd) / uHull.w + 0.5;
      if (ht > 0.0 && ht < 1.0) {
        float fi = ht * 8.0;
        int i0 = int(floor(fi));
        float hw = 0.0;
        for (int k = 0; k < 8; k++) {
          if (k == i0) hw = mix(uHullW[k], uHullW[k + 1], fi - float(k));
        }
        if (abs(d.x * fwd.y - d.y * fwd.x) < hw) discard;
      }
    }
    float t = uTime;
    vec2 uv = (p - uBoundsMin) / uBoundsSize;
    float enc = texture2D(uDepth, uv).r;
    float depth = max(0.0, enc * enc * 16.0 - uDepthBias);
    gFlow = uFlowOn > 0.5 ? (texture2D(uFlow, uv).rg * 2.0 - 1.0) * 4.0 : vec2(0.0);
    float spd = length(gFlow);
    gPh0 = fract(t / 3.0);
    gPh1 = fract(t / 3.0 + 0.5);
    gW = abs(gPh0 * 2.0 - 1.0);

    float e = 0.12;
    float h0 = surfAt(p, t);
    float hx = surfAt(p + vec2(e, 0.0), t);
    float hz = surfAt(p + vec2(0.0, e), t);
    // fast water is choppier
    float chop = 0.35 + min(spd, 3.5) * 0.12;
    vec3 N = normalize(vec3((h0 - hx) / e * chop, 1.0, (h0 - hz) / e * chop));

    float ringGlow = 0.0;
    for (int i = 0; i < MAX_RIPPLES; i++) {
      vec4 r = uRipples[i];
      float age = t - r.z;
      if (r.w <= 0.0 || age < 0.0 || age > 3.2) continue;
      vec2 dv = p - r.xy;
      float dist = length(dv);
      float rad = 0.15 + age * (0.9 + 0.6 * r.w);
      float fade = 1.0 - age / 3.2;
      fade *= fade;
      float ring = smoothstep(0.13, 0.0, abs(dist - rad)) + 0.6 * smoothstep(0.09, 0.0, abs(dist - rad * 0.6));
      ringGlow += ring * fade * min(r.w, 1.5);
      N.xz += (dv / max(dist, 0.001)) * ring * fade * 0.35 * r.w;
    }
    N = normalize(N);

    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    vec3 base = mix(uShallow, uMid, smoothstep(0.1, 1.8, depth));
    base = mix(base, uDeep, smoothstep(1.8, 7.0, depth));
    vec3 col = mix(base, uSky, clamp(fres * 1.15, 0.0, 0.7));

    float cMask = 1.0 - smoothstep(0.2, 2.4, depth);
    if (cMask > 0.01) col += vec3(0.75, 0.95, 0.9) * caustic(p * 0.8 + vec2(h0, hx) * 0.9, t * 0.7) * cMask * 0.17 * min(1.0, length(uSunColor) * 0.65);

    // deep holes (fishing hotspots) read as darker, richer water
    for (int i = 0; i < 5; i++) {
      float hd = length(p - uHoles[i].xy) / uHoles[i].z;
      col = mix(col, uDeep * 0.75, (1.0 - smoothstep(0.3, 1.2, hd)) * 0.6);
    }

    // soft lighter drifting patches
    float patchN = surf(p * 0.45 + 7.0, t * 0.5);
    col = mix(col, col * 1.1 + 0.025, smoothstep(0.6, 0.7, patchN) * 0.4);

    // sun glints, hard-edged for the cartoon look
    vec3 H = normalize(normalize(uSunDir) + V);
    float spec = pow(clamp(dot(N, H), 0.0, 1.0), 700.0);
    col += uSunColor * (smoothstep(0.62, 0.72, spec) * 1.0 + spec * 0.3);

    // painted shadow of the dock, offset away from the sun
    vec2 sp = p - uShadowOffset;
    float sh = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 rc = uShadowRects[i];
      if (rc.z > rc.x) {
        vec2 inside = smoothstep(rc.xy - 0.15, rc.xy + 0.15, sp) * (1.0 - smoothstep(rc.zw - 0.15, rc.zw + 0.15, sp));
        sh = max(sh, inside.x * inside.y);
      }
    }
    col *= 1.0 - sh * 0.3;

    // shoreline foam + a lapping band just offshore
    float fn = vnoise(p * 1.8 + vec2(t * 0.25, -t * 0.2));
    float shoreFoam = 1.0 - smoothstep(0.07 + fn * 0.1, 0.1 + fn * 0.1, depth);
    float wave = 0.28 + 0.09 * sin(t * 1.2 + fn * 5.0);
    float band = (1.0 - smoothstep(0.025, 0.05, abs(depth - wave))) * step(0.42, fn);
    // rivers have long knee-deep bars, where a lapping band would blotch everything
    // (so do the wide tidal flats)
    float foam = max(shoreFoam, band * 0.8 * (1.0 - 0.75 * max(uFlowOn, uFlats)));
    if (uFlowOn > 0.5 && spd > 0.6) {
      // white streaks stretched along the current, and churn over shallow rocks
      vec2 dir = gFlow / spd;
      vec2 perp = vec2(-dir.y, dir.x);
      float along = dot(p, dir), across = dot(p, perp);
      float streak = vnoise(vec2(along * 0.3 - t * spd * 0.3, across * 2.4));
      foam = max(foam, smoothstep(0.58, 0.78, streak) * smoothstep(1.2, 2.8, spd) * 0.9);
      float churn = vnoise(p * 1.7 - gFlow * t * 0.45);
      foam = max(foam, smoothstep(0.55, 0.75, churn) * smoothstep(1.0, 0.35, depth) * smoothstep(1.0, 2.4, spd));
      // soft seams where slow and fast water meet
      foam = max(foam, smoothstep(0.62, 0.7, vnoise(vec2(along * 0.12 - t * spd * 0.12, across * 0.9))) * smoothstep(0.6, 1.4, spd) * 0.35);
    }
    foam = max(foam, smoothstep(0.5, 0.7, ringGlow) * 0.85);
    col = mix(col, uFoam, foam);

    float alpha = mix(0.62, 0.97, smoothstep(0.05, 2.4, depth));
    alpha = max(alpha, foam);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

// bounds: { heightAt, minX, minZ, size, res, segments } — the square the water covers
export function createWater(palette, sunDir, bounds) {
  const { heightAt, minX, minZ, size, res = 256, segments = 220 } = bounds;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  geo.translate(minX + size / 2, 0, minZ + size / 2);
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uDepth: { value: null },
      uBoundsMin: { value: new THREE.Vector2(minX, minZ) },
      uBoundsSize: { value: size },
      uShallow: { value: new THREE.Color(palette.waterShallow) },
      uMid: { value: new THREE.Color(palette.waterMid) },
      uDeep: { value: new THREE.Color(palette.waterDeep) },
      uFoam: { value: new THREE.Color(palette.foam) },
      uSky: { value: new THREE.Color(palette.waterSky) },
      uSunColor: { value: new THREE.Color(palette.sun) },
      uSunDir: { value: sunDir.clone() },
      uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) },
      uShadowRects: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uShadowOffset: { value: new THREE.Vector2(0, 0) },
      uHoles: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3(0, 0, 0.001)) },
      uHull: { value: new THREE.Vector4(0, 0, 0, 0) },
      uHullW: { value: new Array(9).fill(0) },
      uFlow: { value: null },
      uFlowOn: { value: 0 },
      uDepthBias: { value: bounds.depthBias || 0 },
      uFlats: { value: bounds.depthBias ? 1 : 0 },
    },
  ]);
  uniforms.uTime = sharedUniforms.uTime;
  if (bounds.sample) {
    const baked = bakeRiverTextures(bounds.sample, minX, minZ, size, res);
    uniforms.uDepth.value = baked.depth;
    uniforms.uFlow.value = baked.flow;
    uniforms.uFlowOn.value = 1;
  } else {
    uniforms.uDepth.value = bakeDepthTexture(heightAt, minX, minZ, size, res, bounds.depthBias || 0);
    // still bind something so the sampler is valid
    uniforms.uFlow.value = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1, THREE.RGBAFormat);
    uniforms.uFlow.value.needsUpdate = true;
  }

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    defines: { MAX_RIPPLES },
    transparent: true,
    fog: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL;
  mesh.renderOrder = 1;
  mesh.name = 'water';

  let nextRipple = 0;
  return {
    mesh,
    uniforms,
    addRipple(x, z, strength = 1) {
      uniforms.uRipples.value[nextRipple].set(x, z, sharedUniforms.uTime.value, strength);
      nextRipple = (nextRipple + 1) % MAX_RIPPLES;
    },
    setShadowRects(rects, offset) {
      rects.slice(0, 4).forEach((r, i) => uniforms.uShadowRects.value[i].set(r.minX, r.minZ, r.maxX, r.maxZ));
      uniforms.uShadowOffset.value.set(offset.x, offset.y);
    },
    // hull = { x, z, heading, L, widths: 9 half-widths stern->bow } or null
    setHull(hull) {
      if (!hull) {
        uniforms.uHull.value.w = 0;
        return;
      }
      uniforms.uHull.value.set(hull.x, hull.z, hull.heading, hull.L);
      if (hull.widths) for (let i = 0; i < 9; i++) uniforms.uHullW.value[i] = hull.widths[i];
    },
    setHoles(list) {
      list.slice(0, 5).forEach((h, i) => uniforms.uHoles.value[i].set(h.x, h.z, h.r * 1.3));
    },
    setPalette(p) {
      uniforms.uShallow.value.set(p.waterShallow);
      uniforms.uMid.value.set(p.waterMid);
      uniforms.uDeep.value.set(p.waterDeep);
      uniforms.uSky.value.set(p.waterSky);
      uniforms.uSunColor.value.set(p.sun);
    },
  };
}
