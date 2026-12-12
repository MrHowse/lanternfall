// Tests for how the pack and shop screens list your pack (src/ui.js): what you
// are using first, under "In use", each with its slot; letters unchanged.
// (The shop's refusal to sell what you are using, and its Take it off button,
// are in showShop's DOM code; they were checked in a browser.)
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { makeRegistry } from './sim.mjs';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { UI, PACK_GROUPS, packGroup } = await import('../src/ui.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const reg = makeRegistry();
function setup() {
  const g = new Game(reg).newRun('pack-order', 'wanderer');
  const p = g.player;
  for (const t of ['p_heal', 'ring_light', 's_map']) { const it = g.makeItem(t, { qty: 1 }); delete it.x; delete it.y; p.inv.push(it); }
  g.toggleEquip(p.inv.find((it) => it.type === 'ring_light').id);
  const ui = Object.create(UI.prototype);
  ui.game = g;
  return { g, p, ui };
}

test('what you are using comes first, in slot order; the rest by kind, each kind in pack order', () => {
  const { g, p, ui } = setup();
  const list = ui.inUseFirst(p.inv);
  const used = list.filter((it) => g.isEquipped(it));
  assert.ok(used.length >= 2, 'a weapon or armour and the ring');
  assert.deepEqual(list.slice(0, used.length), used, 'in use first');
  assert.equal(list[used.length - 1].type, 'ring_light', 'the ring after the weapon and armour, though it lies last in the pack');
  const rest = list.slice(used.length), at = (it) => packGroup(g.idef(it).kind);
  for (let i = 1; i < rest.length; i++) {
    assert.ok(at(rest[i - 1]) <= at(rest[i]), 'kinds in PACK_GROUPS order');
    if (at(rest[i - 1]) === at(rest[i])) assert.ok(p.inv.indexOf(rest[i - 1]) < p.inv.indexOf(rest[i]), 'pack order within a kind');
  }
  assert.ok(rest.findIndex((it) => it.type === 'p_heal') < rest.findIndex((it) => it.type === 's_map'), 'potions before scrolls');
  assert.equal(list.length, p.inv.length);
  assert.notStrictEqual(list, p.inv, 'the pack itself is not reordered (letters stay put)');
});

test('each piece in use names its slot; the rest name none', () => {
  const { g, p, ui } = setup();
  for (const it of p.inv) {
    const w = ui.slotWord(it);
    if (!g.isEquipped(it)) assert.equal(w, '');
    else assert.ok(['weapon', 'armour', 'ring', 'charm', 'lens'].includes(w), w);
  }
  assert.equal(ui.slotWord(p.inv.find((it) => it.type === 'ring_light')), 'ring');
});

test('rows come under "In use" and a heading for each kind, numbered by their place in the list', () => {
  const { g, p, ui } = setup();
  const list = ui.inUseFirst(p.inv);
  const used = list.filter((it) => g.isEquipped(it)).length;
  const html = ui.groupedRows(list, (it, i) => `[${i}:${it.type}]`);
  assert.ok(html.startsWith('<div class="grp">In use</div>'));
  assert.ok(html.indexOf('<div class="grp">Potions</div>') > html.indexOf(`[${used - 1}:`), 'kinds after the last piece in use');
  assert.ok(html.indexOf('<div class="grp">Potions</div>') < html.indexOf('<div class="grp">Scrolls</div>'));
  list.forEach((it, i) => assert.ok(html.includes(`[${i}:${it.type}]`), `row ${i}`));
  assert.equal(html.split('<div class="grp">Potions</div>').length, 2, 'each heading once');
  // Nothing in use: no "In use" heading, the kinds still.
  for (const k of Object.keys(p.equip)) p.equip[k] = null;
  const bare = ui.groupedRows(ui.inUseFirst(p.inv), (it) => it.type);
  assert.ok(!bare.includes('In use') && bare.includes('<div class="grp">Weapons</div>'));
});

test('every kind in the game has its own heading; anything else goes under Other', () => {
  const kinds = [...new Set(reg.items.map((d) => d.kind))].filter((k) => !['gold', 'quest'].includes(k));
  for (const k of kinds) assert.notEqual(PACK_GROUPS[packGroup(k)].name, 'Other', k);
  assert.equal(PACK_GROUPS[packGroup('a-mod-kind')].name, 'Other');
});

// ---------- comparing gear (ui.gearCompare) ----------
const add = (g, type, ex = {}) => { const it = g.makeItem(type, { qty: 1, ...ex }); delete it.x; delete it.y; g.player.inv.push(it); return it; };

test('a weapon compares with the one you wield, from the side panel numbers', () => {
  const { g, p, ui } = setup();
  const before = g.stats();
  const dagger = add(g, 'dagger', { ench: 2 });
  const [c] = ui.gearCompare(dagger);
  assert.equal(c.slot, 'weapon');
  assert.ok(c.old && g.isEquipped(c.old));
  const dmg = c.rows.find((r) => r.label === 'damage'), acc = c.rows.find((r) => r.label === 'accuracy');
  assert.ok(dmg && dmg.better && acc && acc.better, '+2 is better at both');
  assert.equal(acc.will - acc.was, 6, 'a plus is worth 3 accuracy');
  // Nothing was really changed.
  assert.deepEqual(g.stats(), before);
  assert.ok(!g.isEquipped(dagger));
  assert.ok(p.inv.includes(dagger) && !p.inv.some((x) => x.id === -1));
});

test('an untried piece compares as its kind alone: its hidden plus is not given away', () => {
  const { g, ui } = setup();
  const plain = add(g, 'dagger'), hidden = add(g, 'dagger', { veiled: true, ench: 3 });
  assert.deepEqual(ui.gearCompare(hidden)[0].rows, ui.gearCompare(plain)[0].rows);
  assert.ok(ui.gearCompare(hidden)[0].rows.every((r) => !Number.isNaN(parseFloat(r.will))), 'no NaN');
});

test('nothing to compare for what you wear already or cannot wear', () => {
  const { g, p, ui } = setup();
  assert.equal(ui.gearCompare(p.inv.find((it) => g.isEquipped(it))), null);
  assert.equal(ui.gearCompare(p.inv.find((it) => it.type === 'p_heal')), null);
});

test('a ring goes on a free hand; with both hands full it is compared with each ring', () => {
  const { g, ui } = setup();
  const second = add(g, 'ring_light');
  const one = ui.gearCompare(second);
  assert.equal(one.length, 1);
  assert.equal(one[0].old, null, 'a free hand');
  g.toggleEquip(second.id);
  const third = add(g, 'ring_light');
  const two = ui.gearCompare(third);
  assert.equal(two.length, 2);
  assert.ok(two.every((c) => c.old && c.old.type === 'ring_light'));
  assert.ok(ui.compareHtml(third).includes('In place of your'));
});

test('a cursed piece you wear is said to stay on', () => {
  const { g, p, ui } = setup();
  const w = g.equipped('weapon');
  w.cursed = true;
  const [c] = ui.gearCompare(add(g, 'mace'));
  assert.ok(c.stuck);
  assert.ok(ui.compareHtml(p.inv[p.inv.length - 1]).includes('cursed and will not come off'));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
