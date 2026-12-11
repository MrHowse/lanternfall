// Flame memories: what a dead delver's flame passes on to the next one.
// Not stat boosts: warnings and small kindnesses. See MODDING.md, "Flame memories".
//
// At the start of a descent, the three most recent deaths in the Line of the
// Flame each give one memory. For each death record the rules are tried in
// order and the first that matches wins; if that memory is already given by a
// more recent death (two deaths to deep ogres), the next matching rule is used.
// The order differs from the first plan on purpose: 'hush' must come before
// 'dread' (a hushwraith is a monster too), 'fall' looks at a recent fall
// through the floor (traps never kill outright, so the fall itself never does),
// and 'way-down' matches almost any death, so it is the catch-all at the end.
//
// A rule: { id, match(rec) -> bool, name(rec), desc(rec), apply: { ... } }
//   rec is a death record: { name, ancestry, calling, depth, place, killer,
//   killerName, killerUnique, killerSnuffs, cause, fell, turn, gold, oil, heirloom, night }
//   apply holds the rule's numbers; the engine (src/flame.js and
//   src/packs/flame.js) reads them by the rule's id.

export const MEMORY_COUNT = 3; // how many recent deaths give a memory
export const DREAD_RANGE = 10; // tiles; a dreaded monster this close makes the flame shudder
export const DREAD_EVERY = 20; // turns between shudders
export const GRUDGE_LIGHT = 3; // the radius of the stolen lantern a unique carries
export const GRUDGE_HP = 1.25; // and how much tougher it is for it
export const LEAN_TILES = 6; // the ember trail towards the stairs down
export const LEAN_TURNS = 30; // how long it lasts
export const MISER_SELL = 1.1; // sell prices
export const MIRE_RANGE = 8; // bloats and gas vents within this show on the map
export const HUSH_GUARD = 1; // snuffs refused per depth
export const FALL_MULT = 0.5; // fall damage

export const FALL_WINDOW = 40; // turns after a fall through the floor in which a death counts as the fall's

const first = (name) => String(name || 'Someone').split(' ')[0];

// Articles for monster names. Some already carry one ('the Hollow Warden') and
// some are proper names ('Old Tallowmouth'); leave those alone.
//   aName('deep ogre') -> 'a deep ogre';  aName('the Hollow Warden') -> 'the Hollow Warden'
//   theName('deep ogre') -> 'the deep ogre';  theName('the Hollow Warden') -> 'the Hollow Warden'
export function aName(n) {
  n = String(n || 'something');
  if (/^(the|an?) /i.test(n) || /^[A-Z]/.test(n)) return n;
  return (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n;
}
export function theName(n) {
  n = String(n || 'something');
  if (/^the /i.test(n)) return 'the ' + n.slice(4);
  if (/^an? /i.test(n)) n = n.replace(/^an? /i, '');
  return /^[A-Z]/.test(n) ? n : 'the ' + n;
}
// What took a delver, for 'taken by ...' and 'Killed by ...': a monster's name
// gets its article (aName); a death with no monster keeps the damage kind it
// died of (game.die sets deathBy to the kind when the source is yourself or
// nothing), and those read better as words of their own.
//   causeName('deep ogre') -> 'a deep ogre';  causeName('lightning') -> 'lightning'
export const CAUSE_WORDS = {
  poison: 'poison', flames: 'flames', fire: 'flames', burning: 'flames', lightning: 'lightning',
  cold: 'the cold', light: 'light', spores: 'spores', shove: 'a hard fall', reflected: 'a blow turned back',
  siphon: 'the siphon', burst: 'a burst', thrown: 'a thrown thing', melee: 'a blow',
};
export function causeName(by) {
  const n = String(by || 'something');
  return Object.prototype.hasOwnProperty.call(CAUSE_WORDS, n) ? CAUSE_WORDS[n] : aName(n);
}
// The same, with a capital letter, to start a sentence.
export const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

export const MEMORIES = [
  {
    id: 'grudge-unique',
    match: (r) => !!r.killer && !!r.killerUnique && !r.avenged,
    name: (r) => `${r.killerName} has ${first(r.name)}'s lantern`,
    desc: (r) => `${r.killerName} took ${first(r.name)}'s lantern and carries it still. You will see them coming by its light, and they are the tougher for it. Bring the lantern home.`,
    apply: { light: GRUDGE_LIGHT, hp: GRUDGE_HP },
  },
  {
    id: 'hush',
    match: (r) => r.killer === 'hush' || !!r.killerSnuffs,
    name: () => 'Hates the hush',
    desc: () => 'Once on each depth, a cold hand over your lantern fails. Your flame refuses to go out.',
    apply: { guard: HUSH_GUARD },
  },
  {
    id: 'fall',
    match: (r) => !!r.fell || /fall|collapse/i.test(String(r.cause || '')),
    name: () => 'Remembers the fall',
    desc: () => 'Your flame remembers the drop. Falls hurt you half as much.',
    apply: { mult: FALL_MULT },
  },
  {
    id: 'dread',
    match: (r) => !!r.killer && !r.killerUnique,
    name: (r) => `Dread of ${theName(r.killerName)}`,
    desc: () => 'Your flame shudders when one is near, even through stone.',
    apply: { range: DREAD_RANGE, every: DREAD_EVERY },
  },
  {
    id: 'mire',
    match: (r) => r.cause === 'poison',
    name: () => 'Smells the mire',
    desc: () => `Marsh bloats and gas vents within ${MIRE_RANGE} tiles show on your map, seen or not.`,
    apply: { range: MIRE_RANGE },
  },
  {
    id: 'miser',
    match: (r) => (r.gold || 0) >= 300,
    name: () => 'Miser’s glow',
    desc: () => 'Shopkeepers see the old gleam in your lantern and pay a tenth more for what you sell.',
    apply: { sell: MISER_SELL },
  },
  {
    id: 'way-down',
    match: (r) => r.depth >= 3 && r.depth < 15,
    name: (r) => `Knows the way to depth ${r.depth}`,
    desc: (r) => `On the depths above ${r.depth}, the first time you arrive, your flame leans towards the stairs down.`,
    apply: { tiles: LEAN_TILES, turns: LEAN_TURNS },
  },
];

// The memory one death record passes on: { id, name, desc, from, rec } or null.
// `taken` (a Set of memory keys) skips memories already given by a more recent death.
export function memoryFor(rec, rules = MEMORIES, taken = null) {
  if (!rec) return null;
  for (const rule of rules) {
    let ok = false;
    try { ok = !!rule.match(rec); } catch { ok = false; }
    if (!ok) continue;
    const key = memoryKey(rule.id, rec);
    if (taken?.has(key)) continue;
    return { id: rule.id, key, name: rule.name(rec), desc: rule.desc(rec), from: rec.name, night: rec.night, apply: { ...(rule.apply || {}) }, rec: { killer: rec.killer || null, killerName: rec.killerName || null, depth: rec.depth, name: rec.name, heirloom: rec.heirloom || null, gutter: rec.gutter || null } };
  }
  return null;
}

// Two memories are the same if they have the same rule and the same subject.
export function memoryKey(id, rec) {
  if (id === 'dread' || id === 'grudge-unique') return `${id}:${rec.killer}`;
  return id;
}

// The memories a line gives (newest first): one per recent death, no repeats.
export function memoriesFor(line = [], rules = MEMORIES, n = MEMORY_COUNT) {
  const taken = new Set(), out = [];
  for (const rec of line.slice(0, n)) {
    const m = memoryFor(rec, rules, taken);
    if (m) { taken.add(m.key); out.push(m); }
  }
  return out;
}
