#!/usr/bin/env node
// Regression tests for the December 2026 bug fixes (CHANGELOG, "Fixes
// (December 2026)"). Each test names the bug it guards.
// Run with: node tools/test-fixes.mjs
import assert from 'node:assert/strict';
import { Game, INV_MAX, xpNeed, buildRegistry, MAX_DEPTH, SAVE_VERSION, EXPLORE_UNSETTLED } from '../src/game.js';
import { T, walkable } from '../src/tiles.js';
import { idx, MAPPED } from '../src/mapgen.js';
import { makeRegistry, Bot } from './sim.mjs';
import { STASH_MAX } from '../src/data/shops.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import mods from '../mods/index.js';
import { edist, dist } from '../src/fov.js';
import { lampsHtml } from '../src/ui-lamps.js';
import { noticeRule } from '../src/lightview.js';
import { installRitesUi } from '../src/ui-rites.js';
import { defaultAim } from '../src/ui-touchctl.js';
import { advanceChronicle, emptyChronicle, readChronicleText } from '../src/chronicle.js';
import { readExport } from '../src/transfer.js';
import { readFileSync, readdirSync } from 'node:fs';
import * as LAMP from '../src/data/lamps.js';
import { UI, KEYMAP } from '../src/ui.js';
import { cardPassKey } from '../src/ui-districts.js';
import { installWaterglassUi } from '../src/ui-waterglass.js';
import { bindKey } from '../src/keys.js';
import { Renderer, LOOK } from '../src/render.js';
import { districtLook } from '../src/districts.js';
import { installChronicleRender, installChronicleUi } from '../src/ui-chronicle.js';
import { installCodexRender } from '../src/ui-codex.js';
import { HELP_TABS } from '../src/ui-help.js';
import { HINTS } from '../src/data/hints.js';
import { WORKS, WORKS_WORDS } from '../src/data/works.js';
import { TILE } from '../src/tiles.js';
import { STAGGER_FRAC } from '../src/data/tells.js';
import { GREASE } from '../src/data/surfaces.js';
import { FAITH_TEXT } from '../src/data/faith.js';
import { landmarkArena } from './landmark-kit.mjs';
import { chronicleFor } from './chronicle-fixtures.mjs';
import { store, SAVE_KEY, OLD_SAVE_KEY, FILEMODS_KEY } from '../src/store.js';
import { ANCESTRIES } from '../src/data/ancestries.js';
import { Audio } from '../src/audio.js';
import { SOUNDS } from '../src/data/sounds.js';
import { veteranChronicle } from './chronicle-fixtures.mjs';
import { distanceMap } from '../src/mapgen.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const quiet = (fn) => { const e = console.error, w = console.warn; console.error = console.warn = () => {}; try { return fn(); } finally { console.error = e; console.warn = w; } };
const newGame = (seed) => quiet(() => new Game(reg).newRun(seed));
const reload = (g) => new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
const tileAt = (g, x, y) => g.level.tiles[idx(g.level, x, y)];
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---------- core batch ----------

test('core-1: a level-up offer naming a perk no longer registered loads and can be taken', () => {
  const g = newGame('fix-perk');
  quiet(() => g.enterLevel(1));
  g.gainXp(xpNeed(1));
  assert.equal(g.s.pendingPerks.length, 3);
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  save.pendingPerks[1] = 'gone_mod_perk';
  const h = new Game(reg, save);
  assert.equal(h.s.pendingPerks.length, 2);
  for (const id of h.s.pendingPerks) assert.ok(reg.perks.find((k) => k.id === id), id);
  assert.equal(h.choosePerk(0), true);
  assert.equal(h.s.pendingPerks, null);
  // Every id unknown: a fresh offer is rolled, the level-up is not lost.
  const all = JSON.parse(JSON.stringify(g.toJSON()));
  all.pendingPerks = ['x1', 'x2'];
  const k = new Game(reg, all);
  assert.equal(k.s.perkQueue, 1);
  assert.equal(k.s.pendingPerks.length, 3);
  for (const id of k.s.pendingPerks) assert.ok(reg.perks.find((p) => p.id === id), id);
  // choosePerk on a stale id refuses rather than throwing.
  k.s.pendingPerks = ['nope'];
  assert.equal(k.choosePerk(0), false);
});

// A special-room shrine whose first offer includes 'bless'.
function shrineWithBless(tag) {
  for (let s = 0; s < 200; s++) {
    const g = newGame(`${tag}-${s}`);
    for (let d = 1; d <= 12; d++) {
      quiet(() => g.enterLevel(d));
      const room = (g.level.specials || []).find((r) => r.altar);
      if (!room) continue;
      g.s.monsters = [];
      const p = g.player;
      p.x = room.altar.x; p.y = room.altar.y; quiet(() => g.afterMove());
      p.oil = 600;
      g.interact();
      const ids = g.s.pendingChoice?.options?.map((o) => o.id) || [];
      if (ids.includes('bless') && g.equipped('weapon')) return { g, room, ids };
      g.declineChoice();
    }
  }
  throw new Error('no shrine offering bless');
}

test('core-2: a cached altar gift that can no longer apply is not listed, and choosing it spends nothing', () => {
  const { g, ids } = shrineWithBless('fix-altar');
  const p = g.player, stale = g.s.pendingChoice;
  g.declineChoice();
  // Weapon put away: bless is no longer offered.
  const w = g.equipped('weapon');
  g.toggleEquip(w.id);
  assert.equal(g.equipped('weapon'), null);
  g.interact();
  const now = g.s.pendingChoice?.options.map((o) => o.id) || [];
  assert.ok(!now.includes('bless'), `bless still listed: ${now}`);
  for (const id of now) assert.ok(ids.includes(id), 'the roll stays fixed');
  g.declineChoice();
  // A stale choice (listed before the weapon went away) is refused, not thrown.
  g.s.pendingChoice = JSON.parse(JSON.stringify(stale));
  const i = stale.options.findIndex((o) => o.id === 'bless');
  assert.doesNotThrow(() => g.choose(i));
  assert.equal(g.s.pendingChoice, null);
  assert.equal(tileAt(g, p.x, p.y), T.ALTAR, 'the altar is not spent');
  // Low oil: bless would drive the lantern negative.
  g.toggleEquip(w.id);
  p.oil = 120;
  g.s.pendingChoice = JSON.parse(JSON.stringify(stale));
  assert.equal(g.choose(i), false);
  assert.equal(p.oil, 120);
  assert.equal(w.ench || 0, 0);
  assert.equal(tileAt(g, p.x, p.y), T.ALTAR);
  // With the weapon back and oil to spare, it applies and spends the altar.
  p.oil = 600;
  g.s.pendingChoice = JSON.parse(JSON.stringify(stale));
  assert.equal(g.choose(i), true);
  assert.equal(w.ench, 1);
  assert.equal(p.oil, 200);
  assert.equal(tileAt(g, p.x, p.y), T.ALTAR_USED);
});

test('core-2: g at an altar none of whose gifts can apply says so once, not "nothing here"', () => {
  const { g, room } = shrineWithBless('fix-altar-g');
  g.declineChoice();
  const p = g.player;
  room.offer = ['bless'];
  g.toggleEquip(g.equipped('weapon').id);
  for (const it of g.itemsAt(p.x, p.y)) g.s.items.splice(g.s.items.indexOf(it), 1);
  assert.equal(g.pickup(), false);
  const log = g.s.log.map((l) => l.text);
  assert.match(log.at(-1), /none of its gifts can take hold/);
  assert.ok(!log.some((t) => /nothing here/.test(t)), 'said "There is nothing here."');
  assert.equal(tileAt(g, p.x, p.y), T.ALTAR);
});

// The Hollow Warden alone on a depth-15 level, the player a few steps away.
function warden(seed) {
  const g = newGame(seed);
  quiet(() => g.enterLevel(15));
  const w = g.s.monsters.find((m) => m.type === 'warden');
  g.s.monsters = [w];
  const p = g.player; p.maxHp = p.hp = 200;
  for (const dx of [-3, 3, -2, 2]) if (walkable(tileAt(g, w.x + dx, w.y)) && walkable(tileAt(g, w.x + Math.sign(dx), w.y))) { p.x = w.x + dx; p.y = w.y; break; }
  quiet(() => g.afterMove());
  w.status = {}; w.asleep = false;
  return { g, w, p };
}

test('core-3: thrown slumber and confusion do not take hold of a boss; slumber still works on others', () => {
  for (let s = 0; s < 4; s++) {
    const { g, w, p } = warden(`fix-warden-${s}`);
    const sl = g.makeItem('p_sleep'); p.inv.push(sl); g.identify('p_sleep');
    quiet(() => g.throwItem(sl.id, w.x, w.y));
    assert.equal(!!w.asleep, false, 'the Warden slept');
    const cf = g.makeItem('p_confuse'); p.inv.push(cf); g.identify('p_confuse');
    quiet(() => g.throwItem(cf.id, w.x, w.y));
    assert.ok(!w.status.confused, 'the Warden was confused');
    const lines = g.s.log.map((l) => l.text).join('\n');
    assert.match(lines, /shrugs off the drowse/);
    assert.match(lines, /shakes off the spell/);
  }
  // A plain monster still sleeps, and stops hunting.
  const { g, w, p } = warden('fix-warden-rat');
  const rat = g.spawn('rat', w.x, w.y); g.s.monsters = [rat]; rat.hunting = true;
  const sl = g.makeItem('p_sleep'); p.inv.push(sl);
  quiet(() => g.throwItem(sl.id, rat.x, rat.y));
  assert.equal(rat.asleep, true);
  assert.equal(rat.hunting, false);
});

test('core-4: "in sight" effects do not reach what a potion of clarity only senses', () => {
  let outside = 0;
  for (let s = 0; s < 4; s++) {
    const g = newGame(`fix-clarity-${s}`);
    quiet(() => g.enterLevel(3));
    const p = g.player, L = g.level;
    const pot = g.makeItem('p_clarity'); p.inv.push(pot);
    quiet(() => g.useItem(pot.id));
    assert.ok(p.status.mind, 'clarity is active');
    const sc = g.makeItem('s_lightning'); p.inv.push(sc); g.identify('s_lightning');
    const before = new Map(g.s.monsters.filter((m) => m.hp > 0 && !g.los[idx(L, m.x, m.y)]).map((m) => [m, m.hp]));
    for (const m of before.keys()) { assert.ok(g.canSee(m), 'sensed'); assert.ok(!g.inSight(m), 'not in sight'); }
    assert.ok(g.monstersInSight().every((m) => !before.has(m)));
    quiet(() => g.useItem(sc.id));
    for (const [m, hp] of before) { outside++; assert.equal(m.hp, hp, `${m.type} out of sight was struck`); }
  }
  assert.ok(outside > 10, `only ${outside} monsters out of sight`);
});

test('core-5: a death burst that kills you gives no xp, level or heal after death', () => {
  let cases = 0;
  for (let s = 0; s < 10; s++) {
    const g = newGame(`fix-bloat-${s}`);
    quiet(() => g.enterLevel(5));
    const p = g.player;
    g.s.monsters = [];
    const to = N4.map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => walkable(tileAt(g, x, y)));
    if (!to) continue;
    const b = g.spawn('bloat', to[0], to[1], { asleep: true });
    b.hp = 1; p.hp = 1; p.xp = xpNeed(1) - 1;
    quiet(() => g.afterMove());
    quiet(() => g.move(to[0] - p.x, to[1] - p.y));
    if (!g.s.over) continue;
    cases++;
    assert.equal(p.level, 1);
    assert.equal(p.xp, xpNeed(1) - 1);
    assert.ok(p.hp <= 0);
    assert.equal(g.s.pendingPerks, null);
    assert.equal(g.s.stats.kills.bloat, 1, 'the kill still counts');
  }
  assert.ok(cases >= 5, `only ${cases} cases`);
});

test('core-6: a confused stumble into a townsperson never attacks them', () => {
  let tries = 0;
  for (let s = 0; s < 6; s++) {
    const g = newGame(`fix-stumble-${s}`);
    const p = g.player;
    for (let k = 0; k < 30; k++) {
      const t = g.s.monsters.find((m) => g.mdef(m).townsfolk && m.hp > 0 && N4.some(([dx, dy]) => g.walkableAt(m.x + dx, m.y + dy) && !g.monsterAt(m.x + dx, m.y + dy)));
      if (!t) break;
      const [dx, dy] = N4.find(([ax, ay]) => g.walkableAt(t.x + ax, t.y + ay) && !g.monsterAt(t.x + ax, t.y + ay));
      p.x = t.x + dx; p.y = t.y + dy; quiet(() => g.afterMove());
      p.status.confused = 5;
      // Force the stumble toward the townsperson (the first roll of each only).
      const chance = g.rng.chance, pick = g.rng.pick;
      g.rng.chance = (...a) => { g.rng.chance = chance; return true; };
      g.rng.pick = (...a) => { g.rng.pick = pick; return [-dx, -dy]; };
      const hp = t.hp;
      try { quiet(() => g.move(-dx, -dy)); } finally { g.rng.chance = chance; g.rng.pick = pick; }
      tries++;
      assert.equal(t.hp, hp, `${t.type} was hurt`);
      assert.match(g.s.log.at(-1).text, /stumble into/);
    }
    assert.deepEqual(Object.keys(g.s.stats.kills).filter((k) => reg.monster[k]?.townsfolk), []);
  }
  assert.ok(tries > 10, `only ${tries} tries`);
});

test('core-7: a scroll of storms or dread read in Emberwell spares the townsfolk', () => {
  let seen = 0;
  for (let s = 0; s < 6; s++) {
    const g = newGame(`fix-storm-${s}`);
    const p = g.player;
    const folk = g.visibleMonsters().filter((m) => g.mdef(m).townsfolk);
    const hp = new Map(folk.map((m) => [m, m.hp]));
    seen += folk.length;
    const sc = g.makeItem('s_lightning'); p.inv.push(sc);
    quiet(() => g.useItem(sc.id));
    for (const [m, h] of hp) assert.equal(m.hp, h, `${m.type} was struck`);
    const fe = g.makeItem('s_fear'); p.inv.push(fe);
    quiet(() => g.useItem(fe.id));
    for (const m of folk) assert.ok(!m.status.afraid, `${m.type} was frightened`);
  }
  assert.ok(seen > 5, `only ${seen} townsfolk in view`);
});

test('core-8: an altar outside a special room (the Glass Nave) keeps one roll, through a save', () => {
  let done = 0;
  for (let s = 0; s < 60 && done < 2; s++) {
    const g = newGame(`fix-nave-${s}`);
    for (const d of [11, 12]) {
      quiet(() => g.enterLevel(d));
      const L = g.level, i = L.tiles.indexOf(T.ALTAR);
      if (i < 0) continue;
      const x = i % L.w, y = (i / L.w) | 0;
      if ((L.specials || []).some((r) => r.altar && r.altar.x === x && r.altar.y === y)) continue;
      g.s.monsters = [];
      const p = g.player; p.x = x; p.y = y; quiet(() => g.afterMove());
      p.oil = 900;
      const offers = new Set();
      for (let k = 0; k < 5; k++) { g.interact(); offers.add(g.s.pendingChoice?.options.map((o) => o.id).join(',')); g.declineChoice(); quiet(() => g.wait()); }
      assert.equal(offers.size, 1, [...offers].join(' | '));
      const h = reload(g);
      h.interact();
      assert.equal(h.s.pendingChoice?.options.map((o) => o.id).join(','), [...offers][0]);
      done++;
      break;
    }
  }
  assert.equal(done, 2, 'found two Nave altars');
});

test('core-9: travel walks through a townsperson in the way instead of stopping', () => {
  const g = newGame('fix-travel');
  const st = g.level.stairs, folk = g.s.monsters.find((m) => g.mdef(m).townsfolk);
  folk.x = st.x; folk.y = st.y;
  quiet(() => g.afterMove());
  let r, n = 0;
  while (n++ < 200) {
    r = quiet(() => g.travelStep(st.x, st.y));
    assert.ok(!(typeof r === 'string' && /in your way|asleep across/.test(r)), r);
    if (g.player.x === st.x && g.player.y === st.y) break;
    if (r) quiet(() => g.wait());
  }
  assert.deepEqual([g.player.x, g.player.y], [st.x, st.y]);
  assert.equal(g.blockedBy((x, y) => x === folk.x && y === folk.y), null);
});

test('core-10: a dropped item is not picked up again by walking over it', () => {
  const g = newGame('fix-drop');
  quiet(() => g.enterLevel(1));
  g.s.monsters = [];
  const p = g.player;
  const it = g.makeItem('dagger'); p.inv.push(it);
  assert.equal(g.drop(it.id), true);
  const [dx, dy] = N4.find(([ax, ay]) => g.walkableAt(p.x + ax, p.y + ay) && !g.itemsAt(p.x + ax, p.y + ay).length);
  quiet(() => g.move(dx, dy)); quiet(() => g.move(-dx, -dy));
  assert.ok(!p.inv.includes(it), 'walked back over it and picked it up');
  // A full pack does not turn "dropped" into "come back for it".
  while (p.inv.length < INV_MAX) p.inv.push(g.makeItem('arrow'));
  quiet(() => g.move(dx, dy)); quiet(() => g.move(-dx, -dy));
  assert.equal(g.s.ignore[it.id], true);
  p.inv.pop();
  for (let k = 0; k < 400; k++) { g.s.monsters = []; if (quiet(() => g.exploreStep()) || p.inv.includes(it)) break; }
  assert.ok(!p.inv.includes(it), 'explore fetched it');
  // g still picks it up.
  p.inv = p.inv.filter((x) => x.type !== 'arrow');
  p.x = it.x; p.y = it.y; quiet(() => g.afterMove());
  g.pickup();
  assert.ok(p.inv.includes(it));
});

test('core-10: the swap (full pack: drop junk on a tile with something on it, g) leaves the junk dropped', () => {
  const g = newGame('fix-swap');
  quiet(() => g.enterLevel(1));
  g.s.monsters = []; g.s.items = []; // nothing else for explore to fill the pack with
  const p = g.player;
  const junk = g.makeItem('dagger'); p.inv.push(junk);
  while (p.inv.length < INV_MAX) p.inv.push(g.makeItem('dagger'));
  const axe = g.makeItem('axe'); axe.x = p.x; axe.y = p.y; g.s.items.push(axe);
  assert.equal(g.drop(junk.id), true);
  const n = g.s.log.length;
  assert.equal(g.pickup(), true);
  assert.ok(p.inv.includes(axe), 'g took the axe');
  assert.ok(!p.inv.includes(junk));
  assert.equal(g.s.ignore[junk.id], true, 'the junk is still "dropped", not "full"');
  assert.ok(!g.s.log.slice(n).some((l) => /pack is full/.test(l.text)), 'warned of a full pack after the swap');
  // A slot frees up: explore does not fetch it, and walking over it does not take it.
  p.inv.splice(p.inv.findIndex((x) => x !== axe && x.type === 'dagger'), 1);
  const [dx, dy] = N4.find(([ax, ay]) => g.walkableAt(p.x + ax, p.y + ay) && !g.itemsAt(p.x + ax, p.y + ay).length);
  quiet(() => g.move(dx, dy)); quiet(() => g.move(-dx, -dy));
  assert.ok(!p.inv.includes(junk), 'walked back over it and picked it up');
  quiet(() => g.move(dx, dy));
  for (let k = 0; k < 400; k++) { g.s.monsters = []; if (quiet(() => g.exploreStep()) || p.inv.includes(junk)) break; }
  assert.ok(!p.inv.includes(junk), 'explore fetched it');
  // Alone on its tile, g takes it back.
  p.x = junk.x; p.y = junk.y; quiet(() => g.afterMove());
  assert.equal(g.pickup(), true);
  assert.ok(p.inv.includes(junk));
});

test('core-11: Alchemist and the Clarity gift say what they identify (wands too)', () => {
  const g = newGame('fix-alch');
  const p = g.player;
  p.inv = p.inv.filter((it) => g.isKnown(it));
  const w = g.makeItem('w_slow', { charges: 3 }); p.inv.push(w);
  assert.ok(g.reg.boon.know.ok(g));
  g.grantPerk('alch');
  assert.ok(g.isKnown(w));
  assert.match(reg.perks.find((k) => k.id === 'alch').desc, /wand/);
  assert.match(reg.boon.know.desc, /wand/);
});

// ---------- town batch ----------

const enterShop = (g, id) => { const at = g.level.shops.find((sh) => sh.id === id); g.player.x = at.x; g.player.y = at.y; assert.ok(g.openShop(at.x, at.y)); return at; };
const trip = (g) => quiet(() => { g.enterLevel(1); g.enterLevel(0, { arrive: 'up' }); });
const doors = (g) => g.level.shops.map((sh) => sh.id);
// A registry with extra mod shops (src/data/shops.js plots: base 0-6, the Archive 7).
const regWith = (...shops) => buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS },
  [...mods, ...shops.map((def) => ({ name: def.id, setup(api) { api.addShop({ name: def.id, keeper: 'Ida', glyph: '&', colour: '#9cf', greet: 'Hi.', sells: (d) => d.kind === 'potion', stock: 2, ...def }); } }))]);

test('town-1: buying one from a lot keeps what the lot carries (its affix)', () => {
  const g = newGame('fix-lot');
  g.player.gold = 5000;
  enterShop(g, 'general');
  // A lot of two, as an older save keeps the standing daggers.
  const st = g.shopStock('general');
  for (let i = st.length - 1; i >= 0; i--) if (st[i].type === 'dagger') st.splice(i, 1);
  const lot = g.makeItem('dagger', { qty: 2, affix: 'biting' }); st.push(lot);
  const price = g.buyPrice(lot, 'general');
  const had = new Set(g.player.inv.map((x) => x.id)), gold = g.player.gold;
  assert.ok(g.buy('general', lot.id));
  const got = g.player.inv.find((x) => !had.has(x.id));
  assert.equal(got.affix, 'biting');
  assert.equal(got.qty, 1);
  assert.notEqual(got.id, lot.id);
  assert.equal(gold - g.player.gold, price);
  assert.equal(lot.qty, 1);
  assert.equal(lot.affix, 'biting');
  // A full pack refuses without using up an id.
  lot.qty = 2;
  g.player.inv = Array.from({ length: INV_MAX }, () => g.makeItem('dagger'));
  const next = g.s.nextId;
  assert.equal(quiet(() => g.buy('general', lot.id)), false);
  assert.equal(g.s.nextId, next);
  assert.equal(lot.qty, 2);
});

test('town-2: "Lift the tarnish" neither prices nor touches untried gear', () => {
  const g = newGame('fix-tarnish');
  g.player.gold = 1000;
  enterShop(g, 'chapel');
  const svc = g.shopDef('chapel').services.find((x) => x.id === 'cleanse');
  g.player.inv = g.player.inv.filter((it) => (it.ench || 0) >= 0);
  const plain = g.makeItem('mace', { veiled: true }), bad = g.makeItem('mace', { veiled: true, cursed: true, ench: -2 });
  g.player.inv.push(plain);
  assert.equal(svc.cost(g), null);
  g.player.inv.push(bad);
  assert.equal(svc.cost(g), null);
  assert.equal(g.service('chapel', 'cleanse'), false);
  assert.equal(bad.ench, -2);
  // A minus you can see is still lifted.
  const known = g.makeItem('mace', { ench: -1 }); g.player.inv.push(known);
  assert.equal(svc.cost(g), 40);
  assert.ok(g.service('chapel', 'cleanse'));
  assert.equal(known.ench, 0);
  assert.equal(bad.ench, -2);
});

test('town-3: a piece of gear you sell is not copied when the shop restocks', () => {
  const g = newGame('fix-restock');
  g.player.gold = 20000;
  enterShop(g, 'general');
  const daggers = () => g.shopStock('general').filter((x) => x.type === 'dagger');
  const want = (g.shopDef('general').always || []).find((a) => a.id === 'dagger').qty;
  assert.ok(want > 1);
  // Standing gear is shelved one piece at a time.
  assert.equal(daggers().length, want);
  for (const d of daggers()) assert.equal(d.qty, 1);
  for (const d of daggers()) assert.ok(g.buy('general', d.id));
  const mine = g.makeItem('dagger', { ench: 4 }); g.identify('dagger'); g.player.inv.push(mine);
  assert.ok(g.sell('general', mine.id));
  for (let k = 0; k < 3; k++) {
    trip(g);
    enterShop(g, 'general');
    const sh = daggers();
    assert.equal(sh.reduce((n, d) => n + d.qty, 0), want);
    assert.equal(sh.filter((d) => d.ench === 4).length, 1, JSON.stringify(sh));
    for (const d of sh) assert.equal(d.qty, 1);
    // Buy them all, sell the +4 back.
    for (const d of sh) assert.ok(g.buy('general', d.id));
    const four = g.player.inv.find((x) => x.type === 'dagger' && x.ench === 4);
    assert.ok(g.sell('general', four.id));
  }
  assert.equal(g.player.inv.filter((x) => x.type === 'dagger' && x.ench === 4).length, 0);
  // A stacking standing item is still one stack, topped up.
  const oil = g.shopStock('general').filter((x) => x.type === 'oil');
  assert.equal(oil.length, 1);
});

test('town-4: a recall read below fades if you take the stairs home first, and the other way round', () => {
  const g = newGame('fix-recall');
  g.s.stats.deepest = 4;
  quiet(() => g.enterLevel(1));
  g.startRecall();
  assert.ok(g.s.recall > 0);
  quiet(() => g.enterLevel(0, { arrive: 'up' }));
  assert.equal(g.s.recall, null);
  assert.match(g.s.log.map((l) => l.text).join('\n'), /humming fades/);
  for (let k = 0; k < 30; k++) g.tickRecall();
  assert.equal(g.s.depth, 0);
  // Read in town, then down the stairs: it does not pull you home.
  g.startRecall();
  assert.ok(g.s.recall > 0);
  quiet(() => g.enterLevel(1));
  assert.equal(g.s.recall, null);
  for (let k = 0; k < 30; k++) g.tickRecall();
  assert.equal(g.s.depth, 1);
  // Stairs between depths below keep a recall humming, and it still fires.
  g.startRecall();
  quiet(() => g.enterLevel(2));
  assert.ok(g.s.recall > 0);
  quiet(() => { for (let k = 0; k < 30 && g.s.depth; k++) g.tickRecall(); });
  assert.equal(g.s.depth, 0);
});

test('town-5: a mod shop asking for a taken plot gets a door in a fresh town', () => {
  for (const plot of [1, 4, 7, undefined]) {
    const r = regWith({ id: 'smithy2', plot });
    const g = quiet(() => new Game(r).newRun('fix-plot'));
    assert.ok(doors(g).includes('smithy2'), `plot ${plot}: ${doors(g)}`);
    for (const sh of ['general', 'smith', 'alchemist', 'chapel', 'salvage', 'home', 'board']) assert.ok(doors(g).includes(sh), `${plot} ${sh}`);
    const before = doors(g).join();
    trip(g);
    assert.equal(doors(g).join(), before);
  }
});

test('town-6: a full chest still takes more of something stacked in it (stashFits)', () => {
  const g = newGame('fix-chest');
  enterShop(g, 'home');
  const p = g.player;
  const h = g.makeItem('p_heal'); p.inv.push(h); assert.ok(g.stashPut(h.id));
  while (g.stash().length < STASH_MAX) { const d = g.makeItem('dagger'); p.inv.push(d); assert.ok(g.stashPut(d.id)); }
  const more = g.makeItem('p_heal', { qty: 3 }), blade = g.makeItem('dagger'), other = g.makeItem('p_vigor');
  p.inv.push(more, blade, other);
  assert.equal(g.stashFits(more), true);
  assert.equal(g.stashFits(blade), false);
  assert.equal(g.stashFits(other), false);
  assert.ok(g.stashPut(more.id));
  assert.equal(g.stash().length, STASH_MAX);
  assert.equal(quiet(() => g.stashPut(blade.id)), false);
});

test('town-7: buying back something you sold unidentified does not name it', () => {
  const g = newGame('fix-buyback');
  g.player.gold = 1000;
  enterShop(g, 'alchemist');
  const type = reg.items.find((d) => d.kind === 'potion' && !g.isKnown({ type: d.id }) && g.shopBuys('alchemist', { type: d.id })).id;
  const it = g.makeItem(type); g.player.inv.push(it);
  assert.equal(g.isKnown(it), false);
  assert.ok(g.sell('alchemist', it.id));
  const back = g.shopStock('alchemist').find((x) => x.type === type && x.fromYou);
  assert.ok(back);
  assert.ok(g.buy('alchemist', back.id));
  assert.equal(g.isKnown({ type }), false);
  assert.doesNotMatch(g.s.log[g.s.log.length - 1].text, new RegExp(reg.item[type].name));
  // The shop's own labelled goods are still named when bought.
  const own = g.shopStock('alchemist').find((x) => !x.fromYou && !g.isKnown(x));
  if (own) { assert.ok(g.buy('alchemist', own.id)); assert.ok(g.isKnown({ type: own.type })); }
});

test('town-9: a door whose mod shop is gone goes back to the Archive, or to a house', () => {
  const withMod = regWith({ id: 'bazaar' });
  const g = quiet(() => new Game(withMod).newRun('fix-orphan'));
  assert.ok(doors(g).includes('bazaar'));
  assert.ok(!doors(g).includes('archive'));
  const at = g.level.shops.find((sh) => sh.id === 'bazaar');
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  const h = quiet(() => new Game(reg, save));
  assert.ok(!doors(h).includes('bazaar'), doors(h).join());
  const arch = h.level.shops.find((sh) => sh.id === 'archive');
  assert.ok(arch);
  assert.deepEqual([arch.x, arch.y], [at.x, at.y]);
  assert.equal(tileAt(h, at.x, at.y), T.SHOP);
  h.player.x = at.x; h.player.y = at.y;
  assert.ok(h.openShop(at.x, at.y));
  assert.equal(h.s.shop, 'archive');
  // Saved below, the kept town is mended on the way home.
  quiet(() => g.enterLevel(1));
  const k = quiet(() => new Game(reg, JSON.parse(JSON.stringify(g.toJSON()))));
  quiet(() => k.enterLevel(0, { arrive: 'up' }));
  assert.ok(doors(k).includes('archive') && !doors(k).includes('bazaar'), doors(k).join());
  // With no shop left to take it, the doorway turns back into a house.
  const lv = h.level, d = { ...arch };
  lv.shops.find((sh) => sh.id === 'archive').id = 'gone_mod_shop';
  const before = lv.shops.length;
  const r2 = { ...reg, shops: reg.shops.filter((sh) => sh.id !== 'archive') };
  h.reg = r2;
  h.fitShops(lv);
  h.reg = reg;
  assert.equal(lv.shops.length, before - 1);
  assert.equal(tileAt(h, d.x, d.y), T.HOUSE);
});

// ---------- light, faith and the long game ----------

// A level with a dead city lamp, you beside it and nothing else about.
function atLamp(seed, depth) {
  const g = newGame(seed);
  quiet(() => { for (let d = 1; d <= depth; d++) g.enterLevel(d); });
  const l = g.level.lamp;
  if (!l) return null;
  g.s.monsters = [];
  const spot = N4.map(([dx, dy]) => [l.x + dx, l.y + dy]).find(([x, y]) => g.walkableAt(x, y));
  if (!spot) return null;
  [g.player.x, g.player.y] = spot;
  quiet(() => g.afterMove({ quiet: true }));
  return g;
}
const ringCells = (g, l) => {
  const out = [], R = Math.ceil(LAMP.LAMP_RADIUS);
  for (let y = l.y - R; y <= l.y + R; y++) for (let x = l.x - R; x <= l.x + R; x++) {
    if (x >= 0 && y >= 0 && x < g.level.w && y < g.level.h && edist(x, y, l.x, l.y) <= LAMP.LAMP_RADIUS + 0.5) out.push([x, y]);
  }
  return out;
};

test('light-1: a lamp lit behind a shut door or smoke leaves no hole in its lasting ring', () => {
  let doors = 0, smoke = 0;
  for (let k = 0; k < 14 && (doors < 4 || smoke < 2); k++) {
    for (const depth of [3, 5, 7]) {
      const g = atLamp(`fix-ring-${k}`, depth);
      if (!g) continue;
      const lv = g.level, l = lv.lamp, cells = ringCells(g, l);
      const shut = cells.some(([x, y]) => tileAt(g, x, y) === T.DOOR);
      // Smoke two tiles out, on a straight line to a ring cell four out.
      let sm = null;
      if (!shut) {
        for (const [dx, dy] of N4) {
          const mx = l.x + dx * 2, my = l.y + dy * 2, tx = l.x + dx * 4, ty = l.y + dy * 4;
          if (g.walkableAt(mx, my) && g.walkableAt(tx, ty) && g.clearLine(l.x, l.y, tx, ty) && !(mx === g.player.x && my === g.player.y)) { sm = { tx, ty }; g.addSurface(mx, my, 'smoke', 3); break; }
        }
      }
      if (!shut && !sm) continue;
      quiet(() => g.lightLamp(l));
      if (sm) { smoke++; assert.equal(lv.lit[idx(lv, sm.tx, sm.ty)], 1, `smoke at lighting left (${sm.tx},${sm.ty}) dark`); }
      if (shut) {
        doors++;
        for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.DOOR) lv.tiles[i] = T.OPEN;
      }
      if (lv.surf) lv.surf.fill(0);
      for (const [x, y] of cells) {
        if (g.clearLine(l.x, l.y, x, y)) assert.equal(lv.lit[idx(lv, x, y)], 1, `${g.s.seed} d${depth}: ring hole at (${x},${y})`);
      }
    }
  }
  assert.ok(doors >= 4 && smoke >= 2, `doors ${doors}, smoke ${smoke}`);
});

test('light-1: a root in a relit lamp\'s ring leaves no hole in it once it burns', () => {
  let roots = 0, opened = 0;
  for (const [seed, depths] of [['fix-root-0', [13, 14]], ['fix-root-1', [14]]]) {
    const g = newGame(seed);
    quiet(() => { for (let d = 1; d <= depths.at(-1); d++) g.enterLevel(d); if (depths[0] !== depths.at(-1)) g.enterLevel(depths[0]); });
    for (const depth of depths) {
      if (g.s.depth !== depth) quiet(() => g.enterLevel(depth));
      const lv = g.level, l = lv.lamp, cells = ringCells(g, l);
      g.s.monsters = [];
      quiet(() => g.lightLamp(l));
      const hid = cells.filter(([x, y]) => [T.ROOTS, T.HANGING_ROOTS].includes(tileAt(g, x, y)));
      assert.ok(hid.length, `${seed} d${depth}: roots in the ring`);
      roots += hid.length;
      const dark = new Set(cells.filter(([x, y]) => !lv.lit[idx(lv, x, y)]).map(([x, y]) => idx(lv, x, y)));
      for (const [x, y] of hid) quiet(() => g.burnRoot(x, y, 1));
      if (lv.surf) lv.surf.fill(0);
      lv.fireN = 0;
      for (const [x, y] of cells) {
        if (!g.clearLine(l.x, l.y, x, y)) continue;
        assert.equal(lv.lit[idx(lv, x, y)], 1, `${seed} d${depth}: ring hole at (${x},${y}) after the roots burnt`);
        if (dark.has(idx(lv, x, y))) opened++;
      }
    }
  }
  assert.ok(roots >= 10 && opened > 0, `roots ${roots}, newly lit ${opened}`);
});

test('light-2: the cantor tells the Warden\'s health with what it remembers, and an awake one\'s own', () => {
  for (const mem of [[], ['wanderer'], ['@dawn'], ['archivist', 'x_mod_calling']]) {
    const g = newGame('fix-cantor');
    g.s.chron.wardenMemory = mem;
    g.s.lamps = { 2: true, 5: true };
    quiet(() => g.parleyGive({ do: 'warden' }, null));
    const said = +g.s.log[g.s.log.length - 1].text.match(/stands at (\d+)/)[1];
    quiet(() => g.enterLevel(15));
    const w = g.warden();
    assert.equal(said, w.maxHp, JSON.stringify(mem));
    // Once it has woken, its own health (lamps lit since do not change it).
    g.s.lamps[7] = true;
    quiet(() => g.enterLevel(14));
    assert.equal(g.wardenHpTonight(), w.maxHp, JSON.stringify(mem));
  }
});

test('light-3: Lightview counts the glowworm brew in where you are seen from', () => {
  const g = newGame('fix-glow');
  quiet(() => g.enterLevel(2));
  g.player.status.aglow = 30;
  for (const dial of [1, 2, 3]) {
    g.setDial(dial, true);
    const st = g.stats(), lines = noticeRule(g).lines;
    assert.match(lines[0], new RegExp(`^Seen from ${st.notice}: .*the glowworm brew spreads it by 2`), lines[0]);
    if (dial < 3) {
      const said = +lines.find((t) => /^Turn it up/.test(t)).match(/seen from (\d+)/)[1];
      g.setDial(dial + 1, true);
      assert.equal(said, g.stats().notice);
    }
  }
  // With notice gear worn too, each is credited with its own part.
  g.setDial(2, true);
  for (const [id, part] of [['lens_lighthouse', 'your lighthouse lens spreads it by 2'], ['ring_felt', 'your gear softens it by 1']]) {
    const it = g.makeItem(id);
    g.player.inv.push(it);
    quiet(() => g.toggleEquip(it.id));
    const line = noticeRule(g).lines[0];
    assert.equal(line, `Seen from ${g.stats().notice}: your lantern is at Open, and ${part} and the glowworm brew spreads it by 2.`);
    quiet(() => g.toggleEquip(it.id));
  }
});

test('light-4: an eater goes to a relit city lamp and drinks there, and leaves its ring lit', () => {
  const g = atLamp('eater1', 5);
  const lv = g.level, l = lv.lamp, p = g.player;
  quiet(() => g.lightLamp(l));
  const lit0 = lv.lit.reduce((n, v) => n + v, 0);
  let at = null;
  for (let r = 3; r <= 5 && !at; r++) for (let dy = -r; dy <= r && !at; dy++) for (let dx = -r; dx <= r && !at; dx++) {
    const x = l.x + dx, y = l.y + dy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.isFree(x, y, { type: 'wisp' }) && g.clearLine(x, y, l.x, l.y)) at = { x, y };
  }
  let far = null;
  for (let y = 1; y < lv.h - 1 && !far; y++) for (let x = 1; x < lv.w - 1 && !far; x++) if (g.walkableAt(x, y) && edist(x, y, l.x, l.y) > 30) far = { x, y };
  p.x = far.x; p.y = far.y; g.setDial(0, true); quiet(() => g.afterMove({ quiet: true }));
  const m = g.spawn('wisp', at.x, at.y, {}); m.asleep = false; m.hunting = false;
  g.s.wanderers = 1e9;
  for (let k = 0; k < 12; k++) quiet(() => g.act(() => true));
  assert.equal(m.eatKey, `cityLamp:${l.x},${l.y}`);
  assert.equal(m.ph, 'drinking');
  assert.ok(Math.max(Math.abs(m.x - l.x), Math.abs(m.y - l.y)) <= 1, 'it went to the lamp');
  assert.equal(lv.lit.reduce((n, v) => n + v, 0), lit0, 'the ring stays lit');
});

test('light-5: the lamp panel\'s ride buttons ride, never pick up what is at your feet', () => {
  assert.match(readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8'), /case 'lamp': this\.do\(\(\) => \(g\.lampInteract \? g\.lampInteract\(false, g\.player\.x, g\.player\.y\)/);
  // Below: beside a lit lamp, a potion underfoot.
  const g = atLamp('ridebtn', 3), p = g.player;
  quiet(() => g.lightLamp(g.level.lamp));
  g.s.items.push({ ...g.makeItem('p_heal'), x: p.x, y: p.y });
  assert.match(lampsHtml(g), /data-lact="lamp"[^>]*>Ride home</);
  let t0 = g.s.turn;
  g.lampInteract(false, p.x, p.y);
  assert.equal(g.s.pendingChoice?.kind, 'lamphome');
  assert.equal(g.s.turn, t0);
  assert.equal(g.itemsAt(p.x, p.y).length, 1);
  // In town, beside a lamp post with a lamp lit below.
  const h = newGame('ridetown'), lv = h.level, q = h.player;
  h.s.lamps = { 3: true };
  let spot = null;
  for (let y = 1; y < lv.h - 1 && !spot; y++) for (let x = 1; x < lv.w - 1 && !spot; x++) {
    if (!h.walkableAt(x, y) || h.monsterAt(x, y) || h.itemsAt(x, y).length) continue;
    for (const [dx, dy] of [...N4, [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (tileAt(h, x + dx, y + dy) === T.LAMP) { spot = [x, y]; break; }
  }
  [q.x, q.y] = spot;
  h.s.items.push({ ...h.makeItem('p_heal'), x: q.x, y: q.y });
  quiet(() => h.afterMove({ quiet: true }));
  assert.match(lampsHtml(h), /data-lact="lamp"[^>]*>Ride the line</);
  t0 = h.s.turn;
  h.lampInteract(false, q.x, q.y);
  assert.equal(h.s.pendingChoice?.kind, 'lampline');
  assert.equal(h.s.turn, t0);
  assert.equal(h.itemsAt(q.x, q.y).length, 1);
});

// A cleared, lit stretch of floor to cast in (as the faith probes build it).
function arena(seed, calling, dev = 10) {
  const g = quiet(() => new Game(reg).newRun(seed, calling));
  quiet(() => g.enterLevel(4));
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lamp = null; lv.darkZones = []; lv.canals = null; delete lv.surf; delete lv.votives; delete lv.hallow; delete lv.reliquary;
  lv.lit.fill(1); lv.seen.fill(1);
  const p = g.player;
  p.x = 22; p.y = 19; p.oil = 1000; p.dial = 2; p.dialLit = 2; p.devotion = dev; p.level = 3;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); quiet(() => g.afterMove());
  return g;
}
const put = (g, type, x, y) => { const m = g.spawn(type, x, y, { asleep: false }); quiet(() => g.afterMove()); return m; };

test('faith-1: an heirloom charm comes without the dead delver\'s rest', () => {
  const g = arena('fix-heir', 'wanderer', 0), p = g.player;
  p.equip.weapon = null; p.equip.armour = null;
  g.s.turn = 3000;
  const t = g.makeItem('talisman_soot'); p.inv.push(t); g.toggleEquip(t.id);
  const m = put(g, 'rat', p.x + 1, p.y);
  quiet(() => g.damage(p, p.hp - 1, 'melee', m));
  assert.ok(t.ready > 3000 && t.waiting, 'the talisman went off');
  const h = g.heirloomOf();
  assert.equal(h.item.ready, undefined);
  assert.equal(h.item.waiting, undefined);
  assert.ok(!/sooting/.test(h.label), h.label);
  // A Chronicle saved before the fix still holds the rest: it stays behind all the same.
  g.s.turn = 3005;
  quiet(() => g.damage(p, 500, 'melee', m));
  const chron = advanceChronicle(emptyChronicle(), { depth: 4 }, g.s.chronOut).chron;
  Object.assign(chron.gutters[0].heirloom.item, { ready: 3151, waiting: true });
  const b = quiet(() => new Game(reg).newRun('fix-heir-b', 'wanderer', { chronicle: chron }));
  quiet(() => { for (let d = 1; d <= 4; d++) b.enterLevel(d); });
  const gl = b.level.gutters?.[0];
  assert.ok(gl, 'the gutterlight is there');
  b.player.x = gl.x; b.player.y = gl.y; quiet(() => b.offerGutter(gl));
  b.choose(b.s.pendingChoice.options.findIndex((o) => o.id === 'heir'));
  const it = b.player.inv.find((x) => x.type === 'talisman_soot');
  assert.equal(it.ready, undefined);
  assert.ok(b.charmReady(it));
});

test('faith-2: the Chapel\'s "Lift the tarnish" ignores untried gear (see town-2)', () => {
  const g = newGame('fix-tarnish');
  const sv = reg.shops.find((sh) => sh.id === 'chapel').services.find((v) => v.id === 'cleanse');
  g.player.inv.push(g.makeItem('chain', { ench: -1, veiled: true }));
  assert.equal(sv.cost(g), null);
});

test('faith-3: S casts at the last target only while it is in reach, else at the nearest in reach', () => {
  class Fake {} installRitesUi(Fake);
  for (const [calling, spell, dev] of [['wickwright', 'ember', 10], ['votary', 'rebuke', 12]]) {
    const g = arena(`fix-again-${calling}`, calling, dev), p = g.player;
    const def = g.spellDef(spell), R = g.spellRange(def);
    const a = put(g, 'rat', p.x + 4, p.y); a.hp = a.maxHp = 200;
    assert.ok(quiet(() => g.cast(spell, a.x, a.y)));
    a.x = p.x + R + 2;
    const b = put(g, 'rat', p.x, p.y + 2);
    g.lightDirty(); quiet(() => g.afterMove());
    assert.ok(g.visibleMonsters().includes(a), 'the old target is still in sight');
    const ui = new Fake(); ui.game = g; ui.after = () => {}; ui.startCast = () => assert.fail('nothing to aim at');
    const ha = a.hp, hb = b.hp;
    quiet(() => ui.castAgain());
    assert.equal(a.hp, ha, 'out of reach: not the old target');
    assert.ok(b.hp < hb, `${spell} hits the near one`);
  }
});

test('fixes-2: S opens the aim when its line cannot reach the target, and casts when it can', () => {
  class Fake {} installRitesUi(Fake);
  const run = (g) => { const ui = new Fake(); ui.game = g; ui.after = () => {}; let aimed = false; ui.startCast = () => { aimed = true; }; quiet(() => ui.castAgain()); return aimed; };
  const g = arena('fix-again-wall', 'wickwright'), p = g.player, lv = g.level;
  g.s.magic = { n: {}, last: { id: 'ember', x: p.x - 3, y: p.y, target: 9999 } }; // an earlier cast at something now gone
  for (let y = 14; y <= 24; y++) lv.tiles[idx(lv, p.x + 2, y)] = T.WALL;
  lv.version++; g.lightDirty();
  const rat = put(g, 'rat', p.x + 4, p.y); rat.hp = rat.maxHp = 50;
  p.status.mind = 50; quiet(() => g.afterMove()); // clarity: sensed through the wall, not in sight
  assert.ok(g.canSee(rat) && !g.inSight(rat)); // (since the sweep's P9, spellTargets lists only what the line reaches: not this rat)
  const oil = p.oil, turn = g.s.turn;
  assert.ok(run(g), 'the aim opens');
  assert.equal(p.oil, oil, 'no oil spent'); assert.equal(g.s.turn, turn, 'no turn spent'); assert.equal(rat.hp, 50);
  // A pillar the line clips: in sight, but the ember would hit stone.
  for (let y = 14; y <= 24; y++) lv.tiles[idx(lv, p.x + 2, y)] = T.FLOOR;
  rat.x = p.x + 3; rat.y = p.y - 2; lv.tiles[idx(lv, p.x + 2, p.y - 1)] = T.PILLAR;
  delete p.status.mind; lv.version++; g.lightDirty(); quiet(() => g.afterMove());
  const def = g.spellDef('ember');
  assert.ok(g.inSight(rat) && g.spellPath(def, rat.x, rat.y).target !== rat, 'in sight, out of the line');
  assert.ok(run(g), 'the aim opens past a corner'); assert.equal(p.oil, oil); assert.equal(rat.hp, 50);
  // One the line does reach is struck at once.
  lv.tiles[idx(lv, p.x + 2, p.y - 1)] = T.FLOOR; lv.version++; g.lightDirty(); quiet(() => g.afterMove());
  assert.equal(run(g), false, 'no aim');
  assert.ok(rat.hp < 50 && p.oil < oil, 'the ember strikes');
});

test('fixes-3: stone dug out of a lit lamp\'s ring, or a hole an older save kept, is lit for good', () => {
  const g = arena('fix-dig-ring', 'wanderer'), lv = g.level, p = g.player;
  lv.lit.fill(0);
  for (let y = 14; y <= 24; y++) lv.tiles[idx(lv, 33, y)] = T.WALL;
  lv.tiles[idx(lv, 30, 19)] = T.LAMP_DEAD; lv.lamp = { x: 30, y: 19, lit: false };
  p.x = 28; p.y = 19;
  quiet(() => g.lightLamp(lv.lamp));
  const i = idx(lv, 35, 19);
  assert.equal(lv.lit[i], 0, 'behind the wall when it caught');
  assert.equal(g.dig([[33, 19]]), 1);
  assert.equal(lv.lit[i], 1, 'dug open: the ring reaches it');
  // A shade there shows in the lamp's light.
  p.x = 37; p.y = 19;
  const m = g.spawn('shade', 35, 19, {}); m.asleep = true;
  quiet(() => g.afterMove({ quiet: true }));
  assert.ok(g.canSee(m), 'the shade is seen');
  m.hp = 0; quiet(() => g.afterMove({ quiet: true }));
  // An older save's hole is filled on load, and on coming back to the level.
  lv.lit[i] = 0;
  const h = reload(g);
  assert.equal(h.level.lit[i], 1, 'filled on load');
  h.level.lit[i] = 0;
  quiet(() => { h.enterLevel(5); h.enterLevel(4, { arrive: 'up' }); });
  assert.equal(h.level.lit[i], 1, 'filled on coming back');
});

test('faith-4: a fall does not move the wayside candles or the reliquary', () => {
  let diff = 0, n = 0;
  for (let i = 0; i < 8; i++) for (const depth of [3, 6, 9]) {
    const seed = `va-${i}`;
    const a = quiet(() => new Game(reg).newRun(seed, 'wanderer'));
    quiet(() => a.enterLevel(depth));
    const b = quiet(() => new Game(reg).newRun(seed, 'wanderer'));
    quiet(() => { b.enterLevel(depth - 1); b.enterLevel(depth, { fell: true }); });
    // The candles' niches must not depend on where you land (mapgen-1: nor may
    // anything else the arrival handlers place; no level is skipped).
    n++;
    if (JSON.stringify([a.level.votives, a.level.reliquary]) !== JSON.stringify([b.level.votives, b.level.reliquary])) diff++;
  }
  assert.ok(n >= 12, `levels compared: ${n}`);
  assert.equal(diff, 0);
});

test('mapgen-1: a new depth is made the same by the stairs, a fall, a recall or a climb', () => {
  // Spotted traps show as trap tiles, and what you spot depends on where you
  // stand: the lists of traps must match, not which of them you have seen.
  const snap = (g) => {
    const lv = g.level, trap = new Set((lv.traps || []).map((t) => idx(lv, t.x, t.y)));
    const o = {
      tiles: Array.from(lv.tiles, (t, i) => (trap.has(i) ? -1 : t)), traps: (lv.traps || []).map((t) => [t.x, t.y, t.kind]),
      lamp: lv.lamp && [lv.lamp.x, lv.lamp.y], wells: lv.inkWells || null, votives: [lv.votives || null, lv.reliquary || null],
      echo: lv.lastNight ? [lv.lastNight.x, lv.lastNight.y] : null, specials: (lv.specials || []).map((r) => [r.id, r.x, r.y]),
      monsters: g.s.monsters.filter((m) => m.hp > 0).map((m) => `${m.type}@${m.x},${m.y}`).sort(),
      items: g.s.items.map((it) => `${it.type}@${it.x},${it.y}`).sort(),
    };
    for (const k in o) o[k] = JSON.stringify(o[k]);
    return o;
  };
  const same = (a, b, what) => { for (const k in a) assert.ok(a[k] === b[k], `${what}: ${k} differs`); };
  let n = 0, landed = 0;
  for (let i = 0; i < 5; i++) for (const depth of [3, 5, 8, 11, 14]) {
    const seed = `mg1-${i}`;
    const go = (opts) => quiet(() => { const g = new Game(reg).newRun(seed, 'wanderer'); g.enterLevel(depth - 1); g.enterLevel(depth, opts); return g; });
    const base = snap(go({}));
    for (const opts of [{ fell: true }, { arrive: 'recall' }]) {
      const g = go(opts), p = g.player;
      same(snap(g), base, `${seed} depth ${depth} ${JSON.stringify(opts)}`);
      assert.ok(g.walkableAt(p.x, p.y) && !g.monsterAt(p.x, p.y), 'you land on open floor');
      if (p.x !== g.level.start.x || p.y !== g.level.start.y) landed++;
      n++;
    }
    // Climbing into a depth first seen from below: the same as walking down into it from below.
    const deep = () => { const g = new Game(reg).newRun(seed, 'wanderer'); g.enterLevel(depth + 1); return g; };
    if (depth < 14) same(snap(quiet(() => { const g = deep(); g.enterLevel(depth, { arrive: 'up' }); return g; })), snap(quiet(() => { const g = deep(); g.enterLevel(depth); return g; })), `${seed} depth ${depth} up`);
  }
  assert.ok(n >= 50 && landed >= 40, `arrivals ${n}, away from the start ${landed}`);
  // Traps in your light are still spotted on arrival, once the handlers are done.
  let lit = 0;
  for (let i = 0; i < 40 && lit < 2; i++) {
    const g = quiet(() => { const g = new Game(reg).newRun(`mg1-spot-${i}`, 'wanderer'); g.enterLevel(2); g.enterLevel(3, { fell: true }); return g; }), lv = g.level;
    for (const t of lv.traps) if (g.vis[idx(lv, t.x, t.y)]) { lit++; assert.ok(t.found && lv.tiles[idx(lv, t.x, t.y)] !== T.FLOOR, 'a trap in your light is spotted'); }
  }
  assert.ok(lit >= 2, `traps in the light on arrival: ${lit}`);
});

test('mapgen-1: a monster that fell ahead of you is not set down beside where you land', () => {
  // umbralArrive keeps it 3 steps off where you came in (levelStart's info.land),
  // not off lv.start, where the handlers hold you.
  let n = 0;
  for (let i = 0; i < 24; i++) for (const depth of [3, 6, 9]) {
    const seed = i < 20 ? `pf1-${i}` : `pf1-${i - 20 + 11}`; // pf1-11 depth 9 landed beside it
    const g = quiet(() => { const g = new Game(reg).newRun(seed, 'wanderer'); g.enterLevel(depth - 1); return g; });
    const m = g.spawn('rat', g.level.start.x + 1, g.level.start.y, { asleep: false });
    quiet(() => { g.fallTo(m, 'jump'); g.enterLevel(depth, { fell: true }); });
    const p = g.player, f = g.s.monsters.find((x) => x.fellIn && x.hp > 0);
    if (!f) continue;
    n++;
    assert.ok(dist(f.x, f.y, p.x, p.y) >= 3, `${seed} depth ${depth}: the rat that fell first is at ${f.x},${f.y}, you at ${p.x},${p.y}`);
  }
  assert.ok(n >= 40, `falls compared: ${n}`);
});

test('mapgen-1: grease is laid clear of where you fall into a Chandlers\' Ward depth', () => {
  let n = 0;
  for (const seed of ['gf1', 'gf3', 'gf14', 'gf19', 'st16', 'st20', 'gf0', 'gf2', 'gf4', 'gf5']) {
    const probe = quiet(() => new Game(reg).newRun(seed, 'wanderer'));
    for (let depth = 1; depth <= 14; depth++) {
      if (probe.districtFor(depth)?.hazard !== 'tallow') continue;
      for (const opts of [{ fell: true }, { arrive: 'recall' }]) {
        const go = (o) => quiet(() => { const g = new Game(reg).newRun(seed, 'wanderer'); g.enterLevel(depth - 1); g.enterLevel(depth, o); return g; });
        const g = go(opts), lv = g.level, p = g.player;
        if (!lv.greased) continue;
        n++;
        for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
          if (g.surfaceAt(x, y) === 'grease') assert.ok(dist(x, y, p.x, p.y) > GREASE.clear, `${seed} depth ${depth}: grease at ${x},${y}, you at ${p.x},${p.y}`);
        }
        // The rest of the level is laid as it is by the stairs: nothing moves to make room.
        const base = go({}).level;
        for (let i = 0; i < lv.w * lv.h; i++) if (lv.surf?.[i] && lv.surf[i] !== base.surf?.[i]) assert.fail(`${seed} depth ${depth}: grease at cell ${i} that the stairs do not lay`);
        assert.deepEqual([lv.inkWells || null, lv.lamp && [lv.lamp.x, lv.lamp.y], lv.votives || null], [base.inkWells || null, base.lamp && [base.lamp.x, base.lamp.y], base.votives || null], `${seed} depth ${depth}: the same wells, lamp and candles`);
      }
    }
  }
  assert.ok(n >= 10, `tallow arrivals: ${n}`);
});

test('mapgen-1: a fall into Rootward leaves your sight where you stand, and the start unseen', () => {
  // sealHollows works out sight (afterMove) while the handlers hold you at lv.start.
  let n = 0;
  for (const [seed, depth] of [['rf29', 14], ['rf2', 13], ...Array.from({ length: 30 }, (_, i) => [`rf${i + 40}`, 13 + (i % 2)])]) {
    const g = quiet(() => new Game(reg).newRun(seed, 'wanderer'));
    if (g.districtFor(depth)?.id !== 'rootward') continue;
    quiet(() => { g.enterLevel(depth - 1); g.enterLevel(depth, { fell: true }); });
    const lv = g.level, p = g.player, vis = Array.from(g.vis), si = idx(lv, lv.start.x, lv.start.y);
    const startSeen = lv.seen[si];
    quiet(() => g.afterMove({ quiet: true }));
    n++;
    assert.deepEqual(vis, Array.from(g.vis), `${seed} depth ${depth}: sight is from ${p.x},${p.y}`);
    if (!g.vis[si] && edist(p.x, p.y, lv.start.x, lv.start.y) > 12) assert.ok(!startSeen, `${seed} depth ${depth}: the start is not marked seen`);
  }
  assert.ok(n >= 10, `Rootward falls: ${n}`);
});

test('mapgen-2: a city lamp or a night well never buries a gutterlight', () => {
  for (const [seed, depth, id] of [['gu32', 11, 'gl-11-5'], ['gu20', 9, 'gl-9-0'], ['gu45', 9, 'gl-9-5']]) {
    const chronicle = { ...emptyChronicle(), night: 5, gutters: [{ id, depth, name: 'Mara Vell', night: 4, nights: 3, oil: 300, calling: 'wanderer' }] };
    const go = (opts) => quiet(() => { const g = new Game(reg).newRun(seed, 'wanderer', opts); g.enterLevel(depth - 1); g.enterLevel(depth); return g; });
    const g = go({ chronicle }), lv = g.level, q = lv.gutters[0];
    assert.ok(q, `${seed}: the gutterlight is set down`);
    assert.equal(lv.tiles[idx(lv, q.x, q.y)], T.FLOOR, `${seed}: on bare floor`);
    assert.ok(g.walkableAt(q.x, q.y), `${seed}: you can stand on it`);
    // The lamp and the wells stand where they would with no Chronicle at all.
    const bare = go({}).level;
    assert.deepEqual([lv.lamp && [lv.lamp.x, lv.lamp.y], lv.inkWells || null], [bare.lamp && [bare.lamp.x, bare.lamp.y], bare.inkWells || null], `${seed}: same lamp and wells`);
  }
});

test('mapgen-3: the Well-shaft bucket stacks onto a pile in the chest, as the chest does', () => {
  const send = (g, it) => { g.lmBucket(g.level.landmark); return quiet(() => g.choose(g.s.pendingChoice.options.findIndex((o) => o.id === it.id))); };
  const piles = (g, type) => g.s.town.stash.filter((x) => x.type === type).map((x) => x.qty);
  {
    const g = quiet(() => landmarkArena(reg, 'well_shaft', 'fix-bucket-a'));
    g.s.town ||= { stock: {}, stash: [], trips: 0 };
    g.s.town.stash.push(g.makeItem('p_heal', { qty: 2 }));
    const it = g.makeItem('p_heal', { qty: 3 }); g.player.inv.push(it);
    assert.ok(send(g, it));
    assert.deepEqual(piles(g, 'p_heal'), [5], 'one pile');
  }
  {
    const g = quiet(() => landmarkArena(reg, 'well_shaft', 'fix-bucket-b'));
    g.s.town ||= { stock: {}, stash: [], trips: 0 };
    g.s.town.stash.push(g.makeItem('p_heal', { qty: 2 }));
    while (g.s.town.stash.length < STASH_MAX) g.s.town.stash.push(g.makeItem('dagger'));
    const it = g.makeItem('p_heal', { qty: 1 }); g.player.inv.push(it);
    assert.ok(send(g, it), 'a full chest still takes what stacks');
    assert.ok(!g.player.inv.includes(it));
    assert.deepEqual(piles(g, 'p_heal'), [3]);
    assert.equal(g.s.town.stash.length, STASH_MAX);
  }
  {
    const g = quiet(() => landmarkArena(reg, 'well_shaft', 'fix-bucket-c'));
    g.s.town ||= { stock: {}, stash: [], trips: 0 };
    while (g.s.town.stash.length < STASH_MAX) g.s.town.stash.push(g.makeItem('dagger'));
    const blade = g.makeItem('dagger'); g.player.inv.push(blade);
    const n0 = g.s.log.length;
    assert.equal(send(g, blade), false, 'a full chest takes no new pile');
    assert.ok(g.player.inv.includes(blade));
    assert.match(g.s.log.slice(n0).map((l) => l.text).join(' '), /chest at home is full/);
  }
});

test('fixes-1: the restock\'s random fill never adds to a stack you sold unidentified', () => {
  const g = newGame('fix-restock-fill');
  const shop = reg.shops.find((x) => x.id === 'alchemist');
  const door = g.level.shops.find((x) => x.id === 'alchemist');
  g.player.x = door.x; g.player.y = door.y; quiet(() => g.openShop(door.x, door.y));
  const d = reg.items.find((x) => x.kind === 'potion' && x.freq > 0 && shop.sells(x) && !g.isKnown({ type: x.id }) && x.depth[0] <= g.stockDepth());
  const type = d.id, st = () => g.s.town.stock.alchemist;
  g.s.town.stock.alchemist = st().filter((x) => x.type !== type);
  const it = g.makeItem(type, { qty: 1 }); g.player.inv.push(it);
  quiet(() => g.sell('alchemist', it.id));
  const standing = new Set([...(shop.always || []).map((a) => a.id), ...reg.items.filter((x) => [].concat(x.shop || []).includes('alchemist')).map((x) => x.id)]);
  g.s.town.stock.alchemist = st().filter((x) => standing.has(x.type) || x.type === type);
  // The fill's first pick is the type you sold; nothing is retired.
  const pick = g.rng.weighted.bind(g.rng); let first = true;
  g.rng.weighted = (pool, f) => (first ? ((first = false), pool.find((x) => x.id === type)) : pick(pool, f));
  g.rng.chance = () => false;
  g.restockShop(shop);
  const mine = st().filter((x) => x.type === type && x.fromYou);
  assert.deepEqual(mine.map((x) => x.qty), [1], 'your stack is as you left it');
  // The shop's own stack of it, once it has one, still grows.
  g.s.town.stock.alchemist = st().filter((x) => standing.has(x.type) || x.type === type);
  const own = g.makeItem(type, { qty: 1 }); st().push(own);
  first = true; g.restockShop(shop);
  assert.equal(own.qty, 2);
  assert.deepEqual(st().filter((x) => x.type === type && x.fromYou).map((x) => x.qty), [1]);
});

test('faith-5: Ember Dart on one at peace strikes nothing and does not stir it', () => {
  const g = arena('fix-ember', 'wickwright'), p = g.player;
  const id = Object.keys(g.reg.monster).find((k) => g.reg.monster[k].remnant);
  const m = put(g, id, p.x + 3, p.y);
  m.peaceful = true; m.remnant = 'x'; m.hunting = false;
  const hp = m.hp;
  assert.ok(quiet(() => g.cast('ember', m.x, m.y)));
  assert.equal(m.hp, hp);
  assert.equal(m.hunting, false);
  assert.ok(!g.s.log.some((l) => /The ember strikes/.test(l.text)));
  assert.ok(g.s.log.some((l) => /spends itself/.test(l.text)));
});

test('long-1: on Today\'s descent the Warden and the cantor remember nobody', () => {
  const chronicle = { ...emptyChronicle(), wardenMemory: ['sellsword', 'wanderer'] };
  const g = quiet(() => new Game(reg).newRun('daily-2026-12-13', 'shade', { chronicle }));
  assert.ok(g.s.daily);
  quiet(() => g.parleyGive({ do: 'warden' }, null));
  assert.match(g.s.log[g.s.log.length - 1].text, /remembers nobody/);
  quiet(() => g.enterLevel(15));
  const w = g.warden();
  assert.deepEqual(w.remembers, []);
  assert.deepEqual(w.memory, {});
  // A night of your own still remembers.
  const h = quiet(() => new Game(reg).newRun('fix-not-daily', 'shade', { chronicle }));
  quiet(() => h.enterLevel(15));
  assert.equal(h.warden().remembers.length, 2);
});

test('long-2: a Chronicle with a "__proto__" monster page cannot write onto every object', () => {
  const text = '{"v":5,"monsters":{"__proto__":{"seen":3,"slain":2},"rat":{"seen":1}}}';
  const r = readChronicleText(text);
  assert.equal(({}).seen, undefined);
  assert.equal(({}).slain, undefined);
  assert.deepEqual(Object.keys(r.chron.monsters), ['rat']);
  const x = readExport(JSON.stringify({ format: 'lanternfall-export', version: 1, chronicle: JSON.parse(text), settings: {} }));
  assert.ok(x.ok !== false);
  assert.equal(({}).seen, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(Object.prototype, 'seen'), false);
});

// ---------- UI batch ----------

// Just enough of a page for UI code to run in Node: every id is an element that
// remembers its listeners, attributes and classes.
function fakeEl() {
  const attrs = new Map(), cls = new Set();
  return {
    listeners: {}, dataset: {}, style: { setProperty() {} }, hidden: false, innerHTML: '', textContent: '', parentElement: null,
    addEventListener(t, f) { this.listeners[t] = f; }, removeEventListener() {},
    setAttribute: (k, v) => attrs.set(k, String(v)), getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    removeAttribute: (k) => attrs.delete(k), hasAttribute: (k) => attrs.has(k),
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on = !cls.has(c)) => (on ? cls.add(c) : cls.delete(c), on) },
    appendChild() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, contains: () => false,
  };
}
function withPage(fn, extra = {}) {
  const was = { document: globalThis.document, add: globalThis.addEventListener, ro: globalThis.ResizeObserver };
  const els = new Map();
  globalThis.document = {
    getElementById: (id) => { if (!els.has(id)) els.set(id, fakeEl()); return els.get(id); },
    querySelector: () => null, querySelectorAll: () => [], activeElement: null, addEventListener() {},
    createElement: () => fakeEl(), head: { appendChild() {} }, ...extra,
  };
  globalThis.addEventListener = () => {};
  globalThis.ResizeObserver = class { observe() {} };
  try { return fn(els); } finally { globalThis.document = was.document; globalThis.addEventListener = was.add; globalThis.ResizeObserver = was.ro; }
}
// A UI with no page behind it, whose timers wait in a queue the test runs by hand.
function bareUi(g) {
  const ui = Object.create(UI.prototype);
  ui.reg = reg; ui.game = g; ui.meta = { sound: true, zoom: 26 };
  ui.r = { setGame() {}, reduced: false }; ui.after = () => {}; ui.banner = () => {};
  return ui;
}
function withTimers(fn) {
  const was = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  const q = new Map(); let n = 0;
  globalThis.setTimeout = (f) => { q.set(++n, f); return n; };
  globalThis.clearTimeout = (id) => q.delete(id);
  const runAll = (times) => { for (let k = 0; k < times; k++) { const due = [...q]; q.clear(); for (const [, f] of due) f(); } };
  try { return fn(runAll); } finally { globalThis.setTimeout = was.set; globalThis.clearTimeout = was.clear; }
}

test('ui-1: a new automatic action ends the one running; one step loop at a time', () => {
  const g = newGame('ui1'), ui = bareUi(g), calls = [];
  let ended = 0;
  withTimers((runAll) => {
    ui.runAuto(() => { calls.push('travel'); return null; }, 'Travelling', () => ended++);
    runAll(2);
    ui.runAuto(() => { calls.push('chase'); return null; }, null);
    assert.equal(ended, 1, 'the old action ended (its onEnd ran)');
    calls.length = 0;
    runAll(4);
    assert.deepEqual(calls, ['chase', 'chase', 'chase', 'chase'], 'only the new loop steps');
    // A new game stops a loop running on the old one.
    ui.setGame(newGame('ui1b'));
    assert.equal(ui.auto, null);
    calls.length = 0; runAll(3);
    assert.deepEqual(calls, []);
  });
});

test('ui-1: Help, Menu and the side panel\'s rows stop an automatic action before they act', () => {
  withPage((els) => {
    const g = newGame('ui1c'), ui = bareUi(g), did = [];
    ui.showHelp = () => did.push(['help', !!ui.auto]);
    ui.showTitle = () => did.push(['title', !!ui.auto]);
    ui.showInventory = () => did.push(['inv', !!ui.auto]);
    ui.clickMonster = () => did.push(['mon', !!ui.auto]);
    ui.showCharacter = () => did.push(['char', !!ui.auto]);
    ui.bind();
    const target = (sel) => ({ closest: (q) => (q.split(',').map((x) => x.trim()).includes(sel) ? { dataset: { item: '1', mon: '1' } } : null) });
    const acts = [() => els.get('b-help').onclick(), () => els.get('b-menu').onclick(),
      () => els.get('side').listeners.click({ target: target('[data-item]') }),
      () => els.get('side').listeners.click({ target: target('[data-mon]') }),
      () => els.get('side').listeners.click({ target: target('#v-attrs') })];
    withTimers(() => {
      for (const act of acts) { ui.runAuto(() => null, 'Exploring'); act(); }
    });
    assert.deepEqual(did, [['help', false], ['title', false], ['inv', false], ['mon', false], ['char', false]]);
  });
});

test('ui-2: with no live game, a click outside a title sheet shows the title, not an empty page', () => {
  withPage((els) => {
    const ui = bareUi(null), did = [];
    ui.closeModal = () => did.push('close'); ui.showTitle = () => did.push('title');
    ui.bind();
    const click = () => els.get('modal').listeners.click({ target: { id: 'modal' } });
    ui.modalClosable = true;
    click();
    ui.game = quiet(() => newGame('ui2')); ui.game.s.over = true;
    click();
    ui.game.s.over = false;
    click();
    ui.modalClosable = false;
    click();
    assert.deepEqual(did, ['title', 'title', 'close']);
  });
});

test('ui-3: the What\'s new card\'s guided descent is guided for a returning player', () => {
  withPage((els) => {
    const ui = bareUi(null);
    ui.chronicle = () => ({ totals: { runs: 3 }, records: [] });
    ui.guideOff = () => false;
    let guided = null, drawn = false;
    // The title screen as the guide's wrapper leaves it: wantGuide cleared, then New descent there.
    ui.showTitle = function () { this.wantGuide = false; drawn = true; };
    const get = document.getElementById;
    globalThis.document.getElementById = (id) => (id === 't-new' ? (drawn ? { click: () => { guided = ui.guidedNext(); } } : null) : get(id));
    ui.startGuided();
    assert.equal(guided, true);
  });
});

test('ui-4: on dry land the lantern button no longer says the shutter cannot open in the water', () => {
  class F { renderSide() {} }
  withPage((els) => {
    installWaterglassUi(F);
    const label = els.get('lantern-label') || document.getElementById('lantern-label'), btn = fakeEl();
    label.parentElement = btn;
    let wet = true;
    const ui = Object.create(F.prototype);
    ui.game = { player: { lantern: false }, s: { depth: 6 }, inCanal: () => wet };
    ui.renderSide();
    assert.match(btn.getAttribute('title'), /in the water/);
    // The HUD tips move a title into data-tip and aria-description on hover (src/ui-tips.js).
    btn.dataset.tip = btn.getAttribute('title'); btn.setAttribute('aria-description', btn.dataset.tip); btn.removeAttribute('title');
    // A key change while swimming: relabelKeys (src/ui-keys.js) keeps the title in data-key-title.
    btn.dataset.keyTitle = btn.dataset.tip;
    wet = false;
    ui.renderSide();
    assert.equal(btn.getAttribute('title'), null);
    assert.equal(btn.dataset.tip, undefined);
    assert.equal(btn.getAttribute('aria-description'), null);
    assert.equal(btn.dataset.keyTitle, undefined);
  });
  // The real relabelKeys on dry land then has nothing to put back.
  withPage((els) => {
    const label = els.get('lantern-label') || document.getElementById('lantern-label'), btn = fakeEl();
    label.parentElement = btn;
    btn.dataset = {};
    const all = (sel) => (sel.includes('data-key-title') && btn.dataset.keyTitle != null) || (sel.includes('button[title]') && btn.hasAttribute('title')) ? [btn] : [];
    globalThis.document.querySelectorAll = all;
    let wet = true;
    const ui = bareUi(null);
    ui.meta = { ...ui.meta, keys: bindKey({}, 'z', 'rest', KEYMAP).ov };
    ui.game = { player: { lantern: false }, s: { depth: 6 }, inCanal: () => wet };
    // Only the swim wrapper is under test here: a stand-in base for the rest of the side panel.
    class G { renderSide() {} }
    installWaterglassUi(G);
    const swim = G.prototype.renderSide;
    swim.call(ui); ui.relabelKeys();
    assert.match(btn.dataset.keyTitle, /in the water/);
    wet = false;
    swim.call(ui); ui.relabelKeys();
    assert.equal(btn.getAttribute('title'), null);
  });
});

test('ui-5: the arrival card lets through the keys that move or wait now, after key changes', () => {
  const ui = Object.create(UI.prototype);
  ui.meta = { keys: bindKey({}, 'd', 'dir:e', KEYMAP).ov };
  assert.deepEqual(ui.dirs.d, [1, 0]);
  assert.equal(ui.keymap.l, 'setdown');
  const pass = (key, code = '') => cardPassKey({ key, code }, ui.keymap, ui.dirs);
  assert.ok(pass('d'), 'd now moves right');
  assert.ok(!pass('l'), 'l now sets the lantern down');
  assert.ok(pass('ArrowRight') && pass('h') && pass('.') && pass('End', 'Numpad1'));
  // With the default keys, the same keys pass as before (and Space, which waits).
  const d = Object.create(UI.prototype); d.meta = {};
  for (const key of ['h', 'j', 'k', 'l', 'y', 'u', 'b', 'n', '.', '5', 'D', 'ArrowUp', 'Home', 'PageDown', ' ']) assert.ok(cardPassKey({ key, code: '' }, d.keymap, d.dirs), key);
  for (const key of ['i', 'q', 'Escape', 'Enter', 'H', '>', 'd', 'x']) assert.ok(!cardPassKey({ key, code: '' }, d.keymap, d.dirs), key);
  assert.ok(!cardPassKey({ key: 'h', code: '', ctrlKey: true }, d.keymap, d.dirs));
});

test('ui-5: the real arrival card passes the player\'s keys to the game', () => {
  const plate = fakeEl();
  withPage(() => {
    let onKey = null;
    globalThis.addEventListener = (t, f) => { if (t === 'keydown') onKey = f; };
    const was = { raf: globalThis.requestAnimationFrame, rm: globalThis.removeEventListener };
    globalThis.requestAnimationFrame = () => 0;
    globalThis.removeEventListener = () => {};
    try {
      withTimers(() => {
        const ui = bareUi(null);
        ui.meta.keys = bindKey({}, 'd', 'dir:e', KEYMAP).ov;
        const press = (key) => {
          ui.showDistrictCard({ district: 'x', title: 'T', sub: 'S', depth: 2 });
          assert.ok(onKey, 'the card listens for keys');
          let stopped = 0;
          onKey({ key, code: '', preventDefault: () => stopped++, stopImmediatePropagation: () => stopped++ });
          onKey = null;
          return stopped === 0;
        };
        assert.ok(press('d'), 'd (now a move) goes through');
        assert.ok(!press('l'), 'l (now set down) is kept from the game');
      });
    } finally { globalThis.requestAnimationFrame = was.raf; globalThis.removeEventListener = was.rm; }
  }, { createElement: () => Object.assign(fakeEl(), { querySelector: () => plate, remove() {} }) });
});

test('ui-6: reloading from storage (Import, Undo import) relabels the action bar\'s keys', () => {
  withPage(() => {
    const ui = bareUi(null);
    ui.sfx = null; ui.applyMotion = () => {}; ui.applyFontSize = () => {};
    let relabelled = 0;
    ui.relabelKeys = () => relabelled++;
    ui.soundLabel = () => {}; ui.clearPanels = () => {};
    ui.reloadFromStore();
    assert.equal(relabelled, 1);
  });
});

test('ui-7: the character sheet keeps an aim, as Help does', () => {
  withPage(() => {
    const g = newGame('ui7'), ui = bareUi(g);
    let ended = 0;
    ui.targeting = { kind: 'throw' }; ui.endTarget = () => { ended++; ui.targeting = null; };
    ui.openModal = () => {};
    ui.showCharacter();
    assert.equal(ended, 0);
    assert.equal(ui.targeting?.kind, 'throw');
  });
});

test('mastery-1: the character sheet tells the kit carried, keeping the calling\'s ability where the kit\'s words leave it out', () => {
  withPage(() => {
    const sheet = (calling, loadout) => {
      const g = quiet(() => new Game(reg).newRun('mastery1', { calling, ...(loadout ? { loadout } : {}) })), ui = bareUi(g);
      let html = '';
      ui.openModal = (h) => { html = h; };
      ui.showCharacter();
      return html.replace(/&#39;|&rsquo;|&amp;/g, (m) => ({ '&#39;': "'", '&rsquo;': '\u2019', '&amp;': '&' })[m]);
    };
    const scout = sheet('wanderer', 'scout'), lo = (c, id) => reg.calling[c].loadouts.find((x) => x.id === id);
    assert.ok(scout.includes('Wanderer (Scout)</h3>'), 'the kit by name');
    assert.ok(scout.includes(lo('wanderer', 'scout').desc), 'the Scout\'s own gear');
    assert.ok(!scout.includes(reg.calling.wanderer.desc), 'not the standard kit\'s');
    const runner = sheet('shade', 'gloamrunner');
    assert.ok(runner.includes(`${reg.calling.shade.ability} ${lo('shade', 'gloamrunner').desc}`), 'Knocks softly (q), then the kit');
    for (const [c, k] of [['wickwright', 'brandbearer'], ['votary', 'pilgrim']]) assert.ok(sheet(c, k).includes(reg.calling[c].ability), `${c}: its ability`);
    assert.ok(!sheet('archivist', 'courier').includes('Knows every scroll on sight. Knows'), 'said once');
    const std = sheet('shade', null);
    assert.ok(std.includes(`Night walker</h3><p class="k">${reg.calling.shade.desc}`), 'the standard kit as before');
  });
});

test('ui-8: the pack sheet marks the relic\'s own row, not the row at its place in the pack', () => {
  const g = newGame('ui8'), p = g.player;
  const blade = g.makeItem('r_blade'), potion = g.makeItem('p_heal');
  p.inv.push(blade, potion);
  assert.ok(g.isRelic(blade));
  // The rows as the sheet lists them: worn first, then by kind. A row's data-i is its place in that list.
  const list = Object.create(UI.prototype).inUseFirst.call({ game: g }, p.inv.slice());
  assert.notEqual(list.indexOf(blade), p.inv.indexOf(blade), 'the test needs the two orders to differ');
  const html = (() => {
    let out = '';
    withPage(() => {
      const ui = bareUi(g); ui.openModal = () => {}; ui.groupedRows = (l, row) => l.map(row).join('');
      const sheet = document.getElementById('sheet');
      Object.defineProperty(sheet, 'innerHTML', { set: (v) => { out = v; }, get: () => out });
      ui.showInventory('use', blade.id);
    });
    return out;
  })();
  const rows = [...html.matchAll(/class="row([^"]*)" data-i="(\d+)" data-id="(\d+)"/g)].map((m) => {
    const el = fakeEl(); el.dataset.i = m[2]; el.dataset.id = m[3]; if (m[1].includes('sel')) el.classList.add('sel'); return el;
  });
  assert.equal(rows.length, p.inv.length);
  const h3 = fakeEl();
  withPage(() => {
    const ui = bareUi(g); ui.r.hover = null;
    ui.markLegends();
  }, {
    querySelectorAll: (q) => (q === '#sheet .inv .row[data-i]' ? rows : []),
    querySelector: (q) => (q === '#sheet .inv .row.sel' ? rows.find((r) => r.classList.contains('sel')) : q === '#sheet .inv .detail h3' ? h3 : null),
  });
  const marked = rows.filter((r) => r.classList.contains('relic')).map((r) => Number(r.dataset.id));
  assert.deepEqual(marked, [blade.id]);
  assert.ok(h3.classList.contains('relic'), 'the chosen relic\'s heading is marked');
});

// ---------- render batch ----------

// A 2D canvas that records draw calls ([name, ...args, fillStyle]) and, like a
// browser's, throws on a radial gradient with a negative or non-finite radius.
function recCanvas(w = 1200, h = 800, calls = null) {
  const state = { font: '10px x', fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1, textAlign: 'start', textBaseline: 'alphabetic', lineCap: 'butt', lineJoin: 'miter', lineDashOffset: 0 };
  const stack = [], grad = { addColorStop() {} };
  const methods = {
    save: () => stack.push({ ...state }), restore: () => Object.assign(state, stack.pop() || {}),
    measureText: (t) => ({ width: String(t).length * 7 }), getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    createLinearGradient: () => grad,
    createRadialGradient: (...a) => {
      if (!a.every(Number.isFinite)) throw new TypeError('createRadialGradient: non-finite value');
      if (a[2] < 0 || a[5] < 0) throw new RangeError('createRadialGradient: radius less than 0');
      return grad;
    },
  };
  const canvas = { width: w, height: h, getBoundingClientRect: () => ({ width: w, height: h, left: 0, top: 0 }) };
  const ctx = new Proxy(state, {
    get(t, k) {
      if (k === 'canvas') return canvas;
      if (k in methods) return methods[k];
      if (k in t) return t[k];
      return (...a) => { calls?.push([k, ...a, t.fillStyle]); };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  canvas.getContext = () => ctx;
  return canvas;
}
function withCanvas(fn) {
  const was = { document: globalThis.document, window: globalThis.window };
  globalThis.window = { devicePixelRatio: 1 };
  globalThis.document = { documentElement: { dataset: {} }, createElement: () => recCanvas(1, 1) };
  try { return fn(); } finally { globalThis.document = was.document; globalThis.window = was.window; }
}
const newRenderer = (g, calls = null) => { const r = new Renderer(recCanvas(1200, 800, calls)); r.reduced = true; r.setGame(g); r.consume(g.fx); g.fx.length = 0; return r; };

test('render-1: a lit lantern that gear takes below no reach still draws, frame after frame', () => {
  const g = newGame('fix-neglight'), p = g.player;
  quiet(() => g.enterLevel(3));
  for (const [type, o] of [['token_gloam'], ['gloamsteel', { affix: 'gloaming' }], ['inkcloak', { affix: 'sooty' }], ['lens_smoked']]) {
    const it = g.makeItem(type, o); it.known = true; p.inv.push(it); quiet(() => g.toggleEquip(it.id, true));
  }
  quiet(() => g.setDial(2, true));
  const st = g.stats();
  assert.equal(st.lit, true);
  assert.ok(st.light < 0, `the gear takes the lit lantern below nothing (light ${st.light})`);
  const warned = [];
  const w0 = console.warn; console.warn = (...a) => warned.push(a.join(' '));
  try {
    withCanvas(() => {
      const r = newRenderer(g);
      for (let k = 0; k < 3; k++) r.frame();
      // A mod's own flash pushed without a radius draws nothing rather than throwing.
      r.consume([{ t: 'flash', x: p.x, y: p.y }]);
      r.frame();
    });
  } finally { console.warn = w0; }
  assert.deepEqual(warned.filter((t) => /atmos/.test(t)), [], 'the fog and the flame keep painting');
});

test('render-1: the frame loop asks for its next frame even when one frame throws', () => {
  const queue = [], errs = [];
  const was = { raf: globalThis.requestAnimationFrame, mo: globalThis.MutationObserver, win: globalThis.window, err: console.error };
  globalThis.requestAnimationFrame = (f) => queue.push(f);
  globalThis.MutationObserver = class { observe() {} };
  globalThis.window = { devicePixelRatio: 1, addEventListener() {} };
  try {
    withPage((els) => {
      els.set('map', Object.assign(recCanvas(), { addEventListener() {}, style: {}, dataset: {}, setAttribute() {} }));
      const ui = new UI(reg);
      assert.equal(queue.length, 1);
      ui.r.frame = () => { throw new Error('a bad frame'); };
      console.error = (...a) => errs.push(a);
      for (let k = 0; k < 3; k++) queue.shift()();
      assert.equal(queue.length, 1, 'the next frame is still asked for');
      assert.equal(errs.length, 1, 'the error is logged once');
    }, { documentElement: fakeEl(), body: fakeEl() });
  } finally {
    globalThis.requestAnimationFrame = was.raf; globalThis.MutationObserver = was.mo; globalThis.window = was.win; console.error = was.err;
  }
});

test('render-2: blows, misses and deaths out of sight are marked hidden and not drawn over the dark', () => {
  const g = newGame('fix-darkfloat'), p = g.player;
  quiet(() => g.enterLevel(5));
  const lv = g.level;
  const foes = g.s.monsters.filter((m) => m.hp > 0 && !g.mdef(m).townsfolk && !g.mdef(m).boss);
  const unseen = foes.find((m) => !g.canSee(m));
  assert.ok(unseen, 'the test needs a monster out of sight');
  g.fx.length = 0;
  unseen.hp = 50; quiet(() => g.damage(unseen, 3, 'burning'));
  const dmg = g.fx.find((e) => e.t === 'dmg');
  assert.equal(dmg.hidden, true);
  quiet(() => g.damage(unseen, 99, 'fire'));
  assert.equal(g.fx.find((e) => e.t === 'death')?.hidden, true);
  // Under a potion of clarity every monster on the level is sensed, and its numbers show.
  const other = foes.find((m) => m !== unseen && m.hp > 0 && !g.canSee(m));
  if (other) {
    p.status.mind = 20; g.fx.length = 0;
    other.hp = 50; quiet(() => g.damage(other, 2, 'poison'));
    assert.equal(g.fx.find((e) => e.t === 'dmg').hidden, false);
    delete p.status.mind;
  }
  // Damage to you always shows.
  g.fx.length = 0; p.hp = 50; quiet(() => g.damage(p, 1, 'poison'));
  assert.equal(g.fx.find((e) => e.t === 'dmg').hidden, false);
  withCanvas(() => {
    const r = newRenderer(g), at = { x: unseen.x, y: unseen.y };
    assert.ok(!g.vis[idx(lv, at.x, at.y)]);
    r.floats = []; r.parts = [];
    r.consume([{ t: 'dmg', ...at, n: 4, kind: 'fire', hidden: true }, { t: 'miss', ...at, hidden: true }, { t: 'heal', ...at, n: 2, hidden: true }, { t: 'death', ...at, colour: '#f00', hidden: true }]);
    assert.deepEqual(r.floats, []); assert.deepEqual(r.parts, []);
    // Unmarked fx (a mod's, say) still draw.
    r.consume([{ t: 'dmg', ...at, n: 4, kind: 'fire' }]);
    assert.deepEqual(r.floats.map((f) => f.text), ['4']);
  });
});

test('render-3: a unique in view on arrival keeps its flare and its name (the level marker comes first)', () => {
  const g = newGame('lvfx11');
  for (let d = 1; d <= 11; d++) { quiet(() => g.enterLevel(d)); g.fx.length = 0; }
  quiet(() => g.enterLevel(12));
  const ts = g.fx.map((e) => e.t);
  assert.ok(ts.includes('unique'), 'the test needs a unique in view on arrival');
  assert.ok(ts.indexOf('level') < ts.indexOf('unique'), ts.join());
  withCanvas(() => {
    const r = new Renderer(recCanvas()); r.setGame(g);
    r.consume(g.fx);
    assert.ok(r.floats.some((f) => f.text === 'the Lampless Abbess'), 'its name floats over it');
    assert.ok(r.flashes.length >= 1, 'its flare shows');
  });
  // What happened on the old map is still dropped: a marker comes after it.
  g.fx.length = 0; g.fx.push({ t: 'dmg', x: 1, y: 1, n: 5, player: true });
  quiet(() => g.enterLevel(13));
  assert.ok(g.fx.findIndex((e) => e.t === 'level') > 0);
});

test('render-3: arrival effects drawn by the chronicle and codex wrappers survive the level marker', () => {
  installChronicleRender(Renderer); installCodexRender(Renderer);
  const g = newGame('fix-wrapwipe');
  quiet(() => g.enterLevel(1));
  // A death on depth 9 left the 'way-down' memory: above it, the flame leans to the stairs.
  g.s.memories = [{ id: 'way-down', rec: { depth: 9 }, apply: { tiles: 6, turns: 30 } }];
  g.fx.length = 0;
  quiet(() => g.enterLevel(2));
  const ts = g.fx.map((e) => e.t);
  assert.ok(ts.includes('ember') && ts.indexOf('level') < ts.indexOf('ember'), ts.join());
  withCanvas(() => {
    const r = new Renderer(recCanvas()); r.setGame(g);
    r.parts = []; r.flashes = [];
    r.consume(g.fx);
    assert.ok(r.parts.length > 0, 'the ember trail sparks on arrival');
    assert.equal(g.fx.length, 0, 'the batch is still consumed');
    r.parts = []; r.flashes = [];
    r.consume([{ t: 'level' }, { t: 'echoShimmer', x: 3, y: 3 }]);
    assert.equal(r.flashes.length, 1, 'the echo shimmers on arrival');
    // What came before the marker is the old map's: not drawn.
    r.parts = []; r.flashes = [];
    r.consume([{ t: 'gutter', act: 'oil', x: 2, y: 2 }, { t: 'echoShimmer', x: 3, y: 3 }, { t: 'level' }]);
    assert.deepEqual([r.parts.length, r.flashes.length], [0, 0]);
  });
});

test('render-4: the terrain layer is kept through a turn that leaves sight as it was, and rebuilt when sight changes', () => {
  const g = newGame('fix-layer'), p = g.player;
  quiet(() => g.enterLevel(2));
  withCanvas(() => {
    const r = newRenderer(g);
    r.frame();
    const first = r.layer;
    assert.ok(first, 'a layer is cached');
    for (let k = 0; k < 4; k++) {
      const before = Array.from(g.vis);
      quiet(() => g.afterMove({ quiet: true }));
      if (Array.from(g.vis).join() !== before.join()) continue;
      r.frame();
      assert.equal(r.layer, first, 'no rebuild when sight holds the same cells');
    }
    // Step somewhere the view changes: the layer follows.
    const step = N4.find(([dx, dy]) => g.walkableAt(p.x + dx, p.y + dy) && !g.monsterAt(p.x + dx, p.y + dy));
    const was = Array.from(g.vis).join();
    p.x += step[0]; p.y += step[1]; quiet(() => g.afterMove({ quiet: true }));
    assert.notEqual(Array.from(g.vis).join(), was, 'the step changes what is in sight');
    r.frame();
    assert.notEqual(r.layer, first, 'rebuilt for the new sight');
  });
});

test('render-5: a monster in sight on ink still shows on the minimap', () => {
  const g = newGame('fix-mini'), p = g.player;
  quiet(() => g.enterLevel(4));
  const lv = g.level;
  g.inkOn = () => true; // the Inkdark's ink, whatever the level
  const m = g.s.monsters.find((q) => q.hp > 0 && !q.disguised && !g.mdef(q).townsfolk);
  let spot = null;
  for (let y = 1; y < lv.h - 1 && !spot; y++) for (let x = 1; x < lv.w - 1 && !spot; x++) if (lv.tiles[idx(lv, x, y)] === T.FLOOR && !g.monsterAt(x, y) && !(x === p.x && y === p.y)) spot = { x, y };
  m.x = spot.x; m.y = spot.y;
  const i = idx(lv, spot.x, spot.y);
  lv.seen[i] = 1;
  lv.ink ||= new Array(lv.w * lv.h).fill(0); lv.ink[i] = 1; lv.inkN = (lv.inkN || 0) + 1;
  p.status.mind = 40;
  assert.ok(g.canSee(m));
  const calls = [];
  withCanvas(() => {
    const r = newRenderer(g);
    const mini = recCanvas(216, 120, calls);
    r.minimap(mini);
    const s = Math.max(1, Math.floor(216 / lv.w));
    const over = calls.filter((c) => c[0] === 'fillRect' && c[1] <= m.x * s && c[1] + c[3] > m.x * s && c[2] <= m.y * s && c[2] + c[4] > m.y * s);
    assert.ok(over.length >= 3);
    assert.equal(over.at(-1)[5], g.mdef(m).colour, `last fill over the monster: ${over.map((c) => c[5]).join(' -> ')}`);
  });
});

test('render-5: the chronicle\'s gutterlights and walk mark do not hide a monster or you on the minimap', () => {
  installChronicleRender(Renderer);
  const g = newGame('fix-mini-gutter'), p = g.player;
  quiet(() => g.enterLevel(3));
  const lv = g.level;
  const m = g.s.monsters.find((q) => q.hp > 0 && !q.disguised && !g.mdef(q).townsfolk);
  let spot = null;
  for (let y = 1; y < lv.h - 1 && !spot; y++) for (let x = 1; x < lv.w - 1 && !spot; x++) if (lv.tiles[idx(lv, x, y)] === T.FLOOR && !g.monsterAt(x, y) && !(x === p.x && y === p.y)) spot = { x, y };
  m.x = spot.x; m.y = spot.y;
  lv.seen[idx(lv, spot.x, spot.y)] = 1; lv.seen[idx(lv, p.x, p.y)] = 1;
  lv.gutters = [{ x: p.x, y: p.y, state: 'lit' }, { x: m.x, y: m.y, state: 'lit' }];
  g.walkMark = () => ({ x: m.x, y: m.y });
  p.status.mind = 40;
  assert.ok(g.canSee(m));
  const calls = [];
  withCanvas(() => {
    const r = newRenderer(g);
    r.minimap(recCanvas(216, 120, calls));
    const s = Math.max(1, Math.floor(216 / lv.w));
    const over = (x, y) => calls.filter((c) => c[0] === 'fillRect' && c[1] <= x * s && c[1] + c[3] > x * s && c[2] <= y * s && c[2] + c[4] > y * s).map((c) => c[5]);
    assert.ok(over(m.x, m.y).includes('#ffb347'), 'the gutterlight is drawn');
    assert.equal(over(m.x, m.y).at(-1), g.mdef(m).colour, over(m.x, m.y).join(' -> '));
    assert.equal(over(p.x, p.y).at(-1), '#fff', over(p.x, p.y).join(' -> '));
  });
});

test('render-7: the patch cleared under a monster is the district\'s ground colour, as drawn under it', () => {
  const g = newGame('fix-clear'), p = g.player;
  quiet(() => g.enterLevel(6));
  const lv = g.level;
  const [dx, dy] = N4.find(([dx, dy]) => lv.tiles[idx(lv, p.x + dx, p.y + dy)] === T.FLOOR && !g.monsterAt(p.x + dx, p.y + dy));
  const at = { x: p.x + dx, y: p.y + dy };
  assert.notDeepEqual(districtLook(lv, T.FLOOR, LOOK[T.FLOOR]).bgc, LOOK[T.FLOOR].bgc, 'the test needs a district that tints its floor');
  const m = g.s.monsters.find((q) => q.hp > 0 && !g.mdef(q).townsfolk);
  m.x = at.x; m.y = at.y; m.asleep = true; m.disguised = false;
  quiet(() => g.afterMove({ quiet: true }));
  const calls = [];
  withCanvas(() => {
    const r = newRenderer(g, calls);
    let cell = null;
    const dc = r.drawCell;
    r.drawCell = function (ctx, gg, l, x, y, px, py, cs, ...rest) { if (ctx === r.ctx && x === at.x && y === at.y) cell = { px, py, cs }; return dc.call(this, ctx, gg, l, x, y, px, py, cs, ...rest); };
    r.frame(); calls.length = 0; cell = null; r.frame();
    assert.ok(cell, 'the cell is drawn this frame');
    const fills = calls.filter((c) => c[0] === 'fillRect' && c[1] === cell.px && c[2] === cell.py && c[3] === cell.cs + 0.5 && c[4] === cell.cs + 0.5).map((c) => c[5]);
    assert.ok(fills.length >= 2, `the ground and the patch under the monster: ${fills}`);
    assert.equal(fills.at(-1), fills[0]);
  });
});

test('render-6: a step or a zoom drops the hover outline, even when the tooltip is hidden', () => {
  const g = newGame('fix-hover'), p = g.player;
  quiet(() => g.enterLevel(1));
  withPage((els) => {
    const ui = bareUi(g);
    ui.persist = () => {};
    ui.r = { zoom: 26, hover: { x: p.x + 3, y: p.y }, hoverPath: [[p.x + 1, p.y]] };
    ui.pointer = { px: p.x, py: p.y };
    els.get?.('tip');
    document.getElementById('tip').hidden = true;
    p.x += 1; // the map moves under the pointer
    ui.refreshHover();
    assert.equal(ui.r.hover, null); assert.equal(ui.r.hoverPath, null);
    p.x -= 1;
    // A zoom with the tooltip up.
    ui.r.hover = { x: p.x + 3, y: p.y }; ui.r.hoverPath = [];
    document.getElementById('tip').hidden = false;
    ui.zoomBy(2);
    assert.equal(ui.r.zoom, 28);
    assert.equal(ui.r.hover, null); assert.equal(ui.r.hoverPath, null);
    assert.equal(document.getElementById('tip').hidden, true);
    // Standing still with the tip up, the tooltip is refreshed, not dropped.
    let shown = 0; ui.tooltip = () => shown++;
    ui.r.hover = { x: p.x + 1, y: p.y }; document.getElementById('tip').hidden = false;
    ui.refreshHover();
    assert.equal(shown, 1); assert.ok(ui.r.hover);
  });
});

// ---------- data and endings batch ----------

// The worn fields that stats() and the arms engine sum over everything worn.
const WORN_SUMMED = ['light', 'burn', 'chill', 'dazzle', 'oilDrink', 'thorns', 'ambush', 'fireTurns', 'dawnBane', 'resist', 'flashScorch',
  'ac', 'dodge', 'stealth', 'dmgBonus', 'accMod', 'regen', 'oilSave', 'oilHeal', 'notice', 'crit', 'deflect',
  'flashOil', 'flashCooldown', 'flashRadius', 'flashDaze', 'lanceRange', 'lanceTurns', 'lanceOil', 'lanceMark'];

test('data-1/data-2: a holy relic carries no worn field, so a cold one gives nothing', () => {
  const holy = reg.items.filter((d) => d.holy);
  assert.ok(holy.length >= 3);
  for (const d of holy) for (const k of WORN_SUMMED) assert.ok(!(k in d), `${d.id} carries the worn field ${k}`);
  // The Rosary cold (0 devotion): no blow sets a foe alight.
  const g = arena('fix-rosary', 'wanderer', 0), p = g.player;
  const r = g.makeItem('r_rosary'); p.inv.push(r); g.toggleEquip(r.id);
  assert.equal(g.holyHeld('r_rosary'), null);
  assert.equal(g.wornSum('burn'), 0);
  const m = put(g, 'ogre', p.x + 1, p.y); m.hp = m.maxHp = 99999;
  let lit = 0;
  for (let k = 0; k < 60; k++) { quiet(() => g.armsStrike(m)); if (m.status.burning) lit++; delete m.status.burning; }
  assert.equal(lit, 0, 'no fire on hit');
  // Warm, it still lightens the burn.
  p.devotion = 10;
  assert.equal(g.rosaryBurn(10), 8);
  // The Finger cold: the lantern's reach is what it was.
  const f = arena('fix-finger', 'wanderer', 0), q = f.player;
  const light0 = f.stats().light;
  const fi = f.makeItem('r_finger'); q.inv.push(fi); f.toggleEquip(fi.id);
  assert.equal(f.holyHeld('r_finger'), null);
  assert.equal(f.stats().light, light0);
  // Warm, its bite still lands: 3 light on a thing of the dark.
  q.devotion = 6;
  assert.equal(f.stats().light, light0);
  const shade = put(f, 'shade', q.x + 1, q.y); shade.hp = shade.maxHp = 200;
  quiet(() => f.fingerHit(q, shade, 1));
  assert.equal(shade.hp, 197);
});

test('data-3: the Alchemist perk adds its 30% to an Alchemist\'s own', () => {
  const perk = reg.perks.find((k) => k.id === 'alch');
  for (const [calling, before] of [['wanderer', 0], ['alchemist', 0.3]]) {
    const g = quiet(() => new Game(reg).newRun('fix-alch', calling)), p = g.player;
    assert.equal(p.bonus.potion || 0, before, calling);
    quiet(() => perk.apply(p, g));
    assert.equal(Math.round((p.bonus.potion || 0) * 10) / 10, before + 0.3, calling);
    p.maxHp = 100; p.hp = 1;
    quiet(() => reg.item.p_heal.use(g));
    assert.equal(p.hp, 1 + Math.ceil(100 * 0.6 * (1.3 + before)), calling);
  }
});

test('data-4: the Combat help gives the stagger share as the game reads it', () => {
  const html = HELP_TABS.find((t) => t.id === 'fighting').html({});
  assert.ok(html.includes(`${Math.round(STAGGER_FRAC * 100)}% of its health`), 'the stagger share');
  assert.ok(!/a fifth/.test(html));
});

test('data-5: a kiln is said to give its oil, not to fill the lantern', () => {
  const hint = HINTS.find((h) => h.id === 'kiln').text;
  const city = HELP_TABS.find((t) => t.id === 'city').html({});
  for (const [where, text] of [['hint', hint], ['log', WORKS_WORDS.kiln], ['help', city], ['tile', TILE[T.KILN].desc]]) {
    assert.ok(!/fills? (it|your lantern)|refill/i.test(text), `${where}: ${text}`);
  }
  for (const text of [hint, city, TILE[T.KILN].desc]) assert.ok(text.includes(`${WORKS.kilnOil} oil`), text);
});

// The stone lifted on depth 3, its choice open.
function liftedStone(seed, r = reg) {
  const g = quiet(() => new Game(r).newRun(seed));
  quiet(() => { for (let k = 1; k <= 3; k++) g.enterLevel(k, { arrive: 'down' }); });
  g.s.monsters = [];
  const p = g.player;
  g.s.items.push(g.makeItem('dawnstone', { x: p.x, y: p.y }));
  quiet(() => g.autoPickup());
  assert.equal(g.s.pendingChoice?.kind, 'dawnstone');
  return g;
}
const pickEnding = (g, id) => quiet(() => g.choose(g.s.pendingChoice.options.findIndex((o) => o.id === id)));

test('endings-1: a fall on the road home and the title\'s past descents name the cause in words', () => {
  for (const [kind, words] of [['cold', 'the cold'], ['spores', 'spores'], ['lightning', 'lightning']]) {
    const g = liftedStone('fix-fell-' + kind), p = g.player;
    pickEnding(g, 'road');
    p.hp = 1;
    quiet(() => g.damage(p, 50, kind, null));
    assert.equal(g.s.ending, 'road'); assert.equal(g.s.dawn.fell.by, kind);
    let html = '';
    withPage(() => {
      const ui = bareUi(g);
      ui.openModal = (h) => { html = h; }; ui.flameLine = () => '';
      ui.showGameOver();
    });
    assert.ok(html.includes(`fell on the road home in`) && html.includes(` to ${words}, after`), html.slice(0, 400));
    assert.ok(!html.includes(` to a ${kind}`));
  }
  // The title's table reads deathBy the same way as the Wall of Names.
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.ok(ui.includes("r.deathBy ? ' to ' + esc(causeName(r.deathBy))"), 'Past descents: causeName');
});

test('endings-2: a mod ending that sets the road to true, or throws, never breaks the run', () => {
  const linger = { name: 'fix-linger', setup(api) {
    api.addEnding({ id: 'linger', name: 'Linger', desc: 'Keep going.', take(g) { g.s.dawn.road = true; g.advance(); } });
    api.addEnding({ id: 'broken', name: 'Broken', desc: 'Throws.', take() { throw new Error('a mod bug'); } });
    api.addEnding({ id: 'empty', name: 'Empty', desc: 'An empty road.', take(g) { g.s.dawn.road = {}; g.advance(); } });
  } };
  const r = quiet(() => buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [...mods, linger]));
  const g = liftedStone('fix-linger', r), p = g.player;
  pickEnding(g, 'linger');
  assert.equal(g.s.over, false);
  assert.equal(typeof g.s.dawn.road, 'object');
  assert.equal(g.s.dawn.road.top, 3);
  assert.ok(g.onDawnRoad());
  const up = g.level.start; p.x = up.x; p.y = up.y;
  quiet(() => g.ascend());
  assert.equal(g.s.depth, 2);
  assert.equal(g.s.dawn.road.depths, 1);
  // A take that throws: the stone is not left lifted with no way to win.
  const b = liftedStone('fix-broken', r);
  pickEnding(b, 'broken');
  assert.equal(b.s.over, true); assert.equal(b.s.won, true); assert.equal(b.s.ending, 'end');
  // An object road with no `from` ({}) is rebuilt too: depths climbed are counted, not NaN.
  const e = liftedStone('fix-empty', r), q = e.player;
  pickEnding(e, 'empty');
  assert.equal(e.s.dawn.road.from, 3);
  const up2 = e.level.start; q.x = up2.x; q.y = up2.y;
  quiet(() => e.ascend());
  assert.equal(e.s.depth, 2);
  assert.equal(e.s.dawn.road.depths, 1);
  assert.equal(e.summary().road.depths, 1);
});

test('endings-3: after Today\'s descent the Line does not blame the daily for an empty memory list', () => {
  class Fake { constructor(c, game) { this.chron = c; this.reg = reg; this.game = game; this.meta = {}; } chronicle() { return this.chron; } }
  installChronicleUi(Fake);
  const g = quiet(() => new Game(reg).newRun('daily-2026-12-13', 'wanderer', { daily: true }));
  g.s.daily = true;
  const daily = /Today’s descent is the same for everyone/;
  assert.match(new Fake(emptyChronicle(), g).lineHtml(), daily, 'during the daily');
  g.s.over = true; g.s.won = true;
  const html = new Fake(emptyChronicle(), g).lineHtml();
  assert.ok(!daily.test(html), 'a finished daily');
  assert.match(html, /Nothing yet/);
});

// ---------- mods batch ----------

const modBase = { monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES };
const modReg = (...extra) => quiet(() => buildRegistry(modBase, [...mods, ...extra]));

test('mods-1: a mod that removes the knight, the shade or the skitter never breaks the Warden\'s hall or a summon', () => {
  for (const gone of ['knight', 'shade', 'skitter']) {
    const r = modReg({ name: `no ${gone}`, setup(api) { api.removeMonster(gone); } });
    assert.ok(!r.monster[gone]);
    const g = quiet(() => new Game(r).newRun(`fix-rm-${gone}`, 'wanderer'));
    quiet(() => g.enterLevel(MAX_DEPTH));
    assert.ok(g.level.boss, 'the Warden\'s hall');
    assert.ok(!g.s.monsters.some((m) => m.type === gone), `no ${gone} in the hall`);
    // A hunting caller next to the player, its summon roll forced: it fights on instead.
    for (const caller of ['priest', 'warden']) {
      const d = r.monster[caller];
      g.s.monsters = [];
      const p = g.player;
      const spot = N4.map(([dx, dy]) => ({ x: p.x + 2 * dx, y: p.y + 2 * dy })).find((c) => g.isFree(c.x, c.y)) || N4.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy })).find((c) => g.isFree(c.x, c.y));
      const m = g.spawn(caller, spot.x, spot.y, { hunting: true });
      m.target = { x: p.x, y: p.y };
      quiet(() => g.afterMove());
      const chance = g.rng.chance.bind(g.rng);
      g.rng.chance = (c) => (c === d.summon?.chance ? true : chance(c));
      try { for (let k = 0; k < 8 && !g.s.over; k++) quiet(() => g.monsterTurn(m)); } finally { g.rng.chance = chance; }
      assert.ok(g.s.monsters.every((x) => r.monster[x.type]), `${caller}: nothing unregistered spawned`);
      if (d.summon && d.summon.id !== gone) assert.ok(g.s.monsters.some((x) => x.type === d.summon.id), `${caller} still summons its ${d.summon.id}`);
    }
  }
});

test('mods-2: under ?nomods a descent played with file mods waits untouched, and loads whole without it', () => {
  const was = globalThis.localStorage, mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const bell = { name: 'Bell mod', fileMod: true, file: 'bell.js', setup(api) { api.addItem({ id: 'fix_bell', kind: 'charm', name: 'fix bell', glyph: '"', colour: '#c87', depth: [1, 15], freq: 0, value: 10, desc: 'x' }); } };
    const withFiles = modReg(bell), without = modReg();
    const g = quiet(() => new Game(withFiles).newRun('fix-nomods', 'wanderer'));
    g.player.inv.push(g.makeItem('fix_bell'));
    store.set(SAVE_KEY, g.toJSON());
    const raw = store.raw(SAVE_KEY);
    assert.deepEqual(JSON.parse(raw).fileMods, ['Bell mod']);
    const page = (r, off) => {
      const ui = Object.create(UI.prototype);
      ui.reg = r; ui.fileModsState = { failed: [], off };
      ui.titled = 0; ui.showTitle = () => { ui.titled++; };
      ui.setGame = (gg) => { ui.game = gg; }; ui.after = () => {}; ui.r = { setGame() {} };
      quiet(() => ui.boot(null));
      return ui;
    };
    const held = page(without, true);
    assert.ok(!held.game, 'not loaded under ?nomods');
    assert.equal(held.titled, 1);
    assert.equal(held.heldForMods(), true);
    assert.match(held.fileModsNoteHtml(), /waits, untouched/);
    assert.equal(store.raw(SAVE_KEY), raw, 'the save is left as it was');
    // An import (or Undo import) that stores a plain descent: it no longer waits.
    const plain = quiet(() => new Game(without).newRun('fix-nomods-plain', 'wanderer')).toJSON();
    store.set(SAVE_KEY, plain);
    held.reloadFromStore();
    assert.ok(!held.heldForMods(), 'Continue is back for a plain descent');
    assert.doesNotMatch(held.fileModsNoteHtml(), /waits, untouched/);
    store.set(SAVE_KEY, JSON.parse(raw));
    held.reloadFromStore();
    assert.ok(held.heldForMods(), 'an imported descent with file mods waits too');
    // Back without ?nomods: the whole run, the bell too.
    const back = page(withFiles, false);
    assert.ok(back.game?.player.inv.some((it) => it.type === 'fix_bell'));
    assert.ok(!back.heldForMods());
    // Abandoning the held descent for a new one: the note goes with it.
    store.set(SAVE_KEY, JSON.parse(raw));
    const gone = page(without, true);
    gone.closeModal = () => {}; gone.meta = {}; gone.chronicle = () => emptyChronicle();
    quiet(() => gone.newRun('fix-nomods-fresh', gone.lastBuild()));
    assert.equal(store.get(SAVE_KEY, null).seed, 'fix-nomods-fresh');
    assert.ok(!gone.heldForMods());
    assert.doesNotMatch(gone.fileModsNoteHtml(), /waits, untouched/);
    // A run with no file mods still continues under ?nomods.
    store.set(SAVE_KEY, plain);
    assert.ok(page(without, true).game, 'a plain run continues under ?nomods');
    // A descent saved by another version is set aside as ever, not held: New
    // descent would otherwise write over it without asking.
    const older = { ...JSON.parse(raw), v: SAVE_VERSION - 1 };
    store.set(SAVE_KEY, older);
    const olderRaw = store.raw(SAVE_KEY);
    const aside = page(without, true);
    assert.ok(!aside.game);
    assert.equal(aside.oldSave, 'older');
    assert.equal(aside.oldSaveKept, true);
    assert.equal(store.raw(OLD_SAVE_KEY), olderRaw, 'kept whole under OLD_SAVE_KEY');
    assert.equal(store.raw(SAVE_KEY), null);
    assert.ok(!aside.heldForMods());
    assert.doesNotMatch(aside.fileModsNoteHtml(), /waits, untouched/);
  } finally { globalThis.localStorage = was; }
});

test('mods-3: a mod theme no district names turns up in real levels by its depth and weight', () => {
  const theme = { id: 'fix_bonepit', name: 'bone pits', depth: [6, 14], weight: 2, msg: 'Bones crunch underfoot.', rubble: 2 };
  const r = modReg({ name: 'bone pits', setup(api) { api.addTheme(theme); } });
  const seen = {};
  quiet(() => {
    for (let i = 0; i < 6; i++) {
      const g = new Game(r).newRun(`fix-theme-${i}`, 'wanderer');
      for (let d = 2; d <= 14; d++) { g.enterLevel(d); const t = g.level.theme || '-'; (seen[t] ||= []).push(d); }
    }
  });
  assert.ok((seen.fix_bonepit || []).length >= 3, JSON.stringify(seen));
  assert.ok(seen.fix_bonepit.every((d) => d >= 6 && d <= 14), 'only within its depth');
  // Without it, the same seeds give the same themes as ever: the district's own conditions.
  const plain = modReg();
  for (let i = 0; i < 3; i++) {
    const a = quiet(() => new Game(plain).newRun(`fix-theme-${i}`, 'wanderer')), b = quiet(() => new Game(reg).newRun(`fix-theme-${i}`, 'wanderer'));
    for (let d = 2; d <= 14; d++) {
      quiet(() => { a.enterLevel(d); b.enterLevel(d); });
      assert.equal(a.level.theme, b.level.theme);
      if (a.level.theme) assert.ok(a.districtFor(d).conditions.includes(a.level.theme));
    }
  }
});

test('mods-5: a built-in mod whose setup throws leaves nothing of itself live', () => {
  const half = { name: 'Half a mod', setup(api) {
    api.addMonster({ id: 'fix_toad', name: 'fix toad', glyph: 't', colour: '#575', hp: 8, atk: '1d4', acc: 55, dodge: 5, armour: 0, speed: 100, xp: 4, depth: [1, 3], freq: 40, desc: 'x' });
    api.editMonster('rat', { name: 'TYPO RAT' });
    api.on('afterMove', () => {});
    api.addItem({ id: 'fix_x', kind: 'charm', name: 'x' }).oops();
  } };
  const plain = modReg(), r = modReg(half);
  assert.ok(!r.modNames.includes('Half a mod') && !r.builtInModNames.includes('Half a mod'));
  assert.ok(!r.monster.fix_toad && !r.item.fix_x);
  assert.equal(r.monster.rat.name, plain.monster.rat.name);
  assert.equal((r.hooks.afterMove || []).length, (plain.hooks.afterMove || []).length);
  assert.deepEqual(r.modNames, plain.modNames, 'the other mods still load');
  assert.deepEqual(r.fileModsFailed, [], 'a built-in mod is not a file to switch off');
});

test('mods-6: removing a file mod that runs in this page asks for the reload', () => {
  const was = globalThis.localStorage, mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    store.set(FILEMODS_KEY, []); // glow.js was removed from the list; it still runs here
    withPage((els) => {
      const ui = Object.create(UI.prototype);
      ui.reg = { ...reg, fileMods: ['Glow'], fileModFiles: ['glow.js'], builtInModNames: [] };
      ui.fileModsState = { failed: [], off: false };
      let html = '';
      ui.openModal = (h) => { html = h; };
      ui.showMods();
      assert.match(html, /glow\.js<\/td><td>removed; runs until you reload/);
      assert.match(html, /class="btn main" id="m-reload"/, 'Reload is the main button');
      // Nothing removed: Back stays the main one.
      ui.reg = { ...ui.reg, fileMods: [], fileModFiles: [] };
      ui.showMods();
      assert.match(html, /class="btn main" id="m-back"/);
      assert.ok(!/removed; runs/.test(html));
    });
  } finally { globalThis.localStorage = was; }
});

// ---------- audio and motion batch ----------

// A pretend AudioContext that records each AudioParam's automation, so an
// envelope can be read back at any time, as the browser would compute it.
function fakeAudioCtx() {
  const params = [];
  const param = (v = 0) => {
    const p = { value: v, ev: [], setValueAtTime(x, t) { p.ev.push(['set', x, t]); }, linearRampToValueAtTime(x, t) { p.ev.push(['lin', x, t]); },
      exponentialRampToValueAtTime(x, t) { p.ev.push(['exp', x, t]); }, setTargetAtTime() {} };
    params.push(p); return p;
  };
  const node = (extra) => ({ connect: (n) => n, disconnect() {}, start() {}, stop() {}, ...extra });
  const gains = [];
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', resumed: 0,
    resume() { ctx.resumed++; ctx.state = 'running'; return Promise.resolve(); }, suspend() { return Promise.resolve(); },
    createGain: () => { const g = node({ gain: param(1) }); gains.push(g); return g; },
    createStereoPanner: () => node({ pan: param(0) }),
    createBiquadFilter: () => node({ frequency: param(350), Q: param(1) }),
    createOscillator: () => node({ frequency: param(440) }),
    createBufferSource: () => node({}),
    createBuffer: (ch, n) => ({ getChannelData: () => new Float32Array(n) }),
  };
  return { ctx, gains };
}
// An AudioParam's value at time x from its recorded events (set, linear and exponential ramps).
function paramAt(p, x) {
  let v = p.value, t0 = 0;
  for (const [kind, val, t] of p.ev) {
    if (t <= x) { v = val; t0 = t; continue; }
    if (kind === 'lin') return v + (val - v) * (x - t0) / (t - t0);
    if (kind === 'exp') return v * (val / v) ** ((x - t0) / (t - t0));
    return v;
  }
  return v;
}
const withoutTimers = (fn) => { const st = globalThis.setTimeout; globalThis.setTimeout = () => 0; try { return fn(); } finally { globalThis.setTimeout = st; } };

test('audio-1: a chord or pluck holds its envelope until its last note has reached its peak', () => {
  let checked = 0;
  for (const [k, r0] of Object.entries(SOUNDS)) {
    if (!((r0.type === 'chord' || r0.type === 'pluck') && r0.step && r0.freqs?.length > 1)) continue;
    const r = { ...r0 }; delete r.also;
    const { ctx, gains } = fakeAudioCtx();
    const a = new Audio(true); a.ctx = ctx; a.buffers = {};
    const out = ctx.createGain();
    withoutTimers(() => a.voice(r, {}, out, out));
    const env = gains[1]; // the first gain voice() makes is the outer envelope
    const peak = r.gain, t = 0.005 + (r.delay || 0);
    const attack = Math.min(r.dur * 0.8, r.attack ?? 0.004);
    for (let i = 0; i < r.freqs.length; i++) {
      // From each note's start until it has finished its attack, the outer envelope is at its peak
      // (it was -43 dB for lowOil's second note; holding only until the last start left echo's third -9 dB).
      for (const at of [t + r.step * i, t + r.step * i + attack]) {
        const db = 20 * Math.log10(paramAt(env.gain, Math.max(at, t + attack)) / peak);
        assert.ok(db > -0.5, `${k}: note ${i + 1} at ${(at - t).toFixed(3)} s is ${db.toFixed(1)} dB under the first`);
      }
    }
    // And it still fades out within its time: the last ramp ends dur after the last note starts.
    const last = env.gain.ev.at(-1);
    assert.equal(last[0], 'exp');
    assert.ok(Math.abs(last[2] - (t + r.step * (r.freqs.length - 1) + r.dur)) < 1e-9, `${k}: fade ends ${last[2]}`);
    checked++;
  }
  assert.ok(checked >= 30, `checked ${checked} stepped sounds`);
  // A plain tone is unchanged: one ramp up, one down, ending at dur.
  const { ctx, gains } = fakeAudioCtx();
  const a = new Audio(true); a.ctx = ctx; a.buffers = {};
  withoutTimers(() => a.voice({ type: 'tone', wave: 'sine', freq: 440, dur: 0.3, gain: 0.05 }, {}, ctx.createGain(), null));
  assert.deepEqual(gains[1].gain.ev.map((e) => e[0]), ['set', 'lin', 'exp']);
  assert.ok(Math.abs(gains[1].gain.ev[2][2] - 0.305) < 1e-9);
});

test('audio-2: the in-game Reduce motion stops every animation the system setting stops', () => {
  // Every rule inside a @media (prefers-reduced-motion: reduce) block has a twin
  // under html.reduce-motion in the same file, and nothing animates on
  // no-preference alone without leaving the class out.
  const files = [...readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `../src/${f}`), '../css/style.css'];
  const norm = (x) => x.replace(/\s+/g, ' ').trim();
  let blocks = 0;
  for (const f of files) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    const flat = norm(src);
    for (const m of src.matchAll(/@media\s*\(prefers-reduced-motion:\s*(reduce|no-preference)\)\s*\{/g)) {
      let depth = 1, i = m.index + m[0].length; const start = i;
      while (depth && i < src.length) { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; i++; }
      const body = src.slice(start, i - 1);
      for (const rule of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const sels = rule[1].split(',').map(norm), decl = norm(rule[2]);
        for (const sel of sels) {
          if (m[1] === 'reduce') {
            assert.ok(flat.includes(`html.reduce-motion ${sel}`), `${f}: "${sel}{${decl}}" has no html.reduce-motion twin`);
          } else if (/animation|transition/.test(decl)) {
            assert.ok(sel.startsWith('html:not(.reduce-motion)'), `${f}: "${sel}" moves on no-preference even with Reduce motion on`);
          }
        }
        blocks++;
      }
    }
  }
  assert.ok(blocks >= 7, `found ${blocks} reduced-motion rules: the scan is reading the CSS`);
  // The Night card's lines start hidden and are shown by their animation: the twin shows them.
  const chron = norm(readFileSync(new URL('../src/ui-chronicle.js', import.meta.url), 'utf8'));
  assert.ok(/html\.reduce-motion \.nightcard \.ch li,html\.reduce-motion \.nightcard \.lnpage\{animation:none;opacity:1\}/.test(chron));
});

test('audio-3: stored volumes are checked on load, so a bad one cannot break the sound', () => {
  const v = (audio) => new Audio(true, { audio }).vol;
  assert.deepEqual(v({ master: '80%', sfx: 5, amb: -1 }), { master: 0.8, sfx: 1, amb: 0 }, 'not a number: the default; out of range: clamped');
  assert.deepEqual(v({ master: '0.5', sfx: 0.25 }), { master: 0.5, sfx: 0.25, amb: 0.7 });
  assert.deepEqual(v('loud'), { master: 0.8, sfx: 0.9, amb: 0.7 });
  assert.deepEqual(v(null), { master: 0.8, sfx: 0.9, amb: 0.7 });
  // null (how JSON writes NaN) reads as the import does: the usual value, not 0.
  assert.deepEqual(v({ master: null, sfx: undefined, amb: 0 }), { master: 0.8, sfx: 0.9, amb: 0 });
  assert.deepEqual(Object.keys(v({ master: 0.4, extra: 9 })), ['master', 'sfx', 'amb'], 'nothing else comes in');
  // With a checked value the graph builds whole (it threw on the first click before).
  const { ctx } = fakeAudioCtx();
  const a = new Audio(true, { audio: { master: '80%' } }); a.ctx = ctx;
  ctx.createDynamicsCompressor = () => ({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: (n) => n });
  ctx.createConvolver = () => ({ connect: (n) => n });
  ctx.destination = {};
  const gainSet = (g) => { let val = 1; Object.defineProperty(g.gain, 'value', { get: () => val, set: (x) => { if (!Number.isFinite(x)) throw new TypeError('non-finite'); val = x; } }); return g; };
  const cg = ctx.createGain; ctx.createGain = () => gainSet(cg());
  a.build();
  assert.equal(a.master.gain.value, 0.8);
  assert.ok(a.ambLp && a.sfxIn && a.musicBus, 'every bus is there');
});

test('audio-4: on a volume slider the keys for sound and its sheet work as changed', () => {
  const ui = Object.create(UI.prototype);
  const slider = (key) => ({ key, target: { tagName: 'INPUT', type: 'range' }, preventDefault() {} });
  const passed = [];
  ui.modalKey = (e) => passed.push(e.key);
  ui.meta = {};
  for (const k of ['m', 'M', 'Enter', 'Escape', 'q', 'x']) ui.onKey(slider(k));
  assert.deepEqual(passed, ['m', 'M', 'Enter', 'Escape'], 'default keys');
  passed.length = 0;
  ui.meta = { keys: bindKey(bindKey({}, 'q', 'sound', KEYMAP).ov, 'Q', 'soundsheet', KEYMAP).ov };
  for (const k of ['m', 'M', 'q', 'Q', 'x']) ui.onKey(slider(k));
  assert.deepEqual(passed, ['q', 'Q'], 'moved: the new keys pass, the old ones do nothing');
  // A text field still passes only Enter and Esc.
  passed.length = 0;
  ui.onKey({ key: 'q', target: { tagName: 'INPUT', type: 'text' } });
  assert.deepEqual(passed, []);
  // The sheet's line names the keys as they are now.
  let html = '';
  withPage(() => {
    const s = Object.create(UI.prototype);
    s.sfx = { on: true, vol: { master: 0.8, sfx: 0.9, amb: 0.7 } };
    s.openModal = (h) => { html = h; };
    s.meta = { keys: ui.meta.keys };
    s.showSound();
    assert.match(html, /<kbd>q<\/kbd> switches it on and off, and <kbd>Q<\/kbd> opens this sheet/);
    s.meta = {};
    s.showSound();
    assert.match(html, /<kbd>m<\/kbd> switches it on and off, and <kbd>M<\/kbd> opens this sheet/);
    s.meta = { keys: { act: { m: null } } };
    s.showSound();
    assert.match(html, /During play, <kbd>M<\/kbd> opens this sheet\./, 'an unbound key leaves its clause out');
  });
});

test('audio-5: nothing wakes the sound while the tab is hidden', () => {
  const was = globalThis.document;
  try {
    const { ctx } = fakeAudioCtx();
    ctx.state = 'suspended';
    const a = new Audio(true); a.ctx = ctx; a.buffers = {};
    a.sfxIn = ctx.createGain(); a.sfxVerb = ctx.createGain();
    a.syncAmbience = a.syncMusic = () => {};
    let voiced = 0; const voice = a.voice; a.voice = (...x) => { voiced++; return withoutTimers(() => voice.apply(a, x)); };
    globalThis.document = { hidden: true };
    a.resume(); a.ensure(); a.play('door'); a.play('pickup');
    assert.equal(ctx.resumed, 0, 'still suspended while hidden');
    assert.equal(voiced, 0, 'no sound scheduled on the stopped clock');
    globalThis.document = { hidden: false };
    a.play('door');
    assert.equal(ctx.resumed, 1, 'shown again: it wakes');
    assert.ok(voiced > 0, 'and plays');
  } finally { globalThis.document = was; }
});

test('audio-6: every shipped sound uses only the parameters its type reads', () => {
  const SHARED = ['type', 'dur', 'gain', 'attack', 'delay', 'rev', 'pan', 'vary', 'also'];
  const USED = { // what Audio.voice() and osc() read for each type
    tone: ['freq', 'to', 'wave', 'wobble', 'depth', 'lp'],
    noise: ['color', 'filter', 'freq', 'to', 'q', 'stutter'],
    chord: ['freqs', 'gains', 'step', 'wave', 'wobble', 'depth', 'lp'],
    pluck: ['freq', 'freqs', 'step', 'bright'],
  };
  const bad = [];
  const walk = (r, path) => {
    for (const p of Object.keys(r)) if (!SHARED.includes(p) && !USED[r.type].includes(p)) bad.push(`${path}: ${r.type} ignores ${p}`);
    (r.also || []).forEach((x, i) => walk(x, `${path}.also[${i}]`));
  };
  for (const [k, r] of Object.entries(SOUNDS)) walk(r, k);
  assert.deepEqual(bad, []);
  // The three that had it wrong keep their character with parameters that work.
  assert.equal(SOUNDS.quicken.type, 'pluck');
  assert.ok(SOUNDS.quicken.freqs.every((f, i, a) => !i || f > a[i - 1]), 'quickening: a fast rising run of ticks');
  for (const k of ['pray', 'parley']) assert.ok(SOUNDS[k].also.some((x) => x.type === 'tone' && x.wobble), `${k}: the murmur wavers`);
});

// ---------- monsters batch (round three) ----------

// A cleared, lit field at a depth, nobody about; a wall-lined corridor on y 19 with corridor: true.
function field(seed, depth, { corridor = false, dark = false } = {}) {
  const g = quiet(() => new Game(reg).newRun(seed));
  quiet(() => g.enterLevel(depth));
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 10; y <= 28; y++) for (let x = 5; x <= 60; x++) lv.tiles[idx(lv, x, y)] = corridor && y !== 19 ? T.WALL : T.FLOOR;
  lv.traps = []; lv.lit.fill(dark ? 0 : 1); lv.seen.fill(1); delete lv.surf;
  const p = g.player;
  p.x = 22; p.y = 19; p.hp = p.maxHp = 5000; p.status = {}; p.oil = p.maxOil = 5000; p.dial = 2;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); quiet(() => g.afterMove());
  return g;
}

test('ai-1: a monster banished mid-wind-up does not land the blow, and a banished hound does not lunge back', () => {
  let tried = 0;
  for (let i = 0; i < 40 && tried < 4; i++) {
    const g = field('fix-banish-' + i, 6), p = g.player;
    const m = g.spawn(i % 2 ? 'hound' : 'ogre', i % 2 ? 25 : 23, 19, { hunting: true }); m.target = { x: p.x, y: p.y };
    const tell = g.tellsOf(m)[0];
    if (!g.startTell(m, tell)) continue;
    tried++;
    const w = g.makeItem('w_tele', { charges: 3 }); p.inv.push(w); g.s.known.w_tele = true;
    const hp0 = p.hp;
    quiet(() => g.zapWand(w.id, m.x, m.y));
    assert.equal(m.tell, undefined, `${m.type}: the wind-up goes with it`);
    assert.equal(p.hp, hp0, `${m.type}: no blow lands`);
    assert.ok(dist(m.x, m.y, p.x, p.y) > 2, `${m.type}: it stays far away`);
  }
  assert.ok(tried >= 2);
});

test('ai-2: a dazzled soot spitter and a dazzled Warden do not shoot', () => {
  let shots = 0;
  for (let i = 0; i < 12; i++) {
    const g = field('fix-dazzle-' + i, i % 2 ? 15 : 4, { dark: true });
    const m = i % 2 ? g.spawn('warden', 26, 19, { hunting: true }) : g.spawn('snuffer', 26, 19, { hunting: true });
    m.target = { x: 22, y: 19 };
    if (m.type === 'warden') { m.lashing = true; m.phase = 2; m.hp = Math.floor(m.maxHp * 0.2); }
    const shoot = g.shoot; g.shoot = function (s, ...a) { if (s === m) shots++; return shoot.call(this, s, ...a); };
    for (let t = 0; t < 4; t++) { m.status.dazzled = 3; quiet(() => g.wait()); g.player.hp = g.player.maxHp; }
  }
  assert.equal(shots, 0);
});

test('ai-3: a goblin burnt to death by Grisk\'s tallow fling is not your kill; your own fire still is', () => {
  let burnt = 0;
  for (let k = 0; k < 20 && burnt < 3; k++) {
    const g = field('fix-fling-' + k, 4), p = g.player;
    const grisk = g.spawn('grisk', 27, 19, { hunting: true }); grisk.target = { x: 22, y: 19 };
    if (!g.startTell(grisk, g.tellsOf(grisk).find((t) => t.id === 'fling'))) continue;
    const gob = g.spawn('goblin', 24, 19, {}); gob.asleep = true;
    quiet(() => g.move(0, -1)); // out of the line
    for (let t = 0; t < 3 && grisk.tell; t++) { gob.status.asleep = 50; quiet(() => g.wait()); }
    if (!(gob.hp > 0 && gob.status.burning)) continue;
    assert.ok(gob.burnNotYours, 'marked as a monster\'s fire');
    burnt++;
    grisk.status.asleep = 50;
    gob.hp = 1; const xp0 = p.xp;
    quiet(() => g.wait());
    assert.ok(gob.hp <= 0, 'the burn finished it');
    assert.equal(p.xp, xp0, 'no experience');
    assert.equal(g.s.stats.kills.goblin || 0, 0, 'not in your kills (the run, the Chronicle, monster pages)');
  }
  assert.ok(burnt >= 1);
  // Your own fire on a monster a monster had lit: yours again.
  const g = field('fix-fling-own', 4), p = g.player;
  const gob = g.spawn('goblin', 30, 19, {}); gob.asleep = true;
  gob.status.burning = 3; gob.burnNotYours = true;
  g.addStatus(gob, 'burning', 3);
  assert.equal(gob.burnNotYours, undefined);
  gob.hp = 1; gob.status.asleep = 50;
  quiet(() => g.wait());
  assert.ok(gob.hp <= 0 && p.xp > 0 && g.s.stats.kills.goblin === 1);
});

test('ai-3: a goblin Grisk set alight on grease, which its burn lights under it, is still not your kill', () => {
  let burnt = 0, relit = 0;
  for (let k = 0; k < 20 && burnt < 3; k++) {
    const g = field('fix-fling-grease-' + k, 4), p = g.player;
    const grisk = g.spawn('grisk', 27, 19, { hunting: true }); grisk.target = { x: 22, y: 19 };
    if (!g.startTell(grisk, g.tellsOf(grisk).find((t) => t.id === 'fling'))) continue;
    const gob = g.spawn('goblin', 24, 19, {}); gob.asleep = true;
    g.addSurface(24, 19, 'grease');
    quiet(() => g.move(0, -1)); // out of the line
    for (let t = 0; t < 3 && grisk.tell; t++) { gob.status.asleep = 50; quiet(() => g.wait()); }
    if (!(gob.hp > 0 && gob.status.burning)) continue;
    burnt++;
    grisk.status.asleep = 50;
    const xp0 = p.xp;
    for (let t = 0; t < 12 && gob.hp > 0; t++) {
      gob.status.asleep = 50; if (gob.hp > 1) gob.hp = Math.min(gob.hp, 3);
      quiet(() => g.wait());
      if (g.surfaceAt(gob.x, gob.y) === 'fire') relit++;
      if (gob.hp > 0 && gob.status.burning) assert.ok(gob.burnNotYours, 'still marked after the grease catches');
    }
    assert.ok(gob.hp <= 0, 'the burn finished it');
    assert.equal(p.xp, xp0, 'no experience');
    assert.equal(g.s.stats.kills.goblin || 0, 0, 'not in your kills');
  }
  assert.ok(burnt >= 1 && relit >= 1, `burnt ${burnt}, grease alight under it ${relit}`);
});

test('ai-4: a cornered glimmerkin beside you bites', () => {
  let bites = 0;
  for (let k = 0; k < 3; k++) {
    const g = field('fix-timid-' + k, 2, { corridor: true });
    for (let x = 24; x <= 60; x++) g.level.tiles[idx(g.level, x, 19)] = T.WALL; // a dead end at x 23
    g.lightDirty(); quiet(() => g.afterMove());
    const m = g.spawn('glimmerkin', 23, 19, { hunting: true }); m.target = { x: 22, y: 19 };
    const at = g.attack; g.attack = function (a, d) { if (a === m) bites++; return at.call(this, a, d); };
    for (let t = 0; t < 10; t++) { quiet(() => g.wait()); g.player.hp = g.player.maxHp; }
  }
  assert.ok(bites > 0);
});

test('ai-6: an ogre whose wind-up has no cells (you in hanging roots) swings instead of losing its turn', () => {
  let lost = 0, turns = 0;
  for (let k = 0; k < 3; k++) {
    const g = field('fix-roots-' + k, 9, { corridor: true });
    g.level.tiles[idx(g.level, 22, 19)] = T.HANGING_ROOTS;
    g.lightDirty(); quiet(() => g.afterMove());
    const m = g.spawn('ogre', 23, 19, { hunting: true }); m.target = { x: 22, y: 19 }; m.hp = m.maxHp = 100000;
    let acted = false;
    const at = g.attack; g.attack = function (a, d) { if (a === m) acted = true; return at.call(this, a, d); };
    const st = g.startTell; g.startTell = function (mm, ...r) { const ok = st.call(this, mm, ...r); if (mm === m && ok) acted = true; return ok; };
    for (let t = 0; t < 20; t++) {
      acted = false; const e = m.energy;
      quiet(() => g.wait()); g.player.hp = g.player.maxHp; g.player.status = {};
      if (m.x !== 23) break;
      turns++; if (!acted) lost++;
    }
  }
  assert.ok(turns >= 30);
  assert.equal(lost, 0);
});

// The magpie's fall (ai-5, districts-1, districts-2).
function magpieAtEdge(seed) {
  const g = field(seed, 3), p = g.player;
  g.level.tiles[idx(g.level, 30, 19)] = T.CHASM;
  p.x = 28; p.y = 19; g.lightDirty(); quiet(() => g.afterMove());
  const m = g.spawn('magpie', 29, 19, { asleep: false });
  return { g, p, m };
}

test('ai-5/districts-1: a magpie shoved into a chasm with your lantern lets go of it at the edge, and nothing below thinks it has it', () => {
  const { g, p, m } = magpieAtEdge('fix-magpie-fall');
  p.lantern = { x: 29, y: 19, depth: 3, dial: 2 };
  quiet(() => g.stealLantern(m));
  assert.equal(quiet(() => g.shove(m, 1, 0)), 'dropped');
  assert.equal(p.lantern.carriedBy, undefined, 'let go');
  assert.ok(g.lanternDropOk(p.lantern.x, p.lantern.y), 'on ground you can reach, not the chasm');
  assert.ok(dist(p.lantern.x, p.lantern.y, 30, 19) <= 1, 'at the edge');
  const fall = g.s.pendingFalls[4][0];
  assert.equal(fall.carrying, undefined);
  quiet(() => g.wait());
  assert.equal(p.lantern.x !== 30 || p.lantern.y !== 19, true);
  // You can walk over and take it.
  p.x = p.lantern.x; p.y = p.lantern.y; quiet(() => g.afterMove());
  assert.ok(quiet(() => g.takeLantern()) !== false && !p.lantern, 'taken back');
  quiet(() => g.enterLevel(4));
  const mm = g.s.monsters.find((q) => q.type === 'magpie' && q.fellIn);
  assert.ok(mm && mm.carrying === undefined);
});

test('ai-5: a dead carrier\'s lantern never lies on a chasm, and a magpie that lost the lantern stops running with it', () => {
  const { g, p, m } = magpieAtEdge('fix-magpie-sync');
  p.lantern = { x: 30, y: 19, depth: 3, dial: 2, carriedBy: 999 }; // its carrier gone, on the chasm
  g.syncCarried();
  assert.equal(p.lantern.carriedBy, undefined);
  assert.ok(g.lanternDropOk(p.lantern.x, p.lantern.y) && dist(p.lantern.x, p.lantern.y, 30, 19) <= 1);
  // An older save's phantom: carrying, but the lantern is not with it.
  m.carrying = 'lantern'; m.carryT = 250;
  const n0 = g.s.log.length;
  for (let t = 0; t < 5; t++) quiet(() => g.wait());
  assert.equal(m.carrying, undefined);
  assert.ok(!g.s.log.slice(n0).some((l) => /drops your lantern/.test(l.text)));
});

test('ai-5: an older save\'s lantern left lying on the chasm its magpie fell into is moved to the edge', () => {
  const { g, p } = magpieAtEdge('fix-magpie-oldsave');
  p.lantern = { x: 30, y: 19, depth: 3, dial: 2 }; // set down on the chasm (a save made before the fix)
  const h = quiet(() => reload(g));
  quiet(() => h.wait());
  const l = h.player.lantern;
  assert.ok(l && !l.carriedBy && l.depth === 3);
  assert.ok(h.lanternDropOk(l.x, l.y) && dist(l.x, l.y, 30, 19) <= 1, `at ${l.x},${l.y}`);
  assert.equal(h.level.tiles[idx(h.level, l.x, l.y)] !== T.CHASM, true);
});

test('districts-2: a magpie that falls takes its hoard down with it and drops it where it dies', () => {
  const { g, m } = magpieAtEdge('fix-magpie-hoard');
  m.hoard = 40; m.hoardRec = 25;
  assert.equal(quiet(() => g.shove(m, 1, 0)), 'dropped');
  quiet(() => g.enterLevel(4));
  const mm = g.s.monsters.find((q) => q.type === 'magpie' && q.fellIn);
  assert.equal(mm.hoard, 40); assert.equal(mm.hoardRec, 25);
  quiet(() => g.damage(mm, 999, 'melee', g.player));
  const gold = g.s.items.filter((it) => it.type === 'gold' && it.x === mm.x && it.y === mm.y).map((it) => it.qty).sort((a, b) => b - a);
  assert.deepEqual(gold, [40, 25]);
});

test('ai-4 (the bot): dry, with a flask in the pack and a kiting slinger it has given up chasing, the bot refills first', () => {
  const g = field('fix-bot-dry', 3), p = g.player;
  const m = g.spawn('slinger', 26, 19, { hunting: true }); m.target = { x: 22, y: 19 };
  p.oil = 0; p.inv = p.inv.filter((it) => it.type !== 'oil'); p.inv.push(g.makeItem('oil'));
  quiet(() => g.afterMove());
  const bot = new Bot(g, {});
  bot.chase = 40;
  quiet(() => bot.step());
  assert.ok(p.oil > 0, 'refilled');
  assert.ok(!p.inv.some((it) => it.type === 'oil'));
});

// ---------- districts and determinism batch (round three) ----------

// vd3-7 depth 8: a rooms-kind Bellwater level with Lock-gate Three (no lv.canals).
function lockLevel() {
  const g = newGame('vd3-7');
  quiet(() => g.enterLevel(8));
  const lv = g.level, p = g.player;
  g.s.monsters = []; g.s.wanderers = 1e9; lv.seen.fill(1);
  p.hp = p.maxHp = 999; p.oil = p.maxOil = 3000; p.status = {};
  return g;
}

test('districts-3: on a rooms level with a landmark\'s canal, travel keeps to a dry way and a land-bound hunter goes round', () => {
  const g = lockLevel(), lv = g.level, lm = lv.landmark, p = g.player;
  assert.equal(lm?.id, 'lock_gate');
  assert.ok(!lv.canals, 'not a canals-kind level');
  assert.ok(g.hasCanal());
  const wet = (path) => path.filter(([x, y]) => lv.tiles[idx(lv, x, y)] === T.CANAL).length;
  let pairs = 0, swamFree = 0;
  const doors = [];
  for (let y = lm.y; y < lm.y + lm.h; y++) for (let x = lm.x; x < lm.x + lm.w; x++) if (lv.tiles[idx(lv, x, y)] === T.DOOR || lv.tiles[idx(lv, x, y)] === T.OPEN) doors.push([x, y]);
  for (const [ax, ay] of doors) {
    const dry = distanceMap(lv, ax, ay, (t) => t !== T.CANAL && !!TILE[t]?.walk);
    for (let i = 0; i < lv.tiles.length; i += 3) {
      if (lv.tiles[i] !== T.FLOOR || dry[i] < 0) continue;
      const bx = i % lv.w, by = (i / lv.w) | 0, goal = (x, y) => x === bx && y === by;
      p.x = ax; p.y = ay;
      const path = g.pathTo(goal);
      if (!path) continue;
      pairs++;
      assert.equal(wet(path), 0, `${ax},${ay} -> ${bx},${by} keeps dry`);
      g.swimFree = true; const free = g.pathTo(goal); g.swimFree = false; // the --swim bot's opt-out still swims
      if (free && wet(free)) swamFree++;
    }
  }
  assert.ok(pairs > 50 && swamFree > 0, `${pairs} pairs, ${swamFree} shorter wet ways for swimFree`);
  // A hunter that cannot swim, across the lock from you, walks round instead of standing on the bank.
  p.x = lm.x + 7; p.y = lm.y + 6; quiet(() => g.afterMove());
  const type = MONSTERS.find((d) => !d.swim && d.depth[0] <= 8 && d.depth[1] >= 8 && !d.ranged && !d.flee && !d.unique && !d.boss && d.freq > 0).id;
  const m = g.spawn(type, lm.x + 7, lm.y + 1, { hunting: true });
  m.target = { x: p.x, y: p.y };
  const from = [m.x, m.y];
  for (let t = 0; t < 12; t++) { quiet(() => g.wait()); p.hp = p.maxHp; }
  assert.notDeepEqual([m.x, m.y], from, 'it does not stand at the bank');
  assert.equal(g.inCanal(m.x, m.y), false);
});

test('districts-4: Lock-gate Three refilling round you puts you in the water properly, and climbing out opens the shutter again', () => {
  const g = lockLevel(), lv = g.level, lm = lv.landmark, p = g.player;
  quiet(() => g.lmDrain(lm));
  const [x, y] = lm.zones.lock[0];
  assert.equal(lv.tiles[idx(lv, x, y)], T.FLOOR, 'drained');
  p.x = x; p.y = y; quiet(() => g.afterMove());
  quiet(() => g.setDial(2, true));
  assert.equal(p.dial, 2);
  const noises = [], noise = g.noise;
  g.noise = function (...a) { noises.push(a[3]); return noise.apply(this, a); };
  g.s.turn = lm.state.drainUntil - 1;
  quiet(() => { g.wait(); g.wait(); });
  assert.equal(g.inCanal(), true);
  assert.equal(p.swim?.dial, 2, 'the dial you had is kept'); // (p.swim also keeps the sweep's at and lost)
  assert.equal(p.dial, 0, 'shuttered in the water');
  assert.ok(noises.includes('water'), 'a splash');
  for (let t = 0; t < 6 && g.inCanal(); t++) quiet(() => g.move(0, -1));
  assert.equal(g.inCanal(), false, 'climbed out');
  assert.equal(p.dial, 2, 'the shutter is open again');
});

test('determinism-1: the echo of the last night shows the same scene and cache with or without a line in the Chronicle', () => {
  let echoes = 0;
  const a = quiet(() => new Game(reg).newRun('dA', 'wanderer', { chronicle: emptyChronicle() }));
  const b = quiet(() => new Game(reg).newRun('dA', 'wanderer', { chronicle: veteranChronicle(reg), memories: false }));
  for (let d = 1; d <= 6; d++) {
    quiet(() => { a.enterLevel(d); b.enterLevel(d); });
    const ea = a.level.lastNight, eb = b.level.lastNight;
    if (!ea || !eb) continue;
    echoes++;
    assert.equal(ea.who, null);
    assert.ok(eb.who, 'the veteran\'s echo names one of the line');
    const strip = ({ who, ...rest }) => rest;
    assert.deepEqual(strip(eb), strip(ea), `depth ${d}`);
  }
  assert.ok(echoes >= 2, `${echoes} echoes`);
});

test('determinism-2: a Wickworks level is the same whatever turn you arrive on (vent grates while it is made)', () => {
  const g0 = quiet(() => new Game(reg).newRun('daily-2026-12-14', 'wanderer', { chronicle: emptyChronicle() }));
  quiet(() => { for (let d = 1; d <= 9; d++) g0.enterLevel(d); });
  const at9 = JSON.stringify(g0.toJSON());
  const seen = new Set();
  for (let t = 1000; t < 1006; t++) {
    const g = new Game(reg, JSON.parse(at9));
    g.s.turn = t;
    quiet(() => g.enterLevel(10));
    assert.ok(g.level.tiles.includes(T.GRATE), 'the Wickworks, with vents');
    seen.add(JSON.stringify([g.s.monsters.map((m) => `${m.type}@${m.x},${m.y}`).sort(), g.s.items.map((i) => `${i.type}@${i.x},${i.y}`).sort(), [...g.level.tiles]]));
  }
  assert.equal(seen.size, 1, 'one depth 10 for arrival turns 1000-1005');
});

test('determinism-3: a district vault stands in the same place with the same finds however you come in', () => {
  const vet = veteranChronicle(reg);
  const vaults = (build, how) => {
    const g = quiet(() => new Game(reg).newRun('va0', build, { chronicle: vet })), out = {};
    for (let d = 1; d <= 9; d++) {
      if (how === 'dark') { g.player.oil = 1500; g.setDial(0, true); }
      quiet(() => g.enterLevel(d, how === 'fell' ? { fell: true } : {}));
      const v = g.secretVault();
      if (v) out[d] = `${v.way}@${v.x},${v.y} ${v.w}x${v.h} [${g.s.items.filter((i) => i.x >= v.x && i.x < v.x + v.w && i.y >= v.y && i.y < v.y + v.h).map((i) => i.type).sort()}]`;
    }
    return out;
  };
  const base = vaults('wanderer', 'stairs');
  assert.ok(base[9], 'va0 depth 9 has a vault');
  assert.deepEqual(vaults('lamplighter', 'stairs'), base, 'a brighter lantern');
  assert.deepEqual(vaults('wanderer', 'dark'), base, 'a shuttered lantern');
  assert.deepEqual(vaults('wanderer', 'fell'), base, 'falling in');
});

// ---------- round five: the world ----------

test('monsters-1 (round five): a mod\'s walkable filter with no tile list makes the same levels, vent grates and all', () => {
  const noop = { name: 'noop-walk', setup(api) { api.filter('walkable', (g, ok) => ok); } };
  const regN = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [...mods, noop]);
  const lay = (r, seed, upTo, turn) => {
    const g = quiet(() => new Game(r).newRun(seed, 'wanderer', { chronicle: emptyChronicle() })), out = [];
    for (let d = 1; d <= upTo; d++) {
      if (turn != null) g.s.turn = turn + d;
      quiet(() => g.enterLevel(d));
      out.push(`${d}: ${g.s.monsters.map((m) => `${m.type}@${m.x},${m.y}`).sort().join(' ')}`);
    }
    return { out, g };
  };
  const a = lay(reg, 'fix-walk-a', 5), b = lay(regN, 'fix-walk-a', 5);
  assert.deepEqual(b.out, a.out, 'depths 1-5, the same monsters in the same places');
  const fx = b.g.level.tiles.indexOf(T.FLOOR), who = { type: 'goblin', x: -1, y: -1 };
  assert.equal(b.g.onLevelStream(5, 'probe', () => b.g.walkableAt(fx % b.g.level.w, (fx / b.g.level.w) | 0, who)), true, 'a floor cell is ground while a level is made');
  // The Wickworks (determinism-2) with the filter: still the same whatever turn you arrive on.
  const c = lay(reg, 'daily-2026-12-14', 10), d = lay(regN, 'daily-2026-12-14', 10, 1000);
  assert.ok(d.g.level.tiles.includes(T.GRATE), 'the Wickworks, with vents');
  assert.deepEqual(d.out, c.out);
});

test('monsters-3 (round five): Grisk\'s fire, spread across the grease from the goblin it lit to another, is not your kill either; your own fire still is', () => {
  let burnt = 0;
  for (let k = 0; k < 20 && burnt < 3; k++) {
    const g = field('fix-fling-spread-' + k, 4), p = g.player;
    const grisk = g.spawn('grisk', 27, 19, { hunting: true }); grisk.target = { x: 22, y: 19 };
    if (!g.startTell(grisk, g.tellsOf(grisk).find((t) => t.id === 'fling'))) continue;
    const a = g.spawn('goblin', 24, 19, {}), b = g.spawn('goblin', 24, 21, {}); // b is off the fling's line
    for (let y = 19; y <= 21; y++) g.addSurface(24, y, 'grease');
    const hold = () => { for (const m of [a, b]) { m.asleep = true; m.status.asleep = 50; } };
    hold();
    quiet(() => g.move(0, -1)); // out of the line
    for (let t = 0; t < 3 && grisk.tell; t++) { hold(); quiet(() => g.wait()); }
    if (!(a.hp > 0 && a.status.burning && a.burnNotYours)) continue;
    let caught = null, saved = false;
    for (let t = 0; t < 40 && (a.hp > 0 || b.hp > 0); t++) {
      grisk.status.asleep = 500; grisk.asleep = true; grisk.tell = null; hold();
      const was = !!b.status.burning;
      quiet(() => g.wait());
      if (!was && b.hp > 0 && b.status.burning && caught == null) caught = !!b.burnNotYours;
      if (!saved && g.level.surfBy?.some(Boolean)) { saved = true; assert.deepEqual(reload(g).level.surfBy, g.level.surfBy, 'the mark is saved with the level'); }
    }
    if (b.hp > 0 || caught == null) continue;
    burnt++;
    assert.equal(caught, true, 'b caught from a monster\'s fire');
    assert.equal(p.xp, 0, 'no experience');
    assert.equal(g.s.stats.kills.goblin || 0, 0, 'neither goblin is your kill');
  }
  assert.ok(burnt >= 1, `the fire reached b ${burnt} times`);
  // Fire you light on the same grease: yours.
  const g = field('fix-fling-spread-own', 4), p = g.player;
  const gob = g.spawn('goblin', 32, 25, {});
  for (let x = 30; x <= 32; x++) g.addSurface(x, 25, 'grease');
  g.addSurface(30, 25, 'fire');
  for (let t = 0; t < 30 && gob.hp > 0; t++) { gob.asleep = true; gob.status.asleep = 50; if (gob.status.burning) assert.ok(!gob.burnNotYours); quiet(() => g.wait()); }
  assert.ok(gob.hp <= 0 && g.s.stats.kills.goblin === 1 && p.xp > 0, 'your fire, your kill');
  // A goblin a monster's fire burnt to death drops a torch that is not yours; one you cut down, yours.
  const torch = GREASE.torch;
  GREASE.torch = 1;
  try {
    for (const [theirs, source] of [[true, null], [false, 'you']]) {
      const h = field('fix-torch-' + theirs, 4);
      h.tallowLevel = () => true;
      const m = h.spawn('goblin', 30, 22, {});
      h.addSurface(30, 22, 'grease');
      m.status.burning = 3; m.burnNotYours = true;
      quiet(() => h.die(m, source === 'you' ? h.player : null, source === 'you' ? 'melee' : 'burning'));
      assert.equal(h.surfaceAt(30, 22), 'fire', 'the torch caught');
      assert.equal(!!h.level.surfBy?.[idx(h.level, 30, 22)], theirs, source || 'burnt');
    }
  } finally { GREASE.torch = torch; }
});

test('r5fix-2 (round six): a tallow goblin another monster strikes down drops a fire that is theirs, and the goblin it spreads to is not your kill', () => {
  const torch = GREASE.torch;
  GREASE.torch = 1;
  try {
    // Whose the torch's fire is, by who killed the goblin: a monster's blow (Grisk's,
    // or a confused goblin's), theirs; your blow, yours; a trap or the world (no source, no mark), yours.
    for (const [who, theirs] of [['grisk', true], ['goblin', true], ['you', false], ['world', false]]) {
      const h = field('fix-r5fix2-' + who, 4);
      h.tallowLevel = () => true;
      const m = h.spawn('goblin', 30, 22, {});
      h.addSurface(30, 22, 'grease');
      const src = who === 'you' ? h.player : who === 'world' ? null : h.spawn(who, 40, 22, {});
      quiet(() => h.damage(m, 999, who === 'world' ? 'trap' : 'melee', src));
      assert.ok(m.hp <= 0, who);
      assert.equal(h.surfaceAt(30, 22), 'fire', `${who}: the torch caught`);
      assert.equal(!!h.level.surfBy?.[idx(h.level, 30, 22)], theirs, `${who}: the torch's fire is ${theirs ? 'theirs' : 'yours'}`);
    }
    // Through Grisk's real fling: a, in the line, is killed outright; its torch lights
    // the grease; b, off the line, burns to death. Neither is your kill.
    let burnt = 0;
    for (let k = 0; k < 30 && burnt < 2; k++) {
      const g = field('fix-r5fix2-fling-' + k, 4), p = g.player;
      g.tallowLevel = () => true;
      const grisk = g.spawn('grisk', 27, 19, { hunting: true }); grisk.target = { x: 22, y: 19 };
      if (!g.startTell(grisk, g.tellsOf(grisk).find((t) => t.id === 'fling'))) continue;
      const a = g.spawn('goblin', 24, 19, {}), b = g.spawn('goblin', 24, 21, {});
      a.hp = 1;
      for (let y = 19; y <= 21; y++) g.addSurface(24, y, 'grease');
      const hold = () => { for (const m of [a, b]) if (m.hp > 0) { m.asleep = true; m.status.asleep = 50; } };
      hold();
      quiet(() => g.move(0, -1)); // out of the line
      for (let t = 0; t < 3 && grisk.tell; t++) { hold(); quiet(() => g.wait()); }
      if (a.hp > 0 || a.burnNotYours) continue; // killed outright, not burnt
      for (let t = 0; t < 60 && b.hp > 0; t++) { grisk.status.asleep = 500; grisk.asleep = true; grisk.tell = null; hold(); quiet(() => g.wait()); }
      if (b.hp > 0) continue;
      burnt++;
      assert.equal(g.s.stats.kills.goblin || 0, 0, 'neither goblin is your kill');
      assert.equal(p.xp, 0, 'no experience');
    }
    assert.ok(burnt >= 1, `b burnt to death ${burnt} times`);
  } finally { GREASE.torch = torch; }
});

test('monsters-3 (round five): your fire potion on a monster\'s fire makes it yours; the fire your burn lights when Grisk set you alight is not yours', () => {
  // A goblin in a monster's fire, burst with your potion of fire, that burns to death: your kill.
  let died = 0;
  for (let k = 0; k < 30 && died < 2; k++) {
    const g = field('fix-relight-' + k, 4), p = g.player, lv = g.level;
    const gob = g.spawn('goblin', 26, 19, {}); gob.hp = gob.maxHp = 22;
    for (let x = 25; x <= 27; x++) g.addSurface(x, 19, 'grease');
    g.fireTheirs(true, () => g.addSurface(26, 19, 'fire'));
    g.addStatus(gob, 'burning', 3); gob.burnNotYours = true;
    const hold = () => { gob.asleep = true; gob.status.asleep = 50; };
    hold();
    quiet(() => g.reg.item.p_fire.thrown(g, 26, 19));
    if (gob.hp <= 0) continue;
    assert.ok(!lv.surfBy?.[idx(lv, 26, 19)], 'your burst relit the cell');
    for (let t = 0; t < 40 && gob.hp > 0; t++) { hold(); quiet(() => g.wait()); if (gob.hp > 0) assert.ok(!gob.burnNotYours, 'still your burn'); }
    if (gob.hp > 0) continue;
    died++;
    assert.equal(g.s.stats.kills.goblin, 1, 'your kill');
    assert.ok(p.xp > 0, 'your experience');
  }
  assert.ok(died >= 1, `burnt to death ${died} times`);
  // A tinderstick dropped into a monster's flames relights them too.
  const h = field('fix-relight-tinder', 4);
  h.fireTheirs(true, () => h.addSurface(30, 22, 'fire'));
  assert.ok(h.level.surfBy[idx(h.level, 30, 22)]);
  quiet(() => h.lightTile(30, 22));
  assert.equal(h.level.surfBy[idx(h.level, 30, 22)], 0);
  // Grisk's fling sets you alight on grease; the fire you light runs to goblin b: not your kill.
  let burnt = 0;
  for (let k = 0; k < 30 && burnt < 2; k++) {
    const g = field('fix-fling-you-' + k, 4), p = g.player;
    const grisk = g.spawn('grisk', 27, 19, { hunting: true }); grisk.target = { x: 22, y: 19 };
    if (!g.startTell(grisk, g.tellsOf(grisk).find((t) => t.id === 'fling'))) continue;
    const b = g.spawn('goblin', 22, 21, {});
    for (let y = 19; y <= 21; y++) g.addSurface(22, y, 'grease');
    const hold = () => { b.asleep = true; b.status.asleep = 50; };
    hold();
    for (let t = 0; t < 4 && grisk.tell; t++) { hold(); quiet(() => g.wait()); }
    if (!p.status.burning) continue;
    assert.ok(p.burnNotYours, 'your burn is Grisk\'s');
    let caught = null;
    for (let t = 0; t < 40 && b.hp > 0; t++) {
      grisk.status.asleep = 500; grisk.asleep = true; grisk.tell = null; hold();
      const was = !!b.status.burning;
      quiet(() => g.wait());
      if (!was && b.hp > 0 && b.status.burning && caught == null) caught = !!b.burnNotYours;
    }
    if (b.hp > 0 || caught == null) continue;
    burnt++;
    assert.equal(caught, true, 'b caught from Grisk\'s fire');
    assert.equal(g.s.stats.kills.goblin || 0, 0, 'not your kill');
    assert.equal(p.xp, 0, 'no experience');
  }
  assert.ok(burnt >= 1, `the fire reached b ${burnt} times`);
});

test('invariants-1 (round five): a shoved barrel never buries a set-down lantern or a gutterlight', () => {
  const g = field('fix-barrel-bury', 4), lv = g.level, p = g.player;
  lv.tiles[idx(lv, 24, 19)] = T.BARREL; lv.version++;
  p.x = 23; p.y = 19; quiet(() => g.afterMove());
  p.lantern = { x: 25, y: 19, depth: g.s.depth, dial: 2 };
  quiet(() => g.move(1, 0));
  assert.equal(tileAt(g, 25, 19), T.FLOOR, 'the lantern\'s cell stays open');
  assert.equal(tileAt(g, 24, 19), T.BARREL, 'the barrel will not go that way');
  p.lantern = null;
  lv.gutters = [{ id: 'fix-gutter', x: 25, y: 19, state: 'lit', depth: g.s.depth }];
  assert.ok(g.gutterAt(25, 19));
  quiet(() => g.move(1, 0));
  assert.equal(tileAt(g, 25, 19), T.FLOOR, 'nor a gutterlight\'s');
  lv.gutters = [];
  quiet(() => g.move(1, 0));
  assert.equal(tileAt(g, 25, 19), T.BARREL, 'an empty cell still takes the barrel');
});

test('invariants-2 (round five): Lock-gate Three refilling moves a land-bound monster and a set-down lantern off the bed', () => {
  const g = lockLevel(), lv = g.level, lm = lv.landmark, p = g.player;
  quiet(() => g.lmDrain(lm));
  const bed = lm.zones.lock, [mx, my] = bed[1], [lx, ly] = bed[0];
  assert.ok(!bed.some(([x, y]) => x === p.x && y === p.y), 'you stand off the bed');
  const m = g.spawn('skitter', mx, my, {});
  assert.equal(g.canSwim(m), false);
  p.lantern = { x: lx, y: ly, depth: g.s.depth, dial: 2 };
  g.s.turn = lm.state.drainUntil - 1;
  for (let t = 0; t < 2; t++) { m.asleep = true; m.status.asleep = 50; quiet(() => g.wait()); }
  assert.equal(tileAt(g, mx, my), T.CANAL, 'refilled');
  assert.equal(g.inCanal(m.x, m.y), false, `the skitter is out of the water (${m.x},${m.y})`);
  assert.ok(g.walkableAt(m.x, m.y, m));
  assert.equal(g.inCanal(p.lantern.x, p.lantern.y), false, 'the lantern lies on the quay');
  assert.ok(g.lanternDropOk(p.lantern.x, p.lantern.y));
});

test('invariants-3 (round five): a lamp that caught while a bone cage stood keeps its whole ring when the cage falls; a loaded game is the same', () => {
  const g = newGame('cage-0');
  quiet(() => g.enterLevel(2));
  const lv = g.level, l = lv.lamp, p = g.player;
  assert.ok(l, 'cage-0 depth 2 has a lamp');
  const spot = N4.map(([dx, dy]) => [l.x + dx, l.y + dy]).find(([x, y]) => tileAt(g, x, y) === T.FLOOR);
  g.s.monsters = g.s.monsters.filter((m) => dist(m.x, m.y, l.x, l.y) > 8);
  [p.x, p.y] = spot;
  quiet(() => g.afterMove());
  const cells = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) cells.push([p.x + dx, p.y + dy]);
  assert.ok(g.raiseCage({ id: 999, type: 'priest' }, cells), 'caged');
  quiet(() => g.lightLamp(l));
  for (let k = 0; k < 4; k++) { g.s.monsters = []; quiet(() => g.wait()); }
  assert.ok(!lv.tiles.includes(T.PILLAR) && !(g.s.tellCages || []).length, 'the cage has crumbled');
  const before = lv.lit.slice();
  g.markRing(l);
  assert.deepEqual(lv.lit, before, 'no holes in the ring');
  assert.equal(JSON.stringify(reload(g)), JSON.stringify(g), 'a save round trip changes nothing');
});

test('roundtrip-1 (round six): down the stairs onto light the arrival lit (a brazier, a gutterlight), a save made then loads seeing the same, and plays on the same', () => {
  const chron = chronicleFor('veteran', reg);
  for (const [seed, depth] of [['arrive-26', 10], ['arrive-28', 9]]) {
    const g = quiet(() => new Game(reg).newRun(seed, { calling: 'lamplighter', ancestry: reg.ancestries[0].id, attr: { might: 10, agility: 10, wits: 10, grit: 10 } }, { chronicle: chron }));
    for (let d = 1; d <= depth; d++) { quiet(() => g.enterLevel(d)); g.player.hp = g.player.maxHp; }
    const lv = g.level, p = g.player;
    assert.deepEqual([p.x, p.y], [lv.start.x, lv.start.y], `${seed} d${depth}: on the stairs`);
    const g2 = reload(g);
    assert.deepEqual([...g2.vis], [...g.vis], `${seed} d${depth}: the same in view`);
    assert.deepEqual([...g2.level.seen], [...lv.seen], `${seed} d${depth}: the same seen`);
    quiet(() => { g.exploreStep(); g2.exploreStep(); });
    assert.equal(g2.rng.s, g.rng.s, `${seed} d${depth}: and plays on the same`);
  }
});

// ---------- round six: sight ----------
// Explore to the end (or a cap): the steps taken, the pack, and why it stopped.
const exploreAll = (g, cap = 3000) => { let why = null, k = 0; quiet(() => { while (!why && k < cap) { why = g.exploreStep(); k++; } }); return { k, why, inv: g.player.inv.map((it) => it.type).join(',') }; };
// A far floor cell you have never seen, for things out of your sight.
const unseenFloor = (g, far = 15) => {
  const lv = g.level, p = g.player;
  for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) {
    const i = idx(lv, x, y);
    if (lv.tiles[i] === T.FLOOR && !lv.seen[i] && !g.monsterAt(x, y) && Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) > far) return { x, y };
  }
  return null;
};
// The hover tooltip's html for a cell, with a page that is only the tooltip.
const tipHtml = (g, x, y) => {
  const tip = { hidden: true, innerHTML: '', offsetWidth: 10, offsetHeight: 10, style: {} }, was = globalThis.document;
  globalThis.document = { getElementById: (id) => (id === 'tip' ? tip : { getBoundingClientRect: () => ({ left: 0, top: 0, width: 999, height: 999 }) }) };
  try { UI.prototype.tooltip.call({ game: g }, { x, y }, { clientX: 0, clientY: 0 }); } finally { globalThis.document = was; }
  return tip.hidden ? '' : tip.innerHTML;
};

test('leaks-1 (round six): a scroll of mapping draws the level, not its items: explore walks the mapped rooms and finds them by sight, as it would unmapped', () => {
  for (let s = 0; s < 3; s++) {
    const runs = [];
    for (const mapped of [false, true]) {
      const g = newGame('leak-explore-' + s);
      quiet(() => g.enterLevel(3 + s));
      g.s.monsters = []; g.s.wanderers = 1e9;
      const lv = g.level, hidden = g.s.items.filter((it) => !it.seen);
      if (mapped) {
        g.revealMap(); quiet(() => g.afterMove());
        assert.ok(lv.seen.includes(MAPPED), 'the level is on your map');
        assert.ok(hidden.every((it) => !it.seen), 'its items are not');
        assert.deepEqual([...reload(g).level.seen], [...lv.seen], 'a save keeps what was mapped apart from what was seen');
        // The first step goes where it would on the unmapped level, not to an item never seen.
        const orig = g.pathTo.bind(g);
        let end = null;
        g.pathTo = (...a) => { const p = orig(...a); end = p?.[p.length - 1] || end; return p; };
        quiet(() => g.exploreStep());
        g.pathTo = orig;
        assert.ok(!end || !g.itemsAt(end[0], end[1]).length || g.itemsAt(end[0], end[1]).some((it) => it.seen), `seed ${s}: not off to an item you never saw`);
      }
      const r = exploreAll(g);
      runs.push(mapped ? { ...r, k: r.k + 1 } : r); // the one step above
    }
    assert.match(runs[1].why, /Explored|Nothing left/, `seed ${s}: the mapped level is walked to the end`);
    assert.deepEqual(runs[1], runs[0], `seed ${s}: mapping changes neither the walk nor what it finds`);
  }
  // Only an item you never saw is left: explore says so; once seen, it fetches it.
  const g = newGame('leak-explore-0');
  quiet(() => g.enterLevel(3));
  g.s.monsters = []; g.s.wanderers = 1e9;
  exploreAll(g);
  const lv = g.level, p = g.player;
  const spot = (() => { for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) if (lv.seen[idx(lv, x, y)] && !g.vis[idx(lv, x, y)] && g.isFree(x, y) && !g.itemsAt(x, y).length && g.pathTo((xx, yy) => xx === x && yy === y)) return { x, y }; return null; })();
  assert.ok(spot, 'a known cell out of view');
  const it = g.makeItem('p_heal', { x: spot.x, y: spot.y }); g.s.items.push(it);
  const at = [p.x, p.y];
  assert.match(quiet(() => g.exploreStep()) || '', /Explored|Nothing left/, 'an item you never saw is not a goal');
  assert.deepEqual([p.x, p.y], at);
  it.seen = true;
  assert.equal(quiet(() => g.exploreStep()), null, 'seen, explore heads for it');
  // The scroll reads as revealMap() with nothing else; a thrown dagger is where you know it fell.
  const h = newGame('leak-read'); quiet(() => h.enterLevel(3));
  const sc = h.makeItem('s_map'); h.identify('s_map'); h.player.inv.push(sc);
  let args = null; const rm = h.revealMap.bind(h); h.revealMap = (...a) => { args = a; return rm(...a); };
  quiet(() => h.useItem(sc.id));
  assert.deepEqual(args, []);
  h.s.monsters = [];
  const dg = h.makeItem('dagger'); h.player.inv.push(dg);
  const [dx, dy] = N4.find(([dx, dy]) => h.isFree(h.player.x + dx, h.player.y + dy));
  quiet(() => h.throwItem(dg.id, h.player.x + dx, h.player.y + dy));
  assert.ok(h.s.items.find((x) => x.type === 'dagger').seen, 'a thrown dagger is known where it lies');
});

test('leaks-4 (round six): a coffer mimic passes for a real potion of the run, named, told and remembered as one, and explore walks up to it', () => {
  const g = newGame('mimic-guise');
  quiet(() => g.enterLevel(6));
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level, p = g.player;
  let row = null;
  for (let y = 2; y < lv.h - 2 && !row; y++) for (let x = 6; x < lv.w - 8 && !row; x++) {
    let ok = true;
    for (let k = -5; k <= 5 && ok; k++) ok = lv.tiles[idx(lv, x + k, y)] === T.FLOOR && !g.trapAt(x + k, y) && !lv.lit[idx(lv, x + k, y)];
    if (ok) row = { x, y };
  }
  assert.ok(row, 'a clear row');
  p.x = row.x; p.y = row.y;
  const r0 = g.rng.s;
  const m = g.spawn('mimic', row.x + 4, row.y);
  const r1 = g.rng.s; g.rng.s = r0; g.s.monsters.push(g.spawn('rat', 1, 1)); g.s.monsters = g.s.monsters.filter((o) => o.type === 'mimic');
  assert.equal(r1, g.rng.s, 'its disguise draws nothing from the run');
  const it = g.guiseItem(m);
  assert.ok(it && g.idef(it).kind === 'potion', 'it passes for a potion');
  const real = g.makeItem(it.type, { x: row.x - 4, y: row.y }); g.s.items.push(real);
  assert.ok(!g.isKnown(real), 'still unknown this early');
  assert.ok(Object.values(g.s.flavour).some((f) => g.itemName(it) === `${f[0]} potion`), `one of this run's looks: ${g.itemName(it)}`);
  assert.equal(g.itemColour(it), g.itemColour(real));
  const same = newGame('mimic-guise'); quiet(() => same.enterLevel(6));
  assert.equal(same.spawn('mimic', row.x + 4, row.y).guise, m.guise, 'the same disguise however you arrive');
  g.setDial(2, true); quiet(() => g.afterMove());
  assert.ok(g.canSee(m) && real.seen);
  const tip = (x, y) => tipHtml(g, x, y);
  assert.equal(tip(m.x, m.y), tip(real.x, real.y), 'the same tooltip as the real one');
  assert.match(tip(m.x, m.y), /You don’t know what this does yet/);
  // Out of view: remembered on the map as the real one is.
  const far = (() => { for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) if (g.isFree(x, y) && Math.max(Math.abs(x - row.x), Math.abs(y - row.y)) > 14) return { x, y }; return null; })();
  p.x = far.x; p.y = far.y; g.setDial(0, true); quiet(() => g.afterMove());
  assert.ok(!g.canSee(m) && !g.vis[idx(lv, real.x, real.y)], 'both out of view');
  assert.equal(tip(m.x, m.y), tip(real.x, real.y), 'remembered the same');
  assert.ok(tip(m.x, m.y).includes(g.itemName(it)));
  const calls = [];
  withCanvas(() => {
    const r = newRenderer(g, calls);
    r.frame(); calls.length = 0; r.frame();
    const bangs = calls.filter((k) => k[0] === 'fillText' && k[1] === '!');
    assert.equal(bangs.length, 2, 'both drawn on the map, remembered');
    assert.equal(bangs[0][4], bangs[1][4], 'in the same colour');
    assert.equal(Math.abs(bangs[1][2] - bangs[0][2]) > 0, true);
  });
  // A save from before disguises: it passes for the same thing.
  const old = JSON.parse(JSON.stringify(g.toJSON()));
  for (const o of old.monsters) { delete o.guise; delete o.guiseSeen; }
  const g2 = new Game(reg, old), m2 = g2.s.monsters.find((o) => o.type === 'mimic');
  assert.equal(g2.itemName(g2.guiseItem(m2)), g.itemName(it), 'an old save draws it as the potion it would have been');
  assert.doesNotThrow(() => tipHtml(g2, m2.x, m2.y));
  // Explore on a known level: the real potion is fetched; the disguise is walked up to, and springs.
  g.s.items = [];
  for (let i = 0; i < lv.seen.length; i++) if (lv.seen[i]) lv.seen[i] = 1;
  p.x = row.x; p.y = row.y; g.setDial(2, true); quiet(() => g.afterMove());
  const x0 = p.x;
  assert.equal(quiet(() => g.exploreStep()), null, 'explore heads for it');
  assert.ok(p.x > x0);
  let why = null;
  for (let k = 0; k < 8 && !why; k++) why = quiet(() => g.exploreStep());
  assert.ok(!m.disguised, 'it springs as you come up to it');
  assert.ok(g.s.log.some((e) => e.text === `The ${g.itemName(it, false)} was a coffer mimic!`), 'by the name it wore');
  // The magpie shows it as an item; canal water forgets it as one.
  const h = newGame('mimic-guise'); quiet(() => h.enterLevel(6));
  h.s.monsters = []; h.s.items = [];
  const hm = h.spawn('mimic', row.x + 4, row.y);
  assert.ok(!hm.guiseSeen);
  assert.equal(quiet(() => h.brewMagpie()), 1);
  assert.ok(hm.guiseSeen && h.guiseShown(hm));
  quiet(() => h.brewForget());
  assert.ok(!hm.guiseSeen);
});

test('leaks-4 review (round six): a disguise is clicked, burnt out of sight, sensed and modded as the real item would be', () => {
  const g = newGame('mimic-guise');
  quiet(() => g.enterLevel(6));
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level, p = g.player;
  let row = null;
  for (let y = 2; y < lv.h - 2 && !row; y++) for (let x = 6; x < lv.w - 8 && !row; x++) {
    let ok = true;
    for (let k = -5; k <= 5 && ok; k++) ok = lv.tiles[idx(lv, x + k, y)] === T.FLOOR && !g.trapAt(x + k, y) && !lv.lit[idx(lv, x + k, y)];
    if (ok) row = { x, y };
  }
  assert.ok(row, 'a clear row');
  p.x = row.x; p.y = row.y;
  const m = g.spawn('mimic', row.x + 4, row.y), it = g.guiseItem(m);
  const real = g.makeItem(it.type, { x: row.x - 4, y: row.y }); g.s.items.push(real);
  g.setDial(2, true); quiet(() => g.afterMove());
  assert.ok(g.canSee(m) && real.seen);
  // Clicked or tapped in view: travelled to, as the real potion is, not chased as a monster.
  const ui = bareUi(g), did = [];
  ui.sfx = { ensure() {} };
  ui.clickMonster = () => did.push('monster');
  ui.runAuto = (fn, label) => did.push(label);
  for (const c of [real, m]) { ui.cellFromEvent = () => ({ x: c.x, y: c.y }); ui.onClick({}); }
  assert.deepEqual(did, ['Travelling', 'Travelling'], 'the same as the real potion');
  // Unmasked out of sight by fire: nothing stops you, nothing is said, and the map still shows it.
  const far = (() => { for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) if (g.isFree(x, y) && Math.max(Math.abs(x - row.x), Math.abs(y - row.y)) > 14) return { x, y }; return null; })();
  p.x = far.x; p.y = far.y; g.setDial(0, true); quiet(() => g.afterMove());
  assert.ok(!g.canSee(m) && g.guiseShown(m));
  const before = tipHtml(g, m.x, m.y), n0 = g.s.log.length, at = { x: m.x, y: m.y };
  g.interrupt = null;
  quiet(() => g.damage(m, 2, 'fire', null));
  assert.ok(!m.disguised && m.hp > 0);
  assert.equal(g.interrupt, null, 'nothing stops explore or rest');
  assert.equal(g.s.log.length, n0, 'nothing is said');
  assert.ok(g.guisesShown().some((q) => q.x === at.x && q.y === at.y && q.it?.type === it.type), 'still on your map');
  assert.equal(tipHtml(g, at.x, at.y), before, 'and told as before');
  const calls = [];
  withCanvas(() => {
    const r = newRenderer(g, calls);
    r.frame(); calls.length = 0; r.frame();
    assert.equal(calls.filter((k) => k[0] === 'fillText' && k[1] === '!').length, 2, 'both still drawn');
  });
  m.x = far.x + 1; // it has moved off; a save keeps what you remember
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(g2.guisesShown().length, 1, 'kept in a save');
  p.x = row.x; p.y = row.y; g.setDial(2, true); quiet(() => g.afterMove());
  assert.equal(g.guisesShown().length, 0, 'gone once you look there again');
  assert.equal(g.level.guiseLeft, undefined);
  // Clarity: a mimic in its disguise is not sensed, and the potion says so.
  const h = newGame('mimic-guise'); quiet(() => h.enterLevel(6));
  h.s.monsters = []; h.s.items = [];
  const hm = h.spawn('mimic', row.x + 4, row.y), rat = h.spawn('rat', row.x - 4, row.y);
  h.player.x = far.x; h.player.y = far.y; h.player.status.mind = 40; h.setDial(0, true); quiet(() => h.afterMove());
  assert.ok(h.canSee(hm) && h.canSee(rat) && !h.inSight(hm) && !h.vis[idx(h.level, hm.x, hm.y)]);
  const hc = [];
  withCanvas(() => { const r = newRenderer(h, hc); r.frame(); hc.length = 0; r.frame(); });
  assert.ok(hc.some((k) => k[0] === 'fillText' && k[1] === h.mdef(rat).glyph), 'the rat is sensed');
  assert.ok(!hc.some((k) => k[0] === 'fillText' && (k[1] === 'm' || k[1] === '!')), 'the mimic is drawn neither as a creature nor as an item');
  assert.match(reg.item.p_clarity.desc, /not a mimic lying still in its disguise/);
  // A mod mimic posing as gear passes for untried gear, as every piece found below is.
  const rack = { name: 'rackmimic', setup(api) { api.addMonster({ id: 'rackmimic', name: 'rack mimic', glyph: 'm', colour: '#a08060', hp: 20, atk: '1d6', acc: 60, dodge: 5, armour: 1, speed: 100, xp: 10, depth: [3, 10], freq: 0, mimic: { glyph: ')', colour: '#cccccc', name: 'a sword' } }); } };
  const mreg = buildRegistry(modBase, [...mods, rack]);
  const k = quiet(() => new Game(mreg).newRun('modmimic')); quiet(() => k.enterLevel(5));
  const gi = k.guiseItem(k.spawn('rackmimic', 1, 1));
  assert.equal(mreg.item[gi.type].kind, 'weapon');
  assert.match(k.itemName(gi), /^untried /);
  assert.match(k.gearNotes(gi) || '', /Untried/);
});

test('leaks-5 (round six): a death or a split out of your sight is not named in the log; one your own hand dealt is heard', () => {
  const g = newGame('v5leak');
  quiet(() => g.enterLevel(3));
  g.s.monsters = []; g.s.wanderers = 1e9;
  quiet(() => g.afterMove());
  const spot = unseenFloor(g);
  assert.ok(spot);
  const lines = (fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  const rat = g.spawn('rat', spot.x, spot.y, { asleep: true });
  rat.hp = 1; g.addStatus(rat, 'burning', 3);
  quiet(() => g.afterMove());
  assert.ok(!g.canSee(rat));
  const burnt = lines(() => { for (let k = 0; k < 4 && rat.hp > 0; k++) g.wait(); });
  assert.ok(rat.hp <= 0, 'it burned to death');
  assert.ok(!burnt.some((t) => /rat/.test(t)), `not named: ${burnt}`);
  const j = g.spawn('jelly', spot.x, spot.y, { asleep: true });
  const split = lines(() => g.damage(j, 3, 'fire', null));
  assert.equal(g.s.monsters.filter((m) => m.type === 'jelly' && m.hp > 0).length, 2, 'it split');
  assert.ok(!split.some((t) => /jelly|splits/.test(t)), `not named: ${split}`);
  const r2 = g.spawn('rat', spot.x, spot.y);
  assert.deepEqual(lines(() => g.damage(r2, 99, 'thrown', g.player)), ['You hear something die.'], 'your own kill, unseen');
  // In sight, named as ever.
  const p = g.player, [dx, dy] = N4.find(([dx, dy]) => g.isFree(p.x + dx, p.y + dy));
  const r3 = g.spawn('rat', p.x + dx, p.y + dy);
  quiet(() => g.afterMove());
  const seen = lines(() => g.damage(r3, 99, 'thrown', p));
  assert.ok(seen.includes('The cave rat dies.'), `named in sight: ${seen}`);
});

// A row of ten open, unlit floor cells east of you on depth 4, the lantern shuttered:
// you see your own step and little more.
const darkRow = (seed, depth = 4) => {
  for (let t = 0; t < 40; t++) {
    const g = newGame(`${seed}-${t}`);
    quiet(() => g.enterLevel(depth));
    g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
    const lv = g.level, p = g.player;
    for (let y = 2; y < lv.h - 2; y++) for (let x = 2; x < lv.w - 12; x++) {
      let ok = true;
      for (let k = 0; k <= 9 && ok; k++) ok = lv.tiles[idx(lv, x + k, y)] === T.FLOOR && !g.trapAt(x + k, y) && !lv.lit[idx(lv, x + k, y)];
      if (!ok) continue;
      p.x = x; p.y = y;
      quiet(() => { g.setDial(0, true); g.afterMove(); });
      return g;
    }
  }
  return null;
};

test('leaks-2 (round six): the aim previews stop only at monsters you know of; the real throw, zap and cast still hit what is there', () => {
  const g = darkRow('leaks2'), p = g.player;
  const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true });
  quiet(() => g.afterMove());
  assert.ok(!g.knowsMonster(gob), 'the goblin is unseen');
  const tx = p.x + 8, ty = p.y, east = (c) => c && c[0] - p.x;
  assert.equal(east(g.throwPath(tx, ty).at(-1)), 5, 'the real throw stops at it');
  assert.equal(east(g.throwPath(tx, ty, true).at(-1)), 8, 'the preview runs on');
  const real = g.zapPath(tx, ty, 'bolt', 8, 1), seen = g.zapPath(tx, ty, 'bolt', 8, 1, true);
  assert.equal(real.target, gob);
  assert.equal(seen.target, null); assert.deepEqual(seen.monsters, []); assert.equal(east(seen.end), 8);
  assert.equal(g.zapPath(tx, ty, 'ball', 8, 1, true).end[0] - p.x, 8, 'a ball is not seen to burst on it');
  assert.equal(g.zapPath(tx, ty, 'beam', 8, 1, true).monsters.length, 0, 'a beam does not count it');
  const ember = { aim: 'bolt', range: 8 };
  assert.equal(g.spellPath(ember, tx, ty, 0).target, gob);
  assert.equal(east(g.spellPath(ember, tx, ty, 0, true).end), 8);
  const sling = g.makeItem('sling'); g.addToInventory(sling); p.equip.weapon = sling.id;
  assert.ok(g.launcher(), 'the sling is wielded'); {
    assert.equal(east(g.shotPath(p.x + 6, ty).at(-1)), 5);
    assert.equal(east(g.shotPath(p.x + 6, ty, true).at(-1)), 6);
  }
  p.equip.weapon = null;
  // Seen once asleep, and still asleep there: it is known, and stops the preview.
  gob.lastSeen = g.s.turn; gob.seenAt = idx(g.level, gob.x, gob.y);
  assert.ok(g.knowsMonster(gob));
  assert.equal(east(g.throwPath(tx, ty, true).at(-1)), 5);
  // A mimic in its disguise does not stop the preview (a real item never stops a throw).
  g.s.monsters = [];
  const mm = g.spawn('mimic', p.x + 3, p.y);
  assert.ok(mm.disguised);
  assert.equal(east(g.throwPath(tx, ty, true).at(-1)), 8);
  assert.equal(east(g.throwPath(tx, ty).at(-1)), 3, 'the real throw meets it');
  // The ui's previews (setTarget, castAim) ask for the known paths.
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8'), rites = readFileSync(new URL('../src/ui-rites.js', import.meta.url), 'utf8');
  for (const call of ['g.throwPath(x, y, true)', 'g.shotPath(x, y, true)', 'd?.radius ?? 1, true)', 'g.spellPath(def, x, y, g.spellPower(), true)']) assert.ok(ui.includes(call), call);
  assert.ok(rites.includes('g.spellPath(def, x, y, F, true)'));
  // The opening aim of every throw, zap and cast (defaultAim, from the sweep) goes by what you know too.
  const touchctl = readFileSync(new URL('../src/ui-touchctl.js', import.meta.url), 'utf8');
  assert.ok(touchctl.includes('g.throwPath(x, y, true)'), 'defaultAim asks for the known path');
});

test('leaks-2 (merge review): the opening aim does not turn away from a monster you cannot see or a mimic in disguise', () => {
  const g = darkRow('leaks2-open'), p = g.player;
  g.s.monsters = []; quiet(() => g.afterMove());
  const base = defaultAim(g, 8, null), lastEast = defaultAim(g, 8, [1, 0]);
  assert.deepEqual(lastEast, { x: p.x + 8, y: p.y }, 'the way you last stepped, east along the row');
  const dir = [Math.sign(base.x - p.x), Math.sign(base.y - p.y)];
  for (const [id, at] of [['goblin', 3], ['goblin', 4], ['mimic', 1]]) {
    for (const [d, want] of [[dir, base], [[1, 0], lastEast]]) {
      g.s.monsters = [];
      const m = g.spawn(id, p.x + d[0] * at, p.y + d[1] * at, { asleep: true });
      quiet(() => g.afterMove());
      assert.ok(!g.knowsMonster(m) || (m.disguised && g.guiseShown(m)), `${id} is unknown or in disguise`);
      assert.deepEqual(defaultAim(g, 8, d === dir ? null : d), want, `${id} ${at} off: the opening aim is as if it were not there`);
    }
  }
  g.s.monsters = [];
});

test('leaks-2 review (round six): the aim goes by what you saw: a sleeper seen and lost from view stops it whether or not it has woken since', () => {
  const g = darkRow('leaks2-sleeper'), p = g.player;
  quiet(() => { g.setDial(4, true); g.afterMove(); });
  const rat = g.spawn('rat', p.x + 4, p.y, { asleep: true }); quiet(() => g.afterMove());
  assert.ok(g.canSee(rat) && rat.seenAsleep, 'seen asleep');
  quiet(() => { g.setDial(0, true); g.afterMove(); });
  assert.ok(!g.canSee(rat), 'then lost from view');
  const tx = p.x + 8, ty = p.y, east = (c) => c && c[0] - p.x;
  const sling = g.makeItem('sling'); g.addToInventory(sling);
  const aim = () => {
    p.equip.weapon = sling.id; const shot = east(g.shotPath(tx, ty, true).at(-1)); p.equip.weapon = null;
    const z = g.zapPath(tx, ty, 'bolt', 8, 1, true);
    return [east(g.throwPath(tx, ty, true).at(-1)), shot, east(z.end), z.target === rat];
  };
  assert.deepEqual(aim(), [4, 4, 4, true], 'asleep: the aim stops at it');
  rat.asleep = false; // woken by a noise out of sight, still on its tile
  assert.deepEqual(aim(), [4, 4, 4, true], 'woken unseen: the aim still stops at it (you did not see it wake)');
  assert.ok(!g.knowsMonster(rat), 'knowsMonster (travel, danger) still goes by its sleep');
  // Seen awake, then asleep out of sight: the aim does not know it is there.
  quiet(() => { g.setDial(4, true); g.afterMove(); g.setDial(0, true); g.afterMove(); });
  assert.equal(rat.seenAsleep, false);
  rat.asleep = true;
  assert.equal(east(g.throwPath(tx, ty, true).at(-1)), 8);
  // Gone from its tile: not stopped there.
  rat.seenAsleep = true; g.moveMonster(rat, p.x + 6, p.y);
  assert.equal(east(g.throwPath(tx, ty, true).at(-1)), 8);
  // A save from before seenAsleep: as knowsMonster, by its sleep.
  g.moveMonster(rat, p.x + 4, p.y); delete rat.seenAsleep;
  assert.equal(east(g.throwPath(tx, ty, true).at(-1)), 4);
  rat.asleep = false;
  assert.equal(east(g.throwPath(tx, ty, true).at(-1)), 8);
});

test('leaks-6 (round six): your own throws, shots, zaps and spells do not name what you cannot see; an unknown wand is not known by an effect you never saw', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  {
    const g = darkRow('leaks6-throw'), p = g.player;
    const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true }); quiet(() => g.afterMove());
    const dag = g.makeItem('dagger'); g.addToInventory(dag);
    const said = lines(g, () => g.throwItem(dag.id, p.x + 7, p.y));
    assert.ok(said.includes('The dagger hits something.'), `${said}`);
    assert.ok(!said.some((t) => /goblin/.test(t)), `${said}`);
    assert.ok(gob.hp < gob.maxHp || gob.hp <= 0, 'the real throw still struck it');
  }
  for (const [type, re] of [['w_slow', /slow|crawl/], ['w_confuse', /reels|bewilder/], ['w_drowse', /asleep|sags/], ['w_tele', /vanish/], ['w_fright', /flees/], ['w_gall', /[Bb]ile/]]) {
    const g = darkRow(`leaks6-${type}`), p = g.player;
    const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true }); quiet(() => g.afterMove());
    const w = g.makeItem(type, { charges: 5 }); g.addToInventory(w);
    assert.ok(!g.isKnown(w));
    const said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    assert.ok(!g.isKnown(w), `${type} stays unknown: ${said}`);
    assert.ok(said.includes('Nothing obvious happens.'), `${type}: ${said}`);
    assert.ok(!said.some((t) => /goblin/.test(t) || re.test(t)), `${type} tells nothing: ${said}`);
    assert.equal(w.charges, 4, 'the charge is spent');
  }
  {
    // In sight, as ever: named, and the wand known.
    const g = darkRow('leaks6-seen'), p = g.player;
    quiet(() => { g.setDial(4, true); g.afterMove(); });
    const gob = g.spawn('goblin', p.x + 3, p.y, { asleep: true }); quiet(() => g.afterMove());
    assert.ok(g.canSee(gob));
    const w = g.makeItem('w_slow', { charges: 5 }); g.addToInventory(w);
    const said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    assert.ok(said.includes('The tunnel goblin slows to a crawl.'), `${said}`);
    assert.ok(g.isKnown(w));
  }
  {
    // Sparks light the dark: they are seen, whatever they strike, but it is not named.
    const g = darkRow('leaks6-sparks'), p = g.player;
    g.spawn('goblin', p.x + 5, p.y, { asleep: true }); quiet(() => g.afterMove());
    const w = g.makeItem('w_sparks', { charges: 5 }); g.addToInventory(w);
    const said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    assert.ok(said.includes('Sparks burst over something!'), `${said}`);
    assert.ok(g.isKnown(w));
  }
  {
    // A shot into the dark.
    const g = darkRow('leaks6-shot'), p = g.player;
    const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true }); quiet(() => g.afterMove());
    const sling = g.makeItem('sling'), stones = g.makeItem('stones', { qty: 10 });
    g.addToInventory(sling); g.addToInventory(stones); p.equip.weapon = sling.id;
    assert.ok(g.launcher(), 'the sling is wielded'); {
      const said = lines(g, () => g.fireAt(p.x + 7, p.y));
      assert.ok(said.some((t) => /^Your sling stones? (hits|strikes deep into|glances off|misses) something\.$/.test(t)), `${said}`);
      assert.ok(!said.some((t) => /goblin/.test(t)), `${said}`);
    }
  }
  // Ember Dart and Rebuke, and the helper itself.
  const g = darkRow('leaks6-name'), p = g.player;
  const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true }); quiet(() => g.afterMove());
  assert.equal(g.seenName(gob), 'something'); assert.equal(g.seenName(gob, true), 'Something');
  assert.equal(g.seenName(p, true), 'You');
  const src = ['src/magic.js', 'src/faith.js'].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n');
  assert.ok(src.includes('The ember strikes ${g.seenName(m)}.') && src.includes('The word strikes ${g.seenName(m)}.'));
  const mm = g.spawn('mimic', p.x + 1, p.y);
  assert.equal(g.seenName(mm), 'something', 'a mimic in disguise is not named');
});

test('leaks-6 review (round six): an unknown wand of beckoning, exchange or siphoning that does nothing you can see stays unknown; a deflected shot does not name its shooter', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  const zapDark = (label, type, setup) => {
    const g = darkRow(`leaks6r-${label}`), p = g.player;
    setup?.(g, p);
    const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true }); quiet(() => g.afterMove());
    assert.ok(!g.canSee(gob));
    const w = g.makeItem(type, { charges: 5 }); g.addToInventory(w);
    const px = p.x, said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    return { g, p, gob, w, said, px };
  };
  {
    // Beckoning across a chasm: the goblin cannot be hauled over it.
    const { g, w, said } = zapDark('beckon', 'w_beckon', (g, p) => { g.level.tiles[idx(g.level, p.x + 4, p.y)] = T.CHASM; });
    assert.ok(!g.isKnown(w), `beckoning stays unknown: ${said}`);
    assert.ok(said.includes('Nothing obvious happens.'), `${said}`);
    assert.ok(!said.some((t) => /tugged|budge|hauled/.test(t)), `${said}`);
  }
  {
    // Siphoning with a full lantern: no oil comes.
    const { g, w, said } = zapDark('siphon', 'w_siphon', (g, p) => { p.oil = p.maxOil; });
    assert.ok(!g.isKnown(w), `siphoning stays unknown: ${said}`);
    assert.ok(said.includes('Nothing obvious happens.') && !said.some((t) => /drains|lantern is full/.test(t)), `${said}`);
  }
  {
    // Exchange while you stand in water: neither of you moves.
    const { g, p, w, said, px } = zapDark('swap', 'w_swap', (g, p) => { g.level.tiles[idx(g.level, p.x, p.y)] = T.WATER; });
    assert.equal(p.x, px, 'you did not move');
    assert.ok(!g.isKnown(w), `exchange stays unknown: ${said}`);
    assert.ok(said.includes('Nothing obvious happens.') && !said.some((t) => /twists/.test(t)), `${said}`);
  }
  {
    // What you notice still names the wand: the goblin hauled to your side.
    const { g, gob, w, said, p } = zapDark('beckon-ok', 'w_beckon');
    assert.equal(gob.x - p.x, 1, 'hauled in');
    assert.ok(g.isKnown(w), `${said}`);
  }
  {
    // A shot out of the dark, caught by your armour and flung back: the shooter is not named.
    const g = darkRow('leaks6r-deflect'), p = g.player;
    const m = g.spawn('slinger', p.x + 5, p.y, { hunting: true }); quiet(() => g.afterMove());
    assert.ok(!g.canSee(m));
    const st = g.stats.bind(g); g.stats = () => ({ ...st(), deflect: 1 });
    const said = lines(g, () => g.shoot(m, p, g.mdef(m).ranged));
    assert.ok(said.includes('Your armour catches the shot and flings it back at something!'), `${said}`);
    assert.ok(!said.some((t) => /slinger/.test(t)), `${said}`);
  }
});

// ---------- round seven: sight ----------
test('r6sight-1: a death burst out of your sight does not name the monster; close by it is heard as something bursting', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  const g = darkRow('r6s-burst'), p = g.player;
  const b = g.spawn('bloat', p.x + 3, p.y, { asleep: true }), rat = g.spawn('rat', p.x + 4, p.y, { asleep: true });
  quiet(() => g.afterMove());
  assert.ok(!g.canSee(b));
  assert.deepEqual(lines(g, () => g.damage(b, 999, 'melee', rat)), ['Something bursts nearby.'], 'heard, not named');
  g.s.monsters = [];
  const b2 = g.spawn('bloat', p.x + 3, p.y);
  assert.deepEqual(lines(g, () => g.damage(b2, 999, 'thrown', p)), ['You hear something die.', 'Something bursts nearby.'], 'your own kill, unseen');
  g.s.monsters = [];
  const b3 = g.spawn('bloat', p.x + 8, p.y, { asleep: true }), r3 = g.spawn('rat', p.x + 9, p.y, { asleep: true });
  quiet(() => g.afterMove());
  assert.deepEqual(lines(g, () => g.damage(b3, 999, 'melee', r3)), [], 'too far to hear');
  g.s.monsters = [];
  const b4 = g.spawn('bloat', p.x + 1, p.y, { asleep: true }), r4 = g.spawn('rat', p.x + 2, p.y, { asleep: true });
  quiet(() => g.afterMove());
  assert.ok(g.canSee(b4));
  assert.ok(lines(g, () => g.damage(b4, 999, 'melee', r4)).includes('The marsh bloat bursts in a cloud of choking gas!'), 'named in sight');
});

test('r6sight-2: a contract a death out of your sight finished is counted at once and told on your next arrival; a grudge lantern out of sight is not told', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  const g = darkRow('r6s-contract'), p = g.player;
  const spot = unseenFloor(g, 8);
  assert.ok(spot);
  const B = (g.s.bounty ||= { offers: [], active: [], paid: 0, posted: -1 });
  const told = /^Contract fulfilled: Slay 1 cave rat\./;
  B.active = [{ id: 'c1', kind: 'slay', target: 'rat', n: 1, base: g.s.stats.kills.rat || 0, gold: 30 }];
  const rat = g.spawn('rat', spot.x, spot.y, { asleep: true });
  quiet(() => g.afterMove());
  assert.ok(!g.canSee(rat));
  const n0 = (g.s.chronOut || []).length;
  assert.deepEqual(lines(g, () => g.damage(rat, 99, 'burning', null)), [], 'nothing names it');
  assert.ok(B.active[0].done && B.active[0].untold, 'done, and not told yet');
  assert.ok((g.s.chronOut || []).slice(n0).some((e) => e.t === 'contract' && e.act === 'done'), 'the Chronicle counts it at once');
  const rat2 = g.spawn('rat', p.x + 1, p.y, { asleep: true }); quiet(() => g.afterMove());
  assert.ok(!lines(g, () => g.damage(rat2, 99, 'thrown', p)).some((t) => told.test(t)), 'not on the next kill you see');
  // Saved and loaded, then told on your next arrival, once.
  const g2 = reload(g);
  assert.equal(lines(g2, () => g2.enterLevel(5)).filter((t) => told.test(t)).length, 1, 'told on arrival');
  assert.ok(!g2.s.bounty.active[0].untold);
  assert.equal(lines(g2, () => g2.enterLevel(6)).filter((t) => told.test(t)).length, 0, 'once');
  // A unique another monster kills out of sight: the same.
  g.s.monsters = [];
  B.active = [{ id: 'c2', kind: 'unique', target: 'grisk', n: 1, gold: 80 }];
  const gr = g.spawn('grisk', spot.x, spot.y, { asleep: true }), killer = g.spawn('rat', spot.x + 1, spot.y, { asleep: true });
  quiet(() => g.afterMove());
  assert.deepEqual(lines(g, () => g.damage(gr, 999, 'melee', killer)), []);
  assert.ok(B.active[0].done);
  // In sight, told at once, as ever.
  B.active = [{ id: 'c3', kind: 'slay', target: 'rat', n: 1, base: g.s.stats.kills.rat || 0, gold: 30 }];
  const r3 = g.spawn('rat', p.x + 1, p.y, { asleep: true }); quiet(() => g.afterMove());
  assert.ok(lines(g, () => g.damage(r3, 99, 'thrown', p)).some((t) => told.test(t)), 'told at once in sight');
  // A grudge-holder killed out of sight: its lantern and oil lie there, unsaid.
  g.s.monsters = []; g.s.items = [];
  const gh = g.spawn('goblin', spot.x, spot.y, { asleep: true }), r4 = g.spawn('rat', spot.x + 1, spot.y, { asleep: true });
  gh.grudge = { name: 'Old Wenna', gutter: null, heirloom: null };
  quiet(() => g.afterMove());
  assert.deepEqual(lines(g, () => g.damage(gh, 999, 'melee', r4)), []);
  assert.ok(g.s.items.some((it) => it.type === 'oil' && it.x === spot.x && it.y === spot.y), 'the oil is there to be found');
  const gh2 = g.spawn('goblin', p.x + 1, p.y, { asleep: true }); gh2.grudge = { name: 'Old Wenna', gutter: null, heirloom: null };
  quiet(() => g.afterMove());
  assert.ok(lines(g, () => g.damage(gh2, 999, 'thrown', p)).some((t) => /Old Wenna's lantern clatters/.test(t)), 'told in sight');
});

test('r6sight-3: what a death out of your sight sets off (a splash, a glow, a torch’s fire, a lantern back in the line) is not drawn; a thrown splash still is', () => {
  installChronicleRender(Renderer);
  const g = darkRow('r6s-fx'), p = g.player;
  const spot = unseenFloor(g, 8);
  assert.ok(spot && g.isFree(spot.x + 1, spot.y));
  const drawn = (setup) => {
    g.s.monsters = [];
    const [m, killer] = setup();
    quiet(() => g.afterMove());
    assert.ok(!g.canSee(m) && !g.level.seen[idx(g.level, m.x, m.y)]);
    return withCanvas(() => {
      const r = newRenderer(g);
      r.parts = []; r.flashes = [];
      quiet(() => g.damage(m, 999, 'melee', killer));
      const ts = g.fx.map((e) => e.t);
      r.consume(g.fx);
      return { ts, n: r.parts.length + r.flashes.length };
    });
  };
  const at = (type, extra) => () => { const m = g.spawn(type, spot.x, spot.y, { asleep: true }); Object.assign(m, extra); return [m, g.spawn('rat', spot.x + 1, spot.y, { asleep: true })]; };
  const bloat = drawn(at('bloat'));
  assert.ok(bloat.ts.includes('splash') && bloat.n === 0, `a burst: ${JSON.stringify(bloat)}`);
  const beetle = drawn(at('lampback'));
  assert.ok(beetle.ts.includes('radiance') && beetle.n === 0, `a glow: ${JSON.stringify(beetle)}`);
  const grudge = drawn(at('goblin', { grudge: { name: 'Old Wenna', gutter: null, heirloom: null } }));
  assert.ok(grudge.ts.includes('gutter') && grudge.n === 0, `a lantern: ${JSON.stringify(grudge)}`);
  // A tallow goblin's torch dropping into grease out of sight: neither the torch nor the grease it lights is drawn.
  const torch = GREASE.torch;
  GREASE.torch = 1; g.tallowLevel = () => true;
  try {
    const lit = drawn(() => { g.addSurface(spot.x, spot.y, 'grease'); return at('goblin')(); });
    assert.ok(lit.ts.includes('torch') && lit.ts.includes('ignite') && lit.n === 0, `a torch in grease: ${JSON.stringify(lit)}`);
  } finally { GREASE.torch = torch; delete g.tallowLevel; g.clearSurface(spot.x, spot.y); }
  // A flask you throw into the dark: you know where it lands, and its splash shows.
  withCanvas(() => {
    const r = newRenderer(g);
    r.parts = []; r.flashes = [];
    g.splash(spot.x, spot.y, 1, () => {}, '#ff9a4a');
    r.consume(g.fx);
    assert.ok(r.flashes.length === 1 && r.parts.length > 0, 'a thrown splash is drawn');
  });
  // In sight, drawn as ever.
  g.s.monsters = [];
  const b = g.spawn('bloat', p.x + 1, p.y, { asleep: true }), k = g.spawn('rat', p.x + 2, p.y, { asleep: true });
  quiet(() => g.afterMove());
  withCanvas(() => {
    const r = newRenderer(g);
    r.parts = []; r.flashes = [];
    quiet(() => g.damage(b, 999, 'melee', k));
    r.consume(g.fx);
    assert.ok(r.flashes.length >= 1, 'a burst in sight flashes');
  });
  // r7fix-1: a bloat out of view bursting beside a goblin you can see: the cloud over the goblin is drawn.
  g.s.monsters = [];
  quiet(() => { g.setDial(1, true); g.afterMove(); });
  const gob = g.spawn('goblin', p.x + 3, p.y, { asleep: true }), b2 = g.spawn('bloat', p.x + 4, p.y, { asleep: true }), k2 = g.spawn('rat', p.x + 5, p.y, { asleep: true });
  quiet(() => g.afterMove());
  assert.ok(g.canSee(gob) && !g.canSee(b2), 'the goblin is seen, the bloat is not');
  withCanvas(() => {
    const r = newRenderer(g);
    r.parts = []; r.flashes = [];
    quiet(() => g.damage(b2, 999, 'melee', k2));
    assert.ok(gob.hp < gob.maxHp, 'the burst reaches the goblin');
    const fx = JSON.stringify(g.fx.map((e) => [e.t, !!e.hidden]));
    r.consume(g.fx);
    assert.ok(r.flashes.length === 1, `the burst over a cell in view is drawn: ${fx}`);
  });
  quiet(() => g.setDial(0, true));
});

test('items-1: an unknown wand zaps as a plain bolt in its wood’s colour, and is refused at a wall by the shape you believe it has', () => {
  const g = newGame('items1-wand'), p = g.player;
  quiet(() => g.enterLevel(3));
  g.s.monsters = []; g.s.wanderers = 1e9;
  const lv = g.level;
  let at = null;
  for (let y = 2; y < lv.h - 2 && !at; y++) for (let x = 2; x < lv.w - 5 && !at; x++) {
    if ([0, 1, 2, 3].every((k) => lv.tiles[idx(lv, x + k, y)] === T.FLOOR) && lv.tiles[idx(lv, x - 1, y)] === T.WALL && !g.itemsAt(x, y).length) at = [x, y];
  }
  assert.ok(at);
  p.x = at[0]; p.y = at[1]; quiet(() => g.afterMove());
  // Zapped at empty floor: nothing obvious happens, and the bolt shows only the wood.
  for (const type of ['w_slow', 'w_swap', 'w_beckon']) {
    const w = g.makeItem(type, { charges: 5 }); p.inv.push(w);
    assert.ok(!g.isKnown(w));
    g.fx = [];
    assert.equal(quiet(() => g.zapWand(w.id, p.x + 3, p.y)), true);
    assert.ok(!g.isKnown(w), `${type} stays unknown`);
    const shot = g.fx.filter((e) => e.t === 'proj' || e.t === 'beam');
    assert.deepEqual(shot.map((e) => [e.t, e.glyph, e.colour]), [['proj', '*', g.itemColour(w)]], `${type}: ${JSON.stringify(shot)}`);
    p.inv.splice(p.inv.indexOf(w), 1);
  }
  // At the wall beside you: every unknown wand is refused, digging too, at no cost (the preview says Blocked).
  for (const type of ['w_dig', 'w_slow']) {
    const w = g.makeItem(type, { charges: 5 }); p.inv.push(w);
    const t = g.s.turn;
    assert.equal(quiet(() => g.zapWand(w.id, p.x - 1, p.y)), false, type);
    assert.equal(g.s.turn, t); assert.equal(w.charges, 5); assert.ok(!g.isKnown(w));
    assert.equal(g.s.log.at(-1).text, 'There is no room to zap that way.');
    p.inv.splice(p.inv.indexOf(w), 1);
  }
  // Known, a wand of digging bores into the rock, and a known wand draws its own bolt.
  g.identify('w_dig'); g.identify('w_swap');
  const dig = g.makeItem('w_dig', { charges: 5 }); p.inv.push(dig);
  assert.equal(quiet(() => g.zapWand(dig.id, p.x - 1, p.y)), true);
  const sw = g.makeItem('w_swap', { charges: 5 }); p.inv.push(sw);
  g.fx = [];
  quiet(() => g.zapWand(sw.id, p.x + 3, p.y));
  assert.ok(g.fx.some((e) => e.t === 'proj' && e.glyph === reg.item.w_swap.bolt && e.colour === reg.item.w_swap.colour));
});

test('items-1: an unknown wand zapped at something you cannot see draws nothing of its own (no bile, dread, haste or blink)', () => {
  for (const [type, own] of [['w_gall', 'gall'], ['w_fright', 'dread'], ['w_quicken', 'quicken'], ['w_tele', 'blink']]) {
    const g = newGame(`items1-own-${type}`), p = g.player;
    quiet(() => g.enterLevel(5));
    g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
    const lv = g.level;
    for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
    lv.traps = []; lv.lamp = null; lv.darkZones = []; delete lv.surf; lv.lit.fill(0); lv.seen.fill(1);
    p.x = 22; p.y = 19; p.oil = 1000;
    quiet(() => { g.setDial(1, true); lv.version = (lv.version || 0) + 1; g.lightDirty(); g.afterMove(); });
    const m = g.spawn('goblin', 28, 19, { asleep: false }); quiet(() => g.afterMove());
    assert.ok(!g.canSee(m), `${type}: the goblin is in the dark`);
    const w = g.makeItem(type, { charges: 5 }); p.inv.push(w);
    g.fx = []; g.monsterTurn = () => {};
    assert.equal(quiet(() => g.zapWand(w.id, 28, 19)), true);
    assert.ok(!g.isKnown(w), `${type} stays unknown`);
    assert.equal(g.s.log.at(-1).text, 'Nothing obvious happens.');
    assert.ok(!g.fx.some((e) => e.t === own), `${type}: ${JSON.stringify(g.fx.map((e) => e.t))}`);
    // Known, and in sight, it draws its own as ever.
    g.identify(type);
    const m2 = g.spawn('goblin', 24, 19, { asleep: false }); quiet(() => g.afterMove());
    g.fx = [];
    quiet(() => g.zapWand(w.id, 24, 19));
    assert.ok(g.fx.some((e) => e.t === own), `${type} known: ${JSON.stringify(g.fx.map((e) => e.t))}`);
    assert.ok(m2);
  }
});

test('r6sight-4: a mod mimic posing as a wand or staff shows the charges one found below always has; a bundle is unmasked by its count', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  const mk = (id, glyph, name) => ({ name: id, setup(api) { api.addMonster({ id, name, glyph: 'm', colour: '#a08060', hp: 20, atk: '1d6', acc: 60, dodge: 5, armour: 1, speed: 100, xp: 10, depth: [3, 10], freq: 0, mimic: { glyph, colour: '#cccccc', name: 'a thing' } }); } });
  const mreg = buildRegistry(modBase, [...mods, mk('wandmimic', '¦', 'wand mimic'), mk('staffmimic', '|', 'staff mimic'), mk('quivermimic', '{', 'quiver lurker')]);
  let wands = 0, staves = 0;
  for (let t = 0; t < 12; t++) {
    const k = quiet(() => new Game(mreg).newRun(`r6s-guise-${t}`)); quiet(() => k.enterLevel(7));
    for (const it of mreg.items) if (it.kind === 'wand') k.identify(it.id);
    for (const [type, kind] of [['wandmimic', 'wand'], ['staffmimic', 'staff']]) {
      const gi = k.guiseItem(k.spawn(type, 1 + t, 1));
      if (!gi) continue;
      const d = mreg.item[gi.type];
      assert.equal(d.kind, kind);
      const [lo, hi] = d.charges || (kind === 'wand' ? [3, 8] : [1, d.max ?? 2]);
      assert.ok(gi.charges >= lo && gi.charges <= hi && gi.charges > 0, `${k.itemName(gi)}: charges as found below`);
      assert.doesNotMatch(k.itemName(gi), /\(0[)/]/, k.itemName(gi));
      if (kind === 'wand') wands++; else staves++;
    }
  }
  assert.ok(wands && staves, 'the test needs both');
  // A bundle is unmasked by the name it wore: its count and all.
  const k = quiet(() => new Game(mreg).newRun('r6s-guise-q')); quiet(() => k.enterLevel(7));
  k.s.monsters = [];
  const p = k.player, [dx, dy] = N4.find(([dx, dy]) => k.isFree(p.x + dx, p.y + dy));
  const q = k.spawn('quivermimic', p.x + dx, p.y + dy), gi = k.guiseItem(q);
  assert.ok(gi && gi.qty > 1, 'it passes for a bundle');
  quiet(() => k.afterMove());
  assert.ok(lines(k, () => k.revealMimic(q)).includes(`The ${k.itemName(gi)} were a quiver lurker!`));
});

test('r6sight-5: auto-explore never goes back and forth for ever between a quay and the canal beside an umbral arch; any A-B-A-B stops it with a word', () => {
  const g = newGame('emap-2');
  quiet(() => g.enterLevel(6));
  g.s.monsters = g.s.monsters.filter((m) => g.mdef(m).townsfolk || m.peaceful); g.s.wanderers = 1e9;
  const p = g.player, at = [];
  let why = null;
  quiet(() => { for (let k = 0; k < 700 && !why; k++) { p.oil = 99999; p.hp = p.maxHp; g.interrupt = null; why = g.exploreStep(); at.push(`${p.x},${p.y}`); } });
  assert.ok(why || new Set(at.slice(-20)).size > 2, `explore settles or moves on (ends ${at.slice(-4)}: ${why})`);
  assert.notEqual(why, EXPLORE_UNSETTLED, 'the plan itself is stable here');
  // The safety net: an explore whose plan flips between two tiles stops on the fourth step.
  const h = darkRow('r6s-flip'), q = h.player, a = [q.x, q.y], b = [q.x + 1, q.y];
  h.pathTo = () => [q.x === a[0] ? b : a];
  const said = [];
  quiet(() => { for (let k = 0; k < 5; k++) said.push(h.exploreStep()); });
  assert.deepEqual(said, [null, null, null, EXPLORE_UNSETTLED, EXPLORE_UNSETTLED], `${said}`);
  assert.deepEqual([q.x, q.y], b, 'three steps, then it stops, and stays stopped');
  // A turn of your own starts the trail afresh.
  quiet(() => h.wait());
  assert.equal(quiet(() => h.exploreStep()), null);
});

// ---------- round seven: aim ----------
test('r6aim-1: an exchange in the dark does not name what you changed places with (sight is taken before the swap)', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  {
    const g = darkRow('r6aim1'), p = g.player;
    const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true }); quiet(() => g.afterMove());
    assert.ok(!g.canSee(gob));
    const w = g.makeItem('w_swap', { charges: 5 }); g.addToInventory(w);
    const px = p.x, said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    assert.equal(p.x - px, 5, 'the swap still happens');
    assert.ok(said.includes('You and something change places!'), `${said}`);
    assert.ok(!said.some((t) => /goblin/.test(t)), `${said}`);
    assert.ok(g.isKnown(w), 'changing places is noticed: the wand is known');
  }
  {
    // In sight, as ever: named.
    const g = darkRow('r6aim1-seen'), p = g.player;
    quiet(() => { g.setDial(4, true); g.afterMove(); });
    const gob = g.spawn('goblin', p.x + 3, p.y, { asleep: true }); quiet(() => g.afterMove());
    assert.ok(g.canSee(gob));
    const w = g.makeItem('w_swap', { charges: 5 }); g.addToInventory(w);
    assert.ok(lines(g, () => g.zapWand(w.id, p.x + 7, p.y)).includes('You and the tunnel goblin change places!'));
  }
  {
    // Unseen before, but it lands in the flames you stood in, in plain view: named, and its catching is told.
    const g = darkRow('r6aim1-fire'), p = g.player;
    const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true });
    g.addSurface(p.x, p.y, 'fire'); quiet(() => g.afterMove());
    assert.ok(!g.canSee(gob));
    const w = g.makeItem('w_swap', { charges: 5 }); g.addToInventory(w);
    const said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    assert.ok(gob.status.burning > 0, 'it caught');
    assert.ok(said.includes('The tunnel goblin lands in the flames and catches.'), `${said}`);
    assert.ok(said.includes('You and the tunnel goblin change places!'), `${said}`);
  }
});

test('r6aim-2: an unknown wand of beckoning that drags something part of the way in the dark stays unknown; one seen stopping short is not said to reach you', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  {
    const g = darkRow('r6aim2'), p = g.player;
    g.level.tiles[idx(g.level, p.x + 2, p.y)] = T.CHASM;
    const gob = g.spawn('goblin', p.x + 6, p.y, { asleep: true }); quiet(() => g.afterMove());
    const w = g.makeItem('w_beckon', { charges: 5 }); g.addToInventory(w);
    const said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    const far = Math.max(Math.abs(gob.x - p.x), Math.abs(gob.y - p.y));
    assert.ok(gob.x - p.x < 6 && far > 1, `it was dragged in, but not to your side (${gob.x - p.x})`);
    assert.ok(!g.canSee(gob));
    assert.ok(!g.isKnown(w), `beckoning stays unknown: ${said}`);
    assert.ok(said.includes('Nothing obvious happens.') && !said.some((t) => /hauled|tugged/.test(t)), `${said}`);
  }
  {
    const g = darkRow('r6aim2-seen'), p = g.player;
    quiet(() => { g.setDial(4, true); g.afterMove(); });
    g.level.tiles[idx(g.level, p.x + 2, p.y)] = T.CHASM;
    const gob = g.spawn('goblin', p.x + 5, p.y, { asleep: true }); quiet(() => g.afterMove());
    assert.ok(g.canSee(gob));
    const w = g.makeItem('w_beckon', { charges: 5 }); g.addToInventory(w);
    const said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    assert.ok(gob.x - p.x < 5);
    assert.ok(said.includes('The tunnel goblin is hauled towards you, but something is in the way.'), `${said}`);
    assert.ok(!said.some((t) => /hauled in to you/.test(t)), `${said}`);
    assert.ok(g.isKnown(w));
  }
  {
    // Seen on a lit tile beyond the lantern, it is dragged into the dark: you saw the haul begin, so the wand is known.
    const g = darkRow('r6aim2-lit'), p = g.player, lv = g.level;
    quiet(() => { g.setDial(2, true); g.afterMove(); });
    for (let k = 8; k <= 9; k++) lv.lit[idx(lv, p.x + k, p.y)] = 1;
    lv.tiles[idx(lv, p.x + 6, p.y)] = T.CHASM;
    const gob = g.spawn('goblin', p.x + 8, p.y, { asleep: true }); quiet(() => g.afterMove());
    assert.ok(g.canSee(gob));
    const w = g.makeItem('w_beckon', { charges: 5 }); g.addToInventory(w);
    let at = null; const mv = g.moveMonster.bind(g); g.moveMonster = (m, x, y) => { mv(m, x, y); at ??= x - p.x; }; // the haul's step, not its own walk after
    const said = lines(g, () => g.zapWand(w.id, p.x + 8, p.y));
    assert.equal(at, 7, 'hauled one step, into the dark');
    assert.ok(g.isKnown(w), `the wand is known: ${said}`);
    assert.ok(said.includes('The tunnel goblin is hauled towards you, into the dark.'), `${said}`);
    assert.ok(!said.some((t) => /hauled in to you|Nothing obvious/.test(t)), `${said}`);
  }
});

test('r6aim-3: the hook goes by what you know: a mimic in disguise between does not block its aim for free; the swing is spent on it and unmasks it', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  const g = darkRow('r6aim3'), p = g.player;
  quiet(() => { g.setDial(4, true); g.afterMove(); });
  const hook = g.makeItem('lamphook'); g.addToInventory(hook); p.equip.weapon = hook.id;
  const gob = g.spawn('goblin', p.x + 2, p.y), mm = g.spawn('mimic', p.x + 1, p.y);
  quiet(() => g.afterMove());
  assert.ok(g.canSee(gob) && mm.disguised && !g.aimKnows(mm));
  assert.equal(g.hookPath(gob.x, gob.y, true).target, gob, 'the aim passes the "item"');
  assert.equal(g.hookPath(gob.x, gob.y).target, undefined, 'the real hook does not');
  // The v aim: the goblin is listed and the banner is the plain one.
  const ui = bareUi(g); let said = null; ui.banner = (t) => { said = t; };
  withPage(() => ui.startTarget(hook.id, 'hook'));
  assert.deepEqual(ui.targeting.list.map((m) => m.type), ['goblin']);
  assert.ok(/^Hook with your/.test(said) && !/nothing in reach|in the way/.test(said), said);
  // Enter: the turn is spent, the mimic unmasked, the goblin untouched.
  const t0 = g.s.turn, hp = gob.hp;
  const log = lines(g, () => assert.equal(g.hookAt(gob.x, gob.y), true));
  assert.equal(g.s.turn - t0, 1, 'a turn passes');
  assert.ok(!mm.disguised && log.some((t) => /was a coffer mimic!/.test(t)), `${log}`);
  assert.equal(gob.hp, hp);
  // A known creature in the way still refuses for nothing.
  const t1 = g.s.turn;
  assert.equal(quiet(() => g.hookAt(gob.x, gob.y)), false);
  assert.equal(g.s.turn, t1);
});

test('r6aim-4: the wand of dawn names a creature of shadow its own ray lit, and a death in that light is seen', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  for (const type of ['shade', 'hush']) {
    const g = darkRow(`r6aim4-${type}`, 11), p = g.player;
    const m = g.spawn(type, p.x + 4, p.y, { asleep: true }); m.hp = m.maxHp = 200; quiet(() => g.afterMove());
    assert.ok(!g.canSee(m) && g.los[idx(g.level, m.x, m.y)], 'in your line of sight, but dark');
    const w = g.makeItem('w_light', { charges: 5 }); g.addToInventory(w);
    const said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    assert.ok(said.includes(`The ${g.mdef(m).name} shrieks in the light!`), `${said}`);
  }
  {
    const g = darkRow('r6aim4-kill', 11), p = g.player;
    const m = g.spawn('shade', p.x + 4, p.y, { asleep: true }); m.hp = 1; quiet(() => g.afterMove());
    const w = g.makeItem('w_light', { charges: 5 }); g.addToInventory(w);
    const said = lines(g, () => g.zapWand(w.id, p.x + 7, p.y));
    assert.ok(m.hp <= 0 && said.some((t) => /^The gloom shade /.test(t) && !/shrieks/.test(t)) && !said.includes('You hear something die.'), `${said}`);
  }
  {
    // The beaconstaff's light likewise: what dies in it is seen.
    const g = darkRow('r6aim4-beacon', 11), p = g.player;
    const m = g.spawn('shade', p.x + 5, p.y, { asleep: true }); m.hp = 1; quiet(() => g.afterMove());
    assert.ok(!g.canSee(m));
    const st = g.makeItem('st_beacon', { charges: 2 }); g.addToInventory(st);
    const said = lines(g, () => g.zapWand(st.id, p.x + 5, p.y));
    assert.ok(m.hp <= 0 && said.some((t) => /^The gloom shade /.test(t)) && !said.includes('You hear something die.'), `${said}`);
  }
});

test('r6aim-5: the wand of fright unmasks a mimic in disguise it strikes in view, as the other bolt wands do', () => {
  const lines = (g, fn) => { const n = g.s.log.length; quiet(fn); return g.s.log.slice(n).map((e) => e.text); };
  const g = darkRow('r6aim5'), p = g.player;
  quiet(() => { g.setDial(4, true); g.afterMove(); });
  const gob = g.spawn('goblin', p.x + 4, p.y), mm = g.spawn('mimic', p.x + 2, p.y);
  quiet(() => g.afterMove());
  assert.ok(mm.disguised);
  const w = g.makeItem('w_fright', { charges: 5 }); g.addToInventory(w);
  const said = lines(g, () => g.zapWand(w.id, gob.x, gob.y));
  assert.ok(!mm.disguised, `${said}`);
  assert.ok(said.some((t) => /was a coffer mimic!/.test(t)) && said.includes('The coffer mimic shrieks and flees!'), `${said}`);
  assert.ok(g.isKnown(w) && mm.status.afraid && !gob.status.afraid);
});

test('fixes7 mods-1: MODDING says when onDeath runs: before `carries` is dropped, and the \'kill\' event after', () => {
  const seen = [];
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [{ name: 'carrier', setup(api) {
    api.addMonster({ id: 'carrier', name: 'the Carrier', glyph: 'C', colour: '#fff', hp: 10, atk: '1d2', acc: 50, dodge: 0, armour: 0, speed: 100, xp: 1, depth: [2, 4], unique: true, uniqueChance: 0, carries: 'r_blade',
      onDeath(game, m) { seen.push(['onDeath', game.s.items.filter((i) => i.type === 'r_blade' && i.x === m.x && i.y === m.y).length]); } });
    api.on('kill', (game, m) => { if (m.type === 'carrier') seen.push(['kill', game.s.items.filter((i) => i.type === 'r_blade' && i.x === m.x && i.y === m.y).length]); });
  } }]);
  const g = quiet(() => new Game(r).newRun('mods1'));
  g.enterLevel(2);
  const at = g.freeNear(g.player.x, g.player.y, 2, { type: 'carrier' });
  g.damage(g.spawn('carrier', at.x, at.y, {}), 999, 'melee', g.player);
  assert.deepEqual(seen, [['onDeath', 0], ['kill', 1]]);
  assert.match(readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8'), /onDeath\(game, m, source\) \{ \/\* when it dies, before `carries` is dropped \('kill' comes after\) \*\/ \}/);
});

// ---------- eighth hunt: credit and items ----------
test('fixes8 combat-1: a burn or poison ticking does not tell a monster where you stand; the potion of the unseen, lampblack and a banishing keep their word', () => {
  const at = (m, p) => !!m.target && m.target.x === p.x && m.target.y === p.y;
  for (const st of ['burning', 'poison']) for (const hide of ['p_unseen', 's_lampblack', 'teleport']) {
    const g = arena(`fix8-c1-${st}-${hide}`, 'wanderer', 0), p = g.player, lv = g.level;
    const m = put(g, 'goblin', p.x + 7, p.y); m.hp = m.maxHp = 60;
    g.damage(m, 1, 'thrown', p); // your own blow tells it where you stand
    assert.ok(m.hunting && at(m, p), 'your blow puts it on your trail');
    g.addStatus(m, st, 10);
    if (hide === 'teleport') assert.ok(g.teleportMonster(m)); else quiet(() => reg.item[hide].use(g));
    assert.ok(!m.hunting && !m.target, `${st}/${hide}: it lost you`);
    for (let t = 0; t < 8 && !g.s.over; t++) {
      quiet(() => g.wait());
      assert.ok(m.hp > 0 && m.status[st], 'still ticking');
      if (hide === 'teleport') assert.ok(g.los[idx(lv, m.x, m.y)] || !at(m, p), `${st}/teleport: out of sight it does not know where you are (turn ${t})`);
      else assert.ok(!m.hunting && dist(m.x, m.y, p.x, p.y) > 1, `${st}/${hide}: it does not come for you (turn ${t})`);
    }
  }
  // Another monster's blow, a trap or the world's fire wakes a sleeper, but does not hand it your place.
  const g = arena('fix8-c1-wake', 'wanderer', 0), p = g.player;
  const m = put(g, 'goblin', p.x + 7, p.y); m.hp = m.maxHp = 60; m.asleep = true; m.hunting = false;
  const o = put(g, 'goblin', p.x + 8, p.y);
  g.damage(m, 1, 'melee', o);
  assert.ok(!m.asleep && !m.hunting && !m.target);
  g.damage(m, 1, 'fire', null);
  assert.ok(!m.hunting && !m.target);
});

test('fixes8 combat-1 (review): a glow jelly split by a burn or poison ticking does not split off a creature that finds you through the potion of the unseen', () => {
  for (const how of ['p_fire', 'p_gall']) {
    const g = arena('fix8-c1-jelly-' + how, 'wanderer', 0), p = g.player;
    p.hp = p.maxHp = 500;
    const m = put(g, 'jelly', p.x + 7, p.y); m.hp = m.maxHp = 40; m.hunting = false;
    const th = g.makeItem(how); p.inv.push(th); quiet(() => g.throwItem(th.id, m.x, m.y));
    const pot = g.makeItem('p_unseen'); p.inv.push(pot); quiet(() => g.useItem(pot.id));
    let most = 0;
    for (let t = 0; t < 16 && !g.s.over; t++) {
      quiet(() => g.wait());
      most = Math.max(most, g.s.monsters.filter((o) => o.type === 'jelly' && o.hp > 0).length);
      for (const o of g.s.monsters) assert.ok(o.hp <= 0 || dist(o.x, o.y, p.x, p.y) > 1, `${how}: nothing comes to you (turn ${t})`);
    }
    assert.ok(most > 1, `${how}: the jelly split`);
  }
  // A split from your own blow still knows where you are, as its parent does.
  const g = arena('fix8-c1-jelly-blow', 'wanderer', 0), p = g.player;
  const m = put(g, 'jelly', p.x + 3, p.y); m.hp = m.maxHp = 40; m.hunting = false;
  g.damage(m, 2, 'thrown', p);
  const c = g.s.monsters.find((o) => o !== m && o.type === 'jelly');
  assert.ok(c && c.hunting && c.target && c.target.x === p.x && c.target.y === p.y);
});

test('fixes8 combat-2: an oil barrel a monster\'s fire sets off is not yours: what its blast kills, the burns it leaves, the slick it lights and the barrels it sets hissing', () => {
  const g = arena('fix8-c2', 'wanderer', 0), p = g.player, lv = g.level;
  const grisk = put(g, 'grisk', p.x + 6, p.y);
  const a = put(g, 'goblin', p.x + 3, p.y); a.hp = a.maxHp = 60; // in the fling's line
  const b = put(g, 'goblin', p.x + 4, p.y + 2); b.hp = 1; // off the line, in the blast
  const bx = p.x + 3, by = p.y + 1, cx = p.x + 1, cy = p.y + 2;
  lv.tiles[idx(lv, bx, by)] = T.BARREL; lv.tiles[idx(lv, cx, cy)] = T.BARREL; lv.version++;
  quiet(() => g.afterMove());
  quiet(() => g.startTell(grisk, g.tellsOf(grisk).find((t) => t.id === 'fling')));
  p.y -= 4; quiet(() => g.afterMove()); // out of the line, and out of the blast
  quiet(() => g.resolveTell(grisk));
  grisk.status.asleep = 50;
  assert.ok(a.status.burning && a.burnNotYours, 'Grisk set A alight');
  for (let y = by - 2; y <= by + 2; y++) for (let x = bx - 2; x <= bx + 2; x++) if (!g.surfaceAt(x, y) && tileAt(g, x, y) === T.FLOOR) g.addSurface(x, y, 'grease'); // the Tallow Exchange's grease round it
  const xp0 = p.xp;
  quiet(() => g.landmarkTurn());
  assert.notEqual(tileAt(g, bx, by), T.BARREL, 'the barrel went up');
  assert.ok(b.hp <= 0, 'B died in the blast');
  assert.deepEqual(g.s.stats.kills, {}, 'not your kill');
  assert.equal(p.xp, xp0);
  assert.ok(a.hp <= 0 || a.burnNotYours, 'A\'s burn is still not yours');
  let fires = 0;
  for (let i = 0; i < lv.surf.length; i++) if (lv.surf[i] && lv.surf[i] === lv.surf[idx(lv, bx, by)]) { fires++; assert.ok(lv.surfBy?.[i], 'the slick burns as theirs'); }
  assert.ok(fires > 0);
  assert.deepEqual(lv.fuses.map((f) => [f[0], f[1], f[3]]), [[cx, cy, 1]], 'the next barrel hisses as theirs');
  g.s.turn++; quiet(() => g.landmarkTurn()); // the hissing barrel goes up
  assert.notEqual(tileAt(g, cx, cy), T.BARREL);
  fires = 0;
  for (let i = 0; i < lv.surf.length; i++) if (lv.surf[i] && lv.surf[i] === lv.surf[idx(lv, bx, by)]) { fires++; assert.ok(lv.surfBy?.[i], 'its blast leaves the first slick theirs, and lights its own as theirs'); }
  assert.ok(fires > 0);
  assert.deepEqual(g.s.stats.kills, {});
  // A monster's fire hitting you beside a barrel sets it off as theirs, too: Grisk's fling, and the burn it leaves you.
  for (let k = 0; k < 4; k++) {
    const f = arena('fix8-c2-you-' + k, 'wanderer', 0), fp = f.player, fl = f.level;
    const gr = put(f, 'grisk', fp.x + 5, fp.y);
    const rx = fp.x, ry = fp.y + 1; fl.tiles[idx(fl, rx, ry)] = T.BARREL; fl.version++;
    const gb = put(f, 'goblin', fp.x - 1, fp.y + 2); gb.hp = 1; gb.asleep = true;
    quiet(() => f.afterMove());
    quiet(() => f.startTell(gr, f.tellsOf(gr).find((t) => t.id === 'fling')));
    const hp0 = fp.hp, fxp = fp.xp;
    quiet(() => f.resolveTell(gr));
    assert.ok(fp.hp < hp0, 'the fling caught you');
    gr.status.asleep = 50;
    quiet(() => f.landmarkTurn());
    assert.notEqual(tileAt(f, rx, ry), T.BARREL, 'the barrel went up');
    assert.ok(gb.hp <= 0);
    assert.deepEqual(f.s.stats.kills, {}, 'not your kill');
    assert.equal(fp.xp, fxp);
    assert.ok(fp.hp <= 0 || fp.burnNotYours, 'your burn is still Grisk\'s');
  }
  // A barrel your own fire sets off is yours, as before.
  const h = arena('fix8-c2-yours', 'wanderer', 0), q = h.player, hl = h.level;
  const gob = put(h, 'goblin', q.x + 4, q.y); gob.hp = 1;
  const burner = put(h, 'goblin', q.x + 5, q.y + 1); burner.hp = burner.maxHp = 60;
  hl.tiles[idx(hl, q.x + 5, q.y)] = T.BARREL; hl.version++;
  h.addStatus(burner, 'burning', 5); // your fire (no burnNotYours)
  quiet(() => h.landmarkTurn());
  assert.ok(gob.hp <= 0);
  assert.equal(h.s.stats.kills.goblin, 1);
});

test('fixes8 combat-3: what the burst of a bloat you burnt to death kills is yours, and so is the poison it leaves; a monster\'s fire leaves neither yours', () => {
  for (const theirs of [false, true]) {
    const g = arena('fix8-c3-' + theirs, 'wanderer', 0), p = g.player;
    const bl = put(g, 'bloat', p.x + 4, p.y); bl.hp = 1;
    const gob = put(g, 'goblin', p.x + 5, p.y); gob.hp = 1;
    const tough = put(g, 'goblin', p.x + 4, p.y + 1); tough.hp = tough.maxHp = 60;
    g.addStatus(bl, 'burning', 3);
    if (theirs) bl.burnNotYours = true;
    quiet(() => g.monsterTurn(bl)); // its burn finishes it
    assert.ok(bl.hp <= 0 && gob.hp <= 0 && tough.hp > 0 && tough.status.poison);
    if (theirs) { assert.deepEqual(g.s.stats.kills, {}); assert.ok(!tough.poisonYours); }
    else { assert.deepEqual(g.s.stats.kills, { bloat: 1, goblin: 1 }); assert.ok(tough.poisonYours); }
  }
});

test('fixes8 combat-4: poison you deal earns the kill as your fire does (not once a monster\'s poison takes over), and so does the cold of your rime forcing a swimmer out of the ice', () => {
  for (const how of ['p_gall', 'w_gall', 'theirs']) {
    const g = arena('fix8-c4-' + how, 'wanderer', 0), p = g.player;
    const gob = put(g, 'goblin', p.x + 4, p.y); gob.hp = gob.maxHp = 40;
    if (how === 'p_gall') reg.item.p_gall.thrown(g, gob.x, gob.y);
    else quiet(() => reg.item.w_gall.zap(g, { target: gob }));
    assert.ok(gob.status.poison && gob.poisonYours);
    if (how === 'theirs') { g.addStatus(gob, 'poison', 3); assert.ok(!gob.poisonYours, 'a monster\'s poison is not yours'); }
    gob.hp = 2;
    for (let t = 0; t < 10 && gob.hp > 0; t++) quiet(() => g.monsterTurn(gob));
    assert.ok(gob.hp <= 0);
    assert.equal(g.s.stats.kills.goblin, how === 'theirs' ? undefined : 1, how);
  }
  // Poison that wears off takes the mark with it.
  const g = arena('fix8-c4-ends', 'wanderer', 0), p = g.player;
  const m = put(g, 'goblin', p.x + 4, p.y); m.hp = m.maxHp = 60;
  reg.item.p_gall.thrown(g, m.x, m.y);
  for (let t = 0; t < 30 && m.status.poison; t++) quiet(() => g.monsterTurn(m));
  assert.ok(!m.status.poison && !m.poisonYours);
  // Your rime freezing the canal round a swimmer: the cold is yours. A drake's breath is not.
  for (const what of ['rime', 'frost', 'breath']) {
    const h = arena('fix8-c4-ice-' + what, 'wanderer', 0), q = h.player, lv = h.level;
    const x = q.x + 4, y = q.y;
    for (let dx = -1; dx <= 1; dx++) lv.tiles[idx(lv, x + dx, y)] = T.CANAL;
    lv.version++;
    const sw = put(h, 'goblin', x - 2, y); sw.x = x; sw.hp = 1;
    quiet(() => h.freezeWater([[x, y]], 12, what));
    assert.ok(sw.hp <= 0, what);
    assert.equal(h.s.stats.kills.goblin, what === 'breath' ? undefined : 1, what);
  }
});

test('fixes8 magic-4: Drink the Flame puts out every fire within reach, however full the lantern; only the oil is capped', () => {
  const fires = [[23, 19], [21, 19], [22, 20], [22, 18], [24, 20], [20, 18], [24, 21], [20, 17], [23, 17], [21, 21], [24, 18], [20, 20]];
  for (const [room, burning] of [[10, false], [40, false], [0, true], [5000, false]]) {
    const g = arena('fix8-m4-' + room, 'wickwright', 0), p = g.player;
    p.level = 5; p.maxOil = 1800; p.oil = Math.max(0, p.maxOil - room);
    if (burning) p.status.burning = 5;
    for (const [x, y] of fires) g.addSurface(x, y, 'fire', 30);
    g.addSurface(30, 19, 'fire', 30);
    const oil = p.oil;
    assert.ok(quiet(() => g.cast('drink')), `room ${room}`);
    assert.deepEqual(fires.filter(([x, y]) => g.surfaceAt(x, y) === 'fire'), [], `room ${room}: every fire within 2 goes out`);
    assert.equal(g.surfaceAt(30, 19), 'fire', 'out of reach');
    const gain = p.oil - oil, want = Math.min(fires.length * 8, 80, room);
    assert.ok(gain <= want && gain > want - 3, `room ${room}: +${gain}, want ${want}`);
    assert.equal(p.status.burning, undefined);
  }
});

test('fixes8 magic-6: S never casts at the last working\'s cell on another depth; it opens the aim (an old save still casts there)', () => {
  class Fake {} installRitesUi(Fake);
  const run = (g) => { const ui = new Fake(); ui.game = g; ui.after = () => {}; let aimed = null; ui.startCast = (id) => { aimed = id; }; quiet(() => ui.castAgain()); return aimed; };
  for (const [spell, cell] of [['ember', [26, 19]], ['strew', [26, 19]]]) {
    const g = arena('fix8-m6-' + spell, 'wickwright', 0), p = g.player;
    p.level = 6;
    const m = put(g, 'goblin', ...cell); m.hp = m.maxHp = 80;
    assert.ok(quiet(() => g.cast(spell, ...cell)));
    assert.equal(g.s.magic.last.depth, 4);
    // Down a level, within reach of the same cell, nothing in sight.
    quiet(() => g.enterLevel(5));
    g.s.monsters = []; g.s.wanderers = 1e9;
    const lv = g.level;
    for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
    lv.lit.fill(1); lv.seen.fill(1); delete lv.surf; lv.version++;
    p.x = 22; p.y = 19; g.lightDirty(); quiet(() => g.afterMove());
    const oil = p.oil, turn = g.s.turn;
    assert.equal(run(g), spell, `${spell}: the aim opens`);
    assert.equal(p.oil, oil); assert.equal(g.s.turn, turn); assert.equal(g.surfaceAt(...cell), null);
    // A save from before the fix (no depth) casts as it always did.
    delete g.s.magic.last.depth;
    assert.equal(run(g), null, `${spell}: an old save's last cell`);
    assert.ok(g.s.turn > turn);
  }
});

test('fixes8 magic-6: S still casts at the monster you fought when it has come with you to another depth, not at a nearer one', () => {
  class Fake {} installRitesUi(Fake);
  const g = arena('fix8-m6-follow', 'wickwright', 0), p = g.player;
  p.level = 6;
  const a = put(g, 'goblin', 26, 19); a.hp = a.maxHp = 200;
  assert.ok(quiet(() => g.cast('ember', a.x, a.y)));
  assert.equal(g.s.magic.last.target, a.id);
  quiet(() => g.enterLevel(5));
  g.s.monsters = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lit.fill(1); lv.seen.fill(1); delete lv.surf; lv.version++;
  p.x = 22; p.y = 19; p.oil = 1000; g.lightDirty();
  a.x = 25; a.y = 19; g.s.monsters.push(a); // carried down with you, same monster
  const b = put(g, 'goblin', 20, 19); b.hp = b.maxHp = 200; // another, nearer
  const ha = a.hp, hb = b.hp, ui = new Fake(); ui.game = g; ui.after = () => {}; let aimed = null; ui.startCast = (id) => { aimed = id; };
  quiet(() => ui.castAgain());
  assert.equal(aimed, null);
  assert.ok(a.hp < ha, 'the one you fought is hit');
  assert.equal(b.hp, hb, 'the nearer one is not');
});

test('fixes8 magic-7: "The hallowed ring fades" is said when it fades, never on your return to a level it faded on while you were away', () => {
  const g = arena('fix8-m7', 'votary', 20), p = g.player;
  p.level = 4;
  assert.ok(quiet(() => g.cast('ring')));
  const until = g.level.hallow.until, said = () => g.s.log.filter((e) => e.text === FAITH_TEXT.ringGone).length;
  quiet(() => g.enterLevel(3));
  g.s.monsters = []; g.s.wanderers = 1e9;
  while (g.s.turn < until + 60) quiet(() => g.act(() => true));
  quiet(() => g.enterLevel(4));
  g.s.monsters = [];
  quiet(() => g.act(() => true));
  assert.equal(g.level.hallow, undefined, 'the stale ring is gone');
  assert.equal(said(), 0, 'and nothing said of it');
  // Standing in it: said on the turn it fades.
  const h = arena('fix8-m7b', 'votary', 20);
  h.player.level = 4;
  assert.ok(quiet(() => h.cast('ring')));
  const end = h.level.hallow.until;
  while (h.level.hallow) quiet(() => h.act(() => true));
  assert.equal(h.s.turn, end);
  assert.equal(h.s.log.filter((e) => e.text === FAITH_TEXT.ringGone).length, 1);
});

test('fixes8 longrun-1: with the log full (300 lines), msgCount still moves on every line said, a repeat included, so a sheet can tell a buy said its line', () => {
  const g = newGame('fix8-l1');
  for (let i = 0; i < 320; i++) g.msg(`An old line, number ${i}.`, 'dim');
  assert.equal(g.s.log.length, 300);
  let seq = g.msgCount;
  g.msg('A new line.', 'dim');
  assert.notEqual(g.msgCount, seq, 'a new line at the cap');
  assert.equal(g.s.log.length, 300);
  seq = g.msgCount;
  g.msg('A new line.', 'dim');
  assert.notEqual(g.msgCount, seq, 'the same line again (its n counts up)');
  assert.equal(g.s.log.at(-1).n, 2);
  // A buy at the cap: the sheet's test (msgCount !== seq) gives the buy's line.
  g.player.gold = 5000;
  enterShop(g, 'general');
  const lot = g.shopStock('general')[0];
  seq = g.msgCount;
  assert.ok(quiet(() => g.buy('general', lot.id)));
  assert.notEqual(g.msgCount, seq);
  assert.match(g.s.log.at(-1).text, /^You buy /);
  assert.equal(g.s.log.length, 300);
  // Nothing said, nothing counted.
  seq = g.msgCount;
  g.lightDirty();
  assert.equal(g.msgCount, seq);
});

test('fixes8 longrun-2: with the log full (300 lines), a fall through the dark or down Saint Ivo\'s Steps logs one landing line', () => {
  for (const ivo of [false, true]) for (const fill of [0, 297, 320]) {
    const g = newGame(`fix8-l2-${ivo}-${fill}`), p = g.player;
    quiet(() => g.enterLevel(ivo ? 2 : 3));
    g.s.monsters = []; p.hp = p.maxHp = 300;
    const lv = g.level;
    const d = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].find(([dx, dy]) => g.walkableAt(p.x + dx, p.y + dy) && !g.monsterAt(p.x + dx, p.y + dy));
    if (ivo) lv.landmark = { id: 'ivo_steps', state: {}, zones: { drop: [[p.x + d[0], p.y + d[1]]] } };
    lv.tiles[idx(lv, p.x + d[0], p.y + d[1])] = T.CHASM; lv.version++;
    for (let i = 0; g.s.log.length < Math.min(fill, 300) || i < fill - 300; i++) g.msg(`An old line, number ${i}.`, 'dim');
    const d0 = g.s.depth;
    quiet(() => g.move(d[0], d[1]));
    if (g.s.depth === d0) quiet(() => g.move(d[0], d[1]));
    assert.equal(g.s.depth, d0 + (ivo ? 2 : 1), `ivo ${ivo}, fill ${fill}: fell`);
    const land = g.s.log.filter((e) => /^You crash down into |^You fall through the dark|^You land, a long way down/.test(e.text)).map((e) => e.text);
    assert.equal(land.length, 1, `ivo ${ivo}, fill ${fill}: ${JSON.stringify(land)}`);
    assert.match(land[0], ivo ? /^You land, a long way down/ : /^You fall through the dark/);
  }
});

// ---------- The ninth hunt: the log's numbers ----------
test('fixes9 pack-1: a shot your armour stops says so in a line of its own; the next shot is never merged into it with ×2', () => {
  const g = arena('fix9-p1', 'wanderer'), p = g.player;
  const m = put(g, 'slinger', 26, 19);
  const r = g.mdef(m).ranged, rng = g.rng;
  let shot = 0;
  g.stats = ((orig) => function () { return { ...orig.call(this), deflect: 0 }; })(g.stats);
  g.combatOf = ((orig) => function (a) { const c = orig.call(this, a); return a === this.player ? { ...c, ac: 6 } : c; })(g.combatOf);
  rng.chance = (q) => q !== 0; // every shot flies true
  rng.roll = () => (shot === 0 ? 1 : 4);
  rng.int = (a, b) => (shot === 0 ? b : a); // the first all stopped by armour, the second all through
  const hp0 = p.hp, n0 = g.s.log.length;
  g.shoot(m, p, r);
  assert.equal(p.hp, hp0, 'no harm');
  g.s.turn++; shot = 1;
  g.shoot(m, p, r);
  assert.equal(p.hp, hp0 - 4);
  const lines = g.s.log.slice(n0);
  assert.deepEqual(lines.map((e) => [e.text, e.cls, e.n]), [
    ['The goblin slinger slings a stone at you, but it glances off your armour.', 'dim', 1],
    ['The goblin slinger slings a stone at you (4).', 'hurt', 1],
  ]);
});

test('fixes9 pack-1: a hex or a grieving note that does no harm makes no armour claim, as its status still takes hold', () => {
  for (const [type, verb, said, status] of [['hexer', 'zaps a hex at', 'You feel sluggish.', 'slow'], ['veil', 'sings a grieving note at', 'Your head spins.', 'confused']]) {
    const g = arena(`fix9-p1-${type}`, 'wanderer'), p = g.player;
    const m = put(g, type, 26, 19);
    const r = g.mdef(m).ranged, rng = g.rng;
    g.stats = ((orig) => function () { return { ...orig.call(this), deflect: 0 }; })(g.stats);
    g.combatOf = ((orig) => function (a) { const c = orig.call(this, a); return a === this.player ? { ...c, ac: 8 } : c; })(g.combatOf);
    rng.chance = (q) => q !== 0; // the shot flies true
    rng.roll = () => 1;
    rng.int = (a, b) => b; // all stopped by armour
    const hp0 = p.hp, n0 = g.s.log.length;
    g.shoot(m, p, r);
    assert.equal(p.hp, hp0, `${type}: no harm`);
    assert.ok(p.status[status] > 0, `${type}: ${status} took hold`);
    const name = g.name(m, true);
    assert.deepEqual(g.s.log.slice(n0).map((e) => [e.text, e.cls]), [
      [`${name} ${verb} you.`, 'dim'],
      [said, 'bad'],
    ], type);
  }
});

test('fixes9 pack-2: Searing Glass counts the damage it dealt, not the hp a glow jelly hands to its split-off half', () => {
  for (const seed of ['fix9-p2a', 'fix9-p2b', 'fix9-p2c']) {
    const g = arena(seed, 'wickwright'), p = g.player;
    p.level = 8;
    const j = put(g, 'jelly', 25, 19);
    j.hp = j.maxHp = 16; j.hunting = true; j.energy = 0;
    const def = g.spellDef('sear'), dealt = [];
    const dmg = g.damage;
    g.damage = function (t, n, ...rest) { if (t !== p) dealt.push(n); return dmg.call(this, t, n, ...rest); };
    const n0 = g.s.log.length;
    quiet(() => def.cast(g, def, 25, 19, 1));
    g.damage = dmg;
    assert.ok(g.s.monsters.filter((m) => m.type === 'jelly' && m.hp > 0).length === 2, `${seed}: it split`);
    const said = g.s.log.slice(n0).map((e) => e.text).find((t) => /^It sears/.test(t));
    assert.equal(said, `It sears one thing for ${dealt[0]}.`, seed);
    assert.ok(dealt[0] <= 8 + def.perF, `${seed}: within the spell's reach (${dealt[0]})`);
  }
});

test('fixes9 pack-3: "Explore again to wait a turn" says "You wait a turn" only when the press has just waited, not later in the run', () => {
  for (const act of ['explore', 'rest']) {
    const g = arena(`fix9-p3-${act}`, 'wanderer'), p = g.player, ui = bareUi(g);
    p.hp = p.maxHp - 10;
    const stepName = act === 'explore' ? 'exploreStep' : 'restStep', Act = act === 'explore' ? 'Explore' : 'Rest';
    const press = () => (act === 'explore' ? ui.explore() : ui.command('rest'));
    let script = [];
    g[stepName] = () => { const r = script.shift(); if (r === 'walk') { g.wait(); return null; } return r; };
    const far = (n) => `Not with the tunnel goblin in sight (${n} tiles east).`;
    withTimers((runAll) => {
      script = [far(11)];
      let n0 = g.s.log.length;
      press(); runAll(1);
      assert.deepEqual(g.s.log.slice(n0).map((e) => e.text), [`${far(11)} ${Act} again to wait a turn.`]);
      // The next press waits a turn; the goblin slips out of view, and the run goes on four turns.
      script = ['walk', 'walk', 'walk', 'walk', far(9)];
      n0 = g.s.log.length; const t0 = g.s.turn;
      press(); runAll(10);
      assert.ok(g.s.turn >= t0 + 5, `${act}: the run went on (${g.s.turn - t0} turns)`);
      assert.deepEqual(g.s.log.slice(n0).map((e) => e.text).filter((t) => /tunnel goblin/.test(t)), [`${far(9)} ${Act} again to wait a turn.`], act);
      // Refused again at once: that press waits, and says so.
      script = [far(9)];
      n0 = g.s.log.length;
      press(); runAll(1);
      assert.deepEqual(g.s.log.slice(n0).map((e) => e.text).filter((t) => /tunnel goblin/.test(t)), [`You wait a turn. The tunnel goblin is still in sight (9 tiles east). ${Act} again to wait a turn.`], act);
    });
  }
});

test('fixes9 pack-5: Ember-strew counts only what you know is a thing and the fire will take: not a mimic in its disguise, nor a Remnant at peace', () => {
  const strew = (seed, setup) => {
    const g = arena(seed, 'wickwright'), p = g.player;
    p.level = 8; p.oil = 1500; g.s.learnt = 'strew';
    const m = setup(g);
    quiet(() => g.afterMove());
    const n0 = g.s.log.length;
    assert.ok(quiet(() => g.cast('strew', 26, 19)), `${seed}: cast`);
    return { g, m, said: g.s.log.slice(n0).map((e) => e.text) };
  };
  const mimic = strew('fix9-p5a', (g) => g.spawn('mimic', 26, 19, {}));
  assert.ok(mimic.m.disguised, 'still in its disguise');
  assert.ok(mimic.said.includes('Burning oil spills from the air.'), JSON.stringify(mimic.said));
  assert.ok(!mimic.said.some((t) => /under one thing|coffer mimic/.test(t)), JSON.stringify(mimic.said));
  const widow = strew('fix9-p5b', (g) => { const w = g.spawn('tallow_widow', 26, 19, {}); w.peaceful = true; w.remnant = 'chandlers'; w.hunting = false; w.asleep = false; return w; });
  assert.ok(widow.said.includes('Burning oil spills from the air.'), JSON.stringify(widow.said));
  const rat = strew('fix9-p5c', (g) => g.spawn('rat', 26, 19, { asleep: false }));
  assert.ok(rat.said.includes('Burning oil spills from the air, under one thing.'), JSON.stringify(rat.said));
});

test('fixes9 merge-1: README names as many Help tabs as the game has', () => {
  const words = { seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const said = [...readFileSync(new URL('../README.md', import.meta.url), 'utf8').matchAll(/help in (\w+) (?:short )?tabs/gi)].map((m) => m[1].toLowerCase());
  assert.ok(said.length >= 2, JSON.stringify(said));
  for (const w of said) assert.equal(words[w], HELP_TABS.length, `"help in ${w} tabs"`);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
