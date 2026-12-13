// The district stalls pack (long game III, roadmap group 10, item 2: Emberwell
// brightens with the Relit City register). Six stalls, one for each district
// with city lamps, registered as shops with `stall` (src/data/stalls.js); the
// engine is src/stalls.js and their plots are STALL_PLOTS in src/mapgen.js.
// A mod adds its own the same way, on one of the two spare plots (MODDING.md,
// "Town and shops").
import { STALLS } from '../data/stalls.js';

export default {
  name: 'stalls',
  setup(api) {
    for (const def of STALLS) api.addShop({ ...def });
    // The Cellar Hatch's chalked way: the next new depth's stairs down, on arrival.
    api.on('levelStart', (g, info) => { g.chalkArrive?.(info); });
  },
};
