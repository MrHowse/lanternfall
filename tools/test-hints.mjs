#!/usr/bin/env node
// Tests for the new-player experience: contextual hints (src/hints.js,
// src/data/hints.js), the tabbed help and its Keys tab (src/ui-help.js), and the
// small pure helpers of the guide (src/ui-guide.js).
// Run with: node tools/test-hints.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { HINTS, HINT_GAP, GUIDE_LINES, OBJECTIVES, CHOOSE_WHY, GUIDE_DONE, FIRST_BUILD, GUIDE_TOWN_ONLY, GUIDE_CALL_DOWN, GUIDE_FAR_ABOVE, GUIDE_LINE_GAP } from '../src/data/hints.js';
import { pickHint, showHint, hintSeen, hintList } from '../src/hints.js';
import { HELP_TABS, KEY_TEXT, keyRows, tabText, hasLandmarks } from '../src/ui-help.js';
import { personalBests, attrLine, installGuideUi } from '../src/ui-guide.js';
import { readFileSync } from 'node:fs';
import { emptyChronicle, advanceChronicle } from '../src/chronicle.js';
import { makeRegistry } from './sim.mjs';

// The keymap lives in src/ui.js. If some UI module ever stops loading in Node
// (one that touches the DOM at load time), read the keymap from the source
// instead, so this file still tests what it owns. The warning names the cause.
async function loadKeymap() {
  try { return (await import('../src/ui.js')).KEYMAP; }
  catch (e) {
    console.log(`warn src/ui.js does not load in Node (${e.message.split('\n')[0]}); reading KEYMAP from its source`);
    const src = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
    const lines = src.split('\n').filter((l) => /^(const KEYMAP = \{|Object\.assign\(KEYMAP, \{)/.test(l));
    return new Function(`${lines.join('\n')}\nreturn KEYMAP;`)();
  }
}
const KEYMAP = await loadKeymap();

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
  ...HINTS.map((h) => h.text), ...GUIDE_LINES, GUIDE_CALL_DOWN, GUIDE_FAR_ABOVE, ...OBJECTIVES.map((o) => o.text), GUIDE_DONE, ...Object.values(CHOOSE_WHY),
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

test('a hint with its own gap waits only that long; the rest still wait HINT_GAP', () => {
  const r = makeRegistry();
  (r.filters.hints ||= []).push((g, list) => [
    { id: 'mod-slow', when: (game, e) => e?.t === 'modthing', text: 'Slow.' },
    { id: 'mod-quick', gap: 3, when: (game, e) => e?.t === 'modthing', text: 'Quick.' },
    ...list]);
  const g = new Game(r).newRun('modgap', 'wanderer', { chronicle: emptyChronicle() });
  g.enterLevel(1);
  showHint(g, { id: 'whatever', text: 'x' });
  const t0 = g.s.turn;
  assert.equal(pickHint(g, [{ t: 'modthing' }]), null, 'not at once');
  g.s.turn = t0 + 3;
  assert.equal(pickHint(g, [{ t: 'modthing' }])?.id, 'mod-quick', 'the quick one after its own 3, ahead of the slow one listed first');
  g.s.turn = t0 + HINT_GAP;
  assert.equal(pickHint(g, [{ t: 'modthing' }])?.id, 'mod-slow', 'list order again once the full gap has gone');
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

test('M opens Sound and motion, next to m for mute; it keeps an aim (11c)', () => {
  assert.equal(KEYMAP.M, 'soundsheet');
  assert.equal(KEYMAP.m, 'sound');
  const row = keyRows(KEYMAP).find((r) => r.action === 'soundsheet');
  assert.deepEqual(row.keys, ['M']);
  assert.match(row.text, /Sound and motion/);
  // The look-only lists (aiming, and the end of a run) let it through, and command() handles it.
  const src = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.ok(/case 'soundsheet': this\.showSound/.test(src), 'command() opens the sheet');
  const lookLists = src.match(/\['help', 'sound'[^\]]*\]/g) || [];
  assert.equal(lookLists.length, 3, 'three look-only lists');
  for (const l of lookLists) assert.ok(l.includes("'soundsheet'"), l);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /title="Sound \(m\) · settings \(M\)"/);
  // A focused volume slider still lets m and M (or the keys moved to their actions) through
  // to the sheet (clicking a slider focuses it); tools/test-fixes.mjs (audio-4) presses them.
  assert.ok(src.includes("e.target.type === 'range' && (act === 'sound' || act === 'soundsheet')"), 'm and M pass from a slider');
});

test('nine help tabs, each short, in the game’s spelling', () => {
  assert.deepEqual(HELP_TABS.map((t) => t.name), ['Basics', 'The Lantern', 'The City', 'Fighting', 'Keys', 'Magic and the Chapel', 'Between Runs', 'Emberwell', 'Touch']);
  for (const t of HELP_TABS) {
    const words = tabText(t, { keymap: KEYMAP }).split(' ').length;
    assert.ok(words > 40 && words < (t.id === 'keys' ? 400 : 280), `${t.name}: ${words} words`);
  }
});

test('no American spellings, and nothing from systems that do not exist yet', () => {
  const banned = /\b(color|colors|colored|armor|armored|gray|grey-?ish|center|centered|favorite|honor|theater)\b/i;
  // Systems not built yet: a few with no Lore entry, plus the words of every Lore
  // of Ruin entry still to come (src/data/lore.js, `later`). When a system arrives
  // and registers its entry live, its words drop out of this list by themselves.
  const comingWords = run('banned').loreLaterList().flatMap((e) => e.later);
  assert.ok(comingWords.includes('tide'), 'the Lore still-to-come words are read');
  assert.ok(!comingWords.includes('inkdark'), 'the Inkdark is live (group 6)');
  assert.ok(!comingWords.includes('echoes'), 'echoes are live (group 9)');
  assert.ok(!comingWords.includes('flash') && !comingWords.includes('lance'), 'flash and lance are live (group 6)');
  assert.ok(!comingWords.includes('spill') && !comingWords.includes('lightning'), 'spill and conduction are live (group 4)');
  assert.ok(!comingWords.includes('parley'), 'parley is live: the Remnants (group 9)');
  const later = new RegExp(`\\b(${comingWords.join('|')})\\b`, 'i');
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

// A bare UI with only the guide installed, round a real game (no DOM in Node).
function guideUi(g, { modalOn } = {}) {
  class FakeUI {}
  FakeUI.prototype.after = function () { if (modalOn?.(this.game)) this.modalKey = () => {}; };
  installGuideUi(FakeUI);
  const ui = new FakeUI();
  ui.game = g; ui.meta = {}; ui.toasts = [];
  ui.chron = emptyChronicle();
  ui.chronicle = () => ui.chron; ui.storeChronicle = () => {};
  ui.hintToast = (h) => ui.toasts.push(h.id);
  return ui;
}

test('a hint that comes with a modal waits for the modal to close', () => {
  const g = run('modalhint', emptyChronicle(), 0);
  const ui = guideUi(g, { modalOn: (gg) => !!gg.s.shop });
  const shop = Object.keys(g.reg.shop || {}).find((id) => !g.shopDef?.(id)?.board && !g.shopDef?.(id)?.stash);
  assert.ok(shop, 'a shop to stand in');
  g.s.shop = shop;
  ui.after();
  assert.equal(g.s.hints.seen.shop != null, true, 'the shop hint was picked');
  assert.deepEqual(ui.toasts, [], 'no toast under the open shop');
  assert.equal(ui.heldHint?.id, 'shop');
  g.s.shop = null; ui.modalKey = null; // the shop closes; closeModal calls after()
  ui.after();
  assert.deepEqual(ui.toasts, ['shop'], 'the toast shows once the shop is closed');
  assert.equal(ui.heldHint, null);
});

test('the half-health hint does not promise a potion colour', () => {
  const h = HINTS.find((x) => x.id === 'hp-half');
  assert.ok(!/\b(red|crimson|amber|violet|colour)\b/i.test(h.text), h.text);
  assert.match(h.text, /potion of healing/);
});

test('help teaches lightning in water and the spill key, and landmarks only once they exist', () => {
  const fight = tabText(HELP_TABS.find((t) => t.id === 'fighting'), {});
  assert.ok(/Lightning that strikes something standing in water/.test(fight), 'the lightning-and-water line (group 4)');
  assert.ok(/tinderstick/.test(fight), 'the tinderstick');
  const lantern = tabText(HELP_TABS.find((t) => t.id === 'lantern'), {});
  assert.ok(/spills 60 oil/.test(lantern), 'the spill key in the lantern tab');
  const city = HELP_TABS.find((t) => t.id === 'city');
  assert.equal(/Landmarks\./.test(tabText(city, {})), hasLandmarks({}), 'no landmarks line unless they exist');
  assert.ok(/Landmarks\./.test(tabText(city, { reg: { landmarks: { belfry: {} } } })), 'a landmarks line once the registry has some');
});

test('"Show every hint again" mid-run is not undone when the run ends', () => {
  const g = run('resethint');
  const ui = guideUi(g);
  showHint(g, HINTS.find((h) => h.id === 'unknown-potion'));
  ui.chron.hints = { 'unknown-potion': true, guideOff: true };
  ui.resetHints();
  assert.deepEqual(ui.chron.hints, { guideOff: true }, 'the guide setting survives the reset');
  assert.ok(!g.s.chronOut.some((e) => e.t === 'hint'), 'no hint notes left for the end of the run');
  const { chron } = advanceChronicle(ui.chron, { deepest: 1, turn: g.s.turn }, g.s.chronOut);
  assert.ok(!chron.hints['unknown-potion'], 'it does not come back as seen');
});

test('leaving town early: the lamplighter calls down one line, not the town advice', () => {
  const g = run('leaveearly');
  const ui = guideUi(g);
  g.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: 0 }, hidden: false, done: null };
  const guideLines = () => g.s.log.filter((l) => l.cls === 'guide').map((l) => l.text);
  ui.lamplighter();
  assert.equal(guideLines().length, 1, 'one line on arrival');
  assert.ok(guideLines()[0].startsWith(GUIDE_CALL_DOWN) && guideLines()[0].includes(GUIDE_LINES[0]));
  g.s.turn += 1; ui.lamplighter();
  assert.equal(guideLines().length, 1, 'nothing more for a while');
  g.s.turn += GUIDE_LINE_GAP; ui.lamplighter();
  const all = guideLines();
  assert.equal(all.length, 2);
  for (const i of GUIDE_TOWN_ONLY) assert.ok(!all.some((t) => t.includes(GUIDE_LINES[i])), 'town-only advice is dropped');
  assert.ok(all[1].startsWith(GUIDE_FAR_ABOVE) && all[1].includes(GUIDE_LINES[GUIDE_LINES.length - 1]));
  g.s.turn += 50; ui.lamplighter();
  assert.equal(guideLines().length, 2, 'and then it is done');
  assert.equal(g.s.guide.lamp.said, GUIDE_LINES.length);
});

test('the lamplighter speaks in a bubble in town, never down the stairs (11i)', () => {
  const town = run('bubble-town', emptyChronicle(), 0);
  const ui = guideUi(town); ui.r = {};
  town.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: -100 }, hidden: false, done: null };
  ui.lamplighter();
  const lm = town.s.monsters.find((m) => m.id === town.s.guide.lamp.id);
  assert.ok(lm && lm.type === 'lamplighter', 'a lamplighter came out');
  assert.equal(town.s.guide.lamp.said, 1);
  assert.equal(ui.r.bubble?.id, lm.id, 'the bubble is over that lamplighter');
  assert.equal(ui.r.bubble.text, GUIDE_LINES[0]);
  assert.ok(ui.r.bubble.dur > 0);
  // Called down the stairs: the log has it, no bubble.
  const below = run('bubble-below');
  const ui2 = guideUi(below); ui2.r = {};
  below.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: 0 }, hidden: false, done: null };
  ui2.lamplighter();
  assert.ok(below.s.log.some((l) => l.cls === 'guide'));
  assert.equal(ui2.r.bubble, undefined);
});

test('fixes7 determinism-3: on today\'s descent the guide makes and holds no townsperson, and still says its lines', () => {
  const seed = 'daily-2026-12-15';
  const guided = run(seed, emptyChronicle(), 0), plain = run(seed, emptyChronicle(), 0);
  assert.ok(guided.s.daily);
  const ui = guideUi(guided); ui.r = {};
  guided.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: guided.s.turn }, hidden: false, done: null };
  ui.guideStep([]);
  const town = (g) => JSON.stringify(g.s.monsters.map((m) => [m.id, m.type, m.x, m.y, !!m.status?.asleep]));
  assert.equal(guided.s.nextId, plain.s.nextId, 'no lamplighter made');
  for (let t = 0; t < 60; t++) {
    guided.wait(); plain.wait(); ui.guideStep([]);
    assert.equal(guided.rng.s, plain.rng.s, `the same rolls at turn ${guided.s.turn}`);
  }
  assert.equal(town(guided), town(plain), 'the same town');
  assert.equal(guided.s.nextId, plain.s.nextId);
  assert.equal(guided.s.guide.lamp.said, GUIDE_LINES.length, 'all its lines said');
  assert.equal(guided.s.log.filter((l) => l.cls === 'guide').length, GUIDE_LINES.length);
  assert.equal(ui.r.bubble, undefined, 'no bubble with nobody to say it');
});

test('fixes7 sheets-6: switching the guide off stops it in this descent (card and lamplighter), and a Guided descent still has it', () => {
  const g = run('guide-off', emptyChronicle(), 0);
  const ui = guideUi(g); ui.r = {};
  g.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: g.s.turn }, hidden: false, done: null };
  ui.guideStep([]);
  const L = g.s.guide.lamp, m = g.s.monsters.find((q) => q.id === L.id);
  assert.ok(m?.status?.asleep, 'a lamplighter held to walk over');
  // The switch in Text and hints (or the card's Hide the guide for good).
  ui.setGuideOff(true); ui.packUpGuide();
  const said = g.s.log.filter((l) => l.cls === 'guide').length;
  for (let t = 0; t < 60; t++) { g.wait(); ui.guideStep([]); }
  assert.equal(g.s.log.filter((l) => l.cls === 'guide').length, said, 'no more lines');
  assert.equal(m.status.asleep, undefined, 'the lamplighter goes back to pottering about');
  assert.equal(g.s.guide.hidden, true, 'the card goes');
  assert.ok(ui.tickObjective('descend') === false, 'and ticks nothing');
  const src = readFileSync(new URL('../src/ui-guide.js', import.meta.url), 'utf8');
  assert.match(src, /\$\('rd-guide'\)\.onclick = \(\) => \{ this\.setGuideOff\(!this\.guideOff\(\)\); if \(this\.guideOff\(\)\) this\.packUpGuide\(\);/);
  assert.match(src, /\$\('guide-off'\)\.onclick = \(\) => \{ this\.setGuideOff\(true\); this\.packUpGuide\(\);/);
  // With the guide off for good, Guided descent from the title still brings it, lines and all.
  const g2 = run('guide-off-2', emptyChronicle(), 0);
  const ui2 = guideUi(g2); ui2.r = {}; ui2.chron = ui.chron;
  assert.equal(ui2.guideOff(), true);
  ui2.wantGuide = true; assert.equal(ui2.guidedNext(), true);
  g2.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: g2.s.turn }, hidden: false, done: null };
  for (let t = 0; t < 60; t++) { g2.wait(); ui2.guideStep([]); }
  assert.equal(g2.s.guide.lamp.said, GUIDE_LINES.length, 'all its lines said');
});

test('fixes7 sheets-6 review: switching the guide Off and On again in the same descent leaves it running', () => {
  const g = run('guide-offon', emptyChronicle(), 0);
  const ui = guideUi(g); ui.r = {};
  g.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: g.s.turn }, hidden: false, done: null };
  ui.guideStep([]);
  const L = g.s.guide.lamp, m = g.s.monsters.find((q) => q.id === L.id);
  // The switch in Text and hints, pressed twice (as its handler does).
  ui.setGuideOff(true); ui.packUpGuide();
  ui.setGuideOff(false); ui.unpackGuide();
  assert.equal(ui.guideOff(), false);
  assert.deepEqual([g.s.guide.hidden, !!g.s.guide.quiet, g.s.guide.done, L.said, g.s.guide.packed], [false, false, null, 0, undefined], 'as it was');
  for (let t = 0; t < 60; t++) { g.wait(); ui.guideStep([]); }
  assert.equal(L.said, GUIDE_LINES.length, 'all its lines said');
  assert.ok(g.s.log.some((l) => l.cls === 'guide'), 'lines in the log');
  assert.equal(m.status.asleep, undefined, 'and the lamplighter let go once done');
  assert.ok(ui.tickObjective('descend'), 'the objectives still tick');
  // Off in one sitting, saved and loaded, On in another: still undone. A card hidden with × stays hidden.
  const g3 = run('guide-offon-2', emptyChronicle(), 0);
  const ui3 = guideUi(g3); ui3.r = {}; ui3.chron = ui.chron;
  g3.s.guide = { obj: {}, lamp: { id: null, said: 1, at: g3.s.turn, start: g3.s.turn }, hidden: true, done: null };
  ui3.setGuideOff(true); ui3.packUpGuide();
  g3.s.guide = JSON.parse(JSON.stringify(g3.s.guide));
  ui3.setGuideOff(false); ui3.unpackGuide();
  assert.deepEqual([g3.s.guide.hidden, !!g3.s.guide.quiet, g3.s.guide.done, g3.s.guide.lamp.said], [true, false, null, 1]);
  const src = readFileSync(new URL('../src/ui-guide.js', import.meta.url), 'utf8');
  assert.match(src, /if \(this\.guideOff\(\)\) this\.packUpGuide\(\); else this\.unpackGuide\(\);/, 'the switch undoes it');
});

test('no hint in the turn the lamplighter speaks', () => {
  const g = run('onevoice');
  const ui = guideUi(g);
  g.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: 0 }, hidden: false, done: null };
  g.player.hp = 1; // the half-health hint would fire
  ui.after();
  assert.ok(g.s.log.some((l) => l.cls === 'guide'));
  assert.ok(!g.s.log.some((l) => l.cls === 'hint'), 'the hint waits');
  g.s.turn += 1; ui.after();
  assert.ok(g.s.log.some((l) => l.cls === 'hint'), 'and comes a turn later');
});

test('the sleeper hint waits while anything in view hunts you', () => {
  const sleeper = HINTS.find((h) => h.id === 'sleeper');
  const stub = (mons) => ({ reg, s: { turn: 7, depth: 3, monsters: mons, items: [] }, player: { x: 1, y: 1, dial: 2, inv: [] },
    level: { w: 4, h: 4, tiles: new Array(16).fill(0) }, vis: new Uint8Array(16), visibleMonsters: () => mons });
  const rat = (o) => ({ type: 'rat', x: 2, y: 2, status: {}, asleep: false, hunting: false, ...o });
  assert.equal(sleeper.when(stub([rat({ asleep: true })]), { t: 'tick' }), true, 'a plain sleeper, nothing hunting');
  assert.equal(sleeper.when(stub([rat({ status: { asleep: 5 }, hunting: true })]), { t: 'tick' }), false, 'slept by a spell but still hunting you');
  assert.equal(sleeper.when(stub([rat({ asleep: true }), rat({ x: 3, hunting: true })]), { t: 'tick' }), false, 'a sleeper beside a hunter');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
