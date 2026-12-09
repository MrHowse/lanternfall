// Drawing for tells and callouts (render only; the engine side is src/tells.js).
// installTellsRender(Renderer) adds these methods to the renderer:
//   tellFx(e, now)          fx 'callout', 'tell' and 'tellHit' from the game
//   hitstopTick(now)        freezes animation for a moment after a big callout
//   drawTells(g, X, Y, cs, now)       the pulsing hatch over cells about to be hit
//   drawTellMarks(g, X, Y, cs, now)   a countdown disc over a monster winding up, a shield over a shield wall
//   drawCallouts(X, Y, cs, now)       the words that pop over the map
import { idx } from './mapgen.js';

const FONT = '"JetBrains Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
// How long a callout lives, and how long the hitstop after a tier 2 or 3 callout lasts.
export const CALLOUT_MS = 900;
export const HITSTOP_MS = 60;
export const PULSE_ALPHA = 0.12;
const TIER_SIZE = [0, 0.5, 0.68, 0.86];

const rgbOf = (h) => {
  const n = parseInt(String(h || '#ffffff').slice(1), 16);
  return String(h).length === 4 ? [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export function installTellsRender(Renderer) {
  const P = Renderer.prototype;

  P.tellFx = function tellFx(e, now) {
    switch (e.t) {
      case 'callout': {
        (this.callouts ||= []).push({ x: e.x, y: e.y, text: e.text, colour: e.colour || '#ffffff', tier: e.tier || 1, t0: now });
        if (this.callouts.length > 12) this.callouts.splice(0, this.callouts.length - 12);
        if (e.tier >= 2 && !this.reduced) this.hitstopUntil = Math.max(this.hitstopUntil || 0, now + HITSTOP_MS);
        if (e.tier >= 3) (this.screens ||= []).push({ colour: rgbOf(e.colour).join(','), peak: PULSE_ALPHA, t0: now, dur: 450, mode: 'fade' });
        break;
      }
      case 'tell':
        // The wind-up: a ring tightening on the monster.
        if (e.seen !== false) (this.rings ||= []).push({ x: e.x, y: e.y, colour: e.colour || '#ff6a3a', maxR: 1.4, dur: 420, t0: now, width: 2 });
        break;
      case 'tellHit':
        // The blow: dust kicked up along the cells, and a jolt if it caught you.
        // A blow you were never shown and that missed you is not drawn at all.
        if (e.seen === false && !e.hitP) break;
        for (const [x, y] of e.cells || []) if (Math.random() < 0.5) this.burst(x, y, e.colour || '#ff6a3a', 3, now, 0.7);
        this.shake = Math.max(this.shake, e.hitP ? 8 : 3);
        break;
    }
  };

  // While a hitstop holds, everything that animates by time is pushed forward
  // by the frame's length, and this.last keeps up so the next dt is ~0.
  P.hitstopTick = function hitstopTick(now) {
    const until = this.hitstopUntil || 0;
    if (!until) return;
    if (now >= until) { this.hitstopUntil = 0; return; }
    const d = Math.max(0, now - this.last);
    for (const list of [this.floats, this.flashes, this.projs, this.beams, this.rings, this.callouts]) for (const f of list || []) f.t0 += d;
    for (const b of this.bumps?.values?.() || []) b.t0 += d;
    this.last = now;
  };

  P.drawTells = function drawTells(g, X, Y, cs, now) {
    const tells = g.activeTells ? g.activeTells() : [];
    if (!tells.length) return;
    const ctx = this.ctx, lv = g.level;
    // 2 Hz between 0.25 and 0.45 (steady 0.35 with reduced motion).
    const a = this.reduced ? 0.35 : 0.35 + 0.1 * Math.sin((now / 1000) * Math.PI * 4);
    const step = Math.max(4, cs / 4);
    ctx.save();
    for (const { cells, tell, due } of tells) {
      const c = rgbOf(tell.colour || '#ff6a3a').join(',');
      // A blow still more than a turn away is drawn fainter.
      const far = due - g.s.turn > 1 ? 0.6 : 1;
      for (const [x, y] of cells) {
        if (!lv.seen[idx(lv, x, y)]) continue;
        const px = X(x), py = Y(y);
        ctx.fillStyle = `rgba(${c},${0.12 * far})`;
        ctx.fillRect(px, py, cs, cs);
        ctx.save();
        ctx.beginPath(); ctx.rect(px, py, cs, cs); ctx.clip();
        ctx.strokeStyle = `rgba(${c},${a * far})`;
        ctx.lineWidth = Math.max(1.5, cs / 12);
        ctx.beginPath();
        const off = this.reduced ? 0 : ((now / 60) % step);
        for (let k = -cs; k < cs * 2; k += step) { ctx.moveTo(px + k + off, py); ctx.lineTo(px + k + off - cs, py + cs); }
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = `rgba(${c},${0.5 * far})`; ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cs - 1, cs - 1);
      }
    }
    ctx.restore();
  };

  // The mark over a monster winding up: a disc in the tell's colour with the
  // turns left before the blow lands, drawn where the awareness badge sits (it
  // covers the hunting '!', so a winding-up monster wears one mark, not two).
  // A raised shield wall gets a small shield in the same place.
  P.drawTellMarks = function drawTellMarks(g, X, Y, cs, now) {
    const tells = g.activeTells ? g.activeTells() : [];
    const guards = (g.s.monsters || []).filter((m) => m.guard && m.hp > 0 && g.canSee(m));
    if (!tells.length && !guards.length) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const { m, tell, due } of tells) {
      if (!g.canSee(m)) continue; // the hatch stays; the monster's mark does not give it away
      const q = this.pos(m, 0);
      const s = this.reduced ? 1 : 1 + 0.12 * Math.sin((now / 1000) * Math.PI * 4);
      const bx = X(q.x) + cs * 0.84, by = Y(q.y) + cs * 0.18, r = cs * 0.27 * s;
      ctx.fillStyle = 'rgba(8,10,12,.9)';
      ctx.beginPath(); ctx.arc(bx, by, r + 2, 0, 7); ctx.fill();
      ctx.fillStyle = tell.colour || '#ff6a3a';
      ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#120a08';
      ctx.font = `900 ${Math.round(cs * 0.4 * s)}px ${FONT}`;
      ctx.fillText(String(Math.max(1, due - g.s.turn)), bx, by + 1);
    }
    for (const m of guards) {
      const q = this.pos(m, 0);
      const bx = X(q.x) + cs * 0.84, by = Y(q.y) + cs * 0.18, w = cs * 0.22, h = cs * 0.26;
      ctx.fillStyle = 'rgba(8,10,12,.9)';
      ctx.beginPath(); ctx.arc(bx, by, cs * 0.25, 0, 7); ctx.fill();
      // A heater shield: flat top, curving to a point.
      ctx.beginPath();
      ctx.moveTo(bx - w / 2, by - h / 2); ctx.lineTo(bx + w / 2, by - h / 2);
      ctx.quadraticCurveTo(bx + w / 2, by + h * 0.2, bx, by + h / 2);
      ctx.quadraticCurveTo(bx - w / 2, by + h * 0.2, bx - w / 2, by - h / 2);
      ctx.fillStyle = '#d8c8a8'; ctx.fill();
      ctx.strokeStyle = '#5a4a32'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
  };

  P.drawCallouts = function drawCallouts(X, Y, cs, now) {
    if (!this.callouts?.length) return;
    this.callouts = this.callouts.filter((c) => now - c.t0 < CALLOUT_MS);
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // A callout that would overprint one already up (the same cell, or a neighbour:
    // each label is wider than a tile) is lifted above it, a line at a time. The lift
    // is worked out once, on its first frame, so nothing jumps about afterwards
    // (every callout rises at the same speed, so they stay apart).
    const drawn = [];
    for (const c of this.callouts) {
      const t = (now - c.t0) / CALLOUT_MS; if (t < 0) continue;
      const pop = this.reduced ? 1 : t < 0.17 ? 1.3 - 0.3 * (t / 0.17) : 1;
      const size = Math.round(cs * TIER_SIZE[c.tier] * pop);
      ctx.font = `900 ${size}px ${FONT}`;
      const px = X(c.x) + cs / 2, rise = this.reduced ? 0 : cs * 0.8 * t;
      const w = (ctx.measureText(c.text).width || c.text.length * size * 0.6) / pop + 6, h = cs * TIER_SIZE[c.tier] + 3;
      if (c.lift == null || c.cs !== cs) {
        c.lift = 0; c.cs = cs;
        for (let k = 0; k < 8; k++) {
          const y = Y(c.y) - cs * 0.35 - c.lift - rise;
          const hit = drawn.find((o) => Math.abs(o.x - px) * 2 < o.w + w && Math.abs(o.y - y) * 2 < o.h + h);
          if (!hit) break;
          c.lift += y - (hit.y - (hit.h + h) / 2);
        }
      }
      const py = Y(c.y) - cs * 0.35 - c.lift - rise;
      drawn.push({ x: px, y: py, w, h });
      ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineJoin = 'round';
      ctx.strokeText(c.text, px, py);
      ctx.fillStyle = c.colour; ctx.fillText(c.text, px, py);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };
}
