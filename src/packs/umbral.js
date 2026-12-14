// The umbral pack: wires umbral ground, chasms, falls, gloamglass and the knock
// (src/umbral.js, src/echo.js) into the shared filters and events, and adds the
// umbral rooms and the two gloamglass items. Numbers live in src/data/umbral.js.
import { UMBRAL_ROOMS } from '../data/umbral.js';

export default {
  name: 'umbral',
  setup(api) {
    // Umbral tiles hold only in the dark; chasms take a deliberate step.
    // (It runs for every tile of every path search, so ordinary ground is waved through first.)
    const odd = new Uint8Array(256);
    for (const k in api.TILE) if (api.TILE[k].umbral || Number(k) === api.T.CHASM) odd[k] = 1;
    const walkable = (g, ok, x, y, who) => {
      const lv = g.s.level;
      return odd[lv.tiles[y * lv.w + x]] ? g.umbralWalkable(ok, x, y, who) : ok;
    };
    // Naming the tiles keeps every path search on its fast path on ordinary ground.
    walkable.tiles = Object.keys(api.TILE).map(Number).filter((k) => odd[k]);
    api.filter('walkable', walkable);
    // A step into a chasm takes no time: you are gone before anything else moves.
    api.filter('stepCost', (g, cost, who, x, y) => g.umbralStepCost(cost, who, x, y));
    api.filter('notice', (g, range) => g.gloamNotice(range));
    // Keeping up with the light.
    api.on('moved', (g, who, fx, fy) => g.umbralMoved(who, fx, fy));
    api.on('turn', (g) => g.umbralTurn());
    api.on('dial', (g) => g.umbralRefresh());
    api.on('lanternSet', (g) => g.umbralRefresh());
    api.on('lanternTaken', (g) => g.umbralRefresh());
    api.on('levelStart', (g, info) => g.umbralArrive(info));

    // The rooms: chasm galleries, night doors, lightless stairs.
    for (const def of UMBRAL_ROOMS) api.addRoom(def);

    // Gloamglass: found only in umbral caches.
    api.addItem({
      id: 'gloam_vial', kind: 'potion', known: true, value: 70, name: 'vial of gloamglass', glyph: '!', colour: '#9a7aff', freq: 0, depth: [3, 15],
      desc: 'Drink it and, for 20 turns, light slides off you as if you were not there. Umbral things hold for you even in your own lantern light.',
      use(g) { return g.drinkGloam(); },
    });
    api.addItem({
      id: 'gloam_shard', kind: 'tool', value: 60, known: true, name: 'shard of gloamglass', glyph: '*', colour: '#9a7aff', freq: 0, depth: [3, 15],
      desc: 'Throw it and it drinks every light within 3 tiles for 10 turns. Lanterns, moss, lamps: all of it. Or crush it underfoot, if the dark should be round you.',
      use(g) { g.noise(g.player.x, g.player.y, 3, 'shatter'); return g.gloamShard(g.player.x, g.player.y); },
      thrown(g, x, y) { g.gloamShard(x, y); },
    });
  },
};
