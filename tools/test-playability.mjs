#!/usr/bin/env node
// Tests for the sweep's Playability batch (roadmap section 15): rest and wait
// on a bellows vent (P1), explore and rest not held up by things that will
// never come (P2), stable pack letters and pickup rules (P3), canals and flasks
// (P4), a dry lantern that says what to do (P5), numbers for what hurts you
// (P6), Escape in a fight (P7), no silent stops and travel to solid things (P8),
// spells that pick targets they can reach (P9), text fixes (P10) and fast rest
// (P11). Run with: node tools/test-playability.mjs
import assert from 'node:assert/strict';
import { Game, PACK_SPARE, INV_MAX, DANGER_STALL } from '../src/game.js';
import { idx } from '../src/mapgen.js';
import { T } from '../src/tiles.js';
import { makeRegistry } from './sim.mjs';
import { WORKS_WORDS } from '../src/data/works.js';
import { packLetters, byLetter, LETTERS } from '../src/letters.js';
import { paceDelay } from '../src/ui-pace.js';
import { HINTS } from '../src/data/hints.js';
import { ECHO_TEXT } from '../src/data/echoes.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { readFileSync } from 'node:fs';

const reg = makeRegistry();
let failed = 0, passed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A run on depth `depth` turned into one lit, open room (x 2-40, y 2-12) with
// nothing in it, you at (5, 7). Stairs down at (38, 10), up at (3, 3).
function arena(seed = 'pl', depth = 3, kit = 'wanderer') {
  const g = new Game(reg).newRun(seed, kit);
  g.enterLevel(depth);
  const lv = g.level;
  lv.tiles.fill(T.WALL);
  for (let y = 2; y <= 12; y++) for (let x = 2; x <= 40; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.stairs = { x: 38, y: 10 }; lv.tiles[idx(lv, 38, 10)] = T.STAIRS;
  lv.start = { x: 3, y: 3 }; lv.tiles[idx(lv, 3, 3)] = T.UPSTAIRS;
  lv.traps = []; lv.seen.fill(1); lv.lit.fill(1);
  delete lv.inkWells; delete lv.canals; delete lv.works; delete lv.lastNight;
  lv.version = (lv.version || 0) + 1;
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9; g.noInk = true;
  const p = g.player;
  p.x = 5; p.y = 7; p.hp = p.maxHp = 60;
  g.lightDirty?.(); g.afterMove();
  return g;
}
const foe = (g, type, x, y, o = {}) => { const m = g.spawn(type, x, y, { asleep: false, ...o }); m.energy = 0; g.afterMove(); return m; };
const lastLog = (g) => g.s.log[g.s.log.length - 1]?.text || '';

// ---------- P1 ----------
function foundry(seed = 'pl-wk') {
  const g = new Game(reg);
  for (let k = 0; k < 40; k++) {
    g.newRun(`${seed}-${k}`, 'wanderer');
    g.enterLevel(9, { arrive: 'down' });
    if (g.level.kind === 'works') break;
  }
  assert.equal(g.level.kind, 'works');
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9; g.level.traps = [];
  const run = g.level.works.runs[0], [x, y] = run.cells[run.cells.length >> 1];
  g.level.seen.fill(1);
  return { g, run, x, y };
}
const setDue = (g, run, due) => { g.s.turn = run.phase - due + run.period * 50; };

await test('P1: no rest on a live grate, and waiting on one about to blast warns once', () => {
  const { g, run, x, y } = foundry();
  const p = g.player;
  p.x = x; p.y = y; p.hp = 300; p.maxHp = 400;
  setDue(g, run, 5); g.afterMove();
  const t0 = g.s.turn;
  const r = g.restStep();
  assert.equal(r, WORKS_WORDS.noRest.replace('{n}', 5).replace('{s}', 's'));
  assert.equal(g.s.turn, t0, 'no turn passes');
  // Off the grate, rest goes on.
  p.x = x - 1; g.afterMove();
  if (g.ventDue(p.x, p.y) == null) { assert.equal(g.restStep(), null); assert.ok(g.s.turn > t0, 'rested a turn'); }
  // Waiting on a grate due next turn: the first wait warns and takes no turn, the second waits.
  p.x = x; p.y = y; setDue(g, run, 1); g.afterMove();
  const t1 = g.s.turn;
  assert.equal(g.wait(), false);
  assert.equal(lastLog(g), WORKS_WORDS.warnWait);
  assert.equal(g.s.turn, t1);
  assert.equal(g.wait(), true, 'the second wait stays on it');
  assert.ok(g.s.turn > t1);
  // A grate not due next turn: wait as ever.
  setDue(g, run, 4);
  assert.equal(g.wait(), true);
});

// ---------- P2 ----------
await test('P2: a fleeing thing at 3 tiles does not stop explore; at 2 it does; a hunter at 3 does', () => {
  const g = arena('p2a');
  const m = foe(g, 'glimmerkin', 8, 7, { hunting: true }); // timid (flee 1): it keeps away
  assert.ok(g.isFleeing(m));
  assert.deepEqual(g.dangers(), [], 'fleeing at 3 is no danger');
  m.x = 7; g.afterMove();
  assert.deepEqual(g.dangers(), [m], 'at 2 it may be cornered and bite');
  m.hp = 0; g.afterMove();
  const h = foe(g, 'goblin', 8, 7, { hunting: true });
  assert.ok(!g.isFleeing(h));
  assert.deepEqual(g.dangers(), [h], 'a hunter at 3 counts');
});

await test('P2: a ranged hexer in range still counts; a keep-away thing with nothing to shoot counts only within 2', () => {
  const g = arena('p2b');
  const hx = foe(g, 'hexer', 9, 7, { hunting: false });
  const d = g.mdef(hx);
  assert.ok(d.ranged && d.ranged.range >= 4);
  assert.deepEqual(g.dangers(), [hx]);
  hx.hp = 0; g.afterMove();
  const kind = reg.monsters.find((x) => x.keepAway && !x.ranged && !x.unique && !x.boss);
  if (kind) {
    const k = foe(g, kind.id, 9, 7, { hunting: true });
    if (!g.isFleeing(k)) assert.deepEqual(g.dangers(), [], `${kind.id} at 4 keeps away: no danger`);
  }
});

await test('P2: a monster that has come no closer in DANGER_STALL turns and has no way to you stops counting', () => {
  const g = arena('p2c');
  const m = foe(g, 'goblin', 15, 7, { hunting: true });
  assert.deepEqual(g.dangers(), [m]);
  // Cut it off: a wall from top to bottom between you.
  const lv = g.level;
  for (let y = 2; y <= 12; y++) lv.tiles[idx(lv, 12, y)] = T.GLASS ?? T.WALL;
  lv.version++; g.lightDirty?.(); g.afterMove();
  const reachable = g.playerMap[idx(lv, m.x, m.y)] >= 0;
  if (!reachable && g.canSee(m)) {
    for (let k = 0; k < DANGER_STALL; k++) { assert.deepEqual(g.dangers(), [m], `still counted after ${k} turns`); g.s.turn++; }
    assert.deepEqual(g.dangers(), [], 'no closer for six turns and no way round: not a danger');
    m.x = 14; g.afterMove(); // it comes closer: counted again
    assert.deepEqual(g.dangers(), [m]);
  } else {
    // (No glass tile on this build: fake the cut-off map.)
    g.playerMap = g.playerMap.slice(); g.playerMap[idx(lv, m.x, m.y)] = -1;
    m.near = [10, g.s.turn - DANGER_STALL, g.s.turn - 1];
    assert.deepEqual(g.dangers(), []);
  }
});

await test('P2: a hurt goblin running off counts until it has kept away DANGER_STALL turns; a rally starts the count again', () => {
  const g = arena('p2f');
  const m = foe(g, 'goblin', 9, 7, { hunting: true });
  m.hp = 1; // flee 0.25: it runs
  assert.ok(g.isFleeing(m));
  for (let k = 0; k < DANGER_STALL; k++) { assert.deepEqual(g.dangers(), [m], `counted after ${k} turns`); g.s.turn++; }
  assert.deepEqual(g.dangers(), [], 'kept away six turns: no danger');
  m.x = 8; g.afterMove(); // it turns back
  assert.deepEqual(g.dangers(), [m]);
});

await test('P2: a slinger cut off from you but in range still counts, however long it stays put', () => {
  const g = arena('p2g');
  const m = foe(g, 'slinger', 10, 7, { hunting: true });
  g.playerMap = g.playerMap.slice(); g.playerMap[idx(g.level, m.x, m.y)] = -1;
  m.near = [5, g.s.turn - DANGER_STALL * 2, g.s.turn - 1];
  assert.deepEqual(g.dangers(), [m], 'it can shoot you from there');
});

await test('P2: the refusal offers a second x for things not hunting you, and braveLeft explores past them', () => {
  const g = arena('p2d');
  for (let x = 30; x <= 40; x++) for (let y = 2; y <= 12; y++) g.level.seen[idx(g.level, x, y)] = 0; // something to explore
  const m = foe(g, 'goblin', 9, 7, { hunting: false });
  const r = g.exploreStep();
  assert.match(r, /^Not with the tunnel goblin in sight \(4 tiles east\)\. Explore again to go on anyway\.$/);
  assert.equal(g.restStep(), 'Not with the tunnel goblin in sight (4 tiles east).', 'rest does not offer it');
  g.braveLeft = 20;
  const t = g.s.turn;
  assert.equal(g.exploreStep(), null, 'explores past it');
  assert.ok(g.s.turn > t);
  assert.equal(g.braveLeft, 19);
  // A hunter still stops it, with no offer.
  m.hunting = true; g.afterMove();
  if (g.dangers().includes(m)) assert.match(g.exploreStep(), /^Not with the tunnel goblin in sight \(\d tiles? [a-z-]+\)\.$/);
});

await test('P2: a sleeper across the only way on is walked up to, two tiles short, before explore says so', () => {
  const g = arena('p2e');
  const lv = g.level;
  // A corridor: the room's east end, cut to one row at y 7 from x 20; unexplored beyond x 34.
  for (let x = 20; x <= 40; x++) for (let y = 2; y <= 12; y++) if (y !== 7) lv.tiles[idx(lv, x, y)] = T.WALL;
  for (let x = 34; x <= 40; x++) lv.seen[idx(lv, x, 7)] = 0;
  for (let x = 20; x <= 40; x++) for (let y = 2; y <= 12; y++) lv.lit[idx(lv, x, y)] = 0; // dark beyond the room: only the sleeper is lit
  lv.lit[idx(lv, 26, 7)] = 1;
  lv.version++;
  const m = foe(g, 'goblin', 26, 7, { asleep: true, hunting: false });
  m.asleep = true; g.player.bonus.stealth = 1e9; g.noise = () => {};
  g.afterMove();
  let r = null, n = 0;
  for (; n < 60 && !r; n++) r = g.exploreStep();
  assert.match(r, /is asleep across your path/);
  const p = g.player;
  assert.ok(Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y)) <= 3, `stopped ${Math.abs(p.x - m.x)} tiles off`);
  assert.ok(n > 5, 'it walked on first');
});

// ---------- P3 ----------
await test('P3: pack letters stay put when something else is used up or dropped, and survive a save', () => {
  const g = arena('p3a');
  const p = g.player;
  p.inv = [];
  const a = g.makeItem('p_heal'), b = g.makeItem('dagger'), c = g.makeItem('oil'), d = g.makeItem('s_recall');
  for (const it of [a, b, c, d]) assert.ok(g.addToInventory(it));
  assert.deepEqual(p.inv.map((it) => it.letter), ['a', 'b', 'c', 'd']);
  p.inv.splice(p.inv.indexOf(a), 1); // drunk the last one
  packLetters(p.inv);
  assert.deepEqual(p.inv.map((it) => it.letter), ['b', 'c', 'd'], 'the rest keep their letters');
  assert.ok(g.drop(c.id));
  assert.equal(c.letter, undefined, 'a dropped item has no letter');
  assert.deepEqual(p.inv.map((it) => it.letter), ['b', 'd']);
  const e = g.makeItem('shortsword');
  assert.ok(g.addToInventory(e));
  assert.equal(e.letter, 'a', 'a new item takes the lowest free letter');
  assert.equal(byLetter(p.inv, 'd'), d);
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(g2.player.inv.map((it) => it.letter), ['b', 'd', 'a']);
  // An old save with no letters: given out in pack order, as before.
  for (const it of g2.player.inv) delete it.letter;
  packLetters(g2.player.inv);
  assert.deepEqual(g2.player.inv.map((it) => it.letter), LETTERS.slice(0, 3).split(''));
  // Stacks share one letter.
  const more = g.makeItem('s_recall');
  assert.ok(g.addToInventory(more));
  assert.equal(p.inv.length, 3);
  assert.equal(d.letter, 'd');
});

await test('P3: what you drop is not picked up again by stepping on it; g still takes it', () => {
  const g = arena('p3b');
  const p = g.player;
  const it = g.makeItem('dagger');
  assert.ok(g.addToInventory(it));
  const n = p.inv.length;
  assert.ok(g.drop(it.id));
  g.move(1, 0); g.move(-1, 0);
  assert.equal(p.inv.length, n - 1, 'stepping back on it leaves it');
  assert.ok(g.s.items.includes(it));
  assert.ok(g.pickup());
  assert.equal(p.inv.length, n, 'g takes it');
});

await test('P3: a nearly full pack leaves spare gear (g takes it); explore does not go for it; a relic or healing meeting a full pack stops auto', () => {
  const g = arena('p3c');
  const p = g.player;
  while (p.inv.length < INV_MAX - PACK_SPARE + 1) p.inv.push(g.makeItem('s_light'));
  packLetters(p.inv);
  const sword = g.makeItem('dagger', { x: 6, y: 7 });
  g.s.items.push(sword);
  g.move(1, 0);
  assert.ok(g.s.items.includes(sword), 'left lying');
  assert.equal(g.s.ignore[sword.id], 'gear');
  assert.match(g.s.log.map((e) => e.text).join('\n'), /You leave a dagger: your pack is nearly full\. Press g to take it\./);
  const potion = g.makeItem('p_heal', { x: 6, y: 7 });
  g.s.items.push(potion);
  assert.ok(g.pickup());
  assert.ok(p.inv.includes(sword), 'g takes the gear');
  // Explore does not walk to spare gear.
  const g2 = arena('p3d');
  while (g2.player.inv.length < INV_MAX - PACK_SPARE + 1) g2.player.inv.push(g2.makeItem('s_light'));
  g2.s.items.push(g2.makeItem('dagger', { x: 20, y: 7 }));
  assert.match(g2.exploreStep(), /^Explored/, 'nothing to explore: the dagger is not a goal');
  // A full pack: a relic stops auto with its own line.
  const g3 = arena('p3e');
  while (g3.player.inv.length < INV_MAX) g3.player.inv.push(g3.makeItem('dagger'));
  const relic = reg.items.find((d) => d.relic && d.kind === 'weapon');
  g3.s.items.push(g3.makeItem(relic.id, { x: 6, y: 7 }));
  g3.interrupt = null;
  g3.move(1, 0);
  assert.equal(g3.interrupt, 'pack');
  assert.match(lastLog(g3), /^Pack full: drop something to take /);
  // A second trip over it does not stop auto in silence: it passes (the first stop said why).
  const nMsg = g3.s.log.length;
  g3.move(-1, 0); g3.interrupt = null; g3.move(1, 0);
  assert.equal(g3.interrupt, null, 'no silent stop on the second visit');
  assert.equal(g3.s.log.length, nMsg, 'and no new line');
  assert.equal(g3.player.x, 6, 'standing on the relic again');
});

// ---------- P4 ----------
function canalGame() {
  const g = arena('p4');
  const lv = g.level;
  lv.canals = true;
  for (let y = 2; y <= 12; y++) for (let x = 14; x <= 16; x++) lv.tiles[idx(lv, x, y)] = T.CANAL;
  for (let x = 30; x <= 40; x++) for (let y = 2; y <= 12; y++) lv.seen[idx(lv, x, y)] = 0;
  lv.version++; g.afterMove();
  return g;
}
// Round ten: give the player n flasks, and lay a seen item at (x, y).
const flasksOf = (g, n) => { const p = g.player; p.inv = p.inv.filter((it) => it.type !== 'oil'); if (n) assert.ok(g.addToInventory(g.makeItem('oil', { qty: n }))); };
const seenItem = (g, type, x, y) => { const it = g.makeItem(type, { x, y }); it.seen = true; g.s.items.push(it); return it; };
// Press explore (or any step) until it says something; the steps it took in between are counted.
const pressUntil = (g, step, cap = 60) => { for (let k = 0; k < cap; k++) { const r = step(); if (r !== null) return r; } return null; };

await test('P4 (round ten): explore with flasks asks before a swim for something it wants, naming the strokes and odds, then swims', () => {
  const g = canalGame();
  flasksOf(g, 3);
  seenItem(g, 'dagger', 20, 7);
  const r = pressUntil(g, () => g.exploreStep());
  assert.match(r, /^The way on is through the canal\. It is 3 strokes, and each has a 1 in 10 chance to cost one of your 3 flasks of oil\. Explore again to swim\.$/);
  assert.equal(g.inCanal(), false);
  assert.equal(g.exploreStep(), null);
  assert.equal(g.inCanal(), true, 'the second press swims');
  // One flask: "your only flask". No flask: no question.
  const g1 = canalGame();
  flasksOf(g1, 1); seenItem(g1, 'dagger', 20, 7);
  assert.match(pressUntil(g1, () => g1.exploreStep()), /cost your only flask of oil\. Explore again to swim\.$/);
  const g2 = canalGame();
  flasksOf(g2, 0); seenItem(g2, 'dagger', 20, 7);
  for (let k = 0; k < 40 && !g2.inCanal(); k++) assert.equal(g2.exploreStep(), null);
  assert.equal(g2.inCanal(), true);
  // Travel asks in words that fit a click, a tap or a stairs key alike.
  const g3 = canalGame();
  flasksOf(g3, 1);
  assert.match(pressUntil(g3, () => g3.travelStep(20, 7)), /^The way on is through the canal\. It is 3 strokes, .*your only flask of oil\. Do the same again to swim\.$/);
});

await test('P4 (round ten): every trip asks: out on the far side, the next swim explore chooses, to somewhere else, asks again', () => {
  const g = canalGame();
  flasksOf(g, 3);
  const a = seenItem(g, 'dagger', 20, 7);
  assert.match(pressUntil(g, () => g.exploreStep()), /^The way on is through the canal\./);
  let r = pressUntil(g, () => g.exploreStep());
  assert.ok(!g.inCanal() && g.player.x > 16, `across: ${r}`);
  assert.ok(!g.s.items.includes(a) || a.x == null, 'the dagger is taken');
  // Back across for something seen on the near bank: a new trip, a new question.
  g.level.seen.fill(1);
  seenItem(g, 'dagger', 8, 10);
  r = pressUntil(g, () => g.exploreStep());
  assert.match(r, /^The way on is through the canal\..*Explore again to swim\.$/);
  assert.equal(g.inCanal(), false, 'not swum without asking');
});

await test('P4 (round ten): a declined question is not spent: travel across after it asks too', () => {
  const g = canalGame();
  flasksOf(g, 2);
  seenItem(g, 'dagger', 20, 7);
  assert.match(pressUntil(g, () => g.exploreStep()), /^The way on is through the canal\./);
  g.wait(); // declined: something else instead
  const r = pressUntil(g, () => g.travelStep(20, 9));
  assert.match(r, /^The way on is through the canal\..*Do the same again to swim\.$/);
  assert.equal(g.inCanal(), false);
});

await test('P4 (round ten): one trip over two canals to one place asks once, and counts every stroke; a turn spent between asks afresh', () => {
  const two = () => {
    const g = canalGame();
    const lv = g.level;
    for (let y = 2; y <= 12; y++) for (let x = 22; x <= 24; x++) lv.tiles[idx(lv, x, y)] = T.CANAL;
    lv.seen.fill(1); lv.version++; g.afterMove();
    flasksOf(g, 3);
    seenItem(g, 'dagger', 30, 7);
    return g;
  };
  const g = two();
  let asks = 0, wet = 0;
  for (let k = 0; k < 80 && g.player.x !== 30; k++) {
    const was = g.inCanal(), r = g.exploreStep();
    if (r !== null) { assert.match(r, /^The way on is through the canal\. It is 6 strokes, /); asks++; continue; }
    if (!was && g.inCanal()) wet++;
  }
  assert.equal(g.player.x, 30, 'reached the dagger');
  assert.equal(wet, 2, 'two canals swum');
  assert.equal(asks, 1, 'asked once for the trip');
  // Waiting a turn after the question: the next press asks again.
  const g2 = two();
  assert.match(pressUntil(g2, () => g2.exploreStep()), /^The way on is through the canal\./);
  g2.wait();
  assert.match(String(g2.exploreStep()), /^The way on is through the canal\./);
  assert.equal(g2.inCanal(), false);
  // A turn spent on the strip between the canals: the second canal asks.
  const g3 = two();
  pressUntil(g3, () => g3.exploreStep());
  for (let k = 0; k < 40 && !(g3.player.x >= 18 && !g3.inCanal()); k++) assert.equal(g3.exploreStep(), null);
  g3.wait();
  const r3 = pressUntil(g3, () => g3.exploreStep());
  assert.match(r3, /^The way on is through the canal\. It is 3 strokes, /);
  assert.ok(g3.player.x >= 17 && g3.player.x <= 21, 'asked on the strip');
});

await test('P4 (round ten): explore leaves bare ground across the water, and says so; a seen item there is worth the swim', () => {
  const g = canalGame(); // unexplored ground east of the canal, nothing seen there
  flasksOf(g, 3);
  let r = null;
  for (let k = 0; k < 60 && r === null; k++) { r = g.exploreStep(); assert.equal(g.inCanal(), false, 'never into the water'); }
  assert.equal(r, 'Nothing left to explore here. The rest lies across the water, with nothing seen there worth a swim.');
  // With the stairs in view, the same.
  const gs = canalGame();
  flasksOf(gs, 0);
  gs.level.seen[idx(gs.level, 38, 10)] = 1;
  r = pressUntil(gs, () => gs.exploreStep());
  assert.match(r, /^Explored\. Press > to head for the stairs\. The rest lies across the water/);
  assert.equal(gs.inCanal(), false);
  // A seen item there: explore asks to swim for it.
  seenItem(g, 'dagger', 25, 7);
  assert.match(pressUntil(g, () => g.exploreStep()), /^The way on is through the canal\./);
  // ...but not for one you told it to leave.
  const gi = canalGame();
  flasksOf(gi, 3);
  const left = seenItem(gi, 'dagger', 25, 7);
  gi.s.ignore[left.id] = true;
  assert.match(pressUntil(gi, () => gi.exploreStep()), /^Nothing left to explore here\. The rest lies across the water/);
});

await test('P4 (round ten): from ground cut off by water, explore swims back to the mainland; in the water with nothing to swim for, it climbs out', () => {
  const g = canalGame();
  const lv = g.level, p = g.player;
  // Unexplored on the near side: a back room behind a wall and a shut door, out of sight.
  for (let x = 2; x <= 9; x++) lv.tiles[idx(lv, x, 9)] = T.WALL;
  for (let y = 10; y <= 12; y++) lv.tiles[idx(lv, 9, y)] = T.WALL;
  lv.tiles[idx(lv, 5, 9)] = T.DOOR;
  lv.seen.fill(1);
  for (let x = 2; x <= 8; x++) for (let y = 10; y <= 12; y++) lv.seen[idx(lv, x, y)] = 0;
  lv.version++;
  p.x = 25; p.y = 7; g.afterMove();
  flasksOf(g, 2);
  const home = g.mainland();
  assert.equal(home[idx(lv, 25, 7)], 0, 'across the canal is cut off');
  assert.equal(home[idx(lv, 5, 5)], 1);
  assert.match(pressUntil(g, () => g.exploreStep()), /^The way on is through the canal\./);
  const [ex, ey] = g.swimYes.key.split(':')[2].split(',').map(Number);
  assert.equal(home[idx(lv, ex, ey)], 1, `the trip ends on the mainland (${ex},${ey})`);
  // Treading water with everything seen: climb out, onto the mainland.
  const w = canalGame();
  w.level.seen.fill(1);
  w.player.x = 15; w.player.y = 7; w.afterMove();
  assert.ok(w.inCanal());
  const r = pressUntil(w, () => w.exploreStep());
  assert.equal(w.inCanal(), false, `out of the water (${r})`);
  assert.equal(w.mainland()[idx(w.level, w.player.x, w.player.y)], 1);
});

await test('P4 (round ten review): come by a fall or a scroll, the stairs unseen, explore in the water climbs out and goes on on foot', () => {
  const g = canalGame();
  const lv = g.level, p = g.player;
  // Landed in the dark: only the water and its near bank are known, the way to
  // the up stairs at (3,3) is not, so the mainland is out of reach.
  lv.seen.fill(0); lv.lit.fill(0);
  lv.version++;
  p.x = 14; p.y = 7; g.lightDirty?.(); g.afterMove();
  flasksOf(g, 2);
  assert.ok(g.inCanal());
  assert.equal(g.mainland?.()[idx(lv, 13, 7)] ?? 0, 0, 'the bank is not yet known to join the stairs');
  assert.equal(g.exploreStep(), null, 'no "nothing left to explore" while treading water');
  assert.equal(g.inCanal(), false, 'climbed out');
  assert.equal(p.x, 13);
  // On foot from there: the near side, and never back into the water for bare ground.
  let r = null;
  for (let k = 0; k < 200 && r === null; k++) { r = g.exploreStep(); assert.equal(g.inCanal(), false, 'never back into the water'); }
  assert.match(String(r), /The rest lies across the water/);
  assert.ok(p.x < 14, `explored the near side (${p.x},${p.y})`);
  assert.equal(lv.seen[idx(lv, 3, 3)] > 0, true, 'found the way to the stairs');
});

await test('P4 (merge review): a landmark canal on another kind of level (hasCanal, not lv.canals) asks before a swim too', () => {
  const g = canalGame();
  delete g.level.canals; // the Drowned Belfry or Lock-gate Three on a streets or sewers level
  assert.ok(g.hasCanal() && !g.level.canals);
  flasksOf(g, 1);
  let r = null;
  for (let k = 0; k < 40 && !r && !g.inCanal(); k++) r = g.travelStep(20, 7);
  assert.equal(g.inCanal(), false, 'not swum without asking');
  assert.match(r, /^The way on is through the canal\..*Do the same again to swim\.$/);
  assert.equal(g.travelStep(20, 7), null);
  assert.equal(g.inCanal(), true, 'asked: the second press swims');
});

await test('P4: a lost flask stops auto and is a bad line with a callout; a crossing is one line', () => {
  const g = canalGame();
  const p = g.player;
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  assert.ok(g.addToInventory(g.makeItem('oil', { qty: 9 })));
  g.rng.chance = () => true; // every stroke loses one
  p.x = 13; g.afterMove();
  g.interrupt = null;
  g.move(1, 0);
  assert.equal(g.interrupt, 'oil');
  const lost = g.s.log.find((e) => /slips from your pack/.test(e.text));
  assert.equal(lost.cls, 'bad');
  // Round ten review: the callout, and the once-only hint it wakes (canal-flask).
  const call = g.fx.find((f) => f.t === 'callout' && f.text === '-1 FLASK');
  assert.ok(call, 'a -1 FLASK callout');
  const hint = HINTS.find((h) => h.id === 'canal-flask');
  assert.ok(hint, 'the canal-flask hint');
  assert.equal(hint.when(g, call), true);
  assert.equal(hint.when(g, { t: 'tick' }), false);
  assert.equal(hint.when(g, { ...call, text: 'DODGED' }), false);
  assert.ok(hint.text.length < 160 && /flask/.test(hint.text) && !/\bpress\b|\[[a-z]\]/i.test(hint.text), 'short, and names no key');
  g.move(1, 0); g.move(1, 0); g.move(1, 0);
  assert.equal(g.inCanal(), false);
  const swims = g.s.log.filter((e) => /canal/.test(e.text) && !/slips/.test(e.text));
  assert.equal(swims.length, 1, swims.map((e) => e.text).join(' | '));
  assert.match(swims[0].text, /^You swim the canal.*and haul yourself out, 3 flasks of oil the poorer\.$/);
});

// ---------- P5 ----------
await test('P5: a dry lantern with a flask: explore refuses once and names it; the gutter line and low warnings count flasks', () => {
  const g = arena('p5');
  const p = g.player;
  for (let x = 30; x <= 40; x++) for (let y = 2; y <= 12; y++) g.level.seen[idx(g.level, x, y)] = 0;
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  assert.ok(g.addToInventory(g.makeItem('oil', { qty: 2 })));
  p.oil = 0;
  const r = g.exploreStep();
  assert.match(r, /^Your lantern is dry and you carry 2 flasks of oil\. Fill it from your pack \(i\), or explore again to go on in the dark\.$/);
  assert.equal(g.exploreStep(), null, 'the next press goes on');
  assert.equal(g.exploreStep(), null, 'and keeps going');
  p.oil = 500; g.exploreStep(); p.oil = 0;
  assert.match(g.exploreStep() || '', /^Your lantern is dry/, 'asks again after a refill runs dry');
  // Without a flask: on in the dark.
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  assert.equal(g.exploreStep(), null);
  // The words.
  assert.ok(g.addToInventory(g.makeItem('oil', { qty: 12 })));
  assert.equal(g.flaskNote(true), ' You carry 12 flasks of oil: fill the lantern from your pack (i).');
  assert.equal(g.flaskNote(), ' You carry 12 flasks of oil.');
  p.oil = 201; p.dial = 2; g.burnOil(g.stats());
  if (p.oil <= 200) assert.match(g.s.log.map((e) => e.text).join('\n'), /running low on oil\. You carry 12 flasks of oil\./);
  // The hints: one for dry with a flask, the old one without.
  const flaskHint = HINTS.find((h) => h.id === 'oil-out-flask'), out = HINTS.find((h) => h.id === 'oil-out');
  g.s.depth = 3; p.oil = 0;
  assert.ok(flaskHint.when(g, { t: 'tick' }) && !out.when(g, { t: 'tick' }));
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  assert.ok(!flaskHint.when(g, { t: 'tick' }) && out.when(g, { t: 'tick' }));
  // On the Dawn road the stone lights the way: no refusal, no dry-lantern hint.
  assert.ok(g.addToInventory(g.makeItem('oil', { qty: 4 })));
  delete g.s.dryAsk;
  g.onDawnRoad = () => true;
  assert.equal(g.dryRefusal(), null, 'no refusal on the Dawn road');
  assert.ok(!flaskHint.when(g, { t: 'tick' }), 'no oil-out-flask hint on the road');
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  assert.ok(!out.when(g, { t: 'tick' }), 'no oil-out hint on the road');
  delete g.onDawnRoad;
});

// ---------- P6 ----------
await test('P6: blows, shots and ticks name what they cost you', () => {
  const g = arena('p6');
  const p = g.player;
  const m = foe(g, 'goblin', 6, 7, { hunting: true });
  g.rng.chance = () => true;
  const hp0 = p.hp;
  g.attack(m, p);
  const hit = g.s.log.find((e) => /hits you/.test(e.text));
  assert.ok(hit, 'a hit line');
  assert.equal(hit.text, `The tunnel goblin savagely hits you (${hp0 - p.hp}).`);
  const hx = foe(g, 'hexer', 9, 7, { hunting: true });
  const hp1 = p.hp;
  g.shoot(hx, p, g.mdef(hx).ranged);
  const shot = g.s.log.filter((e) => /goblin hexer/.test(e.text)).pop();
  if (hp1 > p.hp) assert.match(shot.text, new RegExp(`\\(${hp1 - p.hp}\\)\\.$`));
  // Burning ticks: one line that adds up.
  p.status.burning = 5;
  const hp2 = p.hp;
  for (let k = 0; k < 3; k++) { g.tickStatus(p); g.s.turn++; }
  const burn = g.s.log.filter((e) => /^You burn/.test(e.text));
  assert.equal(burn.length, 1);
  assert.equal(burn[0].text, `You burn (${hp2 - p.hp} in all).`);
  assert.equal(burn[0].n, 3);
  // Oil drained: amount in the line.
  p.oil = 500;
  const wisp = foe(g, 'wisp', 6, 6, { hunting: true });
  g.attack(wisp, p);
  assert.match(g.s.log.map((e) => e.text).join('\n'), /The lantern wisp drinks \d+ oil from your lantern\./);
});

await test('P6: Searing Glass says what it dealt', async () => {
  const { MAGIC_TEXT } = await import('../src/data/magic.js');
  assert.equal(MAGIC_TEXT.searHit(2, 0, 14), 'It sears 2 things for 14.');
  assert.equal(MAGIC_TEXT.searHit(1, 0, 6), 'It sears one thing for 6.');
  assert.equal(MAGIC_TEXT.strewOn(2), 'Burning oil spills from the air, under 2 things.');
});

// ---------- P7 ----------
await test('P7: one Escape with a hunter in view does not open the menu; two do; one just after closing an aim is swallowed', async () => {
  const { UI } = await import('../src/ui.js');
  const g = arena('p7');
  const stub = { game: g, after() {}, closedAt: 0, escArm: 0 };
  const ok = (s) => UI.prototype.escapeOk.call(s);
  assert.equal(ok(stub), true, 'nothing in view: the menu');
  foe(g, 'goblin', 8, 7, { hunting: true });
  assert.equal(ok(stub), false, 'a hunter: asks first');
  assert.equal(lastLog(g), 'Press Esc again for the menu.');
  assert.equal(ok(stub), true, 'the second opens it');
  stub.closedAt = Date.now();
  stub.escArm = Date.now();
  assert.equal(ok(stub), false, 'just after an aim closed: swallowed');
});

// ---------- P8 ----------
await test('P8: travel to a solid thing stops beside it; a cage says what it is; townsfolk do not block a path', () => {
  const g = arena('p8');
  const lv = g.level;
  lv.tiles[idx(lv, 20, 7)] = T.WALL; lv.version++; g.afterMove();
  let r = null;
  for (let k = 0; k < 40 && r !== 'arrived'; k++) r = g.travelStep(20, 7);
  assert.equal(r, 'arrived');
  assert.equal(Math.max(Math.abs(g.player.x - 20), Math.abs(g.player.y - 7)), 1);
  // A bone cage.
  const p = g.player;
  const i = idx(lv, p.x + 1, p.y);
  if (lv.tiles[i] !== T.FLOOR) { p.x = 5; p.y = 7; }
  const j = idx(lv, p.x + 1, p.y);
  g.s.tellCages = [{ depth: g.s.depth, until: g.s.turn + 3, cells: [[j, T.FLOOR]] }];
  lv.tiles[j] = T.PILLAR; lv.version++;
  assert.equal(g.move(1, 0), false);
  assert.match(lastLog(g), /^Bone bars the way: the priest’s cage\. It crumbles in 3 turns\.$/);
  // Townsfolk.
  const g2 = arena('p8b');
  const lv2 = g2.level;
  for (let x = 2; x <= 40; x++) for (let y = 2; y <= 12; y++) if (y !== 7) lv2.tiles[idx(lv2, x, y)] = T.WALL;
  lv2.version++;
  const u = foe(g2, 'urchin', 7, 7);
  g2.afterMove();
  assert.ok(g2.knowsMonster(u));
  assert.equal(g2.travelStep(10, 7), null, 'travel goes on');
  assert.equal(g2.travelStep(10, 7), null, 'and squeezes past');
  assert.ok(g2.player.x >= 7);
});

await test('P8: a blocked walk never stops in silence', async () => {
  const { UI } = await import('../src/ui.js');
  const g = arena('p8c');
  const m = foe(g, 'goblin', 6, 7);
  g.blockAt = [6, 7];
  assert.equal(UI.prototype.blockedLine.call({ game: g }), 'The tunnel goblin is in the way.');
  g.blockAt = [9, 9];
  assert.equal(UI.prototype.blockedLine.call({ game: g }), 'Something is in the way.');
  m.hp = 0;
});

// ---------- P9 ----------
await test('P9: a spell is offered only targets its bolt can reach', () => {
  const g = arena('p9', 3, 'wickwright');
  const ember = g.spellDef('ember'), sear = g.spellDef('sear');
  assert.equal(ember.aim, 'bolt'); assert.equal(sear.aim, 'beam');
  const a = foe(g, 'goblin', 9, 7, { hunting: true });
  const b = foe(g, 'goblin', 11, 7, { hunting: true }); // behind a, on the same line
  const list = g.spellTargets(ember);
  assert.ok(list.includes(a), 'the near one');
  assert.ok(!list.includes(b), 'not the one behind it: the dart would stop at the first');
  assert.ok(g.spellTargets(sear).includes(b), 'a beam goes through to it');
  // Round a corner: in sight (seen past the wall's edge) but no straight flight.
  const lv = g.level;
  a.hp = 0; b.hp = 0; g.afterMove();
  for (let y = 2; y <= 12; y++) if (y !== 4) lv.tiles[idx(lv, 8, y)] = T.WALL;
  lv.version++; g.lightDirty?.(); g.afterMove();
  const c = foe(g, 'goblin', 9, 6, { hunting: true });
  if (g.canSee(c)) assert.ok(!g.spellTargets(ember).includes(c), 'seen past a corner, but the dart cannot reach it');
});

// ---------- P10 ----------
await test('P10: an, not a; the echo of a night before yours; the stairs line kept quiet on an automatic descent', () => {
  const g = arena('p10');
  g.seenMonsters = new Set();
  foe(g, 'inkling', 9, 7);
  if (g.reg.monster.inkling) assert.ok(g.s.log.some((e) => e.text === 'You see an inkling.'), g.s.log.map((e) => e.text).slice(-3).join(' | '));
  assert.equal(ECHO_TEXT.seenOld, 'A pale shimmer hangs in your light: an echo of a night long before yours.');
  // The once-only echo hint fits both kinds of echo (it follows either line).
  const echoHint = HINTS.find((h) => h.id === 'echo').text;
  assert.ok(!/last night|before yours/.test(echoHint), echoHint);
  const p = g.player;
  p.x = 37; p.y = 10; g.afterMove();
  g.autoDescend = true; g.move(1, 0); g.autoDescend = false;
  assert.ok(!/Stairs lead down from here/.test(lastLog(g)));
  g.move(-1, 0); g.move(1, 0);
  assert.match(lastLog(g), /Stairs lead down from here/);
  // The devotion hint by unlock state; hp-half for the casters.
  assert.ok(HINTS.find((h) => h.id === 'devotion-open'));
  assert.match(HINTS.find((h) => h.id === 'hp-half-wick').text, /Tallow-mend/);
  assert.match(HINTS.find((h) => h.id === 'hp-half-wick').text, /will not outpace a heavy hitter/);
  assert.match(HINTS.find((h) => h.id === 'hp-half-candle').text, /Small Mercy/);
});

// ---------- P11 ----------
await test('P11: rest plays at Instant pace with nothing in view, whatever the setting; Calm still paces explore', () => {
  assert.equal(paceDelay('calm', 0, false, false, true), 0);
  assert.equal(paceDelay('brisk', 5, false, true, true), 0, 'reduced motion too');
  assert.ok(paceDelay('calm', 0, true, false, true) > 0, 'something in view: paced');
  assert.equal(paceDelay('calm', 0, false), 45, 'explore at Calm');
});

// ---------- P12 ----------
await test('P12: teaching: a What\'s new line, README and CHANGELOG', () => {
  const lines = WHATS_NEW.map((w) => `${w.title} ${w.text}`).join('\n');
  assert.match(lines, /pack letters/i);
  assert.match(lines, /Esc/);
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /keeps its letter/);
  const log = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  assert.match(log, /Explore and rest wait less/);
});

// ---------- the fun test after the sweep ----------
await test('fun-after: the Throw sheet opens on a flask, never on a potion you know', async () => {
  const { throwPick } = await import('../src/ui.js');
  const def = (it) => reg.item[it.type], worn = (it) => !!it.worn, known = (it) => it.known !== false;
  const pick = (types) => throwPick(types.map((t) => (typeof t === 'string' ? { type: t } : t)), def, worn, known, 0);
  assert.equal(pick(['p_heal', 'oil']), 1, 'the flask, not the healing');
  assert.equal(pick(['p_heal', 'tinder', 'oil']), 1, 'a tinderstick is made to be thrown too');
  assert.equal(pick([{ type: 'dagger', worn: true }, 'p_heal', 'dagger']), 2, 'a spare dagger, not the one in your hand');
  assert.equal(pick(['p_heal', { type: 'p_vigor', known: false }]), 1, 'an unknown potion (throw it to learn it) before a known one');
  assert.equal(pick(['p_heal']), 0, 'nothing else: where it was');
});

await test('fun-after: explore and rest held up by something far off: a second press waits a turn, watching it', async () => {
  const { UI, FAR_HOLD, FAR_RX } = await import('../src/ui.js');
  const g = arena('fa-far');
  for (let x = 30; x <= 40; x++) for (let y = 2; y <= 12; y++) g.level.seen[idx(g.level, x, y)] = 0;
  const m = foe(g, 'goblin', 5 + FAR_HOLD + 6, 7, { hunting: true });
  m.speed = 0; m.energy = -1e9; // it hovers there
  const ui = Object.create(UI.prototype);
  ui.game = g;
  const r = g.exploreStep();
  assert.match(r, FAR_RX);
  const said = ui.farHold(r, 'explore');
  assert.equal(said, `${r} Explore again to wait a turn.`);
  const t = g.s.turn;
  assert.equal(ui.waitHeld('explore'), true, 'the second press at the spot waits');
  assert.equal(g.s.turn, t + 1);
  assert.equal(ui.waitHeld('explore'), false, 'only once per refusal');
  assert.match(ui.farHold(g.exploreStep(), 'explore', true), /^You wait a turn\. The tunnel goblin is still in sight \(11 tiles east\)\. Explore again to wait a turn\.$/);
  // Rest says the same in its own words; a press elsewhere (or for the other) does not wait.
  g.player.hp = 10;
  assert.match(ui.farHold(g.restStep(), 'rest'), / Rest again to wait a turn\.$/);
  assert.equal(ui.waitHeld('explore'), false);
  // Close by (FAR_HOLD tiles or nearer): a plain refusal, nothing to wait for.
  m.x = 5 + FAR_HOLD; g.afterMove();
  const near = g.exploreStep();
  assert.equal(ui.farHold(near, 'explore'), near);
  // The go-anyway offer for things not hunting you is left as it was.
  m.hunting = false; m.x = 5 + FAR_HOLD + 6; g.afterMove();
  const any = 'Not with the tunnel goblin in sight (11 tiles east). Explore again to go on anyway.';
  assert.equal(ui.farHold(any, 'explore'), any);
});

await test('fun-after: a held key or a quick second press does not attack a peaceful one your light warned off', async () => {
  const { UI, BUMP_GUARD_MS } = await import('../src/ui.js');
  const g = arena('fa-bump');
  const m = foe(g, 'goblin', 6, 7);
  const ui = Object.create(UI.prototype);
  ui.game = g;
  assert.equal(ui.heldBump([1, 0]), false, 'no warning: a bump is a bump');
  g.s.parleyWarn = m.id; ui.warnAt = Date.now();
  assert.equal(ui.heldBump([1, 0], true), true, 'a held key’s repeat');
  assert.equal(ui.heldBump([1, 0]), true, 'a second press straight after');
  assert.equal(ui.heldBump([0, 1]), false, 'another way');
  ui.warnAt = Date.now() - BUMP_GUARD_MS - 1;
  assert.equal(ui.heldBump([1, 0]), false, 'a fresh press a moment later attacks, as the warning says');
  assert.equal(ui.heldBump([1, 0], true), true, 'but never a repeat');
  // The warning's time is taken when the UI first sees it.
  const src = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.match(src, /if \(\(g\.s\.parleyWarn \?\? null\) !== \(this\.warnSeen \?\? null\)\) \{ this\.warnSeen = g\.s\.parleyWarn \?\? null; this\.warnAt = Date\.now\(\); \}/);
  assert.match(src, /else if \(!this\.heldBump\(dir, e\.repeat\)\) this\.do\(\(\) => g\.move\(dir\[0\], dir\[1\]\)\);/);
});

await test('fun-after: a throw aims first at something it can reach, not at one behind a sleeper in the line', async () => {
  const { UI } = await import('../src/ui.js');
  const g = arena('fa-aim');
  const flask = g.makeItem('oil'); g.player.inv.push(flask);
  const sleeper = foe(g, 'goblin', 7, 7, { asleep: true }); sleeper.asleep = true;
  const behind = foe(g, 'goblin', 9, 7, { hunting: true });
  const clear = foe(g, 'goblin', 5, 12, { hunting: true });
  g.afterMove();
  const ui = Object.create(UI.prototype);
  ui.game = g; let at = null;
  ui.setTarget = (x, y) => { at = [x, y]; };
  ui.startTarget(flask.id, 'throw');
  assert.deepEqual(at, [clear.x, clear.y], 'the one it can reach');
  assert.deepEqual(ui.targeting.list.map((m) => m.id), [clear.id, sleeper.id, behind.id], 'reachable first, then awake, then nearest');
});

await test('fun-after: a Lore of Ruin find waits while something hunts you in sight', async () => {
  const src = readFileSync(new URL('../src/ui-lore.js', import.meta.url), 'utf8');
  assert.match(src, /g\.threats\?\.\(\)\.some\(\(m\) => m\.hunting\)\) \{ this\.loreToastBusy = true; setTimeout\(next, LORE_WAIT_MS\); return; \}/);
});

// ---------- round ten: the pack and the fight (item 2: v throws with no launcher) ----------
await test('round ten: quickThrow picks an unworn dagger, else sling stones; never a worn dagger, potion, flask, scroll or arrows', async () => {
  const { quickThrow } = await import('../src/ui.js');
  const def = (it) => reg.item[it.type], worn = (it) => !!it.worn;
  const pick = (types) => quickThrow(types.map((t) => (typeof t === 'string' ? { type: t } : t)), def, worn)?.type ?? null;
  assert.equal(pick(['p_heal', 'stones', 'dagger']), 'dagger', 'a dagger before stones');
  assert.equal(pick(['oil', 'stones']), 'stones', 'stones with no dagger');
  assert.equal(pick([{ type: 'dagger', worn: true }, 'stones']), 'stones', 'never the dagger in your hand');
  assert.equal(pick([{ type: 'dagger', worn: true }, 'p_heal', 'oil', 's_map', 'arrows', 'tinder']), null, 'nothing to throw by hand: null');
  assert.equal(pick([]), null);
});

await test('round ten: the refusal no longer calls stones useless, and says v throws', async () => {
  const { FIRE_TEXT } = await import('../src/archery.js');
  assert.doesNotMatch(FIRE_TEXT.none, /no use by hand/);
  assert.match(FIRE_TEXT.none, /press v to throw them instead/); // "press", so a phone reads "tap Shoot" (tools/test-touch.mjs PC8)
  assert.match(FIRE_TEXT.none, /weapon stays in your hand/);
  assert.ok(readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8').includes('g.msg(FIRE_TEXT.none'), 'startFire says it');
});

await test('round ten: v with a sword in hand and a dagger in the pack aims a throw; a second v throws it and the sword stays wielded', async () => {
  const { UI, KEYMAP } = await import('../src/ui.js');
  const g = arena('r10-v', 3, 'sellsword');
  const p = g.player;
  const sword = g.equipped('weapon');
  assert.equal(sword.type, 'shortsword');
  const dagger = g.makeItem('dagger'); p.inv.push(dagger);
  const m = foe(g, 'slinger', 9, 7, { hunting: true });
  m.hp = m.maxHp = 500;
  const ui = Object.create(UI.prototype);
  ui.game = g; ui.meta = {}; ui.r = {}; // the keymap and dirs getters read meta.keys
  ui.setTarget = (x, y) => { ui.targeting.x = x; ui.targeting.y = y; };
  ui.banner = () => {}; ui.after = () => {};
  const key = Object.keys(KEYMAP).find((k) => KEYMAP[k] === 'fire');
  ui.startFire();
  assert.equal(ui.targeting?.mode, 'throw', 'v opens a throw');
  assert.equal(ui.targeting.itemId, dagger.id, 'of the spare dagger');
  assert.match(ui.targeting.label, /^Throw dagger/);
  const n = p.inv.length, hp = m.hp;
  ui.targetKey({ key, preventDefault() {} });
  assert.equal(ui.targeting, null, 'the second v let fly');
  assert.equal(p.inv.length, n - 1, 'the dagger left the pack');
  assert.ok(g.s.items.some((it) => it.type === 'dagger') || m.hp < hp, 'it flew');
  assert.equal(g.equipped('weapon'), sword, 'the sword is still in hand');
  // With nothing to throw, v says so, in the new words.
  ui.startFire();
  assert.equal(ui.targeting, null);
  assert.match(g.s.log[g.s.log.length - 1].text, /press v to throw them instead/);
});

await test('round ten: the keep-away hint, when a thing that keeps its distance shoots you and you hold no bow', async () => {
  const h = HINTS.find((x) => x.id === 'keep-away');
  assert.ok(h && h.key === 'v' && h.text.length <= 160, 'the hint');
  assert.ok(HINTS.findIndex((x) => x.id === 'keep-away') === HINTS.findIndex((x) => x.id === 'launcher') + 1, 'after the launcher hint');
  const shot = { t: 'dmg', player: true, kind: 'ranged', n: 2 };
  const setup = (type, weapon) => {
    const g = arena(`r10-ka-${type}-${weapon}`);
    const w = g.makeItem(weapon); w.veiled = false; w.cursed = false; g.player.inv.push(w); g.toggleEquip(w.id);
    foe(g, type, 10, 7, { hunting: true });
    return g;
  };
  assert.equal(!!h.when(setup('slinger', 'shortsword'), shot), true, 'a slinger, a short sword in hand');
  assert.equal(!!h.when(setup('hexer', 'shortsword'), shot), true, 'a hexer');
  assert.equal(!!h.when(setup('slinger', 'sling'), shot), false, 'not with a sling wielded');
  assert.equal(!!h.when(setup('bat', 'shortsword'), shot), false, 'not for a bat');
  assert.equal(!!h.when(setup('slinger', 'lamphook'), shot), false, 'not with a lamphook wielded: v reaches with the hook, it does not throw');
  assert.match(h.text, /press v to throw a dagger or stone/);
  assert.equal(!!h.when(setup('slinger', 'shortsword'), { t: 'tick' }), false, 'only when a shot lands');
});

await test('round ten: Help says throwing keeps your weapon in hand and v throws with no bow; Fighting under 280 words, Keys under 400', async () => {
  const { HELP_TABS, tabText, KEY_TEXT } = await import('../src/ui-help.js');
  const { KEYMAP } = await import('../src/ui.js');
  const fight = tabText(HELP_TABS.find((t) => t.id === 'fighting'), { keymap: KEYMAP });
  assert.match(fight, /keeps your weapon in hand/);
  assert.match(fight, /throws a dagger or stone/);
  // A thrown dagger gets +2 (src/game.js throwItem); a hammer or a greatsword thrown still hits harder.
  assert.doesNotMatch(fight, /hit hardest/);
  assert.match(fight, /Thrown daggers get \+2/);
  assert.match(readFileSync(new URL('../src/game.js', import.meta.url), 'utf8'), /d\.id === 'dagger' \? 2 : 0/);
  assert.match(fight, /up to two hunters beside you follow/); // src/stairs.js takes up to two
  assert.doesNotMatch(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), /daggers hit hardest/);
  assert.ok(fight.split(' ').length < 280, `Fighting: ${fight.split(' ').length} words`);
  const keys = tabText(HELP_TABS.find((t) => t.id === 'keys'), { keymap: KEYMAP });
  assert.ok(keys.split(' ').length < 400, `Keys: ${keys.split(' ').length} words`);
  assert.match(KEY_TEXT.fire, /lamphook/);
  assert.match(KEY_TEXT.fire, /throw a dagger or stone/);
  assert.match(WHATS_NEW.find((b) => b.id === 'arts').text, /throws a dagger or a stone/);
  assert.match(readFileSync(new URL('../README.md', import.meta.url), 'utf8'), /with neither, throw a dagger or stone/);
});

await new Promise((r) => setTimeout(r, 50));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
