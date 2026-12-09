#!/usr/bin/env node
// Tests for Lightview (key w): the pure functions in src/lightview.js, the panel
// HTML and the toggle in src/ui-lightview.js, its key and its sound.
// Run with: node tools/test-lightview.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { DIAL, UNLIT_NOTICE, MOSS_NOTICE } from '../src/lantern.js';
import { LAMP_RADIUS } from '../src/data/lamps.js';
import { SOUNDS } from '../src/data/sounds.js';
import { HINTS } from '../src/data/hints.js';
import { KEY_TEXT } from '../src/ui-help.js';
import { lightview, noticeRule, explainTile, lightviewRules, sourceAt, LIGHT_DARK, LIGHT_AMBIENT, LIGHT_LIT } from '../src/lightview.js';
import { lightviewPanelHtml, installLightviewUi } from '../src/ui-lightview.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// Depth 1 with nothing on it but the player, in a dark open hall (x 8-50, y 14-24),
// the player at (22, 19), Open, plenty of oil. (As in tools/test-lantern.mjs.)
function arena(seed = 'lightview') {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(1);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = []; lv.lamp = null; lv.darkZones = [];
  lv.lit.fill(0); lv.seen.fill(1);
  g.player.x = 22; g.player.y = 19; g.player.oil = 1000;
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}

test('the notice ring follows the dial, from the live DIAL table', () => {
  const g = arena();
  for (let n = 0; n < 4; n++) {
    g.setDial(n, true);
    const v = lightview(g);
    assert.equal(v.ring.r, g.stats().notice, `dial ${n}: the ring is stats().notice`);
    assert.equal(v.ring.r, n ? DIAL[n].notice : UNLIT_NOTICE, `dial ${n}`);
    assert.equal(v.ring.x, g.player.x); assert.equal(v.ring.y, g.player.y);
    assert.match(v.ring.lines[0], new RegExp(`^Seen from ${v.ring.r}: `));
  }
  assert.deepEqual(DIAL.map((d) => d.notice), [4, 8, 13, 22], 'the shipped table');
  // Not hard-coded: change the table and the ring and its words change with it.
  const was = DIAL[2].notice;
  try {
    DIAL[2].notice = 11;
    g.setDial(2, true); g.lightDirty();
    const v = lightview(g);
    assert.equal(v.ring.r, 11);
    assert.match(v.ring.lines[0], /Seen from 11: your lantern is at Open\./);
    assert.match(lightviewRules(g, v)[0].title, /Seen from 11/);
  } finally { DIAL[2].notice = was; }
});

test('the words say what the dial would change, and the moss rule', () => {
  const g = arena(), lv = g.level, p = g.player;
  g.setDial(2, true);
  let lines = noticeRule(g).lines.join(' ');
  assert.match(lines, new RegExp(`Shutter \\(f\\) and you are seen from ${UNLIT_NOTICE}\\.`));
  assert.match(lines, new RegExp(`Turn it up \\(\\]\\) and you are seen from ${DIAL[3].notice}\\.`));
  // Standing in lasting light at Wick: seen from MOSS_NOTICE, and the panel says so.
  lv.lit[idx(lv, p.x, p.y)] = 1; lv.version++; g.lightDirty();
  g.setDial(1, true);
  const rule = noticeRule(g);
  assert.equal(rule.r, Math.max(DIAL[1].notice, MOSS_NOTICE));
  assert.equal(rule.r, g.stats().notice);
  if (MOSS_NOTICE > DIAL[1].notice) assert.match(rule.lines.join(' '), new RegExp(`lasting light, so you are seen from ${MOSS_NOTICE}`));
  g.setDial(0, true);
  assert.equal(noticeRule(g).r, MOSS_NOTICE, 'shuttered on moss');
  // Set down: not lit by it, seen from UNLIT_NOTICE (off the moss), and a lure ring round it.
  lv.lit.fill(0); lv.version++; g.lightDirty();
  g.setDial(2, true); g.setLantern();
  const v = lightview(g);
  assert.equal(v.ring.r, UNLIT_NOTICE);
  assert.match(v.ring.lines[0], /set down/);
  assert.deepEqual(v.bait, { x: 22, y: 19, r: DIAL[2].notice });
  assert.ok(lightviewRules(g, v).some((r) => r.title === 'Your set-down lantern' && r.text.includes(String(DIAL[2].notice))));
});

test('cells are the light map (0 dark, 1 ambient, 2 lit), copied', () => {
  const g = arena(), lv = g.level;
  lv.lit[idx(lv, 40, 19)] = 1; lv.version++; g.lightDirty();
  const v = lightview(g), map = g.lightMap();
  assert.deepEqual([...v.cells], [...map]);
  assert.equal(v.cells[idx(lv, 23, 19)], LIGHT_LIT, 'beside you, Open');
  assert.equal(v.cells[idx(lv, 40, 19)], LIGHT_AMBIENT, 'a moss tile far off');
  assert.equal(v.cells[idx(lv, 45, 19)], LIGHT_DARK, 'far off, no light');
  v.cells.fill(0);
  assert.equal(g.lightMap()[idx(lv, 23, 19)], LIGHT_LIT, 'changing the view leaves the game alone');
});

test('lightview changes nothing in the game and draws no random numbers', () => {
  const g = arena();
  g.spawn('rat', 30, 19, { asleep: false });
  const before = JSON.stringify(g.toJSON()), rng = JSON.stringify(g.rng), turn = g.s.turn;
  const v = lightview(g); lightviewRules(g, v);
  for (let x = 8; x <= 50; x += 3) explainTile(g, x, 19);
  lightviewPanelHtml(g);
  assert.equal(JSON.stringify(g.toJSON()), before);
  assert.equal(JSON.stringify(g.rng), rng);
  assert.equal(g.s.turn, turn);
});

test('a tile explains its light, its source and whether you would be noticed from it', () => {
  const g = arena(), lv = g.level, p = g.player;
  g.setDial(2, true);
  const near = explainTile(g, p.x + 2, p.y);
  assert.match(near[0], /^Lit \(2\): your lantern reaches it \(radius \d+\)\./);
  assert.match(near.join(' '), /2 tiles from you\. Inside your 13: /);
  const r = DIAL[2].notice, far = p.x + r + 1;
  assert.ok(!g.vis[idx(lv, far, p.y)], 'beyond your light: not in sight');
  const out = explainTile(g, far, p.y).join(' ');
  assert.match(out, /^Remembered \(faint 0\): out of sight, and dark when you saw it\./);
  assert.match(out, new RegExp(`${r + 1} tiles from you\\. Outside your ${r}: `));
  assert.match(explainTile(g, p.x + r, p.y).join(' '), new RegExp(`${r} tiles from you\\. Inside your ${r}: `), 'the edge counts');
  // In sight but dark (set by hand: in this hall every tile you see is lit).
  g.vis[idx(lv, far, p.y)] = 1;
  assert.match(explainTile(g, far, p.y)[0], /^Dark \(0\): no light reaches it\./);
  assert.equal(sourceAt(g, p.x + 1, p.y).kind, 'lantern');
  // Your own tile: the whole rule.
  const me = explainTile(g, p.x, p.y).join(' ');
  assert.match(me, /Seen from 13: your lantern is at Open\./);
  // Remembered lasting light out of sight: what you saw, not the live map.
  g.vis[idx(lv, far, p.y)] = 0; lv.lit[idx(lv, far, p.y)] = 1;
  assert.match(explainTile(g, far, p.y)[0], /^Remembered \(faint 1\)/);
  assert.equal(lightview(g).memory[idx(lv, far, p.y)], 1);
});

test('a relit lamp shows its shelter; umbral ground shows only once found', () => {
  const g = arena(), lv = g.level;
  lv.lamp = { x: 40, y: 19, lit: true };
  g.lightDirty(); g.afterMove(); // you can see into the lamp's pool of light
  const v = lightview(g);
  assert.deepEqual(v.lamp, { x: 40, y: 19, r: LAMP_RADIUS });
  assert.ok(lightviewRules(g, v).some((r) => r.title === 'A relit lamp' && r.text.includes(`${LAMP_RADIUS} tiles`)));
  assert.ok(explainTile(g, 41, 19).some((l) => l.includes('Inside a relit lamp’s ring')), 'hover says it');
  lv.lamp = null;
  if (T.UMBRAL_BRIDGE == null) return;
  const i = idx(lv, 44, 19);
  lv.tiles[i] = T.UMBRAL_BRIDGE; lv.umbral = null; lv.hollow = []; lv.version++; g.lightDirty();
  assert.equal(lightview(g).umbral.length, 0, 'not found yet: Lightview does not give it away');
  lv.hollow = [i];
  g.setDial(0, true);
  let u = lightview(g).umbral;
  assert.deepEqual(u, [{ x: 44, y: 19, holds: true }], 'found, and dark: it holds');
  g.setDial(3, true);
  u = lightview(g).umbral;
  assert.equal(u[0].holds, false, 'in your blaze it does not');
  g.vis[i] = 1;
  assert.ok(explainTile(g, 44, 19).some((l) => /Umbral ground, and light touches it/.test(l)));
});

test('the panel lists the three levels and the rules with live numbers', () => {
  const g = arena();
  g.setDial(3, true);
  const html = lightviewPanelHtml(g);
  for (const w of ['Lightview', '>0<', '>1<', '>2<', 'Dark.', 'Ambient.', 'Lit.', `Seen from ${DIAL[3].notice}`, 'From the dark']) assert.ok(html.includes(w), w);
  assert.ok(!/undefined|NaN/.test(html), 'no holes in the words');
});

test('w toggles it: no turn passes, the setting is kept, and it makes a sound', () => {
  class FakeUI { boot() { return 'booted'; } after() {} tooltip() {} }
  installLightviewUi(FakeUI);
  const g = arena(), ui = new FakeUI();
  const played = [], saved = [];
  Object.assign(ui, { game: g, r: {}, meta: {}, sfx: { play: (k, o) => played.push([k, o]) }, persist: (k, v) => saved.push([k, { ...v }]) });
  const before = JSON.stringify(g.toJSON());
  ui.toggleLightview();
  assert.equal(ui.lightview, true); assert.equal(ui.r.lightview, true); assert.equal(ui.meta.lightview, true);
  ui.toggleLightview();
  assert.equal(ui.lightview, false); assert.equal(ui.r.lightview, false);
  assert.equal(JSON.stringify(g.toJSON()), before, 'nothing in the game changed, no turn passed');
  assert.deepEqual(played.map((p) => p[0]), ['lightview', 'lightview']);
  assert.ok(played[1][1].rate < played[0][1].rate, 'lower going off');
  assert.equal(saved.length, 2);
  // Kept with the settings: the next boot comes up with it on.
  const ui2 = new FakeUI(); Object.assign(ui2, { r: {}, meta: { lightview: true } });
  assert.equal(ui2.boot(), 'booted');
  assert.equal(ui2.lightview, true); assert.equal(ui2.r.lightview, true);
});

test('key, help, hint and sound are wired up', async () => {
  assert.ok(SOUNDS.lightview, 'a lightview sound');
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.match(ui, /Object\.assign\(KEYMAP, \{ w: 'lightview' \}\)/);
  assert.equal((ui.match(/\bw: '/g) || []).length, 1, 'only one action on w');
  assert.match(ui, /case 'lightview': this\.toggleLightview\(\)/);
  assert.ok(KEY_TEXT.lightview && /no time/.test(KEY_TEXT.lightview));
  const h = HINTS.find((x) => x.id === 'lightview');
  assert.ok(h && h.key === 'w' && /Lightview/.test(h.text));
  const src = readFileSync(new URL('../src/ui-lightview.js', import.meta.url), 'utf8');
  assert.match(src, /sfx\?\.play\?\.\('lightview'/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
