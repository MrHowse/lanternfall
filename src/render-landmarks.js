// Drawing landmark props (the bucket, the bell, the kiln, stained glass...) on
// top of the terrain, and the glow of braziers and the kiln's mouth.
// Render-only: reads the game, never changes it; flicker uses time, not the rng.
//
// installLandmarksRender(Renderer) is called once at the bottom of src/render.js,
// which calls drawLandmarks after the terrain every frame.
import { T } from './tiles.js';
import { idx } from './mapgen.js';
import { PROPS, PANE_COLOURS } from './data/landmarks.js';

const FONT = '"JetBrains Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
// Props that glow, and how: [rgb, radius in cells, strength].
const GLOWS = { kiln: ['255,138,58', 1.8, 0.45], pane: [null, 1.1, 0.22], bell: ['216,184,96', 1.1, 0.12], throne: ['154,192,112', 1.3, 0.16] };

export function installLandmarksRender(R) {
  const P = R.prototype;
  P.drawLandmarks = function (g, lv, X, Y, cs, now, view) {
    const lm = lv.landmark, ctx = this.ctx;
    const flick = this.reduced ? 1 : 0.85 + 0.1 * Math.sin(now / 110) + 0.05 * Math.sin(now / 47 + 2);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Braziers in sight: a warm, flickering halo.
    if (view && g.vis) {
      for (let y = view.y0; y <= view.y1; y++) for (let x = view.x0; x <= view.x1; x++) {
        const i = idx(lv, x, y);
        if (lv.tiles[i] !== T.BRAZIER || !g.vis[i]) continue;
        this.glow(X(x) + cs / 2, Y(y) + cs / 2, cs * 2.2, 'rgba(255,150,70,', 0.32 * flick);
      }
    }
    // Barrels with a lit fuse: a hot, fast flicker.
    for (const [x, y] of lv.fuses || []) {
      if (!g.vis?.[idx(lv, x, y)]) continue;
      const k = this.reduced ? 0.6 : 0.5 + 0.5 * Math.abs(Math.sin(now / 60 + x));
      this.glow(X(x) + cs / 2, Y(y) + cs / 2, cs * 1.4, 'rgba(255,90,40,', 0.55 * k);
    }
    if (lm?.props) {
      ctx.font = `800 ${Math.round(cs * 0.8)}px ${FONT}`;
      for (const k in lm.props) {
        const [x, y] = k.split(',').map(Number);
        if (view && (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1)) continue;
        const i = idx(lv, x, y);
        if (!lv.seen[i]) continue;
        const id = lm.props[k], pr = g.propDef ? g.propDef(id) : PROPS[id];
        if (!pr) continue;
        const vis = !!g.vis?.[i];
        const px = X(x) + cs / 2, py = Y(y) + cs / 2;
        let colour = pr.colour;
        if (id === 'pane') colour = PANE_COLOURS[(x * 7 + y * 3) % PANE_COLOURS.length];
        // Walkable props (steps, the throne) sit on floor; the rest cover their cell.
        const t = lv.tiles[i];
        if (id === 'pane') ctx.fillStyle = `rgba(${hexRgb(colour).join(',')},${vis ? 0.3 : 0.12})`;
        else if (t === T.PILLAR || t === T.LEVER || t === T.CASK) ctx.fillStyle = vis ? '#2a221b' : '#1c1814';
        else ctx.fillStyle = vis ? 'rgba(30,26,22,0.7)' : 'rgba(20,18,16,0.85)';
        ctx.fillRect(X(x), Y(y), cs, cs);
        const gl = GLOWS[id];
        if (vis && gl) this.glow(px, py, cs * gl[1], `rgba(${gl[0] || hexRgb(colour).join(',')},`, gl[2] * (id === 'kiln' ? flick : 1));
        ctx.globalAlpha = vis ? 1 : 0.45;
        ctx.fillStyle = colour;
        ctx.fillText(pr.glyph, px, py + 1);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  };
}
