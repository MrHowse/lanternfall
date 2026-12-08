#!/usr/bin/env node
// Fast deterministic sanity tests. Run with: node tools/test.mjs
// Exits non-zero on the first failing test group (each group reports separately).
import assert from 'node:assert/strict';
import { Game, buildRegistry, MAX_DEPTH, INV_MAX, xpNeed, pluralName } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { T, TILE, walkable } from '../src/tiles.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import mods from '../mods/index.js';

const base = { monsters: MONSTERS, items: ITEMS, perks: PERKS };
const reg = buildRegistry(base, mods);
const quiet = (fn) => { const e = console.error; console.error = () => {}; try { return fn(); } finally { console.error = e; } };
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
}

// A random but reproducible player: picks actions with its own RNG, looking only at game state.
function randomAction(g, r) {
  const p = g.player;
  if (g.s.pendingPerks) return g.choosePerk(r.int(0, g.s.pendingPerks.length - 1));
  if (g.s.pendingChoice) return r.chance(0.8) ? g.choose(r.int(0, g.s.pendingChoice.options.length - 1)) : g.declineChoice();
  const roll = r.float();
  if (roll < 0.35) { const d = r.pick([[0, -1], [1, 0], [0, 1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]); return g.move(d[0], d[1]); }
  if (roll < 0.6) return g.exploreStep();
  if (roll < 0.65 && g.level.stairs) return g.travelStep(g.level.stairs.x, g.level.stairs.y);
  if (roll < 0.68) return g.descend();
  if (roll < 0.72) return g.wait();
  if (roll < 0.75) { const res = g.restStep(); if (res !== null) g.endRest(); return res; }
  if (roll < 0.77) return g.toggleLantern();
  if (roll < 0.79) return g.pickup();
  if (!p.inv.length) return g.wait();
  const it = r.pick(p.inv);
  if (roll < 0.86) return g.useItem(it.id);
  if (roll < 0.9) return g.toggleEquip(it.id);
  if (roll < 0.93) return g.drop(it.id);
  return g.throwItem(it.id, p.x + r.int(-5, 5), p.y + r.int(-5, 5));
}

function checkInvariants(g) {
  const p = g.player, lv = g.level;
  assert.ok(p.hp <= p.maxHp, 'hp <= maxHp');
  assert.ok(p.inv.length <= INV_MAX, 'inventory within limit');
  assert.ok(walkable(lv.tiles[idx(lv, p.x, p.y)]), 'player on walkable tile');
  const seen = new Set();
  for (const m of g.s.monsters) {
    if (m.hp <= 0) continue;
    const k = m.x + ',' + m.y;
    assert.ok(!seen.has(k), `two monsters on ${k}`);
    seen.add(k);
    assert.ok(walkable(lv.tiles[idx(lv, m.x, m.y)]), `${m.type} on unwalkable tile`);
    assert.ok(!(m.x === p.x && m.y === p.y), 'monster on player');
  }
  for (const it of p.inv) assert.ok(it.qty >= 1, 'item qty >= 1');
  for (const k of Object.keys(p.equip)) if (p.equip[k]) assert.ok(p.inv.some((it) => it.id === p.equip[k]), `equipped ${k} is in pack`);
}

test('maps: start reaches stairs (and boss) on every depth, 200 seeds', () => {
  for (let s = 0; s < 200; s++) {
    for (let depth = 1; depth <= MAX_DEPTH; depth++) {
      const rng = new Rng(hashSeed(`map-${s}-${depth}`));
      const lv = generateLevel(rng, depth, MAX_DEPTH);
      assert.ok(lv.start && walkable(lv.tiles[idx(lv, lv.start.x, lv.start.y)]), `start walkable s${s} d${depth}`);
      const d = distanceMap(lv, lv.start.x, lv.start.y);
      if (depth < MAX_DEPTH) {
        assert.ok(lv.stairs, `stairs exist s${s} d${depth}`);
        assert.equal(lv.tiles[idx(lv, lv.stairs.x, lv.stairs.y)], T.STAIRS);
        assert.ok(d[idx(lv, lv.stairs.x, lv.stairs.y)] > 0, `stairs reachable s${s} d${depth} (${lv.kind})`);
      } else {
        assert.ok(d[idx(lv, lv.boss.x, lv.boss.y)] > 0, `boss reachable s${s}`);
      }
      // Every walkable tile should be reachable, or items/monsters could end up stranded.
      for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i])) assert.ok(d[i] >= 0, `unreachable tile ${i % lv.w},${(i / lv.w) | 0} s${s} d${depth} ${lv.kind}`);
      // Special rooms (vaults included) are reachable through their door and never hold the stairs.
      for (const r of lv.specials) {
        const cells = [];
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (walkable(lv.tiles[idx(lv, x, y)])) cells.push(idx(lv, x, y));
        assert.ok(cells.length && cells.every((i) => d[i] >= 0), `special ${r.id} unreachable s${s} d${depth}`);
        if (r.door) assert.equal(lv.tiles[idx(lv, r.door.x, r.door.y)], T.DOOR, `${r.id} has its door`);
        if (r.altar) assert.equal(lv.tiles[idx(lv, r.altar.x, r.altar.y)], T.ALTAR, 'shrine has its altar');
        if (lv.stairs) assert.ok(!(lv.stairs.x >= r.x && lv.stairs.y >= r.y && lv.stairs.x < r.x + r.w && lv.stairs.y < r.y + r.h), `stairs inside ${r.id}`);
      }
      // Hidden traps sit on plain floor in the open, away from the start.
      for (const tr of lv.traps) {
        assert.equal(lv.tiles[idx(lv, tr.x, tr.y)], T.FLOOR, 'hidden trap is plain floor');
        assert.ok(!tr.found && d[idx(lv, tr.x, tr.y)] >= 8, 'trap hidden and not near the start');
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) assert.ok(walkable(lv.tiles[idx(lv, tr.x + dx, tr.y + dy)]), 'trap can be walked around');
        if (depth >= MAX_DEPTH - 1) assert.notEqual(tr.kind, 'collapse', 'no collapsing floor above the hall');
      }
    }
  }
});

test('maps: special rooms, themes and traps all turn up, deterministically', () => {
  const seen = { rooms: new Set(), themes: new Set(), traps: new Set() };
  for (let s = 0; s < 120; s++) {
    for (let depth = 1; depth < MAX_DEPTH; depth++) {
      const lv = generateLevel(new Rng(hashSeed(`feat-${s}-${depth}`)), depth, MAX_DEPTH);
      for (const r of lv.specials) seen.rooms.add(r.id);
      if (lv.theme) seen.themes.add(lv.theme);
      for (const t of lv.traps) seen.traps.add(t.kind);
      assert.ok(lv.specials.length <= 2, 'at most two special rooms');
      if (s < 5) {
        const again = generateLevel(new Rng(hashSeed(`feat-${s}-${depth}`)), depth, MAX_DEPTH);
        assert.equal(JSON.stringify(again), JSON.stringify(lv), 'same seed, same level');
      }
    }
  }
  for (const id of ['vault', 'shrine', 'library', 'flooded', 'grotto']) assert.ok(seen.rooms.has(id), `room ${id} appears`);
  for (const id of ['flooded', 'fungal', 'ruined']) assert.ok(seen.themes.has(id), `theme ${id} appears`);
  for (const id of ['dart', 'alarm', 'gas', 'collapse']) assert.ok(seen.traps.has(id), `trap ${id} appears`);
});

test('game levels: every depth of a real run is connected and populated sanely', () => {
  for (let s = 0; s < 20; s++) {
    const g = new Game(reg).newRun(`lv-${s}`);
    for (let depth = 1; depth <= MAX_DEPTH; depth++) {
      if (depth > 1) g.enterLevel(depth);
      const lv = g.level, d = distanceMap(lv, g.player.x, g.player.y);
      for (const m of g.s.monsters) assert.ok(d[idx(lv, m.x, m.y)] >= 0, `monster ${m.type} unreachable`);
      for (const it of g.s.items) assert.ok(d[idx(lv, it.x, it.y)] >= 0, `item ${it.type} unreachable`);
      if (depth === MAX_DEPTH) assert.ok(g.s.monsters.some((m) => m.type === 'warden'), 'warden spawned');
      checkInvariants(g);
    }
  }
});

test('save/load round trip continues identically', () => {
  for (let s = 0; s < 8; s++) {
    const g = new Game(reg).newRun(`save-${s}`);
    const r1 = new Rng(hashSeed(`act-${s}`));
    for (let i = 0; i < 400 && !g.s.over; i++) randomAction(g, r1);
    const snap = JSON.stringify(g.toJSON());
    const g2 = new Game(reg, JSON.parse(snap));
    assert.equal(JSON.stringify(g2.toJSON()), snap, 'loaded state matches saved state');
    const rA = new Rng(hashSeed(`cont-${s}`)), rB = new Rng(hashSeed(`cont-${s}`));
    for (let i = 0; i < 600; i++) {
      const a = randomAction(g, rA), b = randomAction(g2, rB);
      assert.deepEqual(a, b, `action result differs at step ${i}`);
    }
    assert.equal(JSON.stringify(g2.toJSON()), JSON.stringify(g.toJSON()), 'states diverged after load');
  }
});

test('no exceptions across many random-action games', () => {
  for (let s = 0; s < 60; s++) {
    const g = new Game(reg).newRun(`rand-${s}`);
    const r = new Rng(hashSeed(`rand-act-${s}`));
    for (let i = 0; i < 2500 && !g.s.over; i++) {
      randomAction(g, r);
      // Every so often jump deeper so the deep levels get exercised too.
      if (i % 400 === 399 && g.s.depth < MAX_DEPTH && !g.s.pendingPerks) g.enterLevel(g.s.depth + 1);
      if (i % 50 === 0) checkInvariants(g);
      for (const m of g.visibleMonsters()) g.describeMonster(m);
      g.fx.length = 0;
    }
    g.summary(); g.stats();
  }
});

// A quiet test level: monsters and traps cleared, the player in an open patch of floor.
function sandbox(seed) {
  const g = new Game(reg).newRun(seed);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  g.level.traps = [];
  const lv = g.level;
  const open = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 6; dx++) if (lv.tiles[idx(lv, x + dx, y + dy)] !== T.FLOOR) return false; return true; };
  for (let i = 0; i < lv.tiles.length; i++) {
    const x = i % lv.w, y = (i / lv.w) | 0;
    if (x > 2 && y > 2 && x < lv.w - 7 && y < lv.h - 3 && open(x, y)) { g.player.x = x; g.player.y = y; break; }
  }
  g.afterMove();
  return g;
}

test('traps: spotted in the light, warn first, never kill outright', () => {
  const g = sandbox('traps');
  const p = g.player, lv = g.level;
  // Shuttered lantern: a trap three steps away stays hidden; open it and you spot it.
  g.toggleLantern();
  lv.lit.fill(0);
  lv.traps.push({ x: p.x + 3, y: p.y, kind: 'dart', found: false });
  g.afterMove();
  assert.equal(lv.tiles[idx(lv, p.x + 3, p.y)], T.FLOOR, 'hidden in the dark');
  g.toggleLantern();
  assert.equal(lv.tiles[idx(lv, p.x + 3, p.y)], T.PLATE, 'spotted in lantern light');
  assert.ok(lv.traps[0].found);
  // Pathing steps around it.
  const path = g.pathTo((x, y) => x === p.x + 5 && y === p.y);
  assert.ok(path && !path.some(([x, y]) => x === p.x + 3 && y === p.y), 'path avoids the known trap');
  g.move(1, 0);
  // Walking into it: first a warning (no turn), then you step on it. At 1 hp it cannot kill.
  assert.ok(g.move(1, 0));
  const turn = g.s.turn;
  p.hp = 1;
  assert.equal(g.move(1, 0), false, 'first move only warns');
  assert.equal(g.s.turn, turn, 'warning used no turn');
  assert.ok(g.move(1, 0), 'second move steps on');
  assert.ok(!g.s.over && p.hp >= 1, 'dart trap did not kill');
  assert.equal(lv.tiles[idx(lv, p.x, p.y)], T.FLOOR, 'trap is spent');
  assert.equal(lv.traps.length, 0);
});

test('traps: alarm wakes the neighbourhood, gas confuses, collapse drops a depth', () => {
  let g = sandbox('alarm');
  let p = g.player;
  const m = g.spawn('rat', p.x - 2, p.y, { asleep: true });
  g.level.traps.push({ x: p.x + 1, y: p.y, kind: 'alarm', found: false });
  g.afterMove();
  g.move(1, 0); g.move(1, 0);
  assert.ok(!m.asleep && m.hunting, 'alarm woke the rat');

  g = sandbox('gas'); p = g.player;
  g.level.traps.push({ x: p.x + 1, y: p.y, kind: 'gas', found: false });
  g.afterMove(); g.move(1, 0); g.move(1, 0);
  assert.ok(p.status.confused > 0, 'gas confuses');

  g = sandbox('collapse'); p = g.player;
  g.level.traps.push({ x: p.x + 1, y: p.y, kind: 'collapse', found: false });
  g.afterMove();
  p.hp = 2;
  const depth = g.s.depth;
  g.move(1, 0); g.move(1, 0);
  assert.equal(g.s.depth, depth + 1, 'fell to the next depth');
  assert.ok(p.hp >= 1 && !g.s.over, 'the fall did not kill');
  assert.ok(walkable(g.level.tiles[idx(g.level, p.x, p.y)]));
  checkInvariants(g);
});

test('shrine altar: offer, choose once, save/load safe', () => {
  const g = sandbox('altar');
  const p = g.player, lv = g.level;
  lv.tiles[idx(lv, p.x + 1, p.y)] = T.ALTAR;
  lv.specials.push({ id: 'shrine', x: p.x, y: p.y - 1, w: 3, h: 3, door: null, found: true, altar: { x: p.x + 1, y: p.y } });
  g.afterMove();
  assert.ok(g.move(1, 0));
  const c = g.s.pendingChoice;
  assert.ok(c && c.kind === 'altar' && c.options.length >= 2 && c.options.length <= 3, 'altar offers a choice');
  for (const o of c.options) assert.ok(reg.boon[o.id] && o.name && o.desc);
  // The pending choice survives a save.
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(g2.s.pendingChoice, c);
  // Walking away and back offers the same gifts.
  assert.ok(g.declineChoice());
  assert.equal(g.s.pendingChoice, null);
  assert.ok(g.pickup(), 'g on the altar kneels again');
  assert.deepEqual(g.s.pendingChoice.options, c.options, 'same offer the second time');
  const w = g.equipped('weapon');
  const i = c.options.findIndex((o) => o.id === 'bless');
  const before = w.ench;
  assert.ok(g.choose(Math.max(0, i)));
  if (i >= 0) assert.equal(w.ench, before + 1, 'weapon blessed');
  assert.equal(lv.tiles[idx(lv, p.x, p.y)], T.ALTAR_USED, 'altar spent');
  assert.equal(g.s.pendingChoice, null);
  assert.equal(g.interact(), false, 'a cold altar offers nothing');
  // Every boon applies cleanly.
  for (const b of reg.boons) {
    const h = sandbox('boon-' + b.id);
    if (!b.ok || b.ok(h)) { b.apply(h); checkInvariants(h); }
  }
  // Moving off an open choice closes it.
  const h = sandbox('altar-walk');
  h.level.tiles[idx(h.level, h.player.x + 1, h.player.y)] = T.ALTAR;
  h.afterMove();
  h.move(1, 0);
  assert.ok(h.s.pendingChoice);
  h.move(1, 0);
  assert.equal(h.s.pendingChoice, null, 'walking away closes the choice');
});

test('special rooms are stocked; every tile has a name and description', () => {
  let vaults = 0, guarded = 0, libs = 0;
  for (let s = 0; s < 60 && (vaults < 5 || libs < 3); s++) {
    const g = new Game(reg).newRun(`stock-${s}`);
    for (let depth = 3; depth < MAX_DEPTH; depth++) {
      g.enterLevel(depth);
      for (const r of g.level.specials) {
        const inR = (o) => o.x >= r.x && o.y >= r.y && o.x < r.x + r.w && o.y < r.y + r.h;
        if (r.id === 'vault') { vaults++; assert.ok(g.s.items.filter(inR).length >= 2, 'vault has treasure'); if (g.s.monsters.some(inR)) guarded++; }
        if (r.id === 'library') { libs++; assert.ok(g.s.items.filter(inR).some((it) => g.idef(it).kind === 'scroll'), 'library has scrolls'); }
      }
    }
  }
  assert.ok(vaults >= 5 && guarded >= vaults - 1, `vaults found ${vaults}, guarded ${guarded}`);
  for (const k of Object.values(T)) assert.ok(TILE[k] && TILE[k].name && TILE[k].desc, `tile ${k} described`);
});

test('mods can add rooms, themes and boons; a broken room is skipped', () => {
  const mod = {
    name: 'rooms mod',
    setup(api) {
      api.addRoom({ id: 'well', annex: true, size: [[3, 3], [3, 3]], depth: [1, 14], weight: 5000, loot: 0,
        found: 'A dry well.', carve(lv, r, h) { h.set(r.x + 1, r.y + 1, h.T.WATER); },
        populate(g, r) { g.placeIn(r, 'oil'); } });
      api.addRoom({ id: 'bad', annex: false, depth: [1, 14], weight: 1000, carve() { throw new Error('nope'); } });
      api.addRoom({ id: 'wall', annex: false, depth: [1, 14], weight: 1000, carve(lv, r, h) { for (const [x, y] of h.cells()) h.set(x, y, h.T.WALL); } });
      api.addTheme({ id: 'dusty', depth: [2, 14], weight: 1000, msg: 'Dust.', rubble: 2 });
      api.addBoon({ id: 'gold', name: 'Gold', desc: 'Coins.', apply(g) { g.s.stats.gold += 10; } });
    },
  };
  const r2 = buildRegistry(base, [mod]);
  assert.ok(r2.room.well && r2.theme.dusty && r2.boon.gold);
  let wells = 0, dusty = 0;
  quiet(() => {
    for (let s = 0; s < 20; s++) {
      const lv = generateLevel(new Rng(hashSeed(`mod-${s}`)), 5, MAX_DEPTH, r2);
      if (lv.specials.some((r) => r.id === 'well')) wells++;
      if (lv.theme === 'dusty') dusty++;
      assert.ok(!lv.specials.some((r) => r.id === 'bad' || r.id === 'wall'), 'broken rooms dropped');
      const d = distanceMap(lv, lv.start.x, lv.start.y);
      for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i])) assert.ok(d[i] >= 0, 'still connected');
    }
    const g = new Game(r2).newRun('mod-game');
    for (let depth = 2; depth < 6; depth++) g.enterLevel(depth);
  });
  assert.ok(wells >= 3 && dusty >= 3, `mod rooms used (${wells}) and themes used (${dusty})`);
});

test('mods load and apply', () => {
  assert.ok(reg.modNames.length >= 1);
  assert.ok(reg.monster.mossback, 'mod monster added');
  assert.equal(reg.monster.bat.hp, 4, 'mod edit applied');
  assert.ok(reg.item.lucky_coin, 'mod item added');
  assert.ok(reg.hooks.levelStart?.length, 'mod hook registered');
  const plain = buildRegistry(base, []);
  assert.equal(plain.monster.mossback, undefined);
  assert.equal(plain.monster.bat.hp, MONSTERS.find((m) => m.id === 'bat').hp, 'base data not mutated by mods');
  // A broken mod must not take the game down.
  const broken = quiet(() => buildRegistry(base, [{ name: 'broken', setup() { throw new Error('boom'); } }]));
  assert.ok(broken.monster.rat);
});

test('item names and plurals', () => {
  const g = new Game(reg).newRun('names');
  g.s.flavour.p_fire = ['amber', '#e0a040'];
  g.s.flavour.s_map = ['ZUN FEL', '#fff'];
  const mk = (type, extra) => g.makeItem(type, extra);
  assert.equal(g.itemName(mk('oil', { qty: 2 })), '2 flasks of oil');
  assert.equal(g.itemName(mk('oil')), 'flask of oil');
  assert.equal(g.itemName(mk('p_heal', { qty: 3 })), '3 potions of healing');
  assert.equal(g.itemName(mk('p_fire', { qty: 2 })), '2 amber potions');
  assert.equal(g.itemName(mk('p_fire')), 'amber potion');
  assert.equal(g.itemName(mk('s_map', { qty: 2 })), '2 scrolls titled "ZUN FEL"');
  assert.equal(g.itemName(mk('gold', { qty: 15 })), '15 gold');
  assert.equal(g.itemName(mk('spear', { ench: 2 })), 'long spear +2');
  assert.equal(g.itemName(mk('dagger', { ench: -1 })), 'dagger -1');
  assert.equal(g.itemName(mk('p_heal', { qty: 3 }), false), 'potion of healing');
  assert.equal(g.aName(mk('p_fire')), 'an amber potion');
  assert.equal(g.aName(mk('oil')), 'a flask of oil');
  assert.equal(g.aName(mk('oil', { qty: 4 })), '4 flasks of oil');
  g.identify('p_fire');
  assert.equal(g.itemName(mk('p_fire', { qty: 2 })), '2 potions of fire');
  assert.equal(pluralName('short sword'), 'short swords');
  for (const d of reg.items) {
    const n = g.itemName(mk(d.id, { qty: 2 }));
    assert.ok(!/undefined|NaN|ss |ys /.test(n), `odd plural: ${n}`);
  }
});

test('xp curve and perks', () => {
  for (let l = 1; l < 30; l++) assert.ok(xpNeed(l + 1) > xpNeed(l));
  const g = new Game(reg).newRun('perks');
  g.gainXp(xpNeed(1));
  assert.ok(g.s.pendingPerks && g.s.pendingPerks.length === 3);
  assert.equal(g.move(1, 0), false, 'cannot act with a perk pending');
  assert.ok(g.choosePerk(0));
  assert.equal(g.s.pendingPerks, null);
});

test('auto-explore and travel reach the stairs on fresh levels (monsters removed)', () => {
  for (let s = 0; s < 40; s++) {
    const g = new Game(reg).newRun(`explore-${s}`);
    const depth = 1 + (s % (MAX_DEPTH - 1));
    if (depth > 1) g.enterLevel(depth);
    g.s.monsters = [];
    g.s.wanderers = 1e9; // no wandering monsters either
    g.afterMove();
    let reason = null;
    for (let i = 0; i < 5000; i++) {
      if (g.s.pendingPerks) g.choosePerk(0);
      reason = g.exploreStep();
      if (reason) break;
    }
    assert.ok(reason && !/blocked/.test(reason), `explore stopped with "${reason}" (seed explore-${s})`);
    const lv = g.level;
    assert.ok(lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)], `stairs seen after exploring (seed explore-${s})`);
    let r = null;
    for (let i = 0; i < 500 && r !== 'arrived'; i++) r = g.travelStep(lv.stairs.x, lv.stairs.y);
    assert.equal(r, 'arrived');
    assert.ok(g.descend());
    assert.equal(g.s.depth, depth + 1);
  }
});

test('auto-explore terminates with sleeping monsters about (no flip-flopping paths)', () => {
  // Every monster asleep and (almost) unable to wake: explore must finish, either
  // having explored everything or saying which sleeper blocks the way. Before the
  // pathTo fix, paths flipped between two routes as sleepers went in and out of view.
  for (let s = 0; s < 40; s++) {
    const g = new Game(reg).newRun(`sleepers-${s}`);
    const depth = 1 + (s % (MAX_DEPTH - 1));
    if (depth > 1) g.enterLevel(depth);
    g.player.bonus.stealth = 1e9;
    g.s.wanderers = 1e9;
    for (const m of g.s.monsters) { m.asleep = true; m.disguised = false; }
    g.player.maxHp = g.player.hp = 1e6;
    g.afterMove();
    let reason = null, i = 0;
    for (; i < 6000 && !reason; i++) { if (g.s.pendingPerks) g.choosePerk(0); reason = g.exploreStep(); }
    assert.ok(reason, `explore never finished (seed sleepers-${s}, depth ${depth})`);
    assert.ok(reason === 'Explored. Press > to head for the stairs.' || / blocks the way\.$/.test(reason) || reason === 'Nothing left to explore here.', `odd reason "${reason}"`);
    if (/blocks the way/.test(reason)) assert.ok(g.blocker && g.blocker.asleep, 'blocker is reported');
  }
});

test('dangers(): far-off wandering monsters do not stop auto-explore', () => {
  const g = new Game(reg).newRun('dangers');
  g.s.monsters = [];
  const p = g.player;
  g.level.lit.fill(1);
  g.afterMove();
  // Find a visible floor tile at least 8 away.
  let spot = null;
  for (let i = 0; i < g.vis.length && !spot; i++) {
    const x = i % g.level.w, y = (i / g.level.w) | 0;
    if (g.vis[i] && g.level.tiles[i] === T.FLOOR && Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) >= 8) spot = { x, y };
  }
  if (spot) {
    const m = g.spawn('bat', spot.x, spot.y, {});
    g.afterMove();
    assert.equal(g.threats().length, 1);
    assert.equal(g.dangers().length, 0, 'wandering bat far away is not a danger');
    m.hunting = true;
    assert.equal(g.dangers().length, 1, 'hunting monster is a danger');
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
