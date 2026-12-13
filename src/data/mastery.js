// Calling mastery (long game III, roadmap group 10): alternate kits. The
// numbers, the words and the pure Chronicle helpers; the engine is
// src/mastery.js, and the kits themselves are each calling's `loadouts` in
// src/data/callings.js.
//
// A calling's alternate kit opens once you have taken that calling to depth
// LOADOUT_DEPTH (a win counts as MASTERY_WIN_DEPTH). It swaps tools, not power:
// the same perks, traits, oil reservoir, bonuses, level and knowledge as the
// standard kit, gear worth within LOADOUT_VALUE_BAND of it, and no more potions
// of healing (tools/test-mastery.mjs holds every kit to that).
//
// Chronicle (from version 6): chron.callings = { [callingId]: { runs, deepest, wins } },
// every descent's calling counted at the night's end (src/mastery.js). The step
// that adds it rebuilds it from chron.records, which keep only the newest
// RECORDS_MAX descents, so older play is not recovered.

export const LOADOUT_DEPTH = 6;
export const MASTERY_WIN_DEPTH = 15; // a win counts as this deep (every win lifts the Dawnstone at depth 15)
// Gear worth: an alternate kit's shop value is within this share of the standard kit's.
export const LOADOUT_VALUE_BAND = 0.25;

const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

// One calling's counts: { runs, deepest, wins }, each a whole number 0 or more.
export function cleanCallingMastery(x) {
  const src = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  return { runs: count(src.runs), deepest: count(src.deepest), wins: count(src.wins) };
}

// A clean chron.callings: an object of callingId -> { runs, deepest, wins }.
// Anything that is not an object is dropped; junk counts become 0.
export function cleanMastery(x) {
  const src = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const out = {};
  for (const [id, v] of Object.entries(src)) if (id && v && typeof v === 'object' && !Array.isArray(v)) out[id] = cleanCallingMastery(v);
  return out;
}

// Fold one descent's summary ({ calling or kit, deepest, won }) into `m`
// (chron.callings, changed in place). Returns the calling id counted.
export function addMastery(m, summary = {}) {
  const id = String(summary.calling || summary.kit || 'wanderer');
  const was = cleanCallingMastery(m[id]);
  const deepest = Math.max(count(Number(summary.deepest)), summary.won ? MASTERY_WIN_DEPTH : 0);
  m[id] = { runs: was.runs + 1, deepest: Math.max(was.deepest, deepest), wins: was.wins + (summary.won ? 1 : 0) };
  return id;
}

// chron.callings rebuilt from run records (the Chronicle's step to version 6).
export function masteryFromRecords(records) {
  const m = {};
  for (const r of Array.isArray(records) ? records : []) if (r && typeof r === 'object') addMastery(m, r);
  return m;
}

export const MASTERY_TEXT = {
  sect: 'Kit',
  standard: 'Standard',
  standardDesc: 'The calling’s own kit, as above.',
  locked: (calling, at) => `Reach depth ${at} as ${/^[aeiou]/i.test(calling) ? 'an' : 'a'} ${calling}`,
  // The Night card, when a kit opens.
  opens: (calling, kit) => `Your ${calling.toLowerCase()} nights have taught you another way to pack: the ${kit} kit is open.`,
  // The calling's tooltip on the character sheet.
  tip: (kit, open, calling, at) => (open ? `Second kit: the ${kit}.` : `Take the ${calling} to depth ${at} to open a second kit, the ${kit}.`),
};
