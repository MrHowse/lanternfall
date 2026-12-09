// Checks for the measuring stick (roadmap group 1): the sim counting every run,
// the Warden's health on --tune, the parallel test runner, the balance guard,
// the campaign band check and the bot A/B report.
import assert from 'node:assert/strict';
import { Game, WANDER_MAX } from '../src/game.js';
import { applyTune, FILTER_TUNES, FIXED } from '../src/data/tuning.js';
import { WARDEN_BASE_HP, WARDEN_PER_LAMP, WARDEN_MIN_HP } from '../src/data/lamps.js';
import { makeRegistry, botBuild, playRun, headline, Bot, WAIT_FOR_MAX, signTest, abCompare, abLine, budgetLine, campaignWindows, BEHAVIOUR_FLAGS } from './sim.mjs';
import { judge } from './balance-guard.mjs';
import { veteranChronicle, chronicleFor, VETERAN_NIGHTS } from './chronicle-fixtures.mjs';
import { emptyChronicle } from '../src/chronicle.js';
import { withLoreTotal } from '../src/lore.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { landmarkArena } from './landmark-kit.mjs';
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
  assert.deepEqual(BEHAVIOUR_FLAGS, ['--landmarks']);
});
test('long-game budget line', () => {
  assert.match(budgetLine(abCompare(runsOf(Array.from({ length: 9 }, (_, i) => i), 100), runsOf(Array.from({ length: 10 }, (_, i) => i), 100))), /\+1\.0 pts .* within budget\. Empty 9\.0% inside/);
  assert.match(budgetLine(abCompare(runsOf(Array.from({ length: 90 }, (_, i) => i), 1000), runsOf(Array.from({ length: 140 }, (_, i) => i), 1000))), /\+5\.0 pts .* OVER budget/, '50 seeds to 0: more than chance');
  // Same +5 pts on 4 runs a side is within chance: no hard verdict.
  const small = budgetLine(abCompare(runsOf([], 4), runsOf([0], 4)));
  assert.match(small, /within chance, so not a verdict/);
  assert.doesNotMatch(small, /OVER budget/);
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
  assert.equal(v.line.length, 3, 'three deaths since the last win');
  assert.ok(v.gutters.length >= 1);
  assert.deepEqual(veteranChronicle(reg), v, 'the same every time');
  const t = withLoreTotal(v.totals, v);
  for (const c of reg.callings) assert.ok(!c.unlock || (t[c.unlock.stat] || 0) >= c.unlock.n, `${c.id} unlocked`);
  assert.deepEqual(chronicleFor('empty', reg), emptyChronicle());
  // A run from it: the Warden remembers, the flame remembers.
  g.newRun('vet-1', 'wanderer', { chronicle: v });
  assert.ok(g.s.memories.length >= 1, 'flame memories from the line');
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

console.log(`test-measure: ${passed} passed`);
