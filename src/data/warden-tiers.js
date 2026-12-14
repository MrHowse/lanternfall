// The Warden's long memory (long game III, roadmap group 10): opt-in tiers
// after a win. The numbers and the words; the engine is src/tiers.js, the
// wiring src/packs/warden-tiers.js, and each adaptation's tier 2 step is its
// `deep` in src/data/warden-memory.js.
//
// Tiers are cumulative: tier k has everything below it.
//   1  It remembers more of you: TIER.extra more adaptations than tier 0 would
//      meet. They come from older winners (chron.wardenMemory keeps
//      WARDEN_MEMORY_KEEP of them); a slot with nobody to fill it is patience
//      ('@patience', TIER.padHp more health).
//   2  Its lessons run deep: every adaptation it applies also takes its `deep` step.
//   3  It remembers the lamps you lit last time: a lamp this descent relights on a
//      depth the register shows relit last night does not thin it (health, the
//      hall's light pools, starving). It still counts for Emberwell's glow and
//      the lamp line, and a new depth counts as ever.
// Any win opens tier 1; a win at tier k opens tier k + 1. Today's descent and a
// walked road are always tier 0. A descent at tier k scores TIER.scoreStep * k more.
//
// Chronicle (from version 6): chron.wardenTier = { open, best }
//   open  the highest tier the character sheet offers (0 until the first win)
//   best  the highest tier won at

export const TIER_MAX = 3;

// All on --tune (TIER.extra=1, TIER.deepShrugs=1 and so on).
export const TIER = {
  extra: 2, // tier 1: adaptations more than tier 0 would meet
  padHp: 15, // health for each slot nobody fills (patience), as WANDERER_HP
  scoreStep: 0.1, // a descent's score: 10% more a tier
  // Tier 2, the deep steps (src/data/warden-memory.js `deep`):
  deepHp: 15, // a wanderer's patience: this much more health
  padDeepHp: 8, // a pad's patience: this much more health (measured: 15 made tier 2 a 3.8 point step)
  deepHpMult: 0.1, // DEFAULT_ADAPT and the archivist: this share of its health more
  deepDrain: 2, // a lamplighter: its moss-drain takes this many times the oil
  deepArmour: 2, // a sellsword: this much more armour (and it strikes first in every phase)
  deepShrugs: 2, // an alchemist: thrown potions shrugged off a phase; a votary: prayers swallowed a phase
  deepNotice: 4, // a night walker: tiles more it notices you from
  deepShades: 2, // a veteran: shades more it calls
};

// The pad: not a calling, a slot nobody filled.
export const PATIENCE = '@patience';

// A tier from anything: a whole number 0..TIER_MAX (anything else is 0).
export function clampTier(t) {
  const n = Number(t);
  return Number.isInteger(n) ? Math.max(0, Math.min(TIER_MAX, n)) : 0;
}

// A clean chron.wardenTier. Any win opens tier 1 whatever the stored value says.
export function cleanTier(x, wins = 0) {
  const src = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const open = Math.max(clampTier(src.open), Number(wins) >= 1 ? 1 : 0);
  return { open, best: Math.min(clampTier(src.best), open) };
}

export const TIER_TEXT = {
  name: ['As it is', 'It remembers more of you', 'Its lessons run deep', 'It remembers the lamps you lit'],
  desc: [
    'The Warden as everyone meets it.',
    'It brings two more of the delvers who beat it to the hall, or patience where it has nobody.',
    'Everything it remembers, it remembers harder.',
    'A lamp you relit last night does not thin it again tonight. Light other lamps.',
  ],
  locked: (k) => `Win at tier ${k - 1} to open this.`,
  sheet: 'The Warden’s memory',
  sheetNote: 'Opt in after a win: each tier is a little harder, and the score is 10% higher a tier. Today’s descent and a walked road are always as it is.',
  hall: [
    '',
    'It remembers more of you than it ever let you see.',
    'It has gone over every lesson, night after night.',
    'It knows the lamps you lit last night, and takes no notice of them.',
  ],
  // thin: the lamps that do thin it, told first ('Somewhere above you, ...'); with none, plain words.
  lamps: (n, thin = 1) => (thin
    ? `${n === 1 ? 'Another lamp burns' : `${n} more lamps burn`} above you, relit last night too. The Warden takes no notice of ${n === 1 ? 'it' : 'them'}.`
    : `${n === 1 ? 'A lamp burns' : `${n} lamps burn`} above you, relit last night. The Warden takes no notice of ${n === 1 ? 'it' : 'them'}.`),
  patience: 'It has had long nights to learn patience',
  patienceWho: 'patience',
  record: (k) => `Tier ${k}`,
  opens: (k) => `The Warden will remember more of you: tier ${k} is open on the character sheet.`,
};
