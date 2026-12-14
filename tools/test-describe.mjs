#!/usr/bin/env node
// Describe surroundings, the D key (group 11h, src/describe.js): the order of
// the summary, the cap on monsters named, nothing unseen named, no dice rolled
// and no turn spent; the key, its Help row and its hint.
// Run with: node tools/test-describe.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, buildRegistry } from '../src/game.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { DIAL } from '../src/lantern.js';
import { DESCRIBE_MONSTERS } from '../src/describe.js';
import { KEY_TEXT, keyRows } from '../src/ui-help.js';
import { HINTS } from '../src/data/hints.js';
import { cardPassKey } from '../src/ui-districts.js';
import { pickHint } from '../src/hints.js';
import { emptyChronicle } from '../src/chronicle.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { ANCESTRIES } from '../src/data/ancestries.js';
import mods from '../mods/index.js';

const reg = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, mods);
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
}

// Depth `depth` with nothing on it but you, in a clear 3-row strip of floor running east.
function arena(seed, depth = 4, tries = 0) {
  if (tries > 30) throw new Error('no arena on ' + seed);
  const g = new Game(reg).newRun(tries ? `${seed}-${tries}` : seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 3; y < lv.h - 3; y++) for (let x = 3; x < lv.w - 10; x++) {
    let ok = true;
    for (let k = -2; k <= 6 && ok; k++) for (let dy = -2; dy <= 2 && ok; dy++) ok = lv.tiles[idx(lv, x + k, y + dy)] === T.FLOOR && !g.trapAt(x + k, y + dy) && !g.surfaceAt?.(x + k, y + dy);
    if (ok) { g.player.x = x; g.player.y = y; g.afterMove(); return g; }
  }
  return arena(seed, depth, tries + 1);
}
const put = (g, type, dx, dy, opts) => { const p = g.player, m = g.spawn(type, p.x + dx, p.y + dy, opts); g.afterMove(); return m; };

test('the summary: place, health, oil, then what is in sight, nearest first', () => {
  const g = arena('describe-order');
  const p = g.player;
  put(g, 'rat', -2, 0, { asleep: true });
  put(g, 'goblin', 1, -1, { hunting: true });
  const text = g.describeSurroundings();
  const place = `Depth 4, ${g.depthName(4, true)}, the Chandlers’ Ward.`;
  assert.ok(text.startsWith(place), text);
  const order = [place, `Health ${p.hp} of ${p.maxHp}.`, `Oil ${Math.ceil(p.oil)}, ${DIAL[g.stats().dial].name}.`,
    'In sight: tunnel goblin, 1 north-east, hunting; cave rat, 2 west, asleep.'];
  let at = -1;
  for (const part of order) { const i = text.indexOf(part); assert.ok(i > at, `${part} after the one before, in: ${text}`); at = i; }
  assert.ok(!/Underfoot/.test(text), 'plain floor underfoot is not mentioned');
});

test(`at most ${DESCRIBE_MONSTERS} monsters by name, then "and N more"`, () => {
  const g = arena('describe-many');
  const spots = [[1, 0], [2, 0], [3, 0], [4, 0], [1, 1], [2, 1], [3, 1], [1, -1]];
  for (const [dx, dy] of spots) put(g, 'rat', dx, dy, { asleep: true });
  assert.equal(g.visibleMonsters().length, spots.length, 'all of them in sight');
  const text = g.describeSurroundings();
  const named = (text.match(/cave rat, /g) || []).length;
  assert.equal(named, DESCRIBE_MONSTERS);
  assert.match(text, new RegExp(`; and ${spots.length - DESCRIBE_MONSTERS} more\\.`));
  assert.match(text, /In sight: cave rat, 1 north-east, asleep; cave rat, 1 east, asleep; cave rat, 1 south-east, asleep;/, 'ties: north to south');
});

test('nothing unseen is named: monsters out of sight, stairs and the lamp before they are seen', () => {
  const g = arena('describe-unseen');
  const lv = g.level, p = g.player;
  // A monster you cannot see: far off, out of your lantern's reach and the moss light.
  const far = g.spawn('goblin', p.x + 6, p.y, { hunting: true });
  g.vis[idx(lv, far.x, far.y)] = 0;
  assert.equal(g.canSee(far), false);
  lv.seen.fill(0);
  if (lv.lamp) lv.lamp = { ...lv.lamp };
  let text = g.describeSurroundings();
  assert.ok(!/goblin/.test(text), text);
  assert.match(text, /Nothing in sight\./);
  assert.ok(!/Stairs (down|up)|City lamp/.test(text), text);
  // Once their tiles are seen, the stairs are named with distance and direction.
  lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)] = 1;
  text = g.describeSurroundings();
  const dx = lv.stairs.x - p.x, dy = lv.stairs.y - p.y, d = Math.max(Math.abs(dx), Math.abs(dy));
  assert.match(text, new RegExp(`Stairs down ${d} [a-z-]+\\.`), text);
  lv.seen[idx(lv, lv.start.x, lv.start.y)] = 1;
  assert.match(g.describeSurroundings(), /Stairs up \d+ [a-z-]+\./);
  // Standing on them: "here", and not again as underfoot.
  const was = { x: p.x, y: p.y };
  p.x = lv.start.x; p.y = lv.start.y;
  assert.match(g.describeSurroundings(), /Stairs up here\./);
  assert.ok(!/Underfoot: stairs/.test(g.describeSurroundings()));
  p.x = was.x; p.y = was.y;
  if (lv.lamp) {
    lv.seen[idx(lv, lv.lamp.x, lv.lamp.y)] = 1;
    assert.match(g.describeSurroundings(), /City lamp \d+ [a-z-]+, dark\./);
  }
});

test('underfoot: what lies there, a surface, and ground that is more than floor', () => {
  const g = arena('describe-under');
  const p = g.player;
  const it = g.makeItem('p_heal', { x: p.x, y: p.y });
  g.s.items.push(it);
  assert.match(g.describeSurroundings(), new RegExp(`Underfoot: ${g.itemName(it).replace(/[()"]/g, '.')}\\.`));
  g.level.surf ||= new Uint8Array(g.level.w * g.level.h);
  g.level.surf[idx(g.level, p.x, p.y)] = 4; // tallow grease (src/data/surfaces.js)
  assert.match(g.describeSurroundings(), /Underfoot: tallow grease, /);
  g.s.items = [];
  g.level.tiles[idx(g.level, p.x, p.y)] = T.OPEN;
  assert.match(g.describeSurroundings(), /Underfoot: open door, tallow grease\./);
});

test('the lantern: shuttered, set down, dry; the town', () => {
  const g = arena('describe-lamp');
  g.toggleShutter();
  assert.match(g.describeSurroundings(), /Oil \d+, Shuttered\./);
  g.toggleShutter();
  assert.match(g.describeSurroundings(), /Oil \d+, Open\./);
  g.lanternKey(); // set it down
  assert.ok(g.player.lantern, 'set down');
  assert.match(g.describeSurroundings(), /Oil \d+, lantern set down here\./);
  const l = g.player.lantern;
  l.x = g.player.x + 4; l.y = g.player.y;
  assert.match(g.describeSurroundings(), /Oil \d+, lantern set down 4 east\./);
  // Stolen: never "set down"; where only while the thief is in sight.
  const thief = put(g, 'rat', 4, 0, {});
  l.carriedBy = thief.id;
  assert.match(g.describeSurroundings(), /Oil \d+, lantern stolen, 4 east\./);
  g.visibleMonsters = () => [];
  assert.match(g.describeSurroundings(), /Oil \d+, lantern stolen\./);
  delete g.visibleMonsters;
  delete l.carriedBy;
  l.depth = g.s.depth + 1;
  assert.match(g.describeSurroundings(), new RegExp(`lantern set down on depth ${g.s.depth + 1}\\.`));
  l.depth = g.s.depth; l.x = g.player.x; l.y = g.player.y;
  g.lanternKey(); // and up again
  g.player.oil = 0;
  assert.match(g.describeSurroundings(), /Oil 0, dry\./);
  const t = new Game(reg).newRun('describe-town');
  assert.match(t.describeSurroundings(), /^Emberwell, the town at the top\. /);
  assert.match(t.describeSurroundings(), /lamplighter, \d+ [a-z-]+, peaceful/);
});

test('no dice are rolled and no time passes', () => {
  const g = arena('describe-rng');
  put(g, 'goblin', 2, 0, { hunting: true });
  put(g, 'rat', -1, 1, { asleep: true });
  const before = JSON.stringify(g.toJSON()), rng = g.rng.s, turn = g.s.turn, log = g.s.log.length;
  const a = g.describeSurroundings(), b = g.describeSurroundings();
  assert.equal(a, b, 'the same twice');
  assert.equal(g.rng.s, rng, 'the run rng did not move');
  assert.equal(g.s.turn, turn);
  assert.equal(g.s.log.length, log, 'describing writes nothing itself (the UI logs it)');
  assert.equal(JSON.stringify(g.toJSON()), before, 'the save is unchanged');
});

test('D is the key, it costs no turn, and Help lists it', () => {
  const src = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  const lines = src.split('\n').filter((l) => /^(const KEYMAP = \{|Object\.assign\(KEYMAP, \{)/.test(l));
  const KEYMAP = new Function(`${lines.join('\n')}\nreturn KEYMAP;`)();
  assert.equal(KEYMAP.D, 'describe');
  assert.equal(KEYMAP.d, 'setdown', 'd still sets the lantern down');
  assert.ok(/case 'describe': g\.msg\(g\.describeSurroundings\(\), 'info'\); this\.after\(\); break;/.test(src), 'command() logs it, no turn');
  const lookLists = src.match(/\['help', 'sound'[^\]]*\]/g) || [];
  assert.equal(lookLists.length, 3);
  for (const l of lookLists) assert.ok(l.includes("'describe'"), `look-only (keeps an aim, works after death): ${l}`);
  const row = keyRows(KEYMAP).find((r) => r.action === 'describe');
  assert.deepEqual(row.keys, ['D']);
  assert.equal(row.text, KEY_TEXT.describe);
  assert.match(KEY_TEXT.describe, /screen reader/);
  assert.match(KEY_TEXT.describe, /no time/);
  // On arrival, D sends the district card away and still describes the new place.
  assert.ok(cardPassKey({ key: 'D', code: 'KeyD' }));
  assert.ok(!cardPassKey({ key: 'd', code: 'KeyD' }), 'd (set down) is still eaten by the card');
});

test('a11y-5: describeAt names what an aim is on: a monster in sight as In sight does, else where the tile is', () => {
  const g = arena('describe-aim');
  const p = g.player;
  const rat = put(g, 'rat', 2, 0, { asleep: true });
  assert.equal(g.describeAt(rat.x, rat.y), 'cave rat, 2 east, asleep');
  assert.equal(g.describeAt(p.x + 1, p.y - 1), '1 north-east');
  assert.equal(g.describeAt(p.x, p.y), 'here');
  // One you cannot see is not named.
  g.vis[idx(g.level, rat.x, rat.y)] = 0;
  assert.equal(g.canSee(rat), false);
  assert.equal(g.describeAt(rat.x, rat.y), '2 east');
});

test('a11y-4 (round five): every aimed tile has its own words: off the compass lines, two steps, the longer first', () => {
  const g = arena('describe-aim-exact');
  const p = g.player;
  assert.equal(g.describeAt(p.x + 3, p.y), '3 east');
  assert.equal(g.describeAt(p.x + 3, p.y + 1), '3 east, 1 south');
  assert.equal(g.describeAt(p.x + 3, p.y + 2), '3 east, 2 south');
  assert.equal(g.describeAt(p.x + 3, p.y + 3), '3 south-east');
  assert.equal(g.describeAt(p.x - 1, p.y - 4), '4 north, 1 west');
  const seen = new Set();
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) seen.add(g.describeAt(p.x + dx, p.y + dy));
  assert.equal(seen.size, 81, 'no two tiles round you are said alike');
});

test('a11y-11: In sight says how hurt a monster is, in the words its health bar\'s colour stands for', () => {
  const g = arena('describe-hurt');
  const rat = put(g, 'rat', 2, 0, { asleep: true });
  const say = (hp) => { rat.hp = hp; return g.describeSurroundings().match(/In sight: [^.]*\./)[0]; };
  assert.equal(say(rat.maxHp), 'In sight: cave rat, 2 east, asleep.', 'an unhurt monster reads as before');
  const words = [];
  for (const f of [1, 0.75, 0.5, 0.3, 0.25, 0.1]) { rat.maxHp = 20; rat.hp = 20 * f; words.push(g.describeHurt(rat)); }
  assert.deepEqual(words, ['', 'lightly hurt', 'hurt', 'hurt', 'badly hurt', 'badly hurt'], 'the bar\'s thresholds: over half, over a quarter');
  assert.equal(say(4), 'In sight: cave rat, 2 east, asleep, badly hurt.');
});

test('the describe hint: on arriving at a depth, once the guide is done or without one', () => {
  const h = HINTS.find((x) => x.id === 'describe');
  assert.ok(h && h.key === 'D' && /Press D/.test(h.text));
  const g = new Game(reg).newRun('describe-hint', 'wanderer', { chronicle: emptyChronicle() });
  assert.equal(h.when(g, { t: 'level' }), false, 'not in town');
  g.enterLevel(1);
  assert.equal(h.when(g, { t: 'level' }), true, 'arriving below');
  assert.equal(h.when(g, { t: 'tick' }), false, 'only on arrival');
  g.s.guide = { obj: {}, done: null };
  assert.equal(h.when(g, { t: 'level' }), false, 'not while the guide is going');
  g.s.guide.done = g.s.turn;
  assert.equal(h.when(g, { t: 'level' }), true, 'once the guide is done');
  delete g.s.guide;
  // Seen once only, and the hint picker finds it on an arrival with nothing more pressing.
  for (const x of HINTS) if (x.id !== 'describe') (g.s.hints ||= { seen: {}, last: null }).seen[x.id] = 0;
  assert.equal(pickHint(g, [{ t: 'level' }])?.id, 'describe');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
