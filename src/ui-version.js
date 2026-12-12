// The version line at the foot of the title screen, and a note with a Reload
// button when a newer version has been published since this page loaded
// (src/version.js). Installed into the UI class with one line at the bottom of
// src/ui.js, like ui-whatsnew.js.
import { VERSION, versionText, newerVersion } from './version.js';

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
      p.textContent = versionText(VERSION);
      sheet.appendChild(p);
      // Asked once a page load: the answer does not change while you play.
      (this._newer ??= newerVersion(VERSION)).then((live) => {
        const el = document.getElementById('t-version');
        if (!live || !el) return;
        el.innerHTML = `${esc(versionText(VERSION))}. <b>A newer version is out</b> (${esc(live.id)}${live.date ? `, ${esc(live.date)}` : ''}). <button class="btn mini" id="t-reload">Reload to play it</button>`;
        document.getElementById('t-reload').onclick = () => location.reload();
      }, () => {});
    }
    return r;
  };
}
