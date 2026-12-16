#!/usr/bin/env node
// Tests for holy ground and relics (Magic and the Chapel, item 4: src/faith.js,
// numbers in src/data/faith.js, wired by src/packs/faith.js): reliquaries
// (placement on their own stream, opening by prayer, the dust when every holy
// relic is made, holy ground before one), the three holy relics and their
// devotion thresholds (lower for a votary), save and load, the bot, and the
// teaching.
// Run with: node tools/test-holy.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx, tileAt } from '../src/mapgen.js';
import { RELIQUARY, RELIC_TEXT, FAITH_ITEMS, VOTIVE } from '../src/data/faith.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { TUNING } from '../src/data/tuning.js';
import { faithSheet } from '../src/ui-rites.js';
import { makeRegistry, botBuild, playRun, Bot } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A dark open hall (x 8-50, y 14-24) on `depth`, you at (22, 19) with `dev` devotion.
function arena(seed = 'holy', depth = 6, calling = 'wanderer', dev = 10) {
  const g = new Game(reg).newRun(seed, botBuild(reg, seed, { calling }));
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lamp = null; lv.darkZones = []; lv.canals = null; delete lv.surf; delete lv.votives; delete lv.hallow; delete lv.reliquary;
  lv.lit.fill(0); lv.seen.fill(1);
  const p = g.player;
  p.x = 22; p.y = 19; p.oil = 1000; p.dial = 2; p.dialLit = 2; p.devotion = dev;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
// A sealed reliquary in the niche at (x, 13), you just below it at (x, 14).
function shrine(g, x = 22) {
  const lv = g.level, p = g.player;
  p.x = x; p.y = 14;
  lv.tiles[idx(lv, x, 13)] = T.RELIQUARY;
  lv.reliquary = [x, 13];
  lv.version++;
  g.lightDirty(); g.afterMove();
  return [x, 13];
}
const put = (g, type, x, y, opts = {}) => { const m = g.spawn(type, x, y, { asleep: false, ...opts }); g.afterMove(); return m; };
const give = (g, id) => { const it = g.makeItem(id); g.player.inv.push(it); return it; };
const wear = (g, id) => { const it = give(g, id); g.toggleEquip(it.id); return it; };
const logHas = (g, text) => g.s.log.some((l) => l.text.includes(text));

test('three holy relics: relic, holy, never in vaults or by frequency, each with found and desc', () => {
  for (const id of ['r_censer', 'r_rosary', 'r_finger']) {
    const d = reg.item[id];
    assert.ok(d && d.relic && d.holy, id);
    assert.equal(d.vault, 0); assert.equal(d.freq, 0);
    assert.ok(d.found && d.desc, id);
  }
  assert.ok(reg.item.r_censer.faith && reg.item.r_rosary.faithAt && reg.item.r_finger.faithAt);
  // rollRelic (vaults) never gives one.
  const g = new Game(reg).newRun('vaultroll');
  for (let i = 0; i < 200; i++) { const id = g.rollRelic(8); assert.ok(!id || !reg.item[id].holy); }
});

test('reliquaries: on their own stream, depths 4-14 only, about one level in seven, in a niche away from the candles', () => {
  let n = 0, levels = 0;
  for (let k = 0; k < 24; k++) {
    const g = new Game(reg).newRun(`rq-${k}`);
    for (let d = 1; d <= 15; d++) {
      g.enterLevel(d);
      const lv = g.level, r = lv.reliquary;
      if (d < RELIQUARY.depth[0] || d > RELIQUARY.depth[1]) { assert.ok(!r, `none on depth ${d}`); continue; }
      levels++;
      if (!r) continue;
      n++;
      assert.equal(tileAt(lv, r[0], r[1]), T.RELIQUARY);
      const open = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([dx, dy]) => tileAt(lv, r[0] + dx, r[1] + dy) === T.FLOOR);
      assert.equal(open.length, 1, 'a niche: one floor beside it');
      for (const [x, y] of lv.votives || []) assert.ok(Math.max(Math.abs(x - r[0]), Math.abs(y - r[1])) >= VOTIVE.apart, 'apart from the candles');
    }
  }
  const rate = n / levels;
  assert.ok(rate > 0.06 && rate < 0.3, `rate ${rate}`);
  // Placing a reliquary leaves the candles, the level and the game's dice as they were.
  for (let k = 0; k < 6; k++) {
    const a = new Game(reg).newRun(`same-${k}`), b = new Game(reg).newRun(`same-${k}`);
    RELIQUARY.chance = 0;
    try { for (let d = 1; d <= 8; d++) b.enterLevel(d); } finally { RELIQUARY.chance = 0.15; }
    for (let d = 1; d <= 8; d++) a.enterLevel(d);
    assert.equal(a.rng.s, b.rng.s, 'the same dice');
    for (let d = 1; d <= 8; d++) {
      const la = a.s.levels?.[d], lb = b.s.levels?.[d];
      if (!la || !lb) continue;
      assert.deepEqual(la.votives, lb.votives);
    }
  }
  // None with --no-chapel.
  const g = new Game(reg).newRun('rq-0'); g.noChapel = true;
  for (let d = 4; d <= 14; d++) { g.enterLevel(d); assert.ok(!g.level.reliquary); }
});

test('opening: short of devotion it is sealed (no turn); with 4 a choice; choosing pays, opens it, and the relic is yours', () => {
  const g = arena('open', 6, 'wanderer', 3), p = g.player;
  const [x, y] = shrine(g);
  const turn = g.s.turn;
  assert.equal(g.move(0, -1), false);
  assert.equal(g.s.turn, turn);
  assert.ok(logHas(g, RELIC_TEXT.sealed(4, 3)));
  assert.equal(g.s.pendingChoice, null);
  p.devotion = 9;
  assert.equal(g.move(0, -1), false);
  assert.equal(g.s.pendingChoice?.kind, 'reliquary');
  assert.equal(g.s.turn, turn, 'asking costs no turn');
  // Walking away leaves it sealed and the devotion kept.
  g.declineChoice();
  assert.equal(tileAt(g.level, x, y), T.RELIQUARY);
  assert.equal(p.devotion, 9);
  g.move(0, -1);
  assert.equal(g.choose(0), true);
  assert.equal(p.devotion, 9 - RELIQUARY.cost);
  assert.equal(tileAt(g.level, x, y), T.RELIQUARY_OPEN);
  const got = p.inv.find((it) => reg.item[it.type].holy);
  assert.ok(got, 'a holy relic in the pack');
  assert.ok(g.legend().relics[got.type] != null, 'announced as a relic');
  assert.ok(g.fx.some((e) => e.t === 'reliquary'));
  assert.equal(g.s.faith.reliquaries, 1);
  // Open: it says so, and does nothing more.
  assert.equal(g.move(0, -1), false);
  assert.ok(logHas(g, RELIC_TEXT.empty));
  // The Votary pays the same 4 (a reliquary has no votary discount).
  const v = arena('open-v', 6, 'votary', 4);
  shrine(v);
  v.move(0, -1); v.choose(0);
  assert.equal(v.player.devotion, 0);
});

test('every holy relic made: a reliquary holds only dust, and gives 2 devotion for the prayer', () => {
  const g = arena('dust', 6, 'wanderer', 0), p = g.player;
  for (const d of FAITH_ITEMS) g.legend().made[d.id] = true;
  const [x, y] = shrine(g);
  const turn = g.s.turn;
  assert.equal(g.move(0, -1), true);
  assert.ok(g.s.turn > turn);
  assert.equal(tileAt(g.level, x, y), T.RELIQUARY_OPEN);
  assert.equal(p.devotion, RELIQUARY.dust);
  assert.ok(logHas(g, RELIC_TEXT.dust));
});

test('holy ground: the tile before a reliquary, sealed or open; a votary prays there for 1 less in a lit room', () => {
  const g = arena('ground', 6, 'votary', 10);
  const [x] = shrine(g);
  assert.ok(g.onHolyGround(x, 14));
  assert.ok(!g.onHolyGround(x, 17));
  g.level.tiles[idx(g.level, x, 13)] = T.RELIQUARY_OPEN;
  assert.ok(g.onHolyGround(x, 14));
  // Lit, and on holy ground: the discount.
  g.level.lit.fill(1); g.lightDirty(); g.afterMove();
  if (g.stats().lit) assert.equal(g.prayerEase(), 'holy');
  assert.equal(g.spellCost(g.spellDef('mercy')), 1);
});

test('magic-5: the censer burns every thing of the dark in reach, but the log counts only those you can see', () => {
  const g = arena('censer-seen', 6, 'votary', 10), p = g.player;
  const it = give(g, 'r_censer');
  // A gloom shade 3 east in lantern light: a shadow thing is unseen off lasting light unless beside you.
  const far = put(g, 'shade', 25, 19);
  assert.ok(!g.canSee(far));
  const hp = far.hp;
  assert.equal(g.swingCenser(it), true);
  assert.ok(far.hp < hp || far.hp <= 0, 'it burns all the same, as the censer says');
  assert.ok(logHas(g, RELIC_TEXT.censer(0, 1)) && !logHas(g, 'one thing of the dark burns'), 'not counted: only told');
  // With one beside you as well: one counted, the other only told.
  g.s.log.length = 0; p.devotion = 10; far.hp = far.maxHp;
  const near = put(g, 'shade', 23, 19);
  assert.ok(g.canSee(near));
  assert.equal(g.swingCenser(it), true);
  assert.ok(logHas(g, RELIC_TEXT.censer(1, 1)), g.s.log.map((l) => l.text).join(' | '));
  assert.match(reg.item.r_censer.desc, /within 4 on a clear line/);
});

test('the censer: a use costs 4 devotion (votary 3) and a turn; refused cold with no turn; dark things burn and flee', () => {
  const g = arena('censer', 6, 'wanderer', 3), p = g.player;
  const it = give(g, 'r_censer');
  const turn = g.s.turn;
  assert.equal(g.useItem(it.id), false);
  assert.equal(g.s.turn, turn);
  assert.ok(logHas(g, RELIC_TEXT.censerCold(4, 3)));
  assert.match(g.itemName(it), /cold: 4 devotion/);
  p.devotion = 10;
  assert.doesNotMatch(g.itemName(it), /cold/);
  const shade = put(g, 'shade', 24, 19);
  const rat = put(g, 'rat', 23, 19);
  const hp = shade.hp;
  assert.ok(g.darkThing(reg.monster.shade));
  assert.equal(g.useItem(it.id), true);
  assert.equal(p.devotion, 6);
  assert.ok(p.inv.includes(it), 'kept');
  assert.ok(shade.hp < hp || shade.hp <= 0, 'the shade burns');
  if (shade.hp > 0) assert.ok(shade.status.afraid > 0);
  // (the turn that follows the swing wears the rat's daze off; swung without a turn, it shows)
  p.devotion = 10; delete rat.status.dazzled;
  if (rat.hp > 0 && Math.max(Math.abs(rat.x - p.x), Math.abs(rat.y - p.y)) <= 2) { g.swingCenser(it); assert.ok(rat.status.dazzled > 0, 'a rat close by is dazzled'); }
  assert.ok(g.fx.some((e) => e.t === 'censer'));
  assert.ok(g.s.faith.relicUse >= 1);
  // A votary pays 3.
  const v = arena('censer-v', 6, 'votary', 3);
  const vi = give(v, 'r_censer');
  assert.equal(v.useItem(vi.id), true);
  assert.equal(v.player.devotion, 0);
  // Not in town.
  const t = new Game(reg).newRun('censer-town'); t.player.devotion = 10;
  const ti = give(t, 'r_censer');
  assert.equal(t.useItem(ti.id), false);
  assert.equal(t.player.devotion, 10);
});

test('the rosary: worn with 10 devotion (votary 6), the lantern burns 20% less and each source gives 1 more; it says when it wakes and cools', () => {
  const g = arena('rosary', 6, 'wanderer', 9), p = g.player;
  wear(g, 'r_rosary');
  assert.equal(g.holyHeld('r_rosary'), null);
  assert.equal(g.rosaryBurn(10), 10);
  p.devotion = 10;
  assert.ok(g.holyHeld('r_rosary'));
  assert.equal(g.rosaryBurn(10), 8);
  g.relicWatch();
  assert.ok(logHas(g, 'warms against you'));
  assert.ok(g.fx.some((e) => e.t === 'relicWake'));
  const before = p.devotion;
  g.addDevotion(3, 'a test');
  assert.equal(p.devotion, before + 4);
  p.devotion = 5; g.relicWatch();
  assert.ok(logHas(g, 'goes cold'));
  assert.ok(g.fx.some((e) => e.t === 'relicCold'));
  // A votary needs 6.
  const v = arena('rosary-v', 6, 'votary', 6);
  wear(v, 'r_rosary');
  assert.ok(v.holyHeld('r_rosary'));
  // Not with --no-chapel.
  v.noChapel = true;
  assert.equal(v.holyHeld('r_rosary'), null);
});

test('the finger: with 6 devotion (votary 4), +3 light on a thing of the dark, and its blows deal 2 less; nothing on a rat', () => {
  const g = arena('finger', 6, 'wanderer', 6);
  wear(g, 'r_finger');
  const shade = put(g, 'shade', 23, 19, { hp: 200 });
  shade.maxHp = 200;
  const hp = shade.hp;
  g.fingerHit(g.player, shade, 1);
  assert.equal(shade.hp, hp - 3);
  assert.ok(g.fx.some((e) => e.t === 'fingerBite'));
  assert.equal(g.fingerWard(5, g.player, 'melee', shade), 3);
  assert.equal(g.fingerWard(2, g.player, 'melee', shade), 1);
  const rat = put(g, 'rat', 21, 19, { hp: 50 });
  const rh = rat.hp;
  g.fingerHit(g.player, rat, 1);
  assert.equal(rat.hp, rh);
  assert.equal(g.fingerWard(5, g.player, 'melee', rat), 5);
  g.player.devotion = 5;
  assert.equal(g.fingerWard(5, g.player, 'melee', shade), 5, 'cold below 6');
  const v = arena('finger-v', 6, 'votary', 4);
  wear(v, 'r_finger');
  assert.ok(v.holyHeld('r_finger'));
});

test('the character sheet: a Faith section with devotion, the blessing, workings known and each worn holy relic', () => {
  const plain = arena('sheet-0', 6, 'wanderer', 0);
  assert.equal(faithSheet(plain), ''); // nothing to say
  const g = arena('sheet', 6, 'wanderer', 7);
  wear(g, 'r_finger');
  (g.s.faith ||= {}).blessing = { id: 'steady' };
  const h = faithSheet(g);
  assert.match(h, /Devotion:<\/b> 7 of 20/);
  assert.match(h, /Blessed:<\/b> Blessing of the Steady Wick/);
  assert.match(h, /<b>The Finger of the Tallow Saint:<\/b> awake \(needs 6 devotion held\)/);
  const r = arena('sheet-r', 6, 'wanderer', 7);
  wear(r, 'r_rosary');
  assert.match(faithSheet(r), /Rosary:<\/b> cold until you hold 10 devotion/);
  const v = arena('sheet-v', 6, 'votary', 3);
  assert.match(faithSheet(v), /Prayers known:<\/b> Turn the Dark, Small Mercy/);
  v.noChapel = true;
  assert.equal(faithSheet(v), '');
});

test('save and load: a reliquary (sealed and opened), a warm relic and the counts come back', () => {
  const g = arena('save', 6, 'wanderer', 12);
  const [x, y] = shrine(g, 30);
  wear(g, 'r_finger');
  g.relicWatch();
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(g2.level.reliquary, [x, y]);
  assert.equal(tileAt(g2.level, x, y), T.RELIQUARY);
  assert.equal(g2.wornItems().find((it) => it.type === 'r_finger').warm, true);
  // Open it after loading, save again, load again.
  g2.player.x = x; g2.player.y = 14; g2.afterMove();
  g2.move(0, -1); assert.equal(g2.choose(0), true);
  const g3 = new Game(reg, JSON.parse(JSON.stringify(g2)));
  assert.equal(tileAt(g3.level, x, y), T.RELIQUARY_OPEN);
  assert.equal(g3.s.faith.reliquaries, 1);
  assert.equal(g3.player.devotion, g2.player.devotion);
  assert.ok(g3.onHolyGround(x, 14));
  // Leave the level and come back: kept, and not placed a second time.
  g3.enterLevel(7); g3.enterLevel(6);
  assert.deepEqual(g3.level.reliquary, [x, y]);
  assert.equal(tileAt(g3.level, x, y), T.RELIQUARY_OPEN);
});

test('the bot: walks to a seen reliquary with the devotion, prays it open, swings a censer among dark things; never sticks', () => {
  // A reliquary 6 steps off, seen, with devotion: the bot goes and opens it.
  const g = arena('bot-open', 6, 'wanderer', 8);
  const [x, y] = shrine(g, 28);
  g.player.x = 22; g.player.y = 19; g.afterMove();
  const bot = new Bot(g, {});
  for (let i = 0; i < 40 && tileAt(g.level, x, y) === T.RELIQUARY; i++) bot.step();
  assert.equal(tileAt(g.level, x, y), T.RELIQUARY_OPEN);
  assert.ok(g.player.inv.some((it) => reg.item[it.type].holy));
  // The censer: two shades close.
  const c = arena('bot-censer', 6, 'wanderer', 10);
  give(c, 'r_censer');
  put(c, 'shade', 24, 19); put(c, 'shade', 22, 21);
  const b2 = new Bot(c, {});
  const near = c.s.monsters.map((m) => ({ m, d: Math.max(Math.abs(m.x - 22), Math.abs(m.y - 19)) }));
  assert.equal(b2.swingCenser(near, 1), true);
  assert.equal(b2.notes.relicUse, 1);
  // Real runs: no stuck, no errors.
  let stuck = 0, errors = 0;
  for (const seed of ['hb-1', 'hb-2', 'hb-3']) {
    const r = playRun(reg, seed, { calling: 'votary' });
    stuck += r.stuck ? 1 : 0; errors += r.error ? 1 : 0;
  }
  assert.equal(stuck, 0); assert.equal(errors, 0);
});

test('teaching: sounds, hints, Help, What’s new, lore, tuning, tiles', () => {
  for (const t of ['reliquary', 'censer', 'fingerBite', 'relicWake', 'relicCold']) assert.ok(FX_SOUNDS[t] && SOUNDS[FX_SOUNDS[t]], `sound for ${t}`);
  for (const id of ['reliquary', 'holyRelic']) assert.ok(HINTS.find((h) => h.id === id), `hint ${id}`);
  const help = tabText(HELP_TABS.find((t) => t.id === 'faith'), {});
  assert.match(help, /Reliquaries/);
  assert.match(WHATS_NEW.find((l) => l.id === 'magic').text, /reliquar/);
  assert.match(WHATS_NEW_ID, /^(chapel-4|knowledge-\d+|access-\d+|longgame-[6-9]|sweep-\d+|round-\d+)$/); // group 9 bumps it on
  assert.ok(new Game(reg).loreLiveList().some((e) => e.id === 'reliquaries'));
  assert.ok(TUNING.RELIQUARY);
  for (const t of [T.RELIQUARY, T.RELIQUARY_OPEN]) { assert.equal(TILE[t].walk, false); assert.match(TILE[t].desc, /holy/); }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
