#!/usr/bin/env node
// Regression tests for the December 2026 bug fixes (CHANGELOG, "Fixes
// (December 2026)"). Each test names the bug it guards.
// Run with: node tools/test-fixes.mjs
import assert from 'node:assert/strict';
import { Game, INV_MAX, xpNeed } from '../src/game.js';
import { T, walkable } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { makeRegistry } from './sim.mjs';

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

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
