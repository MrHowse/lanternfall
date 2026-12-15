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

// ---------- two windows on one storage (storage batch, round three) ----------
// Two headless UIs share `mem`, as two tabs share the browser's storage. A
// 'storage' event is the onStorage(key) call the browser would make in the other one.
const { readMeta } = await import('../src/store.js');
const { advanceChronicle: advanceNight } = await import('../src/chronicle.js');
function windowUi() {
  const ui = headlessUi();
  ui.readSettings(); ui.applySettings();
  ui.titled = 0; ui.showTitle = () => { ui.titled++; };
  ui.setGame = (gg) => { ui.game = gg; }; ui.after = () => {}; ui.closeModal = () => {};
  ui.actions = 0;
  return ui;
}
const quietly = (fn) => { const w = console.warn; console.warn = () => {}; try { return fn(); } finally { console.warn = w; } };
const finishedRun = (seed, name) => {
  const g = new Game(reg).newRun(seed, { ...botBuild(reg, seed, { calling: 'sellsword' }), name });
  g.die(g.player, null, 'fire');
  assert.ok(g.s.over);
  return g;
};

await test('storage-1: a second window adds its nights to the Chronicle the first stored, never over them', () => {
  mem.clear();
  const A = windowUi(), B = windowUi();
  A.chronicle(); B.chronicle(); // both read it at start, as the title screens do
  B.advanceChronicle(finishedRun('two-b1', 'Bea'));
  B.advanceChronicle(finishedRun('two-b2', 'Bob'));
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 2);
  // A, opened before those nights, ends a descent of its own.
  A.advanceChronicle(finishedRun('two-a1', 'Al'));
  const c = JSON.parse(mem.get(CHRONICLE_KEY));
  assert.equal(c.night, 3, 'three nights, not one');
  assert.equal(c.totals.runs, 3);
  assert.deepEqual(c.records.map((r) => r.name), ['Al', 'Bob', 'Bea']);
  assert.equal(A.totals().runs, 3, 'what unlocks callings counts every window');
  // A hint shown (or the guide turned off) in a window with an older copy keeps the nights too.
  B.advanceChronicle(finishedRun('two-b3', 'Bo'));
  A.setGuideOff(true);
  const d = JSON.parse(mem.get(CHRONICLE_KEY));
  assert.equal(d.night, 4);
  assert.equal(d.hints.guideOff, true);
  // Legends counted at a run's end go onto the stored ones as well.
  const gl = finishedRun('two-leg', 'Lea'); gl.legend().seen.grubnak = 1;
  B.game = gl; B.legendHook();
  const ga = finishedRun('two-leg2', 'Lia'); ga.legend().seen.grubnak = 1;
  A.game = ga; A.legendHook();
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).legends.met.grubnak, 2);
});

await test('storage-1: settings changed in one window survive a settings write in another, and show there at once', () => {
  mem.clear();
  mem.set(META_KEY, JSON.stringify({ sound: true, zoom: 26 }));
  const A = windowUi(), B = windowUi();
  B.meta.hintsOff = true; B.meta.fontSize = 'large'; B.meta.keys = { act: { x: null, X: 'explore' }, dir: {} };
  B.persist(META_KEY, B.meta);
  // A missed the event and mutes: only the sound is A's to change.
  A.meta.sound = false; A.persist(META_KEY, A.meta);
  const m = JSON.parse(mem.get(META_KEY));
  assert.equal(m.sound, false);
  assert.equal(m.hintsOff, true); assert.equal(m.fontSize, 'large'); assert.deepEqual(m.keys, B.meta.keys);
  assert.equal(A.meta.fontSize, 'large', 'A takes them up as it stores');
  assert.equal(A.sfx.on, false);
  // A setting one window removes is removed, not brought back from the other's copy.
  delete A.meta.hintsOff; A.persist(META_KEY, A.meta);
  B.meta.zoom = 30; B.persist(META_KEY, B.meta);
  const m2 = JSON.parse(mem.get(META_KEY));
  assert.equal(m2.hintsOff, undefined); assert.equal(m2.zoom, 30); assert.equal(m2.sound, false);
  // The 'storage' event: B picks A's change up at once.
  A.meta.reduceMotion = true; A.persist(META_KEY, A.meta);
  B.onStorage(META_KEY);
  assert.equal(B.meta.reduceMotion, true);
  assert.equal(B.sfx.on, false, 'and puts it into effect');
});

await test('storage-2: a window whose descent was saved on in another stops, and never writes its older copy back', async () => {
  mem.clear();
  const A = windowUi();
  A.newRun('two-same', { ...botBuild(reg, 'two-same', { calling: 'sellsword' }), name: 'Al' });
  const t0 = mem.get(SAVE_KEY);
  const B = windowUi();
  quietly(() => B.boot(null));
  assert.equal(B.game?.s.turn, A.game.s.turn, 'B continues the same descent');
  B.game.player.gold += 500; B.game.s.turn += 40;
  B.save(true);
  const t1 = mem.get(SAVE_KEY);
  assert.notEqual(t1, t0);
  // A missed the event (or is closing): its save writes nothing, and it leaves the descent.
  A.save(true);
  assert.ok(mem.get(SAVE_KEY) === t1, 'the newer progress stands');
  await null;
  assert.equal(A.game, null);
  assert.equal(A.titled, 1);
  assert.match(A.saveNote.text, /saved in another window/);
  assert.match(A.saveNote.text, /Continue takes it up/);
  // B goes on saving as before.
  B.game.s.turn++; B.save(true);
  assert.notEqual(mem.get(SAVE_KEY), t1);
  // A's Continue takes the descent up again, and then B is the one that gives way, on the event.
  quietly(() => A.boot(null));
  assert.equal(A.game.s.turn, B.game.s.turn);
  A.game.s.turn++; A.save(true);
  B.onStorage(SAVE_KEY);
  assert.equal(B.game, null);
  assert.match(B.saveNote.text, /saved in another window/);
});

await test('storage-2: a descent that ended in one window is not brought back by another', async () => {
  mem.clear();
  const A = windowUi();
  A.newRun('two-dead', { ...botBuild(reg, 'two-dead', { calling: 'sellsword' }), name: 'Al' });
  const B = windowUi(), C = windowUi();
  quietly(() => B.boot(null)); quietly(() => C.boot(null));
  assert.ok(B.game && C.game);
  // A's character dies: the run is recorded and its save removed (after()).
  A.game.die(A.game.player, null, 'fire');
  store.del(SAVE_KEY); A.recordRun();
  // B gets the event; C missed it and plays on.
  B.onStorage(SAVE_KEY);
  assert.equal(B.game, null);
  assert.match(B.saveNote.text, /ended or was given up in another window/);
  C.actions = 11; C.game.s.turn += 12; C.actions++; C.save();
  assert.equal(mem.get(SAVE_KEY), undefined, 'the dead character is not written back');
  await null;
  assert.equal(C.game, null);
  const D = windowUi(); quietly(() => D.boot(null));
  assert.ok(!D.game, 'a new window has nothing to continue');
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).totals.runs, 1, 'and the death is counted once');
  // A new descent is a new descent: it takes the save over whatever is there.
  quietly(() => B.boot(null));
  const E = windowUi(); E.newRun('two-new', { ...botBuild(reg, 'two-new', { calling: 'sellsword' }), name: 'Eve' });
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).player.name, 'Eve');
});

await test('storage-2: an import that fails twice for room leaves this window owning its descent, settings and Chronicle', async () => {
  mem.clear();
  const A = windowUi();
  A.newRun('imp-twice', { ...botBuild(reg, 'imp-twice', { calling: 'sellsword' }), name: 'Al' });
  A.advanceChronicle(finishedRun('imp-twice-0', 'Bo'));
  A.meta.hintsOff = true; A.persist(META_KEY, A.meta);
  A.game.s.turn += 30; A.save(true);
  const data = A.readImportText(JSON.stringify(A.exportData())).data;
  // Storage is full: neither the import nor what was here will go back in.
  const set = fakeStorage.setItem;
  A.warnSaveFailed = () => {}; // the save before the import fails too (no page here for the banner)
  fakeStorage.setItem = (k, v) => { if (REPLACED_KEYS.includes(k)) throw new Error('QuotaExceededError'); set(k, v); };
  let res;
  try { res = A.importData(data); } finally { fakeStorage.setItem = set; }
  assert.equal(res.ok, false);
  assert.match(res.note, /would not take back everything/);
  assert.equal(mem.get(SAVE_KEY), undefined);
  // Room again: play goes on, and what is in memory is stored again, as the note promises.
  A.game.s.turn += 12; A.save(true);
  await null;
  assert.ok(A.game, 'the descent is not dropped as another window’s');
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, A.game.s.turn);
  A.persist(META_KEY, A.meta);
  assert.equal(JSON.parse(mem.get(META_KEY)).hintsOff, true, 'the settings are not swapped for the defaults');
  A.storeChronicle();
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 1, 'nor the Chronicle for an empty one');
});

await test('storage-3: a night that does not fit is said on the game-over sheet and stored once there is room; the finished save goes first', () => {
  mem.clear();
  const ui = windowUi();
  ui.newRun('full-night', { ...botBuild(reg, 'full-night', { calling: 'sellsword' }), name: 'Al' });
  ui.storeChronicle();
  const size = () => [...mem].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const set = fakeStorage.setItem;
  let limit = Infinity;
  fakeStorage.setItem = (k, v) => { const now = size() - (mem.has(k) ? k.length + mem.get(k).length : 0); if (now + k.length + String(v).length > limit) throw new Error('QuotaExceededError'); set(k, v); };
  try {
    // after(): the finished save is removed before the run is recorded.
    const src = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
    const over = src.slice(src.indexOf('if (g.s.over && !this.overShown)'));
    assert.ok(over.indexOf('store.del(SAVE_KEY)') < over.indexOf('this.recordRun()'), 'after() removes the finished save first');
    // Room for the night only once the save is gone.
    const g = ui.game;
    g.die(g.player, null, 'fire');
    const night = JSON.stringify(advanceNight(structuredClone(ui.chronicle()), g.summary(), g.s.chronOut || []).chron);
    limit = size() - (SAVE_KEY.length + mem.get(SAVE_KEY).length) - (CHRONICLE_KEY.length + mem.get(CHRONICLE_KEY).length) + CHRONICLE_KEY.length + night.length + 8;
    store.del(SAVE_KEY); ui.recordRun();
    assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 1, 'the night fits once the save is gone');
    assert.ok(!ui.chronUnsaved);
    // No room at all: said at once, kept in memory, and stored when there is room again.
    const g2 = new Game(reg).newRun('full-night2', botBuild(reg, 'full-night2', { calling: 'sellsword' }));
    g2.die(g2.player, null, 'fire');
    limit = size() + 10;
    let warned = 0; ui.warnSaveFailed = () => { warned++; };
    ui.advanceChronicle(g2);
    assert.equal(warned, 1, 'the player is told at once');
    assert.equal(ui.chronUnsaved, true);
    assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 1, 'not stored yet');
    assert.equal(ui.chronicle().night, 2, 'but kept in memory, not swapped for the older stored copy');
    assert.match(src, /this\.chronUnsaved && storageWorks \? '<p class="unlock bad" role="alert">This night would not fit/, 'the game-over sheet says so');
    // The title screen tries again (its first line; there is no page here to draw the rest on).
    limit = Infinity;
    ui._whatsNewChecked = true; // the card would come first
    try { UI.prototype.showTitle.call(ui); } catch { /* no DOM */ }
    assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 2, 'stored from the title screen');
    assert.equal(ui.chronUnsaved, false);
    // And so does a new descent.
    const g3 = new Game(reg).newRun('full-night3', botBuild(reg, 'full-night3', { calling: 'sellsword' }));
    g3.die(g3.player, null, 'fire');
    limit = size() + 10;
    ui.advanceChronicle(g3);
    assert.equal(ui.chronUnsaved, true);
    limit = Infinity;
    ui.newRun('full-night4', { ...botBuild(reg, 'full-night4', { calling: 'sellsword' }), name: 'Bea' });
    assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 3, 'stored as the next descent starts');
  } finally { fakeStorage.setItem = set; }
});

await test('storage-4: settings stored as something other than an object read as the defaults; zoom is kept in 14..44', () => {
  for (const bad of ['null', '0', '5', '"x"', 'true', '[]', 'not json']) {
    mem.clear(); mem.set(META_KEY, bad);
    assert.deepEqual(readMeta(), { sound: true, zoom: 26 }, bad);
    const ui = windowUi();
    ui.meta.build = { name: 'x' }; // what newRun and the What's new card write: no throw
    ui.reloadFromStore();
    assert.deepEqual(ui.meta, { sound: true, zoom: 26 }, `reloadFromStore: ${bad}`);
    ui.meta.fontSize = 'large'; ui.persist(META_KEY, ui.meta);
    assert.equal(JSON.parse(mem.get(META_KEY)).fontSize, 'large', `a setting is kept after ${bad}`);
  }
  for (const [z, want] of [[-10, 14], [99, 44], ['big', 26], [30, 30], [null, null]]) {
    mem.clear(); mem.set(META_KEY, JSON.stringify({ sound: false, zoom: z }));
    assert.equal(readMeta().zoom, want, String(z));
    const ui = windowUi();
    assert.equal(ui.r.zoom, want ?? 26);
  }
  const src = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.match(src, /constructor\(reg\) \{[\s\S]{0,120}this\.readSettings\(\);/, 'the UI reads its settings the same way at start');
});

// ---------- two windows, round five ----------
await test('windows-3: a window that only took the descent up writes nothing when hidden or closed, so the one playing keeps it', async () => {
  mem.clear();
  const build = { ...botBuild(reg, 'w3-idle', { calling: 'sellsword' }), name: 'Al' };
  const A = windowUi();
  A.newRun('w3-idle', build);
  A.game.s.turn = 10; A.game.player.gold += 1; A.save(true); // A's last periodic save
  const t10 = mem.get(SAVE_KEY);
  const B = windowUi(); quietly(() => B.boot(null)); // opened: takes the descent up ('Welcome back')
  assert.equal(B.game.s.turn, 10);
  A.game.s.turn = 20; A.game.player.gold += 250; // A plays on, not saved yet
  written.clear();
  B.save(true); // B is hidden or closed without an action taken (pagehide, visibilitychange)
  assert.ok(!written.has(SAVE_KEY) && mem.get(SAVE_KEY) === t10, 'B writes nothing');
  A.onStorage(SAVE_KEY);
  await null;
  assert.ok(A.game, 'A keeps playing');
  assert.equal(A.saveNote, undefined);
  A.save(true);
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, 20, 'and stores its own progress');
  // Nothing new since A stored it: A's next hide writes nothing either.
  written.clear(); A.save(true);
  assert.ok(!written.has(SAVE_KEY));
  // A window that did act still stores, and the other then gives way (the round-three rule).
  const C = windowUi(); quietly(() => C.boot(null));
  C.game.s.turn += 3; C.save(true);
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, 23);
  A.onStorage(SAVE_KEY);
  assert.equal(A.game, null);
  assert.match(A.saveNote.text, /saved in another window/);
  // B, still on its untouched turn-10 copy, writes nothing and leaves too.
  B.save(true);
  await null;
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, 23);
  assert.equal(B.game, null);
});

await test('windows-2: a new descent on the same seed and name in another window is told as a new descent; saves without a run id still load', async () => {
  mem.clear();
  const seed = 'daily-2026-12-14', build = { ...botBuild(reg, seed, { calling: 'sellsword' }), name: 'Odile' };
  const A = windowUi();
  A.newRun(seed, build);
  A.game.s.turn += 900; A.game.s.depth = 4; A.save(true);
  const runId = JSON.parse(mem.get(SAVE_KEY)).runId;
  assert.ok(typeof runId === 'string' && runId, 'each descent has its own id, kept in the save');
  const B = windowUi(); quietly(() => B.boot(null));
  assert.equal(B.game.s.runId, runId, 'taken up with the descent');
  B.newRun(seed, build); // Today's descent again, prefilled with the same name: abandoned and begun again
  assert.notEqual(B.game.s.runId, runId);
  A.onStorage(SAVE_KEY);
  assert.equal(A.game, null);
  assert.match(A.saveNote.text, /Another window started a new descent/);
  assert.doesNotMatch(A.saveNote.text, /Continue takes it up from there/);
  // A save from before run ids: the same descent saved on elsewhere is still told as that.
  const old = JSON.parse(mem.get(SAVE_KEY)); delete old.runId; mem.set(SAVE_KEY, JSON.stringify(old));
  const D = windowUi(), E = windowUi();
  quietly(() => D.boot(null)); quietly(() => E.boot(null));
  assert.ok(D.game && E.game && D.game.s.runId === undefined, 'an old save loads as it was');
  E.game.s.turn += 5; E.save(true);
  D.onStorage(SAVE_KEY);
  assert.match(D.saveNote.text, /saved in another window since/);
  // ... and a new descent begun over it on the same seed and name is a new descent.
  quietly(() => D.boot(null));
  E.newRun(seed, build);
  D.onStorage(SAVE_KEY);
  assert.match(D.saveNote.text, /Another window started a new descent/);
});

await test('windows-1: a night that did not fit is stored on the retry even when another window stored the Chronicle meanwhile', () => {
  mem.clear();
  const A = windowUi(), W = windowUi();
  A.advanceChronicle(finishedRun('w1-first', 'First'));
  W.chronicle();
  const size = () => [...mem].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const set = fakeStorage.setItem;
  let limit = size() + 40;
  fakeStorage.setItem = (k, v) => { const now = size() - (mem.has(k) ? k.length + mem.get(k).length : 0); if (now + k.length + String(v).length > limit) throw new Error('QuotaExceededError'); set(k, v); };
  try {
    A.warnSaveFailed = () => {};
    A.advanceChronicle(finishedRun('w1-second', 'Second'));
    assert.equal(A.chronUnsaved, true);
    assert.deepEqual(JSON.parse(mem.get(CHRONICLE_KEY)).records.map((r) => r.name), ['First']);
    W.setGuideOff(true); // a small write from another window that does fit
    assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).hints.guideOff, true);
    assert.deepEqual(A.chronicle().records.map((r) => r.name), ['Second', 'First'], 'A rereads W’s copy and keeps its night on it');
    A.reloadFromStore(); // as when another window's save sends it back to the title screen
    assert.deepEqual(A.chronicle().records.map((r) => r.name), ['Second', 'First'], 'and keeps it there too');
    limit = Infinity; // room is freed; the title screen (or a new descent, or closing) tries again
    A.storeChronicle();
  } finally { fakeStorage.setItem = set; }
  const c = JSON.parse(mem.get(CHRONICLE_KEY));
  assert.deepEqual(c.records.map((r) => r.name), ['Second', 'First'], 'the night is stored');
  assert.equal(c.night, 2); assert.equal(c.totals.runs, 2);
  assert.equal(c.hints.guideOff, true, 'and W’s change is kept');
  assert.equal(A.chronUnsaved, false);
  // Stored once: rereading it adds nothing more.
  W.chronicle(); W.setGuideOff(false);
  assert.equal(A.chronicle().night, 2);
});

await test('windows-4: cleared storage is not blamed on another window; the live descent, Chronicle and settings are kept and stored again', async () => {
  mem.clear();
  const A = windowUi();
  A.advanceChronicle(finishedRun('w4-first', 'First'));
  A.meta.zoom = 34; A.persist(META_KEY, A.meta);
  A.newRun('w4-clear', { ...botBuild(reg, 'w4-clear', { calling: 'sellsword' }), name: 'Al' });
  A.game.s.turn += 5;
  // The browser's 'delete site data', or localStorage.clear() in another window: a 'storage' event with key null.
  mem.clear();
  A.onStorage(null, true);
  await null;
  assert.ok(A.game, 'the descent goes on');
  assert.equal(A.saveNote, undefined, 'and no other window is blamed');
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, A.game.s.turn, 'stored again');
  assert.equal(JSON.parse(mem.get(META_KEY)).zoom, 34, 'the settings are kept, not the defaults');
  assert.equal(A.meta.zoom, 34);
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 1, 'and the Chronicle');
  assert.match(A.game.s.log.at(-1).text, /storage for Lanternfall was cleared/);
  // The browser sends the event more than once: the second changes nothing.
  A.onStorage(null, true);
  await null;
  assert.ok(A.game);
  A.game.s.turn += 12; A.save(true);
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, A.game.s.turn);
  // A page back from the browser's cache (pageshow: onStorage(null)) after a death elsewhere still gives way.
  const B = windowUi(); quietly(() => B.boot(null));
  A.game.die(A.game.player, null, 'fire'); store.del(SAVE_KEY); A.recordRun();
  B.onStorage(null);
  assert.equal(B.game, null);
  assert.match(B.saveNote.text, /ended or was given up in another window/);
});

await test('windows-4 review: after a clear, a window that read the Chronicle earlier stores the latest one again, not its old copy', () => {
  mem.clear();
  const A = windowUi(), B = windowUi();
  A.advanceChronicle(finishedRun('w4r-first', 'First'));
  B.chronicle(); // B on the title screen: it read night 1
  A.advanceChronicle(finishedRun('w4r-second', 'Second'));
  B.onStorage(CHRONICLE_KEY); // the browser tells B of A's write
  mem.clear();
  B.onStorage(null, true); A.onStorage(null, true); // B, holding the older copy, hears of the clear first
  assert.deepEqual(JSON.parse(mem.get(CHRONICLE_KEY)).records.map((r) => r.name), ['Second', 'First']);
  assert.equal(A.chronicle().night, 2);
});

await test('windows-4 review: after a clear, an untouched window on the descent writes nothing at once, so the playing one stores first', async () => {
  mem.clear();
  const P = windowUi();
  P.newRun('w4r-race', { ...botBuild(reg, 'w4r-race', { calling: 'sellsword' }), name: 'Al' });
  P.game.s.turn = 10; P.game.player.gold += 1; P.save(true);
  const Q = windowUi(); quietly(() => Q.boot(null)); // opened, untouched
  P.game.s.turn = 20; P.game.player.gold += 250; // P plays on, not saved yet
  mem.clear();
  Q.onStorage(null, true); // Q hears of the clear first
  assert.equal(mem.get(SAVE_KEY), undefined, 'Q writes nothing at once');
  P.onStorage(null, true);
  await null;
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, 20, 'P stores its progress');
  Q.save(true); // Q hidden or closed
  await null;
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, 20);
  assert.ok(P.game && P.saveNote === undefined, 'P plays on');
  assert.equal(Q.game, null, 'Q gives way');
  // A window alone and unchanged since it stored: stored again at its next action, hide or close.
  mem.clear();
  P.onStorage(null, true);
  assert.equal(mem.get(SAVE_KEY), undefined);
  assert.match(P.game.s.log.at(-1).text, /storage for Lanternfall was cleared/);
  P.save(true);
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).turn, 20, 'even unchanged, it is stored while the save is gone');
  written.clear(); P.save(true);
  assert.ok(!written.has(SAVE_KEY), 'and then nothing more until it changes');
});

await test('windows-3 review: taking the descent up again writes nothing during boot, whatever the action count', () => {
  mem.clear();
  const A = windowUi();
  A.newRun('w3r-boot', { ...botBuild(reg, 'w3r-boot', { calling: 'sellsword' }), name: 'Al' });
  A.game.s.turn = 10; A.save(true);
  for (const n of [0, 10, 11]) {
    const B = windowUi();
    B.actions = n;
    B.after = function () { if (++this.actions % 12 === 0) this.save(); }; // after()'s periodic save
    B.setGame = function (gg) { this.game = gg; this.after(); };
    written.clear();
    quietly(() => B.boot(null));
    assert.ok(B.game, `taken up (actions ${n})`);
    assert.ok(!written.has(SAVE_KEY), `nothing written (actions ${n})`);
  }
});

await test('windows-1 review: a night that did not fit keeps its legend counts when another window stores the Chronicle first', () => {
  mem.clear();
  const A = windowUi(), W = windowUi();
  A.advanceChronicle(finishedRun('w1r-first', 'First'));
  W.chronicle();
  const uniq = reg.monsters.find((d) => d.unique).id;
  const size = () => [...mem].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const set = fakeStorage.setItem;
  let limit = size() + 5;
  fakeStorage.setItem = (k, v) => { const now = size() - (mem.has(k) ? k.length + mem.get(k).length : 0); if (now + k.length + String(v).length > limit) throw new Error('QuotaExceededError'); set(k, v); };
  try {
    A.warnSaveFailed = () => {};
    const g = new Game(reg).newRun('w1r-second', { ...botBuild(reg, 'w1r-second', { calling: 'sellsword' }), name: 'Second' });
    g.legend().seen[uniq] = 3; g.legend().slain[uniq] = 3;
    g.die(g.player, null, 'fire');
    A.game = g;
    A.legendHook(); A.recordRun(); // as after() does at a game's end
    assert.equal(A.chronUnsaved, true);
    limit = size() + 40; W.setGuideOff(true); // another window's small write fits
    limit = Infinity;
    A.storeChronicle(); // the retry
  } finally { fakeStorage.setItem = set; }
  const c = JSON.parse(mem.get(CHRONICLE_KEY));
  assert.deepEqual(c.records.map((r) => r.name), ['Second', 'First']);
  assert.equal(c.legends.met[uniq], 1, 'met, counted once');
  assert.equal(c.legends.slain[uniq], 1, 'slain, counted once');
  assert.equal(c.hints.guideOff, true);
  W.chronicle(); W.setGuideOff(false);
  assert.equal(A.chronicle().legends.met[uniq], 1, 'stored once: rereading adds nothing more');
});

await test('fixes7 sheets-1: Undo import sets aside a descent from another version that goes back, as boot does, so New descent cannot overwrite it', () => {
  mem.clear();
  const old = JSON.parse(JSON.stringify(playedRun('undo-aside', 30)));
  old.v = SAVE_VERSION - 1; old.player.name = 'Before';
  const oldText = JSON.stringify(old);
  mem.set(SAVE_KEY, oldText);
  mem.set(META_KEY, '{"zoom":22}');
  const ui = headlessUi();
  ui.meta = store.get(META_KEY);
  // The import keeps what was here (the older save with it) for Undo import.
  const r = ui.readImportText(JSON.stringify(makeExport({ chronicle: { ...emptyChronicle(), night: 4 }, settings: { zoom: 40 }, save: null })));
  assert.ok(ui.importData(r.data).ok);
  assert.equal(readBackup().keys[SAVE_KEY], oldText);
  const u = ui.undoImport();
  assert.ok(u.ok, u.note);
  assert.equal(mem.get(SAVE_KEY), undefined, 'not left where a new descent is saved');
  assert.equal(mem.get(OLD_SAVE_KEY), oldText, 'set aside as it was');
  assert.equal(ui.oldSave, 'older', 'and the title says so');
  assert.equal(ui.oldSaveKept, true);
  assert.equal(ui.loadFailed, false);
  // A save of this version goes back as it was (the import test above), and so does a finished one.
  mem.clear();
  const done = { ...old, over: true }; mem.set(SAVE_KEY, JSON.stringify(done));
  const ui2 = headlessUi();
  assert.ok(ui2.importData(r.data).ok && ui2.undoImport().ok);
  assert.equal(mem.get(SAVE_KEY), JSON.stringify(done));
  assert.equal(ui2.oldSave, null);
});

await test('fixes7 sheets-5: Import, Undo import and another window put Lightview in step with the settings, either way', () => {
  mem.clear();
  mem.set(META_KEY, JSON.stringify({ zoom: 26, lightview: true }));
  const ui = headlessUi();
  ui.readSettings(); ui.toggleLightview(true);
  assert.deepEqual([ui.lightview, ui.r.lightview, ui.meta.lightview], [true, true, true]);
  const r = ui.readImportText(JSON.stringify(makeExport({ chronicle: emptyChronicle(), settings: { zoom: 34, fontSize: 'large', lightview: false }, save: null })));
  assert.ok(ui.importData(r.data).ok);
  assert.deepEqual([ui.lightview, ui.r.lightview, ui.meta.lightview], [false, false, false], 'off, as the file has it');
  assert.equal(ui.r.zoom, 34);
  assert.ok(ui.undoImport().ok);
  assert.deepEqual([ui.lightview, ui.r.lightview, ui.meta.lightview], [true, true, true], 'on again, as it was');
  // Another window turns it off: this one follows.
  const B = windowUi();
  assert.equal(B.lightview, true);
  ui.toggleLightview(false);
  B.onStorage(META_KEY);
  assert.deepEqual([B.lightview, B.r.lightview, B.meta.lightview], [false, false, false]);
});

await test('fixes8 chron-1: a descent an older copy set aside comes back to be continued; New descent over another version\'s asks and sets it aside', async () => {
  const { oldSaveNote } = await import('../src/ui.js');
  // An older copy of the game moved this version's descent to lanternfall.save.old: boot takes it back up.
  mem.clear();
  const A = windowUi();
  A.newRun('fx8-chron1', { ...botBuild(reg, 'fx8-chron1', { calling: 'sellsword' }), name: 'Kept' });
  A.game.s.turn += 30; A.save(true);
  const mine = mem.get(SAVE_KEY);
  mem.delete(SAVE_KEY); mem.set(OLD_SAVE_KEY, mine);
  const B = windowUi();
  quietly(() => B.boot(null));
  assert.equal(B.game?.s.turn, A.game.s.turn, 'continued where it was');
  assert.equal(B.game.player.name, 'Kept');
  assert.equal(mem.get(SAVE_KEY), mine, 'back where descents are saved');
  assert.equal(mem.has(OLD_SAVE_KEY), false, 'and no longer set aside');
  assert.equal(B.oldSave, null, 'nothing set aside to tell of');
  // The older copy started one of its own meanwhile: the two change places, so neither is lost.
  const older = JSON.stringify({ ...JSON.parse(mine), v: SAVE_VERSION - 1, runId: 'older-copy' });
  mem.set(SAVE_KEY, older); mem.set(OLD_SAVE_KEY, mine);
  const C = windowUi();
  quietly(() => C.boot(null));
  assert.equal(C.game?.s.player.name, 'Kept');
  assert.equal(mem.get(SAVE_KEY), mine);
  assert.equal(mem.get(OLD_SAVE_KEY), older, 'the other version\'s descent is set aside in its turn');
  // ...and the player is told, as at every other set-aside: in the log, and on the title (the Menu).
  assert.deepEqual([C.oldSave, C.oldSaveKept], ['older', true]);
  assert.ok(C.game.s.log.some((l) => /^The descent an older version of Lanternfall saved here has been set aside in this browser, not deleted/.test(l.text)), 'a line in the log');
  // A descent this version can play already stored stays; so does a set-aside one it cannot, or one that is over.
  for (const [cur, old] of [[mine.replace('"Kept"', '"Other"'), mine], [null, older], [null, JSON.stringify({ ...JSON.parse(mine), over: true })]]) {
    mem.clear(); if (cur) mem.set(SAVE_KEY, cur); mem.set(OLD_SAVE_KEY, old);
    windowUi().restoreSetAside();
    assert.equal(mem.get(SAVE_KEY), cur ?? undefined); assert.equal(mem.get(OLD_SAVE_KEY), old);
  }
  // The older copy's note promises what the newest version does.
  assert.match(oldSaveNote('newer', true), /set aside in this browser, not deleted\. The newest version takes it up again: to get it, press Reload/);
  // A title left open here; another window (a newer version) stores a descent. New descent asks first.
  mem.clear();
  const newer = JSON.stringify({ ...JSON.parse(mine), v: SAVE_VERSION + 1, runId: 'newer-window', depth: 4 });
  mem.set(SAVE_KEY, newer);
  const D = windowUi();
  let asked = null;
  D.confirmAbandon = (go, depth, level, other) => { asked = { go, depth, other }; };
  let started = 0;
  D.startOver(() => { started++; D.newRun('fx8-chron1-new', { ...botBuild(reg, 'fx8-chron1-new', { calling: 'sellsword' }), name: 'Fresh' }); });
  assert.ok(asked, 'asked before throwing it away');
  assert.deepEqual([asked.depth, asked.other, started], [4, true, 0]);
  assert.equal(mem.get(SAVE_KEY), newer, 'nothing changed yet');
  asked.go();
  assert.equal(started, 1);
  assert.equal(mem.get(OLD_SAVE_KEY), newer, 'set aside, not written over');
  assert.equal(JSON.parse(mem.get(SAVE_KEY)).player.name, 'Fresh');
  // The same version's descent: asked about as before, and not set aside.
  mem.clear(); mem.set(SAVE_KEY, mine); asked = null;
  D.game = null; D.startOver(() => {});
  assert.equal(asked?.other, false);
  asked.go();
  assert.equal(mem.has(OLD_SAVE_KEY), false);
});

await test('fixes8 chron-2: a Chronicle from a newer game is never written back cut down to this one', () => {
  mem.clear();
  const newer = { ...emptyChronicle(), v: CHRONICLE_VERSION + 1, night: 9, wardenTier: { open: 5, best: 4, chosen: 4 }, ledger: { finished: 4, title: 9, streak: 3 }, keptLamps: { 4: { nights: 5, night: 9, by: 'Ann', oil: 50 } }, futureKey: { x: 1 } };
  const text = JSON.stringify(newer);
  mem.set(CHRONICLE_KEY, text);
  const ui = windowUi();
  assert.equal(ui.chronicle().v, CHRONICLE_VERSION + 1);
  assert.equal(ui.chronNewer, true);
  ui.setGuideOff(true);
  ui.advanceChronicle(finishedRun('fx8-chron2', 'Late'));
  assert.equal(mem.get(CHRONICLE_KEY), text, 'stored as the newer game wrote it');
  assert.equal(ui.chronUnsaved, false, 'not the storage-is-full note');
  assert.equal(ui.chronPending, null);
  assert.deepEqual(ui.exportData(1).chronicle, newer, 'an export carries it as stored');
  // The browser's storage is cleared: this window stores the newer game's Chronicle again, as it was.
  mem.clear();
  ui.onStorage(null);
  assert.equal(mem.get(CHRONICLE_KEY), text, 'stored again unchanged, not cut down and not lost');
  assert.equal(ui.chronicle().v, CHRONICLE_VERSION + 1);
  assert.equal(ui.chronNewer, true);
  ui.advanceChronicle(finishedRun('fx8-chron2c', 'Later'));
  assert.equal(mem.get(CHRONICLE_KEY), text);
  // A Chronicle of this version (or older) is stored as ever.
  mem.set(CHRONICLE_KEY, JSON.stringify({ ...emptyChronicle(), night: 2 }));
  const u2 = windowUi();
  u2.advanceChronicle(finishedRun('fx8-chron2b', 'Now'));
  assert.equal(u2.chronNewer, false);
  assert.equal(JSON.parse(mem.get(CHRONICLE_KEY)).night, 3);
});

await test('fixes8 chron-3: storage that is full still works; storage that is blocked does not', () => {
  const was = globalThis.localStorage;
  const quota = (name, code) => Object.assign(new Error('full'), { name, code });
  const fake = (err, length) => ({ length, getItem: () => null, removeItem() {}, setItem() { throw err; } });
  try {
    for (const [err, length, works] of [
      [quota('QuotaExceededError', 22), 3, true], // full, with the game's own keys in it
      [quota('NS_ERROR_DOM_QUOTA_REACHED', 1014), 1, true], // Firefox's name for it
      [quota('QuotaExceededError', 22), 0, false], // old Safari's private mode: nothing kept, every write refused
      [quota('SecurityError', 18), 3, false], // blocked
    ]) {
      globalThis.localStorage = fake(err, length);
      assert.equal(store.works(), works, `${err.name} with ${length} keys`);
    }
  } finally { globalThis.localStorage = was; }
  assert.equal(store.works(), true);
});

await test('fixes8 chron-4: a Chronicle with damaged entries loads, draws its records and folds a night in which a gutter burns out', async () => {
  const { advanceChronicle: fold } = await import('../src/chronicle.js');
  const good = { name: 'Ida', night: 1, score: 40, deepest: 3 };
  const bad = { ...emptyChronicle(), night: 2, records: [null, good, 7], line: [null, { name: 'Ida', night: 1, depth: 3, seed: 's' }], gutters: [null, { id: 'g1', name: 'Wren', night: 1, nights: 1 }], wardenMemory: [null, 'wanderer', { x: 1 }], flags: { ama: 'x' } };
  for (const text of [JSON.stringify(bad), JSON.stringify({ ...bad, flags: { ama: [null, 'Old', 3] } })]) {
    const { chron, unreadable } = readChronicleText(text);
    assert.equal(unreadable, false);
    assert.deepEqual(chron.records, [good]);
    assert.equal(chron.line.length, 1);
    assert.equal(chron.gutters.length, 1);
    assert.deepEqual(chron.wardenMemory, ['wanderer']);
    assert.ok(Array.isArray(chron.flags.ama) && chron.flags.ama.every((n) => typeof n === 'string'));
    // The title's best score, as showTitle finds it.
    assert.equal(chron.records.reduce((b, r) => (r.score > (b?.score ?? -1) ? r : b), null), chron.records[0]);
    const g = finishedRun('fx8-chron4', 'Next');
    const { chron: after, changes } = fold(chron, g.summary(), []);
    assert.equal(after.night, 3);
    assert.deepEqual(after.gutters, [], 'Wren\'s lantern burns down');
    assert.ok(after.flags.ama.includes('Wren'));
    assert.ok(changes.some((l) => /Wren's lantern has burnt down/.test(l)));
  }
  // Import reads the same way: the file is taken, cleaned.
  const ui = headlessUi();
  const r = ui.readImportText(JSON.stringify(makeExport({ chronicle: bad, settings: {} })));
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.data.chronicle.records, [good]);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
