#!/usr/bin/env node
// Tests for the Chandlers' Ward map (roadmap group 5, item 1): src/gen/chandlers.js,
// registered by src/packs/districts.js. Crooked three-wide streets, packed
// building shells, a dry fountain in a square, and a market yard where the
// Tallow Exchange fits. Run with: node tools/test-ward.mjs
import assert from 'node:assert/strict';
import { Game, MAX_DEPTH } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { T, TILE, walkable } from '../src/tiles.js';
import { Rng, hashSeed } from '../src/rng.js';
import { districtAt, districtById } from '../src/data/districts.js';
import { LANDMARKS } from '../src/data/landmarks.js';
import { WARD } from '../src/gen/chandlers.js';
import { makeRegistry, Bot, botBuild } from './sim.mjs';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS } from '../src/ui-help.js';
import { WHATS_NEW, whatsNewLines } from '../src/ui-whatsnew.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
}
const ward = districtById('chandlers');
function sound(lv) {
  const d = distanceMap(lv, lv.start.x, lv.start.y);
  for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i]) && d[i] < 0) return `cut off at ${i % lv.w},${(i / lv.w) | 0}`;
  if (lv.stairs && d[idx(lv, lv.stairs.x, lv.stairs.y)] < 0) return 'stairs unreachable';
  return null;
}
// The generator's own output, copied as it returns (before landmarks, umbral ground and stairs).
function rawLevels(count, prefix = 'ward') {
  const real = reg.generators.chandlers, out = [];
  const r2 = { ...reg, generators: { ...reg.generators, chandlers: (rng, d, ctx) => { const lv = real(rng, d, ctx); out.push(lv && { ...lv, tiles: lv.tiles.slice(), rooms: lv.rooms?.map((r) => ({ ...r })) }); return lv; } } };
  for (let s = 0; s < count; s++) { const depth = 3 + (s % 3); generateLevel(new Rng(hashSeed(`${prefix}-${s}`)), depth, MAX_DEPTH, r2, districtAt(depth)); }
  return out;
}

test('the Chandlers’ Ward has its own generator, registered like the others', () => {
  assert.equal(ward.gen, 'chandlers');
  assert.deepEqual(ward.depths, [3, 5]);
  assert.equal(typeof reg.generators.chandlers, 'function');
  for (const id of ['cellarways', 'bellwater', 'nave']) assert.equal(typeof reg.generators[id], 'function', id);
});

test('300 levels on depths 3-5: joined up, stairs both ways, mostly the ward (the rest caves)', () => {
  const kinds = {};
  for (let s = 0; s < 300; s++) {
    const depth = 3 + (s % 3);
    const lv = generateLevel(new Rng(hashSeed(`w-${s}`)), depth, MAX_DEPTH, reg, districtAt(depth));
    kinds[lv.kind] = (kinds[lv.kind] || 0) + 1;
    assert.equal(sound(lv), null, `seed ${s} depth ${depth}`);
    assert.ok(lv.stairs, 'stairs down');
    assert.equal(lv.tiles[idx(lv, lv.start.x, lv.start.y)], T.UPSTAIRS);
    if (lv.kind !== 'ward') continue;
    const d = distanceMap(lv, lv.start.x, lv.start.y);
    assert.ok(d[idx(lv, lv.stairs.x, lv.stairs.y)] >= 25, `stairs a fair walk from the start (seed ${s})`);
  }
  assert.equal((kinds.ward || 0) + (kinds.caves || 0), 300, JSON.stringify(kinds));
  assert.ok(kinds.ward >= 250, `ward ${kinds.ward} of 300`);
  assert.ok(kinds.caves >= 10, `caves now and then, as the district's cavesChance says (${kinds.caves})`);
});

test('the generator itself never fails or makes an unsound level (no silent fallback to rooms)', () => {
  const raw = rawLevels(600, 'raw');
  assert.ok(raw.length >= 500);
  assert.equal(raw.filter((lv) => !lv).length, 0, 'never null');
  for (const lv of raw) assert.equal(sound(lv), null);
});

test('packed buildings: many shells, each a rectangle of floor in its walls, with a way in', () => {
  let shells = 0, n = 0, doors = 0;
  for (const lv of rawLevels(90, 'pack')) {
    if (lv.kind !== 'ward') continue;
    n++;
    const houses = lv.rooms.filter((r) => !r.keep);
    shells += houses.length;
    assert.ok(houses.length >= 10, `${houses.length} buildings`);
    for (const r of houses) {
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) assert.ok([T.FLOOR, T.RUBBLE].includes(lv.tiles[idx(lv, x, y)]), `inside ${x},${y}`);
      // Walls all round, apart from its doorways.
      let ways = 0;
      for (let x = r.x - 1; x <= r.x + r.w; x++) for (const y of [r.y - 1, r.y + r.h]) { const t = lv.tiles[idx(lv, x, y)]; if (t !== T.WALL) { ways++; assert.ok([T.DOOR, T.OPEN, T.RUBBLE].includes(t), `wall at ${x},${y} is ${t}`); } }
      for (let y = r.y; y < r.y + r.h; y++) for (const x of [r.x - 1, r.x + r.w]) { const t = lv.tiles[idx(lv, x, y)]; if (t !== T.WALL) { ways++; assert.ok([T.DOOR, T.OPEN, T.RUBBLE].includes(t), `wall at ${x},${y} is ${t}`); } }
      assert.ok(ways >= 1, 'a way in');
      doors += ways;
    }
  }
  assert.ok(n >= 75);
  assert.ok(shells / n >= 25, `about ${Math.round(shells / n)} buildings a level`);
  assert.ok(doors / shells >= 1 && doors / shells < 2.5, 'about one or two doorways each');
});

test('streets are three wide: every open cell outside the buildings is in an open 3x3', () => {
  for (const lv of rawLevels(60, 'street')) {
    if (lv.kind !== 'ward') continue;
    const inRoom = (x, y) => lv.rooms.some((r) => !r.keep && x >= r.x - 1 && y >= r.y - 1 && x <= r.x + r.w && y <= r.y + r.h);
    const open = (x, y) => x >= 0 && y >= 0 && x < lv.w && y < lv.h && walkable(lv.tiles[idx(lv, x, y)]);
    const nearDoor = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => [T.DOOR, T.OPEN, T.RUBBLE].includes(lv.tiles[idx(lv, x + dx, y + dy)]) && inRoom(x + dx, y + dy));
    let bad = 0, cells = 0;
    for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) {
      if (!open(x, y) || inRoom(x, y) || nearDoor(x, y)) continue;
      cells++;
      let ok = false;
      for (let oy = -2; oy <= 0 && !ok; oy++) for (let ox = -2; ox <= 0 && !ok; ox++) {
        let all = true;
        for (let dy = 0; dy < 3 && all; dy++) for (let dx = 0; dx < 3 && all; dx++) { const X = x + ox + dx, Y = y + oy + dy; all = open(X, Y) || (X >= 0 && Y >= 0 && X < lv.w && Y < lv.h && lv.tiles[idx(lv, X, Y)] === T.FOUNTAIN); }
        ok = all;
      }
      if (!ok) bad++;
    }
    assert.ok(cells > 300, 'plenty of street');
    assert.ok(bad <= 4, `${bad} street cells narrower than three (of ${cells})`);
  }
});

test('the square: a dry fountain (3x3, blocks the way, not the view) with open ground round it', () => {
  assert.equal(TILE[T.FOUNTAIN].walk, false);
  assert.equal(TILE[T.FOUNTAIN].see, true);
  assert.ok(TILE[T.FOUNTAIN].glyph && TILE[T.FOUNTAIN].desc && TILE[T.FOUNTAIN].name === 'dry fountain');
  for (const lv of rawLevels(60, 'square')) {
    if (lv.kind !== 'ward') continue;
    const { square, yard } = lv.ward;
    const f = square.fountain;
    let n = 0;
    for (const t of lv.tiles) if (t === T.FOUNTAIN) n++;
    assert.equal(n, 9);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) assert.equal(lv.tiles[idx(lv, f.x + dx, f.y + dy)], T.FOUNTAIN);
    // A ring of open ground round the basin.
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === 2) assert.ok(walkable(lv.tiles[idx(lv, f.x + dx, f.y + dy)]));
    assert.ok(square.w >= WARD.plaza.w[0] && square.h >= WARD.plaza.h[0]);
    assert.ok(lv.rooms.some((r) => r.square && r.keep) && lv.rooms.some((r) => r.yard && r.keep), 'the square and the yard are kept rooms');
    assert.equal(yard.w, WARD.yard.w); assert.equal(yard.h, WARD.yard.h);
  }
});

test('special rooms never carve over a kept room (the square, the yard)', () => {
  let specials = 0;
  for (let s = 0; s < 200; s++) {
    const depth = 3 + (s % 3);
    const lv = generateLevel(new Rng(hashSeed(`sp-${s}`)), depth, MAX_DEPTH, { ...reg, landmarksUsed: null }, districtAt(depth));
    if (lv.kind !== 'ward') continue;
    for (const sp of lv.specials.filter((r) => r.id !== 'landmark')) {
      specials++;
      for (const k of lv.rooms.filter((r) => r.keep)) assert.ok(!(sp.x < k.x + k.w && sp.x + sp.w > k.x && sp.y < k.y + k.h && sp.y + sp.h > k.y), `special ${sp.id} over a kept room (seed ${s})`);
    }
  }
  assert.ok(specials > 30, `${specials} special rooms seen`);
});

test('the Tallow Exchange and Saint Ivo’s Steps always fit (forced, 300 seeds each)', () => {
  for (const id of ['tallow_exchange', 'ivo_steps']) {
    const def = LANDMARKS.find((d) => d.id === id);
    let wardN = 0, placed = 0;
    for (let s = 0; s < 300; s++) {
      const depth = 3 + (s % 3);
      const content = { ...reg, landmarks: [{ ...def, chance: 1 }], landmarksUsed: [] };
      const lv = generateLevel(new Rng(hashSeed(`fit-${id}-${s}`)), depth, MAX_DEPTH, content, ward);
      assert.equal(sound(lv), null, `${id} seed ${s}`);
      if (lv.kind !== 'ward') continue;
      wardN++;
      if (!lv.landmark) continue;
      placed++;
      const lm = lv.landmark, inside = (p) => p.x >= lm.x && p.y >= lm.y && p.x < lm.x + lm.w && p.y < lm.y + lm.h;
      assert.ok(!inside(lv.stairs) && !inside(lv.start), `${id} seed ${s}`);
    }
    assert.equal(placed, wardN, `${id} fitted ${placed} of ${wardN} ward levels`);
  }
});

test('a city lamp stands on every ward level, in reach and cutting nothing off (60 runs x depths 3-5)', () => {
  let n = 0;
  for (let k = 0; k < 60; k++) {
    const g = new Game(reg);
    g.newRun(`ward-lamp-${k}`, 'wanderer');
    for (const d of [3, 4, 5]) {
      g.enterLevel(d, { arrive: 'down' });
      const lv = g.level;
      if (lv.kind !== 'ward') continue;
      n++;
      assert.ok(lv.lamp, `a lamp on depth ${d} (run ${k})`);
      assert.equal(lv.tiles[idx(lv, lv.lamp.x, lv.lamp.y)], T.LAMP_DEAD);
    }
  }
  assert.ok(n >= 150, `${n} ward levels`);
});

test('determinism: the same seed builds the same ward', () => {
  const a = generateLevel(new Rng(hashSeed('same')), 4, MAX_DEPTH, reg, ward);
  const b = generateLevel(new Rng(hashSeed('same')), 4, MAX_DEPTH, reg, ward);
  assert.deepEqual(a.tiles, b.tiles);
  assert.deepEqual(a.ward, b.ward);
});

test('save and load: a ward level, its fountain and its square and yard come back the same', () => {
  const g = new Game(reg);
  let lv = null;
  for (let k = 0; k < 20 && lv?.kind !== 'ward'; k++) { g.newRun(`ward-save-${k}`, 'wanderer'); g.enterLevel(4, { arrive: 'down' }); lv = g.level; }
  assert.equal(lv.kind, 'ward');
  g.enterLevel(5, { arrive: 'down' }); // leave it behind: kept levels are packed
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  g2.enterLevel(4, { arrive: 'up' });
  assert.deepEqual(g2.level.ward, lv.ward);
  assert.deepEqual(g2.level.tiles, lv.tiles);
  assert.equal(g2.level.tiles.filter((t) => t === T.FOUNTAIN).length, 9);
  // And the level you stand on.
  const g3 = new Game(reg, JSON.parse(JSON.stringify(g2)));
  assert.deepEqual(g3.level.tiles, g2.level.tiles);
  assert.deepEqual(g3.level.ward, lv.ward);
});

test('the bot gets through ward levels (no stuck runs on depths 3-5)', () => {
  let levels = 0;
  for (let k = 0; k < 6; k++) {
    const g = new Game(reg);
    g.newRun(`ward-bot-${k}`, botBuild(reg, `ward-bot-${k}`, { calling: 'wanderer' }));
    g.enterLevel(3, { arrive: 'down' });
    const bot = new Bot(g);
    for (let step = 0; step < 6000 && !g.s.over && g.s.depth <= 5; step++) {
      if (g.player.hp < g.player.maxHp / 3) g.player.hp = g.player.maxHp; // keep it alive: this is about the map
      bot.step();
    }
    assert.ok(g.s.over || g.s.depth > 5, `run ${k} stuck on depth ${g.s.depth} at turn ${g.s.turn}`);
    levels++;
  }
  assert.equal(levels, 6);
});

// What the hint teaches, checked: three hunting goblins in the street. Standing
// in the doorway, more than one reaches you; standing just inside, they have
// to come through the door, so it is usually one (other ways into the
// shop, or one slipping past, can still make two).
test('the doorway lesson holds: just inside a shop door, usually no more than one foe at you; in the doorway, several', () => {
  const run = (inside) => {
    let trials = 0, multi = 0;
    for (let k = 0; k < 40; k++) {
      const g = new Game(reg);
      g.newRun(`door-${k}`, 'wanderer');
      g.enterLevel(4, { arrive: 'down' });
      const lv = g.level, W = lv.w;
      if (lv.kind !== 'ward') continue;
      let door = null;
      for (let i = 0; i < lv.tiles.length && !door; i++) {
        if (lv.tiles[i] !== T.DOOR) continue;
        const x = i % W, y = (i / W) | 0;
        for (const dy of [-1, 1]) {
          const street = [1, 2].every((r) => [-1, 0, 1].every((dx) => TILE[lv.tiles[(y + r * dy) * W + x + dx]]?.walk));
          if (street && TILE[lv.tiles[(y - dy) * W + x]]?.walk) { door = { x, y, dy }; break; }
        }
      }
      if (!door) continue;
      g.s.monsters = []; g.s.wanderers = 1e9; lv.traps = [];
      lv.tiles[door.y * W + door.x] = T.OPEN;
      const p = g.player;
      p.x = door.x; p.y = inside ? door.y - door.dy : door.y;
      p.hp = p.maxHp = 999;
      for (const dx of [-1, 0, 1]) { const m = g.spawn('goblin', door.x + dx, door.y + 3 * door.dy, { asleep: false }); if (m) m.hunting = true; }
      g.lightDirty(); g.afterMove();
      for (let t = 0; t < 10; t++) {
        g.wait();
        if (g.s.monsters.filter((m) => m.hp > 0 && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) === 1).length > 1) { multi++; break; }
      }
      trials++;
    }
    return { trials, multi };
  };
  const inDoor = run(false), inside = run(true);
  assert.ok(inDoor.trials >= 10 && inside.trials >= 10, JSON.stringify({ inDoor, inside }));
  assert.ok(inDoor.multi / inDoor.trials > 0.7, `in the doorway several reach you (${inDoor.multi}/${inDoor.trials})`);
  assert.ok(inside.multi / inside.trials < 0.3, `just inside, usually no more than one (${inside.multi}/${inside.trials})`);
});

test('teaching: the ward hint fires with a hunter in view on a ward level only; help and What’s new say it', () => {
  const hint = HINTS.find((h) => h.id === 'ward');
  assert.ok(hint && /just inside/.test(hint.text) && !/only one thing/.test(hint.text));
  const g = new Game(reg);
  let k = 0;
  do { g.newRun(`ward-hint-${k++}`, 'wanderer'); g.enterLevel(3, { arrive: 'down' }); } while (g.level.kind !== 'ward' && k < 20);
  const p = g.player;
  g.s.monsters = [];
  assert.equal(hint.when(g, { t: 'tick' }), false, 'nothing hunting');
  const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => g.walkableAt(x, y));
  const m = g.spawn('goblin', spot[0], spot[1], { asleep: false });
  m.hunting = true;
  g.lightDirty(); g.afterMove();
  assert.equal(hint.when(g, { t: 'tick' }), true);
  g.level.kind = 'rooms';
  assert.equal(hint.when(g, { t: 'tick' }), false, 'not off the ward');
  g.level.kind = 'ward';
  const city = HELP_TABS.find((t) => t.id === 'city');
  assert.ok(/Chandlers’ Ward: fight just inside a shop’s <b>door<\/b>/.test(city.html({}))); // round ten trimmed it (the City tab is at its word limit)
  const line = WHATS_NEW.find((b) => b.id === 'districts');
  assert.ok(/Chandlers’ Ward/.test(line.text) && whatsNewLines().includes(line));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
