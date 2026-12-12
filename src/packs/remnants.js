// The Remnants pack (Long game II, roadmap group 9, item 4): three peoples who
// never left, one hold each a descent, who trade help for oil with anyone who
// keeps their light low. The engine is src/remnants.js; the numbers, peoples,
// offers and words are src/data/remnants.js. Registered before the secrets pack,
// so the hold is placed before a district's vault (which the Chronicle opens) is
// dug, and the vault keeps clear of it: the hold is the same whatever the
// Chronicle (MODDING.md, "The Remnants").
import { REMNANT_PEOPLES, REMNANT_MONSTERS, REMNANT_TEXT, TALLOW_BOMB_ITEM } from '../data/remnants.js';

export default {
  name: 'remnants',
  setup(api) {
    // The hold as a special room: never rolled by the level (weight 0), but
    // noticed on first sight with its people's words (and put on your map).
    api.addRoom({
      id: 'remnant_hold', name: 'hold', weight: 0, depth: [1, 14], loot: 0,
      found: (r, g) => g?.remnantFound?.(r) || REMNANT_PEOPLES[r?.people]?.found,
    });
    for (const d of REMNANT_MONSTERS) api.addMonster({ ...d });
    api.addItem({ ...TALLOW_BOMB_ITEM });
    // Parley goes live: the base entry says "shutter down"; Wick will do too.
    api.addLore?.({ id: 'parley', text: REMNANT_TEXT.lore });
    // Placed on a first arrival only, on its own seed stream.
    api.on('levelStart', (g, info) => { if (!info?.revisit) g.placeRemnants?.(); });
  },
};
