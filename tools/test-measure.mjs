// Checks for the measuring stick (roadmap group 1): the sim counting every run,
// the Warden's health on --tune, the parallel test runner, the balance guard,
// the campaign band check and the bot A/B report.
import { runCountArg } from './args.mjs';
import assert from 'node:assert/strict';
import { Game, WANDER_MAX } from '../src/game.js';
import { applyTune, FILTER_TUNES, FIXED } from '../src/data/tuning.js';
import { WARDEN_BASE_HP, WARDEN_PER_LAMP, WARDEN_MIN_HP } from '../src/data/lamps.js';
import { makeRegistry, botBuild, playRun, headline, Bot, WAIT_FOR_MAX, signTest, abCompare, abLine, budgetLine, budgetVerdict, campaignWindows, BEHAVIOUR_FLAGS } from './sim.mjs';
import { judge } from './balance-guard.mjs';
import { veteranChronicle, chronicleFor, VETERAN_NIGHTS } from './chronicle-fixtures.mjs';
import { wardenDeeds } from '../src/data/warden-memory.js';
import { emptyChronicle } from '../src/chronicle.js';
import { withLoreTotal } from '../src/lore.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { landmarkArena } from './landmark-kit.mjs';
import { testFiles, runFile } from './test-all.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as pjoin } from 'node:path';
import { execFileSync } from 'node:child_process';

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
test('a run that hits the loop cap before the turn limit is stuck (step limit), never uncounted', () => {
  // 4 of every 5 steps do nothing: the no-op detector (200 in a row) never
  // fires, and maxTurns * 4 steps run out before maxTurns turns do.
  const reg = makeRegistry(true);
  const step = Bot.prototype.step;
  let k = 0;
  Bot.prototype.step = function () { if (k++ % 5) return false; return step.call(this); };
  try {
    const r = playRun(reg, 'cap-1', { maxTurns: 400 });
    if (!r.over) assert.equal(r.stuck?.kind, 'step limit');
    const H = headline([r]);
    assert.equal(H.uncounted, 0);
    assert.equal(H.wins + H.deaths + H.stuck + H.errors, H.runs, 'every run is a win, a death, stuck or an error');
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
test('a --tune of the Warden adds to a mod\'s own wardenHp filter instead of replacing it', () => {
  const reg = makeRegistry(true);
  ((reg.filters ||= {}).wardenHp ||= []).push((g, hp) => hp + 40); // a mod: +40
  const shipped = Math.max(WARDEN_MIN_HP, WARDEN_BASE_HP - WARDEN_PER_LAMP * 2);
  assert.equal(hall(reg, 2).maxHp, shipped + 40);
  applyTune(`wardenBaseHp=${WARDEN_BASE_HP + 30}`, reg);
  assert.equal(hall(reg, 2).maxHp, shipped + 40 + 30, 'the mod\'s +40 and the tune\'s +30 both count');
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

// ---------- the balance guard ----------
const H = (wins, runs, extra = {}) => ({ ...headline(Array.from({ length: runs }, (_, i) => ({ seed: `s${i}`, won: i < wins, over: true, depth: 3, turn: 10, deathBy: i < wins ? null : 'rat', oilAtEnd: 1, summary: { deepest: 3 } }))), ...extra });
test('balance guard: the band rule, stuck runs and the speed budget', () => {
  assert.equal(judge(H(90, 1000)).pass, true, '9% passes');
  assert.equal(judge(H(80, 1000)).pass, true, '8% is on the edge, inside');
  assert.equal(judge(H(130, 1000)).pass, false, '13% fails');
  assert.match(judge(H(130, 1000)).checks[0].line, /above the band/);
  assert.match(judge(H(30, 1000)).checks[0].line, /below the band, and the whole interval is outside it/);
  assert.match(judge(H(10, 100)).checks[0].line, /more runs would make this surer/, '100 runs: in band but not sure');
  assert.equal(judge(H(90, 1000, { stuck: 1 })).pass, false, 'a stuck run fails');
  assert.equal(judge(H(90, 1000, { errors: 1 })).pass, false, 'an error fails');
  const un = judge({ ...H(90, 1000), deaths: 909 });
  assert.equal(un.pass, false, 'a run that is neither win, death nor stuck fails');
  assert.match(un.checks[1].line, /uncounted 1/);
  assert.equal(judge({ ...H(90, 1000), uncounted: 1 }).pass, false, 'so does headline\'s own uncounted count');
  assert.equal(judge(H(90, 1000), { depth: 13, turn: 1.4 }).pass, true);
  assert.equal(judge(H(90, 1000), { depth: 13, turn: 2.3 }).pass, false, 'over 2 ms a turn fails');
});

// ---------- the A/B line ----------
const runsOf = (wonSeeds, n, pre = 's') => Array.from({ length: n }, (_, i) => ({ seed: `${pre}${i}`, won: wonSeeds.includes(i), over: true, depth: 3, turn: 10, deathBy: 'rat', oilAtEnd: 1, summary: { deepest: 3 } }));
test('sign test', () => {
  assert.equal(signTest(0, 0), 1);
  assert.equal(signTest(5, 5), 1);
  assert.ok(Math.abs(signTest(0, 10) - 2 / 1024) < 1e-12);
  assert.ok(Math.abs(signTest(2, 8) - signTest(8, 2)) < 1e-12);
  assert.ok(signTest(2, 8) > 0.05 && signTest(1, 9) < 0.05);
});
test('A/B: same seeds are paired, and the line says which side won the seeds the other lost', () => {
  const A = runsOf([0, 1, 2], 100), B = runsOf([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], 100);
  const ab = abCompare(A, B);
  assert.equal(ab.paired, 100); assert.equal(ab.onlyA, 1); assert.equal(ab.onlyB, 12);
  assert.ok(ab.beyondChance);
  const line = abLine(ab, 'default bot', '--landmarks', 'landmarks');
  assert.match(line, /^A\/B landmarks: default bot 3\.0% \(3\/100, 95% [\d.]+%-[\d.]+%\) \| --landmarks 14\.0% \(14\/100/);
  assert.match(line, /change \+11\.0 pts \| same seeds won by only one side: 1 default bot, 12 --landmarks \(sign test p=0\.00\d\): MORE than chance$/);
  const near = abCompare(A, runsOf([0, 1, 2, 3], 100));
  assert.ok(!near.beyondChance);
  assert.match(abLine(near, 'a', 'b', 'x'), /within chance$/);
  const unpaired = abCompare(A, runsOf([0], 100, 'other'));
  assert.equal(unpaired.paired, 0);
  assert.match(abLine(unpaired, 'a', 'b', 'x'), /no shared seeds/);
  assert.deepEqual(BEHAVIOUR_FLAGS, ['--landmarks', '--swim', '--no-flash', '--no-lens', '--no-ink', '--old-lens', '--no-ranged', '--no-rite', '--no-cast', '--no-chapel', '--no-bless', '--no-secrets', '--no-remnants', '--no-stalls', '--alt-kits', '--no-vigils', '--ride', '--no-deeds', '--grind', '--no-revisit', '--old-scrolls']); // the sweep added --grind and --no-revisit; the bot scroll pass --old-scrolls
});
test('long-game budget line: the verdict comes from an interval for the gap, not a test against zero', () => {
  const seq = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);
  // 1 seed in 100: +1 pt, but the interval reaches past +2, so no verdict either way.
  const one = budgetLine(abCompare(runsOf(seq(0, 9), 100), runsOf(seq(0, 10), 100)));
  assert.match(one, /\+1\.0 pts .* not a verdict yet .*\. Empty 9\.0% inside/);
  // 5 seeds in 1000: +0.5 pt, interval well under +2: within.
  assert.match(budgetLine(abCompare(runsOf(seq(0, 90), 1000), runsOf(seq(0, 95), 1000))), /\+0\.5 pts .* within budget \(95% interval/);
  // 50 seeds to 0 in 1000: +5 pts, interval about 3.6 to 6.4: OVER.
  assert.match(budgetLine(abCompare(runsOf(seq(0, 90), 1000), runsOf(seq(0, 140), 1000))), /\+5\.0 pts .* OVER budget/);
  // The review's case: A 90, B 115 of 1000, only-A 10, only-B 35. The sign test
  // against zero is p=0.00025, but the gap's interval (about 1.2 to 3.8 pts)
  // holds values inside the budget: not OVER.
  const A = runsOf(seq(0, 90), 1000), B = runsOf(seq(10, 125), 1000);
  const ab = abCompare(A, B);
  assert.equal(ab.onlyA, 10); assert.equal(ab.onlyB, 35); assert.ok(ab.beyondChance, 'beyond chance against zero');
  const v = budgetVerdict(ab);
  assert.equal(v.verdict, 'unsure');
  assert.ok(Math.abs(v.low - 0.0119) < 0.001 && Math.abs(v.high - 0.0381) < 0.001, `interval ${v.low} to ${v.high}`);
  const line = budgetLine(ab);
  assert.match(line, /\+2\.5 pts .* not a verdict yet \(95% interval \+1\.2 to \+3\.8 pts/);
  assert.doesNotMatch(line, /OVER budget/);
  // Same +25 pts on 4 runs a side: no hard verdict.
  const small = budgetLine(abCompare(runsOf([], 4), runsOf([0], 4)));
  assert.match(small, /not a verdict yet/);
  assert.doesNotMatch(small, /OVER budget/);
  // --unlocks: the halves play different callings, and the line says so.
  assert.match(budgetLine(ab, { unlocks: true }), /Caveat: with --unlocks/);
  assert.doesNotMatch(line, /Caveat/);
});
test('a run count after a flag that takes no value is still the run count', () => {
  assert.equal(runCountArg(['--no-bench', '20'], 1000), 20);
  assert.equal(runCountArg(['--json', '400'], 1000), 400);
  assert.equal(runCountArg(['20', '--no-bench'], 1000), 20);
  assert.equal(runCountArg(['--landmarks', '20'], 100), 20);
  assert.equal(runCountArg(['--jobs', '4'], 1000), 1000, 'a value is not a count');
  assert.equal(runCountArg(['--jobs', '4', '200', '--campaign', '3'], 100), 200);
  assert.equal(runCountArg(['--bench-turns', '300', '--seed-prefix', '7'], 1000), 1000);
  assert.equal(runCountArg([], 100), 100);
  // bench.mjs reads its turns the same way (bot-6): --depths and --seeds take a value.
  assert.equal(runCountArg(['--depths', '13', '--json'], 2000), 2000, '--depths 13 is a depth');
  assert.equal(runCountArg(['--seeds', '2', '--json'], 2000), 2000, '--seeds 2 is a seed count');
  assert.equal(runCountArg(['--depths', '2', '--seeds', '1', '--json', '30'], 2000), 30, 'a count after --json');
});
test('bench.mjs: a turn count after a flag that takes no value is the turn count (bot-6)', () => {
  const rows = JSON.parse(execFileSync(process.execPath, [new URL('./bench.mjs', import.meta.url).pathname, '--depths', '1', '--seeds', '1', '--json', '12'], { encoding: 'utf8' }));
  assert.deepEqual(rows.map((r) => [r.depth, r.turns]), [[1, 12]]);
});
const SIM = new URL('./sim.mjs', import.meta.url).pathname;
test('sim: stdout stays JSON with --trace under --jobs and with --seed under --json (bot-4)', () => {
  // A --jobs child's trace lines went to the stdout the parent parses: 'job 1 failed'.
  const traced = execFileSync(process.execPath, [SIM, '2', '--jobs', '2', '--trace', '--max-turns', '300'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.match(traced, /^Runs: 2 /m);
  // --seed prints its one-line verdict; with --json it must not land in the JSON.
  const json = JSON.parse(execFileSync(process.execPath, [SIM, '--seed', 'bp-3', '--json', '--max-turns', '60'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  assert.deepEqual(json.runs.map((r) => r.seed), ['bp-3']);
  // Without --json the trace and the verdict still go to stdout.
  // (bp-1: since the sweep's early goblin packs, bp-3 dies on turn 201 having traced nothing.)
  const plain = execFileSync(process.execPath, [SIM, '--seed', 'bp-1', '--trace', '--max-turns', '300'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.match(plain, /^bp-1: /m);
  assert.match(plain, /^\[t\d+ d\d+ /m);
});
test('sim: an unknown calling, ancestry or lens id stops the sim instead of playing the default (bot-5)', () => {
  const run = (...a) => { try { execFileSync(process.execPath, [SIM, '1', '--max-turns', '20', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return { code: 0, err: '' }; } catch (e) { return { code: e.status, err: e.stderr }; } };
  for (const [a, re] of [[['--calling', 'Wickwright'], /no calling 'Wickwright' \(known: all, wanderer/], [['--calling', 'votary,wickwrite'], /no calling 'wickwrite'/], [['--ancestry', 'elf'], /no ancestry 'elf' \(known: random, /], [['--bot-lens', 'lens_fishey'], /no lens 'lens_fishey' \(known: .*lens_fisheye/]]) {
    const r = run(...a);
    assert.equal(r.code, 2, a.join(' '));
    assert.match(r.err, re);
  }
  assert.equal(run('--calling', 'votary,wickwright', '--ancestry', 'random', '--bot-lens', 'lens_fisheye').code, 0, 'known ids play');
});
test('campaign windows pool every campaign by night', () => {
  const rs = [];
  for (let k = 0; k < 3; k++) for (let n = 1; n <= 25; n++) rs.push({ seed: `k${k}-${n}`, campaign: k, night: n, won: n > 20 && k === 0, over: true, depth: 2, turn: 5, deathBy: 'rat', oilAtEnd: 1, summary: { deepest: 2 }, memories: [], notes: {} });
  const W = campaignWindows(rs, 3);
  assert.deepEqual(W.map((w) => [w.from, w.to, w.runs, w.wins]), [[1, 10, 30, 0], [11, 20, 30, 0], [21, 25, 15, 5]]);
});

// ---------- the veteran Chronicle and unlocks ----------
test('the veteran Chronicle: lore, landmarks, lamps, three callings remembered, a line of the flame', () => {
  const reg = makeRegistry(true);
  const v = veteranChronicle(reg), g = new Game(reg);
  assert.equal(v.night, VETERAN_NIGHTS);
  assert.equal(Object.keys(v.lore).length, g.loreLiveList().length, 'every lore entry you can find');
  for (const e of g.loreLaterList()) assert.ok(!v.lore[e.id], `${e.id} is still to come, so not found`);
  assert.deepEqual(Object.keys(v.flags.landmarks).sort(), reg.landmarks.map((d) => d.id).sort(), 'every landmark');
  assert.ok(v.totals.lampsLit >= 100);
  assert.equal(v.totals.wins, 3);
  assert.deepEqual(v.wardenMemory, ['alchemist', 'veteran', 'sapper']);
  // Long game III: every lamp relit (lamps in turn), Ledger-sworn, so every deed (tools/test-deeds.mjs).
  assert.equal(v.flags.lampsAll, 4);
  assert.ok(v.ledger.finished >= 25);
  assert.deepEqual(wardenDeeds(v), ['@city', '@ledger', '@vigil']);
  assert.equal(v.line.length, 3, 'three deaths since the last win');
  assert.ok(v.gutters.length >= 1);
  assert.deepEqual(veteranChronicle(reg), v, 'the same every time');
  const t = withLoreTotal(v.totals, v);
  for (const c of reg.callings) assert.ok(!c.unlock || (t[c.unlock.stat] || 0) >= c.unlock.n, `${c.id} unlocked`);
  assert.deepEqual(chronicleFor('empty', reg), emptyChronicle());
  // A run from it: the Warden remembers, the flame remembers.
  g.newRun('vet-1', 'wanderer', { chronicle: v });
  assert.ok(g.s.memories.length >= 1, 'flame memories from the line');
  // veteran-magic: the Warden remembers a wickwright and a votary (the plain veteran does not).
  const m = chronicleFor('veteran-magic', reg);
  assert.ok(m.wardenMemory.includes('wickwright') && m.wardenMemory.includes('votary'), m.wardenMemory.join());
  assert.ok(!v.wardenMemory.includes('wickwright') && !v.wardenMemory.includes('votary'));
});
test('--unlocks: from an empty Chronicle --calling all plays the Wanderer only; from the veteran, every calling', () => {
  const reg = makeRegistry(true);
  const empty = withLoreTotal(emptyChronicle().totals, emptyChronicle());
  const seen = new Set(Array.from({ length: 40 }, (_, i) => botBuild(reg, `u${i}`, { calling: 'all', unlockTotals: empty }).calling));
  assert.deepEqual([...seen], ['wanderer']);
  const v = veteranChronicle(reg);
  const vet = new Set(Array.from({ length: 80 }, (_, i) => botBuild(reg, `u${i}`, { calling: 'all', unlockTotals: withLoreTotal(v.totals, v) }).calling));
  assert.equal(vet.size, reg.callings.length);
  // Without --unlocks nothing changes: every calling, as before.
  assert.equal(new Set(Array.from({ length: 80 }, (_, i) => botBuild(reg, `u${i}`, { calling: 'all' }).calling)).size, reg.callings.length);
  const r = playRun(reg, 'u-run', { calling: 'all', unlocks: true, chronicle: emptyChronicle(), maxTurns: 50 });
  assert.equal(r.calling, 'wanderer');
});

// ---------- the --landmarks bot ----------
const stepUntil = (bot, done, n = 80) => { for (let i = 0; i < n && !done(); i++) bot.step(); return done(); };
test('--landmarks: the default bot leaves landmarks alone; playRun sets ignoreLandmarks from the flag', () => {
  const reg = makeRegistry(true);
  // playRun itself: catch the Game it makes and read the flag it set.
  const newRun = Game.prototype.newRun;
  const seen = [];
  Game.prototype.newRun = function (...a) { seen.push(this); return newRun.apply(this, a); };
  try {
    playRun(reg, 'lm-flag', { maxTurns: 5 });
    playRun(reg, 'lm-flag', { maxTurns: 5, landmarks: true });
  } finally { Game.prototype.newRun = newRun; }
  assert.deepEqual(seen.map((g) => g.ignoreLandmarks), [true, false], 'default bot ignores landmarks; --landmarks does not');
  assert.equal(new Bot(new Game(reg).newRun('x'), {}).useLm, false);
  const g = landmarkArena(reg, 'last_cask');
  const bot = new Bot(g, {});
  stepUntil(bot, () => g.level.landmark.state.drawn, 40);
  assert.ok(!g.level.landmark.state.drawn, 'the default bot never draws a cup');
});
test('--landmarks: the bot draws from the cask, pours at the kiln and sits the throne when hurt', () => {
  const reg = makeRegistry(true);
  let g = landmarkArena(reg, 'last_cask');
  let bot = new Bot(g, { landmarks: true });
  assert.ok(stepUntil(bot, () => g.level.landmark.state.drawn), 'cask drawn');
  g = landmarkArena(reg, 'great_kiln');
  g.player.inv.push(g.makeItem('shortsword'));
  bot = new Bot(g, { landmarks: true });
  assert.ok(stepUntil(bot, () => (g.level.landmark.state.pours || 0) >= 1), 'kiln poured');
  assert.equal(g.s.pendingChoice, null);
  assert.ok(g.player.inv.find((it) => it.id === g.player.equip.weapon).ench >= 1);
  g = landmarkArena(reg, 'root_throne');
  g.player.hp = Math.floor(g.player.maxHp * 0.3);
  bot = new Bot(g, { landmarks: true });
  assert.ok(stepUntil(bot, () => g.level.landmark.state.sat), 'sat on the throne');
  assert.equal(g.player.hp, g.player.maxHp);
});
test('--landmarks: the bot does not leave a lamp it is kindling for a landmark', () => {
  const reg = makeRegistry(true);
  const g = landmarkArena(reg, 'last_cask');
  const p = g.player;
  const bot = new Bot(g, { landmarks: true });
  assert.ok(bot.lmWant(), 'the cask is wanted');
  g.s.kindle = { depth: g.s.depth, x: p.x + 1, y: p.y, heat: 2, auto: true };
  assert.equal(bot.useLandmarks(), false, 'kindling comes first');
  assert.deepEqual([p.x, p.y, g.level.landmark.state.drawn || false], [p.x, p.y, false]);
  g.s.kindle = null;
  assert.ok(stepUntil(bot, () => g.level.landmark.state.drawn), 'and the cask once the lamp is done');
});
// ---------- the --swim bot ----------
// A canal level from the bot's own seeds, with spare flasks and everything seen.
function canalLevel(reg) {
  for (let k = 0; k < 12; k++) {
    const seed = `swim-${k}`, g = new Game(reg);
    g.newRun(seed, botBuild(reg, seed, {}));
    g.enterLevel(7);
    if (!g.level.canals || !g.level.tiles.some((t) => t === T.CANAL)) continue;
    const oil = g.player.inv.find((it) => it.type === 'oil');
    if (oil) oil.qty = 5; else g.player.inv.push(g.makeItem('oil', { qty: 5 }));
    g.level.seen.fill(1);
    return g;
  }
  return null;
}
test('--swim: the default bot keeps dry with spare flasks; the --swim bot treats canals as ground', () => {
  const reg = makeRegistry(true);
  const g = canalLevel(reg);
  assert.ok(g, 'found a canal level');
  const toWater = (bot) => bot.bfs((x, y, j) => g.level.tiles[j] === T.CANAL, false);
  const plain = new Bot(g, {});
  assert.equal(plain.swim, false);
  plain.step();
  assert.ok(!g.s.over && g.s.depth === 7 && !g.inCanal(), 'still dry on the canal level');
  assert.equal(g.avoidWater, true, 'the default bot keeps out of the water while it has a spare flask');
  assert.equal(toWater(plain), null, 'so its search never ends in a canal');
  const h = canalLevel(reg);
  const swim = new Bot(h, { swim: true });
  assert.equal(swim.swim, true);
  swim.step();
  assert.equal(h.avoidWater, false, '--swim never keeps dry');
  const path = toWater(swim);
  assert.ok(path && path.length, 'its search reaches the water');
  assert.equal(h.level.tiles[idx(h.level, ...path[path.length - 1])], T.CANAL);
});
test('--swim: the engine\'s own paths (explore, travel, pathTo) take the shorter wet way too (bot-1)', () => {
  // src/waterways.js pathToDryFirst keeps every engine search dry on a canal
  // level while a dry way exists; the --swim bot's game must get past it.
  const reg = makeRegistry(true);
  const g = canalLevel(reg);
  g.s.monsters = [];
  new Bot(g, {});
  assert.equal(Object.hasOwn(g, 'pathTo'), false, 'the default bot leaves pathTo alone');
  const h = canalLevel(reg);
  h.s.monsters = [];
  const swim = new Bot(h, { swim: true });
  swim.step();
  const lv = h.level, wet = (path) => path.some(([x, y]) => h.inCanal(x, y));
  let shorterWet = 0, taken = 0;
  for (let i = 0; i < lv.tiles.length; i += 7) {
    if (lv.tiles[i] !== T.FLOOR) continue;
    const goal = (x, y) => x === i % lv.w && y === ((i / lv.w) | 0);
    h.avoidWater = true; const dry = h.pathTo(goal); h.avoidWater = false;
    const eng = h.pathTo(goal), own = swim.bfs(goal, false);
    if (!dry || !eng || !own) continue;
    if (own.length < dry.length && wet(own)) { shorterWet++; if (wet(eng) && eng.length === own.length) taken++; }
    else assert.equal(eng.length, Math.min(dry.length, own.length), 'never longer than the dry way');
    // The default bot's game is untouched: with avoidWater off it still keeps dry (the player's rule).
    const pd = g.pathTo(goal);
    if (pd) { g.avoidWater = true; const gd = g.pathTo(goal); g.avoidWater = false; if (gd) assert.equal(pd.length, gd.length); }
  }
  assert.ok(shorterWet >= 10, `the fixture has shorter wet ways (${shorterWet})`);
  assert.equal(taken, shorterWet, 'the swim bot\'s pathTo takes every one');
  assert.ok(lv.canals, 'the level keeps its canals');
  // exploreStep goes through the same pathTo.
  assert.equal(h.pathTo.swimBot, true);
});
test('--swim: the sim plays the same seeds with both bots and prints the swim A/B line', () => {
  const out = execFileSync(process.execPath, [new URL('./sim.mjs', import.meta.url).pathname, '2', '--swim', '--max-turns', '300'], { encoding: 'utf8' });
  assert.match(out, /^A\/B swim: default bot [\d.]+% \(\d+\/2,.*\| --swim [\d.]+% \(\d+\/2/m);
});
test('the bot stops waiting for a hunter that never arrives (the sim-625 canal standoff)', () => {
  const reg = makeRegistry(true);
  const g = landmarkArena(reg, 'last_cask');
  const p = g.player;
  g.level.landmark = null;
  const m = g.spawn('rat', p.x + 2, p.y, { hunting: true });
  m.hp = m.maxHp = 500;
  // It hunts us but cannot move (as a land-bound jelly on the quay cannot reach a swimmer).
  const move = g.moveMonster.bind(g);
  g.moveMonster = (mm, x, y) => (mm === m ? false : move(mm, x, y));
  g.afterMove();
  const bot = new Bot(g, {});
  const start = [p.x, p.y];
  for (let i = 0; i < WAIT_FOR_MAX; i++) bot.step();
  assert.deepEqual([p.x, p.y], start, 'it waits a while for the first swing');
  bot.step();
  assert.ok(p.x !== start[0] || p.y !== start[1] || bot.notes.gaveUpWaiting, 'then it goes to the hunter instead of waiting for ever');
  assert.equal(bot.notes.gaveUpWaiting, 1);
});
test('--landmarks: the bot tips a brazier onto a foe, and fires a barrel from outside its blast', () => {
  const reg = makeRegistry(true);
  // A brazier east of us, an ogre two east of that, open floor all round.
  let g = landmarkArena(reg, 'last_cask');
  const lv = g.level, p = g.player;
  p.x = 40; p.y = 25;
  lv.tiles[idx(lv, 41, 25)] = T.BRAZIER;
  const m = g.spawn('ogre', 43, 25, { asleep: false });
  g.lmChanged(); g.afterMove();
  let bot = new Bot(g, { landmarks: true });
  bot.tellCells = null;
  const hp0 = m.hp;
  for (let i = 0; i < 2 && lv.tiles[idx(lv, 41, 25)] === T.BRAZIER; i++) assert.ok(bot.landmarkFight([m], [{ m, d: 3 }]));
  assert.notEqual(lv.tiles[idx(lv, 41, 25)], T.BRAZIER, 'tipped');
  assert.ok(m.hp < hp0 || m.status.burning, 'the coals landed on it');
  // A barrel beside an ogre four tiles off; a flask of oil in the pack.
  g = landmarkArena(reg, 'last_cask', 'barrel-ab');
  const lv2 = g.level, p2 = g.player;
  p2.x = 40; p2.y = 25;
  lv2.tiles[idx(lv2, 45, 25)] = T.BARREL;
  const m2 = g.spawn('ogre', 44, 25, { asleep: false });
  g.player.inv.push(g.makeItem('oil'));
  g.lmChanged(); g.afterMove();
  bot = new Bot(g, { landmarks: true });
  assert.ok(bot.landmarkFight([m2], [{ m: m2, d: 4 }]), 'threw');
  assert.notEqual(lv2.tiles[idx(lv2, 45, 25)], T.BARREL, 'the barrel went up');
  assert.ok(p2.hp === p2.maxHp, 'from outside the blast');
  // Too close: it holds its fire.
  g = landmarkArena(reg, 'last_cask', 'barrel-near');
  g.player.x = 40; g.player.y = 25;
  g.level.tiles[idx(g.level, 42, 25)] = T.BARREL;
  const m3 = g.spawn('ogre', 43, 25, { asleep: false });
  g.player.inv.push(g.makeItem('oil'));
  g.lmChanged(); g.afterMove();
  assert.equal(new Bot(g, { landmarks: true }).landmarkFight([m3], [{ m: m3, d: 3 }]), false);
});

// test-all: a file that hangs is killed after its timeout, failed, and keeps its output so far.
{
  const tdir = mkdtempSync(pjoin(tmpdir(), 'lf-hang-'));
  const hang = pjoin(tdir, 'hang.mjs'), quick = pjoin(tdir, 'quick.mjs');
  writeFileSync(hang, "console.log('before the hang'); setInterval(() => {}, 1000);\n");
  writeFileSync(quick, "console.log('fine');\n");
  try {
    const [h, q] = await Promise.all([runFile(hang, 400), runFile(quick, 5000)]);
    assert.equal(h.ok, false); assert.equal(h.timedOut, true); assert.equal(h.code, 'TIMEOUT');
    assert.match(h.out, /before the hang/);
    assert.equal(q.ok, true); assert.equal(q.timedOut, false);
    passed++;
  } catch (e) { console.error('FAIL test-all timeout\n', e); process.exitCode = 1; } finally { rmSync(tdir, { recursive: true, force: true }); }
}

console.log(`test-measure: ${passed} passed`);
