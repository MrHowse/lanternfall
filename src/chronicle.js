// The Chronicle: everything Lanternfall remembers between descents, in one
// plain JSON object (see MODDING.md, "The Chronicle"). This file is pure and
// Node-safe: no DOM, no storage, no clock. The UI loads the object from
// localStorage, the engine reads a copy of it during a run (game.s.chron) and
// writes events into game.s.chronOut, and when the run ends
// advanceChronicle(chron, summary, events) folds the run into a new chronicle.
//
// Schema v1 (keys are reserved even when nothing uses them yet):
//   v            1
//   night        how many descents have ended (each one is a "night")
//   totals       lifetime counts: runs, kills, deepest, wins, gold, potions, scrolls, turns, ...
//   records      run summaries, newest first (max RECORDS_MAX)
//   line         the Line of the Flame: death records, newest first (max LINE_MAX)
//   gutters      gutterlights: lanterns of the dead still burning below (max GUTTERS_MAX)
//   lore         { loreId: night }       codex    { pageId: night }
//   wardenMemory [callingId, max 3]      hints    { id: true }
//   flags        { ... }                 mods     { modName: anything }

export const CHRONICLE_KEY = 'lanternfall.chronicle.v1';
export const RECORDS_MAX = 100;
export const LINE_MAX = 12;
export const GUTTERS_MAX = 6;

export function emptyChronicle() {
  return {
    v: 1, night: 0,
    totals: { runs: 0, kills: 0, deepest: 0, wins: 0, gold: 0, potions: 0, scrolls: 0, turns: 0 },
    records: [], line: [], gutters: [],
    lore: {}, codex: {}, wardenMemory: [], hints: {}, flags: {}, mods: {},
  };
}

// Where an unreadable Chronicle is copied before a fresh one replaces it, so the
// lifetime it held is not lost for good (it can be mended by hand and put back).
export const CHRONICLE_BACKUP_KEY = 'lanternfall.chronicle.v1.unreadable';
// How many damaged copies are kept: the first under CHRONICLE_BACKUP_KEY, later
// ones under CHRONICLE_BACKUP_KEY + '.2', '.3' and so on.
export const CHRONICLE_BACKUPS_MAX = 9;

// The key the n-th backup lives under (n from 1).
export function chronicleBackupKey(n) { return n <= 1 ? CHRONICLE_BACKUP_KEY : `${CHRONICLE_BACKUP_KEY}.${n}`; }

// Copy unreadable Chronicle text into the first free backup key, never over an
// older copy. If the same text is already kept (the page was reloaded before the
// fresh Chronicle was saved), that key is reused. `store` is anything with
// getItem/setItem (localStorage, or a fake in tests). Returns the key the text
// is kept under, or null if it could not be kept (storage full, every slot used,
// or storage unavailable): the caller must not claim a copy exists then.
export function backupChronicleText(store, text) {
  try {
    for (let n = 1; n <= CHRONICLE_BACKUPS_MAX; n++) {
      const key = chronicleBackupKey(n);
      const held = store.getItem(key);
      if (held === text) return key;
      if (held == null) { store.setItem(key, text); return store.getItem(key) === text ? key : null; }
    }
  } catch { /* storage unavailable or full */ }
  return null;
}

// The title-screen note for an unreadable Chronicle. `key` is where
// backupChronicleText kept the damaged copy, or null if it could not keep one:
// the note only promises a copy that exists. Plain text; the UI adds markup.
export function unreadableNote(key) {
  const head = 'Your Chronicle could not be read, so the city remembers nothing of you and starts afresh.';
  return key
    ? { head, tail: 'The damaged copy is kept in this browser’s storage as', key, end: 'in case someone patient can mend it.' }
    : { head, tail: 'The browser would not hold a spare copy, so the next save writes over the damaged one. If it matters, copy it out of this browser’s storage now, from', key: CHRONICLE_KEY, end: 'before you play on.' };
}

// Read the stored text of a Chronicle. null or '' means there is none yet.
// Text that is not JSON, or JSON that is not a plain object, is unreadable: the
// caller backs it up and tells the player rather than wiping it in silence.
// Returns { chron, unreadable }.
export function readChronicleText(text) {
  if (text == null || text === '') return { chron: emptyChronicle(), unreadable: false };
  let raw;
  try { raw = JSON.parse(text); } catch { return { chron: emptyChronicle(), unreadable: true }; }
  if (raw === null) return { chron: emptyChronicle(), unreadable: false };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { chron: emptyChronicle(), unreadable: true };
  return { chron: normaliseChronicle(raw), unreadable: false };
}

// Fill in anything missing (a chronicle from storage, or one a test made by hand).
// Returns a new object; the input is not changed.
export function normaliseChronicle(c) {
  const e = emptyChronicle();
  if (!c || typeof c !== 'object') return e;
  const out = { ...e, ...structuredClone(c) };
  out.totals = { ...e.totals, ...(out.totals || {}) };
  for (const k of ['records', 'line', 'gutters', 'wardenMemory']) if (!Array.isArray(out[k])) out[k] = [];
  for (const k of ['lore', 'codex', 'hints', 'flags', 'mods']) if (!out[k] || typeof out[k] !== 'object') out[k] = {};
  out.v = 1;
  out.night = Number(out.night) || 0;
  return out;
}

// First load after wave 1: carry an older player's lifetime totals and run list
// (kept in lanternfall.meta.v1 before the Chronicle existed) into a new chronicle,
// so unlocked callings and ancestries stay unlocked. meta.totals wins; without it
// the totals are added up from meta.runs, as the old ui.totals() did.
export function chronicleFromMeta(meta) {
  const c = emptyChronicle();
  if (!meta || typeof meta !== 'object') return c;
  const runs = Array.isArray(meta.runs) ? meta.runs.filter((r) => r && typeof r === 'object') : [];
  let t = meta.totals && typeof meta.totals === 'object' ? meta.totals : null;
  if (!t) {
    t = { runs: 0, kills: 0, potions: 0, scrolls: 0, deepest: 0, wins: 0, gold: 0 };
    for (const r of runs) { t.runs++; t.kills += r.kills || 0; t.deepest = Math.max(t.deepest, r.deepest || 0); t.wins += r.won ? 1 : 0; t.gold += r.gold || 0; }
  }
  for (const [k, v] of Object.entries(t)) if (typeof v === 'number' && Number.isFinite(v)) c.totals[k] = v;
  c.night = Math.max(c.totals.runs || 0, runs.length);
  c.records = runs.slice(0, RECORDS_MAX).map((r, i) => ({ ...structuredClone(r), night: r.night ?? Math.max(1, c.night - i) }));
  return c;
}

// Reducers: fn(chron, event, summary) changes chron (a private copy) for one
// event type, and may return a change line (or a list of them) for the Night card.
const REDUCERS = {};
export function registerChronicleReducer(t, fn) { (REDUCERS[t] ||= []).push(fn); }
export function chronicleReducers() { return REDUCERS; }

// Totals the summary adds up (as the old unlock code did), and ones it keeps the best of.
const SUM = { kills: 'kills', gold: 'gold', potions: 'potions', scrolls: 'scrolls', turns: 'turn' };
const BEST = { deepest: 'deepest' };

// Fold one finished run into the chronicle. Pure: it returns a new chronicle and
// does not touch its arguments.
//   summary: game.summary() (it must carry `date` itself: no clock in here)
//   events:  game.s.chronOut, in order
// Returns { chron, changes: [string] }.
export function advanceChronicle(chron, summary = {}, events = []) {
  const c = normaliseChronicle(chron);
  const changes = [];
  const say = (r) => { if (Array.isArray(r)) for (const x of r) say(x); else if (typeof r === 'string' && r) changes.push(r); };
  c.night++;
  const t = c.totals;
  t.runs = (t.runs || 0) + 1;
  for (const [k, from] of Object.entries(SUM)) t[k] = (t[k] || 0) + (Number(summary[from]) || 0);
  for (const [k, from] of Object.entries(BEST)) t[k] = Math.max(t[k] || 0, Number(summary[from]) || 0);
  if (summary.won) t.wins = (t.wins || 0) + 1;
  // Anything else a mod or later system counts: summary.tally = { key: n } adds up.
  for (const [k, v] of Object.entries(summary.tally || {})) if (typeof v === 'number') t[k] = (t[k] || 0) + v;
  const rec = structuredClone({ ...summary, night: c.night });
  c.records.unshift(rec);
  if (c.records.length > RECORDS_MAX) c.records.length = RECORDS_MAX;
  // Gutters this night touched (taken from, tended) don't burn down tonight.
  const touched = new Set();
  for (const e of events || []) {
    if (!e || !e.t) continue;
    if (e.t === 'gutter' && e.id != null) touched.add(e.id);
    for (const fn of REDUCERS[e.t] || []) say(fn(c, structuredClone(e), summary));
  }
  // Night's end: every untouched gutter loses a night, and goes out at none.
  const keep = [];
  for (const g of c.gutters) {
    if (g.night !== c.night && !touched.has(g.id)) g.nights = (g.nights ?? 0) - 1;
    if ((g.nights ?? 0) <= 0) say(burnOut(c, g));
    else keep.push(g);
  }
  c.gutters = keep;
  // A win frees the flame: the line starts again.
  if (summary.won) {
    if (c.line.length) {
      c.flags.freedLines = (c.flags.freedLines || 0) + 1;
      c.line = [];
      say('The flame is freed. A new line begins.');
    }
  }
  return { chron: c, changes };
}

// A gutterlight goes out for good. Sister Ama, at the Chapel of the Last Candle, keeps the names.
export function burnOut(c, g) {
  const list = (c.flags.ama ||= []);
  if (g.name && !list.includes(g.name)) list.push(g.name);
  if (list.length > 60) list.splice(0, list.length - 60);
  return `${g.name || 'Someone'}'s lantern has burnt down. Sister Ama adds the name to her list.`;
}

// ---------- your descents: wins out of runs, recent against all time ----------
export const DESCENTS_LAST = 20; // "the last 20"
export const DESCENTS_WARN = 0.12; // above this over the last 20, the title screen says so (top of the 8-12% band)

// Pure: wins out of runs for the title screen's "Your descents" table.
// records: chron.records (newest first, at most RECORDS_MAX); totals: chron.totals.
// All time overall comes from the lifetime totals; by calling, it can only count
// the records kept (keptAll is false once older ones have dropped off).
// Returns { last: {runs, wins}, all: {runs, wins}, callings: [{ id, last, all }],
// keptAll, warn } with callings in order of most played (recently, then overall).
export function descentRates(records = [], totals = {}, n = DESCENTS_LAST) {
  const recs = (Array.isArray(records) ? records : []).filter((r) => r && typeof r === 'object');
  const count = (list) => ({ runs: list.length, wins: list.filter((r) => r.won).length });
  const recent = recs.slice(0, n);
  const last = count(recent);
  const kept = count(recs);
  const all = { runs: Math.max(Number(totals.runs) || 0, kept.runs), wins: Math.max(Number(totals.wins) || 0, kept.wins) };
  const by = new Map();
  for (const r of recs) {
    const id = r.calling || r.kit || 'wanderer';
    if (!by.has(id)) by.set(id, { id, last: { runs: 0, wins: 0 }, all: { runs: 0, wins: 0 } });
    by.get(id).all.runs++; if (r.won) by.get(id).all.wins++;
  }
  for (const r of recent) { const c = by.get(r.calling || r.kit || 'wanderer'); c.last.runs++; if (r.won) c.last.wins++; }
  const callings = [...by.values()].sort((a, b) => b.last.runs - a.last.runs || b.all.runs - a.all.runs || a.id.localeCompare(b.id));
  const warn = last.runs >= n && last.wins / last.runs > DESCENTS_WARN;
  return { last, all, callings, keptAll: kept.runs >= all.runs, warn };
}
