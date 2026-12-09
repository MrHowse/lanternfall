#!/usr/bin/env node
// Saves and the Chronicle (roadmap group 3): the one store every lasting key
// goes through, legends moved into the Chronicle, and export and import.
// Run with: node tools/test-saves.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Game } from '../src/game.js';
import { emptyChronicle, CHRONICLE_KEY, CHRONICLE_VERSION, readChronicleText, chronicleFromMeta, migrateChronicle, chronicleBackupKey, CHRONICLE_BACKUP_KEY } from '../src/chronicle.js';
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
  for (const k of Object.keys(raw)) if (k !== 'v') assert.deepEqual(chron[k], raw[k], k);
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
  ui.legendHook();
  ui.legendHook(); // once a run
  const c = JSON.parse(mem.get(CHRONICLE_KEY));
  assert.deepEqual(c.legends, { met: { grubnak: 1 }, slain: { grubnak: 1 }, relics: { 'dawn-sliver': 1 } });
  assert.ok(!mem.has(META_KEY) || JSON.parse(mem.get(META_KEY)).legends === undefined);
  assert.equal(ui.meta.legends, undefined);
});


console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
