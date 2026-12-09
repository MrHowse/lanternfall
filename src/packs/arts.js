// The weapon arts pack: Shove and Hook (src/arts.js, data in src/data/arts.js),
// registered the way any mod would.
export default {
  name: 'arts',
  setup(api) {
    // After a blow lands: a shoving weapon may knock the foe back, a hook at reach pulls it in.
    api.on('hit', (g, att, def, dmg) => g.artHit?.(att, def, dmg));
    // The Lore of Ruin entries these make findable.
    api.addLore?.({ id: 'slammed' });
    api.addLore?.({ id: 'collided' });
    api.addLore?.({ id: 'dropped' });
    api.addLore?.({ id: 'hooked' });
  },
};
