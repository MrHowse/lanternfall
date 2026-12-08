#!/usr/bin/env node
// Fast deterministic sanity tests. Run with: node tools/test.mjs
// Exits non-zero on the first failing test group (each group reports separately).
import assert from 'node:assert/strict';
import { Game, buildRegistry, MAX_DEPTH, INV_MAX, xpNeed, pluralName } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { T, walkable } from '../src/tiles.js';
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
    }
  }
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

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
