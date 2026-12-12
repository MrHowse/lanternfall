// Stamp a copy of the site with the commit it was built from (roadmap group 12).
//   node tools/stamp-version.mjs <site dir> <commit sha> [date YYYY-MM-DD]
// Writes <dir>/src/version.js and <dir>/version.json. Run by
// .github/workflows/pages.yml on the copy it publishes, never on the
// repository itself (there src/version.js stays 'local').
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function stamp(dir, sha, date = new Date().toISOString().slice(0, 10)) {
  if (!/^[0-9a-f]{7,40}$/i.test(sha || '')) throw new Error(`not a commit sha: ${sha}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`not a date: ${date}`);
  const v = { id: sha.slice(0, 7).toLowerCase(), date };
  const file = join(dir, 'src', 'version.js');
  const text = readFileSync(file, 'utf8');
  const line = "export const VERSION = { id: 'local', date: null };";
  if (!text.includes(line)) throw new Error(`${file} no longer has the line to stamp: ${line}`);
  writeFileSync(file, text.replace(line, `export const VERSION = ${JSON.stringify(v)};`));
  writeFileSync(join(dir, 'version.json'), JSON.stringify(v) + '\n');
  return v;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, sha, date] = process.argv.slice(2);
  console.log('Stamped', JSON.stringify(stamp(dir, sha, date)));
}
