#!/usr/bin/env node
// Tests for the content census (variety sweep, item 7; tools/census.mjs and
// sim.mjs --census): the sweep's item list matches the game, every item can be
// found or bought, the census only counts (a run plays the same with it), and
// what it counts: generated, found, worn, used, cursed and stuck turns.
// Run with: node tools/test-census.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { applyTune, TUNING } from '../src/data/tuning.js';
import { makeRegistry, playRun } from './sim.mjs';
import { VARIETY_ITEMS, VARIETY_IDS, OLD_RINGS, attachCensus, sumCensus, neverSeen, censusReport } from './census.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

test('the sweep list names 83 items, each in the game with its kind', () => {
  assert.equal(VARIETY_IDS.length, 83);
  assert.equal(new Set(VARIETY_IDS).size, 83);
  for (const [kind, ids] of Object.entries(VARIETY_ITEMS)) for (const id of ids) {
    const d = reg.item[id];
    assert.ok(d, `${id} is in the game`);
    assert.equal(d.kind, kind, `${id} is a ${kind}`);
    assert.ok(d.desc && d.desc.length > 10, `${id} is described`);
  }
  for (const id of OLD_RINGS) assert.equal(reg.item[id].kind, 'ring');
});

test('every item of the sweep can be found below or bought in Emberwell', () => {
  for (const id of VARIETY_IDS) {
    const d = reg.item[id];
    const found = d.freq > 0 && d.depth[0] >= 1 && d.depth[0] <= d.depth[1] && d.depth[0] <= 15;
    const sold = [].concat(d.shop || []).length > 0 || (reg.shops || []).some((s) => !d.noShelf && s.sells?.(d) && d.freq > 0);
    assert.ok(found || sold, `${id} can be found or bought`);
    if (d.kind === 'lens') assert.ok([].concat(d.shop || []).length, `${id} is on a shelf`);
  }
});

// The share of a level's finds (freq over all freq that can turn up at that depth)
// that healing, oil and gold had before the sweep (main at 9760cdd).
const BEFORE = { 2: { p_heal: 0.055, oil: 0.046, gold: 0.110 }, 6: { p_heal: 0.038, oil: 0.031, gold: 0.075 }, 10: { p_heal: 0.042, oil: 0.035, gold: 0.083 } };
test('the sweep did not thin healing, oil and gold below 90% of their old share', () => {
  for (const [depth, want] of Object.entries(BEFORE)) {
    const pool = reg.items.filter((d) => d.freq > 0 && depth >= d.depth[0] && depth <= d.depth[1]);
    const total = pool.reduce((a, d) => a + d.freq, 0);
    for (const [id, share] of Object.entries(want)) {
      const now = reg.item[id].freq / total;
      assert.ok(now >= 0.9 * share, `${id} at depth ${depth}: ${(100 * now).toFixed(1)}% of the finds, was ${(100 * share).toFixed(1)}%`);
    }
  }
});

test('the census only counts: the same seeds play the same with it', () => {
  for (const seed of ['census-a', 'census-b']) {
    const a = playRun(reg, seed, { calling: 'all', maxTurns: 3000 });
    const b = playRun(reg, seed, { calling: 'all', maxTurns: 3000, census: true });
    assert.equal(a.census, undefined);
    assert.ok(b.census);
    for (const k of ['won', 'depth', 'turn', 'level', 'deathBy', 'score']) assert.deepEqual(b[k], a[k], `${seed}: ${k}`);
    assert.deepEqual(b.notes, a.notes, `${seed}: the bot's notes`);
    const gen = Object.values(b.census.gen).reduce((x, y) => x + y, 0);
    assert.ok(gen > 5, `${seed}: items were generated (${gen})`);
    for (const [id, n] of Object.entries(b.census.found)) assert.ok((b.census.gen[id] || 0) >= n, `${seed}: ${id} found no more often than generated`);
  }
});

test('gen counts what the levelStart hooks put on the floor: Bellwater caches, Rootward hollows (bot-2)', () => {
  const r2 = makeRegistry(); // its own hooks, wrapped to see which items they place
  const placed = new Set();
  r2.hooks.levelStart = r2.hooks.levelStart.map((fn) => function (g, ...a) {
    const before = new Set(g.s.items.map((it) => it.id));
    const r = fn(g, ...a);
    for (const it of g.s.items) if (!before.has(it.id)) placed.add(it.id);
    return r;
  });
  let hooked = 0;
  for (const seed of ['cg-0', 'cg-1', 'cg-2']) {
    const g = new Game(r2), c = attachCensus(g);
    g.newRun(seed, 'wanderer');
    const ids = new Set();
    for (const d of [6, 7, 8, 13, 14]) { placed.clear(); g.enterLevel(d); for (const it of g.s.items) ids.add(it.id); hooked += placed.size; }
    assert.equal(Object.values(c.gen).reduce((x, y) => x + y, 0), ids.size, `${seed}: every item on the floor of a level entered is in gen`);
  }
  assert.ok(hooked > 0, `the hooks placed items on these seeds (${hooked})`);
});
test('it counts what is worn and used, a curse put on, and the turns it holds', () => {
  const g = new Game(reg);
  const c = attachCensus(g);
  g.newRun('census-curse');
  g.enterLevel(3);
  g.s.monsters = []; g.s.wanderers = 1e9;
  const ring = g.makeItem('ring_briar', { cursed: true, veiled: true });
  const pot = g.makeItem('p_mossmilk');
  g.player.inv.push(ring, pot);
  assert.ok(g.toggleEquip(ring.id));
  assert.equal(c.worn.ring_briar, 1);
  assert.equal(c.cursedWorn.ring_briar, 1);
  assert.ok(!g.toggleEquip(ring.id), 'it sticks');
  assert.equal(c.worn.ring_briar, 1, 'a refusal is not a second wearing');
  const before = c.stuckTurns;
  for (let i = 0; i < 5; i++) g.wait();
  assert.ok(c.stuckTurns - before >= 5, 'turns spent wearing the curse');
  assert.ok(g.useItem(pot.id));
  assert.equal(c.used.p_mossmilk, 1);
  assert.ok(c.fx.ring >= 1, 'the ring fx was counted');
});

test('bought: a purchase in town is counted per item, and the totals match the bot', () => {
  const g = new Game(reg);
  const c = attachCensus(g);
  g.newRun('census-buy');
  const p = g.player;
  p.gold = 5000;
  const shop = g.s.town && Object.keys(g.s.town.stock).find((id) => g.shopStock(id).length);
  assert.ok(shop, 'a shop with stock');
  const at = g.shopAt ? (() => { const L = g.level; for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) { const s = g.shopAt(x, y); if (s?.id === shop) return [x, y]; } return null; })() : null;
  assert.ok(at, 'the shop door');
  [p.x, p.y] = at;
  g.s.shop = shop;
  const it = g.shopStock(shop)[0];
  assert.ok(g.buy(shop, it.id), 'bought');
  assert.equal(c.bought[it.type], 1, `${it.type} counted as bought`);
  // A whole bot run: the census's bought total is the bot's bought= note.
  let runs = 0;
  for (const seed of ['census-buy-a', 'census-buy-b', 'census-buy-c']) {
    const r = playRun(reg, seed, { calling: 'all', maxTurns: 6000, census: true });
    const n = Object.values(r.census.bought).reduce((a, b) => a + b, 0);
    assert.equal(n, r.notes.bought, `${seed}: census bought ${n} = bot bought ${r.notes.bought}`);
    if (n) runs++;
  }
  assert.ok(runs > 0, 'some bot run bought something');
  const text = censusReport([{ census: { ...c } }], reg);
  assert.match(text, new RegExp(`bought \\(every item, 1 in all\\): ${it.type} 1`));
});

test('--tune reaches one item, a whole kind and the sweep\'s numbers', () => {
  const r = makeRegistry(false);
  assert.match(applyTune('item.ring_regen.regen=1.5', r), /2 -> 1.5/);
  assert.equal(r.item.ring_regen.regen, 1.5);
  const before = r.items.filter((d) => d.kind === 'staff').map((d) => d.freq);
  applyTune('freqKind.staff=0.5', r);
  assert.deepEqual(r.items.filter((d) => d.kind === 'staff').map((d) => d.freq), before.map((f) => f * 0.5));
  assert.throws(() => applyTune('item.nothing.freq=1', r), /No item/);
  assert.throws(() => applyTune('item.ring_regen.freq=1'), /needs/);
  for (const k of ['CURSE', 'STAFF', 'ARMS', 'CHARMS', 'BREWS']) assert.ok(TUNING[k] && typeof TUNING[k] === 'object', k);
  const was = TUNING.CURSE.cursed;
  applyTune(`CURSE.cursed=${was}`);
  assert.equal(TUNING.CURSE.cursed, was);
  assert.equal(reg.item.ring_regen.regen, 2, 'a fresh registry is untouched');
});

test('sums, items never seen, and the report', () => {
  const runs = [
    { census: { gen: { brand: 2 }, stocked: {}, found: { brand: 1 }, bought: { w_oil: 1 }, worn: { brand: 1 }, used: {}, affixGen: { keen: 1 }, affixWorn: {}, fx: { move: 10 }, cursedGen: 1, cursedWorn: { brand: 1 }, stuckTurns: 4, diedCursed: 1 } },
    { census: { gen: { brand: 1, pole: 1 }, stocked: { lens_smoked: 1 }, found: {}, bought: {}, worn: {}, used: {}, affixGen: {}, affixWorn: {}, fx: {}, cursedGen: 0, cursedWorn: {}, stuckTurns: 0, diedCursed: 0 } },
    { seed: 'no census' },
  ];
  const T = sumCensus(runs);
  assert.equal(T.runs, 2);
  assert.equal(T.gen.brand, 3);
  assert.equal(T.runsGen.brand, 2);
  assert.equal(T.runsTrapped, 1);
  assert.equal(T.stuckTurns, 4);
  const never = neverSeen(T);
  assert.ok(!never.includes('brand') && !never.includes('pole') && !never.includes('w_oil'));
  assert.ok(never.includes('spirebow'));
  const text = censusReport(runs, reg);
  assert.match(text, /Census over 2 runs/);
  assert.match(text, /brand +gen +3/);
  assert.match(text, /never seen/);
  assert.match(censusReport([{}]), /no census data/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
