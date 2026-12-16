#!/usr/bin/env node
// Sister Ama's candle wall (roadmap group 8): a candle for every gutterlight
// that burns down (chron.flags.candles), shown in the Chapel; at EPITAPH_AT
// candles Ama tells epitaphs, at RITE_AT she holds the rite of the chosen flame
// (town gold, once a descent): your flame carries the memory of a death you
// pick from the line, in place of the oldest.
// Run with: node tools/test-candles.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { advanceChronicle, emptyChronicle, burnOut, normaliseChronicle } from '../src/chronicle.js';
import { memoriesFor } from '../src/data/memories.js';
import * as C from '../src/data/candles.js';
import { candleWallHtml } from '../src/ui-candles.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { makeExport, readExport } from '../src/transfer.js';
import { veteranChronicle } from './chronicle-fixtures.mjs';
import { makeRegistry, Bot, BEHAVIOUR_FLAGS, playRun } from './sim.mjs';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// n deaths in a row (each a gutterlight; GUTTERS_MAX pushes the oldest to burn
// down). Killers cycle so the memories differ. `name(k)` names death k.
const KILLERS = ['ogre', 'drake', 'knight', 'hush', 'rat'].filter((k) => reg.monster[k]);
function deaths(n, name = (k) => `Del${k} Vane`, c = emptyChronicle()) {
  const changes = [];
  for (let k = 1; k <= n; k++) {
    const killer = KILLERS[k % KILLERS.length], d = 2 + (k % 9);
    const rec = { name: name(k), depth: d, place: `Street ${k}`, killer, killerName: reg.monster[killer].name, killerUnique: false, gold: k % 4 === 0 ? 400 : 10, oil: 10, epitaph: ['You hear a scrape.', `It bites you (${k}).`], cause: 'melee', deathBy: reg.monster[killer].name };
    const r = advanceChronicle(c, { name: rec.name, won: false, depth: d, deepest: d, date: 0 }, [{ t: 'death', rec }]);
    c = r.chron; changes.push(r.changes);
  }
  return { chron: c, changes };
}
const atChapel = (g) => { const ch = g.level.shops.find((s) => s.id === 'chapel'); g.player.x = ch.x; g.player.y = ch.y; assert.ok(g.interact()); assert.equal(g.s.shop, 'chapel'); };

test('candles: one for every lantern burnt down, words kept, even when a name comes back', () => {
  const { chron: c } = deaths(10, () => 'Bot');
  assert.equal(c.flags.ama.length, 1, "Ama's list keeps each name once, as before");
  assert.equal(c.flags.candles.length + c.gutters.length, 10, 'every lantern not still burning has its candle');
  assert.ok(c.flags.candles.length >= 4);
  const e = c.flags.candles[0];
  assert.deepEqual(Object.keys(e).sort(), ['by', 'depth', 'last', 'name', 'night', 'place']);
  assert.equal(e.name, 'Bot'); assert.equal(e.night, 1); assert.equal(e.place, 'Street 1');
  assert.match(e.last, /It bites you \(1\)/);
});

test('candles: the wall holds WALL_MAX, oldest let go; milestones told once each on the Night card', () => {
  const { chron: c, changes } = deaths(C.WALL_MAX + 12);
  assert.equal(c.flags.candles.length, C.WALL_MAX);
  assert.equal(c.flags.ama.length, C.WALL_MAX);
  const burnt = C.WALL_MAX + 12 - c.gutters.length;
  assert.equal(c.flags.candles[0].name, `Del${burnt - C.WALL_MAX + 1} Vane`);
  assert.equal(c.flags.candles.at(-1).name, `Del${burnt} Vane`);
  const told = changes.flat().filter((l) => Object.values(C.CANDLE_TEXT.milestone).includes(l));
  assert.equal(told.length, C.WALL_MILESTONES.length, 'each milestone once');
  assert.equal(c.flags.amaSaid, C.WALL_MAX);
  for (const m of C.WALL_MILESTONES) assert.ok(C.CANDLE_TEXT.milestone[m], `text for ${m}`);
});

test('candles: an old Chronicle keeps its names as the first candles (no words), and nothing else moves', () => {
  const c = emptyChronicle();
  c.flags.ama = ['Old Ena', 'Old Pim'];
  const g = new Game(reg).newRun('cw-old', 'wanderer', { chronicle: c });
  assert.deepEqual(g.candleNames(), ['Old Ena', 'Old Pim'], 'read from the old list before the wall is written');
  const out = burnOut(c, { name: 'New Tam', night: 3, depth: 4, place: 'Depth 4', epitaph: [] });
  assert.deepEqual(out, ["New Tam's lantern has burnt down. Sister Ama adds the name to her list.", C.CANDLE_TEXT.milestone[C.EPITAPH_AT]], 'the third candle is a milestone');
  assert.deepEqual(c.flags.candles.map((x) => x.name), ['Old Ena', 'Old Pim', 'New Tam']);
  assert.deepEqual(c.flags.candles[0], { name: 'Old Ena' });
  assert.match(new Game(reg).newRun('cw-o2', 'wanderer', { chronicle: c }).epitaphFor(c.flags.candles[0]), /Ama touches the candle for Old Ena\. "/);
  // Hand-edited junk on the wall is skipped, never thrown on.
  const j = emptyChronicle(); j.flags.candles = [null, 3, { name: '' }, { name: 'Real One', night: 2 }, 'x'];
  assert.deepEqual(new Game(reg).newRun('cw-j', 'wanderer', { chronicle: j }).candleNames(), ['Real One']);
  // An unnamed lantern is not written up.
  assert.equal(burnOut(c, { name: '' }), "Someone's lantern has burnt down. Sister Ama adds the name to her list.");
  assert.equal(c.flags.candles.length, 3);
});

test('candles: the rites open at EPITAPH_AT and RITE_AT; the services stay hidden until then', () => {
  const svc = (id) => reg.shop.chapel.services.find((v) => v.id === id);
  for (const [n, ep, rite] of [[0, false, false], [C.EPITAPH_AT, true, false], [C.RITE_AT, true, true]]) {
    const c = emptyChronicle(); c.flags.candles = Array.from({ length: n }, (_, k) => ({ name: `N${k}`, night: k + 1 }));
    const g = new Game(reg).newRun(`cw-open-${n}`, 'wanderer', { chronicle: c });
    assert.deepEqual(g.candleRites(), { epitaph: ep, rite }, `${n} candles`);
    assert.equal(!!svc('epitaph').shown(g), ep); assert.equal(!!svc('rite').shown(g), rite);
    assert.equal(svc('epitaph').cost(g), ep ? 0 : null, 'an epitaph is free');
  }
  assert.ok(reg.shop.chapel.candles, 'the Chapel shows the wall');
});

test('candles: an epitaph tells the kept words, uses no turn and changes nothing', () => {
  const { chron } = deaths(12);
  const g = new Game(reg).newRun('cw-ep', 'wanderer', { chronicle: chron });
  atChapel(g);
  const turn = g.s.turn, gold = g.player.gold, mems = structuredClone(g.s.memories);
  assert.ok(g.service('chapel', 'epitaph'));
  const ch = g.s.pendingChoice;
  assert.equal(ch.kind, 'epitaph');
  assert.equal(ch.options.length, Math.min(C.EPITAPH_CHOICES, chron.flags.candles.length));
  assert.equal(ch.options[0].name, chron.flags.candles.at(-1).name, 'newest first');
  g.fx.length = 0;
  assert.ok(g.choose(0));
  const last = g.s.log.at(-1).text;
  assert.match(last, new RegExp(`Ama touches the candle for ${chron.flags.candles.at(-1).name}`));
  assert.match(last, /The last the lantern heard: You hear a scrape\./);
  assert.ok(C.AMA_AFTER.some((a) => last.endsWith(a)));
  assert.ok(g.fx.some((e) => e.t === 'epitaph'));
  assert.equal(g.s.turn, turn); assert.equal(g.player.gold, gold); assert.deepEqual(g.s.memories, mems);
  assert.equal(g.s.pendingChoice, null);
  assert.equal(g.s.shop, 'chapel', 'still in the Chapel');
  // The same candle always gets the same words.
  assert.equal(g.epitaphFor(chron.flags.candles[0]), g.epitaphFor(chron.flags.candles[0]));
});

test('candles: the rite costs RITE_COST, swaps the oldest memory for the chosen one, once a descent', () => {
  const { chron } = deaths(14);
  const g = new Game(reg).newRun('cw-rite', 'wanderer', { chronicle: chron });
  atChapel(g);
  g.player.gold = 200;
  const before = g.s.memories.map((m) => m.key);
  assert.equal(g.riteCost(), C.RITE_COST);
  const opts = g.riteOptions();
  assert.ok(opts.length > 0);
  for (const o of opts) {
    assert.deepEqual(o.mems, memoriesFor([chron.line[o.i], ...chron.line.filter((_, k) => k !== o.i)]), 'the chosen first, then the newest');
    assert.ok(o.gain.length > 0, 'every option changes something');
  }
  assert.equal(new Set(opts.map((o) => o.sig)).size, opts.length, 'no two options leave the same memories');
  // Walking away gives the gold back.
  assert.ok(g.service('chapel', 'rite'));
  assert.equal(g.player.gold, 200 - C.RITE_COST);
  assert.equal(g.s.pendingChoice.kind, 'rite');
  assert.ok(g.declineChoice());
  assert.equal(g.player.gold, 200);
  assert.deepEqual(g.s.memories.map((m) => m.key), before);
  // Choosing.
  assert.ok(g.service('chapel', 'rite'));
  const pick = g.s.pendingChoice.options.length - 1, o = opts[pick];
  g.fx.length = 0;
  assert.ok(g.choose(pick));
  assert.equal(g.player.gold, 200 - C.RITE_COST);
  assert.deepEqual(g.s.memories, o.mems);
  assert.equal(g.s.flame.rite.name, o.rec.name);
  assert.match(g.s.log.at(-1).text, /Ama touches your wick to/);
  assert.ok(g.fx.some((e) => e.t === 'rite'));
  assert.equal(g.riteCost(), null, 'once a descent');
  assert.equal(g.service('chapel', 'rite'), false);
  assert.equal(g.player.gold, 200 - C.RITE_COST);
});

test('candles: no rite below, in a daily descent, with memories off, or when nothing would change', () => {
  const { chron } = deaths(14);
  const g = new Game(reg).newRun('cw-below', 'wanderer', { chronicle: chron });
  g.enterLevel(1, { arrive: 'down' });
  assert.equal(g.riteCost(), null, 'only in Emberwell');
  for (const [seed, o] of [['daily-2026-12-11', {}], ['cw-off', { memories: false }]]) {
    const h = new Game(reg).newRun(seed, 'wanderer', { chronicle: chron, ...o });
    assert.deepEqual(h.s.memories, []);
    assert.equal(h.riteCost(), null, seed);
  }
  // A line of three: every death is already remembered, so there is nothing to choose.
  const three = deaths(3).chron;
  three.flags.candles = Array.from({ length: C.RITE_AT }, (_, k) => ({ name: `N${k}` }));
  assert.equal(new Game(reg).newRun('cw-3', 'wanderer', { chronicle: three }).riteCost(), null);
});

test('candles: the chosen memory works (a chosen hush guard refuses a snuff)', () => {
  // Line newest first: the hush is the 4th death, so not remembered until chosen.
  let c = emptyChronicle();
  const rec = (name, killer, extra = {}) => ({ name, depth: 5, place: 'Depth 5', killer, killerName: reg.monster[killer].name, killerSnuffs: !!reg.monster[killer].snuff, gold: 10, oil: 10, epitaph: [], cause: 'melee', ...extra });
  for (const r of [rec('Hush One', 'hush'), rec('Ogre Two', 'ogre'), rec('Drake Three', 'drake'), rec('Rat Four', 'rat')]) c = advanceChronicle(c, { name: r.name, won: false, date: 0 }, [{ t: 'death', rec: r }]).chron;
  c.flags.candles = Array.from({ length: C.RITE_AT }, (_, k) => ({ name: `N${k}` }));
  const g = new Game(reg).newRun('cw-hush', 'wanderer', { chronicle: c });
  assert.equal(g.memory('hush'), null);
  atChapel(g); g.player.gold = 100;
  g.service('chapel', 'rite');
  const i = g.s.pendingChoice.options.findIndex((o) => o.name.startsWith('Hush One'));
  assert.ok(i >= 0);
  g.choose(i);
  assert.ok(g.memory('hush'), 'carried now');
  assert.equal(g.memories('dread').length, 2, 'the oldest of the three (the ogre) let go');
  g.leaveShop();
  g.enterLevel(3, { arrive: 'down' });
  assert.equal(g.hushGuard(), true, 'the snuff fails once on this depth');
});

test('candles: the rite survives save and load (run state, no new per-level state)', () => {
  const { chron } = deaths(14);
  const g = new Game(reg).newRun('cw-save', 'wanderer', { chronicle: chron });
  atChapel(g); g.player.gold = 120;
  g.service('chapel', 'rite');
  const pending = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(pending.s.pendingChoice.kind, 'rite', 'a choice left open is still open');
  assert.equal(pending.s.pendingChoice.paid, C.RITE_COST);
  pending.declineChoice();
  assert.equal(pending.player.gold, 120, 'and walking away after a load still gives the gold back');
  g.choose(0);
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(h.s.memories, g.s.memories);
  assert.deepEqual(h.s.flame.rite, g.s.flame.rite);
  assert.equal(h.riteCost(), null);
  assert.deepEqual(h.candleWall(), g.candleWall());
});

test('candles: the wall travels through export and import', () => {
  const { chron } = deaths(9);
  const r = readExport(JSON.stringify(makeExport({ chronicle: chron, settings: {} })), { saveVersion: SAVE_VERSION });
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.data.chronicle.flags.candles, chron.flags.candles);
  assert.deepEqual(r.data.chronicle.flags, JSON.parse(JSON.stringify(chron.flags)));
  const g = new Game(reg).newRun('cw-imp', 'wanderer', { chronicle: r.data.chronicle });
  assert.deepEqual(g.candleWall(), chron.flags.candles);
});

test('candles: the wall in the Chapel sheet (escaped), and what it opens next', () => {
  const c = emptyChronicle();
  c.flags.candles = [{ name: '<b>Ada</b>', night: 2, place: 'Depth 3', by: 'deep ogre' }, { name: 'Old Pim' }];
  const g = new Game(reg).newRun('cw-ui', 'wanderer', { chronicle: c });
  const html = candleWallHtml(g);
  assert.ok(!html.includes('<b>Ada'), 'names are escaped');
  assert.match(html, /&lt;b&gt;Ada/);
  assert.match(html, /taken by a deep ogre/);
  assert.match(html, /From before the wall/);
  assert.match(html, new RegExp(`At ${C.EPITAPH_AT} candles`));
  const e = candleWallHtml(new Game(reg).newRun('cw-ui0', 'wanderer'));
  assert.ok(e.includes(C.CANDLE_TEXT.wallEmpty));
});

test('candles: the veteran fixture and a fresh Chronicle have no wall, and the default sim is untouched', () => {
  const v = new Game(reg).newRun('cw-vet', 'wanderer', { chronicle: veteranChronicle(reg) });
  assert.deepEqual(v.candleRites(), { epitaph: false, rite: false });
  assert.equal(new Game(reg).newRun('cw-new', 'wanderer').riteCost(), null);
});

test('candles: the bot pays for the rite only when it helps, answers at once, and --no-rite never does', () => {
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-rite'));
  let c = emptyChronicle();
  const rec = (name, killer) => ({ name, depth: 5, place: 'Depth 5', killer, killerName: reg.monster[killer].name, killerSnuffs: !!reg.monster[killer].snuff, gold: 10, oil: 10, epitaph: [], cause: 'melee' });
  for (const r of [rec('Hush One', 'hush'), rec('Ogre Two', 'ogre'), rec('Drake Three', 'drake'), rec('Rat Four', 'rat')]) c = advanceChronicle(c, { name: r.name, won: false, date: 0 }, [{ t: 'death', rec: r }]).chron;
  c.flags.candles = Array.from({ length: C.RITE_AT }, (_, k) => ({ name: `N${k}` }));
  for (const [opts, want] of [[{}, true], [{ noRite: true }, false]]) {
    const g = new Game(reg).newRun('cw-bot', 'wanderer', { chronicle: c });
    const bot = new Bot(g, opts);
    atChapel(g); g.player.gold = 120;
    bot.trade('chapel');
    assert.equal(!!g.memory('hush'), want);
    assert.equal(g.s.pendingChoice, null, 'never left open');
    assert.equal(g.player.gold, want ? 120 - C.RITE_COST : 120);
  }
  // Too poor: it keeps its gold.
  const g = new Game(reg).newRun('cw-bot2', 'wanderer', { chronicle: c });
  atChapel(g); g.player.gold = C.RITE_COST;
  new Bot(g, {}).trade('chapel');
  assert.equal(g.memory('hush'), null);
  // A whole run from a Chronicle with a wall: the bot finishes it.
  const r = playRun(reg, 'cw-play', { chronicle: deaths(14).chron, calling: 'wanderer' });
  assert.ok(!r.stuck && !r.error, r.stuck?.reason || r.error?.message);
});

test('candles: sounds, hint, Help, What\'s new, MODDING and CHANGELOG', () => {
  for (const t of ['epitaph', 'rite']) { assert.ok(FX_SOUNDS[t], t); assert.ok(SOUNDS[FX_SOUNDS[t]]); }
  const h = HINTS.find((x) => x.id === 'candle-wall');
  const c = emptyChronicle(); c.flags.candles = Array.from({ length: C.EPITAPH_AT }, (_, k) => ({ name: `N${k}` }));
  const g = new Game(reg).newRun('cw-hint', 'wanderer', { chronicle: c });
  assert.equal(h.when(g, { t: 'tick' }), true);
  assert.equal(h.when(new Game(reg).newRun('cw-hint0', 'wanderer'), { t: 'tick' }), false);
  g.enterLevel(1, { arrive: 'down' });
  assert.equal(h.when(g, { t: 'tick' }), false, 'only in Emberwell');
  assert.match(root('src/ui-help.js'), /candle wall/);
  assert.match(WHATS_NEW.find((b) => b.id === 'chronicle').text, /Sister Ama lights a candle/);
  assert.match(WHATS_NEW_ID, /^(longgame|chapel|knowledge|access|sweep|round)-\d+$/);
  const mod = root('MODDING.md');
  for (const w of ['flags.candles', 'candleWall', 'riteOptions', 'RITE_COST', 'shown(game)', 'candles: true']) assert.ok(mod.includes(w), `MODDING mentions ${w}`);
  assert.match(root('CHANGELOG.md'), /candle wall/);
});

test('review: an old list of names does not make the first new candle announce the wrong count', () => {
  for (const n of [2, 4, 7, 12, 40]) {
    const c = emptyChronicle();
    c.flags.ama = Array.from({ length: n }, (_, k) => `Old ${k}`);
    const out = [].concat(burnOut(c, { name: 'New Tam', night: 3, depth: 4, place: 'Depth 4', epitaph: [] }));
    const len = c.flags.candles.length;
    assert.equal(len, n + 1);
    const told = out.filter((l) => Object.values(C.CANDLE_TEXT.milestone).includes(l));
    if (C.WALL_MILESTONES.includes(len)) assert.deepEqual(told, [C.CANDLE_TEXT.milestone[len]], `${len} candles: its own milestone`);
    else assert.deepEqual(told, [], `${len} candles: no milestone with another number`);
  }
});

test('review: an epitaph says what took them, with an article only for a monster', () => {
  const g = new Game(reg).newRun('cw-ep-by', 'wanderer', { chronicle: emptyChronicle() });
  const e = (by) => g.epitaphFor({ name: 'Ada Vell', night: 4, place: 'the Cellars', by });
  assert.match(e('lightning'), /taken by lightning\./);
  assert.match(e('cold'), /taken by the cold\./);
  assert.match(e('spores'), /taken by spores\./);
  assert.match(e('shove'), /taken by a hard fall\./);
  assert.match(e('flames'), /taken by flames\./);
  assert.match(e('tunnel goblin'), /taken by a tunnel goblin\./);
  assert.match(e('ash wraith'), /taken by an ash wraith\./);
  assert.match(e('Old Tallowmouth'), /taken by Old Tallowmouth\./);
});

test('review: a rite option is titled by the name alone; the night opens its description', () => {
  const rec = { name: 'Bram Coller', night: 6 };
  assert.equal(C.CANDLE_TEXT.riteOption(rec), 'Bram Coller');
  assert.equal(C.CANDLE_TEXT.riteWhen(rec), 'Fell on night 6.');
  assert.equal(C.CANDLE_TEXT.riteWhen({ name: 'X' }), '');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
