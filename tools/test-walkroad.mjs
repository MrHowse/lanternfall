#!/usr/bin/env node
// Walk their road (roadmap group 8): a new descent on the seed of a death in the
// Line of the Flame, with a mark where that delver fell; going deeper avenges
// them. Memories are off on another's road. And the check the roadmap asked
// for: the same seed makes the same levels whatever Chronicle the run began with
// and whatever was played above (game.onLevelStream).
// Run with: node tools/test-walkroad.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION, MAX_DEPTH } from '../src/game.js';
import { T } from '../src/tiles.js';
import { advanceChronicle, emptyChronicle } from '../src/chronicle.js';
import { walkable, walkableRoads, walkFrom, roadsWalked } from '../src/walkroad.js';
import * as W from '../src/data/walkroad.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { makeExport, readExport } from '../src/transfer.js';
import { installChronicleUi } from '../src/ui-chronicle.js';
import { veteranChronicle } from './chronicle-fixtures.mjs';
import { makeRegistry, botBuild, playRun } from './sim.mjs';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// Everything a new level is made of, right after arriving: the map, what stands
// on it, what lies on it (with its rolled affixes and curses), its lamp and its
// landmark. Ids are left out: they count everything made in the run so far.
function snap(g) {
  const lv = g.level;
  const item = (i) => { const c = { ...i }; delete c.id; return JSON.stringify(c); };
  return {
    tiles: Array.from(lv.tiles).join(','),
    // The Warden's health is its memory of the Chronicle (src/data/warden-memory.js), so a
    // walker with another Chronicle meets a different Warden on the same streets: play, not the city.
    monsters: g.s.monsters.map((m) => `${m.type}@${m.x},${m.y}:${m.type === 'warden' ? '' : m.hp}:${m.asleep ? 'z' : ''}:${m.energy}`).sort().join(' '),
    items: g.s.items.map(item).sort().join(' '),
    lamp: JSON.stringify(lv.lamp || null), landmark: JSON.stringify(lv.landmark || null), name: lv.name, kind: lv.kind,
  };
}
// Walk down to `depth` one level at a time, spending `spend` of the run's own
// random numbers before each (as play would) and snapping each new level.
function descend(g, depth, spend = 0) {
  const out = [];
  for (let d = 1; d <= depth; d++) {
    for (let k = 0; k < spend; k++) g.rng.float();
    g.enterLevel(d);
    out.push(snap(g));
  }
  return out;
}
// A death record as the engine writes it (flame.js deathRecord), folded into a Chronicle.
function deathAt(seed, depth, opts = {}) {
  const g = new Game(reg).newRun(seed, opts.build || 'wanderer', { chronicle: opts.chronicle || emptyChronicle() });
  for (let d = 1; d <= depth; d++) g.enterLevel(d);
  const p = g.player;
  if (opts.at) { p.x = opts.at.x; p.y = opts.at.y; }
  g.flameDeath(null, 'melee');
  g.s.over = true;
  const { chron } = advanceChronicle(opts.chronicle || emptyChronicle(), g.summary(), g.s.chronOut);
  return { chron, rec: chron.line[0], g };
}

test('the same seed makes the same levels: other Chronicles, other characters, other play above', () => {
  const vet = veteranChronicle(reg);
  const base = descend(new Game(reg).newRun('same-1', 'wanderer', { chronicle: emptyChronicle(), memories: false }), 15);
  // The Warden's deeds (src/deeds.js) give the veteran's Warden more health: a Chronicle
  // effect, not the level, so they are off here (tools/test-deeds.mjs has them).
  const noDeeds = () => Object.assign(new Game(reg), { noDeeds: true });
  const others = [
    descend(noDeeds().newRun('same-1', 'sapper', { chronicle: vet, memories: false }), 15, 7),
    descend(noDeeds().newRun('same-1', botBuild(reg, 'someone else'), { chronicle: vet, memories: false }), 15, 31),
    descend(new Game(reg).newRun('same-1', 'shade', { chronicle: emptyChronicle(), daily: false, memories: false }), 15, 1),
  ];
  for (const o of others) {
    for (let d = 0; d < base.length; d++) {
      for (const k of Object.keys(base[d])) assert.equal(o[d][k], base[d][k], `depth ${d + 1}: ${k} differs`);
    }
  }
  // And a different seed makes a different city (the check is not vacuous).
  const other = descend(new Game(reg).newRun('same-2', 'wanderer', { memories: false }), 3);
  assert.notEqual(other[2].tiles, base[2].tiles);
});

test('the same seed: what the Chronicle does add (gutterlights, grudge uniques, the Warden), and a road has none of it', () => {
  // A veteran line with a gutterlight on depth 2 and a unique carrying a lantern.
  const vet = veteranChronicle(reg);
  vet.gutters = [{ id: 'nX', depth: 2, place: 'Somewhere', name: 'Ada Lumen', night: 40, oil: 200, nights: 3, epitaph: [] }];
  const withMem = new Game(reg).newRun('same-3', 'wanderer', { chronicle: vet });
  const plain = new Game(reg).newRun('same-3', 'wanderer', { chronicle: emptyChronicle() });
  withMem.enterLevel(1); withMem.enterLevel(2); plain.enterLevel(1); plain.enterLevel(2);
  assert.equal(withMem.level.gutters.length, 1, 'an ordinary descent sets down the fallen lanterns');
  // Kept lamps (src/kept.js): the veteran's lamp on depth 2 is lit (by design); the lamp is the same one.
  const unkept = (x) => ({ ...x, tiles: x.tiles.split(',').map((t) => (Number(t) === T.LAMP_LIT ? T.LAMP_DEAD : Number(t))).join(','), lamp: JSON.stringify((({ x: lx, y: ly }) => ({ x: lx, y: ly }))(JSON.parse(x.lamp) || {})) });
  assert.ok(withMem.level.lamp?.kept, 'the veteran finds depth 2’s lamp kept');
  assert.notEqual(snap(withMem).tiles, snap(plain).tiles, 'its tile is lit');
  assert.equal(unkept(snap(withMem)).tiles, unkept(snap(plain)).tiles, 'but the streets are the same');
  assert.equal(unkept(snap(withMem)).lamp, unkept(snap(plain)).lamp, 'and the lamp stands in the same place');
  assert.equal(snap(withMem).monsters, snap(plain).monsters);
  // Walking a road with the same veteran Chronicle: no gutterlights, no memories, no Warden memory.
  const { rec } = deathAt('same-3', 4);
  const road = new Game(reg).newRun('same-3', 'wanderer', { chronicle: vet, walk: rec });
  assert.ok(road.s.walk && road.s.flame.off);
  assert.deepEqual(road.s.memories, []);
  road.enterLevel(1); road.enterLevel(2);
  assert.deepEqual(road.level.gutters, []);
  assert.deepEqual(snap(road), snap(plain));
  // The Warden: the veteran remembers three callings; on a road it remembers none.
  assert.ok(vet.wardenMemory.length >= 1);
  const hall = (opts) => { const g = new Game(reg).newRun('same-3', 'wanderer', opts); g.enterLevel(MAX_DEPTH); return g.warden(); };
  assert.ok(hall({ chronicle: vet, memories: false }).remembers.length >= 1, 'an ordinary descent: the Warden remembers');
  assert.equal(hall({ chronicle: vet, walk: rec }).remembers.length, 0, 'their road: it remembers nobody');
  // No rite of the chosen flame and no standing grudge contract on a road.
  assert.equal(road.candleRites?.().rite ?? false, false);
  assert.deepEqual(road.standingBounties?.() || [], []);
});

test('fixes7 determinism-1: a won Chronicle adds no lamplighters to a shared seed\'s town (today\'s descent, a road)', () => {
  const won = (c) => { const x = structuredClone(c); x.totals.wins = 1; x.totals.runs = 1; return x; };
  const { rec } = deathAt('d1-road', 3);
  const roadChron = emptyChronicle(); roadChron.line = [rec];
  const cases = [
    ['daily-2026-12-15', { chronicle: emptyChronicle() }, { chronicle: won(emptyChronicle()) }],
    [rec.seed, { chronicle: roadChron, walk: rec }, { chronicle: won(roadChron), walk: rec }],
  ];
  const town = (g) => JSON.stringify(g.s.monsters.map((m) => [m.id, m.type, m.x, m.y]));
  for (const [seed, a0, b0] of cases) {
    const a = new Game(reg).newRun(seed, 'wanderer', a0), b = new Game(reg).newRun(seed, 'wanderer', b0);
    assert.ok(a.s.daily || a.s.walk, `${seed}: a shared seed`);
    assert.equal(b.s.chron.totals.wins, 1);
    assert.equal(town(b), town(a), `${seed}: the same townsfolk`);
    assert.equal(b.s.nextId, a.s.nextId, `${seed}: the same ids`);
    a.wait(); b.wait();
    assert.equal(b.rng.s, a.rng.s, `${seed}: the same rolls after a wait`);
  }
  // An ordinary descent still gets them once someone has won (tools/test-lamps.mjs).
  const lamps = (c) => new Game(reg).newRun('d1-plain', 'wanderer', { chronicle: c }).s.monsters.filter((m) => m.type === 'lamplighter').length;
  assert.ok(lamps(won(emptyChronicle())) > lamps(emptyChronicle()));
});

test('a delver played by the bot and their road walked by another: the same streets', () => {
  // Snap every level the first time a run arrives on it.
  // A depth something fell into from above (src/umbral.js pendingFalls) is play,
  // not the city: the fallen land on it, and today they draw on the arrival's
  // stream, so the lamps move too; and the Remnants' hold keeps clear of what
  // lies there, so it can move as well (src/remnants.js). Such depths are left
  // out of the comparison.
  const watch = (store) => (g) => {
    const enter = g.enterLevel;
    g.enterLevel = function watched(d, o) {
      const fresh = !this.s.levels?.[d] && !(this.s.level && this.s.depth === d);
      const fell = !!this.s.pendingFalls?.[d]?.length;
      const r = enter.call(this, d, o);
      if (fresh && d > 0 && !store[d]) store[d] = fell ? { fell } : snap(this);
      return r;
    };
  };
  let compared = 0, walked = 0, used = 0;
  // The first four of these that die below, and more until a walker has passed a mark. (Since Magic
  // and the Chapel the seeds are a list to pick from: wayside candles change how far a bot delver
  // gets, and a winner leaves no road to walk. Round six: explore heads only for items seen, so the
  // bot plays differently; wk-2's walker passes the mark.)
  for (const seed of ['wk-0', 'wk-3', 'wk-10', 'wk-2', 'wk-4', 'wk-1', 'wk-5', 'wk-6', 'wk-7', 'wk-9', 'wk-12']) {
    if (used >= 4 && walked >= 1) break;
    const A = {}, r = playRun(reg, seed, { onGame: watch(A) });
    if (r.won) continue;
    used++;
    assert.ok(r.depth > 0, `${seed} died below (${r.depth})`);
    const { chron } = advanceChronicle(emptyChronicle(), r.summary, r.chronOut);
    const rec = walkableRoads(chron)[0];
    assert.ok(rec, 'their death can be walked');
    const vet = veteranChronicle(reg); vet.line.unshift(rec);
    const B = {}, r2 = playRun(reg, rec.seed, { onGame: watch(B), walk: rec, build: botBuild(reg, `other-${seed}`), chronicle: vet });
    assert.ok(!r2.stuck && !r2.error, `the walker played on (${r2.stuck?.kind || r2.error?.message})`);
    if (r2.walk.passed != null) walked++;
    for (const d of Object.keys(A)) {
      if (!B[d] || A[d].fell || B[d].fell) continue;
      compared++;
      // (mods/example.js's lucky coin doubles the gold on arrival when worn: play, not the city)
      for (const k of ['tiles', 'monsters', 'lamp', 'landmark', 'name', 'kind']) assert.equal(B[d][k], A[d][k], `${seed} depth ${d}: ${k}`);
    }
  }
  assert.ok(used >= 4, 'four delvers died below');
  assert.ok(compared >= 10, `${compared} levels compared`);
  assert.ok(walked >= 1, 'someone walked past a mark');
});

test('death records carry the seed, the spot and how the levels were made; what can be walked', () => {
  const { rec, g } = deathAt('rec-1', 3);
  assert.equal(rec.seed, 'rec-1');
  assert.equal(rec.x, g.player.x); assert.equal(rec.y, g.player.y);
  assert.equal(rec.levels, W.WALK_LEVELS);
  assert.ok(walkable(rec));
  assert.ok(!walkable({ ...rec, levels: undefined }), 'a death from before the levels had their own streams');
  assert.ok(!walkable({ ...rec, seed: 'daily-2026-12-11' }), 'not a daily descent');
  assert.ok(!walkable({ ...rec, depth: 0 }), 'not a death in Emberwell');
  assert.ok(!walkable({ ...rec, depth: 99 }));
  assert.ok(!walkable({ ...rec, x: 'x' }));
  assert.ok(!walkable(null) && !walkable('junk') && !walkable({}));
  assert.deepEqual(walkableRoads({ line: [rec, { name: 'old' }, null] }), [rec]);
  assert.deepEqual(walkableRoads(null), []);
  const w = walkFrom(rec);
  assert.equal(w.depth, 3); assert.equal(w.passed, null);
  assert.equal(walkFrom({ ...rec, levels: 0 }), null);
});

test('the mark: placed where they fell, seen, stood on; going deeper avenges them, once', () => {
  const { rec, chron } = deathAt('mark-1', 3);
  const g = new Game(reg).newRun('mark-1', 'sapper', { chronicle: chron, walk: rec });
  assert.match(g.s.log.at(-1).text, /You walk .* road/);
  g.enterLevel(1); g.enterLevel(2);
  assert.equal(g.walkMark(), null, 'no mark above their depth');
  g.enterLevel(3);
  assert.deepEqual(g.walkMark(), { x: rec.x, y: rec.y }, 'on the very spot');
  assert.equal(g.s.log.at(-1).text, W.WALK_TEXT.arrive(g.s.walk), 'told after the arrival lines');
  // Stand right beside it with the lantern up: it is seen.
  g.s.monsters = []; g.player.x = rec.x; g.player.y = rec.y; g.lightDirty?.(); g.afterMove();
  g.fx = []; g.walkTurn();
  assert.ok(g.s.walk.seen && g.s.walk.stood);
  assert.ok(g.fx.some((f) => f.t === 'walkmark'));
  assert.ok(g.s.log.some((l) => l.text === W.WALK_TEXT.seen(g.s.walk)));
  const n = g.s.log.length; g.walkTurn();
  assert.equal(g.s.log.length, n, 'said once');
  assert.ok(!g.s.chronOut.some((e) => e.t === 'walk'), 'not avenged yet');
  g.fx = [];
  g.enterLevel(4);
  assert.ok(g.s.walk.passed != null);
  assert.ok(g.fx.some((f) => f.t === 'walkpassed'));
  assert.equal(g.s.chronOut.filter((e) => e.t === 'walk').length, 1);
  g.enterLevel(3); g.enterLevel(4); g.enterLevel(5);
  assert.equal(g.s.chronOut.filter((e) => e.t === 'walk').length, 1, 'avenged once');
  assert.equal(g.walkMark(), null, 'the mark stays on their depth');
});

test('falling past the mark counts; in the Warden\'s hall, lifting the Dawnstone does', () => {
  const { rec } = deathAt('mark-2', 2);
  const g = new Game(reg).newRun('mark-2', 'wanderer', { walk: rec });
  g.enterLevel(1); g.enterLevel(3, { fell: true });
  assert.ok(g.s.walk.passed != null, 'a fall from above their depth goes past it too');
  const deep = { ...rec, depth: MAX_DEPTH };
  const h = new Game(reg).newRun('mark-2', 'wanderer', { walk: deep });
  h.enterLevel(MAX_DEPTH);
  assert.equal(h.s.walk.passed, null);
  h.liftDawnstone();
  assert.ok(h.s.walk.passed != null);
  assert.equal(h.s.chronOut.filter((e) => e.t === 'walk').length, 1);
});

test('only on their own seed; a wrong seed is an ordinary descent', () => {
  const { rec } = deathAt('own-1', 2);
  const g = new Game(reg).newRun('own-2', 'wanderer', { walk: rec });
  assert.equal(g.s.walk, null);
  assert.equal(!!g.s.flame.off, false);
});

test('the Chronicle: the line marks them avenged, the road is kept for good, the Night card says so', () => {
  const { rec, chron } = deathAt('ch-1', 2);
  const g = new Game(reg).newRun('ch-1', { ...botBuild(reg, 'x'), name: 'Wren Ashby' }, { chronicle: chron, walk: rec });
  for (let d = 1; d <= 3; d++) g.enterLevel(d);
  g.flameDeath(null, 'melee'); g.s.over = true;
  const sum = g.summary();
  assert.deepEqual(sum.walk, { name: rec.name, night: rec.night, depth: 2, passed: true });
  const { chron: c2, changes } = advanceChronicle(chron, sum, g.s.chronOut);
  const was = c2.line.find((r) => r.night === rec.night);
  assert.deepEqual(was.walked, { by: 'Wren Ashby', night: 2 });
  assert.ok(!was.avenged, 'not the carried-lantern flag: that changes the flame memory');
  assert.deepEqual(roadsWalked(c2), [{ name: rec.name, night: rec.night, depth: 2, by: 'Wren Ashby', on: 2 }]);
  assert.ok(changes.includes(W.WALK_TEXT.night({ name: rec.name, depth: 2 }, 'Wren Ashby')));
  assert.deepEqual(c2.records[0].walk, sum.walk, 'Past descents know whose road it was');
  // A win clears the line, but the road is kept.
  const { chron: c3 } = advanceChronicle(c2, { name: 'Wren Ashby', won: true, date: 0 }, []);
  assert.equal(c3.line.length, 0);
  assert.equal(roadsWalked(c3).length, 1);
  // At most ROADS_MAX; junk in hand-edited Chronicles is skipped.
  let c = c3;
  for (let k = 0; k < W.ROADS_MAX + 5; k++) c = advanceChronicle(c, { name: 'N', date: 0 }, [{ t: 'walk', name: `D${k}`, night: k, depth: 3, seed: 's' }]).chron;
  assert.equal(roadsWalked(c).length, W.ROADS_MAX);
  assert.equal(roadsWalked(c).at(-1).name, `D${W.ROADS_MAX + 4}`);
  assert.deepEqual(roadsWalked({ flags: { roads: [null, 3, { name: 'ok' }] } }), [{ name: 'ok' }]);
  assert.deepEqual(roadsWalked({}), []);
  assert.equal(advanceChronicle(c, {}, [{ t: 'walk' }]).changes.length, 0, 'an empty walk event does nothing');
});

test('save and load in the middle of a road: the mark and the vengeance survive', () => {
  const { rec, chron } = deathAt('sv-1', 2);
  const g = new Game(reg).newRun('sv-1', 'wanderer', { chronicle: chron, walk: rec });
  g.enterLevel(1); g.enterLevel(2);
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(h.s.v, SAVE_VERSION);
  assert.deepEqual(h.s.walk, g.s.walk);
  assert.deepEqual(h.walkMark(), g.walkMark());
  h.enterLevel(3);
  assert.equal(h.s.chronOut.filter((e) => e.t === 'walk').length, 1);
  const k = new Game(reg, JSON.parse(JSON.stringify(h.toJSON())));
  k.enterLevel(2); k.enterLevel(3); k.enterLevel(4);
  assert.equal(k.s.chronOut.filter((e) => e.t === 'walk').length, 1, 'still once after a reload');
});

test('the roads travel through export and import, and can be walked from the imported Chronicle', () => {
  const { rec, chron } = deathAt('ex-1', 2);
  const c = advanceChronicle(chron, { name: 'A', date: 0 }, [{ t: 'walk', name: rec.name, night: rec.night, depth: 2, seed: rec.seed }]).chron;
  const r = readExport(JSON.stringify(makeExport({ chronicle: c, settings: {} })), { saveVersion: SAVE_VERSION });
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.data.chronicle.flags.roads, c.flags.roads);
  const road = walkableRoads(r.data.chronicle)[0];
  assert.deepEqual(road, c.line[0]);
  const g = new Game(reg).newRun(road.seed, 'wanderer', { chronicle: r.data.chronicle, walk: road });
  assert.ok(g.s.walk);
});

test('the pages: the Line offers the road and says who avenged it, escaped; the side panel and the game-over line', () => {
  class Fake { constructor(c, game) { this.chron = c; this.reg = reg; this.game = game; this.meta = {}; } }
  installChronicleUi(Fake);
  const { rec, chron } = deathAt('ui-1', 2);
  chron.line[0].name = '<b>Evil</b>';
  const ui = new Fake(chron, null);
  const html = ui.lineHtml();
  assert.match(html, /data-walk="0"/);
  assert.ok(!html.includes('<b>Evil</b>') && html.includes('&lt;b&gt;Evil&lt;/b&gt;'));
  const old = JSON.parse(JSON.stringify(chron)); delete old.line[0].levels;
  assert.ok(!new Fake(old, null).lineHtml().includes('data-walk'), 'an old death has no button');
  const c2 = advanceChronicle(chron, { name: 'Wren', date: 0 }, [{ t: 'walk', name: chron.line[0].name, night: rec.night, depth: 2, seed: rec.seed }]).chron;
  const h2 = new Fake(c2, null).lineHtml();
  assert.match(h2, /Avenged: Wren walked their road/);
  assert.match(h2, /Roads walked: 1/);
  // In a road descent: the flame block names the road; the Line says memories are off.
  const g = new Game(reg).newRun('ui-1', 'wanderer', { chronicle: chron, walk: chron.line[0] });
  const live = new Fake(chron, g);
  assert.match(live.lineHtml(), /road the flame keeps its memories to itself/);
  // The game-over line when the road was not walked.
  g.enterLevel(1); g.flameDeath(null, 'melee'); g.s.over = true;
  assert.match(live.flameLine(g), /still unwalked/);
});

test('the bot plays a road through without sticking', () => {
  const { rec, chron } = deathAt('bot-1', 3);
  for (const seed of [rec.seed]) {
    const r = playRun(reg, seed, { walk: rec, chronicle: chron });
    assert.ok(!r.stuck && !r.error, `${r.stuck?.kind || r.error?.message}`);
    assert.ok(r.walk, 'it walked the road');
    assert.deepEqual(r.memories, []);
  }
});

test('teaching: sounds, a hint, Help, What\'s new, MODDING and the CHANGELOG', () => {
  for (const t of ['walkmark', 'walkpassed']) { assert.ok(FX_SOUNDS[t], t); assert.ok(SOUNDS[FX_SOUNDS[t]], t); }
  const h = HINTS.find((x) => x.id === 'walk-road');
  assert.ok(h && h.text.length < 160);
  const { rec } = deathAt('hint-1', 2);
  const g = new Game(reg).newRun('hint-1', 'wanderer', { walk: rec });
  assert.ok(h.when(g, { t: 'tick' }));
  assert.ok(!h.when(new Game(reg).newRun('hint-1', 'wanderer'), { t: 'tick' }), 'only on a road');
  const help = tabText(HELP_TABS.find((t) => t.id === 'between'), { keymap: {} });
  assert.match(help, /Walk their road/);
  assert.match(WHATS_NEW.find((b) => b.id === 'chronicle').text, /walk a fallen delver’s road/);
  assert.match(WHATS_NEW_ID, /^(longgame|chapel|knowledge|access|sweep|round)-\d+$/);
  assert.notEqual(WHATS_NEW_ID, 'longgame-3');
  assert.match(root('MODDING.md'), /### Walk their road/);
  assert.match(root('MODDING.md'), /onLevelStream/);
  assert.match(root('CHANGELOG.md'), /Walk their road/);
});

test('review: a descent saved before levels had their own streams leaves a death that cannot be walked', () => {
  const g = new Game(reg).newRun('oldsave-7', 'wanderer', { chronicle: emptyChronicle() });
  assert.equal(g.s.levelsMade, W.WALK_LEVELS, 'a new descent says how its levels are made');
  g.enterLevel(1); g.enterLevel(2);
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  delete save.levelsMade; // as a save written by the game before this change
  const h = new Game(reg, save);
  h.flameDeath(null, 'melee'); h.s.over = true;
  const { chron } = advanceChronicle(emptyChronicle(), h.summary(), h.s.chronOut);
  assert.equal(chron.line[0].levels, 0);
  assert.ok(!walkable(chron.line[0]), 'its streets were rolled on the run stream and cannot be made again');
  assert.deepEqual(walkableRoads(chron), []);
  // A save made now keeps it through save and load.
  const k = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(k.s.levelsMade, W.WALK_LEVELS);
  assert.equal(k.deathRecord(null, 'melee').levels, W.WALK_LEVELS);
});

test('review: the mark\'s words give a monster its article and a damage kind none', () => {
  const base = { name: 'Ada Vell', seed: 'x1', levels: W.WALK_LEVELS, depth: 3, x: 4, y: 5, night: 2 };
  const m = walkFrom({ ...base, killerName: 'tunnel goblin' });
  assert.match(W.WALK_TEXT.seen(m), /taken by a tunnel goblin\./);
  assert.match(W.WALK_TEXT.tip(m), /taken by a tunnel goblin\./);
  const k = walkFrom({ ...base, deathBy: 'lightning' });
  assert.match(W.WALK_TEXT.seen(k), /taken by lightning\./);
  assert.match(W.WALK_TEXT.tip(walkFrom({ ...base, deathBy: 'shove' })), /taken by a hard fall\./);
  assert.match(W.WALK_TEXT.seen(walkFrom({ ...base, killerName: 'Old Tallowmouth' })), /taken by Old Tallowmouth\./);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
