#!/usr/bin/env node
// Regression tests for the wave 2 integration fixes: where umbral, photic,
// tells and waterglass meet each other and the wave 1 systems.
// Run with: node tools/test-w2merge.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { emptyChronicle, advanceChronicle } from '../src/chronicle.js';
import { foldNightLines, LORE_LINE } from '../src/lore.js';
import { LORE } from '../src/data/lore.js';
import { installLanternUi } from '../src/ui-lantern.js';
import { cardPassKey } from '../src/ui-districts.js';
import { T, TILE } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { makeRegistry, botBuild } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A bare walled box from (10,10) to (40,20), nothing in it but you at (20,15).
function boxGame(seed, depth = 4) {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = [];
  const lv = g.level;
  lv.tiles.fill(T.WALL);
  for (let y = 10; y <= 20; y++) for (let x = 10; x <= 40; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.lit.fill(0); lv.specials = []; lv.traps = []; delete lv.umbral; lv.hollow = [];
  lv.version = (lv.version || 0) + 1;
  const p = g.player; p.x = 20; p.y = 15; p.dial = 2; p.lanternOn = true; p.oil = 500;
  g.lightDirty(); g.afterMove();
  return g;
}

// ---------- the Night card ----------
test('night card: lore finds fold into one line after the death and gutterlight lines', () => {
  const names = ['The knock', 'Distracted', 'Unweaving', 'Umbral ground', 'Sidestep'];
  const events = [
    ...names.map((name, i) => ({ t: 'lore', id: ['knock', 'distracted', 'unweave', 'umbral', 'sidestep'][i], name })),
    { t: 'death', rec: { name: 'Anselm Gray', depth: 4, place: 'Wick Close', deathBy: 'a ghoul', killerName: 'ghoul' } },
  ];
  const { changes } = advanceChronicle(emptyChronicle(), { depth: 4, turn: 1471 }, events);
  const lines = foldNightLines(changes).slice(0, 4);
  assert.ok(lines.some((l) => l.includes('lantern still burns')), `gutterlight line missing: ${lines.join(' | ')}`);
  const lore = lines.filter((l) => l.startsWith(LORE_LINE));
  assert.equal(lore.length, 1);
  assert.equal(lore[0], `${LORE_LINE}The knock, Distracted and 3 more.`);
  assert.equal(lines.at(-1), lore[0]);
  assert.deepEqual(foldNightLines([`${LORE_LINE}A.`, 'x', `${LORE_LINE}B.`]), ['x', `${LORE_LINE}A and B.`]);
  assert.deepEqual(foldNightLines(['a', 'b']), ['a', 'b']);
});

// ---------- the knock teaches its own entry ----------
test('knock: q teaches "The knock", and "echo" is left for the echoes of the dead', () => {
  const g = new Game(reg).newRun('knock-lore');
  g.enterLevel(1);
  g.knock();
  assert.ok(g.s.loreFound?.knock != null, 'knock not found');
  assert.ok(!g.s.loreFound?.echo, 'echo should not be taught by the knock');
  const e = LORE.find((x) => x.id === 'knock');
  assert.ok(e && /lantern/i.test(e.text) && /hollow/i.test(e.text));
  const fx = g.fx.find((f) => f.t === 'lore');
  assert.equal(fx.id, 'knock');
  // The entry before it in the chain points at it, not at the echoes.
  assert.match(LORE.find((x) => x.id === 'grudge').hint, /tap on the lantern/);
});

// ---------- magpies ----------
test('magpie: a stolen lantern is never dropped inside a sealed umbral room', () => {
  let tried = 0, bad = 0;
  for (let s = 0; s < 70; s++) {
    for (const depth of [3, 4, 5, 6]) {
      const g = new Game(reg).newRun(`mag-${s}`);
      g.enterLevel(depth);
      const rooms = (g.level.specials || []).filter((r) => r.umbral);
      if (!rooms.length) continue;
      const p = g.player; p.dial = 2; p.lanternOn = true;
      g.setLantern();
      if (!p.lantern) continue;
      const spot = g.freeNear(p.x, p.y, 2, { type: 'magpie' });
      if (!spot) continue;
      const m = g.spawn('magpie', spot.x, spot.y, { asleep: false });
      g.stealLantern(m);
      m.carryT = 199;
      g.magpieRun(m, { dd: 20, seesPlayer: false, inLos: false });
      const l = p.lantern;
      if (!l || l.carriedBy) continue;
      tried++;
      if (!g.umbralSolid(l.x, l.y)) bad++;
    }
  }
  assert.ok(tried > 20, `only ${tried} drops tried`);
  assert.equal(bad, 0, `${bad} of ${tried} drops landed on umbral ground or in an umbral room`);
});

test('magpie: leaving the level drops the lantern on ordinary ground too', () => {
  const g = boxGame('mag-leave');
  const lv = g.level;
  // An umbral room taking up most of the box: only x < 16 is ordinary floor.
  lv.specials = [{ umbral: true, x: 16, y: 10, w: 25, h: 11, door: { x: 16, y: 15 } }];
  for (let i = 0; i < 20; i++) {
    g.player.lantern = { x: 12, y: 12, depth: g.s.depth, dial: 2, carriedBy: 999 };
    g.photicLeave(g.s.depth);
    assert.ok(g.player.lantern.x < 16, `dropped at ${g.player.lantern.x},${g.player.lantern.y}`);
  }
});

// ---------- projectiles and umbral arches ----------
function archGame() {
  const g = boxGame('arch');
  const lv = g.level;
  for (let y = 10; y <= 20; y++) lv.tiles[idx(lv, 25, y)] = T.WALL;
  lv.tiles[idx(lv, 25, 15)] = T.UMBRAL_DOOR;
  g.player.x = 22; g.lightDirty(); g.afterMove(); g.umbralRefresh?.();
  return g;
}
test('throws and shots stop at an umbral arch that is rock in your light, or not found', () => {
  const g = archGame();
  assert.equal(g.walkableAt(25, 15), false);
  assert.deepEqual(g.throwPath(30, 15).at(-1), [24, 15]);
  assert.ok(!g.shotPath(30, 15).some(([x]) => x >= 25), 'shot passed the arch');
  // Shuttered, but not found: still just a wall to you.
  const p = g.player; p.dial = 0; p.lanternOn = false; g.lightDirty();
  assert.deepEqual(g.throwPath(30, 15).at(-1), [24, 15]);
  // Found and dark: it holds, and a throw goes through.
  g.knowHollow(idx(g.level, 25, 15));
  assert.ok(g.throwPath(30, 15).some(([x]) => x === 30), 'a found, dark arch should let a throw through');
});

// ---------- the bone cage ----------
test('bone cage: no pillar rises on an item or a set-down lantern', () => {
  const g = boxGame('cage', 9);
  const p = g.player; p.hp = p.maxHp = 200;
  g.s.items.push(g.makeItem('p_heal', { x: 21, y: 15 }));
  p.lantern = { x: 19, y: 15, depth: g.s.depth, dial: 2 };
  const pr = g.spawn('priest', 25, 15, { asleep: false });
  pr.hunting = true;
  const cells = [[21, 15], [19, 15], [20, 14], [20, 16]];
  g.raiseCage(pr, cells);
  const lv = g.level;
  assert.notEqual(lv.tiles[idx(lv, 21, 15)], T.PILLAR, 'pillar on the potion');
  assert.notEqual(lv.tiles[idx(lv, 19, 15)], T.PILLAR, 'pillar on the lantern');
  assert.equal(lv.tiles[idx(lv, 20, 14)], T.PILLAR, 'the empty cells still cage you');
});

// ---------- the lantern panel in a canal ----------
test('lantern panel: in a canal the estimate is for after you climb out, not 10000+', () => {
  const UI = function () {}; UI.sideBlocks = [];
  installLanternUi(UI);
  const block = UI.sideBlocks.find((b) => b.id === 'lantern');
  for (let k = 0; k < 60; k++) {
    const g = new Game(reg); g.newRun(`swim${k}`, botBuild(reg, `swim${k}`, {}));
    g.enterLevel(7);
    const lv = g.level;
    if (lv.kind !== 'canals') continue;
    g.s.monsters = [];
    const i = lv.tiles.findIndex((t) => t === T.CANAL);
    const p = g.player; p.x = i % lv.w; p.y = (i / lv.w) | 0; p.oil = 857; p.dial = 0; p.dialLit = 2; p.lanternOn = false;
    g.afterMove();
    assert.ok(g.inCanal());
    const html = block.html(g);
    assert.ok(!html.includes('10000+'), html);
    assert.match(html, /Held up in the water/);
    return;
  }
  throw new Error('no canal level found');
});

// ---------- the arrival card ----------
test('arrival card: moves and waits go through, other keys are eaten', () => {
  for (const key of ['h', 'ArrowLeft', '.', 'PageDown']) assert.ok(cardPassKey({ key, code: '' }), key);
  assert.ok(cardPassKey({ key: 'End', code: 'Numpad1' }));
  for (const key of ['i', 'q', 'Escape', 'Enter', 'H', '>']) assert.ok(!cardPassKey({ key, code: '' }), key);
  assert.ok(!cardPassKey({ key: 'h', code: '', ctrlKey: true }));
});

// ---------- the Kindler ----------
test('Kindler: fires you start on monsters burn two turns longer', () => {
  const g = boxGame('kindle');
  const m = g.spawn('rat', 25, 15, { asleep: true });
  g.addStatus(m, 'burning', 3);
  assert.equal(m.status.burning, 3);
  delete m.status.burning;
  g.grantPerk('kindler');
  assert.equal(g.player.bonus.fireTurns, 2);
  g.addStatus(m, 'burning', 3);
  assert.equal(m.status.burning, 5);
});

// ---------- docs say what the build does ----------
test('the freeze event is described as a mod hook, not as frozen canals', () => {
  const log = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  assert.ok(!/freeze canal water/.test(log));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
