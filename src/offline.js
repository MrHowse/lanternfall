// Installable and offline (roadmap group 12). The published site registers its
// service worker (sw.js, at the top of the site) so that, once loaded, it plays
// with no network; manifest.webmanifest lets a browser install it as an app.
//
// Only a stamped copy registers (src/version.js): a copy you run yourself
// says 'local' and never has a service worker, so editing a file and reloading
// always shows the edit. Imported by src/main.js; the title screen's Reload
// button (src/ui-version.js) calls swapToNewest.
import { VERSION } from './version.js';

// The registration, or null (a local copy, no service workers, or it failed).
export let registration = Promise.resolve(null);

// nav: the browser's navigator (tests pass their own).
export function registerOffline(v = VERSION, nav = globalThis.navigator) {
  const sw = nav?.serviceWorker;
  if (!v || !v.id || v.id === 'local' || !sw?.register) return (registration = Promise.resolve(null));
  // 'none': the browser asks the server for sw.js itself on every check, never its HTTP cache.
  return (registration = sw.register('sw.js', { updateViaCache: 'none' }).catch(() => null));
}

// The title screen's note on stamped copies, in a browser with service workers
// (none in some private windows and locked-down browsers: no offline play, so
// no note). Not every browser can install web apps (Firefox on the desktop
// cannot), hence "many". nav: as registerOffline.
export function offlineText(v = VERSION, nav = globalThis.navigator) {
  if (!v || !v.id || v.id === 'local' || !nav?.serviceWorker) return '';
  return 'Plays offline once loaded, and many browsers can install it as an app.';
}

// The new version's worker, once it has installed and is waiting behind this
// one; null if there is none, it fails, or it takes longer than ms.
export function waitingWorker(reg, ms = 20000) {
  if (reg.waiting) return Promise.resolve(reg.waiting);
  const w = reg.installing;
  if (!w) return Promise.resolve(null);
  return new Promise((resolve) => {
    const done = () => resolve(reg.waiting || null);
    const timer = setTimeout(done, ms);
    w.addEventListener('statechange', () => {
      if (w.state === 'installed' || w.state === 'redundant') { clearTimeout(timer); done(); }
    });
  });
}

// "Reload to play it": the newer version's worker takes over the whole cache at
// once and the page reloads under it. With no worker (a local copy, or no
// service workers), or none waiting (it failed to install, say mid-publish),
// a plain reload. env: { nav, reload } (tests pass their own).
export async function swapToNewest(env = { nav: globalThis.navigator, reload: () => location.reload() }) {
  const reg = await registration;
  if (!reg) return env.reload();
  if (!reg.waiting) { try { await reg.update(); } catch { /* offline: keep what we have */ } }
  const w = await waitingWorker(reg);
  if (!w) return env.reload();
  env.nav.serviceWorker.addEventListener('controllerchange', () => env.reload(), { once: true });
  w.postMessage('skip');
}
