// The Warden remembers: each calling that beat it teaches it one thing. When a
// run is won, the winner's calling goes into chron.wardenMemory (three at most,
// the oldest forgotten first). When the Warden wakes in its hall, it applies one
// adaptation for each calling it remembers. The engine side is src/lamps.js.
//
// An adaptation: { line, who, apply(game, warden) }
//   line   what it has learnt, shown on entering the hall ('It remembers a lamplighter')
//   who    a short name for the Warden's tooltip ('a lamplighter')
//   apply  runs when the Warden is placed, and on a stand-in { hp, maxHp, memory }
//          whenever the cantor tells its health (src/lamps.js wardenHpTonight), so
//          change only the warden it is given: m.maxHp/m.hp, or flags on m.memory
//          that src/lamps.js acts on (see below).
// Callings with no entry here (mods' callings, say) get DEFAULT_ADAPT.
// One entry is not a calling: DAWN_MEMORY ('@dawn'), learnt when someone carries
// the Dawnstone all the way home on the Dawn Road (src/dawnroad.js). It takes a
// place in the same list of three, after the winner's calling.
//
// Flags src/lamps.js knows: m.memory.drainOil (oil its moss-drain also takes),
// m.memory.armour (added to its armour), m.memory.firstStrike (it strikes first
// when you step next to it), m.memory.shrugPotion (ignores the first thrown potion
// of each phase), m.memory.seesDark (your shutter does not hide you from it),
// m.memory.callShades (shades it calls, at half health, when its second phase
// begins), m.memory.fireproof (no fire hurts it in its first phase),
// m.memory.spellWard (spells deal it this share of their damage in its first
// phase; src/magic.js spellHurt), m.memory.shrugPrayer (the first prayer said
// in its sight each phase is swallowed: spent, a turn, no effect; src/faith.js).

import { DAWN, DAWN_MEMORY } from './dawnroad.js';
import { SECRET_HOMES } from './secrets.js';
import { CODEX } from './echoes.js';

export const WARDEN_MEMORY_MAX = 3;
export const WANDERER_HP = 15;
export const LAMPLIGHTER_DRAIN = 150;
export const SELLSWORD_ARMOUR = 2;
export const VETERAN_SHADES = 2;
export const DEFAULT_HP_MULT = 0.1;
export const SPELL_WARD = 0.5; // a remembered wickwright: spells deal half in its first phase

const addHp = (m, n) => { n = Math.round(n); m.maxHp += n; m.hp += n; };

export const WARDEN_ADAPT = {
  wanderer: { line: 'It has learnt patience', who: 'a wanderer', apply(g, m) { addHp(m, WANDERER_HP); } },
  lamplighter: { line: 'It remembers a lamplighter', who: 'a lamplighter', apply(g, m) { m.memory.drainOil = LAMPLIGHTER_DRAIN; } },
  sellsword: { line: 'It remembers a sellsword', who: 'a sellsword', apply(g, m) { m.memory.armour = SELLSWORD_ARMOUR; m.memory.firstStrike = true; } },
  alchemist: { line: 'It remembers an alchemist', who: 'an alchemist', apply(g, m) { m.memory.shrugPotion = true; } },
  shade: { line: 'It has learnt to see without light', who: 'a night walker', apply(g, m) { m.memory.seesDark = true; } },
  veteran: { line: 'It remembers a veteran', who: 'a veteran', apply(g, m) { m.memory.callShades = VETERAN_SHADES; } },
  sapper: { line: 'It remembers a sapper', who: 'a sapper', apply(g, m) { m.memory.fireproof = true; } },
  wickwright: { line: 'It remembers a wickwright', who: 'a wickwright', apply(g, m) { m.memory.spellWard = SPELL_WARD; } },
  votary: { line: 'It remembers a votary', who: 'a votary', apply(g, m) { m.memory.shrugPrayer = true; } },
  // The Keeper ending's calling: named, but no stronger than DEFAULT_ADAPT (more health).
  archivist: { line: 'It remembers an archivist, and has read its own history', who: 'an archivist', apply(g, m) { addHp(m, m.maxHp * DEFAULT_HP_MULT); } },
  // Not a calling: a dawn win. It holds on harder (DAWN.wardenHp more health).
  [DAWN_MEMORY]: { line: 'It remembers the stone carried home, and holds on harder', who: 'the stone carried home', apply(g, m) { addHp(m, DAWN.wardenHp); } },
};

export const DEFAULT_ADAPT = {
  line: (name) => `It remembers ${name}`,
  who: (name) => name,
  apply(g, m) { addHp(m, m.maxHp * DEFAULT_HP_MULT); },
};

// How the Warden greets you, before the first thing it remembers.
export const HALL_GREETING = 'The Warden turns its empty face towards your lantern.';

// The Chronicle side: what the Night card says when the Warden learns a calling.
export const learnLine = (calling) => `The Warden will remember ${WARDEN_ADAPT[calling]?.who || `the ${calling}`}.`;

// ---------- the long memory (roadmap group 10, item 1: the counterweight) ----------
// Long-game power teaches the Warden too. Each entry of WARDEN_LONG is something
// a long Chronicle gives you that the Warden has learnt to answer. It applies
// when `when(game)` holds as the Warden wakes (read from game.s.chron, the
// Chronicle as the night began, and from this descent: a power that is off
// tonight, such as memories in a memories-off descent, teaches it nothing).
// These come on top of the callings: they take no place in the list of three
// (WARDEN_MEMORY_MAX), are not stored anywhere (no Chronicle key, nothing to
// migrate: the Warden reads the records you already have), and, like the
// callings, never apply on a walked road or Today's descent.
//
// An entry: { id, line, who, when(game), apply(game, warden) }, the same as an
// adaptation plus `when`. Ids start with '@' so they never meet a calling's.
// apply also runs on the cantor's stand-in (see above), so change only `m`.
// A mod can push its own entry onto WARDEN_LONG (MODDING.md, The Warden remembers).
//
// The numbers are in LONG_MEMORY (on --tune: --tune LONG_MEMORY.codexHp=0, and
// LONG_MEMORY.off=1 switches the whole long memory off for an A/B).
export const LONG_MEMORY = {
  off: 0,
  registerShare: 0.5, // a relit city: lamps burning tonight take only this share of what they would (the rest comes back as health)
  secretsArmour: 1, // the city's secrets opened: this much more armour
  codexHp: 15, // every page of the Codex read: this much more health
  lineAt: 3, // the flame carries at least this many memories tonight...
  lineHp: 8, // ...and this much more health for each one
};

const lampsTaken = (g) => {
  const n = g.lampsLit?.() || 0;
  if (!n || !g.wardenHpFor) return 0;
  // Through the 'wardenHp' filter, as the Warden's own health is (src/lamps.js
  // wardenWakes), so --tune wardenPerLamp and mods' filters are answered in proportion.
  const hp = (k) => Math.round(g.ask ? g.ask('wardenHp', g.wardenHpFor(k), k) : g.wardenHpFor(k));
  return Math.max(0, hp(0) - hp(n));
};

export const WARDEN_LONG = [
  {
    id: '@register',
    line: 'It remembers a city relit, every lamp of it, and has learnt to stand in their light',
    who: 'the relit city',
    // Not with memories off: that descent shutters the relit city's stalls.
    when: (g) => !!g.s?.chron?.flags?.lampsAll && (g.memoriesOn ? g.memoriesOn() : !g.s?.flame?.off),
    apply(g, m) { addHp(m, lampsTaken(g) * (1 - LONG_MEMORY.registerShare)); },
  },
  {
    id: '@secrets',
    line: 'It knows its hidden rooms were opened, and has grown a harder skin',
    who: 'the opened vaults',
    when: (g) => !!g.secretsOn?.() && Object.keys(SECRET_HOMES).every((d) => g.secretOpen(d)),
    apply(g, m) { m.memory.armour = (m.memory.armour || 0) + LONG_MEMORY.secretsArmour; },
  },
  {
    id: '@codex',
    line: 'It has read the Codex over the Archive\'s shoulder, and knows the end of every page',
    who: 'the Codex read',
    when: (g) => CODEX.length > 0 && CODEX.every((p) => g.s?.chron?.codex?.[p.id] != null),
    apply(g, m) { addHp(m, LONG_MEMORY.codexHp); },
  },
  {
    id: '@line',
    line: 'It remembers the lanterns it put out before yours, and feels them in your flame',
    who: 'the lanterns before yours',
    when: (g) => (g.s?.memories?.length || 0) >= LONG_MEMORY.lineAt,
    apply(g, m) { addHp(m, LONG_MEMORY.lineHp * (g.s?.memories?.length || 0)); },
  },
];
