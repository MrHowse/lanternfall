// District secrets (Long game II, roadmap group 9, item 3). An engine mixin (no
// DOM), registered at the bottom of src/game.js and wired by src/packs/secrets.js;
// the map, numbers and words are in src/data/secrets.js, the Lore tab's progress
// in src/ui-lore.js.
//
// Every live Lore of Ruin entry has a home district (SECRET_HOMES). A district
// is open when the Chronicle (chron.lore: earlier nights only, never tonight's
// finds) knows all but SECRET.missing of its entries. Once a descent, an open
// district gets a guarded side vault: a dead-end room with one plain door on
// one of its depths, picked by seed (secretDepth). On the first arrival at that
// depth or a deeper one of the district, the vault is placed: dug into rock,
// or, where there is none to spare, a one-door room of the level taken over,
// or walls raised round it on open ground (caves). When nothing fits, the next
// depth of the district tries. Its hoard mostly gathers the level's own loose finds, plus one new one. Never in today's descent, a walked road or a descent
// with memories off (s.flame.off), nor with game.noSecrets (sim --no-secrets).
//
// Per-level state (plain JSON, saved with the level): lv.secretPlaced (the
// placer has looked at this level), and { id: 'secret_vault', district, x, y,
// w, h, door, neck, found } in lv.specials. Per-run state: s.secrets =
// { districtId: depth | 'none' } (where the vault went; 'none': no rock on any
// depth). The Chronicle is unchanged: the Night card says when a night's finds
// open a district (the night's-end hook below).
//
// Digging runs on its own seed stream, `${seed}:secret:${depth}` (onLevelStream
// part 'secret'), never the level's or the arrival's, so the level's other
// draws are the same with or without a vault. One thing below it changes: a
// vault relic is made (legend().made), so a deeper treasure vault that would
// have rolled it rolls another relic on the same draw (no relic twice a run).
//
// The bot has no rule for vaults: the door is a plain door, so its explore
// step walks in when it explores that part of the level (not always: it may
// take the stairs first), and its fight logic meets the guards.
import { SECRET, SECRET_HOMES, SECRET_VAULTS, SECRET_TEXT } from './data/secrets.js';
import { T, TILE, transparent } from './tiles.js';
import { idx, inside, inSpecial, distanceMap } from './mapgen.js';
import { computeFov } from './fov.js';
import { hashSeed } from './rng.js';
import { registerNightEnd } from './chronicle.js';
import { DISTRICTS } from './data/districts.js';
import { WORKS } from './data/works.js';

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---------- the map (pure) ----------
export const SECRET_DISTRICTS = Object.keys(SECRET_HOMES);
// The district an entry belongs to, or null.
export function secretHome(id) {
  for (const d of SECRET_DISTRICTS) if (SECRET_HOMES[d].includes(id)) return d;
  return null;
}
// How far a district is opened: { have, n, need, open }. `known(id)` says
// whether an entry is known; or pass a { id: night } object (chron.lore).
export function secretProgress(district, known) {
  const ids = SECRET_HOMES[district] || [];
  const k = typeof known === 'function' ? known : (id) => known?.[id] != null;
  const have = ids.filter((id) => k(id)).length, need = Math.max(0, ids.length - SECRET.missing);
  return { have, n: ids.length, need, open: ids.length > 0 && have >= need };
}
export const secretOpenIn = (district, lore) => secretProgress(district, lore).open;
// The district's name ('The Cellarways'). With inText, a leading 'The' is
// lower-cased for use mid-sentence ('the Cellarways'), as game.depthName does.
export function secretDistrictName(id, inText = false) {
  const name = DISTRICTS.find((d) => d.id === id)?.name || id;
  return inText ? name.replace(/^The /, 'the ') : name;
}
// The depth a descent on `seed` puts a district's vault on (or below, if that one has no rock).
export function secretDepth(seed, district) {
  const d = typeof district === 'string' ? DISTRICTS.find((x) => x.id === district) : district;
  if (!d) return null;
  const [lo, hi] = d.depths;
  return lo + (hashSeed(`${seed}:secret:${d.id}`) % (hi - lo + 1));
}

// The Night card: a district opened by tonight's finds. chron.lore[id] is the
// night it was found, so an entry found tonight has c.lore[id] === c.night.
registerNightEnd((c) => {
  const out = [];
  for (const d of SECRET_DISTRICTS) {
    const before = secretProgress(d, (id) => c.lore?.[id] != null && c.lore[id] < c.night).open;
    if (!before && secretOpenIn(d, c.lore)) out.push(SECRET_TEXT.nightOpen(secretDistrictName(d, true)));
  }
  return out;
});

// ---------- finding a place (pure, on a level) ----------
// What can be seen from the way in: a fixed reach from the start (and lit ground in
// its line of sight), not the arriving lantern's and not where you landed, so the
// vault stands where it stands however you come in (as the Remnants' hold).
function startSight(lv, start, reach) {
  const sight = new Uint8Array(lv.w * lv.h), reach2 = (reach + 0.5) ** 2;
  computeFov(start.x, start.y, 22, (x, y) => !inside(lv, x, y) || !transparent(lv.tiles[idx(lv, x, y)]), (x, y) => {
    if (!inside(lv, x, y)) return;
    const i = idx(lv, x, y);
    if ((x - start.x) ** 2 + (y - start.y) ** 2 <= reach2 || lv.lit[i]) sight[i] = 1;
  });
  return sight;
}

// A spot is { x, y, w, h, door, neck, ring, at, deep, wide, off }: the vault's
// floor (a rectangle), its one door, the passage from the door to it (`neck`),
// any walls to raise round it (`ring`), and at(u, v), which maps vault
// coordinates (u away from the door, v across) to the map. Finding one changes
// nothing. `ok(x, y)` says whether a cell of open ground may be used.

// The spot for a rectangle whose door is next to one of its sides.
export function spotFor(rect, door, neck = [], ring = []) {
  const dx = door.x < rect.x ? 1 : door.x >= rect.x + rect.w ? -1 : 0;
  const dy = dx ? 0 : door.y < rect.y ? 1 : -1;
  const px = dy ? 1 : 0, py = dx ? 1 : 0;
  const ox = dx < 0 ? rect.x + rect.w - 1 : rect.x, oy = dy < 0 ? rect.y + rect.h - 1 : rect.y;
  const at = (u, v) => [ox + dx * u + px * v, oy + dy * u + py * v];
  const deep = dy ? rect.h : rect.w, wide = dy ? rect.w : rect.h;
  const last = neck.length ? neck[neck.length - 1] : [door.x, door.y];
  const off = dy ? last[0] - rect.x : last[1] - rect.y;
  return { ...rect, door: { x: door.x, y: door.y }, neck, ring, at, deep, wide, off };
}

// 'dig': a vault w x h dug into solid rock behind a wall next to open ground,
// joined to it by a neck of `neck` cells, with rock all round.
export function digSpot(lv, rng, w, h, neck, ok, doorOk = () => true) {
  const at = (x, y) => (inside(lv, x, y) ? lv.tiles[idx(lv, x, y)] : T.WALL);
  const rock = (x, y) => x > 0 && y > 0 && x < lv.w - 1 && y < lv.h - 1 && at(x, y) === T.WALL && !inSpecial(lv, x, y);
  const spots = [];
  for (let y = 2; y < lv.h - 2; y++) for (let x = 2; x < lv.w - 2; x++) {
    if (!rock(x, y) || !doorOk(x, y)) continue;
    for (const [dx, dy] of N4) if (ok(x - dx, y - dy)) spots.push({ x, y, dx, dy });
  }
  rng.shuffle(spots);
  for (const s of spots) {
    const px = s.dy ? 1 : 0, py = s.dx ? 1 : 0; // across
    if (!rock(s.x + px, s.y + py) || !rock(s.x - px, s.y - py)) continue;
    // The neck: rock on both sides of each cell.
    const cells = [];
    let good = true;
    for (let k = 1; k <= neck && good; k++) {
      const x = s.x + s.dx * k, y = s.y + s.dy * k;
      if (!rock(x, y) || !rock(x + px, y + py) || !rock(x - px, y - py)) good = false;
      else cells.push([x, y]);
    }
    if (!good) continue;
    // The vault, its near side centred on the neck (give or take one).
    const off = Math.max(0, Math.min(w - 1, (w >> 1) + rng.int(-1, 1)));
    const ox = s.x + s.dx * (neck + 1) - px * off, oy = s.y + s.dy * (neck + 1) - py * off;
    const [ax, ay] = [ox, oy], [bx, by] = [ox + s.dx * (h - 1) + px * (w - 1), oy + s.dy * (h - 1) + py * (w - 1)];
    const x0 = Math.min(ax, bx), y0 = Math.min(ay, by), x1 = Math.max(ax, bx), y1 = Math.max(ay, by);
    for (let y = y0 - 1; y <= y1 + 1 && good; y++) for (let x = x0 - 1; x <= x1 + 1 && good; x++) if (!rock(x, y)) good = false;
    if (!good) continue;
    return spotFor({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, { x: s.x, y: s.y }, cells);
  }
  return null;
}

// 'room': a room of the level (lv.rooms) that already has one way in and
// nothing in it: its floor all open ground, and every cell round it solid
// but the one door.
export function roomSpot(lv, rng, ok) {
  const walk = (x, y) => inside(lv, x, y) && !!TILE[lv.tiles[idx(lv, x, y)]]?.walk;
  const rooms = rng.shuffle((lv.rooms || []).filter((r) => !r.keep && r.w >= 3 && r.h >= 3 && r.w * r.h >= 12 && r.w * r.h <= 48));
  for (const r of rooms) {
    let good = true;
    for (let y = r.y; y < r.y + r.h && good; y++) for (let x = r.x; x < r.x + r.w && good; x++) if (!ok(x, y)) good = false;
    if (!good) continue;
    const ways = [];
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
      if (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) continue;
      if (walk(x, y)) ways.push([x, y]);
    }
    if (ways.length !== 1) continue;
    const [x, y] = ways[0], t = lv.tiles[idx(lv, x, y)];
    const corner = (x === r.x - 1 || x === r.x + r.w) && (y === r.y - 1 || y === r.y + r.h);
    if (corner || (t !== T.DOOR && t !== T.OPEN) || inSpecial(lv, x, y)) continue;
    return spotFor({ x: r.x, y: r.y, w: r.w, h: r.h }, { x, y });
  }
  return null;
}

// 'raise': walls put up round a w x h vault on open ground, with open ground
// all round the walls so nothing is cut off; the door in the middle of a side.
export function raiseSpot(lv, rng, w, h, ok) {
  const cands = [];
  for (let y = 1; y + h + 3 < lv.h - 1; y++) for (let x = 1; x + w + 3 < lv.w - 1; x++) cands.push([x, y]);
  rng.shuffle(cands);
  for (const [bx, by] of cands) {
    let good = true;
    for (let y = by; y < by + h + 4 && good; y++) for (let x = bx; x < bx + w + 4 && good; x++) if (!ok(x, y)) good = false;
    if (!good) continue;
    const rect = { x: bx + 2, y: by + 2, w, h };
    const ring = [];
    for (let y = rect.y - 1; y <= rect.y + h; y++) for (let x = rect.x - 1; x <= rect.x + w; x++) {
      if (x >= rect.x && y >= rect.y && x < rect.x + w && y < rect.y + h) continue;
      ring.push([x, y]);
    }
    const side = rng.int(0, 3);
    const door = [
      { x: rect.x + (w >> 1), y: rect.y - 1 }, { x: rect.x + (w >> 1), y: rect.y + h },
      { x: rect.x - 1, y: rect.y + (h >> 1) }, { x: rect.x + w, y: rect.y + (h >> 1) },
    ][side];
    return spotFor(rect, door, [], ring.filter(([x, y]) => x !== door.x || y !== door.y));
  }
  return null;
}

export const secretsMethods = {
  // Are district secrets on this descent?
  secretsOn() {
    const s = this.s;
    return !!s && !s.flame?.off && !s.daily && !s.walk && !this.noSecrets && !this.reg?.noSecrets;
  },
  // Is a district's vault open, by the Chronicle this descent began with?
  secretOpen(district) { return secretOpenIn(district, this.s?.chron?.lore); },
  // The vault on this level, if it has one.
  secretVault(lv = this.level) { return (lv?.specials || []).find((r) => r.id === 'secret_vault') || null; },

  // ---------- placing (levelStart, first arrival) ----------
  placeSecretVault() {
    const s = this.s, lv = this.level;
    if (!lv || !(s?.depth > 0) || lv.secretPlaced) return null;
    lv.secretPlaced = true;
    if (!this.secretsOn() || !lv.start) return null;
    const d = this.districtFor?.(s.depth);
    if (!d || !SECRET_VAULTS[d.id] || !SECRET_HOMES[d.id]) return null;
    if (s.secrets?.[d.id] != null || !this.secretOpen(d.id)) return null;
    if (s.depth < secretDepth(s.seed, d)) return null;
    const room = this.onLevelStream(s.depth, 'secret', () => this.digSecretVault(d.id));
    s.secrets ||= {};
    if (room) s.secrets[d.id] = s.depth;
    else if (s.depth >= d.depths[1]) s.secrets[d.id] = 'none';
    if (room) this.emit('secretVault', room);
    return room;
  },

  // Dig, dress and stock the district's vault on this level (this.rng is the
  // vault's own stream here). Tries each of SECRET.ways in turn: dig into rock,
  // take over a room with one door, raise walls on open ground. Returns the
  // room, or null with the level as it was.
  digSecretVault(district) {
    const lv = this.level, rng = this.rng, def = SECRET_VAULTS[district];
    const start = lv.start, stairs = lv.stairs, p = this.player;
    const before = distanceMap(lv, start.x, start.y);
    const stairsAt = stairs ? before[idx(lv, stairs.x, stairs.y)] : null;
    const groundT = new Set(SECRET.ground.map((k) => T[k]).filter((t) => t != null));
    const plainT = new Set(SECRET.plain.map((k) => T[k]).filter((t) => t != null));
    // Open ground you can reach, clear of everything: no stairs, nobody, nothing
    // lying there (an echo of the last night, a gutterlight), out of sight of the way in.
    const sight = startSight(lv, start, SECRET.sight);
    const taken = new Set();
    for (const [x, y] of lv.lastNight?.path || []) taken.add(idx(lv, x, y));
    if (lv.lastNight) taken.add(idx(lv, lv.lastNight.x, lv.lastNight.y));
    for (const q of lv.gutters || []) taken.add(idx(lv, q.x, q.y));
    const clear = (x, y, kinds) => {
      if (!inside(lv, x, y)) return false;
      const i = idx(lv, x, y);
      if (!kinds.has(lv.tiles[i]) || inSpecial(lv, x, y) || before[i] < 0 || sight[i] || taken.has(i)) return false;
      if ((start.x === x && start.y === y) || (stairs && stairs.x === x && stairs.y === y) || (p && p.x === x && p.y === y)) return false;
      return !this.monsterAt?.(x, y) && !this.itemsAt?.(x, y).length && !this.trapAt?.(x, y) && !this.surfaceAt?.(x, y);
    };
    const ground = (x, y) => clear(x, y, groundT), plain = (x, y) => clear(x, y, plainT);
    const unseen = (x, y) => !sight[idx(lv, x, y)];
    const [w0, h0] = [rng.int(SECRET.size.w[0], SECRET.size.w[1]), rng.int(SECRET.size.h[0], SECRET.size.h[1])];
    const sizes = [[w0, h0], ...SECRET.fallback.filter(([w, h]) => w !== w0 || h !== h0)];
    const neck = rng.int(SECRET.neck[0], SECRET.neck[1]);
    const finders = {
      dig: () => { for (const [w, h] of sizes) for (let n = neck; n >= 1; n--) { const sp = digSpot(lv, rng, w, h, n, ground, unseen); if (sp) return sp; } return null; },
      room: () => roomSpot(lv, rng, plain),
      raise: () => { for (const [w, h] of sizes) { const sp = raiseSpot(lv, rng, w, h, plain); if (sp) return sp; } return null; },
    };
    const tiles = lv.tiles.slice(), lit = lv.lit.slice(), seen = lv.seen.slice();
    const undo = () => { for (let i = 0; i < tiles.length; i++) { lv.tiles[i] = tiles[i]; lv.lit[i] = lit[i]; lv.seen[i] = seen[i]; } };
    for (const way of SECRET.ways) {
      for (let attempt = 0; attempt < SECRET.attempts; attempt++) {
        const spot = finders[way]?.();
        if (!spot) break;
        const room = this.buildSecretVault(district, spot, def, way);
        // Everything reachable stays reachable, the way down is no shorter, and
        // every walkable cell of the vault is reached through its door.
        const now = distanceMap(lv, start.x, start.y);
        let good = !stairs || now[idx(lv, stairs.x, stairs.y)] === stairsAt;
        for (let i = 0; i < now.length && good; i++) if (before[i] >= 0 && now[i] < 0 && TILE[lv.tiles[i]]?.walk) good = false;
        for (let y = room.y; y < room.y + room.h && good; y++) for (let x = room.x; x < room.x + room.w && good; x++) {
          const i = idx(lv, x, y);
          if (TILE[lv.tiles[i]]?.walk && now[i] < 0) good = false;
        }
        if (!good) { undo(); continue; }
        lv.specials.push(room);
        room.after();
        delete room.after;
        this.stockSecretVault(room, def, sight);
        lv.version = (lv.version || 0) + 1;
        this._lmLight = null; // a brazier in the vault is a light (src/landmarks.js)
        this.lightDirty?.();
        return room;
      }
    }
    return null;
  },

  // Lay the vault's tiles on a spot (undone by the caller if it fails the checks).
  buildSecretVault(district, spot, def, way) {
    const lv = this.level;
    const set = (x, y, t) => { const i = idx(lv, x, y); lv.tiles[i] = t; lv.lit[i] = 0; lv.seen[i] = 0; };
    for (let y = spot.y; y < spot.y + spot.h; y++) for (let x = spot.x; x < spot.x + spot.w; x++) set(x, y, T.FLOOR);
    for (const [x, y] of spot.neck) set(x, y, T.FLOOR);
    for (const [x, y] of spot.ring) set(x, y, T.WALL);
    set(spot.door.x, spot.door.y, T.DOOR);
    const room = { id: 'secret_vault', district, way, x: spot.x, y: spot.y, w: spot.w, h: spot.h, door: { ...spot.door }, neck: spot.neck.map((c) => [...c]), found: false };
    Object.defineProperty(room, 'after', { value: this.dressSecretVault(room, spot, def.theme || {}), enumerable: false, configurable: true });
    return room;
  },

  // The district's look, from existing tiles. Returns a function to run once
  // the vault is kept (the surfaces and vent lines, which live outside lv.tiles).
  dressSecretVault(room, spot, th) {
    const lv = this.level, rng = this.rng;
    const set = (u, v, t) => { const [x, y] = spot.at(u, v); lv.tiles[idx(lv, x, y)] = t; };
    const D = spot.deep, W = spot.wide;
    const all = [];
    for (let u = 0; u < D; u++) for (let v = 0; v < W; v++) all.push([u, v]);
    const inner = all.filter(([u, v]) => u > 0 && v > 0 && u < D - 1 && v < W - 1);
    const corners = rng.shuffle([[D - 1, 0], [D - 1, W - 1], [0, 0], [0, W - 1]]);
    const later = [];
    // The cell just inside the neck stays dry floor: you always have somewhere to stand.
    const isEntry = (u, v) => u === 0 && v === spot.off;
    if (th.rootBed) for (const [u, v] of all) set(u, v, T.ROOT_BED);
    if (th.water) for (const [u, v] of all) if (!isEntry(u, v) && rng.chance(th.water)) set(u, v, T.WATER);
    if (th.canal) for (const [u, v] of inner) if (rng.chance(th.canal)) set(u, v, T.CANAL);
    if (th.rubble) for (const [u, v] of all) if (!isEntry(u, v) && rng.chance(th.rubble)) set(u, v, T.RUBBLE);
    if (th.hanging) for (const [u, v] of all) if (u > 0 && rng.chance(th.hanging)) set(u, v, T.HANGING_ROOTS);
    // Props in the far corners (a corner never cuts a room in two).
    const far = corners.filter(([u]) => u === D - 1);
    if (th.casks) for (const [u, v] of far.slice(0, th.casks)) set(u, v, T.CASK);
    if (th.roots) for (const [u, v] of far.slice(0, th.roots)) set(u, v, T.ROOTS);
    if (th.brazier) for (const [u, v] of far.slice(0, th.brazier)) set(u, v, T.BRAZIER);
    if (th.kiln) for (const [u, v] of far.slice(0, th.kiln)) set(u, v, T.KILN_COLD);
    // The Nave: glass pillars inside the corners, and a chandelier over the middle.
    if (th.glass && D >= 4 && W >= 5) for (const [u, v] of [[1, 1], [1, W - 2], [D - 2, 1], [D - 2, W - 2]]) set(u, v, T.GLASS);
    if (th.chandelier) {
      const cu = D >> 1, cv = W >> 1;
      set(cu, cv, T.CHANDELIER_FLOOR);
      room.chandelier = spot.at(cu, cv);
    }
    // The Wickworks: a line of bellows vents across the vault, a step in, on its own beat.
    if (th.vents && lv.works?.runs) {
      const line = [];
      for (let v = 0; v < W; v++) { set(1, v, T.GRATE); line.push(spot.at(1, v)); }
      const period = rng.int(WORKS.period[0], WORKS.period[1]);
      const run = { x: line[0][0], cells: line, period, phase: rng.int(0, period - 1), vault: true };
      later.push(() => { lv.works.runs = [...lv.works.runs, run]; });
    } else if (th.vents) {
      // A level with no vent lines of its own (the foundry's caves): a brazier instead.
      const c = far.find(([u, v]) => lv.tiles[idx(lv, ...spot.at(u, v))] === T.FLOOR);
      if (c) set(c[0], c[1], T.BRAZIER);
    }
    // The Chandlers: old tallow on the floor (laid once the vault is kept).
    if (th.grease && this.addSurface) {
      const cells = all.filter(([u, v]) => !isEntry(u, v)).map(([u, v]) => spot.at(u, v));
      later.push(() => { for (const [x, y] of cells) if (lv.tiles[idx(lv, x, y)] === T.FLOOR && rng.chance(th.grease)) this.addSurface(x, y, 'grease'); });
    }
    return () => { for (const f of later) f(); };
  },

  // vault (src/data/rooms.js) in kind, but mostly gathered from the level itself (SECRET.gather).
  // vault (src/data/rooms.js), on top of the level's own loot.
  stockSecretVault(room, def, sight = this.vis) {
    const s = this.s, depth = s.depth, rng = this.rng, lv = this.level;
    const bad = new Set([T.CANAL, T.GRATE, T.DOOR]);
    const plain = (x, y) => !bad.has(lv.tiles[idx(lv, x, y)]) && !(room.chandelier && room.chandelier[0] === x && room.chandelier[1] === y);
    const fits = (id) => { const m = this.reg.monster[id]; return m && depth >= m.depth[0] && depth <= m.depth[1]; };
    let pool = (def.guards || []).filter(fits);
    if (!pool.length) pool = (def.guards || []).filter((id) => this.reg.monster[id]);
    const n = rng.int(def.count?.[0] ?? 2, def.count?.[1] ?? 3);
    room.guards = 0;
    for (let k = 0; k < n && pool.length; k++) {
      const id = rng.weighted(pool, (x) => this.reg.monster[x].freq || 1);
      const asleep = k === 0 || rng.chance(SECRET.asleep);
      // The Nave's first guard sleeps under the chandelier, as in the Choir Loft.
      let m = null;
      if (k === 0 && room.chandelier && !this.monsterAt(room.chandelier[0], room.chandelier[1])) m = this.spawn(id, room.chandelier[0], room.chandelier[1], { asleep: true });
      else { const at = this.spotIn(room, (x, y) => !bad.has(lv.tiles[idx(lv, x, y)]) || (this.reg.monster[id].swim && lv.tiles[idx(lv, x, y)] === T.CANAL)); if (at) m = this.spawn(id, at.x, at.y, { asleep }); }
      if (m) room.guards++;
    }
    const put = (type, extra = {}) => {
      if (!this.reg.item[type]) return null;
      const at = this.spotIn(room, (x, y) => plain(x, y) && !this.itemsAt(x, y).length);
      if (!at) return null;
      const it = this.makeItem(type, { ...extra, x: at.x, y: at.y });
      s.items.push(it);
      return it;
    };
    // Gather loose finds from elsewhere on the level (out of sight, outside
    // other special rooms), the vault's own stream choosing which.
    const loose = s.items.filter((it) => it.x != null && it.y != null && this.reg.item[it.type]
      && SECRET.kinds.includes(this.reg.item[it.type].kind) && !inSpecial(lv, it.x, it.y)
      && !sight?.[idx(lv, it.x, it.y)]);
    room.gathered = 0;
    for (const it of rng.shuffle(loose).slice(0, SECRET.gather || 0)) {
      const at = this.spotIn(room, (x, y) => plain(x, y) && !this.itemsAt(x, y).length);
      if (!at) break;
      it.x = at.x; it.y = at.y;
      room.gathered++;
    }
    for (let k = 0; k < SECRET.finds; k++) {
      const loot = this.rollLoot(depth + SECRET.findsDeeper, (d) => SECRET.kinds.includes(d.kind));
      if (loot) put(loot.type, loot.extra);
    }
    for (let k = 0; k < SECRET.gold; k++) put('gold', { qty: 20 + depth * rng.int(6, 12) });
    if (rng.chance(SECRET.oil)) put('oil', {});
    if (depth >= SECRET.relicFrom && rng.chance(SECRET.relic)) { const relic = this.rollRelic?.(depth); if (relic) put(relic); }
  },
};
