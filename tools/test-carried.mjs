#!/usr/bin/env node
// Carried lanterns (roadmap group 8): a unique that has taken lanterns keeps a
// lifetime tally in the Chronicle (chron.flags.carried) and earns a title,
// shown in its tooltip and on the Line of the Flame; bringing a carried lantern
// home is a standing grudge contract on the Wick Ledger. No stat changes.
// Run with: node tools/test-carried.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { advanceChronicle, emptyChronicle } from '../src/chronicle.js';
import { carriedTally, carriedEntry, carriedTitle, registerTaken } from '../src/carried.js';
import * as K from '../src/data/carried.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { makeExport, readExport } from '../src/transfer.js';
import { veteranChronicle } from './chronicle-fixtures.mjs';
import { makeRegistry, playRun } from './sim.mjs';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A death by a unique (it takes the lantern) or by anything else.
const REC = (o = {}) => ({ name: 'Ada Vane', depth: 4, place: 'Depth 4', killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true, gold: 10, oil: 10, epitaph: [], cause: 'melee', ...o });
function night(c, rec) {
  const r = advanceChronicle(c, { name: rec.name, won: false, depth: rec.depth, deepest: rec.depth, date: 0 }, [{ t: 'death', rec }]);
  return r;
}
function takes(n, o = {}, c = emptyChronicle()) {
  const lines = [];
  for (let k = 1; k <= n; k++) { const r = night(c, REC({ name: `Del${k} Vane`, ...o })); c = r.chron; lines.push(...r.changes.flat()); }
  return { chron: c, lines };
}
const atBoard = (g) => { const b = g.level.shops.find((s) => s.id === 'board'); g.player.x = b.x; g.player.y = b.y; assert.ok(g.interact()); assert.equal(g.s.shop, 'board'); };
// Go down, meet the unique that carries the lantern, kill it.
function killCarrier(g, depth = 3) {
  g.enterLevel(depth, { arrive: 'down' });
  g.s.monsters = [];
  const at = g.freeNear(g.player.x, g.player.y, 3);
  const m = g.spawn('grisk', at.x, at.y, {});
  g.flameArrive({ revisit: true });
  assert.ok(m.grudge, 'it carries the lantern');
  g.damage(m, 9999, 'melee', g.player);
  return m;
}

test('carried: titles by lanterns taken, the highest reached', () => {
  assert.equal(carriedTitle(0), null);
  for (const t of K.CARRIED_TITLES) {
    assert.equal(carriedTitle(t.at).title, t.title);
    if (t.at > 1) assert.notEqual(carriedTitle(t.at - 1).title, t.title);
  }
  assert.equal(carriedTitle(999).title, K.CARRIED_TITLES.at(-1).title);
  const ats = K.CARRIED_TITLES.map((t) => t.at);
  assert.deepEqual(ats, ats.slice().sort((a, b) => a - b), 'in order');
  assert.equal(ats[0], 1, 'the first lantern earns the first title');
});

test('carried: the tally counts lanterns taken by uniques below, names and nights; each title told once on the Night card', () => {
  const { chron: c, lines } = takes(12);
  const e = carriedEntry(c, 'grisk');
  assert.equal(e.taken, 12);
  assert.equal(e.home, 0);
  assert.equal(e.name, 'Grisk Lampjaw');
  assert.equal(e.first, 1); assert.equal(e.last, 12);
  assert.equal(e.names.length, K.CARRIED_NAMES, 'names capped');
  assert.equal(e.names.at(-1), 'Del12 Vane'); assert.equal(e.names[0], `Del${12 - K.CARRIED_NAMES + 1} Vane`, 'the oldest drop first');
  assert.equal(e.title, K.CARRIED_TITLES.at(-1).title);
  const told = lines.filter((l) => l.startsWith('The lamplighters have a new name'));
  assert.equal(told.length, K.CARRIED_TITLES.length, 'each title once');
  assert.equal(told[0], K.CARRIED_TEXT.titled('Grisk Lampjaw', K.CARRIED_TITLES[0].title, 1));
  // Not counted: an ordinary killer, a unique in Emberwell (no lantern taken), junk.
  let d = takes(1, { killer: 'ogre', killerName: 'deep ogre', killerUnique: false }).chron;
  assert.deepEqual(carriedTally(d), []);
  d = takes(1, { depth: 0 }).chron;
  assert.deepEqual(carriedTally(d), []);
  const j = emptyChronicle();
  assert.equal(registerTaken(j, null), null);
  assert.equal(registerTaken(j, REC({ killer: 42 })), null);
  j.flags.carried = { grisk: 'junk', tollan: { taken: -3 }, abbess: { taken: 2, home: 9, names: [1, 'Ena'] } };
  assert.deepEqual(carriedTally(j).map((x) => [x.id, x.taken, x.home, x.names]), [['abbess', 2, 2, ['Ena']]], 'junk skipped, home never more than taken');
  // A junk entry is replaced cleanly by the next lantern taken.
  registerTaken(j, REC(), 5);
  assert.equal(carriedEntry(j, 'grisk').taken, 1);
});

test('carried: several uniques, most lanterns first; a lantern brought home is counted', () => {
  let { chron: c } = takes(3);
  c = takes(1, { killer: 'tollan', killerName: 'Old Tollan', name: 'Pim Ash' }, c).chron;
  assert.deepEqual(carriedTally(c).map((e) => e.id), ['grisk', 'tollan']);
  const g = new Game(reg).newRun('carry-home', 'wanderer', { chronicle: takes(1).chron });
  killCarrier(g);
  const r = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut);
  assert.equal(carriedEntry(r.chron, 'grisk').home, 1);
  assert.equal(carriedEntry(r.chron, 'grisk').taken, 1, 'bringing it home takes nothing off the tally');
});

test('carried: a titled unique says so in its tooltip; no stat change; untitled and other monsters have no section', () => {
  const c = takes(3).chron;
  const off = new Game(reg).newRun('carry-tip', 'wanderer', { chronicle: c, memories: false });
  off.enterLevel(3, { arrive: 'down' });
  off.s.monsters = [];
  const at = off.freeNear(off.player.x, off.player.y, 3);
  const m = off.spawn('grisk', at.x, at.y, {});
  off.flameArrive({ revisit: true });
  const sec = off.describeMonster(m).sections.find((x) => x.id === 'carried');
  assert.equal(sec.title, K.CARRIED_TITLES[1].title);
  assert.match(sec.text, /taken 3 lanterns from your line \(Del1, Del2, Del3\)/);
  assert.match(sec.text, /no stronger/);
  // No stat change: the same unique from a fresh Chronicle has the same numbers.
  const fresh = new Game(reg).newRun('carry-tip', 'wanderer', { memories: false });
  fresh.enterLevel(3, { arrive: 'down' });
  fresh.s.monsters = [];
  const m2 = fresh.spawn('grisk', at.x, at.y, {});
  assert.deepEqual([m2.maxHp, m2.hp], [m.maxHp, m.hp]);
  assert.equal(fresh.describeMonster(m2).sections.find((x) => x.id === 'carried'), undefined);
  assert.deepEqual(fresh.mdef(m2), off.mdef(m));
  const o = fresh.spawn('rat', fresh.freeNear(at.x, at.y, 3).x, fresh.freeNear(at.x, at.y, 3).y, {});
  assert.equal(off.describeMonster(o).sections.find((x) => x.id === 'carried'), undefined);
});

test('carried: the standing grudge contract is always held, takes no place, pays once at the board', () => {
  const c = takes(1, { depth: 5 }).chron;
  const g = new Game(reg).newRun('carry-board', 'wanderer', { chronicle: c });
  const st = g.standingBounties();
  assert.equal(st.length, 1);
  assert.equal(st[0].gold, K.GRUDGE_GOLD + 5 * K.GRUDGE_GOLD_DEPTH);
  assert.equal(g.bountyTitle(st[0]), "Bring Del1 Vane's lantern home from Grisk Lampjaw");
  assert.deepEqual(g.bountyProgress(st[0]), { have: 0, need: 1, done: false });
  atBoard(g);
  const B = g.bounties();
  assert.ok(!B.offers.some((o) => o.kind === 'grudge') && !B.active.some((o) => o.kind === 'grudge'), 'never among offers or held contracts');
  assert.ok(g.acceptBounty(0) && g.acceptBounty(0), 'both places still free');
  assert.equal(g.claimBounties(), 0, 'nothing done yet');
  g.leaveShop();
  killCarrier(g);
  assert.ok(g.s.log.some((l) => l.text.startsWith("Contract fulfilled: Bring Del1 Vane's lantern home")), 'told when it is done');
  const told = g.s.log.filter((l) => l.text.startsWith("Contract fulfilled: Bring Del1")).length;
  g.checkBounties();
  assert.equal(g.s.log.filter((l) => l.text.startsWith("Contract fulfilled: Bring Del1")).length, told, 'told once');
  g.enterLevel(0, { arrive: 'recall' });
  atBoard(g);
  const gold = g.player.gold;
  assert.ok(g.claimBounties() >= 1);
  assert.ok(g.player.gold >= gold + st[0].gold);
  assert.deepEqual(g.standingBounties(), [], 'paid once, then gone');
  assert.equal(g.claimBounties(), 0);
});

test('carried: no standing contract without the memory (memories off, daily, a settled grudge, or a fresh line)', () => {
  const c = takes(1).chron;
  assert.deepEqual(new Game(reg).newRun('carry-off', 'wanderer', { chronicle: c, memories: false }).standingBounties(), []);
  assert.deepEqual(new Game(reg).newRun('daily-2026-12-11', 'wanderer', { chronicle: c }).standingBounties(), []);
  assert.deepEqual(new Game(reg).newRun('carry-new', 'wanderer').standingBounties(), []);
  const g = new Game(reg).newRun('carry-settle', 'wanderer', { chronicle: c });
  killCarrier(g);
  const after = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut).chron;
  assert.deepEqual(new Game(reg).newRun('carry-next', 'wanderer', { chronicle: after }).standingBounties(), [], 'the lantern is home');
});

test('carried: the contract and its payment survive save and load (no new per-level state)', () => {
  const g = new Game(reg).newRun('carry-save', 'wanderer', { chronicle: takes(1).chron });
  killCarrier(g);
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(h.bountyProgress(h.standingBounties()[0]).done, true, 'still done after a load');
  h.enterLevel(0, { arrive: 'recall' });
  atBoard(h);
  assert.ok(h.claimBounties() >= 1);
  const k = new Game(reg, JSON.parse(JSON.stringify(h.toJSON())));
  assert.deepEqual(k.standingBounties(), [], 'paid stays paid');
  assert.deepEqual(k.s.bounty.grudgePaid, h.s.bounty.grudgePaid);
});

test('carried: the tally travels through export and import; old Chronicles and the veteran have none', () => {
  const c = takes(4).chron;
  const r = readExport(JSON.stringify(makeExport({ chronicle: c, settings: {} })), { saveVersion: SAVE_VERSION });
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.data.chronicle.flags.carried, c.flags.carried);
  assert.deepEqual(carriedTally(r.data.chronicle), carriedTally(c));
  assert.deepEqual(carriedTally(emptyChronicle()), []);
  const v = veteranChronicle(reg);
  assert.ok(Array.isArray(carriedTally(v)));
});

test('carried: the Line of the Flame lists the lantern-takers, escaped', () => {
  const src = root('src/ui-chronicle.js');
  assert.match(src, /takersHtml\(c\)/);
  const row = K.CARRIED_TEXT.lineRow('Grisk Lampjaw', 'Lantern-thief', 2, 1);
  assert.equal(row, 'Grisk Lampjaw, Lantern-thief: 2 lanterns taken, 1 brought home.');
  assert.match(src, /esc\(CARRIED_TEXT\.lineRow/);
});

test('carried: a whole bot run from a Chronicle with a carried lantern finishes', () => {
  const r = playRun(reg, 'carry-play', { chronicle: takes(3).chron, calling: 'wanderer' });
  assert.ok(!r.stuck && !r.error, r.stuck?.reason || r.error?.message);
});

test('carried: hint, Help, What\'s new, MODDING and CHANGELOG', () => {
  const h = HINTS.find((x) => x.id === 'grudge-contract');
  const g = new Game(reg).newRun('carry-hint', 'wanderer', { chronicle: takes(1).chron });
  atBoard(g);
  assert.equal(h.when(g, { t: 'tick' }), true);
  const n = new Game(reg).newRun('carry-hint0', 'wanderer');
  atBoard(n);
  assert.equal(h.when(n, { t: 'tick' }), false);
  assert.ok(HELP_TABS.some((t) => /Carried lanterns/.test(String(t.html?.({ keymap: {} }) ?? t.text ?? ''))) || /Carried lanterns/.test(root('src/ui-help.js')));
  assert.match(WHATS_NEW.find((b) => b.id === 'chronicle').text, /earns a title/);
  assert.match(WHATS_NEW_ID, /^(longgame|chapel|knowledge|access|sweep|round)-\d+$/);
  assert.notEqual(WHATS_NEW_ID, 'longgame-2');
  const mod = root('MODDING.md');
  for (const w of ['flags.carried', 'CARRIED_TITLES', 'standingBounties', "'grudge'", 'grudgePaid']) assert.ok(mod.includes(w), `MODDING mentions ${w}`);
  assert.match(root('CHANGELOG.md'), /[Cc]arried lanterns/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
