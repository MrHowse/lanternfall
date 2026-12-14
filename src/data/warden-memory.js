// The Warden remembers: each calling that beat it teaches it one thing. When a
// run is won, the winner's calling goes into chron.wardenMemory (three at most,
// the oldest forgotten first). When the Warden wakes in its hall, it applies one
// adaptation for each calling it remembers. The engine side is src/lamps.js.
//
// An adaptation: { line, who, apply(game, warden), deep(game, warden) }
//   line   what it has learnt, shown on entering the hall ('It remembers a lamplighter')
//   who    a short name for the Warden's tooltip ('a lamplighter')
//   apply  runs when the Warden is placed, and on a stand-in { hp, maxHp, memory }
//          whenever the cantor tells its health (src/lamps.js wardenHpTonight), so
//          change only the warden it is given: m.maxHp/m.hp, or flags on m.memory
//          that src/lamps.js acts on (see below).
//   deep   optional: runs right after apply at the Warden's tier 2 and above
//          (src/data/warden-tiers.js, "Its lessons run deep"), on the same warden
//          or stand-in, with the same rule. Its numbers are TIER's.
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
//
// Deeds (long game III, "The Warden remembers more"): long-game feats the
// Warden learns as well as the callings that beat it, so a veteran's hall is
// harder by what the long game gave them. They never push a calling out: they
// come after the callings, up to WARDEN_DEEDS.max of them, each WARDEN_DEEDS.hp
// more health. Derived, not stored: wardenDeeds(chron) reads the Chronicle as it
// stands, so an old Chronicle with every lamp relit meets the deed at once (the
// Night card tells a deed once, in chron.flags.wardenDeeds; src/deeds.js).
// A deed: { line, who, when(chron, game), apply?(game, warden) }
//   line   said in the hall, after the callings ('It remembers the city burning again')
//   who    for the Warden's tooltip and the Night card ('the city burning again')
//   when   does this Chronicle hold the deed? `game` is the descent (absent on the
//          Night card); a deed that needs something switched on can ask it
//   apply  optional; without it the deed adds WARDEN_DEEDS.hp health
// addWardenDeed(id, def) (and api.addWardenDeed in a pack) adds one, in order.

import { DAWN, DAWN_MEMORY } from './dawnroad.js';
import { TIER, PATIENCE, TIER_TEXT } from './warden-tiers.js';
import { LEDGER_TITLES } from './ledger.js';
import { cleanKept } from './kept.js';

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

// ---------- deeds ----------
// hp: health a deed adds (tuned last, by the long-game budget: the smallest hp
// that leaves the veteran at most 1 point over an empty Chronicle; roadmap.md);
// max: how many deeds it applies at most. Mutable: --tune WARDEN_DEEDS.hp=20.
export const WARDEN_DEEDS = { hp: 10, max: 3 };
// The Ledger's top title (Ledger-sworn) is the deed's mark.
export const LEDGER_DEED_AT = LEDGER_TITLES[LEDGER_TITLES.length - 1][0];

const anyKept = (chron) => Object.keys(cleanKept(chron?.keptLamps)).length > 0;

export const WARDEN_DEED_ADAPT = {
  // Every one of the thirteen city lamps relit at least once (the register's
  // flags.lampsAll: also when every district stall is open).
  '@city': { line: 'It remembers the city burning again, and holds the dark closer', who: 'the city burning again', when: (c) => !!c?.flags?.lampsAll },
  // The Wick Ledger's top title.
  '@ledger': { line: 'It knows the name the Ledger gives you', who: 'the name the Ledger gives you', when: (c) => (Number(c?.ledger?.finished) || 0) >= LEDGER_DEED_AT },
  // A kept lamp still burning (src/kept.js), on a descent that has kept lamps.
  '@vigil': { line: 'It remembers the lamps kept burning for you', who: 'the lamps kept burning for you', when: (c, g) => anyKept(c) && (!g || !g.keptOn || g.keptOn()) },
};

// Add (or replace) a deed in `into` (the built-in list unless told otherwise;
// a pack's api.addWardenDeed adds to its registry's list). Returns the deed.
export function addWardenDeed(id, def, into = WARDEN_DEED_ADAPT) {
  if (typeof id !== 'string' || !id || !def || typeof def.when !== 'function') throw new Error('addWardenDeed(id, { line, who, when(chron, game), apply? })');
  into[id] = { line: String(def.line || `It remembers ${def.who || id}`), who: String(def.who || id), when: def.when, ...(typeof def.apply === 'function' ? { apply: def.apply } : {}) };
  return into[id];
}

// The deeds this Chronicle holds, in the order they are listed (all of them:
// the engine applies the first WARDEN_DEEDS.max). Pure; `game` is optional.
export function wardenDeeds(chron, game = null, defs = WARDEN_DEED_ADAPT) {
  const out = [];
  for (const [id, d] of Object.entries(defs || {})) {
    let ok = false;
    try { ok = !!d?.when?.(chron, game); } catch { ok = false; }
    if (ok) out.push(id);
  }
  return out;
}

// What a deed does: its own apply, or WARDEN_DEEDS.hp more health.
export const applyDeed = (g, m, d) => {
  if (d?.apply) d.apply(g, m);
  else addHp(m, WARDEN_DEEDS.hp);
};

// The Night card, once a deed: the night it was first told is kept in chron.flags.wardenDeeds.
export const deedLearnLine = (id, defs = WARDEN_DEED_ADAPT) => `The Warden will remember ${defs[id]?.who || id}.`;

// The Night card: what the Warden learnt tonight (the winner's calling, deeds)
// reads as one line, and that line goes first, so the card's line cap never
// drops it (a deed is told only once). The tier line ('... more of you: tier 2
// ...') is not folded into it, but is told once too, so it comes second.
export function foldWardenLines(lines = []) {
  const one = /^The Warden will remember ([^:]+)\.$/;
  const whos = [], tiers = [], rest = [];
  const tierHead = TIER_TEXT.opens('\0').split('\0')[0];
  for (const l of lines) {
    const m = typeof l === 'string' && l.match(one);
    if (m) whos.push(m[1]);
    else if (typeof l === 'string' && l.startsWith(tierHead)) tiers.push(l);
    else rest.push(l);
  }
  if (!whos.length) return [...tiers, ...rest];
  const list = whos.length < 2 ? whos[0] : `${whos.slice(0, -1).join(', ')} and ${whos[whos.length - 1]}`;
  return [`The Warden will remember ${list}.`, ...tiers, ...rest];
}
