// Runs tools/test.mjs and then every tools/test-*.mjs, each in its own Node process.
// Usage: node tools/test-all.mjs   (exit code is non-zero if any file fails)
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const files = ['test.mjs', ...readdirSync(dir).filter((f) => /^test-.+\.mjs$/.test(f) && f !== 'test-all.mjs').sort()];
const failed = [];
for (const f of files) {
  console.log(`\n=== ${f} ===`);
  const r = spawnSync(process.execPath, [join(dir, f)], { stdio: 'inherit' });
  if (r.status !== 0) failed.push(f);
}
console.log(`\n${files.length - failed.length}/${files.length} test files passed${failed.length ? `; failed: ${failed.join(', ')}` : ''}`);
if (failed.length) process.exitCode = 1;
