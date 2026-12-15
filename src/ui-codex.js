// Echoes and the Codex in the browser (roadmap group 9): the shimmer of an echo
// on the map and the figure that walks its scene, the Drowned Archive (a shop
// with `codex: true`), the Codex book, and the echo's tooltip line. The
// Chronicle's Codex tab uses codexTabHtml below (src/ui-chronicle.js).
// Installed onto the UI and the Renderer by installCodexUi(UI) at the bottom of
// ui.js. The engine is src/echoes.js; the words src/data/echoes.js.
import { Renderer } from './render.js';
import { ECHO, ECHO_TEXT, CODEX_TEXT as CT } from './data/echoes.js';
import { CODEX_DISTRICTS, chapterPages, codexFound, chapterDone, districtName } from './echoes.js';
import { KEEPER_TEXT as KT } from './data/keeper.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);

const CSS = `
.codex .cintro{color:var(--dim);font-size:14px;margin:0 0 10px}
.codex .chap{margin:0 0 14px;padding:0 0 8px;border-bottom:1px solid var(--line)}
.codex .chap:last-child{border-bottom:0}
.codex .chap h3{margin:0 0 4px;font-size:18px}
.codex .chap h3 small{font:13px var(--ui,inherit);color:var(--dim);margin-left:6px}
.codex .chap .done{color:#9fc4e8;font-size:13px;margin:0 0 6px}
.codex .pg{margin:6px 0}
.codex .pg b{color:#cfe4ff}
.codex .pg p{margin:2px 0 0;color:#d9cdb4;line-height:1.45;font-size:14px}
.codex .pg.unread{margin:1px 0}
.codex .pg.unread b{color:var(--dim);font-weight:400;font-size:14px}
.codex .pg .new{color:#9fc4e8;font-size:12px;margin-left:6px}
.codex .left{color:var(--dim);font-style:italic;font-size:13px}
.codex .keeper{color:#9fc4e8;font-size:14px;margin:10px 0 0}
`;
function addCss() {
  if (typeof document === 'undefined' || $('codex-css')) return;
  const el = document.createElement('style');
  el.id = 'codex-css';
  el.textContent = CSS;
  document.head.appendChild(el);
}

// The Codex as HTML: every chapter, its pages found (newest this descent
// marked), the rest as ???. `codex` is chron.codex; `events` are this descent's
// Chronicle events not yet folded in (pages found tonight); `flags` is
// chron.flags (the Keeper ending's foot reads flags.keeperFirst); `barred` is
// true in today's descent or a walked road, where the stone is never set back
// (src/keeper.js keeperReady), so the foot does not promise it.
export function codexTabHtml(codex = {}, events = [], flags = {}, barred = false) {
  const before = codexFound(codex), found = codexFound(codex, events);
  const total = CODEX_DISTRICTS.reduce((n, d) => n + chapterPages(d).length, 0);
  const chapters = CODEX_DISTRICTS.map((d) => {
    const pages = chapterPages(d), have = pages.filter((p) => found.has(p.id)).length;
    const missing = pages.length - have;
    const body = pages.filter((p) => found.has(p.id)).map((p) => `<div class="pg"><b>${esc(p.title)}</b>${before.has(p.id) ? '' : `<span class="new">${esc(CT.thisRun)}</span>`}<p>${esc(p.text)}</p></div>`).join('')
      + (missing ? `<div class="pg unread"><b>${Array(missing).fill(esc(CT.unread)).join(' · ')}</b></div>` : '');
    const foot = chapterDone(d, found) ? `<p class="done">${esc(CT.done)}</p>` : `<p class="left">${esc(CT.left(pages.length - have))}</p>`;
    return `<div class="chap"><h3>${esc(districtName(d))}<small>${have} / ${pages.length}</small></h3>${chapterDone(d, found) ? foot : ''}${body}${chapterDone(d, found) ? '' : foot}</div>`;
  }).join('');
  // The Keeper ending (src/keeper.js): every page lets the Dawnstone be set back.
  const first = flags?.keeperFirst && typeof flags.keeperFirst === 'object' ? flags.keeperFirst : null;
  const keeper = `<p class="keeper">${esc(found.size >= total ? (barred ? KT.codexBarred : KT.codexDone) : KT.codexLeft(total - found.size))}${first ? ` ${esc(KT.codexFirst(first))}` : ''}</p>`;
  return `<div class="codex"><p class="cintro">${esc(CT.intro)} ${esc(CT.count(found.size, total))}</p>
    <div class="scrollbox">${found.size ? '' : `<p class="left">${esc(CT.none)}</p>`}${chapters}${keeper}</div></div>`;
}

export function installCodexUi(UI) {
  const P = UI.prototype;
  if (P.codexInstalled) return;
  P.codexInstalled = true;

  // The Drowned Archive: the Codex, read in town.
  const origShop = P.showShop;
  P.showShop = function showShop() {
    const g = this.game, shop = g?.shopDef(g.s.shop);
    if (!shop?.codex) return origShop.call(this);
    addCss();
    const c = this.chronicle(), events = g.s.chronOut || [];
    this.openModal(`
      <div class="shop-head"><h2 style="color:${shop.colour}">${esc(shop.name)}</h2></div>
      <p class="greet">${esc(shop.greet || '')}</p>
      ${codexTabHtml(c.codex, events, c.flags, !!(g.s.daily || g.s.walk))}
      <div class="btns"><button class="btn main" id="cx-leave"><kbd>Esc</kbd> Leave</button></div>`,
    (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); this.closeModal(); } });
    $('sheet').classList.add('wide');
    $('cx-leave').onclick = () => this.closeModal();
    this.onModalClose = () => g.leaveShop();
    this.labelSheet?.();
    this.focusSheet?.();
  };

  // The Chronicle's Codex tab (src/ui-chronicle.js asks for it).
  P.codexHtml = function codexHtml() {
    addCss();
    const g = this.game?.s && this.chronRecorded !== this.game ? this.game : null;
    const c = this.chronicle();
    return codexTabHtml(c.codex, g?.s.chronOut || [], c.flags, !!(g?.s.daily || g?.s.walk));
  };

  // The tooltip: an echo in your light, and the Archive's door.
  const origTip = P.tooltip;
  P.tooltip = function tooltip(c, e) {
    const r = origTip.call(this, c, e);
    try {
      const g = this.game, tip = $('tip');
      if (g?.lastNightAt?.(c.x, c.y) && !tip.hidden) {
        tip.insertAdjacentHTML('beforeend', `<p class="k" style="color:${ECHO.colour}">${esc(g.lastNight?.()?.who ? ECHO_TEXT.tooltip : ECHO_TEXT.tooltipOld)}</p>`);
      }
    } catch { /* never break the tooltip */ }
    return r;
  };
}

// ---------- the map ----------
export function installCodexRender(R) {
  const P = R.prototype;
  if (P.codexRenderInstalled) return;
  P.codexRenderInstalled = true;

  const origConsume = P.consume;
  P.consume = function consume(fx) {
    // Only what follows the last 'level' marker, drawn after the base consume (which clears there).
    const fresh = fx.slice(fx.findLastIndex((e) => e.t === 'level') + 1);
    const r = origConsume.call(this, fx);
    const now = performance.now();
    for (const e of fresh) {
      if (e.t === 'echoShimmer') this.flashes.push({ x: e.x, y: e.y, r: 1.4, colour: ECHO.colour, t0: now, dur: 900 });
      else if (e.t === 'echoScene' && e.path?.length) this.echoWalk = { path: e.path, t0: now, dur: this.reduced ? 1 : 500 + 320 * e.path.length };
      else if (e.t === 'codexPage') { this.flashes.push({ x: e.x, y: e.y, r: 1.6, colour: '#9fc4e8', t0: now, dur: 1000 }); this.burst(e.x, e.y, '#e8f2ff', 10, now, 0.7); }
    }
    return r;
  };

  const origSigns = P.drawSigns;
  P.drawSigns = function drawSigns(g, lv, X, Y, cs) {
    const r = origSigns ? origSigns.call(this, g, lv, X, Y, cs) : undefined;
    try { drawEcho(this, g, X, Y, cs); } catch { /* never break the frame */ }
    return r;
  };
}

function drawEcho(R, g, X, Y, cs) {
  const ctx = R.ctx, now = performance.now();
  const glyph = (x, y, a) => {
    const px = X(x) + cs / 2, py = Y(y) + cs / 2;
    R.glow(px, py, cs * 1.6, 'rgba(207,228,255,', 0.25 * a);
    ctx.font = `700 ${Math.round(cs * 0.8)}px "JetBrains Mono",monospace`;
    ctx.fillStyle = `rgba(207,228,255,${a})`;
    ctx.fillText(ECHO.glyph, px, py + 1);
  };
  // The shimmer, while it waits in your light.
  if (g.lastNightShown?.()) {
    const e = g.lastNight();
    glyph(e.x, e.y, R.reduced ? 0.5 : 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(now / 240)));
  }
  // The scene: the figure walks its path, fading as it goes.
  const w = R.echoWalk;
  if (w) {
    const t = (now - w.t0) / w.dur;
    if (t >= 1) { R.echoWalk = null; return; }
    if (t < 0) return;
    const f = t * (w.path.length - 1), i = Math.floor(f), k = f - i;
    const [ax, ay] = w.path[i], [bx, by] = w.path[Math.min(i + 1, w.path.length - 1)];
    glyph(ax + (bx - ax) * k, ay + (by - ay) * k, 0.8 * (1 - t * t));
  }
}

if (typeof document !== 'undefined') installCodexRender(Renderer);
