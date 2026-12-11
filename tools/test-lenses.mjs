#!/usr/bin/env node
// Tests for lenses (src/data/lenses.js, src/packs/lenses.js): the fourth
// equipment slot, stocked at the Glimmerglass Apothecary. What each lens does,
// one at a time, old saves without the slot, save and load, Lightview, the
// slot lists, the bot's verdant lens and the teaching.
// Run with: node tools/test-lenses.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { DIAL, UNLIT_NOTICE } from '../src/lantern.js';
import { FLASH, LANCE } from '../src/data/lanternarts.js';
import { EQUIP_SLOTS, LENSES, LENS_FLOOR, lensFacts } from '../src/data/lenses.js';
import { HEIR_SLOTS } from '../src/flame.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { noticeRule, lightview, lightviewRules } from '../src/lightview.js';
import { makeRegistry, Bot, BEHAVIOUR_FLAGS, BOT_LENS, LENS_BOT_SPARE } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

// A dark open hall on `depth`, the player at (22, 19), Open, plenty of oil (as in tools/test-lanternarts.mjs).
function arena(seed = 'lens', depth = 5) {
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
// Give the player a lens and fit it (a turn).
const fit = (g, type) => { const it = g.makeItem(type); g.player.inv.push(it); assert.equal(g.useItem(it.id), true, `fit ${type}`); return it; };
// Stand in the Apothecary's doorway, shop open.
const inApothecary = (g) => { const d = g.level.shops.find((x) => x.id === 'alchemist'); g.player.x = d.x; g.player.y = d.y; g.s.shop = 'alchemist'; return d; };

test('the lenses, always on the Apothecary shelf, never found below, bought and sold back', () => {
  // The first three (group 6), then six more (the variety sweep, item 5: tools/test-charms.mjs).
  assert.deepEqual(LENSES.map((d) => d.id).slice(0, 3), ['lens_verdant', 'lens_amber', 'lens_pale']);
  assert.equal(LENSES.length, 9);
  for (const d of LENSES) {
    const r = reg.item[d.id];
    assert.ok(r && r.kind === 'lens' && r.freq === 0 && r.shop === 'alchemist', d.id);
    assert.ok(lensFacts(r).length > 5, `${d.id} has facts`);
  }
  assert.ok(EQUIP_SLOTS.includes('lens'));
  const g = new Game(reg).newRun('lens-shop');
  const shelf = g.shopStock('alchemist').map((it) => it.type);
  for (const d of LENSES) assert.ok(shelf.includes(d.id), `${d.id} on the shelf`);
  // rollLoot never makes one (freq 0), whatever the depth.
  for (let i = 0; i < 300; i++) { const l = g.rollLoot(1 + (i % 15)); assert.ok(!l || l.kind !== 'lens'); }
  g.player.gold = 1000;
  inApothecary(g);
  const v = g.shopStock('alchemist').find((it) => it.type === 'lens_verdant');
  assert.equal(g.buyPrice(v, 'alchemist'), 200);
  assert.equal(g.buy('alchemist', v.id), true);
  assert.equal(g.player.gold, 800);
  const mine = g.player.inv.find((it) => it.type === 'lens_verdant');
  assert.ok(g.shopBuys('alchemist', mine), 'Pellam buys one back');
  // The shelf is topped up again after the next trip down.
  g.restockShop(g.shopDef('alchemist'));
  assert.ok(g.shopStock('alchemist').some((it) => it.type === 'lens_verdant'), 'restocked');
});

test('verdant lens: noticed from 2 nearer at Wick, Open and Blaze; not when unlit; lure of a set-down lantern unchanged', () => {
  const g = arena('lens-verdant'), p = g.player;
  const base = [1, 2, 3].map((n) => { g.setDial(n, true); return g.stats().notice; });
  assert.deepEqual(base, [DIAL[1].notice, DIAL[2].notice, DIAL[3].notice]);
  g.setDial(2, true);
  const t0 = g.s.turn;
  fit(g, 'lens_verdant');
  assert.equal(g.s.turn, t0 + 1, 'fitting a lens takes a turn');
  const now = [1, 2, 3].map((n) => { g.setDial(n, true); return g.stats().notice; });
  assert.deepEqual(now, base.map((n) => n - 2));
  assert.equal(g.stats().noticeLens, -2);
  g.setDial(0, true);
  assert.equal(g.stats().notice, UNLIT_NOTICE, 'shuttered: the lens does nothing');
  assert.equal(g.stats().noticeLens, 0);
  // A monster 12 tiles off with a clear line: seen at Open without the lens, not with it.
  g.setDial(2, true);
  const m = g.spawn('rat', p.x + 12, p.y, { asleep: false });
  const st = g.stats();
  assert.equal(g.noticePlayer(m, st, 12, true), false, 'outside 11');
  p.equip.lens = null;
  assert.equal(g.noticePlayer(m, g.stats(), 12, true), true, 'inside 13 without it');
  // Never below the unlit range, whatever a mod stacks.
  const many = { ...reg.item.lens_verdant, id: 'x', notice: -40 };
  g.reg.item.lens_heavy = { ...many, id: 'lens_heavy' };
  fit(g, 'lens_heavy');
  g.setDial(1, true);
  assert.equal(g.stats().notice, UNLIT_NOTICE);
  delete g.reg.item.lens_heavy;
});

test('amber lens: a flash costs 20 less oil and the wick is ready 6 turns sooner', () => {
  const g = arena('lens-amber'), p = g.player;
  assert.equal(g.flashCost(), FLASH.oil); assert.equal(g.flashCooldown(), FLASH.cooldown);
  fit(g, 'lens_amber');
  assert.equal(g.flashCost(), FLASH.oil - 20); assert.equal(g.flashCooldown(), FLASH.cooldown - 6);
  const oil0 = p.oil;
  assert.equal(g.flash(), true);
  assert.ok(oil0 - p.oil >= 40 && oil0 - p.oil < 42, `cost ${oil0 - p.oil}`);
  assert.equal(g.flashReadyIn(), FLASH.cooldown - 6 - 1);
  // Too little oil for a plain flash, enough for an amber one.
  for (let i = 0; i < 20; i++) g.wait();
  p.oil = 45;
  assert.equal(g.flash(), true, '45 oil is enough through amber');
  assert.ok(LENS_FLOOR.flashOil > 0 && LENS_FLOOR.flashCooldown > 0);
});

test('pale lens: a lance reaches 4 further and its line stays lit 50 turns longer', () => {
  const g = arena('lens-pale'), p = g.player;
  assert.equal(g.lancePath(p.x + 20, p.y).path.length, LANCE.range);
  fit(g, 'lens_pale');
  assert.equal(g.lanceRange(), LANCE.range + 4);
  assert.equal(g.lancePath(p.x + 20, p.y).path.length, LANCE.range + 4);
  const t = g.s.turn;
  assert.equal(g.lance(p.x + 20, p.y), true);
  assert.equal(g.level.lance[0][2], t + LANCE.lightTurns + 50);
});

test('one lens at a time: fitting another swaps it; taking it off; a sound and a log line each way', () => {
  const g = arena('lens-swap'), p = g.player;
  const a = fit(g, 'lens_verdant');
  assert.equal(p.equip.lens, a.id);
  assert.equal(g.fx.filter((f) => f.t === 'lens').at(-1)?.on, true);
  assert.match(g.s.log.at(-1).text, /fit the verdant lens over your lantern glass/);
  const b = fit(g, 'lens_pale');
  assert.equal(p.equip.lens, b.id, 'the pale lens replaces it');
  assert.equal(g.isEquipped(a), false);
  assert.equal(g.stats().notice, DIAL[2].notice, 'and the verdant one no longer softens');
  assert.equal(g.useItem(b.id), true);
  assert.equal(p.equip.lens, null);
  assert.equal(g.fx.filter((f) => f.t === 'lens').at(-1)?.on, false);
  assert.match(g.s.log.at(-1).text, /take the pale lens off/);
  assert.equal(FX_SOUNDS.lens, 'lens'); assert.ok(SOUNDS.lens);
  // Dropping a fitted lens empties the slot.
  fit(g, 'lens_amber');
  const am = p.inv.find((it) => it.type === 'lens_amber');
  g.drop(am.id);
  assert.equal(p.equip.lens, null);
});

test('old saves: a save without the lens slot loads, gets the slot, and a lens fits; a fitted lens saves and loads', () => {
  assert.ok(SAVE_VERSION >= 9, 'no bump for lenses (player state, mended on load); 9 is the Inkdark, 10 the two ring slots');
  const g = arena('lens-old');
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  delete save.player.equip.lens;
  const b = new Game(reg, save);
  assert.ok('lens' in b.player.equip && b.player.equip.lens === null, 'the slot is there, empty');
  fit(b, 'lens_verdant');
  assert.equal(b.stats().notice, DIAL[2].notice - 2);
  // A fitted lens comes back, and play goes on the same.
  const mk = () => { const x = arena('lens-save'); fit(x, 'lens_pale'); x.lance(40, 19); return x; };
  const one = mk(), two = new Game(reg, JSON.parse(JSON.stringify(mk().toJSON())));
  assert.equal(two.equipped('lens')?.type, 'lens_pale');
  assert.equal(JSON.stringify(two.toJSON()), JSON.stringify(one.toJSON()));
  for (let i = 0; i < 20; i++) { one.wait(); two.wait(); }
  assert.equal(JSON.stringify(two.toJSON()), JSON.stringify(one.toJSON()), 'and the same 20 turns on');
});

test('Lightview shows a worn lens: the ring shrinks, the words say why, the panel names it', () => {
  const g = arena('lens-view');
  const before = lightview(g).ring.r;
  fit(g, 'lens_verdant');
  const rule = noticeRule(g);
  assert.equal(rule.r, before - 2);
  assert.equal(lightview(g).ring.r, before - 2, 'the ring drawn is the lens-softened range');
  assert.match(rule.lines[0], new RegExp(`^Seen from ${before - 2}: your lantern is at Open, and your verdant lens softens it by 2\\.`));
  assert.ok(rule.lines.some((l) => l.includes(`Turn it up (]) and you are seen from ${DIAL[3].notice - 2}`)), 'what Blaze would do, with the lens');
  const rows = lightviewRules(g);
  assert.match(rows[0].title, new RegExp(`Seen from ${before - 2}`));
  const row = rows.find((r) => /verdant lens/.test(r.title));
  assert.ok(row && /nearer while lit/.test(row.text), 'a panel row for the lens');
  // Pale: no ring change, but a row.
  fit(g, 'lens_pale');
  assert.equal(noticeRule(g).r, before);
  assert.ok(lightviewRules(g).some((r) => /pale lens/.test(r.title) && /Lance reach \+4/.test(r.text)));
});

test('every hard-coded slot list walks EQUIP_SLOTS, or says why not (HEIR_SLOTS)', () => {
  assert.ok(!/\['weapon', 'armour', 'charm'\]/.test(src('game.js')), 'game.js');
  assert.ok(!/\['weapon', 'armour', 'charm'\]/.test(src('lantern.js')), 'lantern.js');
  assert.ok(!/\['weapon', 'armour', 'charm'\]/.test(src('ui.js')), 'ui.js');
  assert.match(src('town.js'), /lens: 200/, 'town.js defaultValue knows lenses');
  assert.ok(!HEIR_SLOTS.includes('lens'));
  assert.match(src('flame.js'), /Not 'lens'/, 'flame.js says why');
  // newRun starts with every slot empty, and the heirloom never takes a lens.
  const g = arena('lens-heir');
  assert.deepEqual(Object.keys(new Game(reg).newRun('slots').player.equip), EQUIP_SLOTS);
  for (const k of ['weapon', 'armour', 'ring1', 'ring2', 'charm']) g.player.equip[k] = null;
  fit(g, 'lens_amber');
  assert.equal(g.heirloomOf(), null, 'a lens alone is no heirloom');
  // Light bonuses on a lens (a mod's) count like any worn item's.
  g.reg.item.lens_bright = { ...reg.item.lens_pale, id: 'lens_bright', light: 1 };
  const r0 = g.stats().light;
  fit(g, 'lens_bright');
  assert.equal(g.stats().light, r0 + 1);
  assert.equal(g.gearLight(), 1);
  delete g.reg.item.lens_bright;
});

test('the bot buys and fits the verdant lens on a rich trip home, and not with --no-lens', () => {
  assert.equal(BOT_LENS, 'lens_verdant');
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-lens'));
  const scene = (gold, opts = {}) => {
    const g = new Game(reg).newRun('lens-bot');
    g.player.gold = gold;
    inApothecary(g);
    const bot = new Bot(g, opts);
    bot.trade('alchemist');
    return { g, bot };
  };
  const rich = scene(200 + 80 + LENS_BOT_SPARE);
  assert.equal(rich.g.equipped('lens')?.type, 'lens_verdant');
  assert.equal(rich.bot.notes.lens, 1);
  const poor = scene(200 + 80 + LENS_BOT_SPARE - 1);
  assert.equal(poor.g.equipped('lens'), null, 'not when it would leave too little');
  const off = scene(2000, { noLens: true });
  assert.equal(off.g.equipped('lens'), null, '--no-lens');
  assert.ok(!off.g.player.inv.some((it) => it.type === 'lens_verdant'));
  const sim = readFileSync(new URL('./sim.mjs', import.meta.url), 'utf8');
  assert.match(sim, /todo: \['salvage', 'alchemist', 'chapel', 'smith', 'general'\]/, 'the Apothecary right after selling (the Chapel next since Magic and the Chapel, item 3)');
  // ...but only on a trip that would buy the lens there (wantLens).
  const w = (gold, opts = {}) => { const g = new Game(reg).newRun('lens-want'); g.player.gold = gold; return new Bot(g, opts).wantLens(); };
  assert.equal(w(200 + 80 + LENS_BOT_SPARE), true);
  assert.equal(w(200 + 80 + LENS_BOT_SPARE - 1), false);
  assert.equal(w(5000, { noLens: true }), false);
});

test('teaching and docs: hint, Help, What’s new, pack facts, MODDING, CHANGELOG, README', () => {
  const h = HINTS.find((x) => x.id === 'lens');
  assert.ok(h && h.key === 'i');
  const g = new Game(reg).newRun('lens-hint');
  assert.equal(h.when(g, { t: 'tick' }), false, 'not out in the street');
  inApothecary(g);
  assert.equal(h.when(g, { t: 'tick' }), true, 'in the Apothecary');
  assert.match(tabText(HELP_TABS.find((t) => t.id === 'lantern'), {}), /lens from the Apothecary/);
  assert.match(WHATS_NEW[0].text, /lenses/);
  assert.match(src('ui.js'), /'Fit'/);
  const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const k of ['notice', 'flashOil', 'flashCooldown', 'lanceRange', 'lanceTurns', 'EQUIP_SLOTS']) assert.ok(root('MODDING.md').includes(`\`${k}\``), `MODDING documents ${k}`);
  assert.match(root('CHANGELOG.md'), /[Ll]ens/);
  assert.match(root('README.md'), /[Ll]ens/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
