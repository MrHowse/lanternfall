// Carried lanterns (roadmap group 8): the engine side (mixed into
// Game.prototype; `this` is the game). The numbers and words are in
// src/data/carried.js.
//
// Two things, both built on the lanterns uniques take (src/flame.js: a unique
// that kills you below Emberwell carries your lantern; your next flames
// remember it as 'grudge-unique', and killing it brings the lantern home):
//
//  1. A lifetime tally in the Chronicle, chron.flags.carried:
//       { [monster id]: { name, taken, home, names: [..], first, last } }
//     written by the 'death' reducer below (taken, names, first, last) and the
//     'gutter' reducer (home, when a carried lantern comes home). With enough
//     lanterns taken a unique earns a title (CARRIED_TITLES), told on the Night
//     card and shown in its tooltip (describeMonster, section 'carried') and on
//     the Line of the Flame. No stat changes: the tally is only a record.
//     flags was always free-form, so an old Chronicle simply has no tally yet
//     (no Chronicle version step, as the register and the candle wall).
//
//  2. A standing grudge contract on the Wick Ledger (src/bounties.js): one for
//     each lantern your flame remembers a unique carrying this descent. It is
//     always held (no place taken, nothing to accept); kill the unique while it
//     carries the lantern, then claim it at the board. Done when this descent's
//     Chronicle events hold the lantern coming home ('gutter' 'avenged'), so
//     there is no new run state beyond s.bounty.grudgePaid / grudgeTold /
//     grudgeUntold ({ contract id: true }), which are saved with s.bounty.
import { registerChronicleReducer } from './chronicle.js';
import { CARRIED_TITLES, CARRIED_NAMES, CARRIED_TEXT as T, GRUDGE_GOLD, GRUDGE_GOLD_DEPTH } from './data/carried.js';

const first = (name) => String(name || 'Someone').split(' ')[0];
const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

// The title for n lanterns taken: { at, title } or null.
export function carriedTitle(n) {
  let best = null;
  for (const t of CARRIED_TITLES) if (n >= t.at) best = t;
  return best;
}

// One unique's tally, read safely (hand-edited junk is skipped): or null.
export function carriedEntry(chron, id) {
  const e = chron?.flags?.carried?.[id];
  if (!e || typeof e !== 'object') return null;
  const taken = count(e.taken);
  if (!taken) return null;
  const names = Array.isArray(e.names) ? e.names.filter((n) => typeof n === 'string' && n) : [];
  return { id, name: typeof e.name === 'string' && e.name ? e.name : id, taken, home: Math.min(taken, count(e.home)), names, first: e.first ?? null, last: e.last ?? null, title: carriedTitle(taken)?.title || null };
}

// Every unique that has taken a lantern, most lanterns first.
export function carriedTally(chron) {
  const all = chron?.flags?.carried;
  if (!all || typeof all !== 'object') return [];
  return Object.keys(all).map((id) => carriedEntry(chron, id)).filter(Boolean).sort((a, b) => b.taken - a.taken || a.name.localeCompare(b.name));
}

// Count a lantern taken (from a death record). Returns the Night card line when
// it earns a new title, else null.
export function registerTaken(c, rec, night) {
  if (!rec || !rec.killerUnique || !(rec.depth > 0) || typeof rec.killer !== 'string' || !rec.killer) return null;
  const all = (c.flags.carried && typeof c.flags.carried === 'object' ? c.flags.carried : (c.flags.carried = {}));
  const old = all[rec.killer] && typeof all[rec.killer] === 'object' ? all[rec.killer] : {};
  const before = count(old.taken);
  const e = all[rec.killer] = {
    name: String(rec.killerName || old.name || rec.killer), taken: before + 1, home: count(old.home),
    names: Array.isArray(old.names) ? old.names.filter((n) => typeof n === 'string' && n) : [],
    first: old.first ?? night ?? null, last: night ?? null,
  };
  e.names.push(String(rec.name || 'Someone'));
  if (e.names.length > CARRIED_NAMES) e.names.splice(0, e.names.length - CARRIED_NAMES);
  const was = carriedTitle(before), now = carriedTitle(e.taken);
  return now && now !== was ? T.titled(e.name, now.title, e.taken) : null;
}

// Count a lantern brought home from that unique.
export function registerHome(c, killer) {
  const e = c.flags.carried?.[killer];
  if (!e || typeof e !== 'object') return;
  e.home = Math.min(count(e.taken), count(e.home) + 1);
}

registerChronicleReducer('death', (c, e) => registerTaken(c, e.rec, c.night));
registerChronicleReducer('gutter', (c, e) => { if (e.act === 'avenged' && typeof e.killer === 'string') registerHome(c, e.killer); return null; });

export const carriedMethods = {
  // This unique's tally, as the Chronicle held it when the run began (or null).
  carriedFor(type) { return carriedEntry(this.s?.chron, type); },

  // Add the 'carried' tooltip section for a titled unique (describeMonster).
  carriedSection(m, info, addSection) {
    const d = this.mdef(m);
    if (!d?.unique) return;
    const e = this.carriedFor(m.type);
    if (!e?.title) return;
    const names = e.names.slice(-4).map(first).join(', ');
    addSection(info, { id: 'carried', order: 11, title: T.tipTitle(e.title), text: T.tip(e.taken, names, e.home) });
  },

  // The standing grudge contracts this descent: one for each lantern the flame
  // remembers a unique carrying, not yet paid. [{ id, kind: 'grudge', target,
  // gutter, name, n: 1, gold, standing: true, note }]
  grudgeContracts() {
    const paid = this.s?.bounty?.grudgePaid || {};
    const out = [];
    for (const mem of this.memories?.('grudge-unique') || []) {
      const r = mem.rec || {};
      if (!r.gutter || !r.killer) continue;
      const id = `grudge:${r.gutter}`;
      if (paid[id]) continue;
      out.push({ id, kind: 'grudge', target: r.killer, gutter: r.gutter, name: r.name || 'Someone', killerName: r.killerName || r.killer, n: 1, gold: GRUDGE_GOLD + GRUDGE_GOLD_DEPTH * Math.max(1, r.depth || 1), standing: true, note: T.contractNote });
    }
    return out;
  },

  // Has that carried lantern come home this descent?
  lanternHome(gutter) {
    return (this.s?.chronOut || []).some((e) => e.t === 'gutter' && e.act === 'avenged' && e.id === gutter);
  },
};
