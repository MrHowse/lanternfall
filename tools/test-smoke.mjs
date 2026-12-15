// Smoke test: 30 short seeded bot runs, every calling in turn, with every
// content pack and the bundled mods. Each run starts at a different depth (so
// every district gets visited) and checks, after every bot step:
//   - nothing throws
//   - no NaN (or Infinity) in the player's numbers or stats()
//   - no monster stands inside a wall, no item lies inside rock
// and, at five points per run (one in each fifth of the run), that saving and loading changes nothing: the
// game is saved, played on 50 bot steps, then the save is loaded and the same
// 50 steps are played again; both must agree turn by turn (turn, place, health,
// oil, the monsters and the random number generator).
// Then a few runs are saved and loaded before every step and compared, field for
// field, with the same runs never saved.
//
//   node tools/test-smoke.mjs [runs] [first]   (default 30 runs from smoke-0)
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { TILE, T } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { makeRegistry, botBuild, Bot } from './sim.mjs';

const RUNS = Number(process.argv[2] || 30);
const FROM = Number(process.argv[3] || 0); // first run's number (to re-run one: node tools/test-smoke.mjs 1 32)
const STEPS = 260; // bot steps per run, not counting the replays
const CHECKS = 5; // save/load checks per run
const REPLAY = 50; // bot steps compared after each save/load
const t0 = Date.now();
const reg = makeRegistry(true);
const callings = reg.callings.map((c) => c.id);

// What has to match after a save and load.
function fingerprint(g) {
  const p = g.player;
  return JSON.stringify([g.s.turn, g.s.depth, p.x, p.y, p.hp, Math.round(p.oil * 1000), p.dial, p.xp, p.gold, g.rng.s, p.devotion ?? 0, g.level.hallow || null,
    g.s.monsters.filter((m) => m.hp > 0).map((m) => [m.id, m.type, m.x, m.y, m.hp]), g.s.items.length, g.s.over,
    // Oil, fire and smoke on the floor (src/surfaces.js): which and how long, cell by cell.
    g.level.surf ? g.level.surf.reduce((a, c, i) => (a * 31 + c * 7 + (g.level.surfT[i] || 0)) % 1000000007, 0) : 0,
    // Ice (src/ice.js): what is frozen and how long it holds.
    g.level.ice ? g.level.ice.reduce((a, c, i) => (a * 31 + c * 7 + (g.level.iceT[i] || 0)) % 1000000007, 0) : 0]);
}

function numbersOk(g, where) {
  const p = g.player;
  for (const k of ['hp', 'maxHp', 'oil', 'maxOil', 'xp', 'gold', 'x', 'y', 'energy', 'level']) {
    if (p[k] == null) continue;
    assert.ok(Number.isFinite(p[k]), `${where}: player.${k} is ${p[k]}`);
  }
  const st = g.stats();
  // (Infinity is allowed here: it means "no cap".)
  for (const [k, v] of Object.entries(st)) if (typeof v === 'number') assert.ok(!Number.isNaN(v), `${where}: stats().${k} is NaN`);
}

function placesOk(g, where) {
  const lv = g.level;
  for (const m of g.s.monsters) {
    if (m.hp <= 0) continue;
    const t = lv.tiles[m.y * lv.w + m.x];
    assert.ok(TILE[t]?.walk, `${where}: ${m.type} #${m.id} stands in ${TILE[t]?.name || t} at ${m.x},${m.y}`);
  }
  for (const it of g.s.items) {
    const t = lv.tiles[it.y * lv.w + it.x];
    assert.ok(TILE[t]?.walk, `${where}: ${it.type} lies in ${TILE[t]?.name || t} at ${it.x},${it.y}`);
  }
}

// One bot step plus the checks. Returns false when the run is over.
function step(g, bot, where) {
  if (g.s.over) return false;
  bot.step();
  // A level-one delver dropped deep dies in a few turns, and a dead run checks
  // nothing. So the smoke test keeps them going: back to full health whenever
  // they fall below a third (on both sides of a save, so the replays agree).
  if (!g.s.over && g.player.hp > 0 && g.player.hp < g.player.maxHp / 3) g.player.hp = g.player.maxHp;
  numbersOk(g, where);
  placesOk(g, where);
  return !g.s.over;
}

// Distinct save points: CHECKS slices of the first STEPS steps, one jittered
// point in each (checked just below: always CHECKS of them, all distinct).
function savePoints(seed, steps = STEPS, n = CHECKS) {
  const pick = new Rng(hashSeed(`smoke-points:${seed}`));
  const slice = Math.floor((steps - 10) / n);
  return new Set(Array.from({ length: n }, (_, i) => 5 + i * slice + pick.int(0, slice - 1)));
}
for (const s of ['smoke-0', 'smoke-7', 'x']) assert.equal(savePoints(s).size, CHECKS, `save points for ${s} collide`);

let checks = 0, turns = 0, short = 0;
const failures = [];
for (let r = FROM; r < FROM + RUNS; r++) {
  const seed = `smoke-${r}`;
  const calling = callings[r % callings.length];
  const depth = 1 + ((r * 7) % 15); // 1, 8, 15, 7, 14, ... every depth over the runs
  const where = (k) => `seed ${seed} (${calling}, depth ${depth}) step ${k}`;
  try {
    let g = new Game(reg);
    g.newRun(seed, botBuild(reg, seed, { calling }));
    if (depth > 0) { g.enterLevel(depth); g.player.hp = g.player.maxHp = Math.max(g.player.maxHp, 25 + depth * 6); }
    let bot = new Bot(g);
    const before = checks;
    // The five save points, from the seed (not from the game's own generator):
    // one in each equal slice of the run, jittered, so they never collide.
    const points = savePoints(seed);
    for (let k = 0; k < STEPS; k++) {
      if (points.has(k) && !g.s.over && !g.s.pendingPerks && !g.s.pendingChoice) {
        const save = JSON.stringify(g);
        // Played on from here, by a fresh bot (a bot keeps its own notes)...
        const a = [];
        bot = new Bot(g);
        for (let j = 0; j < REPLAY && step(g, bot, where(`${k}+${j}`)); j++) a.push(fingerprint(g));
        // ...and from the save.
        const g2 = new Game(reg, JSON.parse(save));
        const bot2 = new Bot(g2);
        const b = [];
        for (let j = 0; j < REPLAY && step(g2, bot2, where(`${k}+${j} (loaded)`)); j++) b.push(fingerprint(g2));
        assert.equal(b.length, a.length, `${where(k)}: the loaded game ran ${b.length} steps, the original ${a.length}`);
        for (let j = 0; j < a.length; j++) assert.equal(b[j], a[j], `${where(k)}: after loading, step ${j} differs\n  original ${a[j]}\n  loaded   ${b[j]}`);
        checks++;
        g = g2; bot = bot2; // carry on with the loaded game
        continue;
      }
      if (!step(g, bot, where(k))) break;
    }
    turns += g.s.turn;
    if (checks - before < CHECKS) { short++; if (process.env.SMOKE_WHY) console.log(seed, checks - before, g.s.over ? `over: ${g.s.won ? "won" : g.s.deathBy}` : "pending", "turn", g.s.turn); }
  } catch (e) {
    failures.push(`${e.message.split('\n').slice(0, 3).join(' / ')}${e.code === 'ERR_ASSERTION' ? '' : ' | ' + e.stack.split('\n').slice(1, 3).join(' | ')}`);
  }
}
// Every step: a run saved and loaded before every single bot step must stay
// identical, field for field, to the same run never saved. (Loading used to
// notice monsters again: lastSeen, seenAt and the order of "You see..." lines
// drifted. The constructor now loads quietly; see Game.afterMove.)
// A setup (the fourth field) changes both copies before the first step: 'surf'
// lays a pool of oil round the delver and sets one corner alight, so oil, fire
// and smoke (src/surfaces.js) are saved and loaded mid-burn (SAVE_VERSION 7);
// 'ice' below does the same for frozen water (src/ice.js).
const SETUPS = {
  surf(g) {
    const lv = g.level, p = g.player;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) >= 2) g.addSurface(p.x + dx, p.y + dy, 'oil');
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (g.surfaceAt(p.x + dx, p.y + dy) === 'oil') { g.addSurface(p.x + dx, p.y + dy, 'fire'); return assert.ok(lv.surf, 'surfaces laid'); }
  },
  // 'grease' rings the delver with tallow grease (src/surfaces.js, group 5), sets
  // one corner alight and puts a goblin in it, so lasting grease, fire running
  // along it and a tallow torch are saved and loaded mid-burn.
  grease(g) {
    const p = g.player;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) >= 2) g.addSurface(p.x + dx, p.y + dy, 'grease');
    assert.ok(g.surfaceCount('grease') > 0, 'grease laid');
    let lit = false;
    for (let dy = -3; dy <= 3 && !lit; dy++) for (let dx = -3; dx <= 3 && !lit; dx++) if (g.surfaceAt(p.x + dx, p.y + dy) === 'grease') { g.addSurface(p.x + dx, p.y + dy, 'fire'); lit = true; }
    for (let dy = 3; dy >= -3; dy--) for (let dx = 3; dx >= -3; dx--) if (g.surfaceAt(p.x + dx, p.y + dy) === 'grease' && g.isFree?.(p.x + dx, p.y + dy)) { g.spawn('goblin', p.x + dx, p.y + dy, { asleep: false }); return; }
  },
  // 'works' puts the delver on Wickworks hall floor beside a line of bellows
  // vents (src/works.js, group 5) two turns before it blasts, with a rat on the
  // line and a kiln already drawn, so the beat, the blast and drawn kilns are
  // saved and loaded mid-blast.
  works(g) {
    const lv = g.level, p = g.player;
    assert.equal(lv.kind, 'works', 'a Wickworks level');
    const run = lv.works.runs[0], [x, y] = run.cells[run.cells.length >> 1];
    p.x = x - 1; p.y = y;
    g.s.turn += ((g.blastIn(run) - 3) % run.period + run.period) % run.period;
    assert.equal(g.blastIn(run), 3);
    const [kx, ky] = lv.works.kilns[0];
    lv.tiles[idx(lv, kx, ky)] = T.KILN_COLD; lv.version = (lv.version || 0) + 1;
    if (g.isFree?.(x, y - 1)) g.spawn('rat', x, y - 1, { asleep: false });
  },
  // 'roots' sets fire beside the root walls nearest the delver on a Rootward
  // level (src/roots.js), so roots catch and burn through during the replay.
  roots(g) {
    const lv = g.level, p = g.player;
    assert.ok(lv.rootward, 'a Rootward level');
    const spots = [];
    for (let i = 0; i < lv.tiles.length; i++) {
      if (lv.tiles[i] !== T.ROOTS && lv.tiles[i] !== T.HANGING_ROOTS) continue;
      const x = i % lv.w, y = (i / lv.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (lv.tiles[idx(lv, x + dx, y + dy)] === T.FLOOR) spots.push([x + dx, y + dy, Math.abs(x - p.x) + Math.abs(y - p.y)]);
    }
    spots.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of spots.slice(0, 4)) g.addSurface(x, y, 'fire', 6);
    assert.ok(lv.fireN > 0, 'fire laid');
  },
  // 'arts' (group 6, src/lanternarts.js): a gaunt and a rat beside the delver,
  // a lance down the longest clear line (lit tiles on the level, marks) and a
  // flash (dazzled, a burnt gaunt fleeing, the wick's cooldown), so all of
  // that is saved and loaded mid-way (SAVE_VERSION 8). A pale lens is fitted
  // first (src/data/lenses.js), so a worn lens rides through every load too.
  arts(g) {
    const p = g.player, spots = [];
    const lens = g.makeItem('lens_pale'); p.inv.push(lens);
    assert.ok(g.useItem(lens.id) && g.equipped('lens') === lens, 'pale lens fitted');
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if ((dx || dy) && g.walkableAt(p.x + dx, p.y + dy) && !g.monsterAt(p.x + dx, p.y + dy)) spots.push([p.x + dx, p.y + dy]);
    assert.ok(spots.length >= 2, 'room beside the delver');
    g.spawn('gaunt', ...spots[0], { asleep: false }); g.spawn('rat', ...spots[spots.length - 1], { asleep: false });
    g.afterMove();
    let best = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const z = g.lancePath(p.x + dx * 8, p.y + dy * 8);
      if (!best || z.path.length > best[2]) best = [p.x + dx * 8, p.y + dy * 8, z.path.length];
    }
    p.oil = Math.max(p.oil, 600);
    assert.ok(g.lance(best[0], best[1]), 'lanced');
    assert.ok(g.level.lance?.length, 'a lit line');
    assert.ok(g.flash(), 'flashed');
  },
  // 'ink' (group 6, src/inkdark.js): the level's night well is a turn from
  // leaking, a pool of ink lies a few steps off (some of it in the lantern's
  // reach, so it is pushed back) and an inkling sits in it, so the layer, the
  // frontier, the spread, inklings and the ink rng are saved and loaded
  // mid-way (SAVE_VERSION 9).
  ink(g) {
    const lv = g.level, p = g.player;
    assert.ok(lv.inkWells?.length, 'a level with a night well');
    lv.inkTurns = g.leakTurns() - 2;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 3 || x < 1 || y < 1 || x >= lv.w - 1 || y >= lv.h - 1) continue;
      const i = idx(lv, x, y);
      if (lv.tiles[i] === T.FLOOR && !lv.lit[i]) g.inkSet(i, 1);
    }
    assert.ok(lv.inkN > 0, 'ink laid');
    for (let i = 0; i < lv.ink.length; i++) if (lv.ink[i] === 1 && g.isFree(i % lv.w, (i / lv.w) | 0)) { g.spawn('inkling', i % lv.w, (i / lv.w) | 0, { hunting: false }); break; }
  },
  // 'magic' (Magic and the Chapel, item 1, src/magic.js): a Wickwright of level 8
  // with a wick-ward up, a mote of light and a searing-glass line on the level
  // and a rat to cast at, so p.ward, lv.motes, lv.sear and s.magic are saved and
  // loaded mid-way (SAVE_VERSION 11), and the bot casts on from there.
  magic(g) {
    const p = g.player, lv = g.level;
    p.level = 8; p.oil = Math.max(p.oil, 1200);
    assert.ok(g.cast('ward'), 'warded');
    const spots = [];
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 2 && g.walkableAt(x, y) && !g.monsterAt(x, y) && lv.seen[idx(lv, x, y)] && g.clearLine(p.x, p.y, x, y)) spots.push([x, y]);
    }
    assert.ok(spots.length >= 2, 'room round the delver');
    assert.ok(g.cast('lure', ...spots[0]), 'a mote');
    g.spawn('rat', ...spots[spots.length - 1], { asleep: false });
    g.afterMove();
    assert.ok(g.cast('sear', ...spots[spots.length - 1]), 'a searing line');
    assert.ok(lv.motes?.length && lv.sear?.length && p.ward > 0);
  },
  // 'faith' (Magic and the Chapel, item 2, src/faith.js): a Votary of level 8
  // with devotion, a lit wayside candle, a Hallowed Ring, a vigil and a blessed
  // blade, so p.devotion, s.faith, lv.votives, lv.hallow and the statuses are
  // saved and loaded mid-way (SAVE_VERSION 11), and the bot prays on from there.
  faith(g) {
    const p = g.player, lv = g.level;
    p.level = 8; p.devotion = 20;
    if (!lv.votives) {
      for (let y = 1; y < lv.h - 1 && !lv.votives; y++) for (let x = 1; x < lv.w - 1; x++) {
        if (lv.tiles[idx(lv, x, y)] !== T.WALL || Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) > 8) continue;
        if (![[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => lv.tiles[idx(lv, x + dx, y + dy)] === T.FLOOR)) continue;
        lv.tiles[idx(lv, x, y)] = T.VOTIVE; lv.votives = [[x, y]]; break;
      }
    }
    const [vx, vy] = lv.votives[0];
    lv.tiles[idx(lv, vx, vy)] = T.VOTIVE_LIT;
    assert.ok(g.cast('ring'), 'a ring');
    assert.ok(g.cast('vigil'), 'a vigil');
    assert.ok(g.cast('blade'), 'a blessed blade');
    assert.ok(lv.hallow && p.status.vigil && p.status.hallowed && p.devotion > 0);
  },
  // 'kept' (Long game III, item 5, src/kept.js): the lamplighters kept depth 3's
  // lamp lit, and the delver carries flasks to spare, so a kept lamp (lv.lamp.kept,
  // SAVE_VERSION 15) is saved and loaded every step while the bot explores towards it.
  kept(g) {
    const l = g.level.lamp, p = g.player;
    assert.ok(l && !l.lit, 'a dead lamp on depth 3');
    g.s.chron.keptLamps = { 3: { nights: 2, night: 0, by: 'Smoke' } };
    g.keepLit(l);
    p.inv.push(g.makeItem('oil', { qty: 4 }));
    assert.ok(l.kept && l.lit && g.keptUnclaimed(), 'kept and unclaimed');
  },
  // 'remnant' (Long game II, item 4, src/remnants.js): the Tallow-Widows' hold
  // on depth 3, the delver beside one of them at Wick with the parley open, so
  // the hold, its people at peace and the open parley are saved and loaded
  // mid-way (SAVE_VERSION 14), and the bot walks away from it and carries on.
  remnant(g) {
    const r = g.remnantHold(), p = g.player;
    assert.ok(r && r.people === 'tallow', 'a hold on depth 3');
    const m = g.s.monsters.find((o) => o.peaceful && o.hp > 0);
    let at = null;
    for (let dy = -1; dy <= 1 && !at; dy++) for (let dx = -1; dx <= 1 && !at; dx++) {
      const x = m.x + dx, y = m.y + dy;
      if ((dx || dy) && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h && g.isFree(x, y)) at = [x, y];
    }
    p.x = at[0]; p.y = at[1]; g.afterMove();
    g.setDial(1, true);
    g.move(m.x - p.x, m.y - p.y);
    assert.equal(g.s.pendingChoice?.kind, 'parley');
  },
  // 'restock' (the sweep, batch "Revisit", src/revisit.js): the delver goes a
  // depth down and climbs back 3000 turns later, so a restocked kept level
  // (sleeping newcomers, perhaps a gold pile) and explore's waypoints (s.sweep)
  // are saved and loaded mid-way (no SAVE_VERSION step: nothing new per level).
  restock(g) {
    const d = g.s.depth, ids = new Set(g.s.monsters.map((m) => m.id));
    g.enterLevel(d + 1);
    g.s.levels[d].left -= 3000;
    g.enterLevel(d, { arrive: 'up' });
    assert.ok(g.s.monsters.some((m) => !ids.has(m.id)), 'newcomers moved in');
  },
  // 'hop' (the same batch): lit lamps a depth up and here, the delver holding
  // this lamp's post for a hop up the line (s.lampRide.to), saved mid-hold.
  hop(g) {
    const d = g.s.depth, p = g.player;
    const beside = () => { const l = g.level.lamp; for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (g.walkableAt(l.x + dx, l.y + dy) && !g.monsterAt(l.x + dx, l.y + dy)) { p.x = l.x + dx; p.y = l.y + dy; g.afterMove(); return; } };
    g.enterLevel(d - 1, { arrive: 'up' }); beside(); g.lightLamp();
    g.enterLevel(d); beside(); g.lightLamp();
    for (const m of g.s.monsters) if (!g.mdef(m).boss && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 12) { m.hunting = false; m.asleep = true; }
    g.afterMove();
    p.gold = 50;
    g.interact();
    const i = g.s.pendingChoice?.options.findIndex((o) => o.id === `hop:${d - 1}`);
    assert.ok(i > 0, 'a hop on offer');
    g.choose(i);
    assert.equal(g.s.lampRide?.to, d - 1, 'holding the post for the hop');
  },
  // 'ice' digs a canal ring round the delver and freezes most of it (src/ice.js),
  // some to thaw within the replay and some to outlast it.
  ice(g) {
    const lv = g.level, p = g.player, cells = [];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = p.x + dx, y = p.y + dy, i = idx(lv, x, y);
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 2 || x < 1 || y < 1 || x >= lv.w - 1 || y >= lv.h - 1 || lv.tiles[i] !== T.FLOOR) continue;
      lv.tiles[i] = T.CANAL; cells.push([x, y]);
    }
    lv.version = (lv.version || 0) + 1;
    g.freezeWater(cells.filter((c, k) => k % 3 === 0), 5);
    g.freezeWater(cells.filter((c, k) => k % 3 === 1), 30);
    assert.ok(lv.ice, 'ice laid');
  },
};
const EVERY = [['tp38', 'veteran', 5], ['tp38', 'wanderer', 9], ['every-1', 'shade', 13], ['every-2', 'lamplighter', 0], ['every-3', 'sapper', 3], ['every-surf', 'wanderer', 2, 'surf'], ['every-surf-2', 'veteran', 9, 'surf'], ['every-ice', 'wanderer', 4, 'ice'], ['every-ice-2', 'shade', 12, 'ice'], ['every-ward', 'wanderer', 4], ['every-grease', 'wanderer', 3, 'grease'], ['every-works-2', 'wanderer', 9, 'works'], ['every-roots', 'wanderer', 13, 'roots'], ['every-arts', 'wanderer', 9, 'arts'], ['every-ink', 'wanderer', 7, 'ink'], ['every-magic', 'wickwright', 6, 'magic'], ['every-faith', 'votary', 6, 'faith'], ['every-remnant-2', 'wanderer', 3, 'remnant'], ['every-kept', 'wanderer', 3, 'kept'], ['every-restock', 'wanderer', 4, 'restock'], ['every-hop', 'wanderer', 6, 'hop']]; // every-kept: a kept lamp the bot tops up (long game III, item 5) // every-restock, every-hop: a restocked kept level and a hop between lit lamps mid-hold (the sweep, batch "Revisit") // every-remnant-2: the Tallow-Widows' hold with a parley open (group 9, item 4) // every-faith: a votary's ring, vigil, blessed blade and a lit candle (Magic and the Chapel, item 2) // every-magic: a wickwright's ward, mote and searing line (Magic and the Chapel) // every-ink: a night well leaking, ink pushed back, an inkling (group 6) // every-arts: a lance's lit line, marks, dazzle and the flash cooldown (group 6) // every-ward: a Chandlers' Ward street map; every-grease: its grease mid-burn; every-works-2: a Wickworks vent line about to blast; every-roots: Rootward's roots catching fire (group 5)
const EVERY_STEPS = Number(process.env.SMOKE_EVERY_STEPS || 120);
let everyChecks = 0;
const firstDiff = (x, y, path = '') => {
  if (x === y) return null;
  if (typeof x !== 'object' || typeof y !== 'object' || x === null || y === null) return `${path}: ${JSON.stringify(x)?.slice(0, 80)} vs ${JSON.stringify(y)?.slice(0, 80)}`;
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const d = firstDiff(x[k], y[k], `${path}.${k}`); if (d) return d; }
  return null;
};
for (const [seed, calling, depth, setup] of EVERY) {
  if (!reg.calling[calling]) continue;
  const mk = () => { const g = new Game(reg); g.newRun(seed, botBuild(reg, seed, { calling })); if (depth) g.enterLevel(depth); if (setup) { SETUPS[setup](g); g.afterMove(); } return g; };
  const a = mk();
  let b = mk();
  try {
    for (let k = 0; k < EVERY_STEPS && !a.s.over; k++) {
      b = new Game(reg, JSON.parse(JSON.stringify(b)));
      // A fresh bot for both each step: a bot's own notes are not part of a save.
      new Bot(a).step(); new Bot(b).step();
      for (const g of [a, b]) if (!g.s.over && g.player.hp > 0 && g.player.hp < g.player.maxHp / 3) g.player.hp = g.player.maxHp;
      const d = firstDiff(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
      assert.equal(d, null, `every-step save/load, seed ${seed} (${calling}, depth ${depth}) step ${k}: ${d}`);
      everyChecks++;
    }
  } catch (e) {
    failures.push(`${e.message.split('\n').slice(0, 3).join(' / ')}${e.code === 'ERR_ASSERTION' ? '' : ' | ' + e.stack.split('\n').slice(1, 3).join(' | ')}`);
  }
}
if (!failures.length && everyChecks < EVERY.length * 20) failures.push(`only ${everyChecks} every-step save/load checks ran`);

const secs = (Date.now() - t0) / 1000;
// Coverage floor: if most runs stop reaching their save points, the test is
// quietly checking less, and that should fail rather than pass.
const FLOOR = Math.floor(0.85 * RUNS * CHECKS);
if (!failures.length && RUNS >= 10 && checks < FLOOR) failures.push(`only ${checks} save/load checks ran (want at least ${FLOOR} of ${RUNS * CHECKS}); ${short} runs ended early`);
if (failures.length) {
  console.log(`test-smoke: ${failures.length} of ${RUNS} runs failed`);
  for (const f of failures) console.log('  ' + f);
  process.exitCode = 1;
} else console.log(`test-smoke: ${RUNS} runs over ${callings.length} callings, ${checks} save/load checks, ${everyChecks} every-step loads, ${turns} turns, all clean (${secs.toFixed(1)}s; ${short} runs ended before their last save point)`);
