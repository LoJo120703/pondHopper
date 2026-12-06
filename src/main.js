import * as THREE from 'three';
import { walkOverlap } from './world/colliders.js';
import { BODY_R } from './actors/player.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import './style.css';
import { createWorld } from './world/index.js';
import { sharedUniforms } from './world/materials.js';
import { AREA, setArea } from './world/area.js';
import { PLAYABLE_AREAS } from './areas/index.js';
import { Player } from './actors/player.js';
import { Boat } from './actors/boat.js';
import { Fishing } from './fishing/fishing.js';
import { CameraRig } from './camera.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Save } from './save.js';
import { CloudSync } from './cloud.js';
import { DevMode } from './dev.js';
import { HUD } from './ui/hud.js';
import { Panels } from './ui/panels.js';
import { Tutorial } from './ui/tutorial.js';
import { applyUiScale } from './ui/scale.js';
import { GEAR, GEAR_BY_ID, bestEngineFor, motorSpeed } from './data/gear.js';
import { FISH_BY_ID, POND_FISH, LAKE_FISH, RIVER_FISH, COAST_FISH } from './data/fish.js';

const AREA_FISH = { pond: POND_FISH, lake: LAKE_FISH, river: RIVER_FISH, coast: COAST_FISH };
import { AREA_BY_ID } from './data/areas.js';
import { DAY_LENGTH, isNight } from './world/daycycle.js';

// Soft vignette + gentle warm grade on top of the final image.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVignette; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, 0.97);
      c.rgb *= vec3(1.02, 1.0, 0.97);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.15, 1.0)));
      c.rgb *= mix(1.0 - uVignette, 1.0, v);
      gl_FragColor = c;
    }`,
};

const AUTOSTART_KEY = 'pondfishing.autostart';

// nearest point on the dock deck to (x, z), for the "step off" prompt (cheap, every frame)
function nearestDeckPoint(x, z) {
  let best = null, bd = Infinity;
  for (const r of AREA.deckRects) {
    const px = Math.min(r.maxX, Math.max(r.minX, x));
    const pz = Math.min(r.maxZ, Math.max(r.minZ, z));
    const d = Math.hypot(px - x, pz - z);
    if (d < bd) {
      bd = d;
      best = new THREE.Vector3(px, r.y, pz);
    }
  }
  return { point: best, dist: bd };
}

// Where to land when stepping off: the nearest spot on a deck you can actually
// stand on, clear of pumps, coolers, posts and rails (searched once, on the hop).
function clearDeckPoint(x, z) {
  const fallback = nearestDeckPoint(x, z).point;
  let best = null, bd = Infinity;
  for (const r of AREA.deckRects) {
    const x0 = Math.max(r.minX, x - 4), x1 = Math.min(r.maxX, x + 4);
    const z0 = Math.max(r.minZ, z - 4), z1 = Math.min(r.maxZ, z + 4);
    for (let px = x0; px <= x1 + 1e-6; px += 0.15) {
      for (let pz = z0; pz <= z1 + 1e-6; pz += 0.15) {
        const d = Math.hypot(px - x, pz - z);
        if (d >= bd || !AREA.walkable(px, pz) || walkOverlap(px, pz, BODY_R) > 0) continue;
        bd = d;
        best = new THREE.Vector3(px, r.y, pz);
      }
    }
  }
  return best || fallback;
}

class Game {
  async init() {
    this.save = new Save();
    this.cloud = new CloudSync(this.save);
    const s = this.save.data;
    // boot into the saved area (falls back to the pond if something's off)
    // (dev mode can visit any playable area, unlocked or not)
    const areaId = PLAYABLE_AREAS[s.currentArea] && (s.unlockedAreas.includes(s.currentArea) || s.dev) ? s.currentArea : 'pond';
    s.currentArea = areaId;
    setArea(PLAYABLE_AREAS[areaId]);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    document.getElementById('app').appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 1400);

    // signs are drawn to canvases, so wait (briefly) for the webfont
    try {
      await Promise.race([document.fonts.load('700 64px Fredoka'), new Promise((r) => setTimeout(r, 1500))]);
    } catch (e) { /* fall back to system font */ }

    this.audio = new AudioEngine();
    this.audio.settings = { ...this.audio.settings, ...s.settings };
    this.input = new Input(renderer.domElement);
    this.world = createWorld(this.scene, this);
    this.player = new Player(this);
    this.boat = new Boat(this, AREA.boatKind);
    this.cam = new CameraRig(this.camera);
    this.cam.obstacles.push(...(this.world.built.obstacles || []));
    this.cam.ceilings.push(...(this.world.built.ceilings || []));
    this.fishing = new Fishing(this);

    const uiRoot = document.getElementById('ui');
    this.ui = new HUD(uiRoot);
    this.panels = new Panels(uiRoot, this);
    this.dev = new DevMode(this, uiRoot);
    this.tutorial = new Tutorial(this, this.ui.dom); // inside the HUD so it scales with it
    this.ui.onAction = (a) => {
      if (a === 'tackle') this.panels.show('tackle');
      else if (a === 'log') this.panels.show('log');
      else if (a === 'map') this.openMap();
      else if (a === 'pause') this.panels.show('pause');
    };

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.55, 1.05);
    composer.addPass(this.bloom);
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(GradeShader));
    this.composer = composer;

    this.input.onTick = (dir) => {
      if (this.mode !== 'play' || this.panels.open) return;
      this.fishing.onWheelTick(dir);
    };
    // browsers only start audio after a gesture; any key or click will do
    const wake = () => this.audio.resume();
    addEventListener('pointerdown', wake);
    addEventListener('keydown', wake);

    // restore progress
    this.ui.setMoney(s.money, false);
    this.ui.setDev(!!s.dev);
    this.ui.setArea(AREA.name);
    this.applyGear();
    this.refreshBoat();
    this.ui.setMapAvailable(s.boats.length > 0);

    applyUiScale();
    addEventListener('resize', () => this.resize());
    this.mode = 'title';
    this.time = 0;
    this.dayT = s.timeOfDay ?? 0.45;
    this.saveTimer = 0;
    this.clock = new THREE.Clock();
    window.__game = this;
    this.fishById = FISH_BY_ID; // handy for automated checks

    let autostart = false;
    try {
      autostart = sessionStorage.getItem(AUTOSTART_KEY) === '1';
      sessionStorage.removeItem(AUTOSTART_KEY);
    } catch (e) { /* private mode */ }
    if (autostart) this.start(true);
    else this.panels.show('title');
    this.pullNewerProgress();
    document.getElementById('loading').classList.add('done');
    renderer.setAnimationLoop(() => this.frame());
  }

  resize() {
    applyUiScale();
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer.setSize(innerWidth, innerHeight);
  }

  // ---------- state helpers used by other systems ----------
  isNight() {
    return isNight(this.dayT);
  }

  gear() {
    const e = this.save.data.equipped;
    let reel = GEAR_BY_ID[e.reel];
    // salt-crusted freshwater reels lose some of their timing window
    const rust = this.save.data.corrosion?.[reel.id] || 0;
    if (rust > 0) reel = { ...reel, window: reel.window * (1 - 0.35 * rust), corrosion: rust };
    // a single-use bait that's run out (or only works at another water) falls
    // back to the lure you had tied on before it
    let lure = GEAR_BY_ID[e.lure];
    if (lure?.consumable && (!(this.save.data.bait?.[lure.id] > 0) || (lure.area && lure.area !== AREA.id))) {
      e.lure = this.save.data.owned.includes(this.save.data.lurePrev) ? this.save.data.lurePrev : 'lure_bread';
      lure = GEAR_BY_ID[e.lure];
    }
    return { rod: GEAR_BY_ID[e.rod], reel, line: GEAR_BY_ID[e.line], lure };
  }

  // Dot's services: rinse the salt out of every reel, and patch an oyster-scraped hull
  rinseCost() {
    const c = this.save.data.corrosion || {};
    const total = Object.values(c).reduce((a, b) => a + b, 0);
    return total > 0.001 ? Math.max(20, Math.round(total * 60)) : 0;
  }

  rinseReels() {
    const s = this.save.data;
    const cost = this.rinseCost();
    if (!cost || s.money < cost) return this.audio.ui('deny');
    s.money -= cost;
    s.corrosion = {};
    this.save.write();
    this.ui.setMoney(s.money);
    this.applyGear();
    this.audio.ui('buy');
    this.ui.toast('Reels rinsed and oiled. Smooth as new!', 'good', 2200);
  }

  repairCost() {
    return Math.round((this.save.data.hullDamage || 0) * 1500);
  }

  repairHull() {
    const s = this.save.data;
    const cost = this.repairCost();
    if (!cost || s.money < cost) return this.audio.ui('deny');
    s.money -= cost;
    s.hullDamage = 0;
    this.save.write();
    this.ui.setMoney(s.money);
    this.audio.ui('buy');
    this.ui.toast('Hull patched with fresh gelcoat. Full speed again!', 'good', 2200);
  }

  uiBlocking() {
    return !!this.panels.open || this.mode !== 'play';
  }

  canFish() {
    if (this.mode !== 'play' || this.panels.open) return false;
    if (this.player.mode === 'transition') return false;
    if (this.player.mode === 'boat') {
      if (this.boat.kind === 'motor') return this.boat.speedAbs < 0.7 && Math.abs(this.boat.throttle) < 0.15;
      return this.boat.speedAbs < 0.5 && this.boat.rowing < 0.3;
    }
    return true;
  }

  applyGear() {
    const g = this.gear();
    this.player.rod.setColors(g.rod.color, g.reel.color);
    this.ui.setGear(g, this.save.data.bait);
  }

  // which boat waits at this area's dock, and which engine it runs
  boatItem() {
    const owned = this.save.data.boats;
    if (AREA.boatKind === 'row') return owned.includes('boat_rowboat') ? GEAR_BY_ID.boat_rowboat : null;
    if (AREA.preferBoat && owned.includes(AREA.preferBoat)) return GEAR_BY_ID[AREA.preferBoat];
    // some boats (the flats skiff) never leave their home water
    return GEAR.boat.filter((b) => b.kind === 'motor' && owned.includes(b.id) && (!b.home || b.home === AREA.id)).sort((a, b) => b.maxHP - a.maxHP)[0] || null;
  }

  refreshBoat() {
    const item = this.boatItem();
    this.boat.setOwned(!!item);
    if (item && item.model) this.boat.setModel(item.model);
    if (item && item.kind === 'motor') {
      const s = this.save.data;
      const engine = bestEngineFor(item, s.owned, s.equipped.engine);
      this.boat.engineHP = engine.hp;
      this.boat.engineItem = engine;
      this.boat.setEngineColor(engine.color);
    }
  }

  applySettings() {
    this.audio.setVolumes(this.save.data.settings);
    this.save.write();
  }

  recordCatch(species, lbs, value) {
    const s = this.save.data;
    const prev = s.log[species.id];
    const isNew = !prev;
    const record = !!prev && lbs > prev.best;
    s.log[species.id] = { count: (prev?.count || 0) + 1, best: Math.max(prev?.best || 0, lbs) };
    s.money += value;
    s.stats.caught++;
    s.stats.earned += value;
    this.save.write();
    this.ui.setMoney(s.money);
    return { isNew, record, best: s.log[species.id].best };
  }

  buy(slot, item) {
    const s = this.save.data;
    if (s.money < item.price || item.comingSoon) {
      this.audio.ui('deny');
      return;
    }
    s.money -= item.price;
    if (slot === 'boat') {
      s.boats.push(item.id);
      if (item.kind === 'motor' && !s.owned.includes('eng_5')) {
        s.owned.push('eng_5');
        s.equipped.engine ??= 'eng_5';
      }
      this.onBoatBought(item);
    } else if (slot === 'engine') {
      s.owned.push(item.id);
      const motor = GEAR.boat.find((b) => b.kind === 'motor' && s.boats.includes(b.id) && b.maxHP >= item.hp);
      if (motor) {
        s.equipped.engine = item.id;
        this.ui.toast(`${item.name} bolted on! Top speed ${this.motorTop(item.hp)} mph`, 'good', 2600);
      } else this.ui.toast(`${item.name} is in storage until you own a boat that fits it`, 'info', 3000);
      this.refreshBoat();
    } else if (item.consumable) {
      // single-use bait: one more in the box, and tie it on
      s.bait[item.id] = (s.bait[item.id] || 0) + 1;
      if (!GEAR_BY_ID[s.equipped.lure]?.consumable) s.lurePrev = s.equipped.lure;
      s.equipped.lure = item.id;
      this.matchTackle('lure');
      this.applyGear();
      this.ui.toast(`${item.name} tied on · ${s.bait[item.id]} in your box (one per cast)`, 'good', 2400);
    } else {
      s.owned.push(item.id);
      s.equipped[slot] = item.id;
      if (slot === 'rod' || slot === 'lure') this.matchTackle(slot);
      this.applyGear();
      this.ui.toast(`Equipped the ${item.name}!`, 'good', 2000);
    }
    this.save.write();
    this.ui.setMoney(s.money);
    this.audio.ui('buy');
  }

  // top speed in mph on the biggest motor boat you own
  motorTop(hp) {
    const s = this.save.data;
    const maxHP = Math.max(0, ...GEAR.boat.filter((b) => b.kind === 'motor' && s.boats.includes(b.id)).map((b) => b.maxHP));
    return Math.round(motorSpeed(Math.min(hp, maxHP)) * 2.237);
  }

  equip(slot, item) {
    const s = this.save.data;
    if (slot === 'lure' && item.consumable && !GEAR_BY_ID[s.equipped.lure]?.consumable) s.lurePrev = s.equipped.lure;
    this.save.data.equipped[slot] = item.id;
    if (slot === 'rod' || slot === 'lure') this.matchTackle(slot);
    this.save.write();
    if (slot === 'engine') this.refreshBoat();
    else this.applyGear();
    this.audio.ui('tap');
  }

  // A cast landed with a single-use bait: it's used up. Out of them, tie the
  // previous lure back on (this cast still fishes the bait that just went in).
  useBait(lure) {
    if (!lure?.consumable) return;
    const s = this.save.data;
    const left = Math.max(0, (s.bait[lure.id] || 0) - 1);
    s.bait[lure.id] = left;
    if (left === 0) {
      s.equipped.lure = s.owned.includes(s.lurePrev) ? s.lurePrev : 'lure_bread';
      this.matchTackle('lure');
      this.ui.toast(`That was your last ${lure.name}. Tied your ${GEAR_BY_ID[s.equipped.lure].name} back on`, 'info', 2800);
    }
    this.save.write();
    this.applyGear();
  }

  // Flies only work on fly rods (and the other way round). After a swap, tie on
  // the best matching lure you own, or pick up a matching rod.
  matchTackle(changed) {
    const s = this.save.data;
    const rod = GEAR_BY_ID[s.equipped.rod], lure = GEAR_BY_ID[s.equipped.lure];
    if (!!rod.fly === !!lure.fly) return;
    const fixSlot = changed === 'rod' ? 'lure' : 'rod';
    const want = changed === 'rod' ? !!rod.fly : !!lure.fly;
    const pick = GEAR[fixSlot].filter((g) => s.owned.includes(g.id) && !!g.fly === want).sort((a, b) => b.price - a.price)[0];
    if (pick) {
      s.equipped[fixSlot] = pick.id;
      setTimeout(() => this.ui.toast(fixSlot === 'lure' ? `Tied on your ${pick.name}` : `Switched to your ${pick.name}`, 'info', 2200), 150);
    }
  }

  onBoatBought(item) {
    // a bigger hull: bolt on the biggest engine you already own that fits it
    if (item.kind === 'motor') {
      const s = this.save.data;
      const best = GEAR.engine.filter((e) => s.owned.includes(e.id) && e.hp <= item.maxHP).sort((a, b) => b.hp - a.hp)[0];
      const cur = GEAR_BY_ID[s.equipped.engine];
      if (best && (!cur || best.hp > cur.hp)) {
        s.equipped.engine = best.id;
        setTimeout(() => this.ui.toast(`Your ${best.name} fits! Bolted onto the ${item.name}`, 'good', 3200), 1600);
      }
    }
    this.refreshBoat();
    this.ui.setMapAvailable(true);
    if (item.kind === 'row') {
      this.world.water.addRipple(this.boat.pos.x, this.boat.pos.z, 1.5);
      this.world.particles.splash(this.boat.pos.x, this.boat.pos.z, 1);
      setTimeout(() => this.ui.toast('Your rowboat is tied up at the end of the dock!', 'gold', 3500), 300);
      setTimeout(() => this.ui.toast('The world map is open: press M', 'info', 3500), 1500);
    } else if (AREA.boatKind === 'motor') {
      if (!this.player.mode || this.player.mode === 'foot') this.boat.moor();
      this.world.water.addRipple(this.boat.pos.x, this.boat.pos.z, 1.5);
      this.world.particles.splash(this.boat.pos.x, this.boat.pos.z, 1);
      setTimeout(() => this.ui.toast(`Your ${item.name} is tied up at the dock!`, 'gold', 3500), 300);
    } else {
      setTimeout(() => this.ui.toast(`The ${item.name} will be waiting at the lake marina!`, 'gold', 3800), 300);
      setTimeout(() => this.ui.toast('Open the map (M) to get a permit for Lake Mirren', 'info', 3800), 1700);
    }
  }

  openMap() {
    if (!this.save.data.boats.length && !this.save.data.dev) {
      this.ui.toast('Buy a rowboat from Gil to open the map', 'warn', 2200);
      this.audio.ui('deny');
      return;
    }
    this.panels.show('map');
  }

  // can this area be unlocked right now? returns { ok, reason }
  unlockStatus(id) {
    const a = AREA_BY_ID[id];
    const s = this.save.data;
    if (!a || a.fee == null) return { ok: false, reason: 'secret' };
    if (!PLAYABLE_AREAS[id]) return { ok: false, reason: 'soon' };
    if (a.boat && !s.boats.includes(a.boat)) return { ok: false, reason: 'boat' };
    if (a.needs) {
      const have = this.speciesCaught(a.needs.area);
      if (have < a.needs.species) return { ok: false, reason: 'species', have, need: a.needs.species };
    }
    if (s.money < a.fee) return { ok: false, reason: 'money' };
    return { ok: true };
  }

  // how many species from an area are in the fish log
  speciesCaught(areaId) {
    const log = this.save.data.log;
    return (AREA_FISH[areaId] || []).filter((f) => log[f.id]).length;
  }

  unlockArea(id) {
    const a = AREA_BY_ID[id];
    const s = this.save.data;
    if (!this.unlockStatus(id).ok) {
      this.audio.ui('deny');
      return;
    }
    s.money -= a.fee;
    s.unlockedAreas.push(id);
    this.save.write();
    this.ui.setMoney(s.money);
    this.audio.ui('buy');
    this.audio.fanfare(3);
    this.ui.toast(`${a.name} unlocked!`, 'gold', 3000);
    this.panels.render();
  }

  travel(id) {
    const s = this.save.data;
    if (id === s.currentArea || !(s.unlockedAreas.includes(id) || s.dev) || !PLAYABLE_AREAS[id]) return;
    s.currentArea = id;
    s.timeOfDay = this.dayT;
    this.save.write();
    this.panels.close();
    this.ui.travelOverlay(AREA_BY_ID[id].name);
    this.audio.ui('open');
    try {
      sessionStorage.setItem(AUTOSTART_KEY, '1');
    } catch (e) { /* ignore */ }
    setTimeout(() => location.reload(), 1400);
  }

  // Linked to a game code and played further on another computer? Take that
  // progress before starting (only while still on the title screen).
  async pullNewerProgress() {
    const remote = await this.cloud.newerInCloud();
    if (!remote || this.mode !== 'title') return;
    this.save.adopt(remote.data, this.save.data.cloudCode);
    location.reload();
  }

  resetSave() {
    this.save.reset();
    location.reload();
  }

  onBoarded() {
    this.cam.mode = 'boat';
    this.ui.setHint(this.boatHint());
    if (this.boat.canPole && AREA.flats) {
      if (!this.boat.poling) this.audio.engineStart();
      this.ui.toast(`W throttle · A/D steer · ${this.boat.engineHP} HP · R to pole silently`, 'info', 3200);
    } else if (this.boat.kind === 'motor') {
      this.audio.engineStart();
      this.ui.toast(`W throttle · S reverse · A/D steer · ${this.boat.engineHP} HP${AREA.currentAt ? ' · R anchor' : ''}`, 'info', 3000);
    } else this.ui.toast('W/S to row, A/D to turn. Stop rowing to cast!', 'info', 3000);
  }

  boatHint() {
    const boat = this.boat;
    if (boat.poling) return 'pole';
    if (boat.canPole && AREA.flats) return 'skiff';
    return boat.kind === 'motor' ? (AREA.currentAt ? 'river' : 'motor') : 'boat';
  }

  onLeftBoat() {
    this.cam.mode = 'follow';
    this.ui.setHint('foot');
  }

  onPanelClosed() {
    this.input.mouse.leftPressed = false;
  }

  start(arrived = false) {
    this.audio.init();
    this.audio.resume();
    this.audio.setMusic('idle');
    this.mode = 'play';
    this.panels.current = null;
    this.panels.backdrop.classList.remove('in');
    this.panels.backdrop.classList.add('hidden');
    this.ui.show(true);
    this.cam.curFocus.copy(this.player.pos);
    if (arrived) {
      // just travelled: start right behind the player
      this.cam.yaw = this.player.heading;
      this.ui.fadeIn();
    } else this.cam.startIntro(3.2, this.camera.position);
    const s = this.save.data;
    s.visited ??= [];
    const first = !s.visited.includes(AREA.id);
    if (first) {
      s.visited.push(AREA.id);
      if (AREA.id === 'pond') {
        // the coach card waits for the intro camera sweep to finish
        setTimeout(() => this.tutorial.maybeStart(), 3300);
      } else if (AREA.id === 'lake') {
        setTimeout(() => this.ui.toast('Welcome to Lake Mirren! Bea\'s Marina sells engines and lake gear.', 'info', 4500), 1200);
        setTimeout(() => this.ui.toast('Each part of the lake has its own fish. Watch the zone name up top!', 'info', 4500), 4000);
      } else if (AREA.id === 'river') {
        setTimeout(() => this.ui.toast("Welcome to Bramble River! Wren's Fly Shop is in the old mill.", 'info', 4500), 1200);
        setTimeout(() => this.ui.toast('Motor upriver against the current and wade the gravel bars (F) for trout.', 'info', 5000), 4200);
      } else if (AREA.id === 'coast') {
        setTimeout(() => this.ui.toast("Welcome to the Saltmarsh Coast! Dot's Fish Camp sells salt gear and the Flats Skiff.", 'info', 4800), 1200);
        setTimeout(() => this.ui.toast('Pole the skinny water along the grass for tailing reds. Creek mouths hold everything.', 'info', 5000), 4600);
        setTimeout(() => this.ui.toast('See a tail or a wake? Cast a few metres AHEAD of the fish, not on it.', 'info', 5000), 8200);
      }
      this.save.write();
    } else if (arrived) {
      setTimeout(() => this.ui.toast(`Welcome back to ${AREA.name}`, 'info', 2500), 600);
    }
  }

  // The shopkeeper calls out when you wander up to the shack.
  updateKeeperSpeech() {
    const keeper = this.world.keeper.root;
    this._keeperHead ??= new THREE.Vector3();
    const head = keeper.localToWorld(this._keeperHead.set(0, 2.25, 0));
    const d = Math.hypot(this.player.pos.x - head.x, this.player.pos.z - head.z);
    const near = this.player.mode === 'foot' && d < 7 && !this.panels.open && this.fishing.state === 'idle';
    if (near && !this._keeperLine) {
      const lines = AREA.shop.lines(this.isNight(), this.save.data.stats.caught);
      this._keeperLine = lines[Math.floor(Math.random() * lines.length)];
    } else if (!near && d > 9) this._keeperLine = null;
    this.ui.speech(near ? this._keeperLine : null, head, this.camera);
  }

  // ---------- per-frame ----------
  handleInteractions() {
    const { input, player, boat, fishing, ui, panels } = this;
    if (input.hit('Escape')) {
      if (panels.open) panels.close();
      else if (fishing.state === 'show') fishing.finishShow();
      else panels.show('pause');
      return;
    }
    if (panels.open) {
      if ((input.hit('Tab') && panels.open === 'log') || (input.hit('KeyM') && panels.open === 'map') || (input.hit('KeyI') && panels.open === 'tackle')) panels.close();
      ui.setPrompt(null);
      return;
    }
    if (input.hit('KeyI')) panels.show('tackle');
    if (input.hit('Tab')) panels.show('log');
    if (input.hit('KeyM')) this.openMap();

    let prompt = null, action = null;
    if (fishing.state === 'idle') {
      if (player.mode === 'foot') {
        const spot = AREA.shop.spot;
        if (Math.hypot(player.pos.x - spot.x, player.pos.z - spot.z) < 2.3) {
          prompt = AREA.shop.prompt;
          action = () => panels.show('shop');
        } else if (boat.owned && (AREA.onDeck(player.pos.x, player.pos.z) || AREA.wadeLanding) && Math.hypot(player.pos.x - boat.pos.x, player.pos.z - boat.pos.z) < (AREA.onDeck(player.pos.x, player.pos.z) ? 3.2 : 3.8)) {
          prompt = `Hop in the ${this.boatItem()?.name || 'boat'}`;
          action = () => player.boardBoat(boat);
        }
      } else if (player.mode === 'boat' && boat.speedAbs < 1.2) {
        const near = nearestDeckPoint(boat.pos.x, boat.pos.z);
        const wade = !(near.dist < 2.6) && AREA.wadeLanding?.(boat.pos.x, boat.pos.z);
        if (near.dist < 2.6) {
          prompt = 'Step onto the dock';
          action = () => {
            boat.speed = 0;
            boat.throttle = 0;
            boat.setAnchor(false);
            boat.setPoling(false);
            player.leaveBoat(clearDeckPoint(boat.pos.x, boat.pos.z));
          };
        } else if (wade) {
          prompt = `Wade in: ${wade.spot.name}`;
          action = () => {
            boat.speed = 0;
            boat.throttle = 0;
            // the boat stays put while you're out wading
            boat.setAnchor(true);
            player.leaveBoat(new THREE.Vector3(wade.x, AREA.groundY(wade.x, wade.z), wade.z));
            this.audio.splash(0.5);
            this.world.particles.splash(wade.x, wade.z, 0.5);
            this.world.water.addRipple(wade.x, wade.z, 1);
          };
        }
      }
    }
    // flats skiff: climb up on the platform and pole, or sit back down at the motor
    if (player.mode === 'boat' && boat.canPole && AREA.flats && input.hit('KeyR') && fishing.state === 'idle') {
      boat.setPoling(!boat.poling);
      boat.speed *= 0.4;
      this.audio.ui('tap');
      ui.setHint(boat.poling ? 'pole' : 'skiff');
      this._hint = null;
      ui.toast(boat.poling ? 'Up on the platform. Pole quietly with W/S, A/D to swing. Fish won\'t hear you.' : 'Back on the motor. Mind the shallows and the oysters!', 'info', 2400);
    }
    // drop or lift the anchor in the current
    if (player.mode === 'boat' && boat.kind === 'motor' && AREA.currentAt && input.hit('KeyR')) {
      boat.setAnchor(!boat.anchored);
      this.audio.splash(boat.anchored ? 0.45 : 0.25);
      this.world.water.addRipple(boat.pos.x, boat.pos.z, 0.8);
      ui.toast(boat.anchored ? 'Anchor down. Holding against the current.' : 'Anchor up. The river has you!', 'info', 1800);
    }
    ui.setPrompt(prompt);
    if (action && input.hit('KeyF')) action();
  }

  // Render one frame from an arbitrary vantage point (used by automated checks).
  debugView(px, py, pz, tx, ty, tz) {
    this.camera.position.set(px, py, pz);
    this.camera.lookAt(tx, ty, tz);
    this.world.update(0, this.time, this.camera, this.player.pos);
    this.composer.render();
  }

  // Advance the simulation by hand (used by automated checks).
  step(seconds, dt = 1 / 60) {
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.frame(dt, i === n - 1);
    this.clock.getDelta();
  }

  frame(fixedDt, render = true) {
    const dt = fixedDt ?? Math.min(this.clock.getDelta(), 1 / 20);
    this.time += dt;
    const t = this.time;
    sharedUniforms.uTime.value = t;
    const { input, player, boat, fishing, cam, world } = this;
    this.dayT = (this.dayT + dt / DAY_LENGTH) % 1;
    this.renderer.toneMappingExposure = world.setTime(this.dayT);
    this.ui.setClock(world.dayName, this.dayT);
    this.saveTimer += dt;
    if (this.saveTimer > 10 && this.mode === 'play') {
      this.saveTimer = 0;
      this.save.data.timeOfDay = this.dayT;
      this.save.write();
    }

    if (this.mode === 'title') {
      if (input.hit('Escape') && this.panels.open !== 'title') this.panels.close();
      AREA.titleCamera(t, this.camera);
      player.update(dt, t, input, cam.yaw, false);
      boat.update(dt, t, null);
      world.update(dt, t, this.camera, player.pos);
      this.audio.updateAmbience(dt);
      if (render) this.composer.render();
      input.endFrame();
      return;
    }

    this.handleInteractions();
    const free = !this.panels.open && fishing.state === 'idle';
    const inBoat = player.mode === 'boat';
    const drive = inBoat && free ? { throttle: input.axis('KeyS', 'KeyW'), turn: input.axis('KeyA', 'KeyD') } : inBoat ? { throttle: 0, turn: 0 } : null;
    // touching the throttle hauls the anchor up
    if (boat.anchored && drive && drive.throttle !== 0) {
      boat.setAnchor(false);
      this.ui.toast('Anchor up', 'info', 1200);
    }
    // wading: little rings around your legs as you move
    if (player.mode === 'foot' && AREA.wading?.(player.pos.x, player.pos.z)) {
      this._wadeT = (this._wadeT ?? 0) - dt;
      if (this._wadeT <= 0 && player.speed > 0.3) {
        this._wadeT = 0.3;
        this.world.water.addRipple(player.pos.x, player.pos.z, 0.45);
      } else if (this._wadeT <= -1.6) {
        this._wadeT = 0;
        this.world.water.addRipple(player.pos.x, player.pos.z, 0.25);
      }
    }
    boat.update(dt, t, drive);
    player.update(dt, t, input, cam.yaw, free && player.mode === 'foot');
    // in the boat the angler faces the bow unless fishing re-aims this frame
    if (inBoat) player.aimHeading = null;
    fishing.update(dt, t);
    this.tutorial.update(dt);

    const hintMode = fishing.state === 'reeling' ? 'reel' : fishing.state === 'charging' && fishing.flyCast ? 'flycast' : ['waiting', 'nibble', 'bite'].includes(fishing.state) ? (fishing.topwater ? 'topwater' : 'wait') : inBoat ? this.boatHint() : 'foot';
    if (hintMode !== this._hint) {
      this._hint = hintMode;
      this.ui.setHint(hintMode);
    }

    const camInput = this.panels.open
      ? null
      : { dragX: input.mouse.dx, dragY: input.mouse.dy, zoom: fishing.state === 'reeling' ? 0 : input.zoom, keyYaw: input.axis('ArrowLeft', 'ArrowRight') + input.axis('KeyQ', 'KeyE') };
    const opts = {};
    if (inBoat && boat.speedAbs > 0.2 && !input.mouse.right && !camInput?.keyYaw) {
      opts.followYaw = boat.heading;
      opts.followStrength = Math.min(boat.kind === 'motor' ? 2.6 : 1.6, boat.speedAbs * 0.8);
    }
    if (inBoat && boat.kind === 'motor') {
      // pull back and widen a little at speed
      opts.extraDist = Math.min(4, boat.speedAbs * 0.35);
      cam.fovTarget = 52 + Math.min(6, boat.speedAbs * 0.5);
    } else if (fishing.state !== 'charging') cam.fovTarget = 52;
    if (cam.mode === 'show') opts.showYaw = player.heading + Math.PI;
    cam.update(dt, player.pos, camInput, opts);

    world.update(dt, t, this.camera, player.pos);
    this.updateKeeperSpeech();
    // zone + speed readouts
    const zone = AREA.zoneAt(inBoat ? boat.pos.x : fishing.state !== 'idle' ? fishing.bobPos.x : player.pos.x, inBoat ? boat.pos.z : fishing.state !== 'idle' ? fishing.bobPos.z : player.pos.z);
    this.ui.setArea(AREA.name, zone?.name);
    this.ui.setSpeed(inBoat && boat.kind === 'motor' && !boat.poling ? { speed: boat.speedAbs, hp: boat.engineHP, top: boat.topSpeed } : null);
    this.dev.update();
    this.ui.update(dt);
    this.audio.updateAmbience(dt);
    if (render) this.composer.render();
    input.endFrame();
  }
}

new Game().init().catch((e) => {
  console.error(e);
  const l = document.getElementById('loading');
  if (l) l.textContent = 'Something went wrong: ' + e.message;
});
