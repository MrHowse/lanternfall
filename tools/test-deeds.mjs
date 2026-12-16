#!/usr/bin/env node
// The Warden remembers more (roadmap group 10, long game III, item 6: the
// counterweight): src/deeds.js, the deeds in src/data/warden-memory.js
// (WARDEN_DEED_ADAPT, WARDEN_DEEDS), applied in wardenWakes (src/lamps.js).
// Long-game feats (every lamp relit, the Ledger's top title, a kept lamp) each
// give the Warden WARDEN_DEEDS.hp more health, after the callings it remembers.
// Also the veteran fixture they need (tools/chronicle-fixtures.mjs).
// Run with: node tools/test-deeds.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import mods from '../mods/index.js';
import { emptyChronicle, advanceChronicle, normaliseChronicle } from '../src/chronicle.js';
import {
  WARDEN_ADAPT, WARDEN_DEEDS, WARDEN_DEED_ADAPT, LEDGER_DEED_AT, HALL_GREETING, wardenDeeds, addWardenDeed, deedLearnLine,
} from '../src/data/warden-memory.js';
import { LEDGER_TITLES, LEDGER_KINDS } from '../src/data/ledger.js';
import { TUNING, applyTune } from '../src/data/tuning.js';
import { tellDeeds } from '../src/deeds.js';
import { nightCardLines, NIGHT_LINES, NIGHT_KEEP, installChronicleUi, onceLine } from '../src/ui-chronicle.js';
import { installSavesUi } from '../src/ui-saves.js';
import { LEDGER_TEXT } from '../src/data/ledger.js';
import { STALL_TEXT } from '../src/data/stalls.js';
import { CARRIED_TEXT } from '../src/data/carried.js';
import { CANDLE_TEXT } from '../src/data/candles.js';
import { REMNANT_TEXT } from '../src/data/remnants.js';
import { foldWardenLines, learnLine } from '../src/data/warden-memory.js';
import { foldKeptLines } from '../src/kept.js';
import { KEPT_TEXT } from '../src/data/kept.js';
import { TIER_TEXT } from '../src/data/warden-tiers.js';
import { lampRegister, LAMP_COUNT } from '../src/lamps.js';
import { openLoadouts, loadoutsOf } from '../src/mastery.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { chronicleFor, veteranChronicle, veteranLamps, veteranContract, v1VeteranText } from './chronicle-fixtures.mjs';
import { makeRegistry, botBuild, BEHAVIOUR_FLAGS, playRun, chronicleAtTier } from './sim.mjs';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
// Run fn with WARDEN_DEEDS changed, then put it back.
function withDeeds(change, fn) {
  const was = { ...WARDEN_DEEDS };
  Object.assign(WARDEN_DEEDS, change);
  try { return fn(); } finally { Object.assign(WARDEN_DEEDS, was); }
}

const vet = chronicleFor('veteran', reg);
// A Chronicle with only what one deed needs.
const cityChron = () => { const c = emptyChronicle(); c.flags.lampsAll = 7; return c; };
const ledgerChron = (n = LEDGER_DEED_AT) => { const c = emptyChronicle(); c.ledger.finished = n; return c; };
const keptChron = () => { const c = emptyChronicle(); c.keptLamps = { 4: { nights: 1, night: 3, by: 'Ada' } }; return c; };
const allChron = () => { const c = cityChron(); c.ledger.finished = 30; c.keptLamps = keptChron().keptLamps; return c; };
// Wake the hall's Warden on `seed` from `chron`; opts go to newRun; set(g) before the hall.
function hall(chron, opts = {}, set = null, r = reg) {
  const g = new Game(r);
  set?.(g);
  g.newRun(opts.seed || 'deeds-1', botBuild(r, opts.seed || 'deeds-1', { calling: 'wanderer' }), { chronicle: structuredClone(chron), ...opts });
  set?.(g);
  g.enterLevel(15, { arrive: 'down' });
  return { g, m: g.warden() };
}
const hp = (chron, opts, set, r) => hall(chron, opts, set, r).m.maxHp;
const base = hp(emptyChronicle());

test('wardenDeeds: none on an empty Chronicle; each deed from what it needs, in order', () => {
  assert.deepEqual(wardenDeeds(emptyChronicle()), []);
  assert.deepEqual(wardenDeeds(cityChron()), ['@city']);
  assert.deepEqual(wardenDeeds(ledgerChron()), ['@ledger']);
  assert.deepEqual(wardenDeeds(ledgerChron(LEDGER_DEED_AT - 1)), [], 'one short of the top title');
  assert.equal(LEDGER_DEED_AT, LEDGER_TITLES[LEDGER_TITLES.length - 1][0]);
  assert.deepEqual(wardenDeeds(keptChron()), ['@vigil']);
  assert.deepEqual(wardenDeeds(allChron()), ['@city', '@ledger', '@vigil']);
  assert.deepEqual(Object.keys(WARDEN_DEED_ADAPT).slice(0, 3), ['@city', '@ledger', '@vigil']);
  // Junk never throws.
  for (const junk of [null, undefined, 5, 'x', { flags: 3, ledger: 'x', keptLamps: [1] }]) assert.deepEqual(wardenDeeds(junk), []);
  // The register's own mark: all thirteen relit.
  let c = emptyChronicle();
  for (let n = 0; n < LAMP_COUNT; n++) c = advanceChronicle(c, { name: 'Ada', deepest: 3, date: 0 }, [{ t: 'lampLit', depth: 2 + n }]).chron;
  assert.equal(lampRegister(c).ever, LAMP_COUNT);
  assert.ok(wardenDeeds(c).includes('@city'));
});

test('a kept lamp is a deed only where kept lamps are on (not today’s descent, a walked road, memories off, --no-vigils)', () => {
  const on = new Game(reg).newRun('dk', 'wanderer', { chronicle: keptChron() });
  assert.deepEqual(wardenDeeds(on.s.chron, on), ['@vigil']);
  const daily = new Game(reg).newRun('dk', 'wanderer', { chronicle: keptChron(), daily: true });
  assert.deepEqual(wardenDeeds(daily.s.chron, daily), []);
  const off = new Game(reg); off.noVigils = true; off.newRun('dk', 'wanderer', { chronicle: keptChron() });
  assert.deepEqual(wardenDeeds(off.s.chron, off), []);
});

test('health: base + callings + hp for each deed, after the callings; at most WARDEN_DEEDS.max', () => {
  assert.deepEqual(TUNING.WARDEN_DEEDS, WARDEN_DEEDS);
  const city = hall(cityChron());
  assert.equal(city.m.maxHp, base + WARDEN_DEEDS.hp);
  assert.equal(city.m.hp, city.m.maxHp);
  assert.deepEqual(city.m.deeds, ['@city']);
  const all = hall(allChron());
  assert.equal(all.m.maxHp, base + 3 * WARDEN_DEEDS.hp);
  assert.deepEqual(all.m.deeds, ['@city', '@ledger', '@vigil']);
  // The veteran: three callings, then the three deeds, all listed.
  const v = hall(vet);
  const noDeeds = hall(vet, {}, (g) => { g.noDeeds = true; });
  assert.equal(v.m.maxHp, noDeeds.m.maxHp + 3 * WARDEN_DEEDS.hp);
  assert.deepEqual(v.m.remembers, [...noDeeds.m.remembers, ...['@city', '@ledger', '@vigil'].map((id) => WARDEN_DEED_ADAPT[id].who)]);
  assert.equal(noDeeds.m.deeds, undefined);
  // max
  withDeeds({ max: 2 }, () => {
    const two = hall(allChron());
    assert.deepEqual(two.m.deeds, ['@city', '@ledger']);
    assert.equal(two.m.maxHp, base + 2 * WARDEN_DEEDS.hp);
  });
  withDeeds({ max: 0 }, () => assert.equal(hp(allChron()), base));
  withDeeds({ hp: 40 }, () => assert.equal(hp(cityChron()), base + 40));
});

test('the hall says each deed, greeting first when it remembers no calling', () => {
  const { g } = hall(allChron());
  const text = g.s.log.map((l) => l.text);
  const i = text.findIndex((t) => t.startsWith(HALL_GREETING));
  assert.ok(i >= 0, 'greeted');
  assert.equal(text[i], `${HALL_GREETING} ${WARDEN_DEED_ADAPT['@city'].line}.`);
  assert.equal(text[i + 1], `${WARDEN_DEED_ADAPT['@ledger'].line}.`);
  assert.equal(text[i + 2], `${WARDEN_DEED_ADAPT['@vigil'].line}.`);
  // With callings remembered, the greeting stays on the first calling.
  const v = hall(vet).g.s.log.map((l) => l.text);
  assert.equal(v.filter((t) => t.startsWith(HALL_GREETING)).length, 1);
  assert.ok(!v.find((t) => t.startsWith(HALL_GREETING)).includes(WARDEN_DEED_ADAPT['@city'].line));
  assert.ok(v.includes(`${WARDEN_DEED_ADAPT['@city'].line}.`));
});

test('no deeds on a walked road, in today’s descent or with game.noDeeds', () => {
  assert.equal(hp(allChron(), {}, (g) => { g.noDeeds = true; }), base);
  const walked = new Game(reg).newRun('deeds-1', botBuild(reg, 'deeds-1', { calling: 'wanderer' }), { chronicle: allChron() });
  walked.s.walk = { seed: 'deeds-1' };
  walked.enterLevel(15, { arrive: 'down' });
  assert.equal(walked.warden().maxHp, base);
  assert.equal(walked.warden().deeds, undefined);
  // Today's descent meets no deeds, as it meets no callings (the same night for everyone).
  const daily = hall(allChron(), { daily: true });
  assert.equal(daily.m.deeds, undefined);
  assert.equal(daily.m.maxHp, base);
});

test('the cantor tells the health the hall will have: deeds and the tier count (wardenHpTonight; merged with the dev branch fix light-2)', () => {
  for (const tier of [0, 1, 2]) {
    const g = new Game(reg);
    g.newRun('deeds-cantor', { ...botBuild(reg, 'deeds-cantor', { calling: 'wanderer' }), tier }, { chronicle: chronicleAtTier(structuredClone(vet), tier) });
    g.s.lamps = { 2: true, 5: true };
    assert.equal(g.wardenTier(), tier);
    const said = g.wardenHpTonight();
    g.enterLevel(15, { arrive: 'down' });
    assert.deepEqual(g.warden().deeds, ['@city', '@ledger', '@vigil']);
    assert.equal(said, g.warden().maxHp, `tier ${tier}`);
  }
});

test('the cantor names the deeds too, after the callings, as the hall does (fourth hunt tiers-1)', () => {
  const cantor = (chron) => {
    const g = new Game(reg).newRun('deeds-cantor', botBuild(reg, 'deeds-cantor', { calling: 'wanderer' }), { chronicle: structuredClone(chron) });
    g.enterLevel(6);
    const n = g.s.log.length;
    assert.ok(g.parleyGive({ do: 'warden' }, null));
    const said = g.s.log.slice(n).map((l) => l.text).join(' ');
    g.enterLevel(15, { arrive: 'down' });
    return { said, m: g.warden() };
  };
  for (const c of [keptChron(), ledgerChron(), allChron(), vet]) {
    const { said, m } = cantor(c);
    assert.ok(m.deeds?.length, 'the hall has deeds');
    assert.equal(said, REMNANT_TEXT.warden(m.maxHp, m.remembers), 'the same names, in the same order');
    assert.ok(!/remembers nobody/.test(said));
  }
  // A sapper won once: the calling, then the deed.
  const sap = cityChron(); sap.wardenMemory = ['sapper'];
  assert.match(cantor(sap).said, new RegExp(`It remembers ${WARDEN_ADAPT.sapper.who}, ${WARDEN_DEED_ADAPT['@city'].who}\\.`));
  // No deeds and no callings: still nobody.
  assert.match(cantor(emptyChronicle()).said, /It remembers nobody/);
});

test('--tune WARDEN_DEEDS.hp=0 gives the health of no deeds', () => {
  const was = WARDEN_DEEDS.hp;
  try {
    assert.match(applyTune('WARDEN_DEEDS.hp=0'), /WARDEN_DEEDS\.hp/);
    assert.equal(hp(vet), hp(vet, {}, (g) => { g.noDeeds = true; }));
    assert.deepEqual(hall(vet).m.deeds, ['@city', '@ledger', '@vigil'], 'still remembered, and still said');
  } finally { WARDEN_DEEDS.hp = was; }
});

test('the Night card tells a deed once, the first night it holds; the night is kept in flags.wardenDeeds', () => {
  const lit = (d) => ({ t: 'lampLit', depth: d });
  let c = emptyChronicle(), lines = [];
  for (let n = 0; n < LAMP_COUNT; n++) {
    const r = advanceChronicle(c, { name: 'Ada', deepest: 3, date: 0 }, [lit(2 + n)]);
    c = r.chron; lines.push(...r.changes);
  }
  // The first relight keeps a lamp: the kept lamp's deed that night.
  assert.equal(c.flags.wardenDeeds['@vigil'], 1);
  assert.equal(c.flags.wardenDeeds['@city'], LAMP_COUNT);
  assert.equal(lines.filter((l) => l === deedLearnLine('@city')).length, 1);
  assert.equal(lines.filter((l) => l === deedLearnLine('@vigil')).length, 1);
  const r = advanceChronicle(c, { name: 'Ada', deepest: 3, date: 0 }, [lit(4)]);
  assert.ok(!r.changes.includes(deedLearnLine('@city')), 'once only');
  assert.equal(r.chron.flags.wardenDeeds['@city'], LAMP_COUNT, 'its night is kept');
  assert.equal(deedLearnLine('@ledger'), `The Warden will remember ${WARDEN_DEED_ADAPT['@ledger'].who}.`);
  // An old Chronicle that already has every lamp gets the deed (and its line) at its next night.
  const old = normaliseChronicle({ ...cityChron(), flags: { lampsAll: 3 } });
  assert.equal(old.flags.wardenDeeds, undefined);
  const next = advanceChronicle(old, { name: 'Bo', deepest: 2, date: 0 }, []);
  assert.ok(next.changes.includes(deedLearnLine('@city')));
  // A kept lamp that burns out tonight is no deed: the kept lamps burn first.
  const k = keptChron(); k.night = 3;
  assert.deepEqual(tellDeeds(structuredClone(k)), [deedLearnLine('@vigil')]);
  const out = advanceChronicle(k, { name: 'Bo', deepest: 2, date: 0 }, []);
  assert.equal(out.chron.keptLamps[4], undefined, 'went out');
  assert.ok(!out.changes.includes(deedLearnLine('@vigil')));
});

// A deed is told once, so its line must survive the Night card's line cap.
test('the Night card: what the Warden learns reads as one line, first, so the cap never drops a deed', () => {
  assert.equal(NIGHT_LINES, 4);
  // The night the thirteenth lamp is relit: register, stall, bell and a kept lamp
  // the Warden put out come first in the changes; the deed line still shows.
  let c = emptyChronicle(), r;
  for (let n = 0; n < LAMP_COUNT; n++) {
    r = advanceChronicle(c, { name: 'Ada', calling: 'wanderer', deepest: 2 + n, date: 0 }, [{ t: 'lampLit', depth: 2 + n }]);
    c = r.chron;
  }
  assert.ok(r.changes.length > NIGHT_LINES, r.changes.join(' | '));
  assert.equal(r.changes[r.changes.length - 1], deedLearnLine('@city'), 'the deed is told last tonight');
  const card = nightCardLines(r.changes);
  assert.equal(card.length, NIGHT_LINES);
  assert.equal(card[0], deedLearnLine('@city'));
  // An existing long-time Chronicle's first night: lamps going out, and all three deeds at once.
  const old = structuredClone(vet); delete old.flags.wardenDeeds;
  const first = advanceChronicle(old, { name: 'Ada', calling: 'wanderer', deepest: 6, date: 0 }, [{ t: 'lampLit', depth: 6 }]);
  const told = Object.keys(first.chron.flags.wardenDeeds);
  assert.deepEqual(told, ['@city', '@ledger', '@vigil']);
  const shown = nightCardLines(first.changes);
  assert.ok(shown.length <= NIGHT_LINES);
  const who = told.map((id) => WARDEN_DEED_ADAPT[id].who);
  assert.equal(shown[0], `The Warden will remember ${who[0]}, ${who[1]} and ${who[2]}.`);
  assert.equal(shown.filter((l) => /has gone out|have gone out/.test(l)).length, first.changes.filter((l) => /^The Warden reached/.test(l)).length + 1, 'lamps left alone that go out read as one line');
  // The winner's calling joins the same line; the tier line is not folded in.
  const tier = TIER_TEXT.opens(1);
  assert.deepEqual(foldWardenLines(['a', learnLine('wanderer'), tier, deedLearnLine('@city')]),
    [`The Warden will remember ${learnLine('wanderer').slice(25, -1)} and ${WARDEN_DEED_ADAPT['@city'].who}.`, tier, 'a'], 'the tier line is told once too: second (fourth hunt tiers-2)');
  assert.deepEqual(foldWardenLines(['a', 'b']), ['a', 'b']);
  // Kept lamps going out on one night: one line, in place of the first; the Warden's own stays.
  assert.deepEqual(foldKeptLines(['x', KEPT_TEXT.dimmedOut(5), KEPT_TEXT.out(11), KEPT_TEXT.out(12), 'y', KEPT_TEXT.out(13)]),
    ['x', KEPT_TEXT.dimmedOut(5), 'The lamps at depths 11, 12 and 13 have gone out.', 'y']);
  assert.deepEqual(foldKeptLines([KEPT_TEXT.out(4)]), [KEPT_TEXT.out(4)]);
  assert.match(root('src/ui-chronicle.js'), /const lines = nightCardLines\(this\.nightChanges\)/);
});

test('a Night card never shown keeps its once-only news for the next one, once, and no more than NIGHT_KEEP lines (fourth hunt deeds-2)', () => {
  class Fake { constructor() { this.chron = emptyChronicle(); this.reg = reg; this.meta = {}; } chronicle() { return this.chron; } storeChronicle() { return true; } }
  installChronicleUi(Fake);
  const ui = new Fake();
  const run = (seed, events) => { const g = new Game(reg).newRun(seed, botBuild(reg, seed, { calling: 'wanderer' }), { chronicle: ui.chronicle() }); g.s.chronOut = events; return g; };
  // Night 1: a first relight keeps a lamp, so the Warden learns the kept lamp's deed.
  ui.advanceChronicle(run('skip-1', [{ t: 'lampLit', depth: 3 }]));
  assert.ok(ui.nightChanges.includes(deedLearnLine('@vigil')));
  assert.equal(ui.chron.flags.wardenDeeds['@vigil'], 1, 'marked told');
  // 'Same seed and character again' shows no card. Night 2: the lamp goes out.
  ui.advanceChronicle(run('skip-2', []));
  assert.ok(ui.nightChanges.includes(deedLearnLine('@vigil')), 'kept for the next card');
  assert.ok(!ui.nightChanges.some((l) => /burns for the first time/.test(l)), 'night 1\'s other news was that night\'s');
  assert.ok(ui.nightChanges.some((l) => /has gone out/.test(l)), 'night 2\'s own news');
  assert.equal(nightCardLines(ui.nightChanges)[0], deedLearnLine('@vigil'));
  // The same game folded twice adds nothing; a line is never there twice.
  const g3 = run('skip-3', []);
  ui.advanceChronicle(g3); ui.advanceChronicle(g3);
  assert.equal(ui.nightChanges.filter((l) => l === deedLearnLine('@vigil')).length, 1);
  // Many skipped cards: at most NIGHT_KEEP once-only lines wait.
  ui.nightChanges = Array.from({ length: 40 }, (_, i) => `The Warden will remember test ${i}.`);
  ui.advanceChronicle(run('skip-4', []));
  assert.ok(ui.nightChanges.length <= NIGHT_KEEP + 3, ui.nightChanges.length);
  assert.ok(ui.nightChanges.includes('The Warden will remember test 39.'), 'the latest kept');
  // Shown once, then gone.
  const was = globalThis.document;
  globalThis.document = { getElementById: () => ({}) };
  try {
    let html = '';
    ui.openModal = (h) => { html = h; };
    ui.showNightCard(() => {});
    assert.match(html, /test 39/);
    assert.equal(ui.nightChanges, null);
    assert.equal(ui.nightPage, null);
  } finally { globalThis.document = was; }
  ui.advanceChronicle(run('skip-5', []));
  assert.ok(!ui.nightChanges.some((l) => /test \d+/.test(l)), 'never shown twice');
});

test('the Night card never cuts a once-only line, however many wait (fourth hunt review of deeds-2)', () => {
  const once = [deedLearnLine('@vigil'), TIER_TEXT.opens(1), LEDGER_TEXT.titled('a known hand', 3),
    STALL_TEXT.opens('the Cellarways'), CARRIED_TEXT.titled('Mott', 'the Lamp-eater', 3), ...Object.values(CANDLE_TEXT.milestone)];
  assert.ok(once.every(onceLine), 'each is a once-only line');
  const card = nightCardLines(['a', 'b', 'c', 'd', 'e', ...once]);
  assert.ok(once.length > NIGHT_LINES);
  assert.deepEqual(card, once, 'all of them, and none of the night\'s other news past the cap');
  assert.deepEqual(nightCardLines(['a', 'b', 'c', 'd', 'e', once[1]]), [once[1], 'a', 'b', 'c'], 'the cap holds for the rest');
});

test('Import and Undo import drop a skipped Night card\'s news: it was the old Chronicle\'s (fourth hunt review of deeds-2)', () => {
  class Fake { constructor() { this.chron = emptyChronicle(); this.reg = reg; this.meta = {}; } storeChronicle() { return true; } }
  installChronicleUi(Fake); installSavesUi(Fake);
  const ui = new Fake();
  const run = (seed, events) => { const g = new Game(reg).newRun(seed, botBuild(reg, seed, { calling: 'wanderer' }), { chronicle: ui.chronicle() }); g.s.chronOut = events; return g; };
  ui.advanceChronicle(run('drop-1', [{ t: 'lampLit', depth: 3 }]));
  assert.ok(ui.nightChanges.includes(deedLearnLine('@vigil')));
  ui.nightPage = { n: 1, title: 'x', text: 'y' };
  ui.reloadFromStore(); // what importData and undoImport do with the other Chronicle
  assert.equal(ui.nightChanges, null);
  assert.equal(ui.nightPage, null);
  ui.chron = emptyChronicle();
  ui.advanceChronicle(run('drop-2', []));
  assert.ok(!ui.nightChanges.includes(deedLearnLine('@vigil')), 'the old Chronicle\'s deed is not told as this one\'s');
});

test('api.addWardenDeed: a mod adds a deed to its registry; addWardenDeed checks its input', () => {
  const mod = { name: 'test-deed', setup(api) {
    api.addWardenDeed('@test', { line: 'It remembers a test', who: 'a test', when: (c) => !!c?.flags?.testDeed });
    api.addWardenDeed('@armour', { who: 'a shield', when: (c) => !!c?.flags?.testDeed, apply(g, m) { m.memory.armour = (m.memory.armour || 0) + 3; } });
  } };
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [...mods, mod]);
  assert.deepEqual(Object.keys(r.wardenDeeds), ['@city', '@ledger', '@vigil', '@test', '@armour']);
  assert.ok(!WARDEN_DEED_ADAPT['@test'], 'the built-in list is untouched');
  const c = emptyChronicle(); c.flags.testDeed = true;
  const { m } = hall(c, {}, null, r);
  assert.deepEqual(m.deeds, ['@test', '@armour']);
  assert.equal(m.maxHp, base + WARDEN_DEEDS.hp, 'a deed without apply: health; with apply: its own');
  assert.equal(m.memory.armour, 3);
  assert.deepEqual(m.remembers, ['a test', 'a shield']);
  assert.throws(() => addWardenDeed('', { when: () => true }, {}));
  assert.throws(() => addWardenDeed('@x', { who: 'x' }, {}));
  // The pack puts the built-in ones in every registry, in order.
  assert.deepEqual(Object.keys(makeRegistry().wardenDeeds), Object.keys(WARDEN_DEED_ADAPT));
  assert.match(root('src/packs/lamps.js'), /api\.addWardenDeed/);
  assert.match(root('src/game.js'), /addWardenDeed: \(id, def\)/);
});

test('the Warden’s tooltip lists its deeds', () => {
  const { g, m } = hall(allChron());
  const sec = g.describeMonster(m).sections.find((x) => x.id === 'remembers');
  assert.ok(sec, 'an "It remembers" section');
  assert.equal(sec.text, `${WARDEN_DEED_ADAPT['@city'].who[0].toUpperCase()}${WARDEN_DEED_ADAPT['@city'].who.slice(1)}, ${WARDEN_DEED_ADAPT['@ledger'].who}, ${WARDEN_DEED_ADAPT['@vigil'].who}.`);
});

test('the veteran fixture: lamps in turn round all thirteen, a contract a night, every kit, every deed; the same every time', () => {
  assert.deepEqual(veteranLamps(1), [2, 3, 4, 5]);
  assert.deepEqual(veteranLamps(4), [14, 2, 3, 4]);
  assert.equal(vet.flags.lampsAll, 4, 'every lamp by night 4');
  assert.equal(lampRegister(vet).ever, LAMP_COUNT);
  assert.equal(vet.ledger.finished, vet.night, 'one contract a night');
  assert.equal(vet.ledger.title, LEDGER_TITLES.length - 1, 'Ledger-sworn');
  assert.equal(vet.ledger.paid, vet.totals.wins, 'paid on the nights won');
  for (const k of ['slay', 'unique', 'depth', 'relight', ...LEDGER_KINDS]) assert.ok(vet.ledger.kinds[k] >= 1, `a ${k} contract`);
  assert.equal(veteranContract(1), 'slay');
  // Every calling's second kit is open.
  const kits = reg.callings.reduce((n, c) => n + loadoutsOf(c).length, 0);
  assert.ok(kits >= reg.callings.length);
  assert.equal(openLoadouts(reg, vet).length, kits);
  // Kept lamps: last night's four, and the night before's still burning.
  assert.deepEqual(Object.keys(vet.keptLamps).map(Number), [2, 3, 4, 5, 11, 12, 13]);
  assert.deepEqual(wardenDeeds(vet), ['@city', '@ledger', '@vigil']);
  assert.deepEqual(vet.flags.wardenDeeds, { '@vigil': 1, '@city': 4, '@ledger': 25 });
  assert.deepEqual(veteranChronicle(reg), vet, 'the same every time');
  assert.equal(vet.wardenTier?.best || 0, 0, 'no tier played: the bot plays tier 0');
  // veteran-v1 stays frozen: the file has no ledger and only four lamps.
  const v1 = JSON.parse(v1VeteranText());
  assert.equal(v1.ledger, undefined);
  assert.ok(Object.keys(v1.flags?.lamps || {}).length <= 4);
});

test('the bot ignores deeds; --no-deeds is a behaviour flag on the world (game.noDeeds); a run plays the same before the hall', () => {
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-deeds'));
  const seen = [];
  const a = playRun(reg, 'deeds-bot', { calling: 'all', chronicle: structuredClone(vet), maxTurns: 600, onGame: (g) => seen.push(g) });
  const b = playRun(reg, 'deeds-bot', { calling: 'all', chronicle: structuredClone(vet), maxTurns: 600, noDeeds: true, onGame: (g) => seen.push(g) });
  assert.equal(seen[0].noDeeds, false);
  assert.equal(seen[1].noDeeds, true);
  assert.deepEqual([a.turn, a.depth, a.deathBy, a.won], [b.turn, b.depth, b.deathBy, b.won]);
  assert.match(root('tools/sim.mjs'), /deeds, src\/deeds\.js\)\. The bot\s*(\/\/\s*)?ignores it/);
});

test('taught: a hint in the hall, What’s new, Help, and the docs', () => {
  const h = HINTS.find((x) => x.id === 'warden-deed');
  assert.ok(h, 'a warden-deed hint');
  const { g } = hall(allChron());
  assert.equal(h.when(g, { t: 'tick' }), true);
  const none = hall(emptyChronicle()).g;
  assert.equal(h.when(none, { t: 'tick' }), false, 'no deeds, no hint');
  assert.ok(WHATS_NEW.find((b) => b.id === 'lamps').text.includes('the Warden learns your long game'));
  assert.match(WHATS_NEW_ID, /^(longgame-\d+|sweep-\d+|round-\d+)$/); // the merge with the sweep took 'sweep-1' for both
  const between = tabText(HELP_TABS.find((t) => t.id === 'between'), {});
  assert.match(between, /The Warden remembers its last three winners’ callings, and deeds: all thirteen lamps relit, the Ledger’s top title, a kept lamp/);
  assert.ok(between.split(' ').length < 280, `${between.split(' ').length} words`);
  assert.match(between, /Tiers\. On the character sheet after a win/, 'where a tier is picked');
  assert.ok(!/every lamp relit/.test(WHATS_NEW.find((b) => b.id === 'lamps').text + h.text), 'all thirteen, not every lamp');
  assert.match(root('MODDING.md'), /### The Warden remembers more/);
  assert.match(root('MODDING.md'), /addWardenDeed/);
  assert.match(root('MODDING.md'), /WARDEN_DEEDS/);
  assert.match(root('README.md'), /--no-deeds/);
  assert.match(root('CHANGELOG.md'), /The Warden remembers more/);
  assert.match(root('roadmap.md'), /- \[x\] \*\*The Warden remembers more: the counterweight\.\*\*/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
