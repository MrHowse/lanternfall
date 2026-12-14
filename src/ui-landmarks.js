// Landmarks in the UI: the bucket and kiln choices (which change as you pick),
// a side-panel line while you stand at one, and their marks in the Shaft.
// installLandmarksUi(UI) is called once at the bottom of src/ui.js;
// landmarkMarker is pushed onto SHAFT_MARKERS by src/ui-chronicle.js.
import { PROPS } from './data/landmarks.js';
import { T, TILE } from './tiles.js';
import { sheetDigit } from './keys.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The Shaft: a small lamp-gold diamond at each depth where you found a landmark this descent.
export function landmarkMarker(game, depth) {
  const found = (game?.s?.landmarks || []).filter((q) => q.depth === depth);
  if (!found.length) return '';
  return found.map((q) => `<b class="lm-mark" title="${esc(q.name)}" style="color:#ffe2a0">◆ <small>${esc(q.name)}</small></b>`).join(' ');
}

// The side panel: what the landmark you are standing in wants from you.
function blockHtml(g) {
  const lv = g?.level, p = g?.player;
  if (!lv?.landmark || !p || g.s.over || !lv.landmark.found || !g.inLandmark?.(p.x, p.y)) return '';
  const lm = lv.landmark, def = g.landmarkDef?.(lm.id);
  if (!def) return '';
  const near = [], under = [];
  const nameAt = (k, t) => { const pr = g.propDef?.(lm.props[k]) || PROPS[lm.props[k]]; return pr ? pr.name : t === T.LEVER ? 'a lever' : 'something'; };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = p.x + dx, y = p.y + dy, k = `${x},${y}`;
    if (!lm.marks[k] || x < 0 || y < 0 || x >= lv.w || y >= lv.h) continue;
    const t = lv.tiles[y * lv.w + x];
    if (!dx && !dy) under.push(nameAt(k, t));
    else if (!TILE[t]?.walk) near.push(nameAt(k, t));
  }
  let hint = '';
  const spent = g.lmSpent?.(lm);
  if (spent && (under.length || near.length)) { const n = String(under[0] || [...new Set(near)].join(', ')); hint = `<p class="k">${esc(n[0].toUpperCase() + n.slice(1))}: it has done what it does.</p>`; }
  else if (under.length) hint = `<p class="k">Here: ${esc(under[0])}. Press <kbd>g</kbd>.</p>`;
  else if (near.length) hint = `<p class="k">Beside you: ${esc([...new Set(near)].join(', '))}. Walk into it, or press <kbd>g</kbd>.</p>`;
  return `<div class="lm-block"><p><b>${esc(def.name)}</b></p>${hint}</div>`;
}

const STYLE = `
.lm-block{background:#1d1812;border:1px solid #5a4630;border-radius:8px;padding:6px 9px;font-size:13.5px;color:#f0dcb8}
.lm-block p{margin:2px 0}
.lm-block b{color:#ffe2a0;font-weight:600}
.lm-block .k{color:var(--dim);font-size:12.5px}
.lm-mark small{font-weight:400;opacity:.8}
`;

export function installLandmarksUi(UI) {
  const P = UI.prototype;
  // Landmark choices change as you pick (the bucket fills): show the new options
  // instead of leaving the old ones on screen.
  const show = P.showChoice;
  P.showChoice = function showChoiceLm() {
    const g = this.game, c = g?.s.pendingChoice;
    if (!c?.lm) return show.call(this);
    const pick = (i) => {
      g.choose(i);
      if (g.s.pendingChoice?.lm) this.showChoice(); else this.closeModal();
    };
    const leave = () => { g.declineChoice(); this.closeModal(); };
    this.openModal(`
      <h2>${esc(c.title || 'Choose')}</h2>
      <p>${esc(c.text || '')}</p>
      <div class="perks">${c.options.map((o, i) => `<button class="perk" data-i="${i}"><kbd>${i + 1}</kbd><b>${esc(o.name)}</b><span>${esc(o.desc)}</span></button>`).join('')}</div>
      <div class="btns"><button class="btn" id="c-leave"><kbd>Esc</kbd> Walk away</button></div>`,
    (e) => {
      if (e.key === 'Escape') { e.preventDefault(); leave(); return; }
      const n = sheetDigit(e); if (n >= 1 && n <= c.options.length) pick(n - 1);
    }, false);
    for (const b of document.querySelectorAll('.perk')) b.onclick = () => pick(Number(b.dataset.i));
    document.getElementById('c-leave').onclick = leave;
  };
  UI.sideBlocks ||= [];
  UI.sideBlocks.push({ id: 'landmark', order: 25, html: blockHtml });
  if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
}
