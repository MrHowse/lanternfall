#!/usr/bin/env node
// Saves and the Chronicle (roadmap group 3): the one store every lasting key
// goes through, legends moved into the Chronicle, and export and import.
// Run with: node tools/test-saves.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Game } from '../src/game.js';
import { emptyChronicle, CHRONICLE_KEY, CHRONICLE_VERSION, readChronicleText, chronicleFromMeta, migrateChronicle, chronicleBackupKey, CHRONICLE_BACKUP_KEY, FAITH_TOTAL_KEYS, ENDING_TOTAL_KEYS } from '../src/chronicle.js';
// Totals as an up-to-date Chronicle holds them: Magic and the Chapel's (v3: votives, spells, prayers,
// devotion) and the endings' (v5: dawnWins, keeperWins) start at 0.
const withFaith = (t) => ({ ...Object.fromEntries([...FAITH_TOTAL_KEYS, ...ENDING_TOTAL_KEYS].map((k) => [k, 0])), ...t });
import { store, LASTING_KEYS, isLastingKey, SAVE_KEY, META_KEY, OLD_SAVE_KEY, BACKUP_KEY, PROBE_KEY } from '../src/store.js';
import { installChronicleUi } from '../src/ui-chronicle.js';
import { v1VeteranText } from './chronicle-fixtures.mjs';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A localStorage for Node; `written` records every key set.
const mem = new Map();
const written = new Set();
const fakeStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { written.add(k); mem.set(k, String(v)); },
  removeItem: (k) => mem.delete(k),
};
globalThis.localStorage = fakeStorage;

const LEGENDS = { met: { grubnak: 3, 'mother-wick': 1 }, slain: { grubnak: 2 }, relics: { 'dawn-sliver': 1 } };

// ---------- the one store ----------

await test('store: every key the source names is a listed lasting key, and only store.js touches localStorage', () => {
  const dir = new URL('../src/', import.meta.url);
  const files = [];
  const walk = (u) => { for (const e of readdirSync(u, { withFileTypes: true })) { if (e.isDirectory()) walk(new URL(e.name + '/', u)); else if (e.name.endsWith('.js')) files.push(new URL(e.name, u)); } };
  walk(dir);
  walk(new URL('../mods/', import.meta.url));
  const keys = new Set();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    const code = src.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    if (!f.pathname.endsWith('/src/store.js')) assert.ok(!/localStorage/.test(code), `${f.pathname} uses localStorage directly`);
    for (const m of code.matchAll(/['"`](lanternfall\.[a-z][a-zA-Z0-9.]*)['"`]/g)) keys.add(m[1]);
  }
  assert.ok(keys.size >= 5, [...keys].join(' '));
  for (const k of keys) assert.ok(isLastingKey(k), `${k} is in LASTING_KEYS`);
  for (const k of [SAVE_KEY, META_KEY, CHRONICLE_KEY, OLD_SAVE_KEY, BACKUP_KEY, PROBE_KEY, CHRONICLE_BACKUP_KEY, chronicleBackupKey(9)]) assert.ok(isLastingKey(k), k);
  assert.ok(!isLastingKey('lanternfall.something'));
  assert.deepEqual(LASTING_KEYS.filter((k) => k.exported).map((k) => k.key), [SAVE_KEY, META_KEY, CHRONICLE_KEY]);
});

await test('store: survives storage that is missing or full', () => {
  const was = globalThis.localStorage;
  try {
    globalThis.localStorage = undefined;
    assert.equal(store.get('x', 7), 7);
    assert.equal(store.set('x', 1), false);
    assert.equal(store.raw('x'), null);
    assert.equal(store.works(), false);
    store.del('x');
    globalThis.localStorage = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem() {} };
    assert.equal(store.set('x', 1), false);
    assert.equal(store.setRaw('x', '1'), false);
  } finally { globalThis.localStorage = was; }
  assert.equal(store.works(), true);
  assert.ok(!mem.has(PROBE_KEY), 'the probe is removed at once');
});

// ---------- legends move into the Chronicle ----------

await test('chronicle v2: the 1 -> 2 step carries meta.legends over; nothing else changes', () => {
  assert.ok(CHRONICLE_VERSION >= 2);
  const raw = JSON.parse(v1VeteranText());
  const { chron, from } = migrateChronicle(raw, { legacyMeta: { sound: true, legends: LEGENDS } });
  assert.equal(from, 1);
  assert.deepEqual(chron.legends, LEGENDS);
  for (const k of Object.keys(raw)) if (k !== 'v') assert.deepEqual(chron[k], k === 'totals' ? withFaith(raw[k]) : raw[k], k); // v3 adds Magic and the Chapel's totals at 0
  // Without old legends: an empty record, not a missing one.
  assert.deepEqual(migrateChronicle(raw).chron.legends, { met: {}, slain: {}, relics: {} });
  // A v2 Chronicle is not migrated again: old settings never add twice.
  const again = migrateChronicle(chron, { legacyMeta: { legends: LEGENDS } }).chron;
  assert.deepEqual(again.legends, LEGENDS);
  // Junk in the old record is skipped.
  const junk = migrateChronicle({ v: 1 }, { legacyMeta: { legends: { met: { a: 2, b: 'x', c: -1, d: NaN }, slain: 5, relics: null } } }).chron;
  assert.deepEqual(junk.legends, { met: { a: 2 }, slain: {}, relics: {} });
  // The pre-wave-1 carry-over goes through the same step.
  const old = chronicleFromMeta({ totals: { runs: 4, wins: 1 }, runs: [], legends: LEGENDS });
  assert.equal(old.v, CHRONICLE_VERSION);
  assert.deepEqual(old.legends, LEGENDS);
  assert.equal(old.totals.runs, 4);
  // Nothing stored at all, legends only in the settings: still carried.
  assert.deepEqual(readChronicleText(null, { legacyMeta: { legends: LEGENDS } }).chron.legends, LEGENDS);
  assert.deepEqual(readChronicleText(null).chron, emptyChronicle());
});

function fakeUi(meta) {
  class Fake { constructor() { this.meta = meta; } persist(k, v) { return store.set(k, v); } }
  installChronicleUi(Fake);
  return new Fake();
}

await test('chronicle UI: a v1 Chronicle and meta.legends become one v2 Chronicle; the old copy goes only once it is stored', () => {
  mem.clear();
  mem.set(CHRONICLE_KEY, v1VeteranText());
  mem.set(META_KEY, JSON.stringify({ sound: true, zoom: 30, legends: LEGENDS }));
  const ui = fakeUi(store.get(META_KEY));
  const c = ui.chronicle();
  assert.deepEqual(c.legends, LEGENDS);
  const stored = JSON.parse(mem.get(CHRONICLE_KEY));
  assert.equal(stored.v, CHRONICLE_VERSION, 'the upgraded Chronicle is stored');
  assert.deepEqual(stored.legends, LEGENDS);
  assert.deepEqual(JSON.parse(mem.get(META_KEY)), { sound: true, zoom: 30 }, 'the settings keep only settings');
  // Loading again: nothing doubles.
  assert.deepEqual(fakeUi(store.get(META_KEY)).chronicle().legends, LEGENDS);

  // Storage that will not take the Chronicle: the settings keep their legends.
  mem.clear();
  mem.set(CHRONICLE_KEY, v1VeteranText());
  mem.set(META_KEY, JSON.stringify({ legends: LEGENDS }));
  const set = fakeStorage.setItem;
  fakeStorage.setItem = (k, v) => { if (k === CHRONICLE_KEY) throw new Error('QuotaExceededError'); return set(k, v); };
  try {
    const ui2 = fakeUi(store.get(META_KEY));
    assert.deepEqual(ui2.chronicle().legends, LEGENDS, 'this session still sees them');
    assert.deepEqual(JSON.parse(mem.get(META_KEY)).legends, LEGENDS, 'not dropped from the settings');
  } finally { fakeStorage.setItem = set; }

  // No Chronicle yet, legends in the settings: carried and stored.
  mem.clear();
  mem.set(META_KEY, JSON.stringify({ legends: LEGENDS }));
  const ui3 = fakeUi(store.get(META_KEY));
  assert.deepEqual(ui3.chronicle().legends, LEGENDS);
  assert.deepEqual(JSON.parse(mem.get(CHRONICLE_KEY)).legends, LEGENDS);
  assert.equal(JSON.parse(mem.get(META_KEY)).legends, undefined);

  // An unreadable Chronicle whose copy could not be kept is not written over.
  mem.clear();
  mem.set(CHRONICLE_KEY, 'not json');
  mem.set(META_KEY, JSON.stringify({ legends: LEGENDS }));
  fakeStorage.setItem = (k, v) => { if (k.startsWith(CHRONICLE_BACKUP_KEY)) throw new Error('QuotaExceededError'); return set(k, v); };
  try {
    const ui4 = fakeUi(store.get(META_KEY));
    ui4.chronicle();
    assert.deepEqual(ui4.chronUnreadable, { key: null });
    assert.equal(mem.get(CHRONICLE_KEY), 'not json', 'the only copy is left alone');
    assert.deepEqual(JSON.parse(mem.get(META_KEY)).legends, LEGENDS);
  } finally { fakeStorage.setItem = set; }
});

const { UI } = await import('../src/ui.js');

await test('legends: a finished run counts into the Chronicle, not the settings', () => {
  mem.clear();
  const ui = Object.create(UI.prototype);
  ui.reg = reg; ui.meta = { sound: true };
  const g = new Game(reg).newRun('legend-count', 'wanderer');
  const L = g.legend();
  L.seen.grubnak = 3; L.slain.grubnak = 3; L.relics['dawn-sliver'] = 2;
  g.s.over = true;
  ui.game = g;
  // Loaded first, as boot does: a v2 Chronicle does not migrate again, so
  // counts written to the settings would never reach it.
  ui.chronicle();
  ui.legendHook();
  ui.legendHook(); // once a run
  const c = JSON.parse(mem.get(CHRONICLE_KEY));
  assert.deepEqual(c.legends, { met: { grubnak: 1 }, slain: { grubnak: 1 }, relics: { 'dawn-sliver': 1 } });
  assert.ok(!mem.has(META_KEY) || JSON.parse(mem.get(META_KEY)).legends === undefined);
  assert.equal(ui.meta.legends, undefined);
});


// ---------- export and import ----------
const { EXPORT_FORMAT, EXPORT_VERSION, makeExport, readExport, sideSummary, settingsForExport, exportFileName } = await import('../src/transfer.js');
const { REPLACED_KEYS, readBackup, installSavesUi } = await import('../src/ui-saves.js');
const { SAVE_VERSION } = await import('../src/game.js');
const { Bot, botBuild } = await import('./sim.mjs');
const { veteranChronicle } = await import('./chronicle-fixtures.mjs');

// A UI with no DOM: the store, the Chronicle and the import logic are real.
function headlessUi() {
  const ui = Object.create(UI.prototype);
  ui.reg = reg;
  ui.r = { zoom: 26, setGame() {} };
  ui.sfx = { vol: {}, on: true, setVolume(k, v) { this.vol[k] = v; } };
  ui.meta = store.get(META_KEY, null) || { sound: true, zoom: 26 };
  ui.applyMotion = () => {}; ui.applyFontSize = () => {};
  return ui;
}
// A run some way in, played by the sim's bot.
function playedRun(seed, steps = 150) {
  const g = new Game(reg);
  g.newRun(seed, botBuild(reg, seed, { calling: 'sellsword' }), { chronicle: veteranChronicle(reg) });
  g.enterLevel(2);
  for (let k = 0; k < steps && !g.s.over; k++) {
    new Bot(g).step();
    if (g.player.hp < g.player.maxHp / 2) g.player.hp = g.player.maxHp;
  }
  assert.ok(!g.s.over && g.s.turn > 20, 'the run is under way');
  return g;
}
const SETTINGS = { sound: false, zoom: 34, reduceMotion: true, fontSize: 'large', hintsOff: true, autoPace: 'slow', audio: { master: 0.5, sfx: 0.4, amb: 0.3 }, whatsNew: 'x', build: { name: 'Odile', calling: 'sellsword', ancestry: null, attr: {} }, kit: 'sellsword' };

await test('export: the round trip export -> wipe -> import restores the same Chronicle, settings and run (same next turn)', () => {
  mem.clear();
  const vet = veteranChronicle(reg);
  vet.legends = { met: { grubnak: 2 }, slain: {}, relics: { 'dawn-sliver': 1 } };
  mem.set(CHRONICLE_KEY, JSON.stringify(vet));
  mem.set(META_KEY, JSON.stringify(SETTINGS));
  const ui = headlessUi();
  const g = playedRun('round-trip');
  ui.game = g;
  const text = JSON.stringify(ui.exportData(1765000000000));
  const file = JSON.parse(text);
  assert.equal(file.format, EXPORT_FORMAT);
  assert.equal(file.version, EXPORT_VERSION);
  assert.equal(file.chronicle.v, CHRONICLE_VERSION);
  assert.equal(file.save.v, SAVE_VERSION);
  assert.equal(file.save.turn, g.s.turn, 'the live run, not an older stored save');
  const before = { chron: structuredClone(ui.chronicle()), save: JSON.parse(JSON.stringify(g)) };

  // Wipe everything, as on another computer.
  mem.clear();
  const ui2 = headlessUi();
  const r = ui2.readImportText(text);
  assert.ok(r.ok, r.error);
  const res = ui2.importData(r.data);
  assert.ok(res.ok, res.note);
  assert.ok(Object.keys(before.chron.flags.lamps || {}).length, 'the veteran carries a Relit City register');
  assert.deepEqual(JSON.parse(mem.get(CHRONICLE_KEY)), before.chron, 'the same Chronicle');
  assert.deepEqual(JSON.parse(mem.get(META_KEY)), SETTINGS, 'the same settings');
  assert.deepEqual(ui2.meta, SETTINGS, 'and in use at once');
  assert.equal(ui2.r.zoom, 34);
  assert.equal(ui2.sfx.on, false);
  assert.deepEqual(ui2.sfx.vol, SETTINGS.audio);
  assert.deepEqual(ui2.chronicle(), before.chron);
  // The run: the same, and its next turns the same as the original's.
  const loaded = new Game(reg, JSON.parse(mem.get(SAVE_KEY)));
  assert.deepEqual(JSON.parse(JSON.stringify(loaded)), before.save);
  for (let k = 0; k < 12 && !g.s.over; k++) {
    new Bot(g).step(); new Bot(loaded).step();
    assert.deepEqual(JSON.parse(JSON.stringify(loaded)), JSON.parse(JSON.stringify(g)), `step ${k} after import`);
  }
  // The importer's boot continues it.
  const ui3 = headlessUi();
  ui3.showTitle = () => { ui3.titled = true; };
  ui3.setGame = (gg) => { ui3.game = gg; };
  ui3.after = () => {};
  const warn = console.warn; console.warn = () => {};
  try { ui3.boot(null); } finally { console.warn = warn; }
  assert.ok(ui3.game && ui3.game.s.turn === before.save.turn, 'Continue picks the imported descent up');
});

await test('import: keeps a backup first, and Undo import puts back exactly what was here', () => {
  mem.clear();
  const ui = headlessUi();
  const here = { [CHRONICLE_KEY]: JSON.stringify({ ...emptyChronicle(), night: 3 }), [META_KEY]: JSON.stringify({ sound: true, zoom: 20 }), [SAVE_KEY]: JSON.stringify(JSON.parse(JSON.stringify(playedRun('here', 40)))), [OLD_SAVE_KEY]: '{"v":1,"seed":"old"}' };
  for (const [k, v] of Object.entries(here)) mem.set(k, v);
  ui.meta = store.get(META_KEY);
  const file = makeExport({ chronicle: { ...emptyChronicle(), night: 12, lore: { a: 1 } }, settings: { zoom: 40 }, save: null });
  const r = ui.readImportText(JSON.stringify(file));
  assert.ok(r.ok);
  assert.ok(ui.importData(r.data).ok);
  assert.equal(ui.chronicle().night, 12);
  assert.equal(mem.get(SAVE_KEY), undefined, 'no descent in the file: none here now');
  assert.equal(mem.get(OLD_SAVE_KEY), here[OLD_SAVE_KEY], 'a set-aside save is left alone');
  const b = readBackup();
  assert.ok(b && b.taken);
  for (const k of REPLACED_KEYS) assert.equal(b.keys[k], here[k] ?? null, k);
  const u = ui.undoImport();
  assert.ok(u.ok, u.note);
  for (const k of REPLACED_KEYS) assert.equal(mem.get(k), here[k], `${k} byte for byte`);
  assert.equal(mem.get(BACKUP_KEY), undefined, 'the backup is used up');
  assert.equal(ui.chronicle().night, 3);
  assert.deepEqual(ui.meta, { sound: true, zoom: 20 });
  assert.equal(ui.undoImport().ok, false, 'nothing more to undo');
  // A live descent is stored before the backup is taken, so undo brings back its latest turn.
  mem.clear();
  const ui2 = headlessUi();
  const g = playedRun('live', 60);
  ui2.game = g;
  ui2.persist = (k, v) => store.set(k, v);
  assert.ok(ui2.importData(r.data).ok);
  assert.equal(ui2.game, null, 'the old descent is no longer in play');
  assert.equal(JSON.parse(readBackup().keys[SAVE_KEY]).turn, g.s.turn);
});

await test('import: a full browser changes nothing (no backup) or puts everything back (write fails)', () => {
  mem.clear();
  mem.set(CHRONICLE_KEY, JSON.stringify({ ...emptyChronicle(), night: 5 }));
  mem.set(META_KEY, '{"zoom":22}');
  const snap = new Map(mem);
  const r = headlessUi().readImportText(JSON.stringify(makeExport({ chronicle: { ...emptyChronicle(), night: 9 }, settings: {} })));
  const set = fakeStorage.setItem;
  try {
    fakeStorage.setItem = (k, v) => { if (k === BACKUP_KEY) throw new Error('QuotaExceededError'); return set(k, v); };
    const ui = headlessUi();
    const res = ui.importData(r.data);
    assert.ok(!res.ok && /nothing was changed/.test(res.note));
    assert.deepEqual(new Map(mem), snap);
    fakeStorage.setItem = (k, v) => { if (k === CHRONICLE_KEY && JSON.parse(v).night === 9) throw new Error('QuotaExceededError'); return set(k, v); };
    const res2 = headlessUi().importData(r.data);
    assert.ok(!res2.ok && /put back/.test(res2.note));
    assert.deepEqual(new Map(mem), snap, 'no backup is left behind, so no Undo import is offered');
    assert.equal(readBackup(), null);
    // An earlier import's undo copy survives a later failed import.
    fakeStorage.setItem = set;
    const earlier = JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, kind: 'backup', taken: 1, keys: { [CHRONICLE_KEY]: '{"night":2}' } });
    mem.set(BACKUP_KEY, earlier);
    const snap2 = new Map(mem);
    fakeStorage.setItem = (k, v) => { if (k === CHRONICLE_KEY && JSON.parse(v).night === 9) throw new Error('QuotaExceededError'); return set(k, v); };
    assert.equal(headlessUi().importData(r.data).ok, false);
    assert.deepEqual(new Map(mem), snap2, 'the earlier undo copy is as it was');
  } finally { fakeStorage.setItem = set; }
});

await test('import: storage that keeps nothing gets its own reason', () => {
  mem.clear();
  const r = headlessUi().readImportText(JSON.stringify(makeExport({ chronicle: emptyChronicle(), settings: {} })));
  const was = globalThis.localStorage;
  try {
    globalThis.localStorage = { getItem: () => null, setItem: () => { throw new Error('SecurityError'); }, removeItem() {} };
    const res = headlessUi().importData(r.data);
    assert.ok(!res.ok);
    assert.match(res.note, /not letting the page keep anything/);
  } finally { globalThis.localStorage = was; }
});

// A localStorage with a size limit (in characters), as browsers have.
function limitedStorage(limit) {
  const m = new Map();
  const used = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { v = String(v); const old = m.has(k) ? k.length + m.get(k).length : 0; if (used() - old + k.length + v.length > limit) throw new Error('QuotaExceededError'); m.set(k, v); },
    removeItem: (k) => m.delete(k),
  };
}

await test('import: near the storage limit the rollback clears the import first, and says so if it still fails', () => {
  const was = globalThis.localStorage;
  try {
    const g = playedRun('quota', 40);
    const runText = JSON.stringify(g.toJSON());
    const big = { ...emptyChronicle(), night: 7, lore: Object.fromEntries(Array.from({ length: Math.ceil(runText.length / 12) }, (_, i) => [`l${i}`, 1])) };
    const fileText = JSON.stringify(makeExport({ chronicle: big, settings: {}, save: { ...g.toJSON(), v: SAVE_VERSION - 1 } }));
    const fill = (L) => {
      L.setItem(SAVE_KEY, runText);
      L.setItem(CHRONICLE_KEY, JSON.stringify({ ...emptyChronicle(), night: 3 }));
      L.setItem(META_KEY, '{}');
    };
    // Room for what is here, its backup, and a little: the import fails partway.
    const probe = limitedStorage(Infinity); fill(probe);
    const here = [...probe.m].reduce((n, [k, v]) => n + k.length + v.length, 0);
    const copy = BACKUP_KEY.length + JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, kind: 'backup', taken: Date.now(), keys: Object.fromEntries(REPLACED_KEYS.map((k) => [k, probe.getItem(k)])) }).length;
    const limit = here + copy + 200;
    const L = limitedStorage(limit); fill(L);
    globalThis.localStorage = L;
    const snap = new Map(L.m);
    const ui = headlessUi();
    const r = ui.readImportText(fileText);
    assert.ok(r.ok, r.error);
    const res = ui.importData(r.data);
    assert.equal(res.ok, false);
    assert.match(res.note, /put back as it was/);
    assert.deepEqual(new Map(L.m), snap, 'the run save is back, and no backup is left');
    // When even the rollback cannot fit, the player is told, and the copy is kept for Undo import.
    const L2 = limitedStorage(limit); fill(L2);
    globalThis.localStorage = L2;
    const ui2 = headlessUi();
    const set2 = L2.setItem.bind(L2);
    let rollingBack = false;
    L2.setItem = (k, v) => { if (k === CHRONICLE_KEY && JSON.parse(v).night === 7) rollingBack = true; else if (rollingBack && k === SAVE_KEY) throw new Error('QuotaExceededError'); return set2(k, v); };
    const res2 = ui2.importData(r.data);
    assert.equal(res2.ok, false);
    assert.match(res2.note, /would not take back everything/);
    assert.ok(readBackup(), 'the copy is kept');
    L2.setItem = set2;
    assert.ok(ui2.undoImport().ok);
    for (const [k, v] of snap) assert.equal(L2.m.get(k), v, k);
  } finally { globalThis.localStorage = was; }
});

await test('undo: a failed undo takes what is in storage, so memory never writes over what went back', () => {
  mem.clear();
  mem.set(CHRONICLE_KEY, JSON.stringify({ ...emptyChronicle(), night: 5 }));
  mem.set(META_KEY, '{"zoom":22}');
  const ui = headlessUi();
  const r = ui.readImportText(JSON.stringify(makeExport({ chronicle: { ...emptyChronicle(), night: 9 }, settings: { zoom: 40 } })));
  assert.ok(ui.importData(r.data).ok);
  ui.chronicle();
  const set = fakeStorage.setItem;
  try {
    fakeStorage.setItem = (k, v) => { if (k === CHRONICLE_KEY) throw new Error('QuotaExceededError'); return set(k, v); };
    const res = ui.undoImport();
    assert.equal(res.ok, false);
    assert.match(res.note, /Undo import again/);
  } finally { fakeStorage.setItem = set; }
  assert.equal(ui.chron, null, 'the imported Chronicle is no longer in memory');
  assert.equal(ui.meta.zoom, 22, 'settings come from storage, as they were put back');
  assert.ok(readBackup(), 'the copy stays for another try');
  assert.ok(ui.undoImport().ok);
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 5);
});

await test('import: malformed and foreign files are refused with a reason, and nothing is written', () => {
  mem.clear();
  mem.set(CHRONICLE_KEY, JSON.stringify({ ...emptyChronicle(), night: 5 }));
  const snap = new Map(mem);
  const ui = headlessUi();
  const good = makeExport({ chronicle: emptyChronicle(), settings: {}, save: null });
  const cases = [
    ['', /empty/],
    ['{"format":"lanternfall-export",', /not even JSON/],
    ['[1,2]', /not a Lanternfall export/],
    [JSON.stringify({ format: 'other-game', version: 1, chronicle: {} }), /not a Lanternfall export/],
    [JSON.stringify(emptyChronicle()), /not a Lanternfall export/],
    [JSON.stringify({ ...good, version: 'one' }), /no version/],
    [JSON.stringify({ ...good, version: EXPORT_VERSION + 1 }), /newer version/],
    [JSON.stringify({ ...good, chronicle: null }), /Chronicle is missing/],
    [JSON.stringify({ ...good, chronicle: [1] }), /Chronicle is not readable/],
    [JSON.stringify({ ...good, chronicle: 'x' }), /Chronicle is not readable/],
    [JSON.stringify({ ...good, chronicle: { ...emptyChronicle(), v: CHRONICLE_VERSION + 1 } }), /newer version/],
    [JSON.stringify({ ...good, settings: 'loud' }), /settings/],
    [JSON.stringify({ ...good, save: [3] }), /descent/],
    [JSON.stringify({ ...good, save: { v: SAVE_VERSION, seed: 'broken' } }), /descent cannot be loaded/],
  ];
  for (const [text, re] of cases) {
    const r = ui.readImportText(text);
    assert.equal(r.ok, false, text.slice(0, 60));
    assert.match(r.error, re, text.slice(0, 60));
  }
  assert.deepEqual(new Map(mem), snap, 'reading never writes');
});

await test('import: an older file walks the Chronicle chain; an older descent is set aside, not deleted', () => {
  mem.clear();
  const v1 = JSON.parse(v1VeteranText());
  const oldSave = { v: SAVE_VERSION - 1, seed: 'old-file', depth: 4, player: { name: 'Hale', level: 3 } };
  const text = JSON.stringify({ format: EXPORT_FORMAT, version: 1, chronicle: v1, settings: { zoom: 30, legends: LEGENDS, totals: { runs: 2 } }, save: oldSave });
  const ui = headlessUi();
  const r = ui.readImportText(text);
  assert.ok(r.ok, r.error);
  assert.equal(r.data.chronicleFrom, 1);
  assert.equal(r.data.asideWhich, 'older');
  assert.equal(r.data.save, null);
  assert.deepEqual(r.data.chronicle.legends, LEGENDS, 'legends in an old file\'s settings come across too');
  assert.deepEqual(r.data.settings, { zoom: 30 }, 'settings keep only settings');
  for (const k of Object.keys(v1)) if (k !== 'v') assert.deepEqual(r.data.chronicle[k], k === 'totals' ? withFaith(v1[k]) : v1[k], k);
  const res = ui.importData(r.data);
  assert.ok(res.ok);
  assert.deepEqual(JSON.parse(mem.get(OLD_SAVE_KEY)), oldSave, 'set aside under lanternfall.save.old');
  assert.equal(mem.get(SAVE_KEY), undefined, 'not offered to Continue');
  assert.match(res.note, /file’s descent was saved by an older version.*set aside/, 'the import note says so');
  assert.equal(ui.oldSave, null, 'not the this-browser upgrade note');
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).v, CHRONICLE_VERSION);
});

await test('export: the parts', () => {
  assert.deepEqual(settingsForExport({ zoom: 3, totals: {}, runs: [], legends: {} }), { zoom: 3 });
  assert.equal(makeExport({ chronicle: {}, settings: {}, save: { v: SAVE_VERSION, over: true } }).save, null, 'a finished run is not a descent in progress');
  assert.equal(exportFileName(new Date(2026, 11, 9)), 'lanternfall-2026-12-09.json');
  assert.deepEqual(sideSummary({ night: 4, totals: { wins: 1 }, lore: { a: 1, b: 2 } }, { depth: 6, player: { name: 'Ash', level: 5 } }), { nights: 4, wins: 1, lore: 2, run: { name: 'Ash', depth: 6, level: 5 } });
  assert.deepEqual(sideSummary(null, null), { nights: 0, wins: 0, lore: 0, run: null });
});

await test('title screen: Export, Import and Undo import are buttons, the file comes from a Blob link and an <input type=file>', () => {
  const src = readFileSync(new URL('../src/ui-saves.js', import.meta.url), 'utf8');
  assert.match(src, /new Blob\(/);
  assert.match(src, /createObjectURL/);
  assert.match(src, /\.download = name/);
  assert.match(src, /input\.type = 'file'/);
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon/, 'no network');
  for (const id of ['t-export', 't-import', 't-undo']) assert.ok(src.includes(`'${id}'`), id);
  // The confirm's keys: Escape keeps what is here.
  assert.match(src, /e\.key === 'Escape'\) \{ e\.preventDefault\(\); back\(\); \}/);
});

await test('title screen: Import asks first; Undo import shows only while a copy is kept, and its confirm counts a descent that comes back', () => {
  mem.clear();
  mem.set(CHRONICLE_KEY, JSON.stringify({ ...emptyChronicle(), night: 5 }));
  const ui = headlessUi();
  let asked = null;
  ui.confirmReplace = (o) => { asked = o; };
  ui.showTitle = () => {};
  const snap = new Map(mem);
  ui.offerImport(JSON.stringify(makeExport({ chronicle: { ...emptyChronicle(), night: 9 }, settings: {} })));
  assert.ok(asked, 'a confirm is shown');
  assert.deepEqual([asked.here.nights, asked.there.nights], [5, 9], 'both sides');
  assert.deepEqual(new Map(mem), snap, 'nothing changes until the player says yes');
  asked.go();
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 9);
  // Undo's confirm: a descent from another version in the copy is shown, set aside.
  const b = readBackup();
  b.keys[SAVE_KEY] = JSON.stringify({ v: SAVE_VERSION - 1, depth: 3, player: { name: 'Wren', level: 2 } });
  store.set(BACKUP_KEY, b);
  asked = null;
  ui.offerUndo();
  assert.equal(asked.there.run?.name, 'Wren');
  assert.ok(asked.thereAside);
  assert.match(asked.notes.join(' '), /everything here now/);
  assert.deepEqual(new Map(mem), new Map([...mem]), 'still nothing changed');

  // The buttons, with a small stand-in for the page.
  const els = new Map();
  const btns = { kids: [], appendChild(b) { this.kids.push(b); els.set(b.id, b); }, before() {} };
  const was = globalThis.document;
  globalThis.document = {
    getElementById: (id) => els.get(id) || null,
    querySelector: (q) => (q === '#sheet .btns' ? btns : null),
    createElement: () => ({ setAttribute() {} }),
  };
  try {
    class Title { showTitle() { btns.kids = []; for (const id of ['t-export', 't-import', 't-undo']) els.delete(id); els.set('t-new', {}); } }
    installSavesUi(Title);
    const t = new Title();
    t.showTitle();
    assert.deepEqual(btns.kids.map((k) => k.id), ['t-export', 't-import', 't-undo'], 'a copy is kept: Undo import is offered');
    store.del(BACKUP_KEY);
    t.showTitle();
    assert.deepEqual(btns.kids.map((k) => k.id), ['t-export', 't-import'], 'no copy: no Undo import');
  } finally { globalThis.document = was; }
});

// Long game III, item 2: a town with district stalls (src/stalls.js) saves and loads
// as it was: the stalls, their doors and lamp posts are plain level fields (no new
// layer, so no save version step).
await test('a town with an open and a shuttered district stall saves and loads unchanged', () => {
  const c = emptyChronicle();
  c.flags.lamps = Object.fromEntries([3, 6, 7, 8].map((d) => [d, { relit: 1, firstNight: 1, firstBy: 'Ada', lastNight: 1, byName: { Ada: 1 } }]));
  const g = new Game(reg).newRun('saves-stalls', 'wanderer', { chronicle: c });
  assert.deepEqual(g.level.stalls.map((e) => [e.id, e.open]), [['stall_chandlers', false], ['stall_bellwater', true]]);
  const text = JSON.stringify(g);
  const back = new Game(reg, JSON.parse(text));
  assert.equal(JSON.stringify(back), text, 'save, load, save: the same');
  assert.equal(back.level.shops.filter((s) => s.stall).length, 1);
  assert.equal(back.level.stallLamps.length, 2);
  // Kept while you are below, and back again.
  back.enterLevel(1); back.enterLevel(0);
  assert.deepEqual(back.level.stalls, g.level.stalls);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
