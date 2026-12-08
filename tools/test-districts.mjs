#!/usr/bin/env node
// Tests for the district spine: districts cover every depth, seeded street
// names, the Cellarways generator, generator dispatch and fallback, ecology
// bias, unique bands and the arrival card. Run with: node tools/test-districts.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, MAX_DEPTH, buildRegistry } from '../src/game.js';
import { generateLevel, distanceMap, idx } from '../src/mapgen.js';
import { T, walkable } from '../src/tiles.js';
import { Rng, hashSeed } from '../src/rng.js';
import { DISTRICTS, districtAt } from '../src/data/districts.js';
import { depthName, districtLook } from '../src/districts.js';
import { makeRegistry } from './sim.mjs';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
}
const quiet = (fn) => { const e = console.error; console.error = () => {}; try { return fn(); } finally { console.error = e; } };

// Every walkable tile reachable from the start, and the stairs among them.
function sound(lv) {
  const d = distanceMap(lv, lv.start.x, lv.start.y);
  for (let i = 0; i < lv.tiles.length; i++) if (walkable(lv.tiles[i]) && d[i] < 0) return `cut off at ${i % lv.w},${(i / lv.w) | 0}`;
  if (lv.stairs && d[idx(lv, lv.stairs.x, lv.stairs.y)] < 0) return 'stairs unreachable';
  return null;
}

test('districts: every depth 1-15 has exactly one district, in order, and the town has none', () => {
  const g = new Game(reg).newRun('cover');
  assert.equal(g.districtFor(0), null);
  let last = -1;
  for (let d = 1; d <= MAX_DEPTH; d++) {
    const owners = DISTRICTS.filter((x) => d >= x.depths[0] && d <= x.depths[1]);
    assert.equal(owners.length, 1, `depth ${d} has ${owners.length} districts`);
    const at = DISTRICTS.indexOf(owners[0]);
    assert.ok(at >= last, 'districts run top to bottom');
    last = at;
    assert.equal(g.districtFor(d).id, owners[0].id);
  }
  assert.deepEqual(DISTRICTS.map((d) => d.id), ['cellarways', 'chandlers', 'bellwater', 'wickworks', 'nave', 'rootward', 'hall']);
  assert.deepEqual(DISTRICTS.map((d) => d.ambience), ['drip', 'tallow', 'canal', 'forge', 'choir', 'roots', 'warden']);
  assert.equal(districtAt(16), null);
});

test('names: stable for a seed, unique within a district, the hall is always the hall', () => {
  for (let s = 0; s < 300; s++) {
    const seed = `names-${s}`;
    const names = {};
    for (let d = 1; d <= MAX_DEPTH; d++) {
      const n = depthName(seed, d);
      assert.equal(n, depthName(seed, d), 'stable');
      assert.ok(n && !/undefined/.test(n), n);
      const id = districtAt(d).id;
      (names[id] ||= []).push(n);
    }
    for (const [id, list] of Object.entries(names)) assert.equal(new Set(list).size, list.length, `${seed} ${id}: ${list}`);
    assert.equal(depthName(seed, 15), 'The Warden’s Hall');
  }
  // Different seeds give different streets (most of the time).
  const sevens = new Set(Array.from({ length: 40 }, (_, i) => depthName(`v-${i}`, 7)));
  assert.ok(sevens.size > 15, `only ${sevens.size} different names at depth 7`);
  // The words come from the district's own tables.
  assert.ok(/Brine|Lock|Tide|Ferry|Toll/.test(depthName('x', 7)));
  assert.ok(/Tallow|Wick|Rush|Snuff|Taper/.test(depthName('x', 4)));
});

test('names: naming draws nothing from the game rng', () => {
  const a = new Game(reg).newRun('rng-a'), b = new Game(reg).newRun('rng-a');
  for (let d = 1; d <= 14; d++) a.placeName(d);
  a.enterLevel(1); b.enterLevel(1);
  assert.equal(a.rng.s, b.rng.s);
  assert.deepEqual(a.level.tiles, b.level.tiles);
});

test('cellarways: 200 seeds connected, stairs reachable, the shape is right', () => {
  const district = districtAt(1);
  let cellars = 0, arches = 0, casks = 0;
  for (let s = 0; s < 200; s++) {
    for (const depth of [1, 2]) {
      const lv = generateLevel(new Rng(hashSeed(`cellar-${s}-${depth}`)), depth, MAX_DEPTH, reg, district);
      assert.equal(sound(lv), null, `seed ${s} depth ${depth}`);
      assert.ok(lv.stairs, 'has stairs down');
      assert.equal(lv.tiles[idx(lv, lv.start.x, lv.start.y)], T.UPSTAIRS);
      if (lv.kind !== 'cellars') continue;
      cellars++;
      assert.ok(lv.rooms.length >= 6, `only ${lv.rooms.length} cellars`);
      for (const t of lv.tiles) { if (t === T.CELLAR_ARCH) arches++; if (t === T.CASK) casks++; }
      // Start and stairs are a fair walk apart.
      const d = distanceMap(lv, lv.start.x, lv.start.y);
      assert.ok(d[idx(lv, lv.stairs.x, lv.stairs.y)] >= 15, 'stairs not right next to the start');
    }
  }
  assert.ok(cellars >= 390, `only ${cellars} of 400 used the generator`);
  assert.ok(arches / cellars > 15, 'arches between the cellars');
  assert.ok(casks / cellars > 5, 'casks against the walls');
});

test('cellarways: arches have a wall on each side, casks block the way and the view', () => {
  const lv = generateLevel(new Rng(hashSeed('arch')), 1, MAX_DEPTH, reg, districtAt(1));
  let n = 0;
  for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) {
    if (lv.tiles[idx(lv, x, y)] !== T.CELLAR_ARCH) continue;
    n++;
    const wallLR = lv.tiles[idx(lv, x - 1, y)] === T.WALL && lv.tiles[idx(lv, x + 1, y)] === T.WALL;
    const wallUD = lv.tiles[idx(lv, x, y - 1)] === T.WALL && lv.tiles[idx(lv, x, y + 1)] === T.WALL;
    assert.ok(wallLR || wallUD, `arch at ${x},${y} is set in a wall`);
  }
  assert.ok(n > 5);
  assert.equal(walkable(T.CELLAR_ARCH), true);
  assert.equal(walkable(T.CASK), false);
});

test('generateLevel: the old four-argument call still works', () => {
  for (let d = 1; d <= MAX_DEPTH; d++) {
    const lv = generateLevel(new Rng(hashSeed(`old-${d}`)), d, MAX_DEPTH, reg);
    assert.equal(sound(lv), null, `depth ${d}`);
    assert.ok(['rooms', 'caves', 'hall'].includes(lv.kind), lv.kind);
  }
  const lv = generateLevel(new Rng(5), 3, MAX_DEPTH);
  assert.equal(sound(lv), null);
});

test('generators: a bad generator falls back to rooms; a mod can replace one', () => {
  const mk = (gen) => buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [{ name: 't', setup(api) { api.addGenerator('cellarways', gen); } }]);
  const d1 = districtAt(1);
  for (const gen of [() => null, () => { throw new Error('boom'); }, (rng, depth, ctx) => ctx.blank(depth, 'broken')]) {
    const lv = quiet(() => generateLevel(new Rng(9), 1, MAX_DEPTH, mk(gen), d1));
    assert.equal(lv.kind, 'rooms');
    assert.equal(sound(lv), null);
  }
  // A one-room generator, made with the ctx helpers.
  const oneRoom = (rng, depth, ctx) => {
    const lv = ctx.blank(depth, 'hut');
    const r = { x: 10, y: 10, w: 30, h: 12 };
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) lv.tiles[y * lv.w + x] = T.FLOOR;
    lv.rooms = [{ ...r, cx: 25, cy: 16 }];
    lv.start = { x: 12, y: 16 };
    return lv;
  };
  const lv = generateLevel(new Rng(9), 1, MAX_DEPTH, mk(oneRoom), d1);
  assert.equal(lv.kind, 'hut');
  assert.equal(sound(lv), null);
  assert.ok(lv.stairs && lv.stairs.x > 30, 'stairs at the far end');
  // A district with no generator registered for its gen id uses rooms or caves.
  const bw = districtAt(7);
  for (let s = 0; s < 10; s++) {
    const l2 = generateLevel(new Rng(s + 1), 7, MAX_DEPTH, reg, bw);
    assert.ok(['rooms', 'caves'].includes(l2.kind) || reg.generators[bw.gen]);
  }
});

test('conditions: themed levels take their theme from the district', () => {
  const seen = {};
  for (let s = 0; s < 400; s++) {
    const depth = 3 + (s % 3); // the Chandlers' Ward: ruined
    const lv = generateLevel(new Rng(hashSeed(`cond-${s}`)), depth, MAX_DEPTH, reg, districtAt(depth));
    if (lv.theme) seen[lv.theme] = (seen[lv.theme] || 0) + 1;
  }
  assert.deepEqual(Object.keys(seen), ['ruined']);
  assert.ok(seen.ruined > 60 && seen.ruined < 220, `ruined ${seen.ruined} of 400`);
});

test('ecology: shamblers are far more common in Bellwater than in the Chandlers’ Ward', () => {
  const count = (depth) => {
    const g = new Game(reg).newRun(`eco-${depth}`);
    g.enterLevel(depth);
    let n = 0;
    for (let k = 0; k < 300; k++) {
      g.s.monsters = []; g.s.items = [];
      g.populate();
      n += g.s.monsters.filter((m) => m.type === 'shambler').length;
    }
    return n;
  };
  const four = count(4), seven = count(7);
  assert.ok(seven > four * 3, `depth 7: ${seven}, depth 4: ${four}`);
});

test('uniques: each lives in one district’s band and only turns up there', () => {
  const bands = { grisk: [3, 5], tollan: [6, 8], motherwick: [9, 10], hollowglass: [11, 12], velvetcap: [13, 14] };
  for (const [id, band] of Object.entries(bands)) {
    assert.deepEqual(reg.monster[id].depth, band, id);
    assert.equal(districtAt(band[0]).id, districtAt(band[1]).id, `${id} spans one district`);
  }
  for (let s = 0; s < 12; s++) {
    const g = new Game(reg).newRun(`uniq-${s}`);
    for (let d = 1; d <= 14; d++) {
      g.enterLevel(d);
      for (const m of g.s.monsters) {
        const b = bands[m.type];
        if (b) assert.ok(d >= b[0] && d <= b[1], `${m.type} on depth ${d}`);
      }
    }
    for (const [id, d] of Object.entries(g.legend().spawned)) if (bands[id]) assert.ok(d >= bands[id][0] && d <= bands[id][1], `${id} rolled on ${d}`);
  }
});

test('arrival: levels are named, the card shows once, messages name the place', () => {
  const g = new Game(reg).newRun('arrive');
  g.fx = [];
  g.enterLevel(1);
  const name1 = g.depthName(1);
  assert.equal(g.level.district, 'cellarways');
  assert.equal(g.level.name, name1);
  assert.equal(g.district().id, 'cellarways');
  const card = g.fx.find((e) => e.t === 'card');
  assert.ok(card, 'card on first arrival');
  assert.equal(card.title, 'THE CELLARWAYS');
  assert.equal(card.sub, name1);
  assert.equal(card.depth, 1);
  assert.ok(card.line.includes('pantry'));
  assert.ok(g.s.log.some((l) => l.text.includes(`This is ${name1}.`)));
  assert.ok(g.s.log.some((l) => l.text.startsWith('Wine vaults')), 'district lore on its first depth');
  g.enterLevel(2);
  const name2 = g.depthName(2);
  assert.ok(g.s.log.some((l) => l.text === `You descend to ${name2}.`));
  assert.equal(g.s.log.filter((l) => l.text.startsWith('Wine vaults')).length, 1, 'no lore on the second depth');
  g.fx = [];
  g.enterLevel(1, { arrive: 'up' });
  assert.ok(!g.fx.some((e) => e.t === 'card'), 'no card on a kept level');
  assert.equal(g.s.log[g.s.log.length - 1].text.startsWith(`You climb back up to ${name1}.`) || g.s.log.some((l) => l.text === `You climb back up to ${name1}.`), true);
  g.enterLevel(3);
  assert.ok(g.s.log.some((l) => l.text.startsWith('Narrow streets of tallow works')));
  assert.equal(g.district().id, 'chandlers');
  assert.equal(g.placeName(3), `${g.depthName(3)} (depth 3)`);
  assert.equal(g.placeName(0), 'Emberwell');
  g.enterLevel(0);
  assert.equal(g.district(), null);
  const sum = g.summary();
  assert.equal(sum.deepestName, g.depthName(3));
});

test('save and load keep the level’s name and district', () => {
  const g = new Game(reg).newRun('saved');
  g.enterLevel(1); g.enterLevel(2);
  const name = g.level.name;
  const h = new Game(reg, JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(h.level.name, name);
  assert.equal(h.level.district, 'cellarways');
  assert.equal(h.depthName(1), g.depthName(1));
  h.enterLevel(1, { arrive: 'up' });
  assert.equal(h.level.name, g.depthName(1));
});

test('death and victory messages name the place', () => {
  const g = new Game(reg).newRun('dies');
  g.enterLevel(1); g.enterLevel(2);
  g.damage(g.player, 999, 'melee', null);
  assert.ok(g.s.over);
  assert.ok(g.s.log.some((l) => l.text === `You die in ${g.placeName(2)}...`));
});

test('render palette: floors and walls blend with the district; other tiles keep their colours', () => {
  const look = { bg: '#24201c', bgc: [36, 32, 28], fgc: [92, 82, 72] };
  const lv = { depth: 7, district: 'bellwater' };
  const f = districtLook(lv, T.FLOOR, look);
  assert.notDeepEqual(f.fgc, look.fgc);
  assert.ok(f.fgc[2] > look.fgc[2], 'bluer in Bellwater');
  assert.equal(districtLook(lv, T.STAIRS, look), look);
  assert.equal(districtLook({ depth: 0, district: 'town' }, T.FLOOR, look), look);
});

// --- Regression tests for the review fixes. ---

test('cellarways: the generator itself always makes a sound level (no silent fallback to rooms)', () => {
  const real = reg.generators.cellarways;
  const r2 = { ...reg, generators: { ...reg.generators } };
  let calls = 0, bad = [];
  r2.generators.cellarways = (rng, depth, ctx) => {
    const lv = real(rng, depth, ctx);
    calls++;
    if (!lv) bad.push('null');
    else { const why = sound(lv); if (why) bad.push(why); }
    return lv;
  };
  const district = districtAt(1);
  for (let s = 0; s < 600; s++) for (const depth of [1, 2]) generateLevel(new Rng(hashSeed(`raw-${s}-${depth}`)), depth, MAX_DEPTH, r2, district);
  assert.ok(calls >= 800, `generator called only ${calls} times`);
  assert.equal(bad.length, 0, `${bad.length} of ${calls} raw cellarways levels were unsound: ${bad.slice(0, 3)}`);
});

test('ecology: every multiplier can fire (the monster lives at some depth of its district)', () => {
  const byId = Object.fromEntries(MONSTERS.map((m) => [m.id, m]));
  for (const d of DISTRICTS) for (const id of Object.keys(d.ecology || {})) {
    const m = byId[id];
    assert.ok(m, `${d.id}: no monster '${id}'`);
    assert.ok(m.depth[0] <= d.depths[1] && m.depth[1] >= d.depths[0], `${d.id}: ${id} lives at ${m.depth}, never in ${d.depths}`);
  }
});

test('names: no clumsy joins, and no street is called an Undercroft', () => {
  for (let s = 0; s < 1500; s++) for (let d = 1; d <= 14; d++) {
    const n = depthName(`join-${s}`, d);
    assert.ok(!/(.)\1\1/i.test(n), `triple letter in ${n}`);
    assert.ok(!/[a-z](deep|steps)\b/.test(n), `joined ${n}`);
    assert.ok(!/undercroft/i.test(n), n);
    for (const w of n.split(' ')) if (/[a-z]/.test(w[0]) === false && w.length > 1) {
      // A joined word's seam never doubles a letter ('Tolllane').
      for (const pl of ['way', 'gate', 'hold', 'yard', 'works', 'run', 'reach', 'row']) {
        if (w.endsWith(pl) && w.length > pl.length) assert.notEqual(w[w.length - pl.length - 1].toLowerCase(), pl[0], w);
      }
    }
  }
});

test('the hall: the card does not repeat its name, and sentences say "the Warden’s Hall"', () => {
  const g = new Game(reg).newRun('hall-name');
  g.fx = [];
  g.enterLevel(15);
  const card = g.fx.find((e) => e.t === 'card');
  assert.ok(card);
  assert.notEqual(card.title.toLowerCase(), card.sub.toLowerCase());
  assert.equal(card.sub, 'The Warden’s Hall');
  assert.equal(g.depthName(15), 'The Warden’s Hall');
  assert.equal(g.placeName(15), 'the Warden’s Hall (depth 15)');
  assert.ok(!g.s.log.some((l) => / The Warden’s Hall/.test(l.text)), 'no capital The mid-sentence');
});

test('depthName reads a kept level’s own name', () => {
  const g = new Game(reg).newRun('kept-name');
  g.enterLevel(1); g.enterLevel(2);
  assert.ok(g.s.levels[1]?.level, 'depth 1 kept');
  g.s.levels[1].level.name = 'Lamplit Row';
  assert.equal(g.depthName(1), 'Lamplit Row');
  assert.equal(g.placeName(1), 'Lamplit Row (depth 1)');
});

test('MODDING: the example generator does not use a reserved level kind', () => {
  const md = readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8');
  assert.ok(!/ctx\.blank\(depth, '(hall|caves)'\)/.test(md));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
