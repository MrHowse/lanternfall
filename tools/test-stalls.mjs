#!/usr/bin/env node
// Emberwell brightens with the Relit City register (roadmap group 10, long game
// III, item 2): each district whose lamps have all burned again keeps a market
// stall in the street (src/stalls.js, src/data/stalls.js, STALL_PLOTS in
// src/mapgen.js). Shuttered while some of its lamps are still dark, open once all
// have burned, absent before any. A new player's town is the town as it was.
// Run with: node tools/test-stalls.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import mods from '../mods/index.js';
import { chapterPages } from '../src/echoes.js';
import { T } from '../src/tiles.js';
import { idx, distanceMap, generateTown, STALL_PLOTS, TOWN_PLOTS, stallSpots } from '../src/mapgen.js';
import { emptyChronicle, advanceChronicle } from '../src/chronicle.js';
import { Rng } from '../src/rng.js';
import { stallsFor, districtRegister, districtLampDepths, foldStallLines } from '../src/stalls.js';
import { STALLS, STALL_TRADE, CHALK, STALL_TEXT } from '../src/data/stalls.js';
import { DISTRICTS } from '../src/data/districts.js';
import { LAMP_DEPTHS } from '../src/data/lamps.js';
import { foldLampLines } from '../src/lamps.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { makeRegistry, Bot, STALL_BOT_KEEP, BEHAVIOUR_FLAGS } from './sim.mjs';

const reg = makeRegistry();
// The registry as it was before the stalls: the same, less the stall shops.
const regBefore = { ...reg, shops: reg.shops.filter((s) => !s.stall) };
regBefore.shop = Object.fromEntries(regBefore.shops.map((d) => [d.id, d]));
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A Chronicle whose register holds these lamp depths (relit once, on night 1).
function lampsChron(depths, base = emptyChronicle()) {
  const c = structuredClone(base);
  c.flags.lamps = {};
  for (const d of depths) c.flags.lamps[d] = { relit: 1, firstNight: 1, firstBy: 'Ada', lastNight: 1, byName: { Ada: 1 } };
  return c;
}
const ALL = [];
for (let d = LAMP_DEPTHS[0]; d <= LAMP_DEPTHS[1]; d++) ALL.push(d);
const allChron = lampsChron(ALL);
const run = (seed, chronicle = allChron, extra = {}, g = new Game(reg)) => { Object.assign(g, extra); return g.newRun(seed, 'wanderer', { chronicle }); };
const at = (g, id) => { const d = g.level.shops.find((s) => s.id === id); assert.ok(d, `${id} has a door`); g.player.x = d.x; g.player.y = d.y; assert.ok(g.interact()); assert.equal(g.s.shop, id); return d; };
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.identify(type); g.addToInventory(it); return g.player.inv.find((x) => x.type === type && (x.id === it.id || g.idef(x).kind === 'potion' || g.idef(x).kind === 'scroll')); };
const save = (g) => new Game(reg, JSON.parse(JSON.stringify(g)));

// ---------- data ----------

test('six stalls, one for each district with city lamps, on plots 0-5; eight plots, two spare', () => {
  assert.equal(STALL_PLOTS.length, 8);
  const withLamps = DISTRICTS.filter((d) => districtLampDepths(d.id).length).map((d) => d.id);
  assert.deepEqual(STALLS.map((s) => s.stall).sort(), withLamps.slice().sort());
  assert.deepEqual(STALLS.map((s) => s.plot).sort(), [0, 1, 2, 3, 4, 5]);
  assert.equal(districtLampDepths('hall').length, 0, 'the Hall has no lamp, so no stall');
  assert.equal(STALLS.reduce((n, s) => n + districtLampDepths(s.stall).length, 0), LAMP_DEPTHS[1] - LAMP_DEPTHS[0] + 1, 'every lamp belongs to one stall');
  for (const s of STALLS) {
    const def = reg.shop[s.id];
    assert.ok(def, `${s.id} is registered as a shop`);
    assert.equal(def.stock, 0, `${s.id}: stock 0 (restocking draws nothing)`);
    assert.ok(!def.always?.length, `${s.id}: nothing always stocked`);
    assert.ok(!reg.items.some((d) => [].concat(d.shop || []).includes(s.id)), `${s.id}: no item asks to be stocked there`);
    assert.ok(def.sign && def.sign.length <= 12, `${s.id}: a short sign for a 5-wide roof (${def.sign})`);
    assert.ok(def.services.length >= 1 && def.keeper && def.greet && def.glyph && /^#[0-9a-f]{6}$/i.test(def.colour), s.id);
    assert.equal(def.sells(reg.item.p_heal), false, 'a stall sells nothing off a shelf');
  }
});

test('the plots: on the street, clear of the building plots, lamp posts, fountain, start and gate path', () => {
  const g = run('stalls-plots', emptyChronicle());
  const lv = g.level;
  const lamps = [];
  for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.LAMP) lamps.push([i % lv.w, (i / lv.w) | 0]);
  const cells = [];
  STALL_PLOTS.forEach((pl, k) => {
    const { door, rect, lamps: posts } = stallSpots(pl);
    assert.ok(door.x >= rect.x && door.x < rect.x + rect.w && door.y >= rect.y && door.y < rect.y + rect.h, 'the door is in the rect');
    assert.equal(door.y, pl.top ? rect.y + 1 : rect.y, 'the door faces the fountain');
    for (const [x, y] of [...Array.from({ length: rect.w * rect.h }, (_, i) => [rect.x + (i % rect.w), rect.y + ((i / rect.w) | 0)]), ...posts.map((q) => [q.x, q.y])]) {
      assert.equal(lv.tiles[idx(lv, x, y)], T.PAVE, `plot ${k} (${x},${y}) is paving in every town`);
      assert.ok(!lamps.some(([a, b]) => a === x && b === y), `plot ${k} misses the street lamps`);
      assert.ok(!(x >= 33 && x <= 39 && y >= 18 && y <= 20), 'misses the fountain');
      assert.ok(!(x === lv.start.x && y === lv.start.y), 'misses the start');
      assert.ok(!(x >= 35 && x <= 37 && y >= 26), 'misses the gate path');
      for (const tp of TOWN_PLOTS) assert.ok(!(x >= tp.x - 1 && x <= tp.x + 9 && y >= tp.y - 1 && y <= tp.y + 6), `plot ${k} misses building plot paving`);
      assert.ok(!cells.some(([a, b]) => a === x && b === y), `plot ${k} overlaps no other stall or its lamps`);
      cells.push([x, y]);
    }
    // The tile before the door is street, so the door can be walked into.
    const front = { x: door.x, y: pl.top ? door.y + 1 : door.y - 1 };
    assert.equal(lv.tiles[idx(lv, front.x, front.y)], T.PAVE);
  });
});

// ---------- the rule ----------

test('absent, shuttered or open by the register, a partial district shuttered', () => {
  assert.deepEqual(stallsFor(emptyChronicle(), reg.shops), []);
  assert.deepEqual(stallsFor(lampsChron([3]), reg.shops), [{ id: 'stall_chandlers', district: 'chandlers', open: false, plot: 1 }]);
  assert.deepEqual(stallsFor(lampsChron([3, 5]), reg.shops).map((s) => [s.id, s.open]), [['stall_chandlers', false]]);
  assert.deepEqual(stallsFor(lampsChron([3, 4, 5]), reg.shops).map((s) => [s.id, s.open]), [['stall_chandlers', true]]);
  assert.deepEqual(stallsFor(lampsChron([2]), reg.shops).map((s) => [s.id, s.open]), [['stall_cellarways', true]], 'the Cellarways have one lamp');
  assert.deepEqual(districtRegister(lampsChron([6, 8]), 'bellwater'), { have: 2, total: 3, open: false, shut: true });
  assert.equal(stallsFor(allChron, reg.shops).filter((s) => s.open).length, 6);
  // Junk in the register is no lamp (lampEntry cleans it).
  const junk = lampsChron([3, 4]); junk.flags.lamps[5] = { relit: 'many' };
  assert.equal(stallsFor(junk, reg.shops)[0].open, false);
  // In a town: shuttered has no door and no lamps; open has both.
  const g = run('stalls-rule', lampsChron([3, 6, 7, 8]));
  const lv = g.level;
  const ch = lv.stalls.find((e) => e.id === 'stall_chandlers'), bw = lv.stalls.find((e) => e.id === 'stall_bellwater');
  assert.equal(ch.open, false); assert.equal(bw.open, true);
  assert.equal(lv.tiles[idx(lv, ch.x, ch.y)], T.HOUSE, 'a shuttered stall has no door');
  assert.ok(!lv.shops.some((s) => s.id === 'stall_chandlers'));
  assert.equal(lv.tiles[idx(lv, bw.x, bw.y)], T.SHOP);
  assert.deepEqual(lv.stallLamps.map((l) => l.district), ['bellwater', 'bellwater'], 'only the open stall has lamps');
  for (const l of lv.stallLamps) assert.equal(lv.tiles[idx(lv, l.x, l.y)], T.LAMP);
  // The tooltip on a shuttered stall counts its lamps.
  const tip = g.stallTip(ch.rect.x, ch.rect.y);
  assert.match(tip.text, /Shuttered until every lamp in the Chandlers’ Ward has burned again \(1 of 3 in the register\)\./);
  assert.match(g.stallTip(bw.rect.x, bw.rect.y).text, /Run by the people of Bellwater/);
  assert.match(g.stallTip(bw.rect.x, bw.rect.y).text, /Step into the doorway to trade\.$/, 'a trade stall trades');
  assert.equal(g.stallTip(lv.start.x, lv.start.y), null);
  // The Cellar Hatch does not trade: its tooltip says so.
  const h = run('stalls-rule-hatch', allChron);
  const hatch = h.level.stalls.find((e) => e.id === 'stall_cellarways');
  assert.equal(hatch.open, true);
  const ht = h.stallTip(hatch.rect.x, hatch.rect.y).text;
  assert.doesNotMatch(ht, /to trade/);
  assert.match(ht, /Step into the doorway to see what they offer\.$/);
});

test('only the Chronicle the run began with: in-run lamps change nothing; none in today’s descent, a walked road or with noStalls', () => {
  const g = run('stalls-inrun', lampsChron([3, 4]));
  g.s.lamps = { 5: true };
  assert.equal(g.townStalls().find((s) => s.id === 'stall_chandlers').open, false);
  assert.equal(run('daily-2026-12-12', allChron).level.stalls, undefined, 'today’s descent: no stalls');
  assert.equal(run('stalls-nost', allChron, { noStalls: true }).level.stalls, undefined, 'game.noStalls: none');
  const w = run('stalls-walk', allChron);
  w.s.walk = { seed: 'stalls-walk', name: 'Bram', depth: 2 };
  assert.deepEqual(w.townStalls(), [], 'a walked road: none');
});

// ---------- a new player's town ----------

test('an empty Chronicle: the town, its townsfolk and the dice are what they were before the stalls', () => {
  for (let k = 0; k < 8; k++) {
    const a = new Game(reg).newRun(`stalls-same-${k}`, 'wanderer', { chronicle: emptyChronicle() });
    const b = new Game(regBefore).newRun(`stalls-same-${k}`, 'wanderer', { chronicle: emptyChronicle() });
    assert.equal(JSON.stringify(a.level), JSON.stringify(b.level), 'the town, tile for tile, field for field');
    assert.equal(JSON.stringify(a.s.monsters), JSON.stringify(b.s.monsters), 'the same townsfolk where they were');
    assert.equal(a.rng.s, b.rng.s, 'the run’s dice where they were');
    assert.equal(JSON.stringify(a.s.town), JSON.stringify(b.s.town), 'the shops’ shelves, and no shelf kept for a stall');
    assert.ok(!('stalls' in a.level) && !('stallLamps' in a.level));
    a.enterLevel(1); a.enterLevel(0); b.enterLevel(1); b.enterLevel(0);
    assert.equal(JSON.stringify(a.s.town), JSON.stringify(b.s.town), 'and after a trip home');
    assert.equal(a.rng.s, b.rng.s);
  }
  // And generateTown with no stalls is generateTown as it was.
  const shops = reg.shops;
  assert.equal(JSON.stringify(generateTown(new Rng(7), shops, [])), JSON.stringify(generateTown(new Rng(7), regBefore.shops)));
});

test('with stalls the town differs only on the stall plots and their lamp posts, and the same dice are spent', () => {
  for (let k = 0; k < 6; k++) {
    const a = run(`stalls-diff-${k}`, allChron), b = run(`stalls-diff-${k}`, allChron, { noStalls: true });
    const cells = new Set();
    for (const pl of STALL_PLOTS.slice(0, 6)) { const { rect, lamps } = stallSpots(pl); for (let y = rect.y; y < rect.y + rect.h; y++) for (let x = rect.x; x < rect.x + rect.w; x++) cells.add(idx(a.level, x, y)); for (const l of lamps) cells.add(idx(a.level, l.x, l.y)); }
    for (let i = 0; i < a.level.tiles.length; i++) if (!cells.has(i)) assert.equal(a.level.tiles[i], b.level.tiles[i], `tile ${i} outside the stalls`);
    assert.equal(a.rng.s, b.rng.s, 'the town is made on its own stream: the run’s dice are untouched');
  }
});

test('every tile reachable and every door, stalls included, can be walked into', () => {
  for (let k = 0; k < 20; k++) {
    const g = run(`stalls-reach-${k}`, k % 2 ? allChron : lampsChron([2, 3, 6, 7, 8, 11, 12]));
    const lv = g.level, d = distanceMap(lv, lv.start.x, lv.start.y);
    for (let i = 0; i < lv.tiles.length; i++) if ([T.PAVE, T.FLOOR, T.FUNGUS].includes(lv.tiles[i])) assert.ok(d[i] >= 0, `tile ${i} cut off (stalls-reach-${k})`);
    for (const s of lv.shops) assert.ok(d[idx(lv, s.x, s.y)] > 0, `${s.id} reachable`);
    assert.ok(d[idx(lv, lv.stairs.x, lv.stairs.y)] > 0, 'the gate reachable');
    for (const s of lv.shops.filter((x) => x.stall)) assert.ok(lv.lit[idx(lv, s.x, s.y)] && lv.seen[idx(lv, s.x, s.y)], 'a stall door is lit and known');
    assert.ok(g.s.monsters.every((m) => !g.stallAt(m.x, m.y)), 'no townsperson inside a stall');
  }
});

test('restocking the town spends the same draws with stalls as without', () => {
  for (const seed of ['stalls-restock-1', 'stalls-restock-2']) {
    const a = run(seed, allChron), b = new Game(regBefore).newRun(seed, 'wanderer', { chronicle: allChron });
    for (let k = 0; k < 5; k++) { a.restockTown(); b.restockTown(); assert.equal(a.rng.s, b.rng.s, `trip ${k}`); }
    for (const s of STALLS) assert.deepEqual(a.shopStock(s.id), [], `${s.id} keeps no shelf`);
  }
});

// ---------- old saves ----------

test('fitStalls: a town kept from before gets its stalls, never on anyone, and a second call adds none', () => {
  const g = run('stalls-fit', allChron, { noStalls: true });
  assert.equal(g.level.stalls, undefined);
  g.noStalls = false;
  // A townsperson standing on the Choir stall's plot: the stall goes up on a spare plot instead.
  const m = g.s.monsters[0], nave = stallSpots(STALL_PLOTS[4]);
  m.x = nave.rect.x + 1; m.y = nave.rect.y;
  const rng = g.rng.s;
  assert.equal(g.fitStalls(g.level), 6);
  assert.equal(g.rng.s, rng, 'no dice');
  assert.equal(g.level.stalls.find((e) => e.id === 'stall_nave').plot, 6, 'on the first spare plot');
  assert.equal(g.stallAt(m.x, m.y), null, 'not on the townsperson');
  assert.equal(g.level.tiles[idx(g.level, m.x, m.y)], T.PAVE);
  assert.equal(g.fitStalls(g.level), 0, 'nothing the second time');
  // With every plot taken (here: the player on each), it waits for a later load.
  const k = run('stalls-fit-busy', allChron, { noStalls: true });
  k.noStalls = false;
  const spots = STALL_PLOTS.map((pl) => stallSpots(pl).rect);
  k.s.monsters = spots.map((r, j) => ({ ...k.s.monsters[0], id: 9000 + j, x: r.x, y: r.y }));
  assert.equal(k.fitStalls(k.level), 0, 'no room: none, and nothing stamped');
  assert.equal(k.level.stalls, undefined);
  k.s.monsters = [];
  assert.equal(k.fitStalls(k.level), 6, 'later, all');
  assert.equal(g.level.stalls.length, 6);
  assert.equal(g.level.shops.filter((s) => s.stall).length, 6);
  for (const s of g.level.shops) assert.equal(g.level.tiles[idx(g.level, s.x, s.y)], T.SHOP);
  // fitShops never puts a stall on a building plot.
  assert.equal(g.fitShops(g.level), 0);
  // A save from before the stalls, loaded: stamped on load (the constructor's fitStalls).
  const old = run('stalls-fit-2', allChron, { noStalls: true });
  const loaded = new Game(reg, JSON.parse(JSON.stringify(old)));
  assert.equal(loaded.level.stalls?.length, 6, 'stamped on load');
  assert.equal(new Game(reg, JSON.parse(JSON.stringify(loaded))).level.stalls.length, 6, 'and not again');
  // And a kept town restored on the way home.
  const deep = run('stalls-fit-3', allChron, { noStalls: true });
  deep.enterLevel(1);
  deep.noStalls = false;
  deep.enterLevel(0);
  assert.equal(deep.level.stalls?.length, 6, 'restoreLevel fits them');
});

test('save and load in town with an open stall, a pending trade and a chalk: the same game', () => {
  const g = run('stalls-save', allChron);
  g.player.gold = 400;
  give(g, 'p_haste'); give(g, 's_map'); give(g, 'mace', { ench: 1 });
  at(g, 'stall_cellarways');
  assert.ok(g.service('stall_cellarways', 'chalk'));
  at(g, 'stall_bellwater');
  assert.ok(g.service('stall_bellwater', 'trade'));
  assert.equal(g.s.pendingChoice.kind, 'stall');
  const a = JSON.stringify(g), b = save(g);
  assert.equal(JSON.stringify(b), a, 'save, load, save: identical');
  assert.deepEqual(b.stallOffers('stall_bellwater'), g.stallOffers('stall_bellwater'), 'the offer is the same on reload');
  assert.equal(b.level.tiles[idx(b.level, b.level.shops.find((s) => s.id === 'stall_nave').x, b.level.shops.find((s) => s.id === 'stall_nave').y)], T.SHOP);
});

test('fitStalls never walls in what lies in the street', () => {
  // A town kept from before the stalls, with a mace dropped on the Lock-keepers' plot (the hunt's stalls-4).
  const g = run('stalls-fit-items', allChron, { noStalls: true });
  g.noStalls = false;
  const r = stallSpots(STALL_PLOTS[2]).rect, lamp = stallSpots(STALL_PLOTS[3]).lamps[0];
  g.s.items.push({ ...g.makeItem('mace'), x: r.x + 2, y: r.y + 1 }, { ...g.makeItem('p_heal'), x: lamp.x, y: lamp.y });
  const loaded = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.equal(loaded.level.stalls.length, 6);
  for (const it of loaded.s.items) assert.equal(loaded.level.tiles[idx(loaded.level, it.x, it.y)], T.PAVE, `${it.type} still in the street`);
  assert.notEqual(loaded.level.stalls.find((e) => e.id === 'stall_bellwater').plot, 2, 'the Lock-keepers took a spare plot');
});

test('a mod stall switched off reads as a plain house with no lamp posts; switched on again, its door comes back', () => {
  // MODDING's own example, the Ferry Stall on spare plot 6 (the hunt's stalls-3 and seams-3).
  const ferry = { name: 'ferry', setup(api) { api.addShop({
    id: 'stall_ferry', stall: 'bellwater', plot: 6, name: 'The Ferry Stall', sign: 'Ferry', keeper: 'Old Peat', glyph: '~', colour: '#7a9aba',
    sells: () => false, stock: 0, trade: { kinds: ['potion', 'scroll'], same: true },
    services: [{ id: 'trade', name: 'Trade like for like', cost: (g) => g.stallTradeCost('stall_ferry'), note: (g) => g.stallTradeNote('stall_ferry'), apply: (g) => { g.offerStall('stall_ferry'); return ''; } }],
  }); } };
  const base = { monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS };
  const on = buildRegistry(base, [...mods, ferry]), off = buildRegistry(base, mods);
  const g = run('stalls-mod-off', allChron, {}, new Game(on));
  const e = g.level.stalls.find((x) => x.id === 'stall_ferry'), posts = stallSpots(STALL_PLOTS[6]).lamps;
  assert.equal(e.plot, 6);
  const tile = (h, x, y) => h.level.tiles[idx(h.level, x, y)];
  const check = (h, open, label) => {
    assert.equal(tile(h, e.x, e.y), open ? T.SHOP : T.HOUSE, `${label}: the door`);
    assert.equal(h.level.shops.some((sh) => sh.id === 'stall_ferry'), open, `${label}: the shop entry`);
    for (const l of posts) {
      assert.equal(tile(h, l.x, l.y), open ? T.LAMP : T.PAVE, `${label}: a lamp post`);
      assert.equal(h.level.stallLamps.some((q) => q.x === l.x && q.y === l.y), open, `${label}: its glow`);
    }
    assert.equal(!!h.stallTip(e.rect.x, e.rect.y), open, `${label}: the tooltip`);
  };
  check(g, true, 'on');
  const b = new Game(off, JSON.parse(JSON.stringify(g)));
  check(b, false, 'off');
  const c = new Game(on, JSON.parse(JSON.stringify(b)));
  check(c, true, 'on again');
  assert.equal(c.fitStalls(c.level), 0, 'nothing more the second time');
  c.player.x = e.x; c.player.y = e.y;
  assert.ok(c.interact() || c.s.shop === 'stall_ferry', 'its doorway works');
  // The same through a town kept below and restored on the way home.
  const d = new Game(on).newRun('stalls-mod-off', 'wanderer', { chronicle: allChron });
  d.enterLevel(1);
  const d2 = new Game(off, JSON.parse(JSON.stringify(d))); d2.enterLevel(0); check(d2, false, 'off, home again');
  d2.enterLevel(1);
  const d3 = new Game(on, JSON.parse(JSON.stringify(d2))); d3.enterLevel(0); check(d3, true, 'on, home again');
  // Saved standing in its doorway, loaded without the mod: not walled in.
  g.player.x = e.x; g.player.y = e.y;
  const w = new Game(off, JSON.parse(JSON.stringify(g)));
  assert.equal(tile(w, e.x, e.y), T.PAVE, 'the doorway someone stands in stays paving');
  assert.equal(w.stallTip(e.rect.x, e.rect.y), null);
});

test('r4fix-3 (round six): a mod stall\'s lamp post blocked when the mod comes back returns once its cell is clear', () => {
  const ferry = { name: 'ferry', setup(api) { api.addShop({
    id: 'stall_ferry', stall: 'bellwater', plot: 6, name: 'The Ferry Stall', sign: 'Ferry', keeper: 'Old Peat', glyph: '~', colour: '#7a9aba',
    sells: () => false, stock: 0, trade: { kinds: ['potion', 'scroll'], same: true },
    services: [{ id: 'trade', name: 'Trade like for like', cost: (g) => g.stallTradeCost('stall_ferry'), note: (g) => g.stallTradeNote('stall_ferry'), apply: (g) => { g.offerStall('stall_ferry'); return ''; } }],
  }); } };
  const base = { monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS };
  const on = buildRegistry(base, [...mods, ferry]), off = buildRegistry(base, mods);
  const [west, east] = stallSpots(STALL_PLOTS[6]).lamps;
  const tile = (h, l) => h.level.tiles[idx(h.level, l.x, l.y)];
  const glows = (h) => h.level.stallLamps.filter((q) => q.district === 'bellwater' && [west, east].some((l) => l.x === q.x && l.y === q.y)).length;
  // Saved standing on the east post's cell, or with a potion on the west one, while the mod is off.
  for (const [what, l] of [['you', east], ['a potion', west]]) {
    const g = run('stalls-mod-post', allChron, {}, new Game(on));
    const b = new Game(off, JSON.parse(JSON.stringify(g)));
    assert.equal(tile(b, l), T.PAVE);
    if (what === 'you') { b.player.x = l.x; b.player.y = l.y; } else b.s.items.push(b.makeItem('p_heal', { x: l.x, y: l.y }));
    const c = new Game(on, JSON.parse(JSON.stringify(b)));
    assert.equal(tile(c, l), T.PAVE, `${what}: not over what stands there`);
    assert.equal(glows(c), 1);
    // The cell clears; at the next load the post is back, with its glow, and stays.
    if (what === 'you') { c.player.x = l.x + 2; c.player.y = l.y + 1; } else c.s.items = c.s.items.filter((it) => !(it.x === l.x && it.y === l.y));
    const d = new Game(on, JSON.parse(JSON.stringify(c)));
    assert.equal(tile(d, l), T.LAMP, `${what}: the post comes back`);
    assert.equal(glows(d), 2, `${what}: both glows`);
    assert.equal(d.fitStalls(d.level), 0, 'nothing more the second time');
    const e2 = new Game(on, JSON.parse(JSON.stringify(d)));
    assert.equal(tile(e2, l), T.LAMP); assert.equal(glows(e2), 2);
  }
  // A town with nothing missing is left as it is.
  const g = run('stalls-mod-post', allChron, {}, new Game(on)), ver = g.level.version;
  assert.equal(g.fitStalls(g.level), 0);
  assert.equal(g.level.version, ver, 'no change, no new version');
});

// ---------- the chalked way ----------

test('the chalked way: priced by the deepest, once a trip, and the next new depth’s stairs are on your map', () => {
  const g = run('stalls-chalk', allChron);
  g.player.gold = 300;
  g.s.stats.deepest = 4;
  assert.equal(g.chalkCost(), CHALK.base + CHALK.perDepth * 4);
  at(g, 'stall_cellarways');
  const gold = g.player.gold;
  assert.ok(g.service('stall_cellarways', 'chalk'));
  assert.equal(g.player.gold, gold - (CHALK.base + CHALK.perDepth * 4));
  assert.equal(g.s.chalk, true);
  assert.equal(g.chalkCost(), null, 'once a trip');
  assert.equal(g.service('stall_cellarways', 'chalk'), false);
  g.enterLevel(1);
  const lv = g.level, i = idx(lv, lv.stairs.x, lv.stairs.y);
  assert.equal(lv.seen[i], 1, 'the stairs down are on your map on arrival');
  assert.equal(g.s.chalk, false, 'used up');
  assert.ok(g.s.log.some((l) => l.text === STALL_TEXT.chalkFound));
  // A revisit does not spend it; the next trip home may buy another.
  const h = run('stalls-chalk-2', allChron);
  h.enterLevel(1); h.enterLevel(2); h.enterLevel(1); h.enterLevel(0);
  assert.equal(h.chalkCost(), CHALK.base + CHALK.perDepth * 2, 'a new trip');
  h.player.gold = 300;
  at(h, 'stall_cellarways'); assert.ok(h.service('stall_cellarways', 'chalk'));
  h.enterLevel(1);
  assert.equal(h.s.chalk, true, 'a level you have seen before is no new depth');
  h.enterLevel(2);
  assert.equal(h.s.chalk, true, 'nor one kept from earlier this descent');
  h.enterLevel(3);
  assert.equal(h.s.chalk, false);
  assert.equal(h.level.seen[idx(h.level, h.level.stairs.x, h.level.stairs.y)], 1);
  // It changes no dice: the depth is the same with and without it.
  const x = run('stalls-chalk-3', allChron), y = run('stalls-chalk-3', allChron);
  x.s.chalk = true; x.enterLevel(1); y.enterLevel(1);
  assert.equal(x.rng.s, y.rng.s);
  assert.deepEqual(x.level.tiles, y.level.tiles);
});

test('the chalked way is not sold once no new depth with stairs down is left (the Warden’s hall has none)', () => {
  const g = run('stalls-chalk-end', allChron);
  g.player.gold = 1000;
  g.s.stats.deepest = 13;
  assert.equal(g.chalkCost(), CHALK.base + CHALK.perDepth * 13, 'depth 14 still has stairs down');
  for (const deepest of [14, 15]) {
    g.s.stats.deepest = deepest;
    assert.equal(g.chalkCost(), null, `not at deepest ${deepest}`);
    assert.equal(g.chalkNote(), STALL_TEXT.chalkNone);
    at(g, 'stall_cellarways');
    const gold = g.player.gold;
    assert.equal(g.service('stall_cellarways', 'chalk'), false);
    assert.equal(g.player.gold, gold, 'no gold taken');
    assert.equal(g.s.chalk, undefined);
  }
  // And the Hall truly has no stairs down.
  const h = run('stalls-chalk-hall', allChron);
  for (let d = 1; d <= 15; d++) h.enterLevel(d);
  assert.equal(h.level.stairs, null);
});

test('the chalked way keeps for the next new depth when a Codex chapter already shows the stairs', () => {
  // A finished chapter puts its district's first stairs on the map (src/echoes.js):
  // the chalk is not spent there for nothing (the hunt's stalls-2).
  const c = structuredClone(allChron);
  c.codex = {}; for (const p of chapterPages('chandlers')) c.codex[p.id] = { night: 1 };
  const g = run('stalls-chalk-codex', c);
  g.player.gold = 300;
  g.enterLevel(1); g.enterLevel(2); g.enterLevel(1); g.enterLevel(0);
  at(g, 'stall_cellarways');
  assert.ok(g.service('stall_cellarways', 'chalk'));
  const n = g.s.log.length;
  g.enterLevel(1); g.enterLevel(2); g.enterLevel(3);
  assert.equal(g.level.seen[idx(g.level, g.level.stairs.x, g.level.stairs.y)], 1, 'the Codex shows them');
  assert.equal(g.s.chalk, true, 'the chalk is kept');
  assert.ok(!g.s.log.slice(n).some((l) => l.text === STALL_TEXT.chalkFound), 'no arrow where none was needed');
  g.enterLevel(4);
  assert.equal(g.level.seen[idx(g.level, g.level.stairs.x, g.level.stairs.y)], 1, 'the next new depth gets it');
  assert.equal(g.s.chalk, false);
});

// ---------- trades ----------

test('a trade: same kind, worth within bounds, a fair fee, your plus and charge kept, once a trip, identified', () => {
  let traded = 0;
  for (let k = 0; k < 12; k++) {
    const g = run(`stalls-trade-${k}`, allChron);
    g.player.gold = 1000;
    g.s.stats.deepest = 8;
    give(g, 'p_haste'); give(g, 's_map'); give(g, 'w_slow', { charges: 2 }); give(g, 'ring_light'); give(g, 'mace', { ench: 2, affix: Object.keys(reg.affix)[0] }); give(g, 'chain');
    for (const def of STALLS.filter((s) => s.trade)) {
      const id = def.id;
      const offers = g.stallOffers(id);
      assert.ok(offers.length <= STALL_TRADE.offers);
      for (const o of offers) {
        const it = g.player.inv.find((x) => x.id === o.give), from = g.idef(it), to = reg.item[o.take];
        assert.ok(def.trade.kinds.includes(to.kind) && (!def.trade.same || to.kind === from.kind), `${id}: ${from.id} -> ${to.id} kind`);
        assert.notEqual(to.id, from.id);
        assert.ok(!to.relic && to.kind !== 'quest' && !to.clings);
        // A wand or staff for a wand or staff: both sides as they change hands (charge and all).
        const charged = (d) => d.kind === 'wand' || d.kind === 'staff';
        const v = (d) => (charged(from) && charged(d) ? g.itemValue({ type: d.id, qty: 1, ench: 0, ...g.stallExtras(it, d.id) }) : d.value);
        const worth = from.value * (from.kind === 'wand' ? 0.4 + 0.6 * Math.min(1, (it.charges || 0) / from.charges[1]) : 1);
        assert.ok(v(to) >= STALL_TRADE.lo * worth && v(to) <= STALL_TRADE.hi * worth, `${from.id} ${worth} -> ${to.id} ${v(to)}`);
        assert.ok(to.depth[0] <= g.stockDepth(), 'no deeper than the shops stock');
        assert.ok(o.fee >= STALL_TRADE.feeMin);
      }
      if (!offers.length) continue;
      at(g, id);
      const rng = g.rng.s;
      assert.ok(g.service(id, 'trade'));
      const o = g.s.pendingChoice.options[0], it = g.player.inv.find((x) => x.id === o.give), was = { ...it };
      const gold = g.player.gold;
      assert.ok(g.choose(0), `${id} trade`);
      traded++;
      assert.equal(g.player.gold, gold - o.fee, 'the fee is paid');
      assert.equal(g.rng.s, rng, 'a trade spends none of the run’s dice');
      const got = g.player.inv.filter((x) => x.type === o.take).pop();
      assert.ok(got, 'you have it');
      assert.ok(g.isKnown(got), 'identified, as shop goods are labelled');
      assert.ok(!got.veiled && !got.cursed && !got.affix, 'never untried, cursed or with an affix');
      if (['weapon', 'armour'].includes(reg.item[o.take].kind)) assert.equal(got.ench || 0, Math.max(0, was.ench || 0), 'your plus, no more');
      if (reg.item[o.take].kind === 'wand' && g.idef(was).kind === 'wand') assert.equal(got.charges, Math.floor((was.charges / g.idef(was).charges[1]) * reg.item[o.take].charges[1] + 1e-9), 'its share of charge, never more');
      assert.equal(g.stallTradeCost(id), null, 'once a trip');
      assert.ok(!g.stallTrade(id, g.player.inv[0].id, o.take), 'no second trade this trip');
      assert.equal(g.stallTradeNote(id), STALL_TEXT.tradeNote(true));
    }
    // A new trip: open again.
    g.enterLevel(1); g.enterLevel(0);
    assert.equal(g.stallUsed('stall_rootward'), false);
  }
  assert.ok(traded >= 20, `${traded} trades made`);
});

test('the Foundry: a wand is worth its charge, a spent wand is never offered a staff, and no trade hands back more charge', () => {
  // A spent wand for a staff that fills itself again, then the full staff for a full
  // wand, was a loop of wand charges bought with gold (the hunt's stalls-1).
  let staves = 0;
  for (let k = 0; k < 30; k++) {
    const g = run(`stalls-foundry-${k}`, allChron);
    g.player.gold = 1000; g.s.stats.deepest = 8;
    const spent = give(g, 'w_fire', { charges: 0 }), full = give(g, 'w_lightning', { charges: 6 });
    const def = reg.shop.stall_wickworks;
    assert.ok(!g.stallCandidates(def, spent).some((d) => d.kind === 'staff'), 'a spent wand is no match for a staff');
    if (g.stallCandidates(def, full).some((d) => d.kind === 'staff')) staves++;
    // A staff gives a wand no more charges than it held, and no larger share.
    for (const n of [0, 1, 2]) {
      const st = give(g, 'st_snuff', { charges: n });
      for (const w of reg.items.filter((d) => d.kind === 'wand')) {
        const c = g.stallExtras(st, w.id).charges;
        assert.ok(c <= n && c / w.charges[1] <= n / 2 + 1e-9, `st_snuff ${n}/2 -> ${w.id} ${c}`);
      }
      g.player.inv.splice(g.player.inv.indexOf(st), 1);
    }
    // A staff for a staff keeps its share, rounded down: a full one arrives full.
    const fullSt = give(g, 'st_snuff', { charges: g.staffMax({ type: 'st_snuff' }) });
    for (const to of ['st_wick', 'st_tide']) assert.equal(g.stallExtras(fullSt, to).charges, g.staffMax({ type: to }), `full st_snuff -> ${to}`);
    g.player.inv.splice(g.player.inv.indexOf(fullSt), 1);
    // Wand for wand or staff: never a larger share than was handed over.
    for (const c0 of [1, 2, 3]) {
      const w = { ...full, charges: c0 };
      for (const d of reg.items.filter((x) => x.kind === 'wand' || x.kind === 'staff')) {
        const max = d.kind === 'wand' ? d.charges[1] : g.staffMax({ type: d.id });
        assert.ok(g.stallExtras(w, d.id).charges / max <= c0 / 6 + 1e-9, `w_lightning ${c0}/6 -> ${d.id}`);
      }
    }
  }
  assert.ok(staves > 0, 'a charged wand can still be traded for a staff');
});

test('r4fix-1 (round six): at the Foundry a part-spent wand is offered things of about its worth, measured as they change hands', () => {
  // The wand you take arrives with the same share of charge as the one you give, so
  // it is weighed at that charge too, not at its full worth (counting the charge twice).
  const def = reg.shop.stall_wickworks;
  const asTraded = (g, it, id) => g.itemValue({ type: id, qty: 1, ench: 0, ...g.stallExtras(it, id) });
  for (let k = 0; k < 10; k++) {
    const g = run(`stalls-r4fix1-${k}`, allChron);
    g.player.gold = 1000; g.s.stats.deepest = 10;
    for (const [id, charges] of [['w_fire', 0], ['w_lightning', 2], ['w_tele', 1], ['st_rime', 2], ['st_beacon', 2]]) {
      const it = give(g, id, { charges }), v = g.itemValue(it);
      const pool = g.stallCandidates(def, it);
      assert.ok(pool.length, `${id}(${charges}) is offered something`);
      for (const d of pool) {
        const w = asTraded(g, it, d.id);
        assert.ok(w >= STALL_TRADE.lo * v - 1 && w <= STALL_TRADE.hi * v + 1, `${id}(${charges}) worth ${v} -> ${d.id} worth ${w}`);
      }
      if (id === 'w_fire') assert.deepEqual(pool.map((d) => d.id).sort(), ['w_lightning', 'w_tele'], 'a spent wand of fireballs: a spent wand of lightning or teleportation, never a staff');
      if (id === 'w_lightning') assert.ok(pool.some((d) => d.id === 'w_fire'), 'a wand of lightning at 2 of 6: a wand of fireballs at 1');
      if (id === 'st_beacon') assert.ok(pool.every((d) => d.kind === 'staff'), 'a full beacon staff: no wand worth less than half of it');
      for (const o of g.stallOffers('stall_wickworks').filter((x) => x.give === it.id)) {
        const w = asTraded(g, it, o.take);
        assert.ok(w >= STALL_TRADE.lo * v - 1, `offer ${id}(${charges}) -> ${o.take} worth ${w} of ${v}`);
      }
      g.player.inv.splice(g.player.inv.indexOf(it), 1);
    }
  }
});

test('nothing unknown, untried, cursed or in use can be handed over; no trade unless offered; fee and pack checked', () => {
  const g = run('stalls-refuse', allChron);
  const def = reg.shop.stall_rootward;
  const mace = give(g, 'mace');
  assert.equal(g.stallGives(def, mace), true);
  assert.equal(g.stallGives(def, { ...mace, veiled: true }), false, 'untried');
  assert.equal(g.stallGives(def, { ...mace, cursed: true }), false, 'cursed');
  const worn = g.player.inv.find((x) => g.isEquipped(x) && ['weapon', 'armour'].includes(g.idef(x).kind));
  assert.equal(g.stallGives(def, worn), false, 'in use');
  const pot = g.makeItem('p_haste'); g.addToInventory(pot);
  delete g.s.known.p_haste;
  assert.equal(g.stallGives(reg.shop.stall_bellwater, pot), false, 'an unknown potion: never a free identify');
  assert.equal(g.stallGives(reg.shop.stall_bellwater, { type: 'dawnstone', id: -1, qty: 1 }), false, 'never the stone');
  // A hand-made call cannot pick what was not offered.
  at(g, 'stall_rootward');
  assert.equal(g.stallTrade('stall_rootward', mace.id, 'greatsword'), false);
  // Not in the doorway: no trade.
  const offer = g.stallOffers('stall_rootward')[0];
  assert.ok(offer, 'something is offered for the mace');
  g.player.x = g.level.start.x; g.player.y = g.level.start.y;
  assert.equal(g.stallTrade('stall_rootward', offer.give, offer.take), false);
  // Too poor.
  at(g, 'stall_rootward');
  g.player.gold = 0;
  assert.equal(g.stallTradeCost('stall_rootward'), null);
  assert.equal(g.stallTrade('stall_rootward', offer.give, offer.take), false);
  assert.ok(g.player.inv.includes(mace), 'kept');
  // Too poor: the button says the lowest fee, and pressing it says you can't afford it
  // (the hunt's stalls-6: it said "you don't need that now").
  const low = Math.min(...g.stallOffers('stall_rootward').map((o) => o.fee));
  assert.equal(g.stallTradeNote('stall_rootward'), STALL_TEXT.notePoor(low));
  const svc = reg.shop.stall_rootward.services[0];
  assert.equal(svc.refuse(g), STALL_TEXT.poor(low));
  g.player.gold = 1000;
  assert.equal(g.stallTradeNote('stall_rootward'), STALL_TEXT.tradeNote(false));
  // Nothing to offer: the service is not needed, and says so.
  const h = run('stalls-refuse-2', allChron);
  assert.equal(h.stallOffers('stall_wickworks').length, 0);
  assert.equal(h.stallTradeCost('stall_wickworks'), null);
  assert.equal(h.stallTradeNote('stall_wickworks'), STALL_TEXT.noteNone);
  assert.equal(reg.shop.stall_wickworks.services[0].refuse(h), STALL_TEXT.none);
  assert.match(root('src/ui.js'), /g\.msg\(svc\.refuse\?\.\(g\) \|\|/, 'the shop sheet says the service’s own refusal');
});

test('the offer is drawn on the stall’s own stream: the same however often you look, new each trip', () => {
  const g = run('stalls-stream', allChron);
  for (const t of ['p_haste', 'p_knowing', 'p_fire', 'p_bronze', 'p_cleanse']) give(g, t);
  const rng = g.rng.s;
  const one = g.stallOffers('stall_bellwater');
  assert.deepEqual(g.stallOffers('stall_bellwater'), one);
  assert.deepEqual(save(g).stallOffers('stall_bellwater'), one, 'and after a reload');
  assert.equal(g.rng.s, rng, 'looking spends none of the run’s dice');
  const seen = new Set([JSON.stringify(one)]);
  for (let k = 1; k < 8; k++) { g.s.town.trips = k; seen.add(JSON.stringify(g.stallOffers('stall_bellwater'))); }
  assert.ok(seen.size > 1, 'another trip, another offer');
});

// ---------- the bot ----------

test('the bot: at the Lock-keepers it trades a potion it does not keep for healing, when offered', () => {
  let found = null;
  for (let k = 0; k < 60 && !found; k++) {
    const g = run(`stalls-bot-${k}`, allChron);
    g.player.gold = 200;
    give(g, 'p_haste');
    const o = g.stallOffers('stall_bellwater').find((x) => x.take === 'p_heal' && g.player.inv.find((it) => it.id === x.give)?.type === 'p_haste');
    if (o) found = g;
  }
  assert.ok(found, 'some seed offers healing for haste');
  const g = found, bot = new Bot(g, {});
  assert.ok(bot.stallGive().some((it) => it.type === 'p_haste'));
  assert.ok(bot.stallGive().every((it) => !STALL_BOT_KEEP.includes(it.type)), 'never what heals it');
  const heals = g.player.inv.find((x) => x.type === 'p_heal')?.qty || 0;
  at(g, 'stall_bellwater');
  assert.ok(bot.stallTrade('stall_bellwater'));
  assert.equal(g.player.inv.find((x) => x.type === 'p_heal').qty, heals + 1);
  assert.ok(!g.player.inv.some((x) => x.type === 'p_haste'));
  assert.equal(g.s.pendingChoice, null);
  // Its town plan goes there after selling, only when the stall stands open and it has such a potion.
  const p = run('stalls-bot-plan', allChron), pb = new Bot(p, {});
  give(p, 'p_haste');
  pb.inTown();
  assert.deepEqual(pb.plan.todo.slice(0, 2), ['salvage', 'stall_bellwater']);
  const q = run('stalls-bot-plan', allChron), qb = new Bot(q, {});
  qb.inTown();
  assert.ok(!qb.plan.todo.includes('stall_bellwater'), 'nothing to trade: it does not walk there');
  const r = run('stalls-bot-plan', allChron, { noStalls: true }), rb = new Bot(r, {});
  give(r, 'p_haste'); rb.inTown();
  assert.ok(!rb.plan.todo.includes('stall_bellwater'), 'no stall: not in the plan');
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-stalls'));
  assert.match(root('tools/sim.mjs'), /g\.noStalls = !!opts\.noStalls/);
});

// ---------- the Night card ----------

test('the Night card: a district’s last lamp opens its stall, several on one night read as one line', () => {
  const sum = { name: 'Ada', won: false, depth: 5, deepest: 5, date: 0 };
  let c = advanceChronicle(emptyChronicle(), sum, [{ t: 'lampLit', depth: 3 }, { t: 'lampLit', depth: 4 }]).chron;
  const r = advanceChronicle(c, sum, [{ t: 'lampLit', depth: 5 }, { t: 'lampLit', depth: 3 }]);
  assert.ok(r.changes.includes(STALL_TEXT.opens('The Chandlers’ Ward')), r.changes.join(' | '));
  assert.match(STALL_TEXT.opens('The Chandlers’ Ward'), /^Every lamp in the Chandlers’ Ward has burned again\./);
  assert.equal(r.changes.filter((l) => /open a stall/.test(l)).length, 1, 'once');
  c = r.chron;
  const again = advanceChronicle(c, sum, [{ t: 'lampLit', depth: 5 }]);
  assert.ok(!again.changes.some((l) => /open a stall/.test(l)), 'not when it is already open');
  const many = advanceChronicle(emptyChronicle(), sum, [2, 9, 10].map((depth) => ({ t: 'lampLit', depth }))).changes;
  const folded = foldStallLines(foldLampLines(many));
  assert.ok(folded.includes('Every lamp in the Cellarways and the Wickworks has burned again. Their people open stalls in Emberwell.'), folded.join(' | '));
  assert.equal(folded.filter((l) => /stall/.test(l)).length, 1);
  assert.match(root('src/ui-chronicle.js'), /foldStallLines\(foldLampLines\(/);
});

// ---------- teaching, drawing and docs ----------

test('teaching: What’s new, a once-only hint in town, the Emberwell help tab, the Shaft, tooltip and signs', () => {
  assert.match(WHATS_NEW_ID, /^(longgame-\d+|sweep-\d+|round-\d+)$/); // the merge with the sweep took 'sweep-1' for both
  const lamps = WHATS_NEW.find((w) => w.id === 'lamps');
  assert.match(lamps.text, /stall in Emberwell’s street/);
  const h = HINTS.find((x) => x.id === 'district-stall');
  assert.ok(h && h.text.length < 160);
  const g = run('stalls-hint', lampsChron([3]));
  assert.ok(h.when(g, { t: 'tick' }), 'in a town with a stall, shut or open');
  assert.ok(!h.when(run('stalls-hint', emptyChronicle()), { t: 'tick' }), 'not without one');
  g.enterLevel(1);
  assert.ok(!h.when(g, { t: 'tick' }), 'not below');
  const tab = HELP_TABS.find((t) => t.id === 'emberwell');
  const words = tabText(tab, {}).split(/\s+/).filter(Boolean).length;
  assert.match(tabText(tab, {}), /District stalls\./);
  assert.ok(words < 280, `${words} words`);
  assert.match(root('src/ui-chronicle.js'), /stallMark\(band, c\)/, 'the Shaft marks a district’s stall');
  assert.match(root('src/ui.js'), /g\.stallTip\?\.\(c\.x, c\.y\)/, 'the tooltip on a stall’s wall');
  assert.match(root('src/ui.js'), /\(shop \? shop\.stall : lv\.tiles\[i\] === T\.HOUSE\) && g\.stallTip/, 'and on its doorway (the hunt’s stalls-5)');
  assert.match(root('src/render.js'), /def\.sign \|\| def\.name/, 'signs use the short sign');
  assert.match(root('src/render.js'), /installStallsRender\(Renderer\)/);
});

test('docs: README, MODDING, CHANGELOG and the roadmap', () => {
  assert.match(root('MODDING.md'), /STALL_PLOTS/);
  assert.match(root('MODDING.md'), /`stall`/);
  assert.match(root('MODDING.md'), /`sign`/);
  assert.match(root('README.md'), /stall/);
  assert.match(root('CHANGELOG.md'), /## Long game III: answers \(December 2026\)[\s\S]*Emberwell brightens/);
  assert.match(root('roadmap.md'), /- \[x\] \*\*Emberwell brightens with the Relit City register\.\*\*[^\n]*\*Built:\*/);
  assert.match(root('README.md'), /src\/stalls\.js/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
