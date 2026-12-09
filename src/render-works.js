// Drawing the Wickworks (src/works.js): bellows vents glowing before they blast,
// the blast itself, the lamp kilns' glow and a kiln's oil going into your
// lantern. Render-only: reads the game, never changes it; flicker uses time,
// not the rng.
//
// installWorksRender(Renderer) is called once at the bottom of src/render.js,
// which calls drawWorks after the terrain (before items and creatures).
// Only cells in sight are drawn: what you cannot see may have changed.
import { T } from './tiles.js';
import { idx } from './mapgen.js';
import { WORKS } from './data/works.js';

export function installWorksRender(R) {
  const P = R.prototype;
  // Grates about to blast: an ember-red glow, brighter on the last turn, with
  // a turns-left digit in the corner; the kilns' mouths glow while they hold oil.
  P.drawWorks = function (g, lv, X, Y, cs, now, view) {
    if (!lv.works || !g.vis || !g.ventDue) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const run of lv.works.runs || []) {
      const k = g.blastIn(run);
      if (k === 0 || k > WORKS.warn) continue;
      const hot = k === 1;
      const pulse = this.reduced ? 0.8 : 0.65 + 0.35 * Math.abs(Math.sin(now / (hot ? 110 : 260)));
      for (const [x, y] of run.cells) {
        const i = idx(lv, x, y);
        if (!g.vis[i] || lv.tiles[i] !== T.GRATE) continue;
        const px = X(x), py = Y(y);
        ctx.fillStyle = `rgba(${hot ? '255,90,30' : '200,90,40'},${(hot ? 0.42 : 0.22) * pulse})`;
        ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
        this.glow(px + cs / 2, py + cs / 2, cs * (hot ? 1.5 : 1.1), 'rgba(255,120,50,', (hot ? 0.3 : 0.14) * pulse);
        ctx.font = `800 ${Math.round(cs * 0.36)}px "JetBrains Mono", monospace`;
        ctx.fillStyle = hot ? '#ffe0a0' : '#ffb070';
        ctx.fillText(String(k), px + cs * 0.8, py + cs * 0.22);
      }
    }
    for (const [x, y] of lv.works.kilns || []) {
      const i = idx(lv, x, y);
      if (!g.vis[i] || lv.tiles[i] !== T.KILN) continue;
      const f = this.reduced ? 0.8 : 0.7 + 0.3 * Math.sin(now / 230 + x);
      this.glow(X(x) + cs / 2, Y(y) + cs / 2, cs * 1.8, 'rgba(255,140,60,', 0.22 * f);
    }
    ctx.restore();
  };
  // The effects: the bellows drawing breath (a few sparks rising from the
  // grates), the blast (a sheet of flame and a shake), a kiln's oil (a warm glug).
  P.worksFx = function (e, now) {
    const cells = e.cells || [[e.x, e.y]];
    if (e.t === 'bellowsDraw') {
      for (const [x, y] of cells) this.burst(x, y, '#ff8a3a', 2, now, 0.3);
    } else if (e.t === 'bellows') {
      for (const [x, y] of cells) {
        this.flashes.push({ x, y, r: 0.9, colour: '#ff7a2a', t0: now, dur: 650 });
        this.burst(x, y, '#ffb347', 8, now, 1.1);
      }
      this.shake = Math.max(this.shake, 3);
    } else if (e.t === 'kilnOil') {
      this.flashes.push({ x: e.x, y: e.y, r: 1.2, colour: '#ffb347', t0: now, dur: 600 });
      this.burst(e.x, e.y, '#ffd27a', 8, now, 0.6);
    }
  };
}
