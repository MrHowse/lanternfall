// The Keeper ending pack (roadmap group 9, item 5): the Dawnstone's third
// ending, SET IT BACK, offered once every page of the Codex is known. The
// engine side is src/keeper.js; numbers and words src/data/keeper.js.
import { KEEPER_ENDING } from '../data/keeper.js';

export default {
  name: 'keeper',
  setup(api) {
    // After END HERE and THE DAWN ROAD in the stone's choice. Its take ends the
    // run with winDescent('keeper') (the endings contract, src/data/endings.js).
    api.addEnding({ ...KEEPER_ENDING, ok: (g) => !!g.keeperReady?.(), take: (g) => g.takeKeeper() });
  },
};
