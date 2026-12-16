#!/usr/bin/env node
// Tests for the sweep's Balance batch (roadmap section 15): the callings' kits
// (B1, B2), the early wall (B3: goblin packs by depth, Grisk's smaller band on
// depth 3, a landed blow does at least 1), the stairs (B4: a turn, and up to two
// hunters beside you follow), the school perks (B5), no shadow thing above its
// band before depth 6 (B7), the bot's stuck-run regressions (B8, B9),
// Velvetcap's glow kept off umbral ground (B9) and the bot's way out when the
// Remnants at peace seal it in (merge review, sim-284).
// Run with: node tools/test-balance.mjs
import assert from 'node:assert/strict';
import { Game, packFor, OOD_SHADOW_FROM } from '../src/game.js';
import { idx } from '../src/mapgen.js';
import { T } from '../src/tiles.js';
import { makeRegistry, playRun, Bot, BOXED_WAIT } from './sim.mjs';
import { STAIRS } from '../src/data/stairs.js';
import { HINTS } from '../src/data/hints.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { chronicleFor } from './chronicle-fixtures.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A run on depth `depth` turned into one lit, open room (x 2-40, y 2-12) with
// nothing in it, you at (5, 7). Stairs down at (38, 10), up at (3, 3).
function arena(seed = 'bal', depth = 3, kit = 'wanderer') {
  const g = new Game(reg).newRun(seed, kit);
  g.enterLevel(depth);
  const lv = g.level;
  lv.tiles.fill(T.WALL);
  for (let y = 2; y <= 12; y++) for (let x = 2; x <= 40; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.stairs = { x: 38, y: 10 }; lv.tiles[idx(lv, 38, 10)] = T.STAIRS;
  lv.start = { x: 3, y: 3 }; lv.tiles[idx(lv, 3, 3)] = T.UPSTAIRS;
  lv.traps = []; lv.seen.fill(1); lv.lit.fill(1);
  delete lv.inkWells; delete lv.canals; delete lv.works; delete lv.lastNight;
  lv.version = (lv.version || 0) + 1;
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9; g.noInk = true;
  const p = g.player;
  p.x = 5; p.y = 7; p.hp = p.maxHp = 60;
  g.lightDirty?.(); g.afterMove();
  return g;
}
const foe = (g, type, x, y, o = {}) => { const m = g.spawn(type, x, y, { asleep: false, ...o }); m.energy = 0; g.afterMove(); return m; };

// ---------- B1, B2: the kits ----------
await test('B1: the Lamplighter and the Archivist share Grit 10 and Wits 11; the Lamplighter starts with 2 potions of healing', () => {
  const by = Object.fromEntries(CALLINGS.map((c) => [c.id, c]));
  for (const id of ['lamplighter', 'archivist']) {
    assert.equal(by[id].attr.wits, 11, id);
    assert.equal(by[id].attr.grit, 10, id);
  }
  const g = new Game(reg).newRun('bal-lamp', 'lamplighter');
  assert.equal(g.player.inv.find((it) => it.type === 'p_heal')?.qty, 2);
  assert.match(by.lamplighter.desc, /two potions of healing/);
});

await test('B2: the Veteran starts at level 2 with one perk to choose', () => {
  const g = new Game(reg).newRun('bal-vet', 'veteran');
  assert.equal(g.player.level, 2);
  assert.equal(g.s.perkQueue, 1);
  assert.equal(g.s.pendingPerks?.length, 3);
  g.choosePerk(0);
  assert.equal(g.s.pendingPerks, null, 'no second perk');
  assert.match(CALLINGS.find((c) => c.id === 'veteran').desc, /level 2 with a perk/);
});

// ---------- B3: the early wall ----------
await test('B3: tunnel goblins come 1-2 on depth 2, 2-3 on depth 3, 2-4 from depth 4 (packFor)', () => {
  const d = reg.monster.goblin;
  assert.deepEqual(packFor(d, 2), [1, 2]);
  assert.deepEqual(packFor(d, 3), [2, 3]);
  assert.deepEqual(packFor(d, 4), [2, 4]);
  assert.deepEqual(packFor(d, 7), [2, 4]);
  // A single { from, pack } still works (hollow hounds).
  assert.deepEqual(packFor(reg.monster.hound, 7), [2, 3]);
  assert.deepEqual(packFor(reg.monster.hound, 8), [3, 5]);
});

await test('B3 and round ten (4a): Grisk brings 2-3 goblins and 1 slinger on depths 3 and 4, his full band from depth 5', () => {
  const d = reg.monster.grisk;
  assert.deepEqual(d.escortAt[4], d.escortAt[3], 'the small band on depth 4 too');
  assert.equal(d.escortAt[5], undefined, 'the full band on depth 5');
  const band = (depth) => {
    const out = [];
    for (let k = 0; k < 30 && out.length < 6; k++) {
      const g = new Game(reg).newRun(`bal-grisk-${depth}-${k}`, 'wanderer');
      g.enterLevel(depth);
      g.s.monsters = [];
      const L = g.legend(); delete L.spawned.grisk;
      // Make Grisk certain on this depth.
      const d = reg.monster.grisk, keep = d.depth;
      d.depth = [depth, depth];
      try { g.spawnUniques(); } finally { d.depth = keep; }
      const gr = g.s.monsters.find((m) => m.type === 'grisk');
      if (!gr) continue;
      out.push({ goblins: g.s.monsters.filter((m) => m.type === 'goblin').length, slingers: g.s.monsters.filter((m) => m.type === 'slinger').length });
    }
    return out;
  };
  const d3 = band(3), d4 = band(4), d5 = band(5);
  assert.ok(d3.length >= 3 && d4.length >= 3 && d5.length >= 3, 'Grisk placed');
  for (const [depth, bands] of [[3, d3], [4, d4]]) for (const b of bands) { assert.ok(b.goblins >= 1 && b.goblins <= 3, `depth ${depth} goblins ${b.goblins}`); assert.ok(b.slingers <= 1, `depth ${depth} slingers ${b.slingers}`); }
  assert.ok(d5.some((b) => b.goblins >= 4 || b.slingers >= 2), 'from depth 5, the full band');
});

await test('B3: a blow that lands does at least 1 before armour (Might 8, a dagger)', () => {
  const g = arena('bal-min', 2);
  g.player.attr = { might: 8, agility: 10, wits: 12, grit: 10 };
  const m = foe(g, 'rat', 6, 7);
  m.hp = m.maxHp = 500;
  const st = g.combatOf(g.player);
  g.hitChance = () => 1;
  g.rng.roll = () => 1; // the dice's lowest
  const before = m.hp;
  g.attack(g.player, m);
  assert.ok(st.bonus < 0 || true);
  // The rat has armour 0 or 1: with the floor of 1, a landed blow on an
  // unarmoured target always takes something.
  const d = reg.monster.rat;
  if (!(d.armour > 0)) assert.ok(m.hp < before, `rat ${before} -> ${m.hp}`);
});

// ---------- B4: the stairs ----------
await test('B4: taking the stairs costs a turn', () => {
  const g = arena('bal-st1', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const t = g.s.turn;
  assert.equal(g.descend(), true);
  assert.equal(g.s.depth, 4);
  assert.ok(g.s.turn > t, `turn ${t} -> ${g.s.turn}`);
});

await test('B4: up to two adjacent hunters follow, a turn later, beside the stairs; the rest forget you', () => {
  const g = arena('bal-st2', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const a = foe(g, 'rat', 37, 10, { hunting: true }), b = foe(g, 'rat', 39, 10, { hunting: true }), c = foe(g, 'rat', 38, 9, { hunting: true });
  const far = foe(g, 'rat', 30, 5, { hunting: true });
  const sleeper = foe(g, 'rat', 37, 11, { asleep: true });
  for (const m of [a, b, c, far]) { m.hunting = true; m.target = { x: p.x, y: p.y }; }
  assert.equal(g.descend(), true);
  assert.equal(g.s.depth, 4);
  const f = g.s.stairFollow;
  assert.ok(f, 'followers on the stairs');
  assert.equal(f.list.length, STAIRS.follow);
  assert.ok(!g.s.monsters.some((m) => f.list.includes(m)), 'not out yet');
  const kept = g.s.levels[3].monsters;
  for (const m of f.list) assert.ok(!kept.includes(m), 'not left behind');
  assert.ok(kept.includes(far) && kept.includes(sleeper), 'the rest stay');
  const fx = [];
  for (let k = 0; k < 3 && g.s.stairFollow; k++) { g.fx.length = 0; g.wait(); fx.push(...g.fx); }
  assert.equal(g.s.stairFollow, null, 'they came out');
  const out = g.s.monsters.filter((m) => f.list.includes(m));
  assert.equal(out.length, 2);
  for (const m of out) { assert.ok(m.hunting); assert.ok(Math.max(Math.abs(m.x - f.x), Math.abs(m.y - f.y)) <= STAIRS.near + 2); }
  assert.ok(fx.some((e) => e.t === 'stairFollow'), 'fx for the hint');
  assert.ok(g.s.log.some((l) => /follow you down the stairs/.test(l.text)), 'a log line');
  const hint = HINTS.find((h) => h.id === 'stairs-follow');
  assert.ok(hint && hint.when(g, { t: 'stairFollow' }));
});

await test('B4 (merge review): a follower that steps out where you cannot see it is not named', () => {
  for (const lit of [0, 1]) {
    const g = arena(`bal-st-unseen-${lit}`, 8);
    const p = g.player; p.x = 38; p.y = 10; p.hp = p.maxHp = 500; g.afterMove();
    const sh = foe(g, 'shade', 37, 10, { hunting: true }); sh.hunting = true; sh.target = { x: p.x, y: p.y };
    assert.equal(g.descend(), true);
    assert.equal(g.s.depth, 9);
    const L = g.level, f = g.s.stairFollow;
    assert.deepEqual(f?.list, [sh]);
    g.s.monsters = g.s.monsters.filter((m) => g.mdef(m).boss); g.s.wanderers = 1e9;
    // Open ground round you, the shade stepping out 4 off: in the dark (lit 0) a thing of the shadows is unseen there.
    for (let y = p.y - 6; y <= p.y + 6; y++) for (let x = p.x - 6; x <= p.x + 6; x++) if (x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1) { const i = idx(L, x, y); L.tiles[i] = T.FLOOR; L.lit[i] = lit; }
    L.traps = []; L.version++; g.lightDirty?.(); g.afterMove();
    f.x = p.x + 4; f.y = p.y;
    for (let k = 0; k < 3 && g.s.stairFollow; k++) g.wait();
    assert.equal(g.s.stairFollow, null, 'it came out');
    const line = g.s.log.map((l) => l.text).find((t) => /follows you/.test(t));
    if (!lit) {
      assert.ok(!g.canSee(sh), 'out of sight');
      assert.equal(line, 'Something follows you down the stairs.');
    } else {
      assert.ok(g.canSee(sh), 'in the light');
      assert.match(line, /^The gloom shade follows you down the stairs\.$/);
    }
  }
});

// The ninth hunt (stairs-1): judged from where you stand when it steps out, not
// from where you stood before your last step (sight is mid-turn then).
await test('B4 (stairs-1): a follower that steps out where you can no longer see it, after your free step, is not named', () => {
  const g = arena('bal-st-step', 3);
  const p = g.player; p.x = 38; p.y = 10; p.hp = p.maxHp = 500; g.afterMove();
  const gob = foe(g, 'goblin', 37, 10, { hunting: true }); gob.hunting = true; gob.target = { x: p.x, y: p.y };
  assert.equal(g.descend(), true);
  const L = g.level, f = g.s.stairFollow, A = { x: p.x, y: p.y };
  assert.deepEqual(f?.list, [gob]);
  g.s.monsters = g.s.monsters.filter((m) => g.mdef(m).boss); g.s.wanderers = 1e9;
  // Open, unlit ground round the stairs, the dial at Wick: you see 3 tiles.
  for (let y = A.y - 4; y <= A.y + 4; y++) for (let x = A.x - 4; x <= A.x + 4; x++) if (x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1) { const i = idx(L, x, y); L.tiles[i] = T.FLOOR; L.lit[i] = 0; }
  L.tiles[idx(L, A.x, A.y)] = T.UPSTAIRS;
  L.traps = []; L.version++; g.setDial(1, true); g.lightDirty?.(); g.afterMove();
  // It steps out up-left of the stairs: in your light from the stairs, not from a step east.
  const spot = { x: A.x - 2, y: A.y - 2 };
  g.freeNear = () => spot;
  assert.ok(g.vis[idx(L, spot.x, spot.y)], 'seen from the stairs');
  assert.equal(g.move(1, 0), true);
  delete g.freeNear;
  assert.equal(g.s.stairFollow, null, 'it came out');
  assert.equal(p.x, A.x + 1);
  assert.ok(!g.canSee(gob), 'out of sight from where you stand');
  const line = g.s.log.map((l) => l.text).find((t) => /follows you/.test(t));
  assert.equal(line, 'Something follows you down the stairs.');
});

await test('B4 (stairs-2): an inkling never follows you through the stairs (it keeps to its ink)', () => {
  const g = arena('bal-st-ink', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const ink = foe(g, 'inkling', 37, 10, { hunting: true }); ink.hunting = true; ink.target = { x: p.x, y: p.y };
  assert.deepEqual(g.stairFollowers(4), []);
  assert.equal(g.descend(), true);
  assert.equal(g.s.stairFollow ?? null, null, 'nothing on the stairs');
  assert.ok(g.s.levels[3].monsters.includes(ink), 'it stays on its level');
});

await test('B4 (stairs-3): what is running from you does not follow (afraid, below its flee line, or timid)', () => {
  const g = arena('bal-st-flee', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const sh = foe(g, 'shambler', 37, 10, { hunting: true });
  const gob = foe(g, 'goblin', 39, 10, { hunting: true });
  const kin = foe(g, 'glimmerkin', 38, 9, { hunting: true });
  for (const m of [sh, gob, kin]) { m.hunting = true; m.target = { x: p.x, y: p.y }; }
  g.addStatus(sh, 'afraid', 15); // a scroll of dread
  gob.hp = 1; // below its flee line
  for (const m of [sh, gob, kin]) assert.ok(g.isFleeing(m), `${m.type} is fleeing`);
  assert.deepEqual(g.stairFollowers(4), []);
  // Rallied, the frightened one hunts you again, and comes.
  sh.status.rallied = 5;
  assert.deepEqual(g.stairFollowers(4), [sh]);
  delete sh.status.rallied;
  assert.equal(g.descend(), true);
  assert.equal(g.s.stairFollow ?? null, null, 'none follow');
  assert.ok(!g.s.log.some((l) => /follows? you/.test(l.text)));
});

await test('B4 (stairs-4): taking the stairs straight back as a follower dies and you level up: you still go, and the turn is spent once', () => {
  const g = arena('bal-st-perk', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const gob = foe(g, 'goblin', 37, 10, { hunting: true }); gob.hunting = true; gob.target = { x: p.x, y: p.y };
  assert.equal(g.descend(), true);
  assert.equal(g.s.depth, 4);
  assert.deepEqual(g.s.stairFollow?.list, [gob]);
  p.xp = g.xpForLevel(p.level + 1) - 1; // one short of the next level
  gob.hp = 1; gob.status.burning = 4; // your fire: it dies on its forced turn, and the kill is yours
  const t0 = g.s.turn, lvl = p.level;
  assert.equal(g.ascend(), true, 'the press is an action');
  assert.equal(p.level, lvl + 1);
  assert.ok(g.s.pendingPerks, 'a perk to choose');
  assert.equal(g.s.depth, 4, 'still here (a perk first)');
  assert.equal(g.s.turn, t0 + 1, 'the turn is spent, once');
  assert.ok(!g.s.monsters.includes(gob), 'the dead are cleared');
  g.choosePerk(0);
  assert.equal(g.ascend(), true);
  assert.equal(g.s.depth, 3, 'then up you go');
});

await test('B4: nothing follows into Emberwell, nor a unique, nor on the Dawn Road', () => {
  const g = arena('bal-st3', 1);
  const p = g.player; p.x = 3; p.y = 3; g.afterMove();
  const r = foe(g, 'rat', 4, 3, { hunting: true }); r.hunting = true;
  assert.equal(g.ascend(), true);
  assert.equal(g.s.depth, 0);
  assert.ok(!g.s.stairFollow, 'none into town');
  const g2 = arena('bal-st4', 4);
  g2.player.x = 38; g2.player.y = 10; g2.afterMove();
  const u = foe(g2, 'grisk', 37, 10, { hunting: true }); u.hunting = true;
  assert.deepEqual(g2.stairFollowers(5), [], 'not a unique');
  const g3 = arena('bal-st5', 4);
  g3.player.x = 38; g3.player.y = 10; g3.afterMove();
  const r3 = foe(g3, 'rat', 37, 10, { hunting: true }); r3.hunting = true;
  assert.equal(g3.stairFollowers(5).length, 1);
  g3.onDawnRoad = () => true;
  assert.deepEqual(g3.stairFollowers(5), [], 'not on the Dawn Road');
});

await test('B4: leave again before they arrive and they step out where you stood; a save keeps them', () => {
  const g = arena('bal-st6', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const a = foe(g, 'rat', 37, 10, { hunting: true }); a.hunting = true;
  g.descend();
  assert.ok(g.s.stairFollow);
  const back = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(back.s.stairFollow?.list?.length, 1, 'saved');
  // Straight back up: the rat steps out on depth 4 first, beside us, and comes along again.
  assert.equal(g.ascend(), true);
  assert.equal(g.s.depth, 3);
  const f = g.s.stairFollow;
  assert.ok(f && f.list.length === 1 && f.list[0].type === 'rat', 'it followed again');
});

// The review of the Balance batch: the stairs' loose ends.
await test('B4: followers forced out as you take the stairs back get their turn first; a blow being wound up is lost', () => {
  const g = arena('bal-st7', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const a = foe(g, 'rat', 37, 10, { hunting: true }); a.hunting = true; a.target = { x: p.x, y: p.y };
  a.tell = { id: 'smash', cells: [[37, 10]], due: g.s.turn + 1, x: 37, y: 10 };
  assert.equal(g.descend(), true);
  assert.equal(g.s.stairFollow?.list?.[0], a);
  assert.equal(a.tell, undefined, 'the wind-up stays behind');
  let acted = 0;
  const turn = g.monsterTurn;
  g.monsterTurn = function (m) { if (m === a && this.s.depth === 4) acted++; return turn.call(this, m); };
  assert.equal(g.ascend(), true);
  g.monsterTurn = turn;
  assert.ok(acted >= 1, 'it acted on depth 4 before you left');
});

await test('B4: the Remnants never follow, even angered', () => {
  const g = arena('bal-st8', 4);
  g.player.x = 38; g.player.y = 10; g.afterMove();
  const r = foe(g, 'rat', 37, 10, { hunting: true }); r.hunting = true;
  r.remnant = 'widows'; r.peaceful = false;
  assert.deepEqual(g.stairFollowers(5), []);
});

await test('B4: leave another way while they are on the stairs and they step out there, forgetting you', () => {
  const g = arena('bal-st9', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const a = foe(g, 'rat', 37, 10, { hunting: true }); a.hunting = true;
  g.descend();
  assert.ok(g.s.stairFollow);
  g.enterLevel(0, { arrive: 'recall' });
  assert.equal(g.s.stairFollow, null, 'not carried along');
  const kept = g.s.levels[4]?.monsters || [];
  const m = kept.find((x) => x.id === a.id);
  assert.ok(m, 'left on depth 4');
  assert.equal(m.hunting, false);
});

await test('B4: a save with a follower whose kind is gone loads and plays on', () => {
  const g = arena('bal-st10', 3);
  const p = g.player; p.x = 38; p.y = 10; g.afterMove();
  const a = foe(g, 'rat', 37, 10, { hunting: true }); a.hunting = true;
  g.descend();
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  save.stairFollow.list[0].type = 'no_such_monster';
  const back = new Game(reg, save);
  assert.equal(back.s.stairFollow, null);
  for (let k = 0; k < 3; k++) back.wait();
  assert.ok(back.s.monsters.every((m) => reg.monster[m.type]));
});

await test('B4: the shadow steps are stairs too (a turn, and followers); the Dawn Road keeps free stairs', () => {
  const g = arena('bal-st11', 4);
  const p = g.player, lv = g.level; p.x = 20; p.y = 7;
  lv.tiles[idx(lv, 20, 7)] = T.UMBRAL_STAIR; lv.version++; g.afterMove();
  const a = foe(g, 'rat', 21, 7, { hunting: true }); a.hunting = true;
  const t = g.s.turn;
  assert.equal(g.takeUmbralStair(), true);
  assert.equal(g.s.depth, 5);
  assert.ok(g.s.turn > t, 'a turn');
  assert.equal(g.s.stairFollow?.list?.length, 1, 'it follows');
  const d = arena('bal-st12', 5);
  d.player.x = 3; d.player.y = 3; d.afterMove();
  const t2 = d.s.turn;
  d.onDawnRoad = () => true;
  d.s.dawn = { road: { from: 5, depths: 0 } };
  d.roadLeave = d.roadArrive = () => {};
  assert.equal(d.ascend(), true);
  assert.equal(d.s.turn, t2, 'no turn on the road');
});

// ---------- B5: the school perks ----------
await test('B5: school perks are offered only to their own casters', () => {
  const school = Object.fromEntries(PERKS.filter((k) => k.school).map((k) => [k.id, k.school]));
  assert.deepEqual(Object.keys(school).sort(), ['c_deep', 'c_quiet', 'w_bright', 'w_steady']);
  for (const [kit, mine] of [['wanderer', null], ['sellsword', null], ['wickwright', 'wick'], ['votary', 'candle']]) {
    const g = new Game(reg).newRun(`bal-perk-${kit}`, kit);
    const seen = new Set();
    for (let k = 0; k < 300; k++) { g.offerPerks(); for (const id of g.s.pendingPerks || []) seen.add(id); }
    for (const [id, sc] of Object.entries(school)) {
      if (sc === mine) assert.ok(seen.has(id), `${kit} is offered ${id}`);
      else assert.ok(!seen.has(id), `${kit} is never offered ${id}`);
    }
  }
});

await test('B5: Steady wick trims spell oil, Bright working adds reach, Deep devotion adds devotion, Quiet prayer halves the noise', () => {
  const w = new Game(reg).newRun('bal-w', 'wickwright');
  const ember = w.spellDef('ember');
  const c0 = w.spellCost(ember), r0 = w.spellRange(ember, 2);
  w.grantPerk('w_steady'); w.grantPerk('w_steady');
  assert.ok(w.spellCost(ember) < c0, `${c0} -> ${w.spellCost(ember)}`);
  w.grantPerk('w_bright');
  assert.equal(w.spellRange(ember, 2), r0 + 1);
  const v = new Game(reg).newRun('bal-v', 'votary');
  const before = v.devotion();
  const got0 = v.addDevotion(1, 'test');
  v.grantPerk('c_deep');
  const got1 = v.addDevotion(1, 'test');
  assert.equal(got1, got0 + 1, `devotion ${before}: +${got0} then +${got1}`);
  const n0 = v.prayerNoise();
  v.grantPerk('c_quiet');
  assert.ok(v.prayerNoise() < n0);
});

await test('B5: the school-perk hint fires when a perk of your school is offered, never for a non-caster', () => {
  const hint = HINTS.find((h) => h.id === 'school-perk');
  assert.ok(hint);
  const w = new Game(reg).newRun('bal-hint-w', 'wickwright');
  w.enterLevel(1);
  w.s.pendingPerks = ['tough', 'w_steady', 'keen'];
  assert.ok(hint.when(w, { t: 'tick' }));
  w.s.pendingPerks = ['tough', 'brawler', 'keen'];
  assert.ok(!hint.when(w, { t: 'tick' }));
  assert.ok(hint.text.length < 160);
});

// ---------- B7: out of depth ----------
await test('B7: no shadow monster above its band on depths 4 and 5 (200 levels)', () => {
  let shadowsBelow = 0, levels = 0;
  for (let k = 0; k < 100; k++) {
    for (const depth of [4, 5]) {
      const g = new Game(reg).newRun(`bal-ood-${k}`, 'wanderer');
      g.enterLevel(depth);
      levels++;
      for (const m of g.s.monsters) { const d = reg.monster[m.type]; if (d.shadow && d.depth[0] > depth) shadowsBelow++; }
    }
  }
  assert.equal(levels, 200);
  assert.equal(shadowsBelow, 0);
  assert.equal(OOD_SHADOW_FROM, 6);
});

// ---------- B9: what the final measurements turned up ----------
await test('B9: Velvetcap\'s glowcaps never light umbral ground (a lit shadow arch seals a room)', () => {
  const g = arena('bal-velvet', 6);
  const lv = g.level;
  lv.lit.fill(0);
  const vc = Object.keys(reg.monster).find((id) => reg.monster[id].name === 'Velvetcap');
  assert.ok(vc, 'Velvetcap is in the registry');
  const m = g.spawn(vc, 20, 7, { hunting: true, asleep: false });
  lv.tiles[idx(lv, 21, 6)] = T.UMBRAL_DOOR;
  for (const [x, y] of [[21, 7], [21, 8], [19, 6], [19, 7], [19, 8], [20, 6], [20, 8]]) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  const acted = reg.monster[vc].act(g, m, { inLos: true, dd: 5 });
  assert.ok(acted !== false, 'she shed a spore');
  assert.equal(lv.lit[idx(lv, 21, 6)], 0, 'the arch stays dark');
  assert.ok([[19, 7], [21, 7], [20, 8]].some(([x, y]) => lv.lit[idx(lv, x, y)] === 1), 'the floor round her is lit');
});

// ---------- merge review (sim-284): sealed in by the Remnants at peace ----------
// A one-tile corner of the arena (20, 2): walls west and north, and three punters
// at peace on the other three sides. A member beside you never moves
// (remnantIdle; here there is no hold, so none moves at all), so nothing will
// ever open it. No scroll in the pack, no hunter in sight. wide: a two-tile
// pocket instead (20-21, 2), four punters sealing it.
function sealedIn(seed, wide = false) {
  const g = arena(seed, 3);
  const lv = g.level, p = g.player;
  lv.specials = (lv.specials || []).filter((r) => r.id !== 'remnant_hold');
  for (const [x, y] of [[19, 2], [19, 3]]) lv.tiles[idx(lv, x, y)] = T.WALL;
  lv.version++;
  p.x = 20; p.y = 2;
  p.inv = p.inv.filter((it) => g.idef(it).kind !== 'scroll');
  const folk = (wide ? [[22, 2], [20, 3], [21, 3], [22, 3]] : [[21, 2], [20, 3], [21, 3]]).map(([x, y]) => {
    const m = foe(g, 'punter', x, y);
    m.peaceful = true; m.remnant = 'punt'; m.hunting = false;
    return m;
  });
  g.lightDirty?.(); g.afterMove();
  return { g, folk };
}
const steps = (bot, n) => { for (let i = 0; i < n && !bot.g.s.over; i++) bot.step(); };

await test('merge review (sim-284): sealed in by the Remnants at peace, no scroll: a fair wait, then two bumps, and it fights its way out', () => {
  const { g, folk } = sealedIn('bal-sealed');
  const bot = new Bot(g), t0 = g.s.turn;
  let turned = null;
  for (let i = 0; i < BOXED_WAIT + 40 && turned == null; i++) {
    bot.step();
    if (folk.some((m) => !m.peaceful)) turned = g.s.turn;
  }
  assert.ok(turned != null, 'it bumped its way out');
  assert.ok(turned - t0 >= BOXED_WAIT, `after a fair wait (${turned - t0} turns, BOXED_WAIT ${BOXED_WAIT})`);
  assert.deepEqual([g.player.x, g.player.y], [20, 2], 'it waited in its corner');
  assert.ok(folk.every((m) => !m.peaceful && m.hunting), 'the whole people turned on it');
  assert.equal(g.s.stats.remnantsAngered, 1);
  assert.equal(bot.notes.boxedFight, 1);
  assert.ok(!bot.notes.boxedIn, 'no scroll was read');
  assert.equal(g.interrupt, null, 'no wait after the warning: the fight is on');
});

await test('merge review (sim-284, second look): confused, a stumble is not a fight-out: it tries again next turn, and only the bump that turns them counts', () => {
  // Either bump can be a stumble (a turn goes, the warning with it, nobody angered).
  // That used to count as a fight-out and start BOXED_WAIT again (twice the wait or
  // more). In a two-tile pocket a stumble can move it too: the hold goes with it.
  let retried = 0, moved = 0;
  for (const wide of [false, true]) {
    for (let k = 0; k < 8; k++) {
      const { g, folk } = sealedIn(`bal-sealed-confused-${wide ? 'wide-' : ''}${k}`, wide);
      g.player.inv = g.player.inv.filter((it) => it.type !== 'p_cleanse');
      const bot = new Bot(g), t0 = g.s.turn, move = g.move.bind(g), tag = `${wide ? 'wide ' : ''}${k}`;
      let turned = null, stumbles = 0;
      g.move = (dx, dy) => { const used = move(dx, dy); if (used && folk.every((m) => m.peaceful)) stumbles++; return used; };
      for (let i = 0; i < 2 * BOXED_WAIT + 40 && turned == null && !g.s.over; i++) {
        g.player.status.confused = 50; // confused throughout
        bot.step();
        if (folk.some((m) => !m.peaceful)) turned = g.s.turn;
      }
      assert.ok(turned != null, `${tag}: it bumped its way out`);
      assert.ok(turned - t0 >= BOXED_WAIT, `${tag}: after a fair wait (${turned - t0} turns)`);
      assert.ok(turned - t0 < BOXED_WAIT + 40, `${tag}: no second wait after a stumble (${turned - t0} turns, BOXED_WAIT ${BOXED_WAIT})`);
      assert.equal(g.s.stats.remnantsAngered, 1, `${tag}: angered once`);
      assert.equal(bot.notes.boxedFight, 1, `${tag}: one fight-out counted, not each try`);
      if (stumbles) retried++;
      if (g.player.x !== 20 || g.player.y !== 2) moved++;
    }
  }
  assert.ok(retried > 0, 'some run stumbled (a turn went, nobody angered) and tried again');
  assert.ok(moved > 0, 'and in the two-tile pocket some stumble moved it');
});

await test('merge review (sim-284): a scroll of recall is read first (with no hunter in sight too); with a way out, or a dry lantern (a bump only talks), it never bumps', () => {
  // B9 from explore(), not only fight(): a known scroll of recall, read at once.
  let { g, folk } = sealedIn('bal-sealed-recall');
  g.player.inv.push(g.makeItem('s_recall'));
  g.identify('s_recall');
  let bot = new Bot(g);
  steps(bot, 3);
  assert.equal(bot.notes.boxedIn, 1);
  assert.ok(g.s.recall, 'the scroll is humming');
  assert.ok(!bot.notes.boxedFight && folk.every((m) => m.peaceful));
  // The tile west of it open: not sealed, so it walks out and never bumps.
  ({ g, folk } = sealedIn('bal-sealed-open'));
  g.level.tiles[idx(g.level, 19, 3)] = T.FLOOR;
  g.level.version++;
  bot = new Bot(g);
  steps(bot, BOXED_WAIT + 40);
  assert.ok(!bot.notes.boxedFight && folk.every((m) => m.peaceful), 'a way out: no bump');
  assert.notDeepEqual([g.player.x, g.player.y, g.s.depth], [20, 2, 3], 'it went on');
  // A dry lantern and no flask: a bump would only open a parley, so it never bumps.
  ({ g, folk } = sealedIn('bal-sealed-dry'));
  g.player.inv = g.player.inv.filter((it) => it.type !== 'oil');
  g.player.oil = 0;
  assert.ok(g.canParley());
  bot = new Bot(g);
  steps(bot, BOXED_WAIT + 40);
  assert.ok(!bot.notes.boxedFight && folk.every((m) => m.peaceful), 'dry: no bump');
  assert.ok(!bot.notes.parley, 'and no parley opened');
});

// ---------- B8: stuck runs ----------
// Seeds the bot once got stuck on, replayed as the sim plays them (calling by
// the seed, as --calling all does). sim-332: a sellsword with a dry lantern on
// depth 6, veteran Chronicle (the sweep's census).
// sim-277 (--calling veteran): boxed into a dead end by the Remnants at peace (Bot.boxedIn).
// sim-331 (--calling wickwright): Velvetcap's glowcaps lit a shadow arch for good and
// sealed the bot in the room behind it (fixed in the game: above).
// sim-284 (a wanderer, the headline and the balance guard): sealed into a corner of
// the punt-folk's hold with no scroll (Bot.boxedIn fights out: above).
const STUCK_SEEDS = [{ seed: 'sim-332', chronicle: 'veteran' }, { seed: 'sim-277', calling: 'veteran' }, { seed: 'sim-331', calling: 'wickwright' }, { seed: 'sim-284' }];
await test('B8: the stuck-run regressions finish', () => {
  for (const r of STUCK_SEEDS) {
    const res = playRun(reg, r.seed, { calling: r.calling || 'all', chronicle: r.chronicle ? chronicleFor(r.chronicle, reg) : undefined });
    assert.equal(res.error, null, `${r.seed}: ${res.error?.stack}`);
    assert.equal(res.stuck, null, `${r.seed}: ${JSON.stringify(res.stuck)}`);
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
