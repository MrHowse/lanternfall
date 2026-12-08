// The lantern pack: wires the dial and the set-down lantern (src/lantern.js)
// into the shared events and filters, the way any mod would.
export default {
  name: 'lantern',
  setup(api) {
    // g (or a click) while standing on your set-down lantern picks it up.
    api.filter('interact', (g, done, x, y) => g.lanternInteract(done, x, y));
    // Walking off a level with the lantern still burning on it.
    api.on('leaveLevel', (g, depth) => g.lanternLeft(depth));
    // Light changes the moment the lantern is set down or picked up.
    api.on('lanternSet', (g) => g.lightDirty());
    api.on('lanternTaken', (g) => g.lightDirty());
  },
};
