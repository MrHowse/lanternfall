// The Keys sheet (group 11f): change which key does what. Reached from Help and
// from Text and hints. Choose a row, press a key: the key is that action's (or
// that direction's letter) from then on, and whatever had it is told in a line
// ("x was Explore, which takes r instead"). Delete or Backspace clears a row, Esc cancels,
// Reset all goes back to the usual keys. Kept in meta.keys (settings, not the
// save); the rules are in src/keys.js.
//
// Also here: the action bar's key letters, the header's and action bar's
// tooltips, and hint and objective key chips follow the changes (relabelKeys,
// hintKey). Help's Keys tab and its move rows are built from the changed tables
// (src/ui-help.js). Prose (Help's paragraphs, hint sentences, What's new) still
// names the usual keys, and the sheet says so. Installed with one line at the
// bottom of src/ui.js:
//   installKeysUi(UI, KEYMAP);
// The pure parts (labels, the message after a change) are tested in tools/test-keys.mjs.
import { DIRS, DIR_IDS, DIR_LABEL, DIR_KEYS, bindKey, unbindAll, keysOf, dirKeysOf, isFixedKey, keyFor, cleanOverrides, isEmpty, IGNORED_KEYS } from './keys.js';
import { keyName, KEY_TEXT } from './ui-help.js';
import { META_KEY } from './store.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
// 'a', 'a and b', 'a, b and c'.
export const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

// Short names for the rows (Help's Keys tab has the long ones).
export const KEY_LABEL = {
  wait: 'Wait', explore: 'Explore', rest: 'Rest', zap: 'Zap', stairs: 'Down stairs', upstairs: 'Up stairs',
  pickup: 'Pick up or use', inv: 'Pack', throw: 'Throw', fire: 'Shoot', lantern: 'Shutter or open the lantern',
  char: 'Character', help: 'Help', sound: 'Sound on or off', soundsheet: 'Sound and motion', describe: 'Describe',
  zoomin: 'Zoom in', zoomout: 'Zoom out', menu: 'Title screen', dialdown: 'Lantern down a setting',
  dialup: 'Lantern up a setting', setdown: 'Set the lantern down', chronicle: 'Chronicle', knock: 'Knock',
  spill: 'Spill oil', lightview: 'Lightview', flash: 'Flash', lance: 'Lance', rites: 'Spells or prayers',
  riteagain: 'Last spell or prayer again',
};
const ARROWS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn' };
// A key as the sheet shows it.
export const showKey = (key) => ARROWS[key] || (/^Numpad\d$/.test(key) ? `numpad ${key.slice(6)}` : keyName(key));
// A row's name: an action of the keymap, or 'dir:n'.
export function targetLabel(target, keyHelp = {}) {
  if (target.startsWith('dir:')) return DIR_LABEL[target.slice(4)] || target;
  if (KEY_LABEL[target]) return KEY_LABEL[target];
  const words = keyHelp[target] || KEY_TEXT[target];
  if (words) return String(words).split(/[.:]/)[0];
  return target.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
}

// What the line under the sheet says after a key is pressed for a row: r is
// bindKey's (or unbindAll's) result. km, dr: the tables after the change.
export function bindMessage(r, key, target, km, dr, keyHelp = {}) {
  const L = (t) => targetLabel(t, keyHelp), K = (k) => showKey(k);
  if (r.refused === 'fixed') return `${K(key)} can’t be changed: Esc, Tab, Enter, the arrows, Home, End, Page Up, Page Down and the numpad stay as they are.`;
  if (r.refused === 'letter') return 'A move takes a letter: Shift and that letter runs.';
  if (r.refused === 'run') return `Shift and ${K(key.toLowerCase())} runs, so ${K(key)} can’t be an action. Give ${L('dir:' + DIR_IDS.find((id) => dirKeysOf(dr, id).includes(key.toLowerCase())))} another letter first.`;
  if (r.refused === 'same') return `${K(key)} is already ${L(target)}.`;
  if (r.refused) return '';
  const isDir = target.startsWith('dir:');
  const nk = isDir ? K(key.toLowerCase()) : K(key);
  const parts = [`${L(target)} is now ${nk}.`];
  for (const m of r.moved) {
    if (r.swapped && r.swapped.to === m.from) parts.push(`${K(m.key)} was ${L(m.from)}, which takes ${K(r.swapped.key)} instead.`);
    else if (r.unbound.includes(m.from)) parts.push(`${K(m.key)} was ${L(m.from)}; ${L(m.from)} now has no key.`);
    else if (m.from.startsWith('dir:')) parts.push(`${K(m.key)} was ${L(m.from)}, which still moves with the arrows and numpad.`);
    else parts.push(`${K(m.key)} was ${L(m.from)}, which keeps ${andList(keysOf(km, m.from).map(K))}.`);
  }
  const freed = (r.freed || []).filter((k) => k !== r.swapped?.key);
  if (freed.length) parts.push(`${andList(freed.map(K))} now ${freed.length > 1 ? 'do' : 'does'} nothing.`);
  return parts.join(' ');
}

const CSS = `
#sheet.keysheet{width:min(820px,100%)}
#sheet .keys-note{color:var(--dim);font-size:14px;margin:0 0 10px}
#sheet .keys-pane{height:min(52vh,440px);height:min(52svh,440px);overflow-y:auto;padding-right:6px;display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;align-content:start}
#sheet .keys-pane h3{grid-column:1/-1;margin:8px 0 2px;font-size:15px;color:var(--amber)}
#sheet .keyrow{display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;background:none;border:1px solid var(--line);border-radius:7px;padding:5px 9px;color:var(--ink);min-height:36px;font-size:15px}
#sheet .keyrow:hover,#sheet .keyrow:focus-visible{border-color:var(--amber)}
#sheet .keyrow[aria-pressed="true"]{border-color:var(--amber);background:#3a2a14}
#sheet .keyrow .kk{white-space:nowrap}
#sheet .keyrow .kk kbd{margin-left:3px}
#sheet .keyrow .kk kbd.fixed{opacity:.55}
#sheet .keyrow .none{color:var(--dim);font-style:italic}
#sheet #keys-msg{min-height:2.6em;margin:10px 0 0;font-size:15px}
@media (max-width:640px){#sheet .keys-pane{grid-template-columns:1fr}}`;

export function installKeysUi(UI, KEYMAP) {
  if (typeof document !== 'undefined' && !document.getElementById('keys-css')) {
    const st = document.createElement('style');
    st.id = 'keys-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const P = UI.prototype;
  const overrides = (ui) => cleanOverrides(ui.meta?.keys);

  // The key to show for a default key (a hint's, an objective's), or null if nothing does that now.
  P.hintKey = function (key) {
    if (key == null) return key;
    return String(key).split(' ').map((k) => { const n = keyFor(KEYMAP, DIRS, this.keymap, this.dirs, k); return n == null ? null : keyName(n); }).filter((k) => k != null).join(' ') || null;
  };

  // The action bar's key letters and the tooltips that name a key, after a change.
  P.relabelKeys = function () {
    if (typeof document === 'undefined') return;
    const km = this.keymap;
    for (const b of document.querySelectorAll('#actions button[data-act]')) {
      const kb = b.querySelector('kbd'); if (!kb) continue;
      const k = keysOf(km, b.dataset.act)[0];
      kb.textContent = k == null ? '' : keyName(k);
      kb.hidden = k == null;
    }
    for (const el of document.querySelectorAll('#actions button[title], #actions button[data-key-title], #b-sound, #b-help')) {
      if (el.dataset.keyTitle == null) el.dataset.keyTitle = el.getAttribute('title') ?? el.dataset.tip ?? '';
      const text = el.dataset.keyTitle.replace(/ ?\(([^()]+)\)/g, (m, inner) => {
        if (!(inner in KEYMAP)) return m;
        const k = this.hintKey(inner);
        return k ? m.replace(inner, k) : '';
      });
      if (text !== (el.getAttribute('title') ?? el.dataset.tip)) el.setAttribute('title', text);
    }
  };
  const boot = P.boot;
  P.boot = function (...a) { this.relabelKeys(); return boot.apply(this, a); };

  // back: what Esc and Done do (Help, or Text and hints).
  P.showKeys = function (back) {
    const done = back || (() => this.closeModal());
    let capture = null, msg = '';
    const actions = [...new Set([...Object.values(KEYMAP), ...Object.values(this.keymap)])];
    const row = (t, keys, fixed) => {
      const on = capture === t;
      const chips = on ? '<span class="none">press a key…</span>'
        : keys.length || fixed.length ? [...keys.map((k) => `<kbd>${esc(showKey(k))}</kbd>`), ...fixed.map((k) => `<kbd class="fixed">${esc(showKey(k))}</kbd>`)].join('') : '<span class="none">no key</span>';
      return `<button class="keyrow" data-t="${esc(t)}" aria-pressed="${on}"><span>${esc(targetLabel(t, UI.keyHelp))}</span><span class="kk">${chips}</span></button>`;
    };
    const draw = () => {
      const km = this.keymap, dr = this.dirs;
      const dirRows = DIR_IDS.map((id) => { const ks = dirKeysOf(dr, id); return row('dir:' + id, ks.filter((k) => !isFixedKey(k)), DIR_KEYS[id].filter(isFixedKey)); }).join('');
      const actRows = actions.map((a) => { const ks = keysOf(km, a); return row(a, ks.filter((k) => !isFixedKey(k)), ks.filter(isFixedKey)); }).join('');
      // The status line and the buttons are made once and kept, so a screen reader
      // hears each new line: only the rows above them are rebuilt.
      if (!$('keys-body')) {
        $('sheet').innerHTML = `<div id="keys-body"></div>
        <p id="keys-msg" role="status" aria-live="polite"></p>
        <div class="btns"><button class="btn main" id="ks-done"><kbd>Esc</kbd> Done</button><button class="btn" id="ks-reset">Reset all</button></div>`;
        $('ks-done').onclick = done;
        $('ks-reset').onclick = () => { save({}); msg = 'Every key is back as it was.'; capture = null; draw(); $('ks-done').focus(); };
      }
      $('keys-body').innerHTML = `
        <h2>Keys</h2>
        <p class="keys-note">Choose a row, then press the key you want; Delete or Backspace clears a row, Esc cancels. The arrows, the numpad, Esc, Tab and Enter stay as they are. Help’s paragraphs and What’s new still name the usual keys.</p>
        <div class="keys-pane">
          <h3>Moving <small style="color:var(--dim);font-weight:normal">(Shift and the letter runs)</small></h3>${dirRows}
          <h3>Actions</h3>${actRows}
        </div>`;
      const line = $('keys-msg');
      if (line.textContent !== msg) line.textContent = msg;
      $('ks-reset').disabled = isEmpty(overrides(this));
      $('sheet').classList.add('keysheet');
      this.labelSheet?.();
      for (const b of document.querySelectorAll('#sheet .keyrow')) b.onclick = () => start(b.dataset.t);
    };
    const save = (ov) => {
      if (isEmpty(ov)) delete this.meta.keys; else this.meta.keys = ov;
      this.persist ? this.persist(META_KEY, this.meta) : null;
      this.relabelKeys();
    };
    // Waiting for a key: focus goes to the sheet itself, so Space and Enter reach us, not a button.
    const start = (t) => {
      capture = t; msg = `Press a key for ${targetLabel(t, UI.keyHelp)}.`;
      const pane = document.querySelector('#sheet .keys-pane'), top = pane?.scrollTop || 0;
      draw();
      document.querySelector('#sheet .keys-pane').scrollTop = top;
      $('sheet').tabIndex = -1; $('sheet').focus({ preventScroll: true });
    };
    const finish = () => {
      const t = capture; capture = null;
      const pane = document.querySelector('#sheet .keys-pane'), top = pane?.scrollTop || 0;
      draw();
      document.querySelector('#sheet .keys-pane').scrollTop = top;
      [...document.querySelectorAll('#sheet .keyrow')].find((b) => b.dataset.t === t)?.focus({ preventScroll: true });
    };
    this.openModal('', (e) => {
      if (!capture) { if (e.key === 'Escape') { e.preventDefault(); done(); } return; }
      e.preventDefault();
      if (IGNORED_KEYS.includes(e.key) || e.repeat) return;
      if (e.key === 'Escape') { msg = 'Nothing changed.'; finish(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) { msg = 'Ctrl, Alt and Cmd with a key can’t be used. Press a key on its own, or with Shift.'; $('keys-msg').textContent = msg; return; }
      const ov = overrides(this);
      // Backspace too: a Mac laptop's delete key sends it.
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const r = unbindAll(ov, capture, KEYMAP, DIRS);
        save(r.ov);
        msg = r.freed.length ? `${targetLabel(capture, UI.keyHelp)} has no key now${capture.startsWith('dir:') ? ' but the arrows and numpad' : ''}; ${andList(r.freed.map(showKey))} ${r.freed.length > 1 ? 'do' : 'does'} nothing.` : `${targetLabel(capture, UI.keyHelp)} had no key to clear.`;
        finish(); return;
      }
      // A numpad key is fixed whatever it types (NumLock on gives digits).
      const key = e.code?.startsWith('Numpad') ? e.code : e.key;
      const r = bindKey(ov, key, capture, KEYMAP, DIRS);
      if (!r.refused) save(r.ov);
      msg = bindMessage(r, key, capture, this.keymap, this.dirs, UI.keyHelp);
      finish();
    });
    draw();
    $('ks-done').focus({ preventScroll: true });
  };
}
