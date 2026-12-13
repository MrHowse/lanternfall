// Mods loaded from a file on the live site (roadmap group 13b). Pure and
// Node-safe: no DOM, no storage. src/main.js loads the list before the registry
// is built; the title screen's Mods sheet (src/ui-mods.js) adds, switches and
// removes files.
//
// A mod from a file is kept in this browser only, as text:
//   localStorage['lanternfall.filemods.v1'] = [{ name, code, on }]
// (FILEMODS_KEY in src/store.js; never exported: an export file carries no code).
//
// It runs from a blob: URL, and a blob: URL has no folder, so a relative import
// inside it would have nowhere to resolve from. rewriteImports turns these forms
// into full URLs first, as if the file sat in the site's mods/ folder:
//   import x from './a.js'      export { y } from '../src/b.js'
//   import './c.js'             import('./d.js')
// Only specifiers in quotes that start with './' or '../' are rewritten. A bare
// name ('lodash'), a full URL, a root path ('/src/x.js') and an import() of a
// template string or a variable are left as they are (the last three fail in a
// blob, so a mod from a file should not use them). The rewrite is a plain text
// match: the same words inside a comment or a string are rewritten too, which is
// harmless.

// The most text one file may hold (storage is about 5 MB in all, saves included).
export const FILEMOD_MAX_CHARS = 200000;

const SPEC = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.\.?\/[^'"\n]*)\2/g;

// Rewrite relative import specifiers in `code` to full URLs against `base`
// (a folder URL ending in '/', e.g. new URL('mods/', location.href).href).
export function rewriteImports(code, base) {
  return String(code).replace(SPEC, (m, head, q, spec) => `${head}${q}${new URL(spec, base).href}${q}`);
}

// The stored list, cleaned: entries without a name or code are dropped, `on` is a boolean.
export function readFileMods(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const e of raw) {
    if (!e || typeof e.name !== 'string' || !e.name || typeof e.code !== 'string') continue;
    if (out.some((x) => x.name === e.name)) continue;
    out.push({ name: e.name, code: e.code, on: e.on !== false });
  }
  return out;
}

// Add a file (or replace the one with the same name), switched on. Returns a new list.
export function addFileMod(list, name, code) {
  const out = readFileMods(list).filter((e) => e.name !== name);
  out.push({ name, code, on: true });
  return out;
}

// Switch one on or off, or remove it. Each returns a new list.
export function setFileModOn(list, name, on) {
  return readFileMods(list).map((e) => (e.name === name ? { ...e, on: !!on } : e));
}
export function removeFileMod(list, name) {
  return readFileMods(list).filter((e) => e.name !== name);
}

// Is this a file the sheet should take? Returns a reason it isn't, or ''.
export function fileModProblem(name, code) {
  if (!/\.m?js$/i.test(name || '')) return `${name || 'That file'} is not a .js file.`;
  if (typeof code !== 'string' || !code.trim()) return `${name} is empty.`;
  if (code.length > FILEMOD_MAX_CHARS) return `${name} is too big to keep (over ${Math.round(FILEMOD_MAX_CHARS / 1000)} thousand characters).`;
  return '';
}

// Import every mod that is on. importCode(code) imports a module from its text
// (a blob: URL in the browser, a data: URL in Node) and returns its namespace.
// Returns { mods, failed, list }: the mods for buildRegistry (each tagged
// fileMod: true and file: its stored name), [{ name, error }] for each file that
// would not import or has no default export with setup(api), and the list with
// those switched off.
export async function loadFileMods(raw, base, importCode) {
  const list = readFileMods(raw), mods = [], failed = [];
  for (const e of list) {
    if (!e.on) continue;
    try {
      const ns = await importCode(rewriteImports(e.code, base));
      const def = ns?.default;
      if (!def || typeof def.setup !== 'function') throw new Error('it has no default export with a setup(api) function');
      mods.push({ ...def, name: typeof def.name === 'string' && def.name ? def.name : e.name, fileMod: true, file: e.name });
    } catch (err) {
      console.error('Mod from a file failed to load:', e.name, err);
      failed.push({ name: e.name, error: String(err?.message || err).split('\n')[0] });
    }
  }
  const off = new Set(failed.map((f) => f.name));
  return { mods, failed, list: list.map((e) => (off.has(e.name) ? { ...e, on: false } : e)) };
}

// A mod's setup(api) threw inside buildRegistry: switch its file off too.
export function switchOffFailed(list, failed) {
  const off = new Set(failed.map((f) => f.name));
  return readFileMods(list).map((e) => (off.has(e.name) ? { ...e, on: false } : e));
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// What the title screen says about files that failed, as HTML (names escaped), or ''.
export function failedNote(failed = []) {
  if (!failed.length) return '';
  const names = failed.map((f) => `${esc(f.name)} (${esc(f.error)})`);
  return `${failed.length === 1 ? 'A mod from a file' : `${failed.length} mods from files`} failed to load and ${failed.length === 1 ? 'is' : 'are'} switched off: ${names.join('; ')}. More is in the browser console. Fix the file and add it again, or switch it on under <b>Mods</b> to try once more.`;
}

// The browser's importCode: a module from text, through a blob: URL.
export async function importBlob(code) {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try { return await import(url); } finally { URL.revokeObjectURL(url); }
}

// Node's importCode (tools/exercise.mjs, tests): the same text through a data: URL.
export function importData(code) {
  return import(`data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`);
}
