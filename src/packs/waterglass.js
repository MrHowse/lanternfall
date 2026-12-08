// The waterglass pack: Bellwater's canals and the Glass Nave. Registers the two
// district generators and wires swimming (src/waterways.js) into the shared
// filters and events, the way any mod would.
import { bellwater } from '../gen/bellwater.js';
import { nave } from '../gen/nave.js';
import { wetThrown } from '../waterways.js';
import { ITEMS } from '../data/items.js';

export default {
  name: 'waterglass',
  setup(api) {
    api.addGenerator('bellwater', bellwater);
    api.addGenerator('nave', nave);
    // Swimming: who may enter a canal, what a canal step costs, the shuttered lantern.
    const swim = (g, ok, x, y, who) => g.waterWalkable(ok, x, y, who);
    swim.tiles = [api.T.CANAL]; // only canals: other levels keep the fast path (see walkTiles in src/lantern.js)
    api.filter('walkable', swim);
    api.filter('stepCost', (g, cost, who, x, y) => g.waterStepCost(cost, who, x, y));
    api.filter('lightSources', (g, list) => g.waterLight(list));
    api.filter('oilBurn', (g, n) => g.waterOilBurn(n));
    // Land-bound hunters go round by the bridges.
    api.filter('monsterAct', (g, done, m, info) => g.waterHunt(done, m, info));
    // Glass stops shots: archers and casters come round instead.
    api.filter('monsterAct', (g, done, m, info) => g.glassHold(done, m, info));
    api.on('moved', (g, who, fx, fy) => g.waterMoved(who, fx, fy));
    api.on('turn', (g) => g.waterTurn());
    api.on('levelStart', (g, info) => g.waterLevelStart(info));
    // A flask fished out of the water forgets how long it had left to bob.
    api.on('pickup', (g, it) => { if (it) delete it.float; });
    // Oil thrown into a canal floats instead of burning; fire fizzles out.
    for (const id of ['oil', 'p_fire']) {
      const base = ITEMS.find((d) => d.id === id)?.thrown;
      if (base) api.editItem(id, { thrown: wetThrown(base, id) });
    }
  },
};
