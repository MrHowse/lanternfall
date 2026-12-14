#!/usr/bin/env node
// Regression tests for the polish pass over the content pack: thieves and their
// loot, old saves, the potion of the unseen, contracts, townsfolk, messages and
// shop leaks. Run with: node tools/test-polish.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wrapBubble, bubbleAlpha, BUBBLE_CHARS } from '../src/render-bubble.js';
import { placeTip, TIP_HOLD_MS } from '../src/ui-tips.js';
import { edgePoint } from '../src/render.js';
import { GUIDE_LINES } from '../src/data/hints.js';
import { Game, buildRegistry, WANDER_MAX } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx, TOWN_PLOTS } from '../src/mapgen.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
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
const lastMsg = (g) => g.s.log[g.s.log.length - 1]?.text || '';
const logHas = (g, re) => g.s.log.some((l) => re.test(l.text));
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

// Depth `depth` with nothing on it but the player, in a clear spot with free floor to the east.
function arena(seed, depth = 1, tries = 0) {
  if (tries > 30) throw new Error('no arena on ' + seed);
  const g = new Game(reg).newRun(tries ? `${seed}-${tries}` : seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 2; y < lv.h - 2; y++) for (let x = 2; x < lv.w - 12; x++) {
    let ok = true;
    for (let k = -1; k <= 10 && ok; k++) for (let dy = -1; dy <= 1 && ok; dy++) ok = lv.tiles[idx(lv, x + k, y + dy)] === T.FLOOR && !(g.trapAt(x + k, y + dy));
    if (ok) { g.player.x = x; g.player.y = y; g.afterMove(); return g; }
  }
  return arena(seed, depth, tries + 1);
}
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.addToInventory(it); return g.player.inv.find((x) => x.type === type); };

test('Mother Wick drops her stolen oil as oil, not gold', () => {
  const g = arena('wick-gold', 9);
  const p = g.player;
  p.oil = 1000;
  const w = g.spawn('motherwick', p.x + 1, p.y, { hunting: true });
  reg.monster.motherwick.onHitPlayer(g, w, 1);
  assert.ok(w.stolen > 0, 'she stole oil');
  const stolen = w.stolen, gold0 = g.s.stats.gold;
  g.damage(w, w.hp, 'melee', p);
  assert.ok(!g.s.items.some((it) => it.type === 'gold'), 'no gold from oil');
  const oil = g.s.items.find((it) => it.type === 'oil');
  assert.equal(oil.qty, Math.ceil(stolen / 350) + 1);
  assert.equal(g.s.stats.gold, gold0);
});

test('gold a magpie steals and you take back is not counted as gold found twice', () => {
  const g = arena('magpie-score');
  const p = g.player;
  p.gold = 100;
  const m = g.spawn('magpie', p.x + 1, p.y, { hunting: true });
  p.bonus.dodge = -500;
  for (let k = 0; k < 30 && !m.stolenGold; k++) { p.hp = p.maxHp; g.attack(m, p); }
  assert.ok(m.stolenGold > 0 && p.gold === 100 - m.stolenGold);
  const found = g.s.stats.gold;
  const x = m.x, y = m.y;
  g.damage(m, 999, 'melee', p);
  p.x = x; p.y = y; g.autoPickup();
  assert.equal(p.gold, 100, 'purse is whole again');
  assert.equal(g.s.stats.gold, found, 'score did not go up');
});

test('a town saved before the Wick Ledger existed gets its door when loaded', () => {
  const g = new Game(reg).newRun('oldtown');
  const lv = g.level, b = lv.shops.find((s) => s.id === 'board');
  // Make it look like an old save: no board, its plot a plain building.
  lv.tiles[idx(lv, b.x, b.y)] = T.HOUSE;
  lv.shops = lv.shops.filter((s) => s.id !== 'board');
  delete g.s.town.stock.board;
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  // Loaded in town...
  const g2 = new Game(reg, save);
  const door = g2.level.shops.find((s) => s.id === 'board');
  assert.ok(door, 'board door is back');
  assert.equal(door.x, TOWN_PLOTS[6].x + 4);
  assert.equal(g2.level.tiles[idx(g2.level, door.x, door.y)], T.SHOP);
  g2.player.x = door.x; g2.player.y = door.y; g2.interact();
  assert.ok(g2.atBoard(), 'and you can read it');
  assert.equal(g2.s.shop, 'board');
  assert.match(lastMsg(g2), /Wick Ledger/);
  // ...or kept in s.levels[0] while you are down below.
  const g3 = new Game(reg, JSON.parse(JSON.stringify(save)));
  g3.enterLevel(1);
  const kept = g3.s.levels[0].level;
  kept.shops = kept.shops.filter((s) => s.id !== 'board');
  const g4 = roundTrip(g3);
  g4.enterLevel(0, { arrive: 'recall' });
  assert.ok(g4.level.shops.some((s) => s.id === 'board'));
  assert.equal(g4.level.shops.filter((s) => s.id === 'board').length, 1);
  // Doing it again changes nothing.
  assert.equal(g4.fitShops(g4.level), 0);
});

test('a save naming an item or monster that no longer exists still loads', () => {
  const g = arena('retired');
  g.spawn('rat', g.player.x + 3, g.player.y, {});
  const save = JSON.parse(JSON.stringify(g.toJSON()));
  save.player.inv.push({ id: 9999, type: 'retired_item', qty: 1 });
  save.player.equip.charm = 9999;
  save.items.push({ id: 9998, type: 'retired_item', qty: 1, x: 1, y: 1 });
  save.monsters.push({ ...save.monsters[0], id: 9997, type: 'retired_monster' });
  const g2 = new Game(reg, save);
  assert.ok(g2.player.inv.every((it) => reg.item[it.type]));
  assert.equal(g2.player.equip.charm, null);
  assert.ok(g2.s.items.every((it) => reg.item[it.type]));
  assert.ok(g2.s.monsters.every((m) => reg.monster[m.type]));
  assert.ok(g2.s.monsters.length === 1);
  assert.ok(logHas(g2, /gone missing/));
  for (const it of g2.player.inv) g2.itemColour(it); // used to throw
  g2.wait();
});

test('the potion of the unseen makes hunters lose you; only adjacent ones still see you', () => {
  const g = arena('unseen');
  const p = g.player;
  p.hp = p.maxHp = 999;
  const far = g.spawn('rat', p.x + 6, p.y, { hunting: true }); far.target = { x: p.x, y: p.y };
  const near = g.spawn('rat', p.x - 1, p.y, { hunting: true }); near.target = { x: p.x, y: p.y };
  const it = give(g, 'p_unseen'); g.identify('p_unseen');
  g.useItem(it.id);
  assert.equal(far.hunting, false, 'far one loses you');
  assert.equal(near.hunting, true, 'adjacent one does not');
  g.s.monsters = [far];
  for (let t = 0; t < 3; t++) { g.wait(); assert.equal(far.hunting, false); }
  assert.ok(cheb(far, p) > 1, 'it did not come after you');
});

test('slay contracts only name monsters that can still turn up deeper', () => {
  for (let deepest = 1; deepest <= 13; deepest++) for (let s = 0; s < 8; s++) {
    const g = new Game(reg).newRun(`pool-${deepest}-${s}`);
    g.s.stats.deepest = deepest;
    g.postBounties();
    for (const c of g.s.bounty.offers.filter((x) => x.kind === 'slay')) assert.ok(reg.monster[c.target].depth[1] > deepest, `${c.target} at deepest ${deepest}`);
  }
});

test('a reach-depth contract shows 0 progress before you have been down', () => {
  const g = new Game(reg).newRun('reach');
  const c = { id: 'x', kind: 'depth', target: '3', n: 3, gold: 10 };
  assert.equal(g.bountyProgress(c).have, 0);
  g.enterLevel(1);
  assert.equal(g.bountyProgress(c).have, 1);
  g.enterLevel(0, { arrive: 'recall' });
  assert.equal(g.bountyProgress(c).have, 1);
});

test('you will not shoot, throw at or zap the townsfolk', () => {
  const g = new Game(reg).newRun('folk');
  const p = g.player;
  const bow = give(g, 'shortbow'); g.toggleEquip(bow.id);
  give(g, 'arrows', { qty: 10 });
  const flask = give(g, 'oil', { qty: 2 });
  const wand = give(g, 'w_drowse', { charges: 3 }); g.identify('w_drowse');
  g.s.monsters = [];
  // Find a clear row of paving next to the player.
  let spot = null;
  for (let y = 2; y < g.level.h - 2 && !spot; y++) for (let x = 2; x < g.level.w - 6 && !spot; x++) {
    if ([0, 1, 2, 3].every((k) => g.level.tiles[idx(g.level, x + k, y)] === T.PAVE)) spot = { x, y };
  }
  p.x = spot.x; p.y = spot.y; g.afterMove();
  const cat = g.spawn(reg.monsters.find((d) => d.townsfolk).id, p.x + 3, p.y, {});
  g.afterMove();
  const turn = g.s.turn, arrows = p.inv.find((x) => x.type === 'arrows').qty, hp = cat.hp;
  assert.equal(g.fireAt(cat.x, cat.y), false);
  assert.match(lastMsg(g), /has done nothing to deserve that/);
  assert.equal(g.throwItem(flask.id, cat.x, cat.y), false);
  assert.equal(g.zapWand(wand.id, cat.x, cat.y), false);
  assert.equal(g.s.turn, turn, 'no turn spent');
  assert.equal(p.inv.find((x) => x.type === 'arrows').qty, arrows, 'no arrow spent');
  assert.equal(wand.charges, 3);
  assert.equal(cat.hp, hp);
});

test('auto-explore names a sleeping blocker and says what to do', () => {
  const g = arena('blocker');
  const m = g.spawn('rat', g.player.x + 2, g.player.y, {});
  m.asleep = true;
  g.afterMove();
  const onIt = (x, y) => x === m.x && y === m.y;
  const r = g.blockedBy(onIt);
  assert.match(r, /^The cave rat is asleep across your path\. .*another way round\.$/);
  assert.equal(g.blocker, m);
  m.asleep = false;
  assert.match(g.blockedBy(onIt), /is in your way/);
  // Uniques go by name, with no article.
  g.s.monsters = [];
  const d = reg.monsters.find((x) => x.unique);
  const u = g.spawn(d.id, g.player.x + 2, g.player.y, {});
  u.asleep = true; g.afterMove();
  assert.ok(g.blockedBy((x, y) => x === u.x && y === u.y).startsWith(`${d.name} is asleep`));
});

test('a ranged attack that misses still stops resting', () => {
  const g = arena('spit', 3);
  const p = g.player;
  const m = g.spawn('snuffer', p.x + 6, p.y, { hunting: true });
  p.bonus.dodge = 1e6;
  p.hp = p.maxHp - 5; // hurt already, so resting has something to do (w3-lamps: a real miss left you at full health)
  g.interrupt = null;
  g.shoot(m, p, g.mdef(m).ranged);
  assert.equal(g.interrupt, 'hurt');
  assert.equal(g.s.hurtTurn, g.s.turn);
  assert.equal(g.restStep(), 'Something is attacking you!');
});

test('the lockjaw crab tells you when it grips you', () => {
  const g = arena('crab', 5);
  const p = g.player;
  const m = g.spawn('crab', p.x + 1, p.y, { hunting: true });
  p.bonus.dodge = -500;
  for (let k = 0; k < 200 && !p.status.slow; k++) { p.hp = p.maxHp; g.attack(m, p); }
  assert.ok(p.status.slow);
  assert.ok(logHas(g, /claw clamps shut/));
});

test('archery messages: plural ammo, what a launcher needs, putting a weapon away', () => {
  const g = arena('archery-msg');
  const arrows = give(g, 'arrows', { qty: 12 });
  g.setQuiver(arrows);
  assert.equal(lastMsg(g), 'You ready your 12 arrows. You need a bow to shoot arrows.');
  const sling = give(g, 'sling');
  g.toggleEquip(sling.id);
  assert.match(lastMsg(g), /You wield your sling\. It shoots sling stones, and you have none\./);
  assert.equal(g.fireAt(g.player.x + 3, g.player.y), false);
  assert.equal(lastMsg(g), 'You have nothing your sling can shoot. It takes sling stones.');
  give(g, 'stones', { qty: 1 });
  g.s.monsters = [];
  assert.ok(g.fireAt(g.player.x + 3, g.player.y));
  assert.ok(logHas(g, /That was your last sling stone\./));
  g.toggleEquip(sling.id);
  assert.equal(lastMsg(g), 'You put away your sling.');
});

test('walking up to the board reads as reading a board', () => {
  const g = new Game(reg).newRun('enter');
  const door = g.level.shops.find((s) => s.id === 'board');
  g.player.x = door.x; g.player.y = door.y; g.interact();
  assert.equal(lastMsg(g), 'You stop at the Wick Ledger and run an eye down the notices.');
  const forge = g.level.shops.find((s) => s.id === 'smith');
  g.leaveShop(); g.player.x = forge.x; g.player.y = forge.y; g.interact();
  assert.equal(lastMsg(g), 'You step into the Banked Forge.');
});

test('selling an unknown potion does not name it on the shelf', () => {
  const g = new Game(reg).newRun('sellid');
  const door = g.level.shops.find((s) => s.id === 'alchemist');
  g.player.x = door.x; g.player.y = door.y; g.interact();
  const pot = give(g, 'p_unseen', { qty: 2 });
  assert.ok(!g.isKnown(pot));
  assert.ok(g.sell('alchemist', pot.id));
  const shelf = g.shopStock('alchemist').find((x) => x.type === 'p_unseen' && x.fromYou);
  assert.ok(shelf, 'on the shelf, apart from any labelled stock');
  assert.equal(g.shelfKnown(shelf), false);
  assert.ok(!/unseen/.test(g.itemName(shelf, true, g.shelfKnown(shelf))), 'shown by its look');
  assert.ok(g.buyPrice(shelf, 'alchemist') < g.itemValue(shelf), 'priced by kind, not by worth');
  g.identify('p_unseen');
  assert.equal(g.shelfKnown(shelf), true);
});

test('which unknowns a shop buys does not depend on what they are', () => {
  const g = new Game(reg).newRun('leak');
  for (const shop of ['general', 'alchemist', 'salvage', 'smith']) {
    for (const kind of ['potion', 'scroll', 'wand']) {
      const prices = new Set(reg.items.filter((d) => d.kind === kind && !g.isKnown({ type: d.id }))
        .map((d) => g.sellPrice(g.makeItem(d.id), shop)));
      assert.ok(prices.size <= 1, `${shop} ${kind}: ${[...prices]}`);
    }
  }
});

test('a dead character is not offered a perk', () => {
  const g = arena('perkdeath');
  g.s.pendingPerks = [reg.perks[0].id];
  g.s.over = true;
  assert.equal(g.choosePerk(0), false);
});

test('revisits cannot crowd a level beyond what it held plus the wanderer cap', () => {
  const g = new Game(reg).newRun('crowd');
  g.enterLevel(5);
  const start = g.s.monsters.filter((m) => m.hp > 0).length;
  for (let k = 0; k < 60; k++) { g.enterLevel(0, { arrive: 'recall' }); g.s.turn += 700; g.enterLevel(5, { arrive: 'recall' }); }
  const now = g.s.monsters.filter((m) => m.hp > 0).length;
  assert.ok(now <= start + WANDER_MAX, `${start} -> ${now}`);
  assert.ok(now > start, 'some still move in');
});

test('a magpie saved with gold in the old field still drops it', () => {
  const g = arena('magpie-oldsave');
  const p = g.player;
  const m = g.spawn('magpie', p.x + 3, p.y, {});
  m.stolen = 16; // how saves before the polish pass kept it
  const g2 = roundTrip(g);
  const m2 = g2.s.monsters.find((x) => x.type === 'magpie');
  assert.equal(m2.stolenGold, 16);
  assert.equal(m2.stolen, undefined);
  g2.damage(m2, 999, 'melee', g2.player);
  assert.equal(g2.itemsAt(m2.x, m2.y).find((it) => it.type === 'gold')?.qty, 16);
});

test('Text size reaches the whole screen: log, side panel, action bar, banner, sheets, hints (11b)', () => {
  const src = readFileSync(new URL('../src/ui-guide.js', import.meta.url), 'utf8');
  const zoomed = (size, z) => {
    const m = src.match(new RegExp(`html\\[data-fs="${size}"\\] :is\\(([^)]*)\\)\\{zoom:${z.replace('.', '\\.')}\\}`));
    return m ? m[1].split(',') : [];
  };
  for (const [size, z] of [['small', '.9'], ['large', '1.12']]) {
    const sel = zoomed(size, z);
    for (const id of ['#actions', '#banner', '#sheet', '#hint-toast', '#guide-card', '#hud-tip']) assert.ok(sel.includes(id), `${size} covers ${id}`);
    assert.ok(src.includes(`html[data-fs="${size}"] #side{zoom:${z}}`), `${size} side panel`);
  }
  // Large text keeps a sheet inside the window (zoom scales its max-height too).
  assert.ok(/html\[data-fs="large"\] #sheet\{max-height:calc\(\(100vh - 40px\) \/ 1\.12\)\}/.test(src));
  assert.ok(src.includes('Changes all text'), 'the setting says it changes all text');
  // Under Large on an ordinary laptop width the action bar drops its key chips to stay on one row.
  assert.ok(src.includes('@media (min-width:901px) and (max-width:1439px){html[data-fs="large"] #actions kbd{display:none}}'), 'large bar stays one row');
});

test('the lamplighter’s speech bubble wraps at 28 characters and fades only with motion on (11i)', () => {
  assert.equal(BUBBLE_CHARS, 28);
  assert.deepEqual(wrapBubble(''), []);
  assert.deepEqual(wrapBubble('Buy oil.'), ['Buy oil.']);
  assert.deepEqual(wrapBubble('aaaa bbbb cccc', 9), ['aaaa bbbb', 'cccc']);
  assert.deepEqual(wrapBubble('abcdefghij xy', 4), ['abcd', 'efgh', 'ij', 'xy'], 'a long word is cut');
  for (const line of GUIDE_LINES) {
    const lines = wrapBubble(line);
    assert.ok(lines.every((l) => l.length <= 28), line);
    assert.equal(lines.join(' '), line.split(/\s+/).join(' '), 'no word lost');
    assert.ok(lines.length <= 5, `${lines.length} lines`);
  }
  assert.equal(bubbleAlpha(3000, 6000, false), 1);
  assert.ok(bubbleAlpha(50, 6000, false) < 1 && bubbleAlpha(5900, 6000, false) < 1, 'fades in and out');
  assert.equal(bubbleAlpha(50, 6000, true), 1, 'reduced motion: no fade');
  assert.equal(bubbleAlpha(5900, 6000, true), 1);
  assert.equal(bubbleAlpha(6000, 6000, true), 0, 'gone when its time is up');
});

test('HUD tooltips: placeTip keeps the tip under the element, or over it, and on screen (11a)', () => {
  const r = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  // Room below: centred under the element, 8 px down.
  assert.deepEqual(placeTip(r(500, 100, 100, 30), 200, 60, 1280, 800), { x: 450, y: 138 });
  // At the right edge: pulled in to 8 px from it.
  assert.deepEqual(placeTip(r(1200, 100, 70, 30), 290, 60, 1280, 800), { x: 1280 - 8 - 290, y: 138 });
  // At the left edge: 8 px in.
  assert.deepEqual(placeTip(r(0, 100, 40, 30), 290, 60, 1280, 800), { x: 8, y: 138 });
  // No room below: over the element instead.
  assert.deepEqual(placeTip(r(500, 740, 100, 40), 200, 80, 1280, 800), { x: 450, y: 740 - 8 - 80 });
  // Room neither below nor above (a tall element, a short window): inside the window, bottom up.
  assert.deepEqual(placeTip(r(10, 20, 100, 560), 200, 100, 390, 600), { x: 8, y: 600 - 8 - 100 });
  // Wider than the window: from the left margin.
  assert.equal(placeTip(r(10, 20, 50, 20), 500, 50, 390, 600).x, 8);
  // Fuzz: wherever the element is, the tip stays inside the window when it fits.
  for (let i = 0; i < 500; i++) {
    const vw = 320 + (i * 37) % 1600, vh = 480 + (i * 53) % 700, w = 120 + (i * 11) % 170, h = 30 + (i * 7) % 140;
    const el = r((i * 97) % vw, (i * 61) % vh, 10 + (i * 13) % 200, 10 + (i * 17) % 60);
    const p = placeTip(el, w, h, vw, vh);
    assert.ok(p.x >= 8 && p.x + w <= vw - 8 && p.y >= 8 && p.y + h <= vh - 8, JSON.stringify({ i, p, vw, vh, w, h }));
  }
  assert.ok(TIP_HOLD_MS >= 300 && TIP_HOLD_MS <= 700, 'a held finger, not a tap');
});

test('HUD tooltips: hudTips writes data-tip, never a native title; #hud-tip is on the page (11a)', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const guide = read('src/ui-guide.js');
  const hud = guide.slice(guide.indexOf('P.hudTips = function'), guide.indexOf('// ---------- the character sheet'));
  assert.ok(hud.length > 500, 'found hudTips');
  assert.ok(!/\.title\s*=/.test(hud), 'hudTips sets no .title');
  assert.match(hud, /dataset\.tip = text/);
  assert.match(hud, /aria-description/);
  assert.match(guide, /#vitals :is\(\[title\],\[data-tip\]\)/, 'the help cursor follows data-tip');
  const html = read('index.html');
  assert.match(html, /<div id="hud-tip" class="tipbox" role="tooltip" hidden><\/div>/);
  assert.ok(html.indexOf('id="hud-tip"') > html.indexOf('id="modal"'), 'on <body>, outside #stage (which clips)');
  const css = read('css/style.css');
  assert.match(css, /#hud-tip\{position:fixed;/);
  assert.match(css, /#hud-tip\[hidden\]/);
  assert.match(read('src/ui.js'), /^installHudTips\(UI\);$/m);
  // Keyboard reach: the four numbers and the two bars take focus.
  const ui = read('src/ui.js');
  assert.match(ui, /<div class="bar hp" tabindex="0">/);
  assert.match(ui, /<div class="bar xp" tabindex="0">/);
  const nums = ui.slice(ui.indexOf('<div class="nums">'), ui.indexOf('<button class="attrs-mini"'));
  assert.equal((nums.match(/<div tabindex="0">/g) || []).length, 4);
});

test('off-screen dangers: edgePoint puts the arrow on the view’s edge towards it (11e)', () => {
  const cam = { x: 50, y: 20 }, half = [10, 5];
  assert.equal(edgePoint(cam, half, { x: 55, y: 22 }), null, 'on screen: no arrow');
  assert.equal(edgePoint(cam, half, { x: 60, y: 25 }), null, 'right on the edge still counts as on screen');
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  let e = edgePoint(cam, half, { x: 50, y: 33 }); // straight south
  close(e.x, 50); close(e.y, 25); close(e.angle, Math.PI / 2);
  e = edgePoint(cam, half, { x: 20, y: 20 }); // straight west
  close(e.x, 40); close(e.y, 20); close(Math.abs(e.angle), Math.PI);
  e = edgePoint(cam, half, { x: 80, y: 26 }); // east, a little south: hits the east side
  close(e.x, 60); close(e.y, 22); close(e.angle, Math.atan2(6, 30));
  e = edgePoint(cam, half, { x: 56, y: 32 }); // mostly south: hits the bottom
  close(e.y, 25); close(e.x, 52.5);
  // Always on the box's border, on the line towards the target.
  for (let i = 0; i < 300; i++) {
    const t = { x: 50 + ((i * 37) % 81) - 40, y: 20 + ((i * 53) % 61) - 30 };
    const p = edgePoint(cam, half, t);
    if (!p) { assert.ok(Math.abs(t.x - 50) <= 10 && Math.abs(t.y - 20) <= 5); continue; }
    assert.ok(Math.abs(Math.abs(p.x - 50) - 10) < 1e-9 || Math.abs(Math.abs(p.y - 20) - 5) < 1e-9, 'on the border');
    assert.ok(Math.abs(p.x - 50) <= 10 + 1e-9 && Math.abs(p.y - 20) <= 5 + 1e-9, 'inside the box');
    close((p.x - 50) * (t.y - 20), (p.y - 20) * (t.x - 50)); // on the line to it
  }
  // A danger wholly on screen but outside the chevrons' box (the band near the
  // edge) gets no arrow; one past the view does, placed on the chevrons' box.
  const view = [12, 6.5];
  assert.equal(edgePoint(cam, half, { x: 50, y: 26 }, view), null, 'in the band below the chevrons: on screen');
  assert.equal(edgePoint(cam, half, { x: 62, y: 20 }, view), null, 'in the band to the east: on screen');
  assert.equal(edgePoint(cam, half, { x: 61.5, y: 26.5 }, view), null, 'the corner of the view: on screen');
  e = edgePoint(cam, half, { x: 50, y: 27 }, view);
  close(e.y, 25); close(e.x, 50);
  e = edgePoint(cam, half, { x: 63, y: 20 }, view);
  close(e.x, 60); close(e.y, 20);
  // The renderer draws them from the dangers camAim read, after the vignette, with no motion.
  const src = readFileSync(new URL('../src/render.js', import.meta.url), 'utf8');
  assert.match(src, /this\.dangerList = list;/);
  assert.match(src, /this\.drawEdgeDangers\(g, X, Y, cs\);/);
  // On a phone the box is the part of the canvas the HP strip leaves clear (insetBox, group 14; tools/test-touch.mjs).
  assert.match(src, /const view = \[box\.hw - 0\.5, box\.hh - 0\.5\];/, 'on screen means the whole cell is in the clear box (the canvas, on a laptop)');
  assert.match(src, /edgePoint\(mid, half, m, view\)/);
  const draw = src.slice(src.indexOf('  drawEdgeDangers(g, X, Y, cs) {'));
  assert.ok(!/\bnow\b|performance\.now|Date\.now/.test(draw.slice(0, draw.indexOf('\n  }\n'))), 'no pulse or animation');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
