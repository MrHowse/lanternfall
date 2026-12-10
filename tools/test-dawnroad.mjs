#!/usr/bin/env node
// The Dawn Road home (roadmap group 7, item 2; src/dawnroad.js): taking the
// road from the Dawnstone's choice, the stone's light, every depth waking, the
// hollows that follow you, relit lamps as refuges, no shortcuts home, the dawn
// win (double score) in Emberwell, a fall on the road as an ordinary win, the
// Chronicle (dawnWins, the Warden's '@dawn' memory), save and load, and the
// bot with --dawn.
// Run with: node tools/test-dawnroad.mjs
import assert from 'node:assert/strict';
import { Game, WANDER_MAX } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { advanceChronicle, emptyChronicle } from '../src/chronicle.js';
import { makeRegistry, Bot, headline } from './sim.mjs';
import { DAWN, ROAD_TEXT, DAWN_MEMORY, HOLLOW } from '../src/data/dawnroad.js';
import { WARDEN_ADAPT, learnLine } from '../src/data/warden-memory.js';
import { HINTS } from '../src/data/hints.js';
import * as L from '../src/data/lamps.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const roundTrip = (g) => new Game(g.reg, JSON.parse(JSON.stringify(g.toJSON())));
const logHas = (g, re) => g.s.log.some((m) => re.test(m.text));

// Down to depth `d` the usual way (levels 1..d kept), then lift the stone where you stand.
function lifted(d = 3, seed = 'road-1', opts = {}) {
  const g = new Game(reg).newRun(seed, 'wanderer', { chronicle: opts.chronicle });
  for (let k = 1; k <= d; k++) g.enterLevel(k, { arrive: 'down' });
  if (opts.clear) { g.s.monsters = []; g.s.wanderers = WANDER_MAX; }
  const p = g.player;
  p.hp = p.maxHp = opts.hp ?? p.maxHp;
  g.s.items.push(g.makeItem('dawnstone', { x: p.x, y: p.y }));
  g.autoPickup();
  assert.equal(g.s.pendingChoice?.kind, 'dawnstone');
  return g;
}
const takeRoad = (g) => { const i = g.s.pendingChoice.options.findIndex((o) => o.id === 'road'); assert.ok(i > 0, 'the road is offered after END HERE'); assert.ok(g.choose(i)); return g; };
// Stand on this level's stairs up.
const toUpstairs = (g) => { const u = g.level.start; g.player.x = u.x; g.player.y = u.y; g.afterMove(); };

test('taking the road: the run goes on, not won yet; the stone burns at 9, noticed from 22, and the world moves again', () => {
  const g = takeRoad(lifted(3, 'road-take'));
  assert.equal(g.s.over, false);
  assert.equal(g.s.won, false);
  assert.ok(g.s.dawn.road && g.onDawnRoad());
  assert.equal(g.s.dawn.road.from, 3);
  const st = g.stats();
  assert.equal(st.light, DAWN.light);
  assert.equal(st.lit, true);
  assert.equal(st.notice, DAWN.notice);
  assert.ok(logHas(g, /You turn for home/));
  assert.ok(g.fx.some((e) => e.t === 'roadStart'), 'setting out is seen and heard');
  const t = g.s.turn;
  assert.ok(g.wait(), 'commands work again');
  assert.equal(g.s.turn, t + 1);
});

test('the stone\'s light: the dial and the shutter do nothing, the lantern stays in hand, and no oil burns', () => {
  const g = takeRoad(lifted(3, 'road-dial', { clear: true, hp: 999 }));
  const p = g.player, oil = p.oil, dial = p.dial;
  assert.equal(g.setDial(0), false);
  assert.equal(g.toggleShutter(), false);
  assert.equal(p.dial, dial);
  assert.equal(g.setLantern(), false);
  assert.equal(p.lantern, null);
  assert.ok(logHas(g, /The stone burns as it will/));
  for (let k = 0; k < 20; k++) { g.wait(); p.hp = p.maxHp; }
  assert.equal(p.oil, oil, 'the stone burns no oil');
  assert.equal(g.stats().light, DAWN.light, 'still 9');
  // Even with the lantern dry, the stone lights.
  p.oil = 0;
  assert.equal(g.stats().lit, true);
});

test('every depth wakes and hunts: on setting out and on each arrival', () => {
  const g = lifted(3, 'road-wake');
  for (const m of g.s.monsters) { m.asleep = true; m.hunting = false; }
  takeRoad(g);
  const ok = (m) => !m.disguised && !g.mdef(m).townsfolk;
  assert.ok(g.s.monsters.filter(ok).length > 0);
  assert.ok(g.s.monsters.filter(ok).every((m) => !m.asleep && m.hunting), 'the depth you lifted it on is awake');
  toUpstairs(g);
  g.ascend();
  assert.equal(g.s.depth, 2);
  const here = g.s.monsters.filter((m) => ok(m) && g.mdef(m).id !== 'hollow');
  assert.ok(here.length > 0);
  assert.ok(here.every((m) => !m.asleep && m.hunting), 'depth 2 is awake and hunting');
  assert.ok(logHas(g, /wakes to the stone's light/));
});

test('hollows: they climb out of the stairs behind you, and the ones alive follow you up, with one more each depth', () => {
  const g = takeRoad(lifted(4, 'road-hollow', { clear: true, hp: 999 }));
  assert.equal(g.reg.monster.hollow?.hollow, true);
  assert.equal(g.s.dawn.rise.hp.length, DAWN.hollowsFirst);
  for (let k = 0; k < DAWN.hollowDelay + 3; k++) g.wait();
  const hs = g.hollowsHere();
  assert.equal(hs.length, DAWN.hollowsFirst, 'the first came out');
  assert.ok(hs.every((m) => m.hunting));
  assert.ok(g.fx.some((e) => e.t === 'hollow') || logHas(g, /hollow/i));
  hs[0].hp = 7;
  toUpstairs(g);
  g.ascend();
  assert.equal(g.s.depth, 3);
  assert.equal(g.hollowsHere().length, 0, 'not out yet');
  assert.deepEqual(g.s.dawn.rise.hp, [7, HOLLOW.hp], 'the wounded one follows, and a new one comes');
  assert.ok(logHas(g, /hollow follows you up/));
  // Out of the stairs you came up by.
  const at = g.level.stairs;
  assert.deepEqual([g.s.dawn.rise.x, g.s.dawn.rise.y], [at.x, at.y]);
  for (let k = 0; k < DAWN.hollowDelay + 4; k++) g.wait();
  assert.deepEqual(g.hollowsHere().map((m) => m.hp).sort((a, b) => a - b), [7, HOLLOW.hp]);
  // Never more than hollowMax.
  g.roadRise(0, 0, Array(20).fill(5));
  assert.equal(g.s.dawn.rise.hp.length, DAWN.hollowMax);
});

test('relit lamps are refuges: no hollow steps into a lit lamp\'s ring, and the road says so once', () => {
  // A depth with a lamp, lit, the player inside its ring and a hollow outside.
  const g = takeRoad(lifted(5, 'road-refuge', { clear: true, hp: 999 }));
  const lv = g.level, l = lv.lamp;
  assert.ok(l, 'depth 5 has a lamp');
  g.lightLamp(l);
  const p = g.player;
  let inRing = null, out = null;
  for (let y = 0; y < lv.h && !(inRing && out); y++) for (let x = 0; x < lv.w; x++) {
    if (!g.isFree(x, y)) continue;
    if (!inRing && g.lampSheltered(x, y) && Math.max(Math.abs(x - l.x), Math.abs(y - l.y)) === 1) inRing = { x, y };
  }
  assert.ok(inRing);
  p.x = inRing.x; p.y = inRing.y; g.afterMove();
  const m = g.spawn('hollow', l.x, l.y, { hunting: true }); // placed, then moved to the ring's edge
  let edge = null;
  for (let r = L.LAMP_RADIUS + 1; r < L.LAMP_RADIUS + 5 && !edge; r++) for (let y = l.y - r; y <= l.y + r && !edge; y++) for (let x = l.x - r; x <= l.x + r && !edge; x++) if (g.isFree(x, y, m) && !g.lampSheltered(x, y) && g.vis[idx(lv, x, y)]) edge = { x, y };
  assert.ok(edge, 'a spot just outside the ring, in sight');
  m.x = edge.x; m.y = edge.y;
  for (let k = 0; k < 15; k++) { g.wait(); p.hp = p.maxHp; }
  assert.ok(!g.lampSheltered(m.x, m.y), 'the hollow never came into the ring');
  assert.equal(g.hollowBarred(m, inRing.x, inRing.y), true);
  assert.equal(g.hollowBarred({ type: 'rat', hp: 1 }, inRing.x, inRing.y), false, 'other things may');
  assert.ok(logHas(g, /stop at the edge of the lamplight/));
  assert.ok(g.fx.some((e) => e.t === 'refuge') || g.s.dawn.road.refuge[5]);
  assert.equal(g.s.log.filter((x) => /stop at the edge of the lamplight/.test(x.text)).length, 1, 'once a depth');
});

test('no shortcuts: the lamp line, a scroll of recall and a collapsing floor all refuse the stone', () => {
  const g = takeRoad(lifted(5, 'road-line', { clear: true, hp: 999 }));
  const l = g.level.lamp;
  g.lightLamp(l);
  assert.equal(g.offerLineHome(), true, 'touching the lit lamp is answered');
  assert.equal(g.s.pendingChoice, null, 'but nothing is offered');
  assert.equal(g.startRide(), false);
  assert.equal(g.s.lampRide, null);
  assert.ok(logHas(g, /The lamp line will not carry the stone/));
  // A scroll of recall: spent, and nothing happens.
  const scroll = g.makeItem('s_recall');
  g.player.inv.push(scroll);
  assert.ok(g.useItem(scroll.id));
  assert.equal(g.s.recall, null);
  assert.ok(!g.player.inv.includes(scroll), 'the scroll is spent');
  for (let k = 0; k < 30; k++) g.wait();
  assert.equal(g.s.depth, 5, 'still on depth 5');
  // A recall already humming when you set out is stopped too.
  g.s.recall = 1; g.wait();
  assert.equal(g.s.depth, 5);
  // A collapsing floor holds.
  const p = g.player, tr = { x: p.x, y: p.y, kind: 'collapse' };
  g.level.traps.push(tr);
  g.springTrap(tr);
  assert.equal(g.s.depth, 5);
  assert.ok(logHas(g, /the stone holds you up/));
});

test('a teleport on the road never lands in an umbral room: the stone cannot be shuttered, so it would seal you in', () => {
  const g = takeRoad(lifted(3, 'road-tele', { clear: true, hp: 999 }));
  const lv = g.level, p = g.player;
  // Mark the top half of the level as one umbral room (a stand-in for night caches and ledges).
  const room = { umbral: true, x: 0, y: 0, w: lv.w, h: lv.h >> 1 };
  lv.specials = [...(lv.specials || []), room];
  const inRoom = () => p.x < room.w && p.y < room.h;
  let inside = 0;
  for (let k = 0; k < 60; k++) { g.teleportPlayer(); if (inRoom()) inside++; }
  assert.equal(inside, 0, 'never inside on the road');
  assert.ok(g.fx.some((e) => e.t === 'blink'), 'the blink is still seen and heard');
  // Off the road the same teleport can land there (the rule is the road's alone).
  const h = new Game(reg).newRun('road-tele-off', 'wanderer');
  h.enterLevel(3, { arrive: 'down' });
  h.level.specials = [...(h.level.specials || []), { ...room }];
  let off = 0;
  for (let k = 0; k < 60; k++) { h.teleportPlayer(); if (h.player.x < room.w && h.player.y < room.h) off++; }
  assert.ok(off > 0, 'an ordinary teleport can land in the marked half');
});

test('Emberwell: a dawn win, worth double, and the Chronicle counts it and the Warden learns it', () => {
  const g = takeRoad(lifted(2, 'road-home', { clear: true, hp: 999 }));
  const base = (() => { const s = g.summary(); return s.score; })();
  toUpstairs(g); g.ascend();
  assert.equal(g.s.depth, 1);
  toUpstairs(g); g.ascend();
  assert.equal(g.s.depth, 0);
  assert.ok(g.s.over && g.s.won);
  assert.equal(g.s.ending, 'dawn');
  const s = g.summary();
  assert.equal(s.dawn, true);
  assert.equal(s.ending, 'dawn');
  assert.equal(s.road.from, 2);
  assert.equal(s.road.depths, 1, 'one depth climbed below the town');
  assert.ok(s.score >= base * DAWN.scoreMult - 1 && s.score % DAWN.scoreMult === 0, `${s.score} is double ${base}`);
  assert.ok(g.fx.some((e) => e.t === 'dawnHome'));
  assert.ok(g.fx.some((e) => e.t === 'win'));
  assert.ok(logHas(g, /it is morning/));
  const ev = g.s.chronOut.map((e) => e.t);
  assert.ok(ev.indexOf('win') >= 0 && ev.indexOf('dawnWin') > ev.indexOf('win'), 'the calling is learnt first, then the stone');
  assert.ok(!ev.includes('death'));
  const { chron, changes } = advanceChronicle(emptyChronicle(), { ...s, date: 1 }, g.s.chronOut);
  assert.equal(chron.totals.wins, 1);
  assert.equal(chron.totals.dawnWins, 1);
  assert.deepEqual(chron.wardenMemory, ['wanderer', DAWN_MEMORY]);
  assert.ok(changes.includes(learnLine(DAWN_MEMORY)), changes.join(' | '));
  assert.equal(chron.records[0].dawn, true);
  assert.ok(g.s.chron.lore?.['dawn-road'] != null || g.s.chronOut.some((e) => e.t === 'lore' && e.id === 'dawn-road'), 'the Lore entry is found');
});

test('falling on the road keeps an ordinary win: no death record, no dawn, the usual score', () => {
  const g = takeRoad(lifted(3, 'road-fall', { clear: true }));
  const base = g.summary().score + 3000; // what END HERE would have scored
  const rat = g.spawn('rat', g.player.x + 1, g.player.y, { hunting: true });
  g.damage(g.player, g.player.hp + 50, 'melee', rat);
  assert.ok(g.s.over && g.s.won, 'won');
  assert.equal(g.s.ending, 'road');
  assert.equal(g.s.deathBy, null, 'not a death');
  assert.deepEqual(g.s.dawn.fell, { by: g.mdef(rat).name, depth: 3 });
  assert.ok(logHas(g, /You fall on the road home/));
  const s = g.summary();
  assert.equal(s.won, true);
  assert.equal(s.dawn, false);
  assert.equal(s.ending, 'road');
  assert.ok(s.score >= 3000 && s.score === base, 'an ordinary win\'s score');
  assert.ok(!g.s.chronOut.some((e) => e.t === 'death'), 'no Line of the Flame record, no gutterlight');
  assert.ok(g.s.chronOut.some((e) => e.t === 'win'));
  const { chron } = advanceChronicle(emptyChronicle(), { ...s, date: 1 }, g.s.chronOut);
  assert.equal(chron.totals.wins, 1);
  assert.equal(chron.totals.dawnWins || 0, 0);
  assert.equal(chron.line.length, 0);
  assert.equal(chron.gutters.length, 0);
  assert.deepEqual(chron.wardenMemory, ['wanderer'], 'the Warden learns the calling, not the road');
  // And the sim counts it as a win on the road that fell.
  const H = headline([{ seed: 'a', won: true, over: true, turn: 1, depth: 3, summary: s, notes: {}, depthTurns: {} }]);
  assert.equal(H.wins, 1);
  assert.equal(H.road.taken, 1); assert.equal(H.road.home, 0); assert.equal(H.road.fell, 1);
});

test('the Warden remembers the stone carried home: not a calling, more health, its own line', () => {
  assert.ok(WARDEN_ADAPT[DAWN_MEMORY]);
  const chron = { ...emptyChronicle(), wardenMemory: [DAWN_MEMORY] };
  const g = new Game(reg).newRun('road-warden', 'wanderer', { chronicle: chron });
  const plain = new Game(reg).newRun('road-warden', 'wanderer');
  g.enterLevel(15); plain.enterLevel(15);
  const w = g.warden(), w0 = plain.warden();
  assert.equal(w.maxHp, w0.maxHp + DAWN.wardenHp);
  assert.deepEqual(w.remembers, ['the stone carried home']);
  assert.ok(logHas(g, /It remembers the stone carried home/));
  assert.ok(!g.reg.calling[DAWN_MEMORY], 'no calling has that id');
});

test('save and load on the road: hollows waiting at the stairs come out the same after loading', () => {
  const g = takeRoad(lifted(4, 'road-save', { clear: true, hp: 999 }));
  toUpstairs(g); g.ascend();
  g.wait();
  const h = roundTrip(g);
  assert.deepEqual(h.s.dawn, g.s.dawn);
  assert.equal(h.onDawnRoad(), true);
  assert.equal(h.stats().light, DAWN.light);
  for (let k = 0; k < DAWN.hollowDelay + 4; k++) { g.wait(); h.wait(); g.player.hp = h.player.hp = 999; }
  assert.ok(g.hollowsHere().length > 0);
  assert.deepEqual(h.hollowsHere().map((m) => [m.x, m.y, m.hp]), g.hollowsHere().map((m) => [m.x, m.y, m.hp]));
  assert.equal(JSON.stringify(h.toJSON()), JSON.stringify(g.toJSON()), 'the whole game is the same');
});

test('the teaching: a hint for the road, the hollow\'s words and the road\'s words', () => {
  const hint = HINTS.find((x) => x.id === 'dawn-road');
  assert.ok(hint, 'a dawn-road hint');
  const g = takeRoad(lifted(3, 'road-hint', { clear: true }));
  assert.equal(!!hint.when(g, { t: 'tick' }), true);
  const plain = new Game(reg).newRun('road-hint-2'); plain.enterLevel(3);
  assert.equal(!!hint.when(plain, { t: 'tick' }), false);
  assert.ok(HOLLOW.desc && HOLLOW.traits.length);
  for (const k of Object.keys(ROAD_TEXT)) assert.ok(ROAD_TEXT[k], k);
});

test('sim --dawn: the bot takes the road and climbs home (kept alive, to test the climb not the fights)', () => {
  const g = lifted(4, 'road-bot', { hp: 999 });
  const bot = new Bot(g, { dawn: true });
  for (let k = 0; k < 6000 && !g.s.over; k++) { bot.step(); g.player.hp = g.player.maxHp; }
  assert.ok(g.s.over && g.s.won, `over at depth ${g.s.depth}, turn ${g.s.turn}`);
  assert.equal(g.s.ending, 'dawn');
  // The default bot still ends it at the stone.
  const h = lifted(4, 'road-bot-2');
  const b2 = new Bot(h);
  for (let k = 0; k < 5 && !h.s.over; k++) b2.step();
  assert.equal(h.s.ending, 'end');
});

test('sim --dawn: from the Warden\'s hall, a depth skipped by a fall is explored to find its stairs up', () => {
  const g = new Game(reg).newRun('road-bot-hall');
  for (const d of [1, 2, 3, 5, 6]) g.enterLevel(d, { arrive: 'down' }); // depth 4 never seen
  const p = g.player;
  p.hp = p.maxHp = 999;
  g.s.items.push(g.makeItem('dawnstone', { x: p.x, y: p.y }));
  g.autoPickup();
  const bot = new Bot(g, { dawn: true });
  for (let k = 0; k < 12000 && !g.s.over; k++) { bot.step(); p.hp = p.maxHp; }
  assert.equal(g.s.ending, 'dawn', `ended at depth ${g.s.depth} (${bot.lastReason})`);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
