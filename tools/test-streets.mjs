#!/usr/bin/env node
// Emberwell brightens with the Relit City register (roadmap group 10, item 3):
// a district whose city lamps have all burned again opens a market stall in the
// square, run by its people, with one service that sells breadth for run gold.
// Run with: node tools/test-streets.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T } from '../src/tiles.js';
import { TOWN_PLOTS, TOWN_STALLS, STALL_SPARE, distanceMap, idx, tileAt } from '../src/mapgen.js';
import { emptyChronicle, advanceChronicle } from '../src/chronicle.js';
import { districtRelit, relitDistricts, districtLampDepths, stallFor } from '../src/streets.js';
import { STALLS, STREET, STREET_TEXT } from '../src/data/streets.js';
import { DISTRICTS } from '../src/data/districts.js';
import { LAMP_DEPTHS } from '../src/data/lamps.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { TUNING } from '../src/data/tuning.js';
import { buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import mods from '../mods/index.js';
import { veteranChronicle } from './chronicle-fixtures.mjs';
import { makeRegistry, playRun, BEHAVIOUR_FLAGS } from './sim.mjs';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const VET = veteranChronicle(reg);
// A Chronicle whose register holds the given lamp depths.
function withLamps(depths, c = emptyChronicle()) {
  const out = structuredClone(c);
  out.flags.lamps = Object.fromEntries(depths.map((d) => [d, { relit: 1, firstNight: 1, firstBy: 'Ada', lastNight: 1, byName: { Ada: 1 } }]));
  return out;
}
const ALL = (() => { const a = []; for (let d = LAMP_DEPTHS[0]; d <= LAMP_DEPTHS[1]; d++) a.push(d); return a; })();
const stalls = (g) => g.level.stalls || [];
const openIds = (g) => stalls(g).filter((s) => !s.shut).map((s) => s.id);
const at = (g, id) => { const d = g.level.shops.find((s) => s.id === id); g.player.x = d.x; g.player.y = d.y; assert.ok(g.interact()); assert.equal(g.s.shop, id); };
const svcOf = (g, id) => g.shopDef(id).services[0];
const fresh = (g) => { g.s.street ||= { trip: g.s.town?.trips || 0, used: [] }; return g.s.street; };
const vet = (seed = 'street', opts = {}) => { const g = new Game(reg).newRun(seed, 'wanderer', { chronicle: VET, ...opts }); g.player.gold = 2000; return g; };

test('streets: one stall for each district with lamps, on stalls 0-5, every service known', () => {
  const withLampsD = DISTRICTS.filter((d) => districtLampDepths(d).length);
  assert.deepEqual(STALLS.map((s) => s.district), withLampsD.map((d) => d.id));
  assert.deepEqual(districtLampDepths(DISTRICTS.find((d) => d.id === 'hall')), [], 'the Warden’s Hall has no lamps');
  assert.deepEqual(STALLS.map((s) => s.stall).sort(), [0, 1, 2, 3, 4, 5]);
  assert.equal(new Set(STALLS.map((s) => s.id)).size, STALLS.length);
  for (const s of STALLS) {
    assert.ok(['swap', 'bomb', 'charts', 'recast', 'regrind', 'graft'].includes(s.service), s.id);
    assert.ok(s.name && s.sign && s.keeper && s.people && s.greet && s.glyph && s.colour, s.id);
    assert.ok(s.sign.length <= 14, `${s.id}: a short sign`);
    assert.ok(reg.shop[s.id], `${s.id} is a shop`);
    assert.equal(reg.shop[s.id].stall, s.stall);
  }
  assert.deepEqual(STALL_SPARE, [6, 7]);
  assert.equal(TOWN_STALLS.length, 8);
  assert.equal(TOWN_PLOTS.length, 8, 'the eight building plots are unchanged');
  assert.equal(TUNING.STREET, STREET, 'on --tune');
});

test('streets: a district is relit when every one of its lamps is in the register', () => {
  assert.deepEqual(relitDistricts(emptyChronicle()), []);
  assert.deepEqual(relitDistricts(withLamps(ALL)).map((d) => d.id), STALLS.map((s) => s.district));
  assert.ok(districtRelit(withLamps([2]), 'cellarways'), 'the Cellarways have one lamp, at depth 2');
  assert.ok(!districtRelit(withLamps([3, 4]), 'chandlers'), 'depth 5 is still dark');
  assert.ok(districtRelit(withLamps([3, 4, 5]), 'chandlers'));
  assert.ok(!districtRelit(withLamps(ALL), 'hall'));
  assert.ok(!districtRelit({ flags: { lamps: 'junk' } }, 'cellarways'), 'a junk register reads as empty');
  assert.equal(relitDistricts(VET).length, 6, 'the veteran’s register is full');
});

test('streets: a new player’s square has six shuttered stalls, no doors, no posts; everything else is where it was', () => {
  const g = new Game(reg).newRun('street-new', 'wanderer');
  assert.equal(stalls(g).length, 6);
  assert.deepEqual(openIds(g), []);
  assert.ok(!g.level.shops.some((s) => s.stall != null));
  for (const st of stalls(g)) {
    const pl = TOWN_STALLS[st.stall];
    assert.equal(tileAt(g.level, pl.door.x, pl.door.y), T.HOUSE);
    assert.equal(tileAt(g.level, pl.post.x, pl.post.y), T.PAVE);
    assert.match(g.stallLook(st).title, /\(shuttered\)$/);
    assert.match(g.stallLook(st).text, /burned again/);
  }
  // The eight houses keep their plots and doors.
  for (const sh of g.level.shops) { const i = TOWN_PLOTS.findIndex((p) => p.x === sh.rect.x && p.y === sh.rect.y); assert.ok(i >= 0, sh.id); }
  assert.equal(g.level.shops.length, 8);
});

test('streets: the veteran’s square has all six open, each door and post placed, all reachable from the start', () => {
  const g = vet('street-vet');
  assert.deepEqual(openIds(g).sort(), STALLS.map((s) => s.id).sort());
  const dm = distanceMap(g.level, g.level.start.x, g.level.start.y);
  for (const sh of g.level.shops) assert.ok(dm[idx(g.level, sh.x, sh.y)] >= 0, `${sh.id} is reachable`);
  assert.ok(dm[idx(g.level, g.level.stairs.x, g.level.stairs.y)] >= 0, 'and the stairs');
  for (const st of stalls(g)) {
    const pl = TOWN_STALLS[st.stall];
    assert.equal(tileAt(g.level, pl.door.x, pl.door.y), T.SHOP);
    assert.equal(tileAt(g.level, pl.post.x, pl.post.y), T.LAMP, 'the lane’s lamp post is lit');
    assert.ok(!g.stallLook(st).title.includes('shuttered'));
  }
  // Only the relit districts: half a register, half a market.
  const h = new Game(reg).newRun('street-half', 'wanderer', { chronicle: withLamps([2, 6, 7, 8]) });
  assert.deepEqual(openIds(h).sort(), ['stall_cellar', 'stall_ferry']);
});

test('streets: never on Today’s descent, a walked road, with memories off, or with --no-streets', () => {
  assert.deepEqual(openIds(new Game(reg).newRun('daily-2026-12-14', 'wanderer', { chronicle: VET })), []);
  assert.deepEqual(openIds(new Game(reg).newRun('street-mem', 'wanderer', { chronicle: VET, memories: false })), []);
  const road = new Game(reg).newRun('road', 'wanderer', { chronicle: VET, walk: { ...VET.line[0], seed: 'road', levels: 99, x: 5, y: 5 } });
  assert.ok(road.s.walk);
  assert.deepEqual(openIds(road), []);
  assert.equal(road.stallLook(stalls(road)[0]).text, STREET_TEXT.shutOff);
  const g = new Game(reg); g.noStreets = true; g.newRun('street-off', 'wanderer', { chronicle: VET });
  assert.deepEqual(openIds(g), []);
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-streets'));
});

test('streets: the dungeon below is the same whatever the square looks like', () => {
  const a = vet('street-same'), b = new Game(reg); b.noStreets = true; b.newRun('street-same', 'wanderer', { chronicle: VET });
  a.enterLevel(1); b.enterLevel(1);
  assert.deepEqual(a.level.tiles, b.level.tiles);
  assert.deepEqual(a.s.monsters.map((m) => [m.type, m.x, m.y]), b.s.monsters.map((m) => [m.type, m.x, m.y]));
});

test('streets: the Night card says so once, the night a district’s last lamp is first relit; it opens from the next descent', () => {
  let c = withLamps([6, 7]);
  c.night = 1;
  const r = advanceChronicle(c, { won: false, depth: 9, deepest: 9, date: 0, name: 'Bo' }, [{ t: 'lampLit', depth: 8 }, { t: 'lampLit', depth: 8 }]);
  const lines = r.changes.flat().filter((l) => /Ferry Steps/.test(l));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Every lamp in Bellwater has burned again\. The Punt-folk will open The Ferry Steps/);
  c = r.chron;
  const again = advanceChronicle(c, { won: false, depth: 9, deepest: 9, date: 0, name: 'Bo' }, [{ t: 'lampLit', depth: 6 }, { t: 'lampLit', depth: 8 }]);
  assert.ok(!again.changes.flat().some((l) => /Ferry Steps/.test(l)), 'never again');
  // Relit tonight: shut tonight, open from the next descent.
  const g = new Game(reg).newRun('street-next', 'wanderer', { chronicle: withLamps([6, 7]) });
  assert.ok(!openIds(g).includes('stall_ferry'));
  assert.ok(openIds(new Game(reg).newRun('street-next', 'wanderer', { chronicle: c })).includes('stall_ferry'));
});

test('streets: swap a potion: a different one of its kind, never worth more than the cap; once a trip home', () => {
  for (let k = 0; k < 30; k++) {
    const g = vet(`street-swap-${k}`);
    g.player.inv.push(g.makeItem('p_confuse', { qty: 2 }));
    at(g, 'stall_cellar');
    const svc = svcOf(g, 'stall_cellar');
    assert.equal(svc.cost(g), 0, 'paid on choosing');
    assert.match(svc.note(g), /15 gold/);
    assert.ok(g.service('stall_cellar', svc.id));
    const c = g.s.pendingChoice;
    assert.equal(c.kind, 'street');
    const i = c.options.findIndex((o) => g.player.inv.find((x) => x.id === o.item)?.type === 'p_confuse');
    const before = g.player.gold, types = g.player.inv.map((x) => `${x.type}:${x.qty}`).join();
    assert.ok(g.choose(i));
    assert.equal(g.player.gold, before - STREET.swap);
    assert.equal(g.player.inv.find((x) => x.type === 'p_confuse').qty, 1, 'one handed over');
    const got = g.player.inv.map((x) => `${x.type}:${x.qty}`).join();
    assert.notEqual(got, types);
    const d = g.player.inv.map((x) => g.idef(x)).find((x) => x.kind === 'potion' && x.id !== 'p_confuse' && x.id !== 'p_heal');
    if (d) assert.ok(d.value <= Math.max(g.reg.item.p_confuse.value, STREET.swapCap), `${d.id} is within the cap`);
    assert.ok(g.fx.some((f) => f.t === 'street'), 'the street fx (a sound)');
    assert.equal(svc.cost(g), null, 'once a trip home');
    assert.equal(svc.note(g), STREET_TEXT.used);
    g.s.town.trips++;
    assert.equal(svc.cost(g), 0, 'served again on the next trip home');
  }
});

test('streets: a choice walked away from costs nothing; too poor costs nothing; unknown gear gets no options', () => {
  const g = vet('street-walk');
  const w = g.makeItem('axe', { ench: 2 }); g.player.inv.push(w); g.player.equip.weapon = w.id;
  at(g, 'stall_works');
  assert.ok(g.service('stall_works', 'recast'));
  const gold = g.player.gold;
  assert.ok(g.declineChoice());
  assert.equal(g.player.gold, gold);
  assert.equal(svcOf(g, 'stall_works').cost(g), 0, 'still open');
  g.player.gold = STREET.recast - 1;
  assert.equal(svcOf(g, 'stall_works').cost(g), null);
  g.player.gold = 999;
  w.veiled = true;
  assert.deepEqual(g.recastOptions(), [], 'untried: no options');
  delete w.veiled;
  const r = g.makeItem('ring_light'); g.player.inv.push(r);
  g.s.known.ring_light = false;
  if (!g.isKnown(r)) assert.deepEqual(g.graftOptions(), [], 'an unknown ring: no options (they would name it)');
});

test('streets: recast, regrind and graft change the kind in place: same item, same plus and gift, same hand', () => {
  const g = vet('street-side');
  const w = g.makeItem('axe', { ench: 2, affix: 'keen' }); g.player.inv.push(w); g.player.equip.weapon = w.id;
  at(g, 'stall_works');
  assert.ok(g.service('stall_works', 'recast'));
  const opts = g.s.pendingChoice.options;
  assert.ok(opts.length >= 2);
  const v = reg.item.axe.value;
  for (const o of opts) {
    const d = reg.item[o.to];
    assert.equal(d.kind, 'weapon'); assert.ok(!d.launcher && !d.relic);
    assert.ok(d.value >= v * STREET.band[0] && d.value <= v * STREET.band[1], `${o.to} within the band`);
  }
  assert.ok(g.choose(0));
  assert.equal(w.type, opts[0].to);
  assert.equal(w.ench, 2); assert.equal(w.affix, 'keen');
  assert.equal(g.player.equip.weapon, w.id, 'still in hand');
  // A lens and a ring.
  const g2 = vet('street-side-2');
  const l = g2.makeItem('lens_amber'); g2.player.inv.push(l);
  const r = g2.makeItem('ring_light', { ench: 1 }); g2.player.inv.push(r); g2.identify('ring_light');
  at(g2, 'stall_choir');
  assert.ok(g2.service('stall_choir', 'regrind'));
  assert.ok(g2.s.pendingChoice.options.every((o) => reg.item[o.to].kind === 'lens'));
  assert.ok(g2.choose(0));
  assert.notEqual(l.type, 'lens_amber');
  assert.equal(reg.item[l.type].kind, 'lens');
  g2.leaveShop();
  at(g2, 'stall_root');
  assert.ok(g2.service('stall_root', 'graft'));
  assert.ok(g2.s.pendingChoice.options.every((o) => reg.item[o.to].kind === 'ring' && !reg.item[o.to].clings));
  assert.ok(g2.choose(0));
  assert.notEqual(r.type, 'ring_light'); assert.equal(r.ench, 1);
});

test('streets: tallow bombs from oil, and canal charts until you next come home', () => {
  const g = vet('street-bomb');
  g.player.inv = g.player.inv.filter((x) => x.type !== 'oil');
  at(g, 'stall_chandler');
  assert.equal(svcOf(g, 'stall_chandler').cost(g), null, 'no oil, no bomb');
  g.player.inv.push(g.makeItem('oil', { qty: 3 }));
  assert.equal(svcOf(g, 'stall_chandler').cost(g), STREET.bomb);
  const gold = g.player.gold;
  assert.ok(g.service('stall_chandler', 'bomb'));
  assert.equal(g.player.gold, gold - STREET.bomb);
  assert.equal(g.oilFlasks(), 3 - STREET.bombOil);
  assert.equal(g.player.inv.find((x) => x.type === 'tallowbomb')?.qty, 1);
  g.leaveShop();
  at(g, 'stall_ferry');
  assert.ok(g.service('stall_ferry', 'charts'));
  assert.ok(g.s.street.charts);
  g.leaveShop();
  g.enterLevel(6, { arrive: 'down' });
  const lv = g.level, water = [];
  for (let i = 0; i < lv.tiles.length; i++) if ([T.CANAL, T.BRIDGE, T.QUAY, T.WATER].includes(lv.tiles[i])) water.push(i);
  assert.ok(water.length > 0, 'Bellwater has water');
  assert.ok(water.every((i) => lv.seen[i]), 'all of it charted');
  g.enterLevel(0, { arrive: 'up' });
  assert.equal(g.s.street.charts, false, 'home again: the charts are spent');
  g.enterLevel(7, { arrive: 'down' });
  const lv7 = g.level;
  assert.ok(!lv7.tiles.every((t, i) => !(t === T.CANAL) || lv7.seen[i]) || !lv7.tiles.includes(T.CANAL), 'not on the next trip down');
});

test('streets: the square’s line once a descent on coming home; the hint, in town with a stall open', () => {
  const g = vet('street-line');
  assert.ok(!g.s.log.some((l) => /market lanes/.test(l.text)), 'not as the descent begins');
  g.enterLevel(1); g.enterLevel(0, { arrive: 'up' });
  assert.equal(g.s.log.filter((l) => /market lanes/.test(l.text)).length, 1);
  g.enterLevel(1); g.enterLevel(0, { arrive: 'up' });
  assert.equal(g.s.log.filter((l) => /market lanes/.test(l.text)).length, 1, 'once');
  const h = HINTS.find((x) => x.id === 'street-stall');
  assert.equal(h.when(g, { t: 'tick' }), true);
  assert.equal(h.when(new Game(reg).newRun('street-h', 'wanderer'), { t: 'tick' }), false, 'all shuttered');
  assert.ok(h.text.length < 200);
});

test('streets: the stalls and their state survive save and load (SAVE_VERSION 15)', () => {
  assert.equal(SAVE_VERSION, 15);
  const g = vet('street-save');
  at(g, 'stall_ferry'); assert.ok(g.service('stall_ferry', 'charts'));
  g.leaveShop();
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(h.level.stalls, g.level.stalls);
  assert.deepEqual(h.s.street, g.s.street);
  assert.equal(svcOf(h, 'stall_ferry').cost(h), null);
  // Kept below: the town in s.levels[0].
  h.enterLevel(1);
  const k = new Game(reg, JSON.parse(JSON.stringify(h.toJSON())));
  k.enterLevel(0, { arrive: 'up' });
  assert.deepEqual(k.level.stalls, g.level.stalls);
  assert.ok(k.level.shops.some((s) => s.id === 'stall_root'));
  assert.equal(k.fitShops(k.level), 0, 'nothing to fit');
});

test('streets: a mod’s shop can ask for a spare stall, and the Archive yields plot 7 to a ninth plot shop and takes one', () => {
  const tent = { name: 'tent', setup(api) {
    api.addShop({ id: 'tent', name: 'The Fortune Tent', sign: 'Fortunes', keeper: 'Madame Oss', glyph: '?', colour: '#c9f', greet: 'Hush.', stock: 0, stall: 7, opens: (g) => g.s.seed !== 'shut' });
    api.addShop({ id: 'tinker', name: 'The Tinker', keeper: 'Bram', glyph: '&', colour: '#9cf', greet: 'Clink.', stock: 0 });
  } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [...mods, tent]);
  const g = new Game(r2).newRun('open');
  const t = g.level.shops.find((s) => s.id === 'tent');
  assert.deepEqual([t.x, t.y], [TOWN_STALLS[7].door.x, TOWN_STALLS[7].door.y]);
  assert.ok(g.level.shops.some((s) => s.id === 'tinker' && s.stall == null), 'the tinker takes plot 7');
  const a = g.level.shops.find((s) => s.id === 'archive');
  assert.equal(a.stall, 6, 'and the Archive the other spare stall');
  const shut = new Game(r2).newRun('shut');
  assert.ok(!shut.level.shops.some((s) => s.id === 'tent'));
  assert.ok(shut.level.stalls.find((s) => s.id === 'tent').shut);
});

test('streets: reworks never climb: the band is from the worth as found, and never into deeper gear', () => {
  const g = vet('street-ratchet');
  const w = g.makeItem('shortsword', { ench: 1 }); g.player.inv.push(w); g.player.equip.weapon = w.id;
  g.identify('shortsword');
  g.s.stats.deepest = 15; // so only the band holds it back
  const base = reg.item.shortsword.value, [lo, hi] = STREET.band;
  // Rework it many times, taking the dearest option every time, a trip home each.
  for (let k = 0; k < 8; k++) {
    g.s.town.trips = (g.s.town.trips || 0) + 1;
    at(g, 'stall_works');
    if (!g.service('stall_works', 'recast')) { g.leaveShop(); break; }
    const opts = g.s.pendingChoice.options;
    for (const o of opts) assert.ok(reg.item[o.to].value <= base * hi && reg.item[o.to].value >= base * lo, `${o.to} within the band of a short sword`);
    let best = 0; opts.forEach((o, i) => { if (reg.item[o.to].value > reg.item[opts[best].to].value) best = i; });
    assert.ok(g.choose(best));
    assert.equal(w.found, base, 'the worth as found is kept on the item');
    g.leaveShop();
  }
  assert.ok(reg.item[w.type].value <= base * hi, `${w.type} is no dearer than the band allows`);
  // Nothing found only deeper than both the piece and the deepest depth reached.
  const g2 = vet('street-deep');
  const h = g2.makeItem('cleaver'); g2.player.inv.push(h); g2.player.equip.weapon = h.id; g2.identify('cleaver');
  g2.s.stats.deepest = 1;
  for (const x of g2.sidegrades(h)) assert.ok((x.depth?.[0] ?? 1) <= reg.item.cleaver.depth[0], `${x.id} not deeper than a cleaver`);
  assert.ok(!g2.sidegrades(h).some((x) => x.id === 'greatsword'), 'no greatsword at the top of the dungeon');
  g2.s.stats.deepest = 9;
  assert.ok(g2.sidegrades(h).some((x) => x.id === 'greatsword'), 'once you have been as deep, it may be');
});

test('streets: never a relic, a ring that clings, or a cursed piece you wear; swap never gives the scroll of calling; charts only on a first arrival', () => {
  const g = vet('street-never');
  const relic = g.makeItem('r_blade'); g.player.inv.push(relic); g.identify('r_blade');
  assert.deepEqual(g.sidegrades(relic), [], 'a relic');
  const oath = g.makeItem('ring_oath'); g.player.inv.push(oath); g.identify('ring_oath');
  assert.deepEqual(g.sidegrades(oath), [], 'a ring that clings');
  const w = g.makeItem('axe'); g.player.inv.push(w); g.player.equip.weapon = w.id; g.identify('axe');
  assert.ok(g.sidegrades(w).length > 0);
  w.cursed = true;
  assert.ok(g.isStuck(w));
  assert.deepEqual(g.sidegrades(w), [], 'a cursed piece you wear');
  for (const sc of reg.items.filter((x) => x.kind === 'scroll' && x.id !== 's_summon')) {
    const it = g.makeItem(sc.id);
    assert.ok(!g.swapPool(it).some((x) => x.id === 's_summon'), `${sc.id} never swaps for the scroll of calling`);
  }
  // Charts: a depth you come back to is not charted again.
  g.enterLevel(6, { arrive: 'down' });
  fresh(g).charts = true;
  g.level.seen.fill(0);
  g.streetLevelStart({ revisit: true });
  assert.ok(g.level.seen.every((v) => !v), 'a revisit is not charted');
  g.streetLevelStart({});
  assert.ok(g.level.seen.some((v) => v), 'a first arrival is');
});

test('streets: a greyed-out service says why; a stall’s shelf does not say sold out', () => {
  const g = vet('street-why');
  const d = g.player.inv.find((x) => g.idef(x)?.kind === 'weapon');
  for (const x of g.player.inv.filter((y) => g.idef(y)?.kind === 'weapon')) g.player.inv.splice(g.player.inv.indexOf(x), 1);
  const dag = g.makeItem('dagger'); g.player.inv.push(dag); g.player.equip.weapon = dag.id; g.identify('dagger');
  assert.deepEqual(g.sidegrades(dag), [], 'nothing near a dagger’s worth');
  at(g, 'stall_works');
  assert.equal(svcOf(g, 'stall_works').cost(g), null);
  assert.equal(g.streetNote('recast', 'stall_works'), STREET_TEXT.nothing.recast);
  g.leaveShop();
  const w = g.makeItem('axe'); g.player.inv.push(w); g.player.equip.weapon = w.id; g.identify('axe');
  g.player.gold = 5;
  at(g, 'stall_works');
  assert.match(g.streetNote('recast', 'stall_works'), new RegExp(`${STREET.recast} gold: ${STREET_TEXT.short}`));
  g.player.gold = 999;
  assert.equal(g.streetNote('recast', 'stall_works'), `${STREET.recast} gold`);
  assert.ok(d || true);
  for (const k of ['swap', 'recast', 'regrind', 'graft']) assert.ok(STREET_TEXT.nothing[k], k);
  const ui = root('src/ui.js');
  assert.match(ui, /shop\?\.stall != null && !shop\.stock/, 'the stall sheet has its own empty-shelf line');
});

test('streets: a mod stall that does not exist or is taken goes to a spare stall, with a warning; a stall shop never gets a building door on load', () => {
  const mk = (stall, id) => ({ name: id, setup(api) { api.addShop({ id, name: `The ${id}`, keeper: 'Oss', glyph: '?', colour: '#c9f', greet: 'Hush.', stock: 0, stall }); } });
  const warn = console.warn, said = [];
  console.warn = (m) => said.push(String(m));
  try {
    const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [...mods, mk(9, 'modA'), mk(0, 'modB')]);
    const g = new Game(r2).newRun('mod-stall');
    const a = g.level.stalls.find((s) => s.id === 'modA'), b = g.level.stalls.find((s) => s.id === 'modB');
    assert.ok(a && STALL_SPARE.includes(a.stall), 'stall 9 does not exist: a spare stall');
    assert.ok(b && STALL_SPARE.includes(b.stall), 'stall 0 is the Cask Hatch’s: a spare stall');
    assert.equal(g.level.stalls.find((s) => s.stall === 0).id, 'stall_cellar');
    assert.ok(said.some((m) => m.includes("'modA'")) && said.some((m) => m.includes("'modB'")), 'the author is told');
  } finally { console.warn = warn; }
  // Loading a town built before a stall shop existed never gives it a plot's door.
  const g = new Game(reg).newRun('fit-stall', 'wanderer');
  const before = g.level.shops.length;
  g.fitShops(g.level);
  assert.ok(!g.level.shops.some((s) => s.id.startsWith('stall_')), 'a shuttered district stall gets no door');
  assert.equal(g.level.shops.length, before);
});

test('streets: --no-streets builds no district stalls, so the square is as it was before them', () => {
  const g = new Game(reg); g.noStreets = true; g.newRun('street-none', 'wanderer', { chronicle: VET });
  assert.deepEqual(g.level.stalls, []);
  for (const st of TOWN_STALLS.slice(0, 6)) assert.notEqual(tileAt(g.level, st.x, st.y), T.HOUSE, 'paving where a stall would be');
});

test('streets: the sound, Help, What’s new, MODDING, CHANGELOG, roadmap; a whole veteran bot run finishes', () => {
  assert.equal(FX_SOUNDS.street, 'street');
  assert.ok(SOUNDS.street);
  assert.ok(HELP_TABS.some((t) => /its stall opens in the square/.test(tabText(t, { keymap: {} }))));
  assert.match(WHATS_NEW.find((b) => b.id === 'lamps').text, /open a stall in Emberwell/);
  assert.match(WHATS_NEW_ID, /^citycalls-\d+$/);
  assert.ok(!['citycalls-1', 'citycalls-2'].includes(WHATS_NEW_ID));
  const mod = root('MODDING.md');
  for (const w of ['TOWN_STALLS', 'stall:', 'opens(game)', 'STREET', 'districtRelit', 'stallOpen', "'street'", 'sign']) assert.ok(mod.includes(w), `MODDING mentions ${w}`);
  assert.match(root('CHANGELOG.md'), /Emberwell brightens/);
  assert.equal(stallFor('bellwater').id, 'stall_ferry');
  const r = playRun(reg, 'street-play', { chronicle: VET, calling: 'wanderer' });
  assert.ok(!r.stuck && !r.error, r.stuck?.reason || r.error?.message);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
