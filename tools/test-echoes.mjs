#!/usr/bin/env node
// Tests for echoes of the last night and the Codex (src/echoes.js,
// src/data/echoes.js, src/packs/echoes.js, src/ui-codex.js).
// Run with: node tools/test-echoes.mjs
import assert from 'node:assert/strict';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { emptyChronicle, advanceChronicle } from '../src/chronicle.js';
import { ECHO, ECHO_SCENES, ECHO_TEXT, CODEX, ARCHIVE } from '../src/data/echoes.js';
import { codexFound, chapterDone, nextPage, chapterPages, CODEX_DISTRICTS, sceneText, wayTo } from '../src/echoes.js';
import { DISTRICTS } from '../src/data/districts.js';
import { TOWN_PLOTS, TOWN_STALLS, STALL_SPARE } from '../src/mapgen.js';
import { makeRegistry } from './sim.mjs';
import { buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import mods from '../mods/index.js';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { codexTabHtml } = await import('../src/ui-codex.js');

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const chronWith = (over = {}) => ({ ...emptyChronicle(), ...over });
// A run on `seed` at the first depth (from `from`) that has an echo.
function withEcho(seed, opts = {}, from = 1) {
  const g = new Game(reg).newRun(seed, undefined, { chronicle: opts.chronicle || emptyChronicle(), ...(opts.daily ? { daily: true } : {}) });
  for (let d = from; d <= 14; d++) { g.enterLevel(d); if (g.level.lastNight) return g; }
  return null;
}
// Stand on the echo (or next to it) with the lantern at dial n.
function standAt(g, x, y, dial = 2) {
  const p = g.player;
  p.x = x; p.y = y;
  g.setDial(dial, true);
  g.lightDirty(); g.afterMove();
}
const play = (g) => { const e = g.level.lastNight; standAt(g, e.x, e.y); return e; };

test('the data: three scenes and three pages for each district from 1 to 14, ids unique', () => {
  const ds = DISTRICTS.filter((d) => d.depths[1] >= ECHO.depth[0] && d.depths[0] <= ECHO.depth[1]).map((d) => d.id);
  assert.deepEqual(ds, ['cellarways', 'chandlers', 'bellwater', 'wickworks', 'nave', 'rootward']);
  assert.deepEqual(CODEX_DISTRICTS, ds);
  for (const d of ds) {
    assert.equal(ECHO_SCENES[d].length, 3, d);
    assert.equal(chapterPages(d).length, 3, d);
    for (const s of ECHO_SCENES[d]) assert.match(s, /^\{Who\} /, `${d}: a scene starts with who`);
  }
  assert.equal(CODEX.length, 18);
  assert.equal(new Set(CODEX.map((p) => p.id)).size, 18);
  for (const p of CODEX) assert.ok(p.title && p.text.length > 60 && p.text.length < 400, p.id);
});

test('echoes are placed on some depths 1-14, never in town or the hall, and never change the level', () => {
  let levels = 0, with1 = 0;
  for (let k = 0; k < 12; k++) {
    const g = new Game(reg).newRun(`ech-place-${k}`);
    assert.ok(!g.level.lastNight, 'not in town');
    for (let d = 1; d <= 15; d++) {
      g.enterLevel(d);
      const e = g.level.lastNight;
      if (d === 15) { assert.ok(!e, 'not in the Warden’s hall'); continue; }
      levels++;
      if (!e) continue;
      with1++;
      const lv = g.level;
      assert.equal(lv.tiles[idx(lv, e.x, e.y)], T.FLOOR);
      assert.ok(e.path.length >= 1 && e.path[0][0] === e.x && e.path[0][1] === e.y, 'the walk starts on it');
      for (const [x, y] of e.path) assert.equal(lv.tiles[idx(lv, x, y)], T.FLOOR, 'the walk is on floor');
      assert.ok(['cache', 'warning', 'page'].includes(e.end));
      assert.equal(e.district, g.districtFor(d).id);
    }
  }
  const share = with1 / levels;
  assert.ok(share > ECHO.chance - 0.2 && share < ECHO.chance + 0.2, `about ${ECHO.chance} of levels: ${share.toFixed(2)}`);
  // Placing is on its own stream: the same seed and depth with and without it give the same tiles and game rng.
  const a = new Game(reg).newRun('ech-same'); a.enterLevel(4);
  const b = new Game(reg).newRun('ech-same'); b.placeLastNight = () => {}; b.enterLevel(4);
  assert.deepEqual([...a.level.tiles], [...b.level.tiles]);
  assert.equal(a.rng.s, b.rng.s);
});

test('only your own light at Open or brighter shows it: not Wick, not shuttered', () => {
  const g = withEcho('ech-see');
  const e = g.level.lastNight;
  const [nx, ny] = e.path[1] || [e.x, e.y];
  standAt(g, nx, ny, 1);
  assert.equal(g.lastNightShown(), false, 'Wick: radius 3');
  standAt(g, nx, ny, 0);
  assert.equal(g.lastNightShown(), false, 'shuttered');
  standAt(g, nx, ny, 2);
  if (nx !== e.x || ny !== e.y) {
    assert.equal(g.lastNightShown(), true, 'Open');
    assert.ok(g.s.log.some((l) => l.text === ECHO_TEXT.seen), 'the first sight is told');
    assert.equal(g.lastNightAt(e.x, e.y), e);
  }
});

test('stepping in plays it once; a cache leaves items where the walk ends', () => {
  let g = null;
  for (let k = 0; k < 40 && !g; k++) { const t = withEcho(`ech-cache-${k}`); if (t?.level.lastNight.end === 'cache') g = t; }
  assert.ok(g, 'a cache echo in 40 seeds');
  const items = g.s.items.length, e = play(g);
  assert.equal(e.played, true);
  assert.equal(g.lastNight(), null);
  const [ex, ey] = e.path[e.path.length - 1];
  const left = g.s.items.slice(items);
  assert.ok(left.length >= ECHO.cacheCount[0] && left.length <= ECHO.cacheCount[1]);
  assert.ok(left.every((it) => it.x === ex && it.y === ey && it.seen));
  assert.ok(g.s.log.some((l) => l.text === ECHO_TEXT.ends.cache));
  assert.ok(g.s.chronOut.some((x) => x.t === 'lore' && x.id === 'echo'), 'the Lore of Ruin entry');
  assert.ok(g.fx.some((f) => f.t === 'echoScene' && f.path.length === e.path.length), 'the scene for the renderer');
  // Standing there again does nothing more.
  const n = g.s.items.length; standAt(g, e.x, e.y); assert.equal(g.s.items.length, n);
});

test('a warning shows the traps near where it ends, or looks towards the strongest thing on the level', () => {
  let g = null;
  for (let k = 0; k < 40 && !g; k++) { const t = withEcho(`ech-warn-${k}`); if (t?.level.lastNight.end === 'warning') g = t; }
  assert.ok(g, 'a warning echo in 40 seeds');
  const lv = g.level, e = lv.lastNight, [ex, ey] = e.path[e.path.length - 1];
  // A trap near the end but out of your light (a trap in your light is spotted anyway), and one far off.
  let near = null;
  for (let dy = -ECHO.warnRadius; dy <= ECHO.warnRadius && !near; dy++) for (let dx = -ECHO.warnRadius; dx <= ECHO.warnRadius && !near; dx++) {
    const x = ex + dx, y = ey + dy;
    if (x > 0 && y > 0 && x < lv.w && y < lv.h && Math.hypot(x - e.x, y - e.y) > 7) near = { x, y };
  }
  assert.ok(near, 'a spot near the end, out of the light');
  lv.traps = [{ ...near, kind: 'dart', found: false }, { x: ex + 20, y: ey + 20, kind: 'dart', found: false }];
  play(g);
  assert.equal(lv.traps[0].found, true, 'the near trap');
  assert.equal(lv.traps[1].found, false, 'not the far one');
  assert.ok(g.s.log.some((l) => l.text === ECHO_TEXT.traps(1)));
  // No traps: it looks towards something.
  const h = withEcho(g.s.seed);
  h.level.traps = [];
  h.s.monsters = [];
  const [hx, hy] = h.level.lastNight.path.at(-1);
  h.spawn('ogre', hx + 5, hy, {});
  play(h);
  assert.ok(h.s.log.some((l) => l.text === ECHO_TEXT.ends.warningLooks('a deep ogre', 'east')), h.s.log.slice(-3).map((l) => l.text).join(' | '));
  assert.equal(wayTo(0, 0, 0, -3), 'north');
  assert.equal(wayTo(0, 0, -2, 2), 'south-west');
});

test('a page ending files the next page of its district; once the chapter is found, nothing new', () => {
  let seed = null;
  for (let k = 0; k < 60 && !seed; k++) { const t = withEcho(`ech-page-${k}`); if (t?.level.lastNight.end === 'page') seed = t.s.seed; }
  assert.ok(seed, 'a page echo in 60 seeds');
  const g = withEcho(seed), d = g.level.lastNight.district;
  play(g);
  const ev = g.s.chronOut.filter((x) => x.t === 'codex');
  assert.deepEqual(ev.map((x) => x.id), [chapterPages(d)[0].id]);
  assert.ok(g.s.log.some((l) => l.text === ECHO_TEXT.pageFound(chapterPages(d)[0].title)));
  // With the first two already in the Chronicle, it is the third, and the chapter is done.
  const two = Object.fromEntries(chapterPages(d).slice(0, 2).map((p) => [p.id, 1]));
  const g2 = withEcho(seed, { chronicle: chronWith({ codex: two }) });
  play(g2);
  assert.equal(g2.s.chronOut.find((x) => x.t === 'codex').id, chapterPages(d)[2].id);
  assert.ok(g2.s.log.some((l) => /That is the whole of/.test(l.text)));
  // All three: the page fades, nothing is filed.
  const all = Object.fromEntries(chapterPages(d).map((p) => [p.id, 1]));
  const g3 = withEcho(seed, { chronicle: chronWith({ codex: all }) });
  play(g3);
  assert.ok(!g3.s.chronOut.some((x) => x.t === 'codex'));
  assert.ok(g3.s.log.some((l) => l.text === ECHO_TEXT.ends.pageKnown));
});

test('a scene names a fallen delver of your line; in today’s descent it is just a delver', () => {
  assert.equal(sceneText('{Who} runs. Watch {who}.', 'Ada Penn'), 'Ada Penn runs. Watch Ada Penn.');
  assert.equal(sceneText('{Who} runs.', null), 'A delver runs.');
  const line = [{ name: 'Brannoc Peat' }];
  const g = withEcho('ech-name', { chronicle: chronWith({ line }) });
  assert.equal(g.level.lastNight.who, 'Brannoc Peat');
  play(g);
  assert.ok(g.s.log.some((l) => l.text.startsWith('Brannoc Peat ')));
  const dly = withEcho('daily-2026-12-12', { chronicle: chronWith({ line }), daily: true });
  if (dly) assert.equal(dly.level.lastNight.who, null);
});

test('the night files pages in chron.codex and says so on the Night card', () => {
  const d = 'cellarways', [a, b, c] = chapterPages(d);
  let chron = chronWith({ codex: { [a.id]: 1, [b.id]: 2 }, night: 2 });
  const r = advanceChronicle(chron, { name: 'A', turn: 1, date: 1 }, [{ t: 'codex', id: c.id }, { t: 'codex', id: c.id }, { t: 'codex', id: 'nope' }]);
  assert.deepEqual(r.chron.codex, { [a.id]: 1, [b.id]: 2, [c.id]: 3 });
  assert.ok(r.changes.includes(ECHO_TEXT.nightPage(c.title)));
  assert.ok(r.changes.includes(ECHO_TEXT.nightChapter('The Cellarways')));
  assert.equal(r.changes.filter((x) => x === ECHO_TEXT.nightPage(c.title)).length, 1, 'once');
  assert.ok(chapterDone(d, codexFound(r.chron.codex)));
  assert.equal(nextPage(d, codexFound(r.chron.codex)), null);
});

test('a finished chapter marks the stairs on its district’s first depth; not before, not in today’s descent', () => {
  const all = Object.fromEntries(chapterPages('chandlers').map((p) => [p.id, 1]));
  const g = new Game(reg).newRun('ech-stairs', undefined, { chronicle: chronWith({ codex: all }) });
  g.enterLevel(3);
  const lv = g.level;
  assert.equal(lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)], 1);
  assert.ok(g.s.log.some((l) => l.text === ECHO_TEXT.stairsKnown('The Chandlers’ Ward')));
  const n = g.s.log.filter((l) => /from the Codex/.test(l.text)).length;
  g.enterLevel(4); // the Ward's second depth: only the first is marked
  assert.equal(g.s.log.filter((l) => /from the Codex/.test(l.text)).length, n, 'only the district’s first depth');
  g.enterLevel(1); // the Cellarways: no chapter
  assert.ok(!g.s.log.slice(-4).some((l) => /from the Codex/.test(l.text)));
  const two = Object.fromEntries(chapterPages('chandlers').slice(0, 2).map((p) => [p.id, 1]));
  const h = new Game(reg).newRun('ech-stairs', undefined, { chronicle: chronWith({ codex: two }) });
  h.enterLevel(3);
  assert.ok(!h.s.log.some((l) => /from the Codex/.test(l.text)), 'two of three is not the chapter');
  const dly = new Game(reg).newRun('daily-2026-12-12', undefined, { chronicle: chronWith({ codex: all }), daily: true });
  dly.enterLevel(3);
  assert.ok(!dly.s.log.some((l) => /from the Codex/.test(l.text)), 'today’s descent is the same for everyone');
});

test('the Drowned Archive takes town plot 7', () => {
  assert.equal(ARCHIVE.plot, 7);
  assert.equal(TOWN_PLOTS.length, 8);
  const g = new Game(reg).newRun('ech-town');
  assert.ok(g.level.shops.some((s) => s.id === 'archive'));
  assert.ok(g.shopDef('archive').codex);
});

test('the Archive yields its plot to a mod shop when the town is full (to a spare stall since group 10), and hands over its door in a kept town', () => {
  const tinker = { name: 'tinker', setup(api) { api.addShop({ id: 'tinker', name: 'The Tinker', keeper: 'Bram', glyph: '&', colour: '#9cf', greet: 'Clink.', stock: 0 }); } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [...mods, tinker]);
  const g = new Game(r2).newRun('ech-yield');
  const t = g.level.shops.find((s) => s.id === 'tinker');
  assert.ok(t, 'the mod shop gets a plot');
  assert.equal(t.x, TOWN_PLOTS[7].x + 4, 'the Archive\u2019s plot');
  // Group 10: the square's spare stalls (TOWN_STALLS 6 and 7) take the Archive.
  const a = g.level.shops.find((s) => s.id === 'archive');
  assert.ok(a, 'the Archive moves to a spare stall');
  assert.equal(a.stall, STALL_SPARE[0]);
  assert.deepEqual([a.x, a.y], [TOWN_STALLS[STALL_SPARE[0]].door.x, TOWN_STALLS[STALL_SPARE[0]].door.y]);
  assert.equal(g.level.shops.filter((s) => s.stall == null).length, 8);
  // A town saved with the Archive, loaded with the mod: the tinker takes its door.
  const old = new Game(reg).newRun('ech-yield-2');
  const g2 = new Game(r2, JSON.parse(JSON.stringify(old.toJSON())));
  assert.equal(g2.level.shops.find((s) => s.id === 'tinker')?.x, TOWN_PLOTS[7].x + 4);
  assert.ok(!g2.level.shops.some((s) => s.id === 'archive'));
  assert.equal(g2.fitShops(g2.level), 0, 'again changes nothing');
});

test('the Codex tab: found pages, ??? for the rest, pages found tonight marked, a chapter done', () => {
  const empty = codexTabHtml({}, []);
  assert.match(empty, /0 of 18 pages found/);
  assert.match(empty, /No pages yet/);
  const c = Object.fromEntries(chapterPages('nave').map((p) => [p.id, 1]));
  const html = codexTabHtml(c, [{ t: 'codex', id: 'rootward-1' }]);
  assert.match(html, /4 of 18 pages found/);
  assert.match(html, /A Cathedral for the Stone/);
  assert.match(html, /Chapter complete/);
  assert.match(html, /The Gardens Under the Square<\/b><span class="new">found this descent/);
  assert.ok(!/Roots Like Hands/.test(html), 'unfound pages are not shown');
  assert.match(html, /\?\?\? · \?\?\?/);
});

test('a save keeps the echo, and it plays after loading', () => {
  assert.ok(SAVE_VERSION >= 14); // 12: echoes; 13: district secrets; 14: the Remnants; 15: Emberwell's stalls
  const g = withEcho('ech-save');
  const e = g.level.lastNight;
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(g2.level.lastNight, e);
  play(g2);
  assert.equal(g2.level.lastNight.played, true);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
