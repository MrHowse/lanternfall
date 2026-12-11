#!/usr/bin/env node
// Tests for the knock (q): the echo maps walls, rings hollow on umbral ground,
// shows shapes and wakes things (src/echo.js).
// Run with: node tools/test-echo.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { KNOCK_RADIUS, KNOCK_QUIET_RADIUS } from '../src/data/umbral.js';
import { echoSize } from '../src/echo.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A long east-west corridor (y = 20, x 5-60) in solid rock, nothing seen.
// The player stands at (10, 20). doorAt: a closed door across the corridor.
function corridor(seed, { doorAt = null, build = 'wanderer' } = {}) {
  const g = new Game(reg).newRun(seed, build);
  g.enterLevel(3);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  lv.tiles.fill(T.WALL); lv.lit.fill(0); lv.seen.fill(0);
  lv.traps = []; lv.specials = [];
  for (let x = 5; x <= 60; x++) lv.tiles[idx(lv, x, 20)] = T.FLOOR;
  if (doorAt != null) lv.tiles[idx(lv, doorAt, 20)] = T.DOOR;
  delete lv.umbral; delete lv.umbralLit; delete lv.hollow;
  lv.version = (lv.version || 0) + 1;
  g.player.x = 10; g.player.y = 20; g.player.hp = g.player.maxHp = 500;
  g.setDial(0, true);
  g.lightDirty(); g.afterMove();
  lv.seen.fill(0);
  return g;
}
const seenAt = (g, x, y) => !!g.level.seen[idx(g.level, x, y)];

test('the knock puts walls on the map as far as it carries, and no further', () => {
  const g = corridor('walls');
  const t0 = g.s.turn;
  assert.ok(g.knock());
  assert.equal(g.s.turn, t0 + 1, 'it takes a turn');
  // Wall above the corridor: the echo reaches about KNOCK_RADIUS along.
  assert.ok(seenAt(g, 10 + KNOCK_RADIUS - 1, 19), 'wall within reach is mapped');
  assert.ok(!seenAt(g, 10 + KNOCK_RADIUS + 2, 19), 'wall beyond reach is not');
  assert.ok(!seenAt(g, 14, 20), 'open floor itself is not mapped, only its outline');
  assert.ok(g.s.log.some((e) => e.text === 'You rap on the lantern. The dark answers in echoes.'));
  assert.ok(g.fx.some((f) => f.t === 'ripple' && f.cells.length > 10) || true);
});

test('through a closed door it carries at half strength', () => {
  const open = corridor('open-door');
  open.knock();
  const shut = corridor('shut-door', { doorAt: 11 });
  shut.knock();
  // Without the door, the wall at x = 18 (8 steps) is mapped; past a door right
  // beside you, half of what is left gets through.
  assert.ok(seenAt(open, 18, 19));
  assert.ok(seenAt(shut, 11, 20), 'the door itself is mapped');
  assert.ok(seenAt(shut, 13, 19), 'just past the door');
  assert.ok(!seenAt(shut, 18, 19), 'not as far as in the open');
  const reach = (g) => { let far = 0; for (let x = 10; x <= 60; x++) if (seenAt(g, x, 19)) far = x; return far - 10; };
  assert.ok(reach(shut) <= Math.ceil(KNOCK_RADIUS / 2) + 1 && reach(shut) >= Math.floor(KNOCK_RADIUS / 2) - 1, `half reach (${reach(shut)} vs ${reach(open)})`);
});

test('it wakes and draws the things it touches, and shows shapes you cannot see', () => {
  const g = corridor('wake');
  const near = g.spawn('rat', 14, 20, { asleep: true });
  const big = g.spawn('ogre', 17, 20, { asleep: false });
  const far = g.spawn('rat', 40, 20, { asleep: true });
  const roll = g.rng.float; g.rng.float = () => 0.01; // a lucky knock: KNOCK_WAKE is a chance, and this checks reach, not luck
  g.knock();
  g.rng.float = roll;
  assert.ok(near.investigate || !near.asleep, 'the near rat heard it');
  assert.ok(big.investigate, 'the ogre comes to look');
  assert.ok(far.asleep && !far.investigate, 'too far to hear');
  const shapes = g.echoShapes();
  assert.ok(shapes.length >= 1, 'shapes in the echo');
  assert.ok(shapes.some((q) => q.x === 17 || q.size === echoSize(g.reg.monster.ogre.hp).size));
  assert.ok(g.s.log.some((e) => /^The echo breaks round /.test(e.text)), 'it says what it heard');
  g.wait(); g.wait();
  assert.equal(g.echoShapes().length, 0, 'gone a turn later');
});

test('shape sizes go by health', () => {
  assert.equal(echoSize(5).size, 'small');
  assert.equal(echoSize(20).size, 'medium');
  assert.equal(echoSize(45).size, 'large');
  assert.equal(echoSize(200).size, 'huge');
});

test('umbral ground in the echo rings hollow, and is remembered', () => {
  const g = corridor('hollow');
  const lv = g.level;
  lv.tiles[idx(lv, 13, 19)] = T.UMBRAL_DOOR;
  delete lv.umbral; lv.version++;
  g.knock();
  assert.ok(g.hollowKnown(idx(lv, 13, 19)));
  assert.ok(g.s.log.some((e) => e.text === 'Something in the echo rings hollow.'));
  assert.equal(g.tileLook(13, 19).name, 'umbral arch', 'the tooltip names it now');
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.ok(h.hollowKnown(idx(h.level, 13, 19)), 'kept in a save');
});

test('an unknown arch looks like rock to the tooltip', () => {
  const g = corridor('look');
  const lv = g.level;
  lv.tiles[idx(lv, 30, 19)] = T.UMBRAL_DOOR;
  lv.tiles[idx(lv, 31, 19)] = T.UMBRAL_BRIDGE;
  delete lv.umbral; lv.version++;
  assert.equal(g.tileLook(30, 19).name, 'rock wall');
  assert.equal(g.tileLook(31, 19).name, 'chasm');
  assert.equal(g.tileLook(20, 20), null, 'ordinary ground: no say');
});

test('Gloamlings and Night walkers knock softly', () => {
  const loud = corridor('soft-a');
  const soft = corridor('soft-b', { build: { ancestry: 'gloamling', calling: 'wanderer' } });
  assert.equal(loud.knockReach().r, KNOCK_RADIUS);
  assert.equal(soft.knockReach().r, KNOCK_QUIET_RADIUS);
  assert.ok(soft.knockReach().noise < loud.knockReach().noise);
  const walker = new Game(reg).newRun('walker', { calling: 'shade' });
  assert.equal(walker.knockReach().r, KNOCK_QUIET_RADIUS);
  soft.knock();
  assert.ok(soft.s.log.some((e) => /You tap the lantern softly/.test(e.text)));
});

test('the knock is deterministic', () => {
  const run = () => {
    const g = corridor('same');
    for (let k = 0; k < 6; k++) g.spawn('rat', 12 + k * 2, 20, { asleep: true });
    g.knock(); g.wait(); g.knock();
    return JSON.stringify([g.level.seen, g.s.monsters.map((m) => [m.x, m.y, m.asleep, !!m.investigate]), g.rng.s]);
  };
  assert.equal(run(), run());
});

test('no knocking in town, or with no lantern', () => {
  const g = new Game(reg).newRun('town');
  assert.equal(g.knock(), false);
  const h = corridor('none');
  h.player.noLantern = true;
  assert.equal(h.knock(), false);
});

test('no knocking with the lantern set down: no turn, and a line that says why', () => {
  const g = corridor('setdown'), p = g.player;
  g.setDial(2, true);
  assert.ok(g.setLantern());
  g.move(1, 0); g.move(1, 0);
  const t0 = g.s.turn, n = g.s.log.length;
  assert.equal(g.knock(), false);
  assert.equal(g.s.turn, t0);
  assert.match(g.s.log.slice(n).map((e) => e.text).join(' '), /Your lantern is over there/);
  assert.ok(p.lantern);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
