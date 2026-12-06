import { GEAR, SLOTS, GEAR_BY_ID, gearStat } from '../data/gear.js';
import { POND_FISH, LAKE_FISH, RIVER_FISH, COAST_FISH, RARITIES } from '../data/fish.js';
import { AREAS, AREA_BY_ID } from '../data/areas.js';
import { AREA } from '../world/area.js';
import { gearSVG, fishSVG, coinSVG, stars } from './icons.js';
import { cleanCode, prettyCode, fetchCloudSave, recentSaves, forgetSave, rememberSave } from '../cloud.js';

const AREA_FISH = { pond: POND_FISH, lake: LAKE_FISH, river: RIVER_FISH, coast: COAST_FISH };

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

const GIL_LINES = [
  "Well hey there! Fish are bitin' if you're patient.",
  "Gil's Bait & Tackle. Finest worms in three counties.",
  "That old willow stick won't reach the deep stuff, y'know.",
  "Hear the koi got loose from the Hendersons' garden again.",
  "Old Whiskers lives out in the middle. Nobody's landed him yet.",
  "A good reel makes the timing feel like butter. Trust me.",
  "Bubbles in the water mean a deep hole. Big fish like those.",
];

// Owns every full-screen panel (shop, map, log, pause, title).
export class Panels {
  constructor(root, game) {
    this.game = game;
    this.root = root;
    this.backdrop = el('<div class="backdrop hidden"></div>');
    root.appendChild(this.backdrop);
    this.backdrop.addEventListener('mousedown', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    this.current = null;
    this.shopTab = 'rod';
    this.mapSel = 'pond';
  }

  get open() {
    return this.current;
  }

  show(name) {
    if (this.current === name) return;
    this.current = name;
    if (name === 'shop') {
      const lines = SHOPKEEPERS[AREA.shop.id].lines;
      this.gilLine = lines[Math.floor(Math.random() * lines.length)];
    }
    this.backdrop.classList.remove('hidden');
    this.render();
    requestAnimationFrame(() => this.backdrop.classList.add('in'));
    this.game.audio.ui('open');
  }

  close() {
    if (!this.current) return;
    if (this.current === 'title') return;
    if (TITLE_SUBS.includes(this.current)) {
      this.current = null;
      this.show('title');
      return;
    }
    this.current = null;
    this.backdrop.classList.remove('in');
    setTimeout(() => {
      if (!this.current) this.backdrop.classList.add('hidden');
    }, 200);
    this.game.audio.ui('close');
    this.game.onPanelClosed();
  }

  render() {
    const map = { shop: () => this.shop(), tackle: () => this.tackle(), map: () => this.map(), log: () => this.log(), pause: () => this.pause(), title: () => this.title(), options: () => this.options(), code: () => this.enterCode() };
    this.backdrop.innerHTML = '';
    const panel = map[this.current]();
    this.backdrop.appendChild(panel);
  }

  frame(title, cls, body, { closable = true } = {}) {
    const p = el(`<div class="panel ${cls}">
      <div class="panel-head"><h1>${title}</h1>${closable ? '<button class="x" aria-label="Close">✕</button>' : ''}</div>
      <div class="panel-body"></div>
    </div>`);
    p.querySelector('.panel-body').appendChild(body);
    const x = p.querySelector('.x');
    if (x) x.addEventListener('click', () => this.close());
    return p;
  }

  // ---------- shop ----------
  shop() {
    const g = this.game;
    const s = g.save.data;
    const keeper = SHOPKEEPERS[AREA.shop.id];
    const slots = SLOTS.filter((t) => keeper.slots.includes(t.key));
    if (!keeper.slots.includes(this.shopTab)) this.shopTab = slots[0].key;
    const body = el(`<div class="shop">
      <div class="shop-gil"><div class="gil-face">${keeper.face()}</div><div class="bubble">${this.gilLine}</div>
        <div class="money pill big">${coinSVG}<span>$${s.money.toLocaleString()}</span></div></div>
      <div class="tabs">${slots.map((t) => `<button class="tab ${t.key === this.shopTab ? 'on' : ''}" data-tab="${t.key}">${gearSVG(t.key, '#3f9aa0', 26)}<span>${t.label}</span></button>`).join('')}</div>
      ${keeper.services ? this.services() : ''}
      <div class="items scrollable"></div>
    </div>`);
    body.querySelectorAll('[data-svc]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.svc === 'rinse') g.rinseReels();
      else g.repairHull();
      this.render();
    }));
    body.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
      this.shopTab = b.dataset.tab;
      g.audio.ui('tap');
      this.render();
    }));
    const list = body.querySelector('.items');
    const slot = this.shopTab;
    const isBoat = slot === 'boat';
    // a shop can also carry another shop's stock for some slots (Wren keeps Bea's boats and motors)
    const stocked = (item) => item.shop === AREA.shop.id || keeper.alsoSells?.[slot] === item.shop;
    const equippedItem = isBoat ? null : GEAR_BY_ID[s.equipped[slot]];
    // the motor boat you own decides which engines fit
    const motorBoat = GEAR.boat.filter((b) => b.kind === 'motor' && s.boats.includes(b.id)).sort((a, b) => b.maxHP - a.maxHP)[0];
    // this shop's stock, plus anything you own from elsewhere so you can swap gear here
    // (boats: whatever this shop sells plus the ones you own; rowboats never leave the pond)
    const baitLeft = (item) => (item.consumable ? s.bait?.[item.id] || 0 : 0);
    const items = GEAR[slot].filter((item) => isBoat
      ? (stocked(item) || s.boats.includes(item.id)) && !(AREA.boatKind === 'motor' && item.kind === 'row')
      : stocked(item) || s.owned.includes(item.id) || baitLeft(item) > 0);
    const atDock = g.boatItem();
    items.forEach((item) => {
      const owned = isBoat ? s.boats.includes(item.id) : s.owned.includes(item.id) || (slot === 'engine' && item.stock && !!motorBoat);
      const equipped = !isBoat && (s.equipped[slot] === item.id || (slot === 'engine' && !s.equipped.engine && item.stock && !!motorBoat));
      const fits = slot !== 'engine' || (motorBoat && item.hp <= motorBoat.maxHP);
      const stat = gearStat(slot, item);
      const cur = equippedItem ? gearStat(slot, equippedItem) : null;
      let btn;
      // single-use bait: always buy another (buying ties it on)
      if (item.consumable) {
        if (!stocked(item)) btn = `<button class="buy" disabled>Only at ${SHOPKEEPERS[item.shop].short}</button>`;
        else if (s.money >= item.price) btn = `<button class="buy" data-act="buy">Buy 1 <b>$${item.price.toLocaleString()}</b></button>`;
        else btn = `<button class="buy" disabled>Need $${(item.price - s.money).toLocaleString()} more</button>`;
      } else if (item.comingSoon) btn = '<button class="buy" disabled>Coming soon</button>';
      else if (slot === 'engine' && item.stock && !motorBoat) btn = '<button class="buy" disabled>Comes with a Jon Boat</button>';
      else if (equipped) btn = '<button class="buy equipped" disabled>Equipped ✓</button>';
      else if (owned && isBoat) btn = `<button class="buy equipped" disabled>${atDock?.id === item.id ? 'At the dock ✓' : 'Owned ✓'}</button>`;
      else if (owned && !fits) btn = '<button class="buy" disabled>Needs a bigger boat</button>';
      else if (owned) btn = '<button class="buy equip" data-act="equip">Equip</button>';
      else if (slot === 'engine' && motorBoat && item.hp > motorBoat.maxHP) btn = `<button class="buy" disabled>Too big for a ${motorBoat.name}</button>`;
      else if (s.money >= item.price) btn = `<button class="buy" data-act="buy">Buy <b>$${item.price.toLocaleString()}</b></button>`;
      else btn = `<button class="buy" disabled>Need $${(item.price - s.money).toLocaleString()} more</button>`;
      const better = stat && cur && stat.n > cur.n + 0.001;
      const card = el(`<div class="item ${item.comingSoon ? 'soon' : ''} ${equipped ? 'is-eq' : ''}">
        <div class="item-icon" style="--c:${item.color}">${gearSVG(slot, item.color, 54)}</div>
        <div class="item-info">
          <h3>${item.name} ${item.consumable ? `<span class="tag">single use · ${baitLeft(item)} in box${equipped ? ', tied on' : ''}</span>` : owned && !equipped && !isBoat ? '<span class="tag">owned</span>' : ''}${!stocked(item) ? `<span class="tag">from ${SHOPKEEPERS[item.shop].short}</span>` : ''}</h3>
          <p>${item.desc}</p>
          ${stat ? `<div class="stat"><small>${stat.label}</small><div class="statbar"><i style="width:${Math.min(100, stat.n * 100)}%"></i></div><b class="${better ? 'up' : ''}">${stat.value}${better ? ' ▲' : ''}</b></div>` : ''}
        </div>
        ${btn}
      </div>`);
      const b = card.querySelector('[data-act]');
      if (b) b.addEventListener('click', () => {
        if (b.dataset.act === 'buy') g.buy(slot, item);
        else g.equip(slot, item);
        this.render();
      });
      list.appendChild(card);
    });
    return this.frame(keeper.title, 'shop-panel', body);
  }

  // Dot's counter: rinse salty reels, patch oyster-scraped hulls
  services() {
    const g = this.game;
    const s = g.save.data;
    const rinse = g.rinseCost(), repair = g.repairCost();
    const worst = Object.entries(s.corrosion || {}).sort((a, b) => b[1] - a[1])[0];
    const rinseBtn = rinse
      ? `<button class="buy svc" data-svc="rinse" ${s.money < rinse ? 'disabled' : ''}>Rinse reels <b>$${rinse}</b></button>`
      : '<button class="buy equipped svc" disabled>Reels are clean ✓</button>';
    const repairBtn = repair
      ? `<button class="buy svc" data-svc="repair" ${s.money < repair ? 'disabled' : ''}>Patch hull <b>$${repair.toLocaleString()}</b></button>`
      : '<button class="buy equipped svc" disabled>Hull is sound ✓</button>';
    return `<div class="services">
      <div class="svc-row"><span>${worst && worst[1] > 0 ? `Salt in your ${GEAR_BY_ID[worst[0]]?.name || 'reel'}: ${Math.round(worst[1] * 100)}%` : 'Freshwater reels pick up salt with every cast.'}</span>${rinseBtn}</div>
      <div class="svc-row"><span>${s.hullDamage ? `Hull damage: ${Math.round(s.hullDamage * 100)}% (slower top speed)` : 'Oyster bars bite hulls that run over them.'}</span>${repairBtn}</div>
    </div>`;
  }

  // ---------- tackle box ----------
  // Everything you own, swappable anywhere. Each slot is a tray of compartments.
  tackle() {
    const g = this.game;
    const s = g.save.data;
    const motorBoat = GEAR.boat.filter((b) => b.kind === 'motor' && s.boats.includes(b.id)).sort((a, b) => b.maxHP - a.maxHP)[0];
    const trays = ['lure', 'rod', 'reel', 'line'].concat(motorBoat ? ['engine'] : []);
    if (!trays.includes(this.tackleTab)) this.tackleTab = 'lure';
    const slot = this.tackleTab;
    const left = (item) => (item.consumable ? s.bait?.[item.id] || 0 : 0);
    const owns = (item) => s.owned.includes(item.id) || left(item) > 0 || (slot === 'engine' && item.stock && !!motorBoat);
    const elsewhere = (item) => item.area && item.area !== AREA.id; // a bait that only works at another water
    const eqId = (sl) => s.equipped[sl] || (sl === 'engine' && motorBoat ? GEAR.engine.find((e) => e.stock).id : null);
    const items = GEAR[slot].filter(owns);
    if (!items.some((i) => i.id === this.tackleSel)) this.tackleSel = eqId(slot) || items[0]?.id;
    const lineOut = g.fishing.busy;
    const label = (sl) => SLOTS.find((t) => t.key === sl).label;

    const rigged = trays.map((sl) => {
      const it = GEAR_BY_ID[eqId(sl)];
      return it ? `<button class="rig ${sl === slot ? 'on' : ''}" data-tray="${sl}" style="--c:${it.color}">${gearSVG(sl, it.color, 34)}<span><small>${label(sl).replace(/s$/, '')}</small>${it.name}</span></button>` : '';
    }).join('');
    // pad the tray with empty compartments so it always looks like a box
    const cols = slot === 'lure' ? 5 : 4;
    const cells = Math.max(cols * 2, Math.ceil(items.length / cols) * cols);
    const body = el(`<div class="tbox">
      <div class="tbox-lid">
        <div class="tbox-lid-label">Rigged up</div>
        <div class="tbox-rigs">${rigged}</div>
      </div>
      <div class="tbox-trays">${trays.map((sl) => `<button class="tray-tab ${sl === slot ? 'on' : ''}" data-tray="${sl}">${gearSVG(sl, '#2f5e3a', 24)}<span>${label(sl)}</span><b>${GEAR[sl].filter((i) => s.owned.includes(i.id) || left(i) > 0 || (sl === 'engine' && i.stock)).length}</b></button>`).join('')}</div>
      <div class="tbox-tray scrollable" style="--cols:${cols}"></div>
      <div class="tbox-detail"></div>
    </div>`);
    body.querySelectorAll('[data-tray]').forEach((b) => b.addEventListener('click', () => {
      this.tackleTab = b.dataset.tray;
      g.audio.ui('tap');
      this.render();
    }));

    const tray = body.querySelector('.tbox-tray');
    for (let i = 0; i < cells; i++) {
      const item = items[i];
      if (!item) {
        tray.appendChild(el('<div class="cell empty"></div>'));
        continue;
      }
      const eq = eqId(slot) === item.id;
      const fits = (slot !== 'engine' || item.hp <= motorBoat.maxHP) && !elsewhere(item);
      const cell = el(`<button class="cell ${eq ? 'is-eq' : ''} ${item.id === this.tackleSel ? 'sel' : ''} ${fits ? '' : 'nofit'}" style="--c:${item.color}" title="${item.name}">
        ${gearSVG(slot, item.color, 46)}<span>${item.name}${item.consumable ? ` ×${left(item)}` : ''}</span>${eq ? '<i class="tied">✓</i>' : ''}
      </button>`);
      cell.addEventListener('click', () => {
        this.tackleSel = item.id;
        if (!eq && fits && !lineOut) g.equip(slot, item);
        else g.audio.ui('tap');
        this.render();
      });
      tray.appendChild(cell);
    }

    const sel = GEAR_BY_ID[this.tackleSel];
    const detail = body.querySelector('.tbox-detail');
    if (sel) {
      const stat = gearStat(slot, sel);
      const eq = eqId(slot) === sel.id;
      const fits = slot !== 'engine' || sel.hp <= motorBoat.maxHP;
      const note = elsewhere(sel) ? `<span class="tb-note">Only bites at ${AREA_BY_ID[sel.area]?.name || 'its home water'}</span>`
        : sel.consumable && !eq ? `<span class="tb-note">${left(sel)} left · one per cast</span>`
        : eq ? `<span class="tb-note ok">${slot === 'lure' ? 'Tied on' : slot === 'engine' ? 'Bolted on' : 'In use'} ✓</span>`
        : !fits ? `<span class="tb-note">Too big for the ${motorBoat.name}</span>`
        : lineOut ? '<span class="tb-note">Reel in first to swap tackle</span>' : '';
      detail.innerHTML = `<div class="item-icon" style="--c:${sel.color}">${gearSVG(slot, sel.color, 50)}</div>
        <div class="item-info"><h3>${sel.name}${sel.consumable ? ` <span class="tag">single use · ${left(sel)} left</span>` : ''}</h3><p>${sel.desc}</p>
        ${stat ? `<div class="stat"><small>${stat.label}</small><div class="statbar"><i style="width:${Math.min(100, stat.n * 100)}%"></i></div><b>${stat.value}</b></div>` : ''}</div>
        ${note}`;
    } else {
      detail.innerHTML = '<p class="tb-empty">Nothing in this tray yet. The shop can fix that.</p>';
    }
    return this.frame('Tackle Box', 'tackle-panel', body);
  }

  // ---------- world map ----------
  map() {
    const g = this.game;
    const s = g.save.data;
    const body = el(`<div class="map-wrap">
      <div class="map-art">${mapArt(s)}</div>
      <aside class="map-side"></aside>
    </div>`);
    const side = body.querySelector('.map-side');
    const renderSide = () => {
      const a = AREA_BY_ID[this.mapSel];
      const unlocked = s.unlockedAreas.includes(a.id);
      const here = s.currentArea === a.id;
      const boat = a.boat ? GEAR_BY_ID[a.boat] : null;
      const hasBoat = !a.boat || s.boats.includes(a.boat);
      const canAfford = a.fee !== null && s.money >= a.fee;
      const status = g.unlockStatus(a.id);
      const species = AREA_FISH[a.id];
      const found = species ? species.filter((f) => s.log[f.id]).length : 0;
      let action;
      if (here) action = '<button class="buy equipped" disabled>You are here</button>';
      else if (unlocked && a.playable) action = `<button class="buy" data-act="travel">Travel to ${a.name}</button>`;
      else if (s.dev && a.playable) action = `<button class="buy" data-act="travel">Dev: travel to ${a.name}</button>`;
      else if (a.secret) action = '<button class="buy" disabled>???</button>';
      else if (!a.playable) action = '<button class="buy" disabled>Coming in a future update</button>';
      else if (status.ok) action = `<button class="buy" data-act="unlock">Buy permit · $${a.fee.toLocaleString()}</button>`;
      else action = `<button class="buy" disabled>${status.reason === 'boat' ? `Needs a ${boat.name}` : status.reason === 'species' ? `Catch ${status.need - status.have} more ${AREA_BY_ID[a.needs.area].name} species` : `Need $${(a.fee - s.money).toLocaleString()} more`}</button>`;
      side.innerHTML = `
        <div class="area-badge ${unlocked ? 'open' : 'locked'}">${unlocked ? 'UNLOCKED' : 'LOCKED'}</div>
        <h2>${a.name}</h2>
        <p>${a.desc}</p>
        <div class="area-fish">${species ? `${found}/${species.length} species discovered` : `${a.fish} species to discover`}</div>
        ${a.id === 'lake' ? lakeChart() : ''}
        ${!unlocked && !a.secret ? `<div class="reqs">
          <h4>To unlock</h4>
          <div class="req ${canAfford ? 'ok' : ''}">${coinSVG}<span>Travel permit</span><b>$${a.fee.toLocaleString()}</b></div>
          <div class="req ${hasBoat ? 'ok' : ''}">${gearSVG('boat', boat ? boat.color : '#999', 26)}<span>Needs a ${boat ? boat.name : 'boat'}</span><b>${hasBoat ? '✓' : '✕'}</b></div>
          ${a.needs ? (() => {
            const have = g.speciesCaught(a.needs.area);
            const ok = have >= a.needs.species;
            return `<div class="req ${ok ? 'ok' : ''}">${fishSVG(FISH_BY_AREA_ICON[a.needs.area], { size: 30 })}<span>Catch ${a.needs.species} ${AREA_BY_ID[a.needs.area].name} species</span><b>${Math.min(have, a.needs.species)}/${a.needs.species}</b></div>`;
          })() : ''}
        </div>` : ''}
        ${action}`;
      const tb = side.querySelector('[data-act="travel"]');
      if (tb) tb.addEventListener('click', () => g.travel(a.id));
      const ub = side.querySelector('[data-act="unlock"]');
      if (ub) ub.addEventListener('click', () => g.unlockArea(a.id));
      body.querySelectorAll('.pin').forEach((p) => p.classList.toggle('sel', p.dataset.id === this.mapSel));
    };
    body.querySelectorAll('.pin').forEach((p) => p.addEventListener('click', () => {
      this.mapSel = p.dataset.id;
      g.audio.ui('tap');
      renderSide();
    }));
    renderSide();
    return this.frame('World Map', 'map-panel', body);
  }

  // ---------- fish log ----------
  log() {
    const g = this.game;
    const s = g.save.data;
    if (!this.logArea || !s.unlockedAreas.includes(this.logArea)) this.logArea = s.currentArea;
    const list = AREA_FISH[this.logArea] || AREA_FISH.pond;
    const found = list.filter((f) => s.log[f.id]).length;
    const tabs = Object.keys(AREA_FISH).filter((id) => s.unlockedAreas.includes(id));
    const body = el(`<div class="log">
      ${tabs.length > 1 ? `<div class="tabs">${tabs.map((id) => `<button class="tab ${id === this.logArea ? 'on' : ''}" data-area="${id}"><span>${AREA_BY_ID[id].name}</span></button>`).join('')}</div>` : ''}
      <div class="log-head"><div>${AREA_BY_ID[this.logArea].name} · <b>${found}/${list.length}</b> discovered</div><div>Total caught <b>${s.stats.caught}</b> · Earned <b>$${s.stats.earned.toLocaleString()}</b></div></div>
      <div class="log-grid scrollable"></div>
    </div>`);
    body.querySelectorAll('[data-area]').forEach((b) => b.addEventListener('click', () => {
      this.logArea = b.dataset.area;
      g.audio.ui('tap');
      this.render();
    }));
    const grid = body.querySelector('.log-grid');
    list.forEach((f) => {
      const entry = s.log[f.id];
      const r = RARITIES[f.rarity];
      grid.appendChild(el(`<div class="log-card ${entry ? '' : 'unknown'}" style="--rar:${r.color}">
        <div class="log-rar" style="background:${r.color}">${r.label}</div>
        <div class="log-fish">${fishSVG(f, { silhouette: !entry, size: 150 })}</div>
        <h3>${entry ? f.name : '???'}</h3>
        <div class="log-stars">${stars(r.stars, 5, r.color)}</div>
        ${entry ? `<div class="log-meta"><span>Caught <b>${entry.count}</b></span><span>Best <b>${entry.best.toFixed(1)} lb</b></span></div><p>${f.blurb}</p>` : `<p class="hint">${hintFor(f)}</p>`}
      </div>`));
    });
    return this.frame('Fish Log', 'log-panel', body);
  }

  // ---------- pause ----------
  pause() {
    const g = this.game;
    const st = g.save.data.settings;
    const body = el(`<div class="pause">
      ${settingsHTML(st)}
      ${controlsHTML()}
      <div class="code-slot"></div>
      <div class="pause-actions">
        <button class="buy" data-act="resume">Resume</button>
        <span class="pause-right">
          <button class="buy ghost" data-act="exit">Exit this save</button>
          <button class="buy ghost" data-act="reset">Reset save</button>
        </span>
      </div>
    </div>`);
    this.bindSettings(body);
    body.querySelector('.code-slot').replaceWith(this.gameCodeSection());
    body.querySelector('[data-act="resume"]').addEventListener('click', () => this.close());
    this.bindExit(body.querySelector('[data-act="exit"]'));
    const reset = body.querySelector('[data-act="reset"]');
    reset.addEventListener('click', () => {
      if (reset.dataset.armed) {
        g.resetSave();
        return;
      }
      reset.dataset.armed = '1';
      reset.textContent = 'Click again to erase everything';
      reset.classList.add('danger');
    });
    return this.frame('Paused', 'pause-panel', body);
  }

  // ---------- title ----------
  title() {
    const g = this.game;
    const hasSave = g.save.data.stats.caught > 0 || g.save.data.money > 0;
    const p = el(`<div class="title">
      <div class="logo">
        <h1 aria-label="Pond Hopper">${hopLetters('Pond Hopper')}</h1>
      </div>
      <button class="start">${hasSave ? 'Continue' : 'Start fishing'}</button>
      <div class="title-more">
        <button class="start alt" data-act="code">Enter game code</button>
        <button class="start alt" data-act="options">Options</button>
      </div>
      ${g.save.data.cloudCode ? `<div class="title-code">Game code <b>${prettyCode(g.save.data.cloudCode)}</b></div>` : ''}
    </div>`);
    p.querySelector('.start').addEventListener('click', () => g.start());
    p.querySelector('[data-act="code"]').addEventListener('click', () => this.show('code'));
    p.querySelector('[data-act="options"]').addEventListener('click', () => this.show('options'));
    return p;
  }

  // ---------- options (from the title screen) ----------
  options() {
    const g = this.game;
    const body = el(`<div class="pause">
      ${settingsHTML(g.save.data.settings)}
      ${controlsHTML()}
      <div class="code-slot"></div>
      <div class="pause-actions">
        <button class="buy" data-act="back">Back</button>
        ${g.save.hasProgress || g.save.data.cloudCode ? '<button class="buy ghost" data-act="exit">Exit this save</button>' : ''}
      </div>
    </div>`);
    this.bindSettings(body);
    const exit = body.querySelector('[data-act="exit"]');
    if (exit) this.bindExit(exit);
    body.querySelector('.code-slot').replaceWith(this.gameCodeSection());
    body.querySelector('[data-act="back"]').addEventListener('click', () => this.close());
    return this.frame('Options', 'pause-panel', body);
  }

  // "Exit this save": store it under its game code, then start this computer
  // fresh. First click uploads and shows the code, second click leaves.
  bindExit(btn) {
    const g = this.game;
    let ready = null;
    btn.title = 'Keeps this save under its game code so you can come back to it, then starts a new game';
    btn.addEventListener('click', async () => {
      if (ready) {
        g.save.reset();
        location.reload();
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Saving to your game code...';
      try {
        ready = await g.cloud.setAside();
        btn.textContent = `Saved as ${prettyCode(ready)}. Click again to exit`;
        btn.classList.add('danger');
      } catch (e) {
        btn.textContent = e.message === 'offline' ? "Can't exit offline (progress would be lost)" : "Couldn't save to the cloud. Try again";
      }
      btn.disabled = false;
    });
  }

  bindSettings(body) {
    const g = this.game;
    const st = g.save.data.settings;
    body.querySelectorAll('input[type=range]').forEach((inp) => inp.addEventListener('input', () => {
      const k = inp.dataset.k;
      st[k] = Number(inp.value);
      if (k === 'offsetMs') body.querySelector('.off-val').textContent = `${st.offsetMs} ms`;
      g.applySettings();
    }));
  }

  // "Your game code": make one, or show it with a copy button and sync status.
  gameCodeSection() {
    const g = this.game;
    const cloud = g.cloud;
    const box = el('<div class="code-box"></div>');
    const ago = (ms) => {
      const s = Math.round((Date.now() - ms) / 1000);
      return s < 10 ? 'just now' : s < 90 ? `${s} s ago` : `${Math.round(s / 60)} min ago`;
    };
    const draw = (msg = '') => {
      if (!box.isConnected && box.dataset.drawn) {
        cloud.onChange = null;
        return;
      }
      box.dataset.drawn = '1';
      const code = cloud.code;
      if (!code) {
        box.innerHTML = `<h4>Play on another computer</h4>
          <p class="tiny">Get a game code, then enter it on the title screen of any other computer to pick up right where you left off.</p>
          <div class="code-row"><button class="buy" data-act="make">Get my game code</button><span class="code-msg">${msg}</span></div>`;
        box.querySelector('[data-act="make"]').addEventListener('click', async (e) => {
          e.target.disabled = true;
          e.target.textContent = 'Making your code...';
          try {
            await cloud.link();
            draw();
          } catch (err) {
            draw(err.message === 'offline' ? "You're offline. Try again when you're connected." : "Couldn't reach the save server. Try again in a moment.");
          }
        });
        return;
      }
      const status = cloud.error ? (cloud.error === 'offline' ? 'Offline: saving here, will sync when you reconnect' : "Couldn't sync, retrying...")
        : cloud.lastSync ? `Synced ${ago(cloud.lastSync)}` : 'Syncs as you play';
      box.innerHTML = `<h4>Your game code</h4>
        <div class="code-row"><span class="code-big">${prettyCode(code)}</span><button class="buy ghost" data-act="copy">Copy</button></div>
        <p class="tiny">Enter it on the title screen of another computer to continue there. <span class="code-msg">${msg || status}</span><br>Keep it to yourself: anyone with the code can load this save.</p>`;
      box.querySelector('[data-act="copy"]').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(prettyCode(code));
          draw('Copied!');
        } catch (e) {
          draw('Select the code and copy it.');
        }
      });
    };
    cloud.onChange = () => draw();
    draw();
    return box;
  }

  // ---------- enter a game code (from the title screen) ----------
  enterCode() {
    const g = this.game;
    const body = el(`<div class="code-enter">
      <p>Played on another computer? Enter its game code to continue that progress here.</p>
      <input class="code-input" maxlength="9" placeholder="ABCD-2345" autocomplete="off" spellcheck="false" aria-label="Game code">
      <p class="code-msg"></p>
      <div class="recent"></div>
      <div class="pause-actions">
        <button class="buy ghost" data-act="back">Back</button>
        <button class="buy" data-act="load">Load game</button>
      </div>
    </div>`);
    const input = body.querySelector('.code-input');
    const msg = body.querySelector('.code-msg');
    const load = body.querySelector('[data-act="load"]');
    let armedFor = null;
    const recentBox = body.querySelector('.recent');
    const drawRecent = () => {
      const list = recentSaves().filter((r) => r.code !== g.save.data.cloudCode);
      recentBox.innerHTML = list.length ? `<h4>Saves on this computer</h4>${list.map((r) => `<div class="recent-row">
          <span class="recent-code">${prettyCode(r.code)}</span>
          <span class="recent-meta">${r.caught} fish · ${r.money.toLocaleString()} coins · ${agoText(r.at)}</span>
          <button class="buy" data-play="${r.code}">Play</button>
          <button class="x small" data-forget="${r.code}" title="Remove from this list (the save stays in the cloud)" aria-label="Remove from list">✕</button>
        </div>`).join('')}` : '';
      recentBox.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => {
        input.value = prettyCode(b.dataset.play);
        go();
      }));
      recentBox.querySelectorAll('[data-forget]').forEach((b) => b.addEventListener('click', () => {
        forgetSave(b.dataset.forget);
        drawRecent();
      }));
    };
    drawRecent();
    const say = (text, bad = false) => {
      msg.textContent = text;
      msg.classList.toggle('bad', bad);
    };
    input.addEventListener('input', () => {
      // tidy as you type: capitals, a dash after four characters
      const raw = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      input.value = raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
      armedFor = null;
      load.textContent = 'Load game';
      load.classList.remove('danger');
      say('');
    });
    const go = async () => {
      const code = cleanCode(input.value);
      if (!code) {
        say('Game codes are 8 letters and numbers, like ABCD-2345 (no O, I, L, 0 or 1).', true);
        return;
      }
      if (code === g.save.data.cloudCode) {
        say("That's already this computer's game code. Just hit Continue!");
        return;
      }
      load.disabled = true;
      say('Looking up that code...');
      let remote;
      try {
        remote = await fetchCloudSave(code);
      } catch (e) {
        load.disabled = false;
        say(navigator.onLine === false ? "You're offline. Connect to the internet to load a game code." : "Couldn't reach the save server. Try again in a moment.", true);
        return;
      }
      load.disabled = false;
      if (!remote) {
        say('No game found for that code. Check it and try again.', true);
        return;
      }
      // a save with its own code is safe in the cloud: upload its latest and switch
      if (g.save.data.cloudCode) {
        try {
          await g.cloud.setAside();
        } catch (e) {
          say("Couldn't save the current game to its code first. Try again in a moment.", true);
          return;
        }
      } else if (g.save.hasProgress && armedFor !== code) {
        // don't silently throw away progress made on this computer
        armedFor = code;
        const r = remote.data;
        say(`Found it: ${r.stats?.caught ?? 0} fish caught, ${r.money ?? 0} coins. Loading replaces the progress on this computer.`);
        load.textContent = 'Replace and load';
        load.classList.add('danger');
        return;
      }
      g.save.adopt(remote.data, code);
      rememberSave(code, remote.data);
      say('Loaded! Starting up...');
      setTimeout(() => location.reload(), 500);
    };
    load.addEventListener('click', go);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') go();
    });
    body.querySelector('[data-act="back"]').addEventListener('click', () => this.close());
    setTimeout(() => input.focus(), 50);
    return this.frame('Enter game code', 'code-panel', body);
  }
}

// Each letter in its own span so they can hop one after another.
function hopLetters(text) {
  let i = 0;
  return [...text].map((ch) => (ch === ' ' ? ' ' : `<span aria-hidden="true" style="--i:${i++}">${ch}</span>`)).join('');
}

const TITLE_SUBS = ['options', 'code'];

function agoText(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

function settingsHTML(st) {
  return `<div class="settings">
    ${slider('master', 'Master volume', st.master)}
    ${slider('music', 'Music', st.music)}
    ${slider('sfx', 'Sound effects', st.sfx)}
    <label class="set"><span>Rhythm timing offset <b class="off-val">${st.offsetMs} ms</b></span><input type="range" min="-150" max="150" step="5" value="${st.offsetMs}" data-k="offsetMs"></label>
    <p class="tiny">If notes feel late, nudge the offset positive. If they feel early, go negative.</p>
  </div>`;
}

function controlsHTML() {
  return `<div class="controls">
    <h4>Controls</h4>
    <ul>
      <li><kbd>W A S D</kbd> walk / row</li>
      <li><kbd>Shift</kbd> jog</li>
      <li><kbd>Hold click</kbd> charge cast, release to throw</li>
      <li><kbd>Click</kbd> when the bobber dunks to hook</li>
      <li><kbd>Scroll ↓ / ↑</kbd> hit the reel notes</li>
      <li><kbd>Q</kbd> <kbd>E</kbd> look left / right (or <kbd>← →</kbd>, right-drag)</li>
      <li><kbd>F</kbd> talk / board / step off</li>
      <li><kbd>I</kbd> tackle box · <kbd>Tab</kbd> fish log · <kbd>M</kbd> map</li>
    </ul>
  </div>`;
}

function slider(k, label, v) {
  return `<label class="set"><span>${label}</span><input type="range" min="0" max="1" step="0.01" value="${v}" data-k="${k}"></label>`;
}

// a representative fish for each area's requirement icon
const FISH_BY_AREA_ICON = { pond: POND_FISH[0], lake: LAKE_FISH[3], river: RIVER_FISH[2], coast: COAST_FISH[2] };

const COAST_HINTS = {
  speckledtrout: 'Grass flats and creek mouths. A popping cork is magic.',
  ladyfish: 'Blitzing in the channel and out on the bay.',
  redfish: 'Tails in the skinny water along the grass. Cast ahead of the tail.',
  flounder: 'Lies in the sand at the creek mouths. Bounce a jig past it.',
  sheepshead: "Oyster bars and the pilings under Dot's deck. Bring fiddler crabs.",
  blackdrum: 'Roots around the oyster bars and the deep creek bends.',
  spanishmack: 'Out in the channel and the open bay. Fast and toothy.',
  jack: 'Roaming packs on the flats and in the bay.',
  bonnethead: 'Cruises the flats with its fin out. Sight-cast a crab fly.',
  copperback: 'Tails on the flats at dawn. Gold spoon or crab fly, cast ahead of him.',
};

const RIVER_HINTS = {
  creekchub: 'Everywhere in the slow water by the mill.',
  fallfish: 'Mill pool, runs and the gravel bar.',
  rainbow: 'Fast water: the riffles and the rapids.',
  brooktrout: 'Takes only a fly. Wade the riffles and the canyon.',
  redeye: 'Hides behind boulders in the deep runs.',
  flathead: 'Deep runs and the mill pool after dark.',
  browntrout: 'Runs and riffles, best at sunset.',
  goldentrout: 'Only the canyon pool, and only on a fly while wading.',
  oldspeckle: 'Wade the canyon pool at dusk with a dry fly.',
};

const LAKE_HINTS = {
  rockbass: 'Hangs around the rocks near camp.',
  cisco: 'Schools in open water.',
  pickerel: 'Weedy water is a good bet.',
  pike: 'Ambushes from the edge of the Weed Bay.',
  smallmouth: 'Loves rocky drop-offs.',
  walleye: 'Rocky Point after dark.',
  laketrout: 'Cruises the open water and deep channel.',
  tigermuskie: 'Prowls deep in the Weed Bay.',
  sturgeon: 'Hugs the bottom of the Deep Channel.',
  oldmirra: 'Only the very deepest hole, marked by bubbles.',
};

function hintFor(f) {
  if (COAST_HINTS[f.id]) return COAST_HINTS[f.id];
  if (RIVER_HINTS[f.id]) return RIVER_HINTS[f.id];
  if (LAKE_HINTS[f.id] && AREA_FISH.lake.includes(f)) return LAKE_HINTS[f.id];
  const r = f.rarity;
  if (r === 'common') return 'Bites almost anywhere close to the dock.';
  if (r === 'uncommon') return 'Try casting a little farther out.';
  if (r === 'rare') return 'Lives in deeper water. A better rod helps.';
  if (r === 'epic') return 'Rarely seen far from shore. Fancy lures help.';
  return 'Only the middle of the pond. You might need a boat.';
}

function gilFace() {
  return `<svg viewBox="0 0 80 80" width="64" height="64" aria-hidden="true">
    <circle cx="40" cy="44" r="26" fill="#e8b48c" stroke="#4a3626" stroke-width="3"/>
    <path d="M14 38 Q40 6 66 38 Z" fill="#e2574c" stroke="#4a3626" stroke-width="3" stroke-linejoin="round"/>
    <path d="M40 38 L72 40" stroke="#c0392b" stroke-width="6" stroke-linecap="round"/>
    <path d="M18 52 Q40 82 62 52 Q52 60 40 58 Q28 60 18 52 Z" fill="#f1ede6" stroke="#4a3626" stroke-width="2.5"/>
    <circle cx="31" cy="44" r="3" fill="#1d1a18"/><circle cx="49" cy="44" r="3" fill="#1d1a18"/>
    <ellipse cx="40" cy="52" rx="5" ry="4" fill="#d99a74"/>
    <path d="M30 56 Q40 52 50 56" stroke="#d8d4cc" stroke-width="5" stroke-linecap="round" fill="none"/>
  </svg>`;
}

function beaFace() {
  return `<svg viewBox="0 0 80 80" width="64" height="64" aria-hidden="true">
    <path d="M14 50 Q10 70 24 74 L56 74 Q70 70 66 50 Z" fill="#cfcfcf" stroke="#4a3626" stroke-width="3"/>
    <circle cx="40" cy="46" r="24" fill="#d9a07a" stroke="#4a3626" stroke-width="3"/>
    <path d="M12 34 Q40 4 68 34 L66 38 L14 38 Z" fill="#f4f1e8" stroke="#4a3626" stroke-width="3" stroke-linejoin="round"/>
    <path d="M14 38 L66 38" stroke="#1d1d22" stroke-width="5"/>
    <path d="M22 40 Q40 50 58 40" stroke="#1d1d22" stroke-width="4" fill="none"/>
    <circle cx="40" cy="27" r="4" fill="#f2b134" stroke="#4a3626" stroke-width="1.5"/>
    <circle cx="31" cy="48" r="3" fill="#1d1a18"/><circle cx="49" cy="48" r="3" fill="#1d1a18"/>
    <ellipse cx="28" cy="56" rx="4" ry="2.5" fill="#e88a7a" opacity="0.7"/><ellipse cx="52" cy="56" rx="4" ry="2.5" fill="#e88a7a" opacity="0.7"/>
    <path d="M33 60 Q40 65 47 60" stroke="#4a3626" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  </svg>`;
}

function wrenFace() {
  return `<svg viewBox="0 0 80 80" width="64" height="64" aria-hidden="true">
    <path d="M18 40 Q14 66 26 70 L54 70 Q66 66 62 40 Z" fill="#8a4a2a" stroke="#4a3626" stroke-width="3"/>
    <circle cx="40" cy="45" r="24" fill="#e8b48c" stroke="#4a3626" stroke-width="3"/>
    <path d="M10 34 Q40 30 70 34 L66 40 L14 40 Z" fill="#6b7a4a" stroke="#4a3626" stroke-width="3" stroke-linejoin="round"/>
    <path d="M20 34 Q22 12 40 12 Q58 12 60 34 Z" fill="#6b7a4a" stroke="#4a3626" stroke-width="3"/>
    <path d="M21 31 L59 31" stroke="#3a2a1a" stroke-width="4"/>
    <path d="M52 24 l6 -6 m-3 3 l4 2" stroke="#e2574c" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="31" cy="47" r="3" fill="#1d1a18"/><circle cx="49" cy="47" r="3" fill="#1d1a18"/>
    <ellipse cx="27" cy="55" rx="4" ry="2.5" fill="#e88a7a" opacity="0.7"/><ellipse cx="53" cy="55" rx="4" ry="2.5" fill="#e88a7a" opacity="0.7"/>
    <g fill="#c9784a" opacity="0.6"><circle cx="33" cy="54" r="1"/><circle cx="36" cy="56" r="1"/><circle cx="44" cy="56" r="1"/><circle cx="47" cy="54" r="1"/></g>
    <path d="M34 60 Q40 64 46 60" stroke="#4a3626" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  </svg>`;
}

function dotFace() {
  return `<svg viewBox="0 0 80 80" width="64" height="64" aria-hidden="true">
    <path d="M16 46 Q12 70 26 72 L54 72 Q68 70 64 46 Z" fill="#e8e6e0" stroke="#4a3626" stroke-width="3"/>
    <circle cx="40" cy="45" r="23" fill="#c98a64" stroke="#4a3626" stroke-width="3"/>
    <path d="M8 32 Q40 26 72 32 L68 38 L12 38 Z" fill="#f4f1e8" stroke="#4a3626" stroke-width="3" stroke-linejoin="round"/>
    <path d="M20 32 Q22 12 40 12 Q58 12 60 32 Z" fill="#f4f1e8" stroke="#4a3626" stroke-width="3"/>
    <path d="M21 29 L59 29" stroke="#2f7a8a" stroke-width="4"/>
    <g fill="none" stroke="#4a3626" stroke-width="2.5"><circle cx="31" cy="46" r="6.5" fill="#bfe6ff" fill-opacity="0.35"/><circle cx="49" cy="46" r="6.5" fill="#bfe6ff" fill-opacity="0.35"/><path d="M37.5 46 h5"/></g>
    <circle cx="31" cy="46" r="2.5" fill="#1d1a18"/><circle cx="49" cy="46" r="2.5" fill="#1d1a18"/>
    <ellipse cx="26" cy="56" rx="4" ry="2.5" fill="#e8786a" opacity="0.6"/><ellipse cx="54" cy="56" rx="4" ry="2.5" fill="#e8786a" opacity="0.6"/>
    <path d="M32 59 Q40 66 48 59" stroke="#4a3626" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <circle cx="17" cy="50" r="3" fill="#f2b134" stroke="#4a3626" stroke-width="1.5"/>
  </svg>`;
}

const SHOPKEEPERS = {
  gil: { title: "Gil's Bait & Tackle", short: "Gil's", slots: ['rod', 'reel', 'line', 'lure', 'boat'], face: gilFace, lines: GIL_LINES },
  bea: {
    title: "Bea's Marina",
    short: "Bea's",
    slots: ['rod', 'reel', 'line', 'lure', 'boat', 'engine'],
    face: beaFace,
    lines: [
      'Ahoy! Gil sends his regards. Mostly complaints.',
      'Pike in the weeds, trout out deep. Simple as that.',
      'A bigger outboard gets you to the channel in half the time.',
      'Walleye bite best when the sun goes down.',
      'Those red and green buoys mark the deep channel.',
      "Old Mirra's been sinking boats since before I had a license.",
      'Jerkbaits for the toothy ones. Trust me.',
    ],
  },
  dot: {
    title: "Dot's Fish Camp",
    short: "Dot's",
    slots: ['rod', 'reel', 'line', 'lure', 'boat', 'engine'],
    alsoSells: { boat: 'bea', engine: 'bea' },
    services: true,
    face: dotFace,
    lines: [
      "Hey, sugar! Welcome to Dot's. Live shrimp's in the well.",
      'Reds push up into the skinny water to tail. Look for the copper.',
      "Lead a tailing red by a few feet. Hit him on the head and he's gone.",
      "Run that motor over the flats and you'll scare every fish to Apalach.",
      'Them oysters will eat a hull for breakfast. And your line for lunch.',
      "Rinse your freshwater reels, hon. Salt eats 'em alive.",
      'Old Copperback tails at first light on a big flood. Gold spoon. Trust me.',
    ],
  },
  wren: {
    title: "Wren's Fly Shop",
    short: "Wren's",
    slots: ['rod', 'reel', 'line', 'lure', 'boat', 'engine'],
    alsoSells: { boat: 'bea', engine: 'bea' },
    face: wrenFace,
    lines: [
      'Welcome to the mill! Grandad built that wheel.',
      'Cast upstream and let your fly drift down to them.',
      'False cast on the beat, then let it fly.',
      'The goldens only live up in the canyon pool.',
      'Old Speckle takes a dry fly at dusk, or nothing at all.',
      'Throw the anchor (R) if the current gets pushy.',
      'Flathead catfish own the deep runs at night.',
    ],
  },
};

// Mini chart of Lake Mirren's zones for the map's side panel.
function lakeChart() {
  return `<svg viewBox="0 0 260 170" class="lake-chart" aria-label="Lake Mirren zones">
    <rect width="260" height="170" rx="14" fill="#f3e4c2"/>
    <path d="M40 92 Q20 60 52 44 Q70 36 86 50 Q110 20 160 22 Q215 22 232 60 Q246 100 214 130 Q180 156 130 152 Q90 150 70 128 Q44 124 40 92 Z" fill="#7fc3cf" stroke="#4f8fa0" stroke-width="3"/>
    <ellipse cx="58" cy="76" rx="26" ry="24" fill="#6fae92" opacity="0.55"/>
    <path d="M118 38 Q128 70 132 88 Q140 110 152 126" stroke="#2f6f8c" stroke-width="18" fill="none" stroke-linecap="round" opacity="0.6"/>
    <path d="M236 82 L200 88" stroke="#b8a98a" stroke-width="10" stroke-linecap="round"/>
    <circle cx="198" cy="88" r="9" fill="none" stroke="#8a7560" stroke-width="2" stroke-dasharray="3 3"/>
    <circle cx="130" cy="128" r="8" fill="#9bcf7a" stroke="#4a6e3a" stroke-width="2.5"/>
    <g font-family="Fredoka, sans-serif" font-weight="700" font-size="11" fill="#4a3626" text-anchor="middle" paint-order="stroke" stroke="#f3e4c2" stroke-width="3">
      <text x="58" y="80">Weed Bay</text><text x="142" y="70">Deep Channel</text><text x="200" y="74">Rocky Point</text>
      <text x="182" y="120">Open Water</text><text x="130" y="148">Camp Island</text>
    </g>
  </svg>`;
}

// Hand-drawn style world map. Locked places get a padlock, roads are dashed.
function mapArt(s) {
  const pins = AREAS.map((a) => {
    const unlocked = s.unlockedAreas.includes(a.id);
    const here = s.currentArea === a.id;
    return `<g class="pin ${unlocked ? 'open' : 'locked'} ${here ? 'here' : ''}" data-id="${a.id}" transform="translate(${a.x} ${a.y})">
      <circle r="30" class="pin-hit"/>
      <circle r="20" class="pin-dot"/>
      ${unlocked ? '<path d="M-7 1 L-2 6 L8 -5" class="pin-check"/>' : a.secret ? '<text y="7" text-anchor="middle" class="pin-q">?</text>' : '<g class="lock"><rect x="-7" y="-2" width="14" height="11" rx="2"/><path d="M-4 -2 v-4 a4 4 0 0 1 8 0 v4"/></g>'}
      ${here ? '<g transform="translate(0 -40)"><g class="boat-marker"><path d="M-14 0 L14 0 L9 8 L-9 8 Z"/><path d="M0 0 L0 -16 L10 -4 Z" class="sail"/></g></g>' : ''}
      <text y="44" text-anchor="middle" class="pin-label">${a.name}</text>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 1000 620" class="map-svg" role="img" aria-label="World map">
    <defs>
      <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.33  0 0 0 0 0.2  0 0 0 0.09 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
      <pattern id="waves" width="40" height="20" patternUnits="userSpaceOnUse"><path d="M0 12 q10 -8 20 0 t20 0" fill="none" stroke="#7fb8c4" stroke-width="2" opacity="0.55"/></pattern>
      <radialGradient id="vig" cx="50%" cy="50%" r="70%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#6b4a2e" stop-opacity="0.28"/></radialGradient>
    </defs>
    <rect width="1000" height="620" rx="26" fill="#f3e4c2"/>
    <!-- sea on the right -->
    <path d="M640 0 Q700 120 660 230 Q620 330 700 420 Q760 500 720 620 L1000 620 L1000 0 Z" fill="#a9d4dc"/>
    <path d="M640 0 Q700 120 660 230 Q620 330 700 420 Q760 500 720 620 L1000 620 L1000 0 Z" fill="url(#waves)"/>
    <path d="M640 0 Q700 120 660 230 Q620 330 700 420 Q760 500 720 620" fill="none" stroke="#e6cf9a" stroke-width="10"/>
    <path d="M840 470 q40 -30 90 0 q30 40 -10 80 q-60 30 -90 -20 q-10 -40 10 -60 Z" fill="#5d93a8" opacity="0.7"/>
    <!-- hills & forests -->
    ${trees(60, 90, 9)}${trees(250, 520, 7)}${trees(330, 150, 8)}${trees(520, 120, 6)}${trees(90, 300, 6)}
    <path d="M40 220 q40 -50 80 0 q40 -60 90 0" fill="#b8cf8a" stroke="#6b8a4a" stroke-width="3"/>
    <path d="M470 600 q40 -60 90 0 q30 -40 70 0" fill="#b8cf8a" stroke="#6b8a4a" stroke-width="3"/>
    <!-- water bodies -->
    <ellipse cx="170" cy="455" rx="62" ry="40" fill="#7fc3cf" stroke="#4f8fa0" stroke-width="4"/>
    <path d="M360 270 q50 -60 130 -10 q50 50 -10 90 q-70 40 -130 0 q-30 -40 10 -80 Z" fill="#7fc3cf" stroke="#4f8fa0" stroke-width="4"/>
    <!-- river from the pond to the lake and on to the coast -->
    <path d="M228 440 Q300 420 330 360 Q350 320 380 300" fill="none" stroke="#7fc3cf" stroke-width="12" stroke-linecap="round"/>
    <path d="M490 320 Q540 380 560 470 Q580 540 650 520 Q690 500 700 440" fill="none" stroke="#7fc3cf" stroke-width="14" stroke-linecap="round"/>
    <!-- route -->
    <path d="M170 455 Q300 400 430 300 Q520 420 560 505 Q680 420 735 335 Q820 230 885 150" fill="none" stroke="#8a5a34" stroke-width="4" stroke-dasharray="4 12" stroke-linecap="round" class="route"/>
    <!-- compass -->
    <g transform="translate(90 545)" class="compass"><circle r="34" fill="#fff6e0" stroke="#8a5a34" stroke-width="3"/><path d="M0 -28 L7 0 L0 28 L-7 0 Z" fill="#e2574c" stroke="#8a5a34" stroke-width="2"/><path d="M0 0 L7 0 L0 28 L-7 0 Z" fill="#fff6e0"/><text y="-38" text-anchor="middle">N</text></g>
    <text x="840" y="70" class="map-sea">The Open Blue</text>
    ${pins}
    <g pointer-events="none"><rect width="1000" height="620" rx="26" filter="url(#paper)" fill="#000"/>
    <rect width="1000" height="620" rx="26" fill="url(#vig)"/>
    <rect x="6" y="6" width="988" height="608" rx="22" fill="none" stroke="#8a5a34" stroke-width="5"/></g>
  </svg>`;
}

function trees(x, y, n) {
  let out = '';
  let s = x * 31 + y;
  for (let i = 0; i < n; i++) {
    s = (s * 9301 + 49297) % 233280;
    const dx = (s / 233280) * 110;
    s = (s * 9301 + 49297) % 233280;
    const dy = (s / 233280) * 60;
    const tx = x + dx, ty = y + dy;
    out += `<path d="M${tx} ${ty - 22} L${tx + 11} ${ty} L${tx - 11} ${ty} Z" fill="#6fa35a" stroke="#4a6e3a" stroke-width="2.5" stroke-linejoin="round"/><rect x="${tx - 2}" y="${ty}" width="4" height="6" fill="#8a5a34"/>`;
  }
  return out;
}
