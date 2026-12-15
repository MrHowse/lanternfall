// Spells (Magic and the Chapel): the numbers and the words. The behaviour is in
// src/magic.js, wired by src/packs/magic.js, which registers each spell below
// with api.addSpell (MODDING.md, "Spells and prayers").
//
// A Wickwright (a calling with school 'wick', src/data/callings.js) casts with
// lantern oil. A spell's power F is the lantern dial when it is cast: Wick 1,
// Open 2, Blaze 3. Shuttered refuses: there is no flame to speak through.
//
// Every object here is read each time, so --tune changes them for a sim run
// (node tools/sim.mjs 200 --calling wickwright --tune SPELLS.ember.cost=15).
// They are listed in src/data/tuning.js. Ember Dart was 12 in the design; 9
// measured better (400 paired runs: 30 wins at 12, 34 at 9; December 2026).
//
// Spell fields (the ones every spell has):
//   id, name     the key and the name in the Rites sheet and the log
//   level        the character level it is learnt at (automatically)
//   school       'wick' (paid in oil); prayers use 'candle' (paid in devotion)
//   pays         'oil' or 'devotion'
//   cost         oil it costs before Wits trims it (MAGIC.minCost at least, unless 0)
//   aim          'self' | 'bolt' | 'beam' | 'tile' (bolt and beam aim like a wand)
//   range        how far an aimed spell reaches (beam and flicker: rangeBase + rangePerF x F)
//   colour       the colour of its bolt, beam or burst
// and each spell's own numbers, named below.

export const MAGIC = {
  minCost: 5, // the least a spell that costs anything costs, after Wits
  noiseBase: 2, // every cast is heard noiseBase + noisePerF x F tiles off
  noisePerF: 2,
};

export const SPELLS = {
  // 1d6 + 2F fire at the first thing on a bolt. At Blaze it also sets it burning.
  ember: { id: 'ember', name: 'Ember Dart', level: 1, school: 'wick', pays: 'oil', cost: 9, aim: 'bolt', range: 6, colour: '#ff9a3a', glyph: '*',
    dice: '1d6', perF: 2, blazeBurn: 3 },
  // A ward that soaks up the next blows: wardBase + wardPerF x F, for `turns` turns.
  ward: { id: 'ward', name: 'Wick-ward', level: 1, school: 'wick', pays: 'oil', cost: 25, aim: 'self', colour: '#ffd27a',
    turns: 20, wardBase: 4, wardPerF: 3 },
  // The lantern drops to Shuttered and soot hoods whatever can see you within `reach`.
  veil: { id: 'veil', name: 'Soot Veil', level: 2, school: 'wick', pays: 'oil', cost: 25, aim: 'self', colour: '#6a5a9a',
    reach: 5, hoodBase: 4, hoodPerF: 2 },
  // A mote of light on a seen tile, with a noise: something to look at that is not you.
  lure: { id: 'lure', name: 'Moth-lure', level: 3, school: 'wick', pays: 'oil', cost: 20, aim: 'tile', range: 8, colour: '#ffe9a8',
    turnsBase: 10, turnsPerF: 5, noiseBase: 6, noisePerF: 2, r: 1 },
  // Oil becomes flesh: heal healBase + healPerF x F.
  mend: { id: 'mend', name: 'Tallow-mend', level: 4, school: 'wick', pays: 'oil', cost: 60, aim: 'self', colour: '#9ae05a',
    healBase: 4, healPerF: 4 },
  // Every fire within `reach` on a clear line goes out into your lantern: perTile oil each, at most `max`.
  drink: { id: 'drink', name: 'Drink the Flame', level: 5, school: 'wick', pays: 'oil', cost: 0, aim: 'self', colour: '#ffb347',
    reach: 2, perTile: 8, max: 80 },
  // Burning oil on a tile: the tile at Wick, a plus at Open, the 3x3 at Blaze.
  strew: { id: 'strew', name: 'Ember-strew', level: 6, school: 'wick', pays: 'oil', cost: 35, aim: 'tile', range: 6, colour: '#ff7a2a' },
  // A beam of hard light: dice + perF x F to everything on it, double for things of the dark. Its tiles stay lit.
  sear: { id: 'sear', name: 'Searing Glass', level: 8, school: 'wick', pays: 'oil', cost: 50, aim: 'beam', rangeBase: 4, rangePerF: 2, colour: '#fff4c8',
    dice: '1d8', perF: 2, lightTurns: 10 },
  // Step along the light to a lit tile within rangeBase + rangePerF x F.
  flicker: { id: 'flicker', name: 'Flicker', level: 10, school: 'wick', pays: 'oil', cost: 40, aim: 'tile', rangeBase: 3, rangePerF: 1, colour: '#ffe08a',
    pathMult: 3 },
};

// What each spell does at power F, for the Rites sheet and the help (one short line).
const blaze = (F) => (F >= 3 ? ' and sets it burning' : '');
const plus = (F) => (F >= 3 ? 'the 3x3 round it' : F === 2 ? 'it and the four beside it' : 'one tile');
export const SPELL_DESC = {
  ember: (S, F) => `A dart of fire at the first thing in its path (range ${S.range}): ${S.dice}+${S.perF * F}${blaze(F)}. Lights oil where it lands.`,
  ward: (S, F) => `For ${S.turns} turns, the next ${S.wardBase + S.wardPerF * F} damage you take is soaked up by the flame.`,
  veil: (S, F) => `Your shutter closes, and everything within ${S.reach} that sees you is hooded in soot for ${S.hoodBase + S.hoodPerF * F} turns. Not the great ones, not the blind.`,
  lure: (S, F) => `A mote of light on a floor tile in your line of sight (range ${S.range}) for ${S.turnsBase + S.turnsPerF * F} turns, and a sound that carries ${S.noiseBase + S.noisePerF * F}.`,
  mend: (S, F) => `Oil becomes flesh: heal ${S.healBase + S.healPerF * F}.`,
  drink: (S) => `Every fire within ${S.reach} goes out into your lantern: ${S.perTile} oil a tile, at most ${S.max}. Puts you out too.`,
  strew: (S, F) => `Burning oil on ${plus(F)}, a floor tile in your line of sight within ${S.range}. Never beside you.`,
  sear: (S, F) => `A beam ${S.rangeBase + S.rangePerF * F} long: ${S.dice}+${S.perF * F} light to all on it, double to things of the dark. Its line stays lit ${S.lightTurns} turns.`,
  flicker: (S, F) => `Step along the light to a lit tile you can see within ${S.rangeBase + S.rangePerF * F}.`,
};

export const MAGIC_TEXT = {
  shut: 'Your shutter is closed: there is no flame to speak through.',
  stone: 'The Dawnstone drinks the words before your flame can shape them.',
  notYours: 'Only a wickwright casts; only a votary prays.',
  notYet: (name, lv) => `You have not learnt ${name} yet (level ${lv}).`,
  self: 'Aim it away from yourself.',
  noRoom: 'There is no room for it that way.',
  unseen: 'You have no clear line to that spot, or have never seen it.',
  tooFar: (n) => `That is too far: it reaches ${n}.`,
  notFloor: 'There is nothing to stand a light on there.',
  umbral: 'Light will not hold there: the ground is only shadow.',
  lureGutter: 'The mote gutters out: light will not hold there.', // umbral ground you had not found, within 1 of the aim (paid)
  nearYou: 'That would burn beside you. Pick a spot further off.',
  noFire: 'There is no fire within reach to drink.',
  fullOil: 'Your lantern is full.',
  noLight: 'There is no lit tile there to step to.',
  hurt: 'Not onto a monster, water, a chasm or fire.',
  noPath: 'The light does not lead there from here.',
  // A line for each cast.
  ember: 'You speak through the flame, and an ember darts from the lantern.',
  emberMiss: 'The ember spends itself on the stone.',
  ward: (n) => `The flame wraps round you: it will soak up ${n} damage.`,
  wardBreak: 'Your wick-ward gutters out under the blow.',
  wardSoak: (n) => `Your wick-ward takes ${n} of it.`,
  // n: hooded things you can see; unseen: hooded out of your sight (told, never counted).
  veil: (n, unseen = 0) => `Soot pours out of the shutter as it closes. ${n ? `${n === 1 ? 'One thing loses' : `${n} things lose`} sight of you.${unseen ? ' Something more, out of your sight, loses you too.' : ''}` : unseen ? 'Something out of your sight loses you.' : 'Nothing was watching.'}`,
  veilShrug: 'Something great shakes off the soot.',
  lure: 'A mote of light drifts from the lantern and settles, humming.',
  moteGone: 'The mote of light goes out.',
  moteEaten: 'Something drinks your mote of light.',
  mend: (n) => `Oil becomes flesh: you heal ${n}.`,
  drink: (n, oil) => `You breathe in ${n === 1 ? 'the fire' : `${n} fires`}: +${oil} oil.`,
  drinkSelf: 'You draw the flames off your own clothes.',
  strew: 'Burning oil spills from the air.',
  strewFizzle: 'The oil hisses out: it would not catch there.',
  sear: 'You pinch the flame to a white beam that burns.',
  // n: seared things you see; unseen: seared out of your sight (told, never counted);
  // dealt: the harm done to the ones you see, once known (the sweep, P6).
  searHit: (n, unseen = 0, dealt = null) => (n ? `${n === 1 ? 'It sears one thing' : `It sears ${n} things`}${dealt != null ? ` for ${dealt}.` : '.'}${unseen ? ' Something more, out of your sight, burns too.' : ''}` : 'It sears something out of your sight.'),
  strewOn: (n) => `Burning oil spills from the air, under ${n === 1 ? 'one thing' : `${n} things`}.`,
  flicker: 'You step along the light.',
  flickerHeld: 'Something is standing in that light. You stay where you are.',
  learn: (name) => `Your flame has learnt a new word: ${name}.`,
  ends: { warded: 'Your wick-ward fades.' },
  // The Warden that remembers a wickwright (src/data/warden-memory.js).
  spellWard: 'The Warden’s silence swallows half the spell.',
};
