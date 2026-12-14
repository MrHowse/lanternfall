#!/usr/bin/env node
// Tests for the graded modding exercises (roadmap group 13a): every exercise in
// exercises/ has its task, a starter, a solution and a check; every check fails
// on the starter and passes on the solution (so the exercises stay gradeable as
// the game changes); and tools/exercise.mjs lists, runs and reports them.
// Run with: node tools/test-exercises.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { exercises, runExercise, report, loadMod, ROOT } from './exercise.mjs';

let failed = 0, passed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const list = exercises();
// Exercise 4's starter and solution are folders of results; the others are mod files.
const file = (ex, which) => (existsSync(join(ex.dir, which)) && statSync(join(ex.dir, which)).isDirectory() ? join(ex.dir, which) : join(ex.dir, `${which}.js`));

await test('four exercises, numbered 1 to 4, each with its task, starter, solution and check', () => {
  assert.deepEqual(list.map((e) => e.n), [1, 2, 3, 4]);
  assert.deepEqual(list.map((e) => e.id), ['01-monster', '02-hint', '03-landmark', '04-tuning']);
  for (const ex of list) {
    for (const f of ['README.md', 'check.mjs']) assert.ok(existsSync(join(ex.dir, f)), `${ex.id}/${f}`);
    assert.ok(existsSync(file(ex, 'starter')) && existsSync(file(ex, 'solution')), `${ex.id} starter and solution`);
    const readme = readFileSync(join(ex.dir, 'README.md'), 'utf8');
    assert.match(readme, /^# Exercise \d: /m, `${ex.id} README title`);
    assert.match(readme, new RegExp(`node tools/exercise\\.mjs ${ex.n}`), `${ex.id} README says how to check it`);
    assert.ok(ex.title.startsWith(`Exercise ${ex.n}: `), ex.title);
  }
});

for (const ex of list) {
  await test(`exercise ${ex.n} (${ex.id}): the check fails on the starter`, async () => {
    const r = await runExercise(ex.n, file(ex, 'starter'));
    assert.equal(r.ok, false, report(r));
    const bad = r.steps.filter((s) => !s.ok);
    assert.ok(bad.length >= 1);
    for (const s of bad) assert.ok(typeof s.hint === 'string' && s.hint.length > 10, `a failing step gives a hint: ${s.what}`);
    // The starter is a real start: a mod that loads (exercises 1-3), or a tune.txt to fill in.
    if (ex.n <= 3) assert.ok(r.steps[0].ok && /loads/.test(r.steps[0].what), report(r));
  });
  await test(`exercise ${ex.n} (${ex.id}): the check passes on the solution`, async () => {
    const r = await runExercise(ex.n, file(ex, 'solution'));
    assert.equal(r.ok, true, report(r));
    assert.ok(r.steps.length >= 5, report(r));
    assert.match(report(r), /^PASS/m);
  });
}

await test('mods-4: a solution also listed in mods/index.js (as MODDING\'s lesson says) still passes', async () => {
  // The built-in list as the lesson leaves it: the student's mod imported there too.
  const builtins = (await import('../mods/index.js')).default;
  for (const ex of list.filter((e) => e.n <= 3)) {
    const own = await loadMod(file(ex, 'solution'));
    builtins.push(own);
    try {
      const r = await runExercise(ex.n, file(ex, 'solution'));
      assert.equal(r.ok, true, report(r));
    } finally { builtins.splice(builtins.indexOf(own), 1); }
  }
});

await test('a missing file or a broken one fails with a plain reason, not a crash', async () => {
  const none = await runExercise(1, join(ROOT, 'mods', 'no-such-exercise-file.js'));
  assert.equal(none.ok, false);
  assert.match(none.steps[0].hint, /There is no file/);
  await assert.rejects(loadMod(join(ROOT, 'exercises', '01-monster', 'README.md')));
  const r4 = await runExercise(4, join(ROOT, 'exercises', 'no-such-folder'));
  assert.equal(r4.ok, false);
  assert.match(report(r4), /^FAIL/m);
});

await test('the default targets: mods/exercise.js, and a work folder for exercise 4', () => {
  assert.equal(list[0].target, join(ROOT, 'mods', 'exercise.js'));
  assert.equal(list[3].target, join(ROOT, 'exercises', '04-tuning', 'work'));
});

await test('the docs point at the exercises', () => {
  const modding = readFileSync(join(ROOT, 'MODDING.md'), 'utf8');
  assert.match(modding, /^## Exercises$/m);
  assert.match(modding, /\[Exercises\]\(#exercises\)/);
  assert.match(readFileSync(join(ROOT, 'README.md'), 'utf8'), /node tools\/exercise\.mjs/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
