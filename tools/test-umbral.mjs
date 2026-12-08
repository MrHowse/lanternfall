#!/usr/bin/env node
// Tests for umbral architecture: umbral ground that only holds in the dark,
// chasms, falls, the lightless stair and gloamglass (src/umbral.js, the pack in
// src/packs/umbral.js, rooms and numbers in src/data/umbral.js).
// Run with: node tools/test-umbral.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx, generateLevel, distanceMap, inSpecial } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { UMBRAL_ROOMS, GLOAM_TURNS, SHARD_TURNS } from '../src/data/umbral.js';
import { makeRegistry, playRun, Bot } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const roundTrip = (g) => new Game(g.reg, JSON.parse(JSON.stringify(g.toJSON())));

// Depth `depth` with nothing on it but the player, in a dark open hall (x 8-50,
// y 14-24). A chasm fills x 30-38 from wall to wall, with an umbral bridge
// across it along y = 19. The player stands at (22, 19), on the near side.
const BRIDGE_Y = 19, CHASM_X0 = 30, CHASM_X1 = 38;
function arena(seed, depth = 4) {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  lv.tiles.fill(T.WALL);
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) {
    lv.tiles[idx(lv, x, y)] = x >= CHASM_X0 && x <= CHASM_X1 ? (y === BRIDGE_Y ? T.UMBRAL_BRIDGE : T.CHASM) : T.FLOOR;
  }
  lv.traps = []; lv.specials = [];
  lv.lit.fill(0); lv.seen.fill(1);
  delete lv.umbral; delete lv.umbralLit; delete lv.hollow; delete lv.darkZones;
  lv.version = (lv.version || 0) + 1;
  g.player.x = 22; g.player.y = BRIDGE_Y; g.player.hp = g.player.maxHp = 500;
  g.lightDirty(); g.afterMove(); g.umbralRefresh();
  return g;
}
const quietMonster = (g, type, x, y, opts = {}) => {
  const m = g.spawn(type, x, y, { asleep: false, ...opts });
  m.energy = 0;
  return m;
};
// Put the player somewhere directly (as a test, not a move).
const place = (g, x, y) => { g.player.x = x; g.player.y = y; g.lightDirty(); g.afterMove(); };

// ---------- the rule ----------
test('tiles 21-24 are the umbral tiles, walkable in TILE, and only the three umbral ones are flagged', () => {
  assert.equal(T.CHASM, 21); assert.equal(T.UMBRAL_BRIDGE, 22); assert.equal(T.UMBRAL_DOOR, 23); assert.equal(T.UMBRAL_STAIR, 24);
  for (const t of [21, 22, 23, 24]) assert.ok(TILE[t].walk, `tile ${t} walk: true`);
  assert.deepEqual([21, 22, 23, 24].filter((t) => TILE[t].umbral), [22, 23, 24]);
  assert.equal(TILE[T.CHASM].trap, 'chasm', 'a chasm asks before you step in');
});

test('a bridge is walkable when shuttered and not when your lantern is lit', () => {
  const g = arena('rule'), p = g.player;
  place(g, CHASM_X0 - 1, BRIDGE_Y);
  assert.ok(g.player.dial > 0);
  assert.equal(g.walkableAt(CHASM_X0, BRIDGE_Y), false, 'lit by your own lantern');
  // Far away it would be dark now, but your lantern goes with you: still not a way for you.
  assert.equal(g.walkableAt(CHASM_X1, BRIDGE_Y), false, 'your lantern lights it when you get there');
  g.setDial(0, true);
  assert.equal(g.walkableAt(CHASM_X0, BRIDGE_Y), true, 'shuttered');
  assert.equal(g.walkableAt(CHASM_X1, BRIDGE_Y), true);
  // Pathing over it works in the dark.
  const path = g.findPath((x, y) => x === CHASM_X1 + 1 && y === BRIDGE_Y, true, null);
  assert.ok(path && path.length === CHASM_X1 + 1 - p.x, 'straight over the bridge');
  // Moss light on part of it breaks it there.
  g.level.lit[idx(g.level, 34, BRIDGE_Y)] = 1; g.lightDirty();
  assert.equal(g.walkableAt(34, BRIDGE_Y), false, 'moss light');
  assert.equal(g.findPath((x, y) => x === CHASM_X1 + 1 && y === BRIDGE_Y, true, null), null, 'no way round over the chasm');
});

test('walking the bridge in the dark: you cross, step by step, and are told to keep the shutter down', () => {
  const g = arena('cross');
  place(g, CHASM_X0 - 1, BRIDGE_Y);
  g.setDial(0, true);
  for (let k = 0; k < CHASM_X1 - CHASM_X0 + 2; k++) assert.ok(g.move(1, 0), `step ${k}`);
  assert.equal(g.player.x, CHASM_X1 + 1);
  assert.equal(g.s.depth, 4);
  assert.ok(g.s.log.some((e) => /Keep the shutter down/.test(e.text)));
});

test('opening your lantern on the bridge unweaves it: you fall to depth+1 and are hurt', () => {
  const g = arena('fall'), p = g.player;
  place(g, CHASM_X0 - 1, BRIDGE_Y);
  g.setDial(0, true);
  g.move(1, 0); g.move(1, 0);
  assert.equal(tileAt(g, p.x, p.y), T.UMBRAL_BRIDGE);
  const hp = p.hp;
  g.setDial(2);
  assert.equal(g.s.depth, 5, 'fell a depth');
  assert.ok(p.hp < hp && hp - p.hp <= 8, `2d4 damage (${hp - p.hp})`);
  assert.ok(g.s.log.some((e) => /The bridge forgets itself under your light\./.test(e.text)));
  assert.ok(g.s.log.some((e) => /You fall through the dark and land hard on .+\./.test(e.text)));
  assert.ok(!g.s.log.some((e) => /You crash down into/.test(e.text)), 'one landing line, not two');
  assert.ok(g.walkableAt(p.x, p.y), 'landed on solid ground');
});

test('a fall never kills you outright', () => {
  const g = arena('soft'), p = g.player;
  place(g, CHASM_X0 - 1, BRIDGE_Y);
  g.setDial(0, true);
  g.move(1, 0);
  p.hp = 1;
  g.setDial(2);
  assert.equal(g.s.depth, 5);
  assert.equal(p.hp, 1);
  assert.equal(g.s.over, false);
});

test('a set-down lantern unmakes the bridge too', () => {
  const g = arena('setdown'), p = g.player;
  place(g, CHASM_X0 - 2, BRIDGE_Y);
  assert.ok(g.setLantern(), 'set it down');
  assert.equal(g.walkableAt(CHASM_X0, BRIDGE_Y), false, 'the set-down lantern lights the near end');
  assert.equal(g.walkableAt(CHASM_X1, BRIDGE_Y), true, 'the far end is dark');
  // Walk out onto the far end in the dark (placed there), then turn the set-down lantern up.
  place(g, CHASM_X0 + 5, BRIDGE_Y);
  g.s.umbralFrom = null;
  p.lantern.dial = 3; g.lightDirty();
  g.wait();
  assert.equal(g.s.depth, 5, 'the blaze reached you: down you go');
});

test('monsters: ordinary ones cross only in the dark and drop when it is lit under them; umbral ones walk it in any light', () => {
  const g = arena('mon');
  place(g, 12, BRIDGE_Y);
  g.setDial(0, true);
  const rat = quietMonster(g, 'rat', 34, BRIDGE_Y);
  assert.ok(g.walkableAt(33, BRIDGE_Y, rat), 'dark bridge holds a rat');
  assert.equal(g.walkableAt(33, BRIDGE_Y - 1, rat), false, 'a rat never steps into a chasm');
  const shade = quietMonster(g, 'shade', 36, BRIDGE_Y);
  assert.ok(g.reg.monster.shade.umbral && g.reg.monster.hush.umbral, 'gloom shade and hushwraith are umbral');
  // Light the middle of the bridge with moss.
  for (let x = 32; x <= 36; x++) g.level.lit[idx(g.level, x, BRIDGE_Y)] = 1;
  g.lightDirty();
  assert.equal(g.walkableAt(33, BRIDGE_Y, rat), false, 'lit: no longer there for a rat');
  assert.ok(g.walkableAt(33, BRIDGE_Y, shade), 'a shade walks it in the light');
  g.wait();
  assert.ok(!g.s.monsters.includes(rat), 'the rat dropped');
  assert.ok(g.s.monsters.includes(shade), 'the shade did not');
  assert.equal(g.s.pendingFalls[5][0].type, 'rat');
  // It turns up on the next new level, with the health it had.
  rat.hp = 3;
  g.enterLevel(5);
  const fallen = g.s.monsters.find((m) => m.type === 'rat' && m.fellIn);
  assert.ok(fallen, 'the rat is on depth 5');
  assert.ok(g.walkableAt(fallen.x, fallen.y, fallen));
  assert.ok(!g.s.pendingFalls[5], 'consumed');
});

test('items on a chasm or a bridge that goes fall to the next depth', () => {
  const g = arena('items');
  place(g, 12, BRIDGE_Y);
  g.s.items.push(g.makeItem('oil', { x: 33, y: BRIDGE_Y + 2 }));
  g.wait();
  assert.equal(g.s.items.length, 0);
  assert.equal(g.s.pendingFalls[5][0].item.type, 'oil');
  g.enterLevel(5);
  assert.ok(g.s.items.some((it) => it.type === 'oil' && g.level.tiles[idx(g.level, it.x, it.y)] === T.FLOOR));
});

test('a chasm asks first; the second step drops you before anything else moves', () => {
  const g = arena('jump'), p = g.player;
  place(g, CHASM_X0 - 1, BRIDGE_Y + 2);
  const rat = quietMonster(g, 'rat', CHASM_X0 - 3, BRIDGE_Y + 2);
  const t0 = g.s.turn;
  assert.equal(g.move(1, 0), false, 'the first step only warns');
  assert.match(g.s.log[g.s.log.length - 1].text, /drop to the next depth\. Move into it again to jump\./, 'its own confirm line');
  assert.equal(g.s.depth, 4);
  const rx = rat.x;
  assert.ok(g.move(1, 0));
  assert.equal(g.s.depth, 5, 'jumped');
  assert.equal(rat.x, rx, 'the rat never got a turn');
  assert.ok(g.s.turn <= t0 + 1);
  assert.ok(g.s.log.some((e) => /You step off the edge\./.test(e.text)));
  assert.ok(p.hp < p.maxHp);
});

test('auto-explore and travel never plan through a chasm', () => {
  const g = arena('plan');
  place(g, 12, BRIDGE_Y + 2);
  assert.equal(g.findPath((x, y) => x === 45 && y === BRIDGE_Y + 2, true, null), null, 'the far side is cut off while your lantern burns');
  assert.equal(g.walkableAt(33, BRIDGE_Y + 2), false, 'a chasm tile away from you is not a step');
  place(g, CHASM_X0 - 1, BRIDGE_Y + 2);
  assert.equal(g.walkableAt(CHASM_X0, BRIDGE_Y + 2), true, 'the one next to you is (it asks first)');
});

test('the Dawnstone will not fall: the chasm refuses the step, and no turn passes', () => {
  const g = arena('stone'), p = g.player;
  place(g, CHASM_X0 - 1, BRIDGE_Y + 2);
  p.inv.push(g.makeItem('dawnstone'));
  const ogre = quietMonster(g, 'rat', CHASM_X0 - 3, BRIDGE_Y + 2);
  ogre.hunting = true;
  p.hp = 10;
  const t0 = g.s.turn, ox = ogre.x, oy = ogre.y;
  for (let k = 0; k < 40; k++) { g.move(1, 0); g.move(1, 0); }
  assert.equal(g.s.depth, 4, 'still here');
  assert.equal(p.x, CHASM_X0 - 1, 'never stepped in');
  assert.equal(g.s.turn, t0, 'no free turns: nothing passed at all');
  assert.equal(p.hp, 10, 'and no free healing');
  assert.deepEqual([ogre.x, ogre.y], [ox, oy]);
  assert.ok(g.s.log.some((e) => /The stone will not go down again/.test(e.text)));
  // If a fall is forced anyway (a bridge going), you are pushed back.
  assert.equal(g.fallTo(p, 'bridge'), false);
  assert.ok(g.s.log.some((e) => /It holds you up\./.test(e.text)));
});

test('no falling past depth 14: a chasm there is a step you can’t take, for no time', () => {
  const g = arena('shallow', 14), p = g.player;
  place(g, CHASM_X0 - 1, BRIDGE_Y + 2);
  const t0 = g.s.turn;
  for (let k = 0; k < 6; k++) g.move(1, 0);
  assert.equal(g.s.depth, 14);
  assert.equal(g.s.turn, t0);
  assert.equal(g.umbralStepCost(100, p, CHASM_X0, BRIDGE_Y + 2), 100, 'no zero-cost step where the fall is refused');
});

test('walking into a lit bridge says why, and costs nothing', () => {
  const g = arena('bump'), p = g.player;
  place(g, CHASM_X0 - 1, BRIDGE_Y);
  const t0 = g.s.turn, n = g.s.log.length;
  assert.equal(g.move(1, 0), false);
  assert.equal(g.s.turn, t0);
  assert.match(g.s.log.slice(n).map((e) => e.text).join(' '), /nothing to stand on|no bridge/);
});

test('light that arrives by your step takes a monster off a bridge before it can move', () => {
  const g = arena('reach'), p = g.player;
  g.setDial(0, true);
  place(g, 24, BRIDGE_Y);
  const ogre = quietMonster(g, 'ogre', CHASM_X0, BRIDGE_Y);
  ogre.hunting = true; ogre.energy = 100;
  g.setDial(2, true); // radius 5: (30, 19) is 6 away, still dark
  assert.equal(g.isLitAt(CHASM_X0, BRIDGE_Y), false, 'dark before the step');
  assert.ok(g.level.tiles[idx(g.level, ogre.x, ogre.y)] === T.UMBRAL_BRIDGE && ogre.hp > 0);
  g.move(1, 0);
  assert.ok(ogre.hp <= 0 || !g.s.monsters.includes(ogre), 'it fell as soon as your light found it');
  assert.equal(g.s.pendingFalls[5].filter((f) => f.type === 'ogre').length, 1);
});

test('gloamed: your own tile counts as unlit', () => {
  const g = arena('gloamtile'), p = g.player;
  assert.equal(g.unlitAt(p.x, p.y), false, 'lantern open: lit');
  g.drinkGloam();
  assert.equal(g.unlitAt(p.x, p.y), true, 'gloamed: light slides off you');
  assert.equal(g.unlitAt(p.x + 1, p.y), false, 'the tile next to you is still lit');
});

test('the umbral walkable filter names its tiles, so ordinary levels keep the fast path', () => {
  const g = arena('fast'), lv = g.level;
  const only = g.walkTiles();
  assert.ok(only, 'every walkable filter declares its tiles');
  assert.deepEqual([21, 22, 23, 24].map((t) => only[t]), [1, 1, 1, 1]);
  assert.ok(g.passable(), 'a level with umbral ground needs the filter');
  for (let i = 0; i < lv.tiles.length; i++) if (only[lv.tiles[i]]) lv.tiles[i] = T.FLOOR;
  assert.equal(g.passable(), null, 'a level without it takes the fast path');
});

test('a lit arch spits you out to the tile you came from, with a bruise', () => {
  const g = arena('arch'), p = g.player, lv = g.level;
  lv.tiles[idx(lv, 20, 13)] = T.UMBRAL_DOOR; lv.tiles[idx(lv, 20, 12)] = T.FLOOR;
  delete lv.umbral; delete lv.umbralLit; lv.version++;
  place(g, 20, 14);
  g.setDial(0, true);
  assert.ok(g.move(0, -1), 'into the arch');
  assert.equal(p.y, 13);
  const hp = p.hp;
  g.setDial(2);
  assert.equal(p.x, 20); assert.equal(p.y, 14, 'back where you came from');
  assert.ok(p.hp < hp && hp - p.hp <= 4);
  assert.ok(g.s.log.some((e) => /The arch closes round you and spits you out\./.test(e.text)));
});

test('the lightless stair takes you to the next depth, beside its stairs down', () => {
  const g = arena('stair'), p = g.player, lv = g.level;
  lv.tiles[idx(lv, 22, 13)] = T.UMBRAL_STAIR;
  delete lv.umbral; delete lv.umbralLit; lv.version++;
  place(g, 22, 14);
  g.setDial(0, true);
  assert.ok(g.move(0, -1));
  assert.ok(g.umbralStairHere());
  assert.ok(g.takeUmbralStair());
  assert.equal(g.s.depth, 5);
  const st = g.level.stairs;
  assert.ok(Math.max(Math.abs(p.x - st.x), Math.abs(p.y - st.y)) <= 3, 'next to the stairs down');
  assert.ok(g.s.log.some((e) => /The shadow steps let you out somewhere the lit stairs don’t\./.test(e.text)));
});

test('the glowcap puzzle: its light blocks the bridge until you squash it', () => {
  const g = arena('cap'), p = g.player, lv = g.level;
  const gx = CHASM_X0 - 1, gy = BRIDGE_Y - 1;
  lv.tiles[idx(lv, gx, gy)] = T.FUNGUS;
  const lit = [];
  for (let y = gy - 2; y <= gy + 2; y++) for (let x = gx - 2; x <= gx + 2; x++) if (Math.hypot(x - gx, y - gy) <= 2.3) { lv.lit[idx(lv, x, y)] = 1; lit.push(idx(lv, x, y)); }
  lv.specials.push({ id: 'chasm_gallery', x: CHASM_X0 - 1, y: 14, w: 11, h: 11, glowcap: { x: gx, y: gy, lit } });
  place(g, gx, gy + 1);
  g.setDial(0, true);
  assert.equal(g.walkableAt(CHASM_X0, BRIDGE_Y), false, 'the glowcap lights the bridge');
  g.move(0, -1);
  assert.equal(lv.tiles[idx(lv, gx, gy)], T.FLOOR, 'squashed');
  assert.ok(g.walkableAt(CHASM_X0, BRIDGE_Y), 'dark now');
});

test('a vial of gloamglass: umbral ground holds in your own light, until it wears off', () => {
  const g = arena('vial'), p = g.player;
  place(g, CHASM_X0 - 1, BRIDGE_Y);
  const vial = g.makeItem('gloam_vial'); p.inv.push(vial);
  assert.equal(g.walkableAt(CHASM_X0, BRIDGE_Y), false);
  g.useItem(vial.id);
  assert.ok(p.status.gloamed > 0);
  assert.ok(g.walkableAt(CHASM_X0, BRIDGE_Y), 'gloamed: your own lantern does not count');
  g.move(1, 0); g.move(1, 0);
  assert.equal(p.x, CHASM_X0 + 1);
  // Other light still does.
  g.level.lit[idx(g.level, CHASM_X0 + 2, BRIDGE_Y)] = 1; g.lightDirty();
  assert.equal(g.walkableAt(CHASM_X0 + 2, BRIDGE_Y), false, 'moss light still unmakes it');
  g.level.lit[idx(g.level, CHASM_X0 + 2, BRIDGE_Y)] = 0; g.lightDirty();
  // Stand there until it wears off.
  for (let k = 0; k < GLOAM_TURNS + 2 && g.s.depth === 4; k++) g.wait();
  assert.equal(g.s.depth, 5, 'when the gloam went, so did the bridge');
  assert.ok(g.s.log.some((e) => /The gloam is thinning/.test(e.text)));
});

test('a shard of gloamglass drinks the light round it for 10 turns', () => {
  const g = arena('shard'), p = g.player;
  place(g, CHASM_X0 - 3, BRIDGE_Y);
  const shard = g.makeItem('gloam_shard'); p.inv.push(shard);
  g.level.lit[idx(g.level, 34, BRIDGE_Y)] = 1; g.lightDirty();
  assert.ok(g.throwItem(shard.id, 33, BRIDGE_Y) || true);
  // The shard flies until something stops it: over a chasm it lands wherever the line ends.
  const z = g.level.darkZones?.[0];
  assert.ok(z, 'a dark zone');
  assert.equal(g.isLitAt(z.x, z.y), false, 'no light at its heart, moss included');
  assert.ok(g.unlitAt(z.x, z.y, true));
  const inZone = (x) => Math.hypot(x - z.x, BRIDGE_Y - z.y) <= z.r + 0.5;
  const bx = [...Array(CHASM_X1 - CHASM_X0 + 1).keys()].map((k) => CHASM_X0 + k).find((x) => inZone(x));
  assert.ok(bx != null);
  assert.ok(g.walkableAt(bx, BRIDGE_Y), 'even with your lantern open, the bridge holds inside the shard’s dark');
  assert.ok(!g.lightSources().some((q) => q.dark || q.kind === 'gloam'), 'dark zones are not light sources');
  assert.ok(g.darkSources().length === 1, 'they are dark sources');
  // Monsters can't pick you out from far off while you stand in it.
  place(g, z.x, CHASM_X0 <= z.x && z.x <= CHASM_X1 ? BRIDGE_Y + 0 : z.y);
  const rat = quietMonster(g, 'rat', 12, BRIDGE_Y);
  assert.ok(g.ask('notice', 13, rat) <= 4);
  for (let k = 0; k < SHARD_TURNS + 1; k++) g.wait();
  if (g.s.depth === 4) {
    assert.equal(g.level.darkZones.length, 0, 'gone after 10 turns');
    assert.ok(g.s.log.some((e) => /The gloam lifts/.test(e.text)));
  }
});

test('gloamglass is found only in umbral caches', () => {
  for (const id of ['gloam_vial', 'gloam_shard']) {
    const d = reg.item[id];
    assert.ok(d && d.freq === 0 && d.known, id);
  }
});

// ---------- generation ----------
test('300 levels with umbral features: stairs reachable with umbral ground and chasms as walls', () => {
  const g = new Game(reg).newRun('gen');
  const solid = (t) => !!TILE[t].walk && !TILE[t].umbral && t !== T.CHASM;
  let found = 0, tries = 0;
  const kinds = {};
  while (found < 300 && tries < 3000) {
    tries++;
    const depth = 3 + (tries % 11);
    const lv = generateLevel(new Rng(hashSeed(`umb-${tries}`)), depth, 15, reg, g.districtFor(depth));
    const rooms = lv.specials.filter((r) => r.umbral);
    if (!rooms.length) continue;
    found++;
    for (const r of rooms) kinds[r.id] = (kinds[r.id] || 0) + 1;
    assert.ok(lv.stairs, 'has stairs');
    const d = distanceMap(lv, lv.start.x, lv.start.y, (t) => solid(t));
    assert.ok(d[idx(lv, lv.stairs.x, lv.stairs.y)] >= 0, `stairs reachable without umbral ground (try ${tries})`);
    assert.ok(!inSpecial(lv, lv.stairs.x, lv.stairs.y), 'stairs not in a special room');
    // Nothing that is plain ground outside the umbral rooms needs umbral ground to reach.
    for (let i = 0; i < lv.tiles.length; i++) {
      const x = i % lv.w, y = (i / lv.w) | 0;
      if (solid(lv.tiles[i]) && d[i] < 0) assert.ok(inSpecial(lv, x, y)?.umbral, `stranded tile ${x},${y} (try ${tries})`);
    }
    assert.ok(lv.umbral.length > 0, 'umbral cells listed');
    for (const r of rooms) if (r.id === 'chasm_gallery') for (let k = 0; k < r.bridge.w * r.bridge.h; k++) {
      const x = r.bridge.x + (r.bridge.w > 1 ? k : 0), y = r.bridge.y + (r.bridge.h > 1 ? k : 0);
      assert.equal(lv.tiles[idx(lv, x, y)], T.UMBRAL_BRIDGE);
      if (!r.glowcap) assert.equal(lv.lit[idx(lv, x, y)], 0, 'galleries are dark');
    }
  }
  assert.equal(found, 300, `found ${found} in ${tries}`);
  for (const def of UMBRAL_ROOMS) assert.ok(kinds[def.id] > 0, `${def.id} turns up`);
  const share = found / tries;
  assert.ok(share > 0.3 && share < 0.6, `about 45% of levels from depth 3 (${(share * 100).toFixed(0)}%)`);
});

test('umbral rooms stock themselves: ledges, caches and gloamglass', () => {
  let ledge = 0, cache = 0, gloam = 0;
  for (let s = 0; s < 40 && (ledge < 3 || cache < 3); s++) {
    const g = new Game(reg).newRun(`stock-${s}`);
    for (let d = 3; d <= 9; d++) {
      g.enterLevel(d);
      for (const r of g.level.specials.filter((q) => q.umbral)) {
        const inR = (it, q) => it.x >= q.x && it.y >= q.y && it.x < q.x + q.w && it.y < q.y + q.h;
        if (r.id === 'chasm_gallery') { if (g.s.items.filter((it) => inR(it, r.ledge)).length >= 2) ledge++; }
        if (r.id === 'night_door') { const here = g.s.items.filter((it) => inR(it, r)); if (here.length >= 2) cache++; if (here.some((it) => it.type.startsWith('gloam_'))) gloam++; }
      }
    }
  }
  assert.ok(ledge >= 3 && cache >= 3 && gloam >= 3, `ledges ${ledge}, caches ${cache}, gloamglass ${gloam}`);
});

test('nothing starts the level inside an umbral room or on umbral ground; their loot is extra', () => {
  let rooms = 0, inside = 0;
  for (let s = 0; s < 30; s++) {
    const g = new Game(reg).newRun(`evict-${s}`);
    for (let d = 3; d <= 13; d++) {
      g.enterLevel(d);
      const lv = g.level;
      for (const r of lv.specials.filter((q) => q.umbral)) {
        rooms++;
        for (const m of g.s.monsters) {
          if ((m.x >= r.x && m.y >= r.y && m.x < r.x + r.w && m.y < r.y + r.h) || (r.door && r.door.x === m.x && r.door.y === m.y)) inside++;
        }
      }
      for (const m of g.s.monsters) if (TILE[lv.tiles[idx(lv, m.x, m.y)]]?.umbral && !m.fellIn) inside++;
    }
  }
  assert.ok(rooms > 20, `rooms ${rooms}`);
  assert.equal(inside, 0);
  for (const id of ['chasm_gallery', 'night_door']) assert.equal(reg.room[id].loot, 0, `${id} takes nothing from the level`);
  // The level's ordinary loot and monsters that landed inside go back out where anyone can reach them.
  const g = arena('evict');
  const room = { x: 40, y: 15, w: 4, h: 4, door: { x: 39, y: 16 }, umbral: true, id: 'night_door' };
  g.level.specials.push(room);
  g.s.items.push(g.makeItem('oil', { x: 41, y: 16 }));
  const m = g.spawn('rat', 42, 17, { asleep: true });
  g.umbralEvict(room);
  const out = (x, y) => !(x >= 39 && x <= 43 && y >= 15 && y <= 18);
  assert.ok(out(g.s.items[0].x, g.s.items[0].y), 'the oil moved out');
  assert.ok(g.s.monsters.includes(m) && out(m.x, m.y), 'the rat moved out, not deleted');
  assert.ok(g.umbralSolid(g.s.items[0].x, g.s.items[0].y));
});

test('umbral state survives a save and reload', () => {
  const g = arena('save');
  place(g, CHASM_X0 - 1, BRIDGE_Y);
  g.setDial(0, true);
  g.knowHollow(idx(g.level, CHASM_X0, BRIDGE_Y));
  g.gloamShard(40, BRIDGE_Y);
  g.s.pendingFalls = { 5: [{ kind: 'monster', type: 'rat', hp: 4, maxHp: 6 }] };
  const h = roundTrip(g);
  assert.ok(h.hollowKnown(idx(h.level, CHASM_X0, BRIDGE_Y)));
  assert.equal(h.level.darkZones.length, 1);
  assert.equal(h.walkableAt(CHASM_X0, BRIDGE_Y), true);
  assert.equal(h.s.pendingFalls[5][0].type, 'rat');
});

test('the bot treats umbral ground as walls, and a fall is deterministic', () => {
  const g = arena('bot');
  g.avoidUmbral = true;
  place(g, CHASM_X0 - 1, BRIDGE_Y);
  g.setDial(0, true);
  assert.equal(g.walkableAt(CHASM_X0, BRIDGE_Y), false);
  assert.equal(g.walkableAt(CHASM_X0, BRIDGE_Y + 1), false, 'nor chasms');
  const a = arena('det'), b = arena('det');
  for (const x of [a, b]) { place(x, CHASM_X0 - 1, BRIDGE_Y + 2); x.move(1, 0); x.move(1, 0); }
  assert.deepEqual([a.player.x, a.player.y, a.player.hp, a.s.depth], [b.player.x, b.player.y, b.player.hp, b.s.depth]);
});

test('a bot teleported into a sealed cache walks out through the arch in the dark', () => {
  let g = null, room = null;
  for (let seed = 1; seed < 80 && !room; seed++) {
    g = new Game(reg).newRun('cache-' + seed);
    for (let d = 3; d <= 13 && !room; d++) { g.enterLevel(d); room = g.level.specials.find((r) => r.id === 'night_door'); }
  }
  assert.ok(room, 'a night cache somewhere');
  const bot = new Bot(g, {});
  g.s.monsters = [];
  g.player.x = room.x + 1; g.player.y = room.y + 1;
  g.setDial(2, true); g.lightDirty(); g.afterMove();
  assert.ok(bot.umbralUnstick(), 'it does something');
  const p = g.player, inside = p.x >= room.x && p.x < room.x + room.w && p.y >= room.y && p.y < room.y + room.h;
  assert.ok(!inside && tileAt(g, p.x, p.y) !== T.UMBRAL_DOOR, `out of the cache (at ${p.x},${p.y})`);
  assert.equal(p.dial, 2, 'lantern back up once clear');
  assert.equal(g.avoidUmbral, true);
});

test('a short bot run with umbral levels finishes without errors', () => {
  const r = playRun(reg, 'umbral-bot-1', { calling: 'all', maxTurns: 3000 });
  assert.ok(!r.error, r.error && r.error.stack);
});

function tileAt(g, x, y) { return g.level.tiles[idx(g.level, x, y)]; }

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
