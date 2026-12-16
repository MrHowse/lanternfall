// Playing with a finger (roadmap group 14; the sweep's Phone controls batch).
// src/ui-touch.js lays the phone's screen out; this file gives a finger every
// command a keyboard has:
//   - hold a finger on the map (TIP_HOLD_MS) to read a square, as a mouse's
//     hover does; the click after a hold is eaten, and the next tap only hides it;
//   - pinch the map to zoom (even steps, 14-44; a phone starts at PHONE_ZOOM);
//   - a move pad (#pad) over the map: tap a direction to step or attack, hold
//     one to run, tap the middle to wait (never the stairs), hold it to rest;
//     while aiming it moves the aim and the middle lets fly;
//   - the action bar, built on touch from TOUCH_ACTIONS: what you can do here
//     first (ride the lamp line, pick up, take the stairs, knock), then the
//     rest, and More (TOUCH_MORE) for everything that has no room;
//   - the Light tray (#lantern-tray, TOUCH_LIGHT): the dial's four notches, Flash,
//     Lance, Spill, Set down, Lightview and Knock, one tap each;
//   - two taps to throw, zap, shoot or cast: the first aims and shows the path
//     and any danger, a second on the same square (or the banner's verb) lets fly;
//   - touchText: "Press x" becomes "Tap Explore" in hints, the guide and the banner.
// Every key's action has a touch route (TOUCH_ROUTES), checked by
// tools/test-touch.mjs, so a new key without one fails the suite.
//
// Settings in meta: pad ('right' | 'left' | 'off'; default padDefault), zoom and
// zoomChosen (setZoom). Mouse, pen and keyboard play are unchanged: the gestures
// listen to pointerType 'touch', and the bar, the pad, the tray and the wording
// appear only where the main pointer is a finger (TOUCH_MQ, no fine pointer).
// Installed last, with one line at the bottom of src/ui.js. The pure parts are
// exported for the tests and touch no document at import. The bot ignores all
// of it (UI only); the 'touch' hint reads game.touchControls, set here.
import { TIP_HOLD_MS } from './ui-tips.js';
import { notchSvg } from './ui-lantern.js';
import { lampsHtml } from './ui-lamps.js';
import { DIAL } from './lantern.js';
import { SPILL } from './data/surfaces.js';
import { FLASH, LANCE } from './data/lanternarts.js';
import { T } from './tiles.js';
import { tileAt } from './mapgen.js';
import { EDGE_PX } from './ui-touch.js';

// The main pointer is a finger, and there is no mouse or trackpad beside it.
export const TOUCH_MQ = '(pointer: coarse)';
export const FINE_MQ = '(any-pointer: fine)';
export const HOLD_MS = TIP_HOLD_MS; // a held finger reads, here as on the panels (src/ui-tips.js)
export const MOVE_PX = 10; // a finger that wanders further than this is not holding
export const PAD_RUN_MS = 350; // hold a direction this long to run
export const PAD_REST_MS = 600; // hold the middle this long to rest
export const PAD_CELL = 48, PAD_GAP = 4, PAD_SIZE = PAD_CELL * 3 + PAD_GAP * 2; // 152 px
export const PAD_MARGIN = 10;
export const ZOOM_MIN = 14, ZOOM_MAX = 44, PHONE_ZOOM = 22;
export const SWALLOW_MS = 600; // a click this soon after a hold or a pinch is eaten

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- the gesture reducer (pure) ----------
// state: { ph: 'idle' | 'down' | 'held' | 'moved' | 'pinch' | 'after', ptrs: { id: {x, y} }, x0, y0, t0, d0 }
// ev: { type: 'down' | 'move' | 'up' | 'cancel' | 'tick', id, x, y, t }
// Returns { state, out }: out is null, 'tap', 'hold', 'cancel', 'pinch-start',
// { pinch: scale, mx, my }, 'pinch-end', 'swallow' (the finger lifted after a
// hold: eat its click) or { pan: [dx, dy] } (a finger that wandered past MOVE_PX
// drags the view: pixels since the last one). One touch never gives two of
// 'hold', 'tap' and a pan.
export const gestureStart = () => ({ ph: 'idle', ptrs: {} });
export function touchGesture(state, ev) {
  const s = { ...state, ptrs: { ...state.ptrs } };
  const n = () => Object.keys(s.ptrs).length;
  const pair = () => Object.values(s.ptrs).slice(0, 2);
  switch (ev.type) {
    case 'down': {
      s.ptrs[ev.id] = { x: ev.x, y: ev.y };
      if (n() === 1 && s.ph === 'idle') {
        Object.assign(s, { ph: 'down', id: ev.id, x0: ev.x, y0: ev.y, t0: ev.t });
        return { state: s, out: null };
      }
      if (n() === 2 && s.ph !== 'pinch' && s.ph !== 'after') {
        const [a, b] = pair();
        s.ph = 'pinch'; s.d0 = Math.max(1, dist(a, b));
        return { state: s, out: 'pinch-start' };
      }
      return { state: s, out: null };
    }
    case 'move': {
      if (!s.ptrs[ev.id]) return { state: s, out: null };
      s.ptrs[ev.id] = { x: ev.x, y: ev.y };
      if (s.ph === 'down' && ev.id === s.id && Math.hypot(ev.x - s.x0, ev.y - s.y0) > MOVE_PX) { s.ph = 'moved'; s.lx = ev.x; s.ly = ev.y; return { state: s, out: { pan: [ev.x - s.x0, ev.y - s.y0] } }; }
      if (s.ph === 'moved' && ev.id === s.id) { const d = [ev.x - s.lx, ev.y - s.ly]; s.lx = ev.x; s.ly = ev.y; return { state: s, out: { pan: d } }; }
      if (s.ph === 'pinch' && n() >= 2) {
        const [a, b] = pair();
        return { state: s, out: { pinch: dist(a, b) / s.d0, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 } };
      }
      return { state: s, out: null };
    }
    case 'tick':
      if (s.ph === 'down' && ev.t - s.t0 >= HOLD_MS) { s.ph = 'held'; return { state: s, out: 'hold' }; }
      return { state: s, out: null };
    case 'up':
    case 'cancel': {
      const had = !!s.ptrs[ev.id];
      delete s.ptrs[ev.id];
      if (!had) return { state: s, out: null };
      if (s.ph === 'pinch') { s.ph = n() ? 'after' : 'idle'; return { state: s, out: 'pinch-end' }; }
      if (s.ph === 'after') { if (!n()) s.ph = 'idle'; return { state: s, out: n() ? null : 'swallow' }; }
      const ph = s.ph;
      if (n()) return { state: s, out: null };
      s.ph = 'idle';
      if (ev.type === 'cancel') return { state: s, out: ph === 'down' ? 'cancel' : null };
      if (ph === 'down') return { state: s, out: ev.t - s.t0 >= HOLD_MS ? 'hold' : 'tap' };
      if (ph === 'held') return { state: s, out: 'swallow' };
      return { state: s, out: null }; // a drag: nothing more (it looked around as it went; no tap, no swallow)
    }
  }
  return { state: s, out: null };
}

// ---------- pinch to zoom (pure) ----------
// The zoom after a pinch from finger distance d0 to d, starting at zoom z0: even
// steps (as + and - take), never under ZOOM_MIN or over ZOOM_MAX.
export const clampZoom = (z) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(z / 2) * 2));
export const pinchZoom = (z0, d0, d) => clampZoom((z0 * d) / Math.max(1, d0));
// The zoom to start with: what you chose, or PHONE_ZOOM on a phone you have not zoomed on.
export const startZoom = (meta, phoneTouch) => (phoneTouch && !meta?.zoomChosen ? PHONE_ZOOM : clampZoom(meta?.zoom || 26));

// ---------- the move pad (pure) ----------
// Which way a point on the pad means, [dx, dy] ([0, 0] the middle), or null in a
// gap or outside. x, y: from the pad's top left corner, in CSS pixels.
export function padHit(x, y) {
  const at = (v) => { const i = Math.floor(v / (PAD_CELL + PAD_GAP)); return i >= 0 && i < 3 && v - i * (PAD_CELL + PAD_GAP) < PAD_CELL ? i : -1; };
  const c = at(x), r = at(y);
  return c < 0 || r < 0 ? null : [c - 1, r - 1];
}
// Where the pad sits in a view W x H (CSS px): bottom right, or mirrored to the
// bottom left. safe: the safe-area insets { left, right, bottom }.
export function padRect(W, H, side, safe = {}) {
  const top = H - PAD_MARGIN - (safe.bottom || 0) - PAD_SIZE;
  const left = side === 'left' ? PAD_MARGIN + (safe.left || 0) : W - PAD_MARGIN - (safe.right || 0) - PAD_SIZE;
  return { left, top, width: PAD_SIZE, height: PAD_SIZE, right: left + PAD_SIZE, bottom: top + PAD_SIZE };
}
// The pad by default: on where a finger is the only pointer, off where there is a mouse.
export const padDefault = ({ coarse, fine }) => (coarse && !fine ? 'right' : 'off');
export const PAD_SIDES = ['off', 'right', 'left'];
export const padSetting = (meta, env) => (PAD_SIDES.includes(meta?.pad) ? meta.pad : padDefault(env));
// Which side it is drawn on: turned sideways the column is on the right, so the pad goes left.
export const padSide = (setting, landscape) => (setting === 'off' ? 'off' : landscape ? 'left' : setting);
const PAD_GLYPHS = [['↖', '↑', '↗'], ['←', '·', '→'], ['↙', '↓', '↘']];
const DIR_WORDS = [['north-west', 'north', 'north-east'], ['west', 'wait', 'east'], ['south-west', 'south', 'south-east']];

// ---------- the inspect card (pure) ----------
// Where the card for a held square goes, in the stage's pixels: under the strip
// when the square is in the lower half, else above the bottom; never over the
// square, and inside the stage (its height cut to fit, maxH). cell: { top, bottom }.
export function placeInspect(cell, tipH, stageH, topInset = 0, bottomInset = 0, margin = 8) {
  const lo = topInset + margin, hi = stageH - bottomInset - margin;
  const roomAbove = Math.max(0, cell.top - margin - lo), roomBelow = Math.max(0, hi - cell.bottom - margin);
  const lower = (cell.top + cell.bottom) / 2 > (topInset + stageH - bottomInset) / 2;
  // The far side from the square, unless the near side alone has room for the card.
  let above = lower;
  if (above && roomAbove < tipH && roomBelow >= tipH) above = false;
  if (!above && roomBelow < tipH && roomAbove >= tipH) above = true;
  if (roomAbove < tipH && roomBelow < tipH) above = roomAbove >= roomBelow;
  const maxH = Math.max(0, Math.min(tipH, above ? roomAbove : roomBelow));
  return above ? { top: Math.round(lo), maxH: Math.floor(maxH) } : { top: Math.round(hi - maxH), maxH: Math.floor(maxH) };
}

// ---------- the aim's first square, on every device (pure) ----------
// With nothing in reach the aim no longer starts on the square east of you (a
// splash there reaches you): it starts reach squares off the way you last
// stepped, or the clearest way (the furthest a throw would land), so the first
// thing a player sees is a path and not a warning.
const DIRS8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
export function defaultAim(g, reach, lastDir) {
  const p = g.player, lv = g.level;
  const land = ([dx, dy]) => {
    const x = Math.max(0, Math.min(lv.w - 1, p.x + dx * reach)), y = Math.max(0, Math.min(lv.h - 1, p.y + dy * reach));
    const path = g.throwPath ? g.throwPath(x, y, true) : [[x, y]];
    const end = path[path.length - 1] || [x, y];
    return { x, y, far: Math.max(Math.abs(end[0] - p.x), Math.abs(end[1] - p.y)) };
  };
  const first = lastDir && (lastDir[0] || lastDir[1]) ? land(lastDir) : null;
  if (first && first.far >= 2) return { x: first.x, y: first.y };
  let best = first;
  for (const d of DIRS8) { const c = land(d); if (!best || c.far > best.far) best = c; }
  return { x: best.x, y: best.y };
}

// ---------- every command, by touch ----------
// The action bar on touch, after the context chips. act: a command (src/ui.js
// command), or 'light' (the Light tray) or 'more' (the More sheet). when(g): show it.
export const TOUCH_ACTIONS = [
  { act: 'explore', label: 'Explore' },
  { act: 'rest', label: 'Rest' },
  { act: 'stairs', label: 'Down' },
  { act: 'upstairs', label: 'Up' },
  { act: 'light', label: 'Light' },
  { act: 'throw', label: 'Throw' },
  { act: 'zap', label: 'Zap' },
  { act: 'fire', label: 'Shoot' },
  { act: 'rites', label: 'Rites', when: (g) => !!g.magicSchool?.() },
  { act: 'inv', label: 'Pack' },
  { act: 'char', label: 'Char' },
  { act: 'more', label: 'More' },
];
// The More sheet: everything else. run(ui) instead of act for what is not a command.
export const TOUCH_MORE = [
  { act: 'wait', label: 'Wait a turn' },
  { act: 'pickup', label: 'Pick up' },
  { act: 'lantern', label: 'Shutter or open the lantern' },
  { act: 'describe', label: 'Describe what is round me' },
  { act: 'chronicle', label: 'The Chronicle' },
  { act: 'lightview', label: 'Lightview' },
  { act: 'zoomout', label: 'Zoom out' },
  { act: 'zoomin', label: 'Zoom in' },
  { act: 'riteagain', label: 'Last rite again', when: (g) => !!g.magicSchool?.() },
  { act: 'soundsheet', label: 'Sound and motion' },
  { id: 'reading', label: 'Text and hints', run: (ui) => ui.showReading?.(() => ui.closeModal()) },
  { act: 'help', label: 'Help' },
  { id: 'perf', label: 'Speed meter', run: (ui) => { ui.closeModal(); ui.togglePerfMeter?.(); } },
];
// The Light tray's second row (the first is the dial's four notches).
export const TOUCH_LIGHT = ['flash', 'lance', 'spill', 'setdown', 'lightview', 'knock'];
// How a finger reaches each action a key has (src/ui.js KEYMAP): 'bar' (TOUCH_ACTIONS),
// 'light' (the tray), 'more' (TOUCH_MORE), 'pad', 'map' (a tap, a hold or a pinch),
// 'header' (the buttons at the top). tools/test-touch.mjs checks every key has one.
export const TOUCH_ROUTES = {
  wait: 'pad', explore: 'bar', rest: 'bar', zap: 'bar', stairs: 'bar', upstairs: 'bar', pickup: 'more', inv: 'bar', throw: 'bar', fire: 'bar',
  lantern: 'light', char: 'bar', help: 'header', sound: 'header', zoomin: 'map', zoomout: 'map', menu: 'header', dialdown: 'light', dialup: 'light',
  setdown: 'light', chronicle: 'more', knock: 'light', spill: 'light', lightview: 'light', flash: 'light', lance: 'light', rites: 'bar',
  riteagain: 'more', soundsheet: 'more', describe: 'more',
};
// Actions a finger does not need, with why (none today).
export const TOUCH_SKIP = {};
// The name of the button that does a key's action, for touchText.
export const TOUCH_LABELS = {
  wait: 'the pad’s middle', explore: 'Explore', rest: 'Rest', zap: 'Zap', stairs: 'Down', upstairs: 'Up', pickup: 'Pick up', inv: 'Pack', throw: 'Throw',
  fire: 'Shoot', lantern: 'the lantern button', char: 'Char', help: 'Help', sound: 'the sound button', zoomin: 'pinch', zoomout: 'pinch', menu: 'Menu',
  dialdown: 'the lantern button', dialup: 'the lantern button', setdown: 'Light › Set down', chronicle: 'More › The Chronicle', knock: 'Light › Knock',
  spill: 'Light › Spill', lightview: 'Light › Lightview', flash: 'Light › Flash', lance: 'Light › Lance', rites: 'Rites', riteagain: 'More › Last rite',
  soundsheet: 'More › Sound', describe: 'More › Describe',
};

// What you can do right where you stand, first on the bar: [{ act, label }].
export function touchContext(g) {
  const out = [], p = g?.player, lv = g?.level;
  if (!p || !lv || g.s.over) return out;
  // A lamp (src/ui-lamps.js): ride the line, ride home, kindle it, coax it. The same buttons as the panel's.
  for (const m of lampsHtml(g).matchAll(/<button data-lact="(pickup|lamp)"[^>]*>([^<]+)<\/button>/g)) out.push({ act: m[1], label: m[2] });
  const set = p.lantern;
  if (set && set.depth === g.s.depth && set.x === p.x && set.y === p.y) out.push({ act: 'setdown', label: 'Pick up lantern' });
  if (g.itemsAt(p.x, p.y).length) out.push({ act: 'pickup', label: 'Pick up' });
  const t = tileAt(lv, p.x, p.y);
  // (Not the stairs up: you arrive on them, and Up is on the bar.)
  if (t === T.STAIRS || g.umbralStairHere?.()) out.push({ act: 'stairs', label: 'Take stairs' });
  if (g.s.depth > 0 && !p.noLantern && !set && (p.dial === 0 || p.oil <= 0)) out.push({ act: 'knock', label: 'Knock' });
  return out;
}

// ---------- touch wording (pure) ----------
// Key words in a line made for a keyboard, said for a finger: "Press x" becomes
// "Tap Explore", "(x)" goes, "hover over" becomes "hold a finger on", "click"
// becomes "tap", "Enter Buy" becomes "Buy". keymap: key -> action (the defaults,
// as the hints are written); labels: action -> the button's name.
const KEYISH = (k) => k.length >= 1 && k.length <= 2 && !/^[0-9+=\-]$/.test(k);
export function touchText(text, keymap = {}, labels = TOUCH_LABELS) {
  let s = String(text ?? '');
  const label = (k) => { const a = keymap[k]; return a && labels[a] ? labels[a] : null; };
  s = s.replace(/aim with mouse or arrows, Tab cycles targets, Enter[^,]*, Esc cancels/g, 'tap a square, then again');
  s = s.replace(/\bEnter to (\w+) anyway, Esc cancels/g, 'Tap it again to $1 anyway');
  s = s.replace(/,? ?\bEsc cancels\.?/g, '');
  s = s.replace(/\bpress any key to stop\b/g, 'tap to stop');
  s = s.replace(/\bPress any key\b\.?/g, 'Tap Go on.');
  s = s.replace(/\bEnter (Buy|Sell|Take|Leave)\b/g, '$1');
  // Taking a set-down lantern back: on touch that is the bar's chip, not the tray's Set down.
  s = s.replace(/\b([Pp])ress (\S{1,2})(?: or \S)? to (take it back|pick it up)\b/g, (m, P, k, v) => (keymap[k] === 'setdown' ? `${P === 'P' ? 'T' : 't'}ap Pick up lantern to ${v}` : m));
  // "Press s", "press g beside it": the key, then a space, a comma or a stop.
  s = s.replace(/\b([Pp])ress (\S{1,2}?)(?=[,.:;)]?(?:\s|$))/g, (m, P, k) => { const l = label(k); return l ? `${P === 'P' ? 'T' : 't'}ap ${l}` : m; });
  // "(r)", "([)", "(. or space)": a key in brackets goes.
  s = s.replace(/ ?\(([^()\s]{1,2})(?: or [^()]{1,8})?\)/g, (m, k) => (KEYISH(k) && keymap[k] ? '' : m));
  // "; S says your last one again": a bare key that does something.
  s = s.replace(/(^|[;:.] )(\S) (says|opens|shows)\b/g, (m, pre, k, v) => { const l = label(k); return l ? `${pre}${l[0].toUpperCase()}${l.slice(1)} ${v}` : m; });
  s = s.replace(/\b([Hh])over(?: over| on)?\b/g, (m, h) => (h === 'H' ? 'Hold a finger on' : 'hold a finger on'));
  // Not a "Click." or "Click!" standing alone: that is a sound (a dart trap), not the mouse.
  s = s.replace(/\b([Cc])lick(s|ing)?\b(?![.!])/g, (m, c, e) => `${c === 'C' ? 'T' : 't'}ap${e === 's' ? 's' : e ? 'ping' : ''}`);
  return s.replace(/ {2,}/g, ' ').replace(/ ([.,:])/g, '$1');
}
// Does a line need touchText at all? (Most do not: the log is checked line by line.)
export const TOUCH_WORDS_RX = /\b(press|hover|click|Esc|Enter)\b|\([^()\s]{1,2}(?: or [^()]{1,8})?\)/i;

// The guide's objectives (src/data/hints.js OBJECTIVES), said for a finger.
export const TOUCH_OBJECTIVES = { explore: 'Tap Explore', dial: 'Try the lantern dial: tap the lantern', descend: 'Go down the stairs: Down', pickup: 'Pick something up: stand on it' };

// ---------- the Light tray (pure but for the game) ----------
export function lightTrayModel(g, ui = {}) {
  const p = g.player, st = g.stats(), set = p.lantern, town = g.s.depth === 0;
  const dial = set ? set.dial : st.dial;
  const canDial = !set && !p.noLantern && !st.stone;
  const notches = DIAL.map((d, n) => ({ n, name: d.name, cur: n === dial, can: canDial }));
  const cool = g.flashReadyIn?.() || 0;
  const flashCost = g.flashCost?.() ?? FLASH.oil, lanceCost = g.lanceCost?.() ?? LANCE.oil;
  const atFeet = set && set.depth === g.s.depth && set.x === p.x && set.y === p.y;
  const below = !town && !p.noLantern;
  const items = [
    { act: 'flash', label: 'Flash', small: cool ? `in ${cool}` : `${flashCost} oil`, off: !below || !!set || cool > 0 || p.oil < flashCost },
    { act: 'lance', label: 'Lance', small: `${lanceCost} oil`, off: !below || !!set || p.oil < lanceCost },
    { act: 'spill', label: 'Spill', small: `${SPILL.oil} oil`, off: !below || !!set },
    set ? { act: 'setdown', label: atFeet ? 'Pick up' : 'Set down', small: atFeet ? 'a turn' : 'over there', off: !atFeet }
      : { act: 'setdown', label: 'Set down', small: 'a turn', off: town || p.noLantern || p.oil <= 0 || !(p.dial > 0) },
    { act: 'lightview', label: 'Lightview', small: ui.lightview ? 'on' : 'off', pressed: !!ui.lightview },
  ];
  if (below && !set) items.push({ act: 'knock', label: 'Knock', small: 'a turn, loud' });
  return { notches, items, stone: !!st.stone };
}
export function lightTrayHtml(m) {
  const notch = (x) => `<button class="lt-n${x.cur ? ' cur' : ''}" data-dial="${x.n}"${x.can ? '' : ' disabled'} aria-pressed="${x.cur}" aria-label="Set the lantern to ${esc(x.name)}">${notchSvg(x.n)}<small>${esc(x.name)}</small></button>`;
  const item = (x) => `<button class="lt-a" data-lt="${x.act}"${x.off ? ' disabled' : ''}${x.pressed != null ? ` aria-pressed="${x.pressed}"` : ''}>${esc(x.label)}<small>${esc(x.small)}</small></button>`;
  return `<div class="lt-row" role="group" aria-label="Lantern dial">${m.notches.map(notch).join('')}<button class="lt-x" data-lt="close" aria-label="Close the Light tray">×</button></div>
    <div class="lt-row" role="group" aria-label="Lantern arts">${m.items.map(item).join('')}</div>`;
}

// ---------- the controls ----------
export function installTouchControls(UI, KEYMAP = {}) {
  const P = UI.prototype;
  const verbOf = (t) => (!t ? '' : t.mode === 'zap' ? 'Zap' : t.mode === 'fire' ? 'Shoot' : t.mode === 'hook' ? 'Hook' : t.mode === 'lance' ? 'Lance' : t.mode === 'cast' ? 'Cast' : 'Throw');

  // The key words of a line, for a finger, when the main pointer is one.
  P.touchWords = function (text) { return this.touch ? touchText(text, KEYMAP) : text; };
  P.touchObjective = function (o) { return this.touch && o ? (TOUCH_OBJECTIVES[o.id] ? { ...o, text: TOUCH_OBJECTIVES[o.id], key: null } : { ...o, key: null }) : o; };

  // ---------- the action bar ----------
  P.touchBarHtml = function () {
    const g = this.game; if (!g?.player) return '';
    // Aiming: the verb, Next and Cancel come first, where the thumb is (the banner keeps the map's top clear).
    const t = this.targeting;
    const chips = t ? `<button class="ctx" data-aim="fire">${verbOf(t)}</button><button class="ctx" data-aim="next"${t.list?.length > 1 ? '' : ' disabled'}>Next</button><button class="ctx" data-aim="cancel">Cancel</button>`
      : touchContext(g).map((c) => `<button class="ctx" data-act="${esc(c.act)}">${esc(c.label)}</button>`).join('');
    const rest = TOUCH_ACTIONS.filter((a) => !a.when || a.when(g)).map((a) => `<button data-act="${a.act}"${a.act === 'light' ? ` aria-expanded="${!!this.trayOpen}" class="${this.trayOpen ? 'on' : ''}"` : ''}>${esc(a.label)}</button>`).join('');
    return chips + rest;
  };
  // The touch bar sits in #tbar inside #actions; the keyboard's buttons stay
  // there, hidden by CSS on touch (html.touch), so nothing that names them breaks.
  P.renderTouchBar = function () {
    const el = $('tbar'); if (!el) return;
    if (!this.touch) { if (this.barHtml) { el.innerHTML = ''; this.barHtml = null; } return; }
    const html = this.touchBarHtml();
    if (html !== this.barHtml) {
      el.innerHTML = html; this.barHtml = html;
      // The aim's buttons lead the bar: scroll back to them.
      if (!!this.targeting !== !!this.barAim) { this.barAim = !!this.targeting; if (this.barAim) { const a = $('actions'); a.scrollLeft = 0; a.scrollTop = 0; } }
    }
  };

  // ---------- Text and hints: the map's zoom and the pad (src/ui-guide.js showReading) ----------
  P.readingRows = function () {
    const pad = this.padSetting(), name = { off: 'Off', right: 'Right', left: 'Left' };
    return `<div class="setrow"><span>Map zoom</span><span class="seg" role="group" aria-label="Map zoom"><button class="btn" id="rd-zout" aria-label="Zoom out">−</button><b id="rd-zoom" class="zv">${this.r.zoom}</b><button class="btn" id="rd-zin" aria-label="Zoom in">+</button></span>
          <small>${this.touch ? 'Or pinch the map with two fingers.' : 'Or + and −, or Ctrl and the mouse wheel.'}</small></div>
        <div class="setrow"><span>Move pad</span><span class="seg" role="group" aria-label="Move pad">${PAD_SIDES.map((k) => `<button class="btn" data-pad-set="${k}" aria-pressed="${pad === k}">${name[k]}</button>`).join('')}</span>
          <small>Arrows over the map: tap one to step, hold it to run. The middle waits; hold it to rest.</small></div>`;
  };
  P.bindReadingRows = function (draw) {
    const zoom = (d, id) => { this.zoomBy(d); draw(); $(id)?.focus(); };
    if ($('rd-zout')) $('rd-zout').onclick = () => zoom(-2, 'rd-zout');
    if ($('rd-zin')) $('rd-zin').onclick = () => zoom(2, 'rd-zin');
    for (const b of document.querySelectorAll('#sheet [data-pad-set]')) b.onclick = () => {
      this.meta.pad = b.dataset.padSet; this.saveMeta?.(); this.placePad(); draw();
      document.querySelector(`#sheet [data-pad-set="${b.dataset.padSet}"]`)?.focus();
    };
  };

  // ---------- the More sheet ----------
  P.showMore = function () {
    const g = this.game; if (!g) return;
    const items = TOUCH_MORE.filter((x) => !x.when || x.when(g));
    const lab = (x) => (x.act === 'lightview' ? `Lightview: ${this.lightview ? 'on' : 'off'}` : x.id === 'perf' ? `Speed meter: ${this.perf ? 'on' : 'off'}` : x.label);
    this.openModal(`<h2>More</h2>
      <div class="more-grid">${items.map((x, i) => `<button class="btn" data-more="${i}">${esc(lab(x))}${x.act === 'zoomin' || x.act === 'zoomout' ? `<small> ${this.r.zoom}</small>` : ''}</button>`).join('')}</div>
      <div class="btns"><button class="btn main" id="more-close"><kbd>Esc</kbd> Close</button></div>`,
    (e) => { if (e.key === 'Escape') { e.preventDefault(); this.closeModal(); } });
    $('sheet').classList.add('more');
    $('more-close').onclick = () => this.closeModal();
    for (const b of document.querySelectorAll('#sheet [data-more]')) b.onclick = () => {
      const x = items[Number(b.dataset.more)];
      if (x.run) { x.run(this); return; }
      if (x.act === 'zoomin' || x.act === 'zoomout') { this.command(x.act); this.showMore(); return; }
      this.closeModal();
      this.command(x.act);
    };
  };

  // ---------- the Light tray ----------
  P.renderTray = function () {
    const el = $('lantern-tray'), g = this.game; if (!el) return;
    const open = !!this.trayOpen && !!g?.player && !g.s.over;
    el.hidden = !open;
    if (!open) { this.trayHtml = null; return; }
    const html = lightTrayHtml(lightTrayModel(g, this));
    if (html !== this.trayHtml) { el.innerHTML = html; this.trayHtml = html; }
  };
  P.setTray = function (open) {
    this.trayOpen = !!open && !!this.game?.player;
    if (this.trayOpen && this.drawerOpen) this.setDrawer?.(false);
    this.renderTray();
    this.barHtml = null; this.renderTouchBar();
    this.placePad();
  };

  // ---------- the move pad ----------
  P.padSetting = function () { return padSetting(this.meta, this.pointerEnv || { coarse: false, fine: true }); };
  P.placePad = function () {
    const pad = $('pad'); if (!pad) return;
    const side = padSide(this.padSetting(), !!this.landscape);
    const show = side !== 'off' && !!this.game?.player && !this.game.s.over && !this.trayOpen;
    pad.hidden = !show;
    pad.classList.toggle('left', side === 'left');
    this.syncTouchInset();
  };
  // The camera's clear box (src/render.js insetBox): the strip on top (src/ui-touch.js),
  // the pad's corner or the tray at the bottom.
  P.syncTouchInset = function () {
    if (!this.r) return;
    const inset = { ...(this.r.inset || {}) };
    const pad = $('pad'), tray = $('lantern-tray'), ban = $('banner'), stage = $('stage');
    let bottom = this.baseInsetBottom || 0, left = 0, top = this.baseInsetTop ?? inset.top ?? 0;
    // Aiming by touch, the banner's buttons cover the map's top: keep you and the aim below them.
    if (this.touch && ban && !ban.hidden && ban.classList.contains('aiming') && stage) top = Math.max(top, Math.round(ban.getBoundingClientRect().bottom - stage.getBoundingClientRect().top) + 4);
    if (tray && !tray.hidden) bottom = Math.max(bottom, Math.round(tray.getBoundingClientRect().height));
    else if (pad && !pad.hidden) {
      const h = Math.round(pad.getBoundingClientRect().height) + PAD_MARGIN;
      if (pad.classList.contains('left') && this.landscape) left = Math.round(pad.getBoundingClientRect().width) + PAD_MARGIN;
      else bottom = Math.max(bottom, h);
    }
    this.r.inset = { ...inset, top, bottom, left };
  };

  // Step, run, wait or rest from the pad; while aiming, move the aim or let fly.
  P.padAct = function (dir, held) {
    const g = this.game; if (!g || g.s.over || this.modalKey) return;
    this.sfx?.ensure?.();
    this.endInspect();
    if (this.auto) { this.stopAuto(); return; }
    const [dx, dy] = dir;
    if (this.targeting) {
      if (!dx && !dy) { this.fire(); return; }
      const t = this.targeting, k = held ? 5 : 1;
      this.setTarget(t.x + dx * k, t.y + dy * k); t.tapped = { x: t.x, y: t.y };
      return;
    }
    if (!dx && !dy) { if (held) this.command('rest'); else this.command('wait'); return; }
    if (held) this.run([dx, dy]);
    else if (!this.heldBump?.([dx, dy])) this.do(() => g.move(dx, dy));
  };

  // ---------- aiming by touch ----------
  // In src/ui.js onClick, while aiming: a touch's first tap aims, a second on the same square lets fly.
  P.tapAim = function (c) {
    const t = this.targeting;
    if (!t || this.lastPointer !== 'touch') return false;
    if (t.tapped && t.tapped.x === c.x && t.tapped.y === c.y) { this.fire(); return true; }
    this.setTarget(c.x, c.y);
    if (this.targeting === t) t.tapped = { x: t.x, y: t.y };
    return true;
  };
  P.aimNext = function () {
    const t = this.targeting; if (!t?.list?.length) return;
    t.i = (t.i + 1) % t.list.length;
    const m = t.list[t.i]; this.setTarget(m.x, m.y); t.tapped = { x: t.x, y: t.y };
  };
  // The banner on touch: the line in a finger's words; while aiming, the bar leads with the verb, Next and Cancel.
  const banner = P.banner;
  P.banner = function (text) {
    banner.call(this, text);
    if (!this.touch) return;
    const was = $('banner')?.classList.contains('aiming');
    if (!text) { $('banner')?.classList.remove('aiming'); if (was) { this.syncTouchInset(); this.renderTouchBar(); } return; }
    const b = $('banner'); if (!b) return;
    const t = this.targeting;
    b.textContent = touchText(text, KEYMAP);
    b.classList.toggle('aiming', !!t);
    if (t || was) this.syncTouchInset();
    this.renderTouchBar();
  };

  // ---------- the inspect card ----------
  P.inspectAt = function (clientX, clientY) {
    const g = this.game, map = $('map'), tip = $('tip'), stage = $('stage');
    if (!g?.level || !map || !tip || !stage) return false;
    const c = this.cellFromEvent({ clientX, clientY }); if (!c) return false;
    this.r.hover = c; this.r.hoverPath = null;
    this.tooltip(c, { clientX, clientY });
    if (tip.hidden) { this.r.hover = null; return false; }
    // The held square on the stage, from the camera (src/render.js cellAt, turned round).
    const cs = this.r.zoom, H = this.r.H, cam = this.r.cam;
    const top = cam ? (c.y - cam.y - 0.5) * cs + H / 2 : clientY - stage.getBoundingClientRect().top - cs / 2;
    tip.classList.add('touch');
    tip.style.maxHeight = '';
    const inset = this.r.inset || {};
    const where = placeInspect({ top, bottom: top + cs }, tip.offsetHeight, stage.clientHeight, inset.top || 0, 0);
    tip.style.left = '8px'; tip.style.top = `${where.top}px`; tip.style.maxHeight = `${where.maxH}px`;
    this.inspecting = true;
    this.inspectAtTurn = `${g.s.turn}:${g.player.x},${g.player.y}`;
    return true;
  };
  P.endInspect = function () {
    if (!this.inspecting) return;
    this.inspecting = false;
    const tip = $('tip'); if (tip) { tip.hidden = true; tip.classList.remove('touch'); tip.style.maxHeight = ''; }
    this.r.hover = null;
  };

  // ---------- the hold tips on the panel's rows (src/ui-tips.js data-tip-fn) ----------
  UI.tipFns ||= {};
  UI.tipFns.mon = (el, ui) => {
    const g = ui.game, m = g?.s.monsters.find((q) => q.id === Number(el.dataset.mon));
    if (!m || !g.canSee(m)) return '';
    // The map's own card for that square: lore, tells and all.
    const tip = $('tip'), was = tip.hidden, html0 = tip.innerHTML;
    ui.tooltip({ x: m.x, y: m.y }, { clientX: 0, clientY: 0 });
    const html = tip.innerHTML;
    tip.innerHTML = html0; tip.hidden = was;
    return html;
  };
  UI.tipFns.item = (el, ui) => {
    const g = ui.game, it = g?.player.inv.find((q) => q.id === Number(el.dataset.item));
    if (!it) return '';
    const d = g.idef(it), art = d.art && g.artText?.(d);
    const notes = d.kind === 'staff' ? g.staffFacts(it) : g.gearNotes?.(it);
    return `<h4><span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span> ${esc(g.itemName(it))}</h4><p>${esc(g.isKnown(it) ? d.desc : 'You don’t know what this does yet.')}</p>${art ? `<p class="k">${esc(art)}</p>` : ''}${notes ? `<p class="k">${esc(notes)}</p>` : ''}`;
  };

  // ---------- installing: the DOM and the listeners, once ----------
  P.installTouchControls = function () {
    if (this.touchCtlInstalled || typeof document === 'undefined' || typeof matchMedia !== 'function') return;
    this.touchCtlInstalled = true;
    this.installTouch?.(); // the layout first (src/ui-touch.js): ui.phone and ui.landscape
    const coarseMq = matchMedia(TOUCH_MQ), fineMq = matchMedia(FINE_MQ);
    const stage = $('stage'), map = $('map'), actions = $('actions');

    // The pad and the tray live on the stage, over the map.
    const pad = document.createElement('div');
    pad.id = 'pad'; pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', 'Move'); pad.hidden = true;
    pad.innerHTML = PAD_GLYPHS.map((row, y) => row.map((gl, x) => `<button data-pad="${x - 1},${y - 1}" aria-label="${x === 1 && y === 1 ? 'Wait a turn; hold to rest' : `Step ${DIR_WORDS[y][x]}; hold to run`}">${gl}</button>`).join('')).join('');
    stage?.appendChild(pad);
    const tbar = document.createElement('span');
    tbar.id = 'tbar';
    actions?.prepend(tbar);
    const tray = document.createElement('div');
    tray.id = 'lantern-tray'; tray.setAttribute('role', 'group'); tray.setAttribute('aria-label', 'Light'); tray.hidden = true;
    stage?.appendChild(tray);

    const env = () => {
      this.pointerEnv = { coarse: coarseMq.matches, fine: fineMq.matches };
      const was = this.touch;
      this.touch = this.pointerEnv.coarse && !this.pointerEnv.fine;
      document.documentElement.classList.toggle('touch', this.touch);
      if (!this.touch && this.trayOpen) this.trayOpen = false;
      // A phone you have never zoomed on starts closer (PHONE_ZOOM).
      if (this.touch && this.phone && !this.meta.zoomChosen) this.setZoom(startZoom(this.meta, true), false);
      if (was !== this.touch || this.game) { this.barHtml = null; this.renderTouchBar(); this.renderTray(); }
      this.placePad();
    };
    for (const mq of [coarseMq, fineMq]) mq.addEventListener?.('change', env);
    // The layout (src/ui-touch.js) may turn the phone sideways: the pad changes sides.
    for (const q of ['(orientation: landscape)']) matchMedia(q).addEventListener?.('change', () => setTimeout(() => this.placePad(), 0));
    env();

    // The arrival card (src/ui-districts.js) goes at a finger's first touch on the map, the pad or the bar,
    // as it goes at a key, and the touch still acts: on touch its plate takes no touches (css/style.css).
    for (const el of [stage, actions]) el?.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && this.districtCard) this.hideDistrictCard(); }, true);

    // Which pointer pressed last (two taps to aim are for a finger; a mouse keeps one click).
    map?.addEventListener('pointerdown', (e) => { this.lastPointer = e.pointerType; }, { capture: true });

    // ----- the map: hold to read, pinch to zoom -----
    let gs = gestureStart(), timer = 0, swallowUntil = 0, z0 = 0, held = null, edge = false;
    const feed = (ev) => {
      const r = touchGesture(gs, ev); gs = r.state;
      const o = r.out;
      if (o === 'hold') { clearTimeout(timer); timer = 0; if (held && this.game && !this.modalKey) this.inspectAt(held.x, held.y); swallowUntil = performance.now() + SWALLOW_MS; }
      else if (o === 'cancel') { clearTimeout(timer); timer = 0; }
      else if (o && typeof o === 'object' && o.pan) { clearTimeout(timer); timer = 0; if (!edge && this.game?.level) this.r.panBy(-o.pan[0] / this.r.zoom, -o.pan[1] / this.r.zoom); }
      else if (o === 'pinch-start') {
        clearTimeout(timer); timer = 0; this.endInspect(); z0 = this.r.zoom;
        swallowUntil = performance.now() + 60000;
      } else if (o && typeof o === 'object' && o.pinch) {
        const z = pinchZoom(z0, 1, o.pinch), rect = map.getBoundingClientRect();
        map.style.transformOrigin = `${o.mx - rect.left}px ${o.my - rect.top}px`;
        map.style.transform = `scale(${(z / z0).toFixed(3)})`;
        this.pinchTo = z;
      } else if (o === 'pinch-end') {
        map.style.transform = ''; map.style.transformOrigin = '';
        if (this.pinchTo && this.pinchTo !== this.r.zoom) this.setZoom(this.pinchTo);
        this.pinchTo = null;
        swallowUntil = performance.now() + SWALLOW_MS;
      } else if (o === 'swallow') swallowUntil = performance.now() + SWALLOW_MS;
    };
    map?.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      // A card is up: this tap only puts it away.
      if (this.inspecting && !Object.keys(gs.ptrs).length) { this.endInspect(); swallowUntil = performance.now() + SWALLOW_MS; gs = gestureStart(); return; }
      held = { x: e.clientX, y: e.clientY };
      // A first finger in the right edge's strip on a phone opens the drawer (src/ui-touch.js): it does not look around.
      if (!Object.keys(gs.ptrs).length) edge = !!this.phone && e.clientX >= map.getBoundingClientRect().right - EDGE_PX;
      feed({ type: 'down', id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() });
      if (gs.ph === 'down') { clearTimeout(timer); timer = setTimeout(() => feed({ type: 'tick', t: performance.now() }), HOLD_MS); }
    }, { capture: true });
    map?.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') feed({ type: 'move', id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }); });
    for (const tp of ['pointerup', 'pointercancel']) map?.addEventListener(tp, (e) => {
      if (e.pointerType !== 'touch') return;
      feed({ type: tp === 'pointerup' ? 'up' : 'cancel', id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() });
      if (gs.ph === 'idle') { clearTimeout(timer); timer = 0; }
    });
    // The click a hold or a pinch leaves behind does nothing.
    stage?.addEventListener('click', (e) => { if (e.target === map && performance.now() < swallowUntil) { e.stopPropagation(); e.preventDefault(); swallowUntil = 0; } }, true);
    map?.addEventListener('contextmenu', (e) => { if (performance.now() < swallowUntil || gs.ph !== 'idle') e.preventDefault(); });
    // iOS: no page zoom from a pinch that starts on the play screen (WebKit only; device).
    document.addEventListener('gesturechange', (e) => { if (this.phone && !this.modalKey) e.preventDefault(); });

    // ----- the pad -----
    let pp = null;
    pad.addEventListener('pointerdown', (e) => {
      const b = pad.getBoundingClientRect();
      const dir = padHit(e.clientX - b.left, e.clientY - b.top);
      if (!dir) return;
      e.preventDefault();
      pad.setPointerCapture?.(e.pointerId);
      const btn = pad.children[(dir[1] + 1) * 3 + dir[0] + 1];
      btn?.classList.add('on');
      const centre = !dir[0] && !dir[1];
      pp = { id: e.pointerId, dir, btn, held: false, timer: setTimeout(() => { if (!pp) return; pp.held = true; this.padAct(dir, true); }, centre ? PAD_REST_MS : PAD_RUN_MS) };
    });
    const padEnd = (e, act) => {
      if (!pp || e.pointerId !== pp.id) return;
      clearTimeout(pp.timer); pp.btn?.classList.remove('on');
      if (act && !pp.held) this.padAct(pp.dir, false);
      pp = null;
    };
    pad.addEventListener('pointerup', (e) => padEnd(e, true));
    pad.addEventListener('pointercancel', (e) => padEnd(e, false));
    // Keyboard and screen readers press the buttons themselves (a click with no pointer).
    pad.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('[data-pad]');
      if (b && e.detail === 0) this.padAct(b.dataset.pad.split(',').map(Number), false);
    });

    // ----- the bar, the tray, the banner -----
    actions?.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !this.touch) return;
      this.endInspect();
      if (b.dataset.aim) {
        e.stopImmediatePropagation();
        if (!this.targeting) return;
        if (b.dataset.aim === 'fire') this.fire();
        else if (b.dataset.aim === 'next') this.aimNext();
        else { this.endTarget(); this.after(); }
        return;
      }
      const act = b.dataset.act;
      if (act === 'light') { e.stopImmediatePropagation(); this.sfx?.ensure?.(); if (this.auto) this.stopAuto(); this.setTray(!this.trayOpen); return; }
      if (act === 'more') { e.stopImmediatePropagation(); this.sfx?.ensure?.(); if (this.auto) this.stopAuto(); this.showMore(); return; }
      if (this.trayOpen && act !== 'char') this.setTray(false);
    }, true);
    tray.addEventListener('click', (e) => {
      const g = this.game; if (!g || g.s.over) return;
      const n = e.target.closest('[data-dial]');
      if (this.auto) this.stopAuto();
      if (n) { g.setDial(Number(n.dataset.dial)); this.after(); return; }
      const a = e.target.closest('[data-lt]'); if (!a) return;
      const act = a.dataset.lt;
      if (act === 'close') { this.setTray(false); return; }
      if (act === 'lance') this.setTray(false); // the aim needs the map
      this.command(act);
      if (act !== 'lightview' && this.trayOpen && (g.s.over || this.modalKey)) this.setTray(false);
    });
    // A tap on the map, or a sheet, puts the tray away (the tap still acts).
    map?.addEventListener('pointerdown', () => { if (this.trayOpen) this.setTray(false); });
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.syncTouchInset()).observe(tray);
  };

  const boot = P.boot;
  P.boot = function (...a) { this.installTouchControls(); return boot.apply(this, a); };

  // After every action: the bar's chips, the tray, the pad, the last step.
  const after = P.after;
  P.after = function (...a) {
    const g = this.game;
    if (g) g.touchControls = !!this.touch; // the 'touch' hint (src/data/hints.js); never saved
    // A card read before a turn passed (or a step) shows old facts: put it away.
    if (this.inspecting && (!g?.player || this.inspectAtTurn !== `${g.s.turn}:${g.player.x},${g.player.y}`)) this.endInspect();
    const r = after.apply(this, a);
    // A view dragged to look around (renderer.panBy) comes back with the next move, wait or run step;
    // a sheet closing or the drawer opening passes no turn and leaves it where you looked.
    const k = this.game?.player ? `${this.game.s.depth}:${this.game.s.turn}:${this.game.player.x},${this.game.player.y}` : '';
    if (k !== this.panKey) { this.panKey = k; if (this.r) this.r.pan = { x: 0, y: 0 }; }
    if (this.touch && this.game) { this.renderTouchBar(); if (this.trayOpen) this.renderTray(); }
    if (this.game && this.padShownFor !== this.game.s.over + ':' + !!this.game.player) { this.padShownFor = this.game.s.over + ':' + !!this.game.player; this.placePad?.(); }
    return r;
  };

  // The inset the strip and the guide card set (src/ui-touch.js syncInset), then the pad's.
  const syncInset = P.syncInset;
  if (syncInset) P.syncInset = function (...a) {
    const r = syncInset.apply(this, a);
    this.baseInsetBottom = this.r?.inset?.bottom || 0;
    this.baseInsetTop = this.r?.inset?.top || 0;
    this.syncTouchInset?.();
    return r;
  };

  // Hints on touch: in a finger's words, without the key chip.
  const hintToast = P.hintToast;
  if (hintToast) P.hintToast = function (h, ...a) {
    if (!this.touch || !h) return hintToast.call(this, h, ...a);
    return hintToast.call(this, { ...h, text: touchText(h.text, KEYMAP), key: null }, ...a);
  };
  // The log on touch: each new line that names a key, in a finger's words.
  const renderLog = P.renderLog;
  P.renderLog = function (...a) {
    const r = renderLog.apply(this, a);
    if (!this.touch || typeof document === 'undefined') return r;
    for (const p of document.querySelectorAll('#log p:not([data-tw])')) {
      p.dataset.tw = '';
      const t = p.firstChild;
      if (t?.nodeType === 3 && TOUCH_WORDS_RX.test(t.textContent)) t.textContent = touchText(t.textContent, KEYMAP);
    }
    return r;
  };
  // A sheet opening shuts the tray and puts away a card.
  const openModal = P.openModal;
  P.openModal = function (...a) { if (this.trayOpen) { this.trayOpen = false; this.renderTray(); this.placePad?.(); this.barHtml = null; } this.endInspect?.(); return openModal.apply(this, a); };
  // A new game or the title: no tray, no card, no aim taps.
  const setGame = P.setGame;
  P.setGame = function (...a) { this.trayOpen = false; this.endInspect?.(); const r = setGame.apply(this, a); this.renderTray?.(); this.placePad?.(); return r; };
}
