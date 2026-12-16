#!/usr/bin/env node
// Tests for arms with a gift (the variety sweep, item 4): the new weapons and
// armour (src/data/items.js), their fields (src/arms.js, src/data/arms.js), the
// new affixes (src/data/affixes.js), shooting the hand latch and glass-tipped
// arrows, finding and buying them, save and load, the bot, the sounds and the
// teaching.
// Run with: node tools/test-arms.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { ARMS, ARMS_TEXT, ARMS_FIELDS } from '../src/data/arms.js';
import { AFFIXES, FIELD_WORDS } from '../src/data/affixes.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { AMBUSH_MULT } from '../src/lantern.js';
import { FIRE } from '../src/data/surfaces.js';
import { makeRegistry, Bot } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

export const NEW_WEAPONS = ['brand', 'wickknife', 'pole', 'gaff', 'thurible', 'gloamsteel', 'icepick', 'dawnedge', 'kilnblade', 'bellmaul', 'latchling', 'spirebow'];
export const NEW_ARMOUR = ['lampcoat', 'inkcloak', 'kilnapron', 'barbed', 'bellmail', 'mossback', 'glasscale', 'wardiron'];
export const NEW_AFFIXES = ['searing', 'rimed', 'dawnforged', 'thorned', 'kilnfired', 'wild', 'smouldering', 'heavy', 'rusted', 'snagging'];

// A run on depth 3 with nothing about, and the player hard to kill.
function run(seed = 'arms', build) {
  const g = new Game(reg).newRun(seed, build);
  g.enterLevel(3);
  g.s.monsters = []; g.s.wanderers = 1e9;
  g.player.hp = g.player.maxHp = 500;
  g.afterMove();
  return g;
}
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.player.inv.push(it); return it; };
const wear = (g, type, extra = {}) => { const it = give(g, type, extra); const slot = g.idef(it).kind; g.player.equip[slot] = it.id; return it; };
// A monster beside the player (east, or the first free spot round it).
function foe(g, type = 'goblin') {
  const p = g.player;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    if (g.isFree(p.x + dx, p.y + dy, { type })) { const m = g.spawn(type, p.x + dx, p.y + dy, { hunting: true }); g.afterMove(); return m; }
  }
  throw new Error('no room for a foe');
}
const logHas = (g, re) => g.s.log.some((l) => re.test(l.text));
// How often `fn(m)` is true after armsStrike on a fresh, healthy m, over n tries.
function rate(g, m, n, fn, reset = () => {}) {
  let k = 0;
  for (let i = 0; i < n; i++) { m.hp = m.maxHp = 999; m.status = {}; reset(m); g.armsStrike(m); if (fn(m)) k++; }
  return k / n;
}

test('every new weapon and armour loads, is described, and can be found below and bought at the Banked Forge', () => {
  const smith = reg.shops.find((s) => s.id === 'smith');
  for (const id of [...NEW_WEAPONS, ...NEW_ARMOUR, 'glass_arrows']) {
    const d = reg.item[id];
    assert.ok(d, `${id} is registered`);
    assert.ok(d.desc && d.desc.length > 40, `${id} explains itself`);
    assert.ok(d.freq > 0 && d.depth[0] >= 1 && d.depth[0] <= d.depth[1] && d.depth[1] <= 15, `${id} is found at depths ${d.depth}`);
    assert.ok(d.value > 0, `${id} has a worth`);
    if (d.kind !== 'ammo') assert.ok(smith.sells(d) && d.depth[0] <= 14, `${id} is on the Forge's shelves once you have been deep enough`);
  }
  assert.equal(NEW_WEAPONS.length, 12);
  assert.equal(NEW_ARMOUR.length, 8);
  // Found as loot: each one turns up at its depth.
  const g = run('arms-loot');
  for (const id of [...NEW_WEAPONS, ...NEW_ARMOUR, 'glass_arrows']) {
    const d = reg.item[id], depth = d.depth[0];
    let found = false;
    for (let i = 0; i < 6000 && !found; i++) found = g.rollLoot(depth)?.type === id;
    assert.ok(found, `${id} rolls as loot at depth ${depth}`);
  }
  // Found below, it comes untried like any other gear; shop goods never do.
  const ex = g.rollItemExtras(reg.item.kilnblade, 8);
  assert.equal(ex.veiled, true);
  assert.ok(!g.shopExtras(reg.item.kilnblade, 8).veiled);
});

test('the new affixes: good, trade and bad, every field worded the right way', () => {
  for (const id of NEW_AFFIXES) {
    const a = reg.affix[id];
    assert.ok(a, id);
    for (const k of Object.keys(a).filter((k) => !['id', 'name', 'kinds', 'tone', 'freq', 'value'].includes(k))) assert.ok(FIELD_WORDS[k], `${id}.${k}`);
  }
  assert.equal(AFFIXES.length, 26);
  const tones = (t) => NEW_AFFIXES.filter((id) => reg.affix[id].tone === t).length;
  assert.deepEqual([tones('good'), tones('trade'), tones('bad')], [5, 3, 2]);
  for (const k of ARMS_FIELDS) assert.ok(FIELD_WORDS[k], `${k} has words`);
  const g = run('arms-words');
  const sword = give(g, 'shortsword', { affix: 'smouldering' });
  assert.match(g.gearNotes(sword), /Smouldering: 25% of blows set the foe alight\. Downside: 15% more oil burnt\./);
  assert.match(g.gearNotes(give(g, 'leather', { affix: 'kilnfired' })), /Kiln-fired: fire hurts 30% less\./);
  assert.match(g.gearNotes(give(g, 'chain', { affix: 'snagging' })), /Downsides: -6 accuracy, -3 dodge\./);
  // An affix's gift works like an item's: a searing sword burns.
  const s2 = wear(g, 'shortsword', { affix: 'searing' });
  assert.equal(g.equipped('weapon'), s2);
  const r = rate(g, foe(g), 400, (m) => !!m.status.burning);
  assert.ok(r > 0.08 && r < 0.24, `searing burns about 15% (${r})`);
});

test('burn: a tallow brand sets about a quarter alight, a kiln-blade a third; the log says so and it is heard', () => {
  const g = run('arms-burn');
  wear(g, 'brand');
  const m = foe(g);
  const r = rate(g, m, 400, (x) => x.status.burning === FIRE.burning);
  assert.ok(r > 0.17 && r < 0.33, `brand ${r}`);
  assert.ok(logHas(g, /catches fire\./));
  assert.ok(g.fx.some((e) => e.t === 'brand'));
  wear(g, 'kilnblade');
  const r2 = rate(g, m, 400, (x) => !!x.status.burning);
  assert.ok(r2 > 0.27 && r2 < 0.44, `kiln-blade ${r2}`);
  // A blow that lands through attack() does it too (the 'hit' event).
  g.hitChance = () => 1;
  let lit = 0;
  for (let i = 0; i < 60; i++) { m.hp = m.maxHp = 999; m.status = {}; g.attack(g.player, m); if (m.status.burning) lit++; }
  assert.ok(lit > 5, `burns through a real blow (${lit} of 60)`);
});

test('chill: a rime pick bites with cold and slows; a boss takes the cold but keeps its pace', () => {
  const g = run('arms-chill');
  wear(g, 'icepick');
  const m = foe(g);
  const r = rate(g, m, 400, (x) => !!x.status.slow);
  assert.ok(r > 0.17 && r < 0.33, `rime pick ${r}`);
  assert.ok(logHas(g, /Frost bites into/));
  assert.ok(g.fx.some((e) => e.t === 'rime'));
  m.hp = m.maxHp = 999; m.status = {};
  g.rng.chance = () => true;
  g.armsStrike(m);
  assert.ok(m.hp < 999 && m.hp >= 999 - 3, 'ARMS.chill damage');
  assert.equal(m.status.slow, ARMS.chillSlow);
  const boss = g.spawn('warden', m.x, m.y + 1);
  if (boss) { boss.hp = 999; g.armsStrike(boss); assert.ok(!boss.status.slow, 'the boss is not slowed'); assert.ok(boss.hp < 999, 'but it feels the cold'); }
});

test('dazzle: a thurible dazzles what it hits by the Flash rules; the blind shrug it off', () => {
  const g = run('arms-dazzle');
  wear(g, 'thurible');
  const m = foe(g);
  const r = rate(g, m, 400, (x) => !!x.status.dazzled);
  assert.ok(r > 0.17 && r < 0.33, `thurible ${r}`);
  assert.ok(logHas(g, /reels, dazzled/));
  assert.ok(g.fx.some((e) => e.t === 'glint'));
  g.rng.chance = () => true;
  const hound = foe(g, 'hound');
  assert.equal(g.mdef(hound).photic, 'blind');
  hound.hp = 999; g.armsStrike(hound);
  assert.ok(!hound.status.dazzled, 'a blind hound is not dazzled');
});

test('dawnBane: a dawnlight sabre sears shy and shadow things, and nothing else', () => {
  const g = run('arms-bane');
  wear(g, 'dawnedge');
  const goblin = foe(g);
  goblin.hp = 999; g.armsStrike(goblin);
  assert.equal(goblin.hp, 999, 'a goblin is not shadow');
  const shade = foe(g, 'shade');
  assert.ok(g.flashBurns(g.mdef(shade)));
  shade.hp = 999; shade.maxHp = 999; g.armsStrike(shade);
  assert.ok(shade.hp <= 999 - 2 && shade.hp >= 999 - 12, `2d6 light (${999 - shade.hp})`);
  assert.ok(logHas(g, /The light in your blade sears/));
  // The dawn-forged affix adds its 1d6 on top.
  g.equipped('weapon').affix = 'dawnforged';
  shade.hp = 999; g.armsStrike(shade);
  assert.ok(999 - shade.hp >= 3, 'two banes, two rolls');
});

test('oilDrink: a wick-knife kill feeds the lantern, never past full', () => {
  const g = run('arms-drink'), p = g.player;
  wear(g, 'wickknife');
  const m = foe(g);
  p.oil = 100;
  m.hp = 0; g.armsStrike(m);
  assert.equal(p.oil, 112);
  assert.ok(logHas(g, /drinks the last warmth from it: \+12 oil/));
  assert.ok(g.fx.some((e) => e.t === 'drink'));
  p.oil = p.maxOil - 5; g.armsStrike(m);
  assert.equal(p.oil, p.maxOil, 'only up to full');
  const before = g.s.log.length; p.oil = p.maxOil; g.armsStrike(m);
  assert.equal(g.s.log.length, before, 'nothing to say when full');
  // A real killing blow does it.
  const m2 = foe(g); m2.hp = 1; p.oil = 100;
  g.hitChance = () => 1;
  g.attack(p, m2);
  assert.ok(m2.hp <= 0 && p.oil === 112, 'the killing blow fed the lantern');
});

test('ambush: a gloamsteel dirk strikes three times as hard from the dark', () => {
  const g = run('arms-ambush'), p = g.player;
  g.hitChance = () => 1;
  g.ambushes = () => true;
  g.rng.chance = (x) => x >= 1;
  g.rng.roll = () => 4;
  const hit = (type) => {
    wear(g, type);
    const m = foe(g); m.hp = m.maxHp = 999;
    g.mdef = ((orig) => (a) => (a === m ? { ...orig.call(g, a), armour: 0 } : orig.call(g, a)))(Object.getPrototypeOf(g).mdef);
    g.attack(p, m);
    const dealt = 999 - m.hp;
    m.hp = 0; g.s.monsters = g.s.monsters.filter((x) => x !== m);
    return dealt;
  };
  const bonus = g.stats().dmgBonus;
  const dirk = hit('gloamsteel');
  assert.equal(g.wornSum('ambush'), 1);
  assert.equal(dirk, (4 + g.stats().dmgBonus) * (AMBUSH_MULT + 1));
  const dagger = hit('dagger');
  assert.equal(dagger, (4 + g.stats().dmgBonus) * AMBUSH_MULT);
  assert.ok(bonus >= 0);
});

test('thorns: a barbed jerkin bites what hits you hand to hand, and only hand to hand', () => {
  const g = run('arms-thorns'), p = g.player;
  wear(g, 'barbed');
  const m = foe(g); m.hp = m.maxHp = 999;
  let n = 0;
  for (let i = 0; i < 50; i++) { const hp = m.hp; g.armsHit(m, p, 3); n += hp - m.hp; }
  assert.ok(n >= 50 && n <= 200, `1-4 a time (${n} over 50)`);
  assert.ok(logHas(g, /tears itself on your barbs/));
  assert.ok(g.fx.some((e) => e.t === 'barb'));
  const hp = m.hp; g.armsHit(m, p, 0);
  assert.equal(m.hp, hp, 'a blow that did nothing is not answered');
  m.x += 3; const hp2 = m.hp; g.armsHit(m, p, 3);
  assert.equal(m.hp, hp2, 'not at a distance');
  // A thorned affix adds 2 more.
  g.equipped('armour').affix = 'thorned';
  assert.equal(g.wornSum('thorns'), 6);
});

test('resist: a kiln apron halves fire and flames; with Cinderkin blood the two combine, at most 75%', () => {
  const g = run('arms-resist'), p = g.player;
  assert.equal(g.resistOf('fire'), 0);
  wear(g, 'kilnapron');
  assert.equal(g.resistOf('fire'), 0.5);
  assert.equal(g.resistOf('burning'), 0.5);
  assert.equal(g.resistOf('cold'), 0);
  const hp = p.hp; g.damage(p, 10, 'fire', null);
  assert.equal(hp - p.hp, 5);
  const hp2 = p.hp; g.damage(p, 10, 'melee', null);
  assert.equal(hp2 - p.hp, 10);
  const c = run('arms-resist-2', { calling: 'wanderer', ancestry: 'cinderkin', name: 'T' });
  assert.equal(c.s.ancestry, 'cinderkin');
  assert.equal(c.resistOf('fire'), 0.5);
  wear(c, 'kilnapron');
  assert.equal(c.resistOf('fire'), ARMS.resistCap, '1 - 0.5 x 0.5 = 0.75, the cap');
  c.equipped('armour').affix = 'kilnfired';
  assert.equal(c.resistOf('fire'), ARMS.resistCap, 'never past the cap');
});

test('trade-offs: each downside shows in stats and in the item notes', () => {
  const g = run('arms-trade');
  wear(g, 'dagger'); wear(g, 'leather');
  const base = g.stats(), light0 = g.gearLight();
  wear(g, 'gloamsteel'); assert.equal(g.gearLight(), light0 - 1, 'the dirk drinks a tile of light');
  wear(g, 'kilnblade'); assert.ok(Math.abs(g.stats().oilSave - (base.oilSave - 0.2)) < 1e-9);
  wear(g, 'pole'); assert.equal(g.stats().dodge, base.dodge + 6, 'the pole keeps things off');
  wear(g, 'spirebow'); assert.equal(g.stats().dodge, base.dodge - 5, 'braced to draw');
  wear(g, 'brand'); assert.equal(g.stats().noticeAdj, 1);
  wear(g, 'bellmaul'); assert.equal(g.stats().noticeAdj, 2);
  wear(g, 'dagger');
  wear(g, 'inkcloak'); assert.equal(g.gearLight(), light0 - 1); assert.ok(g.stats().stealth > base.stealth);
  wear(g, 'lampcoat'); assert.equal(g.gearLight(), light0 + 1);
  wear(g, 'bellmail'); assert.equal(g.stats().noticeAdj, 2); assert.ok(g.stats().stealth < base.stealth);
  wear(g, 'mossback'); assert.ok(Math.abs(g.stats().regen - base.regen * 1.25) < 1e-9);
  wear(g, 'glasscale'); assert.equal(g.stats().deflect, 0.2);
  wear(g, 'wardiron'); assert.equal(g.stats().ac, 8); assert.equal(g.stats().noticeAdj, 1);
  for (const id of ['gloamsteel', 'kilnblade', 'spirebow', 'brand', 'bellmaul', 'inkcloak', 'bellmail', 'wardiron']) assert.match(g.gearNotes(g.makeItem(id)), /Downside/, `${id} lists its downside`);
  for (const id of ['wickknife', 'icepick', 'dawnedge', 'kilnapron', 'barbed', 'mossback']) assert.equal(g.gearNotes(g.makeItem(id)), '', `${id} has no downside`);
});

test('the hand latch shoots bolts without winding; glass-tipped arrows dazzle; the canal gaff hooks', () => {
  const g = run('arms-shoot'), p = g.player;
  wear(g, 'latchling');
  give(g, 'bolts', { qty: 5 });
  const m = foe(g); m.hp = m.maxHp = 999;
  const e = p.energy;
  assert.ok(g.fireAt(m.x, m.y));
  assert.ok(p.energy >= e - 100, 'no extra winding time');
  assert.equal(g.shotRange(), 6);
  wear(g, 'spirebow');
  give(g, 'glass_arrows', { qty: 6 });
  g.rng.chance = () => true;
  m.status = {};
  assert.ok(g.fireAt(m.x, m.y));
  assert.ok(m.status.dazzled, 'dazzled by the burst');
  assert.ok(logHas(g, /The lampglass bursts/));
  assert.equal(g.shotRange(), 12);
  wear(g, 'gaff');
  assert.equal(g.weaponArt().kind, 'hook');
  wear(g, 'pole');
  assert.equal(g.weaponArt().kind, 'shove');
  wear(g, 'bellmaul');
  assert.equal(g.weaponArt().chance, 0.5);
});

test('save and load: gifted arms and affixes come back, and play goes on the same', () => {
  const mk = () => {
    const g = run('arms-save');
    g.toggleEquip(give(g, 'kilnapron', { affix: 'thorned' }).id);
    g.toggleEquip(give(g, 'kilnblade', { affix: 'wild', ench: 1 }).id);
    give(g, 'glass_arrows', { qty: 5 });
    foe(g);
    return g;
  };
  const one = mk(), json = JSON.stringify(one.toJSON()), two = new Game(reg, JSON.parse(json));
  assert.deepEqual(two.stats(), one.stats());
  assert.equal(two.resistOf('fire'), 0.5);
  assert.equal(JSON.stringify(two.toJSON()), json);
  for (let i = 0; i < 20; i++) { one.wait(); two.wait(); }
  assert.equal(JSON.stringify(two.toJSON()), JSON.stringify(one.toJSON()), 'and the same 20 turns on');
});

test('the bot: scores the gifts and the downsides, wears the better piece, never a launcher', () => {
  const g = run('arms-bot');
  const bot = new Bot(g);
  const ws = (type, ex = {}) => bot.wScore(g.makeItem(type, ex)), as = (type, ex = {}) => bot.aScore(g.makeItem(type, ex));
  assert.ok(ws('brand') > ws('shortsword'), 'a burning club beats a plain short sword');
  assert.ok(ws('kilnblade') > ws('axe'), 'the kiln-blade beats the war axe');
  assert.ok(ws('icepick') > ws('mace') - 0.5);
  assert.ok(ws('shortsword', { affix: 'searing' }) > ws('shortsword'));
  assert.ok(ws('shortsword', { affix: 'rusted' }) < ws('shortsword'));
  assert.ok(bot.affixScore(reg.item.gloamsteel, true, true) < 0, 'the dirk pays for its light more than the bot ambushes');
  assert.ok(ws('latchling') < ws('dagger') && ws('spirebow') < ws('dagger'), 'launchers never beat a blade in the bot hand');
  assert.ok(as('kilnapron') > as('studded'));
  assert.ok(as('barbed') > as('studded'));
  assert.ok(as('mossback') > as('chain'));
  assert.ok(as('leather', { affix: 'snagging' }) < as('leather'));
  // It puts the best on.
  give(g, 'kilnblade');
  give(g, 'kilnapron');
  for (let i = 0; i < 4; i++) bot.housekeeping();
  assert.equal(g.equipped('weapon').type, 'kilnblade');
  assert.equal(g.equipped('armour').type, 'kilnapron');
});

test('sounds: every new effect is heard, the new kinds have recipes of their own', () => {
  for (const t of ['brand', 'rime', 'drink', 'glint', 'barb']) assert.ok(SOUNDS[FX_SOUNDS[t]], `${t} is heard`);
  assert.equal(FX_SOUNDS.brand, 'ignite', 'a blade setting a foe alight sounds like oil catching');
  assert.equal(FX_SOUNDS.rime, 'freeze');
  assert.equal(FX_SOUNDS.drink, 'kilnOil');
  assert.ok(SOUNDS.glint && SOUNDS.barb, 'light off a blade and barbs biting are new sounds');
  const render = root('src/render.js');
  for (const t of ['brand', 'rime', 'glint', 'barb', 'drink']) assert.ok(render.includes(`case '${t}'`), `${t} is drawn`);
  assert.equal(typeof ARMS_TEXT.burn('X'), 'string');
});

test('lasting light never holds on umbral ground, so a night cache cannot seal you in (sim-296)', () => {
  let done = false;
  for (let k = 0; k < 40 && !done; k++) {
    const g = new Game(reg).newRun(`arms-umbral-${k}`);
    for (let d = 4; d <= 12 && !done; d++) {
      g.enterLevel(d);
      const lv = g.level, list = g.umbralList();
      if (!list.length) continue;
      const i = list[0], x = i % lv.w, y = (i / lv.w) | 0;
      g.lightArea(x, y, 3);
      g.lightDirty();
      // Not found, it only looks lit (magic-2): the umbral rules see it dark, and it holds.
      assert.equal(g.umbralLitAt(x, y, null), false, 'the umbral tile holds');
      assert.equal(lv.lit[i], g.hollowKnown(i) ? 0 : 1);
      g.knowHollow(i);
      assert.equal(lv.lit[i], 0, 'found, the umbral tile is dark');
      assert.ok(lv.lit.some((v, j) => v && Math.abs((j % lv.w) - x) <= 3 && Math.abs(((j / lv.w) | 0) - y) <= 3), 'the ground round it is lit');
      done = true;
    }
  }
  assert.ok(done, 'found a level with umbral ground');
});

test('teaching: the arms hint, Help, What\'s new, MODDING, CHANGELOG and the roadmap', () => {
  const h = HINTS.find((x) => x.id === 'arms');
  assert.ok(h);
  const g = run('arms-hint');
  assert.equal(!!h.when(g, { t: 'tick' }), false);
  give(g, 'icepick');
  assert.equal(!!h.when(g, { t: 'tick' }), true);
  const fight = tabText(HELP_TABS.find((t) => t.id === 'fighting'), {});
  assert.match(fight, /burn, chill or dazzle/);
  assert.match(WHATS_NEW.find((b) => b.id === 'arts').text, /set foes alight, bite with frost or dazzle/);
  assert.match(WHATS_NEW_ID, /^(variety|longgame|chapel|knowledge|access|sweep|round)-/); // later sweep pieces bump it
  const mod = root('MODDING.md');
  for (const w of ['Arms with a gift', 'oilDrink', 'dawnBane', 'thorns', 'resist', 'resistOf', 'wornSum']) assert.ok(mod.includes(w), `MODDING mentions ${w}`);
  assert.match(root('CHANGELOG.md'), /Arms with a gift/);
  assert.match(root('roadmap.md'), /Item 4: arms with a gift/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
