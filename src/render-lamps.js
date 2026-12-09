// Drawing a city lamp while it is kindled, and the moment it catches.
// Render-only: reads the game, never changes it; pulses use time, not the rng.
//
// installLampsRender(Renderer) is called once at the bottom of src/render.js.
// It wraps two Renderer methods:
//   legendFx       handles the 'firstLight' fx (the lamp catching): a swell of
//                  warm light, rings rolling out to the edge of the ring, sparks
//   drawLegendFx   while you kindle a lamp, a faint dashed circle shows how far
//                  its first light will reach, brighter as the heat climbs
import { KINDLE_HEAT, LAMP_RADIUS } from './data/lamps.js';

const GOLD = '255,240,160';

export function installLampsRender(R) {
  const P = R.prototype;
  const legendFx = P.legendFx;
  P.legendFx = function legendFxWithLamps(e, now) {
    if (e.t !== 'firstLight') return legendFx.call(this, e, now);
    this.rings ||= [];
    this.screens ||= [];
    const r = (e.r || LAMP_RADIUS) + 0.5;
    this.flashes.push({ x: e.x, y: e.y, r, colour: '#fff0a0', t0: now, dur: 1300 });
    for (let k = 0; k < 3; k++) this.rings.push({ x: e.x, y: e.y, colour: '#fff0a0', maxR: r, dur: 900, t0: now + k * 140, width: 4 - k });
    this.burst(e.x, e.y, '#fff0a0', 30, now, 2.2);
    this.burst(e.x, e.y, '#ffb860', 18, now + 120, 1.4);
    // A swell over the whole screen only when it caught something: the big moment.
    if (e.n) { this.screens.push({ colour: GOLD, peak: 0.22, t0: now, dur: 900, mode: 'swell' }); this.shake = Math.max(this.shake || 0, 4); }
  };

  const draw = P.drawLegendFx;
  P.drawLegendFx = function drawLegendFxWithLamps(X, Y, now) {
    const g = this.g, k = g?.s?.kindle, l = g?.level?.lamp;
    if (k && l && !l.lit && k.depth === g.s.depth && k.x === l.x && k.y === l.y) {
      const ctx = this.ctx, cs = this.zoom;
      const heat = Math.min(1, (k.heat || 0) / KINDLE_HEAT);
      const pulse = this.reduced ? 0 : 0.08 * Math.sin(now / 260);
      ctx.save();
      ctx.strokeStyle = `rgba(${GOLD},${0.22 + 0.4 * heat + pulse})`;
      ctx.lineWidth = 1.5 + heat * 1.5;
      ctx.setLineDash([cs * 0.35, cs * 0.3]);
      ctx.lineDashOffset = this.reduced ? 0 : -now / 90;
      ctx.beginPath();
      ctx.arc(X(l.x) + cs / 2, Y(l.y) + cs / 2, cs * (LAMP_RADIUS + 0.5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return draw.call(this, X, Y, now);
  };
}
