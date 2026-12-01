// ?sandbox in the URL plays on a separate save slot, for testing without touching real progress
const SANDBOX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('sandbox');
const KEY = SANDBOX ? 'pondfishing.sandbox.v1' : 'pondfishing.save.v1';

const DEFAULTS = () => ({
  v: 1,
  money: 0,
  owned: ['rod_willow', 'reel_rusty', 'line_old', 'lure_bread'],
  equipped: { rod: 'rod_willow', reel: 'reel_rusty', line: 'line_old', lure: 'lure_bread', engine: null },
  boats: [],
  unlockedAreas: ['pond'],
  currentArea: 'pond',
  log: {},
  stats: { caught: 0, earned: 0, snapped: 0 },
  settings: { master: 0.8, music: 0.55, sfx: 0.85, offsetMs: 0 },
  seenTutorial: false,
  tutorialDone: false,
  visited: [],
  dev: null, // { prevMoney } while dev mode is on
});

export class Save {
  constructor() {
    this.data = DEFAULTS();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = DEFAULTS();
        this.data = {
          ...base,
          ...parsed,
          equipped: { ...base.equipped, ...parsed.equipped },
          stats: { ...base.stats, ...parsed.stats },
          settings: { ...base.settings, ...parsed.settings },
        };
        // older saves tracked the tutorial with a single flag
        if (parsed.seenTutorial && !parsed.visited) this.data.visited = ['pond'];
      }
    } catch (e) {
      console.warn('save load failed', e);
    }
  }

  write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('save failed', e);
    }
  }

  reset() {
    this.data = DEFAULTS();
    this.write();
  }
}
