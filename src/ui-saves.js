// Export, import and Undo import, from the title screen (roadmap group 3).
// One JSON file holds the run in progress, the settings and the Chronicle
// (src/transfer.js reads and writes the format). Importing replaces those
// three here, but only after a confirm that shows both sides, and only once what is
// here has been copied to lanternfall.backup, which Undo import puts back.
// Everything goes through the one store (src/store.js). No network: the file
// is downloaded from a Blob link and read from an <input type=file>. On an
// iPhone's Home Screen app, where a Blob download is unreliable, Export hands
// the file to the share sheet instead, or shows its text to copy (group 14).
import { Game, SAVE_VERSION } from './game.js';
import { store, readMeta, SAVE_KEY, META_KEY, OLD_SAVE_KEY, BACKUP_KEY } from './store.js';
import { CHRONICLE_KEY, CHRONICLE_VERSION, readChronicleText } from './chronicle.js';
import { EXPORT_FORMAT, EXPORT_VERSION, makeExport, readExport, sideSummary, exportFileName } from './transfer.js';
import { DEFAULT_VOLUME } from './audio.js';

// The keys an import replaces, and so the ones its backup keeps, as raw text.
export const REPLACED_KEYS = [SAVE_KEY, META_KEY, CHRONICLE_KEY, OLD_SAVE_KEY];

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const parse = (t) => { try { return t ? JSON.parse(t) : null; } catch { return null; } };

// Put raw texts back under their keys (null removes the key). Every key in
// `keys` is cleared first, so a larger text still stored under one of them
// never stands in the way of a smaller one going back under another. Returns
// false if any write failed.
function writeKeys(keys) {
  for (const k of Object.keys(keys)) store.del(k);
  let ok = true;
  for (const [k, v] of Object.entries(keys)) if (v != null && !store.setRaw(k, v)) ok = false;
  return ok;
}

// A stored backup, if there is a usable one: { taken, keys }.
export function readBackup() {
  const b = store.get(BACKUP_KEY, null);
  if (!b || b.format !== EXPORT_FORMAT || b.kind !== 'backup' || !b.keys || typeof b.keys !== 'object') return null;
  return b;
}

// Is this an iPhone or iPad (an iPad says it is a Mac, but has a touchscreen)?
export const isIOS = (nav = globalThis.navigator) => !!nav && (/iP(hone|ad|od)/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1));
// Opened from the Home Screen, not in a browser tab?
export const isStandalone = (nav = globalThis.navigator, mm = globalThis.matchMedia) => nav?.standalone === true || (typeof mm === 'function' && mm('(display-mode: standalone)').matches);
// How Export hands over the file: 'download' (a Blob link, as ever), 'share'
// (the share sheet, on an iOS Home Screen app that can share files) or 'copy'
// (the text in a sheet to copy, when it can do neither). Pure; tools/test-touch.mjs.
export function exportRoute({ ios, standalone, canShareFiles }) {
  if (!(ios && standalone)) return 'download';
  return canShareFiles ? 'share' : 'copy';
}
export const IOS_SAVES_NOTE = 'On an iPhone, the Home Screen app keeps its own saves, apart from Safari’s: Export here, then Import there.';

export function installSavesUi(UI) {
  const P = UI.prototype;

  // ---------- what is here ----------
  P.liveSave = function () { return this.game && !this.game.s.over ? this.game.toJSON() : null; };
  P.exportData = function (now = Date.now()) {
    const save = this.liveSave() || store.get(SAVE_KEY, null);
    // A newer game's Chronicle goes into the file as that game stored it (chronNewer).
    const chronicle = this.chronicle(), stored = this.chronNewer ? store.get(CHRONICLE_KEY, null) : null;
    return makeExport({ chronicle: stored || chronicle, settings: this.meta, save, exported: now });
  };
  P.sideHere = function () { return sideSummary(this.chronicle(), this.liveSave() || store.get(SAVE_KEY, null)); };

  // ---------- import (no DOM: the confirm is below) ----------
  P.readImportText = function (text) {
    return readExport(text, { saveVersion: SAVE_VERSION, checkSave: (s) => new Game(this.reg, s) });
  };
  // Replace the Chronicle, settings and descent here with `data` (from
  // readImportText). Returns { ok, note }. If it fails, what was here is put
  // back, and so is the earlier Undo import copy (or none, if there was none).
  P.importData = function (data) {
    // The descent in progress is stored first, so the backup has the latest of it.
    if (this.game && !this.game.s.over) this.save(true);
    const before = Object.fromEntries(REPLACED_KEYS.map((k) => [k, store.raw(k)]));
    const backup = { format: EXPORT_FORMAT, version: EXPORT_VERSION, kind: 'backup', taken: Date.now(), keys: before };
    const prevBackup = store.raw(BACKUP_KEY);
    if (!store.set(BACKUP_KEY, backup)) {
      return { ok: false, note: store.works()
        ? 'The browser had no room to keep a copy of what is here, so nothing was changed.'
        : 'This browser is not letting the page keep anything (a private or locked-down window?), so nothing was changed.' };
    }
    const keys = {
      [META_KEY]: JSON.stringify(data.settings),
      [CHRONICLE_KEY]: JSON.stringify(data.chronicle),
      [SAVE_KEY]: data.save ? JSON.stringify(data.save) : null,
    };
    // A descent from another version follows the usual rule: set aside, not deleted.
    if (data.aside) keys[OLD_SAVE_KEY] = JSON.stringify(data.aside);
    if (!writeKeys(keys)) {
      // Clear everything the import wrote, then put back what was here.
      const putBack = writeKeys(before);
      // What is in memory is still this window's own, whatever storage holds
      // now: it is stored again as play goes on, not dropped as another window's.
      this.saveText = store.raw(SAVE_KEY); this.sawMeta();
      if (this.chron) this.chronText = store.raw(CHRONICLE_KEY);
      if (!putBack) {
        // The copy just taken is the only full one now: keep it, and say so.
        // What is in memory (the Chronicle, settings and any descent) is still
        // what was here, and is stored again as play goes on.
        return { ok: false, note: 'The browser would not hold the imported data, and then would not take back everything that was here either. A full copy of what was here is kept: free some browser storage, then press Undo import to put it all back.' };
      }
      // No import happened, so the Undo import copy is the one there was before.
      if (prevBackup == null) store.del(BACKUP_KEY);
      else if (!store.setRaw(BACKUP_KEY, prevBackup)) {
        store.del(BACKUP_KEY);
        return { ok: false, note: 'The browser would not hold the imported data, so what was here has been put back as it was. The copy an earlier import kept for Undo import would not fit back, so that import can no longer be undone.' };
      }
      return { ok: false, note: 'The browser would not hold the imported data, so what was here has been put back as it was.' };
    }
    this.chronPending = null; // the imported Chronicle replaces this window's, unstored nights too
    this.reloadFromStore();
    const s = sideSummary(data.chronicle, data.save);
    const aside = data.aside ? ` The file’s descent was saved by ${data.asideWhich === 'newer' ? 'a newer' : 'an older'} version of Lanternfall and can’t be continued here, so it has been set aside in this browser, not deleted.${data.asideWhich === 'newer' ? ' The newest version of the game takes it up again.' : ''}` : '';
    return { ok: true, note: `Imported: ${s.nights} ${s.nights === 1 ? 'night' : 'nights'} in the Chronicle${s.run ? ', and a descent to continue' : ''}.${aside} Undo import puts back what was here before.` };
  };
  // Put back what the last import replaced. Everything here now goes: what the
  // import brought, and anything played since. Returns { ok, note }.
  P.undoImport = function () {
    const b = readBackup();
    if (!b) return { ok: false, note: 'There is no import to undo.' };
    const keys = Object.fromEntries(REPLACED_KEYS.map((k) => [k, typeof b.keys[k] === 'string' ? b.keys[k] : null]));
    this.chronPending = null; // what goes back replaces this window's Chronicle, unstored nights too
    if (!writeKeys(keys)) {
      // Storage now holds some of each. Take it from storage, so nothing in
      // memory writes over what did go back; the copy stays for another try.
      this.reloadFromStore();
      return { ok: false, note: `The browser would not take it all back. The copy is still kept under ${BACKUP_KEY}; free some storage and press Undo import again.` };
    }
    store.del(BACKUP_KEY);
    this.reloadFromStore();
    // A descent from another version that went back is set aside, as boot does (and offerUndo said).
    const s = store.get(SAVE_KEY, null);
    if (s && !s.over && (s.v ?? 1) !== SAVE_VERSION) this.setAsideSave(s, store.raw(SAVE_KEY));
    return { ok: true, note: 'The import is undone: everything is as it was before it.' };
  };
  // Forget what is in memory and take it all from storage again: the
  // Chronicle, settings (applied at once) and the descent, if any.
  P.reloadFromStore = function () {
    if (this.auto) this.stopAuto?.();
    this.game = null; this.r?.setGame?.(null); this.targeting = null; this.overShown = false;
    this.chron = null; this.chronUnreadable = false;
    this.nightChanges = null; this.nightPage = null; // a skipped Night card's news was the old Chronicle's
    this.oldSave = null; this.oldSaveKept = false; this.loadFailed = false;
    this.readSettings(); this.applySettings();
    if (typeof document !== 'undefined') this.clearPanels();
  };

  // ---------- more than one window (two tabs, or the installed app and a tab) ----------
  // Storage is shared and each window keeps its own copy in memory. The
  // Chronicle is read again whenever another window has stored it (chronicle()
  // in src/ui-chronicle.js); settings and the descent are handled here.
  // The settings as stored (always an object: src/store.js), and what this window saw.
  P.readSettings = function () {
    this.meta = readMeta();
    this.sawMeta();
  };
  P.sawMeta = function () { this.metaSeen = { raw: store.raw(META_KEY), mine: JSON.stringify(this.meta) }; };
  // Before the settings are stored: if another window stored them since this
  // one last saw them, take its settings and lay over them only what this window changed.
  P.mergeMeta = function () {
    const seen = this.metaSeen;
    if (!seen || store.raw(META_KEY) === seen.raw) return this.meta;
    const was = parse(seen.mine) || {}, now = readMeta();
    for (const k of new Set([...Object.keys(was), ...Object.keys(this.meta)])) {
      if (JSON.stringify(this.meta[k]) === JSON.stringify(was[k])) continue;
      if (k in this.meta) now[k] = this.meta[k]; else delete now[k];
    }
    this.meta = now;
    this.applySettings();
    return now;
  };
  // Put the settings in this.meta into effect at once.
  P.applySettings = function () {
    if (this.sfx) {
      for (const k of Object.keys(DEFAULT_VOLUME)) this.sfx.setVolume?.(k, this.meta.audio?.[k] ?? DEFAULT_VOLUME[k]);
      this.sfx.on = this.meta.sound !== false;
    }
    if (this.r) this.r.zoom = this.meta.zoom || 26;
    this.applyMotion?.(); this.applyFontSize?.();
    // Lightview too (src/ui-lightview.js), either way.
    this.lightview = !!this.meta.lightview; if (this.r) this.r.lightview = this.lightview; this.drawLightviewPanel?.();
    if (typeof document !== 'undefined') { this.soundLabel?.(); this.relabelKeys?.(); }
  };
  // Has another window saved this descent since this one took it up, ended it,
  // or started another? Then this window must not write its older copy over
  // that (or bring a dead character back).
  P.saveTaken = function () {
    const g = this.game;
    return !!(g && !g.s.over && this.saveText !== undefined && store.raw(SAVE_KEY) !== this.saveText);
  };
  // If so, this window stops here, drops its copy and says why on the title screen.
  P.leaveDescent = function () {
    if (!this.saveTaken()) return false;
    const now = store.raw(SAVE_KEY), s = parse(now), g = this.game;
    // Another window started a new descent: each descent has its own runId (UI.newRun);
    // descents saved before there was one are told apart by seed and name.
    const other = s && (s.runId || g.s.runId ? s.runId !== g.s.runId : s.seed !== g.s.seed || s.player?.name !== g.player.name);
    this.reloadFromStore();
    this.saveText = undefined;
    this.saveNote = { bad: true, text: other
      ? 'Another window started a new descent, so this one stopped rather than save over it. Continue takes up that new descent.'
      : now
      ? 'This descent was saved in another window since, so this one stopped rather than save over it. Continue takes it up from there.'
      : 'This descent ended or was given up in another window, so this one stopped rather than bring it back.' };
    this.showTitle();
    return true;
  };
  // A 'storage' event: another window wrote `key` (null: storage was cleared,
  // or this page came back from the browser's cache and may have missed some).
  // `cleared`: the browser's storage for the game was cleared (its clear-site-data,
  // or localStorage.clear()); from the cache, everything gone reads as cleared.
  P.onStorage = function (key, cleared = key == null && [SAVE_KEY, META_KEY, CHRONICLE_KEY].every((k) => store.raw(k) == null)) {
    if (cleared) this.storageCleared();
    if ((key == null || key === META_KEY) && this.metaSeen && store.raw(META_KEY) !== this.metaSeen.raw) {
      this.readSettings(); this.applySettings();
    }
    // Keep this window's Chronicle the latest stored, so what it stores again after a clear is not older.
    if ((key == null || key === CHRONICLE_KEY) && this.chron) this.chronicle();
    if (key == null || key === SAVE_KEY) this.leaveDescent();
  };
  // The storage was cleared: no other window ended this descent or chose those
  // settings, and the player may have cleared it to make room (as the warning
  // when a save will not fit asks). So this window keeps what it has in memory
  // and stores it again: the settings and Chronicle at once, unless another
  // window already has; the descent at once if this window is in view and has
  // changed it since it last stored it or took it up, or else at its next action,
  // hide or close if it is still missing (so a window left on an older copy of it
  // does not race the one being played). To start afresh, clear it with no game window open.
  P.storageCleared = function () {
    if (this.metaSeen && this.metaSeen.raw != null && store.raw(META_KEY) == null) {
      this.metaSeen.raw = null; this.persist(META_KEY, this.meta);
    }
    if (this.chron && this.chronText != null && store.raw(CHRONICLE_KEY) == null) {
      this.chronText = null; this.storeChronicle();
    }
    const g = this.game;
    if (g && !g.s.over && this.saveText != null && store.raw(SAVE_KEY) == null) {
      const changed = this.playedText(g.toJSON()) !== this.cleanText;
      this.saveText = null; // not stored now: the next save writes it
      g.msg('The browser’s storage for Lanternfall was cleared. This window keeps its descent, Chronicle and settings, and stores them again.', 'bad');
      if (!changed) this.cleanText = this.playedText(g.toJSON()); // that line is no change of this window's own
      if (typeof document !== 'undefined') this.renderLog?.();
      if (changed && (typeof document === 'undefined' || !document.hidden)) this.save(true);
    }
  };
  // Empty the header, log and side panel, which showed the descent just dropped.
  P.clearPanels = function () {
    for (const id of ['where', 'where-s', 'hud-strip', 'vitals', 'statuses', 'sight', 'gear', 'pack', 'pack-count', 'log', 'sr-log']) { const el = $(id); if (el) el.textContent = ''; }
    this.stripHtml = null;
    $('side-blocks')?.remove();
    $('guide-card')?.remove(); // the dropped descent's guide card and Lightview panel too
    if ($('lightview')) $('lightview').hidden = true;
    const mini = $('mini');
    mini?.getContext?.('2d')?.clearRect(0, 0, mini.width, mini.height);
  };

  // ---------- the file ----------
  P.downloadExport = function () {
    const now = new Date();
    const data = this.exportData(now.getTime());
    const name = exportFileName(now);
    const text = JSON.stringify(data), nav = navigator;
    let file = null;
    try { file = new File([text], name, { type: 'application/json' }); } catch { file = null; }
    const route = exportRoute({ ios: isIOS(nav), standalone: isStandalone(nav), canShareFiles: !!(file && nav.canShare?.({ files: [file] })) });
    if (route === 'share') {
      nav.share({ files: [file], title: name }).then(() => { this.saveNote = { bad: false, text: `Exported ${name}: keep it somewhere you can open it from (Files, say), then Import it.` }; this.showTitle(); },
        (e) => { if (e?.name !== 'AbortError') this.showExportText(text, name); });
      return;
    }
    if (route === 'copy') { this.showExportText(text, name); return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.hidden = true;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    const s = sideSummary(data.chronicle, data.save);
    // An unreadable stored Chronicle was copied aside at load; the fresh one is
    // what went into the file, and the player should know.
    const damaged = this.chronUnreadable ? ` The Chronicle stored here could not be read, so the file holds a fresh one; the damaged copy stays in this browser${this.chronUnreadable.key ? ` under ${this.chronUnreadable.key}` : ''} and is not in the file.` : '';
    this.saveNote = { bad: !!damaged, text: `Exported to ${name} (look in your downloads): the Chronicle (${s.nights} ${s.nights === 1 ? 'night' : 'nights'}), your settings${s.run ? ' and the descent in progress' : ''}.${damaged} If no file appeared, this page may not be allowed to download.` };
    this.showTitle();
  };
  // The export as text, to copy and keep (a Home Screen app that can neither
  // download nor share a file). Import reads a file, so paste it into one.
  P.showExportText = function (text, name) {
    const back = () => this.showTitle();
    this.openModal(`<h2>Export</h2>
      <p>This app cannot save a file here. Copy the text below into a note or a file named <b>${esc(name)}</b>, and Import that file where you want your Chronicle.</p>
      <textarea id="x-text" readonly rows="8" style="width:100%;font:16px var(--glyph);background:#0008;color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:8px">${esc(text)}</textarea>
      <div class="btns"><button class="btn main" id="x-copy">Copy</button><button class="btn" id="x-back"><kbd>Esc</kbd> Back</button></div>`,
    (e) => { if (e.key === 'Escape') { e.preventDefault(); back(); } });
    $('x-back').onclick = back;
    $('x-copy').onclick = () => {
      const ta = $('x-text'), done = () => { $('x-copy').textContent = 'Copied'; };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => { ta.select(); });
      else { ta.select(); try { if (document.execCommand('copy')) done(); } catch { /* select it, at least */ } }
    };
  };

  P.pickImport = function () {
    let input = $('t-file');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file'; input.id = 't-file'; input.accept = '.json,application/json'; input.hidden = true;
      $('sheet').appendChild(input);
    }
    input.value = '';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      let text = null;
      try { text = await f.text(); } catch { text = null; }
      this.offerImport(text);
    };
    input.click();
  };
  P.offerImport = function (text) {
    const r = typeof text === 'string' ? this.readImportText(text) : { ok: false, error: 'That file could not be read.' };
    if (!r.ok) { this.saveNote = { bad: true, text: `${r.error} Nothing here was changed.` }; this.showTitle(); return; }
    this.confirmReplace({
      title: 'Replace everything here?',
      here: this.sideHere(), hereLabel: 'Here now',
      there: sideSummary(r.data.chronicle, r.data.save || r.data.aside), thereLabel: 'In the file',
      thereAside: !!r.data.aside,
      notes: [
        r.data.exported ? `The file was exported on ${new Date(r.data.exported).toLocaleString()}.` : '',
        r.data.chronicleFrom < CHRONICLE_VERSION ? 'Its Chronicle comes from an older version of Lanternfall and will be brought up to date; nothing in it is lost.' : '',
        r.data.aside ? `Its descent was saved by ${r.data.asideWhich === 'newer' ? 'a newer' : 'an older'} version of Lanternfall and can’t be continued here, so it will be set aside in this browser, not deleted.${r.data.asideWhich === 'newer' ? ' The newest version of the game takes it up again.' : ''}` : '',
        'Importing replaces the Chronicle, the settings and any descent in progress here. What is here now is kept in this browser first, and <b>Undo import</b> on the title screen puts it back.',
      ],
      yes: 'Replace with the file',
      go: () => this.finishReplace(this.importData(r.data)),
    });
  };
  P.offerUndo = function () {
    const b = readBackup();
    if (!b) { this.saveNote = { bad: true, text: 'There is no import to undo.' }; this.showTitle(); return; }
    const save = parse(b.keys[SAVE_KEY]);
    const saveAside = !!(save && !save.over && save.v !== SAVE_VERSION); // goes back, but boot sets it aside
    this.confirmReplace({
      title: 'Undo the import?',
      here: this.sideHere(), hereLabel: 'Here now',
      there: sideSummary(readChronicleText(b.keys[CHRONICLE_KEY]).chron, save), thereLabel: 'Before the import',
      thereAside: saveAside,
      notes: [
        b.taken ? `The copy was kept on ${new Date(b.taken).toLocaleString()}.` : '',
        saveAside ? 'The descent from before the import was saved by another version of Lanternfall, so it can’t be continued; it will be set aside in this browser, not deleted.' : '',
        'Undoing puts back the Chronicle, settings and descent that were here before the import, and drops <b>everything here now</b>: what the import brought, and any nights, lore, legends and unlocks earned since, and the descent in progress. Export first if you want to keep any of it.',
      ],
      yes: 'Put back what was here',
      go: () => this.finishReplace(this.undoImport()),
    });
  };
  P.finishReplace = function (res) {
    this.saveNote = { bad: !res.ok, text: res.note };
    this.showTitle();
  };

  // ---------- the confirm: both sides side by side ----------
  P.confirmReplace = function (o) {
    const back = () => this.showTitle();
    const run = (s, aside) => (s.run ? `${esc(s.run.name || 'Someone')}, ${s.run.depth ? `depth ${s.run.depth}` : 'in town'}${s.run.level ? `, level ${s.run.level}` : ''}${aside ? ' <small>(set aside)</small>' : ''}` : 'None');
    const row = (label, a, b) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`;
    this.openModal(`
      <h2>${o.title}</h2>
      <div class="scroll"><table class="runs import-sides"><thead><tr><th></th><th scope="col">${o.hereLabel}</th><th scope="col">${o.thereLabel}</th></tr></thead><tbody>
        ${row('Nights in the Chronicle', o.here.nights, o.there.nights)}
        ${row('Descents won', o.here.wins, o.there.wins)}
        ${row('Lore of Ruin found', o.here.lore, o.there.lore)}
        ${row('Descent in progress', run(o.here), run(o.there, o.thereAside))}
      </tbody></table></div>
      ${o.notes.filter(Boolean).map((n) => `<p>${n}</p>`).join('')}
      <div class="btns">
        <button class="btn main" id="i-back"><kbd>Esc</kbd> Keep what is here</button>
        <button class="btn" id="i-yes">${o.yes}</button>
      </div>`,
    (e) => { if (e.key === 'Escape') { e.preventDefault(); back(); } }, false);
    $('i-back').onclick = back;
    $('i-yes').onclick = o.go;
  };

  // ---------- the title screen's buttons and note ----------
  const showTitle = P.showTitle;
  P.showTitle = function (...a) {
    const r = showTitle.apply(this, a);
    const btns = typeof document !== 'undefined' && document.querySelector('#sheet .btns');
    if (!btns || !$('t-new') || $('t-export')) return r; // the title itself, not a card shown in its place
    const add = (id, text, title, fn) => {
      const b = document.createElement('button');
      b.className = 'btn'; b.id = id; b.textContent = text; b.title = title; b.onclick = fn;
      btns.appendChild(b);
    };
    add('t-export', 'Export', 'Save your Chronicle, settings and any descent in progress to one file', () => this.downloadExport());
    add('t-import', 'Import', 'Load a Lanternfall export file in place of everything here (you are asked first)', () => this.pickImport());
    if (readBackup()) add('t-undo', 'Undo import', 'Put back what was here before the last import', () => this.offerUndo());
    // An iPhone: Safari and the Home Screen app keep apart, and Safari may clear
    // storage it thinks unused; ask once for it to be kept (no prompt on iOS).
    if (isIOS()) {
      const p = document.createElement('p');
      p.className = 'hint'; p.id = 't-ios'; p.textContent = IOS_SAVES_NOTE;
      btns.after(p);
      if (!this.persistAsked && this.chronicle?.().records?.length && navigator.storage?.persist) {
        this.persistAsked = true;
        navigator.storage.persisted?.().then((kept) => kept || navigator.storage.persist()).catch(() => {});
      }
    }
    if (this.saveNote) {
      const p = document.createElement('p');
      p.className = this.saveNote.bad ? 'unlock bad' : 'unlock'; p.id = 't-savenote';
      p.setAttribute('role', this.saveNote.bad ? 'alert' : 'status');
      p.textContent = this.saveNote.text;
      btns.before(p);
      this.saveNote = null; // said once
    }
    return r;
  };
}
