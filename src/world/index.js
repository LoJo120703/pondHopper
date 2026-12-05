import * as THREE from 'three';
import { clearColliders } from './colliders.js';
import { createWater } from './water.js';
import { createSky, createClouds } from './sky.js';
import { createParticles } from './particles.js';
import { createAmbient } from './ambient.js';
import { damp } from '../util/noise.js';
import { sampleDay, lightDirAt } from './daycycle.js';
import { AREA } from './area.js';

// Golden late-afternoon palette (the day cycle takes over every frame).
export const PALETTE = {
  skyTop: '#3f86d4',
  skyMid: '#86c0ea',
  horizon: '#ffd9ae',
  skyGround: '#c9d9b0',
  fog: '#dfe3cc',
  sun: '#fff1d2',
  sunLight: '#ffe7c2',
  hemiSky: '#cfe6ff',
  hemiGround: '#7b8f55',
  waterShallow: '#5ad2c0',
  waterMid: '#27a2b0',
  waterDeep: '#1b5f7f',
  waterSky: '#c3e4f2',
  foam: '#f6fcff',
};

// Sky, light, water and life shared by every area; the area adds its own
// terrain, props and buildings through AREA.build().
export function createWorld(scene, game) {
  const sunDir = new THREE.Vector3(-0.72, 0.5, -0.48).normalize();
  const fogFar = AREA.fogFar ?? 330;

  scene.background = new THREE.Color(PALETTE.horizon);
  scene.fog = new THREE.Fog(PALETTE.fog, fogFar * 0.22, fogFar);

  const hemi = new THREE.HemisphereLight(PALETTE.hemiSky, PALETTE.hemiGround, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(PALETTE.sunLight, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -34;
  sc.right = 34;
  sc.top = 34;
  sc.bottom = -34;
  sc.near = 1;
  sc.far = 160;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  const sky = createSky(PALETTE, sunDir);
  scene.add(sky);
  const clouds = createClouds();
  scene.add(clouds.group);

  const water = createWater(PALETTE, sunDir, { heightAt: AREA.heightAt, ...AREA.water });
  scene.add(water.mesh);
  water.setHoles(AREA.hotspots);

  clearColliders();
  const built = AREA.build(scene, game);
  // painted structure shadows on the water (the water shader doesn't sample shadow maps)
  const shadowRects = built.shadowRects || [];
  water.setShadowRects(shadowRects, { x: 0, y: 0 });

  // shopkeeper idles behind the counter
  const keeper = built.keeper.char;
  keeper.pose.rShoulderX = -0.4;
  keeper.pose.lShoulderX = -0.4;
  keeper.pose.lElbowX = -1.2;
  keeper.pose.rElbowX = -1.2;
  keeper.snap();

  const particles = createParticles(scene);
  const ambient = createAmbient(scene, water, particles);
  ambient.setChimneys(built.chimneys || []);

  const keeperWorld = new THREE.Vector3();
  let wave = 0;

  return {
    built,
    keeper,
    sun,
    sunDir,
    sky,
    water,
    particles,
    ambient,
    // Apply the time-of-day palette everywhere. Returns the exposure to use.
    setTime(dayT) {
      const p = sampleDay(dayT);
      lightDirAt(dayT, sunDir);
      scene.fog.color.copy(p.fog);
      scene.background.copy(p.horizon);
      hemi.color.copy(p.hemiSky);
      hemi.groundColor.copy(p.hemiGround);
      hemi.intensity = p.hemiI;
      sun.color.copy(p.sun);
      sun.intensity = p.sunI;
      const su = sky.material.uniforms;
      su.uTop.value.copy(p.skyTop);
      su.uMid.value.copy(p.skyMid);
      su.uHorizon.value.copy(p.horizon);
      su.uGround.value.copy(p.skyGround);
      su.uSunColor.value.copy(p.sun);
      su.uSunDir.value.copy(sunDir);
      su.uStars.value = p.stars;
      const wu = water.uniforms;
      wu.uShallow.value.copy(p.waterShallow);
      wu.uMid.value.copy(p.waterMid);
      wu.uDeep.value.copy(p.waterDeep);
      wu.uSky.value.copy(p.waterSky);
      wu.uSunColor.value.copy(p.sun).multiplyScalar(Math.min(1, p.sunI / 1.5) * 0.8 + 0.2);
      wu.uSunDir.value.copy(sunDir);
      const lift = Math.max(sunDir.y, 0.25);
      const off = { x: Math.max(-3, Math.min(3, (-sunDir.x / lift) * 0.9)), y: Math.max(-3, Math.min(3, (-sunDir.z / lift) * 0.9)) };
      water.setShadowRects(shadowRects, off);
      for (const l of built.lamps || []) l.light.intensity = l.base + p.lamp * l.scale;
      ambient.setMoteColor(p.motes, p.stars);
      this.dayName = p.name;
      this.night = p.stars;
      return p.exposure;
    },
    update(dt, t, camera, focus) {
      sky.position.copy(camera.position);
      clouds.update(dt);
      built.update(dt, t, focus, this);
      particles.update(dt);
      ambient.update(dt, t, focus);
      // keep the shadow frustum centred on the action
      sun.position.set(focus.x + sunDir.x * 80, focus.y + sunDir.y * 80, focus.z + sunDir.z * 80);
      sun.target.position.copy(focus);

      // the shopkeeper looks at the player when they're close, and waves
      keeper.root.getWorldPosition(keeperWorld);
      const dx = focus.x - keeperWorld.x, dz = focus.z - keeperWorld.z;
      const dist = Math.hypot(dx, dz);
      const local = Math.atan2(dx, dz) - built.keeper.rotY;
      let yaw = ((local + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      yaw = Math.max(-1, Math.min(1, yaw));
      keeper.pose.headY = dist < 12 ? yaw : 0;
      keeper.pose.spineY = dist < 12 ? yaw * 0.3 : 0;
      if (dist < 6) wave = Math.min(1, wave + dt * 2);
      else wave = Math.max(0, wave - dt);
      keeper.pose.rShoulderX = damp(keeper.pose.rShoulderX, wave > 0.5 ? -2.7 : -0.4, 8, dt);
      keeper.pose.rShoulderZ = wave > 0.5 ? -0.3 + Math.sin(t * 8) * 0.35 : -0.08;
      keeper.pose.rElbowX = wave > 0.5 ? -0.3 : -1.2;
      keeper.pose.bodyY = Math.sin(t * 1.6) * 0.01;
      keeper.apply(dt);
    },
  };
}
