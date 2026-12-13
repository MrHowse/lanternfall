// Tests for the version stamp (roadmap group 12): src/version.js,
// tools/stamp-version.mjs and .github/workflows/pages.yml.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { VERSION, versionText, newerVersion } from '../src/version.js';
import { stamp } from './stamp-version.mjs';

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

await test('the repository is never stamped: src/version.js and version.json say local', () => {
  assert.deepEqual(VERSION, { id: 'local', date: null });
  assert.deepEqual(JSON.parse(read('version.json')), { id: 'local', date: null });
  assert.match(versionText(), /^Local copy/);
});

await test('a stamped version reads as its commit and date', () => {
  assert.equal(versionText({ id: 'c2f51c2', date: '2026-12-12' }), 'Version c2f51c2 · 2026-12-12');
  assert.equal(versionText({ id: 'c2f51c2', date: null }), 'Version c2f51c2');
});

await test('the stamp writes the commit and date into a copy of the site', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lf-stamp-'));
  try {
    mkdirSync(join(dir, 'src'));
    copyFileSync(new URL('src/version.js', root), join(dir, 'src', 'version.js'));
    copyFileSync(new URL('sw.js', root), join(dir, 'sw.js')); // the service worker's line too (tools/test-offline.mjs)
    const v = stamp(dir, 'C2F51C2D0123456789abcdef0123456789abcdef', '2026-12-12');
    assert.deepEqual(v, { id: 'c2f51c2', date: '2026-12-12' });
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'version.json'), 'utf8')), v);
    const mod = await import(pathToFileURL(join(dir, 'src', 'version.js')).href);
    assert.deepEqual(mod.VERSION, v);
    assert.equal(mod.versionText(), 'Version c2f51c2 · 2026-12-12');
    assert.deepEqual(VERSION, { id: 'local', date: null }, 'the repository copy is untouched');
    // Stamping twice fails loudly rather than silently keeping the first stamp.
    assert.throws(() => stamp(dir, 'abcdef1', '2026-12-13'), /no longer has the line/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

await test('the stamp refuses what is not a commit or a date', () => {
  assert.throws(() => stamp('.', 'not-a-sha', '2026-12-12'), /not a commit/);
  assert.throws(() => stamp('.', 'abcdef1', '12/12/2026'), /not a date/);
});

await test('a newer published version is noticed; the same one, a local copy or no answer is not', async () => {
  const v = { id: 'aaaaaaa', date: '2026-12-12' };
  const answer = (x) => async () => x;
  assert.deepEqual(await newerVersion(v, answer({ id: 'bbbbbbb', date: '2026-12-13' })), { id: 'bbbbbbb', date: '2026-12-13' });
  assert.equal(await newerVersion(v, answer({ id: 'aaaaaaa', date: '2026-12-12' })), null, 'the same');
  assert.equal(await newerVersion({ id: 'local', date: null }, answer({ id: 'bbbbbbb' })), null, 'a local copy never asks');
  assert.equal(await newerVersion(v, answer({ id: 'local', date: null })), null, 'an unstamped site');
  assert.equal(await newerVersion(v, answer(null)), null);
  assert.equal(await newerVersion(v, answer({ nope: 1 })), null);
  assert.equal(await newerVersion(v, async () => { throw new Error('offline'); }), null, 'offline');
  assert.deepEqual(await newerVersion(v, answer({ id: 'bbbbbbb', date: 7 })), { id: 'bbbbbbb', date: null });
});

await test('the publishing workflow stamps the copy it publishes, from main', () => {
  const wf = read('.github/workflows/pages.yml');
  assert.match(wf, /branches: \[main\]/);
  assert.match(wf, /git archive HEAD \| tar -x -C _site/);
  assert.match(wf, /node tools\/stamp-version\.mjs _site "\$GITHUB_SHA"/);
  assert.match(wf, /path: _site/);
  assert.match(wf, /actions\/deploy-pages@/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
