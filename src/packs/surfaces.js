// The surfaces pack: oil, fire and smoke on the floor (src/surfaces.js, data in
// src/data/surfaces.js), registered the way any mod would.
export default {
  name: 'surfaces',
  setup(api) {
    // Every turn: fire spreads along oil, burns what stands in it, and dies to smoke.
    api.on('turn', (g) => g.tickSurfaces?.());
    // Burning cells give a little light (and so can be seen from the dark).
    api.filter('lightSources', (g, list) => (g.surfaceLights ? g.surfaceLights(list) : list));
    // The two Lore of Ruin entries this system makes findable. Ignition's old
    // hint pointed at lightning in water, which is not built yet: it points at smoke now.
    api.addLore?.({ id: 'ignition', hint: 'Burning things make smoke, and smoke makes everyone a little blind.' });
    api.addLore?.({ id: 'smoke' });
  },
};
