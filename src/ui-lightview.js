// Lightview in the browser: the w key turns it on and off (no turn passes), a
// panel over the map's top-left corner lists the rules in plain words, and the
// hover tooltip says why a tile is as lit as it is and whether something
// standing there would notice you. The choice is kept with the other settings
// (meta.lightview). The overlay itself is drawn by src/render-lightview.js; the
// numbers and words come from src/lightview.js.
//
// installLightviewUi(UI) is called once at the bottom of src/ui.js.
import { lightview, lightviewRules, explainTile, LIGHT_NAMES, LIGHT_TEXT } from './lightview.js';
import { LV_WASH, LV_INK } from './render-lightview.js';
import { idx, inside } from './mapgen.js';
import { META_KEY } from './store.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));

// The panel's HTML for a game (pure: tested in Node). words: the touch wording
// (ui.touchWords), for "Shutter (f)" and the foot's "Hover a tile".
export function lightviewPanelHtml(g, words = (s) => s) {
  const view = lightview(g);
  if (!view) return '';
  const key = LIGHT_NAMES.map((n, v) => `<li><span class="lv-sw" style="background:${LV_WASH[v]};color:${LV_INK[v]}">${v}</span><b>${esc(n)}.</b> <span class="lv-t">${esc(LIGHT_TEXT[v])}</span></li>`).join('');
  const rules = lightviewRules(g, view).map((r) => `<li><b>${esc(r.title)}.</b> ${esc(words(r.text))}</li>`).join('');
  return `<h3>Lightview <kbd>w</kbd></h3><ul class="lv-key">${key}</ul><ul class="lv-rules">${rules}</ul>
    <p class="lv-foot">${esc(words('Numbered tiles are in sight; faint ones are remembered. The dashed square is how far off you can be noticed. Hover a tile to see why.'))}</p>`;
}

const CSS = `
#lightview{position:absolute;left:8px;top:8px;max-width:310px;max-height:calc(100% - 16px);overflow:auto;pointer-events:none;background:#0d1012ee;border:1px solid var(--line);border-radius:8px;padding:8px 11px;font-size:13px;line-height:1.35;color:#d8d0c0;z-index:3;box-shadow:0 6px 20px #0008}
#lightview[hidden]{display:none}
#lightview h3{margin:0 0 5px;font:700 15px "Alegreya Sans",sans-serif;color:#ffe0a8}
#lightview ul{list-style:none;margin:0 0 5px;padding:0}
#lightview li{margin:0 0 4px}
#lightview b{color:#f3ead8}
#lightview .lv-sw{display:inline-block;width:18px;text-align:center;margin-right:6px;border-radius:3px;font:800 12px ui-monospace,monospace;border:1px solid #ffffff22}
#lightview .lv-foot{margin:2px 0 0;color:var(--dim);font-size:12px}
#tip .lv-why{color:#bcd0ff;font-size:13px;border-top:1px solid #ffffff14;margin-top:4px;padding-top:3px}
html.touch #lightview kbd{display:none}
/* Under the aiming banner (z-index 4) where they meet: the banner says what to do now.
   A phone: a short key under the strip (and the guide chip, zoomed with it at Large), clear of you; the camera counts it
   (src/ui-touch.js syncInset). Holding a tile says the rest. On its side: the top right, clear of the pad. */
@media (max-width:600px), (max-height:500px) and (pointer:coarse){
  #stage #lightview{top:calc(var(--strip-h, 0px) + 8px);left:8px;right:8px;width:max-content;max-width:calc(100% - 16px);max-height:none;padding:4px 9px;font-size:12px}
  #stage:has(> #guide-card:not(.open):not([hidden])) #lightview{top:calc(var(--strip-h, 0px) + 58px)}
  html[data-fs="large"] #stage:has(> #guide-card:not(.open):not([hidden])) #lightview{top:calc((var(--strip-h, 0px) + 58px) * 1.12)}
  #lightview h3{display:inline;margin:0 8px 0 0;font-size:14px}
  #lightview .lv-key{display:inline;margin:0}
  #lightview .lv-key li{display:inline;margin:0 8px 0 0;white-space:nowrap}
  #lightview .lv-t,#lightview .lv-rules,#lightview .lv-foot{display:none}
}
@media (max-height:500px) and (pointer:coarse) and (orientation:landscape){
  #stage #lightview,#stage:has(> #guide-card:not(.open):not([hidden])) #lightview,html[data-fs="large"] #stage:has(> #guide-card:not(.open):not([hidden])) #lightview{top:8px;left:auto;right:8px;max-width:calc(100% - 170px)}
}`;

export function installLightviewUi(UI) {
  const P = UI.prototype;
  if (P.toggleLightview) return;

  // w: on or off. No turn passes, nothing in the game changes.
  P.toggleLightview = function (on = !this.lightview) {
    this.lightview = !!on;
    this.r.lightview = this.lightview;
    if (this.meta) { this.meta.lightview = this.lightview; this.persist?.(META_KEY, this.meta); }
    this.sfx?.play?.('lightview', { rate: this.lightview ? 1 : 0.8 });
    this.drawLightviewPanel();
    this.refreshHover?.();
  };
  P.drawLightviewPanel = function () {
    let el = $('lightview');
    const g = this.game, on = this.lightview && !!g?.level && !!g.player;
    if (!el) {
      if (!on) return;
      const stage = $('stage'); if (!stage) return;
      if (!$('lightview-css')) { const st = document.createElement('style'); st.id = 'lightview-css'; st.textContent = CSS; document.head.appendChild(st); }
      el = document.createElement('div'); el.id = 'lightview'; el.setAttribute('role', 'note'); el.setAttribute('aria-label', 'Lightview: the light rules');
      stage.appendChild(el);
    }
    el.hidden = !on;
    if (on) el.innerHTML = lightviewPanelHtml(g, this.touchWords ? (t) => this.touchWords(t) : undefined);
    // On a phone the panel covers the map's top: the camera keeps you below it.
    if (this.phone && (on || this.lightviewInset)) this.syncInset?.();
  };

  // The setting comes back with the page.
  const boot = P.boot;
  P.boot = function (...a) {
    if (this.meta?.lightview && !this.lightview) { this.lightview = true; if (this.r) this.r.lightview = true; }
    return boot.apply(this, a);
  };
  // Keep the panel in step with the game after every action.
  const after = P.after;
  P.after = function (...a) {
    const r = after.apply(this, a);
    if (this.lightview) this.drawLightviewPanel();
    return r;
  };
  // The hover tooltip: why this tile is lit as it is, and whether you would be noticed from it.
  const tooltip = P.tooltip;
  P.tooltip = function (c, e) {
    const r = tooltip.call(this, c, e);
    const g = this.game, lv = g?.level, tip = $('tip');
    if (!this.lightview || !lv || !tip || tip.hidden || !inside(lv, c.x, c.y) || !lv.seen[idx(lv, c.x, c.y)]) return r;
    const lines = explainTile(g, c.x, c.y);
    if (!lines.length) return r;
    tip.insertAdjacentHTML('beforeend', `<p class="lv-why">${lines.map(esc).join('<br>')}</p>`);
    // Taller now: place it again, as tooltip() does, so it stays on the stage.
    const st = $('stage').getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX - st.left + 16, y = e.clientY - st.top + 16;
    if (x + w > st.width - 4) x = e.clientX - st.left - w - 12;
    if (y + h > st.height - 4) y = e.clientY - st.top - h - 10;
    tip.style.left = Math.max(4, Math.min(x, st.width - w - 4)) + 'px';
    tip.style.top = Math.max(4, Math.min(y, st.height - h - 4)) + 'px';
    return r;
  };
}
