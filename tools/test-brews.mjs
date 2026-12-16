#!/usr/bin/env node
// Tests for the variety sweep's new potions, scrolls and wands (item 6): the
// data (src/data/brews.js), every effect (src/brews.js), the disguises, finding
// and buying them, save and load, the bot, the sounds and the teaching.
// Run with: node tools/test-brews.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, INV_MAX } from '../src/game.js';
import { BREWS, BREW_TEXT, BREW_STATUSES, BREW_POTIONS, BREW_SCROLLS, BREW_WANDS, BREW_ITEMS } from '../src/data/brews.js';
import { POTION_LOOKS, SCROLL_WORDS, WAND_WOODS } from '../src/data/items.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { makeRegistry, Bot, BREW_JUNK } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// A run on depth 4 with nothing about, the player in the middle of an open lit
// room 15 by 11 (cleared of surfaces, traps and items).
function run(seed = 'brews', depth = 4) {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.wanderers = 1e9; g.s.items = [];
  const lv = g.level, p = g.player;
  p.hp = p.maxHp = 60;
  p.x = Math.floor(lv.w / 2); p.y = Math.floor(lv.h / 2);
  for (let y = p.y - 6; y <= p.y + 6; y++) for (let x = p.x - 8; x <= p.x + 8; x++) {
    const i = idx(lv, x, y), edge = Math.abs(y - p.y) === 6 || Math.abs(x - p.x) === 8;
    lv.tiles[i] = edge ? T.WALL : T.FLOOR; lv.lit[i] = edge ? 0 : 1;
    if (lv.surf) { lv.surf[i] = 0; lv.surfT[i] = 0; }
  }
  lv.traps = []; delete lv.ice;
  g.afterMove();
  return g;
}
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.player.inv.push(it); return it; };
const known = (g, type, extra) => { g.identify(type); return give(g, type, extra); };
const at = (g, type, dx, dy, extra = {}) => { const p = g.player; const m = g.spawn(type, p.x + dx, p.y + dy, { hunting: true, ...extra }); g.afterMove(); return m; };
const logHas = (g, re) => g.s.log.some((l) => re.test(l.text));
// Use an item without monsters moving (the effect only).
const still = (g) => { g.monsterTurn = () => {}; return g; };

test('ten potions, ten scrolls, eight wands: each loads, explains itself, can be found, and the shelf takes all but the bad', () => {
  assert.equal(BREW_POTIONS.length, 10); assert.equal(BREW_SCROLLS.length, 10); assert.equal(BREW_WANDS.length, 8);
  const apo = reg.shops.find((s) => s.id === 'alchemist');
  const g = run('brews-loot');
  for (const d0 of BREW_ITEMS) {
    const d = reg.item[d0.id];
    assert.ok(d, `${d0.id} is registered`);
    assert.ok(['potion', 'scroll', 'wand'].includes(d.kind) && !d.known, `${d.id} starts unknown`);
    assert.ok(d.desc && d.desc.length > 40, `${d.id} explains itself`);
    assert.ok(d.freq > 0 && d.depth[0] >= 1 && d.depth[0] <= d.depth[1] && d.depth[1] <= 15, `${d.id} is found at depths ${d.depth}`);
    assert.ok(d.value > 0, `${d.id} has a worth`);
    assert.equal(!!apo.sells(d), !d.noShelf, `${d.id}: Pellam stocks it unless noShelf`);
    if (d.kind === 'wand') assert.ok(d.zap && d.charges, `${d.id} zaps`); else assert.ok(d.use, `${d.id} is used`);
    let found = false;
    for (let i = 0; i < 12000 && !found; i++) found = g.rollLoot(d.depth[0])?.type === d.id;
    assert.ok(found, `${d.id} rolls as loot at depth ${d.depth[0]}`);
  }
  // The purely bad ones are marked noShelf; the foul potions are useful thrown.
  for (const id of ['s_toll', 's_grasp', 's_thirst', 'w_quicken', 'w_knit']) assert.ok(reg.item[id].noShelf, id);
  for (const id of ['p_quench', 'p_pitch', 'p_gall', 'p_canal', 'p_fire', 'p_confuse', 'p_sleep']) assert.ok(reg.item[id].foul && reg.item[id].thrown, id);
});

test('disguises: every unknown potion, scroll and wand gets its own look, title or wood', () => {
  const n = (k) => reg.items.filter((d) => d.kind === k && !d.known).length;
  assert.ok(n('potion') <= POTION_LOOKS.length && n('scroll') <= SCROLL_WORDS.length && n('wand') <= WAND_WOODS.length);
  for (const arr of [POTION_LOOKS.map((x) => x[0]), SCROLL_WORDS, WAND_WOODS.map((x) => x[0])]) assert.equal(new Set(arr).size, arr.length, 'no two alike');
  for (const seed of ['dis-1', 'dis-2', 'dis-3']) {
    const g = new Game(reg).newRun(seed), f = g.s.flavour;
    const looks = (k) => reg.items.filter((d) => d.kind === k && !d.known).map((d) => f[d.id][0]);
    for (const k of ['potion', 'scroll', 'wand']) assert.equal(new Set(looks(k)).size, looks(k).length, `${seed}: every ${k} looks different`);
    const it = g.makeItem('p_gall'), name = g.itemName(it);
    assert.ok(!/gall/.test(name) && /potion/.test(name), `unknown: ${name}`);
  }
});

test('mossmilk mends over turns, on you or what it splashes, and says when it fades', () => {
  const g = still(run('moss'));
  const p = g.player;
  p.hp = 20;
  g.useItem(give(g, 'p_mossmilk').id);
  assert.ok(p.status.mending > 0 && logHas(g, /It was a potion of mossmilk/));
  const after1 = p.hp;
  assert.ok(after1 >= 20 + BREWS.mend.per, `healed a turn's worth: ${after1}`);
  for (let i = 0; i < BREWS.mend.turns + 2; i++) g.wait();
  assert.ok(!p.status.mending && logHas(g, new RegExp(BREW_TEXT.ends.mending)));
  assert.ok(p.hp >= 20 + BREWS.mend.per * (BREWS.mend.turns - 1), `most of ${BREWS.mend.per * BREWS.mend.turns} back: ${p.hp}`);
  const m = at(g, 'goblin', 3, 0); m.hp = 2;
  g.throwItem(give(g, 'p_mossmilk').id, m.x, m.y);
  assert.ok(m.status.mending > 0);
  g.tickStatus(m); g.tickStatus(m); // (monsters stand still in this test: their turn is where they tick)
  assert.ok(m.hp >= 2 + 2 * BREWS.mend.per, 'the goblin mends too');
  assert.match(g.describeMonster(m).state, /mending/);
});

test('bell-bronze, kiln-heart and glowworm change your numbers while they last', () => {
  const g = still(run('buffs'));
  const p = g.player, st0 = g.stats();
  g.useItem(give(g, 'p_bronze').id);
  assert.equal(g.stats().ac, st0.ac + BREWS.bronze.ac);
  g.useItem(give(g, 'p_kiln').id);
  assert.equal(g.stats().dmgBonus, st0.dmgBonus + BREWS.kiln.dmg);
  assert.equal(g.resistOf('fire'), Math.min(0.75, 1 - (1 - (g.trait('resist')?.fire || 0)) * (1 - BREWS.kiln.fire)));
  const before = g.stats();
  assert.ok(before.lit, 'the lantern is lit');
  g.useItem(give(g, 'p_glow').id);
  const glow = g.stats();
  assert.ok(glow.light > before.light, `light ${before.light} -> ${glow.light}`);
  assert.equal(glow.notice, before.notice + BREWS.glow.notice, 'and you are noticed further');
  for (const k of BREW_STATUSES.filter((k) => k !== 'mending')) assert.ok(p.status[k] > 0, k);
  for (let i = 0; i < BREWS.glow.turns + 2; i++) { g.wait(); p.oil = 900; }
  for (const k of ['bronzed', 'kilnheart', 'aglow']) { assert.ok(!p.status[k], `${k} wore off`); assert.ok(logHas(g, new RegExp(BREW_TEXT.ends[k])), `${k}: said so`); }
  assert.equal(g.stats().ac, st0.ac);
});

test('quenching: drunk, it chokes the lantern and puts you out; thrown, it puts fires out and washes oil away', () => {
  const g = still(run('quench'));
  const p = g.player;
  p.oil = 1000; p.status.burning = 3;
  g.useItem(give(g, 'p_quench').id);
  assert.ok(!p.status.burning);
  assert.ok(p.oil <= 1000 - BREWS.quench.oil + 5, `oil lost: ${p.oil}`);
  assert.ok(g.fx.length >= 0);
  const m = at(g, 'goblin', 3, 0);
  m.status.burning = 5;
  g.addSurface(m.x + 1, m.y, 'fire', 10);
  g.addSurface(m.x, m.y + 1, 'oil');
  g.throwItem(give(g, 'p_quench').id, m.x, m.y);
  assert.ok(!m.status.burning, 'the goblin is out');
  assert.equal(g.surfaceAt(m.x + 1, m.y), null, 'the fire is out');
  assert.equal(g.surfaceAt(m.x, m.y + 1), null, 'the oil washed away');
  assert.ok(logHas(g, /hisses over the flames/));
});

test('pitch slows and leaves a slick that burns; gall poisons; both worse drunk', () => {
  const g = still(run('pitch'));
  const p = g.player;
  const m = at(g, 'goblin', 4, 0);
  g.throwItem(give(g, 'p_pitch').id, m.x, m.y);
  assert.ok(m.status.slow > 0, 'slowed');
  assert.equal(g.surfaceAt(m.x, m.y), 'oil', 'a slick');
  assert.ok(g.fx.some((e) => e.t === 'spill'));
  g.lightTile(m.x, m.y);
  assert.equal(g.surfaceAt(m.x, m.y), 'fire', 'and it burns');
  const n = at(g, 'goblin', -3, 0);
  g.throwItem(give(g, 'p_gall').id, n.x, n.y);
  assert.ok(n.status.poison > 0, 'poisoned');
  g.useItem(give(g, 'p_pitch').id);
  assert.ok(p.status.slow > 0);
  g.useItem(give(g, 'p_gall').id);
  assert.ok(p.status.poison > 0);
});

test('canal water: drunk, you forget the map (what you see comes back); thrown, hunters forget you', () => {
  const g = still(run('canal'));
  const lv = g.level, p = g.player;
  g.revealMap();
  const seen0 = lv.seen.reduce((a, b) => a + b, 0);
  g.useItem(give(g, 'p_canal').id);
  const seen1 = lv.seen.reduce((a, b) => a + b, 0);
  assert.ok(seen1 < seen0 / 2, `${seen0} -> ${seen1}`);
  assert.equal(lv.seen[idx(lv, p.x + 1, p.y)], 1, 'what you see comes straight back');
  assert.ok(g.s.loreFound?.forgot != null, 'Lore: Canal water');
  const m = at(g, 'goblin', 4, 0);
  m.hunting = true; m.target = { x: p.x, y: p.y };
  g.brewForgetThrown(m.x, m.y);
  assert.equal(m.hunting, false); assert.equal(m.target, null);
});

test('canal water in Emberwell: the town map stays (the bot was once left lost in the square)', () => {
  const g = still(new Game(reg).newRun('canal-town'));
  const lv = g.level;
  assert.equal(g.s.depth, 0);
  lv.seen.fill(1);
  const it = give(g, 'p_canal');
  g.useItem(it.id);
  assert.ok(lv.seen.every((v) => v === 1), 'nothing forgotten in town');
  assert.ok(logHas(g, /too well to lose them/));
  assert.ok(g.s.known.p_canal, 'drinking it still names it');
  assert.ok(!g.player.inv.includes(it), 'the potion is used up');
});

test('knowing names one unknown kind; soot smokes the 3x3', () => {
  const g = still(run('know'));
  give(g, 'w_gall'); give(g, 's_eye');
  const k = give(g, 'p_knowing');
  const before = g.unknownKinds().length;
  g.useItem(k.id);
  assert.equal(g.unknownKinds().length, before - 2, 'the knowing itself, and one more');
  g.useItem(give(g, 'p_soot').id);
  assert.equal(g.surfaceAt(g.player.x, g.player.y), 'smoke');
  assert.equal(g.surfaceAt(g.player.x + 1, g.player.y + 1), 'smoke');
});

test('glowworm thrown marks what it splashes', () => {
  const g = still(run('glow'));
  const m = at(g, 'goblin', 4, 0);
  g.throwItem(give(g, 'p_glow').id, m.x, m.y);
  assert.ok(m.status.marked > BREWS.glow.mark - 2);
});

test('the kiln-mark gives a good affix; a cursed piece refuses it', () => {
  const g = still(run('kilnmark'));
  const p = g.player;
  const w = give(g, 'shortsword'); p.equip.weapon = w.id;
  g.useItem(give(g, 's_kilnmark').id);
  assert.equal(g.affixDef(w)?.tone, 'good', `affix ${w.affix}`);
  w.cursed = true; const had = w.affix;
  g.useItem(give(g, 's_kilnmark').id);
  assert.equal(w.affix, had, 'unchanged');
  assert.ok(logHas(g, /drinks the heat/));
  delete w.cursed; p.equip.weapon = null;
  const a = give(g, 'leather'); p.equip.armour = a.id;
  g.useItem(give(g, 's_kilnmark').id);
  assert.equal(g.affixDef(a)?.tone, 'good', 'armour when no weapon');
});

test('lullaby sleeps what is near (not the Warden); the lamplit eye marks all in sight', () => {
  const g = still(run('lull'));
  const a = at(g, 'goblin', 2, 0), b = at(g, 'goblin', -3, 1), far = at(g, 'goblin', 7, 4);
  g.useItem(give(g, 's_lullaby').id);
  assert.ok(a.asleep && b.asleep, 'near ones sleep');
  assert.ok(!far.asleep, 'past the song');
  const w = at(g, 'warden', 0, 2);
  w.asleep = false;
  g.useItem(give(g, 's_lullaby').id);
  assert.equal(w.asleep, false, 'the Warden does not sleep for a song');
  g.useItem(give(g, 's_eye').id);
  for (const m of [a, b, far]) assert.ok(m.status.marked > 0, 'marked');
});

test('magic-5: the lullaby and thrown canal water count only what you see, and tell of the rest without a number', () => {
  // Shuttered, in the lit room with its east end dark: a goblin in the light is seen, one in the dark is not.
  const setup = (seed) => {
    const g = still(run(seed)), lv = g.level, p = g.player;
    g.setDial(0, true);
    for (let y = p.y - 5; y <= p.y + 5; y++) for (let x = p.x + 4; x <= p.x + 7; x++) lv.lit[idx(lv, x, y)] = 0;
    lv.version = (lv.version || 0) + 1; g.lightDirty(); g.afterMove();
    const seen = at(g, 'goblin', 3, 0), dark = at(g, 'goblin', 4, 0);
    assert.ok(g.canSee(seen) && !g.canSee(dark), 'one seen, one not');
    return { g, seen, dark };
  };
  const l = setup('lull-unseen');
  l.g.brewLullaby();
  assert.ok(l.seen.asleep && l.dark.asleep, 'both sleep');
  assert.equal(l.g.s.log.at(-1).text, BREW_TEXT.lullaby(1, 1));
  assert.match(BREW_TEXT.lullaby(1, 1), /Something nearby sags and falls asleep\. Something more, out of your sight, goes quiet too\./);
  assert.equal(BREW_TEXT.lullaby(0, 1), 'A slow old song rises off the page. Something out of your sight goes quiet.');
  const c = setup('canal-unseen');
  c.g.brewForgetThrown(c.seen.x, c.seen.y);
  assert.ok(!c.seen.hunting && !c.dark.hunting, 'both forget you');
  assert.equal(c.g.s.log.at(-1).text, BREW_TEXT.canalThrown(1, 1));
  assert.doesNotMatch(BREW_TEXT.canalThrown(1, 1), /2 creatures/);
  assert.equal(BREW_TEXT.canalThrown(0, 1), 'Brackish water splashes across the floor. Something out of your sight loses you.');
});

test('slipping hops you 3 to 7 tiles to a spot with nothing awake beside it', () => {
  for (let s = 0; s < 6; s++) {
    const g = still(run(`slip-${s}`));
    const p = g.player, x0 = p.x, y0 = p.y;
    const m = at(g, 'goblin', 1, 0);
    g.useItem(give(g, 's_slip').id);
    const d = Math.max(Math.abs(p.x - x0), Math.abs(p.y - y0));
    assert.ok(d >= BREWS.slip.min && d <= BREWS.slip.max, `moved ${d}`);
    assert.ok(Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) > 1, 'clear of the goblin');
  }
});

test('the magpie shows the loot, the wary step the traps', () => {
  const g = still(run('magpie'));
  const lv = g.level;
  const it = g.makeItem('p_heal'); it.x = 3; it.y = 3; g.s.items.push(it);
  lv.seen[idx(lv, 3, 3)] = 0;
  g.useItem(give(g, 's_magpie').id);
  assert.ok(lv.seen[idx(lv, 3, 3)] && it.seen);
  const tx = g.player.x + 3, ty = g.player.y + 3;
  lv.traps = [{ x: tx, y: ty, kind: 'dart', found: false }];
  g.useItem(give(g, 's_wary').id);
  assert.ok(lv.traps[0].found);
  assert.equal(lv.tiles[idx(lv, tx, ty)], T.PLATE);
});

test('the bad scrolls: tolling wakes the level, the grasping dark curses, thirst drinks oil', () => {
  const g = still(run('bad'));
  const p = g.player;
  const m = at(g, 'goblin', 7, 4); m.asleep = true; m.hunting = false;
  g.useItem(give(g, 's_toll').id);
  assert.ok(!m.asleep && m.hunting);
  const w = give(g, 'shortsword'); p.equip.weapon = w.id;
  g.useItem(give(g, 's_grasp').id);
  assert.ok(w.cursed && g.isStuck(w));
  assert.ok(g.s.log.some((e) => e.text === BREW_TEXT.grasp('short sword')), 'the line names it once, with no (cursed) tag');
  assert.equal(g.toggleEquip(w.id), false, 'it will not come off');
  p.oil = 1000;
  g.useItem(give(g, 's_thirst').id);
  assert.ok(p.oil <= 1000 - BREWS.thirst.oil + 5);
});

test('false dawn: dazzles what sees and burns the shadow things, for no oil', () => {
  const g = still(run('dawn', 9));
  const p = g.player;
  const sh = at(g, 'shade', 3, 0), gob = at(g, 'goblin', -3, 0);
  sh.hp = sh.maxHp = 100;
  const oil = p.oil;
  g.useItem(give(g, 's_dawn').id);
  assert.ok(sh.hp < 100, 'the shade burns');
  assert.ok(gob.status.dazzled > 0, 'the goblin is dazzled');
  assert.ok(p.oil >= oil - 5, 'no oil spent beyond the turn');
});

test('wands: oilpour, gall, fright, siphoning, quickening, knitting', () => {
  const g = still(run('wands'));
  const p = g.player;
  const oil = known(g, 'w_oil', { charges: 3 });
  g.zapWand(oil.id, p.x + 5, p.y);
  assert.equal(g.surfaceAt(p.x + 3, p.y), 'oil');
  const m = at(g, 'goblin', 4, 0);
  m.hp = m.maxHp = 40;
  // An unknown wand of gall is named by its first zap.
  const gw = give(g, 'w_gall', { charges: 3 });
  g.zapWand(gw.id, m.x, m.y);
  assert.ok(g.isKnown(gw) && m.status.poison > 0);
  g.zapWand(known(g, 'w_fright', { charges: 3 }).id, m.x, m.y);
  assert.ok(m.status.afraid > 0);
  p.oil = 100;
  const hp = m.hp;
  g.zapWand(known(g, 'w_siphon', { charges: 3 }).id, m.x, m.y);
  assert.ok(m.hp < hp && p.oil >= 100 + BREWS.siphon.oil - 2, `oil ${p.oil}`);
  g.zapWand(known(g, 'w_quicken', { charges: 3 }).id, m.x, m.y);
  assert.ok(m.status.haste > 0);
  m.hp = 5;
  g.zapWand(known(g, 'w_knit', { charges: 3 }).id, m.x, m.y);
  assert.ok(m.hp > 5);
});

test('wands: exchange swaps places; beckoning hauls a thing in to you; the Warden does neither', () => {
  const g = still(run('swap'));
  const p = g.player, x0 = p.x, y0 = p.y;
  const m = at(g, 'goblin', 4, 0);
  g.zapWand(known(g, 'w_swap', { charges: 3 }).id, m.x, m.y);
  assert.deepEqual([p.x, p.y, m.x, m.y], [x0 + 4, y0, x0, y0]);
  assert.ok(logHas(g, /change places/));
  const n = at(g, 'goblin', 0, 4);
  g.zapWand(known(g, 'w_beckon', { charges: 3 }).id, n.x, n.y);
  assert.equal(Math.max(Math.abs(n.x - p.x), Math.abs(n.y - p.y)), 1, 'beside you');
  const w = at(g, 'warden', -4, 0);
  const wx = w.x;
  g.zapWand(known(g, 'w_beckon').id, w.x, w.y);
  assert.equal(w.x, wx);
});

test('save and load: brew statuses, marks and known kinds come back, and play goes on the same', () => {
  const mk = () => {
    const g = run('brews-save');
    const p = g.player;
    for (const id of ['p_mossmilk', 'p_bronze', 'p_kiln', 'p_glow']) g.useItem(give(g, id).id);
    const m = at(g, 'goblin', 5, 0);
    g.useItem(give(g, 's_eye').id);
    g.throwItem(give(g, 'p_pitch').id, m.x, m.y);
    p.hp = 40;
    return g;
  };
  const one = mk(), json = JSON.stringify(one.toJSON()), two = new Game(reg, JSON.parse(json));
  assert.deepEqual(two.stats(), one.stats());
  for (const k of BREW_STATUSES) assert.equal(two.player.status[k], one.player.status[k], k);
  assert.equal(JSON.stringify(two.toJSON()), json);
  for (let i = 0; i < 20; i++) { one.wait(); two.wait(); }
  assert.equal(JSON.stringify(two.toJSON()), JSON.stringify(one.toJSON()), '20 turns on, the same');
});

test('the bot: drops known bad ones, throws the foul ones, zaps gall and reads the kiln-mark', () => {
  for (const id of BREW_JUNK) assert.ok(reg.item[id], id);
  {
    const g = run('bot-junk'); const bot = new Bot(g);
    const t = known(g, 's_toll');
    bot.step();
    assert.ok(!g.player.inv.includes(t), 'dropped the known scroll of tolling');
  }
  {
    const g = run('bot-km'); const bot = new Bot(g);
    const w = give(g, 'shortsword'); g.player.equip.weapon = w.id;
    known(g, 's_kilnmark');
    for (let i = 0; i < 4 && !w.affix; i++) bot.step();
    assert.equal(g.affixDef(w)?.tone, 'good', 'read the kiln-mark');
  }
  {
    const g = run('bot-gall'); const bot = new Bot(g);
    known(g, 'w_gall', { charges: 3 });
    const m = at(g, 'ogre', 4, 0);
    let z = false;
    for (let i = 0; i < 3 && !z; i++) { bot.step(); z = !!bot.notes.brew_w_gall; }
    assert.ok(z && m.status.poison > 0, 'zapped gall at the ogre');
  }
  {
    const g = run('bot-pitch'); const bot = new Bot(g);
    known(g, 'p_pitch');
    const m = at(g, 'ogre', 4, 0);
    let thrown = false;
    for (let i = 0; i < 4 && !thrown; i++) { bot.step(); thrown = !!m.status.slow; }
    assert.ok(thrown, 'threw the pitch at the ogre');
  }
  assert.ok(INV_MAX > 0);
});

test('sounds: every new effect is heard and drawn', () => {
  const render = root('src/render.js');
  for (const t of ['mend', 'bronze', 'gall', 'quench', 'forget', 'mark', 'lull', 'know', 'temper', 'dread', 'quicken']) {
    assert.ok(FX_SOUNDS[t] && SOUNDS[FX_SOUNDS[t]], `${t} has a sound`);
    assert.ok(render.includes(`case '${t}'`), `${t} is drawn`);
  }
  // Reused: each effect pushes an fx whose sound already exists.
  for (const t of ['spill', 'smoke', 'brand', 'radiance', 'blink', 'hook', 'drink', 'drain', 'toll', 'curse', 'flash', 'spot']) assert.ok(SOUNDS[FX_SOUNDS[t]], t);
  const g = still(run('snd'));
  const m = at(g, 'goblin', 3, 0);
  g.fx = [];
  g.zapWand(known(g, 'w_fright', { charges: 2 }).id, m.x, m.y);
  assert.ok(g.fx.some((e) => e.t === 'dread'));
});

test('teaching: the brews hint, Help, What\'s new, Lore, MODDING, CHANGELOG and the roadmap', () => {
  const h = HINTS.find((x) => x.id === 'brews');
  const g = run('teach');
  assert.equal(!!h.when(g, { t: 'tick' }), false);
  give(g, 'p_gall');
  assert.equal(!!h.when(g, { t: 'tick' }), false, 'not while it is unknown');
  g.identify('p_gall');
  assert.equal(!!h.when(g, { t: 'tick' }), true);
  const fight = tabText(HELP_TABS.find((t) => t.id === 'fighting'), {});
  assert.match(fight, /pitch and gall are for throwing/);
  assert.match(WHATS_NEW.find((b) => b.id === 'dial').text, /new potions, scrolls and wands/);
  assert.match(WHATS_NEW_ID, /^(variety|longgame|chapel|knowledge|access|sweep|round)-/);
  for (const id of ['forgot', 'swapped']) assert.ok(g.loreLiveList().some((e) => e.id === id), `Lore ${id} is live`);
  const s = still(run('lore-swap'));
  const m = at(s, 'goblin', 3, 0);
  s.zapWand(known(s, 'w_swap', { charges: 2 }).id, m.x, m.y);
  s.useItem(give(s, 'p_canal').id);
  assert.ok(s.s.loreFound?.swapped != null && s.s.loreFound?.forgot != null, 'both found by doing');
  assert.match(root('MODDING.md'), /### Brews, scrolls and wands/);
  assert.match(root('CHANGELOG.md'), /New potions, scrolls and wands/);
  assert.match(root('roadmap.md'), /Item 6: potions, scrolls and wands/);
  // The UI chips for the new statuses.
  for (const k of BREW_STATUSES) assert.ok(BREW_TEXT.chips[k], k);
  assert.match(root('src/ui.js'), /BREW_TEXT\.chips/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
