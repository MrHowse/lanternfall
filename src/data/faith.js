// Prayers and devotion (Magic and the Chapel, item 2): the numbers and the words.
// The behaviour is in src/faith.js, wired by src/packs/faith.js, which registers
// each prayer below with api.addSpell (MODDING.md, "Spells and prayers").
//
// Devotion is a per-run count (p.devotion, 0 to FAITH.max) that everyone can earn
// by giving light away: lighting a wayside candle, relighting a city lamp,
// tending a fallen delver's lantern (a gutterlight), taking a dawn altar's gift,
// and keeping vigil in Sister Ama's Chapel. Never from killing, never from rest.
// A Votary (a calling with school 'candle', src/data/callings.js) spends it on
// prayers. Prayers need no lantern, and cost FAITH.darkDiscount less (never below
// FAITH.minCost) when your lantern is not lighting you or you stand on holy
// ground: beside a lit wayside candle, on an altar, inside a relit lamp's ring,
// or inside a Hallowed Ring.
//
// Every object here is read each time, so --tune changes them for a sim run
// (node tools/sim.mjs 200 --calling votary --tune PRAYERS.mercy.cost=3).
// They are listed in src/data/tuning.js.
//
// Prayer fields are the spell fields (src/data/magic.js), with school 'candle'
// and pays 'devotion'; cost is in devotion. Each prayer's own numbers are named below.

export const FAITH = {
  max: 20,          // the most devotion you can hold
  minCost: 1,       // no prayer costs less than this
  darkDiscount: 1,  // a prayer costs this much less in the dark or on holy ground (never both)
  noise: 3,         // every prayer is heard this far off
  // Devotion for each source (the Votary's `devout` trait adds 1 to each).
  votive: 2,        // lighting a wayside candle (item 5, tuning: 1 -> 2, the design's figure)
  lamp: 3,          // relighting a city lamp
  gutter: 3,        // tending a fallen delver's lantern
  altar: 2,         // taking a dawn altar's gift
  vigil: 1,         // keeping vigil in the Chapel (free, once a trip home that went deeper than before)
  vigilFloor: 6,    // ...and a Votary who keeps vigil leaves with at least this much
  // (A calling's starting devotion is its own `devotion`, src/data/callings.js: the Votary's 6.)
};

// Wayside candles: wall niches (tiles T.VOTIVE, T.VOTIVE_LIT) on depths 1-14.
export const VOTIVE = {
  depth: [1, 14],
  perLevel: [1, 2],  // how many a level (a die on the candles' own seed stream)
  oil: 5,            // lighting one costs this much lantern oil...
  // ...or one tinderstick, when the lantern is dry, set down or lost.
  fromStairs: 5,     // at least this far (Chebyshev) from both stairs
  fromUmbral: 3,     // and from umbral ground
  apart: 8,          // and from each other
  light: 1,          // a lit candle's light radius
};

export const PRAYERS = {
  // Every thing of the dark you can see within reach, on a clear line, is turned: it stops
  // what it was winding up and is afraid. Uniques only briefly; the great ones are only dazzled.
  turn: { id: 'turn', name: 'Turn the Dark', level: 1, school: 'candle', pays: 'devotion', cost: 2, aim: 'self', colour: '#fff1a8',
    reach: 6, afraid: 8, uniqueAfraid: 2, bossDazzle: 1 },
  // Heal healBase + your level, and draw out poison.
  mercy: { id: 'mercy', name: 'Small Mercy', level: 1, school: 'candle', pays: 'devotion', cost: 2, aim: 'self', colour: '#ffe9c0',
    healBase: 4, perLevel: 0.75 }, // heal healBase + level x perLevel (rounded down); item 5 (tuning): perLevel 0.5 -> 1; review (fresh seeds): 1 -> 0.75
  // Your blows carry light for `turns` turns: +light damage, +dark against a thing of the dark.
  blade: { id: 'blade', name: 'Bless the Blade', level: 2, school: 'candle', pays: 'devotion', cost: 3, aim: 'self', colour: '#ffe08a',
    turns: 25, light: 2, dark: 4 },
  // A word of light at the first thing on a line: dice + your level; double to a thing of the dark, which flees.
  rebuke: { id: 'rebuke', name: 'Rebuke', level: 3, school: 'candle', pays: 'devotion', cost: 3, aim: 'bolt', range: 7, colour: '#fff4c8', glyph: '†',
    dice: '2d6', perLevel: 0.5, afraid: 4 }, // dice + level x perLevel (rounded down)
  // A ring of radius r round where you stand for `turns` turns. Not a light.
  ring: { id: 'ring', name: 'Hallowed Ring', level: 4, school: 'candle', pays: 'devotion', cost: 4, aim: 'self', colour: '#fff1a8',
    r: 3, turns: 40, regen: 2 },
  // For `turns` turns the lantern burns no oil at Wick or Open. Blaze burns as ever.
  still: { id: 'still', name: 'Still Flame', level: 5, school: 'candle', pays: 'devotion', cost: 2, aim: 'self', colour: '#ffd27a',
    turns: 50 },
  // The flame leans `tiles` steps towards the stairs down, and the level's holy places and stairs become known.
  way: { id: 'way', name: 'Candle’s Way', level: 6, school: 'candle', pays: 'devotion', cost: 2, aim: 'self', colour: '#ffb347',
    tiles: 40, turns: 60 },
  // For `turns` turns a blow that would kill you leaves you on `keep` of your health instead, and the vigil ends.
  vigil: { id: 'vigil', name: 'Vigil', level: 8, school: 'candle', pays: 'devotion', cost: 6, aim: 'self', colour: '#fff8e0',
    turns: 80, keep: 0.3 },
  // A dead city lamp beside you catches at once: no oil, no kindling.
  hallow: { id: 'hallow', name: 'Hallow the Lamp', level: 10, school: 'candle', pays: 'devotion', cost: 4, aim: 'self', colour: '#ffd27a' },
};

// What each prayer does, in one short line (the Rites sheet and the help). F is unused: prayers ignore the dial.
export const PRAYER_DESC = {
  turn: (S) => `Every thing of the dark within ${S.reach} that you can see is turned: it drops what it was winding up and flees for ${S.afraid} turns. Uniques flee ${S.uniqueAfraid}; the great ones are only dazzled.`,
  mercy: (S) => `Heal ${S.healBase} + ${S.perLevel === 1 ? 'your level' : S.perLevel === 0.5 ? 'half your level' : S.perLevel === 0.75 ? 'three quarters of your level' : `your level x ${S.perLevel}`}, and draw out poison.`,
  blade: (S) => `For ${S.turns} turns your blows carry light: +${S.light} damage, +${S.dark} to things of the dark.`,
  rebuke: (S) => `A word of light at the first thing in its path (range ${S.range}): ${S.dice} + ${S.perLevel === 1 ? 'your level' : S.perLevel === 0.5 ? 'half your level' : `your level x ${S.perLevel}`}. Things of the dark take double and flee.`,
  ring: (S) => `A hallowed ring (radius ${S.r}) round where you stand, for ${S.turns} turns. Things of the dark cannot step in, ink cannot spread in, nothing new turns up, and you heal twice as fast inside.`,
  still: (S) => `For ${S.turns} turns your lantern burns no oil at Wick or Open.`,
  way: () => 'Your flame leans towards the stairs down, and you know where this level’s stairs, lamp, wayside candles and any reliquary are.',
  vigil: (S) => `For ${S.turns} turns, a blow that would kill you leaves you on ${Math.round(S.keep * 100)}% of your health instead. Once.`,
  hallow: () => 'A dead city lamp beside you catches at once: no oil, no kindling, and its first light still burns. A lamp lit this way gives no devotion back.',
};

export const FAITH_TEXT = {
  notYours: 'Only a votary prays.',
  town: 'The Chapel hears you; keep it for below.',
  short: (n, have) => `That prayer wants ${n} devotion; you have ${have}.`,
  over: 'Nobody is listening now.',
  learn: (name) => `Ama’s book opens at a new prayer: ${name}.`,
  // Why it costs less.
  dark: 'in the dark',
  holy: 'on holy ground',
  // A line for each prayer.
  turn: (n) => (n ? `You speak the old words. ${n === 1 ? 'One thing of the dark turns' : `${n} things of the dark turn`} from you.` : 'You speak the old words. Nothing of the dark is near enough to hear them.'),
  turnGreat: 'Something great only blinks at the words.',
  noDark: 'Nothing of the dark that you can see is near enough to hear the old words.',
  mercy: (n) => `A small mercy: you heal ${n}.`,
  mercyPoison: 'The poison leaves you.',
  notHurt: 'You are not hurt, and nothing ails you.',
  blade: 'Your weapon takes the light of the words.',
  bladeHit: (n) => `Light bites: +${n}.`,
  rebuke: 'You rebuke the dark.',
  rebukeMiss: 'The word spends itself on the stone.',
  ring: 'You kneel and draw a ring round you with the candle’s wax. The dark will not cross it.',
  ringGone: 'The hallowed ring fades.',
  still: 'Your flame stills. It will not drink at Wick or Open for a while.',
  way: 'Your flame leans towards the way down, and the level’s holy places come to mind.',
  vigil: 'You keep vigil. If death comes, it will find you awake.',
  vigilSave: 'Your vigil holds: the killing blow finds you awake, and you stand.',
  hallow: 'You lay your hand on the lamp and pray. It catches.',
  noLamp: 'There is no dead city lamp beside you.',
  // The Warden that remembers a votary (src/data/warden-memory.js).
  shrug: 'The Warden’s silence swallows the prayer whole.',
  // Devotion.
  gain: (n, why, total) => `+${n} devotion: ${why} (${total}).`,
  full: 'Your devotion is full.',
  whyVotive: 'you lit a wayside candle',
  whyLamp: 'you gave the city a lamp back',
  whyGutter: 'you tended a fallen delver’s lantern',
  whyAltar: 'you knelt at a dawn altar',
  whyVigil: 'you kept vigil in the Chapel',
  // Wayside candles.
  votiveLit: 'You light the wayside candle. It burns small and steady in its niche.',
  votiveTinder: 'You strike a tinderstick and light the wayside candle.',
  votiveNoFlame: `You have no flame to light the candle with: a lantern with ${VOTIVE.oil} oil, or a tinderstick.`,
  votiveAgain: 'The wayside candle burns in its niche. Someone has already lit it: you.',
  // The Chapel's free vigil.
  vigilName: 'Keep vigil',
  vigilDesc: 'Kneel a while before the Last Candle. Free, once each time you come home from deeper than you have been before: +1 devotion (a votary leaves with at least 6).',
  vigilDone: 'You kneel before the Last Candle. Sister Ama kneels beside you, and says nothing, which helps.',
  // The status that ends.
  ends: { hallowed: 'The light leaves your blows.', stillflame: 'Your flame drinks again.', vigil: 'Your vigil ends.' },
};

// Sister Ama's blessings (Magic and the Chapel, item 3): bought for gold in the
// Chapel of the Last Candle, one at a time, each lasting until you next stand in
// Emberwell. Registered by src/packs/faith.js with api.addBlessing; the engine is
// in src/faith.js (blessing, offerBlessing, chooseBlessing, blessBonus).
// Fields: id, name, short (the side panel), gold (the price), desc, and any of
// the numbers below, which the engine reads through game.blessBonus(field):
//   oilSave       added to stats().oilSave (the lantern's burn only; spells use Wits alone)
//   regen         added to your regeneration bonus (as a perk's regen: +1 heals 60% faster)
//   stealth       added to stats().stealth
//   trapSense     added to Wits' trap sense (senses traps within 1 + trapSense / 2)
//   darkBlow      a thing of the dark's blows deal this much less (never below 1)
//   lampCatch     the next city lamp you kindle needs no oil and catches at this much heat
//   devotionNow   devotion given at once (not raised by the devout trait or other boons)
//   devotionEach  added to every devotion you earn this descent
// --tune works on these: node tools/sim.mjs 400 --calling all --tune BLESSINGS.dark.gold=80
export const BLESSINGS = {
  steady: { id: 'steady', name: 'Blessing of the Steady Wick', short: 'Steady Wick', gold: 45, oilSave: 0.15,
    desc: 'Your lantern burns 15% less oil (the lantern only: spells still cost what they cost).' },
  warm: { id: 'warm', name: 'Blessing of Warm Hands', short: 'Warm Hands', gold: 40, regen: 1,
    desc: 'You heal faster, as though you had the Second wind perk once more.' },
  hush: { id: 'hush', name: 'Blessing of Quiet Feet', short: 'Quiet Feet', gold: 40, stealth: 0.5,
    desc: 'Sleeping things wake less easily as you pass.' },
  dark: { id: 'dark', name: 'Blessing against the Dark', short: 'against the Dark', gold: 60, darkBlow: 2,
    desc: 'Things of the dark (shades, umbral things, the shy and the light-eaters) deal 2 less with every blow, never less than 1.' },
  sight: { id: 'sight', name: 'Blessing of Clear Sight', short: 'Clear Sight', gold: 30, trapSense: 4,
    desc: 'Your sense for traps sharpens, even in the dark: two tiles further off if you already sense them, and within a tile or more if you did not.' },
  path: { id: 'path', name: 'Blessing of the Lit Path', short: 'the Lit Path', gold: 35, lampCatch: 4,
    desc: 'The next city lamp you kindle takes no oil, and catches sooner (4 heat, not 6). Used up on that lamp.' },
  candle: { id: 'candle', name: 'Candle Blessing', short: 'the Candle', gold: 30, devotionNow: 3, devotionEach: 1,
    desc: '+3 devotion now, and +1 more each time you earn devotion this descent.' },
};

export const BLESS_TEXT = {
  serviceName: 'Ask for a blessing',
  serviceDesc: 'Sister Ama blesses you for the descent ahead: one blessing at a time, lasting until you next come home. Paid when you choose; walking away costs nothing.',
  note: (lo, hi) => `${lo}-${hi} gold`,
  noteHave: (short) => `blessed: ${short}`,
  title: 'Sister Ama’s blessings',
  text: 'Ama sets her candle-end on the rail and waits. "One at a time. They don’t stack, and they don’t last. They will see you down and back, and no further."',
  leave: 'You thank her and keep your gold. "Another time, then."',
  option: (d) => `${d.gold} gold. ${d.desc}`,
  done: (name) => `"Hold still. There. It will last until you come home to me." You carry the ${name} with you.`,
  poor: (n) => `That blessing asks ${n} gold.`,
  already: 'You carry a blessing already. Ama will not lay a second over it.',
  ends: (name) => `Ama’s ${name} settles back into the town.`,
  path: 'The blessing on your path warms the cold wick: no oil, and it will catch sooner.',
  pathOpt: 'Lay Ama’s blessing on it',
  pathDesc: (at, heat) => `The Blessing of the Lit Path: no oil, and it catches at ${at} heat, not ${heat}. Used up once you start.`,
  panel: (short) => `Blessed: ${short} (until home)`,
};

// Holy ground and relics (Magic and the Chapel, item 4).
// Reliquaries: wall niches (tiles T.RELIQUARY, T.RELIQUARY_OPEN) sealed with wax
// and prayer, one on some levels from depth 4 to 14, placed on their own seed
// stream beside the wayside candles (src/faith.js placeVotives). Walk into one
// and pray it open with `cost` devotion: it gives a holy relic not yet made
// this run. With every holy relic made, it holds only dust and gives `dust`
// devotion. The ground before a reliquary, sealed or open, is holy.
export const RELIQUARY = {
  depth: [4, 14],
  chance: 0.15,   // a level's chance of one (a die on the reliquary's own stream)
  cost: 4,        // devotion to pray it open (the Votary's discount does not apply)
  dust: 2,        // devotion from an empty one (every holy relic already made)
};

// The holy relics: one of a kind, found only in reliquaries (vault 0, freq 0).
// New item fields, read by src/faith.js:
//   holy: true                      only a reliquary gives it
//   faith: { cost, votary }         a use costs `cost` devotion (`votary` for a votary)
//   faithAt: { hold, votary }       its gift works only while you hold this much devotion
// and their numbers: censer (reach, dark, afraid, dazzleReach), rosary
// (oilMult: the oil burn multiplier, each: added to every devotion source), finger
// (biteLight: added to a blow on a thing of the dark, ward: taken off its blows).
// Never name one after a worn field (light, burn, ac...): stats() and the arms
// engine sum those over everything worn, warm or cold.
export const FAITH_ITEMS = [
  { id: 'r_censer', kind: 'tool', value: 500, relic: true, holy: true, keep: true, vault: 0, freq: 0, depth: [4, 14],
    name: 'the Censer of Saint Ivo', glyph: '¤', colour: '#fff1a8',
    faith: { cost: 4, votary: 3 }, reach: 4, dark: '2d4', afraid: 6, dazzleReach: 2,
    found: 'Brass gone green, and the smoke still comes, from nothing.',
    desc: 'Swing it (use it) for 4 devotion (a votary 3): every thing of the dark within 4 on a clear line takes 2d4 light and flees for 6 turns; anything else beside you or a step further is dazzled. The great ones are not frightened.' },
  { id: 'r_rosary', kind: 'charm', value: 500, relic: true, holy: true, vault: 0, freq: 0, depth: [4, 14],
    name: 'the Lamplighters’ Rosary', glyph: '=', colour: '#ffe08a',
    faithAt: { hold: 10, votary: 6 }, oilMult: 0.8, each: 1,
    found: 'Beads of old lampglass, one for every lamp of the Line.',
    desc: 'Worn while you hold 10 devotion (a votary 6): your lantern burns 20% less oil, and every devotion you earn is 1 more. It rewards keeping faith, not spending it.' },
  { id: 'r_finger', kind: 'charm', value: 500, relic: true, holy: true, vault: 0, freq: 0, depth: [4, 14],
    name: 'the Finger of the Tallow Saint', glyph: '=', colour: '#fff4c8',
    faithAt: { hold: 6, votary: 4 }, biteLight: 3, ward: 2,
    found: 'A finger of yellow wax, or of something that was once a finger.',
    desc: 'Worn while you hold 6 devotion (a votary 4): your blows on a thing of the dark carry 3 more light, and its blows on you deal 2 less (never less than 1). Below that it is only a candle-end.' },
];

export const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const RELIC_TEXT = {
  sealed: (n, have) => `The reliquary is sealed with wax and prayer. It wants ${n} devotion; you have ${have}.`,
  title: 'A reliquary',
  text: 'A niche sealed with old wax, pressed with the Chapel’s candle-seal. Something inside is waiting for a prayer.',
  open: (n) => `Pray it open (${n} devotion)`,
  openDesc: 'The wax gives way to a prayer, and what the Chapel hid here is yours.',
  leave: 'You leave the seal unbroken.',
  opened: 'You pray, and the wax softens under your hand. The seal opens.',
  dust: 'Only dust, and the shape of a prayer.',
  whyDust: 'you prayed at an empty reliquary',
  empty: 'An open reliquary, empty now. The ground before it is holy.',
  // A held relic's gift waking and going cold as devotion rises and falls.
  wake: (name) => `${cap(name)} warms against you: your faith is enough for it.`,
  cold: (name, n) => `${cap(name)} goes cold. It wants ${n} devotion held.`,
  label: (n) => `(cold: ${n} devotion)`,
  // The censer.
  censerCold: (n, have) => `The censer is cold in your hands. It wants ${n} devotion; you have ${have}.`,
  // n: things of the dark you can see that burn; unseen: those out of your sight (told, never counted).
  censer: (n, unseen = 0) => (n ? `You swing the censer. Holy smoke rolls out, and ${n === 1 ? 'one thing of the dark burns' : `${n} things of the dark burn`} in it.${unseen ? ' Something more, out of your sight, burns too.' : ''}` : unseen ? 'You swing the censer. Holy smoke rolls out, and something out of your sight burns in it.' : 'You swing the censer. Holy smoke rolls out, and nothing of the dark is near enough to feel it.'),
  fingerBite: (n) => `The saint’s finger burns it: +${n}.`,
  town: 'The censer smokes, but there is nothing to turn here. Keep it for below.',
};
