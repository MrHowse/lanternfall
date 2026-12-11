#!/usr/bin/env node
// Tests for staves and the spell scrolls (the variety sweep, item 3): the staff
// kind (src/staves.js, numbers in src/data/staves.js), the six staves and three
// spell scrolls in src/data/items.js, the recharge and its save, the shared
// spell effects (hood, surge, chill), the shop, the bot, sounds and teaching.
// Run with: node tools/test-staves.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { idx } from '../src/mapgen.js';
import { T } from '../src/tiles.js';
import { STAFF } from '../src/data/staves.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText, KEY_TEXT } from '../src/ui-help.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { makeRegistry, Bot } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const STAVES = ['st_wick', 'st_tide', 'st_snuff', 'st_rime', 'st_hood', 'st_beacon'];
const SPELLS = ['s_lampblack', 's_undertow', 's_hoarfrost'];

// An open floor on depth 3 (x 8-60, y 12-26), nothing about, the player at (22, 19).
function arena(seed = 'staves') {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(3);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 12; y <= 26; y++) for (let x = 8; x <= 60; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.gutters = [];
  if (lv.surf) lv.surf.fill(0);
  const p = g.player;
  p.x = 22; p.y = 19; p.hp = p.maxHp = 500;
  g.lightDirty?.(); g.afterMove();
  return g;
}
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.player.inv.push(it); return it; };
const put = (g, type, x, y, extra = {}) => { const m = g.spawn(type, x, y, extra); m.hp = m.maxHp = extra.hp ?? 200; return m; };
const logHas = (g, re) => g.s.log.some((l) => re.test(l.text));

test('data: six staves and three spell scrolls, findable, worded, sold by Pellam', () => {
  for (const id of STAVES) {
    const d = reg.item[id];
    assert.ok(d, id);
    assert.equal(d.kind, 'staff', id);
    assert.equal(typeof d.zap, 'function', id);
    assert.ok(d.max >= 1 && d.recharge >= 20, `${id}: holds charges and gathers them back`);
    assert.ok(d.freq > 0 && d.depth[0] >= 1 && d.depth[1] <= 15, `${id} turns up below`);
    assert.ok(d.desc.includes(`${d.max} charge`) && d.desc.includes(`every ${d.recharge} turns`), `${id}: its description gives its charges and recharge`);
    assert.ok(reg.shop.alchemist.sells(d), `${id} on Pellam's shelves`);
  }
  for (const id of SPELLS) {
    const d = reg.item[id];
    assert.ok(d && d.kind === 'scroll' && d.freq > 0 && typeof d.use === 'function', id);
  }
  assert.equal(new Set(STAVES.map((id) => reg.item[id].name)).size, STAVES.length);
});

test('a staff is known on sight, named with its charges, and says when the next one comes back', () => {
  const g = arena();
  const st = give(g, 'st_wick');
  assert.equal(g.isKnown(st), true);
  assert.equal(st.charges, 3, 'made full');
  assert.equal(g.itemName(st), 'wickstaff (3/3)');
  assert.match(g.staffFacts(st), /3 of 3 charges · never runs out: a charge comes back every 40 turns you carry it \(full\)/);
  st.charges = 1; st.gather = 10;
  assert.equal(g.staffNextIn(st), 30);
  assert.match(g.staffFacts(st), /next in 30/);
  // Found ones are rolled between 1 and full.
  for (let k = 0; k < 40; k++) { const ex = g.rollItemExtras(reg.item.st_rime, 6); assert.ok(ex.charges >= 1 && ex.charges <= 2, JSON.stringify(ex)); }
  assert.ok(g.itemValue(st) >= reg.item.st_wick.value, 'a staff is not cheaper for being drained');
});

test('zapping spends a charge; drained, it refuses with no turn spent; carried, it gathers its charges back', () => {
  const g = arena(), p = g.player;
  const st = give(g, 'st_tide');
  st.charges = 1;
  const t0 = g.s.turn;
  assert.ok(g.zapWand(st.id, p.x + 3, p.y));
  assert.equal(st.charges, 0);
  assert.ok(logHas(g, /tidestaff is drained\. It gathers a charge back every 45 turns/));
  const t1 = g.s.turn;
  assert.ok(t1 > t0);
  assert.equal(g.zapWand(st.id, p.x + 3, p.y), false);
  assert.equal(g.s.turn, t1, 'no turn spent on a drained staff');
  assert.ok(logHas(g, /drained\. It gathers its next charge in \d+ turns/));
  g.fx.length = 0;
  // Count the gathering turns exactly: the zap's own turn may already have
  // gathered one, so the charge must come back on gather 45, not 46.
  const g0 = st.gather || 0;
  let waits = 0;
  while (st.charges === 0 && waits < 100) { g.wait(); waits++; }
  assert.equal(st.charges, 1, 'a charge back');
  assert.equal(g.staffEvery(st), 45);
  assert.equal(g0 + waits, 45, 'exactly 45 gathering turns, not one more');
  assert.ok(logHas(g, /Your tidestaff gathers a charge \(1\/3\)/));
  assert.ok(g.fx.some((e) => e.t === 'staff'), 'and it is heard');
  for (let k = 0; k < 200; k++) g.wait();
  assert.equal(st.charges, 3, 'never past full');
  assert.equal(st.gather, 0);
  // On the floor it gathers nothing.
  st.charges = 0; g.drop(st.id);
  for (let k = 0; k < 60; k++) g.wait();
  assert.equal(st.charges, 0);
});

test('a scroll of recharging fills every staff, and says so', () => {
  const g = arena();
  const a = give(g, 'st_rime', { charges: 0 }), b = give(g, 'st_hood', { charges: 1 });
  const sc = give(g, 's_recharge'); g.identify('s_recharge');
  g.useItem(sc.id);
  assert.equal(a.charges, 2); assert.equal(b.charges, 2);
  assert.ok(logHas(g, /Power crackles into your staves\./));
});

test('the wickstaff burns what it hits and lights oil where the coal lands', () => {
  const g = arena(), p = g.player;
  const m = put(g, 'goblin', p.x + 3, p.y);
  g.addSurface(m.x, m.y, 'oil', 30);
  const st = give(g, 'st_wick');
  g.zapWand(st.id, m.x, m.y);
  assert.ok(m.hp < 200, 'burnt');
  assert.ok(m.status.burning > 0 || m.hp <= 0, 'and burning');
  assert.ok(logHas(g, /A coal spits from the wickstaff and bursts over/));
});

test('the tidestaff knocks everything on the line two steps away (not the great ones)', () => {
  const g = arena(), p = g.player;
  const near = put(g, 'goblin', p.x + 2, p.y), far = put(g, 'rat', p.x + 4, p.y);
  // The surge itself (the farthest first, as the staff does), before anything can act.
  const x0n = near.x, x0f = far.x;
  g.surgeAway(far, 2); g.surgeAway(near, 2);
  assert.equal(far.x, x0f + 2); assert.equal(near.x, x0n + 2);
  const w = put(g, 'warden', p.x - 2, p.y);
  assert.equal(g.surgeAway(w, 2), 'steady');
  // Through the staff: a charge spent, the line said, a shove seen.
  const st = give(g, 'st_tide');
  g.fx.length = 0;
  assert.ok(g.zapWand(st.id, near.x, near.y));
  assert.equal(st.charges, 2);
  assert.ok(logHas(g, /A surge of black water rolls down the line!/));
  assert.ok(g.fx.some((e) => e.t === 'shove'));
});

test('the snuffstaff lays smoke over the 3x3 where it lands', () => {
  const g = arena(), p = g.player;
  const st = give(g, 'st_snuff');
  assert.ok(g.zapWand(st.id, p.x + 5, p.y));
  let n = 0;
  for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x + 4; x <= p.x + 6; x++) if (g.surfaceAt(x, y) === 'smoke') n++;
  assert.ok(n >= 6, `smoke on ${n} cells`);
  assert.ok(logHas(g, /choking cloud of lamp smoke/));
});

test('the rimestaff chills and slows what it crosses, and freezes water on the line', () => {
  const g = arena(), p = g.player, lv = g.level;
  for (let x = p.x + 1; x <= p.x + 6; x++) lv.tiles[idx(lv, x, p.y)] = T.WATER;
  g.iceChanged?.();
  const m = put(g, 'goblin', p.x + 7, p.y);
  const st = give(g, 'st_rime');
  assert.ok(g.zapWand(st.id, m.x, m.y));
  assert.ok(m.hp < 200);
  assert.ok(m.status.slow > 0, 'slowed');
  assert.equal(lv.tiles[idx(lv, p.x + 3, p.y)], T.ICE, 'the water froze');
  assert.ok(logHas(g, /The water freezes hard where the rime crossed it/));
});

test('the gloamstaff hoods a creature: it loses you, and cannot pick you out past a step; the blind and the great shrug it off', () => {
  const g = arena(), p = g.player;
  const m = put(g, 'goblin', p.x + 4, p.y, { hunting: true });
  m.target = { x: p.x, y: p.y };
  const st = give(g, 'st_hood');
  assert.ok(g.zapWand(st.id, m.x, m.y));
  assert.ok(m.status.hooded > 0);
  assert.equal(m.hunting, false);
  assert.ok(logHas(g, /Dark folds over .* eyes\. It has lost you/));
  const st2 = g.stats();
  assert.equal(g.noticePlayer(m, st2, 4, true), false, 'cannot see you from 4 tiles');
  assert.equal(g.noticePlayer(m, st2, 1, true), true, 'but beside you it can');
  assert.match(g.describeMonster(m).state, /hooded/);
  assert.equal(g.hoodMonster(put(g, 'warden', p.x - 3, p.y)), 'boss');
  assert.equal(g.hoodMonster(put(g, 'deafogre', p.x, p.y + 3)), 'blind');
});

test('the beaconstaff lights the ground for good, dazzles what is there and burns shadow things', () => {
  const g = arena(), p = g.player, lv = g.level;
  lv.lit.fill(0);
  const sh = put(g, 'shade', p.x + 5, p.y), gob = put(g, 'goblin', p.x + 5, p.y + 1);
  const st = give(g, 'st_beacon'), [bx, by] = [sh.x, sh.y];
  assert.ok(g.zapWand(st.id, bx, by));
  assert.equal(lv.lit[idx(lv, bx, by)], 1, 'lit');
  assert.equal(lv.lit[idx(lv, bx + 2, by)], 1, 'two tiles out');
  assert.equal(lv.lit[idx(lv, bx + 3, by)], 0, 'not three');
  assert.ok(sh.hp < 200, 'the shade burns');
  assert.equal(gob.hp, 200, 'the goblin does not');
  assert.ok(gob.status.dazzled > 0, 'but it is dazzled');
  assert.ok(logHas(g, /reel in the glare/));
});

test('spell scrolls: lampblack hoods everything in sight, the undertow throws back what is near, hoarfrost chills', () => {
  const g = arena(), p = g.player;
  const a = put(g, 'goblin', p.x + 3, p.y, { hunting: true }), b = put(g, 'rat', p.x - 4, p.y, { hunting: true });
  const lb = give(g, 's_lampblack'); g.identify('s_lampblack');
  g.useItem(lb.id);
  assert.ok(a.status.hooded > 0 && b.status.hooded > 0);
  assert.ok(logHas(g, /Soot pours off the page/));
  const c = put(g, 'goblin', p.x, p.y - 1);
  const un = give(g, 's_undertow'); g.identify('s_undertow');
  g.fx.length = 0;
  g.useItem(un.id);
  assert.ok(g.fx.some((e) => e.t === 'shove' && e.from?.[0] === p.x && e.from?.[1] === p.y - 1), 'knocked back');
  assert.ok(g.fx.some((e) => e.t === 'surge'));
  assert.ok(logHas(g, /throws everything back/));
  const d = put(g, 'goblin', p.x, p.y + 2);
  const hf = give(g, 's_hoarfrost'); g.identify('s_hoarfrost');
  g.useItem(hf.id);
  assert.ok(d.hp < 200 && d.status.slow > 0);
});

test('save and load: charges, the gathering and a hood come back, and play goes on the same', () => {
  const mk = () => {
    const g = arena('staves-save'), p = g.player;
    give(g, 'st_wick', { charges: 1, gather: 17 });
    give(g, 'st_beacon', { charges: 0, gather: 3 });
    const m = put(g, 'goblin', p.x + 6, p.y);
    g.hoodMonster(m, 9);
    return g;
  };
  const one = mk(), json = JSON.stringify(one.toJSON()), two = new Game(reg, JSON.parse(json));
  assert.equal(JSON.stringify(two.toJSON()), json);
  const w = two.player.inv.find((x) => x.type === 'st_wick');
  assert.equal(w.charges, 1); assert.equal(w.gather, 17);
  assert.equal(two.s.monsters.find((m) => m.type === 'goblin').status.hooded, 9);
  for (let i = 0; i < 30; i++) { one.wait(); two.wait(); }
  assert.equal(JSON.stringify(two.toJSON()), JSON.stringify(one.toJSON()), 'and the same 30 turns on');
  assert.equal(two.player.inv.find((x) => x.type === 'st_wick').charges, 2, 'it went on gathering after the load');
});

test('the bot zaps a staff that fits, never a drained one, and keeps its staves', () => {
  const g = arena('staves-bot'), p = g.player;
  const bot = new Bot(g);
  const sh = put(g, 'shade', p.x + 4, p.y, { hunting: true });
  const st = give(g, 'st_beacon');
  const near = [{ m: sh, d: 4 }];
  assert.ok(bot.zapAt(near, 300, 1));
  assert.equal(st.charges, 1);
  st.charges = 0;
  const t = g.s.turn;
  assert.equal(bot.zapStaff(sh, 4, 300, true, 1, 1), false, 'nothing to zap with');
  assert.equal(g.s.turn, t);
  for (let i = 0; i < 6; i++) bot.housekeeping?.();
  assert.ok(p.inv.includes(st), 'a drained staff is kept: it comes back');
  const src = root('tools/sim.mjs');
  for (const id of STAVES) assert.ok(src.includes(`'${id}'`), `the bot has a rule for ${id}`);
  for (const id of SPELLS) assert.ok(src.includes(`'${id}'`), `the bot reads ${id}`);
});

test('sounds and teaching: every new effect is heard, a hint, help, What\'s new, MODDING and the CHANGELOG', () => {
  for (const t of ['staff', 'hood', 'surge']) { assert.ok(FX_SOUNDS[t], t); assert.ok(SOUNDS[FX_SOUNDS[t]], t); }
  assert.ok(HINTS.some((h) => h.id === 'staff' && /recharge|gathers/.test(h.text)));
  assert.ok(HELP_TABS.some((t) => /Staves/.test(tabText(t))));
  assert.match(KEY_TEXT.zap, /staff/);
  assert.ok(WHATS_NEW.some((w) => /Staves/.test(w.text)));
  assert.match(root('MODDING.md'), /kind: 'staff'/);
  assert.match(root('MODDING.md'), /hoodMonster/);
  assert.match(root('CHANGELOG.md'), /[Ss]taves/);
  assert.equal(STAFF.hood, 10);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
