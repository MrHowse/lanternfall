// Canvas renderer: glyphs on a lit grid, with smooth movement, lantern
// flicker, floating numbers, particles and projectiles. Reads the game state;
// never changes it.
import { T, TILE } from './tiles.js';
import { idx, inside } from './mapgen.js';
import { LANTERN_GLYPH, LANTERN_COLOUR } from './lantern.js';
import { districtLook, districtMoss, districtTint } from './districts.js';
import { Atmos } from './atmos.js';
import { installUmbralRender, UMBRAL_LOOK } from './render-umbral.js';
import { photicGlow, photicMark } from './render-photic.js';
import { installTellsRender } from './render-tells.js';
import { installBubbleRender } from './render-bubble.js';
import { installLandmarksRender } from './render-landmarks.js';
import { installLampsRender } from './render-lamps.js';
import { installStallsRender } from './render-stalls.js';
import { installSurfacesRender } from './render-surfaces.js';
import { installWorksRender } from './render-works.js';
import { installLightviewRender } from './render-lightview.js';
import { installInkRender } from './render-inkdark.js';
import { dmgFloatColour } from './data/tells.js';

const GLYPH_FONT = '"JetBrains Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
const WARM = [1.0, 0.8, 0.55];
const COOL = [0.45, 0.95, 0.85];
const MEMORY = [0.32, 0.36, 0.5];
// Lamplight in town: warm where the dungeon's moss is cool.
const LAMPLIGHT = [1.0, 0.8, 0.56];
const litColour = (lv) => (lv.warm ? LAMPLIGHT : districtMoss(lv) || COOL);
const litStrength = (lv) => (lv.warm ? 0.98 : 0.62);

const hexRgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return h.length === 4
    ? [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17]
    : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
// A lit colour: each channel times 1.15, capped at 255.
const rgb3 = (r, g, b) => `rgb(${Math.min(255, r * 1.15) | 0},${Math.min(255, g * 1.15) | 0},${Math.min(255, b * 1.15) | 0})`;
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// A spotted trap's glyph, by kind: darts fly up from the plate, a wire hooked
// across, fumes curling, a flagstone cracked corner to corner.
export const TRAP_GLYPHS = { dart: '^', alarm: '¬', gas: '∞', collapse: '╳' };

// Base look of each terrain: background, glyph, glyph colour.
const LOOK = {
  [T.FLOOR]: { bg: '#24201c', fg: '#5c5248', g: ['·', '·', '·', '·', '·', ',', '˙', ' '] },
  [T.RUBBLE]: { bg: '#26211c', fg: '#7d6c58', g: ['%', '∴', '%'] },
  [T.DOOR]: { bg: '#2b2118', fg: '#d08f4f', g: ['+'] },
  [T.OPEN]: { bg: '#24201c', fg: '#b07a45', g: ["'"] },
  [T.STAIRS]: { bg: '#2d2818', fg: '#ffe08a', g: ['>'] },
  [T.WATER]: { bg: '#15303d', fg: '#5fb0d8', g: ['~', '≈'] },
  [T.WALL]: { bg: '#4d453c', fg: '#4d453c', g: [' '] },
  [T.PILLAR]: { bg: '#24201c', fg: '#8a7f72', g: ['●'] },
  [T.ALTAR]: { bg: '#2c2418', fg: '#ffb860', g: ['Π'], bold: true },
  [T.ALTAR_USED]: { bg: '#24201c', fg: '#6a6258', g: ['Π'], bold: true },
  [T.SHELF]: { bg: '#2e2419', fg: '#8f6c44', g: ['≡'] },
  [T.FUNGUS]: { bg: '#1b2622', fg: '#6fe0c0', g: ['"', '♣', ',', '"', '‚'] },
  // Spotted traps: each its own shape as well as its own colour (the colour-blind
  // audit, group 11g: all four were '^', and the dart plate, tripwire and cracked
  // floor look alike with red-green colour blindness). The tooltip names each one.
  [T.PLATE]: { bg: '#2a221c', fg: '#ff8a5a', g: [TRAP_GLYPHS.dart], bold: true },
  [T.WIRE]: { bg: '#26221a', fg: '#e8d27a', g: [TRAP_GLYPHS.alarm], bold: true },
  [T.VENT]: { bg: '#241f2a', fg: '#b48cff', g: [TRAP_GLYPHS.gas], bold: true },
  [T.CRACK]: { bg: '#1e1a17', fg: '#c9a27a', g: [TRAP_GLYPHS.collapse], bold: true },
  [T.UPSTAIRS]: { bg: '#1f2a26', fg: '#a8f0d0', g: ['<'], bold: true },
  // The town.
  [T.PAVE]: { bg: '#3a3128', fg: '#86725a', g: ['·', '·', '·', ' ', '∙', ' '] },
  [T.HOUSE]: { bg: '#4b3528', fg: '#5e4332', g: ['▒'] },
  [T.SHOP]: { bg: '#3a2a18', fg: '#ffb860', g: ['+'], bold: true },
  [T.LAMP]: { bg: '#3a3128', fg: '#ffe2a0', g: ['‡'], bold: true },
};
// The awareness badge over a monster: [glyph, colour].
const BADGE = { asleep: ['z', 'rgba(190,210,255,.9)'], investigating: ['?', '#ffc24d'], hunting: ['!', '#ff5a4a'], peace: ['~', '#9fe0b8'] }; // peace: the Remnants (src/remnants.js)
const TRAP_KIND = Object.fromEntries(Object.entries(TILE).filter(([, v]) => v.trap).map(([k, v]) => [k, v.trap]));
const TRAP_FX = { dart: '#ff8a5a', alarm: '#e8d27a', gas: '#b48cff', collapse: '#c9a27a' };
Object.assign(LOOK, UMBRAL_LOOK); // w2-umbral: what lies under umbral ground (src/render-umbral.js)
// Tiles with no look here (added by packs and mods) use their TILE glyph and colour.
for (const k in TILE) if (!LOOK[k] && TILE[k].glyph) LOOK[k] = { bg: TILE[k].bg || '#24201c', fg: TILE[k].colour || '#b0a898', g: [TILE[k].glyph], bold: !!TILE[k].bold };
for (const k in LOOK) { LOOK[k].bgc = hexRgb(LOOK[k].bg); LOOK[k].fgc = hexRgb(LOOK[k].fg); }
export { LOOK }; // read by tools/test-cvd.mjs (no two terrains alike to a colour-blind eye)

// Where an off-screen danger's arrow goes (group 11e). cam: the cell at the
// middle of the view; half: [hx, hy], how far the arrows may sit from it, in
// cells; target: { x, y }; view: [vx, vy], how far from cam a cell is still
// wholly on screen, in cells (defaults to half). Returns null when the target
// is within view of cam (on screen), else the point on the half box's border on
// the line from cam to the target, with the line's angle in radians (0 east,
// PI/2 south). view should be at least half, so that point lies between them.
export function edgePoint(cam, half, target, view = half) {
  const dx = target.x - cam.x, dy = target.y - cam.y, [hx, hy] = half;
  if (Math.abs(dx) <= view[0] && Math.abs(dy) <= view[1]) return null;
  const t = Math.min(dx ? hx / Math.abs(dx) : Infinity, dy ? hy / Math.abs(dy) : Infinity);
  return { x: cam.x + dx * t, y: cam.y + dy * t, angle: Math.atan2(dy, dx) };
}

// The middle of the part of the view nothing covers (group 14): inset is
// { top, right, bottom, left } in CSS pixels hidden under the phone's HP strip
// (and, later, the move pad). Returns { dx, dy, hw, hh } in cells: how far that
// middle lies from the canvas's middle, and the half size of the clear box.
export function insetBox(W, H, cs, inset) {
  const t = Math.max(0, inset?.top || 0), r = Math.max(0, inset?.right || 0), b = Math.max(0, inset?.bottom || 0), l = Math.max(0, inset?.left || 0);
  // Never let the insets eat more than half the view: what is left must still show you.
  const k = Math.min(1, (W * 0.5) / Math.max(1, l + r), (H * 0.5) / Math.max(1, t + b));
  return { dx: ((l - r) * k) / 2 / cs, dy: ((t - b) * k) / 2 / cs, hw: (W - (l + r) * k) / 2 / cs, hh: (H - (t + b) * k) / 2 / cs };
}

// Draw the terrain straight to the screen, not through the cached layer, when
// fewer than this many cells show (a phone): direct drawing is cheap there, and
// copying a whole-level layer every frame is not (audit: 11-14 ms a frame at
// iPhone 15 size in Chromium).
export const DIRECT_CELLS = 700;
export const directTerrain = (W, H, cs) => (W * H) / (cs * cs) < DIRECT_CELLS;

export class Renderer {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.zoom = 26;
    this.disp = new Map();
    this.bumps = new Map();
    this.floats = [];
    this.parts = [];
    this.projs = [];
    this.beams = [];
    this.flashes = [];
    this.shake = 0;
    this.cam = null;
    this.pan = { x: 0, y: 0 }; // looked around by touch (panBy)
    this.hover = null;
    this.hoverPath = null;
    this.target = null;
    this.highlight = null;
    this.last = performance.now();
    // Follow the system's reduced-motion setting, also when it changes mid-game.
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.reduced = !!mq?.matches;
    mq?.addEventListener?.('change', (e) => { this.reduced = e.matches; });
    // Web fonts may arrive after the first frames: redraw the cached terrain then.
    this.fontsV = 0;
    document.fonts?.addEventListener?.('loadingdone', () => { this.fontsV++; });
    document.fonts?.ready?.then(() => { this.fontsV++; });
    this.layer = null;
    this.inset = { top: 0, right: 0, bottom: 0, left: 0 }; // set by src/ui-touch.js on a phone
    this.resize();
  }

  // Where the camera looks: at you, leaning towards the nearest danger in sight
  // when it would otherwise be off the edge of the map view (so a monster that
  // stops auto-explore is on screen), but never so far that you leave the view.
  // On a phone the view's clear box (insetBox) is what counts: you sit in its
  // middle, not under the HP strip. A view dragged by a finger (panBy) is aimed that far off.
  camAim(g, pp, cs) {
    const box = insetBox(this.W, this.H, cs, this.inset);
    const aim = { x: pp.x, y: pp.y };
    const out = () => ({ x: aim.x - box.dx + (this.pan?.x || 0), y: aim.y - box.dy + (this.pan?.y || 0) });
    let list = [];
    try { list = g.dangers?.() || []; } catch { list = []; }
    this.dangerList = list; // kept for the edge arrows (drawEdgeDangers), the same frame
    if (!list.length) return out();
    const p = g.player;
    const m = list.reduce((a, b) => (Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)) < Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) ? b : a));
    const half = [box.hw - 1.5, box.hh - 1.5];
    for (const [k, h] of [['x', half[0]], ['y', half[1]]]) {
      if (h <= 2) continue;
      const d = m[k] - pp[k], over = Math.abs(d) - h;
      if (over > 0) aim[k] += Math.sign(d) * Math.min(over, h - 0.5);
    }
    return out();
  }

  // Look around by touch (src/ui-touchctl.js): the view moves dx, dy cells at once, following the finger
  // without the glide, never further past the level's edge than it already is (on a phone the resting
  // camera can sit past it, offset by the clear box: a drag there moves the way the finger goes, or not at all).
  // The next move sets pan back to 0 and the camera glides home.
  panBy(dx, dy) {
    const lv = this.g?.level; if (!lv || !this.cam) return;
    const lim = (v, d, n) => Math.max(Math.min(0, v), Math.min(Math.max(n - 1, v), v + d)) - v;
    const x = lim(this.cam.x, dx, lv.w), y = lim(this.cam.y, dy, lv.h);
    this.cam.x += x; this.cam.y += y; this.pan.x += x; this.pan.y += y;
  }

  setGame(g) { this.g = g; this.disp.clear(); this.cam = null; this.pan = { x: 0, y: 0 }; this.bubble = null; this.floats = []; this.parts = []; this.projs = []; this.beams = []; }

  resize() {
    const r = this.c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.W = Math.max(100, r.width);
    this.H = Math.max(100, r.height);
    this.c.width = Math.round(this.W * dpr);
    this.c.height = Math.round(this.H * dpr);
  }

  // Screen pixel -> map cell.
  cellAt(px, py) {
    if (!this.cam) return null;
    const cs = this.zoom;
    const x = Math.floor((px - this.W / 2) / cs + this.cam.x + 0.5);
    const y = Math.floor((py - this.H / 2) / cs + this.cam.y + 0.5);
    return { x, y };
  }

  // ---------- events from the game ----------
  consume(fx) {
    const now = performance.now();
    const hasProj = fx.some((e) => e.t === 'proj');
    const delay = hasProj ? 140 : 0;
    for (const e of fx) {
      // A blow, miss, heal or death out of your sight (the engine marks it hidden) is not
      // drawn, nor what such a death sets off (a burst's splash, a glow, a dropped torch, the grease it lights).
      if (e.hidden && (e.t === 'dmg' || e.t === 'miss' || e.t === 'heal' || e.t === 'death' || e.t === 'splash' || e.t === 'radiance' || e.t === 'kindle' || e.t === 'torch' || e.t === 'ignite')) continue;
      switch (e.t) {
        case 'bump': this.bumps.set(e.id, { dx: e.dx, dy: e.dy, t0: now }); break;
        case 'dmg': {
          // Damage to you stays red; its kind shows in the outline and the burst (11d).
          const c = dmgFloatColour(e);
          this.floats.push({ x: e.x, y: e.y, text: String(e.n), colour: c.fill, edge: c.edge, size: e.crit ? 1.25 : 1, t0: now + delay, dur: 900 });
          this.burst(e.x, e.y, c.burst, e.crit ? 14 : 7, now + delay);
          if (e.player) this.shake = Math.min(9, 2 + e.n * 0.8);
          break;
        }
        case 'miss': this.floats.push({ x: e.x, y: e.y, text: 'miss', colour: '#8f8a80', size: 0.7, t0: now + delay, dur: 700 }); break;
        case 'heal': this.floats.push({ x: e.x, y: e.y, text: '+' + e.n, colour: '#7dff9a', size: 1, t0: now, dur: 900 }); break;
        case 'death': this.burst(e.x, e.y, e.colour || '#ff4d4d', 22, now + delay, 1.6); break;
        case 'proj': this.projs.push({ ...e, t0: now, dur: 60 + 22 * Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]) }); break;
        case 'splash': this.flashes.push({ x: e.x, y: e.y, r: e.r + 0.5, colour: e.colour, t0: now + delay, dur: 500 }); this.burst(e.x, e.y, e.colour, 26, now + delay, 2); break;
        case 'bolt': this.flashes.push({ x: e.x, y: e.y, r: 1.2, colour: '#bfe6ff', t0: now, dur: 350, bolt: true }); this.burst(e.x, e.y, '#dff2ff', 10, now); break;
        case 'pickup': this.burst(e.x, e.y, e.colour || '#ffd34d', 8, now, 0.7); break;
        case 'levelup': this.flashes.push({ x: e.x, y: e.y, r: 3, colour: '#ffe9a8', t0: now, dur: 900 }); this.floats.push({ x: e.x, y: e.y - 0.4, text: 'Level up!', colour: '#ffe9a8', size: 1, t0: now, dur: 1500 }); break;
        case 'drain': this.burst(e.x, e.y, '#ffd27a', 12, now); break;
        case 'summon': this.flashes.push({ x: e.x, y: e.y, r: 1, colour: '#b9a8ff', t0: now, dur: 500 }); break;
        case 'radiance': this.flashes.push({ x: e.x, y: e.y, r: e.r, colour: '#c9fff0', t0: now, dur: 900 }); break;
        case 'blink':
          this.burst(e.from[0], e.from[1], '#b9a8ff', 16, now + (e.id ? delay : 0));
          if (e.id) { this.flashes.push({ x: e.to[0], y: e.to[1], r: 1, colour: '#b9a8ff', t0: now + delay, dur: 500 }); }
          this.disp.delete(e.id || 0);
          break;
        case 'beam': {
          // A ray from the caster along a path: a soft glow plus a bright core, fading out.
          this.beams.push({ ...e, t0: now, dur: e.jag ? 420 : 520 });
          const end = e.path[e.path.length - 1];
          if (end) this.burst(end[0], end[1], e.colour, 8, now, 0.8);
          if (e.jag) this.shake = Math.max(this.shake, 3);
          break;
        }
        // Lantern arts (src/lanternarts.js): a white bloom over your light, and a pale beam.
        case 'flash': this.flashes.push({ x: e.x, y: e.y, r: e.r + 0.5, colour: '#ffffff', t0: now, dur: 450 }); this.burst(e.x, e.y, '#fffbe8', 16, now, 1.4); break;
        case 'lance': this.beams.push({ ...e, t0: now, dur: 520 }); { const end = e.path[e.path.length - 1]; if (end) this.burst(end[0], end[1], e.colour, 6, now, 0.7); } break;
        case 'dust': for (const [x, y] of e.cells) this.burst(x, y, '#a08a6a', 5, now + 60, 0.6); this.shake = Math.max(this.shake, 4); break;
        // Magic and the Chapel, item 1 (src/magic.js): the Wickwright's spells.
        case 'emberDart': this.burst(e.x, e.y, '#ff9a3a', 10, now + 80, 0.8); break;
        case 'ward': this.flashes.push({ x: e.x, y: e.y, r: 1.3, colour: '#ffd27a', t0: now, dur: 800 }); break;
        case 'wardBreak': this.burst(e.x, e.y, '#ffd27a', 12, now, 1); break;
        case 'veil': this.flashes.push({ x: e.x, y: e.y, r: (e.r || 5) + 0.5, colour: '#2a2040', t0: now, dur: 900 }); this.burst(e.x, e.y, '#6a5a9a', 18, now, 1.4); break;
        case 'mote': this.flashes.push({ x: e.x, y: e.y, r: 1.2, colour: '#ffe9a8', t0: now, dur: 700 }); this.burst(e.x, e.y, '#fff4c8', 6, now, 0.5); break;
        case 'tallowMend': this.burst(e.x, e.y, '#9ae05a', 10, now, 0.7); this.flashes.push({ x: e.x, y: e.y, r: 1, colour: '#ffd27a', t0: now, dur: 600 }); break;
        case 'drinkFlame': for (const [x, y] of e.cells || []) this.burst(x, y, '#ffb347', 6, now, 0.6); this.flashes.push({ x: e.x, y: e.y, r: 1.2, colour: '#ffb347', t0: now + 120, dur: 600 }); break;
        case 'strew': for (const [x, y] of e.cells || [[e.x, e.y]]) this.burst(x, y, '#ff7a2a', 5, now, 0.7); break;
        case 'sear': this.beams.push({ ...e, t0: now, dur: 560 }); { const end = e.path[e.path.length - 1]; if (end) this.burst(end[0], end[1], e.colour, 10, now, 0.9); } break;
        case 'flicker': this.flashes.push({ x: e.x, y: e.y, r: 1, colour: '#ffe08a', t0: now, dur: 500 }); break;
        // Magic and the Chapel, item 2 (src/faith.js): prayers and devotion.
        case 'pray': this.burst(e.x, e.y, '#fff1a8', 4, now, 0.4); break;
        case 'devotion': this.burst(e.x, e.y, '#fff8e0', 6, now, 0.5); break;
        case 'votive': this.flashes.push({ x: e.x, y: e.y, r: 1.5, colour: '#fff1a8', t0: now, dur: 800 }); this.burst(e.x, e.y, '#ffd27a', 6, now, 0.5); break;
        case 'turnDark': this.flashes.push({ x: e.x, y: e.y, r: (e.r || 6) + 0.5, colour: '#fff1a8', t0: now, dur: 700 }); break;
        case 'mercy': this.burst(e.x, e.y, '#ffe9c0', 10, now, 0.6); this.flashes.push({ x: e.x, y: e.y, r: 1, colour: '#fff1a8', t0: now, dur: 700 }); break;
        case 'blessBlade': this.burst(e.x, e.y, '#ffe08a', 8, now, 0.5); break;
        case 'rebuke': this.burst(e.x, e.y, '#fff4c8', 10, now + 80, 0.8); break;
        case 'hallowRing': this.flashes.push({ x: e.x, y: e.y, r: (e.r || 3) + 0.5, colour: '#fff1a8', t0: now, dur: 1400 }); break;
        case 'stillFlame': this.flashes.push({ x: e.x, y: e.y, r: 1, colour: '#ffd27a', t0: now, dur: 900 }); break;
        case 'candleWay': this.burst(e.x, e.y, '#ffb347', 8, now, 0.6); break;
        case 'vigil': this.flashes.push({ x: e.x, y: e.y, r: 1.5, colour: '#fff8e0', t0: now, dur: 1200 }); break;
        case 'vigilSave': this.flashes.push({ x: e.x, y: e.y, r: 3, colour: '#fff8e0', t0: now, dur: 1400 }); this.burst(e.x, e.y, '#ffffff', 16, now, 1.2); break;
        case 'hallowLamp': this.burst(e.x, e.y, '#ffd27a', 14, now, 1); break;
        case 'prayShrug': this.burst(e.x, e.y, '#2a2040', 12, now, 1); break;
        case 'vigilKeep': break; // in town, behind the shop sheet: heard, not seen
        // Magic and the Chapel, item 3: Ama's blessing (in town, or the Lit Path at a lamp), and its end.
        case 'blessing': this.flashes.push({ x: e.x, y: e.y, r: 1.5, colour: '#fff1a8', t0: now, dur: 700 }); this.burst(e.x, e.y, '#fff8e0', 8, now, 0.6); break;
        case 'blessingEnd': this.burst(e.x, e.y, '#fff1a8', 4, now, 0.4); break;
        // Magic and the Chapel, item 4: a reliquary opened, the censer's smoke, the Finger's bite, a held relic waking or cold.
        case 'reliquary': this.flashes.push({ x: e.x, y: e.y, r: 1.5, colour: '#fff1a8', t0: now, dur: 1000 }); this.burst(e.x, e.y, '#d8c890', 12, now, 0.8); break;
        case 'censer': this.flashes.push({ x: e.x, y: e.y, r: (e.r || 4) + 0.5, colour: '#e8e0c8', t0: now, dur: 900 }); this.burst(e.x, e.y, '#cfc6b0', 16, now, 1.2); break;
        case 'fingerBite': this.burst(e.x, e.y, '#fff4c8', 6, now, 0.5); break;
        case 'relicWake': this.burst(e.x, e.y, '#ffe08a', 5, now, 0.4); break;
        case 'relicCold': this.burst(e.x, e.y, '#7a6a4a', 4, now, 0.4); break;
        case 'learn': this.flashes.push({ x: e.x, y: e.y, r: 2, colour: '#ffd27a', t0: now, dur: 900 }); this.burst(e.x, e.y, '#ffe9a8', 10, now, 0.6); break;
        case 'win': this.flashes.push({ x: e.x, y: e.y, r: 12, colour: '#fff1a8', t0: now, dur: 2500 }); break;
        // A new map: drop effects still queued for the old one (a fall's damage number, say).
        case 'level': this.disp.clear(); this.cam = null; this.pan = { x: 0, y: 0 }; this.bubble = null; this.floats = []; this.parts = []; this.flashes = []; this.projs = []; this.beams = []; break;
        case 'spot': this.flashes.push({ x: e.x, y: e.y, r: 0.6, colour: '#ffb860', t0: now, dur: 600 }); break;
        case 'trap': this.flashes.push({ x: e.x, y: e.y, r: 1.5, colour: TRAP_FX[e.kind] || '#ff8a5a', t0: now, dur: 700 }); this.burst(e.x, e.y, TRAP_FX[e.kind] || '#ff8a5a', 18, now, 1.3); break;
        case 'noise': if (this.g?.vis?.[idx(this.g.level, e.x, e.y)] || Math.hypot(e.x - this.g.player.x, e.y - this.g.player.y) <= 8) (this.rings ||= []).push({ x: e.x, y: e.y, colour: '#d8cfb8', maxR: e.r, dur: 650 + e.r * 40, t0: now, width: 1.5 }); break;
        case 'kindle': this.flashes.push({ x: e.x, y: e.y, r: 2, colour: '#ffd27a', t0: now, dur: 700 }); this.burst(e.x, e.y, '#ffd27a', 10, now, 0.6); break;
        // Kept lamps (src/kept.js): a kept lamp found burning glows warm; one topped up flares.
        case 'lampKept': this.flashes.push({ x: e.x, y: e.y, r: 3, colour: '#ffd27a', t0: now, dur: 1100 }); break;
        case 'lampTend': this.flashes.push({ x: e.x, y: e.y, r: 3, colour: '#ffe9a8', t0: now, dur: 900 }); this.burst(e.x, e.y, '#ffd27a', 14, now, 0.8); break;
        case 'callout': case 'tell': case 'tellHit': this.tellFx(e, now); break; // src/render-tells.js
        case 'boon': this.flashes.push({ x: e.x, y: e.y, r: 4, colour: '#ffe9a8', t0: now, dur: 1200 }); this.burst(e.x, e.y, '#ffb860', 24, now, 1.2); break;
        case 'ripple': case 'unweave': this.umbralFx(e, now); break; // w2-umbral
        case 'ignite': case 'smoke': case 'spill': case 'torch': case 'conduct': case 'freeze': case 'thaw': this.surfaceFx(e, now); break; // group 4 (src/render-surfaces.js)
        // Weapon arts (src/arts.js): a shove kicks up grit, harder against a wall or a body; the hook glints.
        case 'shove': this.burst(e.x, e.y, e.kind === 'drop' ? '#aa8cff' : '#b9a58a', e.kind === 'knock' ? 6 : 12, now + delay, e.kind === 'knock' ? 0.6 : 1); if (e.kind === 'slam' || e.kind === 'collide') this.shake = Math.max(this.shake, 3); break;
        case 'hook': this.burst(e.x, e.y, '#e0b870', 8, now, 0.7); break;
        // Arms with a gift (src/arms.js): flame, frost, light, barbs, and oil running home.
        case 'brand': this.burst(e.x, e.y, '#ff9a3a', 8, now, 0.7); break;
        case 'rime': this.burst(e.x, e.y, '#bfe6ff', 8, now, 0.6); break;
        case 'glint': this.flashes.push({ x: e.x, y: e.y, r: 0.8, colour: e.colour || '#ffffff', t0: now, dur: 350 }); break;
        case 'barb': this.burst(e.x, e.y, '#c8a080', 6, now, 0.8); break;
        case 'drink': this.burst(e.x, e.y, '#ffd27a', 6, now, 0.5); break;
        // Rings, charms and lenses (src/charms.js): a chain glints, the ferryman's water closes and lets go, a lantern relit.
        case 'charm': this.burst(e.x, e.y, '#e8e0d0', 4, now, 0.4); break;
        case 'ferry': this.flashes.push({ x: e.x, y: e.y, r: 2.5, colour: '#2a4a5a', t0: now, dur: 1200 }); this.burst(e.x, e.y, '#9ab0b8', 16, now, 1.2); break;
        case 'relight': this.flashes.push({ x: e.x, y: e.y, r: 1.5, colour: '#ffb347', t0: now, dur: 700 }); this.burst(e.x, e.y, '#ffd27a', 10, now, 0.8); break;
        // Staves and spell scrolls (src/staves.js): a staff gathering a charge, a hood of dark, a surge of water.
        case 'staff': this.burst(e.x, e.y, e.colour || '#ffd37a', e.full ? 10 : 5, now, 0.5); break;
        case 'hood': this.flashes.push({ x: e.x, y: e.y, r: 0.9, colour: '#2a2040', t0: now + delay, dur: 700 }); this.burst(e.x, e.y, '#6a5a9a', 8, now + delay, 0.6); break;
        case 'surge': this.flashes.push({ x: e.x, y: e.y, r: e.r + 0.5, colour: '#3a7a9a', t0: now, dur: 600 }); this.burst(e.x, e.y, '#9ad0e8', 18, now, 1.4); break;
        // Brews, scrolls and wands (src/brews.js, the variety sweep item 6).
        case 'mend': this.burst(e.x, e.y, '#9ae05a', 8, now, 0.6); break;
        case 'bronze': this.flashes.push({ x: e.x, y: e.y, r: 1, colour: '#c89a5a', t0: now, dur: 600 }); break;
        case 'gall': this.burst(e.x, e.y, '#8fbf3a', 10, now, 0.7); break;
        case 'quench': this.flashes.push({ x: e.x, y: e.y, r: 1.5, colour: '#bfe6ff', t0: now, dur: 500 }); this.burst(e.x, e.y, '#e8f4ff', 12, now, 0.8); break;
        case 'forget': this.flashes.push({ x: e.x, y: e.y, r: 2, colour: '#6a8a7a', t0: now, dur: 1000 }); break;
        case 'mark': this.flashes.push({ x: e.x, y: e.y, r: 0.7, colour: '#fff1a8', t0: now, dur: 500 }); break;
        case 'lull': this.flashes.push({ x: e.x, y: e.y, r: (e.r || 3) + 0.5, colour: '#8fb8ff', t0: now, dur: 1200 }); break;
        case 'know': this.burst(e.x, e.y, '#d8f0f0', 8, now, 0.5); break;
        case 'temper': this.burst(e.x, e.y, '#ffb347', 14, now, 0.9); break;
        case 'dread': this.burst(e.x, e.y, '#e0e0ff', 8, now, 0.8); break;
        case 'quicken': this.burst(e.x, e.y, '#ffe27a', 6, now, 0.5); break;
        // The Inkdark (src/inkdark.js): ink welling up in sight, drawing back from your light, burnt away.
        case 'ink': this.flashes.push({ x: e.x, y: e.y, r: 1.2, colour: '#3a2466', t0: now, dur: 900 }); break;
        case 'inkBack': this.burst(e.x, e.y, '#8f78d8', 6, now, 0.5); break;
        case 'inkBurn': this.flashes.push({ x: e.x, y: e.y, r: 1.4, colour: '#ffb070', t0: now, dur: 600 }); this.burst(e.x, e.y, '#6a4aa8', 10, now, 0.8); break;
        case 'bellows': case 'bellowsDraw': case 'kilnOil': this.worksFx(e, now); break; // group 5 (src/render-works.js)
        // Rootward (src/roots.js): roots catching throw up sparks; burnt roots grown back shed a little green dust. Only cells in sight.
        case 'rootBurn': case 'regrow': for (const [x, y] of e.cells || [[e.x, e.y]]) {
          if (!this.g?.vis?.[idx(this.g.level, x, y)]) continue;
          if (e.t === 'rootBurn') { this.flashes.push({ x, y, r: 0.8, colour: '#ff9a4a', t0: now, dur: 500 }); this.burst(x, y, '#ffc060', 6, now, 0.7); }
          else this.burst(x, y, '#8ac060', 5, now, 0.5);
        } break;
        default: this.legendFx(e, now);
      }
    }
    fx.length = 0;
  }

  burst(x, y, colour, n, t0, speed = 1) {
    if (this.reduced) n = Math.min(n, 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.6 + Math.random() * 2.2) * speed;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.8, life: 0.45 + Math.random() * 0.4, age: 0, colour, t0 });
    }
  }

  // Smoothed display position of an actor.
  pos(a, dt) {
    let d = this.disp.get(a.id);
    if (!d || Math.abs(d.x - a.x) > 3 || Math.abs(d.y - a.y) > 3) { d = { x: a.x, y: a.y }; this.disp.set(a.id, d); }
    const k = this.reduced ? 1 : Math.min(1, dt * 20);
    d.x += (a.x - d.x) * k; d.y += (a.y - d.y) * k;
    let ox = 0, oy = 0;
    const b = this.bumps.get(a.id);
    if (b) {
      const t = (performance.now() - b.t0) / 140;
      if (t >= 1) this.bumps.delete(a.id);
      else { const s = Math.sin(t * Math.PI) * 0.3; ox = b.dx * s; oy = b.dy * s; }
    }
    return { x: d.x + ox, y: d.y + oy };
  }

  // ---------- drawing ----------
  frame() {
    const g = this.g;
    const now = performance.now();
    this.hitstopTick(now); // a big callout freezes things for a moment (src/render-tells.js)
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#07090b';
    ctx.fillRect(0, 0, this.W, this.H);
    if (!g || !g.s || !g.level) return;
    const lv = g.level, p = g.player, cs = this.zoom;
    const pp = this.pos(p, dt);
    const aim = this.camAim(g, pp, cs);
    if (!this.cam) this.cam = { ...aim };
    const ck = this.reduced ? 1 : Math.min(1, dt * 8);
    this.cam.x += (aim.x - this.cam.x) * ck;
    this.cam.y += (aim.y - this.cam.y) * ck;
    let sx = 0, sy = 0;
    if (this.shake > 0.1 && !this.reduced) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake *= 0.86; } else this.shake = 0;
    // Snap the map to whole device pixels, so the cached terrain layer below can be
    // copied across without resampling (and glyphs stay crisp while the camera glides).
    const dpr = this.dpr;
    const ox = Math.round((this.W / 2 - this.cam.x * cs - cs / 2 + sx) * dpr) / dpr;
    const oy = Math.round((this.H / 2 - this.cam.y * cs - cs / 2 + sy) * dpr) / dpr;
    const X = (x) => ox + x * cs, Y = (y) => oy + y * cs;

    const st = g.stats();
    // Gear can push a lit lantern's reach below nothing; draw it as no reach at all,
    // since a negative radius makes the canvas gradients throw.
    const light = Math.max(0, st.light);
    const flick = this.reduced ? 1 : 0.94 + 0.04 * Math.sin(now / 90) + 0.03 * Math.sin(now / 37 + 1.3);
    const x0 = Math.max(0, Math.floor((-ox) / cs) - 1), x1 = Math.min(lv.w - 1, Math.ceil((this.W - ox) / cs));
    const y0 = Math.max(0, Math.floor((-oy) / cs) - 1), y1 = Math.min(lv.h - 1, Math.ceil((this.H - oy) / cs));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontN = `500 ${Math.round(cs * 0.72)}px ${GLYPH_FONT}`;
    const fontB = `800 ${Math.round(cs * 0.82)}px ${GLYPH_FONT}`;
    ctx.font = fontN;

    // Light level per visible cell, reused for entities. Beyond the lantern's
    // reach (reach > 0 and d >= reach) only the moss term is left, which does
    // not change from frame to frame.
    const reach = light + 1.2;
    // Pools of light other than your own: a set-down lantern, or a mod's light sources.
    const SL = g.setLanternHere?.(), xs = g.lightSources ? g.lightSources().filter((q) => q.kind !== 'lantern') : [], lmap = xs.length ? g.lightMap() : null;
    const poolAt = (x, y) => { let v = 0; for (const q of xs) v = Math.max(v, 1 - (Math.hypot(x - q.x, y - q.y) / (q.r + 1.2)) ** 1.8); return v; };
    const MC = litColour(lv), MS = litStrength(lv);
    const lightAt = (x, y) => {
      const i = idx(lv, x, y);
      // The town is lit everywhere: tiles out of sight still show in lamplight.
      if (!g.vis[i]) return lv.warm && lv.seen[i] ? [MC[0] * MS + 0.1, MC[1] * MS + 0.1, MC[2] * MS + 0.12] : null;
      const d = Math.hypot(x - pp.x, y - pp.y);
      let L = st.lit ? Math.max(0, 1 - (d / reach) ** 1.8) * flick : Math.max(0, 1 - (d / reach) ** 1.8) * 0.55;
      if (lmap && lmap[i] === 2) L = Math.min(1.1, L + poolAt(x, y) * flick);
      const M = lv.lit[i] ? MS : 0;
      return [WARM[0] * L + MC[0] * M + 0.1, WARM[1] * L + MC[1] * M + 0.1, WARM[2] * L + MC[2] * M + 0.12];
    };
    const shade = (c, l) => [Math.min(255, c[0] * l[0] * 1.15), Math.min(255, c[1] * l[1] * 1.15), Math.min(255, c[2] * l[2] * 1.15)];

    // Terrain. Most of the map looks the same from one frame to the next, so it
    // is drawn once into an offscreen layer (rebuilt only when the map, sight or
    // zoom change) and copied in; then only the cells that animate are redrawn
    // on top: those in the lantern's flickering reach, rippling water, and
    // glowing stairs and altars (with the cells drawn after them, so the glow
    // is overlapped exactly as before). Very large zooms, and small views (fewer than DIRECT_CELLS cells: a phone), draw directly.
    const layer = this.terrainLayer(g, lv, cs, fontN, fontB);
    if (layer) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(layer.canvas, Math.round(ox * dpr), Math.round(oy * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const dyn = layer.dyn;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = idx(lv, x, y);
          if (!dyn[i] && !(g.vis[i] && (Math.hypot(x - pp.x, y - pp.y) < reach || (lmap && lmap[i] === 2)))) continue;
          this.drawCell(ctx, g, lv, x, y, X(x), Y(y), cs, lightAt(x, y), now, fontN, fontB, true);
        }
      }
    } else {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (lv.seen[idx(lv, x, y)]) this.drawCell(ctx, g, lv, x, y, X(x), Y(y), cs, lightAt(x, y), now, fontN, fontB, true);
        }
      }
    }

    this.drawSigns(g, lv, X, Y, cs);
    this.drawUmbral(g, lv, X, Y, cs, now, { x0, x1, y0, y1 }); // w2-umbral: umbral ground, chasms, gloamglass
    this.drawTells(g, X, Y, cs, now); // telegraphed blows: hatched cells (src/render-tells.js)
    this.drawLandmarks?.(g, lv, X, Y, cs, now, { x0, x1, y0, y1 }); // w3-landmarks: props, brazier glow (src/render-landmarks.js)
    this.drawInk?.(g, lv, X, Y, cs, now, { x0, x1, y0, y1 }); // group 6: the Inkdark's spreading ink (src/render-inkdark.js)
    this.drawSurfaces?.(g, lv, X, Y, cs, now, { x0, x1, y0, y1 }); // group 4: oil and burning ground (src/render-surfaces.js)
    this.drawIce?.(g, lv, X, Y, cs, now, { x0, x1, y0, y1 }); // group 4: cracks in thin ice (src/render-surfaces.js)
    this.drawWorks?.(g, lv, X, Y, cs, now, { x0, x1, y0, y1 }); // group 5: Wickworks vents about to blast, kilns (src/render-works.js)

    // Items
    ctx.font = fontB;
    for (const it of g.s.items) {
      const i = idx(lv, it.x, it.y);
      if (!lv.seen[i] || (!g.vis[i] && !it.seen)) continue;
      const L = lightAt(it.x, it.y) || MEMORY;
      const col = hexRgb(g.itemColour(it));
      const px = X(it.x) + cs / 2, py = Y(it.y) + cs / 2;
      if (g.vis[i] && g.idef(it).kind === 'quest') this.glow(px, py, cs * 3, 'rgba(255,241,168,', 0.35 + 0.1 * Math.sin(now / 250));
      else if (g.vis[i] && g.idef(it).relic) this.glow(px, py, cs * 1.8, `rgba(${hexRgb(g.itemColour(it))},`, 0.28 + 0.08 * Math.sin(now / 300));
      ctx.fillStyle = rgb(shade(col, L.map((v) => Math.max(v, g.vis[i] ? 0.55 : 0))));
      ctx.fillText(g.idef(it).glyph, px, py + 1);
    }
    // A mimic in its disguise is drawn as the item it passes for, and remembered as one (g.guisesShown).
    for (const { x, y, it, look: md } of g.guisesShown?.() || []) {
      const i = idx(lv, x, y);
      const L = lightAt(x, y) || MEMORY;
      ctx.fillStyle = rgb(shade(hexRgb(it ? g.itemColour(it) : md.colour), L.map((v) => Math.max(v, g.vis[i] ? 0.55 : 0))));
      ctx.fillText(it ? g.idef(it).glyph : md.glyph, X(x) + cs / 2, Y(y) + cs / 2 + 1);
    }

    // Your lantern, if you have set it down here.
    if (SL && lv.seen[idx(lv, SL.x, SL.y)]) {
      const px = X(SL.x) + cs / 2, py = Y(SL.y) + cs / 2;
      if (SL.burning) this.glow(px, py, cs * 1.6, 'rgba(255,210,122,', 0.35 * flick);
      ctx.fillStyle = SL.burning ? LANTERN_COLOUR : '#7d6a4a';
      ctx.fillText(LANTERN_GLYPH, px, py + 1);
    }

    // Monsters
    for (const m of g.s.monsters) {
      if (m.hp <= 0 || m.disguised || !g.canSee(m)) continue; // a disguise is drawn with the items
      const d = g.mdef(m);
      const q = this.pos(m, dt);
      const px = X(q.x) + cs / 2, py = Y(q.y) + cs / 2;
      const glyph = m.disguised ? d.mimic.glyph : d.glyph;
      const colour = m.disguised ? d.mimic.colour : d.colour;
      if (this.highlight === m.id || (this.target && this.target.id === m.id)) {
        ctx.strokeStyle = this.target && this.target.id === m.id ? '#ff6a5a' : '#ffe9c0';
        ctx.lineWidth = 2;
        ctx.strokeRect(X(q.x) + 1.5, Y(q.y) + 1.5, cs - 3, cs - 3);
      }
      // Clear the ground glyph (rubble, moss...) from under the creature so the
      // two don't overprint. (The tile it is heading for, so tweening doesn't smear.)
      // The district's colours, as drawCell paints the ground.
      const ti = idx(lv, m.x, m.y), look = districtLook(lv, lv.tiles[ti], LOOK[lv.tiles[ti]]);
      if (look && lv.tiles[ti] !== T.WALL && look.g.some((c) => c !== ' ')) {
        const l = lightAt(m.x, m.y) || MEMORY;
        ctx.fillStyle = rgb3(look.bgc[0] * l[0], look.bgc[1] * l[1], look.bgc[2] * l[2]);
        ctx.fillRect(X(m.x), Y(m.y), cs + 0.5, cs + 0.5);
      }
      if (d.boss || d.unique) this.auraGlow(px, py, cs, d, now);
      photicGlow(this, g, m, d, px, py, cs, now); // a kindled thing's own glow (src/render-photic.js)
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillText(glyph, px + 1.5, py + 2.5);
      ctx.fillStyle = m.status.afraid ? '#e0e0ff' : colour;
      ctx.fillText(glyph, px, py + 1);
      photicMark(this, g, m, d, px, py, cs, now); // circling, feeding, grudge, carrying your lantern
      // Lantern arts (src/lanternarts.js): a pale ring round what a Lance marked, white rays over the dazzled.
      if (m.status.marked) { ctx.strokeStyle = 'rgba(255,244,200,.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(px, py, cs * 0.46, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      if (m.status.dazzled) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; const sx = X(q.x) + cs * 0.16, sy = Y(q.y) + cs * 0.16, r = cs * 0.12; ctx.beginPath(); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; ctx.moveTo(sx - Math.cos(a) * r, sy - Math.sin(a) * r); ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); } ctx.stroke(); }
      if (!m.disguised && m.hp < m.maxHp) {
        const w = cs * 0.8, f = Math.max(0, m.hp / m.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,.7)';
        ctx.fillRect(px - w / 2, py + cs * 0.42, w, 3);
        ctx.fillStyle = f > 0.5 ? '#7ddf6a' : f > 0.25 ? '#ffc24d' : '#ff5a4a';
        ctx.fillRect(px - w / 2, py + cs * 0.42, w * f, 3);
      }
    }
    // Awareness badges: z asleep, ? looking for something, ! hunting you.
    ctx.font = `800 ${Math.round(cs * 0.45)}px ${GLYPH_FONT}`;
    for (const m of g.s.monsters) {
      if (m.hp <= 0 || m.disguised || !g.canSee(m) || g.mdef(m).townsfolk) continue;
      const aw = m.peaceful ? 'peace' : g.awarenessOf ? g.awarenessOf(m) : m.asleep ? 'asleep' : 'idle';
      const b = BADGE[aw];
      if (!b) continue;
      const q = this.pos(m, 0);
      const bob = aw === 'asleep' && !this.reduced ? Math.sin(now / 400 + m.id) * 2 : 0;
      const bx = X(q.x) + cs * 0.86, by = Y(q.y) + cs * 0.16 + bob;
      ctx.fillStyle = 'rgba(8,10,12,.78)'; ctx.beginPath(); ctx.arc(bx, by, cs * 0.21, 0, 7); ctx.fill();
      ctx.fillStyle = b[1]; ctx.fillText(b[0], bx, by + 1);
    }
    this.drawTellMarks(g, X, Y, cs, now); // a countdown disc over a monster winding up (src/render-tells.js)
    ctx.font = fontB;

    // Player
    {
      const px = X(pp.x) + cs / 2, py = Y(pp.y) + cs / 2;
      if (st.lit) this.glow(px, py, cs * (light + 1) * 0.9, 'rgba(255,190,110,', (st.dial === 3 ? 0.2 : st.dial === 1 ? 0.09 : 0.13) * flick);
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillText('@', px + 1.5, py + 2.5);
      ctx.fillStyle = p.hp > 0 ? (p.status.haste ? '#bff6ff' : '#fff1d6') : '#7a2a2a';
      ctx.fillText('@', px, py + 1);
    }
    this.drawSmoke?.(g, lv, X, Y, cs, now, { x0, x1, y0, y1 }); // group 4: smoke over whatever stands in it (src/render-surfaces.js)

    // Hover path / throw line
    if (this.hoverPath) {
      ctx.fillStyle = 'rgba(255,233,192,.5)';
      for (const [x, y] of this.hoverPath) { ctx.beginPath(); ctx.arc(X(x) + cs / 2, Y(y) + cs / 2, Math.max(2, cs * 0.09), 0, 7); ctx.fill(); }
    }
    if (this.target && this.target.path) {
      ctx.fillStyle = 'rgba(255,120,90,.55)';
      for (const [x, y] of this.target.path) ctx.fillRect(X(x) + cs * 0.4, Y(y) + cs * 0.4, cs * 0.2, cs * 0.2);
      const end = this.target.path[this.target.path.length - 1];
      if (end) {
        ctx.strokeStyle = this.target.danger ? '#ffd24d' : '#ff6a5a'; ctx.lineWidth = this.target.danger ? 3 : 2;
        const r = this.target.radius || 0;
        ctx.strokeRect(X(end[0] - r) + 1, Y(end[1] - r) + 1, cs * (2 * r + 1) - 2, cs * (2 * r + 1) - 2);
      }
    }
    if (this.hover && inside(lv, this.hover.x, this.hover.y)) {
      ctx.strokeStyle = 'rgba(255,233,192,.6)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(X(this.hover.x) + 0.75, Y(this.hover.y) + 0.75, cs - 1.5, cs - 1.5);
    }

    // Effects
    this.flashes = this.flashes.filter((f) => now - f.t0 < f.dur);
    for (const f of this.flashes) {
      const t = (now - f.t0) / f.dur; if (t < 0 || !(f.r > -0.5)) continue; // no radius (a mod's fx, say): nothing to draw
      const px = X(f.x) + cs / 2, py = Y(f.y) + cs / 2;
      const rgbc = hexRgb(f.colour);
      const gr = ctx.createRadialGradient(px, py, 0, px, py, cs * (f.r + 0.5) * (0.6 + t * 0.6));
      gr.addColorStop(0, `rgba(${rgbc},${0.55 * (1 - t)})`);
      gr.addColorStop(1, `rgba(${rgbc},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(px - cs * (f.r + 2), py - cs * (f.r + 2), cs * (f.r + 2) * 2, cs * (f.r + 2) * 2);
      if (f.bolt && t < 0.6) {
        ctx.strokeStyle = `rgba(220,240,255,${1 - t})`; ctx.lineWidth = 2; ctx.beginPath();
        let yy = py - this.H; ctx.moveTo(px, yy);
        while (yy < py) { yy += cs * 0.8; ctx.lineTo(px + (Math.random() - 0.5) * cs, Math.min(py, yy)); }
        ctx.stroke();
      }
    }
    this.beams = this.beams.filter((b) => now - b.t0 < b.dur);
    for (const b of this.beams) {
      const t = (now - b.t0) / b.dur;
      const pts = [b.from, ...b.path].map(([x, y], i, a) => {
        // Lightning jitters every frame; the ends stay pinned.
        const j = b.jag && !this.reduced && i > 0 && i < a.length - 1 ? cs * 0.55 : 0;
        return [X(x) + cs / 2 + (Math.random() - 0.5) * j, Y(y) + cs / 2 + (Math.random() - 0.5) * j];
      });
      const c = hexRgb(b.colour || '#ffffff');
      const a = Math.max(0, 1 - t);
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const path = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y); };
      path(); ctx.strokeStyle = `rgba(${c},${0.28 * a})`; ctx.lineWidth = cs * (b.jag ? 0.45 : 0.7) * (1 + t * 0.5); ctx.stroke();
      path(); ctx.strokeStyle = `rgba(${c},${0.8 * a})`; ctx.lineWidth = cs * 0.16; ctx.stroke();
      path(); ctx.strokeStyle = `rgba(255,255,255,${0.9 * a})`; ctx.lineWidth = Math.max(1, cs * 0.05); ctx.stroke();
      ctx.restore();
    }
    this.projs = this.projs.filter((q) => now - q.t0 < q.dur);
    for (const q of this.projs) {
      const t = Math.max(0, (now - q.t0) / q.dur);
      const x = q.from[0] + (q.to[0] - q.from[0]) * t, y = q.from[1] + (q.to[1] - q.from[1]) * t;
      const px = X(x) + cs / 2, py = Y(y) + cs / 2;
      if (q.trail) {
        // A short fading tail behind magic bolts.
        const t0 = Math.max(0, t - 0.35);
        const tx = X(q.from[0] + (q.to[0] - q.from[0]) * t0) + cs / 2, ty = Y(q.from[1] + (q.to[1] - q.from[1]) * t0) + cs / 2;
        const gr = ctx.createLinearGradient(tx, ty, px, py);
        const c = hexRgb(q.colour || '#ffffff');
        gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(1, `rgba(${c},0.85)`);
        ctx.strokeStyle = gr; ctx.lineWidth = cs * 0.22; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(px, py); ctx.stroke();
        this.glow(px, py, cs * 0.9, `rgba(${c},`, 0.5);
      }
      ctx.save(); ctx.translate(px, py);
      if (q.spin) ctx.rotate(t * 9);
      ctx.fillStyle = q.colour || '#fff'; ctx.font = fontB; ctx.fillText(q.glyph || '*', 0, 0);
      ctx.restore();
    }
    for (const s of this.parts) {
      if (now < s.t0) continue;
      s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 3 * dt; s.vx *= 0.96;
      const a = 1 - s.age / s.life;
      if (a <= 0) continue;
      ctx.globalAlpha = a; ctx.fillStyle = s.colour;
      ctx.fillRect(X(s.x) + cs / 2 - 1.5, Y(s.y) + cs / 2 - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    this.parts = this.parts.filter((s) => s.age < s.life);
    // The lamplighter's words on a guided descent, under the numbers (src/render-bubble.js).
    this.drawBubble(g, X, Y, cs, now);
    this.floats = this.floats.filter((f) => now - f.t0 < f.dur);
    for (const f of this.floats) {
      const t = (now - f.t0) / f.dur; if (t < 0) continue;
      const px = X(f.x) + cs / 2, py = Y(f.y) + cs * (0.1 - t * 0.9);
      ctx.font = `800 ${Math.round(cs * 0.6 * f.size)}px ${GLYPH_FONT}`;
      ctx.globalAlpha = Math.min(1, 2.2 * (1 - t));
      // Damage to you of a kind (fire, poison...) gets the kind's colour as a ring
      // round the red, inside a wider dark edge.
      ctx.lineWidth = f.edge ? 6 : 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(f.text, px, py);
      if (f.edge) { ctx.lineWidth = 3; ctx.strokeStyle = f.edge; ctx.strokeText(f.text, px, py); }
      ctx.fillStyle = f.colour; ctx.fillText(f.text, px, py);
    }
    ctx.globalAlpha = 1;
    this.drawCallouts(X, Y, cs, now); // STAGGERED, NEW: ... (src/render-tells.js)

    (this.atmos ||= new Atmos()).draw(ctx, g, { X, Y, cs, pp, light, now, dt, x0, x1, y0, y1, W: this.W, H: this.H, reduced: this.reduced });
    this.drawLegendFx(X, Y, now);
    this.drawUmbralFx(g, X, Y, now, dt); // w2-umbral: the knock, echo shapes, unweaving
    this.drawLightview?.(g, lv, X, Y, cs, { x0, x1, y0, y1 }); // group 6: Lightview, key w (src/render-lightview.js)

    // Vignette (and a pulsing red edge when badly hurt). Full-screen gradients
    // are slow to fill on some machines, so each is drawn once per canvas size.
    // The district's wash over everything.
    const tint = districtTint(lv); if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, this.W, this.H); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // (Softer in town: it is the last lit place.)
    if (lv.warm) ctx.globalAlpha = 0.45;
    ctx.drawImage(this.edge('vignette', 0.35, 0.75, '0,0,0', 0.55), 0, 0);
    ctx.globalAlpha = 1;
    if (p.hp > 0 && p.hp < p.maxHp * 0.3) {
      ctx.globalAlpha = 0.18 + 0.1 * Math.sin(now / 250);
      ctx.drawImage(this.edge('hurt', 0.3, 0.7, '160,0,0', 1), 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawEdgeDangers(g, X, Y, cs); // over the vignette, so the edge does not dim them
  }

  // Group 11e: a danger the camera's lean cannot bring on screen (sight reaches
  // further than a zoomed-in view) gets a red chevron at the edge of the map,
  // on the line from the middle of the view towards it, with its glyph just
  // inside. Only while it is one of g.dangers() (the list camAim read this
  // frame), so it goes as soon as it stops counting. It never moves the view
  // or the zoom, and it does not pulse, for players sensitive to motion.
  drawEdgeDangers(g, X, Y, cs) {
    const list = this.dangerList;
    if (!list?.length || !this.cam) return;
    const ctx = this.ctx;
    const s = Math.max(7, Math.min(14, cs * 0.32)); // the chevron's size, in pixels
    const pad = Math.max(cs / 2, s * 2.6 + 4); // keep the chevron and glyph inside the canvas
    // Inside the clear box on a phone (insetBox), so no arrow hides under the HP strip.
    const box = insetBox(this.W, this.H, cs, this.inset), mid = { x: this.cam.x + box.dx, y: this.cam.y + box.dy };
    const half = [box.hw - pad / cs, box.hh - pad / cs]; // where the chevrons sit
    // A danger whose whole cell is in the clear box is on screen: no arrow, even
    // in the band between the chevrons' line and the edge.
    const view = [box.hw - 0.5, box.hh - 0.5];
    if (half[0] <= 0 || half[1] <= 0) return;
    const gsize = Math.round(Math.max(12, Math.min(22, cs * 0.55)));
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${gsize}px ${GLYPH_FONT}`;
    for (const m of list) {
      if (!(m.hp > 0)) continue;
      const e = edgePoint(mid, half, m, view);
      if (!e) continue;
      const px = X(e.x) + cs / 2, py = Y(e.y) + cs / 2, c = Math.cos(e.angle), sn = Math.sin(e.angle);
      // The chevron, pointing out towards the danger.
      const tipX = px + c * s, tipY = py + sn * s;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(px - c * s * 0.6 - sn * s, py - sn * s * 0.6 + c * s);
      ctx.lineTo(px - c * s * 0.1, py - sn * s * 0.1);
      ctx.lineTo(px - c * s * 0.6 + sn * s, py - sn * s * 0.6 - c * s);
      ctx.closePath();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.stroke();
      ctx.fillStyle = '#ff5a4a'; ctx.fill();
      // Its glyph, just inside the chevron, on a dark disc.
      const d = g.mdef(m), gx = px - c * s * 2.1, gy = py - sn * s * 2.1;
      ctx.fillStyle = 'rgba(7,9,11,.85)';
      ctx.beginPath(); ctx.arc(gx, gy, gsize * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#ff5a4a'; ctx.stroke();
      ctx.fillStyle = d.colour || '#ff5a4a';
      ctx.fillText(d.glyph || '?', gx, gy + 1);
    }
    ctx.restore();
  }

  // A canvas-sized radial fade from clear in the middle to rgba(rgb, a) at the edges.
  edge(name, inner, outer, rgbc, a) {
    this.edges ||= {};
    const w = this.c.width, h = this.c.height, key = `${w}x${h}@${this.dpr}`;
    const e = this.edges[name];
    if (e && e.key === key) return e.canvas;
    const canvas = e?.canvas || document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const cx = canvas.getContext('2d');
    cx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const gr = cx.createRadialGradient(this.W / 2, this.H / 2, Math.min(this.W, this.H) * inner, this.W / 2, this.H / 2, Math.max(this.W, this.H) * outer);
    gr.addColorStop(0, `rgba(${rgbc},0)`); gr.addColorStop(1, `rgba(${rgbc},${a})`);
    cx.fillStyle = gr; cx.fillRect(0, 0, this.W, this.H);
    this.edges[name] = { key, canvas };
    return canvas;
  }

  // One terrain cell. L is the light on it ([r, g, b] factors) or null when it
  // is remembered rather than seen. Leaves ctx.font as fontN.
  drawCell(ctx, g, lv, x, y, px, py, cs, L, now, fontN, fontB, glows) {
    const i = idx(lv, x, y);
    const t = lv.tiles[i];
    const look = districtLook(lv, t, LOOK[t]);
    const l = L || MEMORY;
    const n = hash(x, y);
    if (t === T.WALL) {
      ctx.fillStyle = rgb3(look.bgc[0] * (0.88 + n * 0.22) * l[0], look.bgc[1] * (0.88 + n * 0.22) * l[1], look.bgc[2] * (0.88 + n * 0.22) * l[2]);
      ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
      // A lighter lip where the wall meets open floor below it.
      if (y + 1 < lv.h && lv.tiles[i + lv.w] !== T.WALL && lv.seen[i + lv.w]) {
        ctx.fillStyle = rgb3(150 * l[0], 135 * l[1], 115 * l[2]);
        ctx.fillRect(px, py + cs * 0.78, cs + 0.5, cs * 0.22 + 0.5);
      }
      return;
    }
    ctx.fillStyle = rgb3(look.bgc[0] * l[0], look.bgc[1] * l[1], look.bgc[2] * l[2]);
    ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
    let glyph = look.g[Math.floor(n * look.g.length)];
    if (t === T.WATER && L && !this.reduced) glyph = look.g[(Math.floor(now / 600 + n * 4)) % 2];
    let fgc = look.fgc;
    if (t === T.SHOP) {
      // A shop door shows its shop's own glyph and colour.
      const def = this.shopHere(g, lv, x, y);
      if (def) { glyph = def.glyph || '+'; fgc = hexRgb(def.colour || '#ffb860'); }
    }
    if (glyph !== ' ') {
      ctx.fillStyle = rgb3(fgc[0] * l[0], fgc[1] * l[1], fgc[2] * l[2]);
      const bold = look.bold || t === T.STAIRS || t === T.DOOR || t === T.PILLAR;
      if (bold) ctx.font = fontB;
      ctx.fillText(glyph, px + cs / 2, py + cs / 2 + 1);
      if (bold) ctx.font = fontN;
    }
    if (!glows || !L) return;
    if (t === T.STAIRS) this.glow(px + cs / 2, py + cs / 2, cs * 1.4, 'rgba(255,224,138,', 0.22 + 0.08 * Math.sin(now / 300));
    if (t === T.ALTAR) this.glow(px + cs / 2, py + cs / 2, cs * 1.8, 'rgba(255,184,96,', 0.2 + 0.08 * Math.sin(now / 420));
    if (t === T.UPSTAIRS) this.glow(px + cs / 2, py + cs / 2, cs * 1.4, 'rgba(168,240,208,', 0.18 + 0.06 * Math.sin(now / 340));
    if (t === T.LAMP) this.glow(px + cs / 2, py + cs / 2, cs * 2.2, 'rgba(255,214,140,', 0.24 + (this.reduced ? 0 : 0.04 * Math.sin(now / 160 + n * 9)));
    if (t === T.LAMP_LIT) this.glow(px + cs / 2, py + cs / 2, cs * 2.6, 'rgba(255,210,122,', 0.26 + (this.reduced ? 0 : 0.04 * Math.sin(now / 190 + n * 7))); // w3-lamps: a relit city lamp
    if (t === T.SHOP) this.glow(px + cs / 2, py + cs / 2, cs * 1.3, `rgba(${fgc},`, 0.2);
  }

  // The shop definition whose door is at (x, y), if any.
  shopHere(g, lv, x, y) {
    const at = (lv.shops || []).find((s) => s.x === x && s.y === y);
    return at ? g.shopDef?.(at.id) : null;
  }

  // Shop names painted on the roofs in town.
  drawSigns(g, lv, X, Y, cs) {
    if (!lv.shops?.length) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${Math.max(10, Math.round(cs * 0.62))}px "IM Fell English SC", Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const at of lv.shops) {
      const def = g.shopDef?.(at.id), r = at.rect;
      if (!def || !r || !lv.seen[idx(lv, at.x, at.y)]) continue;
      const px = X(r.x) + (r.w * cs) / 2, py = Y(r.y) + (r.h * cs) / 2;
      const name = def.sign || def.name; // a district stall's roof is 5 wide: its short sign (src/data/stalls.js)
      const words = name.split(/(?<=[ -])/).map((w) => w.trim()).filter(Boolean);
      // Two lines when the name is wider than the roof (a hyphened word may break after its hyphen).
      const half = Math.ceil(words.length / 2), join = (ws) => ws.join(' ').replace(/- /g, '-');
      const lines = ctx.measureText(name).width > r.w * cs - 8 && words.length > 1
        ? [join(words.slice(0, half)), join(words.slice(half))] : [name];
      lines.forEach((text, k) => {
        const ty = py + (k - (lines.length - 1) / 2) * cs * 0.72;
        ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillText(text, px + 1, ty + 1.5);
        ctx.fillStyle = def.colour || '#ffb860'; ctx.fillText(text, px, ty);
      });
    }
    ctx.restore();
  }

  // The cached terrain layer for the current map, sight and zoom, rebuilt when
  // any of them change: { canvas, dyn } where dyn marks cells that must be
  // redrawn every frame anyway. Null when the layer would be too big.
  terrainLayer(g, lv, cs, fontN, fontB) {
    const dpr = this.dpr, w = Math.round(lv.w * cs * dpr), h = Math.round(lv.h * cs * dpr);
    if (w * h > 9e6 || typeof document === 'undefined') return null;
    if (directTerrain(this.W, this.H, cs)) { this.layer = null; return null; } // a small view (a phone): draw directly
    const n = lv.w * lv.h, tiles = lv.tiles, seen = lv.seen, lit = lv.lit, sight = g.vis;
    // Sight goes into the key by what it holds: every turn makes a new vis array,
    // and a turn that changes nothing in view need not redraw the whole layer.
    let sum = 0;
    for (let i = 0; i < n; i++) sum = (Math.imul(sum, 31) + tiles[i] * 8 + (sight[i] ? 4 : 0) + (seen[i] ? 2 : 0) + (lit[i] ? 1 : 0)) | 0;
    const key = [cs, dpr, this.reduced, this.fontsV, sum].join();
    const c = this.layer;
    if (c && c.lv === lv && c.key === key) return c;
    const canvas = c && c.canvas.width === w && c.canvas.height === h ? c.canvas : document.createElement('canvas');
    canvas.width = w; canvas.height = h; // also clears it
    const cx = canvas.getContext('2d');
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.font = fontN;
    const vis = g.vis, dyn = new Uint8Array(n);
    const MC = litColour(lv), MS = litStrength(lv);
    for (let y = 0; y < lv.h; y++) {
      for (let x = 0; x < lv.w; x++) {
        const i = y * lv.w + x;
        if (!seen[i]) continue;
        // Seen cells beyond the lantern: moss light only (or memory).
        const M = lit[i] ? MS : 0;
        const L = vis[i] || lv.warm ? [MC[0] * M + 0.1, MC[1] * M + 0.1, MC[2] * M + 0.12] : null;
        this.drawCell(cx, g, lv, x, y, x * cs, y * cs, cs, L, 0, fontN, fontB, false);
        if (!vis[i] && !lv.warm) continue;
        const t = tiles[i];
        if (t === T.WATER && !this.reduced) dyn[i] = 1;
        if (t === T.STAIRS || t === T.ALTAR || t === T.UPSTAIRS || t === T.LAMP || t === T.LAMP_LIT || t === T.SHOP) {
          // The glow, and every cell drawn after it that it reaches.
          for (let dy = 0; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            if (dy === 0 && dx < 0) continue;
            const xx = x + dx, yy = y + dy;
            if (inside(lv, xx, yy) && seen[idx(lv, xx, yy)]) dyn[idx(lv, xx, yy)] = 1;
          }
        }
      }
    }
    this.layer = { lv, vis, key, canvas, dyn };
    return this.layer;
  }

  // ---------- uniques, relics, boss phases, victory ----------
  // Pulsing aura around the boss and the uniques (d.aura, else their colour).
  auraGlow(px, py, cs, d, now) {
    const c = hexRgb(d.aura || d.colour);
    const pulse = this.reduced ? 0 : 0.06 * Math.sin(now / 320 + (d.boss ? 0 : 1.7));
    this.glow(px, py, cs * (d.boss ? 2.4 : 1.9), `rgba(${c},`, (d.boss ? 0.3 : 0.26) + pulse);
  }

  // Events from src/legends.js and the unique monsters.
  legendFx(e, now) {
    this.screens ||= [];
    this.rings ||= [];
    const ring = (x, y, colour, maxR, dur, t0 = now, width = 3) => this.rings.push({ x, y, colour, maxR, dur, t0, width });
    switch (e.t) {
      case 'unique':
        // First sight of a unique: a flare in its colour and its name over its head.
        this.flashes.push({ x: e.x, y: e.y, r: 2.5, colour: e.colour, t0: now, dur: 1300 });
        ring(e.x, e.y, e.colour, 4, 900);
        this.floats.push({ x: e.x, y: e.y - 0.6, text: e.name, colour: e.colour, size: 0.75, t0: now + 150, dur: 2200 });
        this.shake = Math.max(this.shake, 3);
        break;
      case 'phase':
        if (e.kind === 'darken') {
          // The moss light is drunk away: the screen drops to black and slowly lets the lantern back in.
          this.screens.push({ colour: '0,0,0', peak: 0.92, t0: now, dur: 1800, mode: 'fade' });
          ring(e.x, e.y, '#ff5a7a', 18, 900, now, 5);
          this.shake = Math.max(this.shake, 7);
        } else if (e.kind === 'chains') {
          this.screens.push({ colour: '255,60,90', peak: 0.38, t0: now, dur: 1200, mode: 'fade' });
          for (let k = 0; k < 3; k++) ring(e.x, e.y, '#ff5a7a', 6 + k * 3, 700, now + k * 120, 4);
          this.burst(e.x, e.y, '#ff5a7a', 30, now, 2.2);
          this.shake = Math.max(this.shake, 9);
        } else {
          this.flashes.push({ x: e.x, y: e.y, r: 3, colour: e.colour || '#ffffff', t0: now, dur: 900 });
          this.shake = Math.max(this.shake, 4);
        }
        break;
      case 'toll':
        // A bell: slow rings rolling out across the level.
        for (let k = 0; k < 3; k++) ring(e.x, e.y, e.colour || '#7fc8d8', 16, 1500, now + k * 260, 3);
        this.shake = Math.max(this.shake, 4);
        break;
      case 'rally':
        this.flashes.push({ x: e.x, y: e.y, r: 3, colour: e.colour || '#ffb347', t0: now, dur: 700 });
        ring(e.x, e.y, e.colour || '#ffb347', 9, 700);
        break;
      case 'relic':
        this.flashes.push({ x: e.x, y: e.y, r: 2.2, colour: e.colour || '#ffe9a8', t0: now, dur: 1200 });
        this.burst(e.x, e.y, e.colour || '#ffe9a8', 24, now, 1.3);
        ring(e.x, e.y, e.colour || '#ffe9a8', 3, 800);
        break;
      case 'mirror':
        this.flashes.push({ x: e.x, y: e.y, r: 1, colour: '#e8f4ff', t0: now + 100, dur: 450 });
        this.burst(e.x, e.y, '#e8f4ff', 12, now + 100, 1.1);
        break;
      case 'dawn':
        // Victory: light floods the hall from the Dawnstone outwards.
        this.screens.push({ colour: '255,241,168', peak: 0.6, t0: now, dur: 3200, mode: 'swell' });
        for (let k = 0; k < 4; k++) ring(e.x, e.y, '#fff1a8', 34, 2400, now + k * 280, 6);
        this.flashes.push({ x: e.x, y: e.y, r: 20, colour: '#fff1a8', t0: now, dur: 3000 });
        this.burst(e.x, e.y, '#fff1a8', 60, now, 3);
        this.burst(e.x, e.y, '#ffb860', 40, now + 300, 2.4);
        break;
      // The Dawn Road (src/dawnroad.js).
      case 'dawnHome':
        // Emberwell's first morning: a long gold swell over the square.
        this.screens.push({ colour: '255,226,150', peak: 0.7, t0: now, dur: 4200, mode: 'swell' });
        for (let k = 0; k < 5; k++) ring(e.x, e.y, '#ffe08a', 40, 2800, now + k * 320, 6);
        this.burst(e.x, e.y, '#ffe08a', 70, now, 3);
        break;
      // The Keeper ending (src/keeper.js): the stone set back, its light drawing in.
      case 'keeper':
        this.screens.push({ colour: '207,228,255', peak: 0.45, t0: now, dur: 3200, mode: 'swell' });
        for (let k = 0; k < 3; k++) ring(e.x, e.y, '#9fc4e8', 24 - k * 8, 2000, now + k * 360, 5);
        this.burst(e.x, e.y, '#e8f2ff', 40, now, 1.6);
        break;
      case 'roadStart': for (let k = 0; k < 2; k++) ring(e.x, e.y, '#ffe08a', 12, 1400, now + k * 300, 3); break;
      case 'hollow': this.burst(e.x, e.y, '#ff8aa0', 18, now, 1.2); ring(e.x, e.y, '#ff5a7a', 2, 600); break;
      case 'refuge': ring(e.x, e.y, '#ffd27a', 7, 1200); break;
      case 'refuse': this.burst(e.x, e.y, '#8f8a80', 8, now, 0.7); break;
    }
  }

  drawLegendFx(X, Y, now) {
    const ctx = this.ctx, cs = this.zoom;
    if (this.rings?.length) {
      this.rings = this.rings.filter((r) => now - r.t0 < r.dur);
      for (const r of this.rings) {
        const t = (now - r.t0) / r.dur; if (t < 0) continue;
        const c = hexRgb(r.colour);
        ctx.strokeStyle = `rgba(${c},${0.7 * (1 - t)})`;
        ctx.lineWidth = r.width * (1 - t * 0.6);
        ctx.beginPath();
        ctx.arc(X(r.x) + cs / 2, Y(r.y) + cs / 2, Math.max(1, cs * r.maxR * (this.reduced ? 1 : Math.sqrt(t))), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (this.screens?.length) {
      this.screens = this.screens.filter((f) => now - f.t0 < f.dur);
      for (const f of this.screens) {
        const t = (now - f.t0) / f.dur; if (t < 0) continue;
        const a = f.mode === 'swell' ? f.peak * Math.sin(Math.PI * Math.min(1, t * 1.4)) * (1 - t * 0.3) : f.peak * (1 - t) ** 1.5;
        ctx.fillStyle = `rgba(${f.colour},${Math.max(0, a)})`;
        ctx.fillRect(0, 0, this.W, this.H);
      }
    }
  }

  glow(x, y, r, rgbaPrefix, a) {
    if (!(r > 0)) return; // a negative or missing radius would throw and stop the frame
    const ctx = this.ctx;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgbaPrefix + a + ')');
    gr.addColorStop(1, rgbaPrefix + '0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Small overview map.
  minimap(canvas) {
    const g = this.g; if (!g || !g.level) return;
    const lv = g.level, c = canvas.getContext('2d');
    const s = Math.max(1, Math.floor(canvas.width / lv.w));
    c.fillStyle = '#07090b'; c.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      const i = idx(lv, x, y); if (!lv.seen[i]) continue;
      const t = lv.tiles[i];
      const town = { [T.PAVE]: g.vis[i] ? '#7a6448' : '#4a3d2e', [T.HOUSE]: '#6a4a36', [T.SHOP]: this.shopHere(g, lv, x, y)?.colour || '#ffb860', [T.LAMP]: '#ffe2a0', [T.LAMP_LIT]: '#ffd27a', [T.LAMP_DEAD]: '#5a6a7a', [T.UPSTAIRS]: '#a8f0d0' }[t];
      c.fillStyle = town || (t === T.WALL || t === T.PILLAR ? '#4a4239' : t === T.SHELF ? '#5a4630' : t === T.ALTAR ? '#ffb860' : TRAP_FX[TRAP_KIND[t]] || (t === T.WATER ? '#24546a' : t === T.ICE ? '#9fd0e8' : t === T.STAIRS ? '#ffe08a' : t === T.DOOR || t === T.OPEN ? '#a06a3a' : g.vis[i] ? (lv.lit[i] ? '#3f7a6c' : '#6d5f4c') : lv.lit[i] ? '#24443d' : '#2e2924'));
      if (lv.warm && !town && t !== T.WALL && t !== T.WATER && t !== T.ICE && t !== T.STAIRS && t !== T.PILLAR) c.fillStyle = '#5e4c38';
      c.fillRect(x * s, y * s, s, s);
    }
    this.minimapMarks(c, s);
  }

  // The stairs, the way in, the monsters in sight and you, over the tiles. The
  // umbral and ink overlays (src/render-umbral.js, src/render-inkdark.js) and the
  // chronicle's gutterlights and marks (src/ui-chronicle.js) paint after the base
  // pass and draw these again, so nothing hides a mark.
  minimapMarks(c, s) {
    const g = this.g, lv = g.level;
    if (lv.stairs && lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)]) { c.fillStyle = '#ffe08a'; c.fillRect(lv.stairs.x * s - 1, lv.stairs.y * s - 1, s + 2, s + 2); }
    if (lv.depth > 0 && lv.start && lv.seen[idx(lv, lv.start.x, lv.start.y)]) { c.fillStyle = '#a8f0d0'; c.fillRect(lv.start.x * s - 1, lv.start.y * s - 1, s + 2, s + 2); }
    for (const m of g.s.monsters) if (m.hp > 0 && !m.disguised && g.canSee(m)) { c.fillStyle = g.mdef(m).colour; c.fillRect(m.x * s, m.y * s, s, s); }
    c.fillStyle = '#fff'; c.fillRect(g.player.x * s - 1, g.player.y * s - 1, s + 2, s + 2);
  }
}

// Umbral ground, the knock's ripple and echo shapes (src/render-umbral.js).
installUmbralRender(Renderer);
// Tells and callouts (src/render-tells.js).
installTellsRender(Renderer);
// The lamplighter's speech bubble (src/render-bubble.js).
installBubbleRender(Renderer);
// Landmark props and brazier glow (src/render-landmarks.js).
installLandmarksRender(Renderer);
// A lamp being kindled, and its first light (src/render-lamps.js).
installLampsRender(Renderer);
// District stalls in Emberwell: shuttered signs, lamp posts in their district's colour (src/render-stalls.js).
installStallsRender(Renderer);
// Oil, fire and smoke on the floor (src/render-surfaces.js).
installSurfacesRender(Renderer);
// The Wickworks' vents and kilns (src/render-works.js).
installWorksRender(Renderer);
// Lightview (key w): light levels, umbral ground and your notice ring (src/render-lightview.js).
installLightviewRender(Renderer);
// The Inkdark's ink, and on the minimap (src/render-inkdark.js).
installInkRender(Renderer);
