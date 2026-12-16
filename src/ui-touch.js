// The phone layout (roadmap group 14; the sweep's Phone layout batch). Under
// PHONE_MQ (a phone held either way, or any window under 600 px wide) the page
// holds still: the map, two lines of the log and one scrolling row of actions,
// with the side panel as a drawer and an HP and oil strip pinned over the map.
// Turned sideways, the strip, log and actions stand in a column beside the map.
// The layout itself is CSS (css/style.css, the PHONE blocks); this file draws
// the strip, opens and shuts the drawer, opens the log in a sheet, keeps the
// camera's clear box (src/render.js insetBox) in step with the strip, and drops
// taps on sheets that opened by themselves for SHEET_GUARD_MS (on every device).
//
// Installed with one line at the bottom of src/ui.js: installTouchUi(UI), last,
// so its wrappers of after and renderGuide run outside everyone else's. The
// pure parts are exported for tools/test-touch.mjs and touch no document at
// import, as src/ui-tips.js does. Settings: none yet. The bot ignores all of it
// (UI only); the 'phone-panel' hint reads game.phoneLayout, set here.
import { notchSvg, oilTurns } from './ui-lantern.js';
import { DIAL } from './lantern.js';
import { mergeLog } from './ui-lore.js';
import { TOWN_NAME } from './data/shops.js';

// A phone, either way up (the SE's 568 x 320 landscape too), or a narrow window.
export const PHONE_MQ = '(max-width: 600px), (max-height: 500px) and (pointer: coarse)';
// A phone on its side: the column beside the map.
export const LANDSCAPE_MQ = '(max-height: 500px) and (pointer: coarse) and (orientation: landscape)';
// Clicks on a sheet this soon after it opened by itself (a perk, a choice, a shop) are dropped.
export const SHEET_GUARD_MS = 450;
// A swipe in from the map's right edge (this many pixels of it) opens the drawer.
export const EDGE_PX = 16;
export const SWIPE_PX = 40;
// The log sheet shows this many of the game's last lines (it keeps 300).
export const LOG_SHEET_LINES = 200;
// Both toasts (a hint, a Lore of Ruin find) come in from translateY(-8px): css/style.css.
export const TOAST_SLIDE = 8;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));
const pct = (a, b) => Math.max(0, Math.min(100, b > 0 ? (a / b) * 100 : 0)).toFixed(1);

// Should a click on a sheet be dropped? Only a pointer's (detail > 0): Enter or
// space on a focused button also clicks, with detail 0, and is never dropped.
export const guardDrops = (now, until, detail) => detail > 0 && now < (until || 0);

// Swipes, from where the finger went down to where it is: dx, dy in pixels.
export const swipeOpens = (dx, dy) => -dx > SWIPE_PX && Math.abs(dy) < -dx;
export const swipeCloses = (dx, dy) => dx > SWIPE_PX && Math.abs(dy) < dx;

// Turns of oil as a few characters: "~830", "10000+".
const fmtTurns = (n) => (n >= 10000 ? '10000+' : `~${Math.round(n)}`);

// What the strip shows, from the game alone (pure but for game.stats()).
export function stripModel(g, turnsOf = oilTurns) {
  const p = g.player, st = g.stats(), set = p.lantern;
  const hp = Math.max(0, p.hp), town = g.s.depth === 0 && !set;
  const dial = set ? set.dial : st.dial;
  const turns = turnsOf(g);
  let oilText;
  if (st.stone) oilText = 'the stone';
  else if (p.noLantern) oilText = 'no lantern';
  else if (p.oil <= 0 || set?.out) oilText = 'dark';
  else if (town) oilText = 'town';
  else if (turns === Infinity) oilText = dial === 0 ? 'shut' : 'none burns';
  else oilText = fmtTurns(turns);
  return {
    hp, maxHp: p.maxHp, hpPct: pct(hp, p.maxHp), hpLow: hp <= p.maxHp * 0.3,
    oil: Math.max(0, Math.ceil(p.oil)), maxOil: p.maxOil, oilPct: pct(p.oil, p.maxOil),
    oilLow: !town && !st.stone && !p.noLantern && p.oil < 200, // as the "Oil low" chip
    oilText, turns, dial, dialName: DIAL[dial]?.name || '', set: !!set, stone: !!st.stone, lit: !st.stone && !set && dial > 0 && p.oil > 0,
  };
}

// The header's short line on a phone (the long one is hidden there).
export function whereShort(g) {
  const d = g.s.depth;
  return `${d === 0 ? TOWN_NAME : `Depth ${d}`} · ${g.player.gold || 0} gold · turn ${g.s.turn}`;
}

// The strip's HTML: two bars as buttons (health opens the character sheet, oil
// the panel), the lantern as a button with its dial's flame, then the status chips.
export function stripHtml(m, chips = '') {
  const oilLabel = `Oil ${m.oil} of ${m.maxOil}${m.turns !== Infinity ? `, about ${Math.round(m.turns)} turns at ${m.dialName}` : ''}. ${m.tray ? 'Open the Light tray' : 'Open the panel'}.`;
  const turns = m.oilText.startsWith('~') || m.oilText.endsWith('+') ? `${esc(m.oilText)}<span class="u"> turns</span>` : esc(m.oilText);
  return `<div class="hs-row">
    <button class="hs-bar${m.hpLow ? ' low' : ''}" id="hs-hp" aria-label="Health ${m.hp} of ${m.maxHp}. Open the character sheet."><span class="bar hp"><i style="width:${m.hpPct}%"></i><b><span class="lb">HP</span><span>${m.hp}/${m.maxHp}</span></b></span></button>
    <button class="hs-bar${m.oilLow ? ' low' : ''}" id="hs-oil" aria-label="${esc(oilLabel)}"><span class="bar oil"><i style="width:${m.oilPct}%"></i><b><span><span class="lb">Oil </span>${m.oil}</span><span>${turns}</span></b></span></button>
    <button class="hs-lamp${m.lit ? ' lit' : ''}${m.dial === 3 ? ' blaze' : ''}" id="hs-lamp" aria-label="${esc(m.stone ? 'The Dawnstone' : `Lantern: ${m.set ? 'set down, ' : ''}${m.dialName}`)}. ${m.tray ? 'Open the Light tray' : 'Open the panel'}.">${notchSvg(m.stone ? 2 : m.dial)}</button>
  </div>${chips ? `<div class="hs-chips">${chips}</div>` : ''}`;
}

export function installTouchUi(UI) {
  const P = UI.prototype;

  // Is the side panel a shut drawer right now? Then renderSide draws nothing (src/ui.js).
  P.sideHidden = function () { return !!this.phone && !this.drawerOpen; };

  P.setDrawer = function (open) {
    const side = $('side'); if (!side) return;
    open = !!open && !!this.phone;
    const was = !!this.drawerOpen;
    if (open && this.trayOpen) this.setTray?.(false);
    this.drawerOpen = open;
    side.classList.toggle('open', open);
    $('drawer-scrim').hidden = !open;
    $('b-panel')?.setAttribute('aria-expanded', String(open));
    if (open && this.game && this.sideStale) this.renderSide();
    if (open && !was && navigator.userActivation?.hasBeenActive !== false && document.activeElement?.matches?.(':focus-visible')) $('side-close')?.focus({ preventScroll: true });
    if (!open && side.contains(document.activeElement)) $('b-panel')?.focus({ preventScroll: true });
  };

  // The HP strip and the header's short line, after every action on a phone.
  P.renderStrip = function () {
    const g = this.game, el = $('hud-strip');
    if (!g?.player || !el) return;
    const html = stripHtml({ ...stripModel(g), tray: !!this.touch }, this.statusChips());
    if (this.stripHtml !== html) { el.innerHTML = html; this.stripHtml = html; }
    const w = $('where-s'), text = whereShort(g);
    if (w && w.textContent !== text) w.textContent = text;
  };

  // The camera's clear box (src/render.js): the strip covers the top of the map
  // in portrait, the guide card opened as a sheet covers the bottom, and the
  // Lightview key (src/ui-lightview.js) and an open hint or Lore of Ruin toast
  // the top, below the strip.
  P.syncInset = function () {
    if (typeof document === 'undefined' || !this.r) return;
    const strip = $('hud-strip'), gc = $('guide-card'), lv = $('lightview'), stage = $('stage');
    // Boxes as drawn: Text size Large zooms the strip and the card.
    const stripH = this.phone && !this.landscape && strip ? Math.round(strip.getBoundingClientRect().height) : 0;
    $('play')?.style.setProperty('--strip-h', `${stripH}px`);
    const lvH = this.phone && lv && !lv.hidden && stage ? Math.round(lv.getBoundingClientRect().bottom - stage.getBoundingClientRect().top) + 4 : 0;
    this.lightviewInset = lvH;
    // A hint or a Lore of Ruin find, under the strip (src/ui-guide.js hintToast, src/ui-lore.js): you stay
    // below it while it shows. It slides TOAST_SLIDE px down as it comes in: measured where it will stop.
    let toastH = 0;
    if (this.phone && stage) for (const id of ['hint-toast', 'lore-toast']) {
      const el = $(id);
      if (el) toastH = Math.max(toastH, Math.round(el.getBoundingClientRect().bottom - stage.getBoundingClientRect().top) + TOAST_SLIDE + 4);
    }
    const top = Math.max(stripH, lvH, toastH);
    const bottom = this.phone && gc?.classList.contains('open') ? Math.round(gc.getBoundingClientRect().height) + 8 : 0;
    this.r.inset = { top, right: 0, bottom, left: 0 };
    this.guideInset = bottom; // the card's own share (the move pad adds to the bottom: src/ui-touchctl.js)
  };

  // The whole log, in a sheet (a phone shows two lines of it).
  P.showLogSheet = function () {
    const g = this.game; if (!g) return;
    const t = g.s.turn;
    const words = (x) => (this.touchWords ? this.touchWords(x) : x); // a finger's words (src/ui-touchctl.js)
    const rows = mergeLog(g.s.log.slice(-LOG_SHEET_LINES)).map((l) => `<p class="c-${l.cls || 'info'}${t - l.turn > 2 ? ' old' : ''}">${esc(words(l.text))}${l.n > 1 ? `<span class="n">×${l.n}</span>` : ''}</p>`).join('');
    const close = () => this.closeModal();
    this.openModal(`<h2>The log</h2><div class="log-sheet" role="log">${rows || '<p class="c-dim">Nothing yet.</p>'}</div>
      <div class="btns"><button class="btn main" id="lg-close"><kbd>Esc</kbd> Close</button></div>`,
    (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close(); } });
    $('lg-close').onclick = close;
    const list = $('sheet').querySelector('.log-sheet');
    list.scrollTop = 1e9; // the newest at the bottom, in view
  };

  // Media queries and the DOM, once, at the first boot.
  P.installTouch = function () {
    if (this.touchInstalled || typeof document === 'undefined' || typeof matchMedia !== 'function') return;
    this.touchInstalled = true;
    const phoneMq = matchMedia(PHONE_MQ), landMq = matchMedia(LANDSCAPE_MQ);
    const layout = () => {
      const was = this.phone;
      this.phone = phoneMq.matches; this.landscape = landMq.matches;
      document.documentElement.classList.toggle('phone', this.phone);
      if (!this.phone && this.drawerOpen) this.setDrawer(false);
      if (this.game?.player) {
        if (this.phone) this.renderStrip();
        if (was !== this.phone || this.sideStale) this.renderSide();
        if (was !== this.phone) this.renderGuide?.(); // the chip's heading is a button on a phone
      }
      // A phone's log cannot be scrolled by hand: one read back in the wide layout follows again.
      if (this.phone && !was) { this.logAtBottom = true; const l = $('log'); if (l) l.scrollTop = 1e9; }
      this.syncInset();
    };
    for (const mq of [phoneMq, landMq]) mq.addEventListener?.('change', layout);
    layout();
    // Help opens on the Touch tab on a phone (a tablet keeps the side column the tab
    // does not describe), until another tab is chosen.
    if (this.phone && !this.helpTab) this.helpTab = 'touch';

    const strip = $('hud-strip'), side = $('side'), map = $('map'), stage = $('stage');
    if (typeof ResizeObserver === 'function' && strip) new ResizeObserver(() => this.syncInset()).observe(strip);
    // A toast coming or going (either kind, any way) moves the clear box.
    if (typeof MutationObserver === 'function' && stage) new MutationObserver(() => { if (this.phone) this.syncInset(); }).observe(stage, { childList: true });
    strip?.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !this.game) return;
      if (this.auto) this.stopAuto();
      if (b.id === 'hs-hp') this.showCharacter();
      else if (this.touch && this.setTray) this.setTray(!this.trayOpen); // a finger: the Light tray (src/ui-touchctl.js)
      else this.setDrawer(true);
    });
    $('b-panel')?.addEventListener('click', () => this.setDrawer(!this.drawerOpen));
    $('side-close')?.addEventListener('click', () => this.setDrawer(false));
    $('drawer-scrim')?.addEventListener('click', () => this.setDrawer(false));
    // In the drawer, a monster's row (walk to it, fight it) or a lamp's action
    // (ride the line) wants the map: the drawer shuts behind it. The dial keeps it open.
    side?.addEventListener('click', (e) => { if (this.drawerOpen && e.target.closest('[data-mon],[data-lact],[data-item]')) this.setDrawer(false); });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.drawerOpen && !this.modalKey) { e.preventDefault(); e.stopImmediatePropagation(); this.setDrawer(false); }
    }, { capture: true });

    // Swipe in from the map's right edge to open the drawer; swipe it right to shut it.
    let swipe = null, swallowUntil = 0;
    map?.addEventListener('pointerdown', (e) => {
      if (!this.phone || e.pointerType !== 'touch' || this.drawerOpen) return;
      const r = map.getBoundingClientRect();
      swipe = e.clientX >= r.right - EDGE_PX ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
    }, { capture: true });
    map?.addEventListener('pointermove', (e) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      if (swipeOpens(e.clientX - swipe.x, e.clientY - swipe.y)) { swipe = null; swallowUntil = performance.now() + 600; this.setDrawer(true); }
    });
    let shut = null;
    side?.addEventListener('pointerdown', (e) => { shut = this.drawerOpen && e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null; });
    side?.addEventListener('pointermove', (e) => {
      if (!shut || e.pointerId !== shut.id) return;
      if (swipeCloses(e.clientX - shut.x, e.clientY - shut.y)) { shut = null; this.setDrawer(false); }
    });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { swipe = null; shut = null; });
    // The finger that swiped must not also travel or attack where it lifted.
    stage?.addEventListener('click', (e) => { if (e.target === map && performance.now() < swallowUntil) { e.stopPropagation(); e.preventDefault(); } }, true);

    // A tap on the log opens all of it, on a phone.
    $('log')?.addEventListener('click', () => { if (this.phone && this.game && !this.modalKey) this.showLogSheet(); });

    // The tap guard (all devices): a sheet that opened by itself ignores pointer
    // clicks for SHEET_GUARD_MS (sheetGuardUntil is set in UI.after, src/ui.js).
    $('modal')?.addEventListener('click', (e) => {
      if (guardDrops(performance.now(), this.sheetGuardUntil, e.detail)) { e.stopPropagation(); e.preventDefault(); }
    }, true);

    // iOS Safari zooms the page on a pinch whatever the viewport says; during
    // play nothing outside the map wants that (sheets still may, for low vision;
    // Text size is the way to make everything bigger). WebKit only. (device)
    document.addEventListener('gesturestart', (e) => { if (this.phone && !this.modalKey) e.preventDefault(); });
  };

  const boot = P.boot;
  P.boot = function (...a) { this.installTouch(); return boot.apply(this, a); };

  const after = P.after;
  P.after = function (...a) {
    const g = this.game;
    if (g) g.phoneLayout = !!this.phone; // the 'phone-panel' hint (src/data/hints.js); never saved
    const r = after.apply(this, a);
    if (this.phone && this.game) this.renderStrip();
    return r;
  };

  // The guide card's height moves the camera when it is open as a sheet.
  const renderGuide = P.renderGuide;
  if (renderGuide) P.renderGuide = function (...a) {
    const r = renderGuide.apply(this, a);
    // Only an open card needs measuring each turn (the strip has its ResizeObserver):
    // reading a height here forced a layout in every turn.
    if (this.phone && (this.guideOpen || this.guideInset)) this.syncInset();
    return r;
  };
}
