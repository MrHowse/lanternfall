// Special rooms, level themes and shrine boons. All three can be added to (or
// replaced) from a mod: api.addRoom(def), api.addTheme(def), api.addBoon(def).
// See MODDING.md for the fields.

// ---------------------------------------------------------------------------
// Special rooms. A level of rooms and corridors gets 0-2 of these.
//   annex: true   a new dead-end room is dug out of solid rock and joined to the
//                 level by one door (`size: [[minW, maxW], [minH, maxH]]`;
//                 `odd: true` rounds the size up to odd numbers, for a centre tile).
//   annex: false  an ordinary room of the level is re-dressed (`minSize: [w, h]`).
//   depth, weight where it can appear and how often (themes can scale weight).
//   loot          how many of the level's ordinary items this room's contents
//                 replace (so special rooms concentrate loot rather than add it).
//   found         message shown the first time you see inside it.
//   carve(lv, room, h)   change tiles. h = { rng, depth, T, get, set, lit, cells }.
//                        cells() lists the room's walkable interior tiles as [x, y].
//                        Keep it connected: anything that cuts the level in two
//                        is undone automatically (and the room dropped).
//   populate(game, room) place monsters and items, using game.rng,
//                        game.spawnIn(room, type, opts), game.placeIn(room, type, extra),
//                        game.rollLoot(depth, filter).
// `room` is { id, x, y, w, h, door, found } (plus anything carve adds); it is saved
// with the level, so only store plain data on it.
// ---------------------------------------------------------------------------
export const ROOMS = [
  {
    id: 'vault', name: 'treasure vault', annex: true, size: [[5, 7], [4, 5]], depth: [3, 14], weight: 3, loot: 2,
    found: 'A sealed treasure vault! Its guardian has not left its post.',
    carve(lv, r, h) {
      // Coins and broken chests in the corners.
      for (const [x, y] of [[r.x, r.y], [r.x + r.w - 1, r.y], [r.x, r.y + r.h - 1], [r.x + r.w - 1, r.y + r.h - 1]]) if (h.rng.chance(0.5)) h.set(x, y, h.T.RUBBLE);
    },
    populate(g, r) {
      const depth = g.s.depth;
      const guards = 1 + (depth >= 6 && g.rng.chance(0.5) ? 1 : 0);
      const pool = g.reg.monsters.filter((d) => d.freq > 0 && !d.mimic && !d.pack && !d.erratic);
      for (let i = 0; i < guards; i++) {
        const dep = Math.min(14, depth + 1);
        const d = g.rng.weighted(pool, (q) => (dep >= q.depth[0] && dep <= q.depth[1] ? q.freq : 0));
        if (d) g.spawnIn(r, d.id, { asleep: g.rng.chance(0.6) });
      }
      // Two finds from deeper down than this level.
      for (let i = 0; i < 2; i++) {
        const loot = g.rollLoot(depth + 3, (d) => ['weapon', 'armour', 'ring', 'charm', 'potion', 'scroll'].includes(d.kind));
        if (!loot) continue;
        g.placeIn(r, loot.type, loot.extra);
      }
      for (let i = 0; i < 2; i++) g.placeIn(r, 'gold', { qty: 20 + depth * g.rng.int(6, 12) });
      if (g.rng.chance(0.5)) g.placeIn(r, 'oil', {});
      // Now and then, a relic (one not yet found this run).
      if (g.rng.chance(0.22)) { const relic = g.rollRelic(depth); if (relic) g.placeIn(r, relic); }
    },
  },
  {
    id: 'shrine', name: 'shrine', annex: true, odd: true, size: [[3, 5], [3, 5]], depth: [3, 14], weight: 1.5,
    found: 'A tiny shrine to the old dawn. Its altar still glows. Kneel at it, once.',
    carve(lv, r, h) {
      // Odd sizes only, so the altar sits dead centre.
      const cx = r.x + (r.w >> 1), cy = r.y + (r.h >> 1);
      for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) h.lit(x, y);
      if (r.w >= 5 && r.h >= 5) for (const [x, y] of [[r.x, r.y], [r.x + r.w - 1, r.y], [r.x, r.y + r.h - 1], [r.x + r.w - 1, r.y + r.h - 1]]) h.set(x, y, h.T.PILLAR);
      h.set(cx, cy, h.T.ALTAR);
      r.altar = { x: cx, y: cy };
    },
  },
  {
    id: 'library', name: 'scriptorium', annex: false, minSize: [6, 5], depth: [2, 14], weight: 3, loot: 2,
    found: 'An old scriptorium. Shelves of rotting records, and a few scrolls that survived.',
    carve(lv, r, h) {
      // Shelves line the walls, leaving every way in clear.
      const W = h.T.WALL;
      const solid = (x, y) => h.get(x, y) === W;
      for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
        if (solid(x - 1, r.y - 1) && solid(x, r.y - 1) && solid(x + 1, r.y - 1) && h.rng.chance(0.8)) h.set(x, r.y, h.T.SHELF);
        if (solid(x - 1, r.y + r.h) && solid(x, r.y + r.h) && solid(x + 1, r.y + r.h) && h.rng.chance(0.8)) h.set(x, r.y + r.h - 1, h.T.SHELF);
      }
      // A reading lamp left burning.
      if (h.rng.chance(0.5)) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) h.lit(x, y);
    },
    populate(g, r) {
      const n = g.rng.int(1, 3);
      for (let i = 0; i < n; i++) {
        const loot = g.rollLoot(g.s.depth + 1, (d) => d.kind === 'scroll');
        if (loot) g.placeIn(r, loot.type, loot.extra);
      }
    },
  },
  {
    id: 'flooded', name: 'flooded room', annex: false, minSize: [5, 4], depth: [2, 14], weight: 2, loot: 1,
    found: 'This room has flooded. Something glints under the water.',
    carve(lv, r, h) {
      for (const [x, y] of h.cells()) if (h.get(x, y) === h.T.FLOOR && h.rng.chance(0.85)) h.set(x, y, h.T.WATER);
    },
    populate(g, r) {
      const loot = g.rollLoot(g.s.depth + 1, (d) => d.kind !== 'gold');
      if (loot) g.placeIn(r, loot.type, loot.extra);
      if (g.s.depth >= 4 && g.rng.chance(0.5) && g.reg.monster.shambler) g.spawnIn(r, 'shambler', { asleep: true });
    },
  },
  {
    id: 'grotto', name: 'fungus grotto', annex: false, minSize: [5, 4], depth: [1, 14], weight: 3, loot: 1,
    found: 'A grotto of glowcaps. Their soft light fills the room.',
    carve(lv, r, h) {
      for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) h.lit(x, y);
      for (const [x, y] of h.cells()) if (h.get(x, y) === h.T.FLOOR && h.rng.chance(0.45)) h.set(x, y, h.T.FUNGUS);
    },
    populate(g, r) {
      const loot = g.rollLoot(g.s.depth, (d) => d.kind === 'potion');
      if (loot) g.placeIn(r, loot.type, loot.extra);
      if (g.s.depth >= 2 && g.rng.chance(0.4) && g.reg.monster.jelly) g.spawnIn(r, 'jelly', { asleep: false });
    },
  },
];

// ---------------------------------------------------------------------------
// Level themes. A room-and-corridor level (depth 2-14) may get one, with a
// short message on arrival. Every field but id, depth, weight and msg is optional:
//   lit       added to the chance a room glows with moss
//   rubble    multiplies how much rubble is scattered about
//   puddles   multiplies the chance of puddles
//   rooms     { roomId: weight multiplier } for special rooms
//   traps     { kind: weight multiplier } for traps (dart, alarm, gas, collapse)
//   extraTraps  more traps than usual
//   monsters  { monsterId: weight multiplier } for the level's monsters
//   extraMonsters  more monsters than usual
//   decorate(lv, h)  a last pass over the map, with the same helpers as carve
// ---------------------------------------------------------------------------
export const THEMES = [
  {
    id: 'flooded', name: 'flooded depths', depth: [3, 13], weight: 2,
    msg: 'Water has found its way down here. Every wall weeps, and the floors are drowned.',
    puddles: 5, rubble: 0.5, rooms: { flooded: 6 }, traps: { gas: 0.3 }, monsters: { shambler: 2.5, jelly: 1.5, drake: 1.5 }, extraMonsters: 2,
  },
  {
    id: 'fungal', name: 'fungal depths', depth: [2, 12], weight: 2,
    msg: 'A sweet, rotten smell. Glowcaps have taken these halls, and their light shows the way.',
    lit: 0.25, rooms: { grotto: 6 }, traps: { gas: 3 }, monsters: { skitter: 2, jelly: 1.5, shade: 1.5, adder: 1.5 }, extraMonsters: 2,
  },
  {
    id: 'ruined', name: 'ruined district', depth: [2, 14], weight: 2,
    msg: 'Streets of the old city, crushed flat under the rock. Rubble everywhere, and the floors are not to be trusted.',
    rubble: 3, rooms: { vault: 2, library: 1.5 }, traps: { collapse: 4, dart: 1.5 }, extraTraps: 1, monsters: { slinger: 2, knight: 2, golem: 2, ogre: 1.5 }, extraMonsters: 2,
  },
];

// ---------------------------------------------------------------------------
// Shrine boons. Kneeling at an altar offers three of these (only ones whose
// ok(game) is true), and you choose one. apply(game) does the work.
// ---------------------------------------------------------------------------
export const BOONS = [
  // The altar's blessings are paid for in light: they drink from your lantern.
  { id: 'bless', name: 'Bless your weapon', desc: 'Your wielded weapon gains +1, for good. The altar drinks 400 oil from your lantern.',
    ok: (g) => !!g.equipped('weapon') && g.player.oil > 450,
    apply(g) { const w = g.equipped('weapon'); w.ench = (w.ench || 0) + 1; g.player.oil -= 400; g.msg(`Your lantern dims as dawnlight runs along your ${g.itemName(w)}.`, 'magic'); } },
  { id: 'ward', name: 'Bless your armour', desc: 'Your worn armour gains +1, for good. The altar drinks 400 oil from your lantern.',
    ok: (g) => !!g.equipped('armour') && g.player.oil > 450,
    apply(g) { const a = g.equipped('armour'); a.ench = (a.ench || 0) + 1; g.player.oil -= 400; g.msg(`Your lantern dims as your ${g.itemName(a)} warms and hardens.`, 'magic'); } },
  { id: 'oil', name: 'Rekindle', desc: 'Your lantern fills to the brim, and holds 150 more oil from now on.',
    apply(g) { const p = g.player; p.maxOil += 150; p.oil = p.maxOil; p.lanternOn = true; g.msg('Clear flame wells up in your lantern.', 'good'); } },
  { id: 'know', name: 'Clarity', desc: 'Learn what every potion, scroll and wand you carry does.',
    ok: (g) => g.player.inv.some((it) => !g.isKnown(it)),
    apply(g) { g.identifyAll(); g.msg('The labels in your pack suddenly make sense.', 'magic'); } },
  { id: 'blood', name: 'Blood offering', desc: 'Lose 5 maximum health. Choose a perk now.',
    ok: (g) => g.player.maxHp >= 25 && g.reg.perks.some((k) => (g.s.perksTaken[k.id] || 0) < (k.max ?? 1)),
    apply(g) {
      const p = g.player; p.maxHp -= 5; p.hp = Math.min(p.hp, p.maxHp);
      g.s.perkQueue++;
      if (!g.s.pendingPerks) g.offerPerks();
      g.msg('The altar drinks. Something old gives you strength in return.', 'level');
    } },
  { id: 'mend', name: 'Mercy', desc: 'Heal every wound and cure poison.',
    ok: (g) => g.player.hp < g.player.maxHp * 0.8 || !!g.player.status.poison,
    apply(g) { const p = g.player; g.heal(p, p.maxHp); delete p.status.poison; g.msg('Warm light closes your wounds.', 'good'); } },
];
