// Exercise 1: a monster. Copy this file to mods/exercise.js, finish it, and run
//   node tools/exercise.mjs 1
// The task is in exercises/01-monster/README.md.
export default {
  name: 'Exercise 1: a monster',
  setup(api) {
    api.addMonster({
      id: 'lampmoth', name: 'lamp moth', glyph: 'm', colour: '#f0e0a0',
      hp: 3, atk: '1d2', acc: 50, dodge: 30, armour: 0, speed: 130, xp: 1,
      // TODO: where it lives (depth: [min, max]) and how common it is (freq).
      desc: 'A pale moth as big as your hand, drawn to any flame.',
    });
  },
};
