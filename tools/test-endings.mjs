#!/usr/bin/env node
// The Dawnstone choice (roadmap group 7, item 1): lifting the stone offers a
// choice of endings (src/data/endings.js) instead of ending the run on the spot.
// Run with: node tools/test-endings.mjs
import assert from 'node:assert/strict';
import { Game, buildRegistry, MAX_DEPTH } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { ENDINGS } from '../src/data/endings.js';
import { CODEX } from '../src/data/echoes.js';
import { hasDawnRoad } from '../src/ui-whatsnew.js';
import { makeRegistry, Bot } from './sim.mjs';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import mods from '../mods/index.js';

let passed = 0, failed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
};

const reg = makeRegistry();
const roundTrip = (g) => new Game(g.reg, JSON.parse(JSON.stringify(g.toJSON())));

// A lit empty room on depth 3, a rat asleep nearby, the Dawnstone one step east.
function stoneRoom(seed = 'stone', r = reg) {
  const g = new Game(r).newRun(seed);
  g.enterLevel(3);
  const lv = g.level;
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    const i = idx(lv, x, y);
    lv.tiles[i] = x === 0 || y === 0 || x === lv.w - 1 || y === lv.h - 1 ? T.WALL : T.FLOOR;
    lv.seen[i] = 1; lv.lit[i] = 1;
  }
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const p = g.player;
  p.x = 30; p.y = 20;
  g.s.items.push(g.makeItem('dawnstone', { x: 31, y: 20 }));
  g.afterMove();
  return g;
}

test('lifting the stone offers END HERE (first) and THE DAWN ROAD, and does not end the run yet', () => {
  const g = stoneRoom();
  assert.ok(g.move(1, 0));
  const c = g.s.pendingChoice;
  assert.equal(c?.kind, 'dawnstone');
  assert.deepEqual(c.options.map((o) => o.id), ['end', 'road']);
  assert.equal(g.s.over, false);
  assert.equal(g.s.won, false);
  assert.ok(g.carriesDawnstone(), 'the stone is in your hands');
  assert.ok(!g.s.items.some((it) => it.type === 'dawnstone'), 'off the floor');
  assert.ok(g.fx.some((e) => e.t === 'dawn'), 'light floods the level (with its sound)');
  assert.ok(g.s.log.some((l) => /You lift the Dawnstone/.test(l.text)));
});

test('the world holds still while the choice is open: no monster turns, no commands', () => {
  const g = stoneRoom('hold');
  const p = g.player;
  const rat = g.spawn('rat', p.x + 3, p.y, { asleep: false });
  rat.hunting = true;
  const turn0 = g.s.turn, at0 = [rat.x, rat.y];
  g.move(1, 0);
  assert.equal(g.s.turn, turn0, 'the lifting step runs no monster turns');
  assert.deepEqual([rat.x, rat.y], at0, 'the rat did not move on the lifting step');
  const turn = g.s.turn, at = [rat.x, rat.y], hp = p.hp;
  assert.equal(g.move(1, 0), false, 'moving is refused');
  assert.equal(g.wait(), false, 'waiting is refused');
  assert.equal(g.s.turn, turn);
  assert.deepEqual([rat.x, rat.y], at, 'the rat did not move');
  assert.equal(p.hp, hp);
  assert.equal(g.s.pendingChoice?.kind, 'dawnstone', 'the choice is still open');
});

test('END HERE wins the run with the usual score', () => {
  const g = stoneRoom('end');
  g.move(1, 0);
  assert.ok(g.choose(0));
  assert.ok(g.s.won && g.s.over);
  assert.equal(g.s.ending, 'end');
  assert.equal(g.s.pendingChoice, null);
  assert.ok(g.fx.some((e) => e.t === 'win'));
  assert.ok(g.summary().score >= 3000);
  assert.equal(g.move(1, 0), false, 'no moves after the end');
});

test('walking away (declineChoice) takes END HERE: the stone is never left lifted and the run never stuck', () => {
  const g = stoneRoom('decline');
  g.move(1, 0);
  assert.ok(g.declineChoice());
  assert.ok(g.s.won && g.s.over);
  assert.equal(g.s.ending, 'end');
});

test('a bad option index, or an ending a mod since removed, falls back to END HERE', () => {
  const g = stoneRoom('fallback');
  g.move(1, 0);
  assert.ok(g.choose(7));
  assert.ok(g.s.won && g.s.over);
  const h = stoneRoom('fallback-2');
  h.move(1, 0);
  h.s.pendingChoice.options.unshift({ id: 'gone', name: 'Gone', desc: '' });
  assert.ok(h.choose(0));
  assert.ok(h.s.won && h.s.over);
});

test('the choice survives save and load, and END HERE still wins after loading', () => {
  const g = stoneRoom('save');
  g.move(1, 0);
  const h = roundTrip(g);
  assert.equal(h.s.pendingChoice?.kind, 'dawnstone');
  assert.deepEqual(h.s.pendingChoice.options, g.s.pendingChoice.options);
  assert.ok(h.carriesDawnstone());
  assert.equal(h.s.over, false);
  assert.equal(h.move(1, 0), false, 'still holding still after loading');
  assert.ok(h.choose(0));
  assert.ok(h.s.won && h.s.over);
});

test('entering a level never drops the stone\'s choice', () => {
  const g = stoneRoom('enter');
  g.move(1, 0);
  g.enterLevel(4);
  assert.equal(g.s.pendingChoice?.kind, 'dawnstone');
});

test('a pack can add an ending; END HERE stays first, ok() gates it, and one that neither ends nor goes on still ends', () => {
  let took = 0;
  const mod = { name: 'test-endings', setup(api) {
    api.addEnding({ id: 'stay', name: 'Stay', desc: 'Sit with it.', ok: (g) => g.s.depth === 3, take: () => { took++; } });
    api.addEnding({ id: 'never', name: 'Never', desc: 'Not offered.', ok: () => false, take: () => {} });
  } };
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [...mods, mod]);
  assert.deepEqual(r.endings.map((e) => e.id), ['end', 'road', 'keeper', 'stay', 'never']);
  const g = stoneRoom('mod', r);
  g.move(1, 0);
  assert.deepEqual(g.s.pendingChoice.options.map((o) => o.id), ['end', 'road', 'stay']);
  assert.ok(g.choose(2));
  assert.equal(took, 1);
  assert.ok(g.s.won && g.s.over, 'it did not set s.dawn.road, so the run ends');
});

test('the base list is END HERE alone; the Dawn Road and the Keeper come from their packs, and the road brings in its What\'s new line', () => {
  assert.deepEqual(ENDINGS.map((e) => e.id), ['end']);
  assert.deepEqual(reg.endings.map((e) => e.id), ['end', 'road', 'keeper']);
  assert.equal(hasDawnRoad(), true);
});

test('with every Codex page known the stone offers END HERE, THE DAWN ROAD and SET IT BACK, in that order', () => {
  const g = stoneRoom('order');
  g.s.chron.codex = Object.fromEntries(CODEX.map((p) => [p.id, 1]));
  g.move(1, 0);
  assert.deepEqual(g.s.pendingChoice.options.map((o) => o.id), ['end', 'road', 'keeper']);
  g.declineChoice();
  assert.equal(g.s.ending, 'end', 'Esc still takes END HERE');
});

test('sim: the bot takes END HERE and the run ends as a win', () => {
  const g = stoneRoom('bot');
  const bot = new Bot(g);
  g.move(1, 0);
  for (let k = 0; k < 5 && !g.s.over; k++) bot.step();
  assert.ok(g.s.won && g.s.over);
  assert.equal(g.s.ending, 'end');
});

test('sim: on the Warden\'s hall, the bot walks to the stone, lifts it and ends the run', () => {
  const g = new Game(reg).newRun('bot-hall');
  g.enterLevel(MAX_DEPTH);
  const p = g.player;
  p.hp = p.maxHp = 400;
  // The Warden falls at once and drops the stone; the hall is emptied: this checks the stone, not the fight.
  const w = g.s.monsters.find((m) => g.mdef(m).carries === 'dawnstone');
  assert.ok(w, 'the Warden carries the stone');
  g.damage(w, w.hp + 999, 'melee', p);
  g.s.monsters = [];
  g.level.seen.fill(1); // the bot paths over what it has seen (a real fight has shown it the hall)
  g.s.wanderers = 1e9;
  const stone = g.s.items.find((it) => it.type === 'dawnstone');
  assert.ok(stone, 'the hall has the stone');
  const bot = new Bot(g);
  let lifted = false;
  for (let k = 0; k < 3000 && !g.s.over; k++) {
    bot.step();
    if (g.s.pendingChoice?.kind === 'dawnstone') lifted = true;
    p.hp = p.maxHp;
  }
  assert.ok(lifted, 'the choice was offered');
  assert.ok(g.s.won && g.s.over, `the run ended in a win (turn ${g.s.turn})`);
});

test('sim: the stone dropped where the bot has seen nothing, it explores to it instead of waiting', () => {
  const g = new Game(reg).newRun('bot-hall-dark');
  g.enterLevel(MAX_DEPTH);
  const p = g.player;
  p.hp = p.maxHp = 400;
  const w = g.s.monsters.find((m) => g.mdef(m).carries === 'dawnstone');
  g.damage(w, w.hp + 999, 'melee', p);
  g.s.monsters = [];
  g.level.seen.fill(0); // nothing of the hall seen: no path to the stone at first
  const pi = idx(g.level, p.x, p.y);
  g.level.seen[pi] = 1;
  g.s.wanderers = 1e9;
  assert.ok(g.s.items.some((it) => it.type === 'dawnstone'));
  const bot = new Bot(g);
  let lifted = false;
  for (let k = 0; k < 3000 && !g.s.over; k++) {
    bot.step();
    if (g.s.pendingChoice?.kind === 'dawnstone') lifted = true;
    p.hp = p.maxHp;
  }
  assert.ok(lifted, `the choice was offered (turn ${g.s.turn}, last: ${bot.lastReason})`);
  assert.ok(g.s.won && g.s.over);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
