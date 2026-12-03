import * as THREE from 'three';
import { coinSVG, gearSVG, fishSVG, stars } from './icons.js';
import { RARITIES } from '../data/fish.js';
import { uiScale } from './scale.js';

const _v = new THREE.Vector3();

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export class HUD {
  constructor(root) {
    this.root = root;
    this.dom = el(`
      <div id="hud" class="hidden">
        <div class="hud-tl">
          <div class="money pill">${coinSVG}<span class="money-val">0</span><span class="money-delta"></span><span class="dev-badge hidden">DEV</span></div>
          <div class="area-chip"><span class="clock-icon"></span><span class="area-name">Willow Pond</span><span class="zone-name"></span><span class="clock-name"></span></div>
          <div class="tide-chip hidden" title="Tide"><svg class="tide-gauge" viewBox="0 0 64 28" width="64" height="28" aria-hidden="true"><path class="tide-curve" d="M2 14 Q10 2 18 14 T34 14 T50 14 T66 14" /><circle class="tide-dot" cx="18" cy="14" r="4"/></svg><span class="tide-text"></span></div>
        </div>
        <div class="hud-tr">
          <button class="hud-btn" data-act="tackle" title="Tackle box (I)">${tackleIconSmall()}<span>Tackle Box</span><kbd>I</kbd></button>
          <button class="hud-btn" data-act="log" title="Fish log (Tab)">${fishIconSmall()}<span>Fish Log</span><kbd>Tab</kbd></button>
          <button class="hud-btn hidden" data-act="map" title="World map (M)">${mapIconSmall()}<span>Map</span><kbd>M</kbd></button>
          <button class="hud-btn icon-only" data-act="pause" title="Menu (Esc)">${gearIconSmall()}</button>
        </div>
        <div class="gear-strip" data-act="tackle" title="Open tackle box (I)"></div>
        <div class="prompt hidden"><kbd>F</kbd><span class="prompt-text"></span></div>
        <div class="power hidden">
          <div class="power-label">CAST POWER</div>
          <div class="power-track"><div class="power-sweet"></div><div class="power-fill"></div></div>
        </div>
        <div class="bite hidden"><span>!</span></div>
        <div class="speech hidden"></div>
        <div class="toasts"></div>
        <div class="speedo hidden"><span class="speedo-hp"></span><div class="speedo-track"><i></i></div><span class="speedo-val"></span></div>
        <div class="controls-hint"></div>
      </div>
    `);
    root.appendChild(this.dom);
    this.catchCard = el('<div class="catch-card hidden"></div>');
    root.appendChild(this.catchCard);
    this.$ = (s) => this.dom.querySelector(s);
    this.moneyShown = 0;
    this.moneyTarget = 0;
    this.onAction = null;
    this.dom.querySelectorAll('[data-act]').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.onAction) this.onAction(b.dataset.act);
      }));
    this.setHint('foot');
  }

  setDev(on) {
    this.$('.dev-badge').classList.toggle('hidden', !on);
  }

  show(v = true) {
    this.dom.classList.toggle('hidden', !v);
  }

  setMoney(n, animate = true) {
    this.moneyTarget = n;
    if (!animate) this.moneyShown = n;
    const delta = n - this.lastMoney;
    if (animate && this.lastMoney !== undefined && delta !== 0) {
      const d = this.$('.money-delta');
      d.textContent = (delta > 0 ? '+' : '-') + '$' + Math.abs(delta);
      d.className = 'money-delta show ' + (delta > 0 ? 'up' : 'down');
      clearTimeout(this._deltaT);
      this._deltaT = setTimeout(() => (d.className = 'money-delta'), 1600);
      this.$('.money').classList.remove('bump');
      void this.$('.money').offsetWidth;
      this.$('.money').classList.add('bump');
    }
    this.lastMoney = n;
    this.renderMoney();
  }

  renderMoney() {
    this.$('.money-val').textContent = '$' + Math.round(this.moneyShown).toLocaleString();
  }

  setGear(gear) {
    const strip = this.$('.gear-strip');
    strip.innerHTML = ['rod', 'reel', 'line', 'lure']
      .map((slot) => `<div class="gear-chip" title="${gear[slot].name}">${gearSVG(slot, gear[slot].color, 30)}<span>${gear[slot].name}</span></div>`)
      .join('');
  }

  setClock(name, t) {
    if (name === this._clockName) return;
    this._clockName = name;
    const night = t > 0.7 || t < 0.02;
    this.$('.clock-icon').innerHTML = night
      ? '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M13 3a7 7 0 1 0 4 12A6 6 0 0 1 13 3z" fill="#ffe79a" stroke="#6b4a2e" stroke-width="1.5"/></svg>'
      : '<svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="4.5" fill="#ffc83d" stroke="#6b4a2e" stroke-width="1.5"/><g stroke="#e0a020" stroke-width="1.8" stroke-linecap="round"><path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6 16 16M4 16l1.4-1.4M14.6 5.4 16 4"/></g></svg>';
    this.$('.clock-name').textContent = '· ' + name;
    if (night && this._wasNight === false) this.toast('Night falls... catfish are on the prowl', 'info', 3200);
    this._wasNight = night;
  }

  setArea(name, zone) {
    const key = name + '|' + (zone || '');
    if (key === this._areaKey) return;
    const changedZone = this._areaKey && this._areaKey.split('|')[1] !== (zone || '') && zone;
    this._areaKey = key;
    this.$('.area-name').textContent = name;
    const z = this.$('.zone-name');
    z.textContent = zone ? '· ' + zone : '';
    if (changedZone) {
      z.classList.remove('flash');
      void z.offsetWidth;
      z.classList.add('flash');
    }
  }

  // tide gauge: { level -1..1, stage, rising, hours, next } or null to hide
  setTide(info) {
    const box = this.$('.tide-chip');
    if (!info) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    // the dot rides a little sine wave: left = low, peak = high
    const ph = Math.asin(Math.max(-1, Math.min(1, info.level)));
    const u = ((info.rising ? ph : Math.PI - ph) + Math.PI * 2) % (Math.PI * 2);
    const x = 2 + (u / (Math.PI * 2)) * 32;
    const y = 14 - info.level * 6;
    const dot = this.$('.tide-dot');
    dot.setAttribute('cx', x.toFixed(1));
    dot.setAttribute('cy', y.toFixed(1));
    const h = info.hours;
    const text = h < 0.75 ? `${info.stage} · turning now` : `${info.stage} ${info.rising ? '↑' : '↓'} · ${info.next} in ${Math.round(h)}h`;
    if (text !== this._tideText) {
      this._tideText = text;
      this.$('.tide-text').textContent = text;
    }
  }

  // motor boat speedometer: { speed, hp, top } or null to hide
  setSpeed(info) {
    const box = this.$('.speedo');
    if (!info) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    this.$('.speedo-hp').textContent = `${info.hp} HP`;
    this.$('.speedo-track i').style.width = `${Math.min(100, (info.speed / info.top) * 100).toFixed(1)}%`;
    this.$('.speedo-val').textContent = `${(info.speed * 2.237).toFixed(0)} mph`;
  }

  // full-screen card shown while travelling between areas
  travelOverlay(name) {
    const o = el(`<div class="travel"><div class="travel-card"><div class="travel-boat">${gearSVG('boat', '#6b8a6e', 90)}</div><div class="travel-sub">Heading to</div><h1>${name}</h1><div class="travel-bar"><i></i></div></div></div>`);
    this.root.appendChild(o);
    requestAnimationFrame(() => o.classList.add('in'));
  }

  // after arriving: start covered and fade the travel screen away
  fadeIn() {
    const o = el('<div class="travel in arrive"></div>');
    this.root.appendChild(o);
    setTimeout(() => o.classList.remove('in'), 60);
    setTimeout(() => o.remove(), 1400);
  }

  setMapAvailable(v) {
    this.$('[data-act="map"]').classList.toggle('hidden', !v);
  }

  setHint(mode) {
    const hints = {
      foot: '<b>WASD</b> walk · <b>Q/E</b> look · <b>Hold click</b> cast · <b>F</b> interact · <b>Scroll</b> zoom',
      motor: '<b>W</b> throttle · <b>S</b> reverse · <b>A/D</b> steer · <b>Q/E</b> look · <b>Stop</b> to cast · <b>F</b> near dock to step off',
      boat: '<b>W/S</b> row · <b>A/D</b> turn · <b>Q/E</b> look · <b>Stop</b> to cast · <b>F</b> near dock to step off',
      wait: '<b>Wait for the big dip</b>, then click · <b>Click</b> to reel in early',
      skiff: '<b>W</b> throttle · <b>S</b> reverse · <b>A/D</b> steer · <b>R</b> pole · <b>Stop</b> to cast · <b>F</b> near dock to step off',
      pole: '<b>W/S</b> pole · <b>A/D</b> swing · <b>R</b> back to the motor · <b>Stop</b> to cast ahead of a fish',
      river: '<b>W</b> throttle · <b>S</b> reverse · <b>A/D</b> steer · <b>R</b> anchor · <b>Stop</b> to cast · <b>F</b> wade in / step off',
      flycast: '<b>Click on the beat</b> to false cast (up to 3) · <b>stop clicking</b> to shoot the line',
      topwater: '<b>Scroll ↓</b> to pop the plug · <b>Click</b> when it blows up · <b>Right-click</b> to reel in',
      reel: '<b>Scroll ↓</b> on teal notes · <b>Scroll ↑</b> on orange notes',
    };
    this.$('.controls-hint').innerHTML = hints[mode] || '';
  }

  setPrompt(text) {
    const p = this.$('.prompt');
    if (!text) {
      p.classList.add('hidden');
      this._prompt = null;
      return;
    }
    if (text !== this._prompt) {
      this.$('.prompt-text').textContent = text;
      this._prompt = text;
    }
    p.classList.remove('hidden');
  }

  showPower(v) {
    const p = this.$('.power');
    p.classList.remove('hidden');
    this.$('.power-fill').style.width = `${(v * 100).toFixed(1)}%`;
    p.classList.toggle('sweet', v > 0.93);
  }

  hidePower() {
    this.$('.power').classList.add('hidden');
    this.setPowerLabel('CAST POWER');
  }

  setPowerLabel(text) {
    const l = this.$('.power-label');
    if (l.textContent !== text) l.textContent = text;
  }

  showBite(v) {
    this.$('.bite').classList.toggle('hidden', !v);
  }

  positionBite(pos, camera) {
    _v.copy(pos);
    _v.y += 0.9;
    _v.project(camera);
    const b = this.$('.bite');
    const z = uiScale();
    b.style.left = `${(((_v.x + 1) / 2) * innerWidth) / z}px`;
    b.style.top = `${(((1 - _v.y) / 2) * innerHeight) / z}px`;
  }

  // little speech bubble anchored to a point in the world
  speech(text, worldPos, camera) {
    const s = this.$('.speech');
    if (!text) {
      s.classList.add('hidden');
      this._speech = null;
      return;
    }
    if (text !== this._speech) {
      s.textContent = text;
      this._speech = text;
      s.classList.remove('hidden');
      s.style.animation = 'none';
      void s.offsetWidth;
      s.style.animation = '';
    }
    _v.copy(worldPos).project(camera);
    const z = uiScale();
    s.style.left = `${(((_v.x + 1) / 2) * innerWidth) / z}px`;
    s.style.top = `${(((1 - _v.y) / 2) * innerHeight) / z}px`;
    s.style.visibility = _v.z < 1 ? 'visible' : 'hidden';
  }

  toast(text, kind = 'info', ms = 2000) {
    const box = this.$('.toasts');
    const t = el(`<div class="toast ${kind}">${text}</div>`);
    box.appendChild(t);
    while (box.children.length > 3) box.firstElementChild.remove();
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }

  showCatch({ species, lbs, value, flawless, isNew, best, record, stats, maxCombo }) {
    const r = RARITIES[species.rarity];
    const total = stats.perfect + stats.good + stats.miss;
    const acc = total ? Math.round(((stats.perfect + stats.good * 0.6) / total) * 100) : 100;
    this.catchCard.innerHTML = `
      <div class="cc-inner" style="--rar:${r.color}">
        ${isNew ? '<div class="cc-ribbon">NEW SPECIES!</div>' : record ? '<div class="cc-ribbon gold">NEW RECORD!</div>' : ''}
        <div class="cc-rarity" style="background:${r.color}">${r.label}</div>
        <div class="cc-stars">${stars(r.stars, 5, r.color)}</div>
        <div class="cc-fish">${fishSVG(species, { size: 220 })}</div>
        <h2>${species.name}</h2>
        <div class="cc-row"><div><small>Weight</small><b>${lbs.toFixed(1)} lb</b></div><div><small>Best</small><b>${best.toFixed(1)} lb</b></div><div><small>Sold for</small><b class="cc-money">+$${value}</b></div></div>
        ${flawless ? '<div class="cc-flawless">FLAWLESS FIGHT · +25%</div>' : ''}
        <p class="cc-blurb">${species.blurb}</p>
        <div class="cc-stats"><span>Perfect <b>${stats.perfect}</b></span><span>Good <b>${stats.good}</b></span><span>Miss <b>${stats.miss}</b></span><span>Max combo <b>${maxCombo}</b></span><span>Accuracy <b>${acc}%</b></span></div>
        <div class="cc-continue">Click to keep fishing</div>
      </div>`;
    this.catchCard.classList.remove('hidden');
    requestAnimationFrame(() => this.catchCard.classList.add('in'));
  }

  hideCatch() {
    this.catchCard.classList.remove('in');
    setTimeout(() => this.catchCard.classList.add('hidden'), 250);
  }

  update(dt) {
    if (Math.abs(this.moneyShown - this.moneyTarget) > 0.5) {
      this.moneyShown += (this.moneyTarget - this.moneyShown) * Math.min(1, dt * 6);
      this.renderMoney();
    } else if (this.moneyShown !== this.moneyTarget) {
      this.moneyShown = this.moneyTarget;
      this.renderMoney();
    }
  }
}

function tackleIconSmall() {
  return '<svg viewBox="0 0 24 24" width="22" height="20" aria-hidden="true"><path d="M8 7 V5 a2 2 0 0 1 2 -2 h4 a2 2 0 0 1 2 2 V7" fill="none" stroke="#6b4a2e" stroke-width="2"/><rect x="2" y="7" width="20" height="14" rx="3" fill="#4f8f5c" stroke="#6b4a2e" stroke-width="1.8"/><path d="M2 12 H22" stroke="#6b4a2e" stroke-width="1.6"/><rect x="10" y="10.5" width="4" height="3.5" rx="1" fill="#ffd54a" stroke="#6b4a2e" stroke-width="1.2"/></svg>';
}
function fishIconSmall() {
  return '<svg viewBox="0 0 32 20" width="26" height="16" aria-hidden="true"><path d="M4 10 L-2 4 L-2 16 Z" transform="translate(4 0)" fill="#3f9aa0"/><ellipse cx="17" cy="10" rx="11" ry="7" fill="#3f9aa0"/><circle cx="22" cy="8" r="1.8" fill="#fff8ea"/></svg>';
}
function mapIconSmall() {
  return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 6 L9 4 L15 6 L21 4 L21 18 L15 20 L9 18 L3 20 Z" fill="#f2dca0" stroke="#6b4a2e" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 4 L9 18 M15 6 L15 20" stroke="#6b4a2e" stroke-width="1.5"/><circle cx="12" cy="11" r="2" fill="#e2574c"/></svg>';
}
function gearIconSmall() {
  return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="#6b4a2e" stroke-width="2.6" stroke-linecap="round"/></svg>';
}
