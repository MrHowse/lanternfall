// The Lore of Ruin: the engine side. Mixed into Game.prototype (bottom of
// game.js); no DOM here. game.discover(id) is how any system says "you have
// just found this out": the first time (ever, across descents), it records a
// { t: 'lore', id, name } event for the Chronicle, pops a callout over you and
// writes a line in the log. The reducer below stores chron.lore[id] = night
// when the run is folded into the Chronicle.
import { registerChronicleReducer } from './chronicle.js';
import { LORE, LORE_TITLE, LORE_TITLE_TEXT } from './data/lore.js';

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
  // Has this entry been found, in an earlier descent or this one?
  loreKnown(id) { return this.s?.chron?.lore?.[id] != null || this.s?.loreFound?.[id] != null; },
  // How many entries you know (earlier descents plus this one).
  loreCount() {
    const ids = new Set([...Object.keys(this.s?.chron?.lore || {}), ...Object.keys(this.s?.loreFound || {})]);
    return ids.size;
  },
  loreTitle() { return this.loreCount() >= LORE_TITLE ? LORE_TITLE_TEXT : ''; },

  // Returns true the first time an entry is found.
  discover(id) {
    const s = this.s, p = this.player;
    if (!s || !p) return false;
    const e = this.loreEntry(id);
    if (!e || this.loreKnown(id)) return false;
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

// Lifetime totals with the lore count added, for unlock checks ({ stat: 'lore', n }).
export function withLoreTotal(totals, chron) {
  return { ...(totals || {}), lore: Object.keys(chron?.lore || {}).length };
}
