// The Warden's long memory pack (long game III, roadmap group 10): the filters
// that give the Warden its tier 1 slots, and its words in the hall. The engine
// is src/tiers.js (and wardenWakes in src/lamps.js); numbers and words are
// src/data/warden-tiers.js. A mod can use the same two filters:
//   'wardenMemoryMax'  (g, max) -> how many of the stored winners it meets
//   'wardenMemory'     (g, list, { max, stored }) -> the ids it remembers, oldest first
import { TIER, TIER_TEXT, PATIENCE } from '../data/warden-tiers.js';

export default {
  name: 'warden-tiers',
  setup(api) {
    // Tier 1: TIER.extra more slots than tier 0 meets...
    api.filter('wardenMemoryMax', (g, max) => (g.wardenTier?.() >= 1 ? max + TIER.extra : max));
    // ...and patience in every one nobody fills: tier 0's count + TIER.extra in all.
    // The pads go first, as the oldest: nobody it can name.
    api.filter('wardenMemory', (g, list, info) => {
      if (!(g.wardenTier?.() >= 1)) return list;
      const stored = info?.stored?.length ?? list.length;
      const want = Math.min(Math.max(0, (info?.max ?? list.length) - TIER.extra), stored) + TIER.extra;
      const pads = Math.max(0, want - list.length);
      return [...Array(pads).fill(PATIENCE), ...list];
    });
    // Its words in the hall, after what it remembers.
    api.on('wardenWakes', (g) => {
      const k = g.wardenTier?.() || 0;
      if (!k) return;
      g.lampSay(TIER_TEXT.hall[k], 'warn');
      const ignored = k >= 3 ? g.wardenIgnoredLamps() : 0;
      if (ignored > 0) g.lampSay(TIER_TEXT.lamps(ignored, g.wardenLamps()), 'warn');
    });
  },
};
