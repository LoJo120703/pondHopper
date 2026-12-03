import * as THREE from 'three';
import { heightAt, baseHeight, waterDepthAt, shoreDistance, createTerrain, oysterAt, creekAt, tideFlowAt, CREEK_MOUTHS, HAMMOCK, flatsEdge } from './terrain.js';
import { walkable, groundY, onDeck, SPAWN, BOAT_MOOR, DOCK_SOLIDS, DECK_STEP_RECTS, SHOP_SPOT, SHACK, DECK, BOARDWALK, FLOAT, DECK_Y } from './layout.js';
import { createCoastProps } from './props.js';
import { createCampDeck, createCampSign, createFloatDock, createGangway, createChannelMarkers, createOldPilings, createCrabFloats, createDeckLamp } from './structures.js';
import { createStringLights } from '../lake/structures.js';
import { createShack } from '../../world/shack.js';
import { createCharacter } from '../../actors/character.js';
import { COAST_FISH, FISH_BY_ID, RARITIES } from '../../data/fish.js';
import { DAY_LENGTH } from '../../world/daycycle.js';
import { TIDE, TIDE_RANGE, setTideClock, nextTurns, tideStage } from './tide.js';
import { createSightFish } from './sight.js';

const HOTSPOTS = [
  { x: 12, z: 48, r: 6 }, // Camp Creek mouth
  { x: 160, z: 80, r: 6 }, // Redfish Creek mouth
  { x: -140, z: 86, r: 6 }, // Mullet Creek mouth
  { x: 38, z: 150, r: 7 }, // channel bend
  { x: -8, z: -8, r: 4 }, // the deep bend up Camp Creek
];

export const ZONES = {
  camp: { name: "Dot's Fish Camp", fish: { speckledtrout: 2, ladyfish: 1.5, sheepshead: 1.6, redfish: 0.8, blackdrum: 0.6 } },
  creeks: { name: 'Tidal Creeks', fish: { speckledtrout: 2, redfish: 1.6, flounder: 1.6, blackdrum: 0.8, sheepshead: 0.5 } },
  mouths: { name: 'Creek Mouths', fish: { speckledtrout: 2, redfish: 1.8, flounder: 2.2, ladyfish: 1, blackdrum: 0.9, jack: 0.5 } },
  oysters: { name: 'Oyster Bars', fish: { sheepshead: 2.6, blackdrum: 1.6, redfish: 1.6, speckledtrout: 1, flounder: 0.6 } },
  flats: { name: 'Grass Flats', fish: { speckledtrout: 2.6, redfish: 1.6, ladyfish: 1.4, bonnethead: 0.7, jack: 0.5, spanishmack: 0.4 } },
  grass: { name: 'Flooded Grass', fish: { redfish: 3.2, speckledtrout: 0.6, sheepshead: 0.6, blackdrum: 0.5 } },
  channel: { name: 'Oyster Pass Channel', fish: { ladyfish: 2.2, speckledtrout: 1.5, spanishmack: 1.6, jack: 0.9, blackdrum: 0.8, redfish: 0.5 } },
  bay: { name: 'Open Bay', fish: { ladyfish: 2, spanishmack: 2, jack: 1.1, speckledtrout: 1 } },
};

function zoneIdAt(x, z) {
  if (x > DECK.minX - 10 && x < FLOAT.maxX + 12 && z > DECK.minZ - 10 && z < DECK.maxZ + 8) return 'camp';
  if (oysterAt(x, z, 6)) return 'oysters';
  const c = creekAt(x, z);
  if (c && c.s < 1.5 && c.creek.channel) return 'channel';
  if (CREEK_MOUTHS.some((m) => Math.hypot(x - m.x, z - m.z) < 26)) return 'mouths';
  if (c && c.s < 1.5) return 'creeks';
  const h = baseHeight(x, z);
  if (h > 0.03) return 'grass';
  if (h > -1.3) return 'flats';
  return 'bay';
}

const isDawn = (dayT) => dayT > 0.955 || dayT < 0.085;

let sight = null; // the sight-fishing system, made in build()
let led = null; // a fish you led with a cast, until it's hooked or wanders off

export const coastArea = {
  id: 'coast',
  name: 'Saltmarsh Coast',
  boatKind: 'motor',
  preferBoat: 'boat_skiff',
  fogFar: 520,
  tide: TIDE,

  heightAt,
  waterDepthAt,
  shoreDistance,
  walkable,
  groundY,
  onDeck,
  tideFlowAt,
  oysterAt,
  spawn: SPAWN,
  boatMoor: BOAT_MOOR,
  dockSolids: DOCK_SOLIDS,
  deckRects: DECK_STEP_RECTS,
  // depth is baked at mean tide with a bias so drained ground still has a height; the shader adds the tide
  water: { heightAt: baseHeight, minX: -450, minZ: -300, size: 900, res: 900, segments: 320, depthBias: 1.2 },
  hotspots: HOTSPOTS,
  fish: COAST_FISH,
  birdCenter: { x: 20, z: 90, r: 160 },
  zones: ZONES,

  shop: {
    id: 'dot',
    spot: SHOP_SPOT,
    prompt: "Talk to Dot: Fish Camp",
    lines(night, caught) {
      const stage = tideStage();
      if (night) return ['Reds go quiet after dark. Specks don\'t.', 'Mind them oyster bars in the dark, hon.', 'Old Copperback tails at first light. Be out there.'];
      if (caught === 0) return ["Welcome to Dot's! Skiffs are out back.", 'Watch the tide gauge. Everything out here runs on it.', 'See a tail wave in the grass? Cast ahead of it, not on it.'];
      const tide = {
        High: 'High water! Reds are up in the grass, tailing.',
        Low: 'Dead low. Fish are stacked in the creek holes.',
        Flooding: 'Tide\'s coming in. Work the grass edges.',
        Ebbing: 'Falling tide. Creek mouths will be on fire.',
      }[stage];
      return [tide, 'Rinse that freshwater reel or the salt will eat it.', 'Run the motor across the flats and you\'ll spook every red in the county.', 'Pole quiet (R) and cast ahead of the fish.'];
    },
  },

  zoneAt(x, z) {
    if (waterDepthAt(x, z) < 0.02 && !onDeck(x, z)) return null;
    const id = zoneIdAt(x, z);
    return { id, name: ZONES[id].name };
  },

  // for automated checks
  get sight() {
    return sight;
  },

  hotspotAt(x, z) {
    return HOTSPOTS.some((h) => Math.hypot(x - h.x, z - h.z) < h.r);
  },

  // Freshwater baits still work in the salt, just slower; and blind casting
  // on the flats is slower than putting one in front of a fish you can see.
  lureWaitMult(lure) {
    return lure.salt ? 1 : 1.45;
  },

  // Tides decide who's where: reds push into the grass on high water, the
  // creek mouths fire on the ebb, and at dead low everybody's in the holes.
  pickFish({ x, z, lure, night, dayT, rng = Math.random }) {
    const zid = zoneIdAt(x, z);
    const zone = ZONES[zid];
    const hot = this.hotspotAt(x, z);
    const tideK = TIDE.level / TIDE_RANGE;
    const ebbing = TIDE.rate < 0;
    const entries = Object.entries(zone.fish).map(([id, w]) => {
      const sp = FISH_BY_ID[id];
      let weight = RARITIES[sp.rarity].weight * w * (lure.rarityMult?.[sp.rarity] ?? 1) * (lure.speciesMult?.[id] ?? 1);
      if (sp.sightOnly) weight = 0;
      if (hot && sp.rarity !== 'common') weight *= 1.8;
      if (zid === 'grass' && id === 'redfish') weight *= 0.6 + Math.max(0, tideK) * 1.6;
      if (zid === 'mouths' && ebbing) weight *= 1.6;
      if ((zid === 'creeks' || zid === 'channel') && tideK < -0.5) weight *= 1.5;
      if (zid === 'flats' && tideK < -0.6 && id !== 'speckledtrout') weight *= 0.6;
      if (night && (id === 'redfish' || id === 'bonnethead')) weight *= 0.4;
      if (night && id === 'speckledtrout') weight *= 1.5;
      if (isDawn(dayT) && (id === 'redfish' || id === 'jack')) weight *= 1.4;
      // a fly rod only throws flies, and flies are hard to get down to the bottom-huggers
      if (lure.fly && (id === 'flounder' || id === 'blackdrum')) weight *= 0.5;
      return [sp, weight];
    });
    const total = entries.reduce((a, [, w]) => a + w, 0);
    let species = FISH_BY_ID.speckledtrout;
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

  // Called by fishing when the lure lands. If you led a sight fish, that's
  // what bites (fast); returns { hooked, quick } or null for a blind cast.
  onCastLand(p, lure) {
    if (led) sight?.release(led);
    led = null;
    const hit = sight?.onCastLand(p, lure);
    if (!hit) return null;
    led = hit.fish;
    const sp = hit.species;
    const lbs = Math.round((sp.lbs[0] + (sp.lbs[1] - sp.lbs[0]) * hit.sizeT) * 10) / 10;
    return { hooked: { species: sp, lbs, sizeT: hit.sizeT, hotspot: false }, approach: Math.atan2(hit.fish.x - p.x, hit.fish.z - p.z) };
  },

  // the led fish has the hook (or the angler gave up on it)
  onHooked() {
    if (led) sight?.take(led);
    led = null;
  },
  onRetrieve() {
    if (led) sight?.release(led);
    led = null;
  },

  // salt creeps into freshwater reels with every cast
  onCast(game) {
    const s = game.save.data;
    const reel = game.gear().reel;
    if (reel.salt) return;
    s.corrosion ??= {};
    const before = s.corrosion[reel.id] || 0;
    const after = Math.min(1, before + 0.04);
    s.corrosion[reel.id] = after;
    for (const mark of [0.2, 0.5, 0.85]) {
      if (before < mark && after >= mark) {
        game.ui.toast(after >= 0.85 ? `Your ${reel.name} is crunchy with salt! Timing window way down. Rinse it at Dot's.` : `Salt is getting into your ${reel.name}. Rinse it at Dot's (or buy a sealed reel).`, 'warn', 3600);
      }
    }
    game.applyGear();
  },

  waterPoint(minOut, maxOut, near) {
    for (let i = 0; i < 60; i++) {
      const x = near ? near.x + (Math.random() - 0.5) * 60 : -60 + (Math.random() - 0.5) * 240;
      const z = near ? near.z + (Math.random() - 0.5) * 60 : 100 + (Math.random() - 0.5) * 160;
      const d = waterDepthAt(x, z);
      if (d > 0.6) return { x, z };
    }
    return { x: 12, z: 60 };
  },

  dragonflyHomes: [
    new THREE.Vector3(-12, 1.2, 40),
    new THREE.Vector3(14, 1.2, 22),
    new THREE.Vector3(-30, 1.4, 42),
    new THREE.Vector3(24, 1.2, 50),
  ],

  titleCamera(t, camera) {
    const a = t * 0.03 + 2.6;
    camera.position.set(-2 + Math.sin(a) * 30, 9 + Math.sin(t * 0.1) * 1.2, 34 + Math.cos(a) * 30);
    camera.lookAt(-3, 2.6 - TIDE.level, 32);
  },

  build(scene, game) {
    const s = game.save.data;
    // start the tide where we left it (new saves begin on a rising tide)
    s.tideClock ??= 0.06;
    setTideClock(s.tideClock);

    // Everything rooted in the ground goes in `land`, which sinks as the tide comes in.
    const land = new THREE.Group();
    land.name = 'land';
    scene.add(land);
    land.add(createTerrain());
    const props = createCoastProps();
    land.add(props.group);
    land.add(createCampDeck());
    land.add(createCampSign());
    land.add(createOldPilings());
    const markers = createChannelMarkers();
    land.add(markers.group);

    const shack = createShack({
      ...SHACK, groundY: DECK_Y,
      boards: ['#e8e2d0', '#dcd5c2', '#efe9d8', '#d2cab4'], roof: '#9aa3a6', roofLine: '#8a9396', roofRidge: '#7a8386', gable: '#e8e2d0',
      awning: ['#2f7a8a', '#f4f1e8'], sign: "DOT'S FISH CAMP", signColors: { bg: '#2f7a8a', fg: '#fff6e0', border: '#1f5a66' },
      emblem: 'anchor', emblemColor: '#e2574c', chalk: ['LIVE', 'shrimp', 'fiddlers', '~ Dot'],
    });
    land.add(shack.group);
    const keeper = createCharacter({ shirt: '#f2a7a0', vest: '#2f7a8a', pants: '#e8e2d0', hat: 'bucket', hatColor: '#f4f1e8', hatBand: '#2f7a8a', hair: '#e8e6e0', skin: '#c98a64', boots: '#f4f1e8' });
    keeper.root.position.copy(shack.counterLocal);
    keeper.root.scale.setScalar(1.0);
    shack.group.add(keeper.root);
    shack.group.updateMatrixWorld(true);

    const lamp = createDeckLamp();
    land.add(lamp.group);
    const porch = shack.group.localToWorld(new THREE.Vector3(2.2, shack.floorY + 2.5, 2.6));
    const lights = createStringLights(porch, lamp.top.clone(), 0.5);
    land.add(lights.group);

    // floating things ride the water, so they stay out of the land group
    const floatDock = createFloatDock();
    scene.add(floatDock);
    const gangway = createGangway();
    scene.add(gangway.group);
    const floats = createCrabFloats();
    scene.add(floats.mesh);

    sight = createSightFish(scene, game);
    led = null;

    const applyTide = () => {
      land.position.y = -TIDE.level;
      land.updateMatrixWorld(true);
      gangway.update(TIDE.level);
      if (game.world) game.world.water.uniforms.uTide.value = TIDE.level;
    };
    applyTide();

    let hudT = 0;
    return {
      update(dt, t, focus, world) {
        s.tideClock += dt / DAY_LENGTH;
        setTideClock(s.tideClock);
        applyTide();
        floats.update(t);
        const night = world?.night ?? 0;
        lights.setGlow(night);
        if (world && game.mode === 'play') sight.update(dt, t, focus);
        hudT -= dt;
        if (hudT <= 0 && game.ui) {
          hudT = 0.5;
          const { toHigh, toLow } = nextTurns();
          const rising = TIDE.rate > 0;
          game.ui.setTide?.({ level: TIDE.level / TIDE_RANGE, stage: tideStage(), rising, hours: (rising ? toHigh : toLow) * 24, next: rising ? 'high' : 'low' });
        }
      },
      keeper: { char: keeper, rotY: SHACK.rotY },
      lamps: [
        { light: lamp.light, base: 0, scale: 1.2 },
        { light: shack.light, base: 1.5, scale: 1 },
      ],
      obstacles: [new THREE.Box3().setFromObject(shack.group).expandByScalar(0.2)],
      shadowRects: [
        { minX: DECK.minX, maxX: DECK.maxX, minZ: DECK.minZ, maxZ: DECK.maxZ },
        { minX: BOARDWALK.minX, maxX: BOARDWALK.maxX, minZ: BOARDWALK.minZ, maxZ: BOARDWALK.maxZ },
        { minX: FLOAT.minX, maxX: FLOAT.maxX, minZ: FLOAT.minZ, maxZ: FLOAT.maxZ },
      ],
      chimneys: [],
      land,
    };
  },
};

export { HAMMOCK, flatsEdge };
