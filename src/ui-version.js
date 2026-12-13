// The version line at the foot of the title screen, and a note with a Reload
// button when a newer version has been published since this page loaded
// (src/version.js). Installed into the UI class with one line at the bottom of
// src/ui.js, like ui-whatsnew.js. On the published site the line also says it
// plays offline, and Reload swaps in the new version's whole cache first
// (src/offline.js, sw.js).
import { VERSION, versionText, newerVersion } from './version.js';
import { offlineText, swapToNewest } from './offline.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function installVersionUi(UI) {
  const P = UI.prototype, showTitle = P.showTitle;
  P.showTitle = function (...a) {
    const r = showTitle.apply(this, a);
    const sheet = document.getElementById('sheet');
    if (sheet && document.querySelector('#sheet #t-seed') && !document.getElementById('t-version')) {
      const p = document.createElement('p');
      p.id = 't-version';
      p.className = 'ver';
      const off = offlineText(VERSION, navigator);
      p.textContent = versionText(VERSION) + (off ? `. ${off}` : '');
      sheet.appendChild(p);
      // Asked once a page load: the answer does not change while you play.
      (this._newer ??= newerVersion(VERSION)).then((live) => {
        const el = document.getElementById('t-version');
        if (!live || !el) return;
        el.innerHTML = `${esc(versionText(VERSION))}. <b>A newer version is out</b> (${esc(live.id)}${live.date ? `, ${esc(live.date)}` : ''}). <button class="btn mini" id="t-reload">Reload to play it</button>`;
        const b = document.getElementById('t-reload');
        b.onclick = () => { b.disabled = true; b.textContent = 'Reloading…'; swapToNewest(); };
      }, () => {});
    }
    return r;
  };
}
