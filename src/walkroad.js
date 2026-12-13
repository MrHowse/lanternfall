// Walk their road (roadmap group 8): the engine side, mixed into Game.prototype
// (`this` is the game), plus the Chronicle's reducer. Words and numbers are in
// src/data/walkroad.js; the pages and the map mark in src/ui-chronicle.js.
//
// A death record in the Line of the Flame keeps its descent's seed, the spot
// where the delver fell (x, y) and how its levels were made (`levels`, see
// WALK_LEVELS). game.newRun(rec.seed, build, { walk: rec }) starts a descent on
// that seed (src/flame.js chronStart sets s.walk and turns the memories off).
// Every depth rolls on a stream of its own (game.onLevelStream), so the streets
// come out as they did on that night, whatever is played above them.
//
// Run state (plain JSON, saved with the run; no per-level state):
//   s.walk = { seed, name, night, depth, x, y, place, by, at: {x,y}|null,
//              told, seen, stood, passed (the turn, or null) }
//
// What differs from their night (tools/test-walkroad.mjs checks the rest):
//   - the fallen lanterns (gutterlights) of other nights: none on a road, as on
//     the daily descent; the grudge uniques of the line: none (no memories);
//   - the Warden remembers no calling on a road;
//   - kept lamps (src/kept.js): none on a road, so a lamp the lamplighters kept
//     lit in an ordinary descent is dark there (same place, same streets);
//   - anything the levels' handlers do because of play: a monster or item that
//     fell through from above, a lamp already lit, kept levels you went back to;
//   - mods: a different set of mods (or a different version of the game) makes
//     different streets from the same seed.
import { registerChronicleReducer } from './chronicle.js';
import { idx } from './mapgen.js';
import { WALK_LEVELS, ROADS_MAX, WALK_TEXT } from './data/walkroad.js';

const MAX_DEPTH = 15; // as src/game.js (not imported: game.js imports this file)
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Can this death record be walked? It needs its seed, the spot, a depth below
// Emberwell, and levels made the current way. Daily descents are left out:
// they are the same for everyone already, and the daily is its own thing.
export function walkable(rec) {
  if (!rec || typeof rec !== 'object') return false;
  if (typeof rec.seed !== 'string' || !rec.seed || /^daily-/.test(rec.seed)) return false;
  if (!((num(rec.levels) || 0) >= WALK_LEVELS)) return false;
  const d = num(rec.depth);
  if (d == null || d < 1 || d > MAX_DEPTH) return false;
  return num(rec.x) != null && num(rec.y) != null;
}

// The roads that can be walked now: the Line of the Flame's walkable deaths, newest first.
export function walkableRoads(chron) {
  return (Array.isArray(chron?.line) ? chron.line : []).filter(walkable);
}

// The run state for walking `rec` (or null when it cannot be walked).
export function walkFrom(rec) {
  if (!walkable(rec)) return null;
  return {
    seed: rec.seed, name: typeof rec.name === 'string' && rec.name ? rec.name : 'Someone', night: num(rec.night),
    depth: rec.depth, x: rec.x, y: rec.y, place: typeof rec.place === 'string' ? rec.place : null,
    by: rec.killerName || (typeof rec.deathBy === 'string' ? rec.deathBy : null) || null,
    at: null, told: false, seen: false, stood: false, passed: null,
  };
}

// The roads walked past, lifetime (chron.flags.roads, oldest first): read safely.
export function roadsWalked(chron) {
  const list = chron?.flags?.roads;
  return Array.isArray(list) ? list.filter((r) => r && typeof r === 'object' && typeof r.name === 'string') : [];
}

export const walkMethods = {
  // This descent's road, or null.
  walk() { return this.s?.walk || null; },

  // The mark where they fell, on this depth: { x, y } or null.
  walkMark() {
    const w = this.s?.walk;
    return w && w.at && this.s.depth === w.depth ? w.at : null;
  },

  // As the descent starts (installWalk): say whose road this is.
  walkBegin() {
    const w = this.s?.walk;
    if (!w) return;
    this.msg(WALK_TEXT.start(w), 'story');
  },

  // 'levelStart': on their depth, find the mark (deeper, installWalk passes it).
  walkArrive() {
    const s = this.s, w = s?.walk, lv = this.level;
    if (!w || !lv || s.depth !== w.depth || w.at) return;
    w.at = this.walkSpot(w.x, w.y); // told after the arrival lines (installWalk)
  },

  // The floor at (x, y), or the nearest one to it (the same streets put it on
  // the same floor; this is for a level a mod has changed). No random numbers.
  walkSpot(x, y) {
    const lv = this.level;
    const ok = (a, b) => a >= 0 && b >= 0 && a < lv.w && b < lv.h && this.walkableAt(a, b);
    if (ok(x, y)) return { x, y };
    for (let r = 1; r <= 8; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && ok(x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
    return null;
  },

  // 'turn': the mark seen, and stood on.
  walkTurn() {
    const s = this.s, w = s?.walk, at = this.walkMark(), p = this.player;
    if (!at || s.over) return;
    if (!w.seen && this.vis?.[idx(this.level, at.x, at.y)]) {
      w.seen = true;
      this.msg(WALK_TEXT.seen(w), 'story');
      this.fx.push({ t: 'walkmark', x: at.x, y: at.y });
      this.interrupt = 'walk';
    }
    if (!w.stood && p.x === at.x && p.y === at.y) {
      w.stood = true;
      this.msg(WALK_TEXT.stand(w), 'story');
    }
  },

  // Gone past where they fell (deeper, or the Dawnstone lifted): avenged, once.
  walkPass() {
    const s = this.s, w = s?.walk, p = this.player;
    if (!w || w.passed != null) return false;
    w.passed = s.turn;
    this.msg(WALK_TEXT.passed(w), 'good');
    this.fx.push({ t: 'walkpassed', x: p.x, y: p.y });
    this.chronEvent({ t: 'walk', name: w.name, night: w.night, depth: w.depth, seed: w.seed });
    return true;
  },
};

// The Chronicle's side: the death in the line is marked as avenged by a walked
// road (r.walked = { by, night }; not r.avenged, which says a carried lantern
// came home and changes the flame's memory), and the road joins the lifetime
// list flags.roads ({ name, night, depth, by, on }, at most ROADS_MAX). flags
// is free-form, so an old Chronicle simply has none yet (no version step).
registerChronicleReducer('walk', (c, e, summary) => {
  if (typeof e.name !== 'string' || !e.name) return null;
  const by = (summary && typeof summary.name === 'string' && summary.name) || 'Someone';
  for (const r of c.line) if (r.name === e.name && r.night === e.night && r.seed === e.seed) r.walked = { by, night: c.night };
  const list = Array.isArray(c.flags.roads) ? c.flags.roads : (c.flags.roads = []);
  list.push({ name: e.name, night: num(e.night), depth: num(e.depth), by, on: c.night });
  if (list.length > ROADS_MAX) list.splice(0, list.length - ROADS_MAX);
  return WALK_TEXT.night({ name: e.name, depth: e.depth }, by);
});

// Install: whose road it is, said as the descent starts; and the summary says
// whose road the descent walked, for the records.
export function installWalk(proto) {
  if (proto.walkInstalled) return;
  proto.walkInstalled = true;
  // Said after the waking line, so whose road it is comes last in the log.
  const newRun = proto.newRun;
  proto.newRun = function newRunWalked(...a) {
    const out = newRun.apply(this, a);
    if (!a[2]?.preview) this.walkBegin();
    return out;
  };
  // Their depth reached for the first time, or a depth below it: said after 'You descend to ...'.
  const enterLevel = proto.enterLevel;
  proto.enterLevel = function enterLevelWalked(...a) {
    const out = enterLevel.apply(this, a);
    const w = this.s?.walk;
    if (w && w.at && !w.told && this.s.depth === w.depth) { w.told = true; this.msg(WALK_TEXT.arrive(w), 'story'); }
    if (w && this.s.depth > w.depth) this.walkPass(); // deeper than they got, by stairs, a fall or the line

    return out;
  };
  const summary = proto.summary;
  proto.summary = function summaryWalked() {
    const out = summary.call(this);
    const w = this.s?.walk;
    if (w) out.walk = { name: w.name, night: w.night, depth: w.depth, passed: w.passed != null };
    return out;
  };
}
