// The umbral side block: a short line when umbral ground, a chasm, the gloam
// or a shard's dark matters right now, and a Knock button while you stand in
// the dark. installUmbralUi(UI) is called once at the bottom of src/ui.js.
import { T, TILE } from './tiles.js';
import { idx, inside } from './mapgen.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STYLE = `
.umbral-block{background:#15121f;border:1px solid #3a3058;border-radius:8px;padding:6px 9px;font-size:13.5px;color:#d8ccff}
.umbral-block p{margin:2px 0}
.umbral-block b{color:#c9b4ff;font-weight:600}
.umbral-block .uk{display:flex;align-items:center;gap:8px;color:var(--dim);font-size:12.5px}
.umbral-block .uk button{font-size:12px;padding:1px 8px;border:1px solid #aa8cff66;border-radius:5px;background:#201a33;color:#d8ccff;cursor:pointer}
.umbral-block .uk button:hover,.umbral-block .uk button:focus-visible{border-color:#aa8cff;outline:none}
.umbral-block .nw{white-space:nowrap;display:inline-block}
.umbral-block.warn{border-color:#aa8cffaa;box-shadow:0 0 10px #aa8cff33 inset}
`;

// The lines to show (each [html, warn?]), or [] for nothing.
export function umbralLines(g) {
  const s = g?.s, p = g?.player, lv = g?.level;
  if (!s || !p || !lv || s.depth <= 0 || s.over) return [];
  const out = [];
  const t = inside(lv, p.x, p.y) ? lv.tiles[idx(lv, p.x, p.y)] : T.WALL;
  if (t === T.UMBRAL_BRIDGE) out.push(['<b>Umbral bridge underfoot.</b> It holds only in the dark. Open the lantern here and it lets go of you.', true]);
  else if (t === T.UMBRAL_DOOR) out.push(['<b>In a shadow arch.</b> Light it and it spits you out.', true]);
  else if (t === T.UMBRAL_STAIR) out.push(['<b>Shadow steps underfoot.</b> Press <kbd>&gt;</kbd> to take them down.', true]);
  if (!TILE[t]?.umbral) {
    let chasm = false;
    for (let dy = -1; dy <= 1 && !chasm; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if (inside(lv, x, y) && lv.tiles[idx(lv, x, y)] === T.CHASM && lv.seen[idx(lv, x, y)]) { chasm = true; break; }
    }
    if (chasm) out.push(['<b>A chasm beside you.</b> Walk into it twice to drop to the next depth.', false]);
  }
  if (p.status.gloamed) out.push([`<b>Gloamed, ${p.status.gloamed} turn${p.status.gloamed === 1 ? '' : 's'}.</b> Light slides off you: umbral ground holds even in your own lantern light.`, p.status.gloamed <= 3]);
  const z = g.inGloam?.(p.x, p.y) && (lv.darkZones || []).find((q) => q.until > s.turn && Math.hypot(p.x - q.x, p.y - q.y) <= q.r + 0.5);
  if (z) out.push([`<b>In gloamglass dark, ${z.until - s.turn} turn${z.until - s.turn === 1 ? '' : 's'}.</b> Nothing sees you from far off, and no light holds here.`, false]);
  return out;
}

function blockHtml(g) {
  const lines = umbralLines(g);
  const p = g?.player;
  const dark = g && g.s.depth > 0 && !g.s.over && p && !p.noLantern && !p.lantern && !g.carriedLit?.();
  if (!lines.length && !dark) return '';
  const warn = lines.some((l) => l[1]);
  const knock = dark ? `<div class="uk"><button data-lact="knock" title="Rap on the lantern and listen (q). Loud, and it takes a turn.">Knock</button><span>Hear the shape of the dark <span class="nw">(<kbd>q</kbd>).</span></span></div>` : '';
  return `<div class="umbral-block${warn ? ' warn' : ''}">${lines.map((l) => `<p>${l[0]}</p>`).join('')}${knock}</div>`;
}

export function installUmbralUi(UI) {
  UI.sideBlocks ||= [];
  UI.sideBlocks.push({ id: 'umbral', order: 20, html: blockHtml });
  if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
}
