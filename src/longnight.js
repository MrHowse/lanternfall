// The Long Night (roadmap group 8): a slow story on the Night card. Pure and
// Node-safe (no DOM). The chapters and words are in src/data/longnight.js.
//
// What has been told is kept in the Chronicle as
//   chron.flags.longNight = { told: [{ id, night }] }   (oldest first)
// and written by a night's-end hook (registerNightEnd in src/chronicle.js), which
// runs after the whole night has been folded in: if the next untold chapter's
// need is met, it is told tonight. At most LONG_NIGHT_PER_NIGHT a night, so a
// Chronicle from before the Long Night catches up a page a night. `flags` was
// always free-form, so there is no Chronicle version step (MODDING, "Versions
// and migrations"). Nothing here changes a descent.
import { registerNightEnd } from './chronicle.js';
import { lampRegister } from './lamps.js';
import { LONG_NIGHT, LONG_NIGHT_PER_NIGHT, NEED_WORDS, LONG_NIGHT_TEXT as T } from './data/longnight.js';

const count = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const plainObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// The counts the chapters' needs read (see src/data/longnight.js).
export function longNightProgress(chron) {
  const t = plainObj(chron?.totals) ? chron.totals : {};
  const f = plainObj(chron?.flags) ? chron.flags : {};
  const runs = count(t.runs), wins = count(t.wins);
  return {
    nights: count(chron?.night),
    deaths: Math.max(0, runs - wins),
    wins,
    freed: count(f.freedLines),
    lamps: lampRegister(chron || {}).ever,
    landmarks: count(t.landmarks),
    lore: plainObj(chron?.lore) ? Object.keys(chron.lore).length : 0,
    candles: Array.isArray(f.candles) ? f.candles.length : 0,
  };
}

// Is this chapter's need met by these counts? (Any one way, every minimum in it.)
export function chapterMet(ch, prog) {
  const ways = Array.isArray(ch?.need) ? ch.need : [];
  return ways.some((w) => plainObj(w) && Object.entries(w).every(([k, n]) => (prog[k] ?? 0) >= n));
}

// The chapters told so far, in story order: [{ n, id, title, text, night }].
// Junk and ids no chapter has (renamed or from a newer game) are skipped.
export function longNightTold(chron) {
  const told = chron?.flags?.longNight?.told;
  const at = new Map();
  if (Array.isArray(told)) for (const e of told) if (plainObj(e) && typeof e.id === 'string' && !at.has(e.id)) at.set(e.id, count(e.night) || null);
  const out = [];
  LONG_NIGHT.forEach((ch, i) => { if (at.has(ch.id)) out.push({ n: i + 1, id: ch.id, title: ch.title, text: ch.text, night: at.get(ch.id) }); });
  return out;
}

// The next chapter to be told: { n, chapter } or null when the book is done.
export function nextChapter(chron) {
  const told = new Set(longNightTold(chron).map((e) => e.id));
  const i = LONG_NIGHT.findIndex((ch) => !told.has(ch.id));
  return i < 0 ? null : { n: i + 1, chapter: LONG_NIGHT[i] };
}

// The page told on the Chronicle's latest night (for the Night card), or null.
export function longNightPage(chron) {
  const night = count(chron?.night);
  if (!night) return null;
  const told = longNightTold(chron).filter((e) => e.night === night);
  return told.length ? told[told.length - 1] : null;
}

// The next page's need, in words ("the bell has counted 3 nights").
export function needWords(ch) {
  const ways = (Array.isArray(ch?.need) ? ch.need : []).filter(plainObj);
  return ways.map((w) => Object.entries(w).map(([k, n]) => NEED_WORDS[k]?.(n) || `${k} ${n}`).join(' and ')).join(T.nextOr);
}

// Night's end: tell the next chapters whose needs are met, at most
// LONG_NIGHT_PER_NIGHT, in order (c is advanceChronicle's private copy).
// Returns the chapters told tonight ([{ n, id }]); no Night card line: the card
// shows the page itself (longNightPage).
export function turnPages(c) {
  const out = [];
  if (!plainObj(c.flags)) c.flags = {};
  for (let k = 0; k < LONG_NIGHT_PER_NIGHT; k++) {
    const next = nextChapter(c);
    if (!next || !chapterMet(next.chapter, longNightProgress(c))) break;
    const ln = plainObj(c.flags.longNight) ? c.flags.longNight : (c.flags.longNight = {});
    if (!Array.isArray(ln.told)) ln.told = [];
    ln.told.push({ id: next.chapter.id, night: c.night });
    out.push({ n: next.n, id: next.chapter.id });
  }
  return out;
}

registerNightEnd((c) => { turnPages(c); return null; });
