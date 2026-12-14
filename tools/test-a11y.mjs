#!/usr/bin/env node
// Keyboard and screen-reader checks in a real browser (the accessibility batch,
// round three): Tab stays inside an open sheet, closing a sheet gives focus back
// to what opened it, what happens while a sheet is open is still read out, the
// arrow keys' choice in the pack and shops is exposed, aiming is read out, and
// the Text and hints switches have names. The accessibility tree is Chromium's own.
// Needs Playwright and its Chromium; without them it says so and passes.
// Run with: node tools/test-a11y.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
let browser = null;
if (chromium) { try { browser = await chromium.launch(); } catch { browser = null; } }
if (!browser) { console.log('skip: Playwright or its Chromium is not installed here\n\n0 passed, 0 failed'); process.exit(0); }

// The checkout, served as the published site is.
const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  try { const body = await readFile(join(root, path || 'index.html')); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const URL0 = `http://127.0.0.1:${server.address().port}/index.html`;

let failed = 0, passed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
async function open() {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL0);
  await page.waitForFunction(() => window.lanternfall, null, { timeout: 30000 });
  return page;
}
// A new descent in town, with no sheet open.
const begin = (page, seed) => page.evaluate((seed) => { const ui = window.lanternfall; ui.newRun(seed); ui.closeModal(); ui.hideDistrictCard?.(true); }, seed);
// Where focus is: 'in <id>' inside the open sheet, 'out <id>' anywhere else.
const where = (page) => page.evaluate(() => { const a = document.activeElement; return (document.getElementById('sheet').contains(a) ? 'in ' : 'out ') + (a.id || a.tagName); });
const srLog = (page) => page.evaluate(() => document.getElementById('sr-log').textContent);
// Chromium's accessibility node for the first element matching `sel`.
async function ax(page, sel) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable'); await cdp.send('Accessibility.enable');
    const { root: doc } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.nodeId, selector: sel });
    assert.ok(nodeId, `${sel} is on the page`);
    const [n] = (await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false })).nodes;
    const prop = (k) => (n.properties || []).find((p) => p.name === k)?.value?.value;
    return { role: n.role?.value, name: n.name?.value, description: n.description?.value, ignored: n.ignored, live: prop('live'), pressed: prop('pressed') };
  } finally { await cdp.detach(); }
}
// Stand in a shop's doorway: after() opens it.
const enterShop = (page) => page.evaluate(() => {
  const ui = window.lanternfall, g = ui.game;
  const at = g.level.shops.find((s) => { const d = g.shopDef(s.id); return d && !d.board && !d.stash && g.shopStock(s.id).length; });
  g.player.gold = 5000; g.player.x = at.x; g.player.y = at.y; g.s.shop = at.id;
  ui.after();
  return document.querySelector('#sheet h2')?.textContent;
});

const page = await open();

await test('a11y-1: Tab and Shift+Tab stay in the dialog: Help on a later topic, the title after Import, a text field', async () => {
  await begin(page, 'a11y-trap');
  await page.keyboard.press('?'); await page.keyboard.press('3');
  assert.match(await where(page), /^in help-tab-/);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await where(page), 'in h-keys', 'Shift+Tab from the chosen topic goes round to the last button');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => { const a = document.activeElement; return a.getAttribute('aria-selected') === 'true' && a.tabIndex === 0; }), true,
    'Tab from the last button lands on the chosen topic, not one left out of the order');
  await page.keyboard.press('Escape');
  // The title, once Import has left its hidden file input in the sheet.
  await page.evaluate(() => window.lanternfall.showTitle());
  await Promise.all([page.waitForEvent('filechooser'), page.click('#t-import')]);
  assert.ok(await page.evaluate(() => !!document.querySelector('#sheet #t-file')), 'the hidden file input is in the sheet');
  const last = await page.evaluate(() => [...document.querySelectorAll('#sheet button:not([disabled])')].pop().id);
  await page.focus('#' + last); await page.keyboard.press('Tab');
  assert.equal(await where(page), 'in t-cont', 'Tab from the last button wraps to the first');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await where(page), 'in ' + last, 'Shift+Tab from the first wraps to the last');
  // The name field, first in the creation sheet.
  await page.evaluate(() => window.lanternfall.showCreate());
  await page.focus('#c-name'); await page.keyboard.press('Shift+Tab');
  assert.match(await where(page), /^in /, 'Shift+Tab from the name field stays in the sheet');
  await page.evaluate(() => window.lanternfall.closeModal());
});

await test('a11y-1: a scrolling box of text that Tab stops on does not cut the way round: the Chronicle\'s Monsters reaches Back', async () => {
  await begin(page, 'a11y-scroll');
  await page.keyboard.press(';'); await page.keyboard.press('5');
  const box = await page.evaluate(() => { const b = document.querySelector('#sheet .scrollbox'); return !!b && b.scrollHeight > b.clientHeight; });
  assert.ok(box, 'the Monsters tab has a box that scrolls');
  const seq = [];
  for (let i = 0; i < 12 && !seq.includes('in ch-back'); i++) { await page.keyboard.press('Tab'); seq.push(await where(page)); }
  assert.ok(seq.includes('in DIV'), `Tab stops on the scrolling box: ${seq.join(' > ')}`);
  assert.equal(seq.at(-1), 'in ch-back', `Tab goes on from the box to Back: ${seq.join(' > ')}`);
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.tab), 'codex', 'Shift+Tab from the box goes to the tab before it');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { if (!document.getElementById('modal').hidden) window.lanternfall.closeModal(); });
});

await test('a11y-2: closing a sheet gives focus back to the control that opened it, even a redrawn side-panel row', async () => {
  await begin(page, 'a11y-return');
  for (const act of ['inv', 'char']) {
    await page.focus(`#actions [data-act="${act}"]`); await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => !document.getElementById('modal').hidden), true, `${act} opens a sheet`);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.act), act, `focus is back on ${act} after Esc`);
  }
  await page.focus('#b-help'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  assert.equal(await where(page), 'out b-help');
  // A pack row in the side panel: the panel is drawn again while the sheet is open.
  const id = await page.evaluate(() => document.querySelector('#pack [data-item]').dataset.item);
  await page.focus(`#pack [data-item="${id}"]`); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => !document.getElementById('modal').hidden), true, 'the row opens its sheet');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.closest('#pack')?.querySelector?.('[data-item]') && document.activeElement.dataset.item), id);
  // Acting from the sheet closes it too, and the turn that passes draws the panel again.
  const pot = await page.evaluate(() => [...document.querySelectorAll('#pack [data-item]')].find((b) => /potion/.test(b.textContent))?.dataset.item);
  assert.ok(pot, 'a potion in the pack');
  await page.focus(`#pack [data-item="${pot}"]`); await page.keyboard.press('Enter');
  const turn = await page.evaluate(() => window.lanternfall.game.s.turn);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate((t) => document.getElementById('modal').hidden && window.lanternfall.game.s.turn > t, turn), true, 'Enter drank it and closed the sheet');
  assert.equal(await page.evaluate(() => document.activeElement.closest('#pack') && document.activeElement.dataset.item), pot, 'focus is on the potion\'s row after drinking');
  const gear = await page.evaluate(() => document.querySelector('#gear [data-item]').dataset.item);
  await page.focus(`#gear [data-item="${gear}"]`); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.closest('#pack') && document.activeElement.dataset.item), gear, 'focus follows a removed piece into the pack');
  // Dropped: the row is gone, so its neighbour has focus.
  await page.focus(`#pack [data-item="${gear}"]`); await page.keyboard.press('Enter'); await page.keyboard.press('Shift+D');
  assert.equal(await page.evaluate((id) => document.getElementById('modal').hidden && !document.querySelector(`#pack [data-item="${id}"]`), gear), true, 'D dropped it');
  assert.ok(await page.evaluate(() => document.activeElement.closest('#pack') && document.activeElement.dataset.item), 'focus is on a row beside the dropped one');
  // Enter that closes a sheet does not also press the button focus went back to.
  await page.focus('#actions [data-act="char"]'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.getElementById('modal').hidden), true, 'Enter closed the character sheet and did not open it again');
});

await test('a11y-3: what happens in a shop reaches the live region, which a sheet does not make inert', async () => {
  await begin(page, 'a11y-shop');
  assert.ok(await enterShop(page), 'the shop is open');
  assert.equal(await page.evaluate(() => document.getElementById('app').inert && !document.getElementById('app').contains(document.getElementById('sr-log'))), true);
  const node = await ax(page, '#sr-log');
  assert.equal(node.ignored, false, 'the live region is exposed while the sheet is open');
  assert.equal(node.live, 'polite');
  await page.keyboard.press('Enter');
  assert.match(await srLog(page), /^You buy /);
  await page.keyboard.press('Escape');
});

await test('a11y-4: the arrow keys\' choice is told: the pack\'s button names the item, a shop reads it out', async () => {
  await begin(page, 'a11y-choice');
  await page.keyboard.press('i');
  const pack = async () => [await ax(page, '#i-use'), await page.evaluate(() => document.getElementById('i-sel').textContent)];
  const [b1, n1] = await pack();
  assert.equal(b1.description, n1, 'the focused button is described by the chosen item');
  await page.keyboard.press('ArrowDown');
  const [b2, n2] = await pack();
  assert.notEqual(n2, n1);
  assert.equal(b2.description, n2);
  assert.equal(await where(page), 'in i-use');
  await page.keyboard.press('Escape');
  await enterShop(page);
  await page.keyboard.press('ArrowDown');
  const chosen = await page.evaluate(() => document.querySelector('#sheet .detail h3').textContent.slice(1));
  assert.match(await srLog(page), new RegExp(`^${chosen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, Buy `), 'a shelf item is read out with its price');
  await page.keyboard.press('ArrowRight');
  assert.match(await srLog(page), /^Your pack\. .+, /, 'switching lists says which');
  await page.keyboard.press('Escape');
});

await test('a11y-5: aiming reads out the warning, how to aim and what the aim is on', async () => {
  await begin(page, 'a11y-aim');
  const pot = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, p = g.player;
    g.enterLevel(1); g.s.monsters = [];
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => g.isFree(x, y));
    g.spawn('rat', spot[0], spot[1], {});
    g.afterMove(); ui.after(); ui.closeModal(); ui.hideDistrictCard?.(true);
    return 'abcdefghijklmnopqrstuvwxyz'[p.inv.indexOf(p.inv.find((it) => g.idef(it).kind === 'potion'))];
  });
  await page.keyboard.press('t'); await page.keyboard.press(pot);
  assert.match(await srLog(page), /^Careful: the splash will reach you! .*Aim: cave rat, 1 \w+, \w+\.$/, 'the warning and the target');
  // Off the rat and out of the splash: how to aim is said once, then only where the aim is.
  let lines = [];
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+ArrowUp'); lines.push(await srLog(page)); }
  assert.ok(lines.some((l) => /^Throw .*Esc cancels\. Aim: /.test(l)), 'how to aim, once the warning is gone');
  assert.match(lines[lines.length - 1], /^Aim: \d+ [a-z-]+\.$/);
  assert.equal((await ax(page, '#sr-log')).ignored, false);
  await page.keyboard.press('Escape');
});

await test('a11y-6: the Hints and The guide switches are named for their setting', async () => {
  await page.evaluate(() => window.lanternfall.showReading());
  const h = await ax(page, '#rd-hints'), gd = await ax(page, '#rd-guide');
  assert.equal(h.name, 'Hints'); assert.equal(gd.name, 'The guide');
  assert.ok(['true', 'false'].includes(String(h.pressed)), 'still a toggle button');
  await page.click('#rd-hints');
  assert.equal((await ax(page, '#rd-hints')).name, 'Hints', 'named the same when off');
  await page.click('#rd-hints');
  await page.evaluate(() => window.lanternfall.closeModal());
});

await test('no page errors', () => { assert.deepEqual(errors, []); });

await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
