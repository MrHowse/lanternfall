// Render icons/lantern.svg to icons/icon-192.png and icons/icon-512.png (the
// web manifest's icons; roadmap group 12, installable and offline). Run by hand
// after changing the SVG, then commit the PNGs:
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
for (const n of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: n, height: n }, deviceScaleFactor: 1 });
  await page.setContent(`<body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${n}" height="${n}" style="display:block"></body>`);
  await page.waitForFunction(() => document.images[0].complete);
  await page.screenshot({ path: join(dir, `icon-${n}.png`), omitBackground: true, clip: { x: 0, y: 0, width: n, height: n } });
  await page.close();
  console.log(`icons/icon-${n}.png`);
}
await browser.close();
