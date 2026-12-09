#!/usr/bin/env node
// Tests for ice (roadmap group 4, "Frost breath freezes water"): the gloom
// drake's breath emits 'freeze' on the water it crosses, and the ice pack turns
// those cells to T.ICE for FREEZE_TURNS. Engine in src/ice.js, numbers in
// src/data/ice.js (ICE), the pack in src/packs/ice.js.
// Run with: node tools/test-ice.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx, LAYERS } from '../src/mapgen.js';
import { ICE } from '../src/data/ice.js';
import { FREEZE_TURNS } from '../src/data/tells.js';
import { FIRE_SPLASH } from '../src/landmarks.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { TUNING, FIXED } from '../src/data/tuning.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { HELP_TABS } from '../src/ui-help.js';
import { makeRegistry, Bot } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A lit open hall (x 2-69, y 2-37) at depth 3 with a canal three wide down
// x 34-36, nothing in it, you at (30, 20) (the hall of tools/test-spill.mjs).
function hall(seed = 'ice', canal = true) {
  const g = new Game(reg).newRun(seed, 'wanderer');
  g.enterLevel(3);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  lv.tiles.fill(T.WALL); lv.lit.fill(1); lv.seen.fill(0);
  for (let y = 2; y <= 37; y++) for (let x = 2; x <= 69; x++) { lv.tiles[idx(lv, x, y)] = T.FLOOR; lv.seen[idx(lv, x, y)] = 1; }
  if (canal) for (let y = 2; y <= 37; y++) for (let x = 34; x <= 36; x++) lv.tiles[idx(lv, x, y)] = T.CANAL;
  lv.traps = []; lv.specials = []; lv.gutters = []; lv.landmark = null; lv.fuses = [];
  delete lv.umbral; delete lv.umbralLit; delete lv.hollow; delete lv.darkZones; delete lv.lamp;
  lv.start = { x: 4, y: 4 }; lv.stairs = { x: 66, y: 35 }; lv.tiles[idx(lv, 66, 35)] = T.STAIRS;
  delete lv.surf; delete lv.surfT; delete lv.ice; delete lv.iceT;
  g.player.x = 30; g.player.y = 20; g.player.hp = g.player.maxHp = 400;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const still = (g, type, x, y) => { const m = g.spawn(type, x, y, { asleep: true }); m.status.asleep = 999; m.energy = 0; m.hp = m.maxHp = 300; return m; };
const pass = (g, n = 1) => { for (let i = 0; i < n; i++) g.wait(); };
const band = (y0, y1, x0 = 34, x1 = 36) => { const out = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]); return out; };
const tile = (g, x, y) => g.level.tiles[idx(g.level, x, y)];

// ---------- freezing ----------
test('the data: FREEZE_TURNS 10, ICE numbers, an ice tile anything can walk on, layers that save', () => {
  assert.equal(FREEZE_TURNS, 10);
  assert.deepEqual(ICE, { chill: '1d6', push: 2, thin: 3 });
  assert.equal(T.ICE, 35);
  assert.ok(TILE[T.ICE].walk && TILE[T.ICE].see);
  assert.ok(LAYERS.includes('ice') && LAYERS.includes('iceT'));
  assert.equal(TUNING.ICE, ICE, 'ICE is on --tune');
  assert.ok(FIXED.FREEZE_TURNS);
});

test('a drake breathing across a canal freezes the water it crosses, with a sound, a line and a Lore entry', () => {
  const g = hall(), lv = g.level, p = g.player;
  p.x = 32; p.y = 20; g.afterMove();
  const dr = g.spawn('drake', 38, 20, { hunting: true }); dr.energy = 0; dr.target = { x: p.x, y: p.y };
  g.startTell(dr, g.tellDef(dr, 'breath'));
  assert.ok(dr.tell.cells.some(([x, y]) => x === 35 && y === 20), 'the breath crosses the canal');
  dr.tell.due = g.s.turn;
  g.resolveTell(dr);
  for (const x of [34, 35, 36]) assert.equal(tile(g, x, 20), T.ICE, `(${x}, 20) froze`);
  assert.equal(tile(g, 35, 19), T.CANAL, 'only the cells the breath crossed');
  assert.equal(g.iceUnder(35, 20), T.CANAL);
  assert.equal(g.iceAt(35, 20), FREEZE_TURNS);
  const fx = g.fx.find((e) => e.t === 'freeze');
  assert.ok(fx && fx.cells.length === 3, 'a freeze effect on the cells you can see');
  assert.ok(SOUNDS[FX_SOUNDS.freeze] && SOUNDS[FX_SOUNDS.thaw], 'freeze and thaw have sounds');
  assert.ok(g.s.log.some((l) => /canal freezes over/.test(l.text)));
  assert.ok(g.s.log.some((l) => /Frozen water/.test(l.text)), 'the Lore entry is found');
});

test('out of sight, water still freezes, but there is no effect and no line', () => {
  const g = hall(), lv = g.level;
  lv.lit.fill(0); g.player.x = 4; g.player.y = 4; g.afterMove();
  const n = g.freezeWater(band(30, 30), 10);
  assert.equal(n, 3);
  assert.ok(!g.fx.some((e) => e.t === 'freeze'));
  assert.ok(!g.s.log.some((l) => /freezes/.test(l.text)));
});

test('a swimmer caught in a freezing canal takes cold damage and is forced out', () => {
  const g = hall();
  const leech = still(g, 'leech', 35, 20);
  g.freezeWater(band(19, 21), 10);
  assert.ok(leech.hp < 300, 'cold damage');
  assert.ok(leech.hp >= 300 - 6, 'ICE.chill is 1d6');
  assert.notEqual(tile(g, leech.x, leech.y), T.ICE, 'it is out');
  assert.ok(Math.max(Math.abs(leech.x - 35), Math.abs(leech.y - 20)) <= ICE.push);
  assert.ok(g.s.log.some((l) => /forced out/.test(l.text)));
});

test('with nowhere free within ICE.push steps, a swimmer is left standing on the ice', () => {
  const g = hall();
  const leech = still(g, 'leech', 35, 20);
  g.freezeWater(band(16, 24), 10); // ice four steps along the canal either way
  // Floor two steps off, at x 33 or 37, is free, so it gets out...
  assert.notEqual(tile(g, leech.x, leech.y), T.ICE);
  // ...but in a canal walled in on both sides, it cannot.
  const h = hall('ice-walled'), lv = h.level;
  for (let y = 2; y <= 37; y++) { lv.tiles[idx(lv, 33, y)] = T.WALL; lv.tiles[idx(lv, 37, y)] = T.WALL; }
  const l2 = still(h, 'leech', 35, 20);
  h.freezeWater(band(17, 23), 10);
  assert.deepEqual([l2.x, l2.y], [35, 20]);
  assert.equal(tile(h, 35, 20), T.ICE);
  assert.ok(h.s.log.some((l) => /stranded on the ice/.test(l.text)));
});

test('you, swimming, are heaved out onto dry ground, and your shutter opens again', () => {
  const g = hall(), p = g.player;
  p.x = 33; p.y = 20; g.afterMove();
  g.move(1, 0);
  assert.ok(g.inCanal() && p.swim, 'swimming');
  const hp = p.hp;
  g.freezeWater(band(18, 22), 10);
  assert.ok(p.hp < hp, 'cold');
  assert.ok(!g.inCanal() && !p.swim, 'out of the water');
  assert.notEqual(tile(g, p.x, p.y), T.ICE);
  assert.ok(g.s.log.some((l) => /heaves you out/.test(l.text)));
});

test('shallow water freezes too, nobody is forced out of it, and it thaws back to shallow water', () => {
  const g = hall('ice-shallow', false), lv = g.level;
  for (const [x, y] of band(20, 20, 40, 42)) lv.tiles[idx(lv, x, y)] = T.WATER;
  const gob = still(g, 'goblin', 41, 20);
  assert.equal(g.freezeWater(band(20, 20, 38, 44), 4), 3, 'only the water');
  assert.equal(tile(g, 41, 20), T.ICE);
  assert.deepEqual([gob.x, gob.y, gob.hp], [41, 20, 300], 'standing in ankle-deep water is no swim');
  pass(g, 4);
  assert.equal(tile(g, 41, 20), T.WATER);
  assert.equal(lv.ice, undefined, 'the layers are dropped when the last ice goes');
});

test('things that cannot swim cross canal ice; when it thaws they scramble out, and you go in', () => {
  const g = hall(), p = g.player;
  const gob = still(g, 'goblin', 33, 20);
  assert.equal(g.walkableAt(35, 20, gob), false, 'a goblin cannot enter the canal');
  g.freezeWater(band(19, 21), 3);
  assert.equal(g.walkableAt(35, 20, gob), true, 'but it can walk the ice');
  g.moveMonster(gob, 34, 20); g.moveMonster(gob, 35, 20);
  p.x = 35; p.y = 21; g.afterMove();
  pass(g, 2);
  assert.equal(tile(g, 35, 20), T.ICE, 'still holding');
  assert.equal(g.iceLook(35, 20).thin, true, 'thin now');
  pass(g, 1);
  assert.equal(tile(g, 35, 20), T.CANAL, 'thawed');
  assert.notEqual(tile(g, gob.x, gob.y), T.CANAL, 'the goblin scrambled out');
  assert.ok(g.inCanal() && p.swim, 'you are in the canal');
  assert.ok(g.s.log.some((l) => /gives way under you/.test(l.text)));
  assert.ok(g.fx.some((e) => e.t === 'thaw'));
});

test('ice takes no oil and no fire, carries no lightning, and fire melts it at once', () => {
  const g = hall();
  g.freezeWater(band(18, 22), 10);
  assert.equal(g.addSurface(35, 20, 'oil'), null);
  assert.equal(g.addSurface(35, 20, 'fire'), null);
  assert.equal(g.addSurface(35, 20, 'smoke'), 'smoke', 'smoke drifts over it');
  assert.equal(g.wetAt(35, 20), false, 'no conduction');
  // A fire splash melts what it reaches.
  g.splash(35, 20, 1, () => {}, [...FIRE_SPLASH][0]);
  for (const [x, y] of band(19, 21)) assert.equal(tile(g, x, y), T.CANAL, `(${x}, ${y}) melted`);
  assert.equal(tile(g, 35, 22), T.ICE, 'outside the splash it holds');
  assert.ok(g.s.log.some((l) => /fire melts the ice/.test(l.text)));
  assert.ok(g.fx.some((e) => e.t === 'thaw' && e.melt));
  // A tinderstick melts the cell it lands on.
  assert.equal(g.lightTile(35, 22), null);
  assert.equal(tile(g, 35, 22), T.CANAL);
});

test('a kept level thaws while you are away, and a monster left on canal ice is put ashore', () => {
  const g = hall();
  g.freezeWater(band(18, 22), 10);
  const gob = still(g, 'goblin', 35, 20);
  pass(g);
  g.enterLevel(4);
  g.s.turn += 50;
  g.enterLevel(3, { arrive: 'up' });
  pass(g);
  assert.equal(tile(g, 35, 20), T.CANAL);
  assert.equal(g.level.ice, undefined);
  const m = g.s.monsters.find((q) => q.id === gob.id);
  if (m) assert.notEqual(tile(g, m.x, m.y), T.CANAL, 'not left in water it cannot swim');
});

test('a save with ice on the floor loads, and thaws the same', () => {
  const g = hall();
  g.freezeWater(band(14, 26), 6);
  still(g, 'goblin', 35, 15);
  pass(g, 2);
  const save = JSON.parse(JSON.stringify(g));
  const h = new Game(reg, save);
  assert.deepEqual(h.level.ice, g.level.ice);
  assert.deepEqual(h.level.iceT, g.level.iceT);
  assert.equal(tile(h, 35, 20), T.ICE);
  for (let i = 0; i < 6; i++) {
    g.wait(); h.wait();
    assert.deepEqual(h.level.iceT || null, g.level.iceT || null, `turn ${i}`);
    assert.deepEqual([...h.level.tiles], [...g.level.tiles], `tiles, turn ${i}`);
  }
  assert.equal(g.level.ice, undefined, 'all thawed');
  assert.equal(h.rng.s, g.rng.s);
});

test('travel keeps off thin ice over a canal when there is another way; the tooltip reads it', () => {
  const g = hall(), p = g.player, lv = g.level;
  // A bridge at y 30, and ice at y 20 that has only ICE.thin turns left.
  for (let x = 34; x <= 36; x++) lv.tiles[idx(lv, x, 30)] = T.BRIDGE;
  g.freezeWater(band(20, 20), ICE.thin);
  g.afterMove();
  const goal = (x, y) => x === 40 && y === 20;
  const path = g.pathTo(goal);
  assert.ok(path && !path.some(([x, y]) => tile(g, x, y) === T.ICE), 'round by the bridge');
  // With more turns left, the ice is the short way.
  g.freezeWater(band(20, 20), 10);
  assert.ok(g.pathTo(goal).some(([x, y]) => tile(g, x, y) === T.ICE), 'over the ice');
  const look = g.iceLook(35, 20);
  assert.deepEqual(look, { under: 'canal', turns: 10, thin: false, canal: true });
  assert.equal(g.iceLook(30, 20), null);
});

// ---------- teaching ----------
test('teaching: a once-only hint on seeing ice, a Help line, the tells line in What\'s new', () => {
  const g = hall();
  const hint = HINTS.find((h) => h.id === 'ice');
  assert.ok(hint, 'an ice hint');
  assert.equal(hint.when(g, { t: 'tick' }), false);
  g.freezeWater(band(20, 20), 10);
  g.afterMove();
  assert.equal(hint.when(g, { t: 'tick' }), true, 'seen the same turn it froze');
  const city = HELP_TABS.find((t) => t.id === 'city').html({});
  assert.match(city, /<b>ice<\/b>/);
  assert.match(WHATS_NEW.find((w) => w.id === 'tells').text, /freezes the water/);
});

// ---------- the bot ----------
test('the bot steps off canal ice that is about to thaw', () => {
  const g = hall(), p = g.player;
  g.freezeWater(band(18, 22), 2);
  p.x = 35; p.y = 20; g.afterMove();
  const bot = new Bot(g);
  bot.step(); bot.step(); // two steps to the bank, before it gives way
  assert.notEqual(tile(g, p.x, p.y), T.ICE, 'off the ice');
  assert.ok(!g.inCanal(), 'and not in the water');
  assert.equal(bot.notes.leftIce, 2);
  assert.ok(!bot.notes.dunked);
});

test('the bot keeps off canal ice while it keeps out of the water, and is never stranded by a thaw', () => {
  const g = hall('ice-bot'), p = g.player, lv = g.level;
  lv.canals = [{ bridges: [], across: false }];
  g.addToInventory(g.makeItem('oil', { qty: 3 }));
  const bot = new Bot(g);
  g.freezeWater(band(2, 37), 10); // the whole canal: an ice bridge everywhere
  g.afterMove();
  bot.step();
  assert.equal(g.avoidWater, true, 'it is keeping dry');
  const path = bot.pathIgnoringMonsters((x, y) => x === 40 && y === 20);
  assert.ok(!path || !path.some(([x, y]) => tile(g, x, y) === T.ICE), 'no route over canal ice while dry');
  // Play on: it must still get to the far side (by ice, a thaw and a swim, or the stairs) and not stall.
  let crossed = false;
  for (let k = 0; k < 600 && !g.s.over && g.s.depth === 3; k++) {
    bot.step();
    if (g.player.hp < g.player.maxHp / 2) g.player.hp = g.player.maxHp;
    if (p.x > 36) crossed = true;
  }
  if (process.env.ICE_TRACE) console.log(bot.notes, bot.lastReason, g.s.turn);
  assert.ok(crossed || g.s.depth !== 3, `it crossed the canal (at ${p.x}, ${p.y}, turn ${g.s.turn})`);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
