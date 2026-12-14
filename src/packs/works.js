// The works pack: the Wickworks (roadmap group 5). Registers the foundry's map
// generator (src/gen/wickworks.js) and wires the bellows vents and lamp kilns
// (src/works.js, numbers in src/data/works.js) into the shared events and
// filters, the way any mod would.
import { wickworks } from '../gen/wickworks.js';

export default {
  name: 'works',
  setup(api) {
    api.addGenerator('wickworks', wickworks);
    // Every turn: a vent line whose beat has come round blasts; one about to starts to glow.
    api.on('turn', (g) => g.worksTurn?.());
    // Monsters keep off a grate about to blast. (Only grates are asked about, so
    // every other path search keeps its fast path.)
    const vents = (g, ok, x, y, who) => (g.worksWalkable ? g.worksWalkable(ok, x, y, who) : ok);
    vents.tiles = [api.T.GRATE];
    api.filter('walkable', vents);
    // Walking into a lamp kiln, or g beside one, tops up your lantern from its trough.
    api.filter('bump', (g, done, x, y) => done || (g.kilnBump ? g.kilnBump(x, y) : false));
    api.filter('interact', (g, done, x, y) => (g.kilnInteract ? g.kilnInteract(done, x, y) : done));
  },
};
