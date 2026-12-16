#!/usr/bin/env node
// Fast deterministic sanity tests. Run with: node tools/test.mjs
// Exits non-zero on the first failing test group (each group reports separately).
import assert from 'node:assert/strict';
import { Game, buildRegistry, MAX_DEPTH, INV_MAX, xpNeed, pluralName, WAND_MAX_CHARGES, SAVE_VERSION, ATTR_POINTS, validateBuild, buildCost, attrPool, recommendedAttr, attrEffects, defaultName } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { T, TILE, walkable } from '../src/tiles.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS, OIL_FLASK } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { KITS } from '../src/data/kits.js';
import mods from '../mods/index.js';
import { SLOT_KINDS } from '../src/data/lenses.js';
import { districtAt } from '../src/data/districts.js';
import { restockCap } from '../src/revisit.js';

const base = { monsters: MONSTERS, items: ITEMS, perks: PERKS, kits: KITS };
const reg = buildRegistry(base, mods);
const quiet = (fn) => { const e = console.error; console.error = () => {}; try { return fn(); } finally { console.error = e; } };
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
}

// A run starts in the town (depth 0); most tests want to be on depth 1 straight away.
const dive = (g) => { g.enterLevel(1); return g; };

// A random but reproducible player: picks actions with its own RNG, looking only at game state.
function randomAction(g, r) {
  const p = g.player;
  if (g.s.pendingPerks) return g.choosePerk(r.int(0, g.s.pendingPerks.length - 1));
  if (g.s.pendingChoice) return r.chance(0.8) ? g.choose(r.int(0, g.s.pendingChoice.options.length - 1)) : g.declineChoice();
  const roll = r.float();
  if (roll < 0.35) { const d = r.pick([[0, -1], [1, 0], [0, 1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]); return g.move(d[0], d[1]); }
  if (roll < 0.6) return g.exploreStep();
  if (roll < 0.65 && g.level.stairs) return g.travelStep(g.level.stairs.x, g.level.stairs.y);
  if (roll < 0.68) return r.chance(0.6) ? g.descend() : g.ascend();
  // In a shop doorway: trade a little.
  if (g.s.shop && roll < 0.7) {
    const stock = g.shopStock(g.s.shop);
    if (r.chance(0.5) && stock.length) return g.buy(g.s.shop, r.pick(stock).id);
    if (p.inv.length) return g.sell(g.s.shop, r.pick(p.inv).id);
  }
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
// The pack holds INV_MAX: with more wands than that (the variety sweep, item 6,
// added eight), the pack is emptied of all but worn gear first, and the wands
// past the limit are left out (the old ones come first in WANDS).
function giveAllWands(g, charges = 5) {
  const out = {};
  if (g.player.inv.length + WANDS.length > INV_MAX) g.player.inv = g.player.inv.filter((it) => g.isEquipped(it));
  for (const id of WANDS) { if (g.player.inv.length >= INV_MAX) break; const it = g.makeItem(id, { charges }); g.player.inv.push(it); out[id] = it; }
  return out;
}
// A big empty lit room with the player in the middle, nothing else about.
function arena(seed = 'arena') {
  const g = dive(new Game(reg).newRun(seed));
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
  // (Rootward's hollows, root-matted floor, are sealed with root on purpose: you burn your way in.)
  for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i]) && d[i] < 0 && lv.tiles[i] !== T.ROOT_BED) return `${i % lv.w},${(i / lv.w) | 0}`;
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
    const g = dive(new Game(reg).newRun(`lv-${s}`));
    for (let depth = 1; depth <= MAX_DEPTH; depth++) {
      if (depth > 1) g.enterLevel(depth);
      const lv = g.level, d = distanceMap(lv, g.player.x, g.player.y);
      for (const m of g.s.monsters) assert.ok(d[idx(lv, m.x, m.y)] >= 0, `monster ${m.type} unreachable`);
      // (Items in a sealed Rootward hollow are behind root on purpose: burn in to reach them.)
      for (const it of g.s.items) assert.ok(d[idx(lv, it.x, it.y)] >= 0 || lv.tiles[idx(lv, it.x, it.y)] === T.ROOT_BED, `item ${it.type} unreachable`);
      if (depth === MAX_DEPTH) assert.ok(g.s.monsters.some((m) => m.type === 'warden'), 'warden spawned');
      checkInvariants(g);
    }
  }
});

test('save/load round trip continues identically', () => {
  for (let s = 0; s < 8; s++) {
    const g = dive(new Game(reg).newRun(`save-${s}`));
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
    const g = dive(new Game(reg).newRun(`rand-${s}`));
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
  const g = dive(new Game(reg).newRun(seed));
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
    const g = dive(new Game(reg).newRun(`stock-${s}`));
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
      // Themes as the game rolls them: with the depth's district (a theme no district names joins its pick).
      if (generateLevel(new Rng(hashSeed(`mod-${s}`)), 5, MAX_DEPTH, r2, districtAt(5)).theme === 'dusty') dusty++;
      assert.ok(!lv.specials.some((r) => r.id === 'bad' || r.id === 'wall'), 'broken rooms dropped');
      const d = distanceMap(lv, lv.start.x, lv.start.y);
      for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i])) assert.ok(d[i] >= 0, 'still connected');
    }
    const g = dive(new Game(r2).newRun('mod-game'));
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
  const g = dive(new Game(reg).newRun('names'));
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
  const g = dive(new Game(reg).newRun('perks'));
  g.gainXp(xpNeed(1));
  assert.ok(g.s.pendingPerks && g.s.pendingPerks.length === 3);
  assert.equal(g.move(1, 0), false, 'cannot act with a perk pending');
  assert.ok(g.choosePerk(0));
  assert.equal(g.s.pendingPerks, null);
});

test('auto-explore and travel reach the stairs on fresh levels (monsters removed)', () => {
  for (let s = 0; s < 40; s++) {
    const g = dive(new Game(reg).newRun(`explore-${s}`));
    const depth = 1 + (s % (MAX_DEPTH - 1));
    if (depth > 1) g.enterLevel(depth);
    g.s.monsters = [];
    g.s.wanderers = 1e9; // no wandering monsters either
    delete g.level.inkWells; // nor inklings from a night well that leaks while we explore (src/inkdark.js)
    g.afterMove();
    let reason = null;
    for (let i = 0; i < 5000; i++) {
      if (g.s.pendingPerks) g.choosePerk(0);
      reason = g.exploreStep();
      if (reason && / again to swim\.$/.test(reason)) { reason = null; continue; } // the once-a-level canal ask (Playability P4): press again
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
    const g = dive(new Game(reg).newRun(`sleepers-${s}`));
    g.noInk = true; // inklings come out of the ink awake (src/inkdark.js); this test is about sleepers
    const depth = 1 + (s % (MAX_DEPTH - 1));
    if (depth > 1) g.enterLevel(depth);
    g.player.bonus.stealth = 1e9;
    g.s.wanderers = 1e9;
    g.noise = () => {}; // doors and rubble make noise (src/lantern.js); here nothing may wake
    for (const m of g.s.monsters) { m.asleep = true; m.disguised = false; }
    g.player.maxHp = g.player.hp = 1e6;
    g.afterMove();
    let reason = null, i = 0;
    for (; i < 6000 && !reason; i++) { if (g.s.pendingPerks) g.choosePerk(0); reason = g.exploreStep(); if (reason && / again to swim\.$/.test(reason)) reason = null; } // the canal ask (P4)
    assert.ok(reason, `explore never finished (seed sleepers-${s}, depth ${depth})`);
    // Round ten: explore leaves bare ground across a canal and says so (src/waterways.js MSG.wetLeft).
    const done = reason.replace(/ The rest lies across the water, with nothing seen there worth a swim\.$/, '');
    assert.ok(done === 'Explored. Press > to head for the stairs.' || / is asleep across your path\. .*another way round\.$/.test(reason) || done === 'Nothing left to explore here.', `odd reason "${reason}"`);
    if (/asleep across your path/.test(reason)) assert.ok(g.blocker && g.blocker.asleep, 'blocker is reported');
  }
});

test('dangers(): far-off wandering monsters do not stop auto-explore', () => {
  const g = dive(new Game(reg).newRun('dangers'));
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
    const g = dive(new Game(reg).newRun('kit-' + kit.id, kit.id));
    assert.equal(g.s.kit, kit.id);
    assert.ok(g.player.inv.length > 0, kit.id + ' has items');
    for (const slot of ['weapon', 'armour']) assert.ok(g.equipped(slot), `${kit.id} has ${slot}`);
    while (g.s.pendingPerks) g.choosePerk(0);
    for (let i = 0; i < 200 && !g.s.over; i++) { if (g.s.pendingPerks) g.choosePerk(0); else if (g.exploreStep()) g.wait(); }
    const back = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
    assert.equal(back.s.kit, kit.id);
  }
  const vet = dive(new Game(reg).newRun('vet', 'veteran'));
  assert.equal(vet.player.level, 2, 'veteran starts at level 2 (the sweep, B2)');
  assert.equal(vet.s.pendingPerks?.length, 3, 'one perk to choose');
  assert.equal(vet.s.perkQueue, 1, 'only one');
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
  let dugSeeds = 0;
  for (let s = 0; s < 30; s++) {
    const g = dive(new Game(reg).newRun(`dig-${s}`));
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
      // A bone priest's cage (src/tells.js) walls you in for a few turns on purpose: not the digging's doing.
      // (The variety sweep's new loot moved dig-13 onto one.)
      const caged = (g.s.tellCages || []).some((c) => c.depth === g.s.depth && c.until > g.s.turn);
      const bad = caged ? null : allReachable(g);
      assert.equal(bad, null, `walkable tile ${bad} cut off after digging (dig-${s}, depth ${depth})`);
      checkInvariants(g);
    }
    if (g.level.tiles.some((t) => t === T.RUBBLE)) dugSeeds++; // a fight in an open hall can leave nothing to dig
    if (g.level.stairs) {
      const d = distanceMap(g.level, g.player.x, g.player.y);
      assert.ok(d[idx(g.level, g.level.stairs.x, g.level.stairs.y)] >= 0, 'stairs still reachable');
    }
  }
  assert.ok(dugSeeds >= 20, `something was dug in most runs (${dugSeeds}/30)`);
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
      const g = dive(new Game(reg).newRun(`wspawn-${depth}-${s}`));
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
  const g = dive(new Game(r2).newRun('frost'));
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
  // The goblin's own turn after the throw may roll to wake it; pin that roll so
  // the test checks the potion, not the dice (any change to level gen shifts them).
  const chance = g.rng.chance; g.rng.chance = () => false;
  g.throwItem(pot.id, m.x, m.y);
  g.rng.chance = chance;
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
    const k = dive(new Game(reg).newRun('kit-stack-' + s, 'alchemist'));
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
  assert.equal(g.s.pendingChoice?.kind, 'dawnstone', 'lifting it offers the endings (group 7)');
  assert.ok(g.choose(0), 'END HERE');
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

// ---------- uniques, relics and the Warden's phases ----------
const UNIQUES = reg.monsters.filter((d) => d.unique);
const RELICS = reg.items.filter((d) => d.relic);
const cheb2 = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
// Give the player an item and equip it if it is gear.
function wear(g, type, extra = {}) {
  const it = g.makeItem(type, extra);
  g.player.inv.push(it);
  const kind = g.idef(it).kind;
  const slot = SLOT_KINDS[kind]?.find((k) => !g.player.equip[k]) || SLOT_KINDS[kind]?.[0];
  if (slot) g.player.equip[slot] = it.id;
  g.afterMove();
  return it;
}

// Every unique and relic, checked one by one, so adding one never breaks the
// suite by count. The only count is a loose sanity bound (none, or far too many,
// means the registry is broken).
function checkLegends(reg, where = 'base') {
  const uniques = reg.monsters.filter((d) => d.unique), relics = reg.items.filter((d) => d.relic);
  assert.ok(uniques.length >= 1 && uniques.length <= 40, `${where}: ${uniques.length} uniques`);
  assert.ok(relics.length >= 1 && relics.length <= 60, `${where}: ${relics.length} relics`);
  for (const d of uniques) {
    assert.equal(d.freq, 0, `${d.id} never spawns by frequency`);
    assert.ok(Array.isArray(d.depth) && d.depth[0] >= 2 && d.depth[0] <= d.depth[1] && d.depth[1] <= 14, `${d.id} band ${d.depth}`);
    assert.ok(d.uniqueChance == null || (d.uniqueChance > 0 && d.uniqueChance <= 1), `${d.id} uniqueChance ${d.uniqueChance}`);
    assert.ok(typeof d.arrive === 'string' && d.arrive && d.omen && d.aura, `${d.id} has arrive/omen/aura`);
    assert.ok(reg.item[d.carries]?.relic, `${d.id} carries a relic`);
  }
  const carried = uniques.map((d) => d.carries);
  assert.equal(new Set(carried).size, carried.length, 'no two uniques carry the same relic');
  for (const d of relics) {
    assert.equal(d.freq ?? 0, 0, `${d.id} is never found by frequency`);
    assert.ok(Array.isArray(d.depth) && d.depth[0] >= 1 && d.depth[0] <= d.depth[1] && d.depth[1] <= MAX_DEPTH, `${d.id} depth ${d.depth}`);
    assert.ok(d.found && d.desc, `${d.id} has found and desc`);
    assert.ok(carried.includes(d.id) || d.vault > 0 || d.holy, `${d.id} can be found: a unique carries it, a vault holds it, or (holy) a reliquary does`);
  }
  assert.ok(relics.filter((d) => d.vault > 0).length >= 2, 'at least two relics turn up in vaults (as before the caps were loosened)');
}

test('uniques and relics: each has a band, a relic drop, an arrival message and an aura; no fixed count', () => {
  checkLegends(reg);
});

test('uniques and relics: a seventh unique with its own relic passes the same checks, spawns in its band, and drops its relic', () => {
  const extra = { name: 'fixture: a seventh unique', setup(api) {
    api.addItem({ id: 'r_fixture_tooth', kind: 'charm', relic: true, name: 'Fixture Tooth', glyph: '=', colour: '#fff4dc', depth: [2, 14], freq: 0,
      found: 'It is still sharp.', desc: 'A test relic.' });
    api.addMonster({ id: 'fixture_ratking', name: 'the Fixture King', glyph: 'R', colour: '#c4a484', hp: 30, atk: '1d6', acc: 65, dodge: 10, armour: 1, speed: 100, xp: 25,
      depth: [2, 4], unique: true, freq: 0, aura: '#ffcc88', omen: 'Squeaking, everywhere.', arrive: 'The Fixture King squeaks a challenge.',
      dies: 'squeals its last', carries: 'r_fixture_tooth', desc: 'A test unique.' });
  } };
  const r7 = buildRegistry(base, [...mods, extra]);
  assert.equal(r7.monsters.filter((d) => d.unique).length, UNIQUES.length + 1);
  checkLegends(r7, 'with a seventh unique');
  let met = 0;
  for (let s = 0; s < 6; s++) {
    const g = dive(new Game(r7).newRun(`seventh-${s}`));
    for (let depth = 2; depth <= 5; depth++) {
      g.enterLevel(depth);
      const m = g.s.monsters.find((q) => q.type === 'fixture_ratking');
      if (!m) continue;
      assert.ok(depth <= 4, `in its band, at ${depth}`);
      met++;
      g.s.items = [];
      g.damage(m, m.hp, 'melee', g.player);
      assert.ok(g.s.items.some((it) => it.type === 'r_fixture_tooth'), 'drops its relic');
    }
  }
  assert.equal(met, 6, 'turns up once in every run');
});

test('uniques: each appears at most once a run, inside its band, and never again once slain', () => {
  const seenAt = {};
  for (let s = 0; s < 30; s++) {
    const g = dive(new Game(reg).newRun(`uniq-${s}`));
    const count = {};
    for (let depth = 2; depth < MAX_DEPTH; depth++) {
      g.enterLevel(depth);
      for (const m of g.s.monsters) {
        const d = g.mdef(m);
        if (!d.unique) continue;
        count[m.type] = (count[m.type] || 0) + 1;
        assert.ok(depth >= d.depth[0] && depth <= d.depth[1], `${m.type} at depth ${depth}`);
        (seenAt[m.type] ||= new Set()).add(depth);
        // Kill it: it must not come back even if we replay its band.
        g.damage(m, m.hp, 'melee', g.player);
      }
    }
    for (const d of UNIQUES) assert.ok((count[d.id] || 0) <= 1, `${d.id} spawned ${count[d.id]} times`);
    assert.ok(Object.keys(count).length >= UNIQUES.length - 1, `most uniques turn up (${Object.keys(count)})`);
    for (const d of UNIQUES) if (count[d.id]) assert.ok(g.legend().slain[d.id] != null, `${d.id} recorded as slain`);
    for (let depth = 4; depth < MAX_DEPTH; depth++) { g.enterLevel(depth); assert.ok(!g.s.monsters.some((m) => g.mdef(m).unique), 'slain uniques stay dead'); }
  }
  // Spread over their bands, not always on the first depth.
  for (const d of UNIQUES) assert.ok(seenAt[d.id]?.size >= 2, `${d.id} turns up on more than one depth of its band`);
  // Deterministic: same seed, same uniques in the same places.
  const place = (seed) => { const g = dive(new Game(reg).newRun(seed)); const out = []; for (let d = 2; d < MAX_DEPTH; d++) { g.enterLevel(d); for (const m of g.s.monsters) if (g.mdef(m).unique) out.push(`${d}:${m.type}@${m.x},${m.y}`); } return out.join(' '); };
  assert.equal(place('uniq-det'), place('uniq-det'));
});

test('uniques: arrival message, proper names, unique trait, and their relic drops', () => {
  const g = arena('uniq-arrive');
  const p = g.player;
  const m = g.spawn('grisk', p.x + 3, p.y, { asleep: true });
  g.afterMove();
  assert.ok(g.s.log.some((l) => l.text.startsWith('Grisk Lampjaw, chieftain')), 'arrival message');
  assert.ok(g.fx.some((e) => e.t === 'unique'), 'arrival effect');
  assert.ok(g.legend().seen.grisk);
  assert.equal(g.name(m, true), 'Grisk Lampjaw');
  const info = g.describeMonster(m);
  assert.ok(info.unique && info.traits[0] === 'unique', 'marked unique for the UI');
  // Seen again later: the ordinary "You see" line, not the arrival.
  const n = g.s.log.length;
  m.x = p.x + 30; g.afterMove(); g.s.turn += 20; m.x = p.x + 3; g.afterMove();
  assert.ok(!g.s.log.slice(n).some((l) => l.text.startsWith('Grisk Lampjaw, chieftain')), 'arrival only once');
  // Every unique drops its relic.
  for (const d of UNIQUES) {
    const u = g.spawn(d.id, p.x + 2, p.y + 2, {});
    g.s.items = [];
    g.damage(u, u.hp, 'melee', p);
    assert.ok(g.s.items.some((it) => it.type === d.carries), `${d.id} drops ${d.carries}`);
    assert.equal(g.legend().slain[d.id], g.s.depth);
  }
  assert.ok(g.summary().uniques.length >= UNIQUES.length);
});

test('uniques: Grisk rallies fleeing goblins; his death breaks them', () => {
  const g = arena('grisk');
  const p = g.player;
  const grisk = g.spawn('grisk', p.x + 4, p.y, { hunting: true });
  const gob = g.spawn('goblin', p.x + 2, p.y + 2, { hunting: true });
  gob.hp = 1; // below its flee threshold
  g.afterMove();
  assert.equal(g.describeMonster(gob).state, 'fleeing');
  for (let i = 0; i < 6 && !gob.status.rallied; i++) g.monsterTurn(grisk);
  assert.ok(gob.status.rallied > 0, 'goblin rallied');
  assert.equal(g.describeMonster(gob).state, 'rallied');
  assert.ok(g.s.log.some((l) => /war-cry/.test(l.text)));
  g.damage(grisk, grisk.hp, 'melee', p);
  assert.ok(gob.status.afraid && !gob.status.rallied, 'warband loses its nerve');
});

test('uniques: Old Tollan\'s bell wakes the neighbourhood', () => {
  const g = arena('tollan');
  const p = g.player;
  const t = g.spawn('tollan', p.x + 3, p.y, { hunting: true });
  const sleepers = [g.spawn('rat', 22, 10, { asleep: true }), g.spawn('ogre', 46, 30, { asleep: true })];
  const distant = g.spawn('rat', 5, 5, { asleep: true });
  g.afterMove();
  g.monsterTurn(t);
  assert.ok(sleepers.every((m) => !m.asleep && m.hunting), 'everything wakes and hunts');
  assert.ok(distant.asleep, 'but not the far corners');
  assert.ok(g.fx.some((e) => e.t === 'toll'));
  assert.equal(t.tolls, 1);
  g.monsterTurn(t);
  assert.equal(t.tolls, 1, 'not every turn');
});

test('uniques: Mother Wick steals oil, flees with it, and gives it back with interest', () => {
  const g = arena('wick');
  const p = g.player;
  p.oil = 1000;
  const w = g.spawn('motherwick', p.x + 1, p.y, { hunting: true });
  g.afterMove();
  let tries = 0;
  while (!w.stolen && tries++ < 60) { p.hp = p.maxHp; g.attack(w, p); }
  assert.ok(w.stolen > 0 && p.oil === 1000 - w.stolen, 'oil stolen');
  const before = cheb2(w, p);
  g.monsterTurn(w);
  assert.ok(cheb2(w, p) >= before, 'she flees with it');
  g.s.items = [];
  g.damage(w, w.hp, 'melee', p);
  const oil = g.s.items.find((it) => it.type === 'oil');
  assert.ok(oil && oil.qty * 350 > w.stolen, 'oil back, and more');
  assert.ok(g.s.items.some((it) => it.type === 'r_wick'));
});

test('uniques: Sir Hollowglass reflects bolts and fireballs, not beams', () => {
  const g = arena('mirror');
  const p = g.player;
  p.maxHp = p.hp = 300;
  const k = g.spawn('hollowglass', p.x + 4, p.y, { asleep: true });
  const w = giveAllWands(g, 5);
  g.identify('w_sparks'); g.identify('w_lightning');
  const hp0 = p.hp;
  assert.ok(g.zapWand(w.w_sparks.id, k.x, k.y));
  assert.equal(k.hp, k.maxHp, 'the knight is untouched');
  assert.ok(p.hp < hp0, 'the bolt comes back at you');
  assert.ok(g.s.log.some((l) => /rebounds at you/.test(l.text)));
  assert.equal(w.w_sparks.charges, 4, 'the charge is still spent');
  assert.ok(g.zapWand(w.w_lightning.id, k.x, k.y));
  assert.ok(k.hp < k.maxHp, 'lightning beams pass through his guard');
  // An unknown slow wand reflected slows you, and identifies itself.
  assert.ok(g.zapWand(w.w_slow.id, k.x, k.y));
  assert.ok(p.status.slow && g.isKnown(w.w_slow));
  // Death by your own reflected bolt names the knight.
  p.hp = 1;
  g.zapWand(w.w_sparks.id, k.x, k.y);
  if (g.s.over) assert.equal(g.s.deathBy, 'Sir Hollowglass');
});

test('uniques: Velvetcap breeds spores that burst into poison', () => {
  const g = arena('velvet');
  const p = g.player;
  g.level.lit.fill(0);
  const v = g.spawn('velvetcap', p.x + 5, p.y, { hunting: true });
  g.afterMove();
  for (let i = 0; i < 30; i++) { p.hp = p.maxHp; g.s.turn++; g.monsterTurn(v); }
  const spores = g.s.monsters.filter((m) => m.type === 'sporeling');
  assert.ok(spores.length >= 1 && spores.length <= 4, `${spores.length} spores`);
  assert.ok(g.level.lit.some((x) => x) && g.level.tiles.includes(T.FUNGUS), 'glowcaps and their light sprout around her');
  const s = spores[0];
  g.s.monsters = [s];
  s.x = p.x + 1; s.y = p.y;
  const items = g.s.items.length;
  g.monsterTurn(s);
  assert.ok(s.hp <= 0 && p.status.poison, 'it burst and poisoned you');
  assert.equal(g.s.items.length, items, 'spores drop nothing');
});

test('relics: one of each per run; vaults sometimes hold one', () => {
  let found = 0;
  for (let s = 0; s < 40; s++) {
    const g = dive(new Game(reg).newRun(`vault-relic-${s}`));
    const made = {};
    for (let depth = 2; depth < MAX_DEPTH; depth++) {
      g.enterLevel(depth);
      for (const it of g.s.items) if (g.isRelic(it)) {
        assert.ok(!made[it.type], `${it.type} made twice`);
        made[it.type] = true;
        if (g.idef(it).vault) found++;
      }
    }
    assert.equal(g.rollRelic(5, (d) => made[d.id]), null, 'made relics are not rolled again');
  }
  assert.ok(found >= 5, `vault relics found: ${found}`);
  const g = dive(new Game(reg).newRun('relic-names'));
  const blade = g.makeItem('r_blade');
  assert.equal(g.aName(blade), 'the Hungering Blade');
  assert.equal(g.itemColour(blade), reg.item.r_blade.colour);
});

test('relics: Hungering Blade grows with kills, up to +5', () => {
  const g = arena('blade');
  const p = g.player;
  const b = wear(g, 'r_blade');
  const dmg0 = g.stats().dmgBonus;
  for (let i = 0; i < 8; i++) { const m = g.spawn('rat', p.x + 2, p.y, {}); g.damage(m, 99, 'melee', p); }
  assert.equal(b.ench, 1);
  assert.equal(g.stats().dmgBonus, dmg0 + 1);
  for (let i = 0; i < 60; i++) { const m = g.spawn('rat', p.x + 2, p.y, {}); g.damage(m, 99, 'melee', p); }
  assert.equal(b.ench, 5, 'capped');
  assert.equal(g.itemName(b), 'Hungering Blade +5');
});

test('relics: Drowned Bell scatters everything near, then hums', () => {
  const g = arena('bell');
  const p = g.player;
  const bell = wear(g, 'r_bell');
  const near = g.spawn('ogre', p.x + 2, p.y, { hunting: true });
  const far = g.spawn('rat', p.x + 11, p.y, { asleep: true });
  const close = g.spawn('rat', p.x - 1, p.y + 5, { asleep: true });
  const boss = g.spawn('warden', p.x - 3, p.y, {});
  assert.ok(g.useItem(bell.id));
  assert.ok(near.status.afraid > 0 && !boss.status.afraid, 'near things flee, the Warden does not');
  assert.ok(close.status.afraid && !close.asleep, 'sleepers nearby wake up scared');
  assert.ok(far.asleep && !far.status.afraid, 'things further off are left alone');
  assert.ok(p.inv.includes(bell), 'the bell is kept');
  assert.equal(g.itemName(bell), 'Drowned Bell (humming)');
  assert.equal(g.useItem(bell.id), false, 'no second ring while it hums');
  g.s.turn += 200;
  assert.equal(g.itemName(bell), 'Drowned Bell');
});

test('relics: wick, mirrorplate, wreath, lens, cloak and ember heart do their things', () => {
  // Queen's Wick: brighter, and oil lasts longer.
  let g = arena('wick2');
  const l0 = g.stats().light;
  wear(g, 'r_wick');
  assert.equal(g.stats().light, l0 + 1);
  let oil = g.player.oil;
  for (let i = 0; i < 100; i++) g.wait();
  assert.ok(oil - g.player.oil < 61 && oil - g.player.oil > 59, `burnt ${oil - g.player.oil}`);

  // Mirrorplate: throws ranged attacks back.
  g = arena('mplate');
  let p = g.player;
  wear(g, 'r_mirror');
  const sl = g.spawn('slinger', p.x + 4, p.y, { hunting: true });
  let back = 0;
  for (let i = 0; i < 60; i++) { sl.hp = sl.maxHp; p.hp = p.maxHp; g.shoot(sl, p, g.mdef(sl).ranged); if (sl.hp < sl.maxHp) back++; }
  assert.ok(back > 8 && back < 40, `deflected ${back}/60`);

  // Wreath of Heartmoss: no poison, fast healing on any tile of lasting light (lv.lit: a lit room, glowing moss, a relit lamp's ring).
  g = arena('wreath');
  p = g.player;
  wear(g, 'r_wreath');
  assert.equal(g.addStatus(p, 'poison', 5), false);
  assert.ok(!p.status.poison);
  const onMoss = g.stats().regen;
  g.level.lit[idx(g.level, p.x, p.y)] = 0;
  assert.ok(Math.abs(onMoss - 3 * g.stats().regen) < 1e-9, 'triple regen on lit tiles');

  // Ninefold Lens: see through closed doors within the lantern's light.
  g = arena('lens');
  p = g.player;
  const lv = g.level;
  lv.lit.fill(0);
  for (let y = 1; y < lv.h - 1; y++) lv.tiles[idx(lv, p.x + 2, y)] = T.WALL;
  lv.tiles[idx(lv, p.x + 2, p.y)] = T.DOOR;
  g.afterMove();
  assert.ok(!g.vis[idx(lv, p.x + 3, p.y)], 'a door blocks sight');
  wear(g, 'r_lens');
  assert.ok(g.vis[idx(lv, p.x + 3, p.y)], 'the lens sees past it');
  g.toggleLantern();
  assert.ok(!g.vis[idx(lv, p.x + 3, p.y)], 'only while the lantern is lit');

  // Gloamcloak: unseen while shuttered, unless adjacent.
  g = arena('cloak');
  p = g.player;
  g.level.lit.fill(0);
  wear(g, 'r_cloak');
  const ogre = g.spawn('ogre', p.x + 3, p.y, {});
  g.toggleLantern();
  assert.ok(g.stats().unseen);
  g.monsterTurn(ogre);
  assert.ok(!ogre.hunting, 'it does not notice you');
  g.toggleLantern();
  g.monsterTurn(ogre);
  assert.ok(ogre.hunting, 'open the lantern and it does');

  // Ember Heart: burnt oil heals you while hurt.
  g = arena('ember');
  p = g.player;
  wear(g, 'r_ember');
  p.hp = 5; p.bonus.regen = -10; // no ordinary healing
  g.wait(); g.wait(); g.wait(); g.wait();
  assert.equal(p.hp, 6, '1 health per 4 oil');
  const w = g.spawn('wisp', p.x + 1, p.y, {});
  const hp = p.hp, oil0 = p.oil;
  for (let i = 0; i < 80 && p.oil === oil0; i++) { p.hp = hp; g.attack(w, p); }
  assert.ok(p.oil < oil0 && p.hp > hp, 'a wisp\'s drink heals a little');
});

test('warden: three phases, darkness then chains, then dawn on victory', () => {
  const g = dive(new Game(reg).newRun('warden-phases'));
  g.enterLevel(MAX_DEPTH);
  const lv = g.level, p = g.player;
  const w = g.s.monsters.find((m) => m.type === 'warden');
  assert.ok(lv.lit.some((v) => v), 'the hall starts lit');
  g.damage(w, Math.ceil(w.maxHp * 0.35), 'melee', p);
  assert.equal(w.phase, 1);
  assert.ok(!lv.lit.some((v) => v), 'phase 2: the moss light goes out');
  assert.ok(g.fx.some((e) => e.t === 'phase' && e.kind === 'darken'));
  const shades = g.s.monsters.filter((m) => m.type === 'shade').length;
  g.damage(w, Math.ceil(w.maxHp * 0.34), 'melee', p);
  assert.equal(w.phase, 2);
  assert.ok(w.lashing && g.s.monsters.filter((m) => m.type === 'shade').length > shades, 'phase 3: chains and shades');
  assert.ok(g.fx.some((e) => e.t === 'phase' && e.kind === 'chains'));
  // Phases never repeat.
  g.damage(w, 1, 'melee', p);
  assert.equal(w.phase, 2);
  // Chain lashes from range bind you.
  g.s.monsters = [w];
  w.x = p.x + 4; w.y = p.y; lv.tiles[idx(lv, p.x + 1, p.y)] = T.FLOOR; lv.tiles[idx(lv, p.x + 2, p.y)] = T.FLOOR; lv.tiles[idx(lv, p.x + 3, p.y)] = T.FLOOR; lv.tiles[idx(lv, w.x, w.y)] = T.FLOOR;
  g.afterMove();
  let lashed = false;
  for (let i = 0; i < 40 && !lashed; i++) { p.hp = p.maxHp; w.x = p.x + 4; w.y = p.y; g.monsterTurn(w); lashed = g.s.log.slice(-3).some((l) => /burning chain/.test(l.text)); }
  assert.ok(lashed, 'chain lash');
  // Kill it, lift the Dawnstone: light floods back.
  g.fx.length = 0;
  g.damage(w, w.hp, 'melee', p);
  const stone = g.s.items.find((it) => it.type === 'dawnstone');
  p.x = stone.x; p.y = stone.y;
  g.autoPickup();
  assert.ok(g.fx.some((e) => e.t === 'dawn'), 'the light floods back as you lift it');
  assert.ok(g.choose(0), 'END HERE (group 7: the stone offers a choice)');
  assert.ok(g.s.won && g.s.over);
  assert.ok(g.fx.some((e) => e.t === 'dawn') && g.fx.some((e) => e.t === 'win'));
  assert.ok(lv.lit[idx(lv, p.x, p.y)], 'the hall is lit again');
});

test('legends: save/load keeps uniques, phases and relic state, and continues identically', () => {
  for (let s = 0; s < 4; s++) {
    const g = dive(new Game(reg).newRun(`legend-save-${s}`));
    g.enterLevel([5, 7, 9, 12][s]);
    for (const id of ['r_blade', 'r_bell', 'r_ember']) wear(g, id);
    g.player.inv.find((it) => it.type === 'r_blade').fed = 4;
    const at = g.freeNear(g.player.x, g.player.y, 6);
    const w = g.spawn('warden', at.x, at.y, { asleep: true });
    g.damage(w, Math.ceil(w.maxHp * 0.4), 'melee', g.player);
    const r1 = new Rng(hashSeed(`legend-act-${s}`));
    for (let i = 0; i < 200 && !g.s.over; i++) randomAction(g, r1);
    const snap = JSON.stringify(g.toJSON());
    const g2 = new Game(reg, JSON.parse(snap));
    assert.equal(JSON.stringify(g2.toJSON()), snap);
    assert.deepEqual(g2.legend(), g.legend());
    const rA = new Rng(hashSeed(`legend-cont-${s}`)), rB = new Rng(hashSeed(`legend-cont-${s}`));
    for (let i = 0; i < 400; i++) assert.deepEqual(randomAction(g, rA), randomAction(g2, rB), `step ${i}`);
    assert.equal(JSON.stringify(g2.toJSON()), JSON.stringify(g.toJSON()), 'states diverged after load');
  }
  // An old save without legend state still loads and plays.
  const g = dive(new Game(reg).newRun('old-save'));
  const old = JSON.parse(JSON.stringify(g.toJSON()));
  delete old.legend;
  const g3 = new Game(reg, old);
  const r = new Rng(1);
  for (let i = 0; i < 100; i++) randomAction(g3, r);
  assert.ok(g3.legend().made);
});

test('legends: a mod can add its own unique and relic', () => {
  const mod = {
    name: 'mod unique',
    setup(api) {
      api.addItem({ id: 'r_tooth', kind: 'charm', relic: true, name: 'Ratking Tooth', glyph: '=', colour: '#fff', dmgBonus: 3, depth: [1, 15], freq: 0, desc: 'Bitey.' });
      api.addMonster({ id: 'ratking', name: 'the Rat King', glyph: 'R', colour: '#c4a484', hp: 20, atk: '1d6', acc: 60, dodge: 10, armour: 1, speed: 100, xp: 20,
        depth: [2, 2], freq: 5, unique: true, arrive: 'The Rat King squeaks a challenge.', omen: 'Squeaking, everywhere.', carries: 'r_tooth',
        escort: [{ id: 'rat', n: [2, 2] }] });
    },
  };
  const r2 = buildRegistry(base, [mod]);
  assert.equal(r2.monster.ratking.freq, 0, 'uniques never spawn by frequency');
  const g = dive(new Game(r2).newRun('ratking'));
  g.enterLevel(2);
  const k = g.s.monsters.find((m) => m.type === 'ratking');
  assert.ok(k, 'the mod unique is placed in its band');
  assert.ok(g.s.log.some((l) => l.text === 'Squeaking, everywhere.'), 'omen on arrival');
  assert.ok(g.s.monsters.filter((m) => m.type === 'rat' && cheb2(m, k) <= 3).length >= 2, 'with its escort');
  g.damage(k, k.hp, 'melee', g.player);
  const tooth = g.s.items.find((it) => it.type === 'r_tooth');
  assert.ok(tooth);
  g.player.x = tooth.x; g.player.y = tooth.y;
  g.autoPickup();
  assert.ok(g.legend().relics.r_tooth != null && g.s.log.some((l) => /^A relic: Ratking Tooth/.test(l.text)));
});

// ---------- characters: attributes, ancestries, callings ----------
const TENS = { might: 10, agility: 10, wits: 10, grit: 10 };

test('characters: build validation rejects impossible spends and unknown ids', () => {
  const ok = validateBuild(reg, { ancestry: 'mirefolk', calling: 'sellsword', attr: { might: 12, agility: 11, wits: 8, grit: 9 }, name: '  Odo  ' });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.name, 'Odo');
  assert.deepEqual(ok.base, { might: 12, agility: 11, wits: 8, grit: 9 });
  assert.deepEqual(ok.attr, { might: 13, agility: 10, wits: 7, grit: 10 }, 'mirefolk mods applied');
  assert.equal(buildCost(TENS), ATTR_POINTS, 'ten in everything costs exactly the pool');
  // Too many points, out of range, not whole numbers, missing: all fall back to tens.
  for (const attr of [{ might: 15, agility: 15, wits: 8, grit: 8 }, { might: 16, agility: 8, wits: 8, grit: 8 }, { might: 7, agility: 12, wits: 10, grit: 10 },
    { might: 10.5, agility: 10, wits: 10, grit: 9 }, { might: 10, agility: 10, wits: 10 }, 'lots']) {
    const v = validateBuild(reg, { ancestry: 'mirefolk', attr });
    assert.ok(v.errors.length, 'rejected ' + JSON.stringify(attr));
    assert.deepEqual(v.base, TENS);
  }
  // Wickfolk have one extra point; others don't.
  const nine = { might: 11, agility: 10, wits: 10, grit: 10 };
  assert.deepEqual(validateBuild(reg, { ancestry: 'wickfolk', attr: nine }).errors, []);
  assert.ok(validateBuild(reg, { ancestry: 'gloamling', attr: nine }).errors.length);
  assert.equal(attrPool(reg, 'wickfolk'), ATTR_POINTS + 1);
  // Unknown ancestry and calling fall back to the first of each.
  const bad = validateBuild(reg, { ancestry: 'elf', calling: 'wizard' }, 'seed-x');
  assert.equal(bad.errors.length, 2);
  assert.equal(bad.ancestry, reg.ancestries[0].id);
  assert.equal(bad.calling, 'wanderer');
  assert.equal(bad.name, defaultName('seed-x'), 'name from the seed');
  // The engine applies the fallback too.
  const g = new Game(reg).newRun('cheat', { ancestry: 'gloamling', attr: { might: 15, agility: 15, wits: 15, grit: 15 } });
  assert.deepEqual(g.player.attr, { might: 9, agility: 12, wits: 10, grit: 9 }, 'tens plus gloamling mods');
  // Every calling's suggested spread is legal for every ancestry, and recommendedAttr spends the whole pool.
  for (const c of reg.callings) for (const a of reg.ancestries) {
    const attr = recommendedAttr(reg, c.id, a.id);
    assert.deepEqual(validateBuild(reg, { ancestry: a.id, calling: c.id, attr }).errors, [], `${a.id} ${c.id}`);
    assert.equal(buildCost(attr), attrPool(reg, a.id), `${a.id} ${c.id} spends every point`);
  }
});

test('characters: a baseline build plays exactly like the old Wanderer', () => {
  const A = attrEffects(TENS);
  for (const k of ['dmg', 'throwDmg', 'throwRange', 'acc', 'dodge', 'oilSave', 'wandSave', 'identify', 'trapSense', 'hp', 'levelHp']) assert.equal(A[k], 0, k);
  for (const k of ['xp', 'regen', 'poison']) assert.equal(A[k], 1, k);
  const g = new Game(reg).newRun('base');
  assert.deepEqual(g.player.attr, TENS);
  assert.equal(g.s.ancestry, 'wickfolk');
  const st = g.stats();
  assert.equal(g.player.maxHp, 30);
  assert.equal(st.acc, 60 + 15, 'dagger accuracy only');
  assert.equal(st.dodge, 10);
  assert.equal(st.ac, 2);
  assert.equal(st.dmgBonus, 0);
  assert.equal(st.light, 5);
  assert.equal(st.regen, 1);
  assert.equal(st.oilSave, 0);
  assert.equal(g.throwRange(), 8);
  // A full build with tens in everything is the same run as the plain call, move for move.
  const g2 = new Game(reg).newRun('base', { ancestry: 'wickfolk', calling: 'wanderer', attr: { ...TENS }, name: g.player.name });
  assert.equal(JSON.stringify(g2.toJSON()), JSON.stringify(g.toJSON()));
  const r1 = new Rng(hashSeed('b1')), r2 = new Rng(hashSeed('b1'));
  for (let i = 0; i < 400; i++) { randomAction(g, r1); randomAction(g2, r2); }
  assert.equal(JSON.stringify(g2.toJSON()), JSON.stringify(g.toJSON()));
  // Level-ups still give 3 health.
  const g3 = new Game(reg).newRun('base-lv');
  g3.gainXp(g3.xpForLevel(2));
  assert.equal(g3.player.maxHp, 33);
});

test('characters: attributes and ancestry mods change the numbers', () => {
  const strong = new Game(reg).newRun('s', { ancestry: 'mirefolk', attr: { might: 15, agility: 8, wits: 8, grit: 8 } });
  assert.equal(strong.player.attr.might, 16);
  assert.equal(strong.stats().dmgBonus, 3, 'might 16: +3 damage');
  assert.equal(strong.throwRange(), 10);
  assert.equal(strong.stats().acc, 75 - 6, 'agility 7: -6 accuracy');
  assert.equal(strong.player.maxHp, 30 - 2, 'grit 9: -2 health');
  const quick = new Game(reg).newRun('q', { ancestry: 'gloamling', attr: { ...TENS } });
  assert.deepEqual(quick.player.attr, { might: 9, agility: 12, wits: 10, grit: 9 });
  assert.equal(quick.stats().acc, 79);
  assert.equal(quick.stats().dodge, 14);
  assert.equal(quick.stats().dmgBonus, 0, 'might 9 costs no damage');
  assert.equal(quick.player.maxHp, 28);
  assert.ok(Math.abs(quick.stats().oilSave) < 1e-9);
  // Wits: kill experience.
  const wise = new Game(reg).newRun('w', { ancestry: 'gloamling', attr: { might: 8, agility: 8, wits: 15, grit: 8 } });
  const rat = wise.spawn('rat', wise.player.x + 1, wise.player.y);
  const xp0 = wise.player.xp;
  wise.damage(rat, 999, 'melee', wise.player);
  assert.equal(wise.player.xp - xp0, Math.round(reg.monster.rat.xp * 1.15));
  // Attribute perks raise an attribute, and Grit's health follows.
  const g = new Game(reg).newRun('perk');
  g.grantPerk('a_grit');
  assert.equal(g.player.attr.grit, 12);
  assert.equal(g.player.maxHp, 34);
  g.grantPerk('a_might');
  assert.equal(g.stats().dmgBonus, 1);
  assert.ok(reg.perks.filter((k) => k.attr).length === 4);
});

test('characters: ancestry traits work', () => {
  // Mirefolk: poison wears off twice as fast (Grit 11 shaves a little more).
  const mire = new Game(reg).newRun('t1', { ancestry: 'mirefolk' });
  mire.addStatus(mire.player, 'poison', 10);
  assert.equal(mire.player.status.poison, 5);
  const plain = new Game(reg).newRun('t1b');
  plain.addStatus(plain.player, 'poison', 10);
  assert.equal(plain.player.status.poison, 10);
  // Cinderkin: half damage from fire and burning.
  const cinder = new Game(reg).newRun('t2', { ancestry: 'cinderkin' });
  const hp = cinder.player.hp;
  cinder.damage(cinder.player, 10, 'fire', null);
  assert.equal(cinder.player.hp, hp - 5);
  cinder.damage(cinder.player, 10, 'melee', null);
  assert.equal(cinder.player.hp, hp - 15, 'other damage in full');
  // Gloamling: sees further in the dark, but monsters still only notice it close by.
  const gl = new Game(reg).newRun('t3', { ancestry: 'gloamling' });
  gl.toggleLantern();
  assert.equal(gl.stats().light, 2.5);
  assert.equal(gl.stats().lit, false);
  const pl = new Game(reg).newRun('t3');
  pl.toggleLantern();
  assert.equal(pl.stats().light, 1.5);
  // Mothkin: more oil from a flask.
  const moth = new Game(reg).newRun('t4', { ancestry: 'mothkin' });
  moth.player.oil = 100;
  const flask = moth.player.inv.find((it) => it.type === 'oil');
  moth.useItem(flask.id);
  assert.ok(moth.player.oil > 100 + OIL_FLASK * 1.4, 'half again as much oil');
  // A mod can add an ancestry with its own trait and setup.
  const r2 = buildRegistry(base, [{ name: 'a', setup(api) {
    api.addAncestry({ id: 'stoneborn', name: 'Stoneborn', mods: { grit: 3, agility: -3 }, trait: { name: 'Heavy', desc: '', resist: { melee: 0.25 } }, setup(g) { g.player.bonus.ac += 1; } });
    api.addCalling({ id: 'digger', name: 'Digger', attr: { might: 11, agility: 9, wits: 10, grit: 10 }, desc: 'A pick.', setup(g, give) { g.player.equip.weapon = give('mace').id; } });
    api.addKit({ id: 'oldkit', name: 'Old kit', desc: '', setup(g, give) { give('oil'); } });
  } }]);
  const sb = new Game(r2).newRun('mod', { ancestry: 'stoneborn', calling: 'digger', attr: { might: 11, agility: 9, wits: 10, grit: 10 } });
  assert.equal(sb.player.attr.grit, 13);
  assert.equal(sb.stats().ac, 1);
  assert.equal(sb.equipped('weapon').type, 'mace');
  assert.ok(r2.kits.some((k) => k.id === 'oldkit') && r2.calling.oldkit, 'addKit still works');
});

test('characters: newRun(seed, callingId) still works; saves keep the character', () => {
  const vet = new Game(reg).newRun('compat', 'veteran');
  assert.equal(vet.s.kit, 'veteran');
  assert.equal(vet.player.level, 2); // the sweep (B2): level 2 with one perk
  assert.deepEqual(vet.player.attr, TENS);
  assert.equal(new Game(reg).newRun('compat', 'no-such-calling').s.kit, 'wanderer');
  assert.equal(new Game(reg).newRun('compat').player.name, defaultName('compat'));
  // Round trip.
  const g = new Game(reg).newRun('rt', { ancestry: 'gloamling', calling: 'wanderer', attr: { might: 8, agility: 14, wits: 9, grit: 9 }, name: 'Fenna' });
  const r = new Rng(hashSeed('rt'));
  for (let i = 0; i < 300 && !g.s.over; i++) randomAction(g, r);
  const snap = JSON.stringify(g.toJSON());
  const back = new Game(reg, JSON.parse(snap));
  assert.deepEqual(back.player.attr, g.player.attr);
  assert.equal(back.player.name, 'Fenna');
  assert.equal(back.s.ancestry, 'gloamling');
  assert.deepEqual(back.stats(), g.stats());
  assert.equal(back.s.v, SAVE_VERSION);
  assert.equal(back.summary().name, 'Fenna');
  assert.equal(back.summary().ancestry, 'gloamling');
  // Saves from before the town (versions 1 and 2) are refused; the UI drops them.
  for (const v of [1, 2]) {
    const old = JSON.parse(snap); old.v = v;
    assert.throws(() => new Game(reg, old), /Save version/);
  }
});

// ---------------------------------------------------------------------------
// The town, shops, recall and kept levels.
const tileHere = (g) => g.level.tiles[idx(g.level, g.player.x, g.player.y)];
const seenCount = (lv) => lv.seen.reduce((a, b) => a + b, 0);
// Stand in a shop's doorway (as if you had walked there) and open it.
function enterShop(g, id) {
  const door = g.level.shops.find((s) => s.id === id);
  g.player.x = door.x; g.player.y = door.y;
  assert.ok(g.interact(), `opened ${id}`);
  assert.equal(g.s.shop, id);
}

test('town: lit, known, every tile reachable, shops have doors, no hostiles', () => {
  for (let s = 0; s < 30; s++) {
    const g = new Game(reg).newRun(`town-${s}`);
    const lv = g.level;
    assert.equal(g.s.depth, 0);
    assert.equal(lv.kind, 'town');
    assert.equal(g.s.stats.deepest, 1, 'the town does not count as a depth');
    assert.ok(g.player.gold > 0, 'starting gold');
    const d = distanceMap(lv, g.player.x, g.player.y);
    for (let i = 0; i < lv.tiles.length; i++) {
      if (walkable(lv.tiles[i])) { assert.ok(d[i] >= 0, `town tile ${i} cut off (town-${s})`); assert.ok(lv.lit[i] && lv.seen[i], 'town is lit and known'); }
    }
    assert.equal(lv.tiles[idx(lv, lv.stairs.x, lv.stairs.y)], T.STAIRS);
    for (const shop of reg.shops) {
      if (shop.stall) continue; // a district stall stands only once the register opens it (tools/test-stalls.mjs)
      const door = lv.shops.find((x) => x.id === shop.id);
      assert.ok(door && lv.tiles[idx(lv, door.x, door.y)] === T.SHOP && d[idx(lv, door.x, door.y)] > 0, `${shop.id} has a reachable door`);
    }
    assert.ok(g.s.monsters.length >= 3 && g.s.monsters.every((m) => g.mdef(m).townsfolk), 'only townsfolk in town');
    assert.equal(g.threats().length, 0);
    assert.equal(g.s.level.traps.length, 0);
    // A long wait in town: nothing wanders in, nobody gets hurt.
    for (let i = 0; i < 600; i++) g.wait();
    assert.ok(g.s.monsters.every((m) => g.mdef(m).townsfolk) && g.player.hp === g.player.maxHp, 'town stays safe');
    checkInvariants(g);
  }
  // Walking into a townsperson swaps places.
  const g = new Game(reg).newRun('town-swap');
  const m = g.s.monsters[0], p = g.player;
  p.x = m.x - 1; p.y = m.y;
  if (walkable(tileHere(g)) && !g.monsterAt(p.x, p.y)) {
    const hp = m.hp;
    g.move(1, 0);
    assert.equal(m.hp, hp, 'not attacked');
    assert.ok(p.x === m.x + 1 || p.x === m.x || m.x === p.x - 1);
  }
});

test('stairs: < and > keep levels as you left them; arrival positions', () => {
  for (let s = 0; s < 10; s++) {
    const g = new Game(reg).newRun(`stairs-${s}`);
    const town = g.level;
    // Town: arriving by '>' from the town puts you on depth 1's up-stairs.
    g.player.x = town.stairs.x; g.player.y = town.stairs.y;
    assert.ok(g.descend());
    assert.equal(g.s.depth, 1);
    assert.equal(tileHere(g), T.UPSTAIRS, 'arrive on the up-stairs');
    const lv1 = g.level, p = g.player;
    g.s.wanderers = 1e9;
    // Explore a bit, kill something, drop something.
    for (let i = 0; i < 60; i++) if (g.exploreStep()) break;
    const at = g.freeNear(p.x, p.y, 2);
    const rat = g.spawn('rat', at.x, at.y, {});
    g.damage(rat, 99, 'melee', p);
    const dagger = p.inv.find((it) => it.type === 'dagger');
    assert.ok(g.drop(dagger.id));
    const where = { x: p.x, y: p.y };
    // Back to the up-stairs and up.
    for (let i = 0; i < 400 && tileHere(g) !== T.UPSTAIRS; i++) if (g.travelStep(lv1.start.x, lv1.start.y)) break;
    if (tileHere(g) !== T.UPSTAIRS) { g.player.x = lv1.start.x; g.player.y = lv1.start.y; } // a monster in the way
    assert.equal(tileHere(g), T.UPSTAIRS);
    g.afterMove();
    const seen = seenCount(lv1), ids = g.s.monsters.filter((m) => m.hp > 0).map((m) => m.id).sort();
    assert.ok(g.ascend());
    assert.equal(g.s.depth, 0);
    assert.equal(tileHere(g), T.STAIRS, 'arrive in town on the stairs down');
    assert.ok(g.s.levels[1], 'depth 1 is kept');
    assert.equal(g.ascend(), false, 'no way further up');
    assert.ok(g.descend());
    const back = g.level;
    assert.equal(g.s.depth, 1);
    assert.equal(tileHere(g), T.UPSTAIRS);
    assert.equal(seenCount(back), seen, 'explored tiles remembered');
    assert.equal(JSON.stringify(back.tiles), JSON.stringify(lv1.tiles), 'same map');
    assert.ok(!g.s.monsters.some((m) => m.id === rat.id), 'the dead rat stays dead');
    assert.ok(g.s.items.some((it) => it.id === dagger.id && it.x === where.x && it.y === where.y), 'the dropped dagger is still there');
    assert.deepEqual(g.s.monsters.map((m) => m.id).sort(), ids, 'the same monsters (no time passed)');
    // Down to depth 2 and back up: you arrive on depth 1's stairs down.
    p.x = back.stairs.x; p.y = back.stairs.y;
    assert.ok(g.descend());
    assert.equal(g.s.depth, 2);
    assert.equal(tileHere(g), T.UPSTAIRS);
    assert.ok(g.ascend());
    assert.equal(g.s.depth, 1);
    assert.deepEqual([p.x, p.y], [back.stairs.x, back.stairs.y], 'arrive on the stairs down');
    checkInvariants(g);
  }
});

test('kept levels: wanderers move in while you are away (the sweep: up to 4 + depth/2, src/revisit.js)', () => {
  let more = 0;
  for (let s = 0; s < 10; s++) {
    const g = dive(new Game(reg).newRun(`movein-${s}`));
    const n = g.s.monsters.length, cap = restockCap(g.s.depth);
    g.ascend();
    for (let i = 0; i < 1500; i++) g.wait();
    g.descend();
    const added = g.s.monsters.length - n;
    assert.ok(added >= 0 && added <= cap, `${added} moved in (at most ${cap})`);
    more += added;
    checkInvariants(g);
  }
  assert.ok(more >= 10, 'long absences bring new monsters');
  // Under noRevisit (the sim's --no-revisit), the old rule: at most 3.
  for (let s = 0; s < 4; s++) {
    const g = dive(new Game(reg).newRun(`movein-${s}`));
    g.noRevisit = true;
    const n = g.s.monsters.length;
    g.ascend();
    for (let i = 0; i < 1500; i++) g.wait();
    g.descend();
    assert.ok(g.s.monsters.length - n <= 3);
  }
});

test('shops: buying and selling move gold and items; no gold, no sale', () => {
  const g = new Game(reg).newRun('shop');
  const p = g.player;
  assert.equal(g.buy('general', g.shopStock('general')[0].id), false, 'must be in the shop');
  enterShop(g, 'general');
  const heal = g.shopStock('general').find((it) => it.type === 'p_heal');
  p.gold = 200;
  const price = g.buyPrice(heal, 'general'), gold = p.gold, n = heal.qty;
  const had = p.inv.find((it) => it.type === 'p_heal')?.qty || 0;
  assert.ok(price > 0 && price <= gold);
  assert.ok(g.buy('general', heal.id));
  assert.equal(p.gold, gold - price);
  assert.equal(p.inv.find((it) => it.type === 'p_heal').qty, had + 1);
  assert.equal(heal.qty, n - 1, 'stock goes down');
  // Recall bought in a shop is identified.
  const rec = g.shopStock('general').find((it) => it.type === 's_recall');
  p.gold = 1000;
  assert.ok(g.buy('general', rec.id));
  assert.ok(g.isKnown(p.inv.find((it) => it.type === 's_recall')), 'bought scrolls are labelled');
  // No gold: no sale, nothing changes.
  p.gold = 0;
  const before = JSON.stringify(p.inv);
  assert.equal(g.buy('general', heal.id), false);
  assert.equal(JSON.stringify(p.inv), before);
  assert.equal(p.gold, 0);
  // Sell the spare dagger to the smith: gold up, item onto the shelf.
  enterShop(g, 'smith');
  const dagger = p.inv.find((it) => it.type === 'dagger');
  assert.ok(g.isEquipped(dagger));
  const offer = g.sellPrice(dagger, 'smith');
  assert.ok(offer > 0 && offer < g.itemValue(dagger), 'sells for less than it is worth');
  assert.ok(g.sell('smith', dagger.id));
  assert.equal(p.gold, offer);
  assert.ok(!p.inv.includes(dagger) && !g.isEquipped(dagger), 'gone, and unequipped');
  assert.ok(g.shopStock('smith').includes(dagger), 'on the smith\'s shelf');
  assert.ok(g.buyPrice(dagger, 'smith') > offer, 'buying back costs more');
  // The smith won't buy potions; the salvage exchange buys anything, for less.
  const pot = p.inv.find((it) => it.type === 'p_heal');
  assert.equal(g.sell('smith', pot.id), false);
  enterShop(g, 'salvage');
  assert.ok(g.sellPrice(pot, 'salvage') > 0);
  // Unknown potions all sell for the same small price.
  const unk = g.makeItem('p_haste'), unk2 = g.makeItem('p_sleep');
  assert.equal(g.sellPrice(unk, 'salvage'), g.sellPrice(unk2, 'salvage'));
  g.identify('p_haste');
  assert.ok(g.sellPrice(unk, 'salvage') > g.sellPrice(unk2, 'salvage'), 'identified sells for more');
  // Enchantment adds value.
  assert.ok(g.itemValue(g.makeItem('mace', { ench: 2 })) > g.itemValue(g.makeItem('mace')));
  assert.ok(g.itemValue(g.makeItem('mace', { ench: -1 })) < g.itemValue(g.makeItem('mace')));
  // Every item has a value.
  for (const d of reg.items) if (!['gold', 'quest'].includes(d.kind)) assert.ok(g.itemValue(g.makeItem(d.id)) > 0, `${d.id} has a value`);
  // Leaving: any turn spent elsewhere closes the shop.
  g.wait();
  assert.equal(g.s.shop, null);
});

test('shops: services cost gold and do their job; stock restocks after a trip', () => {
  const g = new Game(reg).newRun('services');
  const p = g.player;
  enterShop(g, 'chapel');
  p.hp = 3; g.addStatus(p, 'poison', 9);
  p.gold = 5;
  assert.equal(g.service('chapel', 'tend'), false, 'too poor');
  p.gold = 100;
  assert.ok(g.service('chapel', 'tend'));
  assert.ok(p.hp === p.maxHp && !p.status.poison && p.gold < 100);
  assert.equal(g.service('chapel', 'tend'), false, 'nothing to tend');
  enterShop(g, 'smith');
  const w = g.equipped('weapon'), e = w.ench || 0;
  p.gold = 1000;
  assert.ok(g.service('smith', 'hone'));
  assert.equal(w.ench, e + 1);
  enterShop(g, 'alchemist');
  p.inv.push(g.makeItem('p_haste'), g.makeItem('s_map'));
  const n = g.unknownKinds().length;
  const gold = p.gold;
  assert.ok(g.service('alchemist', 'identify'));
  assert.equal(p.gold, gold - 25 * n);
  assert.equal(g.unknownKinds().length, 0);
  enterShop(g, 'general');
  p.oil = 100;
  assert.ok(g.service('general', 'fill'));
  assert.equal(p.oil, p.maxOil);
  // Restock: buy the shelf bare, go down and come back.
  enterShop(g, 'general');
  p.gold = 1e6;
  const oil = g.shopStock('general').find((it) => it.type === 'oil');
  while (oil.qty > 0 && g.shopStock('general').includes(oil) && p.inv.length < INV_MAX) if (!g.buy('general', oil.id)) break;
  const smithIds = g.shopStock('smith').map((it) => it.id).join();
  g.player.x = g.level.stairs.x; g.player.y = g.level.stairs.y;
  g.descend(); g.ascend();
  assert.ok(g.shopStock('general').find((it) => it.type === 'oil').qty >= 8, 'oil restocked');
  assert.equal(g.s.town.trips, 1);
  for (let i = 0; i < 4; i++) { g.player.x = g.level.stairs.x; g.player.y = g.level.stairs.y; g.descend(); g.ascend(); }
  assert.notEqual(g.shopStock('smith').map((it) => it.id).join(), smithIds, 'the smith\'s shelf changes over time');
});

test('town: the lantern burns no oil in Emberwell, and does in the dungeon', () => {
  const g = new Game(reg).newRun('oil-town');
  const oil = g.player.oil;
  for (let i = 0; i < 20; i++) g.wait();
  assert.equal(g.player.oil, oil);
  g.player.x = g.level.stairs.x; g.player.y = g.level.stairs.y;
  g.descend();
  for (let i = 0; i < 20 && !g.s.over; i++) g.wait();
  assert.ok(g.player.oil < oil);
});

test('stash: put items in the chest at home and take them out again', () => {
  const g = new Game(reg).newRun('stash');
  const p = g.player;
  const it = p.inv.find((x) => x.type === 'p_heal');
  assert.equal(g.stashPut(it.id), false, 'only at home');
  enterShop(g, 'home');
  const qty = it.qty;
  assert.ok(g.stashPut(it.id));
  assert.ok(!p.inv.includes(it) && g.stash().includes(it));
  const extra = g.makeItem('p_heal', { qty: 2 });
  p.inv.push(extra);
  assert.ok(g.stashPut(extra.id));
  assert.equal(g.stash().length, 1, 'potions stack in the chest');
  assert.equal(g.stash()[0].qty, qty + 2);
  assert.ok(g.stashTake(it.id));
  assert.equal(p.inv.find((x) => x.type === 'p_heal').qty, qty + 2);
  assert.equal(g.stash().length, 0);
  // The chest holds 24 things.
  for (let i = 0; i < 30; i++) { const d = g.makeItem('dagger'); p.inv.push(d); g.stashPut(d.id); p.inv = p.inv.filter((x) => x !== d); }
  assert.equal(g.stash().length, 24);
  // Survives a trip down and a save.
  g.player.x = g.level.stairs.x; g.player.y = g.level.stairs.y;
  g.descend();
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(g2.stash().length, 24);
});

test('recall: home from the depths, then back down to the deepest kept level', () => {
  for (let s = 0; s < 4; s++) {
    const g = dive(new Game(reg).newRun(`recall-${s}`));
    g.enterLevel(2); g.enterLevel(3);
    g.s.monsters = []; g.s.wanderers = 1e9;
    const lv3 = g.level, p = g.player;
    const marker = g.makeItem('w_light', { x: p.x, y: p.y });
    g.s.items.push(marker);
    g.identify('s_recall');
    p.inv.push(g.makeItem('s_recall', { qty: 3 }));
    const scroll = () => p.inv.find((it) => it.type === 's_recall');
    assert.ok(g.useItem(scroll().id));
    assert.ok(g.s.recall >= 14 && g.s.recall <= 25);
    let n = 0;
    while (g.s.depth !== 0 && n < 40) { g.wait(); n++; }
    assert.equal(g.s.depth, 0, 'pulled home');
    assert.ok(n >= 14 && n <= 26, `after ${n} turns`);
    assert.ok(g.s.levels[3], 'depth 3 kept');
    // Read one and cancel it with another.
    assert.ok(g.useItem(scroll().id));
    assert.ok(g.s.recall);
    assert.ok(g.useItem(scroll().id));
    assert.equal(g.s.recall, null, 'cancelled');
    for (let i = 0; i < 30; i++) g.wait();
    assert.equal(g.s.depth, 0, 'stayed home');
    // Back down: the deepest level, as we left it.
    p.inv.push(g.makeItem('s_recall'));
    assert.ok(g.useItem(scroll().id));
    for (let i = 0; i < 30 && g.s.depth === 0; i++) g.wait();
    assert.equal(g.s.depth, 3, 'down to the deepest depth');
    // (Landing somewhere new can light up, and so reveal, a hidden trap: ignore trap squares.)
    const unTrapped = (lv) => { const t = Array.from(lv.tiles); for (const tr of lv.traps || []) t[tr.y * lv.w + tr.x] = 0; return JSON.stringify(t); };
    assert.equal(unTrapped(g.level), unTrapped(lv3));
    assert.ok(g.s.items.some((it) => it.id === marker.id), 'kept level');
    checkInvariants(g);
  }
  // It turns up in the dungeon now and then, and the general store sells it.
  assert.ok(reg.item.s_recall.freq > 0 && reg.shop.general.always.some((a) => a.id === 's_recall'));
});

test('save/load with several kept levels round-trips and continues identically', () => {
  for (let s = 0; s < 4; s++) {
    const g = dive(new Game(reg).newRun(`kept-save-${s}`));
    const r = new Rng(hashSeed(`kept-act-${s}`));
    for (let d = 2; d <= 5; d++) { for (let i = 0; i < 80 && !g.s.over; i++) randomAction(g, r); if (!g.s.over) g.enterLevel(d); }
    if (g.s.over) continue;
    g.player.x = g.level.start.x; g.player.y = g.level.start.y;
    g.ascend();
    assert.ok(Object.keys(g.s.levels).length >= 4, 'several kept levels');
    const snap = JSON.stringify(g.toJSON());
    const g2 = new Game(reg, JSON.parse(snap));
    assert.equal(JSON.stringify(g2.toJSON()), snap);
    const rA = new Rng(hashSeed(`kept-cont-${s}`)), rB = new Rng(hashSeed(`kept-cont-${s}`));
    for (let i = 0; i < 600; i++) assert.deepEqual(randomAction(g, rA), randomAction(g2, rB), `step ${i}`);
    assert.equal(JSON.stringify(g2.toJSON()), JSON.stringify(g.toJSON()), 'states diverged after load');
  }
  // Saves from before the town are refused (the UI starts over).
  const old = JSON.parse(JSON.stringify(new Game(reg).newRun('v1').toJSON()));
  old.v = 1;
  assert.throws(() => new Game(reg, old));
  // ...and so are saves from before wave 1 (version 3), wave 2 (version 4), wave 3 (version 5), surfaces (version 6), the lantern arts (version 7), the Inkdark (version 8) and the two ring slots (version 9).
  assert.equal(SAVE_VERSION, 15);
  for (const v of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]) { old.v = v; assert.throws(() => new Game(reg, old)); } // 10: before Magic and the Chapel; 11: before Long game II; 12: before district secrets; 13: before the Remnants; 14: before kept lamps
});

test('save size: all fifteen depths visited and fully mapped stays small', () => {
  const g = new Game(reg).newRun('save-size');
  const r = new Rng(hashSeed('save-size-act'));
  for (let d = 1; d <= MAX_DEPTH; d++) {
    g.enterLevel(d);
    g.revealMap();
    for (let i = 0; i < 40 && !g.s.over; i++) randomAction(g, r);
    if (g.s.over) { g.s.over = false; g.player.hp = g.player.maxHp; }
  }
  const json = JSON.stringify(g.toJSON());
  const kb = json.length / 1024;
  console.log(`     save with ${Object.keys(g.s.levels).length + 1} levels (town + 15 depths): ${kb.toFixed(1)} KB`);
  assert.ok(Object.keys(g.s.levels).length >= MAX_DEPTH, 'every level kept');
  assert.ok(kb < 400, `save is ${kb.toFixed(0)} KB`);
  const g2 = new Game(reg, JSON.parse(json));
  assert.equal(JSON.stringify(g2.toJSON()), json);
});

test('mods: addShop and item `shop` stock a new shop in town; buy/sell/enterTown events fire', () => {
  const events = [];
  const mod = {
    name: 'tinker',
    setup(api) {
      api.addItem({ id: 'lucky_pebble', kind: 'charm', name: 'lucky pebble', glyph: '=', colour: '#ccc', dodge: 2, depth: [1, 15], freq: 0, value: 77, shop: 'tinker', shopQty: 2, desc: 'Smooth.' });
      api.addShop({ id: 'tinker', name: 'The Tinker', keeper: 'Bram', glyph: '&', colour: '#9cf', greet: 'Clink.', sells: (d) => d.kind === 'wand', stock: 2, buyRate: 0.5 });
      api.addStock('tinker', 'oil', 3);
      api.on('buy', (g, it, price) => events.push(['buy', it.type, price]));
      api.on('sell', (g, it, price) => events.push(['sell', it.type, price]));
      api.on('enterTown', () => events.push(['town']));
      api.on('levelStart', (g, info) => events.push(['level', g.s.depth, info.revisit]));
    },
  };
  const r2 = buildRegistry(base, [mod]);
  const g = new Game(r2).newRun('tinker');
  assert.ok(g.level.shops.some((s) => s.id === 'tinker'), 'the new shop gets a plot');
  const stock = g.shopStock('tinker');
  // Standing gear (shopQty 2) is shelved as two pieces, each rolled on its own.
  const pebbles = stock.filter((it) => it.type === 'lucky_pebble');
  assert.ok(pebbles.length === 2 && pebbles.every((it) => it.qty === 1) && stock.some((it) => it.type === 'oil'));
  assert.equal(stock.filter((it) => r2.item[it.type].kind === 'wand').length, 2);
  enterShop(g, 'tinker');
  g.player.gold = 500;
  assert.ok(g.buy('tinker', stock.find((it) => it.type === 'lucky_pebble').id));
  const wand = g.makeItem('w_sparks', { charges: 6 }); g.player.inv.push(wand);
  assert.ok(g.sell('tinker', wand.id));
  assert.deepEqual(events.filter((e) => e[0] === 'buy'), [['buy', 'lucky_pebble', 77]]);
  assert.equal(events.filter((e) => e[0] === 'sell').length, 1);
  g.player.x = g.level.stairs.x; g.player.y = g.level.stairs.y;
  g.descend(); g.ascend();
  assert.deepEqual(events.filter((e) => e[0] !== 'buy' && e[0] !== 'sell'), [['level', 0, false], ['town'], ['level', 1, false], ['level', 0, true], ['town']]);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
