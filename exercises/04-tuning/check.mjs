// Exercise 4 (tuning): the check. Run it with: node tools/exercise.mjs 4 [folder]
// It reads the folder's tune.txt, base.json, variant.json and compare.txt. It
// never runs the sim itself (that takes minutes): it checks what you ran.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { compareResults, BAND } from '../../tools/sim.mjs';

export const MIN_RUNS = 200;

const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
// The sim's arguments that decide which runs are played: all but --tune pairs and --jobs.
const playArgs = (args = []) => args.filter((a, i) => a !== '--tune' && args[i - 1] !== '--tune' && a !== '--jobs' && args[i - 1] !== '--jobs');
const tunes = (args = []) => args.flatMap((a, i) => (a === '--tune' ? [args[i + 1]] : []));
// The body of a --compare printout: every line but the header (which names the files).
const body = (text) => text.replace(/\r/g, '').trim().split('\n').slice(1).map((l) => l.trimEnd());

export default async function check(dir) {
  const steps = [];
  const step = (ok, what, hint) => { steps.push({ ok: !!ok, what, hint }); return !!ok; };
  const tuneFile = join(dir, 'tune.txt');
  const pairs = existsSync(tuneFile) ? readFileSync(tuneFile, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : [];
  const pair = pairs[0] || '';
  if (!step(pairs.length === 1 && /^[A-Za-z_][\w.]*=\S+$/.test(pair), 'tune.txt holds one name=value line',
    `Write the one --tune you chose in ${tuneFile}, e.g. wanderEvery=300 (names are in src/data/tuning.js). Lines starting # are notes.`)) return steps;
  const A = readJson(join(dir, 'base.json')), B = readJson(join(dir, 'variant.json'));
  const isSim = (x) => x && x.headline && Array.isArray(x.runs) && Array.isArray(x.args);
  if (!step(isSim(A) && isSim(B), 'base.json and variant.json are the sim\'s --json results',
    'node tools/sim.mjs 200 --calling all --json > base.json, then the same with --tune <your pair> > variant.json.')) return steps;
  step(!tunes(A.args).length && !A.tuned?.length, 'base.json is the game as it ships (no --tune)', 'Run the base without --tune.');
  step(tunes(B.args).length === 1 && tunes(B.args)[0] === pair && B.tuned?.length === 1, `variant.json was run with --tune ${pair} and nothing else tuned`,
    `Run the variant with exactly --tune ${pair}, the line in tune.txt.`);
  const seedsA = A.runs.map((r) => r.seed).sort(), seedsB = B.runs.map((r) => r.seed).sort();
  step(JSON.stringify(playArgs(A.args)) === JSON.stringify(playArgs(B.args)) && JSON.stringify(seedsA) === JSON.stringify(seedsB),
    'both played the same seeds with the same settings', 'Give both runs the same count, --calling and --seed-prefix: only the --tune differs (--jobs may).');
  step(A.runs.length >= MIN_RUNS && B.runs.length >= MIN_RUNS, `each has at least ${MIN_RUNS} runs (${A.runs.length} and ${B.runs.length})`,
    `Fewer runs than ${MIN_RUNS} cannot tell a change from luck.`);
  const rate = B.headline.winRate;
  step(rate >= BAND[0] && rate <= BAND[1], `the variant wins ${(100 * rate).toFixed(1)}% of runs: inside ${BAND[0] * 100}-${BAND[1] * 100}%`,
    'That is the standing rule for any change (roadmap.md). Make the change smaller, or push the other way.');
  const bySeed = new Map(A.runs.map((r) => [r.seed, r]));
  const moved = B.runs.filter((r) => bySeed.has(r.seed) && (bySeed.get(r.seed).won !== r.won || bySeed.get(r.seed).deepest !== r.deepest)).length;
  step(moved > 0, `the change made a difference the bot noticed (${moved} seeds ended differently)`, 'Nothing moved: is that number used at all, or too small to matter?');
  const cmpFile = join(dir, 'compare.txt');
  const want = body(compareResults(A, B, 'base.json', 'variant.json'));
  step(existsSync(cmpFile) && JSON.stringify(body(readFileSync(cmpFile, 'utf8'))) === JSON.stringify(want), 'compare.txt is the sim\'s --compare of these two files',
    'node tools/sim.mjs --compare base.json variant.json > compare.txt, then read it: which deaths moved?');
  return steps;
}
