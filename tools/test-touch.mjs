#!/usr/bin/env node
// Tests for the phone layout (roadmap group 14; the sweep's Phone layout batch:
// src/ui-touch.js, css/style.css's PHONE blocks, src/render.js insetBox and the
// small-view terrain guard, the log written as a patch, the tap guard on sheets
// that open by themselves, Export on an iPhone's Home Screen app, the
// apple-touch-icon and the iOS meta). Pure parts are called directly; the rest
// is read from the source, as tools/test-polish.mjs does. The layout itself was
// checked in Chromium with Playwright's iPhone descriptors (see roadmap.md,
// group 14); real iOS Safari is unverified.
// Run with: node tools/test-touch.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { Game } from '../src/game.js';
import { makeRegistry } from './sim.mjs';
import { guardDrops, swipeOpens, swipeCloses, stripModel, stripHtml, whereShort, SHEET_GUARD_MS, PHONE_MQ, LANDSCAPE_MQ, EDGE_PX } from '../src/ui-touch.js';
import { insetBox, directTerrain, DIRECT_CELLS, Renderer } from '../src/render.js';
import { oilTurns } from '../src/ui-lantern.js';
import { logPatch, UI } from '../src/ui.js';
import { exportRoute, isIOS, IOS_SAVES_NOTE } from '../src/ui-saves.js';
import { HINTS } from '../src/data/hints.js';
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
  for (const sel of ['#actions button{min-height:44px;min-width:44px}', '#top .ghost{min-height:44px;min-width:44px}', '#side .lantern-gauge .lg-n{flex:none;width:44px;height:44px', '#side .lantern-gauge .lg-set{min-height:44px', '#side .row,#side .row.half,#gear .row{min-height:44px}', '.inv .list .row,.trade .list .row{min-height:44px}', '#stage #hint-toast button{min-width:44px;min-height:44px', '#stage #guide-card h4 .x{min-width:44px;min-height:44px', '#stage #guide-card .off{min-height:44px}', '#modal #sheet .help-tabs button{min-height:44px}']) assert.ok(coarse.includes(sel), sel);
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
  assert.match(a, /resume\(\) \{ if \(this\.ctx\?\.state === 'suspended' \|\| this\.ctx\?\.state === 'interrupted'\) this\.ctx\.resume\(\)/);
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
  assert.match(ui, /log\.addEventListener\('scroll', \(\) => \{ this\.logAtBottom = log\.scrollHeight - log\.scrollTop - log\.clientHeight < 30; \}, \{ passive: true \}\);/);
});

test('a closed guide card is not measured each turn on a phone', () => {
  const t = read('src/ui-touch.js');
  assert.match(t, /if \(this\.phone && \(this\.guideOpen \|\| this\.r\?\.inset\?\.bottom\)\) this\.syncInset\(\);/);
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
  assert.match(ui, /const eq = JSON\.stringify\(g\.player\.equip \|\| null\);\n\s+if \(eq !== this\.equipSeen\) \{ if \(this\.equipSeen != null && this\.equipGame === g\) this\.save\(true\);/);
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

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
