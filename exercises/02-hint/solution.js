// Exercise 2: a hint. One solution.
import { facts } from '../src/data/hints.js';

export default {
  name: 'Exercise 2: a hint',
  setup(api) {
    api.filter('hints', (game, list) => [...list, {
      id: 'exercise-bat',
      when: (g, e) => e?.t === 'tick' && !!g.level && facts(g).mons.some((m) => m.type === 'bat'),
      text: 'A dusk bat. It flits in and out of your light, so wait for it to come to you.',
    }]);
  },
};
