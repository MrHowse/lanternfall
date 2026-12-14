#!/usr/bin/env node
// Tests for the equipment slots of the variety sweep: rings are their own kind
// and you wear two (src/data/lenses.js EQUIP_SLOTS, SLOT_KINDS), beside one charm
// and one lens. Choosing the hand, both rings adding up, the Night walker's ring,
// save and load, the heirloom, the Forge, the bot, the sound and the teaching.
// Run with: node tools/test-rings.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, SAVE_VERSION } from '../src/game.js';
import { EQUIP_SLOTS, SLOT_KINDS, SLOT_NAMES, slotsFor } from '../src/data/lenses.js';
import { HEIR_SLOTS } from '../src/flame.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { makeRegistry, Bot } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const RINGS = ['ring_regen', 'ring_light', 'ring_might', 'ring_ward', 'ring_shadow'];

// A run on depth 3 with nothing about, and a fresh item in the pack.
function run(seed = 'rings') {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(3);
  g.s.monsters = []; g.s.wanderers = 1e9;
  g.afterMove();
  return g;
}
const give = (g, type) => { const it = g.makeItem(type); g.player.inv.push(it); return it; };

test('six slots; rings are their own kind and go on either hand', () => {
  assert.deepEqual(EQUIP_SLOTS, ['weapon', 'armour', 'ring1', 'ring2', 'charm', 'lens']);
  assert.deepEqual(slotsFor('ring'), ['ring1', 'ring2']);
  for (const k of ['weapon', 'armour', 'charm', 'lens']) assert.deepEqual(slotsFor(k), [k]);
  assert.deepEqual(slotsFor('potion'), []);
  assert.equal(SLOT_NAMES.ring1, 'ring'); assert.equal(SLOT_NAMES.ring2, 'ring');
  for (const k of EQUIP_SLOTS) assert.ok(Object.values(SLOT_KINDS).some((l) => l.includes(k)), `${k} takes some kind`);
  for (const id of RINGS) assert.equal(reg.item[id].kind, 'ring', id);
  // Charms that are not rings stay charms, relics included.
  for (const id of ['locket_cinder', 'brooch_hare', 'r_wick', 'r_wreath', 'r_lens', 'r_ember', 'abbess_veil']) assert.equal(reg.item[id].kind, 'charm', id);
  // Every ring can be found below or bought.
  for (const d of reg.items.filter((x) => x.kind === 'ring')) assert.ok(d.freq > 0 || d.shop, `${d.id} findable`);
  assert.deepEqual(Object.keys(new Game(reg).newRun('slots').player.equip), EQUIP_SLOTS);
});

test('putting on: a free hand first, then the hand you choose, or the first ring', () => {
  const g = run(), p = g.player;
  const a = give(g, 'ring_might'), b = give(g, 'ring_ward'), c = give(g, 'ring_regen');
  assert.ok(g.useItem(a.id)); assert.equal(p.equip.ring1, a.id);
  assert.ok(g.useItem(b.id)); assert.equal(p.equip.ring2, b.id, 'the other hand');
  assert.ok(g.toggleEquip(c.id, 'ring2'));
  assert.equal(p.equip.ring2, c.id, 'the hand chosen');
  assert.equal(p.equip.ring1, a.id);
  assert.ok(!g.isEquipped(b) && p.inv.includes(b), 'the old ring comes off into the pack');
  assert.match(g.s.log.at(-1).text, /slip off your ring of warding and put on your ring of mending/);
  assert.ok(g.useItem(b.id));
  assert.equal(p.equip.ring1, b.id, 'no hand chosen and both full: in place of the first');
  // Taking one off frees that hand only.
  assert.ok(g.useItem(c.id)); assert.equal(p.equip.ring2, null); assert.equal(p.equip.ring1, b.id);
  assert.match(g.s.log.at(-1).text, /take off your ring of mending/);
  // A bad slot name is ignored.
  assert.ok(g.toggleEquip(c.id, 'charm')); assert.equal(p.equip.ring2, c.id); assert.equal(p.equip.charm, null);
  // Dropping a worn ring empties its hand.
  g.drop(b.id); assert.equal(p.equip.ring1, null);
  assert.deepEqual(g.wornOf('ring').map((it) => it.type), ['ring_regen']);
});

test('both rings and the charm add up in stats()', () => {
  const g = run('rings-sum'), p = g.player;
  for (const k of ['ring1', 'ring2', 'charm']) p.equip[k] = null;
  const s0 = g.stats();
  const m1 = give(g, 'ring_might'), m2 = give(g, 'ring_might');
  g.toggleEquip(m1.id);
  assert.equal(g.stats().dmgBonus, s0.dmgBonus + 2, 'a ring of might');
  g.toggleEquip(m2.id);
  assert.equal(g.stats().dmgBonus, s0.dmgBonus + 2, 'a second ring of might adds nothing');
  g.toggleEquip(give(g, 'ring_ward').id, 'ring1');
  g.toggleEquip(give(g, 'ring_shadow').id, 'ring2');
  let s = g.stats();
  assert.equal(s.ac, s0.ac + 2); assert.equal(s.dodge, s0.dodge + 12); assert.equal(s.stealth, s0.stealth + 1); assert.equal(s.dmgBonus, s0.dmgBonus);
  g.toggleEquip(give(g, 'brooch_hare').id);
  s = g.stats();
  assert.equal(s.dodge, s0.dodge + 12 + 8, 'the charm too'); assert.equal(s.dmgBonus, s0.dmgBonus + 1);
  // Light from both rings reaches the lantern (gearLight walks every slot).
  const l0 = g.gearLight();
  g.toggleEquip(give(g, 'ring_light').id, 'ring1');
  assert.equal(g.gearLight(), l0 + 2);
  // Two rings of daylight light no further than one.
  g.toggleEquip(give(g, 'ring_light').id, 'ring2');
  assert.equal(g.gearLight(), l0 + 2);
  // Regen: two of a kind count once; different rings both count.
  for (const k of ['ring1', 'ring2', 'charm']) p.equip[k] = null;
  const r0 = g.stats().regen;
  g.toggleEquip(give(g, 'ring_regen').id); g.toggleEquip(give(g, 'ring_regen').id);
  assert.ok(Math.abs(g.stats().regen - r0 * 2) < 1e-9);
  assert.equal(g.wornDefs().filter((d) => d.kind === 'ring').length, 1);
});

test('the sound: a ring on or off pushes a ring fx, which has its own recipe', () => {
  const g = run('rings-fx');
  const r = give(g, 'ring_light');
  g.fx = []; g.useItem(r.id);
  assert.deepEqual(g.fx.filter((e) => e.t === 'ring').map((e) => e.on), [true]);
  g.fx = []; g.useItem(r.id);
  assert.deepEqual(g.fx.filter((e) => e.t === 'ring').map((e) => e.on), [false]);
  assert.equal(FX_SOUNDS.ring, 'ring'); assert.ok(SOUNDS.ring);
  assert.notDeepEqual(SOUNDS.ring, SOUNDS.lens, 'not the lens sound');
});

test('the Night walker keeps the ring of shadows, on one hand', () => {
  const g = new Game(reg).newRun('rings-shade', 'shade');
  assert.equal(g.s.kit, 'shade');
  assert.equal(g.equipped('ring1')?.type, 'ring_shadow');
  assert.equal(g.player.equip.ring2, null); assert.equal(g.player.equip.charm, null);
});

test('save and load: two rings and a charm come back, and play goes on the same', () => {
  assert.ok(SAVE_VERSION >= 14); // 12: Long game II; 13: district secrets; 14: the Remnants; 15: Emberwell's stalls
  const mk = () => {
    const g = run('rings-save');
    g.toggleEquip(give(g, 'ring_might').id); g.toggleEquip(give(g, 'ring_ward').id); g.toggleEquip(give(g, 'locket_cinder').id);
    return g;
  };
  const one = mk(), json = JSON.stringify(one.toJSON()), two = new Game(reg, JSON.parse(json));
  assert.deepEqual(['ring1', 'ring2', 'charm'].map((k) => two.equipped(k)?.type), ['ring_might', 'ring_ward', 'locket_cinder']);
  assert.deepEqual(two.stats(), one.stats());
  assert.equal(JSON.stringify(two.toJSON()), json);
  for (let i = 0; i < 20; i++) { one.wait(); two.wait(); }
  assert.equal(JSON.stringify(two.toJSON()), JSON.stringify(one.toJSON()), 'and the same 20 turns on');
  // A version 9 save (one charm slot that might hold a ring) is refused.
  const old = JSON.parse(json); old.v = 9;
  assert.throws(() => new Game(reg, old));
  // A hand-made game missing a ring slot gets it, empty.
  const bare = JSON.parse(json); delete bare.player.equip.ring2;
  assert.equal(new Game(reg, bare).player.equip.ring2, null);
});

test('the heirloom may be a ring; the Forge sells and buys rings; vault loot may hold one', () => {
  assert.ok(HEIR_SLOTS.includes('ring1') && HEIR_SLOTS.includes('ring2') && !HEIR_SLOTS.includes('lens'));
  const g = run('rings-heir'), p = g.player;
  for (const k of EQUIP_SLOTS) p.equip[k] = null;
  g.toggleEquip(give(g, 'ring_might').id, 'ring2');
  assert.equal(g.heirloomOf()?.item.type, 'ring_might');
  const smith = reg.shops.find((s) => s.id === 'smith');
  assert.ok(smith.sells(reg.item.ring_might) && !smith.sells(reg.item.r_wick));
  assert.match(root('src/data/rooms.js'), /'ring', 'charm'/);
});

test('the bot wears two rings and keeps the better ones', () => {
  const g = run('rings-bot'), p = g.player;
  const bot = new Bot(g);
  give(g, 'ring_light'); give(g, 'ring_shadow');
  const step = () => { for (let i = 0; i < 8; i++) bot.housekeeping(); };
  step();
  assert.deepEqual(g.wornOf('ring').map((it) => it.type).sort(), ['ring_light', 'ring_shadow']);
  give(g, 'ring_might');
  step();
  assert.deepEqual(g.wornOf('ring').map((it) => it.type).sort(), ['ring_might', 'ring_shadow'], 'might replaces daylight, the worse of the two');
  give(g, 'ring_light');
  step();
  assert.deepEqual(g.wornOf('ring').map((it) => it.type).sort(), ['ring_might', 'ring_shadow'], 'a worse ring stays off');
  give(g, 'ring_might');
  step();
  assert.deepEqual(g.wornOf('ring').map((it) => it.type).sort(), ['ring_might', 'ring_shadow'], 'never two of a kind');
  give(g, 'brooch_hare');
  step();
  assert.equal(g.equipped('charm')?.type, 'brooch_hare', 'and a charm beside them');
  assert.equal(bot.weakestWorn('ring')?.type, 'ring_shadow');
  p.equip.ring2 = null;
  assert.equal(bot.weakestWorn('ring'), null, 'a free hand: anything beats nothing');
});

test('teaching: hint, help, What\'s new, the pack menu and MODDING', () => {
  const h = HINTS.find((x) => x.id === 'rings');
  assert.ok(h && /two rings/.test(h.text) && /count once/.test(h.text));
  const g = run('rings-hint');
  assert.equal(!!h.when(g, { t: 'tick' }), false);
  give(g, 'ring_ward');
  assert.equal(!!h.when(g, { t: 'tick' }), true);
  assert.ok(HELP_TABS.some((t) => /ring on each hand/.test(tabText(t, {}))), 'help');
  assert.match(WHATS_NEW.find((b) => b.id === 'dial').text, /ring on each hand/);
  assert.match(WHATS_NEW_ID, /^(variety|longgame|chapel|knowledge|access|citycalls)-/); // later sweep pieces bump it
  const ui = root('src/ui.js');
  assert.match(ui, /askRingSlot\(it\)/, 'the pack menu asks which ring comes off');
  assert.match(ui, /Which ring comes off\?/);
  assert.match(ui, /SLOT_NAMES\[slot\]/, 'the side panel names the slot');
  const md = root('MODDING.md');
  for (const k of ['EQUIP_SLOTS', 'SLOT_KINDS', 'slotsFor', 'wornOf', "kind: 'ring'", 'toggleEquip(id, slot)']) assert.ok(md.includes(k), `MODDING: ${k}`);
  assert.match(root('CHANGELOG.md'), /A ring on each hand/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
