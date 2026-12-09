// The ice pack: a gloom drake's breath freezes the water it crosses (src/ice.js,
// numbers in src/data/ice.js), registered the way any mod would.
export default {
  name: 'ice',
  setup(api) {
    // The breath (the 'freeze' tell effect, src/tells.js) emits the wet cells it crossed.
    api.on('freeze', (g, cells, turns) => g.freezeWater?.(cells, turns));
    // Every turn the ice counts down, and thaws back to water.
    api.on('turn', (g) => g.tickIce?.());
    // A Lore of Ruin entry of its own: you saw water freeze.
    api.addLore?.({ id: 'frozen', name: 'Frozen water', text: 'A drake’s breath freezes water hard enough to walk on, for a while. Things that cannot swim cross it gladly. Then it thaws.',
      hint: 'Fire is quicker than waiting for a thaw.' });
  },
};
