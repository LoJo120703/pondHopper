import * as THREE from 'three';
import { heightAt, waterDepthAt, shoreDistance, createTerrain, inBay, pointDist, channelDist, CAMP, POINT, DEEPEST } from './terrain.js';
import { walkable, pastWalkEdge, WALK_EDGE_LINE, groundY, onDeck, SPAWN, BOAT_MOOR, DOCK_SOLIDS, DECK_STEP_RECTS, SHOP_SPOT, SHACK, DOCK, PLATFORM, LANTERN, STAIRS } from './layout.js';
import { stairY } from '../../world/stairs.js';
import { createLakeProps } from './props.js';
import { createLakeDock, createCampfire, createCampProps, createStringLights, createLighthouse, createBuoys, createCabin } from './structures.js';
import { createShack } from '../../world/shack.js';
import { createCharacter } from '../../actors/character.js';
import { toon } from '../../world/materials.js';
import { waveHeight } from '../../world/water.js';
import { LAKE_FISH, FISH_BY_ID, RARITIES } from '../../data/fish.js';

const HOTSPOTS = [
  { x: -160, z: 18, r: 7 },
  { x: 72, z: -36, r: 6 },
  { x: DEEPEST.x, z: DEEPEST.z, r: 7 },
  { x: -64, z: -58, r: 6 },
  { x: 40, z: 60, r: 5 },
];

export const ZONES = {
  shallows: { name: 'Island Shallows', fish: { bluegill: 3, rockbass: 3, pickerel: 1, smallmouth: 0.5 } },
  weeds: { name: 'Weed Bay', fish: { pickerel: 3, pike: 2.2, bluegill: 1, tigermuskie: 1 } },
  rocks: { name: 'Rocky Point', fish: { rockbass: 2, smallmouth: 2.5, walleye: 1.5 } },
  open: { name: 'Open Water', fish: { cisco: 3, smallmouth: 0.6, laketrout: 1.2, pike: 0.4 } },
  channel: { name: 'Deep Channel', fish: { cisco: 1.2, laketrout: 1.6, sturgeon: 1, oldmirra: 1 } },
};

function zoneIdAt(x, z) {
  if (inBay(x, z)) return 'weeds';
  if (pointDist(x, z) < POINT.r + 30) return 'rocks';
  if (channelDist(x, z) < 22) return 'channel';
  if (Math.hypot(x - CAMP.x, z - CAMP.z) < CAMP.r + 26) return 'shallows';
  return 'open';
}

// Loons paddle around open water, dive, and pop up somewhere else.
function createLoons(count) {
  const group = new THREE.Group();
  const loons = [];
  const black = toon('#1d2226'), white = toon('#f1f1ee'), red = new THREE.MeshBasicMaterial({ color: '#c0392b' });
  for (let i = 0; i < count; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), black);
    body.scale.set(0.75, 0.55, 1.4);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.18, 3, 6), black);
    neck.position.set(0, 0.2, 0.3);
    neck.rotation.x = 0.3;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), black);
    head.position.set(0, 0.34, 0.36);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 5), black);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.33, 0.5);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), red);
    eye.position.set(0.07, 0.36, 0.42);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.015, 4, 10), white);
    collar.position.set(0, 0.24, 0.31);
    collar.rotation.x = Math.PI / 2 + 0.3;
    const spots = new THREE.Mesh(new THREE.SphereGeometry(0.285, 10, 6, 0, Math.PI * 2, 0, 1.1), toon('#3a4046'));
    spots.scale.set(0.74, 0.5, 1.2);
    spots.position.y = 0.02;
    g.add(body, neck, head, beak, eye, collar, spots);
    g.scale.setScalar(1.3);
    group.add(g);
    loons.push({ g, x: 0, z: 0, heading: Math.random() * 6, dive: 0, until: 0, speed: 0.4 + Math.random() * 0.3 });
  }
  return { group, loons };
}

function randomOpenWater(minOut = 8) {
  for (let i = 0; i < 60; i++) {
    const x = -30 + (Math.random() - 0.5) * 300, z = -40 + (Math.random() - 0.5) * 300;
    if (shoreDistance(x, z) > minOut) return { x, z };
  }
  return { x: 0, z: -40 };
}

export const lakeArea = {
  id: 'lake',
  name: 'Lake Mirren',
  boatKind: 'motor',
  fogFar: 560,

  heightAt,
  waterDepthAt,
  shoreDistance,
  walkable,
  pastWalkEdge,
  walkEdgeLine: WALK_EDGE_LINE,
  groundY,
  onDeck,
  onStairs: (x, z) => stairY(STAIRS, x, z) !== null,
  spawn: SPAWN,
  boatMoor: BOAT_MOOR,
  dockSolids: DOCK_SOLIDS,
  deckRects: DECK_STEP_RECTS,
  water: { minX: -240, minZ: -240, size: 410, res: 512, segments: 280 },
  hotspots: HOTSPOTS,
  fish: LAKE_FISH,
  birdCenter: { x: -20, z: -40, r: 140 },
  zones: ZONES,

  shop: {
    id: 'bea',
    spot: SHOP_SPOT,
    prompt: "Talk to Bea: Bea's Marina",
    lines(night, caught) {
      if (night) return ['Mind the channel buoys in the dark.', 'Walleye are up. Try the rocks.', 'Fire\'s warm if you need it, sailor.'];
      if (caught === 0) return ['Ahoy! Welcome to Lake Mirren.', 'Pike in the weeds, trout out deep!', 'Need more horsepower? I\'ve got engines.'];
      return ['Back with stories, I hope.', 'Old Mirra was spotted by the deep buoys.', 'Fuel up and fish on!', 'That boat could use a bigger motor.'];
    },
  },

  zoneAt(x, z) {
    if (shoreDistance(x, z) < -1) return null;
    const id = zoneIdAt(x, z);
    return { id, name: ZONES[id].name };
  },

  hotspotAt(x, z) {
    return HOTSPOTS.some((h) => Math.hypot(x - h.x, z - h.z) < h.r);
  },

  // Zones decide who's around; rarity, lure, hotspot and time of day weigh the odds.
  pickFish({ x, z, lure, night, dayT, rng = Math.random }) {
    const zone = ZONES[zoneIdAt(x, z)];
    const hot = this.hotspotAt(x, z);
    const depth = waterDepthAt(x, z);
    const dusk = dayT > 0.6 || dayT < 0.03;
    const entries = Object.entries(zone.fish).map(([id, w]) => {
      const sp = FISH_BY_ID[id];
      let weight = RARITIES[sp.rarity].weight * w * (lure.rarityMult?.[sp.rarity] ?? 1) * (lure.speciesMult?.[id] ?? 1);
      if (hot && sp.rarity !== 'common') weight *= 1.8;
      if (sp.nightly && dusk) weight *= 2.2;
      if ((id === 'sturgeon' || id === 'oldmirra') && night) weight *= 1.4;
      if (id === 'oldmirra' && depth < 12.5) weight = 0; // only the very deepest water
      return [sp, weight];
    });
    const total = entries.reduce((a, [, w]) => a + w, 0);
    let roll = rng() * total;
    let species = entries[0][0];
    for (const [sp, w] of entries) {
      roll -= w;
      if (roll <= 0) {
        species = sp;
        break;
      }
    }
    const t = Math.pow(rng(), 1.7);
    const lbs = species.lbs[0] + (species.lbs[1] - species.lbs[0]) * t;
    return { species, lbs: Math.round(lbs * 10) / 10, sizeT: t, hotspot: hot };
  },

  waterPoint(minOut, maxOut, near) {
    for (let i = 0; i < 40; i++) {
      const x = near ? near.x + (Math.random() - 0.5) * 60 : -30 + (Math.random() - 0.5) * 260;
      const z = near ? near.z + (Math.random() - 0.5) * 60 : -40 + (Math.random() - 0.5) * 260;
      const d = shoreDistance(x, z);
      if (d > minOut && d < maxOut) return { x, z };
    }
    return { x: 2, z: -12 };
  },

  dragonflyHomes: [
    new THREE.Vector3(-6, 0.9, 13),
    new THREE.Vector3(-9, 0.9, 15),
    new THREE.Vector3(10, 0.9, 13),
    new THREE.Vector3(12, 0.9, 16),
  ],

  titleCamera(t, camera) {
    const a = t * 0.035 + 2.2;
    camera.position.set(CAMP.x + Math.sin(a) * 38, 13 + Math.sin(t * 0.1) * 1.5, CAMP.z - 8 + Math.cos(a) * 38);
    camera.lookAt(CAMP.x + 1, 2, CAMP.z - 8);
  },

  build(scene, game) {
    scene.add(createTerrain());
    const props = createLakeProps();
    scene.add(props.group);
    scene.add(createLakeDock());
    const fire = createCampfire();
    scene.add(fire.group);
    const campProps = createCampProps();
    scene.add(campProps.group);
    const lighthouse = createLighthouse();
    scene.add(lighthouse.group);
    const buoys = createBuoys();
    scene.add(buoys.mesh);
    const cabins = [createCabin(118, 70, -2.4), createCabin(-120, -150, 0.7)];
    cabins.forEach((c) => scene.add(c.mesh));

    const shack = createShack({
      ...SHACK, groundY: heightAt(SHACK.x, SHACK.z),
      boards: ['#9fb0b4', '#93a5aa', '#aabcc0', '#8a9ca1'], roof: '#2f4a7a', roofLine: '#28406a', roofRidge: '#22375c', gable: '#aabcc0',
      awning: ['#2f6fb0', '#f4f1e8'], sign: "BEA'S MARINA", signColors: { bg: '#f4f1e8', fg: '#2f4a7a', border: '#22375c' },
      emblem: 'anchor', emblemColor: '#f2b134', chalk: ['FUEL', 'BAIT', 'ENGINES', '~ Bea'],
    });
    scene.add(shack.group);

    const keeper = createCharacter({ shirt: '#2f4a7a', vest: '#2f4a7a', pants: '#3a3a44', hat: 'captain', hatColor: '#f4f1e8', hatBand: '#1d1d22', hair: '#cfcfcf', skin: '#d9a07a', boots: '#2b2b30' });
    keeper.root.position.copy(shack.counterLocal);
    keeper.root.scale.setScalar(1.1);
    shack.group.add(keeper.root);
    shack.group.updateMatrixWorld(true);

    // bunting from the marina porch out to the dock lantern
    const porch = shack.group.localToWorld(new THREE.Vector3(-2.2, shack.floorY + 2.5, 2.6));
    const lights = createStringLights(porch, new THREE.Vector3(LANTERN.x + 0.3, heightAt(LANTERN.x, LANTERN.z) + 2.3, LANTERN.z));
    scene.add(lights.group);

    const loons = createLoons(5);
    scene.add(loons.group);
    loons.loons.forEach((l) => Object.assign(l, randomOpenWater(10)));
    let loonCall = 6;

    return {
      update(dt, t, focus, world) {
        props.update(t, focus);
        fire.update(t);
        campProps.update(t);
        buoys.update(t);
        const night = world?.night ?? 0;
        fire.light.intensity = (0.9 + night * 3.2) * (fire.light.userData.flicker || 1);
        lights.setGlow(night);
        lighthouse.setNight(night);
        lighthouse.light.intensity = night * 6;
        // loons
        loons.loons.forEach((l) => {
          if (l.dive > 0) {
            l.dive -= dt;
            l.g.visible = false;
            if (l.dive <= 0) Object.assign(l, randomOpenWater(10), { heading: Math.random() * 6 });
            return;
          }
          l.g.visible = true;
          l.heading += Math.sin(t * 0.3 + l.speed * 10) * dt * 0.3;
          const nx = l.x + Math.sin(l.heading) * l.speed * dt, nz = l.z + Math.cos(l.heading) * l.speed * dt;
          if (shoreDistance(nx, nz) > 6) {
            l.x = nx;
            l.z = nz;
          } else l.heading += Math.PI * 0.5;
          // dive when the player's boat gets close, or now and then
          const near = Math.hypot(focus.x - l.x, focus.z - l.z) < 7;
          if (near || Math.random() < dt * 0.01) {
            l.dive = 4 + Math.random() * 5;
            world?.water.addRipple(l.x, l.z, 0.8);
          }
          l.g.position.set(l.x, waveHeight(l.x, l.z, t) - 0.08, l.z);
          l.g.rotation.set(Math.sin(t * 2 + l.speed * 9) * 0.05, l.heading, Math.cos(t * 1.7 + l.speed) * 0.05);
        });
        loonCall -= dt;
        if (loonCall <= 0) {
          loonCall = 12 + Math.random() * 20;
          game?.audio.loon(night > 0.5 ? 1 : 0.6);
        }
      },
      keeper: { char: keeper, rotY: SHACK.rotY },
      lamps: [
        { light: campProps.lamp, base: 0, scale: 1 },
        { light: shack.light, base: 1.5, scale: 1 },
      ],
      obstacles: [new THREE.Box3().setFromObject(shack.group).expandByScalar(0.2)],
      shadowRects: [
        { minX: DOCK.x - DOCK.width / 2, maxX: DOCK.x + DOCK.width / 2, minZ: DOCK.zEnd, maxZ: DOCK.zLand },
        { minX: PLATFORM.x - PLATFORM.width / 2, maxX: PLATFORM.x + PLATFORM.width / 2, minZ: PLATFORM.zMin, maxZ: PLATFORM.zMax },
      ],
      chimneys: [shack.group.localToWorld(shack.chimneyLocal.clone()), fire.smoke, ...cabins.map((c) => c.chimney)],
    };
  },
};
