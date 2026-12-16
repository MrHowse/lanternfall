// Rings and charms with a stranger gift (the variety sweep, item 5). Ten rings
// (kind 'ring': two worn at once) and eight charms (kind 'charm': amulets,
// talismans and tokens, one at a time). Registered by src/packs/charms.js; the
// hooks that make the stranger ones work are in src/charms.js.
//
// Most of them are plain worn fields (see the top of src/data/affixes.js and of
// src/data/arms.js): stats() and the arms engine add them up over what you wear.
// The new worn fields here:
//   crit        added to your chance of a critical hit (double damage)
//   fireTurns   turns longer a monster you set alight burns (any burning it catches)
// And flags a hook reads (src/charms.js), each on one charm:
//   deathWard   the ferryman's token: the first damage of any kind that would kill you leaves
//               you on CHARMS.ferryHeal of your health instead, and it crumbles
//   smokeWard   the soot-cat talisman: a blow that leaves you under CHARMS.sootAt
//               of your health bursts into smoke round you; then CHARMS.sootRest
//               turns before it can again
//   lastLight   the last-light amulet: when your lantern runs dry it pours in
//               CHARMS.lastOil oil; then CHARMS.lastRest turns to fill again
//   lampKeeper  the lamplighter's amulet: every city lamp you light gives
//               CHARMS.lampOil oil, and you heal CHARMS.lampRegen times as fast
//               inside a lit lamp's ring
//   swimmer     the drowned man's amulet: in a canal no oil slips from your pack,
//               and you heal as on land
//   clings      a ring always found cursed (the drowned oath ring): never sold
//
// Every one of them is found below (freq, depth) and, being a ring or a charm,
// comes untried and may be cursed like any jewel (src/curses.js). All but the
// oath ring are also on the Banked Forge's shelves (its `gear` shelf).

export const CHARMS = {
  ferryHeal: 0.34,  // share of your health the ferryman's token leaves you on
  sootAt: 0.34,     // a blow that leaves you under this share of your health...
  sootTurns: 8,     // ... bursts into smoke on the 3 by 3 round you, this long
  sootRest: 150,    // turns before the talisman can do it again
  lastOil: 150,     // oil the last-light amulet pours into a dry lantern
  lastRest: 600,    // turns before it is full again
  lampOil: 80,      // oil the lamplighter's amulet gives for each city lamp you light
  lampRegen: 2,     // healing speed inside a lit lamp's ring while you wear it
};

export const CHARMS_TEXT = {
  ferry: 'The ferryman will not take your fare yet. Cold water closes over you and lets you go; the coin crumbles to rust in your hand.',
  soot: 'Your soot-cat talisman bursts into smoke round you!',
  sootReady: 'Your soot-cat talisman is thick with soot again.',
  relight: 'Your last-light amulet pours itself into the dry lantern. The light comes back.',
  relightShut: 'Your last-light amulet pours itself into the dry lantern. The shutter stays closed until you open it.',
  lastReady: 'The vial on your last-light amulet is full again.',
  lampOil: (n) => `Your lamplighter's amulet warms as the lamp catches: +${n} oil.`,
  scorch: (n) => (n === 1 ? 'The cinder lens scorches it.' : `The cinder lens scorches ${n} of them.`),
  lanceBurn: (n) => (n === 1 ? 'Where the beam touches, it catches fire.' : `Where the beam touches, ${n} things catch fire.`),
};

const RING = { kind: 'ring', glyph: '=', freq: 1 };
const CHARM = { kind: 'charm', glyph: '"', freq: 1 };

export const JEWELS = [
  // ---- rings ----
  { ...RING, id: 'ring_ember', value: 220, name: 'ember ring', colour: '#ff7a4a', resist: { fire: 0.4, burning: 0.4 }, depth: [2, 15],
    desc: 'A band of red copper that stays warm even in the canals. Fire and flames on you hurt 40% less.' },
  { ...RING, id: 'ring_briar', value: 200, name: 'briar ring', colour: '#8a6a4a', thorns: 3, depth: [3, 15],
    desc: 'A ring of twisted thorn-wire, points outward. Whatever hits you hand to hand takes 1-3 back.' },
  { ...RING, id: 'ring_rime', value: 240, name: 'rime ring', colour: '#a8e0ff', chill: 0.15, depth: [4, 15],
    desc: 'A ring of blue glass, cold enough to frost your knuckles. Of your blows that land, 15% bite with frost: 1-3 cold damage, and the foe is slowed for 4 turns (the Hollow Warden only feels the cold).' },
  { ...RING, id: 'ring_glint', value: 220, name: 'glint ring', colour: '#fff4c8', dazzle: 0.12, notice: 1, depth: [3, 15],
    desc: 'A ring set with a chip of cut lampglass. Of your blows that land, 12% flash it in the foe’s eyes: dazzled for 3 turns (a unique or the Warden for 1; the blind and a few others not at all), it hits far less often and cannot shoot. It catches every light: things notice you from 1 tile further while your lantern is lit.' },
  { ...RING, id: 'ring_hunger', value: 260, name: 'ring of the hungry coal', colour: '#ff5a3a', dmgBonus: 3, regen: 0.6, depth: [6, 15],
    desc: 'A live coal set in black iron. It glows when you strike: +3 damage on every blow you land hand to hand. It feeds on you as well: you heal 40% slower.' },
  { ...RING, id: 'ring_felt', value: 180, name: 'felted ring', colour: '#6a6a7a', stealth: 0.6, notice: -1, dmgBonus: -1, depth: [2, 15],
    desc: 'A plain band wrapped in black felt, a burglar’s ring. Sleeping things wake 38% less often, and things notice you from 1 tile nearer while your lantern is lit. It softens your grip as well: -1 damage hand to hand.' },
  { ...RING, id: 'ring_sight', value: 200, name: 'sighting ring', colour: '#d8e8f0', accMod: 12, depth: [2, 15],
    desc: 'A lamplighter’s ring with a bead of clear glass, for sighting a pole up at a wick. +12 accuracy, for blows, throws and shots alike.' },
  { ...RING, id: 'ring_verdigris', value: 240, name: 'verdigris ring', colour: '#5ac8a0', poisonImmune: true, depth: [3, 15],
    desc: 'A copper ring crusted green from years in the sump. Its rot has had its fill of you: poison cannot touch you.' },
  { ...RING, id: 'ring_drinker', value: 220, name: 'wickdrinker’s ring', colour: '#ffc860', oilDrink: 8, depth: [2, 15],
    desc: 'A hollow ring with a wick threaded through it. A killing blow hand to hand runs 8 oil back into your lantern.' },
  { ...RING, id: 'ring_oath', value: 260, name: 'drowned oath ring', colour: '#d8b040', dmgBonus: 2, ac: 2, oilSave: -0.2, clings: true, depth: [5, 15],
    desc: 'A heavy gold band from a drowned magistrate’s hand, still bound by his oath. +2 damage hand to hand and +2 armour, but your lantern burns 20% more oil, and it is always cursed when found: once worn it will not come off until the curse is lifted.' },

  // ---- charms: amulets, talismans and tokens ----
  { ...CHARM, id: 'token_ferry', value: 450, name: 'ferryman’s token', colour: '#9ab0b8', deathWard: true, depth: [6, 15],
    desc: 'A drowned ferryman’s fare, a coin worn thin. The first time anything would kill you while you wear it (a blow, flames, poison, a fall), the ferryman turns you back: you are left with a third of your health, flames and poison washed off, and the coin crumbles to rust.' },
  { ...CHARM, id: 'talisman_soot', value: 230, name: 'soot-cat talisman', colour: '#5a5a5a', smokeWard: true, depth: [2, 15],
    label: (g, it) => ((it.ready || 0) > g.s.turn ? '(sooting)' : ''),
    desc: 'A cat carved from coal. When a blow leaves you under a third of your health, it bursts into thick smoke on the 3 by 3 round you for 8 turns: nothing more than a step away sees into it. Then it needs 150 turns to gather soot again.' },
  { ...CHARM, id: 'amulet_lastlight', value: 300, name: 'last-light amulet', colour: '#ffb347', lastLight: true, depth: [3, 15],
    label: (g, it) => ((it.ready || 0) > g.s.turn ? '(filling)' : ''),
    desc: 'A sealed vial of lamp oil on a chain. When your lantern runs dry it pours itself in: 150 oil, and the light comes back (a shuttered lantern is filled but stays shut). Then it needs 600 turns to fill again.' },
  { ...CHARM, id: 'amulet_lamplit', value: 260, name: 'lamplighter’s amulet', colour: '#ffe08a', lampKeeper: true, depth: [2, 15],
    desc: 'The brass badge of the old Lamplighters’ Guild. Every city lamp you light pours 80 oil back into your lantern, and inside a lit lamp’s ring you heal twice as fast.' },
  { ...CHARM, id: 'token_gloam', value: 200, name: 'gloaming token', colour: '#5a4a7a', light: -2, stealth: 1, notice: -1, ambush: 1, depth: [3, 15],
    desc: 'A disc of black glass that swallows the light. Your lantern shines 2 tiles shorter (1 at Wick), but sleeping things wake half as often, things notice you from 1 tile nearer while your lantern is lit, and a blow struck from the dark deals triple damage, not double.' },
  { ...CHARM, id: 'token_farthing', value: 220, name: 'cutpurse’s farthing', colour: '#d8b070', crit: 0.1, stealth: -0.3, depth: [2, 15],
    desc: 'A lucky coin, drilled and hung on a thong. +10% chance of a critical hit (double damage) on blows and shots, on top of the usual 5%. It jingles, though: sleeping things wake 43% more often.' },
  { ...CHARM, id: 'talisman_tinder', value: 220, name: 'tinderbox talisman', colour: '#e09050', fireTurns: 3, resist: { burning: 0.3 }, depth: [2, 15],
    desc: 'A brass tinderbox worn at the throat, warm to the touch. A monster set alight burns 3 turns longer, and burning hurts you 30% less (not fire spat, breathed or blasted at you).' },
  { ...CHARM, id: 'amulet_drowned', value: 220, name: 'drowned man’s amulet', colour: '#4a8ab0', swimmer: true, depth: [3, 15],
    desc: 'A locket full of canal water that never spills. In the canals no oil slips from your pack, and you heal as you swim as you would on land (you still cannot stop to rest in the water).' },
];

// The flags a hook in src/charms.js acts on (the 'charms' hint looks for them).
export const CHARM_FLAGS = ['deathWard', 'smokeWard', 'lastLight', 'lampKeeper', 'swimmer'];

// The ids, for tests and the bot.
export const NEW_RINGS = JEWELS.filter((d) => d.kind === 'ring').map((d) => d.id);
export const NEW_CHARMS = JEWELS.filter((d) => d.kind === 'charm').map((d) => d.id);
