#!/usr/bin/env node
// The Keeper ending and the Archivist (roadmap group 9, item 5; src/keeper.js):
// with every page of the Codex known, lifting the Dawnstone also offers SET IT
// BACK, a keeper's win worth half again; the first one opens the Archivist
// calling. Offering, taking, the score, the Chronicle (v5: keeperWins and
// dawnWins), the calling, save and load, the bot, the teaching and the sound.
// Run with: node tools/test-keeper.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { advanceChronicle, emptyChronicle, migrateChronicle, readChronicleText, CHRONICLE_VERSION, CHRONICLE_MIGRATIONS, ENDING_TOTAL_KEYS } from '../src/chronicle.js';
import { makeRegistry, Bot, botBuild, LENS_BY_CALLING, BLESS_BY_CALLING } from './sim.mjs';
import { CODEX } from '../src/data/echoes.js';
import { KEEPER, KEEPER_ENDING, KEEPER_TEXT } from '../src/data/keeper.js';
import { DAWN } from '../src/data/dawnroad.js';
import { WARDEN_ADAPT, learnLine } from '../src/data/warden-memory.js';
import { HINTS, CHOOSE_WHY } from '../src/data/hints.js';
import { SOUNDS, FX_SOUNDS, EVERYWHERE_FX } from '../src/data/sounds.js';
import { TUNING } from '../src/data/tuning.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { v1VeteranText, veteranChronicle } from './chronicle-fixtures.mjs';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { codexTabHtml, installCodexUi } = await import('../src/ui-codex.js');
const { wonHow } = await import('../src/ui-chronicle.js');

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const roundTrip = (g) => new Game(g.reg, JSON.parse(JSON.stringify(g.toJSON())));
const ALL = Object.fromEntries(CODEX.map((p) => [p.id, 1]));
const BUT_ONE = Object.fromEntries(CODEX.slice(1).map((p) => [p.id, 1]));
const ids = (g) => g.s.pendingChoice?.options.map((o) => o.id);

// A lit empty room on depth 3, the Dawnstone one step east; `codex` is chron.codex.
function stoneRoom(seed, codex = ALL, calling = 'wanderer', opts = {}) {
  const g = new Game(reg).newRun(seed, calling, { chronicle: { ...emptyChronicle(), codex }, ...opts });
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
const lift = (g) => { assert.ok(g.move(1, 0)); assert.equal(g.s.pendingChoice?.kind, 'dawnstone'); return g; };
const takeKeeper = (g) => { const i = ids(g).indexOf('keeper'); assert.ok(i > 0, 'SET IT BACK is offered'); assert.ok(g.choose(i)); return g; };

test('17 of 18 pages: END HERE and THE DAWN ROAD only; all 18, or 17 and one found tonight: SET IT BACK too, last', () => {
  assert.equal(CODEX.length, 18);
  const few = lift(stoneRoom('kp-17', BUT_ONE));
  assert.deepEqual(ids(few), ['end', 'road']);
  assert.equal(few.keeperReady(), false);
  const all = lift(stoneRoom('kp-18', ALL));
  assert.deepEqual(ids(all), ['end', 'road', 'keeper']);
  const o = all.s.pendingChoice.options[2];
  assert.equal(o.name, KEEPER_ENDING.name);
  assert.equal(o.desc, KEEPER_ENDING.desc);
  const tonight = stoneRoom('kp-tonight', BUT_ONE);
  tonight.chronEvent({ t: 'codex', id: CODEX[0].id });
  assert.equal(tonight.keeperReady(), true, 'a page found tonight counts');
  lift(tonight);
  assert.deepEqual(ids(tonight), ['end', 'road', 'keeper']);
  // Unknown page ids in the Codex do not count.
  const junk = stoneRoom('kp-junk', { ...BUT_ONE, 'no-such-page': 1 });
  assert.equal(junk.keeperReady(), false);
});

test('not in today\'s descent, nor on a walked road', () => {
  const d = stoneRoom('kp-daily', ALL);
  d.s.daily = true;
  assert.equal(d.keeperReady(), false);
  lift(d);
  assert.deepEqual(ids(d), ['end', 'road']);
  const w = stoneRoom('kp-walk', ALL);
  w.s.walk = { seed: w.s.seed, name: 'Wren', depth: 5 };
  assert.equal(w.keeperReady(), false);
  lift(w);
  assert.ok(!ids(w).includes('keeper'));
});

test('SET IT BACK: a win (s.won is true, the boolean), the ending is keeper, the stone back on the floor, win and keeperWin events', () => {
  const g = takeKeeper(lift(stoneRoom('kp-take', ALL)));
  const p = g.player;
  assert.equal(g.s.won, true);
  assert.equal(g.s.over, true);
  assert.equal(g.s.ending, 'keeper');
  assert.equal(g.s.dawn.carrying, false);
  assert.equal(g.s.dawn.setBack, true);
  assert.equal(g.carriesDawnstone(), false);
  assert.ok(g.s.items.some((it) => it.type === 'dawnstone' && it.x === p.x && it.y === p.y), 'the stone lies where you stand');
  assert.ok(g.s.log.some((l) => l.text === KEEPER_TEXT.setBack));
  assert.ok(g.fx.some((e) => e.t === 'keeper'), 'its own fx');
  assert.ok(g.fx.some((e) => e.t === 'win'));
  const ev = g.s.chronOut.map((e) => e.t);
  assert.ok(ev.includes('win') && ev.includes('keeperWin'), ev.join());
  const k = g.s.chronOut.find((e) => e.t === 'keeperWin');
  assert.equal(k.calling, 'wanderer');
  assert.equal(k.name, p.name || '');
  assert.equal(g.takeKeeper(), false, 'once over, nothing more');
});

test('the score: a keeper win is Math.round(KEEPER.scoreMult x) an ordinary win; a dawn win is still x2, never both', () => {
  assert.equal(KEEPER.scoreMult, 1.5);
  const g = takeKeeper(lift(stoneRoom('kp-score', ALL)));
  g.s.stats.gold += 37; // an odd score, so the rounding shows
  const s = g.summary();
  assert.equal(s.keeper, true);
  assert.equal(s.ending, 'keeper');
  assert.equal(s.dawn, false);
  g.s.ending = 'end';
  const plain = g.summary();
  assert.ok(plain.score >= 3000);
  assert.equal(plain.keeper, undefined, 'an ordinary win is not a keeper\'s');
  assert.equal(s.score, Math.round(plain.score * KEEPER.scoreMult));
  g.s.ending = 'dawn';
  assert.equal(g.summary().score, plain.score * DAWN.scoreMult, 'a dawn win: x2, not x3');
  assert.equal(g.summary().keeper, undefined);
});

test('the Chronicle: keeperWins and wins counted, the first keeper kept, the Night card line, and the Warden learns the calling', () => {
  const g = takeKeeper(lift(stoneRoom('kp-chron', ALL, 'archivist')));
  g.player.name = 'Ada Quill';
  g.s.chronOut.find((e) => e.t === 'keeperWin').name = 'Ada Quill';
  const s = { ...g.summary(), date: 1 };
  const { chron, changes } = advanceChronicle({ ...emptyChronicle(), codex: ALL }, s, g.s.chronOut);
  assert.equal(chron.totals.keeperWins, 1);
  assert.equal(chron.totals.wins, 1);
  assert.deepEqual(chron.flags.keeperFirst, { night: 1, name: 'Ada Quill', calling: 'archivist' });
  assert.ok(changes.includes(KEEPER_TEXT.night('Ada Quill')), changes.join(' | '));
  assert.ok(changes.includes(learnLine('archivist')), 'the ordinary win teaches the Warden');
  assert.deepEqual(chron.wardenMemory, ['archivist']);
  assert.equal(chron.records[0].keeper, true);
  assert.equal(chron.records[0].ending, 'keeper');
  // A second keeper win counts, and the first is still the first.
  const again = advanceChronicle(chron, s, [{ t: 'keeperWin', calling: 'wanderer', name: 'Bo' }]).chron;
  assert.equal(again.totals.keeperWins, 2);
  assert.deepEqual(again.flags.keeperFirst, chron.flags.keeperFirst);
  // A nameless keeper still has a line.
  assert.match(KEEPER_TEXT.night(''), /a keeper/);
});

test('the Archivist: locked until the first keeper win, then open; the Warden names it, no stronger than the default', () => {
  const a = reg.calling.archivist;
  assert.ok(a, 'a calling');
  assert.deepEqual(a.unlock, { stat: 'keeperWins', n: 1, text: a.unlock.text });
  const open = (totals) => !a.unlock || (totals[a.unlock.stat] || 0) >= a.unlock.n; // ui.unlocked
  assert.equal(open(emptyChronicle().totals), false);
  assert.equal(open({ ...emptyChronicle().totals, keeperWins: 1 }), true);
  // A point-buy like the others: 40 points.
  assert.equal(Object.values(a.attr).reduce((x, y) => x + y, 0), 40);
  assert.ok(CHOOSE_WHY.archivist);
  assert.equal(LENS_BY_CALLING.archivist, 'lens_verdant');
  assert.equal(BLESS_BY_CALLING.archivist, 'steady');
  const w = WARDEN_ADAPT.archivist;
  assert.ok(w && /archivist/.test(w.line) && w.who === 'an archivist');
  const m = { maxHp: 200, hp: 200, memory: {} };
  w.apply(null, m);
  assert.equal(m.maxHp, 220, 'the default\'s 10% more health');
  // The veteran fixture's last win is a keeper win, so the Archivist is open there.
  const v = veteranChronicle(reg);
  assert.equal(v.totals.keeperWins, 1);
  assert.ok(open(v.totals));
  assert.equal(Object.keys(v.codex).length, CODEX.length, 'every Codex page');
});

test('the Archivist\'s start: dagger, leather, mapping, one healing, one oil; every scroll known; echoes by Wick light', () => {
  const g = new Game(reg).newRun('kp-arch', botBuild(reg, 'kp-arch', { calling: 'archivist' }));
  const p = g.player;
  assert.equal(g.s.kit, 'archivist');
  const inv = Object.fromEntries(p.inv.map((it) => [it.type, it.qty || 1]));
  assert.deepEqual(Object.keys(inv).sort(), ['dagger', 'leather', 'oil', 'p_heal', 's_map'].sort());
  assert.equal(inv.p_heal, 1);
  assert.equal(inv.s_map, 1);
  assert.equal(g.idef(p.inv.find((it) => it.id === p.equip.weapon)).id, 'dagger');
  assert.equal(g.idef(p.inv.find((it) => it.id === p.equip.armour)).id, 'leather');
  for (const d of reg.items) if (d.kind === 'scroll') assert.ok(g.s.known[d.id], `${d.id} known`);
  assert.ok(reg.items.some((d) => d.kind === 'potion' && !g.s.known[d.id]), 'potions are not');
  assert.equal(g.trait('echoSight'), 3);
  // An echo by Wick light: shown to the Archivist, not to a Wanderer.
  const seen = (calling) => {
    for (let k = 0; k < 40; k++) {
      const h = new Game(reg).newRun(`kp-echo-${k}`, calling);
      for (let d = 1; d <= 14; d++) {
        h.enterLevel(d);
        const e = h.level.lastNight;
        if (!e || e.path.length < 2) continue;
        const [nx, ny] = e.path[1];
        h.player.x = nx; h.player.y = ny;
        h.setDial(1, true); h.lightDirty(); h.afterMove();
        if (!h.vis[idx(h.level, e.x, e.y)]) continue;
        return { wick: h.stats().light, shown: h.lastNightShown() };
      }
    }
    return null;
  };
  const arch = seen('archivist'), wand = seen('wanderer');
  assert.ok(arch && wand, 'found an echo to stand by');
  assert.equal(arch.wick, 3, 'Wick is radius 3');
  assert.equal(arch.shown, true, 'the Archivist reads it by Wick light');
  assert.equal(wand.shown, false, 'a Wanderer does not');
});

test('Chronicle version 5: step 4 fills keeperWins and dawnWins, keeps real counts, mends junk; the v1 veteran still loads', () => {
  assert.ok(CHRONICLE_VERSION >= 5); // long game III's step 5 takes it on
  assert.equal(typeof CHRONICLE_MIGRATIONS[4], 'function');
  assert.deepEqual(ENDING_TOTAL_KEYS, ['dawnWins', 'keeperWins']);
  assert.equal(emptyChronicle().totals.keeperWins, 0);
  assert.equal(emptyChronicle().totals.dawnWins, 0);
  const v4 = { ...emptyChronicle(), v: 4, night: 12, totals: { runs: 12, wins: 3, dawnWins: 2 } };
  const { chron, from } = migrateChronicle(v4);
  assert.equal(from, 4);
  assert.equal(chron.v, CHRONICLE_VERSION);
  assert.equal(chron.totals.dawnWins, 2, 'kept');
  assert.equal(chron.totals.keeperWins, 0, 'filled');
  assert.equal(chron.totals.wins, 3);
  const junk = migrateChronicle({ ...emptyChronicle(), v: 4, totals: { dawnWins: 'lots', keeperWins: -1 } }).chron;
  assert.equal(junk.totals.dawnWins, 0);
  assert.equal(junk.totals.keeperWins, 0);
  const bad = migrateChronicle({ ...emptyChronicle(), v: 4, totals: [] }).chron;
  assert.equal(bad.totals.keeperWins, 0);
  const { chron: vet, from: f1 } = readChronicleText(v1VeteranText());
  assert.equal(f1, 1);
  assert.equal(vet.v, CHRONICLE_VERSION);
  assert.equal(vet.totals.keeperWins, 0);
  assert.equal(vet.totals.dawnWins, 0);
  assert.ok(vet.totals.wins > 0, 'nothing guessed: old wins stay ordinary');
  assert.ok(!vet.records.some((r) => r.keeper));
});

test('save and load with SET IT BACK on offer: the choice comes back, Esc takes END HERE, and SET IT BACK still works', () => {
  const g = lift(stoneRoom('kp-save', ALL));
  const h = roundTrip(g);
  assert.deepEqual(ids(h), ['end', 'road', 'keeper']);
  assert.ok(h.declineChoice());
  assert.equal(h.s.ending, 'end');
  assert.equal(h.summary().keeper, undefined);
  const k = takeKeeper(roundTrip(g));
  assert.equal(k.s.ending, 'keeper');
  assert.equal(k.summary().keeper, true);
  // And after it is set back, the over run round-trips too.
  const back = roundTrip(k);
  assert.equal(back.s.ending, 'keeper');
  assert.equal(back.s.dawn.setBack, true);
  assert.equal(back.summary().score, k.summary().score);
});

test('the bot never takes it: END HERE, or the road with --dawn', () => {
  const g = lift(stoneRoom('kp-bot', ALL));
  new Bot(g).pickEnding();
  assert.equal(g.s.ending, 'end');
  const d = lift(stoneRoom('kp-bot-dawn', ALL));
  new Bot(d, { dawn: true }).pickEnding();
  assert.ok(d.s.dawn.road, 'took the road');
  assert.notEqual(d.s.ending, 'keeper');
});

test('the teaching: a hint below the town once ready, the Codex\'s foot, What\'s new, Help', () => {
  const hint = HINTS.find((h) => h.id === 'keeper');
  assert.ok(hint, 'a keeper hint');
  assert.equal(hint.text, KEEPER_TEXT.hint);
  const ready = stoneRoom('kp-hint', ALL);
  assert.equal(hint.when(ready, { t: 'tick' }), true);
  assert.equal(hint.when(ready, { t: 'spot' }), false);
  assert.equal(hint.when(stoneRoom('kp-hint-no', BUT_ONE), { t: 'tick' }), false);
  const town = new Game(reg).newRun('kp-hint-town', 'wanderer', { chronicle: { ...emptyChronicle(), codex: ALL } });
  assert.equal(hint.when(town, { t: 'tick' }), false, 'not in town');
  // The Codex's foot.
  assert.ok(codexTabHtml(ALL, []).includes(KEEPER_TEXT.codexDone));
  assert.ok(codexTabHtml(BUT_ONE, []).includes(KEEPER_TEXT.codexLeft(1)));
  assert.ok(codexTabHtml(BUT_ONE, [{ t: 'codex', id: CODEX[0].id }]).includes(KEEPER_TEXT.codexDone), 'tonight\'s page counts');
  const first = { night: 7, name: 'Ada', calling: 'wanderer' };
  assert.ok(codexTabHtml(ALL, [], { keeperFirst: first }).includes(KEEPER_TEXT.codexFirst(first)));
  assert.ok(!codexTabHtml(ALL, [], { keeperFirst: 'junk' }).includes('First set back'));
  // ...but not in today's descent or a walked road, where the stone is not offered.
  const barred = codexTabHtml(ALL, [], {}, true);
  assert.ok(barred.includes(KEEPER_TEXT.codexBarred) && !barred.includes(KEEPER_TEXT.codexDone));
  assert.ok(codexTabHtml(BUT_ONE, [], {}, true).includes(KEEPER_TEXT.codexLeft(1)));
  // The Chronicle's Codex tab during a run passes the bar from the live game.
  class FakeUi { chronicle() { return { ...emptyChronicle(), codex: ALL }; } }
  installCodexUi(FakeUi);
  const ui = new FakeUi();
  ui.game = new Game(reg).newRun('kp-foot', 'wanderer', { chronicle: { ...emptyChronicle(), codex: ALL } });
  assert.ok(ui.codexHtml().includes(KEEPER_TEXT.codexDone));
  ui.game.s.daily = true;
  assert.ok(ui.codexHtml().includes(KEEPER_TEXT.codexBarred), 'daily');
  ui.game.s.daily = false; ui.game.s.walk = { seed: 'x', name: 'Wren', depth: 5 };
  assert.ok(ui.codexHtml().includes(KEEPER_TEXT.codexBarred), 'walk');
  // The Chronicle's head: one parenthetical.
  assert.equal(wonHow({ wins: 3 }), '');
  assert.equal(wonHow({ dawnWins: 1, keeperWins: 2 }), ' (<b>1</b> at dawn, <b>2</b> kept)');
  assert.equal(wonHow({ keeperWins: 1 }), ' (<b>1</b> kept)');
  // What's new and Help.
  assert.match(WHATS_NEW_ID, /^((knowledge|access)-\d+|longgame-[6-9]|sweep-\d+|round-\d+)$/); // long game III bumps it on
  assert.match(WHATS_NEW.find((b) => b.id === 'dawn').text, /set it back/);
  const between = HELP_TABS.find((t) => t.id === 'between');
  const words = tabText(between, {});
  assert.match(words, /Set it back/);
  assert.match(words, /At \d+ candles she tells of the fallen \(free\); at \d+, for \d+ gold once a descent/, 'the candle wall keeps its rules');
  assert.ok(words.split(' ').length < 280, `${words.split(' ').length} words`);
  // --tune reaches it.
  assert.equal(TUNING.KEEPER, KEEPER);
});

test('the sound and the burst: keeper has its own recipe, heard everywhere', () => {
  assert.equal(FX_SOUNDS.keeper, 'keeper');
  assert.ok(SOUNDS.keeper && SOUNDS.keeper !== SOUNDS.dawnHome);
  assert.ok(EVERYWHERE_FX.includes('keeper'));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
