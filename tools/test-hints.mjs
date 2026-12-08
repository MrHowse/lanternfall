#!/usr/bin/env node
// Tests for the new-player experience: contextual hints (src/hints.js,
// src/data/hints.js), the tabbed help and its Keys tab (src/ui-help.js), and the
// small pure helpers of the guide (src/ui-guide.js).
// Run with: node tools/test-hints.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { HINTS, HINT_GAP, GUIDE_LINES, OBJECTIVES, CHOOSE_WHY, GUIDE_DONE, FIRST_BUILD } from '../src/data/hints.js';
import { pickHint, showHint, hintSeen, hintList } from '../src/hints.js';
import { HELP_TABS, KEY_TEXT, keyRows, tabText } from '../src/ui-help.js';
import { personalBests, attrLine } from '../src/ui-guide.js';
import { KEYMAP } from '../src/ui.js';
import { emptyChronicle, advanceChronicle } from '../src/chronicle.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const run = (seed = 'hints', chronicle = emptyChronicle(), depth = 1) => { const g = new Game(reg).newRun(seed, 'wanderer', { chronicle }); if (depth) g.enterLevel(depth); return g; };
const EVENTS = [{ t: 'tick' }, { t: 'tell', cells: [] }, { t: 'spot', x: 1, y: 1 }, { t: 'callout', text: 'STAGGERED' }, { t: 'relic' }, { t: 'bump', id: 0 }, {}, null];
// Everything a player reads from this chunk.
const playerTexts = () => [
  ...HINTS.map((h) => h.text), ...GUIDE_LINES, ...OBJECTIVES.map((o) => o.text), GUIDE_DONE, ...Object.values(CHOOSE_WHY),
  ...Object.values(KEY_TEXT), ...HELP_TABS.map((t) => tabText(t, { keymap: KEYMAP })), ...HELP_TABS.map((t) => t.name),
];

test('about thirty hints, unique ids, short texts, keys are strings', () => {
  assert.ok(HINTS.length >= 28, `${HINTS.length} hints`);
  const ids = HINTS.map((h) => h.id);
  assert.equal(new Set(ids).size, ids.length, 'hint ids must be unique');
  for (const h of HINTS) {
    assert.equal(typeof h.when, 'function', h.id);
    assert.ok(h.text.length > 10 && h.text.length < 160, `${h.id}: ${h.text.length} characters`);
    assert.ok(/[.?]$/.test(h.text), `${h.id} ends a sentence`);
    if (h.key != null) assert.equal(typeof h.key, 'string', h.id);
  }
  assert.equal(new Set(OBJECTIVES.map((o) => o.id)).size, OBJECTIVES.length, 'objective ids are unique');
  assert.equal(OBJECTIVES.length, 6);
  assert.equal(GUIDE_LINES.length, 3);
  assert.ok(reg.ancestry[FIRST_BUILD.ancestry] && reg.calling[FIRST_BUILD.calling], 'the recommended first build exists');
});

test('every when() runs against a stub game without throwing', () => {
  const stubs = [
    {},
    { s: {}, player: {} },
    { s: { turn: 0, depth: 0, monsters: [], items: [], log: [] }, player: { hp: 10, maxHp: 10, oil: 900, dial: 2, status: {}, inv: [] }, level: null, reg: { monster: {}, item: {} } },
    { s: { turn: 3, depth: 4, monsters: [{ type: 'x', x: 0, y: 0 }], items: [{ type: 'y', x: 0, y: 0 }] }, player: { hp: 1, maxHp: 10, oil: 0, dial: 3, status: { poison: 2, burning: 1 }, inv: [{ type: 'y' }] }, reg: { monster: {}, item: {} },
      level: { w: 2, h: 2, tiles: [0, 1, 1, 1], seen: [1, 1, 1, 1] }, vis: [1, 1, 1, 1], visibleMonsters() { return this.s.monsters; } },
  ];
  for (const g of stubs) for (const h of HINTS) for (const e of EVENTS) {
    assert.doesNotThrow(() => h.when(g, e), `${h.id} threw on a stub`);
  }
});

test('every when() runs against real games in town and below, and pickHint finds something to say', () => {
  let found = 0;
  for (const [seed, depth] of [['h1', 0], ['h2', 1], ['h3', 4], ['h4', 7], ['h5', 11], ['h6', 15]]) {
    const g = run(seed, emptyChronicle(), depth);
    g.computeFov?.();
    for (const h of HINTS) for (const e of EVENTS) assert.doesNotThrow(() => h.when(g, e), `${h.id} threw at depth ${depth}`);
    // Make the obvious ones true: low health, low oil.
    g.player.hp = 1;
    if (pickHint(g, [])) found++;
  }
  assert.ok(found >= 4, `hints found in ${found} of 6 games`);
});

test('a hint shows once per lifetime: the run remembers it, and so does the Chronicle', () => {
  const g = run('once');
  g.player.hp = 2; // below half
  const h = pickHint(g, []);
  assert.ok(h, 'a hint for low health');
  assert.equal(h.id, 'hp-half');
  showHint(g, h);
  assert.ok(hintSeen(g, 'hp-half'));
  assert.equal(g.s.log[g.s.log.length - 1].cls, 'hint');
  assert.equal(g.s.log[g.s.log.length - 1].text, h.text);
  // Long after, it still does not come back in this run.
  g.s.turn += HINT_GAP * 3;
  assert.notEqual(pickHint(g, [])?.id, 'hp-half');
  // The run ends; the Chronicle keeps it.
  const { chron } = advanceChronicle(emptyChronicle(), g.summary(), g.s.chronOut);
  assert.equal(chron.hints['hp-half'], true);
  // A new run with that Chronicle never shows it.
  const g2 = run('once-again', chron);
  g2.player.hp = 2;
  assert.notEqual(pickHint(g2, [])?.id, 'hp-half');
  assert.ok(hintSeen(g2, 'hp-half'));
});

test(`at most one hint every ${HINT_GAP} turns`, () => {
  const g = run('spacing');
  g.player.hp = 2;
  const first = pickHint(g, []);
  assert.ok(first);
  showHint(g, first);
  const t0 = g.s.turn;
  g.player.oil = 10; // another hint is now true (oil runs low)
  for (const dt of [0, 1, 10, HINT_GAP - 1]) {
    g.s.turn = t0 + dt;
    assert.equal(pickHint(g, [{ t: 'tell' }]), null, `nothing ${dt} turns later`);
  }
  g.s.turn = t0 + HINT_GAP;
  const next = pickHint(g, [{ t: 'tell' }]);
  assert.ok(next, `a hint ${HINT_GAP} turns later`);
  assert.equal(next.id, 'tell', 'urgent hints come first');
  assert.notEqual(next.id, first.id);
});

test('hints are off when asked, silent on a finished run, and never touch the random numbers', () => {
  const g = run('quiet');
  g.player.hp = 2;
  assert.equal(pickHint(g, [], { off: true }), null);
  const before = g.rng.s;
  const lines = g.s.log.length;
  pickHint(g, [{ t: 'tell' }, { t: 'spot' }]);
  assert.equal(g.rng.s, before, 'pickHint draws no random numbers');
  assert.equal(g.s.log.length, lines, 'pickHint writes nothing');
  g.s.over = true;
  assert.equal(pickHint(g, []), null);
});

test('event hints fire from the effects of an action', () => {
  const g = run('events');
  assert.equal(pickHint(g, [{ t: 'tell', cells: [] }])?.id, 'tell');
  const g2 = run('events2');
  assert.equal(pickHint(g2, [{ t: 'spot', x: 1, y: 1 }])?.id, 'trap');
  const g3 = run('events3');
  assert.equal(pickHint(g3, [{ t: 'callout', text: 'STAGGERED', x: 0, y: 0 }])?.id, 'stagger');
});

test('a mod adds a hint through the "hints" filter', () => {
  const r = makeRegistry();
  (r.filters.hints ||= []).push((g, list) => [...list, { id: 'mod-test', when: (game, e) => e?.t === 'modthing', text: 'A thing from a mod. Poke it.' }]);
  const g = new Game(r).newRun('modhint', 'wanderer', { chronicle: emptyChronicle() });
  g.enterLevel(1);
  assert.ok(hintList(g).some((h) => h.id === 'mod-test'));
  assert.equal(pickHint(g, [{ t: 'modthing' }])?.id, 'mod-test');
});

test('the Keys tab is generated from the keymap and covers every mapped action', () => {
  const actions = [...new Set(Object.values(KEYMAP))];
  const rows = keyRows(KEYMAP);
  assert.deepEqual(rows.map((r) => r.action).sort(), actions.slice().sort());
  for (const r of rows) assert.ok(r.keys.length && r.text, r.action);
  for (const [key, act] of Object.entries(KEYMAP)) assert.ok(rows.find((r) => r.action === act).keys.length >= 1, key);
  const html = HELP_TABS.find((t) => t.id === 'keys').html({ keymap: KEYMAP });
  for (const a of actions) assert.ok(html.includes(`data-action="${a}"`), `row for ${a}`);
  // Every action the game maps today has its own words, not the fallback.
  for (const a of actions) assert.ok(KEY_TEXT[a], `KEY_TEXT has ${a}`);
  // An action nobody has described still gets a row; UI.keyHelp words win over the fallback.
  const more = keyRows({ ...KEYMAP, '~': 'tidyPack' });
  assert.equal(more.find((r) => r.action === 'tidyPack').text, 'Tidy Pack.');
  assert.equal(keyRows({ '~': 'tidyPack' }, { tidyPack: 'Tidy your pack.' })[0].text, 'Tidy your pack.');
  assert.deepEqual(keyRows({ ' ': 'wait', '.': 'wait' })[0].keys, ['space', '.']);
});

test('six help tabs, each short, in the game’s spelling', () => {
  assert.deepEqual(HELP_TABS.map((t) => t.name), ['Basics', 'The Lantern', 'The City', 'Fighting', 'Keys', 'Between Runs']);
  for (const t of HELP_TABS) {
    const words = tabText(t, { keymap: KEYMAP }).split(' ').length;
    assert.ok(words > 40 && words < (t.id === 'keys' ? 400 : 280), `${t.name}: ${words} words`);
  }
});

test('no American spellings, and nothing from systems that do not exist yet', () => {
  const banned = /\b(color|colors|colored|armor|armored|gray|grey-?ish|center|centered|favorite|honor|theater)\b/i;
  const later = /\b(flash|lance|spill|lightview|ink|inkdark|remnants?|echoes|codex)\b/i;
  for (const text of playerTexts()) {
    assert.ok(!banned.test(text), `American spelling in: ${text.slice(0, 80)}`);
    assert.ok(!later.test(text), `mentions a later system: ${text.slice(0, 80)}`);
    assert.ok(!/!\s*$/.test(text), `no exclamation marks: ${text.slice(0, 60)}`);
  }
});

test('personal bests from the Chronicle records', () => {
  const recs = [
    { deepest: 4, score: 900, turn: 800, won: false, name: 'A' },
    { deepest: 15, score: 5200, turn: 9000, won: true, name: 'B' },
    { deepest: 15, score: 6100, turn: 7000, won: true, name: 'C' },
    { deepest: 2, score: 100, turn: 50, won: false, name: 'D' },
  ];
  const b = personalBests(recs);
  assert.equal(b.deepest.deepest, 15);
  assert.equal(b.score.name, 'C');
  assert.equal(b.fastest.turn, 7000, 'only wins count for the fastest');
  assert.deepEqual(personalBests([]), { deepest: null, score: null, fastest: null });
});

test('attribute tooltips give the numbers', () => {
  assert.match(attrLine('might', 12), /\+1 melee damage/);
  assert.match(attrLine('agility', 13), /\+6 accuracy, \+6 dodge/);
  assert.match(attrLine('wits', 14), /12% less oil burnt/);
  assert.match(attrLine('grit', 8), /−4 health/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
