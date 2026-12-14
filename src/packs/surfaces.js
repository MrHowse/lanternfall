// The surfaces pack: oil, fire and smoke on the floor (src/surfaces.js, data in
// src/data/surfaces.js), registered the way any mod would.
export default {
  name: 'surfaces',
  setup(api) {
    // Every turn: fire spreads along oil, burns what stands in it, and dies to smoke.
    api.on('turn', (g) => g.tickSurfaces?.());
    // Burning cells give a little light (and so can be seen from the dark).
    api.filter('lightSources', (g, list) => (g.surfaceLights ? g.surfaceLights(list) : list));
    // The Lore of Ruin entries this system makes findable: oil catching, smoke,
    // oil spilt from your lantern (key p) and lightning running through water.
    api.addLore?.({ id: 'ignition' });
    api.addLore?.({ id: 'smoke' });
    api.addLore?.({ id: 'spill' });
    api.addLore?.({ id: 'conduction' });
    // The Chandlers' Ward (roadmap group 5): grease laid on a tallow level's
    // first arrival, and goblins' tallow torches dropping into it as they die.
    api.on('levelStart', (g, info) => g.tallowArrive?.(info));
    api.on('kill', (g, m, source) => g.tallowDeath?.(m, source));
    api.addLore?.({ id: 'tallow' });
  },
};
