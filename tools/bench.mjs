#!/usr/bin/env node
// How fast is the engine? The bot plays a fixed number of turns on fixed seeds
// at a few depths, and this prints how long a player turn takes and where the
// time goes.
//
//   node tools/bench.mjs [turns] [--depths 3,8,13] [--seeds 3] [--json]
//
// Each depth is played on its own: the bot starts there (tough enough not to
// die, so the numbers are about the engine and not the bot's luck), and if it
// leaves the depth it is put back on a fresh level of the same depth.
//
// The columns are milliseconds per player turn, each one including whatever it
// calls (so they overlap and do not add up):
//   turn     the whole player turn: the bot's decision, the action and the world's reply
//   advance  the world's reply: every monster turn, status ticks, oil
//   monster  monster AI alone (monsterTurn)
//   view     afterMove: field of view, what you have seen, the distance map monsters chase by
//   light    lightMap (cached per turn; only the misses cost)
//   stats    stats(), the player's numbers (called very often)
//   path     the engine's path searches (findPath)
//   bot      the bot thinking, outside the engine calls above
// The browser has its own meter: Ctrl+Shift+P shows frame and turn times (src/ui-pace.js).
import { performance } from 'node:perf_hooks';
import { Game } from '../src/game.js';
import { makeRegistry, botBuild, Bot } from './sim.mjs';
import { runCountArg } from './args.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const TURNS = runCountArg(args, 2000); // the same rule as the other tools: `--json 500` is 500 turns (bot-6)
const DEPTHS = String(opt('--depths', '3,8,13')).split(',').map(Number);
const SEEDS = Number(opt('--seeds', 3));
const JSON_OUT = args.includes('--json');

// Wrap a method on Game.prototype so its time adds to a bucket. Only the
// outermost call counts (a method that calls itself is not counted twice).
const buckets = {};
function time(name, bucket = name) {
  const orig = Game.prototype[name];
  if (typeof orig !== 'function') return;
  let depth = 0;
  buckets[bucket] = 0;
  Game.prototype[name] = function (...a) {
    if (depth++) { try { return orig.apply(this, a); } finally { depth--; } }
    const t0 = performance.now();
    try { return orig.apply(this, a); } finally { buckets[bucket] += performance.now() - t0; depth--; }
  };
}
for (const [name, bucket] of [['advance'], ['monsterTurn', 'monster'], ['afterMove', 'view'], ['lightMap', 'light'], ['stats'], ['findPath', 'path'], ['tickSurfaces', 'surfaces'], ['inkTurn', 'ink']]) time(name, bucket || name);

const reg = makeRegistry(true);

function benchDepth(depth) {
  for (const k of Object.keys(buckets)) buckets[k] = 0;
  let turns = 0, total = 0, steps = 0;
  for (let s = 0; s < SEEDS; s++) {
    const seed = `bench-${depth}-${s}`;
    const g = new Game(reg);
    g.newRun(seed, botBuild(reg, seed, { calling: 'veteran' }));
    const tough = () => { const p = g.player; p.maxHp = Math.max(p.maxHp, 400); p.hp = p.maxHp; p.oil = p.maxOil; };
    g.enterLevel(depth);
    tough();
    const bot = new Bot(g);
    const want = Math.ceil(TURNS / SEEDS);
    let done = 0, guard = 0;
    while (done < want && guard++ < want * 20) {
      if (g.s.over) break;
      if (g.s.depth !== depth) { g.enterLevel(depth); bot.resting = false; }
      if (g.player.hp < g.player.maxHp * 0.5) tough();
      const before = g.s.turn;
      const t0 = performance.now();
      bot.step();
      total += performance.now() - t0;
      steps++;
      done += Math.max(0, g.s.turn - before);
    }
    turns += done;
  }
  const per = (ms) => +(ms / Math.max(1, turns)).toFixed(3);
  const engine = buckets.advance + buckets.path; // view (afterMove) runs inside advance
  const row = { depth, turns, steps, turn: per(total) };
  for (const [k, v] of Object.entries(buckets)) row[k] = per(v);
  row.bot = per(Math.max(0, total - engine));
  return row;
}

const rows = DEPTHS.map(benchDepth);
if (JSON_OUT) console.log(JSON.stringify(rows, null, 1));
else {
  const cols = ['turn', 'advance', 'monster', 'view', 'light', 'stats', 'path', 'bot', ...(rows.some((r) => r.surfaces) ? ['surfaces'] : []), ...(rows.some((r) => r.ink) ? ['ink'] : [])];
  console.log(`ms per player turn (${SEEDS} seeds, about ${TURNS} turns a depth)`);
  console.log('depth  turns  ' + cols.map((c) => c.padStart(8)).join(''));
  for (const r of rows) console.log(String(r.depth).padStart(5) + String(r.turns).padStart(7) + '  ' + cols.map((c) => String(r[c] ?? '-').padStart(8)).join(''));
}
