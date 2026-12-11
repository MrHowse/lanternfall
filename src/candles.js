// Sister Ama's candle wall: the engine side (mixed into Game.prototype; `this`
// is the game). The numbers and words are in src/data/candles.js; the candles
// come from the Chronicle (chron.flags.candles, one for every lantern burnt
// down, written by burnOut in src/chronicle.js; a Chronicle the wall has not
// been written to yet falls back to Ama's old name list, chron.flags.ama); the
// wall itself is drawn by src/ui-candles.js in the Chapel's sheet.
//
// Two services in the Chapel of the Last Candle (src/data/shops.js) open as
// the wall fills (candleRites counts the candles):
//   'epitaph'  (EPITAPH_AT candles) a choice of kind 'epitaph': pick a candle,
//              and Ama tells you about them. Free, no turn, changes nothing.
//   'rite'     (RITE_AT candles) a choice of kind 'rite': pick a death from the
//              Line of the Flame. Its memory is carried first and the rest are
//              filled from the newest deaths as usual (memoriesFor), so the
//              oldest of the three is let go. RITE_COST gold, paid when the
//              service is asked for and given back if you walk away; once a
//              descent (s.flame.rite). Never in a descent without memories
//              (daily, or newRun with memories: false).
//
// Run state: s.flame.rite = { name, night, cost } once the rite is done; the
// memories it gives live in s.memories like any others. Both are in the save
// already (s is saved whole), so there is no new per-level state.
import { memoriesFor, memoryFor, causeName, MEMORIES, MEMORY_COUNT } from './data/memories.js';
import { hashSeed } from './rng.js';
import { WALL_MAX, EPITAPH_AT, RITE_AT, RITE_COST, EPITAPH_CHOICES, CANDLE_TEXT as T, EPITAPHS, AMA_AFTER } from './data/candles.js';

const first = (name) => String(name || 'Someone').split(' ')[0];

export const candleMethods = {
  // The candles on the wall (oldest first), as the Chronicle held them when the
  // run began: [{ name, night, place, depth, by, last }]. A Chronicle the wall has
  // not been written to yet shows Ama's old list of names, with no words kept.
  candleWall() {
    const f = this.s?.chron?.flags || {};
    const src = Array.isArray(f.candles) ? f.candles : Array.isArray(f.ama) ? f.ama.map((name) => ({ name })) : [];
    return src.filter((e) => e && typeof e === 'object' && typeof e.name === 'string' && e.name).slice(-WALL_MAX);
  },
  candleNames() { return this.candleWall().map((e) => e.name); },
  // Which rites the wall has opened: { epitaph, rite } (booleans).
  candleRites() {
    const n = this.candleNames().length;
    return { epitaph: n >= EPITAPH_AT, rite: n >= RITE_AT };
  },
  // The descent has memories at all (not daily, not newRun({ memories: false })).
  memoriesOn() { return !this.s?.daily && !this.s?.flame?.off; },

  // ---------- the epitaph ----------
  // What Ama says about one candle (an entry of candleWall): always the same
  // words for the same name and night.
  epitaphFor(e) {
    if (typeof e === 'string') e = { name: e };
    const name = e.name, h = hashSeed(`ama:${name}:${e.night ?? ''}`) >>> 0;
    const after = AMA_AFTER[h % AMA_AFTER.length];
    if (e.night != null || e.place || e.last) {
      const by = e.by ? causeName(e.by) : null;
      return `${T.epitaphKnown(name, { first: first(name), night: e.night ?? '?', place: e.place || 'the dark', by, last: e.last || '' })} ${after}`;
    }
    return `Ama touches the candle for ${name}. "${EPITAPHS[h % EPITAPHS.length](first(name))}" ${after}`;
  },
  // The service: a choice of the newest EPITAPH_CHOICES candles. Returns true if offered.
  offerEpitaph() {
    if (!this.candleRites().epitaph) return false;
    const wall = this.candleWall(), from = Math.max(0, wall.length - EPITAPH_CHOICES);
    const options = [];
    for (let k = wall.length - 1; k >= from; k--) {
      const e = wall[k];
      options.push({ id: `${k}:${e.name}`, k, name: e.name, desc: e.night != null ? `Night ${e.night}${e.place ? `, ${e.place}` : ''}.` : T.beforeWall });
    }
    this.s.pendingChoice = { kind: 'epitaph', title: T.epitaphTitle, text: T.epitaphText, leave: T.epitaphLeave, options };
    return true;
  },
  chooseEpitaph(i) {
    const c = this.s.pendingChoice, opt = c?.options?.[i];
    if (!opt) return false;
    this.s.pendingChoice = null;
    const e = this.candleWall()[opt.k];
    this.msg(this.epitaphFor(e && e.name === opt.name ? e : { name: opt.name }), 'story');
    this.fx.push({ t: 'epitaph', x: this.player.x, y: this.player.y });
    this.emit('epitaph', opt.name);
    return true;
  },

  // ---------- the rite of the chosen flame ----------
  // The memories a chosen death gives with the newest others (memoriesFor over
  // the line with that record moved to the front).
  riteMemories(i) {
    const line = this.s?.chron?.line || [];
    if (!line[i]) return null;
    return memoriesFor([line[i], ...line.filter((_, k) => k !== i)], MEMORIES, MEMORY_COUNT);
  },
  // The deaths the rite may pick: every death in the line whose choosing would
  // change what the flame carries. [{ i, rec, mems, gain, lose }]
  riteOptions() {
    const line = this.s?.chron?.line || [];
    const now = this.s.memories || [], nowKeys = new Set(now.map((m) => m.key)), out = [];
    for (let i = 0; i < line.length; i++) {
      const rec = line[i];
      if (!rec || typeof rec !== 'object' || !memoryFor(rec)) continue;
      const mems = this.riteMemories(i), keys = new Set(mems.map((m) => m.key));
      // Compared by what is remembered (the memory's key), not by whose it is.
      const gain = mems.filter((m) => !nowKeys.has(m.key)), lose = now.filter((m) => !keys.has(m.key));
      // Two deaths that would leave the flame carrying the same: offer the newer.
      const sig = [...keys].sort().join('|');
      if (!gain.length || out.some((o) => o.sig === sig)) continue;
      out.push({ i, rec, mems, gain, lose, sig });
    }
    return out;
  },
  // The service's price, or null when there is nothing to choose (not open yet,
  // done this descent, no memories in this descent, or no death would change anything).
  riteCost() {
    if (!this.candleRites().rite || !this.memoriesOn() || this.s.flame?.rite || this.s.depth !== 0) return null;
    return this.riteOptions().length ? RITE_COST : null;
  },
  // The service, once paid for (see Game.service): the choice. `paid` is given
  // back if the player walks away.
  offerRite(paid = RITE_COST) {
    const opts = this.riteOptions();
    if (!opts.length) { this.player.gold = (this.player.gold || 0) + paid; return false; }
    const names = (ms) => ms.map((m) => m.name).join('; ');
    this.s.pendingChoice = {
      kind: 'rite', title: T.riteTitle, text: T.riteText, leave: T.riteLeave, paid,
      options: opts.map((o) => ({ id: `${o.rec.night}:${o.rec.name}`, i: o.i, name: T.riteOption(o.rec), desc: `${T.riteWhen(o.rec) ? `${T.riteWhen(o.rec)} ` : ''}${T.riteGain(names(o.gain))}${o.lose.length ? ` ${T.riteLose(names(o.lose))}` : ''}` })),
    };
    return true;
  },
  chooseRite(i) {
    const c = this.s.pendingChoice, opt = c?.options?.[i], line = this.s?.chron?.line || [];
    if (!c || !opt) return false;
    const k = line.findIndex((r) => r && `${r.night}:${r.name}` === opt.id);
    this.s.pendingChoice = null;
    if (k < 0 || this.s.flame?.rite) { this.player.gold = (this.player.gold || 0) + (c.paid || 0); this.msg(T.riteSpent, 'dim'); return false; }
    const mems = this.riteMemories(k), rec = line[k];
    const keys = new Set(mems.map((m) => m.key)), lost = (this.s.memories || []).filter((m) => !keys.has(m.key));
    const had = new Set((this.s.memories || []).map((m) => m.key)), gained = mems.filter((m) => !had.has(m.key));
    this.s.memories = mems;
    this.flameState().rite = { name: rec.name, night: rec.night, cost: c.paid || 0 };
    this.msg(`${T.riteDone(rec.name, gained.map((m) => m.name).join('; ') || 'nothing new')}${lost.length ? ` ${T.letGo(lost.map((m) => m.name).join('; '))}` : ''}`, 'magic');
    this.fx.push({ t: 'rite', x: this.player.x, y: this.player.y });
    this.emit('rite', rec, mems);
    return true;
  },
  // Walking away from the rite gives the gold back.
  declineRite() {
    const c = this.s.pendingChoice;
    if (c?.kind !== 'rite') return false;
    this.player.gold = (this.player.gold || 0) + (c.paid || 0);
    return true;
  },
};
