#!/usr/bin/env node
// Tests for the bot's lenses and launchers (roadmap.md, Variety sweep, "After the
// sweep", item 2; decision b): the lens each calling's bot buys and fits, the
// Lance and Flash it throws through them, the launcher it keeps, draws, shoots
// (glass-tipped arrows at dangerous things) and puts away, the ammunition it
// keeps and buys, the --old-lens and --no-ranged flags, and the census lines.
// Run with: node tools/test-botkit.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, INV_MAX } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { makeRegistry, Bot, BEHAVIOUR_FLAGS, LENS_BY_CALLING, BOW_LENS, BOT_LENS, LENS_BOT_SPARE, SHOT_MIN, AMMO_BUY, SWIM_ASK, BOT_SCROLLS, playRun } from './sim.mjs';
import { attachCensus, censusReport, LENS_EFFECT, VARIETY_ITEMS } from './census.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.player.inv.push(it); return it; };

// A dark open hall on `depth`, the player at (22, 19), Open, plenty of oil (as in tools/test-lenses.mjs).
function arena(seed = 'botkit', depth = 6, calling) {
  const g = new Game(reg).newRun(seed, calling);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lamp = null; lv.darkZones = []; lv.canals = null;
  lv.lit.fill(0); lv.seen.fill(1);
  if (lv.surf) lv.surf.fill(0);
  g.player.x = 22; g.player.y = 19; g.player.oil = 1000;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const put = (g, type, x, y) => { const m = g.spawn(type, x, y, { asleep: false }); m.energy = 0; g.afterMove(); return m; };
const wear = (g, type) => { const it = give(g, type); g.player.equip[g.idef(it).kind === 'lens' ? 'lens' : 'weapon'] = it.id; g.lightDirty(); g.afterMove(); return it; };
const inShop = (g, id) => { const d = g.level.shops.find((x) => x.id === id); g.player.x = d.x; g.player.y = d.y; g.s.shop = id; };

test('the lens each bot wants: its calling’s, the lighthouse with a long bow, --old-lens, --bot-lens, --no-lens', () => {
  assert.deepEqual(Object.keys(LENS_BY_CALLING).sort(), reg.callings.map((c) => c.id).sort(), 'every calling has one');
  for (const id of Object.values(LENS_BY_CALLING)) assert.equal(reg.item[id]?.kind, 'lens', id);
  // Every lens of the sweep is wanted by some bot.
  for (const id of VARIETY_ITEMS.lens) assert.ok(Object.values(LENS_BY_CALLING).includes(id) || id === BOW_LENS, id);
  for (const c of reg.callings) {
    const g = new Game(reg).newRun(`want-${c.id}`, c.id);
    assert.equal(new Bot(g).wantedLens(), LENS_BY_CALLING[c.id], c.id);
    assert.equal(new Bot(g, { oldLens: true }).wantedLens(), BOT_LENS);
    assert.equal(new Bot(g, { noLens: true }).wantedLens(), null);
    assert.equal(new Bot(g, { botLens: 'lens_pale' }).wantedLens(), 'lens_pale');
  }
  const g = new Game(reg).newRun('want-bow', 'sellsword');
  give(g, 'spirebow');
  assert.equal(new Bot(g).wantedLens(), BOW_LENS, 'a long bow kept: the lighthouse lens');
  assert.equal(new Bot(g, { noRanged: true }).wantedLens(), LENS_BY_CALLING.sellsword, 'no bow kept with --no-ranged');
  assert.ok(BEHAVIOUR_FLAGS.includes('--old-lens') && BEHAVIOUR_FLAGS.includes('--no-ranged'));
});

test('the bot buys and fits its lens on a rich trip home, and sells back the one it no longer wants', () => {
  const g = new Game(reg).newRun('buy-cinder', 'sellsword');
  const old = give(g, 'lens_verdant'); g.player.equip.lens = old.id;
  const price = reg.item.lens_cinder.value;
  g.player.gold = price + 80 + LENS_BOT_SPARE;
  inShop(g, 'alchemist');
  const bot = new Bot(g);
  assert.equal(bot.wantLens(), true);
  bot.trade('alchemist');
  assert.equal(g.equipped('lens')?.type, 'lens_cinder');
  assert.ok(!g.player.inv.some((it) => it.type === 'lens_verdant'), 'the verdant lens sold back');
  assert.equal(bot.wantLens(), false, 'once');
  const poor = new Game(reg).newRun('buy-poor', 'sellsword');
  poor.player.gold = price + 80 + LENS_BOT_SPARE - 1;
  assert.equal(new Bot(poor).wantLens(), false);
});

test('burning-glass: the bot lances the worst thing 2+ tiles off and sets it alight; not without the lens or with --old-lens', () => {
  for (const [opts, lens, want] of [[{}, 'lens_burning', true], [{ oldLens: true }, 'lens_burning', false], [{}, null, false]]) {
    const g = arena('lance-burn', 6, 'sapper');
    g.player.inv = g.player.inv.filter((it) => it.type !== 'oil'); // else it throws a flask first
    if (lens) wear(g, lens);
    const ogre = put(g, 'ogre', 27, 19);
    const bot = new Bot(g, opts);
    const oil = g.player.oil;
    bot.fight(g.dangers());
    assert.equal(!!bot.notes.lanced, want, JSON.stringify(opts) + lens);
    if (want) { assert.ok(ogre.status.burning > 0, 'alight'); assert.ok(g.player.oil < oil); }
  }
});

test('bullseye lens: the bot lances a dangerous thing to mark it, and not one already marked', () => {
  const g = arena('lance-mark', 6, 'lamplighter');
  g.player.inv = g.player.inv.filter((it) => it.type !== 'oil');
  wear(g, 'lens_bullseye');
  const ogre = put(g, 'ogre', 27, 19);
  const bot = new Bot(g);
  bot.fight(g.dangers());
  assert.equal(bot.notes.lanced, 1);
  assert.ok(ogre.status.marked > 12, 'marked longer than a plain lance');
  assert.equal(bot.lanceAt([{ m: ogre, d: 5 }]), false, 'not twice');
});

test('cinder lens: the bot flashes at two things beside it, and the flash scorches them; smoked: dazes them longer', () => {
  for (const lens of ['lens_cinder', 'lens_smoked']) {
    const g = arena(`flash-${lens}`, 6);
    wear(g, lens);
    const a = put(g, 'goblin', 23, 19), b = put(g, 'goblin', 22, 20);
    a.hp = b.hp = 40; a.maxHp = b.maxHp = 40;
    const bot = new Bot(g);
    assert.equal(bot.flashPack(g.dangers()), true, lens);
    assert.equal(bot.notes[lens === 'lens_cinder' ? 'flashScorch' : 'flashDaze'], 1);
    if (lens === 'lens_cinder') assert.ok(a.hp < 40 && b.hp < 40, 'scorched');
    else assert.ok(a.status.dazzled > 4, 'reeling longer');
    // The default bot without such a lens does not flash at goblins.
    const h = arena(`flash-none-${lens}`, 6);
    put(h, 'goblin', 23, 19); put(h, 'goblin', 22, 20);
    assert.equal(new Bot(h).flashPack(h.dangers()), false);
  }
});

test('launchers: the bot keeps the best one worth a shot, draws it at a far threat, shoots glass at a dangerous one, takes its hand weapon back', () => {
  const g = arena('shoot', 9, 'sellsword');
  const sword = g.equipped('weapon');
  give(g, 'sling'); const bow = give(g, 'spirebow');
  give(g, 'arrows', { qty: 12 }); const glass = give(g, 'glass_arrows', { qty: 4 });
  const bot = new Bot(g);
  assert.ok(bot.shotScore(reg.item.sling ? g.makeItem('sling') : null) < SHOT_MIN, 'a sling is not worth it');
  assert.equal(bot.keptLauncher(), bow);
  const ogre = put(g, 'ogre', 27, 19);
  assert.equal(g.dangers().length, 1, 'in sight');
  bot.fight(g.dangers());
  assert.equal(g.equipped('weapon'), bow, 'drawn');
  assert.equal(bot.notes.drew, 1);
  const before = glass.qty;
  bot.fight(g.dangers());
  assert.equal(bot.notes.shots, 1);
  assert.equal(glass.qty, before - 1, 'a glass-tipped arrow at the ogre');
  // Something beside us: the sword again.
  ogre.x = 23; ogre.y = 19; g.afterMove();
  bot.fight(g.dangers());
  assert.equal(g.equipped('weapon'), sword, 'hand weapon back');
  // Not drawn for a weak thing close by, nor with --no-ranged.
  const h = arena('shoot-no', 9, 'sellsword');
  give(h, 'spirebow'); give(h, 'arrows', { qty: 12 });
  put(h, 'ogre', 27, 19);
  const off = new Bot(h, { noRanged: true });
  assert.equal(off.keptLauncher(), null);
  off.fight(h.dangers());
  assert.notEqual(h.idef(h.equipped('weapon')).launcher, 'arrow');
});

test('housekeeping keeps the launcher and what it shoots, drops other ammunition; --no-ranged drops all ammunition', () => {
  for (const noRanged of [false, true]) {
    const g = arena('keep', 4, 'sellsword');
    const bow = give(g, 'latchling'); const bolts = give(g, 'bolts', { qty: 8 }); const arrows = give(g, 'arrows', { qty: 8 });
    const bot = new Bot(g, { noRanged });
    for (let i = 0; i < 6; i++) bot.housekeeping();
    const inv = g.player.inv;
    assert.equal(inv.includes(arrows), false, 'arrows dropped');
    assert.equal(inv.includes(bolts), !noRanged, `bolts kept: ${!noRanged}`);
    if (!noRanged) assert.ok(inv.includes(bow), 'latch kept'); // (--no-ranged may still carry it home to sell)
    assert.notEqual(g.equipped('weapon'), bow, 'not wielded out of a fight');
  }
});

test('the bot scroll pass: a known scroll of mapping is read only on a level not yet mapped (B1) whose stairs down are unseen, from BOT_SCROLLS.mapDeep down or short of oil; never in Emberwell or twice on a depth; --old-scrolls: once on each new level (bot-3)', () => {
  const fresh = (opts) => { const g = new Game(reg).newRun('map-once', 'archivist'); g.player.inv.find((it) => it.type === 's_map').qty = 4; return [g, new Bot(g, opts)]; };
  const qty = (g) => g.player.inv.find((it) => it.type === 's_map')?.qty || 0;
  const go = (g, bot, depth, prep) => {
    if (g.s.depth !== depth) g.enterLevel(depth, { arrive: 'recall' });
    g.s.monsters = g.s.monsters.filter(() => depth === 0); // nothing to fight
    prep?.(g);
    bot.arrived(); // as step() does, every decision
  };
  const at = (g, bot, depth, prep) => { go(g, bot, depth, prep); for (let i = 0; i < 4; i++) bot.housekeeping(); return [qty(g), bot.notes.mapsRead]; };
  { // --old-scrolls: the rule before the pass (the sweep's B1)
    const [g, bot] = fresh({ oldScrolls: true });
    assert.ok(g.isKnown(g.player.inv.find((it) => it.type === 's_map')), 'the Archivist knows its scroll');
    assert.deepEqual(at(g, bot, 0), [4, 0], 'not in Emberwell, where it shows nothing');
    assert.deepEqual(at(g, bot, 2), [3, 1], 'read on a new level');
    assert.deepEqual(at(g, bot, 3), [2, 2], 'and on the next');
    assert.deepEqual(at(g, bot, 0), [2, 2], 'not on the trip home');
    assert.deepEqual(at(g, bot, 3), [2, 2], 'nor back on a level it has mapped (levels are kept)');
    assert.equal(bot.notes.map_arrive, undefined, 'the old rule keeps its old notes');
  }
  const D = BOT_SCROLLS.mapDeep, [g, bot] = fresh();
  const why = (depth, prep) => { go(g, bot, depth, prep); return bot.mapWhy(g.player.inv.find((it) => it.type === 's_map')); };
  const stairs = (gg, seen) => { const lv = gg.level; lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)] = seen ? 1 : 0; };
  const unseen = (gg) => stairs(gg, false);
  const short = (gg) => { gg.player.inv = gg.player.inv.filter((it) => it.type !== 'oil'); gg.player.oil = BOT_SCROLLS.mapOil - 50; };
  assert.deepEqual(at(g, bot, 0), [4, 0], 'not in Emberwell');
  assert.equal(why(1, unseen), null, 'kept on depth 1, stairs unseen but oil to spare');
  assert.equal(why(D - 1, unseen), null, 'kept above mapDeep');
  assert.equal(why(4, (gg) => { short(gg); stairs(gg, true); }), null, 'short of oil, but the stairs down are seen');
  assert.equal(why(5, (gg) => { short(gg); stairs(gg, false); }), 'oil', 'short of oil, the stairs down unseen');
  g.s.recall = 20; assert.equal(bot.mapWhy(g.player.inv.find((it) => it.type === 's_map')), null, 'not while recall hums'); g.s.recall = 0;
  bot.grindTrip = { phase: 'supply' }; assert.equal(bot.mapWhy(g.player.inv.find((it) => it.type === 's_map')), null, 'not on a --grind trip (it fetches oil its own way)'); bot.grindTrip = null;
  { // About to read recall home (wantHome: no healing, no flasks, under 500 oil): no 'oil' read.
    const [h, hb] = fresh();
    const low = (gg) => { gg.player.inv = gg.player.inv.filter((it) => !['oil', 'p_heal'].includes(it.type)); gg.player.oil = 450; unseen(gg); };
    go(h, hb, 6, low);
    assert.equal(hb.mapWhy(h.player.inv.find((it) => it.type === 's_map')), 'oil', 'short of oil, no recall: read');
    give(h, 's_recall'); h.identify('s_recall');
    assert.ok(hb.wantHome());
    assert.equal(hb.mapWhy(h.player.inv.find((it) => it.type === 's_map')), null, 'not when about to read recall home');
  }
  for (let i = 0; i < 4; i++) bot.housekeeping();
  assert.deepEqual([qty(g), bot.notes.mapsRead, bot.notes.map_oil], [3, 1, 1], 'read once, for oil');
  g.player.oil = 1000;
  assert.deepEqual(at(g, bot, D, unseen), [2, 2], 'read on mapDeep');
  assert.equal(bot.notes.map_deep, 1);
  assert.deepEqual(at(g, bot, 0), [2, 2], 'not on the trip home');
  assert.deepEqual(at(g, bot, D, unseen), [2, 2], 'nor back on it (mapped, B1)');
  assert.deepEqual(at(g, bot, D + 1, (gg) => stairs(gg, true)), [2, 2], 'nor on a deep level whose stairs down it has seen (a trip back up)');
  assert.deepEqual(at(g, bot, D + 2, unseen), [1, 3], 'a new deep level');
  assert.deepEqual(at(g, bot, 15), [1, 3], 'never on the Warden’s depth');
  assert.deepEqual(at(g, bot, D + 1, unseen), [0, 4], 'a deep level left unfinished and not mapped (back by recall): read');
  // BOT_SCROLLS.mapFound: a map picked up on a level is read there; the ones carried in wait.
  const was = BOT_SCROLLS.mapFound; BOT_SCROLLS.mapFound = 1;
  try {
    const [h, hb] = fresh();
    assert.deepEqual(at(h, hb, 3, unseen), [4, 0], 'mapFound: the four carried in are kept');
    h.player.inv.find((it) => it.type === 's_map').qty = 5;
    for (let i = 0; i < 4; i++) hb.housekeeping();
    assert.deepEqual([qty(h), hb.notes.map_found], [4, 1], 'mapFound: the one found here is read');
  } finally { BOT_SCROLLS.mapFound = was; }
  // step() counts the maps carried onto each depth.
  const k = new Game(reg).newRun('map-visit', 'archivist'), kb = new Bot(k);
  k.enterLevel(7); kb.step();
  assert.deepEqual([kb.mapsAt, kb.mapsIn], [7, 1], 'step() counts the maps carried in');
  assert.ok(BEHAVIOUR_FLAGS.includes('--old-scrolls'));
});

test('the bot scroll pass: with BOT_SCROLLS.dead=1 (off by default), naming before a potion is drunk to learn it, binding and kindling in a big fight, radiance when safe below; --old-scrolls carries all four', () => {
  const has = (g, type) => g.player.inv.some((it) => it.type === type);
  // Off by default (with it the headline left the band): the default bot keeps them.
  assert.equal(BOT_SCROLLS.dead, 0);
  const d0 = arena('radiance', 6, 'archivist');
  give(d0, 's_radiance');
  const b0 = new Bot(d0);
  for (let i = 0; i < 8; i++) b0.housekeeping();
  assert.ok(has(d0, 's_radiance'), 'radiance kept by the default bot');
  const was = BOT_SCROLLS.dead; BOT_SCROLLS.dead = 1;
  try {
  for (const old of [false, true]) {
    // Naming: two unknown potions and a potion of healing; the old bot drinks one to learn it.
    const g = arena('naming', 6, 'archivist');
    give(g, 's_naming'); const a = give(g, 'p_sleep'); give(g, 'p_haste');
    const bot = new Bot(g, { oldScrolls: old });
    for (let i = 0; i < 6 && has(g, 's_naming') && g.player.inv.includes(a); i++) bot.housekeeping();
    assert.equal(has(g, 's_naming'), old, `naming kept: ${old}`);
    if (!old) assert.ok(g.isKnown(a) && g.player.inv.includes(a), 'named, not drunk');
    // Binding: three goblins coming (a big fight).
    const f = arena('binding', 6, 'archivist');
    f.player.inv = f.player.inv.filter((it) => it.type !== 'oil');
    give(f, 's_binding');
    const gs = [put(f, 'goblin', 24, 19), put(f, 'goblin', 25, 18), put(f, 'goblin', 25, 20)];
    new Bot(f, { oldScrolls: old }).fight(f.dangers());
    assert.equal(has(f, 's_binding'), old, `binding kept: ${old}`);
    if (!old) assert.ok(gs.every((m) => m.status.slow > 0), 'all slowed');
    // Kindling: two beside it, a third behind.
    const k = arena('kindling', 6, 'archivist');
    k.player.inv = k.player.inv.filter((it) => it.type !== 'oil');
    give(k, 's_kindling');
    const ks = [put(k, 'goblin', 23, 19), put(k, 'goblin', 21, 19), put(k, 'goblin', 26, 19)];
    for (const m of ks) { m.hp = m.maxHp = 40; }
    new Bot(k, { oldScrolls: old }).fight(k.dangers());
    assert.equal(has(k, 's_kindling'), old, `kindling kept: ${old}`);
    if (!old) assert.ok(ks[0].hp < 40 && ks[1].hp < 40, 'the two beside it burned');
    // Kindling beside an oil barrel: kept (a burning thing sets the barrel off).
    const kb = arena('kindling', 6, 'archivist');
    kb.player.inv = kb.player.inv.filter((it) => it.type !== 'oil');
    give(kb, 's_kindling');
    for (const [x, y] of [[23, 19], [21, 19], [26, 19]]) { const m = put(kb, 'goblin', x, y); m.hp = m.maxHp = 40; }
    kb.level.tiles[idx(kb.level, 24, 18)] = T.BARREL; kb.level.version++;
    new Bot(kb, { oldScrolls: old }).fight(kb.dangers());
    assert.ok(has(kb, 's_kindling'), `old ${old}: no kindling beside a barrel`);
    // Radiance: read once safe below.
    const r = arena('radiance', 6, 'archivist');
    give(r, 's_radiance');
    const rb = new Bot(r, { oldScrolls: old });
    for (let i = 0; i < 8 && has(r, 's_radiance'); i++) rb.housekeeping();
    assert.equal(has(r, 's_radiance'), old, `radiance kept: ${old}`);
  }
  } finally { BOT_SCROLLS.dead = was; }
});

test('the bot scroll pass: in an emergency no escape scroll at what flees (a hooded thing beside it still sees it), teleport still only below 30% (B1), slipping only when the hop buys a turn with a use; the eye at the Warden; --old-scrolls reads them as before', () => {
  const setup = (seed, scrolls, prep, frac = 0.25) => {
    const g = arena(seed, 6, 'archivist');
    g.player.inv = g.player.inv.filter((it) => !['potion', 'scroll'].includes(g.idef(it).kind));
    for (const t of scrolls) give(g, t);
    const ogre = put(g, 'ogre', 23, 19);
    g.player.hp = Math.floor(g.player.maxHp * frac);
    prep?.(g, ogre);
    return g;
  };
  const left = (g, type) => g.player.inv.some((it) => it.type === type);
  for (const [name, prep, newReads] of [
    ['awake', null, true],
    ['afraid', (g, m) => g.addStatus(m, 'afraid', 15), false],
    ['hooded', (g, m) => { m.status.hooded = 10; }, true],
  ]) {
    for (const old of [false, true]) {
      const g = setup(`tidy-${name}`, ['s_teleport'], prep);
      new Bot(g, { oldScrolls: old }).fight(g.dangers());
      assert.equal(!left(g, 's_teleport'), old || newReads, `${name}, old ${old}: teleport read`);
    }
  }
  // The sweep's B1 gate holds on both sides: at a third of its health it keeps the teleport.
  for (const old of [false, true]) {
    const g = setup('tidy-b1', ['s_teleport'], null, 0.34);
    new Bot(g, { oldScrolls: old }).fight(g.dangers());
    assert.ok(left(g, 's_teleport'), `old ${old}: no teleport at 34% (B1)`);
  }
  // Lampblack: none at an ogre already hooded; the old bot reads it anyway, and both read it at one not hooded.
  for (const [name, hooded] of [['awake', false], ['hooded', true]]) {
    for (const old of [false, true]) {
      const g = setup(`black-${name}`, ['s_lampblack'], hooded ? (gg, m) => { m.status.hooded = 10; } : null);
      new Bot(g, { oldScrolls: old }).fight(g.dangers());
      assert.equal(!left(g, 's_lampblack'), old || !hooded, `${name}, old ${old}: lampblack read`);
    }
  }
  // Slipping: only with a drink to take, or recall humming; the old bot slips anyway.
  for (const [name, prep, reads] of [
    ['nothing to drink', null, false],
    ['an unknown potion', (g) => give(g, 'p_sleep'), true],
    ['mossmilk', (g) => { give(g, 'p_mossmilk'); g.identify('p_mossmilk'); }, true],
    ['recall humming', (g) => { g.s.recall = 10; }, true],
  ]) {
    const g = setup(`slip-${name}`, ['s_slip'], prep);
    new Bot(g).fight(g.dangers());
    assert.equal(!left(g, 's_slip'), reads, `${name}: slip read ${reads}`);
  }
  const o = setup('slip-old', ['s_slip']);
  new Bot(o, { oldScrolls: true }).fight(o.dangers());
  assert.ok(!left(o, 's_slip'), '--old-scrolls slips with nothing to drink');
  // The lamplit eye at a great one, at full health; the old bot keeps it for two or more unmarked.
  for (const old of [false, true]) {
    const g = arena('eye-warden', 6, 'archivist');
    g.player.inv = g.player.inv.filter((it) => it.type !== 'oil');
    give(g, 's_eye');
    const w = put(g, 'warden', 25, 19);
    new Bot(g, { oldScrolls: old }).fight(g.dangers());
    assert.equal(left(g, 's_eye'), old, `eye kept: ${old}`);
    if (!old) assert.ok(w.status.marked > 0, 'the Warden is marked');
  }
  // ...but not at a great one out of reach (more than 6 tiles).
  {
    const g = arena('eye-warden-far', 6, 'archivist');
    g.player.inv = g.player.inv.filter((it) => it.type !== 'oil');
    give(g, 's_eye');
    g.level.lit.fill(1); g.lightDirty(); g.afterMove(); // in sight
    const w = put(g, 'warden', 29, 19);
    assert.ok(g.dangers().includes(w), 'the Warden is a threat in sight');
    new Bot(g).fight(g.dangers());
    assert.ok(left(g, 's_eye') && !w.status.marked, 'eye kept: the Warden 7 tiles off');
  }
});

test('an untried launcher is tried in Emberwell (Ama can lift a curse there), not below without a scroll of absolution', () => {
  const g = arena('try-bow', 4, 'sellsword');
  const sword = g.equipped('weapon');
  const bow = give(g, 'shortbow', { veiled: true });
  const bot = new Bot(g);
  for (let i = 0; i < 4; i++) bot.housekeeping();
  assert.ok(bow.veiled, 'not tried below');
  give(g, 's_absolve'); g.identify('s_absolve');
  bot.housekeeping();
  assert.ok(!bow.veiled, 'tried with a scroll of absolution at hand');
  const t = new Game(reg).newRun('try-bow-town', 'sellsword');
  const tb = give(t, 'shortbow', { veiled: true });
  const tbot = new Bot(t);
  assert.equal(tbot.tryBow(), true);
  assert.equal(t.equipped('weapon'), tb);
  assert.ok(!tb.veiled);
  if (!tb.cursed) { assert.equal(tbot.tryBow(), true); assert.equal(t.idef(t.equipped('weapon')).launcher, undefined, 'hand weapon back'); }
  assert.equal(tbot.tryBow(), false, 'once');
  void sword;
});

test('the Banked Forge: arrows for a kept bow up to AMMO_BUY, and a bow when rich', () => {
  const g = new Game(reg).newRun('forge', 'sellsword');
  give(g, 'shortbow');
  g.player.gold = 1000;
  inShop(g, 'smith');
  const stock = g.shopStock('smith');
  if (!stock.some((it) => it.type === 'arrows')) stock.push(g.makeItem('arrows', { qty: 20 }));
  const bot = new Bot(g);
  bot.trade('smith');
  const have = bot.ammoOf(bot.keptLauncher()).reduce((a, x) => a + x.qty, 0);
  assert.ok(have >= Math.min(AMMO_BUY, 10), `bought arrows (${have})`);
  assert.ok(have <= AMMO_BUY + 10);
});

test('census: shots per launcher, ammunition used, and each lens’s own effect', () => {
  const g = arena('census-kit', 9, 'sellsword');
  const c = attachCensus(g);
  const bow = wear(g, 'spirebow'); give(g, 'arrows', { qty: 5 });
  const m = put(g, 'ogre', 30, 19);
  assert.ok(g.fireAt(m.x, m.y));
  assert.equal(c.shots.spirebow, 1);
  assert.equal(c.used.arrows, 1);
  assert.equal(c.used.spirebow, 1);
  g.player.equip.weapon = null; void bow;
  wear(g, 'lens_burning');
  m.x = 27; g.afterMove();
  assert.ok(g.lance(m.x, m.y));
  assert.equal(c.lens.lens_burning.lance, 1);
  assert.equal(c.lens.lens_burning.effect, 1, 'set one alight');
  for (const id of VARIETY_ITEMS.lens) assert.ok(LENS_EFFECT[id], id);
  const rep = censusReport([{ census: c }], reg);
  assert.match(rep, /lenses worn/);
  assert.match(rep, /shots \(launcher: shots fired\): spirebow 1/);
});

test('a wand of light does not light an umbral arch for good (sim-799: it sealed the bot in a night cache)', () => {
  const g = arena('lightpath', 8);
  const lv = g.level;
  lv.tiles[idx(lv, 25, 19)] = T.UMBRAL_DOOR;
  delete lv.umbral; lv.version++;
  g.setDial(0, true); // (your own lantern would light it anyway)
  g.lightPath([[24, 19]]);
  g.lightDirty();
  assert.equal(lv.lit[idx(lv, 24, 19)], 1);
  assert.equal(lv.lit[idx(lv, 23, 18)], 1);
  // Not found, the arch only looks lit, like the wall it seems to be (magic-2): it holds no light, and stays open.
  assert.equal(g.umbralLitAt(25, 19, null), false, 'the arch holds no light');
  g.knowHollow(idx(lv, 25, 19));
  assert.equal(lv.lit[idx(lv, 25, 19)], 0, 'found, it is dark');
  g.lightPath([[24, 19]]);
  assert.equal(lv.lit[idx(lv, 25, 19)], 0, 'found, it takes no light at all');
});

test('a full pack drops nothing onto a tile where something else lies (sim-802: a pick-up and drop loop)', () => {
  const g = arena('holdjunk', 6, 'sellsword');
  const junk = give(g, 'dagger');
  while (g.player.inv.length < INV_MAX) give(g, 'p_heal', { qty: 1 + g.player.inv.length });
  const ring = g.makeItem('ring_rime'); ring.x = g.player.x; ring.y = g.player.y; g.s.items.push(ring); g.s.ignore[ring.id] = 'full';
  const bot = new Bot(g);
  bot.housekeeping();
  assert.ok(g.player.inv.includes(junk), 'held');
  g.s.items = [];
  bot.housekeeping();
  assert.ok(!g.player.inv.includes(junk), 'dropped where nothing lies');
});

test('a launcher with a good plus is never equipped as the hand weapon (sim-814: an equip and hand-weapon loop in Emberwell)', () => {
  const g = arena('nobowhand', 6, 'sellsword');
  for (const it of [...g.player.inv]) if (g.idef(it).kind === 'weapon') g.player.inv.splice(g.player.inv.indexOf(it), 1);
  const dagger = give(g, 'dagger', { ench: -1 });
  g.toggleEquip(dagger.id);
  const bow = give(g, 'crossbow', { ench: 3 });
  bow.veiled = false;
  const bot = new Bot(g);
  assert.ok(bot.wScore(bow) > bot.wScore(dagger), 'the crossbow outscores the dagger');
  bot.housekeeping();
  assert.equal(g.equipped('weapon'), dagger, 'the dagger stays in hand');
  // The real run that swapped for 2000 turns in Emberwell now goes on.
  const r = playRun(reg, 'sim-814', { calling: 'all' });
  assert.equal(r.stuck, null, JSON.stringify(r.stuck));
});

// Round ten (the pack and the fight, item 1b; sim-39 with a pack of 22): a threat seen
// from one tile and not the next made relight and fight pull the bot to and fro for
// ever. A live threat seen on the last two steps now counts as in sight for relight.
test('relight: a live threat seen a step ago and now out of sight stops the walk to the lamp (sim-39)', () => {
  const setup = () => {
    const g = arena('flicker', 3, 'wanderer');
    const lv = g.level;
    lv.lamp = { x: 30, y: 19, lit: false };
    lv.tiles[idx(lv, 30, 19)] = T.LAMP_DEAD;
    for (let y = 14; y <= 24; y++) lv.tiles[idx(lv, 40, y)] = T.WALL; // a wall, and the thing behind it
    const oil = g.player.inv.find((it) => it.type === 'oil') || give(g, 'oil');
    oil.qty = 4; // flasks enough to relight
    g.player.hp = g.player.maxHp;
    lv.version = (lv.version || 0) + 1; g.lightDirty(); g.afterMove();
    const m = put(g, 'goblin', 45, 19);
    assert.equal(g.canSee(m), false, 'out of sight');
    return { g, m };
  };
  const { g, m } = setup();
  const bot = new Bot(g);
  bot.threatSeen = { turn: g.s.turn, ids: [m.id] };
  const at = [g.player.x, g.player.y];
  assert.equal(bot.relight(), false, 'it waits');
  assert.equal(bot.lampBails, 1, 'and counts a bail (LAMP_BAIL_MAX of them leave the lamp for the level)');
  assert.deepEqual([g.player.x, g.player.y], at, 'no step');
  // Dead, it no longer counts: a fresh bot walks to the lamp.
  const b = setup();
  b.m.hp = 0;
  const bot2 = new Bot(b.g);
  bot2.threatSeen = { turn: b.g.s.turn, ids: [b.m.id] };
  const d0 = Math.max(Math.abs(b.g.player.x - 30), Math.abs(b.g.player.y - 19));
  assert.equal(bot2.relight(), true, 'it walks');
  assert.ok(Math.max(Math.abs(b.g.player.x - 30), Math.abs(b.g.player.y - 19)) < d0, 'towards the lamp');
  // The regression: the real run. (It passes at 18 places too: a guard, not a proof.)
  const r = playRun(reg, 'sim-39', { calling: 'all' });
  assert.equal(r.stuck, null, JSON.stringify(r.stuck));
});

test('auto-explore flipping between two tiles: the bot follows its own frontier path instead (sim-683)', () => {
  const g = arena('flipflop', 6, 'sellsword');
  const lv = g.level;
  for (let x = 40; x <= 50; x++) for (let y = 14; y <= 24; y++) lv.seen[idx(lv, x, y)] = 0; // a frontier to the east
  let calls = 0;
  // The engine's explore step, made to flip the player between two tiles.
  g.exploreStep = () => { calls++; g.player.x = g.player.x === 22 ? 21 : 22; return null; };
  const bot = new Bot(g);
  for (let i = 0; i < 16; i++) assert.equal(bot.explore(), true);
  assert.equal(calls, 16);
  const x0 = g.player.x;
  bot.explore();
  assert.equal(calls, 16, 'no engine explore step while it commits');
  assert.equal(g.player.x, x0 + 1, 'stepped east, towards the unseen');
  assert.equal(bot.notes.exploreFlips, 1);
  // A real run that flipped for 2000 turns at depth 7 now finishes.
  const r = playRun(reg, 'sim-683', { calling: 'all' });
  assert.equal(r.stuck, null, JSON.stringify(r.stuck));
});

// Round ten (water): explore and travel ask before every canal trip that could cost
// a flask (src/waterways.js). The bot answers yes at once (SWIM_ASK), or a bot with one
// flask would be asked at every step and never swim.
test('round ten: the bot answers the swim question at once: with one flask it reaches the water within 20 steps', () => {
  const canal = () => {
    const g = arena('swimask', 6, 'sellsword');
    const lv = g.level;
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (y < 14 || y > 24 || x < 8 || x > 50) lv.tiles[idx(lv, x, y)] = T.WALL; // the hall alone
    for (let y = 14; y <= 24; y++) for (let x = 30; x <= 32; x++) lv.tiles[idx(lv, x, y)] = T.CANAL;
    lv.specials = []; delete lv.works; delete lv.inkWells;
    lv.canals = true; lv.version++;
    const p = g.player;
    p.inv = p.inv.filter((it) => it.type !== 'oil');
    give(g, 'oil', { qty: 1 });
    p.oil = p.maxOil; // a full lantern: the flask stays in the pack
    const it = g.makeItem('p_heal', { x: 40, y: 19 }); it.seen = true; g.s.items.push(it);
    g.lightDirty(); g.afterMove();
    return g;
  };
  // The engine's question, as the bot's pattern reads it.
  const g0 = canal();
  let q = null;
  for (let k = 0; k < 20 && !q; k++) q = g0.exploreStep();
  assert.match(String(q), SWIM_ASK, `at ${g0.player.x},${g0.player.y}`);
  assert.match(String(q), /^The way on is through the canal\. It is 3 strokes, .*your only flask of oil\. Explore again to swim\.$/);
  // The bot: into the water within 20 steps.
  const g = canal();
  const bot = new Bot(g);
  assert.ok(g.exploreStep.swimYes && g.travelStep.swimYes, 'explore and travel wrapped');
  const wrapped = g.exploreStep, said = [];
  g.exploreStep = function (...a) { const r = wrapped.apply(this, a); said.push(r); return r; };
  let wet = false;
  for (let k = 0; k < 20 && !wet; k++) { bot.step(); wet = g.inCanal() || g.player.x > 32; }
  assert.ok(wet, `the bot swam (at ${g.player.x},${g.player.y}; ${bot.lastReason})`);
  assert.ok(said.length > 3 && !said.some((r) => SWIM_ASK.test(String(r))), 'the question never reaches the bot: it is answered at once');
  g.exploreStep = wrapped;
  const once = g.exploreStep;
  new Bot(g);
  assert.equal(g.exploreStep, once, 'a second bot does not wrap it again');
});

test('a short sim with the kit: no stuck runs, no errors', () => {
  for (const calling of ['sellsword', 'sapper', 'lamplighter', 'archivist']) {
    const r = playRun(reg, `botkit-${calling}`, { calling, maxTurns: 8000 });
    assert.equal(r.error, null, String(r.error?.stack));
    assert.ok(!r.stuck || r.stuck.kind === 'turn limit', JSON.stringify(r.stuck));
  }
});

test('r6sight-6: the bot\'s own frontier search judges as the engine\'s explore: only items seen, a mapped tile unexplored, a disguise shown', () => {
  for (let s = 0; s < 8; s++) {
    const g = new Game(reg).newRun(`v6-bot-${s}`);
    g.enterLevel(3 + (s % 3));
    g.s.monsters = []; g.s.wanderers = 1e9;
    const bot = new Bot(g, {}), lv = g.level;
    g.revealMap(); g.afterMove();
    const end = bot.frontierPath()?.at(-1);
    assert.ok(end, `seed ${s}: a mapped level is still to explore`);
    const its = g.s.items.filter((it) => it.x === end[0] && it.y === end[1]);
    assert.ok(!its.length || its.some((it) => it.seen), `seed ${s}: not for an item never seen (${its.map((it) => g.itemName(it))})`);
  }
  // A mimic's disguise in view is walked up to, as an item would be.
  const g = arena('r6s-guise', 6), p = g.player;
  const m = g.spawn('mimic', p.x + 3, p.y); g.setDial(2, true); g.afterMove();
  assert.ok(g.guiseShown(m));
  assert.deepEqual(new Bot(g, {}).frontierPath()?.at(-1), [m.x, m.y]);
});

test('docs: MODDING and the roadmap name the flags; CHANGELOG has a line', () => {
  const sim = root('tools/sim.mjs');
  for (const f of ['--old-lens', '--no-ranged', '--bot-lens']) assert.ok(sim.includes(f), f);
  assert.match(root('roadmap.md'), /--no-ranged/);
  assert.match(root('MODDING.md'), /--old-lens/);
  assert.match(root('CHANGELOG.md'), /launcher/i);
  // The bot scroll pass: the flag, the knobs and the rules are written down.
  assert.ok(sim.includes('--old-scrolls') && sim.includes('BOT_SCROLLS'));
  assert.match(root('README.md'), /--old-scrolls/);
  assert.match(root('README.md'), /BOT_SCROLLS/);
  assert.match(root('CHANGELOG.md'), /spends its scrolls/);
});

// Merge review (the --grind --strict run rpg-15): short of oil, the stairs seen from
// afar, and the only way on past a sleeper it saw and lost in the dark: the strict
// bot used to wait (travel knows no way, the frontier is cut off). Bot.routeBlocker.
test('the strict bot attacks a known sleeper on the only way on instead of waiting in the dark', () => {
  const g = new Game(reg).newRun('botkit-route', 'sellsword');
  g.enterLevel(6);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level, p = g.player;
  lv.tiles.fill(T.WALL); lv.lit.fill(0); lv.seen.fill(1); // the rock all known: room B (below) is what is not
  lv.traps = []; lv.lamp = null; lv.darkZones = []; lv.canals = null; lv.specials = []; delete lv.works; delete lv.inkWells;
  if (lv.surf) lv.surf.fill(0);
  const floor = (x0, x1, y0, y1, seen) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = idx(lv, x, y); lv.tiles[i] = T.FLOOR; lv.seen[i] = seen; } };
  floor(5, 12, 10, 14, 1); floor(13, 24, 12, 12, 1); floor(25, 35, 8, 16, 0);
  for (let y = 7; y <= 17; y++) for (let x = 25; x <= 36; x++) lv.seen[idx(lv, x, y)] = 0;
  lv.start = { x: 5, y: 10 }; lv.tiles[idx(lv, 5, 10)] = T.UPSTAIRS;
  lv.stairs = { x: 33, y: 12 }; lv.tiles[idx(lv, 33, 12)] = T.STAIRS; lv.seen[idx(lv, 33, 12)] = 1;
  p.x = 7; p.y = 12; p.oil = 120; p.hp = p.maxHp;
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  const m = g.spawn('shambler', 20, 12, { asleep: true });
  m.lastSeen = g.s.turn; m.seenAt = idx(lv, m.x, m.y); m.seenAsleep = true;
  g.afterMove();
  assert.ok(!g.canSee(m) && g.knowsMonster(m), 'out of sight, known asleep');
  assert.match(g.travelStep(lv.stairs.x, lv.stairs.y), /know a way/);
  const b = new Bot(g, { strict: true });
  assert.equal(b.frontierPath(), null, 'the frontier is cut off');
  const x0 = p.x;
  assert.ok(b.routeBlocker(), 'routeBlocker takes a step');
  assert.equal(p.x, x0 + 1, 'towards the sleeper');
  for (let k = 0; k < 60 && m.hp === m.maxHp && m.hp > 0 && p.x < 25; k++) b.step();
  assert.ok(m.hp < m.maxHp || m.hp <= 0 || p.x >= 25, `the bot went for it (at ${p.x},${p.y}; ${b.lastReason})`);
  assert.match(root('tools/sim.mjs'), /routeBlocker\(\) \{/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
