// Checks for the balance tools, the pace and What's new helpers, and the
// performance changes (which must not change what the game does).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { distanceMap, idx } from '../src/mapgen.js';
import { TUNING, FIXED, applyTune } from '../src/data/tuning.js';
import { DIAL, NOISE } from '../src/lantern.js';
import { TELLS } from '../src/data/tells.js';
import { WATER } from '../src/waterways.js';
import { makeRegistry, botBuild, playRun, wilson, quantile, headline, compareResults, districtOf, report } from './sim.mjs';
import { paceDelay, PACE } from '../src/ui-pace.js';
import { whatsNewLines, shouldShowWhatsNew, WHATS_NEW, WHATS_NEW_ID, WHATS_NEW_SHOWN, hasDawnRoad, DAWN_METHOD } from '../src/ui-whatsnew.js';

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error(`FAIL ${name}\n`, e); process.exitCode = 1; } };

// ---------- tuning ----------
test('tuning gathers the live objects, not copies', () => {
  assert.equal(TUNING.DIAL, DIAL);
  assert.equal(TUNING.NOISE, NOISE);
  assert.equal(TUNING.TELLS, TELLS);
  assert.equal(TUNING.WATER, WATER);
  for (const [k, v] of Object.entries(FIXED)) {
    assert.equal(v.length, 3, k);
    assert.ok(v[0] !== undefined, `${k} has no value (renamed in its module?)`);
    assert.match(v[1], /^src\//, k);
  }
});
test('applyTune changes a field and says what it did', () => {
  const was = DIAL[2].burn;
  assert.equal(applyTune('DIAL.2.burn=1.5'), `DIAL.2.burn: ${was} -> 1.5`);
  assert.equal(DIAL[2].burn, 1.5);
  DIAL[2].burn = was;
  const dmg = TELLS.smash.dmg;
  applyTune('TELLS.smash.dmg=4d8');
  assert.equal(TELLS.smash.dmg, '4d8');
  TELLS.smash.dmg = dmg;
});
test('applyTune refuses plain constants, unknown names and whole tables', () => {
  assert.throws(() => applyTune('WANDER_EVERY=100'), /not tunable/);
  assert.throws(() => applyTune('DIAL.7.burn=1'), /No tunable/);
  assert.throws(() => applyTune('NOPE=1'), /No tunable/);
  assert.throws(() => applyTune('DIAL=1'), /table/);
  assert.throws(() => applyTune('DIAL.2.burn'), /name=value/);
});
test('filter tunes: wanderEvery and oilBurnMult go through filters', () => {
  const reg = makeRegistry(true);
  applyTune('oilBurnMult=2', reg);
  const g = new Game(reg); g.newRun('tune-1', botBuild(reg, 'tune-1', {}));
  const plain = new Game(makeRegistry(true)); plain.newRun('tune-1', botBuild(reg, 'tune-1', {}));
  assert.ok(Math.abs(g.ask('oilBurn', 1) - 2 * plain.ask('oilBurn', 1)) < 1e-9);
  assert.throws(() => applyTune('wanderEvery=100'), /registry/);
});

// ---------- the sim report ----------
test('wilson interval and quantiles', () => {
  const [lo, hi] = wilson(10, 100);
  assert.ok(lo > 0.05 && lo < 0.06 && hi > 0.17 && hi < 0.18, `${lo} ${hi}`);
  assert.deepEqual(wilson(0, 0), [0, 0]);
  assert.equal(wilson(0, 50)[0], 0);
  assert.equal(quantile([5, 1, 3, 2, 4], 0.5), 3);
  assert.equal(quantile([1, 2, 3, 4], 0.25), 1);
  assert.equal(quantile([1, 2, 3, 4], 0.75), 3);
  assert.equal(districtOf(7).id, 'bellwater');
  assert.equal(districtOf(15).id, 'hall');
});
const fake = (over) => ({ seed: 's', won: false, over: true, depth: 4, turn: 1000, level: 3, calling: 'wanderer', deathBy: 'cave rat', district: 'chandlers', oilAtEnd: 10, lampsLit: null, summary: { deepest: 4 }, ...over });
test('headline counts causes, districts, oil-starved deaths and stuck runs', () => {
  const rs = [fake({}), fake({ seed: 't', deathBy: 'deep ogre', district: 'bellwater', oilAtEnd: 0, summary: { deepest: 8 } }), fake({ seed: 'u', won: true, deathBy: null, summary: { deepest: 15 } }), fake({ seed: 'v', over: false, stuck: { kind: 'no progress' } })];
  const H = headline(rs);
  assert.equal(H.runs, 4); assert.equal(H.wins, 1); assert.equal(H.deaths, 2); assert.equal(H.stuck, 1);
  assert.equal(H.oilStarved, 1);
  assert.deepEqual(H.deathsByCause, { 'cave rat': 1, 'deep ogre': 1 });
  assert.deepEqual(H.deathsByDistrict, { chandlers: 1, bellwater: 1 });
  assert.equal(H.deepestMedian, 4);
  assert.equal(H.lampsPerRun, null);
});
test('headline: the deep dry rate (ran dry at depth 9 or deeper, among runs reaching 11), also in --compare', () => {
  const rs = [fake({ deepest: 12, oilOut: true, oilOutDepth: 4, oilOutMax: 10 }), fake({ seed: 't', deepest: 11, oilOut: true, oilOutDepth: 3, oilOutMax: 5 }),
    fake({ seed: 'u', deepest: 15, won: true }), fake({ seed: 'v', oilOut: true, oilOutDepth: 9, oilOutMax: 9, summary: { deepest: 9 } })];
  const H = headline(rs);
  assert.equal(H.deepReached, 3, 'reaching 11: deepest from the run record');
  assert.equal(H.deepDry, 1, 'dry at 3-5 only does not count; one that never reached 11 does not either');
  assert.ok(Math.abs(H.deepDryRate - 1 / 3) < 1e-9);
  assert.equal(headline([fake({ summary: { deepest: 11 }, oilOutMax: 11 })]).deepDry, 1, 'an old record without deepest falls back to the summary');
  assert.match(report(rs.map((r) => ({ ...r, notes: {}, depthTurns: {} }))), /Ran dry at depth 9 or deeper, among runs reaching 11: 1\/3 \(33\.3%\)/);
  const out = compareResults({ headline: H, runs: [] }, { headline: headline(rs.slice(1)), runs: [] });
  assert.match(out, /deepDry\s+1\s+0\s+-1/);
  assert.match(out, /deepDryRate\s+33\.3%\s+0\.0%\s+-33\.3 pts/);
});
test('compare prints the change and the seeds that ended differently', () => {
  const A = { headline: headline([fake({}), fake({ seed: 't' })]), runs: [{ seed: 's', won: false, deepest: 4, deathBy: 'cave rat' }, { seed: 't', won: false, deepest: 4, deathBy: 'cave rat' }] };
  const B = { headline: headline([fake({}), fake({ seed: 't', won: true })]), runs: [{ seed: 's', won: false, deepest: 4, deathBy: 'cave rat' }, { seed: 't', won: true, deepest: 15 }] };
  const out = compareResults(A, B, 'a.json', 'b.json');
  assert.match(out, /winRate\s+0\.0%\s+50\.0%\s+\+50\.0 pts/);
  assert.match(out, /Same seeds, different ending: 1 of 2/);
  assert.match(out, /t: died at 4 to cave rat -> won/);
});

// ---------- pace and What's new ----------
test('pace delays', () => {
  assert.equal(paceDelay('calm', 0, false), PACE.calm);
  assert.equal(paceDelay('brisk', 0, true), PACE.brisk);
  assert.equal(paceDelay('brisk', 100, true), PACE.briskMax);
  assert.ok(paceDelay('brisk', 5, false) > PACE.brisk);
  assert.equal(paceDelay('instant', 3, false), 0);
  assert.equal(paceDelay('instant', 0, true), PACE.brisk);
  assert.equal(paceDelay('instant', 0, false, true), PACE.reduced);
});
test('What\'s new: ten lines, skipping systems this build lacks, once per id, returning players only', () => {
  const lines = whatsNewLines();
  assert.equal(lines.length, WHATS_NEW_SHOWN);
  assert.ok(lines.every((b) => b.title && b.text && !/!/.test(b.title + b.text.replace(/<[^>]+>/g, ''))), 'no exclamation marks');
  assert.equal(new Set(WHATS_NEW.map((b) => b.id)).size, WHATS_NEW.length);
  assert.ok(lines.some((b) => b.id === 'dial'));
  // Group 11's line (access-1): one line for the batch, on the card.
  const access = lines.find((b) => b.id === 'access');
  assert.ok(access, 'the access line is on the card');
  for (const word of ['<kbd>M</kbd>', 'Text size', 'red', 'bubble', 'Tab', 'arrow', '<kbd>D</kbd>', 'offline']) assert.ok(access.text.includes(word), `access mentions ${word}`);
  const fakeList = [{ id: 'a', title: 'A', text: 'a', needs: () => false }, { id: 'b', title: 'B', text: 'b', needs: () => { throw new Error('x'); } }, { id: 'c', title: 'C', text: 'c' }];
  assert.deepEqual(whatsNewLines(fakeList, 8).map((b) => b.id), ['c']);
  assert.equal(shouldShowWhatsNew({}, 0), false);
  assert.equal(shouldShowWhatsNew({}, 3), true);
  assert.equal(shouldShowWhatsNew({ build: { calling: 'wanderer' } }, 0), true);
  assert.equal(shouldShowWhatsNew({ whatsNew: WHATS_NEW_ID }, 9), false);
});
test('What\'s new: the fire line says only what fire does today', () => {
  const fire = WHATS_NEW.find((b) => b.id === 'fire');
  assert.ok(whatsNewLines().some((b) => b.id === 'fire'), 'barrels and braziers are in this build');
  // No tallow hazard across the Chandlers' Ward yet (roadmap group 5).
  assert.ok(!/chandler|ward/i.test(fire.text), fire.text);
  for (const word of ['Shove', 'brazier', 'neighbours', 'floor', 'smoke', 'Spill', '<kbd>p</kbd>', 'tinderstick', 'Lightning']) assert.ok(fire.text.includes(word), `mentions ${word}`);
});
test('What\'s new: the Dawn Road line follows game.takeDawnRoad, and only that name', () => {
  // Group 7 built the road: its entry point is takeDawnRoad, so the line shows.
  assert.equal(DAWN_METHOD, 'takeDawnRoad');
  assert.equal(hasDawnRoad(), true);
  assert.equal(whatsNewLines().some((b) => b.id === 'dawn'), true, 'the Dawn Road line is on the card');
  // Without it, no line, whatever other dawn-ish methods exist (the old regex took any of these).
  const real = Game.prototype.takeDawnRoad;
  delete Game.prototype.takeDawnRoad;
  try {
    assert.equal(hasDawnRoad(), false);
    for (const name of ['carryDawnHome', 'dawnstoneRun', 'roadHome', 'walkHomeward']) {
      const had = Object.prototype.hasOwnProperty.call(Game.prototype, name);
      if (!had) Game.prototype[name] = function () {};
      try { assert.ok(!whatsNewLines().some((b) => b.id === 'dawn'), `${name} alone does not bring in the line`); }
      finally { if (!had) delete Game.prototype[name]; }
    }
  } finally { Game.prototype.takeDawnRoad = real; }
  assert.equal(whatsNewLines().length, WHATS_NEW_SHOWN);
});
test('sim: oil-starved means the lantern was really dry, and lamps come from game.lampsLit()', () => {
  const H = headline([fake({ oilAtEnd: 0.4 }), fake({ seed: 't', oilAtEnd: 0 }), fake({ seed: 'u', lampsLit: 3 }), fake({ seed: 'v', lampsLit: 1 })]);
  assert.equal(H.oilStarved, 1, '0.4 oil left is not dry');
  assert.equal(H.lampsPerRun, 2);
  const reg = makeRegistry(true);
  const had = Object.prototype.hasOwnProperty.call(Game.prototype, 'lampsLit');
  if (!had) Game.prototype.lampsLit = function () { return 7; };
  try {
    const r = playRun(reg, 'lamps-1', { maxTurns: 30 });
    if (!had) assert.equal(r.lampsLit, 7);
    else assert.equal(typeof r.lampsLit, 'number');
    assert.equal(typeof r.oilAtEnd, 'number');
  } finally { if (!had) delete Game.prototype.lampsLit; }
});

// ---------- the performance changes change nothing ----------
test('the cached chase map matches a fresh one, and notices changed tiles', () => {
  const reg = makeRegistry(true);
  const g = new Game(reg); g.newRun('perf-1', botBuild(reg, 'perf-1', {}));
  g.enterLevel(2);
  const lv = g.level, p = g.player;
  const fresh = () => distanceMap(lv, p.x, p.y, g.passable());
  assert.deepEqual(Array.from(g.playerMap), Array.from(fresh()));
  const before = g.playerMap;
  g.afterMove();
  assert.equal(g.playerMap, before, 'unchanged: the same map is reused');
  // Wall off a floor tile next to the player: the map must be rebuilt.
  let wall = null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (lv.tiles[idx(lv, p.x + dx, p.y + dy)] === T.FLOOR) { wall = idx(lv, p.x + dx, p.y + dy); break; }
  if (wall != null) {
    lv.tiles[wall] = T.WALL;
    g.afterMove();
    assert.notEqual(g.playerMap, before);
    assert.equal(g.playerMap[wall], -1);
    assert.deepEqual(Array.from(g.playerMap), Array.from(fresh()));
  }
});
test('with a walking filter in play (canals), the chase map still matches a fresh one', () => {
  const reg = makeRegistry(true);
  let checked = 0;
  for (let k = 0; k < 6 && checked < 2; k++) {
    const g = new Game(reg); g.newRun(`perf-canal-${k}`, botBuild(reg, `perf-canal-${k}`, {}));
    g.enterLevel(7);
    if (!g.level.canals) continue;
    for (const avoid of [false, true]) {
      g.avoidWater = avoid; g.afterMove();
      assert.deepEqual(Array.from(g.playerMap), Array.from(distanceMap(g.level, g.player.x, g.player.y, g.passable())));
    }
    checked++;
  }
  assert.ok(checked > 0, 'found a canal level');
});
test('a splash spares townsfolk', () => {
  const reg = makeRegistry(true);
  const g = new Game(reg); g.newRun('folk-1', botBuild(reg, 'folk-1', {}));
  const folk = g.s.monsters.find((m) => g.mdef(m).townsfolk);
  assert.ok(folk, 'Emberwell has townsfolk');
  const hp = folk.hp;
  g.splash(folk.x, folk.y, 1, (m) => g.damage(m, 5, 'fire', g.player));
  assert.equal(folk.hp, hp);
});

test('MODDING.md: every link in the contents and the lessons list goes to a heading, and the lessons list names the lessons', () => {
  const md = readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8');
  const slug = (h) => h.trim().toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-');
  const heads = new Set([...md.matchAll(/^##+ (.+)$/gm)].map((m) => slug(m[1])));
  const top = md.slice(0, md.indexOf('## Writing a mod'));
  const links = [...top.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(links.length > 40, `${links.length} links`);
  for (const l of links) assert.ok(heads.has(l), `no heading for #${l}`);
  const lessons = md.slice(md.indexOf('## Lessons'), md.indexOf('## Writing a mod'));
  for (const id of ['hints', 'landmarks-draw-a-room-in-ascii', 'the-lore-of-ruin', 'sounds']) assert.ok(lessons.includes(`(#${id})`), id);
  assert.ok(!/as they arrive/.test(lessons), 'no promise of lessons for features not built');
  // And the contents list every section: a new ## heading must be added to it.
  const contents = md.slice(md.indexOf('## Contents'), md.indexOf('## Lessons'));
  for (const [, h] of md.matchAll(/^## (.+)$/gm)) {
    if (h === 'Contents' || h === 'Lessons') continue;
    assert.ok(contents.includes(`(#${slug(h)})`), `the contents list misses "## ${h}"`);
  }
});

console.log(`test-tools: ${passed} passed`);
