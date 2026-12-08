// The landmarks pack: the twelve hand-drawn set pieces (src/data/landmarks.js)
// and the wiring that makes them and their props work (src/landmarks.js),
// registered the way any mod would.
import { LANDMARKS, LANDMARK_LORE } from '../data/landmarks.js';

export default {
  name: 'landmarks',
  setup(api) {
    for (const def of LANDMARKS) api.addLandmark?.(def);
    // What the chandelier, the barrels, the kiln, the bell and the window teach you.
    for (const e of LANDMARK_LORE) api.addLore?.(e);
    // Each landmark turns up at most once a run: the generator reads this run's list.
    api.on('newRun', (g) => { g.s.landmarksUsed = []; g.s.landmarks = []; g.landmarkSync?.(); });
    api.on('leaveLevel', (g) => g.landmarkSync?.());
    api.on('levelStart', (g, info) => g.landmarkArrive?.(info));
    api.on('turn', (g) => g.landmarkTurn?.());
    // g beside a lever, a bucket, a bell or a kiln; g on the throne.
    api.filter('interact', (g, done, x, y) => (g.landmarkInteract ? g.landmarkInteract(done, x, y) : done));
    // Walking into a barrel, a brazier, a lever or a fixture ('bump': true if it used your turn).
    api.filter('bump', (g, done, x, y) => done || (g.propBump ? g.propBump(x, y) : false));
    // Braziers and the kiln's mouth give light.
    api.filter('lightSources', (g, list) => (g.landmarkLights ? g.landmarkLights(list) : list));
  },
};
