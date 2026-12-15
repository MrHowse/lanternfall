#!/usr/bin/env node
// Tests for tells, stagger, the shield wall, the bone cage and callouts (src/tells.js).
// Run with: node tools/test-tells.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, buildRegistry } from '../src/game.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { ANCESTRIES } from '../src/data/ancestries.js';
import { TELLS, MONSTER_TELLS, STAGGER_FRAC, STAGGER_FRAC_BOSS, DMG_COLOURS, DMG_PLAYER, dmgFloatColour } from '../src/data/tells.js';
import { T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { makeRegistry } from './sim.mjs';

const reg = makeRegistry();
// Every tell always fires when it can, and a hook counts 'freeze' events.
const sure = {
  name: 'sure-tells',
  setup(api) {
    for (const [id, list] of Object.entries(MONSTER_TELLS)) {
      if (MONSTERS.some((d) => d.id === id)) api.editMonster(id, { tells: list.map((t) => ({ ...TELLS[t], chance: 1 })) });
    }
    api.on('freeze', (g, cells, turns) => { (g.frozen ||= []).push({ cells, turns }); });
  },
};
const treg = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [sure]);

let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

// A lit, open hall (x 8-50, y 14-24) on depth 1 with only the player, at (22, 19).
function arena(seed, r = treg) {
  const g = new Game(r).newRun(seed);
  g.enterLevel(1);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  for (let y = 14; y <= 24; y++) for (let x = 8; x <= 50; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.traps = [];
  lv.lit.fill(1); lv.seen.fill(1);
  g.player.x = 22; g.player.y = 19; g.player.hp = g.player.maxHp = 500;
  g.player.status = {};
  g.lightDirty(); g.afterMove();
  return g;
}
// An awake monster hunting you that acts once per turn, as soon as you have.
const hunter = (g, type, x, y) => {
  const m = g.spawn(type, x, y, { hunting: true });
  m.energy = 0; m.target = { x: g.player.x, y: g.player.y };
  g.mdef(m); return m;
};
const has = (cells, x, y) => cells.some(([a, b]) => a === x && b === y);

test('the pack hands tells to the base monsters; the drake breathes its old way half as often', () => {
  for (const id of ['ogre', 'golem', 'drake', 'hound', 'knight', 'priest', 'warden', 'grisk']) assert.ok(reg.monster[id].tells?.length, id);
  // The lamp-deaf ogre (added by the photic pack) picks its smash up by id in tellsOf().
  assert.ok(!reg.monster.deafogre || new Game(reg).tellsOf({ type: 'deafogre' }).some((t) => t.id === 'smash'), 'the lamp-deaf ogre smashes too');
  // The drake's old breath is scaled once, on the first monster turn, from the live def.
  const r2 = makeRegistry();
  const base = r2.monster.drake.ranged.chance;
  const g = arena('tell-0', r2);
  hunter(g, 'rat', 30, 19); g.wait(); g.wait();
  assert.equal(r2.monster.drake.ranged.chance, base * 0.5);
  new Game(r2).newRun('tell-0b').wait();
  assert.equal(r2.monster.drake.ranged.chance, base * 0.5, 'only once per registry');
  assert.equal(reg.monster.warden.tells[0].windup, 2);
});

test('an ogre winds up, and the smash lands on the cells it marked, not where you went', () => {
  const g = arena('tell-1');
  const m = hunter(g, 'ogre', 24, 19);
  g.wait();
  assert.ok(m.tell, 'the ogre starts a tell');
  assert.equal(m.tell.id, 'smash');
  assert.equal(m.tell.due, g.s.turn);
  assert.ok(has(m.tell.cells, 22, 19), 'aimed at the player');
  assert.ok(g.s.log.some((l) => /raises its club overhead/.test(l.text)));
  const cells = m.tell.cells;
  // Step sideways out of the cone (beside the ogre).
  const out = [[23, 18], [23, 20], [22, 18], [22, 20], [21, 18], [21, 20], [21, 19]].find(([x, y]) => !has(cells, x, y));
  assert.ok(out, 'there is a way out of the cone');
  const hp = g.player.hp;
  assert.ok(g.move(out[0] - 22, out[1] - 19));
  assert.equal(m.tell, undefined, 'the tell has resolved');
  assert.equal(g.player.hp, hp, 'no damage');
  assert.ok(g.s.log.some((l) => /brings its club down\. You are not there any more\./.test(l.text)));
  assert.ok(g.fx.some((e) => e.t === 'callout' && e.text === 'DODGED') || g.s.loreFound?.sidestep != null);
  assert.equal(g.s.loreFound.sidestep != null, true, 'sidestep is learnt');
});

test('standing in the cone takes the smash; another monster in it is hit and holds a grudge', () => {
  const g = arena('tell-2');
  const m = hunter(g, 'ogre', 25, 19);
  const rat = hunter(g, 'rat', 23, 19);
  rat.hp = rat.maxHp = 200; // so it lives to bear the grudge
  g.player.x = 22;
  // Start it by hand (the rat is in the way of a fair test of the roll).
  assert.ok(g.startTell(m, g.tellDef(m, 'smash')));
  assert.ok(has(m.tell.cells, 23, 19) && has(m.tell.cells, 22, 19));
  m.tell.due = g.s.turn;
  const hp = g.player.hp, rhp = rat.hp;
  assert.equal(g.resolveTell(m), true);
  assert.ok(g.player.hp < hp, 'you are hit');
  assert.ok(rat.hp < rhp, 'the rat is hit');
  assert.equal(rat.foe?.id, m.id, 'the rat holds a grudge against the ogre');
  assert.ok(g.fx.some((e) => e.t === 'callout' && e.tier >= 2), 'a big callout');
  assert.ok(m.tellCd > g.s.turn, 'a cooldown before the next one');
});

test('a big enough hit staggers: the tell is gone and the next turn is lost', () => {
  const g = arena('tell-3');
  const m = hunter(g, 'ogre', 23, 19);
  g.startTell(m, g.tellDef(m, 'smash'));
  assert.ok(m.tell);
  g.damage(m, Math.ceil(m.maxHp * (STAGGER_FRAC - 0.01)) - 1, 'melee', g.player);
  assert.ok(m.tell, 'a small hit does not stagger');
  g.damage(m, Math.ceil(m.maxHp * STAGGER_FRAC), 'melee', g.player);
  assert.equal(m.tell, undefined, 'the tell is cancelled');
  assert.equal(m.status.staggered, 2);
  assert.ok(g.fx.some((e) => e.t === 'callout' && e.text === 'STAGGERED' && e.tier === 2));
  assert.ok(g.s.loreFound.staggered != null);
  const hp = g.player.hp;
  g.wait(); // its next turn is lost
  assert.equal(g.player.hp, hp);
  assert.equal(m.tell, undefined);
  assert.ok(!m.status.staggered || m.status.staggered < 2);
});

test('bosses stagger only on STAGGER_FRAC_BOSS', () => {
  const g = arena('tell-4');
  const w = hunter(g, 'warden', 26, 19);
  w.phase = 1;
  g.startTell(w, g.tellDef(w, 'sweep'));
  g.damage(w, Math.ceil(w.maxHp * (STAGGER_FRAC_BOSS - 0.05)), 'melee', g.player);
  assert.ok(w.tell, 'a little under is not enough');
  g.damage(w, Math.ceil(w.maxHp * STAGGER_FRAC_BOSS), 'melee', g.player);
  assert.equal(w.tell, undefined);
});

test('the Warden only sweeps from phase 2, and winds up for two turns', () => {
  const g = arena('tell-5');
  const w = hunter(g, 'warden', 25, 19);
  const info = { dd: 3, seesPlayer: true, inLos: true };
  assert.equal(g.tellReady(w, g.tellDef(w, 'sweep'), info), false, 'not in the first phase');
  w.phase = 1;
  assert.equal(g.tellReady(w, g.tellDef(w, 'sweep'), info), true);
  const t = g.s.turn;
  g.startTell(w, g.tellDef(w, 'sweep'));
  assert.equal(w.tell.due, t + 2);
  assert.match(g.tellPreview(w), /^In 2 turns: Chain sweep \(5-tile cone, about 18\)\.$/);
});

test('the tooltip line reads like the spec', () => {
  const g = arena('tell-6');
  const m = hunter(g, 'ogre', 23, 19);
  g.startTell(m, g.tellDef(m, 'smash'));
  assert.equal(g.tellPreview(m), 'Next turn: Overhead smash (3-tile cone, about 18).');
});

test('fixes7 mods-4: a mod tell with no range reads as range 1 in its tooltip, as it strikes', () => {
  const r = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, [{ name: 'snip', setup(api) {
    api.editMonster('ogre', { tells: [{ id: 'snip', name: 'Snip', chance: 1, shape: 'cone', dmg: '2d6', kind: 'melee' }] });
  } }]);
  const g = arena('tell-norange', r);
  const m = hunter(g, 'ogre', 23, 19);
  g.startTell(m, g.tellDef(m, 'snip'));
  assert.equal(g.tellPreview(m), 'Next turn: Snip (1-tile cone, about 7).');
  assert.deepEqual(m.tell.cells, g.tellCells(m, { ...g.tellDef(m, 'snip'), range: 1 }, m.tell.x, m.tell.y), 'the cells it marks are range 1\'s');
  const doc = readFileSync(new URL('../MODDING.md', import.meta.url), 'utf8');
  assert.match(doc, /`range`, `minRange`, `maxRange` \| how far it reaches \(`range` default 1\)/);
  // The table's maxRange default is what tellReady reads: `reach` comes before `range`.
  assert.match(doc, /to `maxRange` \(default `reach`, else `range`\)/);
  assert.match(doc, /^\| `reach` \|/m, 'the table lists `reach`');
  const pr = hunter(g, 'priest', g.player.x - 6, g.player.y); // on the far side from the ogre
  const cage = g.tellDef(pr, 'cage');
  assert.ok(cage.reach > cage.range && cage.maxRange === undefined, 'the shipped cage has a reach past its range');
  assert.equal(g.tellReady(pr, cage, { dd: 6, seesPlayer: true }), true, 'the cage starts from 6 tiles off, its reach, not its range');
  assert.equal(g.tellReady(pr, cage, { dd: 7, seesPlayer: true }), false);
});

test('the bone cage walls you in, then gives the floor back', () => {
  const g = arena('tell-7');
  const lv = g.level;
  lv.tiles[idx(lv, 23, 20)] = T.RUBBLE;
  const pr = hunter(g, 'priest', 26, 19);
  const v0 = lv.version || 0;
  g.startTell(pr, g.tellDef(pr, 'cage'));
  assert.ok(has(pr.tell.cells, 21, 18) && has(pr.tell.cells, 22, 19));
  pr.tell.due = g.s.turn;
  g.resolveTell(pr);
  let pillars = 0;
  for (let y = 18; y <= 20; y++) for (let x = 21; x <= 23; x++) if (lv.tiles[idx(lv, x, y)] === T.PILLAR) pillars++;
  assert.equal(pillars, 8, 'eight pillars round you');
  assert.ok(lv.version > v0, 'walkability changed');
  assert.equal(g.walkableAt(23, 19), false);
  for (let i = 0; i < 4; i++) g.wait();
  assert.equal(lv.tiles[idx(lv, 23, 20)], T.RUBBLE, 'the rubble is back');
  assert.equal(lv.tiles[idx(lv, 21, 18)], T.FLOOR);
  assert.equal(g.s.tellCages.length, 0);
});

test('a cage never covers the stairs, and leaving the level takes it down', () => {
  const g = arena('tell-8');
  const lv = g.level;
  lv.tiles[idx(lv, 21, 19)] = T.STAIRS; lv.stairs = { x: 21, y: 19 };
  const pr = hunter(g, 'priest', 26, 19);
  g.startTell(pr, g.tellDef(pr, 'cage'));
  pr.tell.due = g.s.turn;
  g.resolveTell(pr);
  assert.equal(lv.tiles[idx(lv, 21, 19)], T.STAIRS);
  assert.equal(lv.tiles[idx(lv, 23, 19)], T.PILLAR);
  g.tellsLeave();
  assert.equal(lv.tiles[idx(lv, 23, 19)], T.FLOOR);
  assert.equal(pr.tell, undefined);
});

test('the golem stomps the rubble flat and slows what it hits', () => {
  const g = arena('tell-9');
  const lv = g.level;
  const gol = hunter(g, 'golem', 23, 19);
  lv.tiles[idx(lv, 24, 20)] = T.RUBBLE;
  g.startTell(gol, g.tellDef(gol, 'stomp'));
  assert.equal(gol.tell.cells.length, 8);
  gol.tell.due = g.s.turn;
  g.resolveTell(gol);
  assert.equal(lv.tiles[idx(lv, 24, 20)], T.FLOOR);
  assert.ok(g.player.status.slow > 0);
});

test('the drake breathes along a line and freezes the water in it', () => {
  const g = arena('tell-10');
  const lv = g.level;
  const dr = hunter(g, 'drake', 27, 19);
  lv.tiles[idx(lv, 24, 19)] = T.WATER;
  g.startTell(dr, g.tellDef(dr, 'breath'));
  assert.equal(dr.tell.cells.length, 6);
  assert.ok(has(dr.tell.cells, 22, 19) && has(dr.tell.cells, 21, 19));
  dr.tell.due = g.s.turn;
  const hp = g.player.hp;
  g.resolveTell(dr);
  assert.ok(g.player.hp < hp);
  assert.ok(g.fx.some((e) => e.t === 'dmg' && e.kind === 'cold'));
  assert.equal(g.frozen?.length, 1);
  assert.deepEqual(g.frozen[0].cells, [[24, 19]]);
  assert.equal(g.frozen[0].turns, 10);
});

test('the hound lunges: it jumps along the line, then bites', () => {
  const g = arena('tell-11');
  const h = hunter(g, 'hound', 24, 19);
  g.startTell(h, g.tellDef(h, 'lunge'));
  assert.deepEqual(h.tell.cells, [[23, 19], [22, 19]]);
  h.tell.due = g.s.turn;
  const hp = g.player.hp;
  g.resolveTell(h);
  assert.equal(h.x, 23, 'it lands beside you (you are in the end cell)');
  assert.ok(g.player.hp < hp);
  // Out of the way: it sails into the end cell and bites air.
  const g2 = arena('tell-11b');
  const h2 = hunter(g2, 'hound', 24, 19);
  g2.startTell(h2, g2.tellDef(h2, 'lunge'));
  h2.tell.due = g2.s.turn;
  g2.player.y = 17;
  g2.resolveTell(h2);
  assert.deepEqual([h2.x, h2.y], [22, 19]);
});

test('the knight raises its shield: blows land softer, and the first is answered', () => {
  const g = arena('tell-12');
  const k = hunter(g, 'knight', 23, 19);
  g.startTell(k, g.tellDef(k, 'shieldwall'));
  assert.ok(k.guard);
  assert.equal(g.tellPreview(k).startsWith('Shield raised'), true);
  assert.equal(g.activeTells().length, 0, 'a guard is not a blow to dodge');
  let less = 0;
  for (let i = 0; i < 40; i++) if (g.guardMelee(10, g.player, k) < 10) less++;
  assert.ok(less > 20);
  const hp = g.player.hp;
  g.guardCounter(g.player, k);
  assert.ok(g.player.hp < hp, 'countered');
  const hp2 = g.player.hp;
  g.guardCounter(g.player, k);
  assert.equal(g.player.hp, hp2, 'only the first');
  k.tell.due = g.s.turn;
  assert.equal(g.resolveTell(k), false, 'the guard dropping does not cost the knight its turn');
  assert.equal(k.guard, undefined);
});

test('Grisk flings burning tallow down a line', () => {
  const g = arena('tell-13');
  const gr = hunter(g, 'grisk', 25, 19);
  g.startTell(gr, g.tellDef(gr, 'fling'));
  gr.tell.due = g.s.turn;
  g.resolveTell(gr);
  assert.ok(g.player.status.burning > 0);
});

test('tells only start when you are in reach, seen, and the cooldown has passed', () => {
  const g = arena('tell-14');
  const m = hunter(g, 'ogre', 30, 19);
  const t = g.tellDef(m, 'smash');
  assert.equal(g.tellReady(m, t, { dd: 8, seesPlayer: true }), false);
  assert.equal(g.tellReady(m, t, { dd: 2, seesPlayer: false }), false);
  assert.equal(g.tellReady(m, t, { dd: 2, seesPlayer: true }), true);
  m.tellCd = g.s.turn + 2;
  assert.equal(g.tellReady(m, t, { dd: 2, seesPlayer: true }), false);
});

test('a forgotten tell is dropped instead of landing on stale cells much later', () => {
  const g = arena('tell-15');
  const m = hunter(g, 'ogre', 23, 19);
  g.startTell(m, g.tellDef(m, 'smash'));
  m.tell.due = g.s.turn - 5;
  const hp = g.player.hp;
  g.tellAct(false, m, { dd: 1, seesPlayer: true, inLos: true });
  assert.equal(m.tell, undefined);
  assert.equal(g.player.hp, hp);
});

test('a monster put to sleep mid wind-up drops its tell (sim chk-14: a sleeping priest\'s cage stayed marked for ever)', () => {
  const g = arena('tell-16');
  const pr = hunter(g, 'priest', 26, 19);
  g.startTell(pr, g.tellDef(pr, 'cage'));
  assert.equal(g.activeTells().length, 1);
  pr.asleep = true; pr.hunting = false; pr.target = null; // a drowse wand or a lullaby
  assert.equal(g.activeTells().length, 0, 'no blow is coming from a sleeper');
  assert.equal(g.tellCellSet().size, 0);
  g.monsterTurn(pr);
  assert.equal(pr.tell, undefined, 'its turn forgets the wind-up');
  // A seen tell long past its due (its monster never got round to it) is not shown either.
  const m = hunter(g, 'ogre', 20, 19);
  g.startTell(m, g.tellDef(m, 'smash'));
  m.tell.due = g.s.turn - 3;
  assert.equal(g.activeTells().length, 0);
});

test('tells survive a save and load', () => {
  const g = arena('tell-16');
  const m = hunter(g, 'ogre', 23, 19);
  g.startTell(m, g.tellDef(m, 'smash'));
  const g2 = new Game(treg, JSON.parse(JSON.stringify(g.toJSON())));
  const m2 = g2.s.monsters.find((x) => x.id === m.id);
  assert.deepEqual(m2.tell, m.tell);
  assert.equal(g2.tellPreview(m2), g.tellPreview(m));
});

test('callouts are clamped to tiers 1-3 and upper-cased', () => {
  const g = arena('tell-17');
  g.fx.length = 0;
  g.callout(1, 2, 'hello', '#fff', 9);
  assert.deepEqual(g.fx[0], { t: 'callout', x: 1, y: 2, text: 'HELLO', colour: '#fff', tier: 3 });
  g.callout(1, 2, 'Ambush', '#fff', 2);
  assert.ok(g.s.loreFound.ambush != null, 'an AMBUSH callout teaches Ambush');
});

test('with normal odds, ogres still smash now and then in a long fight, deterministically', () => {
  const run = () => {
    const g = arena('tell-18', reg);
    const m = hunter(g, 'ogre', 23, 19);
    m.hp = m.maxHp = 5000;
    let starts = 0;
    for (let i = 0; i < 60; i++) { g.wait(); if (m.tell) starts++; }
    return [starts, g.player.hp];
  };
  const a = run(), b = run();
  assert.deepEqual(a, b);
  assert.ok(a[0] >= 5, `${a[0]} smashes`);
});

// ---------- review fixes ----------
test('a monster you cannot see never starts a tell, even if it has spotted your lantern', () => {
  for (const dial of [0, 1, 2]) {
    const g = arena('tell-dark-' + dial);
    g.level.lit.fill(0);
    g.player.dial = dial; g.player.lanternOn = dial > 0; g.lightDirty(); g.afterMove();
    const m = hunter(g, 'drake', 28, 19);
    for (let i = 0; i < 8; i++) {
      g.wait();
      if (m.tell) assert.ok(g.canSee(m) || m.tell.seen, `dial ${dial}: a tell started out of sight`);
      if (m.tell) assert.equal(g.activeTells().length, 1, 'a tell you are shown is on the map');
    }
  }
  const g = arena('tell-dark-x');
  const m = hunter(g, 'ogre', 24, 19);
  g.vis = new Uint8Array(g.vis.length); // as if it stood just past your light
  assert.equal(g.tellReady(m, g.tellDef(m, 'smash'), { dd: 2, seesPlayer: true }), false);
});

test('a wind-up you saw stays marked when the monster drops out of sight', () => {
  const g = arena('tell-seen');
  const m = hunter(g, 'ogre', 24, 19);
  g.startTell(m, g.tellDef(m, 'smash'));
  assert.equal(m.tell.seen, true);
  g.vis = new Uint8Array(g.vis.length);
  assert.equal(g.activeTells().length, 1);
  assert.ok(g.tellCellSet().has(idx(g.level, 23, 19)));
});

test('a staggered Warden loses its turn: its lash and its own act do not get it', () => {
  for (let k = 0; k < 40; k++) {
    const g = arena('tell-wst-' + k);
    const w = hunter(g, 'warden', 26, 19); // in reach of its chain lash
    w.phase = 2; w.lashing = true; w.hp = w.maxHp = 400;
    w.status.staggered = 2;
    const hp = g.player.hp, mx = w.x, my = w.y, n = g.s.log.length;
    g.wait();
    assert.ok(!g.s.log.slice(n).some((l) => /lash|chain/i.test(l.text)), `seed ${k}: the staggered Warden still lashed`);
    assert.equal(g.player.hp, hp, `seed ${k}: the staggered Warden still hurt you`);
    assert.deepEqual([w.x, w.y], [mx, my]);
  }
});

test('a held wind-up cannot be spent on anything else; the sweep always lands', () => {
  for (let k = 0; k < 40; k++) {
    const g = arena('tell-wsw-' + k);
    const w = hunter(g, 'warden', 26, 19);
    w.phase = 2; w.lashing = true; w.hp = w.maxHp = 4000;
    g.startTell(w, g.tellDef(w, 'sweep'));
    const due = w.tell.due;
    let landed = false;
    for (let i = 0; i < 4 && !landed; i++) {
      g.fx.length = 0;
      g.wait();
      if (g.fx.some((e) => e.t === 'tellHit' && e.id === 'sweep')) landed = true;
      else if (g.s.turn < due) assert.ok(w.tell, `seed ${k}: the wind-up was dropped early`);
    }
    assert.ok(landed, `seed ${k}: the chain sweep never landed`);
  }
});

test('a confused monster holding a wind-up does not wander off its aim', () => {
  const g = arena('tell-conf');
  const m = hunter(g, 'ogre', 24, 19);
  g.startTell(m, g.tellDef(m, 'smash'));
  m.status.confused = 5;
  g.player.x = 22; g.player.y = 16; g.afterMove(); // out of the cone
  g.wait();
  assert.deepEqual([m.x, m.y], [24, 19]);
});

test('the bone cage does not claim to catch you: it says bone closes round you', () => {
  const g = arena('tell-cage-msg');
  const m = hunter(g, 'priest', 26, 19);
  g.startTell(m, g.tellDef(m, 'cage'));
  g.resolveTell(m);
  const last = g.s.log.map((l) => l.text).filter((t) => /bones burst/.test(t)).pop();
  assert.ok(last && !/It catches you/.test(last) && /Bone closes round you/.test(last), last);
});

test('a blow that was never shown and misses you pushes no tellHit fx', () => {
  const g = arena('tell-fx');
  const m = hunter(g, 'ogre', 24, 19);
  g.startTell(m, g.tellDef(m, 'smash'));
  m.tell.seen = false; m.tell.aimed = false;
  g.player.x = 22; g.player.y = 15; g.afterMove();
  g.vis = new Uint8Array(g.vis.length);
  g.fx.length = 0;
  g.resolveTell(m);
  assert.ok(!g.fx.some((e) => e.t === 'tellHit'));
});

test('damage to you stays red; its kind moves to the outline (11d)', () => {
  const mine = dmgFloatColour({ player: true, kind: 'fire', n: 3 });
  assert.equal(mine.fill, DMG_PLAYER);
  assert.equal(mine.edge, DMG_COLOURS.fire);
  assert.equal(mine.burst, DMG_COLOURS.fire);
  const theirs = dmgFloatColour({ player: false, kind: 'fire', n: 3 });
  assert.equal(theirs.fill, DMG_COLOURS.fire);
  assert.equal(theirs.edge, null);
  // Plain hits are as before: red to you, gold for a crit, pale otherwise.
  assert.deepEqual(dmgFloatColour({ player: true, n: 2 }), { fill: DMG_PLAYER, edge: null, burst: '#ff4d4d' });
  assert.equal(dmgFloatColour({ crit: true, n: 9 }).fill, '#ffe066');
  assert.equal(dmgFloatColour({ n: 1 }).fill, '#fff4e0');
  for (const kind of Object.keys(DMG_COLOURS)) assert.equal(dmgFloatColour({ player: true, kind }).fill, DMG_PLAYER, kind);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
