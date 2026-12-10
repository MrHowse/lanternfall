#!/usr/bin/env node
// Tests for the Chandlers' Ward's tallow grease (roadmap group 5, item 2): a
// lasting, flammable 'grease' surface laid in GREASE.patches blobs on the first
// arrival on a level whose district has hazard 'tallow', and the goblins'
// tallow torches (monster field `tallow`) that may light it as they die.
// Engine in src/surfaces.js (tallowArrive, layGrease, tallowDeath), numbers in
// src/data/surfaces.js (GREASE, FLAMMABLE). Run with: node tools/test-grease.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { dist } from '../src/fov.js';
import { SURFACES, REACTIONS, FLAMMABLE, GREASE, FIRE } from '../src/data/surfaces.js';
import { districtById } from '../src/data/districts.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS } from '../src/ui-help.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const GREASE_CODE = SURFACES.grease.code;
const greaseCells = (lv) => { const out = []; if (lv.surf) for (let i = 0; i < lv.surf.length; i++) if (lv.surf[i] === GREASE_CODE) out.push(i); return out; };

// A plain open hall at depth 4 (a Chandlers' depth), nothing in it, you at (30, 20).
function hall(seed = 'grease') {
  const g = new Game(reg).newRun(seed, 'wanderer');
  g.enterLevel(4);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  lv.tiles.fill(T.WALL); lv.lit.fill(0); lv.seen.fill(0);
  for (let y = 2; y <= 37; y++) for (let x = 2; x <= 69; x++) { lv.tiles[idx(lv, x, y)] = T.FLOOR; lv.seen[idx(lv, x, y)] = 1; }
  lv.traps = []; lv.specials = []; lv.gutters = []; lv.landmark = null; lv.fuses = [];
  delete lv.umbral; delete lv.umbralLit; delete lv.hollow; delete lv.darkZones; delete lv.lamp;
  lv.start = { x: 4, y: 4 }; lv.stairs = { x: 66, y: 35 }; lv.tiles[idx(lv, 66, 35)] = T.STAIRS;
  delete lv.surf; delete lv.surfT;
  g.player.x = 30; g.player.y = 20; g.player.hp = g.player.maxHp = 400;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const foe = (g, type, x, y) => { const m = g.spawn(type, x, y, { asleep: false }); m.energy = 0; return m; };

test('grease: a lasting, flammable surface with its own code and reactions', () => {
  const d = SURFACES.grease;
  assert.equal(d.code, 4);
  assert.equal(d.lasting, true);
  assert.ok(d.name && d.desc && d.glyph && d.colour);
  assert.ok(/torch/.test(d.desc), 'the tooltip says what lights it');
  assert.deepEqual([...FLAMMABLE].sort(), ['grease', 'oil']);
  assert.equal(REACTIONS.grease.fire, 'ignite');
  assert.equal(REACTIONS.none.grease, 'grease');
  assert.equal(REACTIONS.fire.grease, 'keep', 'grease cannot be laid on fire');
  assert.equal(districtById('chandlers').hazard, 'tallow');
  for (const id of ['goblin', 'slinger', 'hexer', 'grisk']) assert.equal(reg.monster[id].tallow, true, id);
  assert.ok(!reg.monster.rat.tallow);
});

test('every Chandlers level gets 3-6 patches on its first arrival, clear of the stairs; no other district does (60 runs)', () => {
  let levels = 0, cells = 0;
  for (let k = 0; k < 60; k++) {
    const g = new Game(reg).newRun(`grease-lay-${k}`, 'wanderer');
    for (const d of [2, 3, 4, 5, 6]) {
      g.enterLevel(d, { arrive: 'down' });
      const lv = g.level, got = greaseCells(lv);
      if (d < 3 || d > 5) { assert.equal(got.length, 0, `no grease on depth ${d}`); assert.ok(!lv.greased); continue; }
      levels++; cells += got.length;
      assert.ok(lv.greased, 'marked done');
      // At least the patch centres; at most 6 full radius-2 blobs.
      assert.ok(got.length >= GREASE.patches[0] && got.length <= GREASE.patches[1] * 25, `${got.length} cells on depth ${d} (run ${k})`);
      for (const i of got) {
        const x = i % lv.w, y = (i / lv.w) | 0;
        assert.ok(g.walkableAt(x, y) || g.monsterAt(x, y), 'on open floor');
        for (const s of [lv.start, lv.stairs]) assert.ok(dist(x, y, s.x, s.y) > GREASE.clear, `clear of the stairs (${x},${y})`);
      }
    }
  }
  assert.equal(levels, 180);
  assert.ok(cells / levels > 15 && cells / levels < 80, `about 40 cells a level (got ${(cells / levels).toFixed(1)})`);
});

test('the same seed lays the same grease', () => {
  const a = new Game(reg).newRun('grease-same', 'wanderer'); a.enterLevel(4);
  const b = new Game(reg).newRun('grease-same', 'wanderer'); b.enterLevel(4);
  assert.deepEqual(greaseCells(a.level), greaseCells(b.level));
  assert.ok(greaseCells(a.level).length > 0);
});

test('grease never dries, even on a level left behind for a long time', () => {
  const g = new Game(reg).newRun('grease-lasts', 'wanderer');
  g.enterLevel(4);
  const before = greaseCells(g.level).length;
  g.s.monsters = [];
  for (let k = 0; k < 500; k++) g.tickSurfaces();
  assert.equal(greaseCells(g.level).length, before, 'still there after 500 turns');
  // Real turns before leaving, so the level remembers when its surfaces last
  // ticked (lv.surfTurn) and the away countdown really runs on the return.
  // Oil laid beside it is the control: that does dry while you are away.
  const lv = g.level, p = g.player;
  const oilAt = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => lv.tiles[idx(lv, x, y)] === T.FLOOR && !lv.surf?.[idx(lv, x, y)]);
  assert.ok(oilAt, 'floor for the oil');
  assert.equal(g.addSurface(oilAt[0], oilAt[1], 'oil'), 'oil');
  for (let k = 0; k < 3; k++) g.wait();
  assert.ok(lv.surfTurn != null, 'the surfaces ticked on a real turn');
  assert.equal(g.surfaceAt(oilAt[0], oilAt[1]), 'oil');
  g.enterLevel(5, { arrive: 'down' });
  g.s.turn += 3000;
  g.enterLevel(4, { arrive: 'up' });
  g.wait(); // the first tick back runs the time away
  assert.equal(g.surfaceAt(oilAt[0], oilAt[1]), null, 'the oil dried while you were away (the away countdown ran)');
  assert.equal(greaseCells(g.level).length, before, 'still there after 3000 turns away, and not laid twice');
});

test('fire runs along grease and burns it away; a splash lights it; spill refuses to pour onto it', () => {
  const g = hall();
  for (let x = 32; x <= 40; x++) g.addSurface(x, 20, 'grease');
  assert.equal(g.surfaceAt(32, 20), 'grease');
  assert.equal(g.addSurface(32, 20, 'fire'), 'fire');
  assert.ok(g.s.log.some((e) => /The grease catches\./.test(e.text)), 'the log names grease, not oil');
  let reached = false;
  for (let k = 0; k < 12; k++) { g.tickSurfaces(); if (g.surfaceAt(40, 20) === 'fire') reached = true; }
  assert.ok(reached, 'the fire ran the length of the grease');
  for (let k = 0; k < 40; k++) g.tickSurfaces();
  for (let x = 32; x <= 40; x++) assert.notEqual(g.surfaceAt(x, 20), 'grease', `burnt away at ${x}`);
  // A fire splash (igniteArea) lights grease under it.
  g.addSurface(20, 10, 'grease');
  assert.equal(g.igniteArea(20, 10, 1), 1);
  // The fire cap still holds.
  const h = hall('grease-cap');
  for (let y = 2; y <= 37; y++) for (let x = 2; x <= 69; x++) if (Math.abs(x - 30) > 2 || Math.abs(y - 20) > 2) h.addSurface(x, y, 'grease');
  h.addSurface(2, 2, 'fire');
  for (let k = 0; k < 30; k++) { h.tickSurfaces(); assert.ok(h.surfaceCount('fire') <= FIRE.cap); }
  // Spill: your own tile is greased, so the oil goes beside you.
  const s = hall('grease-spill'), p = s.player;
  s.addSurface(p.x, p.y, 'grease');
  assert.ok(!s.spillCells().some(([x, y]) => x === p.x && y === p.y));
});

test('a fire running across a big grease patch is announced once, not every turn it spreads', () => {
  const g = hall('grease-said');
  // The fire's own dice from a fixed point, so new loot in the item list (which
  // moves the level's dice) cannot change it. About 1 start in 5 stalls for more than
  // 3 turns and is rightly said twice; this one (like the old seed) does not.
  g.rng.s = 2;
  for (let y = 18; y <= 22; y++) for (let x = 33; x <= 60; x++) g.addSurface(x, y, 'grease');
  g.player.status.burning = 0;
  g.addSurface(33, 20, 'fire');
  let spreading = 0;
  for (let k = 0; k < 20; k++) {
    const before = g.surfaceCount('fire');
    g.wait();
    if (g.surfaceCount('fire') > before) spreading++;
  }
  assert.ok(spreading >= 4, `the fire spread over ${spreading} turns`);
  const said = g.s.log.filter((e) => /The grease catches/.test(e.text)).reduce((n, e) => n + e.n, 0);
  assert.equal(said, 1, 'one line for the one fire');
  // A fresh fire later is said again.
  for (let k = 0; k < 200 && g.surfaceCount('fire'); k++) g.wait();
  assert.equal(g.surfaceCount('fire'), 0, 'the first fire is out');
  g.wait();
  for (let x = 31; x <= 36; x++) g.addSurface(x, 21, 'grease');
  g.player.status.burning = 0;
  g.addSurface(36, 21, 'fire');
  g.wait();
  const again = g.s.log.filter((e) => /The grease catches/.test(e.text)).reduce((n, e) => n + e.n, 0);
  assert.equal(again, 2, 'a new fire gets its own line');
});

test('a goblin dying on grease drops its torch in about half the time; the log, the fx and the Lore say so', () => {
  let lit = 0, n = 0, logged = 0, fx = 0, lore = 0;
  for (let k = 0; k < 200; k++) {
    const g = hall(`torch-${k}`);
    g.addSurface(33, 20, 'grease');
    const m = foe(g, 'goblin', 33, 20);
    g.afterMove();
    g.fx = [];
    g.damage(m, 999, 'hit', g.player);
    n++;
    if (g.surfaceAt(33, 20) === 'fire') {
      lit++;
      if (g.s.log.some((e) => /drops its tallow torch into the grease/.test(e.text))) logged++;
      if (g.fx.some((e) => e.t === 'torch')) fx++;
      if (g.loreKnown('tallow')) lore++;
    } else assert.equal(g.surfaceAt(33, 20), 'grease', 'a torch that does not fall leaves the grease as it was');
  }
  assert.ok(lit > n * 0.35 && lit < n * 0.65, `${lit} of ${n} lit (GREASE.torch ${GREASE.torch})`);
  assert.equal(logged, lit, 'every torch you see falling is in the log');
  assert.equal(fx, lit, 'and has its effect (sound)');
  assert.equal(lore, lit, 'and finds the Tallow torch entry');
});

test('the torch falls into grease or oil beside it; nothing happens away from it, for a rat, or outside the ward', () => {
  let beside = 0;
  for (let k = 0; k < 60; k++) {
    const g = hall(`beside-${k}`);
    g.addSurface(34, 20, 'oil');
    const m = foe(g, 'slinger', 33, 20);
    g.damage(m, 999, 'hit', g.player);
    if (g.surfaceAt(34, 20) === 'fire') beside++;
  }
  assert.ok(beside > 10, `a slinger beside oil lights it (${beside}/60)`);
  for (let k = 0; k < 30; k++) {
    const g = hall(`far-${k}`);
    g.addSurface(36, 20, 'grease');
    g.damage(foe(g, 'goblin', 33, 20), 999, 'hit', g.player);
    assert.equal(g.surfaceAt(36, 20), 'grease', 'two steps away: nothing');
    g.addSurface(40, 10, 'grease');
    g.damage(foe(g, 'rat', 40, 10), 999, 'hit', g.player);
    assert.equal(g.surfaceAt(40, 10), 'grease', 'rats carry no torches');
  }
  // Off the ward (the Cellarways, depth 2), a goblin dying in spilt oil lights nothing.
  for (let k = 0; k < 30; k++) {
    const g = new Game(reg).newRun(`cellar-${k}`, 'wanderer');
    g.enterLevel(2);
    g.s.monsters = [];
    const p = g.player;
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => g.walkableAt(x, y) && g.surfaceFits(x, y, 'oil'));
    if (!spot) continue;
    g.addSurface(spot[0], spot[1], 'oil');
    g.damage(foe(g, 'goblin', spot[0], spot[1]), 999, 'hit', p);
    assert.equal(g.surfaceAt(spot[0], spot[1]), 'oil', `no torch on depth 2 (run ${k})`);
  }
});

test('save and load: grease and lv.greased come back, on the level you stand on and on one left behind', () => {
  const g = new Game(reg).newRun('grease-save', 'wanderer');
  g.enterLevel(4);
  const here = greaseCells(g.level);
  assert.ok(here.length > 0);
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(greaseCells(g2.level), here);
  assert.equal(g2.level.greased, true);
  // Burn a patch, leave, save, load, come back: what burnt stays burnt, nothing is laid again.
  const i = here[0], x = i % g2.level.w, y = (i / g2.level.w) | 0;
  g2.addSurface(x, y, 'fire');
  for (let k = 0; k < 60; k++) g2.tickSurfaces();
  const after = greaseCells(g2.level);
  assert.ok(after.length < here.length, 'a patch burnt');
  g2.enterLevel(5, { arrive: 'down' });
  const g3 = new Game(reg, JSON.parse(JSON.stringify(g2)));
  g3.enterLevel(4, { arrive: 'up' });
  assert.deepEqual(greaseCells(g3.level), after);
  assert.equal(g3.level.greased, true);
});

test('teaching: tooltip, hint (grease and a goblin in view), help, What’s new, a sound for the torch', () => {
  const g = hall('grease-teach'), p = g.player;
  g.addSurface(p.x + 2, p.y, 'grease');
  g.afterMove();
  const look = g.surfaceLook(p.x + 2, p.y);
  assert.equal(look.kind, 'grease');
  assert.equal(look.lasting, true, 'the tooltip does not count turns down');
  const hint = HINTS.find((h) => h.id === 'grease');
  assert.ok(hint && /torch/.test(hint.text));
  assert.equal(hint.when(g, { t: 'tick' }), false, 'no goblin in view');
  foe(g, 'goblin', p.x + 3, p.y);
  g.lightDirty(); g.afterMove();
  assert.equal(hint.when(g, { t: 'tick' }), true);
  const city = HELP_TABS.find((t) => t.id === 'city').html({});
  assert.ok(/<b>grease<\/b> burns like oil/.test(city));
  assert.ok(/greased with old tallow/.test(WHATS_NEW.find((b) => b.id === 'districts').text));
  assert.equal(FX_SOUNDS.torch, 'torch');
  assert.ok(SOUNDS.torch);
  assert.ok(g.loreEntry('tallow') && !g.loreEntry('tallow').later, 'the Tallow torch lore entry is live');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
