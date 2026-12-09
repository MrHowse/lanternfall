// Runs tools/test.mjs and every tools/test-*.mjs, each in its own Node process,
// several at once (one per CPU by default).
//
//   node tools/test-all.mjs [--jobs N] [--timeout S] [name ...]
//
// --jobs N     how many files run at once (default: the CPU count; --jobs 1 runs
//              them one after another, the old way)
// --timeout S  seconds a file may take before it is killed and counted as a
//              failure, its output so far printed under TIMEOUT (default 600)
// name ...   only the files whose names contain one of these (e.g. lamps tools)
//
// Each file's output is held back and printed in one piece when that file
// finishes, so the blocks never interleave. A failing file is marked FAIL in
// its header and named again in the last line. The exit code is non-zero if
// any file fails. The files share nothing on disk (each one's localStorage
// stand-in lives in its own process), so the order they finish in does not matter.
// A 'started' line goes out as each file begins, so a hung file can be named.
import { readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import * as os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const ji = args.indexOf('--jobs');
const cpuCount = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
const jobs = Math.max(1, ji >= 0 ? Number(args[ji + 1]) || 1 : cpuCount);
const ti = args.indexOf('--timeout');
export const DEFAULT_TIMEOUT_S = 600;
const timeoutS = ti >= 0 ? Number(args[ti + 1]) || DEFAULT_TIMEOUT_S : DEFAULT_TIMEOUT_S;
const only = args.filter((a, i) => !a.startsWith('--') && !(ji >= 0 && i === ji + 1) && !(ti >= 0 && i === ti + 1));

export const testFiles = (names = []) => ['test.mjs', ...readdirSync(dir).filter((f) => /^test-.+\.mjs$/.test(f) && f !== 'test-all.mjs').sort()]
  .filter((f) => !names.length || names.some((n) => f.includes(n)));

// Run one file (a path in tools/, or any script given by full path). After
// `timeoutMs` it is killed (SIGKILL) and comes back failed with timedOut set.
export function runFile(f, timeoutMs = DEFAULT_TIMEOUT_S * 1000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const ch = spawn(process.execPath, [f.startsWith('/') ? f : join(dir, f)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', timedOut = false, done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); resolve({ f, out, secs: (Date.now() - t0) / 1000, timedOut, ...r }); };
    const timer = setTimeout(() => { timedOut = true; ch.kill('SIGKILL'); }, timeoutMs);
    ch.stdout.on('data', (d) => { out += d; });
    ch.stderr.on('data', (d) => { out += d; });
    ch.on('close', (code, signal) => finish({ ok: code === 0 && !timedOut, code: timedOut ? 'TIMEOUT' : code ?? signal }));
    ch.on('error', (e) => finish({ ok: false, code: e.message }));
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const files = testFiles(only);
  if (!files.length) { console.error(`No test files match ${only.join(', ')}`); process.exit(2); }
  const t0 = Date.now();
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const f = files[next++];
      console.log(`started ${f}`);
      const r = await runFile(f, timeoutS * 1000);
      results.push(r);
      console.log(`\n=== ${r.f} ${r.ok ? '' : r.timedOut ? `FAIL (TIMEOUT after ${timeoutS}s; its output so far follows) ` : `FAIL (exit ${r.code}) `}(${r.secs.toFixed(1)}s) ===`);
      process.stdout.write(r.out.endsWith('\n') || !r.out ? r.out : r.out + '\n');
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, files.length) }, worker));
  const failed = results.filter((r) => !r.ok).map((r) => r.f).sort();
  console.log(`\n${files.length - failed.length}/${files.length} test files passed in ${((Date.now() - t0) / 1000).toFixed(1)}s (${Math.min(jobs, files.length)} at once)${failed.length ? `; FAILED: ${failed.join(', ')}` : ''}`);
  if (failed.length) process.exitCode = 1;
}
