#!/usr/bin/env node
// Tests for the lantern arts (src/lanternarts.js, numbers in src/data/lanternarts.js):
// Flash (key e) and Lance (key a), the dazzled and marked statuses, the lance's
// light on the level, save and load, the bot's flash, and the teaching.
// Run with: node tools/test-lanternarts.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { FLASH, LANCE, DAZZLE_ACC, MARK_ACC } from '../src/data/lanternarts.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { KEY_TEXT, HELP_TABS } from '../src/ui-help.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { TUNING, FIXED } from '../src/data/tuning.js';
import { SOURCE_NAMES } from '../src/lightview.js';
import { lanceDefaultAim } from '../src/ui-lanternarts.js';
import { makeRegistry, Bot, FLASH_BOT_OIL, BEHAVIOUR_FLAGS } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// Depth `depth` with nothing on it but the player, in a dark open hall (x 8-50,
// y 14-24), the player at (22, 19), Open, plenty of oil. (As in tools/test-lightview.mjs.)
function arena(seed = 'arts', depth = 5) {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lamp = null; lv.darkZones = []; lv.canals = null;
  lv.lit.fill(0); lv.seen.fill(1);
  g.player.x = 22; g.player.y = 19; g.player.oil = 1000;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const put = (g, type, x, y, opts = {}) => { const m = g.spawn(type, x, y, { asleep: false, ...opts }); g.afterMove(); return m; };
const turn = (g) => g.s.turn;

test('flash: costs FLASH.oil and a turn, then the wick needs FLASH.cooldown turns; a refusal costs nothing', () => {
  assert.deepEqual([FLASH.oil, FLASH.cooldown], [60, 20], 'the shipped numbers');
  const g = arena(), p = g.player;
  const t0 = turn(g), oil0 = p.oil;
  assert.equal(g.flash(), true);
  assert.equal(turn(g), t0 + 1, 'a turn passed');
  assert.ok(oil0 - p.oil >= FLASH.oil && oil0 - p.oil < FLASH.oil + 2, `cost ${oil0 - p.oil}`);
  assert.equal(g.flashReadyIn(), FLASH.cooldown - 1);
  const t1 = turn(g), oil1 = p.oil;
  assert.equal(g.flash(), false, 'still recovering');
  assert.equal(turn(g), t1, 'no turn for a refusal');
  assert.equal(p.oil, oil1);
  assert.match(g.s.log.at(-1).text, /still recovering.*19 more turns/);
  for (let i = 0; i < FLASH.cooldown - 1; i++) g.wait();
  assert.equal(g.flashReadyIn(), 0);
  assert.equal(g.flash(), true, 'ready again');
  // Too little oil, the lantern set down, in town: refused, no turn.
  const h = arena('arts-2');
  h.player.oil = FLASH.oil - 1;
  assert.equal(h.flash(), false); assert.match(h.s.log.at(-1).text, /takes 60 oil/);
  h.player.oil = 500; h.setLantern();
  assert.equal(h.flash(), false); assert.match(h.s.log.at(-1).text, /set down/);
});

test('flash: everything in your light is dazzled, not past its reach or behind a wall; shy and shadow things burn and flee', () => {
  const g = arena(), p = g.player, lv = g.level;
  g.setDial(2, true); // Open: radius 5
  const r = g.flashRadius();
  assert.equal(r, 5);
  const rat = put(g, 'rat', 25, 19); // 3 away
  const gaunt = put(g, 'gaunt', 22, 22); // 3 away: shy and a shadow
  const far = put(g, 'rat', 22 + r + 2, 19); // beyond the light
  lv.tiles[idx(lv, 20, 19)] = T.WALL; lv.version++;
  const hidden = put(g, 'rat', 19, 19); // behind the wall
  g.lightDirty(); g.afterMove();
  const hp0 = gaunt.hp;
  assert.deepEqual(g.flashTargets().map((m) => m.id).sort(), [rat.id, gaunt.id].sort());
  g.flash();
  assert.ok(rat.status.dazzled >= FLASH.daze - 1, 'the rat is dazzled');
  assert.ok(gaunt.status.dazzled >= FLASH.daze - 1, 'so is the gaunt');
  assert.ok(gaunt.hp < hp0 || gaunt.hp <= 0, 'the gaunt is burnt');
  if (gaunt.hp > 0) { assert.ok(gaunt.status.afraid > 0 && gaunt.hunting, 'and flees'); assert.ok(g.isFleeing(gaunt)); }
  assert.ok(!rat.status.afraid, 'a rat is not burnt or scared');
  assert.ok(!far.status.dazzled && !hidden.status.dazzled, 'out of reach and behind the wall: untouched');
  // Shuttered, a flash still reaches FLASH.minRadius.
  const h = arena('arts-3');
  h.setDial(0, true);
  assert.equal(h.flashRadius(), FLASH.minRadius);
  void p;
});

test('flash reads the light-readers: the blind and noDazzle are not dazzled; bosses and uniques only briefly', () => {
  const g = arena('arts-4', 12);
  const ogre = put(g, 'deafogre', 24, 19); // photic 'blind'
  const abbess = put(g, 'abbess', 22, 21); // shy, noDazzle
  const warden = put(g, 'warden', 20, 19); // a boss
  const shade = put(g, 'shade', 22, 17); // shy, shadow, umbral
  const ab0 = abbess.hp;
  g.flash();
  assert.ok(!ogre.status.dazzled, 'blind: not dazzled');
  assert.ok(!abbess.status.dazzled && abbess.hp === ab0 && !abbess.status.afraid, 'noDazzle: neither dazzled nor burnt');
  assert.equal(g.flashDaze(g.mdef(warden)), FLASH.bossDaze);
  assert.ok(warden.status.dazzled <= FLASH.bossDaze + 1 && warden.status.dazzled >= FLASH.bossDaze, 'the Warden for FLASH.bossDaze');
  assert.ok(!g.flashBurns(g.mdef(warden)), 'the Warden is not a thing of the dark');
  assert.ok(g.flashBurns(g.mdef(shade)));
  assert.equal(g.flashDaze(g.mdef(shade)), FLASH.daze);
});

test('dazzled: it hits less often, cannot shoot and cannot wind up a big blow', () => {
  const g = arena(), p = g.player;
  const sl = put(g, 'slinger', 26, 19, { hunting: true });
  const acc = g.combatOf(sl).acc;
  sl.status.dazzled = 4;
  assert.equal(g.combatOf(sl).acc, acc - DAZZLE_ACC);
  let shots = 0;
  const shoot = g.shoot; g.shoot = (...a) => { shots++; return shoot.apply(g, a); };
  for (let i = 0; i < 40; i++) { sl.status.dazzled = 4; sl.x = 26; sl.y = 19; p.hp = p.maxHp; g.monsterTurn(sl); }
  assert.equal(shots, 0, 'never shoots while dazzled');
  delete sl.status.dazzled;
  for (let i = 0; i < 40 && !shots; i++) { sl.x = 26; sl.y = 19; p.hp = p.maxHp; g.monsterTurn(sl); }
  assert.ok(shots > 0, 'and shoots again once it can see');
  // No new tell while dazzled (the 'monsterAct' filter, src/tells.js).
  const ogre = put(g, 'ogre', 23, 19, { hunting: true });
  ogre.status.dazzled = 3;
  for (let i = 0; i < 50; i++) { assert.equal(g.tellAct(false, ogre, { dd: 1, seesPlayer: true, inLos: true }), false); assert.ok(!ogre.tell); }
  // It says so in the tooltip.
  assert.match(g.describeMonster(ogre).state, /dazzled/);
});

test('flash breaks a tell already winding up', () => {
  const g = arena('arts-tell');
  g.setDial(2, true);
  const ogre = put(g, 'ogre', 23, 19, { hunting: true });
  const tell = g.tellsOf(ogre)[0];
  assert.ok(tell, 'an ogre has a tell');
  assert.ok(g.startTell(ogre, tell) && ogre.tell, 'winding up');
  g.flash();
  assert.ok(ogre.status.dazzled > 0, 'dazzled');
  assert.ok(!ogre.tell, 'the wind-up is broken');
});

test('flash: things out of your sight are heard, not named, and the log counts them as well as what you see', () => {
  const g = arena('arts-hush');
  g.setDial(2, true);
  const rat = put(g, 'rat', 24, 19);
  const shades = [put(g, 'shade', 22, 21), put(g, 'shade', 20, 21)];
  g.lightDirty(); g.afterMove();
  assert.ok(g.canSee(rat));
  const unseen = shades.filter((m) => !g.canSee(m));
  assert.ok(unseen.length >= 1, 'at least one shade is out of sight');
  for (const m of unseen) m.hp = 1; // the flash kills it out of sight
  const n0 = g.s.log.length;
  g.flash();
  const text = g.s.log.slice(n0).map((l) => l.text).join(' | ');
  for (const m of unseen) assert.ok(m.hp <= 0, 'burnt to death');
  assert.ok(!/shade/i.test(text), `no shade named: ${text}`);
  assert.match(text, /out of your sight/, 'the unseen ones are heard');
  assert.match(text, /reels, dazzled/, 'the rat is told too');
});

test('lance aim with nothing in view starts down the longest clear line, not into a wall', () => {
  const g = arena('arts-aim'), lv = g.level, p = g.player;
  // A corridor running south from (22, 19): walls east, west and north.
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.WALL;
  for (let y = 19; y <= 40 && y < lv.h - 1; y++) lv.tiles[idx(lv, 22, y)] = T.FLOOR;
  lv.version++; g.lightDirty(); g.afterMove();
  assert.deepEqual(lanceDefaultAim(g), { x: 22, y: 20 }, 'down the corridor');
  // In the open hall it is east, as before.
  const h = arena('arts-aim-2');
  assert.deepEqual(lanceDefaultAim(h), { x: h.player.x + 1, y: h.player.y });
  void p;
});

test('lance: costs LANCE.oil and a turn; its line stays lit LANCE.lightTurns turns, then goes dark', () => {
  const g = arena(), p = g.player, lv = g.level;
  g.setDial(0, true); // shuttered: the hall is dark past a step
  const oil0 = p.oil, t0 = turn(g);
  const z = g.lancePath(40, 19);
  assert.equal(z.path.length, LANCE.range, 'a beam LANCE.range tiles long down the hall');
  assert.equal(g.lightMap()[idx(lv, 28, 19)], 0, 'dark before');
  assert.equal(g.lance(40, 19), true);
  assert.equal(turn(g), t0 + 1);
  assert.equal(oil0 - p.oil, LANCE.oil);
  assert.equal(lv.lance.length, LANCE.range);
  for (const [x, y] of z.path) assert.equal(g.lightMap()[idx(lv, x, y)], 2, `lit at ${x},${y}`);
  assert.ok(g.vis[idx(lv, 28, 19)], 'and you see along it from the dark');
  assert.equal(g.lightSources().filter((q) => q.kind === 'lance').length, LANCE.range);
  for (let i = 0; i < LANCE.lightTurns - 2; i++) g.wait();
  assert.equal(g.lightMap()[idx(lv, 28, 19)], 2, 'still lit near the end');
  g.wait(); g.wait();
  assert.equal(g.lightMap()[idx(lv, 28, 19)], 0, 'dark again');
  assert.equal(lv.lance, undefined, 'and forgotten');
  // Refusals cost nothing.
  const t1 = turn(g);
  assert.equal(g.lance(p.x, p.y), false); assert.match(g.s.log.at(-1).text, /away from yourself/);
  p.oil = LANCE.oil - 1;
  assert.equal(g.lance(40, 19), false); assert.match(g.s.log.at(-1).text, /takes 30 oil/);
  assert.equal(turn(g), t1);
});

test('lance: what it touches is marked: seen in the dark anywhere in your line of sight, and easier to hit', () => {
  const g = arena(), p = g.player, lv = g.level;
  g.setDial(0, true);
  const shade = put(g, 'shade', 27, 19, { asleep: true }); // a shadow in the dark: unseen
  const rat = put(g, 'rat', 30, 19, { asleep: true });
  shade.energy = rat.energy = 0; // neither takes a turn (and ticks its mark down) before we look: spawn energy is a die roll
  assert.equal(g.canSee(shade), false, 'unseen before');
  const hit0 = g.hitChance(p, rat);
  g.lance(40, 19);
  assert.ok(shade.status.marked >= LANCE.mark && rat.status.marked >= LANCE.mark, 'both marked');
  // The line goes dark, the marks stay: still seen, in the dark.
  lv.lance = []; g.lightDirty(); g.afterMove();
  assert.equal(g.lightMap()[idx(lv, 27, 19)], 0);
  assert.equal(g.canSee(shade), true, 'a marked shadow is seen in the dark');
  rat.asleep = false;
  // A rat is already at the 0.95 cap: give it a dodge that keeps both chances off the caps.
  const co = g.combatOf.bind(g);
  g.combatOf = (x) => (x === rat ? { ...co(x), dodge: co(x).dodge + 60 } : co(x));
  const a = g.hitChance(p, rat); delete rat.status.marked; const b = g.hitChance(p, rat);
  g.combatOf = co;
  assert.ok(a < 0.95 && b > 0.1, `off the caps: ${a} vs ${b}`);
  assert.ok(Math.abs(a - b - MARK_ACC / 100) < 1e-9, `+${MARK_ACC} to hit: ${a} vs ${b}`);
  rat.status.marked = LANCE.mark;
  void hit0;
  // Out of your line of sight it is not seen, marked or not.
  lv.tiles[idx(lv, 25, 19)] = T.WALL; lv.version++; g.afterMove();
  assert.equal(g.canSee(shade), false, 'not through a wall');
  assert.match(g.describeMonster(shade).state, /marked/);
});

test('save and load: lance light, dazzled, marked and the flash cooldown come back, and play goes on the same', () => {
  assert.ok(SAVE_VERSION >= 8, 'lantern arts need 8 or later (9: the Inkdark)');
  const mk = () => {
    const g = arena('arts-save');
    put(g, 'gaunt', 25, 19); put(g, 'rat', 28, 18);
    g.lance(40, 19); g.flash();
    return g;
  };
  const a = mk(), b = new Game(reg, JSON.parse(JSON.stringify(mk())));
  assert.ok(b.level.lance?.length, 'lance light saved with the level');
  assert.equal(b.flashReadyIn(), a.flashReadyIn());
  assert.ok(b.s.monsters.some((m) => m.status.dazzled) && b.s.monsters.some((m) => m.status.marked));
  assert.equal(JSON.stringify(b.toJSON()), JSON.stringify(a.toJSON()), 'the same after load');
  for (let i = 0; i < 30; i++) { a.wait(); b.wait(); }
  assert.equal(JSON.stringify(b.toJSON()), JSON.stringify(a.toJSON()), 'and the same 30 turns on');
  // A kept level keeps its lit line while you are away (it is timed by the run's turn).
  const g = arena('arts-keep');
  g.lance(40, 19);
  const until = g.level.lance[0][2];
  g.enterLevel(6);
  assert.equal(g.s.levels[5].level.lance?.[0]?.[2], until, 'kept with the level');
  g.enterLevel(5, { arrive: 'up' });
  assert.equal(g.level.lance?.[0]?.[2], until, 'and back when you return');
});

test('the bot flashes a shy or shadow pack when its oil is over FLASH_BOT_OIL, and not with --no-flash', () => {
  assert.equal(FLASH_BOT_OIL, 400);
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-flash'));
  const scene = (oil, opts = {}) => {
    const g = arena('arts-bot', 9);
    g.player.oil = oil;
    // Shadows: seen only beside you (or on lasting light), so the pack stands close.
    put(g, 'gaunt', 23, 19, { hunting: true }); put(g, 'gaunt', 22, 20, { hunting: true });
    const bot = new Bot(g, opts);
    return { g, bot, threats: g.threats() };
  };
  const yes = scene(600);
  assert.equal(yes.threats.length, 2, 'both gaunts in view');
  assert.equal(yes.bot.flashPack(yes.threats), true);
  assert.equal(yes.bot.notes.flashed, 1);
  assert.ok(yes.g.flashReadyIn() > 0);
  assert.equal(yes.bot.flashPack(yes.g.threats()), false, 'not again while the wick recovers');
  const poor = scene(FLASH_BOT_OIL);
  assert.equal(poor.bot.flashPack(poor.threats), false, 'not at 400 oil');
  const off = scene(600, { noFlash: true });
  assert.equal(off.bot.flashPack(off.threats), false, '--no-flash');
  const one = scene(600); one.g.s.monsters.pop(); one.g.afterMove();
  assert.equal(one.bot.flashPack(one.g.threats()), false, 'one alone is not a pack');
});

test('teaching and wiring: keys, Help, hints, What’s new, Lore, sounds, tuning, Lightview', () => {
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.match(ui, /Object\.assign\(KEYMAP, \{ e: 'flash', a: 'lance' \}\)/);
  // e and a were free: no other keymap line, direction key or card key uses them.
  const keyLines = [...ui.matchAll(/KEYMAP = \{[^\n]*\}|Object\.assign\(KEYMAP, \{[^\n]*\}\)/g)].map((m) => m[0]);
  assert.equal(keyLines.filter((l) => /[{ ,]e:/.test(l)).length, 1, 'e once');
  assert.equal(keyLines.filter((l) => /[{ ,]a:/.test(l)).length, 1, 'a once');
  assert.ok(!/\b[ae]: \[/.test(ui.slice(ui.indexOf('const DIRS'), ui.indexOf('export class UI'))), 'not a direction key');
  assert.match(KEY_TEXT.flash, /60 oil/); assert.match(KEY_TEXT.lance, /30 oil/);
  const lantern = HELP_TABS.find((t) => t.id === 'lantern').html({});
  assert.ok(/flashes/.test(lantern) && /lances/.test(lantern), 'the Lantern help tab');
  const ids = HINTS.map((h) => h.id);
  assert.ok(ids.includes('flash') && ids.includes('lance'));
  assert.equal(HINTS.find((h) => h.id === 'flash').key, 'e'); assert.equal(HINTS.find((h) => h.id === 'lance').key, 'a');
  assert.ok(/<kbd>e<\/kbd>/.test(WHATS_NEW[0].text) && /<kbd>a<\/kbd>/.test(WHATS_NEW[0].text), 'What’s new dial line');
  const g = arena();
  assert.ok(!g.loreEntry('flash').later && !g.loreEntry('lance').later, 'Lore entries live');
  g.flash();
  assert.ok(g.loreKnown?.('flash') !== undefined);
  assert.ok(FX_SOUNDS.flash && SOUNDS[FX_SOUNDS.flash] && FX_SOUNDS.lance && SOUNDS[FX_SOUNDS.lance], 'both effects have a sound');
  assert.equal(TUNING.FLASH, FLASH); assert.equal(TUNING.LANCE, LANCE);
  assert.ok(FIXED.DAZZLE_ACC && FIXED.MARK_ACC);
  assert.ok(SOURCE_NAMES.lance, 'Lightview names the lance’s light');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
