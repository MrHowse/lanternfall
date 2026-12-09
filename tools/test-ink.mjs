#!/usr/bin/env node
// Tests for the Inkdark (src/inkdark.js, src/data/inkdark.js, src/packs/inkdark.js):
// night wells, the ink's spread and its frontier, light pushing it back, fire and
// lasting light clearing it, inklings, oil burn and rest, the wanderer clock,
// drawing back while you are away, save and load, the --no-ink switch, the bot,
// the time budget and the teaching.
// Run with: node tools/test-ink.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION, WANDER_EVERY } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx, distanceMap, LAYERS, packLevel, unpackLevel } from '../src/mapgen.js';
import { INK, INK_ENABLED, INKABLE, INKLING, INK_WORDS } from '../src/data/inkdark.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { explainTile, lightviewRules } from '../src/lightview.js';
import { makeRegistry, Bot, BEHAVIOUR_FLAGS, playRun, INK_BOT_REACH } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

// A dark open hall on `depth` (x 8-50, y 14-24), the player at (22, 19), the
// lantern at `dial`, plenty of oil, one night well at (44, 19) about to leak.
function arena(seed = 'ink', depth = 6, dial = 1) {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (const [x, y] of lv.inkWells || []) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lamp = null; lv.darkZones = []; lv.canals = null;
  delete lv.surf; delete lv.surfT;
  lv.lit.fill(0); lv.seen.fill(1);
  lv.tiles[idx(lv, 44, 19)] = T.NIGHT_WELL;
  lv.inkWells = [[44, 19]];
  lv.inkTurns = g.leakTurns(depth) - 1;
  lv.inkCap = 1000; lv.inkN = 0; lv.inkSaid = {};
  delete lv.ink; g._inkFront = null;
  g.player.x = 22; g.player.y = 19; g.player.oil = 5000;
  g.setDial(dial, true);
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const inkCells = (lv) => { const out = []; if (lv.ink) for (let i = 0; i < lv.ink.length; i++) if (lv.ink[i] === 1) out.push(i); return out; };
const turns = (g, n) => { for (let k = 0; k < n && !g.s.over; k++) { g.player.hp = g.player.maxHp; g.wait(); } };
// The ink layer's invariants: inkN counts it; only inkable tiles; nothing on lasting light; every frontier cell is ink or a well.
function invariants(g) {
  const lv = g.level, cells = inkCells(lv), ok = new Set(INKABLE.map((n) => T[n]));
  assert.equal(lv.inkN, cells.length, 'inkN counts the layer');
  for (const i of cells) { assert.ok(ok.has(lv.tiles[i]), `ink on ${TILE[lv.tiles[i]].name}`); assert.ok(!lv.lit[i], 'no ink on lasting light'); }
  if (g._inkFront?.lv === lv) for (const i of g._inkFront.set) assert.ok(lv.ink?.[i] === 1 || lv.tiles[i] === T.NIGHT_WELL, 'frontier cell is ink or a well');
  assert.ok(lv.inkN <= lv.inkCap, 'under the cap');
}

test('the switch, the data and the tile', () => {
  assert.equal(INK_ENABLED, true, 'the Inkdark ships on');
  assert.equal(T.NIGHT_WELL, 47, 'tile 47, the next free id after Rootward');
  assert.equal(TILE[T.NIGHT_WELL].walk, false); assert.equal(TILE[T.NIGHT_WELL].see, true);
  assert.ok(LAYERS.includes('ink'), 'the ink layer is saved with the level');
  assert.equal(SAVE_VERSION, 9);
  assert.ok(reg.monster.inkling && reg.monster.inkling.freq === 0 && reg.monster.inkling.hp === INKLING.hp, 'inklings are never placed by a level');
  for (const k of ['leakAt', 'leakMin', 'growEvery', 'growBy', 'cap', 'recede', 'burn', 'spawnEvery', 'spawnPer', 'spawnMax', 'wanderEvery']) assert.equal(typeof INK[k], 'number', k);
});

test('wells: depths 4-14 only, deterministic, never cutting a way off', () => {
  const seen = {};
  for (const depth of [2, 3, 4, 6, 9, 12, 14]) {
    const g = new Game(reg).newRun('wells');
    g.enterLevel(depth);
    const lv = g.level;
    if (depth < INK.depth[0]) { assert.ok(!lv.inkWells, `no wells on depth ${depth}`); continue; }
    if (!lv.inkWells) continue; // a map with no floor open on all sides (rare)
    seen[depth] = lv.inkWells.length;
    assert.ok(lv.inkWells.length >= 1 && lv.inkWells.length <= 2);
    for (const [x, y] of lv.inkWells) {
      assert.equal(lv.tiles[idx(lv, x, y)], T.NIGHT_WELL);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) assert.ok(TILE[lv.tiles[idx(lv, x + dx, y + dy)]].walk, 'open all round');
    }
    // Everything walkable is still joined to the start.
    const d = distanceMap(lv, lv.start.x, lv.start.y);
    if (lv.stairs) assert.ok(d[idx(lv, lv.stairs.x, lv.stairs.y)] >= 0, 'stairs reachable');
    // Same seed, same wells.
    const h = new Game(reg).newRun('wells'); h.enterLevel(depth);
    assert.deepEqual(h.level.inkWells, lv.inkWells);
  }
  assert.ok(Object.keys(seen).length >= 4, `wells placed on ${Object.keys(seen).join(', ')}`);
  const g = new Game(reg).newRun('wells'); g.enterLevel(15);
  assert.ok(!g.level.inkWells, 'not in the Warden’s hall');
});

test('the switch off (game.noInk, --no-ink): no wells, no ink, the old wanderer clock', () => {
  const g = new Game(reg); g.noInk = true; g.newRun('wells'); g.enterLevel(6);
  assert.ok(!g.level.inkWells && !g.inkLevel() && !g.inkOn());
  const a = arena(); a.noInk = true;
  assert.equal(a.inkLevel(), false);
  turns(a, 30);
  assert.ok(!a.level.inkN, 'no ink with the switch off');
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-ink'), '--no-ink plays the A/B');
});

test('leaking: after leakTurns, the line, then growth into dark floor only, stopped by light, under the cap', () => {
  assert.equal(new Game(reg).newRun('x').leakTurns(4), INK.leakAt);
  assert.equal(new Game(reg).newRun('x').leakTurns(14), Math.max(INK.leakMin, INK.leakAt - 10 * INK.leakPerDepth));
  const g = arena('leak', 6, 0);
  g.player.x = 10; g.afterMove();
  const lv = g.level;
  // A pool of lasting light the ink must not enter.
  for (let y = 17; y <= 21; y++) for (let x = 36; x <= 38; x++) lv.lit[idx(lv, x, y)] = 1;
  g.lightDirty();
  assert.equal(g.inkLeakIn(), 1);
  g.s.log = [];
  turns(g, 1);
  assert.ok(lv.inkSaid.leak && g.s.log.some((m) => m.text === INK_WORDS.leak), 'the leak is announced');
  turns(g, 60);
  invariants(g);
  assert.ok(lv.inkN > 10 && lv.inkN <= Math.ceil(61 / INK.growEvery) * INK.growBy, `grew ${lv.inkN}`);
  for (let y = 17; y <= 21; y++) for (let x = 36; x <= 38; x++) assert.notEqual(lv.ink[idx(lv, x, y)], 1, 'no ink on lit floor');
  // The cap.
  lv.inkCap = lv.inkN + 4;
  turns(g, 30);
  assert.equal(lv.inkN, lv.inkCap);
  invariants(g);
});

test('spread is deterministic for a seed', () => {
  const run = () => { const g = arena('same', 6, 0); g.player.x = 10; g.afterMove(); turns(g, 80); return inkCells(g.level).join(','); };
  assert.equal(run(), run());
});

test('your lantern at Open or brighter pushes it back; at Wick it does not', () => {
  const g = arena('push', 6, 0);
  g.player.x = 10; g.afterMove();
  turns(g, 120);
  const lv = g.level, before = lv.inkN;
  assert.ok(before > 30);
  // Walk up to the ink at Wick: it stays.
  g.player.x = 38; g.setDial(1, true); g.afterMove();
  const wick = lv.inkN;
  turns(g, 1);
  assert.ok(lv.inkN >= wick, 'Wick does not push it back');
  g.setDial(2, true); g.afterMove();
  const open = lv.inkN;
  turns(g, 1);
  assert.ok(lv.inkN < open && open - lv.inkN <= INK.recede + INK.growBy, `Open pushes back (${open} -> ${lv.inkN})`);
  turns(g, 20);
  invariants(g);
  assert.ok(g.loreKnown('ink-burnt'), 'pushing it back finds the Lore entry');
});

test('in ink: double oil burn (lantern in hand), no rest, a line once', () => {
  const g = arena('burn', 6, 2);
  const lv = g.level, p = g.player;
  lv.ink = new Array(lv.w * lv.h).fill(0);
  lv.ink[idx(lv, p.x, p.y)] = 1; lv.inkN = 1;
  assert.ok(g.inInk());
  assert.equal(g.burnAt(2, 0), INK.burn * 1);
  p.hp = p.maxHp - 5;
  assert.equal(g.restStep(), INK_WORDS.noRest);
  lv.ink[idx(lv, p.x, p.y)] = 0; lv.inkN = 0;
  assert.equal(g.burnAt(2, 0), 1, 'out of the ink, the usual burn');
  // A set-down lantern elsewhere: standing in ink does not double it.
  lv.ink[idx(lv, p.x, p.y)] = 1; lv.inkN = 1;
  p.lantern = { x: p.x - 3, y: p.y, depth: g.s.depth, dial: 2 };
  assert.equal(g.burnAt(2, 0), 1);
  p.lantern = null;
  // Stepping in says so once.
  lv.ink[idx(lv, p.x + 1, p.y)] = 1; lv.inkN = 2; lv.ink[idx(lv, p.x, p.y)] = 0;
  g.s.log = [];
  g.move(1, 0);
  assert.ok(g.s.log.some((m) => m.text === INK_WORDS.step));
});

test('fire burns ink away; a scroll of radiance clears it', () => {
  const g = arena('fire', 6, 0);
  g.player.x = 10; g.afterMove();
  turns(g, 100);
  const lv = g.level, cells = inkCells(lv);
  assert.ok(cells.length > 10);
  const [i] = cells, x = i % lv.w, y = (i / lv.w) | 0;
  g.addSurface(x, y, 'fire', 5);
  assert.notEqual(lv.ink[i], 1, 'fire on ink burns it');
  invariants(g);
  // Radiance where the ink is.
  g.player.x = 42; g.player.y = 19; g.afterMove();
  const n = lv.inkN;
  g.lightArea(42, 19, 7);
  assert.ok(lv.inkN < n, 'radiance clears ink');
  for (const j of inkCells(lv)) assert.ok(!lv.lit[j]);
  invariants(g);
});

test('away: it draws back from its outer edge, one cell per awayEvery turns', () => {
  const g = arena('away', 6, 0);
  g.player.x = 10; g.afterMove();
  turns(g, 150);
  const lv = g.level, n = lv.inkN;
  assert.ok(n > 40);
  g.enterLevel(5);
  g.s.turn += 60;
  g.enterLevel(6, { arrive: 'up' });
  assert.equal(g.level, g.s.level);
  const back = g.level.inkN;
  assert.ok(back <= n - Math.floor(60 / INK.awayEvery) && back >= n - Math.floor(70 / INK.awayEvery) - 1, `${n} -> ${back}`);
  invariants(g);
});

test('inklings: spawned by the ink, keep to it, burn in light, never more than spawnMax', () => {
  const g = arena('kin', 6, 0);
  g.player.x = 10; g.afterMove();
  const lv = g.level;
  // Pour a big pool of ink by hand.
  lv.ink = new Array(lv.w * lv.h).fill(0); lv.inkN = 0;
  for (let y = 14; y <= 24; y++) for (let x = 26; x <= 50; x++) if (lv.tiles[idx(lv, x, y)] === T.FLOOR) g.inkSet(idx(lv, x, y), 1);
  lv.inkTurns = g.leakTurns() + INK.spawnEvery - 1; lv.inkSaid.leak = 1;
  g.player.hp = g.player.maxHp;
  turns(g, 1);
  const kin = g.s.monsters.filter((m) => m.type === 'inkling');
  assert.equal(kin.length, Math.min(INK.spawnMax, Math.floor(lv.inkN / INK.spawnPer)), `spawned ${kin.length} for ${lv.inkN} cells`);
  for (const m of kin) assert.ok(g.inkAt(m.x, m.y), 'born in ink');
  // Not hunting: they stay in the ink.
  for (const m of kin) { m.hunting = false; delete m.investigate; }
  for (let k = 0; k < 20; k++) { for (const m of g.s.monsters) if (m.type === 'inkling') { m.hunting = false; m.target = null; } turns(g, 1); }
  for (const m of g.s.monsters.filter((q) => q.type === 'inkling' && !q.hunting)) assert.ok(g.inkAt(m.x, m.y), 'keeps to the ink');
  // Spawn again: never more than spawnMax alive.
  lv.inkTurns = g.leakTurns() + 2 * INK.spawnEvery - 1;
  turns(g, 1);
  assert.ok(g.inklingsAlive() <= INK.spawnMax);
  // In full light an inkling burns.
  const m = g.s.monsters.find((q) => q.type === 'inkling');
  const hp = m.maxHp;
  m.hp = hp; g.player.x = m.x - 2; g.player.y = m.y; g.setDial(2, true); g.afterMove();
  m.hunting = false;
  const before = m.hp;
  g.inkBurnInklings();
  assert.equal(m.hp, before - INK.lightBite);
});

test('the wanderer clock: 260 becomes INK.wanderEvery (300) on a level with a well', () => {
  const g = arena('wander', 6, 2);
  const withInk = g.wanderEvery(WANDER_EVERY);
  g.noInk = true;
  const without = g.wanderEvery(WANDER_EVERY);
  assert.ok(Math.abs(withInk / without - INK.wanderEvery / WANDER_EVERY) < 1e-9, `${without} -> ${withInk}`);
});

test('save and load: the layer, the wells and the counters survive, and play on the same', () => {
  const g = arena('save', 6, 0);
  g.player.x = 10; g.afterMove();
  turns(g, 90);
  const lv = g.level;
  const back = unpackLevel(JSON.parse(JSON.stringify(packLevel(lv))));
  assert.deepEqual(back.ink.map(Number), lv.ink.map(Number));
  for (const k of ['inkWells', 'inkRng', 'inkTurns', 'inkCap', 'inkN', 'inkSaid']) assert.deepEqual(back[k], lv[k], k);
  // A whole game: saved, loaded, then both play 60 more turns.
  const h = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.equal(h.level.inkN, lv.inkN);
  turns(g, 60); turns(h, 60);
  assert.deepEqual(inkCells(h.level), inkCells(g.level), 'the loaded game spreads exactly as the one never saved');
  // A kept level (left and come back to) keeps its ink too.
  const n = g.level.inkN;
  g.enterLevel(7); g.enterLevel(6, { arrive: 'up' });
  assert.ok(g.level.inkWells && g.level.inkN <= n && g.level.inkN >= n - 2);
});

test('Lightview and the tooltip explain ink and wells', () => {
  const g = arena('lv', 6, 0);
  g.player.x = 10; g.afterMove();
  turns(g, 60);
  const lv = g.level;
  const rules = lightviewRules(g);
  assert.ok(rules.some((r) => r.title === 'The ink' && /Open/.test(r.text)), 'a rule for the ink');
  const [i] = inkCells(lv);
  g.vis[i] = 1;
  assert.ok(explainTile(g, i % lv.w, (i / lv.w) | 0).some((l) => /^Ink/.test(l)));
  assert.ok(explainTile(g, 44, 19).some((l) => /night well/.test(l)));
  assert.ok(g.inkLook(44, 19).well && g.inkLook(i % lv.w, (i / lv.w) | 0).ink);
  assert.ok(/inkLook/.test(src('ui.js')), 'the hover tooltip reads inkLook');
});

test('the bot steps out of ink to rest, and never gets stuck on ink levels', () => {
  const g = arena('bot', 6, 2);
  const lv = g.level, p = g.player;
  lv.ink = new Array(lv.w * lv.h).fill(0);
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) lv.ink[idx(lv, p.x + dx, p.y + dy)] = 1;
  lv.inkN = 25;
  const bot = new Bot(g);
  const x0 = p.x;
  assert.ok(bot.leaveInk(), 'a step out of the ink');
  assert.ok(Math.abs(p.x - x0) + Math.abs(p.y - 19) >= 1);
  assert.ok(INK_BOT_REACH > 0);
  // Two full runs with ink on: no error, no stuck.
  for (const seed of ['ink-bot-1', 'ink-bot-2']) {
    const r = playRun(reg, seed, { calling: 'all' });
    assert.ok(!r.error, `${seed}: ${r.error?.message}`);
    assert.ok(!r.stuck, `${seed}: stuck ${r.stuck?.kind}`);
  }
  const off = playRun(reg, 'ink-bot-1', { calling: 'all', noInk: true });
  assert.ok(!off.error && !off.stuck);
});

test('the time budget: 2000 turns of a leaking level stay cheap', () => {
  const g = arena('stress', 13, 0);
  g.player.x = 10; g.afterMove();
  g.level.inkCap = 400;
  const t0 = process.hrtime.bigint();
  for (let k = 0; k < 2000; k++) g.inkTurn();
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  invariants(g);
  assert.ok(ms / 2000 < 0.3, `${(ms / 2000).toFixed(3)} ms a turn for the ink alone`);
});

test('teaching: hint, Help, What’s new, Lore, sounds, MODDING, README, CHANGELOG', () => {
  const hint = HINTS.find((h) => h.id === 'ink');
  assert.ok(hint && /Open/.test(hint.text) && /fire/i.test(hint.text));
  const g = arena('hint', 6, 0);
  assert.equal(hint.when(g, { t: 'tick' }), false, 'no ink, no hint');
  g.level.ink = new Array(g.level.w * g.level.h).fill(0); g.level.ink[idx(g.level, 22, 19)] = 1; g.level.inkN = 1;
  assert.equal(hint.when(g, { t: 'tick' }), true, 'standing in ink');
  const basics = HELP_TABS.find((t) => t.id === 'basics');
  assert.ok(/night well/.test(tabText(basics, {})) && /Open or brighter/.test(tabText(basics, {})), 'a Basics help line');
  assert.ok(WHATS_NEW.find((b) => b.id === 'umbral').text.includes('night well'));
  assert.ok(g.loreLiveList().some((e) => e.id === 'ink-burnt'), 'Inkburn is live');
  for (const t of ['ink', 'inkBack', 'inkBurn']) assert.ok(SOUNDS[FX_SOUNDS[t]], `${t} has a sound`);
  const md = readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8');
  assert.ok(/## Inkdark/.test(md) && /INK_ENABLED/.test(md) && /inkWells/.test(md));
  assert.ok(/Inkdark/.test(readFileSync(new URL('../README.md', import.meta.url), 'utf8')));
  assert.ok(/Inkdark/.test(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
