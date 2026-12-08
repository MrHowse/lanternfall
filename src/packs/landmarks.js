// The landmarks pack: the twelve hand-drawn set pieces (src/data/landmarks.js)
// and the wiring that makes them and their props work (src/landmarks.js),
// registered the way any mod would.
import { LANDMARKS } from '../data/landmarks.js';

export default {
  name: 'landmarks',
  setup(api) {
    for (const def of LANDMARKS) api.addLandmark?.(def);
    // Each landmark turns up at most once a run: the generator reads this run's list.
    api.on('newRun', (g) => { g.s.landmarksUsed = []; g.s.landmarks = []; g.landmarkSync?.(); });
    api.on('leaveLevel', (g) => g.landmarkSync?.());
    api.on('levelStart', (g, info) => g.landmarkArrive?.(info));
    api.on('turn', (g) => g.landmarkTurn?.());
    // g beside a lever, a bucket, a bell or a kiln; g on the throne.
    api.filter('interact', (g, done, x, y) => (g.landmarkInteract ? g.landmarkInteract(done, x, y) : done));
    // Braziers and the kiln's mouth give light.
    api.filter('lightSources', (g, list) => (g.landmarkLights ? g.landmarkLights(list) : list));
    // The Lore of Ruin.
    const lore = api.addLore || (() => {});
    lore({ id: 'chandelier', name: 'Chandeliers', text: 'A chandelier hangs by one tired chain. Anything thrown through it is the last straw for the chain, and for whatever stands below.',
      hint: 'Oil barrels do not like fire. Nobody near them does either.' });
    lore({ id: 'barrel', name: 'Oil barrels', text: 'A barrel of lamp oil goes up at the first touch of fire, and takes its neighbours with it.',
      hint: 'Some kilns in the Wickworks are older than the city, and still hungry.' });
    lore({ id: 'kiln', name: 'The Great Kiln', text: 'Feed the Great Kiln two blades and it pours back one, better than either.',
      hint: 'A bell under water still carries.' });
    lore({ id: 'bell', name: 'The drowned bell', text: 'Ring the Drowned Belfry and everything on the level comes to see who did it. Be somewhere else.',
      hint: 'There is a window in the Nave that remembers the first morning.' });
    lore({ id: 'first_dawn', name: 'First Dawn', text: 'Stand in the light of the Window of First Dawn and, for a heartbeat, you can see the whole of the level.',
      hint: 'A chandelier hangs by one tired chain.' });
  },
};
