// Render icons/lantern.svg to icons/icon-192.png and icons/icon-512.png (the
// web manifest's icons; roadmap group 12, installable and offline), and to
// icons/apple-touch-icon.png: 180x180 and opaque on the page's #0b0e10, full
// bleed, because iOS draws transparent pixels black and rounds the corners
// itself (group 14). Run by hand after changing the SVG, then commit the PNGs:
//   node tools/render-icons.mjs
// Needs Playwright with its Chromium (not a dependency of the game).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) {
  console.error(e.message);
  console.error('This needs Playwright (npm i -g playwright, then npx playwright install chromium).');
  process.exit(1);
}
const svg = readFileSync(join(dir, 'lantern.svg'), 'utf8');
const browser = await chromium.launch();
const only = process.argv.slice(2); // e.g. apple-touch-icon.png: just that one
const jobs = [
  { file: 'icon-192.png', n: 192, bg: null },
  { file: 'icon-512.png', n: 512, bg: null },
  { file: 'apple-touch-icon.png', n: 180, bg: '#0b0e10', pad: 0.1 },
].filter((j) => !only.length || only.includes(j.file));
for (const { file, n, bg, pad = 0 } of jobs) {
  const page = await browser.newPage({ viewport: { width: n, height: n }, deviceScaleFactor: 1 });
  const m = Math.round(n * pad), s = n - 2 * m;
  await page.setContent(`<body style="margin:0;background:${bg || 'transparent'}"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${s}" height="${s}" style="display:block;margin:${m}px"></body>`);
  await page.waitForFunction(() => document.images[0].complete);
  await page.screenshot({ path: join(dir, file), omitBackground: !bg, clip: { x: 0, y: 0, width: n, height: n } });
  await page.close();
  console.log(`icons/${file}`);
}
await browser.close();
