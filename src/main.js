import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import './style.css';
import { createWorld } from './world/index.js';
import { sharedUniforms } from './world/materials.js';
import { SHORE_Z } from './world/terrain.js';
import { SHOP_SPOT, DOCK, PLATFORM, onDeck } from './world/layout.js';
import { Player } from './actors/player.js';
import { Boat } from './actors/boat.js';
import { Fishing } from './fishing/fishing.js';
import { CameraRig } from './camera.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Save } from './save.js';
import { HUD } from './ui/hud.js';
import { Panels } from './ui/panels.js';
import { applyUiScale } from './ui/scale.js';
import { GEAR_BY_ID } from './data/gear.js';
import { FISH_BY_ID } from './data/fish.js';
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

// nearest point on the dock deck to (x, z), for stepping off the boat
function nearestDeckPoint(x, z) {
  const rects = [
    { minX: -DOCK.width / 2 + 0.35, maxX: DOCK.width / 2 - 0.35, minZ: DOCK.zEnd, maxZ: SHORE_Z + 1 },
    { minX: -PLATFORM.width / 2 + 0.4, maxX: PLATFORM.width / 2 - 0.4, minZ: PLATFORM.zMin + 0.4, maxZ: PLATFORM.zMax - 0.2 },
  ];
  let best = null, bd = Infinity;
  for (const r of rects) {
    const px = Math.min(r.maxX, Math.max(r.minX, x));
    const pz = Math.min(r.maxZ, Math.max(r.minZ, z));
    const d = Math.hypot(px - x, pz - z);
    if (d < bd) {
      bd = d;
      best = new THREE.Vector3(px, 0.95, pz);
    }
  }
  return { point: best, dist: bd };
}

class Game {
  async init() {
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
    this.camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 1200);

    // signs are drawn to canvases, so wait (briefly) for the webfont
    try {
      await Promise.race([document.fonts.load('700 64px Fredoka'), new Promise((r) => setTimeout(r, 1500))]);
    } catch (e) { /* fall back to system font */ }

    this.save = new Save();
    this.audio = new AudioEngine();
    this.audio.settings = { ...this.audio.settings, ...this.save.data.settings };
    this.input = new Input(renderer.domElement);
    this.world = createWorld(this.scene);
    this.player = new Player(this);
    this.boat = new Boat(this);
    this.cam = new CameraRig(this.camera);
    this.world.shack.group.updateMatrixWorld(true);
    this.cam.obstacles.push(new THREE.Box3().setFromObject(this.world.shack.group).expandByScalar(0.2));
    this.fishing = new Fishing(this);

    const uiRoot = document.getElementById('ui');
    this.ui = new HUD(uiRoot);
    this.panels = new Panels(uiRoot, this);
    this.ui.onAction = (a) => {
      if (a === 'log') this.panels.show('log');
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

    // restore progress
    const s = this.save.data;
    this.ui.setMoney(s.money, false);
    this.applyGear();
    if (s.boats.includes('boat_rowboat')) {
      this.boat.setOwned(true);
      this.ui.setMapAvailable(true);
    }

    applyUiScale();
    addEventListener('resize', () => this.resize());
    this.mode = 'title';
    this.time = 0;
    this.dayT = s.timeOfDay ?? 0.45;
    this.saveTimer = 0;
    this.clock = new THREE.Clock();
    this.panels.show('title');
    document.getElementById('loading').classList.add('done');
    window.__game = this;
    this.fishById = FISH_BY_ID; // handy for automated checks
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
    return { rod: GEAR_BY_ID[e.rod], reel: GEAR_BY_ID[e.reel], line: GEAR_BY_ID[e.line], lure: GEAR_BY_ID[e.lure] };
  }

  uiBlocking() {
    return !!this.panels.open || this.mode !== 'play';
  }

  canFish() {
    if (this.mode !== 'play' || this.panels.open) return false;
    if (this.player.mode === 'transition') return false;
    if (this.player.mode === 'boat') return this.boat.speedAbs < 0.5 && this.boat.rowing < 0.3;
    return true;
  }

  applyGear() {
    const g = this.gear();
    this.player.rod.setColors(g.rod.color, g.reel.color);
    this.ui.setGear(g);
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
      this.onBoatBought();
    } else {
      s.owned.push(item.id);
      s.equipped[slot] = item.id;
      this.applyGear();
      this.ui.toast(`Equipped the ${item.name}!`, 'good', 2000);
    }
    this.save.write();
    this.ui.setMoney(s.money);
    this.audio.ui('buy');
  }

  equip(slot, item) {
    this.save.data.equipped[slot] = item.id;
    this.save.write();
    this.applyGear();
    this.audio.ui('tap');
  }

  onBoatBought() {
    this.boat.setOwned(true);
    this.ui.setMapAvailable(true);
    this.world.water.addRipple(this.boat.pos.x, this.boat.pos.z, 1.5);
    this.world.particles.splash(this.boat.pos.x, this.boat.pos.z, 1);
    setTimeout(() => this.ui.toast('Your rowboat is tied up at the end of the dock!', 'gold', 3500), 300);
    setTimeout(() => this.ui.toast('The world map is open: press M', 'info', 3500), 1500);
  }

  openMap() {
    if (!this.save.data.boats.length) {
      this.ui.toast('Buy a rowboat from Gil to open the map', 'warn', 2200);
      this.audio.ui('deny');
      return;
    }
    this.panels.show('map');
  }

  travel(id) {
    if (id === this.save.data.currentArea) return;
    this.panels.close();
  }

  resetSave() {
    this.save.reset();
    location.reload();
  }

  onBoarded() {
    this.cam.mode = 'boat';
    this.ui.setHint('boat');
    this.ui.toast('W/S to row, A/D to turn. Stop rowing to cast!', 'info', 3000);
  }

  onLeftBoat() {
    this.cam.mode = 'follow';
    this.ui.setHint('foot');
  }

  onPanelClosed() {
    this.input.mouse.leftPressed = false;
  }

  start() {
    this.audio.init();
    this.audio.resume();
    this.audio.setMusic('idle');
    this.mode = 'play';
    this.panels.current = null;
    this.panels.backdrop.classList.remove('in');
    this.panels.backdrop.classList.add('hidden');
    this.ui.show(true);
    this.cam.curFocus.copy(this.player.pos);
    this.cam.startIntro(3.2, this.camera.position);
    if (!this.save.data.seenTutorial) {
      setTimeout(() => this.ui.toast("Welcome to Willow Pond! Gil's shop is just behind you.", 'info', 4000), 1800);
      setTimeout(() => this.ui.toast('Hold left click to charge a cast, release to throw', 'info', 4500), 4200);
      this.save.data.seenTutorial = true;
      this.save.write();
    }
  }

  // Gil calls out when you wander up to the shack.
  updateGilSpeech() {
    const gil = this.world.gil.root;
    this._gilHead ??= new THREE.Vector3();
    const head = gil.localToWorld(this._gilHead.set(0, 2.25, 0));
    const d = Math.hypot(this.player.pos.x - head.x, this.player.pos.z - head.z);
    const near = this.player.mode === 'foot' && d < 7 && !this.panels.open && this.fishing.state === 'idle';
    if (near && !this._gilLine) {
      const night = this.isNight();
      const lines = night
        ? ['Still up? The catfish sure are.', "Lantern's lit. Come on over!", "Night fishin' is the best fishin'."]
        : this.save.data.stats.caught === 0
          ? ['Howdy! New to the pond?', 'Hold to cast, then wait for the dunk!', "Come see what I've got!"]
          : ['Back again? Nice!', 'Got some new tackle in!', 'Heard a big one splash out yonder.', 'Bring me something good!'];
      this._gilLine = lines[Math.floor(Math.random() * lines.length)];
    } else if (!near && d > 9) this._gilLine = null;
    this.ui.speech(near ? this._gilLine : null, head, this.camera);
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
      if ((input.hit('Tab') && panels.open === 'log') || (input.hit('KeyM') && panels.open === 'map')) panels.close();
      ui.setPrompt(null);
      return;
    }
    if (input.hit('Tab')) panels.show('log');
    if (input.hit('KeyM')) this.openMap();

    let prompt = null, action = null;
    if (fishing.state === 'idle') {
      if (player.mode === 'foot') {
        if (Math.hypot(player.pos.x - SHOP_SPOT.x, player.pos.z - SHOP_SPOT.z) < 2.3) {
          prompt = "Talk to Gil: Bait & Tackle";
          action = () => panels.show('shop');
        } else if (boat.owned && onDeck(player.pos.x, player.pos.z) && Math.hypot(player.pos.x - boat.pos.x, player.pos.z - boat.pos.z) < 3) {
          prompt = 'Hop in the rowboat';
          action = () => player.boardBoat(boat);
        }
      } else if (player.mode === 'boat' && boat.speedAbs < 1.2) {
        const near = nearestDeckPoint(boat.pos.x, boat.pos.z);
        if (near.dist < 2.4) {
          prompt = 'Step onto the dock';
          action = () => {
            boat.speed = 0;
            player.leaveBoat(near.point);
          };
        }
      }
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
      const a = t * 0.04;
      this.camera.position.set(Math.sin(a) * 22 - 6, 9 + Math.sin(t * 0.1), SHORE_Z - 32 + Math.cos(a) * 6);
      this.camera.lookAt(2, 1.5, SHORE_Z);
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
    const drive = inBoat && free ? { throttle: input.axis('KeyS', 'KeyW'), turn: input.axis('KeyA', 'KeyD') } : null;
    boat.update(dt, t, drive);
    player.update(dt, t, input, cam.yaw, free && player.mode === 'foot');
    // in the boat the angler faces the bow unless fishing re-aims this frame
    if (inBoat) player.aimHeading = null;
    fishing.update(dt, t);

    const hintMode = fishing.state === 'reeling' ? 'reel' : ['waiting', 'nibble', 'bite'].includes(fishing.state) ? 'wait' : inBoat ? 'boat' : 'foot';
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
      opts.followStrength = Math.min(1.6, boat.speedAbs * 0.8);
    }
    if (cam.mode === 'show') opts.showYaw = player.heading + Math.PI;
    cam.update(dt, player.pos, camInput, opts);

    world.update(dt, t, this.camera, player.pos);
    this.updateGilSpeech();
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
