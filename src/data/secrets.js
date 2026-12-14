// District secrets (Long game II, roadmap group 9, item 3): what you know of the
// city opens its hiding places. Every live Lore of Ruin entry has a home
// district (SECRET_HOMES). Know all but one of a district's entries (in your
// Chronicle, from earlier nights) and, once a descent, a guarded side vault is
// dug into one of that district's depths. The engine is src/secrets.js, the
// pack src/packs/secrets.js, the Lore tab's progress src/ui-lore.js.
//
// The map is frozen data. An id it does not list (an entry still to come, a
// mod's entry) belongs to no district and never counts, so a district you have
// opened never closes again. Ids here must never change once shipped. The
// homes are curated: an entry lives in a district where it can really be
// learnt (tools/test-secrets.mjs checks the depths), and the hard ones (*) are
// spread evenly, two or three to a district.
//   * rare or hard: ambush, magpie-lantern, hooked (a lamphook), slammed (a mace
//     or hammer), barrel (a landmark), bell, conduction, collided, kiln, dropped,
//     relit, first_dawn, chandelier, shadow-stair, regrowth, ferried, lance.
export const SECRET_HOMES = Object.freeze({
  cellarways: Object.freeze(['knock', 'wayside', 'distracted', 'lamp-lit', 'smoke', 'ambush', 'magpie-lantern', 'hooked']),
  chandlers: Object.freeze(['tallow', 'ignition', 'spill', 'first-light', 'fell', 'cursed', 'slammed', 'barrel']),
  bellwater: Object.freeze(['swimming', 'forgot', 'shy-wait', 'unweave', 'swapped', 'bell', 'conduction', 'collided']),
  wickworks: Object.freeze(['kiln', 'dropped', 'at-bay', 'flash', 'ink-burnt', 'sidestep', 'relit', 'grudge']),
  nave: Object.freeze(['first_dawn', 'chandelier', 'reliquaries', 'unbound', 'staggered', 'umbral', 'shadow-stair']),
  rootward: Object.freeze(['root-fire', 'regrowth', 'frozen', 'gloam', 'ferried', 'lance', 'echo']),
});

// Live entries with no home, on purpose: the Warden's Hall and the Dawn Road
// (found only in the Hall or after a win), the two a single calling learns, and
// parley (the Remnants, group 9 item 4) and kept-lamp (long game III, kept
// lamps): live after the map was frozen, so they open no district.
export const SECRET_UNHOMED = Object.freeze(['warden-starved', 'dawn-road', 'refuge', 'wickwrights', 'votaries', 'parley', 'kept-lamp']);

// The numbers.
export const SECRET = {
  missing: 1, // a district opens when you know all of its entries but this many
  size: { w: [5, 7], h: [4, 5] }, // the vault's floor, before falling back to smaller
  fallback: [[5, 4], [4, 4]], // sizes tried when the rolled one finds no rock
  neck: [1, 3], // the passage from the door to the vault
  // Where it goes, in order: dug into rock behind a wall ('dig'); a room of the
  // level with one door and nothing in it ('room'); walls raised on open ground,
  // with open ground all round them ('raise'). Each is tried `attempts` times.
  ways: ['dig', 'room', 'raise'],
  attempts: 3,
  sight: 5, // out of sight of the way in this far (a fixed reach from the start, not the arriving lantern's)
  ground: ['FLOOR', 'RUBBLE', 'QUAY'], // tiles (names in T) a dug vault's door may open onto
  plain: ['FLOOR', 'RUBBLE'], // tiles a vault may take over or be raised on
  asleep: 0.6, // each guard's chance to be asleep (the first always is)
  // The hoard mostly gathers what the level already holds, so a vault puts
  // the level's best finds behind guards rather than adding many more: up to
  // `gather` loose items lying out of sight elsewhere on the level are moved in,
  // then `finds` new ones are rolled `findsDeeper` deeper. Measured against the
  // +2 veteran budget (roadmap.md): the first tuning (2 new finds 3 deeper, 2
  // gold piles, oil 0.5, relic 0.22) added about +5 to +8 points on its own.
  gather: 2,
  finds: 1, // items, rolled this much deeper than the level
  findsDeeper: 2,
  kinds: ['weapon', 'armour', 'ring', 'charm', 'potion', 'scroll'],
  gold: 1, // piles of 20 + depth x 6..12, as the treasure vault
  oil: 0.25,
  relic: 0.1, relicFrom: 6, // a vault relic's chance, from Bellwater down
};

// One vault per district. `guards` come from the district's own monsters (its
// ecology) and [lo, hi] says how many; `theme` dresses the inside with tiles
// the district already has; `found` is said the first time you see it.
export const SECRET_VAULTS = {
  cellarways: {
    name: 'the vintner’s cellar', guards: ['leech', 'rat', 'magpie'], count: [2, 3],
    theme: { water: 0.7, casks: 2 },
    found: 'A bricked-up wine cellar, ankle-deep in water, and somebody’s hoard on the racks. You knew it would be here.',
  },
  chandlers: {
    name: 'the tallow strongroom', guards: ['goblin', 'slinger', 'hexer'], count: [2, 3],
    theme: { grease: 0.55, brazier: 1 },
    found: 'A chandler’s strongroom, its floor slick with old tallow and a brazier still lit. You knew where to look; the goblins only live here.',
  },
  bellwater: {
    name: 'the flooded counting-house', guards: ['shambler', 'crab', 'jelly'], count: [2, 3],
    theme: { water: 0.8, canal: 0.5 },
    found: 'A counting-house the canal got into. The ledgers are pulp. The strongbox is not, and something wet still minds it.',
  },
  wickworks: {
    name: 'the pattern store', guards: ['adder', 'knight', 'wisp'], count: [2, 4],
    theme: { vents: true, rubble: 0.15, kiln: 1 },
    found: 'The foundry’s pattern store, behind a bellows vent of its own. The best moulds were kept here, and so was the pay.',
  },
  nave: {
    name: 'the sealed vestry', guards: ['knight', 'shade', 'veil'], count: [2, 4],
    theme: { glass: true, chandelier: true },
    found: 'A vestry behind coloured glass, a chandelier over the plate chest. The choir left someone to mind it.',
  },
  rootward: {
    name: 'the taproot hoard', guards: ['golem', 'adder', 'drake'], count: [2, 4],
    theme: { rootBed: true, hanging: 0.2, roots: 2 },
    found: 'A hollow the roots have kept for themselves, hung with root curtains and heaped with what they took.',
  },
};

// The words.
export const SECRET_TEXT = {
  found: 'A hidden vault. You knew it would be here.',
  // The Night card, when a night's finds open a district's vault.
  nightOpen: (name) => `You know ${name} well enough now: its vault will be waiting.`,
  // The Lore of Ruin tab.
  heading: 'District secrets',
  intro: 'Know all but one of a district’s entries and, once a descent, a guarded vault waits on one of its depths. Not in today’s descent, a walked road or with memories off.',
  open: 'its vault is open',
  // Open, but this descent has no vaults (today’s descent, a walked road, memories off).
  off: 'open, but no vaults this descent',
  opensNext: 'its vault opens next descent',
  more: (n) => `${n} more to open its vault`,
};
