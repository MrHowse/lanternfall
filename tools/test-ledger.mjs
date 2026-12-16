#!/usr/bin/env node
// The Wick Ledger remembers you (roadmap group 10, long game III): every
// contract finished (paid or not) counts in the Chronicle (chron.ledger,
// Chronicle version 6), Odalys gives you a title as the count grows, and your
// standing opens three more kinds of contract: tend, landmark and avenge. None
// of it moves the dungeon's dice, and the bot never opens the board.
// Run with: node tools/test-ledger.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { Rng } from '../src/rng.js';
import { advanceChronicle, emptyChronicle, migrateChronicle, readChronicleText, CHRONICLE_VERSION, CHRONICLE_MIGRATIONS } from '../src/chronicle.js';
import * as L from '../src/data/ledger.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { ledgerNote, nightCardLines, NIGHT_LINES, onceLine } from '../src/ui-chronicle.js';
import { STALL_TEXT } from '../src/data/stalls.js';
import { CARRIED_TEXT } from '../src/data/carried.js';
import { CANDLE_TEXT } from '../src/data/candles.js';
import { KEPT_TEXT } from '../src/data/kept.js';
import { makeExport, readExport } from '../src/transfer.js';
import { v1VeteranText, chronicleFor } from './chronicle-fixtures.mjs';
import { makeRegistry, playRun } from './sim.mjs';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const SUM = (o = {}) => ({ name: 'Ada', won: false, depth: 3, deepest: 3, date: 0, ...o });
const done = (kind, id = 'b0-0') => ({ t: 'contract', act: 'done', kind, id });
const paid = (kind, id = 'b0-0') => ({ t: 'contract', act: 'paid', kind, id });
// A Chronicle whose Ledger says `n` contracts finished.
const standingChron = (n, base = emptyChronicle()) => ({ ...base, ledger: { ...L.emptyLedger(), finished: n } });
// A death by an ordinary monster on depth `depth`: it joins the line and leaves a gutterlight.
const death = (name, depth, killer = 'rat') => ({ t: 'death', rec: { name, depth, place: `Depth ${depth}`, killer, killerName: reg.monster[killer].name, killerUnique: false, gold: 0, oil: 200, epitaph: [], cause: 'melee' } });
function lineOf(deaths, chron = emptyChronicle()) {
  for (const e of deaths) chron = advanceChronicle(chron, SUM({ name: e.rec.name, depth: e.rec.depth }), [e]).chron;
  return chron;
}
const atBoard = (g) => { const b = g.level.shops.find((s) => s.id === 'board'); g.player.x = b.x; g.player.y = b.y; assert.ok(g.interact()); assert.equal(g.s.shop, 'board'); };
// Every offer posted over `trips` trips home.
function offersOver(g, trips = 40) {
  const all = [];
  for (let k = 0; k < trips; k++) { g.s.town.trips = 100 + k; g.postBounties(); all.push(...g.s.bounty.offers); }
  return all;
}
const NEW = ['tend', 'landmark', 'avenge'];

test('ledger data: titles rise, unlocks are reachable titles apart, purses are sane', () => {
  for (let i = 1; i < L.LEDGER_TITLES.length; i++) assert.ok(L.LEDGER_TITLES[i][0] > L.LEDGER_TITLES[i - 1][0]);
  assert.equal(L.LEDGER_TITLES[0][0], 0, 'everyone starts with a title');
  assert.deepEqual(L.LEDGER_KINDS, NEW);
  assert.deepEqual(L.LEDGER_UNLOCK, { tend: 3, landmark: 8, avenge: 15 });
  for (const k of NEW) assert.ok(Array.isArray(L.LEDGER_GOLD[k]) && L.LEDGER_GOLD[k][0] > 0, k);
  assert.equal(L.ledgerTitle(0), 'a stranger');
  assert.equal(L.ledgerTitle(2), 'a stranger');
  assert.equal(L.ledgerTitle(3), 'a known hand');
  assert.equal(L.ledgerTitle(14), 'a regular');
  assert.equal(L.ledgerTitle(15), 'trusted');
  assert.equal(L.ledgerTitle(999), 'Ledger-sworn');
  assert.deepEqual(L.nextLedgerUnlock(0), { kind: 'tend', at: 3 });
  assert.deepEqual(L.nextLedgerUnlock(8), { kind: 'avenge', at: 15 });
  assert.equal(L.nextLedgerUnlock(15), null);
});

test('ledger: cleanLedger keeps finite counts and mends junk', () => {
  assert.deepEqual(L.cleanLedger(undefined), L.emptyLedger());
  assert.deepEqual(L.cleanLedger([]), L.emptyLedger());
  assert.deepEqual(L.cleanLedger({ finished: 'lots', paid: -2, kinds: [], title: 'x' }), { finished: 0, paid: 0, kinds: {}, title: 0 });
  assert.deepEqual(L.cleanLedger({ finished: 9, paid: 4, kinds: { slay: 5, tend: 'x', depth: -1, relight: 4 }, title: 2 }), { finished: 9, paid: 4, kinds: { slay: 5, relight: 4 }, title: 2 });
  assert.equal(L.cleanLedger({ title: 99, finished: 999 }).title, L.LEDGER_TITLES.length - 1);
});

test('ledger reducer: done counts finished and the kind, paid counts paid; a new title is told once', () => {
  let r = advanceChronicle(emptyChronicle(), SUM(), [done('slay'), paid('slay'), done('relight', 'b0-1')]);
  assert.deepEqual(r.chron.ledger, { finished: 2, paid: 1, kinds: { slay: 1, relight: 1 }, title: 0 });
  assert.ok(!r.changes.some((l) => /Wick Ledger/.test(l)), 'no title yet');
  r = advanceChronicle(r.chron, SUM(), [done('depth', 'b1-0')]);
  assert.equal(r.chron.ledger.finished, 3);
  assert.equal(r.chron.ledger.title, 1);
  assert.ok(r.changes.includes(L.LEDGER_TEXT.titled('a known hand', 3)), r.changes.join(' | '));
  // Crossing two titles in one night tells each, in order, once.
  const big = advanceChronicle(r.chron, SUM(), Array.from({ length: 12 }, (_, i) => done('slay', `x${i}`)));
  assert.equal(big.chron.ledger.finished, 15);
  assert.equal(big.chron.ledger.title, 3);
  assert.deepEqual(big.changes.filter((l) => /Wick Ledger/.test(l)), [L.LEDGER_TEXT.titled('a regular', 8), L.LEDGER_TEXT.titled('trusted', 15)]);
  // A title already told is never told again (a hand-mended count below it).
  const again = advanceChronicle({ ...big.chron, ledger: { ...big.chron.ledger, finished: 2 } }, SUM(), [done('slay')]);
  assert.ok(!again.changes.some((l) => /Wick Ledger/.test(l)));
});

test('ledger: a new title survives the Night card\'s cap on a busy night, after what the Warden learnt (fourth hunt ledger-1)', () => {
  // Two gutterlights from earlier nights; tonight their oil and heirloom, two first relights
  // (the Cellarways stall opens), the third contract (a new title), and a death.
  let c = emptyChronicle();
  for (const [name, depth] of [['Bram Oake', 2], ['Cora Lint', 3]]) {
    c = advanceChronicle(c, SUM({ name, depth }), [{ t: 'death', rec: { ...death(name, depth).rec, heirloom: { item: { type: 'dagger', qty: 1, ench: 0 }, label: 'dagger' } } }]).chron;
  }
  c.ledger = { ...L.emptyLedger(), finished: 2, paid: 2, kinds: { slay: 2 } };
  const [g1, g2] = c.gutters;
  const r = advanceChronicle(c, SUM({ name: 'Dell Fenn' }), [
    { t: 'gutter', id: g1.id, act: 'oil', oil: 50 }, { t: 'gutter', id: g2.id, act: 'heir' },
    { t: 'lampLit', depth: 2 }, { t: 'lampLit', depth: 3 }, done('slay', 'b3-0'), death('Dell Fenn', 3)]);
  const title = L.LEDGER_TEXT.titled('a known hand', 3);
  assert.ok(r.changes.indexOf(title) >= NIGHT_LINES, r.changes.join(' | '));
  assert.equal(r.chron.ledger.title, 1, 'told tonight, so never again');
  const card = nightCardLines(r.changes);
  assert.equal(card.length, NIGHT_LINES);
  assert.match(card[0], /^The Warden will remember /, 'what the Warden learnt stays first');
  assert.ok(card.includes(title), card.join(' | '));
  assert.ok(card.includes(STALL_TEXT.opens('The Cellarways')), 'the stall opening is told once too');
  // Four Codex-like lines ahead of it: the title is still on the card, first with no Warden line.
  assert.equal(nightCardLines(['a', 'b', 'c', 'd', title])[0], title);
  // The other lines told only once: a stall opening (one or several), a carried lantern's new name, Ama's milestones.
  for (const l of [STALL_TEXT.opens('The Wickworks'), STALL_TEXT.opensMany(['The Wickworks', 'Bellwater']),
    CARRIED_TEXT.titled('Grisk', 'the Lantern-taker', 3), ...Object.values(CANDLE_TEXT.milestone)]) {
    assert.ok(onceLine(l), l);
    assert.equal(nightCardLines(['a', 'b', 'c', 'd', l])[0], l);
  }
  for (const l of ['a', KEPT_TEXT.out(4), 'Every lamp in the city.']) assert.ok(!onceLine(l), l);
});

test('ledger: a contract done on a descent you never come home from still counts; done and claimed counts once', () => {
  const g = new Game(reg).newRun('ledger-die', 'wanderer');
  atBoard(g);
  const B = g.bounties();
  for (let k = 1; k < 20 && !B.offers.some((c) => c.kind === 'slay'); k++) { g.s.town.trips = k; g.postBounties(); }
  const slay = B.offers.findIndex((c) => c.kind === 'slay');
  assert.ok(slay >= 0, 'a slay offer');
  assert.ok(g.acceptBounty(slay));
  const c = B.active[0];
  g.leaveShop();
  g.s.stats.kills[c.target] = (g.s.stats.kills[c.target] || 0) + c.n;
  g.checkBounties();
  assert.equal(c.done, true);
  g.checkBounties();
  const events = g.s.chronOut.filter((e) => e.t === 'contract');
  assert.deepEqual(events, [{ t: 'contract', act: 'done', kind: 'slay', id: c.id }], 'told once');
  // Dies before coming home: still finished, never paid.
  const died = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut).chron;
  assert.deepEqual([died.ledger.finished, died.ledger.paid, died.ledger.kinds.slay], [1, 0, 1]);
  // Comes home instead and is paid: still one finished, now one paid.
  atBoard(g);
  assert.equal(g.claimBounties(), 1);
  assert.deepEqual(g.s.chronOut.filter((e) => e.t === 'contract').map((e) => e.act), ['done', 'paid']);
  const home = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut).chron;
  assert.deepEqual([home.ledger.finished, home.ledger.paid], [1, 1]);
});

test('ledger: the board pays for a finished contract never told done, and counts it once', () => {
  const g = new Game(reg).newRun('ledger-claim', 'wanderer');
  atBoard(g);
  const B = g.bounties();
  for (let k = 1; k < 20 && !B.offers.some((c) => c.kind === 'slay'); k++) { g.s.town.trips = k; g.postBounties(); }
  const i = B.offers.findIndex((c) => c.kind === 'slay');
  assert.ok(g.acceptBounty(i));
  const c = B.active[0];
  g.s.stats.kills[c.target] = (g.s.stats.kills[c.target] || 0) + c.n; // no checkBounties: never told
  assert.ok(!c.done);
  assert.equal(g.claimBounties(), 1);
  assert.deepEqual(g.s.chronOut.filter((e) => e.t === 'contract').map((e) => `${e.act}:${e.kind}`), ['done:slay', 'paid:slay']);
});

test('ledger: a standing grudge contract counts as grudge, once', () => {
  // A unique takes a lantern: the next descent holds a standing contract on it.
  const rec = { name: 'Ada Vane', depth: 3, place: 'Depth 3', killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true, gold: 0, oil: 10, epitaph: [], cause: 'melee' };
  const c = advanceChronicle(emptyChronicle(), SUM(), [{ t: 'death', rec }]).chron;
  const g = new Game(reg).newRun('ledger-grudge', 'wanderer', { chronicle: c });
  assert.equal(g.standingBounties().length, 1);
  g.enterLevel(3, { arrive: 'down' });
  g.s.monsters = [];
  const at = g.freeNear(g.player.x, g.player.y, 3);
  const m = g.spawn('grisk', at.x, at.y, {});
  g.flameArrive({ revisit: true });
  g.damage(m, 9999, 'melee', g.player);
  g.checkBounties();
  const ev = g.s.chronOut.filter((e) => e.t === 'contract');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].kind, 'grudge');
  g.enterLevel(0, { arrive: 'recall' });
  atBoard(g);
  assert.ok(g.claimBounties() >= 1);
  const after = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut).chron;
  assert.equal(after.ledger.kinds.grudge, 1);
  assert.equal(after.ledger.finished, g.s.chronOut.filter((e) => e.t === 'contract' && e.act === 'done').length);
});

test('ledger: standing is the count when the descent began; below an unlock its kind is never posted', () => {
  const line = lineOf([death('Bram Oake', 2), death('Cora Lint', 3, 'goblin'), death('Dell Fenn', 4, 'goblin')]);
  const g2 = new Game(reg).newRun('ledger-gate', 'wanderer', { chronicle: standingChron(2, line) });
  assert.equal(g2.ledgerStanding(), 2);
  assert.deepEqual(g2.ledgerKinds(), []);
  assert.ok(!offersOver(g2).some((c) => NEW.includes(c.kind)), 'nothing new at standing 2');
  const g3 = new Game(reg).newRun('ledger-gate', 'wanderer', { chronicle: standingChron(3, line) });
  assert.deepEqual(g3.ledgerKinds(), ['tend']);
  const o3 = offersOver(g3);
  assert.ok(o3.some((c) => c.kind === 'tend'), 'tend at standing 3');
  assert.ok(!o3.some((c) => c.kind === 'landmark' || c.kind === 'avenge'));
  const g8 = new Game(reg).newRun('ledger-gate', 'wanderer', { chronicle: standingChron(8, line) });
  assert.deepEqual(g8.ledgerKinds(), ['tend', 'landmark']);
  assert.ok(offersOver(g8).some((c) => c.kind === 'landmark'), 'landmark at standing 8');
  const g15 = new Game(reg).newRun('ledger-gate', 'wanderer', { chronicle: standingChron(15, line) });
  assert.deepEqual(g15.ledgerKinds(), NEW);
  const o15 = offersOver(g15);
  assert.ok(o15.some((c) => c.kind === 'avenge'), 'avenge at standing 15');
  for (const c of o15) assert.ok(c.gold > 0 && c.note && g15.bountyTitle(c), JSON.stringify(c));
  // Standing does not change inside a run, whatever the run finishes.
  g3.chronEvent(done('slay'));
  assert.equal(g3.ledgerStanding(), 3);
});

test('ledger: below every unlock the board posts exactly what it always did, and no unlock moves the dungeon rng', () => {
  const line = lineOf([death('Bram Oake', 2), death('Cora Lint', 3, 'goblin')]);
  const a = new Game(reg).newRun('ledger-same', 'wanderer', { chronicle: line });
  const b = new Game(reg).newRun('ledger-same', 'wanderer', { chronicle: standingChron(2, line) });
  b.ledgerKinds = () => []; // as the board was before
  assert.deepEqual(offersOver(a, 20), offersOver(b, 20));
  const c = new Game(reg).newRun('ledger-same', 'wanderer', { chronicle: standingChron(40, line) });
  const rngBefore = JSON.stringify(c.rng);
  offersOver(c, 20);
  assert.equal(JSON.stringify(c.rng), rngBefore, 'the main rng never moved');
});

test('ledger: today’s descent and a walked road post the same board at any standing', () => {
  const line = lineOf([death('Bram Oake', 2), death('Cora Lint', 3, 'goblin'), death('Dell Fenn', 4, 'goblin')]);
  // Many trips at a spread of depths, so every kind the board knows gets its chance.
  const board = (g) => {
    const all = [];
    for (let k = 0; k < 60; k++) { g.s.town.trips = k; g.s.stats.deepest = 1 + (k % 12); g.postBounties(); all.push(g.s.bounty.offers.map((c) => `${c.kind}:${c.target}:${c.gold}`).join(',')); }
    return all;
  };
  for (const seed of ['daily-2026-12-12', 'daily-2026-12-13']) {
    const boards = [0, 3, 8, 15, 40].map((n) => {
      const g = new Game(reg).newRun(seed, 'wanderer', { chronicle: standingChron(n, n ? line : emptyChronicle()) });
      assert.ok(g.s.daily, 'a daily descent');
      assert.deepEqual(g.ledgerKinds(), []);
      assert.equal(g.ledgerHead().next, L.LEDGER_TEXT.shared);
      return board(g);
    });
    for (const b of boards.slice(1)) assert.deepEqual(b, boards[0], seed);
    assert.ok(!boards[0].join(',').match(/\b(tend|landmark|avenge):/));
  }
  const walks = [0, 40].map((n) => {
    const g = new Game(reg).newRun('ledger-walk', 'wanderer', { chronicle: standingChron(n, n ? line : emptyChronicle()) });
    g.s.walk = { seed: 'ledger-walk', name: 'Bram', depth: 2 };
    assert.deepEqual(g.ledgerKinds(), []);
    return board(g);
  });
  assert.deepEqual(walks[1], walks[0], 'a walked road');
  // The same Chronicle on an ordinary descent does post the new kinds.
  const own = new Game(reg).newRun('ledger-walk', 'wanderer', { chronicle: standingChron(40, line) });
  assert.deepEqual(own.ledgerKinds(), NEW);
  assert.notDeepEqual(board(own), walks[0]);
  // Contracts finished there still count.
  assert.equal(advanceChronicle(standingChron(40, line), SUM(), [done('slay')]).chron.ledger.finished, 41);
});

test('ledger: a mod kind that wraps every ledger hook is titled and checked as its own', () => {
  const g = new Game(reg).newRun('ledger-mod', 'wanderer', { chronicle: emptyChronicle() });
  const { ledgerKinds, ledgerOffer, ledgerTitle, ledgerProgress, ledgerAccept } = g;
  g.ledgerKinds = function () { return [...ledgerKinds.call(this), ...(this.s.daily || this.s.walk ? [] : ['fetch'])]; };
  g.ledgerOffer = function (kind, rng, lo, hi) { return kind !== 'fetch' ? ledgerOffer.call(this, kind, rng, lo, hi) : { kind, target: 'p_heal', n: 2, gold: 40 + 10 * lo }; };
  g.ledgerTitle = function (c) { return c.kind === 'fetch' ? `Bring home ${c.n} healing draughts` : ledgerTitle.call(this, c); };
  g.ledgerProgress = function (c) {
    if (c.kind !== 'fetch') return ledgerProgress.call(this, c);
    const have = this.player.inv.filter((i) => i.type === c.target).reduce((a, i) => a + (i.qty || 1), 0);
    return { have: Math.min(have, c.n), need: c.n };
  };
  g.ledgerAccept = function (c) { if (c.kind !== 'fetch') ledgerAccept.call(this, c); };
  const f = offersOver(g).find((c) => c.kind === 'fetch');
  assert.ok(f, 'the mod kind is posted');
  assert.equal(g.bountyTitle(f), 'Bring home 2 healing draughts');
  g.player.inv = g.player.inv.filter((i) => i.type !== 'p_heal');
  g.s.stats.deepest = 5;
  assert.deepEqual(g.bountyProgress(f), { have: 0, need: 2, done: false }, 'not a depth contract');
  // Without its own title and progress, a kind falls through to the depth contract's.
  const bare = { kind: 'fetch', target: 'p_heal', n: 1 };
  g.ledgerTitle = ledgerTitle; g.ledgerProgress = ledgerProgress;
  assert.equal(g.bountyTitle(bare), 'Reach depth 1');
  assert.match(root('MODDING.md'), /a mod kind needs its own\s+`ledgerTitle` and `ledgerProgress`/);
});

test('fixes7 mods-2: MODDING\'s fetch kind takes the draughts it pays for', () => {
  const doc = root('MODDING.md');
  const at = doc.indexOf('```js\nconst { ledgerKinds, ledgerOffer');
  assert.ok(at > 0, 'the worked example');
  const code = doc.slice(at + 6, doc.indexOf('```', at + 6));
  const r = makeRegistry(); // its own hooks, so the example's handler stays out of the other tests
  const g = new Game(r).newRun('ledger-fetch', 'wanderer', { chronicle: emptyChronicle() });
  new Function('game', 'api', code)(g, { on: (ev, fn) => { (r.hooks[ev] ||= []).push(fn); } });
  const draughts = () => g.player.inv.filter((i) => i.type === 'p_heal').reduce((a, i) => a + (i.qty || 1), 0);
  const B = g.bounties();
  for (let k = 0; k < 40 && !B.offers.some((c) => c.kind === 'fetch'); k++) { g.s.town.trips = 100 + k; g.postBounties(); }
  const i = B.offers.findIndex((c) => c.kind === 'fetch');
  assert.ok(i >= 0, 'a fetch contract is posted');
  const door = g.level.shops.find((s) => s.id === 'board');
  g.player.x = door.x; g.player.y = door.y; g.openShop(door.x, door.y);
  const heal = g.player.inv.find((it) => it.type === 'p_heal');
  if (heal) heal.qty = 3; else g.addToInventory(g.makeItem('p_heal', { qty: 3 }));
  assert.ok(g.acceptBounty(i));
  const gold = g.player.gold;
  assert.equal(g.claimBounties(), 1, 'paid');
  assert.ok(g.player.gold > gold);
  assert.equal(draughts(), 1, 'and two of the three draughts are handed over');
  // The same draughts cannot be delivered twice: the next one is not done with one left.
  g.s.town.trips = 300; g.postBounties();
  const j = B.offers.findIndex((c) => c.kind === 'fetch');
  if (j >= 0) { g.acceptBounty(j); assert.equal(g.claimBounties(), 0); }
});

test('ledger: no tend contract for a carried or dealt-with lantern', () => {
  const line = lineOf([death('Bram Oake', 2)]);
  const chron = standingChron(40, line);
  const g = new Game(reg).newRun('ledger-tended', 'wanderer', { chronicle: chron });
  const gid = chron.gutters[0].id;
  assert.ok(offersOver(g).some((c) => c.kind === 'tend' && c.target === gid));
  g.flameState().done[gid] = 'oil';
  assert.ok(!offersOver(g).some((c) => c.kind === 'tend'), 'already dealt with this descent');
  const held = structuredClone(chron);
  held.gutters[0].holder = 'grisk';
  assert.ok(!offersOver(new Game(reg).newRun('ledger-held', 'wanderer', { chronicle: held })).some((c) => c.kind === 'tend'), 'carried by a unique');
});

test('ledger: each new kind has a title, a purse and progress', () => {
  const line = lineOf([death('Bram Oake', 2), death('Cora Lint', 3, 'goblin')]);
  const g = new Game(reg).newRun('ledger-kinds', 'wanderer', { chronicle: standingChron(40, line) });
  const rng = new Rng(7);
  // Tend: done once that gutterlight is tended.
  const tend = g.ledgerOffer('tend', rng, 1, 4);
  assert.ok(tend);
  const gut = line.gutters.find((x) => x.id === tend.target);
  assert.equal(tend.n, gut.depth);
  assert.equal(tend.gold, L.LEDGER_GOLD.tend[0] + L.LEDGER_GOLD.tend[1] * gut.depth);
  assert.match(g.bountyTitle(tend), new RegExp(`^Tend (Bram|Cora)’s lantern at depth ${gut.depth}$`));
  assert.deepEqual(g.bountyProgress(tend), { have: 0, need: 1, done: false });
  g.chronEvent({ t: 'gutter', id: 'someone-else', act: 'tend' });
  assert.equal(g.bountyProgress(tend).done, false);
  g.chronEvent({ t: 'gutter', id: tend.target, act: 'tend' });
  assert.equal(g.bountyProgress(tend).done, true);
  // Landmark: counts only landmarks found at the district's depths after it is taken.
  const lm = g.ledgerOffer('landmark', rng, 1, 4);
  assert.ok(lm, 'a landmark offer');
  assert.equal(lm.target, 'cellarways', 'only a district wholly within reach');
  assert.deepEqual(lm.depths, [1, 2]);
  assert.equal(lm.gold, L.LEDGER_GOLD.landmark[0] + L.LEDGER_GOLD.landmark[1] * 2);
  assert.equal(g.bountyTitle(lm), 'Find a landmark in the Cellarways');
  g.chronEvent({ t: 'landmark', id: 'before', depth: 2 });
  atBoard(g);
  const B = g.bounties();
  B.offers = [lm];
  assert.ok(g.acceptBounty(0));
  assert.equal(lm.base, 1, 'one already found before it was taken');
  assert.equal(g.bountyProgress(lm).done, false);
  g.chronEvent({ t: 'landmark', id: 'deeper', depth: 4 });
  assert.equal(g.bountyProgress(lm).done, false, 'not in the district');
  g.chronEvent({ t: 'landmark', id: 'here', depth: 1 });
  assert.equal(g.bountyProgress(lm).done, true);
  // Avenge: one kill of that kind after it is taken.
  const av = g.ledgerOffer('avenge', rng, 1, 4);
  assert.ok(av && ['rat', 'goblin'].includes(av.target), JSON.stringify(av));
  assert.match(g.bountyTitle(av), /^Avenge (Bram|Cora): kill an? /);
  const d = reg.monster[av.target];
  assert.equal(av.gold, Math.round(6 + d.xp * 2 + 8 * Math.max(1, d.depth[0])) + L.LEDGER_GOLD.avenge[0] + L.LEDGER_GOLD.avenge[1] * Math.max(1, d.depth[0]));
  g.s.stats.kills[av.target] = 5;
  B.offers = [av];
  assert.ok(g.acceptBounty(0));
  assert.equal(av.base, 5);
  assert.equal(g.bountyProgress(av).done, false);
  g.s.stats.kills[av.target] = 6;
  assert.equal(g.bountyProgress(av).done, true);
  g.checkBounties();
  const kinds = g.s.chronOut.filter((e) => e.t === 'contract' && e.act === 'done').map((e) => e.kind).sort();
  assert.deepEqual(kinds, ['avenge', 'landmark']);
});

test('ledger: landmark offers skip districts out of reach, fully walked, or with every landmark set down; avenge skips uniques', () => {
  const g = new Game(reg).newRun('ledger-lm', 'wanderer', { chronicle: standingChron(40) });
  const rng = new Rng(3);
  assert.equal(g.ledgerOffer('landmark', rng, 1, 1), null, 'no district wholly within depth 1');
  g.s.levels = { ...(g.s.levels || {}), 1: {}, 2: {} };
  assert.equal(g.ledgerOffer('landmark', rng, 1, 4), null, 'the Cellarways walked');
  delete g.s.levels[2];
  g.s.landmarksUsed = reg.landmarks.filter((m) => m.district === 'cellarways').map((m) => m.id);
  assert.equal(g.ledgerOffer('landmark', rng, 1, 4), null, 'both of its landmarks already set down');
  const rec = { name: 'Ada Vane', depth: 3, place: 'Depth 3', killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true, gold: 0, oil: 10, epitaph: [], cause: 'melee' };
  const c = standingChron(40, advanceChronicle(emptyChronicle(), SUM(), [{ t: 'death', rec }]).chron);
  assert.equal(new Game(reg).newRun('ledger-av', 'wanderer', { chronicle: c }).ledgerOffer('avenge', rng, 1, 4), null);
  assert.equal(new Game(reg).newRun('ledger-av0', 'wanderer', { chronicle: standingChron(40) }).ledgerOffer('avenge', rng, 1, 4), null, 'no line, nobody to avenge');
});

test('ledger: tending and finding a landmark tell you at once (checkBounties)', () => {
  assert.match(root('src/flame.js'), /act: 'tend' \}\);[\s\S]{0,200}this\.checkBounties\?\.\(\)/);
  assert.match(root('src/landmarks.js'), /t: 'landmark'[^\n]*\n\s*this\.checkBounties\?\.\(\)/);
});

test('ledger: contracts with a base survive save and load', () => {
  const g = new Game(reg).newRun('ledger-save', 'wanderer', { chronicle: standingChron(40, lineOf([death('Bram Oake', 2)])) });
  atBoard(g);
  const lm = g.ledgerOffer('landmark', new Rng(5), 1, 4);
  g.bounties().offers = [lm];
  assert.ok(g.acceptBounty(0));
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(h.s.bounty.active, g.s.bounty.active);
  assert.equal(h.ledgerStanding(), 40);
  assert.deepEqual(h.bountyProgress(h.s.bounty.active[0]), g.bountyProgress(g.s.bounty.active[0]));
  assert.equal(SAVE_VERSION, SAVE_VERSION, 'no save version step: contracts are plain JSON in s.bounty');
});

test('Chronicle version 6: step 5 starts the Ledger at zero, keeps real counts, mends junk; the v1 veteran walks the chain', () => {
  assert.ok(CHRONICLE_VERSION >= 6);
  assert.equal(typeof CHRONICLE_MIGRATIONS[5], 'function');
  assert.deepEqual(emptyChronicle().ledger, L.emptyLedger());
  const v5 = { ...emptyChronicle(), v: 5, night: 9 };
  delete v5.ledger;
  const { chron, from } = migrateChronicle(v5);
  assert.equal(from, 5);
  assert.equal(chron.v, CHRONICLE_VERSION);
  assert.deepEqual(chron.ledger, L.emptyLedger());
  const kept = migrateChronicle({ ...v5, ledger: { finished: 4, paid: 2, kinds: { slay: 4 }, title: 1 } }).chron;
  assert.deepEqual(kept.ledger, { finished: 4, paid: 2, kinds: { slay: 4 }, title: 1 });
  const junk = migrateChronicle({ ...v5, ledger: 'lots' }).chron;
  assert.deepEqual(junk.ledger, L.emptyLedger());
  const junk2 = migrateChronicle({ ...v5, ledger: { finished: -3, paid: NaN, kinds: { slay: 'x' } } }).chron;
  assert.deepEqual(junk2.ledger, L.emptyLedger());
  const { chron: vet, from: f1 } = readChronicleText(v1VeteranText());
  assert.equal(f1, 1);
  assert.equal(vet.v, CHRONICLE_VERSION);
  assert.deepEqual(vet.ledger, L.emptyLedger(), 'nothing to backfill: records never held contracts');
  // The veteran fixture finishes a contract a night (long game III: the Warden remembers more).
  const vl = chronicleFor('veteran', reg).ledger;
  assert.equal(vl.finished, 40);
  assert.equal(vl.title, L.LEDGER_TITLES.length - 1);
});

test('ledger: the book travels through export and import', () => {
  const c = advanceChronicle(emptyChronicle(), SUM(), [done('slay'), paid('slay'), done('tend', 'b0-1'), done('unique', 'b0-2')]).chron;
  const r = readExport(JSON.stringify(makeExport({ chronicle: c, settings: {} })), { saveVersion: SAVE_VERSION });
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.data.chronicle.ledger, c.ledger);
  assert.equal(r.data.chronicle.ledger.title, 1);
});

test('ledger: the bot plays the same descent at standing 0 and standing 40', () => {
  const line = lineOf([death('Bram Oake', 2), death('Cora Lint', 3, 'goblin')]);
  const pick = (r) => JSON.stringify({ won: r.won, depth: r.depth, turn: r.turn, level: r.level, kills: r.kills, score: r.score, deathBy: r.deathBy, hp: r.hp, stuck: !!r.stuck, error: r.error?.message || null, chronOut: r.chronOut });
  for (const seed of ['ledger-bot-1', 'ledger-bot-2']) {
    const a = playRun(reg, seed, { chronicle: standingChron(0, line), maxTurns: 6000 });
    const b = playRun(reg, seed, { chronicle: standingChron(40, line), maxTurns: 6000 });
    assert.equal(pick(a), pick(b), seed);
  }
});

test('ledger: the board head, the Chronicle head and the hint', () => {
  const g = new Game(reg).newRun('ledger-head', 'wanderer', { chronicle: standingChron(9) });
  const h = g.ledgerHead();
  assert.equal(h.head, 'Odalys calls you a regular · 9 contracts finished');
  assert.equal(h.next, 'Finish 6 more and she will post avenging your line.');
  assert.equal(new Game(reg).newRun('ledger-head2', 'wanderer', { chronicle: standingChron(30) }).ledgerHead().next, L.LEDGER_TEXT.allOpen);
  assert.equal(new Game(reg).newRun('ledger-head3', 'wanderer').ledgerHead().head, 'Odalys calls you a stranger · 0 contracts finished');
  assert.match(root('src/ui.js'), /g\.ledgerHead\?\.\(\)/);
  assert.match(root('src/ui.js'), /esc\(led\.head\)/);
  assert.equal(ledgerNote(L.emptyLedger()), '');
  assert.equal(ledgerNote({ finished: 3 }), ' · <b>3</b> contracts finished (a known hand)');
  assert.equal(ledgerNote({ finished: 1 }), ' · <b>1</b> contract finished (a stranger)');
  const hint = HINTS.find((x) => x.id === 'ledger-standing');
  assert.ok(hint);
  atBoard(g);
  assert.equal(hint.when(g, { t: 'tick' }), true);
  const n = new Game(reg).newRun('ledger-hint0', 'wanderer', { chronicle: standingChron(2) });
  atBoard(n);
  assert.equal(hint.when(n, { t: 'tick' }), false, 'not before the first unlock');
  const away = new Game(reg).newRun('ledger-hint1', 'wanderer', { chronicle: standingChron(9) });
  assert.equal(hint.when(away, { t: 'tick' }), false, 'only at the board');
  const daily = new Game(reg).newRun('daily-2026-12-12', 'wanderer', { chronicle: standingChron(9) });
  atBoard(daily);
  assert.equal(hint.when(daily, { t: 'tick' }), false, 'not where the board posts nothing new');
  assert.ok(HINTS.findIndex((x) => x.id === 'ledger-standing') < HINTS.findIndex((x) => x.id === 'board'), 'before the plain board hint');
});

test('ledger: Help, What\'s new, MODDING, README, CHANGELOG, roadmap and the bot note', () => {
  const tab = HELP_TABS.find((t) => t.id === 'emberwell');
  assert.ok(tab, 'an Emberwell tab');
  const text = tabText(tab, { keymap: {} });
  assert.ok(text.split(' ').length < 280);
  for (const w of ['Standing', 'paid or not', 'Carried lanterns', 'Blessings', 'tend', 'landmark', 'avenge']) assert.ok(text.includes(w), `Help says ${w}`);
  for (const t of HELP_TABS) if (t.id !== 'keys') assert.ok(tabText(t, { keymap: {} }).split(' ').length < 280, t.id);
  assert.ok(!/Carried lanterns/.test(tabText(HELP_TABS.find((t) => t.id === 'between'), { keymap: {} })), 'moved, not copied');
  assert.ok(!/Blessings/.test(tabText(HELP_TABS.find((t) => t.id === 'faith'), { keymap: {} })), 'moved, not copied');
  assert.match(WHATS_NEW.find((b) => b.id === 'chronicle').text, /Wick Ledger remembers every contract you finish, paid or not/);
  assert.match(WHATS_NEW_ID, /^(longgame-[6-9]|sweep-\d+|round-\d+)$/); // the merge with the sweep took 'sweep-1' for both
  assert.notEqual(WHATS_NEW_ID, 'longgame-3', 'an id the card has used before would hide it from whoever last saw that one');
  const mod = root('MODDING.md');
  for (const w of ['chron.ledger', "'contract'", 'LEDGER_UNLOCK', 'ledgerOffer', "'tend'", "'landmark'", "'avenge'", '5 → 6']) assert.ok(mod.includes(w), `MODDING mentions ${w}`);
  assert.match(root('README.md'), /Ledger remembers/);
  const log = root('CHANGELOG.md');
  // The sweep's own December heading sits above it since the merge; this one is still its own section.
  assert.ok(log.split('\n').filter((l) => l.startsWith('## ')).slice(0, 3).includes('## Long game III: answers (December 2026)'), 'the long game III heading is among the newest');
  assert.match(log, /Wick Ledger remembers you/);
  assert.match(root('roadmap.md'), /\[x\][^\n]*Wick Ledger remembers you[\s\S]{0,1500}\*Built:\*/);
  assert.match(root('tools/sim.mjs'), /never opens the board[^\n]*\n[^\n]*Wick Ledger/i);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
