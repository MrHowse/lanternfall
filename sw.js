// Lanternfall's service worker (roadmap group 12: installable and offline).
//
// Only the published site uses it: src/offline.js registers it when the page's
// version is stamped (src/version.js), and tools/stamp-version.mjs, run by
// .github/workflows/pages.yml on the copy it publishes, stamps the line below
// with the commit and writes precache.json beside it. In the repository the
// line says 'local' and there is no precache.json.
//
// One cache per version, swapped whole:
//   install   fetch precache.json and every file it lists into 'lanternfall-<version>',
//             all or nothing, then check that the files are this version's.
//   activate  delete every other 'lanternfall-*' cache, then take over open pages.
//   fetch     same-origin GETs come from that cache (a page from index.html), else
//             the network; version.json, precache.json, this file, any request
//             made with cache 'no-store', other methods and other sites always
//             go to the network.
//   message   'skip' (sent by the title screen's Reload button) makes a new
//             version waiting behind this one take over now.
// It never touches localStorage, so saves, settings and the Chronicle are not its business.
const VERSION = 'local';
const PREFIX = 'lanternfall-';
const CACHE = PREFIX + VERSION;
const NETWORK_ONLY = new Set(['version.json', 'precache.json', 'sw.js']);

self.addEventListener('install', (e) => {
  // A worker left unstamped (a local copy served where a stamped one once ran)
  // takes over at once and then removes itself and every cache: see activate.
  e.waitUntil(VERSION === 'local' ? self.skipWaiting() : fill());
});

async function fill() {
  const r = await fetch('precache.json', { cache: 'no-store' });
  if (!r.ok) throw new Error(`precache.json: HTTP ${r.status}`);
  const list = await r.json();
  if (list.version !== VERSION) throw new Error(`precache.json is for ${list.version}, not ${VERSION}`);
  const cache = await caches.open(CACHE);
  try {
    // 'reload' skips the browser's HTTP cache, so no file comes from an older visit.
    await cache.addAll(list.files.map((f) => new Request(f, { cache: 'reload' })));
    // A publish landing mid-install could mix two versions: refuse, and the
    // browser tries again on a later visit.
    const v = await cache.match('src/version.js');
    if (!v || !(await v.text()).includes(`"id":${JSON.stringify(VERSION)}`)) throw new Error('the files are not all from this version');
  } catch (err) {
    await caches.delete(CACHE);
    throw err;
  }
}

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
    if (VERSION === 'local') { await caches.delete(CACHE); await self.registration.unregister(); return; }
    await self.clients.claim();
  })());
});

// The path of a request inside the site ('' for the site itself), or null when
// it is not this site's. tools/test-offline.mjs runs this file with a stand-in
// self and calls these two functions.
function sitePath(url, base = self.location.href) {
  const u = new URL(url), root = new URL('./', base);
  return u.origin === root.origin && u.pathname.startsWith(root.pathname) ? u.pathname.slice(root.pathname.length) : null;
}

// Whether a request is answered from the cache.
function cached(req, base) {
  if (VERSION === 'local' || req.method !== 'GET' || req.cache === 'no-store') return false;
  const p = sitePath(req.url, base);
  return p !== null && !NETWORK_ONLY.has(p);
}

self.addEventListener('fetch', (e) => {
  if (cached(e.request)) e.respondWith(answer(e.request));
});

async function answer(req) {
  const cache = await caches.open(CACHE);
  let hit = await cache.match(req);
  // The page itself, asked for as the folder (the manifest's start_url) or with a query.
  if (!hit && req.mode === 'navigate' && ['', 'index.html'].includes(sitePath(req.url))) hit = await cache.match('index.html');
  return hit || fetch(req);
}

self.addEventListener('message', (e) => {
  if (e.data === 'skip') self.skipWaiting();
});
