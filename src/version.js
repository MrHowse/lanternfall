// Which version of Lanternfall this is (roadmap group 12, the version stamp).
//
// In the repository this always says 'local': a copy you run yourself. The
// site is published by .github/workflows/pages.yml, which runs
// tools/stamp-version.mjs on the copy it publishes, so there this file names the
// commit and its date, and version.json (at the top of the site) says the same.
//
// The title screen shows the version (src/ui-version.js), and asks the site's
// version.json, fresh, whether a newer one has been published since this page
// loaded, so that a browser holding old files says so instead of mixing them.
export const VERSION = { id: 'local', date: null };

// 'Version c2f51c2 · 2026-12-12', or 'Local copy' for a copy not published.
export function versionText(v = VERSION) {
  if (!v || !v.id || v.id === 'local') return 'Local copy (not the published site)';
  return `Version ${v.id}${v.date ? ` · ${v.date}` : ''}`;
}

// The published version, if it differs from the one this page is running:
// { id, date }, or null (same, a local copy, offline, or no version.json).
// fetchJson(url) returns the parsed JSON (tests pass their own).
export async function newerVersion(v = VERSION, fetchJson = defaultFetch) {
  if (!v || !v.id || v.id === 'local') return null;
  let live;
  try { live = await fetchJson('version.json'); } catch { return null; }
  if (!live || typeof live.id !== 'string' || !live.id || live.id === 'local' || live.id === v.id) return null;
  return { id: live.id, date: typeof live.date === 'string' ? live.date : null };
}

async function defaultFetch(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
