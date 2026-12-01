// Every sound in the game is synthesized here: no audio files to load.
// Music + rhythm notes are scheduled on the AudioContext clock so the reel
// minigame stays locked to what the player hears.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// gentle I - vi - IV - V in C, voiced as midi notes
const IDLE_CHORDS = [
  [48, 55, 64, 67, 72],
  [45, 52, 60, 64, 69],
  [41, 48, 57, 60, 65],
  [43, 50, 59, 62, 67],
];
const PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.settings = { master: 0.8, music: 0.55, sfx: 0.85 };
    this.offset = 0; // perf-clock -> audio-clock offset (seconds)
    this.music = { mode: 'off', nextTime: 0, step: 0 };
    this.groove = null;
    this.ambT = { bird: 3, frog: 6, lap: 0.5 };
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.ambBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.ambBus.connect(this.master);
    // soft room reverb for the music bus
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(2.2);
    const wet = ctx.createGain();
    wet.gain.value = 0.25;
    this.musicBus.connect(this.reverb);
    this.reverb.connect(wet).connect(this.master);

    this.noise = this.makeNoise(2);
    this.applyVolumes();
    this.startAmbience();
    this.syncClock(true);
  }

  resume() {
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    this.master.gain.value = s.master;
    this.musicBus.gain.value = s.music * 0.7;
    this.sfxBus.gain.value = s.sfx;
    this.ambBus.gain.value = s.sfx * 0.8;
  }

  setVolumes(s) {
    Object.assign(this.settings, s);
    this.applyVolumes();
  }

  // ---- clock ----
  // Estimate of "what audio time is currently being heard", smoothed.
  syncClock(hard = false) {
    if (!this.ctx) return;
    const perf = performance.now() / 1000;
    let audioNow = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    const ts = this.ctx.getOutputTimestamp ? this.ctx.getOutputTimestamp() : null;
    if (ts && ts.performanceTime > 0) audioNow = ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
    const target = audioNow - perf;
    if (hard || Math.abs(target - this.offset) > 0.08) this.offset = target;
    else this.offset += (target - this.offset) * 0.05;
  }

  now() {
    // automated checks can drive the rhythm clock by hand
    if (this.testClock !== undefined) return this.testClock;
    return performance.now() / 1000 + this.offset;
  }

  // ---- buffers ----
  makeNoise(seconds) {
    const len = this.ctx.sampleRate * seconds;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  makeImpulse(seconds) {
    const len = this.ctx.sampleRate * seconds;
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  // ---- primitives ----
  env(gainNode, t, attack, peak, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  noiseBurst({ t, dur = 0.2, type = 'bandpass', freq = 1000, q = 1, peak = 0.3, attack = 0.005, bus, sweepTo }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, attack, peak, dur);
    src.connect(f).connect(g).connect(bus || this.sfxBus);
    src.start(t, Math.random() * 1.5);
    src.stop(t + attack + dur + 0.05);
  }

  tone({ t, freq, type = 'sine', dur = 0.3, peak = 0.2, attack = 0.005, to, bus, filter }) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    this.env(g, t, attack, peak, dur);
    let node = o;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filter;
      node.connect(f);
      node = f;
    }
    node.connect(g).connect(bus || this.sfxBus);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  pluck(freq, t, peak = 0.16, dur = 1.1, bus) {
    this.tone({ t, freq, type: 'triangle', dur, peak, attack: 0.004, bus: bus || this.musicBus, filter: 2600 });
    this.tone({ t, freq: freq * 2.005, type: 'sine', dur: dur * 0.35, peak: peak * 0.35, attack: 0.002, bus: bus || this.musicBus });
  }

  // ---- sfx ----
  get t() {
    return this.ctx ? this.ctx.currentTime + 0.005 : 0;
  }

  splash(size = 1) {
    if (!this.ctx) return;
    const t = this.t;
    this.noiseBurst({ t, dur: 0.25 + size * 0.2, freq: 900, sweepTo: 300, q: 0.7, peak: 0.25 * size });
    this.noiseBurst({ t: t + 0.02, dur: 0.15, type: 'highpass', freq: 3000, peak: 0.08 * size });
    this.tone({ t, freq: 160, to: 60, dur: 0.18, peak: 0.25 * size });
  }

  plop(strength = 1) {
    if (!this.ctx) return;
    const t = this.t;
    this.tone({ t, freq: 700 + Math.random() * 200, to: 220, dur: 0.09, peak: 0.18 * strength });
    this.noiseBurst({ t, dur: 0.06, freq: 1500, q: 2, peak: 0.05 * strength });
  }

  // topwater popper: a hollow "bloop" plus a little spray
  chug(strength = 1) {
    if (!this.ctx) return;
    const t = this.t;
    this.tone({ t, freq: 420 + Math.random() * 80, to: 130, dur: 0.12, peak: 0.2 * strength });
    this.noiseBurst({ t, dur: 0.1, freq: 1100, sweepTo: 500, q: 1.5, peak: 0.12 * strength });
    this.noiseBurst({ t: t + 0.03, dur: 0.12, type: 'highpass', freq: 3500, peak: 0.05 * strength });
  }

  whoosh() {
    if (!this.ctx) return;
    this.noiseBurst({ t: this.t, dur: 0.35, freq: 400, sweepTo: 2200, q: 1.2, peak: 0.18, attack: 0.08 });
  }

  zing(dur = 0.7) {
    if (!this.ctx) return;
    const t = this.t;
    const n = Math.floor(dur * 40);
    for (let i = 0; i < n; i++) {
      this.noiseBurst({ t: t + i * (dur / n) * (1 + i / n), dur: 0.015, type: 'highpass', freq: 5000, peak: 0.06 * (1 - i / n) });
    }
  }

  reelClick(dir = 1) {
    if (!this.ctx) return;
    const t = this.t;
    for (let i = 0; i < 3; i++) this.noiseBurst({ t: t + i * 0.025, dur: 0.012, type: 'bandpass', freq: dir > 0 ? 4200 : 2800, q: 6, peak: 0.09 });
  }

  hitNote(index, judgement, dir) {
    if (!this.ctx) return;
    const t = this.t;
    const n = PENTA[Math.min(PENTA.length - 1, index % PENTA.length)] + (dir < 0 ? -12 : 0);
    const peak = judgement === 'perfect' ? 0.22 : 0.15;
    this.pluck(NOTE(n), t, peak, 0.6, this.sfxBus);
    if (judgement === 'perfect') this.tone({ t, freq: NOTE(n + 12), type: 'sine', dur: 0.25, peak: 0.05 });
    this.reelClick(dir);
  }

  comboChime(combo) {
    if (!this.ctx) return;
    const t = this.t;
    const base = 76 + Math.min(12, combo / 10 * 2);
    [0, 4, 7, 12].forEach((s, i) => this.pluck(NOTE(base + s), t + i * 0.05, 0.09, 0.6, this.sfxBus));
  }

  miss() {
    if (!this.ctx) return;
    const t = this.t;
    this.tone({ t, freq: 140, to: 90, type: 'square', dur: 0.12, peak: 0.06, filter: 600 });
    this.noiseBurst({ t, dur: 0.1, freq: 300, q: 1, peak: 0.12 });
  }

  creak(amount) {
    if (!this.ctx) return;
    this.tone({ t: this.t, freq: 70 + Math.random() * 30, type: 'sawtooth', dur: 0.18, peak: 0.03 * amount, filter: 900 });
  }

  snap() {
    if (!this.ctx) return;
    const t = this.t;
    this.noiseBurst({ t, dur: 0.08, type: 'highpass', freq: 2500, peak: 0.4 });
    this.tone({ t, freq: 900, to: 120, type: 'sawtooth', dur: 0.5, peak: 0.12, filter: 3000 });
    this.tone({ t: t + 0.05, freq: 300, to: 80, type: 'triangle', dur: 0.6, peak: 0.12 });
  }

  bite() {
    if (!this.ctx) return;
    const t = this.t;
    this.tone({ t, freq: 520, to: 180, dur: 0.12, peak: 0.25 });
    this.pluck(NOTE(84), t + 0.02, 0.18, 0.5, this.sfxBus);
    this.pluck(NOTE(91), t + 0.1, 0.16, 0.6, this.sfxBus);
  }

  coin(count = 1) {
    if (!this.ctx) return;
    const t = this.t;
    for (let i = 0; i < Math.min(count, 8); i++) {
      this.tone({ t: t + i * 0.07, freq: 1318, dur: 0.12, peak: 0.08 });
      this.tone({ t: t + i * 0.07 + 0.04, freq: 1760, dur: 0.25, peak: 0.08 });
    }
  }

  fanfare(stars = 1) {
    if (!this.ctx) return;
    const t = this.t;
    const seq = [72, 76, 79, 84, 88, 91].slice(0, 2 + stars);
    seq.forEach((n, i) => this.pluck(NOTE(n), t + i * 0.09, 0.18, 1.0, this.sfxBus));
    if (stars >= 3) [60, 64, 67].forEach((n) => this.tone({ t: t + seq.length * 0.09, freq: NOTE(n), type: 'triangle', dur: 1.4, peak: 0.07, attack: 0.05 }));
  }

  ui(kind = 'tap') {
    if (!this.ctx) return;
    const t = this.t;
    if (kind === 'tap') this.tone({ t, freq: 880, to: 1200, dur: 0.06, peak: 0.07 });
    else if (kind === 'open') { this.tone({ t, freq: 500, to: 900, dur: 0.12, peak: 0.08 }); this.noiseBurst({ t, dur: 0.1, freq: 2000, peak: 0.03 }); }
    else if (kind === 'close') this.tone({ t, freq: 800, to: 450, dur: 0.1, peak: 0.07 });
    else if (kind === 'deny') this.tone({ t, freq: 220, to: 180, type: 'square', dur: 0.12, peak: 0.05, filter: 900 });
    else if (kind === 'buy') { this.coin(3); this.pluck(NOTE(79), t + 0.2, 0.14, 0.8, this.sfxBus); }
  }

  footstep(surface = 'wood') {
    if (!this.ctx) return;
    const t = this.t;
    if (surface === 'wood') {
      this.tone({ t, freq: 150 + Math.random() * 30, to: 90, dur: 0.07, peak: 0.12, type: 'triangle' });
      this.noiseBurst({ t, dur: 0.04, freq: 700, q: 2, peak: 0.05 });
    } else if (surface === 'water') {
      // sloshing through the shallows
      this.noiseBurst({ t, dur: 0.22, freq: 900 + Math.random() * 300, sweepTo: 400, q: 0.8, peak: 0.07 });
      this.tone({ t, freq: 260 + Math.random() * 60, to: 120, dur: 0.08, peak: 0.05 });
    } else {
      this.noiseBurst({ t, dur: 0.08, freq: 1800 + Math.random() * 600, q: 0.6, peak: 0.035 });
    }
  }

  oar() {
    if (!this.ctx) return;
    const t = this.t;
    this.noiseBurst({ t, dur: 0.35, freq: 600, sweepTo: 250, q: 0.8, peak: 0.1, attack: 0.04 });
    this.tone({ t: t + 0.02, freq: 110, to: 70, dur: 0.15, peak: 0.06 });
  }

  bump(strength = 0.5) {
    if (!this.ctx) return;
    const t = this.t;
    this.tone({ t, freq: 110, to: 55, dur: 0.25, peak: 0.25 * strength + 0.05, type: 'triangle' });
    this.noiseBurst({ t, dur: 0.2, freq: 500, q: 1, peak: 0.12 * strength + 0.03 });
  }

  // ---- outboard engine: a continuous drone driven every frame while aboard ----
  // Steady rush of running water (rivers). level 0..1 sets how loud it is.
  setRiver(level) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (!this.river) {
      const mk = (freq, q, type) => {
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(f).connect(g).connect(this.ambBus);
        src.start();
        return g;
      };
      // a low rumble plus a hissing top end
      this.river = { low: mk(420, 0.6, 'lowpass'), high: mk(2600, 0.5, 'bandpass') };
    }
    const now = ctx.currentTime;
    this.river.low.gain.setTargetAtTime(0.05 + level * 0.22, now, 0.6);
    this.river.high.gain.setTargetAtTime(0.012 + level * 0.06, now, 0.6);
  }

  setEngine(rpm, load, hp) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    if (!this.eng) {
      const g = ctx.createGain();
      g.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 2;
      const o1 = ctx.createOscillator();
      o1.type = 'sawtooth';
      const o2 = ctx.createOscillator();
      o2.type = 'square';
      const o2g = ctx.createGain();
      o2g.gain.value = 0.5;
      // a slow wobble so it sputters like a small two-stroke
      const wob = ctx.createOscillator();
      wob.frequency.value = 11;
      const wobG = ctx.createGain();
      wobG.gain.value = 0.25;
      const am = ctx.createGain();
      am.gain.value = 0.75;
      wob.connect(wobG).connect(am.gain);
      const noise = ctx.createBufferSource();
      noise.buffer = this.noise;
      noise.loop = true;
      const ng = ctx.createGain();
      ng.gain.value = 0.25;
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 900;
      o1.connect(lp);
      o2.connect(o2g).connect(lp);
      noise.connect(nf).connect(ng).connect(lp);
      lp.connect(am).connect(g).connect(this.sfxBus);
      [o1, o2, wob, noise].forEach((n) => n.start());
      this.eng = { g, lp, o1, o2, wob, ng };
    }
    const e = this.eng;
    const now = ctx.currentTime;
    const f = 34 + rpm * 90 + hp * 0.5;
    e.o1.frequency.setTargetAtTime(f, now, 0.08);
    e.o2.frequency.setTargetAtTime(f * 0.5, now, 0.08);
    e.wob.frequency.setTargetAtTime(9 + rpm * 20, now, 0.1);
    e.lp.frequency.setTargetAtTime(300 + rpm * 1500, now, 0.08);
    e.ng.gain.setTargetAtTime(0.15 + load * 0.35, now, 0.1);
    e.g.gain.setTargetAtTime(0.03 + rpm * 0.08, now, 0.08);
    this.engLast = now;
  }

  engineStart() {
    if (!this.ctx) return;
    const t = this.t;
    for (let i = 0; i < 3; i++) this.noiseBurst({ t: t + i * 0.09, dur: 0.07, freq: 600 + i * 150, q: 2, peak: 0.12 });
    this.tone({ t: t + 0.25, freq: 45, to: 80, type: 'sawtooth', dur: 0.4, peak: 0.1, filter: 900 });
  }

  // ---- ambience ----
  startAmbience() {
    const ctx = this.ctx;
    const wind = ctx.createBufferSource();
    wind.buffer = this.makeNoise(4);
    wind.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const wg = ctx.createGain();
    wg.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.03;
    lfo.connect(lfoGain).connect(wg.gain);
    wind.connect(lp).connect(wg).connect(this.ambBus);
    wind.start();
    lfo.start();
    // leaves rustle: higher band, quieter
    const leaves = ctx.createBufferSource();
    leaves.buffer = wind.buffer;
    leaves.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3500;
    bp.Q.value = 0.5;
    const lg = ctx.createGain();
    lg.gain.value = 0.012;
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.11;
    const lfo2g = ctx.createGain();
    lfo2g.gain.value = 0.01;
    lfo2.connect(lfo2g).connect(lg.gain);
    leaves.connect(bp).connect(lg).connect(this.ambBus);
    leaves.start(0, 1.3);
    lfo2.start();
  }

  chirp(t, base) {
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const s = t + i * (0.09 + Math.random() * 0.05);
      this.tone({ t: s, freq: base, to: base * (1.25 + Math.random() * 0.3), dur: 0.06, peak: 0.025, bus: this.ambBus });
    }
  }

  // the haunting two-note wail of a loon across the water
  loon(volume = 1) {
    if (!this.ctx) return;
    const t = this.t;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(620, t);
    o.frequency.linearRampToValueAtTime(880, t + 0.5);
    o.frequency.setValueAtTime(880, t + 1.1);
    o.frequency.linearRampToValueAtTime(740, t + 1.4);
    o.frequency.linearRampToValueAtTime(980, t + 1.9);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.5;
    const vibG = ctx.createGain();
    vibG.gain.value = 12;
    vib.connect(vibG).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.03 * volume, t + 0.25);
    g.gain.setValueAtTime(0.03 * volume, t + 1.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    o.connect(g).connect(this.ambBus);
    g.connect(this.reverb);
    o.start(t);
    vib.start(t);
    o.stop(t + 2.7);
    vib.stop(t + 2.7);
  }

  croak(t) {
    const pulses = 2 + Math.floor(Math.random() * 3);
    const f = 85 + Math.random() * 40;
    for (let i = 0; i < pulses; i++) {
      this.tone({ t: t + i * 0.11, freq: f, to: f * 0.85, type: 'sawtooth', dur: 0.08, peak: 0.045, filter: 500, bus: this.ambBus });
    }
  }

  updateAmbience(dt) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.syncClock();
    const a = this.ambT;
    a.bird -= dt;
    a.frog -= dt;
    a.lap -= dt;
    if (a.bird <= 0) {
      a.bird = 2.5 + Math.random() * 6;
      this.chirp(this.t, 2600 + Math.random() * 1800);
    }
    if (a.frog <= 0) {
      a.frog = 5 + Math.random() * 12;
      this.croak(this.t);
    }
    if (a.lap <= 0) {
      a.lap = 0.9 + Math.random() * 1.6;
      this.noiseBurst({ t: this.t, dur: 0.6, freq: 380 + Math.random() * 200, sweepTo: 250, q: 0.9, peak: 0.022, attack: 0.25, bus: this.ambBus });
    }
    this.updateMusic();
    // engine falls silent when nobody is driving
    if (this.eng && this.ctx.currentTime - (this.engLast || 0) > 0.15) this.eng.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
  }

  // ---- music ----
  setMusic(mode) {
    if (!this.ctx) return;
    if (mode === this.music.mode) return;
    this.music.mode = mode;
    this.music.nextTime = this.ctx.currentTime + 0.1;
    this.music.step = 0;
  }

  // Rhythm minigame backing track, locked to the chart's start time.
  startGroove(bpm, startTime, intensity) {
    this.groove = { bpm, startTime, intensity, nextBeat: 0 };
    this.setMusic('groove');
  }

  // switch the backing track to a new tempo from time `at` onward (a fish's surge)
  changeTempo(bpm, startTime, at, intensity) {
    if (this.groove) this.groove.next = { bpm, startTime, at, intensity };
  }

  stopGroove() {
    this.groove = null;
    this.setMusic('idle');
  }

  updateMusic() {
    const ctx = this.ctx;
    const ahead = ctx.currentTime + 0.25;
    if (this.music.mode === 'idle') {
      const stepDur = 60 / 72 / 2; // eighth notes at 72bpm
      while (this.music.nextTime < ahead) {
        const s = this.music.step;
        const chord = IDLE_CHORDS[Math.floor(s / 16) % 4];
        const pattern = [0, 2, 3, 4, 1, 3, 2, 4, 0, 2, 3, 4, 2, 3, 4, 3];
        const t = this.music.nextTime;
        const idx = s % 16;
        // lazy guitar: skip some notes so it breathes
        if (idx === 0) this.pluck(NOTE(chord[0] - 12), t, 0.1, 2.2);
        if (Math.random() > 0.18 || idx % 4 === 0) this.pluck(NOTE(chord[pattern[idx]]), t + (idx % 2 ? 0.02 : 0), 0.055, 1.6);
        if (idx === 8 && Math.random() < 0.4) this.pluck(NOTE(chord[4] + 12), t, 0.035, 1.8);
        this.music.nextTime += stepDur;
        this.music.step++;
      }
    } else if (this.music.mode === 'groove' && this.groove) {
      const g = this.groove;
      let spb = 60 / g.bpm;
      // schedule on eighths relative to the chart start (beat 0 = count-in start)
      while (g.startTime + (g.nextBeat / 2) * spb < ahead) {
        if (g.next && g.startTime + (g.nextBeat / 2) * spb >= g.next.at - 0.001) {
          const n = g.next;
          g.next = null;
          g.bpm = n.bpm;
          g.startTime = n.startTime;
          g.intensity = n.intensity;
          spb = 60 / g.bpm;
          g.nextBeat = Math.round(((n.at - n.startTime) / spb) * 2);
          continue;
        }
        const half = g.nextBeat;
        const t = g.startTime + (half / 2) * spb;
        if (t >= ctx.currentTime - 0.01) {
          const beat = half / 2;
          const inBar = beat % 4;
          const bar = Math.floor(beat / 4);
          const chord = IDLE_CHORDS[bar % 4];
          if (half % 2 === 0) {
            if (inBar === 0 || inBar === 2) this.kick(t);
            if (inBar === 1 || inBar === 3) this.clap(t);
            if (inBar === 0) this.bass(NOTE(chord[0] - 12), t, spb * 1.8);
            if (inBar === 2) this.bass(NOTE(chord[1] - 12), t, spb * 1.5);
          }
          this.hat(t, half % 2 ? 0.025 : 0.04);
          if (g.intensity >= 3 && half % 2) this.hat(t + spb / 4, 0.015);
          if (half % 4 === 2) this.pluck(NOTE(chord[2 + (bar % 2)]), t, 0.04, 0.5);
        }
        g.nextBeat++;
      }
    }
  }

  kick(t) {
    this.tone({ t, freq: 140, to: 45, dur: 0.22, peak: 0.42, bus: this.musicBus });
  }
  clap(t) {
    this.noiseBurst({ t, dur: 0.12, freq: 1600, q: 0.8, peak: 0.12, bus: this.musicBus });
  }
  hat(t, peak = 0.035) {
    this.noiseBurst({ t, dur: 0.03, type: 'highpass', freq: 7500, peak, bus: this.musicBus });
  }
  bass(freq, t, dur) {
    this.tone({ t, freq, type: 'triangle', dur, peak: 0.16, attack: 0.01, filter: 600, bus: this.musicBus });
  }
  countIn(t, accent) {
    this.tone({ t, freq: accent ? 1320 : 880, dur: 0.08, peak: 0.12, bus: this.sfxBus });
  }
}
