// Drawing the Inkdark (src/inkdark.js): ink as slow indigo noise with a soft
// leading edge, over every tile you have seen (so you can watch it creep across
// the map, even out of sight), and dark violet on the minimap.
// Render-only: reads the game, never changes it; the noise is a hash of the
// cell and the clock, never the game's rng.
//
// installInkRender(Renderer) is called once at the bottom of src/render.js,
// which calls drawInk after the terrain, before surfaces and creatures.
import { idx } from './mapgen.js';

export const INK_RGB = '42,22,84';
export const INK_EDGE_RGB = '106,74,168';
export const INK_MINI = '#3a2466';
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function installInkRender(R) {
  const P = R.prototype;
  P.drawInk = function (g, lv, X, Y, cs, now, view) {
    const ink = lv.ink;
    if (!ink || !lv.inkN || !g.inkOn?.()) return;
    const ctx = this.ctx, w = lv.w;
    ctx.save();
    for (let y = view.y0; y <= view.y1; y++) for (let x = view.x0; x <= view.x1; x++) {
      const i = idx(lv, x, y);
      if (ink[i] !== 1 || !lv.seen[i]) continue;
      const vis = !!g.vis?.[i];
      // The leading edge: a cell with clear floor beside it is drawn softer.
      const edge = ink[i - 1] !== 1 || ink[i + 1] !== 1 || ink[i - w] !== 1 || ink[i + w] !== 1;
      const n = this.reduced ? hash(x, y) : 0.5 + 0.5 * Math.sin(now / 1700 + hash(x, y) * 6.283 + x * 0.35 + y * 0.5);
      const a = (vis ? 0.62 : 0.42) * (edge ? 0.7 : 1) + 0.1 * n;
      const px = X(x), py = Y(y);
      ctx.fillStyle = `rgba(${INK_RGB},${a.toFixed(3)})`;
      ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
      // A few darker blots drifting in the cell.
      if (vis) {
        const k = hash(x + 7, y + 3), t = this.reduced ? 0 : now / 2300;
        ctx.fillStyle = `rgba(${edge ? INK_EDGE_RGB : '10,6,24'},${(0.25 + 0.2 * n).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px + cs * (0.3 + 0.4 * ((k + 0.1 * Math.sin(t + k * 9)) % 1)), py + cs * (0.3 + 0.4 * hash(y, x)), cs * (0.16 + 0.1 * n), 0, 7);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  // The minimap: ink on any tile you have seen, in dark violet.
  const mini = P.minimap;
  P.minimap = function (canvas) {
    mini.call(this, canvas);
    const g = this.g, lv = g?.level;
    if (!lv?.ink || !lv.inkN || !g.inkOn?.()) return;
    const c = canvas.getContext('2d'), s = Math.max(1, Math.floor(canvas.width / lv.w));
    c.fillStyle = INK_MINI;
    for (let i = 0; i < lv.ink.length; i++) if (lv.ink[i] === 1 && lv.seen[i]) c.fillRect((i % lv.w) * s, ((i / lv.w) | 0) * s, s, s);
    const p = g.player;
    c.fillStyle = '#fff'; c.fillRect(p.x * s - 1, p.y * s - 1, s + 2, s + 2);
  };
}
