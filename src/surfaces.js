// Surfaces: oil, fire and smoke lying on the floor (roadmap group 4, "Surfaces
// core"). Mixed into Game.prototype (bottom of game.js); no DOM here. The data
// (what each surface is, the reaction table, the fire cap) is in
// src/data/surfaces.js; the pack that wires it up is src/packs/surfaces.js.
//
// A level keeps two per-cell layers, made the first time something is laid and
// dropped again when the last of it is gone:
//   lv.surf[i]   the surface's code (0 bare, 1 oil, 2 fire, 3 smoke)
//   lv.surfT[i]  turns it has left
// and lv.surfBy[i] (1: a fire a monster set, so a burn it gives is not your
// kill; made only when such a fire is laid),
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
import { idx, inside, LAYERS, randomFloor, inSpecial } from './mapgen.js';
import { dist } from './fov.js';
import { SURFACES, SURFACE_BY_CODE, REACTIONS, WET_TILES, BARE_TILES, COLD_TILES, FIRE, SPILL, FLASK, TINDER, CONDUCT, FLAMMABLE, GREASE } from './data/surfaces.js';
import { FIRE_SPLASH } from './landmarks.js';

export const OIL = SURFACES.oil.code, FIRE_CODE = SURFACES.fire.code, SMOKE = SURFACES.smoke.code;
// Codes that fire runs along (FLAMMABLE) and that never count down (`lasting`).
// Read from the data each time a level ticks, so a mod's change in setup counts.
const flammableCodes = () => new Set(FLAMMABLE.map((k) => SURFACES[k]?.code).filter(Boolean));
const lastingCodes = () => new Set(Object.values(SURFACES).filter((d) => d.lasting).map((d) => d.code));
const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];

// The layers travel with the level when it is saved or kept.
for (const k of ['surf', 'surfT', 'surfBy']) if (!LAYERS.includes(k)) LAYERS.push(k);

const wet = new Set(), bare = new Set(), cold = new Set();
const tileSets = () => {
  if (!wet.size) for (const n of WET_TILES) if (T[n] != null) wet.add(T[n]);
  if (!cold.size) for (const n of COLD_TILES) if (T[n] != null) cold.add(T[n]);
  if (!bare.size) for (const n of BARE_TILES) if (T[n] != null) bare.add(T[n]);
};

export const surfaceMethods = {
  // Does fire run along this surface (by name)? Oil and tallow grease (FLAMMABLE).
  flammable(kind) { return !!kind && FLAMMABLE.includes(kind); },
  // The surface at (x, y) by name ('oil', 'fire', 'smoke', 'grease'), or null.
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
    if (kind !== 'smoke' && (wet.has(t) || cold.has(t))) return false;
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
    if (!lv.surf) { const n = lv.w * lv.h; lv.surf = new Array(n).fill(0); lv.surfT = new Array(n).fill(0); lv.fireN = 0; delete lv.surfTurn; delete lv.surfBy; }
    const was = lv.surf[i];
    // Whose fire: a monster's (this._fireTheirs while it lights it) stays not
    // yours; any other write, or a relight by you or the world, makes it yours.
    const theirs = code === FIRE_CODE && !!this._fireTheirs && (was !== FIRE_CODE || !!lv.surfBy?.[i]);
    if (theirs && !lv.surfBy) lv.surfBy = new Array(lv.w * lv.h).fill(0);
    if (lv.surfBy) lv.surfBy[i] = theirs ? 1 : 0;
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
    if (r === 'ignite' && this.flammable(old)) this.surfIgnited(x, y, old);
    if (code === SMOKE && this.vis?.[i]) this.discover?.('smoke');
    return name;
  },
  // Oil that has just caught. Inside a batch (a turn's tick, one splash) the
  // cells are gathered into one 'ignite' effect when the batch ends; on its own,
  // it is announced at once (so nothing waits unsaved between turns).
  surfIgnited(x, y, kind = 'oil') {
    (this._ignited ||= []).push([x, y]);
    if (kind !== 'grease') this._ignitedOil = true;
    if (this.vis?.[idx(this.level, x, y)]) this.discover?.('ignition');
    if (!this._surfBatch) this.surfFx();
  },
  // Lay fire inside fn as a monster's (theirs true) or as yours.
  fireTheirs(theirs, fn) {
    const was = this._fireTheirs;
    this._fireTheirs = theirs;
    try { return fn(); } finally { this._fireTheirs = was; }
  },
  // Your fire or the world's reaching a cell already burning (a fire potion's
  // burst, a tinderstick, a vent's blast) relights it: a monster's fire there is yours now.
  fireYours(x, y) {
    const lv = this.level;
    if (lv?.surfBy && inside(lv, x, y) && lv.surf?.[idx(lv, x, y)] === FIRE_CODE) lv.surfBy[idx(lv, x, y)] = 0;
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
        if (!inside(lv, xx, yy)) continue;
        const lit = lv.surf[idx(lv, xx, yy)] === FIRE_CODE; // already burning: relit, so yours
        if (!lit && !this.flammable(SURFACE_BY_CODE[lv.surf[idx(lv, xx, yy)]])) continue;
        if (dist(xx, yy, x, y) > r || !this.blastReaches(x, y, xx, yy)) continue;
        if (lit) { if (!this._fireTheirs) this.fireYours(xx, yy); } // a monster's fire leaves a burning cell whose it was
        else if (this.addSurface(xx, yy, 'fire') === 'fire') n++;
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
    if (!any) { delete lv.surf; delete lv.surfT; delete lv.surfBy; delete lv.surfTurn; lv.fireN = 0; lv.surfV = (lv.surfV || 0) + 1; }
  },
  // One turn of the layer (see the header). Returns the cells that turned to smoke.
  surfTick(lv, s) {
    const n = lv.w * lv.h, sf = lv.surf, st = lv.surfT, w = lv.w;
    // Away from the level for a while: it went on burning without you.
    const gap = lv.surfTurn != null ? s.turn - lv.surfTurn : 1;
    lv.surfTurn = s.turn;
    const burns = flammableCodes(), lasts = lastingCodes();
    if (gap > 1) {
      for (let i = 0; i < n; i++) if (sf[i] && !lasts.has(sf[i]) && (st[i] -= gap - 1) <= 0) this.surfSet(i, 0, 0);
    }
    // Recount the fire (another module may have written the layer directly).
    let fires = 0;
    for (let i = 0; i < n; i++) if (sf[i] === FIRE_CODE) fires++;
    lv.fireN = fires;
    // Spread: burning cells (as they were at the start of the turn) light the oil beside them.
    if (fires) {
      const catches = [], by = lv.surfBy, yours = new Set(); // a catch any fire of yours reaches is yours
      for (let i = 0; i < n; i++) {
        if (sf[i] !== FIRE_CODE) continue;
        const x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= lv.h) continue;
          const j = yy * w + xx;
          if (burns.has(sf[j]) && (FIRE.spread >= 1 || this.rng.chance(FIRE.spread))) { catches.push([xx, yy]); if (!by?.[i]) yours.add(j); }
        }
      }
      for (const [x, y] of catches) this.fireTheirs(!yours.has(y * w + x), () => this.addSurface(x, y, 'fire'));
    }
    // Anything on fire standing in oil sets it alight (a monster's fire stays its own).
    for (const m of [this.player, ...s.monsters]) {
      if (m.hp > 0 && m.status?.burning && burns.has(sf[idx(lv, m.x, m.y)])) this.fireTheirs(!!m.burnNotYours, () => this.addSurface(m.x, m.y, 'fire'));
    }
    // Count down. Fire that burns out may leave smoke.
    const smoked = [];
    for (let i = 0; i < n; i++) {
      if (!sf[i] || lasts.has(sf[i]) || --st[i] > 0) continue;
      if (sf[i] === FIRE_CODE && this.rng.chance(FIRE.smoke)) { this.surfSet(i, SMOKE, this.surfRoll('smoke')); smoked.push([i % w, (i / w) | 0]); }
      else this.surfSet(i, 0, 0);
    }
    // Whatever stands in fire catches.
    const p = this.player;
    for (const m of [p, ...s.monsters]) {
      if (m.hp <= 0 || sf[idx(lv, m.x, m.y)] !== FIRE_CODE) continue;
      if (m !== p && this.harmless(m)) continue; // townsfolk step round it, as they do a splash
      const was = !!m.status.burning, theirs = was && m.burnNotYours;
      if (!this.addStatus(m, 'burning', FIRE.burning)) continue;
      if (theirs || lv.surfBy?.[idx(lv, m.x, m.y)]) m.burnNotYours = true; // a monster's fire, here or spread across the oil: not your kill (nor the fire your burn lights)
      if (m === p && !was) this.msg('The burning ground sets you alight.', 'bad');
      else if (m !== p && !was && !m.disguised && this.canSee(m)) this.msg(`${this.name(m, true)} catches fire.`, 'info'); // a mimic in its disguise is unmasked by the burn's first tick (damage)
    }
    return smoked;
  },
  // This turn's effects: oil catching ('ignite') and fire turning to smoke ('smoke').
  surfFx(smoked = []) {
    if (this._surfBatch) return;
    const ign = this._ignited || [], oil = this._ignitedOil;
    this._ignited = null; this._ignitedOil = false;
    const lv = this.level;
    if (ign.length) {
      const [x, y] = ign[0];
      this.fx.push({ t: 'ignite', x, y, cells: ign });
      if (ign.some(([cx, cy]) => this.vis?.[idx(lv, cx, cy)])) {
        // Said once for a fire, not every turn it runs on across a big patch
        // (s.igniteSaid: the turn it was last said; as roots do, src/roots.js).
        const s = this.s, what = oil ? 'oil' : 'grease';
        if (!(s.igniteSaid != null && s.turn - s.igniteSaid <= 3)) this.msg(ign.length > 2 ? `The ${what} catches, and the fire runs across it.` : `The ${what} catches.`, 'warn');
        s.igniteSaid = s.turn;
      }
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

  // ---------- the player's side: spill, flask, tinderstick (group 4, item 2) ----------
  // Why a spill would be refused right now, or null when it can go ahead.
  spillRefusal() {
    const p = this.player, s = this.s;
    if (s.over || s.pendingPerks) return 'Not now.';
    if (s.depth === 0) return 'Not in Emberwell. Wenna would never let you hear the end of it.';
    if (p.lantern || p.noLantern) return 'You need your lantern in your hand to spill its oil.';
    if (p.status?.burning) return 'Not while you are on fire.';
    // Spilling never empties the lantern: at least one cell's worth, plus 1 to keep.
    if (Math.floor((p.oil - 1) / (SPILL.oil / SPILL.tiles)) < 1) return 'There is not enough oil in your lantern to spill.';
    return null;
  },
  // The cells a spill would soak, best first: your own, then the cell beside you
  // nearest the closest monster you can see (or the first open one). Cells that
  // already hold oil or fire, or that cannot take oil, are skipped.
  spillCells() {
    const p = this.player, lv = this.level, out = [];
    const ok = (x, y) => { const k = this.surfaceAt(x, y); return !this.flammable(k) && k !== 'fire' && this.surfaceFits(x, y, 'oil'); };
    if (ok(p.x, p.y)) out.push([p.x, p.y]);
    const seen = (this.visibleMonsters?.() || []).filter((m) => !this.harmless(m));
    let foe = null, fd = Infinity;
    for (const m of seen) { const d = dist(m.x, m.y, p.x, p.y); if (d < fd) { fd = d; foe = m; } }
    const near = N8.map(([dx, dy]) => [p.x + dx, p.y + dy]).filter(([x, y]) => inside(lv, x, y) && ok(x, y));
    if (foe) near.sort((a, b) => dist(a[0], a[1], foe.x, foe.y) - dist(b[0], b[1], foe.x, foe.y));
    out.push(...near);
    return out;
  },
  // Spill (key p): SPILL.oil from your lantern makes SPILL.tiles cells of oil.
  // Takes a turn (monsters act), so one spill a turn. Returns the number of
  // cells soaked (0 when refused; a refusal costs no time).
  spillOil() {
    const no = this.spillRefusal();
    if (no) { this.msg(no, 'dim'); return 0; }
    const p = this.player, per = SPILL.oil / SPILL.tiles;
    const can = Math.min(SPILL.tiles, Math.floor((p.oil - 1) / per));
    if (!this.spillCells().length) { this.msg('There is nowhere here for the oil to lie.', 'dim'); return 0; }
    let laid = 0;
    this.act(() => {
      const wet = [];
      for (const [x, y] of this.spillCells()) {
        if (wet.length >= can) break;
        if (this.addSurface(x, y, 'oil') === 'oil') wet.push([x, y]);
      }
      if (!wet.length) { this.msg('There is nowhere here for the oil to lie.', 'dim'); return false; }
      const cost = per * wet.length;
      p.oil = Math.max(0, p.oil - cost);
      this.fx.push({ t: 'spill', x: wet[0][0], y: wet[0][1], cells: wet });
      this.msg(`You tip ${cost} oil out of your lantern. It spreads across the floor${wet.length > 1 ? ` in a slick ${wet.length} tiles wide` : ''}, waiting for a spark.`, 'info');
      this.discover?.('spill');
      laid = wet.length;
      return true;
    });
    return laid;
  },
  // A thrown flask's oil burns on where it splashed (after the burst in
  // src/data/items.js): fire on every cell of the FLASK.r square it reaches.
  flaskFire(x, y) {
    const lv = this.level;
    if (!lv) return 0;
    let n = 0;
    this.surfBatch(() => {
      for (let yy = y - FLASK.r; yy <= y + FLASK.r; yy++) for (let xx = x - FLASK.r; xx <= x + FLASK.r; xx++) {
        if (!inside(lv, xx, yy) || !this.blastReaches(x, y, xx, yy)) continue;
        const was = this.surfaceAt(xx, yy);
        const turns = this.flammable(was) ? undefined : this.rng.int(FLASK.turns[0], FLASK.turns[1]);
        if (this.addSurface(xx, yy, 'fire', turns) === 'fire') n++;
      }
    });
    this.surfFx();
    return n;
  },
  // A tinderstick landing on (x, y): oil there catches; bare floor burns for
  // TINDER.bare turns; water puts it out. Returns what lies there afterwards.
  lightTile(x, y) {
    const lv = this.level;
    if (!lv || !inside(lv, x, y)) return null;
    const was = this.surfaceAt(x, y), seen = !!this.vis?.[idx(lv, x, y)];
    if (was === 'fire') { this.fireYours(x, y); if (seen) this.msg('The tinderstick drops into the flames.', 'dim'); this.fx.push({ t: 'ignite', x, y, cells: [[x, y]] }); return 'fire'; }
    const got = this.addSurface(x, y, 'fire', this.flammable(was) ? undefined : TINDER.bare);
    if (got === 'fire') {
      if (!this.flammable(was)) { this.fx.push({ t: 'ignite', x, y, cells: [[x, y]] }); if (seen) this.msg('The floor under it catches and burns.', 'info'); }
      return 'fire';
    }
    // Water (or the fire cap): it goes out with a hiss.
    this.fx.push({ t: 'smoke', x, y, cells: [[x, y]] });
    if (seen) this.msg(this.surfaceFits(x, y, 'fire') ? 'The tinderstick sputters out. There is too much burning already.' : 'The tinderstick hisses out.', 'dim');
    return was;
  },

  // ---------- lightning in water (conduction) ----------
  // Is (x, y) water that carries lightning?
  wetAt(x, y) {
    const lv = this.level;
    if (!lv || !inside(lv, x, y)) return false;
    tileSets();
    return wet.has(lv.tiles[idx(lv, x, y)]);
  },
  // The water joined to (x, y), up to CONDUCT.reach steps (8 ways): a Set of
  // cell indices, or null when (x, y) is dry.
  conductCells(x, y) {
    if (!this.wetAt(x, y)) return null;
    const lv = this.level, w = lv.w, start = idx(lv, x, y);
    const out = new Set([start]);
    let ring = [start];
    for (let step = 0; step < CONDUCT.reach && ring.length; step++) {
      const next = [];
      for (const i of ring) {
        const cx = i % w, cy = (i / w) | 0;
        for (const [dx, dy] of N8) {
          const xx = cx + dx, yy = cy + dy;
          if (!inside(lv, xx, yy)) continue;
          const j = yy * w + xx;
          if (out.has(j) || !wet.has(lv.tiles[j])) continue;
          out.add(j); next.push(j);
        }
      }
      ring = next;
    }
    return out;
  },
  // Would lightning striking any of these creatures run through water to you?
  // (The targeting warning and the bot ask this.)
  shockReachesYou(targets) {
    const p = this.player, lv = this.level;
    if (!lv || !this.wetAt(p.x, p.y)) return false;
    const me = idx(lv, p.x, p.y);
    return (targets || []).some((m) => m && m !== p && this.conductCells(m.x, m.y)?.has(me));
  },
  // Lightning (n damage) has struck `target`: if it stands in water, the water
  // carries CONDUCT.frac of it to every other creature standing in the water
  // joined to it. Called by the damage() wrapper below.
  conduct(target, x, y, n, source) {
    const cells = this.conductCells(x, y);
    if (!cells) return 0;
    const lv = this.level, s = this.s, p = this.player;
    if (!this._shocked || this._shocked.turn !== s.turn) this._shocked = { turn: s.turn, who: new Set() };
    const who = this._shocked.who;
    who.add(target);
    const hurt = [p, ...s.monsters].filter((m) => m.hp > 0 && m !== target && !who.has(m) && cells.has(idx(lv, m.x, m.y)) && (m === p || !this.harmless(m)));
    // The effect shows only the water you can see (a flash out of sight would give it away).
    const shown = [...cells].filter((i) => this.vis?.[i]).map((i) => [i % lv.w, (i / lv.w) | 0]);
    const inSight = shown.length > 0;
    this.fx.push({ t: 'conduct', x, y, cells: shown });
    if (!hurt.length) return 0;
    const dmg = Math.max(1, Math.round(n * CONDUCT.frac));
    if (inSight) this.msg('The lightning runs out through the water!', 'hit');
    this._conducting = true;
    try {
      for (const m of hurt) {
        who.add(m);
        if (m === p) this.msg('The water carries the shock to you!', 'bad');
        this.damage(m, dmg, 'lightning', source);
      }
    } finally { this._conducting = false; }
    if (inSight) this.discover?.('conduction');
    return hurt.length;
  },

  // ---------- the Chandlers' Ward: tallow grease (roadmap group 5) ----------
  // Does the level you are on have the tallow hazard (its district's `hazard`)?
  tallowLevel() { return this.district?.()?.hazard === 'tallow'; },
  // 'levelStart': the first time a tallow level is entered, lay its grease.
  // lv.greased marks it done, so a kept level, a save or a revisit never re-lays it.
  tallowArrive(info) {
    const lv = this.level;
    if (!lv || info?.revisit || lv.greased || !(this.s.depth > 0) || !this.tallowLevel()) return 0;
    return this.layGrease();
  },
  // GREASE.patches blobs of grease on room floors, clear of the arrival point
  // and the stairs. Returns the number of cells laid.
  layGrease() {
    const lv = this.level, rng = this.rng, p = this.player;
    lv.greased = true;
    const keepOff = [[p.x, p.y], lv.start && [lv.start.x, lv.start.y], lv.stairs && [lv.stairs.x, lv.stairs.y], lv.upStairs && [lv.upStairs.x, lv.upStairs.y]].filter(Boolean);
    const clear = (x, y) => keepOff.every(([ax, ay]) => dist(x, y, ax, ay) > GREASE.clear);
    const rooms = lv.rooms || [];
    const inRoom = (x, y) => !rooms.length || rooms.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
    const fits = (x, y) => clear(x, y) && this.surfaceFits(x, y, 'grease') && !this.surfaceAt(x, y);
    let laid = 0;
    for (let k = rng.int(GREASE.patches[0], GREASE.patches[1]); k > 0; k--) {
      const c = randomFloor(lv, rng, (x, y) => fits(x, y) && inRoom(x, y) && !inSpecial(lv, x, y));
      if (!c) break;
      const r = rng.int(GREASE.r[0], GREASE.r[1]);
      for (let yy = c.y - r; yy <= c.y + r; yy++) for (let xx = c.x - r; xx <= c.x + r; xx++) {
        const centre = xx === c.x && yy === c.y;
        if (!inside(lv, xx, yy) || dist(xx, yy, c.x, c.y) > r || !fits(xx, yy)) continue;
        if (!centre && !rng.chance(GREASE.fill)) continue;
        if (this.addSurface(xx, yy, 'grease') === 'grease') laid++;
      }
    }
    return laid;
  },
  // After a new level's arrival handlers (enterLevel): no grease within
  // GREASE.clear steps of where you came in. layGrease keeps off lv.start, where
  // the handlers hold you, so the level is laid the same however you arrive; a
  // fall or a scroll of recall is cleared round here. Returns the cells cleared.
  greaseLanded(x, y) {
    const lv = this.level, c = GREASE.clear;
    if (!lv?.greased) return 0;
    let n = 0;
    for (let yy = y - c; yy <= y + c; yy++) for (let xx = x - c; xx <= x + c; xx++) {
      if (inside(lv, xx, yy) && this.surfaceAt(xx, yy) === 'grease' && this.clearSurface(xx, yy)) n++;
    }
    return n;
  },
  // 'kill': a torch-carrying monster (`tallow: true`) dying on a tallow level,
  // on or beside oil or grease, drops its torch in with chance GREASE.torch.
  // Returns the cell that caught, or null. The fire is whose the death was: one
  // struck down by another monster (source not you) drops a fire that is not
  // yours; with no source (burning, a vent's blast, the cold) it is not yours
  // only if a monster's fire burnt it (m.burnNotYours) or a monster's blast
  // killed it (a barrel it set off, this._fireTheirs), so a fire you or the world start is.
  tallowDeath(m, source) {
    const lv = this.level;
    if (!m || !lv?.surf || !this.mdef(m)?.tallow || !this.tallowLevel()) return null;
    let at = null;
    for (const [dx, dy] of [[0, 0], ...N8]) {
      const x = m.x + dx, y = m.y + dy;
      if (inside(lv, x, y) && this.flammable(this.surfaceAt(x, y))) { at = [x, y]; break; }
    }
    if (!at || !this.rng.chance(GREASE.torch)) return null;
    const [x, y] = at, seen = !!this.vis?.[idx(lv, x, y)] || !!this.vis?.[idx(lv, m.x, m.y)];
    const what = this.surfaceAt(x, y);
    if (seen) this.msg(`${this.name(m, true)} drops its tallow torch into the ${what === 'grease' ? 'grease' : 'oil'}.`, 'warn');
    this.fx.push({ t: 'torch', x, y, cells: [[x, y]] });
    if (this.fireTheirs(source ? source !== this.player : !!m.burnNotYours || !!this._fireTheirs, () => this.addSurface(x, y, 'fire')) !== 'fire') return null;
    if (seen) this.discover?.('tallow');
    return at;
  },

  // ---------- the tooltip ----------
  // { name, desc } for the surface at (x, y), or null.
  surfaceLook(x, y) {
    const k = this.surfaceAt(x, y);
    const d = k && SURFACES[k];
    if (!d) return null;
    const left = this.level.surfT?.[idx(this.level, x, y)] || 0;
    return { kind: k, name: d.name, desc: d.desc, colour: d.colour, glyph: d.glyph, turns: left, lasting: !!d.lasting };
  },
};

// Wrap a few Game methods so surfaces join in without more hooks in game.js:
// fire splashes light oil (splash), you are warned before stepping into fire
// (move), and smoke hides what stands in it (inSight, noticePlayer).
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
  // Lightning that strikes something standing in water runs on through it.
  const damage = proto.damage;
  proto.damage = function damageSurf(target, n, kind, source, crit) {
    if (kind !== 'lightning' || this._conducting || !target || target.hp <= 0 || !this.wetAt(target.x, target.y)) return damage.call(this, target, n, kind, source, crit);
    const x = target.x, y = target.y;
    const out = damage.call(this, target, n, kind, source, crit);
    this.conduct(target, x, y, n, source);
    return out;
  };
  // inSight, not canSee: a potion of clarity (canSee) still senses through smoke.
  const inSight = proto.inSight;
  proto.inSight = function inSightSurf(m) {
    if (!inSight.call(this, m)) return false;
    if (!this.level?.surf) return true;
    return !this.hiddenBySmoke(m, this.player);
  };
  const notice = proto.noticePlayer;
  proto.noticePlayer = function noticeSurf(m, st, dd, inLos) {
    if (inLos && this.level?.surf && this.hiddenBySmoke(m, this.player)) inLos = false;
    return notice.call(this, m, st, dd, inLos);
  };
}
