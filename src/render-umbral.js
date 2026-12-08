// Drawing umbral ground, chasms, the knock's ripple, echo shapes, unweaving
// motes and gloamglass dark. Render-only: reads the game, never changes it, and
// uses Math.random / time for its flicker (never the game's rng).
//
// installUmbralRender(Renderer) is called once at the bottom of src/render.js,
// which also calls drawUmbral (after the terrain) and drawUmbralFx (with the
// other effects) every frame, and hands 'ripple' and 'unweave' fx to umbralFx.
// Umbral tiles are never part of the cached terrain layer: that layer draws
// what lies under them (UMBRAL_LOOK: a chasm under a bridge, rock round an
// arch), and drawUmbral puts the shadow work on top while it is dark.
import { T, TILE } from './tiles.js';
import { idx, inside } from './mapgen.js';

const VIOLET = '170,140,255';
const ROCK = { bg: '#4d453c', fg: '#4d453c', g: [' '] };
const DROP = { bg: '#09080e', fg: '#2a2340', g: ['░', ' ', '░', ' ', ' '] };
// What the cached layer draws for each tile (render.js merges these into its LOOK).
export const UMBRAL_LOOK = {
  [T.CHASM]: DROP,
  [T.UMBRAL_BRIDGE]: { ...DROP },
  [T.UMBRAL_DOOR]: { ...ROCK },
  [T.UMBRAL_STAIR]: { ...ROCK },
};
const MINI = { chasm: '#120f1a', rock: '#4a4239', violet: '#6a58a8' };
// Echo shapes are grey question marks; a ring shows where the echo found them.
const ECHO_COLOUR = '200,200,210';

export function installUmbralRender(R) {
  const P = R.prototype;

  // ---------- events ----------
  P.umbralFx = function (e, now) {
    this.ripples ||= [];
    this.motes ||= [];
    if (e.t === 'ripple') {
      const maxD = e.cells.reduce((m, c) => Math.max(m, c[2]), 1);
      this.ripples.push({ x: e.x, y: e.y, cells: e.cells, maxD, t0: now, dur: 600, fade: 380, quiet: e.quiet });
    } else if (e.t === 'unweave') {
      const n = this.reduced ? 3 : e.r ? 40 : 12, spread = e.r ? e.r : 0.45;
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, d = Math.random() * spread;
        this.motes.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vx: (Math.random() - 0.5) * 0.5, vy: -0.25 - Math.random() * 0.6, age: 0, life: 0.8 + Math.random() * 0.9, t0: now + Math.random() * 120, inward: !!e.r });
      }
      if (e.r) this.darkPulses = [...(this.darkPulses || []), { x: e.x, y: e.y, r: e.r, t0: now, dur: 700 }];
    }
  };

  // ---------- the terrain pass ----------
  // Umbral tiles you know about (or can make out in the dark close by), shown
  // while no light touches them; gloamglass dark; motes drifting into chasms.
  P.drawUmbral = function (g, lv, X, Y, cs, now, view) {
    const ctx = this.ctx;
    if (this._umbralLv !== lv) { this._umbralLv = lv; this.ripples = []; this.motes = []; this.darkPulses = []; }
    const list = g.umbralList ? g.umbralList() : [];
    const { x0, x1, y0, y1 } = view;
    if (list.length) {
      const map = g.lightMap(), st = g.stats();
      const dark = !st.lit;
      const pulse = this.reduced ? 0 : 0.08 * Math.sin(now / 520);
      const hollow = new Set(lv.hollow || []);
      ctx.save();
      for (const i of list) {
        const x = i % lv.w, y = (i / lv.w) | 0;
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        if (map[i] > 0) continue; // light makes it forget itself
        const close = !!g.vis[i];
        if (!close && !hollow.has(i)) continue;
        const a = Math.max(0.2, (dark ? 0.75 : 0.45) + pulse - (close ? 0 : 0.12));
        this.umbralCell(ctx, g, lv, x, y, X(x), Y(y), cs, a, lv.tiles[i]);
      }
      ctx.restore();
    }
    // Chasms you can see: a slow fall of dust into the dark.
    if (!this.reduced) {
      const lmap = g.lightMap();
      ctx.save();
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = idx(lv, x, y), t = lv.tiles[i];
        if (!g.vis[i] || (t !== T.CHASM && !(t === T.UMBRAL_BRIDGE && lmap[i] > 0))) continue;
        const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        const f = ((now / 2600) + (h % 1000) / 1000) % 1;
        ctx.fillStyle = `rgba(${VIOLET},${(0.22 * (1 - f)).toFixed(3)})`;
        ctx.fillRect(X(x) + cs * (0.2 + ((h >> 10) % 60) / 100), Y(y) + cs * (0.1 + f * 0.8), 1.5, 1.5);
      }
      ctx.restore();
    }
    // Gloamglass: a pool of dark where light should be.
    const zones = (lv.darkZones || []).filter((z) => z.until > g.s.turn);
    for (const z of zones) {
      const px = X(z.x) + cs / 2, py = Y(z.y) + cs / 2, r = cs * (z.r + 0.7);
      const left = Math.min(1, (z.until - g.s.turn) / 3);
      const gr = ctx.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, `rgba(6,4,14,${(0.78 * left).toFixed(3)})`);
      gr.addColorStop(0.7, `rgba(14,8,30,${(0.6 * left).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(14,8,30,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
      ctx.strokeStyle = `rgba(${VIOLET},${(0.18 + (this.reduced ? 0 : 0.08 * Math.sin(now / 300))) * left})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 5]);
      ctx.beginPath(); ctx.arc(px, py, cs * (z.r + 0.5), 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  // One umbral tile in the dark: a dotted span (bridge), or the arch or stair glyph.
  P.umbralCell = function (ctx, g, lv, x, y, px, py, cs, a, t) {
    const c = `rgba(${VIOLET},${a.toFixed(3)})`;
    ctx.fillStyle = `rgba(${VIOLET},${(a * 0.12).toFixed(3)})`;
    ctx.fillRect(px + 1, py + 1, cs - 2, cs - 2);
    ctx.fillStyle = c;
    const dot = Math.max(1.5, cs * 0.07);
    if (t === T.UMBRAL_BRIDGE) {
      // Dots from the middle towards every neighbour you could step to or from.
      const mx = px + cs / 2, my = py + cs / 2;
      let any = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!inside(lv, nx, ny)) continue;
        const nt = lv.tiles[idx(lv, nx, ny)];
        if (nt === T.CHASM || !TILE[nt]?.walk) continue;
        any = true;
        for (let k = 0; k <= 2; k++) { const f = k / 2 * 0.5; ctx.fillRect(mx + dx * cs * f - dot / 2, my + dy * cs * f - dot / 2, dot, dot); }
      }
      if (!any) ctx.fillRect(mx - dot / 2, my - dot / 2, dot, dot);
      return;
    }
    // Arch and stair: a dotted outline and the glyph.
    ctx.save();
    ctx.strokeStyle = c;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.strokeRect(px + 2.5, py + 2.5, cs - 5, cs - 5);
    ctx.setLineDash([]);
    ctx.font = `700 ${Math.round(cs * 0.72)}px "JetBrains Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t === T.UMBRAL_STAIR ? '≫' : '∏', px + cs / 2, py + cs / 2 + 1);
    ctx.restore();
  };

  // ---------- the effects pass ----------
  P.drawUmbralFx = function (g, X, Y, now, dt) {
    const ctx = this.ctx, cs = this.zoom, lv = g.level;
    // The knock: rings that run out along the echo and light up what they touch.
    if (this.ripples?.length) {
      this.ripples = this.ripples.filter((r) => now - r.t0 < r.dur + r.fade);
      ctx.save();
      for (const r of this.ripples) {
        const t = (now - r.t0) / r.dur;
        if (t < 0) continue;
        const front = Math.min(1, t) * (r.maxD + 1);
        const fade = t > 1 ? Math.max(0, 1 - (now - r.t0 - r.dur) / r.fade) : 1;
        for (const [x, y, d] of r.cells) {
          if (d > front + 0.5) continue;
          const near = Math.max(0, 1 - Math.abs(front - d) / 1.6);
          const solid = !TILE[lv.tiles[idx(lv, x, y)]]?.walk || lv.tiles[idx(lv, x, y)] === T.DOOR;
          const um = !!TILE[lv.tiles[idx(lv, x, y)]]?.umbral;
          const base = (solid ? 0.16 : 0.05) * (1 - d / (r.maxD + 2));
          const al = (base + near * (solid ? 0.5 : 0.22)) * fade * (r.quiet ? 0.7 : 1);
          if (al < 0.01) continue;
          const col = um ? VIOLET : '220,214,255';
          if (solid || um) {
            ctx.strokeStyle = `rgba(${col},${al.toFixed(3)})`;
            ctx.lineWidth = um ? 2 : 1.25;
            ctx.strokeRect(X(x) + 2, Y(y) + 2, cs - 4, cs - 4);
          } else {
            ctx.fillStyle = `rgba(${col},${(al * 0.6).toFixed(3)})`;
            ctx.fillRect(X(x) + cs * 0.3, Y(y) + cs * 0.3, cs * 0.4, cs * 0.4);
          }
        }
        // The rap itself: a small bright ring at the lantern.
        if (t < 0.5) {
          ctx.strokeStyle = `rgba(255,240,200,${(0.7 * (1 - t * 2)).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(X(r.x) + cs / 2, Y(r.y) + cs / 2, cs * (0.4 + t * 1.6), 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.restore();
    }
    // Echo shapes: what the knock touched, as size and nothing else.
    const shapes = g.echoShapes ? g.echoShapes() : [];
    if (shapes.length) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const a = this.reduced ? 0.7 : 0.55 + 0.2 * Math.sin(now / 240);
      for (const q of shapes) {
        const px = X(q.x) + cs / 2, py = Y(q.y) + cs / 2;
        ctx.strokeStyle = `rgba(${ECHO_COLOUR},${(a * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(px, py, cs * 0.5 * q.scale + 2, 0, Math.PI * 2); ctx.stroke();
        ctx.font = `800 ${Math.round(cs * 0.8 * q.scale)}px "JetBrains Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace`;
        ctx.fillStyle = `rgba(0,0,0,${(a * 0.6).toFixed(3)})`;
        ctx.fillText('?', px + 1.5, py + 2.5);
        ctx.fillStyle = `rgba(${ECHO_COLOUR},${a.toFixed(3)})`;
        ctx.fillText('?', px, py + 1);
      }
      ctx.restore();
    }
    // Shard bursts: dark rushing in.
    if (this.darkPulses?.length) {
      this.darkPulses = this.darkPulses.filter((d) => now - d.t0 < d.dur);
      for (const d of this.darkPulses) {
        const t = (now - d.t0) / d.dur;
        ctx.strokeStyle = `rgba(${VIOLET},${(0.6 * (1 - t)).toFixed(3)})`;
        ctx.lineWidth = 3 * (1 - t) + 1;
        ctx.beginPath(); ctx.arc(X(d.x) + cs / 2, Y(d.y) + cs / 2, cs * (d.r + 1) * (1 - t * 0.85), 0, Math.PI * 2); ctx.stroke();
      }
    }
    // Unweaving: violet motes lifting off.
    if (this.motes?.length) {
      for (const m of this.motes) {
        if (now < m.t0) continue;
        m.age += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.vx *= 0.98;
        const a = Math.max(0, 1 - m.age / m.life);
        if (a <= 0) continue;
        ctx.fillStyle = `rgba(${VIOLET},${(0.85 * a).toFixed(3)})`;
        const s = 1.5 + a * 1.5;
        ctx.fillRect(X(m.x) + cs / 2 - s / 2, Y(m.y) + cs / 2 - s / 2, s, s);
      }
      this.motes = this.motes.filter((m) => m.age < m.life);
    }
  };

  // ---------- the minimap ----------
  // Umbral tiles you haven't found show as what is under them; found ones in violet.
  const mini = P.minimap;
  P.minimap = function (canvas) {
    mini.call(this, canvas);
    const g = this.g;
    if (!g || !g.level || !g.umbralList) return;
    const lv = g.level, c = canvas.getContext('2d');
    const s = Math.max(1, Math.floor(canvas.width / lv.w));
    const hollow = new Set(lv.hollow || []);
    for (let i = 0; i < lv.tiles.length; i++) {
      const t = lv.tiles[i];
      if (t !== T.CHASM && !TILE[t]?.umbral) continue;
      if (!lv.seen[i] && !hollow.has(i)) continue;
      c.fillStyle = hollow.has(i) ? MINI.violet : t === T.UMBRAL_DOOR || t === T.UMBRAL_STAIR ? MINI.rock : MINI.chasm;
      c.fillRect((i % lv.w) * s, ((i / lv.w) | 0) * s, s, s);
    }
    const p = g.player;
    c.fillStyle = '#fff'; c.fillRect(p.x * s - 1, p.y * s - 1, s + 2, s + 2);
  };
}
