// Lightview on the map (key w, src/ui-lightview.js): each tile in view washed
// by its light level, with the level's number in the corner at every zoom
// (remembered tiles faintly, wash and number, from what you saw); found umbral ground outlined; a relit lamp's shelter;
// and your notice ring, a dashed square (noticing counts king moves) labelled
// with its number. Render-only: reads lightview() from src/lightview.js, never
// changes the game. Nothing moves, so it reads the same in a screenshot.
//
// installLightviewRender(Renderer) is called once at the bottom of src/render.js.
// Renderer.lightview (true/false) turns it on; drawLightview is called from frame().
import { idx } from './mapgen.js';
import { lightview } from './lightview.js';

// Wash per light level (0 dark, 1 ambient, 2 lit), and the number's colour.
export const LV_WASH = ['rgba(40,60,170,0.42)', 'rgba(70,200,140,0.30)', 'rgba(255,196,80,0.30)'];
export const LV_INK = ['#9fb4ff', '#8ff0bf', '#ffd98a'];
// Tiles at least this many pixels wide carry their number (the smallest zoom is 14).
export const LV_DIGITS_MIN = 12;
const RING = '#ff8a6a', BAIT = '#ffd27a', LAMP = '#fff0a0', UMBRAL = '#c8b0ff';

export function installLightviewRender(R) {
  const P = R.prototype;
  if (P.drawLightview) return;
  // The view is worked out once per game state, not once per frame.
  P.lightviewData = function (g) {
    const p = g.player, lv = g.level;
    const key = `${g.s.turn}|${g.s.depth}|${lv.version ?? 0}|${p.x},${p.y}|${p.dial}|${p.oil > 0}|${!!p.lantern}`;
    if (this._lvView && this._lvView.g === g && this._lvView.lv === lv && this._lvView.key === key) return this._lvView.view;
    const view = lightview(g);
    this._lvView = { g, lv, key, view };
    return view;
  };
  P.drawLightview = function (g, lv, X, Y, cs, b) {
    if (!this.lightview || !g?.level || !g.player) return;
    const view = this.lightviewData(g);
    if (!view) return;
    const ctx = this.ctx;
    ctx.save();
    // Washes, then the numbers: at every zoom, so the level never rests on colour alone
    // (the colour-blind audit, group 11g: at the smallest zoom the 1 and 2 washes
    // look alike with red-green colour blindness). LV_DIGITS_MIN is below the smallest zoom.
    const digits = cs >= LV_DIGITS_MIN;
    ctx.font = `800 ${Math.max(cs < 18 ? 8 : 9, Math.round(cs * 0.32))}px ui-monospace, monospace`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const i = idx(lv, x, y);
        if (!g.vis[i]) {
          // Remembered: a faint wash from what you saw (lasting light or not), and its number, faintly.
          if (!lv.seen[i]) continue;
          ctx.globalAlpha = 0.45; ctx.fillStyle = LV_WASH[view.memory[i]]; ctx.fillRect(X(x), Y(y), cs, cs);
          // ...and its number, as faint (11g: blue 0 and green 1 look alike with blue-yellow colour blindness).
          if (digits) { ctx.fillStyle = LV_INK[view.memory[i]]; ctx.fillText(String(view.memory[i]), X(x) + 2, Y(y) + 1); }
          ctx.globalAlpha = 1;
          continue;
        }
        const v = view.cells[i];
        ctx.fillStyle = LV_WASH[v];
        ctx.fillRect(X(x), Y(y), cs, cs);
        if (digits) { ctx.fillStyle = LV_INK[v]; ctx.fillText(String(v), X(x) + 2, Y(y) + 1); }
      }
    }
    // Found umbral ground: solid when it holds, crossed when light touches it.
    ctx.lineWidth = 2;
    for (const u of view.umbral) {
      if (!g.vis[idx(lv, u.x, u.y)] && !lv.seen[idx(lv, u.x, u.y)]) continue;
      ctx.strokeStyle = UMBRAL;
      ctx.setLineDash(u.holds ? [] : [cs * 0.15, cs * 0.12]);
      ctx.strokeRect(X(u.x) + 2, Y(u.y) + 2, cs - 4, cs - 4);
      if (!u.holds) { ctx.beginPath(); ctx.moveTo(X(u.x) + 4, Y(u.y) + 4); ctx.lineTo(X(u.x) + cs - 4, Y(u.y) + cs - 4); ctx.stroke(); }
    }
    // A relit lamp's shelter: a pale circle (its light is cast in a circle).
    if (view.lamp) {
      ctx.setLineDash([cs * 0.2, cs * 0.2]); ctx.strokeStyle = LAMP; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X(view.lamp.x) + cs / 2, Y(view.lamp.y) + cs / 2, cs * (view.lamp.r + 0.5), 0, Math.PI * 2); ctx.stroke();
    }
    // Rings counted in king moves are squares.
    const square = (q, colour, label, width) => {
      const x0 = X(q.x - q.r), y0 = Y(q.y - q.r), w = cs * (2 * q.r + 1);
      ctx.setLineDash([cs * 0.45, cs * 0.3]);
      ctx.lineWidth = width + 2; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeRect(x0, y0, w, w);
      ctx.lineWidth = width; ctx.strokeStyle = colour; ctx.strokeRect(x0, y0, w, w);
      ctx.setLineDash([]);
      const fs = Math.max(12, Math.round(cs * 0.5));
      ctx.font = `800 ${fs}px ui-monospace, monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // On the top edge; kept on screen when the square is bigger than the view, and clear of
      // what covers the map on a phone (the strip, the Lightview key: renderer.inset).
      const tw = ctx.measureText(label).width + 10;
      const lx = Math.max(tw / 2 + 4, Math.min(this.W - tw / 2 - 4, x0 + w / 2)), ly = Math.max((this.inset?.top || 0) + fs, Math.min(this.H - (this.inset?.bottom || 0) - fs, y0));
      ctx.fillStyle = 'rgba(8,10,12,.85)'; ctx.fillRect(lx - tw / 2, ly - fs * 0.7, tw, fs * 1.4);
      ctx.fillStyle = colour; ctx.fillText(label, lx, ly + 1);
    };
    if (view.bait) square(view.bait, BAIT, `lantern draws from ${view.bait.r}`, 2);
    square(view.ring.hidden ? { ...view.ring, r: 1 } : view.ring, RING, view.ring.hidden ? 'unseen past 1' : `seen from ${view.ring.r}`, 2.5);
    ctx.restore();
  };
}
