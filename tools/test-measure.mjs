// Checks for the measuring stick (roadmap group 1): the sim counting every run,
// the Warden's health on --tune, the parallel test runner, the balance guard,
// the campaign band check and the bot A/B report.
import assert from 'node:assert/strict';
import { Game, WANDER_MAX } from '../src/game.js';
import { applyTune, FILTER_TUNES, FIXED } from '../src/data/tuning.js';
import { WARDEN_BASE_HP, WARDEN_PER_LAMP, WARDEN_MIN_HP } from '../src/data/lamps.js';
import { makeRegistry, botBuild, playRun, headline, Bot } from './sim.mjs';
import { testFiles } from './test-all.mjs';

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error(`FAIL ${name}\n`, e); process.exitCode = 1; } };

// ---------- the sim counts every run ----------
test('a step that does nothing mid-run does not end the run uncounted', () => {
  // Before the fix, playRun stopped the first time bot.step() returned false
  // (a level-up mid-step makes actions return false). Make the very first step
  // a do-nothing false: the run must carry on and end as a death, a win or stuck.
  const reg = makeRegistry(true);
  const step = Bot.prototype.step;
  let calls = 0;
  Bot.prototype.step = function () { if (calls++ === 0) return false; return step.call(this); };
  try {
    const r = playRun(reg, 'midstep-1', { maxTurns: 400 });
    assert.ok(calls > 1, 'the bot kept stepping');
    assert.ok(r.over || r.stuck, `counted as an ending (over ${r.over}, stuck ${r.stuck && r.stuck.kind})`);
    assert.ok(r.turn > 0);
  } finally { Bot.prototype.step = step; }
});
test('a bot that only ever returns false is caught as stuck, not dropped', () => {
  const reg = makeRegistry(true);
  const step = Bot.prototype.step;
  Bot.prototype.step = function () { return false; };
  try {
    const r = playRun(reg, 'midstep-2', { maxTurns: 400 });
    assert.equal(r.over, false);
    assert.equal(r.stuck?.kind, 'no-op loop');
  } finally { Bot.prototype.step = step; }
});
test('headline counts runs whose lantern ran dry at least once (oilOut)', () => {
  const base = { won: false, over: true, depth: 3, turn: 10, deathBy: 'rat', oilAtEnd: 5, summary: { deepest: 3 } };
  const H = headline([{ ...base, seed: 'a', oilOut: true }, { ...base, seed: 'b', oilOut: false }, { ...base, seed: 'c' }]);
  assert.equal(H.oilOut, 1);
});

// ---------- the Warden's health on --tune ----------
function hall(reg, lamps) {
  const g = new Game(reg);
  g.newRun('warden-tune', 'wanderer');
  g.s.lamps = Object.fromEntries(Array.from({ length: lamps }, (_, i) => [i + 2, true]));
  g.enterLevel(15, { arrive: 'down' });
  g.s.wanderers = WANDER_MAX;
  return g.warden();
}
test('the Warden\'s three numbers are listed in tuning.js and tunable through one filter', () => {
  for (const k of ['WARDEN_BASE_HP', 'WARDEN_PER_LAMP', 'WARDEN_MIN_HP']) assert.equal(FIXED[k][1], 'src/data/lamps.js', k);
  assert.deepEqual([FIXED.WARDEN_BASE_HP[0], FIXED.WARDEN_PER_LAMP[0], FIXED.WARDEN_MIN_HP[0]], [WARDEN_BASE_HP, WARDEN_PER_LAMP, WARDEN_MIN_HP]);
  for (const k of ['wardenBaseHp', 'wardenPerLamp', 'wardenMinHp']) assert.equal(typeof FILTER_TUNES[k], 'function', k);
  assert.throws(() => applyTune('WARDEN_BASE_HP=200'), /not tunable/);
  assert.throws(() => applyTune('wardenBaseHp=200'), /registry/);
  assert.throws(() => applyTune('wardenBaseHp=lots', makeRegistry(true)), /number/);
});
test('untuned, the Warden keeps its health; tuned, it takes the new numbers', () => {
  assert.equal(hall(makeRegistry(true), 5).maxHp, Math.max(WARDEN_MIN_HP, WARDEN_BASE_HP - WARDEN_PER_LAMP * 5));
  const reg = makeRegistry(true);
  assert.match(applyTune('wardenBaseHp=250', reg), /through a filter/);
  assert.equal(hall(reg, 0).maxHp, 250);
  assert.equal(hall(reg, 5).maxHp, Math.max(WARDEN_MIN_HP, 250 - WARDEN_PER_LAMP * 5), 'the other two keep their values');
  applyTune('wardenPerLamp=10', reg);
  applyTune('wardenMinHp=180', reg);
  assert.equal(hall(reg, 5).maxHp, 200);
  assert.equal(hall(reg, 13).maxHp, 180, 'never below the tuned floor');
  const w = hall(reg, 1);
  assert.equal(w.hp, w.maxHp);
});

// ---------- the parallel test runner ----------
test('test-all finds every test file once, test.mjs first, and filters by name', () => {
  const all = testFiles();
  assert.equal(all[0], 'test.mjs');
  assert.ok(all.includes('test-measure.mjs'));
  assert.ok(!all.includes('test-all.mjs'));
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(testFiles(['measure']), ['test-measure.mjs']);
});

console.log(`test-measure: ${passed} passed`);
