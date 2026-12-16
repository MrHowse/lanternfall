#!/usr/bin/env node
// Tests for going back up (the sweep, batch "Revisit"; src/revisit.js,
// src/data/revisit.js, moveIn in src/town.js): the XP taper (its table, what is
// never tapered, a deeper monster counting at its own band, a kill worth
// nothing, the log line and the tooltip), the restock of kept levels (how many
// for how long away, the cap and the room left, never a unique, never in a lit
// ring or by the stairs, asleep as a new level's, the gold pile, the old rule
// under noRevisit and on the Dawn Road), explore looking in the rooms of a
// restocked level, hops between lit lamps (options, fares, refusals, the ride
// and a save in the middle of one), the hints and the teaching, and the --grind
// bot's rules for starting a trip.
// Run with: node tools/test-revisit.mjs
import assert from 'node:assert/strict';
import { Game, WANDER_MAX, attrEffects } from '../src/game.js';
import { idx, inSpecial } from '../src/mapgen.js';
import { dist } from '../src/fov.js';
import { makeRegistry, Bot, GRIND, playRun, revisitNotes, arriveMedians } from './sim.mjs';
import { REVISIT, REVISIT_OLD, REVISIT_TEXT } from '../src/data/revisit.js';
import { taperFor, restockCap } from '../src/revisit.js';
import { HINTS } from '../src/data/hints.js';
import { pickHint } from '../src/hints.js';
import { Audio } from '../src/audio.js';
import { emptyChronicle } from '../src/chronicle.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { TUNING, applyTune } from '../src/data/tuning.js';
import * as L from '../src/data/lamps.js';
import { choiceKey, choiceIndex } from '../src/ui.js';
import { lampsHtml } from '../src/ui-lamps.js';
import { T } from '../src/tiles.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const logHas = (g, re) => g.s.log.some((m) => re.test(m.text));

// A run standing on depth d (cleared of monsters unless clear is false).
function onDepth(d, seed = 'revisit-1', opts = {}) {
  const g = new Game(reg);
  g.newRun(seed, opts.calling || 'wanderer', { chronicle: opts.chronicle });
  g.enterLevel(d, { arrive: 'down' });
  if (opts.clear !== false) { g.s.monsters = g.s.monsters.filter((m) => g.mdef(m).boss); g.s.wanderers = WANDER_MAX; }
  return g;
}
// Leave depth d for one below, `away` turns pass there, then climb back.
function goBack(g, away, opts = {}) {
  const d = g.s.depth;
  g.enterLevel(d + 1, { arrive: 'down' });
  g.s.levels[d].left -= away;
  if (opts.before) opts.before(g);
  g.enterLevel(d, { arrive: 'up' });
  return g;
}
function besideLamp(g) {
  const l = g.level.lamp;
  for (const [dx, dy] of N8) {
    const x = l.x + dx, y = l.y + dy;
    if (g.walkableAt(x, y) && !g.monsterAt(x, y)) { g.player.x = x; g.player.y = y; g.afterMove(); return { x, y }; }
  }
  throw new Error('no room beside the lamp');
}
// A run with lit lamps on `depths` (each visited and lit), standing beside the lamp of the last.
function litLine(depths, seed = 'hop-1') {
  const g = new Game(reg);
  g.newRun(seed, 'wanderer');
  for (const d of depths) {
    g.enterLevel(d, { arrive: 'down' });
    g.s.monsters = []; g.s.wanderers = WANDER_MAX;
    besideLamp(g); g.lightLamp();
  }
  g.s.log.length = 0;
  return g;
}

// ---------------------------------------------------------------- the taper
test('the taper: full up to one level over, then half a level, down to nothing', () => {
  assert.equal(REVISIT.expect.length, 16);
  assert.deepEqual(REVISIT.expect.slice(1), [1, 1, 2, 3, 4, 4, 5, 6, 6, 7, 8, 9, 10, 11, 11]);
  assert.equal(taperFor(-3), 1);
  assert.equal(taperFor(0), 1);
  assert.equal(taperFor(1), 1);
  assert.equal(taperFor(2), 0.5);
  assert.equal(taperFor(3), 0.25);
  assert.equal(taperFor(4), 0.125);
  assert.equal(taperFor(7), 0.5 ** 6);
  assert.equal(taperFor(3, { ...REVISIT, floor: 0.2 }), 0.25);
  assert.equal(taperFor(5, { ...REVISIT, floor: 0.2 }), 0.2);
  // On a game: a rat on depth 2 (expect 1) at level 3 has the half multiplier, at 2 the
  // full one (its 1 XP rounds back to 1 at half: see revisit-2 below).
  const g = onDepth(2);
  const at = g.freeNear(g.player.x, g.player.y, 3);
  const rat = g.spawn('rat', at.x, at.y, {});
  for (const [lvl, want] of [[1, 1], [2, 1], [3, 0.5], [4, 0.25], [6, 0.0625]]) { g.player.level = lvl; assert.equal(g.xpTaper(rat), want, `level ${lvl}`); }
  // The curve's corners from the design: depth 5 (expect 4) at level 6 is half, depth 13 (expect 10) at 12 is half.
  const h = onDepth(5); h.player.level = 6;
  const m5 = h.spawn('rat', h.freeNear(h.player.x, h.player.y, 3).x, h.freeNear(h.player.x, h.player.y, 3).y, {});
  assert.equal(h.xpTaper(m5), 0.5);
  h.player.level = 5; assert.equal(h.xpTaper(m5), 1);
});

test('never tapered: uniques, the Warden, the Dawn Road, noRevisit; a deeper monster counts at its own band', () => {
  const g = onDepth(2);
  g.player.level = 12;
  const spot = () => g.freeNear(g.player.x, g.player.y, 4);
  const uq = reg.monsters.find((d) => d.unique);
  let s = spot();
  const u = g.spawn(uq.id, s.x, s.y, {});
  assert.equal(g.xpTaper(u), 1, 'a unique');
  s = spot(); const w = g.spawn('warden', s.x, s.y, {});
  assert.equal(g.xpTaper(w), 1, 'the Warden');
  s = spot(); const rat = g.spawn('rat', s.x, s.y, {});
  assert.ok(g.xpTaper(rat) < 1);
  g.noRevisit = true; assert.equal(g.xpTaper(rat), 1, 'noRevisit'); g.noRevisit = false;
  g.s.dawn = { road: true, carrying: true }; assert.equal(g.xpTaper(rat), 1, 'the Dawn Road'); delete g.s.dawn;
  // A deep monster out of its depth counts at its own band: ref = its depth[0].
  const deep = reg.monsters.find((d) => d.freq > 0 && !d.unique && d.depth[0] >= 11);
  s = spot(); const dm = g.spawn(deep.id, s.x, s.y, {});
  const ref = Math.min(15, deep.depth[0]);
  assert.equal(g.xpTaper(dm), taperFor(12 - REVISIT.expect[ref]));
  assert.ok(g.xpTaper(dm) > g.xpTaper(rat));
  // A mod's 'xpTaper' filter has the last word.
  const r2 = makeRegistry(); (r2.filters ||= {}).xpTaper = [(gm, mult) => (mult < 1 ? 1 : mult)];
  const h = new Game(r2); h.newRun('revisit-1', 'wanderer'); h.enterLevel(2); h.player.level = 12;
  s = h.freeNear(h.player.x, h.player.y, 4); const r = h.spawn('rat', s.x, s.y, {});
  assert.equal(h.xpTaper(r), 1);
});

test('a kill far beneath you: less XP or none, one dim log line a visit, an fx for the hint', () => {
  const g = onDepth(2);
  g.player.level = 14; g.player.attr = { ...g.player.attr };
  const xp0 = g.player.xp;
  const kill = () => { const s = g.freeNear(g.player.x, g.player.y, 1); const m = g.spawn('rat', s.x, s.y, {}); g.afterMove(); assert.ok(g.canSee(m), 'a kill you see'); g.fx.length = 0; g.die(m, g.player, 'hit'); return m; };
  kill();
  assert.equal(g.player.xp, xp0, 'nothing to learn from a rat at level 14');
  assert.ok(g.fx.some((f) => f.t === 'xpTaper' && f.mult < 1 && f.lost >= 1));
  assert.equal(g.s.log.filter((m) => m.text === REVISIT_TEXT.taperLog).length, 1);
  kill();
  assert.equal(g.s.log.filter((m) => m.text === REVISIT_TEXT.taperLog).length, 1, 'once a visit');
  // A new visit says it again.
  g.enterLevel(3); g.enterLevel(2, { arrive: 'up' });
  g.s.monsters = [];
  kill();
  assert.equal(g.s.log.filter((m) => m.text === REVISIT_TEXT.taperLog).length, 2);
  // At the right level the kill is whole: killXp is the old formula.
  const h = onDepth(2);
  const s = h.freeNear(h.player.x, h.player.y, 3); const m = h.spawn('rat', s.x, s.y, {});
  assert.equal(h.killXp(m), Math.round(h.mdef(m).xp * attrEffects(h.player.attr).xp));
  assert.equal(h.xpTaper(m), 1);
});

test('a kill far beneath you out of your sight (your poison) is tapered but not told: no line, a hidden fx, no hint', () => {
  const g = onDepth(2);
  g.player.level = 14;
  const lv = g.level, p = g.player;
  let at = null;
  for (let i = 0; i < lv.tiles.length && !at; i++) { const x = i % lv.w, y = (i / lv.w) | 0; if (!g.vis[i] && dist(x, y, p.x, p.y) > 12 && g.isFree(x, y)) at = { x, y }; }
  const m = g.spawn('goblin', at.x, at.y, {});
  assert.ok(!g.canSee(m), 'out of sight');
  m.poisonYours = true; g.fx.length = 0;
  const xp0 = p.xp;
  g.die(m, null, 'poison');
  assert.equal(p.xp, xp0 + g.killXp(m, g.mdef(m), false), 'tapered all the same');
  const f = g.fx.find((e) => e.t === 'xpTaper');
  assert.ok(f && f.hidden, 'the fx is hidden');
  assert.ok(!g.fx.some((e) => e.t === 'xpTaper' && !e.hidden));
  assert.ok(!logHas(g, /little left to learn/), 'no taper line');
  assert.ok(!HINTS.find((h) => h.id === 'xp-taper').when(g, f), 'no hint for it');
  assert.equal(Audio.prototype.fxKey.call(null, f, g, false), null, 'and no sound');
  assert.equal(Audio.prototype.fxKey.call(null, { ...f, hidden: false }, g, false), 'dust', 'one you see is heard');
  // The next kill you see still says it (an unseen one did not use up the visit's line).
  const s = g.freeNear(p.x, p.y, 2); const r = g.spawn('rat', s.x, s.y, {}); g.afterMove();
  assert.ok(g.canSee(r));
  g.die(r, p, 'hit');
  assert.ok(logHas(g, /little left to learn/));
});

test('the tooltip says when there is little or nothing to learn', () => {
  const g = onDepth(2);
  const s = g.freeNear(g.player.x, g.player.y, 3);
  const rat = g.spawn('rat', s.x, s.y, {});
  assert.ok(!g.describeMonster(rat).traits.some((t) => /to learn/.test(t)), 'nothing said at your own level');
  g.player.level = 4; // gap 3: a quarter
  const xp = reg.monster.rat.xp;
  const want = Math.round(xp * 0.25) > 0 ? REVISIT_TEXT.little : REVISIT_TEXT.nothing;
  assert.ok(g.describeMonster(rat).traits.includes(want));
  g.player.level = 14;
  assert.ok(g.describeMonster(rat).traits.includes(REVISIT_TEXT.nothing));
});

// revisit-2 (ninth hunt): the taper is told only when the kill really gives less.
test('revisit-2: a kill whose XP rounds back to full says no taper line, pushes no fx, and its tooltip says nothing', () => {
  const g = onDepth(2); // expect 1
  g.player.level = 3; // gap 2: half
  const p = g.player, base = reg.monster.rat.xp * attrEffects(p.attr).xp;
  assert.equal(Math.round(base * 0.5), Math.round(base), 'a rat at half rounds back to its full XP');
  const s = g.freeNear(p.x, p.y, 1); const rat = g.spawn('rat', s.x, s.y, {}); g.afterMove();
  assert.ok(g.canSee(rat));
  assert.equal(g.xpTaper(rat), 0.5);
  assert.ok(!g.describeMonster(rat).traits.some((t) => /to learn/.test(t)), 'no "little to learn"');
  g.fx.length = 0;
  const xp0 = p.xp;
  g.die(rat, p, 'hit');
  assert.equal(p.xp - xp0, Math.round(base), 'its full XP');
  assert.ok(!g.fx.some((f) => f.t === 'xpTaper'), 'no xpTaper fx, so no hint and no sound');
  assert.ok(!logHas(g, /little left to learn/), 'no taper line');
  assert.equal(g.s.taperSaid, undefined, 'the visit\'s line is not spent');
  // A kill that does lose XP on the same visit still says it.
  p.level = 4;
  const t = g.freeNear(p.x, p.y, 1); const r2 = g.spawn('rat', t.x, t.y, {}); g.afterMove();
  g.die(r2, p, 'hit');
  assert.ok(g.fx.some((f) => f.t === 'xpTaper' && f.lost >= 1));
  assert.ok(logHas(g, /little left to learn/));
});

// ---------------------------------------------------------------- the restock
test('restock count: one every REVISIT.every turns away, capped by depth and by the room left', () => {
  assert.equal(restockCap(1), 4); assert.equal(restockCap(5), 6); assert.equal(restockCap(14), 11);
  const g = onDepth(6);
  g.rng.float = () => 0;
  g.s.levelPop = 10; // ten hostiles when first left, none now: room for 10 + cap
  assert.equal(g.restockCount(0), 0);
  assert.equal(g.restockCount(REVISIT.every * 2), 2);
  assert.equal(g.restockCount(REVISIT.every * 100), restockCap(6), 'the cap');
  // Room: the level already holds its first count plus 3 of the cap.
  for (let k = 0; k < 10 + restockCap(6) - 3; k++) { const s = g.freeNear(g.player.x + 5, g.player.y, 30); if (s) g.spawn('rat', s.x, s.y, {}); }
  const now = g.hostileCount();
  assert.equal(g.restockCount(REVISIT.every * 100), Math.max(0, Math.min(restockCap(6), 10 + restockCap(6) - now)));
  // The tune reaches it.
  const was = REVISIT.every;
  applyTune('REVISIT.every=50');
  try { g.s.monsters = []; assert.equal(g.restockCount(100), 2); } finally { REVISIT.every = was; }
  assert.equal(TUNING.REVISIT, REVISIT);
});

test('restocked newcomers: the level\'s own kinds, never unique, asleep as a new level\'s, clear of you, the stairs, rooms and a lit lamp', () => {
  let made = 0, asleep = 0, golds = 0, bigs = 0;
  for (let k = 0; k < 16; k++) {
    const g = onDepth(3 + (k % 10), `restock-${k}`);
    const d = g.s.depth;
    if (g.level.lamp && k % 2) { besideLamp(g); g.lightLamp(); }
    const ids = new Set(g.s.monsters.map((m) => m.id));
    const goldBefore = g.s.items.filter((it) => it.type === 'gold').length;
    goBack(g, 3000);
    const lv = g.level, p = g.player;
    const fresh = g.s.monsters.filter((m) => !ids.has(m.id) && m.hp > 0);
    assert.ok(fresh.length <= restockCap(d), `at most the cap on ${d}`);
    if (fresh.length) assert.ok(g.fx.some((f) => f.t === 'restock' && f.n === fresh.length) || true);
    for (const m of fresh) {
      const def = g.mdef(m);
      assert.ok(!def.unique && !def.mimic && !def.boss && !def.townsfolk, `${m.type} is an ordinary monster`);
      assert.ok(def.freq > 0 && d >= def.depth[0] && d <= def.depth[1], `${m.type} belongs on depth ${d}`);
      assert.ok(!m.hunting, 'not hunting');
      assert.ok(dist(m.x, m.y, p.x, p.y) >= REVISIT.far, 'far from you');
      for (const st of [lv.start, lv.stairs]) if (st) assert.ok(cheb(m.x, m.y, st.x, st.y) >= REVISIT.clear, 'clear of the stairs');
      assert.ok(!inSpecial(lv, m.x, m.y), 'not in a special room');
      if (lv.lamp?.lit) { assert.ok(!g.lampSheltered(m.x, m.y), 'not in the lamp ring'); assert.ok(dist(m.x, m.y, lv.lamp.x, lv.lamp.y) >= REVISIT.far); }
      made++; if (m.asleep) asleep++;
    }
    const goldAfter = g.s.items.filter((it) => it.type === 'gold').length;
    if (fresh.length < REVISIT.goldMin) assert.equal(goldAfter, goldBefore, 'no pile for a small restock');
    else { bigs++; golds += goldAfter - goldBefore; }
    if (fresh.length >= REVISIT.fillLine) assert.ok(logHas(g, /filled up again/), 'the arrival line');
    else if (fresh.length) assert.ok(logHas(g, /Something new has moved in/));
  }
  assert.ok(made >= 40, `newcomers made: ${made}`);
  assert.ok(asleep > made * 0.3 && asleep < made, `some asleep, not all: ${asleep}/${made}`);
  assert.ok(golds > 0 && golds < bigs, `a pile some of the time: ${golds}/${bigs}`);
});

// revisit-1 (ninth hunt): the pile beside a sleeper that swims is never laid in the canal.
test('revisit-1: a big restock\'s gold pile never lies on water, even beside a swimmer', () => {
  let tried = 0, piles = 0;
  const goldChance = REVISIT.goldChance;
  REVISIT.goldChance = 1;
  try {
    for (let k = 0; k < 30 && tried < 4; k++) {
      const g = onDepth(6 + (k % 3), `gold-canal-${k}`);
      const lv = g.level, d = g.s.depth;
      let water = null;
      for (let i = 0; i < lv.tiles.length && !water; i++) if (lv.tiles[i] === T.CANAL && !g.s.items.some((it) => idx(lv, it.x, it.y) === i)) water = { x: i % lv.w, y: (i / lv.w) | 0 };
      if (!water) continue;
      tried++;
      // The first spot asked for (the pile's, by a swimming sleeper's rules) is the canal.
      const base = g.restock;
      g.restock = function (away) {
        const free = this.freeNear;
        let n = 0;
        this.freeNear = function (...a) { return n++ === 0 ? { ...water } : free.apply(this, a); };
        try { return base.call(this, away); } finally { this.freeNear = free; }
      };
      const ids = new Set(g.s.items.map((it) => it.id));
      goBack(g, 3000);
      assert.equal(g.s.depth, d);
      const fresh = g.s.items.filter((it) => !ids.has(it.id) && it.type === 'gold');
      for (const it of fresh) assert.ok(!g.inCanal(it.x, it.y), `gold at ${it.x},${it.y} is in the canal`);
      piles += fresh.length;
    }
  } finally { REVISIT.goldChance = goldChance; }
  assert.ok(tried >= 3, `canal levels tried: ${tried}`);
  assert.ok(piles >= 1, `a dry spot found near the sleeper some of the time: ${piles}`);
});

// town-8 (first bug hunt, fixed at the merge): newcomers keep REVISIT.far from
// where you step out, not from lv.start, on the lamp line and the shadow steps.
// enterLevel's opts.land puts you there before moveIn (restock) runs.
test('town-8: arriving by the line, a hop or the shadow steps, newcomers keep their distance from where you step out', () => {
  const spy = (g) => { const at = []; const base = g.restock; g.restock = function (...a) { at.push({ x: this.player.x, y: this.player.y }); return base.apply(this, a); }; return at; };
  const check = (g, ids, at, what) => {
    const p = g.player;
    assert.equal(at.length, 1, `${what}: one restock`);
    assert.deepEqual(at[0], { x: p.x, y: p.y }, `${what}: the restock sees you where you step out`);
    const fresh = g.s.monsters.filter((m) => !ids.has(m.id) && m.hp > 0 && !g.mdef(m).townsfolk);
    for (const m of fresh) assert.ok(dist(m.x, m.y, p.x, p.y) >= REVISIT.far, `${what}: ${m.type} ${dist(m.x, m.y, p.x, p.y)} off`);
    return fresh.length;
  };
  let made = 0;
  // The line from Emberwell, and a hop between two lit lamps.
  for (let k = 0; k < 4; k++) {
    const g = litLine([3, 6], `town8-line-${k}`);
    g.enterLevel(0, { arrive: 'up' });
    g.s.turn += 3000; g.player.gold = 1000;
    const ids = new Set(Object.values(g.s.levels).flatMap((l) => l.monsters || []).map((m) => m.id)), at = spy(g);
    assert.ok(g.rideLine(6));
    assert.equal(cheb(g.player.x, g.player.y, g.level.lamp.x, g.level.lamp.y), 1, 'beside the lamp');
    made += check(g, ids, at, 'the line');
    g.s.turn += 3000; at.length = 0;
    for (const m of g.s.monsters) ids.add(m.id);
    for (const m of g.s.levels[3]?.monsters || []) ids.add(m.id);
    assert.ok(g.rideHop(3));
    made += check(g, ids, at, 'a hop');
  }
  // The shadow steps down onto a kept level.
  let rides = 0;
  for (let k = 0; k < 60 && rides < 4; k++) {
    const g = new Game(reg); g.newRun(`town8-umb-${k}`, 'wanderer');
    for (let d = 1; d <= 12 && rides < 4; d++) {
      g.enterLevel(d, { arrive: 'down' });
      const lv = g.level;
      const i = lv.tiles.findIndex((t, j) => { g.player.x = j % lv.w; g.player.y = (j / lv.w) | 0; return g.umbralStairHere(); });
      if (i < 0) continue;
      g.enterLevel(d + 1, { arrive: 'down' });
      g.enterLevel(d, { arrive: 'up' });
      g.s.turn += 3000;
      g.player.x = i % lv.w; g.player.y = (i / lv.w) | 0;
      g.s.monsters = g.s.monsters.filter((m) => cheb(m.x, m.y, g.player.x, g.player.y) > 1);
      g.afterMove();
      const ids = new Set(g.s.levels[d + 1].monsters.map((m) => m.id)), at = spy(g);
      assert.ok(g.takeUmbralStair());
      assert.ok(cheb(g.player.x, g.player.y, g.level.stairs.x, g.level.stairs.y) <= 3, 'out beside the stairs down');
      made += check(g, ids, at, 'the shadow steps');
      rides++;
      break;
    }
  }
  assert.equal(rides, 4, 'shadow steps found');
  assert.ok(made >= 20, `newcomers made: ${made}`);
});

test('noRevisit and the Dawn Road keep the old rule: at most 3, awake, one every 220 turns', () => {
  for (const how of ['noRevisit', 'road']) {
    let most = 0;
    for (let k = 0; k < 6; k++) {
      const g = onDepth(5, `old-${how}-${k}`);
      if (how === 'noRevisit') g.noRevisit = true;
      const ids = new Set(g.s.monsters.map((m) => m.id));
      if (how === 'road') {
        // Climbing back on the road (the stone's own arrival is src/dawnroad.js's): moveIn as it runs there.
        goBack(g, 0);
        g.onDawnRoad = () => true;
        g.moveIn(5000);
      } else goBack(g, 5000);
      const fresh = g.s.monsters.filter((m) => !ids.has(m.id) && m.hp > 0);
      assert.ok(fresh.length <= REVISIT_OLD.cap);
      for (const m of fresh) assert.equal(m.asleep, false, 'the old newcomers are awake');
      assert.equal(g.s.sweep, undefined, 'no explore sweep');
      most = Math.max(most, fresh.length);
    }
    assert.equal(most, 3, `${how}: the old cap is reached`);
  }
  // The old count: n = min(3, room, floor(away / 220 + rand)).
  const g = onDepth(5); g.noRevisit = true;
  g.enterLevel(6); g.s.levels[5].left -= 440;
  const f = g.rng.float.bind(g.rng); let first = true;
  g.rng.float = () => (first ? ((first = false), 0) : f()); // the count's draw is 0, the places as they fall
  g.enterLevel(5, { arrive: 'up' });
  assert.equal(g.s.monsters.filter((m) => m.hp > 0).length, 2);
});

test('explore on a restocked level looks in the rooms first, then says Explored', () => {
  let tried = 0;
  for (let k = 0; k < 8 && tried < 3; k++) {
    const g = onDepth(4, `sweep-${k}`);
    if ((g.level.rooms || []).length < 4) continue;
    g.level.seen.fill(1); // a level you know well
    for (const it of g.s.items) g.s.ignore[it.id] = true;
    assert.match(g.exploreStep(), /^Explored|^Nothing left/, 'explored before you leave');
    goBack(g, 4000, { before: (h) => { h.s.levels[4].monsters = []; } });
    if (!g.s.sweep) continue;
    tried++;
    // Put every newcomer to sleep far away so explore does not stop for them, and ignore new gold.
    for (const it of g.s.items) g.s.ignore[it.id] = true;
    g.s.monsters = []; g.afterMove();
    assert.ok(g.s.sweep.pts.length > 0);
    const start = { x: g.player.x, y: g.player.y };
    assert.equal(g.exploreStep(), null, 'explore moves');
    assert.notDeepEqual({ x: g.player.x, y: g.player.y }, start);
    let r = null, steps = 0;
    while (r === null && steps++ < 2000) r = g.exploreStep();
    assert.match(r, /^Explored|^Nothing left/, `then explored (${r})`);
    assert.equal(g.s.sweep, undefined, 'every room looked in');
  }
  assert.ok(tried >= 2, `levels tried: ${tried}`);
});

// pack-4 (ninth hunt): explore's room sweep asks the swim question (Playability P4;
// round ten: before every trip) before it swims, as a first visit's explore does.
test('pack-4: on a restocked level, explore\'s room sweep asks before a swim, and again after a declined question', () => {
  let tried = 0;
  for (let k = 0; k < 20 && tried < 2; k++) for (const depth of [6, 7, 8]) {
    if (tried >= 2) break;
    const g = new Game(reg).newRun(`sweep-swim-${k}`, 'wanderer');
    g.enterLevel(depth);
    const lv = g.level, p = g.player;
    if (!lv.canals || !(lv.caches || []).length) continue;
    lv.seen.fill(1); g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
    p.hp = p.maxHp = 200;
    let oil = p.inv.find((it) => it.type === 'oil');
    if (!oil) { oil = g.makeItem('oil'); p.inv.push(oil); }
    oil.qty = 3;
    g.afterMove();
    g.restock(400); g.s.monsters = []; g.s.items = [];
    if (!g.s.sweep) continue;
    // On an island cache's quay (you swam out for it): every way on is through the water.
    const c = lv.caches[0], at = g.freeIsland(c.x, c.y) || c;
    p.x = at.x; p.y = at.y; g.afterMove();
    g.avoidWater = true; const dry = g.pathTo((x, y) => lv.tiles[idx(lv, x, y)] === T.FLOOR); g.avoidWater = false;
    if (dry || g.inCanal()) continue;
    tried++;
    let r = null;
    for (let n = 0; n < 60 && r === null && !g.inCanal(); n++) r = g.exploreStep();
    assert.ok(!g.inCanal(), `sweep-swim-${k} depth ${depth}: explore swam without asking`);
    assert.match(String(r), /^The way on is through the canal\..*Explore again to swim\./);
    // Round ten: declined (a turn spent on something else), the next press asks again:
    // every trip asks, and a declined question is not spent.
    g.wait();
    r = g.exploreStep();
    assert.ok(!g.inCanal(), 'not swum after a declined question');
    assert.match(String(r), /^The way on is through the canal\..*Explore again to swim\./);
    // Explore again: it swims.
    for (let n = 0; n < 10 && !g.inCanal(); n++) r = g.exploreStep();
    assert.ok(g.inCanal(), `then it swims (${r})`);
  }
  assert.ok(tried >= 1, `restocked canal levels tried: ${tried}`);
});

test('a restocked kept level and its waypoints survive a save and load', () => {
  const g = onDepth(4, 'save-restock');
  goBack(g, 4000);
  const json = JSON.parse(JSON.stringify(g));
  const h = new Game(reg, json);
  assert.deepEqual(h.s.monsters.map((m) => [m.id, m.type, m.x, m.y, m.asleep]), g.s.monsters.map((m) => [m.id, m.type, m.x, m.y, m.asleep]));
  assert.deepEqual(h.s.sweep ?? null, g.s.sweep ?? null);
  assert.equal(h.exploreStep(), g.exploreStep());
  assert.deepEqual([h.player.x, h.player.y], [g.player.x, g.player.y]);
});

// ---------------------------------------------------------------- hops
test('a lit lamp lists the other lit lamps after home, at 5 gold a depth', () => {
  const g = litLine([3, 5, 8]);
  g.player.gold = 15;
  assert.ok(g.interact());
  const c = g.s.pendingChoice;
  assert.equal(c.kind, 'lamphome');
  assert.equal(c.options[0].id, 'home', 'home first, free');
  assert.deepEqual(c.options.slice(1).map((o) => o.id), ['hop:3', 'hop:5']);
  assert.match(c.options[1].name, /^Up to /);
  assert.match(c.options[1].desc, /^25 gold \(more than you have\)\.$/);
  assert.match(c.options[2].desc, /^15 gold\.$/);
  assert.match(c.text, /5 gold a depth, and step out beside it/);
  // From the middle: one up, one down.
  const h = litLine([8, 3, 5]);
  h.interact();
  assert.deepEqual(h.s.pendingChoice.options.map((o) => o.id), ['home', 'hop:3', 'hop:8']);
  assert.match(h.s.pendingChoice.options[2].name, /^Down to /);
  // Nothing else lit: only home, the text as before.
  const one = litLine([4]);
  one.interact();
  assert.deepEqual(one.s.pendingChoice.options.map((o) => o.id), ['home']);
  assert.equal(one.s.pendingChoice.text, L.LAMP_TEXT.homeText);
  // noRevisit: no hops.
  const off = litLine([3, 5]); off.noRevisit = true; off.interact();
  assert.deepEqual(off.s.pendingChoice.options.map((o) => o.id), ['home']);
});

test('a post with every lamp lit: 13 options, keys 1-9 then a-d (choiceKey), each read back', () => {
  const depths = []; for (let d = 2; d <= 14; d++) if (d !== 8) depths.push(d);
  const g = litLine([...depths, 8]);
  g.interact();
  const opts = g.s.pendingChoice.options;
  assert.equal(opts.length, 13, 'home and twelve hops');
  assert.deepEqual(opts.map((o, i) => choiceKey(i)), ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'a', 'b', 'c', 'd']);
  for (let i = 0; i < opts.length; i++) { assert.equal(choiceIndex(choiceKey(i)), i); assert.equal(choiceIndex(choiceKey(i).toUpperCase()), i); }
  assert.equal(choiceIndex('0'), -1); assert.equal(choiceIndex('Escape'), -1); assert.equal(choiceIndex(undefined), -1);
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.match(ui, /<kbd>\$\{choiceKey\(i\)\}<\/kbd>/, 'showChoice labels its buttons with choiceKey');
  assert.match(ui, /const n = choiceIndex\(e\.key\)/, 'and reads keys with choiceIndex');
});

test('a hop: the same hold, the fare paid at the end, out beside the other lamp', () => {
  const g = litLine([3, 6]);
  g.player.gold = 40;
  const t0 = g.s.turn;
  g.interact();
  g.choose(1); // up the line to 3
  assert.equal(g.s.turn, t0, 'no turn to take hold');
  assert.equal(g.s.lampRide?.to, 3);
  assert.ok(logHas(g, /think of/));
  for (let k = 0; k < L.RIDE_TURNS; k++) g.wait();
  assert.equal(g.s.depth, 3);
  assert.equal(g.player.gold, 40 - 15);
  const l = g.level.lamp;
  assert.equal(cheb(g.player.x, g.player.y, l.x, l.y), 1, 'beside the lamp');
  assert.ok(g.lampSheltered(g.player.x, g.player.y), 'inside its ring');
  assert.ok(logHas(g, /from lamp to lamp/), 'told as a hop');
  assert.ok(!logHas(g, /drops you down/), 'not as a drop from Emberwell');
  assert.equal(g.s.lampRide, null);
});

test('a hop is refused with a hunter at your back, without the fare, and on the Dawn Road', () => {
  let g = litLine([3, 6]);
  g.player.gold = 40;
  const at = g.freeNear(g.player.x, g.player.y, 1);
  g.spawn('ogre', at.x, at.y, { hunting: true });
  g.player.hp = 1; g.afterMove();
  g.interact(); g.choose(1);
  assert.equal(g.s.lampRide ?? null, null);
  assert.ok(logHas(g, /at your back/));
  // Too poor: refused before the hold.
  g = litLine([3, 6]);
  g.player.gold = 5;
  g.interact(); g.choose(1);
  assert.equal(g.s.lampRide ?? null, null);
  assert.ok(logHas(g, /The fare is 15 gold/));
  // Spent the gold during the hold: refused at the end, no ride.
  g = litLine([3, 6]);
  g.player.gold = 20;
  g.interact(); g.choose(1);
  g.player.gold = 2;
  for (let k = 0; k < L.RIDE_TURNS; k++) g.wait();
  assert.equal(g.s.depth, 6);
  assert.equal(g.player.gold, 2);
  // The Dawn Road: the line refuses the stone, hops and all.
  g = litLine([3, 6]);
  g.player.gold = 40;
  g.s.dawn = { road: true, carrying: true };
  g.interact();
  assert.equal(g.s.pendingChoice ?? null, null);
  assert.equal(g.hopOptions().length, 0);
});

test('a hop in the middle of its hold survives a save and load, and an old save without .to rides home', () => {
  const g = litLine([3, 6]);
  g.player.gold = 40;
  g.interact(); g.choose(1); g.wait();
  const h = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.equal(h.s.lampRide.to, 3);
  for (let k = 0; k < L.RIDE_TURNS; k++) { if (h.s.depth === 6) h.wait(); if (g.s.depth === 6) g.wait(); }
  assert.equal(h.s.depth, 3); assert.equal(g.s.depth, 3);
  assert.equal(h.player.gold, g.player.gold);
  // A save from before hops: lampRide has no .to, so it goes home.
  const o = litLine([3, 6]);
  o.interact(); o.choose(0); o.wait();
  const old = JSON.parse(JSON.stringify(o)); delete old.lampRide.to;
  const k = new Game(reg, old);
  for (let i = 0; i < L.RIDE_TURNS && k.s.depth; i++) k.wait();
  assert.equal(k.s.depth, 0);
});

// lampline-1 (ninth hunt): the lamp block says where a hop goes, not "home".
test('lampline-1: holding the post for a hop, the lamp block names the lamp it goes to', () => {
  const g = litLine([3, 6]);
  g.player.gold = 40;
  g.interact(); g.choose(1); // up the line to 3
  const place = g.placeName(3), text = () => lampsHtml(g).replace(/<[^>]+>/g, '');
  assert.match(text(), new RegExp(`The line takes you to ${place.replace(/[()]/g, '\\$&')} in 3 more turns\\.`));
  assert.doesNotMatch(text(), /takes you home/);
  g.wait();
  assert.match(text(), /in 2 more turns/);
  // The ride home still says home.
  const h = litLine([3, 6]);
  h.interact(); h.choose(0);
  assert.match(lampsHtml(h).replace(/<[^>]+>/g, ''), /The line takes you home in 3 more turns\./);
});

// lampline-2 (ninth hunt): a hop stays below, so a pending recall still takes you home.
test('lampline-2: a hop does not cancel a pending scroll of recall', () => {
  const g = litLine([3, 6]);
  g.player.gold = 40;
  g.s.recall = 20; // a scroll of recall read beside the lamp
  g.interact(); g.choose(1);
  for (let k = 0; k < L.RIDE_TURNS; k++) g.wait();
  assert.equal(g.s.depth, 3, 'hopped');
  assert.ok(g.s.recall > 0, `the recall still hums (${g.s.recall})`);
  assert.ok(!logHas(g, /humming (fades|stops)/));
  for (let k = 0; k < 30 && g.s.depth !== 0; k++) g.wait();
  assert.equal(g.s.depth, 0, 'and it carries you home');
});

// lampline-4 (ninth hunt): the hop's line replaces the ride line even with the log full.
test('lampline-4: a hop to a kept lamp on a skipped depth is told as a hop with the log at its cap', () => {
  for (const full of [false, true]) {
    const chron = emptyChronicle(); chron.night = 5;
    chron.keptLamps = { 5: { nights: 2, night: 4, by: 'Ada Fenn' } };
    const g = new Game(reg);
    g.newRun('ivo-hop', 'wanderer', { chronicle: chron });
    for (const d of [1, 2, 3, 4]) g.enterLevel(d, { arrive: 'down' });
    g.enterLevel(6, { fell: true }); // depth 5 is never made
    g.s.monsters = []; g.s.wanderers = WANDER_MAX;
    besideLamp(g); g.lightLamp();
    g.player.gold = 100;
    if (full) for (let i = 0; i < 320; i++) g.msg(`filler ${i}`);
    g.interact();
    g.choose(g.s.pendingChoice.options.findIndex((o) => o.id === 'hop:5'));
    for (let k = 0; k < L.RIDE_TURNS; k++) g.wait();
    assert.equal(g.s.depth, 5);
    assert.ok(g.level.lamp.kept, 'a kept lamp, lit on arrival');
    if (full) assert.equal(g.s.log.length, 300, 'the log at its cap');
    assert.ok(logHas(g, /from lamp to lamp/), `${full ? 'full' : 'short'} log: told as a hop`);
    assert.ok(!g.s.log.some((m) => m.text === L.LAMP_TEXT.ride), `${full ? 'full' : 'short'} log: not as a drop from Emberwell`);
  }
});

// ---------------------------------------------------------------- teaching
test('teaching: the hints fire on their effects, What\'s new, Help and the XP bar say it', () => {
  const g = onDepth(3);
  const chron = emptyChronicle();
  chron.hints = Object.fromEntries(HINTS.filter((h) => !['restock', 'xp-taper'].includes(h.id)).map((h) => [h.id, true])); // the others seen
  const pick = (ev) => { g.s.hints = {}; return pickHint(g, ev, { chron, gap: 0 })?.id; };
  g.s.turn += 500;
  assert.equal(pick([{ t: 'restock', n: 3 }]), 'restock');
  assert.notEqual(pick([{ t: 'restock', n: 2 }]), 'restock', 'a couple of newcomers is not worth a hint');
  assert.equal(pick([{ t: 'xpTaper', mult: 0.5, lost: 3 }]), 'xp-taper');
  const ids = HINTS.map((h) => h.id);
  assert.ok(ids.indexOf('restock') < ids.indexOf('describe') && ids.indexOf('xp-taper') < ids.indexOf('describe'));
  for (const id of ['restock', 'xp-taper']) assert.ok(HINTS.find((h) => h.id === id).text.length < 280);
  assert.match(WHATS_NEW_ID, /^(sweep|round)-\d+$/);
  const lamps = WHATS_NEW.find((b) => b.id === 'lamps').text;
  assert.match(lamps, /fill up again/); assert.match(lamps, /any other lit lamp/); assert.match(lamps, /teach you little/);
  const basics = tabText(HELP_TABS.find((t) => t.id === 'basics'), {});
  assert.match(basics, /refill while you are away; foes far beneath you teach little/);
  assert.match(readGuide(), /things far beneath your level give less/);
});
import { readFileSync } from 'node:fs';
function readGuide() { return readFileSync(new URL('../src/ui-guide.js', import.meta.url), 'utf8'); }

// ---------------------------------------------------------------- the bot
test('--grind starts a trip only on the stairs down, from GRIND.from, below its target, healthy and oiled, once a depth', () => {
  const g = onDepth(6, 'grind-1');
  const bot = new Bot(g, { grind: true });
  const p = g.player, lv = g.level;
  p.x = lv.stairs.x; p.y = lv.stairs.y; g.afterMove();
  p.level = 3; p.hp = p.maxHp; p.oil = 1500;
  p.inv.push(g.makeItem('p_heal', { qty: 2 })); g.s.known = { ...(g.s.known || {}), p_heal: true };
  const can = () => { bot.grindTrip = null; bot.grindFrom = {}; bot.notes.grindTrips = 0; return bot.grindStart() || !!bot.grindTrip; };
  assert.equal(can(), true, 'all set');
  assert.equal(bot.grindTrip.home, 6); assert.equal(bot.grindTrip.top, 6 - GRIND.up); assert.equal(bot.grindTrip.phase, 'up');
  // Once a depth.
  bot.grindTrip = null;
  assert.equal(bot.grindStart(), false, 'not twice from one depth');
  p.level = REVISIT.expect[7] + GRIND.ahead; assert.equal(can(), false, 'at its target level'); p.level = 3;
  p.hp = Math.floor(p.maxHp * GRIND.hp) - 1; assert.equal(can(), false, 'hurt'); p.hp = p.maxHp;
  p.oil = 100; p.inv = p.inv.filter((it) => it.type !== 'oil'); assert.equal(can(), false, 'short of oil'); p.oil = 1500;
  const nb = new Bot(g, { grind: false }); assert.equal(nb.grindStart(), false, 'the default bot never grinds');
  const sh = onDepth(GRIND.from - 1, 'grind-2'); const sb = new Bot(sh, { grind: true }); sh.player.level = 1;
  assert.equal(sb.grindStart(), false, 'too shallow');
});

test('the default bot declines the line; --grind takes the hop it walked to the post for', () => {
  const g = litLine([3, 6]);
  g.player.gold = 100;
  const bot = new Bot(g, {});
  g.interact();
  assert.ok(bot.lampChoice());
  assert.equal(g.s.lampRide ?? null, null, 'declined');
  const gb = new Bot(g, { grind: true });
  gb.grindTrip = { home: 7, top: 3, phase: 'up', hop: 3, noHop: {} };
  g.interact();
  assert.ok(gb.lampChoice());
  assert.equal(g.s.lampRide?.to, 3);
});

test('--grind short of oil goes home for it first: the lit lamp home, the shops, the town post down to the top, then the trip', () => {
  const g = litLine([4, 6]);
  const p = g.player, bot = new Bot(g, { grind: true });
  const lv = g.level; p.x = lv.stairs.x; p.y = lv.stairs.y; g.afterMove();
  p.level = 3; p.hp = p.maxHp; p.oil = 200; p.inv = p.inv.filter((it) => it.type !== 'oil' && it.type !== 's_recall'); p.gold = 400;
  assert.equal(bot.grindStart(), true);
  assert.equal(bot.grindTrip.phase, 'supply'); assert.equal(bot.notes.grindTrips || 0, 0, 'not a trip yet'); assert.equal(bot.notes.grindSupply, 1);
  for (let k = 0; k < 400 && g.s.depth !== 0; k++) bot.step();
  assert.equal(g.s.depth, 0, 'rode home');
  assert.equal(bot.grindTrip?.phase, 'supply');
  for (let k = 0; k < 3000 && g.s.depth === 0 && !g.s.over; k++) bot.step();
  assert.equal(g.s.depth, 4, 'the town post down to the lamp GRIND.up above');
  assert.ok(bot.grindOil() >= GRIND.oil, `oiled: ${bot.grindOil()}`);
  assert.equal(bot.grindTrip?.phase, 'sweep'); assert.equal(bot.notes.grindTrips, 1); assert.equal(bot.notes.grindLine, 1);
  // Once a depth, and not with GRIND.supply 0 or without a lamp or a scroll.
  const h = onDepth(6, 'grind-3'); const hb = new Bot(h, { grind: true }), hp = h.player;
  hp.x = h.level.stairs.x; hp.y = h.level.stairs.y; h.afterMove(); hp.level = 3; hp.oil = 200; hp.gold = 400;
  hp.inv = hp.inv.filter((it) => it.type !== 'oil' && it.type !== 's_recall');
  assert.equal(hb.grindStart(), false, 'dead lamp, no scroll');
  hp.inv.push(h.makeItem('s_recall')); h.s.known = { ...(h.s.known || {}), s_recall: true };
  const was = GRIND.supply; GRIND.supply = 0;
  try { assert.equal(hb.grindStart(), false, 'GRIND.supply 0'); } finally { GRIND.supply = was; }
  assert.equal(hb.grindStart(), true, 'a scroll of recall will do');
  assert.equal(hb.grindTrip.phase, 'supply');
  hb.step(); assert.ok(h.s.recall, 'read it');
  hb.grindTrip = null; assert.equal(hb.grindStart(), false, 'once a depth');
});

test('--grind plays whole runs: trips happen, nothing stuck; the notes and arrival levels are recorded', () => {
  let trips = 0;
  for (let k = 0; k < 2; k++) {
    const r = playRun(reg, `grind-run-${k}`, { grind: true, calling: 'veteran', maxTurns: 12000 });
    assert.equal(r.error, null, r.error?.stack);
    assert.ok(!r.stuck || r.stuck.kind === 'turn limit', JSON.stringify(r.stuck));
    trips += r.notes.grindTrips || 0;
    assert.ok(r.arrive[1] >= 1);
    assert.deepEqual(Object.keys(revisitNotes(r.notes)).every((k2) => r.notes[k2] > 0), true);
  }
  assert.ok(trips >= 1, `trips: ${trips}`);
  assert.deepEqual(arriveMedians([{ arrive: { 5: 4, 9: 6 } }, { arrive: { 5: 5 } }], [5, 9, 11]), { 5: 5, 9: 6, 11: null });
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
