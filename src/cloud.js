// Cloud saves behind a short game code, so progress can follow a player to
// another computer. Each save is one Firestore document, saves/{CODE}, holding
// the save as a JSON string. There's no sign-in: the code itself is the key.
// The security rules (firestore.rules) only allow fetching a document by its
// exact code, never listing them, so a code can't be found by browsing.
//
// Talks to Firestore's REST API directly to keep the Firebase SDK out of the
// bundle. Everything here fails soft: offline, the game just plays locally.

import { RECENT_KEY } from './save.js';

export const FIREBASE_PROJECT = 'pond-hopper-x7jwk';
const BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents/saves`;

// no 0/O, 1/I/L: easy to read aloud and type
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LEN = 8;

export function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LEN));
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

// "perch-4k2q" / "PERCH 4K2Q" / "perch4k2q" -> "PERCH4K2Q"; null if it can't be a code
export function cleanCode(text) {
  const c = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== CODE_LEN) return null;
  return [...c].every((ch) => ALPHABET.includes(ch)) ? c : null;
}

// for display: ABCD-EFGH
export const prettyCode = (c) => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : '');

// The save stored under a code: { data, savedAt }, or null if there isn't one.
// Throws on network trouble so callers can tell "no such code" from "offline".
export async function fetchCloudSave(code) {
  const r = await fetch(`${BASE}/${code}`, { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`cloud ${r.status}`);
  const doc = await r.json();
  const data = JSON.parse(doc.fields?.data?.stringValue || 'null');
  if (!data || typeof data !== 'object') return null;
  return { data, savedAt: Number(data.savedAt) || 0 };
}

export async function pushCloudSave(code, data, { keepalive = false } = {}) {
  const body = JSON.stringify({
    fields: {
      data: { stringValue: JSON.stringify(data) },
      updated: { timestampValue: new Date().toISOString() },
    },
  });
  const r = await fetch(`${BASE}/${code}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body, keepalive });
  if (!r.ok) throw new Error(`cloud ${r.status}`);
}

// Saves this computer has played, newest first: [{ code, caught, money, at }].
// Just a shortcut list for switching saves; the saves themselves live in the cloud.
export function recentSaves() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(list) ? list.filter((r) => r && cleanCode(r.code)) : [];
  } catch (e) {
    return [];
  }
}

export function rememberSave(code, data) {
  const entry = { code, caught: data.stats?.caught ?? 0, money: data.money ?? 0, at: Date.now() };
  const list = [entry, ...recentSaves().filter((r) => r.code !== code)].slice(0, 12);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch (e) { /* private mode */ }
}

export function forgetSave(code) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recentSaves().filter((r) => r.code !== code)));
  } catch (e) { /* private mode */ }
}

// Keeps the linked code's cloud copy up to date while you play: changes are
// sent at most every 15 s, plus once more when the tab is hidden or closed.
export class CloudSync {
  constructor(save) {
    this.save = save;
    this.lastSync = 0; // ms timestamp of the last successful upload
    this.error = null;
    this.busy = false;
    this.onChange = null; // the options panel listens to refresh its status line
    setInterval(() => this.flush(), 15000);
    const bye = () => this.flush({ keepalive: true });
    addEventListener('pagehide', bye);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && bye());
  }

  get code() {
    return this.save.data.cloudCode || null;
  }

  async flush({ keepalive = false, force = false } = {}) {
    if (!this.code || this.busy || (!this.save.dirty && !force)) return;
    this.busy = true;
    this.save.dirty = false;
    try {
      await pushCloudSave(this.code, this.save.data, { keepalive });
      this.lastSync = Date.now();
      this.error = null;
      rememberSave(this.code, this.save.data);
    } catch (e) {
      this.save.dirty = true; // try again next time
      this.error = navigator.onLine === false ? 'offline' : 'error';
    }
    this.busy = false;
    this.onChange?.();
  }

  // Give this game a code and upload it straight away.
  async link() {
    let code = newCode();
    // a clash is vanishingly unlikely, but cheap to rule out
    for (let i = 0; i < 3 && (await fetchCloudSave(code)); i++) code = newCode();
    this.save.data.cloudCode = code;
    this.save.write();
    await this.flush({ force: true });
    if (this.error) {
      this.save.data.cloudCode = null;
      this.save.write();
      throw new Error(this.error);
    }
    return code;
  }

  // Before this computer moves on to another save: make sure this one has a
  // code and its latest progress is in the cloud. Returns the code; throws
  // ('offline' / 'error') if it couldn't be stored, so nothing is lost.
  async setAside() {
    const code = this.code || (await this.link());
    await this.flush({ force: true });
    if (this.error) throw new Error(this.error);
    rememberSave(code, this.save.data);
    return code;
  }

  // Played further on another computer since this one last saved? Returns the
  // newer cloud save, or null.
  async newerInCloud() {
    if (!this.code) return null;
    try {
      const remote = await fetchCloudSave(this.code);
      if (remote && remote.savedAt > (this.save.data.savedAt || 0) + 1000) return remote;
    } catch (e) { /* offline: keep playing on the local copy */ }
    return null;
  }
}
