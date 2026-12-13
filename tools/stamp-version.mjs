// Stamp a copy of the site with the commit it was built from (roadmap group 12).
//   node tools/stamp-version.mjs <site dir> <commit sha> [date YYYY-MM-DD]
// Writes <dir>/src/version.js and <dir>/version.json, stamps the service
// worker's version line in <dir>/sw.js, and writes <dir>/precache.json: the
// files the service worker keeps for playing offline (precacheList below).
// Run by .github/workflows/pages.yml on the copy it publishes, never on the
// repository itself (there src/version.js and sw.js stay 'local', and no
// precache.json exists, so a copy you run yourself has no service worker).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const VERSION_LINE = "export const VERSION = { id: 'local', date: null };";
export const SW_LINE = "const VERSION = 'local';";

// Never kept for offline play: the tools and tests, the modding exercises, the
// workflows and other dot files, the docs (*.md), package.json, and the files the service worker
// always asks the network for (version.json, sw.js itself, precache.json).
const SKIP_TOP = new Set(['tools', 'exercises', 'node_modules', 'package.json', 'version.json', 'sw.js', 'precache.json']);

// Every file under dir the site needs, as paths relative to it ('/'-separated), sorted.
export function precacheList(dir) {
  const out = [];
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.name.startsWith('.') || (!rel && SKIP_TOP.has(e.name))) continue;
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && !e.name.endsWith('.md')) out.push(p);
    }
  };
  walk('');
  return out.sort();
}

export function stamp(dir, sha, date = new Date().toISOString().slice(0, 10)) {
  if (!/^[0-9a-f]{7,40}$/i.test(sha || '')) throw new Error(`not a commit sha: ${sha}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`not a date: ${date}`);
  const v = { id: sha.slice(0, 7).toLowerCase(), date };
  // Check both lines before writing anything, so a failure leaves the copy unstamped.
  const file = join(dir, 'src', 'version.js'), swFile = join(dir, 'sw.js');
  const text = readFileSync(file, 'utf8');
  if (!text.includes(VERSION_LINE)) throw new Error(`${file} no longer has the line to stamp: ${VERSION_LINE}`);
  const sw = readFileSync(swFile, 'utf8');
  if (!sw.includes(SW_LINE)) throw new Error(`${swFile} no longer has the line to stamp: ${SW_LINE}`);
  writeFileSync(file, text.replace(VERSION_LINE, `export const VERSION = ${JSON.stringify(v)};`));
  writeFileSync(join(dir, 'version.json'), JSON.stringify(v) + '\n');
  writeFileSync(swFile, sw.replace(SW_LINE, `const VERSION = ${JSON.stringify(v.id)};`));
  writeFileSync(join(dir, 'precache.json'), JSON.stringify({ version: v.id, files: precacheList(dir) }, null, 1) + '\n');
  return v;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, sha, date] = process.argv.slice(2);
  console.log('Stamped', JSON.stringify(stamp(dir, sha, date)));
}
