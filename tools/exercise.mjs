#!/usr/bin/env node
// Graded modding exercises (roadmap group 13a): run an exercise's check on your work.
//
//   node tools/exercise.mjs                 list the exercises
//   node tools/exercise.mjs 1 [file]        check exercise 1 against your mod
//                                           (default mods/exercise.js)
//   node tools/exercise.mjs 4 [folder]      exercise 4 checks a folder of results
//                                           (default exercises/04-tuning/work/)
//
// Each exercise is a folder exercises/NN-name/ with the task (README.md), a
// starter that does not pass yet, a solution that does, and check.mjs. A check
// exports `default async function check(target, kit)` and returns a list of
// steps, { ok, what, hint }: what was checked, and on a failure what to try.
// Steps after the first failure still run when they can, so you see them all.
// The exit code is 0 only when every step passes. tools/test-exercises.mjs (in
// test-all) asserts that every check fails on its starter and passes on its
// solution, so the exercises stay gradeable.
//
// A mod is loaded the way the live site loads one from a file (src/filemods.js):
// its text is read, its './' and '../' imports are rewritten as if it sat in
// mods/, and it is imported from that text. So a starter or solution can stay in
// its exercise folder and still import '../src/...' like a mod in mods/ does.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rewriteImports, importData } from '../src/filemods.js';
import { buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { ANCESTRIES } from '../src/data/ancestries.js';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const EXERCISES_DIR = join(ROOT, 'exercises');
const MODS_BASE = pathToFileURL(join(ROOT, 'mods') + '/').href;

// Every exercise: [{ n, id, dir, title, target }] in order. The title is the README's first heading.
export function exercises() {
  return readdirSync(EXERCISES_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d\d-/.test(e.name)).map((e) => e.name).sort()
    .map((id) => {
      const dir = join(EXERCISES_DIR, id);
      const readme = existsSync(join(dir, 'README.md')) ? readFileSync(join(dir, 'README.md'), 'utf8') : '';
      const title = (readme.match(/^#\s+(.+)$/m) || [, id])[1].trim();
      const folder = existsSync(join(dir, 'starter')) && statSync(join(dir, 'starter')).isDirectory();
      return { n: Number(id.slice(0, 2)), id, dir, title, target: folder ? join(dir, 'work') : join(ROOT, 'mods', 'exercise.js') };
    });
}

// Load a mod from a file as the live site does. Returns its default export.
// Throws with a plain reason when the file is missing, does not parse, or has no setup(api).
export async function loadMod(file) {
  if (!existsSync(file)) throw new Error(`There is no file at ${file}. Copy the exercise's starter.js there to begin.`);
  const ns = await importData(rewriteImports(readFileSync(file, 'utf8'), MODS_BASE));
  const def = ns.default;
  if (!def || typeof def.setup !== 'function') throw new Error('The file has no `export default { name, setup(api) { ... } }`.');
  return def;
}

// The registry the game builds: base data, the built-in mods (mods/index.js) unless
// told otherwise, then `extra`. Errors in a mod's setup are thrown, not logged.
// without: names of built-in mods to leave out (runExercise passes the mod under
// test, which MODDING's lesson also lists in mods/index.js).
export async function registry(extra = [], { builtIn = true, without = [] } = {}) {
  const builtins = builtIn ? (await import('../mods/index.js')).default.filter((m) => !without.includes(m.name)) : [];
  const strict = extra.map((m) => ({ ...m, setup(api) { m.setup.call(m, api); } }));
  let thrown = null;
  const was = console.error;
  console.error = (...a) => { if (/Mod failed/.test(String(a[0]))) thrown ||= a[2]; else was(...a); };
  try {
    const reg = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [...builtins, ...strict]);
    if (thrown) throw thrown;
    return reg;
  } finally { console.error = was; }
}

// Run exercise n's check on target. Returns { ex, steps, ok }.
export async function runExercise(n, target) {
  const ex = exercises().find((e) => e.n === Number(n));
  if (!ex) throw new Error(`No exercise ${n}. There are ${exercises().map((e) => e.n).join(', ')}.`);
  const check = (await import(pathToFileURL(join(ex.dir, 'check.mjs')).href)).default;
  // The mods the check loads stand in for any built-in copy of themselves, so a
  // mod also listed in mods/index.js is still new next to the registry without it.
  const loaded = [];
  const kit = {
    loadMod: async (file) => { const def = await loadMod(file); loaded.push(def.name); return def; },
    registry: (extra = [], opts = {}) => registry(extra, { ...opts, without: [...(opts.without || []), ...loaded] }),
    ROOT,
  };
  let steps;
  try { steps = await check(resolve(target || ex.target), kit); }
  catch (e) { steps = [{ ok: false, what: 'the check ran', hint: String(e?.message || e) }]; }
  return { ex, steps, ok: steps.length > 0 && steps.every((s) => s.ok) };
}

// The printout: one line a step, then PASS or FAIL.
export function report({ ex, steps, ok }) {
  const out = [ex.title];
  for (const s of steps) {
    out.push(`  ${s.ok ? 'pass' : 'FAIL'}  ${s.what}`);
    if (!s.ok && s.hint) out.push(`        hint: ${s.hint}`);
  }
  out.push(ok ? 'PASS: every step passes. Well done.' : `FAIL: ${steps.filter((s) => !s.ok).length} of ${steps.length} steps to go.`);
  return out.join('\n');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const [n, target] = process.argv.slice(2);
  if (!n) {
    console.log('Modding exercises (MODDING.md, "Exercises"). Run one with: node tools/exercise.mjs <n> [file]');
    for (const e of exercises()) console.log(`  ${e.title}  (exercises/${e.id}/README.md; checks ${e.target.slice(ROOT.length + 1)} by default)`);
  } else {
    const r = await runExercise(n, target);
    console.log(report(r));
    if (!r.ok) process.exitCode = 1;
  }
}
