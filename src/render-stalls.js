// Emberwell's district stalls (long game III, src/stalls.js), drawing only:
// render-only, reads the game, never changes it.
//
// installStallsRender(Renderer) is called once at the bottom of src/render.js.
// It wraps two Renderer methods:
//   drawCell    an open stall's two lamp posts (lv.stallLamps) glow in their
//               district's colour (its palette's moss, else its tint), over
//               the town lamp's own warm glow
//   drawSigns   a shuttered stall's sign, dim, with a bar across it (an open
//               stall is a shop: drawSigns paints its sign already)
import { idx } from './mapgen.js';
import { districtById } from './data/districts.js';
import { T } from './tiles.js';

// 'rgba(r,g,b,' from '#rrggbb' or 'rgba(r,g,b,a)': the glow helper's colour prefix.
export function glowPrefix(colour) {
  const c = String(colour || '');
  let m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (m) return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},`;
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
  if (m) return `rgba(${m[1]},${m[2]},${m[3]},`;
  return 'rgba(255,214,140,';
}
export function stallGlow(districtId) {
  const p = districtById(districtId)?.palette;
  return glowPrefix(p?.moss || p?.tint);
}

export function installStallsRender(R) {
  const P = R.prototype;
  const drawCell = P.drawCell;
  P.drawCell = function drawCellWithStalls(ctx, g, lv, x, y, px, py, cs, L, now, fontN, fontB, glows) {
    const r = drawCell.call(this, ctx, g, lv, x, y, px, py, cs, L, now, fontN, fontB, glows);
    if (glows && L && lv.stallLamps?.length && lv.tiles[idx(lv, x, y)] === T.LAMP) {
      const sl = lv.stallLamps.find((q) => q.x === x && q.y === y);
      if (sl) this.glow(px + cs / 2, py + cs / 2, cs * 2.4, stallGlow(sl.district), 0.3 + (this.reduced ? 0 : 0.05 * Math.sin(now / 210 + x)));
    }
    return r;
  };

  const drawSigns = P.drawSigns;
  P.drawSigns = function drawSignsWithStalls(g, lv, X, Y, cs) {
    const out = drawSigns.call(this, g, lv, X, Y, cs);
    const shut = (lv.stalls || []).filter((e) => !e.open && lv.seen[idx(lv, e.x, e.y)]);
    if (!shut.length) return out;
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${Math.max(10, Math.round(cs * 0.62))}px "IM Fell English SC", Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const e of shut) {
      const def = g.shopDef?.(e.id), r = e.rect;
      if (!def) continue;
      const px = X(r.x) + (r.w * cs) / 2, py = Y(r.y) + (r.h * cs) / 2;
      const text = def.sign || def.name;
      // Boarded up: a plank across the front, the sign faded on it.
      ctx.fillStyle = 'rgba(40,30,22,.75)';
      ctx.fillRect(X(r.x) + cs * 0.2, py - cs * 0.4, r.w * cs - cs * 0.4, cs * 0.8);
      ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillText(text, px + 1, py + 1.5);
      ctx.fillStyle = 'rgba(150,130,110,.75)'; ctx.fillText(text, px, py);
    }
    ctx.restore();
    return out;
  };
}
