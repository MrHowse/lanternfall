#!/usr/bin/env node
// Tests for the fixes after the variety sweep's review: spells that move you
// on the Dawn Road, thorns killing a monster mid-blow, the last-light amulet and
// a shuttered or road lantern, shops cleaning the gear you sell, the side panel
// and the ring choice with a cursed ring, and the wording fixes.
// Run with: node tools/test-varietyfix.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { inside } from '../src/mapgen.js';
import { BREW_TEXT, BREWS } from '../src/data/brews.js';
import { CHARMS_TEXT } from '../src/data/charms.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.player.inv.push(it); return it; };
const logs = (g, n0) => g.s.log.slice(n0).map((l) => l.text).join('\n');

// Take the Dawn Road from depth `deep` on seed `seed`; returns the game, on the road.
function onRoad(seed, deep = 6) {
  const g = new Game(reg).newRun(seed, 'wanderer');
  for (let k = 1; k <= deep; k++) g.enterLevel(k, { arrive: 'down' });
  g.s.monsters = []; g.s.wanderers = 1e9;
  const p = g.player; p.hp = p.maxHp = 999;
  g.s.items.push(g.makeItem('dawnstone', { x: p.x, y: p.y }));
  g.autoPickup();
  g.choose(g.s.pendingChoice.options.findIndex((o) => o.id === 'road'));
  assert.ok(g.onDawnRoad(), 'on the road');
  return g;
}
function run(seed = 'vfix') {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(3);
  g.s.monsters = []; g.s.wanderers = 1e9;
  g.player.hp = g.player.maxHp = 999;
  g.afterMove();
  return g;
}

test('Dawn Road: a scroll of slipping never lands you off ordinary ground (umbralSolid)', () => {
  // The review's case: seed rd1, from (21,14) beside the depth 6 chasm gallery,
  // 4 of 49 reads landed inside the umbral room and sealed the run.
  const g = onRoad('rd1'), p = g.player;
  assert.ok((g.level.specials || []).some((r) => r.umbral), 'this level has an umbral special');
  let reads = 0;
  for (let y = 8; y <= 22; y++) for (let x = 12; x <= 30; x++) {
    if (!g.umbralSolid(x, y)) continue;
    for (let t = 0; t < 3; t++) {
      p.x = x; p.y = y; g.afterMove();
      if (!g.brewSlip()) continue;
      reads++;
      assert.ok(g.umbralSolid(p.x, p.y), `slipped from ${x},${y} to ${p.x},${p.y}, off solid ground`);
    }
  }
  assert.ok(reads > 100, `enough reads to tell (${reads})`);
  assert.equal(g.roadLanding(0, 0), g.umbralSolid(0, 0));
});

test('Dawn Road: the wand of exchange will not set you down inside an umbral room', () => {
  const g = onRoad('rd1'), p = g.player;
  const room = g.level.specials.find((r) => r.umbral);
  let spot = null;
  for (let y = room.y; y < room.y + room.h && !spot; y++) for (let x = room.x; x < room.x + room.w && !spot; x++) {
    if (!g.umbralSolid(x, y) && g.walkableAt(x, y) && g.walkableAt(x, y, { type: 'rat' }) && !g.monsterAt(x, y)) spot = { x, y };
  }
  assert.ok(spot, 'a floor tile inside the room');
  const m = g.spawn('rat', spot.x, spot.y);
  const [px, py] = [p.x, p.y];
  // Out of sight (the dark inside the room), the refusal shows nothing: an unknown wand stays unknown.
  assert.ok(!g.canSee(m), 'the rat is out of sight'); {
    const n1 = g.s.log.length;
    assert.equal(g.brewSwap(m), false, 'nothing seen');
    assert.deepEqual([p.x, p.y, m.x, m.y], [px, py, spot.x, spot.y], 'nobody moves');
    assert.doesNotMatch(logs(g, n1), /Dawnstone/);
  }
  const see = g.canSee.bind(g); g.canSee = (a) => a === m || see(a); // the rat in sight
  const n0 = g.s.log.length;
  assert.equal(g.brewSwap(m), true, 'the zap is spent (the wand is known to work)');
  assert.deepEqual([p.x, p.y], [px, py], 'you stay put');
  assert.deepEqual([m.x, m.y], [spot.x, spot.y], 'so does the rat');
  assert.match(logs(g, n0), /Dawnstone's light will not let it set you down/);
  // Off the road, the same kind of swap still works.
  const h = run('vfix-swap'), q = h.player;
  const at = h.freeNear(q.x, q.y, 2);
  const r = h.spawn('rat', at.x, at.y);
  assert.equal(h.roadLanding(at.x, at.y), true, 'off the road any landing is fine');
  h.brewSwap(r);
  assert.deepEqual([q.x, q.y], [at.x, at.y], 'you change places');
});

test('Dawn Road: thirst and quenching do not claim the lantern went dark, and the last-light amulet keeps its charge', () => {
  const g = onRoad('rd1', 3), p = g.player;
  const a = give(g, 'amulet_lastlight'); g.toggleEquip(a.id);
  const n0 = g.s.log.length;
  p.oil = 100; g.brewThirst();
  assert.equal(p.oil, 0);
  assert.ok(g.stats().light >= 9, 'the stone still lights the road');
  g.wait(); g.wait();
  p.oil = 100; g.brewQuenchDrunk();
  g.wait();
  const text = logs(g, n0);
  assert.doesNotMatch(text, /gutters out/);
  assert.doesNotMatch(text, /last-light amulet pours/);
  assert.ok(!(a.ready > g.s.turn), 'the amulet is not spent');
  // Below ground, off the road, the line is still given.
  const h = run('vfix-thirst');
  h.player.oil = 50; const m0 = h.s.log.length; h.brewThirst();
  assert.match(logs(h, m0), /gutters out/);
});

test('the last-light amulet fills a shuttered lantern but leaves it shut; an open one relights', () => {
  const g = run('vfix-ll'), p = g.player;
  const a = give(g, 'amulet_lastlight'); g.toggleEquip(a.id);
  g.setDial(0);
  p.oil = 0;
  const n0 = g.s.log.length;
  g.charmTurn();
  assert.equal(p.oil, 150, 'filled');
  assert.equal(p.dial, 0, 'still shuttered');
  assert.equal(p.lanternOn, false);
  assert.equal(g.stats().lit, false, 'you stay dark');
  assert.ok(logs(g, n0).includes(CHARMS_TEXT.relightShut));
  assert.ok(g.fx.some((e) => e.t === 'relight'), 'and it is heard');
  // You can open it now.
  assert.ok(g.toggleShutter());
  assert.ok(p.dial > 0);
  // An open lantern that runs dry relights as before.
  const h = run('vfix-ll2'), q = h.player;
  const b = give(h, 'amulet_lastlight'); h.toggleEquip(b.id);
  q.oil = 0;
  const m0 = h.s.log.length;
  h.charmTurn();
  assert.equal(q.oil, 150);
  assert.ok(q.dial > 0 && q.lanternOn);
  assert.ok(logs(h, m0).includes(CHARMS_TEXT.relight));
});

test('thorns that kill a monster mid-blow stop the rest of its blow (no oil drunk, no poison)', () => {
  let cases = 0;
  for (let s = 0; s < 60 && cases < 8; s++) {
    const g = run('vfix-thorns' + s), p = g.player;
    const it = give(g, 'barbed'); g.toggleEquip(it.id);
    const r = give(g, 'ring_briar'); g.toggleEquip(r.id);
    const spot = g.freeNear(p.x, p.y, 1);
    if (!spot) continue;
    const m = g.spawn('wisp', spot.x, spot.y, { hunting: true }); m.hp = 1;
    p.oil = 500;
    g.attack(m, p);
    if (m.hp > 0) continue;
    cases++;
    assert.equal(p.oil, 500, 'a dead wisp drinks no oil');
  }
  assert.ok(cases >= 3, `enough wisps died to their own blow (${cases})`);
});

test('a shop cleans the gear you sell: never untried, cursed, minus or badly affixed on the shelf', () => {
  const g = new Game(reg).newRun('vfix-shop'), p = g.player;
  g.inShop = () => true;
  const it = give(g, 'ring_might', { veiled: true, cursed: true, affix: 'sooty' });
  const n0 = g.s.log.length;
  const price = g.sellPrice(it, 'smith');
  assert.ok(g.sell('smith', it.id));
  assert.match(logs(g, n0), /You sell an untried ring of might for \d+ gold/, 'named as you knew it');
  const st = g.shopStock('smith').find((x) => x.id === it.id);
  assert.ok(st, 'on the shelf');
  assert.ok(!st.veiled && !st.cursed && !st.affix, JSON.stringify(st));
  assert.ok(price > 0);
  // A minus is beaten out; a good affix stays.
  const sw = give(g, 'shortsword', { ench: -2, affix: 'keen' });
  g.sell('smith', sw.id);
  const st2 = g.shopStock('smith').find((x) => x.id === sw.id);
  assert.ok(!(st2.ench < 0));
  assert.equal(st2.affix, 'keen');
  // Bought back and worn, it comes off again.
  p.gold = 9999;
  assert.ok(g.buy('smith', st.id));
  const b = p.inv.find((x) => x.id === st.id);
  g.toggleEquip(b.id);
  assert.equal(g.isStuck(b), false);
  // The drowned oath ring (clings): the Forge will not take it; the Salvage
  // Exchange (buys anything) melts it down rather than shelve it uncursed, and
  // never stocks one of its own.
  const oath = give(g, 'ring_oath', { veiled: true, cursed: true });
  assert.equal(g.sell('smith', oath.id), false);
  assert.ok(g.sell('salvage', oath.id));
  assert.ok(!g.shopStock('salvage').some((x) => x.type === 'ring_oath'));
  assert.equal(reg.shop.salvage.pool(reg.item.ring_oath), false);
  assert.ok(!g.shopStock('smith').some((x) => x.type === 'ring_oath'));
  assert.ok(!p.inv.includes(oath));
});

test('UI: the side panel folds empty slots into one row and marks a cursed piece; the ring choice skips cursed rings', () => {
  const ui = root('src/ui.js');
  assert.match(ui, /free: \$\{esc\(free\.join/, 'one row for the empty slots');
  assert.doesNotMatch(ui, /no \$\{SLOT_NAMES\[slot\]/, 'no placeholder row per slot');
  assert.match(ui, /if \(it\.cursed && !it\.veiled\) \{\s*cursedGear\.push\(`<button class="row cur"[^`]*<b style="color:#b07aff">cursed<\/b>/, 'a cursed piece says so (the tidy after the sweep: a whole row)');
  assert.match(ui, /if \(worn\.some\(\(w\) => g\.isStuck\?\.\(w\)\)\) return false;/);
  // The engine side of it: with one hand cursed, the new ring goes on the other.
  const g = run('vfix-ring'), p = g.player;
  const a = give(g, 'ring_briar', { cursed: true }); g.toggleEquip(a.id);
  const b = give(g, 'ring_sight'); g.toggleEquip(b.id);
  const c = give(g, 'ring_rime'); g.toggleEquip(c.id);
  assert.ok(g.isEquipped(a) && g.isEquipped(c) && !g.isEquipped(b));
});

test('wording: tolling, bell-bronze mail, the ferryman, the lens slot, the MODDING ring example, README', () => {
  assert.match(BREW_TEXT.toll, /within thirty tiles/);
  assert.equal(BREWS.toll.r, 30);
  assert.match(reg.item.bellmail.desc, /nearly as tough as plate/);
  assert.ok(reg.item.bellmail.ac < reg.item.plate.ac);
  assert.doesNotMatch(reg.item.token_ferry.desc, /a blow would kill/);
  assert.match(reg.item.token_ferry.desc, /anything would kill you/);
  assert.match(reg.item.amulet_lastlight.desc, /shuttered lantern is filled but stays shut/);
  const mod = root('MODDING.md');
  assert.doesNotMatch(mod, /api\.addItem\(\{ id: 'ring_ember'/, 'the example does not overwrite the ember ring');
  assert.match(mod, /id: 'ring_coalband'[^)]*drawback:/s);
  assert.doesNotMatch(mod + root('src/data/lenses.js'), /fourth equipment slot/);
  const readme = root('README.md');
  assert.match(readme, /nine \*\*lenses\*\*/);
  assert.match(readme, /a ring on each hand/);
  assert.match(readme, /untried/);
  assert.match(readme, /\*\*Staves\*\*/);
  // The ferryman really does answer poison too (the text now says so).
  const g = run('vfix-ferry'), p = g.player;
  const t = give(g, 'token_ferry'); g.toggleEquip(t.id);
  p.hp = 1; g.addStatus(p, 'poison', 5);
  for (let k = 0; k < 3 && p.inv.includes(t); k++) g.wait();
  assert.ok(!p.inv.includes(t), 'the token is spent');
  assert.ok(p.hp > 1 && !g.s.over);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
