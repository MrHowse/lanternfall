#!/usr/bin/env node
// Tests for the lantern dial, the set-down lantern, light, noise and awareness,
// and the shared scaffolding (filters, walkableAt, LAYERS) in src/lantern.js.
// Run with: node tools/test-lantern.mjs
import assert from 'node:assert/strict';
import { Game, buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { ANCESTRIES } from '../src/data/ancestries.js';
import { T } from '../src/tiles.js';
import { idx, LAYERS, packLevel, unpackLevel } from '../src/mapgen.js';
import { Rng } from '../src/rng.js';
import { DIAL, BLAZE_MIN_OIL, MOSS_NOTICE, UNLIT_NOTICE, compass } from '../src/lantern.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
// A registry with a few test-only filters, the way a mod would add them.
const testMod = {
  name: 'lantern-tests',
  setup(api) {
    api.filter('fold', (g, v) => v + 1);
    api.filter('fold', (g, v) => v * 2);
    api.filter('meleeDamage', (g, n) => g.fixedDmg ?? n);
    api.filter('walkable', (g, ok, x, y) => (g.blockAt && g.blockAt.x === x && g.blockAt.y === y ? false : ok));
  },
};
const treg = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [testMod]);

let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const roundTrip = (g) => new Game(g.reg, JSON.parse(JSON.stringify(g.toJSON())));

// Depth 1 with nothing on it but the player, in a dark, open hall carved out of
// the middle of the map (x 8-50, y 14-24), with the player at (22, 19).
function arena(seed, r = reg) {
  const g = new Game(r).newRun(seed);
  g.enterLevel(1);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = [];
  lv.lit.fill(0); lv.seen.fill(1);
  g.player.x = 22; g.player.y = 19; g.player.hp = g.player.maxHp = 500;
  g.lightDirty(); g.afterMove();
  return g;
}
const quietMonster = (g, type, x, y, opts = {}) => {
  const m = g.spawn(type, x, y, { asleep: false, ...opts });
  m.energy = 0;
  return m;
};

// ---------- scaffolding ----------
test('ask() folds filters in registration order; unknown filters pass the value through', () => {
  const g = arena('fold', treg);
  assert.equal(g.ask('fold', 3), 8); // (3 + 1) * 2, not 3 * 2 + 1
  assert.equal(g.ask('nobody-listens', 'same'), 'same');
  assert.ok(reg.filters && reg.generators, 'registry has filters and generators');
});

test('packs are applied before mods, and the lantern pack registers its wiring', () => {
  assert.ok((reg.filters.interact || []).length >= 1, 'interact filter from the lantern pack');
  assert.ok((reg.hooks.leaveLevel || []).length >= 1, 'leaveLevel hook from the lantern pack');
  let seenPack = false;
  const probe = { name: 'probe', setup(api) { seenPack = true; api.addGenerator('probe', () => null); } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [probe]);
  assert.ok(seenPack && typeof r2.generators.probe === 'function');
  assert.ok(r2.filters.interact[0], 'pack filter came first');
});

test('walkableAt respects a filter that blocks one tile, and pathing goes round it', () => {
  const g = arena('walk', treg), p = g.player;
  const goal = { x: p.x + 4, y: p.y };
  const straight = g.findPath((x, y) => x === goal.x && y === goal.y, true, null);
  assert.ok(straight.some(([x, y]) => x === p.x + 2 && y === p.y), 'the straight path uses the middle tile');
  g.blockAt = { x: p.x + 2, y: p.y };
  assert.equal(g.walkableAt(p.x + 2, p.y), false);
  assert.equal(g.walkableAt(p.x + 3, p.y), true);
  const path = g.findPath((x, y) => x === goal.x && y === goal.y, true, null);
  assert.ok(path && path.length >= 4, 'still a path');
  assert.ok(!path.some(([x, y]) => x === g.blockAt.x && y === g.blockAt.y), 'path avoids the blocked tile');
  // Moving into it is refused, and the player map treats it as a wall.
  g.blockAt = { x: p.x + 1, y: p.y };
  assert.equal(g.move(1, 0), false);
  g.afterMove();
  assert.equal(g.playerMap[idx(g.level, p.x + 1, p.y)], -1);
  // Monsters can't step there either.
  const m = quietMonster(g, 'rat', p.x + 2, p.y);
  assert.equal(g.canStep(m, p.x + 1, p.y), false);
});

test('LAYERS: a pushed layer survives packing and unpacking; lv.version starts at 0', () => {
  const g = arena('layers');
  assert.equal(g.level.version, 0);
  LAYERS.push('testlayer');
  try {
    const lv = g.level;
    lv.testlayer = new Array(lv.w * lv.h).fill(0); lv.testlayer[5] = 3; lv.testlayer[77] = 2;
    const back = unpackLevel(JSON.parse(JSON.stringify(packLevel(lv))));
    assert.equal(back.testlayer[5], 3); assert.equal(back.testlayer[77], 2); assert.equal(back.testlayer.length, lv.w * lv.h);
    assert.deepEqual(back.tiles, Array.from(lv.tiles));
  } finally { LAYERS.pop(); }
});

// ---------- the dial ----------
test('oil burned over 100 turns: 0, 40, 100 and 300 per setting (times 1 - oilSave)', () => {
  for (const n of [0, 1, 2, 3]) {
    const g = arena('burn-' + n), p = g.player;
    p.oil = 1500;
    g.setDial(n, true);
    const save = g.stats().oilSave;
    for (let k = 0; k < 100; k++) g.wait();
    const used = 1500 - p.oil;
    const want = [0, 40, 100, 300][n] * (1 - save);
    assert.ok(Math.abs(used - want) < 0.01, `setting ${n}: used ${used}, wanted ${want}`);
    assert.equal(p.dial, n);
  }
});

test('Wits change the burn too (oilSave applies to every setting); an oilBurn filter can make Wick cheaper', () => {
  const g = arena('wits');
  g.player.attr.wits = 15; // +0.15 oilSave
  const st = g.stats();
  assert.ok(Math.abs(g.burnAt(1, st.oilSave) - 0.4 * (1 - st.oilSave)) < 1e-9);
  const cheap = { name: 'cheap-wick', setup(api) { api.filter('oilBurn', (gg, perTurn) => (gg.player.dial === 1 ? perTurn / 2 : perTurn)); } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [cheap]);
  const h = arena('cheap', r2);
  h.player.oil = 1000; h.setDial(1, true);
  for (let k = 0; k < 100; k++) h.wait();
  assert.ok(Math.abs(1000 - h.player.oil - 20) < 0.01, `cheap wick used ${1000 - h.player.oil}`);
});

test('light radius and notice range per setting; unlit is always 4', () => {
  const g = arena('notice'), p = g.player;
  const got = [0, 1, 2, 3].map((n) => { g.setDial(n, true); const st = g.stats(); return [st.notice, st.light, st.lit]; });
  assert.deepEqual(got.map((x) => x[0]), [4, 8, 13, 22]);
  assert.deepEqual(got.map((x) => x[2]), [false, true, true, true]);
  assert.equal(got[1][1], 3); assert.equal(got[2][1], 5); assert.equal(got[3][1], 8);
  // Light bonuses: Wick gets half (rounded down), Open and Blaze all.
  p.bonus.light = 3;
  g.setDial(1, true); assert.equal(g.stats().light, 4);
  g.setDial(2, true); assert.equal(g.stats().light, 8);
  g.setDial(3, true); assert.equal(g.stats().light, 11);
  // No oil: unlit, notice 4.
  p.oil = 0; assert.equal(g.stats().notice, UNLIT_NOTICE); assert.equal(g.stats().lit, false);
});

test('notice in play: an awake monster 10 tiles away spots you at Open and Blaze, not at Wick or shuttered', () => {
  for (const n of [0, 1, 2, 3]) {
    const g = arena('spot-' + n), p = g.player;
    g.setDial(n, true);
    const m = quietMonster(g, 'rat', p.x + 10, p.y);
    g.afterMove();
    g.monsterTurn(m);
    assert.equal(!!m.hunting, n >= 2, `setting ${n}`);
  }
  // ...and at 3 tiles everything sees you.
  const g = arena('spot-close');
  g.setDial(0, true);
  const m = quietMonster(g, 'rat', g.player.x + 3, g.player.y);
  g.monsterTurn(m);
  assert.ok(m.hunting);
});

test('the moss rule: standing in moss light with Wick or less, you are seen from at least 7', () => {
  const g = arena('moss'), p = g.player, lv = g.level;
  lv.lit[idx(lv, p.x, p.y)] = 1;
  g.setDial(0, true); assert.equal(g.stats().notice, MOSS_NOTICE);
  g.setDial(1, true); assert.equal(g.stats().notice, 8);
  g.setDial(2, true); assert.equal(g.stats().notice, 13);
  lv.lit[idx(lv, p.x, p.y)] = 0;
  g.setDial(0, true); assert.equal(g.stats().notice, 4);
});

test('a notice filter can change the range for one monster', () => {
  const near = { name: 'keen', setup(api) { api.filter('notice', (g, r, m) => (m && g.mdef(m).id === 'bat' ? r + 10 : r)); } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [near]);
  const g = arena('keen', r2);
  g.setDial(1, true);
  const bat = quietMonster(g, 'bat', g.player.x + 10, g.player.y), rat = quietMonster(g, 'rat', g.player.x - 6, g.player.y);
  const st = g.stats();
  assert.equal(g.noticePlayer(bat, st, 10, true), true);
  assert.equal(g.noticePlayer(rat, st, 10, true), false);
});

test('Blaze drops itself to Open below 100 oil, with a message', () => {
  const g = arena('blaze'), p = g.player;
  p.oil = 1000; g.setDial(3, true);
  p.oil = BLAZE_MIN_OIL + 5;
  for (let k = 0; k < 4; k++) g.wait();
  assert.equal(p.dial, 2);
  assert.ok(g.s.log.some((l) => /can’t hold a blaze/.test(l.text)));
  assert.equal(g.setDial(3), false, 'cannot turn it back up on so little oil');
});

test('f remembers the last lit setting; [ and ] step through; changing the dial uses no turn', () => {
  const g = arena('toggle'), p = g.player;
  const t0 = g.s.turn;
  g.dialDown(); assert.equal(p.dial, 1);
  g.toggleShutter(); assert.equal(p.dial, 0); assert.equal(p.lanternOn, false);
  g.toggleShutter(); assert.equal(p.dial, 1); assert.equal(p.lanternOn, true);
  g.dialUp(); g.dialUp(); assert.equal(p.dial, 3);
  assert.equal(g.dialUp(), false, 'no setting above Blaze');
  g.toggleLantern(); assert.equal(p.dial, 0, 'toggleLantern is an alias');
  assert.equal(g.dialDown(), false);
  assert.equal(g.s.turn, t0);
});

test('old code that flips lanternOn keeps the dial in step (a snuffing, a refill)', () => {
  const g = arena('sync'), p = g.player;
  g.setDial(1, true);
  p.lanternOn = false; // a snuffer's breath
  assert.equal(g.stats().dial, 0);
  p.lanternOn = true; // a flask of oil
  assert.equal(g.stats().dial, 1, 'reopens at the setting it had');
});

test('resting shutters the lantern and puts the same setting back afterwards', () => {
  const g = arena('rest'), p = g.player;
  g.setDial(1, true);
  p.hp = p.maxHp - 20;
  assert.equal(g.restStep(), null);
  assert.equal(p.dial, 0);
  g.endRest();
  assert.equal(p.dial, 1);
});

test('ambush: double damage on an awake, unsuspecting monster from the dark, not when lit', () => {
  const g = arena('ambush', treg), p = g.player;
  p.bonus.acc = 500; p.bonus.crit = -1;
  g.hitChance = () => 1; // even acc 500 misses 5% of the time; keep the test off the dice
  g.fixedDmg = 5;
  const m = quietMonster(g, 'rat', p.x + 1, p.y);
  m.hp = m.maxHp = 200;
  const swing = () => { m.hunting = false; m.asleep = false; const hp = m.hp; g.attack(p, m); return hp - m.hp; };
  g.setDial(1, true);
  assert.equal(swing(), 10, 'Wick in the dark');
  assert.ok(g.s.log.some((l) => l.text === 'You strike out of the dark.'));
  g.setDial(0, true);
  assert.equal(swing(), 10, 'shuttered');
  g.setDial(2, true);
  assert.equal(swing(), 5, 'Open: you are lit');
  g.setDial(1, true);
  g.level.lit[idx(g.level, p.x, p.y)] = 1;
  assert.equal(swing(), 5, 'standing in moss light');
  g.level.lit[idx(g.level, p.x, p.y)] = 0;
  m.hunting = true; const hp = m.hp; g.attack(p, m);
  assert.equal(hp - m.hp, 5, 'not against a monster already hunting you');
});

// ---------- setting the lantern down ----------
test('setting the lantern down: costs a turn, lights its spot, and you fall back to dark sight', () => {
  const g = arena('setdown'), p = g.player;
  const t0 = g.s.turn;
  assert.ok(g.lanternKey());
  assert.equal(g.s.turn, t0 + 1);
  assert.deepEqual({ x: p.lantern.x, y: p.lantern.y, depth: p.lantern.depth, dial: p.lantern.dial }, { x: p.x, y: p.y, depth: 1, dial: 2 });
  const st = g.stats();
  assert.equal(st.lit, false); assert.equal(st.lantern, 'set'); assert.equal(st.notice, UNLIT_NOTICE);
  assert.ok(g.lightSources().some((q) => q.kind === 'setLantern'));
  assert.equal(g.setDial(3), false, 'cannot reach the dial');
  // It still burns oil.
  const oil = p.oil; g.wait(); assert.ok(p.oil < oil);
  // Walk off and come back: g picks it up.
  p.x += 3; g.afterMove();
  assert.equal(g.lanternKey(), false, 'too far away to pick up');
  p.x -= 3; g.afterMove();
  assert.ok(g.pickup());
  assert.equal(p.lantern, null);
  assert.equal(g.stats().lit, true); assert.equal(p.dial, 2);
});

test('lightMap: the set-down lantern lights its radius (2) and a wall blocks it', () => {
  const g = arena('lightmap'), p = g.player, lv = g.level;
  g.setDial(1, true); // radius 3
  g.setLantern();
  const L = { x: p.lantern.x, y: p.lantern.y };
  p.x -= 6; g.afterMove();
  let map = g.lightMap();
  assert.equal(map[idx(lv, L.x + 3, L.y)], 2);
  assert.equal(map[idx(lv, L.x + 5, L.y)], 0, 'beyond the radius');
  assert.ok(g.isLitAt(L.x + 2, L.y + 1));
  lv.tiles[idx(lv, L.x + 1, L.y)] = T.WALL; lv.version++; g.lightDirty();
  map = g.lightMap();
  assert.equal(map[idx(lv, L.x + 1, L.y)], 2, 'the wall face is lit');
  assert.equal(map[idx(lv, L.x + 3, L.y)], 0, 'behind the wall is dark');
  assert.ok(g.unlitAt(L.x + 3, L.y));
  // You can see into its pool of light from the dark.
  assert.ok(g.vis[idx(lv, L.x, L.y + 1)], 'lit tile in view');
});

test('a monster that sees the set-down lantern but not you goes to the lantern, not to you', () => {
  const g = arena('bait'), p = g.player;
  g.setDial(2, true);
  g.setLantern();
  const L = { x: p.lantern.x, y: p.lantern.y };
  p.x = L.x - 5; g.afterMove();
  const m = quietMonster(g, 'rat', L.x + 5, L.y);
  g.monsterTurn(m);
  assert.ok(!m.hunting, 'it has not noticed you, 10 tiles off in the dark');
  assert.ok(m.investigate && m.investigate.x === L.x && m.investigate.y === L.y, 'it is going to look at the lantern');
  assert.equal(g.awarenessOf(m), 'investigating');
  const d0 = Math.max(Math.abs(m.x - L.x), Math.abs(m.y - L.y));
  for (let k = 0; k < 3; k++) g.monsterTurn(m);
  assert.ok(Math.max(Math.abs(m.x - L.x), Math.abs(m.y - L.y)) < d0, 'it walks towards the lantern');
  assert.ok(!m.hunting);
});

test('leaving the level with the lantern down: it stays, you are lanternless, and it is there when you come back', () => {
  const g = arena('leave'), p = g.player;
  g.setLantern();
  const L = { ...p.lantern };
  g.enterLevel(2);
  assert.ok(g.s.log.some((l) => /leave your lantern burning behind you/.test(l.text)));
  assert.equal(g.stats().lit, false);
  assert.equal(g.lanternWhere(), `in ${g.placeName?.(1) ?? 'depth 1'}`);
  assert.equal(g.setLanternHere(), null);
  g.enterLevel(1, { arrive: 'up' });
  assert.ok(g.setLanternHere());
  p.x = L.x; p.y = L.y; g.afterMove();
  assert.ok(g.lanternKey());
  assert.equal(g.stats().lit, true);
});

test('the set-down lantern goes dark when the oil runs out, and stays dark until picked up', () => {
  const g = arena('dry'), p = g.player;
  g.setLantern();
  p.oil = 1;
  g.wait(); g.wait();
  assert.equal(p.oil, 0);
  assert.equal(g.setLanternHere().burning, false);
  assert.ok(!g.lightSources().some((q) => q.kind === 'setLantern'));
  assert.ok(g.takeLantern());
  assert.equal(g.stats().lit, false);
});

test('save and load with the lantern set down', () => {
  const g = arena('save'), p = g.player;
  g.setDial(1, true);
  g.setLantern();
  p.x -= 4; g.afterMove();
  const h = roundTrip(g);
  assert.deepEqual(h.player.lantern, g.player.lantern);
  assert.equal(h.player.dial, 1);
  assert.ok(h.lightSources().some((q) => q.kind === 'setLantern'));
  assert.equal(h.stats().lit, false);
  h.player.x += 4; h.afterMove();
  assert.ok(h.takeLantern());
  assert.equal(h.player.dial, 1);
});

test('the lantern says where it is', () => {
  assert.equal(compass(-1, -1), 'north-west');
  assert.equal(compass(0, 3), 'south');
  assert.equal(compass(5, -1), 'east');
  const g = arena('where'), p = g.player;
  g.setLantern();
  p.x += 6; p.y += 1; g.afterMove();
  assert.equal(g.lanternWhere(), '6 tiles west');
});

// ---------- noise and awareness ----------
test('noise wakes a sleeper at distance 2 at least sometimes over 50 seeds, and never beyond its radius', () => {
  let woke = 0, farWoke = 0;
  const g = arena('noise'), p = g.player;
  for (let s = 0; s < 50; s++) {
    g.s.monsters = [];
    g.rng = new Rng(1000 + s);
    const a = quietMonster(g, 'rat', p.x + 2, p.y, { asleep: true });
    const b = quietMonster(g, 'rat', p.x + 6, p.y, { asleep: true });
    g.noise(p.x, p.y, 5, 'test');
    if (!a.asleep) woke++;
    if (!b.asleep) farWoke++;
  }
  assert.ok(woke > 5 && woke < 50, `woke ${woke} of 50`);
  assert.equal(farWoke, 0);
});

test('an awake monster that hears a noise comes to look, then forgets', () => {
  const g = arena('listen'), p = g.player;
  g.setDial(0, true);
  const m = quietMonster(g, 'rat', p.x + 10, p.y + 1);
  g.noise(p.x + 4, p.y, 9, 'test');
  assert.deepEqual([m.investigate.x, m.investigate.y], [p.x + 4, p.y]);
  assert.equal(g.awarenessOf(m), 'investigating');
  for (let k = 0; k < 40 && m.investigate; k++) g.monsterTurn(m);
  assert.ok(!m.investigate || m.hunting, 'done looking (or it found you)');
  // Badges for the others.
  const z = quietMonster(g, 'rat', p.x + 8, p.y - 1, { asleep: true });
  assert.equal(g.awarenessOf(z), 'asleep');
  const h = quietMonster(g, 'rat', p.x + 9, p.y - 1, { hunting: true });
  assert.equal(g.awarenessOf(h), 'hunting');
});

test('noise from play: doors, fighting and shattering flasks', () => {
  const g = arena('noises'), p = g.player;
  const heard = [];
  g.reg = { ...g.reg, hooks: { ...g.reg.hooks, noise: [(gg, x, y, r, kind) => heard.push([kind, r])] } };
  const m = quietMonster(g, 'rat', p.x + 1, p.y); m.hp = m.maxHp = 100;
  g.attack(p, m);
  assert.ok(heard.some(([k, r]) => k === 'melee' && r === 5));
  const lv = g.level;
  lv.tiles[idx(lv, p.x - 1, p.y)] = T.DOOR;
  g.move(-1, 0);
  assert.ok(heard.some(([k, r]) => k === 'door' && r === 4));
  const flask = g.makeItem('oil', { qty: 1 }); p.inv.push(flask);
  g.throwItem(flask.id, p.x + 5, p.y + 2);
  assert.ok(heard.some(([k, r]) => k === 'shatter' && r === 8));
});

test('Wick halves and Blaze doubles a sleeper’s chance to wake from your light', () => {
  const g = arena('wake');
  const st = (n) => { g.setDial(n, true); return g.stats(); };
  assert.equal(g.wakeMult(st(1)), 0.5);
  assert.equal(g.wakeMult(st(2)), 1);
  assert.equal(g.wakeMult(st(3)), 2);
  // ...and wanderers come sooner the brighter you burn.
  const w = [0, 1, 2, 3].map((n) => { g.setDial(n, true); return g.wanderEvery(260); });
  assert.ok(w[0] > w[1] && w[1] > w[2] && w[2] > w[3]);
  assert.equal(Math.round(w[2]), 260);
});

test('events: hit, miss and moved fire with their arguments', () => {
  const g = arena('events'), p = g.player, got = [];
  g.reg = { ...g.reg, hooks: { ...g.reg.hooks, hit: [(gg, a, d, dmg) => got.push(['hit', dmg])], miss: [() => got.push(['miss'])], moved: [(gg, who, fx, fy) => got.push(['moved', who === p, fx, fy])] } };
  const x0 = p.x, y0 = p.y;
  g.move(-1, 0);
  assert.ok(got.some((e) => e[0] === 'moved' && e[1] && e[2] === x0 && e[3] === y0));
  const m = quietMonster(g, 'rat', p.x + 1, p.y); m.hp = m.maxHp = 100;
  g.hitChance = () => 1; g.attack(p, m);
  g.hitChance = () => 0; m.asleep = false; g.attack(p, m);
  assert.ok(got.some((e) => e[0] === 'hit') && got.some((e) => e[0] === 'miss'));
});

// ---------- review fixes ----------
test('a set-down lantern that ran dry stays dark when you find oil again, until you pick it up', () => {
  const g = arena('dry-refill'), p = g.player;
  g.setLantern();
  const L = { ...p.lantern };
  p.x = L.x - 5; g.afterMove();
  p.oil = 1; g.wait(); g.wait();
  assert.equal(p.oil, 0);
  p.oil = 500; // a flask, a lampblood, a shrine, a town refill
  g.lightDirty();
  assert.ok(!g.lightSources().some((q) => q.kind === 'setLantern'), 'still dark');
  assert.equal(g.setLanternHere().burning, false);
  g.wait(); g.wait();
  assert.equal(p.oil, 500, 'a dark lantern burns nothing');
  // ...even from another depth.
  g.enterLevel(2);
  g.wait();
  assert.equal(p.oil, 500);
  g.enterLevel(1, { arrive: 'up' });
  p.x = L.x; p.y = L.y; g.afterMove();
  assert.ok(g.takeLantern());
  assert.equal(g.stats().lit, true, 'picked up, with oil, it lights again');
  assert.equal(p.lantern, null);
});

test('snuffers and drains leave a set-down lantern alone: lanternOn is false while it is down', () => {
  const g = arena('snuff-set'), p = g.player;
  g.setDial(2, true);
  g.setLantern();
  assert.equal(p.lanternOn, false);
  assert.equal(p.lantern.dial, 2);
  assert.equal(g.stats().dial, 2, 'the dial reads the lantern on the floor');
  p.x -= 6; g.afterMove();
  const w = quietMonster(g, 'hush', p.x + 1, p.y);
  const oil = p.oil;
  g.abilityHit(w, 3);
  assert.equal(p.oil, oil, 'no oil is spilled from a lantern you are not holding');
  assert.ok(!g.s.log.some((l) => /cold hand over your lantern/.test(l.text)));
  g.syncDial();
  assert.equal(p.lanternOn, false);
  assert.equal(p.lantern.dial, 2, 'syncDial leaves the set lantern be');
  p.x += 6; g.afterMove();
  assert.ok(g.takeLantern());
  assert.equal(p.lanternOn, true);
  assert.equal(p.dial, 2);
});

test('the Gloamcloak: shuttered, only adjacent monsters see you; at Wick it caps the notice range at 4', () => {
  const g = arena('cloak'), p = g.player;
  g.setDial(1, true);
  let L = g.lanternStats(0, true);
  assert.equal(L.notice, 4);
  assert.equal(L.unseen, false);
  g.setDial(0, true);
  L = g.lanternStats(0, true);
  assert.equal(L.unseen, true);
  // In play: at Wick with the cloak, seen at 1-4, never at 5-8.
  g.setDial(1, true);
  const st = { ...g.stats(), ...g.lanternStats(0, true) };
  const rat = quietMonster(g, 'rat', p.x + 1, p.y);
  const seen = [];
  for (let d = 1; d <= 8; d++) seen.push(g.noticePlayer(rat, st, d, true));
  assert.deepEqual(seen, [true, true, true, true, false, false, false, false]);
  // Shuttered with the cloak: only right beside you.
  g.setDial(0, true);
  const st0 = { ...g.stats(), ...g.lanternStats(0, true) };
  const seen0 = [];
  for (let d = 1; d <= 8; d++) seen0.push(g.noticePlayer(rat, st0, d, true));
  assert.deepEqual(seen0, [true, false, false, false, false, false, false, false]);
  // Out of oil, or with the lantern set down, the cloak hides you as if shuttered.
  g.setDial(2, true);
  const oil = p.oil; p.oil = 0;
  assert.equal(g.lanternStats(0, true).unseen, true, 'out of oil: unseen');
  p.oil = oil;
  assert.equal(g.lanternStats(0, true).unseen, false, 'Open and burning: seen');
  g.setLantern();
  assert.equal(g.lanternStats(0, true).unseen, true, 'lantern set down: unseen');
});

test('the notice filter is never asked with a null monster', () => {
  let nulls = 0;
  const strict = { name: 'strict', setup(api) { api.filter('notice', (g, r, m) => { if (!m) nulls++; return g.mdef(m).id === 'bat' ? r * 2 : r; }); } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [strict]);
  const g = arena('strict', r2);
  const err = console.error; let errs = 0; console.error = () => errs++;
  try {
    g.stats(); g.lightMap(); g.wanderEvery(100);
    const m = quietMonster(g, 'bat', g.player.x + 20, g.player.y);
    g.monsterTurn(m);
    for (let k = 0; k < 5; k++) g.wait();
  } finally { console.error = err; }
  assert.equal(nulls, 0);
  assert.equal(errs, 0);
});

test('invisibility hides you except from something right beside you (main’s rule, kept)', () => {
  const g = arena('invis'), p = g.player;
  g.setDial(3, true);
  p.status.invisible = 20;
  const st = g.stats();
  const rat = quietMonster(g, 'rat', p.x + 1, p.y);
  assert.equal(g.noticePlayer(rat, st, 1, true), true);
  assert.equal(g.noticePlayer(rat, st, 2, true), false);
});

test('a lantern burning on the floor at Blaze draws wanderers like one in your hand', () => {
  const g = arena('wander-set'), p = g.player;
  g.setDial(3, true);
  const carried = g.wanderEvery(300);
  g.setLantern();
  p.x -= 6; g.afterMove();
  assert.equal(g.wanderEvery(300), carried);
  g.enterLevel(2);
  assert.equal(g.wanderEvery(300), 300 / DIAL[0].wander, 'on another level it draws nothing here');
});

test('walkableAt is asked with the monster being placed (summons, blink, wanderers, packs)', () => {
  const whos = [];
  const spy = { name: 'spy', setup(api) { api.filter('walkable', (g, ok, x, y, who) => { if (who && who !== g.player) whos.push(who.type); return ok; }); } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [spy]);
  const g = arena('who', r2);
  whos.length = 0;
  const spot = g.freeNear(g.player.x + 3, g.player.y, 2, { type: 'rat' });
  assert.ok(spot);
  assert.ok(whos.includes('rat'));
  whos.length = 0;
  g.s.wanderers = 0; g.s.turn = 1000;
  const n0 = g.s.monsters.length;
  for (let k = 0; k < 400 && g.s.monsters.length === n0; k++) g.maybeWander();
  if (g.s.monsters.length > n0) assert.ok(whos.length > 0, 'the wanderer spot picker asks with the monster');
});

test('a filter that blocks a floor tile keeps summoned and wandering monsters off it', () => {
  const block = { name: 'block', setup(api) { api.filter('walkable', (g, ok, x, y, who) => (who && who !== g.player && x >= 23 ? false : ok)); } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [block]);
  const g = arena('block', r2);
  for (let k = 0; k < 30; k++) { const s = g.freeNear(25, 19, 3, { type: 'rat' }); if (s) assert.ok(s.x < 23); }
});

test('investigating monsters path on a fresh map each turn (a door opened mid-walk is used)', () => {
  const g = arena('stepcache'), lv = g.level;
  const m = quietMonster(g, 'rat', 40, 19);
  // A wall right across the hall at x 30, with one closed door at (30, 14).
  for (let y = 14; y <= 24; y++) lv.tiles[idx(lv, 30, y)] = T.WALL;
  lv.tiles[idx(lv, 30, 24)] = T.FLOOR;
  g.lightDirty();
  assert.ok(g.stepTo(m, 26, 19));
  const before = { x: m.x, y: m.y };
  // Open a gap next to the monster's path without bumping lv.version.
  lv.tiles[idx(lv, 30, 19)] = T.FLOOR;
  g.s.turn++;
  m.x = 32; m.y = 19;
  assert.ok(g.stepTo(m, 26, 19));
  assert.equal(m.x, 31, 'it walks straight through the new gap');
  void before;
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
