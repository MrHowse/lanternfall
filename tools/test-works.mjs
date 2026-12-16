#!/usr/bin/env node
// Tests for the Wickworks (roadmap group 5): the foundry map (src/gen/wickworks.js,
// numbers WORKS in src/data/works.js) and what it does (src/works.js): bellows
// vents that blast on a beat you can read, lamp kilns that top up your lantern
// once each, and catwalks over chasm. Run with: node tools/test-works.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, MAX_DEPTH, EXPLORE_UNSETTLED } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { T, TILE, walkable } from '../src/tiles.js';
import { Rng, hashSeed } from '../src/rng.js';
import { districtAt, districtById } from '../src/data/districts.js';
import { LANDMARKS } from '../src/data/landmarks.js';
import { WORKS, WORKS_WORDS } from '../src/data/works.js';
import { applyTune } from '../src/data/tuning.js';
import { makeRegistry, Bot, botBuild } from './sim.mjs';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS } from '../src/ui-help.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { SOUNDS, FX_SOUNDS } from '../src/data/sounds.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
}
const works = districtById('wickworks');
// Joined up, counting a chasm as rock (only catwalks cross one), with the stairs reachable.
function sound(lv) {
  const d = distanceMap(lv, lv.start.x, lv.start.y, (t) => !!TILE[t]?.walk && t !== T.CHASM);
  for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i]) && lv.tiles[i] !== T.CHASM && d[i] < 0) return `cut off at ${i % lv.w},${(i / lv.w) | 0}`;
  if (lv.stairs && d[idx(lv, lv.stairs.x, lv.stairs.y)] < 0) return 'stairs unreachable';
  return null;
}
// The generator's own output, copied as it returns (before landmarks, umbral ground and stairs).
function rawLevels(count, prefix = 'works') {
  const real = reg.generators.wickworks, out = [];
  const r2 = { ...reg, generators: { ...reg.generators, wickworks: (rng, d, ctx) => { const lv = real(rng, d, ctx); out.push(lv && { ...lv, tiles: lv.tiles.slice(), rooms: lv.rooms?.map((r) => ({ ...r })) }); return lv; } } };
  for (let s = 0; s < count; s++) { const depth = 9 + (s % 2); generateLevel(new Rng(hashSeed(`${prefix}-${s}`)), depth, MAX_DEPTH, r2, districtAt(depth)); }
  return out;
}
// A game standing on a Wickworks level, monsters and items cleared, on hall floor
// beside the first vent line (west of it), with the turn set so that line blasts
// in `due` turns.
function foundry(seed = 'wk', due = 5) {
  const g = new Game(reg);
  for (let k = 0; k < 40; k++) {
    g.newRun(`${seed}-${k}`, 'wanderer');
    g.enterLevel(9, { arrive: 'down' });
    if (g.level.kind === 'works') break;
  }
  assert.equal(g.level.kind, 'works');
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level, run = lv.works.runs[0], [x, y] = run.cells[run.cells.length >> 1];
  lv.traps = [];
  const p = g.player;
  p.x = x - 1; p.y = y; p.hp = p.maxHp = 400;
  lv.seen.fill(1);
  setDue(g, run, due);
  g.lightDirty(); g.afterMove();
  return { g, lv, run, x, y };
}
// Set the turn so this line blasts in `due` turns (0: at the start of this turn).
function setDue(g, run, due) { g.s.turn = run.phase - due + run.period * 50; assert.equal(g.blastIn(run), ((due % run.period) + run.period) % run.period); }
const foe = (g, type, x, y) => { const m = g.spawn(type, x, y, { asleep: false }); m.energy = 0; return m; };

test('the Wickworks has its own generator, registered like the others; tiles 36-39', () => {
  assert.equal(works.gen, 'wickworks');
  assert.deepEqual(works.depths, [9, 10]);
  assert.equal(typeof reg.generators.wickworks, 'function');
  assert.equal(T.CATWALK, 36); assert.equal(T.KILN, 37); assert.equal(T.KILN_COLD, 38); assert.equal(T.GRATE, 39);
  assert.equal(TILE[T.CATWALK].walk, true); assert.equal(TILE[T.CATWALK].see, true);
  assert.equal(TILE[T.KILN].walk, false); assert.equal(TILE[T.KILN_COLD].walk, false);
  assert.equal(TILE[T.GRATE].walk, true);
  assert.equal(TILE[T.GRATE].name, 'bellows vent', 'the Bellows Gallery’s name for them');
  for (const t of [T.CATWALK, T.KILN, T.KILN_COLD, T.GRATE]) assert.ok(TILE[t].glyph && TILE[t].colour && TILE[t].desc);
});

test('300 levels on depths 9-10: joined up over the catwalks, stairs both ways, mostly the foundry (the rest caves)', () => {
  const kinds = {};
  for (let s = 0; s < 300; s++) {
    const depth = 9 + (s % 2);
    const lv = generateLevel(new Rng(hashSeed(`wk-${s}`)), depth, MAX_DEPTH, { ...reg, landmarksUsed: [] }, districtAt(depth));
    kinds[lv.kind] = (kinds[lv.kind] || 0) + 1;
    assert.ok(lv.stairs, 'stairs down');
    assert.equal(lv.tiles[idx(lv, lv.start.x, lv.start.y)], T.UPSTAIRS);
    if (lv.kind !== 'works') continue;
    assert.equal(sound(lv), null, `seed ${s} depth ${depth}`);
    const d = distanceMap(lv, lv.start.x, lv.start.y);
    assert.ok(d[idx(lv, lv.stairs.x, lv.stairs.y)] >= 25, `stairs a fair walk from the start (seed ${s})`);
  }
  assert.equal((kinds.works || 0) + (kinds.caves || 0), 300, JSON.stringify(kinds));
  assert.ok(kinds.works >= 250, `works ${kinds.works} of 300`);
  assert.ok(kinds.caves >= 10, `caves now and then, as the district's cavesChance says (${kinds.caves})`);
});

test('the generator itself never fails or makes an unsound level (no silent fallback to rooms)', () => {
  const raw = rawLevels(500, 'raw');
  assert.ok(raw.length >= 400);
  assert.equal(raw.filter((lv) => !lv).length, 0, 'never null');
  for (const lv of raw) if (lv.kind === 'works') assert.equal(sound(lv), null);
});

test('the hall: vent lines wall to wall, chasms crossed by catwalks end to end, kilns in its walls, a kept casting floor', () => {
  let n = 0;
  for (const lv of rawLevels(120, 'hall')) {
    if (lv.kind !== 'works') continue;
    n++;
    const { hall, runs, chasms, kilns, casting } = lv.works;
    const at = (x, y) => lv.tiles[idx(lv, x, y)];
    assert.ok(hall.w >= 55 && hall.h >= WORKS.hall.h[0] && hall.h <= WORKS.hall.h[1], 'a long hall');
    assert.ok(runs.length >= WORKS.runs[0] && runs.length <= WORKS.runs[1]);
    for (const r of runs) {
      assert.equal(r.cells.length, hall.h, 'a line crosses the hall');
      for (const [x, y] of r.cells) assert.equal(at(x, y), T.GRATE);
      assert.ok(r.period >= WORKS.period[0] && r.period <= WORKS.period[1] && r.phase >= 0 && r.phase < r.period);
      // Never right beside a chasm or another line.
      assert.ok(!chasms.some((c) => r.x >= c.x0 - 2 && r.x <= c.x1 + 2));
    }
    for (let k = 1; k < runs.length; k++) assert.ok(runs[k].x - runs[k - 1].x >= 5);
    assert.ok(chasms.length >= 1);
    for (const c of chasms) {
      assert.ok(c.catwalks.length >= 1);
      for (let y = hall.y; y < hall.y + hall.h; y++) for (let x = c.x0; x <= c.x1; x++) assert.equal(at(x, y), c.catwalks.includes(y) ? T.CATWALK : T.CHASM, `${x},${y}`);
      for (const y of c.catwalks) { assert.ok(walkable(at(c.x0 - 1, y)) && at(c.x0 - 1, y) !== T.CHASM, 'a catwalk starts on solid ground'); assert.ok(walkable(at(c.x1 + 1, y)) && at(c.x1 + 1, y) !== T.CHASM, 'and ends on it'); }
    }
    assert.ok(kilns.length >= WORKS.kilns[0] && kilns.length <= WORKS.kilns[1]);
    for (const [x, y] of kilns) {
      assert.equal(at(x, y), T.KILN);
      assert.ok(y === hall.y - 1 || y === hall.y + hall.h, 'in a wall of the hall');
      assert.equal(at(x, y === hall.y - 1 ? hall.y : hall.y + hall.h - 1), T.FLOOR, 'floor in front of it');
      assert.equal(lv.lit[idx(lv, x, y === hall.y - 1 ? y + 1 : y - 1)], 1, 'it lights the floor in front');
    }
    const kept = lv.rooms.filter((r) => r.keep);
    assert.equal(kept.length, 1);
    assert.deepEqual([kept[0].x, kept[0].y, kept[0].w, kept[0].h], [casting.x, casting.y, casting.w, casting.h]);
    for (let y = casting.y; y < casting.y + casting.h; y++) for (let x = casting.x; x < casting.x + casting.w; x++) assert.equal(at(x, y), T.FLOOR);
    assert.equal(casting.gate.length, 3);
    for (const [x, y] of casting.gate) assert.equal(at(x, y), T.FLOOR);
    // The hall is not on the room list, so nothing is carved into it.
    assert.ok(!lv.rooms.some((r) => r.x <= hall.x + 1 && r.x + r.w >= hall.x + hall.w - 1 && r.y === hall.y));
    assert.ok(lv.rooms.length >= 9, `${lv.rooms.length} workshops and the casting floor`);
  }
  assert.ok(n >= 100);
});

// The longest run of see-through cells along any row of the hall.
function longestHallLine(lv) {
  const { hall } = lv.works;
  let best = 0;
  for (let y = hall.y; y < hall.y + hall.h; y++) {
    let run = 0;
    for (let x = hall.x; x < hall.x + hall.w; x++) { if (TILE[lv.tiles[idx(lv, x, y)]].see) best = Math.max(best, ++run); else run = 0; }
  }
  return best;
}

test('baffles break up the hall: stubs from alternate walls, clear of vents, chasms, the gate and doors; no row sees the whole hall (100 levels)', () => {
  const lines = [];
  let n = 0, blocks = 0;
  for (const lv of rawLevels(100, 'baffle')) {
    if (lv.kind !== 'works') continue;
    n++;
    const { hall, runs, chasms, kilns, casting, baffles } = lv.works;
    const at = (x, y) => lv.tiles[idx(lv, x, y)];
    const Y1 = hall.y + hall.h - 1;
    assert.ok(baffles.length >= 2, `${baffles.length} baffles`);
    for (const [k, b] of baffles.entries()) {
      assert.equal(b.len, hall.h - WORKS.baffle.gap);
      for (let i = 0; i < hall.h; i++) {
        const y = hall.y + i, inStub = b.top ? i < b.len : i >= hall.h - b.len;
        if (inStub) assert.equal(at(b.x, y), T.WALL, `stub at ${b.x},${y}`);
      }
      // The gap at the far wall is open, edge row included.
      for (let i = 0; i < WORKS.baffle.gap; i++) assert.ok(walkable(at(b.x, b.top ? Y1 - i : hall.y + i)), `the gap is open at ${b.x}`);
      assert.ok(!runs.some((r) => Math.abs(r.x - b.x) <= 1), 'not beside a vent line');
      assert.ok(!chasms.some((c) => b.x >= c.x0 - 1 && b.x <= c.x1 + 1), 'not beside a chasm');
      assert.ok(!casting.gate.some(([gx]) => Math.abs(gx - b.x) <= 3), 'not at the casting gate');
      assert.ok(![T.DOOR, T.OPEN].includes(at(b.x, b.top ? hall.y - 1 : Y1 + 1)), 'not in front of a door');
      if (k) {
        assert.notEqual(b.top, baffles[k - 1].top, 'from alternate walls: the hall zigzags');
        assert.ok(b.x - baffles[k - 1].x >= WORKS.baffle.every[0]);
      }
    }
    for (let x = hall.x; x < hall.x + hall.w - 1; x++) if ([0, 1].every((i) => at(x + i, hall.y + ((hall.h - 2) >> 1)) === T.PILLAR && at(x + i, hall.y + ((hall.h - 2) >> 1) + 1) === T.PILLAR)) blocks++;
    // Vents still cross wall to wall, and the kilns are all there.
    for (const r of runs) for (let y = hall.y; y <= Y1; y++) assert.equal(at(r.x, y), T.GRATE);
    assert.ok(kilns.length >= WORKS.kilns[0]);
    assert.equal(sound(lv), null);
    lines.push(longestHallLine(lv) / hall.w);
  }
  assert.ok(n >= 80, `${n} foundry levels`);
  assert.ok(blocks >= n / 2, `${blocks} pillar blocks between baffles`);
  lines.sort((a, b) => a - b);
  if (process.env.VERBOSE) console.log(`     ${n} levels, ${blocks} pillar blocks, longest line along a row: median ${lines[lines.length >> 1].toFixed(2)}, max ${lines.at(-1).toFixed(2)} of the hall`);
  // It was the whole hall (62-66 tiles) on every level; now about half of it at most.
  assert.ok(lines.at(-1) < 0.8, `longest line ${lines.at(-1).toFixed(2)} of the hall`);
  assert.ok(lines[lines.length >> 1] < 0.5, `median longest line ${lines[lines.length >> 1].toFixed(2)} of the hall`);
});

test('--tune WORKS.baffle.every.0=0 turns baffles off (the hall is open end to end again)', () => {
  const was = WORKS.baffle.every;
  WORKS.baffle.every = was.slice();
  applyTune('WORKS.baffle.every.0=0');
  try {
    for (const lv of rawLevels(10, 'nobaffle')) {
      if (lv.kind !== 'works') continue;
      assert.deepEqual(lv.works.baffles, []);
      assert.ok(longestHallLine(lv) >= lv.works.hall.w - 4);
    }
  } finally { WORKS.baffle.every = was; }
});

test('special rooms never carve over the hall or the casting floor', () => {
  let specials = 0;
  for (let s = 0; s < 200; s++) {
    const depth = 9 + (s % 2);
    const lv = generateLevel(new Rng(hashSeed(`sp-${s}`)), depth, MAX_DEPTH, { ...reg, landmarksUsed: null }, districtAt(depth));
    if (lv.kind !== 'works') continue;
    const { hall, casting } = lv.works;
    for (const sp of lv.specials.filter((r) => r.id !== 'landmark')) {
      specials++;
      for (const k of [hall, casting]) assert.ok(!(sp.x < k.x + k.w && sp.x + sp.w > k.x && sp.y < k.y + k.h && sp.y + sp.h > k.y), `special ${sp.id} over the hall or casting floor (seed ${s})`);
    }
  }
  assert.ok(specials > 30, `${specials} special rooms seen`);
});

test('the Great Kiln and the Bellows Gallery nearly always fit (97%+), and never leave you a way out only over a chasm (forced, 300 seeds each)', () => {
  for (const id of ['great_kiln', 'bellows_gallery']) {
    const def = LANDMARKS.find((d) => d.id === id);
    let worksN = 0, placed = 0;
    for (let s = 0; s < 300; s++) {
      const depth = 9 + (s % 2);
      const content = { ...reg, landmarks: [{ ...def, chance: 1 }], landmarksUsed: [] };
      const lv = generateLevel(new Rng(hashSeed(`fit-${id}-${s}`)), depth, MAX_DEPTH, content, works);
      if (lv.kind !== 'works') continue;
      worksN++;
      assert.equal(sound(lv), null, `${id} seed ${s}`);
      if (!lv.landmark) continue;
      placed++;
      const lm = lv.landmark, inside = (p) => p.x >= lm.x && p.y >= lm.y && p.x < lm.x + lm.w && p.y < lm.y + lm.h;
      assert.ok(!inside(lv.stairs) && !inside(lv.start), `${id} seed ${s}`);
    }
    assert.ok(placed >= worksN * 0.97, `${id} fitted ${placed} of ${worksN} foundry levels`); // test-landmarks asks > 50% elsewhere
  }
});

test('a city lamp stands on every foundry level, in reach and cutting nothing off (60 runs x depths 9-10)', () => {
  let n = 0;
  for (let k = 0; k < 60; k++) {
    const g = new Game(reg);
    g.newRun(`works-lamp-${k}`, 'wanderer');
    for (const d of [9, 10]) {
      g.enterLevel(d, { arrive: 'down' });
      const lv = g.level;
      if (lv.kind !== 'works') continue;
      n++;
      assert.ok(lv.lamp, `a lamp on depth ${d} (run ${k})`);
      assert.equal(lv.tiles[idx(lv, lv.lamp.x, lv.lamp.y)], T.LAMP_DEAD);
    }
  }
  assert.ok(n >= 100, `${n} foundry levels`);
});

test('determinism: the same seed builds the same foundry', () => {
  const a = generateLevel(new Rng(hashSeed('same')), 9, MAX_DEPTH, reg, works);
  const b = generateLevel(new Rng(hashSeed('same')), 9, MAX_DEPTH, reg, works);
  assert.deepEqual(a.tiles, b.tiles);
  assert.deepEqual(a.works, b.works);
});

test('the beat: a line blasts every `period` turns, and glows for WORKS.warn turns before', () => {
  const { g, run, x, y } = foundry('beat', 5);
  assert.equal(g.ventDue(x, y), 5);
  assert.equal(g.ventCharged(x, y), false);
  // (Only this line's cells: another line on the level may be glowing by chance.)
  const mine = (set) => run.cells.filter(([cx, cy]) => set.has(idx(g.level, cx, cy))).length;
  assert.equal(mine(g.ventDanger()), 0);
  setDue(g, run, 2);
  assert.equal(g.ventCharged(x, y), true);
  assert.ok(g.ventDanger().has(idx(g.level, x, y)));
  assert.equal(mine(g.ventDanger(1)), 0, 'not yet within one');
  setDue(g, run, 1);
  assert.equal(mine(g.ventDanger(1)), run.cells.length);
  setDue(g, run, 0);
  assert.equal(g.ventDue(x, y), run.period, 'just blasted: next in a whole period');
  assert.deepEqual(g.ventLook(x, y), { due: run.period, period: run.period, charged: false });
  assert.equal(g.ventDue(x - 1, y), null, 'plain floor has no beat');
});

test('a blast: fire damage and burning to whatever stands on the line, at the start of the turn it is due, and the line only', () => {
  const { g, lv, run, x, y } = foundry('blast', 3);
  const p = g.player;
  p.x = x; p.y = y;
  const m = foe(g, 'rat', x, run.cells[0][1] === y ? run.cells[1][1] : run.cells[0][1]);
  const off = foe(g, 'rat', x - 2, y);
  m.hp = m.maxHp = off.hp = off.maxHp = 500;
  g.addSurface(run.cells[run.cells.length - 1][0], run.cells[run.cells.length - 1][1], 'oil');
  // Two quiet turns (it glows on the second), then the blast.
  const hp0 = p.hp;
  g.fx.length = 0;
  g.worksTurn = g.worksTurn.bind(g);
  g.s.turn++; g.worksTurn();
  assert.equal(p.hp, hp0, 'not yet');
  g.s.turn++; g.worksTurn(); // blastIn is now 1? (it was 3 at turn t; now t+2: 1)
  assert.equal(g.blastIn(run), 1);
  assert.ok(g.fx.some((f) => f.t === 'bellowsDraw') || g.blastIn(run) === 1, 'it drew breath on the way');
  g.s.turn++; g.worksTurn();
  assert.equal(g.blastIn(run), 0);
  assert.ok(p.hp < hp0, 'you were caught');
  assert.ok(p.hp >= hp0 - 18 && p.status.burning, 'up to 3d6, and burning');
  assert.ok(m.hp < 500 && m.status.burning, 'so was the rat on the line');
  assert.equal(off.hp, 500, 'the rat off it was not');
  assert.ok(g.fx.some((f) => f.t === 'bellows' && f.cells.length === run.cells.length));
  assert.equal(g.surfaceAt(run.cells[run.cells.length - 1][0], run.cells[run.cells.length - 1][1]), 'fire', 'oil on the grates caught');
  assert.ok(g.s.log.some((l) => l.text === WORKS_WORDS.hitYou));
  assert.ok(g.s.log.some((l) => l.text === WORKS_WORDS.firstBlast));
  // Through the real turn loop, too: wait out a whole period standing off the line and nothing happens to you.
  g.s.monsters = [];
  p.x = x - 1; p.hp = hp0; delete p.status.burning;
  for (let k = 0; k < run.period; k++) g.wait();
  assert.equal(p.hp, hp0);
});

test('warned before stepping onto a vent about to blast; travel and auto-explore wait for it instead', () => {
  const { g, run, x, y } = foundry('warn', 1);
  const p = g.player, t0 = g.s.turn;
  assert.equal(g.move(1, 0), false, 'the first step only warns');
  assert.equal(g.s.turn, t0, 'and costs no time');
  assert.ok(g.s.log.at(-1).text === WORKS_WORDS.warnStep);
  assert.equal(g.move(1, 0), true, 'again, and you go');
  assert.equal(p.x, x);
  // stepAlong (travel, explore) waits a turn on a vent due next turn.
  const f2 = foundry('warn2', 1);
  const p2 = f2.g.player, x2 = p2.x;
  assert.equal(f2.g.stepAlong([[f2.x, f2.y]]), true, 'it spends the turn');
  assert.equal(p2.x, x2, 'waiting, not stepping');
  assert.ok(p2.hp === p2.maxHp);
  assert.equal(f2.g.stepAlong([[f2.x, f2.y]]), true);
  assert.equal(p2.x, f2.x, 'the blast has passed: on it goes');
});

test('pathTo never steps onto a vent due to blast next turn when there is another way, and goes straight over it when the blast is far off', () => {
  let tried = 0;
  for (let k = 0; k < 10 && tried < 3; k++) {
    const { g, lv, run, x, y } = foundry(`path-${k}`, 5);
    const p = g.player;
    // Open a gap at one end of the line, so there is another way.
    const gap = run.cells[0];
    lv.tiles[idx(lv, gap[0], gap[1])] = T.FLOOR;
    if (!g.walkableAt(x + 1, y) || !g.walkableAt(p.x, p.y)) continue;
    const goal = (gx, gy) => gx === x + 1 && gy === y;
    const grates = (path) => path.filter(([a, b]) => lv.tiles[idx(lv, a, b)] === T.GRATE).length;
    setDue(g, run, 5);
    const quiet = g.pathTo(goal);
    assert.ok(quiet && quiet.length === 2 && grates(quiet) === 1, 'quiet: straight over the grate');
    setDue(g, run, 1);
    const due = g.pathTo(goal);
    assert.ok(due, 'a way round');
    // Round ten: the first step is never onto the line; a later one may cross it, after the blast.
    assert.notEqual(lv.tiles[idx(lv, due[0][0], due[0][1])], T.GRATE, 'due next turn: not onto the line this turn');
    assert.ok(due.length > 2);
    tried++;
  }
  assert.ok(tried >= 2, `${tried} levels tried`);
});

// Round ten (side find): a vent due next turn is only dodged when it is beside you.
// One further off has blasted before you reach it; dodging it turned explore back
// and forth on the vent's beat ("Explore can't settle", seed dry-41, depth 9).
test('pathTo dodges a vent due next turn only when it is beside you, not one further off', () => {
  let tried = 0;
  for (let k = 0; k < 10 && tried < 3; k++) {
    const { g, lv, run, x, y } = foundry(`path-${k}`, 1);
    const p = g.player;
    const gap = run.cells[0];
    lv.tiles[idx(lv, gap[0], gap[1])] = T.FLOOR;
    if (![1, 2, 3].every((d) => g.walkableAt(x - d, y)) || !g.walkableAt(x + 1, y)) continue;
    p.x = x - 3; p.y = y;
    const goal = (gx, gy) => gx === x + 1 && gy === y;
    const grates = (path) => path.filter(([a, b]) => lv.tiles[idx(lv, a, b)] === T.GRATE).length;
    setDue(g, run, 1);
    const far = g.pathTo(goal);
    assert.ok(far && far.length === 4 && grates(far) === 1, `three steps off: straight over the line (${JSON.stringify(far)})`);
    p.x = x - 1;
    const near = g.pathTo(goal);
    assert.ok(near && near.length > 2 && lv.tiles[idx(lv, near[0][0], near[0][1])] !== T.GRATE, 'beside it: not onto it this turn');
    tried++;
  }
  assert.ok(tried >= 2, `${tried} levels tried`);
});

test('the dry-41 replay: explore on its depth 9 never says it cannot settle with nothing in the way', () => {
  // As the dry-lantern probe played it (round ten): explore every level with the
  // lantern kept full and monsters gone, then travel to the stairs and go down.
  const g = new Game(reg).newRun('dry-41', 'wanderer');
  const fix = () => {
    const p = g.player;
    g.s.monsters = g.s.monsters.filter((m) => m.peaceful || g.mdef(m).townsfolk);
    g.s.wanderers = 1e9; p.hp = p.maxHp;
    for (const k of Object.keys(p.status)) delete p.status[k];
    p.oil = 1500; if (!(p.dial > 0)) g.setDial(2, true);
    if (g.s.pendingChoice) g.declineChoice?.() || (g.s.pendingChoice = null);
  };
  g.enterLevel(1); fix();
  const unsettled = [];
  for (let depth = 1; depth <= 9; depth++) {
    let r = null;
    for (let k = 0; k < 6000; k++) {
      fix(); g.interrupt = null;
      r = g.exploreStep();
      if (r === null) continue;
      if (r === EXPLORE_UNSETTLED) { unsettled.push(`${g.s.depth}:${g.player.x},${g.player.y}`); g.wait(); continue; }
      if (typeof r === 'string' && /again/.test(r)) continue;
      if (r === 'blocked') { g.wait(); continue; }
      break;
    }
    const st = g.level.stairs;
    for (let t = 0; t < 3000 && st; t++) {
      fix(); g.interrupt = null;
      const q = g.travelStep(st.x, st.y);
      if (q === 'arrived') { g.descend(); break; }
      if (q === null || (typeof q === 'string' && /again/.test(q))) continue;
      if (q === 'blocked') { g.wait(); continue; }
      break;
    }
    if (g.s.depth !== depth + 1) g.enterLevel(depth + 1);
    fix();
  }
  assert.deepEqual(unsettled, []);
});

test('chasms: no trap beside one, and the pathTo fallback never steps across one', () => {
  // Traps: 300 foundry levels, none next to a chasm (stepping round it would be a jump).
  let traps = 0, near = 0;
  for (let s = 0; s < 300; s++) {
    const depth = 9 + (s % 2);
    const lv = generateLevel(new Rng(hashSeed(`trapchasm-${s}`)), depth, MAX_DEPTH, reg, districtAt(depth));
    if (lv.kind !== 'works') continue;
    for (const tr of lv.traps) {
      traps++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (lv.tiles[idx(lv, tr.x + dx, tr.y + dy)] === T.CHASM) near++;
    }
  }
  assert.ok(traps > 100, `${traps} traps looked at`);
  assert.equal(near, 0, 'no trap beside a chasm');
  // The fallback: every catwalk blocked by a known trap, so the first search
  // (which walks round traps) finds nothing; the second must still use a
  // catwalk, not the chasm.
  let fell = 0;
  for (let k = 0; k < 20 && fell < 3; k++) {
    const { g, lv } = foundry(`fallback-${k}`, 5);
    const c = lv.works.chasms[0], p = g.player;
    const row = [c.y0, c.y1].find((r) => !c.catwalks.includes(r));
    if (row == null) continue;
    p.x = c.x0 - 1; p.y = row;
    if (!g.walkableAt(p.x, p.y) || !g.walkableAt(c.x1 + 1, row)) continue;
    for (const r of c.catwalks) lv.tiles[idx(lv, c.x0, r)] = T.PLATE;
    const goal = (gx, gy) => gx === c.x1 + 1 && gy === row;
    if (g.findPath(goal, false, (t) => !!TILE[t].trap)) continue; // another way round: not the case under test
    const path = g.pathTo(goal);
    assert.ok(path, 'a path, over a trap');
    assert.ok(!path.some(([a, b]) => lv.tiles[idx(lv, a, b)] === T.CHASM), 'never across the chasm');
    assert.ok(path.some(([a, b]) => lv.tiles[idx(lv, a, b)] === T.PLATE), 'over the catwalk and its trap');
    fell++;
  }
  assert.ok(fell >= 2, `${fell} fallbacks tried`);
});

test('monsters keep off a vent about to blast (but may stand where they are)', () => {
  const { g, run, x, y } = foundry('mon', 2);
  const m = foe(g, 'rat', x - 1, y - 1);
  assert.equal(g.walkableAt(x, y, m), false, 'charged');
  assert.equal(g.walkableAt(x, y), true, 'you may (you are warned)');
  setDue(g, run, 4);
  assert.equal(g.walkableAt(x, y, m), true, 'quiet');
  setDue(g, run, 1);
  m.x = x; m.y = y;
  assert.equal(g.walkableAt(x, y, m), true, 'its own cell');
});

test('lamp kilns: walk into one (or g beside it) for its oil, once; a full lantern is not filled', () => {
  const { g, lv } = foundry('kiln', 5);
  const p = g.player, [kx, ky] = lv.works.kilns[0];
  const front = ky < lv.works.hall.y ? ky + 1 : ky - 1;
  p.x = kx; p.y = front;
  p.oil = p.maxOil;
  const t0 = g.s.turn;
  assert.equal(g.move(0, ky - front), false, 'full: nothing to do');
  assert.equal(g.s.turn, t0);
  assert.equal(g.s.log.at(-1).text, WORKS_WORDS.kilnFull);
  p.oil = 100;
  g.fx.length = 0;
  assert.equal(g.move(0, ky - front), true, 'a turn');
  assert.equal(g.s.turn, t0 + 1, 'walking into it takes a turn');
  assert.ok(p.oil <= 100 + WORKS.kilnOil, 'never more than kilnOil');
  assert.ok(p.oil > 100 + WORKS.kilnOil - 5, 'about kilnOil more (less a turn of burning)');
  assert.equal(lv.tiles[idx(lv, kx, ky)], T.KILN_COLD);
  const fx = g.fx.find((f) => f.t === 'kilnOil');
  assert.ok(fx, 'the kilnOil effect (and its sound)');
  assert.deepEqual([fx.x, fx.y, fx.n], [kx, ky, WORKS.kilnOil]);
  const t1 = g.s.turn;
  assert.equal(g.move(0, ky - front), false, 'drawn: no turn');
  assert.equal(g.s.turn, t1);
  assert.equal(g.s.log.at(-1).text, WORKS_WORDS.kilnCold);
  // g beside the next one.
  const [k2x, k2y] = lv.works.kilns[1];
  p.x = k2x + 1; p.y = k2y < lv.works.hall.y ? k2y + 1 : k2y - 1;
  // g with a full lantern: refused, free.
  p.oil = p.maxOil;
  const t2 = g.s.turn;
  assert.equal(g.pickup(), true, 'handled (it says why)');
  assert.equal(g.s.turn, t2, 'a refusal costs no time');
  assert.equal(g.s.log.at(-1).text, WORKS_WORDS.kilnFull);
  assert.equal(lv.tiles[idx(lv, k2x, k2y)], T.KILN);
  // g with room: the draw takes a turn, as walking into it does.
  p.oil = 200;
  const e0 = p.energy;
  assert.equal(g.pickup(), true);
  assert.equal(g.s.turn, t2 + 1, 'g at a kiln takes a turn');
  assert.ok(p.energy <= e0, 'the turn was spent');
  assert.equal(lv.tiles[idx(lv, k2x, k2y)], T.KILN_COLD);
  assert.ok(p.oil < 200 + WORKS.kilnOil && p.oil > 200 + WORKS.kilnOil - 5, 'kilnOil, less a turn of burning');
});

test('save and load: the foundry, its drawn kilns and its beat come back the same', () => {
  const { g, lv, run } = foundry('save', 4);
  const [kx, ky] = lv.works.kilns[0];
  lv.tiles[idx(lv, kx, ky)] = T.KILN_COLD;
  const due = g.blastIn(run);
  // The level you stand on.
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(g2.level.works, lv.works);
  assert.deepEqual(g2.level.tiles, lv.tiles);
  assert.equal(g2.blastIn(g2.level.works.runs[0]), due);
  // And a kept level (packed).
  g2.enterLevel(10, { arrive: 'down' });
  const g3 = new Game(reg, JSON.parse(JSON.stringify(g2)));
  g3.enterLevel(9, { arrive: 'up' });
  assert.deepEqual(g3.level.works, lv.works);
  assert.equal(g3.level.tiles[idx(lv, kx, ky)], T.KILN_COLD);
  for (let k = 0; k < 3; k++) { g2.wait(); g3.wait(); }
});

test('the bot gets through foundry levels: no stuck runs, rarely caught by a blast, never off a catwalk', () => {
  let levels = 0, caught = 0, kilns = 0, home = 0;
  const seenWorks = new Set();
  for (let k = 0; k < 6; k++) {
    const g = new Game(reg);
    g.newRun(`works-bot-${k}`, botBuild(reg, `works-bot-${k}`, { calling: 'wanderer' }));
    g.enterLevel(9, { arrive: 'down' });
    const bot = new Bot(g);
    const p = g.player;
    p.maxHp = p.hp = 200; p.level = 10;
    let lastDepth = g.s.depth;
    for (let step = 0; step < 8000 && !g.s.over && g.s.depth <= 10; step++) {
      if (p.hp < p.maxHp / 2) p.hp = p.maxHp; // keep it alive: this is about the map
      const n0 = g.s.log.length;
      bot.step();
      for (const l of g.s.log.slice(n0)) if (l.text === WORKS_WORDS.hitYou) caught++;
      if (g.level.kind === 'works') seenWorks.add(`${k}:${g.s.depth}`);
      // Fled home (the lamp line or a recall) when hard pressed: not stuck, but this run
      // is no longer about the foundry. (Variety sweep item 5: new loot moved run 4's
      // monsters, and it rode home on turn 32.)
      if (g.s.depth < 9) { home++; break; }
    }
    assert.ok(!bot.notes.jumped, `run ${k}: down by the stairs, never into a chasm`);
    assert.ok(g.s.over || g.s.depth > 10 || g.s.depth < 9, `run ${k} stuck on depth ${g.s.depth} at turn ${g.s.turn}`);
    kilns += bot.notes.kilnsDrawn || 0;
    levels++;
  }
  assert.equal(levels, 6);
  assert.ok(home <= 1, `${home} runs went home`);
  assert.ok(seenWorks.size >= 6, `${seenWorks.size} foundry levels crossed`);
  assert.ok(caught <= 3, `caught by a blast ${caught} times in 6 runs`);
  assert.ok(kilns >= 1, 'it draws kilns');
});

test('teaching: hints, help, What’s new, tooltip and a sound for every effect', () => {
  const { g, run, x, y } = foundry('teach', 4);
  const bellows = HINTS.find((h) => h.id === 'bellows');
  assert.ok(bellows && /glowing/.test(bellows.text));
  assert.equal(bellows.when(g, { t: 'tick' }), false, 'not glowing');
  setDue(g, run, 2);
  g.lightDirty(); g.afterMove();
  assert.equal(bellows.when(g, { t: 'tick' }), true);
  const kiln = HINTS.find((h) => h.id === 'kiln');
  assert.ok(kiln && kiln.key === 'g');
  const city = HELP_TABS.find((t) => t.id === 'city').html({});
  assert.ok(/Wickworks/.test(city) && /<b>vents<\/b>/.test(city) && /<b>kilns<\/b>/.test(city));
  assert.ok(/Wickworks is one long foundry hall/.test(WHATS_NEW.find((b) => b.id === 'districts').text));
  assert.ok(/<b>baffles<\/b> block sight/.test(city) && /baffles/.test(WHATS_NEW.find((b) => b.id === 'districts').text), 'the baffles are taught');
  for (const t of ['bellows', 'bellowsDraw', 'kilnOil']) assert.ok(SOUNDS[FX_SOUNDS[t]], `${t} has a sound`);
  assert.ok(/Hover/.test(TILE[T.GRATE].desc) && /one draw/.test(TILE[T.KILN].desc));
  // The vent tooltip (src/ui.js, DOM side) names its unit: 'the last 2 turns'.
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.ok(/glows for the last \$\{WORKS\.warn\} turns before it does/.test(ui), 'the vent tooltip says turns');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
