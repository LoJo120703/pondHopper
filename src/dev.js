// Dev mode: Ctrl+Shift+D asks for the password and toggles unlimited money,
// so shops, permits and engines can be playtested quickly. Turning it off
// gives back the balance you had before. The state lives in the save.

const PASSWORD = 'DEV';
export const DEV_MONEY = 9999999;

export class DevMode {
  constructor(game, root) {
    this.game = game;
    this.dom = document.createElement('div');
    this.dom.className = 'dev-modal hidden';
    this.dom.innerHTML = `
      <form class="dev-card">
        <h2 class="dev-title"></h2>
        <input type="password" autocomplete="off" spellcheck="false" placeholder="Password">
        <p class="dev-msg"></p>
        <div class="dev-actions">
          <button type="button" class="buy dev-cancel">Cancel</button>
          <button type="submit" class="buy equip">OK</button>
        </div>
      </form>`;
    root.appendChild(this.dom);
    this.form = this.dom.querySelector('form');
    this.field = this.dom.querySelector('input');
    this.msg = this.dom.querySelector('.dev-msg');
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit();
    });
    this.dom.querySelector('.dev-cancel').addEventListener('click', () => this.close());
    this.field.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') this.close();
    });
    // keep clicks inside the prompt from casting the rod underneath it
    this.dom.addEventListener('mousedown', (e) => e.stopPropagation());
    this.dom.addEventListener('wheel', (e) => e.stopPropagation());

    addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyD') {
        e.preventDefault();
        if (this.isOpen) this.close();
        else this.open();
      }
    });
  }

  get on() {
    return !!this.game.save.data.dev;
  }

  get isOpen() {
    return !this.dom.classList.contains('hidden');
  }

  open() {
    this.dom.querySelector('.dev-title').textContent = this.on ? 'Turn off dev mode' : 'Turn on dev mode';
    this.msg.textContent = '';
    this.field.value = '';
    this.dom.classList.remove('hidden');
    this.game.input.keys.clear(); // don't keep walking while typing
    this.field.focus();
  }

  close() {
    this.dom.classList.add('hidden');
    this.field.blur();
  }

  submit() {
    if (this.field.value.trim() !== PASSWORD) {
      this.msg.textContent = 'Wrong password';
      this.form.classList.remove('shake');
      void this.form.offsetWidth;
      this.form.classList.add('shake');
      this.field.select();
      this.game.audio.ui('deny');
      return;
    }
    this.close();
    this.set(!this.on);
  }

  set(enabled) {
    const { save, ui, audio, panels } = this.game;
    const s = save.data;
    if (enabled) {
      s.dev = { prevMoney: s.money };
      s.money = DEV_MONEY;
      ui.setMapAvailable(true);
      ui.toast('Dev mode ON: unlimited money, travel anywhere from the map', 'gold', 2600);
    } else {
      s.money = s.dev?.prevMoney ?? s.money;
      s.dev = null;
      ui.setMapAvailable(s.boats.length > 0);
      // visiting a locked area in dev mode? head back to the pond
      if (!s.unlockedAreas.includes(s.currentArea)) {
        ui.toast("Dev mode OFF: this area isn't unlocked yet, heading back to Willow Pond", 'info', 2600);
        save.write();
        setTimeout(() => this.game.travel('pond'), 1200);
      } else ui.toast('Dev mode OFF: your old balance is back', 'info', 2600);
    }
    save.write();
    ui.setMoney(s.money, false);
    ui.setDev(enabled);
    audio.ui(enabled ? 'buy' : 'tap');
    if (panels.open) panels.render();
  }

  // runs every frame: whatever was spent comes straight back
  update() {
    const s = this.game.save.data;
    if (s.dev && s.money !== DEV_MONEY) {
      s.money = DEV_MONEY;
      this.game.ui.setMoney(s.money, false);
      if (this.game.panels.open) this.game.panels.render();
    }
  }
}
