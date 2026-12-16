#!/usr/bin/env node
// The Long Night (roadmap group 8): a slow story on the Night card, a page at a
// time, turned by Chronicle milestones (nights, deaths, freed lines, the Relit
// City register, landmarks, lore, candles). Kept in chron.flags.longNight.
// Nothing in it changes a descent.
// Run with: node tools/test-longnight.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { advanceChronicle, emptyChronicle } from '../src/chronicle.js';
import { longNightProgress, longNightTold, longNightPage, nextChapter, chapterMet, needWords, turnPages } from '../src/longnight.js';
import { LONG_NIGHT, LONG_NIGHT_PER_NIGHT, NEED_WORDS, LONG_NIGHT_TEXT as LN, roman } from '../src/data/longnight.js';
import { LAMP_COUNT } from '../src/lamps.js';
import { longNightTabHtml } from '../src/ui-chronicle.js';
import { SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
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

const SUM = (o = {}) => ({ name: 'Ada Vane', won: false, depth: 3, deepest: 3, date: 0, ...o });
// Fold n nights; `each(k)` gives { summary, events } for night k (from 1).
function nights(n, each = () => ({}), c = emptyChronicle()) {
  const turned = [];
  for (let k = 1; k <= n; k++) {
    const { summary = SUM(), events = [] } = each(k, c);
    c = advanceChronicle(c, summary, events).chron;
    const p = longNightPage(c);
    if (p) turned.push({ night: c.night, id: p.id });
  }
  return { chron: c, turned };
}
const lampsAt = (depths) => depths.map((depth) => ({ t: 'lampLit', depth }));
const ALL_LAMPS = Array.from({ length: LAMP_COUNT }, (_, i) => i + 2);
const LAST3 = LONG_NIGHT.slice(-3).map((c) => c.id);

test('long night: every chapter is well formed and fits the Night card', () => {
  const ids = new Set();
  for (const ch of LONG_NIGHT) {
    assert.ok(/^[a-z][a-z0-9-]*$/.test(ch.id) && !ids.has(ch.id), ch.id);
    ids.add(ch.id);
    assert.ok(ch.title && ch.title.length <= 28, `${ch.id}: title`);
    // The Night card at 1366x768 holds four news lines and a page of this length (checked in Playwright).
    assert.ok(ch.text.length >= 120 && ch.text.length <= 300, `${ch.id}: ${ch.text.length} characters`);
    assert.ok(!/  |\s$|^\s/.test(ch.text), `${ch.id}: spacing`);
    assert.ok(Array.isArray(ch.need) && ch.need.length, `${ch.id}: need`);
    for (const w of ch.need) for (const [k, n] of Object.entries(w)) assert.ok(NEED_WORDS[k] && Number.isInteger(n) && n > 0, `${ch.id}: ${k}`);
  }
  assert.equal(LONG_NIGHT_PER_NIGHT, 1);
  assert.equal(roman(1), 'I'); assert.equal(roman(4), 'IV'); assert.equal(roman(9), 'IX'); assert.equal(roman(12), 'XII');
  assert.equal(LN.cardHead(3, 'One Cistern, One Line'), 'The Long Night · III. One Cistern, One Line');
});

test('long night: deaths turn pages; every chapter but the last three also turns on nights alone, the last three need wins or the whole register', () => {
  for (const ch of LONG_NIGHT.slice(0, -3)) assert.ok(ch.need.some((w) => Object.keys(w).join() === 'nights'), `${ch.id} has a plain-nights way`);
  for (const ch of LONG_NIGHT.slice(-3)) {
    for (const w of ch.need) assert.ok(w.wins || w.freed || w.lamps >= LAMP_COUNT, `${ch.id}: ${JSON.stringify(w)}`);
  }
  // A line that only ever dies, and never relights a lamp, reads every page but the last three, by night 25.
  const { chron, turned } = nights(60);
  assert.deepEqual(longNightTold(chron).map((e) => e.id), LONG_NIGHT.slice(0, -3).map((c) => c.id));
  assert.ok(turned.at(-1).night <= 25, `last page on night ${turned.at(-1).night}`);
  assert.equal(nextChapter(chron).chapter.id, LAST3[0]);
});

test('long night: one page a night, in order, each kept with its night', () => {
  // Everything met from the first night (a whole register, wins): still one a night.
  const { chron, turned } = nights(30, (k) => ({ summary: SUM({ won: k % 2 === 0 }), events: k === 1 ? lampsAt(ALL_LAMPS) : [] }));
  assert.deepEqual(turned.map((t) => t.id), LONG_NIGHT.map((c) => c.id), 'all twelve, in order');
  const nightsTold = turned.map((t) => t.night);
  assert.equal(new Set(nightsTold).size, nightsTold.length, 'never two on one night');
  for (const e of longNightTold(chron)) assert.equal(e.night, turned.find((t) => t.id === e.id).night);
  assert.equal(nextChapter(chron), null);
  assert.equal(longNightPage(advanceChronicle(chron, SUM(), []).chron), null, 'nothing more to read');
});

test('long night: the last pages by the register alone, or by wins alone', () => {
  // The whole register, no wins: 'flinch' and 'thirteen', not 'morning'.
  const byLamps = nights(40, (k) => ({ events: k === 2 ? lampsAt(ALL_LAMPS) : [] })).chron;
  assert.deepEqual(longNightTold(byLamps).map((e) => e.id).slice(-2), LAST3.slice(0, 2));
  assert.equal(nextChapter(byLamps).chapter.id, 'morning');
  // One win with it, and the last page turns.
  const done = advanceChronicle(byLamps, SUM({ won: true }), []).chron;
  assert.equal(longNightPage(done)?.id, 'morning');
  // Wins alone: five of them read the whole book; one does not.
  const one = nights(40, (k) => ({ summary: SUM({ won: k === 5 }) })).chron;
  assert.deepEqual(longNightTold(one).map((e) => e.id).slice(-1), ['flinch'], 'one win reads the first of the last three');
  // Two freed lines (two wins, each with deaths on the line) read the second.
  const freed = nights(40, (k) => ({ summary: SUM({ won: k === 5 || k === 9 }), events: [{ t: 'death', rec: { name: `D${k}`, depth: 3, place: 'Depth 3', cause: 'melee', epitaph: [] } }] })).chron;
  assert.equal(freed.flags.freedLines, 2);
  assert.deepEqual(longNightTold(freed).map((e) => e.id).slice(-2), LAST3.slice(0, 2));
  const five = nights(40, (k) => ({ summary: SUM({ won: k % 7 === 0 }) })).chron;
  assert.equal(nextChapter(five), null);
});

test('long night: progress counts and needs', () => {
  const vet = veteranChronicle(reg);
  const p = longNightProgress(vet);
  assert.equal(p.nights, vet.night);
  assert.equal(p.wins, vet.totals.wins || 0);
  assert.equal(p.deaths, (vet.totals.runs || 0) - (vet.totals.wins || 0));
  assert.equal(p.lore, Object.keys(vet.lore).length);
  assert.equal(p.landmarks, vet.totals.landmarks || 0);
  assert.ok(p.lamps >= 1, 'the veteran has lamps in the register');
  assert.ok(chapterMet({ need: [{ nights: 1, lore: 1 }, { wins: 99 }] }, { nights: 1, lore: 1 }));
  assert.ok(!chapterMet({ need: [{ nights: 2, lore: 1 }] }, { nights: 1, lore: 5 }));
  assert.ok(!chapterMet({ need: 'junk' }, p));
  assert.equal(needWords(LONG_NIGHT[2]), `${NEED_WORDS.lamps(1)}${LN.nextOr}${NEED_WORDS.nights(6)}`);
  assert.equal(NEED_WORDS.lamps(13), 'all thirteen city lamps have burned again');
});

test('long night: an old Chronicle catches up a page a night; the veteran fixture too', () => {
  const vet = veteranChronicle(reg);
  delete vet.flags.longNight; // as stored before the Long Night existed
  let c = vet;
  const ids = [];
  for (let k = 0; k < 6; k++) { c = advanceChronicle(c, SUM(), []).chron; ids.push(longNightPage(c)?.id); }
  assert.deepEqual(ids, LONG_NIGHT.slice(0, 6).map((ch) => ch.id));
});

test('long night: hand-edited junk is read safely and mended on the next page', () => {
  for (const junk of ['x', 7, null, [], { told: 'x' }, { told: [null, 3, 'bell', { id: 9 }, { id: 'nope', night: 2 }, { id: 'bell', night: 'x' }, { id: 'bell', night: 5 }] }]) {
    const c = emptyChronicle(); c.night = 3; c.flags.longNight = structuredClone(junk);
    const told = longNightTold(c);
    assert.ok(Array.isArray(told));
    for (const e of told) assert.ok(LONG_NIGHT.some((ch) => ch.id === e.id));
    const n = advanceChronicle(c, SUM(), []).chron;
    assert.ok(Array.isArray(n.flags.longNight.told));
    assert.equal(new Set(longNightTold(n).map((e) => e.id)).size, longNightTold(n).length, 'no chapter twice');
  }
  // A page told by a newer game (unknown id) is kept, not thrown away.
  const c = emptyChronicle(); c.night = 2; c.flags.longNight = { told: [{ id: 'bell', night: 1 }, { id: 'from-the-future', night: 2 }] };
  const n = advanceChronicle(c, SUM(), []).chron;
  assert.ok(n.flags.longNight.told.some((e) => e.id === 'from-the-future'));
  // turnPages on a bare object: it makes what it needs.
  const bare = { night: 1, totals: {}, flags: null, lore: {} };
  assert.deepEqual(turnPages(bare), [{ n: 1, id: 'bell' }]);
});

test('long night: it changes nothing in a descent', () => {
  const read = nights(30, (k) => ({ events: k === 1 ? lampsAt(ALL_LAMPS) : [], summary: SUM({ won: k % 3 === 0 }) })).chron;
  const unread = structuredClone(read); delete unread.flags.longNight;
  const a = new Game(reg).newRun('ln-same', 'wanderer', { chronicle: read });
  const b = new Game(reg).newRun('ln-same', 'wanderer', { chronicle: unread });
  for (let i = 0; i < 30; i++) { a.wait(); b.wait(); }
  assert.ok(a.s.turn >= 30);
  const strip = (g) => { const { chron, ...rest } = g.s; return JSON.parse(JSON.stringify(rest)); };
  assert.deepEqual(strip(a), strip(b));
  assert.deepEqual(a.player, b.player);
  // No engine file reads it but the Long Night's own.
  for (const f of ['src/game.js', 'src/flame.js', 'src/lamps.js', 'src/bounties.js', 'src/candles.js']) assert.ok(!/longNight/.test(root(f)), f);
});

test('long night: save and load carry nothing new; export and import round-trip the pages', () => {
  // No per-level or run state: a save of a run started from a Chronicle with pages loads the same.
  const c = nights(5).chron;
  const g = new Game(reg).newRun('ln-save', 'wanderer', { chronicle: c });
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(h.s.chron.flags.longNight, c.flags.longNight, 'the run’s copy of the Chronicle keeps it');
  assert.ok(!('longNight' in h.s), 'no run state of its own');
  // Export and import.
  const text = JSON.stringify(makeExport({ chronicle: c, settings: {} }));
  const r = readExport(text, { saveVersion: SAVE_VERSION });
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.data.chronicle.flags.longNight, c.flags.longNight);
  assert.deepEqual(longNightTold(r.data.chronicle), longNightTold(c));
  assert.deepEqual(advanceChronicle(r.data.chronicle, SUM(), []), advanceChronicle(c, SUM(), []), 'the next night folds the same');
});

test('long night: the Chronicle tab lists the pages, what turns the next, and escapes', () => {
  const none = longNightTabHtml(emptyChronicle());
  assert.match(none, new RegExp(LN.none.slice(0, 20)));
  const c = nights(3).chron; // bell, city told; cistern needs a lamp or 6 nights
  const h = longNightTabHtml(c);
  assert.match(h, /I\. The Bell/);
  assert.match(h, /II\. The City Above/);
  assert.match(h, /read as night 1 ended/);
  assert.match(h, /The next page turns when 1 of the city lamps has burned again or the bell has counted 6 nights\./);
  // Met already, waiting for tomorrow's end.
  const ready = nights(1).chron; ready.night = 9;
  assert.match(longNightTabHtml(ready), new RegExp(LN.nextReady.slice(0, 25)));
  // The whole book.
  const all = nights(30, (k) => ({ summary: SUM({ won: true }), events: k === 1 ? lampsAt(ALL_LAMPS) : [] })).chron;
  assert.match(longNightTabHtml(all), new RegExp(LN.done.slice(0, 20)));
  assert.ok(!/<script/.test(longNightTabHtml({ ...c, flags: { longNight: { told: [{ id: '<script>', night: 1 }] } } })));
  // The Night card shows the page and plays its sound.
  const ui = root('src/ui-chronicle.js');
  assert.match(ui, /nightPage = longNightPage\(chron\)/);
  assert.match(ui, /sfx\?\.play\?\.\('page'\)/);
  assert.ok(SOUNDS.page, 'the page sound');
});

test('long night: a whole bot campaign turns pages and never sticks', () => {
  let c = emptyChronicle();
  for (let k = 0; k < 3; k++) {
    const r = playRun(reg, `ln-camp-${k}`, { chronicle: c, calling: 'wanderer' });
    assert.ok(!r.stuck && !r.error, r.stuck?.reason || r.error?.message);
    c = advanceChronicle(c, r.summary, r.chronOut).chron;
  }
  assert.deepEqual(longNightTold(c).map((e) => e.id), ['bell', 'city']);
});

test('long night: hint, Help, What\'s new, MODDING, CHANGELOG and the roadmap', () => {
  const h = HINTS.find((x) => x.id === 'long-night');
  assert.ok(h && h.key === ';');
  const g = new Game(reg).newRun('ln-hint', 'wanderer', { chronicle: nights(1).chron });
  assert.equal(g.s.depth, 0);
  assert.equal(h.when(g, { t: 'tick' }), true);
  assert.equal(h.when(new Game(reg).newRun('ln-hint0', 'wanderer'), { t: 'tick' }), false, 'no page read yet');
  const between = HELP_TABS.find((t) => t.id === 'between');
  assert.match(tabText(between, { keymap: {} }), /The Long Night/);
  assert.match(WHATS_NEW.find((b) => b.id === 'chronicle').text, /Long Night/);
  assert.match(WHATS_NEW_ID, /^(longgame-[5-9]|chapel-\d+|knowledge-\d+|access-\d+|sweep-\d+|round-\d+)$/); // Magic and the Chapel bumps it
  assert.match(root('MODDING.md'), /### The Long Night/);
  assert.match(root('MODDING.md'), /flags\.longNight/);
  assert.match(root('MODDING.md'), /registerNightEnd/);
  assert.match(root('CHANGELOG.md'), /The Long Night/);
});

test('review: every place that lists the Chronicle\'s tabs names the Long Night', () => {
  // The title button's tooltip is set twice: in showTitle (src/ui.js) and again by
  // the guide's wrapper (src/ui-guide.js), which wins at run time. Both, and the
  // README's key table, name all four tabs.
  const tip = (f, re) => { const m = root(f).match(re); assert.ok(m, f); return m[1]; };
  assert.match(tip('src/ui.js', /id="t-chron" title="([^"]+)"/), /Long Night/);
  assert.match(tip('src/ui-guide.js', /chron\.title = '([^']+)'/), /Long Night/);
  assert.match(tip('README.md', /\| `;` \| ([^|]+)\|/), /Long Night/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
