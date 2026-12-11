// Arms with a gift (the variety sweep, item 4): the numbers and the words for
// what a weapon or a piece of armour does besides its dice and its armour.
// The engine is src/arms.js; the fields themselves are worn fields (see the top
// of src/data/affixes.js), so an item definition, an affix or a mod's item can
// carry any of them and they add up over everything you wear.
//
// On a blow of yours that lands (the 'hit' event, melee only):
//   burn      chance the foe catches fire (FIRE.burning turns, src/data/surfaces.js)
//   chill     chance of ARMS.chill cold damage and ARMS.chillSlow turns slowed
//             (the staves' chillMonster: bosses take the cold but are not slowed)
//   dazzle    chance the foe is dazzled for as long as a Flash would dazzle it
//             (flashDaze: never the blind or noDazzle, a boss or unique 1 turn)
//   dawnBane  dice of light damage more to a shy or shadow thing (flashBurns)
//   oilDrink  oil back into your lantern when the blow kills
// Striking from the dark: ambush is added to AMBUSH_MULT (src/lantern.js).
// When something hits you hand to hand: thorns (it takes 1 to the sum back).
// Any damage to you: resist { kind: share } (with the ancestry's resist, the
// shares combine: 1 - (1 - a) * (1 - b)), at most ARMS.resistCap.
// A shot (src/archery.js) from ammunition with `dazzle: true` dazzles what it hits.

// The gift fields (the hint 'arms' looks for any of them on a weapon or armour).
export const ARMS_FIELDS = ['burn', 'chill', 'dazzle', 'dawnBane', 'oilDrink', 'ambush', 'thorns', 'resist'];

export const ARMS = {
  chill: '1d3',      // cold damage when a chilling blow bites
  chillSlow: 4,      // turns it slows the foe
  resistCap: 0.75,   // the most any resistance (worn and ancestry together) takes off
};

// The words the log says. Kept here so tools/test-arms.mjs can check them.
export const ARMS_TEXT = {
  burn: (who) => `${who} catches fire.`,
  chill: (who) => `Frost bites into ${who}.`,
  dazzle: (who) => `${who} reels, dazzled.`,
  bane: (who) => `The light in your blade sears ${who}.`,
  drink: (n) => `Your blade drinks the last warmth from it: +${n} oil.`,
  thorns: (who) => `${who} tears itself on your barbs.`,
  shotDazzle: (who) => `The lampglass bursts in a spray of light. ${who} reels, dazzled.`,
};
