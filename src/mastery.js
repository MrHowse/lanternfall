// Calling mastery (long game III, roadmap group 10): alternate kits. Take a
// calling to depth LOADOUT_DEPTH and its second kit opens on the character
// sheet: the same calling packed another way. Pure helpers for the UI and the
// sim, the night's-end hook that counts each calling, and an engine mixin
// (masteryMethods, mixed into Game.prototype at the bottom of game.js). The
// numbers and words are src/data/mastery.js; the kits are each calling's
// `loadouts` (src/data/callings.js).
//
// Code name `loadouts`: `s.kit` already means the calling's id. Run state:
//   s.loadout  the alternate kit this descent started with (absent with the
//              standard kit, so a standard descent's state is what it always was)
// Identity stays with the calling: the Warden's memory, unlock totals, descent
// rates and records are all keyed to it.
import { registerNightEnd } from './chronicle.js';
import { withLoreTotal } from './lore.js';
import { CALLINGS } from './data/callings.js';
import { LOADOUT_DEPTH, MASTERY_TEXT, addMastery, cleanCallingMastery } from './data/mastery.js';

// The alternate kits a calling definition offers (an array, maybe empty).
export function loadoutsOf(calling) {
  return Array.isArray(calling?.loadouts) ? calling.loadouts.filter((lo) => lo && typeof lo === 'object' && lo.id && typeof lo.setup === 'function') : [];
}

// One of a calling's alternate kits, by id (null when it has none by that id).
export function findLoadout(calling, id) {
  if (id == null || id === '') return null;
  return loadoutsOf(calling).find((lo) => lo.id === id) || null;
}

// What the Chronicle knows of one calling: { runs, deepest, wins }.
export function masteryOf(chron, callingId) {
  const m = chron?.callings && typeof chron.callings === 'object' ? chron.callings[callingId] : null;
  return cleanCallingMastery(m);
}

// The depth a kit asks for (LOADOUT_DEPTH unless it says otherwise; `at: 0`
// opens it from the start, and a missing or empty `at` is LOADOUT_DEPTH).
export const loadoutAt = (lo) => { const a = lo?.at; return a != null && a !== '' && Number.isFinite(Number(a)) && Number(a) >= 0 ? Number(a) : LOADOUT_DEPTH; };

// Is `lo` (one of `calling`'s kits, or its id) open in this Chronicle?
export function loadoutOpen(chron, calling, lo) {
  const def = typeof lo === 'string' ? findLoadout(calling, lo) : lo;
  if (!def || !calling) return false;
  return masteryOf(chron, calling.id).deepest >= loadoutAt(def);
}

// Every open alternate kit in a registry: [{ calling, loadout }].
export function openLoadouts(reg, chron) {
  const out = [];
  for (const c of reg?.callings || []) for (const lo of loadoutsOf(c)) if (loadoutOpen(chron, c, lo)) out.push({ calling: c, loadout: lo });
  return out;
}

// "Sapper (Shover)": a calling's name with its kit, for records.
export function kitLabel(callingName, loadoutName) {
  return loadoutName ? `${callingName} (${loadoutName})` : callingName;
}

// ---------- the Chronicle ----------
// The night's-end hook needs names for its line, but gets no registry: the last
// registry built (buildRegistry calls noteLoadouts) gives them, the base
// callings otherwise, so a mod's kit is named too.
let KNOWN = null;
export function noteLoadouts(reg) {
  KNOWN = {};
  for (const c of reg?.callings || []) KNOWN[c.id] = { name: c.name, loadouts: loadoutsOf(c).map((lo) => ({ id: lo.id, name: lo.name, at: loadoutAt(lo) })) };
}
function known(id) {
  if (KNOWN?.[id]) return KNOWN[id];
  const c = CALLINGS.find((x) => x.id === id);
  return c ? { name: c.name, loadouts: loadoutsOf(c).map((lo) => ({ id: lo.id, name: lo.name, at: loadoutAt(lo) })) } : null;
}

// Count the night's calling (runs, deepest, wins; a win counts as depth 15),
// and say so on the Night card when that opens one of its kits.
export function masteryNightEnd(c, summary = {}) {
  if (!c.callings || typeof c.callings !== 'object' || Array.isArray(c.callings)) c.callings = {};
  const id = String(summary.calling || summary.kit || 'wanderer');
  const before = cleanCallingMastery(c.callings[id]).deepest;
  addMastery(c.callings, summary);
  const after = c.callings[id].deepest;
  const k = known(id);
  if (!k) return null;
  return k.loadouts.filter((lo) => before < lo.at && after >= lo.at).map((lo) => MASTERY_TEXT.opens(k.name, lo.name));
}
registerNightEnd(masteryNightEnd);

// ---------- the engine ----------
export const masteryMethods = {
  // The alternate kit this descent started with (its definition), or null.
  loadoutDef() {
    const s = this.s;
    return s?.loadout ? findLoadout(this.reg.calling?.[s.kit], s.loadout) : null;
  },
  // An open kit (this Chronicle) no record has ever started with, nor this
  // descent, on a calling you can choose (unlocked by the same totals as the
  // creation sheet's): { calling, loadout }, or null. For the 'new-kit' hint.
  unusedOpenKit() {
    const s = this.s, chron = s?.chron;
    if (!chron || typeof chron !== 'object') return null;
    const used = new Set((Array.isArray(chron.records) ? chron.records : []).filter((r) => r?.loadout).map((r) => `${r.calling || r.kit}:${r.loadout}`));
    if (s.loadout) used.add(`${s.kit}:${s.loadout}`);
    const totals = withLoreTotal(chron.totals, chron, this.reg);
    const unlocked = (c) => !c.unlock || (Number(totals[c.unlock.stat]) || 0) >= c.unlock.n;
    const open = openLoadouts(this.reg, chron).find((o) => unlocked(o.calling) && !used.has(`${o.calling.id}:${o.loadout.id}`));
    return open || null;
  },
};
