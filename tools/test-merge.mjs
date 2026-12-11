#!/usr/bin/env node
// Regression tests for the wave 1 integration fixes: the places where the
// lantern, districts, chronicle and sound branches meet.
// Run with: node tools/test-merge.mjs
import assert from 'node:assert/strict';
import { Game, MAX_DEPTH } from '../src/game.js';
import { emptyChronicle, advanceChronicle, chronicleFromMeta, CHRONICLE_KEY } from '../src/chronicle.js';
import { depthName } from '../src/districts.js';
import { districtAt } from '../src/data/districts.js';
import { installChronicleUi, placeThisRun } from '../src/ui-chronicle.js';
import { Audio } from '../src/audio.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 5).join('\n     ')}`); }
}

// A localStorage for Node.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
class FakeUI {}
installChronicleUi(FakeUI);

// Depth `depth`, emptied, with the player at the west end of a carved strip of
// open floor 24 tiles long and 3 wide.
function arena(seed, depth = 1) {
  const g = new Game(reg).newRun(seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level, x0 = 3, y0 = Math.floor(lv.h / 2);
  for (let x = x0 - 1; x <= x0 + 22; x++) for (let y = y0 - 1; y <= y0 + 1; y++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  if (g.s.traps) g.s.traps = g.s.traps.filter?.((t) => !(t.y >= y0 - 1 && t.y <= y0 + 1 && t.x <= x0 + 22)) ?? g.s.traps;
  g.player.x = x0; g.player.y = y0; g.afterMove();
  return g;
}

test('the Shaft names depths already visited this run by their street names', () => {
  const g = new Game(reg).newRun('shaft-names');
  g.enterLevel(1); g.enterLevel(2); g.enterLevel(3);
  assert.equal(placeThisRun(g, 1), g.depthName(1));
  assert.equal(placeThisRun(g, 2), g.depthName(2));
  assert.equal(placeThisRun(g, 3), g.level.name);
  assert.ok(!/^Depth /.test(placeThisRun(g, 1)));
  assert.equal(placeThisRun(g, 9), null, 'not been there');
});

test('first load after wave 1 carries the old lifetime totals and runs into the Chronicle', () => {
  const meta = { sound: true, totals: { runs: 40, kills: 900, potions: 80, deepest: 12, wins: 2, gold: 9000 },
    runs: [{ name: 'Old Hand', won: true, deepest: 15, kills: 50, gold: 300, score: 5000, date: 1 }, { name: 'Older', deepest: 4, kills: 3, date: 0 }] };
  const c = chronicleFromMeta(meta);
  assert.equal(c.totals.runs, 40); assert.equal(c.totals.kills, 900); assert.equal(c.totals.potions, 80);
  assert.equal(c.totals.wins, 2); assert.equal(c.totals.deepest, 12);
  assert.equal(c.records.length, 2); assert.equal(c.records[0].name, 'Old Hand');
  assert.equal(c.night, 40);
  assert.ok(c.records[0].night > c.records[1].night, 'newest first, with nights');
  // No totals: added up from the runs, as the old ui.totals() did.
  const c2 = chronicleFromMeta({ runs: meta.runs });
  assert.deepEqual([c2.totals.runs, c2.totals.kills, c2.totals.deepest, c2.totals.wins, c2.totals.gold], [2, 53, 15, 1, 300]);
  // And in the UI: once, and only when there is no chronicle stored yet.
  mem.clear();
  const ui = new FakeUI(); ui.meta = meta;
  assert.equal(ui.chronicle().totals.kills, 900);
  assert.ok(mem.has(CHRONICLE_KEY), 'stored straight away');
  const later = new FakeUI(); later.meta = { ...meta, totals: { ...meta.totals, kills: 1 } };
  assert.equal(later.chronicle().totals.kills, 900, 'an existing chronicle is never overwritten from meta');
  mem.clear();
  const fresh = new FakeUI(); fresh.meta = { sound: true };
  assert.equal(fresh.chronicle().totals.runs, 0);
  assert.ok(!mem.has(CHRONICLE_KEY), 'a brand-new player stores nothing until a run ends');
  mem.clear();
});

test('the Chronicle header counts nights the way the Night card does', () => {
  mem.clear();
  const ui = new FakeUI(); ui.meta = {};
  assert.equal(ui.nightNow(), 1, 'the very first descent is night 1, not night 0');
  const g = new Game(reg).newRun('nights');
  g.enterLevel(1);
  ui.game = g;
  assert.equal(ui.nightNow(), 1);
  g.s.over = true; ui.chron = advanceChronicle(ui.chronicle(), g.summary(), []).chron; ui.chronRecorded = g;
  assert.equal(ui.nightNow(), 1, 'the run that just ended was night 1');
  ui.game = new Game(reg).newRun('nights-2');
  assert.equal(ui.nightNow(), 2, 'the next one is night 2, as the Night card said');
  mem.clear();
});

test('the game-over line about a unique that took your lantern says it once, in the second person', () => {
  mem.clear();
  const ui = new FakeUI(); ui.meta = {};
  const rec = { name: 'Brannoc Peat', depth: 4, killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true, night: 1 };
  const g = { s: { over: true, chronOut: [{ t: 'death', rec }] } };
  const line = ui.flameLine(g);
  assert.match(line, /Grisk Lampjaw<\/b> has your lantern now\./);
  assert.ok(!/their lantern/.test(line) && !/takes your lantern/.test(line), line);
  const plain = ui.flameLine({ s: { over: true, chronOut: [{ t: 'death', rec: { ...rec, killer: 'ogre', killerName: 'deep ogre', killerUnique: false } }] } });
  assert.match(plain, /Your lantern will burn on at depth 4/);
  mem.clear();
});

test('the Night card says a unique took the lantern once, naming whose it was', () => {
  const rec = { name: 'Hesper Vale', depth: 4, place: 'Snuff Lane', killer: 'grisk', killerName: 'Grisk Lampjaw', killerUnique: true, oil: 50, night: 1, epitaph: [] };
  const { changes } = advanceChronicle(emptyChronicle(), { name: 'Hesper Vale', deepest: 4, date: 1 }, [{ t: 'death', rec }]);
  // (The lamplighters' new title for it is news of its own: src/carried.js.)
  assert.equal(changes.filter((l) => /Grisk Lampjaw/.test(l) && !l.startsWith('The lamplighters have a new name')).length, 1, changes.join(' | '));
  assert.ok(changes.some((l) => l === "Grisk Lampjaw carries Hesper Vale's lantern now."), changes.join(' | '));
  assert.ok(!changes.some((l) => /their lantern/.test(l)));
});

test('g on a gutterlight you have already tended says one thing, not two', () => {
  const REC = { name: 'Sabine Moor', ancestry: 'mirefolk', calling: 'sellsword', depth: 1, place: 'Cellar Row', killer: 'ogre', killerName: 'deep ogre', cause: 'melee', turn: 400, gold: 10, oil: 80, level: 2, heirloom: null, night: 1, epitaph: [] };
  const c0 = advanceChronicle(emptyChronicle(), { name: 'Sabine Moor', deepest: 1, date: 1 }, [{ t: 'death', rec: REC }]).chron;
  const g = new Game(reg).newRun('gutter-g', 'wanderer', { chronicle: c0 });
  g.enterLevel(1); g.s.monsters = []; g.s.wanderers = 1e9;
  const gl = g.level.gutters[0];
  assert.ok(gl);
  g.s.items = g.s.items.filter((it) => it.x !== gl.x || it.y !== gl.y);
  g.player.oil = 600;
  const spot = g.freeNear(gl.x, gl.y, 1);
  g.player.x = spot.x; g.player.y = spot.y; g.afterMove();
  g.move(gl.x - spot.x, gl.y - spot.y);
  assert.ok(g.choose(g.s.pendingChoice.options.findIndex((o) => o.id === 'tend')));
  const n = g.s.log.length;
  g.pickup();
  const said = g.s.log.slice(n).map((l) => l.text);
  assert.ok(said.some((t) => /already done what you came to do/.test(t)), said.join(' | '));
  assert.ok(!said.some((t) => /There is nothing here/.test(t)), said.join(' | '));
});

test('a lantern left on another level is "in" a place, not "on" it', () => {
  const g = arena('left-in');
  g.player.oil = 500; g.setDial?.(2, true);
  g.setLantern();
  g.enterLevel(0, { arrive: 'up' });
  assert.equal(g.lanternWhere(), `in ${g.placeName(1)}`);
});

test('no two depths of a district share a street word ("Far Ferryway" and "Ferryway")', () => {
  for (let s = 0; s < 400; s++) {
    const by = {};
    for (let d = 1; d <= MAX_DEPTH; d++) {
      const dist = districtAt(d);
      if (!dist?.names) continue;
      (by[dist.id] ||= { words: dist.names.words, names: [] }).names.push(depthName(`words-${s}`, d));
    }
    for (const [id, { words, names }] of Object.entries(by)) {
      for (const w of words) assert.ok(names.filter((n) => n.includes(w)).length <= 1, `words-${s} ${id}: ${names.join(', ')}`);
    }
  }
});

test('setting the lantern down and picking it up each make one sound', () => {
  const g = arena('sound-set');
  g.player.oil = 500;
  const a = new Audio(false);
  a.forward(g); // registers the event hooks
  a._on = true;
  const played = [];
  a.play = (k) => played.push(k);
  g.fx = []; a.forward(g); played.length = 0;
  g.fx = []; g.setLantern(); a.forward(g);
  assert.ok(g.player.lantern, 'set down');
  assert.deepEqual(played, ['lanternSet']);
  played.length = 0;
  g.fx = []; g.takeLantern(); a.forward(g);
  assert.ok(!g.player.lantern, 'picked up');
  assert.deepEqual(played, ['lanternSet']);
  played.length = 0;
  g.fx = []; g.setDial(0); a.forward(g);
  assert.deepEqual(played, ['shutter'], 'shuttering in the hand still clicks');
});

test('a far-off monster that is fleeing does not stop auto-explore; a hunting one is named with where it is', () => {
  const g = arena('far-goblin', 3);
  const p = g.player;
  const m = g.spawn('goblin', p.x + 18, p.y, {});
  m.asleep = false; m.hunting = true; m.hp = 1;
  g.level.lit[idx(g.level, m.x, m.y)] = 1;
  g.afterMove();
  assert.ok(g.canSee(m), 'in sight across the lit room');
  assert.ok(g.isFleeing(m));
  assert.deepEqual(g.dangers(), [], 'running away 18 tiles off is no danger');
  assert.ok(!/^Not with/.test(g.exploreStep() || ''), 'explore goes on');
  m.hp = m.maxHp; g.player.x = 3; m.x = p.x + 18; m.y = p.y;
  g.level.lit[idx(g.level, m.x, m.y)] = 1; // explore may have stepped off the first row: light where it stands now
  g.afterMove();
  const r = g.exploreStep();
  assert.equal(r, 'Not with the tunnel goblin in sight (18 tiles east).');
  assert.equal(g.restStep(), r);
});

// boot() with a save from another version: the save moves to OLD_SAVE_KEY, as
// it was, replacing any older copy; a broken save of this version is cleared.
const { UI, OLD_SAVE_KEY, oldSaveNote } = await import('../src/ui.js');
const { SAVE_VERSION } = await import('../src/game.js');
function bootWith(raw) {
  mem.clear();
  if (raw != null) mem.set('lanternfall.save.v1', raw);
  const ui = Object.create(UI.prototype);
  ui.reg = reg; ui.r = { setGame() {} }; ui.showTitle = () => { ui.titled = true; };
  const warn = console.warn; console.warn = () => {};
  try { ui.boot(null); } finally { console.warn = warn; }
  return ui;
}

test('an older save is set aside under lanternfall.save.old, not deleted', () => {
  assert.equal(OLD_SAVE_KEY, 'lanternfall.save.old');
  const old = JSON.stringify({ v: SAVE_VERSION - 1, seed: 'old-one', depth: 7, player: { name: 'Brannoc' } });
  mem.set(OLD_SAVE_KEY, '{"v":1,"from":"before"}');
  const ui = bootWith(old);
  assert.ok(ui.titled && ui.oldSave === 'older' && ui.oldSaveKept && !ui.loadFailed);
  assert.equal(mem.get('lanternfall.save.v1'), undefined, 'no longer offered to Continue');
  assert.equal(mem.get(OLD_SAVE_KEY), old, 'kept byte for byte, replacing the older copy');
  mem.set(OLD_SAVE_KEY, '{"v":1,"from":"before"}');
  const ui2 = Object.create(UI.prototype);
  ui2.reg = reg; ui2.r = { setGame() {} }; ui2.showTitle = () => {};
  const warn = console.warn; console.warn = () => {};
  try { ui2.boot(JSON.parse(old)); } finally { console.warn = warn; }
  assert.equal(mem.get(OLD_SAVE_KEY), old, 'a save handed in directly is set aside too');
});

test('a broken save of this version is cleared, and nothing is set aside', () => {
  const bad = JSON.stringify({ v: SAVE_VERSION, seed: 'broken' });
  const ui = bootWith(bad);
  assert.ok(ui.titled && ui.loadFailed && !ui.oldSave && !ui.oldSaveKept);
  assert.equal(mem.get('lanternfall.save.v1'), undefined);
  assert.equal(mem.get(OLD_SAVE_KEY), undefined);
  const ui2 = bootWith('not json');
  assert.ok(ui2.loadFailed);
  assert.equal(mem.get(OLD_SAVE_KEY), undefined);
});

test('a save from a newer version is set aside too, and called newer', () => {
  const nu = JSON.stringify({ v: SAVE_VERSION + 1, seed: 'from-the-future' });
  const ui = bootWith(nu);
  assert.ok(ui.oldSave === 'newer' && ui.oldSaveKept);
  assert.equal(mem.get(OLD_SAVE_KEY), nu);
  assert.equal(mem.get('lanternfall.save.v1'), undefined);
});

test('a full storage: the copy is written before the save goes, and retried once with room made', () => {
  const old = JSON.stringify({ v: SAVE_VERSION - 1, seed: 'full' });
  const set = localStorage.setItem;
  // The first write of the copy fails (quota); the retry, after the save is cleared, works.
  let fails = 1, savedWhenFirstTried;
  localStorage.setItem = (k, v) => { if (k === OLD_SAVE_KEY && fails-- > 0) { savedWhenFirstTried = mem.get('lanternfall.save.v1'); throw new Error('QuotaExceededError'); } return set(k, v); };
  try {
    const ui = bootWith(old);
    assert.equal(savedWhenFirstTried, old, 'the original is still there while the copy is first tried');
    assert.ok(ui.oldSaveKept);
    assert.equal(mem.get(OLD_SAVE_KEY), old);
    assert.equal(mem.get('lanternfall.save.v1'), undefined);
    // Storage that refuses every write: the note must not claim it was kept.
    fails = Infinity;
    const ui2 = bootWith(old);
    assert.ok(ui2.oldSave === 'older' && !ui2.oldSaveKept);
    assert.doesNotMatch(oldSaveNote(ui2.oldSave, ui2.oldSaveKept), /set aside|not deleted/);
  } finally { localStorage.setItem = set; }
});

test('the title note says older or newer, and says set aside only when it was', () => {
  assert.match(oldSaveNote('older', true), /older version.*can’t be continued, so it has been set aside in this browser, not deleted\./);
  assert.match(oldSaveNote('older', false), /older version of Lanternfall and can’t be continued\. Start/);
  assert.match(oldSaveNote('newer', true), /newer version.*set aside in this browser, not deleted\./);
  assert.doesNotMatch(oldSaveNote('newer', true), /older/);
  assert.doesNotMatch(oldSaveNote('newer', false), /set aside/);
});

test('boot() forgets the last boot\'s notes; a new run forgets them too', () => {
  const ui = bootWith(JSON.stringify({ v: SAVE_VERSION - 1, seed: 'once' }));
  assert.ok(ui.oldSave && ui.oldSaveKept);
  // The title's Continue boots again with nothing saved: no stale note.
  mem.delete('lanternfall.save.v1');
  const warn = console.warn; console.warn = () => {};
  try { ui.titled = false; ui.boot(null); } finally { console.warn = warn; }
  assert.ok(ui.titled && !ui.oldSave && !ui.oldSaveKept && !ui.loadFailed);
  const ui2 = bootWith(JSON.stringify({ v: SAVE_VERSION, seed: 'broken' }));
  assert.ok(ui2.loadFailed);
  ui2.closeModal = () => {}; ui2.meta = {}; ui2.persist = () => {}; ui2.chronicle = () => emptyChronicle();
  ui2.setGame = () => {}; ui2.after = () => {};
  try { ui2.newRun('fresh', { ancestry: 'human', calling: 'wanderer', attr: {}, name: 'A' }); } catch { /* only the flags matter here */ }
  assert.ok(!ui2.loadFailed && !ui2.oldSave && !ui2.oldSaveKept);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
