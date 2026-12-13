// Tests for offline play (roadmap group 12): the self-hosted fonts (fonts/,
// css/fonts.css, fonts/OFL.txt), the web manifest and its icons, the service
// worker (sw.js), its precache list written by tools/stamp-version.mjs, and its
// registration and the Reload swap (src/offline.js).
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, copyFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { stamp, precacheList, SW_LINE } from './stamp-version.mjs';
import { registerOffline, offlineText, swapToNewest, waitingWorker } from '../src/offline.js';

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

// ---------- 12a: the fonts ----------

// The files as Google Fonts served them (fonts.gstatic.com, December 2026). A
// changed hash means a changed font: check its licence and Reserved Font Name again.
const FONTS = {
  'AlegreyaSans-Regular.ttf': ['Alegreya Sans', 400, 'a94abe0d90d3851cd4854e5d5e9ed6e2f69442f0636b05e1771593aa82500c73'],
  'AlegreyaSans-Medium.ttf': ['Alegreya Sans', 500, '9062eb42daabd93e6071ba60f76162b9c52402cef71b305e352956241ade1dd9'],
  'AlegreyaSans-Bold.ttf': ['Alegreya Sans', 700, '5bd81a6704bdd6f8da8b0eceba723b384311e008fefdd92e782674f70a7d3ab7'],
  'AlegreyaSans-ExtraBold.ttf': ['Alegreya Sans', 800, '8e53eb9a8b2dbfc24702f5dfc895f7bab4bc1390229fac462175bcfde660d6fa'],
  'IMFELLEnglishSC-Regular.ttf': ['IM Fell English SC', 400, 'cc2cb93f30d52cc800eab494b54e5f038fb49d42c1ed59cb3b9e13488f2a5667'],
  'JetBrainsMono-Medium.ttf': ['JetBrains Mono', 500, '3386a05f6ece969e4537de6be894170d20558e82f7d56c8c5d332972ef172160'],
  'JetBrainsMono-ExtraBold.ttf': ['JetBrains Mono', 800, 'bc31e0b0583e8530795907883e768597bf7bdb4e47a65861dc393b4411439e22'],
};

await test('index.html loads no font, or anything else, from another site', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /googleapis|gstatic/);
  for (const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) assert.doesNotMatch(m[1], /^(https?:)?\/\//, `${m[1]} is on another site`);
  assert.ok(html.indexOf('css/fonts.css') > 0 && html.indexOf('css/fonts.css') < html.indexOf('css/style.css'), 'fonts.css before style.css');
  for (const f of ['css/style.css', 'src/render.js']) assert.doesNotMatch(read(f), /googleapis|gstatic/, f);
});

await test('every font in fonts.css is in fonts/, unmodified, with swap; each family and weight once', () => {
  const css = read('css/fonts.css');
  const faces = [...css.matchAll(/@font-face\{([^}]*)\}/g)].map((m) => m[1]);
  assert.equal(faces.length, Object.keys(FONTS).length);
  const seen = new Set();
  for (const f of faces) {
    const fam = f.match(/font-family:"([^"]+)"/)[1], w = Number(f.match(/font-weight:(\d+)/)[1]);
    const url = f.match(/url\(([^)]+)\)/)[1];
    assert.match(f, /font-display:swap/);
    const file = posix.normalize(posix.join('css', url));
    assert.ok(existsSync(join(ROOT, file)), `${file} exists`);
    const [fam2, w2, sha] = FONTS[posix.basename(file)] || [];
    assert.deepEqual([fam, w], [fam2, w2], file);
    assert.equal(createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex'), sha, `${file} is the file as served`);
    assert.ok(!seen.has(`${fam} ${w}`)); seen.add(`${fam} ${w}`);
  }
  // Only fonts and their licence in fonts/.
  assert.deepEqual(readdirSync(join(ROOT, 'fonts')).sort(), [...Object.keys(FONTS), 'OFL.txt'].sort());
  // The families style.css asks for are the ones served.
  for (const fam of ['Alegreya Sans', 'IM Fell English SC', 'JetBrains Mono']) assert.ok(read('css/style.css').includes(`"${fam}"`), fam);
});

await test('fonts/OFL.txt carries each copyright notice, the Reserved Font Name and the whole OFL 1.1', () => {
  const ofl = read('fonts/OFL.txt');
  for (const s of ['Copyright 2013 The Alegreya Sans Project Authors', '© 2007 Igino Marini', 'With Reserved Font Name IM FELL English SC',
    'Copyright 2020 The JetBrains Mono Project Authors', 'SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007',
    'PREAMBLE', 'DEFINITIONS', 'PERMISSION & CONDITIONS', '5) The Font Software, modified or unmodified', 'TERMINATION', 'DISCLAIMER',
    'OTHER DEALINGS IN THE FONT SOFTWARE.']) assert.ok(ofl.includes(s), s);
  for (const f of Object.keys(FONTS)) assert.ok(ofl.includes(f), `names ${f}`);
  assert.match(read('README.md'), /fonts\/OFL\.txt/, 'README credits the fonts');
});

// ---------- 12c: the manifest and icons ----------

const pngSize = (p) => { const b = readFileSync(join(ROOT, p)); assert.equal(b.toString('latin1', 1, 4), 'PNG', p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

await test('the manifest names the game, starts here, stands alone, and its icons exist at their sizes', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.name, 'Lanternfall');
  assert.equal(m.start_url, '.');
  assert.equal(m.display, 'standalone');
  assert.equal(m.background_color, '#0b0e10');
  assert.ok(read('css/style.css').includes(`--bg:${m.background_color}`), 'the page background');
  assert.equal(m.theme_color, '#ffb860');
  const sizes = [];
  for (const i of m.icons) {
    assert.ok(existsSync(join(ROOT, i.src)), i.src);
    if (i.type === 'image/png') { const [w, h] = pngSize(i.src); assert.equal(`${w}x${h}`, i.sizes, i.src); sizes.push(w); }
    else assert.equal(i.type, 'image/svg+xml');
  }
  assert.deepEqual(sizes.sort((a, b) => a - b), [192, 512], 'PNGs at 192 and 512 (an SVG alone may not install)');
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, new RegExp(`<meta name="theme-color" content="${m.theme_color}">`));
  assert.doesNotMatch(html, /href="data:,"/, 'a real icon');
  for (const m2 of html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"/g)) assert.ok(existsSync(join(ROOT, m2[1])), m2[1]);
});

// ---------- 12c: the stamp and the precache list ----------

// The files of the site as `git archive HEAD` would copy them once committed:
// tracked and new (not ignored) files. Without git, every file but dot folders.
function siteFiles() {
  try {
    const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' });
    return [...new Set(out.split('\0').filter(Boolean))].filter((f) => existsSync(join(ROOT, f)));
  } catch {
    return precacheList(ROOT).concat(['sw.js', 'version.json', 'package.json']);
  }
}
function copySite() {
  const dir = mkdtempSync(join(tmpdir(), 'lf-offline-'));
  for (const f of siteFiles()) { mkdirSync(dirname(join(dir, f)), { recursive: true }); copyFileSync(join(ROOT, f), join(dir, f)); }
  return dir;
}

// Every file the page needs: index.html's links and scripts, the ES import graph
// from each script, url()s in the style sheets, and the manifest's icons.
function neededFiles() {
  const need = new Set(['index.html']);
  const queue = [];
  const add = (p) => { if (!need.has(p)) { need.add(p); queue.push(p); } };
  for (const m of read('index.html').matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"/g)) add(posix.normalize(m[1]));
  while (queue.length) {
    const p = queue.shift();
    if (!existsSync(join(ROOT, p))) throw new Error(`${p} is linked but missing`);
    // Comment lines are left out: src/filemods.js shows import forms in its header.
    const text = /\.(js|css|webmanifest)$/.test(p) ? read(p).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n') : '';
    if (p.endsWith('.js')) {
      for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) add(posix.normalize(posix.join(posix.dirname(p), m[1])));
    } else if (p.endsWith('.css')) {
      for (const m of text.matchAll(/url\(["']?([^)"']+)["']?\)/g)) if (!/^(data:|https?:)/.test(m[1])) add(posix.normalize(posix.join(posix.dirname(p), m[1])));
    } else if (p.endsWith('.webmanifest')) {
      for (const i of JSON.parse(text).icons) add(posix.normalize(i.src));
    }
  }
  return need;
}

await test('the stamp lists every file the page needs for offline play, and nothing that is not the site', () => {
  const dir = copySite();
  try {
    const v = stamp(dir, 'abcdef0123456789abcdef0123456789abcdef01', '2026-12-13');
    const pre = JSON.parse(readFileSync(join(dir, 'precache.json'), 'utf8'));
    assert.equal(pre.version, v.id);
    const files = new Set(pre.files);
    const need = neededFiles();
    assert.ok(need.size > 100, `walked the import graph: ${need.size} files`);
    for (const f of need) assert.ok(files.has(f), `${f} is kept for offline play`);
    for (const f of ['mods/index.js', 'mods/example.js', 'src/offline.js', 'css/fonts.css', 'fonts/JetBrainsMono-Medium.ttf', 'icons/icon-512.png', 'manifest.webmanifest']) assert.ok(files.has(f), f);
    for (const f of pre.files) {
      assert.ok(existsSync(join(dir, f)), `${f} exists`);
      assert.doesNotMatch(f, /^(tools|\.github|node_modules)\/|^\.|\.md$|^(version\.json|sw\.js|precache\.json|package\.json)$/, `${f} is not kept`);
    }
    assert.deepEqual(pre.files, [...pre.files].sort(), 'sorted, so the list only changes when the files do');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

await test('the stamp writes the version into sw.js, and refuses (writing nothing) when the line is gone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lf-offline-'));
  try {
    mkdirSync(join(dir, 'src'));
    copyFileSync(join(ROOT, 'src/version.js'), join(dir, 'src/version.js'));
    copyFileSync(join(ROOT, 'sw.js'), join(dir, 'sw.js'));
    assert.ok(read('sw.js').includes(SW_LINE), 'the repository copy says local');
    stamp(dir, 'C0FFEE1', '2026-12-13');
    const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
    assert.ok(sw.includes(`const VERSION = "c0ffee1";`));
    assert.ok(!sw.includes(SW_LINE));
    assert.equal(sw.replace(`const VERSION = "c0ffee1";`, SW_LINE), read('sw.js'), 'only that line changes');
    // A sw.js without the line: nothing at all is written.
    copyFileSync(join(ROOT, 'src/version.js'), join(dir, 'src/version.js'));
    writeFileSync(join(dir, 'sw.js'), '// no version here\n');
    rmSync(join(dir, 'precache.json')); rmSync(join(dir, 'version.json'));
    assert.throws(() => stamp(dir, 'abcdef1', '2026-12-13'), /sw\.js no longer has the line/);
    assert.equal(readFileSync(join(dir, 'src/version.js'), 'utf8'), read('src/version.js'), 'version.js left unstamped');
    assert.ok(!existsSync(join(dir, 'precache.json')) && !existsSync(join(dir, 'version.json')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------- 12c: the service worker, run with a stand-in self ----------

const BASE = 'https://example.github.io/lanternfall/';
function loadSw(version = 'abc1234', files = { 'index.html': '<html>', 'src/version.js': null, 'src/main.js': '//' }) {
  const log = [];
  const stores = new Map();
  const handlers = {};
  const text = (s) => ({ ok: true, status: 200, text: async () => s, json: async () => JSON.parse(s) });
  const net = { ...files, 'src/version.js': files['src/version.js'] ?? `export const VERSION = ${JSON.stringify({ id: version, date: '2026-12-13' })};`, 'precache.json': JSON.stringify({ version, files: Object.keys(files) }) };
  const url = (u) => new URL(u, `${BASE}sw.js`).href;
  const self = {
    location: { href: `${BASE}sw.js` },
    registration: { scope: BASE, unregister: async () => { log.push('unregister'); return true; } },
    clients: { claim: async () => { log.push('claim'); } },
    skipWaiting: async () => { log.push('skipWaiting'); },
    addEventListener: (t, fn) => { handlers[t] = fn; },
  };
  const fetch = async (r, opts) => {
    const u = url(typeof r === 'string' ? r : r.url);
    log.push(`fetch ${u.slice(BASE.length)}${(opts?.cache || r.cache) ? ` (${opts?.cache || r.cache})` : ''}`);
    const p = u.slice(BASE.length);
    if (!(p in net)) return { ok: false, status: 404 };
    return text(net[p]);
  };
  const open = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      addAll: async (reqs) => { for (const r of reqs) { assert.equal(r.cache, 'reload', 'past the HTTP cache'); const res = await fetch(r); if (!res.ok) throw new Error('404'); m.set(url(r.url), res); } },
      match: async (r) => m.get(url(typeof r === 'string' ? r : r.url)),
    };
  };
  const caches = {
    open: async (n) => open(n),
    keys: async () => [...stores.keys()],
    delete: async (n) => { log.push(`delete ${n}`); return stores.delete(n); },
  };
  class Request { constructor(u, o = {}) { this.url = url(u); this.cache = o.cache || 'default'; this.method = o.method || 'GET'; this.mode = o.mode || 'cors'; } }
  const ctx = vm.createContext({ self, caches, fetch, Request, URL, console });
  const src = read('sw.js').replace(SW_LINE, `const VERSION = ${JSON.stringify(version)};`);
  vm.runInContext(src, ctx, { filename: 'sw.js' });
  const fire = async (type, extra = {}) => {
    let wait = null, responded = null;
    handlers[type]({ ...extra, waitUntil: (p) => { wait = p; }, respondWith: (p) => { responded = p; } });
    if (wait) await wait;
    return responded && (await responded);
  };
  return { ctx, log, stores, fire, Request, net };
}

await test('sw.js: only same-site GETs come from the cache; version.json, no-store, other sites and other methods do not', () => {
  const { ctx, Request } = loadSw();
  const c = (u, o) => ctx.cached(new Request(u, o));
  assert.equal(c(`${BASE}src/main.js`), true);
  assert.equal(c(`${BASE}fonts/JetBrainsMono-Medium.ttf`), true);
  assert.equal(c(BASE, { mode: 'navigate' }), true);
  assert.equal(c(`${BASE}version.json`), false, 'version.json asks the network');
  assert.equal(c(`${BASE}version.json?x=1`), false);
  assert.equal(c(`${BASE}precache.json`), false);
  assert.equal(c(`${BASE}sw.js`), false);
  assert.equal(c(`${BASE}src/main.js`, { cache: 'no-store' }), false, 'no-store asks the network');
  assert.equal(c(`${BASE}src/main.js`, { method: 'POST' }), false);
  assert.equal(c('https://fonts.gstatic.com/s/x.ttf'), false, 'another site');
  assert.equal(c('https://example.github.io/other/index.html'), false, 'another site on the same host');
  // src/version.js asks version.json with cache 'no-store'.
  assert.match(read('src/version.js'), /fetch\(url, \{ cache: 'no-store' \}\)/);
  assert.doesNotMatch(read('sw.js').replace(/\/\/.*$/gm, ''), /localStorage|indexedDB/, 'saves and the Chronicle are not its business');
});

await test('sw.js install: every listed file into this version\'s cache, all or nothing', async () => {
  const ok = loadSw('abc1234');
  await ok.fire('install');
  assert.deepEqual([...ok.stores.keys()], ['lanternfall-abc1234']);
  assert.equal(ok.stores.get('lanternfall-abc1234').size, 3);
  assert.ok(ok.log.includes('fetch precache.json (no-store)'));
  assert.ok(ok.log.includes('fetch src/main.js (reload)'));
  // A file missing: nothing kept, install fails.
  const miss = loadSw('abc1234');
  miss.net['precache.json'] = JSON.stringify({ version: 'abc1234', files: ['index.html', 'gone.js'] });
  await assert.rejects(miss.fire('install'));
  assert.equal(miss.stores.size, 0, 'the half-filled cache is deleted');
  // Files from another publish (mid-deploy): refused.
  const mixed = loadSw('abc1234', { 'index.html': '<html>', 'src/version.js': 'export const VERSION = {"id":"fff0000","date":null};' });
  await assert.rejects(mixed.fire('install'), /not all from this version/);
  assert.equal(mixed.stores.size, 0);
  // A precache list for another version: refused before fetching anything else.
  const other = loadSw('abc1234');
  other.net['precache.json'] = JSON.stringify({ version: 'fff0000', files: ['index.html'] });
  await assert.rejects(other.fire('install'), /is for fff0000/);
});

await test('sw.js activate drops older lanternfall caches only and takes over; skip makes a waiting one take over', async () => {
  const s = loadSw('abc1234');
  for (const n of ['lanternfall-0000000', 'lanternfall-abc1234', 'another-app']) await (await s.ctx.caches.open(n)).addAll([]);
  await s.fire('activate');
  assert.deepEqual([...s.stores.keys()].sort(), ['another-app', 'lanternfall-abc1234']);
  assert.ok(s.log.includes('claim'));
  assert.ok(!s.log.includes('skipWaiting'));
  await s.fire('message', { data: 'nonsense' });
  assert.ok(!s.log.includes('skipWaiting'));
  await s.fire('message', { data: 'skip' });
  assert.ok(s.log.includes('skipWaiting'));
});

await test('sw.js fetch: cache first, the page for its folder, the network for the rest', async () => {
  const s = loadSw('abc1234');
  await s.fire('install');
  s.log.length = 0;
  const go = (u, o) => s.fire('fetch', { request: new s.Request(u, o) });
  assert.equal(await (await go(`${BASE}src/main.js`)).text(), '//');
  assert.equal(await (await go(BASE, { mode: 'navigate' })).text(), '<html>', 'start_url "." is index.html');
  assert.equal(await (await go(`${BASE}index.html?seed=x`, { mode: 'navigate' })).text(), '<html>');
  assert.deepEqual(s.log, [], 'no network for cached files');
  assert.equal((await go(`${BASE}README.md`, { mode: 'navigate' })).status, 404, 'another page is not the game');
  assert.equal(await go(`${BASE}version.json`), null, 'not answered: the browser asks the network');
});

await test('sw.js left unstamped removes itself and every lanternfall cache', async () => {
  const s = loadSw('local');
  await (await s.ctx.caches.open('lanternfall-abc1234')).addAll([]);
  await s.fire('install');
  assert.ok(s.log.includes('skipWaiting'));
  assert.ok(!s.log.some((l) => l.startsWith('fetch')), 'caches nothing');
  await s.fire('activate');
  assert.equal(s.stores.size, 0);
  assert.ok(s.log.includes('unregister') && !s.log.includes('claim'));
  assert.equal(s.ctx.cached(new s.Request(`${BASE}src/main.js`)), false);
});

// ---------- 12c: registration and the Reload swap ----------

function fakeWorker() {
  const w = { state: 'installing', sent: [], fns: [], postMessage(m) { this.sent.push(m); }, addEventListener(t, fn) { this.fns.push(fn); } };
  w.become = (s) => { w.state = s; for (const f of w.fns) f(); };
  return w;
}
function fakeNav(reg) {
  const calls = [], fns = [];
  return {
    calls, fns,
    serviceWorker: {
      register: async (...a) => { calls.push(a); return reg; },
      addEventListener: (t, fn) => fns.push([t, fn]),
    },
  };
}

await test('only a stamped copy registers the service worker, from the top of the site, past the HTTP cache', async () => {
  const nav = fakeNav({});
  assert.equal(await registerOffline({ id: 'local', date: null }, nav), null);
  assert.equal(nav.calls.length, 0, 'a local copy never registers');
  assert.equal(await registerOffline({ id: 'abc1234', date: '2026-12-13' }, {}), null, 'no service workers');
  assert.deepEqual(await registerOffline({ id: 'abc1234', date: '2026-12-13' }, nav), {});
  assert.deepEqual(nav.calls, [['sw.js', { updateViaCache: 'none' }]]);
  const broken = { serviceWorker: { register: async () => { throw new Error('denied'); } } };
  assert.equal(await registerOffline({ id: 'abc1234' }, broken), null, 'a failure is quiet');
  const withSw = { serviceWorker: {} };
  assert.equal(offlineText({ id: 'local' }, withSw), '');
  assert.match(offlineText({ id: 'abc1234' }, withSw), /offline/);
  assert.equal(offlineText({ id: 'abc1234' }, {}), '', 'no service workers: no offline claim');
  assert.equal(offlineText({ id: 'abc1234' }, undefined), '', 'no navigator at all');
  assert.match(read('src/main.js'), /registerOffline\(\)/);
  assert.match(read('src/ui-version.js'), /swapToNewest\(\)/, 'the Reload button swaps');
});

await test('Reload: the waiting version takes over, then the page reloads; with none, a plain reload', async () => {
  // A new version already waiting.
  let reloads = 0;
  const w = fakeWorker(); w.state = 'installed';
  const reg = { waiting: w, installing: null, update: async () => { throw new Error('should not ask'); } };
  const nav = fakeNav(reg);
  await registerOffline({ id: 'abc1234' }, nav);
  await swapToNewest({ nav, reload: () => reloads++ });
  assert.deepEqual(w.sent, ['skip']);
  assert.equal(reloads, 0, 'waits for the new worker to take over');
  assert.equal(nav.fns[0][0], 'controllerchange');
  nav.fns[0][1]();
  assert.equal(reloads, 1);
  // Not yet installed: ask for it, wait for it, then swap.
  const w2 = fakeWorker();
  const reg2 = { waiting: null, installing: null, update: async () => { reg2.installing = w2; setTimeout(() => { reg2.waiting = w2; reg2.installing = null; w2.become('installed'); }, 5); } };
  const nav2 = fakeNav(reg2);
  await registerOffline({ id: 'abc1234' }, nav2);
  await swapToNewest({ nav: nav2, reload: () => reloads++ });
  assert.deepEqual(w2.sent, ['skip']);
  // It fails to install: a plain reload.
  const w3 = fakeWorker();
  const reg3 = { waiting: null, installing: null, update: async () => { reg3.installing = w3; setTimeout(() => { reg3.installing = null; w3.become('redundant'); }, 5); } };
  const nav3 = fakeNav(reg3);
  await registerOffline({ id: 'abc1234' }, nav3);
  const before = reloads;
  await swapToNewest({ nav: nav3, reload: () => reloads++ });
  assert.equal(reloads, before + 1);
  assert.deepEqual(w3.sent, []);
  // A local copy: a plain reload.
  await registerOffline({ id: 'local' }, nav3);
  await swapToNewest({ nav: nav3, reload: () => reloads++ });
  assert.equal(reloads, before + 2);
  // Nothing installing at all: no wait.
  assert.equal(await waitingWorker({ waiting: null, installing: null }), null);
  const slow = fakeWorker();
  assert.equal(await waitingWorker({ waiting: null, installing: slow }, 10), null, 'gives up after the wait');
});

// ---------- the publishing workflow ----------

await test('the Pages workflow stamps the whole copy it uploads, so sw.js and precache.json go out', () => {
  const wf = read('.github/workflows/pages.yml');
  const archive = wf.indexOf('git archive HEAD | tar -x -C _site'), st = wf.indexOf('node tools/stamp-version.mjs _site'), up = wf.indexOf('path: _site');
  assert.ok(archive > 0 && st > archive && up > st, 'copy, then stamp, then upload the same folder');
  assert.match(wf, /precache\.json/, 'the workflow says what the stamp writes');
  assert.ok(existsSync(join(ROOT, 'sw.js')) && existsSync(join(ROOT, 'manifest.webmanifest')), 'at the top of the site, so its scope is the whole site');
  assert.ok(!existsSync(join(ROOT, 'precache.json')), 'the repository has no precache list: only a stamped copy does');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
