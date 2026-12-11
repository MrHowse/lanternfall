#!/usr/bin/env node
// Tests for the tidy after the variety sweep (roadmap.md, Variety sweep, "After
// the sweep"): curse log lines name a piece once, number+noun plurals on the
// bests and the ink tooltip, the compact Equipped block, and the 5% curse rate.
// (The census's bought column is tested in tools/test-census.mjs.)
// Run with: node tools/test-tidy.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { CURSE, CURSE_TEXT } from '../src/data/affixes.js';
import { BREW_TEXT } from '../src/data/brews.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.player.inv.push(it); return it; };

test('curse lines say "cursed" once: clinging, refusing, the kiln mark and the grasping dark', () => {
  const g = new Game(reg).newRun('tidy-curse');
  g.enterLevel(3);
  g.s.monsters = []; g.s.wanderers = 1e9;
  const ring = give(g, 'ring_oath', { cursed: true, veiled: true });
  assert.ok(g.toggleEquip(ring.id));
  assert.equal(g.itemName(ring), 'drowned oath ring (cursed)', 'the name keeps its tag elsewhere');
  assert.equal(g.curseName(ring), 'drowned oath ring');
  assert.equal(g.toggleEquip(ring.id), false);
  const lines = g.s.log.map((l) => l.text);
  assert.ok(lines.includes(CURSE_TEXT.clamps('drowned oath ring')));
  assert.ok(lines.includes(CURSE_TEXT.stuck('drowned oath ring')));
  assert.ok(!lines.some((t) => /\(cursed\)/.test(t) && /is cursed|tightens|curse on it|cursed now/.test(t)), lines.filter((t) => /\(cursed\)/.test(t)).join(' / '));
  // Every curse sentence in the data is built from a name that has no tag.
  for (const f of [CURSE_TEXT.clamps, CURSE_TEXT.stuck, BREW_TEXT.kilnmarkCursed, BREW_TEXT.grasp]) assert.doesNotMatch(f(g.curseName(ring)), /\(cursed\)/);
  assert.match(root('src/brews.js'), /kilnmarkCursed\(this\.curseName\(it\)\)/);
  assert.match(root('src/brews.js'), /grasp\(this\.curseName\(it\)\)/);
});

test('plurals: the fastest win and the ink well say "1 turn"', () => {
  const guide = root('src/ui-guide.js'), ui = root('src/ui.js');
  assert.doesNotMatch(guide, /\$\{f\.turn\} turns`/);
  assert.match(guide, /\$\{f\.turn\} turn\$\{f\.turn === 1 \? '' : 's'\}/);
  assert.match(ui, /leak in \$\{kl\.leakIn\} turn\$\{kl\.leakIn === 1 \? '' : 's'\}/);
});

test('the Equipped block: two to a row, a cursed piece on its own row with its tag, the free slots on one', () => {
  const ui = root('src/ui.js'), css = root('css/style.css');
  assert.match(css, /#gear\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.match(css, /#gear \.row\.cur,#gear \.row\.free\{grid-column:1\/-1\}/);
  assert.match(ui, /<button class="row cur"[^`]*\$\{esc\(g\.curseName\(it\)\)\}[^`]*>cursed<\/b>/);
  assert.match(ui, /<button class="row half"[^`]*title="\$\{esc\(g\.itemName\(it\)\)\} \(\$\{esc\(info\)\}\)"/);
  assert.match(ui, /<div class="row free"/);
});

test('one found piece in twenty is cursed (it was 8%)', () => {
  assert.equal(CURSE.cursed, 0.05);
  assert.match(root('MODDING.md'), /`CURSE\.cursed` \(5%/);
  assert.doesNotMatch(root('MODDING.md'), /`CURSE\.cursed` \(8%\)/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
