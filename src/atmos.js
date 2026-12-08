// Small, gentle visual atmosphere, drawn by the renderer once a frame after
// the light: dust in your lantern light, a living flame at the edge of it,
// shimmer on water, breathing moss, and the district's colour in the dark.
// Render-only: it reads the game and never changes it, and its randomness is
// Math.random or a hash of position and time, never the game's.
import { T } from './tiles.js';

export const ATMOS = {
  motesMin: 20, motesMax: 40,  // dust motes in the light
  moteSpeed: 0.12,             // tiles per second, roughly
  flicker: 0.03,               // +/- share of the light radius
  flickerLow: 0.06,            // ... when oil is low
  lowOil: 200, gutter: 60,
  fog: 0.06,                   // district tint in the dark
  shimmer: 0.16,               // water highlight strength
  moss: 0.07,                  // moss breathing strength
  slowFrame: 20,               // ms: above this, skip the particles
};

// District tints by ambience key, for when a district has no colour of its own.
export const TINTS = {
  drip: '#4a7fa0', tallow: '#c08a3e', canal: '#2f8f96', forge: '#c0552e',
  choir: '#8a78c8', roots: '#5f8f42', warden: '#8a2a3a',
};
const DEPTH_KEYS = [[2, 'drip'], [5, 'tallow'], [8, 'canal'], [10, 'forge'], [12, 'choir'], [14, 'roots'], [99, 'warden']];
export function tintFor(game) {
  const d = game?.district?.();
  if (d && (d.tint || d.colour || d.color)) return d.tint || d.colour || d.color;
  const depth = game?.s?.depth ?? 0;
  if (!depth) return null;
  const key = d?.ambience || DEPTH_KEYS.find(([max]) => depth <= max)[1];
  return TINTS[key] || null;
}

// Smooth 1D value noise in [-1, 1]: cosine-blended random values at whole steps.
const h1 = (n) => { let h = Math.imul(n | 0, 374761393) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1; };
export function smoothNoise(t) {
  const i = Math.floor(t), f = t - i, u = (1 - Math.cos(f * Math.PI)) / 2;
  return h1(i) * (1 - u) + h1(i + 1) * u;
}
const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return h.length === 4 ? [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

// The lantern's radius wobble at time `ms` for the given oil: a factor near 1.
// Smooth and slow normally, quicker and wider when low, with sudden dips
// (the gutter stutter) when nearly empty.
export function flickerAt(ms, oil) {
  const s = ms / 1000;
  const low = oil < ATMOS.lowOil, gut = oil < ATMOS.gutter;
  const amp = low ? ATMOS.flickerLow : ATMOS.flicker;
  let w = (smoothNoise(s * (low ? 3.2 : 1.6)) * 0.7 + smoothNoise(s * 5.3 + 40) * 0.3) * amp;
  if (gut) {
    // For about a tenth of each 0.12 s slice, chosen by hash, the flame drops.
    const slice = Math.floor(s / 0.12);
    if (h1(slice + 7) > 0.72) w -= 0.18;
  }
  return 1 + w;
}

export class Atmos {
  constructor() { this.motes = []; this.slow = 0; this.cost = 0; this.ft = null; }

  // o: { X, Y, cs, pp, light, now, dt, x0, x1, y0, y1, W, H, reduced }
  draw(ctx, g, o) {
    const t0 = performance.now();
    try { this.paint(ctx, g, o); } catch (e) { if (!this.warned) { this.warned = true; console.warn('atmos', e); } }
    this.cost = this.cost * 0.95 + (performance.now() - t0) * 0.05; // for the curious: lanternfall.r.atmos.cost
  }

  paint(ctx, g, o) {
    const lv = g.level, p = g.player, cs = o.cs;
    const calm = !!o.reduced;
    // Frames running slow (dt is in seconds): skip the particles for a while.
    this.ft = this.ft == null ? o.dt * 1000 : this.ft * 0.9 + o.dt * 100;
    if (this.ft > ATMOS.slowFrame) this.slow = 30; else if (this.slow > 0) this.slow--;
    const lit = p.lanternOn && p.oil > 0 && p.hp > 0;
    const px = o.X(o.pp.x) + cs / 2, py = o.Y(o.pp.y) + cs / 2;
    const R = (o.light + 1) * cs;

    // (5) Depth fog: the dark outside your light picks up the district's tint.
    const tint = !lv.warm && tintFor(g);
    if (tint) {
      const c = hexRgb(tint);
      const r0 = lit ? R * 1.05 : cs * 1.5;
      const gr = ctx.createRadialGradient(px, py, r0, px, py, r0 + cs * 4);
      gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(1, `rgba(${c},${ATMOS.fog})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, o.W, o.H);
    }

    // (4) Moss breathes: lit cells glow up and down slowly, in a wave.
    if (!lv.warm) {
      const s = o.now / 1000;
      for (let y = o.y0; y <= o.y1; y++) {
        for (let x = o.x0; x <= o.x1; x++) {
          const i = y * lv.w + x;
          if (!lv.lit[i] || !lv.seen[i]) continue;
          const tile = lv.tiles[i];
          if (tile === T.WALL) continue;
          const b = calm ? 0.5 : 0.5 + 0.5 * Math.sin(s * 0.9 + x * 0.35 + y * 0.22 + hash2(x, y) * 1.5);
          const a = ATMOS.moss * (tile === T.FUNGUS ? 1.4 : 0.8) * b * (g.vis[i] ? 1 : 0.5);
          if (a < 0.006) continue;
          ctx.fillStyle = `rgba(110,240,205,${a.toFixed(3)})`;
          ctx.fillRect(o.X(x), o.Y(y), cs, cs);
        }
      }
    }

    if (calm) { this.motes.length = 0; return; }

    // (3) Water shimmer: a slow highlight line drifting down each visible pool tile.
    {
      const s = o.now / 1000;
      ctx.lineWidth = Math.max(1, cs * 0.06);
      for (let y = o.y0; y <= o.y1; y++) {
        for (let x = o.x0; x <= o.x1; x++) {
          const i = y * lv.w + x;
          if (lv.tiles[i] !== T.WATER || !g.vis[i]) continue;
          const h = hash2(x, y);
          const ph = (s * 0.18 + h + x * 0.07) % 1;
          const a = ATMOS.shimmer * Math.sin(ph * Math.PI);
          const yy = o.Y(y) + cs * (0.15 + ph * 0.7);
          const xa = o.X(x) + cs * (0.1 + 0.3 * h), xb = xa + cs * (0.35 + 0.25 * Math.sin(s * 0.7 + h * 6));
          ctx.strokeStyle = `rgba(190,235,255,${a.toFixed(3)})`;
          ctx.beginPath(); ctx.moveTo(xa, yy); ctx.lineTo(xb, yy); ctx.stroke();
        }
      }
    }

    if (!lit) { this.motes.length = 0; return; }

    // (2) The flame: the edge of your light breathes in and out. A soft dark
    // ring that sits just inside the edge moves with the wobble.
    {
      const f = flickerAt(o.now, p.oil);
      const edge = R * 0.9 * f;
      const inner = Math.max(cs, edge - cs * 1.2), outer = edge + cs * 2.4;
      const dark = p.oil < ATMOS.gutter ? 0.3 : p.oil < ATMOS.lowOil ? 0.24 : 0.18;
      const k = Math.max(0, Math.min(1, (f - 0.8) / 0.4)); // a dip darkens the edge
      const a = (dark * (1.5 - k)).toFixed(3);
      const gr = ctx.createRadialGradient(px, py, inner, px, py, outer);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(0.38, `rgba(0,0,0,${a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(px - outer, py - outer, outer * 2, outer * 2);
      if (f < 0.9) { // the gutter stutter: the whole pool dims for a moment
        ctx.fillStyle = `rgba(0,0,0,${((0.9 - f) * 1.6).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(px, py, edge, 0, Math.PI * 2); ctx.fill();
      }
    }

    // (1) Dust motes, only inside the light, only on cells you can see.
    if (this.slow > 0) return;
    const rad = o.light + 0.4;
    const want = Math.round(Math.min(ATMOS.motesMax, Math.max(ATMOS.motesMin, rad * 5)));
    const spawn = (m) => {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * rad;
      m.x = p.x + Math.cos(a) * d; m.y = p.y + Math.sin(a) * d;
      const sp = ATMOS.moteSpeed * (0.4 + Math.random());
      const dir = Math.random() * Math.PI * 2;
      m.vx = Math.cos(dir) * sp; m.vy = Math.sin(dir) * sp * 0.6 - 0.03;
      m.ph = Math.random() * 6.3; m.age = 0; m.size = Math.random() < 0.25 ? 2.4 : 1.6;
      return m;
    };
    while (this.motes.length < want) this.motes.push(spawn({}));
    if (this.motes.length > want) this.motes.length = want;
    const dt = Math.min(0.05, o.dt), s = o.now / 1000;
    for (const m of this.motes) {
      m.age += dt;
      m.x += (m.vx + Math.sin(s * 0.6 + m.ph) * 0.04) * dt;
      m.y += (m.vy + Math.cos(s * 0.5 + m.ph) * 0.03) * dt;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d > rad) { spawn(m); continue; }
      const cx = Math.round(m.x), cy = Math.round(m.y);
      if (cx < 0 || cy < 0 || cx >= lv.w || cy >= lv.h || !g.vis[cy * lv.w + cx]) continue;
      const fade = Math.min(1, m.age / 1.5) * (1 - d / rad) * (0.55 + 0.45 * Math.sin(s * 1.3 + m.ph));
      if (fade <= 0.02) continue;
      ctx.fillStyle = `rgba(255,226,170,${(0.55 * fade).toFixed(3)})`;
      ctx.fillRect(o.X(m.x) + cs / 2 - m.size / 2, o.Y(m.y) + cs / 2 - m.size / 2, m.size, m.size);
    }
  }
}
