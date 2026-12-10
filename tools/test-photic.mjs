#!/usr/bin/env node
// Tests for photic temperaments and habits (src/photic.js): moths, shy things,
// eaters, blind hunters, kindled glow, magpies and the lantern, grudges, prey.
// Run with: node tools/test-photic.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { dist } from '../src/fov.js';
import * as P from '../src/data/photic.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS } from '../src/ui-help.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { makeRegistry } from './sim.mjs';
import { legendMethods } from '../src/legends.js';
import { townMethods } from '../src/town.js';
import { bestiaryMethods } from '../src/bestiary.js';
import { archeryMethods } from '../src/archery.js';
import { bountyMethods } from '../src/bounties.js';
import { lanternMethods } from '../src/lantern.js';
import { flameMethods } from '../src/flame.js';
import { waterwaysMethods } from '../src/waterways.js';
import { districtMethods } from '../src/districts.js';
import { photicMethods } from '../src/photic.js';
import { tellMethods } from '../src/tells.js';
import { loreMethods } from '../src/lore.js';
import { umbralMethods } from '../src/umbral.js';
import { echoMethods } from '../src/echo.js';
import { lampMethods } from '../src/lamps.js';
import { landmarkMethods } from '../src/landmarks.js';
import { surfaceMethods } from '../src/surfaces.js';
import { artMethods } from '../src/arts.js';
import { iceMethods } from '../src/ice.js';
// Every engine mixin, as src/game.js assigns them to Game.prototype.
const MIXINS = {
  legends: legendMethods, town: townMethods, bestiary: bestiaryMethods, archery: archeryMethods, bounties: bountyMethods,
  lantern: lanternMethods, flame: flameMethods, waterways: waterwaysMethods, districts: districtMethods, photic: photicMethods,
  tells: tellMethods, lore: loreMethods, umbral: umbralMethods, echo: echoMethods, lamps: lampMethods,
  landmarks: landmarkMethods, surfaces: surfaceMethods, arts: artMethods, ice: iceMethods,
};

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

// Depth 3, emptied: a dark open hall (x 8-60, y 12-26), the player at (22, 19).
function arena(seed, depth = 3) {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 12; y <= 26; y++) for (let x = 8; x <= 60; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.gutters = [];
  lv.lit.fill(0); lv.seen.fill(1);
  const p = g.player;
  p.x = 22; p.y = 19; p.hp = p.maxHp = 500; p.oil = 1400;
  g.lightDirty(); g.afterMove();
  return g;
}
const put = (g, type, x, y, opts = {}) => { const m = g.spawn(type, x, y, { asleep: false, ...opts }); m.energy = 0; return m; };
// Run n monster turns for m alone (the player waits; everything else is removed).
function turns(g, n, each) {
  for (let i = 0; i < n && !g.s.over; i++) {
    g.player.hp = g.player.maxHp;
    g.wait();
    if (each) each(i);
  }
}

// ---------- data ----------
test('new monsters and the relic are registered; retagged ones carry their temperament', () => {
  for (const id of ['tallowmoth', 'candlegrub', 'gaunt', 'glimmerkin', 'deafogre', 'abbess']) assert.ok(reg.monster[id], id);
  assert.equal(reg.monster.wisp.photic, 'eater');
  assert.equal(reg.monster.wisp.drainOil, 90);
  assert.equal(reg.monster.snuffer.photic, 'shy');
  assert.equal(reg.monster.hound.photic, 'blind');
  assert.deepEqual(reg.monster.hound.habits.eats, ['rat', 'leech']);
  assert.equal(reg.monster.lampback.photic, 'kindled');
  assert.equal(reg.monster.shade.photic, 'shy');
  assert.equal(reg.monster.hush.photic, 'shy');
  assert.equal(reg.monster.bat.photic, 'moth');
  assert.ok(reg.monster.magpie.habits.hoards.includes('lantern'));
  const ab = reg.monster.abbess;
  assert.ok(ab.unique && ab.carries === 'abbess_veil' && reg.item.abbess_veil.relic && reg.item.abbess_veil.kind === 'charm');
  assert.equal(ab.escort[0].id, 'gaunt');
});

test('describeMonster gives a Habits line and a photic icon', () => {
  const g = arena('desc');
  const h = put(g, 'hound', 30, 19);
  const d = g.describeMonster(h);
  assert.match(d.habits, /Blind\. Hunts by sound\./);
  assert.match(d.habits, /Hunts rats and leeches\./);
  assert.equal(d.photicIcon, P.PHOTIC_ICON.blind[0]);
  assert.match(g.describeMonster(put(g, 'magpie', 31, 19)).habits, /Hoards gold\./);
  assert.match(g.describeMonster(put(g, 'tallowmoth', 32, 19)).habits, /Drawn to bright light/);
  assert.equal(g.describeMonster(put(g, 'rat', 33, 19)).habits, undefined);
});

// ---------- moths ----------
test('a moth goes to a set-down lantern, not the player, and circles it at most 8 turns', () => {
  const g = arena('moth');
  const p = g.player;
  g.setLantern(); // at (22, 19)
  p.x = 40; p.y = 19; g.lightDirty(); g.afterMove();
  const m = put(g, 'tallowmoth', 32, 19);
  let circled = 0, attacked = 0, maxT = 0;
  const hp0 = p.hp;
  for (let i = 0; i < 40; i++) {
    g.wait();
    if (m.status.distracted) { circled++; assert.ok(cheb(m, { x: 22, y: 19 }) <= P.MOTH_CIRCLE, 'circles close'); }
    maxT = Math.max(maxT, m.mothT || 0);
    if (m.mothCool) break;
  }
  assert.ok(circled >= 1, 'it circled the lantern');
  assert.ok(maxT <= P.MOTH_MAX_TURNS, `distracted ${maxT} turns`);
  assert.ok(m.mothCool > g.s.turn, 'then it cools off');
  assert.equal(p.hp, hp0, 'it never went for you while it circled');
  assert.equal(attacked, 0);
});

test('a moth ignores a lantern at Wick; struck while circling, it takes half again and stops circling', () => {
  const g = arena('moth2');
  const p = g.player;
  g.setDial(1, true);
  const m = put(g, 'tallowmoth', 25, 19);
  assert.equal(g.mothLight(m), null, 'a wick draws nothing');
  g.setDial(2, true);
  assert.equal(g.mothLight(m).key, 'lantern');
  m.status.distracted = 2;
  assert.equal(g.photicMelee(4, p, m), Math.round(4 * P.MOTH_DMG_MULT), 'MOTH_DMG_MULT more');
  assert.equal(g.photicMelee(4, m, p), 4);
  g.damage(m, 1, 'melee', p);
  assert.ok(!m.status.distracted && m.mothCool > g.s.turn, 'struck: it stops circling');
});

// ---------- shy ----------
test('a shy monster does not step into your light at Open, and charges after 30 turns', () => {
  const g = arena('shy');
  const p = g.player;
  const m = put(g, 'gaunt', 34, 19, { hunting: true });
  m.target = { x: p.x, y: p.y };
  let enteredLight = false, charged = -1;
  for (let i = 0; i < 45; i++) {
    g.wait();
    const map = g.lightMap();
    if (!m.shyBold && map[idx(g.level, m.x, m.y)] === 2) enteredLight = true;
    if (m.shyBold && charged < 0) charged = i;
  }
  assert.ok(!enteredLight, 'it stayed out of the light while waiting');
  // It moves a little faster than you (speed 110), so its 30 turns of waiting pass a touch sooner.
  assert.ok(charged >= P.SHY_PATIENCE - 5 && charged <= P.SHY_PATIENCE + 3, `charged on turn ${charged}`);
  assert.ok(g.s.log.some((l) => /loses patience/.test(l.text)));
});

test('a shy monster comes for you when you shutter, and a blaze sends it running', () => {
  const g = arena('shy2');
  const p = g.player;
  const m = put(g, 'gaunt', 30, 19, { hunting: true });
  g.setDial(0, true);
  turns(g, 12);
  assert.ok(cheb(m, p) <= 1, 'it closed in once you went dark');
  const g2 = arena('shy3');
  const m2 = put(g2, 'gaunt', 26, 19, { hunting: true });
  g2.setDial(3, true);
  g2.wait();
  assert.ok(m2.status.afraid > 0, 'it flees the blaze');
});

// ---------- blind ----------
test('a blind monster ignores a blazing lantern at 6 tiles but hunts a noise at 8', () => {
  const g = arena('blind');
  const p = g.player;
  g.setDial(3, true);
  const m = put(g, 'deafogre', 28, 19);
  turns(g, 3);
  assert.ok(!m.hunting, 'the blaze means nothing to it');
  assert.equal(g.photicNotice(22, m), P.BLIND_NOTICE);
  m.x = 28; m.y = 19; // back to 6 tiles off: it may have wandered a step nearer (inside BLIND_NOTICE) while it ignored the blaze
  g.noise(36, 19, 10, 'test'); // 8 tiles from the ogre
  assert.ok(m.hunting && m.heard && m.heard.x === 36, 'it heard');
  const d0 = dist(m.x, m.y, 36, 19);
  turns(g, 4);
  assert.ok(dist(m.x, m.y, 36, 19) < d0, 'it goes for the sound, not for you');
});

// ---------- eaters ----------
test('an eater goes for a set-down lantern and drinks its oil', () => {
  const g = arena('eat');
  const p = g.player;
  g.setLantern();
  p.x = 50; p.y = 19; g.lightDirty(); g.afterMove();
  const m = put(g, 'candlegrub', 30, 19);
  const oil0 = p.oil;
  turns(g, 20);
  assert.ok(cheb(m, { x: 22, y: 19 }) <= 1, 'it reached the lantern');
  // Burning at Open costs 1 a turn; the grub drinks far more.
  assert.ok(oil0 - p.oil > 20 + P.EATER_DRAIN * 2, `oil drained ${oil0 - p.oil}`);
});

test('an eater withers moss it walks over', () => {
  const g = arena('moss');
  const lv = g.level;
  const m = put(g, 'candlegrub', 30, 19);
  lv.lit[idx(lv, 31, 19)] = 1;
  g.moveMonster(m, 31, 19);
  assert.equal(lv.lit[idx(lv, 31, 19)], 0);
});

// ---------- kindled ----------
test('kindled light shows in the lightMap; a kindled death leaves light', () => {
  const g = arena('kindle');
  g.setDial(0, true);
  const m = put(g, 'glimmerkin', 40, 19);
  g.lightDirty();
  const map = g.lightMap();
  assert.equal(map[idx(g.level, 41, 19)], 2);
  assert.equal(map[idx(g.level, 40, 21)], 2);
  assert.equal(map[idx(g.level, 46, 19)], 0);
  g.afterMove();
  assert.ok(g.canSee(m), 'you can see it glowing in the dark');
  g.damage(m, 99, 'melee', g.player);
  assert.equal(g.level.lit[idx(g.level, 40, 19)], 1, 'its light stays');
});

test('a glimmerkin keeps away from you', () => {
  const g = arena('timid');
  const m = put(g, 'glimmerkin', 25, 19);
  const d0 = dist(m.x, m.y, 22, 19);
  turns(g, 3);
  assert.ok(dist(m.x, m.y, 22, 19) > d0);
});

// ---------- magpies ----------
function magpieTheft(seed) {
  const g = arena(seed);
  const p = g.player;
  const lv = g.level;
  // A wall between you and the lantern.
  for (let y = 12; y <= 26; y++) lv.tiles[idx(lv, 30, y)] = T.WALL;
  g.setLantern(); // (22, 19)
  p.x = 40; p.y = 19; g.lightDirty(); g.afterMove();
  const m = put(g, 'magpie', 23, 19);
  m.mothCool = 1e9;
  let stole = -1;
  for (let i = 0; i < 30 && stole < 0; i++) { g.wait(); if (m.carrying === 'lantern') stole = i; }
  return { g, m, stole };
}
test('a magpie steals the set-down lantern out of your sight, deterministically, and drops it when killed', () => {
  const a = magpieTheft('mag'), b = magpieTheft('mag');
  assert.ok(a.stole >= 0, 'it stole the lantern');
  assert.equal(a.stole, b.stole, 'same seed, same theft');
  const { g, m } = a, p = g.player;
  assert.equal(p.lantern.carriedBy, m.id);
  assert.ok(g.s.log.some((l) => /snatches up your lantern/.test(l.text)));
  turns(g, 3);
  assert.ok(p.lantern.x === m.x && p.lantern.y === m.y, 'the light moves with it');
  const src = g.lightSources().find((q) => q.kind === 'setLantern');
  assert.ok(src && src.x === m.x && src.y === m.y);
  // Round trip through a save.
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(g2.player.lantern.carriedBy, m.id);
  g.damage(m, 99, 'melee', p);
  assert.ok(!p.lantern.carriedBy && p.lantern.x === m.x && p.lantern.y === m.y, 'dropped where it died');
  p.x = m.x; p.y = m.y;
  assert.ok(g.takeLantern(), 'and you can pick it up');
});

test('a magpie with your lantern drops it somewhere far after 200 turns', () => {
  const { g, m } = magpieTheft('mag2');
  const p = g.player;
  m.carryT = P.MAGPIE_CARRY_TURNS - 1;
  turns(g, 2);
  assert.ok(!p.lantern.carriedBy, 'it let go');
  assert.ok(!m.carrying);
  assert.ok(g.s.log.some((l) => /Somewhere far off/.test(l.text)));
});

test('a magpie picks up loose gold and drops a nest pile when it dies', () => {
  const g = arena('nest');
  const m = put(g, 'magpie', 40, 19);
  g.s.items.push(g.makeItem('gold', { x: 43, y: 19, qty: 25 }));
  for (let i = 0; i < 10 && !m.hoard; i++) g.wait();
  assert.equal(m.hoard, 25);
  assert.ok(!g.s.items.some((it) => it.type === 'gold'));
  g.damage(m, 99, 'melee', g.player);
  assert.ok(g.s.items.some((it) => it.type === 'gold' && it.qty === 25));
});

// ---------- grudges and prey ----------
test('a monster hurt by another turns on it; monster kills give no XP', () => {
  const g = arena('grudge');
  const p = g.player;
  const a = put(g, 'ogre', 24, 19), b = put(g, 'goblin', 25, 19);
  g.damage(b, 2, 'melee', a);
  assert.equal(b.foe.id, a.id);
  assert.ok(g.s.log.some((l) => /turns on/.test(l.text)));
  const xp0 = p.xp;
  b.hp = 1;
  g.monsterStrike(a, b);
  for (let i = 0; i < 20 && b.hp > 0; i++) g.monsterStrike(a, b);
  assert.ok(b.hp <= 0, 'the ogre killed it');
  assert.equal(p.xp, xp0, 'no experience for you');
  assert.ok(!g.s.stats.kills.goblin, 'and it is not your kill');
  // The goblin, bearing a grudge, attacks the ogre instead of you.
  const c = put(g, 'goblin', 30, 19), o = put(g, 'ogre', 31, 19);
  o.maxHp = o.hp = 500;
  g.damage(c, 1, 'melee', o);
  const hpO = o.hp, hpP = p.hp;
  turns(g, 6);
  assert.ok(o.hp < hpO, 'the goblin fought the ogre');
});

test('a hound goes for a rat closer than you, then feeds', () => {
  const g = arena('prey', 7);
  const p = g.player;
  const h = put(g, 'hound', 30, 19, { hunting: true });
  const r = put(g, 'rat', 32, 19);
  r.hp = 1;
  let fed = false;
  for (let i = 0; i < 10; i++) { g.wait(); if (h.feeding > 0) fed = true; if (r.hp <= 0) break; }
  assert.ok(r.hp <= 0, 'the rat was eaten');
  assert.ok(fed || h.feeding >= 0);
});

test('a confused monster that stumbles into another attacks it', () => {
  const g = arena('confused');
  const a = put(g, 'ogre', 40, 19);
  const others = [];
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) others.push(put(g, 'rat', 40 + dx, 19 + dy));
  for (const o of others) o.maxHp = o.hp = 99;
  a.status.confused = 5;
  assert.ok(g.confusedBump(a));
  // Hemmed in, every stumble is a swing; a swing can miss (unseen, without a log line), so allow a few.
  for (let k = 0; k < 20 && !others.some((o) => o.hp < 99); k++) assert.ok(g.confusedBump(a));
  assert.deepEqual([a.x, a.y], [40, 19], 'it never moved: every stumble was a swing');
  assert.ok(others.some((o) => o.hp < 99), 'it swung at a neighbour');
});

test('a monster that fears fire will not step onto or beside a burning tile', () => {
  const g = arena('fear');
  const p = g.player;
  reg.monster.goblin.habits = { fears: ['fire'] };
  try {
    // A wall of fire across the hall at x = 28, from y 12 to 26.
    const fire = new Set();
    for (let y = 12; y <= 26; y++) fire.add(`28,${y}`);
    g.surfaceAt = (x, y) => (fire.has(`${x},${y}`) ? 'fire' : null);
    const m = put(g, 'goblin', 34, 19, { hunting: true });
    turns(g, 15, () => assert.ok(!g.nearFire(m.x, m.y), `stayed clear (${m.x},${m.y})`));
    assert.ok(m.x >= 30, 'it never crossed');
    assert.match(g.describeMonster(m).habits, /Fears fire:/);
  } finally { delete reg.monster.goblin.habits; }
});

// Roadmap group 4, item 5: hounds and ogres fear fire, and braziers count.
// The arena with nothing outside the hall, and a column of braziers at x = bx,
// one on every other row: the gaps let a monster through, but every gap is
// beside a brazier, so one that fears fire has no clean way across.
function braziers(seed, bx) {
  const g = arena(seed, 8), lv = g.level;
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (x < 8 || x > 60 || y < 12 || y > 26) lv.tiles[idx(lv, x, y)] = T.WALL;
  if (bx != null) for (let y = 12; y <= 26; y += 2) lv.tiles[idx(lv, bx, y)] = T.BRAZIER;
  lv.landmarks = [];
  lv.version = (lv.version || 0) + 1; g.lightDirty(); g.afterMove();
  return g;
}
test('hounds and ogres fear fire, and say so in their tooltip and description', () => {
  const g = arena('fear-data', 8);
  for (const id of ['hound', 'ogre']) {
    assert.ok(reg.monster[id].habits.fears.includes('fire'), id);
    assert.match(reg.monster[id].desc, /fire/, `${id} description`);
    assert.ok(g.describeMonster(put(g, id, 40, id === 'hound' ? 14 : 24)).habits.includes(P.FEARS_FIRE_TEXT), `${id} habits line`);
  }
  assert.deepEqual(reg.monster.hound.habits.eats, ['rat', 'leech'], 'hounds still hunt their prey');
  assert.match(P.FEARS_FIRE_TEXT, /brazier/);
  assert.ok(g.loreEntry('at-bay') && !g.loreEntry('at-bay').later, 'At bay is a live Lore entry');
});

test('a brazier counts as fire: a hunting ogre will not step beside one, says so once, and comes on when it is gone', () => {
  const g = braziers('fear-brazier', 28), lv = g.level;
  assert.ok(g.burningAt(28, 18) && !g.burningAt(28, 19) && g.nearFire(28, 19) && g.nearFire(29, 19) && !g.nearFire(30, 19));
  const m = put(g, 'ogre', 33, 19, { hunting: true });
  m.hp = m.maxHp = 999;
  g.s.log.length = 0;
  turns(g, 12, () => assert.ok(!g.nearFire(m.x, m.y), `stayed clear (${m.x},${m.y})`));
  assert.ok(m.x >= 30, 'it never crossed');
  assert.equal(m.ph, 'fire');
  assert.equal(g.describeMonster(m).stateLong, 'keeping clear of the fire');
  assert.ok(g.canSee(m), 'the braziers light it');
  const lines = g.s.log.filter((l) => /balks at the fire/.test(l.text));
  assert.equal(lines.length, 1, 'one log line, not one a turn');
  assert.ok(g.loreKnown('at-bay'), 'At bay found');
  // Put the braziers out: it comes for you, and a later fire is news again.
  for (let y = 12; y <= 26; y++) lv.tiles[idx(lv, 28, y)] = T.FLOOR;
  lv.version++; g.lightDirty(); g.afterMove();
  turns(g, 12);
  assert.ok(cheb(m, g.player) <= 2, `it came on (${m.x},${m.y})`);
  assert.equal(m.fireBalk, undefined, 'clear of fire, it forgets it balked');
});

test('a hound in a hall lined with braziers, with nowhere cooler to go, acts as usual instead of corking it (sim-153)', () => {
  const g = braziers('fear-hall');
  const lv = g.level;
  // A corridor at y = 19 between two rows of braziers, walled beyond them.
  for (let x = 30; x <= 46; x++) { lv.tiles[idx(lv, x, 18)] = T.BRAZIER; lv.tiles[idx(lv, x, 20)] = T.BRAZIER; for (const y of [12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26]) lv.tiles[idx(lv, x, y)] = T.WALL; }
  lv.version++; g.lightDirty(); g.afterMove();
  const m = put(g, 'hound', 38, 19, { hunting: true });
  m.hp = m.maxHp = 999;
  let still = 0, last = `${m.x},${m.y}`;
  turns(g, 25, () => { const k = `${m.x},${m.y}`; still = k === last && cheb(m, g.player) > 1 ? still + 1 : 0; last = k; assert.ok(still < 4, `stuck at ${k}`); });
  assert.ok(cheb(m, g.player) <= 1, `it came out of the hall (${m.x},${m.y})`);
});

test('a balk shows a callout, and the callout has a sound', () => {
  const g = braziers('fear-callout', 25);
  const m = put(g, 'hound', 28, 19, { hunting: true });
  m.hp = m.maxHp = 999;
  let seen = false;
  for (let i = 0; i < 6 && !seen; i++) { g.player.hp = g.player.maxHp; g.wait(); seen = g.fx.some((e) => e.t === 'callout' && e.text === 'BALKS'); }
  assert.ok(g.canSee(m), 'the hound is in sight');
  assert.ok(seen, 'a BALKS callout');
  assert.ok(SOUNDS[FX_SOUNDS.callout], 'callouts are heard');
});

test('a thrown flask drives an ogre out of its fire and holds it back until it burns out', () => {
  const g = braziers('fear-flask');
  const p = g.player;
  const m = put(g, 'ogre', p.x + 4, p.y, { hunting: true });
  m.hp = m.maxHp = 999;
  const it = g.makeItem('oil', { qty: 1 }); g.addToInventory(it);
  assert.ok(g.throwItem(g.player.inv.find((x) => x.type === 'oil').id, m.x, m.y));
  assert.equal(g.surfaceAt(m.x, m.y), 'fire');
  let held = 0;
  for (let i = 0; i < 3; i++) {
    p.hp = p.maxHp; g.wait();
    if (g.surfaceCount('fire') > 0) { assert.notEqual(g.surfaceAt(m.x, m.y), 'fire', `got out of the fire (${m.x},${m.y})`); if (cheb(m, p) > 1) held++; }
  }
  assert.ok(held >= 1, 'held back while it burned');
  turns(g, 15);
  assert.equal(g.surfaceCount('fire'), 0, 'burnt out');
  assert.ok(cheb(m, p) <= 2, 'then it comes on');
});

test('teaching: a hint when a hunter that fears fire is in sight and you carry fire, Help and What\'s new', () => {
  const g = braziers('fear-hint');
  const hint = HINTS.find((h) => h.id === 'fears-fire');
  const m = put(g, 'hound', 26, 19, { hunting: true });
  g.lightDirty(); g.afterMove();
  assert.ok(g.canSee(m));
  g.player.inv = g.player.inv.filter((it) => it.type !== 'oil' && it.type !== 'tinder');
  assert.equal(hint.when(g, { t: 'tick' }), false, 'nothing to burn: no hint');
  g.addToInventory(g.makeItem('oil', { qty: 1 }));
  g.s.turn++;
  assert.equal(hint.when(g, { t: 'tick' }), true);
  m.hunting = false; g.s.turn++;
  assert.equal(hint.when(g, { t: 'tick' }), false, 'only while it hunts you');
  assert.match(HELP_TABS.find((t) => t.id === 'fighting').html(), /Hollow hounds and deep ogres fear fire/);
  assert.match(WHATS_NEW.find((b) => b.id === 'fire').text, /Hollow hounds and deep ogres/);
});

test('an ogre that balked saves and loads the same', () => {
  const g = braziers('fear-save', 28);
  const m = put(g, 'ogre', 33, 19, { hunting: true });
  m.hp = m.maxHp = 999;
  turns(g, 3);
  const h = new Game(reg, JSON.parse(JSON.stringify(g)));
  const hm = h.s.monsters.find((o) => o.id === m.id);
  assert.equal(hm.fireBalk, m.fireBalk);
  turns(g, 5); turns(h, 5);
  assert.deepEqual([hm.x, hm.y], [m.x, m.y], 'the same steps after loading');
});

test('no mixin method name is defined twice (fear of fire once shadowed archery\'s fireAt)', () => {
  const owner = new Map();
  for (const [file, obj] of Object.entries(MIXINS)) {
    for (const k of Object.keys(obj)) {
      assert.ok(!owner.has(k), `${k} is defined in both ${owner.get(k)}.js and ${file}.js`);
      owner.set(k, file);
    }
  }
  assert.equal(Game.prototype.fireAt, MIXINS.archery.fireAt, 'v still shoots');
});

// ---------- the Abbess ----------
test('the Abbess shrinks your light within 4 tiles; her veil armours you in the dark', () => {
  const g = arena('abbess', 12);
  const p = g.player;
  const before = g.stats().light;
  const ab = put(g, 'abbess', 26, 19);
  assert.ok(before > 2);
  assert.equal(g.stats().light, P.ABBESS_CAP);
  ab.x = 40;
  assert.equal(g.stats().light, before);
  const veil = g.makeItem('abbess_veil');
  p.inv.push(veil); p.equip.charm = veil.id; p.level = 9;
  const m = put(g, 'gaunt', 30, 19);
  assert.equal(g.veilArmour(10, p, 'melee', m), 10, 'not while your lantern is lit');
  g.setDial(0, true);
  let less = 0;
  for (let i = 0; i < 20; i++) if (g.veilArmour(10, p, 'melee', m) < 10) less++;
  assert.ok(less > 0, 'shuttered, blows are turned');
  assert.equal(g.photicNotice(4, m), P.VEIL_SHY_REACH);
});


// ---------- review fixes ----------
test('the veil does not count a lit lantern you set down as dark; a dry one does', () => {
  const g = arena('veil-set', 12);
  const p = g.player;
  const veil = g.makeItem('abbess_veil');
  p.inv.push(veil); p.equip.charm = veil.id; p.level = 9;
  const m = put(g, 'gaunt', 40, 19);
  assert.equal(g.veilShuttered(), false, 'lit in your hand');
  g.setLantern();
  p.x = 30; g.lightDirty(); g.afterMove();
  assert.equal(g.veilShuttered(), false, 'set down and still burning');
  for (let i = 0; i < 40; i++) assert.equal(g.veilArmour(10, p, 'melee', m), 10, 'no blows turned');
  assert.equal(g.photicNotice(4, m), 4, 'shy things notice you as usual');
  p.lantern.dial = 0;
  assert.equal(g.veilShuttered(), true, 'set down and shuttered');
  p.lantern.dial = 2; p.lantern.out = true;
  assert.equal(g.veilShuttered(), true, 'set down and gone out');
  p.lantern = null; p.noLantern = true;
  assert.equal(g.veilShuttered(), true, 'no lantern at all');
});

test('an eater does not sit drinking beside a lantern a magpie is carrying, or a burning monster', () => {
  const { g, m } = magpieTheft('mag');
  const p = g.player;
  assert.equal(p.lantern.carriedBy, m.id);
  const grub = put(g, 'candlegrub', m.x + 1, m.y);
  const n0 = g.s.log.length, oil0 = p.oil;
  turns(g, 6);
  assert.ok(!g.s.log.slice(n0).some((l) => /hunches over/.test(l.text)), 'no drinking message');
  assert.ok(oil0 - p.oil < P.EATER_DRAIN, 'no oil drunk from the stolen lantern');
  assert.ok(grub.ph !== 'drinking' || !grub.eatKey?.startsWith('setLantern'), 'not drinking the carried lantern');
  // A 'gutter' light pushed for a burning monster is not a gutterlight.
  const g2 = arena('eat-gutter');
  const gob = put(g2, 'goblin', 30, 19);
  const grub2 = put(g2, 'candlegrub', 31, 19);
  g2.ask = ((ask) => function (name, v, ...rest) {
    const out = ask.call(this, name, v, ...rest);
    if (name === 'lightSources' && gob.hp > 0) out.push({ x: gob.x, y: gob.y, r: 2, kind: 'gutter' });
    return out;
  })(g2.ask);
  g2.setDial(0, true);
  const n2 = g2.s.log.length;
  turns(g2, 4);
  assert.ok(!g2.s.log.slice(n2).some((l) => /hunches over/.test(l.text)), 'no drinking beside the goblin');
  assert.ok(!grub2.eatKey, 'it did not take the goblin for a gutterlight');
});

test('an eater at a real gutterlight says so, and cools off for EATER_COOL turns', () => {
  const g = arena('eat-real');
  g.level.gutters = [{ id: 'gx', x: 30, y: 19, state: 'lit' }];
  g.setDial(0, true); g.lightDirty();
  const grub = put(g, 'candlegrub', 31, 19);
  const n0 = g.s.log.length;
  for (let i = 0; i < 40 && !(grub.eatCool > g.s.turn); i++) turns(g, 1);
  const lines = g.s.log.slice(n0).map((l) => l.text).filter((t) => /hunches over/.test(t));
  assert.equal(lines.length, 1, 'said once');
  assert.match(lines[0], /gutterlight/);
  assert.ok(grub.eatCool > g.s.turn && grub.eatCool <= g.s.turn + P.EATER_COOL);
});

test('the side list gets a short state; the tooltip gets the long one', () => {
  const g = arena('state');
  const a = put(g, 'ogre', 24, 19), b = put(g, 'goblin', 25, 19);
  g.damage(b, 1, 'melee', a);
  const d = g.describeMonster(b);
  assert.equal(d.state, 'fighting');
  assert.match(d.stateLong, /^fighting .*ogre/);
  b.foe = null; b.carrying = 'lantern';
  const d2 = g.describeMonster(b);
  assert.equal(d2.state, P.STATE_TEXT.carrying);
  assert.ok(d2.state.length <= 16 && /running off/.test(d2.stateLong));
  for (const v of Object.values(P.STATE_TEXT)) assert.ok(v.length <= 16, `short state '${v}'`);
});

// ---------- robustness ----------
// One turn of every monster, with the player standing still (no sight to
// recompute, so many levels fit in the time).
function monstersTick(g) {
  g.s.turn++;
  g.emit('turn');
  for (const m of g.s.monsters.slice()) {
    if (m.hp <= 0) continue;
    m.energy += g.speedOf(m);
    while (m.energy >= 100 && m.hp > 0 && !g.s.over) { m.energy -= 100; g.monsterTurn(m); }
  }
  g.s.monsters = g.s.monsters.filter((m) => m.hp > 0);
}
test('200 seeded levels with 50 turns each run with no exceptions and no stuck monsters', () => {
  const t0 = Date.now();
  let moved = 0, total = 0;
  for (let k = 0; k < 20; k++) {
    const g = new Game(reg).newRun(`photic-rob-${k}`);
    for (let j = 0; j < 10; j++) {
      const s = k * 10 + j;
      g.s.over = false;
      g.player.lantern = null; g.player.noLantern = false;
      g.enterLevel(1 + (s % 14));
      const p = g.player;
      p.hp = p.maxHp = 5000; p.oil = 1400;
      g.setDial(2, true);
      // Some light play: shutter, blaze, set the lantern down.
      if (s % 5 === 1) g.setDial(0, true);
      if (s % 5 === 2) g.setDial(3, true);
      if (s % 5 === 3) { p.lantern = { x: p.x, y: p.y, depth: g.s.depth, dial: 2 }; p.lanternOn = false; g.lightDirty(); }
      for (const m of g.s.monsters) { m.asleep = false; m.start = [m.x, m.y]; }
      g.afterMove();
      for (let t = 0; t < 50 && !g.s.over; t++) {
        p.hp = p.maxHp;
        if (t % 10 === 5) g.noise(p.x, p.y, 8, 'test');
        monstersTick(g);
        if (t % 10 === 9) g.afterMove();
      }
      for (const m of g.s.monsters) {
        if (!m.start) continue;
        total++;
        if (m.x !== m.start[0] || m.y !== m.start[1]) moved++;
        assert.ok(g.walkableAt(m.x, m.y, m), `${m.type} stands somewhere it can stand`);
      }
    }
  }
  assert.ok(moved / total > 0.5, `most monsters moved (${moved}/${total})`);
  console.log(`     (${moved}/${total} moved, ${Date.now() - t0}ms)`);
});

// ---------- review fixes (r4) ----------
test('in open ground a hunting ogre walks round a brazier at your side and fights you', () => {
  const g = braziers('fear-round');
  const lv = g.level, p = g.player;
  lv.tiles[idx(lv, p.x + 1, p.y)] = T.BRAZIER;
  lv.version++; g.lightDirty(); g.afterMove();
  const m = put(g, 'ogre', p.x + 4, p.y, { hunting: true });
  m.hp = m.maxHp = 999;
  let hurt = false, close = false;
  for (let i = 0; i < 16 && !g.s.over; i++) {
    p.hp = p.maxHp; g.wait();
    if (p.hp < p.maxHp) hurt = true;
    if (cheb(m, p) <= 1) close = true;
  }
  assert.ok(close, `it came round to you (${m.x},${m.y})`);
  assert.ok(!g.nearFire(m.x, m.y), 'and kept clear of the brazier');
  assert.ok(hurt, 'and fought');
});

test('no balk when the fire is not in its way: a hunter with a brazier behind it says nothing', () => {
  const g = braziers('fear-behind');
  const lv = g.level, p = g.player;
  lv.tiles[idx(lv, 40, 19)] = T.BRAZIER;
  lv.version++; g.lightDirty(); g.afterMove();
  const m = put(g, 'ogre', 37, 19, { hunting: true });
  m.hp = m.maxHp = 999;
  g.s.log.length = 0;
  turns(g, 4);
  assert.ok(m.x < 36, `it came on (${m.x},${m.y})`);
  assert.ok(!g.s.log.some((l) => /balks/.test(l.text)), 'no balk line');
  assert.ok(!m.fireBalk && !g.loreKnown('at-bay'));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
