// The arms pack (the variety sweep, item 4): weapons and armour with a gift,
// registered the way any mod would. The engine is src/arms.js, its numbers
// src/data/arms.js; the items are in src/data/items.js and the affixes in
// src/data/affixes.js.
export default {
  name: 'arms',
  setup(api) {
    // After a blow lands: a burning, chilling, dazzling or dawnglass blade does
    // its work; barbed armour bites back at what hit you; a wick-knife drinks.
    api.on('hit', (g, att, def, dmg) => g.armsHit?.(att, def, dmg));
  },
};
