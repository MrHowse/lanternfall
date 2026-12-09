#!/usr/bin/env node
// The balance guard: is the game still where the standing rules (roadmap.md)
// want it? Run it before a merge. It fails (exit code 1) if any of these fails:
//
//   win rate   the bot plays `runs` descents with every calling
//              (sim.mjs --calling all). Pass when the win rate is inside the
//              band, 8-12%. Fail when it is outside, or when the whole 95%
//              interval is outside the band. (The interval always holds the
//              rate, so the second rule only matters for a rate on the edge;
//              when the interval pokes out of the band the guard says how sure
//              it is, so a 100-run check is not read as proof.)
//   stuck      any run that got stuck or threw an error, or that is not
//              counted as a win, a death or stuck.
//   speed      tools/bench.mjs at depth 13: over 2 ms a player turn fails.
//
// It also reports how many runs had the lantern run dry at least once (oilOut).
//
//   node tools/balance-guard.mjs [runs] [--jobs N] [--seed-prefix x] [--tune name=value ...]
//                                [--no-bench] [--bench-turns N] [--json]
//
// runs defaults to 1000 and --jobs to 4: about 15-20 minutes on four CPUs.
// A smaller count is fine for trying it out (the interval is wider: about 2.8
// points either side at 400 runs, 1.8 at 1000).
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BAND = [0.08, 0.12];
export const BENCH_DEPTH = 13;
export const BENCH_MAX_MS = 2;

const pc = (x) => `${(100 * x).toFixed(1)}%`;

// The verdict on a sim headline (sim.mjs headline()) and a bench row
// ({ depth, turn } from bench.mjs --json, or null to skip). Plain data in,
// { pass, checks: [{ name, pass, line }] } out.
export function judge(H, bench = null, band = BAND) {
  const checks = [];
  const [lo, hi] = band;
  const inBand = H.winRate >= lo && H.winRate <= hi;
  const allOut = H.winHigh < lo || H.winLow > hi;
  const sure = H.winLow >= lo && H.winHigh <= hi;
  let line = `${pc(H.winRate)} over ${H.runs} runs (95% interval ${pc(H.winLow)}-${pc(H.winHigh)}), band ${pc(lo)}-${pc(hi)}`;
  if (!inBand) line += `: ${H.winRate < lo ? 'below' : 'above'} the band${allOut ? ', and the whole interval is outside it' : ''}`;
  else if (!sure) line += ': inside the band (the interval reaches past it, so more runs would make this surer)';
  else line += ': inside the band';
  checks.push({ name: 'win rate', pass: inBand && !allOut, line });
  // Every run must be a win, a death, stuck or an error; anything else is a sim bug.
  const counted = (H.wins || 0) + (H.deaths || 0) + (H.stuck || 0) + (H.errors || 0);
  const uncounted = Math.max(H.uncounted || 0, H.runs - counted);
  const bad = (H.stuck || 0) + (H.errors || 0) + uncounted;
  checks.push({ name: 'stuck', pass: bad === 0, line: `stuck runs ${H.stuck || 0}, errors ${H.errors || 0}${uncounted ? `, uncounted ${uncounted} (neither win, death nor stuck)` : ''}` });
  if (bench) checks.push({ name: 'speed', pass: bench.turn <= BENCH_MAX_MS, line: `${bench.turn} ms a player turn at depth ${bench.depth} (budget ${BENCH_MAX_MS} ms)` });
  return { pass: checks.every((c) => c.pass), checks };
}

// Run a tool in tools/ and give back its stdout (stderr passes through).
function runTool(file, args) {
  const dir = dirname(fileURLToPath(import.meta.url));
  return new Promise((resolve, reject) => {
    const ch = spawn(process.execPath, [join(dir, file), ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    ch.stdout.on('data', (d) => { out += d; });
    ch.on('close', (code) => (code === 0 || out.trim() ? resolve({ out, code }) : reject(new Error(`${file} failed (exit ${code})`))));
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
  const flag = (name) => args.includes(name);
  const runs = Number(args.find((a, i) => /^\d+$/.test(a) && !/^--/.test(args[i - 1] || '')) || 1000);
  const jobs = Math.max(1, Number(opt('--jobs', 4)));
  const tunes = args.flatMap((a, i) => (a === '--tune' ? ['--tune', args[i + 1]] : []));
  const simArgs = [String(runs), '--calling', 'all', '--jobs', String(jobs), '--json', '--seed-prefix', opt('--seed-prefix', 'sim'), ...tunes];
  const t0 = Date.now();
  if (!flag('--json')) console.log(`Balance guard: node tools/sim.mjs ${simArgs.join(' ')}`);
  const sim = JSON.parse((await runTool('sim.mjs', simArgs)).out);
  const H = sim.headline;
  let bench = null;
  if (!flag('--no-bench')) {
    const rows = JSON.parse((await runTool('bench.mjs', [String(opt('--bench-turns', 2000)), '--depths', String(BENCH_DEPTH), '--json'])).out);
    bench = rows.find((r) => r.depth === BENCH_DEPTH) || null;
  }
  const v = judge(H, bench);
  const oilLine = `lantern ran dry at least once: ${H.oilOut ?? sim.runs.filter((r) => r.oilOut).length} of ${H.runs} runs (${pc((H.oilOut ?? 0) / Math.max(1, H.runs))}); oil-starved deaths ${H.oilStarved}`;
  if (flag('--json')) console.log(JSON.stringify({ pass: v.pass, checks: v.checks, headline: H, bench, tuned: sim.tuned, seconds: (Date.now() - t0) / 1000 }, null, 1));
  else {
    for (const c of v.checks) console.log(`${c.pass ? 'pass' : 'FAIL'}  ${c.name.padEnd(9)} ${c.line}`);
    console.log(`info  oil       ${oilLine}`);
    if (H.stuck) for (const r of sim.runs.filter((q) => q.stuck).slice(0, 10)) console.log(`        stuck: ${r.seed} at depth ${r.depth}: ${r.stuck}`);
    console.log(`${v.pass ? 'PASS' : 'FAIL'} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  if (!v.pass) process.exitCode = 1;
}
