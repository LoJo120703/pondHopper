import { FIGHT, RARITIES } from '../data/fish.js';
import { roundRect } from '../util/geo.js';
import { uiScale } from '../ui/scale.js';

// Note patterns (beat offsets within a 4-beat bar), grouped by difficulty.
const PATTERNS = [
  [[0, 2], [0, 1, 2, 3], [0, 2, 3], [0, 1, 2], [0, 3], [0, 1, 3]],
  [[0, 1, 2, 2.5, 3], [0, 1.5, 2, 3], [0, 0.5, 1, 2], [0, 1, 2, 3.5]],
  [[0, 0.5, 1, 2, 3], [0.5, 1.5, 2.5, 3.5], [0, 1, 1.5, 2.5, 3], [0, 0.5, 1.5, 2, 3]],
  [[0, 0.5, 1, 1.5, 2, 3], [0, 0.75, 1.5, 2, 2.75, 3.5], [0.5, 1, 1.5, 2.5, 3, 3.5]],
  [[0, 0.25, 0.5, 1, 2, 2.25, 2.5, 3], [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [0, 0.75, 1, 1.75, 2, 2.5, 3.25]],
];
const TEAL = '#25b3a1';
const ORANGE = '#ff8a3d';

export class RhythmGame {
  constructor(canvas, audio) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.audio = audio;
    this.active = false;
    this.onEnd = null;
    this.onHit = null;
    this.onMiss = null;
    this.fx = [];
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.dpr = dpr;
    this.canvas.width = innerWidth * dpr;
    this.canvas.height = innerHeight * dpr;
  }

  start({ species, rarity, window = 1, strength = 1, offsetMs = 0 }) {
    const f = { ...FIGHT[rarity] };
    if (species.id === 'catfish' || species.id === 'whiskers') {
      f.bpm -= 6;
      f.stamina += 4;
    }
    if (species.id === 'bass') f.runChance += 0.1;
    this.fight = f;
    this.species = species;
    this.rarity = rarity;
    this.color = RARITIES[rarity].color;
    this.window = window;
    this.strength = strength;
    this.offset = offsetMs / 1000;
    this.spb = 60 / f.bpm;
    this.barDur = this.spb * 4;
    this.startTime = this.audio.now() + 0.3;
    this.notes = [];
    this.barPhase = ['count'];
    this.nextBar = 1;
    this.phase = 'pull';
    this.phaseBars = 0;
    this.runLen = 1;
    this.progress = 0;
    this.tension = 0.12;
    this.combo = 0;
    this.maxCombo = 0;
    this.stats = { perfect: 0, good: 0, miss: 0 };
    this.fx = [];
    this.judgement = null;
    this.ringPulse = 0;
    this.lastCountBeat = -1;
    this.active = true;
    this.result = null;
    this.endTime = 0;
    this.canvas.style.opacity = '1';
    this.audio.startGroove(f.bpm, this.startTime, f.density);
  }

  get perfectWin() {
    return 0.045 * this.window;
  }
  get goodWin() {
    return 0.11 * this.window;
  }
  get ratio() {
    return this.fight ? Math.min(1, this.progress / this.fight.stamina) : 0;
  }
  barStart(i) {
    return this.startTime + i * this.barDur;
  }
  phaseAt(t) {
    const i = Math.floor((t - this.startTime) / this.barDur);
    return this.barPhase[i] || 'pull';
  }

  genBar() {
    const f = this.fight;
    const i = this.nextBar++;
    // phase machine: pulls are where you reel, runs are where you give line
    if (this.phase === 'pull') {
      if (this.phaseBars >= 2 && i > 2 && Math.random() < f.runChance) {
        this.phase = 'run';
        this.phaseBars = 0;
        this.runLen = 1 + (Math.random() < f.density * 0.15 ? 1 : 0);
      }
    } else if (this.phaseBars >= this.runLen) {
      this.phase = 'pull';
      this.phaseBars = 0;
    }
    this.phaseBars++;
    this.barPhase[i] = this.phase;

    const tier = Math.min(f.density, Math.floor(Math.random() * (f.density + 1.6)));
    const pool = PATTERNS[tier];
    let pattern = [...pool[Math.floor(Math.random() * pool.length)]];
    // runs are a touch sparser so reaction is fair
    if (this.phase === 'run' && pattern.length > 4) pattern = pattern.filter((_, k) => k % 2 === 0);
    if (Math.random() < f.offbeat) {
      const k = Math.floor(Math.random() * pattern.length);
      const shifted = pattern[k] + 0.5;
      if (shifted < 4 && !pattern.includes(shifted)) pattern[k] = shifted;
      pattern.sort((a, b) => a - b);
    }
    const start = this.barStart(i);
    pattern.forEach((b, k) => {
      let dir = this.phase === 'run' ? -1 : 1;
      if (this.phase === 'run' && f.density >= 2 && k === pattern.length - 1 && Math.random() < 0.35) dir = 1;
      if (this.phase === 'pull' && f.density >= 3 && Math.random() < 0.08) dir = -1;
      this.notes.push({ t: start + b * this.spb, dir, judged: null, jt: 0 });
    });
  }

  input(dir) {
    if (!this.active) return;
    const t = this.audio.now() - this.offset;
    if (t < this.barStart(1) - this.goodWin) return; // count-in
    let best = null, bestErr = Infinity;
    for (const n of this.notes) {
      if (n.judged) continue;
      const err = Math.abs(n.t - t);
      if (err <= this.goodWin && err < bestErr) {
        best = n;
        bestErr = err;
      }
    }
    if (!best) {
      // stray scroll: small tension nudge so mashing doesn't work
      this.tension += 0.035 / this.strength;
      this.pop('?', '#c9b79a', 0.6);
      return;
    }
    if (best.dir !== dir) {
      this.miss(best, 'WRONG WAY');
      return;
    }
    this.hit(best, bestErr <= this.perfectWin ? 'perfect' : 'good');
  }

  hit(n, j) {
    n.judged = j;
    n.jt = this.audio.now();
    if (n.dir > 0) {
      this.progress += j === 'perfect' ? 1 : 0.65;
      this.tension -= j === 'perfect' ? 0.03 : 0;
    } else {
      this.tension -= 0.14;
    }
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.stats[j]++;
    this.ringPulse = 1;
    this.audio.hitNote(this.combo, j, n.dir);
    if (this.combo % 10 === 0) {
      this.pop(`${this.combo} COMBO!`, '#ff8a3d', 1.4);
      this.audio.comboChime?.(this.combo);
    } else {
      this.pop(j === 'perfect' ? 'PERFECT' : 'GOOD', j === 'perfect' ? '#ffb627' : '#5cc46b', j === 'perfect' ? 1.15 : 0.95);
    }
    this.fx.push({ kind: 'burst', t: n.jt, color: n.dir > 0 ? TEAL : ORANGE });
    if (this.onHit) this.onHit(n, j);
  }

  miss(n, label = 'MISS') {
    n.judged = 'miss';
    n.jt = this.audio.now();
    this.tension += (this.fight.tensionMiss / this.strength) * (n.dir < 0 ? 1.25 : 1);
    this.progress = Math.max(0, this.progress - 0.45);
    this.combo = 0;
    this.stats.miss++;
    this.audio.miss();
    this.pop(label, '#e2574c', 1);
    if (this.onMiss) this.onMiss(n);
  }

  pop(text, color, scale) {
    this.judgement = { text, color, scale, t: performance.now() / 1000 };
  }

  update(dt) {
    if (!this.active) {
      if (this.result && this.canvas.style.opacity !== '0') this.draw(this.audio.now());
      return;
    }
    const now = this.audio.now();
    const f = this.fight;
    while (this.barStart(this.nextBar) < now + f.lead + this.barDur * 1.5) this.genBar();
    for (const n of this.notes) {
      if (!n.judged && now - this.offset - n.t > this.goodWin) this.miss(n);
    }
    // count-in clicks
    const beat = Math.floor((now - this.startTime) / this.spb);
    if (beat >= 0 && beat < 4 && beat !== this.lastCountBeat) this.lastCountBeat = beat;

    if (this.phaseAt(now) === 'run') this.tension += (f.runPressure * dt) / this.strength;
    else this.tension -= 0.02 * dt;
    this.tension = Math.max(0, this.tension);
    this.ringPulse = Math.max(0, this.ringPulse - dt * 5);
    this.notes = this.notes.filter((n) => n.t > now - 1.5);

    if (this.tension >= 1) this.end('snap');
    else if (this.progress >= f.stamina) this.end('caught');
    this.draw(now);
  }

  end(result) {
    this.active = false;
    this.result = result;
    this.endTime = this.audio.now();
    this.audio.stopGroove();
    if (this.onEnd) this.onEnd(result);
  }

  hide() {
    this.canvas.style.opacity = '0';
    this.result = null;
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  // ---------- drawing ----------
  draw(now) {
    const g = this.g;
    const dpr = this.dpr;
    const u = uiScale();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const W = this.canvas.width / dpr / u, H = this.canvas.height / dpr / u;
    g.setTransform(dpr * u, 0, 0, dpr * u, 0, 0);
    const f = this.fight;
    const laneW = Math.min(820, W * 0.9);
    const laneH = 92;
    const x0 = (W - laneW) / 2;
    const y0 = H - 218;
    const hitX = x0 + 86;
    const pxPerSec = (laneW - 120) / f.lead;
    const xAt = (t) => hitX + (t - now) * pxPerSec;
    const fade = this.active ? 1 : Math.max(0, 1 - (now - this.endTime) * 2.5);
    if (fade <= 0) {
      this.canvas.style.opacity = '0';
      return;
    }
    g.globalAlpha = fade;

    // panel
    g.save();
    g.shadowColor = 'rgba(40, 30, 20, 0.25)';
    g.shadowBlur = 18;
    g.shadowOffsetY = 6;
    g.fillStyle = 'rgba(255, 249, 236, 0.94)';
    roundRect(g, x0, y0, laneW, laneH, 24);
    g.fill();
    g.restore();
    g.lineWidth = 4;
    g.strokeStyle = this.color;
    roundRect(g, x0, y0, laneW, laneH, 24);
    g.stroke();

    // run zones shaded orange
    g.save();
    roundRect(g, x0 + 3, y0 + 3, laneW - 6, laneH - 6, 21);
    g.clip();
    const firstBar = Math.max(1, Math.floor((now - this.startTime) / this.barDur) - 1);
    for (let i = firstBar; i < this.nextBar; i++) {
      if (this.barPhase[i] !== 'run') continue;
      const a = Math.max(x0, xAt(this.barStart(i) - this.spb * 0.5));
      const b = Math.min(x0 + laneW, xAt(this.barStart(i + 1) - this.spb * 0.5));
      if (b > a) {
        g.fillStyle = 'rgba(255, 138, 61, 0.14)';
        g.fillRect(a, y0, b - a, laneH);
      }
    }
    // beat lines
    const b0 = Math.floor((now - this.startTime) / this.spb) - 1;
    for (let k = Math.max(0, b0); k < b0 + f.lead / this.spb + 3; k++) {
      const x = xAt(this.startTime + k * this.spb);
      if (x < x0 || x > x0 + laneW) continue;
      g.strokeStyle = k % 4 === 0 ? 'rgba(120, 90, 60, 0.28)' : 'rgba(120, 90, 60, 0.12)';
      g.lineWidth = k % 4 === 0 ? 2.5 : 1.5;
      g.beginPath();
      g.moveTo(x, y0 + 14);
      g.lineTo(x, y0 + laneH - 14);
      g.stroke();
    }
    // centre groove
    g.strokeStyle = 'rgba(120, 90, 60, 0.18)';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(hitX, y0 + laneH / 2);
    g.lineTo(x0 + laneW - 20, y0 + laneH / 2);
    g.stroke();
    g.restore();

    // hit ring
    const cy = y0 + laneH / 2;
    const pulse = this.ringPulse;
    g.lineWidth = 5;
    g.strokeStyle = '#6b4a2e';
    g.fillStyle = `rgba(255, 255, 255, ${0.5 + pulse * 0.4})`;
    g.beginPath();
    g.arc(hitX, cy, 33 + pulse * 5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(107, 74, 46, 0.35)';
    g.beginPath();
    g.arc(hitX, cy, 24, 0, Math.PI * 2);
    g.stroke();

    // bursts
    this.fx = this.fx.filter((fx) => now - fx.t < 0.35);
    for (const fx of this.fx) {
      const k = (now - fx.t) / 0.35;
      g.strokeStyle = fx.color;
      g.globalAlpha = fade * (1 - k);
      g.lineWidth = 6 * (1 - k) + 1;
      g.beginPath();
      g.arc(hitX, cy, 30 + k * 30, 0, Math.PI * 2);
      g.stroke();
      for (let s = 0; s < 8; s++) {
        const a = (s / 8) * Math.PI * 2 + fx.t;
        const r = 36 + k * 40;
        g.fillStyle = fx.color;
        g.beginPath();
        g.arc(hitX + Math.cos(a) * r, cy + Math.sin(a) * r, 4 * (1 - k), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = fade;
    }

    // notes
    for (const n of this.notes) {
      const x = xAt(n.t);
      if (x > x0 + laneW + 30) continue;
      if (n.judged && n.judged !== 'miss') continue;
      let alpha = 1, y = cy;
      if (n.judged === 'miss') {
        const k = (now - n.jt) / 0.4;
        if (k > 1) continue;
        alpha = 1 - k;
        y = cy + k * 26;
      }
      if (x < x0 - 30) continue;
      const edgeFade = Math.min(1, (x0 + laneW - x) / 60);
      g.globalAlpha = fade * alpha * Math.max(0, edgeFade);
      this.drawNote(g, x, y, n.dir, n.judged === 'miss');
      g.globalAlpha = fade;
    }

    // judgement pop
    const j = this.judgement;
    if (j) {
      const k = performance.now() / 1000 - j.t;
      if (k < 0.6) {
        const s = j.scale * (1 + Math.max(0, 0.25 - k) * 1.6);
        g.save();
        g.globalAlpha = fade * Math.min(1, (0.6 - k) * 4);
        g.translate(hitX, y0 - 16 - k * 22);
        g.scale(s, s);
        g.font = '700 26px Fredoka, sans-serif';
        g.textAlign = 'center';
        g.lineWidth = 6;
        g.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        g.strokeText(j.text, 0, 0);
        g.fillStyle = j.color;
        g.fillText(j.text, 0, 0);
        g.restore();
      }
    }

    // combo
    if (this.combo >= 3) {
      g.font = '700 18px Fredoka, sans-serif';
      g.textAlign = 'right';
      g.fillStyle = '#8a6a44';
      g.fillText(`${this.combo} combo`, x0 + laneW - 22, y0 + 26);
    }

    // tension + progress bars above the lane
    const barY = y0 + laneH + 30;
    const tW = laneW * 0.56;
    const tension = Math.min(1, this.tension);
    const shake = tension > 0.72 && this.active ? (Math.random() - 0.5) * 4 * (tension - 0.6) * 3 : 0;
    this.drawBar(g, x0 + shake, barY + shake * 0.5, tW, 18, tension, tensionColor(tension), 'LINE TENSION');
    const pX = x0 + tW + 24;
    const pW = laneW - tW - 24;
    this.drawBar(g, pX, barY, pW, 18, this.ratio, '#25b3a1', 'REELING IN');
    // little fish icon riding the progress bar
    drawFishIcon(g, pX + pW * this.ratio, barY + 9, this.color);

    // count-in + run warning
    g.textAlign = 'center';
    const beat = Math.floor((now - this.startTime) / this.spb);
    if (beat >= 0 && beat < 4 && this.active) {
      const label = ['3', '2', '1', 'REEL!'][beat];
      const k = (now - this.startTime) / this.spb - beat;
      g.save();
      g.translate(W / 2, y0 - 70);
      const s = 1.4 - k * 0.4;
      g.scale(s, s);
      g.globalAlpha = fade * (1 - k * 0.6);
      g.font = '700 46px Fredoka, sans-serif';
      g.lineWidth = 8;
      g.strokeStyle = '#ffffff';
      g.strokeText(label, 0, 0);
      g.fillStyle = beat === 3 ? TEAL : '#6b4a2e';
      g.fillText(label, 0, 0);
      g.restore();
    }
    const upcomingRun = this.notes.some((n) => !n.judged && n.dir < 0 && n.t - now < f.lead * 0.9 && n.t > now);
    if (upcomingRun && this.active) {
      const p = 0.75 + Math.sin(now * 14) * 0.25;
      g.save();
      g.globalAlpha = fade * p;
      g.font = '700 20px Fredoka, sans-serif';
      g.lineWidth = 6;
      g.strokeStyle = '#ffffff';
      g.strokeText('IT\'S RUNNING!  SCROLL ↑ TO GIVE LINE', W / 2, y0 - 52);
      g.fillStyle = ORANGE;
      g.fillText('IT\'S RUNNING!  SCROLL ↑ TO GIVE LINE', W / 2, y0 - 52);
      g.restore();
    }
    g.font = '500 13px Fredoka, sans-serif';
    g.fillStyle = 'rgba(80, 60, 40, 0.75)';
    g.fillText('scroll ↓ on teal  ·  scroll ↑ on orange  ·  hit them on the ring', W / 2, barY + 46);
    g.globalAlpha = 1;
  }

  drawNote(g, x, y, dir, missed) {
    const r = 26;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.2)';
    g.shadowBlur = 6;
    g.shadowOffsetY = 3;
    g.fillStyle = missed ? '#b9aea0' : dir > 0 ? TEAL : ORANGE;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.lineWidth = 4;
    g.strokeStyle = '#ffffff';
    g.beginPath();
    g.arc(x, y, r - 2, 0, Math.PI * 2);
    g.stroke();
    // chevron arrow
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    const s = dir > 0 ? 1 : -1;
    g.moveTo(x - 10, y - 4 * s);
    g.lineTo(x, y + 6 * s);
    g.lineTo(x + 10, y - 4 * s);
    g.moveTo(x, y + 6 * s);
    g.lineTo(x, y - 11 * s);
    g.stroke();
  }

  drawBar(g, x, y, w, h, v, color, label) {
    g.fillStyle = 'rgba(255, 249, 236, 0.94)';
    roundRect(g, x - 3, y - 3, w + 6, h + 6, (h + 6) / 2);
    g.fill();
    g.fillStyle = 'rgba(120, 90, 60, 0.18)';
    roundRect(g, x, y, w, h, h / 2);
    g.fill();
    if (v > 0.01) {
      g.fillStyle = color;
      roundRect(g, x, y, Math.max(h, w * v), h, h / 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)';
      roundRect(g, x + 4, y + 3, Math.max(h, w * v) - 8, h * 0.3, h * 0.15);
      g.fill();
    }
    g.font = '700 11px Fredoka, sans-serif';
    g.textAlign = 'left';
    g.fillStyle = 'rgba(70, 50, 30, 0.75)';
    g.fillText(label, x + 8, y - 7);
  }
}

function tensionColor(t) {
  if (t < 0.45) return '#59cd90';
  if (t < 0.72) return '#f2b134';
  return '#e2574c';
}

function drawFishIcon(g, x, y, color) {
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(0, 0, 13, 8, 0, 0, Math.PI * 2);
  g.moveTo(-10, 0);
  g.lineTo(-20, -8);
  g.lineTo(-20, 8);
  g.closePath();
  g.stroke();
  g.fill();
  g.fillStyle = '#222';
  g.beginPath();
  g.arc(6, -2, 2, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
