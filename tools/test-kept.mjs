#!/usr/bin/env node
// Kept lamps (roadmap group 10, long game III, item 5: "Lamp vigils"):
// src/kept.js, src/data/kept.js. A relit city lamp stays lit for a night or
// two; topping it up adds one; the Warden dims the deepest on a night it is
// not beaten. A kept lamp gives a safe ring and a line stop, but counts for the
// Warden only once topped up.
// Run with: node tools/test-kept.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { emptyChronicle, advanceChronicle, migrateChronicle, readChronicleText, CHRONICLE_VERSION } from '../src/chronicle.js';
import { KEEP_NIGHTS, KEEP_MAX, KEPT_TEXT, KEPT_LORE, cleanKept, keptTopUp } from '../src/data/kept.js';
import { lampsHtml, lampMarker } from '../src/ui-lamps.js';
import { installChronicleUi } from '../src/ui-chronicle.js';
import { TEND_NIGHTS } from '../src/flame.js';
import { keepLamp, burnKept } from '../src/kept.js';
import { LAMP_OIL, LAMP_RADIUS, RIDE_TURNS } from '../src/data/lamps.js';
import { lampEntry } from '../src/lamps.js';
import { LAIR_BAND } from '../src/data/landmarks.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { chronicleFor, v1VeteranText } from './chronicle-fixtures.mjs';
import { makeRegistry, botBuild, Bot, BEHAVIOUR_FLAGS, playRun } from './sim.mjs';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const vet = chronicleFor('veteran', reg);
const start = (opts = {}, seed = 'kept-1', calling = 'wanderer') => new Game(reg).newRun(seed, botBuild(reg, seed, { calling }), { chronicle: structuredClone(vet), ...opts });
const night = (c, events = [], won = false, name = 'Ada Lumen') => advanceChronicle(c, { name, won, deepest: 5, depth: won ? 0 : 5, date: 0 }, events);
const lit = (depth, tended) => ({ t: 'lampLit', depth, ...(tended ? { tended: true } : {}) });
// Stand the player beside this level's lamp, on floor.
function besideLamp(g) {
  const l = g.level.lamp, p = g.player;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) {
    const x = l.x + dx, y = l.y + dy;
    if (g.walkableAt(x, y) && !g.monsterAt(x, y)) { p.x = x; p.y = y; g.afterMove(); return true; }
  }
  return false;
}
const clearLevel = (g) => { g.s.monsters = g.s.monsters.filter((m) => g.mdef(m)?.townsfolk); };

// ---------- the Chronicle ----------

test('a relit lamp is kept KEEP_NIGHTS; untended it loses a night, and goes out at none', () => {
  assert.equal(KEEP_NIGHTS, 2); assert.equal(KEEP_MAX, 3);
  let r = night(emptyChronicle(), [lit(3)], true);
  assert.deepEqual(r.chron.keptLamps, { 3: { nights: KEEP_NIGHTS, night: 1, by: 'Ada Lumen' } }, 'relit tonight: not burnt down tonight');
  r = night(r.chron, [], true);
  assert.equal(r.chron.keptLamps[3].nights, 1, 'a won night: one less');
  assert.deepEqual(r.changes.filter((l) => /depth 3/.test(l)), []);
  r = night(r.chron, [], true);
  assert.deepEqual(r.chron.keptLamps, {}, 'gone at none');
  assert.ok(r.changes.includes(KEPT_TEXT.out(3)), r.changes.join(' | '));
});

test('topping up adds a night up to KEEP_MAX; a relight never lowers it; touched tonight is spared', () => {
  let r = night(emptyChronicle(), [lit(4)], true);
  r = night(r.chron, [lit(4, true)], true);
  assert.equal(r.chron.keptLamps[4].nights, 3, '2 + 1, and not burnt down the night it was tended');
  r = night(r.chron, [lit(4, true)], true);
  assert.equal(r.chron.keptLamps[4].nights, KEEP_MAX, 'capped');
  r = night(r.chron, [lit(4)], false);
  assert.equal(r.chron.keptLamps[4].nights, KEEP_MAX, 'a relight keeps the higher count, and tonight’s lamp is not dimmed');
  // keepLamp on its own: junk depths are ignored.
  const c = emptyChronicle(); c.night = 7;
  keepLamp(c, { depth: 1 }, {}); keepLamp(c, { depth: 15 }, {}); keepLamp(c, { depth: 'x' }, {});
  assert.deepEqual(c.keptLamps, {});
  keepLamp(c, { depth: 9, tended: true }, { name: '' });
  assert.deepEqual(c.keptLamps, { 9: { nights: 1, night: 7, by: null } }, 'a top-up of nothing kept starts at one');
});

test('the Warden dims the deepest untouched lamp still burning, only on a night not won', () => {
  let r = night(emptyChronicle(), [lit(2), lit(6), lit(9)], true);
  r = night(r.chron, [lit(9, true)], false); // 9 touched: spared; 2 and 6 lose one; 6 (deepest untouched) one more
  assert.deepEqual(Object.fromEntries(Object.entries(r.chron.keptLamps).map(([d, e]) => [d, e.nights])), { 2: 1, 9: 3 });
  assert.ok(r.changes.includes(KEPT_TEXT.dimmedOut(6)), r.changes.join(' | '));
  assert.ok(!r.changes.some((l) => /depth 9|depth 2/.test(l)));
  // A lamp already burnt down by the night is not the Warden's pick: the next deepest still burning is.
  const c = { ...emptyChronicle(), night: 10, keptLamps: { 3: { nights: 3, night: 1, by: null }, 8: { nights: 1, night: 1, by: null } } };
  const lines = burnKept(c, { won: false });
  assert.deepEqual(c.keptLamps, { 3: { nights: 1, night: 1, by: null } });
  assert.deepEqual(lines, [KEPT_TEXT.dimmed(3), KEPT_TEXT.out(8)]);
  // Won: no dimming.
  const w = { ...emptyChronicle(), night: 10, keptLamps: { 3: { nights: 3, night: 1, by: null } } };
  assert.deepEqual(burnKept(w, { won: true }), []);
  assert.equal(w.keptLamps[3].nights, 2);
});

test('the step to version 6 starts kept lamps empty; junk is mended; a load keeps them', () => {
  const c = migrateChronicle({ v: 5, totals: { runs: 3 }, records: [] }).chron;
  assert.equal(c.v, CHRONICLE_VERSION);
  assert.deepEqual(c.keptLamps, {});
  assert.deepEqual(emptyChronicle().keptLamps, {});
  assert.deepEqual(readChronicleText(v1VeteranText()).chron.keptLamps, {}, 'the frozen v1 veteran');
  assert.deepEqual(cleanKept({ 1: { nights: 2 }, 3: { nights: 9, night: 2, by: 'A' }, 4: { nights: 0 }, 5: 'x', 6: { nights: 1.7, night: -3, by: 7 } }),
    { 3: { nights: KEEP_MAX, night: 2, by: 'A' }, 6: { nights: 1, night: 0, by: null } });
  const kept = migrateChronicle({ v: CHRONICLE_VERSION, keptLamps: { 7: { nights: 2, night: 4, by: 'B' }, junk: 1 } }).chron;
  assert.deepEqual(kept.keptLamps, { 7: { nights: 2, night: 4, by: 'B' } });
  assert.deepEqual(readChronicleText(JSON.stringify(kept)).chron.keptLamps, kept.keptLamps);
});

test('the veteran fixture keeps last night’s four lamps at KEEP_NIGHTS, and the night before’s at one less, the deepest dimmed out', () => {
  // Long game III: the veteran's lamps go round all thirteen (tools/chronicle-fixtures.mjs veteranLamps):
  // night 40 relit 2-5; night 39 relit 11-14, which lost a night, and night 40 was
  // a death, so the Warden dimmed the deepest (14) out.
  assert.deepEqual(Object.keys(vet.keptLamps).map(Number), [2, 3, 4, 5, 11, 12, 13]);
  for (const d of [2, 3, 4, 5]) assert.equal(vet.keptLamps[d].nights, KEEP_NIGHTS);
  for (const d of [11, 12, 13]) assert.equal(vet.keptLamps[d].nights, KEEP_NIGHTS - 1);
  assert.deepEqual(chronicleFor('empty', reg).keptLamps, {});
});

// ---------- a descent ----------

test('a kept lamp is lit on arrival with its ring, but is not this descent’s lamp', () => {
  // The same veteran with the lamplighters off (game.noVigils, sim --no-vigils).
  const g = start(), e = new Game(reg); e.noVigils = true;
  e.newRun('kept-1', botBuild(reg, 'kept-1', { calling: 'wanderer' }), { chronicle: structuredClone(vet) });
  g.enterLevel(2); e.enterLevel(2);
  const l = g.level.lamp, el = e.level.lamp;
  assert.ok(l && l.lit && l.kept, 'lit and kept');
  assert.ok(el && !el.lit && !el.kept, 'without them the lamp is dark');
  assert.deepEqual([l.x, l.y], [el.x, el.y], 'the same lamp');
  assert.equal(g.level.tiles[idx(g.level, l.x, l.y)], T.LAMP_LIT);
  assert.ok(g.level.lit[idx(g.level, l.x, l.y + 1)] || g.level.lit[idx(g.level, l.x + 1, l.y)], 'its ring is lit');
  assert.ok(g.lampSheltered(l.x, l.y + 1) && !e.lampSheltered(el.x, el.y + 1), 'sheltered');
  assert.ok(g.s.log.some((x) => x.text === KEPT_TEXT.arrive(vet.keptLamps[2].by)));
  assert.equal(g.lampsLit(), 0); assert.equal(g.wardenLamps(), 0);
  assert.equal(g.townGlow(), 0); assert.equal(g.wardenHpFor(), e.wardenHpFor());
  assert.ok(g.keptUnclaimed());
  assert.match(g.keptLook(l.x, l.y), /burns tonight and one more night.*3 more nights after this one/, 'a 2-night lamp: tonight and one more alone, three topped up');
  // Everything else on the level is as it is without the lamplighters.
  const strip = (h) => h.monsters.map((m) => `${m.type}@${m.x},${m.y}`).sort().join(' ');
  assert.equal(strip(g.s), strip(e.s), 'the same monsters');
  assert.deepEqual(Array.from(g.level.tiles).map((t) => (t === T.LAMP_LIT ? T.LAMP_DEAD : t)), Array.from(e.level.tiles));
  // The hall: no pools, no starving from kept lamps.
  for (const d of [3, 4, 5]) g.enterLevel(d);
  g.enterLevel(15);
  assert.equal(g.level.hallPool, 0);
  assert.equal(g.lampsLit(), 0);
});

test('topping up from a flask: this descent’s lamp, no kindling, no rousing, no first light', () => {
  const g = start({}, 'kept-tend');
  g.enterLevel(2); clearLevel(g);
  const p = g.player;
  p.inv.push(g.makeItem('oil', { qty: 2 }));
  const flasks = () => p.inv.filter((it) => it.type === 'oil').reduce((a, it) => a + (it.qty || 1), 0);
  const before = flasks(), oil = p.oil;
  assert.ok(besideLamp(g));
  g.fx.length = 0;
  assert.ok(g.interact());
  const c = g.s.pendingChoice;
  assert.equal(c.kind, 'lampkept');
  assert.deepEqual(c.options.map((o) => o.id), ['flask', 'lantern', 'home']);
  assert.ok(g.choose(0));
  assert.equal(flasks(), before - 1); assert.equal(p.oil, oil);
  assert.ok(g.s.lamps[2] && g.level.lamp.tended);
  assert.ok(!g.s.kindle);
  assert.equal(g.lampsLit(), 1);
  assert.ok(!g.fx.some((f) => f.t === 'firstLight' || f.t === 'kindle'), 'no first light, no kindling');
  assert.ok(g.fx.some((f) => f.t === 'lampTend'));
  assert.ok(!g.keptUnclaimed());
  assert.deepEqual(g.s.chronOut.filter((e) => e.t === 'lampLit'), [{ t: 'lampLit', depth: 2, tended: true }]);
  // The register, the lifetime count and the kept nights all hear it.
  const was = lampEntry(vet, 2).relit, total = vet.totals.lampsLit;
  const r = advanceChronicle(vet, { ...g.summary(), date: 0 }, g.s.chronOut);
  assert.equal(lampEntry(r.chron, 2).relit, was + 1);
  assert.equal(r.chron.totals.lampsLit, total + 1);
  assert.equal(r.chron.keptLamps[2].nights, KEEP_NIGHTS + 1);
  // Touching it again offers only the ride home.
  g.interact();
  assert.equal(g.s.pendingChoice?.kind, 'lamphome');
  g.declineChoice();
});

test('topping up from the lantern costs LAMP_OIL; a Votary’s devotion hears it; with neither, only the ride', () => {
  const g = start({}, 'kept-lantern', 'votary');
  g.enterLevel(3); clearLevel(g);
  const p = g.player;
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  p.oil = 500;
  const dev = p.devotion;
  besideLamp(g); g.interact();
  const ids = (c) => c.options.map((o) => o.id).filter((id) => !id.startsWith('hop:')); // (the sweep's hops along the line follow home)
  assert.deepEqual(ids(g.s.pendingChoice), ['lantern', 'home']);
  assert.ok(g.choose(0));
  assert.equal(p.oil, 500 - LAMP_OIL);
  assert.ok(p.devotion > dev, 'devotion for a lamp tended');
  const h = start({}, 'kept-poor');
  h.enterLevel(4); clearLevel(h);
  h.player.inv = h.player.inv.filter((it) => it.type !== 'oil'); h.player.oil = 10;
  besideLamp(h); h.interact();
  assert.deepEqual(ids(h.s.pendingChoice), ['home']);
  assert.ok(h.s.log.some((x) => x.text === KEPT_TEXT.needOil));
  assert.ok(h.choose(0), 'the ride home');
  assert.ok(h.s.lampRide, 'holding the post');
});

test('the line: kept depths no deeper than this descent’s deepest; the Ledger skips them', () => {
  const g = start({}, 'kept-line');
  g.player.gold = 1000;
  assert.deepEqual(g.lineDepths(), [], 'not reached yet');
  g.s.stats.deepest = 3;
  assert.deepEqual(g.lineDepths(), [2, 3]);
  assert.equal(g.rideLine(5), false, 'deeper than you have been');
  assert.equal(g.s.depth, 0);
  assert.ok(g.rideLine(3));
  assert.equal(g.s.depth, 3);
  assert.ok(g.level.lamp.kept && g.level.lamp.lit);
  assert.equal(Math.max(Math.abs(g.player.x - g.level.lamp.x), Math.abs(g.player.y - g.level.lamp.y)), 1, 'set down beside the lamp');
  // The Wick Ledger's relight contract is for a dark lamp.
  const e = start({ chronicle: emptyChronicle() }, 'kept-line');
  const pick = (game) => { const seen = new Set(); for (let i = 0; i < 200; i++) { const o = game.relightOffer(new Rng(hashSeed(`r${i}`)), 4); if (o) seen.add(o.n); } return [...seen].sort((a, b) => a - b); };
  assert.ok(pick(e).includes(2));
  assert.deepEqual(pick(g).filter((d) => d <= 5), [], 'no kept depth offered');
});

// lampline-3 (ninth hunt): a depth skipped on the way down, made by the ride, does
// not set you down among its own monsters: those within REVISIT.far of where you
// step out go where a newcomer on a kept level may stand (game.lampClearLanding).
test('lampline-3: riding to a kept lamp on a depth never made sets you down with nothing awake near, and the ride home is not refused', () => {
  let rides = 0;
  for (const seed of ['ivo-14', 'ivo-16', 'kv-12', 'kv-16', ...Array.from({ length: 12 }, (_, k) => `lc3-${k}`)]) {
    const ride = () => {
      const chron = emptyChronicle(); chron.night = 5;
      chron.keptLamps = { 5: { nights: 2, night: 4, by: 'Ada Fenn' } };
      const g = new Game(reg).newRun(seed, 'wanderer', { chronicle: chron });
      for (const d of [1, 2, 3, 4]) g.enterLevel(d, { arrive: 'down' });
      g.enterLevel(6, { fell: true }); // Saint Ivo's Steps: depth 5 is never made
      g.enterLevel(0, { arrive: 'recall' });
      g.player.gold = 500;
      assert.ok(g.rideLine(5), `${seed}: the ride`);
      return g;
    };
    const g = ride(), p = g.player, l = g.level.lamp;
    rides++;
    assert.ok(l.kept && l.lit && Math.max(Math.abs(p.x - l.x), Math.abs(p.y - l.y)) === 1, `${seed}: beside the kept lamp`);
    const near = g.s.monsters.filter((m) => m.hp > 0 && !m.asleep && !m.peaceful && !g.mdef(m).townsfolk && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 5);
    assert.deepEqual(near.map((m) => m.type), [], `${seed}: nothing awake within 5 of you`);
    assert.deepEqual(g.dangers().map((m) => m.type), [], `${seed}: nothing in sight to stop the ride home`);
    g.interact();
    const c = g.s.pendingChoice, i = c.options.findIndex((o) => o.id === 'home');
    g.choose(i);
    assert.ok(g.s.lampRide, `${seed}: holding the post for the ride home`);
    // The same seed and Chronicle make the same level the same way.
    const h = ride();
    assert.deepEqual(h.s.monsters.map((m) => `${m.type}@${m.x},${m.y}`), g.s.monsters.map((m) => `${m.type}@${m.x},${m.y}`), `${seed}: the same each time`);
    // By the stairs the level is as it always was (the lamplighters' first test).
    const st = new Game(reg).newRun(seed, 'wanderer', { chronicle: structuredClone(h.s.chron) });
    const e = new Game(reg); e.noVigils = true; e.newRun(seed, 'wanderer', { chronicle: structuredClone(h.s.chron) });
    for (const d of [1, 2, 3, 4, 5]) { st.enterLevel(d, { arrive: 'down' }); e.enterLevel(d, { arrive: 'down' }); }
    const strip = (x) => x.s.monsters.map((m) => `${m.type}@${m.x},${m.y}`).sort().join(' ');
    assert.equal(strip(st), strip(e), `${seed}: by the stairs, the same monsters as with the lamp dark`);
  }
  assert.equal(rides, 16);
});

// Ninth hunt review of lampline-3: the landing is cleared once every arrival
// handler has placed its things, so a depth made by the line is made as the
// stairs make it; a unique goes with its band, and one the level seats (the
// Nave's apse) stays where it is.
test('lampline-3 review: a depth made by the line is made as by the stairs; uniques keep their bands and their seats', () => {
  const make = (seed, depth, line) => {
    const c = emptyChronicle(); c.night = 5; c.keptLamps = { [depth]: { nights: 2, night: 4, by: 'Ada Fenn' } };
    const g = new Game(reg).newRun(seed, 'wanderer', { chronicle: c });
    g.s.stats.deepest = depth;
    if (line) { g.player.gold = 9999; assert.ok(g.rideLine(depth), `${seed} d${depth}: the ride`); } else g.enterLevel(depth, { arrive: 'down' });
    return g;
  };
  const snap = (g) => {
    const lv = g.level, trap = new Set((lv.traps || []).map((t) => idx(lv, t.x, t.y)));
    return {
      tiles: Array.from(lv.tiles, (t, i) => (trap.has(i) ? -1 : t)).join(','), wells: JSON.stringify(lv.inkWells || null),
      specials: JSON.stringify((lv.specials || []).map((r) => [r.id, r.x, r.y])),
      items: g.s.items.map((it) => `${it.type}@${it.x},${it.y}`).sort().join(' '),
    };
  };
  for (let k = 0; k < 4; k++) for (const depth of [3, 5, 7, 9]) {
    const seed = `ls-${k}`;
    assert.deepEqual(snap(make(seed, depth, true)), snap(make(seed, depth, false)), `${seed} d${depth}: by the line as by the stairs`);
  }
  // Sir Hollowglass keeps the apse beside the stairs down (the kept lamp is in the next room).
  for (const seed of ['lu-0', 'lu-21']) {
    const g = make(seed, 11, true), m = g.s.monsters.find((q) => q.type === 'hollowglass' && q.hp > 0), st = g.level.stairs, p = g.player;
    assert.ok(g.level.apse && m, `${seed}: the Nave, with its knight`);
    assert.ok(Math.max(Math.abs(m.x - st.x), Math.abs(m.y - st.y)) <= 6, `${seed}: Hollowglass by the stairs down`);
    assert.ok(Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) > 5, `${seed}: and not within 5 of where you step out`);
  }
  // Grisk Lampjaw goes with his band: those near him by the stairs are near him after the ride.
  const st = make('lu-27', 5, false), g = make('lu-27', 5, true);
  const near = (x) => { const u = x.s.monsters.find((q) => q.type === 'grisk' && q.hp > 0); return x.s.monsters.filter((q) => q !== u && q.hp > 0 && ['goblin', 'slinger'].includes(q.type) && Math.max(Math.abs(q.x - u.x), Math.abs(q.y - u.y)) <= LAIR_BAND).map((q) => q.id).sort(); };
  assert.ok(near(st).length >= 3, 'Grisk has his band by the stairs');
  assert.deepEqual(near(g).filter((id) => near(st).includes(id)), near(st), 'and still has it after the ride');
});

test('none in today’s descent, on a walked road, with memories off, or with game.noVigils', () => {
  const dark = (g) => { g.enterLevel(2); return !g.level.lamp.lit && g.keptDepths().length === 0; };
  assert.ok(dark(start({ daily: true })), 'today’s descent');
  assert.ok(dark(start({ memories: false })), 'memories off');
  const w = start(); w.s.walk = { seed: 'kept-1' }; assert.ok(dark(w), 'a walked road');
  const n = new Game(reg); n.noVigils = true; n.newRun('kept-1', botBuild(reg, 'kept-1', {}), { chronicle: structuredClone(vet) });
  assert.ok(dark(n), 'game.noVigils');
  assert.ok(!dark(start()), 'an ordinary descent has them');
});

test('the Dawn Road: a kept lamp is a refuge, but the line will not carry the stone', () => {
  const g = start({}, 'kept-dawn');
  g.enterLevel(5); clearLevel(g);
  g.player.inv = g.player.inv.filter((it) => it.type !== 'oil'); g.player.oil = 0;
  g.s.dawn = { road: true, carrying: true };
  assert.ok(g.onDawnRoad());
  besideLamp(g); g.interact();
  const c = g.s.pendingChoice;
  if (c) g.choose(c.options.findIndex((o) => o.id === 'home'));
  assert.equal(g.s.lampRide, null);
  assert.equal(g.s.depth, 5);
  // With nothing to top it up with, the road's refusal and no choice, as at an own lamp.
  assert.equal(c, null, 'no choice offered');
  assert.ok(g.fx.some((f) => f.t === 'refuse'));
  assert.ok(g.keptUnclaimed(), 'still kept, still unclaimed');
  // With a flask, only the top-up: no ride home in the options or the text.
  g.s.pendingChoice = null;
  g.player.oil = 500;
  g.interact();
  const d = g.s.pendingChoice;
  assert.equal(d?.kind, 'lampkept');
  assert.deepEqual(d.options.map((o) => o.id), ['lantern']);
  assert.doesNotMatch(d.text, /ride/i);
  assert.doesNotMatch(lampsHtml(g), /ride/i, 'the panel offers no ride on the road');
  assert.match(lampsHtml(g), /Top it up/);
  // The hint waits for a lamp off the road.
  const hint = HINTS.find((h) => h.id === 'kept-lamp');
  assert.ok(!hint.when(g, { t: 'tick' }));
});

test('every text counts a kept lamp’s nights from the same point: a top-up usually means two more', () => {
  assert.equal(keptTopUp(1), 2); assert.equal(keptTopUp(2), 3); assert.equal(keptTopUp(3), KEEP_MAX);
  // Relit on night 1 (won), found on night 2: count the later nights it is lit, by the Chronicle itself.
  const laterNights = (topUp) => {
    let c = night(emptyChronicle(), [lit(4)], true).chron;
    const n = c.keptLamps[4].nights;
    c = night(c, topUp ? [lit(4, true)] : [], true).chron;
    let k = 0;
    while (c.keptLamps[4]) { k++; c = night(c, [], true).chron; }
    return { n, k };
  };
  const alone = laterNights(false), topped = laterNights(true);
  assert.equal(alone.k, alone.n - 1);
  assert.equal(topped.k, keptTopUp(alone.n));
  assert.equal(topped.k - alone.k, 2, 'two more nights in the usual case');
  // The words say the same.
  const words = (n) => (n === 1 ? 'one more night' : `${n} more nights`);
  assert.ok(KEPT_TEXT.tip(alone.n).includes(`tonight and ${words(alone.k)}`), KEPT_TEXT.tip(alone.n));
  assert.ok(KEPT_TEXT.tip(alone.n).includes(`${words(topped.k)} after this one`));
  assert.ok(KEPT_TEXT.text(alone.n).includes(`tonight and ${words(alone.k)}`));
  assert.ok(KEPT_TEXT.text(alone.n).includes(`${words(topped.k)} after this one`));
  assert.match(KEPT_TEXT.tip(1), /tonight, its last night/);
  assert.match(KEPT_TEXT.shaftNext(2), /next 2 nights/);
  for (const t of [KEPT_TEXT.text(2), KEPT_LORE[0].text, root('CHANGELOG.md'), root('README.md')]) assert.doesNotMatch(t, /a night longer/);
});

test('the lamp post names kept lamps on the line; the Shaft legend names the mark', () => {
  const g = start({}, 'kept-post');
  g.s.stats.deepest = 3;
  assert.equal(g.lampsLit(), 0);
  assert.deepEqual(g.lineDepths(), [2, 3]);
  const lv = g.level, p = g.player;
  let post = null;
  for (let y = 1; y < lv.h - 1 && !post; y++) for (let x = 1; x < lv.w - 1 && !post; x++) if (lv.tiles[idx(lv, x, y)] === T.LAMP) post = { x, y };
  assert.ok(post, 'a lamp post in Emberwell');
  for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (g.walkableAt(post.x + dx, post.y + dy)) { p.x = post.x + dx; p.y = post.y + dy; break; }
  assert.match(lampsHtml(g), /every kept lamp no deeper than you have been/);
  assert.match(root('src/ui-chronicle.js'), /a kept lamp \(the lamplighters keep it burning/);
});

test('the Shaft after a descent ends reads kept lamps and gutterlights from the Chronicle as it now stands (fourth hunt kept-1)', () => {
  class Fake { constructor() { this.chron = structuredClone(vet); this.reg = reg; this.meta = {}; } chronicle() { return this.chron; } storeChronicle() { return true; } }
  installChronicleUi(Fake);
  const ui = new Fake();
  const g = ui.game = start({}, 'kept-shaft');
  for (let d = 1; d <= 6; d++) g.enterLevel(d, {});
  // Tend a gutterlight this descent, then die on depth 6 with nothing topped up.
  const gu = ui.chron.gutters.find((x) => !x.holder);
  (g.s.flame ||= {}).done = { ...(g.s.flame.done || {}), [gu.id]: 'tend' };
  g.chronEvent({ t: 'gutter', id: gu.id, act: 'tend' });
  const before = { ...vet.keptLamps };
  assert.ok(before[5] && before[2], 'the veteran keeps lamps 2-5');
  // Before the fold: this descent's kept lamps, and the tended nights to come.
  assert.match(lampMarker(g, 5, ui.chron), /lampmk kept/);
  const nightsOf = (html) => Number((html.match(new RegExp(`${gu.name.split(' ')[0]} · (\\d+) night`)) || [])[1]);
  assert.equal(nightsOf(ui.shaftHtml()), gu.nights + TEND_NIGHTS);
  g.die(g.player, null, 'test');
  assert.ok(g.s.over);
  ui.advanceChronicle(g);
  const c = ui.chron;
  for (let d = 2; d <= 14; d++) {
    const m = lampMarker(g, d, c), k = c.keptLamps?.[d];
    if (k) assert.ok(m.includes('lampmk ever kept') && m.includes(KEPT_TEXT.shaftNext(Number(k.nights))), `depth ${d}: ${m}`);
    else assert.ok(!/kept|Kept/.test(m), `depth ${d} is out now: ${m}`);
    // The same Chronicle draws the same kept marks with no game (after a reload).
    assert.equal(/lampmk[^"]*kept/.test(m), /lampmk[^"]*kept/.test(lampMarker(null, d, c)), `depth ${d}`);
  }
  assert.ok(!c.keptLamps[5], 'the Warden reached up for depth 5');
  // The tended nights are in the Chronicle now: counted once.
  const now = c.gutters.find((x) => x.id === gu.id);
  assert.ok(now.nights > gu.nights, 'the fold counted the tending');
  assert.equal(nightsOf(ui.shaftHtml()), now.nights);
});

test('save and load: the kept lamp, and its claim, come back (SAVE_VERSION 15)', () => {
  assert.equal(SAVE_VERSION, 15);
  const g = start({}, 'kept-save');
  g.enterLevel(2); g.enterLevel(3);
  let h = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.ok(h.level.lamp.kept && h.level.lamp.lit && h.keptUnclaimed());
  clearLevel(h); h.player.inv.push(h.makeItem('oil', { qty: 2 }));
  besideLamp(h); h.interact(); h.choose(0);
  h = new Game(reg, JSON.parse(JSON.stringify(h)));
  assert.ok(h.s.lamps[3] && h.level.lamp.tended && !h.keptUnclaimed());
  h.enterLevel(2); // a revisit: still lit, still kept, not claimed
  assert.ok(h.level.lamp.lit && h.level.lamp.kept && h.keptUnclaimed());
  assert.equal(h.lampsLit(), 1);
});

// ---------- the bot ----------

test('the bot tops up a kept lamp it finds; --no-vigils and --ride are behaviour flags', () => {
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-vigils') && BEHAVIOUR_FLAGS.includes('--ride'));
  const g = new Game(reg); g.newRun('every-kept', botBuild(reg, 'every-kept', { calling: 'wanderer' })); g.enterLevel(3);
  g.s.chron.keptLamps = { 3: { nights: 2, night: 0, by: 'Bot' } };
  g.keepLit(g.level.lamp);
  g.player.inv.push(g.makeItem('oil', { qty: 4 }));
  // A populated level (the merge review): this seed's depth 3 has a timid glimmerkin that keeps
  // showing; Bot.relight walks on past things that keep away (g.keepsAway, the sweep's P2 rule).
  assert.ok(g.s.monsters.some((m) => g.keepsAway(m)), 'something timid on the level');
  const b = new Bot(g);
  for (let k = 0; k < 2000 && !g.s.over && g.s.depth === 3 && !g.s.lamps?.[3]; k++) b.step();
  assert.ok(g.s.lamps?.[3], 'topped up');
  assert.equal(b.notes.topUps, 1);
  // The world flag reaches the game.
  let seen = null;
  playRun(reg, 'kept-flag', { noVigils: true, maxTurns: 50, onGame: (x) => { seen = x; } });
  assert.equal(seen.noVigils, true);
});

// ---------- teaching ----------

test('teaching: the hint, What’s new, Help, the lore, sounds and the docs', () => {
  const h = HINTS.find((x) => x.id === 'kept-lamp');
  assert.ok(h && h.text.length < 200 && /[.)]$/.test(h.text));
  const g = start({}, 'kept-hint');
  g.enterLevel(2);
  const l = g.level.lamp;
  g.player.x = l.x; g.player.y = l.y + 1;
  if (!g.walkableAt(g.player.x, g.player.y)) besideLamp(g); else g.afterMove();
  assert.ok(h.when(g, { t: 'tick' }), 'beside an unclaimed kept lamp');
  assert.ok(!h.when(start({ chronicle: emptyChronicle() }), { t: 'tick' }));
  assert.match(WHATS_NEW_ID, /^(longgame-\d+|sweep-\d+|round-\d+)$/); // the merge with the sweep took 'sweep-1' for both
  assert.match(WHATS_NEW.find((x) => x.id === 'lamps').text, /night or two/);
  const ember = tabText(HELP_TABS.find((t) => t.id === 'emberwell'), {});
  assert.match(ember, /Kept lamps/);
  assert.ok(ember.split(' ').length < 280, `${ember.split(' ').length} words`);
  assert.ok(KEPT_LORE.some((e) => e.id === 'kept-lamp'));
  assert.ok(new Game(reg).loreLiveList().some((e) => e.id === 'kept-lamp'), 'the lore entry is registered');
  for (const fx of ['lampKept', 'lampTend']) assert.ok(SOUNDS[FX_SOUNDS[fx]], fx);
  assert.match(root('README.md'), /--no-vigils/);
  assert.match(root('MODDING.md'), /keptLamps/);
  assert.match(root('CHANGELOG.md'), /[Kk]ept lamps/);
  assert.match(root('tools/sim.mjs'), /--ride/);
});

// The merge of the sweep (hops along the lamp line, src/revisit.js) with kept lamps:
// a kept lamp is a stop on the line (lineDepths), so a hop can go to one, and an
// unclaimed kept lamp's post lists the hops after its ride home.
test('hops along the line reach a kept lamp, and an unclaimed kept lamp offers them too', () => {
  const g = start({}, 'kept-hop');
  const kept = g.keptDepths().filter((d) => d >= 2 && d <= 6);
  assert.ok(kept.length >= 2, `the veteran keeps two lamps in 2-6 (${g.keptDepths()})`);
  const [a, b] = kept;
  g.enterLevel(a); clearLevel(g);
  g.enterLevel(b); clearLevel(g);
  assert.ok(besideLamp(g));
  g.player.gold = 100;
  assert.ok(g.interact());
  const c = g.s.pendingChoice;
  assert.equal(c.kind, 'lampkept');
  assert.ok(c.options.some((o) => o.id === 'home'));
  const i = c.options.findIndex((o) => o.id === `hop:${a}`);
  assert.ok(i > c.options.findIndex((o) => o.id === 'home'), `the hop to ${a} comes after home: ${c.options.map((o) => o.id)}`);
  assert.ok(!g.s.lamps?.[a], 'the kept lamp up the line is not this descent\'s');
  g.choose(i);
  assert.equal(g.s.lampRide?.to, a);
  for (let k = 0; k < RIDE_TURNS; k++) g.wait();
  assert.equal(g.s.depth, a, 'the hop lands at the kept lamp');
  assert.equal(g.player.gold, 100 - 5 * (b - a));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
