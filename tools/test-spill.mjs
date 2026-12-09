#!/usr/bin/env node
// Tests for the player's side of surfaces (roadmap group 4, item 2): spilling
// lantern oil (key p), the tinderstick, the thrown oil flask's burning oil, and
// lightning running through water. Engine in src/surfaces.js, numbers in
// src/data/surfaces.js (SPILL, FLASK, TINDER, CONDUCT).
// Run with: node tools/test-spill.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { SPILL, FLASK, TINDER, CONDUCT, FIRE } from '../src/data/surfaces.js';
import { FX_SOUNDS, SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { makeRegistry, Bot } from './sim.mjs';
import { KEY_TEXT } from '../src/ui-help.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A plain open hall (x 2-69, y 2-37) at depth 3, nothing in it, you at (30, 20)
// with the lantern open (the same hall as tools/test-surfaces.mjs).
function hall(seed = 'spill') {
  const g = new Game(reg).newRun(seed, 'wanderer');
  g.enterLevel(3);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  lv.tiles.fill(T.WALL); lv.lit.fill(0); lv.seen.fill(0);
  for (let y = 2; y <= 37; y++) for (let x = 2; x <= 69; x++) { lv.tiles[idx(lv, x, y)] = T.FLOOR; lv.seen[idx(lv, x, y)] = 1; }
  lv.traps = []; lv.specials = []; lv.gutters = []; lv.landmark = null; lv.fuses = [];
  delete lv.umbral; delete lv.umbralLit; delete lv.hollow; delete lv.darkZones; delete lv.lamp;
  lv.start = { x: 4, y: 4 }; lv.stairs = { x: 66, y: 35 }; lv.tiles[idx(lv, 66, 35)] = T.STAIRS;
  delete lv.surf; delete lv.surfT;
  g.player.x = 30; g.player.y = 20; g.player.hp = g.player.maxHp = 400;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}
const quiet = (g, type, x, y) => { const m = g.spawn(type, x, y, { asleep: false }); m.energy = 0; m.hp = m.maxHp = 500; return m; };
const water = (g, x0, y0, x1, y1) => { const lv = g.level; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) lv.tiles[idx(lv, x, y)] = T.WATER; lv.version++; g.lightDirty(); g.afterMove(); };
const give = (g, type, extra = {}) => { const it = g.makeItem(type, extra); g.addToInventory(it); return g.player.inv.find((x) => x.type === type); };

// ---------- spill ----------
// What a turn of waiting leaves in the lantern, so the spill's own cost can be read.
const oilAfterWait = (seed) => { const t = hall(seed); t.wait(); return t.player.oil; };

test('spill: 60 oil makes 2 oil tiles, takes a turn, and teaches Spilt oil', () => {
  const g = hall(), p = g.player;
  assert.deepEqual(SPILL, { oil: 60, tiles: 2 });
  const turn = g.s.turn;
  assert.equal(g.spillOil(), 2);
  assert.equal(p.oil, oilAfterWait() - 60, '60 oil, on top of a turn of burning');
  assert.equal(g.s.turn, turn + 1, 'a turn passes');
  assert.equal(g.surfaceAt(p.x, p.y), 'oil', 'your own tile');
  assert.equal(g.surfaceCount('oil'), 2);
  const fx = g.fx.find((e) => e.t === 'spill');
  assert.ok(fx && fx.cells.length === 2, 'a spill effect');
  assert.ok(SOUNDS[FX_SOUNDS.spill], 'it has a sound');
  assert.ok(g.s.log.some((l) => /Spilt oil/.test(l.text)), 'the Lore entry is found');
});

test('spill: the second tile is the one nearest the closest monster in sight', () => {
  const g = hall(), p = g.player;
  quiet(g, 'goblin', p.x + 2, p.y - 2);
  g.afterMove();
  assert.ok(g.visibleMonsters().length, 'in sight');
  g.spillOil();
  assert.equal(g.surfaceAt(p.x + 1, p.y - 1), 'oil', 'towards the goblin');
  // A second spill on the same spot soaks fresh cells, not the same ones again.
  g.spillOil();
  assert.equal(g.surfaceCount('oil'), 4);
});

test('spill takes a turn: a monster awake beside you gets its move, so one spill a turn', () => {
  const g = hall(), p = g.player;
  const m = quiet(g, 'goblin', p.x + 4, p.y);
  m.hunting = true;
  g.afterMove();
  const before = [m.x, m.y], turn = g.s.turn;
  assert.equal(g.spillOil(), 2);
  assert.equal(g.s.turn, turn + 1);
  assert.notDeepEqual([m.x, m.y], before, 'the goblin moved while you poured');
});

test('a refused spill costs no time', () => {
  const g = hall(), p = g.player;
  p.status.burning = 3;
  const turn = g.s.turn, rng = g.rng.s;
  assert.equal(g.spillOil(), 0);
  assert.equal(g.s.turn, turn); assert.equal(g.rng.s, rng);
});

test('spill: refused with no lantern in hand, on fire, low on oil, in Emberwell; nothing is spent', () => {
  const g = hall(), p = g.player;
  const tryIt = () => { const o = p.oil; const n = g.spillOil(); assert.equal(n, 0); assert.equal(p.oil, o, 'no oil spent'); assert.equal(g.surfaceCount('oil'), 0); };
  p.status.burning = 3; tryIt(); delete p.status.burning;
  p.oil = SPILL.oil / SPILL.tiles; tryIt(); p.oil = 900;
  p.noLantern = true; tryIt(); p.noLantern = false;
  const lv = g.level;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) lv.tiles[idx(lv, p.x + dx, p.y + dy)] = T.WATER;
  tryIt();
  const town = new Game(reg).newRun('spill-town', 'wanderer');
  assert.equal(town.s.depth, 0);
  const o = town.player.oil;
  assert.equal(town.spillOil(), 0); assert.equal(town.player.oil, o);
});

test('spill: with room for one cell it lays one and costs half', () => {
  const g = hall(), p = g.player, lv = g.level;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) lv.tiles[idx(lv, p.x + dx, p.y + dy)] = T.WALL;
  const t = hall(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) t.level.tiles[idx(t.level, t.player.x + dx, t.player.y + dy)] = T.WALL;
  t.wait();
  assert.equal(g.spillOil(), 1);
  assert.equal(p.oil, t.player.oil - SPILL.oil / SPILL.tiles);
});

test('spill: a monster walking through it alight sets it burning (it waits for a spark)', () => {
  const g = hall(), p = g.player;
  const m = quiet(g, 'goblin', p.x + 3, p.y);
  g.afterMove();
  g.spillOil();
  const cell = [p.x + 1, p.y];
  assert.equal(g.surfaceAt(...cell), 'oil');
  g.player.x -= 3; g.afterMove();
  m.status.burning = 5; m.x = cell[0]; m.y = cell[1]; m.asleep = true; m.status.asleep = 99;
  g.wait();
  assert.equal(g.surfaceAt(...cell), 'fire');
});

test('spill: the oil survives a save and load, and play goes on the same', () => {
  const g = hall();
  g.spillOil();
  const save = JSON.parse(JSON.stringify(g));
  const h = new Game(reg, save);
  assert.deepEqual(h.level.surf, g.level.surf);
  assert.deepEqual(h.level.surfT, g.level.surfT);
  for (let i = 0; i < 5; i++) { g.wait(); h.wait(); }
  assert.deepEqual(h.level.surf || null, g.level.surf || null);
  assert.equal(h.player.oil, g.player.oil);
  assert.equal(h.rng.s, g.rng.s);
});

// ---------- the thrown flask ----------
test('a thrown flask keeps its 3x3 2d4 burst and 3 turns of burning, and leaves the 3x3 burning', () => {
  const g = hall(), p = g.player, lv = g.level;
  assert.equal(FLASK.r, 1);
  const tx = p.x + 4, ty = p.y;
  const a = quiet(g, 'goblin', tx, ty), b = quiet(g, 'goblin', tx + 1, ty + 1), c = quiet(g, 'goblin', tx + 2, ty);
  lv.tiles[idx(lv, tx - 1, ty + 1)] = T.WATER;
  g.afterMove();
  const flask = give(g, 'oil', { qty: 2 });
  assert.ok(g.throwItem(flask.id, tx, ty));
  for (const m of [a, b]) {
    assert.ok(m.hp < 500, 'burst damage');
    assert.ok(m.hp >= 500 - 8 - 6, 'about 2d4 (and a turn of burning at most)');
    assert.ok(m.status.burning > 0, 'set alight');
  }
  assert.equal(c.hp, 500, 'outside the 3x3: no burst');
  let burning = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const k = g.surfaceAt(tx + dx, ty + dy);
    if (dx === -1 && dy === 1) { assert.equal(k, null, 'water does not burn'); continue; }
    assert.equal(k, 'fire', `${dx},${dy} burns`);
    const t = lv.surfT[idx(lv, tx + dx, ty + dy)];
    assert.ok(t >= 1 && t <= FLASK.turns[1], `a few turns (${t})`);
    burning++;
  }
  assert.equal(burning, 8);
  assert.equal(g.surfaceAt(tx + 2, ty), null, 'only the 3x3');
  for (let i = 0; i < FLASK.turns[1] + 1; i++) g.wait();
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) assert.notEqual(g.surfaceAt(tx + dx, ty + dy), 'fire', 'burnt out');
});

test('a thrown flask lights the oil in its 3x3, which burns its own (longer) time and runs on', () => {
  const g = hall(), p = g.player, lv = g.level;
  const tx = p.x + 5, ty = p.y;
  for (let x = tx; x <= tx + 4; x++) g.addSurface(x, ty, 'oil');
  const flask = give(g, 'oil', { qty: 1 });
  g.throwItem(flask.id, tx, ty);
  assert.equal(g.surfaceAt(tx, ty), 'fire');
  assert.ok(lv.surfT[idx(lv, tx, ty)] >= FIRE.onOil[0] - 1, 'oil burns its own time (less the turn the throw took)');
  g.wait(); g.wait();
  assert.equal(g.surfaceAt(tx + 3, ty), 'fire', 'and runs along the slick');
});

// ---------- the tinderstick ----------
test('the tinderstick: stacks, is sold by Wenna, and lights the tile it lands on', () => {
  const d = reg.item.tinder;
  assert.ok(d && d.kind === 'tool' && d.stack && d.freq > 0 && d.thrown && d.lands, 'a stacking thrown tool found in loot');
  assert.ok([].concat(d.shop).includes('general'), 'Wenna sells them');
  const g = hall(), p = g.player;
  give(g, 'tinder', { qty: 2 }); give(g, 'tinder', { qty: 3 });
  const it = p.inv.find((x) => x.type === 'tinder');
  assert.equal(it.qty, 5, 'one stack');
  assert.equal(p.inv.filter((x) => x.type === 'tinder').length, 1);
  // Bare floor: a short fire.
  assert.ok(g.throwItem(it.id, p.x + 3, p.y));
  assert.equal(g.surfaceAt(p.x + 3, p.y), 'fire');
  assert.equal(g.level.surfT[idx(g.level, p.x + 3, p.y)], TINDER.bare - 1, 'TINDER.bare turns, one gone with the throw');
  assert.ok(g.s.log.some((l) => l.text === d.lands), 'its own landing line, not "shatters"');
  assert.ok(g.fx.some((e) => e.t === 'ignite'), 'an effect with a sound');
  assert.ok(!g.s.items.some((x) => x.type === 'tinder'), 'it burns away');
  assert.equal(it.qty, 4);
  // Oil: it catches and burns its full time.
  g.addSurface(p.x + 3, p.y + 3, 'oil');
  g.throwItem(it.id, p.x + 3, p.y + 3);
  assert.equal(g.surfaceAt(p.x + 3, p.y + 3), 'fire');
  assert.ok(g.level.surfT[idx(g.level, p.x + 3, p.y + 3)] >= FIRE.onOil[0] - 1);
  // Water: it hisses out (and still makes a sound).
  water(g, p.x - 3, p.y, p.x - 3, p.y);
  g.fx.length = 0;
  g.throwItem(it.id, p.x - 3, p.y);
  assert.equal(g.surfaceAt(p.x - 3, p.y), null);
  assert.ok(g.fx.some((e) => FX_SOUNDS[e.t] && e.t === 'smoke'), 'a hiss');
  // Using it from the pack only explains; it is not spent.
  const q = it.qty;
  assert.equal(g.useItem(it.id), false);
  assert.equal(it.qty, q);
});

test('the tinderstick is on Wenna\'s shelves in town', () => {
  const g = new Game(reg).newRun('tinder-town', 'wanderer');
  const stock = g.s.town?.stock?.general || [];
  const t = stock.find((x) => x.type === 'tinder');
  assert.ok(t && t.qty >= 6, 'six or more');
});

// ---------- lightning in water ----------
test('lightning: a bolt into water runs to everything else in the same water at half strength', () => {
  const g = hall(), p = g.player;
  water(g, 32, 18, 37, 22);
  const a = quiet(g, 'goblin', 33, 20), b = quiet(g, 'goblin', 35, 21), dry = quiet(g, 'goblin', 39, 20);
  g.afterMove();
  g.damage(a, 10, 'lightning', p);
  assert.equal(a.hp, 490, 'the struck one takes the blow once');
  assert.equal(b.hp, 500 - Math.round(10 * CONDUCT.frac), 'the other in the water takes half');
  assert.equal(dry.hp, 500, 'on dry floor: nothing');
  const fx = g.fx.find((e) => e.t === 'conduct');
  assert.ok(fx && fx.cells.length > 5, 'the water lights up');
  assert.ok(SOUNDS[FX_SOUNDS.conduct], 'it has a sound');
  assert.ok(g.s.log.some((l) => /Conduction/.test(l.text)), 'Conduction is learnt');
  // Once a turn per creature: a second strike this turn does not shock b again.
  g.damage(a, 10, 'lightning', p);
  assert.equal(b.hp, 495);
  // Fire in water does nothing of the sort.
  g.damage(a, 10, 'fire', p);
  assert.equal(b.hp, 495);
});

test('lightning: it reaches you if you stand in the same water, and not across dry ground or past its reach', () => {
  const g = hall(), p = g.player;
  water(g, 28, 18, 40, 22); // you stand in it at (30, 20)
  water(g, 44, 18, 48, 22); // a separate pool
  const a = quiet(g, 'goblin', 34, 20), far = quiet(g, 'goblin', 46, 20);
  g.afterMove();
  assert.equal(g.shockReachesYou([a]), true);
  assert.equal(g.shockReachesYou([far]), false);
  const hp = p.hp;
  g.damage(a, 12, 'lightning', p);
  assert.equal(p.hp, hp - 6, 'you take half');
  assert.ok(g.s.log.some((l) => /carries the shock to you/.test(l.text)));
  assert.equal(far.hp, 500, 'the other pool is dry ground away');
  // Reach: a long channel carries it CONDUCT.reach steps and no further.
  const h = hall('reach');
  water(h, 20, 30, 40, 30);
  const s = quiet(h, 'goblin', 20, 30), near = quiet(h, 'goblin', 20 + CONDUCT.reach, 30), past = quiet(h, 'goblin', 21 + CONDUCT.reach, 30);
  h.damage(s, 10, 'lightning', h.player);
  assert.equal(near.hp, 495);
  assert.equal(past.hp, 500);
});

test('lightning: the storm scroll and the wands carry the shock flag; the zap warning asks shockReachesYou', () => {
  for (const id of ['s_lightning', 'w_sparks', 'w_lightning']) assert.ok(reg.item[id].shock, id);
  const g = hall(), p = g.player;
  water(g, 36, 17, 44, 23);
  const a = quiet(g, 'goblin', 38, 20), b = quiet(g, 'goblin', 41, 20);
  g.afterMove();
  const w = give(g, 'w_lightning', { charges: 3 }); g.identify('w_lightning');
  const before = b.hp;
  g.zapWand(w.id, a.x, a.y);
  assert.ok(b.hp < before);
});

// ---------- teaching, the bot ----------
test('teaching: p is in the keymap words, and the spill and conduct hints fire when they should', () => {
  assert.match(KEY_TEXT.spill, /60 oil/);
  assert.match(KEY_TEXT.spill, /Takes a turn/, 'the keys tab says it takes a turn (group 5)');
  const g = hall(), p = g.player;
  const spill = HINTS.find((h) => h.id === 'spill'), conduct = HINTS.find((h) => h.id === 'conduct');
  assert.equal(spill.key, 'p');
  assert.match(spill.text, /takes a turn/); assert.doesNotMatch(spill.text, /no time/);
  // The docs too: no `p` ... no time left in README or MODDING (the review found README's tour still said so).
  for (const f of ['README.md', 'MODDING.md']) {
    const text = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
    assert.doesNotMatch(text, /\(`p`[^)]*no time\)/, `${f}: spill is not free`);
  }
  assert.match(readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8'), /Cells already oil, grease or fire are skipped/, 'the SPILL row names grease');
  assert.equal(spill.when(g, { t: 'tick' }), false, 'no tinderstick yet');
  give(g, 'tinder', { qty: 1 });
  assert.equal(spill.when(g, { t: 'tick' }), true);
  assert.equal(conduct.when(g, { t: 'tick' }), false, 'dry feet');
  water(g, 28, 18, 34, 22);
  const m = quiet(g, 'goblin', 33, 20); m.hunting = true;
  give(g, 'w_sparks', { charges: 2 }); g.identify('w_sparks');
  g.afterMove();
  assert.equal(conduct.when(g, { t: 'tick' }), true);
});

test('the bot still throws flasks, and does not zap lightning into the water it stands in', () => {
  const g = hall(), p = g.player;
  const bot = new Bot(g);
  const ogre = g.spawn('ogre', p.x + 4, p.y, { hunting: true });
  give(g, 'oil', { qty: 4 });
  g.afterMove();
  assert.ok(bot.throwAt(ogre, 300), 'a flask at the ogre');
  assert.equal(g.surfaceAt(ogre.x, ogre.y), 'fire', 'and its oil burns');
  // In water with the target: no lightning.
  const h = hall('bot-water'), q = h.player;
  water(h, 28, 18, 38, 22);
  const hb = new Bot(h);
  const o2 = h.spawn('ogre', q.x + 4, q.y, { hunting: true });
  give(h, 'w_lightning', { charges: 3 }); h.identify('w_lightning');
  h.afterMove();
  assert.equal(hb.zapWith('w_lightning', o2), false, 'it would come back');
  h.level.tiles[idx(h.level, q.x, q.y)] = T.FLOOR;
  for (let y = 18; y <= 22; y++) h.level.tiles[idx(h.level, q.x + 1, y)] = T.FLOOR;
  h.level.version++; h.afterMove();
  assert.ok(hb.zapWith('w_lightning', o2), 'from dry ground it zaps');
});

// ---------- review fixes (r4) ----------
test('fire laid long after the last surfaces went is not wiped by a stale clock (flask, spill)', () => {
  const g = hall('stale'), p = g.player, lv = g.level;
  g.addSurface(p.x + 6, p.y, 'fire', 2);
  for (let i = 0; i < 40 && lv.surf; i++) g.wait(); // the fire, then any smoke it left
  assert.equal(lv.surf, undefined, 'the layers dropped');
  assert.equal(lv.surfTurn, undefined, 'and the clock with them');
  for (let i = 0; i < 30; i++) g.wait();
  const flask = give(g, 'oil', { qty: 1 });
  assert.ok(g.throwItem(flask.id, p.x + 4, p.y));
  assert.equal(g.surfaceCount('fire'), 9, 'the whole 3x3 still burns after the throw');
  for (let i = 0; i < 40 && lv.surf; i++) g.wait();
  assert.equal(lv.surf, undefined);
  for (let i = 0; i < 50; i++) g.wait();
  assert.equal(g.spillOil(), 2);
  g.wait();
  assert.equal(g.surfaceAt(p.x, p.y), 'oil', 'the spilt oil is still there a turn later');
});

test('townsfolk never catch fire from burning ground (as they step out of a splash)', () => {
  const g = new Game(reg).newRun('town-fire', 'wanderer');
  assert.equal(g.s.depth, 0);
  const folk = g.s.monsters.filter((m) => m.hp > 0 && g.mdef(m).townsfolk);
  assert.ok(folk.length, 'townsfolk about');
  let lit = 0;
  for (const m of folk) if (g.addSurface(m.x, m.y, 'fire', 5) === 'fire') lit++;
  assert.ok(lit, 'fire under them');
  g.tickSurfaces();
  for (const m of folk) assert.ok(!m.status.burning, `${m.type} is not alight`);
  for (let i = 0; i < 6; i++) g.wait();
  for (const m of folk) assert.ok(m.hp > 0, `${m.type} lives`);
});

test('a bone cage clears the oil and fire on the cells it fills', () => {
  const g = hall('cage'), p = g.player;
  g.addSurface(p.x + 3, p.y, 'oil'); g.addSurface(p.x + 3, p.y + 1, 'fire');
  const cage = g.raiseCage(null, [[p.x + 3, p.y], [p.x + 3, p.y + 1]]);
  assert.ok(cage && cage.cells.length === 2);
  assert.equal(g.level.tiles[idx(g.level, p.x + 3, p.y)], T.PILLAR);
  assert.equal(g.surfaceAt(p.x + 3, p.y), null);
  assert.equal(g.surfaceAt(p.x + 3, p.y + 1), null);
  assert.equal(g.level.fireN || 0, 0, 'the fire count goes down too');
});

test('spill with a fraction of a cell\'s oil over the line says there is too little oil', () => {
  const g = hall(), p = g.player;
  p.oil = SPILL.oil / SPILL.tiles + 0.6;
  assert.ok(g.spillRefusal(), 'refused up front');
  assert.equal(g.spillOil(), 0);
  assert.match(g.s.log.at(-1).text, /not enough oil/);
  assert.equal(p.oil, SPILL.oil / SPILL.tiles + 0.6);
  p.oil = SPILL.oil / SPILL.tiles + 1;
  assert.equal(g.spillOil(), 1, 'one cell\'s worth and 1 to keep: one cell');
});

test('the spill words read SPILL, and the spill hint stays quiet once you have spilt oil', () => {
  const was = SPILL.oil;
  try { SPILL.oil = 90; assert.match(KEY_TEXT.spill, /90 oil/); assert.match(HINTS.find((h) => h.id === 'spill').text, /90 oil/); } finally { SPILL.oil = was; }
  const g = hall(), spill = HINTS.find((h) => h.id === 'spill');
  give(g, 'tinder', { qty: 1 });
  assert.equal(spill.when(g, { t: 'tick' }), true);
  g.spillOil();
  assert.ok(g.loreKnown('spill'));
  assert.equal(spill.when(g, { t: 'tick' }), false, 'you know it now');
});

test('a tinderstick on bare floor says "flares" once', () => {
  const g = hall(), p = g.player;
  const it = give(g, 'tinder', { qty: 1 });
  g.s.log.length = 0;
  g.throwItem(it.id, p.x + 3, p.y);
  assert.equal(g.s.log.filter((l) => /flares/.test(l.text)).length, 1);
  assert.ok(g.s.log.some((l) => /floor under it catches/.test(l.text)));
});

test('lightning: a creature struck directly is not shocked again through the water that turn', () => {
  const g = hall(), p = g.player;
  water(g, 32, 18, 37, 22);
  const a = quiet(g, 'goblin', 33, 20), b = quiet(g, 'goblin', 35, 21);
  g.afterMove();
  g.damage(a, 10, 'lightning', p); // a 490, b 495
  g.damage(b, 10, 'lightning', p); // b struck: a was the first target this turn
  assert.equal(a.hp, 490, 'a takes nothing back from b');
  assert.equal(b.hp, 485);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
