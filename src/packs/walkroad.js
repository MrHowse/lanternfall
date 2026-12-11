// Walk their road (roadmap group 8): wiring. The behaviour is in src/walkroad.js
// (walkMethods), the words in src/data/walkroad.js.
export default {
  name: 'walkroad',
  setup(api) {
    api.on('levelStart', (g, info) => g.walkArrive?.(info));
    api.on('turn', (g) => g.walkTurn?.());
    // Lifting the Dawnstone goes past any mark, the Warden's hall included.
    api.on('liftDawnstone', (g) => g.walkPass?.());
  },
};
