// The title screen's Mods sheet (roadmap group 13b): load a mod from a .js file
// on the live site, with no copy of the code needed. Files are kept in this
// browser (FILEMODS_KEY) and imported by src/main.js on the next page load,
// before the registry is built; the rules are in src/filemods.js. Each file has
// switches to turn it off or on and to remove it, and Reload applies the
// changes. A file that fails to load is switched off and the title screen says
// which. A run played with one is marked "modded" in the Chronicle (the record's
// `mods`); it still counts towards totals and unlocks. Installed with one line
// at the bottom of src/ui.js:
//   installModsUi(UI);
// The bot ignores it (UI only).
import { store, FILEMODS_KEY } from './store.js';
import { readFileMods, addFileMod, setFileModOn, removeFileMod, fileModProblem, failedNote } from './filemods.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);

// The warning, word for word (tools/test-filemods.mjs checks it is on the sheet).
export const FILEMOD_WARNING = 'A mod is code. It runs with the same access as the game, including your saves. Only load files you trust.';

// The small mark a modded run's record carries (title screen, Wall of Names). '' for most runs.
export function moddedMark(r) {
  const m = Array.isArray(r?.mods) ? r.mods : [];
  return m.length ? ` <small class="modded" title="Played with ${esc(m.join(', '))}, loaded from a file">modded</small>` : '';
}

// What the sheet lists: [{ name, on, loaded, failed }] (pure, for the tests).
// state: ui.fileModsState ({ failed, off }); loaded: reg.fileMods; names: the stored file's
// own name is what the list shows, and `loaded` says whether it is running now.
export function fileModRows(list, state = {}, loadedFiles = []) {
  const failed = new Map((state.failed || []).map((f) => [f.name, f.error]));
  return readFileMods(list).map((e) => ({ name: e.name, on: e.on, loaded: loadedFiles.includes(e.name), failed: failed.get(e.name) || null }));
}

export function installModsUi(UI) {
  const P = UI.prototype;

  // The title screen's note about files that failed to load, as HTML, or ''.
  P.fileModsNoteHtml = function fileModsNoteHtml() {
    const st = this.fileModsState || {};
    if (st.off) return `<p class="unlock">Mods from files are off for this page (<code>?nomods</code>). Load the page without it to switch them back on.${this.heldForMods() ? ' <span id="t-held">Your descent was played with mods from files, so it waits, untouched, until they are back. Switch off the one that breaks the game on the Mods sheet, then reload without <code>?nomods</code> to continue.</span>' : ''}</p>`;
    const note = failedNote(st.failed || []);
    return note ? `<p class="unlock bad">${note}</p>` : '';
  };

  // The line at the foot of the title screen: what loaded, and the Mods button.
  P.modsLineHtml = function modsLineHtml() {
    // A file mod is marked, so a copy of a built-in mod is not just its name twice.
    const fileOnes = this.reg.fileMods || [];
    const names = this.reg.builtInModNames ? [...this.reg.builtInModNames, ...fileOnes.map((n) => `${n} (from a file)`)] : this.reg.modNames || [];
    return `<p class="modsline" style="color:var(--dim);font-size:14px;margin-top:12px">${names.length ? `Mods loaded: ${esc(names.join(', '))}. ` : ''}<button class="btn mini" id="t-mods" title="Load a mod from a .js file, or switch one off">Mods</button></p>`;
  };

  P.showMods = function showMods(back = () => this.showTitle(), msg = '') {
    const list = readFileMods(store.get(FILEMODS_KEY, []));
    const st = this.fileModsState || {};
    // Which stored files are running now: the mods tagged fileMod in this page's registry.
    const rows = fileModRows(list, st, this.reg.fileModFiles || []);
    // The mods of mods/index.js, told apart by where they came from, not by name.
    const builtIn = this.reg.builtInModNames || [];
    const twins = (this.reg.fileMods || []).filter((n) => builtIn.includes(n));
    const state = (r) => (r.failed ? `failed: ${esc(r.failed)}` : r.on && r.loaded ? 'on'
      : r.on ? (st.off ? 'on (this page has ?nomods)' : 'on from the next load') : r.loaded ? 'off from the next load' : 'off');
    // Under ?nomods nothing from a file loaded, so a file that is on is not a change
    // to apply; the reload button then loads the page without ?nomods.
    // A file removed from the list while it runs here is a change too: it runs until the reload.
    const gone = st.off ? [] : (this.reg.fileModFiles || []).filter((f) => !list.some((e) => e.name === f));
    const changed = !st.off && (rows.some((r) => r.on !== r.loaded && !r.failed) || gone.length > 0);
    this.openModal(`
      <h2>Mods</h2>
      <p>A mod changes the game: new monsters, items, rules (see <code>MODDING.md</code>). Built in: ${builtIn.length ? esc(builtIn.join(', ')) : 'none'}.</p>
      <h3>From a file</h3>
      ${twins.length ? `<p class="unlock" id="m-twins">Both running, built in and from a file: ${esc(twins.join(', '))}. Its rules may apply twice; switch one off.</p>` : ''}
      <p class="unlock bad" id="m-warn"><b>${FILEMOD_WARNING}</b></p>
      <p class="k">Choose a <code>.js</code> file written like <code>mods/example.js</code>. It is kept in this browser, not in an export, and loads when the page reloads. Its <code>'./…'</code> and <code>'../…'</code> imports are read as if the file were in the site’s <code>mods/</code> folder. A descent played with one is marked <i>modded</i> in the Chronicle. If one breaks the game, add <code>?nomods</code> to the address to start without them.</p>
      <div class="btns"><button class="btn" id="m-add">Load a mod from a file…</button><input type="file" id="m-file" accept=".js,.mjs,text/javascript" hidden></div>
      <p id="m-msg" role="status" class="k">${esc(msg)}</p>
      ${rows.length || gone.length ? `<div class="scroll"><table class="runs modlist"><thead><tr><th>File</th><th>State</th><th></th></tr></thead><tbody>
        ${rows.map((r, i) => `<tr><td>${esc(r.name)}</td><td>${state(r)}</td><td class="n"><button class="btn mini" data-on="${i}">${r.on ? 'Turn off' : 'Turn on'}</button> <button class="btn mini" data-rm="${i}">Remove</button></td></tr>`).join('')}
        ${gone.map((f) => `<tr class="gone"><td>${esc(f)}</td><td>removed; runs until you reload</td><td></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="k" style="color:var(--dim)">No mods from files yet.</p>'}
      <div class="btns">
        <button class="btn ${changed ? 'main' : ''}" id="m-reload">${st.off ? 'Reload without <code>?nomods</code>' : 'Reload to apply'}</button>
        <button class="btn ${changed ? '' : 'main'}" id="m-back"><kbd>Esc</kbd> Back</button>
      </div>`,
    (e) => { if (e.key === 'Escape') { e.preventDefault(); back(); } });
    // name: the file just added or switched, whose failure at load (if any) no longer applies.
    const keep = (next, say, name = null) => {
      if (!store.set(FILEMODS_KEY, next)) { this.showMods(back, 'That could not be kept: this browser’s storage is full or switched off.'); return; }
      if (name && st.failed) st.failed = st.failed.filter((f) => f.name !== name);
      this.showMods(back, say);
    };
    $('m-add').onclick = () => $('m-file').click();
    $('m-file').onchange = async () => {
      const f = $('m-file').files?.[0];
      if (!f) return;
      let code = '';
      try { code = await f.text(); } catch { code = ''; }
      const bad = fileModProblem(f.name, code);
      if (bad) { this.showMods(back, bad); return; }
      const had = list.some((e) => e.name === f.name);
      keep(addFileMod(list, f.name, code), `${f.name} ${had ? 'replaced' : 'added'}. Reload to run it.`, f.name);
    };
    for (const b of document.querySelectorAll('#sheet [data-on]')) {
      b.onclick = () => { const r = rows[+b.dataset.on]; keep(setFileModOn(list, r.name, !r.on), `${r.name} is ${r.on ? 'off' : 'on'} from the next load.`, r.name); };
    }
    for (const b of document.querySelectorAll('#sheet [data-rm]')) {
      b.onclick = () => { const r = rows[+b.dataset.rm]; keep(removeFileMod(list, r.name), `${r.name} removed. Reload to leave it out.`, r.name); };
    }
    $('m-reload').onclick = () => {
      $('m-reload').disabled = true;
      if (!st.off) { location.reload(); return; }
      const u = new URL(location.href); u.searchParams.delete('nomods'); location.href = u.href;
    };
    $('m-back').onclick = back;
  };
}
