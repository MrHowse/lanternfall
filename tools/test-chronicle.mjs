#!/usr/bin/env node
// Tests for the Chronicle (src/chronicle.js), the Line of the Flame and
// gutterlights (src/flame.js, src/data/memories.js, src/packs/flame.js).
// Run with: node tools/test-chronicle.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { addSection, getSection, sectionsHtml } from '../src/tooltip.js';
import { emptyChronicle, advanceChronicle, registerChronicleReducer, normaliseChronicle, LINE_MAX, GUTTERS_MAX, readChronicleText, CHRONICLE_KEY, CHRONICLE_BACKUP_KEY, backupChronicleText, chronicleBackupKey, CHRONICLE_BACKUPS_MAX, unreadableNote, descentRates, DESCENTS_LAST, CHRONICLE_VERSION, CHRONICLE_MIGRATIONS, migrateChronicle, chronicleVersion, FAITH_TOTAL_KEYS } from '../src/chronicle.js';
import { makeExport, readExport } from '../src/transfer.js';
import { masteryFromRecords } from '../src/data/mastery.js';
import { v1VeteranText, chronicleFor } from './chronicle-fixtures.mjs';
import { installChronicleUi } from '../src/ui-chronicle.js';
import { MEMORIES, memoryFor, memoriesFor, aName, theName, FALL_WINDOW } from '../src/data/memories.js';
import { TEND_OIL, GUTTER_MIN_OIL } from '../src/flame.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { makeRegistry, Bot, botBuild } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A death record as the engine writes it.
const REC = (over = {}) => ({
  name: 'Brannoc Peat', ancestry: 'mirefolk', calling: 'sellsword', depth: 7, place: 'Lower Brineway', killer: 'ogre', killerName: 'deep ogre',
  killerUnique: false, killerSnuffs: false, cause: 'melee', deathBy: 'deep ogre', turn: 4000, gold: 120, oil: 80, level: 7,
  heirloom: { item: { type: 'mace', qty: 1, ench: 0, heir: 1, heirOf: 'Brannoc Peat' }, label: 'mace' }, night: 1, epitaph: ['The mourning veil sings.', 'You feel dizzy.'], ...over,
});
const SUM = (over = {}) => ({ name: 'Brannoc Peat', kills: 10, gold: 200, deepest: 7, potions: 2, scrolls: 1, turn: 4000, won: false, score: 900, deathBy: 'deep ogre', date: 1, ...over });
const death = (rec) => ({ t: 'death', rec });

// Play the bot for a number of turns; returns a trace of the run.
function botTrace(seed, opts, turns = 300) {
  const g = new Game(reg);
  g.newRun(seed, botBuild(reg, seed, { calling: 'wanderer' }), opts);
  const bot = new Bot(g);
  const trace = [];
  for (let i = 0; i < turns * 6 && g.s.turn < turns && !g.s.over; i++) {
    bot.step();
    trace.push(`${g.s.turn}:${g.s.depth}:${g.player.x},${g.player.y}:${g.player.hp}:${Math.round(g.player.oil)}`);
  }
  return { g, trace: trace.join('|'), rng: g.rng.s };
}

// Depth 1 with nothing on it, a gutterlight next to the player. Returns { g, gl }.
function gutterGame(over = {}) {
  const c0 = advanceChronicle(emptyChronicle(), SUM(), [death(REC({ depth: 1, place: 'Cellar Row', ...over }))]).chron;
  const g = new Game(reg).newRun('gutter-test', 'wanderer', { chronicle: c0 });
  g.enterLevel(1);
  g.s.monsters = []; g.s.wanderers = 1e9;
  const gl = g.level.gutters[0];
  assert.ok(gl, 'a gutterlight was placed on depth 1');
  return { g, gl, c0 };
}
const stepOn = (g, gl) => {
  const spot = g.freeNear(gl.x, gl.y, 1);
  g.player.x = spot.x; g.player.y = spot.y; g.afterMove();
  g.move(gl.x - spot.x, gl.y - spot.y);
};

test('chronicle: empty chronicle has the reserved keys and survives a JSON round trip', () => {
  const c = emptyChronicle();
  for (const k of ['v', 'night', 'totals', 'records', 'line', 'gutters', 'lore', 'codex', 'wardenMemory', 'hints', 'flags', 'mods', 'legends', 'monsters', 'ledger', 'wardenTier', 'callings', 'keptLamps']) assert.ok(k in c, k);
  const { chron } = advanceChronicle(c, SUM(), [death(REC())]);
  const back = normaliseChronicle(JSON.parse(JSON.stringify(chron)));
  assert.deepEqual(back, chron);
  assert.deepEqual(normaliseChronicle(null), emptyChronicle());
  assert.equal(normaliseChronicle({ night: 3 }).totals.runs, 0);
});

test('chronicle versions: a real version number, and a chain with a step for every older version', () => {
  assert.ok(Number.isInteger(CHRONICLE_VERSION) && CHRONICLE_VERSION >= 1);
  assert.equal(emptyChronicle().v, CHRONICLE_VERSION);
  for (let v = 1; v < CHRONICLE_VERSION; v++) assert.equal(typeof CHRONICLE_MIGRATIONS[v], 'function', `a step from ${v}`);
  assert.equal(chronicleVersion({}), 1, 'no v: from before versioning');
  assert.equal(chronicleVersion({ v: 'x' }), 1);
  assert.equal(chronicleVersion({ v: 3 }), 3);
  // A Chronicle from a newer game keeps its version and everything in it.
  const future = { ...emptyChronicle(), v: CHRONICLE_VERSION + 4, night: 7, starfall: { kept: true } };
  const { chron, from } = migrateChronicle(future);
  assert.equal(from, CHRONICLE_VERSION + 4);
  assert.equal(chron.v, CHRONICLE_VERSION + 4, 'never lowered');
  assert.deepEqual(chron.starfall, { kept: true });
  // The input is never changed.
  const v1 = { v: 1, night: 2, totals: { runs: 2 } };
  const snap = structuredClone(v1);
  migrateChronicle(v1);
  assert.deepEqual(v1, snap);
  assert.equal(readChronicleText(JSON.stringify(v1)).from, 1);
});

test('chronicle v3 (Magic and the Chapel): a v2 Chronicle gains votives, spells, prayers and devotion at 0; a run tallies them; export and import keep them', () => {
  assert.ok(CHRONICLE_VERSION >= 3);
  for (const k of FAITH_TOTAL_KEYS) assert.equal(emptyChronicle().totals[k], 0, k);
  // A version-2 Chronicle (as the game wrote it before this group), with a stray hand-edited value.
  const v2 = { ...emptyChronicle(), v: 2, night: 5 };
  v2.totals = { runs: 5, kills: 40, deepest: 6, wins: 0, gold: 300, potions: 4, scrolls: 2, turns: 9000, lampsLit: 3, prayers: 'lots' };
  const { chron, from } = migrateChronicle(v2);
  assert.equal(from, 2);
  assert.equal(chron.v, CHRONICLE_VERSION);
  for (const k of FAITH_TOTAL_KEYS) assert.equal(chron.totals[k], 0, `${k} filled in`);
  assert.equal(chron.totals.lampsLit, 3, 'old totals kept');
  assert.equal(chron.totals.kills, 40);
  // A run's tally adds up: the Votary unlocks at 6 wayside candles.
  const a = advanceChronicle(chron, SUM({ tally: { votives: 4, spells: 0, prayers: 7, devotion: 15 } }), []).chron;
  const b = advanceChronicle(a, SUM({ tally: { votives: 2, spells: 3, prayers: 0, devotion: 4 } }), []).chron;
  assert.deepEqual(FAITH_TOTAL_KEYS.map((k) => b.totals[k]), [6, 3, 7, 19]);
  assert.ok(b.totals.votives >= reg.calling.votary.unlock.n, 'the Votary is open');
  // Export and import round-trip the new totals unchanged.
  const text = JSON.stringify(makeExport({ chronicle: b, settings: {} }));
  const back = readExport(text, { saveVersion: 11 });
  assert.ok(back.ok, back.error);
  assert.equal(back.data.chronicleFrom, CHRONICLE_VERSION);
  assert.deepEqual(back.data.chronicle.totals, b.totals);
  // A v2 Chronicle inside an export is migrated on import.
  const old = readExport(JSON.stringify(makeExport({ chronicle: v2, settings: {} })), { saveVersion: 11 });
  assert.ok(old.ok);
  assert.equal(old.data.chronicleFrom, 2);
  for (const k of FAITH_TOTAL_KEYS) assert.equal(old.data.chronicle.totals[k], 0);
  // A real run's summary carries the tally (src/faith.js faithTally).
  const g = new Game(reg).newRun('tally', 'wanderer');
  assert.deepEqual(g.summary().tally, { votives: 0, spells: 0, prayers: 0, devotion: 0 });
});

test('chronicle versions: the frozen v1 veteran loads unchanged in meaning', () => {
  const text = v1VeteranText();
  const raw = JSON.parse(text);
  assert.equal(raw.v, 1, 'the fixture is a version-1 Chronicle');
  assert.equal(raw.night, 40);
  const { chron, unreadable, from } = readChronicleText(text);
  assert.ok(!unreadable);
  assert.equal(from, 1);
  assert.equal(chron.v, CHRONICLE_VERSION);
  // Every key the v1 Chronicle held means the same now: totals (what unlocks
  // callings and ancestries), records, the line, gutters, lore, codex, the
  // Warden's memory, hints, flags and mods.
  for (const k of Object.keys(raw)) if (k !== 'v' && k !== 'totals') assert.deepEqual(chron[k], raw[k], k);
  // Totals: every v1 count as it was, and Magic and the Chapel's (v3) at 0.
  for (const [k, v] of Object.entries(raw.totals)) assert.equal(chron.totals[k], v, `totals.${k}`);
  for (const k of FAITH_TOTAL_KEYS) assert.equal(chron.totals[k], 0, `totals.${k} starts at 0`);
  // The endings' totals (v5): no dawn or keeper wins in a v1 Chronicle.
  assert.equal(chron.totals.keeperWins, 0, 'totals.keeperWins starts at 0');
  assert.equal(chron.totals.dawnWins, 0, 'totals.dawnWins starts at 0');
  for (const d of reg.callings) if (d.unlock) assert.equal((chron.totals[d.unlock.stat] || 0) >= d.unlock.n, (raw.totals[d.unlock.stat] || 0) >= d.unlock.n, d.id);
  assert.deepEqual(descentRates(chron.records, chron.totals), descentRates(raw.records, raw.totals));
  // Calling mastery (group 10's step 5 -> 6): chron.callings is rebuilt from the
  // records the v1 Chronicle kept, one entry per calling it shows, deepest and
  // wins as those records say (a win counts as MASTERY_WIN_DEPTH).
  assert.ok(!('callings' in raw), 'a v1 Chronicle has no callings');
  assert.deepEqual(chron.callings, masteryFromRecords(raw.records));
  const shown = new Set(raw.records.map((r) => r.calling || r.kit || 'wanderer'));
  assert.ok(shown.size > 0, 'the v1 veteran kept records with callings');
  assert.deepEqual(new Set(Object.keys(chron.callings)), shown);
  for (const id of shown) {
    const rs = raw.records.filter((r) => (r.calling || r.kit || 'wanderer') === id);
    assert.equal(chron.callings[id].runs, rs.length, `callings.${id}.runs`);
    assert.equal(chron.callings[id].wins, rs.filter((r) => r.won).length, `callings.${id}.wins`);
    assert.ok(chron.callings[id].deepest >= Math.max(...rs.map((r) => r.deepest || 0)), `callings.${id}.deepest`);
  }
  // Kept lamps (group 10's step 5 -> 6): none in a v1 Chronicle, so none kept.
  assert.ok(!('keptLamps' in raw), 'a v1 Chronicle has no kept lamps');
  assert.deepEqual(chron.keptLamps, {});
  // Loading again changes nothing (the chain runs once), and the next night folds the same.
  assert.deepEqual(readChronicleText(JSON.stringify(chron)).chron, chron);
  assert.equal(readChronicleText(JSON.stringify(chron)).from, CHRONICLE_VERSION);
  const a = advanceChronicle(raw, SUM(), [death(REC())]), b = advanceChronicle(chron, SUM(), [death(REC())]);
  assert.deepEqual(a, b, 'advancing the stored v1 or the migrated one gives the same night');
  // The Long Night (src/longnight.js) reads its first page at any night's end: flags.longNight is new, the rest of flags is as it was.
  const { longNight, ...flagsAfter } = a.chron.flags;
  assert.deepEqual(longNight?.told?.map((e) => e.id), ['bell'], 'the Long Night turns its first page');
  for (const k of Object.keys(raw)) if (k !== 'v' && k !== 'night' && k !== 'totals' && k !== 'records' && k !== 'line' && k !== 'gutters') assert.deepEqual(k === 'flags' ? flagsAfter : a.chron[k], raw[k], `${k} after a night`);
  assert.deepEqual(chronicleFor('veteran-v1', reg), chron, 'the sim can start from it too');
  // A run started from it sees the same line of the flame.
  const g1 = new Game(reg).newRun('v1-vet', 'wanderer', { chronicle: raw });
  const g2 = new Game(reg).newRun('v1-vet', 'wanderer', { chronicle: chron });
  assert.deepEqual(g1.s.memories, g2.s.memories);
  assert.deepEqual(g1.s.chron, g2.s.chron);
});

test('chronicle: advanceChronicle is pure and deterministic, and counts totals', () => {
  const c = advanceChronicle(emptyChronicle(), SUM(), [death(REC())]).chron;
  const snap = JSON.parse(JSON.stringify(c));
  const sum = SUM({ kills: 5, won: true, deepest: 15 }), ev = [{ t: 'gutter', id: c.gutters[0].id, act: 'tend' }];
  const sumSnap = JSON.parse(JSON.stringify(sum)), evSnap = JSON.parse(JSON.stringify(ev));
  const a = advanceChronicle(c, sum, ev), b = advanceChronicle(c, sum, ev);
  assert.deepEqual(c, snap, 'input chronicle unchanged');
  assert.deepEqual(sum, sumSnap); assert.deepEqual(ev, evSnap);
  assert.deepEqual(a, b, 'same input, same output');
  assert.equal(a.chron.night, 2);
  assert.equal(a.chron.totals.runs, 2);
  assert.equal(a.chron.totals.kills, 15);
  assert.equal(a.chron.totals.wins, 1);
  assert.equal(a.chron.totals.deepest, 15);
  assert.equal(a.chron.records[0].night, 2, 'newest record first, stamped with its night');
  assert.ok(a.changes.includes('The flame is freed. A new line begins.'));
  assert.equal(a.chron.line.length, 0);
  assert.equal(a.chron.flags.freedLines, 1);
});

test('chronicle: reducers see events in order; a mod counts goblin kills in chron.mods', () => {
  registerChronicleReducer('test-goblins', (c, e) => { c.mods.test = (c.mods.test || 0) + e.n; return `Goblins: ${c.mods.test}`; });
  const r = advanceChronicle(emptyChronicle(), SUM(), [{ t: 'test-goblins', n: 2 }, { t: 'test-goblins', n: 3 }]);
  assert.equal(r.chron.mods.test, 5);
  // (A first night to depth 7 also opens the wanderer's second kit: calling mastery, tools/test-mastery.mjs.)
  assert.deepEqual(r.changes.filter((l) => !/another way to pack/.test(l)), ['Goblins: 2', 'Goblins: 5']);
  assert.equal(advanceChronicle(emptyChronicle(), SUM({ tally: { pies: 2 } }), []).chron.totals.pies, 2);
});

test('chronicle: records cap at 100, the line at 12, gutters at 6 (the oldest burns out)', () => {
  let c = emptyChronicle(), all = [];
  for (let i = 0; i < 110; i++) {
    const r = advanceChronicle(c, SUM({ name: `D${i}` }), [death(REC({ name: `D${i}`, depth: 2 + (i % 10) }))]);
    c = r.chron; all.push(...r.changes);
  }
  assert.equal(c.records.length, 100);
  assert.equal(c.line.length, LINE_MAX);
  assert.ok(c.gutters.length <= GUTTERS_MAX);
  assert.equal(c.line[0].name, 'D109');
  assert.ok(all.some((l) => /lantern has burnt down\. Sister Ama adds the name to her list\./.test(l)));
  assert.ok(c.flags.ama.length > 0);
});

test('chronicle: an untouched gutter loses a night each night and goes out at none', () => {
  let c = advanceChronicle(emptyChronicle(), SUM(), [death(REC())]).chron;
  assert.equal(c.gutters[0].nights, 4, 'a fresh gutter does not burn a night on the night it is lit');
  assert.equal(c.gutters[0].oil, Math.max(GUTTER_MIN_OIL, 80));
  for (let n = 3; n >= 1; n--) { c = advanceChronicle(c, SUM({ won: true }), []).chron; assert.equal(c.gutters[0].nights, n); }
  const r = advanceChronicle(c, SUM({ won: true }), []);
  assert.equal(r.chron.gutters.length, 0);
  assert.ok(r.changes.some((l) => l.startsWith("Brannoc Peat's lantern has burnt down")));
});

test('memories: each rule matches its sample record, in priority order', () => {
  const samples = {
    'grudge-unique': REC({ killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true }),
    hush: REC({ killer: 'hush', killerName: 'hushwraith', killerSnuffs: true }),
    dread: REC(),
    'way-down': REC({ killer: null, killerName: null, cause: 'a dart trap', depth: 6 }),
    miser: REC({ killer: null, killerName: null, cause: 'burning', depth: 2, gold: 450 }),
    mire: REC({ killer: null, killerName: null, cause: 'poison', depth: 2 }),
    fall: REC({ killer: null, killerName: null, cause: 'poison', depth: 5, fell: true }),
  };
  for (const rule of MEMORIES) {
    const s = samples[rule.id];
    assert.ok(s, `a sample for ${rule.id}`);
    assert.ok(rule.match(s), `${rule.id} matches its sample`);
    assert.equal(memoryFor(s).id, rule.id, `${rule.id} wins for its sample`);
  }
  assert.equal(memoryFor(samples.dread).name, 'Dread of the deep ogre');
  assert.equal(memoryFor(samples['way-down']).name, 'Knows the way to depth 6');
  assert.equal(memoryFor(REC({ killer: null, cause: 'a dart trap', depth: 15 })), null, 'the hall gives no way down');
  // Two deaths to the same monster give one dread; the older one falls through to the next rule.
  const ms = memoriesFor([REC(), REC({ depth: 9 })]);
  assert.deepEqual(ms.map((m) => m.id), ['dread', 'way-down']);
  // A settled grudge is no longer carried.
  assert.notEqual(memoryFor({ ...samples['grudge-unique'], avenged: true })?.id, 'grudge-unique');
});

test('memories: the three most recent deaths give memories at newRun; daily runs and no chronicle give none', () => {
  let c = emptyChronicle();
  for (const r of [REC({ killer: null, cause: 'poison', depth: 4 }), REC({ gold: 500, killer: null, cause: 'a dart trap', depth: 2 }), REC(), REC({ killer: 'hush', killerName: 'hushwraith', killerSnuffs: true })]) c = advanceChronicle(c, SUM(), [death(r)]).chron;
  const g = new Game(reg).newRun('mem-1', 'wanderer', { chronicle: c });
  assert.deepEqual(g.s.memories.map((m) => m.id), ['hush', 'dread', 'miser']);
  assert.equal(new Game(reg).newRun('daily-2026-12-08', 'wanderer', { chronicle: c }).s.memories.length, 0);
  assert.equal(new Game(reg).newRun('mem-1', 'wanderer').s.memories.length, 0);
  assert.equal(new Game(reg).newRun('mem-1', 'wanderer', { chronicle: c, memories: false }).s.memories.length, 0);
  assert.notEqual(g.s.chron, c, 'the run keeps its own copy');
});

test('determinism: same seed and chronicle give the same first 300 turns; empty chronicle = no option', () => {
  let c = emptyChronicle();
  for (const r of [REC({ depth: 1, place: 'Cellar Row' }), REC({ depth: 2, killer: null, cause: 'poison' }), REC({ depth: 5, killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true })]) c = advanceChronicle(c, SUM(), [death(r)]).chron;
  const a = botTrace('det-1', { chronicle: c }), b = botTrace('det-1', { chronicle: structuredClone(c) });
  assert.equal(a.trace, b.trace);
  assert.equal(a.rng, b.rng);
  const e = botTrace('det-2', { chronicle: emptyChronicle() }), n = botTrace('det-2', {});
  assert.equal(e.trace, n.trace);
  assert.equal(e.rng, n.rng);
});

test('death: the engine records a death with killer, place, heirloom and epitaph', () => {
  const g = new Game(reg).newRun('death-1', 'wanderer', { chronicle: emptyChronicle() });
  g.enterLevel(1);
  const at = g.freeNear(g.player.x, g.player.y, 2);
  const m = g.spawn('rat', at.x, at.y, {});
  g.msg('One.'); g.msg('Two.');
  g.damage(g.player, 999, 'melee', m);
  const ev = g.s.chronOut.find((e) => e.t === 'death');
  assert.ok(ev);
  assert.equal(ev.rec.killer, 'rat');
  assert.equal(ev.rec.depth, 1);
  assert.equal(ev.rec.night, 1);
  assert.deepEqual(ev.rec.epitaph, ['One.', 'Two.']);
  assert.ok(ev.rec.heirloom?.item, 'the best gear is handed down');
  const r = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut);
  assert.equal(r.chron.line.length, 1);
  assert.equal(r.chron.gutters[0].depth, 1);
  // a win leaves no death record
  const w = new Game(reg).newRun('death-2', 'wanderer');
  w.s.won = true; w.s.over = true;
  assert.equal(w.s.chronOut.length, 0);
});

test('heirlooms: worn by the handing down (ench -1, minimum -1), not after two hand-downs, never relics', () => {
  const g = new Game(reg).newRun('heir-1', 'wanderer');
  const p = g.player;
  const sword = g.makeItem('greatsword', { ench: 2 }); p.inv.push(sword); p.equip.weapon = sword.id; p.equip.armour = null; p.equip.charm = null;
  let h = g.heirloomOf();
  assert.equal(h.item.type, 'greatsword'); assert.equal(h.item.ench, 1); assert.equal(h.item.heir, 1);
  assert.equal(h.item.heirOf, p.name);
  sword.ench = -1; sword.heir = 1;
  h = g.heirloomOf();
  assert.equal(h.item.ench, -1); assert.equal(h.item.heir, 2);
  for (const it of p.inv) it.heir = 2;
  assert.equal(g.heirloomOf(), null, 'worn out');
  const relic = reg.items.find((d) => d.relic && d.kind === 'weapon');
  if (relic) {
    for (const it of p.inv) it.heir = 0;
    const r = g.makeItem(relic.id); p.inv.push(r); p.equip.weapon = r.id; p.equip.armour = null; p.equip.charm = null;
    assert.equal(g.heirloomOf(), null, 'relics stay where they fall');
  }
  // the heirloom's name says whose it was
  const named = g.makeItem('mace', { heirOf: 'Brannoc Peat' });
  assert.equal(g.itemName(named), "Brannoc's mace");
});

test('fixes8 items-2: a handed-down ring or charm keeps its worth: the handing down wears a plus only off a weapon or armour', () => {
  const g = new Game(reg).newRun('heir-ring', 'wanderer');
  const p = g.player;
  p.equip.weapon = null; p.equip.armour = null; p.equip.charm = null;
  const ring = g.makeItem('ring_might'); p.inv.push(ring); p.equip.ring1 = ring.id;
  const h = g.heirloomOf();
  assert.equal(h.item.type, 'ring_might');
  assert.ok(!h.item.ench, 'no false -1 on a ring');
  assert.equal(h.label, 'ring of might');
  const heir = g.makeItem(h.item.type, { ...h.item });
  assert.equal(g.itemName(heir), `${p.name.split(' ')[0]}'s ring of might`);
  assert.equal(g.itemValue(heir), g.itemValue(g.makeItem('ring_might')), 'worth a plain ring');
  p.equip.ring1 = null;
  const charm = reg.items.find((d) => d.kind === 'charm' && !d.relic);
  const c = g.makeItem(charm.id); p.inv.push(c); p.equip.charm = c.id;
  assert.ok(!g.heirloomOf().item.ench, 'nor on a charm');
  // The gutterlight's offer says it is worn only where the handing down wears it.
  const offer = (heirloom) => { const { g: gg, gl } = gutterGame({ heirloom }); gg.offerGutter(gl); return gg.s.pendingChoice.options.find((o) => o.id === 'heir').desc; };
  assert.doesNotMatch(offer(h), /worn/, 'a ring is not called worn');
  assert.match(offer(h), /^Brannoc's ring of might\. The light stays\.$/);
  assert.match(offer(REC().heirloom), /A little worn by the handing down/, 'a mace still is');
});

test('fixes8 items-4: an heirloom\'s possessive is its own article: "Bram\'s leather armour", never "a Bram\'s" or "your Bram\'s"', () => {
  const g = new Game(reg).newRun('heir-name', 'wanderer');
  const p = g.player;
  const it = g.makeItem('leather', { heirOf: 'Bram Tull', ench: -1 });
  assert.equal(g.aName(it), "Bram's leather armour -1");
  assert.equal(g.yourItem(it), "Bram's leather armour -1");
  assert.equal(g.aName(g.makeItem('leather', { heirOf: 'Anna Vell' })), "Anna's leather armour");
  assert.equal(g.aName(g.makeItem('leather')), 'a leather armour', 'a plain one keeps its article');
  p.inv.push(it);
  g.drop(it.id);
  assert.equal(g.s.log.at(-1).text, "You drop Bram's leather armour -1.");
});

test('gutters: placed with a derived stream, away from the stairs; lit, saved and loaded', () => {
  const { g, gl } = gutterGame();
  const lv = g.level;
  assert.equal(lv.tiles[idx(lv, gl.x, gl.y)], T.FLOOR);
  assert.ok(Math.max(Math.abs(gl.x - lv.start.x), Math.abs(gl.y - lv.start.y)) >= 2);
  const again = gutterGame().gl;
  assert.deepEqual([again.x, again.y], [gl.x, gl.y], 'the same seed puts it in the same place');
  const lights = g.ask('lightSources', []);
  assert.ok(lights.some((l) => l.x === gl.x && l.y === gl.y && l.r === 3 && l.kind === 'gutter'));
  assert.match(g.gutterText(gl), /^The lantern of Brannoc Peat, .*night 1\. Taken by a deep ogre\. "\.\.\.The mourning veil sings\. You feel dizzy\."$/);
  const back = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(back.level.gutters, g.level.gutters);
});

test('gutters: take the oil', () => {
  const { g, gl, c0 } = gutterGame();
  g.player.oil = 300;
  stepOn(g, gl);
  assert.equal(g.s.pendingChoice?.kind, 'gutter', 'stepping on it offers the choice');
  const i = g.s.pendingChoice.options.findIndex((o) => o.id === 'oil');
  const before = g.player.oil;
  assert.ok(g.choose(i));
  assert.equal(g.player.oil, Math.min(g.player.maxOil, before + c0.gutters[0].oil));
  assert.equal(gl.state, 'dark');
  assert.deepEqual(g.s.chronOut.at(-1), { t: 'gutter', id: gl.id, act: 'oil', oil: c0.gutters[0].oil });
  assert.equal(g.offerGutter(gl), false, 'one choice per gutter per run');
  const r = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut);
  assert.equal(r.chron.gutters.length, 0);
  assert.ok(r.changes.some((l) => /burnt the last of Brannoc's oil/.test(l)));
});

test('gutters: take the heirloom', () => {
  const { g, gl } = gutterGame();
  stepOn(g, gl);
  const i = g.s.pendingChoice.options.findIndex((o) => o.id === 'heir');
  assert.ok(i >= 0);
  const n = g.player.inv.length;
  assert.ok(g.choose(i));
  const it = g.player.inv.at(-1);
  assert.equal(g.player.inv.length, n + 1);
  assert.equal(it.type, 'mace');
  assert.equal(g.itemName(it), "Brannoc's mace");
  assert.notEqual(gl.state, 'dark', 'the light stays');
  assert.deepEqual(g.s.chronOut.at(-1), { t: 'gutter', id: gl.id, act: 'heir' });
  const r = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut);
  assert.equal(r.chron.gutters[0].heirloom, null);
  assert.equal(r.chron.gutters[0].nights, 4, 'touched tonight: it does not lose a night');
});

test('gutters: tend it (and the bot policy picks something sensible)', () => {
  const { g, gl } = gutterGame();
  g.player.oil = 600;
  stepOn(g, gl);
  const i = g.s.pendingChoice.options.findIndex((o) => o.id === 'tend');
  const before = g.player.oil;
  assert.ok(g.choose(i));
  assert.equal(g.player.oil, before - TEND_OIL);
  assert.equal(gl.state, 'tended');
  assert.deepEqual(g.s.chronOut.at(-1), { t: 'gutter', id: gl.id, act: 'tend' });
  const r = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut);
  assert.equal(r.chron.gutters[0].nights, 8);
  // the bot: low on oil takes it
  const b = gutterGame();
  b.g.player.oil = 100;
  stepOn(b.g, b.gl);
  new Bot(b.g).step();
  assert.equal(b.g.s.chronOut.at(-1).act, 'oil');
  // declining says goodbye in the gutter's own words
  const d = gutterGame();
  stepOn(d.g, d.gl);
  d.g.declineChoice();
  assert.match(d.g.s.log.at(-1).text, /You leave Brannoc's lantern burning\./);
});

test('memory effects: dread shudders, the way down leans, the miser sells high, the hush fails, falls hurt less', () => {
  let c = emptyChronicle();
  for (const r of [REC({ killer: null, cause: 'a fall', depth: 2 }), REC({ depth: 6, killer: null, cause: 'a dart trap' }), REC({ killer: 'rat', killerName: 'giant rat' })]) c = advanceChronicle(c, SUM(), [death(r)]).chron;
  const g = new Game(reg).newRun('fx-1', 'wanderer', { chronicle: c });
  assert.deepEqual(g.s.memories.map((m) => m.id), ['dread', 'way-down', 'fall']);
  g.enterLevel(1);
  assert.ok(g.s.flame.trail && g.s.flame.trail.cells.length > 0 && g.s.flame.trail.cells.length <= 6, 'the flame leans');
  assert.ok(g.s.log.some((l) => l.text === 'Your flame leans one way, as if it remembers.'));
  assert.ok(g.fx.some((e) => e.t === 'ember'));
  g.s.monsters = []; g.s.wanderers = 1e9;
  const at = g.freeNear(g.player.x, g.player.y, 3);
  g.spawn('rat', at.x, at.y, { asleep: true });
  g.wait();
  assert.ok(g.s.log.some((l) => l.text === 'Your flame shudders: something it remembers is near.'));
  assert.equal(g.player.flameShudder, g.s.turn);
  const n = g.s.log.filter((l) => l.text === 'Your flame shudders: something it remembers is near.').length;
  g.wait();
  assert.equal(g.s.log.filter((l) => l.text === 'Your flame shudders: something it remembers is near.').length, n, 'once per 20 turns');
  assert.equal(g.ask('playerDamage', 10, g.player, 'a fall', null), 5);
  assert.equal(g.ask('playerDamage', 10, g.player, 'melee', null), 10);
  // miser and hush
  let c2 = emptyChronicle();
  for (const r of [REC({ gold: 400, killer: null, cause: 'a dart trap', depth: 1 }), REC({ killer: 'hush', killerName: 'hushwraith', killerSnuffs: true })]) c2 = advanceChronicle(c2, SUM(), [death(r)]).chron;
  const h = new Game(reg).newRun('fx-2', 'wanderer', { chronicle: c2 });
  const plain = new Game(reg).newRun('fx-2', 'wanderer');
  const sword = h.makeItem('mace');
  const shop = reg.shops.find((s) => !s.stash && (s.buysAll || s.sells(reg.item.mace)));
  assert.ok(h.sellPrice(sword, shop.id) > plain.sellPrice(sword, shop.id), 'Miser’s glow pays more');
  h.enterLevel(1);
  h.s.monsters = [];
  const hp = h.freeNear(h.player.x, h.player.y, 1);
  const hush = h.spawn('hush', hp.x, hp.y, {});
  h.player.oil = 500; h.player.lanternOn = true;
  h.abilityHit(hush, 1);
  assert.equal(h.player.lanternOn, true, 'the first snuff on a depth fails');
  assert.equal(h.player.oil, 500);
  h.abilityHit(hush, 1);
  assert.equal(h.player.lanternOn, false, 'the second one works');
});

test('grudge: a unique that took a lantern carries it, is tougher, lights up, and gives it back', () => {
  const c = advanceChronicle(emptyChronicle(), SUM(), [death(REC({ killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true, depth: 3 }))]).chron;
  assert.equal(c.gutters[0].holder, 'grisk', 'the gutter goes to the unique');
  const g = new Game(reg).newRun('grudge-1', 'wanderer', { chronicle: c });
  assert.equal(g.s.memories[0].id, 'grudge-unique');
  g.enterLevel(2);
  assert.equal((g.level.gutters || []).length, 0, 'not placed on the floor');
  g.s.monsters = [];
  const at = g.freeNear(g.player.x, g.player.y, 3);
  const m = g.spawn('grisk', at.x, at.y, {});
  const base = m.maxHp;
  g.flameArrive({ revisit: true });
  assert.equal(m.maxHp, Math.round(base * 1.25));
  assert.ok(g.ask('lightSources', []).some((l) => l.x === m.x && l.y === m.y && l.r === 3));
  // Its tooltip says so, heirloom and all.
  const sec = g.describeMonster(m).sections.find((x) => x.id === 'lantern');
  assert.equal(sec?.title, 'Carries a lantern');
  assert.match(sec.text, /^Brannoc Peat's, taken when they fell\./);
  assert.match(sec.text, /Kill it to bring the lantern home, and Brannoc Peat's \w+ with it\.$/);
  assert.match(sectionsHtml(g.describeMonster(m), (t) => String(t)), /<b>Carries a lantern\.<\/b> Brannoc Peat's/);
  // An heirloom whose item type is gone (a mod removed) will not drop, so the tooltip doesn't promise it.
  const keep = m.grudge.heirloom;
  m.grudge.heirloom = { item: { ...keep.item, type: 'no-such-item' }, label: 'ghost blade' };
  assert.match(g.describeMonster(m).sections.find((x) => x.id === 'lantern').text, /Kill it to bring the lantern home\.$/);
  m.grudge.heirloom = keep;
  g.wait();
  assert.ok(g.s.log.some((l) => l.text === 'Grisk Lampjaw wears Brannoc Peat\'s lantern. It burns brighter for it.'));
  const items = g.s.items.length;
  g.damage(m, 9999, 'melee', g.player);
  const drops = g.s.items.slice(items).map((it) => it.type);
  assert.ok(drops.includes('mace') && drops.includes('oil'));
  assert.equal(g.s.chronOut.filter((e) => e.t === 'gutter').at(-1).act, 'avenged'); // (the Wick Ledger's 'contract' event for the standing grudge follows it)
  const r = advanceChronicle(g.s.chron, g.summary(), g.s.chronOut);
  assert.equal(r.chron.gutters.length, 0);
  assert.equal(memoriesFor(r.chron.line)[0]?.id !== 'grudge-unique', true, 'the grudge is settled');
});

test('tooltip sections: replaced by id, kept in order, escaped; an ordinary monster has none', () => {
  const info = {};
  addSection(info, { id: 'b', text: 'second' });
  addSection(info, { id: 'a', text: 'first', order: 10, title: 'A' });
  addSection(info, { id: 'b', text: 'second, again' });
  addSection(info, { id: 'c', text: '' });
  assert.deepEqual(info.sections.map((x) => x.id), ['a', 'b']);
  assert.equal(getSection(info, 'b').text, 'second, again');
  const esc = (t) => String(t).replace(/</g, '&lt;');
  assert.equal(sectionsHtml({ sections: [{ id: 'x', text: '<i>' }] }, esc), '<p class="tipsec" data-sec="x">&lt;i></p>');
  const g = new Game(reg).newRun('tip-1', 'wanderer');
  g.enterLevel(2);
  const at = g.freeNear(g.player.x, g.player.y, 3);
  assert.deepEqual(g.describeMonster(g.spawn('rat', at.x, at.y, {})).sections, []);
});

test('mire: bloats and gas vents within 8 tiles are marked', () => {
  const c = advanceChronicle(emptyChronicle(), SUM(), [death(REC({ killer: null, cause: 'poison', depth: 2 }))]).chron;
  const g = new Game(reg).newRun('mire-1', 'wanderer', { chronicle: c });
  assert.equal(g.s.memories[0].id, 'mire');
  g.enterLevel(1);
  g.s.monsters = [];
  const at = g.freeNear(g.player.x, g.player.y, 4);
  g.spawn('bloat', at.x, at.y, { asleep: true });
  g.level.traps.push({ x: g.player.x + 1, y: g.player.y, kind: 'gas', found: false });
  const marks = g.mireMarks();
  assert.ok(marks.some((k) => k.kind === 'bloat'));
  assert.ok(marks.some((k) => k.kind === 'vent'));
  assert.equal(new Game(reg).newRun('mire-1', 'wanderer').mireMarks().length, 0);
});

// ---------- review fixes ----------
test('names: articles are not doubled ("the Hollow Warden", proper names left alone)', () => {
  assert.equal(aName('deep ogre'), 'a deep ogre');
  assert.equal(aName('ember imp'), 'an ember imp');
  assert.equal(aName('the Hollow Warden'), 'the Hollow Warden');
  assert.equal(aName('Old Tollan'), 'Old Tollan');
  assert.equal(theName('deep ogre'), 'the deep ogre');
  assert.equal(theName('the Hollow Warden'), 'the Hollow Warden');
  assert.equal(theName('Grisk Lampjaw'), 'Grisk Lampjaw');
  const rec = REC({ killer: 'warden', killerName: 'the Hollow Warden', deathBy: 'the Hollow Warden', depth: 15, place: 'The Warden’s Hall' });
  assert.equal(memoryFor(rec).name, 'Dread of the Hollow Warden');
  const r = advanceChronicle(emptyChronicle(), SUM({ deathBy: 'the Hollow Warden' }), [death(rec)]);
  assert.ok(r.changes.includes('The flame remembers the Hollow Warden.'), r.changes.join(' | '));
  const g = new Game(reg).newRun('names-1', 'wanderer', { chronicle: r.chron });
  const txt = g.gutterText({ id: r.chron.gutters[0].id });
  assert.ok(/Taken by the Hollow Warden\./.test(txt), txt);
  for (const line of [...r.changes, txt, memoryFor(rec).name]) assert.ok(!/\b(the|a|an) (the|a|an) /i.test(line), line);
});

// Kill the player for real on a depth, after `prep(g)`; returns the death record.
function realDeath(seed, depth, prep, kill) {
  const g = new Game(reg).newRun(seed, 'wanderer', { chronicle: emptyChronicle() });
  g.enterLevel(depth);
  g.s.monsters = []; g.s.wanderers = 1e9;
  prep?.(g);
  kill(g);
  assert.ok(g.s.over, 'the player died');
  return g.s.chronOut.find((e) => e.t === 'death').rec;
}
test('memories: every rule can be earned by a real death in the engine', () => {
  const got = {};
  // dread: a rat
  got.dread = realDeath('real-1', 4, null, (g) => { const at = g.freeNear(g.player.x, g.player.y, 2); g.damage(g.player, 999, 'melee', g.spawn('rat', at.x, at.y, {})); });
  // hush: a snuffer
  const snuffer = reg.monsters.find((d) => d.snuff && !d.unique && !d.boss);
  if (snuffer) got.hush = realDeath('real-2', 4, null, (g) => { const at = g.freeNear(g.player.x, g.player.y, 2); g.damage(g.player, 999, 'melee', g.spawn(snuffer.id, at.x, at.y, {})); });
  // grudge: a unique
  got['grudge-unique'] = realDeath('real-3', 5, null, (g) => { const at = g.freeNear(g.player.x, g.player.y, 2); g.damage(g.player, 999, 'melee', g.spawn('grisk', at.x, at.y, {})); });
  // mire: poison ticking away on depth 6 (not "knows the way")
  got.mire = realDeath('real-4', 6, null, (g) => { g.player.hp = 1; g.addStatus(g.player, 'poison', 5); for (let i = 0; i < 20 && !g.s.over; i++) g.rest?.() ?? g.wait?.() ?? g.endTurn?.(); if (!g.s.over) g.damage(g.player, 999, 'poison', null); });
  // miser: burnt with a full purse
  got.miser = realDeath('real-5', 6, (g) => { g.player.gold = 450; }, (g) => g.damage(g.player, 999, 'burning', null));
  // fall: through a collapsing floor, then the poison finishes you off
  got.fall = realDeath('real-6', 4, (g) => {
    g.player.hp = 60; g.player.maxHp = 60;
    const tr = { x: g.player.x, y: g.player.y, kind: 'collapse', found: true };
    g.level.traps.push(tr); g.springTrap(tr);
    assert.equal(g.s.depth, 5, 'you fell a depth');
  }, (g) => g.damage(g.player, 999, 'poison', null));
  // way-down: anything else, deep enough
  got['way-down'] = realDeath('real-7', 6, null, (g) => g.damage(g.player, 999, 'a dart trap', null));
  for (const [id, rec] of Object.entries(got)) assert.equal(memoryFor(rec)?.id, id, `${id} from a real death: got ${memoryFor(rec)?.id}`);
  // a fall long ago does not count
  const old = realDeath('real-8', 4, (g) => {
    const tr = { x: g.player.x, y: g.player.y, kind: 'collapse', found: true };
    g.level.traps.push(tr); g.springTrap(tr); g.s.turn += FALL_WINDOW + 1;
  }, (g) => g.damage(g.player, 999, 'poison', null));
  assert.equal(memoryFor(old).id, 'mire');
});

test('daily descents place no gutterlights, so they are the same for everyone', () => {
  const c = advanceChronicle(emptyChronicle(), SUM(), [death(REC({ depth: 1, place: 'Cellar Row' }))]).chron;
  const d = new Game(reg).newRun('daily-2026-12-08', 'wanderer', { chronicle: c });
  d.enterLevel(1);
  assert.deepEqual(d.level.gutters, []);
  assert.equal(d.flameLights([]).length, 0);
  const n = new Game(reg).newRun('not-daily', 'wanderer', { chronicle: c });
  n.enterLevel(1);
  assert.equal(n.level.gutters.length, 1);
});

test('heirlooms: handed down twice, the name says only the last owner', () => {
  let c = emptyChronicle();
  const names = ['Bryn Hale', 'Cass Moor', 'Dell Ash'];
  let carried = null;
  for (let run = 0; run < 3; run++) {
    const g = new Game(reg).newRun(`chain-${run}`, 'wanderer', { chronicle: c });
    g.player.name = names[run];
    const p = g.player;
    if (carried) { const it = g.makeItem(carried.type, structuredClone(carried)); p.inv.push(it); p.equip.weapon = it.id; }
    else { const it = g.makeItem('mace', { ench: 1 }); p.inv.push(it); p.equip.weapon = it.id; }
    p.equip.armour = null; p.equip.charm = null;
    g.enterLevel(1); g.s.monsters = [];
    if (run > 0) {
      const gl = g.level.gutters[0];
      const off = g.offerGutter(gl) && g.s.pendingChoice.options.find((o) => o.id === 'heir');
      assert.ok(off, 'the heirloom is offered');
      assert.ok(!/’/.test(off.desc) && (off.desc.match(/'s /g) || []).length === 1, off.desc);
    }
    g.damage(p, 999, 'a dart trap', null);
    const rec = g.s.chronOut.find((e) => e.t === 'death').rec;
    if (rec.heirloom) {
      assert.ok(!/'s|’s/.test(rec.heirloom.label), `the label names only the item: ${rec.heirloom.label}`);
      assert.equal(rec.heirloom.item.heirOf, names[run]);
      carried = rec.heirloom.item;
    }
    c = advanceChronicle(c, g.summary(), g.s.chronOut).chron;
  }
});

test('gutters: taking the oil does not relight a lantern you shuttered', () => {
  const { g, gl } = gutterGame();
  g.player.oil = 100; g.player.lanternOn = false;
  stepOn(g, gl);
  g.choose(g.s.pendingChoice.options.findIndex((o) => o.id === 'oil'));
  assert.ok(g.player.oil > 100);
  assert.equal(g.player.lanternOn, false);
});

test('chronicle: unreadable text is reported, not silently wiped', () => {
  assert.deepEqual(readChronicleText(null), { chron: emptyChronicle(), unreadable: false, from: null }, 'nothing stored yet');
  assert.equal(readChronicleText('').unreadable, false);
  assert.equal(readChronicleText('null').unreadable, false);
  for (const bad of ['{"v":1,"night":4,', 'not json', '42', '"text"', '[1,2]']) {
    const r = readChronicleText(bad);
    assert.equal(r.unreadable, true, bad);
    assert.deepEqual(r.chron, emptyChronicle(), bad);
  }
  const good = readChronicleText(JSON.stringify({ ...emptyChronicle(), night: 9 }));
  assert.equal(good.unreadable, false);
  assert.equal(good.chron.night, 9);
});

test('chronicle UI: a corrupt store is copied to the backup key before anything overwrites it', () => {
  const mem = new Map();
  const old = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    class Fake { constructor() { this.meta = {}; } }
    installChronicleUi(Fake);
    const broken = '{"v":1,"night":40,"totals":{"wins":3'; // cut off mid-write
    mem.set(CHRONICLE_KEY, broken);
    const ui = new Fake();
    assert.equal(ui.chronicle().night, 0, 'starts afresh');
    assert.deepEqual(ui.chronUnreadable, { key: CHRONICLE_BACKUP_KEY }, 'the title screen is told where the copy is');
    assert.equal(mem.get(CHRONICLE_BACKUP_KEY), broken, 'the damaged text is kept');
    ui.storeChronicle();
    assert.equal(mem.get(CHRONICLE_BACKUP_KEY), broken, 'saving the fresh one leaves the backup alone');
    // Reloading before the fresh one is saved: the same text, the same key, no second copy.
    mem.set(CHRONICLE_KEY, broken);
    const ui1 = new Fake();
    ui1.chronicle();
    assert.deepEqual(ui1.chronUnreadable, { key: CHRONICLE_BACKUP_KEY });
    assert.ok(!mem.has(chronicleBackupKey(2)), 'no duplicate copy');
    // A second, different break later is kept too, under its own key, and the first stays.
    mem.set(CHRONICLE_KEY, 'junk');
    const ui2 = new Fake();
    ui2.chronicle();
    assert.deepEqual(ui2.chronUnreadable, { key: chronicleBackupKey(2) }, 'the note names the new copy');
    assert.equal(mem.get(CHRONICLE_BACKUP_KEY), broken, 'the first backup is untouched');
    assert.equal(mem.get(chronicleBackupKey(2)), 'junk', 'the second break is kept');
    // A healthy store says nothing.
    mem.set(CHRONICLE_KEY, JSON.stringify({ ...emptyChronicle(), night: 5 }));
    const ui3 = new Fake();
    assert.equal(ui3.chronicle().night, 5);
    assert.ok(!ui3.chronUnreadable);
  } finally { globalThis.localStorage = old; }
});

test('chronicle: a backup that cannot be made is not promised', () => {
  // Storage that refuses writes (a full quota throws in real browsers).
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.equal(backupChronicleText(full, 'junk'), null);
  // Every slot already holds a different copy.
  const mem = new Map(Array.from({ length: CHRONICLE_BACKUPS_MAX }, (_, i) => [chronicleBackupKey(i + 1), `old ${i}`]));
  const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  assert.equal(backupChronicleText(store, 'new junk'), null, 'no slot is overwritten');
  assert.equal(mem.get(CHRONICLE_BACKUP_KEY), 'old 0');
  // The note matches: a kept copy is named; a lost one is not claimed.
  const kept = unreadableNote(CHRONICLE_BACKUP_KEY);
  assert.equal(kept.key, CHRONICLE_BACKUP_KEY);
  assert.match(kept.tail, /kept/);
  const lost = unreadableNote(null);
  assert.equal(lost.key, CHRONICLE_KEY, 'it points at the damaged text itself');
  assert.doesNotMatch(`${lost.head} ${lost.tail} ${lost.end}`, /is kept/);
  // And through the UI: the title-screen state says there is no copy.
  const old = globalThis.localStorage;
  const m2 = new Map([[CHRONICLE_KEY, 'not json']]);
  globalThis.localStorage = { getItem: (k) => (m2.has(k) ? m2.get(k) : null), setItem: () => { throw new Error('QuotaExceededError'); } };
  try {
    class Fake { constructor() { this.meta = {}; } }
    installChronicleUi(Fake);
    const ui = new Fake();
    ui.chronicle();
    assert.deepEqual(ui.chronUnreadable, { key: null });
  } finally { globalThis.localStorage = old; }
});

test('your descents: wins of runs by calling, last 20 against all time, and the warning above 12%', () => {
  assert.equal(DESCENTS_LAST, 20);
  const rec = (calling, won) => ({ calling, won, deepest: won ? 15 : 3 });
  // Newest first: 20 recent (3 wins, all sellsword), then 30 older wanderer runs with 1 win.
  const recs = [...Array.from({ length: 20 }, (_, i) => rec('sellsword', i < 3)), ...Array.from({ length: 30 }, (_, i) => rec('wanderer', i === 0))];
  const r = descentRates(recs, { runs: 50, wins: 4 });
  assert.deepEqual(r.last, { runs: 20, wins: 3 });
  assert.deepEqual(r.all, { runs: 50, wins: 4 });
  assert.equal(r.keptAll, true);
  assert.deepEqual(r.callings.map((c) => [c.id, c.last.runs, c.last.wins, c.all.runs, c.all.wins]), [['sellsword', 20, 3, 20, 3], ['wanderer', 0, 0, 30, 1]]);
  assert.equal(r.warn, true, '3 of 20 is 15%, above 12%');
  // Exactly 12% is not above it, and fewer than 20 runs never warn.
  assert.equal(descentRates(Array.from({ length: 25 }, (_, i) => rec('shade', i < 3)), {}, 25).warn, false, '3 of 25 is exactly 12%');
  assert.equal(descentRates(Array.from({ length: 19 }, (_, i) => rec('shade', i < 9)), {}).warn, false, '19 runs are too few');
  assert.equal(descentRates(Array.from({ length: 20 }, (_, i) => rec('shade', i < 2)), {}).warn, false, '2 of 20 is in the band');
});

test('your descents: the lifetime totals count runs the Chronicle no longer keeps; old records use kit', () => {
  const r = descentRates([{ kit: 'veteran', won: true }, { calling: 'shade', won: false }, null], { runs: 240, wins: 19 });
  assert.deepEqual(r.all, { runs: 240, wins: 19 });
  assert.equal(r.keptAll, false, 'by calling only counts the kept records');
  assert.deepEqual(r.callings.map((c) => c.id).sort(), ['shade', 'veteran']);
  assert.equal(r.warn, false, 'two runs are too few to warn about');
  assert.deepEqual(descentRates(), { last: { runs: 0, wins: 0 }, all: { runs: 0, wins: 0 }, callings: [], keptAll: true, warn: false });
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
