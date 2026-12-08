#!/usr/bin/env node
// Fast deterministic sanity tests. Run with: node tools/test.mjs
// Exits non-zero on the first failing test group (each group reports separately).
import assert from 'node:assert/strict';
import { Game, buildRegistry, MAX_DEPTH, INV_MAX, xpNeed, pluralName, WAND_MAX_CHARGES } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { T, TILE, walkable } from '../src/tiles.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { KITS } from '../src/data/kits.js';
import mods from '../mods/index.js';

const base = { monsters: MONSTERS, items: ITEMS, perks: PERKS, kits: KITS };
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
  if (g.idef(it).kind === 'wand' && roll < 0.98) return g.zapWand(it.id, p.x + r.int(-6, 6), p.y + r.int(-6, 6));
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
  for (const it of p.inv) if (g.idef(it).kind === 'wand') assert.ok(Number.isInteger(it.charges) && it.charges >= 0 && it.charges <= WAND_MAX_CHARGES, `wand charges ${it.charges}`);
  for (const k of Object.keys(p.equip)) if (p.equip[k]) assert.ok(p.inv.some((it) => it.id === p.equip[k]), `equipped ${k} is in pack`);
}

const WANDS = reg.items.filter((d) => d.kind === 'wand').map((d) => d.id);
function giveAllWands(g, charges = 5) {
  const out = {};
  for (const id of WANDS) { const it = g.makeItem(id, { charges }); g.player.inv.push(it); out[id] = it; }
  return out;
}
// A big empty lit room with the player in the middle, nothing else about.
function arena(seed = 'arena') {
  const g = new Game(reg).newRun(seed);
  const lv = g.level;
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    const i = idx(lv, x, y);
    lv.tiles[i] = x === 0 || y === 0 || x === lv.w - 1 || y === lv.h - 1 ? T.WALL : T.FLOOR;
    lv.seen[i] = 1; lv.lit[i] = 1;
  }
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  g.player.x = 30; g.player.y = 20;
  g.afterMove();
  return g;
}
const allReachable = (g) => {
  const lv = g.level, d = distanceMap(lv, g.player.x, g.player.y);
  for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i]) && d[i] < 0) return `${i % lv.w},${(i / lv.w) | 0}`;
  return null;
};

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
    if (s % 2) giveAllWands(g);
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
    if (s % 2) giveAllWands(g);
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

test('every starting kit starts a playable run', () => {
  for (const kit of KITS) {
    const g = new Game(reg).newRun('kit-' + kit.id, kit.id);
    assert.equal(g.s.kit, kit.id);
    assert.ok(g.player.inv.length > 0, kit.id + ' has items');
    for (const slot of ['weapon', 'armour']) assert.ok(g.equipped(slot), `${kit.id} has ${slot}`);
    while (g.s.pendingPerks) g.choosePerk(0);
    for (let i = 0; i < 200 && !g.s.over; i++) { if (g.s.pendingPerks) g.choosePerk(0); else if (g.exploreStep()) g.wait(); }
    const back = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
    assert.equal(back.s.kit, kit.id);
  }
  const vet = new Game(reg).newRun('vet', 'veteran');
  assert.ok(vet.player.level >= 3, 'veteran starts at level 3');
});

test('wands: unidentified names, zapping identifies and spends a charge', () => {
  const g = arena('wand-id');
  const { w_sparks: w } = giveAllWands(g, 4);
  const wood = g.s.flavour.w_sparks[0];
  assert.ok(wood, 'every wand gets a material each run');
  assert.equal(g.itemName(w), `${wood} wand`);
  assert.equal(g.aName(w), `${/^[aeiou]/.test(wood) ? 'an' : 'a'} ${wood} wand`);
  assert.equal(g.isKnown(w), false);
  const woods = new Set(WANDS.map((id) => g.s.flavour[id][0]));
  assert.equal(woods.size, WANDS.length, 'materials are distinct');
  const p = g.player, m = g.spawn('ogre', p.x + 4, p.y, {});
  const turn = g.s.turn;
  assert.ok(g.zapWand(w.id, m.x, m.y));
  assert.equal(g.s.turn, turn + 1, 'zapping takes a turn');
  assert.equal(w.charges, 3);
  assert.ok(m.hp < m.maxHp, 'sparks hurt the ogre');
  assert.ok(g.isKnown(w));
  assert.equal(g.itemName(w), 'wand of sparks (3)');
  assert.equal(g.s.stats.zaps, 1);
  assert.ok(g.fx.some((f) => f.t === 'proj' && f.trail), 'bolt fx emitted');
  // A status bolt at nothing is spent but tells you nothing.
  const slow = p.inv.find((it) => it.type === 'w_slow');
  assert.ok(g.zapWand(slow.id, p.x, p.y - 6));
  assert.equal(slow.charges, 3);
  assert.equal(g.isKnown(slow), false, 'a slow bolt that hits nothing stays unidentified');
  // Not a wand, or at yourself: refused without spending a turn.
  const t2 = g.s.turn;
  assert.equal(g.zapWand(p.inv.find((it) => it.type === 'dagger').id, m.x, m.y), false);
  assert.equal(g.zapWand(w.id, p.x, p.y), false);
  assert.equal(g.useItem(w.id), false, 'wands are zapped, not used');
  assert.equal(g.s.turn, t2);
});

test('wands: bolts stop at the first creature, beams pass through, balls burst', () => {
  const g = arena('wand-paths');
  const p = g.player;
  const a = g.spawn('rat', p.x + 2, p.y, {}), b = g.spawn('rat', p.x + 4, p.y, {});
  const bolt = g.zapPath(p.x + 1, p.y, 'bolt');
  assert.deepEqual(bolt.end, [a.x, a.y], 'bolt stops on the first rat, even aimed short of it');
  assert.deepEqual(bolt.monsters.map((m) => m.id), [a.id]);
  const beam = g.zapPath(p.x + 1, p.y, 'beam');
  assert.deepEqual(beam.monsters.map((m) => m.id), [a.id, b.id], 'beam hits both');
  assert.equal(beam.path.length, 8, 'beam runs its full range');
  const ball = g.zapPath(p.x + 3, p.y + 3, 'ball');
  assert.deepEqual(ball.end, [p.x + 3, p.y + 3], 'ball bursts where aimed');
  assert.equal(ball.radius, 1);
  const far = g.zapPath(p.x + 20, p.y, 'ball');
  assert.equal(far.end[0], a.x, 'ball stops at a creature in the way');
  // Walls stop everything but digging.
  g.level.tiles[idx(g.level, p.x, p.y - 3)] = T.WALL;
  assert.equal(g.zapPath(p.x, p.y - 1, 'bolt').path.length, 2);
  assert.equal(g.zapPath(p.x, p.y - 1, 'dig').path.length, 8);
  // Diagonal and odd angles pass exactly through the aimed tile.
  for (const [dx, dy] of [[3, 1], [-2, 5], [1, -4], [5, 5], [-7, 2]]) {
    const z = g.zapPath(p.x + dx, p.y + dy, 'beam');
    assert.ok(z.path.some(([x, y]) => x === p.x + dx && y === p.y + dy), `path through ${dx},${dy}`);
    for (let i = 1; i < z.path.length; i++) assert.ok(Math.max(Math.abs(z.path[i][0] - z.path[i - 1][0]), Math.abs(z.path[i][1] - z.path[i - 1][1])) === 1, 'path is contiguous');
  }
  assert.equal(g.zapPath(p.x, p.y, 'bolt').path.length, 0);
});

test('wands: every wand type does its thing', () => {
  const g = arena('wand-types');
  const p = g.player, w = giveAllWands(g, 6);
  for (const id of WANDS) g.identify(id);
  p.maxHp = p.hp = 500;
  // lightning: everything in a line
  const r1 = g.spawn('ogre', p.x + 2, p.y, {}), r2 = g.spawn('ogre', p.x + 5, p.y, {});
  assert.ok(g.zapWand(w.w_lightning.id, p.x + 1, p.y));
  assert.ok(r1.hp < r1.maxHp && r2.hp < r2.maxHp, 'lightning hits both ogres');
  assert.ok(g.fx.some((f) => f.t === 'beam' && f.jag));
  g.s.monsters = [];
  // slow + confuse
  const o = g.spawn('ogre', p.x - 3, p.y, { asleep: true });
  assert.ok(g.zapWand(w.w_slow.id, o.x, o.y));
  assert.ok(o.status.slow > 0 && !o.asleep, 'slowed and awake');
  assert.equal(g.speedOf(o), g.mdef(o).speed / 2);
  assert.ok(g.zapWand(w.w_confuse.id, o.x, o.y));
  assert.ok(o.status.confused > 0);
  // banishing
  const before = [o.x, o.y];
  assert.ok(g.zapWand(w.w_tele.id, o.x, o.y));
  assert.ok(Math.max(Math.abs(o.x - p.x), Math.abs(o.y - p.y)) > 6, 'sent far away');
  assert.notDeepEqual([o.x, o.y], before);
  // the boss shrugs off banishing, slowness and bewilderment
  g.s.monsters = [];
  const boss = g.spawn('warden', p.x + 3, p.y + 3, {});
  g.zapWand(w.w_tele.id, boss.x, boss.y);
  g.zapWand(w.w_confuse.id, boss.x, boss.y);
  g.zapWand(w.w_slow.id, boss.x, boss.y);
  assert.ok(Math.max(Math.abs(boss.x - p.x), Math.abs(boss.y - p.y)) <= 4, 'warden is not banished');
  assert.ok(!boss.status.confused && !boss.status.slow);
  g.s.monsters = [];
  // fireball: hits a cluster, and you if you are too close
  const f1 = g.spawn('ogre', p.x + 5, p.y, {}), f2 = g.spawn('ogre', p.x + 5, p.y + 1, {});
  assert.ok(g.zapWand(w.w_fire.id, f1.x, f1.y));
  assert.ok(f1.hp < f1.maxHp && f2.hp < f2.maxHp, 'fireball burst hits neighbours');
  g.s.monsters = [];
  p.hp = 500;
  assert.ok(g.zapWand(w.w_fire.id, p.x + 1, p.y));
  assert.ok(p.hp < 500, 'your own fireball burns you when it bursts next to you');
  // light: lights the path for good and sears shades
  const sh = g.spawn('shade', p.x, p.y + 4, {});
  g.level.lit.fill(0);
  assert.ok(g.zapWand(w.w_light.id, p.x, p.y + 1));
  assert.ok(g.level.lit[idx(g.level, p.x, p.y + 6)] && g.level.lit[idx(g.level, p.x + 1, p.y + 6)], 'beam path and its sides are lit');
  assert.ok(sh.hp < sh.maxHp, 'shade burned by daylight');
});

test('wands: killing yourself with your own fireball is reported, not a crash', () => {
  const g = arena('wand-oops');
  const p = g.player, w = giveAllWands(g, 3);
  p.hp = 1;
  g.zapWand(w.w_fire.id, p.x + 1, p.y);
  assert.ok(g.s.over && !g.s.won);
  assert.equal(g.s.deathBy, 'flames');
});

test('wands: charges run out, empty known wands cost no turn, recharging refills', () => {
  const g = arena('wand-charges');
  const p = g.player, w = giveAllWands(g, 1).w_sparks;
  g.spawn('golem', p.x + 3, p.y, {});
  assert.ok(g.zapWand(w.id, p.x + 3, p.y));
  assert.equal(w.charges, 0);
  const turn = g.s.turn;
  assert.equal(g.zapWand(w.id, p.x + 3, p.y), false, 'empty known wand refuses');
  assert.equal(g.s.turn, turn);
  assert.equal(g.itemName(w), 'wand of sparks (0)');
  // An empty unknown wand: you wave it, nothing happens, the turn is spent.
  const u = p.inv.find((it) => it.type === 'w_dig'); u.charges = 0;
  assert.ok(g.zapWand(u.id, p.x - 3, p.y));
  assert.equal(u.charges, 0);
  assert.equal(g.isKnown(u), false);
  // Scroll of recharging.
  const sc = g.makeItem('s_recharge'); p.inv.push(sc);
  g.identify('s_recharge');
  assert.ok(g.useItem(sc.id));
  assert.ok(w.charges >= 2 && w.charges <= 4 && u.charges >= 2, 'recharged');
  for (const it of p.inv) if (g.idef(it).kind === 'wand') it.charges = WAND_MAX_CHARGES - 1;
  g.rechargeWands();
  assert.ok(p.inv.every((it) => g.idef(it).kind !== 'wand' || it.charges === WAND_MAX_CHARGES), 'capped');
  // Generated wands roll charges in their range.
  for (const id of WANDS) {
    const d = reg.item[id];
    for (let i = 0; i < 20; i++) { const c = g.rollItemExtras(d).charges; assert.ok(c >= d.charges[0] && c <= d.charges[1]); }
  }
});

test('wands: digging keeps every level connected and sealed', () => {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [2, -1], [-3, -2], [1, 3]];
  for (let s = 0; s < 30; s++) {
    const g = new Game(reg).newRun(`dig-${s}`);
    const depth = 1 + (s % MAX_DEPTH);
    if (depth > 1) g.enterLevel(depth);
    const w = giveAllWands(g, WAND_MAX_CHARGES).w_dig;
    g.player.maxHp = g.player.hp = 1e6;
    g.s.wanderers = 1e9;
    const r = new Rng(hashSeed(`dig-act-${s}`));
    for (let i = 0; i < 60 && !g.s.over; i++) {
      if (g.s.pendingPerks) g.choosePerk(0);
      if (w.charges <= 0) w.charges = WAND_MAX_CHARGES;
      if (i % 3 === 0) {
        const [dx, dy] = r.pick(dirs);
        g.zapWand(w.id, g.player.x + dx, g.player.y + dy);
      } else g.move(r.int(-1, 1), r.int(-1, 1));
      const lv = g.level;
      for (let x = 0; x < lv.w; x++) assert.ok(lv.tiles[idx(lv, x, 0)] === T.WALL && lv.tiles[idx(lv, x, lv.h - 1)] === T.WALL, 'top/bottom border intact');
      for (let y = 0; y < lv.h; y++) assert.ok(lv.tiles[idx(lv, 0, y)] === T.WALL && lv.tiles[idx(lv, lv.w - 1, y)] === T.WALL, 'side border intact');
      const bad = allReachable(g);
      assert.equal(bad, null, `walkable tile ${bad} cut off after digging (dig-${s}, depth ${depth})`);
      checkInvariants(g);
    }
    assert.ok(g.level.tiles.some((t) => t === T.RUBBLE), 'something was dug');
    if (g.level.stairs) {
      const d = distanceMap(g.level, g.player.x, g.player.y);
      assert.ok(d[idx(g.level, g.level.stairs.x, g.level.stairs.y)] >= 0, 'stairs still reachable');
    }
  }
});

test('wands: save/load mid-run keeps wands, charges and identification', () => {
  const g = arena('wand-save');
  const w = giveAllWands(g, 5);
  g.spawn('ogre', g.player.x + 3, g.player.y, {});
  g.zapWand(w.w_sparks.id, g.player.x + 3, g.player.y);
  g.zapWand(w.w_dig.id, g.player.x, g.player.y - 1);
  const snap = JSON.stringify(g.toJSON());
  const g2 = new Game(reg, JSON.parse(snap));
  assert.equal(JSON.stringify(g2.toJSON()), snap);
  const w2 = g2.player.inv.find((it) => it.type === 'w_sparks');
  assert.equal(g2.itemName(w2), 'wand of sparks (4)');
  assert.equal(g2.itemName(g2.player.inv.find((it) => it.type === 'w_fire')), `${g.s.flavour.w_fire[0]} wand`);
  // Both copies continue identically, zaps included.
  const rA = new Rng(hashSeed('wsA')), rB = new Rng(hashSeed('wsA'));
  for (let i = 0; i < 300; i++) assert.deepEqual(randomAction(g, rA), randomAction(g2, rB), `diverged at ${i}`);
  assert.equal(JSON.stringify(g2.toJSON()), JSON.stringify(g.toJSON()));
  // Saves from before wands existed still load (no wand flavours, no zap count).
  const old = JSON.parse(snap); delete old.flavour.w_fire; delete old.stats.zaps;
  const g3 = new Game(reg, old);
  assert.ok(g3.itemName(g3.player.inv.find((it) => it.type === 'w_fire')));
});

test('wands: spawn deeper more often, and the hexer casts and drops them', () => {
  const count = (depth) => {
    let n = 0;
    for (let s = 0; s < 40; s++) {
      const g = new Game(reg).newRun(`wspawn-${depth}-${s}`);
      if (depth > 1) g.enterLevel(depth);
      n += g.s.items.filter((it) => g.idef(it).kind === 'wand').length;
      for (const it of g.s.items) if (g.idef(it).kind === 'wand') assert.ok(it.charges >= 2 && it.charges <= 8);
    }
    return n / 40;
  };
  const shallow = count(1), deep = count(10);
  assert.ok(deep > shallow, `deeper levels have more wands (${shallow} vs ${deep})`);
  assert.ok(deep > 0.2 && deep < 1.5, `a moderate number of wands per level (${deep})`);
  // The hexer's hex slows you.
  const g = arena('hexer');
  const h = g.spawn('hexer', g.player.x + 4, g.player.y, {});
  g.player.bonus.dodge = -1000;
  g.shoot(h, g.player, g.mdef(h).ranged);
  assert.ok(g.player.status.slow > 0, 'hexed');
  assert.equal(g.speedOf(g.player), 50);
  // ...and often drops a wand.
  let drops = 0;
  for (let i = 0; i < 60; i++) {
    const m = g.spawn('hexer', 40, 30, {});
    g.s.items = [];
    g.damage(m, 999, 'melee', g.player);
    drops += g.s.items.filter((it) => g.idef(it).kind === 'wand').length;
  }
  assert.ok(drops > 10 && drops < 50, `hexer wand drops ${drops}/60`);
});

test('wands: a mod can add a wand with its own zap', () => {
  const mod = {
    name: 'frost',
    setup(api) {
      api.addItem({
        id: 'w_frost', kind: 'wand', name: 'wand of frost', glyph: '¦', shape: 'beam', range: 5, colour: '#aef',
        charges: [2, 4], freq: 2, depth: [1, 15], desc: 'Freezes a line.',
        zap(game, z) { for (const m of z.monsters) game.addStatus(m, 'slow', 5); return z.monsters.length > 0; },
      });
    },
  };
  const r2 = buildRegistry(base, [mod]);
  const g = new Game(r2).newRun('frost');
  assert.ok(g.s.flavour.w_frost, 'mod wand gets a material');
  const lv = g.level, p = g.player;
  for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  g.s.monsters = [];
  p.x = 30; p.y = 20;
  const w = g.makeItem('w_frost'); p.inv.push(w);
  assert.equal(w.charges, 2);
  const m = g.spawn('rat', p.x + 3, p.y, {});
  assert.equal(g.zapPath(p.x + 1, p.y, 'beam', 5).path.length, 5);
  assert.ok(g.zapWand(w.id, m.x, m.y));
  assert.ok(m.status.slow);
  assert.equal(g.itemName(w), 'wand of frost (1)');
});

test('blasts: walls shield creatures; fire kills are credited; your own blast can kill you', () => {
  const g = arena('blast-walls');
  const p = g.player, lv = g.level;
  // A wall two tiles east, with a rat behind it and one in the open.
  for (let y = 1; y < lv.h - 1; y++) lv.tiles[idx(lv, p.x + 3, y)] = T.WALL;
  const behind = g.spawn('rat', p.x + 4, p.y, {}), open = g.spawn('rat', p.x + 2, p.y + 2, {});
  g.afterMove();
  const hit = [];
  g.splash(p.x + 2, p.y, 2, (a) => hit.push(a));
  assert.ok(hit.includes(open) && !hit.includes(behind), 'a radius-2 blast stops at the wall');
  assert.ok(hit.includes(p), 'and reaches you in the open');
  // A thrown fire potion kills a rat: the kill and its xp are yours.
  const q = arena('blast-credit'), pq = q.player;
  const rat = q.spawn('rat', pq.x + 3, pq.y, { asleep: true });
  const pot = q.makeItem('p_fire'); pq.inv.push(pot);
  q.throwItem(pot.id, rat.x, rat.y);
  assert.ok(rat.hp <= 0 && q.s.stats.kills.rat === 1 && pq.xp >= 1, 'fire kill credited');
  // Throwing it at something right next to you burns you too, and can end the run.
  const r = arena('blast-self'), pr = r.player;
  r.spawn('rat', pr.x + 1, pr.y, {});
  const pot2 = r.makeItem('p_fire'); pr.inv.push(pot2); pr.hp = 1;
  r.throwItem(pot2.id, pr.x + 1, pr.y);
  assert.ok(r.s.over && !r.s.won && r.s.deathBy === 'flames');
});

test('statuses: haste and slow cancel out; a slumber potion puts monsters to sleep', () => {
  const g = arena('status');
  const p = g.player;
  g.addStatus(p, 'haste', 10); g.addStatus(p, 'slow', 10);
  assert.equal(g.speedOf(p), p.speed);
  const m = g.spawn('goblin', p.x + 3, p.y, { hunting: true });
  g.addStatus(m, 'slow', 10);
  assert.equal(g.speedOf(m), g.mdef(m).speed / 2);
  g.addStatus(m, 'haste', 10);
  assert.equal(g.speedOf(m), g.mdef(m).speed);
  const pot = g.makeItem('p_sleep'); p.inv.push(pot);
  g.throwItem(pot.id, m.x, m.y);
  assert.ok(m.asleep, 'goblin asleep');
  assert.equal(g.hitChance(p, m), 1, 'sleepers are always hit');
  // Statuses tick down and end.
  for (let i = 0; i < 12; i++) g.wait();
  assert.ok(!p.status.haste && !p.status.slow);
  // Poison ticking interrupts as 'poison' (the UI rests through it); a blow is 'hurt'.
  const h = arena('status-tick'), ph = h.player;
  ph.hp = 10; h.addStatus(ph, 'poison', 5);
  h.interrupt = null; h.wait();
  assert.equal(h.interrupt, 'poison');
  h.interrupt = null;
  h.damage(ph, 1, 'melee', h.spawn('rat', ph.x + 1, ph.y, {}));
  assert.equal(h.interrupt, 'hurt');
});

test('save/load in odd states: pending perks, mid-rest, after a fall', () => {
  // Several level-ups queued: all of them survive a save and can be taken.
  const g = arena('odd-perks');
  g.gainXp(xpNeed(4));
  assert.ok(g.s.perkQueue >= 3 && g.s.pendingPerks);
  assert.equal(g.wait(), false, 'no turns while a perk is pending');
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  let n = 0;
  while (g2.s.pendingPerks && n < 10) { assert.ok(g2.choosePerk(0)); n++; }
  assert.equal(n, g.s.perkQueue);
  assert.equal(g2.s.perkQueue, 0);
  assert.ok(g2.wait(), 'turns resume');
  // Resting shutters the lantern; a game saved mid-rest gets it back on endRest().
  const h = arena('odd-rest');
  h.player.hp = 5;
  assert.equal(h.restStep(), null);
  assert.ok(!h.player.lanternOn && h.player.restDim);
  const h2 = new Game(reg, JSON.parse(JSON.stringify(h.toJSON())));
  h2.endRest();
  assert.ok(h2.player.lanternOn && !h2.player.restDim, 'lantern open again after loading');
  // Falling through a cracked floor, then saving: the new level round-trips.
  const f = sandbox('odd-fall');
  f.level.traps.push({ x: f.player.x + 1, y: f.player.y, kind: 'collapse', found: false });
  f.s.depth = 3; f.afterMove();
  f.move(1, 0); f.move(1, 0);
  assert.equal(f.s.depth, 4);
  const snap = JSON.stringify(f.toJSON());
  const f2 = new Game(reg, JSON.parse(snap));
  assert.equal(JSON.stringify(f2.toJSON()), snap);
  for (let i = 0; i < 50; i++) { f.wait(); f2.wait(); }
  assert.equal(JSON.stringify(f2.toJSON()), JSON.stringify(f.toJSON()), 'same future after loading');
});

test('pack: full packs still stack; explore comes back for items once there is room', () => {
  const g = arena('pack-full');
  const p = g.player;
  while (p.inv.length < INV_MAX) p.inv.push(g.makeItem('dagger'));
  const heal = p.inv.find((x) => x.type === 'p_heal').qty;
  g.s.items.push(g.makeItem('w_sparks', { x: p.x + 1, y: p.y }), g.makeItem('p_heal', { x: p.x + 1, y: p.y }));
  g.move(1, 0);
  assert.equal(p.inv.find((x) => x.type === 'p_heal').qty, heal + 1, 'potion stacked into a full pack');
  assert.deepEqual(g.s.items.map((i) => i.type), ['w_sparks'], 'wand left behind');
  g.move(-1, 0);
  assert.match(g.exploreStep(), /^(Explored|Nothing left)/, 'explore ignores it while the pack is full');
  g.drop(p.inv.find((x) => x.type === 'dagger' && !g.isEquipped(x)).id);
  for (let i = 0; i < 3 && !p.inv.some((x) => x.type === 'w_sparks'); i++) g.exploreStep();
  assert.ok(p.inv.some((x) => x.type === 'w_sparks'), 'explore went back for the wand');
  // Starting kits stack their potions too.
  for (let s = 0; s < 30; s++) {
    const k = new Game(reg).newRun('kit-stack-' + s, 'alchemist');
    const types = k.player.inv.map((x) => x.type);
    assert.equal(new Set(types).size, types.length, `no split stacks: ${types}`);
  }
});

test('throwing: the last of an equipped item is unequipped; stacks keep the rest', () => {
  const g = arena('throw-equip');
  const p = g.player, d = g.equipped('weapon');
  const rat = g.spawn('rat', p.x + 3, p.y, { asleep: true });
  assert.ok(g.throwItem(d.id, rat.x, rat.y));
  assert.equal(p.equip.weapon, null, 'dagger no longer wielded');
  assert.ok(!p.inv.includes(d) && g.s.items.some((it) => it.type === 'dagger'), 'dagger on the floor');
  checkInvariants(g);
  const oil = p.inv.find((x) => x.type === 'oil'); oil.qty = 3;
  g.throwItem(oil.id, p.x + 4, p.y + 4);
  assert.equal(oil.qty, 2);
  assert.ok(p.inv.includes(oil));
});

test('the Dawnstone wins the run even with a full pack', () => {
  const g = arena('win-full');
  const p = g.player;
  while (p.inv.length < INV_MAX) p.inv.push(g.makeItem('dagger'));
  g.s.items.push(g.makeItem('dawnstone', { x: p.x + 1, y: p.y }));
  g.move(1, 0);
  assert.ok(g.s.won && g.s.over);
  assert.ok(g.summary().score >= 3000);
  assert.equal(g.move(1, 0), false, 'no moves after the end');
});

test('a cold altar says so once', () => {
  const g = arena('cold-altar');
  g.level.tiles[idx(g.level, g.player.x, g.player.y)] = T.ALTAR_USED;
  const n = g.s.log.length;
  assert.equal(g.pickup(), false);
  assert.deepEqual(g.s.log.slice(n).map((l) => l.text), ['The altar is cold. It has nothing more to give.']);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
