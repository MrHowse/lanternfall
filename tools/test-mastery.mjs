#!/usr/bin/env node
// Calling mastery (roadmap group 10, long game III, item 4): alternate kits
// (src/mastery.js, src/data/mastery.js, each calling's `loadouts` in
// src/data/callings.js). Take a calling to depth 6 and its second kit opens:
// the same calling packed another way, tools swapped and not power.
// Run with: node tools/test-mastery.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, validateBuild, buildRegistry } from '../src/game.js';
import { emptyChronicle, advanceChronicle, migrateChronicle, readChronicleText, CHRONICLE_VERSION, RECORDS_MAX } from '../src/chronicle.js';
import { LOADOUT_DEPTH, LOADOUT_VALUE_BAND, MASTERY_WIN_DEPTH, MASTERY_TEXT, cleanMastery, masteryFromRecords, addMastery } from '../src/data/mastery.js';
import { loadoutsOf, findLoadout, masteryOf, loadoutOpen, openLoadouts, kitLabel, masteryNightEnd, loadoutAt } from '../src/mastery.js';
import { HINTS } from '../src/data/hints.js';
import { HELP_TABS, tabText } from '../src/ui-help.js';
import { WHATS_NEW, WHATS_NEW_ID } from '../src/ui-whatsnew.js';
import { chronicleFor, v1VeteranText } from './chronicle-fixtures.mjs';
import { makeRegistry, botBuild, BEHAVIOUR_FLAGS, Bot, SHOT_MIN, BOT_SCROLLS } from './sim.mjs';
import mods from '../mods/index.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';

const reg = makeRegistry();
const root = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const start = (calling, loadout, seed = 'mastery', opts = {}) => new Game(reg).newRun(seed, { calling, ...(loadout ? { loadout } : {}) }, opts);
const worth = (g) => g.player.inv.reduce((a, it) => a + g.itemValue(it) * (it.qty || 1), 0);
const heals = (g) => g.player.inv.filter((it) => it.type === 'p_heal').reduce((a, it) => a + (it.qty || 1), 0);
// What a character is, apart from its gear: perks, traits, oil reservoir, bonuses, level, school, knowledge, health.
const identity = (g) => {
  const p = g.player, s = g.s;
  return {
    kit: s.kit, perksTaken: s.perksTaken, perkQueue: s.perkQueue, level: p.level, xp: p.xp, maxHp: p.maxHp, attr: p.attr,
    maxOil: p.maxOil, oil: p.oil, bonus: p.bonus, school: g.magicSchool(), known: s.known, devotion: s.devotion ?? null,
    traits: ['quietKnock', 'devout', 'echoSight'].map((k) => g.trait(k) ?? null),
  };
};

// ---------- the kits ----------

test('every calling has one alternate kit, opened at depth 6; ids unique; mods load', () => {
  assert.equal(LOADOUT_DEPTH, 6);
  assert.equal(MASTERY_WIN_DEPTH, 15);
  const ids = new Set();
  for (const c of reg.callings) {
    const los = loadoutsOf(c);
    assert.equal(los.length, 1, `${c.id} has one alternate kit`);
    for (const lo of los) {
      assert.ok(lo.name && lo.desc && lo.desc.length < 220, `${c.id}/${lo.id}: a name and a short description`);
      assert.equal(lo.at, LOADOUT_DEPTH);
      assert.ok(!ids.has(lo.id), `${lo.id} is unique`);
      ids.add(lo.id);
      assert.ok(!reg.calling[lo.id], `${lo.id} is not also a calling's id`);
    }
  }
  assert.ok(reg.modNames.length >= 0 && mods.length >= 0);
});

test('identity parity: every alternate kit gives the calling’s perks, traits, oil, bonuses, level, school and knowledge', () => {
  for (const c of reg.callings) {
    for (const lo of loadoutsOf(c)) {
      for (const seed of ['parity-1', 'parity-2']) {
        const a = start(c.id, null, seed), b = start(c.id, lo.id, seed);
        assert.equal(b.s.loadout, lo.id);
        assert.ok(!('loadout' in a.s), 'the standard kit leaves no trace in the state');
        assert.deepEqual(identity(b), identity(a), `${c.id} / ${lo.id}`);
        assert.ok(b.equipped('weapon') && b.equipped('armour'), `${lo.id} wields and wears something`);
        for (const it of b.player.inv) assert.ok(reg.item[it.type], `${lo.id}: ${it.type} exists`);
      }
    }
  }
});

test(`gear worth within ${LOADOUT_VALUE_BAND * 100}% of the standard kit, and no more potions of healing`, () => {
  for (const c of reg.callings) {
    // The Alchemist's four potions are random: count them at the mean worth of the potions it picks from.
    const std = start(c.id, null, 'worth');
    let base = worth(std);
    const baseHeals = heals(std);
    if (c.id === 'alchemist') {
      const pool = reg.items.filter((d) => d.kind === 'potion' && d.freq > 0 && d.id !== 'p_vigor');
      base = worth({ player: { inv: std.player.inv.filter((it) => std.idef(it).kind !== 'potion') }, itemValue: (it) => std.itemValue(it) }) + 4 * (pool.reduce((a, d) => a + d.value, 0) / pool.length);
    }
    for (const lo of loadoutsOf(c)) {
      const g = start(c.id, lo.id, 'worth');
      const r = worth(g) / base;
      assert.ok(r >= 1 - LOADOUT_VALUE_BAND && r <= 1 + LOADOUT_VALUE_BAND, `${c.id}/${lo.id}: ${worth(g)} against ${Math.round(base)} (${r.toFixed(2)})`);
      if (c.id !== 'alchemist') assert.ok(heals(g) <= baseHeals, `${lo.id}: ${heals(g)} potions of healing, the standard kit ${baseHeals}`);
      else assert.equal(heals(g), 0, 'the Bombardier’s potions are all for throwing');
    }
  }
});

test('the kits are the ones on the card: a few spot checks', () => {
  const kit = (c, lo) => Object.fromEntries(start(c, lo).player.inv.map((it) => [it.type, it.qty || 1]));
  assert.deepEqual(kit('wanderer', 'scout'), { dagger: 1, leather: 1, sling: 1, stones: 20, p_heal: 1, oil: 2, s_map: 1 });
  assert.deepEqual(kit('alchemist', 'bombardier'), { dagger: 1, leather: 1, oil: 1, p_fire: 2, p_confuse: 1, p_sleep: 1, tinder: 2 });
  assert.equal(start('sellsword', 'pike').equipped('weapon').ench, 1);
  assert.equal(start('shade', 'gloamrunner').equipped('armour').type, 'inkcloak');
  assert.equal(start('veteran', 'campaigner').player.level, 2); // the Veteran's level since the sweep (B2)
  assert.equal(start('wickwright', 'brandbearer').player.maxOil, 1800);
  assert.equal(start('sapper', 'shover').equipped('weapon').type, 'mace');
});

// ---------- the build ----------

test('validateBuild: a kit of the calling is kept, anything else is refused with an error', () => {
  assert.equal(validateBuild(reg, { calling: 'sapper', loadout: 'shover' }).loadout, 'shover');
  assert.equal(validateBuild(reg, { calling: 'sapper' }).loadout, null);
  assert.equal(validateBuild(reg, { calling: 'sapper', loadout: null }).errors.length, 0);
  const wrong = validateBuild(reg, { calling: 'wanderer', loadout: 'shover' });
  assert.equal(wrong.loadout, null);
  assert.match(wrong.errors.join(' '), /unknown kit "shover"/);
  assert.match(validateBuild(reg, { calling: 'sapper', loadout: 'nonsense' }).errors.join(' '), /unknown kit/);
  // A refused kit plays the standard one.
  const g = start('wanderer', 'shover');
  assert.ok(!g.s.loadout);
  assert.deepEqual(g.player.inv.map((it) => it.type), start('wanderer').player.inv.map((it) => it.type));
});

test('the run remembers the kit: s.loadout, s.build, summary, loadoutDef; a save round trip keeps it', () => {
  const g = start('sapper', 'shover', 'mastery-save');
  assert.equal(g.s.loadout, 'shover');
  assert.equal(g.s.build.loadout, 'shover');
  assert.equal(g.summary().loadout, 'shover');
  assert.equal(g.summary().calling, 'sapper', 'identity stays with the calling');
  assert.equal(g.loadoutDef()?.name, 'Shover');
  const back = new Game(reg, JSON.parse(JSON.stringify(g.s)));
  assert.equal(back.s.loadout, 'shover');
  assert.equal(back.loadoutDef()?.id, 'shover');
  const plain = start('sapper');
  assert.ok(!('loadout' in plain.summary()), 'a standard descent’s summary is as it was');
  assert.ok(!('loadout' in plain.s.build));
  assert.equal(plain.loadoutDef(), null);
  // Same seed and character again: the build carries the kit.
  const again = new Game(reg).newRun('mastery-save', g.s.build);
  assert.equal(again.s.loadout, 'shover');
});

test('a mod adds a kit with api.addLoadout; it replaces one of the same id', () => {
  const mod = { name: 'test-kit', setup(api) {
    api.addLoadout('wanderer', { id: 'tinker', name: 'Tinker', desc: 'A dagger and a lot of tinder.', at: 3, setup(g, give) { g.player.equip.weapon = give('dagger').id; g.player.equip.armour = give('leather').id; give('tinder', { qty: 6 }); } });
    api.addLoadout('wanderer', { id: 'scout', name: 'Scout', desc: 'Replaced.', setup(g, give) { g.player.equip.weapon = give('dagger').id; } });
    api.addLoadout('nobody', { id: 'x', name: 'X', setup() {} });
  } };
  const r2 = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [mod]);
  const los = loadoutsOf(r2.calling.wanderer);
  assert.deepEqual(los.map((lo) => lo.id), ['scout', 'tinker']);
  assert.equal(los[0].desc, 'Replaced.');
  assert.equal(loadoutsOf(reg.calling.wanderer)[0].desc.startsWith('A dagger, leather'), true, 'the base registry is untouched');
  const g = new Game(r2).newRun('mod-kit', { calling: 'wanderer', loadout: 'tinker' });
  assert.equal(g.player.inv.find((it) => it.type === 'tinder').qty, 6);
  const c = { ...emptyChronicle(), callings: { wanderer: { runs: 1, deepest: 3, wins: 0 } } };
  assert.ok(loadoutOpen(c, r2.calling.wanderer, 'tinker'), 'its own `at`');
  assert.ok(!loadoutOpen(c, r2.calling.wanderer, 'scout'));
  makeRegistry(); // leave the Night card's names as the game's
});

// ---------- the Chronicle ----------

const SUM = (o = {}) => ({ seed: 's', calling: 'sapper', kit: 'sapper', name: 'Tess', won: false, depth: 3, deepest: 3, level: 2, turn: 900, kills: 4, gold: 40, potions: 0, scrolls: 0, score: 10, date: 0, ...o });

test('the night’s end counts each calling: runs, deepest, wins (a win as depth 15)', () => {
  let c = emptyChronicle();
  assert.deepEqual(c.callings, {});
  c = advanceChronicle(c, SUM({ deepest: 4 })).chron;
  assert.deepEqual(c.callings.sapper, { runs: 1, deepest: 4, wins: 0 });
  c = advanceChronicle(c, SUM({ deepest: 2 })).chron;
  assert.deepEqual(c.callings.sapper, { runs: 2, deepest: 4, wins: 0 });
  c = advanceChronicle(c, SUM({ calling: 'shade', kit: 'shade', won: true, deepest: 14 })).chron;
  assert.deepEqual(c.callings.shade, { runs: 1, deepest: MASTERY_WIN_DEPTH, wins: 1 });
  // Only the calling counts, not the kit: a Shover's night is a sapper's.
  c = advanceChronicle(c, SUM({ loadout: 'shover', deepest: 5 })).chron;
  assert.deepEqual(c.callings.sapper, { runs: 3, deepest: 5, wins: 0 });
  // A summary from before callings (only `kit`) still counts.
  c = advanceChronicle(c, { kit: 'veteran', deepest: 3 }).chron;
  assert.equal(c.callings.veteran.runs, 1);
});

test('the Night card says so when a kit opens, once', () => {
  const c0 = advanceChronicle(emptyChronicle(), SUM({ deepest: 5 }));
  assert.ok(!c0.changes.some((l) => /another way to pack/.test(l)));
  const c1 = advanceChronicle(c0.chron, SUM({ deepest: 6 }));
  assert.ok(c1.changes.includes(MASTERY_TEXT.opens('Sapper', 'Shover')), c1.changes.join(' | '));
  assert.match(MASTERY_TEXT.opens('Sapper', 'Shover'), /Your sapper nights have taught you another way to pack: the Shover kit is open\./);
  const c2 = advanceChronicle(c1.chron, SUM({ deepest: 9 }));
  assert.ok(!c2.changes.some((l) => /another way to pack/.test(l)), 'told once');
  const win = advanceChronicle(emptyChronicle(), SUM({ calling: 'votary', kit: 'votary', won: true, deepest: 15 }));
  assert.ok(win.changes.some((l) => /votary nights.*Pilgrim kit/.test(l)), 'a win opens it too');
  // A calling nobody knows is counted, quietly.
  const odd = emptyChronicle();
  assert.deepEqual(masteryNightEnd(odd, { calling: 'nobody', deepest: 9 }), null);
  assert.deepEqual(odd.callings.nobody, { runs: 1, deepest: 9, wins: 0 });
});

test('masteryOf, loadoutOpen and openLoadouts read the Chronicle', () => {
  const c = { ...emptyChronicle(), callings: { sapper: { runs: 3, deepest: 6, wins: 0 }, shade: { runs: 1, deepest: 5, wins: 0 } } };
  assert.deepEqual(masteryOf(c, 'sapper'), { runs: 3, deepest: 6, wins: 0 });
  assert.deepEqual(masteryOf(c, 'votary'), { runs: 0, deepest: 0, wins: 0 });
  assert.deepEqual(masteryOf(null, 'votary'), { runs: 0, deepest: 0, wins: 0 });
  assert.ok(loadoutOpen(c, reg.calling.sapper, 'shover'));
  assert.ok(loadoutOpen(c, reg.calling.sapper, findLoadout(reg.calling.sapper, 'shover')));
  assert.ok(!loadoutOpen(c, reg.calling.shade, 'gloamrunner'));
  assert.ok(!loadoutOpen(c, reg.calling.sapper, 'scout'), 'another calling’s kit is never open');
  assert.deepEqual(openLoadouts(reg, c).map((o) => o.loadout.id), ['shover']);
  assert.deepEqual(openLoadouts(reg, emptyChronicle()), []);
  assert.equal(kitLabel('Sapper', 'Shover'), 'Sapper (Shover)');
  assert.equal(kitLabel('Sapper', null), 'Sapper');
});

test('cleanMastery mends junk; the Chronicle keeps it through a load', () => {
  assert.deepEqual(cleanMastery(null), {});
  assert.deepEqual(cleanMastery([1, 2]), {});
  assert.deepEqual(cleanMastery({ a: { runs: 2, deepest: -1, wins: 'x' }, b: 7, c: [1] }), { a: { runs: 2, deepest: 0, wins: 0 } });
  const c = migrateChronicle({ v: CHRONICLE_VERSION, callings: { sapper: { runs: 2.5, deepest: 7, wins: 1 }, junk: 'no' } }).chron;
  assert.deepEqual(c.callings, { sapper: { runs: 2, deepest: 7, wins: 1 } });
  assert.deepEqual(readChronicleText(JSON.stringify(c)).chron.callings, c.callings);
});

test('the step to version 6 rebuilds each calling from the records kept', () => {
  const recs = [
    { calling: 'sapper', deepest: 4, won: false }, { calling: 'sapper', deepest: 7, won: false },
    { kit: 'shade', deepest: 9, won: true }, { calling: 'votary', deepest: 3 }, null, 'junk',
  ];
  const c = migrateChronicle({ v: 5, records: recs, totals: { runs: 4, wins: 1 } }).chron;
  assert.equal(c.v, CHRONICLE_VERSION);
  assert.deepEqual(c.callings, { sapper: { runs: 2, deepest: 7, wins: 0 }, shade: { runs: 1, deepest: 15, wins: 1 }, votary: { runs: 1, deepest: 3, wins: 0 } });
  assert.deepEqual(masteryFromRecords(recs), c.callings);
  // From any older version too: the frozen v1 veteran's records.
  const v1 = readChronicleText(v1VeteranText()).chron;
  const raw = JSON.parse(v1VeteranText());
  assert.deepEqual(v1.callings, masteryFromRecords(raw.records));
  assert.ok(raw.records.length <= RECORDS_MAX);
  assert.equal(v1.callings.sapper.wins, raw.records.filter((r) => r.calling === 'sapper' && r.won).length);
  // A fresh Chronicle has none; addMastery folds a summary in place.
  const m = {};
  assert.equal(addMastery(m, { calling: 'sapper', deepest: 2 }), 'sapper');
  assert.deepEqual(m, { sapper: { runs: 1, deepest: 2, wins: 0 } });
});

test('the veteran fixture has every kit open; the empty Chronicle none', () => {
  const vet = chronicleFor('veteran', reg);
  for (const c of reg.callings) for (const lo of loadoutsOf(c)) assert.ok(loadoutOpen(vet, c, lo), `${c.id}/${lo.id}`);
  assert.equal(openLoadouts(reg, chronicleFor('empty', reg)).length, 0);
});

// ---------- teaching, docs, the sim ----------

test('teaching: the new-kit hint, What’s new, Help, README, MODDING and the CHANGELOG', () => {
  const h = HINTS.find((x) => x.id === 'new-kit');
  assert.ok(h && h.text.length < 160 && /[.]$/.test(h.text));
  const vet = chronicleFor('veteran', reg);
  const g = start('wanderer', null, 'hint-kit', { chronicle: vet });
  assert.ok(g.unusedOpenKit(), 'the veteran has open kits nobody started with');
  assert.ok(h.when(g, { t: 'tick' }), 'in town before the first step down');
  assert.ok(!h.when(start('wanderer', null, 'hint-kit', { chronicle: emptyChronicle() }), { t: 'tick' }), 'not with nothing open');
  g.enterLevel(1);
  assert.ok(!h.when(g, { t: 'tick' }), 'not below');
  // Once every open kit has been started with, there is nothing to tell.
  const used = structuredClone(vet);
  used.records = reg.callings.flatMap((c) => loadoutsOf(c).map((lo) => ({ calling: c.id, loadout: lo.id, deepest: 1 }))).concat(used.records);
  assert.equal(start('wanderer', null, 'hint-kit', { chronicle: used }).unusedOpenKit(), null);
  // Nor the kit this descent started with.
  // (The Sapper unlocked: eight entries in the Lore of Ruin.)
  const lore8 = Object.fromEntries(start('wanderer').loreLiveList().slice(0, 8).map((e) => [e.id, 1]));
  const one = { ...emptyChronicle(), lore: lore8, callings: { sapper: { runs: 1, deepest: 6, wins: 0 } } };
  assert.equal(start('sapper', 'shover', 'hint-kit', { chronicle: one }).unusedOpenKit(), null);
  assert.equal(start('sapper', null, 'hint-kit', { chronicle: one }).unusedOpenKit()?.loadout.id, 'shover');
  assert.match(WHATS_NEW_ID, /^(longgame-\d+|sweep-\d+|round-\d+)$/); // the merge with the sweep took 'sweep-1' for both
  assert.match(WHATS_NEW.find((x) => x.id === 'chronicle').text, /second kit/);
  const between = tabText(HELP_TABS.find((t) => t.id === 'between'), {});
  assert.match(between, new RegExp(`depth ${LOADOUT_DEPTH} opens a second kit`));
  assert.ok(between.split(' ').length < 280, `${between.split(' ').length} words`);
  assert.match(root('README.md'), /--alt-kits/);
  assert.match(root('MODDING.md'), /addLoadout/);
  assert.match(root('MODDING.md'), /chron\.callings|`callings`/);
  assert.match(root('CHANGELOG.md'), /second kit/);
});

test('the sim: --alt-kits is a behaviour flag; the bot takes the calling’s alternate kit, with --unlocks only an open one', () => {
  assert.ok(BEHAVIOUR_FLAGS.includes('--alt-kits'));
  assert.ok(!('loadout' in botBuild(reg, 'sim-1', { calling: 'sapper' })));
  assert.equal(botBuild(reg, 'sim-1', { calling: 'sapper', altKits: true }).loadout, 'shover');
  for (let i = 0; i < 30; i++) {
    const b = botBuild(reg, `sim-${i}`, { calling: 'all', altKits: true });
    assert.equal(b.loadout, loadoutsOf(reg.calling[b.calling])[0].id);
  }
  const T = { deepest: 15, kills: 999, potions: 999, wins: 9, lore: 99, lampsLit: 99, votives: 99, keeperWins: 1 };
  const shut = { ...emptyChronicle(), callings: {} };
  assert.ok(!('loadout' in botBuild(reg, 'sim-1', { calling: 'sapper', altKits: true, unlockTotals: T, chronicle: shut })), 'not opened: the standard kit');
  const open = { ...emptyChronicle(), callings: { sapper: { runs: 1, deepest: 6, wins: 0 } } };
  assert.equal(botBuild(reg, 'sim-1', { calling: 'sapper', altKits: true, unlockTotals: T, chronicle: open }).loadout, 'shover');
  assert.match(root('tools/sim.mjs'), /--alt-kits/);
});

test('the sim: the bot keeps and shoots the launcher it started with (the Scout’s sling), not one only found', () => {
  const g = start('wanderer', 'scout', 'mastery-sling');
  const sling = g.player.inv.find((it) => it.type === 'sling');
  const bot = new Bot(g);
  assert.ok(bot.shotScore(sling) < SHOT_MIN, 'a sling is worth less than SHOT_MIN');
  assert.equal(bot.keptLauncher(), sling, 'the starting sling is kept');
  assert.equal(bot.ammoOf(sling).reduce((a, x) => a + x.qty, 0), 20, 'with its stones');
  assert.equal(new Bot(g, { noRanged: true }).keptLauncher(), null, '--no-ranged keeps none');
  // A sling found later is not kept by this rule; the standard kits start with no launcher.
  const plain = start('wanderer', null, 'mastery-sling'), pb = new Bot(plain);
  plain.player.inv.push({ ...sling, id: 'found-sling' });
  assert.equal(pb.keptLauncher(), null, 'a found sling is not kept');
  for (const c of reg.callings) assert.ok(!new Game(reg).newRun('mastery-std', c.id).player.inv.some((it) => g.idef(it).launcher), `${c.id}: no launcher in the standard kit`);
});

test('the sim: the Scout\u2019s unread scroll of mapping counts as mapping, is not read in town nor on depth 1, and maps the first deep level (Bot.startScrolls, BOT_SCROLLS.mapDeep)', () => {
  const g = start('wanderer', 'scout', 'mastery-map');
  const map = g.player.inv.find((it) => it.type === 's_map');
  assert.ok(map && !g.isKnown(map), 'the kit teaches no title: the pack shows it unread (knowledge parity)');
  assert.match(findLoadout(reg.calling.wanderer, 'scout').desc, /mapping not yet read/, 'and the card says so');
  const bot = new Bot(g);
  assert.ok(bot.startScrolls.has(map.id));
  assert.equal(bot.knownInv('s_map'), map, 'the bot takes it for what the card says');
  for (let i = 0; i < 40 && bot.housekeeping(); i++);
  assert.ok(g.player.inv.includes(map) && !g.isKnown(map), 'not read in Emberwell to learn what it is');
  g.enterLevel(1);
  bot.arrived();
  for (let i = 0; i < 40 && bot.housekeeping(); i++);
  assert.ok(g.player.inv.includes(map) && !g.isKnown(map), 'kept on depth 1 (the bot scroll pass): oil to spare');
  g.enterLevel(BOT_SCROLLS.mapDeep);
  g.s.monsters = [];
  const lv = g.level; lv.seen[lv.stairs.y * lv.w + lv.stairs.x] = 0; // the stairs down not yet in sight
  bot.arrived();
  for (let i = 0; i < 40 && g.player.inv.includes(map) && bot.housekeeping(); i++);
  assert.ok(!g.player.inv.includes(map) && g.isKnown(map), 'read on the first deep level');
  assert.equal(bot.notes.map_deep, 1);
  // --old-scrolls: read on arrival at depth 1, as before the pass.
  const o = start('wanderer', 'scout', 'mastery-map'), ob = new Bot(o, { oldScrolls: true });
  const om = o.player.inv.find((it) => it.type === 's_map');
  o.enterLevel(1);
  assert.ok(ob.housekeeping());
  assert.ok(!o.player.inv.includes(om) && o.isKnown(om), '--old-scrolls: read on arrival at depth 1');
  // A bot made for a descent under way takes no found scroll for a starting one.
  const h = start('wanderer', null, 'mastery-map');
  h.s.turn = 50;
  h.player.inv.push(h.makeItem('s_map'));
  const late = new Bot(h);
  assert.equal(late.startScrolls.size, 0);
  assert.equal(late.knownInv('s_map'), null);
  // Only the scrolls the card names: a mod calling's unread scrolls its card does
  // not name stay unknown to the bot, as to the player (review of the Kits batch).
  const sreg = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [{ name: 'scribe', setup(api) {
    api.addCalling({ id: 'scribe', name: 'Scribe', unlock: null, attr: { might: 10, agility: 10, wits: 10, grit: 10 }, desc: 'A dagger, leather and two scrolls nobody has read.',
      setup(g2, give) { g2.player.equip.weapon = give('dagger').id; g2.player.equip.armour = give('leather').id; give('s_teleport'); give('s_summon'); } });
  } }]);
  const sg = new Game(sreg).newRun('mastery-scribe', { calling: 'scribe' }), sb = new Bot(sg);
  for (const t of ['s_teleport', 's_summon']) {
    assert.ok(!sg.isKnown(sg.player.inv.find((x) => x.type === t)), `${t} starts unread`);
    assert.equal(sb.knownInv(t), null, `${t}: the card does not name it, so the bot does not know it`);
  }
  assert.equal(sb.startScrolls.size, 0);
});

test('a kit with at: 0 is open from the start; a missing or empty at is LOADOUT_DEPTH', () => {
  const mk = (at) => buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [{ name: 'starter-kit', setup(api) { api.addLoadout('wanderer', { id: 'starter', name: 'Starter', desc: 'A dagger.', ...(at === undefined ? {} : { at }), setup(g2, give) { g2.player.equip.weapon = give('dagger').id; } }); } }]);
  const lo = (r) => findLoadout(r.calling.wanderer, 'starter');
  const fresh = emptyChronicle();
  const r0 = mk(0);
  assert.equal(loadoutAt(lo(r0)), 0);
  assert.ok(loadoutOpen(fresh, r0.calling.wanderer, 'starter'), 'open with a fresh Chronicle');
  assert.ok(openLoadouts(r0, fresh).some((o) => o.loadout.id === 'starter'));
  for (const at of [undefined, null, '']) assert.equal(loadoutAt(lo(mk(at))), LOADOUT_DEPTH, `at ${JSON.stringify(at)}`);
  assert.equal(loadoutAt(lo(mk(3))), 3);
  assert.equal(loadoutAt(lo(mk(-1))), LOADOUT_DEPTH);
  assert.ok(!loadoutOpen(fresh, mk(null).calling.wanderer, 'starter'));
  assert.match(root('MODDING.md'), /`at: 0`/);
  makeRegistry(); // leave the Night card's names as the game's
});

test('r4fix-2 (round six): the new-kit hint is not spent on a kit whose calling you cannot choose yet', () => {
  // A mod's at: 0 kit is open from the first descent, but on a locked calling the
  // creation sheet does not offer it: the once-only hint keeps for a kit you can take.
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [{ name: 'starter-kits', setup(api) {
    for (const c of ['shade', 'sapper', 'votary']) api.addLoadout(c, { id: 'night', name: 'Night pack', desc: 'A dagger.', at: 0, setup(g2, give) { g2.player.equip.weapon = give('dagger').id; } });
  } }]);
  const h = HINTS.find((x) => x.id === 'new-kit');
  const begin = (chronicle) => new Game(r).newRun('r4fix-2', { calling: 'wanderer' }, { chronicle });
  const fresh = emptyChronicle();
  assert.ok(openLoadouts(r, fresh).some((o) => o.calling.id === 'shade'), 'open by depth');
  assert.equal(begin(fresh).unusedOpenKit(), null, 'the Night walker, the Sapper and the Votary are locked');
  assert.ok(!h.when(begin(fresh), { t: 'tick' }), 'no hint in town');
  // Unlocked by the same totals as the creation sheet: depth 8 for the Night walker,
  // eight Lore of Ruin entries for the Sapper (counted from chron.lore), six candles for the Votary.
  assert.equal(begin({ ...emptyChronicle(), totals: { ...fresh.totals, deepest: 8 } }).unusedOpenKit()?.calling.id, 'shade');
  const lore8 = Object.fromEntries(begin(fresh).loreLiveList().slice(0, 8).map((e) => [e.id, 1]));
  assert.equal(begin({ ...emptyChronicle(), lore: lore8 }).unusedOpenKit()?.calling.id, 'sapper');
  assert.equal(begin({ ...emptyChronicle(), totals: { ...fresh.totals, votives: 6 } }).unusedOpenKit()?.calling.id, 'votary');
  // On the Wanderer, which needs no unlocking, the hint fires from the first trip.
  const rw = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, [{ name: 'starter-kit', setup(api) { api.addLoadout('wanderer', { id: 'starter', name: 'Starter', desc: 'A dagger.', at: 0, setup(g2, give) { g2.player.equip.weapon = give('dagger').id; } }); } }]);
  const gw = new Game(rw).newRun('r4fix-2', { calling: 'wanderer' }, { chronicle: emptyChronicle() });
  assert.equal(gw.unusedOpenKit()?.loadout.id, 'starter');
  assert.ok(h.when(gw, { t: 'tick' }), 'the hint, in town');
  makeRegistry(); // leave the Night card's names as the game's
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
