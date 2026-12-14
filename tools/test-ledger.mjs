#!/usr/bin/env node
// The Wick Ledger remembers you (roadmap group 10, item 2): every contract you
// finish, paid or not, is written into the Chronicle (chron.ledger, version 6);
// that standing opens three more contract kinds (tend a gutterlight, find a
// landmark, avenge the lanterns a unique took) and gives titles. Payouts stay
// per run, at the board's rates.
// Run with: node tools/test-ledger.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { advanceChronicle, emptyChronicle, migrateChronicle, CHRONICLE_VERSION, normaliseLedger } from '../src/chronicle.js';
import { ledgerRank, ledgerNext, ledgerOpened, ledgerWords, foldContract } from '../src/ledger.js';
import * as L from '../src/data/ledger.js';
import { GRUDGE_GOLD, GRUDGE_GOLD_DEPTH } from '../src/data/carried.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { makeExport, readExport } from '../src/transfer.js';
import { Rng } from '../src/rng.js';
import { DISTRICTS } from '../src/data/districts.js';
import { veteranChronicle, chronicleFor } from './chronicle-fixtures.mjs';
import { makeRegistry, playRun } from './sim.mjs';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const VET = veteranChronicle(reg);
const withStanding = (n, c = emptyChronicle()) => ({ ...structuredClone(c), ledger: { finished: n, paid: 0, kinds: {} } });
const atBoard = (g) => { const b = g.level.shops.find((s) => s.id === 'board'); g.player.x = b.x; g.player.y = b.y; assert.ok(g.interact()); assert.equal(g.s.shop, 'board'); };
const NEW_KINDS = ['tend', 'landmark', 'avenge'];
// Offers over many trips home (the board's own dice), for a Chronicle.
function offersFor(chron, seeds = 30, opts = {}) {
  const out = [];
  for (let k = 0; k < seeds; k++) {
    const g = new Game(reg).newRun(`${opts.seed || 'ledger'}-${k}`, 'wanderer', { chronicle: chron, ...opts });
    g.s.stats.deepest = 1 + (k % 9);
    g.postBounties();
    out.push(...g.bounties().offers.map((c) => ({ ...c, title: g.bountyTitle(c) })));
  }
  return out;
}

test('ledger: ranks climb, each opens at most one kind, and every opened kind has words', () => {
  const ats = L.LEDGER_RANKS.map((r) => r.at);
  assert.deepEqual(ats, [...ats].sort((a, b) => a - b));
  assert.equal(new Set(ats).size, ats.length);
  assert.equal(ledgerRank(0), null);
  for (const r of L.LEDGER_RANKS) {
    assert.equal(ledgerRank(r.at), r);
    assert.notEqual(ledgerRank(r.at - 1), r);
    assert.ok(r.title && typeof r.title === 'string');
  }
  assert.equal(ledgerNext(L.LEDGER_RANKS.at(-1).at), null);
  assert.deepEqual(ledgerOpened(999), NEW_KINDS);
  assert.deepEqual(ledgerOpened(0), []);
  for (const k of NEW_KINDS) { assert.ok(L.KIND_WORDS[k], k); assert.ok(L.LEDGER_TEXT.notes[k]?.length, k); }
  assert.match(ledgerWords(0).text, /0 contracts/);
  assert.match(ledgerWords(0).next, /3 more/);
  assert.match(ledgerWords(15).text, /^Wick-sworn\. /);
});

test('ledger: the reducer counts every contract finished, paid or not; a new rank is told once on the Night card', () => {
  let c = emptyChronicle();
  const lines = [];
  for (let night = 1; night <= 9; night++) {
    // Two finished a night, one paid; nights 4-6 end in death (nothing changes for the Ledger).
    const ev = [{ t: 'contract', kind: 'slay', id: `b${night}-0` }, { t: 'contract', kind: 'depth', id: `b${night}-1` }, { t: 'contract', act: 'paid', kind: 'slay', id: `b${night}-0` }];
    const r = advanceChronicle(c, { won: false, depth: 3, deepest: 3, date: 0 }, ev);
    c = r.chron; lines.push(...r.changes.flat());
  }
  assert.deepEqual(c.ledger, { finished: 18, paid: 9, kinds: { slay: 9, depth: 9 } });
  const ranks = lines.filter((l) => l.startsWith('The Wick Ledger writes your line down as'));
  assert.deepEqual(ranks.map((l) => /as ([^.]+)\./.exec(l)[1]), ['Lamp-runner', 'Chalk-hand', 'Wick-sworn']);
  assert.match(ranks[0], /tending the lanterns of the fallen/);
  // A stray ledger (hand-edited) is read safely.
  const j = { ledger: { finished: 'x', paid: -2, kinds: { slay: 2, bad: 'y' } } };
  assert.equal(foldContract(j, { t: 'contract', kind: 'slay' }), null);
  assert.deepEqual(j.ledger, { finished: 1, paid: 0, kinds: { slay: 3 } });
});

test('ledger: an empty Chronicle, and standing below the first rank, post the same board as before', () => {
  const empty = offersFor(emptyChronicle());
  assert.ok(empty.length > 50);
  assert.ok(!empty.some((c) => NEW_KINDS.includes(c.kind)));
  assert.deepEqual(offersFor(withStanding(L.LEDGER_RANKS[0].at - 1)), empty, 'below the first rank: the same draw');
});

test('ledger: the veteran (80 finished) sees all three new kinds, at the board\'s rates; never on Today\'s descent or a road', () => {
  assert.equal(VET.ledger.finished, 80);
  const g0 = new Game(reg).newRun('vet', 'wanderer', { chronicle: VET });
  assert.deepEqual(g0.ledgerKinds(), NEW_KINDS);
  // The veteran's line was not taken by uniques: give its Chronicle a unique's tally to avenge.
  const chron = structuredClone(VET);
  chron.flags.carried = { grisk: { name: 'Grisk Lampjaw', taken: 2, home: 2, names: ['Ada Vane', 'Bo Vane'], first: 1, last: 2 } };
  const all = offersFor(chron, 60);
  for (const k of NEW_KINDS) assert.ok(all.some((c) => c.kind === k), `a ${k} offer`);
  for (const c of all) {
    if (c.kind === 'tend') { assert.equal(c.gold, L.TEND_GOLD + L.TEND_GOLD_DEPTH * c.n); assert.equal(L.TEND_GOLD, GRUDGE_GOLD); assert.equal(L.TEND_GOLD_DEPTH, GRUDGE_GOLD_DEPTH); assert.match(c.title, /^Tend .+'s lantern on depth \d+$/); }
    if (c.kind === 'landmark') { assert.equal(c.gold, 40 + 22 * c.n, 'the reach-a-depth rate'); assert.match(c.title, /^Find a landmark in /); }
    if (c.kind === 'avenge') { assert.equal(c.target, 'grisk'); assert.equal(c.gold, 120 + 30 * reg.monster.grisk.depth[0], 'the unique rate'); assert.deepEqual(c.item, L.AVENGE_ITEM); assert.equal(c.title, 'Avenge the lanterns Grisk Lampjaw took'); }
    assert.ok(c.note && typeof c.note === 'string');
  }
  // Never two contracts on one unique (bring it down, avenge it).
  for (let k = 0; k < 60; k++) {
    const g = new Game(reg).newRun(`ledger-u-${k}`, 'wanderer', { chronicle: chron });
    g.s.stats.deepest = 1 + (k % 9); g.postBounties();
    const u = g.bounties().offers.filter((c) => c.kind === 'unique' || c.kind === 'avenge').map((c) => c.target);
    assert.equal(new Set(u).size, u.length);
  }
  assert.deepEqual(new Game(reg).newRun('daily-2026-12-14', 'wanderer', { chronicle: VET }).ledgerKinds(), []);
  assert.ok(!offersFor(VET, 10, { seed: 'daily-2026-12-1' }).some((c) => NEW_KINDS.includes(c.kind)), 'daily');
  assert.ok(VET.line[0], 'the veteran has a line');
  const road = new Game(reg).newRun('road', 'wanderer', { chronicle: VET, walk: { ...VET.line[0], seed: 'road', levels: 99, x: 5, y: 5 } });
  assert.ok(road.s.walk, 'walking their road');
  assert.deepEqual(road.ledgerKinds(), [], 'a walked road');
});

test('ledger: a contract finished in the dark is written down once, even if the night ends in death', () => {
  const g = new Game(reg).newRun('ledger-death', 'wanderer');
  atBoard(g);
  const B = g.bounties();
  B.offers.unshift({ id: 'bx', kind: 'depth', target: '2', n: 2, gold: 84, note: '' });
  assert.ok(g.acceptBounty(0));
  g.leaveShop();
  g.enterLevel(1, { arrive: 'down' });
  g.enterLevel(2, { arrive: 'down' });
  const ev = () => g.s.chronOut.filter((e) => e.t === 'contract');
  assert.deepEqual(ev(), [{ t: 'contract', kind: 'depth', id: 'bx' }]);
  assert.ok(g.fx.some((f) => f.t === 'ledger'), 'the ledger fx (a sound)');
  g.checkBounties(); g.checkBounties();
  assert.equal(ev().length, 1, 'once');
  g.damage(g.player, 99999, 'melee', null);
  assert.ok(g.s.over);
  const c = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut).chron;
  assert.deepEqual(c.ledger, { finished: 1, paid: 0, kinds: { depth: 1 } }, 'counted unpaid');
});

test('ledger: a contract done but never told (no check since) is written down at the board, then paid', () => {
  const g = new Game(reg).newRun('ledger-claim', 'wanderer');
  atBoard(g);
  const B = g.bounties();
  B.offers.unshift({ id: 'by', kind: 'relight', target: '3', n: 3, gold: 90, note: '' });
  assert.ok(g.acceptBounty(0));
  g.s.lamps = { 3: { night: 1 } }; // relit, with no check after it
  const log = g.s.log.length;
  assert.equal(g.claimBounties(), 1);
  assert.deepEqual(g.s.chronOut.filter((e) => e.t === 'contract').map((e) => e.act || 'finished'), ['finished', 'paid']);
  assert.ok(!g.s.log.slice(log).some((l) => l.text.startsWith('Contract fulfilled')), 'no "claim it at the board" while at the board');
  const c = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut).chron;
  assert.deepEqual(c.ledger, { finished: 1, paid: 1, kinds: { relight: 1 } });
});

test('ledger: tend a gutterlight: done when this descent\'s flame tends it, told, written down', () => {
  const g = new Game(reg).newRun('ledger-tend', 'wanderer', { chronicle: VET });
  const gd = VET.gutters.find((q) => q.depth === 6);
  const c = g.ledgerOffer('tend', new Rng(5), 1, 9);
  assert.ok(c && c.kind === 'tend');
  const t = { ...g.ledgerOffer('tend', { pick: () => gd }, 1, 9), id: 'bt', note: '' };
  assert.equal(t.gutter, gd.id); assert.equal(t.n, 6);
  atBoard(g);
  g.bounties().offers.unshift(t);
  assert.ok(g.acceptBounty(0));
  g.leaveShop();
  assert.deepEqual(g.bountyProgress(t), { have: 0, need: 1, done: false });
  g.enterLevel(6, { arrive: 'down' });
  const gl = g.level.gutters.find((q) => q.id === gd.id);
  assert.ok(gl, 'the lantern burns on depth 6');
  g.s.monsters = [];
  g.player.x = gl.x; g.player.y = gl.y; g.player.oil = Math.max(g.player.oil, 200);
  assert.ok(g.offerGutter(gl));
  const i = g.s.pendingChoice.options.findIndex((o) => o.id === 'tend');
  assert.ok(g.chooseGutter(i));
  assert.equal(g.bountyProgress(t).done, true);
  assert.ok(g.s.log.some((l) => l.text.startsWith(`Contract fulfilled: Tend ${gd.name}'s lantern on depth 6`)));
  assert.equal(g.s.chronOut.filter((e) => e.t === 'contract' && e.kind === 'tend').length, 1);
  // Once tended this descent, it is never offered again.
  assert.equal(g.ledgerOffer('tend', { pick: (a) => a.find((q) => q?.id === gd.id) || null }, 1, 9), null);
});

test('ledger: tend never offers a gutterlight a unique holds', () => {
  const chron = structuredClone(VET);
  for (const q of chron.gutters) q.holder = 'some-unique';
  const g = new Game(reg).newRun('ledger-held', 'wanderer', { chronicle: chron });
  assert.equal(g.ledgerOffer('tend', { pick: (a) => a[0] || null }, 1, 15), null, 'every lantern held: no tend contract');
  const free = structuredClone(VET);
  const g2 = new Game(reg).newRun('ledger-held', 'wanderer', { chronicle: free });
  assert.ok(g2.ledgerOffer('tend', { pick: (a) => a[0] || null }, 1, 15), 'none held: one is offered');
});

test('ledger: find a landmark: only one found after taking it counts, in that district', () => {
  const g = new Game(reg).newRun('ledger-landmark', 'wanderer', { chronicle: VET });
  const d = DISTRICTS.find((q) => q.id === 'bellwater');
  const c = { ...g.ledgerOffer('landmark', { pick: (a) => a.find((q) => q?.id === 'bellwater') || null }, 1, 8), id: 'bl', note: '' };
  assert.equal(c.target, 'bellwater'); assert.equal(c.n, d.depths[0]);
  const lms = reg.landmarks.filter((l) => l.district === 'bellwater');
  const other = reg.landmarks.find((l) => l.district === 'chandlers');
  g.s.landmarks = [{ id: lms[0].id, name: lms[0].name, depth: 6, turn: 1 }]; // found before it was taken
  atBoard(g);
  g.bounties().offers.unshift(c);
  assert.ok(g.acceptBounty(0));
  assert.equal(c.base, 1);
  assert.equal(g.bountyProgress(c).done, false, 'found before: does not count');
  g.s.landmarks.push({ id: other.id, name: other.name, depth: 4, turn: 2 });
  assert.equal(g.bountyProgress(c).done, false, 'another district: does not count');
  g.s.landmarks.push({ id: lms[1].id, name: lms[1].name, depth: 7, turn: 3 });
  assert.equal(g.bountyProgress(c).done, true);
  // A district whose landmarks this run has all had is never offered.
  g.s.landmarksUsed = reg.landmarks.map((l) => l.id);
  assert.equal(g.ledgerOffer('landmark', new Rng(1), 1, 14), null);
  // Through the real path: noticeLandmark checks the board.
  const h = new Game(reg).newRun('ledger-landmark2', 'wanderer', { chronicle: VET });
  let found = null;
  for (let depth = 1; depth <= 14 && !found; depth++) { h.enterLevel(depth, { arrive: 'down' }); if (h.level.landmark) found = h.level.landmark; }
  assert.ok(found, 'some landmark in fourteen depths');
  const dist = h.landmarkDef(found.id).district;
  const hc = { kind: 'landmark', target: dist, n: 1, gold: 1, id: 'bm', note: '', base: (h.s.landmarks || []).length };
  h.s.bounty.active.push(hc);
  h.noticeLandmark = h.noticeLandmark.bind(h);
  found.found = false;
  h.vis = new Uint8Array(h.level.w * h.level.h).fill(1);
  h.noticeLandmark();
  assert.equal(hc.done, true, 'told as it is found');
});

test('ledger: avenge: a unique with a lifetime tally, never while its grudge contract stands, done when it falls', () => {
  // Grisk took a lantern (the grudge contract stands), then it came home.
  const death = { name: 'Ada Vane', depth: 4, place: 'Depth 4', killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true, gold: 10, oil: 10, epitaph: [], cause: 'melee' };
  let c = withStanding(20, advanceChronicle(emptyChronicle(), { name: 'Ada Vane', won: false, depth: 4, deepest: 4, date: 0 }, [{ t: 'death', rec: death }]).chron);
  const g = new Game(reg).newRun('ledger-grudge', 'wanderer', { chronicle: c });
  assert.equal(g.standingBounties().length, 1, 'the grudge contract stands');
  assert.equal(g.ledgerOffer('avenge', new Rng(3), 1, 6), null, 'no avenge while the grudge stands');
  const gr = g.standingBounties()[0];
  c = advanceChronicle(c, { won: false, depth: 4, deepest: 4, date: 0 }, [{ t: 'gutter', id: gr.gutter, act: 'avenged', killer: 'grisk' }]).chron;
  c.ledger = { finished: 20, paid: 0, kinds: {} };
  const h = new Game(reg).newRun('ledger-avenge', 'wanderer', { chronicle: c });
  assert.equal(h.standingBounties().length, 0);
  const a = { ...h.ledgerOffer('avenge', new Rng(3), 1, 6), id: 'ba', note: '' };
  assert.equal(a.kind, 'avenge'); assert.equal(a.target, 'grisk'); assert.equal(a.taken, 1);
  atBoard(h);
  h.bounties().offers.unshift(a);
  assert.ok(h.acceptBounty(0));
  h.leaveShop();
  h.enterLevel(3, { arrive: 'down' });
  h.s.monsters = [];
  const at = h.freeNear(h.player.x, h.player.y, 3);
  const m = h.spawn('grisk', at.x, at.y, {});
  h.damage(m, 9999, 'melee', h.player);
  assert.equal(h.bountyProgress(a).done, true);
  assert.ok(h.s.log.some((l) => l.text === 'Contract fulfilled: Avenge the lanterns Grisk Lampjaw took. Claim your reward at the Wick Ledger in Emberwell.'));
  assert.equal(h.ledgerOffer('avenge', new Rng(3), 1, 6), null, 'already brought down this descent');
});

test('ledger: contracts of the new kinds survive save and load (no new run state)', () => {
  const g = new Game(reg).newRun('ledger-save', 'wanderer', { chronicle: VET });
  atBoard(g);
  const t = { ...g.ledgerOffer('tend', new Rng(2), 1, 12), id: 'bs1', note: 'x' };
  const l = { ...g.ledgerOffer('landmark', new Rng(2), 1, 12), id: 'bs2', note: 'y' };
  g.bounties().offers.unshift(t, l);
  assert.ok(g.acceptBounty(0) && g.acceptBounty(0));
  g.leaveShop();
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(h.s.bounty.active, g.s.bounty.active);
  for (const c of h.s.bounty.active) assert.deepEqual(h.bountyProgress(c), g.bountyProgress(c));
  assert.deepEqual(h.ledgerKinds(), NEW_KINDS, 'the standing comes from the Chronicle the run holds');
  assert.equal(SAVE_VERSION, g.toJSON().v ?? SAVE_VERSION);
});

test('ledger: Chronicle version 6, the migration step, and export/import keep the ledger', () => {
  assert.ok(CHRONICLE_VERSION >= 6);
  assert.deepEqual(emptyChronicle().ledger, { finished: 0, paid: 0, kinds: {} });
  const v5 = { ...emptyChronicle(), v: 5 };
  delete v5.ledger;
  const { chron, from } = migrateChronicle(v5);
  assert.equal(from, 5);
  assert.deepEqual(chron.ledger, { finished: 0, paid: 0, kinds: {} });
  const stray = migrateChronicle({ ...v5, ledger: { finished: 4, paid: 'no', kinds: { slay: 4, junk: -1 } } }).chron;
  assert.deepEqual(stray.ledger, { finished: 4, paid: 0, kinds: { slay: 4 } }, 'a hand-made count is kept where it is a count');
  assert.deepEqual(migrateChronicle({ v: 1 }).chron.ledger, normaliseLedger(null), 'the whole chain');
  const v1 = chronicleFor('veteran-v1', reg);
  assert.deepEqual(v1.ledger, { finished: 0, paid: 0, kinds: {} }, 'the frozen v1 veteran: an empty Ledger, nothing guessed');
  assert.ok(v1.totals.runs > 0, 'and its other keys kept');
  const r = readExport(JSON.stringify(makeExport({ chronicle: VET, settings: {} })), { saveVersion: SAVE_VERSION });
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.data.chronicle.ledger, VET.ledger);
});

test('ledger: the sound, and a whole bot run from the veteran finishes', () => {
  assert.equal(FX_SOUNDS.ledger, 'ledger');
  assert.ok(SOUNDS.ledger);
  const r = playRun(reg, 'ledger-play', { chronicle: VET, calling: 'wanderer' });
  assert.ok(!r.stuck && !r.error, r.stuck?.reason || r.error?.message);
});

test('ledger: hint, Help, What\'s new, the board, MODDING and CHANGELOG', () => {
  const h = HINTS.find((x) => x.id === 'ledger-standing');
  const g = new Game(reg).newRun('ledger-hint', 'wanderer');
  assert.equal(h.when(g, { t: 'tick' }), false);
  g.s.chronOut = [{ t: 'contract', kind: 'slay', id: 'b0-0' }];
  assert.equal(h.when(g, { t: 'tick' }), true);
  g.s.daily = true;
  assert.equal(h.when(g, { t: 'tick' }), false);
  assert.ok(h.text.length < 160);
  assert.ok(HELP_TABS.some((t) => /The Ledger counts every contract/.test(tabText(t, { keymap: {} }))));
  assert.match(WHATS_NEW.find((b) => b.id === 'chronicle').text, /Ledger remembers every contract/);
  assert.match(WHATS_NEW_ID, /^citycalls-\d+$/);
  assert.notEqual(WHATS_NEW_ID, 'citycalls-1');
  assert.match(root('src/ui.js'), /ledgerLine\?\.\(\)/);
  assert.match(root('src/ui-chronicle.js'), /ledgerWords\(c\.ledger\.finished\)/);
  const mod = root('MODDING.md');
  for (const w of ['chron.ledger', 'LEDGER_RANKS', 'ledgerKinds', "'tend'", "'landmark'", "'avenge'", "t: 'contract'", 'tellBounty']) assert.ok(mod.includes(w), `MODDING mentions ${w}`);
  assert.match(root('CHANGELOG.md'), /Wick Ledger remembers/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
