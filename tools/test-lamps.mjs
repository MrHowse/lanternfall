#!/usr/bin/env node
// Tests for the city lamps (src/lamps.js): one dead lamp on every depth from 2
// to 14 and none on 15, always reachable and never cutting a level in two;
// kindling (fed by the lantern dial, held while shuttered, cancelled by
// stepping away, rousing the street, paid for with a flask or lantern oil, and
// first light when it catches); a lit lamp's light and the wanderers it
// keeps out; the starved Warden (health and the failed darkening, the pools
// round the pillars); the lamp line both ways; the relight contract; and the
// Warden who remembers (the reducer's cap and every adaptation).
// Run with: node tools/test-lamps.mjs
import assert from 'node:assert/strict';
import { Game, WANDER_MAX } from '../src/game.js';
import { distanceMap, idx, tileAt } from '../src/mapgen.js';
import { T, TILE } from '../src/tiles.js';
import { Rng } from '../src/rng.js';
import { edist, line } from '../src/fov.js';
import { advanceChronicle, emptyChronicle } from '../src/chronicle.js';
import { makeRegistry } from './sim.mjs';
import { lampMarker, lampsHtml } from '../src/ui-lamps.js';
import { gaugeHtml } from '../src/ui-lantern.js';
import { HINTS, HINT_GAP } from '../src/data/hints.js';
import { pickHint, showHint } from '../src/hints.js';
import * as L from '../src/data/lamps.js';
import { withLoreTotal } from '../src/lore.js';
import { WANDERER_HP, LAMPLIGHTER_DRAIN, SELLSWORD_ARMOUR } from '../src/data/warden-memory.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
const solid = (t) => !!TILE[t]?.walk && !TILE[t].umbral && t !== T.CHASM;
const reachCount = (lv) => { const d = distanceMap(lv, lv.start.x, lv.start.y, solid); let n = 0; for (const v of d) if (v >= 0) n++; return n; };

// A run standing on depth d, with the monsters cleared and no wanderers coming.
function onDepth(d, seed = 'lamps-1', opts = {}) {
  const g = new Game(reg);
  g.newRun(seed, opts.calling || 'wanderer', { chronicle: opts.chronicle });
  if (opts.lamps) g.s.lamps = Object.fromEntries(opts.lamps.map((x) => [x, true]));
  g.enterLevel(d, { arrive: 'down' });
  if (opts.clear !== false) { g.s.monsters = g.s.monsters.filter((m) => g.mdef(m).boss); g.s.wanderers = WANDER_MAX; }
  return g;
}
// Put the player on a free tile beside the lamp.
function besideLamp(g) {
  const l = g.level.lamp;
  for (const [dx, dy] of N8) {
    const x = l.x + dx, y = l.y + dy;
    if (g.walkableAt(x, y) && !g.monsterAt(x, y)) { g.player.x = x; g.player.y = y; g.afterMove(); return { x, y }; }
  }
  throw new Error('no room beside the lamp');
}
const giveFlask = (g, n = 1) => { const it = g.makeItem('oil', { qty: n }); g.player.inv = g.player.inv.filter((x) => x.type !== 'oil'); g.player.inv.push(it); return it; };
const flasks = (g) => g.player.inv.find((x) => x.type === 'oil')?.qty || 0;
const logHas = (g, re) => g.s.log.some((m) => re.test(m.text));

test('one dead lamp on each depth from 2 to 14, none on 1 or 15; reachable and never cutting the level', () => {
  for (let k = 0; k < 6; k++) {
    const g = new Game(reg);
    g.newRun(`place-${k}`, 'wanderer');
    for (let d = 1; d <= 15; d++) {
      g.enterLevel(d, { arrive: 'down' });
      const lv = g.level, l = lv.lamp;
      const n = lv.tiles.filter((t) => t === T.LAMP_DEAD).length;
      if (d < 2 || d > 14) { assert.equal(l, null, `no lamp on ${d}`); assert.equal(n, 0); continue; }
      assert.ok(l, `a lamp on depth ${d} (seed ${k})`);
      assert.equal(n, 1);
      assert.equal(tileAt(lv, l.x, l.y), T.LAMP_DEAD);
      // A free tile beside it you can walk to from the stairs, without umbral ground.
      const dm = distanceMap(lv, lv.start.x, lv.start.y, solid);
      assert.ok(N8.some(([dx, dy]) => dm[idx(lv, l.x + dx, l.y + dy)] > 0), `lamp on ${d} reachable`);
      // Taking it away frees exactly its own tile: nothing was cut off.
      const with_ = reachCount(lv);
      lv.tiles[idx(lv, l.x, l.y)] = T.FLOOR;
      assert.equal(reachCount(lv), with_ + 1, `lamp on ${d} cuts nothing off`);
      lv.tiles[idx(lv, l.x, l.y)] = T.LAMP_DEAD;
    }
  }
});

test('kindling with a flask: at Open it takes three turns beside the lamp', () => {
  const g = onDepth(4);
  besideLamp(g);
  giveFlask(g, 2);
  assert.ok(g.interact(), 'g beside the lamp does something');
  const c = g.s.pendingChoice;
  assert.equal(c.kind, 'lamp');
  assert.equal(c.options[0].id, 'flask', 'the flask comes first');
  const oil = g.player.oil;
  assert.ok(g.choose(0));
  assert.equal(flasks(g), 1, 'one flask poured in');
  assert.equal(g.player.oil, oil, 'the lantern keeps its oil');
  assert.ok(g.s.kindle);
  assert.equal(g.player.dial, 2, 'the lantern is at Open');
  const turns = L.KINDLE_HEAT / L.KINDLE_FEED[2];
  for (let i = 0; i < turns - 1; i++) { g.wait(); assert.ok(!g.level.lamp.lit, `not lit after ${i + 1} turns`); }
  g.wait();
  const l = g.level.lamp;
  assert.ok(l.lit, `lit after ${turns} turns`);
  assert.equal(tileAt(g.level, l.x, l.y), T.LAMP_LIT);
  assert.equal(g.s.lamps[4], true);
  assert.equal(g.s.kindle, null);
  assert.ok(logHas(g, /The lamp catches/));
  assert.ok(g.s.chronOut.some((e) => e.t === 'lampLit' && e.depth === 4));
});

test('kindling with lantern oil, and with no oil at all', () => {
  const g = onDepth(5);
  besideLamp(g);
  g.player.inv = g.player.inv.filter((x) => x.type !== 'oil');
  g.player.oil = 500;
  g.interact();
  assert.deepEqual(g.s.pendingChoice.options.map((o) => o.id), ['lantern']);
  g.choose(0);
  assert.equal(g.player.oil, 500 - L.LAMP_OIL);
  const h = onDepth(5);
  besideLamp(h);
  h.player.inv = h.player.inv.filter((x) => x.type !== 'oil');
  h.player.oil = 10;
  h.interact();
  assert.equal(h.s.pendingChoice, null, 'nothing to offer');
  assert.ok(logHas(h, /neither to spare/));
});

test('stepping away puts the wick out; the oil stays in the lamp', () => {
  // A lamp with a step away from it to take (a lamp in a corner has none): the
  // first seed that has one, so new loot in the item list cannot break the test.
  const canLeave = (g, spot) => N8.some(([ax, ay]) => g.walkableAt(spot.x + ax, spot.y + ay) && Math.max(Math.abs(spot.x + ax - g.level.lamp.x), Math.abs(spot.y + ay - g.level.lamp.y)) > 1);
  let g, spot;
  for (let k = 0; k < 20; k++) { g = onDepth(6, k ? `lamps-away-${k}` : 'lamps-1'); spot = besideLamp(g); if (canLeave(g, spot)) break; }
  giveFlask(g, 1);
  g.interact(); g.choose(0);
  g.wait(); g.wait();
  // Walk directly away from the lamp.
  const l = g.level.lamp, dx = Math.sign(spot.x - l.x), dy = Math.sign(spot.y - l.y);
  const away = N8.find(([ax, ay]) => g.walkableAt(spot.x + ax, spot.y + ay) && Math.max(Math.abs(spot.x + ax - l.x), Math.abs(spot.y + ay - l.y)) > 1) || [dx, dy];
  g.move(away[0], away[1]);
  assert.equal(g.s.kindle, null, 'cancelled');
  assert.ok(!l.lit && l.paid);
  assert.ok(logHas(g, /gutters out/));
  // Back beside it: no more oil asked for.
  g.player.x = spot.x; g.player.y = spot.y;
  g.interact();
  assert.deepEqual(g.s.pendingChoice.options.map((o) => o.id), ['coax']);
  g.choose(0);
  assert.equal(g.s.kindle.heat, 0, 'the heat went with the flame');
  for (let i = 0; i < L.KINDLE_HEAT && !l.lit; i++) g.wait();
  assert.ok(l.lit);
});

// Start kindling on depth d with a flask, the lantern at dial `dial`. Returns the game.
function kindling(d, dial = 2, seed = 'lamps-1') {
  const g = onDepth(d, seed);
  besideLamp(g);
  g.player.oil = 800;
  giveFlask(g, 2);
  g.setDial(dial, true);
  g.interact(); g.choose(0);
  assert.ok(g.s.kindle, 'kindling');
  return g;
}
// Spawn a monster of `type` on a free tile the lamp can see, `r` tiles from it (as near as it can be).
function spawnAt(g, type, r) {
  const l = g.level.lamp, lv = g.level;
  let best = null;
  for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) {
    if (!g.walkableAt(x, y) || g.monsterAt(x, y) || (x === g.player.x && y === g.player.y)) continue;
    if (!g.clearLine(l.x, l.y, x, y)) continue;
    const e = Math.abs(edist(x, y, l.x, l.y) - r);
    if (!best || e < best.e) best = { x, y, e };
  }
  const m = g.spawn(type, best.x, best.y, { hunting: true });
  m.target = { x: g.player.x, y: g.player.y };
  return m;
}

test('the dial feeds the wick: Wick takes six turns, Blaze two, and shuttered holds its heat', () => {
  const w = kindling(4, 1);
  for (let i = 0; i < 5; i++) { w.wait(); assert.ok(!w.level.lamp.lit, `Wick: not lit after ${i + 1}`); }
  assert.equal(w.s.kindle.heat, 5);
  w.wait();
  assert.ok(w.level.lamp.lit, 'Wick: lit after six');
  const b = kindling(4, 3);
  b.wait(); assert.ok(!b.level.lamp.lit);
  b.wait(); assert.ok(b.level.lamp.lit, 'Blaze: lit after two');
  const h = kindling(4, 2);
  h.wait();
  assert.equal(h.s.kindle.heat, 2);
  h.setDial(0);
  for (let i = 0; i < 8; i++) h.wait();
  assert.equal(h.s.kindle.heat, 2, 'shuttered: the heat stays where it was');
  assert.ok(!h.level.lamp.lit && h.s.kindle, 'and the wick is still alive');
  assert.equal(h.s.log.filter((m) => /holds what heat it has/.test(m.text)).length, 1, 'said once');
  assert.match(h.kindleStep(), /holds what heat/, 'the auto-run stops rather than wait for nothing');
  h.toggleShutter();
  h.wait(); h.wait();
  assert.ok(h.level.lamp.lit, 'opened again, it catches');
});

test('the auto-run stops once, a breath short, and leaves the catch to you', () => {
  const g = kindling(4, 2, 'breath-1');
  assert.equal(g.kindleStep(), null, 'first turn: carry on');
  assert.equal(g.kindleStep(), null, 'second turn: carry on');
  assert.equal(g.s.kindle.heat, 4);
  assert.match(g.kindleStep(), /One more breath/, 'stops a breath short');
  assert.equal(g.s.kindle.heat, 4, 'without spending the turn');
  assert.equal(g.kindleStep(), 'done', 'asked once: the next turn lets it catch');
  assert.ok(g.level.lamp.lit);
});

test('a lantern that cannot feed it: coaxed by hand, one heat a turn', () => {
  const g = kindling(5, 2);
  g.setLantern(); // set down beside the lamp: it can't feed the wick from the floor
  assert.ok(g.player.lantern, 'the lantern is on the floor');
  assert.equal(g.kindleFeed(), L.KINDLE_HAND);
  const heat = g.s.kindle.heat;
  for (let i = 0; i < (L.KINDLE_HEAT - heat) / L.KINDLE_HAND - 1; i++) g.wait();
  assert.ok(!g.level.lamp.lit);
  assert.ok(logHas(g, /coax it by hand/));
  g.wait();
  assert.ok(g.level.lamp.lit);
});

test('a kindling lamp glows wider as the heat climbs', () => {
  const g = kindling(6, 1);
  assert.ok(!g.lightSources().some((q) => q.kind === 'kindling'), 'no glow at no heat');
  g.wait(); g.wait(); g.wait();
  const q = g.lightSources().find((x) => x.kind === 'kindling');
  assert.ok(q && q.r === 3 * L.KINDLE_GLOW, `radius ${q?.r}`);
  assert.equal(g.lightMap()[idx(g.level, g.level.lamp.x + 1, g.level.lamp.y)] > 0 || !g.walkableAt(g.level.lamp.x + 1, g.level.lamp.y), true);
  g.cancelKindle(true);
  assert.ok(!g.lightSources().some((x) => x.kind === 'kindling'), 'gone with the flame');
});

test('first light: what stands in the ring when it catches reels and is seared; outside is spared', () => {
  const g = kindling(8, 2, 'first-1');
  const l = g.level.lamp;
  g.s.monsters = g.s.monsters.filter((m) => g.mdef(m).boss);
  const inside = spawnAt(g, 'rat', 3);
  inside.hp = inside.maxHp = 200;
  const shade = spawnAt(g, 'shade', 4);
  shade.hp = shade.maxHp = 200;
  const outside = spawnAt(g, 'rat', 10);
  outside.hp = outside.maxHp = 200;
  assert.ok(edist(outside.x, outside.y, l.x, l.y) > L.LAMP_RADIUS + 0.5, 'one outside the ring');
  for (const m of [inside, shade, outside]) m.speed = 0;
  // Freeze them in place: no turns for monsters while it catches.
  g.monsterTurn = () => {};
  let ev = null;
  const emit = g.emit;
  g.emit = function (e, ...a) { if (e === 'firstLight') ev = { d: a[0], n: a[2].length }; return emit.call(this, e, ...a); };
  g.wait(); g.wait(); g.wait();
  assert.ok(l.lit);
  const lo = 2 + L.FIRST_LIGHT_PER_DEPTH * 8, hi = 12 + L.FIRST_LIGHT_PER_DEPTH * 8;
  const ratLost = 200 - inside.hp, shadeLost = 200 - shade.hp;
  assert.ok(ratLost >= lo && ratLost <= hi, `the rat took ${ratLost}`);
  assert.ok(shadeLost >= lo * L.FIRST_LIGHT_DARK && shadeLost <= hi * L.FIRST_LIGHT_DARK, `the shade, a thing of the dark, took ${shadeLost}`);
  assert.equal(outside.hp, 200, 'outside the ring: untouched');
  assert.ok(inside.status.staggered > L.FIRST_LIGHT_DAZE - 1 && shade.status.staggered, 'both reel');
  assert.ok(!outside.status.staggered);
  assert.ok(logHas(g, /first light floods the street/));
  assert.ok(g.s.chronOut.some((e) => e.t === 'lore' && e.id === 'first-light'), 'the Lore of Ruin learns it');
  assert.deepEqual(ev, { d: 8, n: 2 });
});

test('first light with nobody about: the effect, no damage, no lore', () => {
  const g = kindling(3, 3, 'first-2');
  g.s.monsters = [];
  g.fx.length = 0;
  let ev = null;
  const emit = g.emit;
  g.emit = function (e, ...a) { if (e === 'firstLight') ev = { d: a[0], n: a[2].length }; return emit.call(this, e, ...a); };
  g.wait(); g.wait();
  assert.ok(g.level.lamp.lit);
  const fx = g.fx.find((f) => f.t === 'firstLight');
  assert.ok(fx, 'the firstLight fx is pushed even with nobody about');
  assert.equal(fx.n, 0);
  assert.deepEqual(ev, { d: 3, n: 0 }, 'the event fires with no monsters');
  assert.ok(!g.s.chronOut.some((e) => e.t === 'lore' && e.id === 'first-light'));
  assert.ok(!logHas(g, /first light floods/));
  assert.ok(!g.fx.some((f) => f.t === 'callout' && f.text === 'FIRST LIGHT'), 'plain LAMP LIT, no first light callout');
});

test('first light does not reach through a wall; townsfolk, the peaceful and a boss are spared', () => {
  const g = kindling(9, 2, 'first-3');
  const l = g.level.lamp, lv = g.level;
  g.s.monsters = [];
  const m = spawnAt(g, 'rat', 3);
  m.hp = m.maxHp = 50;
  assert.equal(g.firstLightTargets(l.x, l.y).length, 1);
  m.peaceful = true;
  assert.equal(g.firstLightTargets(l.x, l.y).length, 0, 'peaceful: spared');
  m.peaceful = false;
  for (const [type, why] of [['lamplighter', 'townsfolk'], ['warden', 'a boss']]) {
    const o = g.spawn(type, m.x, m.y);
    g.s.monsters = [o];
    assert.equal(g.firstLightTargets(l.x, l.y).length, 0, `${why}: spared`);
  }
  g.s.monsters = [m];
  // A real wall on the line between them.
  const pts = line(l.x, l.y, m.x, m.y).filter(([x, y]) => !(x === l.x && y === l.y) && !(x === m.x && y === m.y) && !(x === g.player.x && y === g.player.y));
  assert.ok(pts.length, 'something between the lamp and the rat');
  const [wx, wy] = pts[0];
  lv.tiles[idx(lv, wx, wy)] = T.WALL;
  assert.equal(g.firstLightTargets(l.x, l.y).length, 0, 'behind a wall: spared');
  g.monsterTurn = () => {};
  g.wait(); g.wait(); g.wait();
  assert.ok(l.lit);
  assert.equal(m.hp, 50, 'and it really is untouched when the lamp catches');
});

test('first light kills count as yours', () => {
  const g = kindling(10, 2, 'first-5');
  g.s.monsters = [];
  const m = spawnAt(g, 'rat', 2);
  m.hp = 1;
  g.monsterTurn = () => {};
  const kills = g.s.stats.kills.rat || 0, xp = g.player.xp;
  g.wait(); g.wait(); g.wait();
  assert.ok(g.level.lamp.lit);
  assert.ok(m.hp <= 0, 'the rat is dead');
  assert.equal(g.s.stats.kills.rat, kills + 1, 'a kill on your tally');
  assert.ok(g.player.xp > xp || g.player.level > 1, 'and its experience');
});

test('first light reads the light-readers: the blind are seared but not dazzled; the Abbess neither dazzled nor doubled', () => {
  const g = kindling(12, 2, 'first-6');
  g.s.monsters = [];
  const abbess = spawnAt(g, 'abbess', 3);
  const hound = spawnAt(g, 'hound', 4);
  const shade = spawnAt(g, 'shade', 5);
  for (const m of [abbess, hound, shade]) m.hp = m.maxHp = 300;
  assert.equal(g.mdef(hound).photic, 'blind');
  assert.ok(g.mdef(abbess).noDazzle && g.darkThing(g.mdef(abbess)), 'the Abbess is shy, so of the dark, but noDazzle');
  g.monsterTurn = () => {};
  g.wait(); g.wait(); g.wait();
  assert.ok(g.level.lamp.lit);
  const lo = 2 + L.FIRST_LIGHT_PER_DEPTH * 12, hi = 12 + L.FIRST_LIGHT_PER_DEPTH * 12;
  const lost = (m) => 300 - m.hp;
  assert.ok(lost(abbess) >= lo && lost(abbess) <= hi, `the Abbess took the plain sear: ${lost(abbess)}`);
  assert.ok(!abbess.status.staggered, 'and does not reel');
  assert.ok(lost(hound) >= lo && lost(hound) <= hi, `the blind hound took the plain sear: ${lost(hound)}`);
  assert.ok(!hound.status.staggered, 'and does not reel: it never saw the flash');
  assert.ok(lost(shade) >= lo * L.FIRST_LIGHT_DARK, `a plain thing of the dark is still doubled: ${lost(shade)}`);
  assert.ok(shade.status.staggered, 'and reels');
  // (Whether the Abbess stands in your sight depends on the seed's map: the variety
  // sweep's new loot moved it out of sight on first-6, and then she is only heard.)
  assert.ok(logHas(g, /the thing standing in it reels\. (2 more only feel the heat\.|Another only feels the heat\. Out of your sight, something yelps\.)/), 'the log says who reels and who only feels it');
  assert.equal(g.dazzledByFirstLight(g.mdef(hound)), false);
  assert.equal(g.dazzledByFirstLight({ noDazzle: true }), false);
  assert.equal(g.dazzledByFirstLight(g.mdef(shade)), true);
});

test('first light caught out of your sight: hurt, but heard not seen', () => {
  let done = false;
  for (let k = 0; k < 40 && !done; k++) {
    const g = kindling(6, 2, `first-7-${k}`);
    g.s.monsters = [];
    const lv = g.level, l = lv.lamp;
    // A tile the lamp can see and you can't.
    let spot = null;
    for (let y = 1; y < lv.h - 1 && !spot; y++) for (let x = 1; x < lv.w - 1; x++) {
      if (!g.walkableAt(x, y) || g.monsterAt(x, y) || !g.inLampRing(x, y, l.x, l.y) || !g.clearLine(l.x, l.y, x, y)) continue;
      if (g.los[idx(lv, x, y)]) continue;
      spot = { x, y }; break;
    }
    if (!spot) continue;
    const m = g.spawn('rat', spot.x, spot.y);
    m.hp = m.maxHp = 100;
    g.monsterTurn = () => {};
    g.fx.length = 0;
    g.wait(); g.wait(); g.wait();
    if (!g.level.lamp.lit || g.canSee(m)) continue;
    done = true;
    assert.ok(m.hp < 100, 'it is seared all the same');
    assert.ok(!g.fx.some((f) => f.t === 'dmg' && f.x === m.x && f.y === m.y), 'no damage number over the dark');
    assert.ok(logHas(g, /Out of your sight, something yelps/), 'the log hears it');
    assert.ok(!logHas(g, /the thing standing in it reels/), 'and does not claim you saw it reel');
    assert.ok(!g.fx.some((f) => f.t === 'callout' && f.text === 'FIRST LIGHT'), 'no FIRST LIGHT over nothing you saw');
  }
  assert.ok(done, 'found a spot the lamp sees and you do not');
  assert.equal(L.LAMP_TEXT.firstLight(2, 1), 'It catches all at once. Its first light floods the street, and the 2 things standing in it reel. Out of your sight, something yelps.');
  assert.equal(L.LAMP_TEXT.firstLight(1), 'It catches all at once. Its first light floods the street, and the thing standing in it reels.');
  assert.equal(L.LAMP_TEXT.firstLight(1, 0, 1), 'It catches all at once. Its first light floods the street, and the thing standing in it reels. Another only feels the heat.');
  assert.equal(L.LAMP_TEXT.firstLight(0, 0, 2), 'It catches all at once. Its first light floods the street. The 2 things standing in it only feel the heat.');
});

// Find a run where every monster spawned (by spawnAt) is in your sight once the lamp has caught.
function inSight(seedBase, d, kinds, tries = 30) {
  for (let k = 0; k < tries; k++) {
    const g = kindling(d, 2, `${seedBase}-${k}`);
    g.s.monsters = [];
    const ms = kinds.map(([type, r, hp]) => { const m = spawnAt(g, type, r); if (hp != null) m.hp = m.maxHp = hp; return m; });
    g.monsterTurn = () => {};
    g.afterMove();
    if (!ms.every((m) => g.canSee(m))) continue;
    return { g, ms };
  }
  throw new Error('no seed with them all in sight');
}

test('lantern set down beside a dark lamp: g and the panel button go to the lamp; d still takes the lantern', () => {
  const g = onDepth(5, 'down-1');
  besideLamp(g);
  g.player.oil = 800;
  giveFlask(g, 1);
  g.setDial(2, true);
  assert.ok(g.setLantern(), 'set it down');
  assert.ok(g.player.lantern);
  assert.match(lampsHtml(g), /data-lact="lamp"[^>]*>Kindle it</, 'the panel button is the lamp\'s own, not pickup');
  assert.match(gaugeHtml(g), /Press <kbd>d<\/kbd> to pick it up \(<kbd>g<\/kbd> is for the lamp\)/, 'the lantern panel says what g does here');
  assert.ok(g.pickup(), 'g does something');
  assert.equal(g.s.pendingChoice?.kind, 'lamp', 'g opens the lamp choice');
  assert.ok(g.player.lantern, 'and leaves the lantern on the floor');
  assert.ok(!logHas(g, /pick your lantern up/));
  g.declineChoice?.(); g.s.pendingChoice = null;
  assert.ok(g.touchLamp(), 'the button (touchLamp) opens it too');
  assert.equal(g.s.pendingChoice?.kind, 'lamp');
  g.choose(0);
  assert.ok(g.s.kindle && g.kindleByHand(), 'kindling by hand');
  assert.ok(logHas(g, /coax the wick by hand/) && !logHas(g, /You hold your lantern to the wick/), 'and it says so from the start');
  g.cancelKindle(true);
  assert.ok(g.lanternKey(), 'd picks the lantern up');
  assert.ok(!g.player.lantern);
  // Away from any lamp, g on the lantern still picks it up.
  const h = onDepth(5, 'down-2');
  const l = h.level.lamp;
  let spot = null;
  for (let y = 1; y < h.level.h - 1 && !spot; y++) for (let x = 1; x < h.level.w - 1; x++) if (h.walkableAt(x, y) && !h.monsterAt(x, y) && Math.max(Math.abs(x - l.x), Math.abs(y - l.y)) > 3) { spot = { x, y }; break; }
  h.player.x = spot.x; h.player.y = spot.y; h.player.oil = 800; h.setDial(2, true); h.afterMove();
  h.setLantern();
  assert.match(gaugeHtml(h), /Press <kbd>d<\/kbd> or <kbd>g<\/kbd> to pick it up/);
  assert.ok(h.pickup() && !h.player.lantern, 'away from the lamp, g takes the lantern');
  assert.equal(h.touchLamp(), false, 'and the lamp button does nothing from afar');
});

test('kindling by hand: the last breath never offers to shutter, which would hold nothing', () => {
  for (const how of ['down', 'dry', 'none']) {
    const g = kindling(5, 2, `hand-${how}`);
    if (how === 'down') g.setLantern();
    else if (how === 'dry') g.player.oil = 0;
    else g.player.noLantern = true;
    assert.ok(g.kindleByHand(), how);
    let said = null;
    for (let i = 0; i < 12 && !said; i++) { const r = g.kindleStep(); if (r && r !== 'done') said = r; }
    assert.equal(said, L.LAMP_TEXT.lastBreathHand, `${how}: the hand line`);
    assert.doesNotMatch(said, /shutter|\(f\)/i, `${how}: no shutter advice`);
    assert.ok(!g.level.lamp.lit);
    assert.equal(g.kindleStep(), 'done');
    assert.ok(g.level.lamp.lit, `${how}: the next turn lets it go`);
  }
  // With a lantern that feeds it, the hold advice stands.
  const g = kindling(5, 2, 'hand-own');
  let said = null;
  for (let i = 0; i < 6 && !said; i++) { const r = g.kindleStep(); if (r && r !== 'done') said = r; }
  assert.equal(said, L.LAMP_TEXT.lastBreath);
});

test('first light says who reels and who falls: the dead do not reel', () => {
  const { g, ms } = inSight('fall-1', 6, [['rat', 2, 1], ['rat', 2, 1], ['rat', 3, 1]]);
  g.wait(); g.wait(); g.wait();
  assert.ok(g.level.lamp.lit);
  assert.ok(ms.every((m) => m.hp <= 0), 'all three die');
  assert.ok(logHas(g, /the 3 things standing in it fall where they stand\./), 'they fall');
  assert.ok(!logHas(g, /reel/), 'nobody reels');
  const b = inSight('fall-2', 6, [['rat', 2, 500], ['rat', 2, 1], ['rat', 3, 1]]);
  b.g.wait(); b.g.wait(); b.g.wait();
  assert.ok(logHas(b.g, /of the 3 things standing in it, 1 reels and 2 fall where they stand\./), 'mixed');
  assert.equal(L.LAMP_TEXT.firstLight(0, 0, 0, 1), 'It catches all at once. Its first light floods the street, and the thing standing in it falls where it stands.');
  assert.equal(L.LAMP_TEXT.firstLight(2, 0, 1, 1), 'It catches all at once. Its first light floods the street, and of the 3 things standing in it, 2 reel and 1 falls where it stands. Another only feels the heat.');
});

test('first light kills out of your sight without naming them, and keeps a mimic\'s secret', () => {
  let done = 0;
  for (let k = 0; k < 60 && done < 2; k++) {
    const g = kindling(7, 2, `unseen-kill-${k}`);
    g.s.monsters = [];
    const lv = g.level, l = lv.lamp;
    let spot = null;
    for (let y = 1; y < lv.h - 1 && !spot; y++) for (let x = 1; x < lv.w - 1; x++) {
      if (!g.walkableAt(x, y) || g.monsterAt(x, y) || !g.inLampRing(x, y, l.x, l.y) || !g.clearLine(l.x, l.y, x, y)) continue;
      if (g.los[idx(lv, x, y)]) continue;
      spot = { x, y }; break;
    }
    if (!spot) continue;
    const type = done === 0 ? 'rat' : 'mimic';
    const m = g.spawn(type, spot.x, spot.y, { hunting: true });
    if (type === 'rat') m.hp = m.maxHp = 1;
    g.monsterTurn = () => {};
    g.wait(); g.wait(); g.wait();
    if (!g.level.lamp.lit || (m.hp > 0 && g.canSee(m))) continue;
    if (type === 'rat' && g.canSee(m)) continue;
    const name = g.mdef(m).name;
    assert.ok(logHas(g, /Out of your sight, something yelps/), `${type}: heard`);
    assert.ok(!g.s.log.some((e) => e.text.includes(name)), `${type}: never named (${g.s.log.slice(-6).map((e) => e.text).join(' | ')})`);
    if (type === 'rat') assert.ok(m.hp <= 0, 'the rat died');
    else assert.ok(!g.s.log.some((e) => /was a coffer mimic/.test(e.text)), 'the mimic is not unmasked in the log');
    done++;
  }
  assert.equal(done, 2, 'found spots the lamp sees and you do not');
});

test('first light on a disguised mimic in plain view: seen, not heard, and its damage shown', () => {
  const { g, ms: [m] } = inSight('mimic-seen', 7, [['mimic', 2, 200]]);
  assert.ok(m.disguised && g.canSee(m));
  const said = g.itemName(g.guiseItem(m), false); // the item it passes for
  g.fx.length = 0;
  g.wait(); g.wait(); g.wait();
  assert.ok(g.level.lamp.lit);
  assert.ok(!logHas(g, /Out of your sight/), 'not "out of your sight"');
  assert.ok(logHas(g, /the thing standing in it reels/));
  assert.ok(logHas(g, new RegExp(`The ${said} was a coffer mimic`)), 'and it is unmasked, by the name it wore');
  assert.ok(!m.disguised);
  assert.ok(g.s.chronOut.every((e) => !(e.t === 'lore' && e.id === 'first-light')), 'a sleeping mimic was not hunting you: no first-light lore');
});

test('first light lore needs something that was hunting you', () => {
  const { g, ms: [m] } = inSight('lore-sleep', 6, [['rat', 2, 200]]);
  m.hunting = false; m.asleep = true;
  g.wait(); g.wait(); g.wait();
  assert.ok(g.level.lamp.lit && m.hp < 200);
  assert.ok(!g.s.chronOut.some((e) => e.t === 'lore' && e.id === 'first-light'), 'a sleeper does not teach it');
  const b = inSight('lore-hunt', 6, [['rat', 2, 200]]);
  b.g.wait(); b.g.wait(); b.g.wait();
  assert.ok(b.g.s.chronOut.some((e) => e.t === 'lore' && e.id === 'first-light'), 'a hunter does');
});

test('a held kindle at its last breath survives a save: same heat, hold and ask, same catch, same first light', () => {
  const { g, ms } = inSight('held-save', 8, [['rat', 2, 300], ['shade', 3, 300]]);
  g.wait(); g.wait(); // heat 4 at Open
  assert.equal(g.s.kindle.heat, 4);
  // (With hunters in view kindleStep stops for them first; the ask is what it would set.)
  g.s.kindle.asked = true;
  g.setDial(0);
  g.wait();
  assert.ok(g.s.kindle.held, 'held');
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  g2.monsterTurn = () => {};
  for (const k of ['heat', 'held', 'asked']) assert.equal(g2.s.kindle[k], g.s.kindle[k], k);
  for (const x of [g, g2]) { x.setDial(2); x.wait(); }
  assert.ok(g.level.lamp.lit && g2.level.lamp.lit, 'both catch on the same turn');
  assert.equal(g2.s.turn, g.s.turn);
  const hp = (x) => x.s.monsters.map((m) => `${m.type}:${m.hp}`).join(',');
  assert.equal(hp(g2), hp(g), 'the same first light');
  assert.deepEqual(g2.s.log.slice(-4).map((e) => e.text), g.s.log.slice(-4).map((e) => e.text));
  assert.ok(ms.every((m) => m.hp < 300));
});

test('lamp hints: dead-lamp not once your oil is in; the kindling toast goes when the lamp catches', () => {
  const dead = HINTS.find((x) => x.id === 'dead-lamp'), kin = HINTS.find((x) => x.id === 'kindling');
  const g = onDepth(5, 'hint-dead');
  besideLamp(g);
  g.player.oil = 800; giveFlask(g, 1); g.setDial(2, true);
  assert.equal(dead.when(g, { t: 'tick' }), true, 'a dark lamp in view');
  g.interact(); g.choose(0);
  assert.ok(g.s.kindle);
  assert.equal(dead.when(g, { t: 'tick' }), false, 'not while kindling');
  g.cancelKindle(true);
  assert.ok(g.level.lamp.paid && !g.s.kindle);
  assert.equal(dead.when(g, { t: 'tick' }), false, 'not once it holds your oil');
  const k = kindling(5, 3, 'hint-until');
  assert.equal(typeof kin.until, 'function');
  assert.equal(kin.until(k), false, 'stays while kindling');
  k.wait(); k.wait();
  assert.ok(k.level.lamp.lit);
  assert.equal(kin.until(k), true, 'goes once it has caught');
});

test('the Lore count and the lore unlock total count live entries only', () => {
  const g = onDepth(3, 'lore-live');
  g.s.chron.lore = { 'first-light': 1, 'lamp-lit': 1, 'a-removed-mod-entry': 2, tide: 3 };
  g.s.loreFound = { 'another-gone-one': 5 };
  assert.equal(g.loreCount(), 2, 'only first-light and lamp-lit are live');
  assert.equal(withLoreTotal({}, g.s.chron, reg).lore, 2);
  assert.equal(withLoreTotal({}, g.s.chron).lore, 4, 'without a registry it cannot tell, and counts every id (as before)');
});

test('the heat survives a save and load mid-kindle', () => {
  const g = kindling(10, 2, 'first-4');
  g.wait();
  g.setDial(0);
  const s = JSON.parse(JSON.stringify(g.toJSON()));
  const g2 = new Game(reg, s);
  assert.equal(g2.s.kindle.heat, 2);
  assert.equal(g2.kindleLeft(), L.KINDLE_HEAT - 2);
  g2.toggleShutter();
  g2.wait(); g2.wait();
  assert.ok(g2.level.lamp.lit);
});

test('the side block: heat, what the dial gives, Hold, Open up and Let it catch, who is in the ring', () => {
  const g = kindling(7, 2, 'block-1');
  g.s.monsters = [];
  g.wait();
  let h = lampsHtml(g);
  assert.match(h, /2 of 6 heat/);
  assert.match(h, /at Open feeds it 2 a turn: it catches in 2 turns/);
  assert.match(h, /data-dial="0"[^>]*>Hold</);
  assert.match(h, /data-lact="wait"/);
  const m = spawnAt(g, 'rat', 2);
  m.hp = m.maxHp = 99;
  g.afterMove();
  if (g.canSee(m)) assert.match(lampsHtml(g), /1 in the ring/);
  g.setDial(0);
  h = lampsHtml(g);
  assert.match(h, /Shuttered: the wick holds its heat/);
  assert.match(h, /data-dial="2"[^>]*>Open up</, 'two turns from catching at Open: it opens up, it does not let it catch');
  assert.ok(!/data-lact="wait"/.test(h), 'no Wait while shuttered: it would only wait');
  g.s.kindle.heat = 4;
  assert.match(lampsHtml(g), /data-dial="2"[^>]*>Let it catch</, 'one turn from catching: Let it catch');
});

test('Let it catch after a Blaze, with oil now too low for one, opens at Open (as f does)', () => {
  const g = kindling(5, 3, 'block-2');
  g.s.monsters = [];
  g.wait();
  g.setDial(0);
  assert.equal(g.player.dialLit, 3);
  assert.match(lampsHtml(g), /data-dial="3"[^>]*>Let it catch</, 'oil enough: back to Blaze');
  g.player.oil = 90; // something drank it while you held
  const h = lampsHtml(g);
  assert.match(h, /data-dial="2"[^>]*>Open up</, 'at Open, 3 heat to go is two turns');
  assert.ok(g.setDial(2), 'and that setting takes');
  assert.equal(g.kindleFeed(), L.KINDLE_FEED[2]);
});

test('the kindling hint shows while you kindle, and only then', () => {
  const hint = HINTS.find((x) => x.id === 'kindling');
  assert.ok(hint && hint.key === 'f');
  const g = onDepth(4);
  besideLamp(g);
  assert.ok(!hint.when(g, { t: 'tick' }));
  giveFlask(g); g.interact(); g.choose(0);
  assert.ok(hint.when(g, { t: 'tick' }));
  assert.ok(!hint.when(g, { t: 'move' }));
});

test('a fresh player gets both lamp hints on the first lamp: the kindling one skips the hint gap', () => {
  const g = onDepth(4, 'hint-gap');
  g.s.hints = { seen: {}, last: null };
  const chron = emptyChronicle();
  besideLamp(g);
  const first = pickHint(g, [], { chron });
  assert.equal(first?.id, 'dead-lamp', `first sight of the lamp: ${first?.id}`);
  showHint(g, first);
  // Something else new this turn must still wait out the gap...
  assert.equal(pickHint(g, [], { chron }), null, 'nothing else straight after');
  giveFlask(g); g.interact(); g.choose(0);
  assert.equal(pickHint(g, [], { chron }), null, 'never two hints in the same turn');
  g.wait();
  assert.ok(g.s.turn - g.s.hints.last < HINT_GAP, 'well inside the gap');
  const next = pickHint(g, [], { chron });
  assert.equal(next?.id, 'kindling', 'but the kindling hint arrives while you kindle');
  showHint(g, next);
  assert.equal(pickHint(g, [], { chron }), null, 'and once only');
});

test('kindling rouses the street (once), and noise carries', () => {
  const g = onDepth(7);
  besideLamp(g);
  const l = g.level.lamp;
  const spotNear = g.freeNear(l.x, l.y, 6, { type: 'rat' }), near = g.spawn('rat', spotNear.x, spotNear.y, { asleep: true });
  let far = null;
  for (let k = 0; k < 400 && !far; k++) {
    const x = 1 + (k * 7) % (g.level.w - 2), y = 1 + ((k * 13) % (g.level.h - 2));
    if (g.walkableAt(x, y) && !g.monsterAt(x, y) && Math.max(Math.abs(x - l.x), Math.abs(y - l.y)) > L.KINDLE_ROUSE + L.KINDLE_NOISE) far = g.spawn('rat', x, y, { asleep: true });
  }
  giveFlask(g); g.interact(); g.choose(0);
  assert.ok(!near.asleep && near.hunting, 'the nearby rat is roused');
  if (far) assert.ok(far.asleep, 'a rat far away sleeps on');
  assert.ok(l.roused);
  assert.ok(logHas(g, /things lift their heads/));
});

test('a lit lamp lights radius 6 for good and keeps wanderers out of its ring', () => {
  const g = onDepth(8);
  besideLamp(g);
  g.lightLamp();
  const l = g.level.lamp, lv = g.level;
  const src = g.lightSources().find((q) => q.kind === 'cityLamp');
  assert.ok(src && src.r === L.LAMP_RADIUS && src.x === l.x && src.y === l.y);
  let litNear = 0, inRing = 0;
  for (let y = l.y - 6; y <= l.y + 6; y++) for (let x = l.x - 6; x <= l.x + 6; x++) {
    if (x < 0 || y < 0 || x >= lv.w || y >= lv.h || edist(x, y, l.x, l.y) > L.LAMP_RADIUS + 0.5 || !TILE[lv.tiles[idx(lv, x, y)]].see) continue;
    if (!g.clearLine(l.x, l.y, x, y)) continue;
    inRing++;
    if (lv.lit[idx(lv, x, y)]) litNear++;
  }
  assert.equal(litNear, inRing, 'every tile the lamp can see within 6 is lit');
  assert.ok(g.lampSheltered(l.x + 1, l.y) && !g.lampSheltered(l.x + 9, l.y));
  // Force wanderers: every turn one comes. None may turn up in the ring.
  g.wanderEvery = () => 1;
  let made = 0;
  for (let k = 0; k < 120; k++) {
    g.s.wanderers = 0;
    const before = g.s.monsters.length;
    g.maybeWander();
    for (const m of g.s.monsters.slice(before)) { made++; assert.ok(!g.lampSheltered(m.x, m.y), `wanderer at ${m.x},${m.y} inside the ring`); }
    g.s.monsters.length = before;
  }
  assert.ok(made > 50, 'wanderers still came, outside the ring');
  // One that would have spawned inside is moved out.
  const before = g.s.monsters.length;
  const m = g.spawn('rat', l.x + 1, l.y + 1, {});
  if (g.walkableAt(m.x, m.y)) { g.shelterFrom(before); assert.ok(!g.s.monsters.includes(m) || !g.lampSheltered(m.x, m.y)); }
});

test('the Warden is thinner by 6 health for each lamp (never under 170)', () => {
  for (const [n, hp] of [[0, 230], [1, 224], [5, 200], [9, 176], [10, 170], [12, 170]]) {
    const g = onDepth(15, 'hall-1', { lamps: Array.from({ length: n }, (_, i) => i + 2) });
    const w = g.warden();
    assert.equal(w.maxHp, hp, `${n} lamps`);
    assert.equal(w.hp, hp);
  }
});

test('with 8 lamps the Warden cannot drink the hall dark; fewer leave pools round the pillars', () => {
  const lit = (g) => g.level.lit.reduce((a, b) => a + b, 0);
  const g8 = onDepth(15, 'hall-2', { lamps: [2, 3, 4, 5, 6, 7, 8, 9] });
  const before = lit(g8);
  g8.darkenLevel();
  assert.equal(lit(g8), before, 'the hall stays lit');
  assert.ok(logHas(g8, /finds the city's lamps burning/));
  const g3 = onDepth(15, 'hall-2', { lamps: [2, 3, 4] });
  g3.darkenLevel();
  assert.equal(lit(g3), 0, 'three lamps: the hall goes black');
  const g4 = onDepth(15, 'hall-2', { lamps: [2, 3, 4, 5] });
  g4.darkenLevel();
  const lv = g4.level, n = lit(g4);
  assert.ok(n > 0 && n < before, 'four lamps: pools of light remain');
  const pillar = lv.tiles.findIndex((t) => t === T.PILLAR);
  assert.equal(lv.lit[pillar + 1], 1, 'beside a pillar is lit');
  // Through the phase itself: the Warden at two thirds.
  const w = g8.warden();
  g8.damage(w, Math.ceil(w.maxHp * 0.4), 'melee', g8.player);
  assert.equal(lit(g8), before);
});

test('the lamp line: from a post in Emberwell to a lit lamp, and home again for free', () => {
  const g = onDepth(3);
  besideLamp(g);
  g.lightLamp();
  const l = { ...g.level.lamp };
  g.enterLevel(0, { arrive: 'up' });
  // Beside a lamp post.
  const lv = g.level;
  let post = null;
  for (let i = 0; i < lv.tiles.length && !post; i++) if (lv.tiles[i] === T.LAMP) {
    const x = i % lv.w, y = (i / lv.w) | 0;
    for (const [dx, dy] of N8) if (g.walkableAt(x + dx, y + dy) && !g.monsterAt(x + dx, y + dy)) { post = { x: x + dx, y: y + dy }; break; }
  }
  g.player.x = post.x; g.player.y = post.y;
  g.player.gold = 25;
  assert.ok(g.interact());
  let c = g.s.pendingChoice;
  assert.equal(c.kind, 'lampline');
  assert.deepEqual(c.options.map((o) => o.name), [g.placeName(3)]);
  assert.ok(!g.choose(0), 'too poor to ride (30 gold)');
  assert.equal(g.s.depth, 0);
  g.player.gold = 100;
  g.interact();
  assert.ok(g.choose(0));
  assert.equal(g.s.depth, 3);
  assert.equal(g.player.gold, 70);
  assert.equal(Math.max(Math.abs(g.player.x - l.x), Math.abs(g.player.y - l.y)), 1, 'set down beside the lamp');
  // Home again, free, after holding the post a few turns.
  g.interact();
  c = g.s.pendingChoice;
  assert.equal(c.kind, 'lamphome');
  const t0 = g.s.turn;
  g.choose(0);
  assert.equal(g.s.depth, 3, 'the line takes a little while');
  for (let k = 0; k < L.RIDE_TURNS && g.s.depth; k++) g.wait();
  assert.equal(g.s.depth, 0);
  assert.equal(g.s.turn - t0, L.RIDE_TURNS);
  assert.equal(g.player.gold, 70);
  // With no lamps lit, the post only hums.
  const h = onDepth(0);
  h.player.x = post.x; h.player.y = post.y;
  assert.ok(h.interact());
  assert.equal(h.s.pendingChoice, null);
  assert.ok(logHas(h, /hums faintly/));
  // Walking into a lamp post does the same as g.
  const k = onDepth(0);
  k.s.lamps = { 3: true };
  const dx = N8.find(([ax, ay]) => tileAt(k.level, post.x + ax, post.y + ay) === T.LAMP);
  k.player.x = post.x; k.player.y = post.y;
  k.move(dx[0], dx[1]);
  assert.equal(k.s.pendingChoice?.kind, 'lampline');
});

test('Emberwell: posts glow wider for every 3 lamps, word reaches the square, lamplighters after a win', () => {
  const g = onDepth(0);
  assert.equal(g.lightSources().filter((q) => q.kind === 'townLamp').length, 0);
  g.s.lamps = { 2: true, 3: true, 4: true, 5: true, 6: true, 7: true };
  const srcs = g.lightSources().filter((q) => q.kind === 'townLamp');
  assert.ok(srcs.length > 5 && srcs.every((q) => q.r === 2));
  g.s.lamps = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [i + 2, true]));
  assert.ok(g.lightSources().filter((q) => q.kind === 'townLamp').every((q) => q.r === L.TOWN_MAX));
  g.townHearsLamps();
  assert.ok(logHas(g, /They say a lamp's burning down on/));
  const n0 = g.s.log.length;
  g.townHearsLamps();
  assert.equal(g.s.log.length, n0, 'only once for the same lamps');
  const lamplighters = (x) => x.s.monsters.filter((m) => m.type === 'lamplighter').length;
  const chron = emptyChronicle(); chron.totals.wins = 1;
  const a = onDepth(0, 'town-1', { clear: false }), b = onDepth(0, 'town-1', { clear: false, chronicle: chron });
  // (Townsfolk may include a lamplighter by chance, so count what the win adds on the same town.)
  assert.ok(lamplighters(b) >= L.TOWN_LAMPLIGHTERS);
  const n1 = lamplighters(a);
  a.townLamplighters();
  assert.equal(lamplighters(a), n1, 'no win, no lamplighters');
  const n2 = lamplighters(b);
  b.townLamplighters();
  assert.equal(lamplighters(b) - n2, L.TOWN_LAMPLIGHTERS);
});

test('the relight contract: offered for a dark lamp, done when it burns', () => {
  const g = onDepth(6);
  const c = g.relightOffer(new Rng(7), 5);
  assert.equal(c.kind, 'relight');
  assert.ok(c.n >= 2 && c.n <= 8 && c.gold === L.RELIGHT_GOLD * c.n);
  assert.equal(g.bountyTitle(c), `Relight the lamp on depth ${c.n}`);
  g.s.bounty = { offers: [], active: [c], paid: 0, posted: 0 };
  assert.equal(g.bountyProgress(c).done, false);
  g.s.lamps = { [c.n]: true };
  assert.equal(g.bountyProgress(c).done, true);
  g.checkBounties();
  assert.ok(logHas(g, /Contract fulfilled: Relight the lamp/));
  // Lit depths are never offered.
  g.s.lamps = { 2: true, 3: true, 4: true, 5: true, 6: true, 7: true, 8: true };
  assert.equal(g.relightOffer(new Rng(1), 5), null);
  // The board posts them sometimes.
  let seen = 0;
  for (let k = 0; k < 40; k++) { const h = onDepth(0, `ledger-${k}`); seen += h.bounties().offers.filter((o) => o.kind === 'relight').length; }
  assert.ok(seen > 0, 'the Wick Ledger posts relight contracts');
});

test('the Warden remembers: a win records the calling, the last three met, oldest forgotten', () => {
  const g = onDepth(15, 'mem-0');
  g.emit('win');
  assert.ok(g.s.chronOut.some((e) => e.t === 'win' && e.calling === 'wanderer'));
  let chron = emptyChronicle();
  const won = (c, calling) => advanceChronicle(c, { won: true, date: 1 }, [{ t: 'win', calling }]);
  let r = won(chron, 'sellsword');
  assert.deepEqual(r.chron.wardenMemory, ['sellsword']);
  assert.ok(r.changes.some((x) => /Warden will remember a sellsword/.test(x)));
  chron = r.chron;
  for (const id of ['alchemist', 'veteran', 'sapper']) chron = won(chron, id).chron;
  // The Chronicle keeps more (the Warden's long memory, src/tiers.js); tier 0 meets the last three.
  assert.deepEqual(chron.wardenMemory, ['sellsword', 'alchemist', 'veteran', 'sapper']);
  const meets = (c) => { const h = onDepth(15, 'mem-0', { chronicle: c }); return h.warden().remembers; };
  assert.deepEqual(meets(chron), ['an alchemist', 'a veteran', 'a sapper']);
  chron = won(chron, 'alchemist').chron;
  assert.deepEqual(chron.wardenMemory, ['sellsword', 'veteran', 'sapper', 'alchemist'], 'a repeat moves to newest');
  assert.deepEqual(meets(chron), ['a veteran', 'a sapper', 'an alchemist']);
});

// A Warden that remembers these callings, on its hall, with the player kept well away.
function hallWith(mem, seed = 'mem-1') {
  const chron = emptyChronicle();
  chron.wardenMemory = mem;
  const g = onDepth(15, seed, { chronicle: chron });
  return { g, w: g.warden() };
}

test('each adaptation applies', () => {
  // Wanderer: patience, more health.
  let { g, w } = hallWith(['wanderer']);
  assert.equal(w.maxHp, L.WARDEN_BASE_HP + WANDERER_HP);
  assert.ok(logHas(g, /turns its empty face towards your lantern\. It has learnt patience\./));
  const wd = g.describeMonster(w);
  assert.equal(wd.sections.find((x) => x.id === 'remembers')?.text, 'A wanderer.', 'its tooltip says what it remembers');
  assert.ok(!wd.traits.some((t) => /remembers/.test(t)), 'as a section, not a trait');
  // Lamplighter: its moss drain drinks lantern oil too.
  ({ g, w } = hallWith(['lamplighter']));
  g.player.oil = 1000;
  g.darkenLevel();
  assert.equal(g.player.oil, 1000 - LAMPLIGHTER_DRAIN);
  // Sellsword: more armour, and it strikes first.
  ({ g, w } = hallWith(['sellsword']));
  assert.equal(g.combatOf(w).ac, g.mdef(w).armour + SELLSWORD_ARMOUR);
  const spot = g.freeNear(w.x - 2, w.y, 2);
  g.player.x = spot.x; g.player.y = spot.y;
  g.emit('moved', g.player, spot.x, spot.y);
  if (Math.max(Math.abs(w.x - g.player.x), Math.abs(w.y - g.player.y)) === 1) assert.ok(logHas(g, /strikes before you can/));
  g.player.x = w.x - 1; g.player.y = w.y;
  g.emit('moved', g.player, w.x - 2, w.y);
  assert.ok(w.struckFirst && logHas(g, /strikes before you can/));
  // Alchemist: the first thrown potion of each phase runs off it.
  ({ g, w } = hallWith(['alchemist']));
  let hits = 0;
  const throwAt = () => { g._throwKind = 'potion'; g.noise(w.x, w.y, 8, 'shatter'); g._throwKind = null; g.splash(w.x, w.y, 1, (a) => { if (a === w) hits++; }); };
  throwAt();
  assert.equal(hits, 0, 'shrugged off');
  throwAt();
  assert.equal(hits, 1, 'the second lands');
  w.phase = 1;
  throwAt();
  assert.equal(hits, 1, 'a new phase, a new shrug');
  // Night walker: the shutter does not hide you from it.
  ({ g, w } = hallWith(['shade']));
  assert.ok(g.wardenNotice(4, w) >= 13);
  assert.equal(g.wardenNotice(4, { memory: {} }), 4);
  // Veteran: more shades, at half health, when its second phase begins.
  ({ g, w } = hallWith(['veteran']));
  const shades = () => g.s.monsters.filter((m) => m.type === 'shade' && m.hp > 0);
  const n0 = shades().length;
  g.damage(w, Math.ceil(w.maxHp * 0.7), 'melee', g.player);
  assert.ok((w.phase || 0) >= 2);
  const fresh = shades().slice(n0);
  assert.ok(fresh.length >= 2 + 2 - 0, 'the phase shades plus two more');
  assert.ok(fresh.filter((m) => m.hp <= Math.ceil(m.maxHp / 2)).length >= 2, 'two at half health');
  // Sapper: no fire hurts it in its first phase.
  ({ g, w } = hallWith(['sapper']));
  const hp = w.hp;
  g.damage(w, 10, 'fire', g.player);
  g.addStatus(w, 'burning', 4);
  assert.equal(w.hp, hp);
  assert.ok(!w.status.burning);
  g.damage(w, Math.ceil(w.maxHp * 0.4), 'melee', g.player);
  const hp2 = w.hp;
  g.damage(w, 5, 'fire', g.player);
  assert.equal(w.hp, hp2 - 5, 'after its first phase, fire hurts again');
  // A modded calling: a tenth more health.
  ({ g, w } = hallWith(['tinker']));
  assert.equal(w.maxHp, Math.round(L.WARDEN_BASE_HP * 1.1));
  assert.ok(logHas(g, /It remembers a tinker/));
  // Three at once, with lamps: lamps first, then the memories.
  const chron = emptyChronicle();
  chron.wardenMemory = ['wanderer', 'sellsword', 'sapper'];
  const h = onDepth(15, 'mem-3', { chronicle: chron, lamps: [2, 3, 4, 5, 6] });
  assert.equal(h.warden().maxHp, L.WARDEN_BASE_HP - 30 + WANDERER_HP);
  assert.equal(h.warden().remembers.length, 3);
});

test('riding home: refused with something hunting you, takes turns, letting go cancels it', () => {
  // A hunter at your back: the line will not go.
  let g = onDepth(6, 'ride-1');
  besideLamp(g);
  g.lightLamp();
  const spot = g.freeNear(g.player.x, g.player.y, 1);
  const m = g.spawn('ogre', spot.x, spot.y, { hunting: true });
  g.player.hp = 1; g.afterMove();
  const t0 = g.s.turn;
  assert.ok(g.interact());
  assert.equal(g.s.pendingChoice?.kind, 'lamphome');
  g.choose(0);
  assert.equal(g.s.depth, 6);
  assert.equal(g.s.turn, t0, 'no turn spent');
  assert.equal(g.s.lampRide ?? null, null);
  assert.ok(logHas(g, /Not with the [a-z ]*ogre at your back/));
  // Nothing about: hold the post; stepping away lets go.
  g = onDepth(6, 'ride-1');
  const at = besideLamp(g);
  g.lightLamp();
  g.interact(); g.choose(0);
  assert.equal(g.s.lampRide.left, L.RIDE_TURNS);
  g.wait();
  assert.equal(g.s.lampRide.left, L.RIDE_TURNS - 1);
  const l = g.level.lamp;
  const away = N8.map(([dx, dy]) => [at.x + dx, at.y + dy]).find(([x, y]) => g.walkableAt(x, y) && !g.monsterAt(x, y) && Math.max(Math.abs(x - l.x), Math.abs(y - l.y)) > 1);
  assert.ok(away, 'somewhere to step away to');
  g.move(away[0] - at.x, away[1] - at.y);
  assert.equal(g.s.lampRide, null);
  assert.ok(logHas(g, /let go of the post/));
  for (let k = 0; k < 5; k++) g.wait();
  assert.equal(g.s.depth, 6);
});

test('arrival lines come after the level\'s own; the ride home is told as the ride', () => {
  const at = (g, re) => g.s.log.findIndex((e) => re.test(e.text));
  // The hall: you see it before the Warden looks at you.
  const chron = emptyChronicle();
  chron.wardenMemory = ['lamplighter'];
  const h = onDepth(15, 'order-1', { chronicle: chron, lamps: [2, 3] });
  assert.ok(at(h, /A vast hall/) >= 0 && at(h, /A vast hall/) < at(h, /turns its empty face/));
  assert.ok(at(h, /A vast hall/) < at(h, /lamps are burning/));
  // Down the line: where you are, then how you got there.
  const g = onDepth(4, 'order-2');
  besideLamp(g); g.lightLamp();
  g.enterLevel(3, { arrive: 'up' });
  g.enterLevel(0, { arrive: 'up' });
  g.s.log.length = 0;
  g.player.gold = 100;
  g.rideLine(4);
  assert.equal(g.s.depth, 4);
  assert.ok(at(g, /You return to/) >= 0 && at(g, /You return to/) < at(g, /line drops you down/));
  // Home: the ride, then the square's news; no scroll.
  g.s.log.length = 0;
  g.s.lampBark = 0;
  g.rideHome();
  assert.equal(g.s.depth, 0);
  assert.ok(!logHas(g, /world lurches/));
  assert.ok(at(g, /pulls you up through the dark/) >= 0 && at(g, /pulls you up through the dark/) < at(g, /A voice in the square/));
});

test('a starved Warden that remembers a lamplighter: one story, and no black-out', () => {
  const chron = emptyChronicle();
  chron.wardenMemory = ['lamplighter'];
  const g = onDepth(15, 'starve-1', { chronicle: chron, lamps: [2, 3, 4, 5, 6, 7, 8, 9] });
  const w = g.warden();
  g.player.oil = 1000;
  g.fx.length = 0;
  g.damage(w, Math.ceil(w.maxHp * 0.4), 'melee', g.player);
  assert.ok(!logHas(g, /drinks the moss-light/), 'the black-out line is rewritten');
  assert.ok(logHas(g, /reaches for the moss-light/));
  assert.ok(logHas(g, /finds the city's lamps burning/));
  assert.ok(!g.fx.some((f) => f.t === 'phase' && f.kind === 'darken'), 'the screen keeps its light');
  // Fewer lamps: it still goes black.
  const d = onDepth(15, 'starve-1', { lamps: [2] });
  const w2 = d.warden();
  d.fx.length = 0;
  d.damage(w2, Math.ceil(w2.maxHp * 0.4), 'melee', d.player);
  assert.ok(d.fx.some((f) => f.t === 'phase' && f.kind === 'darken'));
});

test('an alchemist\'s Warden shrugs off a thrown potion, not a flask of oil', () => {
  const chron = emptyChronicle();
  chron.wardenMemory = ['alchemist'];
  const g = onDepth(15, 'alch-1', { chronicle: chron });
  const w = g.warden();
  w.asleep = false;
  const spot = g.freeNear(w.x - 3, w.y, 2);
  g.player.x = spot.x; g.player.y = spot.y; g.afterMove();
  const oil = giveFlask(g, 1);
  const hp0 = w.hp;
  g.throwItem(oil.id, w.x, w.y);
  assert.ok(!logHas(g, /runs off it like rain/), 'oil is no potion');
  assert.ok(!w.shrugged?.[w.phase || 0]);
  assert.ok(w.hp < hp0, 'the oil burns it');
  const pot = g.makeItem('p_confuse', {});
  g.player.inv.push(pot);
  g.throwItem(pot.id, w.x, w.y);
  assert.ok(logHas(g, /runs off it like rain/));
  assert.ok(!w.status.confused);
});

test('a lamp survives leaving and coming back (packed level)', () => {
  const g = onDepth(9);
  besideLamp(g);
  g.lightLamp();
  const l = { ...g.level.lamp };
  g.enterLevel(10, { arrive: 'down' });
  g.enterLevel(9, { arrive: 'up' });
  assert.deepEqual({ x: g.level.lamp.x, y: g.level.lamp.y, lit: g.level.lamp.lit }, { x: l.x, y: l.y, lit: true });
  assert.equal(tileAt(g.level, l.x, l.y), T.LAMP_LIT);
  assert.ok(g.lightSources().some((q) => q.kind === 'cityLamp'));
  // And through a save.
  const s = JSON.parse(JSON.stringify(g.toJSON()));
  const g2 = new Game(reg, s);
  assert.ok(g2.level.lamp.lit && g2.s.lamps[9]);
});

test('wave 3 together: the Chronicle counts lamps relit and landmarks found', () => {
  // (src/landmarks.js registers its reducer when game.js loads it.)
  const out = advanceChronicle(emptyChronicle(), { depth: 9 }, [
    { t: 'lampLit', depth: 2 }, { t: 'lampLit', depth: 3 },
    { t: 'landmark', id: 'great_kiln', depth: 9 }, { t: 'landmark', id: 'well_shaft', depth: 1 },
  ]).chron;
  assert.equal(out.totals.lampsLit, 2, 'two lamps');
  assert.equal(out.totals.landmarks, 2);
  assert.equal(out.flags.landmarks.great_kiln, out.night);
  const again = advanceChronicle(out, {}, [{ t: 'landmark', id: 'great_kiln', depth: 9 }]).chron;
  assert.equal(again.totals.landmarks, 3);
  assert.equal(again.flags.landmarks.great_kiln, out.night, 'the first night is kept');
});

// ---------- integration fixes (w3-merge) ----------
test('a lamp is never placed where its ring would light an umbral arch, bridge or stair', () => {
  let withBoth = 0;
  for (let s = 0; s < 80; s++) {
    const g = new Game(reg).newRun('ul' + s);
    for (let d = 3; d <= 13; d++) {
      g.enterLevel(d);
      const lv = g.level, l = lv.lamp;
      if (!l) continue;
      const um = [];
      for (let i = 0; i < lv.tiles.length; i++) if (TILE[lv.tiles[i]]?.umbral) um.push(i);
      if (!um.length) continue;
      withBoth++;
      for (const i of um) {
        const x = i % lv.w, y = (i / lv.w) | 0;
        assert.ok(!(edist(x, y, l.x, l.y) <= L.LAMP_RADIUS + 0.5 && g.clearLine(l.x, l.y, x, y)), `ul${s} depth ${d}: lamp ${l.x},${l.y} reaches ${TILE[lv.tiles[i]].name} at ${x},${y}`);
      }
    }
  }
  assert.ok(withBoth > 100, `levels with a lamp and umbral tiles: ${withBoth}`);
});

test('the Shaft shows a dark lamp mark only on depths reached this descent', () => {
  const g = onDepth(4);
  g.s.stats.deepest = 4;
  assert.match(lampMarker(g, 3), /lampmk dark/);
  assert.equal(lampMarker(g, 9), '', 'not yet reached');
  g.s.lamps = { 9: true };
  assert.match(lampMarker(g, 9), /lampmk lit/, 'a lit lamp always shows');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
