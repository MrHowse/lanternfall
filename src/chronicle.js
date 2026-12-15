// The Chronicle: everything Lanternfall remembers between descents, in one
// plain JSON object (see MODDING.md, "The Chronicle"). This file is pure and
// Node-safe: no DOM, no storage, no clock. The UI loads the object from
// localStorage, the engine reads a copy of it during a run (game.s.chron) and
// writes events into game.s.chronOut, and when the run ends
// advanceChronicle(chron, summary, events) folds the run into a new chronicle.
//
// Schema (keys are reserved even when nothing uses them yet):
//   v            the schema version, CHRONICLE_VERSION (see migrateChronicle)
//   night        how many descents have ended (each one is a "night")
//   totals       lifetime counts: runs, kills, deepest, wins, gold, potions, scrolls, turns, ...
//   records      run summaries, newest first (max RECORDS_MAX)
//   line         the Line of the Flame: death records, newest first (max LINE_MAX)
//   gutters      gutterlights: lanterns of the dead still burning below (max GUTTERS_MAX)
//   lore         { loreId: night }       codex    { pageId: night }
//   wardenMemory [callingId, max 8: tier 0 meets the last 3]      hints    { id: true }
//   flags        { ... }                 mods     { modName: anything }
//   legends      { met: { uniqueId: n }, slain: { uniqueId: n }, relics: { relicId: n } }
//                (from v2: before that they lived in the settings, meta.legends)
//   monsters     monster pages (from v4): { kind: { seen, fought, slain, slainBy, how } },
//                descents seen and fought in, kills, deaths to it, and how the last
//                death happened (src/monsterpages.js). `codex` stays for Echoes.
//   ledger       the Wick Ledger's book (from v6): { finished, paid, kinds: { kind: n }, title },
//                contracts finished (paid or not) and paid, by kind, and the highest
//                title told (src/ledger.js, src/data/ledger.js)
//   wardenTier   the Warden's long memory (from v6): { open, best }, the highest tier
//                the character sheet offers and the highest won at (src/tiers.js,
//                src/data/warden-tiers.js)
//   callings     calling mastery (from v6): { callingId: { runs, deepest, wins } }, every
//                descent counted by its calling (a win as depth 15); depth 6 opens the
//                calling's second kit (src/mastery.js, src/data/mastery.js)
//   keptLamps    kept lamps (from v6): { depth: { nights, night, by } }, city lamps the
//                lamplighters keep burning for a night or two after a relight; a descent
//                finds them lit (src/kept.js, src/data/kept.js)
//
// Versions: 1 the first Chronicle (wave 1); 2 adds `legends`, carried over
// from lanternfall.meta.v1 so nobody loses the uniques and relics they found;
// 3 (Magic and the Chapel) adds the totals `votives` (wayside candles lit: the
// Votary's unlock), `spells`, `prayers` and `devotion` (earned), filled from
// summary.tally. None of them gives anything inside a run; 4 adds `monsters`,
// the monster pages, which start empty (nothing earlier counted them); 5 (the
// Keeper ending) adds the totals `keeperWins` (the Archivist's unlock) and
// `dawnWins` (counted since the Dawn Road, but never filled in by a step), both
// 0 when missing. Old records cannot say whether a win was a keeper's, so
// nothing is guessed. `flags.keeperFirst` needs no step (flags is free-form);
// 6 (long game III) adds `ledger`, the Wick Ledger's count of the contracts you
// finished, which starts at zero (no record ever held a contract), and
// `wardenTier`, the Warden's long memory: tier 1 is open to anyone who has
// won (totals.wins), nothing has been won at a tier yet; and `callings`,
// each calling's runs, deepest and wins, rebuilt from the records kept (the
// newest RECORDS_MAX, so older play is not recovered); and `keptLamps`, the
// lamps the lamplighters keep burning, which starts empty (no lamp was kept
// before).

// The storage key keeps its '.v1' for good: the schema version lives inside the
// Chronicle, in `v`, so an upgrade never has to move it to a new key.
import { WALL_MAX, WALL_MILESTONES, CANDLE_TEXT } from './data/candles.js';
import { addPages } from './monsterpages.js';
import { cleanLedger, emptyLedger } from './data/ledger.js';
import { cleanTier } from './data/warden-tiers.js';
import { cleanMastery, masteryFromRecords } from './data/mastery.js';
import { cleanKept } from './data/kept.js';

export const CHRONICLE_KEY = 'lanternfall.chronicle.v1';
// The schema version this game writes. Raise it by one whenever a new Chronicle
// key needs filling in or an old one changes shape, and add the step that gets
// there to CHRONICLE_MIGRATIONS.
export const CHRONICLE_VERSION = 6;
export const RECORDS_MAX = 100;
export const LINE_MAX = 12;
export const GUTTERS_MAX = 6;

export function emptyChronicle() {
  return {
    v: CHRONICLE_VERSION, night: 0,
    totals: { runs: 0, kills: 0, deepest: 0, wins: 0, gold: 0, potions: 0, scrolls: 0, turns: 0, ...FAITH_TOTALS(), ...ENDING_TOTALS() },
    records: [], line: [], gutters: [],
    lore: {}, codex: {}, wardenMemory: [], hints: {}, flags: {}, mods: {},
    legends: emptyLegends(),
    monsters: {},
    ledger: emptyLedger(),
    wardenTier: cleanTier(),
    callings: {},
    keptLamps: {},
  };
}

// Lifetime legends: how many runs met and slew each unique, and found each relic.
export const emptyLegends = () => ({ met: {}, slain: {}, relics: {} });

// Add legend counts `from` into `into` (both { met, slain, relics }); anything
// that is not a finite count is skipped. Returns `into`.
export function addLegends(into, from) {
  for (const k of ['met', 'slain', 'relics']) {
    const src = from && typeof from === 'object' ? from[k] : null;
    if (!src || typeof src !== 'object') continue;
    for (const [id, n] of Object.entries(src)) if (typeof n === 'number' && Number.isFinite(n) && n > 0) into[k][id] = (into[k][id] || 0) + n;
  }
  return into;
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
// A readable one is brought up to date (migrateChronicle, with `ctx`).
// Returns { chron, unreadable, from }: `from` is the version the stored text had
// (null when there was none, or it was unreadable).
export function readChronicleText(text, ctx = {}) {
  // With nothing readable stored, a fresh Chronicle still takes in what older
  // games kept outside it (ctx.legacyMeta), as if it were a bare version 1.
  const fresh = (unreadable) => ({ chron: migrateChronicle({ v: 1 }, ctx).chron, unreadable, from: null });
  if (text == null || text === '') return fresh(false);
  let raw;
  try { raw = JSON.parse(text); } catch { return fresh(true); }
  if (raw === null) return fresh(false);
  if (typeof raw !== 'object' || Array.isArray(raw)) return fresh(true);
  const { chron, from } = migrateChronicle(raw, ctx);
  return { chron, unreadable: false, from };
}

// ---------- versions and migrations ----------
// CHRONICLE_MIGRATIONS[v](c, ctx) turns a version-v Chronicle into a version
// v + 1 one, changing `c` (a private copy) in place. Steps run in order, one
// version at a time, so a Chronicle from any older game walks the whole chain.
// `ctx` carries what lived outside the Chronicle in older games and is moved in
// by a step (ctx.legacyMeta: the old settings object, lanternfall.meta.v1).
// A step must keep the meaning of everything already there: lifetime totals
// (they unlock callings and ancestries), records, lore, the line and so on.
// The lifetime totals Magic and the Chapel counts (version 3).
export const FAITH_TOTAL_KEYS = ['votives', 'spells', 'prayers', 'devotion'];
function FAITH_TOTALS() { return Object.fromEntries(FAITH_TOTAL_KEYS.map((k) => [k, 0])); }
// The lifetime totals the endings count (version 5): dawn wins (the Dawn Road)
// and keeper wins (the Keeper ending, src/keeper.js).
export const ENDING_TOTAL_KEYS = ['dawnWins', 'keeperWins'];
function ENDING_TOTALS() { return Object.fromEntries(ENDING_TOTAL_KEYS.map((k) => [k, 0])); }
// A count kept if it is a finite number 0 or more, else 0.
const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

export const CHRONICLE_MIGRATIONS = {
  // 1 -> 2: legends (uniques met and slain, relics found) move in from the
  // settings, where older games kept them (meta.legends). Counts already under
  // a stray `legends` key are kept and added to.
  1(c, ctx) {
    const had = c.legends && typeof c.legends === 'object' && !Array.isArray(c.legends) ? c.legends : null;
    c.legends = addLegends(addLegends(emptyLegends(), had), ctx?.legacyMeta?.legends);
  },
  // 2 -> 3: Magic and the Chapel's totals (wayside candles lit, spells cast,
  // prayers said, devotion earned) start at 0; a count already there (a mod's,
  // or a hand-edited file's) is kept if it is a finite number.
  2(c) {
    c.totals = c.totals && typeof c.totals === 'object' && !Array.isArray(c.totals) ? c.totals : {};
    for (const k of FAITH_TOTAL_KEYS) { const v = c.totals[k]; c.totals[k] = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0; }
  },
  // 3 -> 4: monster pages start empty. Pages already under a stray `monsters`
  // key (a hand-edited file's) are kept where they are counts.
  3(c) {
    c.monsters = addPages({}, c.monsters);
  },
  // 4 -> 5: the endings' totals. keeperWins starts at 0 (the Keeper ending is
  // new), and dawnWins, counted since the Dawn Road with no step of its own,
  // is filled in too. A finite count already there is kept.
  4(c) {
    c.totals = c.totals && typeof c.totals === 'object' && !Array.isArray(c.totals) ? c.totals : {};
    for (const k of ENDING_TOTAL_KEYS) c.totals[k] = count(c.totals[k]);
  },
  // 5 -> 6 (long game III): the Wick Ledger's book starts at zero, since no
  // record ever held a contract. Finite counts already under a stray `ledger`
  // key (a hand-edited file's) are kept; anything else becomes 0. The Warden's
  // long memory opens tier 1 to anyone who has won; nothing was won at a tier.
  // Calling mastery counts each calling from the records kept (only the newest
  // RECORDS_MAX, so older play is not recovered). Kept lamps start empty: no
  // lamp was kept before (a stray `keptLamps` key's sound entries are kept).
  5(c) {
    c.ledger = cleanLedger(c.ledger);
    const wins = count(c.totals && typeof c.totals === 'object' ? c.totals.wins : 0);
    c.wardenTier = { open: wins >= 1 ? 1 : 0, best: 0 };
    c.callings = masteryFromRecords(c.records);
    c.keptLamps = cleanKept(c.keptLamps);
  },
};

// The schema version a stored Chronicle says it has. Chronicles from before
// versioning, and hand-made ones without `v`, are version 1.
export function chronicleVersion(c) {
  const v = Number(c?.v);
  return Number.isInteger(v) && v >= 1 ? v : 1;
}

// Bring a Chronicle up to CHRONICLE_VERSION. Returns { chron, from } with
// `from` the version it had; chron is a new, normalised object (the input is
// not changed). A Chronicle from a newer game than this one is left at its own
// version (with anything missing filled in, and cleaned to what this game
// knows), so it is never marked as done; the UI never stores such a one back
// (chronNewer in src/ui-chronicle.js), so nothing a newer game wrote is lost.
export function migrateChronicle(c, ctx = {}) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return { chron: emptyChronicle(), from: CHRONICLE_VERSION };
  const from = chronicleVersion(c);
  const out = structuredClone(c);
  for (let v = from; v < CHRONICLE_VERSION; v++) {
    const step = CHRONICLE_MIGRATIONS[v];
    if (typeof step !== 'function') throw new Error(`No Chronicle migration from version ${v}`);
    step(out, ctx);
    out.v = v + 1;
  }
  return { chron: fillChronicle(out), from };
}

// Fill in anything missing (a chronicle from storage, or one a test made by hand),
// upgrading an older one first (see migrateChronicle).
// Returns a new object; the input is not changed.
export function normaliseChronicle(c, ctx = {}) {
  return migrateChronicle(c, ctx).chron;
}

// Normalise an up-to-date (or newer) Chronicle: every reserved key present and of
// the right kind. Its version is kept (never lowered); the clone is changed.
function fillChronicle(c) {
  const e = emptyChronicle();
  const out = { ...e, ...c };
  out.totals = { ...e.totals, ...(out.totals && typeof out.totals === 'object' ? out.totals : {}) };
  for (const k of ['records', 'line', 'gutters', 'wardenMemory']) if (!Array.isArray(out[k])) out[k] = [];
  for (const k of ['lore', 'codex', 'hints', 'flags', 'mods']) if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {};
  // What the lists hold, too: a damaged entry (a hand-mended file's null) is dropped,
  // and Ama's names are a list of names (src/candles.js reads the wall its own careful way).
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  for (const k of ['records', 'line', 'gutters']) out[k] = out[k].filter(obj);
  out.wardenMemory = out.wardenMemory.filter((x) => typeof x === 'string');
  if ('ama' in out.flags) out.flags.ama = Array.isArray(out.flags.ama) ? out.flags.ama.filter((x) => typeof x === 'string') : [];
  const L = out.legends && typeof out.legends === 'object' && !Array.isArray(out.legends) ? out.legends : {};
  out.legends = { ...L };
  for (const k of ['met', 'slain', 'relics']) if (!L[k] || typeof L[k] !== 'object' || Array.isArray(L[k])) out.legends[k] = {};
  out.monsters = addPages({}, out.monsters);
  out.ledger = cleanLedger(out.ledger);
  out.wardenTier = cleanTier(out.wardenTier, out.totals.wins);
  out.callings = cleanMastery(out.callings);
  out.keptLamps = cleanKept(out.keptLamps);
  out.v = Math.max(CHRONICLE_VERSION, chronicleVersion(c));
  out.night = Number(out.night) || 0;
  return out;
}

// First load after wave 1: carry an older player's lifetime totals and run list
// (kept in lanternfall.meta.v1 before the Chronicle existed) into a new chronicle,
// so unlocked callings and ancestries stay unlocked. meta.totals wins; without it
// the totals are added up from meta.runs, as the old ui.totals() did.
export function chronicleFromMeta(meta) {
  // Built as a version 1 Chronicle, then sent up the chain like any other (so
  // meta.legends comes across by the same step).
  const c = { ...emptyChronicle(), v: 1 };
  delete c.legends;
  if (!meta || typeof meta !== 'object') return migrateChronicle(c).chron;
  const runs = Array.isArray(meta.runs) ? meta.runs.filter((r) => r && typeof r === 'object') : [];
  let t = meta.totals && typeof meta.totals === 'object' ? meta.totals : null;
  if (!t) {
    t = { runs: 0, kills: 0, potions: 0, scrolls: 0, deepest: 0, wins: 0, gold: 0 };
    for (const r of runs) { t.runs++; t.kills += r.kills || 0; t.deepest = Math.max(t.deepest, r.deepest || 0); t.wins += r.won ? 1 : 0; t.gold += r.gold || 0; }
  }
  for (const [k, v] of Object.entries(t)) if (typeof v === 'number' && Number.isFinite(v)) c.totals[k] = v;
  c.night = Math.max(c.totals.runs || 0, runs.length);
  c.records = runs.slice(0, RECORDS_MAX).map((r, i) => ({ ...structuredClone(r), night: r.night ?? Math.max(1, c.night - i) }));
  return migrateChronicle(c, { legacyMeta: meta }).chron;
}

// Reducers: fn(chron, event, summary) changes chron (a private copy) for one
// event type, and may return a change line (or a list of them) for the Night card.
const REDUCERS = {};
export function registerChronicleReducer(t, fn) { (REDUCERS[t] ||= []).push(fn); }
export function chronicleReducers() { return REDUCERS; }
// Night's-end hooks: fn(chron, summary) runs once a night, after every event and
// the gutters and the line have been folded (the Long Night, src/longnight.js,
// turns its pages here). It may return a Night card line (or a list) too.
const NIGHT_END = [];
export function registerNightEnd(fn) { NIGHT_END.push(fn); }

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
  // Monster pages (src/monsterpages.js): this run's counts join the lifetime ones,
  // and are not kept in the run's record.
  addPages(c.monsters, summary.monsters);
  const rec = structuredClone({ ...summary, night: c.night });
  delete rec.monsters;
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
  for (const fn of NIGHT_END) say(fn(c, summary));
  return { chron: c, changes };
}

// A gutterlight goes out for good. Sister Ama, at the Chapel of the Last Candle, keeps the names
// (flags.ama: each name once, oldest first, at most WALL_MAX) and lights a candle for every
// lantern on her wall (flags.candles, src/candles.js): one entry for each, even when a name
// comes back (many players keep one name), with what she can tell of them for the epitaphs:
// { name, night, place, depth, by, last }. A Chronicle from before the wall gets its old
// names as the first candles (no words kept) the first time the wall is written; nothing
// else changes shape, so there is no version step (see MODDING, "Versions and migrations").
// When the wall reaches one of WALL_MILESTONES the Night card says so (flags.amaSaid: the
// highest one told). The old names' own milestones are counted as told when they become
// candles, so the first new candle never announces a number the wall has already passed. Returns the Night card line, or a list of lines.
export function burnOut(c, g) {
  const list = (c.flags.ama ||= []);
  const name = g.name ? String(g.name) : '';
  const line = `${name || 'Someone'}'s lantern has burnt down. Sister Ama adds the name to her list.`;
  if (!Array.isArray(c.flags.candles)) {
    c.flags.candles = list.filter((n) => typeof n === 'string' && n).map((n) => ({ name: n })).slice(-WALL_MAX);
    // The old names were already on Ama's list: the milestones they pass are not news.
    const passed = WALL_MILESTONES.filter((m) => c.flags.candles.length >= m);
    if (passed.length) c.flags.amaSaid = Math.max(Number(c.flags.amaSaid) || 0, passed[passed.length - 1]);
  }
  if (name && !list.includes(name)) list.push(name);
  if (list.length > WALL_MAX) list.splice(0, list.length - WALL_MAX);
  if (!name) return line;
  const wall = c.flags.candles;
  const ep = Array.isArray(g.epitaph) ? g.epitaph.filter((l) => typeof l === 'string' && l).slice(-2) : [];
  wall.push({ name, night: g.night ?? null, place: g.place || (g.depth ? `Depth ${g.depth}` : null), depth: g.depth ?? null, by: g.killerName || (typeof g.cause === 'string' ? g.cause : null), last: ep.join(' ') || null });
  if (wall.length > WALL_MAX) wall.splice(0, wall.length - WALL_MAX);
  const said = Number(c.flags.amaSaid) || 0;
  const reached = WALL_MILESTONES.filter((m) => m > said && wall.length >= m);
  if (!reached.length) return line;
  const m = reached[reached.length - 1];
  c.flags.amaSaid = m;
  // The milestone's words name its count: told only when the wall holds exactly that many.
  return CANDLE_TEXT.milestone[m] && wall.length === m ? [line, CANDLE_TEXT.milestone[m]] : line;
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
