// The one way Lanternfall keeps anything in the browser. Every lasting key the
// game writes goes through here, and every one is listed in LASTING_KEYS (the
// export and import in src/transfer.js and src/ui-saves.js use the same list).
// Node-safe: localStorage is looked up when a call is made (tests put a Map
// behind globalThis.localStorage), and every call survives storage that is
// missing, sandboxed or full.
import { CHRONICLE_KEY, CHRONICLE_BACKUP_KEY, CHRONICLE_BACKUPS_MAX, chronicleBackupKey } from './chronicle.js';

// The run in progress (Game.toJSON()); removed when the run ends.
export const SAVE_KEY = 'lanternfall.save.v1';
// A save from another version of the game can't be continued; boot() moves it
// here, as it was, instead of deleting it. One copy: a newer one replaces it.
export const OLD_SAVE_KEY = 'lanternfall.save.old';
// Settings: sound and volumes, zoom, motion, font size, hints, auto-explore pace,
// the last character made, which What's new card was seen. Lifetime data lives
// in the Chronicle (older games also kept totals, runs and legends here; the
// Chronicle carries them over once, see src/chronicle.js).
export const META_KEY = 'lanternfall.meta.v1';
export { CHRONICLE_KEY };
// The data an import replaced, so the import can be undone (src/ui-saves.js).
export const BACKUP_KEY = 'lanternfall.backup';
// Written and removed at once at start-up, to learn whether storage works.
export const PROBE_KEY = 'lanternfall.probe';
// Mods loaded from a file on the title screen's Mods sheet (src/filemods.js):
// [{ name, code, on }]. Never exported: an export file carries no code.
export const FILEMODS_KEY = 'lanternfall.filemods.v1';

// Every key the game writes, and what it holds. `exported` keys travel in an
// export file; the others belong to this browser alone.
export const LASTING_KEYS = [
  { key: SAVE_KEY, what: 'the run in progress', exported: true },
  { key: META_KEY, what: 'settings', exported: true },
  { key: CHRONICLE_KEY, what: 'the Chronicle: everything remembered between descents, legends included', exported: true },
  { key: OLD_SAVE_KEY, what: 'a save from another version, set aside', exported: false },
  { key: CHRONICLE_BACKUP_KEY, what: `copies of an unreadable Chronicle (then ${chronicleBackupKey(2)} ... ${chronicleBackupKey(CHRONICLE_BACKUPS_MAX)})`, exported: false },
  { key: BACKUP_KEY, what: 'what the last import replaced, for Undo import', exported: false },
  { key: PROBE_KEY, what: 'a moment’s test that storage works (removed at once)', exported: false },
  { key: FILEMODS_KEY, what: 'mods loaded from a file, as text (code is never exported)', exported: false },
];

// Is `key` one the game may write? (The unreadable-Chronicle copies count.)
export function isLastingKey(key) {
  if (LASTING_KEYS.some((k) => k.key === key)) return true;
  for (let n = 2; n <= CHRONICLE_BACKUPS_MAX; n++) if (key === chronicleBackupKey(n)) return true;
  return false;
}

const ls = () => globalThis.localStorage;

// The settings as stored: always a plain object, the defaults when the stored
// value is missing or not an object (hand-edited storage), and a zoom that is a
// number in 14..44 as the + and - keys keep it.
export const ZOOM_MIN = 14, ZOOM_MAX = 44;
export function readMeta() {
  const m = store.get(META_KEY, null);
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { sound: true, zoom: 26 };
  if (m.zoom != null) m.zoom = Number.isFinite(m.zoom) ? Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, m.zoom)) : 26;
  return m;
}

export const store = {
  // Parsed JSON, or `d` when the key is empty, unreadable or storage is missing.
  get(k, d) { try { const v = ls().getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  // Returns false when the write failed (storage full, or unavailable).
  set(k, v) { try { ls().setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  // The stored text as it is, or null.
  raw(k) { try { return ls().getItem(k); } catch { return null; } },
  // Store a string as it is (no JSON round trip). False when the write failed.
  setRaw(k, v) { try { ls().setItem(k, v); return true; } catch { return false; } },
  del(k) { try { ls().removeItem(k); } catch { /* ignore */ } },
  // getItem/setItem that throw as localStorage does, for code written against
  // that shape (backupChronicleText).
  getItem(k) { return ls().getItem(k); },
  setItem(k, v) { ls().setItem(k, v); },
  // Can this page keep anything at all? (Not in some sandboxed frames.) Storage
  // that is full still works: a quota error with something already stored is a
  // full store, not a blocked one (old Safari's private mode, which holds nothing
  // and refuses every write, stays not working).
  works() {
    try { ls().setItem(PROBE_KEY, '1'); ls().removeItem(PROBE_KEY); return true; } catch (e) {
      try { return (/quota/i.test(e?.name || '') || e?.code === 22 || e?.code === 1014) && ls().length > 0; } catch { return false; }
    }
  },
};
