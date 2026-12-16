#!/usr/bin/env node
// Keyboard and screen-reader checks in a real browser (the accessibility batch,
// round three): Tab stays inside an open sheet, closing a sheet gives focus back
// to what opened it, what happens while a sheet is open is still read out, the
// arrow keys' choice in the pack and shops is exposed, aiming is read out, and
// the Text and hints switches have names; then (part two) contrast, the dial's
// focus ring, choice sheets that open on the dialog, Enter on the title, words
// for a monster's health bar and the title picture hidden. The accessibility tree is Chromium's own.
// Needs Playwright and its Chromium; without them it says so and passes.
// Run with: node tools/test-a11y.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

let chromium = null, devices = {};
try { ({ chromium, devices } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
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
    return { role: n.role?.value, name: n.name?.value, description: n.description?.value, ignored: n.ignored, live: prop('live'), pressed: prop('pressed'), expanded: prop('expanded') };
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
  assert.match(lines[lines.length - 1], /^Aim: \d+ [a-z-]+(, \d+ [a-z]+)?\.( It stops at .+\.| Blocked: .+)?$/);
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

// WCAG contrast of an element's text over what is behind it: its colour, faded by
// its own and its ancestors' opacity, over the first solid background up the tree.
// `over` lightens that background first (a stripe drawn over a Shaft band).
const contrast = (page, sel, over = 0) => page.evaluate(([sel, over]) => {
  const rgb = (c) => { const p = c.match(/[\d.]+/g).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const mix = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));
  const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  return [...document.querySelectorAll(sel)].map((el) => {
    let op = 1, bg = null;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e); op *= Number(cs.opacity);
      const b = rgb(cs.backgroundColor); if (!bg && b[3] === 1) bg = b;
    }
    bg = mix([255, 255, 255], bg || [11, 14, 16], over);
    const c = rgb(getComputedStyle(el).color), fg = mix(c, bg, c[3] * op);
    const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    return { text: el.textContent.trim(), ratio: (hi + 0.05) / (lo + 0.05) };
  });
}, [sel, over]);

await test('a11y-7: older log lines of every colour, the repeat count and the Shaft\'s "not yet" keep 4.5:1', async () => {
  await begin(page, 'a11y-contrast');
  const kinds = await page.evaluate(() => {
    const ks = new Set();
    for (const sh of document.styleSheets) { let rules = []; try { rules = [...sh.cssRules]; } catch { /* another origin */ } for (const r of rules) for (const m of (r.selectorText || '').matchAll(/\.c-([a-z]+)/g)) ks.add(m[1]); }
    const g = window.lanternfall.game;
    for (const k of ks) g.msg(`Sample ${k} line`, k);
    g.msg('Again', 'dim'); g.msg('Again', 'dim');
    window.lanternfall.after();
    return [...ks];
  });
  assert.ok(kinds.length >= 15, `the log's colours: ${kinds}`);
  for (let i = 0; i < 4; i++) await page.keyboard.press('.');
  const old = await contrast(page, '#log p.old');
  for (const k of kinds) assert.ok(old.some((r) => r.text === `Sample ${k} line`), `the ${k} line has faded`);
  for (const r of [...old, ...await contrast(page, '#log .n')]) assert.ok(r.ratio >= 4.5, `"${r.text}" is ${r.ratio.toFixed(2)}:1`);
  // The phone's log sheet (the sweep's src/ui-touch.js showLogSheet) fades older lines as the side log does (merge review).
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.lanternfall.showLogSheet());
  const sheetOld = await contrast(page, '#sheet .log-sheet p.old');
  for (const k of kinds) assert.ok(sheetOld.some((r) => r.text === `Sample ${k} line`), `the ${k} line has faded in the log sheet`);
  for (const r of [...sheetOld, ...await contrast(page, '#sheet .log-sheet .n')]) assert.ok(r.ratio >= 4.5, `log sheet: "${r.text}" is ${r.ratio.toFixed(2)}:1`);
  await page.evaluate(() => window.lanternfall.closeModal());
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.lanternfall.showChronicle(() => window.lanternfall.closeModal(), 'shaft'));
  const un = await contrast(page, '#sheet .shaft .st .pl.un', 6 / 255);
  assert.ok(un.length >= 10 && un.every((r) => r.text === 'not yet'), `the depths not reached: ${un.length}`);
  for (const r of un) assert.ok(r.ratio >= 4.5, `"not yet" is ${r.ratio.toFixed(2)}:1 on its band`);
  await page.evaluate(() => window.lanternfall.closeModal());
});

await test('a11y-8: every notch of the lantern dial, the current one too, shows focus', async () => {
  await begin(page, 'a11y-dial');
  const n = await page.evaluate(() => document.querySelectorAll('.lantern-gauge .lg-n').length);
  assert.equal(n, 4);
  let cur = 0;
  for (let i = 0; i < n; i++) {
    const look = () => page.evaluate((i) => { const b = document.querySelectorAll('.lantern-gauge .lg-n')[i], cs = getComputedStyle(b); return { cur: b.classList.contains('cur'), fv: b.matches(':focus-visible'), look: `${cs.outlineStyle} ${cs.outlineColor} ${cs.borderTopColor}` }; }, i);
    await page.evaluate(() => document.activeElement?.blur());
    const off = await look();
    await page.keyboard.press('Shift'); // a key, so focus shows as from the keyboard
    await page.evaluate((i) => document.querySelectorAll('.lantern-gauge .lg-n')[i].focus(), i);
    const on = await look();
    assert.equal(on.fv, true);
    assert.notEqual(on.look, off.look, `notch ${i + 1}${off.cur ? ' (current)' : ''} looks different focused`);
    assert.match(on.look, /^solid /, `notch ${i + 1} has a focus ring`);
    if (off.cur) cur++;
  }
  assert.equal(cur, 1, 'one of them is the current notch');
});

await test('a11y-9: a level-up and an altar\'s gifts open on the dialog, so Space (Wait) and Enter take nothing', async () => {
  await begin(page, 'a11y-perks');
  for (const key of [' ', 'Enter']) {
    await page.evaluate(() => { const g = window.lanternfall.game; while (!g.s.pendingPerks) g.gainXp(1); window.lanternfall.after(); });
    assert.equal(await page.evaluate(() => /^Level /.test(document.querySelector('#sheet h2')?.textContent || '')), true, 'the level-up sheet is open');
    assert.equal(await where(page), 'in sheet', 'focus is on the dialog, not the first perk');
    const taken = await page.evaluate(() => JSON.stringify(window.lanternfall.game.s.perksTaken));
    await page.keyboard.press(key);
    assert.equal(await page.evaluate((t) => !document.getElementById('modal').hidden && JSON.stringify(window.lanternfall.game.s.perksTaken) === t, taken), true, `${key === ' ' ? 'Space' : key} took no perk`);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('perk')), true, 'Tab reaches the first perk');
    await page.keyboard.press('1');
    assert.equal(await page.evaluate(() => document.getElementById('modal').hidden), true, 'the number key picks');
  }
  await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game;
    window.__chosen = [];
    g.choose = (i) => { window.__chosen.push(i); g.s.pendingChoice = null; };
    g.s.pendingChoice = { kind: 'altar', title: 'The altar', text: 'Choose a gift.', options: [{ name: 'Gift A', desc: 'a' }, { name: 'Gift B', desc: 'b' }] };
    ui.showChoice();
  });
  assert.equal(await where(page), 'in sheet');
  await page.keyboard.press(' ');
  assert.deepEqual(await page.evaluate(() => window.__chosen), [], 'Space chose nothing');
  await page.keyboard.press('2');
  assert.deepEqual(await page.evaluate(() => window.__chosen), [1]);
});

await test('a11y-10: Enter on the title, or in its Seed field, opens the creation sheet and does not also press Begin', async () => {
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    for (const seed of ['', 'a11y-seed']) {
      const p = await fresh.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(URL0);
      await p.waitForFunction(() => window.lanternfall && document.querySelector('#sheet h2')?.textContent === 'Lanternfall', null, { timeout: 30000 });
      if (seed) { await p.focus('#t-seed'); await p.keyboard.type(seed); }
      await p.keyboard.press('Enter');
      const s = await p.evaluate(() => ({ game: !!window.lanternfall.game, open: !document.getElementById('modal').hidden, h2: document.querySelector('#sheet h2')?.textContent, begin: !!document.querySelector('#sheet #c-first, #sheet #c-go') }));
      assert.deepEqual(s, { game: false, open: true, h2: seed ? `Seed ${seed}` : 'Your first descent', begin: true }, `Enter${seed ? ' in the Seed field' : ''} stops on the creation sheet`);
      await p.close();
    }
  } finally { await fresh.close(); }
});

await test('a11y-11: a monster\'s health in In sight has words, for a screen reader', async () => {
  await begin(page, 'a11y-hurt');
  await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, p = g.player;
    g.enterLevel(1); g.s.monsters = [];
    const spots = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => [p.x + dx, p.y + dy]).filter(([x, y]) => g.isFree(x, y));
    const a = g.spawn('rat', spots[0][0], spots[0][1], { asleep: true }), b = g.spawn('rat', spots[1][0], spots[1][1], { asleep: true });
    a.hp = 1; b.hp = b.maxHp;
    g.afterMove(); ui.after(); ui.closeModal(); ui.hideDistrictCard?.(true);
  });
  const names = [];
  for (const id of await page.evaluate(() => [...document.querySelectorAll('#sight [data-mon]')].map((b) => b.dataset.mon))) names.push((await ax(page, `#sight [data-mon="${id}"]`)).name);
  assert.deepEqual(names.map((n) => n.match(/\((.+)\)/)?.[1]).sort(), ['badly hurt', 'unhurt'], `the rows: ${names.join(' | ')}`);
  assert.match(names.find((n) => /badly/.test(n)), /^r cave rat \(badly hurt\) /);
});

await test('a11y-12: the title\'s picture is hidden from screen readers', async () => {
  await page.evaluate(() => window.lanternfall.showTitle());
  assert.equal((await ax(page, '#sheet .title-art')).ignored, true);
  await page.evaluate(() => window.lanternfall.closeModal());
});

// A keypad digit with NumLock on, as Chromium reports it: key '2', code 'Numpad2' (Playwright's own Numpad2 sends ArrowDown).
async function keypad(page, n) {
  const cdp = await page.context().newCDPSession(page);
  const ev = { key: String(n), code: `Numpad${n}`, text: String(n), unmodifiedText: String(n), windowsVirtualKeyCode: 0x60 + n, location: 3, isKeypad: true };
  try { await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...ev }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...ev }); } finally { await cdp.detach(); }
}
const tipShown = (page) => page.evaluate(() => { const t = document.getElementById('hud-tip'); return t && !t.hidden ? t.textContent : null; });

await test('a11y-1 (round five): a side-panel row, bar or dial notch keeps focus as the same element turn after turn: no new focus, tooltip or announcement, and Esc still opens the menu', async () => {
  await begin(page, 'a11y5-keep');
  await page.evaluate(() => { window.__fi = 0; document.addEventListener('focusin', () => window.__fi++); });
  // Tab (not .focus(), so the tooltip shows as for a keyboard player) to the first worn-gear row.
  for (let i = 0; i < 80 && !(await page.evaluate(() => !!document.activeElement.closest('#gear [data-item]'))); i++) await page.keyboard.press('Tab');
  assert.ok(await tipShown(page), 'the row\'s tooltip shows on Tab');
  await page.evaluate(() => { window.__fi = 0; window.__el = document.activeElement; });
  for (let i = 0; i < 3; i++) await page.keyboard.press('.');
  assert.deepEqual(await page.evaluate(() => ({ fi: window.__fi, same: document.activeElement === window.__el, turn: window.lanternfall.game.s.turn })), { fi: 0, same: true, turn: 3 }, 'three waits: no new focus, the same row');
  assert.equal(await tipShown(page), null, 'the tooltip goes once you act, and does not come back each turn');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => !document.getElementById('modal').hidden), true, 'Esc opens the menu at the first press');
  await page.keyboard.press('Escape');
  // Below, the gauge changes every turn as the oil burns: the focused notch is brought up to date in place.
  await page.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.enterLevel(1); g.s.monsters = []; g.afterMove(); ui.after(); ui.closeModal(); ui.hideDistrictCard?.(true); });
  await page.focus('#side-blocks [data-dial].cur');
  await page.evaluate(() => { window.__fi = 0; window.__el = document.activeElement; });
  for (let i = 0; i < 4; i++) await page.keyboard.press('.');
  const n = await page.evaluate(() => ({ fi: window.__fi, same: document.activeElement === window.__el, shown: document.querySelector('#side-blocks .bar.oil b span:last-child').textContent.split(' ')[0], oil: String(Math.ceil(window.lanternfall.game.player.oil)), tip: document.activeElement.getAttribute('aria-description') }));
  assert.deepEqual({ fi: n.fi, same: n.same }, { fi: 0, same: true }, 'the notch keeps focus as the same element');
  assert.equal(n.shown, n.oil, 'the oil shown is up to date');
  assert.match(n.tip, new RegExp(`About ${n.oil} turns`), 'the notch\'s description is up to date');
  // A row that really goes: focus moves to its neighbour, without the tooltip.
  // A new descent after this one: focus does not go back into the side panel.
  await page.focus('#pack [data-item]');
  await page.evaluate(() => { const ui = window.lanternfall; ui.showMenu?.() ?? ui.openModal('<h2>x</h2><button>x</button>', () => {}); ui.newRun('a11y5-next'); });
  assert.equal(await page.evaluate(() => !!document.getElementById('side').contains(document.activeElement)), false, 'focus is not carried into the new descent\'s side panel');
  await page.evaluate(() => { window.lanternfall.closeModal(); window.lanternfall.hideDistrictCard?.(true); });
});

await test('a11y-2 (round five): a numpad key with NumLock on picks no perk, gift, service, contract or ring hand', async () => {
  await begin(page, 'a11y5-numpad');
  await page.evaluate(() => { const g = window.lanternfall.game; while (!g.s.pendingPerks) g.gainXp(1); window.lanternfall.after(); });
  const taken = await page.evaluate(() => JSON.stringify(window.lanternfall.game.s.perksTaken));
  await keypad(page, 2);
  assert.equal(await page.evaluate((t) => !document.getElementById('modal').hidden && JSON.stringify(window.lanternfall.game.s.perksTaken) === t, taken), true, 'numpad 2 took no perk');
  await page.keyboard.press('2');
  assert.equal(await page.evaluate(() => document.getElementById('modal').hidden), true, 'the digit key still picks');
  await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game;
    window.__chosen = [];
    g.choose = (i) => { window.__chosen.push(i); g.s.pendingChoice = null; };
    g.s.pendingChoice = { kind: 'altar', title: 'The altar', text: 'Choose a gift.', options: [{ name: 'Gift A', desc: 'a' }, { name: 'Gift B', desc: 'b' }] };
    ui.showChoice();
  });
  await keypad(page, 1);
  assert.deepEqual(await page.evaluate(() => window.__chosen), [], 'numpad 1 chose no gift');
  await page.keyboard.press('1');
  assert.deepEqual(await page.evaluate(() => window.__chosen), [0]);
  // A shop's service.
  await begin(page, 'a11y5-numpad-shop');
  const svc = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game;
    const at = g.level.shops.find((s) => (g.shopDef(s.id)?.services || []).length && !g.shopDef(s.id).board);
    g.player.gold = 5000; g.player.oil = 100; g.player.x = at.x; g.player.y = at.y; g.s.shop = at.id;
    ui.after();
    return { gold: g.player.gold, oil: g.player.oil, h2: document.querySelector('#sheet h2')?.textContent };
  });
  assert.ok(svc.h2, 'a shop with a service is open');
  for (const k of [1, 2, 3]) await keypad(page, k);
  assert.deepEqual(await page.evaluate(() => ({ gold: window.lanternfall.game.player.gold, oil: window.lanternfall.game.player.oil })), { gold: svc.gold, oil: svc.oil }, 'the numpad paid for nothing');
  await page.keyboard.press('Escape');
  // The Ledger board.
  const offers = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game;
    const at = g.level.shops.find((s) => g.shopDef(s.id)?.board);
    g.player.x = at.x; g.player.y = at.y; g.s.shop = at.id; ui.after();
    return g.bounties().offers.length;
  });
  assert.ok(offers > 0, 'the board has offers');
  await keypad(page, 1);
  assert.equal(await page.evaluate(() => window.lanternfall.game.bounties().active.length), 0, 'numpad 1 took no contract');
  await page.keyboard.press('Escape');
  // The choice of hand for a third ring.
  const ring = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, p = g.player;
    const ids = Object.keys(ui.reg.item).filter((k) => ui.reg.item[k].kind === 'ring').slice(0, 3);
    const made = ids.map((id) => { const it = g.makeItem(id, { cursed: false }); p.inv.push(it); g.identify(id); return it; });
    g.toggleEquip(made[0].id); g.toggleEquip(made[1].id);
    ui.closeModal();
    return { asked: ui.askRingSlot(made[2]), worn: JSON.stringify(p.equip) };
  });
  assert.equal(ring.asked, true, 'the sheet asks which hand');
  await keypad(page, 1);
  assert.equal(await page.evaluate((w) => !document.getElementById('modal').hidden && JSON.stringify(window.lanternfall.game.player.equip) === w, ring.worn), true, 'numpad 1 swapped no ring');
  await page.keyboard.press('Escape');
});

await test('a11y-3 (round five): a shop reads out the chosen item when it opens and when a buy moves the choice', async () => {
  await begin(page, 'a11y5-shopsay');
  await enterShop(page);
  const chosen = () => page.evaluate(() => document.querySelector('#sheet .detail h3').textContent.slice(1));
  const first = await chosen();
  const said = await srLog(page);
  assert.ok(said.includes(`${first}, Buy `), `walking in names the chosen item: ${said}`);
  assert.ok(said.length > `${first}, Buy `.length + 12, 'after the greeting');
  // Buy until the choice moves to another item: that one is named after the buy.
  // (The shelf's first item is a stack: the choice stays on it until the last is bought.)
  const chosenId = () => page.evaluate(() => { const g = window.lanternfall.game, r = document.querySelector('#sheet .trade .row.sel'); return r.dataset.side === 'left' ? g.shopStock(g.s.shop)[Number(r.dataset.i)]?.id : null; });
  const id0 = await chosenId();
  let moved = false;
  for (let i = 0; i < 16 && !moved; i++) {
    await page.keyboard.press('Enter');
    const now = await chosen(), line = await srLog(page);
    assert.match(line, /^You buy /, 'what happened first');
    moved = (await chosenId()) !== id0;
    if (moved) assert.ok(line.includes(`${now}, Buy `), `then the new choice: ${line}`);
    else assert.ok(!line.includes(', Buy '), `the same choice is not said again: ${line}`);
  }
  assert.ok(moved, 'the choice moved on');
  await page.keyboard.press('Escape');
});

await test('a11y-4, a11y-5 (round five): every aimed tile is said, and what the throw will hit or where it stops', async () => {
  await begin(page, 'a11y5-aim');
  const pot = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, p = g.player, lv = g.level;
    g.enterLevel(1); g.s.monsters = [];
    // Open floor round you, a rat 2 east and a goblin 4 east in line.
    const L = g.level;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -2; dx <= 6; dx++) { const x = p.x + dx, y = p.y + dy; if (x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1) L.tiles[y * L.w + x] = 1; }
    g.spawn('rat', p.x + 2, p.y, { asleep: true }); g.spawn('goblin', p.x + 4, p.y, { asleep: true });
    g.afterMove(); ui.after(); ui.closeModal(); ui.hideDistrictCard?.(true);
    return 'abcdefghijklmnopqrstuvwxyz'[p.inv.indexOf(p.inv.find((it) => g.idef(it).kind === 'potion'))];
  });
  assert.equal(await page.evaluate(() => window.lanternfall.game.level.tiles[0] !== undefined), true);
  await page.keyboard.press('t'); await page.keyboard.press(pot);
  assert.match(await srLog(page), /Aim: cave rat, 2 east, asleep\.$/);
  await page.keyboard.press('Tab');
  assert.match(await srLog(page), /^Aim: tunnel goblin, 4 east, asleep\. It stops at cave rat, 2 east, asleep\.$/, 'the throw stops at the rat');
  await page.keyboard.press('ArrowDown');
  const a = await srLog(page);
  assert.match(a, /^Aim: 4 east, 1 south\./, 'an aim off the compass lines is exact');
  await page.keyboard.press('ArrowDown');
  const b = await srLog(page);
  assert.match(b, /^Aim: 4 east, 2 south\./);
  await page.keyboard.press('ArrowUp');
  assert.equal(await srLog(page), a, 'back up: said again');
  await page.keyboard.press('Escape');
  // A wall beside you: the aim says nothing can go that way.
  await page.evaluate(() => { const ui = window.lanternfall, g = ui.game, p = g.player, L = g.level; L.tiles[p.y * L.w + p.x + 1] = 0; g.s.monsters = []; g.afterMove(); ui.after(); });
  await page.keyboard.press('t'); await page.keyboard.press(pot);
  await page.evaluate(() => { const ui = window.lanternfall, p = ui.game.player; ui.setTarget(p.x + 1, p.y); }); // the aim from 1 east (the sweep's default aim starts further off)
  await page.keyboard.press('ArrowRight');
  assert.match(await srLog(page), /^Aim: 2 east\. Blocked: nothing can go that way\.$/);
  await page.keyboard.press('Escape');
});

await test('a11y-5 (round five, review): a bolt spell aimed past a nearer monster says where it stops', async () => {
  await page.evaluate(() => {
    const ui = window.lanternfall;
    ui.newRun('a11y5-spell', { ancestry: 'human', calling: 'wickwright', attr: { might: 10, agility: 10, wits: 10, grit: 10 }, name: 'Wren' });
    ui.closeModal(); ui.hideDistrictCard?.(true);
    const g = ui.game, p = g.player;
    g.enterLevel(1); g.s.monsters = [];
    const L = g.level;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -2; dx <= 7; dx++) { const x = p.x + dx, y = p.y + dy; if (x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1) L.tiles[y * L.w + x] = 1; }
    g.spawn('rat', p.x + 2, p.y, { asleep: true }); g.spawn('goblin', p.x + 4, p.y, { asleep: true });
    p.oil = Math.max(p.oil, 500); p.dial = 2;
    g.afterMove(); ui.after(); ui.closeModal(); ui.hideDistrictCard?.(true);
  });
  assert.equal(await page.evaluate(() => window.lanternfall.game.castBlock(window.lanternfall.game.spellDef('ember'))), null, 'Ember Dart can be cast');
  await page.evaluate(() => window.lanternfall.startCast('ember'));
  assert.match(await srLog(page), /Aim: cave rat, 2 east, asleep\.$/);
  // (Tab cycles only what the spell can reach since the sweep's P9: the arrows take the aim on to the goblin.)
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  assert.match(await srLog(page), /^Aim: tunnel goblin, 4 east, asleep\. It stops at cave rat, 2 east, asleep\.$/, 'the dart stops at the rat');
  // Past the goblin, on open floor short of its reach: it stops at the goblin.
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const g = window.lanternfall.game; g.s.monsters = g.s.monsters.filter((m) => m.type !== 'rat'); window.lanternfall.after(); window.lanternfall.startCast('ember'); });
  assert.match(await srLog(page), /Aim: tunnel goblin, 4 east, asleep\.$/, 'nothing before it: no stop is said');
  await page.keyboard.press('Escape');
});

await test('leaks-2 (round six): the aim line and the spoken stop show only monsters you know of, not one in the dark or a mimic in disguise', async () => {
  await begin(page, 'leaks2-aim');
  const setup = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, p = g.player;
    g.enterLevel(1); g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
    // Open, unlit floor round you; the lantern shuttered: you see only your own step.
    const L = g.level;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -2; dx <= 9; dx++) { const x = p.x + dx, y = p.y + dy; if (x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1) { L.tiles[y * L.w + x] = 1; L.lit[y * L.w + x] = 0; } }
    g.setDial(0, true); g.afterMove();
    const rat = g.spawn('rat', p.x + 3, p.y, { asleep: true });
    const wand = g.makeItem('w_slow', { charges: 5 }); g.addToInventory(wand); g.identify('w_slow');
    g.afterMove(); ui.after(); ui.closeModal(); ui.hideDistrictCard?.(true);
    return { unseen: !g.canSee(rat) && !g.knowsMonster(rat), wand: wand.id, pot: 'abcdefghijklmnopqrstuvwxyz'[p.inv.indexOf(p.inv.find((it) => g.idef(it).kind === 'potion'))] };
  });
  assert.ok(setup.unseen, 'the rat 3 east is in the dark, never seen');
  const drawn = () => page.evaluate(() => { const ui = window.lanternfall, p = ui.game.player, path = ui.r.target.path; return `${path.length}:${path.length ? path[path.length - 1][0] - p.x : 0}`; });
  await page.keyboard.press('t'); await page.keyboard.press(setup.pot);
  // The opening aim (the sweep's defaultAim, the clearest way) goes by what you know: east past the rat, with no stop said.
  const opening = await srLog(page);
  assert.match(opening, /(^| )Aim: \d east\.$/, `the opening aim does not turn away from the unseen rat: ${opening}`);
  await page.evaluate(() => { const ui = window.lanternfall, p = ui.game.player; ui.setTarget(p.x + 1, p.y); }); // the aim from 1 east (the sweep's default aim starts further off)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  assert.equal(await srLog(page), 'Aim: 5 east.', 'the throw: no stop said at the unseen rat');
  assert.equal(await drawn(), '5:5', 'the throw: the line runs on past it');
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.lanternfall.startZap(id), setup.wand);
  await page.evaluate(() => { const ui = window.lanternfall, p = ui.game.player; ui.setTarget(p.x + 1, p.y); }); // the aim from 1 east (the sweep's default aim starts further off)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  assert.equal(await srLog(page), 'Aim: 5 east.', 'a known bolt wand: no stop said');
  assert.equal(await drawn(), '8:8', 'a known bolt wand: the line runs on to its full reach');
  await page.keyboard.press('Escape');
  // A coffer mimic in its disguise 2 east, in plain lantern light: a real item never stops a throw.
  const mimic = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, p = g.player;
    g.s.monsters = []; g.setDial(4, true); g.afterMove();
    const m = g.spawn('mimic', p.x + 2, p.y); g.afterMove(); ui.after();
    return m.disguised && g.guiseShown(m);
  });
  assert.ok(mimic, 'the mimic shows as an item');
  await page.keyboard.press('t'); await page.keyboard.press(setup.pot);
  await page.evaluate(() => { const ui = window.lanternfall, p = ui.game.player; ui.setTarget(p.x + 1, p.y); }); // the aim from 1 east (the sweep's default aim starts further off)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  assert.equal(await srLog(page), 'Aim: 5 east.', 'past the disguise: no stop said');
  assert.equal(await drawn(), '5:5');
  await page.keyboard.press('Escape');
  // A monster you can see still stops the line, and the stop is said (round five's a11y-5).
  await page.evaluate(() => { const ui = window.lanternfall, g = ui.game, p = g.player; g.s.monsters = []; g.spawn('rat', p.x + 3, p.y, { asleep: true }); g.afterMove(); ui.after(); });
  await page.keyboard.press('t'); await page.keyboard.press(setup.pot);
  await page.evaluate(() => { const ui = window.lanternfall, p = ui.game.player; ui.setTarget(p.x + 5, p.y); });
  assert.match(await srLog(page), /^Aim: 5 east\. It stops at cave rat, 3 east, asleep\.$/);
  assert.equal(await drawn(), '3:3');
  await page.keyboard.press('Escape');
});

await test('leaks-2 review (round six): a sleeper seen and lost from view still stops the aim when it wakes unseen (you did not see it wake)', async () => {
  await begin(page, 'leaks2-sleeper');
  const pot = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, p = g.player;
    g.enterLevel(1); g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
    const L = g.level;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -2; dx <= 9; dx++) { const x = p.x + dx, y = p.y + dy; if (x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1) { L.tiles[y * L.w + x] = 1; L.lit[y * L.w + x] = 0; } }
    g.setDial(4, true); g.afterMove();
    g.spawn('rat', p.x + 4, p.y, { asleep: true }); g.afterMove();
    g.setDial(0, true); g.afterMove();
    ui.after(); ui.closeModal(); ui.hideDistrictCard?.(true);
    return 'abcdefghijklmnopqrstuvwxyz'[p.inv.indexOf(p.inv.find((it) => g.idef(it).kind === 'potion'))];
  });
  const state = () => page.evaluate(() => { const g = window.lanternfall.game, rat = g.s.monsters[0]; return { seen: g.canSee(rat), known: g.knowsMonster(rat) }; });
  assert.deepEqual(await state(), { seen: false, known: true }, 'seen asleep, now out of sight');
  const drawn = () => page.evaluate(() => { const ui = window.lanternfall, p = ui.game.player, path = ui.r.target.path; return path.length ? path[path.length - 1][0] - p.x : 0; });
  for (const awake of [false, true]) {
    await page.evaluate((awake) => { const ui = window.lanternfall; ui.game.s.monsters[0].asleep = !awake; ui.after(); }, awake);
    await page.keyboard.press('t'); await page.keyboard.press(pot);
    await page.evaluate(() => { const ui = window.lanternfall, p = ui.game.player; ui.setTarget(p.x + 5, p.y); });
    const said = await srLog(page);
    assert.match(said, /(^| )Aim: 5 east\. It stops at 4 east\.$/, `${awake ? 'woken unseen' : 'asleep'}: ${said}`);
    assert.equal(await drawn(), 4);
    await page.keyboard.press('Escape');
  }
});

await test('a11y-1 (round five, review): a hover tip on a side-panel bar keeps up with the bar while a notch has focus', async () => {
  await begin(page, 'a11y5-hover');
  await page.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.enterLevel(1); g.s.monsters = []; g.afterMove(); ui.after(); ui.closeModal(); ui.hideDistrictCard?.(true); });
  await page.click('#side-blocks [data-dial="3"]');
  for (let i = 0; i < 6; i++) await page.keyboard.press('.');
  const box = await page.locator('#side-blocks .bar.oil').boundingBox();
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(box.x + 10 + i, box.y + box.height / 2);
    await page.mouse.move(box.x + 12 + i, box.y + box.height / 2);
    await page.keyboard.press('.'); await page.waitForTimeout(50);
    const s = await page.evaluate(() => ({ tip: document.getElementById('hud-tip').hidden ? null : document.getElementById('hud-tip').textContent, bar: document.querySelector('#side-blocks .bar.oil').closest('[data-tip]')?.dataset.tip }));
    assert.ok(s.tip, `the tip still shows after a wait (${i})`);
    assert.equal(s.tip, s.bar, 'the tip says what the bar says now');
  }
  await page.mouse.move(0, 0);
});

await test('a11y-6 (round five): the Chronicle\'s tabs and sort buttons, and a Ledger offer, keep focus when the sheet is drawn again', async () => {
  await begin(page, 'a11y5-chron');
  await page.keyboard.press(';');
  for (const [key, tab] of [['2', 'names'], ['ArrowRight', 'line'], ['5', 'monsters']]) {
    await page.keyboard.press(key);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.tab), tab, `${key}: focus on the shown tab`);
    const node = await ax(page, `#sheet [data-tab="${tab}"]`);
    assert.equal(node.role, 'tab');
  }
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-selected')), 'true');
  await page.keyboard.press('2');
  const sort = await page.evaluate(() => [...document.querySelectorAll('#sheet [data-sort]')].find((b) => b.getAttribute('aria-pressed') !== 'true')?.dataset.sort);
  if (sort) {
    await page.focus(`#sheet [data-sort="${sort}"]`); await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => `${document.activeElement.dataset.sort}|${document.activeElement.getAttribute('aria-pressed')}`), `${sort}|true`, 'the sort button keeps focus');
  }
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const ui = window.lanternfall, g = ui.game; const at = g.level.shops.find((s) => g.shopDef(s.id)?.board); g.player.x = at.x; g.player.y = at.y; g.s.shop = at.id; ui.after(); });
  await page.focus('#sheet .perk[data-i="0"]'); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.lanternfall.game.bounties().active.length), 1, 'Enter took the contract');
  assert.equal(await where(page) !== 'out BODY' && (await where(page)).startsWith('in '), true, `focus stays in the board: ${await where(page)}`);
  await page.keyboard.press('Escape');
});

await test('a11y-7 (round five): + and - on the creation sheet say the new value; a focused button is described by it', async () => {
  await page.evaluate(() => window.lanternfall.showCreate());
  await page.evaluate(() => document.getElementById('c-own')?.click());
  await page.focus('#c-dn-might'); await page.keyboard.press('Enter');
  const v = await page.evaluate(() => document.querySelector('#c-av-might')?.textContent);
  assert.match(await srLog(page), new RegExp(`^Might ${v}, \\d+ of \\d+ points left\\.$`));
  const node = await ax(page, '#c-dn-might');
  assert.equal(node.name, 'Lower Might'); assert.equal(node.description, v);
  assert.equal(await page.evaluate(() => document.querySelector('#sheet .av[aria-live]')), null, 'no live region that is thrown away with the sheet');
  await page.evaluate(() => window.lanternfall.closeModal());
});

await test('seams-2: focus given back after a lamp\'s sheet never lands in another side block (the dial)', async () => {
  await begin(page, 'a11y5-lamp');
  const ok = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game;
    g.enterLevel(6); g.s.monsters = g.s.monsters.filter((m) => m.townsfolk);
    const l = g.level.lamp; if (!l) return false;
    l.lit = true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (g.walkableAt(l.x + dx, l.y + dy)) { g.player.x = l.x + dx; g.player.y = l.y + dy; break; }
    g.afterMove?.(); ui.closeModal(); ui.after(); ui.hideDistrictCard?.(true);
    return !!document.querySelector('#side-blocks [data-lact="lamp"]');
  });
  assert.ok(ok, 'the lamp block has its button');
  assert.equal(await page.evaluate(() => document.querySelector('#side-blocks [data-lact="lamp"]').parentElement.closest('[id]').id === 'side-blocks'), false, 'each block has a box of its own');
  await page.focus('#side-blocks [data-lact="lamp"]'); await page.keyboard.press('Enter');
  const n = await page.evaluate(() => document.querySelectorAll('#sheet .perk').length);
  assert.ok(n > 0, 'the lamp\'s sheet is open');
  assert.equal(await page.evaluate(() => window.lanternfall.modalReturn?.sel), '[data-lact="lamp"]', 'the opener is known by its data-lact');
  // Ride the line home (the last option): the lamp block is gone in town.
  await page.keyboard.press(String(n));
  await page.waitForFunction(() => window.lanternfall.game.s.depth === 0 && !window.lanternfall.auto, null, { timeout: 20000 });
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('#side-blocks [data-dial]')), false, `focus is not on a dial notch: ${await where(page)}`);
  const dial = await page.evaluate(() => window.lanternfall.game.player.dial);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.lanternfall.game.player.dial), dial, 'Enter turned no dial');
});

await test('seams-1 (round five): a guided descent plays at tier 0 and keeps the remembered tier for the next one from the full sheet', async () => {
  const pg = await open();
  try {
    const sheet = () => pg.evaluate(() => document.querySelector('#sheet h2')?.textContent);
    await pg.evaluate(() => {
      const ui = window.lanternfall, c0 = ui.chronicle();
      ui.chronicle = () => ({ ...c0, totals: { ...c0.totals, runs: 5, wins: 2 }, wardenTier: { open: 3, best: 2 } }); // a winner, tier 3 open
      ui.meta.build = { ancestry: 'human', calling: 'sellsword', attr: { might: 12, agility: 10, wits: 10, grit: 12 }, name: 'Ilse', tier: 3 };
      ui.wantGuide = true;
      ui.showCreate();
    });
    assert.equal(await sheet(), 'Your first descent');
    assert.equal(await pg.evaluate(() => !!document.querySelector('#sheet [data-tier]')), false, 'the guided sheet shows no tier');
    await pg.click('#c-first');
    const st = await pg.evaluate(() => { const ui = window.lanternfall; return { tier: ui.game.wardenTier(), guide: !!ui.game.s.guide, kept: ui.meta.build.tier }; });
    assert.deepEqual(st, { tier: 0, guide: true, kept: 3 }, 'tier 0 with the guide on; tier 3 still remembered');
    await pg.evaluate(() => { const ui = window.lanternfall; ui.wantGuide = false; ui.showCreate(); });
    assert.equal(await pg.evaluate(() => document.querySelector('#sheet [data-tier="3"]')?.getAttribute('aria-pressed')), 'true', 'the full sheet starts at the remembered tier');
    await pg.click('#c-go');
    assert.equal(await pg.evaluate(() => window.lanternfall.game.wardenTier()), 3, 'the next descent from the full sheet is at tier 3');
  } finally { await pg.close(); }
});

// A page in a browser of its own (its own storage), set up with `storage` before the game loads.
async function freshPage(storage) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.goto(URL0.replace('index.html', 'version.json'));
  await pg.evaluate((st) => { localStorage.clear(); for (const [k, v] of Object.entries(st)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, storage);
  await pg.goto(URL0);
  await pg.waitForFunction(() => window.lanternfall && document.querySelector('#sheet h2'), null, { timeout: 30000 });
  return { pg, done: () => c.close() };
}

await test('fixes7 sheets-8: closing a sheet opened from another puts focus back on the button that opened it', async () => {
  await begin(page, 'fx7-subfocus');
  // From the title (Esc from play): its own buttons and ones added after it is drawn (Text and hints).
  for (const id of ['t-help', 't-read', 't-chron', 't-sound']) {
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.querySelector('#sheet h2')?.textContent), 'Lanternfall');
    await page.focus('#' + id); await page.keyboard.press('Enter');
    assert.notEqual(await page.evaluate(() => document.querySelector('#sheet h2')?.textContent), 'Lanternfall', `${id} opens its sheet`);
    await page.evaluate(() => document.activeElement.blur?.()); // Esc with nothing in particular focused
    await page.keyboard.press('Escape');
    assert.equal(await where(page), 'in ' + id, `back on the title from ${id}`);
    await page.evaluate(() => window.lanternfall.closeModal());
  }
  // From Help: Change keys and Text and hints.
  for (const id of ['h-keys', 'h-read']) {
    await page.keyboard.press('?');
    await page.focus('#' + id); await page.keyboard.press('Enter');
    await page.evaluate(() => document.activeElement.blur?.());
    await page.keyboard.press('Escape');
    assert.equal(await where(page), 'in ' + id, `back in Help from ${id}`);
    await page.evaluate(() => window.lanternfall.closeModal());
  }
  // From Text and hints (which focuses Done itself), opened from the title and from Help: Sound and motion and Change keys.
  for (const [open_, from] of [['Escape', 't-read'], ['?', 'h-read']]) {
    await page.keyboard.press(open_);
    await page.focus('#' + from); await page.keyboard.press('Enter');
    assert.equal(await where(page), 'in rd-done', `Text and hints from ${from} starts on Done`);
    for (const id of ['rd-sound', 'rd-keys']) {
      await page.focus('#' + id); await page.keyboard.press('Enter');
      assert.notEqual(await page.evaluate(() => document.querySelector('#sheet h2')?.textContent), 'Text and hints', `${id} opens its sheet`);
      await page.evaluate(() => document.activeElement.blur?.());
      await page.keyboard.press('Escape');
      assert.equal(await where(page), 'in ' + id, `back in Text and hints (from ${from}) from ${id}`);
    }
    await page.evaluate(() => window.lanternfall.closeModal());
  }
  // Closing to the page still gives focus back to what opened the first sheet.
  await page.focus('#b-menu'); await page.keyboard.press('Enter');
  await page.focus('#t-help'); await page.keyboard.press('Enter');
  await page.evaluate(() => document.activeElement.blur?.());
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  assert.equal(await where(page), 'out b-menu');
});

await test('fixes7 sheets-2: the Character sheet closes on its own key, as the others do, when keys are changed', async () => {
  await begin(page, 'fx7-charkey');
  const open_ = () => page.evaluate(() => !document.getElementById('modal').hidden);
  const was = await page.evaluate(() => { const ui = window.lanternfall, k = ui.meta.keys; ui.meta.keys = { act: { C: 'char', c: 'chronicle' }, dir: {} }; return k ?? null; });
  try {
    await page.keyboard.press('C'); assert.equal(await open_(), true, 'C opens the Character sheet');
    await page.keyboard.press('c'); assert.equal(await open_(), true, 'c (the Chronicle now) does not close it');
    await page.keyboard.press('C'); assert.equal(await open_(), false, 'C closes it again');
  } finally { await page.evaluate((k) => { const ui = window.lanternfall; if (k) ui.meta.keys = k; else delete ui.meta.keys; if (!document.getElementById('modal').hidden) ui.closeModal(); }, was); }
});

await test('fixes7 sheets-3: Menu, Help or the side panel in the moment after a death bring up the game-over sheet, which nothing replaces', async () => {
  const meta = { sound: false, zoom: 26, whatsNew: 'round-10', build: { ancestry: 'human', calling: 'wanderer', name: 'Fell', attr: { might: 10, agility: 10, wits: 10, grit: 10 } } };
  const { pg, done } = await freshPage({ 'lanternfall.meta.v1': meta });
  try {
    const h2 = () => pg.evaluate(() => document.querySelector('#sheet h2')?.textContent);
    for (const sel of ['#b-menu', '#b-help', '#v-attrs']) {
      await pg.evaluate(() => { const ui = window.lanternfall; ui.chronicle().totals.runs = 1; ui.setGuideOff(true); ui.newRun('fx7-over'); ui.closeModal(); ui.hideDistrictCard?.(true); });
      await pg.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.die(g.player, null, 'poison'); ui.after(); });
      await pg.click(sel);
      assert.match(await h2(), /died/, `${sel} brings the game-over sheet up at once`);
      await pg.waitForTimeout(1500);
      assert.match(await h2(), /died/, `${sel}: still the game-over sheet`);
      assert.ok(await pg.evaluate(() => !!document.getElementById('o-new')));
    }
    // The What's new card is marked seen when it is put away, not when it is shown.
    await pg.evaluate(() => { const ui = window.lanternfall; ui.meta.whatsNew = 'older'; ui.persist('lanternfall.meta.v1', ui.meta); ui.showWhatsNew(); });
    assert.equal(await h2(), 'Lanternfall has changed.');
    const stored = () => pg.evaluate(() => JSON.parse(localStorage.getItem('lanternfall.meta.v1')).whatsNew);
    assert.equal(await stored(), 'older', 'shown, not yet read');
    await pg.keyboard.press('Escape');
    assert.equal(await stored(), 'round-10', 'put away: seen');
  } finally { await done(); }
});

await test('fixes7 sheets-4: Show me (guided descent) stops on the title when it has a note about a set-aside save, then Guided descent goes on', async () => {
  const { pg: p0, done: d0 } = await freshPage({ 'lanternfall.meta.v1': { sound: false, zoom: 26, whatsNew: 'round-10' } });
  let save, chron;
  try {
    ({ save, chron } = await p0.evaluate(() => { const ui = window.lanternfall; ui.newRun('fx7-old'); ui.game.s.over = true; ui.recordRun(); ui.newRun('fx7-old2'); const s = ui.game.toJSON(); s.v -= 1; return { save: JSON.stringify(s), chron: localStorage.getItem('lanternfall.chronicle.v1') }; }));
  } finally { await d0(); }
  const meta = { sound: false, zoom: 26, whatsNew: 'longgame-5', build: { ancestry: 'human', calling: 'wanderer', name: 'Oldie', attr: { might: 10, agility: 10, wits: 10, grit: 10 } } };
  const { pg, done } = await freshPage({ 'lanternfall.meta.v1': meta, 'lanternfall.save.v1': save, 'lanternfall.chronicle.v1': chron });
  try {
    const h2 = () => pg.evaluate(() => document.querySelector('#sheet h2')?.textContent);
    assert.equal(await h2(), 'Lanternfall has changed.');
    assert.equal(await pg.evaluate(() => window.lanternfall.oldSave), 'older');
    await pg.focus('#wn-show'); await pg.keyboard.press('Enter');
    assert.equal(await h2(), 'Lanternfall', 'the title, not the creation sheet');
    assert.ok(await pg.evaluate(() => [...document.querySelectorAll('#sheet p')].some((p) => /set aside/.test(p.textContent))), 'with its note');
    assert.equal(await where(pg), 'in t-guided', 'Guided descent has focus');
    await pg.keyboard.press('Enter');
    await pg.click((await pg.$('#c-first')) ? '#c-first' : '#c-go');
    assert.equal(await pg.evaluate(() => !!window.lanternfall.game?.s.guide), true, 'a guided descent');
  } finally { await done(); }
});

await test('fixes8 items-4: the sell note for a piece you wear names an heirloom as its own, never "your Bram\'s"', async () => {
  await begin(page, 'fx8-sellnote');
  await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, p = g.player;
    const at = g.level.shops.find((sh) => sh.id === 'smith');
    p.x = at.x; p.y = at.y;
    const it = g.makeItem('leather', { heirOf: 'Bram Tull', ench: -1 });
    p.inv.unshift(it); p.equip.armour = null; g.toggleEquip(it.id);
    g.s.shop = at.id; ui.after();
  });
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 30 && !/Bram/.test(await page.evaluate(() => document.querySelector('#sheet .detail h3')?.textContent || '')); i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await srLog(page), "You are using Bram's leather armour -1. Take it off first if you mean to sell it.");
  await page.keyboard.press('Escape');
});

await test('fixes8 longrun-1: with the log full (300 lines), the shop, the Chapel, Take it off and the Ledger still show what you just did', async () => {
  await begin(page, 'fixes8-longrun1');
  // A long descent's log: full, and a line said again counts up its n.
  const stand = (id) => page.evaluate((id) => {
    const ui = window.lanternfall, g = ui.game;
    ui.closeModal(); g.s.shop = null;
    for (let i = 0; i < 320; i++) g.msg(`An old line from the descent, number ${i}.`, 'dim');
    const at = g.level.shops.find((s) => s.id === id);
    g.player.gold = 5000; g.player.hp = 3; g.player.x = at.x; g.player.y = at.y; g.s.shop = at.id;
    ui.after();
    return { len: g.s.log.length, h2: document.querySelector('#sheet h2')?.textContent || null };
  }, id);
  const note = () => page.evaluate(() => document.querySelector('#sheet .note')?.textContent || null);
  const shop = await page.evaluate(() => { const g = window.lanternfall.game; return g.level.shops.find((s) => { const d = g.shopDef(s.id); return d && !d.board && !d.stash && !d.stall && g.shopStock(s.id).length; }).id; });
  let at = await stand(shop);
  assert.ok(at.h2 && at.len === 300, JSON.stringify(at));
  await page.keyboard.press('Enter');
  assert.match(await note(), /^You buy /, 'a buy at the log cap');
  // Take it off: the worn weapon, on the pack side.
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 30 && !(await page.evaluate(() => !!document.querySelector('#sheet .row.sel.eq'))); i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('r');
  assert.match(await note(), /^You (put away|take off) /, 'Take it off at the log cap');
  await page.keyboard.press('Escape');
  // A service: the Chapel's Tend your wounds.
  at = await stand('chapel');
  assert.ok(at.h2 && at.len === 300, JSON.stringify(at));
  await page.keyboard.press('1');
  assert.ok(await page.evaluate(() => window.lanternfall.game.player.hp > 3), 'tended');
  assert.equal(await note(), await page.evaluate(() => window.lanternfall.game.s.log.at(-1).text), 'Tend your wounds at the log cap');
  assert.ok(await note());
  await page.keyboard.press('Escape');
  // The Wick Ledger: a contract taken.
  at = await stand('board');
  assert.ok(at.h2 && at.len === 300, JSON.stringify(at));
  await page.keyboard.press('1');
  assert.equal(await page.evaluate(() => window.lanternfall.game.bounties().active.length), 1);
  assert.match(await note(), /^You take the contract: /, 'a contract taken at the log cap');
  await page.keyboard.press('Escape');
});

await test('fixes8 r7fix-2: the Character sheet closes on r when r is the Character key (r is the Lore of Ruin tab only beside it)', async () => {
  await begin(page, 'fx8-charkey-r');
  const st = () => page.evaluate(() => ({ open: !document.getElementById('modal').hidden, tab: window.lanternfall.sheetTab }));
  const was = await page.evaluate(() => { const ui = window.lanternfall, k = ui.meta.keys; ui.meta.keys = { act: { c: 'rest', r: 'char' }, dir: {} }; return k ?? null; });
  try {
    await page.keyboard.press('r'); assert.deepEqual(await st(), { open: true, tab: 'char' }, 'r opens the Character sheet');
    await page.keyboard.press('r'); assert.equal((await st()).open, false, 'r closes it again');
    await page.keyboard.press('r'); await page.keyboard.press('ArrowRight');
    assert.deepEqual(await st(), { open: true, tab: 'lore' }, 'the arrows still reach the Lore of Ruin');
    await page.keyboard.press('r'); assert.equal((await st()).open, false, 'and r closes it from there');
  } finally { await page.evaluate((k) => { const ui = window.lanternfall; if (k) ui.meta.keys = k; else delete ui.meta.keys; if (!document.getElementById('modal').hidden) ui.closeModal(); }, was); }
  // With the keys as they come, r still opens the Lore of Ruin tab and c closes the sheet.
  await page.keyboard.press('c'); await page.keyboard.press('r');
  assert.deepEqual(await st(), { open: true, tab: 'lore' });
  await page.keyboard.press('c'); assert.equal((await st()).open, false);
  await page.evaluate(() => { window.lanternfall.sheetTab = 'char'; });
});

await test('fixes8 r7fix-3: Esc from the sheet a Walk their road button opened puts focus back on that button, which has no id', async () => {
  await begin(page, 'fx8-walkfocus');
  const line = await page.evaluate(() => {
    const c = window.lanternfall.chronicle(), was = c.line;
    c.line = ['Ash', 'Bryn'].map((name, i) => ({ name, night: 2 - i, depth: 3, seed: `fx8-road-${i}`, x: 10, y: 10, levels: 99, place: 'Depth 3' }));
    return was;
  });
  try {
    await page.keyboard.press('Escape');
    await page.focus('#t-chron'); await page.keyboard.press('Enter');
    await page.keyboard.press('3');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#sheet [data-walk]').length), 2);
    await page.focus('#sheet [data-walk="1"]'); await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.querySelector('#sheet h2')?.textContent), 'Bryn’s road');
    await page.evaluate(() => document.activeElement.blur?.());
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.querySelector('#sheet h2')?.textContent), 'The Chronicle');
    assert.equal(await page.evaluate(() => document.activeElement.dataset?.walk ?? document.activeElement.id), '1', 'on the button pressed');
    // Buttons with an id still come back by it: on to the title, on The Chronicle.
    await page.focus('#ch-back'); await page.keyboard.press('Enter');
    assert.equal(await where(page), 'in t-chron');
  } finally { await page.evaluate((l) => { const ui = window.lanternfall; ui.chronicle().line = l; ui.closeModal(); }, line); }
});

await test('fixes8 review: a list of choices redrawn after a pick (the well bucket) keeps focus on the dialog, so a second Enter takes nothing', async () => {
  await begin(page, 'fx8-bucket');
  const st = () => page.evaluate(() => { const g = window.lanternfall.game; return { open: !document.getElementById('modal').hidden, loaded: g.__lm.state.loaded || 0, choice: !!g.s.pendingChoice }; });
  await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game;
    for (const id of ['tinder', 'tinder', 'tinder', 'tinder']) g.player.inv.push(g.makeItem(id));
    const h = { lm: { id: 'well_shaft', state: {} } };
    g.__lm = h.lm; g.__here = g.landmarkHere; g.landmarkHere = () => h;
    g.lmBucket(h.lm); ui.showChoice();
  });
  try {
    assert.equal(await where(page), 'in sheet', 'the bucket opens on the dialog');
    await page.focus('#sheet .perk[data-i="0"]'); await page.keyboard.press('Enter');
    assert.deepEqual(await st(), { open: true, loaded: 1, choice: true }, 'one thing in the bucket, the choice still open');
    assert.equal(await where(page), 'in sheet', 'the redrawn list starts on the dialog, not on an option');
    await page.keyboard.press('Enter');
    assert.deepEqual(await st(), { open: true, loaded: 1, choice: true }, 'a second Enter puts nothing else in');
  } finally { await page.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.landmarkHere = g.__here; delete g.__here; delete g.__lm; g.s.pendingChoice = null; ui.closeModal(); }); }
});

// ---------- the merge of the sweep with long game III: the review's UI findings ----------
await test('merge review: a change of gear alone is saved at once in a second descent too (its kit the same as the first one\'s)', async () => {
  await begin(page, 'mr-eq-1');
  await begin(page, 'mr-eq-2'); // a second descent in this window, the same kit
  for (let i = 0; i < 13; i++) await page.keyboard.press('.');
  const r = await page.evaluate(() => {
    const ui = window.lanternfall, g = ui.game, id = g.player.equip.armour;
    if (!id) return null;
    g.toggleEquip(id); ui.after();
    const st = JSON.parse(localStorage.getItem('lanternfall.save.v1'));
    return { turn: g.s.turn, storeTurn: st.turn, armour: g.player.equip.armour, storeArmour: st.player.equip.armour ?? null };
  });
  assert.ok(r, 'armour to take off');
  assert.equal(r.armour, null);
  assert.deepEqual([r.storeTurn, r.storeArmour], [r.turn, null], 'the stored save has it');
});

async function phonePage(device = 'iPhone 15') {
  const c = await browser.newContext(devices[device]);
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.goto(URL0);
  await pg.waitForFunction(() => window.lanternfall && document.querySelector('#sheet h2'), null, { timeout: 30000 });
  return { pg, done: () => c.close() };
}

await test('merge review (phone): the two-line log shows the newest lines again after the phone is turned back upright', async () => {
  const { pg, done } = await phonePage();
  try {
    await pg.evaluate(() => { const ui = window.lanternfall; ui.newRun('mr-log'); ui.closeModal(); ui.hideDistrictCard?.(true); });
    const vp = pg.viewportSize();
    await pg.setViewportSize({ width: vp.height, height: vp.width }); // on its side: four lines
    for (let i = 1; i <= 6; i++) await pg.evaluate((i) => { const ui = window.lanternfall; ui.game.msg(`Sideways ${i}.`); ui.after(); }, i);
    await pg.waitForTimeout(150);
    await pg.setViewportSize(vp); // upright again: two lines
    await pg.waitForTimeout(250);
    const gap = await pg.evaluate(() => { const l = document.getElementById('log'); return l.scrollHeight - l.scrollTop - l.clientHeight; });
    assert.ok(gap < 2, `the log is at its newest line (${gap} px short)`);
  } finally { await done(); }
});

await test('merge review (phone): a find in the Lore of Ruin sits below the strip and waits while a hint is up', async () => {
  const { pg, done } = await phonePage();
  try {
    await pg.evaluate(() => { const ui = window.lanternfall; ui.newRun('mr-lore'); ui.closeModal(); ui.hideDistrictCard?.(true); ui.game.s.monsters = []; ui.after(); });
    await pg.evaluate(() => { const ui = window.lanternfall; ui.hintToast({ id: 'mr', text: 'A hint up at first light.' }); ui.loreToast({ name: 'The city lamps', text: 'A find.' }); });
    await pg.waitForTimeout(500);
    assert.equal(await pg.evaluate(() => !!document.getElementById('lore-toast')), false, 'not over the hint');
    await pg.evaluate(() => document.querySelector('#hint-toast button').click());
    await pg.waitForFunction(() => document.getElementById('lore-toast'), null, { timeout: 3000 });
    await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => ({ strip: document.getElementById('hud-strip').getBoundingClientRect().bottom, lore: document.getElementById('lore-toast').getBoundingClientRect().top }));
    assert.ok(r.lore >= r.strip, `below the strip (${r.lore} >= ${r.strip})`);
  } finally { await done(); }
});

await test('merge review (phone): a guide card opened and finished leaves the next guided descent\'s card folded', async () => {
  const { pg, done } = await phonePage();
  try {
    const look = () => pg.evaluate(() => { const ui = window.lanternfall, el = document.getElementById('guide-card'); return { card: !!el, open: !!el?.classList.contains('open'), guideOpen: !!ui.guideOpen, inset: ui.r.inset.bottom }; });
    await pg.evaluate(() => { const ui = window.lanternfall; ui.wantGuide = true; ui.newRun('mr-guide-1'); ui.closeModal(); ui.hideDistrictCard?.(true); });
    const folded = await look();
    assert.ok(folded.card && !folded.open, 'a folded chip');
    await pg.tap('#guide-card h4');
    assert.equal((await look()).open, true, 'opened');
    await pg.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.s.guide.done = g.s.turn; g.s.turn += 20; ui.after(); });
    assert.deepEqual(await look(), { card: false, open: false, guideOpen: false, inset: folded.inset }, 'gone, and its room with it');
    await pg.evaluate(() => { const ui = window.lanternfall; ui.wantGuide = true; ui.newRun('mr-guide-2'); ui.closeModal(); ui.hideDistrictCard?.(true); });
    const next = await look();
    assert.ok(next.card && !next.open && !next.guideOpen, 'the next guided descent starts folded');
    assert.equal(next.inset, folded.inset);
  } finally { await done(); }
});

// ---------- fixes9, the phone ----------
// A page in its own context, at any size (the phone layout without touch, or a desktop window).
async function sizedPage(viewport) {
  const c = await browser.newContext({ viewport });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.goto(URL0);
  await pg.waitForFunction(() => window.lanternfall && document.querySelector('#sheet h2'), null, { timeout: 30000 });
  return { pg, done: () => c.close() };
}
// Depth 1 with no monsters and no toast up.
const depthOne = (pg, seed) => pg.evaluate((seed) => {
  const ui = window.lanternfall; ui.newRun(seed); ui.closeModal(); ui.hideDistrictCard?.(true);
  const g = ui.game; g.enterLevel(1, { arrive: 'down' }); g.s.monsters = []; ui.after(); ui.hideDistrictCard?.(true);
  document.getElementById('hint-toast')?.remove();
}, seed);
const box = (pg, sel) => pg.evaluate((sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; }, sel);
const meets = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

await test('fixes9 phone-3: a long hold on a drawer\'s monster row reads it, and lifting the finger does not attack', async () => {
  const { pg, done } = await phonePage();
  try {
    await depthOne(pg, 'f9-hold');
    await pg.evaluate(() => {
      const ui = window.lanternfall, g = ui.game, p = g.player;
      let spot = null;
      for (let r = 2; r <= 4 && !spot; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) if (!spot && g.walkableAt(p.x + dx, p.y + dy)) spot = { x: p.x + dx, y: p.y + dy };
      g.spawn('rat', spot.x, spot.y, {}).asleep = true;
      ui.after(); document.getElementById('hint-toast')?.remove();
    });
    await pg.tap('#b-panel'); await pg.waitForTimeout(400);
    const at = await pg.evaluate(() => { const b = document.querySelector('#side [data-mon]').getBoundingClientRect(); return { x: b.left + 20, y: b.top + b.height / 2 }; });
    const before = await pg.evaluate(() => window.lanternfall.game.s.turn);
    const cdp = await pg.context().newCDPSession(pg);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await pg.waitForTimeout(2000); // well past the old 1.45 s
    assert.equal(await pg.evaluate(() => !document.getElementById('hud-tip').hidden), true, 'the row\'s card shows');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pg.waitForTimeout(700);
    const after = await pg.evaluate(() => { const ui = window.lanternfall, g = ui.game, m = g.s.monsters[0]; return { turn: g.s.turn, drawer: !!ui.drawerOpen, asleep: !!m?.asleep, hp: m?.hp, maxHp: m?.maxHp }; });
    assert.equal(after.turn, before, 'no turn taken');
    assert.equal(after.drawer, true, 'the drawer stays open');
    assert.ok(after.asleep && after.hp === after.maxHp, 'the rat sleeps on, unhurt');
    // A plain tap still presses the row.
    await pg.tap('#side [data-mon]'); await pg.waitForTimeout(300);
    assert.ok(await pg.evaluate(() => window.lanternfall.game.s.turn) > before, 'a tap still acts');
  } finally { await done(); }
});

await test('fixes9 phone-2: Lightview on a phone is a short key below the strip, clear of you and the pad, and the camera counts it', async () => {
  const { pg, done } = await phonePage();
  try {
    await depthOne(pg, 'f9-lv');
    await pg.evaluate(() => window.lanternfall.toggleLightview(true));
    const you = () => pg.evaluate(() => {
      const ui = window.lanternfall, g = ui.game, rr = ui.r, mb = document.getElementById('map').getBoundingClientRect();
      let l = 1e9, t = 1e9, r = -1, b = -1;
      for (let py = 0; py < rr.H; py += 2) for (let px = 0; px < rr.W; px += 2) { const c = rr.cellAt(px, py); if (c && c.x === g.player.x && c.y === g.player.y) { l = Math.min(l, px); t = Math.min(t, py); r = Math.max(r, px); b = Math.max(b, py); } }
      return { l: mb.left + l, t: mb.top + t, r: mb.left + r, b: mb.top + b };
    });
    for (const side of ['upright', 'on its side']) {
      if (side !== 'upright') { const vp = pg.viewportSize(); await pg.setViewportSize({ width: vp.height, height: vp.width }); }
      await pg.evaluate(() => window.lanternfall.after());
      await pg.waitForTimeout(1200); // the camera glides
      const lv = await box(pg, '#lightview'), stage = await box(pg, '#stage');
      const r = await pg.evaluate(() => ({ landscape: window.lanternfall.landscape, inset: window.lanternfall.r.inset, foot: document.querySelector('#lightview .lv-foot').textContent }));
      assert.equal(r.landscape, side !== 'upright');
      if (side === 'upright') {
        const strip = await box(pg, '#hud-strip');
        assert.ok(lv.t >= strip.b, `below the strip (${lv.t} >= ${strip.b})`);
      } else assert.ok(!meets(lv, await box(pg, '#pad')), 'clear of the pad');
      assert.ok(lv.b - lv.t < 80, `short (${lv.b - lv.t} px)`);
      assert.ok(!meets(lv, await you()), 'clear of you');
      assert.ok(r.inset.top >= lv.b - stage.t, `the camera's clear box starts below it (${r.inset.top} >= ${lv.b - stage.t})`);
      assert.match(r.foot, /Hold a finger on a tile/);
    }
    await pg.evaluate(() => window.lanternfall.toggleLightview(false));
    const off = await pg.evaluate(() => window.lanternfall.r.inset.top);
    assert.equal(off, 0, 'its room goes with it (on its side the strip takes none)');
  } finally { await done(); }
});

await test('fixes9 phone-1: a find in the Lore of Ruin and a hint in the same action: the card waits for the hint, whatever order they came in', async () => {
  const { pg, done } = await phonePage();
  try {
    await depthOne(pg, 'f9-lore');
    await pg.waitForTimeout(5500); // the arrival's own toasts go
    const r = await pg.evaluate(() => {
      const ui = window.lanternfall, g = ui.game;
      document.getElementById('hint-toast')?.remove(); document.getElementById('lore-toast')?.remove();
      ui.heldHint = { id: 'f9', text: 'A hint in the same action.' }; // shown by the guide's after(), round the lore's
      g.fx = [];
      g.discover(g.loreLiveList().find((e) => !g.loreKnown(e.id)).id);
      ui.after(); // the lore's after() runs inside the guide's: the card asks first
      return { hint: !!document.getElementById('hint-toast'), lore: !!document.getElementById('lore-toast') };
    });
    assert.deepEqual(r, { hint: true, lore: false }, 'the hint shows and the card waits');
    await pg.waitForTimeout(800);
    assert.equal(await pg.evaluate(() => !!document.getElementById('lore-toast')), false, 'still waiting');
    // A hint that comes up while a card shows: the card steps back for it.
    await pg.evaluate(() => document.querySelector('#hint-toast button').click());
    await pg.waitForFunction(() => document.getElementById('lore-toast'), null, { timeout: 3000 });
    await pg.evaluate(() => window.lanternfall.hintToast({ id: 'f9', text: 'A hint on top.' }));
    assert.equal(await pg.evaluate(() => !!document.getElementById('lore-toast')), false, 'the card made way');
    await pg.evaluate(() => document.querySelector('#hint-toast button').click());
    await pg.waitForFunction(() => document.getElementById('lore-toast'), null, { timeout: 3000 });
  } finally { await done(); }
});

await test('fixes9 phone-4: on its side, an aim started with the action column scrolled down shows the verb, Next and Cancel', async () => {
  const { pg, done } = await phonePage();
  try {
    const vp = pg.viewportSize();
    await pg.setViewportSize({ width: vp.height, height: vp.width });
    await depthOne(pg, 'f9-aim');
    await pg.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.player.inv.push(g.makeItem('dagger')); ui.after(); document.getElementById('hint-toast')?.remove(); });
    await pg.waitForTimeout(200);
    await pg.evaluate(() => { const a = document.getElementById('actions'); a.scrollTop = a.scrollHeight; });
    assert.ok(await pg.evaluate(() => document.getElementById('actions').scrollTop) > 0, 'scrolled down');
    await pg.evaluate(() => { const ui = window.lanternfall, g = ui.game; ui.startThrow(g.player.inv[g.player.inv.length - 1].id); });
    await pg.waitForTimeout(200);
    const r = await pg.evaluate(() => {
      const a = document.getElementById('actions').getBoundingClientRect();
      return [...document.querySelectorAll('#tbar button')].slice(0, 3).map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), seen: r.top >= a.top - 1 && r.bottom <= a.bottom + 1 }; });
    });
    assert.deepEqual(r.map((x) => x.t), ['Throw', 'Next', 'Cancel']);
    assert.ok(r.every((x) => x.seen), JSON.stringify(r));
  } finally { await done(); }
});

await test('fixes9 phone-5: the folded guide chip is a button: Tab reaches it, Enter and space open it, a screen reader hears it expand', async () => {
  const { pg, done } = await sizedPage({ width: 560, height: 800 });
  try {
    await pg.evaluate(() => { const ui = window.lanternfall; ui.wantGuide = true; ui.newRun('f9-guide'); ui.closeModal(); ui.hideDistrictCard?.(true); document.getElementById('hint-toast')?.remove(); });
    const n = await ax(pg, '#guide-card .gc-toggle');
    assert.equal(n.role, 'button');
    assert.match(n.name, /First descent/);
    assert.equal(n.expanded, false);
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) { await pg.keyboard.press('Tab'); reached = await pg.evaluate(() => document.activeElement?.classList.contains('gc-toggle')); }
    assert.ok(reached, 'Tab reaches the chip');
    const turn = await pg.evaluate(() => window.lanternfall.game.s.turn);
    await pg.keyboard.press('Enter');
    assert.equal(await pg.evaluate(() => document.getElementById('guide-card').classList.contains('open')), true, 'Enter opens it');
    assert.equal((await ax(pg, '#guide-card .gc-toggle')).expanded, true);
    assert.equal(await pg.evaluate(() => getComputedStyle(document.getElementById('guide-off')).display !== 'none'), true, 'Hide the guide for good is there');
    await pg.keyboard.press(' ');
    assert.equal(await pg.evaluate(() => document.getElementById('guide-card').classList.contains('open')), false, 'space folds it');
    assert.equal(await pg.evaluate(() => window.lanternfall.game.s.turn), turn, 'and does not wait a turn');
    // A wide window: the card is whole, and its heading is no button.
    await pg.setViewportSize({ width: 1280, height: 800 });
    await pg.waitForTimeout(150);
    assert.equal(await pg.evaluate(() => !!document.querySelector('#guide-card .gc-toggle')), false);
  } finally { await done(); }
});

await test('fixes9 phone-8: a log read back in the wide layout follows the newest lines again once the window takes the phone layout', async () => {
  const { pg, done } = await sizedPage({ width: 1200, height: 800 });
  try {
    await depthOne(pg, 'f9-log');
    await pg.evaluate(() => { const ui = window.lanternfall, g = ui.game; for (let i = 1; i <= 40; i++) { g.s.turn++; g.msg(`Line ${i}.`); } ui.after(); });
    await pg.waitForTimeout(200);
    const lb = await box(pg, '#log');
    await pg.mouse.move((lb.l + lb.r) / 2, (lb.t + lb.b) / 2); await pg.mouse.wheel(0, -300); await pg.waitForTimeout(300);
    assert.equal(await pg.evaluate(() => window.lanternfall.logAtBottom), false, 'read back');
    await pg.setViewportSize({ width: 560, height: 800 }); await pg.waitForTimeout(300);
    for (let i = 41; i <= 45; i++) await pg.evaluate((i) => { const ui = window.lanternfall, g = ui.game; g.s.turn++; g.msg(`Line ${i}.`); ui.after(); }, i);
    await pg.waitForTimeout(200);
    const r = await pg.evaluate(() => { const l = document.getElementById('log'); return { phone: window.lanternfall.phone, gap: l.scrollHeight - l.scrollTop - l.clientHeight }; });
    assert.ok(r.phone && r.gap < 2, `the newest line in view (${JSON.stringify(r)})`);
  } finally { await done(); }
});

await test('fixes9 phone-6: on its side, the Light tray and the open guide stay above the Home indicator', async () => {
  const c = await browser.newContext({ ...devices['iPhone 15'], viewport: { width: 852, height: 393 } });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errors.push(e.message));
  try {
    const cdp = await c.newCDPSession(pg);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 59, right: 59, bottom: 21 } });
    await pg.goto(URL0);
    await pg.waitForFunction(() => window.lanternfall && document.querySelector('#sheet h2'), null, { timeout: 30000 });
    await pg.evaluate(() => { const ui = window.lanternfall; ui.wantGuide = true; ui.newRun('f9-safe'); ui.closeModal(); ui.hideDistrictCard?.(true); document.getElementById('hint-toast')?.remove(); });
    const edge = await pg.evaluate(() => innerHeight - 21);
    await pg.evaluate(() => window.lanternfall.setTray(true)); await pg.waitForTimeout(200);
    const low = await pg.evaluate(() => Math.max(...[...document.querySelectorAll('#lantern-tray button')].map((b) => b.getBoundingClientRect().bottom)));
    assert.ok(low <= edge, `the tray's buttons end above the indicator (${low} <= ${edge})`);
    await pg.evaluate(() => window.lanternfall.setTray(false));
    await pg.tap('#guide-card h4'); await pg.waitForTimeout(200);
    const g = await box(pg, '#guide-card');
    assert.ok(await pg.evaluate(() => document.getElementById('guide-card').classList.contains('open')));
    assert.ok(g.b <= edge && g.t >= 0, `the open guide ends above it (${JSON.stringify(g)}, ${edge})`);
  } finally { await c.close(); }
});

await test('fixes9 phone-7: on touch, the screen reader hears a hint line in the same touch words as the log shows', async () => {
  const { pg, done } = await phonePage();
  try {
    await depthOne(pg, 'f9-sr');
    await pg.evaluate(() => { const ui = window.lanternfall; ui.game.msg('Press D to hear what is round you.', 'hint'); ui.after(); });
    const r = await pg.evaluate(() => ({ log: [...document.querySelectorAll('#log p')].pop().firstChild.textContent, sr: document.getElementById('sr-log').textContent }));
    assert.match(r.log, /^Tap More › Describe/);
    assert.match(r.sr, /Tap More › Describe to hear what is round you/);
    assert.doesNotMatch(r.sr, /Press D/);
  } finally { await done(); }
});

await test('fixes9 review (phone): the Lightview key sits under the aiming banner, clear of the guide chip at Large, and the dashed square\'s label stays in sight', async () => {
  const { pg, done } = await phonePage();
  try {
    await depthOne(pg, 'f9-lv');
    await pg.evaluate(() => { const ui = window.lanternfall; ui.toggleLightview(true); ui.after(); });
    // The "seen from N" label, where the renderer puts it (its box: y - 0.7 of the font up).
    const label = () => pg.evaluate(async () => {
      const ui = window.lanternfall, C = CanvasRenderingContext2D.prototype, fill = C.fillText;
      let hit = null;
      C.fillText = function (t, x, y, ...a) { if (/^(seen from|unseen past)/.test(t)) hit = { t, top: y - 1 - 0.7 * parseFloat(/(\d+(?:\.\d+)?)px/.exec(this.font)[1]) }; return fill.call(this, t, x, y, ...a); };
      try { ui.after(); for (let i = 0; i < 3; i++) await new Promise((ok) => requestAnimationFrame(ok)); } finally { C.fillText = fill; }
      return { ...hit, inset: ui.r.inset.top };
    });
    for (const side of ['upright', 'on its side']) {
      if (side !== 'upright') { const vp = pg.viewportSize(); await pg.setViewportSize({ width: vp.height, height: vp.width }); }
      await pg.evaluate(() => window.lanternfall.after());
      await pg.waitForTimeout(1200); // the camera glides
      const l = await label();
      assert.ok(l.t, `the label is drawn (${side})`);
      assert.ok(l.top >= l.inset, `${side}: "${l.t}" is below what covers the map (${l.top} >= ${l.inset})`);
    }
    const vp = pg.viewportSize();
    await pg.setViewportSize({ width: vp.height, height: vp.width }); // upright again
    // An aim's banner sits where the key does: the banner's words paint on top.
    await pg.evaluate(() => { const ui = window.lanternfall, g = ui.game; const d = g.makeItem('dagger'); g.player.inv.push(d); ui.after(); ui.startThrow(d.id); });
    await pg.waitForTimeout(400);
    const top = await pg.evaluate(() => {
      const ban = document.getElementById('banner'), lv = document.getElementById('lightview'), b = ban.getBoundingClientRect(), k = lv.getBoundingClientRect();
      lv.style.pointerEvents = 'auto';
      const x = (Math.max(b.left, k.left) + Math.min(b.right, k.right)) / 2, y = (Math.max(b.top, k.top) + Math.min(b.bottom, k.bottom)) / 2;
      const meet = b.left < k.right && k.left < b.right && b.top < k.bottom && k.top < b.bottom;
      const el = document.elementFromPoint(x, y);
      lv.style.pointerEvents = '';
      return { shown: !ban.hidden, meet, onTop: el?.closest('#banner, #lightview')?.id };
    });
    assert.ok(top.shown, 'aiming');
    if (top.meet) assert.equal(top.onTop, 'banner', 'the banner paints over the key');
    await pg.evaluate(() => window.lanternfall.endTarget());
    // Text size Large zooms the folded guide chip; the key moves down with it.
    for (const fs of ['large', 'normal', 'small']) {
      await pg.evaluate((fs) => { const ui = window.lanternfall; ui.meta.fontSize = fs; ui.applyFontSize(); ui.after(); }, fs);
      await pg.waitForTimeout(300);
      const chip = await pg.evaluate(() => { const gc = document.getElementById('guide-card'); return !!gc && !gc.hidden && !gc.classList.contains('open'); });
      assert.ok(chip, `the folded guide chip shows (${fs})`);
      const lv = await box(pg, '#lightview'), gc = await box(pg, '#guide-card');
      assert.ok(!meets(lv, gc), `${fs}: the key (top ${lv.t}) is clear of the chip (bottom ${gc.b})`);
    }
    // On its side at Large the key keeps the top right corner.
    await pg.evaluate(() => { const ui = window.lanternfall; ui.meta.fontSize = 'large'; ui.applyFontSize(); });
    await pg.setViewportSize({ width: vp.width, height: vp.height });
    await pg.evaluate(() => window.lanternfall.after());
    await pg.waitForTimeout(300);
    const side = await box(pg, '#lightview'), stage = await box(pg, '#stage');
    assert.ok(side.t - stage.t < 20 && !meets(side, await box(pg, '#pad')), `on its side at Large: the top right, clear of the pad (top ${side.t - stage.t})`);
  } finally { await done(); }
});

// ---------- round ten: the pack and the fight ----------
// A sword in hand and a spare dagger in the pack, on depth 1 with nothing about.
const swordAndDagger = (pg, seed) => pg.evaluate((seed) => {
  const ui = window.lanternfall; ui.newRun(seed); ui.closeModal(); ui.hideDistrictCard?.(true);
  const g = ui.game; g.enterLevel(1, { arrive: 'down' }); g.s.monsters = [];
  const p = g.player, sword = g.makeItem('shortsword');
  sword.veiled = false; sword.cursed = false; p.inv.push(sword); g.toggleEquip(sword.id);
  p.inv.push(g.makeItem('dagger'));
  // A tough rat in clear throwing reach, so the aim starts on it (an empty aim may face a wall).
  g.afterMove();
  let at = null;
  for (let r = 2; r <= 4 && !at; r++) for (let dy = -r; dy <= r && !at; dy++) for (let dx = -r; dx <= r && !at; dx++) {
    const x = p.x + dx, y = p.y + dy, path = g.throwPath(x, y, true), e = path[path.length - 1];
    if (e && e[0] === x && e[1] === y && !g.monsterAt(x, y)) at = [x, y];
  }
  const m = g.spawn('rat', at[0], at[1], { asleep: false, hunting: true }); m.hp = m.maxHp = 500; m.speed = 0; m.energy = -1e9;
  ui.after(); ui.hideDistrictCard?.(true); document.getElementById('hint-toast')?.remove();
}, seed);
const throwState = (pg) => pg.evaluate(() => {
  const ui = window.lanternfall, g = ui.game;
  return { aim: ui.targeting ? ui.targeting.mode : null, banner: document.getElementById('banner').hidden ? '' : document.getElementById('banner').textContent,
    daggers: g.player.inv.filter((it) => it.type === 'dagger' && !g.isEquipped(it)).length, weapon: g.equipped('weapon')?.type };
});

for (const how of ['v', 'Enter']) {
  await test(`round ten: v with a sword in hand aims a spare dagger, and ${how} throws it; the sword stays wielded`, async () => {
    await swordAndDagger(page, `r10-v-${how}`);
    const before = await throwState(page);
    assert.equal(before.weapon, 'shortsword');
    await page.keyboard.press('v');
    const aim = await throwState(page);
    assert.equal(aim.aim, 'throw', 'v opens a throw, not the refusal');
    assert.match(aim.banner, /^Throw dagger/);
    await page.keyboard.press(how);
    const after = await throwState(page);
    assert.equal(after.aim, null, `${how} let fly`);
    assert.equal(after.daggers, before.daggers - 1, 'a dagger left the pack');
    assert.equal(after.weapon, 'shortsword', 'the sword is still in hand');
  });
}

await test('round ten (phone): Shoot with a sword in hand aims a spare dagger; the aim bar\'s Throw throws it', async () => {
  const { pg, done } = await phonePage();
  try {
    await swordAndDagger(pg, 'r10-v-phone');
    const before = await throwState(pg);
    await pg.click('#tbar button[data-act="fire"]');
    assert.equal((await throwState(pg)).aim, 'throw');
    assert.equal(await pg.evaluate(() => document.querySelector('#tbar button[data-aim="fire"]')?.textContent), 'Throw');
    await pg.click('#tbar button[data-aim="fire"]');
    const after = await throwState(pg);
    assert.equal(after.aim, null);
    assert.equal(after.daggers, before.daggers - 1);
    assert.equal(after.weapon, 'shortsword');
  } finally { await done(); }
});

// A full pack (round ten, item 1, built at 22 places; the pack stays 18): every row shows, the counter reads full, the last row scrolls into view.
for (const [name, open_] of [['desktop 1280x800', () => sizedPage({ width: 1280, height: 800 })], ['iPhone 15', () => phonePage()]]) {
  await test(`round ten: a full pack (INV_MAX things) lists every row and the last one can be reached (${name})`, async () => {
    const { pg, done } = await open_();
    try {
      await depthOne(pg, 'r10-pack');
      const r = await pg.evaluate(async () => {
        const ui = window.lanternfall, g = ui.game, p = g.player, max = ui.game.invMax();
        const kinds = ['dagger', 'mace', 'spear', 'shortsword', 'leather', 'ring_light', 'stones', 's_map'];
        for (let i = 0; p.inv.length < max; i++) { const it = g.makeItem(kinds[i % kinds.length]); it.veiled = false; p.inv.push(it); }
        ui.after(); document.getElementById('hint-toast')?.remove();
        ui.showInventory('use');
        await new Promise((ok) => setTimeout(ok, 100));
        const rows = [...document.querySelectorAll('#sheet .inv .row')];
        const last = rows[rows.length - 1];
        last.scrollIntoView({ block: 'nearest' });
        await new Promise((ok) => setTimeout(ok, 100));
        const b = last.getBoundingClientRect(), list = last.closest('.list').getBoundingClientRect(), sheet = document.getElementById('sheet').getBoundingClientRect();
        const box = { top: Math.max(0, list.top, sheet.top), bottom: Math.min(innerHeight, list.bottom, sheet.bottom) };
        return { max, n: p.inv.length, rows: rows.length, counter: (document.getElementById('sheet').textContent.match(/\d+ of \d+ slots used/) || [''])[0], seen: b.top >= box.top - 1 && b.bottom <= box.bottom + 1 };
      });
      assert.equal(r.max, 18);
      assert.equal(r.n, r.max);
      assert.equal(r.rows, r.max, 'a row for each');
      assert.equal(r.counter, `${r.max} of ${r.max} slots used`);
      assert.ok(r.seen, 'the last row scrolls into view');
    } finally { await done(); }
  });
}

await test('no page errors', () => { assert.deepEqual(errors, []); });

await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
