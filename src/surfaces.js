// Surfaces: oil, fire and smoke lying on the floor (roadmap group 4, "Surfaces
// core"). Mixed into Game.prototype (bottom of game.js); no DOM here. The data
// (what each surface is, the reaction table, the fire cap) is in
// src/data/surfaces.js; the pack that wires it up is src/packs/surfaces.js.
//
// A level keeps two per-cell layers, made the first time something is laid and
// dropped again when the last of it is gone:
//   lv.surf[i]   the surface's code (0 bare, 1 oil, 2 fire, 3 smoke)
//   lv.surfT[i]  turns it has left
// plus lv.surfTurn (the turn they were last ticked, so a level you come back to
// has burnt out while you were away) and lv.surfV (bumped on every change, for
// caches). Both layers are saved with the level (LAYERS below).
//
// What it does each turn (tickSurfaces, on the 'turn' event):
//   - burning cells set the oil beside them alight, and so does anything on fire
//     standing in oil; at most FIRE.cap cells burn at once
//   - whatever stands in fire catches (FIRE.burning turns)
//   - every surface counts down; fire that burns out may leave smoke
// Smoke blocks sight: your view (afterMove), light (clearLine) and monsters'
// aim (clearShot). Bolts and blasts still pass through it. A creature in smoke
// more than a step away is hidden, and so are you from them.
import { T, TILE, walkable } from './tiles.js';
import { idx, inside, LAYERS } from './mapgen.js';
import { dist } from './fov.js';
import { SURFACES, SURFACE_BY_CODE, REACTIONS, WET_TILES, BARE_TILES, FIRE } from './data/surfaces.js';
import { FIRE_SPLASH } from './landmarks.js';

export const OIL = SURFACES.oil.code, FIRE_CODE = SURFACES.fire.code, SMOKE = SURFACES.smoke.code;
const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];

// The two layers travel with the level when it is saved or kept.
for (const k of ['surf', 'surfT']) if (!LAYERS.includes(k)) LAYERS.push(k);

const wet = new Set(), bare = new Set();
const tileSets = () => {
  if (!wet.size) for (const n of WET_TILES) if (T[n] != null) wet.add(T[n]);
  if (!bare.size) for (const n of BARE_TILES) if (T[n] != null) bare.add(T[n]);
};

export const surfaceMethods = {
  // The surface at (x, y) by name ('oil', 'fire', 'smoke'), or null.
  surfaceAt(x, y) {
    const lv = this.level, sf = lv?.surf;
    if (!sf || x < 0 || y < 0 || x >= lv.w || y >= lv.h) return null;
    const c = sf[y * lv.w + x];
    return c ? SURFACE_BY_CODE[c] || null : null;
  },
  surfaceDef(name) { return SURFACES[name] || null; },
  // Can a surface of this kind lie on (x, y)?
  surfaceFits(x, y, kind) {
    const lv = this.level;
    if (!lv || !inside(lv, x, y)) return false;
    tileSets();
    const t = lv.tiles[idx(lv, x, y)];
    if (!TILE[t] || !walkable(t) || bare.has(t)) return false;
    if (kind !== 'smoke' && wet.has(t)) return false;
    return true;
  },
  // How many cells of this kind the level holds now.
  surfaceCount(kind) {
    const sf = this.level?.surf, code = SURFACES[kind]?.code;
    if (!sf || !code) return 0;
    let n = 0;
    for (let i = 0; i < sf.length; i++) if (sf[i] === code) n++;
    return n;
  },
  surfRoll(kind, turns) {
    if (turns != null) return Math.max(1, turns | 0);
    const t = SURFACES[kind]?.turns ?? 1;
    return Array.isArray(t) ? this.rng.int(t[0], t[1]) : t;
  },
  // Write one cell (code 0 clears it). Keeps lv.fireN and lv.surfV right.
  surfSet(i, code, turns) {
    const lv = this.level;
    if (!lv.surf) { const n = lv.w * lv.h; lv.surf = new Array(n).fill(0); lv.surfT = new Array(n).fill(0); lv.fireN = 0; }
    const was = lv.surf[i];
    if (was === FIRE_CODE) lv.fireN = Math.max(0, (lv.fireN || 0) - 1);
    if (code === FIRE_CODE) lv.fireN = (lv.fireN || 0) + 1;
    lv.surf[i] = code;
    lv.surfT[i] = code ? turns : 0;
    lv.surfV = (lv.surfV || 0) + 1;
    if (was === SMOKE || code === SMOKE || was === FIRE_CODE || code === FIRE_CODE) this.lightDirty?.();
  },
  // Lay a surface ('oil', 'fire' or 'smoke') on (x, y), through the reaction
  // table. Returns what lies there afterwards (a name), or null if nothing could
  // be laid (a wall, water for fire, the fire cap). `turns` overrides the roll.
  addSurface(x, y, kind, turns) {
    const lv = this.level;
    const def = SURFACES[kind];
    if (!def || !this.surfaceFits(x, y, kind)) return null;
    const i = idx(lv, x, y), old = lv.surf ? SURFACE_BY_CODE[lv.surf[i]] || 'none' : 'none';
    const r = REACTIONS[old]?.[kind] ?? kind;
    if (r === 'keep') return old === 'none' ? null : old;
    let name = r, t;
    if (r === 'refresh') { name = old; t = Math.max(lv.surfT[i], this.surfRoll(old, turns)); }
    else if (r === 'ignite') { name = 'fire'; t = turns ?? this.rng.int(FIRE.onOil[0], FIRE.onOil[1]); }
    else t = this.surfRoll(name, turns);
    const code = SURFACES[name]?.code;
    if (!code) return null;
    // The fire cap: a level never holds more than FIRE.cap burning cells.
    if (code === FIRE_CODE && old !== 'fire' && (lv.fireN || 0) >= FIRE.cap) return old === 'none' ? null : old;
    this.surfSet(i, code, t);
    if (r === 'ignite' && old === 'oil') this.surfIgnited(x, y);
    if (code === SMOKE && this.vis?.[i]) this.discover?.('smoke');
    return name;
  },
  // Oil that has just caught. Inside a batch (a turn's tick, one splash) the
  // cells are gathered into one 'ignite' effect when the batch ends; on its own,
  // it is announced at once (so nothing waits unsaved between turns).
  surfIgnited(x, y) {
    (this._ignited ||= []).push([x, y]);
    if (this.vis?.[idx(this.level, x, y)]) this.discover?.('ignition');
    if (!this._surfBatch) this.surfFx();
  },
  surfBatch(fn) {
    this._surfBatch = (this._surfBatch || 0) + 1;
    try { return fn(); } finally { this._surfBatch--; }
  },
  clearSurface(x, y) {
    const lv = this.level;
    if (!lv?.surf || !inside(lv, x, y)) return false;
    const i = idx(lv, x, y);
    if (!lv.surf[i]) return false;
    this.surfSet(i, 0, 0);
    return true;
  },
  // Fire from a splash (an oil flask, a fireball, a barrel going up): the oil
  // under it catches. Called by the splash() wrapper below.
  igniteArea(x, y, r) {
    const lv = this.level;
    if (!lv?.surf) return 0;
    let n = 0;
    this.surfBatch(() => {
      for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
        if (!inside(lv, xx, yy) || lv.surf[idx(lv, xx, yy)] !== OIL) continue;
        if (dist(xx, yy, x, y) > r || !this.blastReaches(x, y, xx, yy)) continue;
        if (this.addSurface(xx, yy, 'fire') === 'fire') n++;
      }
    });
    this.surfFx();
    return n;
  },

  // ---------- every turn ----------
  tickSurfaces() {
    const lv = this.level, s = this.s;
    if (!lv?.surf || s.over) return;
    const smoked = this.surfBatch(() => this.surfTick(lv, s));
    this.surfFx(smoked);
    if (smoked.some(([x, y]) => this.vis?.[idx(lv, x, y)])) this.discover?.('smoke');
    // All gone: drop the layers, so the save and the hot paths stay lean.
    const sf = lv.surf;
    let any = false;
    for (let i = 0; i < sf.length && !any; i++) if (sf[i]) any = true;
    if (!any) { delete lv.surf; delete lv.surfT; lv.fireN = 0; lv.surfV = (lv.surfV || 0) + 1; }
  },
  // One turn of the layer (see the header). Returns the cells that turned to smoke.
  surfTick(lv, s) {
    const n = lv.w * lv.h, sf = lv.surf, st = lv.surfT, w = lv.w;
    // Away from the level for a while: it went on burning without you.
    const gap = lv.surfTurn != null ? s.turn - lv.surfTurn : 1;
    lv.surfTurn = s.turn;
    if (gap > 1) {
      for (let i = 0; i < n; i++) if (sf[i] && (st[i] -= gap - 1) <= 0) this.surfSet(i, 0, 0);
    }
    // Recount the fire (another module may have written the layer directly).
    let fires = 0;
    for (let i = 0; i < n; i++) if (sf[i] === FIRE_CODE) fires++;
    lv.fireN = fires;
    // Spread: burning cells (as they were at the start of the turn) light the oil beside them.
    if (fires) {
      const catches = [];
      for (let i = 0; i < n; i++) {
        if (sf[i] !== FIRE_CODE) continue;
        const x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= lv.h) continue;
          const j = yy * w + xx;
          if (sf[j] === OIL && (FIRE.spread >= 1 || this.rng.chance(FIRE.spread))) catches.push([xx, yy]);
        }
      }
      for (const [x, y] of catches) this.addSurface(x, y, 'fire');
    }
    // Anything on fire standing in oil sets it alight.
    for (const m of [this.player, ...s.monsters]) {
      if (m.hp > 0 && m.status?.burning && sf[idx(lv, m.x, m.y)] === OIL) this.addSurface(m.x, m.y, 'fire');
    }
    // Count down. Fire that burns out may leave smoke.
    const smoked = [];
    for (let i = 0; i < n; i++) {
      if (!sf[i] || --st[i] > 0) continue;
      if (sf[i] === FIRE_CODE && this.rng.chance(FIRE.smoke)) { this.surfSet(i, SMOKE, this.surfRoll('smoke')); smoked.push([i % w, (i / w) | 0]); }
      else this.surfSet(i, 0, 0);
    }
    // Whatever stands in fire catches.
    const p = this.player;
    for (const m of [p, ...s.monsters]) {
      if (m.hp <= 0 || sf[idx(lv, m.x, m.y)] !== FIRE_CODE) continue;
      const was = !!m.status.burning;
      if (!this.addStatus(m, 'burning', FIRE.burning)) continue;
      if (m === p && !was) this.msg('The burning ground sets you alight.', 'bad');
      else if (m !== p && !was && this.canSee(m)) this.msg(`${this.name(m, true)} catches fire.`, 'info');
    }
    return smoked;
  },
  // This turn's effects: oil catching ('ignite') and fire turning to smoke ('smoke').
  surfFx(smoked = []) {
    if (this._surfBatch) return;
    const ign = this._ignited || [];
    this._ignited = null;
    const lv = this.level;
    if (ign.length) {
      const [x, y] = ign[0];
      this.fx.push({ t: 'ignite', x, y, cells: ign });
      if (ign.some(([cx, cy]) => this.vis?.[idx(lv, cx, cy)])) this.msg(ign.length > 2 ? 'The oil catches, and the fire runs across it.' : 'The oil catches.', 'warn');
    }
    if (smoked.length) this.fx.push({ t: 'smoke', x: smoked[0][0], y: smoked[0][1], cells: smoked });
  },

  // ---------- light and sight ----------
  // 'lightSources' filter: every burning cell is a small light.
  surfaceLights(list) {
    const lv = this.level;
    if (!lv?.surf || !lv.fireN) return list;
    const c = this._fireLights;
    if (!c || c.lv !== lv || c.v !== lv.surfV) {
      const out = [];
      for (let i = 0; i < lv.surf.length; i++) if (lv.surf[i] === FIRE_CODE) out.push({ x: i % lv.w, y: (i / lv.w) | 0, r: FIRE.light, kind: 'fire' });
      this._fireLights = { lv, v: lv.surfV, list: out };
    }
    return list.concat(this._fireLights.list);
  },
  // Is (x, y) smoke? (The sight checks in game.js and lantern.js read the layer directly.)
  smokeAt(x, y) { return this.surfaceAt(x, y) === 'smoke'; },
  // Smoke hides what stands in it from anything more than a step away, both ways.
  hiddenBySmoke(a, b) {
    const lv = this.level;
    if (!lv?.surf) return false;
    if (dist(a.x, a.y, b.x, b.y) <= 1) return false;
    return lv.surf[idx(lv, a.x, a.y)] === SMOKE || lv.surf[idx(lv, b.x, b.y)] === SMOKE;
  },

  // ---------- the tooltip ----------
  // { name, desc } for the surface at (x, y), or null.
  surfaceLook(x, y) {
    const k = this.surfaceAt(x, y);
    const d = k && SURFACES[k];
    if (!d) return null;
    const left = this.level.surfT?.[idx(this.level, x, y)] || 0;
    return { kind: k, name: d.name, desc: d.desc, colour: d.colour, glyph: d.glyph, turns: left };
  },
};

// Wrap a few Game methods so surfaces join in without more hooks in game.js:
// fire splashes light oil (splash), you are warned before stepping into fire
// (move), and smoke hides what stands in it (canSee, noticePlayer).
export function installSurfaces(proto) {
  if (proto._surfacesInstalled) return;
  proto._surfacesInstalled = true;
  const splash = proto.splash;
  proto.splash = function splashSurf(x, y, r, fn, colour) {
    const out = splash.call(this, x, y, r, fn, colour);
    if (FIRE_SPLASH.has(colour) && this.level?.surf) this.igniteArea(x, y, Math.max(0, r | 0));
    return out;
  };
  const move = proto.move;
  proto.move = function moveSurf(dx, dy) {
    const p = this.player, lv = this.level, s = this.s;
    if (lv?.surf && p && !s.over && !s.pendingPerks && !p.status?.confused) {
      const x = p.x + dx, y = p.y + dy;
      if (inside(lv, x, y) && lv.surf[idx(lv, x, y)] === FIRE_CODE && lv.surf[idx(lv, p.x, p.y)] !== FIRE_CODE && !this.monsterAt(x, y) && this.walkableAt(x, y)) {
        const i = idx(lv, x, y);
        if (s.trapWarn !== i) {
          s.trapWarn = i;
          this.msg('That floor is burning. Move into it again to walk through the fire.', 'warn');
          this.interrupt = 'trap';
          return false;
        }
      }
    }
    return move.call(this, dx, dy);
  };
  const canSee = proto.canSee;
  proto.canSee = function canSeeSurf(m) {
    if (!canSee.call(this, m)) return false;
    if (this.player?.status?.mind || !this.level?.surf) return true;
    return !this.hiddenBySmoke(m, this.player);
  };
  const notice = proto.noticePlayer;
  proto.noticePlayer = function noticeSurf(m, st, dd, inLos) {
    if (inLos && this.level?.surf && this.hiddenBySmoke(m, this.player)) inLos = false;
    return notice.call(this, m, st, dd, inLos);
  };
}
