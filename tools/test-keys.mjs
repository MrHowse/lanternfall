#!/usr/bin/env node
// Keyboard remapping (group 11f): the rules in src/keys.js (defaults, swaps,
// unbinding, fixed keys, Shift-runs), the Keys sheet's words (src/ui-keys.js),
// Help following the changes (src/ui-help.js), and play reading the changed
// tables (UI.onKey and targetKey in src/ui.js, driven with stand-in events).
// Run with: node tools/test-keys.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UI, KEYMAP } from '../src/ui.js';
import { DIRS, DIR_IDS, DIR_VECS, DIR_KEYS, RESERVED, effectiveKeymap, effectiveDirs, bindKey, unbindAll, keysOf, dirKeysOf, keyFor, isFixedKey, isLetter, cleanOverrides, isEmpty, sheetDigit } from '../src/keys.js';
import { bindMessage, targetLabel, showKey, KEY_LABEL } from '../src/ui-keys.js';
import { HELP_TABS, keyRows, moveRows, MOVE_ROWS, tabText } from '../src/ui-help.js';
import { makeRegistry } from './sim.mjs';
import { Game } from '../src/game.js';

let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const tables = (ov) => ({ km: effectiveKeymap(KEYMAP, ov), dr: effectiveDirs(DIRS, ov) });
const bind = (ov, key, t) => bindKey(ov, key, t, KEYMAP, DIRS);

// Each key means one thing; the fixed keys mean what they always did; a moving
// letter's upper case is not an action; every direction keeps its arrow and numpad key.
function checkTables(ov, why = '') {
  const { km, dr } = tables(ov);
  for (const k of Object.keys(km)) assert.ok(!(k in dr), `${why}: ${k} both acts and moves`);
  for (const k of Object.keys(dr)) if (isLetter(k)) assert.ok(!(k.toUpperCase() in km) || k.toUpperCase() === k, `${why}: Shift+${k} runs but ${k.toUpperCase()} is ${km[k.toUpperCase()]}`);
  for (const k of Object.keys(KEYMAP)) if (isFixedKey(k)) assert.equal(km[k], KEYMAP[k], `${why}: fixed ${k}`);
  for (const k of Object.keys(DIRS)) if (isFixedKey(k)) assert.deepEqual(dr[k], DIRS[k], `${why}: fixed ${k}`);
  for (const [k, v] of Object.entries(dr)) assert.ok(DIR_IDS.some((id) => DIR_VECS[id][0] === v[0] && DIR_VECS[id][1] === v[1]), `${why}: ${k} moves somewhere odd`);
  // Overrides keep only what differs from the defaults, and survive the store.
  for (const [k, a] of Object.entries(ov.act || {})) assert.notEqual(KEYMAP[k] ?? null, a, `${why}: act.${k} is the default`);
  for (const [k, v] of Object.entries(ov.dir || {})) assert.ok(!(DIRS[k] && v && DIRS[k][0] === v[0] && DIRS[k][1] === v[1]) && !(DIRS[k] == null && v == null), `${why}: dir.${k} is the default`);
  assert.deepEqual(cleanOverrides(JSON.parse(JSON.stringify(ov))), cleanOverrides(ov), `${why}: JSON round trip`);
}

test('the defaults are the tables play used before remapping', () => {
  // The direction table as it stood in src/ui.js before group 11f.
  const OLD = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
    k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0], y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
    Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
  };
  assert.deepEqual(DIRS, OLD);
  assert.deepEqual(effectiveDirs(DIRS, {}), OLD);
  assert.deepEqual(effectiveDirs(DIRS, undefined), OLD);
  assert.deepEqual(effectiveKeymap(KEYMAP, {}), KEYMAP);
  assert.deepEqual(effectiveKeymap(KEYMAP, cleanOverrides(undefined)), KEYMAP);
  assert.equal(Object.keys(DIR_KEYS).length, 8);
  assert.deepEqual(RESERVED, ['Escape', 'Tab', 'Enter']);
  checkTables({}, 'defaults');
  // A UI with no meta.keys reads the defaults.
  const ui = Object.create(UI.prototype); ui.meta = { sound: true };
  assert.deepEqual(ui.keymap, KEYMAP);
  assert.deepEqual(ui.dirs, OLD);
  // Help's move rows are what they always said.
  assert.deepEqual(MOVE_ROWS.map((r) => r[0]), [['arrows', 'h j k l'], ['y u b n', 'numpad'], ['shift + move'], ['click']]);
});

test('a free key: the action takes it, its old keys go', () => {
  const r = bind({}, 'F2', 'explore');
  assert.equal(r.refused, null);
  const { km } = tables(r.ov);
  assert.deepEqual(keysOf(km, 'explore'), ['F2']);
  assert.ok(!('x' in km) && !('o' in km), 'x and o do nothing now');
  assert.deepEqual(r.freed, ['x', 'o']);
  assert.deepEqual(r.moved, []);
  assert.match(bindMessage(r, 'F2', 'explore', km, tables(r.ov).dr), /^Explore is now F2\. x and o now do nothing\.$/);
  checkTables(r.ov, 'free');
});

test('a taken key: the other keeps its other keys, or swaps, or is left with none', () => {
  // x was Explore, which keeps o.
  let r = bind({}, 'x', 'rest');
  let t = tables(r.ov);
  assert.equal(t.km.x, 'rest'); assert.equal(t.km.o, 'explore'); assert.ok(!('r' in t.km));
  assert.equal(bindMessage(r, 'x', 'rest', t.km, t.dr), 'Rest is now x. x was Explore, which keeps o. r now does nothing.');
  // r was Rest, whose only key it was: Rest takes the action's old key (the first of them).
  r = bind({}, 'r', 'explore');
  t = tables(r.ov);
  assert.equal(t.km.r, 'explore'); assert.equal(t.km.x, 'rest'); assert.ok(!('o' in t.km));
  assert.deepEqual(r.swapped, { key: 'x', to: 'rest' });
  assert.equal(bindMessage(r, 'r', 'explore', t.km, t.dr), 'Explore is now r. r was Rest, which takes x instead. o now does nothing.');
  checkTables(r.ov, 'swap');
  // Nothing to swap with: the other is left with no key, and says so.
  let ov = unbindAll({}, 'knock', KEYMAP).ov;
  assert.ok(!keysOf(tables(ov).km, 'knock').length, 'knock cleared');
  r = bind(ov, 'm', 'knock'); // knock had no key, so Sound on or off gets nothing back
  t = tables(r.ov);
  assert.equal(t.km.m, 'knock');
  assert.deepEqual(r.unbound, ['sound']);
  assert.match(bindMessage(r, 'm', 'knock', t.km, t.dr), /m was Sound on or off; Sound on or off now has no key\./);
  checkTables(r.ov, 'unbound');
  // Same key again: refused, nothing changes.
  r = bind({}, 'x', 'explore');
  assert.equal(r.refused, 'same'); assert.deepEqual(r.ov, {});
  assert.equal(bindMessage(r, 'x', 'explore', KEYMAP, DIRS), 'x is already Explore.');
});

test('Esc, Tab, Enter, the arrows, Home/End/Page keys and the numpad are refused', () => {
  for (const key of [...RESERVED, 'ArrowUp', 'ArrowLeft', 'Home', 'PageDown', 'Numpad5', 'Numpad8', 'NumpadAdd']) {
    for (const t of ['explore', 'dir:n', 'menu']) {
      const r = bind({}, key, t);
      assert.equal(r.refused, 'fixed', `${key} for ${t}`);
      assert.deepEqual(r.ov, {});
    }
  }
  assert.match(bindMessage(bind({}, 'Escape', 'explore'), 'Escape', 'explore', KEYMAP, DIRS), /^Esc can’t be changed/);
  // Changing an action that has a fixed key never takes the fixed one: Esc stays the menu, numpad 5 waits.
  let r = bind({}, 'F4', 'menu');
  assert.equal(tables(r.ov).km.Escape, 'menu'); assert.equal(tables(r.ov).km.F4, 'menu');
  r = bind({}, 'w', 'wait');
  assert.deepEqual(keysOf(tables(r.ov).km, 'wait').sort(), ['Numpad5', 'w']);
  // Modifier keys on their own are waited past.
  for (const key of ['Shift', 'Control', 'Alt', 'Meta', '']) assert.equal(bind({}, key, 'explore').refused, 'ignored', key);
  // Stored overrides that name a fixed key are dropped.
  assert.deepEqual(cleanOverrides({ act: { Escape: 'explore', ArrowUp: 'rest', q: 'rest' }, dir: { Numpad5: [0, 1], z: [9, 9], v: [0, 1] } }), { act: { q: 'rest' }, dir: { v: [0, 1] } });
  assert.deepEqual(cleanOverrides('junk'), { act: {}, dir: {} });
});

test('moves take letters, kept lower case; Shift and a moving letter runs', () => {
  assert.equal(bind({}, ';', 'dir:n').refused, 'letter');
  assert.equal(bind({}, '7', 'dir:n').refused, 'letter');
  assert.equal(bindMessage(bind({}, ';', 'dir:n'), ';', 'dir:n', KEYMAP, DIRS), 'A move takes a letter: Shift and that letter runs.');
  // W and w both give w.
  let r = bind({}, 'W', 'dir:n');
  let t = tables(r.ov);
  assert.deepEqual(t.dr.w, [0, -1]);
  assert.ok(!('W' in t.dr));
  // w was Lightview; Lightview had only w, so it takes k, the move's old letter.
  assert.equal(t.km.k, 'lightview');
  assert.ok(!('k' in t.dr), 'k no longer moves');
  assert.equal(bindMessage(r, 'W', 'dir:n', t.km, t.dr), 'Move up is now w. w was Lightview, which takes k instead.');
  checkTables(r.ov, 'w up');
  // A letter whose upper case is an action: the action loses its upper case.
  r = bind({}, 's', 'dir:w');
  t = tables(r.ov);
  assert.deepEqual(t.dr.s, [-1, 0]);
  assert.ok(!('S' in t.km), 'S no longer repeats a working (Shift+s runs left)');
  assert.ok(r.moved.some((m) => m.key === 'S' && m.from === 'riteagain'));
  assert.ok(r.unbound.includes('riteagain'));
  assert.equal(t.km.h, 'rites', 'the Rites sheet takes h, the old letter');
  assert.match(bindMessage(r, 's', 'dir:w', t.km, t.dr), /S was Last spell or prayer again; Last spell or prayer again now has no key\./);
  checkTables(r.ov, 's left');
  // The upper case of a moving letter can't be an action.
  r = bind({}, 'H', 'explore');
  assert.equal(r.refused, 'run');
  assert.equal(bindMessage(r, 'H', 'explore', KEYMAP, DIRS), 'Shift and h runs, so H can’t be an action. Give Move left another letter first.');
  // Once h moves nothing, H is free.
  const ov = bind({}, 'g', 'dir:w').ov;
  assert.ok(!('h' in tables(ov).dr));
  assert.equal(bind(ov, 'H', 'explore').refused, null);
  // A move that loses its letter still has its arrow and numpad key.
  r = bind({}, 'k', 'explore');
  t = tables(r.ov);
  assert.deepEqual(dirKeysOf(t.dr, 'n').sort(), ['ArrowUp', 'Numpad8', 'x'].sort(), 'up takes x, explore’s first old key');
  r = bind(unbindAll({}, 'explore', KEYMAP).ov, 'k', 'explore');
  t = tables(r.ov);
  assert.deepEqual(dirKeysOf(t.dr, 'n').sort(), ['ArrowUp', 'Numpad8']);
  assert.equal(bindMessage(r, 'k', 'explore', t.km, t.dr), 'Explore is now k. k was Move up, which still moves with the arrows and numpad.');
});

test('Delete clears a row; Reset all is the empty overrides', () => {
  let r = unbindAll({}, 'pickup', KEYMAP);
  assert.deepEqual(r.freed, ['g', ',']);
  assert.ok(!keysOf(tables(r.ov).km, 'pickup').length);
  checkTables(r.ov, 'clear pickup');
  r = unbindAll({}, 'dir:e', KEYMAP);
  assert.deepEqual(r.freed, ['l']);
  assert.deepEqual(dirKeysOf(tables(r.ov).dr, 'e').sort(), ['ArrowRight', 'Numpad6']);
  r = unbindAll({}, 'menu', KEYMAP);
  assert.deepEqual(r.freed, [], 'Esc stays');
  assert.ok(isEmpty({}) && isEmpty({ act: {}, dir: {} }) && !isEmpty(bind({}, 'F2', 'explore').ov));
  // Binding a key back to its default meaning leaves no override behind.
  const ov = bind({}, 'F2', 'explore').ov;
  const back = bind(bind(ov, 'x', 'explore').ov, 'o', 'inv');
  assert.ok(back.ov.act.o === 'inv');
});

test('fuzz: any run of changes keeps every key to one meaning', () => {
  let seed = 11;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const keys = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHJKLMNOPQRSTUVWXYZ0123456789;,.[]<>?+-=/ ', 'F1', 'F2', 'Delete', 'Backspace', 'Escape', 'ArrowUp', 'Numpad5', 'Tab', 'Home'];
  const targets = [...new Set(Object.values(KEYMAP)), ...DIR_IDS.map((d) => 'dir:' + d)];
  for (let trial = 0; trial < 60; trial++) {
    let ov = {};
    for (let step = 0; step < 40; step++) {
      const t = targets[rnd(targets.length)];
      const r = rnd(10) === 0 ? unbindAll(ov, t, KEYMAP) : bind(ov, keys[rnd(keys.length)], t);
      ov = r.ov;
      checkTables(ov, `trial ${trial} step ${step}`);
      // Every hint key still resolves to a key that does the same, or to nothing.
      const { km, dr } = tables(ov);
      for (const d of Object.keys(KEYMAP)) { const k = keyFor(KEYMAP, DIRS, km, dr, d); if (k != null) assert.equal(km[k], KEYMAP[d], `hint ${d}`); }
    }
  }
});

test('hint and objective keys follow the change; Help rows and moves too', () => {
  let ov = bind({}, 'F3', 'dialdown').ov;
  ov = bind(ov, 'a', 'dir:n').ov; // a was Lance, which takes k
  const { km, dr } = tables(ov);
  assert.equal(keyFor(KEYMAP, DIRS, km, dr, '['), 'F3');
  assert.equal(keyFor(KEYMAP, DIRS, km, dr, ']'), ']');
  assert.equal(keyFor(KEYMAP, DIRS, km, dr, 'a'), 'k', 'the lance hint shows k now');
  assert.equal(keyFor(KEYMAP, DIRS, km, dr, 'k'), 'a', 'a move written as k shows a');
  assert.equal(keyFor(KEYMAP, DIRS, km, dr, 'no-such'), 'no-such');
  const cleared = tables(unbindAll({}, 'zap', KEYMAP).ov);
  assert.equal(keyFor(KEYMAP, DIRS, cleared.km, cleared.dr, 'z'), null, 'nothing zaps: no chip');
  // The UI's hintKey maps each word of an objective's '[ ]'.
  const ui = Object.create(UI.prototype); ui.meta = { keys: ov };
  assert.equal(ui.hintKey('[ ]'), 'F3 ]');
  assert.equal(ui.hintKey('a'), 'k');
  assert.equal(ui.hintKey('<'), '<');
  ui.meta = { keys: unbindAll({}, 'zap', KEYMAP).ov };
  assert.equal(ui.hintKey('z'), null);
  // Help's Keys tab: rows from the changed keymap, move rows from the changed letters.
  const html = HELP_TABS.find((t) => t.id === 'keys').html({ keymap: km, dirs: dr });
  assert.match(html, /<tr data-action="dialdown"><td><kbd>F3<\/kbd><\/td>/);
  assert.match(html, /<tr data-action="lance"><td><kbd>k<\/kbd><\/td>/);
  assert.deepEqual(moveRows(dr)[0][0], ['arrows', 'h j a l']);
  assert.deepEqual(keyRows(km).find((r) => r.action === 'dialdown').keys, ['F3']);
  // A move with no letter is left out of its row; with none at all, just the arrows.
  const none = tables(DIR_IDS.reduce((o, id) => unbindAll(o, 'dir:' + id, KEYMAP).ov, {}));
  assert.deepEqual(moveRows(none.dr).slice(0, 2).map((r) => r[0]), [['arrows'], ['numpad']]);
  const words = tabText(HELP_TABS.find((t) => t.id === 'keys'), { keymap: km, dirs: dr }).split(' ').length;
  assert.ok(words < 400, `Keys tab ${words} words`);
});

test('the sheet’s labels: every action has a short name', () => {
  for (const a of new Set(Object.values(KEYMAP))) assert.ok(KEY_LABEL[a], `KEY_LABEL.${a}`);
  assert.equal(targetLabel('dir:ne'), 'Move up-right');
  assert.equal(targetLabel('tidyPack', { tidyPack: 'Tidy your pack. Costs a turn.' }), 'Tidy your pack');
  assert.equal(targetLabel('tidyPack'), 'Tidy Pack');
  assert.equal(showKey(' '), 'space'); assert.equal(showKey('ArrowUp'), '↑'); assert.equal(showKey('Numpad7'), 'numpad 7'); assert.equal(showKey('Escape'), 'Esc');
});

// A UI with just enough to take keys in play (no DOM): what onKey did, in order.
function stubUI(keys) {
  const ui = Object.create(UI.prototype);
  const did = [];
  Object.assign(ui, {
    meta: { keys }, modalKey: null, auto: null, targeting: null,
    sfx: { ensure() {} },
    game: { s: { over: false }, move: (dx, dy) => did.push(['move', dx, dy]) },
    run: (d) => did.push(['run', ...d]), do: (fn) => fn(), command: (a) => did.push(['act', a]),
  });
  const press = (key, more = {}) => ui.onKey({ key, code: more.code || '', shiftKey: !!more.shift, repeat: !!more.repeat, target: { tagName: 'BODY' }, preventDefault() {}, ...more });
  return { ui, did, press };
}

test('play reads the changed tables: moves, runs, actions, repeats', () => {
  let ov = bind({}, 'w', 'dir:n').ov; // Lightview takes k
  ov = bind(ov, 'F2', 'explore').ov;
  const { did, press } = stubUI(ov);
  press('w'); press('W', { shift: true }); press('k'); press('ArrowUp'); press('8', { code: 'Numpad8' });
  press('F2'); press('x'); press('o'); press('S', { shift: true }); press('5', { code: 'Numpad5' });
  press('Clear', { code: 'Numpad5', repeat: true }); press('.', { repeat: true }); press('i', { repeat: true }); press('+', { repeat: true });
  assert.deepEqual(did, [
    ['move', 0, -1], ['run', 0, -1], ['act', 'lightview'], ['move', 0, -1], ['move', 0, -1],
    ['act', 'explore'], ['act', 'riteagain'], ['act', 'wait'],
    ['act', 'wait'], ['act', 'wait'], ['act', 'zoomin'],
  ]);
  // The defaults, as before: h moves, H runs, D describes, d sets down.
  const d = stubUI(undefined);
  d.press('h'); d.press('H', { shift: true }); d.press('D', { shift: true }); d.press('d'); d.press('Home');
  assert.deepEqual(d.did, [['move', -1, 0], ['run', -1, 0], ['act', 'describe'], ['act', 'setdown'], ['move', -1, -1]]);
});

test('aiming reads the changed tables too', () => {
  const ov = bind(bind({}, 'w', 'dir:n').ov, 'F6', 'zap').ov;
  const ui = Object.create(UI.prototype);
  const did = [];
  Object.assign(ui, {
    meta: { keys: ov }, targeting: { mode: 'zap', x: 5, y: 5, list: [], i: 0 },
    setTarget: (x, y) => { did.push(['aim', x, y]); ui.targeting.x = x; ui.targeting.y = y; },
    fire: () => did.push(['fire']), endTarget: () => did.push(['end']), command: (a) => did.push(['act', a]),
  });
  const press = (key, more = {}) => ui.targetKey({ key, code: '', shiftKey: !!more.shift, preventDefault() {}, ...more });
  press('w'); press('W', { shift: true }); press('F6'); press('z'); press('k'); press('?');
  assert.deepEqual(did, [['aim', 5, 4], ['aim', 5, -1], ['fire'], ['act', 'lightview'], ['act', 'help']]);
});

// Just enough document for a sheet to draw into: every id is an element that takes anything.
function withFakeDocument(fn) {
  const was = globalThis.document;
  const els = new Map();
  const el = () => ({ innerHTML: '', textContent: '', onclick: null, contains: () => false, focus() {}, classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {}, querySelector: () => null, querySelectorAll: () => [] });
  globalThis.document = {
    getElementById: (id) => { if (!els.has(id)) els.set(id, el()); return els.get(id); },
    querySelector: () => null, querySelectorAll: () => [], activeElement: null,
  };
  try { return fn(); } finally { globalThis.document = was; }
}
// A UI whose sheets open into a stand-in: what a key does to the open sheet.
function sheetUI(keys, game) {
  const ui = Object.create(UI.prototype);
  const did = [];
  Object.assign(ui, {
    meta: { keys }, game, targeting: null, modalKey: null,
    openModal(html, onKey) { this.modalKey = onKey; did.push('open'); },
    closeModal() { this.modalKey = null; did.push('close'); },
    labelSheet() {}, showRow() {}, focusSheet() {}, after() {}, slotWord: () => '',
    groupedRows: (l, f) => l.map(f).join(''), itemFacts: () => '', compareHtml: () => '', inUseFirst: (l) => l,
  });
  const press = (key) => ui.modalKey?.({ key, code: '', preventDefault() {} });
  return { ui, did, press };
}

test('a sheet closes with the key you gave it, not its old one', () => withFakeDocument(() => {
  const potion = { id: 1 };
  const game = {
    s: { over: false }, player: { inv: [potion], equip: {} }, msg() {},
    idef: () => ({ kind: 'potion', glyph: '!', desc: '' }), isEquipped: () => false, isKnown: () => true,
    itemName: () => 'a potion', itemColour: () => '#fff', magicSchool: () => null, devotion: () => 0,
  };
  // The pack: Pack moved to I (i now does nothing).
  let s = sheetUI(bind({}, 'I', 'inv').ov, game);
  s.ui.showInventory('use');
  s.press('i'); assert.deepEqual(s.did, ['open'], 'i does nothing now');
  s.press('I'); assert.deepEqual(s.did, ['open', 'close'], 'I closes the pack it opened');
  // By default, i still closes it, and Throw's t closes the throw list.
  s = sheetUI(undefined, game);
  s.ui.showInventory('use'); s.press('i'); assert.deepEqual(s.did, ['open', 'close']);
  s = sheetUI(bind({}, 'F4', 'throw').ov, game);
  s.ui.showInventory('throw'); s.press('t'); s.press('F4'); assert.deepEqual(s.did, ['open', 'close']);
  // The Rites sheet: Spells or prayers moved to F3.
  s = sheetUI(bind({}, 'F3', 'rites').ov, game);
  s.ui.showRites(); s.press('s'); assert.deepEqual(s.did, ['open']);
  s.press('F3'); assert.deepEqual(s.did, ['open', 'close']);
  // The others read the keymap too: no sheet closes on a literal key of play.
  assert.match(src('src/ui-chronicle.js'), /e\.key === 'Escape' \|\| ui\.keymap\[e\.key\] === 'chronicle'/);
  assert.match(src('src/audio.js'), /const act = this\.keymap\[e\.key\]; if \(e\.key === 'Escape' \|\| e\.key === 'Enter' \|\| act === 'soundsheet'\)/);
  assert.match(src('src/audio.js'), /else if \(act === 'sound'\)/);
  assert.match(src('src/ui-help.js'), /\['Escape', 'Enter'\]\.includes\(e\.key\) \|\| this\.keymap\[e\.key\] === 'help'/);
  assert.ok(!/'\?'\]\.includes\(e\.key\)|e\.key === ';'|e\.key === 'M'|\['Escape', 's', 'Enter'\]/.test(src('src/ui-help.js') + src('src/ui-chronicle.js') + src('src/audio.js') + src('src/ui-rites.js')));
}));

test('the Keys sheet: Backspace clears like Delete; its status line is kept, not rebuilt', () => {
  const sheet = src('src/ui-keys.js');
  assert.match(sheet, /if \(e\.key === 'Delete' \|\| e\.key === 'Backspace'\)/);
  assert.match(sheet, /Delete or Backspace clears a row/);
  // #keys-msg is written once, outside the part draw() rebuilds; after that only its text changes.
  assert.equal((sheet.match(/id="keys-msg"/g) || []).length, 1);
  assert.match(sheet, /if \(!\$\('keys-body'\)\) \{\s*\$\('sheet'\)\.innerHTML = `<div id="keys-body"><\/div>\s*<p id="keys-msg" role="status"/);
  assert.match(sheet, /\$\('keys-body'\)\.innerHTML = `/);
  assert.match(sheet, /line\.textContent = msg/);
});

test('wiring: play, Help, Text and hints, the action bar; kept in meta, not the save', () => {
  const ui = src('src/ui.js');
  assert.ok(!/KEYMAP\[e\./.test(ui) && !/DIRS\[e\./.test(ui), 'onKey and targetKey read this.keymap and this.dirs');
  assert.ok(!/isVi/.test(ui), 'no fixed list of vi letters');
  assert.match(ui, /installKeysUi\(UI, KEYMAP\);/);
  assert.match(ui, /get keymap\(\) \{ return effectiveKeymap\(KEYMAP, cleanOverrides\(this\.meta\?\.keys\)\); \}/);
  const help = src('src/ui-help.js');
  assert.match(help, /id="h-keys">Change keys</);
  assert.match(help, /keymap: this\.keymap \|\| keymap, dirs: this\.dirs/);
  const guide = src('src/ui-guide.js');
  assert.match(guide, /id="rd-keys">Change keys</);
  assert.ok((guide.match(/hintKey/g) || []).length >= 3, 'log chips, the toast and objectives map their keys');
  const sheet = src('src/ui-keys.js');
  assert.match(sheet, /this\.meta\.keys = ov/);
  assert.match(sheet, /META_KEY/);
  assert.match(sheet, /#actions button\[data-act\]/);
  // Settings only: the engine, the save and the Chronicle know nothing of them (no version bump).
  for (const f of ['src/game.js', 'src/chronicle.js', 'src/store.js']) assert.ok(!/meta\.keys|keyOverrides/.test(src(f)), f);
  const g = new Game(makeRegistry()).newRun('keys', 'wanderer');
  assert.ok(!('keys' in g.toJSON()), 'no keys in the save');
});

test('a11y-2 (round five): a numpad key picks nothing in a sheet of choices, NumLock on or off; the digit row and a soft keyboard do', () => {
  assert.equal(sheetDigit({ key: '2', code: 'Numpad2' }), 0, 'NumLock on: a digit, but the numpad moves');
  assert.equal(sheetDigit({ key: 'ArrowDown', code: 'Numpad2' }), 0);
  assert.equal(sheetDigit({ key: '2', code: 'Digit2' }), 2);
  assert.equal(sheetDigit({ key: '3', code: '' }), 3, 'a soft keyboard reports no code');
  assert.equal(sheetDigit({ key: '3' }), 3);
  // Every sheet that picks by number goes through it.
  for (const f of ['src/ui.js', 'src/ui-landmarks.js']) assert.ok(!/Number\(e\.key\)/.test(src(f)), `${f} reads no digit past sheetDigit`);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
