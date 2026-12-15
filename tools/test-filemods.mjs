#!/usr/bin/env node
// Tests for mods loaded from a file on the live site (roadmap group 13b):
// src/filemods.js (the import rewrite, the stored list, loading), the registry's
// fileMods, the run record's `mods` and the "modded" mark, the storage key, and
// the wiring of src/main.js and the Mods sheet (src/ui-mods.js).
// Run with: node tools/test-filemods.mjs
//
// Node imports a mod's text through a data: URL (importData) where the browser
// uses a blob: URL (importBlob); both have no folder of their own, so the same
// rewrite is what makes relative imports work in each. The browser side was
// checked by hand in headless Chromium (see the roadmap's Built note).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { Game, buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import mods from '../mods/index.js';
import { rewriteImports, readFileMods, addFileMod, setFileModOn, removeFileMod, fileModProblem, loadFileMods, switchOffFailed, failedNote, importData, FILEMOD_MAX_CHARS } from '../src/filemods.js';
import { store, FILEMODS_KEY, LASTING_KEYS, isLastingKey } from '../src/store.js';
import { emptyChronicle, advanceChronicle, normaliseChronicle, CHRONICLE_VERSION } from '../src/chronicle.js';
import { hintList, pickHint } from '../src/hints.js';
import { HINTS } from '../src/data/hints.js';
import { precacheList } from './stamp-version.mjs';

const ROOT = new URL('../', import.meta.url);
const MODS_BASE = new URL('mods/', ROOT).href;
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const base = { monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS };

let failed = 0, passed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
// A quiet console.error while a test makes things fail on purpose.
async function quietly(fn) {
  const was = console.error; console.error = () => {};
  try { return await fn(); } finally { console.error = was; }
}

// MODDING's own hint example, as a file a player might load: it imports from the game.
const HINT_MOD = `import { facts } from '../src/data/hints.js';
export default {
  name: 'Glowworm hint',
  setup(api) {
    api.filter('hints', (game, list) => [...list, {
      id: 'filemod-glowworm',
      when: (g, e) => e.t === 'tick' && facts(g).mons.some((m) => m.type === 'rat'),
      text: 'A rat. Whatever it is, it is not a glowworm.',
    }]);
  },
};`;

await test('rewriteImports: from, export from, bare import and import() with ./ and ../ become full URLs', () => {
  const b = 'https://example.org/lanternfall/mods/';
  const code = [
    "import { facts } from '../src/data/hints.js';",
    'import x from "./helper.js";',
    "export { y } from './more/y.js';",
    "export * from '../src/rng.js';",
    "import './side.js';",
    "const m = await import('../src/data/items.js');",
    "const n = await import ( './z.js' );",
    "import{a}from'./tight.js';",
  ].join('\n');
  const out = rewriteImports(code, b);
  assert.match(out, /from 'https:\/\/example\.org\/lanternfall\/src\/data\/hints\.js'/);
  assert.match(out, /from "https:\/\/example\.org\/lanternfall\/mods\/helper\.js"/);
  assert.match(out, /from 'https:\/\/example\.org\/lanternfall\/mods\/more\/y\.js'/);
  assert.match(out, /export \* from 'https:\/\/example\.org\/lanternfall\/src\/rng\.js'/);
  assert.match(out, /import 'https:\/\/example\.org\/lanternfall\/mods\/side\.js'/);
  assert.match(out, /import\('https:\/\/example\.org\/lanternfall\/src\/data\/items\.js'\)/);
  assert.match(out, /import \( 'https:\/\/example\.org\/lanternfall\/mods\/z\.js' \)/);
  assert.match(out, /from'https:\/\/example\.org\/lanternfall\/mods\/tight\.js'/);
  assert.ok(!/'\.\.?\//.test(out) && !/"\.\.?\//.test(out), out);
});

await test('rewriteImports: leaves bare names, full URLs, root paths, templates, variables and ordinary strings alone', () => {
  const b = 'https://example.org/mods/';
  const keep = [
    "import _ from 'lodash';",
    "import y from 'https://cdn.example.com/y.js';",
    "import r from '/src/rng.js';",
    'const m = await import(`./${name}.js`);',
    'const k = await import(path);',
    "const s = './not-an-import.js';",
    "fetch('../data.json');",
  ].join('\n');
  assert.equal(rewriteImports(keep, b), keep);
});

await test('a file mod that imports from the game runs: its hint is in the list and fires', async () => {
  const ns = await importData(rewriteImports(HINT_MOD, MODS_BASE));
  const { mods: loaded, failed: bad } = await loadFileMods([{ name: 'glow.js', code: HINT_MOD, on: true }], MODS_BASE, importData);
  assert.equal(bad.length, 0, JSON.stringify(bad));
  assert.equal(typeof ns.default.setup, 'function');
  const reg = buildRegistry(base, [...mods, ...loaded]);
  assert.deepEqual(reg.fileMods, ['Glowworm hint']);
  assert.deepEqual(reg.fileModFiles, ['glow.js']);
  assert.ok(reg.modNames.includes('Glowworm hint'));
  const g = new Game(reg).newRun('filemod-hint');
  g.enterLevel(1);
  assert.ok(hintList(g).some((h) => h.id === 'filemod-glowworm'));
  // Only it can fire: every base hint counts as seen.
  const chron = emptyChronicle();
  for (const h of HINTS) chron.hints[h.id] = true;
  g.s.monsters = [];
  g.spawn('rat', g.player.x + 1, g.player.y, { asleep: true });
  g.afterMove();
  assert.equal(pickHint(g, [], { chron })?.id, 'filemod-glowworm');
});

await test('without the rewrite, a relative import in a data: or blob: module has nowhere to resolve', async () => {
  await assert.rejects(importData(HINT_MOD));
});

await test('loadFileMods: off files are skipped; a broken file or one with no setup fails, is named, and is switched off', async () => {
  const list = [
    { name: 'good.js', code: 'export default { name: "Good", setup(api) { api.editMonster("rat", { hp: 5 }); } };', on: true },
    { name: 'off.js', code: 'throw new Error("should never run")', on: false },
    { name: 'syntax.js', code: 'export default {', on: true },
    { name: 'nosetup.js', code: 'export default { name: "No setup" };', on: true },
    { name: 'nameless.js', code: 'export default { setup() {} };', on: true },
  ];
  const r = await quietly(() => loadFileMods(list, MODS_BASE, importData));
  assert.deepEqual(r.mods.map((m) => m.name), ['Good', 'nameless.js']);
  assert.ok(r.mods.every((m) => m.fileMod === true));
  assert.deepEqual(r.mods.map((m) => m.file), ['good.js', 'nameless.js']);
  assert.deepEqual(r.failed.map((f) => f.name), ['syntax.js', 'nosetup.js']);
  assert.match(r.failed[1].error, /setup\(api\)/);
  assert.deepEqual(r.list.map((e) => e.on), [true, false, false, false, true]);
  const note = failedNote(r.failed);
  assert.match(note, /^2 mods from files failed to load and are switched off: syntax\.js \(.+\); nosetup\.js/);
  assert.equal(failedNote([]), '');
  assert.match(failedNote([{ name: '<b>x</b>.js', error: '<i>' }]), /&lt;b&gt;x&lt;\/b&gt;\.js \(&lt;i&gt;\)/, 'names and errors are escaped');
});

await test('buildRegistry: a file mod whose setup throws is not loaded and is reported; built-in mods are not file mods', async () => {
  const r = await loadFileMods([{ name: 'throws.js', code: 'export default { name: "Thrower", setup() { throw new Error("boom"); } };', on: true }], MODS_BASE, importData);
  const reg = await quietly(() => buildRegistry(base, [...mods, ...r.mods]));
  assert.deepEqual(reg.fileMods, []);
  assert.deepEqual(reg.fileModsFailed, [{ name: 'throws.js', error: 'boom' }]);
  assert.ok(!reg.modNames.includes('Thrower'));
  assert.deepEqual(switchOffFailed([{ name: 'throws.js', code: 'x', on: true }], reg.fileModsFailed), [{ name: 'throws.js', code: 'x', on: false }]);
  const plain = buildRegistry(base, mods);
  assert.ok(plain.modNames.length >= 1);
  assert.deepEqual(plain.fileMods, [], 'mods/index.js does not count as modded');
});

await test('buildRegistry: a file mod that adds content and then throws leaves nothing behind; other mods still load', async () => {
  const half = 'export default { name: "Half", setup(api) { api.addMonster({ id: "halfmon", name: "h", glyph: "h", colour: "#ffffff", hp: 3, atk: "1d2", acc: 50, dodge: 10, armour: 0, speed: 100, xp: 1, depth: [1, 3], freq: 500, desc: "x" }); api.on("afterMove", () => {}); throw new Error("boom"); } };';
  const r = await loadFileMods([{ name: 'half.js', code: half, on: true }, { name: 'good.js', code: 'export default { name: "Good", setup() {} };', on: true }], MODS_BASE, importData);
  const reg = await quietly(() => buildRegistry(base, [...mods, ...r.mods]));
  assert.ok(!reg.monster.halfmon, 'what the setup added before it threw is gone');
  assert.ok(!reg.monsters.some((d) => d.id === 'halfmon'));
  assert.deepEqual(reg.fileModsFailed, [{ name: 'half.js', error: 'boom' }]);
  assert.deepEqual(reg.fileMods, ['Good']);
  assert.deepEqual(reg.builtInModNames, mods.map((m) => m.name));
  const g = new Game(reg).newRun('half');
  g.enterLevel(1);
  assert.equal(g.s.monsters.filter((m) => m.type === 'halfmon').length, 0);
  assert.deepEqual(g.summary().mods, ['Good']);
  // With no other file mod, the run is plain.
  const r2 = await loadFileMods([{ name: 'half.js', code: half, on: true }], MODS_BASE, importData);
  const reg2 = await quietly(() => buildRegistry(base, [...mods, ...r2.mods]));
  assert.ok(!reg2.monster.halfmon);
  assert.ok(!('mods' in new Game(reg2).newRun('half2').summary()));
});

await test('built-in mods are told apart from file mods by where they came from, not by name', async () => {
  const { installModsUi } = await import('../src/ui-mods.js');
  const copy = read('mods/example.js');
  const r = await loadFileMods([{ name: 'example.js', code: copy, on: true }], MODS_BASE, importData);
  const reg = buildRegistry(base, [...mods, ...r.mods]);
  const name = mods[0].name;
  assert.deepEqual(reg.builtInModNames, [name], 'the built-in example still counts as built in');
  assert.deepEqual(reg.fileMods, [name]);
  class Fake {}
  installModsUi(Fake);
  const line = Fake.prototype.modsLineHtml.call({ reg });
  assert.ok(line.includes(`Mods loaded: ${name}, ${name} (from a file).`), line);
  const sheet = read('src/ui-mods.js');
  assert.match(sheet, /id="m-twins"/, 'the sheet warns when a file mod has a built-in mod\'s name');
});

await test('under ?nomods the sheet does not ask for a reload, and its reload button drops ?nomods', () => {
  const sheet = read('src/ui-mods.js');
  assert.match(sheet, /const changed = !st\.off && /);
  assert.match(sheet, /searchParams\.delete\('nomods'\)/);
  assert.match(sheet, /Reload without <code>\?nomods<\/code>/);
});

await test('the stored list: add, replace, switch, remove, and a round trip through storage', () => {
  const mem = new Map();
  const was = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    let list = readFileMods(store.get(FILEMODS_KEY, []));
    assert.deepEqual(list, []);
    list = addFileMod(list, 'a.js', 'A1');
    list = addFileMod(list, 'b.js', 'B');
    list = setFileModOn(list, 'a.js', false);
    list = addFileMod(list, 'a.js', 'A2'); // the same name again: replaced, and on
    assert.deepEqual(list, [{ name: 'b.js', code: 'B', on: true }, { name: 'a.js', code: 'A2', on: true }]);
    list = setFileModOn(list, 'b.js', false);
    assert.ok(store.set(FILEMODS_KEY, list));
    assert.deepEqual(readFileMods(store.get(FILEMODS_KEY, [])), list);
    list = removeFileMod(list, 'b.js');
    assert.deepEqual(list.map((e) => e.name), ['a.js']);
    // Junk in storage reads as an empty or cleaned list.
    assert.deepEqual(readFileMods('nope'), []);
    assert.deepEqual(readFileMods([null, { name: 'x.js' }, { name: '', code: 'y' }, { name: 'z.js', code: 'z', on: 'yes' }, { name: 'z.js', code: 'again' }]), [{ name: 'z.js', code: 'z', on: true }]);
  } finally { globalThis.localStorage = was; }
});

await test('fileModProblem: only non-empty .js files that fit are taken', () => {
  assert.equal(fileModProblem('mine.js', 'export default {}'), '');
  assert.equal(fileModProblem('mine.mjs', 'export default {}'), '');
  assert.match(fileModProblem('mine.txt', 'x'), /not a \.js file/);
  assert.match(fileModProblem('mine.js', '  \n'), /empty/);
  assert.match(fileModProblem('big.js', 'x'.repeat(FILEMOD_MAX_CHARS + 1)), /too big/);
});

await test('the storage key is a lasting key, and an export never carries it', () => {
  assert.equal(FILEMODS_KEY, 'lanternfall.filemods.v1');
  assert.ok(isLastingKey(FILEMODS_KEY));
  assert.equal(LASTING_KEYS.find((k) => k.key === FILEMODS_KEY).exported, false);
});

await test('the run record: `mods` only when a file mod was loaded, kept across a save, and folded into the Chronicle', async () => {
  const plain = new Game(buildRegistry(base, mods)).newRun('rec-plain');
  assert.ok(!('mods' in plain.summary()));
  assert.ok(!('fileMods' in plain.toJSON()));
  const r = await loadFileMods([{ name: 'good.js', code: 'export default { name: "Good", setup() {} };', on: true }], MODS_BASE, importData);
  const reg = buildRegistry(base, [...mods, ...r.mods]);
  const g = new Game(reg).newRun('rec-modded');
  assert.deepEqual(g.summary().mods, ['Good']);
  // Saved with the mod, loaded without it: still a modded run.
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  assert.deepEqual(save.fileMods, ['Good']);
  const back = new Game(buildRegistry(base, mods), save);
  assert.deepEqual(back.summary().mods, ['Good']);
  const { chron } = advanceChronicle(emptyChronicle(), { ...back.summary(), date: 1 }, []);
  assert.deepEqual(chron.records[0].mods, ['Good']);
  // Modded runs still count.
  assert.equal(chron.totals.runs, 1);
});

await test(`no Chronicle version step: a v${CHRONICLE_VERSION} Chronicle whose records have no mods reads unchanged`, () => {
  const { chron } = advanceChronicle(emptyChronicle(), { name: 'Ada', seed: 's', won: false, deepest: 3, date: 1 }, []);
  const text = JSON.stringify(chron);
  const again = normaliseChronicle(JSON.parse(text));
  assert.equal(JSON.stringify(again), text);
  assert.ok(!('mods' in again.records[0]));
});

await test('moddedMark: nothing for a plain record, an escaped mark for a modded one', async () => {
  const { moddedMark, fileModRows, FILEMOD_WARNING } = await import('../src/ui-mods.js');
  assert.equal(moddedMark({}), '');
  assert.equal(moddedMark({ mods: [] }), '');
  const m = moddedMark({ mods: ['<script>'] });
  assert.match(m, /class="modded"/);
  assert.ok(!m.includes('<script>'));
  assert.equal(FILEMOD_WARNING, 'A mod is code. It runs with the same access as the game, including your saves. Only load files you trust.');
  const rows = fileModRows([{ name: 'a.js', code: 'x', on: true }, { name: 'b.js', code: 'y', on: false }, { name: 'c.js', code: 'z', on: true }], { failed: [{ name: 'c.js', error: 'boom' }] }, ['a.js']);
  assert.deepEqual(rows, [{ name: 'a.js', on: true, loaded: true, failed: null }, { name: 'b.js', on: false, loaded: false, failed: null }, { name: 'c.js', on: true, loaded: false, failed: 'boom' }]);
});

await test('fixes7 mods-3: MODDING\'s goblin tally keeps its count through a reload in the middle of a descent', async () => {
  const doc = read('MODDING.md');
  const at = doc.indexOf('```js\n// mods/goblin-tally.js');
  assert.ok(at > 0, 'the worked example');
  const code = doc.slice(at + 6, doc.indexOf('```', at + 6));
  const tally = (await importData(rewriteImports(code, MODS_BASE))).default;
  const kill = (g, k) => { for (let i = 0; i < k; i++) { const c = g.freeNear(g.player.x, g.player.y, 3, { type: 'goblin' }); g.damage(g.spawn('goblin', c.x, c.y, {}), 999, 'melee', g.player); } };
  let g = new Game(buildRegistry(base, [tally])).newRun('tally-reload', 'wanderer', { chronicle: emptyChronicle() });
  g.enterLevel(3); kill(g, 3);
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  // The page loads again: the registry is built afresh (the mod's setup runs again) and the descent goes on.
  g = new Game(buildRegistry(base, [tally]), save);
  kill(g, 2);
  g.damage(g.player, 999, 'melee', null);
  assert.equal(g.s.stats.kills.goblin, 5);
  assert.deepEqual(g.s.chronOut.filter((e) => e.t === 'goblinTally').map((e) => e.n), [5], 'five goblins, not the two since the reload');
  const { chron } = advanceChronicle(emptyChronicle(), g.summary(), g.s.chronOut);
  assert.equal(chron.mods.goblinTally.kills, 5);
  // A new descent starts from none.
  const fresh = new Game(buildRegistry(base, [tally])).newRun('tally-new', 'wanderer', { chronicle: chron });
  fresh.damage(fresh.player, 999, 'melee', null);
  assert.deepEqual(fresh.s.chronOut.filter((e) => e.t === 'goblinTally').map((e) => e.n), [0]);
});

await test('wiring: main.js loads file mods before the registry, ?nomods skips them, the sheet shows the warning, mods/ is kept offline', () => {
  const main = read('src/main.js');
  assert.ok(main.indexOf('loadFileMods(') > 0 && main.indexOf('loadFileMods(') < main.indexOf('buildRegistry('), 'loaded before buildRegistry');
  assert.match(main, /new URL\('mods\/', location\.href\)/);
  assert.match(main, /has\('nomods'\)/);
  assert.match(main, /\[\.\.\.mods, \.\.\.files\.mods\]/);
  const sheet = read('src/ui-mods.js');
  assert.match(sheet, /id="m-warn"><b>\$\{FILEMOD_WARNING\}<\/b>/);
  assert.match(sheet, /type="file"/);
  const ui = read('src/ui.js');
  assert.match(ui, /installModsUi\(UI\)/);
  assert.match(ui, /\$\{this\.modsLineHtml\(\)\}/);
  assert.match(ui, /\$\{this\.fileModsNoteHtml\(\)\}/);
  assert.match(read('src/ui-chronicle.js'), /moddedMark\(r\)/);
  const files = precacheList(fileURLToPath(ROOT));
  assert.ok(files.includes('mods/index.js') && files.includes('src/filemods.js') && files.includes('src/ui-mods.js'));
  assert.ok(!files.some((f) => f.startsWith('exercises/')), 'the exercises are not part of the site');
  // A mod from a file is never in the code's own list of mods.
  assert.ok(!/filemods/.test(read('mods/index.js')));
  assert.equal(typeof pathToFileURL, 'function');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
