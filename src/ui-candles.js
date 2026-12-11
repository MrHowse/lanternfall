// Sister Ama's candle wall in the interface: drawn in the Chapel's shop sheet
// (a shop with `candles: true`, src/data/shops.js). One candle for each name on
// Ama's list (chron.flags.ama), oldest first, with what she keeps of them in its
// tooltip, and a line saying which rite the wall opens next. The rites
// themselves are shop services and choices (src/candles.js).
// installCandlesUi(UI) is called once at the bottom of src/ui.js; candleWallHtml
// is pure (no DOM), so the tests can read it.
import { EPITAPH_AT, RITE_AT, CANDLE_TEXT as T } from './data/candles.js';
import { aName } from './data/memories.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STYLE = `
.candlewall{margin:4px 0 10px;padding:8px 10px;border:1px solid #4a4326;border-radius:8px;background:linear-gradient(180deg,#17150e,#100f0b)}
.candlewall h3{margin:0 0 4px;color:#fff1a8;font-size:14px;font-weight:600}
.candlewall .cw-k{margin:2px 0;color:var(--dim);font-size:12.5px}
.candlewall .cw-row{display:flex;flex-wrap:wrap;gap:2px 10px;max-height:92px;overflow-y:auto;margin:4px 0}
.candlewall .cw-c{display:inline-flex;align-items:flex-end;gap:4px;font-size:12px;color:#e8dcb8;white-space:nowrap}
.candlewall .cw-c i{position:relative;display:inline-block;width:4px;height:9px;margin-top:6px;border-radius:1px;background:#efe6c8}
.candlewall .cw-c i::before{content:'';position:absolute;left:-1px;top:-6px;width:6px;height:6px;border-radius:50% 50% 50% 50% / 60% 60% 40% 40%;background:#ffd27a;box-shadow:0 0 5px #ffb860}
.candlewall .cw-c.old{color:#b9ad8c}
`;

// The candle wall for the Chapel's sheet: plain HTML. `g` is the game (its
// run's copy of the Chronicle, s.chron, holds the names).
export function candleWallHtml(g) {
  const names = g.candleNames?.() || [];
  const n = names.length;
  const tip = (name) => {
    const w = g.candleWords?.(name);
    if (!w) return `${name}. From before the wall.`;
    const by = w.by ? `, taken by ${['poison', 'flames'].includes(w.by) ? w.by : aName(w.by)}` : '';
    return `${name}. Night ${w.night ?? '?'}, ${w.place || 'below'}${by}.`;
  };
  const next = n < EPITAPH_AT ? T.wallNext(EPITAPH_AT, T.epitaphWhat) : n < RITE_AT ? T.wallNext(RITE_AT, T.riteWhat) : '';
  const row = names.map((name, i) => `<span class="cw-c${i < n - 12 ? ' old' : ''}" title="${esc(tip(name))}"><i></i>${esc(name)}</span>`).join('');
  return `<div class="candlewall"><h3>${esc(T.wallTitle)}</h3>
    ${n ? `<p class="cw-k">${esc(T.wallCount(n))}</p><div class="cw-row">${row}</div>` : `<p class="cw-k">${esc(T.wallEmpty)}</p>`}
    ${next ? `<p class="cw-k">${esc(next)}</p>` : ''}</div>`;
}

export function installCandlesUi() {
  if (typeof document === 'undefined') return;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);
}
