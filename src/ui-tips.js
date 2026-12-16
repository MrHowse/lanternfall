// Custom HUD tooltips (group 11a). The side panel, the header, the action bar
// and the sheets explain themselves with title="..." text, which the browser
// shows only to a mouse that rests still: never on touch, never to the
// keyboard. This draws that text in a styled box of its own (#hud-tip, on
// <body> with position:fixed, so the side panel and sheets don't clip it, unlike
// the map's #tip inside #stage) for:
//   - a mouse over the element (at once, no wait);
//   - keyboard focus on it (Tab; the stat numbers and bars can take focus);
//   - a finger held on it for TIP_HOLD_MS; the next tap anywhere hides it.
// Esc hides it too (and, for a tip shown by focus, does nothing else).
//
// The first time an element is hovered or focused, its title moves into
// data-tip (which stops the browser's own tooltip) and aria-description (so a
// screen reader still reads it). Code that knows its element can write
// data-tip itself, as hudTips does (src/ui-guide.js). The map keeps its own
// tooltip. Installed with one line at the bottom of src/ui.js:
//   installHudTips(UI);
// placeTip is the pure part, tested in tools/test-polish.mjs.
//
// A held finger only (group 14): an element with data-tip-fn="name" builds its
// tip from the game, as HTML, with UI.tipFns[name](el, ui) (src/ui-touchctl.js:
// 'mon' for an In-sight row, the map's card for that monster; 'item' for a pack
// or gear row). A mouse and the keyboard keep the title, if any.

export const TIP_HOLD_MS = 450;

// Where the tip goes, in window pixels: centred under the element, or over it
// when there is no room below, and always inside the window (margin pixels in
// from its edges, as far as the tip's size allows). rect: the element's
// getBoundingClientRect(); tipW, tipH: the tip's size; vw, vh: the window's.
export function placeTip(rect, tipW, tipH, vw, vh, gap = 8, margin = 8) {
  const x = Math.max(margin, Math.min(vw - margin - tipW, rect.left + rect.width / 2 - tipW / 2));
  let y = rect.bottom + gap;
  if (y + tipH > vh - margin) {
    const above = rect.top - gap - tipH;
    y = above >= margin ? above : Math.max(margin, vh - margin - tipH);
  }
  return { x: Math.round(x), y: Math.round(y) };
}

// The element whose tip a node belongs to, or null (the map has its own).
const tipOwner = (node, touch = false) => {
  const el = node?.closest?.(touch ? '[title],[data-tip],[data-tip-fn]' : '[title],[data-tip]');
  if (!el || el.closest('#map,#tip,#hud-tip') || !el.closest('#app,#modal')) return null;
  return el;
};
// Move a title into data-tip and aria-description (again if code wrote a new title since).
const adopt = (el) => {
  const t = el.getAttribute('title');
  if (t) { el.dataset.tip = t; el.setAttribute('aria-description', t); el.removeAttribute('title'); }
  return el.dataset.tip || '';
};

export function installHudTips(UI) {
  if (typeof document === 'undefined') return;
  let tip = document.getElementById('hud-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'hud-tip'; tip.className = 'tipbox'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
    document.body.appendChild(tip);
  }
  let cur = null, how = null, hold = 0, holdAt = null, swallow = 0, ui = null;

  const hide = () => {
    clearTimeout(hold); hold = 0;
    if (cur?.dataset.tipBy) { cur.removeAttribute('aria-describedby'); delete cur.dataset.tipBy; }
    cur = null; how = null;
    tip.hidden = true;
  };
  const show = (el, mode) => {
    const fn = mode === 'touch' && el.dataset.tipFn && UI.tipFns?.[el.dataset.tipFn];
    let html = '';
    try { html = fn ? fn(el, ui) || '' : ''; } catch (e) { console.error('Tip failed:', e); }
    const text = html ? '' : adopt(el);
    if (!html && !text) { if (cur) hide(); return; }
    if (cur && cur !== el) hide();
    if (html) tip.innerHTML = html; else tip.textContent = text;
    tip.classList.toggle('card', !!html);
    tip.style.left = '0px'; tip.style.top = '0px';
    tip.hidden = false;
    // Text size zooms the tip (src/ui-guide.js); its left and top are zoomed with it.
    const z = parseFloat(getComputedStyle(tip).zoom) || 1;
    const b = tip.getBoundingClientRect();
    const { x, y } = placeTip(el.getBoundingClientRect(), b.width, b.height, innerWidth, innerHeight);
    tip.style.left = `${x / z}px`; tip.style.top = `${y / z}px`;
    if (!el.hasAttribute('aria-describedby')) { el.setAttribute('aria-describedby', 'hud-tip'); el.dataset.tipBy = '1'; }
    cur = el; how = mode;
  };

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = tipOwner(e.target);
    if (!el) { if (how === 'hover') hide(); return; }
    if (el !== cur || tip.hidden) show(el, 'hover');
  });
  document.addEventListener('pointerout', (e) => {
    if (how === 'hover' && cur && !cur.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = tipOwner(e.target);
    // Only for focus from the keyboard: a click that focuses a button shows nothing,
    // nor does focus the side panel gives to a redrawn row's new copy (UI.quietFocus).
    if (el && e.target === el && !UI.quietFocus && e.target.matches?.(':focus-visible')) show(el, 'focus');
    else if (how === 'focus') hide();
  });
  document.addEventListener('focusout', () => { if (how === 'focus') hide(); });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || tip.hidden) return;
    const byFocus = how === 'focus';
    hide();
    if (byFocus) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true });

  // Touch: hold a finger on it. A tap while a tip shows hides it.
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    if (how) hide();
    const el = tipOwner(e.target, true);
    if (!el) return;
    holdAt = { x: e.clientX, y: e.clientY };
    hold = setTimeout(() => { hold = 0; show(el, 'touch'); swallow = Infinity; }, TIP_HOLD_MS);
  });
  document.addEventListener('pointermove', (e) => {
    if (hold && holdAt && Math.hypot(e.clientX - holdAt.x, e.clientY - holdAt.y) > 10) { clearTimeout(hold); hold = 0; }
  });
  // The finger lifted after a hold must not also press the button under it, however
  // long the hold: the swallow is timed from the lift, as the map's is.
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { if (hold) { clearTimeout(hold); hold = 0; } if (swallow === Infinity) swallow = performance.now() + 600; });
  const eat = (e) => { if (swallow && performance.now() < swallow) { e.preventDefault(); e.stopPropagation(); if (e.type === 'click') swallow = 0; } };
  document.addEventListener('click', eat, true);
  document.addEventListener('contextmenu', eat, true);

  addEventListener('resize', hide);
  // Only a scroll that moves the element: the log's own auto-scroll leaves a side-panel tip be.
  document.addEventListener('scroll', (e) => { if (how !== 'focus' && cur && (e.target === document || e.target.contains?.(cur))) hide(); }, true);
  // Panels redraw after every action: a tip whose element was replaced goes, and so
  // does one shown for keyboard focus (the side panel keeps focus on the same row
  // from turn to turn), so after a move Esc opens the menu again at the first press.
  // A hover or touch tip whose element was kept (patched in place) is brought up to date.
  const after = UI.prototype.after;
  UI.prototype.after = function (...a) {
    ui = this;
    const r = after.apply(this, a);
    if (cur && (!cur.isConnected || how === 'focus')) hide();
    else if (cur) show(cur, how);
    return r;
  };
  // A sheet opening or closing covers or takes away whatever the tip was for.
  for (const name of ['openModal', 'closeModal']) {
    const fn = UI.prototype[name];
    if (fn) UI.prototype[name] = function (...a) { hide(); return fn.apply(this, a); };
  }
}
