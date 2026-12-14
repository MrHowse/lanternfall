#!/usr/bin/env node
// Tests for landmarks: the twelve hand-drawn set pieces, their stamping, their
// handlers, and the props (barrels, braziers, levers, chandeliers).
// src/landmarks.js, src/data/landmarks.js, src/packs/landmarks.js.
// Run with: node tools/test-landmarks.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T, TILE, walkable } from '../src/tiles.js';
import { idx, generateLevel, distanceMap } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { DISTRICTS } from '../src/data/districts.js';
import { LANDMARKS, LANDMARK_LORE, KILN_POURS, LAIR_BAND, BARREL_BLAST, WORDS, STANDARD, BUCKET_LOADS, BELL_TURNS, LOCK_DRAIN_TURNS, THRONE_HOLD, CISTERN_TURNS, WINDOW_TURNS } from '../src/data/landmarks.js';
import { checkLandmark, placeLandmark, stampLandmark, compileLandmark } from '../src/landmarks.js';
import { makeRegistry } from './sim.mjs';
import { buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { landmarkArena } from './landmark-kit.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const def = (id) => reg.landmarks.find((d) => d.id === id);
// The cells of a landmark whose map char is `ch`.
const cellsOf = (g, ch) => {
  const lm = g.level.landmark, d = def(lm.id), out = [];
  d.map.forEach((row, y) => Array.from(row).forEach((c, x) => { if (c === ch) out.push([lm.x + x, lm.y + y]); }));
  return out;
};
const place = (g, x, y) => { g.player.x = x; g.player.y = y; g.lightDirty(); g.afterMove(); };
const quiet = (g, type, x, y, opts = {}) => { const m = g.spawn(type, x, y, { asleep: false, ...opts }); m.energy = 0; return m; };
const free = (g, x, y) => g.walkableAt(x, y) && !g.monsterAt(x, y);
// A free walkable cell next to (x, y).
const besideOf = (g, x, y) => {
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (free(g, x + dx, y + dy)) return [x + dx, y + dy];
  return null;
};

// ---------- the data ----------
test('twelve landmarks, two per district, every map rectangular with every char in its legend', () => {
  assert.equal(LANDMARKS.length, 12);
  for (const id of ['cellarways', 'chandlers', 'bellwater', 'wickworks', 'nave', 'rootward']) assert.equal(LANDMARKS.filter((d) => d.district === id).length, 2, id);
  for (const d of LANDMARKS) {
    assert.deepEqual(checkLandmark(d), [], d.id);
    const c = compileLandmark(d);
    assert.ok(c.w >= 7 && c.w <= 15 && c.h >= 5 && c.h <= 11, `${d.id} is ${c.w}x${c.h}`);
    for (const row of d.map) for (const ch of row) assert.ok(ch in STANDARD || ch in (d.legend || {}), `${d.id}: '${ch}'`);
    assert.ok(d.found && d.name && d.chance > 0 && d.chance <= 1, d.id);
    for (const ch of Object.keys(d.interact || {})) assert.ok(d.map.some((r) => r.includes(ch)), `${d.id} interact ${ch}`);
  }
  assert.equal(reg.landmarks.length, 12, 'the pack registers all twelve through api.addLandmark');
});

test('checkLandmark catches a ragged map, an unknown char and a sealed room', () => {
  assert.ok(checkLandmark({ id: 'x', name: 'X', district: 'nave', map: ['#####', '#..#', '#####'] }).some((p) => /wide/.test(p)));
  assert.ok(checkLandmark({ id: 'x', name: 'X', district: 'nave', map: ['#####', '#.Q.#', '##+##'] }).some((p) => /'Q'/.test(p)));
  assert.ok(checkLandmark({ id: 'x', name: 'X', district: 'nave', map: ['#####', '#...#', '#####'] }).some((p) => /no way in/.test(p)));
  assert.deepEqual(checkLandmark({ id: 'x', name: 'X', district: 'nave', map: ['#####', '#.Q.#', '##+##'], legend: { Q: { tile: 'FLOOR', prop: 'bell' } } }), []);
});

test('prop tiles are 31-34 with the right walk and sight', () => {
  assert.equal(T.BARREL, 31); assert.equal(T.BRAZIER, 32); assert.equal(T.LEVER, 33); assert.equal(T.CHANDELIER_FLOOR, 34);
  for (const t of [31, 32, 33]) { assert.equal(TILE[t].walk, false); assert.equal(TILE[t].see, true); }
  assert.equal(TILE[34].walk, true);
  assert.equal(TILE[31].glyph, 'ö'); // drawn as ö so it is not taken for a great cask (Θ); maps still use '0'
  assert.equal(TILE[32].glyph, 'ш'); assert.equal(TILE[33].glyph, '⌐');
});

// ---------- stamping ----------
test('200 seeds per district with forced placement: levels stay connected, stairs stay out', () => {
  let placed = 0, tried = 0;
  for (const dist of DISTRICTS.filter((d) => d.id !== 'hall' && d.id !== 'town')) {
    const defs = LANDMARKS.filter((d) => d.district === dist.id);
    if (!defs.length) continue;
    for (let s = 0; s < 200; s++) {
      const d = defs[s % defs.length], depth = dist.depths[0] + (s % (dist.depths[1] - dist.depths[0] + 1));
      const content = { ...reg, landmarks: [{ ...d, chance: 1 }], landmarksUsed: [] };
      const lv = generateLevel(new Rng(hashSeed(`lm-${dist.id}-${s}`)), depth, 15, content, dist);
      tried++;
      const dm = distanceMap(lv, lv.start.x, lv.start.y);
      for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i])) assert.ok(dm[i] >= 0, `stranded ${i % lv.w},${(i / lv.w) | 0} ${d.id} s${s}`);
      const lm = lv.landmark;
      if (!lm) { assert.equal(content.landmarksUsed.length, 0); continue; }
      placed++;
      assert.deepEqual(content.landmarksUsed, [d.id]);
      const inside = (p) => p && p.x >= lm.x && p.y >= lm.y && p.x < lm.x + lm.w && p.y < lm.y + lm.h;
      assert.ok(!inside(lv.stairs), `stairs inside ${d.id} s${s}`);
      assert.ok(!inside(lv.start), `start inside ${d.id} s${s}`);
      assert.equal(lv.specials.filter((r) => r.id === 'landmark').length, 1);
    }
  }
  console.log(`     placed ${placed} of ${tried}`);
  assert.ok(placed > tried * 0.5, 'most forced landmarks find a home');
});

test('a stamp that would break the level rolls back cleanly', () => {
  const dist = DISTRICTS.find((d) => d.id === 'chandlers');
  for (let s = 0; s < 20; s++) {
    const lv = generateLevel(new Rng(hashSeed(`rb-${s}`)), 4, 15, { ...reg, landmarks: [] }, dist);
    const tiles = lv.tiles.slice(), lit = lv.lit.slice(), specials = lv.specials.length;
    const r = placeLandmark(lv, new Rng(s), def('tallow_exchange'), { connected: () => false });
    assert.equal(r, null);
    assert.deepEqual(lv.tiles, tiles); assert.deepEqual(lv.lit, lit);
    assert.equal(lv.specials.length, specials); assert.ok(!lv.landmark);
  }
});

test('at most one landmark a level, each at most once a run, fresh each run', () => {
  const seenAll = new Set();
  for (let s = 0; s < 12; s++) {
    const g = new Game(reg).newRun(`once-${s}`);
    const ids = [];
    for (let d = 1; d <= 14; d++) {
      g.enterLevel(d);
      assert.ok(g.level.specials.filter((r) => r.id === 'landmark').length <= 1);
      if (g.level.landmark) { ids.push(g.level.landmark.id); seenAll.add(g.level.landmark.id); assert.equal(def(g.level.landmark.id).district, g.district().id); }
    }
    assert.equal(new Set(ids).size, ids.length, `a landmark twice in run ${s}: ${ids}`);
    assert.deepEqual(g.s.landmarksUsed.slice().sort(), ids.slice().sort());
    // Stamping with this run's list refuses what it has had.
    const lv = generateLevel(new Rng(1), 1, 15, { landmarks: ids.map((id) => ({ ...def(id), chance: 1 })), landmarksUsed: g.s.landmarksUsed.slice() }, DISTRICTS[1]);
    assert.ok(!lv.landmark || !ids.includes(lv.landmark.id));
  }
  assert.ok(seenAll.size >= 8, `most landmarks turn up somewhere (${seenAll.size})`);
  assert.equal(stampLandmark({ kind: 'hall' }, new Rng(1), 15, { id: 'hall' }, { landmarks: LANDMARKS }), null);
});

test('first sight logs the name and found text and lists it for the Shaft; it survives a save', () => {
  const g = landmarkArena(reg, 'great_kiln');
  const lm = g.level.landmark;
  assert.ok(lm.found, 'seen from the arena');
  assert.ok(g.s.log.some((e) => e.text.includes('The Great Kiln')));
  assert.ok(g.s.log.some((e) => e.text === def('great_kiln').found));
  assert.deepEqual(g.s.landmarks.map((q) => q.id), ['great_kiln']);
  const back = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(back.level.landmark.id, 'great_kiln');
  assert.deepEqual(back.s.landmarks, g.s.landmarks);
});

// ---------- the handlers ----------
test('the well bucket sends up to three things home, once', () => {
  const g = landmarkArena(reg, 'well_shaft');
  const [bx, by] = cellsOf(g, 'U')[0];
  const at = besideOf(g, bx, by);
  place(g, ...at);
  const p = g.player;
  for (const t of ['dagger', 'p_heal', 'oil', 'shortsword']) p.inv.push(g.makeItem(t));
  const n0 = p.inv.length, stash0 = g.s.town.stash.length;
  assert.ok(g.interact(), 'g beside the bucket');
  assert.equal(g.s.pendingChoice?.kind, 'lm-bucket');
  for (let k = 0; k < BUCKET_LOADS; k++) assert.ok(g.choose(0));
  assert.equal(g.s.pendingChoice, null, 'the bucket goes up when full');
  assert.equal(p.inv.length, n0 - BUCKET_LOADS);
  assert.equal(g.s.town.stash.length, stash0 + BUCKET_LOADS);
  assert.ok(g.s.log.some((e) => e.text.includes('arrive in your lodging')));
  g.move(bx - p.x, by - p.y);
  assert.equal(g.s.pendingChoice, null, 'one trip only');
});

test('the last cask gives a potion or vinegar', () => {
  let potions = 0, vinegar = 0;
  for (let s = 0; s < 16; s++) {
    const g = landmarkArena(reg, 'last_cask', `cask-${s}`);
    const [cx, cy] = cellsOf(g, 'c')[1];
    place(g, cx, cy + 1);
    const qty = () => g.player.inv.reduce((a, it) => a + it.qty, 0) + g.s.items.length;
    const n = qty();
    assert.ok(g.move(0, -1), 'walking into the cask draws a cup');
    if (g.player.status.confused) vinegar++;
    else { potions++; assert.equal(qty(), n + 1); }
    g.player.status = {};
    g.move(0, -1);
    assert.ok(g.s.log.some((e) => e.text === 'The tap coughs. The cask is dry.'));
  }
  assert.ok(potions > 0 && vinegar > 0, `${potions} potions, ${vinegar} vinegar`);
});

test('the drowned bell brings the whole level to look', () => {
  const g = landmarkArena(reg, 'drowned_belfry');
  const [bx, by] = cellsOf(g, 'b')[0];
  const ms = [quiet(g, 'rat', 3, 3, { asleep: true }), quiet(g, 'goblin', 60, 30, { asleep: true }), quiet(g, 'bat', 50, 4)];
  place(g, bx, by + 1);
  assert.ok(g.move(0, -1));
  for (const m of ms) {
    if (m.hp <= 0) continue;
    assert.equal(m.asleep, false);
    if (!m.hunting) { assert.equal(m.investigate.x, bx); assert.equal(m.investigate.y, by); assert.ok(m.investigate.t >= BELL_TURNS - 2); }
  }
  assert.ok(g.fx.some((f) => f.t === 'callout' && f.text === 'BONG'));
});

test('lock-gate three drains for 300 turns, shows the bed, then fills again', () => {
  const g = landmarkArena(reg, 'lock_gate');
  const lm = g.level.landmark, cells = lm.zones.lock;
  const [lx, ly] = cellsOf(g, '⌐')[0];
  place(g, lx, ly + 1);
  const v = g.level.version;
  assert.ok(g.move(0, -1));
  assert.ok(cells.every(([x, y]) => g.level.tiles[idx(g.level, x, y)] === T.FLOOR));
  assert.ok(g.level.version > v, 'walkability changed');
  const bed = g.s.items.filter((it) => cells.some(([x, y]) => it.x === x && it.y === y));
  assert.ok(bed.length >= 2 && bed.length <= 4, `${bed.length} things on the bed`);
  g.move(0, -1);
  assert.ok(g.s.log.some((e) => /still draining/.test(e.text)));
  g.player.hp = g.player.maxHp = 9999; g.s.monsters = [];
  g.s.turn += LOCK_DRAIN_TURNS; g.wait();
  assert.ok(cells.every(([x, y]) => g.level.tiles[idx(g.level, x, y)] === T.CANAL), 'filled again');
});

test('the great kiln melts two weapons into one, better and +1', () => {
  const g = landmarkArena(reg, 'great_kiln');
  const p = g.player;
  p.inv = []; p.equip.weapon = null;
  const dagger = g.makeItem('dagger', { ench: 0 }), mace = g.makeItem('mace', { ench: 2, affix: 'keen' });
  p.inv.push(dagger, mace); p.equip.weapon = dagger.id;
  const [kx, ky] = cellsOf(g, 'K')[0];
  place(g, kx, ky + 1);
  g.move(0, -1);
  assert.equal(g.s.pendingChoice?.kind, 'lm-kiln');
  assert.equal(g.s.pendingChoice.options.length, 1);
  assert.ok(g.choose(0));
  assert.equal(p.inv.length, 1);
  const w = p.inv[0];
  assert.equal(w.type, 'mace'); assert.equal(w.ench, 3); assert.equal(w.affix, 'keen');
  assert.equal(p.equip.weapon, w.id, 'still in your hand');
  // Nothing to melt: no choice.
  g.move(0, -1);
  assert.equal(g.s.pendingChoice, null);
});

test('the bellows gallery lever burns what is in the gallery, once', () => {
  const g = landmarkArena(reg, 'bellows_gallery');
  const lm = g.level.landmark;
  const [lx, ly] = cellsOf(g, '⌐')[0];
  const [vx, vy] = lm.zones.blast[5];
  const m = quiet(g, 'ogre', vx, vy); m.hp = m.maxHp = 200;
  place(g, lx, ly - 1);
  g.player.hp = g.player.maxHp = 500;
  assert.ok(g.move(0, 1));
  assert.ok(m.hp < 200, 'scorched');
  assert.ok(lm.state.spent);
  g.move(0, 1);
  assert.ok(g.s.log.some((e) => /one breath/.test(e.text)));
});

test('the window of first dawn shows the whole level after three turns in its light', () => {
  const g = landmarkArena(reg, 'first_dawn');
  const lv = g.level, lm = lv.landmark;
  g.s.monsters = [];
  const [zx, zy] = lm.zones.dawn[4];
  place(g, zx, zy);
  for (let k = 0; k < WINDOW_TURNS + 1; k++) g.wait();
  assert.ok(lm.state.dawn);
  for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] !== T.WALL) assert.ok(lv.seen[i], 'on your map (seen, or mapped for explore to walk)');
  assert.ok(g.s.log.some((e) => /lit as it was meant to be/.test(e.text)));
});

test('the root throne heals you fully and holds you ten turns', () => {
  const g = landmarkArena(reg, 'root_throne');
  const p = g.player;
  g.s.monsters = [];
  const [tx, ty] = cellsOf(g, 't')[0];
  place(g, tx, ty);
  p.hp = 3; p.status.poison = 5;
  const t0 = g.s.turn;
  assert.ok(g.interact());
  assert.equal(p.hp, p.maxHp);
  assert.ok(!p.status.poison);
  assert.ok(g.s.turn - t0 >= THRONE_HOLD, `held ${g.s.turn - t0} turns`);
  assert.ok(!p.status.asleep && !p.status.held, 'free again');
  assert.ok(g.s.log.some((e) => /roots let you go/.test(e.text)));
  g.interact();
  assert.ok(g.s.log.some((e) => /nothing left for you/.test(e.text)));
});

test('the old cistern floods the next room, puts out fire, and drains back', () => {
  const g = landmarkArena(reg, 'old_cistern');
  const lv = g.level, lm = lv.landmark;
  const [lx, ly] = cellsOf(g, '⌐')[0];
  const [rx, ry] = lm.zones.room[3];
  const m = quiet(g, 'goblin', rx, ry); m.hp = m.maxHp = 100; m.status.burning = 9;
  place(g, lx, ly + 1);
  assert.ok(g.move(0, -1));
  assert.ok(lm.zones.room.every(([x, y]) => lv.tiles[idx(lv, x, y)] === T.WATER));
  assert.ok(lm.zones.pool.every(([x, y]) => lv.tiles[idx(lv, x, y)] === T.FLOOR));
  assert.ok(!m.status.burning, 'the fire is out');
  g.s.monsters = []; g.player.hp = g.player.maxHp = 9999;
  g.s.turn += CISTERN_TURNS; g.wait();
  assert.ok(lm.zones.room.every(([x, y]) => lv.tiles[idx(lv, x, y)] === T.FLOOR), 'drained back');
  assert.ok(lm.zones.pool.every(([x, y]) => lv.tiles[idx(lv, x, y)] === T.WATER));
});

test('saint ivo’s steps drop you two depths', () => {
  const g = landmarkArena(reg, 'ivo_steps');
  const lm = g.level.landmark, from = g.s.depth;
  const [cx, cy] = lm.zones.drop[2];
  place(g, cx, cy - 1);
  g.player.hp = g.player.maxHp = 100;
  g.move(0, 1); g.move(0, 1);
  assert.equal(g.s.depth, from + 2);
  assert.ok(g.player.hp < 100 && g.player.hp >= 94);
  assert.ok(g.s.log.some((e) => /Saint Ivo’s Steps the quick way/.test(e.text)));
});

test('grisk lampjaw keeps court in the tallow exchange', () => {
  const g = landmarkArena(reg, 'tallow_exchange', 'lair', { arrive: false });
  const grisk = g.spawn('grisk', 5, 5, { asleep: true });
  g.landmarkArrive({});
  const [lx, ly] = g.level.landmark.lair;
  assert.equal(grisk.x, lx); assert.equal(grisk.y, ly);
  assert.ok(g.s.monsters.filter((m) => m.type === 'goblin').length >= 2, 'his goblins');
});

// ---------- props ----------
test('a thrown dagger through a chandelier brings it down: 3x3 damage and rubble', () => {
  const g = landmarkArena(reg, 'choir_loft');
  const lv = g.level, p = g.player;
  const knight = g.s.monsters.find((m) => m.type === 'knight');
  assert.ok(knight && knight.asleep, 'a knight asleep under the chandelier');
  const [kx, ky] = cellsOf(g, 'k')[0];
  assert.equal(lv.tiles[idx(lv, kx, ky)], T.CHANDELIER_FLOOR);
  knight.hp = knight.maxHp = 500;
  // From the loft, over the rail's drop.
  place(g, kx - 5, ky);
  assert.equal(lv.tiles[idx(lv, kx - 4, ky)], T.CHASM, 'the drop between loft and nave');
  const d = g.makeItem('dagger'); p.inv.push(d);
  assert.ok(g.throwItem(d.id, kx, ky));
  assert.ok(knight.hp < 500, 'crushed');
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) assert.notEqual(lv.tiles[idx(lv, kx + dx, ky + dy)], T.CHANDELIER_FLOOR);
  assert.equal(lv.tiles[idx(lv, kx, ky)], T.RUBBLE);
  assert.ok(g.fx.some((f) => f.t === 'callout' && f.text === 'CHANDELIER' && f.tier === 3));
});

test('a barrel explodes from fire, chains to its neighbour, and can be shoved', () => {
  const g = landmarkArena(reg, 'last_cask');
  const lv = g.level, p = g.player;
  g.s.monsters = [];
  p.hp = p.maxHp = 500;
  // Shove one along first.
  const barrels = cellsOf(g, '0');
  const [bx, by] = barrels.find(([x, y]) => free(g, x, y + 1) && free(g, x, y + 2) && lv.tiles[idx(lv, x, y + 1)] === T.FLOOR);
  place(g, bx, by - 1 >= 0 && free(g, bx, by - 1) ? by - 1 : by + 2);
  if (p.y === by - 1) {
    assert.ok(g.move(0, 1));
    assert.equal(lv.tiles[idx(lv, bx, by)], T.FLOOR); assert.equal(lv.tiles[idx(lv, bx, by + 1)], T.BARREL);
  }
  // Fire next to a barrel: a fire potion thrown at a goblin beside it.
  const [fx, fy] = barrels.find(([x, y]) => lv.tiles[idx(lv, x, y)] === T.BARREL);
  const spot = besideOf(g, fx, fy);
  const gob = quiet(g, 'goblin', spot[0], spot[1]); gob.hp = gob.maxHp = 300;
  place(g, lv.landmark.x + 5, lv.landmark.y + lv.landmark.h + 3);
  if (!g.walkableAt(p.x, p.y)) place(g, 20, 30);
  const before = cellsOf(g, '0').filter(([x, y]) => lv.tiles[idx(lv, x, y)] === T.BARREL).length;
  g.splash(gob.x, gob.y, 1, (m) => g.damage(m, 2, 'fire', p), '#ff8a3d');
  g.wait();
  assert.equal(lv.tiles[idx(lv, fx, fy)], T.RUBBLE, 'it went up');
  assert.ok(lv.fuses.length >= 1, 'its neighbours are hissing');
  g.wait();
  assert.ok(gob.hp < 298, 'and hurt the goblin');
  const after = cellsOf(g, '0').filter(([x, y]) => lv.tiles[idx(lv, x, y)] === T.BARREL).length;
  assert.ok(before - after >= 2, `a chain (${before} -> ${after})`);
  assert.ok(g.fx.some((f) => f.t === 'splash' && f.colour === '#ff7a2a' && f.r === 2), 'the blast');
});

test('a brazier gives light, rocks on the first push and tips on the second', () => {
  const g = landmarkArena(reg, 'great_kiln');
  const lv = g.level;
  g.s.monsters = [];
  const [bx, by] = cellsOf(g, 'ш')[0];
  assert.ok(g.lightSources().some((q) => q.kind === 'brazier' && q.x === bx && q.y === by), 'a light source');
  // Pushed east, along the wall it stands against.
  place(g, bx - 1, by);
  const m = quiet(g, 'rat', bx + 1, by); m.hp = m.maxHp = 50;
  const t0 = g.s.turn;
  assert.equal(g.move(1, 0), false, 'the first push only rocks it');
  assert.equal(g.s.turn, t0);
  assert.ok(g.move(1, 0));
  assert.equal(lv.tiles[idx(lv, bx, by)], T.RUBBLE);
  assert.ok(m.hp < 50, 'coals on the rat');
  assert.ok(!g.lightSources().some((q) => q.kind === 'brazier' && q.x === bx && q.y === by), 'no light now');
});

test('the MODDING.md example mod works: checks clean, stamps, and its bell heals', () => {
  const mod = { name: 'shrine-of-small-hours', setup(api) {
    api.addLandmark({
      id: 'small_hours', name: 'The Shrine of Small Hours', district: 'chandlers', chance: 0.5,
      map: ['#########', '#ш.....ш#', '#...a...#', '+.......+', '#0.....0#', '####+####'],
      legend: { a: { tile: 'PILLAR', prop: 'handbell' } },
      props: { handbell: { glyph: 'δ', colour: '#ffe2a0', name: 'hand bell', desc: 'A little brass bell on a plinth. Walk into it and it will ring, once.' } },
      found: 'A tiny shrine, braziers lit, a hand bell on a plinth. Somebody still comes here.',
      interact: { a(game, x, y, lm) {
        if (lm.state.rung) { game.msg('The bell has said what it had to say.', 'dim'); return false; }
        lm.state.rung = true; game.heal(game.player, 10); game.msg('You ring the little bell. Your aches go quiet.', 'good'); return true;
      } },
    });
  } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [mod]);
  const d = r2.landmarks.find((q) => q.id === 'small_hours');
  assert.deepEqual(checkLandmark(d), []);
  const g = landmarkArena(r2, 'small_hours');
  const lm = g.level.landmark;
  g.player.x = lm.x + 4; g.player.y = lm.y + 3; g.player.hp = 1; g.afterMove();
  assert.equal(g.propLook(lm.x + 4, lm.y + 2).name, 'hand bell', 'its own prop, not the drowned bell');
  assert.ok(g.move(0, -1));
  assert.ok(g.player.hp >= 11);
  g.move(0, -1);
  assert.ok(g.s.log.some((e) => e.text === 'The bell has said what it had to say.'));
});

// ---------- review fixes ----------
test('the great kiln pours once a run: a second feeding is refused', () => {
  const g = landmarkArena(reg, 'great_kiln');
  const p = g.player;
  assert.equal(KILN_POURS, 1);
  p.inv = []; p.equip.weapon = null;
  const hand = g.makeItem('dagger', { ench: 0 }); p.inv.push(hand); p.equip.weapon = hand.id;
  for (let k = 0; k < 4; k++) p.inv.push(g.makeItem('dagger', { ench: 0 }));
  const [kx, ky] = cellsOf(g, 'K')[0];
  place(g, kx, ky + 1);
  g.move(0, -1); assert.ok(g.choose(0));
  assert.equal(hand.ench, 1);
  g.move(0, -1);
  assert.equal(g.s.pendingChoice, null, 'no second choice');
  assert.ok(g.s.log.some((e) => e.text === WORDS.kilnCold));
  // Even a stale choice cannot pour again.
  g.s.pendingChoice = { kind: 'lm-kiln', lm: true, options: [{ id: p.inv[1].id }] };
  assert.equal(g.choose(0), false);
  assert.equal(hand.ench, 1, 'still +1');
  assert.ok(g.lmSpent(g.level.landmark), 'the side panel calls it spent');
});

test('the kiln will not melt a relic, and says so', () => {
  const g = landmarkArena(reg, 'great_kiln');
  const p = g.player;
  const relic = reg.items.find((d) => d.kind === 'weapon' && d.relic);
  if (!relic) return;
  p.inv = []; const r = g.makeItem(relic.id); p.inv.push(r, g.makeItem('dagger')); p.equip.weapon = r.id;
  const [kx, ky] = cellsOf(g, 'K')[0];
  place(g, kx, ky + 1);
  g.move(0, -1);
  assert.equal(g.s.pendingChoice, null);
  assert.ok(g.s.log.some((e) => e.text === WORDS.kilnRelic));
});

test('a barrel three tiles from a blast survives the blast; its burning slick reaches it later', () => {
  const g = landmarkArena(reg, 'last_cask');
  const lv = g.level, p = g.player;
  g.s.monsters = []; p.hp = p.maxHp = 500;
  for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.BARREL) lv.tiles[i] = T.FLOOR;
  // Two barrels in open floor, 3 apart, with the player well away.
  let at = null;
  for (let y = 2; y < lv.h - 2 && !at; y++) for (let x = 2; x < lv.w - 6 && !at; x++) {
    let ok = true;
    for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 5 && ok; dx++) if (lv.tiles[idx(lv, x + dx, y + dy)] !== T.FLOOR) ok = false;
    if (ok && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) > 8) at = [x, y];
  }
  assert.ok(at, 'room for the test');
  const [x, y] = at;
  lv.tiles[idx(lv, x, y)] = T.BARREL; lv.tiles[idx(lv, x + BARREL_BLAST.r + 1, y)] = T.BARREL;
  g.explodeBarrel(x, y);
  assert.deepEqual(lv.fuses, [], 'out of the blast radius: no fuse');
  g.wait(); g.wait();
  assert.equal(lv.tiles[idx(lv, x + BARREL_BLAST.r + 1, y)], T.BARREL, 'the far barrel is still there');
  // The slick burns outward a ring a turn (src/surfaces.js); once its edge is alight, the barrel beside it goes.
  assert.equal(g.surfaceAt(x + BARREL_BLAST.r, y), 'fire', 'the edge of the slick is burning');
  g.wait();
  assert.equal(lv.tiles[idx(lv, x + BARREL_BLAST.r + 1, y)], T.RUBBLE, 'the burning slick set it off');
  for (let i = 0; i < 40; i++) g.wait();
  assert.equal(g.surfaceCount('fire'), 0, 'burnt out');
  for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.BARREL) lv.tiles[i] = T.FLOOR;
  // One inside the radius still catches, on a fuse, and goes the turn after.
  lv.tiles[idx(lv, x + 1, y + 1)] = T.BARREL; lv.tiles[idx(lv, x - 1, y)] = T.BARREL;
  g.explodeBarrel(x + 1, y + 1);
  assert.ok(lv.fuses.some((f) => f[0] === x - 1 && f[1] === y), 'hissing');
  g.wait(); g.wait();
  assert.equal(lv.tiles[idx(lv, x - 1, y)], T.RUBBLE, 'the near one went, on its fuse');
});

test('landmark lore is registered, so the chandelier, barrel, kiln, bell and window teach you', () => {
  const g = landmarkArena(reg, 'great_kiln');
  for (const e of LANDMARK_LORE) {
    assert.ok(g.loreEntry(e.id), e.id);
    assert.ok(e.hint && LANDMARK_LORE.some((q) => q !== e), e.id);
  }
  assert.equal(g.discover('kiln'), true);
  assert.equal(g.discover('kiln'), false);
});

test('a unique sent to its lair takes its escort with it', () => {
  const g = landmarkArena(reg, 'tallow_exchange', 'lair', { arrive: false });
  const d = reg.monster.grisk;
  const kin = new Set((d.escort || []).map((e) => e.id));
  assert.ok(kin.size, 'grisk has an escort');
  const lv = g.level, lm = lv.landmark;
  // Far from the exchange, Grisk and two of his band; a stranger goblin further off.
  let home = null;
  for (let y = 2; y < lv.h - 2 && !home; y++) for (let x = 2; x < lv.w - 2 && !home; x++) {
    if (Math.abs(x - lm.x) + Math.abs(y - lm.y) < 25) continue;
    if ([[0, 0], [1, 0], [0, 1]].every(([dx, dy]) => free(g, x + dx, y + dy))) home = [x, y];
  }
  assert.ok(home);
  const [kinId] = [...kin];
  g.s.monsters = g.s.monsters.filter((m) => m.type !== 'grisk');
  const grisk = g.spawn('grisk', home[0], home[1], { asleep: true });
  const a = g.spawn(kinId, home[0] + 1, home[1], { asleep: true }), b = g.spawn(kinId, home[0], home[1] + 1, { asleep: true });
  assert.ok(g.lmLair(lm, 'grisk'));
  for (const m of [a, b]) assert.ok(Math.max(Math.abs(m.x - grisk.x), Math.abs(m.y - grisk.y)) <= LAIR_BAND + 2, 'the band came too');
});

test('walking into a prop goes through the bump filter, which a mod can use too', () => {
  let bumped = 0;
  const mod = { name: 'bump-test', setup(api) { api.filter('bump', (g, done, x, y) => { if (!done && g.level.tiles[idx(g.level, x, y)] === T.PILLAR) { bumped++; return true; } return done; }); } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [mod]);
  const g = landmarkArena(r2, 'great_kiln');
  const lv = g.level, p = g.player;
  g.s.monsters = [];
  const [bx, by] = cellsOf(g, 'ш')[0];
  place(g, bx - 1, by);
  assert.equal(g.move(1, 0), false, 'the brazier still rocks first');
  lv.tiles[idx(lv, p.x, p.y + 1)] = T.PILLAR;
  assert.ok(g.move(0, 1)); assert.equal(bumped, 1);
});

// ---------- integration fixes (w3-merge) ----------
test('every Tallow Exchange brazier can be tipped from inside the room', () => {
  for (let k = 0; k < 4; k++) {
    const g = landmarkArena(reg, 'tallow_exchange');
    const lv = g.level;
    g.s.monsters = [];
    const [bx, by] = cellsOf(g, 'ш')[k];
    // Stand on the room side of it, pushing diagonally into the corner it faces.
    const lm = lv.landmark, inX = bx < lm.x + (lm.w >> 1) ? 1 : -1, inY = by < lm.y + (lm.h >> 1) ? 1 : -1;
    place(g, bx + inX, by + inY);
    assert.equal(g.move(-inX, -inY), false, 'it rocks first');
    assert.ok(g.s.log.some((e) => e.text === WORDS.brazierRock), 'with the warning');
    assert.ok(g.move(-inX, -inY), `brazier ${k} at ${bx},${by} goes over`);
    assert.equal(lv.tiles[idx(lv, bx, by)], T.RUBBLE);
  }
});

test('a brazier set in a wall topples the open way when pushed into the wall', () => {
  const g = landmarkArena(reg, 'bellows_gallery');
  const lv = g.level, p = g.player;
  g.s.monsters = [];
  // A top-row brazier: below it is the gallery floor, above it rock.
  const [bx, by] = cellsOf(g, 'ш').find(([x, y]) => walkable(lv.tiles[idx(lv, x, y + 1)]));
  place(g, bx, by + 1);
  assert.equal(g.move(0, -1), false);
  assert.ok(g.move(0, -1), 'over it goes');
  assert.equal(lv.tiles[idx(lv, bx, by)], T.RUBBLE);
  assert.equal(p.x, bx); assert.equal(p.y, by + 1);
});

test('a brazier with nowhere to fall says so at once, without promising to go over', () => {
  const g = landmarkArena(reg, 'great_kiln');
  const lv = g.level;
  g.s.monsters = [];
  const [bx, by] = cellsOf(g, 'ш')[0];
  place(g, bx - 1, by);
  for (const [dx, dy] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, -1], [0, -1], [1, -1]]) lv.tiles[idx(lv, bx + dx, by + dy)] = T.WALL;
  const n = g.s.log.length;
  assert.equal(g.move(1, 0), false);
  const said = g.s.log.slice(n).map((e) => e.text);
  assert.ok(said.includes(WORDS.brazierWedged) && !said.includes(WORDS.brazierRock), said.join(' | '));
  assert.equal(lv.tiles[idx(lv, bx, by)], T.BRAZIER);
});

test('the well bucket pages through a full pack: later things can be sent too', () => {
  const g = landmarkArena(reg, 'well_shaft');
  const [bx, by] = cellsOf(g, 'U')[0];
  place(g, ...besideOf(g, bx, by));
  const p = g.player;
  p.inv = p.inv.filter((it) => Object.values(p.equip).includes(it.id));
  for (let k = 0; k < 12; k++) p.inv.push(g.makeItem('dagger'));
  const last = g.makeItem('p_heal'); p.inv.push(last);
  assert.ok(g.interact());
  let c = g.s.pendingChoice;
  assert.ok(c.options.length <= 9, 'number keys reach every option');
  assert.ok(c.options.some((o) => o.id === 'more'));
  assert.ok(!c.options.some((o) => o.id === last.id), 'the last thing is on a later page');
  for (let k = 0; k < 5 && !g.s.pendingChoice.options.some((o) => o.id === last.id); k++) g.choose(g.s.pendingChoice.options.findIndex((o) => o.id === 'more'));
  c = g.s.pendingChoice;
  const i = c.options.findIndex((o) => o.id === last.id);
  assert.ok(i >= 0, 'paging reaches it');
  assert.ok(g.choose(i));
  assert.ok(!p.inv.includes(last));
  assert.ok(g.s.town.stash.includes(last));
});

test('barrels that go up out of sight still get a line in the log', () => {
  const g = landmarkArena(reg, 'last_cask');
  const lv = g.level;
  g.s.monsters = [];
  const barrels = cellsOf(g, '0').filter(([x, y]) => lv.tiles[idx(lv, x, y)] === T.BARREL).slice(0, 2);
  lv.fuses = barrels.map(([x, y]) => [x, y, g.s.turn]);
  g.vis = new Uint8Array(lv.w * lv.h);
  const n = g.s.log.length;
  g.burnFuses();
  const said = g.s.log.slice(n).map((e) => e.text);
  assert.ok(said.some((t) => /out of sight/i.test(t)), said.join(' | '));
  for (const [x, y] of barrels) assert.notEqual(lv.tiles[idx(lv, x, y)], T.BARREL);
});

test('no umbral tile is ever generated inside a landmark brazier or light', () => {
  const r2 = makeRegistry();
  for (const d of r2.landmarks) d.chance = 1;
  let both = 0;
  for (let s = 0; s < 60; s++) {
    const g = new Game(r2).newRun('lmu' + s);
    for (const d of [3, 4, 5, 9, 10]) {
      g.enterLevel(d);
      const lv = g.level, lights = [...(lv.landmark?.lights || [])];
      for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.BRAZIER) lights.push({ x: i % lv.w, y: (i / lv.w) | 0, r: 3 });
      if (!lights.length) continue;
      for (let i = 0; i < lv.tiles.length; i++) {
        if (!TILE[lv.tiles[i]]?.umbral) continue;
        both++;
        const x = i % lv.w, y = (i / lv.w) | 0;
        assert.ok(!lights.some((q) => Math.hypot(q.x - x, q.y - y) <= q.r + 0.5), `lmu${s} depth ${d}: umbral at ${x},${y}`);
      }
    }
  }
  assert.ok(both > 0, 'some levels had both');
});

test('the bot ignores props and landmark interacts', () => {
  const g = landmarkArena(reg, 'great_kiln');
  g.ignoreLandmarks = true;
  const [kx, ky] = cellsOf(g, 'K')[0];
  place(g, kx, ky + 1);
  assert.equal(g.move(0, -1), false);
  assert.equal(g.interact(), false);
  assert.equal(g.s.pendingChoice, null);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
