#!/usr/bin/env node
// Tests for prayers and devotion (Magic and the Chapel, item 2: src/faith.js,
// numbers in src/data/faith.js, wired by src/packs/faith.js): the Votary,
// devotion and every source of it, wayside candles (placement on their own
// stream, lighting, holy ground), the dark and holy-ground discount, every
// refusal, the nine prayers, the Warden's memory, save and load, the Chronicle
// tally, the bot's praying and candles, and the teaching.
// Run with: node tools/test-faith.mjs
import assert from 'node:assert/strict';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx, tileAt } from '../src/mapgen.js';
import { PRAYERS, FAITH, VOTIVE, FAITH_TEXT } from '../src/data/faith.js';
import { FX_SOUNDS, SOUNDS, EVERYWHERE_FX } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { TUNING } from '../src/data/tuning.js';
import { SOURCE_NAMES } from '../src/lightview.js';
import { WARDEN_ADAPT } from '../src/data/warden-memory.js';
import { riteRows, costText } from '../src/ui-rites.js';
import { CHOOSE_WHY } from '../src/data/hints.js';
import { makeRegistry, Bot, botBuild, playRun } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A Votary on depth `depth` in a dark open hall (x 8-50, y 14-24), standing at
// (22, 19), Open, 1000 oil, with `dev` devotion (as tools/test-magic.mjs).
function arena(seed = 'faith', depth = 5, level = 1, calling = 'votary', dev = 10) {
  const g = new Game(reg).newRun(seed, botBuild(reg, seed, { calling }));
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lamp = null; lv.darkZones = []; lv.canals = null; delete lv.surf; delete lv.votives; delete lv.hallow;
  lv.lit.fill(0); lv.seen.fill(1);
  const p = g.player;
  p.x = 22; p.y = 19; p.oil = 1000; p.dial = 2; p.dialLit = 2; p.devotion = dev;
  if (level > 1) p.level = level;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const mercyHeal = (level) => PRAYERS.mercy.healBase + Math.floor(level * PRAYERS.mercy.perLevel);
const put = (g, type, x, y, opts = {}) => { const m = g.spawn(type, x, y, { asleep: false, ...opts }); g.afterMove(); return m; };
const last = (g) => g.s.log.at(-1).text;
const logHas = (g, text) => g.s.log.some((l) => l.text.includes(text));
// A wall niche at (x, 13) above the hall: a wayside candle, unlit; you stand
// just below it (at (x, 14)) unless stay is set.
function niche(g, x = 22, stay = false) {
  const lv = g.level, p = g.player;
  if (!stay) { p.x = x; p.y = 14; }
  lv.tiles[idx(lv, x, 13)] = T.VOTIVE;
  lv.votives = [...(lv.votives || []), [x, 13]];
  lv.version++;
  g.lightDirty(); g.afterMove();
  return [x, 13];
}

test('the Votary: school candle, unlock by 6 wayside candles, kit, 6 devotion, devout, and the first two prayers', () => {
  const c = reg.calling.votary;
  assert.equal(c.school, 'candle');
  assert.deepEqual(c.unlock, { stat: 'votives', n: 6, text: 'Light 6 wayside candles (across all runs)' });
  assert.deepEqual(c.attr, { might: 10, agility: 10, wits: 9, grit: 11 });
  assert.equal(c.trait.devout, 1);
  assert.ok(CHOOSE_WHY.votary);
  const g = new Game(reg).newRun('kit', botBuild(reg, 'kit', { calling: 'votary' }));
  const p = g.player;
  assert.equal(p.devotion, c.devotion);
  assert.ok(!('votaryStart' in FAITH), 'the start is the calling\'s devotion: FAITH holds no start that --tune would change for nothing');
  assert.equal(g.equipped('weapon').type, 'dagger');
  assert.equal(g.equipped('armour').type, 'leather');
  assert.equal(p.inv.find((it) => it.type === 'tinder').qty, 3);
  assert.ok(!p.inv.some((it) => it.type === 'p_heal'), 'no potions: Small Mercy is their healing');
  assert.equal(p.inv.find((it) => it.type === 'oil').qty, 1);
  assert.deepEqual(g.knownWorkings().map((d) => d.id), ['turn', 'mercy']);
  // Everyone else starts with none; a wickwright knows no prayer.
  assert.equal(new Game(reg).newRun('kit-w', 'wanderer').player.devotion, 0);
  const w = new Game(reg).newRun('kit-ww', botBuild(reg, 'kit-ww', { calling: 'wickwright' }));
  assert.ok(!w.knownWorkings().some((d) => d.pays === 'devotion'));
});

test('learning: a prayer by level, with Ama’s line and the learn effect', () => {
  const g = arena('learn');
  const lv = (n) => g.gainXp(g.xpForLevel(n) - g.player.xp);
  lv(2);
  assert.ok(g.knowsWorking('blade'));
  assert.ok(logHas(g, FAITH_TEXT.learn('Bless the Blade')));
  assert.ok(g.fx.some((f) => f.t === 'learn' && f.id === 'blade'));
  assert.ok(!g.knowsWorking('vigil'));
  lv(8);
  assert.ok(g.knowsWorking('vigil') && !g.knowsWorking('hallow'));
  for (const d of Object.values(PRAYERS)) assert.ok(reg.spell[d.id] && reg.spell[d.id].school === 'candle' && reg.spell[d.id].pays === 'devotion', d.id);
});

test('devotion: every source, the devout trait, the cap, and none with --no-chapel', () => {
  const v = arena('dev', 5, 1, 'votary', 0), w = arena('dev-w', 5, 1, 'wanderer', 0);
  v.emit('lampLit', 5, {}); w.emit('lampLit', 5, {});
  assert.equal(v.player.devotion, FAITH.lamp + 1);
  assert.equal(w.player.devotion, FAITH.lamp);
  w.emit('gutterTend', {}); assert.equal(w.player.devotion, FAITH.lamp + FAITH.gutter);
  w.emit('boon', {}); assert.equal(w.player.devotion, FAITH.lamp + FAITH.gutter + FAITH.altar);
  assert.ok(w.fx.some((f) => f.t === 'devotion'));
  assert.equal(w.s.faith.earned, w.player.devotion);
  for (let i = 0; i < 10; i++) v.addDevotion(3, 'test');
  assert.equal(v.player.devotion, FAITH.max, 'capped');
  assert.equal(v.addDevotion(3, 'test'), 0);
  // Killing gives none.
  const before = w.player.devotion, rat = put(w, 'rat', 23, 19);
  w.damage(rat, 999, 'melee', w.player);
  assert.equal(w.player.devotion, before);
  // --no-chapel: nothing at all.
  const n = arena('dev-n', 5, 1, 'wanderer', 0);
  n.noChapel = true;
  n.emit('lampLit', 5, {});
  assert.equal(n.player.devotion, 0);
});

test('wayside candles: walking in lights one for 5 oil (a turn), or a tinderstick when dry; no flame, no turn', () => {
  const g = arena('votive', 5, 1, 'wanderer', 0), p = g.player;
  const [x, y] = niche(g);
  const oil = p.oil, turn = g.s.turn;
  assert.equal(g.move(0, -1), true);
  assert.equal(tileAt(g.level, x, y), T.VOTIVE_LIT);
  assert.equal(p.oil < oil - VOTIVE.oil + 1 && p.oil >= oil - VOTIVE.oil - 5, true);
  assert.ok(g.s.turn > turn);
  assert.equal(p.devotion, FAITH.votive);
  assert.equal(g.s.faith.votives, 1);
  assert.ok(g.fx.some((f) => f.t === 'votive'));
  assert.ok(g.faithLights([]).some((l) => l.kind === 'votive' && l.x === x && l.y === y));
  // Lit again: a line, no turn.
  const t2 = g.s.turn;
  assert.equal(g.move(0, -1), false);
  assert.equal(g.s.turn, t2);
  // Dry lantern: a tinderstick.
  const h = arena('votive-dry', 5, 1, 'votary', 0), q = h.player;
  niche(h);
  q.oil = 0;
  assert.equal(h.move(0, -1), true);
  assert.equal(q.inv.find((it) => it.type === 'tinder').qty, 2);
  assert.equal(q.devotion, FAITH.votive + 1, 'the devout trait');
  // Nothing to light it with: no turn.
  const k = arena('votive-none', 5, 1, 'wanderer', 0);
  niche(k);
  k.player.oil = 0;
  const t3 = k.s.turn;
  assert.equal(k.move(0, -1), false);
  assert.equal(k.s.turn, t3);
  assert.equal(last(k), FAITH_TEXT.votiveNoFlame);
});

test('wayside candles are placed on their own stream: wall niches, apart, away from the stairs, and the level is otherwise unchanged', () => {
  let total = 0;
  for (const seed of ['place-1', 'place-2', 'place-3']) {
    const a = new Game(reg).newRun(seed, 'wanderer'), b = new Game(reg).newRun(seed, 'wanderer');
    b.noChapel = true;
    const c = new Game(reg).newRun(seed, botBuild(reg, seed, { calling: 'votary' }));
    for (let d = 1; d <= 14; d++) {
      a.enterLevel(d); b.enterLevel(d);
      assert.equal(a.rng.s, b.rng.s, `${seed} depth ${d}: the game's dice are not touched`);
      const lv = a.level, vs = lv.votives || [];
      total += vs.length;
      assert.ok(vs.length <= VOTIVE.perLevel[1]);
      assert.ok(!b.level.votives, 'none with --no-chapel');
      for (const [x, y] of vs) {
        assert.equal(tileAt(lv, x, y), T.VOTIVE);
        const open = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([dx, dy]) => tileAt(lv, x + dx, y + dy) === T.FLOOR);
        assert.equal(open.length, 1, 'a niche: one floor beside it');
        if (lv.stairs) assert.ok(Math.max(Math.abs(x - lv.stairs.x), Math.abs(y - lv.stairs.y)) >= VOTIVE.fromStairs);
        // The other level's tile there is plain wall: nothing else differs.
        assert.equal(tileAt(b.level, x, y), T.WALL);
      }
      for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) assert.ok(Math.max(Math.abs(vs[i][0] - vs[j][0]), Math.abs(vs[i][1] - vs[j][1])) >= VOTIVE.apart);
      // Same seed, same candles (another calling, walked down the same way).
      c.enterLevel(d);
      assert.deepEqual(c.level.votives || [], vs);
    }
  }
  assert.ok(total >= 30, `about 1.5 a level (${total} over 42 levels)`);
});

test('prayer cost: full in your own light, 1 less in the dark or on holy ground (never both, never below 1)', () => {
  const g = arena('cost'), p = g.player, mercy = g.spellDef('mercy'), vigil = PRAYERS.vigil;
  assert.equal(g.prayerCost(mercy), 2);
  assert.equal(g.prayerEase(), null);
  g.toggleShutter ? g.setDial(0, true) : (p.dial = 0);
  g.lightDirty();
  assert.equal(g.prayerEase(), 'dark');
  assert.equal(g.prayerCost(mercy), 1);
  assert.equal(g.prayerCost({ ...vigil }), vigil.cost - 1);
  assert.equal(g.prayerCost({ ...mercy, cost: 1 }), 1, 'never below 1');
  g.setDial(2, true); g.lightDirty();
  // Holy ground: beside a lit wayside candle.
  const [x, y] = niche(g);
  g.level.tiles[idx(g.level, x, y)] = T.VOTIVE_LIT;
  assert.ok(g.onHolyGround(p.x, p.y));
  assert.equal(g.prayerEase(), 'holy');
  assert.equal(g.prayerCost(mercy), 1);
  assert.match(costText(g, mercy), /1 devotion \(on holy ground\)/);
  // ...and not a step further off.
  assert.ok(!g.onHolyGround(p.x, p.y + 2));
  assert.ok(g.onHolyGround(p.x + 1, p.y), 'diagonally beside it too');
  // An altar is holy ground.
  g.level.tiles[idx(g.level, 30, 19)] = T.ALTAR;
  assert.ok(g.onHolyGround(30, 19));
});

test('refusals cost no turn and make no sound: in town, short of devotion, not yours, not yet', () => {
  const g = arena('refuse', 5, 1, 'votary', 1), p = g.player;
  p.hp = 5;
  const turn = g.s.turn, fx = g.fx.length;
  assert.equal(g.cast('mercy'), false);
  assert.equal(last(g), FAITH_TEXT.short(2, 1));
  assert.equal(g.cast('vigil'), false);
  assert.match(last(g), /not learnt Vigil/);
  assert.equal(g.s.turn, turn);
  assert.equal(g.fx.length, fx);
  const w = arena('refuse-w', 5, 1, 'wanderer', 10);
  assert.equal(w.cast('mercy'), false);
  assert.equal(last(w), 'Only a wickwright casts; only a votary prays.');
  const t = new Game(reg).newRun('refuse-t', botBuild(reg, 'refuse-t', { calling: 'votary' }));
  t.player.hp = 5;
  assert.equal(t.cast('mercy'), false);
  assert.equal(last(t), FAITH_TEXT.town);
  // Prayers need no lantern: set down, swimming or dry, Small Mercy still works.
  const d = arena('refuse-d', 5, 1, 'votary', 10);
  d.player.hp = 5; d.player.oil = 0;
  assert.equal(d.cast('mercy'), true);
  assert.ok(d.player.hp > 5);
  assert.equal(d.player.devotion, 9, 'dry: the dark discount');
});

test('a prayer takes a turn, spends devotion, is heard 3 off, emits pray, and is counted', () => {
  const g = arena('pray'), p = g.player;
  p.hp = 10;
  let heard = null, prayed = null;
  const noise = g.noise.bind(g);
  g.noise = (x, y, r, kind) => { if (kind === 'prayer') heard = r; return noise(x, y, r, kind); };
  g.reg.hooks.pray = [...(g.reg.hooks.pray || []), (gg, def) => { prayed = def.id; }];
  const turn = g.s.turn;
  assert.equal(g.cast('mercy'), true);
  g.reg.hooks.pray.pop();
  assert.ok(g.s.turn > turn);
  assert.equal(p.devotion, 10 - PRAYERS.mercy.cost);
  assert.equal(p.hp, 10 + mercyHeal(1));
  assert.equal(heard, FAITH.noise);
  assert.equal(prayed, 'mercy');
  assert.ok(g.fx.some((f) => f.t === 'pray') && g.fx.some((f) => f.t === 'mercy'));
  assert.equal(g.faithTally().prayers, 1);
  assert.equal(g.summary().tally.prayers, 1);
});

test('Turn the Dark: things of the dark flee, a unique briefly, others are untouched', () => {
  const g = arena('turn');
  const wisp = put(g, 'wisp', 25, 19), rat = put(g, 'rat', 24, 21), far = put(g, 'wisp', 40, 19);
  assert.equal(g.cast('turn'), true);
  assert.ok(wisp.status.afraid >= PRAYERS.turn.afraid - 1, `afraid ${wisp.status.afraid}`);
  assert.ok(!rat.status.afraid);
  assert.ok(!far.status.afraid, 'out of reach');
  assert.ok(logHas(g, FAITH_TEXT.turn(1)));
});

test('Small Mercy heals healBase + level x perLevel and draws out poison; not when whole', () => {
  const g = arena('mercy', 5, 4), p = g.player;
  assert.equal(g.cast('mercy'), false);
  assert.equal(last(g), FAITH_TEXT.notHurt);
  p.hp = 5; p.status.poison = 6;
  assert.equal(g.cast('mercy'), true);
  assert.equal(p.hp, 5 + mercyHeal(4));
  assert.ok(!p.status.poison);
});

test('Bless the Blade: blows that land carry light, more against the dark', () => {
  const g = arena('blade', 5, 2), p = g.player;
  assert.equal(g.cast('blade'), true);
  assert.ok(p.status.hallowed >= PRAYERS.blade.turns);
  const ogre = put(g, 'ogre', 23, 19), hp = ogre.hp;
  g.bladeHit(p, ogre, 3);
  assert.equal(ogre.hp, hp - PRAYERS.blade.light);
  const wisp = put(g, 'wisp', 21, 19), whp = wisp.hp;
  g.bladeHit(p, wisp, 3);
  assert.ok(wisp.hp === whp - PRAYERS.blade.dark || wisp.hp <= 0);
  g.bladeHit(p, ogre, 0);
  assert.equal(ogre.hp, hp - PRAYERS.blade.light, 'a blow that missed carries nothing');
});

test('Rebuke: 2d6 + level x perLevel at the first thing on its line, double to a thing of the dark', () => {
  const g = arena('rebuke', 5, 3), p = g.player;
  const ogre = put(g, 'ogre', 26, 19, { }), hp = ogre.hp;
  assert.equal(g.cast('rebuke', 26, 19), true);
  const n = hp - ogre.hp;
  const lv3 = Math.floor(3 * PRAYERS.rebuke.perLevel);
  assert.ok(n >= 2 + lv3 && n <= 12 + lv3, `ogre took ${n}`);
  const h = arena('rebuke-d', 5, 3);
  const gaunt = put(h, 'gaunt', 26, 19);
  gaunt.hp = gaunt.maxHp = 200;
  assert.equal(h.cast('rebuke', 26, 19), true);
  const m = 200 - gaunt.hp;
  assert.ok(m >= 2 * (2 + lv3) && m <= 2 * (12 + lv3) && m % 2 === 0, `double: ${m}`);
  assert.ok(gaunt.status.afraid >= PRAYERS.rebuke.afraid - 1);
  assert.equal(h.cast('rebuke', 22, 19), false, 'not at yourself');
  assert.equal(p.devotion, 10 - PRAYERS.rebuke.cost);
});

test('Hallowed Ring: dark things cannot step in, no wanderers, double healing, holy ground, gone on time', () => {
  const g = arena('ring', 5, 4), p = g.player;
  assert.equal(g.cast('ring'), true);
  const h = g.level.hallow;
  assert.deepEqual([h.x, h.y, h.r], [22, 19, PRAYERS.ring.r]);
  const wisp = put(g, 'wisp', 26, 19), rat = put(g, 'rat', 26, 21);
  assert.equal(g.canStep(wisp, 25, 19), false);
  assert.equal(g.canStep(rat, 25, 20), true);
  assert.equal(g.canStep(wisp, 27, 19), true, 'outside it is free');
  assert.ok(g.onHolyGround());
  assert.equal(g.hallowRegen(), PRAYERS.ring.regen);
  // No wanderer turns up while you stand in it.
  g.s.wanderers = 0;
  const n = g.s.monsters.length;
  g.rng.chance = () => true;
  g.maybeWander();
  assert.equal(g.s.monsters.length, n);
  // Ink does not spread into it.
  assert.equal(g.inkCanTake?.(idx(g.level, 23, 19), new Uint8Array(g.level.tiles.length)) ?? false, false);
  g.s.turn = h.until;
  g.faithTurn();
  assert.ok(!g.level.hallow);
  assert.ok(logHas(g, FAITH_TEXT.ringGone));
});

test('Still Flame: no oil at Wick or Open, Blaze as ever', () => {
  const g = arena('still', 5, 5), p = g.player;
  assert.ok(g.burnAt(2) > 0);
  assert.equal(g.cast('still'), true);
  assert.equal(g.burnAt(1), 0);
  assert.equal(g.burnAt(2), 0);
  assert.ok(g.burnAt(3) > 0);
  delete p.status.stillflame;
  assert.ok(g.burnAt(2) > 0);
});

test('Candle’s Way: the flame leans to the stairs, and stairs, lamp and candles become known', () => {
  const g = new Game(reg).newRun('way', botBuild(reg, 'way', { calling: 'votary' }));
  g.enterLevel(6);
  const lv = g.level, p = g.player;
  p.level = 6; p.devotion = 10;
  lv.seen.fill(0);
  assert.equal(g.cast('way'), true);
  assert.equal(lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)], 1);
  for (const [x, y] of lv.votives || []) assert.equal(lv.seen[idx(lv, x, y)], 1);
  const F = g.flameState();
  assert.ok(F.trail && F.trail.depth === 6 && F.trail.cells.length > 0);
});

test('Vigil: a killing blow leaves you on 30% once, after the ferryman’s token', () => {
  const g = arena('vigil', 5, 8), p = g.player;
  assert.equal(g.cast('vigil'), true);
  assert.equal(p.devotion, 10 - PRAYERS.vigil.cost);
  const ogre = put(g, 'ogre', 23, 19);
  g.damage(p, p.hp + 50, 'melee', ogre);
  assert.equal(p.hp, Math.ceil(p.maxHp * PRAYERS.vigil.keep));
  assert.ok(!g.s.over && !p.status.vigil);
  assert.ok(g.fx.some((f) => f.t === 'vigilSave'));
  g.damage(p, p.hp + 50, 'melee', ogre);
  assert.ok(g.s.over, 'only once');
});

test('Hallow the Lamp: a dead lamp beside you catches at once, with no oil', () => {
  const g = new Game(reg).newRun('hallow', botBuild(reg, 'hallow', { calling: 'votary' }));
  let l = null;
  for (let d = 2; d <= 10 && !l; d++) { g.enterLevel(d); l = g.level.lamp; }
  assert.ok(l, 'a level with a lamp');
  const p = g.player, lv = g.level;
  g.s.monsters = [];
  p.level = 10; p.devotion = 10;
  assert.equal(g.cast('hallow'), false);
  assert.equal(last(g), FAITH_TEXT.noLamp);
  const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => [l.x + dx, l.y + dy]).find(([x, y]) => g.walkableAt(x, y));
  p.x = spot[0]; p.y = spot[1]; g.afterMove();
  const oil = p.oil;
  assert.equal(g.cast('hallow'), true);
  assert.ok(l.lit);
  assert.equal(tileAt(lv, l.x, l.y), T.LAMP_LIT);
  assert.ok(p.oil >= oil - 2, 'no lamp oil spent');
  assert.equal(p.devotion, 10 - PRAYERS.hallow.cost, 'a lamp lit by prayer gives no devotion back');
});

test('the Warden that remembers a votary swallows the first prayer each phase', () => {
  assert.equal(WARDEN_ADAPT.votary.line, 'It remembers a votary');
  const g = arena('warden', 5, 1), p = g.player;
  const w = put(g, 'warden', 27, 19);
  w.memory = {}; WARDEN_ADAPT.votary.apply(g, w);
  assert.equal(w.memory.shrugPrayer, true);
  g.lightDirty(); g.afterMove();
  p.hp = 5;
  assert.equal(g.cast('mercy'), true);
  assert.equal(p.hp, 5, 'swallowed');
  assert.equal(p.devotion, 10 - PRAYERS.mercy.cost, 'spent');
  assert.ok(logHas(g, FAITH_TEXT.shrug));
  assert.equal(g.cast('mercy'), true);
  assert.ok(p.hp > 5, 'the second is heard');
});

test('the Chapel’s vigil: free, once a trip, +1 (+1 devout), a votary leaves with at least 6', () => {
  const g = new Game(reg).newRun('chapel', botBuild(reg, 'chapel', { calling: 'votary' }));
  const door = g.level.shops.find((x) => x.id === 'chapel');
  g.player.x = door.x; g.player.y = door.y;
  g.player.devotion = 1;
  g.openShop?.(door.x, door.y);
  if (!g.inShop('chapel')) g.s.shop = 'chapel';
  assert.ok(g.vigilOpen());
  assert.equal(g.service('chapel', 'vigil'), true);
  assert.equal(g.player.devotion, FAITH.vigilFloor);
  assert.ok(!g.vigilOpen());
  assert.equal(g.service('chapel', 'vigil'), false, 'once a trip');
  const w = new Game(reg).newRun('chapel-w', 'wanderer');
  w.player.x = door.x; w.player.y = door.y;
  w.openShop?.(door.x, door.y);
  assert.equal(w.service('chapel', 'vigil'), true);
  assert.equal(w.player.devotion, FAITH.vigil);
});

test('save and load mid-prayer: devotion, the ring, candles, statuses and the tally come back (SAVE_VERSION 15)', () => {
  assert.equal(SAVE_VERSION, 15);
  const g = arena('save', 5, 8, 'votary', 20), p = g.player;
  const [x, y] = niche(g, 30, true);
  g.level.tiles[idx(g.level, x, y)] = T.VOTIVE_LIT;
  assert.equal(g.cast('ring'), true);
  assert.equal(g.cast('vigil'), true);
  assert.equal(g.cast('blade'), true);
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.equal(g2.player.devotion, p.devotion);
  assert.deepEqual(g2.level.hallow, g.level.hallow);
  assert.deepEqual(g2.level.votives, g.level.votives);
  assert.equal(g2.level.faithPlaced, g.level.faithPlaced);
  assert.equal(tileAt(g2.level, x, y), T.VOTIVE_LIT);
  assert.deepEqual(g2.s.faith, g.s.faith);
  for (const k of ['vigil', 'hallowed']) assert.equal(g2.player.status[k], p.status[k]);
  assert.ok(g2.onHolyGround(30, 14));
  // Leave and come back: the level (and its candle) is kept.
  g2.enterLevel(6); g2.enterLevel(5);
  assert.equal(tileAt(g2.level, x, y), T.VOTIVE_LIT);
  assert.ok(g2.level.hallow);
});

test('the Rites sheet lists prayers with devotion costs; refusals show; costText says why it is less', () => {
  const g = arena('rows', 5, 3, 'votary', 1);
  const rows = riteRows(g);
  assert.deepEqual(rows.map((r) => r.id), ['turn', 'mercy', 'blade', 'rebuke', 'ring', 'still', 'way', 'vigil', 'hallow']);
  assert.ok(rows[0].known && rows[3].known && !rows[4].known);
  assert.equal(rows[2].why, FAITH_TEXT.short(3, 1));
  for (const r of rows) assert.ok(r.text.length > 10, r.id);
  assert.equal(costText(g, g.spellDef('turn')), '2 devotion');
});

test('the bot: a votary prays, lights candles and keeps vigil, never sticks; --no-cast never prays', () => {
  let prayed = 0, votives = 0, vigils = 0, stuck = 0, errors = 0;
  for (const seed of ['bot-1', 'bot-2', 'bot-3']) {
    const r = playRun(reg, seed, { calling: 'votary' });
    prayed += Object.entries(r.notes || {}).filter(([k]) => k.startsWith('pray_')).reduce((a, [, v]) => a + v, 0);
    votives += r.notes?.votives || 0; vigils += r.notes?.vigils || 0;
    stuck += r.stuck ? 1 : 0; errors += r.error ? 1 : 0;
  }
  assert.equal(stuck, 0); assert.equal(errors, 0);
  assert.ok(prayed >= 10, `prayed ${prayed}`);
  assert.ok(votives >= 3, `lit ${votives}`);
  assert.ok(vigils >= 1, `vigils ${vigils}`);
  const r = playRun(reg, 'bot-1', { calling: 'votary', maxTurns: 4000, noCast: true });
  assert.ok(!Object.keys(r.notes || {}).some((k) => k.startsWith('pray_')));
  // Everyone lights candles.
  let wv = 0;
  for (const seed of ['bot-w', 'bot-w2', 'bot-w3']) wv += playRun(reg, seed, { calling: 'wanderer' }).notes?.votives || 0;
  assert.ok(wv >= 1, 'a wanderer lights candles too');
});

test('teaching: sounds for every effect, hints, Help, What’s new, lore, tuning, Lightview, tiles', () => {
  for (const t of ['pray', 'devotion', 'votive', 'turnDark', 'mercy', 'blessBlade', 'rebuke', 'hallowRing', 'stillFlame', 'candleWay', 'vigil', 'vigilSave', 'hallowLamp', 'prayShrug', 'vigilKeep']) {
    assert.ok(FX_SOUNDS[t] && SOUNDS[FX_SOUNDS[t]], `sound for ${t}`);
  }
  assert.ok(EVERYWHERE_FX.includes('vigilSave'));
  for (const id of ['prayers', 'votive', 'devotion', 'inTheDark']) assert.ok(HINTS.find((h) => h.id === id), `hint ${id}`);
  const help = tabText(HELP_TABS.find((t) => t.id === 'faith'), {});
  assert.match(help, /Votary/); assert.match(help, /devotion/i); assert.match(help, /holy ground/);
  assert.match(WHATS_NEW.find((l) => l.id === 'magic').text, /Votary/);
  assert.match(WHATS_NEW_ID, /^(chapel-[2-9]|knowledge-\d+|access-\d+|longgame-[6-9]|sweep-\d+|round-\d+)$/); // item 3 bumped it to chapel-3
  for (const id of ['votaries', 'wayside']) assert.ok(new Game(reg).loreLiveList().some((e) => e.id === id), `lore ${id}`);
  assert.ok(TUNING.PRAYERS && TUNING.FAITH && TUNING.VOTIVE);
  assert.ok(SOURCE_NAMES.votive);
  assert.equal(TILE[T.VOTIVE].walk, false);
  assert.ok(TILE[T.VOTIVE].desc.includes('devotion'));
});

test('the Chapel’s vigil cannot be farmed: a hop down and back opens nothing; a new depth does', () => {
  for (const calling of ['wanderer', 'votary']) {
    const g = new Game(reg).newRun('farm-' + calling, botBuild(reg, 'farm-' + calling, { calling }));
    assert.ok(g.vigilOpen(), 'the first vigil, before any descent');
    g.keepVigil();
    // Depth 1 reached for the first time: that trip is a new depth, once.
    g.enterLevel(1); g.enterLevel(0, { arrive: 'up' });
    assert.ok(g.vigilOpen(), 'depth 1 for the first time');
    g.keepVigil();
    const dev = g.devotion();
    for (let i = 0; i < 6; i++) {
      g.enterLevel(1); g.enterLevel(0, { arrive: 'up' });
      assert.ok(!g.vigilOpen(), `${calling}: hop ${i} opens no vigil`);
      g.keepVigil();
    }
    assert.equal(g.devotion(), dev, `${calling}: no devotion from hopping`);
    g.enterLevel(1); g.enterLevel(2); g.enterLevel(0, { arrive: 'up' });
    assert.ok(g.vigilOpen(), 'after reaching depth 2 for the first time');
    g.keepVigil();
    assert.ok(g.devotion() > dev);
    g.enterLevel(2); g.enterLevel(0, { arrive: 'up' });
    assert.ok(!g.vigilOpen(), 'depth 2 again is not new');
    // The new field survives a save.
    const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
    assert.equal(g2.s.faith.vigilDeep, 2);
    assert.ok(!g2.vigilOpen());
  }
});

test('Vigil holds after the ferryman’s token: the token is spent first, the vigil kept', () => {
  const g = arena('vigil-token', 5, 8), p = g.player;
  const tok = g.makeItem('token_ferry'); p.inv.push(tok); g.toggleEquip(tok.id);
  assert.ok(g.wornWith('deathWard'));
  assert.equal(g.cast('vigil'), true);
  const ogre = put(g, 'ogre', 23, 19);
  g.damage(p, p.hp + 50, 'melee', ogre);
  assert.ok(!g.wornWith('deathWard'), 'the token went first');
  assert.ok(p.status.vigil, 'the vigil is still kept');
  assert.ok(!g.fx.some((f) => f.t === 'vigilSave'));
  g.damage(p, p.hp + 50, 'melee', ogre);
  assert.ok(!g.s.over && !p.status.vigil, 'then the vigil holds');
  assert.equal(p.hp, Math.ceil(p.maxHp * PRAYERS.vigil.keep));
});

test('placing wayside candles never touches the game’s dice', () => {
  for (const seed of ['dice-1', 'dice-2']) {
    const g = new Game(reg).newRun(seed, botBuild(reg, seed, { calling: 'votary' }));
    for (let d = 1; d <= 14; d++) {
      g.enterLevel(d);
      delete g.level.faithPlaced; delete g.level.votives;
      const before = g.rng.s;
      g.placeVotives();
      assert.equal(g.rng.s, before, `${seed} depth ${d}`);
    }
  }
});

test('Hallow the Lamp is spent: the lamp it lights gives no devotion back', () => {
  for (const dark of [false, true]) {
    const g = new Game(reg).newRun('hallow-net', botBuild(reg, 'hallow-net', { calling: 'votary' }));
    let l = null;
    for (let d = 2; d <= 10 && !l; d++) { g.enterLevel(d); l = g.level.lamp; }
    const p = g.player;
    g.s.monsters = []; p.level = 10; p.devotion = 10;
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => [l.x + dx, l.y + dy]).find(([x, y]) => g.walkableAt(x, y));
    p.x = spot[0]; p.y = spot[1]; g.afterMove();
    if (dark) g.setDial(0, true);
    const cost = g.prayerCost(g.spellDef('hallow'));
    assert.equal(g.cast('hallow'), true);
    assert.ok(l.lit);
    assert.equal(p.devotion, 10 - cost, `dark ${dark}: paid ${cost}, nothing back`);
    assert.ok(!g.hallowing);
  }
  // A lamp lit the ordinary way still gives devotion.
  const g = arena('lamp-dev', 5, 1, 'votary', 0);
  g.emit('lampLit', 5, {});
  assert.equal(g.devotion(), FAITH.lamp + 1);
});

test('Turn the Dark is refused, at no cost, with nothing of the dark in reach', () => {
  const g = arena('turn-none'), p = g.player;
  put(g, 'rat', 24, 19);
  const t = g.s.turn;
  assert.equal(g.cast('turn'), false);
  assert.equal(p.devotion, 10);
  assert.equal(g.s.turn, t);
  assert.equal(last(g), FAITH_TEXT.noDark);
});

test('magic-1: Turn the Dark finds, turns and counts only things of the dark you can see', () => {
  // A gloom shade in your light but unseen (a shadow is seen only beside you or on lasting light).
  const g = arena('turn-unseen', 9), p = g.player;
  const m = put(g, 'shade', 26, 19);
  assert.ok(!g.canSee(m) && g.vis[idx(g.level, m.x, m.y)]);
  const t = g.s.turn;
  assert.equal(g.cast('turn'), false, 'no free answer about an unseen thing in reach');
  assert.equal(p.devotion, 10);
  assert.equal(g.s.turn, t);
  assert.equal(last(g), FAITH_TEXT.noDark);
  assert.ok(!m.status.afraid);
  // With a seen shade beside you as well: only that one is turned and counted.
  const near = put(g, 'shade', 23, 19);
  assert.ok(g.canSee(near));
  assert.equal(g.cast('turn'), true);
  assert.ok(near.status.afraid && !m.status.afraid, 'the unseen shade is not turned');
  assert.ok(g.s.log.some((l) => l.text === FAITH_TEXT.turn(1)), 'one thing of the dark turns');
});

test('magic-3: Candle’s Way plans by what you know: never through an umbral arch you have not found, shuttered or not', () => {
  // The stairs behind the hall's north wall: the short way through an arch you have not found
  // (it looks like rock), the long way round by a corridor at x = 8.
  const trail = (dial, found) => {
    const g = arena('way-umbral', 6, 6), lv = g.level, p = g.player;
    for (let y = 3; y <= 13; y++) for (let x = 6; x <= 52; x++) lv.tiles[idx(lv, x, y)] = T.WALL;
    for (let y = 5; y <= 8; y++) for (let x = 18; x <= 26; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
    for (let y = 9; y <= 12; y++) lv.tiles[idx(lv, 22, y)] = T.FLOOR;
    lv.tiles[idx(lv, 22, 13)] = T.UMBRAL_DOOR;
    for (let x = 8; x <= 18; x++) lv.tiles[idx(lv, x, 6)] = T.FLOOR;
    for (let y = 6; y <= 14; y++) lv.tiles[idx(lv, 8, y)] = T.FLOOR;
    lv.stairs = { x: 22, y: 6 }; lv.tiles[idx(lv, 22, 6)] = T.STAIRS;
    delete lv.umbral; lv.hollow = found ? [idx(lv, 22, 13)] : []; lv.seen.fill(0);
    p.devotion = 10; lv.version++; g.lightDirty(); g.afterMove();
    g.setDial(dial, true); g.afterMove();
    assert.equal(g.hollowKnown(idx(lv, 22, 13)), found);
    assert.equal(g.cast('way'), true);
    return (g.s.flame?.trail?.cells || []).some(([x, y]) => x === 22 && y === 13);
  };
  assert.equal(trail(2, false), false, 'lit: the long way');
  assert.equal(trail(0, false), false, 'shuttered: still the long way, the arch is rock to you');
  assert.equal(trail(0, true), true, 'an arch you have found is a way in the dark');
});

test('Candle’s Way also shows a reliquary', () => {
  const g = new Game(reg).newRun('way-rel', botBuild(reg, 'way-rel', { calling: 'votary' }));
  g.enterLevel(6);
  const lv = g.level, p = g.player;
  p.level = 6; p.devotion = 10;
  g.s.monsters = [];
  let spot = null;
  for (let y = 1; y < lv.h - 1 && !spot; y++) for (let x = 1; x < lv.w - 1 && !spot; x++) if (tileAt(lv, x, y) === T.WALL) spot = [x, y];
  lv.reliquary = spot;
  lv.seen.fill(0);
  assert.equal(g.cast('way'), true);
  assert.equal(lv.seen[idx(lv, spot[0], spot[1])], 1);
});

test('a holy relic is put on and taken off with its own article, not “your the …”', () => {
  const g = arena('relic-words', 5, 1, 'votary', 10);
  const it = g.makeItem('r_rosary'); g.player.inv.push(it);
  g.toggleEquip(it.id);
  assert.ok(g.s.log.some((l) => l.text.startsWith('You put on the Lamplighters')), g.s.log.at(-1).text);
  g.toggleEquip(it.id);
  assert.ok(!g.s.log.some((l) => /your the /i.test(l.text)));
  assert.ok(g.s.log.some((l) => l.text.startsWith('You take off the Lamplighters')));
});

test('the Prayers sheet keeps the discount out of the cost column; the side panel line stays short', () => {
  const g = arena('sheet-ease', 5, 10, 'votary', 9);
  g.setDial(0, true);
  assert.equal(g.prayerEase(), 'dark');
  const d = g.spellDef('mercy');
  assert.equal(costText(g, d, g.spellCost(d), false), `${g.spellCost(d)} devotion`);
  assert.ok(costText(g, d).includes(FAITH_TEXT.dark), 'the banner still says why');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
