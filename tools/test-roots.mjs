#!/usr/bin/env node
// Tests for Rootward (roadmap group 5): the overgrown map (src/gen/rootward.js,
// numbers ROOTS in src/data/roots.js) and what the roots do (src/roots.js): root
// walls that burn, hanging roots that block sight and hide what stands in them,
// hollows sealed with root, and burnt roots that grow back while you are away.
// Run with: node tools/test-roots.mjs
import assert from 'node:assert/strict';
import { Game, MAX_DEPTH } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { T, TILE, walkable } from '../src/tiles.js';
import { Rng, hashSeed } from '../src/rng.js';
import { districtAt, districtById } from '../src/data/districts.js';
import { LANDMARKS } from '../src/data/landmarks.js';
import { ROOTS, ROOT_WORDS } from '../src/data/roots.js';
import { FIRE } from '../src/data/surfaces.js';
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
const district = districtById('rootward');
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const count = (lv, t) => lv.tiles.reduce((n, x) => n + (x === t ? 1 : 0), 0);
// Joined up with every root wall counted as rock (it is: TILE says so), the
// hollows' root-matted floor aside; and the stairs reachable.
function sound(lv, from = lv.start) {
  const d = distanceMap(lv, from.x, from.y);
  for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i]) && lv.tiles[i] !== T.ROOT_BED && d[i] < 0) return `cut off at ${i % lv.w},${(i / lv.w) | 0}`;
  if (lv.stairs && d[idx(lv, lv.stairs.x, lv.stairs.y)] < 0) return 'stairs unreachable';
  return null;
}
// The generator's own output, copied as it returns.
function rawLevels(n, prefix = 'roots') {
  const real = reg.generators.rootward, out = [];
  const r2 = { ...reg, generators: { ...reg.generators, rootward: (rng, d, ctx) => { const lv = real(rng, d, ctx); out.push(lv && { ...lv, tiles: lv.tiles.slice() }); return lv; } } };
  for (let s = 0; s < n; s++) { const depth = 13 + (s % 2); generateLevel(new Rng(hashSeed(`${prefix}-${s}`)), depth, MAX_DEPTH, r2, districtAt(depth)); }
  return out;
}
// A game on a Rootward level (depth 13), monsters cleared.
function rootGame(seed = 'rg') {
  const g = new Game(reg);
  g.newRun(seed, 'wanderer');
  g.enterLevel(13, { arrive: 'down' });
  assert.ok(g.level.rootward, 'a Rootward level');
  g.s.monsters = []; g.s.wanderers = 1e9;
  g.level.traps = [];
  g.player.hp = g.player.maxHp = 400;
  return g;
}
// Stand the player on plain floor beside a root wall (or a tile of `kind`); returns [x, y] of the root.
function besideRoot(g, kind = T.ROOTS) {
  const lv = g.level;
  for (let i = 0; i < lv.tiles.length; i++) {
    if (lv.tiles[i] !== kind) continue;
    const x = i % lv.w, y = (i / lv.w) | 0;
    for (const [dx, dy] of N8.slice(0, 4)) {
      if (lv.tiles[idx(lv, x + dx, y + dy)] !== T.FLOOR || g.itemsAt(x + dx, y + dy).length) continue;
      // Nothing else that could burn beside the player's cell but this one root.
      g.player.x = x + dx; g.player.y = y + dy;
      g.lightDirty(); g.afterMove();
      return [x, y];
    }
  }
  throw new Error('no root beside floor');
}
const foe = (g, type, x, y) => { const m = g.spawn(type, x, y, { asleep: false }); m.energy = 0; return m; };

test('Rootward has its own generator, registered like the others; tiles 43-46', () => {
  assert.equal(district.gen, 'rootward');
  assert.deepEqual(district.depths, [13, 14]);
  assert.equal(typeof reg.generators.rootward, 'function');
  assert.equal(T.ROOTS, 43); assert.equal(T.HANGING_ROOTS, 44); assert.equal(T.ROOT_ASH, 45); assert.equal(T.ROOT_BED, 46);
  assert.equal(TILE[T.ROOTS].walk, false); assert.equal(TILE[T.ROOTS].see, false);
  assert.equal(TILE[T.HANGING_ROOTS].walk, true); assert.equal(TILE[T.HANGING_ROOTS].see, false, 'hanging roots block sight');
  assert.equal(TILE[T.ROOT_ASH].walk, true); assert.equal(TILE[T.ROOT_ASH].see, true);
  assert.equal(TILE[T.ROOT_BED].walk, true);
  for (const t of [T.ROOTS, T.HANGING_ROOTS, T.ROOT_ASH, T.ROOT_BED]) assert.ok(TILE[t].glyph && TILE[t].colour && TILE[t].desc);
  assert.ok(/thick as your arm, and patient/.test(TILE[T.ROOTS].desc), 'the Root Throne’s roots, in the same words');
});

test('300 levels on depths 13-14: always overgrown, joined up with every root wall as rock, stairs both ways', () => {
  const kinds = {};
  let plugs = 0, hollows = 0;
  for (let s = 0; s < 300; s++) {
    const depth = 13 + (s % 2);
    const lv = generateLevel(new Rng(hashSeed(`rw-${s}`)), depth, MAX_DEPTH, { ...reg, landmarksUsed: [] }, districtAt(depth));
    kinds[lv.kind] = (kinds[lv.kind] || 0) + 1;
    assert.ok(lv.rootward, `seed ${s}: the roots were laid`);
    assert.ok(lv.stairs, 'stairs down');
    assert.equal(lv.tiles[idx(lv, lv.start.x, lv.start.y)], T.UPSTAIRS);
    assert.equal(sound(lv), null, `seed ${s} depth ${depth}`);
    assert.ok(count(lv, T.ROOTS) >= 10, `seed ${s}: root walls (${count(lv, T.ROOTS)})`);
    assert.ok(count(lv, T.HANGING_ROOTS) >= 5, `seed ${s}: hanging roots (${count(lv, T.HANGING_ROOTS)})`);
    plugs += lv.rootward.plugs;
    hollows += lv.rootward.hollows.length;
  }
  assert.ok(kinds.caves >= 150 && kinds.rooms >= 50, `caves and rooms, as cavesChance says: ${JSON.stringify(kinds)}`);
  assert.ok(plugs >= 300, `root walls across passages: ${plugs} in 300 levels`);
  assert.ok(hollows >= 100, `hollows: ${hollows} in 300 levels`);
});

test('the generator itself never fails (no silent fallback to plain rooms)', () => {
  const raw = rawLevels(300, 'raw');
  assert.equal(raw.length, 300);
  assert.equal(raw.filter((lv) => !lv).length, 0, 'never null');
});

test('nothing generated lands in a hollow: no stairs, traps or landmark; hollows are dug into rock off a short neck', () => {
  for (let s = 0; s < 150; s++) {
    const depth = 13 + (s % 2);
    const lv = generateLevel(new Rng(hashSeed(`hol-${s}`)), depth, MAX_DEPTH, { ...reg, landmarksUsed: [] }, districtAt(depth));
    for (const h of lv.rootward.hollows) {
      const inH = (x, y) => x >= h.x - 1 && y >= h.y - 1 && x <= h.x + h.w && y <= h.y + h.h;
      assert.ok(!inH(lv.stairs.x, lv.stairs.y) && !inH(lv.start.x, lv.start.y), 'stairs outside');
      for (const tr of lv.traps) assert.ok(!inH(tr.x, tr.y), 'no trap in a hollow');
      assert.ok(h.neck.length >= 1 && h.neck.length <= 3);
      for (let y = h.y; y < h.y + h.h; y++) for (let x = h.x; x < h.x + h.w; x++) assert.equal(lv.tiles[idx(lv, x, y)], T.ROOT_BED);
    }
  }
});

test('the Root Throne and the Old Cistern still fit (forced, 200 seeds each, at least 75%)', () => {
  for (const id of ['root_throne', 'old_cistern']) {
    const def = LANDMARKS.find((d) => d.id === id);
    let placed = 0;
    for (let s = 0; s < 200; s++) {
      const depth = 13 + (s % 2);
      const lv = generateLevel(new Rng(hashSeed(`lm-${id}-${s}`)), depth, MAX_DEPTH, { ...reg, landmarks: [{ ...def, chance: 1 }], landmarksUsed: [] }, districtAt(depth));
      if (lv.landmark) { placed++; assert.equal(sound(lv), null, `${id} seed ${s}`); }
    }
    assert.ok(placed >= 150, `${id} fitted ${placed} of 200`);
  }
});

test('a city lamp stands on every Rootward level it can, in reach (40 runs x depths 13-14)', () => {
  let n = 0, lamps = 0;
  for (let k = 0; k < 40; k++) {
    const g = new Game(reg);
    g.newRun(`roots-lamp-${k}`, 'wanderer');
    for (const d of [13, 14]) {
      g.enterLevel(d, { arrive: 'down' });
      n++;
      const lv = g.level;
      if (!lv.lamp) continue;
      lamps++;
      assert.equal(lv.tiles[idx(lv, lv.lamp.x, lv.lamp.y)], T.LAMP_DEAD);
      assert.equal(sound(lv, g.player), null);
    }
  }
  assert.ok(lamps >= n * 0.9, `${lamps} lamps on ${n} levels`);
});

test('determinism: the same seed grows the same roots', () => {
  const a = generateLevel(new Rng(hashSeed('same')), 13, MAX_DEPTH, reg, district);
  const b = generateLevel(new Rng(hashSeed('same')), 13, MAX_DEPTH, reg, district);
  assert.deepEqual(a.tiles, b.tiles);
  assert.deepEqual(a.rootward, b.rootward);
});

test('hollows: sealed with root on first arrival, with the hoard inside and the rest of the level joined up', () => {
  let sealed = 0, items = 0;
  for (let k = 0; k < 30; k++) {
    const g = new Game(reg);
    g.newRun(`hollow-${k}`, 'wanderer');
    g.enterLevel(13, { arrive: 'down' });
    const lv = g.level;
    assert.ok(lv.rootward.sealedAt, 'sealing ran');
    assert.equal(sound(lv, g.player), null, `run ${k}`);
    for (const h of lv.rootward.hollows) {
      if (!h.sealed) { for (const [x, y] of h.neck) assert.equal(lv.tiles[idx(lv, x, y)], T.HANGING_ROOTS, 'an unsealed neck gets hanging roots'); continue; }
      sealed++;
      for (const [x, y] of h.neck) assert.equal(lv.tiles[idx(lv, x, y)], T.ROOTS);
      const inside = g.s.items.filter((it) => it.x >= h.x && it.y >= h.y && it.x < h.x + h.w && it.y < h.y + h.h);
      assert.ok(inside.length >= ROOTS.hollowLoot[0] && inside.length <= ROOTS.hollowLoot[1], `${inside.length} items`);
      items += inside.length;
      for (const m of g.s.monsters) assert.ok(!(m.x >= h.x && m.y >= h.y && m.x < h.x + h.w && m.y < h.y + h.h), 'nothing sealed in');
      for (let y = h.y; y < h.y + h.h; y++) for (let x = h.x; x < h.x + h.w; x++) assert.equal(lv.seen[idx(lv, x, y)], 0, 'unseen');
    }
    // A second look changes nothing.
    const tiles = lv.tiles.slice();
    g.rootArrive({ revisit: false });
    assert.deepEqual(lv.tiles, tiles);
  }
  assert.ok(sealed >= 10, `${sealed} hollows sealed in 30 arrivals`);
  assert.ok(items >= sealed);
});

test('burning: fire beside a root wall catches it (a chance a turn); hanging roots catch at once; the fire walks on through', () => {
  const g = rootGame('burn');
  const lv = g.level;
  const [rx, ry] = besideRoot(g);
  const p = g.player;
  const was = ROOTS.catchWall;
  ROOTS.catchWall = 1;
  try {
    g.addSurface(p.x, p.y, 'fire', 5);
    p.status.burning = 0;
    const n0 = (lv.rootBurnt || []).length;
    g.rootsTurn();
    assert.equal(lv.tiles[idx(lv, rx, ry)], T.ROOT_ASH, 'the root wall burnt');
    assert.equal(g.surfaceAt(rx, ry), 'fire', 'and burns as fire on the floor');
    assert.ok(lv.rootBurnt.length > n0);
    assert.ok(lv.rootBurnt.some(([i, t]) => i === idx(lv, rx, ry) && t === T.ROOTS), 'remembered as a root wall');
    assert.ok(g.fx.some((e) => e.t === 'rootBurn'), 'an effect');
  } finally { ROOTS.catchWall = was; }
  // Hanging roots: fire laid on them takes them at once.
  const g2 = rootGame('burn-2');
  const l2 = g2.level;
  const i = l2.tiles.indexOf(T.HANGING_ROOTS), x = i % l2.w, y = (i / l2.w) | 0;
  assert.equal(g2.addSurface(x, y, 'fire', 4), 'fire');
  assert.equal(l2.tiles[i], T.ROOT_ASH);
  // And a chance of 0 means a root wall beside fire never catches.
  const g3 = rootGame('burn-3');
  besideRoot(g3);
  ROOTS.catchWall = 0;
  try {
    g3.addSurface(g3.player.x, g3.player.y, 'fire', 5);
    const before = count(g3.level, T.ROOTS);
    for (let k = 0; k < 5; k++) g3.rootsTurn();
    assert.equal(count(g3.level, T.ROOTS), before);
  } finally { ROOTS.catchWall = was; }
});

test('a flask or a tinderstick on a root wall catches it; the fire cap holds', () => {
  const g = rootGame('flask');
  const lv = g.level;
  const [rx, ry] = besideRoot(g);
  assert.equal(g.lightTile(rx, ry), 'fire', 'a tinderstick');
  assert.equal(lv.tiles[idx(lv, rx, ry)], T.ROOT_ASH);
  const g2 = rootGame('flask-2');
  const [x2, y2] = besideRoot(g2);
  g2.flaskFire(g2.player.x, g2.player.y);
  assert.equal(g2.level.tiles[idx(g2.level, x2, y2)], T.ROOT_ASH, 'a flask’s burning oil');
  // The cap: with FIRE.cap cells burning, a root will not catch.
  const g3 = rootGame('cap');
  const [x3, y3] = besideRoot(g3);
  g3.level.fireN = FIRE.cap;
  g3.level.surf = new Array(g3.level.w * g3.level.h).fill(0); g3.level.surfT = g3.level.surf.slice();
  assert.equal(g3.burnRoot(x3, y3), false);
  assert.equal(g3.level.tiles[idx(g3.level, x3, y3)], T.ROOTS, 'unchanged');
});

test('g beside a root wall: your lantern to it, for oil and a turn (monsters move); refusals cost nothing', () => {
  const g = rootGame('kindle');
  const lv = g.level, p = g.player;
  const [rx, ry] = besideRoot(g);
  const oil = p.oil, turn = g.s.turn;
  // A rat somewhere in reach, hunting: it moves while you work.
  const spot = g.freeNear(p.x, p.y, 4, { type: 'rat' });
  const rat = spot && foe(g, 'rat', spot.x, spot.y);
  if (rat) rat.hunting = true;
  const r0 = rat && [rat.x, rat.y];
  assert.equal(g.pickup(), true, 'g with nothing underfoot');
  assert.equal(g.s.turn, turn + 1, 'a turn passes');
  assert.ok(p.oil <= oil - ROOTS.kindleOil, `oil ${oil} -> ${p.oil}`);
  assert.equal(lv.tiles[idx(lv, rx, ry)], T.ROOT_ASH);
  assert.ok(g.s.log.some((l) => l.text === ROOT_WORDS.kindle));
  if (rat && rat.hp > 0) assert.ok(rat.x !== r0[0] || rat.y !== r0[1] || Math.max(Math.abs(rat.x - p.x), Math.abs(rat.y - p.y)) <= 1, 'the rat acted');
  // Low oil: refused, no turn.
  const g2 = rootGame('kindle-2');
  besideRoot(g2);
  g2.player.oil = ROOTS.kindleOil;
  const t2 = g2.s.turn;
  g2.pickup();
  assert.equal(g2.s.turn, t2);
  assert.equal(g2.s.log.at(-1).text, ROOT_WORDS.kindleOil);
  assert.ok(!g2.s.log.some((l) => l.text === 'There is nothing here.'), 'said once');
  // Lantern set down: refused.
  const g3 = rootGame('kindle-3');
  besideRoot(g3);
  g3.player.lantern = { x: g3.player.x, y: g3.player.y, dial: 2 };
  assert.equal(g3.kindleRoot(...g3.rootBeside(g3.player.x, g3.player.y)), false);
  assert.equal(g3.s.log.at(-1).text, ROOT_WORDS.kindleNoLantern);
  // Walking into a root wall says what it is, and takes no turn.
  const g4 = rootGame('kindle-4');
  const [x4, y4] = besideRoot(g4);
  const t4 = g4.s.turn;
  assert.equal(g4.move(x4 - g4.player.x, y4 - g4.player.y), false);
  assert.equal(g4.s.turn, t4);
  assert.equal(g4.s.log.at(-1).text, ROOT_WORDS.bump);
});

test('burning a hollow’s seal opens it, and says so', () => {
  let opened = 0;
  for (let k = 0; k < 20 && !opened; k++) {
    const g = new Game(reg);
    g.newRun(`open-${k}`, 'wanderer');
    g.enterLevel(13, { arrive: 'down' });
    const lv = g.level, h = lv.rootward.hollows.find((o) => o.sealed && o.neck.length === 1);
    if (!h) continue;
    g.s.monsters = [];
    const [nx, ny] = h.neck[0];
    // Stand outside the neck, on the floor it leads from.
    const out = N8.slice(0, 4).map(([dx, dy]) => [nx + dx, ny + dy]).find(([x, y]) => lv.tiles[idx(lv, x, y)] !== T.WALL && !(x >= h.x && y >= h.y && x < h.x + h.w && y < h.y + h.h) && TILE[lv.tiles[idx(lv, x, y)]].walk);
    if (!out) continue;
    g.player.x = out[0]; g.player.y = out[1];
    g.lightDirty(); g.afterMove();
    assert.ok(g.kindleRoot(nx, ny));
    assert.ok(h.open, 'open');
    assert.ok(g.s.log.some((l) => l.text === ROOT_WORDS.hollow));
    opened++;
  }
  assert.equal(opened, 1);
});

test('regrowth: away for ROOTS.regrow turns and burnt roots grow back as they were; not sooner, not under things', () => {
  const g = rootGame('regrow');
  const lv = g.level;
  const [rx, ry] = besideRoot(g);
  g.burnRoot(rx, ry, 1);
  const hi = lv.tiles.indexOf(T.HANGING_ROOTS), hx = hi % lv.w, hy = (hi / lv.w) | 0;
  g.burnRoot(hx, hy, 1);
  for (let k = 0; k < 4; k++) g.wait();
  assert.equal(lv.tiles[idx(lv, rx, ry)], T.ROOT_ASH);
  // Something left lying on the burnt hanging roots keeps them burnt.
  g.s.items.push(g.makeItem('oil', { x: hx, y: hy }));
  // Away, but not long enough.
  g.enterLevel(14, { arrive: 'down' });
  g.s.turn += ROOTS.regrow - 20;
  g.enterLevel(13, { arrive: 'up' });
  assert.equal(g.level.tiles[idx(lv, rx, ry)], T.ROOT_ASH, 'too soon');
  // Away long enough.
  g.enterLevel(14, { arrive: 'down' });
  g.s.turn += ROOTS.regrow + 5;
  g.enterLevel(13, { arrive: 'up' });
  const l2 = g.level;
  assert.equal(l2.tiles[idx(l2, rx, ry)], T.ROOTS, 'the root wall grew back');
  assert.equal(l2.tiles[idx(l2, hx, hy)], T.ROOT_ASH, 'not under the oil flask');
  assert.deepEqual(l2.rootBurnt.map(([i]) => i), [idx(l2, hx, hy)], 'that one waits');
  assert.ok(g.s.log.some((l) => l.text === ROOT_WORDS.regrow), 'said');
  assert.ok(g.fx.some((e) => e.t === 'regrow'), 'an effect');
  assert.equal(sound(l2, g.player), null);
});

test('regrowth: never over your set-down lantern, nor under a lasting surface (grease)', () => {
  const g = rootGame('regrow-lantern');
  const lv = g.level, p = g.player;
  const [rx, ry] = besideRoot(g);
  g.burnRoot(rx, ry, 1);
  for (let k = 0; k < 3; k++) g.wait();
  assert.equal(lv.tiles[idx(lv, rx, ry)], T.ROOT_ASH);
  // Set the lantern down on the ash, and lay grease on another burnt root.
  const [hx, hy] = (() => { const i = lv.tiles.indexOf(T.HANGING_ROOTS); return [i % lv.w, (i / lv.w) | 0]; })();
  g.burnRoot(hx, hy, 1);
  for (let k = 0; k < 3; k++) g.wait();
  assert.equal(g.addSurface(hx, hy, 'grease'), 'grease');
  p.x = rx; p.y = ry; g.lightDirty(); g.afterMove();
  p.dial = 2; p.oil = 500;
  assert.equal(g.setLantern(), true);
  assert.deepEqual([p.lantern.x, p.lantern.y], [rx, ry]);
  g.enterLevel(14, { arrive: 'down' });
  g.s.turn += ROOTS.regrow + 10;
  g.enterLevel(13, { arrive: 'up' });
  const l2 = g.level;
  assert.equal(l2.tiles[idx(l2, rx, ry)], T.ROOT_ASH, 'not grown over the lantern');
  assert.equal(l2.tiles[idx(l2, hx, hy)], T.ROOT_ASH, 'not under lasting grease');
  assert.equal(g.surfaceAt(hx, hy), 'grease', 'the grease still lies there');
  assert.ok(l2.rootBurnt.some(([i]) => i === idx(l2, rx, ry)) && l2.rootBurnt.some(([i]) => i === idx(l2, hx, hy)), 'both wait');
  // Walk back to it and pick it up: still in reach.
  const d = distanceMap(l2, g.player.x, g.player.y);
  assert.ok(d[idx(l2, rx, ry)] >= 0, 'the lantern can be reached');
  g.player.x = rx; g.player.y = ry;
  assert.equal(g.takeLantern(), true);
});

test('sealing a hollow: nothing is left in the root wall of its neck or shut inside', () => {
  // Seeds the review found leaving a gaunt in a neck (h3-497-13) or sealed in (h-276-13).
  for (const seed of ['h3-497-13', 'h3-961-13', 'h3-1532-13', 'h-276-13']) {
    const g = new Game(reg);
    g.newRun(seed);
    g.enterLevel(13);
    const lv = g.level;
    for (const m of g.s.monsters) assert.notEqual(lv.tiles[idx(lv, m.x, m.y)], T.ROOTS, `${seed}: ${m.type} in a root wall`);
    for (const h of lv.rootward.hollows.filter((o) => o.sealed)) {
      for (const m of g.s.monsters) assert.ok(!(m.x >= h.x && m.y >= h.y && m.x < h.x + h.w && m.y < h.y + h.h), `${seed}: ${m.type} sealed in`);
    }
  }
  // And made to happen: unseal a sealed hollow, stand monsters in its neck and
  // all over its floor, and seal again.
  let done = 0;
  for (let k = 0; k < 30 && done < 3; k++) {
    const g = new Game(reg);
    g.newRun(`reseal-${k}`, 'wanderer');
    g.enterLevel(13, { arrive: 'down' });
    const lv = g.level, h = lv.rootward.hollows.find((o) => o.sealed);
    if (!h) continue;
    const inH = (x, y) => x >= h.x && y >= h.y && x < h.x + h.w && y < h.y + h.h;
    // Back to as the map made them (every sealed hollow, or the others would count as cut off).
    for (const o of lv.rootward.hollows) {
      if (!o.sealed) continue;
      g.s.items = g.s.items.filter((it) => !(it.x >= o.x && it.y >= o.y && it.x < o.x + o.w && it.y < o.y + o.h));
      for (const [x, y] of o.neck) lv.tiles[idx(lv, x, y)] = T.ROOT_BED;
      delete o.sealed;
    }
    const put = [];
    for (const [x, y] of h.neck) put.push(g.spawn('rat', x, y, { asleep: true }));
    for (let y = h.y; y < h.y + h.h; y++) for (let x = h.x; x < h.x + h.w; x++) put.push(g.spawn('rat', x, y, { asleep: true }));
    const n = g.s.monsters.length;
    g.sealHollows();
    assert.equal(h.sealed, true, 'sealed again');
    const d = distanceMap(lv, g.player.x, g.player.y);
    for (const m of put) {
      if (m.hp <= 0) continue;
      assert.notEqual(lv.tiles[idx(lv, m.x, m.y)], T.ROOTS, 'not in the root wall');
      assert.ok(!inH(m.x, m.y), 'not shut in');
      assert.ok(d[idx(lv, m.x, m.y)] >= 0, 'on ground joined to yours');
    }
    assert.equal(new Set(g.s.monsters.map((m) => `${m.x},${m.y}`)).size, g.s.monsters.length, 'no two on one cell');
    assert.ok(g.s.monsters.length >= n - 1, 'moved out, not culled');
    done++;
  }
  assert.ok(done >= 2, `${done} reseals tried`);
});

test('regrowth never shuts you away from the stairs', () => {
  const g = rootGame('regrow-guard');
  const lv = g.level, s = lv.stairs;
  // Pretend every cell round the stairs was a root wall that burnt.
  lv.rootBurnt = [];
  for (const [dx, dy] of N8) {
    const i = idx(lv, s.x + dx, s.y + dy);
    if (!TILE[lv.tiles[i]].walk) continue;
    lv.tiles[i] = T.ROOT_ASH;
    lv.rootBurnt.push([i, T.ROOTS]);
  }
  for (const it of g.s.items.slice()) if (Math.abs(it.x - s.x) <= 1 && Math.abs(it.y - s.y) <= 1) g.s.items.splice(g.s.items.indexOf(it), 1);
  g.enterLevel(14, { arrive: 'down' });
  g.s.turn += ROOTS.regrow * 2;
  g.enterLevel(13, { arrive: 'up' });
  assert.equal(sound(g.level, g.player), null, 'the walls stayed burnt');
});

test('hanging roots: nothing more than a step away sees what stands in them, either way', () => {
  const g = rootGame('hide');
  const lv = g.level, p = g.player;
  const i = lv.tiles.indexOf(T.HANGING_ROOTS), x = i % lv.w, y = (i / lv.w) | 0;
  assert.equal(g.hiddenByRoots({ x, y }, { x: x + 3, y }), true);
  assert.equal(g.hiddenByRoots({ x, y }, { x: x + 1, y }), false, 'a step away sees');
  assert.equal(g.hiddenByRoots({ x: x + 3, y }, { x, y }), true, 'both ways');
  // A monster in them, seen from three away.
  p.x = x; p.y = y; g.lightDirty(); g.afterMove();
  const spot = [[3, 0], [-3, 0], [0, 3], [0, -3]].map(([dx, dy]) => [x + dx, y + dy]).find(([a, b]) => lv.tiles[idx(lv, a, b)] === T.FLOOR);
  if (spot) {
    const m = foe(g, 'rat', spot[0], spot[1]);
    m.asleep = true;
    // You stand in the roots: the rat three steps off does not see you, and you do not see it.
    assert.equal(g.canSee(m), false);
  }
});

test('hanging roots hide you from noticing too: a monster three steps off does not pick you out in them', () => {
  const g = rootGame('notice');
  const lv = g.level, p = g.player;
  const i = lv.tiles.indexOf(T.HANGING_ROOTS), x = i % lv.w, y = (i / lv.w) | 0;
  p.x = x; p.y = y; g.lightDirty(); g.afterMove();
  const st = g.stats();
  const m = foe(g, 'rat', x + 3, y);
  m.x = x + 3; m.y = y; // (noticePlayer is asked with inLos already worked out)
  assert.equal(g.noticePlayer(m, st, 3, true), false, 'in the roots: not noticed from 3 away');
  const m1 = foe(g, 'rat', x + 1, y);
  m1.x = x + 1; m1.y = y;
  assert.equal(g.noticePlayer(m1, st, 1, true), true, 'a step away it does');
  // Off the roots, the same monster at the same range does.
  lv.tiles[i] = T.FLOOR;
  assert.equal(g.noticePlayer(m, st, 3, true), true, 'out of the roots: noticed');
});

test('g at the fire cap: refused, and no oil spent', () => {
  const g = rootGame('kindle-cap');
  const lv = g.level, p = g.player;
  const [rx, ry] = besideRoot(g);
  lv.fireN = FIRE.cap;
  lv.surf ||= new Array(lv.w * lv.h).fill(0); lv.surfT ||= new Array(lv.w * lv.h).fill(0);
  const oil = p.oil, turn = g.s.turn;
  assert.equal(g.kindleRoot(rx, ry), false);
  assert.equal(p.oil, oil, 'no oil spent');
  assert.equal(g.s.turn, turn, 'no turn spent');
  assert.equal(lv.tiles[idx(lv, rx, ry)], T.ROOTS);
  assert.equal(g.s.log.at(-1).text, ROOT_WORDS.kindleCap);
});

test('save and load: the roots, the hollows, what burnt and when you left come back the same', () => {
  const g = rootGame('save');
  const lv = g.level;
  const [rx, ry] = besideRoot(g);
  g.burnRoot(rx, ry, 2);
  g.wait();
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(g2.level.rootward, lv.rootward);
  assert.deepEqual(g2.level.rootBurnt, lv.rootBurnt);
  assert.deepEqual(g2.level.tiles, lv.tiles);
  // A kept level (packed), and its regrowth, the same either way.
  g.enterLevel(14, { arrive: 'down' }); g2.enterLevel(14, { arrive: 'down' });
  const g3 = new Game(reg, JSON.parse(JSON.stringify(g2)));
  for (const x of [g, g3]) { x.s.turn += ROOTS.regrow + 1; x.enterLevel(13, { arrive: 'up' }); }
  assert.deepEqual(g3.level.tiles, g.level.tiles);
  assert.equal(g3.level.tiles[idx(lv, rx, ry)], T.ROOTS);
  assert.deepEqual(JSON.parse(JSON.stringify(g3)).level, JSON.parse(JSON.stringify(g)).level);
});

test('the bot gets through Rootward: no stuck runs on depths 13-14', () => {
  let levels = 0;
  for (let k = 0; k < 6; k++) {
    const g = new Game(reg);
    g.newRun(`roots-bot-${k}`, botBuild(reg, `roots-bot-${k}`, { calling: 'wanderer' }));
    g.enterLevel(13, { arrive: 'down' });
    const bot = new Bot(g);
    const p = g.player;
    p.maxHp = p.hp = 300; p.level = 12;
    // (Leaving by a scroll of recall counts as getting out too.)
    for (let step = 0; step < 12000 && !g.s.over && g.s.depth >= 13 && g.s.depth <= 14; step++) {
      if (p.hp < p.maxHp / 2) p.hp = p.maxHp; // keep it alive: this is about the map
      if (p.oil < 300) p.oil = 900;
      bot.step();
    }
    assert.ok(g.s.over || g.s.depth > 14 || g.s.depth < 13, `run ${k} stuck on depth ${g.s.depth} at turn ${g.s.turn} (${bot.lastReason})`);
    levels++;
  }
  assert.equal(levels, 6);
});

test('teaching: hints, help, What’s new, Lore, tooltips and a sound for every effect', () => {
  const g = rootGame('teach');
  besideRoot(g);
  const roots = HINTS.find((h) => h.id === 'roots');
  assert.ok(roots && roots.key === 'g' && /burn/.test(roots.text));
  assert.equal(roots.when(g, { t: 'tick' }), true, 'a root wall in view');
  const hang = HINTS.find((h) => h.id === 'hanging-roots');
  assert.ok(hang && /see through/.test(hang.text));
  const city = HELP_TABS.find((t) => t.id === 'city').html({});
  assert.ok(/Rootward/.test(city) && /<b>root walls<\/b>/.test(city) && /<b>hanging roots<\/b>/.test(city) && /regrow/.test(city));
  assert.ok(/Rootward is overgrown/.test(WHATS_NEW.find((b) => b.id === 'districts').text));
  for (const t of ['rootBurn', 'regrow']) assert.ok(SOUNDS[FX_SOUNDS[t]], `${t} has a sound`);
  for (const id of ['root-fire', 'regrowth']) { const e = g.loreEntry(id); assert.ok(e && !e.later, `${id} is live`); }
  assert.ok(/grow back/.test(TILE[T.ROOT_ASH].desc) && /\(g\)/.test(TILE[T.ROOTS].desc));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
