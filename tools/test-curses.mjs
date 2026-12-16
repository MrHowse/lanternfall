#!/usr/bin/env node
// Tests for trade-offs and light curses (the variety sweep, item 2): affixes
// (src/data/affixes.js), untried found gear, cursed gear that will not come
// off, the scroll of absolution, Sister Ama's and Pellam's services, the kiln
// and the heirloom, save and load, the bot, the sounds and the teaching.
// Run with: node tools/test-curses.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, buildRegistry } from '../src/game.js';
import { AFFIXES, CURSE, CURSE_TEXT, FIELD_WORDS, VEIL_KINDS } from '../src/data/affixes.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { makeRegistry, Bot } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// A run on depth 3 with nothing about.
function run(seed = 'curses') {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(3);
  g.s.monsters = []; g.s.wanderers = 1e9;
  g.afterMove();
  return g;
}
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.player.inv.push(it); return it; };
function enterShop(g, id) {
  if (g.s.depth !== 0) g.enterLevel(0, { arrive: 'recall' });
  const door = g.level.shops.find((s) => s.id === id);
  g.player.x = door.x; g.player.y = door.y;
  assert.ok(g.interact(), `opened ${id}`);
  assert.equal(g.s.shop, id);
}

test('the affix data: unique ids, known kinds and tones, every field worded, shops never shelve a bad one', () => {
  const ids = new Set();
  for (const a of AFFIXES) {
    assert.ok(!ids.has(a.id), a.id); ids.add(a.id);
    assert.ok(['good', 'trade', 'bad'].includes(a.tone), a.id);
    assert.ok(a.kinds.length && a.kinds.every((k) => VEIL_KINDS.includes(k)), a.id);
    const fields = Object.keys(a).filter((k) => !['id', 'name', 'kinds', 'tone', 'freq', 'value'].includes(k));
    assert.ok(fields.length, `${a.id} does something`);
    for (const k of fields) assert.ok(FIELD_WORDS[k], `${a.id}.${k} has words`);
    const signs = fields.map((k) => FIELD_WORDS[k](a[k])[0]);
    if (a.tone === 'good') assert.ok(signs.every(Boolean), `${a.id}: good means only upsides`);
    if (a.tone === 'bad') assert.ok(!signs.some(Boolean), `${a.id}: bad means only downsides`);
    if (a.tone === 'trade') assert.ok(signs.includes(true) && signs.includes(false), `${a.id}: a trade-off has both`);
  }
  for (const tone of ['good', 'trade', 'bad']) for (const kind of VEIL_KINDS) {
    if (tone === 'trade' && kind === 'ring') continue;
    assert.ok(AFFIXES.some((a) => a.tone === tone && a.kinds.includes(kind)) || tone !== 'bad', `a bad affix for ${kind}`);
  }
  assert.equal(reg.affix.keen.accMod, 10);
});

test('affixes add to what you wear: stats, light, oil, healing; two different items both count', () => {
  const g = run('aff-stats');
  const w = g.equipped('weapon');
  const base = g.stats(), light0 = g.gearLight();
  w.affix = 'keen';
  assert.equal(g.stats().acc, base.acc + 10, 'keen: +10 accuracy');
  w.affix = 'gloaming';
  assert.equal(g.stats().dmgBonus, base.dmgBonus + 2);
  assert.equal(g.gearLight(), light0 - 1, 'gloaming: light 1 shorter');
  w.affix = 'guttering';
  assert.ok(Math.abs(g.stats().oilSave - (base.oilSave - 0.2)) < 1e-9, 'guttering: a fifth more oil');
  w.affix = 'sallow';
  assert.ok(Math.abs(g.stats().regen - base.regen * 0.7) < 1e-9, 'sallow: slower healing');
  const a = g.equipped('armour'); a.affix = 'sallow';
  assert.ok(Math.abs(g.stats().regen - base.regen * 0.49) < 1e-9, 'two items with the same affix both count');
  delete a.affix; w.affix = 'clattering';
  assert.ok(g.stats().stealth >= -0.5, 'stealth never drops so far that sleepers always wake');
  w.affix = 'nonsense';
  assert.deepEqual(g.stats(), base, 'an unknown affix (a mod since removed) does nothing');
});

test('found gear comes untried; some is cursed, some has an affix; shop goods never', () => {
  const g = run('aff-roll');
  let n = 0, veiled = 0, cursed = 0, affixed = 0, badOnCursed = 0;
  const tones = { good: 0, trade: 0, bad: 0 };
  for (let k = 0; k < 4000; k++) {
    g.s.nextId++;
    const d = reg.item[['mace', 'chain', 'ring_ward', 'brooch_hare'][k % 4]];
    const ex = g.rollItemExtras(d, 6);
    n++;
    if (ex.veiled) veiled++;
    if (ex.cursed) { cursed++; if (ex.affix && reg.affix[ex.affix].tone === 'bad') badOnCursed++; if (d.kind === 'weapon' || d.kind === 'armour') assert.ok(ex.ench < 0, 'a cursed weapon or armour has a minus'); }
    if (ex.affix) { affixed++; tones[reg.affix[ex.affix].tone]++; assert.ok(reg.affix[ex.affix].kinds.includes(d.kind)); }
  }
  assert.equal(veiled, n, 'every found piece is untried');
  assert.equal(CURSE.cursed, 0.05, 'one found piece in twenty is cursed (8% until the tidy after the sweep)');
  assert.ok(cursed / n > CURSE.cursed * 0.6 && cursed / n < CURSE.cursed * 1.4, `cursed ${cursed}/${n}`);
  assert.ok(affixed / n > 0.12 && affixed / n < 0.35, `affixed ${affixed}/${n}`);
  assert.ok(tones.good > tones.trade && tones.trade > 0 && tones.bad > 0, JSON.stringify(tones));
  assert.ok(badOnCursed > cursed * 0.5, 'a cursed piece usually carries a bad affix');
  // Relics, potions and lenses are never untried.
  for (const id of ['r_blade', 'p_heal', 'lens_verdant']) if (reg.item[id]) assert.ok(!g.rollItemExtras(reg.item[id], 6).veiled, id);
  // Shop goods: never untried, cursed, tarnished or badly affixed.
  for (let k = 0; k < 500; k++) {
    g.s.nextId++;
    const ex = g.shopExtras(reg.item[k % 2 ? 'mace' : 'chain'], 6);
    assert.ok(!ex.veiled && !ex.cursed && !(ex.ench < 0), JSON.stringify(ex));
    if (ex.affix) assert.notEqual(reg.affix[ex.affix].tone, 'bad');
  }
  // Rolled on a stream of its own: the level's dice are where they would be without it.
  const a = new Game(reg).newRun('aff-stream'), b = new Game(reg).newRun('aff-stream');
  // rollItemExtras takes one die for the plus, and a second when it rolled a plus.
  a.rollItemExtras(reg.item.mace, 4); { const r = b.rng.float(); if (r >= 0.1 && r < 0.35) b.rng.int(1, 2); }
  assert.equal(a.rng.s, b.rng.s);
});

test('untried gear: its name hides the plus and affix, its value too; wearing it tells', () => {
  const g = run('aff-veil');
  const it = give(g, 'shortsword', { ench: 2, affix: 'keen', veiled: true });
  assert.equal(g.itemName(it), 'untried short sword');
  assert.equal(g.aName(it), 'an untried short sword');
  assert.equal(g.itemValue(it), reg.item.shortsword.value, 'priced as it looks');
  assert.match(g.gearNotes(it), /Untried/);
  assert.doesNotMatch(g.gearNotes(it), /accuracy/, 'the affix stays hidden');
  assert.ok(g.toggleEquip(it.id));
  assert.equal(it.veiled, undefined);
  assert.equal(g.itemName(it), 'keen short sword +2');
  assert.ok(g.s.log.some((e) => e.text === 'It is a keen short sword +2.'));
  assert.ok(g.itemValue(it) > reg.item.shortsword.value * 1.5);
  assert.match(g.gearNotes(it), /Keen: \+10 accuracy\./);
});

test('a cursed piece takes hold once worn: it will not come off, be swapped, dropped, thrown, sold or stashed', () => {
  const g = run('aff-curse'), p = g.player;
  const old = g.equipped('armour');
  const it = give(g, 'chain', { ench: -2, affix: 'sooty', cursed: true, veiled: true });
  assert.ok(g.toggleEquip(it.id));
  assert.equal(g.equipped('armour'), it);
  assert.equal(g.itemName(it), 'sooty chain mail -2 (cursed)');
  assert.ok(g.s.log.some((e) => e.text === CURSE_TEXT.clamps('sooty chain mail -2')), 'no doubled curse in the log line');
  assert.ok(!g.s.log.some((e) => /\(cursed\)[^.]*(is cursed|tightens|curse)/i.test(e.text)), 'no line tags a curse it already names');
  assert.ok(g.fx.some((f) => f.t === 'curse'), 'heard');
  assert.ok(g.loreKnown('cursed'), 'the Lore of Ruin');
  const turn = g.s.turn;
  assert.equal(g.toggleEquip(it.id), false, 'will not come off');
  assert.equal(g.toggleEquip(old.id), false, 'nor give up its slot');
  assert.equal(g.drop(it.id), false);
  assert.equal(g.throwItem(it.id, p.x + 1, p.y), false);
  assert.equal(g.s.turn, turn, 'no turn spent on a refusal');
  assert.equal(g.equipped('armour'), it);
  assert.ok(g.s.log.some((e) => e.text === CURSE_TEXT.stuck('sooty chain mail -2')));
  assert.match(g.gearNotes(it), /Cursed/);
  assert.match(g.gearNotes(it), /Downside: light 1 shorter/);
  // Carried but not worn, a cursed piece can be dropped like anything else.
  const spare = give(g, 'mace', { cursed: true });
  assert.ok(g.drop(spare.id));
  // In town: not sold, not stashed.
  enterShop(g, 'smith');
  assert.equal(g.shopBuys('smith', it), false);
  assert.equal(g.sell('smith', it.id), false);
});

test('rings: a new ring goes on the hand that is not cursed; with both cursed it is refused', () => {
  const g = run('aff-rings'), p = g.player;
  const a = give(g, 'ring_ward', { cursed: true }), b = give(g, 'ring_light');
  g.toggleEquip(a.id); g.toggleEquip(b.id);
  assert.equal(p.equip.ring1, a.id);
  const c = give(g, 'ring_might');
  assert.ok(g.toggleEquip(c.id), 'goes in place of the ring that can come off');
  assert.equal(p.equip.ring1, a.id);
  assert.equal(p.equip.ring2, c.id);
  assert.equal(g.toggleEquip(b.id, 'ring1'), false, 'not over the cursed hand');
  c.cursed = true;
  assert.equal(g.toggleEquip(b.id), false, 'both hands cursed');
});

test('the scroll of absolution and Sister Ama lift curses; Pellam and the scroll of naming tell untried gear', () => {
  const g = run('aff-lift'), p = g.player;
  const it = give(g, 'chain', { ench: -1, cursed: true, veiled: true });
  g.toggleEquip(it.id);
  const scroll = give(g, 's_absolve');
  g.identify('s_absolve');
  assert.ok(g.useItem(scroll.id));
  assert.equal(it.cursed, undefined);
  assert.ok(g.s.log.some((e) => e.text === CURSE_TEXT.lifted(1)));
  assert.ok(g.fx.some((f) => f.t === 'uncurse'));
  assert.ok(g.loreKnown('unbound'));
  assert.ok(g.toggleEquip(it.id), 'comes off now');
  // Read with nothing cursed: it says so, and is still known.
  const s2 = give(g, 's_absolve');
  assert.ok(g.useItem(s2.id));
  assert.ok(g.s.log.some((e) => /finds nothing holding on/.test(e.text)));
  // Sister Ama: only curses you know of are charged for.
  const r = give(g, 'ring_ward', { cursed: true, veiled: true });
  enterShop(g, 'chapel');
  const unbind = g.shopDef('chapel').services.find((v) => v.id === 'unbind');
  assert.equal(unbind.cost(g), null, 'an untried curse is not known, so not offered');
  g.unveil(r, true); // known now (carried, not worn: Ama lifts those too)
  assert.equal(unbind.cost(g), CURSE.serviceCost);
  p.gold = 10;
  assert.equal(g.service('chapel', 'unbind'), false, 'too poor');
  p.gold = 200;
  assert.ok(g.service('chapel', 'unbind'));
  assert.equal(r.cursed, undefined);
  assert.equal(p.gold, 200 - CURSE.serviceCost);
  // Pellam names untried gear, a fixed price a piece.
  const u1 = give(g, 'mace', { ench: 2, veiled: true }), u2 = give(g, 'brooch_hare', { affix: 'hushed', veiled: true });
  enterShop(g, 'alchemist');
  const id = g.shopDef('alchemist').services.find((v) => v.id === 'identify');
  assert.equal(id.cost(g), g.unknownKinds().length * 25 + 2 * CURSE.nameCost);
  assert.ok(g.service('alchemist', 'identify'));
  assert.ok(!u1.veiled && !u2.veiled);
  // The scroll of naming does it too.
  const u3 = give(g, 'axe', { veiled: true, cursed: true, ench: -2 });
  const nm = give(g, 's_naming'); g.identify('s_naming');
  g.wait(); // walk out of the shop
  assert.ok(g.useItem(nm.id));
  assert.ok(!u3.veiled);
  assert.match(g.itemName(u3), /\(cursed\)/, 'its curse shows, so you can leave it off');
});

test('the kiln burns out a curse and a bad affix and keeps a good one; the heirloom breaks the curse', () => {
  const g = run('aff-kiln');
  const a = { type: 'mace', ench: 1, affix: 'sooty', id: 1 }, b = { type: 'mace', ench: 0, affix: 'keen', id: 2 };
  assert.equal(g.kilnResult(a, b).affix, 'keen', 'good before bad');
  assert.equal(g.kilnResult(a, { type: 'mace', ench: 3, id: 3 }).affix, undefined, 'a bad affix burns off');
  assert.equal(g.kilnResult({ type: 'mace', ench: 0, affix: 'gilded', id: 4 }, { type: 'mace', ench: 4, affix: 'keen', id: 5 }).affix, 'keen');
  assert.match(g.lmKilnPreview(a, { type: 'mace', ench: 3, id: 6, veiled: true }), /plus untold/, 'an untried piece keeps its secret');
  // The heirloom.
  const it = g.equipped('weapon'); it.cursed = true; it.affix = 'keen'; it.ench = 3;
  const h = g.heirloomOf();
  assert.ok(h && !h.item.cursed && !h.item.veiled && h.item.affix === 'keen');
});

test('save and load: untried, cursed and affixed gear come back, and play goes on the same', () => {
  const mk = () => {
    const g = run('aff-save');
    g.toggleEquip(give(g, 'chain', { ench: -1, cursed: true, veiled: true, affix: 'guttering' }).id);
    give(g, 'mace', { veiled: true, ench: 2, affix: 'keen' });
    g.toggleEquip(give(g, 'ring_light', { affix: 'wickbright' }).id);
    return g;
  };
  const one = mk(), json = JSON.stringify(one.toJSON()), two = new Game(reg, JSON.parse(json));
  assert.deepEqual(two.stats(), one.stats());
  assert.equal(JSON.stringify(two.toJSON()), json);
  assert.equal(two.equipped('armour').cursed, true);
  assert.equal(two.player.inv.find((x) => x.type === 'mace').veiled, true);
  for (let i = 0; i < 20; i++) { one.wait(); two.wait(); }
  assert.equal(JSON.stringify(two.toJSON()), JSON.stringify(one.toJSON()), 'and the same 20 turns on');
  assert.equal(two.toggleEquip(two.equipped('armour').id), false, 'still stuck after loading');
});

test('a mod adds an affix with api.addAffix, and it rolls and counts', () => {
  const mod = { name: 'aff-mod', setup(api) { api.addAffix({ id: 'gleaming', name: 'gleaming', kinds: ['weapon'], tone: 'good', freq: 1000, value: 2, dmgBonus: 5 }); } };
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [mod]);
  assert.equal(r.affix.gleaming.dmgBonus, 5);
  const g = new Game(r).newRun('aff-mod');
  const base = g.stats().dmgBonus;
  g.equipped('weapon').affix = 'gleaming';
  assert.equal(g.stats().dmgBonus, base + 5);
  assert.equal(g.pickAffix('weapon', 'good').id, 'gleaming');
  assert.equal(g.itemName(g.equipped('weapon')), 'gleaming dagger');
  // A definition's own downside, by field or by words, shows in its notes.
  const dd = { ...reg.item.ring_ward, id: 'x_ring', light: -1, drawback: 'the dead whisper to you' };
  const r2 = buildRegistry({ monsters: MONSTERS, items: [...ITEMS, dd], perks: PERKS, callings: CALLINGS }, []);
  const g2 = new Game(r2).newRun('aff-mod2');
  assert.match(g2.gearNotes(g2.makeItem('x_ring')), /Downsides: light 1 shorter, the dead whisper to you\./);
  assert.equal(g2.gearNotes(g2.makeItem('ring_ward')), '', 'nothing more to say about a plain ring');
});

test('the bot: reads absolution or pays Sister Ama, and never gets stuck swapping a cursed piece', () => {
  const g = run('aff-bot'), p = g.player;
  const bot = new Bot(g);
  const cursed = give(g, 'leather', { ench: -2, cursed: true });
  g.toggleEquip(cursed.id);
  give(g, 'chain'); // better armour it cannot put on
  const turn = g.s.turn;
  for (let i = 0; i < 6; i++) bot.housekeeping();
  assert.equal(g.equipped('armour'), cursed, 'the cursed armour stays');
  assert.ok(g.s.turn - turn <= 6, 'no endless retrying');
  // With a known scroll of absolution it reads it, then puts on the better armour.
  give(g, 's_absolve'); g.identify('s_absolve');
  for (let i = 0; i < 6; i++) bot.housekeeping();
  assert.equal(g.equipped('armour').type, 'chain');
  // In town, Sister Ama is paid.
  const ring = give(g, 'ring_ward', { cursed: true });
  g.toggleEquip(ring.id);
  enterShop(g, 'chapel');
  p.gold = 500;
  bot.noBless = true; // Magic and the Chapel, item 3: it would also buy a blessing (tools/test-blessings.mjs)
  bot.trade('chapel');
  assert.equal(ring.cursed, undefined);
  assert.equal(p.gold, 500 - CURSE.serviceCost);
  // A curse it knows of (named, not worn) it never puts on.
  enterShop(g, 'chapel'); g.wait(); // out of the shop
  const named = give(g, 'ring_might', { cursed: true });
  for (let i = 0; i < 6; i++) bot.housekeeping();
  assert.ok(!g.isEquipped(named), 'a known-cursed ring stays in the pack');
  // The bot judges untried gear by its kind alone.
  const hidden = g.makeItem('mace', { ench: 5, veiled: true });
  assert.equal(bot.wScore(hidden), bot.wScore(g.makeItem('mace')));
});

test('sounds, hints, help, What\'s new, Lore, MODDING and CHANGELOG', () => {
  for (const t of ['curse', 'uncurse']) assert.ok(SOUNDS[FX_SOUNDS[t]], t);
  const g = run('aff-teach');
  const hc = HINTS.find((h) => h.id === 'cursed'), hu = HINTS.find((h) => h.id === 'untried');
  assert.ok(hc && hu);
  assert.equal(!!hu.when(g, { t: 'tick' }), false);
  const it = give(g, 'mace', { veiled: true, cursed: true });
  assert.equal(!!hu.when(g, { t: 'tick' }), true);
  assert.equal(!!hc.when(g, { t: 'tick' }), false, 'not before it is worn');
  g.toggleEquip(it.id);
  assert.equal(!!hc.when(g, { t: 'tick' }), true);
  assert.match(hc.text, /absolution/); assert.match(hc.text, /Sister Ama/);
  assert.ok(HELP_TABS.some((t) => /Cursed/.test(tabText(t, {})) && /absolution/.test(tabText(t, {}))), 'help');
  assert.match(WHATS_NEW[0].text, /untried/);
  assert.match(WHATS_NEW_ID, /^(variety|longgame|chapel|knowledge|access|sweep|round)-/); // later sweep pieces bump it
  assert.ok(g.loreEntry('cursed') && g.loreEntry('unbound'));
  assert.ok(reg.item.s_absolve.freq > 0, 'found below');
  assert.ok(reg.shop.alchemist.sells(reg.item.s_absolve), 'and on the Apothecary shelves');
  const ui = root('src/ui.js');
  assert.match(ui, /gearNotes/, 'the pack, shop and floor tooltip show the notes');
  const md = root('MODDING.md');
  for (const k of ['api.addAffix', 'it.affix', 'it.cursed', 'it.veiled', 'drawback', 'accMod', 'Trade-offs and curses']) assert.ok(md.includes(k), `MODDING: ${k}`);
  assert.match(root('CHANGELOG.md'), /untried/i);
  assert.match(root('roadmap.md'), /Item 2: trade-offs and light curses/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
