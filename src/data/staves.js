// Staves and the spell effects they share with scrolls (the variety sweep,
// item 3). The staves themselves are in src/data/items.js (kind 'staff'); the
// engine is src/staves.js.
//
// A staff's own fields:
//   max        the most charges it holds (default STAFF.max)
//   recharge   turns you carry it to gather one charge back (default STAFF.recharge)
//   charges    [min, max] it is found with (default [1, max])
// plus everything a wand has (shape, range, radius, bolt, colour, zap, reflected).
export const STAFF = {
  max: 2,          // charges a staff holds unless it says otherwise
  recharge: 60,    // turns to gather one charge back unless it says otherwise
  hood: 10,        // turns a hooded creature cannot pick you out from further than a step
  chillSlow: 4,    // turns cold slows what it hurts
  rimeTurns: 12,   // turns water frozen by rime stays frozen
  snuffTurns: 8,   // turns the snuffstaff's smoke hangs
  beaconLight: 2,  // radius the beaconstaff lights for good
};
