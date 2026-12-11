// Sister Ama's candle wall: the engine side (mixed into Game.prototype; `this`
// is the game). The numbers and words are in src/data/candles.js; the names come
// from the Chronicle (chron.flags.ama, written by burnOut in src/chronicle.js);
// the wall itself is drawn by src/ui-candles.js in the Chapel's sheet.
//
// Two services in the Chapel of the Last Candle (src/data/shops.js) open as
// the wall fills:
//   'epitaph'  (EPITAPH_AT names) a choice of kind 'epitaph': pick a name, and
//              Ama tells you about them. Free, no turn, changes nothing.
//   'rite'     (RITE_AT names) a choice of kind 'rite': pick a death from the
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
import { memoriesFor, memoryFor, aName, MEMORIES, MEMORY_COUNT } from './data/memories.js';
import { hashSeed } from './rng.js';
import { EPITAPH_AT, RITE_AT, RITE_COST, EPITAPH_CHOICES, CANDLE_TEXT as T, EPITAPHS, AMA_AFTER } from './data/candles.js';

const first = (name) => String(name || 'Someone').split(' ')[0];

export const candleMethods = {
  // The names on the wall (oldest first), as the Chronicle held them when the run began.
  candleNames() {
    const list = this.s?.chron?.flags?.ama;
    return Array.isArray(list) ? list.filter((n) => typeof n === 'string' && n) : [];
  },
  // What Ama keeps of one name (or null): { night, place, depth, by, last }.
  candleWords(name) {
    const w = this.s?.chron?.flags?.amaWords;
    const e = w && typeof w === 'object' && !Array.isArray(w) ? w[name] : null;
    return e && typeof e === 'object' ? e : null;
  },
  // Which rites the wall has opened: { epitaph, rite } (booleans).
  candleRites() {
    const n = this.candleNames().length;
    return { epitaph: n >= EPITAPH_AT, rite: n >= RITE_AT };
  },
  // The descent has memories at all (not daily, not newRun({ memories: false })).
  memoriesOn() { return !this.s?.daily && !this.s?.flame?.off; },

  // ---------- the epitaph ----------
  // What Ama says about a name: always the same words for the same name.
  epitaphFor(name) {
    const h = hashSeed(`ama:${name}`) >>> 0, w = this.candleWords(name);
    const after = AMA_AFTER[h % AMA_AFTER.length];
    if (w && (w.night != null || w.place || w.last)) {
      const by = w.by ? (['poison', 'flames'].includes(w.by) ? w.by : aName(w.by)) : null;
      return `${T.epitaphKnown(name, { first: first(name), night: w.night ?? '?', place: w.place || 'the dark', by, last: w.last || '' })} ${after}`;
    }
    return `Ama touches the candle for ${name}. "${EPITAPHS[h % EPITAPHS.length](first(name))}" ${after}`;
  },
  // The service: a choice of the newest EPITAPH_CHOICES names. Returns true if offered.
  offerEpitaph() {
    if (!this.candleRites().epitaph) return false;
    const names = this.candleNames().slice(-EPITAPH_CHOICES).reverse();
    this.s.pendingChoice = {
      kind: 'epitaph', title: T.epitaphTitle, text: T.epitaphText, leave: T.epitaphLeave,
      options: names.map((n) => ({ id: n, name: n, desc: this.candleWords(n)?.night != null ? `Night ${this.candleWords(n).night}${this.candleWords(n).place ? `, ${this.candleWords(n).place}` : ''}.` : 'From before the wall.' })),
    };
    return true;
  },
  chooseEpitaph(i) {
    const c = this.s.pendingChoice, opt = c?.options?.[i];
    if (!opt) return false;
    this.s.pendingChoice = null;
    this.msg(this.epitaphFor(opt.id), 'story');
    this.fx.push({ t: 'epitaph', x: this.player.x, y: this.player.y });
    this.emit('epitaph', opt.id);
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
      options: opts.map((o) => ({ id: `${o.rec.night}:${o.rec.name}`, i: o.i, name: T.riteOption(o.rec), desc: `${T.riteGain(names(o.gain))}${o.lose.length ? ` ${T.riteLose(names(o.lose))}` : ''}` })),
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
