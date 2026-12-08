// Flame memories: what a dead delver's flame passes on to the next one.
// Not stat boosts: warnings and small kindnesses. See MODDING.md, "Flame memories".
//
// At the start of a descent, the three most recent deaths in the Line of the
// Flame each give one memory. For each death record the rules are tried in
// order and the first that matches wins; if that memory is already given by a
// more recent death (two deaths to deep ogres), the next matching rule is used.
//
// A rule: { id, match(rec) -> bool, name(rec), desc(rec), apply: { ... } }
//   rec is a death record: { name, ancestry, calling, depth, place, killer,
//   killerName, killerUnique, killerSnuffs, cause, turn, gold, oil, heirloom, night }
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

const first = (name) => String(name || 'Someone').split(' ')[0];

export const MEMORIES = [
  {
    id: 'grudge-unique',
    match: (r) => !!r.killer && !!r.killerUnique,
    name: (r) => `${r.killerName} has their lantern`,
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
    id: 'dread',
    match: (r) => !!r.killer && !r.killerUnique,
    name: (r) => `Dread of the ${r.killerName}`,
    desc: () => 'Your flame shudders when one is near, even through stone.',
    apply: { range: DREAD_RANGE, every: DREAD_EVERY },
  },
  {
    id: 'way-down',
    match: (r) => r.depth >= 3 && r.depth < 15,
    name: (r) => `Knows the way to depth ${r.depth}`,
    desc: (r) => `On the depths above ${r.depth}, the first time you arrive, your flame leans towards the stairs down.`,
    apply: { tiles: LEAN_TILES, turns: LEAN_TURNS },
  },
  {
    id: 'miser',
    match: (r) => (r.gold || 0) >= 300,
    name: () => 'Miser’s glow',
    desc: () => 'Shopkeepers see the old gleam in your lantern and pay a tenth more for what you sell.',
    apply: { sell: MISER_SELL },
  },
  {
    id: 'mire',
    match: (r) => r.cause === 'poison',
    name: () => 'Smells the mire',
    desc: () => `Marsh bloats and gas vents within ${MIRE_RANGE} tiles show on your map, seen or not.`,
    apply: { range: MIRE_RANGE },
  },
  {
    id: 'fall',
    match: (r) => /fall|collapse/i.test(String(r.cause || '')),
    name: () => 'Remembers the fall',
    desc: () => 'Your flame remembers the drop. Falls hurt you half as much.',
    apply: { mult: FALL_MULT },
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
  if (id === 'way-down') return id; // the deepest wins: see memoriesFor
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
