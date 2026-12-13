// Exercise 2: a hint. Copy this file to mods/exercise.js, finish it, and run
//   node tools/exercise.mjs 2
// The task is in exercises/02-hint/README.md.
import { facts } from '../src/data/hints.js';

export default {
  name: 'Exercise 2: a hint',
  setup(api) {
    api.filter('hints', (game, list) => [...list, {
      id: 'exercise-bat',
      // TODO: this never fires. There is no effect called 'bat': look at the game on the tick.
      when: (g, e) => e?.t === 'bat',
      text: 'A dusk bat. It flits in and out of your light, so wait for it to come to you.',
    }]);
    void facts; // you will need this
  },
};
