// Going back up (the sweep, batch "Revisit"): kept levels refill while you are
// away, kills far beneath your level teach less, and a lit lamp's post carries
// you along the line to another lit lamp. Plain data; the rules are in
// src/revisit.js and src/town.js (moveIn). Every number is on --tune as
// REVISIT.<name> (src/data/tuning.js), e.g. --tune REVISIT.half=0.4.

export const REVISIT = {
  // The character level a delver usually has on first reaching each depth
  // (index = depth; index 0 is unused). The census median of 1000 bot runs,
  // --calling all; its quartiles are at most a level apart. The XP taper counts
  // levels above this.
  expect: [1, 1, 1, 2, 3, 4, 4, 5, 6, 6, 7, 8, 9, 10, 11, 11],
  // The taper: full XP up to `full` levels over expect, then `half` to the power
  // of each level past that, never under `floor` (0: a kill may teach nothing).
  full: 1,
  half: 0.5,
  floor: 0,
  // The restock on a kept level: one newcomer for every `every` turns you were
  // away, at most base + floor(perDepth x depth) a visit.
  every: 150,
  base: 4,
  perDepth: 0.5,
  // Newcomers stand at least `clear` tiles from either stairs and from special
  // rooms, and at least `far` from you and from a lit lamp (your landing).
  clear: 4,
  far: 10,
  // A restock of goldMin or more newcomers leaves an ordinary gold pile, with this chance.
  goldMin: 3,
  goldChance: 0.5,
  // How many newcomers make the arrival line say the level has filled up again.
  fillLine: 4,
  // The lamp line between two lit lamps: gold a depth (the town post charges
  // LINE_COST, 10, a depth; the ride home stays free).
  lineHop: 5,
  // Explore on a restocked level: waypoints on a level without rooms, and how
  // close counts as having looked.
  sweepCells: 8,
  sweepNear: 4,
};

// How it was before (game.noRevisit, the sim's --no-revisit): at most 3
// newcomers, one for every 220 turns away, up to WANDER_MAX over the level's first count.
export const REVISIT_OLD = { cap: 3, every: 220 };

export const REVISIT_TEXT = {
  filled: 'The level has filled up again while you were away.',
  movedIn: 'Something new has moved in while you were away.',
  taperLog: 'There is little left to learn from things this far beneath you.',
  little: 'little to learn',
  nothing: 'nothing to learn',
  // Short, so a long line of hops fits a phone's choice sheet.
  hopUp: (place) => `Up to ${place}`,
  hopDown: (place) => `Down to ${place}`,
  hopDesc: (cost, gold) => `${cost} gold${cost > gold ? ' (more than you have)' : ''}.`,
  hopText: (per) => ` Or ride along the line to another lit lamp for ${per} gold a depth, and step out beside it.`,
  hopStart: (place) => `You take hold of the post and think of ${place}. The line hums, gathering itself.`,
  hopRide: 'The line carries you through the dark from lamp to lamp, and sets you down beside the other one.',
  // The lamp block while you hold the post for a hop (src/ui-lamps.js).
  hopHold: (place, n) => `<b>Holding the post.</b> The line takes you to ${place} in ${n} more turn${n === 1 ? '' : 's'}.`,
};
