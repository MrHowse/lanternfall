// Exercise 3: a landmark. Copy this file to mods/exercise.js, finish it, and run
//   node tools/exercise.mjs 3
// The task is in exercises/03-landmark/README.md.
export default {
  name: 'Exercise 3: a landmark',
  setup(api) {
    api.addLandmark({
      id: 'lamplighters_rest', name: 'The Lamplighters’ Rest', district: 'cellarways', chance: 0.5,
      // TODO: one row is short, and 'b' has no legend entry yet.
      map: [
        '#########',
        '#ш..b..ш#',
        '+......+',
        '#.......#',
        '####+####',
      ],
      legend: {},
      found: 'A little room with two braziers still lit, and a bench by the wall.',
      interact: {
        b(game) {
          game.msg('You sit on the bench for a moment. Nobody comes.', 'dim');
          return true;
        },
      },
    });
  },
};
