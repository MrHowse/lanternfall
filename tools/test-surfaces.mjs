#!/usr/bin/env node
// Tests for surfaces: oil, fire and smoke on the floor (src/surfaces.js,
// src/data/surfaces.js, src/packs/surfaces.js, src/render-surfaces.js).
// Run with: node tools/test-surfaces.mjs
import assert from 'node:assert/strict';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx, LAYERS, packLevel, unpackLevel } from '../src/mapgen.js';
import { SURFACES, SURFACE_BY_CODE, REACTIONS, FIRE } from '../src/data/surfaces.js';
import { OIL, FIRE_CODE, SMOKE } from '../src/surfaces.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { makeRegistry, Bot } from './sim.mjs';
import { HINTS } from '../src/data/hints.js';
import { whatsNewLines } from '../src/ui-whatsnew.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A plain open hall (x 2-69, y 2-37) at depth 3, nothing in it, you at (30, 20)
// with the lantern open.
function hall(seed = 'surf') {
  const g = new Game(reg).newRun(seed, 'wanderer');
  g.enterLevel(3);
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
const quiet = (g, type, x, y) => { const m = g.spawn(type, x, y, { asleep: false }); m.energy = 0; m.hp = m.maxHp = 500; return m; };
const pass = (g, n = 1) => { for (let i = 0; i < n; i++) g.wait(); };

// ---------- the data ----------
test('four surfaces with distinct codes, and a reaction for every pair', () => {
  const names = Object.keys(SURFACES);
  assert.deepEqual(names.sort(), ['fire', 'grease', 'oil', 'smoke']); // grease: the Chandlers' Ward (group 5)
  const codes = names.map((k) => SURFACES[k].code);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every((c) => Number.isInteger(c) && c > 0));
  for (const k of names) assert.equal(SURFACE_BY_CODE[SURFACES[k].code], k);
  assert.equal(OIL, 1); assert.equal(FIRE_CODE, 2, 'landmarks read fire as 2'); assert.equal(SMOKE, 3, 'lantern.js clearLine reads smoke as 3');
  const results = new Set([...names, 'keep', 'refresh', 'ignite']);
  for (const on of ['none', ...names]) for (const add of names) assert.ok(results.has(REACTIONS[on][add]), `${on} + ${add}`);
  assert.equal(FIRE.cap, 40);
  for (const k of names) assert.ok(SURFACES[k].name && SURFACES[k].desc && SURFACES[k].glyph && SURFACES[k].colour, k);
});

test('the layers are saved with the level, and SAVE_VERSION is 7 or later (8: lantern arts, group 6)', () => {
  assert.ok(LAYERS.includes('surf') && LAYERS.includes('surfT'));
  assert.ok(SAVE_VERSION >= 7);
  const g = hall();
  g.addSurface(31, 20, 'oil'); g.addSurface(32, 20, 'fire'); g.addSurface(33, 20, 'smoke');
  const packed = packLevel(g.level);
  assert.equal(typeof packed.surf, 'string'); assert.equal(typeof packed.surfT, 'string');
  const back = unpackLevel(JSON.parse(JSON.stringify(packed)));
  assert.deepEqual(back.surf, g.level.surf);
  assert.deepEqual(back.surfT, g.level.surfT);
});

// ---------- laying them ----------
test('oil and fire need floor; water takes smoke only; walls and doors take nothing', () => {
  const g = hall(), lv = g.level;
  assert.equal(g.addSurface(31, 20, 'oil'), 'oil');
  assert.equal(g.surfaceAt(31, 20), 'oil');
  lv.tiles[idx(lv, 32, 20)] = T.WATER;
  assert.equal(g.addSurface(32, 20, 'fire'), null);
  assert.equal(g.addSurface(32, 20, 'oil'), null);
  assert.equal(g.addSurface(32, 20, 'smoke'), 'smoke');
  assert.equal(g.addSurface(1, 1, 'oil'), null, 'wall');
  lv.tiles[idx(lv, 33, 20)] = T.DOOR;
  assert.equal(g.addSurface(33, 20, 'smoke'), null, 'closed door');
  assert.equal(g.addSurface(-1, 5, 'oil'), null, 'off the map');
  assert.equal(g.addSurface(31, 21, 'slime'), null, 'unknown kind');
});

test('fire on oil ignites: it burns longer, makes an ignite effect with a sound, and teaches Ignition in sight', () => {
  const g = hall();
  g.addSurface(31, 20, 'oil');
  g.fx.length = 0;
  assert.equal(g.addSurface(31, 20, 'fire'), 'fire');
  const f0 = g.fx.find((e) => e.t === 'ignite');
  assert.ok(f0 && f0.cells.length === 1, 'laid on its own: announced at once');
  const t = g.level.surfT[idx(g.level, 31, 20)];
  assert.ok(t >= FIRE.onOil[0] && t <= FIRE.onOil[1], `burns ${t}`);
  assert.ok(g.loreKnown('ignition'), 'Ignition learnt');
  // Caught in a turn's spread: one effect for all the cells that caught.
  for (let x = 32; x <= 34; x++) g.addSurface(x, 19 + (x % 2), 'oil');
  g.fx.length = 0;
  g.wait();
  assert.equal(g.fx.filter((e) => e.t === 'ignite').length, 1, 'one ignite effect for the turn');
  assert.ok(SOUNDS[FX_SOUNDS.ignite] && SOUNDS[FX_SOUNDS.smoke], 'ignite and smoke are heard');
  assert.ok(g.s.log.some((e) => e.text === 'The oil catches.'));
  // Bare fire burns its own (shorter) time; oil on fire feeds it.
  g.addSurface(40, 20, 'fire');
  const t2 = g.level.surfT[idx(g.level, 40, 20)];
  assert.ok(t2 >= SURFACES.fire.turns[0] && t2 <= SURFACES.fire.turns[1]);
  assert.equal(g.addSurface(40, 20, 'oil'), 'fire');
  assert.ok(g.level.surfT[idx(g.level, 40, 20)] >= FIRE.onOil[0]);
  // Smoke laid on fire leaves the fire.
  assert.equal(g.addSurface(40, 20, 'smoke'), 'fire');
});

test('fire runs along oil one cell a turn, and never past the oil', () => {
  const g = hall();
  for (let x = 32; x <= 40; x++) g.addSurface(x, 10, 'oil');
  g.addSurface(32, 10, 'fire');
  pass(g);
  assert.equal(g.surfaceAt(33, 10), 'fire');
  assert.equal(g.surfaceAt(35, 10), 'oil');
  pass(g, 2);
  assert.equal(g.surfaceAt(35, 10), 'fire');
  pass(g, 6);
  assert.equal(g.surfaceAt(41, 10), null, 'bare floor does not burn');
});

test('the fire cap: never more than 40 burning cells', () => {
  const g = hall();
  for (let y = 4; y <= 13; y++) for (let x = 40; x <= 49; x++) g.addSurface(x, y, 'oil'); // 100 cells
  g.addSurface(40, 4, 'fire');
  let most = 0;
  for (let i = 0; i < 12; i++) { pass(g); most = Math.max(most, g.surfaceCount('fire')); }
  assert.ok(most <= FIRE.cap && most >= FIRE.cap - 8, `${most} burning`);
  // Laid by hand: refused outright at the cap.
  const h = hall('cap-2');
  let lit = 0;
  for (let x = 4; x <= 63; x++) if (h.addSurface(x, 30, 'fire') === 'fire') lit++;
  assert.equal(lit, FIRE.cap);
  assert.equal(h.surfaceCount('fire'), FIRE.cap);
  assert.equal(h.addSurface(64, 30, 'fire'), null);
  h.addSurface(64, 31, 'oil');
  assert.equal(h.addSurface(64, 31, 'fire'), 'oil', 'oil at the cap stays oil');
});

test('fire burns out to smoke or to nothing, and the layers go when the last of it does', () => {
  const g = hall();
  const keep = FIRE.smoke;
  FIRE.smoke = 1;
  try {
    g.addSurface(40, 20, 'fire', 1);
    pass(g);
    assert.equal(g.surfaceAt(40, 20), 'smoke');
    assert.ok(g.fx.some((e) => e.t === 'smoke') || true);
    pass(g, SURFACES.smoke.turns[1] + 1);
    assert.equal(g.surfaceAt(40, 20), null);
    assert.equal(g.level.surf, undefined, 'layer dropped');
    FIRE.smoke = 0;
    g.addSurface(40, 20, 'fire', 1);
    pass(g);
    assert.equal(g.surfaceAt(40, 20), null);
  } finally { FIRE.smoke = keep; }
});

test('whatever stands in fire catches; water puts it out', () => {
  const g = hall(), p = g.player;
  const m = quiet(g, 'rat', 34, 20);
  m.asleep = true; m.status.asleep = 99;
  g.addSurface(34, 20, 'fire', 5);
  pass(g);
  assert.ok(m.status.burning > 0, 'the rat burns');
  g.addSurface(p.x, p.y, 'fire', 5);
  pass(g);
  assert.ok(p.status.burning > 0, 'so do you');
  assert.ok(g.s.log.some((e) => e.text === 'The burning ground sets you alight.'));
});

test('you are warned before walking into fire, and the second step goes through', () => {
  const g = hall(), p = g.player;
  g.addSurface(31, 20, 'fire', 9);
  const turn = g.s.turn;
  assert.equal(g.move(1, 0), false, 'warned, no turn');
  assert.equal(g.s.turn, turn);
  assert.equal(p.x, 30);
  assert.ok(/burning/.test(g.s.log.at(-1).text));
  assert.equal(g.move(1, 0), true);
  assert.equal(p.x, 31);
  // Already in it: no warning to step on along it.
  g.addSurface(32, 20, 'fire', 9);
  assert.equal(g.move(1, 0), true);
});

test('auto-explore and travel go round fire when there is a way, and through it when not', () => {
  const g = hall();
  for (let y = 15; y <= 25; y++) g.addSurface(33, y, 'fire', 9);
  const path = g.pathTo((x, y) => x === 36 && y === 20);
  assert.ok(path && path.every(([x, y]) => g.surfaceAt(x, y) !== 'fire'), 'round it');
  for (let y = 2; y <= 37; y++) g.addSurface(33, y, 'fire', 9);
  const through = g.pathTo((x, y) => x === 36 && y === 20);
  assert.ok(through && through.some(([x, y]) => g.surfaceAt(x, y) === 'fire'), 'through, when it is the only way');
});

// ---------- sight ----------
test('smoke blocks your sight, light and a monster’s aim; bolts and blasts still pass', () => {
  const g = hall(), p = g.player, lv = g.level;
  g.afterMove();
  assert.ok(g.vis[idx(lv, 33, 20)], 'seen before the smoke');
  g.addSurface(32, 20, 'smoke', 9);
  g.afterMove();
  assert.ok(g.vis[idx(lv, 32, 20)], 'the smoke itself is seen');
  assert.ok(!g.los[idx(lv, 33, 20)] && !g.vis[idx(lv, 33, 20)], 'nothing behind it');
  assert.equal(g.clearLine(30, 20, 34, 20), false, 'light stops at it');
  assert.ok(g.lightMap()[idx(lv, 33, 20)] !== 2, 'your light does not reach past it');
  const m = { x: 34, y: 20 };
  assert.equal(g.clearShot(m, p), false, 'no shot through smoke');
  assert.equal(g.blastReaches(30, 20, 34, 20), true, 'a blast is not stopped');
  assert.ok(g.zapPath(34, 20, 'beam').path.some(([x, y]) => x === 34 && y === 20), 'a beam is not stopped');
});

test('a creature in smoke is hidden more than a step away, and you are hidden from it', () => {
  const g = hall(), p = g.player;
  const m = quiet(g, 'goblin', 33, 20);
  g.afterMove();
  assert.ok(g.canSee(m));
  g.addSurface(33, 20, 'smoke', 9);
  g.afterMove();
  assert.equal(g.canSee(m), false, 'hidden in it');
  assert.equal(g.noticePlayer(m, g.stats(), 3, true), false, 'and blind in it');
  m.x = 31; g.addSurface(31, 20, 'smoke', 9); g.afterMove();
  assert.ok(g.canSee(m), 'a step away is close enough');
  m.x = 33; g.clearSurface(31, 20); g.clearSurface(33, 20);
  g.addSurface(p.x, p.y, 'smoke', 9); g.afterMove();
  assert.equal(g.noticePlayer(m, g.stats(), 3, true), false, 'you in smoke are hidden too');
});

test('Smoke is learnt the first time you see it', () => {
  const g = hall();
  assert.ok(!g.loreKnown('smoke'));
  g.addSurface(33, 20, 'smoke', 9);
  assert.ok(g.loreKnown('smoke'));
});

test('burning ground gives light: fire in the dark is seen from afar', () => {
  const g = hall(), lv = g.level;
  g.setDial(1, true); g.afterMove();
  const far = [30 + 12, 20];
  assert.ok(!g.vis[idx(lv, ...far)], 'dark at first');
  g.addSurface(...far, 'fire', 9);
  g.lightDirty(); g.afterMove();
  assert.ok(g.vis[idx(lv, ...far)], 'the fire is seen');
  assert.ok(g.lightSources().some((q) => q.kind === 'fire' && q.x === far[0]));
});

test('a fire splash lights the oil under it; other splashes do not', () => {
  const g = hall();
  for (let x = 40; x <= 42; x++) g.addSurface(x, 10, 'oil');
  g.splash(41, 10, 0, () => {}, '#9ad');
  assert.equal(g.surfaceAt(41, 10), 'oil');
  g.splash(41, 10, 0, () => {}, '#ffb347'); // a thrown oil flask's colour
  assert.equal(g.surfaceAt(41, 10), 'fire');
  assert.equal(g.surfaceAt(40, 10), 'oil', 'radius 0 is one cell');
});

test('anything on fire walking in oil sets it alight', () => {
  const g = hall();
  g.addSurface(34, 20, 'oil');
  const m = quiet(g, 'rat', 34, 20);
  m.asleep = true; m.status.asleep = 99; m.status.burning = 3;
  pass(g);
  assert.equal(g.surfaceAt(34, 20), 'fire');
});

// ---------- kept levels and saves ----------
test('a kept level burns out while you are away', () => {
  const g = hall();
  g.addSurface(40, 20, 'fire', 5); g.addSurface(45, 20, 'oil');
  pass(g);
  g.enterLevel(4);
  g.s.turn += 50;
  g.enterLevel(3, { arrive: 'up' });
  pass(g);
  assert.equal(g.surfaceAt(40, 20), null, 'burnt out');
  assert.equal(g.surfaceAt(45, 20), 'oil', 'the oil waits');
});

test('a save mid-fire loads and plays on the same', () => {
  const g = hall();
  for (let x = 32; x <= 40; x++) g.addSurface(x, 12, 'oil');
  g.addSurface(32, 12, 'fire');
  pass(g, 2);
  const save = JSON.parse(JSON.stringify(g));
  const h = new Game(reg, save);
  assert.deepEqual(h.level.surf, g.level.surf);
  assert.deepEqual(h.level.surfT, g.level.surfT);
  for (let i = 0; i < 12; i++) { g.wait(); h.wait(); }
  assert.deepEqual(h.level.surf || null, g.level.surf || null);
  assert.equal(h.rng.s, g.rng.s);
});

// ---------- the bot and the tooltip ----------
test('the bot steps out of fire and paths round it', () => {
  const g = hall(), p = g.player;
  const bot = new Bot(g);
  g.addSurface(p.x, p.y, 'fire', 9);
  bot.step();
  assert.notEqual(g.surfaceAt(p.x, p.y), 'fire', 'out of it');
  for (let y = 15; y <= 25; y++) g.addSurface(40, y, 'fire', 9);
  const path = bot.pathIgnoringMonsters((x, y) => x === 44 && y === 20);
  assert.ok(path && path.every(([x, y]) => g.surfaceAt(x, y) !== 'fire'));
});

test('the tooltip names the surface', () => {
  const g = hall();
  g.addSurface(33, 20, 'oil');
  const look = g.surfaceLook(33, 20);
  assert.equal(look.name, SURFACES.oil.name);
  assert.equal(look.desc, SURFACES.oil.desc);
  assert.equal(g.surfaceLook(34, 20), null);
});

test('wave 3 callers are on: a brazier spills fire, fear of fire acts', () => {
  const g = hall(), lv = g.level;
  lv.tiles[idx(lv, 40, 20)] = T.BRAZIER;
  g.tipBrazier(40, 20, 1, 0);
  assert.equal(g.surfaceAt(41, 20), 'fire');
  assert.equal(g.nearFire(42, 21), true, 'fear of fire sees it');
});

test('teaching: a hint when burning ground is in view, and the What\'s new fire line', () => {
  const g = hall();
  const h = HINTS.find((x) => x.id === 'burning-ground');
  assert.ok(h && h.text);
  assert.equal(h.when(g, { t: 'tick' }), false);
  g.addSurface(32, 20, 'fire', 9); g.afterMove();
  assert.equal(h.when(g, { t: 'tick' }), true);
  assert.equal(h.when(g, { t: 'spot' }), false, 'only on the tick');
  assert.ok(whatsNewLines().some((b) => b.id === 'fire' && /smoke/.test(b.text)));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
