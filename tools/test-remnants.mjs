#!/usr/bin/env node
// Tests for the Remnants (src/remnants.js, src/data/remnants.js,
// src/packs/remnants.js; the bot's rules in tools/sim.mjs).
// Run with: node tools/test-remnants.mjs
import assert from 'node:assert/strict';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx, distanceMap } from '../src/mapgen.js';
import { emptyChronicle } from '../src/chronicle.js';
import { REMNANT, REMNANT_PEOPLES, REMNANT_TEXT } from '../src/data/remnants.js';
import { remnantDepth, remnantPeopleFor } from '../src/remnants.js';
import { DISTRICTS } from '../src/data/districts.js';
import { HINTS } from '../src/data/hints.js';
import { SOUNDS, FX_SOUNDS } from '../src/data/sounds.js';
import { WHATS_NEW_ID, whatsNewLines } from '../src/ui-whatsnew.js';
import { makeRegistry, BEHAVIOUR_FLAGS, playRun, Bot } from './sim.mjs';
import { veteranChronicle } from './chronicle-fixtures.mjs';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { HELP_TABS, tabText } = await import('../src/ui-help.js');

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const D = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));
const PEOPLES = Object.keys(REMNANT_PEOPLES);
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const inHold = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const members = (g) => g.s.monsters.filter((m) => m.hp > 0 && m.remnant);
// Walk a people's district until its hold is placed; the game, or null.
function withHold(people, seed, opts = {}) {
  const d = D[REMNANT_PEOPLES[people].district];
  const g = new Game(reg);
  g.newRun(seed, opts.build || 'wanderer', { chronicle: opts.chronicle || emptyChronicle(), ...(opts.daily ? { daily: true } : {}), ...(opts.memories === false ? { memories: false } : {}) });
  for (let k = d.depths[0]; k <= d.depths[1]; k++) { g.enterLevel(k); if (g.remnantHold()) return g; }
  return null;
}
function holdFor(people, tag = 'rem') {
  for (let k = 0; k < 20; k++) { const g = withHold(people, `${tag}-${people}-${k}`); if (g) return g; }
  throw new Error(`no hold for ${people}`);
}
// Stand the player on a free floor cell of the hold beside member m, with nothing else about.
function besides(g, m) {
  const r = g.remnantHold(), p = g.player;
  g.s.monsters = g.s.monsters.filter((o) => o.remnant);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = m.x + dx, y = m.y + dy;
    if ((dx || dy) && inHold(r, x, y) && g.isFree(x, y)) { p.x = x; p.y = y; g.afterMove(); return [m.x - x, m.y - y]; }
  }
  throw new Error('no room beside the member');
}

// ---------- the data ----------
test('three peoples, one to a district, in the districts the design names; their monsters and the bomb are registered', () => {
  assert.deepEqual(PEOPLES.map((p) => REMNANT_PEOPLES[p].district), ['chandlers', 'bellwater', 'nave']);
  assert.equal(remnantPeopleFor('chandlers'), 'tallow');
  assert.equal(remnantPeopleFor(D.bellwater), 'punt');
  assert.equal(remnantPeopleFor('nave'), 'choir');
  assert.equal(remnantPeopleFor('cellarways'), null);
  for (const p of PEOPLES) {
    const def = REMNANT_PEOPLES[p], md = reg.monster[def.monster];
    assert.ok(md && md.remnant && md.freq === 0 && md.depth[0] === 99 && md.noLoot && !md.townsfolk, p);
    assert.ok(def.greet.length && def.found && def.offers.length >= 3, p);
    assert.ok(def.offers.some((o) => o.do === 'rest'), `${p} offers a safe rest`);
    for (const o of def.offers) {
      assert.ok(o.price > 0 && o.stock >= 1 && o.name && o.desc, `${p}.${o.id}`);
      if (o.do === 'item') assert.ok(reg.item[o.item], `${p}.${o.id}: ${o.item}`);
    }
  }
  const bomb = reg.item.tallowbomb;
  assert.ok(bomb && bomb.freq === 0 && bomb.noShelf && typeof bomb.thrown === 'function');
  // Their depths: by seed, inside the district.
  for (const p of PEOPLES) {
    const d = D[REMNANT_PEOPLES[p].district];
    for (let k = 0; k < 30; k++) { const at = remnantDepth(`dep-${k}`, d); assert.ok(at >= d.depths[0] && at <= d.depths[1]); }
  }
});

// ---------- placing ----------
test('many seeds: one hold a people, one door, nothing cut off, the way down no shorter, members inside and clear of the door', () => {
  const placed = Object.fromEntries(PEOPLES.map((p) => [p, 0]));
  const N = 36;
  for (let k = 0; k < N; k++) {
    const seed = `rem-place-${k}`;
    const g = new Game(reg).newRun(seed, 'wanderer');
    const base = new Game(reg); base.noRemnants = true; base.newRun(seed, 'wanderer');
    for (let d = 1; d <= 12; d++) {
      g.enterLevel(d); base.enterLevel(d);
      const r = g.remnantHold();
      if (!r) continue;
      assert.equal(base.remnantHold(), null);
      const lv = g.level, bl = base.level, district = g.districtFor(d);
      assert.equal(r.people, remnantPeopleFor(district), `${seed} d${d}`);
      assert.equal(g.s.remnants[r.people], d);
      assert.ok(d >= remnantDepth(seed, district));
      placed[r.people]++;
      // One way in: a single walkable cell round the floor.
      let ways = 0;
      for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
        if (inHold(r, x, y)) continue;
        if (TILE[lv.tiles[idx(lv, x, y)]]?.walk) ways++;
      }
      assert.equal(ways, 1, `${seed} d${d}: one way in (${r.way})`);
      assert.ok([T.DOOR, T.OPEN].includes(lv.tiles[idx(lv, r.door.x, r.door.y)]));
      const now = distanceMap(lv, lv.start.x, lv.start.y), was = distanceMap(bl, bl.start.x, bl.start.y);
      if (lv.stairs) assert.equal(now[idx(lv, lv.stairs.x, lv.stairs.y)], was[idx(bl, bl.stairs.x, bl.stairs.y)], `${seed} d${d}: the stairs no closer`);
      for (let i = 0; i < now.length; i++) if (was[i] >= 0 && TILE[lv.tiles[i]]?.walk) assert.ok(now[i] >= 0, `${seed} d${d}: cut off at ${i}`);
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (TILE[lv.tiles[idx(lv, x, y)]]?.walk) assert.ok(now[idx(lv, x, y)] >= 0);
      // Its people: 2-3, at peace, inside, never in the doorway, the rest of the floor one piece.
      const ms = members(g);
      assert.ok(ms.length >= 1 && ms.length <= REMNANT.members[1], `${ms.length} members`);
      for (const m of ms) {
        assert.equal(m.type, REMNANT_PEOPLES[r.people].monster);
        assert.ok(m.peaceful && !m.hunting && !m.asleep && m.remnant === r.people);
        assert.ok(inHold(r, m.x, m.y) && cheb(m.x, m.y, r.inner[0], r.inner[1]) > 1);
      }
      const free = [];
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (TILE[lv.tiles[idx(lv, x, y)]]?.walk && !g.monsterAt(x, y)) free.push(idx(lv, x, y));
      const seen = new Set([idx(lv, r.inner[0], r.inner[1])]), q = [r.inner];
      while (q.length) { const [x, y] = q.pop(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = idx(lv, x + dx, y + dy); if (!seen.has(j) && free.includes(j)) { seen.add(j); q.push([x + dx, y + dy]); } } }
      assert.equal(seen.size, free.length, `${seed} d${d}: the free floor is one piece`);
      // Never inside the district's vault, never on the stairs.
      assert.equal((lv.specials || []).filter((s) => s.id === 'remnant_hold').length, 1);
    }
    for (const p of PEOPLES) { const v = g.s.remnants?.[p]; assert.ok(v === 'none' || typeof v === 'number', `${seed}: ${p} ${v}`); }
  }
  for (const p of PEOPLES) assert.ok(placed[p] >= N * 0.9, `${p}: ${placed[p]} of ${N}`);
  console.log(`     placed: ${PEOPLES.map((p) => `${p} ${placed[p]}/${N}`).join(', ')}`);
});

test('placing is on its own stream: the run’s rng, and every level above the hold, are the same with or without it', () => {
  for (const seed of ['rem-same-1', 'rem-same-2', 'rem-same-3']) {
    const g = new Game(reg).newRun(seed, 'wanderer');
    const b = new Game(reg); b.noRemnants = true; b.newRun(seed, 'wanderer');
    const at = remnantDepth(seed, 'chandlers');
    for (let d = 1; d <= at; d++) {
      g.enterLevel(d); b.enterLevel(d);
      assert.equal(g.rng.s, b.rng.s, `${seed} d${d}: the run’s rng`);
      if (d < at) {
        assert.deepEqual([...g.level.tiles], [...b.level.tiles], `${seed} d${d}`);
        assert.deepEqual(JSON.stringify(g.s.monsters), JSON.stringify(b.s.monsters));
      }
    }
    assert.equal(b.s.remnants, undefined, 'noRemnants: none placed, none recorded');
    // The same seed twice: the same hold and the same people in it.
    const g2 = new Game(reg).newRun(seed, 'wanderer');
    for (let d = 1; d <= at; d++) g2.enterLevel(d);
    assert.deepEqual(JSON.stringify(g2.remnantHold()), JSON.stringify(g.remnantHold()));
    assert.deepEqual(JSON.stringify(members(g2)), JSON.stringify(members(g)));
  }
});

test('not tied to the Chronicle: a veteran, today’s descent and memories off all meet them', () => {
  const vet = veteranChronicle(reg);
  for (const p of PEOPLES) {
    for (const opts of [{ chronicle: vet }, { daily: true }, { memories: false }]) {
      let g = null;
      for (let k = 0; k < 4 && !g; k++) g = withHold(p, `rem-vet-${p}-${k}`, opts);
      assert.ok(g, `${p} ${JSON.stringify(Object.keys(opts))}`);
      assert.equal(g.remnantHold().people, p);
    }
  }
  // A veteran's hold goes on the same depth as a new player's (seed alone picks it).
  for (let k = 0; k < 5; k++) assert.equal(remnantDepth(`rem-v-${k}`, 'nave'), remnantDepth(`rem-v-${k}`, D.nave));
  // And in the same spot, with the same people: the hold is placed before a
  // district vault (the Chronicle's) is dug, so the vault keeps clear of it, not
  // the other way round.
  let vaults = 0;
  for (const p of PEOPLES) for (let k = 0; k < 8; k++) {
    const seed = `rem-same-vet-${p}-${k}`;
    const a = withHold(p, seed), b = withHold(p, seed, { chronicle: vet });
    assert.equal(!!a, !!b, seed);
    if (!a) continue;
    assert.equal(a.s.depth, b.s.depth, `${seed}: the depth`);
    assert.equal(JSON.stringify(b.remnantHold()), JSON.stringify(a.remnantHold()), `${seed}: the hold`);
    assert.equal(JSON.stringify(members(b).map((m) => [m.type, m.x, m.y])), JSON.stringify(members(a).map((m) => [m.type, m.x, m.y])), `${seed}: its people`);
    if (b.secretVault()) vaults++;
  }
  console.log(`     the same hold for a new player and a veteran on ${PEOPLES.length * 8} seeds (${vaults} with a vault on the hold's level)`);
});

test('when no room fits, the next depth of the district tries; past its last depth, none', () => {
  const seed = 'rem-next';
  const g = new Game(reg).newRun(seed, 'wanderer');
  const at = remnantDepth(seed, 'bellwater');
  for (let d = 1; d < at; d++) g.enterLevel(d);
  const dig = g.digRemnantHold;
  g.digRemnantHold = () => null; // nothing fits on this depth
  g.enterLevel(at);
  g.digRemnantHold = dig;
  if (at < 8) {
    assert.equal(g.s.remnants?.punt, undefined, 'still open');
    g.enterLevel(at + 1);
    assert.equal(g.s.remnants.punt, at + 1);
  } else assert.equal(g.s.remnants.punt, 'none');
  // Revisiting does not place again.
  const n = members(g).length;
  g.enterLevel(at); g.enterLevel(Math.min(8, at + 1));
  assert.equal(members(g).length, n);
});

// ---------- at peace ----------
test('a member at peace: its turn never touches the run’s rng; it stays in its hold, out of the doorway', () => {
  const g = holdFor('tallow');
  const r = g.remnantHold(), m = members(g)[0], p = g.player;
  g.s.monsters = g.s.monsters.filter((o) => o.remnant);
  p.x = g.level.start.x; p.y = g.level.start.y; g.afterMove();
  const rs = g.rng.s;
  for (let k = 0; k < 300; k++) { g.s.turn++; for (const o of members(g)) g.monsterTurn(o); }
  assert.equal(g.rng.s, rs, 'never this.rng');
  for (const o of members(g)) assert.ok(inHold(r, o.x, o.y) && cheb(o.x, o.y, r.inner[0], r.inner[1]) > 1);
  // Moved out (a wand of exchange): it walks home.
  const out = [r.door.x, r.door.y];
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const x = r.door.x + dx, y = r.door.y + dy;
    if (!inHold(r, x, y) && g.isFree(x, y) && !(r.neck || []).some(([a, b]) => a === x && b === y)) { out[0] = x; out[1] = y; break; }
  }
  m.x = out[0]; m.y = out[1];
  for (let k = 0; k < 40 && !inHold(r, m.x, m.y); k++) { g.s.turn++; g.monsterTurn(m); }
  assert.ok(inHold(r, m.x, m.y), 'walked home');
  assert.equal(g.rng.s, rs);
  // Not a threat: auto-explore and resting carry on beside them.
  besides(g, m);
  assert.equal(g.threats().length, 0);
  assert.equal(g.dangers().length, 0);
  assert.ok(g.harmless(m));
  const info = g.describeMonster(m);
  assert.ok(info.traits.includes('peaceful') && /talks at Wick/.test(info.state));
});

// ---------- round ten: the corner seal ----------
// seal-0: the Tallow-Widows' hold at depth 5, (13,20) 4x5; its corner (16,20) sealed
// at turn 184 on the base, as members idled into the cells round a resting player.
const hemmed = (g) => { const p = g.player; return [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]].every(([dx, dy]) => !g.walkableAt(p.x + dx, p.y + dy) || !!g.monsterAt(p.x + dx, p.y + dy)); };
function sealCorner(rest = 300) {
  const g = new Game(reg).newRun('seal-0', 'wanderer'); g.enterLevel(5);
  const p = g.player, hold = g.remnantHold();
  assert.ok(hold && hold.people === 'tallow' && hold.x === 13 && hold.y === 20, 'the fixture hold');
  g.s.monsters = g.s.monsters.filter((m) => m.peaceful); g.s.wanderers = 1e9;
  p.x = 16; p.y = 20; p.hp = p.maxHp - 30; g.level.seen.fill(1); g.afterMove();
  let at = null;
  for (let t = 0; t < rest; t++) {
    const r = g.restStep(); if (r !== null) { g.endRest(); g.wait(); }
    if (p.hp > p.maxHp - 5) p.hp = p.maxHp - 30;
    if (at == null && hemmed(g)) at = g.s.turn;
  }
  g.endRest();
  return { g, p, hold, at };
}

test('round ten: resting 300 turns in a hold’s corner, the people never hem you in', () => {
  const { g, at } = sealCorner(300);
  assert.equal(at, null, `hemmed in at turn ${at}`);
  assert.equal(hemmed(g), false);
});

test('round ten: hemmed in by three of them, one steps back at once (not beside you, not onto the doorway cell), says so once, and the hint fires', () => {
  const g = new Game(reg).newRun('seal-0', 'wanderer'); g.enterLevel(5);
  const p = g.player, hold = g.remnantHold();
  g.s.monsters = g.s.monsters.filter((m) => m.peaceful); g.s.wanderers = 1e9;
  p.x = 16; p.y = 20; g.level.seen.fill(1);
  const cells = [[16, 21], [15, 21], [15, 20]];
  assert.equal(members(g).length, 3);
  members(g).forEach((m, i) => { m.x = cells[i][0]; m.y = cells[i][1]; });
  g.afterMove();
  assert.ok(hemmed(g), 'hemmed in to start');
  const before = members(g).map((m) => [m.x, m.y]), fx0 = g.fx.length, log0 = g.s.log.length;
  g.wait();
  assert.equal(hemmed(g), false, 'free after one turn');
  const moved = members(g).filter((m, i) => m.x !== before[i][0] || m.y !== before[i][1]);
  assert.equal(moved.length, 1, 'one of them makes room');
  const [m] = moved;
  assert.ok(cheb(m.x, m.y, p.x, p.y) > 1, 'not beside you');
  assert.ok(!(m.x === hold.inner[0] && m.y === hold.inner[1]), 'not onto the doorway cell');
  assert.ok(inHold(hold, m.x, m.y));
  const name = g.mdef(m).name;
  const lines = g.s.log.slice(log0).filter((e) => e.text === REMNANT_TEXT.makeRoom(name));
  assert.equal(lines.length, 1, 'one line');
  assert.equal(lines[0].cls, 'dim');
  const fx = g.fx.slice(fx0).filter((e) => e.t === 'move' && e.room === true);
  assert.equal(fx.length, 1);
  const hint = HINTS.find((x) => x.id === 'remnant-room');
  assert.ok(hint && hint.when(g, fx[0]) === true && hint.when(g, { t: 'move', id: m.id }) === false && hint.when(g, { t: 'tick' }) === false);
  assert.ok(hint.text.length < 160 && /Remnants/.test(hint.text));
  // Not hemmed any more: the others stay beside you to talk.
  g.wait();
  assert.equal(members(g).filter((o) => cheb(o.x, o.y, p.x, p.y) <= 1).length, 2);
});

test('round ten: 500 turns standing in a hold, no member’s own idle step ends beside you', () => {
  for (const people of PEOPLES) {
    const g = holdFor(people, 'rem-crowd'), hold = g.remnantHold(), p = g.player;
    g.s.monsters = g.s.monsters.filter((o) => o.remnant); g.s.wanderers = 1e9;
    // A free cell in the middle of the hold.
    let spot = null;
    for (let y = hold.y + 1; y < hold.y + hold.h - 1 && !spot; y++) for (let x = hold.x + 1; x < hold.x + hold.w - 1 && !spot; x++) if (g.isFree(x, y)) spot = [x, y];
    assert.ok(spot, people);
    p.x = spot[0]; p.y = spot[1]; p.hp = p.maxHp; g.afterMove();
    let steps = 0;
    for (let t = 0; t < 500; t++) {
      const was = members(g).map((m) => ({ m, x: m.x, y: m.y, home: inHold(hold, m.x, m.y) }));
      g.wait();
      for (const w of was) {
        if (!w.home || (w.m.x === w.x && w.m.y === w.y)) continue; // remnantWalkHome moves are left out
        steps++;
        assert.ok(cheb(w.m.x, w.m.y, p.x, p.y) > 1, `${people}: turn ${g.s.turn}, ${w.m.id} stepped in beside you`);
      }
    }
    assert.ok(steps > 20, `${people}: ${steps} idle steps`);
  }
});

test('round ten: dry lantern, no flask, in the corner after resting: a step out succeeds (no soft-lock)', () => {
  const { g, p } = sealCorner(300);
  p.oil = 0; p.inv = p.inv.filter((it) => it.type !== 'oil'); g.afterMove();
  const free = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]].find(([dx, dy]) => g.walkableAt(p.x + dx, p.y + dy) && !g.monsterAt(p.x + dx, p.y + dy));
  assert.ok(free, 'a free cell round you');
  const [x0, y0] = [p.x, p.y];
  g.move(free[0], free[1]);
  assert.ok(p.x !== x0 || p.y !== y0, 'stepped out');
  assert.equal(g.s.pendingChoice, null);
});

test('immune while at peace: blasts, fire, poison, statuses, first light; throws, zaps, shots and the hook are held back', () => {
  const g = holdFor('punt');
  const m = members(g)[0], p = g.player, hp = m.hp;
  besides(g, m);
  g.damage(m, 50, 'fire', p);
  assert.equal(m.hp, hp);
  assert.equal(g.addStatus(m, 'burning', 5), false);
  assert.equal(g.addStatus(m, 'poison', 5), false);
  assert.deepEqual(m.status, {});
  let hit = 0;
  g.splash(m.x, m.y, 2, (o) => { if (o === m) hit++; });
  assert.equal(hit, 0, 'a splash steps round them');
  g.tallowBomb(m.x, m.y);
  assert.equal(m.hp, hp);
  assert.ok(!m.status.burning);
  if (g.firstLightTargets) assert.ok(!g.firstLightTargets(m.x, m.y).includes(m), 'first light spares them');
  // Aimed things are held back, with a word, and no turn.
  const turn = g.s.turn;
  const flask = g.makeItem('oil'); p.inv.push(flask);
  assert.equal(g.throwItem(flask.id, m.x, m.y), false);
  assert.ok(g.s.log.some((l) => l.text.includes('has done nothing to deserve that')));
  const wand = g.makeItem('w_fire', { charges: 3 }); p.inv.push(wand);
  assert.equal(g.zapWand(wand.id, m.x, m.y), false);
  assert.equal(wand.charges, 3);
  assert.ok(g.spareFolk(m, 'You lower the sling.'), 'an arrow or stone is held back (archery uses spareFolk)');
  assert.equal(g.s.turn, turn);
  assert.equal(m.hp, hp);
  assert.ok(m.peaceful);
});

// ---------- bumping ----------
test('bumping at Open: no turn, no harm, a warning; a second bump attacks and the whole people turns; the trade is gone', () => {
  const g = holdFor('tallow', 'rem-bump');
  const m = members(g)[0], p = g.player, r = g.remnantHold();
  const [dx, dy] = besides(g, m);
  g.setDial(2, true);
  const turn = g.s.turn, hp = m.hp;
  assert.equal(g.move(dx, dy), false);
  assert.equal(g.s.turn, turn);
  assert.equal(m.hp, hp);
  assert.equal(g.s.parleyWarn, m.id);
  assert.equal(g.interrupt, 'parley');
  assert.ok(g.s.log.some((l) => l.text === REMNANT_TEXT.bright(g.mdef(m).name)));
  assert.equal(g.s.pendingChoice, null, 'no parley at Open');
  // Any turn spent between the two bumps resets the warning.
  g.wait();
  assert.equal(g.s.parleyWarn, null);
  // Talking in between (Wick, a parley, walked away from) ends the warning too:
  // back at Open, a bump warns afresh.
  assert.equal(g.move(dx, dy), false, 'warned again');
  assert.equal(g.s.parleyWarn, m.id);
  g.setDial(1, true);
  assert.equal(g.move(dx, dy), false);
  assert.equal(g.s.pendingChoice?.kind, 'parley');
  assert.equal(g.s.parleyWarn, null, 'a parley ends the warning');
  g.declineChoice();
  g.setDial(2, true);
  assert.equal(g.move(dx, dy), false, 'warned afresh, not attacked');
  assert.ok(m.peaceful && m.hp === hp && g.s.turn === turn + 1, 'only the wait above took a turn');
  assert.equal(g.s.parleyWarn, m.id);
  assert.ok(g.move(dx, dy), 'the second bump attacks');
  for (const o of members(g)) assert.ok(!o.peaceful && o.hunting, 'every one of them turns');
  assert.equal(r.angry, true);
  assert.equal(g.s.stats.remnantsAngered, 1);
  // Now ordinary monsters: a bump at Wick attacks, no parley.
  g.setDial(1, true);
  if (m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= 1) { assert.ok(g.move(m.x - p.x, m.y - p.y)); assert.notEqual(g.s.pendingChoice?.kind, 'parley'); }
  assert.ok(g.threats().length >= 1);
});

test('bumping at Wick or darker opens a parley (no turn); Parley is learnt once', () => {
  const g = holdFor('choir', 'rem-talk');
  const m = members(g)[0], p = g.player;
  const [dx, dy] = besides(g, m);
  g.setDial(1, true);
  const turn = g.s.turn;
  assert.equal(g.loreKnown('parley'), false);
  assert.equal(g.move(dx, dy), false);
  assert.equal(g.s.turn, turn);
  const c = g.s.pendingChoice;
  assert.equal(c.kind, 'parley');
  assert.equal(c.people, 'choir');
  assert.equal(c.member, m.id);
  assert.match(c.text, /You have \d+ oil\./);
  assert.ok(c.options.every((o) => / \(\d+ oil\)$/.test(o.name) && /left\.$/.test(o.desc)), JSON.stringify(c.options));
  assert.equal(g.loreKnown('parley'), true);
  assert.equal(g.s.loreFound.parley, turn);
  assert.ok(g.fx.some((f) => f.t === 'parley'));
  // Walk away and talk again: no second find.
  g.declineChoice();
  assert.equal(g.s.pendingChoice, null);
  assert.ok(g.s.log.some((l) => l.text === REMNANT_TEXT.leave));
  assert.equal(g.discover('parley'), false);
  // Shuttered talks too; the lantern set down too.
  g.setDial(0, true);
  assert.equal(g.move(dx, dy), false);
  assert.equal(g.s.pendingChoice?.kind, 'parley');
  g.declineChoice();
  assert.equal(m.hp, m.maxHp);
  assert.ok(m.peaceful);
  void p;
});

// ---------- trading ----------
function openParley(g, m) {
  const [dx, dy] = besides(g, m);
  g.setDial(1, true);
  g.move(dx, dy);
  assert.equal(g.s.pendingChoice?.kind, 'parley');
}
const optIndex = (g, id) => g.s.pendingChoice.options.findIndex((o) => o.id === id);

test('trading: oil is taken and stock falls; too dear, or none left, is refused with nothing changed', () => {
  const g = holdFor('tallow', 'rem-trade');
  const m = members(g)[0], p = g.player, r = g.remnantHold();
  openParley(g, m);
  p.oil = 1000;
  const i = optIndex(g, 'bomb'), price = REMNANT_PEOPLES.tallow.offers.find((o) => o.id === 'bomb').price;
  const turn = g.s.turn;
  assert.ok(g.choose(i));
  assert.equal(g.s.turn, turn, 'a free action');
  assert.equal(p.oil, 1000 - price);
  assert.equal(r.sold.bomb, 1);
  assert.equal(p.inv.find((it) => it.type === 'tallowbomb').qty, 1);
  assert.equal(g.s.pendingChoice?.kind, 'parley', 'still open');
  assert.match(g.s.pendingChoice.options[i].desc, /One left\./);
  assert.match(g.s.pendingChoice.text, new RegExp(`You have ${p.oil} oil`));
  assert.ok(g.fx.some((f) => f.t === 'trade'));
  // What the trade said is on the table too (the log sits behind the modal).
  assert.match(g.s.pendingChoice.note, /You pour 150 oil into their lamp/);
  assert.match(g.s.pendingChoice.note, /They give you/);
  // A full log (it keeps 300 lines) still gives the note.
  for (let k = 0; g.s.log.length < 300; k++) g.s.log.push({ text: `filler ${k}`, cls: '', turn: g.s.turn, n: 1 });
  assert.ok(g.choose(i));
  assert.match(g.s.pendingChoice.note, /^You pour 150 oil into their lamp: tallow bomb\. They give you /);
  assert.equal(p.inv.find((it) => it.type === 'tallowbomb').qty, 2);
  // None left: refused, and the table says why.
  const oil = p.oil;
  assert.equal(g.choose(i), false);
  assert.equal(p.oil, oil);
  assert.ok(g.s.log.some((l) => l.text === REMNANT_TEXT.soldOut));
  assert.equal(g.s.pendingChoice.note, REMNANT_TEXT.soldOut);
  // Too dear.
  p.oil = 10;
  const j = optIndex(g, 'rumour');
  assert.equal(g.choose(j), false);
  assert.equal(p.oil, 10);
  assert.equal(r.sold.rumour, undefined);
  assert.equal(g.s.pendingChoice.note, REMNANT_TEXT.poor(40, 10));
  // Turned bright with the parley open: they stop talking.
  p.oil = 500;
  g.setDial(2, true);
  assert.equal(g.choose(j), false);
  assert.equal(g.s.pendingChoice, null);
  assert.equal(p.oil, 500);
});

test('every kind of help does what it says (item, rest, heal, rumour, ferry, chart, devotion, warden)', () => {
  // Tallow: the bomb thrown lays grease and sets it burning; a rest; a rumour.
  {
    const g = holdFor('tallow', 'rem-kinds');
    const m = members(g)[0], p = g.player, lv = g.level;
    openParley(g, m);
    p.oil = 2000;
    g.choose(optIndex(g, 'bomb'));
    // A rumour: the stairs down go on your map.
    lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)] = 0;
    assert.ok(g.choose(optIndex(g, 'rumour')));
    assert.ok(lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)], 'on your map (mapped, or in view)');
    // Gossip with nothing new to tell (all of it on your map already) is refused, no oil taken.
    const gossip = REMNANT_PEOPLES.tallow.offers.find((o) => o.id === 'rumour');
    assert.equal(g.parleyRefusal(gossip), REMNANT_TEXT.noNeed);
    lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)] = 0;
    assert.equal(g.parleyRefusal(gossip), null);
    lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)] = 1;
    // A rest: refused at full health (no oil taken), then one turn and you are whole.
    const oil = p.oil;
    assert.equal(g.choose(optIndex(g, 'rest')), false);
    assert.equal(p.oil, oil);
    p.hp = 3; p.status.poison = 9;
    const turn = g.s.turn;
    assert.ok(g.choose(optIndex(g, 'rest')));
    assert.equal(g.s.turn, turn + 1, 'one turn');
    assert.equal(p.hp, p.maxHp);
    assert.ok(!p.status.poison);
    assert.equal(g.s.pendingChoice?.kind, 'parley', 'the table again after the rest');
    g.declineChoice();
    // The bomb: away from them, at open floor.
    const bomb = p.inv.find((it) => it.type === 'tallowbomb');
    p.x = lv.start.x; p.y = lv.start.y; g.afterMove();
    let tx = null, ty = null;
    for (let d = 3; d <= 4 && tx == null; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
      const x = p.x + dx, y = p.y + dy;
      if (tx == null && g.isFree(x, y) && lv.tiles[idx(lv, x, y)] === T.FLOOR && g.throwPath(x, y).slice(-1)[0]?.[0] === x && g.throwPath(x, y).slice(-1)[0]?.[1] === y) { tx = x; ty = y; }
    }
    if (tx != null) {
      assert.ok(g.throwItem(bomb.id, tx, ty));
      assert.equal(g.surfaceAt(tx, ty), 'fire', 'the grease burns');
      assert.ok(!p.inv.some((it) => it === bomb && it.qty > 1));
    }
  }
  // Punt-folk: stew, the chart, the ride.
  {
    const g = holdFor('punt', 'rem-kinds');
    const m = members(g)[0], p = g.player, lv = g.level;
    openParley(g, m);
    p.oil = 2000;
    assert.equal(g.choose(optIndex(g, 'stew')), false, 'not hungry at full health');
    p.hp = 4; p.status.poison = 5;
    // Not mid-fight: with a foe in sight, no stew and no ride (both are free actions).
    const foe = g.spawn('goblin', lv.start.x, lv.start.y);
    foe.asleep = false; foe.hunting = true;
    const sees = () => g.dangers().length > 0;
    const spot = [[p.x + 2, p.y], [p.x - 2, p.y], [p.x, p.y + 2], [p.x, p.y - 2], [p.x + 2, p.y + 2], [p.x - 2, p.y - 2]].find(([x, y]) => g.isFree(x, y));
    if (spot) { foe.x = spot[0]; foe.y = spot[1]; g.afterMove(); }
    if (sees()) {
      const [oil0, hp0, at] = [p.oil, p.hp, [p.x, p.y]];
      assert.equal(g.choose(optIndex(g, 'stew')), false);
      assert.equal(g.s.pendingChoice.note, REMNANT_TEXT.dangerTrade);
      assert.equal(g.choose(optIndex(g, 'ride')), false);
      assert.deepEqual([p.oil, p.hp, p.x, p.y], [oil0, hp0, ...at]);
    } else console.log('     (no spot in sight for the foe: the mid-fight refusal not checked here)');
    g.s.monsters = g.s.monsters.filter((o) => o !== foe); g.afterMove();
    assert.ok(g.choose(optIndex(g, 'stew')));
    assert.equal(p.hp, Math.min(p.maxHp, 4 + Math.ceil(p.maxHp / 2)));
    assert.ok(!p.status.poison);
    const canal = lv.tiles.findIndex((t) => t === T.CANAL || t === T.BRIDGE || t === T.QUAY);
    if (canal >= 0) {
      lv.seen[canal] = 0;
      assert.ok(g.choose(optIndex(g, 'chart')));
      assert.ok(lv.seen[canal]);
    }
    assert.ok(g.choose(optIndex(g, 'ride')));
    assert.ok(cheb(p.x, p.y, lv.stairs.x, lv.stairs.y) <= 2, 'set down by the stairs');
    assert.equal(g.s.pendingChoice, null, 'and the parley is over');
    assert.equal(g.remnantHold().sold.ride, 1);
  }
  // The Dimmed Choir: a scroll, a potion (both named), a tithe, the Warden.
  {
    const g = holdFor('choir', 'rem-kinds');
    const m = members(g)[0], p = g.player;
    openParley(g, m);
    p.oil = 2000;
    assert.ok(g.choose(optIndex(g, 'hymn')));
    assert.ok(p.inv.some((it) => it.type === 's_lullaby') && g.s.known.s_lullaby);
    assert.ok(g.choose(optIndex(g, 'unseen')));
    assert.ok(p.inv.some((it) => it.type === 'p_unseen') && g.s.known.p_unseen);
    const dev = g.devotion();
    assert.ok(g.choose(optIndex(g, 'tithe')));
    assert.ok(g.devotion() >= dev + 2);
    assert.ok(g.choose(optIndex(g, 'warden')));
    assert.ok(g.s.log.some((l) => /The Warden stands at \d+ tonight/.test(l.text)));
    // With the Chapel off, no tithe on the table.
    const h = holdFor('choir', 'rem-kinds'); h.noChapel = true;
    openParley(h, members(h)[0]);
    assert.equal(optIndex(h, 'tithe'), -1);
  }
});

// ---------- saving ----------
test('a save keeps the hold, its people, the stock and an open parley (SAVE_VERSION 15)', () => {
  assert.equal(SAVE_VERSION, 15);
  const g = holdFor('punt', 'rem-save');
  const m = members(g)[0], p = g.player;
  openParley(g, m);
  p.oil = 900; p.hp = 5;
  g.choose(optIndex(g, 'stew'));
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(JSON.parse(JSON.stringify(g2.remnantHold())), JSON.parse(JSON.stringify(g.remnantHold())));
  assert.deepEqual(g2.s.remnants, g.s.remnants);
  assert.equal(g2.level.remnantPlaced, true);
  assert.equal(g2.s.pendingChoice.kind, 'parley');
  assert.ok(members(g2).every((o) => o.peaceful && o.remnant === 'punt'));
  const oil = g2.player.oil;
  assert.ok(g2.choose(optIndex(g2, 'stew')));
  assert.equal(g2.player.oil, oil - 100);
  assert.equal(g2.choose(optIndex(g2, 'stew')), false, 'stock kept: two bowls in all');
  // Left and come back: the same hold, nothing placed again.
  g2.declineChoice();
  const d = g2.s.depth;
  g2.enterLevel(d + 1 <= 8 ? d + 1 : d - 1);
  g2.enterLevel(d);
  assert.equal(g2.level.specials.filter((r) => r.id === 'remnant_hold').length, 1);
  assert.equal(members(g2).length, members(g).length);
});

// ---------- the bot ----------
test('the bot: declines a parley, waits after a warning, and never turns them; --no-remnants is a world flag for the A/B', () => {
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-remnants'));
  const g = holdFor('tallow', 'rem-bot');
  const m = members(g)[0];
  openParley(g, m);
  const bot = new Bot(g, {});
  bot.step();
  assert.equal(g.s.pendingChoice, null);
  assert.equal(bot.notes.parley, 1);
  // A warning at Open: the bot spends a turn, so its next bump only warns again.
  const [dx, dy] = besides(g, m);
  g.setDial(2, true);
  g.move(dx, dy);
  const turn = g.s.turn;
  bot.step();
  assert.equal(g.s.turn, turn + 1);
  assert.equal(g.s.parleyWarn, null);
  assert.equal(bot.notes.remnantBlock, 1);
  assert.ok(m.peaceful);
  // The bot's own paths go round them.
  const path = bot.pathIgnoringMonsters((x, y) => x === m.x && y === m.y);
  assert.equal(path, null, 'a member at peace is a wall to the bot');
  // Whole runs, played to the end: nobody turned, nobody bumped, nobody stuck
  // (a turn limit counts as stuck).
  let angered = 0, holds = 0, bumped = 0;
  for (let k = 0; k < 24; k++) {
    let seen = null;
    const r = playRun(reg, `rem-bot-${k}`, { onGame: (x) => { seen = x; } });
    angered += seen.s.stats.remnantsAngered || 0;
    bumped += r.notes.remnantBlock || 0;
    holds += Object.values(seen.s.remnants || {}).filter((v) => typeof v === 'number').length;
    assert.ok(!r.stuck, `${r.seed}: ${JSON.stringify(r.stuck)}`);
    assert.ok(!r.error, r.error?.stack);
  }
  assert.equal(angered, 0);
  assert.equal(bumped, 0, 'the bot never bumps one (it routes round them)');
  assert.ok(holds >= 24, `the runs met holds (${holds})`);
  console.log(`     24 runs played out, ${holds} holds met`);
  let off = null;
  playRun(reg, 'rem-bot-off', { noRemnants: true, maxTurns: 300, onGame: (x) => { off = x; } });
  assert.equal(off.noRemnants, true);
  assert.equal(off.s.remnants, undefined);
});

// ---------- teaching ----------
test('teaching: the hints, Parley live, a Help line, the What’s new line, the sounds', () => {
  const g = holdFor('choir', 'rem-teach');
  const m = members(g)[0];
  const h = HINTS.find((x) => x.id === 'remnant'), hb = HINTS.find((x) => x.id === 'parley-bright');
  assert.ok(h && hb);
  g.player.x = g.level.start.x; g.player.y = g.level.start.y; g.afterMove();
  if (!g.canSee(m)) assert.equal(h.when(g, { t: 'tick' }), false);
  const [dx, dy] = besides(g, m);
  assert.equal(h.when(g, { t: 'tick' }), true);
  assert.equal(hb.when(g, { t: 'tick' }), false);
  g.setDial(2, true); g.move(dx, dy);
  assert.equal(hb.when(g, { t: 'tick' }), true);
  // Only while the warning stands: a turn spent (here, walking off) ends it.
  g.wait();
  assert.equal(hb.when(g, { t: 'tick' }), false, 'not long after, far away');
  // Other monster hints are not about them.
  assert.equal(HINTS.find((x) => x.id === 'moth').when(g, { t: 'tick' }), false);
  const e = g.loreEntry('parley');
  assert.ok(e && !e.later && /wick/.test(e.text));
  const city = tabText(HELP_TABS.find((t) => t.id === 'city'), {});
  assert.match(city, /Remnants/);
  assert.match(city, /Wick/);
  for (const t of HELP_TABS) assert.ok(tabText(t, {}).split(' ').length < (t.id === 'keys' ? 400 : 280), t.id);
  assert.match(WHATS_NEW_ID, /^(knowledge-5|access-\d+|longgame-[6-9]|sweep-\d+|round-\d+)$/); // the Remnants bumped it to knowledge-5; groups 11 and 10 bump it on
  assert.match(whatsNewLines().find((b) => b.id === 'chronicle').text, /Remnants/);
  for (const t of ['parley', 'trade', 'angered']) assert.ok(SOUNDS[FX_SOUNDS[t]], `${t} has a sound`);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
