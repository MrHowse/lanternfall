// node band.mjs empty.json veteran.json: the --band A/B and budget lines from the two halves, with runD's own functions.
import fs from 'node:fs';
import { abLine, budgetLine, signTest } from '/tmp/claude-0/s/159947114261/scratchpad/r10/m/runD/tools/sim.mjs';
const [fa, fb] = process.argv.slice(2);
const A = JSON.parse(fs.readFileSync(fa)), B = JSON.parse(fs.readFileSync(fb));
const rateOf = (H) => ({ runs: H.runs, wins: H.wins, rate: H.winRate, low: H.winLow, high: H.winHigh });
const a = rateOf(A.headline), b = rateOf(B.headline);
const by = new Map(A.runs.map((r) => [r.seed, r]));
let paired = 0, onlyA = 0, onlyB = 0;
for (const r of B.runs) { const q = by.get(r.seed); if (!q) continue; paired++; if (r.won && !q.won) onlyB++; else if (q.won && !r.won) onlyA++; }
const p = signTest(onlyA, onlyB);
const ab = { a, b, change: b.rate - a.rate, paired, onlyA, onlyB, p, beyondChance: p < 0.05 };
console.log(abLine(ab, 'empty Chronicle', 'veteran Chronicle', 'band'));
console.log(budgetLine(ab));
console.log(`args: ${A.args.join(' ')} | ${B.args.join(' ')}; stuck ${A.runs.filter((r) => r.stuck).length}/${B.runs.filter((r) => r.stuck).length}; errors ${A.runs.filter((r) => r.error).length}/${B.runs.filter((r) => r.error).length}; seconds ${A.seconds}/${B.seconds}`);
