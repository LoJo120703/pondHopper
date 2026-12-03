import * as THREE from 'three';
import { createFishMesh, animateFish } from '../../fishing/fishModel.js';
import { waveHeight } from '../../world/water.js';
import { FISH_BY_ID } from '../../data/fish.js';
import { waterDepthAt, baseHeight } from './terrain.js';
import { TIDE } from './tide.js';

// Sight fishing. A handful of fish cruise the shallows where you can see them:
// tailing reds (tail flagging up out of the water), pushing a wake, or just a
// patch of nervous water. Land a cast a few metres ahead of one and it eats;
// land it on its head and it bolts.

const MAX = 5;
const LEAD_MIN = 1.4, LEAD_MAX = 4.6, LEAD_SIDE = 2.4, SPOOK_R = 1.4;

const isDawn = (dayT) => dayT > 0.955 || dayT < 0.085;

export function createSightFish(scene, game) {
  const group = new THREE.Group();
  scene.add(group);
  const fish = [];
  let spawnT = 1;
  const _v = new THREE.Vector3();

  function pickSpecies(dayT) {
    // Old Copperback only shows on a flood tide at dawn, and only rarely
    if (isDawn(dayT) && TIDE.level > 0.1 && !fish.some((f) => f.sp.id === 'copperback') && Math.random() < 0.22) return FISH_BY_ID.copperback;
    const r = Math.random();
    if (r < 0.62) return FISH_BY_ID.redfish;
    if (r < 0.8) return FISH_BY_ID.bonnethead;
    if (r < 0.92) return FISH_BY_ID.blackdrum;
    return FISH_BY_ID.sheepshead;
  }

  // shallow enough to see, deep enough to swim: knee-deep flats and flooded grass
  const goodWater = (x, z) => {
    const d = waterDepthAt(x, z);
    return d > 0.16 && d < 0.95;
  };

  function spawn(focus) {
    const dayT = game.dayT;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, r = 24 + Math.random() * 42;
      const x = focus.x + Math.cos(a) * r, z = focus.z + Math.sin(a) * r;
      if (!goodWater(x, z)) continue;
      const sp = pickSpecies(dayT);
      const mesh = createFishMesh(sp);
      const t = Math.pow(Math.random(), 1.6);
      const scale = sp.size * (1.1 + t * 0.4);
      mesh.scale.setScalar(scale);
      group.add(mesh);
      fish.push({
        sp, mesh, t, scale,
        x, z, heading: Math.random() * Math.PI * 2, speed: 0.55, turn: 0,
        // how it shows itself: tailing reds flag in the shallows, others push wakes
        style: sp.id === 'bonnethead' ? 'fin' : 'tail',
        tailT: Math.random() * 3, rippleT: 0, life: 70 + Math.random() * 50, fade: 0,
        state: 'cruise', target: null, spookT: 0,
      });
      return;
    }
  }

  function remove(f) {
    group.remove(f.mesh);
    f.mesh.traverse((o) => o.geometry?.dispose());
    fish.splice(fish.indexOf(f), 1);
  }

  function spook(f, msg = true) {
    if (f.state === 'spooked') return;
    f.state = 'spooked';
    f.spookT = 2.4;
    f.speed = 4.5;
    // bolt away from whatever spooked it
    const { boat, player } = game;
    const from = player.mode === 'boat' ? boat.pos : player.pos;
    f.heading = Math.atan2(f.x - from.x, f.z - from.z) + (Math.random() - 0.5) * 0.6;
    game.world.water.addRipple(f.x, f.z, 1.8);
    game.world.particles.splash(f.x, f.z, 0.6);
    game.audio.splash(0.35);
    if (msg) game.ui.toast('Spooked it! Lead the fish: land your cast a few metres in front of it.', 'warn', 2600);
  }

  return {
    fish,
    group,
    // Returns the fish you led, if any, after spooking anything you clobbered.
    onCastLand(p, lure) {
      let led = null;
      for (const f of [...fish]) {
        if (f.state !== 'cruise') continue;
        const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
        const rx = p.x - f.x, rz = p.z - f.z;
        const d = Math.hypot(rx, rz);
        if (d < SPOOK_R * Math.max(1, f.scale)) {
          spook(f);
          continue;
        }
        const ahead = rx * fx + rz * fz;
        const side = Math.abs(rx * fz - rz * fx);
        if (ahead > LEAD_MIN && ahead < LEAD_MAX && side < LEAD_SIDE && !led) led = f;
      }
      if (!led) return null;
      // the legend is picky about what it eats
      if (led.sp.id === 'copperback' && !(lure.id === 'lure_goldspoon' || lure.id === 'fly_crab')) {
        led.state = 'refuse';
        led.target = { x: p.x, z: p.z };
        setTimeout(() => game.ui.toast('He followed it... then turned away. Something gold, or a crab?', 'warn', 3200), 900);
        return null;
      }
      led.state = 'follow';
      led.target = { x: p.x, z: p.z };
      return { species: led.sp, sizeT: led.t, fish: led };
    },
    // the hooked fish disappears into the fight (the line shadow takes over)
    take(f) {
      if (fish.includes(f)) remove(f);
    },
    // a led fish swims off again if the angler bails out
    release(f) {
      if (fish.includes(f) && f.state === 'follow') {
        f.state = 'cruise';
        f.target = null;
      }
    },
    update(dt, t, focus) {
      // keep a few fish around the angler (none at night: you can't see them)
      const night = game.world.night > 0.6;
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = 1.5;
        if (!night && fish.length < MAX) spawn(focus);
      }
      const boat = game.boat;
      const aboard = game.player.mode === 'boat';
      for (const f of [...fish]) {
        f.life -= dt;
        const far = Math.hypot(f.x - focus.x, f.z - focus.z) > 110;
        if ((f.life <= 0 || far || night) && f.state !== 'follow') f.fade -= dt;
        else f.fade = Math.min(1, f.fade + dt);
        if (f.fade < -1) {
          remove(f);
          continue;
        }
        // a running motor nearby, or a boat right on top of them, sends fish packing
        if (aboard && f.state === 'cruise') {
          const bd = Math.hypot(boat.pos.x - f.x, boat.pos.z - f.z);
          const loud = !boat.poling && boat.kind === 'motor' && (boat.speedAbs > 1.6 || Math.abs(boat.throttle) > 0.3);
          if ((loud && bd < 26) || bd < 3.2) spook(f, false);
        }
        if (f.state === 'cruise') {
          f.turn += (Math.random() - 0.5) * dt * 1.6;
          f.turn *= Math.exp(-0.8 * dt);
          f.heading += f.turn * dt;
          f.speed = 0.45 + 0.2 * Math.sin(t * 0.3 + f.tailT);
        } else if (f.state === 'follow' || f.state === 'refuse') {
          const tx = f.target.x - f.x, tz = f.target.z - f.z;
          const want = Math.atan2(tx, tz);
          const dh = ((want - f.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          f.heading += Math.max(-2.5 * dt, Math.min(2.5 * dt, dh));
          f.speed = Math.min(1.6, Math.hypot(tx, tz) * 0.9);
          if (f.state === 'refuse' && Math.hypot(tx, tz) < 0.8) {
            f.state = 'cruise';
            f.heading += Math.PI * 0.8;
          }
        } else if (f.state === 'spooked') {
          f.spookT -= dt;
          f.speed *= Math.exp(-0.5 * dt);
          if (f.spookT <= 0) {
            f.life = Math.min(f.life, 1);
            f.state = 'gone';
          }
        }
        // steer away from water that's too skinny (or too deep to see into)
        const ahead = 1.8;
        const nx = f.x + Math.sin(f.heading) * ahead, nz = f.z + Math.cos(f.heading) * ahead;
        if (!goodWater(nx, nz) && f.state !== 'follow') {
          f.heading += (f.turn >= 0 ? 1 : -1) * 2.6 * dt;
          if (!goodWater(f.x + Math.sin(f.heading) * 0.5, f.z + Math.cos(f.heading) * 0.5)) f.speed *= 0.4;
        }
        f.x += Math.sin(f.heading) * f.speed * dt;
        f.z += Math.cos(f.heading) * f.speed * dt;

        // pose: tailing fish tip nose-down so the tail breaks the surface
        const depth = waterDepthAt(f.x, f.z);
        f.tailT -= dt;
        const tailing = f.style === 'tail' && f.state === 'cruise' && depth < 0.6 && f.tailT < 1.2;
        if (f.tailT < 0) f.tailT = 2 + Math.random() * 4;
        const surface = waveHeight(f.x, f.z, t);
        const bodyLen = f.scale;
        let y = surface - Math.min(0.32, depth * 0.45) - bodyLen * 0.06;
        let pitch = 0;
        if (tailing) {
          pitch = -0.75;
          y = surface - bodyLen * 0.18;
        }
        if (f.style === 'fin') y = surface - bodyLen * 0.1; // dorsal fin slices the surface
        const m = f.mesh;
        m.visible = f.fade > 0;
        m.position.set(f.x, y + Math.min(0, f.fade) * 0.4, f.z);
        m.rotation.set(pitch, f.heading, 0, 'YXZ');
        animateFish(m, t, Math.min(1, 0.3 + f.speed * 0.4), 0);

        // what you actually notice from the boat: rings, flicks and wakes
        f.rippleT -= dt;
        if (f.rippleT <= 0 && m.visible && Math.hypot(f.x - focus.x, f.z - focus.z) < 60) {
          const water = game.world.water;
          if (f.state === 'spooked') {
            f.rippleT = 0.3;
            water.addRipple(f.x, f.z, 1.0);
          } else if (tailing) {
            f.rippleT = 0.6;
            const back = bodyLen * 0.5;
            water.addRipple(f.x - Math.sin(f.heading) * back, f.z - Math.cos(f.heading) * back, 0.7);
            if (Math.random() < 0.3) game.world.particles.splash(f.x - Math.sin(f.heading) * back, f.z - Math.cos(f.heading) * back, 0.18);
          } else if (f.speed > 0.4) {
            // a push of nervous water ahead of the fish
            f.rippleT = 1.0;
            water.addRipple(f.x + Math.sin(f.heading) * bodyLen * 0.4, f.z + Math.cos(f.heading) * bodyLen * 0.4, 0.45);
          } else f.rippleT = 0.5;
        }
      }
    },
    clear() {
      for (const f of [...fish]) remove(f);
    },
  };
}

export { baseHeight };
