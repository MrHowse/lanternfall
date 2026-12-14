#!/usr/bin/env node
// The Relit City register (roadmap group 8): chron.flags.lamps keeps every city
// lamp anyone has ever relit (on how many nights, first when and by whom, and
// who else), the Shaft shows it, the Night card and the log tell of it, and it
// travels through export and import. In-run effects stay per run.
// Run with: node tools/test-register.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { advanceChronicle, emptyChronicle, normaliseChronicle, readChronicleText, CHRONICLE_VERSION } from '../src/chronicle.js';
import { lampEntry, lampRegister, registerLamp, foldLampLines, LAMP_COUNT } from '../src/lamps.js';
import { lampMarker, registerTip } from '../src/ui-lamps.js';
import { makeExport, readExport } from '../src/transfer.js';
import { SAVE_VERSION } from '../src/game.js';
import * as L from '../src/data/lamps.js';
import { STALL_TEXT } from '../src/data/stalls.js';
import { veteranChronicle, veteranLamps, v1VeteranText } from './chronicle-fixtures.mjs';
import { makeRegistry } from './sim.mjs';
import { HINTS } from '../src/data/hints.js';
import { WHATS_NEW } from '../src/ui-whatsnew.js';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const night = (c, name, depths, extra = {}) => advanceChronicle(c, { name, ...extra }, depths.map((depth) => ({ t: 'lampLit', depth })));

test('register: each lamp keeps how many nights it was relit, the first night and lighter, the last night and who', () => {
  let c = emptyChronicle();
  let r = night(c, 'Ada Fenn', [3, 5]);
  c = r.chron;
  assert.deepEqual(c.flags.lamps[3], { relit: 1, firstNight: 1, firstBy: 'Ada Fenn', lastNight: 1, byName: { 'Ada Fenn': 1 } });
  assert.equal(c.flags.lampsBefore, undefined, 'nothing relit before the register');
  c = night(c, 'Bram Coyle', [3]).chron;
  c = night(c, '', [3]).chron;
  c = night(c, 'Ada Fenn', [3, 3]).chron; // twice in one night counts once
  const e = lampEntry(c, 3);
  assert.equal(e.relit, 4);
  assert.equal(e.firstNight, 1); assert.equal(e.firstBy, 'Ada Fenn'); assert.equal(e.lastNight, 4);
  assert.deepEqual(e.byName, [['Ada Fenn', 2], ['Bram Coyle', 1], ['Someone', 1]]);
  assert.equal(c.totals.lampsLit, 6, 'the lifetime count still counts every lamp');
  assert.equal(lampEntry(c, 4), null, 'never relit');
  const R = lampRegister(c);
  assert.equal(R.total, 13); assert.equal(LAMP_COUNT, 13);
  assert.equal(R.ever, 2); assert.equal(R.unrecorded, 0);
  assert.equal(R.lamps.length, 13);
});

test('register: depths without a city lamp, and junk events, are not written', () => {
  const c = advanceChronicle(emptyChronicle(), { name: 'X' }, [{ t: 'lampLit', depth: 1 }, { t: 'lampLit', depth: 15 }, { t: 'lampLit', depth: 'x' }, { t: 'lampLit' }]).chron;
  assert.equal(lampRegister(c).ever, 0);
  assert.equal(c.totals.lampsLit, 4, 'the lifetime count is as before');
});

test('register: a name list stays short; the first lighter and tonight\'s never drop off', () => {
  let c = emptyChronicle();
  for (let i = 0; i < 20; i++) c = night(c, `Delver ${i}`, [7]).chron;
  c = night(c, 'Delver 19', [7]).chron;
  const e = lampEntry(c, 7);
  assert.equal(e.relit, 21);
  assert.equal(e.byName.length, L.REGISTER_NAMES);
  const names = e.byName.map(([k]) => k);
  assert.ok(names.includes('Delver 0'), 'the first lighter is kept');
  assert.ok(names.includes('Delver 19'));
  assert.deepEqual(e.byName[0], ['Delver 19', 2]);
});

test('register: the Night card tells of a lamp relit for the first time, once per night, folded; and when all thirteen have burned', () => {
  let c = emptyChronicle();
  let r = night(c, 'A', [2, 3, 4]);
  // Kept lamps burning down (src/kept.js) and the Warden's deeds (src/deeds.js) have their own lines.
  const noKept = (ls) => ls.filter((l) => !/has gone out|gutters\.$|^The Warden will remember/.test(l));
  r.changes = noKept(r.changes);
  // Long game III: a district's last lamp also opens its stall in Emberwell (src/stalls.js);
  // the Cellarways have one lamp, the Chandlers' Ward three.
  assert.deepEqual(r.changes, [L.REGISTER_TEXT.firstOne(2), STALL_TEXT.opens('The Cellarways'), L.REGISTER_TEXT.firstOne(3), L.REGISTER_TEXT.firstOne(4)]);
  assert.deepEqual(foldLampLines(['x', ...r.changes, 'y']), ['x', L.REGISTER_TEXT.firstMany([2, 3, 4]), STALL_TEXT.opens('The Cellarways'), 'y']);
  r = night(r.chron, 'B', [2, 5]);
  r.changes = noKept(r.changes);
  assert.deepEqual(r.changes, [L.REGISTER_TEXT.firstOne(5), STALL_TEXT.opens('The Chandlers’ Ward')], 'an old lamp says nothing');
  assert.deepEqual(foldLampLines(r.changes), r.changes);
  c = r.chron;
  c = night(c, 'C', [6, 7, 8, 9, 10, 11, 12, 13]).chron;
  assert.equal(c.flags.lampsAll, undefined);
  r = night(c, 'D', [14]);
  assert.deepEqual(noKept(r.changes), [L.REGISTER_TEXT.firstOne(14), STALL_TEXT.opens('Rootward'), L.REGISTER_TEXT.all(13)]);
  assert.equal(r.chron.flags.lampsAll, r.chron.night);
  assert.equal(lampRegister(r.chron).allNight, r.chron.night);
  assert.deepEqual(noKept(night(r.chron, 'E', [2, 14]).changes), [], 'said once');
});

test('register: an old Chronicle (lamps counted, no register) keeps its count as "before the register"', () => {
  const v1 = JSON.parse(v1VeteranText());
  const { chron } = readChronicleText(JSON.stringify(v1));
  assert.equal(chron.v, CHRONICLE_VERSION, 'no version step was needed');
  assert.equal(chron.flags.lamps, undefined, 'loading does not add the key');
  const lit = chron.totals.lampsLit;
  assert.ok(lit > 0);
  assert.equal(lampRegister(chron).unrecorded, lit);
  assert.equal(lampRegister(chron).ever, 0);
  const next = night(chron, 'Wren', [9]).chron;
  assert.equal(next.flags.lampsBefore, lit, 'kept when the register starts');
  assert.equal(next.totals.lampsLit, lit + 1);
  assert.equal(lampRegister(next).unrecorded, lit);
  assert.equal(lampRegister(next).ever, 1);
});

test('register: junk in a hand-edited Chronicle is read safely and mended on the next lamp', () => {
  for (const junk of [[1, 2], 'x', 5, null, { 3: 'x', 4: { relit: -2 }, 5: { relit: 2, byName: [1], firstBy: 7 } }]) {
    const c = normaliseChronicle({ v: CHRONICLE_VERSION, flags: { lamps: junk } });
    const R = lampRegister(c);
    assert.ok(R.ever <= 1);
    for (let d = 2; d <= 14; d++) lampMarker(null, d, c);
    const n = night(c, 'Ama', [3, 5]).chron;
    assert.equal(lampEntry(n, 3).relit >= 1, true);
    assert.equal(typeof n.flags.lamps, 'object');
  }
  const c = normaliseChronicle({ v: CHRONICLE_VERSION, flags: { lamps: { 5: { relit: 2, byName: [1], firstBy: 7 } } } });
  assert.deepEqual(lampEntry(c, 5), { depth: 5, relit: 2, firstNight: null, firstBy: null, lastNight: null, byName: [] });
  assert.match(registerTip(lampEntry(c, 5)), /First by someone, night \?/);
});

test('register: pure; advanceChronicle never changes its input', () => {
  const c = night(emptyChronicle(), 'A', [2]).chron;
  const snap = structuredClone(c);
  night(c, 'B', [2, 3]);
  assert.deepEqual(c, snap);
  assert.deepEqual(night(c, 'B', [2, 3]), night(c, 'B', [2, 3]));
});

test('register: in-run effects stay per run (town glow, the Warden, the line read s.lamps only)', () => {
  let c = emptyChronicle();
  c = night(c, 'A', [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]).chron;
  const g = new Game(reg).newRun('reg-run', 'wanderer', { chronicle: c });
  assert.deepEqual(g.s.lamps || {}, {});
  assert.equal(g.lampsLit(), 0);
  assert.equal(g.townGlow(), 0);
  assert.equal(g.wardenHpFor(), L.WARDEN_BASE_HP);
});

test('register: the log says whether a lamp has burned before, from the register as the night began', () => {
  let c = emptyChronicle();
  c = night(c, 'Ada Fenn', [4]).chron;
  c = night(c, 'Bram', [4]).chron;
  for (const [chron, want] of [[c, L.REGISTER_TEXT.before(2, 'Ada Fenn', 1)], [emptyChronicle(), L.REGISTER_TEXT.never]]) {
    const g = new Game(reg).newRun('reg-log', 'wanderer', { chronicle: chron });
    g.enterLevel(4, { arrive: 'down' });
    assert.ok(g.level.lamp, 'depth 4 has a lamp');
    g.lightLamp();
    const texts = g.s.log.map((l) => l.text);
    const at = texts.indexOf(L.LAMP_TEXT.lit);
    assert.ok(at >= 0);
    assert.equal(texts[at + 1], want);
  }
});

test('register: the Shaft marks every lamp on the title screen, and adds the count during a descent', () => {
  let c = night(emptyChronicle(), 'Ada', [3]).chron;
  c = night(c, 'Bram', [3]).chron;
  assert.match(lampMarker(null, 3, c), /lampmk ever/);
  assert.match(lampMarker(null, 3, c), /×2/);
  assert.match(lampMarker(null, 3, c), /First by Ada, night 1; last on night 2\. By Ada, Bram\./);
  assert.match(lampMarker(null, 4, c), /lampmk dark.*never relit/);
  assert.doesNotMatch(lampMarker(null, 4, c), /×/);
  assert.equal(lampMarker(null, 1, c), '', 'no lamp on depth 1');
  assert.equal(lampMarker(null, 15, c), '');
  assert.equal(lampMarker(null, 3), '', 'no Chronicle, no marks');
  const g = new Game(reg).newRun('reg-shaft', 'wanderer', { chronicle: c });
  g.s.stats.deepest = 2;
  assert.match(lampMarker(g, 3, c), /^<span class="lampreg solo" title="Not reached this descent\. Kept burning by the lamplighters: left alone, it burns tonight and one more night\. The register: relit on 2 nights[^"]*">Ψ×2<\/span>$/, 'not reached: only the count (and its kept nights, src/kept.js)');
  assert.equal(lampMarker(g, 4, c), '', 'not reached, never relit: nothing');
  g.s.lamps = { 3: true };
  assert.match(lampMarker(g, 3, c), /lampmk lit.*burns again\. The register: relit on 2 nights/);
  assert.match(registerTip(lampEntry(c, 3)), /on 2 nights/);
  assert.match(registerTip(lampEntry(night(emptyChronicle(), 'X', [3]).chron, 3)), /on one night/);
  // Names are escaped.
  const evil = night(emptyChronicle(), '<b>"x"</b>', [6]).chron;
  assert.doesNotMatch(lampMarker(null, 6, evil), /<b>"x"/);
});

test('register: export and import carry it whole (round trip)', () => {
  const vet = veteranChronicle(reg);
  const c = night(vet, 'Odile Marsh', [9, 12]).chron;
  assert.equal(lampRegister(c).ever, 13, 'the veteran has relit every lamp (long game III: the fixture turns round all thirteen)');
  const text = JSON.stringify(makeExport({ chronicle: c, settings: { zoom: 30 } }));
  const r = readExport(text, { saveVersion: SAVE_VERSION });
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.data.chronicle.flags.lamps, c.flags.lamps);
  assert.deepEqual(r.data.chronicle, c);
  assert.deepEqual(lampRegister(r.data.chronicle), lampRegister(c));
  // And the next night folds the same from either.
  assert.deepEqual(night(r.data.chronicle, 'Wren', [9]), night(c, 'Wren', [9]));
});

test('register: the veteran fixture has its lamps in the register', () => {
  const vet = veteranChronicle(reg);
  const R = lampRegister(vet);
  assert.equal(R.ever, 13);
  assert.equal(R.unrecorded, 0);
  // Four a night in turn round all thirteen (veteranLamps): count the nights each was relit.
  const relit = (d) => Array.from({ length: vet.night }, (_, i) => veteranLamps(i + 1)).filter((l) => l.includes(d)).length;
  for (let d = 2; d <= 14; d++) assert.equal(lampEntry(vet, d).relit, relit(d), `depth ${d}`);
  assert.equal(lampEntry(vet, 2).firstBy, 'Night 1');
  assert.equal(lampEntry(vet, 14).firstBy, 'Night 4');
  assert.equal(R.allNight, 4);
});

test('register: registerLamp is usable on its own (mods)', () => {
  const c = emptyChronicle(); c.night = 3;
  assert.deepEqual(registerLamp(c, 8, 'Kit'), [L.REGISTER_TEXT.firstOne(8)]);
  assert.equal(registerLamp(c, 8, 'Kit'), null, 'once a night');
  assert.equal(registerLamp(c, 99, 'Kit'), null);
});

test('register: taught by a hint once a lamp has caught, and in What\'s new', () => {
  const h = HINTS.find((x) => x.id === 'lamp-register');
  const g = new Game(reg).newRun('reg-hint', 'wanderer');
  g.enterLevel(4, { arrive: 'down' });
  assert.equal(h.when(g, { t: 'tick' }), false, 'no lamp lit yet');
  g.lightLamp();
  assert.equal(h.when(g, { t: 'tick' }), true);
  assert.equal(h.key, ';');
  assert.match(WHATS_NEW.find((b) => b.id === 'lamps').text, /register/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
