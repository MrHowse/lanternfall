// Lantern arts: Flash (key e) and Lance (key a). The numbers and the words;
// the behaviour is in src/lanternarts.js, wired by src/packs/lanternarts.js.
//
// Both objects are read every time, so --tune changes them for a sim run
// (node tools/sim.mjs 200 --tune FLASH.oil=80). They are listed in
// src/data/tuning.js.

// Flash: throw the shutter wide for one turn. Everything standing in your
// light (within your light radius, at least FLASH.minRadius, along a clear
// line) is dazzled; shy and shadow things are burnt as well and flee.
export const FLASH = {
  oil: 60, // oil it costs, and the least you must have to throw it
  cooldown: 20, // turns before the wick will flare again
  minRadius: 3, // reach when your own light is smaller (Wick at 3, or shuttered)
  daze: 3, // turns a monster is dazzled
  bossDaze: 1, // ... a boss or a unique only this long (noDazzle: not at all)
  burn: '2d6', // light damage to shy and shadow things
  fear: 5, // turns a burnt shy or shadow thing runs from you
  noise: 6, // how far the bang of the shutter carries
};

// Lance: pinch the flame to one beam. The tiles it crosses stay lit for a
// while, and whatever it touches is marked.
export const LANCE = {
  oil: 30, // oil it costs
  range: 8, // tiles the beam reaches (it stops at walls, not at monsters)
  lightTurns: 50, // turns each tile along the beam stays lit
  mark: 12, // turns a monster it touched stays marked
};

// What the statuses do (src/game.js reads these).
export const DAZZLE_ACC = 30; // a dazzled monster's accuracy (and so its hit chance) falls by this
export const MARK_ACC = 15; // your accuracy against a marked monster rises by this

export const ARTS_TEXT = {
  flash: 'You throw the shutter wide and the wick flares white.',
  // n: things that reel (seen), burnt: shy or shadow things it burnt (seen), unseen: caught out of your sight.
  flashResult(n, burnt, unseen) {
    const parts = [];
    if (n) parts.push(n === 1 ? 'One thing reels, dazzled.' : `${n} things reel, dazzled.`);
    if (burnt) parts.push(burnt === 1 ? 'Something of the dark burns in it and flees.' : `${burnt} things of the dark burn in it and flee.`);
    if (unseen) parts.push(n || burnt ? (unseen === 1 ? 'Something more, out of your sight, cries out.' : `${unseen} more, out of your sight, cry out.`) : (unseen === 1 ? 'Something out of your sight cries out.' : `${unseen} things out of your sight cry out.`));
    return parts.join(' ') || 'Nothing stands in your light to be dazzled.';
  },
  cooling: (n) => `The wick is still recovering from the last flash: ${n} more turn${n === 1 ? '' : 's'}.`,
  lance: 'You pinch the flame down to one hard beam.',
  lanceMarks: (n) => (n === 1 ? 'It catches something and marks it: you will see it in your sight even in the dark.' : `It catches ${n} things and marks them: you will see them in your sight even in the dark.`),
  noOil: (what, n) => `${what} takes ${n} oil, and you have less than that.`,
  noLantern: 'You have no lantern.',
  setDown: 'Your lantern is set down. Pick it up first (d).',
  town: 'There’s no call for that here. The street lamps do the work.',
  swim: 'Not while you are holding the lantern up out of the water.',
  self: 'Point the beam away from yourself.',
  noRoom: 'There is no room for a beam that way.',
};
