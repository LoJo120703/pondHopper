// ?sandbox in the URL plays on a separate save slot, for testing without touching real progress
const SANDBOX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('sandbox');
const KEY = SANDBOX ? 'pondfishing.sandbox.v1' : 'pondfishing.save.v1';
export const RECENT_KEY = `${KEY}.codes`; // saves played on this computer, by game code

const DEFAULTS = () => ({
  v: 1,
  money: 0,
  owned: ['rod_willow', 'reel_rusty', 'line_old', 'lure_bread'],
  bait: {}, // single-use baits: id -> how many are left
  lurePrev: null, // the lure to tie back on when the single-use bait runs out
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
  cloudCode: null, // game code this save syncs to (see cloud.js)
  savedAt: 0, // ms timestamp of the last write, to tell which copy is newer
});

// Fill in anything an older (or another computer's) save is missing.
function fromStored(parsed) {
  const base = DEFAULTS();
  const data = {
    ...base,
    ...parsed,
    equipped: { ...base.equipped, ...parsed.equipped },
    bait: { ...base.bait, ...parsed.bait },
    stats: { ...base.stats, ...parsed.stats },
    settings: { ...base.settings, ...parsed.settings },
  };
  // older saves tracked the tutorial with a single flag
  if (parsed.seenTutorial && !parsed.visited) data.visited = ['pond'];
  return data;
}

export class Save {
  constructor() {
    this.data = DEFAULTS();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = fromStored(JSON.parse(raw));
    } catch (e) {
      console.warn('save load failed', e);
    }
  }

  // Anything worth keeping beyond a fresh start? (asks before overwriting it)
  get hasProgress() {
    const d = this.data;
    return d.stats.caught > 0 || d.money > 0 || d.boats.length > 0 || d.owned.length > DEFAULTS().owned.length;
  }

  write() {
    this.data.savedAt = Date.now();
    this.dirty = true; // the cloud sync picks this up
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('save failed', e);
    }
  }

  // Take over a save from the cloud (keeps its savedAt, so it isn't pushed straight back).
  adopt(data, cloudCode) {
    this.data = fromStored(data);
    this.data.cloudCode = cloudCode;
    this.dirty = false;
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
