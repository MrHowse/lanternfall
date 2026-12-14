// The Warden remembers more (long game III, roadmap group 10): deeds. Long-game
// feats (every city lamp relit, the Wick Ledger's top title, a kept lamp still
// burning) teach the Warden too, so what the long game hands a veteran is paid
// back in its hall. The data and words are src/data/warden-memory.js
// (WARDEN_DEED_ADAPT, WARDEN_DEEDS); the hall applies them in wardenWakes
// (src/lamps.js), after the callings it remembers.
//
// Derived, not stored: the deeds are read from the Chronicle as it stands
// (wardenDeeds), so there is no Chronicle version step. The Night card tells
// each deed once, the first night it holds: chron.flags.wardenDeeds = { id: night }
// (flags is free-form, as for the register). The card folds what the Warden
// learnt into one line and puts it first (foldWardenLines; nightCardLines in
// src/ui-chronicle.js), so its line cap never drops a deed told here. Not on a
// walked road (the Warden remembers nobody there) or with game.noDeeds (sim
// --no-deeds). Today's
// descent meets deeds as it meets the callings, except a kept lamp's, since
// today's descent keeps no lamps.
import { registerNightEnd } from './chronicle.js';
import './kept.js'; // its night's-end hook first: a kept lamp that goes out tonight is no deed
import { WARDEN_DEEDS, wardenDeeds, deedLearnLine } from './data/warden-memory.js';

export const deedMethods = {
  // The registry's deeds: the lamps pack adds the built-in ones (api.addWardenDeed).
  wardenDeedDefs() { return this.reg?.wardenDeeds || {}; },
  // The deeds this descent's Warden applies, in order, at most WARDEN_DEEDS.max.
  // The 'wardenDeeds' filter may change the list (mods).
  wardenDeedList() {
    const s = this.s;
    if (!s || s.walk || this.noDeeds) return [];
    const defs = this.wardenDeedDefs();
    const max = Math.max(0, Math.floor(Number(WARDEN_DEEDS.max) || 0));
    const list = wardenDeeds(s.chron, this, defs).slice(0, max);
    const out = this.ask ? this.ask('wardenDeeds', list) : list;
    return Array.isArray(out) ? out.filter((id) => defs[id]) : list;
  },
};

// Night's end: a deed the Chronicle holds for the first time is told once. The
// Night card has no registry, so it tells the built-in deeds (and any added to
// that list with addWardenDeed); a deed only a pack's registry holds is not told.
export function tellDeeds(c) {
  c.flags ||= {};
  const was = c.flags.wardenDeeds;
  const told = was && typeof was === 'object' && !Array.isArray(was) ? was : {};
  const out = [];
  for (const id of wardenDeeds(c)) {
    if (told[id] != null) continue;
    told[id] = c.night;
    out.push(deedLearnLine(id));
  }
  // The key is written only once there is something in it (a Chronicle with no deed stays as it was).
  if (out.length || was !== undefined) c.flags.wardenDeeds = told;
  return out;
}
registerNightEnd(tellDeeds);
