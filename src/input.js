// Keyboard, mouse and scroll-wheel state. Wheel notches are turned into
// discrete "ticks" so trackpads and clicky wheels behave the same in the
// rhythm game.

export class Input {
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, left: false, right: false, leftPressed: false, leftReleased: false, rightPressed: false, dx: 0, dy: 0 };
    this.zoom = 0;
    this.onTick = null; // (dir, perfTimeMs) => void, dir +1 = scroll down (reel)
    this._acc = 0;
    this._accDir = 0;
    this._lastTick = 0;

    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = this.mouse.right = false;
    });
    addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      if (this.mouse.right) {
        this.mouse.dx += e.movementX;
        this.mouse.dy += e.movementY;
      }
    });
    el.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouse.left = true;
        this.mouse.leftPressed = true;
      } else if (e.button === 2) {
        this.mouse.right = true;
        this.mouse.rightPressed = true;
      }
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.mouse.left) {
        this.mouse.left = false;
        this.mouse.leftReleased = true;
      } else if (e.button === 2) this.mouse.right = false;
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
  }

  onWheel(e) {
    if (e.target.closest && e.target.closest('.scrollable')) return;
    e.preventDefault();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 33;
    else if (e.deltaMode === 2) dy *= 400;
    this.zoom += dy;
    const dir = Math.sign(dy);
    if (!dir) return;
    if (dir !== this._accDir) {
      this._acc = 0;
      this._accDir = dir;
    }
    this._acc += Math.abs(dy);
    const now = performance.now();
    if (this._acc >= 40 && now - this._lastTick > 60) {
      this._acc = 0;
      this._lastTick = now;
      if (this.onTick) this.onTick(dir, now);
    }
  }

  down(code) {
    return this.keys.has(code);
  }

  hit(code) {
    return this.pressed.has(code);
  }

  axis(neg, pos) {
    return (this.keys.has(pos) ? 1 : 0) - (this.keys.has(neg) ? 1 : 0);
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.leftPressed = false;
    this.mouse.leftReleased = false;
    this.mouse.rightPressed = false;
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    this.zoom = 0;
  }
}
