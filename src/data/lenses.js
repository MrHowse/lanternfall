// Lenses: the sixth equipment slot (EQUIP_SLOTS below). A lens fits over your lantern glass, one at
// a time, and changes what your light does. Pellam Rook's Glimmerglass
// Apothecary in Emberwell always has each one on the shelf (`shop: 'alchemist'`);
// they are never found below (freq 0). Registered by src/packs/lenses.js; the
// fields are read wherever every worn item's bonuses are summed (stats() in
// src/game.js), so a mod's charm or armour may carry them too.
//
// Worn fields a lens (or any worn item) may carry:
//   notice         added to how far off things notice you while your own lantern
//                  lights you (negative: nearer). Never below the unlit 4. A
//                  set-down lantern's lure is not changed.
//   flashOil       added to a Flash's oil cost (src/lanternarts.js), at least 10
//   flashCooldown  added to the turns the wick needs after a Flash, at least 5
//   lanceRange     added to a Lance's reach (tiles)
//   lanceTurns     added to how long a Lance's line stays lit (turns)
// The variety sweep, item 5 (src/charms.js reads the last three):
//   flashRadius    added to how far a Flash reaches (tiles)
//   lanceOil       added to a Lance's oil cost, at least LENS_FLOOR.lanceOil
//   lanceMark      added to how long a Lance's mark lasts (turns)
//   flashDaze      turns longer a Flash leaves what it dazzles reeling (not bosses or uniques)
//   flashScorch    dice of fire a Flash deals to everything it catches
//   lanceBurn      true: a Lance sets alight what it touches, and oil on its line catches
// All six new lenses are on Pellam's shelf too; like the first three, none is found below.

// Every equipment slot, in the order the side panel lists them. game.js,
// lantern.js, town.js and ui.js walk this list instead of their own copies.
// (src/flame.js HEIR_SLOTS leaves 'lens' out on purpose: see the note there.)
// Two slots take rings (item kind 'ring'); every other slot takes the kind of
// the same name. A worn item's bonuses are summed over every slot (stats()).
export const EQUIP_SLOTS = ['weapon', 'armour', 'ring1', 'ring2', 'charm', 'lens'];

// The slots each wearable kind may go in. A kind that is not here cannot be worn.
export const SLOT_KINDS = { weapon: ['weapon'], armour: ['armour'], ring: ['ring1', 'ring2'], charm: ['charm'], lens: ['lens'] };

// The slots an item of `kind` may go in ([] when it cannot be worn).
export function slotsFor(kind) { return SLOT_KINDS[kind] || []; }

// What the side panel and the character sheet call a slot.
export const SLOT_NAMES = { weapon: 'weapon', armour: 'armour', ring1: 'ring', ring2: 'ring', charm: 'charm', lens: 'lens' };

export const LENSES = [
  { id: 'lens_verdant', kind: 'lens', value: 200, name: 'verdant lens', glyph: 'ø', colour: '#8fe08a', notice: -2, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'A disc of green bottle-glass that fits over your lantern. The light comes out soft: while your lantern lights you, things notice you from 2 tiles nearer.' },
  { id: 'lens_amber', kind: 'lens', value: 240, name: 'amber lens', glyph: 'ø', colour: '#ffb84d', flashOil: -20, flashCooldown: -6, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'A burning-glass of amber. It gathers the flare of a Flash: 20 less oil, and the wick is ready again 6 turns sooner.' },
  { id: 'lens_pale', kind: 'lens', value: 180, name: 'pale lens', glyph: 'ø', colour: '#e8f4ff', lanceRange: 4, lanceTurns: 50, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'Clear crown-glass ground to a point. A Lance through it reaches 4 tiles further, and its line stays lit 50 turns longer.' },
  // The variety sweep, item 5.
  { id: 'lens_lighthouse', kind: 'lens', value: 220, name: 'lighthouse lens', glyph: 'ø', colour: '#fff1a8', light: 2, notice: 2, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'A thick ring-cut lens from the old harbour light. Your lantern shines 2 tiles further, and shows you to the whole street: things notice you from 2 tiles further while it lights you.' },
  { id: 'lens_bullseye', kind: 'lens', value: 200, name: 'bullseye lens', glyph: 'ø', colour: '#ffe0a0', lanceOil: -15, lanceMark: 8, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'A lamplighter’s bullseye, ground to throw one hard spot. A Lance through it costs 15 less oil, and what it touches stays marked 8 turns longer.' },
  { id: 'lens_fisheye', kind: 'lens', value: 220, name: 'fish-eye lens', glyph: 'ø', colour: '#c8f0e0', flashRadius: 2, flashOil: 15, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'A bulging disc that throws the light wide. A Flash through it reaches 2 tiles further, but costs 15 more oil.' },
  { id: 'lens_smoked', kind: 'lens', value: 180, name: 'smoked lens', glyph: 'ø', colour: '#8a8070', flashDaze: 2, light: -1, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'Glass smoked black over a candle. A Flash through it leaves what it dazzles reeling 2 turns longer (bosses and uniques shake it off as fast as ever), but your lantern shines 1 tile shorter.' },
  { id: 'lens_burning', kind: 'lens', value: 260, name: 'burning-glass', glyph: 'ø', colour: '#ff9a4a', lanceBurn: true, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'A burning-glass from a Wickworks kiln-house. A Lance through it sets alight everything it touches, and oil or grease on its line catches.' },
  { id: 'lens_cinder', kind: 'lens', value: 240, name: 'cinder lens', glyph: 'ø', colour: '#e05a3a', flashScorch: '1d4', flashCooldown: 6, depth: [1, 15], freq: 0, shop: 'alchemist',
    desc: 'A red lens with a coal’s heart. A Flash through it scorches everything it catches for 1-4 fire, but the wick needs 6 turns longer before the next.' },
];

// The least a Flash can cost or wait, however many lenses a mod stacks.
export const LENS_FLOOR = { flashOil: 10, flashCooldown: 5, lanceOil: 10 };

// What a worn item does to your light, in a few words (the pack's facts line,
// Lightview's panel). d: an item definition. '' when it does none of it.
export function lensFacts(d) {
  if (!d) return '';
  const out = [];
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
  if (d.notice) out.push(`noticed from ${Math.abs(d.notice)} ${d.notice < 0 ? 'nearer' : 'further'} while lit`);
  if (d.flashOil) out.push(`Flash oil ${sign(d.flashOil)}`);
  if (d.flashCooldown) out.push(`Flash wick ${sign(d.flashCooldown)} turns`);
  if (d.lanceRange) out.push(`Lance reach ${sign(d.lanceRange)}`);
  if (d.lanceTurns) out.push(`Lance light ${sign(d.lanceTurns)} turns`);
  if (d.flashRadius) out.push(`Flash reach ${sign(d.flashRadius)}`);
  if (d.flashDaze) out.push(`Flash dazzles ${sign(d.flashDaze)} turns`);
  if (d.flashScorch) out.push(`Flash scorches ${d.flashScorch} fire`);
  if (d.lanceOil) out.push(`Lance oil ${sign(d.lanceOil)}`);
  if (d.lanceMark) out.push(`Lance mark ${sign(d.lanceMark)} turns`);
  if (d.lanceBurn) out.push('Lance sets alight');
  if (d.kind === 'lens' && d.light) out.push(`light ${sign(d.light)}`);
  return out.join(' · ');
}

export const LENS_TEXT = {
  fit: (name) => `You fit the ${name} over your lantern glass.`,
  remove: (name) => `You take the ${name} off your lantern glass.`,
};
