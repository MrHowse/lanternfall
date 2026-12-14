#!/usr/bin/env node
// Tests for the Warden's long memory (roadmap group 10, item 1: the
// counterweight, src/data/warden-memory.js WARDEN_LONG, src/lamps.js
// wardenLongNow): what a long Chronicle teaches the Warden on top of the
// callings it remembers. Each entry on its own and all four from the veteran
// fixture; none from an empty Chronicle, on Today's descent or a walked road;
// a power that is off tonight teaches nothing; the cantor's health matches the
// woken Warden's; the long memory is not stored in the Chronicle; a woken
// Warden's memory survives save and load; sound, teaching and docs.
// Run with: node tools/test-wardenlong.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, WANDER_MAX } from '../src/game.js';
import { advanceChronicle, emptyChronicle } from '../src/chronicle.js';
import { makeRegistry } from './sim.mjs';
import { veteranChronicle } from './chronicle-fixtures.mjs';
import * as L from '../src/data/lamps.js';
import { WARDEN_LONG, LONG_MEMORY, WARDEN_MEMORY_MAX } from '../src/data/warden-memory.js';
import { CODEX } from '../src/data/echoes.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { TUNING, FILTER_TUNES } from '../src/data/tuning.js';
import { HINTS } from '../src/data/hints.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const quiet = (fn) => { const e = console.error; console.error = () => {}; try { return fn(); } finally { console.error = e; } };
const logHas = (g, re) => g.s.log.some((m) => re.test(m.text));
const ids = (g) => g.wardenLongNow().map((e) => e.id);
const VET = veteranChronicle(reg);

// A run from `chronicle`, standing in the Warden's hall with the other monsters cleared.
function hall(chronicle, seed = 'wl-1', opts = {}) {
  const g = new Game(reg);
  quiet(() => g.newRun(seed, opts.calling || 'wanderer', { chronicle, ...(opts.run || {}) }));
  if (opts.lamps) g.s.lamps = Object.fromEntries(opts.lamps.map((x) => [x, true]));
  const before = g.wardenHpTonight();
  quiet(() => g.enterLevel(15, { arrive: 'down' }));
  g.s.monsters = g.s.monsters.filter((m) => g.mdef(m).boss); g.s.wanderers = WANDER_MAX;
  return { g, w: g.warden(), before };
}
// One long-game record at a time, on an otherwise empty Chronicle.
const withRegister = () => advanceChronicle(emptyChronicle(), { name: 'Kit' }, Array.from({ length: L.LAMP_DEPTHS[1] - L.LAMP_DEPTHS[0] + 1 }, (_, i) => ({ t: 'lampLit', depth: L.LAMP_DEPTHS[0] + i }))).chron;
const withLore = () => ({ ...emptyChronicle(), lore: structuredClone(VET.lore) });
const withCodex = () => ({ ...emptyChronicle(), codex: Object.fromEntries(CODEX.map((p, i) => [p.id, i + 1])) });
const withLine = () => ({ ...emptyChronicle(), line: structuredClone(VET.line) });

test('an empty Chronicle teaches it nothing: the Warden is as it was', () => {
  const { g, w, before } = hall(emptyChronicle());
  assert.deepEqual(ids(g), []);
  assert.equal(w.maxHp, L.WARDEN_BASE_HP);
  assert.equal(before, w.maxHp);
  assert.deepEqual(w.remembers, []);
  assert.ok(!w.longMemory);
  assert.ok(!g.fx.some((f) => f.t === 'wardenLearns'), 'no sound for nothing learnt');
});

test('the relit city: half of what tonight\'s lamps take comes back', () => {
  const chron = withRegister();
  assert.ok(chron.flags.lampsAll, 'the register is full');
  const lamps = [2, 3, 4, 5, 6];
  const { g, w } = hall(chron, 'wl-2', { lamps });
  assert.deepEqual(ids(g), ['@register']);
  const taken = L.WARDEN_PER_LAMP * lamps.length;
  assert.equal(w.maxHp, L.WARDEN_BASE_HP - taken + Math.round(taken * (1 - LONG_MEMORY.registerShare)));
  assert.ok(logHas(g, /The Warden turns its empty face towards your lantern\. It remembers a city relit/), 'the first thing it remembers gets the greeting');
  // With no lamps lit tonight, it has nothing to win back.
  assert.equal(hall(chron, 'wl-2b').w.maxHp, L.WARDEN_BASE_HP);
  // The register alone, without lampsAll (an unfinished one), teaches nothing.
  const part = advanceChronicle(emptyChronicle(), { name: 'Kit' }, [{ t: 'lampLit', depth: 2 }]).chron;
  assert.deepEqual(ids(hall(part, 'wl-2c').g), []);
});

test('the relit city answers in proportion: a share other than a half, a --tune of the lamps, and the wardenHp filter', () => {
  const chron = withRegister(), lamps = [2, 3, 4, 5, 6];
  const keep = { ...LONG_MEMORY };
  try {
    LONG_MEMORY.registerShare = 0.25;
    let { w } = hall(chron, 'wl-2d', { lamps });
    const taken = L.WARDEN_PER_LAMP * lamps.length;
    assert.equal(w.maxHp, L.WARDEN_BASE_HP - taken + Math.round(taken * 0.75), 'a quarter taken, three quarters back');
    LONG_MEMORY.registerShare = 0.5;
    // Through the 'wardenHp' filter, as the Warden's own health is: a filter that
    // doubles what the lamps take doubles what comes back.
    // (--tune wardenPerLamp goes through that filter.)
    const r2 = makeRegistry();
    FILTER_TUNES.wardenPerLamp(r2, 2 * L.WARDEN_PER_LAMP);
    const g = new Game(r2);
    quiet(() => g.newRun('wl-2e', 'wanderer', { chronicle: chron }));
    g.s.lamps = Object.fromEntries(lamps.map((x) => [x, true]));
    const tonight = g.wardenHpTonight();
    assert.equal(tonight, L.WARDEN_BASE_HP - 2 * taken + Math.round(2 * taken * 0.5), 'twice taken, half of that back');
    // Memories off: the relit city's stalls are shuttered, so it learns nothing from it.
    assert.deepEqual(ids(hall(chron, 'wl-2f', { lamps, run: { memories: false } }).g), []);
  } finally { Object.assign(LONG_MEMORY, keep); }
});

test('the warden-long hint: only once the woken Warden has a long memory', () => {
  const h = HINTS.find((x) => x.id === 'warden-long');
  assert.equal(!!h.when(hall(emptyChronicle(), 'wl-h1').g, { t: 'tick' }), false, 'an empty Chronicle: no hint');
  const { g } = hall(withCodex(), 'wl-h2');
  assert.equal(!!h.when(g, { t: 'tick' }), true, 'the Codex read: the hint');
  assert.equal(!!h.when(g, { t: 'move' }), false, 'only on a tick');
});

test('the opened vaults: every district\'s secrets open gives it armour, stacking with a sellsword\'s', () => {
  let { g, w } = hall(withLore(), 'wl-3');
  assert.deepEqual(ids(g), ['@secrets']);
  assert.equal(g.combatOf(w).ac, g.mdef(w).armour + LONG_MEMORY.secretsArmour);
  assert.ok(logHas(g, /hidden rooms were opened/));
  ({ g, w } = hall({ ...withLore(), wardenMemory: ['sellsword'] }, 'wl-3b'));
  assert.equal(w.memory.armour, 2 + LONG_MEMORY.secretsArmour, 'added to the sellsword\'s, not over it');
  // A descent with memories off has no secrets, so the Warden learns nothing from them.
  assert.deepEqual(ids(hall(withLore(), 'wl-3c', { run: { memories: false } }).g), []);
  // Half the lore opens nothing.
  const half = { ...emptyChronicle(), lore: Object.fromEntries(Object.entries(VET.lore).filter((_, i) => i % 2)) };
  assert.deepEqual(ids(hall(half, 'wl-3d').g), []);
});

test('the Codex read: every page gives it more health; one page short, nothing', () => {
  let { g, w } = hall(withCodex(), 'wl-4');
  assert.deepEqual(ids(g), ['@codex']);
  assert.equal(w.maxHp, L.WARDEN_BASE_HP + LONG_MEMORY.codexHp);
  const short = withCodex(); delete short.codex[CODEX[0].id];
  assert.deepEqual(ids(hall(short, 'wl-4b').g), []);
});

test('the lanterns before yours: a flame with three memories gives it health for each; memories off, nothing', () => {
  let { g, w } = hall(withLine(), 'wl-5');
  const n = g.s.memories.length;
  assert.ok(n >= LONG_MEMORY.lineAt, `the line gives ${n} memories`);
  assert.deepEqual(ids(g), ['@line']);
  assert.equal(w.maxHp, L.WARDEN_BASE_HP + LONG_MEMORY.lineHp * n);
  assert.deepEqual(ids(hall(withLine(), 'wl-5b', { run: { memories: false } }).g), []);
  const one = { ...emptyChronicle(), line: VET.line.slice(0, 1) };
  assert.deepEqual(ids(hall(one, 'wl-5c').g), []);
});

test('the veteran fixture: full memory, three callings and all four long memories, told in order with one sound', () => {
  const lamps = [2, 3, 4, 5];
  const { g, w, before } = hall(VET, 'wl-6', { lamps });
  assert.deepEqual(VET.wardenMemory.length, WARDEN_MEMORY_MAX);
  assert.deepEqual(ids(g), WARDEN_LONG.map((e) => e.id), 'every entry of the long memory');
  assert.deepEqual(w.longMemory, WARDEN_LONG.map((e) => e.id));
  assert.equal(w.remembers.length, WARDEN_MEMORY_MAX + WARDEN_LONG.length);
  assert.deepEqual(w.remembers.slice(WARDEN_MEMORY_MAX), WARDEN_LONG.map((e) => e.who), 'the callings first, then the long memory');
  assert.equal(before, w.maxHp, 'the cantor\'s figure (wardenHpTonight) is the woken Warden\'s');
  const taken = L.WARDEN_PER_LAMP * lamps.length;
  const n = g.s.memories.length;
  assert.equal(w.maxHp, L.WARDEN_BASE_HP - taken + Math.round(taken * (1 - LONG_MEMORY.registerShare)) + LONG_MEMORY.codexHp + LONG_MEMORY.lineHp * n);
  const fx = g.fx.filter((f) => f.t === 'wardenLearns');
  assert.equal(fx.length, 1);
  assert.equal(fx[0].n, WARDEN_LONG.length);
  for (const e of WARDEN_LONG) assert.ok(logHas(g, new RegExp(e.line.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))), e.id);
  const d = g.describeMonster(w);
  const sec = d.sections.find((x) => x.id === 'remembers')?.text || '';
  for (const e of WARDEN_LONG) assert.ok(sec.toLowerCase().includes(e.who.toLowerCase()), `the tooltip names ${e.who}: ${sec}`);
});

test('the cantor tells the long memory too', () => {
  const g = new Game(reg);
  quiet(() => g.newRun('wl-7', 'wanderer', { chronicle: VET }));
  quiet(() => g.parleyGive({ do: 'warden' }, null));
  const t = g.s.log[g.s.log.length - 1].text;
  for (const e of WARDEN_LONG) assert.ok(t.includes(e.who), t);
  assert.ok(t.includes(String(g.wardenHpTonight())));
});

test('Today\'s descent, a walked road and LONG_MEMORY.off: no long memory', () => {
  assert.deepEqual(ids(hall(VET, 'daily-2026-12-14').g), []);
  const g = new Game(reg);
  quiet(() => g.newRun('wl-8', 'wanderer', { chronicle: VET }));
  g.s.walk = { seed: 'wl-8' };
  assert.deepEqual(ids(g), []);
  LONG_MEMORY.off = 1;
  try { assert.deepEqual(ids(hall(VET, 'wl-8b').g), []); } finally { LONG_MEMORY.off = 0; }
  assert.equal(TUNING.LONG_MEMORY, LONG_MEMORY, 'on --tune');
});

test('nothing is stored: the Chronicle is unchanged and has no new key; a mod entry that throws is skipped', () => {
  const before = JSON.stringify(VET);
  const { g } = hall(VET, 'wl-9');
  assert.equal(JSON.stringify(VET), before);
  assert.deepEqual(Object.keys(g.s.chron).sort(), Object.keys(emptyChronicle()).sort());
  WARDEN_LONG.push({ id: '@broken', line: 'x', who: 'x', when() { throw new Error('nope'); }, apply() {} });
  try { assert.deepEqual(ids(g), WARDEN_LONG.slice(0, -1).map((e) => e.id)); } finally { WARDEN_LONG.pop(); }
});

test('save and load: a woken Warden keeps what it learnt, and is not taught twice', () => {
  const { g, w } = hall(VET, 'wl-10', { lamps: [2, 3] });
  const b = new Game(reg, JSON.parse(JSON.stringify(g)));
  const w2 = b.warden();
  assert.equal(w2.maxHp, w.maxHp);
  assert.deepEqual(w2.memory, w.memory);
  assert.deepEqual(w2.longMemory, w.longMemory);
  assert.deepEqual(w2.remembers, w.remembers);
  assert.equal(b.wardenHpTonight(), w.maxHp);
  quiet(() => b.wardenWakes());
  assert.equal(b.warden().maxHp, w.maxHp, 'waking again changes nothing');
  assert.equal(b.warden().memory.armour, w.memory.armour);
});

test('teaching: sound, hint, Help, What\'s new, MODDING, CHANGELOG, roadmap', () => {
  assert.equal(FX_SOUNDS.wardenLearns, 'wardenLearns');
  assert.ok(SOUNDS.wardenLearns);
  assert.ok(HINTS.some((h) => h.id === 'warden-long'), 'a once-only hint');
  assert.ok(WHATS_NEW.some((x) => /Warden/.test(JSON.stringify(x)) && /long/i.test(JSON.stringify(x))), 'What\'s new');
  const help = readFileSync(new URL('../src/ui-help.js', import.meta.url), 'utf8');
  assert.match(help, /long memory/i);
  const mod = readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8');
  assert.match(mod, /WARDEN_LONG/);
  assert.match(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), /long memory/i);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
