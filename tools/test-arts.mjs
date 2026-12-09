#!/usr/bin/env node
// Tests for the weapon arts (roadmap group 4, item 3): the shove of the mace and
// the great hammer, and the lamphook's reach and pull. Engine in src/arts.js,
// numbers in src/data/arts.js, the pack in src/packs/arts.js.
// Run with: node tools/test-arts.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { ARTS, SHOVE, HOOK } from '../src/data/arts.js';
import { FIRE } from '../src/data/surfaces.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { makeRegistry, Bot } from './sim.mjs';
import { KEY_TEXT } from '../src/ui-help.js';
import { diceRange } from '../src/rng.js';
import { whatsNewLines } from '../src/ui-whatsnew.js';
import { TUNING } from '../src/data/tuning.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A plain open hall (x 2-69, y 2-37) at depth 3, nothing in it, you at (30, 20).
function hall(seed = 'arts') {
  const g = new Game(reg).newRun(seed, 'wanderer');
  g.enterLevel(3);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  lv.tiles.fill(T.WALL); lv.lit.fill(0); lv.seen.fill(0);
  for (let y = 2; y <= 37; y++) for (let x = 2; x <= 69; x++) { lv.tiles[idx(lv, x, y)] = T.FLOOR; lv.seen[idx(lv, x, y)] = 1; }
  lv.traps = []; lv.specials = []; lv.gutters = []; lv.landmark = null; lv.fuses = [];
  delete lv.umbral; delete lv.umbralLit; delete lv.hollow; delete lv.darkZones; delete lv.lamp;
  lv.start = { x: 4, y: 4 }; lv.stairs = { x: 66, y: 35 }; lv.tiles[idx(lv, 66, 35)] = T.STAIRS;
  delete lv.surf; delete lv.surfT;
  g.player.x = 30; g.player.y = 20; g.player.hp = g.player.maxHp = 400;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const tile = (g, x, y, t) => { g.level.tiles[idx(g.level, x, y)] = t; g.level.version++; g.lightDirty(); g.afterMove(); };
const foe = (g, type, x, y, hp = 500) => { const m = g.spawn(type, x, y, { asleep: false }); m.energy = 0; m.hp = m.maxHp = hp; g.afterMove(); return m; };
const wield = (g, type) => { const it = g.makeItem(type); g.addToInventory(it); const own = g.player.inv.find((x) => x.type === type); g.player.equip.weapon = own.id; return own; };
const lore = (g, name) => g.s.log.some((l) => new RegExp(name).test(l.text));
// Every blow lands, and every shove happens, while fn runs.
function sure(g, fn) {
  const hc = g.hitChance, chance = reg.item.mace.art.chance, hchance = reg.item.hammer.art.chance;
  g.hitChance = () => 1; reg.item.mace.art.chance = 1; reg.item.hammer.art.chance = 1;
  try { return fn(); } finally { g.hitChance = hc; reg.item.mace.art.chance = chance; reg.item.hammer.art.chance = hchance; }
}

test('the three weapons carry their arts, and each art has words, an effect and a sound', () => {
  assert.deepEqual(reg.item.mace.art, { kind: 'shove', chance: 0.35 });
  assert.deepEqual(reg.item.hammer.art, { kind: 'shove', chance: 0.6 });
  assert.deepEqual(reg.item.lamphook.art, { kind: 'hook' });
  assert.equal(HOOK.reach, 2);
  const g = hall();
  assert.match(g.artText(reg.item.mace), /35%/);
  assert.match(g.artText(reg.item.hammer), /60%/);
  assert.match(g.artText(reg.item.lamphook), /press v/);
  assert.equal(g.artText(reg.item.dagger), '');
  for (const t of ['shove', 'hook']) assert.ok(SOUNDS[FX_SOUNDS[t]], `${t} is heard`);
  for (const k of Object.keys(ARTS)) assert.equal(typeof ARTS[k].text, 'function');
});

test('a mace blow that lands knocks the foe a step straight back', () => {
  const g = hall(), p = g.player;
  wield(g, 'mace');
  const m = foe(g, 'goblin', p.x + 1, p.y);
  // (A blow that glances off does no damage, and only a blow that lands shoves.)
  for (let i = 0; i < 12 && !g.fx.some((e) => e.t === 'shove'); i++) { g.fx.length = 0; m.x = p.x + 1; m.y = p.y; sure(g, () => g.move(1, 0)); }
  // (It may have stepped back up to you since, on its own turn.)
  assert.ok(g.fx.some((e) => e.t === 'shove' && e.kind === 'knock' && e.x === p.x + 2 && e.y === p.y && e.from[0] === p.x + 1), 'one step back');
  assert.ok(g.s.log.some((l) => /knocked back/.test(l.text)));
  // Diagonal too.
  const h = hall('diag'), q = h.player;
  wield(h, 'hammer');
  const d = foe(h, 'goblin', q.x - 1, q.y - 1);
  for (let i = 0; i < 12 && !h.fx.some((e) => e.t === 'shove'); i++) { h.fx.length = 0; d.x = q.x - 1; d.y = q.y - 1; sure(h, () => h.move(-1, -1)); }
  assert.ok(h.fx.some((e) => e.t === 'shove' && e.x === q.x - 2 && e.y === q.y - 2));
});

test('no art, no shove: a dagger blow leaves the foe where it stood, and rolls nothing extra', () => {
  const g = hall(), p = g.player;
  wield(g, 'dagger');
  const m = foe(g, 'goblin', p.x + 1, p.y);
  sure(g, () => g.move(1, 0));
  assert.deepEqual([m.x, m.y], [p.x + 1, p.y]);
  assert.ok(!g.fx.some((e) => e.t === 'shove'));
});

test('slammed: shoved into a wall it takes SHOVE.wall damage, and Slammed is found', () => {
  const g = hall(), p = g.player;
  const m = foe(g, 'goblin', p.x + 1, p.y);
  tile(g, p.x + 2, p.y, T.WALL);
  const [lo, hi] = diceRange(SHOVE.wall);
  assert.equal(g.shove(m, 1, 0), 'slammed');
  assert.deepEqual([m.x, m.y], [p.x + 1, p.y], 'the wall did not move');
  assert.ok(m.hp <= 500 - lo && m.hp >= 500 - hi, `wall damage ${500 - m.hp}`);
  assert.ok(lore(g, 'Slammed'), 'the Lore entry');
  // A closed door is as hard as a wall.
  const n = foe(g, 'goblin', p.x, p.y + 1);
  tile(g, p.x, p.y + 2, T.DOOR);
  assert.equal(g.shove(n, 0, 1), 'slammed');
  assert.equal(g.level.tiles[idx(g.level, p.x, p.y + 2)], T.DOOR, 'the door stays shut');
});

test('slammed into a brazier, it catches fire', () => {
  const g = hall(), p = g.player;
  const m = foe(g, 'goblin', p.x + 1, p.y);
  tile(g, p.x + 2, p.y, T.BRAZIER);
  assert.equal(g.shove(m, 1, 0), 'slammed');
  assert.ok(m.status.burning > 0);
});

test('collided: shoved into another monster, both are hurt and neither moves', () => {
  const g = hall(), p = g.player;
  const a = foe(g, 'goblin', p.x + 1, p.y), b = foe(g, 'goblin', p.x + 2, p.y);
  const [lo, hi] = diceRange(SHOVE.collide);
  assert.equal(g.shove(a, 1, 0), 'collided');
  assert.deepEqual([a.x, a.y, b.x, b.y], [p.x + 1, p.y, p.x + 2, p.y]);
  for (const m of [a, b]) assert.ok(m.hp <= 500 - lo && m.hp >= 500 - hi);
  assert.ok(b.hunting, 'the other one is not pleased');
  assert.ok(lore(g, 'Collided'));
});

test('dropped: shoved into a chasm it takes the normal one-depth fall', () => {
  const g = hall(), p = g.player;
  const m = foe(g, 'goblin', p.x + 1, p.y, 7);
  tile(g, p.x + 2, p.y, T.CHASM);
  assert.equal(g.shove(m, 1, 0), 'dropped');
  assert.ok(!g.s.monsters.includes(m), 'gone from this depth');
  const below = g.s.pendingFalls?.[4] || [];
  assert.ok(below.some((f) => f.kind === 'monster' && f.type === 'goblin' && f.hp === 7), 'waiting on the next depth, its wounds and all');
  assert.ok(lore(g, 'Dropped'));
});

test('shoved into fire it catches; onto oil it slides a step further', () => {
  const g = hall(), p = g.player;
  const m = foe(g, 'goblin', p.x + 1, p.y);
  g.addSurface(p.x + 2, p.y, 'fire');
  g.shove(m, 1, 0);
  assert.deepEqual([m.x, m.y], [p.x + 2, p.y]);
  assert.ok(m.status.burning >= FIRE.burning, 'it caught');
  const h = hall('oil'), q = h.player;
  const n = foe(h, 'goblin', q.x + 1, q.y);
  h.addSurface(q.x + 2, q.y, 'oil');
  assert.equal(SHOVE.slide, 1);
  assert.equal(h.shove(n, 1, 0), 'moved');
  assert.deepEqual([n.x, n.y], [q.x + 3, q.y], 'slid one step on');
  // ...and slid into a wall, it slams.
  const k = hall('oil-wall'), r = k.player;
  const o = foe(k, 'goblin', r.x + 1, r.y);
  k.addSurface(r.x + 2, r.y, 'oil');
  tile(k, r.x + 3, r.y, T.WALL);
  assert.equal(k.shove(o, 1, 0), 'slammed');
  assert.deepEqual([o.x, o.y], [r.x + 2, r.y]);
});

test('ground it cannot stand on holds it; bosses and steady monsters do not budge', () => {
  const g = hall(), p = g.player;
  const m = foe(g, 'goblin', p.x + 1, p.y);
  const lv = g.level;
  // A tile the walkable filter refuses this goblin.
  const was = g.walkableAt;
  g.walkableAt = function (x, y, who) { return x === p.x + 2 && y === p.y && who === m ? false : was.call(this, x, y, who); };
  assert.equal(g.shove(m, 1, 0), 'held');
  g.walkableAt = was;
  assert.deepEqual([m.x, m.y], [p.x + 1, p.y]);
  m.hp = 500;
  const boss = Object.values(reg.monster).find((d) => d.boss);
  const b = foe(g, boss.id, p.x - 1, p.y);
  assert.equal(g.shove(b, -1, 0), 'steady');
  assert.deepEqual([b.x, b.y], [p.x - 1, p.y]);
  void lv;
});

test('the hook: v reaches two tiles over open ground; a hit pulls the foe in, and Hooked is found', () => {
  const g = hall(), p = g.player;
  wield(g, 'lamphook');
  assert.equal(g.hookReach(), 2);
  const m = foe(g, 'goblin', p.x + 2, p.y + 2);
  const h = g.hookPath(m.x, m.y);
  assert.equal(h.target, m);
  const turn = g.s.turn;
  sure(g, () => assert.ok(g.hookAt(m.x, m.y)));
  assert.ok(g.s.turn > turn, 'it takes a turn');
  assert.deepEqual([m.x, m.y], [p.x + 1, p.y + 1], 'pulled a step closer');
  assert.ok(m.hp < 500, 'and hit');
  assert.ok(lore(g, 'Hooked'));
  assert.ok(g.fx.some((e) => e.t === 'hook'));
});

test('the hook cannot reach through walls or past a monster, and costs no time when it cannot', () => {
  const g = hall(), p = g.player;
  wield(g, 'lamphook');
  const m = foe(g, 'goblin', p.x + 2, p.y);
  tile(g, p.x + 1, p.y, T.PILLAR);
  const turn = g.s.turn;
  assert.equal(g.hookAt(m.x, m.y), false);
  assert.equal(g.s.turn, turn);
  tile(g, p.x + 1, p.y, T.FLOOR);
  foe(g, 'goblin', p.x + 1, p.y);
  assert.ok(!g.hookPath(m.x, m.y).target, 'a monster in the way');
  assert.ok(!g.hookPath(p.x + 3, p.y).target, 'too far');
  wield(g, 'dagger');
  assert.equal(g.hookReach(), 0);
  assert.match(g.hookPath(m.x, m.y).why, /lamphook/);
});

test('the hook pulls across burning ground: the foe lands in it and catches', () => {
  const g = hall(), p = g.player;
  wield(g, 'lamphook');
  const m = foe(g, 'goblin', p.x - 2, p.y);
  g.addSurface(p.x - 1, p.y, 'fire');
  g.afterMove();
  sure(g, () => g.hookAt(m.x, m.y));
  assert.deepEqual([m.x, m.y], [p.x - 1, p.y]);
  assert.ok(m.status.burning > 0);
});

test('an adjacent lamphook blow is a plain blow; a monster hitting you never shoves you', () => {
  const g = hall(), p = g.player;
  wield(g, 'lamphook');
  const m = foe(g, 'goblin', p.x + 1, p.y);
  sure(g, () => g.move(1, 0));
  assert.deepEqual([m.x, m.y], [p.x + 1, p.y]);
  // A monster with a mace (if one ever has the field) is not you: artHit ignores it.
  const ox = p.x, oy = p.y;
  g.artHit(m, p, 5);
  assert.deepEqual([p.x, p.y], [ox, oy]);
});

test('teaching: the Keys tab says v reaches with a lamphook; a once-only hint for each art', () => {
  assert.match(KEY_TEXT.fire, /lamphook/);
  const shove = HINTS.find((h) => h.id === 'shove'), hook = HINTS.find((h) => h.id === 'hook');
  assert.ok(shove && hook, 'two hints');
  const g = hall();
  wield(g, 'hammer');
  assert.equal(shove.when(g, { t: 'tick' }), true);
  assert.equal(hook.when(g, { t: 'tick' }), false);
  wield(g, 'lamphook');
  assert.equal(hook.when(g, { t: 'tick' }), true);
  assert.equal(hook.key, 'v');
  assert.ok(whatsNewLines().some((b) => b.id === 'arts' && /lamphook/.test(b.text)), 'a What\'s new line');
  assert.equal(TUNING.SHOVE, SHOVE, 'on --tune');
  assert.equal(TUNING.HOOK, HOOK);
  const h = hall('dagger');
  wield(h, 'dagger');
  assert.equal(shove.when(h, { t: 'tick' }), false);
  assert.equal(hook.when(h, { t: 'tick' }), false);
});

test('a save and load mid-fight plays on the same (arts keep no state of their own)', () => {
  const g = hall(), p = g.player;
  wield(g, 'hammer');
  foe(g, 'ogre', p.x + 1, p.y).hunting = true;
  const h = new Game(reg, JSON.parse(JSON.stringify(g)));
  for (let i = 0; i < 6; i++) { const m = g.s.monsters[0]; const n = h.s.monsters[0]; if (m && m.hp > 0) g.move(Math.sign(m.x - g.player.x), Math.sign(m.y - g.player.y)); else g.wait(); if (n && n.hp > 0) h.move(Math.sign(n.x - h.player.x), Math.sign(n.y - h.player.y)); else h.wait(); }
  assert.equal(h.rng.s, g.rng.s);
  assert.deepEqual(h.s.monsters.map((m) => [m.x, m.y, m.hp]), g.s.monsters.map((m) => [m.x, m.y, m.hp]));
});

test('the bot hooks a hunter two tiles off when it wields a lamphook, and never gets stuck on it', () => {
  const g = hall(), p = g.player;
  wield(g, 'lamphook');
  const m = foe(g, 'goblin', p.x + 2, p.y);
  m.hunting = true; m.target = { x: p.x, y: p.y };
  g.afterMove();
  const bot = new Bot(g);
  const turn = g.s.turn;
  assert.ok(bot.step(), 'it acts');
  assert.ok(g.s.turn > turn);
  assert.ok((bot.notes.hooked || 0) >= 1, 'it used the hook');
});

// ---------- review fixes (r4) ----------
test('only a blow that does damage can shove', () => {
  const g = hall(), p = g.player;
  wield(g, 'mace');
  const m = foe(g, 'goblin', p.x + 1, p.y);
  sure(g, () => g.artHit(p, m, 0));
  assert.deepEqual([m.x, m.y], [p.x + 1, p.y], 'no damage, no shove');
  sure(g, () => g.artHit(p, m, 3));
  assert.deepEqual([m.x, m.y], [p.x + 2, p.y], 'damage: shoved');
});

test('the hook pulls into the cell it checked, even on a knight\'s move', () => {
  const g = hall(), p = g.player;
  wield(g, 'lamphook');
  const m = foe(g, 'goblin', p.x + 2, p.y + 1);
  foe(g, 'rat', p.x + 1, p.y); // beside the line the hook checks, not on it
  const h = g.hookPath(m.x, m.y);
  assert.equal(h.target, m);
  const mid = h.path[0];
  sure(g, () => assert.ok(g.hookAt(m.x, m.y)));
  assert.deepEqual([m.x, m.y], mid, 'pulled into the checked cell');
  assert.ok(!g.s.log.some((l) => /will not come/.test(l.text)));
  // And mirrored: with the checked cell taken, the hook cannot reach at all.
  const g2 = hall(), p2 = g2.player;
  wield(g2, 'lamphook');
  const m2 = foe(g2, 'goblin', p2.x + 2, p2.y + 1);
  const mid2 = g2.hookPath(m2.x, m2.y).path[0];
  foe(g2, 'rat', mid2[0], mid2[1]);
  assert.ok(!g2.hookPath(m2.x, m2.y).target, 'blocked where it would land');
});

test('hooked across fire, the foe catches at once (not only at the end of the turn)', () => {
  const g = hall(), p = g.player;
  wield(g, 'lamphook');
  const m = foe(g, 'goblin', p.x - 2, p.y);
  g.addSurface(p.x - 1, p.y, 'fire');
  g.afterMove();
  g.s.log.length = 0;
  sure(g, () => g.hookAt(m.x, m.y));
  assert.ok(g.s.log.some((l) => /lands in the flames and catches/.test(l.text)), 'the landing line');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
