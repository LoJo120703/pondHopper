import * as THREE from 'three';
import { createTerrain } from './terrain.js';
import { createWater } from './water.js';
import { createSky, createClouds } from './sky.js';
import { createProps } from './props.js';
import { createDock, createShack } from './dock.js';
import { createParticles } from './particles.js';
import { createAmbient, HOTSPOTS } from './ambient.js';
import { createCharacter } from '../actors/character.js';
import { DOCK, PLATFORM, SHACK } from './layout.js';
import { heightAt } from './terrain.js';
import { damp } from '../util/noise.js';
import { sampleDay, lightDirAt } from './daycycle.js';

// Golden late-afternoon palette.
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

export function createWorld(scene) {
  const sunDir = new THREE.Vector3(-0.72, 0.5, -0.48).normalize();

  scene.background = new THREE.Color(PALETTE.horizon);
  scene.fog = new THREE.Fog(PALETTE.fog, 70, 330);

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

  scene.add(createTerrain());
  const water = createWater(PALETTE, sunDir);
  scene.add(water.mesh);
  // painted dock shadow on the water (the water shader doesn't sample shadow maps)
  water.setHoles(HOTSPOTS);
  const dockShadowRects = [
    { minX: -DOCK.width / 2, maxX: DOCK.width / 2, minZ: DOCK.zEnd, maxZ: DOCK.zLand },
    { minX: -PLATFORM.width / 2, maxX: PLATFORM.width / 2, minZ: PLATFORM.zMin, maxZ: PLATFORM.zMax },
  ];
  water.setShadowRects(dockShadowRects, { x: -sunDir.x / sunDir.y * 0.9, y: -sunDir.z / sunDir.y * 0.9 });

  const props = createProps();
  scene.add(props.group);
  const dock = createDock();
  scene.add(dock);
  const shack = createShack();
  scene.add(shack.group);

  // Gil the shopkeeper, behind the counter
  const gil = createCharacter({ shirt: '#4a7fb5', vest: '#e8dcc0', pants: '#5a4a3a', hat: 'cap', hatColor: '#e2574c', hatBand: '#c0392b', beard: '#e8e4dc', hair: '#d8d4cc', skin: '#e8b48c' });
  gil.root.position.copy(shack.counterLocal);
  gil.root.position.y = shack.floorY;
  gil.root.scale.setScalar(1.12);
  gil.root.rotation.y = 0;
  shack.group.add(gil.root);
  gil.pose.rShoulderX = -0.4;
  gil.pose.lShoulderX = -0.4;
  gil.pose.lElbowX = -1.2;
  gil.pose.rElbowX = -1.2;
  gil.snap();

  const particles = createParticles(scene);
  const ambient = createAmbient(scene, water, particles);
  shack.group.updateMatrixWorld(true);
  ambient.setChimney(shack.group.localToWorld(shack.chimneyLocal.clone()));

  const gilWorld = new THREE.Vector3();
  let gilWave = 0;

  return {
    shack,
    sun,
    sunDir,
    sky,
    water,
    particles,
    ambient,
    gil,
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
      water.setShadowRects(dockShadowRects, off);
      dock.userData.lamp.intensity = p.lamp;
      shack.light.intensity = 1.5 + p.lamp;
      ambient.setMoteColor(p.motes, p.stars);
      this.dayName = p.name;
      return p.exposure;
    },
    update(dt, t, camera, focus) {
      sky.position.copy(camera.position);
      clouds.update(dt);
      props.update(t);
      particles.update(dt);
      ambient.update(dt, t, focus);
      // keep the shadow frustum centred on the action
      sun.position.set(focus.x + sunDir.x * 80, focus.y + sunDir.y * 80, focus.z + sunDir.z * 80);
      sun.target.position.copy(focus);

      // Gil looks at the player when they're close, and waves
      gil.root.getWorldPosition(gilWorld);
      const dx = focus.x - gilWorld.x, dz = focus.z - gilWorld.z;
      const dist = Math.hypot(dx, dz);
      const local = Math.atan2(dx, dz) - SHACK.rotY;
      let yaw = ((local + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      yaw = Math.max(-1, Math.min(1, yaw));
      gil.pose.headY = dist < 12 ? yaw : 0;
      gil.pose.spineY = dist < 12 ? yaw * 0.3 : 0;
      if (dist < 6) gilWave = Math.min(1, gilWave + dt * 2);
      else gilWave = Math.max(0, gilWave - dt);
      gil.pose.rShoulderX = damp(gil.pose.rShoulderX, gilWave > 0.5 ? -2.7 : -0.4, 8, dt);
      gil.pose.rShoulderZ = gilWave > 0.5 ? -0.3 + Math.sin(t * 8) * 0.35 : -0.08;
      gil.pose.rElbowX = gilWave > 0.5 ? -0.3 : -1.2;
      gil.pose.bodyY = Math.sin(t * 1.6) * 0.01;
      gil.apply(dt);
    },
    groundAt: heightAt,
  };
}
