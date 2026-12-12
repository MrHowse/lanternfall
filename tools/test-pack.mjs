// Tests for how the pack and shop screens list your pack (src/ui.js): what you
// are using first, under "In use", each with its slot; letters unchanged.
// (The shop's refusal to sell what you are using, and its Take it off button,
// are in showShop's DOM code; they were checked in a browser.)
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { makeRegistry } from './sim.mjs';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { UI } = await import('../src/ui.js');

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

test('what you are using comes first, in slot order; the rest keep the order of the pack', () => {
  const { g, p, ui } = setup();
  const list = ui.inUseFirst(p.inv);
  const used = list.filter((it) => g.isEquipped(it));
  assert.ok(used.length >= 2, 'a weapon or armour and the ring');
  assert.deepEqual(list.slice(0, used.length), used, 'in use first');
  assert.equal(list[used.length - 1].type, 'ring_light', 'the ring after the weapon and armour, though it lies last in the pack');
  assert.deepEqual(list.slice(used.length), p.inv.filter((it) => !g.isEquipped(it)), 'the rest as they lie');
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

test('rows come under "In use" and "Pack", numbered by their place in the list', () => {
  const { g, p, ui } = setup();
  const list = ui.inUseFirst(p.inv);
  const used = list.filter((it) => g.isEquipped(it)).length;
  const html = ui.groupedRows(list, (it, i) => `[${i}:${it.type}]`);
  assert.ok(html.startsWith('<div class="grp">In use</div>'));
  assert.ok(html.indexOf('<div class="grp">Pack</div>') > html.indexOf(`[${used - 1}:`), 'Pack after the last piece in use');
  list.forEach((it, i) => assert.ok(html.includes(`[${i}:${it.type}]`), `row ${i}`));
  // Nothing in use: no headings at all.
  for (const k of Object.keys(p.equip)) p.equip[k] = null;
  assert.ok(!ui.groupedRows(ui.inUseFirst(p.inv), (it) => it.type).includes('grp'));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
