// Affixes, trade-offs and light curses (the variety sweep, item 2).
//
// AFFIXES: a word a single weapon, armour, ring or charm may carry in front of
// its name ("a keen short sword", "sooty chain mail"). The item keeps it in
// `it.affix` (an id here). Its fields add to what you wear, exactly like the
// fields on an item definition (stats() in src/game.js sums both: see
// wornMods() in src/curses.js). Unlike a second ring of a kind, affixes on two
// different worn items both count.
//   id, name    the id kept on the item and the word shown before its name
//   kinds       which item kinds it may roll on
//   tone        'good' (only upsides), 'trade' (an upside and a downside) or
//               'bad' (only downsides). Shops only shelve good and trade.
//   freq        how often it is picked among those of its tone
//   value       multiplies the item's worth in gold (src/town.js itemValue)
//   + any worn field below
// A mod adds one with api.addAffix(def) (see MODDING.md, "Trade-offs and curses").
//
// Worn fields an item definition or an affix may carry, with the words the
// pack, the shop and the floor tooltip use (gearEffects()). Each is good one
// way and bad the other; `notice` and `bad` read backwards (more is worse).
//   dmgBonus  damage on every blow          accMod   accuracy (on any worn item)
//   ac        armour                        dodge    dodge
//   light     lantern radius (tiles)        stealth  sleeping things wake less (more if below 0)
//   oilSave   share of oil the lantern saves (below 0: it burns more)
//   regen     healing speed, a multiplier (below 1: slower)
//   notice    tiles further off things notice you while your own lantern lights you
// The arms fields (the variety sweep, item 4; engine src/arms.js, numbers src/data/arms.js):
//   burn      chance a blow that lands sets the foe alight
//   chill     chance a blow that lands bites with cold (a little damage, slowed)
//   dazzle    chance a blow that lands dazzles the foe (the Flash's rules)
//   dawnBane  dice of extra light damage a blow deals to shy and shadow things
//   oilDrink  oil back into your lantern when a blow kills
//   ambush    added to the from-the-dark multiplier (AMBUSH_MULT, 2)
//   thorns    what hits you hand to hand takes 1 to this much back
//   resist    { damage kind: share }: that much less damage of that kind
//             ('fire' and 'burning' are the two halves of fire)
// The charms fields (the variety sweep, item 5: src/data/charms.js, src/charms.js):
//   crit      added to the chance a blow is a critical hit (double damage)
//   fireTurns turns longer a monster set alight burns
//   drawback  free words for a downside a hook or relic does itself (shown as written)

export const AFFIXES = [
  // ---- good ----
  { id: 'keen', name: 'keen', kinds: ['weapon'], tone: 'good', freq: 3, value: 1.3, accMod: 10 },
  { id: 'biting', name: 'biting', kinds: ['weapon'], tone: 'good', freq: 2, value: 1.4, dmgBonus: 1 },
  { id: 'quilted', name: 'quilted', kinds: ['armour'], tone: 'good', freq: 3, value: 1.3, dodge: 5 },
  { id: 'hushed', name: 'hushed', kinds: ['armour', 'charm'], tone: 'good', freq: 2, value: 1.3, stealth: 0.5 },
  { id: 'wickbright', name: 'wick-bright', kinds: ['weapon', 'armour', 'ring', 'charm'], tone: 'good', freq: 1, value: 1.4, light: 1 },
  // the variety sweep, item 4 (src/arms.js)
  { id: 'searing', name: 'searing', kinds: ['weapon'], tone: 'good', freq: 2, value: 1.3, burn: 0.15 },
  { id: 'rimed', name: 'rimed', kinds: ['weapon'], tone: 'good', freq: 2, value: 1.3, chill: 0.15 },
  { id: 'dawnforged', name: 'dawn-forged', kinds: ['weapon'], tone: 'good', freq: 1, value: 1.4, dawnBane: '1d6' },
  { id: 'thorned', name: 'thorned', kinds: ['armour'], tone: 'good', freq: 2, value: 1.3, thorns: 2 },
  { id: 'kilnfired', name: 'kiln-fired', kinds: ['armour'], tone: 'good', freq: 2, value: 1.3, resist: { fire: 0.3, burning: 0.3 } },
  // ---- trade-offs: an upside paid for with a downside ----
  { id: 'gloaming', name: 'gloaming', kinds: ['weapon'], tone: 'trade', freq: 2, value: 1.1, dmgBonus: 2, light: -1 },
  { id: 'gilded', name: 'gilded', kinds: ['armour'], tone: 'trade', freq: 2, value: 1.2, ac: 2, notice: 2 },
  { id: 'tallowed', name: 'tallowed', kinds: ['weapon', 'armour'], tone: 'trade', freq: 2, value: 1.1, accMod: 8, oilSave: -0.15 },
  { id: 'feverish', name: 'feverish', kinds: ['ring', 'charm'], tone: 'trade', freq: 1, value: 1.0, dmgBonus: 2, regen: 0.75 },
  { id: 'wild', name: 'wild', kinds: ['weapon'], tone: 'trade', freq: 2, value: 1.1, dmgBonus: 3, accMod: -12 },
  { id: 'smouldering', name: 'smouldering', kinds: ['weapon'], tone: 'trade', freq: 2, value: 1.1, burn: 0.25, oilSave: -0.15 },
  { id: 'heavy', name: 'heavy', kinds: ['armour'], tone: 'trade', freq: 2, value: 1.1, ac: 2, dodge: -6 },
  // ---- bad: only downsides (a cursed piece usually carries one) ----
  { id: 'sooty', name: 'sooty', kinds: ['weapon', 'armour', 'ring', 'charm'], tone: 'bad', freq: 3, value: 0.6, light: -1 },
  { id: 'guttering', name: 'guttering', kinds: ['weapon', 'armour', 'ring', 'charm'], tone: 'bad', freq: 3, value: 0.6, oilSave: -0.2 },
  { id: 'clattering', name: 'clattering', kinds: ['armour', 'weapon'], tone: 'bad', freq: 2, value: 0.6, notice: 2, stealth: -0.3 },
  { id: 'leaden', name: 'leaden', kinds: ['armour', 'weapon'], tone: 'bad', freq: 2, value: 0.6, dodge: -6 },
  { id: 'pitted', name: 'pitted', kinds: ['weapon'], tone: 'bad', freq: 2, value: 0.6, accMod: -10 },
  { id: 'brittle', name: 'brittle', kinds: ['armour'], tone: 'bad', freq: 2, value: 0.6, ac: -1 },
  { id: 'rusted', name: 'rusted', kinds: ['weapon'], tone: 'bad', freq: 2, value: 0.6, dmgBonus: -1 },
  { id: 'snagging', name: 'snagging', kinds: ['armour'], tone: 'bad', freq: 2, value: 0.6, dodge: -3, accMod: -6 },
  { id: 'sallow', name: 'sallow', kinds: ['weapon', 'armour', 'ring', 'charm'], tone: 'bad', freq: 2, value: 0.6, regen: 0.7 },
];

// How found gear is rolled (rollItemExtras in src/game.js, via rollGear in src/curses.js).
// Weapons, armour, rings and charms found below (not bought, not a relic) come
// UNTRIED: their plus, affix and curse are hidden until worn or named.
//   cursed     chance a found piece is cursed. A cursed weapon or armour also
//              gets a minus (curseEnch) and, with chance curseAffix, a bad affix;
//              a cursed ring or charm always gets a bad affix.
//   affix      chance an uncursed weapon or armour rolls an affix; affixJewel for
//              a ring or charm. Then tones by weight: good, trade, bad.
export const CURSE = {
  cursed: 0.05, // 0.08 until the tidy after the variety sweep (roadmap.md, After the sweep)
  curseEnch: [1, 2],
  curseAffix: 0.5,
  affix: 0.22,
  affixJewel: 0.12,
  tones: { good: 5, trade: 3, bad: 2 },
  // Sister Ama lifts a curse in the Chapel for this, per cursed piece worn or carried.
  serviceCost: 90,
  // Pellam names an untried piece of gear for this.
  nameCost: 25,
};

// The kinds that come untried and may be cursed.
export const VEIL_KINDS = ['weapon', 'armour', 'ring', 'charm'];

// The words the game says. Kept here so tools/test-curses.mjs can check them.
export const CURSE_TEXT = {
  veiled: 'Untried: its plus, any affix and any curse show only once you wear it, or have it named (a scroll of naming, or Pellam at the Apothecary).',
  cursed: 'Cursed: once worn it will not come off until the curse is lifted, by a scroll of absolution or by Sister Ama in the Chapel.',
  clamps: (name) => `The ${name} tightens on you. It is cursed, and it will not come off!`,
  stuck: (name) => `Your ${name} is cursed. It will not come off until the curse is lifted.`,
  unveiled: (a) => `It is ${a}.`,
  lifted: (n) => (n === 1 ? 'A cold weight lets go of you. The curse is lifted.' : `Cold weights let go of you, ${n} of them. The curses are lifted.`),
};

// The words for a worn field: [good words, bad words] by sign.
const pct = (x) => Math.round(Math.abs(x) * 100);
const sgn = (n) => (n > 0 ? `+${n}` : `${n}`);
export const FIELD_WORDS = {
  // Round ten: a worn damage bonus counts for blows only (attack(); fireAt and throwItem skip it),
  // a light bonus counts half at Wick (dialRadius), and stealth s makes sleepers wake 1/(1+s) as often.
  dmgBonus: (n) => [n > 0, `${sgn(n)} damage hand to hand`],
  accMod: (n) => [n > 0, `${sgn(n)} accuracy`],
  ac: (n) => [n > 0, `${sgn(n)} armour`],
  dodge: (n) => [n > 0, `${sgn(n)} dodge`],
  light: (n) => [n > 0, `light ${n > 0 ? `${n} further` : `${-n} shorter`}${Math.floor(n / 2) !== n ? ` (${Math.abs(Math.floor(n / 2)) || 'none'} at Wick)` : ''}`],
  stealth: (n) => [n > 0, n > 0 ? `sleepers wake less (${pct(1 - 1 / (1 + n))}% less often)` : `sleepers wake more (${pct(1 / (1 + n) - 1)}% more often)`],
  oilSave: (n) => [n > 0, n > 0 ? `${pct(n)}% less oil burnt` : `${pct(n)}% more oil burnt`],
  regen: (n) => [n > 1, n > 1 ? `heal ${pct(n - 1)}% faster` : `heal ${pct(1 - n)}% slower`],
  notice: (n) => [n < 0, `noticed from ${Math.abs(n)} ${n < 0 ? 'nearer' : 'further'} while lit`],
  // the arms fields (the variety sweep, item 4: src/arms.js)
  burn: (n) => [n > 0, `${pct(n)}% of blows set the foe alight`],
  chill: (n) => [n > 0, `${pct(n)}% of blows bite with cold and slow`],
  dazzle: (n) => [n > 0, `${pct(n)}% of blows dazzle`],
  dawnBane: (d) => [true, `+${d} light damage to shy and shadow things`],
  oilDrink: (n) => [n > 0, `a killing blow gives ${n} oil`],
  ambush: (n) => [n > 0, `striking from the dark ${n > 0 ? 'deals more' : 'deals less'}`],
  thorns: (n) => [n > 0, `what hits you takes up to ${n} back`],
  // the charms fields (the variety sweep, item 5: src/charms.js)
  crit: (n) => [n > 0, `${sgn(pct(n))}% critical hits`],
  fireTurns: (n) => [n > 0, `what you set alight burns ${Math.abs(n)} turns ${n > 0 ? 'longer' : 'shorter'}`],
  resist: (r) => {
    const parts = Object.entries(r || {}).filter(([k]) => k !== 'burning').map(([k, v]) => `${k} hurts ${pct(v)}% ${v > 0 ? 'less' : 'more'}`);
    return [Object.values(r || {}).every((v) => v > 0), parts.join(', ') || 'resists'];
  },
};
