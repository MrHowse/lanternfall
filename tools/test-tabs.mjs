#!/usr/bin/env node
// Two windows of the game in one browser (two tabs, or the installed app and a
// tab): they share storage, and neither may write its older copy over what the
// other stored (the storage batch, round three). Two pages in one Playwright
// context share localStorage and get each other's 'storage' events, as two tabs do.
// Needs Playwright and its Chromium; without them it says so and passes.
// Run with: node tools/test-tabs.mjs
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
async function open(ctx) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL0);
  await page.waitForFunction(() => window.lanternfall, null, { timeout: 30000 });
  return page;
}
const begin = (page, seed, name) => page.evaluate(([seed, name]) => { const ui = window.lanternfall; const b = ui.lastBuild(); b.name = name; ui.newRun(seed, b); ui.closeModal(); }, [seed, name]);
const die = (page) => page.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.die(g.player, null, 'fire'); ui.after(); });
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
const nights = async (page) => { const c = await stored(page, 'lanternfall.chronicle.v1'); return c && { night: c.night, runs: c.totals.runs, names: c.records.map((r) => r.name) }; };
// What the player sees and a screen reader is told, on the page's title screen.
const title = (page) => page.evaluate(() => {
  const note = document.getElementById('t-savenote');
  return { live: !!window.lanternfall.game, cont: !!document.getElementById('t-cont'), note: note?.textContent || null, role: note?.getAttribute('role') || null, focusInSheet: !!document.activeElement?.closest?.('#sheet') };
});

await test('Chronicle: nights ended in one tab are kept when an older tab ends one of its own', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx), B = await open(ctx);
  await begin(B, 'tabs-b1', 'Bea'); await die(B);
  await begin(B, 'tabs-b2', 'Bob'); await die(B);
  await begin(A, 'tabs-a1', 'Al'); await die(A);
  assert.deepEqual(await nights(A), { night: 3, runs: 3, names: ['Al', 'Bob', 'Bea'] });
  await ctx.close();
});

await test('settings: a change in one tab shows in the other at once and survives its next settings write', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx), B = await open(ctx);
  await B.evaluate(() => { const ui = window.lanternfall; ui.meta.fontSize = 'large'; ui.meta.hintsOff = true; ui.persist('lanternfall.meta.v1', ui.meta); });
  await A.waitForFunction(() => document.documentElement.dataset.fs === 'large', null, { timeout: 5000 });
  await A.evaluate(() => window.lanternfall.toggleSound());
  const m = await stored(A, 'lanternfall.meta.v1');
  assert.equal(m.fontSize, 'large'); assert.equal(m.hintsOff, true); assert.equal(m.sound, false);
  await ctx.close();
});

await test('descent: an older tab leaves a descent another tab saved on, and closing it writes nothing', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx);
  await begin(A, 'tabs-same', 'Al');
  const B = await open(ctx); // continues the same descent
  assert.equal(await B.evaluate(() => window.lanternfall.game?.player.name), 'Al');
  await B.evaluate(() => { const ui = window.lanternfall; ui.closeModal(); const g = ui.game; g.player.gold += 500; g.enterLevel(1); ui.after(); for (let i = 0; i < 20; i++) ui.command('wait'); ui.save(true); });
  const newer = await stored(B, 'lanternfall.save.v1');
  await A.waitForFunction(() => !window.lanternfall.game, null, { timeout: 5000 });
  const t = await title(A);
  assert.equal(t.cont, true, 'Continue is offered');
  assert.match(t.note, /saved in another window/);
  assert.equal(t.role, 'alert', 'and a screen reader is told');
  await A.close({ runBeforeUnload: true });
  await B.close({ runBeforeUnload: true });
  const C = await open(ctx);
  assert.deepEqual(await C.evaluate(() => ({ depth: window.lanternfall.game?.s.depth, gold: window.lanternfall.game?.player.gold })), { depth: 1, gold: newer.player.gold });
  await ctx.close();
});

await test('descent: a character who died in one tab is not brought back by another', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx);
  await begin(A, 'tabs-dead', 'Al');
  const B = await open(ctx);
  await die(A);
  await B.waitForFunction(() => !window.lanternfall.game, null, { timeout: 5000 });
  const t = await title(B);
  assert.equal(t.cont, false, 'nothing to continue');
  assert.match(t.note, /ended or was given up in another window/);
  await B.close({ runBeforeUnload: true });
  assert.equal(await stored(A, 'lanternfall.save.v1'), null);
  const C = await open(ctx);
  assert.equal(await C.evaluate(() => !!window.lanternfall.game), false);
  assert.equal((await nights(C)).runs, 1, 'counted once');
  await ctx.close();
});

// What is stored is read when New descent is pressed, not when the screen was
// drawn: a title screen or game-over sheet left open in one tab asks before it
// throws away a descent another tab started since (review of the storage batch).
const heading = (page) => page.evaluate(() => document.querySelector('#modal:not([hidden]) #sheet h2')?.textContent || null);
const savedName = async (page) => (await stored(page, 'lanternfall.save.v1'))?.player.name ?? null;
await test('descent: a title screen left open in one tab asks before a new descent there throws away another tab’s', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx); // on its title screen, nothing to continue
  assert.equal((await title(A)).cont, false);
  const B = await open(ctx);
  await begin(B, 'tabs-stale', 'Bea');
  await B.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.enterLevel(1); ui.after(); for (let i = 0; i < 20; i++) ui.command('wait'); ui.save(true); });
  await A.evaluate(() => document.getElementById('t-new').click());
  await A.evaluate(() => (document.getElementById('c-first') || document.getElementById('c-go')).click());
  assert.equal(await heading(A), 'Abandon this descent?');
  assert.equal(await savedName(A), 'Bea', 'nothing written yet');
  await A.evaluate(() => document.getElementById('a-back').click());
  assert.equal(await B.evaluate(() => window.lanternfall.game?.player.name), 'Bea');
  // Abandoning it is the player's choice; the other tab then says what happened.
  await A.evaluate(() => document.getElementById('t-new').click());
  await A.evaluate(() => (document.getElementById('c-first') || document.getElementById('c-go')).click());
  await A.evaluate(() => document.getElementById('a-yes').click());
  await B.waitForFunction(() => !window.lanternfall.game, null, { timeout: 5000 });
  const t = await title(B);
  assert.match(t.note, /Another window started a new descent/);
  assert.doesNotMatch(t.note, /Continue takes it up from there/);
  await ctx.close();
});

await test('descent: a game-over sheet left open in one tab asks before s (or New descent) throws away another tab’s', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx);
  await begin(A, 'tabs-over-a', 'Al'); await die(A);
  await A.waitForFunction(() => document.getElementById('o-same'), null, { timeout: 10000 });
  const B = await open(ctx);
  await begin(B, 'tabs-over-b', 'Bea');
  await A.keyboard.press('s');
  assert.equal(await heading(A), 'Abandon this descent?');
  await A.keyboard.press('Escape');
  assert.equal(await savedName(A), 'Bea');
  assert.equal(await B.evaluate(() => window.lanternfall.game?.player.name), 'Bea');
  // With nothing stored, s starts again at once, as ever.
  await die(B);
  await A.evaluate(() => window.lanternfall.showGameOver());
  await A.keyboard.press('s');
  assert.equal(await A.evaluate(() => window.lanternfall.game && !window.lanternfall.game.s.over && window.lanternfall.game.player.name), 'Al');
  await ctx.close();
});

// Round five: a window that did nothing, the same seed and name again, and cleared storage.
const play = (page, n) => page.evaluate((n) => { const ui = window.lanternfall; for (let i = 0; i < n; i++) ui.command('wait'); }, n);
const live = (page) => page.evaluate(() => { const g = window.lanternfall.game; return g && !g.s.over ? g.s.turn : null; });
await test('descent: a tab opened on the descent and closed (or hidden) untouched does not push the playing tab off it', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx);
  await begin(A, 'tabs-idle', 'Al');
  await play(A, 14); // the save at the 12th action is the last one stored
  const before = await stored(A, 'lanternfall.save.v1');
  const B = await open(ctx); // boots into that stored copy, and nothing is done in it
  assert.equal(await B.evaluate(() => window.lanternfall.game?.s.turn), before.turn);
  await play(A, 6);
  const turn = await live(A);
  // A tab switch (the page saves when it is hidden), then the tab is closed.
  await B.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await B.close({ runBeforeUnload: true }); // pagehide
  await A.waitForTimeout(300);
  assert.equal(await live(A), turn, 'A plays on');
  assert.equal((await title(A)).note, null);
  assert.equal((await stored(A, 'lanternfall.save.v1')).turn, before.turn, 'B wrote nothing');
  await ctx.close();
});

// Round six: what an untouched tab does on its own at boot (the lamplighter's
// next line on a guided descent), for a key that spends no time (D, g, <, z,
// v and S refusals), or closing the shop sheet its boot reopened, is only log,
// hint, guide or shop-door bookkeeping: it does not make that tab's older copy
// one to write. A turn taken in it still does.
await test('descent: a tab whose boot moved the guide on, that only looked, or that closed the shop it opened in, does not push the playing tab off it; one that played does', async () => {
  for (const how of ['guide', 'look', 'shop', 'play']) {
    const ctx = await browser.newContext();
    const A = await open(ctx);
    await begin(A, 'tabs-look', 'Al');
    await play(A, 3);
    if (how === 'guide') {
      // A guided descent whose lamplighter is due its second line: whichever window acts next says it.
      await A.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.s.guide = { obj: {}, lamp: { id: null, said: 1, at: -100, start: 0 }, hidden: false, done: null }; });
    }
    if (how === 'shop') {
      // A stands in a shop's door with its sheet open when the descent is stored.
      await A.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.s.shop = (g.level.shops.find((s) => s.id === 'general') || g.level.shops[0]).id; ui.after(); });
      assert.ok(await A.evaluate(() => !!window.lanternfall.modalKey), 'the shop sheet is open in A');
    }
    await A.evaluate(() => { const ui = window.lanternfall; ui.save(true); ui.actions = 1; }); // and no periodic save of A's own before B is closed
    const before = await stored(A, 'lanternfall.save.v1');
    const B = await open(ctx);
    assert.equal(await B.evaluate(() => window.lanternfall.game?.s.turn), before.turn);
    if (how === 'guide') assert.equal(await B.evaluate(() => window.lanternfall.game.s.guide.lamp.said), 2, 'the lamplighter spoke as B booted');
    if (how === 'look') {
      const said = () => B.evaluate(() => { const ui = window.lanternfall; return { n: ui.game.s.log.length, turn: ui.game.s.turn, open: !!(ui.modalKey || ui.targeting) }; });
      for (const k of ['D', 'g', '<', 'z', 'v', 'Shift+S']) {
        const was = await said();
        assert.equal(was.open, false, `nothing is open in B before ${k}`);
        await B.keyboard.press(k);
        const now = await said();
        assert.ok(now.n > was.n, `${k} reached the game and said something in B`);
        assert.equal(now.turn, before.turn, `${k} spent no time in B`);
        if (now.open) await B.keyboard.press('Escape'); // close only what the key opened
      }
    }
    if (how === 'shop') {
      assert.deepEqual(await B.evaluate(() => ({ open: !!window.lanternfall.modalKey, shop: window.lanternfall.game.s.shop })), { open: true, shop: before.shop }, 'B opened in the shop');
      await B.keyboard.press('Escape');
      assert.deepEqual(await B.evaluate(() => ({ open: !!window.lanternfall.modalKey, shop: window.lanternfall.game.s.shop, turn: window.lanternfall.game.s.turn })), { open: false, shop: null, turn: before.turn }, 'B only closed the shop');
    }
    if (how === 'play') await B.keyboard.press('.');
    await A.bringToFront();
    if (how === 'shop') await A.keyboard.press('Escape');
    await play(A, 6);
    const turn = await live(A);
    assert.equal((await stored(A, 'lanternfall.save.v1')).turn, before.turn, 'A has stored nothing since');
    await B.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await B.close({ runBeforeUnload: true });
    await A.waitForTimeout(300);
    if (how === 'play') {
      assert.equal((await stored(A, 'lanternfall.save.v1')).turn, before.turn + 1, 'B played a turn and stored it');
      assert.equal(await live(A), null, 'A gives way to it');
    } else {
      assert.equal(await live(A), turn, `A plays on (${how})`);
      assert.equal((await title(A)).note, null);
      assert.equal((await stored(A, 'lanternfall.save.v1')).turn, before.turn, `B wrote nothing (${how})`);
    }
    await ctx.close();
  }
});

// Hiding the guide card (its X, or Hide the guide for good) is the player's
// choice, not bookkeeping: a descent taken up with Continue keeps it when the
// tab is closed straight after, as it did before the check above.
await test('descent: the guide card hidden just after Continue stays hidden when the tab is closed and opened again', async () => {
  for (const which of ['guide-x', 'guide-off']) {
    const ctx = await browser.newContext();
    const A = await open(ctx);
    await A.evaluate(() => { const ui = window.lanternfall; ui.wantGuide = true; const b = ui.lastBuild(); b.name = 'Al'; ui.newRun('tabs-guide-hide', b); ui.closeModal(); });
    await play(A, 7);
    await A.evaluate(() => window.lanternfall.save(true));
    await A.close({ runBeforeUnload: true });
    const B = await open(ctx);
    await B.waitForFunction(() => window.lanternfall.game, null, { timeout: 30000 });
    assert.ok(await B.evaluate(() => !!document.getElementById('guide-card')), `the guide card shows after Continue (${which})`);
    await B.click('#' + which);
    await B.close({ runBeforeUnload: true });
    const C = await open(ctx);
    await C.waitForFunction(() => window.lanternfall.game, null, { timeout: 30000 });
    assert.deepEqual(await C.evaluate(() => ({ hidden: window.lanternfall.game.s.guide?.hidden, card: !!document.getElementById('guide-card') })), { hidden: true, card: false }, `the card stays hidden (${which})`);
    await ctx.close();
  }
});

await test('descent: a new descent on the same seed and name in another tab is told as a new descent', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx);
  await begin(A, 'tabs-again', 'Al');
  await A.evaluate(() => { const ui = window.lanternfall, g = ui.game; g.enterLevel(1); ui.after(); ui.save(true); });
  const B = await open(ctx);
  await begin(B, 'tabs-again', 'Al'); // "Same seed and character again", or Today's descent with the name it remembers
  await A.waitForFunction(() => !window.lanternfall.game, null, { timeout: 5000 });
  const t = await title(A);
  assert.match(t.note, /Another window started a new descent/);
  assert.doesNotMatch(t.note, /Continue takes it up from there/);
  await ctx.close();
});

await test('storage cleared (the browser’s clear-site-data, or localStorage.clear() in another tab): the tab keeps its descent and stores it again', async () => {
  const ctx = await browser.newContext();
  const A = await open(ctx);
  await begin(A, 'tabs-clear', 'Al'); await die(A); // one night in the Chronicle
  await begin(A, 'tabs-clear2', 'Al');
  await A.evaluate(() => { const ui = window.lanternfall; ui.zoomBy(4); for (let i = 0; i < 5; i++) ui.command('wait'); });
  const zoom = await A.evaluate(() => window.lanternfall.meta.zoom);
  const check = async (how) => {
    await A.waitForFunction(() => localStorage.getItem('lanternfall.save.v1'), null, { timeout: 5000 });
    assert.ok(await live(A), `${how}: the descent goes on`);
    assert.equal((await title(A)).note, null, `${how}: no other window is blamed`);
    assert.equal((await stored(A, 'lanternfall.save.v1')).turn, await live(A), `${how}: stored again`);
    assert.equal((await stored(A, 'lanternfall.meta.v1')).zoom, zoom, `${how}: the settings are kept`);
    assert.equal(await A.evaluate(() => window.lanternfall.r.zoom), zoom);
    assert.equal((await nights(A)).night, 1, `${how}: and the Chronicle`);
    assert.match(await A.evaluate(() => document.getElementById('log').textContent), /storage for Lanternfall was cleared/);
  };
  const B = await open(ctx); // on the title screen (it took the descent up: leave it)
  await B.evaluate(() => { window.lanternfall.reloadFromStore(); localStorage.clear(); });
  await check('localStorage.clear()');
  await play(A, 2); // played on since it stored it again: stored at once on the next clear too
  const cdp = await ctx.newCDPSession(A);
  await cdp.send('Storage.clearDataForOrigin', { origin: new URL(URL0).origin, storageTypes: 'local_storage' });
  await check('clear site data');
  await ctx.close();
});

await test('storage cleared: a tab that read the Chronicle earlier stores the latest one again, not its old copy', async () => {
  const ctx = await browser.newContext();
  const Stale = await open(ctx);
  await begin(Stale, 'tabs-old', 'Old'); await die(Stale);
  await Stale.evaluate(() => window.lanternfall.showTitle()); // then left on the title screen
  const Dier = await open(ctx);
  await begin(Dier, 'tabs-new', 'New'); await die(Dier);
  assert.deepEqual((await nights(Dier)).names, ['New', 'Old']);
  await Dier.close(); // the tab with the newer night is closed: only the stale one is left to store it again
  const C = await ctx.newPage(); await C.goto(URL0.replace('index.html', 'version.json')); // not a game page
  await C.evaluate(() => localStorage.clear());
  await C.waitForFunction(() => localStorage.getItem('lanternfall.chronicle.v1'), null, { timeout: 5000 });
  assert.deepEqual((await nights(C)).names, ['New', 'Old'], 'the newer night is kept');
  await ctx.close();
});

await test('storage cleared: a tab opened on the descent and left untouched does not push the playing tab off it', async () => {
  for (const bFirst of [false, true]) {
    const ctx = await browser.newContext();
    const early = bFirst ? await open(ctx) : null; // B's page, opened before A's (the browser tells the pages in some order)
    const A = await open(ctx);
    await begin(A, 'tabs-clear-race', 'Al');
    await play(A, 14);
    let B = early;
    if (B) await B.evaluate(() => { const ui = window.lanternfall; ui.closeModal(); ui.boot(); }); // Continue: takes up the turn-12 save
    else B = await open(ctx); // boots into the turn-12 save
    await play(A, 6); // nothing is done in B
    const turn = await live(A);
    const C = await ctx.newPage(); await C.goto(URL0.replace('index.html', 'version.json'));
    await C.evaluate(() => localStorage.clear());
    await A.waitForFunction(() => localStorage.getItem('lanternfall.save.v1'), null, { timeout: 5000 });
    await A.waitForTimeout(300);
    const how = bFirst ? 'B opened first' : 'B opened last';
    assert.equal(await live(A), turn, `A plays on (${how})`);
    assert.equal((await title(A)).note, null);
    assert.equal((await stored(A, 'lanternfall.save.v1')).turn, turn, `A’s progress is what is stored (${how})`);
    assert.equal(await live(B), null, `B gives way (${how})`);
    await ctx.close();
  }
});

await test('no page errors', () => { assert.deepEqual(errors, []); });

await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
