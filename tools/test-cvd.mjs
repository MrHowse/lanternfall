#!/usr/bin/env node
// The colour-blind audit (group 11g): the ?cvd developer filter (src/cvd.js)
// stays off unless asked for and never ships turned on; and the fixes it led to
// stay fixed: spotted traps each have their own glyph, no two terrains that can
// meet share a glyph with colours a colour-blind eye can't tell apart, a gear
// comparison says better or worse as a shape and in words, and Lightview
// numbers its tiles at every zoom.
// Run with: node tools/test-cvd.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CVD, cvdKind, cvdColour, cvdMatrixValues, installCvd } from '../src/cvd.js';
import { LOOK, TRAP_GLYPHS } from '../src/render.js';
import { TILE, T, TRAP_TILE } from '../src/tiles.js';
import { SURFACES } from '../src/data/surfaces.js';
import { gearRowHtml } from '../src/ui.js';
import { LV_DIGITS_MIN, LV_WASH, LV_INK } from '../src/render-lightview.js';

let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// CIE L*a*b* and the plain (1976) distance between two '#rrggbb' colours.
const lab = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const worst = (a, b) => Math.min(...Object.keys(CVD).map((k) => dE(cvdColour(a, k), cvdColour(b, k))));

test('?cvd is read only from the query, and only its three kinds', () => {
  assert.equal(cvdKind(''), null);
  assert.equal(cvdKind(undefined), null);
  assert.equal(cvdKind('?seed=1'), null);
  assert.equal(cvdKind('?cvd=deut'), 'deut');
  assert.equal(cvdKind('?a=1&cvd=prot'), 'prot');
  assert.equal(cvdKind('cvd=trit'), 'trit');
  for (const bad of ['?cvd=', '?cvd=1', '?cvd=DEUT', '?cvd=toString', '?cvd=__proto__']) assert.equal(cvdKind(bad), null, bad);
  assert.equal(cvdMatrixValues('deut').split(' ').length, 20);
});

test('without the query nothing is added to the page; with it, the filter and a label', () => {
  const made = [];
  const el = (tag) => { const e = { tag, style: {}, setAttribute() {}, children: [], appendChild(c) { this.children.push(c); } }; made.push(e); return e; };
  const doc = { body: el('body'), head: el('head'), createElement: el, createElementNS: (ns, tag) => el(tag) };
  made.length = 0;
  assert.equal(installCvd(doc, ''), null);
  assert.equal(installCvd(doc, '?seed=x'), null);
  assert.equal(made.length, 0, 'nothing made');
  assert.equal(installCvd(doc, '?cvd=trit'), 'trit');
  assert.match(doc.body.children[0].innerHTML, /<feColorMatrix type="matrix" values="1\.255528 /);
  assert.match(doc.head.children[0].textContent, /#app,#modal,#hud-tip\{filter:url\(#cvd-filter\)\}/);
  assert.match(doc.body.children[1].textContent, /tritanopia/);
});

test('it never ships turned on: nothing links to ?cvd, and the page has no filter', () => {
  for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css/style.css', 'css/fonts.css']) assert.ok(!/cvd/i.test(src(f)), f);
  // Only the UI's boot calls it, with no arguments (so it reads the real address).
  const users = readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js') && f !== 'cvd.js' && /installCvd|cvd\.js/.test(src('src/' + f)));
  assert.deepEqual(users, ['ui.js']);
  assert.match(src('src/ui.js'), /\n {4}installCvd\(\); \/\/ does nothing without \?cvd= in the address/);
  // No link in the game's own text carries it.
  for (const f of ['src/ui-help.js', 'src/ui-whatsnew.js', 'src/ui-version.js', 'src/offline.js']) assert.ok(!/[?&]cvd=/.test(src(f)), f);
});

test('the simulation keeps greys grey and moves the colours it should', () => {
  for (const k of Object.keys(CVD)) {
    const m = CVD[k].m;
    for (let r = 0; r < 3; r++) assert.ok(Math.abs(m[r * 3] + m[r * 3 + 1] + m[r * 3 + 2] - 1) < 0.01, `${k} row ${r} sums to 1`);
    assert.equal(cvdColour('#ffffff', k), '#ffffff');
    assert.equal(cvdColour('#000000', k), '#000000');
    assert.ok(dE(cvdColour('#808080', k), '#808080') < 1, `${k} grey`);
  }
  // Red and green are near each other for deuteranopia, apart for tritanopia.
  assert.ok(dE(cvdColour('#7ddf6a', 'deut'), cvdColour('#ff8a7a', 'deut')) < 15);
  assert.ok(dE(cvdColour('#7ddf6a', 'trit'), cvdColour('#ff8a7a', 'trit')) > 50);
});

test('each spotted trap has its own glyph (they were all ^)', () => {
  const kinds = Object.keys(TRAP_TILE);
  assert.deepEqual(kinds.sort(), Object.keys(TRAP_GLYPHS).sort());
  assert.equal(new Set(Object.values(TRAP_GLYPHS)).size, kinds.length);
  for (const [kind, t] of Object.entries(TRAP_TILE)) assert.deepEqual(LOOK[t].g, [TRAP_GLYPHS[kind]], kind);
  // No other terrain or surface draws with a trap's glyph.
  const traps = new Set(Object.values(TRAP_TILE).map(String));
  for (const [t, look] of Object.entries(LOOK)) if (!traps.has(t)) for (const g of look.g) assert.ok(!Object.values(TRAP_GLYPHS).includes(g), `${TILE[t]?.name} uses ${g}`);
  for (const s of Object.values(SURFACES)) assert.ok(!Object.values(TRAP_GLYPHS).includes(s.glyph), s.name);
});

test('terrains that can meet never share a glyph in colours only colour blindness makes alike', () => {
  // Pairs that never stand on the same level.
  const apart = [
    [T.FLOOR, T.PAVE], // the town is paved; below it is floor
    [T.KILN_COLD, T.CELLAR_ARCH], // the Wickworks and the Cellarways
    [T.DOOR, T.SHOP], // shop doors are in the town, which has no other doors
  ].map(([a, b]) => [a, b].sort((x, y) => x - y).join('|'));
  const looks = [
    ...Object.entries(LOOK).map(([t, l]) => ({ id: Number(t), name: TILE[t]?.name || t, glyphs: l.g.filter((g) => g.trim()), fg: l.fg })),
    ...Object.values(SURFACES).map((s) => ({ id: 's:' + s.name, name: s.name, glyphs: [s.glyph], fg: s.colour })),
  ].filter((l) => /^#[0-9a-f]{6}$/i.test(l.fg));
  const close = [];
  for (let i = 0; i < looks.length; i++) for (let j = i + 1; j < looks.length; j++) {
    const a = looks[i], b = looks[j];
    if (!a.glyphs.some((g) => b.glyphs.includes(g))) continue;
    if (apart.includes([a.id, b.id].sort((x, y) => x - y).join('|'))) continue;
    // Only what colour blindness takes away: a pair that looks alike to everyone
    // (a floor's odd ',' and burnt roots) is a different question.
    const d = worst(a.fg, b.fg);
    if (dE(a.fg, b.fg) >= 15 && d < 15) close.push(`${a.name} ${a.fg} / ${b.name} ${b.fg}: ${d.toFixed(1)}`);
  }
  assert.deepEqual(close, []);
});

test('a gear comparison says better or worse as a shape and in words, not by colour alone', () => {
  const up = gearRowHtml({ label: 'damage', was: '1-4', will: '1-10', better: true });
  const down = gearRowHtml({ label: 'accuracy', was: 75, will: 55, better: false });
  assert.match(up, /class="up">1-10<span class="mk" aria-hidden="true">▲<\/span><span class="sr-only"> \(better\)<\/span>/);
  assert.match(down, /class="down">55<span class="mk" aria-hidden="true">▼<\/span><span class="sr-only"> \(worse\)<\/span>/);
  assert.match(src('src/ui.js'), /rows\.map\(gearRowHtml\)/);
  assert.match(src('css/style.css'), /\.cmp \.mk\{/);
});

test('Lightview numbers every tile at every zoom, remembered ones faintly', () => {
  assert.ok(LV_DIGITS_MIN <= 14, 'the smallest zoom is 14');
  assert.equal(LV_WASH.length, 3); assert.equal(LV_INK.length, 3);
  const rl = src('src/render-lightview.js');
  assert.match(rl, /const digits = cs >= LV_DIGITS_MIN;/);
  assert.match(rl, /if \(digits\) \{ ctx\.fillStyle = LV_INK\[view\.memory\[i\]\]; ctx\.fillText\(String\(view\.memory\[i\]\)/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
