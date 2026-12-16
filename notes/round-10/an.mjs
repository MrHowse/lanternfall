// node an.mjs X.json [Y.json ...]: headline figures; with --pair A.json B.json: paired comparison (B against A).
import fs from 'node:fs';
import { wilson, signTest } from '/tmp/claude-0/s/159947114261/scratchpad/r10/base/tools/sim.mjs';
const args = process.argv.slice(2);
const load = (f, half) => { const d = JSON.parse(fs.readFileSync(f)); return half === 'base' ? { ...d.base, args: d.args } : d; };
const pc = (x) => (100 * x).toFixed(1);
function figs(d, name) {
  const R = d.runs, H = d.headline;
  const won = R.filter((r) => r.won).length, n = R.length;
  const [lo, hi] = wilson(won, n);
  const hz = [];
  for (let k = 1; k <= 8; k++) {
    const reach = R.filter((r) => (r.deepest ?? r.depth) >= k).length;
    const died = R.filter((r) => !r.won && !r.stuck && !r.error && r.depth === k).length;
    hz.push(`${k}:${died}/${reach}=${pc(died / Math.max(1, reach))}%`);
  }
  const grisk = [3, 4, 5].map((k) => R.filter((r) => r.deathBy === 'Grisk Lampjaw' && r.depth === k).length);
  const dc = H.deathsByCause || {};
  console.log(`== ${name}: ${won}/${n} = ${pc(won / n)}% (95% ${pc(lo)}-${pc(hi)}); stuck ${R.filter((r) => r.stuck).length} errors ${R.filter((r) => r.error).length}; seconds ${d.seconds}`);
  console.log(`   hazards ${hz.join(' ')}`);
  console.log(`   Grisk kills d3/d4/d5 ${grisk.join('/')}; all Grisk ${dc['Grisk Lampjaw'] || 0}`);
  console.log(`   shambler ${dc['drowned shambler'] || 0}, hound ${dc['hollow hound'] || 0}, deep ogre ${dc['deep ogre'] || 0}, lamp-deaf ogre ${dc['lamp-deaf ogre'] || 0}, slinger ${dc['goblin slinger'] || 0}, goblin ${dc['tunnel goblin'] || 0}`);
  console.log(`   lamps/run ${H.lampsPerRun} (runs sum ${(R.reduce((s, r) => s + (r.lampsLit || 0), 0) / n).toFixed(3)}); dry at least once ${H.oilOut ?? R.filter((r) => r.oilOut).length}/${n} (${pc((H.oilOut ?? 0) / n)}%); oil-starved deaths ${H.oilStarved}; deep dry ${H.deepDry}/${H.deepReached}; median deepest ${H.deepestMedian}`);
  console.log(`   stuck: ${R.filter((r) => r.stuck).map((r) => r.seed + ' ' + r.stuck).join('; ') || 'none'}`);
}
function pair(A, B, nA, nB) {
  const by = new Map(A.runs.map((r) => [r.seed, r]));
  let n = 0, onlyA = 0, onlyB = 0, differ = 0;
  for (const r of B.runs) {
    const q = by.get(r.seed); if (!q) continue; n++;
    if (r.won && !q.won) onlyB++; else if (q.won && !r.won) onlyA++;
    if (JSON.stringify({ ...r }) !== JSON.stringify({ ...q })) differ++;
  }
  const d = (onlyB - onlyA) / n, se = Math.sqrt(Math.max(0, onlyA + onlyB - n * d * d)) / n;
  console.log(`-- ${nB} against ${nA}: paired ${n}; change ${d >= 0 ? '+' : ''}${pc(d)} pts (paired 95% ${pc(d - 1.96 * se)} to ${pc(d + 1.96 * se)}); only ${nA} ${onlyA}, only ${nB} ${onlyB}; sign test p=${signTest(onlyA, onlyB).toFixed(3)}; runs differing in any field ${differ}`);
}
if (args[0] === '--pair') { const [fa, fb, na, nb] = args.slice(1); const sp = (f) => f.split(':'); const [a, ha] = sp(fa), [b, hb] = sp(fb); pair(load(a, ha), load(b, hb), na || a, nb || b); }
else for (const f of args) { const [p, h] = f.split(':'); figs(load(p, h), f); }
