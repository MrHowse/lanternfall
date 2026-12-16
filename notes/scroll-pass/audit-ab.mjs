// node ab.mjs new.json[:field[:lo-hi]] old.json[:field[:lo-hi]] label
import { readFileSync } from 'node:fs';
const D = '/tmp/claude-0/s/159947114261/scratchpad/scrolls/m/';
const load = (spec) => { const [f, field = 'runs', rng] = spec.split(':'); const j = JSON.parse(readFileSync(D + f, 'utf8'));
  let runs = field === 'base' ? j.base.runs : j.runs; if (rng) { const [lo, hi] = rng.split('-').map(Number); runs = runs.filter(r => { const n = +r.seed.split('-').pop(); return n >= lo && n <= hi; }); }
  const m = new Map(); for (const r of runs) m.set(r.seed + '|' + r.calling, r); return m; };
const wil = (k, n, z = 1.96) => { const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [(c - h) * 100, (c + h) * 100]; };
const sign = (a, b) => { const n = a + b, k = Math.min(a, b); if (!n) return 1; let s = 0, c = 1; for (let i = 0; i <= k; i++) { s += c; c = c * (n - i) / (i + 1); } return Math.min(1, 2 * s / 2 ** n); };
const [a, b, label] = process.argv.slice(2); const A = load(a), B = load(b);
let n = 0, wa = 0, wb = 0, oa = 0, ob = 0, miss = 0, same = 0, st = 0, er = 0;
for (const [k, ra] of A) { const rb = B.get(k); if (!rb) { miss++; continue; } n++; wa += !!ra.won; wb += !!rb.won; if (ra.won && !rb.won) oa++; if (rb.won && !ra.won) ob++;
  if (ra.won === rb.won && ra.deepest === rb.deepest && ra.turn === rb.turn) same++; st += !!ra.stuck + !!rb.stuck; er += !!ra.error + !!rb.error; }
const f = (k) => `${(k / n * 100).toFixed(1)}% (${k}/${n}, ${wil(k, n).map(x => x.toFixed(1)).join('-')})`;
console.log(`${label}: new ${f(wa)} | old ${f(wb)} | ${((wa - wb) / n * 100).toFixed(1)} | ${oa} vs ${ob} p=${sign(oa, ob).toFixed(3)} | same-ending ${same} | stuck ${st} err ${er} | unpaired ${miss} (sizes ${A.size}/${B.size})`);
