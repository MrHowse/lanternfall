#!/usr/bin/env node
// Tests for monster pages (src/monsterpages.js, src/data/monsterpages.js): the
// Chronicle's `monsters` key (version 4), counting during a run, the tooltip
// sections each page opens, and the Chronicle's Monsters tab.
// Run with: node tools/test-monsterpages.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { emptyChronicle, advanceChronicle, migrateChronicle, CHRONICLE_VERSION, CHRONICLE_MIGRATIONS } from '../src/chronicle.js';
import { addPages, pageStages, pageSectionsFor, pageTip, tellWords, tellsOfDef, bookKinds, emptyPage } from '../src/monsterpages.js';
import { PAGE_FOUGHT, PAGE_SLAIN, PAGE_KILLER, TIP_DEFAULT } from '../src/data/monsterpages.js';
import { TELLS } from '../src/data/tells.js';
import { monsterBookTabHtml } from '../src/ui-chronicle.js';
import { makeRegistry } from './sim.mjs';
import { v1VeteranText } from './chronicle-fixtures.mjs';
import { readChronicleText } from '../src/chronicle.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A lit, open hall on depth 1 with only the player, at (22, 19). `pages`: the Chronicle's.
function arena(seed, pages = {}) {
  const chron = { ...emptyChronicle(), monsters: pages };
  const g = new Game(reg).newRun(seed, undefined, { chronicle: chron });
  g.enterLevel(1);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = [];
  lv.lit.fill(1); lv.seen.fill(1);
  g.player.x = 22; g.player.y = 19; g.player.hp = g.player.maxHp = 500;
  g.player.status = {};
  g.lightDirty(); g.afterMove();
  return g;
}
const ids = (info) => (info.sections || []).map((s) => s.id);

test('the Chronicle is version 4 or later, with an empty `monsters`; codex stays reserved', () => {
  assert.ok(CHRONICLE_VERSION >= 4);
  const c = emptyChronicle();
  assert.deepEqual(c.monsters, {});
  assert.deepEqual(c.codex, {});
  assert.equal(typeof CHRONICLE_MIGRATIONS[3], 'function');
});

test('a version 3 Chronicle walks up and keeps everything; a stray monsters key keeps only counts', () => {
  const old = { ...emptyChronicle(), v: 3, night: 9, totals: { runs: 9, kills: 40, votives: 2 }, monsters: { rat: { seen: 2, slain: 'lots', how: 'melee' }, bad: 7, list: [] } };
  delete old.codex;
  const { chron, from } = migrateChronicle(old);
  assert.equal(from, 3);
  assert.equal(chron.v, CHRONICLE_VERSION);
  assert.equal(chron.night, 9);
  assert.equal(chron.totals.kills, 40);
  assert.deepEqual(chron.monsters, { rat: { seen: 2, fought: 0, slain: 0, slainBy: 0, how: 'melee' } });
  // A Chronicle with no monsters key at all.
  const bare = { ...emptyChronicle(), v: 3 }; delete bare.monsters;
  assert.deepEqual(migrateChronicle(bare).chron.monsters, {});
  // A newer game's Chronicle is never lowered, and its pages are kept.
  const newer = migrateChronicle({ ...emptyChronicle(), v: 9, monsters: { ogre: { seen: 1, fought: 1, slain: 3, slainBy: 1 } } }).chron;
  assert.equal(newer.v, 9);
  assert.equal(newer.monsters.ogre.slain, 3);
});

test('the frozen version 1 veteran comes up to date with no pages and nothing lost', () => {
  const { chron, from } = readChronicleText(v1VeteranText());
  assert.equal(from, 1);
  assert.equal(chron.v, CHRONICLE_VERSION);
  assert.deepEqual(chron.monsters, {});
  assert.ok(chron.totals.runs > 0 && chron.records.length > 0);
});

test('a night folds summary.monsters into the pages, and the record does not keep them', () => {
  let c = emptyChronicle();
  const sum = (monsters) => ({ name: 'A', kills: 1, turn: 10, won: false, score: 1, date: 1, monsters });
  c = advanceChronicle(c, sum({ rat: { seen: 1, fought: 1, slain: 4, slainBy: 0 } })).chron;
  c = advanceChronicle(c, sum({ rat: { seen: 1, fought: 0, slain: 1, slainBy: 1, how: 'poison' }, bat: { seen: 1, fought: 0, slain: 0, slainBy: 0 } })).chron;
  assert.deepEqual(c.monsters.rat, { seen: 2, fought: 1, slain: 5, slainBy: 1, how: 'poison' });
  assert.deepEqual(c.monsters.bat, { ...emptyPage(), seen: 1 });
  assert.ok(c.records.every((r) => !('monsters' in r)), 'the record keeps no pages');
  // A summary with no monsters (an older game's, a test's) changes nothing.
  const before = JSON.stringify(c.monsters);
  c = advanceChronicle(c, sum(undefined)).chron;
  assert.equal(JSON.stringify(c.monsters), before);
});

test('a run counts what you see, what you trade blows with and what you kill', () => {
  const g = arena('mp-count');
  const rat = g.spawn('rat', 24, 19, { hunting: true });
  g.afterMove();
  assert.deepEqual(g.runPages(), { rat: { seen: 1, fought: 0, slain: 0, slainBy: 0 } });
  g.attack(g.player, rat);
  assert.equal(g.runPages().rat.fought, 1, 'a swing counts, hit or miss');
  rat.hp = 1; g.damage(rat, 5, 'melee', g.player);
  assert.equal(g.runPages().rat.slain, 1);
  // A monster that only shoots you counts as fought too.
  const sl = g.spawn('slinger', 30, 19, { hunting: true });
  g.damage(g.player, 1, 'ranged', sl);
  assert.equal(g.runPages().slinger.fought, 1);
  // Townsfolk are not monsters to learn about.
  const cat = g.spawn('cistern_cat', 21, 19, {});
  g.pageSeen(cat); g.pageFought(cat);
  assert.ok(!g.runPages().cistern_cat);
  // An older save, from before pages: no met or fought in its stats.
  delete g.s.stats.met; delete g.s.stats.fought;
  assert.deepEqual(Object.keys(g.runPages()), ['rat']);
});

test('dying names the kind and how: a blow, a wind-up, or poison it left in you', () => {
  {
    const g = arena('mp-die-1');
    const ogre = g.spawn('ogre', 23, 19, { hunting: true });
    g.player.hp = 1; g.damage(g.player, 5, 'melee', ogre);
    assert.ok(g.s.over);
    assert.deepEqual(g.runPages().ogre, { seen: 1, fought: 1, slain: 0, slainBy: 1, how: 'melee' });
    assert.equal(g.summary().monsters.ogre.slainBy, 1);
  }
  {
    const g = arena('mp-die-2');
    const ogre = g.spawn('ogre', 23, 19, { hunting: true });
    g.player.hp = 1; ogre.landing = 'smash'; g.damage(g.player, 5, 'melee', ogre);
    assert.equal(g.runPages().ogre.how, 'tell:smash');
  }
  {
    const g = arena('mp-die-3');
    const adder = g.spawn('adder', 23, 19, { hunting: true });
    g.damage(g.player, 1, 'melee', adder);
    g.player.hp = 1; g.damage(g.player, 1, 'poison', null);
    assert.equal(g.runPages().adder.how, 'poison', 'its poison, though it struck no killing blow');
  }
  {
    const g = arena('mp-die-4');
    g.player.hp = 1; g.damage(g.player, 3, 'a fall', null);
    assert.ok(Object.values(g.runPages()).every((p) => !p.slainBy), 'a fall is nobody’s');
  }
});

test('the tooltip opens a page at each stage, and none before', () => {
  const look = (pages, type = 'ogre') => { const g = arena('mp-tip', pages); return g.describeMonster(g.spawn(type, 30, 19, {})); };
  assert.deepEqual(ids(look({})).filter((i) => i.startsWith('page-')), []);
  const f = look({ ogre: { seen: 1, fought: PAGE_FOUGHT, slain: 0, slainBy: 0 } });
  assert.deepEqual(ids(f), ['page-fought']);
  assert.match(f.sections[0].text, /^Accuracy \d+, dodge \d+\. As you are now, it hits you \d+% of the time\.$/);
  const w = look({ ogre: { seen: 3, fought: 3, slain: PAGE_SLAIN, slainBy: 0 } });
  assert.deepEqual(ids(w), ['page-fought', 'page-ways']);
  const ways = w.sections[1].text;
  assert.match(ways, /Overhead smash: a turn of warning, then a 3-tile wedge towards you for about \d+\. Step sideways out of the wedge\./);
  assert.match(ways, /One blow of 30% of its health or more breaks a wind-up\./);
  const k = look({ ogre: { seen: 1, fought: 1, slain: 0, slainBy: PAGE_KILLER, how: 'tell:smash' } });
  assert.deepEqual(ids(k), ['page-fought', 'page-killer']);
  assert.equal(k.sections[1].text, 'Once. Its overhead smash caught you. Next time: Watch the floor: the marked tiles are where the blow lands. Be somewhere else.');
  // This run counts at once: fight one and its first page opens in the same descent.
  const g = arena('mp-tip-run');
  const rat = g.spawn('rat', 23, 19, { hunting: true });
  assert.ok(!ids(g.describeMonster(rat)).includes('page-fought'));
  g.attack(g.player, rat);
  assert.ok(ids(g.describeMonster(rat)).includes('page-fought'));
});

test('a monster with no wind-up says so; one that flees says when', () => {
  const rat = reg.monster.rat, goblin = reg.monster.goblin;
  const many = { seen: 5, fought: 5, slain: 9, slainBy: 0 };
  assert.match(pageSectionsFor(rat, many, tellsOfDef(rat))[1].text, /^It gives no warning before a blow/);
  assert.match(pageSectionsFor(goblin, many, tellsOfDef(goblin))[1].text, /It runs once it is below 25% of its health\./);
  // The book has no "you": no hit chance there.
  assert.doesNotMatch(pageSectionsFor(rat, many, [])[0].text, /hits you/);
});

test('every wind-up has words for what it does and how to step out of it', () => {
  for (const t of Object.values(TELLS)) {
    const w = tellWords(t);
    assert.ok(w.what && !/undefined|NaN|\{r\}/.test(w.what), `${t.id}: ${w.what}`);
    assert.ok(w.dodge, `${t.id} has dodge words`);
  }
  // The lamp-deaf ogre has its smash by id, as the engine's tellsOf() does.
  assert.deepEqual(tellsOfDef(reg.monster.deafogre).map((t) => t.id), ['smash']);
});

test('every monster gets a tip: by how it killed you, then its own, then its traits', () => {
  for (const d of reg.monsters) assert.ok(typeof pageTip(d, 'melee') === 'string' && pageTip(d, 'melee').length > 10, d.id);
  assert.match(pageTip(reg.monster.adder, 'poison'), /poison/);
  assert.match(pageTip(reg.monster.slinger, 'ranged'), /line of sight/);
  assert.equal(pageTip({ id: 'x', tip: 'Sing to it.' }, 'melee'), 'Sing to it.');
  assert.equal(pageTip({ id: 'x' }, 'melee'), TIP_DEFAULT);
});

test('pageStages and addPages', () => {
  assert.deepEqual(pageStages(undefined), { fought: false, ways: false, killer: false });
  assert.deepEqual(pageStages({ fought: 1, slain: 3, slainBy: 1 }), { fought: true, ways: true, killer: true });
  assert.deepEqual(addPages({}, null), {});
  assert.deepEqual(addPages({ a: { seen: 1, fought: 0, slain: 0, slainBy: 0 } }, { a: { seen: -4, slain: Infinity, fought: 2.7 } }).a, { seen: 1, fought: 2, slain: 0, slainBy: 0 });
});

test('the Monsters tab: every kind but townsfolk, unmet ones as ???, met ones with their counts and pages', () => {
  const kinds = bookKinds(reg.monsters);
  assert.ok(kinds.every((d) => !d.townsfolk));
  assert.equal(kinds[kinds.length - 1].depth[0], 99, 'the ones that come of something else go last');
  const empty = monsterBookTabHtml(reg.monsters, {});
  assert.match(empty, /You have met nothing yet/);
  assert.equal((empty.match(/class="mpage unmet"/g) || []).length, kinds.length);
  const html = monsterBookTabHtml(reg.monsters, { rat: { seen: 2, fought: 1, slain: 1, slainBy: 0 }, ogre: { seen: 1, fought: 1, slain: 3, slainBy: 1, how: 'melee' } });
  assert.match(html, new RegExp(`2 of ${kinds.length} kinds met`));
  assert.match(html, /cave rat<\/h3>\s*<p class="cnt">Seen in 2 descents · fought in 1 · slain 1 · killed you 0<\/p>/);
  assert.match(html, /Slay 2 more to learn how it fights\./);
  assert.match(html, /<b>It killed you\.<\/b> Once\. It beat you down hand to hand\./);
  assert.ok(!/lamplighter|street urchin/.test(html));
  assert.ok(!/hits you \d/.test(html), 'no hit chance in the book');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
