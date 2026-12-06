import * as THREE from 'three';
import { heightAt, waterDepthAt, shoreDistance, currentAt, sampleWater, createTerrain, river, wadeSpotAt, WADE_SPOTS, RAPIDS, FALLS, MILL } from './terrain.js';
import { walkable, pastWalkEdge, WALK_EDGE_LINE, groundY, onDeck, wading, wadeLanding, SPAWN, BOAT_MOOR, DOCK_SOLIDS, DECK_STEP_RECTS, SHOP_SPOT, SHACK, DOCK, PLATFORM, MAX_WADE, STAIRS } from './layout.js';
import { stairY } from '../../world/stairs.js';
import { createRiverProps } from './props.js';
import { createRiverDock, createMill, createCoveredBridge, createFalls, createMillProps } from './structures.js';
import { createStringLights } from '../lake/structures.js';
import { createShack } from '../../world/shack.js';
import { createCharacter } from '../../actors/character.js';
import { RIVER_FISH, FISH_BY_ID, RARITIES } from '../../data/fish.js';

const HOTSPOTS = [
  { x: 40, z: -132, r: 5 }, // seam off the gravel bar
  { x: 38, z: -174, r: 6 }, // deep run
  { x: -4, z: -306, r: 5 }, // tail of the rapids
  { x: -4, z: -410, r: 8 }, // canyon pool
  { x: 2, z: 26, r: 6 }, // mill pool
];

export const ZONES = {
  millpool: { name: 'Mill Pool', fish: { creekchub: 3, fallfish: 2, redeye: 1, flathead: 0.8 } },
  lowerbar: { name: 'Gravel Bar', fish: { creekchub: 2, fallfish: 2, rainbow: 3, brooktrout: 0.7 } },
  runs: { name: 'Deep Runs', fish: { fallfish: 2, redeye: 2.2, flathead: 1.2, browntrout: 0.7, rainbow: 0.8 } },
  rapids: { name: 'Bramble Rapids', fish: { fallfish: 1.5, rainbow: 2.5, browntrout: 0.6 } },
  riffle: { name: 'Middle Riffle', fish: { rainbow: 3, browntrout: 1.4, brooktrout: 1.6 } },
  upper: { name: 'Upper Run', fish: { rainbow: 1.5, redeye: 1, browntrout: 1.2, brooktrout: 0.8 } },
  canyon: { name: 'Canyon Pool', fish: { brooktrout: 2, browntrout: 1.4, goldentrout: 1.1, oldspeckle: 1 } },
};

function zoneIdAt(x, z) {
  const w = wadeSpotAt(x, z, 6);
  if (w) return w.id === 'canyonbar' ? 'canyon' : w.id;
  if (z > -50) return 'millpool';
  if (z > RAPIDS.z0) return 'runs';
  if (z > RAPIDS.z1) return 'rapids';
  if (z > -370) return 'upper';
  return 'canyon';
}

// Old Speckle only rises in the golden minutes around sunset.
const isDusk = (dayT) => dayT > 0.6 && dayT < 0.8;

export const riverArea = {
  id: 'river',
  name: 'Bramble River',
  boatKind: 'motor',
  fogFar: 480,

  heightAt,
  waterDepthAt,
  shoreDistance,
  currentAt,
  walkable,
  pastWalkEdge,
  walkEdgeLine: WALK_EDGE_LINE,
  groundY,
  onDeck,
  onStairs: (x, z) => stairY(STAIRS, x, z) !== null,
  wading,
  wadeLanding,
  maxWade: MAX_WADE,
  spawn: SPAWN,
  boatMoor: BOAT_MOOR,
  dockSolids: DOCK_SOLIDS,
  deckRects: DECK_STEP_RECTS,
  water: { minX: -150, minZ: -480, size: 690, res: 768, segments: 300, sample: sampleWater },
  hotspots: HOTSPOTS,
  fish: RIVER_FISH,
  birdCenter: { x: 0, z: -150, r: 140 },
  zones: ZONES,
  wadeSpots: WADE_SPOTS,

  shop: {
    id: 'wren',
    spot: SHOP_SPOT,
    prompt: "Talk to Wren: Fly Shop",
    lines(night, caught) {
      if (night) return ['Flatheads are prowling the runs.', 'Mind the rapids in the dark.', 'Old Speckle sleeps at night. Dusk is his hour.'];
      if (caught === 0) return ['Welcome to the mill! Fly rods are on the wall.', 'Motor upriver and wade the gravel bars.', 'Hold the anchor down with R if the current pushes you.'];
      return ['Cast upstream and let it drift.', 'Goldens only live up in the canyon pool.', 'A dry fly at dusk. That is all Old Speckle wants.', 'Bigger engine, easier rapids.'];
    },
  },

  zoneAt(x, z) {
    if (river(x, z).shore < -1 && !wadeSpotAt(x, z, 6)) return null;
    const id = zoneIdAt(x, z);
    return { id, name: ZONES[id].name };
  },

  hotspotAt(x, z) {
    return HOTSPOTS.some((h) => Math.hypot(x - h.x, z - h.z) < h.r);
  },

  // Zones decide who's around. Some trout only take flies, some can only be
  // reached on foot, and the legend has his own rules.
  pickFish({ x, z, lure, night, dayT, wading: onFoot = false, rng = Math.random }) {
    const zid = zoneIdAt(x, z);
    const zone = ZONES[zid];
    const hot = this.hotspotAt(x, z);
    const dusk = isDusk(dayT);
    const entries = Object.entries(zone.fish).map(([id, w]) => {
      const sp = FISH_BY_ID[id];
      let weight = RARITIES[sp.rarity].weight * w * (lure.rarityMult?.[sp.rarity] ?? 1) * (lure.speciesMult?.[id] ?? 1);
      if (sp.flyOnly && !lure.fly) weight = 0;
      if (sp.wade && !onFoot) weight = 0;
      if (hot && sp.rarity !== 'common') weight *= 1.8;
      if (sp.nightly) weight *= night ? 2.4 : 0.5;
      if (sp.dusk && (dusk || night)) weight *= 2.2;
      if (id === 'oldspeckle' && !(lure.dry && dusk && onFoot && zid === 'canyon')) weight = 0;
      return [sp, weight];
    });
    const total = entries.reduce((a, [, w]) => a + w, 0);
    let species = FISH_BY_ID.creekchub;
    if (total > 0) {
      let roll = rng() * total;
      for (const [sp, w] of entries) {
        roll -= w;
        if (roll <= 0 && w > 0) {
          species = sp;
          break;
        }
      }
    }
    const t = Math.pow(rng(), 1.7);
    const lbs = species.lbs[0] + (species.lbs[1] - species.lbs[0]) * t;
    return { species, lbs: Math.round(lbs * 10) / 10, sizeT: t, hotspot: hot };
  },

  waterPoint(minOut, maxOut, near) {
    for (let i = 0; i < 60; i++) {
      const x = near ? near.x + (Math.random() - 0.5) * 60 : -20 + (Math.random() - 0.5) * 120;
      const z = near ? near.z + (Math.random() - 0.5) * 60 : -200 + (Math.random() - 0.5) * 420;
      const d = shoreDistance(x, z);
      if (d > Math.min(minOut, 6) && d < maxOut) return { x, z };
    }
    return { x: 0, z: 10 };
  },

  dragonflyHomes: [
    new THREE.Vector3(-24, 0.9, -2),
    new THREE.Vector3(-22, 0.9, 14),
    new THREE.Vector3(28, 0.9, -118),
    new THREE.Vector3(8, 0.9, -296),
  ],

  titleCamera(t, camera) {
    const a = t * 0.03 + 0.6;
    camera.position.set(-12 + Math.sin(a) * 34, 12 + Math.sin(t * 0.1) * 1.5, 2 + Math.cos(a) * 34);
    camera.lookAt(-20, 2.5, -4);
  },

  build(scene, game) {
    scene.add(createTerrain());
    const props = createRiverProps();
    scene.add(props.group);
    scene.add(createRiverDock());
    const mill = createMill();
    scene.add(mill.group);
    const bridge = createCoveredBridge();
    scene.add(bridge.group);
    const falls = createFalls();
    scene.add(falls.group);
    const millProps = createMillProps();
    scene.add(millProps.group);

    const shack = createShack({
      ...SHACK, groundY: heightAt(SHACK.x, SHACK.z),
      boards: ['#8a6a4a', '#7f6042', '#957354', '#76583c'], roof: '#3a5a3a', roofLine: '#324e32', roofRidge: '#2a422a', gable: '#957354',
      awning: ['#3a6a3a', '#f1e6c8'], sign: "WREN'S FLY SHOP", signColors: { bg: '#f1e6c8', fg: '#3a5a3a', border: '#2a422a' },
      emblem: 'fish', emblemColor: '#d9b26a', chalk: ['HATCH', 'caddis', 'at dusk', '~ Wren'],
    });
    scene.add(shack.group);

    const keeper = createCharacter({ shirt: '#c9a86a', vest: '#4a6a3a', pants: '#5a4a3a', hat: 'bucket', hatColor: '#6b7a4a', hatBand: '#3a2a1a', hair: '#8a4a2a', skin: '#e8b48c', boots: '#3a2a1a' });
    keeper.root.position.copy(shack.counterLocal);
    keeper.root.scale.setScalar(1.05);
    shack.group.add(keeper.root);
    shack.group.updateMatrixWorld(true);

    const porch = shack.group.localToWorld(new THREE.Vector3(2.2, shack.floorY + 2.5, 2.6));
    const lights = createStringLights(porch, millProps.lanternTop.clone(), 0.5);
    scene.add(lights.group);

    let mist = 0, wheelSplash = 0, roar = 0;

    return {
      update(dt, t, focus, world) {
        props.update(t, focus);
        mill.update(dt, t);
        const night = world?.night ?? 0;
        lights.setGlow(night);
        mill.windows.emissiveIntensity = 0.3 + night * 1.6;
        // mist and churn at the foot of the falls (only when someone's nearby)
        const nearFalls = Math.hypot(focus.x - falls.base.x, focus.z - falls.base.z) < 90;
        mist -= dt;
        if (nearFalls && mist <= 0 && world) {
          mist = 0.12;
          const x = falls.base.x + (Math.random() - 0.5) * falls.width * 0.8;
          world.particles.splash(x, falls.base.z + Math.random() * 1.5, 0.7 + Math.random() * 0.6);
          if (Math.random() < 0.3) world.water.addRipple(x, falls.base.z + 2, 1.2);
        }
        wheelSplash -= dt;
        if (wheelSplash <= 0 && world && Math.hypot(focus.x - mill.wheelSplash.x, focus.z - mill.wheelSplash.z) < 60) {
          wheelSplash = 0.35;
          world.particles.splash(mill.wheelSplash.x, mill.wheelSplash.z, 0.35);
        }
        // the river's rush grows louder near the rapids and the falls
        roar -= dt;
        if (roar <= 0 && game) {
          roar = 0.25;
          const rapidsD = Math.abs(focus.z - (RAPIDS.z0 + RAPIDS.z1) / 2) - (RAPIDS.z0 - RAPIDS.z1) / 2;
          const fallsD = Math.hypot(focus.x - FALLS.x, focus.z - FALLS.z);
          const loud = Math.max(1 - Math.max(0, rapidsD) / 70, 1 - fallsD / 90, 0.18);
          game.audio.setRiver?.(Math.max(0, loud));
        }
      },
      keeper: { char: keeper, rotY: SHACK.rotY },
      lamps: [
        { light: millProps.lamp, base: 0, scale: 1 },
        { light: shack.light, base: 1.5, scale: 1 },
      ],
      obstacles: [new THREE.Box3().setFromObject(shack.group).expandByScalar(0.2), new THREE.Box3().setFromObject(mill.group).expandByScalar(0.2)],
      ceilings: [{ ...bridge.rect, minZ: bridge.rect.minZ - 0.4, maxZ: bridge.rect.maxZ + 0.4, bottom: bridge.underside }],
      shadowRects: [
        { minX: DOCK.minX, maxX: DOCK.maxX, minZ: DOCK.minZ, maxZ: DOCK.maxZ },
        { minX: PLATFORM.minX, maxX: PLATFORM.maxX, minZ: PLATFORM.minZ, maxZ: PLATFORM.maxZ },
        bridge.rect,
      ],
      chimneys: [shack.group.localToWorld(shack.chimneyLocal.clone()), mill.chimney],
    };
  },
};

export { MILL };
