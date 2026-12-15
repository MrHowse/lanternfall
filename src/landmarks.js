// Landmarks: hand-drawn set pieces stamped into the districts, and the props
// that live in them (oil barrels, braziers, levers, chandeliers). DOM-free.
//
//   stampLandmark(lv, rng, depth, district, content, tools)  called by mapgen,
//     once per level after the special rooms. content.landmarks is the list from
//     the registry (api.addLandmark), content.landmarksUsed the ids this run has
//     already had (each landmark turns up at most once a run).
//   placeLandmark(lv, rng, def, tools)  stamps one def, or returns null.
//   checkLandmark(def)  a list of problems with a def ([] if it is fine): the
//     test helper for modders (see MODDING.md).
//   landmarkMethods  Game methods: first sight, props, interacts, timers.
//   installLandmarks(proto)  wraps a few existing Game methods (once).
//
// A level that has one keeps it as lv.landmark:
//   { id, x, y, w, h, found, props: { 'x,y': propId }, zones: { name: [[x,y]] },
//     marks: { 'x,y': char }, spawns: [{ x, y, monster, asleep }], items: [{ x, y, item }],
//     lair: [x, y] | null, lights: [{ x, y, r }], state: {} }
import { T, TILE } from './tiles.js';
import { idx, inside, tileAt } from './mapgen.js';
import { line, dist } from './fov.js';
import { Rng, hashSeed } from './rng.js';
import { registerChronicleReducer } from './chronicle.js';
import {
  STANDARD, PROPS, WORDS, LANDMARK_TRIES, TUNNEL_MAX, BARREL_BLAST, BRAZIER_LIGHT, BRAZIER_SPILL,
  CHANDELIER, BUCKET_LOADS, BUCKET_PAGE, CASK_VINEGAR, BELL_TURNS, BELL_RADIUS, LOCK_DRAIN_TURNS, LOCK_BED_ITEMS,
  GALLERY_BLAST, WINDOW_TURNS, THRONE_HOLD, CISTERN_TURNS, IVO_DROP, KILN_POURS, LAIR_BAND,
} from './data/landmarks.js';

const WALK = (t) => !!TILE[t]?.walk;
const key = (x, y) => `${x},${y}`;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// Floor a landmark may be drawn over when it sits inside a room or an open cave.
const OPEN_OK = new Set([T.FLOOR, T.RUBBLE, T.WATER, T.FUNGUS]);
// Splash colours that mean fire (fire potions, oil flasks, fireballs, my own blasts).
export const FIRE_SPLASH = new Set(['#ff8a3d', '#ffb347', '#ff7a2a', '#ff6a2a', '#ff9a4a']);
const FIRE_KINDS = new Set(['fire', 'burning']);
const HALL_DEPTH = 15;
const NUMBER_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

// ---------- reading a def ----------
// One legend entry, normalised: { tile (id or null to leave alone), prop, item, monster, asleep, lit, zone, lair, light }.
function entryOf(def, ch) {
  const raw = def.legend && Object.prototype.hasOwnProperty.call(def.legend, ch) ? def.legend[ch] : STANDARD[ch];
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const e = typeof raw === 'string' ? { tile: raw } : { ...raw };
  // A legend object without a tile takes the standard tile for that char, else floor.
  let name = e.tile ?? (typeof STANDARD[ch] === 'string' ? STANDARD[ch] : STANDARD[ch]?.tile) ?? 'FLOOR';
  if (typeof STANDARD[ch] === 'object' && STANDARD[ch] && e.lit == null) e.lit = STANDARD[ch].lit;
  // A chasm needs the umbral tiles; without them it is cracked floor.
  if (name === 'CHASM' && T.CHASM == null) name = 'CRACK';
  e.tile = typeof name === 'number' ? name : T[name];
  if (e.tile == null || !TILE[e.tile]) e.tile = T.FLOOR;
  return e;
}

// The map as rows of single characters, plus its size. Null if it is not usable.
export function compileLandmark(def) {
  if (!def || !Array.isArray(def.map) || !def.map.length) return null;
  const rows = def.map.map((r) => Array.from(String(r)));
  const w = rows[0].length, h = rows.length;
  if (!w || rows.some((r) => r.length !== w)) return null;
  return { rows, w, h };
}

// Problems with a def, as plain sentences. [] means it is good to go.
export function checkLandmark(def) {
  const out = [];
  if (!def || typeof def !== 'object') return ['not an object'];
  if (!def.id) out.push('no id');
  if (!def.name) out.push('no name');
  if (!def.district) out.push('no district');
  if (!Array.isArray(def.map) || !def.map.length) return [...out, 'no map'];
  const rows = def.map.map((r) => Array.from(String(r)));
  const w = rows[0].length;
  rows.forEach((r, i) => { if (r.length !== w) out.push(`row ${i} is ${r.length} wide, not ${w}`); });
  const unknown = new Set();
  for (const r of rows) for (const ch of r) if (entryOf(def, ch) === undefined) unknown.add(ch);
  if (unknown.size) out.push(`no legend entry for ${[...unknown].map((c) => `'${c}'`).join(', ')}`);
  for (const [ch, fn] of Object.entries(def.interact || {})) {
    if (typeof fn !== 'function') out.push(`interact '${ch}' is not a function`);
    if (!rows.some((r) => r.includes(ch))) out.push(`interact '${ch}' is not on the map`);
  }
  for (const [ch, e] of Object.entries(def.legend || {})) {
    const name = typeof e === 'string' ? e : e?.tile;
    if (name != null && typeof name !== 'number' && T[name] == null && name !== 'CHASM') out.push(`legend '${ch}' names an unknown tile ${name}`);
  }
  for (const [ch, e] of Object.entries(def.legend || {})) {
    if (e && typeof e === 'object' && e.prop && !def.props?.[e.prop] && !PROPS[e.prop]) out.push(`legend '${ch}' uses a prop '${e.prop}' that is in neither props nor PROPS`);
  }
  for (const [id, pr] of Object.entries(def.props || {})) {
    if (!pr || !pr.glyph || !pr.name) out.push(`prop '${id}' needs at least a glyph and a name`);
  }
  // Something on the edge has to be walkable, or nothing can get in.
  const edge = [];
  rows.forEach((r, y) => r.forEach((ch, x) => { if (x === 0 || y === 0 || x === w - 1 || y === rows.length - 1) edge.push(ch); }));
  if (!out.length && !edge.some((ch) => { const e = entryOf(def, ch); return e && WALK(e.tile); })) out.push('no way in: nothing walkable on the edge of the map');
  if (def.chance != null && !(def.chance >= 0 && def.chance <= 1)) out.push('chance should be between 0 and 1');
  return out;
}

// ---------- stamping ----------
function openGround(lv, c, def, x0, y0, tools) {
  const { w, h, rows } = c;
  if (x0 < 1 || y0 < 1 || x0 + w > lv.w - 1 || y0 + h > lv.h - 1) return false;
  if (lv.start && lv.start.x >= x0 - 1 && lv.start.x <= x0 + w && lv.start.y >= y0 - 1 && lv.start.y <= y0 + h) return false;
  const inRoom = (lv.rooms || []).some((r) => x0 >= r.x && y0 >= r.y && x0 + w <= r.x + r.w && y0 + h <= r.y + r.h);
  if (!inRoom && lv.kind !== 'caves') return false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (entryOf(def, rows[y][x]) === null) continue;
    const t = lv.tiles[idx(lv, x0 + x, y0 + y)];
    if (!OPEN_OK.has(t)) return false;
    if (tools.inSpecial?.(lv, x0 + x, y0 + y)) return false;
  }
  return true;
}
// Dig from each doorway on the edge, straight out, to the rest of the level.
// Doorways that find nothing are walled up. False if none got through.
function tunnelOut(lv, c, def, x0, y0, tools) {
  const { w, h, rows } = c;
  let any = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x !== 0 && y !== 0 && x !== w - 1 && y !== h - 1) continue;
    const e = entryOf(def, rows[y][x]);
    if (!e || !WALK(e.tile)) continue;
    const [dx, dy] = y === 0 ? [0, -1] : y === h - 1 ? [0, 1] : x === 0 ? [-1, 0] : [1, 0];
    const path = [];
    let cx = x0 + x + dx, cy = y0 + y + dy, ok = false;
    for (let k = 0; k < TUNNEL_MAX; k++) {
      if (cx < 1 || cy < 1 || cx >= lv.w - 1 || cy >= lv.h - 1) break;
      const t = lv.tiles[idx(lv, cx, cy)];
      if (WALK(t) && t !== T.CHASM && !tools.inSpecial?.(lv, cx, cy)) { ok = true; break; } // (a chasm is no way out: group 5, the Wickworks)
      if (t !== T.WALL) break;
      path.push([cx, cy]);
      cx += dx; cy += dy;
    }
    if (ok) { for (const [px, py] of path) lv.tiles[idx(lv, px, py)] = T.FLOOR; any = true; }
    else lv.tiles[idx(lv, x0 + x, y0 + y)] = T.WALL;
  }
  return any;
}

// Stamp one def somewhere on the level: on solid rock (digging its own way in)
// or inside a room or open cave. Tries LANDMARK_TRIES spots; a stamp that cuts
// the level in two is rolled back. Returns the lv.landmark record, or null.
export function placeLandmark(lv, rng, def, tools = {}) {
  const c = compileLandmark(def);
  if (!c || !lv || lv.landmark) return null;
  const { w, h, rows } = c;
  if (w + 2 > lv.w || h + 2 > lv.h) return null;
  // Every spot where it could go (solid rock, or open ground in a
  // room), found with a running count of rock; then up to LANDMARK_TRIES of
  // them, at random, until one stamps cleanly.
  const W = lv.w, sum = new Int32Array((lv.w + 1) * (lv.h + 1));
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    sum[(y + 1) * (W + 1) + x + 1] = (lv.tiles[y * W + x] === T.WALL ? 1 : 0) + sum[y * (W + 1) + x + 1] + sum[(y + 1) * (W + 1) + x] - sum[y * (W + 1) + x];
  }
  const rockIn = (x0, y0, ww, hh) => sum[(y0 + hh) * (W + 1) + x0 + ww] - sum[y0 * (W + 1) + x0 + ww] - sum[(y0 + hh) * (W + 1) + x0] + sum[y0 * (W + 1) + x0];
  const spots = [];
  for (let y0 = 1; y0 + h < lv.h - 1; y0++) for (let x0 = 1; x0 + w < lv.w - 1; x0++) {
    const rock = rockIn(x0, y0, w, h);
    if (rock === w * h) spots.push([x0, y0, true]);
    else if (rock === 0 && openGround(lv, c, def, x0, y0, tools)) spots.push([x0, y0, false]);
  }
  for (let t = 0; t < LANDMARK_TRIES && spots.length; t++) {
    const [x0, y0, rock] = spots.splice(rng.int(0, spots.length - 1), 1)[0];
    const tiles = lv.tiles.slice(), lit = lv.lit.slice();
    const lm = drawLandmark(lv, c, def, x0, y0);
    let ok = rock ? tunnelOut(lv, c, def, x0, y0, tools) : true;
    if (ok && tools.connected && !tools.connected(lv)) ok = false;
    if (!ok) { lv.tiles = tiles; lv.lit = lit; continue; }
    return recordLandmark(lv, lm);
  }
  return null;
}

// Draw the map at (x0, y0), whatever is there, and return its record (not yet kept).
function drawLandmark(lv, c, def, x0, y0) {
  const { w, h, rows } = c;
  const lm = { id: def.id, x: x0, y: y0, w, h, found: false, props: {}, zones: {}, marks: {}, spawns: [], items: [], lair: null, lights: [], state: {} };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x], e = entryOf(def, ch);
    if (!e) continue;
    const X = x0 + x, Y = y0 + y, i = idx(lv, X, Y);
    lv.tiles[i] = e.tile;
    if (e.lit) lv.lit[i] = 1;
    if (e.prop) lm.props[key(X, Y)] = e.prop;
    if (e.zone) (lm.zones[e.zone] ||= []).push([X, Y]);
    if (e.monster) lm.spawns.push({ x: X, y: Y, monster: e.monster, asleep: e.asleep !== false });
    if (e.item) lm.items.push({ x: X, y: Y, item: e.item });
    if (e.lair) lm.lair = [X, Y];
    if (e.light) lm.lights.push({ x: X, y: Y, r: e.light });
    if (def.interact?.[ch]) lm.marks[key(X, Y)] = ch;
  }
  return lm;
}
function recordLandmark(lv, lm) {
  lv.landmark = lm;
  // As a special room it keeps the stairs, traps and other rooms out.
  (lv.specials ||= []).push({ id: 'landmark', lm: lm.id, x: lm.x, y: lm.y, w: lm.w, h: lm.h, door: null, found: true });
  return lm;
}

// Stamp a def at exactly (x0, y0), no questions asked: for tests and the
// landmark kit (tools/landmark-kit.mjs). Returns the record, or null if the map is broken.
export function stampLandmarkAt(lv, def, x0, y0) {
  const c = compileLandmark(def);
  if (!c || x0 < 0 || y0 < 0 || x0 + c.w > lv.w || y0 + c.h > lv.h) return null;
  lv.landmark = null;
  lv.specials = (lv.specials || []).filter((r) => r.id !== 'landmark');
  return recordLandmark(lv, drawLandmark(lv, c, def, x0, y0));
}

// The mapgen hook: at most one landmark a level, each at most once a run.
export function stampLandmark(lv, rng, depth, district, content = {}, tools = {}) {
  const list = content?.landmarks;
  // Only while a run is generating a level (the game hands over its list of
  // landmarks had), or when a caller passes one: never from a stale registry.
  if (!Array.isArray(content?.landmarksUsed)) return null;
  if (!list?.length || !district || !lv || lv.landmark || lv.kind === 'hall' || lv.kind === 'town') return null;
  const used = content.landmarksUsed || [];
  const did = district.id || district;
  const cands = list.filter((d) => d.district === did && !used.includes(d.id) && (!d.depth || (depth >= d.depth[0] && depth <= d.depth[1])));
  if (!cands.length) return null;
  // A stream of its own (contracts: derived from the run's seed), so the level
  // generator's own dice roll exactly as they would without landmarks.
  const own = new Rng(hashSeed(content.landmarkSeed != null ? `${content.landmarkSeed}:landmark:${depth}` : `${rng.s}:landmark:${depth}`));
  rng = own;
  for (const def of rng.shuffle(cands.slice())) {
    if (!rng.chance(def.chance ?? 0.3)) continue;
    const lm = placeLandmark(lv, rng, def, tools);
    if (lm) { if (content.landmarksUsed) content.landmarksUsed.push(def.id); return lm; }
  }
  return null;
}

// ---------- the game side ----------
export const landmarkMethods = {
  landmarkDef(id) {
    const reg = this.reg;
    if (!reg.landmark || reg._landmarkN !== reg.landmarks?.length) {
      reg.landmark = Object.fromEntries((reg.landmarks || []).map((d) => [d.id, d]));
      reg._landmarkN = reg.landmarks?.length;
    }
    return reg.landmark[id] || null;
  },
  // A prop's look and words: the landmark def's own props first, then the shared PROPS.
  propDef(id) {
    if (!id) return null;
    const own = this.level?.landmark && this.landmarkDef(this.level.landmark.id)?.props;
    return own?.[id] || PROPS[id] || null;
  },
  // The landmark on this level and its def, or null.
  landmarkHere() {
    const lm = this.level?.landmark;
    const def = lm && this.landmarkDef(lm.id);
    return def ? { lm, def } : null;
  },
  inLandmark(x, y) {
    const lm = this.level?.landmark;
    return !!lm && x >= lm.x && y >= lm.y && x < lm.x + lm.w && y < lm.y + lm.h;
  },
  zoneHas(lm, zone, x, y) { return (lm.zones?.[zone] || []).some(([a, b]) => a === x && b === y); },

  // ---- run bookkeeping ----
  // 'newRun' and 'leaveLevel': the generator reads which landmarks this run has
  // had (through the registry it is handed); 'levelStart' takes it back.
  landmarkSync() {
    const s = this.s;
    s.landmarksUsed ||= [];
    s.landmarks ||= [];
    this.reg.landmarksUsed = s.landmarksUsed;
    this.reg.landmarkSeed = s.seed;
  },
  // 'levelStart': a new level's landmark brings its sleepers and its loot.
  landmarkArrive(info) {
    this.reg.landmarksUsed = null;
    this.reg.landmarkSeed = null;
    const h = this.landmarkHere();
    if (!h || h.lm.spawned) return;
    const { lm, def } = h;
    lm.spawned = true;
    for (const sp of lm.spawns) {
      if (!this.reg.monster[sp.monster]) continue;
      const at = this.monsterAt(sp.x, sp.y) ? this.freeNear(sp.x, sp.y, 2, { type: sp.monster }) : { x: sp.x, y: sp.y };
      if (at) this.spawn(sp.monster, at.x, at.y, { asleep: sp.asleep });
    }
    for (const it of lm.items) if (this.reg.item[it.item]) this.s.items.push(this.makeItem(it.item, { x: it.x, y: it.y }));
    try { def.arrive?.(this, lm, info); } catch (e) { console.error('Landmark arrive failed:', lm.id, e); }
  },
  // A unique that turned up on this level goes home to its lair.
  lmLair(lm, type) {
    if (!lm.lair) return false;
    const m = this.s.monsters.find((q) => q.type === type && q.hp > 0);
    if (!m) return false;
    const [x, y] = lm.lair;
    const at = !this.monsterAt(x, y) && this.walkableAt(x, y, m) ? { x, y } : this.freeNear(x, y, 3, m);
    if (!at) return false;
    // The band comes too: escorts spawn within 3 tiles of their unique, so take
    // that kind within LAIR_BAND of where it stood.
    const kin = new Set((this.mdef(m).escort || []).map((e) => e.id));
    const band = kin.size ? this.s.monsters.filter((q) => q !== m && q.hp > 0 && kin.has(q.type) && Math.max(Math.abs(q.x - m.x), Math.abs(q.y - m.y)) <= LAIR_BAND) : [];
    m.x = at.x; m.y = at.y;
    for (const q of band) {
      const to = this.freeNear(at.x, at.y, LAIR_BAND + 2, q);
      if (to) { q.x = to.x; q.y = to.y; }
    }
    return true;
  },

  // ---- first sight ----
  noticeLandmark() {
    const lv = this.level, lm = lv?.landmark;
    if (!lm || lm.found || !this.vis) return;
    let seen = false;
    for (let y = lm.y; y < lm.y + lm.h && !seen; y++) for (let x = lm.x; x < lm.x + lm.w; x++) {
      if (this.vis[idx(lv, x, y)] && lv.tiles[idx(lv, x, y)] !== T.WALL) { seen = true; break; }
    }
    if (!seen) return;
    lm.found = true;
    const def = this.landmarkDef(lm.id);
    if (!def) return;
    this.s.landmarks ||= [];
    if (!this.s.landmarks.some((q) => q.id === def.id)) this.s.landmarks.push({ id: def.id, name: def.name, depth: this.s.depth, turn: this.s.turn });
    this.msg(`You have found ${def.name}.`, 'level');
    if (def.found) this.msg(def.found, 'story');
    this.callout?.(lm.x + (lm.w >> 1), lm.y + (lm.h >> 1), def.name, '#ffe2a0', 2);
    this.chronEvent?.({ t: 'landmark', id: def.id, depth: this.s.depth });
    this.checkBounties?.(); // a landmark contract is done now (src/ledger.js)
    this.interrupt = 'room';
  },

  // ---- light ----
  // 'lightSources': braziers, and any landmark cell with a light of its own.
  landmarkLights(list) {
    const lv = this.level;
    if (!lv || !this.s.depth) return list;
    const c = this._lmLight;
    let mine;
    if (c && c.lv === lv && c.v === (lv.version || 0)) mine = c.list;
    else {
      mine = [];
      for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.BRAZIER) mine.push({ x: i % lv.w, y: (i / lv.w) | 0, r: BRAZIER_LIGHT, kind: 'brazier' });
      for (const q of lv.landmark?.lights || []) mine.push({ x: q.x, y: q.y, r: q.r, kind: 'landmark' });
      this._lmLight = { lv, v: lv.version || 0, list: mine };
    }
    if (mine.length) list.push(...mine);
    return list;
  },
  lmChanged() {
    const lv = this.level;
    lv.version = (lv.version || 0) + 1;
    this._lmLight = null;
    this.lightDirty?.();
  },
  setTile(x, y, t) {
    const lv = this.level;
    if (!inside(lv, x, y)) return;
    lv.tiles[idx(lv, x, y)] = t;
  },

  // ---- bumping into props (move() calls this before it gives up on a wall) ----
  // Returns true if it used your turn.
  propBump(x, y) {
    const lv = this.level, p = this.player;
    if (this.ignoreLandmarks || !lv || !inside(lv, x, y) || p.status.confused) return false;
    const t = lv.tiles[idx(lv, x, y)];
    const mark = lv.landmark?.marks?.[key(x, y)];
    if (mark && !WALK(t)) return this.useLandmark(x, y);
    if (t === T.BARREL) return this.shoveBarrel(x, y, x - p.x, y - p.y);
    if (t === T.BRAZIER) return this.bumpBrazier(x, y, x - p.x, y - p.y);
    if (t === T.LEVER) { this.msg(WORDS.lever, 'dim'); return true; }
    return false;
  },
  // 'interact' (g): the cell you stand on, else a fixture next to you.
  landmarkInteract(done, x, y) {
    if (done || this.ignoreLandmarks) return done;
    const lv = this.level, lm = lv?.landmark;
    if (!lm) return false;
    const here = lv.tiles[idx(lv, x, y)];
    if (here === T.ALTAR || here === T.SHOP) return false;
    let at = lm.marks[key(x, y)] ? [x, y] : null;
    if (!at) for (const [dx, dy] of N8) if (lm.marks[key(x + dx, y + dy)] && !WALK(tileAt(lv, x + dx, y + dy))) { at = [x + dx, y + dy]; break; }
    if (!at) return false;
    this.act(() => this.useLandmark(at[0], at[1]));
    return true;
  },
  // Run the landmark handler for the cell at (x, y). True if it took a turn.
  useLandmark(x, y) {
    const h = this.landmarkHere();
    const ch = h?.lm.marks[key(x, y)];
    const fn = ch && h.def.interact?.[ch];
    if (!fn) return false;
    try { return !!fn(this, x, y, h.lm); } catch (e) { console.error('Landmark interact failed:', h.lm.id, e); return false; }
  },

  // ---- barrels ----
  shoveBarrel(x, y, dx, dy) {
    const lv = this.level, fx = x + dx, fy = y + dy, l = this.player.lantern;
    // Nothing is buried (as with a bone cage, src/tells.js): a set-down lantern and a gutterlight keep their cell.
    const lanternThere = l && !l.carriedBy && l.x === fx && l.y === fy && (l.depth ?? this.s.depth) === this.s.depth;
    const ok = inside(lv, fx, fy) && lv.tiles[idx(lv, fx, fy)] === T.FLOOR && !this.monsterAt(fx, fy) && !this.itemsAt(fx, fy).length && !(this.player.x === fx && this.player.y === fy) && !lanternThere && !this.gutterAt?.(fx, fy);
    if (!ok) { this.msg(WORDS.shoveStuck, 'dim'); return false; }
    this.setTile(x, y, T.FLOOR);
    this.setTile(fx, fy, T.BARREL);
    this.lmChanged();
    this.fx.push({ t: 'dust', cells: [[fx, fy]] });
    this.noise(fx, fy, 3, 'shove');
    this.msg(WORDS.shove, 'dim');
    return true;
  },
  // Set off the barrel at (x, y). Barrels its blast reaches catch: they go up
  // at the start of your next turn (lv.fuses), so a chain reads as a chain.
  // theirs: a monster's fire lit it, so the blast (and the chain) is not yours.
  explodeBarrel(x, y, theirs = false) {
    const lv = this.level, p = this.player, i = idx(lv, x, y);
    if (lv.tiles[i] !== T.BARREL || this.s.over) return false;
    const n0 = this.fx.length;
    this.setTile(x, y, T.RUBBLE);
    this.lmChanged();
    lv.fuses = (lv.fuses || []).filter(([fx, fy]) => fx !== x || fy !== y);
    if (this.vis?.[i]) { this.msg(WORDS.barrel, 'bad'); this.callout?.(x, y, 'BOOM', '#ff9a4a', 3); }
    const R = BARREL_BLAST.r, cells = [];
    for (let yy = y - R; yy <= y + R; yy++) for (let xx = x - R; xx <= x + R; xx++) if (inside(lv, xx, yy)) cells.push([xx, yy]);
    this.fx.push({ t: 'dust', cells });
    // Its fire (the splash lighting the oil and grease round it, the slick it lays) is whose the barrel is.
    const blast = () => {
    this.splash(x, y, R, (m) => {
      if (m.hp <= 0) return;
      // A monster's fire hurts as 'scald' (as its tell does, src/tells.js): no kill of yours.
      this.damage(m, this.rng.roll(BARREL_BLAST.dice), theirs && m !== p ? 'scald' : 'fire', m === p || theirs ? null : p);
      if (m.hp > 0 && this.addStatus(m, 'burning', 3) && theirs) m.burnNotYours = true;
    }, '#ff7a2a');
    const S = BARREL_BLAST.slick;
    if (this.addSurface) {
      for (let yy = y - S; yy <= y + S; yy++) for (let xx = x - S; xx <= x + S; xx++) if (inside(lv, xx, yy) && WALK(lv.tiles[idx(lv, xx, yy)])) this.addSurface(xx, yy, 'oil');
      // The slick is alight where the barrel stood; the fire runs out across it over the next turns (src/surfaces.js).
      this.addSurface(x, y, 'fire');
    }
    };
    if (this.fireTheirs) this.fireTheirs(theirs, blast); else blast();
    this.noise(x, y, 9, 'burst');
    let caught = 0;
    for (const [xx, yy] of cells) {
      if (lv.tiles[idx(lv, xx, yy)] !== T.BARREL || (lv.fuses || []).some(([fx, fy]) => fx === xx && fy === yy)) continue;
      (lv.fuses ||= []).push(theirs ? [xx, yy, this.s.turn + 1, 1] : [xx, yy, this.s.turn + 1]);
      caught++;
    }
    if (caught && this.vis?.[i]) this.msg(caught === 1 ? 'The barrel next to it starts to hiss.' : 'The barrels round it start to hiss.', 'warn');
    this.discover?.('barrel');
    this.lmOwnFx(n0);
    return true;
  },
  // Mark effects a landmark pushed itself from index n0 on, so landmarkFx does not
  // read them back next turn as new fire (that would skip the fuse and stretch the blast).
  lmOwnFx(n0) {
    for (let i = Math.max(0, n0); i < this.fx.length; i++) this.fx[i]._lmSelf = 1;
  },
  // Lit fuses that are due.
  burnFuses() {
    const lv = this.level;
    if (!lv.fuses?.length) return;
    const due = lv.fuses.filter((f) => f[2] <= this.s.turn);
    // Barrels you cannot see still go up loud: one line for those, so a chain
    // off in the dark does not just make barrels vanish.
    let unseen = 0, at = null;
    for (const [x, y, , theirs] of due) {
      if (this.s.over) return;
      const hidden = !this.vis?.[idx(lv, x, y)];
      if (this.explodeBarrel(x, y, !!theirs) && hidden) { unseen++; at ||= [x, y]; }
    }
    if (unseen && !this.s.over) {
      this.msg(unseen === 1 ? WORDS.barrelUnseen : WORDS.barrelsUnseen.replace('{n}', NUMBER_WORDS[unseen] || String(unseen)), 'warn');
      if (lv.seen?.[idx(lv, at[0], at[1])]) this.callout?.(at[0], at[1], 'BOOM', '#ff9a4a', 3);
    }
    lv.fuses = lv.fuses.filter((f) => lv.tiles[idx(lv, f[0], f[1])] === T.BARREL);
  },
  // Fire at these cells (or right next to them) sets off barrels. A cell given
  // as [x, y, theirs] is a monster's fire: a barrel only its fire reaches goes up as theirs.
  igniteNear(cells) {
    const lv = this.level, hit = new Map();
    for (const [cx, cy, theirs] of cells) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (inside(lv, x, y) && lv.tiles[idx(lv, x, y)] === T.BARREL) { const i = idx(lv, x, y); hit.set(i, (hit.get(i) ?? true) && !!theirs); }
    }
    for (const [i, theirs] of hit) this.explodeBarrel(i % lv.w, (i / lv.w) | 0, theirs);
    return hit.size;
  },

  // ---- braziers ----
  bumpBrazier(x, y, dx, dy) {
    const s = this.s, i = idx(this.level, x, y);
    // No way for it to fall: say so now, not after a promise that it will.
    if (!this.brazierSpill(x, y, dx, dy).length) { s.brazierWarn = null; this.msg(WORDS.brazierWedged, 'dim'); return false; }
    if (s.brazierWarn !== i) { s.brazierWarn = i; this.msg(WORDS.brazierRock, 'warn'); this.interrupt = 'trap'; return false; }
    s.brazierWarn = null;
    return this.tipBrazier(x, y, dx, dy);
  },
  // Where the coals land if the brazier at (x, y) is pushed along (dx, dy): that
  // way if it is open, else the open way nearest to it (a brazier against a wall
  // topples along it, or back into the room). Never onto you. [] if wedged in.
  brazierSpill(x, y, dx, dy) {
    const lv = this.level, p = this.player;
    const run = (ex, ey) => {
      const cells = [];
      for (let k = 1; k <= BRAZIER_SPILL.len; k++) {
        const cx = x + ex * k, cy = y + ey * k;
        if (!inside(lv, cx, cy) || !WALK(lv.tiles[idx(lv, cx, cy)]) || (cx === p.x && cy === p.y)) break;
        cells.push([cx, cy]);
      }
      return cells;
    };
    const first = run(dx, dy);
    if (first.length) return first;
    const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
      .filter(([ex, ey]) => ex !== dx || ey !== dy)
      .map(([ex, ey]) => ({ ex, ey, dot: (ex * dx + ey * dy) / Math.hypot(ex, ey) }))
      .sort((a, b) => b.dot - a.dot);
    for (const { ex, ey } of dirs) { const c = run(ex, ey); if (c.length) return c; }
    return [];
  },
  tipBrazier(x, y, dx, dy) {
    const cells = this.brazierSpill(x, y, dx, dy);
    if (!cells.length) { this.msg(WORDS.brazierWedged, 'dim'); return false; }
    this.setTile(x, y, T.RUBBLE);
    this.lmChanged();
    this.msg(WORDS.brazierTip, 'warn');
    this.callout?.(x, y, 'SPILLED', '#ff9a4a', 2);
    this.noise(x, y, 5, 'crash');
    this.spillFire(cells);
    return true;
  },
  // Burning coals on these cells: fire surfaces if the surfaces module is in,
  // else a scorch to whatever stands there. Either way, barrels go up.
  spillFire(cells, dice = BRAZIER_SPILL.dice, burning = BRAZIER_SPILL.burning) {
    const p = this.player, n0 = this.fx.length;
    for (const [cx, cy] of cells) {
      this.fx.push({ t: 'splash', x: cx, y: cy, r: 0, colour: '#ff9a4a' });
      if (this.addSurface) this.addSurface(cx, cy, 'fire');
      const who = (cx === p.x && cy === p.y) ? p : this.monsterAt(cx, cy);
      if (who && (!this.addSurface || who !== p)) {
        this.damage(who, this.rng.roll(dice), 'fire', who === p ? null : p);
        if (who.hp > 0) this.addStatus(who, 'burning', burning);
      }
    }
    this.igniteNear(cells);
    this.lmOwnFx(n0);
  },

  // ---- chandeliers ----
  dropChandelier(x, y) {
    const lv = this.level, p = this.player;
    if (lv.tiles[idx(lv, x, y)] !== T.CHANDELIER_FLOOR) return false;
    const cells = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = x + dx, cy = y + dy;
      if (!inside(lv, cx, cy)) continue;
      cells.push([cx, cy]);
      const t = lv.tiles[idx(lv, cx, cy)];
      if (t === T.FLOOR || t === T.CHANDELIER_FLOOR) this.setTile(cx, cy, T.RUBBLE);
    }
    this.lmChanged();
    this.msg(WORDS.chandelier, 'warn');
    this.callout?.(x, y, 'CHANDELIER', '#ffd27a', 3);
    this.fx.push({ t: 'dust', cells });
    this.fx.push({ t: 'splash', x, y, r: 1, colour: '#ffd27a' });
    const hit = this.s.monsters.filter((m) => m.hp > 0 && dist(m.x, m.y, x, y) <= 1);
    if (dist(p.x, p.y, x, y) <= 1) hit.push(p);
    for (const m of hit) this.damage(m, this.rng.roll(CHANDELIER.dice), 'falling chandelier', m === p ? null : p);
    this.noise(x, y, CHANDELIER.noise, 'shatter');
    this.discover?.('chandelier');
    return true;
  },

  // ---- every turn ----
  // Projectiles through chandeliers, fire next to barrels, timers, the roots' hold.
  landmarkTurn() {
    const lv = this.level, p = this.player, s = this.s;
    if (!lv || s.over) return;
    // Held by the roots: you stay asleep-still until they let go.
    if (s.lmHeld) {
      if (p.status.held > 0) p.status.asleep = p.status.held + 1;
      else { delete p.status.asleep; s.lmHeld = false; this.msg(WORDS.throneFree, 'info'); }
    }
    if (!s.depth) return;
    this.burnFuses();
    if (s.over) return;
    this.landmarkFx();
    if (s.over) return;
    // Burning creatures and fire on the floor next to a barrel.
    const near = [];
    for (const m of [p, ...s.monsters]) if (m.hp > 0 && m.status?.burning) near.push([m.x, m.y, !!m.burnNotYours]); // a monster's fire stays theirs through the barrel
    if (this.surfaceAt) {
      for (let i = 0; i < lv.tiles.length; i++) {
        if (lv.tiles[i] !== T.BARREL) continue;
        const x = i % lv.w, y = (i / lv.w) | 0;
        const lit = N8.filter(([dx, dy]) => this.surfaceAt(x + dx, y + dy) === 'fire');
        if (lit.length) near.push([x, y, lit.every(([dx, dy]) => !!lv.surfBy?.[idx(lv, x + dx, y + dy)])]);
      }
    }
    if (near.length) this.igniteNear(near);
    const h = this.landmarkHere();
    if (h?.def.tick && !s.over) { try { h.def.tick(this, h.lm); } catch (e) { console.error('Landmark tick failed:', h.lm.id, e); } }
  },
  // New effects since the last look: shots and beams that pass a chandelier,
  // fire that lands by a barrel.
  landmarkFx() {
    const fx = this.fx, lv = this.level;
    const fresh = [];
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      if (f._lm || f.t === 'level') break;
      f._lm = 1;
      if (!f._lmSelf) fresh.push(f); // a landmark's own blast is not a fresh fire: its chain runs on lv.fuses
    }
    if (!fresh.length) return;
    const drops = [], fire = [];
    const chand = (x, y) => inside(lv, x, y) && lv.tiles[idx(lv, x, y)] === T.CHANDELIER_FLOOR;
    for (const f of fresh.reverse()) {
      if (f.t === 'proj' && f.from && f.to) {
        for (const [x, y] of line(f.from[0], f.from[1], f.to[0], f.to[1])) if (!(x === f.from[0] && y === f.from[1]) && chand(x, y)) drops.push([x, y]);
      } else if (f.t === 'beam' && f.path) {
        for (const [x, y] of f.path) if (chand(x, y)) drops.push([x, y]);
      } else if (f.t === 'splash' && FIRE_SPLASH.has(f.colour)) {
        const r = Math.max(0, f.r | 0);
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) fire.push([f.x + dx, f.y + dy]);
      } else if (f.t === 'dmg' && FIRE_KINDS.has(f.kind)) fire.push([f.x, f.y, !!f.theirs]);
    }
    for (const [x, y] of drops) { this.dropChandelier(x, y); if (this.s.over) return; }
    if (fire.length) this.igniteNear(fire);
  },

  // ---- choices (the bucket and the kiln) ----
  lmChoose(i) {
    const c = this.s.pendingChoice;
    const h = this.landmarkHere();
    if (!c || !h || !c.options[i]) { this.s.pendingChoice = null; return false; }
    if (c.kind === 'lm-bucket') return this.lmBucketPick(h.lm, c.options[i].id);
    if (c.kind === 'lm-kiln') return this.lmKilnPick(h.lm, c.options[i].id);
    return false;
  },

  // The Well-shaft: up to BUCKET_LOADS things go home to your chest, once a run.
  lmBucket(lm) {
    if (lm.state.bucket) { this.msg(WORDS.bucketDone, 'dim'); return false; }
    const opts = this.lmBucketOptions(lm);
    if (!opts.length) { this.msg(WORDS.bucketEmpty, 'dim'); return false; }
    this.s.pendingChoice = {
      kind: 'lm-bucket', lm: true, x: this.player.x, y: this.player.y, title: 'The well bucket',
      text: `Choose up to ${BUCKET_LOADS} things to send up to your lodging in Emberwell. The bucket makes one trip.`,
      options: opts, leave: 'You leave the bucket hanging.',
    };
    this.interrupt = 'choice';
    return false;
  },
  // Number keys reach 9 options: a page of BUCKET_PAGE things, then 'More' when
  // there are more, then 'Haul it up' once something is in. A stack goes in whole,
  // as one load.
  lmBucketOptions(lm) {
    const p = this.player, eq = new Set(Object.values(p.equip));
    const left = BUCKET_LOADS - (lm.state.loaded || 0);
    const all = p.inv.filter((it) => !eq.has(it.id) && this.idef(it).kind !== 'quest');
    const pages = Math.max(1, Math.ceil(all.length / BUCKET_PAGE));
    const page = (lm.state.page || 0) % pages;
    const items = all.slice(page * BUCKET_PAGE, (page + 1) * BUCKET_PAGE);
    const opts = items.map((it) => ({ id: it.id, name: this.itemName(it), desc: `Into the bucket with it${(it.qty || 1) > 1 ? ' (the whole stack, as one load)' : ''}. Room for ${left} more.` }));
    if (pages > 1) opts.push({ id: 'more', name: 'Other things in your pack', desc: `Page ${page + 1} of ${pages}. ${page + 1 < pages ? 'Show the next few.' : 'Back to the first page.'}` });
    if (lm.state.loaded) opts.push({ id: 'haul', name: 'Haul it up', desc: 'Send the bucket up with what is in it now.' });
    return opts;
  },
  lmBucketPick(lm, id) {
    const p = this.player, s = this.s;
    if (id === 'haul') return this.lmBucketHaul(lm);
    if (id === 'more') {
      lm.state.page = (lm.state.page || 0) + 1;
      s.pendingChoice = { ...s.pendingChoice, options: this.lmBucketOptions(lm), rev: (s.pendingChoice?.rev || 0) + 1 };
      return true;
    }
    const it = p.inv.find((x) => x.id === id);
    if (!it) { s.pendingChoice = null; return false; }
    s.town ||= { stock: {}, stash: [], trips: 0 };
    if (!this.stashFits(it)) { this.msg('Your chest at home is full. The bucket would only bring it back.', 'warn'); s.pendingChoice = null; return false; }
    p.inv.splice(p.inv.indexOf(it), 1);
    this.stashAdd(it);
    lm.state.loaded = (lm.state.loaded || 0) + 1;
    (lm.state.sent ||= []).push(this.itemName(it));
    this.msg(`You put ${this.aName(it)} in the bucket.`, 'info');
    const opts = this.lmBucketOptions(lm);
    if (lm.state.loaded >= BUCKET_LOADS || opts.length <= 1) return this.lmBucketHaul(lm);
    // Walking away now still sends what is in it.
    s.pendingChoice = { ...s.pendingChoice, options: opts, leave: WORDS.bucketSent, rev: (s.pendingChoice.rev || 0) + 1 };
    lm.state.bucket = true;
    return true;
  },
  lmBucketHaul(lm) {
    this.s.pendingChoice = null;
    lm.state.bucket = true;
    this.msg(WORDS.bucketSent, 'good');
    this.noise(this.player.x, this.player.y, 2, 'rope');
    this.afterMove();
    return true;
  },

  // The Vintner's Last Cask: one cup, potion or vinegar.
  lmCask(lm) {
    if (lm.state.drawn) { this.msg(WORDS.caskDry, 'dim'); return false; }
    lm.state.drawn = true;
    const p = this.player;
    if (this.rng.chance(0.5)) {
      const r = this.rollLoot(this.s.depth + 2, (d) => d.kind === 'potion');
      if (r) {
        const it = this.makeItem(r.type, { ...r.extra, x: p.x, y: p.y });
        this.identify(r.type);
        this.msg(WORDS.caskGood(this.aName(it)), 'good');
        if (!this.addToInventory(it)) { this.s.items.push(it); this.msg('Your pack is full. You set the cup down.', 'warn'); }
        this.fx.push({ t: 'pickup', x: p.x, y: p.y, colour: this.itemColour(it) });
        return true;
      }
    }
    this.addStatus(p, 'confused', CASK_VINEGAR);
    this.msg(WORDS.vinegar, 'bad');
    this.callout?.(p.x, p.y, 'VINEGAR', '#c0a040', 1);
    return true;
  },

  // The Drowned Belfry: ring it and everything on the level comes to look.
  lmBell(lm, x, y) {
    const s = this.s;
    if ((lm.state.hum || 0) > s.turn) { this.msg(WORDS.bellHum, 'dim'); return false; }
    lm.state.hum = s.turn + 6;
    this.msg(WORDS.bell, 'warn');
    this.callout?.(x, y, 'BONG', '#d8b860', 2);
    this.noise(x, y, BELL_RADIUS, 'bell');
    for (const m of s.monsters) {
      const d = this.mdef(m);
      if (m.hp <= 0 || d.townsfolk || m.peaceful || d.boss || m.disguised) continue;
      m.asleep = false;
      if (!m.hunting) m.investigate = { x, y, t: BELL_TURNS };
    }
    this.discover?.('bell');
    return true;
  },

  // Lock-gate Three: drain the chamber for LOCK_DRAIN_TURNS; the bed holds a few things.
  lmDrain(lm) {
    const s = this.s, lv = this.level;
    if (lm.state.drainUntil) { this.msg(WORDS.drainBusy, 'dim'); return false; }
    const cells = lm.zones.lock || [];
    for (const [x, y] of cells) if (lv.tiles[idx(lv, x, y)] === T.CANAL) this.setTile(x, y, T.FLOOR);
    this.lmChanged();
    lm.state.drainUntil = s.turn + LOCK_DRAIN_TURNS;
    this.msg(WORDS.drain, 'info');
    this.callout?.(lm.x + (lm.w >> 1), lm.y + (lm.h >> 1), 'DRAINED', '#7fc8d8', 2);
    this.fx.push({ t: 'dust', cells });
    this.noise(lm.x + (lm.w >> 1), lm.y + (lm.h >> 1), 8, 'sluice');
    if (!lm.state.bed && cells.length) {
      lm.state.bed = true;
      const n = this.rng.int(LOCK_BED_ITEMS[0], LOCK_BED_ITEMS[1]);
      const free = this.rng.shuffle(cells.slice());
      for (let k = 0; k < n && k < free.length; k++) {
        const r = this.rollLoot(s.depth + 1, (d) => d.kind !== 'quest');
        if (r) s.items.push(this.makeItem(r.type, { ...r.extra, x: free[k][0], y: free[k][1] }));
      }
      this.msg('Things glint in the mud of the canal bed.', 'loot');
    }
    return true;
  },
  lmDrainTick(lm) {
    const s = this.s, lv = this.level;
    if (!lm.state.drainUntil || s.turn < lm.state.drainUntil) return;
    lm.state.drainUntil = 0;
    for (const [x, y] of lm.zones.lock || []) if (lv.tiles[idx(lv, x, y)] === T.FLOOR) this.setTile(x, y, T.CANAL);
    this.lmChanged();
    this.msg(WORDS.refill, 'info');
    // Standing on the bed, you are in the canal now: go in as you would by walking (as the ice's thaw does).
    if (this.inCanal?.() && !this.player.swim) this.enterWater?.();
    // So does what else stood there: a monster that cannot swim scrambles out
    // (src/ice.js, thawCells), and a set-down lantern is washed to the quay.
    const bed = new Set((lm.zones.lock || []).map(([x, y]) => idx(lv, x, y)));
    for (const m of s.monsters) {
      if (m.hp <= 0 || m.fell || !bed.has(idx(lv, m.x, m.y)) || !this.inCanal?.(m.x, m.y) || this.canSwim?.(m)) continue;
      const at = this.iceExit?.(m);
      if (at) this.moveMonster(m, at.x, at.y);
      if (at && this.canSee(m)) this.msg(`${this.name(m, true)} scrambles out of the water.`, 'info');
    }
    const l = this.player.lantern;
    if (l && !l.carriedBy && (l.depth ?? s.depth) === s.depth && bed.has(idx(lv, l.x, l.y)) && this.lanternDropNear) {
      const at = this.lanternDropNear(l.x, l.y);
      if (at.x !== l.x || at.y !== l.y) { this.player.lantern = { ...l, x: at.x, y: at.y }; this.lightDirty?.(); }
    }
  },

  // The Great Kiln: the weapon in your hand and one more go in; one comes out.
  lmKiln(lm) {
    if ((lm.state.pours || 0) >= KILN_POURS) { this.msg(WORDS.kilnCold, 'dim'); return false; }
    const opts = this.lmKilnOptions();
    if (opts?.relic) { this.msg(WORDS.kilnRelic, 'dim'); return false; }
    if (!opts) { this.msg(WORDS.kilnNone, 'dim'); return false; }
    this.s.pendingChoice = {
      kind: 'lm-kiln', lm: true, x: this.player.x, y: this.player.y, title: 'The Great Kiln',
      text: `The kiln wants the weapon in your hand (${this.itemName(opts.hand)}) and one more. Choose the second. What comes out is the better of the two, one better again.`,
      options: opts.list, leave: 'You step back from the heat.',
    };
    this.interrupt = 'choice';
    return false;
  },
  lmKilnOptions() {
    const p = this.player, hand = p.inv.find((it) => it.id === p.equip.weapon);
    const meltable = (it) => { const d = this.idef(it); return d.kind === 'weapon' && !d.relic && d.kind !== 'quest'; };
    if (!hand) return null;
    if (!meltable(hand)) return this.idef(hand).kind === 'weapon' ? { relic: true } : null;
    const others = p.inv.filter((it) => it !== hand && meltable(it)).slice(0, 9);
    if (!others.length) return null;
    return { hand, list: others.map((it) => ({ id: it.id, name: this.itemName(it), desc: `Pours: ${this.lmKilnPreview(hand, it)}` })) };
  },
  // The weapon the kiln would pour from a and b: { type, ench, affix }.
  kilnResult(a, b) {
    const da = this.idef(a), db = this.idef(b);
    const va = (da.value || 0) + 0.01 * (avgDice(da.dmg) + (da.acc || 0) / 10), vb = (db.value || 0) + 0.01 * (avgDice(db.dmg) + (db.acc || 0) / 10);
    const base = va >= vb ? a : b;
    const out = { type: base.type, ench: Math.max(a.ench || 0, b.ench || 0) + 1 };
    // The better affix: a good one before a trade-off, then the one on the
    // better-enchanted piece. A bad affix burns off in the fire (src/data/affixes.js).
    const rank = (it) => ({ good: 2, trade: 1 }[this.reg.affix?.[it.affix]?.tone] ?? (this.reg.affix?.[it.affix] ? 0 : 1));
    const af = [a, b].filter((it) => it.affix && rank(it) > 0).sort((x, y) => rank(y) - rank(x) || (y.ench || 0) - (x.ench || 0))[0];
    if (af) out.affix = af.affix;
    return out;
  },
  lmKilnPreview(a, b) {
    const r = this.kilnResult(a, b);
    // Untried pieces keep their secrets until the kiln pours (src/curses.js).
    if (a.veiled || b.veiled) return `${this.itemName({ type: r.type, id: -1, qty: 1 })}, its plus untold`;
    return this.itemName({ ...r, id: -1, qty: 1 });
  },
  lmKilnPick(lm, id) {
    const p = this.player, s = this.s;
    const hand = p.inv.find((it) => it.id === p.equip.weapon), other = p.inv.find((it) => it.id === id);
    s.pendingChoice = null;
    if (!hand || !other || (lm.state.pours || 0) >= KILN_POURS) return false;
    const r = this.kilnResult(hand, other);
    p.inv.splice(p.inv.indexOf(other), 1);
    const keep = { ...hand, type: r.type, ench: r.ench };
    if (r.affix) keep.affix = r.affix; else delete keep.affix;
    delete keep.cursed; delete keep.veiled; // the kiln burns out a curse, and what it pours you know (src/curses.js)
    if (hand.cursed) delete hand.cursed;
    if (hand.veiled) delete hand.veiled;
    Object.assign(hand, keep);
    lm.state.pours = (lm.state.pours || 0) + 1;
    this.msg(WORDS.kiln, 'good');
    this.msg(`You take back ${this.aName(hand)}.`, 'loot');
    this.callout?.(p.x, p.y, 'POURED', '#ff8a3a', 2);
    this.fx.push({ t: 'kindle', x: p.x, y: p.y });
    this.discover?.('kiln');
    this.afterMove();
    return true;
  },

  // The Bellows Gallery: one breath of fire down the gallery.
  lmBellows(lm) {
    if (lm.state.spent) { this.msg(WORDS.bellowsSpent, 'dim'); return false; }
    lm.state.spent = true;
    const p = this.player, cells = lm.zones.blast || [], n0 = this.fx.length;
    this.msg(WORDS.bellows, 'warn');
    this.callout?.(lm.x + (lm.w >> 1), lm.y + (lm.h >> 1), 'WHOOMPH', '#ff7a2a', 3);
    this.fx.push({ t: 'dust', cells });
    for (const [x, y] of cells) {
      this.fx.push({ t: 'splash', x, y, r: 0, colour: '#ff9a4a' });
      if (this.addSurface) this.addSurface(x, y, 'fire');
    }
    const inZone = (a) => cells.some(([x, y]) => a.x === x && a.y === y);
    for (const m of [...this.s.monsters, p]) {
      if (m.hp <= 0 || !inZone(m)) continue;
      this.damage(m, this.rng.roll(GALLERY_BLAST.dice), 'fire', m === p ? null : p);
      if (m.hp > 0) this.addStatus(m, 'burning', GALLERY_BLAST.burning);
    }
    this.noise(p.x, p.y, 9, 'burst');
    this.igniteNear(cells);
    this.lmOwnFx(n0);
    return true;
  },

  // The Window of First Dawn: stand in its light WINDOW_TURNS turns and see the whole level, once.
  lmWindowTick(lm) {
    const p = this.player;
    if (lm.state.dawn) return;
    if (!this.zoneHas(lm, 'dawn', p.x, p.y)) { lm.state.stand = 0; return; }
    lm.state.stand = (lm.state.stand || 0) + 1;
    if (lm.state.stand === 1) this.msg(WORDS.windowStand, 'info');
    if (lm.state.stand < WINDOW_TURNS) return;
    lm.state.dawn = true;
    this.revealMap();
    this.fx.push({ t: 'radiance', x: lm.x + (lm.w >> 1), y: lm.y + 1, r: 24 });
    this.callout?.(p.x, p.y, 'FIRST DAWN', '#fff1a8', 3);
    this.msg(WORDS.window, 'magic');
    this.discover?.('first_dawn');
  },

  // The Root Throne: sit, mend, and be held.
  lmThrone(lm, x, y) {
    const p = this.player;
    if (p.x !== x || p.y !== y) { this.msg('You would have to sit in it. Step onto the throne first.', 'dim'); return false; }
    if (lm.state.sat) { this.msg(WORDS.throneGone, 'dim'); return false; }
    lm.state.sat = true;
    this.heal(p, p.maxHp);
    for (const k of ['poison', 'burning']) delete p.status[k];
    p.status.held = THRONE_HOLD;
    p.status.asleep = THRONE_HOLD + 1;
    this.s.lmHeld = true;
    this.msg(WORDS.throne, 'good');
    this.callout?.(x, y, 'HELD', '#9ac070', 2);
    return true;
  },
  // True once a landmark's one-off fixture has been used up (the side panel stops offering it).
  lmSpent(lm) {
    const st = lm?.state || {};
    return !!(st.sat || st.bucket || st.spent || st.drawn || (st.pours || 0) >= KILN_POURS);
  },
  lmThroneTick() {
    const p = this.player, lm = this.level.landmark;
    // A hint the first time you stand on it.
    if (!lm || lm.state.sat || lm.state.hinted) return;
    if (lm.props[key(p.x, p.y)] === 'throne') { lm.state.hinted = true; this.msg('You stand before the Root Throne. Press g to sit.', 'info'); }
  },

  // The Old Cistern: the water goes into the next room for CISTERN_TURNS, or back.
  lmSluice(lm) {
    const s = this.s;
    if (lm.state.flooded) { this.lmSluiceSet(lm, false); this.msg(WORDS.sluiceOut, 'info'); return true; }
    this.lmSluiceSet(lm, true);
    lm.state.until = s.turn + CISTERN_TURNS;
    this.msg(WORDS.sluiceIn, 'info');
    this.callout?.(lm.x + (lm.w >> 1), lm.y + (lm.h >> 1), 'FLOODED', '#5fb0d8', 2);
    if (!lm.state.bed) {
      lm.state.bed = true;
      const pool = this.rng.shuffle((lm.zones.pool || []).slice());
      for (let k = 0; k < Math.min(2, pool.length); k++) {
        const r = this.rollLoot(s.depth, (d) => d.kind !== 'quest');
        if (r) s.items.push(this.makeItem(r.type, { ...r.extra, x: pool[k][0], y: pool[k][1] }));
      }
      if (pool.length) this.msg('The cistern floor is bare now, but for a few things the water kept.', 'loot');
    }
    return true;
  },
  lmSluiceSet(lm, flood) {
    const lv = this.level, s = this.s;
    const room = lm.zones.room || [], pool = lm.zones.pool || [];
    const [dry, wet] = flood ? [pool, room] : [room, pool];
    for (const [x, y] of wet) {
      const t = lv.tiles[idx(lv, x, y)];
      if (t === T.FLOOR || t === T.RUBBLE) this.setTile(x, y, T.WATER);
      // Water puts fire out, and carries oil and smoke off (src/surfaces.js).
      this.clearSurface?.(x, y);
    }
    for (const [x, y] of dry) if (lv.tiles[idx(lv, x, y)] === T.WATER) this.setTile(x, y, T.FLOOR);
    for (const m of [this.player, ...s.monsters]) if (m.hp > 0 && m.status?.burning && wet.some(([x, y]) => m.x === x && m.y === y)) delete m.status.burning;
    lm.state.flooded = flood;
    if (!flood) lm.state.until = 0;
    this.fx.push({ t: 'dust', cells: wet });
    this.noise(lm.x + (lm.w >> 1), lm.y + (lm.h >> 1), 6, 'sluice');
    this.lmChanged();
  },
  lmSluiceTick(lm) {
    if (!lm.state.flooded || this.s.turn < lm.state.until) return;
    this.lmSluiceSet(lm, false);
    this.msg(WORDS.sluiceBack, 'info');
  },

  // Saint Ivo's Steps: the chasm at their foot goes down two depths, not one.
  ivoFall(who, why) {
    const s = this.s, p = this.player, lv = this.level, lm = lv?.landmark;
    if (who !== p || why !== 'jump' || lm?.id !== 'ivo_steps' || !this.zoneHas(lm, 'drop', p.x, p.y)) return null;
    const depth = s.depth, to = depth + IVO_DROP.depths;
    if (to >= HALL_DEPTH || this.carriesDawnstone?.()) return null;
    this.msg(WORDS.ivo, 'warn');
    this.fx.push({ t: 'unweave', x: p.x, y: p.y });
    const n = Math.min(this.rng.roll(IVO_DROP.dice), p.hp - 1);
    if (n > 0) this.damage(p, n, 'a fall', null);
    if (s.over) return true;
    const mark = this.logMark();
    this.enterLevel(to, { fell: true });
    const text = `You land, a long way down, on ${this.placeName ? this.placeName(to) : `depth ${to}`}.`;
    const crash = this.logAfter(mark).findLast((e) => /^You crash down into /.test(e.text));
    if (crash) crash.text = text; else this.msg(text, 'story');
    this.interrupt = 'fall';
    this.discover?.('fell');
    this.chronEvent?.({ t: 'fell', depth: to });
    this.emit('fell', p, depth);
    return true;
  },

  // ---- the tooltip ----
  propLook(x, y) {
    const lm = this.level?.landmark;
    const id = lm?.props?.[key(x, y)];
    const P = this.propDef(id);
    if (!P) return null;
    return { ...TILE[this.level.tiles[idx(this.level, x, y)]], name: P.name, desc: P.desc };
  },
};

function avgDice(d) {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(String(d || ''));
  return m ? (Number(m[1]) * (Number(m[2]) + 1)) / 2 + Number(m[3] || 0) : Number(d) || 0;
}

// Wrap a few Game methods so landmarks join in without more hooks in game.js:
// first sight (noticeRooms), the bucket and kiln choices (choose), prop
// tooltips (tileLook), and Saint Ivo's two-depth drop (fallTo).
export function installLandmarks(proto) {
  if (proto._landmarksInstalled) return;
  proto._landmarksInstalled = true;
  const notice = proto.noticeRooms;
  proto.noticeRooms = function noticeRooms(...a) { const r = notice.apply(this, a); this.noticeLandmark(); return r; };
  const choose = proto.choose;
  proto.choose = function chooseLm(i) { return this.s.pendingChoice?.lm ? this.lmChoose(i) : choose.call(this, i); };
  const look = proto.tileLook;
  proto.tileLook = function tileLookLm(x, y) { return this.propLook(x, y) || (look ? look.call(this, x, y) : null); };
  const fall = proto.fallTo;
  if (fall) proto.fallTo = function fallToLm(who, why = 'jump') { return this.ivoFall(who, why) ?? fall.call(this, who, why); };
}

// The Chronicle counts the landmarks you have found (chron.totals.landmarks) and
// remembers which ones, with the night you first saw each (chron.flags.landmarks).
registerChronicleReducer('landmark', (c, e) => {
  c.totals.landmarks = (c.totals.landmarks || 0) + 1;
  const seen = (c.flags.landmarks ||= {});
  if (e.id && seen[e.id] == null) seen[e.id] = c.night;
});
