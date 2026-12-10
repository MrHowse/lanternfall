// Lenses: a fourth equipment slot. A lens fits over your lantern glass, one at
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
];

// The least a Flash can cost or wait, however many lenses a mod stacks.
export const LENS_FLOOR = { flashOil: 10, flashCooldown: 5 };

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
  return out.join(' · ');
}

export const LENS_TEXT = {
  fit: (name) => `You fit the ${name} over your lantern glass.`,
  remove: (name) => `You take the ${name} off your lantern glass.`,
};
