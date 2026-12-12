// The echoes pack (Long game II, roadmap group 9): echoes of the last night,
// the Codex they drop, and the Drowned Archive that keeps it. The engine is
// src/echoes.js; the numbers and words are src/data/echoes.js; the book is
// src/ui-codex.js. Registered the way any mod would (MODDING.md, "Echoes and
// the Codex").
import { ARCHIVE } from '../data/echoes.js';

export default {
  name: 'echoes',
  setup(api) {
    // The Lore of Ruin's waiting entry goes live.
    api.addLore({ id: 'echo' });
    // The Drowned Archive takes town plot 7.
    api.addShop({ ...ARCHIVE });
    // One echo on some levels, placed once on a first arrival, on its own seed
    // stream; and a finished chapter marks its district's stairs on every arrival.
    api.on('levelStart', (g, info) => {
      if (!info?.revisit) g.placeLastNight();
      g.chapterStairs();
    });
  },
};
