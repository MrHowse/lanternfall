#!/usr/bin/env node
// Tests for the phone layout (roadmap group 14; the sweep's Phone layout batch:
// src/ui-touch.js, css/style.css's PHONE blocks, src/render.js insetBox and the
// small-view terrain guard, the log written as a patch, the tap guard on sheets
// that open by themselves, Export on an iPhone's Home Screen app, the
// apple-touch-icon and the iOS meta). Pure parts are called directly; the rest
// is read from the source, as tools/test-polish.mjs does. The layout itself was
// checked in Chromium with Playwright's iPhone descriptors (see roadmap.md,
// group 14); real iOS Safari is unverified.
// The Phone controls batch (src/ui-touchctl.js) adds: the gesture reducer, pinch
// zoom, the move pad, the inspect card's place, the aim's first square, touch
// wording, the Light tray and the context chips, and the reachability table (every
// key's action has a touch route).
// Run with: node tools/test-touch.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { Game } from '../src/game.js';
import { makeRegistry } from './sim.mjs';
import { guardDrops, swipeOpens, swipeCloses, stripModel, stripHtml, whereShort, SHEET_GUARD_MS, PHONE_MQ, LANDSCAPE_MQ, EDGE_PX } from '../src/ui-touch.js';
import { insetBox, directTerrain, DIRECT_CELLS, Renderer } from '../src/render.js';
import { oilTurns } from '../src/ui-lantern.js';
import { logPatch, logFollows, LOG_HAND_MS, UI, KEYMAP } from '../src/ui.js';
import { effectiveKeymap } from '../src/keys.js';
import { touchGesture, gestureStart, pinchZoom, clampZoom, startZoom, padHit, padRect, padDefault, padSetting, padSide, placeInspect, defaultAim, touchText, touchContext, lightTrayModel, lightTrayHtml,
  TOUCH_ACTIONS, TOUCH_MORE, TOUCH_LIGHT, TOUCH_ROUTES, TOUCH_SKIP, TOUCH_LABELS, TOUCH_OBJECTIVES, HOLD_MS, MOVE_PX, PAD_CELL, PAD_GAP, PAD_SIZE, PHONE_ZOOM, ZOOM_MIN, ZOOM_MAX } from '../src/ui-touchctl.js';
import { TIP_HOLD_MS } from '../src/ui-tips.js';
import { lightviewPanelHtml } from '../src/ui-lightview.js';
import { OBJECTIVES, GUIDE_LINES } from '../src/data/hints.js';
import { T } from '../src/tiles.js';
import { exportRoute, isIOS, IOS_SAVES_NOTE } from '../src/ui-saves.js';
import { HINTS } from '../src/data/hints.js';
import { FIRE_TEXT } from '../src/archery.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';
import { Audio } from '../src/audio.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}
// A small seeded random, for the fuzz cases.
let seed = 12345;
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
const game = (d = 0) => { const g = new Game(reg); g.newRun('touch-1', 'wanderer'); if (d) g.enterLevel(d, { arrive: 'down' }); return g; };

// ---------- the tap guard (PL2) ----------
test('a sheet that opened by itself drops pointer clicks for SHEET_GUARD_MS, never a key', () => {
  assert.equal(SHEET_GUARD_MS, 450);
  const until = 1000 + SHEET_GUARD_MS;
  assert.equal(guardDrops(1000, until, 1), true, 'a tap at once is dropped');
  assert.equal(guardDrops(1449, until, 1), true);
  assert.equal(guardDrops(1450, until, 1), false, 'then a tap picks');
  assert.equal(guardDrops(1000, until, 0), false, 'Enter or space on a focused button (detail 0) is never dropped');
  assert.equal(guardDrops(1000, undefined, 1), false, 'no guard set');
  const ui = read('src/ui.js'), after = ui.slice(ui.indexOf('  after() {'), ui.indexOf('  save(force) {'));
  assert.match(after, /this\.sheetGuardUntil = performance\.now\(\) \+ SHEET_GUARD_MS;\n\s+if \(g\.s\.pendingPerks && opens\) this\.showPerks\(\);/, 'set just before the perk, choice or shop sheet opens');
  assert.match(read('src/ui-touch.js'), /\$\('modal'\)\?\.addEventListener\('click', \(e\) => \{\n\s+if \(guardDrops\(performance\.now\(\), this\.sheetGuardUntil, e\.detail\)\) \{ e\.stopPropagation\(\); e\.preventDefault\(\); \}\n\s+\}, true\);/, 'a capturing listener on the modal, on every device');
});

// ---------- breakpoints and the layout (PL3, PL6) ----------
test('PHONE covers a phone either way up, LANDSCAPE a phone on its side, and the CSS uses the same queries', () => {
  assert.equal(PHONE_MQ, '(max-width: 600px), (max-height: 500px) and (pointer: coarse)');
  assert.equal(LANDSCAPE_MQ, '(max-height: 500px) and (pointer: coarse) and (orientation: landscape)');
  const css = read('css/style.css').replace(/\s+/g, ' ');
  assert.ok(css.includes(`@media ${PHONE_MQ.replace(/: /g, ':')}{`), 'the PHONE block');
  assert.ok(css.includes(`@media ${LANDSCAPE_MQ.replace(/: /g, ':')}{`), 'the landscape block');
  assert.ok(css.includes('@media (min-width:601px) and (max-width:900px){ #play{grid-template-columns:minmax(0,1fr) 240px}'), 'TABLET keeps a 240 px side column');
  assert.ok(!/grid-template-rows:62vh/.test(css), 'the old stacked 62vh layout is gone');
  const phone = css.slice(css.indexOf(`@media ${PHONE_MQ.replace(/: /g, ':')}{`));
  assert.match(phone, /html,body\{height:100%;height:100dvh\}/, 'the page is the height you see');
  assert.match(phone, /#play\{grid-template-columns:minmax\(0,1fr\);grid-template-rows:minmax\(0,1fr\) auto auto;grid-template-areas:"stage" "log" "actions"\}/, 'map, log, actions');
  assert.match(phone, /#actions\{flex-wrap:nowrap;overflow-x:auto;[^}]*padding:6px 8px max\(6px,env\(safe-area-inset-bottom\)\)/, 'one scrolling row, clear of the home indicator');
  assert.match(phone, /#side\{position:fixed;[^}]*transform:translateX\(100%\);visibility:hidden/, 'the side panel is a drawer, out of reach while shut');
  assert.match(phone, /#hud-strip\{display:block;grid-area:stage;align-self:start;/, 'the strip over the top of the map');
  assert.match(css, /#play\{display:contents\}/, 'landscape lays the column out on #app');
});

test('every control in the play screen is 44 px on a finger; key chips go without hover', () => {
  const css = read('css/style.css').replace(/\s+/g, ' ');
  const coarse = css.slice(css.indexOf('@media (pointer:coarse){'), css.indexOf('@media (hover:none){'));
  for (const sel of ['#actions button{min-height:44px;min-width:44px}', '#top .ghost{min-height:44px;min-width:44px}', '#side .lantern-gauge .lg-n{flex:none;width:44px;height:44px', '#side .lantern-gauge .lg-set{min-height:44px', '#side .row,#side .row.half,#gear .row{min-height:44px}', '.inv .list .row,.trade .list .row{min-height:44px}', '#stage #hint-toast button{min-width:44px;min-height:44px', '#stage #guide-card h4 .x{min-width:44px;min-height:44px', '#stage #guide-card .off{min-height:44px}', '#modal #sheet .help-tabs button{min-height:44px}',
    // Round ten, the phone (4b): the sheet tabs, the small buttons (Mods, Give up, Reload) and the zoom's − and +.
    '#modal #sheet .lore-tabs button,.chron .tabs button{min-height:44px}', '.btn.mini{min-height:44px;min-width:44px}', '#rd-zout,#rd-zin{min-width:44px}']) assert.ok(coarse.includes(sel), sel);
  assert.match(css, /@media \(hover:none\)\{ \.btn kbd,\.perk kbd,#sheet \.sub \.k,\.kb-only,#side kbd\{display:none\} \}/, 'the gauge’s [ ] f and the lamp’s g go too');
  assert.match(read('src/ui.js'), /<span class="kb-only">Press an item’s letter/, 'the pack’s keyboard footer hides on touch');
});

// ---------- iOS hygiene (PL1) ----------
test('the viewport covers the notch, the app can stand alone, and the controls take no double-tap zoom', () => {
  const html = read('index.html');
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/);
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/);
  assert.match(html, /<meta name="mobile-web-app-capable" content="yes">/);
  const css = read('css/style.css');
  assert.match(css, /button,\.row,\.btn,#actions,#top,#hud-strip\{touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none\}/);
  assert.match(css, /#map\{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none/);
  assert.match(css, /html\{-webkit-text-size-adjust:100%;text-size-adjust:100%\}/);
  assert.match(css, /html,body\{height:100%;margin:0;overscroll-behavior:none\}/);
  const phoneCss = css.slice(css.indexOf(`@media ${PHONE_MQ.replace(/: /g, ':')}{`));
  assert.match(phoneCss.slice(0, 600), /#app\{touch-action:pan-x pan-y\}/, 'no page pinch on a phone’s play screen');
  assert.ok(!/#app\{touch-action/.test(css.slice(0, css.indexOf(`@media ${PHONE_MQ.replace(/: /g, ':')}{`))), 'a tablet keeps the pinch');
  assert.match(read('src/ui-touch.js'), /document\.addEventListener\('gesturestart', \(e\) => \{ if \(this\.phone && !this\.modalKey\) e\.preventDefault\(\); \}\);/);
});

test('every vh height has an svh or dvh partner after it (iOS’s toolbar comes and goes)', () => {
  const files = ['css/style.css', ...readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`)];
  let seen = 0;
  for (const f of files) {
    const text = read(f);
    for (const m of text.matchAll(/([a-z-]+):([^;{}`]*?\b\d+vh\b[^;{}`]*)[;}]/g)) {
      seen++;
      const rest = text.slice(m.index + m[0].length, m.index + m[0].length + 200);
      // In the same rule, or a rule just after with the same selector (test-polish pins the vh one as it is).
      assert.match(rest, new RegExp(`^\\s*([^{}]*\\{)?${m[1]}:[^;{}]*\\b\\d+[sd]vh\\b`), `${f}: ${m[0]} has a partner`);
    }
  }
  assert.ok(seen >= 5, `found the vh rules (${seen})`);
});

test('text fields are 16 px, also under Text size Small (iOS zooms on focus below that)', () => {
  const css = read('css/style.css');
  assert.match(css, /\.field input\{font:16px /);
  assert.match(css, /html\[data-fs="small"\] #sheet :is\(input,textarea\):not\(\[type=range\]\):not\(\[type=file\]\)\{font-size:calc\(16px \/ \.9\)\}/);
  assert.match(read('src/ui-saves.js'), /<textarea id="x-text" readonly rows="8" style="width:100%;font:16px /);
});

test('the apple-touch-icon is a 180 x 180 PNG with an opaque corner', () => {
  assert.match(read('index.html'), /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png" sizes="180x180">/);
  const b = readFileSync(new URL('../icons/apple-touch-icon.png', import.meta.url));
  assert.equal(b.toString('latin1', 1, 4), 'PNG');
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), depth = b[24], type = b[25];
  assert.deepEqual([w, h, depth], [180, 180, 8]);
  // The first pixel: inflate the IDAT data; row 0 is a filter byte, then the pixel.
  const idat = [];
  for (let o = 8; o < b.length;) { const len = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8); if (t === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
  const raw = inflateSync(Buffer.concat(idat));
  assert.ok(type === 2 || (type === 6 && raw[4] === 255), `opaque (colour type ${type}${type === 6 ? `, alpha ${raw[4]}` : ''})`);
  assert.ok(raw[1] < 40 && raw[2] < 40 && raw[3] < 40, 'the corner is the page’s dark slate');
});

test('audio starts on touchend and click too, and comes back from iOS’s interrupted state', () => {
  const a = read('src/audio.js');
  assert.match(a, /for \(const t of \['pointerup', 'touchend', 'click'\]\) addEventListener\(t, start, \{ capture: true, passive: true \}\);/);
  // Merged with the long game's hidden-page guard: resume() asks stopped(), which counts both states.
  assert.match(a, /stopped\(\) \{ const st = this\.ctx\?\.state; return st === 'suspended' \|\| st === 'interrupted'; \}/);
  assert.match(a, /resume\(\) \{ if \(this\.stopped\(\) && !hidden\(\)\) this\.ctx\.resume\(\)/);
});

test('a stopped audio clock builds no sounds (they would all ring at once on the first tap)', () => {
  const a = new Audio(true, { audio: { master: 0.5 } });
  let built = 0;
  a.ensure = () => {};
  a.voice = () => { built++; };
  a._on = true;
  for (const state of ['suspended', 'interrupted', 'running']) {
    a.ctx = { state };
    a.play('hit'); a.tone(220, 110, 0.1);
    assert.equal(built, state === 'running' ? 2 : 0, state);
  }
});

// ---------- the strip (PL4) ----------
test('the strip: health and oil, the oil’s turns at the dial, low states, the lantern’s flame', () => {
  const g = game(0);
  let m = stripModel(g);
  assert.equal(m.oilText, 'town', 'nothing burns in town');
  assert.equal(oilTurns(g), Infinity);
  g.enterLevel(1, { arrive: 'down' });
  m = stripModel(g);
  const st = g.stats(), expect = g.player.oil / g.burnAt(st.dial, st.oilSave);
  assert.ok(Math.abs(oilTurns(g) - expect) < 1e-9, 'the gauge’s own estimate');
  assert.equal(m.oilText, `~${Math.round(expect)}`);
  assert.equal(m.hpLow, false); assert.equal(m.oilLow, false); assert.equal(m.lit, true);
  g.player.hp = Math.floor(g.player.maxHp * 0.3); g.player.oil = 150;
  m = stripModel(g);
  assert.equal(m.hpLow, true, 'a third of health or less'); assert.equal(m.oilLow, true, 'as the Oil low chip');
  g.setDial(0);
  assert.equal(stripModel(g).oilText, 'shut');
  g.player.oil = 0;
  assert.equal(stripModel(g).oilText, 'dark');
  const html = stripHtml(stripModel(g), '<span class="chip bad">Poisoned 3</span>');
  for (const id of ['hs-hp', 'hs-oil', 'hs-lamp']) assert.match(html, new RegExp(`<button class="[^"]*" id="${id}" aria-label="[^"]+"`), id);
  assert.match(html, /class="hs-bar low" id="hs-hp"/);
  assert.match(html, /<div class="hs-chips"><span class="chip bad">Poisoned 3<\/span><\/div>/);
  assert.ok(!stripHtml(m).includes('hs-chips'), 'no chips row without statuses');
  assert.match(stripHtml(stripModel(game(1))), /~\d+<span class="u"> turns<\/span>/);
  assert.equal(whereShort(g), `Depth 1 · ${g.player.gold || 0} gold · turn ${g.s.turn}`);
});

test('in a canal a held lantern burns nothing, a set-down one still burns', () => {
  const g = game(2);
  g.inCanal = () => true;
  assert.equal(oilTurns(g), Infinity, 'held up while swimming');
  g.player.lantern = { dial: 2, x: g.player.x, y: g.player.y, depth: g.s.depth };
  const st = g.stats(), t = oilTurns(g);
  assert.ok(Number.isFinite(t) && t > 0, 'set down, it burns on');
  assert.ok(Math.abs(t - g.player.oil / g.burnAt(2, st.oilSave)) < 1e-9, 'at its own dial');
});

test('Text size Large reaches the phone’s strip and where line; Help opens on Touch only on a phone', () => {
  const guide = read('src/ui-guide.js');
  const m = guide.match(/html\[data-fs="large"\] :is\(([^)]*)\)\{zoom:1\.12\}/);
  for (const id of ['#hud-strip', '#where-s']) assert.ok(m[1].split(',').includes(id), id);
  assert.match(read('src/ui-touch.js'), /if \(this\.phone && !this\.helpTab\) this\.helpTab = 'touch';/);
  const css = read('css/style.css').replace(/\s+/g, ' ');
  assert.match(css, /#stage:has\(> #guide-card:not\(\.open\):not\(\[hidden\]\)\) #hint-toast\{top:calc\(var\(--strip-h, 0px\) \+ 58px\)\}/, 'a hint sits below the guide chip');
  const land = css.slice(css.indexOf('@media (max-height:500px) and (pointer:coarse) and (orientation:landscape){ #app{'));
  assert.ok(!/#where-s\{display:none\}/.test(land), 'landscape keeps the where line');
  assert.match(read('src/ui-saves.js'), /\['where', 'where-s', 'hud-strip',/, 'an import clears the strip too');
});

test('on a phone renderSide draws nothing into the shut drawer, and the strip comes after every action', () => {
  const ui = read('src/ui.js'), side = ui.slice(ui.indexOf('  renderSide() {'), ui.indexOf('  statusChips('));
  const cut = side.indexOf('if (this.sideHidden?.()) { this.sideStale = true; return; }');
  assert.ok(cut > 0, 'the guard');
  assert.ok(side.indexOf("$('lantern-label')") < cut && side.indexOf("$('where')") < cut, 'the action bar’s lantern label and the header still update');
  assert.ok(side.indexOf("$('vitals')") > cut && side.indexOf('minimap') > cut, 'the vitals and the minimap wait for the drawer');
  assert.match(read('src/ui-guide.js'), /if \(!this\.sideStale\) try \{ this\.hudTips\(\); \}/);
  const P = UI.prototype;
  assert.equal(typeof P.renderStrip, 'function'); assert.equal(typeof P.setDrawer, 'function');
  assert.equal(P.sideHidden.call({ phone: true, drawerOpen: false }), true);
  assert.equal(P.sideHidden.call({ phone: true, drawerOpen: true }), false);
  assert.equal(P.sideHidden.call({ phone: false }), false, 'desktop and tablet: never');
});

test('a swipe in from the map’s right edge opens the drawer, a swipe right shuts it', () => {
  assert.equal(EDGE_PX, 16);
  assert.equal(swipeOpens(-60, 10), true);
  assert.equal(swipeOpens(-30, 0), false, 'too short');
  assert.equal(swipeOpens(-60, 70), false, 'mostly up or down: a scroll');
  assert.equal(swipeOpens(60, 0), false);
  assert.equal(swipeCloses(60, 10), true);
  assert.equal(swipeCloses(-60, 0), false);
});

// ---------- the camera (PL8) and the terrain guard (PL9) ----------
test('insetBox: the clear box, its middle, never more than half the view', () => {
  assert.deepEqual(insetBox(400, 500, 20, null), { dx: 0, dy: 0, hw: 10, hh: 12.5 });
  const b = insetBox(400, 500, 20, { top: 40 });
  assert.equal(b.dy, 1); assert.equal(b.hh, 11.5); assert.equal(b.dx, 0);
  const big = insetBox(400, 500, 20, { top: 900 });
  assert.ok(big.hh >= 500 / 2 / 20 / 2 - 1e-9, 'half the view at least is left');
});

test('camAim keeps you in the middle of the clear box, and inside it with a danger leaning the view (300 cases)', () => {
  const aim = Renderer.prototype.camAim;
  for (let i = 0; i < 300; i++) {
    const W = 300 + Math.floor(rnd() * 500), H = 300 + Math.floor(rnd() * 500), cs = 14 + 2 * Math.floor(rnd() * 16);
    const inset = { top: Math.floor(rnd() * 90), bottom: rnd() < 0.3 ? Math.floor(rnd() * 120) : 0, left: 0, right: rnd() < 0.3 ? Math.floor(rnd() * 160) : 0 };
    const pp = { x: 40 + rnd() * 20, y: 20 + rnd() * 10 };
    const far = rnd() < 0.5 ? [] : [{ x: pp.x + (rnd() - 0.5) * 60, y: pp.y + (rnd() - 0.5) * 40, hp: 5 }];
    const self = { W, H, inset };
    const g = { dangers: () => far, player: { x: pp.x, y: pp.y } };
    const cam = aim.call(self, g, pp, cs);
    const sx = W / 2 + (pp.x - cam.x) * cs, sy = H / 2 + (pp.y - cam.y) * cs; // your middle on screen
    const box = insetBox(W, H, cs, inset), k = { l: W / 2 + (box.dx - box.hw) * cs, r: W / 2 + (box.dx + box.hw) * cs, t: H / 2 + (box.dy - box.hh) * cs, b: H / 2 + (box.dy + box.hh) * cs };
    assert.ok(sx >= k.l - 1e-6 && sx <= k.r + 1e-6 && sy >= k.t - 1e-6 && sy <= k.b + 1e-6, `case ${i}: you at ${sx},${sy} inside ${JSON.stringify(k)}`);
    if (!far.length) { assert.ok(Math.abs(sx - (k.l + k.r) / 2) < 1e-6 && Math.abs(sy - (k.t + k.b) / 2) < 1e-6, `case ${i}: in the middle`); }
  }
  assert.match(read('src/render.js'), /const e = edgePoint\(mid, half, m, view\);/, 'the edge arrows sit in the clear box too');
});

test('small views draw the terrain directly; a laptop keeps the cached layer', () => {
  assert.equal(DIRECT_CELLS, 700);
  assert.equal(directTerrain(393, 465, 26), true, 'iPhone 15 portrait');
  assert.equal(directTerrain(320, 419, 26), true, 'iPhone SE');
  assert.equal(directTerrain(486, 343, 26), true, 'iPhone 15 landscape');
  assert.equal(directTerrain(980, 546, 26), false, 'desktop 1280 x 800');
  assert.match(read('src/render.js'), /if \(directTerrain\(this\.W, this\.H, cs\)\) \{ this\.layer = null; return null; \}/);
});

// ---------- the log (PL9) ----------
test('logPatch: what to drop and keep, so writing it turns the old rows into the new (400 cases)', () => {
  assert.deepEqual(logPatch(['a', 'b'], ['a', 'b']), { drop: 0, keep: 2 });
  assert.deepEqual(logPatch(['a', 'b', 'c'], ['b', 'c', 'd']), { drop: 1, keep: 2 });
  assert.deepEqual(logPatch(['a', 'b x1'], ['a', 'b x2']), { drop: 0, keep: 1 });
  assert.deepEqual(logPatch(['a'], ['z']), { drop: 1, keep: 0 });
  for (let i = 0; i < 400; i++) {
    const n = Math.floor(rnd() * 80), old = Array.from({ length: n }, (_, j) => `r${j}`);
    const drop = Math.floor(rnd() * Math.min(n + 1, 6)), add = Math.floor(rnd() * 5);
    let rows = old.slice(drop).concat(Array.from({ length: add }, (_, j) => `n${i}-${j}`));
    if (rows.length && rnd() < 0.3) rows[rows.length - 1] += ' x2';
    if (rnd() < 0.1) rows = rows.map((r) => r + '!');
    const p = logPatch(old, rows);
    const out = old.slice(p.drop, p.drop + p.keep).concat(rows.slice(p.keep));
    assert.deepEqual(out, rows, `case ${i}`);
    if (!rows.some((r) => r.endsWith('!'))) assert.ok(p.keep >= Math.min(rows.length, old.length - drop) - 1, `case ${i}: keeps what it can`);
  }
});

test('renderLog never measures the log; the scroll listener says whether to follow it', () => {
  const ui = read('src/ui.js'), body = ui.slice(ui.indexOf('  renderLog() {'), ui.indexOf('  // ---------- modals ----------'));
  assert.ok(!/scrollHeight/.test(body), 'no scrollHeight read');
  assert.match(body, /const stick = this\.logStick \|\| this\.logAtBottom !== false;/);
  assert.ok(!/el\.scrollTop =/.test(body), 'no scrollTop write mid-turn (it forces a layout)');
  assert.match(body, /requestAnimationFrame\(go\)/, 'the scroll waits for the next frame');
  assert.match(ui, /const f = logFollows\(log\.scrollHeight - log\.scrollTop - log\.clientHeight, this\.phone, Date\.now\(\) - hand\);/);
});

test('the log stops following only when a hand scrolled it up (the stuck log, fun test after the sweep)', () => {
  assert.equal(logFollows(0, false, 1e9), true, 'at the end: follow');
  assert.equal(logFollows(29, true, 0), true);
  // A scroll the browser made by itself (rows appended between the frame's scroll and the next turn): no change.
  assert.equal(logFollows(44, false, 1e9), null);
  assert.equal(logFollows(1554, false, LOG_HAND_MS), null);
  // A wheel turned up a moment ago: stop following.
  assert.equal(logFollows(400, false, 50), false);
  // A phone's log is never scrolled by hand (a tap opens the whole log).
  assert.equal(logFollows(400, true, 50), null);
  const ui = read('src/ui.js');
  assert.match(ui, /const up = \(e\) => \{ if \(!\(e\.deltaY > 0\)\) hand = Date\.now\(\); \};/, 'a wheel turned down is no hand scrolling up');
});

test('a closed guide card is not measured each turn on a phone', () => {
  const t = read('src/ui-touch.js');
  // Its own share of the inset, not r.inset.bottom: the move pad sets that on every phone (src/ui-touchctl.js).
  assert.match(t, /this\.guideInset = bottom/);
  assert.match(t, /if \(this\.phone && \(this\.guideOpen \|\| this\.guideInset\)\) this\.syncInset\(\);/);
  assert.match(t, /new ResizeObserver\(\(\) => this\.syncInset\(\)\)\.observe\(strip\)/, 'the strip has its observer');
});

test('?perf in the address turns the meter on, and it times the screen too', () => {
  const pace = read('src/ui-pace.js');
  assert.match(pace, /new URLSearchParams\(location\.search\)\.has\('perf'\) && !this\.perf\) this\.togglePerfMeter\(\);/);
  assert.match(pace, /`screen \$\{avg\(perf\.ui\)\.toFixed\(2\)\} ms/);
});

// ---------- saves on iOS (PL10) ----------
test('Export: a download, except on an iPhone’s Home Screen app (share sheet, or text to copy)', () => {
  assert.equal(exportRoute({ ios: false, standalone: false, canShareFiles: true }), 'download', 'a desktop browser that can share still downloads');
  assert.equal(exportRoute({ ios: true, standalone: false, canShareFiles: true }), 'download', 'Safari, in a tab');
  assert.equal(exportRoute({ ios: false, standalone: true, canShareFiles: true }), 'download', 'an installed app elsewhere');
  assert.equal(exportRoute({ ios: true, standalone: true, canShareFiles: true }), 'share');
  assert.equal(exportRoute({ ios: true, standalone: true, canShareFiles: false }), 'copy');
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), true);
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }), true, 'an iPad asking for the desktop site');
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }), false);
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' }), false);
  assert.match(IOS_SAVES_NOTE, /Export here, then Import there/);
});

test('gear put on or taken off is saved at once, and the pack opens on something to use', () => {
  const ui = read('src/ui.js');
  assert.match(ui, /const eq = JSON\.stringify\(g\.player\.equip \|\| null\);\n(\s+\/\/.*\n)?\s+if \(this\.equipGame !== g\) \{ this\.equipGame = g; this\.equipSeen = eq; \} else if \(eq !== this\.equipSeen\) \{ this\.save\(true\); this\.equipSeen = eq; \}/, 'compared within one game (a second descent with the same kit too: merge review)');
  assert.match(ui, /let sel = selectId != null \? Math\.max\(0, list\.findIndex\(\(it\) => it\.id === selectId\)\) : Math\.max\(0, list\.findIndex\(\(it\) => !g\.isEquipped\(it\)\)\);/);
});

// ---------- teaching ----------
test('teaching: the phone-panel hint (phone only), the Touch help tab, the access line', () => {
  const h = HINTS.find((x) => x.id === 'phone-panel');
  const g = game(1);
  assert.equal(!!h.when(g, { t: 'tick' }), false, 'not without the phone layout (the bot never sets it)');
  g.phoneLayout = true;
  assert.equal(!!h.when(g, { t: 'tick' }), true);
  assert.equal(!!h.when(game(0), { t: 'tick' }), false, 'not in town');
  const tab = HELP_TABS.find((t) => t.id === 'touch');
  assert.ok(tab && HELP_TABS[HELP_TABS.length - 1] === tab, 'last, so the other tabs keep their number keys');
  const words = tabText(tab, {});
  assert.ok(words.split(' ').length < 280, `${words.split(' ').length} words`);
  for (const w of ['strip', 'panel', 'log', 'Text size', 'Export', 'Import']) assert.ok(words.includes(w), w);
  assert.match(WHATS_NEW.find((b) => b.id === 'access').text, /On a phone/);
});


// ---------- the Phone controls batch (src/ui-touchctl.js) ----------
// Feed events to the reducer; returns the outs.
const run = (evs) => { let st = gestureStart(); const outs = []; for (const ev of evs) { const r = touchGesture(st, ev); st = r.state; outs.push(r.out); } return { st, outs: outs.filter(Boolean) }; };

test('the gesture reducer: tap, hold, a wandering finger, a pinch (PC1, PC3)', () => {
  assert.equal(HOLD_MS, TIP_HOLD_MS, 'one hold time for the map and the panels');
  assert.equal(HOLD_MS, 450); assert.equal(MOVE_PX, 10);
  assert.deepEqual(run([{ type: 'down', id: 1, x: 10, y: 10, t: 0 }, { type: 'up', id: 1, x: 10, y: 10, t: 200 }]).outs, ['tap']);
  assert.deepEqual(run([{ type: 'down', id: 1, x: 10, y: 10, t: 0 }, { type: 'tick', t: 450 }, { type: 'up', id: 1, x: 10, y: 10, t: 700 }]).outs, ['hold', 'swallow'], 'held, then the lift is eaten');
  assert.deepEqual(run([{ type: 'down', id: 1, x: 10, y: 10, t: 0 }, { type: 'up', id: 1, x: 10, y: 10, t: 500 }]).outs, ['hold'], 'a late lift with no tick is still a hold, never a tap');
  assert.deepEqual(run([{ type: 'down', id: 1, x: 10, y: 10, t: 0 }, { type: 'tick', t: 300 }, { type: 'up', id: 1, x: 10, y: 10, t: 320 }]).outs, ['tap'], 'an early tick does nothing');
  assert.deepEqual(run([{ type: 'down', id: 1, x: 10, y: 10, t: 0 }, { type: 'move', id: 1, x: 22, y: 10, t: 100 }, { type: 'tick', t: 450 }, { type: 'up', id: 1, x: 22, y: 10, t: 500 }]).outs, [{ pan: [12, 0] }], 'a 12 px move looks around (round ten): no hold, no tap, nothing on the lift');
  assert.deepEqual(run([{ type: 'down', id: 1, x: 10, y: 10, t: 0 }, { type: 'move', id: 1, x: 18, y: 10, t: 100 }, { type: 'up', id: 1, x: 18, y: 10, t: 150 }]).outs, ['tap'], '8 px is still a tap');
  const p = run([{ type: 'down', id: 1, x: 100, y: 100, t: 0 }, { type: 'down', id: 2, x: 200, y: 100, t: 50 }, { type: 'move', id: 2, x: 300, y: 100, t: 80 }, { type: 'tick', t: 500 }, { type: 'up', id: 2, x: 300, y: 100, t: 600 }, { type: 'up', id: 1, x: 100, y: 100, t: 610 }]);
  assert.equal(p.outs[0], 'pinch-start');
  assert.deepEqual(p.outs[1], { pinch: 2, mx: 200, my: 100 });
  assert.deepEqual(p.outs.slice(2), ['pinch-end', 'swallow'], 'no hold during a pinch, no tap after it');
  assert.equal(p.st.ph, 'idle');
  assert.deepEqual(run([{ type: 'down', id: 1, x: 10, y: 10, t: 0 }, { type: 'cancel', id: 1, t: 100 }]).outs, ['cancel']);
});

test('the gesture reducer, 500 random sequences: one touch never both holds and taps, a pinch never taps', () => {
  for (let k = 0; k < 500; k++) {
    let st = gestureStart(), t = 0, session = [];
    const down = new Set();
    for (let i = 0; i < 30; i++) {
      t += Math.floor(rnd() * 300);
      const r = rnd(), id = rnd() < 0.8 ? 1 : 2;
      let ev;
      if (r < 0.3) { ev = { type: 'down', id, x: Math.floor(rnd() * 400), y: Math.floor(rnd() * 400), t }; down.add(id); }
      else if (r < 0.55) ev = { type: 'move', id, x: Math.floor(rnd() * 400), y: Math.floor(rnd() * 400), t };
      else if (r < 0.7) ev = { type: 'tick', t };
      else { ev = { type: rnd() < 0.85 ? 'up' : 'cancel', id, x: 0, y: 0, t }; down.delete(id); }
      const wasIdle = st.ph === 'idle';
      const res = touchGesture(st, ev); st = res.state;
      if (wasIdle && ev.type === 'down') session = [];
      if (res.out) session.push(typeof res.out === 'string' ? res.out : res.out.pan ? 'pan' : 'pinch');
      if (st.ph === 'idle') {
        assert.ok(!(session.includes('pan') && (session.includes('tap') || session.includes('hold'))), `a touch that looked around also tapped or held: ${session}`);
        assert.ok(!(session.includes('hold') && session.includes('tap')), `hold and tap in one touch: ${session}`);
        assert.ok(!(session.includes('pinch-start') && session.includes('tap')), `a tap after a pinch: ${session}`);
        assert.ok(session.filter((o) => o === 'tap' || o === 'hold').length <= 1, `one result a touch: ${session}`);
        session = [];
      }
    }
  }
});

test('pinch zoom: even steps, 14 to 44, rising with the spread, the same at no spread; a phone starts at 22', () => {
  assert.equal(pinchZoom(26, 100, 100), 26);
  assert.equal(pinchZoom(26, 100, 200), 44, 'clamped high');
  assert.equal(pinchZoom(26, 200, 50), 14, 'clamped low');
  let prev = 0;
  for (let d = 20; d <= 400; d += 7) {
    const z = pinchZoom(26, 100, d);
    assert.equal(z % 2, 0, `${z} even`); assert.ok(z >= ZOOM_MIN && z <= ZOOM_MAX); assert.ok(z >= prev, 'monotone'); prev = z;
  }
  assert.equal(clampZoom(27), 28); assert.equal(clampZoom(100), 44); assert.equal(clampZoom(3), 14);
  assert.equal(PHONE_ZOOM, 22);
  assert.equal(startZoom({ zoom: 26 }, true), 22, 'a phone you never zoomed on');
  assert.equal(startZoom({ zoom: 30, zoomChosen: true }, true), 30, 'your own zoom wins');
  assert.equal(startZoom({ zoom: 30 }, false), 30, 'not a phone: as before');
  assert.equal(startZoom({}, false), 26);
  const ui = read('src/ui.js');
  assert.match(ui, /zoomBy\(d\) \{ this\.setZoom\(this\.r\.zoom \+ d\); \}/, 'zoomBy goes through setZoom');
  assert.match(ui, /this\.meta\.zoom = this\.r\.zoom; this\.meta\.zoomChosen = true; this\.persist\(META_KEY, this\.meta\);/);
  assert.match(read('src/ui-touchctl.js'), /document\.addEventListener\('gesturechange', \(e\) => \{ if \(this\.phone && !this\.modalKey\) e\.preventDefault\(\); \}\);/, 'no page pinch on the play screen (WebKit)');
});

test('the pad: nine 48 px cells, gaps and outside are nothing, Left mirrors the place (PC4)', () => {
  assert.equal(PAD_CELL, 48); assert.equal(PAD_GAP, 4); assert.equal(PAD_SIZE, 152);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const x0 = c * 52, y0 = r * 52;
    for (const [x, y] of [[x0 + 1, y0 + 1], [x0 + 24, y0 + 24], [x0 + 47, y0 + 47]]) assert.deepEqual(padHit(x, y), [c - 1, r - 1], `${x},${y}`);
  }
  for (const [x, y] of [[49, 10], [50, 60], [10, 101], [-1, 10], [10, 153], [153, 10]]) assert.equal(padHit(x, y), null, `${x},${y}`);
  const R = padRect(393, 480, 'right'), Lf = padRect(393, 480, 'left');
  assert.equal(R.right, 393 - 10); assert.equal(Lf.left, 10); assert.equal(Lf.left, 393 - R.right, 'mirrored'); assert.equal(R.top, Lf.top);
  assert.equal(padRect(393, 480, 'right', { bottom: 20 }).bottom, 480 - 10 - 20, 'clear of the home indicator');
  assert.equal(padDefault({ coarse: true, fine: false }), 'right', 'a phone or tablet');
  assert.equal(padDefault({ coarse: true, fine: true }), 'off', 'a touch laptop');
  assert.equal(padDefault({ coarse: false, fine: true }), 'off', 'a desktop');
  assert.equal(padSetting({ pad: 'left' }, { coarse: false, fine: true }), 'left', 'your choice wins');
  assert.equal(padSetting({ pad: 'sideways' }, { coarse: true, fine: false }), 'right', 'a bad value falls back');
  assert.equal(padSide('right', true), 'left', 'on its side the pad goes away from the column');
  assert.equal(padSide('off', true), 'off');
  assert.equal(padSide('left', false), 'left');
  const css = read('css/style.css').replace(/\s+/g, ' ');
  assert.match(css, /#pad\{position:absolute;right:10px;bottom:10px;z-index:3;display:grid;grid-template-columns:repeat\(3,48px\);grid-template-rows:repeat\(3,48px\);gap:4px;touch-action:none/);
  assert.match(css, /#pad\[hidden\]\{display:none\}/, 'off means gone');
});

test('the pad and Text and hints: Off, Right, Left round trip into meta; map zoom − and + (PC3, PC4)', () => {
  const was = globalThis.document;
  const els = {}, segs = [];
  const mk = (id) => (els[id] ||= { id, onclick: null, focus() {}, dataset: {} });
  globalThis.document = { getElementById: mk, querySelectorAll: (q) => (q.includes('data-pad-set') ? segs : []), querySelector: () => null };
  try {
    const ui = Object.create(UI.prototype);
    ui.meta = { zoom: 26 }; ui.r = { zoom: 26 }; ui.pointerEnv = { coarse: true, fine: false };
    let saved = 0, placed = 0, drawn = 0;
    ui.saveMeta = () => saved++; ui.placePad = () => placed++; ui.persist = () => saved++;
    const html = ui.readingRows();
    assert.match(html, /data-pad-set="right" aria-pressed="true"/, 'right by default on a finger');
    assert.match(html, /Map zoom/);
    for (const k of ['off', 'right', 'left']) segs.push({ dataset: { padSet: k }, onclick: null });
    ui.bindReadingRows(() => drawn++);
    segs[2].onclick();
    assert.equal(ui.meta.pad, 'left'); assert.ok(saved && placed && drawn);
    assert.match(ui.readingRows(), /data-pad-set="left" aria-pressed="true"/);
    segs[0].onclick();
    assert.equal(ui.padSetting(), 'off');
    els['rd-zin'].onclick();
    assert.equal(ui.r.zoom, 28); assert.equal(ui.meta.zoom, 28); assert.equal(ui.meta.zoomChosen, true);
    els['rd-zout'].onclick(); els['rd-zout'].onclick();
    assert.equal(ui.r.zoom, 24);
  } finally { globalThis.document = was; }
  const guide = read('src/ui-guide.js');
  assert.match(guide, /\$\{this\.readingRows\?\.\(\) \|\| ''\}/, 'the rows are in Text and hints');
  assert.match(guide, /this\.bindReadingRows\?\.\(draw\);/);
});

test('placeInspect: the card is inside the stage and never over the held square (300 cases)', () => {
  for (let k = 0; k < 300; k++) {
    const stageH = 200 + Math.floor(rnd() * 500), topIn = Math.floor(rnd() * 60), cs = 14 + 2 * Math.floor(rnd() * 16);
    const top = Math.floor(rnd() * (stageH - cs)), cell = { top, bottom: top + cs };
    const tipH = 40 + Math.floor(rnd() * 260);
    const w = placeInspect(cell, tipH, stageH, topIn, 0);
    assert.ok(w.top >= 0 && w.top + w.maxH <= stageH, `inside: ${JSON.stringify({ w, stageH })}`);
    assert.ok(w.maxH <= tipH);
    if (w.maxH > 0) assert.ok(w.top + w.maxH <= cell.top || w.top >= cell.bottom, `over the square: ${JSON.stringify({ w, cell, tipH, stageH, topIn })}`);
    // Room on the far side for the whole card: it gets it.
    const lower = (cell.top + cell.bottom) / 2 > (topIn + stageH) / 2;
    if (lower && cell.top - 8 - (topIn + 8) >= tipH) assert.equal(w.maxH, tipH);
  }
  assert.deepEqual(placeInspect({ top: 400, bottom: 422 }, 100, 500, 44), { top: 52, maxH: 100 }, 'a low square: under the strip');
  assert.deepEqual(placeInspect({ top: 100, bottom: 122 }, 100, 500, 44), { top: 392, maxH: 100 }, 'a high square: above the bottom');
  // The card draws over the hint toast (z-index 6) and the guide chip (5), and old facts go once a turn passes.
  const css = read('css/style.css').replace(/\s+/g, ' ');
  assert.match(css, /#tip\.touch\{[^}]*z-index:7\}/, 'the card is on top');
  assert.match(read('src/ui-guide.js'), /#hint-toast\{[^}]*z-index:6;/, 'the toast is under it');
  const tc = read('src/ui-touchctl.js');
  assert.match(tc, /if \(this\.inspecting && \(!g\?\.player \|\| this\.inspectAtTurn !== `\$\{g\.s\.turn\}:\$\{g\.player\.x\},\$\{g\.player\.y\}`\)\) this\.endInspect\(\);/, 'after() puts away a stale card');
  assert.match(tc.slice(tc.indexOf('P.padAct = '), tc.indexOf('P.tapAim = ')), /this\.endInspect\(\);/, 'the pad puts it away');
});

test('the aim starts away from you with nothing in reach: the way you last stepped, else the clearest (all devices, PC7)', () => {
  const g = game(1), p = g.player;
  g.s.monsters = [];
  for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1], null]) {
    const a = defaultAim(g, 6, dir);
    assert.ok(a.x !== p.x || a.y !== p.y, 'never on you');
    const path = g.throwPath(a.x, a.y), end = path[path.length - 1];
    assert.ok(Math.max(Math.abs(end[0] - p.x), Math.abs(end[1] - p.y)) >= 2, `the throw lands 2 or more away: ${JSON.stringify({ dir, a, end })}`);
  }
  // A way with room is kept.
  for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (g.walkableAt(p.x + d[0], p.y + d[1]) && g.walkableAt(p.x + 2 * d[0], p.y + 2 * d[1]) && g.walkableAt(p.x + 3 * d[0], p.y + 3 * d[1])) {
      const a = defaultAim(g, 6, d);
      assert.equal(Math.sign(a.x - p.x), d[0]); assert.equal(Math.sign(a.y - p.y), d[1]);
    }
  }
  const ui = read('src/ui.js');
  assert.match(ui, /const first = list\[0\] \|\| defaultAim\(g, reach, this\.lastStep\);/, 'startTarget uses it');
  assert.ok(!/first \? first\.x : p\.x \+ 1/.test(ui.slice(ui.indexOf('  startTarget('), ui.indexOf('  setTarget('))), 'the square east of you is gone');
  assert.match(ui, /this\.lastStep = \[pp\.x - was\.x, pp\.y - was\.y\];/, 'after() keeps the last step');
});

test('two taps to aim on touch; a mouse keeps one click; a finger never hovers (PC1, PC7)', () => {
  const ui = read('src/ui.js');
  assert.match(ui, /if \(this\.targeting\) \{ if \(this\.tapAim\?\.\(c\)\) return; this\.setTarget\(c\.x, c\.y\); this\.fire\(\); return; \}/);
  assert.match(ui, /if \(!g \|\| !g\.level \|\| e\.pointerType === 'touch'\) return;/, 'onHover ignores a finger');
  assert.match(ui, /map\.addEventListener\('pointerleave', \(e\) => \{ if \(e\.pointerType === 'touch'\) return;/, 'lifting a finger leaves the card up');
  // tapAim, on a stub.
  const u = Object.create(UI.prototype);
  let fired = 0; const set = [];
  u.fire = () => fired++; u.setTarget = (x, y) => { set.push([x, y]); u.targeting.x = x; u.targeting.y = y; };
  u.targeting = { x: 0, y: 0 };
  u.lastPointer = 'mouse';
  assert.equal(u.tapAim({ x: 3, y: 4 }), false, 'a mouse: one click, as before');
  u.lastPointer = 'touch';
  assert.equal(u.tapAim({ x: 3, y: 4 }), true); assert.equal(fired, 0, 'the first tap aims');
  assert.equal(u.tapAim({ x: 5, y: 4 }), true); assert.equal(fired, 0, 'a tap elsewhere moves the aim');
  assert.equal(u.tapAim({ x: 5, y: 4 }), true); assert.equal(fired, 1, 'a second tap on the same square lets fly');
  assert.deepEqual(set, [[3, 4], [5, 4]]);
});

test('touch wording: no hint that names a key keeps press, hover, click or a bare key (PC8)', () => {
  const words = /\b(press|hover|click)\b/i;
  let n = 0;
  for (const h of HINTS) {
    const t = h.text;
    if (!words.test(t)) continue;
    n++;
    const out = touchText(t, KEYMAP);
    assert.ok(!words.test(out), `${h.id}: ${out}`);
    assert.ok(!/\((\S{1,2})\)/.test(out.replace(/\(✝[^)]*\)|\(\d+[^)]*\)/g, '')), `${h.id}: a key in brackets: ${out}`);
    assert.ok(!/\b[Tt]ap \S{1,2}\b(?! ›)/.test(out.replace(/Tap (Up|Zap|Pack|Help|Menu|Rest)\b/g, '')), `${h.id}: a bare key after Tap: ${out}`);
  }
  assert.ok(n >= 12, `${n} hints checked`);
  // Round ten review: every hint that teaches a key (h.key), and the shoot refusal, with or
  // without "press": no bare key letter is left for a finger ("v throws a dagger", "g beside one").
  const bare = (out, k) => new RegExp(`(^|[^\\w'’])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w'’]|$)`).test(out);
  let keyed = 0;
  for (const h of HINTS) {
    if (!h.key || h.key.length !== 1 || h.key === 'a') continue; // a: the word, not the Lance key
    keyed++;
    const out = touchText(h.text, KEYMAP);
    assert.ok(!bare(out, h.key), `${h.id}: the bare key ${h.key} on a phone: ${out}`);
  }
  assert.ok(keyed >= 10 && HINTS.some((h) => h.id === 'keep-away' && h.key === 'v'), `${keyed} keyed hints, the keep-away hint among them`);
  assert.match(touchText(HINTS.find((h) => h.id === 'keep-away').text, KEYMAP), /tap Shoot to throw a dagger or stone/);
  assert.match(touchText(HINTS.find((h) => h.id === 'roots').text, KEYMAP), /tap Pick up beside one/);
  const none = touchText(FIRE_TEXT.none, KEYMAP);
  assert.ok(!bare(none, 'v') && /tap Shoot to throw them instead/.test(none), `the shoot refusal on a phone: ${none}`);
  assert.equal(touchText('Press any key.', KEYMAP), 'Tap Go on.');
  assert.equal(touchText('Exploring... press any key to stop', KEYMAP), 'Exploring... tap to stop');
  assert.equal(touchText('Throw a flask: aim with mouse or arrows, Tab cycles targets, Enter throws, Esc cancels', KEYMAP), 'Throw a flask: tap a square, then again');
  assert.equal(touchText('Careful: the splash will reach you! Enter to throw anyway, Esc cancels', KEYMAP), 'Careful: the splash will reach you! Tap it again to throw anyway');
  assert.equal(touchText('Drink a potion, or rest (r) when nothing is near.', KEYMAP), 'Drink a potion, or rest when nothing is near.');
  assert.equal(touchText('Hover over a monster to see it.', KEYMAP), 'Hold a finger on a monster to see it.');
  assert.equal(touchText('Enter Buy', KEYMAP), 'Buy');
  // Sweep log lines: spare gear left lying names Pick up; the canal ask names no key or button.
  assert.equal(touchText('You leave a dagger: your pack is nearly full. Press g to take it.', KEYMAP), 'You leave a dagger: your pack is nearly full. Tap Pick up to take it.');
  const swim = 'The way on is through the canal. It is 3 strokes, and each has a 1 in 10 chance to cost one of your 2 flasks of oil. Do the same again to swim.'; // round ten's wording (src/waterways.js MSG.askSwim)
  assert.equal(touchText(swim, KEYMAP), swim);
  // Taking a set-down lantern back is the bar's Pick up lantern, not the tray's Set down (which then reads Pick up).
  assert.match(touchText(HINTS.find((h) => h.id === 'set-down').text, KEYMAP), /tap Pick up lantern to take it back\.$/);
  assert.equal(touchText('Walk back to it and press d or g to pick it up.', KEYMAP), 'Walk back to it and tap Pick up lantern to pick it up.');
  assert.equal(touchText('Press d to set it down.', KEYMAP), 'Tap Light › Set down to set it down.');
  // The lamplighter's line on the guide card (and its town bubble) in a finger's words too.
  for (const l of GUIDE_LINES) assert.ok(!/\((\S)\)/.test(touchText(l, KEYMAP)), l);
  assert.match(read('src/ui-guide.js'), /esc\(this\.touchWords \? this\.touchWords\(said\) : said\)/, 'renderGuide says it for a finger');
  assert.equal(touchText('You hit it (x2). Devotion (5).', KEYMAP), 'You hit it (x2). Devotion (5).', 'not every bracket is a key');
  // Every key's action has a name to say.
  for (const a of new Set(Object.values(KEYMAP))) assert.ok(TOUCH_LABELS[a], `a label for ${a}`);
  // The guide's objectives on touch carry no key chip.
  for (const id of Object.keys(TOUCH_OBJECTIVES)) assert.ok(OBJECTIVES.some((o) => o.id === id), id);
  const u = Object.create(UI.prototype); u.touch = true;
  for (const o of OBJECTIVES) { const t = u.touchObjective(o); assert.equal(t.key, null); assert.ok(!words.test(t.text)); }
  u.touch = false;
  assert.equal(u.touchObjective(OBJECTIVES[1]), OBJECTIVES[1], 'a keyboard keeps the keys');
  const css = read('css/style.css').replace(/\s+/g, ' ');
  assert.match(css, /@media \(hover:none\)\{#log \.hk,#sheet\.nightcard \.any\{display:none\}\}/, 'a hint line’s key chip and "Press any key" go without hover');
});

test('every key’s action has a touch route, and the route is really there (PC5, PC10)', () => {
  const html = read('index.html');
  const actions = new Set([...Object.values(KEYMAP), ...Object.values(effectiveKeymap(KEYMAP, {}))]);
  const bar = new Set(TOUCH_ACTIONS.map((a) => a.act)), more = new Set(TOUCH_MORE.map((a) => a.act).filter(Boolean)), light = new Set([...TOUCH_LIGHT, 'dialdown', 'dialup', 'lantern']);
  for (const a of actions) {
    const r = TOUCH_ROUTES[a];
    assert.ok(r || TOUCH_SKIP[a], `no touch route for ${a}: add it to TOUCH_ROUTES (src/ui-touchctl.js) or TOUCH_SKIP with a reason`);
    if (!r) continue;
    if (r === 'bar') assert.ok(bar.has(a), `${a} on the bar`);
    if (r === 'more') assert.ok(more.has(a), `${a} in More`);
    if (r === 'light') assert.ok(light.has(a), `${a} in the Light tray (or its notches)`);
    if (r === 'pad') assert.equal(a, 'wait');
    if (r === 'map') assert.ok(['zoomin', 'zoomout'].includes(a) && more.has(a), `${a}: a pinch, and More`);
    if (r === 'header') assert.ok({ help: 'b-help', sound: 'b-sound', menu: 'b-menu' }[a] && html.includes(`id="${{ help: 'b-help', sound: 'b-sound', menu: 'b-menu' }[a]}"`), a);
  }
  // Wait and pick up are also in More (the pad can be off).
  assert.ok(more.has('wait') && more.has('pickup'));
  assert.deepEqual(TOUCH_ACTIONS.map((a) => a.label), ['Explore', 'Rest', 'Down', 'Up', 'Light', 'Throw', 'Zap', 'Shoot', 'Rites', 'Pack', 'Char', 'More']);
  const g = game(1);
  assert.ok(!TOUCH_ACTIONS.find((a) => a.act === 'rites').when(g), 'Rites only for a school');
  const css = read('css/style.css').replace(/\s+/g, ' ');
  assert.match(css, /html\.touch #tbar\{display:contents\} html\.touch #actions > button\{display:none\}/, 'the keyboard’s buttons stay in the page, hidden on touch');
});

test('the context chips: the stairs, what is underfoot, the lantern, Knock, a lit lamp’s ride (PC5)', () => {
  const g = game(1), p = g.player;
  g.s.monsters = [];
  assert.deepEqual(touchContext(g), [], 'nothing here (the stairs up you arrived on have Up)');
  const s = g.level.stairs; p.x = s.x; p.y = s.y; g.afterMove();
  assert.deepEqual(touchContext(g).map((c) => c.label), ['Take stairs']);
  g.s.items.push(g.makeItem('oil', { x: p.x, y: p.y }));
  assert.deepEqual(touchContext(g).map((c) => c.act), ['pickup', 'stairs']);
  g.setDial(0);
  assert.ok(touchContext(g).some((c) => c.label === 'Knock'), 'shuttered below ground: Knock');
  // A lit lamp: Ride home, first.
  for (let d = 2; d <= 8; d++) {
    g.enterLevel(d, { arrive: 'down' });
    if (!g.level.lamp) continue;
    g.s.monsters = [];
    const l = g.level.lamp;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (g.walkableAt(l.x + dx, l.y + dy)) { p.x = l.x + dx; p.y = l.y + dy; g.afterMove(); break; }
    assert.ok(['Kindle it', 'Coax it'].includes(touchContext(g)[0]?.label), 'a dead lamp: kindle it');
    g.setDial(2); g.lightLamp();
    // 'lamp', not 'pickup', since the long game's fix: a ride button never picks up what lies at your feet.
    assert.deepEqual(touchContext(g)[0], { act: 'lamp', label: 'Ride home' });
    break;
  }
});

test('the Light tray: four notches, the arts with their oil, Set down, Lightview, Knock below ground (PC6)', () => {
  const town = game(0);
  let m = lightTrayModel(town);
  assert.equal(m.notches.length, 4);
  assert.ok(m.items.find((x) => x.act === 'flash').off, 'no flash in town');
  assert.ok(!m.items.some((x) => x.act === 'knock'), 'no knock in town');
  const g = game(1);
  g.player.oil = 500; g.player.flashAt = 0;
  m = lightTrayModel(g, { lightview: true });
  assert.deepEqual(m.items.map((x) => x.act), ['flash', 'lance', 'spill', 'setdown', 'lightview', 'knock']);
  assert.ok(!m.items.find((x) => x.act === 'flash').off);
  assert.match(m.items.find((x) => x.act === 'flash').small, /^\d+ oil$/);
  assert.equal(m.items.find((x) => x.act === 'lightview').pressed, true);
  assert.equal(m.notches.filter((n) => n.cur).length, 1);
  g.flash();
  assert.match(lightTrayModel(g).items.find((x) => x.act === 'flash').small, /^in \d+$/, 'the wick cools');
  g.lanternKey(); // set it down
  m = lightTrayModel(g);
  assert.equal(m.items.find((x) => x.act === 'setdown').label, 'Pick up');
  assert.ok(m.notches.every((n) => !n.can), 'no dial while it is set down');
  const html = lightTrayHtml(lightTrayModel(game(1)));
  assert.equal((html.match(/data-dial="/g) || []).length, 4);
  for (const a of TOUCH_LIGHT) assert.ok(html.includes(`data-lt="${a}"`), a);
  const css = read('css/style.css').replace(/\s+/g, ' ');
  assert.match(css, /#lantern-tray button\{flex:1 0 auto;min-width:52px;min-height:44px;/, '44 px');
  // The strip's lantern and oil open the tray on touch, the drawer without a finger.
  assert.match(read('src/ui-touch.js'), /else if \(this\.touch && this\.setTray\) this\.setTray\(!this\.trayOpen\);/);
});

test('hold tips on panel rows: data-tip-fn, a finger only (PC2)', () => {
  const tips = read('src/ui-tips.js'), ui = read('src/ui.js');
  assert.match(tips, /const tipOwner = \(node, touch = false\) => \{\n\s+const el = node\?\.closest\?\.\(touch \? '\[title\],\[data-tip\],\[data-tip-fn\]' : '\[title\],\[data-tip\]'\);/);
  assert.match(tips, /const fn = mode === 'touch' && el\.dataset\.tipFn && UI\.tipFns\?\.\[el\.dataset\.tipFn\];/, 'a mouse keeps the title');
  assert.match(ui, /data-mon="\$\{m\.id\}" data-tip-fn="mon"/);
  assert.match(ui, /data-item="\$\{it\.id\}" data-tip-fn="item"\$\{tip\}/);
  assert.ok(typeof UI.tipFns.mon === 'function' && typeof UI.tipFns.item === 'function');
  const g = game(1), u = Object.create(UI.prototype); u.game = g;
  const it = g.player.inv[0];
  const html = UI.tipFns.item({ dataset: { item: String(it.id) } }, u);
  assert.ok(html.includes(g.itemName(it).replace(/&/g, '&amp;').replace(/'/g, '&#39;')) || html.includes('<h4>'), html);
});

test('teaching: the touch hint (a finger only), the Touch tab names the pad, hold and pinch (PC9)', () => {
  const h = HINTS.find((x) => x.id === 'touch');
  const g = game(1);
  assert.equal(!!h.when(g, { t: 'tick' }), false, 'not without a finger (the bot never sets it)');
  g.touchControls = true;
  assert.equal(!!h.when(g, { t: 'tick' }), true);
  const t = game(0); t.touchControls = true;
  assert.equal(!!h.when(t, { t: 'tick' }), false, 'not in town');
  assert.ok(!/\b(press|hover|click)\b/i.test(h.text));
  const tab = HELP_TABS.find((x) => x.id === 'touch');
  const words = tabText(tab, {});
  assert.ok(words.split(' ').length < 280, `${words.split(' ').length} words`);
  for (const w of ['pad', 'Hold', 'Pinch', 'Light', 'More', 'tap it again']) assert.ok(words.includes(w), w);
  assert.match(WHATS_NEW.find((b) => b.id === 'access').text, /hold anything to read it, pinch to zoom, drag the map to look around, walk with the move pad/);
});

test('fixes9 phone-2: the Lightview panel speaks a finger\'s words on touch, a mouse\'s otherwise', () => {
  const g = game(1);
  const u = Object.create(UI.prototype);
  u.touch = true;
  const touch = lightviewPanelHtml(g, (t) => u.touchWords(t));
  assert.match(touch, /Hold a finger on a tile to see why/);
  assert.doesNotMatch(touch, /Hover|\(f\)/);
  assert.match(lightviewPanelHtml(g), /Shutter \(f\)[^]*Hover a tile to see why/);
  u.touch = false;
  assert.match(lightviewPanelHtml(g, (t) => u.touchWords(t)), /Hover a tile/);
});


test('fixes9 review: a dart trap\'s "Click." is a sound, said the same on touch; a click to do something is still a tap', () => {
  assert.equal(touchText('Click. Darts hiss out of the walls!', KEYMAP), 'Click. Darts hiss out of the walls!');
  assert.equal(touchText('Something clicks! Darts fly.', KEYMAP), 'Something clicks! Darts fly.');
  assert.equal(touchText('click a tile to walk there', KEYMAP), 'tap a tile to walk there');
  assert.equal(touchText('Click a tile, clicking twice', KEYMAP), 'Tap a tile, tapping twice');
});

// ---------- round ten, the phone ----------
// A fake document for the clear box: the stage at top 44, the strip 45 tall, and what else is asked for.
const fakeDoc = (rects) => ({ getElementById: (id) => {
  if (id === 'play') return { style: { setProperty() {} } };
  const r = rects[id]; if (!r) return null;
  return { hidden: false, classList: { contains: () => false }, getBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, ...r }) };
} });
test('fixes10: an open hint or lore toast pushes the clear box below it on a phone', () => {
  const was = globalThis.document;
  const box = (phone, extra) => {
    globalThis.document = fakeDoc({ stage: { top: 44 }, 'hud-strip': { height: 45 }, ...extra });
    const ui = Object.create(UI.prototype); ui.phone = phone; ui.r = { inset: {} };
    ui.syncInset();
    return ui.r.inset.top;
  };
  try {
    assert.equal(box(true, { 'hint-toast': { bottom: 245 } }), 245 - 44 + 8 + 4, 'below the hint, where it stops sliding, and 4 px more');
    assert.equal(box(true, { 'lore-toast': { bottom: 245 } }), 213, 'a Lore of Ruin find the same');
    assert.equal(box(true, { 'hint-toast': { bottom: 100 }, 'lore-toast': { bottom: 245 } }), 213, 'the lower of the two');
    assert.equal(box(true, {}), 45, 'with neither, the strip');
    assert.equal(box(true, { 'hint-toast': { bottom: 60 } }), 45, 'a toast above the strip’s foot changes nothing');
    assert.equal(box(false, { 'hint-toast': { bottom: 245 } }), 0, 'not off a phone');
  } finally { globalThis.document = was; }
  const src = read('src/ui-touch.js');
  assert.match(src, /new MutationObserver\(\(\) => \{ if \(this\.phone\) this\.syncInset\(\); \}\)\.observe\(stage, \{ childList: true \}\);/, 'a toast coming or going re-measures');
  const phone = read('css/style.css').replace(/\s+/g, ' ');
  assert.ok(phone.includes('#stage #lore-toast{top:calc(var(--strip-h, 0px) + 8px);max-width:calc(100% - 16px);width:max-content}'), 'a find is as wide as the screen allows, not a tall half-width column');
});

test('fixes10: focus going back to what opened a sheet is quiet (no tip hangs after Esc)', () => {
  const was = globalThis.document;
  globalThis.document = { getElementById: () => null };
  try {
    const ui = Object.create(UI.prototype);
    let seen = null;
    const r = (focus) => ({ el: { isConnected: true, disabled: false, getClientRects: () => [1], focus }, box: 'x', sel: null, i: -1 });
    UI.quietFocus = false;
    ui.focusOpener(r(function () { seen = UI.quietFocus; }));
    assert.equal(seen, true, 'quiet while focus goes back');
    assert.equal(UI.quietFocus, false, 'and loud again after');
    UI.quietFocus = true;
    ui.focusOpener(r(function () { seen = UI.quietFocus; }));
    assert.equal(UI.quietFocus, true, 'a caller that was already quiet stays quiet (src/ui.js renderSide)');
    UI.quietFocus = false;
    assert.throws(() => ui.focusOpener(r(() => { throw new Error('gone'); })), /gone/);
    assert.equal(UI.quietFocus, false, 'loud again even when focus throws');
  } finally { globalThis.document = was; UI.quietFocus = false; }
});

test('fixes10: the arrival card goes at a finger’s first touch, and the touch still acts', () => {
  const src = read('src/ui-touchctl.js');
  assert.match(src, /for \(const el of \[stage, actions\]\) el\?\.addEventListener\('pointerdown', \(e\) => \{ if \(e\.pointerType === 'touch' && this\.districtCard\) this\.hideDistrictCard\(\); \}, true\);/);
  const css = read('css/style.css').replace(/\s+/g, ' ');
  assert.ok(css.includes('html.touch #district-card .plate{pointer-events:none}'), 'on touch its plate takes no touches');
  assert.match(read('src/ui-districts.js'), /a finger's first\n\/\/ touch \(src\/ui-touchctl\.js\)/);
});

test('fixes10: on a phone the Character sheet’s Close and Help’s last row stay in view while the sheet scrolls', () => {
  const css = read('css/style.css').replace(/\s+/g, ' ');
  const phone = css.slice(css.indexOf(`@media ${PHONE_MQ.replace(/: /g, ':')}{`), css.indexOf('@media (max-width:360px)'));
  assert.ok(phone.includes('#sheet .btns:has(> #ch-close),#sheet .help-foot{position:sticky;bottom:-16px;z-index:1;background:var(--panel);padding:10px 0}'), 'sticky to the sheet’s foot');
  assert.ok(phone.includes('html.touch #modal #sheet .help-foot{flex-wrap:nowrap;overflow-x:auto'), 'Help’s row is one row on a finger');
  const before = css.slice(0, css.indexOf(`@media ${PHONE_MQ.replace(/: /g, ':')}{`));
  assert.ok(!before.includes('help-foot') && !before.includes('#ch-close'), 'a desktop is unchanged');
  assert.match(read('src/ui.js'), /<div class="btns"><button class="btn main" id="ch-close">/, 'the row the rule names');
});

test('fixes10: a one-finger drag looks around; a hold, a tap and a pinch are as before', () => {
  const d = (x, y, t, id = 1) => ({ type: 'down', id, x, y, t }), m = (x, y, t, id = 1) => ({ type: 'move', id, x, y, t }), u = (x, y, t, id = 1) => ({ type: 'up', id, x, y, t });
  const drag = run([d(100, 100, 0), ...Array.from({ length: 10 }, (_, i) => m(100 + 12 * (i + 1), 100 - 3 * (i + 1), 20 * (i + 1))), u(220, 70, 260)]);
  assert.equal(drag.outs.length, 10, 'a pan for every move past the first 10 px, nothing on the lift');
  assert.ok(drag.outs.every((o) => o.pan), JSON.stringify(drag.outs));
  assert.deepEqual(drag.outs.reduce((a, o) => [a[0] + o.pan[0], a[1] + o.pan[1]], [0, 0]), [120, -30], 'the pans add up to the whole drag');
  assert.deepEqual(run([d(10, 10, 0), { type: 'tick', t: 450 }, m(60, 10, 500), u(60, 10, 600)]).outs, ['hold', 'swallow'], 'a held finger never pans');
  const pinch = run([d(100, 100, 0), m(130, 100, 20), d(300, 100, 40, 2), m(350, 100, 60, 2), m(140, 100, 70), u(350, 100, 80, 2), m(150, 100, 90), u(150, 100, 100)]);
  assert.deepEqual(pinch.outs[0], { pan: [30, 0] });
  assert.equal(pinch.outs[1], 'pinch-start', 'a second finger turns a drag into a pinch');
  assert.ok(pinch.outs.slice(1).every((o) => !o.pan), 'and nothing pans after it');
  assert.deepEqual(run([d(10, 10, 0), m(18, 10, 50), u(18, 10, 100)]).outs, ['tap'], '8 px is still a tap');
  // The camera: the aim moves with the pan; panBy never takes the view further past the level's edge than it is.
  const aim = Renderer.prototype.camAim, g = { dangers: () => [], player: { x: 30, y: 12 } }, pp = { x: 30, y: 12 };
  const a0 = aim.call({ W: 400, H: 600, inset: { top: 45 } }, g, pp, 22), a1 = aim.call({ W: 400, H: 600, inset: { top: 45 }, pan: { x: 2, y: -1 } }, g, pp, 22);
  assert.ok(Math.abs(a1.x - a0.x - 2) < 1e-9 && Math.abs(a1.y - a0.y + 1) < 1e-9, 'the unpanned aim plus the pan');
  const r = { g: { level: { w: 40, h: 20 } }, cam: { x: 38, y: 1 }, pan: { x: 0, y: 0 } };
  Renderer.prototype.panBy.call(r, 5, -5);
  assert.deepEqual(r.cam, { x: 39, y: 0 }); assert.deepEqual(r.pan, { x: 1, y: -1 });
  Renderer.prototype.panBy.call({ g: {}, cam: null, pan: { x: 0, y: 0 } }, 1, 1); // no level: nothing, no throw
  // A camera already past the edge (the phone's clear box offsets it: bottom rows in portrait, left columns in landscape):
  // a drag further out moves nothing, a drag back in moves exactly the finger's way, never a jump.
  const past = { g: { level: { w: 72, h: 40 } }, cam: { x: -2.68, y: 40.66 }, pan: { x: 0, y: 0 } };
  Renderer.prototype.panBy.call(past, -0.5, 0.5);
  assert.deepEqual(past.cam, { x: -2.68, y: 40.66 }, 'no further past the edge'); assert.deepEqual(past.pan, { x: 0, y: 0 });
  Renderer.prototype.panBy.call(past, 0.5, -0.5);
  assert.ok(Math.abs(past.pan.x - 0.5) < 1e-9 && Math.abs(past.pan.y + 0.5) < 1e-9, 'back in: exactly the drag, no jump');
  assert.ok(Math.abs(past.cam.x + 2.18) < 1e-9 && Math.abs(past.cam.y - 40.16) < 1e-9);
  const src = read('src/ui-touchctl.js'), rnd = read('src/render.js');
  assert.match(src, /if \(k !== this\.panKey\) \{ this\.panKey = k; if \(this\.r\) this\.r\.pan = \{ x: 0, y: 0 \}; \}/, 'the next move, wait or run step brings the view back');
  assert.match(src, /\$\{this\.game\.s\.depth\}:\$\{this\.game\.s\.turn\}:\$\{this\.game\.player\.x\},\$\{this\.game\.player\.y\}/);
  assert.match(src, /if \(!Object\.keys\(gs\.ptrs\)\.length\) edge = !!this\.phone && e\.clientX >= map\.getBoundingClientRect\(\)\.right - EDGE_PX;/, 'a drag from the right edge on a phone opens the drawer, not a look');
  assert.match(src, /else if \(o && typeof o === 'object' && o\.pan\) \{ clearTimeout\(timer\); timer = 0; if \(!edge && this\.game\?\.level\) this\.r\.panBy\(-o\.pan\[0\] \/ this\.r\.zoom, -o\.pan\[1\] \/ this\.r\.zoom\); \}/, 'a pan clears the hold timer');
  for (const at of ['this.cam = null;\n    this.pan = { x: 0, y: 0 };', "setGame(g) { this.g = g; this.disp.clear(); this.cam = null; this.pan = { x: 0, y: 0 };", "case 'level': this.disp.clear(); this.cam = null; this.pan = { x: 0, y: 0 };"]) assert.ok(rnd.includes(at), at);
});

test('fixes10: teaching the drag (a hint from depth 2 on a finger, the Touch tab, the access line)', () => {
  const h = HINTS.find((x) => x.id === 'touch-pan');
  assert.ok(h && HINTS.indexOf(h) === HINTS.findIndex((x) => x.id === 'touch') + 1, 'after the touch hint');
  const g2 = game(2);
  assert.equal(!!h.when(g2, { t: 'tick' }), false, 'not without a finger (the bot never sets it)');
  g2.touchControls = true;
  assert.equal(!!h.when(g2, { t: 'tick' }), true);
  const g1 = game(1); g1.touchControls = true;
  assert.equal(!!h.when(g1, { t: 'tick' }), false, 'not on depth 1, where the touch hint has its turn');
  assert.doesNotThrow(() => h.when({}, { t: 'tick' }));
  assert.ok(!/\b(press|hover|click)\b/i.test(h.text));
  const words = tabText(HELP_TABS.find((x) => x.id === 'touch'), {});
  assert.ok(/<b>drag<\/b> it to look around|drag it to look around/.test(words), 'the Touch tab');
  assert.ok(words.split(' ').length < 280, `${words.split(' ').length} words`);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
