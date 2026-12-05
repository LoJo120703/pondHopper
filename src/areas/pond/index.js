import * as THREE from 'three';
import { heightAt, waterDepthAt, shoreDistance, createTerrain, SHORE_Z } from './terrain.js';
import { walkable, pastWalkEdge, WALK_EDGE_LINE, groundY, onDeck, SPAWN, BOAT_MOOR, DOCK_SOLIDS, SHOP_SPOT, SHACK, DOCK, PLATFORM, DECK_Y, STAIRS } from './layout.js';
import { stairY } from '../../world/stairs.js';
import { createProps } from './props.js';
import { createDock } from './dock.js';
import { createShack } from '../../world/shack.js';
import { createCharacter } from '../../actors/character.js';
import { POND_FISH, pickFish } from '../../data/fish.js';

// Deep holes with bubbling water. Casting near one boosts rare bites.
const HOTSPOTS = [
  { x: -14, z: -6, r: 5 },
  { x: 18, z: 12, r: 5 },
  { x: 4, z: -30, r: 5 },
];

export const pondArea = {
  id: 'pond',
  name: 'Willow Pond',
  boatKind: 'row',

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
  // where you can step off a boat onto the dock
  deckRects: [
    { minX: -DOCK.width / 2 + 0.35, maxX: DOCK.width / 2 - 0.35, minZ: DOCK.zEnd, maxZ: SHORE_Z + 1, y: DECK_Y },
    { minX: -PLATFORM.width / 2 + 0.4, maxX: PLATFORM.width / 2 - 0.4, minZ: PLATFORM.zMin + 0.4, maxZ: PLATFORM.zMax - 0.2, y: DECK_Y },
  ],
  water: { minX: -84, minZ: -84, size: 168, res: 256, segments: 220 },
  hotspots: HOTSPOTS,
  fish: POND_FISH,
  birdCenter: { x: 0, z: -10, r: 30 },

  shop: {
    id: 'gil',
    spot: SHOP_SPOT,
    prompt: "Talk to Gil: Bait & Tackle",
    lines(night, caught) {
      if (night) return ['Still up? The catfish sure are.', "Lantern's lit. Come on over!", "Night fishin' is the best fishin'."];
      if (caught === 0) return ['Howdy! New to the pond?', 'Hold to cast, then wait for the dunk!', "Come see what I've got!"];
      return ['Back again? Nice!', 'Got some new tackle in!', 'Heard a big one splash out yonder.', 'Bring me something good!'];
    },
  },

  zoneAt() {
    return null;
  },

  hotspotAt(x, z) {
    return HOTSPOTS.some((h) => Math.hypot(x - h.x, z - h.z) < h.r);
  },

  pickFish({ x, z, lure, night }) {
    const out = Math.max(0, shoreDistance(x, z));
    const hot = this.hotspotAt(x, z);
    const f = pickFish(out, lure, hot, night);
    f.hotspot = hot;
    return f;
  },

  // a random point on open water, for wandering fish shadows and jumps
  waterPoint(minOut, maxOut, near) {
    for (let i = 0; i < 40; i++) {
      const x = near ? near.x + (Math.random() - 0.5) * 50 : (Math.random() - 0.5) * 120;
      const z = near ? near.z - Math.random() * 40 : (Math.random() - 0.5) * 120;
      const d = shoreDistance(x, z);
      if (d > minOut && d < maxOut) return { x, z };
    }
    return { x: 0, z: 20 };
  },

  dragonflyHomes: [
    new THREE.Vector3(-4.5, 0.9, SHORE_Z - 0.5),
    new THREE.Vector3(-4.5, 0.9, SHORE_Z),
    new THREE.Vector3(7, 0.9, SHORE_Z - 0.3),
    new THREE.Vector3(7, 0.9, SHORE_Z + 0.2),
  ],

  titleCamera(t, camera) {
    const a = t * 0.04;
    camera.position.set(Math.sin(a) * 22 - 6, 9 + Math.sin(t * 0.1), SHORE_Z - 32 + Math.cos(a) * 6);
    camera.lookAt(2, 1.5, SHORE_Z);
  },

  build(scene) {
    scene.add(createTerrain());
    const props = createProps();
    scene.add(props.group);
    const dock = createDock();
    scene.add(dock);
    const shack = createShack({ ...SHACK, groundY: heightAt(SHACK.x, SHACK.z) });
    scene.add(shack.group);

    const keeper = createCharacter({ shirt: '#4a7fb5', vest: '#e8dcc0', pants: '#5a4a3a', hat: 'cap', hatColor: '#e2574c', hatBand: '#c0392b', beard: '#e8e4dc', hair: '#d8d4cc', skin: '#e8b48c' });
    keeper.root.position.copy(shack.counterLocal);
    keeper.root.scale.setScalar(1.12);
    shack.group.add(keeper.root);
    shack.group.updateMatrixWorld(true);

    return {
      update(dt, t, focus) {
        props.update(t, focus);
      },
      keeper: { char: keeper, rotY: SHACK.rotY },
      lamps: [{ light: dock.userData.lamp, base: 0, scale: 1 }, { light: shack.light, base: 1.5, scale: 1 }],
      obstacles: [new THREE.Box3().setFromObject(shack.group).expandByScalar(0.2)],
      shadowRects: [
        { minX: -DOCK.width / 2, maxX: DOCK.width / 2, minZ: DOCK.zEnd, maxZ: DOCK.zLand },
        { minX: -PLATFORM.width / 2, maxX: PLATFORM.width / 2, minZ: PLATFORM.zMin, maxZ: PLATFORM.zMax },
      ],
      chimneys: [shack.group.localToWorld(shack.chimneyLocal.clone())],
    };
  },
};
