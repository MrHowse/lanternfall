#!/usr/bin/env node
// Tests for rings, charms and lenses with a stranger gift (the variety sweep,
// item 5): the data (src/data/charms.js, src/data/lenses.js), the hooks
// (src/charms.js), finding and buying them, curses, save and load, the bot, the
// sounds and the teaching.
// Run with: node tools/test-charms.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { JEWELS, CHARMS, CHARMS_TEXT, CHARM_FLAGS, NEW_RINGS, NEW_CHARMS } from '../src/data/charms.js';
import { LENSES, LENS_FLOOR, lensFacts } from '../src/data/lenses.js';
import { FIELD_WORDS } from '../src/data/affixes.js';
import { FLASH, LANCE } from '../src/data/lanternarts.js';
import { FIRE } from '../src/data/surfaces.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { makeRegistry, Bot, CHARM_PRIORITY, LENS_PRIORITY } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const NEW_LENSES = ['lens_lighthouse', 'lens_bullseye', 'lens_fisheye', 'lens_smoked', 'lens_burning', 'lens_cinder'];

// A run on depth 3 with nothing about.
function run(seed = 'charms', build) {
  const g = new Game(reg).newRun(seed, build);
  g.enterLevel(3);
  g.s.monsters = []; g.s.wanderers = 1e9;
  g.player.hp = g.player.maxHp = 60;
  g.afterMove();
  return g;
}
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.player.inv.push(it); return it; };
// Put it on directly (no turn), in the first free slot of its kind.
const wear = (g, type, extra = {}) => {
  const it = give(g, type, extra), kind = g.idef(it).kind;
  const slot = kind === 'ring' ? (g.player.equip.ring1 ? 'ring2' : 'ring1') : kind;
  g.player.equip[slot] = it.id;
  return it;
};
function foe(g, type = 'goblin') {
  const p = g.player;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    if (g.isFree(p.x + dx, p.y + dy, { type })) { const m = g.spawn(type, p.x + dx, p.y + dy, { hunting: true }); g.afterMove(); return m; }
  }
  throw new Error('no room for a foe');
}
const logHas = (g, re) => g.s.log.some((l) => re.test(l.text));

test('ten rings, eight charms and six lenses: each loads, explains itself, and can be found or bought', () => {
  assert.equal(NEW_RINGS.length, 10);
  assert.equal(NEW_CHARMS.length, 8);
  assert.deepEqual(LENSES.slice(3).map((d) => d.id), NEW_LENSES);
  const smith = reg.shops.find((s) => s.id === 'smith');
  const g = run('charms-loot');
  for (const d0 of JEWELS) {
    const d = reg.item[d0.id];
    assert.ok(d, `${d0.id} is registered`);
    assert.equal(d.kind, NEW_RINGS.includes(d.id) ? 'ring' : 'charm');
    assert.ok(d.desc && d.desc.length > 40, `${d.id} explains itself`);
    assert.ok(d.freq > 0 && d.depth[0] >= 1 && d.depth[0] <= d.depth[1] && d.depth[1] <= 15, `${d.id} is found at depths ${d.depth}`);
    assert.ok(d.value > 0, `${d.id} has a worth`);
    assert.equal(!!smith.sells(d), !d.clings, `${d.id}: the Forge sells it unless it clings`);
    let found = false;
    for (let i = 0; i < 8000 && !found; i++) found = g.rollLoot(d.depth[0])?.type === d.id;
    assert.ok(found, `${d.id} rolls as loot at depth ${d.depth[0]}`);
  }
  const shelf = g.shopStock('alchemist').map((it) => it.type);
  for (const id of NEW_LENSES) {
    const d = reg.item[id];
    assert.ok(d && d.kind === 'lens' && d.shop === 'alchemist' && d.freq === 0, id);
    assert.ok(d.desc.length > 40 && lensFacts(d).length > 5, `${id} explains itself`);
    assert.ok(shelf.includes(id), `${id} is on Pellam's shelf`);
  }
  // Every flag a hook acts on is on exactly one charm.
  for (const k of CHARM_FLAGS) assert.equal(JEWELS.filter((d) => d[k]).length, 1, k);
});

test('the new worn fields have words, and every downside shows in the notes', () => {
  assert.ok(FIELD_WORDS.crit && FIELD_WORDS.fireTurns);
  for (const d of JEWELS) {
    for (const k of Object.keys(d)) {
      if (['id', 'kind', 'value', 'name', 'glyph', 'colour', 'depth', 'freq', 'desc', 'label', 'clings', 'poisonImmune', ...CHARM_FLAGS].includes(k)) continue;
      assert.ok(FIELD_WORDS[k], `${d.id}.${k} has words`);
    }
  }
  const g = run('charms-words');
  assert.match(g.gearNotes(give(g, 'ring_hunger')), /Downside: heal 40% slower\./);
  assert.match(g.gearNotes(give(g, 'token_gloam')), /light 2 shorter/);
  assert.match(g.gearNotes(give(g, 'token_farthing')), /sleepers wake more/);
  assert.match(g.gearNotes(give(g, 'ring_glint')), /noticed from 1 further while lit/);
  assert.match(g.gearNotes(give(g, 'ring_felt')), /-1 damage/);
  assert.match(g.gearNotes(give(g, 'lens_smoked')), /light 1 shorter/);
  assert.match(FIELD_WORDS.crit(0.1)[1], /\+10% critical hits/);
});

test('plain-field rings and charms: accuracy, damage, healing, crits, stealth, notice, fire, poison', () => {
  const g = run('charms-stats');
  const base = g.stats();
  wear(g, 'ring_sight');
  assert.equal(g.stats().acc, base.acc + 12);
  wear(g, 'ring_hunger');
  assert.equal(g.stats().dmgBonus, base.dmgBonus + 3);
  assert.ok(Math.abs(g.stats().regen - base.regen * 0.6) < 1e-9, 'heals 40% slower');
  g.player.equip.ring1 = g.player.equip.ring2 = null;
  wear(g, 'ring_felt');
  assert.ok(g.stats().stealth > base.stealth && g.stats().noticeAdj === -1 && g.stats().dmgBonus === base.dmgBonus - 1);
  g.player.equip.ring1 = null;
  wear(g, 'token_farthing');
  assert.ok(Math.abs(g.stats().crit - (base.crit + 0.1)) < 1e-9, 'a farthing: 10% more crits');
  assert.ok(g.stats().stealth < base.stealth, 'and it jingles');
  g.player.equip.charm = null;
  wear(g, 'ring_ember');
  assert.ok(Math.abs(g.resistOf('fire') - 0.4) < 1e-9 && Math.abs(g.resistOf('burning') - 0.4) < 1e-9);
  wear(g, 'ring_verdigris');
  assert.equal(g.stats().poisonImmune, true);
  assert.equal(g.addStatus(g.player, 'poison', 5), false, 'poison cannot take hold');
  g.player.equip.ring1 = g.player.equip.ring2 = null;
  const gl0 = g.gearLight();
  wear(g, 'token_gloam');
  const st = g.stats();
  assert.equal(st.stealth, base.stealth + 1);
  assert.equal(g.wornSum('ambush'), 1, 'triple damage from the dark');
  assert.equal(g.gearLight(), gl0 - 2, 'the lantern shines 2 tiles shorter');
});

test('gift rings: briar bites back, rime chills, glint dazzles, the wickdrinker drinks', () => {
  const g = run('charms-gifts');
  wear(g, 'ring_briar');
  wear(g, 'ring_rime');
  assert.equal(g.wornSum('thorns'), 3);
  const m = foe(g);
  let slowed = 0;
  for (let i = 0; i < 400; i++) { m.hp = m.maxHp = 999; m.status = {}; g.armsStrike(m); if (m.status.slow) slowed++; }
  assert.ok(slowed > 30 && slowed < 95, `rime ring chills about 15% (${slowed} of 400)`);
  g.player.equip.ring1 = g.player.equip.ring2 = null;
  wear(g, 'ring_glint');
  let dazed = 0;
  for (let i = 0; i < 400; i++) { m.hp = m.maxHp = 999; m.status = {}; g.armsStrike(m); if (m.status.dazzled) dazed++; }
  assert.ok(dazed > 20 && dazed < 80, `glint ring dazzles about 12% (${dazed} of 400)`);
  g.player.equip.ring1 = null;
  wear(g, 'ring_drinker');
  g.player.oil = 100;
  m.hp = 0; g.armsStrike(m);
  assert.equal(g.player.oil, 108, 'a kill runs 8 oil back');
});

test('the ferryman\'s token turns one killing blow back, then is gone; the next one kills', () => {
  const g = run('charms-ferry');
  const p = g.player, it = wear(g, 'token_ferry');
  p.status.burning = 4; p.status.poison = 3;
  const m = foe(g);
  g.damage(p, 999, 'melee', m);
  assert.equal(g.s.over, false, 'still alive');
  assert.equal(p.hp, Math.ceil(p.maxHp * CHARMS.ferryHeal));
  assert.ok(!p.status.burning && !p.status.poison, 'flames and poison washed off');
  assert.equal(g.equipped('charm'), null);
  assert.ok(!p.inv.includes(it), 'the coin crumbled');
  assert.ok(logHas(g, /ferryman will not take your fare/));
  assert.ok(g.fx.some((e) => e.t === 'ferry'));
  assert.equal(g.discover('ferried'), false, 'the Lore entry was found already');
  g.damage(p, 999, 'melee', m);
  assert.equal(g.s.over, true, 'only once');
  // A blow that does not kill leaves it be.
  const g2 = run('charms-ferry-2');
  wear(g2, 'token_ferry');
  g2.damage(g2.player, 5, 'melee', foe(g2));
  assert.ok(g2.equipped('charm'), 'still worn');
});

test('the soot-cat talisman bursts into smoke when a blow leaves you low, then rests', () => {
  const g = run('charms-soot');
  const p = g.player, it = wear(g, 'talisman_soot');
  const m = foe(g);
  g.damage(p, 10, 'melee', m);
  assert.notEqual(g.surfaceAt(p.x, p.y), 'smoke', 'not low yet');
  g.damage(p, p.hp - 5, 'melee', m);
  assert.equal(g.surfaceAt(p.x, p.y), 'smoke', 'smoke where you stand');
  assert.ok(logHas(g, /soot-cat talisman bursts into smoke/));
  assert.equal(it.ready, g.s.turn + CHARMS.sootRest);
  assert.match(g.itemName(it), /sooting/);
  // Resting: another low blow does nothing.
  for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) if (g.level.surf) g.level.surf[y * g.level.w + x] = 0;
  p.hp = 30; g.damage(p, 26, 'melee', m);
  assert.notEqual(g.surfaceAt(p.x, p.y), 'smoke');
  // Poison ticking (no source) never sets it off.
  g.s.turn = it.ready; g.charmTurn();
  assert.ok(logHas(g, /thick with soot again/));
  p.hp = 10; g.damage(p, 1, 'poison', null);
  assert.notEqual(g.surfaceAt(p.x, p.y), 'smoke');
});

test('the last-light amulet relights a dry lantern once, then fills again over its rest', () => {
  const g = run('charms-last');
  const p = g.player, it = wear(g, 'amulet_lastlight');
  p.oil = 0;
  g.wait();
  assert.equal(p.oil > 0 && p.oil <= CHARMS.lastOil, true, `oil back (${p.oil})`);
  assert.ok(logHas(g, /pours itself into the dry lantern/));
  assert.ok(g.fx.some((e) => e.t === 'relight') || g.s.log.length);
  assert.match(g.itemName(it), /filling/);
  p.oil = 0;
  g.charmTurn();
  assert.equal(p.oil, 0, 'not again until it is full');
  g.s.turn = it.ready;
  g.charmTurn();
  assert.ok(logHas(g, /full again/));
  g.charmTurn();
  assert.equal(p.oil, CHARMS.lastOil, 'full again, and it pours');
  // Never in town, nor for a lantern set down.
  const g2 = run('charms-last-2');
  wear(g2, 'amulet_lastlight');
  g2.player.oil = 0; g2.s.depth = 0;
  g2.charmTurn();
  assert.equal(g2.player.oil, 0);
});

test('the lamplighter\'s amulet: oil for a lamp lit, faster healing in a lit ring', () => {
  const g = run('charms-lamp');
  const p = g.player;
  wear(g, 'amulet_lamplit');
  p.oil = 100;
  g.emit('lampLit', 3, {});
  assert.equal(p.oil, 100 + CHARMS.lampOil);
  assert.ok(logHas(g, /amulet warms as the lamp catches/));
  p.oil = p.maxOil - 10;
  g.emit('lampLit', 3, {});
  assert.equal(p.oil, p.maxOil, 'never past full');
  const r0 = g.stats().regen;
  g.lampSheltered = () => true;
  assert.ok(Math.abs(g.stats().regen - r0 * CHARMS.lampRegen) < 1e-9, 'twice as fast in the ring');
});

test('the tinderbox talisman keeps foes burning longer and takes the edge off flames on you', () => {
  const g = run('charms-tinder');
  const m = foe(g);
  g.addStatus(m, 'burning', 4);
  assert.equal(m.status.burning, 4);
  wear(g, 'talisman_tinder');
  m.status = {};
  g.addStatus(m, 'burning', 4);
  assert.equal(m.status.burning, 7);
  assert.ok(Math.abs(g.resistOf('burning') - 0.3) < 1e-9);
});

test('the drowned man\'s amulet: no oil slips away, and healing in the canal', () => {
  const g = run('charms-drowned');
  const p = g.player;
  p.inv = p.inv.filter((it) => it.type !== 'oil');
  give(g, 'oil', { qty: 3 });
  g.inCanal = () => true;
  assert.equal(g.stats().regen, 0, 'no healing in the water without it');
  g.rng.chance = () => true;
  g.swimStep();
  assert.equal(p.inv.find((it) => it.type === 'oil').qty, 2, 'a flask slips away without it');
  wear(g, 'amulet_drowned');
  g.swimStep();
  assert.equal(p.inv.find((it) => it.type === 'oil').qty, 2, 'not with it');
  assert.ok(g.stats().regen > 0, 'heals as on land');
});

test('the drowned oath ring is always cursed when found, never sold, and clings once worn', () => {
  const g = run('charms-oath');
  const d = reg.item.ring_oath;
  for (let i = 0; i < 20; i++) {
    const ex = g.rollItemExtras(d, 8);
    assert.equal(ex.cursed, true);
    assert.equal(ex.veiled, true);
    assert.equal(ex.affix, undefined, 'the curse is all of it');
  }
  const it = give(g, 'ring_oath', g.rollItemExtras(d, 8));
  g.toggleEquip(it.id);
  assert.ok(g.isStuck(it));
  assert.ok(logHas(g, /It is cursed, and it will not come off/));
  assert.equal(g.toggleEquip(it.id), false);
  const st = g.stats();
  assert.ok(st.oilSave < 0, 'it burns more oil');
  g.liftCurses();
  assert.ok(!it.cursed);
  assert.ok(g.toggleEquip(it.id) !== false);
});

test('lenses: lighthouse, bullseye and fish-eye change the light, the Lance and the Flash numbers', () => {
  const g = run('charms-lens');
  const p = g.player;
  const fit = (type) => { const it = give(g, type); p.equip.lens = it.id; g.lightDirty?.(); return it; };
  const base = g.stats(), r0 = g.flashRadius();
  const gl0 = g.gearLight();
  fit('lens_lighthouse');
  assert.equal(g.stats().noticeAdj, 2);
  assert.equal(g.gearLight(), gl0 + 2);
  fit('lens_bullseye');
  assert.equal(g.lanceCost(), LANCE.oil - 15);
  assert.equal(g.lanceMarkTurns(LANCE.mark), LANCE.mark + 8);
  fit('lens_fisheye');
  assert.equal(g.flashRadius(), r0 + 2);
  assert.equal(g.flashCost(), FLASH.oil + 15);
  // The Lance floor holds whatever a mod stacks.
  p.equip.lens = null;
  g.stats = () => ({ ...base, lanceOil: -500 });
  assert.equal(g.lanceCost(), LENS_FLOOR.lanceOil);
});

test('lenses at work: the smoked lens dazzles longer, the cinder lens scorches, the burning-glass sets alight', () => {
  const flashOnce = (type) => {
    const g = run(`charms-flash-${type || 'none'}`);
    const p = g.player;
    p.oil = 900;
    if (type) { const it = give(g, type); p.equip.lens = it.id; }
    const m = foe(g, 'goblin');
    m.hp = m.maxHp = 500;
    g.afterMove();
    g.flash();
    return { g, m };
  };
  const plain = flashOnce(null), smoked = flashOnce('lens_smoked');
  assert.ok(plain.m.status.dazzled > 0, 'a plain flash dazzles');
  assert.equal(smoked.m.status.dazzled, plain.m.status.dazzled + 2, 'two turns longer through the smoked lens');
  const cinder = flashOnce('lens_cinder');
  assert.ok(cinder.m.hp < 500 && cinder.m.hp >= 496, `scorched 1-4 (${cinder.m.hp})`);
  assert.ok(logHas(cinder.g, /cinder lens scorches/));
  assert.equal(cinder.g.player.flashAt - cinder.g.s.turn + 1 >= FLASH.cooldown + 6 - 1, true, 'the wick needs longer');
  // The burning-glass: a lance at the foe sets it alight, and oil on the line catches.
  const g = run('charms-burn');
  const p = g.player;
  p.oil = 900;
  p.equip.lens = give(g, 'lens_burning').id;
  const m = foe(g);
  m.hp = m.maxHp = 500;
  g.afterMove();
  g.addSurface(m.x, m.y, 'oil', 20);
  g.lance(m.x, m.y);
  assert.ok(m.status.burning >= FIRE.burning, 'it catches fire');
  assert.equal(g.surfaceAt(m.x, m.y), 'fire', 'the oil under it catches');
  assert.ok(logHas(g, /catches fire|catch fire/));
  assert.ok(g.fx.some((e) => e.t === 'brand'));
});

test('save and load: worn charms, a resting talisman and a fitted lens come back, and play goes on the same', () => {
  const mk = () => {
    const g = run('charms-save');
    const p = g.player;
    wear(g, 'ring_hunger'); wear(g, 'ring_briar');
    const t = wear(g, 'talisman_soot');
    p.equip.lens = give(g, 'lens_cinder').id;
    const m = foe(g);
    g.damage(p, p.hp - 5, 'melee', m);
    assert.ok(t.ready > 0);
    p.hp = 50;
    return g;
  };
  const one = mk(), json = JSON.stringify(one.toJSON()), two = new Game(reg, JSON.parse(json));
  assert.deepEqual(two.stats(), one.stats());
  assert.equal(two.equipped('charm').ready, one.equipped('charm').ready);
  assert.equal(JSON.stringify(two.toJSON()), json);
  for (let i = 0; i < 20; i++) { one.wait(); two.wait(); }
  assert.equal(JSON.stringify(two.toJSON()), JSON.stringify(one.toJSON()), 'and the same 20 turns on');
});

test('the bot: ranks every new ring and charm, wears the ferryman\'s token and two rings, shuns a clinging ring, fits a better lens', () => {
  for (const id of [...NEW_RINGS, ...NEW_CHARMS]) assert.ok(CHARM_PRIORITY.includes(id), `${id} is ranked`);
  for (const id of LENSES.map((d) => d.id)) assert.ok(LENS_PRIORITY.includes(id), `${id} is ranked`);
  const g = run('charms-bot');
  const bot = new Bot(g);
  const p = g.player;
  p.equip.charm = null; p.equip.ring1 = null; p.equip.ring2 = null;
  give(g, 'locket_cinder'); give(g, 'token_ferry');
  give(g, 'ring_sight'); give(g, 'ring_hunger');
  const oath = give(g, 'ring_oath', { veiled: true, cursed: true });
  for (let i = 0; i < 8; i++) bot.housekeeping();
  assert.equal(g.equipped('charm').type, 'token_ferry');
  const rings = g.wornOf('ring').map((it) => it.type).sort();
  assert.deepEqual(rings, ['ring_hunger', 'ring_sight']);
  assert.ok(!g.isEquipped(oath), 'never puts on a ring that clings');
  // Lenses: a carried lens ranked above the worn one goes on; --no-lens leaves it.
  give(g, 'lens_cinder');
  for (let i = 0; i < 4; i++) bot.housekeeping();
  assert.equal(g.equipped('lens')?.type, 'lens_cinder');
  give(g, 'lens_verdant');
  for (let i = 0; i < 4; i++) bot.housekeeping();
  assert.equal(g.equipped('lens')?.type, 'lens_verdant');
  const g2 = run('charms-bot-2'), b2 = new Bot(g2, { noLens: true });
  give(g2, 'lens_verdant');
  for (let i = 0; i < 4; i++) b2.housekeeping();
  assert.equal(g2.equipped('lens'), null);
});

test('sounds: a charm on and off, the ferry, and every other new effect is heard and drawn', () => {
  for (const t of ['charm', 'ferry', 'relight', 'smoke', 'ignite', 'brand', 'drink']) assert.ok(SOUNDS[FX_SOUNDS[t]], `${t} is heard`);
  assert.ok(SOUNDS.charm && SOUNDS.ferry, 'charm and ferry have recipes of their own');
  assert.equal(FX_SOUNDS.relight, 'kindle', 'a lantern relit sounds like a lantern catching');
  const render = root('src/render.js');
  for (const t of ['charm', 'ferry', 'relight']) assert.ok(render.includes(`case '${t}'`), `${t} is drawn`);
  const g = run('charms-sound');
  const it = give(g, 'brooch_hare');
  g.toggleEquip(it.id);
  assert.ok(g.fx.some((e) => e.t === 'charm' && e.on === true), 'putting a charm on is heard');
  g.toggleEquip(it.id);
  assert.ok(g.fx.some((e) => e.t === 'charm' && e.on === false), 'and taking it off');
  assert.match(root('src/audio.js'), /e\.t === 'charm'\) && e\.on === false/);
  assert.equal(typeof CHARMS_TEXT.scorch(2), 'string');
});

test('teaching: the charms hint, Help, What\'s new, Lore, MODDING, CHANGELOG and the roadmap', () => {
  const h = HINTS.find((x) => x.id === 'charms');
  assert.ok(h);
  const g = run('charms-hint');
  assert.equal(!!h.when(g, { t: 'tick' }), false);
  give(g, 'amulet_lastlight');
  assert.equal(!!h.when(g, { t: 'tick' }), true);
  const lantern = tabText(HELP_TABS.find((t) => t.id === 'lantern'), {});
  assert.match(lantern, /relights a dry lantern/);
  assert.match(WHATS_NEW.find((b) => b.id === 'dial').text, /ferryman’s token/);
  assert.match(WHATS_NEW_ID, /^(variety|longgame|chapel|knowledge|access|sweep|round)-/); // later sweep pieces bump it (item 6: 'variety-6')
  for (const id of ['ferried', 'relit']) assert.ok(g.loreLiveList().some((e) => e.id === id), `Lore ${id} is live`);
  const mod = root('MODDING.md');
  for (const w of ['Rings, charms and lenses with a stranger gift', 'deathWard', 'smokeWard', 'lastLight', 'lampKeeper', 'swimmer', 'clings', 'flashScorch', 'lanceBurn', 'lanceCost', 'wornWith', 'fireTurns']) assert.ok(mod.includes(w), `MODDING mentions ${w}`);
  assert.match(root('CHANGELOG.md'), /Stranger rings, charms and lenses/);
  assert.match(root('roadmap.md'), /Item 5: rings, charms and lenses/);
});

// ---------- round ten: rings and charms give their numbers (the pack and the fight, item 5) ----------
test('round ten: every ring or charm says what its fields do: hand to hand, how often sleepers wake, what Wick halves', () => {
  const jewels = Object.values(reg.item).filter((d) => d.kind === 'ring' || d.kind === 'charm');
  assert.ok(jewels.length >= 30, `${jewels.length} rings and charms`);
  for (const d of jewels) {
    if (d.dmgBonus) assert.match(d.desc, /hand to hand/, `${d.id}: a damage bonus counts hand to hand only`);
    if (d.stealth) assert.match(d.desc, /half as often|\d+% (less|more) often/, `${d.id}: how much more or less often sleepers wake`);
    if (d.light > 0 && d.light % 2) assert.match(d.desc, /Wick/, `${d.id}: an odd light bonus is not whole at Wick`);
  }
  assert.match(reg.item.r_wreath.desc, /lasting light/, 'the wreath heals on any tile of lasting light, not moss alone');
  assert.match(reg.item.ring_felt.desc, /38% less often/);
  assert.match(reg.item.token_farthing.desc, /43% more often/);
  assert.match(reg.item.r_ember.desc, /at most 8 a touch/);
  assert.match(reg.item.ring_rime.desc, /1-3 cold damage/);
  assert.match(reg.item.talisman_tinder.desc, /not fire spat, breathed or blasted/);
});

test('round ten: the gear notes give the numbers too (FIELD_WORDS)', () => {
  assert.match(FIELD_WORDS.stealth(-0.3)[1], /sleepers wake more/);
  assert.match(FIELD_WORDS.stealth(-0.3)[1], /43%/);
  assert.match(FIELD_WORDS.stealth(0.5)[1], /33%/);
  assert.match(FIELD_WORDS.stealth(1)[1], /sleepers wake less \(50% less often\)/);
  assert.match(FIELD_WORDS.dmgBonus(-1)[1], /-1 damage hand to hand/);
  assert.equal(FIELD_WORDS.light(2)[1], 'light 2 further (1 at Wick)');
  assert.equal(FIELD_WORDS.light(1)[1], 'light 1 further (none at Wick)');
  assert.equal(FIELD_WORDS.light(-2)[1], 'light 2 shorter (1 at Wick)');
  assert.equal(FIELD_WORDS.light(-1)[1], 'light 1 shorter', 'the same at Wick: no note');
});

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { gearRows } = await import('../src/ui.js');
const { blowRange } = await import('../src/rng.js');
test('round ten: the damage shown never reads below 1 (a felted ring on a dagger: 1-3, not 0-3)', () => {
  assert.deepEqual(blowRange({ dice: '1d4', dmgBonus: -1 }), [1, 3]);
  assert.deepEqual(blowRange({ dice: '1d6', dmgBonus: 2 }), [3, 8]);
  const g = run('r10-felt');
  const now = g.stats();
  assert.equal(now.dice, '1d4', 'the wanderer\'s dagger');
  const ring = give(g, 'ring_felt', { veiled: false, cursed: false, ench: 0 });
  delete ring.affix;
  g.toggleEquip(ring.id);
  const then = g.stats();
  assert.deepEqual([now.dmgBonus, then.dmgBonus], [0, -1], 'the ring takes 1 off');
  const row = gearRows(now, then).find((r) => r.label === 'damage');
  assert.equal(row.was, '1-4');
  assert.equal(row.will, '1-3');
  // Every damage box reads it: the side panel, the character sheet, the creation preview and the guide's tips.
  for (const f of ['src/ui.js', 'src/ui-guide.js']) assert.doesNotMatch(root(f), /lo \+ st\.dmgBonus/, `${f} shows blowRange`);
});

test('round ten: the teaching: What\'s new, Help (Wick halves light bonuses), MODDING and the README', () => {
  assert.match(WHATS_NEW.find((b) => b.id === 'dial').text, /Rings and charms now give their numbers/);
  const lantern = tabText(HELP_TABS.find((t) => t.id === 'lantern'), {});
  assert.match(lantern, /Wick halves light bonuses/);
  assert.match(lantern, /lens from the Apothecary/);
  assert.match(root('MODDING.md'), /`dmgBonus` counts for blows\nhand to hand only/);
  assert.match(root('MODDING.md'), /a tile of lasting light/);
  assert.match(root('README.md'), /a light bonus counts half at Wick/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
