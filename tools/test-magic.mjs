#!/usr/bin/env node
// Tests for spells (Magic and the Chapel, item 1: src/magic.js, numbers in
// src/data/magic.js, wired by src/packs/magic.js): the Wickwright, learning by
// level, cost and power, every refusal, the nine spells, the Warden's memory,
// the lights motes and searing glass leave (never on umbral ground), save and
// load, the Rites sheet's rows, the bot's casting, and the teaching.
// Run with: node tools/test-magic.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { SPELLS, MAGIC, MAGIC_TEXT } from '../src/data/magic.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { KEY_TEXT, HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, whatsNewLines } from '../src/ui-whatsnew.js';
import { TUNING } from '../src/data/tuning.js';
import { SOURCE_NAMES } from '../src/lightview.js';
import { WARDEN_ADAPT, SPELL_WARD } from '../src/data/warden-memory.js';
import { riteRows, castDefaultAim } from '../src/ui-rites.js';
import { makeRegistry, Bot, botBuild, playRun, BEHAVIOUR_FLAGS } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A Wickwright on depth `depth` with nothing else on it, in a dark open hall
// (x 8-50, y 14-24), standing at (22, 19), Open, 1000 oil (as tools/test-lanternarts.mjs).
function arena(seed = 'magic', depth = 5, level = 1, calling = 'wickwright') {
  const g = new Game(reg).newRun(seed, botBuild(reg, seed, { calling }));
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lamp = null; lv.darkZones = []; lv.canals = null; delete lv.surf;
  lv.lit.fill(0); lv.seen.fill(1);
  const p = g.player;
  p.x = 22; p.y = 19; p.oil = 1000; p.dial = 2; p.dialLit = 2;
  if (level > 1) { p.level = level; }
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const put = (g, type, x, y, opts = {}) => { const m = g.spawn(type, x, y, { asleep: false, ...opts }); g.afterMove(); return m; };
const last = (g) => g.s.log.at(-1).text;

test('the Wickwright: school wick, unlock by 4 lamps relit, kit, a brass reservoir, and the first two spells', () => {
  const c = reg.calling.wickwright;
  assert.equal(c.school, 'wick');
  assert.deepEqual(c.unlock, { stat: 'lampsLit', n: 4, text: 'Relight 4 city lamps (across all runs)' });
  assert.deepEqual(c.attr, { might: 8, agility: 10, wits: 13, grit: 9 });
  const g = new Game(reg).newRun('kit', botBuild(reg, 'kit', { calling: 'wickwright' }));
  const p = g.player;
  assert.equal(p.maxOil, 1800);
  assert.equal(g.equipped('weapon').type, 'wickknife');
  assert.equal(g.equipped('armour').type, 'leather');
  assert.equal(p.inv.find((it) => it.type === 'oil').qty, 2);
  assert.equal(p.inv.find((it) => it.type === 'p_heal').qty, 1);
  assert.deepEqual(g.knownWorkings().map((d) => d.id), ['ember', 'ward']);
  // Other callings have no school and know nothing.
  const w = new Game(reg).newRun('kit-w', 'wanderer');
  assert.equal(w.magicSchool(), null);
  assert.deepEqual(w.knownWorkings(), []);
});

test('learning: by level, through the levelUp event, with a log line, an effect and the learnt hint', () => {
  const g = arena('learn');
  const want = { 2: ['veil'], 3: ['lure'], 4: ['mend'], 5: ['drink'], 6: ['strew'], 7: [], 8: ['sear'], 9: [], 10: ['flicker'] };
  for (let lvl = 2; lvl <= 10; lvl++) {
    g.fx = [];
    g.gainXp(g.xpForLevel(lvl) - g.player.xp);
    assert.equal(g.player.level, lvl);
    const learnt = g.fx.filter((f) => f.t === 'learn').map((f) => f.id);
    assert.deepEqual(learnt, want[lvl], `level ${lvl}`);
    if (learnt.length) {
      assert.ok(g.s.log.some((l) => l.text === MAGIC_TEXT.learn(SPELLS[learnt[0]].name)), 'said');
      assert.ok(HINTS.find((h) => h.id === 'learnt').when(g, g.fx.find((f) => f.t === 'learn')), 'the hint answers it');
    }
    while (g.s.pendingPerks) g.choosePerk(0);
  }
  assert.equal(g.knownWorkings().length, 9);
});

test('cost: the spell\'s oil trimmed by Wits only (at least MAGIC.minCost), and power is the dial', () => {
  const g = arena('cost'), p = g.player;
  const save = g.attrEffects().oilSave;
  assert.ok(save > 0, 'Wits 13 saves a little');
  assert.equal(g.spellCost(g.spellDef('ember')), Math.max(MAGIC.minCost, Math.ceil(SPELLS.ember.cost * (1 - save))));
  assert.equal(g.spellCost(g.spellDef('drink')), 0, 'Drink the Flame stays free');
  // A worn oilSave (a ring, a blessing later) does not touch spells.
  p.bonus.oilSave = 0.5;
  assert.equal(g.spellCost(g.spellDef('ember')), Math.max(MAGIC.minCost, Math.ceil(SPELLS.ember.cost * (1 - save))));
  for (const [dial, F] of [[1, 1], [2, 2], [3, 3], [0, 0]]) { g.setDial(dial, true); assert.equal(g.spellPower(), F); }
});

test('refusals cost no turn, no oil and no effect: shuttered, set down, in town, a dry lantern, too little oil, the Dawnstone, not learnt, not yours', () => {
  const g = arena('refuse'), p = g.player;
  const check = (why, re) => {
    const t = g.s.turn, oil = p.oil, n = g.fx.length;
    assert.equal(g.cast('ember', p.x + 3, p.y), false, why);
    assert.equal(g.s.turn, t, `${why}: no turn`);
    assert.equal(p.oil, oil, `${why}: no oil`);
    assert.equal(g.fx.filter((f) => f.t !== 'noise').length, n, `${why}: no effect`);
    assert.match(last(g), re, why);
  };
  put(g, 'rat', 26, 19);
  g.setDial(0, true); check('shuttered', /shutter is closed/);
  g.setDial(2, true);
  p.oil = 5; check('too little oil', /takes \d+ oil/);
  p.oil = 1000;
  p.lantern = { x: p.x, y: p.y, depth: g.s.depth, r: 3 }; check('set down', /set down/); p.lantern = null;
  p.dawnstone = true; check('the Dawnstone', /Dawnstone/); delete p.dawnstone;
  assert.equal(g.cast('sear', p.x + 3, p.y), false); assert.match(last(g), /not learnt Searing Glass yet \(level 8\)/);
  const w = arena('refuse-w', 5, 1, 'wanderer');
  assert.equal(w.cast('ember', w.player.x + 3, w.player.y), false); assert.match(last(w), /Only a wickwright/);
  // In town: the lantern arts' line.
  const town = new Game(reg).newRun('refuse-town', botBuild(reg, 'refuse-town', { calling: 'wickwright' }));
  assert.equal(town.cast('ward'), false); assert.match(town.s.log.at(-1).text, /no call for that here/);
});

test('every cast: a turn, the oil, a noise of 2 + 2F where you stood, the cast event and the run tally', () => {
  const g = arena('cast'), p = g.player;
  let ev = null;
  const emit = g.emit; g.emit = function (e, ...a) { if (e === 'cast') ev = a; return emit.call(this, e, ...a); };
  for (const [dial, F] of [[1, 1], [3, 3]]) {
    g.setDial(dial, true);
    const t = g.s.turn, oil = p.oil;
    g.fx = [];
    assert.equal(g.cast('ward'), true);
    assert.equal(g.s.turn, t + 1);
    const spent = oil - p.oil;
    assert.ok(spent >= g.spellCost(g.spellDef('ward')) && spent < g.spellCost(g.spellDef('ward')) + 4, `spent ${spent}`);
    const noise = g.fx.find((f) => f.t === 'noise' && f.kind === 'spell');
    assert.equal(noise.r, MAGIC.noiseBase + MAGIC.noisePerF * F);
    assert.equal(ev[0].id, 'ward'); assert.equal(ev[1], F);
  }
  assert.equal(g.s.magic.n.ward, 2);
  assert.equal(g.s.magic.last.id, 'ward');
});

test('Ember Dart: 1d6 + 2F fire at the first thing on the bolt; at Blaze it burns; oil where it lands catches', () => {
  const g = arena('ember'), p = g.player;
  const m = put(g, 'ogre', 26, 19);
  const hp = m.hp;
  g.setDial(3, true);
  assert.equal(g.cast('ember', 26, 19), true);
  const dealt = hp - m.hp;
  assert.ok(dealt >= 1 + 6 && dealt <= 6 + 6, `dealt ${dealt}`);
  assert.ok(m.status.burning > 0, 'burning at Blaze');
  assert.ok(m.hunting, 'it comes for you');
  // Nothing in the way: it lands on the floor, and oil there catches.
  const g2 = arena('ember-oil'); g2.addSurface(27, 19, 'oil');
  assert.equal(g2.cast('ember', 27, 19), true);
  assert.equal(g2.surfaceAt(27, 19), 'fire');
  // Not at yourself.
  assert.equal(g2.cast('ember', g2.player.x, g2.player.y), false);
});

test('Wick-ward: soaks up 4 + 3F damage, breaks with a sound, or fades after its turns', () => {
  const g = arena('ward'), p = g.player;
  g.setDial(2, true);
  assert.equal(g.cast('ward'), true);
  assert.equal(p.ward, 10);
  const hp = p.hp;
  g.damage(p, 6, 'melee', null);
  assert.equal(p.hp, hp, 'all soaked');
  assert.equal(p.ward, 4);
  g.fx = [];
  g.damage(p, 7, 'melee', null);
  assert.equal(p.hp, hp - 3);
  assert.equal(p.ward, undefined); assert.equal(p.status.warded, undefined);
  assert.ok(g.fx.some((f) => f.t === 'wardBreak'));
  assert.equal(g.cast('ward'), true);
  for (let i = 0; i < SPELLS.ward.turns + 1; i++) g.wait();
  assert.equal(p.status.warded, undefined);
  assert.equal(p.ward, undefined, 'the pool goes with the status');
  assert.ok(g.s.log.some((l) => l.text === MAGIC_TEXT.ends.warded));
});

test('Soot Veil: the shutter closes and what sees you within 5 is hooded; the great ones shrug', () => {
  const g = arena('veil', 5, 2), p = g.player;
  const a = put(g, 'rat', 24, 19, { hunting: true }), b = put(g, 'gaunt', 22, 22, { hunting: true }), far = put(g, 'rat', 40, 19, { hunting: true });
  g.setDial(2, true);
  assert.equal(g.cast('veil'), true);
  assert.equal(p.dial, 0, 'shuttered');
  assert.ok(a.status.hooded > 0 && b.status.hooded > 0);
  assert.ok(!far.status.hooded, 'out of reach');
});

test('magic-5: Soot Veil, Searing Glass and the beaconstaff count only what you can see', () => {
  // Soot Veil: a hunting goblin out in the dark beyond your Wick is hooded, but not counted.
  const g = arena('veil-unseen', 5, 8), p = g.player;
  g.setDial(1, true); g.lightDirty(); g.afterMove();
  const gob = put(g, 'goblin', 26, 19, { hunting: true });
  assert.ok(!g.canSee(gob));
  assert.equal(g.cast('veil'), true);
  assert.ok(gob.status.hooded > 0, 'hooded all the same');
  assert.ok(g.s.log.some((l) => l.text === MAGIC_TEXT.veil(0, 1)), g.s.log.map((l) => l.text).join(' | '));
  assert.ok(!g.s.log.some((l) => /One thing loses sight/.test(l.text)));
  // Searing Glass: a gloom shade on the beam is not seen in its light (a shadow wants lasting light).
  const s = arena('sear-unseen', 5, 8);
  s.setDial(2, true);
  const sh = put(s, 'shade', 26, 19);
  assert.ok(!s.canSee(sh));
  const hp = sh.hp;
  assert.equal(s.cast('sear', 28, 19), true);
  assert.ok(sh.hp < hp, 'seared all the same');
  assert.ok(s.s.log.some((l) => l.text === MAGIC_TEXT.searHit(0, 1)), s.s.log.map((l) => l.text).join(' | '));
  // The beaconstaff: a goblin behind a corner the burst reaches reels, but is not counted.
  const b = arena('beacon-unseen', 7), lv = b.level;
  for (const [x, y] of [[26, 16], [26, 17], [26, 18], [27, 16], [27, 17], [27, 18]]) lv.tiles[idx(lv, x, y)] = T.WALL;
  lv.version++; b.lightDirty(); b.afterMove();
  const hid = put(b, 'goblin', 28, 17, { asleep: true });
  assert.ok(!b.canSee(hid));
  const st = b.makeItem('st_beacon', { charges: 2 }); b.addToInventory(st);
  assert.equal(b.zapWand(st.id, 28, 19), true);
  assert.ok(hid.status.dazzled > 0 && !b.canSee(hid), 'dazzled out of your sight');
  assert.equal(last(b), 'The beacon bursts, and lamplight floods the ground.');
});

test('magic-5: Searing Glass counts by real sight: a thing behind smoke is seared but not counted', () => {
  const g = arena('sear-smoke', 9, 8);
  g.setDial(1, true); g.lightDirty(); g.afterMove();
  const o = put(g, 'ogre', 28, 19);
  g.addSurface(25, 19, 'smoke'); g.lightDirty(); g.afterMove();
  assert.ok(!g.canSee(o), 'behind the smoke');
  const hp = o.hp;
  assert.equal(g.cast('sear', 30, 19), true);
  assert.ok(o.hp < hp, 'the beam passes smoke');
  assert.ok(!g.canSee(o), 'and sight does not');
  assert.ok(g.s.log.some((l) => l.text === MAGIC_TEXT.searHit(0, 1)), g.s.log.map((l) => l.text).join(' | '));
});

test('magic-2: lasting light lies on unfound umbral ground like the chasm or rock it looks like, and never holds there', () => {
  const g = arena('lasting-umbral', 9, 8), lv = g.level, p = g.player;
  g.setDial(1, true);
  // A chasm band with a bridge you have not found, and an arch you have not found in the north wall.
  for (let y = 14; y <= 24; y++) for (let x = 26; x <= 29; x++) lv.tiles[idx(lv, x, y)] = T.CHASM;
  lv.tiles[idx(lv, 27, 19)] = T.UMBRAL_BRIDGE; lv.tiles[idx(lv, 34, 13)] = T.UMBRAL_DOOR;
  delete lv.umbral; lv.hollow = []; lv.version++; g.lightDirty(); g.afterMove();
  const B = idx(lv, 27, 19), A = idx(lv, 34, 13);
  const look = (i) => { g.lightDirty(); g.afterMove(); g.umbralRefresh(false); return [g.lightMap()[i], g.vis[i]]; };
  // The beaconstaff over the chasm: no dark gap on the bridge.
  const st = g.makeItem('st_beacon', { charges: 2 }); g.addToInventory(st);
  assert.equal(g.zapWand(st.id, 28, 19), true);
  assert.deepEqual(look(B), look(idx(lv, 26, 19)), 'the bridge is lit as the chasm beside it');
  assert.deepEqual(look(B), [1, 1]);
  assert.equal(g.hollowKnown(B), false, 'seen in that light, it is not found');
  assert.equal(g.tileLook(27, 19)?.name, TILE[T.CHASM].name);
  assert.equal(g.umbralLitAt(27, 19, null), false, 'and it holds (sim-296)');
  // A scroll of radiance by the arch: lit as the wall either side of it, and the arch still opens.
  g.lightArea(34, 15, 4);
  assert.deepEqual(look(A), look(idx(lv, 33, 13)), 'the arch is lit as the wall');
  assert.equal(g.hollowKnown(A), false);
  assert.equal(g.umbralLitAt(34, 13, null), false, 'the arch holds no light');
  // The wand of dawn the same.
  g.identify('w_light');
  const w = g.makeItem('w_light', { charges: 3 }); p.inv.push(w);
  lv.lit.fill(0); delete lv.lookLit; lv.version++;
  assert.equal(g.zapWand(w.id, 31, 19), true);
  assert.deepEqual(look(B), look(idx(lv, 28, 19)));
  assert.equal(g.umbralLitAt(27, 19, null), false);
  // Found (a knock, a step), it is umbral ground again, and dark.
  g.knowHollow(B);
  assert.equal(look(B)[0], 0, 'found, the bridge is dark');
  assert.ok(!lv.lookLit.includes(B));
  assert.equal(g.umbralLitAt(27, 19, null), false);
});

test('Moth-lure: a mote of light (radius 1) for 10 + 5F turns and a noise there; never by umbral ground; an eater drinks it', () => {
  const g = arena('lure', 5, 3), lv = g.level;
  g.setDial(2, true);
  assert.equal(g.cast('lure', 28, 19), true);
  assert.deepEqual(lv.motes, [[28, 19, g.s.turn - 1 + 20]]);
  assert.ok(g.lightSources().some((q) => q.kind === 'mote' && q.x === 28 && q.r === 1));
  assert.ok(g.isLitAt(29, 19));
  assert.equal(SOURCE_NAMES.mote.length > 0, true);
  // Umbral ground you have found beside the spot: refused.
  lv.tiles[idx(lv, 31, 20)] = T.UMBRAL_BRIDGE ?? T.FLOOR;
  if (T.UMBRAL_BRIDGE != null) { g.knowHollow(idx(lv, 31, 20)); assert.equal(g.cast('lure', 30, 19), false); assert.equal(last(g), MAGIC_TEXT.umbral); }
  // Too far, or unseen.
  assert.equal(g.cast('lure', 40, 19), false); assert.match(last(g), /too far/);
  // It goes out on time.
  for (let i = 0; i < 25; i++) g.wait();
  assert.equal(lv.motes, undefined);
});

test('magic-2: spell aims judge umbral ground by what you have found: an unfound arch is rock, an unfound bridge chasm', () => {
  const g = arena('umbral-aim', 9, 8), lv = g.level, p = g.player;
  g.setDial(2, true);
  // An arch you have not found in the hall's north wall (it looks like rock), a plain wall further along.
  lv.tiles[idx(lv, 26, 13)] = T.UMBRAL_DOOR; lv.tiles[idx(lv, 18, 13)] = T.WALL;
  delete lv.umbral; lv.hollow = []; lv.version++; g.lightDirty(); g.afterMove();
  assert.equal(g.tileLook(26, 13)?.name, TILE[T.WALL].name);
  const lure = g.spellDef('lure'), F = g.spellPower();
  assert.equal(lure.check(g, lure, 26, 14, F), lure.check(g, lure, 18, 14, F), 'beside the hidden arch as beside a plain wall');
  assert.equal(lure.check(g, lure, 26, 14, F), null);
  // Aimed at the arch itself: not floor, as rock is (not the umbral refusal).
  assert.equal(g.spellSpot(26, 13, 8), g.spellSpot(18, 13, 8));
  // Cast there, the mote gutters out at full price; found, the aim refuses for free.
  const oil = p.oil, t = g.s.turn;
  assert.equal(g.cast('lure', 26, 14), true);
  assert.ok(g.s.log.some((l) => l.text === MAGIC_TEXT.lureGutter));
  assert.ok(p.oil < oil && g.s.turn > t && !lv.motes, 'paid, and no mote');
  g.knowHollow(idx(lv, 26, 13));
  assert.equal(lure.check(g, lure, 26, 14, F), MAGIC_TEXT.umbral);
  // Searing Glass over a chasm with a bridge you have not found: no dark gap on the bridge.
  for (let y = 14; y <= 24; y++) { lv.tiles[idx(lv, 26, y)] = T.CHASM; lv.tiles[idx(lv, 27, y)] = T.CHASM; }
  lv.tiles[idx(lv, 26, 19)] = T.UMBRAL_BRIDGE;
  delete lv.umbral; lv.hollow = []; lv.version++; g.lightDirty(); g.afterMove();
  assert.equal(g.tileLook(26, 19)?.name, TILE[T.CHASM].name);
  assert.equal(g.cast('sear', 30, 19), true);
  assert.ok([25, 26, 27].every((x) => lv.sear.some(([a, b]) => a === x && b === 19)), `the beam lights the bridge as the chasm beside it: ${JSON.stringify(lv.sear)}`);
});

test('Tallow-mend heals 4 + 4F; refused at full health', () => {
  const g = arena('mend', 5, 4), p = g.player;
  assert.equal(g.cast('mend'), false); assert.match(last(g), /not hurt/);
  p.hp = 5; g.setDial(3, true);
  assert.equal(g.cast('mend'), true);
  assert.ok(p.hp >= 5 + 16 - 1 && p.hp <= 5 + 16 + 1, `hp ${p.hp}`);
});

test('Drink the Flame: fires within 2 go out into the lantern, 8 a tile, at most 80; puts you out; free; works dry', () => {
  const g = arena('drink', 5, 5), p = g.player;
  assert.equal(g.cast('drink'), false); assert.equal(last(g), MAGIC_TEXT.noFire);
  for (const [x, y] of [[23, 19], [24, 19], [24, 20], [22, 21], [30, 19]]) g.addSurface(x, y, 'fire', 30);
  const oil = p.oil;
  assert.equal(g.cast('drink'), true);
  assert.equal(g.surfaceAt(23, 19), null); assert.equal(g.surfaceAt(22, 21), null);
  assert.equal(g.surfaceAt(30, 19), 'fire', 'out of reach');
  assert.ok(p.oil - oil > 4 * 8 - 3 && p.oil - oil <= 4 * 8, `gained ${p.oil - oil}`);
  // Dry and shuttered, burning: it still works.
  p.oil = 0; p.status.burning = 3; g.syncDial();
  assert.equal(g.cast('drink'), true);
  assert.equal(p.status.burning, undefined);
});

test('Ember-strew: burning oil on one tile, a plus, or the 3x3; never touching you', () => {
  const g = arena('strew', 5, 6);
  g.setDial(1, true);
  assert.equal(g.cast('strew', 23, 19), false); assert.equal(last(g), MAGIC_TEXT.nearYou);
  assert.equal(g.cast('strew', 27, 19), true);
  assert.equal(g.surfaceAt(27, 19), 'fire'); assert.equal(g.surfaceAt(28, 19), null);
  g.setDial(3, true);
  assert.equal(g.cast('strew', 27, 15), true);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) assert.equal(g.surfaceAt(27 + dx, 15 + dy), 'fire', `${dx},${dy}`);
});

test('Searing Glass: 1d8 + 2F light down a beam of 4 + 2F, double on things of the dark; its tiles stay lit, not on umbral ground', () => {
  const g = arena('sear', 5, 8), lv = g.level;
  const a = put(g, 'ogre', 25, 19), b = put(g, 'ogre', 27, 19);
  const ha = a.hp, hb = b.hp;
  g.setDial(2, true);
  if (T.UMBRAL_BRIDGE != null) { lv.tiles[idx(lv, 28, 19)] = T.UMBRAL_BRIDGE; g.knowHollow(idx(lv, 28, 19)); }
  assert.equal(g.cast('sear', 30, 19), true);
  assert.ok(ha - a.hp >= 5 && ha - a.hp <= 12 && hb - b.hp >= 5, 'both on the beam');
  assert.ok(lv.sear.length >= 5);
  if (T.UMBRAL_BRIDGE != null) assert.ok(!lv.sear.some(([x, y]) => x === 28 && y === 19), 'no light holds on umbral ground');
  assert.ok(g.lightSources().some((q) => q.kind === 'sear'));
  g.s.monsters = [];
  for (let i = 0; i < SPELLS.sear.lightTurns + 1; i++) g.wait();
  assert.equal(lv.sear, undefined);
});

test('Flicker: a step along the light to a lit, seen, walkable tile within 3 + F; not dark, not a monster, not fire', () => {
  const g = arena('flicker', 5, 10), p = g.player;
  g.setDial(1, true); g.lightDirty(); g.afterMove();
  assert.equal(g.cast('flicker', 26, 19), false, 'beyond your light at Wick'); assert.equal(last(g), MAGIC_TEXT.noLight);
  g.setDial(2, true); g.lightDirty(); g.afterMove();
  const lit = [24, 19];
  assert.ok(g.isLitAt(...lit));
  put(g, 'rat', 23, 20);
  assert.equal(g.cast('flicker', 23, 20), false); assert.equal(last(g), MAGIC_TEXT.hurt);
  assert.equal(g.cast('flicker', ...lit), true);
  assert.deepEqual([p.x, p.y], lit);
});

test('leaks-3 (round six): Flicker refuses only a monster you know of; one unseen in the light, or a mimic in disguise, is met at the full price', () => {
  const g = arena('flicker-unseen', 5, 10), p = g.player, def = g.spellDef('flicker');
  g.setDial(2, true); g.lightDirty(); g.afterMove();
  const spot = [24, 19];
  assert.ok(g.isLitAt(...spot));
  // A gloom shade 2 east, asleep in lantern light: a shadow thing is unseen off lasting light unless beside you.
  const sh = put(g, 'shade', ...spot, { asleep: true });
  assert.ok(!g.canSee(sh) && !g.knowsMonster(sh), 'the shade is unseen');
  assert.equal(def.check(g, def, ...spot, g.spellPower()), null, 'the aim says nothing of it');
  const oil = p.oil, turn = g.s.turn, cost = g.spellCost(def);
  assert.equal(g.cast('flicker', ...spot), true, 'the cast is spent');
  assert.ok(oil - p.oil >= cost, 'the oil is paid'); // (and the lantern's burn for the turn)
  assert.ok(g.s.turn > turn, 'the turn is spent');
  assert.deepEqual([p.x, p.y], [22, 19], 'you stay where you are');
  assert.ok(g.s.log.slice(-4).some((l) => l.text === MAGIC_TEXT.flickerHeld));
  assert.ok(sh.hp > 0, 'no harm done to it');
  // A monster you know of is still refused for nothing.
  g.s.monsters = [];
  const rat = put(g, 'rat', ...spot, { asleep: true });
  assert.ok(g.canSee(rat));
  assert.equal(def.check(g, def, ...spot, g.spellPower()), MAGIC_TEXT.hurt);
  // A coffer mimic in its disguise: unmasked, and the oil is paid.
  g.s.monsters = [];
  const mm = put(g, 'mimic', ...spot);
  assert.ok(mm.disguised);
  assert.equal(def.check(g, def, ...spot, g.spellPower()), null, 'a disguise is not refused by the aim');
  const oil2 = p.oil;
  assert.equal(g.cast('flicker', ...spot), true);
  assert.ok(oil2 - p.oil >= cost);
  assert.ok(!mm.disguised, 'the mimic is unmasked');
  assert.deepEqual([p.x, p.y], [22, 19]);
});

test('leaks-3 review (round six): Flicker goes by what you saw: a sleeper seen and lost from view is refused whether or not it has woken since', () => {
  const g = arena('flicker-sleeper', 5, 10), def = g.spellDef('flicker');
  g.setDial(2, true); g.lightDirty(); g.afterMove();
  const spot = [24, 19];
  const rat = put(g, 'rat', ...spot, { asleep: true });
  assert.ok(g.canSee(rat) && rat.seenAsleep, 'seen asleep');
  const see = g.canSee.bind(g); g.canSee = (m) => m !== rat && see(m); // lost from view (the tile stays lit)
  assert.equal(def.check(g, def, ...spot, g.spellPower()), MAGIC_TEXT.hurt, 'asleep: refused');
  rat.asleep = false; // woken out of sight, on its tile
  assert.equal(def.check(g, def, ...spot, g.spellPower()), MAGIC_TEXT.hurt, 'woken unseen: still refused, the aim does not tell you it woke');
});

test('the Warden that remembers a wickwright: spells deal half in its first phase, full after', () => {
  assert.equal(WARDEN_ADAPT.wickwright.line, 'It remembers a wickwright');
  const g = arena('warden');
  const m = put(g, 'ogre', 26, 19);
  m.memory = {}; WARDEN_ADAPT.wickwright.apply(g, m);
  assert.equal(m.memory.spellWard, SPELL_WARD);
  assert.equal(g.spellHurt(m, 10), 5);
  m.phase = 1;
  assert.equal(g.spellHurt(m, 10), 10);
});

test('roundtrip-2 (round six): the Warden that remembers a wickwright says it swallows half the spell once, a save and load between included', () => {
  const g = arena('warden-said');
  const m = put(g, 'ogre', 26, 19);
  m.memory = {}; WARDEN_ADAPT.wickwright.apply(g, m);
  const said = (gg) => gg.s.log.filter((l) => l.text === MAGIC_TEXT.spellWard).reduce((a, l) => a + (l.n || 1), 0);
  g.spellHurt(m, 10);
  assert.equal(said(g), 1);
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  const m2 = g2.s.monsters.find((q) => q.id === m.id);
  assert.equal(g2.spellHurt(m2, 10), 5, 'still half');
  g.spellHurt(m, 10);
  assert.equal(said(g), 1, 'once');
  assert.equal(said(g2), 1, 'and not again after a load');
});

test('save and load mid-spell: motes, searing glass, the ward and the last cast come back, and play goes on the same (SAVE_VERSION 15)', () => {
  assert.equal(SAVE_VERSION, 15);
  const g = arena('save', 5, 8), p = g.player;
  put(g, 'ogre', 30, 19);
  assert.equal(g.cast('ward'), true);
  assert.equal(g.cast('lure', 27, 22), true);
  assert.equal(g.cast('sear', 30, 19), true);
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(g2.level.motes, g.level.motes);
  assert.deepEqual(g2.level.sear, g.level.sear);
  assert.equal(g2.player.ward, p.ward);
  assert.deepEqual(g2.s.magic, g.s.magic);
  for (let i = 0; i < 30; i++) {
    const a = new Bot(g).step(), b = new Bot(g2).step();
    assert.equal(a, b);
    assert.equal(JSON.stringify(g2), JSON.stringify(g), `step ${i}`);
  }
});

test('the Rites sheet rows: every spell of your school, cost now, what it does at the dial, unlearnt with their level', () => {
  const g = arena('rows', 5, 3);
  g.setDial(3, true);
  const rows = riteRows(g);
  assert.equal(rows.length, 9);
  assert.deepEqual(rows.filter((r) => r.known).map((r) => r.id), ['ember', 'ward', 'veil', 'lure']);
  assert.match(rows[0].text, /1d6\+6/, 'Blaze: +6');
  assert.equal(rows.find((r) => r.id === 'sear').level, 8);
});

test('the bot casts: Ember Dart at a threat in reach, Wick-ward when something is beside it; --no-cast never', () => {
  const g = arena('bot', 5, 2), p = g.player;
  put(g, 'ogre', 26, 19, { hunting: true });
  const bot = new Bot(g);
  bot.step();
  assert.equal(bot.notes.cast_ember, 1);
  const g2 = arena('bot-2', 5, 2);
  put(g2, 'ogre', 23, 19, { hunting: true });
  g2.player.hp = Math.floor(g2.player.maxHp * 0.6);
  const b2 = new Bot(g2); b2.step();
  assert.equal(b2.notes.cast_ward, 1);
  const g3 = arena('bot-3', 5, 2);
  put(g3, 'ogre', 26, 19, { hunting: true });
  const b3 = new Bot(g3, { noCast: true }); b3.step();
  assert.equal(b3.notes.cast_ember, undefined);
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-cast'));
});

test('--calling a,b,c spreads runs over those callings only; the old seven replay their old mapping', () => {
  const old = 'wanderer,lamplighter,sellsword,alchemist,shade,veteran,sapper';
  const seen = new Set(Array.from({ length: 60 }, (_, i) => botBuild(reg, `c${i}`, { calling: old }).calling));
  assert.equal(seen.size, 7); assert.ok(!seen.has('wickwright'));
  const two = new Set(Array.from({ length: 30 }, (_, i) => botBuild(reg, `c${i}`, { calling: 'wickwright,sapper' }).calling));
  assert.deepEqual([...two].sort(), ['sapper', 'wickwright']);
});

test('a short wickwright sim: it casts, no stuck runs, no errors', () => {
  let casts = 0;
  for (let i = 0; i < 3; i++) {
    const r = playRun(reg, `magic-sim-${i}`, { calling: 'wickwright', maxTurns: 3000 });
    assert.ok(!r.error, r.error?.stack);
    assert.ok(!r.stuck || r.stuck.kind === 'turn limit', JSON.stringify(r.stuck)); // (the test's own short cap)
    casts += Object.entries(r.notes).filter(([k]) => k.startsWith('cast_')).reduce((a, [, v]) => a + v, 0);
  }
  assert.ok(casts > 10, `${casts} casts`);
});

test('teaching and docs: sounds, hints, help, keys, What\'s new, tuning, MODDING, README, CHANGELOG', () => {
  for (const t of ['emberDart', 'ward', 'wardBreak', 'veil', 'mote', 'tallowMend', 'drinkFlame', 'strew', 'sear', 'flicker', 'learn']) assert.ok(SOUNDS[FX_SOUNDS[t]], t);
  assert.ok(HINTS.find((h) => h.id === 'spells') && HINTS.find((h) => h.id === 'learnt'));
  const g = arena('teach');
  assert.ok(HINTS.find((h) => h.id === 'spells').when(g, { t: 'tick' }));
  assert.ok(KEY_TEXT.rites && KEY_TEXT.riteagain);
  assert.ok(/Wickwright/.test(tabText(HELP_TABS.find((t) => t.id === 'faith'), {})));
  assert.ok(whatsNewLines().some((b) => b.id === 'magic'));
  assert.equal(TUNING.SPELLS, SPELLS);
  const modding = readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8');
  assert.match(modding, /api\.addSpell/);
  assert.match(modding, /school/);
  assert.match(readFileSync(new URL('../README.md', import.meta.url), 'utf8'), /--no-cast/);
  assert.match(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), /Wickwright/);
  assert.ok(!TILE[T.FLOOR]?.umbral);
});

test('Wick-ward soaks last: after resistances and the other cuts, and a blow it soaks whole deals nothing', () => {
  // A cinderkin takes half from fire: a 4 fire blow is 2, so the ward pays 2 and you none.
  const g = arena('ward-resist'), p = g.player;
  g.s.ancestry = 'cinderkin';
  assert.equal(g.resistOf('fire'), 0.5, 'cinderkin resist fire');
  g.setDial(2, true);
  assert.equal(g.cast('ward'), true);
  const ward = p.ward, hp = p.hp;
  g.damage(p, 4, 'fire', null);
  assert.equal(p.ward, ward - 2, 'the ward pays only what gets past the resistance');
  assert.equal(p.hp, hp, 'and nothing reaches you');
  // The Finger of the Tallow Saint takes its 2 off a thing of the dark's blow before the ward does.
  const h = arena('ward-finger'), q = h.player;
  q.devotion = 10;
  const it = h.makeItem('r_finger'); q.inv.push(it); h.toggleEquip(it.id);
  h.setDial(2, true);
  assert.equal(h.cast('ward'), true);
  const w2 = q.ward, hp2 = q.hp;
  const wisp = put(h, 'wisp', 23, 19);
  h.damage(q, 5, 'melee', wisp);
  assert.equal(q.ward, w2 - 3, 'the Finger cut the blow to 3 first');
  assert.equal(q.hp, hp2);
});

test('with nothing in reach a working\'s aim starts two or more away, on a square it takes (not east of you)', () => {
  const p0 = arena('cast-aim', 5, 10);
  for (const id of ['ember', 'lure', 'strew', 'sear', 'flicker']) {
    for (const dir of [[0, 1], [1, 0], [0, -1], null]) {
      const g = p0, p = g.player, def = g.spellDef(id), F = g.spellPower(), R = g.spellRange(def, F);
      const a = castDefaultAim(g, def, F, R, dir);
      assert.ok(Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) >= 2, `${id} ${JSON.stringify(dir)}: ${JSON.stringify(a)} is 2+ away`);
      assert.equal(def.check ? def.check(g, def, a.x, a.y, F) : null, null, `${id} ${JSON.stringify(dir)}: ${JSON.stringify(a)} is taken`);
    }
  }
  const src = readFileSync(new URL('../src/ui-rites.js', import.meta.url), 'utf8');
  assert.match(src, /const at = list\[0\] \|\| castDefaultAim\(g, def, F, R, this\.lastStep\);/, 'startCast uses it');
  assert.ok(!/p\.x \+ 1/.test(src), 'the square east of you is gone');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
