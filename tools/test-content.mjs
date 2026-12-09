#!/usr/bin/env node
// Tests for the content pack: new monsters and their abilities (src/bestiary.js),
// slings, bows and crossbows (src/archery.js), new items, and the Wick Ledger
// bounty board (src/bounties.js). Run with: node tools/test-content.mjs
import assert from 'node:assert/strict';
import { Game, buildRegistry, INV_MAX } from '../src/game.js';
import { T, walkable } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { Rng } from '../src/rng.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS, POTION_LOOKS, SCROLL_WORDS, WAND_WOODS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { ANCESTRIES } from '../src/data/ancestries.js';
import mods from '../mods/index.js';

const reg = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, mods);
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
}
const roundTrip = (g) => new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));

// Depth 1 with nothing on it but the player, in a clear spot with free floor to the east.
function arena(seed, tries = 0) {
  if (tries > 30) throw new Error('no arena on ' + seed);
  const g = new Game(reg).newRun(tries ? `${seed}-${tries}` : seed);
  g.enterLevel(1);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 2; y < lv.h - 2; y++) for (let x = 2; x < lv.w - 12; x++) {
    let ok = true;
    for (let k = -1; k <= 10 && ok; k++) for (let dy = -1; dy <= 1 && ok; dy++) ok = lv.tiles[idx(lv, x + k, y + dy)] === T.FLOOR && !(g.trapAt(x + k, y + dy));
    if (ok) { g.player.x = x; g.player.y = y; g.afterMove(); return g; }
  }
  return arena(seed, tries + 1); // this map has no straight clear stretch: try another
}
const hit = (g, m) => { // make a monster's next melee attack certain to land
  g.player.bonus.dodge = -500;
  for (let k = 0; k < 20 && g.player.hp > 0; k++) { const hp = g.player.hp; g.attack(m, g.player); if (g.player.hp < hp) return; }
};

test('data: new monsters and items exist, ids are unique, glyphs and flavours fit', () => {
  for (const id of ['leech', 'magpie', 'lampback', 'snuffer', 'crab', 'bloat', 'veil', 'hush']) assert.ok(reg.monster[id], id);
  for (const id of ['sling', 'shortbow', 'crossbow', 'wickbow', 'stones', 'arrows', 'bolts', 'tallow_arrows', 'lamphook', 'needle', 'cleaver', 'oilskin', 'brigandine',
    'locket_cinder', 'brooch_hare', 'p_lampblood', 'p_cleanse', 'p_unseen', 's_binding', 's_kindling', 's_naming', 'w_drowse']) assert.ok(reg.item[id], id);
  assert.equal(new Set(MONSTERS.map((d) => d.id)).size, MONSTERS.length);
  assert.equal(new Set(ITEMS.map((d) => d.id)).size, ITEMS.length);
  const n = (k) => ITEMS.filter((d) => d.kind === k && !d.known).length;
  assert.ok(n('potion') <= POTION_LOOKS.length && n('scroll') <= SCROLL_WORDS.length && n('wand') <= WAND_WOODS.length, 'enough disguises');
  for (const d of ITEMS.filter((x) => x.launcher)) assert.ok(ITEMS.some((a) => a.kind === 'ammo' && a.ammo === d.launcher), `${d.id} has ammunition`);
  for (const d of MONSTERS) assert.ok(typeof d.glyph === 'string' && d.glyph.length === 1, d.id);
});

test('bestiary: the soot magpie steals gold, flees, and gives it back when killed', () => {
  const g = arena('magpie');
  g.player.gold = 100;
  const m = g.spawn('magpie', g.player.x + 1, g.player.y, { hunting: true });
  hit(g, m);
  assert.ok(m.stolenGold > 0 && g.player.gold === 100 - m.stolenGold, 'stole');
  assert.ok(m.status.afraid, 'flees');
  const x = m.x, y = m.y, stolen = m.stolenGold;
  g.damage(m, 999, 'melee', g.player);
  const coins = g.itemsAt(x, y).find((it) => it.type === 'gold');
  assert.ok(coins && coins.qty === stolen, 'dropped the gold');
});

test('bestiary: leeches heal by biting; lampbacks light the ground when they die', () => {
  const g = arena('leech');
  const m = g.spawn('leech', g.player.x + 1, g.player.y, { hunting: true });
  m.hp = 2;
  hit(g, m);
  assert.ok(m.hp > 2, 'healed itself');
  const b = g.spawn('lampback', g.player.x + 3, g.player.y, {});
  const i = idx(g.level, b.x + 1, b.y);
  g.level.lit[i] = 0;
  g.damage(b, 999, 'melee', g.player);
  assert.equal(g.level.lit[i], 1, 'lit for good');
});

test('bestiary: marsh bloats burst into poison gas that hurts what stands next to them', () => {
  const g = arena('bloat');
  const b = g.spawn('bloat', g.player.x + 1, g.player.y, { hunting: true });
  const rat = g.spawn('rat', g.player.x + 2, g.player.y, {});
  const hp0 = g.player.hp;
  g.player.maxHp = g.player.hp = 200;
  g.damage(b, 999, 'melee', g.player);
  assert.ok(g.player.hp < 200 && g.player.status.poison, 'player choked');
  assert.ok(rat.hp < reg.monster.rat.hp || rat.hp <= 0, 'neighbour hurt');
  void hp0;
  // A bloat bursting next to you can kill you, and the death message names it.
  const g2 = arena('bloat2');
  const b2 = g2.spawn('bloat', g2.player.x + 1, g2.player.y, {});
  g2.player.hp = 1;
  g2.damage(b2, 999, 'melee', g2.player);
  assert.ok(g2.s.over && g2.s.deathBy === 'marsh bloat');
});

test('bestiary: hushwraiths snuff your lantern; soot spitters clog it; veils blink away', () => {
  const g = arena('hush');
  const h = g.spawn('hush', g.player.x + 1, g.player.y, { hunting: true });
  g.player.maxHp = g.player.hp = 500;
  const oil = g.player.oil;
  hit(g, h);
  assert.equal(g.player.lanternOn, false);
  assert.ok(g.player.oil < oil);
  assert.ok(g.toggleLantern() !== false && g.player.lanternOn, 'can be opened again');
  // Soot.
  const s = g.spawn('snuffer', g.player.x + 4, g.player.y, { hunting: true });
  g.player.bonus.dodge = -500;
  const before = g.player.oil;
  for (let k = 0; k < 30 && g.player.oil >= before; k++) g.shoot(s, g.player, reg.monster.snuffer.ranged);
  assert.ok(g.player.oil < before, 'soot drained oil');
  // Blink: put a veil next to us and let it act until it vanishes.
  const g2 = arena('veil');
  const v = g2.spawn('veil', g2.player.x + 1, g2.player.y, { hunting: true });
  g2.player.maxHp = g2.player.hp = 500;
  let moved = false;
  for (let k = 0; k < 30 && !moved; k++) { g2.monsterTurn(v); moved = Math.max(Math.abs(v.x - g2.player.x), Math.abs(v.y - g2.player.y)) >= 4; }
  assert.ok(moved, 'blinked away');
  assert.ok(walkable(g2.level.tiles[idx(g2.level, v.x, v.y)]));
});

test('bestiary: hounds come in smaller packs on their first floors (packDeep)', () => {
  const d = reg.monster.hound;
  assert.deepEqual(d.pack, [2, 3]);
  assert.equal(d.packDeep.from, 8);
});

test('archery: wield a bow, shoot arrows, ammunition is used and sometimes recovered', () => {
  const g = arena('bow');
  const p = g.player;
  const bow = g.makeItem('shortbow'), arrows = g.makeItem('arrows', { qty: 20 });
  p.inv.push(bow, arrows);
  assert.equal(g.fireAt(p.x + 3, p.y), false, 'no launcher: no shot');
  assert.ok(g.toggleEquip(bow.id));
  assert.equal(g.launcher(), bow);
  assert.equal(g.shotRange(), 9);
  let kills = 0, shots = 0;
  for (let k = 0; k < 12; k++) {
    g.s.monsters = [];
    const m = g.spawn('goblin', p.x + 4, p.y, { hunting: false, asleep: false });
    const n0 = arrows.qty;
    assert.ok(g.fireAt(m.x, m.y));
    shots++;
    assert.equal(arrows.qty, n0 - 1, 'one arrow spent');
    if (m.hp <= 0 || m.hp < reg.monster.goblin.hp) kills++;
    p.hp = p.maxHp;
  }
  assert.ok(kills >= 3, `hit something (${kills}/${shots})`);
  const lying = g.s.items.filter((it) => it.type === 'arrows').reduce((n, it) => n + it.qty, 0);
  assert.ok(lying >= 1, 'some arrows can be picked up again');
  // Walking over them stacks them back into the quiver.
  const pile = g.s.items.find((it) => it.type === 'arrows');
  const had = arrows.qty;
  g.s.monsters = [];
  p.x = pile.x; p.y = pile.y; g.autoPickup();
  assert.equal(arrows.qty, had + pile.qty);
  assert.equal(p.inv.filter((it) => it.type === 'arrows').length, 1, 'one stack');
});

test('archery: sleeping targets take double, crossbows cost extra time, the wickbow burns oil and sets things alight', () => {
  const g = arena('xbow');
  const p = g.player;
  const xb = g.makeItem('crossbow'), bolts = g.makeItem('bolts', { qty: 10 });
  p.inv.push(xb, bolts); p.equip.weapon = xb.id;
  const ogre = g.spawn('ogre', p.x + 3, p.y, { asleep: true });
  const e0 = p.energy;
  g.fireAt(ogre.x, ogre.y);
  assert.ok(ogre.hp < reg.monster.ogre.hp, 'a sleeping target is always hit');
  assert.ok(!ogre.asleep && ogre.hunting, 'and wakes up');
  void e0;
  // Crossbow: the reload shows as lost energy relative to a sling shot.
  const g2 = arena('xbow2'), q = g2.player;
  const sling = g2.makeItem('sling'), stones = g2.makeItem('stones', { qty: 10 });
  q.inv.push(sling, stones); q.equip.weapon = sling.id;
  // Count the turns a far-off sleeping rat gets while we shoot: more with a crossbow.
  g2.spawn('rat', q.x + 9, q.y + 1, { asleep: true });
  let ticks = 0;
  const orig = g2.monsterTurn.bind(g2);
  g2.monsterTurn = (m) => { ticks++; return orig(m); };
  for (let k = 0; k < 8; k++) g2.fireAt(q.x + 5, q.y);
  const slingTicks = ticks;
  const xb2 = g2.makeItem('crossbow'), bolts2 = g2.makeItem('bolts', { qty: 10 });
  q.inv.push(xb2, bolts2); q.equip.weapon = xb2.id;
  ticks = 0;
  for (let k = 0; k < 8; k++) g2.fireAt(q.x + 5, q.y);
  assert.ok(ticks > slingTicks, `crossbow is slower (${ticks} vs ${slingTicks} monster turns)`);
  // Wickbow.
  const g3 = arena('wick'), r = g3.player;
  const wb = g3.makeItem('wickbow'), arr = g3.makeItem('arrows', { qty: 30 });
  r.inv.push(wb, arr); r.equip.weapon = wb.id;
  let burned = false;
  for (let k = 0; k < 20 && !burned; k++) {
    g3.s.monsters = [];
    const m = g3.spawn('ogre', r.x + 3, r.y, {});
    const oil = r.oil;
    g3.fireAt(m.x, m.y);
    assert.ok(r.oil <= oil - 6, 'burns oil');
    burned = !!m.status.burning;
    r.hp = r.maxHp;
  }
  assert.ok(burned, 'sets the target alight');
});

test('archery: readying ammo, the smith sells it in bundles, saves round-trip the quiver', () => {
  const g = new Game(reg).newRun('quiver');
  const p = g.player;
  const stock = g.shopStock('smith');
  const stones = stock.find((it) => it.type === 'stones');
  assert.ok(stones && stones.qty === 30, 'the smith always has sling stones');
  const door = g.level.shops.find((s) => s.id === 'smith');
  p.x = door.x; p.y = door.y; g.interact();
  p.gold = 100;
  assert.ok(g.buy('smith', stones.id));
  const mine = p.inv.find((it) => it.type === 'stones');
  assert.equal(mine.qty, 10, 'a bundle of 10');
  assert.equal(p.gold, 100 - 10 * g.buyPrice(stones, 'smith'));
  assert.equal(stones.qty, 20);
  const turn = g.s.turn;
  assert.equal(g.useItem(mine.id), false, 'readying takes no turn');
  assert.equal(g.s.turn, turn);
  assert.equal(p.quiver, mine.id);
  const g2 = roundTrip(g);
  assert.equal(g2.player.quiver, mine.id);
});

test('items: new potions, scrolls and the wand of drowsing do what they say', () => {
  const g = arena('items');
  const p = g.player;
  const use = (type) => { const it = g.makeItem(type); p.inv.push(it); g.identify(type); return g.useItem(it.id); };
  p.oil = 100;
  assert.ok(use('p_lampblood'));
  assert.ok(p.oil >= 699 && p.oil <= 700);
  p.status.poison = 9; p.status.slow = 5;
  assert.ok(use('p_cleanse'));
  assert.ok(!p.status.poison && !p.status.slow);
  assert.ok(use('p_unseen'));
  assert.ok(p.status.invisible > 0);
  const m = g.spawn('goblin', p.x + 2, p.y, { hunting: true });
  g.afterMove();
  assert.ok(use('s_binding'));
  assert.ok(m.status.slow > 0, 'bound');
  const rat = g.spawn('rat', p.x + 1, p.y, {});
  p.maxHp = p.hp = 100;
  const hp = p.hp;
  assert.ok(use('s_kindling'));
  assert.ok(rat.hp < reg.monster.rat.hp, 'ring of fire');
  assert.equal(p.hp, hp, 'not you');
  // Naming.
  const pot = g.makeItem('p_haste'); p.inv.push(pot);
  assert.ok(!g.isKnown(pot));
  assert.ok(use('s_naming'));
  assert.ok(g.isKnown(pot));
  // Drowsing.
  g.s.monsters = [];
  const o = g.spawn('ogre', p.x + 3, p.y, { hunting: true });
  const w = g.makeItem('w_drowse', { charges: 3 }); p.inv.push(w); g.identify('w_drowse');
  assert.ok(g.zapWand(w.id, o.x, o.y));
  // It falls asleep at once; a sleeper may still wake in the monsters' turn that
  // follows (a wake roll, so it depends on the seed), so the log is the check.
  assert.ok(o.asleep || g.s.log.some((l) => /deep ogre sags and falls asleep/.test(l.text)), 'drowsed');
});

test('bounties: the Wick Ledger posts three offers, you hold two, finish one and get paid', () => {
  const g = new Game(reg).newRun('ledger');
  assert.ok(g.level.shops.some((s) => s.id === 'board'), 'the board has a plot in town');
  const B = g.bounties();
  assert.equal(B.offers.length, 3);
  // The same seed posts the same offers.
  const again = new Game(reg).newRun('ledger');
  assert.deepEqual(again.bounties().offers, B.offers);
  assert.equal(g.acceptBounty(0), false, 'only at the board');
  const door = g.level.shops.find((s) => s.id === 'board');
  g.player.x = door.x; g.player.y = door.y; g.interact();
  assert.ok(g.atBoard());
  // Force a slay contract we can finish.
  B.offers[0] = { id: 'test-1', kind: 'slay', target: 'rat', n: 2, gold: 50 };
  B.offers[1] = { id: 'test-2', kind: 'depth', target: '2', n: 2, gold: 70 };
  assert.ok(g.acceptBounty(0));
  assert.ok(g.acceptBounty(0));
  assert.equal(B.active.length, 2);
  assert.equal(g.acceptBounty(0), false, 'two at a time');
  assert.equal(g.claimBounties(), 0, 'nothing finished yet');
  // Survives a save.
  const g2 = roundTrip(g);
  assert.equal(g2.s.bounty.active.length, 2);
  // Into the dark: kill two rats, reach depth 2.
  g2.player.x = g2.level.stairs.x; g2.player.y = g2.level.stairs.y;
  g2.descend();
  g2.s.monsters = [];
  for (let k = 0; k < 2; k++) { const r = g2.spawn('rat', g2.player.x + 1, g2.player.y, {}); g2.damage(r, 99, 'melee', g2.player); }
  assert.ok(g2.bountyProgress(g2.s.bounty.active[0]).done);
  assert.ok(g2.s.log.some((l) => /Contract fulfilled/.test(l.text)));
  g2.enterLevel(2);
  assert.ok(g2.bountyProgress(g2.s.bounty.active[1]).done);
  g2.enterLevel(0, { arrive: 'recall' });
  assert.equal(g2.s.bounty.offers.length, 3, 'fresh offers after a trip');
  const gold = g2.player.gold;
  const d2 = g2.level.shops.find((s) => s.id === 'board');
  g2.player.x = d2.x; g2.player.y = d2.y; g2.interact();
  assert.equal(g2.claimBounties(), 2);
  assert.equal(g2.player.gold, gold + 120);
  assert.equal(g2.s.bounty.active.length, 0);
  assert.equal(g2.s.bounty.paid, 2);
});

test('bounties: an old v3 save without a board state still loads and gets offers in town', () => {
  const g = new Game(reg).newRun('old-save');
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  delete save.bounty;
  delete save.player.quiver;
  const g2 = new Game(reg, save);
  assert.equal(g2.bounties().offers.length, 3);
  assert.equal(g2.launcher(), null);
  g2.wait();
});

test('fuzz: random play with the new commands never breaks the game', () => {
  for (let s = 0; s < 6; s++) {
    const g = new Game(reg).newRun(`cfuzz-${s}`);
    const r = new Rng(7000 + s);
    const p = g.player;
    p.inv.push(g.makeItem('shortbow'), g.makeItem('arrows', { qty: 30 }), g.makeItem('sling'), g.makeItem('stones', { qty: 20 }));
    g.enterLevel(r.int(1, 12));
    for (let k = 0; k < 400 && !g.s.over; k++) {
      if (g.s.pendingPerks) { g.choosePerk(0); continue; }
      if (g.s.pendingChoice) { g.declineChoice(); continue; }
      const roll = r.float();
      if (roll < 0.3) { const d = r.pick([[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1]]); g.move(d[0], d[1]); }
      else if (roll < 0.5) g.exploreStep();
      else if (roll < 0.65) { const w = p.inv.find((it) => g.idef(it).launcher); if (w && !g.launcher()) g.toggleEquip(w.id); g.fireAt(p.x + r.int(-8, 8), p.y + r.int(-8, 8)); }
      else if (roll < 0.7 && p.inv.length) g.useItem(r.pick(p.inv).id);
      else if (roll < 0.75) { const m = r.pick(Object.keys(reg.monster).filter((id) => reg.monster[id].freq > 0)); const at = g.freeNear(p.x, p.y, 3); if (at) g.spawn(m, at.x, at.y, { hunting: true }); }
      else g.wait();
      p.hp = Math.max(p.hp, Math.min(p.maxHp, 15));
      assert.ok(Number.isFinite(p.hp) && Number.isFinite(p.oil) && Number.isFinite(p.gold));
      assert.ok(p.inv.length <= INV_MAX);
      for (const m of g.s.monsters) if (m.hp > 0) assert.ok(walkable(g.level.tiles[idx(g.level, m.x, m.y)]), `${m.type} in a wall`);
    }
    roundTrip(g);
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
