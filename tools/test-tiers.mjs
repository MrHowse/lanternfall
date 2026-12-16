#!/usr/bin/env node
// The Warden's long memory (roadmap group 10, long game III, item 3): opt-in
// tiers after a win (src/tiers.js, src/data/warden-tiers.js, the `deep` steps in
// src/data/warden-memory.js, src/packs/warden-tiers.js). Tier 0 is the game as
// it was; each tier is a little harder and scores 10% more.
// Run with: node tools/test-tiers.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, validateBuild } from '../src/game.js';
import { emptyChronicle, advanceChronicle, migrateChronicle, readChronicleText, CHRONICLE_VERSION } from '../src/chronicle.js';
import { WARDEN_ADAPT, DEFAULT_ADAPT, WARDEN_MEMORY_MAX, WARDEN_MEMORY_KEEP, WANDERER_HP, LAMPLIGHTER_DRAIN, SELLSWORD_ARMOUR, VETERAN_SHADES } from '../src/data/warden-memory.js';
import { TIER, TIER_MAX, TIER_TEXT, PATIENCE, clampTier, cleanTier } from '../src/data/warden-tiers.js';
import { rememberWin } from '../src/lamps.js';
import { registerTierWin, tierScore } from '../src/tiers.js';
import * as L from '../src/data/lamps.js';
import { DIAL, DIAL_DEFAULT } from '../src/lantern.js';
import { TUNING, FILTER_TUNES, applyTune } from '../src/data/tuning.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { chronicleFor, v1VeteranText } from './chronicle-fixtures.mjs';
import { makeRegistry, botBuild, chronicleAtTier } from './sim.mjs';
import { Rng } from '../src/rng.js';
import { nightCardLines, NIGHT_LINES } from '../src/ui-chronicle.js';
import { CODEX } from '../src/data/echoes.js';
import { UI } from '../src/ui.js';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const logHas = (g, re) => g.s.log.some((l) => re.test(l.text));

// A descent at `tier` from this Chronicle (tier opened for it), in the hall with
// these lamps lit; the hall's other monsters cleared away.
function hall(chron, tier = 0, opts = {}) {
  const g = new Game(reg).newRun(opts.seed || 'tier-hall', { calling: opts.calling || 'sellsword', tier }, { chronicle: chronicleAtTier(chron, tier), ...(opts.daily ? { daily: true } : {}) });
  g.s.lamps = Object.fromEntries((opts.lamps || []).map((d) => [d, true]));
  g.enterLevel(15, { arrive: 'down' });
  g.s.monsters = g.s.monsters.filter((m) => g.mdef(m).boss);
  return { g, w: g.warden() };
}
const withMem = (mem) => { const c = emptyChronicle(); c.wardenMemory = mem; return c; };

// ---------- data ----------

test('three tiers; every adaptation has a deep step; TIER is on --tune, wardenMemoryMax a filter tune', () => {
  assert.equal(TIER_MAX, 3);
  assert.equal(WARDEN_MEMORY_MAX, 3);
  assert.equal(WARDEN_MEMORY_KEEP, 8);
  for (const [id, a] of Object.entries(WARDEN_ADAPT)) assert.equal(typeof a.deep, 'function', id);
  assert.equal(typeof DEFAULT_ADAPT.deep, 'function');
  assert.equal(TUNING.TIER, TIER);
  assert.equal(typeof FILTER_TUNES.wardenMemoryMax, 'function');
  for (const k of ['name', 'desc', 'hall']) assert.equal(TIER_TEXT[k].length, TIER_MAX + 1, k);
  assert.deepEqual([clampTier(-1), clampTier(2), clampTier(9), clampTier('x'), clampTier(1.5)], [0, 2, 3, 0, 0]);
  assert.deepEqual(cleanTier(null), { open: 0, best: 0 });
  assert.deepEqual(cleanTier({ open: 2, best: 3 }), { open: 2, best: 2 }, 'never best past open');
  assert.deepEqual(cleanTier({ open: 0 }, 2), { open: 1, best: 0 }, 'any win opens tier 1');
});

// ---------- tier 0 is the game as it was ----------

// Measured on the parent commit (77bf271) with tools in the scratchpad: a
// sellsword with lamps 2, 3, 4 and 6 lit, entering the hall on seed tier-zero.
const BEFORE = {
  empty: { maxHp: 206, memory: {}, remembers: [], hallPool: 1 },
  veteran: { maxHp: 206, memory: { shrugPotion: true, callShades: 2, fireproof: true }, remembers: ['an alchemist', 'a veteran', 'a sapper'], hallPool: 1 },
  'veteran-magic': { maxHp: 206, memory: { fireproof: true, spellWard: 0.5, shrugPrayer: true }, remembers: ['a sapper', 'a wickwright', 'a votary'], hallPool: 1 },
};
test('tier 0: the Warden is what it was for the empty, veteran and veteran-magic Chronicles', () => {
  for (const [name, want] of Object.entries(BEFORE)) {
    const chron = chronicleFor(name, reg);
    for (const tier of [undefined, 0]) {
      // Long game III's deeds (src/deeds.js, tools/test-deeds.mjs) come after the
      // callings and are not tiers: switched off here so the calling memory is compared alone.
      const g = new Game(reg); g.noDeeds = true;
      g.newRun('tier-zero', { calling: 'sellsword', ...(tier != null ? { tier } : {}) }, { chronicle: chron });
      assert.ok(!('tier' in g.s) && !('tierLamps' in g.s) && !('tier' in g.s.build), `${name}: no tier keys at tier 0`);
      g.s.lamps = { 2: true, 3: true, 4: true, 6: true };
      g.enterLevel(15);
      const w = g.warden();
      assert.deepEqual({ maxHp: w.maxHp, memory: w.memory, remembers: w.remembers, hallPool: g.level.hallPool }, want, name);
      assert.ok(!g.s.log.some((l) => TIER_TEXT.hall.slice(1).includes(l.text)), 'no tier line');
    }
  }
});

test('tier 0: a descent asked for tier 0 is the same state, turn for turn, as one that never heard of tiers', () => {
  const vet = chronicleFor('veteran', reg);
  const a = new Game(reg).newRun('tier-same', { calling: 'veteran' }, { chronicle: vet });
  const b = new Game(reg).newRun('tier-same', { calling: 'veteran', tier: 0 }, { chronicle: vet });
  for (let i = 0; i < 40; i++) { a.rest?.() ?? a.wait?.(); b.rest?.() ?? b.wait?.(); }
  assert.equal(JSON.stringify(a.s), JSON.stringify(b.s));
  const sa = a.summary(), sb = b.summary();
  delete sa.date; delete sb.date;
  assert.deepEqual(sa, sb);
  assert.ok(!('tier' in sa), 'no tier in a tier 0 record');
});

test('the Chronicle keeps eight winners; the last three are the same as the old trim to three', () => {
  const rng = new Rng(7);
  const ids = ['wanderer', 'lamplighter', 'sellsword', 'alchemist', 'shade', 'veteran', 'sapper', 'wickwright', 'votary', 'archivist'];
  let c = { wardenMemory: [] }, old = [];
  for (let i = 0; i < 400; i++) {
    const id = ids[rng.int(0, ids.length - 1)];
    rememberWin(c, { calling: id });
    old = old.filter((x) => x !== id); old.push(id); while (old.length > 3) old.shift();
    assert.ok(c.wardenMemory.length <= WARDEN_MEMORY_KEEP);
    assert.deepEqual(c.wardenMemory.slice(-WARDEN_MEMORY_MAX), old, `win ${i}`);
  }
  assert.equal(c.wardenMemory.length, WARDEN_MEMORY_KEEP);
});

// ---------- tier 1: it remembers more of you ----------

test('tier 1: exactly TIER.extra more adaptations than tier 0, older winners first, patience where there is nobody', () => {
  const ids = ['wanderer', 'lamplighter', 'sellsword', 'alchemist', 'shade', 'veteran', 'sapper', 'wickwright'];
  for (let n = 0; n <= WARDEN_MEMORY_KEEP; n++) {
    const mem = ids.slice(0, n);
    const g0 = hall(withMem(mem), 0).g, g1 = hall(withMem(mem), 1).g;
    const l0 = g0.wardenMemoryList(), l1 = g1.wardenMemoryList();
    assert.equal(l1.length, l0.length + TIER.extra, `${n} stored`);
    if (l0.length) assert.deepEqual(l1.slice(-l0.length), l0, 'tier 0 meets the newest of them');
    const named = mem.slice(-Math.min(n, WARDEN_MEMORY_MAX + TIER.extra));
    assert.deepEqual(l1.filter((x) => x !== PATIENCE), named, `${n}: the older winners it meets`);
    assert.equal(l1.filter((x) => x === PATIENCE).length, l1.length - named.length);
    assert.ok(l1.indexOf(PATIENCE) <= 0 || l1.slice(0, l1.lastIndexOf(PATIENCE) + 1).every((x) => x === PATIENCE), 'pads go first');
  }
  // The veteran remembers three: tier 1 is those three and two pads of patience.
  const vet = chronicleFor('veteran', reg);
  const a = hall(vet, 0), b = hall(vet, 1);
  assert.equal(b.w.maxHp, a.w.maxHp + 2 * TIER.padHp);
  assert.deepEqual(b.w.remembers, [TIER_TEXT.patienceWho, ...a.w.remembers], 'patience listed once');
  assert.equal(b.g.s.log.filter((l) => l.text.includes(TIER_TEXT.patience)).length, 1, 'and said once');
  assert.ok(logHas(b.g, new RegExp(TIER_TEXT.hall[1])));
  assert.ok(b.g.describeMonster(b.w).sections.find((x) => x.id === 'remembers').text.startsWith('Patience, an alchemist'));
});

test('the wardenMemoryMax tune and filter: tier 0 meets more, tier 1 still adds its own', () => {
  const r = makeRegistry();
  applyTune('wardenMemoryMax=5', r);
  const mem = ['wanderer', 'lamplighter', 'sellsword', 'alchemist', 'shade', 'veteran'];
  const g = new Game(r).newRun('tier-tune', 'wanderer', { chronicle: withMem(mem) });
  assert.deepEqual(g.wardenMemoryList(), mem.slice(-5));
  const g1 = new Game(r).newRun('tier-tune', { calling: 'wanderer', tier: 1 }, { chronicle: chronicleAtTier(withMem(mem), 1) });
  assert.equal(g1.wardenMemoryList().length, 6 + 1, 'all six, and one pad');
  assert.throws(() => applyTune('wardenMemoryMax=-1', makeRegistry()));
  // Zero means nobody.
  const r0 = makeRegistry(); applyTune('wardenMemoryMax=0', r0);
  assert.deepEqual(new Game(r0).newRun('tier-tune', 'wanderer', { chronicle: withMem(mem) }).wardenMemoryList(), []);
});

// ---------- tier 2: its lessons run deep ----------

test('tier 2: each deep step', () => {
  const at = (id, tier) => hall(withMem([id]), tier, { seed: `deep-${id}` });
  const pair = (id) => [at(id, 1), at(id, 2)];
  // More health: wanderer, patience pads, the dawn, the archivist and an unknown calling.
  let [a, b] = pair('wanderer');
  assert.equal(b.w.maxHp - a.w.maxHp, TIER.deepHp + 2 * TIER.padDeepHp, 'its own and each pad\'s');
  assert.equal(at('wanderer', 0).w.maxHp, L.WARDEN_BASE_HP + WANDERER_HP);
  [a, b] = pair('@dawn');
  assert.ok(b.w.maxHp - a.w.maxHp > 2 * TIER.padDeepHp);
  [a, b] = pair('archivist');
  assert.ok(b.w.maxHp - a.w.maxHp > 2 * TIER.padDeepHp, 'a tenth more');
  [a, b] = pair('nobody-we-know');
  assert.ok(b.w.maxHp - a.w.maxHp > 2 * TIER.padDeepHp, 'DEFAULT_ADAPT goes deep too');
  // Lamplighter: twice the oil.
  [a, b] = pair('lamplighter');
  assert.equal(a.w.memory.drainOil, LAMPLIGHTER_DRAIN);
  assert.equal(b.w.memory.drainOil, LAMPLIGHTER_DRAIN * TIER.deepDrain);
  b.g.player.oil = 1000; b.g.darkenLevel();
  assert.equal(b.g.player.oil, 1000 - LAMPLIGHTER_DRAIN * TIER.deepDrain);
  // Sellsword: more armour, and the first strike in every phase.
  [a, b] = pair('sellsword');
  assert.equal(b.g.combatOf(b.w).ac, b.g.mdef(b.w).armour + SELLSWORD_ARMOUR + TIER.deepArmour);
  for (const h of [a, b]) {
    const { g, w } = h;
    w.asleep = false;
    const strikes = () => g.s.log.filter((l) => /strikes before you can/.test(l.text)).length;
    g.player.hp = g.player.maxHp = 9999;
    g.player.x = w.x - 1; g.player.y = w.y;
    g.emit('moved', g.player, w.x - 2, w.y);
    g.emit('moved', g.player, w.x - 2, w.y);
    assert.equal(strikes(), 1, 'once in a phase');
    w.phase = 1;
    g.emit('moved', g.player, w.x - 2, w.y);
    assert.equal(strikes(), h === b ? 2 : 1, h === b ? 'again in a new phase at tier 2' : 'only once at tier 1');
  }
  // Alchemist: two thrown potions a phase.
  [a, b] = pair('alchemist');
  for (const h of [a, b]) {
    const { g, w } = h;
    let hits = 0;
    const throwAt = () => { g._throwKind = 'potion'; g.noise(w.x, w.y, 8, 'shatter'); g._throwKind = null; g.splash(w.x, w.y, 1, (x) => { if (x === w) hits++; }); };
    throwAt(); throwAt(); throwAt();
    assert.equal(hits, h === b ? 3 - TIER.deepShrugs : 2, h === b ? 'two shrugged' : 'one shrugged');
    w.phase = 1; hits = 0;
    throwAt(); throwAt();
    assert.equal(hits, h === b ? 0 : 1, 'a new phase, new shrugs');
  }
  // Night walker: notices you from further.
  [a, b] = pair('shade');
  assert.equal(b.g.wardenNotice(4, b.w), DIAL[DIAL_DEFAULT].notice + TIER.deepNotice);
  assert.equal(a.g.wardenNotice(4, a.w), DIAL[DIAL_DEFAULT].notice);
  // Veteran: more shades.
  [a, b] = pair('veteran');
  assert.equal(b.w.memory.callShades, VETERAN_SHADES + TIER.deepShades);
  // Sapper: fireproof in every phase.
  [a, b] = pair('sapper');
  for (const h of [a, b]) {
    const { g, w } = h;
    w.phase = 1;
    const hp = w.hp;
    g.damage(w, 5, 'fire', null);
    assert.equal(w.hp, h === b ? hp : hp - 5, h === b ? 'no fire hurts it in its second phase' : 'fire hurts it in its second phase');
    assert.equal(g.addStatus(w, 'burning', 3), h === b ? false : g.addStatus(w, 'burning', 3));
  }
  // Wickwright: the spell ward in every phase.
  [a, b] = pair('wickwright');
  for (const h of [a, b]) { h.w.phase = 2; assert.equal(h.g.spellHurt(h.w, 10), h === b ? 5 : 10); }
  // Votary: two prayers a phase.
  [a, b] = pair('votary');
  for (const h of [a, b]) {
    const { g } = h;
    g.canSee = () => true;
    const r = [g.prayerSwallowed(), g.prayerSwallowed(), g.prayerSwallowed()];
    assert.deepEqual(r, h === b ? [true, true, false] : [true, false, false]);
  }
});

test('tier 2: the veteran\'s shades come four at once', () => {
  const { g, w } = hall(withMem(['veteran']), 2, { seed: 'deep-shades' });
  const shades = () => g.s.monsters.filter((m) => m.type === 'shade' && m.hp > 0).length;
  w.phase = 2;
  const n0 = shades();
  g.wardenPhaseCheck(w);
  assert.equal(shades() - n0, VETERAN_SHADES + TIER.deepShades);
});

// ---------- tier 3: it remembers the lamps you lit last time ----------

function registerChron(lastNightDepths, otherDepths = [], night = 5) {
  const c = emptyChronicle();
  c.night = night;
  c.totals.wins = 1;
  c.flags.lamps = {};
  for (const d of lastNightDepths) c.flags.lamps[d] = { relit: 2, firstNight: 1, firstBy: 'Ada', lastNight: night, byName: { Ada: 2 } };
  for (const d of otherDepths) c.flags.lamps[d] = { relit: 1, firstNight: 1, firstBy: 'Ada', lastNight: night - 1, byName: { Ada: 1 } };
  return c;
}

test('tier 3: lamps relit on last night\'s depths do not thin it (health, pools, starving); new ones do', () => {
  const c = registerChron([2, 3, 4, 5, 6, 7, 8, 9], [10]);
  const lamps = [2, 3, 4, 5, 6, 7, 8, 9, 10];
  const two = hall(c, 2, { lamps }), three = hall(c, 3, { lamps });
  assert.deepEqual(three.g.s.tierLamps, [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(!('tierLamps' in two.g.s), 'only tier 3 reads the register');
  assert.equal(three.g.lampsLit(), 9, 'Emberwell and the line still count them all');
  assert.equal(three.g.wardenLamps(), 1);
  assert.equal(three.g.townGlow(), two.g.townGlow());
  assert.equal(three.w.maxHp - two.w.maxHp, 8 * L.WARDEN_PER_LAMP, 'eight lamps it takes no notice of');
  assert.equal(two.g.level.hallPool, Math.floor(9 / L.HALL_POOL_EVERY));
  assert.equal(three.g.level.hallPool, 0);
  assert.ok(logHas(three.g, /8 more lamps burn above you, relit last night too/));
  assert.ok(logHas(three.g, new RegExp(TIER_TEXT.hall[3])));
  // Starving: nine lamps starve it at tier 2, not at tier 3 (one counts).
  assert.ok(two.g.wardenLamps() >= L.STARVE_AT && three.g.wardenLamps() < L.STARVE_AT);
  // Lighting other lamps: with none of last night's, tier 3 is tier 2 plus nothing.
  const fresh = hall(c, 3, { lamps: [10, 11, 12] }), fresh2 = hall(c, 2, { lamps: [10, 11, 12] });
  assert.equal(fresh.w.maxHp, fresh2.w.maxHp);
  assert.ok(!logHas(fresh.g, /relit last night too/));
  // A register with no lamp relit last night: nothing to ignore.
  assert.deepEqual(hall(registerChron([], [2, 3]), 3, { lamps: [2, 3] }).g.wardenLamps(), 2);
});

test('tier 3: with only last night\'s lamps lit, the hall says nothing of "another" or "more" (fourth hunt tiers-4)', () => {
  const c = registerChron([2, 3]);
  const one = hall(c, 3, { lamps: [2] }), two = hall(c, 3, { lamps: [2, 3] });
  assert.equal(one.g.wardenLamps(), 0);
  assert.ok(!logHas(one.g, /Somewhere above you/), 'no lamp was told before');
  assert.ok(logHas(one.g, /^A lamp burns above you, relit last night\. The Warden takes no notice of it\.$/));
  assert.ok(logHas(two.g, /^2 lamps burn above you, relit last night\. The Warden takes no notice of them\.$/));
  for (const h of [one, two]) assert.ok(!logHas(h.g, /Another lamp|more lamps|last night too/));
  // After a lamp it counts, the words still follow on from it.
  const both = hall(registerChron([2], [4]), 3, { lamps: [2, 4] });
  assert.ok(logHas(both.g, /Somewhere above you, one of the city's lamps/));
  assert.ok(logHas(both.g, /^Another lamp burns above you, relit last night too\./));
  assert.equal(TIER_TEXT.lamps(3), TIER_TEXT.lamps(3, 1), 'the old one-argument call reads as before');
});

// ---------- who plays at which tier ----------

test('the tier is clamped to what the Chronicle opened; today\'s descent and walked roads are tier 0', () => {
  assert.equal(validateBuild(reg, { calling: 'wanderer', tier: 2 }).tier, 2);
  assert.equal(validateBuild(reg, { calling: 'wanderer', tier: 7 }).tier, 3);
  assert.equal(validateBuild(reg, { calling: 'wanderer', tier: 'x' }).tier, 0);
  const one = chronicleFor('veteran', reg);
  assert.deepEqual(one.wardenTier, { open: 1, best: 0 }, 'three wins at tier 0 open tier 1');
  assert.equal(new Game(reg).newRun('t', { calling: 'wanderer', tier: 3 }, { chronicle: one }).s.tier, 1);
  assert.ok(!('tier' in new Game(reg).newRun('t', { calling: 'wanderer', tier: 3 }, { chronicle: emptyChronicle() }).s), 'nothing open');
  const open = chronicleAtTier(one, 3);
  assert.equal(new Game(reg).newRun('t', { calling: 'wanderer', tier: 3 }, { chronicle: open }).s.tier, 3);
  assert.ok(!('tier' in new Game(reg).newRun('daily-2026-12-13', { calling: 'wanderer', tier: 3 }, { chronicle: open }).s), 'today\'s descent');
  const rec = { seed: 'walk-tier', name: 'Ada Lumen', levels: 1, depth: 4, x: 10, y: 10, night: 3 };
  const walk = new Game(reg).newRun(rec.seed, { calling: 'wanderer', tier: 3 }, { chronicle: open, walk: rec });
  assert.ok(walk.s.walk, 'walking their road');
  assert.ok(!('tier' in walk.s), 'a walked road');
});

// ---------- the Chronicle ----------

test('a win at tier k opens tier k + 1 and keeps the best; the Night card says so once', () => {
  let c = emptyChronicle();
  const win = (chron, tier) => advanceChronicle(chron, { won: true, date: 1, calling: 'wanderer' }, [{ t: 'win', calling: 'wanderer', ...(tier ? { tier } : {}) }]);
  let r = win(c, 0);
  assert.deepEqual(r.chron.wardenTier, { open: 1, best: 0 });
  assert.ok(r.changes.includes(TIER_TEXT.opens(1)));
  r = win(r.chron, 0);
  assert.ok(!r.changes.some((x) => /tier \d is open/.test(x)), 'nothing new opens');
  r = win(r.chron, 1);
  assert.deepEqual(r.chron.wardenTier, { open: 2, best: 1 });
  assert.ok(r.changes.includes(TIER_TEXT.opens(2)));
  r = win(r.chron, 3); // a hand-made event past what is open still only opens the top
  assert.deepEqual(r.chron.wardenTier, { open: 3, best: 3 });
  r = win(r.chron, 1);
  assert.deepEqual(r.chron.wardenTier, { open: 3, best: 3 }, 'never closes');
  assert.equal(registerTierWin({ wardenTier: { open: 3, best: 3 }, totals: { wins: 9 } }, { tier: 3 }), null);
  // A death opens nothing.
  r = advanceChronicle(emptyChronicle(), { won: false, date: 1 }, []);
  assert.deepEqual(r.chron.wardenTier, { open: 0, best: 0 });
});

test('the Night card keeps the tier line, second after what the Warden learnt, on a busy night (fourth hunt tiers-2)', () => {
  // A first win with three news lines ahead of it: a lamp relit for the first time and two Codex pages.
  const c = emptyChronicle(); c.night = 3; c.totals.runs = 3;
  const r = advanceChronicle(c, { won: true, name: 'Bo', calling: 'wanderer', deepest: 15, date: 1 },
    [{ t: 'lampLit', depth: 4 }, { t: 'codex', id: CODEX[0].id }, { t: 'codex', id: CODEX[1].id }, { t: 'win', calling: 'wanderer' }]);
  assert.ok(r.changes.includes(TIER_TEXT.opens(1)));
  assert.ok(r.changes.indexOf(TIER_TEXT.opens(1)) >= NIGHT_LINES - 1, r.changes.join(' | '));
  const card = nightCardLines(r.changes);
  assert.equal(card.length, NIGHT_LINES);
  assert.match(card[0], /^The Warden will remember a wanderer/);
  assert.equal(card[1], TIER_TEXT.opens(1));
  // With nothing for the Warden to learn (no calling named), the tier line comes first.
  assert.equal(nightCardLines(['a', 'b', 'c', 'd', TIER_TEXT.opens(2)])[0], TIER_TEXT.opens(2));
});

test('Same seed and character again after a walked road keeps the tier you chose (fourth hunt tiers-3)', () => {
  const ui = Object.create(UI.prototype);
  const open = chronicleAtTier(chronicleFor('veteran', reg), 3);
  Object.assign(ui, { reg, meta: { build: { calling: 'wanderer', tier: 2 } }, chron: open, chronicle: () => open, closeModal() {}, persist() { return true; }, save() {}, setGame(g) { this.game = g; } });
  // The walked road's own build names no tier (a walk is played at tier 0).
  const rec = { seed: 'walk-tier', name: 'Ada Lumen', levels: 1, depth: 4, x: 10, y: 10, night: 3 };
  const b = { ancestry: 'human', calling: 'wanderer', attr: {}, name: 'Pell' };
  ui.newRun(rec.seed, b, { walk: rec });
  assert.equal(ui.meta.build.tier, 2);
  assert.ok(!('tier' in ui.game.s.build), 'the walk was played at tier 0');
  // Its end screen replays the seed with that build: the remembered tier stays.
  ui.newRun(rec.seed, { ...ui.game.s.build, name: 'Pell' });
  assert.ok(!ui.game.s.walk && !('tier' in ui.game.s), 'the replay itself is tier 0, as the walk was');
  assert.equal(ui.meta.build.tier, 2, 'the character sheet will still offer tier 2');
  // A build that names a tier, tier 0 included, still sets it.
  ui.newRun('t3', { ...b, tier: 0 });
  assert.equal(ui.meta.build.tier, undefined);
  ui.newRun('t3', { ...b, tier: 3 });
  assert.equal(ui.meta.build.tier, 3);
});

test('the engine: the win event carries the tier; the record and the score show it', () => {
  const open = chronicleAtTier(chronicleFor('veteran', reg), 2);
  const g = new Game(reg).newRun('tier-win', { calling: 'wanderer', tier: 2 }, { chronicle: open });
  assert.equal(g.s.build.tier, 2, 'same seed and character again keeps the tier');
  g.emit('win');
  assert.ok(g.s.chronOut.some((e) => e.t === 'win' && e.tier === 2));
  const s = g.summary();
  assert.equal(s.tier, 2);
  const g0 = new Game(reg).newRun('tier-win', { calling: 'wanderer' }, { chronicle: open });
  const s0 = g0.summary();
  assert.equal(s.score, Math.round(s0.score * (1 + 2 * TIER.scoreStep)));
  assert.equal(tierScore(1000, 3), 1300);
  assert.equal(tierScore(1000, 0), 1000);
  const r = advanceChronicle(open, s, g.s.chronOut);
  assert.equal(r.chron.records[0].tier, 2);
  assert.deepEqual(r.chron.wardenTier, { open: 3, best: 2 });
});

test('the migration opens tier 1 for anyone who has won; the frozen v1 veteran too', () => {
  assert.equal(CHRONICLE_VERSION, 6);
  const won = migrateChronicle({ v: 5, totals: { wins: 2 } }).chron;
  assert.deepEqual(won.wardenTier, { open: 1, best: 0 });
  const not = migrateChronicle({ v: 5, totals: { wins: 0 } }).chron;
  assert.deepEqual(not.wardenTier, { open: 0, best: 0 });
  const v1 = readChronicleText(v1VeteranText()).chron;
  assert.ok(v1.totals.wins >= 1);
  assert.deepEqual(v1.wardenTier, { open: 1, best: 0 });
  // A stored v6 Chronicle keeps what it holds; junk is cleaned.
  assert.deepEqual(migrateChronicle({ v: 6, totals: { wins: 4 }, wardenTier: { open: 3, best: 2 } }).chron.wardenTier, { open: 3, best: 2 });
  assert.deepEqual(migrateChronicle({ v: 6, totals: { wins: 0 }, wardenTier: 'lots' }).chron.wardenTier, { open: 0, best: 0 });
  assert.deepEqual(emptyChronicle().wardenTier, { open: 0, best: 0 });
});

test('a save round trip keeps the tier and last night\'s lamps', () => {
  const c = registerChron([2, 3], [4]);
  const g = new Game(reg).newRun('tier-save', { calling: 'wanderer', tier: 3 }, { chronicle: chronicleAtTier(c, 3) });
  assert.equal(g.s.tier, 3);
  const back = new Game(reg, JSON.parse(JSON.stringify(g.s)));
  assert.equal(back.s.tier, 3);
  assert.deepEqual(back.s.tierLamps, [2, 3]);
  assert.equal(back.wardenTier(), 3);
});

// ---------- teaching, docs, the sim ----------

test('teaching: a hint, What\'s new, Help, README and MODDING', () => {
  const h = HINTS.find((x) => x.id === 'warden-tier');
  assert.ok(h && h.text.length < 160);
  const { g } = hall(chronicleFor('veteran', reg), 1);
  assert.ok(h.when(g, { t: 'tick' }), 'in the hall at tier 1');
  const { g: g0 } = hall(chronicleFor('veteran', reg), 0);
  assert.ok(!h.when(g0, { t: 'tick' }), 'not at tier 0');
  assert.match(WHATS_NEW_ID, /^(longgame-\d+|sweep-\d+|round-\d+)$/); // the merge with the sweep took 'sweep-1' for both
  assert.match(WHATS_NEW.find((x) => x.id === 'chronicle').text, /Warden’s long memory/);
  const between = HELP_TABS.find((t) => t.id === 'between');
  const words = tabText(between, {});
  assert.match(words, /Tiers\./);
  assert.ok(words.split(' ').length < 280);
  assert.match(root('README.md'), /--tier/);
  assert.match(root('MODDING.md'), /wardenMemoryMax/);
  assert.match(root('MODDING.md'), /deep\(/);
  assert.match(root('CHANGELOG.md'), /long memory/);
});

test('the sim: --tier gives the bot the tier and opens it on its Chronicle; tier 0 changes nothing', () => {
  assert.equal(botBuild(reg, 'sim-1', { calling: 'all', tier: 2 }).tier, 2);
  assert.ok(!('tier' in botBuild(reg, 'sim-1', { calling: 'all' })));
  const vet = chronicleFor('veteran', reg);
  assert.equal(chronicleAtTier(vet, 0), vet);
  assert.deepEqual(chronicleAtTier(vet, 3).wardenTier, { open: 3, best: 0 });
  assert.deepEqual(vet.wardenTier, { open: 1, best: 0 }, 'the fixture itself is untouched');
  assert.match(root('tools/sim.mjs'), /--tier K/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
