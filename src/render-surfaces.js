// Drawing surfaces (src/surfaces.js): oil and fire on the floor under items and
// creatures, smoke drifting over everything, and the flare when oil catches.
// Render-only: reads the game, never changes it; flicker uses time, not the rng.
//
// installSurfacesRender(Renderer) is called once at the bottom of src/render.js,
// which calls drawSurfaces after the terrain and drawSmoke after the player.
// Only cells in sight are drawn: a surface you cannot see may have changed.
import { idx } from './mapgen.js';
import { SURFACES } from './data/surfaces.js';
import { ICE } from './data/ice.js';

const FONT = '"JetBrains Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
const OIL = SURFACES.oil.code, FIRE = SURFACES.fire.code, SMOKE = SURFACES.smoke.code, GREASE = SURFACES.grease?.code;
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
const OIL_RGB = hexRgb(SURFACES.oil.colour), SMOKE_RGB = hexRgb(SURFACES.smoke.colour), GREASE_RGB = SURFACES.grease ? hexRgb(SURFACES.grease.colour) : OIL_RGB;

export function installSurfacesRender(R) {
  const P = R.prototype;
  // Oil, grease and fire: a tinted cell and the surface's glyph over the tile.
  P.drawSurfaces = function (g, lv, X, Y, cs, now, view) {
    const sf = lv.surf;
    if (!sf || !g.vis) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(cs * 0.74)}px ${FONT}`;
    for (let y = view.y0; y <= view.y1; y++) for (let x = view.x0; x <= view.x1; x++) {
      const i = idx(lv, x, y), c = sf[i];
      if ((c !== OIL && c !== FIRE && c !== GREASE) || !g.vis[i]) continue;
      const px = X(x), py = Y(y);
      if (c === GREASE) {
        // Tallow grease: a dull, still, waxy film (no sheen: it is not oil).
        ctx.fillStyle = `rgba(${GREASE_RGB},0.14)`;
        ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
        ctx.fillStyle = `rgba(${GREASE_RGB},0.6)`;
        ctx.fillText(SURFACES.grease.glyph, px + cs / 2, py + cs / 2 + 1);
      } else if (c === OIL) {
        // A sheen that drifts a little, so a slick never reads as water.
        const sh = this.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(now / 900 + x * 0.7 + y * 1.3);
        ctx.fillStyle = `rgba(${OIL_RGB},${0.16 + 0.06 * sh})`;
        ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
        ctx.fillStyle = `rgba(${OIL_RGB},0.85)`;
        ctx.fillText(SURFACES.oil.glyph, px + cs / 2, py + cs / 2 + 1);
      } else {
        const f = this.reduced ? 0.7 : 0.55 + 0.3 * Math.abs(Math.sin(now / 95 + x * 1.9 + y * 0.8)) + 0.15 * Math.sin(now / 41 + x);
        this.glow(px + cs / 2, py + cs / 2, cs * 1.7, 'rgba(255,120,50,', 0.28 * f);
        ctx.fillStyle = `rgba(150,40,10,${0.5 + 0.2 * f})`;
        ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
        ctx.fillStyle = f > 0.75 ? '#ffd27a' : f > 0.6 ? '#ffb347' : SURFACES.fire.colour;
        ctx.fillText(SURFACES.fire.glyph, px + cs / 2, py + cs / 2 + 1 - (this.reduced ? 0 : f * cs * 0.06));
      }
    }
    ctx.restore();
  };
  // Smoke: soft grey puffs over the cell, whatever stands in it.
  P.drawSmoke = function (g, lv, X, Y, cs, now, view) {
    const sf = lv.surf;
    if (!sf || !g.vis) return;
    const ctx = this.ctx;
    for (let y = view.y0; y <= view.y1; y++) for (let x = view.x0; x <= view.x1; x++) {
      const i = idx(lv, x, y);
      if (sf[i] !== SMOKE || !g.vis[i]) continue;
      const cx = X(x) + cs / 2, cy = Y(y) + cs / 2;
      ctx.fillStyle = `rgba(${SMOKE_RGB},0.42)`;
      ctx.fillRect(X(x), Y(y), cs + 0.5, cs + 0.5);
      for (let k = 0; k < 3; k++) {
        const a = this.reduced ? k * 2.1 : now / (1400 + k * 300) + k * 2.1 + x + y * 0.5;
        const r = cs * (0.38 + 0.08 * k);
        ctx.fillStyle = `rgba(${SMOKE_RGB},0.22)`;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * cs * 0.22, cy + Math.sin(a) * cs * 0.18 - k * cs * 0.06, r, 0, 7); ctx.fill();
      }
    }
  };
  // Ice (src/ice.js): the tile draws itself (T.ICE in src/tiles.js); in its last
  // ICE.thin turns, cracks run across it, more of them the nearer it is to going.
  P.drawIce = function (g, lv, X, Y, cs, now, view) {
    const ice = lv.ice;
    if (!ice || !g.vis) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.lineWidth = Math.max(1, cs * 0.06);
    for (let y = view.y0; y <= view.y1; y++) for (let x = view.x0; x <= view.x1; x++) {
      const i = idx(lv, x, y);
      if (!ice[i] || !g.vis[i] || lv.iceT[i] > ICE.thin) continue;
      const px = X(x), py = Y(y), left = lv.iceT[i];
      const a = this.reduced ? 0.8 : 0.65 + 0.25 * Math.sin(now / 260 + x + y);
      ctx.strokeStyle = `rgba(20,40,60,${a})`;
      ctx.beginPath();
      // One crack at ICE.thin turns left, up to three on the last turn.
      for (let k = 0; k <= ICE.thin - left && k < 3; k++) {
        const o = ((x * 7 + y * 13 + k * 5) % 10) / 10;
        ctx.moveTo(px + cs * (0.1 + 0.2 * o), py + cs * (0.15 + 0.25 * k));
        ctx.lineTo(px + cs * 0.5, py + cs * (0.45 + 0.1 * o));
        ctx.lineTo(px + cs * (0.9 - 0.2 * o), py + cs * (0.85 - 0.25 * k));
      }
      ctx.stroke();
    }
    ctx.restore();
  };
  // 'ignite' (oil catching), 'torch' (a goblin's torch dropping into grease), 'smoke' (fire burning out), 'spill' (oil tipped from
  // the lantern) and 'conduct' (lightning running through water) effects.
  P.surfaceFx = function (e, now) {
    const cells = e.cells || [[e.x, e.y]];
    if (e.t === 'ignite') {
      for (const [x, y] of cells) {
        this.flashes.push({ x, y, r: 0.8, colour: '#ff8a3a', t0: now, dur: 600 });
        this.burst(x, y, '#ffb347', 6, now, 0.9);
      }
    } else if (e.t === 'torch') {
      // A tallow torch tumbling into grease: a few sparks where it lands.
      for (const [x, y] of cells) this.burst(x, y, '#ffd27a', 4, now, 0.4);
    } else if (e.t === 'spill') {
      for (const [x, y] of cells) this.burst(x, y, '#c8a050', 5, now, 0.5);
    } else if (e.t === 'conduct') {
      // Lightning running through water: a cold flicker on every wet cell it reached.
      for (const [x, y] of cells) this.flashes.push({ x, y, r: 0.7, colour: '#bfe6ff', t0: now, dur: 380 });
    } else if (e.t === 'freeze') {
      // Water freezing: a pale flash and a scatter of frost on every cell.
      for (const [x, y] of cells) { this.flashes.push({ x, y, r: 0.7, colour: '#d8f2ff', t0: now, dur: 700 }); this.burst(x, y, '#e8f8ff', 4, now, 0.5); }
    } else if (e.t === 'thaw') {
      // Ice giving way: chips of ice and a splash (steam if fire melted it).
      for (const [x, y] of cells) this.burst(x, y, e.melt ? '#d8d4cc' : '#9fd0e8', 5, now, 0.6);
    } else for (const [x, y] of cells) this.burst(x, y, '#9a948a', 4, now, 0.4);
  };
}
