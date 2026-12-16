// node stats.mjs NEW OLD [label] [--by-calling]
// NEW/OLD: file.json (its .runs) or file.json:base (its .base.runs). Paired by seed+calling.
import { readFileSync } from 'node:fs';
const load = (spec) => { const [f, part] = spec.split(':'); const j = JSON.parse(readFileSync(f, 'utf8')); const runs = part === 'base' ? j.base.runs : (j.runs || j); return runs; };
const wil = (k, n, z = 1.96) => { if (!n) return [0, 0]; const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [(c - h) * 100, (c + h) * 100]; };
const sign = (a, b) => { const n = a + b; if (!n) return 1; const k = Math.min(a, b); let c = 1, s = 0; const pmf = []; for (let i = 0; i <= n; i++) { pmf.push(c / 2 ** n); c = c * (n - i) / (i + 1); } const pk = pmf[k]; for (const v of pmf) if (v <= pk * (1 + 1e-9)) s += v; return Math.min(1, s); };
const args = process.argv.slice(2), by = args.includes('--by-calling'), pos = args.filter((a) => !a.startsWith('--'));
const [an, bn, label = ''] = pos; const A = load(an), B = load(bn);
function cmp(A, B, label) {
  const m = new Map(B.map((r) => [r.seed + '|' + r.calling, r]));
  let n = 0, wa = 0, wb = 0, oa = 0, ob = 0, da = 0, db = 0, dp = 0, sh = 0, r15a = 0, r15b = 0, sa = 0, sb = 0, ea = 0, eb = 0, same = 0;
  for (const ra of A) { const rb = m.get(ra.seed + '|' + ra.calling); if (!rb) continue; n++;
    wa += ra.won; wb += rb.won; if (ra.won && !rb.won) oa++; if (rb.won && !ra.won) ob++;
    const xa = ra.deepest ?? ra.depth, xb = rb.deepest ?? rb.depth; da += xa; db += xb; if (xa > xb) dp++; else if (xa < xb) sh++;
    r15a += xa >= 15; r15b += xb >= 15; sa += !!ra.stuck; sb += !!rb.stuck; ea += !!ra.error; eb += !!rb.error;
    if (ra.won === rb.won && ra.turn === rb.turn && ra.deathBy === rb.deathBy) same++; }
  const f = (k) => `${(k / n * 100).toFixed(1)}% (${k}/${n}, 95% ${wil(k, n).map((x) => x.toFixed(1)).join('-')}%)`;
  const ch = (wa - wb) / n * 100;
  return `${label}: new ${f(wa)} | old ${f(wb)} | change ${ch >= 0 ? '+' : ''}${ch.toFixed(1)} pts | only new ${oa}, only old ${ob}, sign p=${sign(oa, ob).toFixed(3)} | deepest ${(da / n).toFixed(2)} vs ${(db / n).toFixed(2)} (new deeper ${dp}, shallower ${sh}, p=${sign(dp, sh).toFixed(3)}) | reached15 ${r15a} vs ${r15b} | stuck ${sa}/${sb} errors ${ea}/${eb} | identical-ending ${same}`;
}
console.log(cmp(A, B, label || `${an} vs ${bn}`));
if (by) for (const c of [...new Set(A.map((r) => r.calling))].sort()) console.log('  ' + cmp(A.filter((r) => r.calling === c), B.filter((r) => r.calling === c), c.padEnd(12)));
