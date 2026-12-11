#!/usr/bin/env node
// Tests for Bellwater's canals, swimming and the Glass Nave: both generators
// over 300 levels each (joined up, stairs reachable on foot and by swimming,
// the stairs across a canal, the Nave a mirror image), swimming (a double step,
// a shuttered lantern that opens again, flames out, oil lost), non-swimmers
// kept out of the water, things sinking, and glass that stops feet but not eyes.
// Run with: node tools/test-waterglass.mjs
import assert from 'node:assert/strict';
import { Game, MAX_DEPTH, buildRegistry } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { T, TILE, walkable, transparent } from '../src/tiles.js';
import { Rng } from '../src/rng.js';
import { districtById } from '../src/data/districts.js';
import { dryRegions, BELLWATER } from '../src/gen/bellwater.js';
import { nave, NAVE, seatApseStairs } from '../src/gen/nave.js';
import { WATER } from '../src/waterways.js';
import { makeRegistry, botBuild } from './sim.mjs';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const dry = (t) => t !== T.CANAL && walkable(t);
const at = (lv, x, y) => lv.tiles[idx(lv, x, y)];

// Every walkable tile reachable from the start.
function joined(lv) {
  const d = distanceMap(lv, lv.start.x, lv.start.y);
  for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i]) && d[i] < 0) return `cut off at ${i % lv.w},${(i / lv.w) | 0}`;
  return null;
}
// Can you get from a to b (and back) over passable tiles?
function both(lv, a, b, pass = null) {
  const there = distanceMap(lv, a.x, a.y, pass)[idx(lv, b.x, b.y)] >= 0;
  const back = distanceMap(lv, b.x, b.y, pass)[idx(lv, a.x, a.y)] >= 0;
  return there && back;
}

// ---------- Bellwater ----------
const bw = districtById('bellwater');
const canalLevels = [];
let roomsLevels = 0;
for (let s = 0; canalLevels.length < 300 && s < 2000; s++) {
  const lv = generateLevel(new Rng(1000 + s * 7919), bw.depths[0] + (s % 3), MAX_DEPTH, reg, bw);
  if (lv.kind === 'canals') canalLevels.push(lv); else roomsLevels++;
}

test('bellwater: 300 canal levels, and the district still has rooms levels too', () => {
  assert.equal(canalLevels.length, 300);
  assert.ok(roomsLevels > 100, `only ${roomsLevels} rooms levels`);
  const ratio = canalLevels.length / (canalLevels.length + roomsLevels);
  assert.ok(ratio > 0.35 && ratio < 0.65, `canal share ${ratio}`);
});

test('bellwater: joined up, with canals, quays and bridges, 72x40', () => {
  for (const lv of canalLevels) {
    assert.equal(lv.w, 72); assert.equal(lv.h, 40);
    assert.equal(joined(lv), null);
    const n = (t) => lv.tiles.filter((x) => x === t).length;
    assert.ok(n(T.CANAL) > 100 && n(T.QUAY) > 100 && n(T.BRIDGE) >= 2, 'canal tiles missing');
    assert.ok(lv.canals.length >= 2 && lv.canals.length <= 4);
    for (const cn of lv.canals) assert.ok(cn.bridges.length >= 1, 'a canal with no bridge');
  }
});

test('bellwater: stairs reachable both ways, by swimming and on foot (bridges only)', () => {
  for (const lv of canalLevels) {
    assert.ok(lv.stairs, 'no stairs');
    assert.ok(both(lv, lv.start, lv.stairs), 'stairs unreachable');
    assert.ok(both(lv, lv.start, lv.stairs, (t) => dry(t)), 'stairs need a swim');
    // Every floor tile can be walked to without swimming, so nothing that spawns is stranded.
    const d = distanceMap(lv, lv.start.x, lv.start.y, (t) => dry(t));
    for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.FLOOR) assert.ok(d[i] >= 0, `floor ${i % lv.w},${(i / lv.w) | 0} needs a swim`);
  }
});

test('bellwater: the stairs down are always across at least one canal', () => {
  for (const lv of canalLevels) {
    const region = dryRegions(lv, { distanceMap }, dry);
    assert.notEqual(region[idx(lv, lv.start.x, lv.start.y)], region[idx(lv, lv.stairs.x, lv.stairs.y)]);
  }
});

test('bellwater: island caches are only reachable by swimming; some levels have a long bridgeless stretch', () => {
  let islands = 0, gaps = 0;
  for (const lv of canalLevels) {
    const wet = distanceMap(lv, lv.start.x, lv.start.y);
    const foot = distanceMap(lv, lv.start.x, lv.start.y, (t) => dry(t));
    for (const c of lv.caches) {
      islands++;
      assert.equal(at(lv, c.x, c.y), T.QUAY);
      assert.ok(wet[idx(lv, c.x, c.y)] >= 0, 'island unreachable');
      assert.equal(foot[idx(lv, c.x, c.y)], -1, 'island reachable on foot');
    }
    const V = lv.canals[0].across ? lv.w : lv.h;
    for (const cn of lv.canals) {
      const b = [1, ...cn.bridges.slice().sort((x, y) => x - y), V - 2];
      if (b.some((v, i) => i && v - b[i - 1] > BELLWATER.gapRun - 2)) { gaps++; break; }
    }
  }
  assert.ok(islands >= 300, `only ${islands} islands`);
  assert.ok(gaps > 20, `only ${gaps} levels with a long stretch`);
});

// ---------- the Glass Nave ----------
const nv = districtById('nave');
// Capture the generator's own output (before special rooms and stairs are added).
const raw = [];
const capReg = { ...reg, generators: { ...reg.generators, nave: (rng, depth, ctx) => { const lv = nave(rng, depth, ctx); if (lv) raw.push({ tiles: lv.tiles.slice(), mirror: { ...lv.mirror }, w: lv.w, h: lv.h, start: { ...lv.start }, apse: { ...lv.apse } }); return lv; } } };
const naveLevels = [];
for (let s = 0; s < 300; s++) naveLevels.push(generateLevel(new Rng(5000 + s * 104729), nv.depths[0] + (s % 2), MAX_DEPTH, capReg, nv));

test('nave: 300 levels, all from the Nave generator, joined up, stairs reachable both ways', () => {
  assert.equal(raw.length, 300);
  for (const lv of naveLevels) {
    assert.equal(lv.kind, 'nave');
    assert.equal(joined(lv), null);
    assert.ok(lv.stairs && both(lv, lv.start, lv.stairs));
  }
});

test('nave: a mirror image (left half = flipped right half) apart from the apse end', () => {
  const norm = (t) => (t === T.RUBBLE || t === T.ALTAR ? T.FLOOR : t);
  for (const lv of raw) {
    const W = lv.w, x0 = NAVE.end;
    let cells = 0;
    for (let y = 0; y < lv.h; y++) for (let x = x0 + 1; x < W >> 1; x++) {
      const a = norm(lv.tiles[y * W + x]), b = norm(lv.tiles[y * W + (W - 1 - x)]);
      assert.equal(a, b, `(${x},${y}) ${a} vs (${W - 1 - x},${y}) ${b}`);
      cells++;
    }
    assert.ok(cells > 900);
    assert.ok(lv.tiles.includes(T.GLASS) && lv.tiles.includes(T.PILLAR));
  }
});

test('nave: the stairs down are in the apse, at the far end from the start', () => {
  // The generator's own farthest floor is always in the apse...
  for (const lv of raw) {
    const d = distanceMap(lv, lv.start.x, lv.start.y);
    let best = -1, far = -1;
    for (let i = 0; i < d.length; i++) if (d[i] > best && lv.tiles[i] === T.FLOOR) { best = d[i]; far = i; }
    assert.ok(Math.abs((far % lv.w) - lv.apse.x) <= 8, 'farthest floor outside the apse');
  }
  // ...and on arrival they are seated there even if a special room ran a passage off it.
  let moved = 0;
  for (const lv of naveLevels) {
    if (seatApseStairs(lv, distanceMap)) moved++;
    assert.equal(at(lv, lv.stairs.x, lv.stairs.y), T.STAIRS);
    assert.equal(lv.tiles.filter((t) => t === T.STAIRS).length, 1);
    assert.ok(Math.abs(lv.stairs.x - lv.apse.x) <= 8 && Math.abs(lv.stairs.y - lv.apse.y) <= 5, `stairs ${lv.stairs.x},${lv.stairs.y} apse ${lv.apse.x},${lv.apse.y}`);
    assert.ok(Math.abs(lv.stairs.x - lv.start.x) > 45);
  }
  // It faces both ways over the 300.
  assert.ok(moved < 40, `${moved} moved`);
  const east = naveLevels.filter((lv) => lv.apse.x > lv.w / 2).length;
  assert.ok(east > 90 && east < 210, `${east} face east`);
});

test('nave: dawn shafts light the middle of the nave', () => {
  for (const lv of naveLevels) {
    let lit = 0;
    for (let x = 0; x < lv.w; x++) if (lv.lit[idx(lv, x, lv.start.y)]) lit++;
    assert.ok(lit >= 15, `only ${lit} lit along the nave`);
  }
});

// ---------- swimming ----------
// A game on a canal level with nothing else about, standing on a quay beside the water.
function canalGame(seed = 'swim') {
  for (let k = 0; k < 60; k++) {
    const g = new Game(reg); g.newRun(`${seed}${k}`, botBuild(reg, `${seed}${k}`, {}));
    g.enterLevel(7);
    const lv = g.level;
    if (lv.kind !== 'canals') continue;
    g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9; // and no wanderer walks in on the swim
    for (let i = 0; i < lv.tiles.length; i++) {
      if (lv.tiles[i] !== T.QUAY) continue;
      const x = i % lv.w, y = (i / lv.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        // Two canal tiles in a row, so we can swim back and forth.
        if (at(lv, x + dx, y + dy) === T.CANAL && at(lv, x + 2 * dx, y + 2 * dy) === T.CANAL) {
          const p = g.player;
          p.x = x; p.y = y; p.oil = 900; p.dial = 2; p.dialLit = 2; p.lanternOn = true;
          g.afterMove();
          return { g, dx, dy };
        }
      }
    }
  }
  throw new Error('no canal level found');
}

test('swimming: a canal step costs double, the lantern shutters and stays shut, then opens on the quay', () => {
  const { g, dx, dy } = canalGame();
  const p = g.player;
  assert.equal(g.ask('stepCost', 100, p, p.x + dx, p.y + dy), 100 * WATER.stepCost);
  assert.equal(g.ask('stepCost', 100, p, p.x, p.y), 100);
  // Measure it: energy spent by the move.
  p.energy = 500;
  const e0 = p.energy;
  g.act = function (fn) { const r = fn(); if (r) this.player.energy -= this.nextCost ?? 100; this.nextCost = null; return r; };
  g.move(dx, dy);
  assert.equal(e0 - p.energy, 200);
  assert.ok(g.inCanal());
  assert.equal(p.dial, 0);
  assert.ok(g.s.log.some((m) => /slide into the canal/.test(m.text)));
  assert.ok(!g.lightSources().some((q) => q.kind === 'lantern'));
  assert.equal(g.setDial(2), false);
  assert.equal(g.toggleShutter(), false);
  assert.equal(p.dial, 0);
  g.move(dx, dy); // further in
  assert.equal(p.dial, 0);
  g.move(-dx, -dy); g.move(-dx, -dy); // back out onto the quay
  assert.ok(!g.inCanal());
  assert.equal(p.dial, 2);
  assert.ok(g.lightSources().some((q) => q.kind === 'lantern'));
  // A normal step on dry land costs the usual.
  assert.equal(g.ask('stepCost', 100, p, p.x, p.y), 100);
});

test('swimming: the water puts out flames and takes oil flasks now and then', () => {
  const { g, dx, dy } = canalGame('wet');
  const p = g.player;
  p.status.burning = 5;
  g.move(dx, dy);
  assert.ok(!p.status.burning);
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  p.inv.push(g.makeItem('oil', { qty: 200 }));
  const before = 200;
  for (let k = 0; k < 200; k++) { g.move(dx, dy); g.move(-dx, -dy); p.hp = p.maxHp; }
  const lost = before - (p.inv.find((it) => it.type === 'oil')?.qty ?? 0);
  // About one in ten of 400 strokes.
  assert.ok(lost >= 20 && lost <= 70, `lost ${lost}`);
});

test('swimming: things dropped in the canal sink; oil bobs for three turns first', () => {
  const { g, dx, dy } = canalGame('sink');
  const p = g.player;
  const cx = p.x + dx, cy = p.y + dy;
  g.s.items.push(g.makeItem('dagger', { x: cx, y: cy }), g.makeItem('oil', { x: cx, y: cy }));
  g.waterTurn();
  assert.ok(!g.s.items.some((it) => it.type === 'dagger'), 'dagger should sink at once');
  assert.ok(g.s.items.some((it) => it.type === 'oil'));
  g.waterTurn(); g.waterTurn();
  assert.ok(!g.s.items.some((it) => it.type === 'oil'), 'oil should sink after three turns');
  // A thrown flask of oil lands whole and floats; thrown fire fizzles.
  p.inv.push(g.makeItem('oil', { qty: 2 }));
  const fl = p.inv.find((it) => it.type === 'oil');
  g.throwItem(fl.id, cx + dx, cy + dy);
  assert.ok(g.s.items.some((it) => it.type === 'oil' && it.x === cx + dx && it.y === cy + dy), 'the flask floats');
});

test('swimming: only swimmers enter a canal; land-bound hunters never do', () => {
  const { g, dx, dy } = canalGame('hunt');
  const p = g.player, lv = g.level;
  const cx = p.x + dx, cy = p.y + dy;
  assert.equal(g.walkableAt(cx, cy, { type: 'goblin' }), false);
  assert.equal(g.walkableAt(cx, cy, { type: 'crab' }), true);
  assert.equal(g.walkableAt(cx, cy, { type: 'shambler' }), true);
  assert.equal(g.walkableAt(cx, cy), true);
  for (const id of ['shambler', 'leech', 'crab', 'tollan']) assert.equal(reg.monster[id].swim, true, id);
  // Swim out and let a crowd of land monsters hunt you for a while.
  g.move(dx, dy); g.move(dx, dy);
  const land = ['goblin', 'rat', 'skitter', 'ogre'].filter((id) => reg.monster[id]);
  for (const id of land) for (let k = 0; k < 2; k++) { const s = g.freeNear(p.x, p.y, 8, { type: id }); if (s) g.spawn(id, s.x, s.y, { hunting: true }); }
  const crab = g.freeNear(p.x, p.y, 6, { type: 'crab' }); if (crab) g.spawn('crab', crab.x, crab.y, { hunting: true });
  assert.ok(g.s.monsters.length >= 4);
  let crabSwam = false;
  for (let t = 0; t < 150; t++) {
    p.hp = p.maxHp; p.status = {};
    g.wait();
    for (const m of g.s.monsters) {
      if (m.hp <= 0) continue;
      if (g.inCanal(m.x, m.y)) { assert.equal(m.type, 'crab', `${m.type} in the canal`); crabSwam = true; }
    }
    if (g.s.over) break;
  }
  void crabSwam; // (whether it bothered depends on where it started; that it may is checked above)
  void lv;
});

test('swimming: land-bound hunters go round by a bridge to reach you', () => {
  const { g, dx, dy } = canalGame('round');
  const p = g.player;
  // Spawn a goblin on the far bank... simplest: on the same quay, then we swim across.
  const gob = g.spawn('goblin', p.x, p.y, { hunting: true });
  const s = g.freeNear(p.x, p.y, 3, gob); gob.x = s.x; gob.y = s.y;
  // Swim across to the far quay.
  let steps = 0;
  while (steps < 8) { g.move(dx, dy); steps++; if (!g.inCanal() && steps > 1) break; }
  assert.ok(!g.inCanal(), 'did not reach the far side');
  const d0 = g.dryMap()[idx(g.level, gob.x, gob.y)];
  assert.ok(d0 > 0, 'the goblin has a dry way round');
  for (let t = 0; t < 200 && gob.hp > 0; t++) {
    // Kept on the scent: this checks the way round, not how long a hunter keeps
    // track of you (on a long way round it may lose you, as it should).
    p.hp = p.maxHp; gob.hunting = true; gob.lost = 0; g.wait();
    if (Math.max(Math.abs(gob.x - p.x), Math.abs(gob.y - p.y)) <= 1) break;
    assert.ok(!g.inCanal(gob.x, gob.y));
  }
  assert.ok(Math.max(Math.abs(gob.x - p.x), Math.abs(gob.y - p.y)) <= 1, `goblin stuck at ${gob.x},${gob.y}`);
});

// ---------- glass ----------
test('glass: blocks movement, not sight or light', () => {
  assert.equal(TILE[T.GLASS].walk, false);
  assert.equal(transparent(T.GLASS), true);
  let g = null;
  for (let k = 0; k < 20 && !g; k++) {
    const gg = new Game(reg); gg.newRun(`glass${k}`, botBuild(reg, `glass${k}`, {}));
    gg.enterLevel(11);
    if (gg.level.kind === 'nave') g = gg;
  }
  assert.ok(g, 'no nave level');
  const lv = g.level, p = g.player;
  g.s.monsters = [];
  // Stand in the nave right under a glass pane, with an aisle tile beyond it.
  let spot = null;
  for (let y = 1; y < lv.h - 2 && !spot; y++) for (let x = 1; x < lv.w - 1 && !spot; x++) {
    if (at(lv, x, y) === T.GLASS && at(lv, x, y - 1) === T.FLOOR && at(lv, x, y + 1) === T.FLOOR && at(lv, x - 1, y) === T.GLASS && at(lv, x + 1, y) === T.GLASS) spot = { x, y };
  }
  assert.ok(spot);
  p.x = spot.x; p.y = spot.y + 1; p.dial = 2; p.oil = 900; p.lanternOn = true;
  g.afterMove();
  assert.equal(g.walkableAt(spot.x, spot.y), false);
  assert.equal(g.move(0, -1), false, 'walked into glass');
  assert.equal(p.y, spot.y + 1);
  const m = g.spawn('goblin', spot.x, spot.y - 1, { asleep: true });
  g.afterMove();
  assert.ok(g.los[idx(lv, spot.x, spot.y - 1)], 'no line of sight through glass');
  assert.ok(g.canSee(m), 'cannot see the goblin behind the glass');
  assert.ok(g.isLitAt(spot.x, spot.y - 1), 'the lantern light stops at the glass');
});

test('glass: shots do not pass it; a shooter behind glass comes round instead', () => {
  let g = null;
  for (let k = 0; k < 20 && !g; k++) {
    const gg = new Game(reg); gg.newRun(`shot${k}`, botBuild(reg, `shot${k}`, {}));
    gg.enterLevel(11);
    if (gg.level.kind === 'nave') g = gg;
  }
  const lv = g.level, p = g.player;
  g.s.monsters = [];
  let spot = null;
  for (let y = 1; y < lv.h - 4 && !spot; y++) for (let x = 2; x < lv.w - 2 && !spot; x++) {
    if (at(lv, x, y) === T.GLASS && at(lv, x - 1, y) === T.GLASS && at(lv, x + 1, y) === T.GLASS && at(lv, x, y - 2) === T.FLOOR && at(lv, x, y + 2) === T.FLOOR && at(lv, x, y + 1) === T.FLOOR) spot = { x, y };
  }
  p.x = spot.x; p.y = spot.y + 2; p.maxHp = p.hp = 1e5; g.afterMove();
  const archer = reg.monsters.find((d) => d.ranged && d.depth[0] <= 11).id;
  const m = g.spawn(archer, spot.x, spot.y - 2, { hunting: true });
  assert.ok(g.behindGlass(m.x, m.y, p.x, p.y));
  assert.equal(g.glassHold(false, m, { dd: 4, seesPlayer: true, inLos: true }), true);
  let shots = 0;
  const shoot = g.shoot; g.shoot = function (...a) { if (this.behindGlass(a[0].x, a[0].y, a[1].x, a[1].y)) shots++; return shoot.apply(this, a); };
  for (let t = 0; t < 60; t++) { p.hp = p.maxHp; g.wait(); }
  assert.equal(shots, 0, 'shot through glass');
});

// A nave level with the player two tiles below a glass pane that has floor on both sides.
function glassGame(seed) {
  for (let k = 0; k < 30; k++) {
    const g = new Game(reg); g.newRun(`${seed}${k}`, botBuild(reg, `${seed}${k}`, {}));
    g.enterLevel(11);
    if (g.level.kind !== 'nave') continue;
    const lv = g.level, p = g.player;
    g.s.monsters = [];
    for (let y = 3; y < lv.h - 3; y++) for (let x = 2; x < lv.w - 2; x++) {
      if (at(lv, x, y) === T.GLASS && at(lv, x - 1, y) === T.GLASS && at(lv, x + 1, y) === T.GLASS
        && at(lv, x, y - 1) === T.FLOOR && at(lv, x, y - 2) === T.FLOOR && at(lv, x, y + 1) === T.FLOOR && at(lv, x, y + 2) === T.FLOOR) {
        p.x = x; p.y = y + 2; g.afterMove();
        return { g, spot: { x, y } };
      }
    }
  }
  throw new Error('no nave level with a glass pane');
}

test('glass: your wand bolts and balls stop at glass too, and so do bursts', () => {
  const { g, spot } = glassGame('zap');
  const m = g.spawn('goblin', spot.x, spot.y - 2, {});
  for (const kind of ['bolt', 'ball', 'beam']) {
    const z = g.zapPath(spot.x, spot.y - 2, kind);
    assert.equal(z.target, null, `${kind} reached through glass`);
    assert.ok(z.path.every(([x, y]) => y > spot.y), `${kind} path crosses the glass`);
  }
  assert.equal(g.blastReaches(spot.x, spot.y + 1, m.x, m.y), false, 'a burst reached through glass');
  assert.equal(g.clearShot(m, g.player), false);
  // A real zap does it no harm.
  const hp = m.hp;
  const w = g.makeItem('w_bolt' in reg.item ? 'w_bolt' : reg.items.find((d) => d.kind === 'wand' && d.shape !== 'dig' && d.zap).id, { charges: 3 });
  g.player.inv.push(w);
  g.zapWand(w.id, m.x, m.y);
  assert.equal(m.hp, hp, 'the wand hurt a goblin through glass');
  // With no glass in the way, the bolt does reach.
  const open = g.zapPath(spot.x, spot.y + 1, 'bolt');
  assert.ok(open.path.length > 0);
});

test('glass: a frightened shooter behind glass runs instead of coming round', () => {
  const { g, spot } = glassGame('fear');
  const p = g.player;
  const archer = reg.monsters.find((d) => d.ranged && !d.summon && !d.unique && d.depth[0] <= 11).id;
  const m = g.spawn(archer, spot.x, spot.y - 2, { hunting: true });
  m.status.afraid = 5;
  assert.equal(g.glassHold(false, m, { dd: 4, seesPlayer: true, inLos: true }), false);
  const d0 = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
  g.monsterTurn(m);
  assert.ok(Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) >= d0, 'the frightened shooter came closer');
});

test('swimming: a relic dropped in the canal washes up on dry land instead of sinking', () => {
  const { g, dx, dy } = canalGame('relic');
  const p = g.player, lv = g.level;
  const cx = p.x + dx, cy = p.y + dy;
  const m = g.spawn('tollan', cx, cy, {});
  assert.ok(g.inCanal(m.x, m.y));
  g.damage(m, 9999, 'hit', p);
  assert.ok(m.hp <= 0);
  for (let t = 0; t < 5; t++) g.waterTurn();
  const bell = g.s.items.find((it) => it.type === 'r_bell');
  assert.ok(bell, 'the Drowned Bell sank');
  assert.ok(!g.inCanal(bell.x, bell.y) && TILE[at(lv, bell.x, bell.y)].walk, `the bell is at ${bell.x},${bell.y}`);
  assert.ok(Math.max(Math.abs(bell.x - cx), Math.abs(bell.y - cy)) <= 3, 'washed up far away');
  assert.ok(g.s.log.some((l) => /current rolls/.test(l.text)));
  // An heirloom is kept the same way; a plain dagger still sinks.
  g.s.items.push(g.makeItem('dagger', { x: cx, y: cy, heir: 1 }), g.makeItem('dagger', { x: cx, y: cy }));
  g.waterTurn();
  const daggers = g.s.items.filter((it) => it.type === 'dagger');
  assert.equal(daggers.length, 1);
  assert.equal(daggers[0].heir, 1);
});

test('swimming: no healing and no resting in the water', () => {
  const { g, dx, dy } = canalGame('cold');
  const p = g.player;
  g.move(dx, dy); g.move(dx, dy);
  assert.ok(g.inCanal());
  g.s.monsters = [];
  p.hp = 5;
  for (let t = 0; t < 100; t++) { g.wait(); if (!g.inCanal()) break; }
  assert.equal(p.hp, 5, 'healed in the water');
  assert.match(g.restStep(), /cannot rest in the water/);
  g.move(-dx, -dy); g.move(-dx, -dy);
  assert.ok(!g.inCanal());
  for (let t = 0; t < 100; t++) g.wait();
  assert.ok(p.hp > 5, 'no healing on the quay either');
});

test('swimming: setting the lantern down is refused in the water; a fished-out flask forgets its float', () => {
  const { g, dx, dy } = canalGame('setdown');
  const p = g.player;
  g.move(dx, dy);
  assert.equal(g.setLantern(), false);
  assert.ok(/Not while you are swimming/.test(g.s.log[g.s.log.length - 1].text));
  assert.equal(p.lantern, null);
  // An oil flask bobbing where you swim: pick it up, and it is plain oil again.
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  g.s.items.push(g.makeItem('oil', { x: p.x, y: p.y, float: 2 }));
  g.pickup();
  const fl = p.inv.find((it) => it.type === 'oil');
  assert.ok(fl);
  assert.equal(fl.float, undefined);
});

test('nave: Sir Hollowglass waits in the apse when he comes to the Nave', () => {
  let g = null;
  for (let k = 0; k < 20 && !g; k++) {
    const gg = new Game(reg); gg.newRun(`hg${k}`, botBuild(reg, `hg${k}`, {}));
    gg.enterLevel(12);
    if (gg.level.kind === 'nave') g = gg;
  }
  g.s.monsters = g.s.monsters.filter((q) => q.type !== 'hollowglass');
  const m = g.spawn('hollowglass', g.level.start.x + 3, g.level.start.y);
  g.waterLevelStart({ revisit: false });
  assert.ok(Math.abs(m.x - g.level.apse.x) <= 3 && Math.abs(m.y - g.level.apse.y) <= 3, `at ${m.x},${m.y}`);
});

test('determinism: the same seed builds the same canal and nave levels', () => {
  for (const [d, depth] of [[bw, 6], [nv, 11]]) {
    for (let s = 0; s < 20; s++) {
      const a = generateLevel(new Rng(77 + s), depth, MAX_DEPTH, reg, d), b = generateLevel(new Rng(77 + s), depth, MAX_DEPTH, reg, d);
      assert.deepEqual(a.tiles, b.tiles);
    }
  }
});

test('a mod can replace the Nave generator, and a broken one falls back', () => {
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [{ name: 't', setup(api) { api.addGenerator('nave', () => null); } }]);
  const lv = generateLevel(new Rng(3), 11, MAX_DEPTH, r, nv);
  assert.ok(['rooms', 'caves'].includes(lv.kind));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
