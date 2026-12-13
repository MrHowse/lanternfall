// What lifting the Dawnstone offers (roadmap group 7). Stepping onto the stone
// lifts it (game.liftDawnstone in src/game.js) and opens a choice of kind
// 'dawnstone' listing every ending here whose ok(game) passes. Nothing moves
// while that choice is open: the world waits for you.
//
// An ending is { id, name, desc, ok?(game), take(game) }:
//   name, desc  the button text in the choice.
//   ok(game)    optional: show it only when this returns true.
//   take(game)  what choosing it does. It must either end the run
//               (game.winDescent(id)) or set the run going again on the Dawn
//               Road: game.takeDawnRoad() does that (it wakes the depth,
//               queues the first hollows and sets the world going). A road set
//               by hand must be that object ({ from, turn, top, depths,
//               refuge }); one without a numeric from is replaced by it, but
//               the depth you set out on is not woken and sends no hollows.
//               If take neither ends the run nor sets a road (even when it
//               throws before doing either), the game ends it with END HERE.
// 'end' (END HERE) is always first and is what walking away from the choice
// takes, so the stone can never be left lifted with no way to finish. The bot
// takes it too. The Dawn Road (group 7) and the Keeper ending (group 9) add
// their options with api.addEnding(def) from a pack or mod.
export const ENDINGS = [
  {
    id: 'end', name: 'End here',
    desc: 'Hold the stone up and let its light do the rest. The descent is won.',
    take: (g) => g.winDescent('end'),
  },
];

export const STONE_TEXT = {
  title: 'The Dawnstone',
  text: 'The stone is warm in your hands and the whole Undercroft is lit. Nothing down here moves. How does this night end?',
  // Walking away (Esc, or declineChoice) takes END HERE.
  leave: 'You hold the stone high. That is enough.',
};
