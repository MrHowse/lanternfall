// The Warden remembers: each calling that beat it teaches it one thing. When a
// run is won, the winner's calling goes into chron.wardenMemory (three at most,
// the oldest forgotten first). When the Warden wakes in its hall, it applies one
// adaptation for each calling it remembers. The engine side is src/lamps.js.
//
// An adaptation: { line, who, apply(game, warden), deep(game, warden) }
//   line   what it has learnt, shown on entering the hall ('It remembers a lamplighter')
//   who    a short name for the Warden's tooltip ('a lamplighter')
//   apply  runs once when the Warden is placed. It may change m.maxHp/m.hp, or set
//          flags on m.memory that src/lamps.js acts on (see below).
//   deep   optional: runs right after apply at the Warden's tier 2 and above
//          (src/data/warden-tiers.js, "Its lessons run deep"). Its numbers are TIER's.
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
// The deep steps add: m.memory.firstStrikeEvery (it strikes first once in each
// phase), shrugPotion and shrugPrayer as a number a phase (true is one),
// m.memory.noticePlus (tiles more it notices you from), m.memory.fireproofAll and
// m.memory.spellWardAll (in every phase, not only its first).
//
// chron.wardenMemory keeps the last WARDEN_MEMORY_KEEP winners; tier 0 meets the
// last WARDEN_MEMORY_MAX of them (the 'wardenMemoryMax' and 'wardenMemory'
// filters, src/tiers.js wardenMemoryList). The last three of a list that drops
// repeats and keeps the newest last are the same however long it is kept.

import { DAWN, DAWN_MEMORY } from './dawnroad.js';
import { TIER, PATIENCE, TIER_TEXT } from './warden-tiers.js';

export const WARDEN_MEMORY_MAX = 3;
export const WARDEN_MEMORY_KEEP = 8;
export const WANDERER_HP = 15;
export const LAMPLIGHTER_DRAIN = 150;
export const SELLSWORD_ARMOUR = 2;
export const VETERAN_SHADES = 2;
export const DEFAULT_HP_MULT = 0.1;
export const SPELL_WARD = 0.5; // a remembered wickwright: spells deal half in its first phase

const addHp = (m, n) => { n = Math.round(n); m.maxHp += n; m.hp += n; };

const addShare = (m, f) => addHp(m, m.maxHp * f);

export const WARDEN_ADAPT = {
  wanderer: { line: 'It has learnt patience', who: 'a wanderer', apply(g, m) { addHp(m, WANDERER_HP); }, deep(g, m) { addHp(m, TIER.deepHp); } },
  lamplighter: { line: 'It remembers a lamplighter', who: 'a lamplighter', apply(g, m) { m.memory.drainOil = LAMPLIGHTER_DRAIN; }, deep(g, m) { m.memory.drainOil = (m.memory.drainOil || LAMPLIGHTER_DRAIN) * TIER.deepDrain; } },
  sellsword: { line: 'It remembers a sellsword', who: 'a sellsword', apply(g, m) { m.memory.armour = SELLSWORD_ARMOUR; m.memory.firstStrike = true; }, deep(g, m) { m.memory.armour = (m.memory.armour || 0) + TIER.deepArmour; m.memory.firstStrikeEvery = true; } },
  alchemist: { line: 'It remembers an alchemist', who: 'an alchemist', apply(g, m) { m.memory.shrugPotion = true; }, deep(g, m) { m.memory.shrugPotion = TIER.deepShrugs; } },
  shade: { line: 'It has learnt to see without light', who: 'a night walker', apply(g, m) { m.memory.seesDark = true; }, deep(g, m) { m.memory.noticePlus = TIER.deepNotice; } },
  veteran: { line: 'It remembers a veteran', who: 'a veteran', apply(g, m) { m.memory.callShades = VETERAN_SHADES; }, deep(g, m) { m.memory.callShades = (m.memory.callShades || 0) + TIER.deepShades; } },
  sapper: { line: 'It remembers a sapper', who: 'a sapper', apply(g, m) { m.memory.fireproof = true; }, deep(g, m) { m.memory.fireproofAll = true; } },
  wickwright: { line: 'It remembers a wickwright', who: 'a wickwright', apply(g, m) { m.memory.spellWard = SPELL_WARD; }, deep(g, m) { m.memory.spellWardAll = true; } },
  votary: { line: 'It remembers a votary', who: 'a votary', apply(g, m) { m.memory.shrugPrayer = true; }, deep(g, m) { m.memory.shrugPrayer = TIER.deepShrugs; } },
  // The Keeper ending's calling: named, but no stronger than DEFAULT_ADAPT (more health).
  archivist: { line: 'It remembers an archivist, and has read its own history', who: 'an archivist', apply(g, m) { addShare(m, DEFAULT_HP_MULT); }, deep(g, m) { addShare(m, TIER.deepHpMult); } },
  // Not a calling: a dawn win. It holds on harder (DAWN.wardenHp more health).
  [DAWN_MEMORY]: { line: 'It remembers the stone carried home, and holds on harder', who: 'the stone carried home', apply(g, m) { addHp(m, DAWN.wardenHp); }, deep(g, m) { addHp(m, DAWN.wardenHp); } },
  // Not a calling either: a slot nobody filled, at tier 1 and above (src/data/warden-tiers.js).
  [PATIENCE]: { line: TIER_TEXT.patience, who: TIER_TEXT.patienceWho, apply(g, m) { addHp(m, TIER.padHp); }, deep(g, m) { addHp(m, TIER.padDeepHp); } },
};

export const DEFAULT_ADAPT = {
  line: (name) => `It remembers ${name}`,
  who: (name) => name,
  apply(g, m) { addShare(m, DEFAULT_HP_MULT); },
  deep(g, m) { addShare(m, TIER.deepHpMult); },
};

// How the Warden greets you, before the first thing it remembers.
export const HALL_GREETING = 'The Warden turns its empty face towards your lantern.';

// The Chronicle side: what the Night card says when the Warden learns a calling.
export const learnLine = (calling) => `The Warden will remember ${WARDEN_ADAPT[calling]?.who || `the ${calling}`}.`;
