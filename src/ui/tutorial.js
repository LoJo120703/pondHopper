// First-time coach card. Walks a new angler through their first catch,
// moving on when they actually do each thing rather than on a timer.

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// done(game, tut) returns true when the step is complete.
const STEPS = [
  {
    id: 'move',
    title: 'Welcome to Willow Pond!',
    text: 'Walk with <kbd>W A S D</kbd> and look around with <span class="nw"><kbd>Q</kbd> <kbd>E</kbd></span>. Head down the dock toward the water.',
    done: (g, tut) => tut.moved > 2.5 || tut.stepT > 12 || g.fishing.state !== 'idle',
  },
  {
    id: 'cast',
    title: 'Cast your line',
    text: '<b>Hold left click</b> to charge, then <b>release</b> to cast. Let go in the gold zone for a perfect cast.',
    done: (g) => ['flying', 'waiting', 'nibble', 'bite'].includes(g.fishing.state),
  },
  {
    id: 'wait',
    title: 'Watch the bobber',
    text: 'A fish will nibble a few times first, so hold still. When the bobber <b>dunks under</b> and the <b>!</b> pops up, <b>click</b> to hook it.',
    done: (g) => ['hooked', 'reeling'].includes(g.fishing.state),
    back: (g) => g.fishing.state === 'idle',
  },
  {
    id: 'reel',
    title: 'Reel to the beat',
    text: '<b>Scroll ↓</b> as teal notes reach the ring. When an <b>orange</b> run note comes, <b>scroll ↑</b> to give line. Misses add tension, so don\'t let it snap!',
    done: (g) => ['landing', 'show'].includes(g.fishing.state),
    back: (g) => g.fishing.state === 'snapped',
  },
  {
    id: 'shop',
    title: 'Nice catch!',
    text: 'Every fish is sold for cash automatically. Spend it at <b>Gil\'s shack</b> (press <kbd>F</kbd> nearby) on better gear.',
    done: (g, tut) => g.panels.open === 'shop' || (g.fishing.state === 'idle' && tut.stepT > 14),
  },
  {
    id: 'menus',
    title: 'You\'re all set',
    text: '<kbd>I</kbd> opens your tackle box to swap gear, <kbd>Tab</kbd> opens your fish log. Rarer fish live farther out. Happy fishing!',
    done: (g, tut) => tut.stepT > 9,
  },
];

export class Tutorial {
  constructor(game, root) {
    this.game = game;
    this.card = el(`<div class="tut hidden">
      <div class="tut-head"><span class="tut-step"></span><button class="tut-skip">Skip tutorial</button></div>
      <h3></h3><p></p>
      <div class="tut-dots"></div>
    </div>`);
    root.appendChild(this.card);
    this.card.querySelector('.tut-skip').addEventListener('click', (e) => {
      e.stopPropagation();
      this.finish();
    });
    this.active = false;
  }

  // only for brand-new players
  maybeStart() {
    const s = this.game.save.data;
    if (s.tutorialDone || s.stats.caught > 0) return;
    this.active = true;
    this.lastPos = this.game.player.pos.clone();
    this.go(0);
  }

  go(i) {
    this.i = i;
    this.stepT = 0;
    this.moved = 0;
    const st = STEPS[i];
    this.card.querySelector('.tut-step').textContent = `Step ${i + 1} of ${STEPS.length}`;
    this.card.querySelector('h3').textContent = st.title;
    this.card.querySelector('p').innerHTML = st.text;
    this.card.querySelector('.tut-dots').innerHTML = STEPS.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('');
    this.card.classList.remove('hidden', 'pop');
    void this.card.offsetWidth; // restart the pop animation
    this.card.classList.add('pop');
    if (i > 0) this.game.audio.ui('tap');
  }

  update(dt) {
    if (!this.active) return;
    const g = this.game;
    // tuck the card away while a menu is open
    this.card.classList.toggle('hidden', !!g.panels.open);
    this.stepT += dt;
    const p = g.player.pos;
    this.moved += Math.hypot(p.x - this.lastPos.x, p.z - this.lastPos.z);
    this.lastPos.copy(p);
    const st = STEPS[this.i];
    if (st.back && st.back(g)) {
      // reeled in early, or the line snapped: try again from the cast
      this.go(STEPS.findIndex((s) => s.id === 'cast'));
      return;
    }
    if (st.done(g, this)) {
      if (this.i + 1 < STEPS.length) this.go(this.i + 1);
      else this.finish();
    }
  }

  finish() {
    this.active = false;
    this.card.classList.add('hidden');
    this.game.save.data.tutorialDone = true;
    this.game.save.write();
  }
}
