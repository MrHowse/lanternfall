#!/usr/bin/env node
// Tests for the Lore of Ruin (src/lore.js, src/data/lore.js) and the Sapper.
// Run with: node tools/test-lore.mjs
import assert from 'node:assert/strict';
import { Game, buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { ANCESTRIES } from '../src/data/ancestries.js';
import { LORE, LORE_SAPPER, LORE_TITLE, loreLive } from '../src/data/lore.js';
import { readFileSync, readdirSync } from 'node:fs';
import { withLoreTotal } from '../src/lore.js';
import { mergeLog, installLoreUi } from '../src/ui-lore.js';
import { whatsNewLines } from '../src/ui-whatsnew.js';
import { emptyChronicle, advanceChronicle } from '../src/chronicle.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const run = (seed, chronicle, r = reg) => { const g = new Game(r).newRun(seed, 'wanderer', { chronicle }); g.enterLevel(1); return g; };
// Mirrors UI.unlocked (src/ui.js) with the lore total the Lore UI adds.
const unlocked = (def, chron) => !def.unlock || (withLoreTotal(chron.totals, chron)[def.unlock.stat] || 0) >= def.unlock.n;

test('the data: about two dozen entries, unique ids, one-sentence texts, hints, British spelling', () => {
  assert.ok(LORE.length >= 24, `${LORE.length}`);
  const ids = new Set(LORE.map((e) => e.id));
  assert.equal(ids.size, LORE.length);
  for (const id of ['ambush', 'staggered', 'grudge', 'knock', 'echo', 'unweave', 'fell', 'distracted', 'shy-wait', 'magpie-lantern', 'ignition', 'conduction', 'slammed', 'collided', 'dropped', 'hooked', 'spill', 'smoke', 'lamp-lit', 'warden-starved', 'ink-burnt', 'flash', 'lance', 'tide', 'parley']) assert.ok(ids.has(id), id);
  for (const e of LORE) {
    assert.ok(e.name && e.text && e.hint, e.id);
    assert.ok(!/!/.test(e.text + e.hint), `no exclamations: ${e.id}`);
    assert.ok(!/\b(color|armor|gray)\b/i.test(e.text + e.hint), `British spelling: ${e.id}`);
  }
  assert.equal(LORE.find((e) => e.id === 'ignition').text, 'Fire meets oil, and oil remembers what it was for.');
});

test('discover() writes once, emits once, and says so', () => {
  const counter = { name: 'count', setup(api) { api.on('discover', (g, id) => { (g.heard ||= []).push(id); }); } };
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [counter]);
  const g = run('lore-1', undefined, r);
  g.fx.length = 0;
  assert.equal(g.discover('grudge'), true);
  assert.equal(g.discover('grudge'), false);
  assert.equal(g.discover('no-such-thing'), false);
  assert.deepEqual(g.heard, ['grudge']);
  assert.equal(g.s.chronOut.filter((e) => e.t === 'lore').length, 1);
  assert.deepEqual(g.s.chronOut.find((e) => e.t === 'lore'), { t: 'lore', id: 'grudge', name: 'Grudge' });
  assert.ok(g.s.log.some((l) => l.text === 'You have learnt something: Grudge.'));
  assert.ok(g.fx.some((e) => e.t === 'callout' && e.text === 'NEW: GRUDGE' && e.tier === 1));
  assert.ok(g.fx.some((e) => e.t === 'lore' && e.id === 'grudge'));
  assert.equal(g.loreCount(), 1);
});

test('the reducer stores the night, once; an entry known from an earlier night is not found again', () => {
  const g = run('lore-2');
  g.discover('knock'); g.discover('umbral');
  const { chron, changes } = advanceChronicle(emptyChronicle(), g.summary(), g.s.chronOut);
  assert.deepEqual(chron.lore, { knock: 1, umbral: 1 });
  assert.ok(changes.includes('Written into the Lore of Ruin: The knock.'));
  const g2 = run('lore-3', chron);
  assert.equal(g2.loreKnown('knock'), true);
  assert.equal(g2.discover('knock'), false);
  assert.equal(g2.discover('fell'), true);
  const next = advanceChronicle(chron, g2.summary(), [...g2.s.chronOut, { t: 'lore', id: 'knock' }]).chron;
  assert.deepEqual(next.lore, { knock: 1, umbral: 1, fell: 2 }, 'the knock keeps its first night');
});

test('a mod adds an entry with api.addLore and finds it with discover', () => {
  const mod = { name: 'moth-lore', setup(api) { api.addLore({ id: 'moth-dust', name: 'Moth dust', text: 'It gets everywhere.', hint: 'Look up.' }); } };
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [mod]);
  const g = run('lore-4', undefined, r);
  assert.ok(g.loreList().some((e) => e.id === 'moth-dust'));
  assert.equal(g.loreList().length, run('lore-4b').loreList().length + 1, 'one more than the packs alone');
  assert.equal(g.discover('moth-dust'), true);
});

test('the Sapper unlocks at 8 entries, and the title comes at 16', () => {
  const sapper = reg.calling.sapper;
  assert.ok(sapper);
  assert.deepEqual(sapper.unlock, { stat: 'lore', n: LORE_SAPPER, text: 'Discover 8 entries in the Lore of Ruin' });
  const c = emptyChronicle();
  const live = run('lore-5a').loreLiveList();
  for (const e of live.slice(0, 7)) c.lore[e.id] = 1;
  assert.equal(unlocked(sapper, c), false);
  c.lore[live[7].id] = 2;
  assert.equal(unlocked(sapper, c), true);
  const g = run('lore-5', c);
  assert.equal(g.loreTitle(), '');
  for (const e of live.slice(8, LORE_TITLE)) assert.ok(g.discover(e.id), e.id);
  assert.equal(g.loreCount(), LORE_TITLE);
  assert.equal(g.loreTitle(), 'Student of Ruin');
});

test('a Sapper starts with a lamphook, three flasks of oil and Kindler', () => {
  const g = new Game(reg).newRun('sap-1', { calling: 'sapper', attr: reg.calling.sapper.attr });
  const p = g.player;
  assert.equal(g.equipped('weapon').type, 'lamphook');
  assert.equal(p.inv.find((it) => it.type === 'oil').qty, 3);
  assert.equal(g.s.perksTaken.kindler, 1);
  assert.equal(p.bonus.fireTurns, 2);
  assert.deepEqual(p.attr, { might: 11, agility: 10, wits: 10, grit: 9 });
  // Kindler is never offered on levelling up.
  for (let i = 0; i < 30; i++) { g.offerPerks(); assert.ok(!(g.s.pendingPerks || []).includes('kindler')); }
});

test('identical log lines in a row merge with a count', () => {
  const out = mergeLog([{ text: 'The goblin burns.', cls: 'info', n: 1, turn: 1 }, { text: 'The goblin burns.', cls: 'info', n: 2, turn: 9 }, { text: 'x', n: 1, turn: 9 }]);
  assert.equal(out.length, 2);
  assert.equal(out[0].n, 3);
  assert.equal(out[0].turn, 9);
});

// The entries whose systems are not built yet (roadmap group 2: fourteen;
// ignition and smoke went live with the surfaces pack, group 4; spill and
// conduction with group 4's item 2; slammed, collided, dropped and hooked with
// the weapon arts, item 3; flash and lance with the lantern arts, group 6).
const STILL_TO_COME = ['tide']; // ink-burnt went live with the Inkdark (group 6), echo with Echoes and the Codex (group 9), parley with the Remnants (group 9)

test('still to come: exactly the entries nothing can discover yet, each with the words to keep out of player text', () => {
  const g = run('later-1');
  assert.deepEqual(g.loreLaterList().map((e) => e.id).sort(), STILL_TO_COME.slice().sort());
  for (const e of g.loreLaterList()) assert.ok(Array.isArray(e.later) && e.later.length && e.later.every((w) => typeof w === 'string' && w === w.toLowerCase()), e.id);
  // Every live entry has a discover() call somewhere in the source, and no entry
  // still to come has one (else it is not "still to come").
  const files = [];
  const walk = (dir) => { for (const f of readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) { if (f.isDirectory()) walk(`${dir}${f.name}/`); else if (f.name.endsWith('.js')) files.push(readFileSync(new URL(`${dir}${f.name}`, import.meta.url), 'utf8')); } };
  walk('../src/');
  const src = files.join('\n');
  const called = new Set([...src.matchAll(/discover\??\.?\(\s*['"]([a-z_-]+)['"]/g)].map((m) => m[1]));
  for (const [, id] of src.matchAll(/CALLOUT_LORE = \{[^}]*?'([a-z-]+)'/g)) called.add(id); // the AMBUSH callout
  if (/why === 'jump' \? 'fell' : 'unweave'/.test(src)) { called.add('fell'); called.add('unweave'); }
  for (const e of g.loreLiveList()) assert.ok(called.has(e.id), `${e.id} is live but nothing discovers it`);
  for (const id of STILL_TO_COME) assert.ok(!called.has(id), `${id} is discovered somewhere: register it live`);
});

test('still to come: never found, never counted, and the milestones are reachable without them', () => {
  const g = run('later-2');
  for (const id of STILL_TO_COME) assert.equal(g.discover(id), false, id);
  assert.equal(g.loreCount(), 0);
  const live = g.loreLiveList().length;
  assert.equal(live, 53); // 21 base entries, the lamps pack's kept-lamp (long game III, kept lamps), the remnants pack's parley (group 9), the echoes pack's echo (group 9), the magic pack's wickwrights and the faith pack's votaries, wayside and reliquaries (Magic and the Chapel), the brews pack's forgot and swapped (variety sweep item 6), the charms pack's ferried and relit (variety sweep item 5), the curses pack's cursed and unbound (variety sweep), the dawn road pack's dawn-road and refuge (group 7), the inkdark pack's ink-burnt (group 6), the lantern arts pack's flash and lance (group 6), the roots pack's root-fire and regrowth (group 5), the lamps pack's first-light, the surfaces pack's ignition, smoke, spill, conduction and tallow (group 5), the arts pack's slammed, collided, dropped and hooked, the ice pack's frozen, the photic pack's at-bay
  assert.ok(LORE_SAPPER <= live && LORE_TITLE <= live, `${LORE_SAPPER} and ${LORE_TITLE} need at most ${live}`);
  // Even with no packs at all, the base list alone reaches the title.
  const bare = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, []);
  assert.ok(LORE.filter(loreLive).length >= LORE_TITLE, 'the base list alone holds enough live entries');
  assert.ok(new Game(bare).newRun('bare', 'wanderer').loreLiveList().length >= LORE_TITLE);
});

test('still to come: a system flips its entry live by registering the id', () => {
  const pack = { name: 'echo-pack', setup(api) { api.addLore({ id: 'echo' }); api.addLore({ id: 'tide', name: 'The tide', text: 'New words.', hint: 'Try it.' }); } };
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [pack]);
  const g = run('later-3', undefined, r);
  const echo = g.loreEntry('echo');
  assert.equal(echo.later, undefined, 'live now');
  assert.equal(echo.name, LORE.find((e) => e.id === 'echo').name, 'keeps its base name and text');
  assert.equal(echo.text, LORE.find((e) => e.id === 'echo').text);
  assert.equal(g.loreEntry('tide').text, 'New words.');
  assert.equal(g.loreLiveList().length, 54);
  assert.equal(g.discover('echo'), true);
  assert.equal(g.loreLaterList().length, 0, 'the game’s own packs are applied too: parley is live (the Remnants), and the pack makes the tide live');
});

test('still to come: live entries never point at them, in their text or their hint', () => {
  const g = run('later-4');
  const words = g.loreLaterList().flatMap((e) => e.later);
  const re = new RegExp(`\\b(${words.join('|')})\\b`, 'i');
  for (const e of g.loreLiveList()) assert.ok(!re.test(`${e.text} ${e.hint}`), `${e.id}: ${e.text} / ${e.hint}`);
  // Nor does the What's new card.
  for (const b of whatsNewLines()) assert.ok(!re.test(`${b.title} ${b.text}`), `What's new ${b.id}: ${b.text}`);
});

test('the Lore tab: found of live entries, ??? only for live ones, and a labelled still-to-come list', () => {
  class Fake { constructor(g) { this.game = g; } }
  installLoreUi(Fake);
  const g = run('later-5');
  g.discover('grudge');
  const ui = new Fake(g);
  const html = ui.loreHtml();
  assert.ok(html.includes('1 of 53 found'), 'counted against live entries only');
  assert.equal((html.match(/<span>\?\?\?<\/span>/g) || []).length, 52, 'fifty-two live entries left to find');
  assert.ok(html.includes('Still to come') && html.includes('not counted against you'));
  for (const e of g.loreLaterList()) assert.ok(html.includes(`<li>${e.name.replace(/’/g, '’')}</li>`), e.id);
  assert.ok(!/The tide<\/b>/.test(html), 'no entry still to come shows its text');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
