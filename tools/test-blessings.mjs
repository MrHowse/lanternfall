#!/usr/bin/env node
// Tests for Sister Ama's blessings (Magic and the Chapel, item 3: src/faith.js,
// numbers and words in src/data/faith.js BLESSINGS and BLESS_TEXT, the Chapel's
// 'bless' service in src/data/shops.js, wired by src/packs/faith.js): the
// service and its choice, paying, one at a time, each of the seven effects, the
// end on coming home, save and load, the bot's buying, and the teaching.
// Run with: node tools/test-blessings.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { BLESSINGS, BLESS_TEXT, FAITH } from '../src/data/faith.js';
import { KINDLE_HEAT, LAMP_OIL } from '../src/data/lamps.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { TUNING } from '../src/data/tuning.js';
import { makeRegistry, Bot, botBuild, BLESS_BY_CALLING, BLESS_SPARE, BEHAVIOUR_FLAGS } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A new run in Emberwell, standing in the Chapel's doorway with `gold`.
function chapel(seed = 'bless', gold = 200, calling = 'wanderer') {
  const g = new Game(reg).newRun(seed, botBuild(reg, seed, { calling }));
  const at = g.level.shops.find((s) => s.id === 'chapel');
  const p = g.player;
  p.x = at.x; p.y = at.y; p.gold = gold;
  assert.ok(g.openShop(at.x, at.y));
  return g;
}
// The same game taken down to depth `depth` (the blessing goes with it).
const down = (g, depth = 3) => { g.s.shop = null; g.enterLevel(depth); return g; };
const pick = (g, id) => g.choose(g.s.pendingChoice.options.findIndex((o) => o.id === id));
const svc = (g) => g.shopDef('chapel').services.find((v) => v.id === 'bless');

test('the Chapel offers blessings: a choice of what you can afford, paid on choosing; walking away costs nothing', () => {
  const g = chapel('offer', 40), p = g.player;
  assert.equal(svc(g).cost(g), 0);
  assert.equal(svc(g).note(g), BLESS_TEXT.note(30, 60));
  assert.equal(g.service('chapel', 'bless'), true);
  const c = g.s.pendingChoice;
  assert.equal(c.kind, 'blessing');
  // 40 gold: the 30 and 35 and 40 ones, cheapest first; not the 45 or 60.
  assert.deepEqual(c.options.map((o) => o.id), ['sight', 'candle', 'path', 'warm', 'hush']);
  assert.equal(p.gold, 40, 'nothing paid yet');
  g.declineChoice();
  assert.equal(p.gold, 40);
  assert.equal(g.blessing(), null);
  // Choose one: paid, carried, the fx and the line.
  g.service('chapel', 'bless');
  g.fx.length = 0;
  assert.equal(pick(g, 'warm'), true);
  assert.equal(p.gold, 0);
  assert.equal(g.blessing().id, 'warm');
  assert.ok(g.fx.some((e) => e.t === 'blessing'));
  assert.ok(g.s.log.some((l) => l.text.includes('It will last until you come home to me')));
  assert.equal(g.s.faith.blessings, 1);
});

test('one at a time; not with too little gold; not below; not without the Chapel', () => {
  const g = chapel('one', 300);
  assert.ok(g.bless('steady'));
  assert.equal(svc(g).cost(g), null);
  assert.equal(svc(g).note(g), BLESS_TEXT.noteHave('Steady Wick'));
  assert.equal(g.bless('dark'), false);
  assert.equal(g.blessing().id, 'steady');
  assert.equal(g.player.gold, 255);
  const poor = chapel('poor', 29);
  assert.equal(svc(poor).cost(poor), null);
  assert.equal(poor.service('chapel', 'bless'), false);
  assert.equal(poor.bless('sight'), false);
  const deep = down(chapel('deep', 300));
  assert.equal(deep.bless('sight'), false);
  assert.equal(deep.blessingCost(), null);
  const none = chapel('none', 300);
  none.noChapel = true;
  assert.equal(svc(none).shown(none), false);
  assert.equal(none.blessingCost(), null);
  assert.equal(none.bless('sight'), false);
});

test('the Steady Wick: the lantern burns less, spells cost the same', () => {
  const g = chapel('steady', 300);
  const before = g.stats().oilSave;
  g.bless('steady');
  assert.ok(Math.abs(g.stats().oilSave - before - BLESSINGS.steady.oilSave) < 1e-9);
  // A wickwright's spells: Wits alone (the design's rule).
  const w = chapel('steadyw', 300, 'wickwright');
  const cost = w.spellCost(w.spellDef('ember'));
  w.bless('steady');
  assert.equal(w.spellCost(w.spellDef('ember')), cost);
});

test('Warm Hands, Quiet Feet and Clear Sight change stats and trap sense', () => {
  const g = chapel('warm', 300);
  const r0 = g.stats().regen, s0 = g.stats().stealth;
  g.bless('warm');
  assert.ok(g.stats().regen > r0 * 1.5, 'heals faster');
  const h = chapel('hush', 300);
  h.bless('hush');
  assert.ok(Math.abs(h.stats().stealth - s0 - BLESSINGS.hush.stealth) < 1e-9);
  // Clear Sight: a trap 3 tiles off on a clear line, out of the light, is sensed.
  const sight = (bless) => {
    const k = chapel(`sight${bless}`, 300);
    if (bless) k.bless('sight');
    down(k, 3);
    const lv = k.level, p = k.player;
    for (let x = p.x - 4; x <= p.x + 4; x++) lv.tiles[idx(lv, x, p.y)] = T.FLOOR;
    k.afterMove();
    lv.traps = [{ x: p.x + 3, y: p.y, kind: 'dart' }];
    k.vis.fill(0);
    k.spotTraps();
    return !!lv.traps[0].found;
  };
  assert.equal(sight(false), false);
  assert.equal(sight(true), true);
});

test('against the Dark: things of the dark deal 2 less a blow (never below 1); others as ever', () => {
  const g = down(chapel('dark', 300));
  const p = g.player;
  p.hp = p.maxHp = 200;
  const shade = g.spawn('shade', p.x + 1, p.y, { asleep: false }), rat = g.spawn('rat', p.x - 1, p.y, { asleep: false });
  const hit = (n, src) => { const before = p.hp; g.damage(p, n, 'melee', src); return before - p.hp; };
  const a = hit(6, shade), b = hit(6, rat);
  g.faithState().blessing = { id: 'dark' };
  assert.equal(hit(6, shade), a - 2);
  assert.equal(hit(6, rat), b);
  assert.equal(hit(2, shade), 1);
  assert.equal(hit(1, shade), 1);
});

test('the Candle Blessing: +3 devotion now (exactly), +1 on every source this descent', () => {
  const g = chapel('candle', 300, 'votary');
  const d0 = g.devotion();
  g.bless('candle');
  assert.equal(g.devotion(), Math.min(FAITH.max, d0 + 3), 'not raised by the devout trait');
  down(g);
  g.player.devotion = 0;
  g.addDevotion(FAITH.lamp, 'test');
  assert.equal(g.devotion(), FAITH.lamp + 1 + 1, 'lamp + devout + the blessing');
});

test('the Lit Path: the next lamp takes no oil and starts warm; used once; the bot takes it', () => {
  const g = down(chapel('path', 300));
  g.faithState().blessing = { id: 'path' };
  const lv = g.level, p = g.player;
  if (!lv.lamp) lv.lamp = { x: p.x + 1, y: p.y, lit: false };
  const l = lv.lamp;
  l.lit = false; l.paid = false;
  p.x = l.x - 1; p.y = l.y;
  lv.tiles[idx(lv, p.x, p.y)] = T.FLOOR;
  p.oil = 10; // too little to pay
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  assert.ok(g.offerKindle());
  const c = g.s.pendingChoice;
  assert.equal(c.options[0].id, 'blessed');
  assert.equal(c.options.length, 1, 'no oil, no flask: only the blessing');
  // The bot takes the blessing first.
  const bot = new Bot(g, {});
  assert.ok(bot.lampChoice());
  assert.ok(g.s.kindle);
  assert.equal(g.s.kindle.heat, KINDLE_HEAT - BLESSINGS.path.lampCatch);
  assert.equal(p.oil, 10, 'no oil paid');
  assert.equal(g.blessing().used, true);
  assert.equal(g.blessLampReady(), false);
  assert.equal(g.blessLampOption(), null);
  assert.ok(l.paid);
  assert.ok(LAMP_OIL > 10);
});

test('home again: the blessing settles back into the town (fx and line); a new run has none', () => {
  const g = down(chapel('end', 300));
  g.faithState().blessing = { id: 'hush' };
  g.fx.length = 0;
  g.enterLevel(0);
  assert.equal(g.blessing(), null);
  assert.ok(g.fx.some((e) => e.t === 'blessingEnd'));
  assert.ok(g.s.log.some((l) => l.text === BLESS_TEXT.ends(BLESSINGS.hush.name)));
  // Bought in town and kept while there; going down keeps it.
  const k = chapel('keep', 300);
  k.bless('dark');
  down(k, 1); down(k, 2);
  assert.equal(k.blessing().id, 'dark');
});

test('save and load: the blessing (and a used Lit Path) come back', () => {
  const g = down(chapel('save', 300));
  g.faithState().blessing = { id: 'path', used: true };
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(g2.s.faith.blessing, { id: 'path', used: true });
  assert.equal(g2.blessLampReady(), false);
  const h = chapel('save2', 300);
  h.bless('steady');
  const h2 = new Game(reg, JSON.parse(JSON.stringify(h)));
  assert.equal(h2.blessing().id, 'steady');
  assert.ok(Math.abs(h2.stats().oilSave - h.stats().oilSave) < 1e-9);
});

test('the bot buys its calling’s blessing with the price + reserve + spare, never leaves the choice open; --no-bless never', () => {
  for (const id of ['wanderer', 'lamplighter', 'sellsword', 'alchemist', 'shade', 'veteran', 'sapper', 'wickwright', 'votary']) assert.ok(reg.blessing[BLESS_BY_CALLING[id]], id);
  const rich = chapel('botb', 500, 'sellsword'), bot = new Bot(rich, {});
  assert.equal(bot.buyBlessing('chapel'), true);
  assert.equal(rich.blessing().id, 'dark');
  assert.equal(rich.s.pendingChoice, null);
  assert.equal(bot.notes.blessings, 1);
  const tight = chapel('botc', BLESSINGS.dark.gold + 80 + BLESS_SPARE - 1, 'sellsword');
  assert.equal(new Bot(tight, {}).buyBlessing('chapel'), false);
  assert.equal(tight.s.pendingChoice, null);
  const no = chapel('botd', 500, 'votary');
  assert.equal(new Bot(no, { noBless: true }).buyBlessing('chapel'), false);
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-bless'));
});

test('teaching: sounds, hint, Help, What’s new, tuning, MODDING, the shop note', () => {
  for (const t of ['blessing', 'blessingEnd']) assert.ok(FX_SOUNDS[t] && SOUNDS[FX_SOUNDS[t]], `sound for ${t}`);
  const hint = HINTS.find((h) => h.id === 'blessing');
  assert.ok(hint);
  const g = chapel('hint', 40);
  assert.equal(hint.when(g, { t: 'tick' }), true);
  g.bless('sight');
  assert.equal(hint.when(g, { t: 'tick' }), false);
  assert.match(tabText(HELP_TABS.find((t) => t.id === 'emberwell'), {}), /blessing/i); // long game III moved it to the Emberwell tab
  assert.match(WHATS_NEW.find((l) => l.id === 'magic').text, /blessing/i);
  assert.match(WHATS_NEW_ID, /^(chapel-4|knowledge-\d+|access-\d+|longgame-[6-9]|sweep-\d+|round-\d+)$/); // item 4 bumped it to chapel-4; group 9 bumps it on
  assert.ok(TUNING.BLESSINGS?.dark);
  const modding = readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8');
  assert.match(modding, /addBlessing/);
  assert.match(modding, /blessBonus/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
