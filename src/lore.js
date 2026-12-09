// The Lore of Ruin: the engine side. Mixed into Game.prototype (bottom of
// game.js); no DOM here. game.discover(id) is how any system says "you have
// just found this out": the first time (ever, across descents), it records a
// { t: 'lore', id, name } event for the Chronicle, pops a callout over you and
// writes a line in the log. The reducer below stores chron.lore[id] = night
// when the run is folded into the Chronicle.
import { registerChronicleReducer } from './chronicle.js';
import { LORE, LORE_TITLE, LORE_TITLE_TEXT, loreLive } from './data/lore.js';

// The 'lore' filter behind api.addLore(entry). An entry with an id already in the
// list replaces it, on top of what was there: so a system that arrives registers
// a "still to come" entry with just api.addLore({ id: 'spill' }) and it goes live
// with its base name, text and hint (a `later` it does not repeat is dropped).
export function addLoreFilter(entry) {
  return (g, list) => {
    const old = list.find((e) => e.id === entry.id);
    const next = old ? { ...old, ...entry, later: entry.later } : entry;
    if (!next.later) delete next.later;
    return [...list.filter((e) => e.id !== entry.id), next];
  };
}

export const loreMethods = {
  // Every entry: the base list plus whatever packs and mods add through the 'lore' filter.
  loreList() {
    if (this._loreList && this._loreReg === this.reg) return this._loreList;
    const list = this.ask('lore', LORE.slice());
    this._loreReg = this.reg;
    this._loreList = Array.isArray(list) ? list.filter((e) => e && e.id && e.name) : LORE.slice();
    return this._loreList;
  },
  loreEntry(id) { return this.loreList().find((e) => e.id === id) || null; },
  // The entries you can find today, and the ones still to come (their systems
  // are not built yet: shown, never counted, never found).
  loreLiveList() { return this.loreList().filter(loreLive); },
  loreLaterList() { return this.loreList().filter((e) => !loreLive(e)); },
  // Has this entry been found, in an earlier descent or this one?
  loreKnown(id) { return this.s?.chron?.lore?.[id] != null || this.s?.loreFound?.[id] != null; },
  // How many entries you know (earlier descents plus this one).
  // Only live entries count: an id the Chronicle kept for an entry that is
  // still to come, or from a mod no longer loaded, is not a find you can show.
  loreCount() {
    const live = new Set(this.loreLiveList().map((e) => e.id));
    const ids = new Set([...Object.keys(this.s?.chron?.lore || {}), ...Object.keys(this.s?.loreFound || {})]);
    let n = 0;
    for (const id of ids) if (live.has(id)) n++;
    return n;
  },
  loreTitle() { return this.loreCount() >= LORE_TITLE ? LORE_TITLE_TEXT : ''; },

  // Returns true the first time an entry is found.
  discover(id) {
    const s = this.s, p = this.player;
    if (!s || !p) return false;
    const e = this.loreEntry(id);
    if (!e || !loreLive(e) || this.loreKnown(id)) return false; // still to come: nothing to find yet
    (s.loreFound ||= {})[id] = s.turn;
    this.chronEvent?.({ t: 'lore', id, name: e.name });
    this.callout?.(p.x, p.y, `NEW: ${e.name}`, '#ffe9a8', 1);
    this.msg(`You have learnt something: ${e.name}.`, 'level');
    this.fx.push({ t: 'lore', id, name: e.name, text: e.text });
    this.emit('discover', id);
    return true;
  },
};

// Fold a find into the Chronicle: chron.lore[id] = the night it was found.
registerChronicleReducer('lore', (c, e) => {
  if (!e.id || c.lore[e.id] != null) return null;
  c.lore[e.id] = c.night;
  const name = e.name || LORE.find((x) => x.id === e.id)?.name || e.id;
  return `${LORE_LINE}${name}.`;
});

// The Night card has room for a few lines only. Lore finds come one line each
// from the reducer above; fold them into one line, put after the rest, so a
// death or a gutterlight line is never pushed off the card by them.
// "Written into the Lore of Ruin: Echoes, Distracted and 3 more."
export const LORE_LINE = 'Written into the Lore of Ruin: ';
export function foldNightLines(lines = []) {
  const names = [], rest = [];
  for (const l of lines) {
    if (typeof l === 'string' && l.startsWith(LORE_LINE)) names.push(l.slice(LORE_LINE.length).replace(/\.$/, ''));
    else rest.push(l);
  }
  if (!names.length) return rest;
  const list = names.length <= 3 ? names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
  return [...rest, `${LORE_LINE}${list}.`];
}

// The live entries a registry offers, without a Game: the base list through the
// registry's 'lore' filters (the filters get no game), as Game.loreLiveList() does.
export function loreLiveIdsFor(reg) {
  let list = LORE.slice();
  for (const fn of reg?.filters?.lore || []) {
    try { list = fn(null, list); } catch (e) { console.error('Filter lore failed:', e); }
  }
  if (!Array.isArray(list)) list = LORE.slice();
  return new Set(list.filter((e) => e && e.id && e.name && loreLive(e)).map((e) => e.id));
}

// Lifetime totals with the lore count added, for unlock checks ({ stat: 'lore', n }).
// Given the registry, only live entries count (see loreCount).
export function withLoreTotal(totals, chron, reg = null) {
  const ids = Object.keys(chron?.lore || {});
  const live = reg ? loreLiveIdsFor(reg) : null;
  return { ...(totals || {}), lore: live ? ids.filter((id) => live.has(id)).length : ids.length };
}
