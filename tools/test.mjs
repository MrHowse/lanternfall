#!/usr/bin/env node
// Fast deterministic sanity tests. Run with: node tools/test.mjs
// Exits non-zero on the first failing test group (each group reports separately).
import assert from 'node:assert/strict';
import { Game, buildRegistry, MAX_DEPTH, INV_MAX, xpNeed, pluralName, WAND_MAX_CHARGES } from '../src/game.js';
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

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
