// District secrets (Long game II, roadmap group 9, item 3). An engine mixin (no
// DOM), registered at the bottom of src/game.js and wired by src/packs/secrets.js;
// the map, numbers and words are in src/data/secrets.js, the Lore tab's progress
// in src/ui-lore.js.
//
// Every live Lore of Ruin entry has a home district (SECRET_HOMES). A district
// is open when the Chronicle (chron.lore: earlier nights only, never tonight's
// finds) knows all but SECRET.missing of its entries. Once a descent, an open
// district gets a guarded side vault: a dead-end room with one plain door, dug
// into rock on one of its depths, picked by seed (secretDepth). On the first
// arrival at that depth or a deeper one of the district, the vault is dug; when
// no rock fits (caves), the next depth of the district tries. Its loot is added
// on top of the level's. Never in today's descent, a walked road or a descent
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
// draws are the same with or without a vault.
//
// The bot has no rule for vaults: the door is a plain door, so its explore
// step walks in and its fight logic meets the guards.
import { SECRET, SECRET_HOMES, SECRET_VAULTS, SECRET_TEXT } from './data/secrets.js';
import { T, TILE } from './tiles.js';
import { idx, inside, inSpecial, distanceMap } from './mapgen.js';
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
// The district's name ('The Cellarways').
export const secretDistrictName = (id) => DISTRICTS.find((d) => d.id === id)?.name || id;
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
    if (!before && secretOpenIn(d, c.lore)) out.push(SECRET_TEXT.nightOpen(secretDistrictName(d)));
  }
  return out;
});

// ---------- digging (pure, on a level) ----------
// A vault w x h behind a door in a wall beside open ground, with a neck of
// `neck` cells between them; everything round it solid rock. Changes nothing:
// returns { x, y, w, h, door, neck, at } or null. at(u, v) maps vault
// coordinates (u away from the door, v across) to the map.
export function findVaultSpot(lv, rng, w, h, neck, ground) {
  const at = (x, y) => (inside(lv, x, y) ? lv.tiles[idx(lv, x, y)] : T.WALL);
  const rock = (x, y) => x > 0 && y > 0 && x < lv.w - 1 && y < lv.h - 1 && at(x, y) === T.WALL && !inSpecial(lv, x, y);
  const spots = [];
  for (let y = 2; y < lv.h - 2; y++) for (let x = 2; x < lv.w - 2; x++) {
    if (at(x, y) !== T.WALL || inSpecial(lv, x, y)) continue;
    for (const [dx, dy] of N4) if (ground(x - dx, y - dy)) spots.push({ x, y, dx, dy });
  }
  rng.shuffle(spots);
  for (const s of spots) {
    const px = s.dy ? 1 : 0, py = s.dx ? 1 : 0; // across
    if (!rock(s.x + px, s.y + py) || !rock(s.x - px, s.y - py)) continue;
    // The neck: rock on both sides of each cell.
    const cells = [];
    let ok = true;
    for (let k = 1; k <= neck && ok; k++) {
      const x = s.x + s.dx * k, y = s.y + s.dy * k;
      if (!rock(x, y) || !rock(x + px, y + py) || !rock(x - px, y - py)) ok = false;
      else cells.push([x, y]);
    }
    if (!ok) continue;
    // The vault, its near side centred on the neck (give or take one).
    const off = Math.max(0, Math.min(w - 1, (w >> 1) + rng.int(-1, 1)));
    const ox = s.x + s.dx * (neck + 1) - px * off, oy = s.y + s.dy * (neck + 1) - py * off;
    const map = (u, v) => [ox + s.dx * u + px * v, oy + s.dy * u + py * v];
    const [ax, ay] = map(0, 0), [bx, by] = map(h - 1, w - 1);
    const x0 = Math.min(ax, bx), y0 = Math.min(ay, by), x1 = Math.max(ax, bx), y1 = Math.max(ay, by);
    for (let y = y0 - 1; y <= y1 + 1 && ok; y++) for (let x = x0 - 1; x <= x1 + 1 && ok; x++) if (!rock(x, y)) ok = false;
    if (!ok) continue;
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, door: { x: s.x, y: s.y }, neck: cells, at: map, deep: h, wide: w, off };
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
  // vault's own stream here). Returns the room, or null with the level as it was.
  digSecretVault(district) {
    const lv = this.level, rng = this.rng, def = SECRET_VAULTS[district];
    const start = lv.start, stairs = lv.stairs;
    const before = distanceMap(lv, start.x, start.y);
    const stairsAt = stairs ? before[idx(lv, stairs.x, stairs.y)] : null;
    const groundT = new Set(SECRET.ground.map((k) => T[k]).filter((t) => t != null));
    const p = this.player;
    const ground = (x, y) => {
      if (!inside(lv, x, y) || !groundT.has(lv.tiles[idx(lv, x, y)]) || inSpecial(lv, x, y) || before[idx(lv, x, y)] < 0) return false;
      if ((start.x === x && start.y === y) || (stairs && stairs.x === x && stairs.y === y) || (p && p.x === x && p.y === y)) return false;
      return !this.monsterAt?.(x, y);
    };
    const sizes = [[rng.int(SECRET.size.w[0], SECRET.size.w[1]), rng.int(SECRET.size.h[0], SECRET.size.h[1])], ...SECRET.fallback];
    const neck = rng.int(SECRET.neck[0], SECRET.neck[1]);
    let spot = null;
    for (const [w, h] of sizes) {
      for (let n = neck; n >= 1 && !spot; n--) spot = findVaultSpot(lv, rng, w, h, n, ground);
      if (spot) break;
    }
    if (!spot) return null;
    const tiles = lv.tiles.slice(), lit = lv.lit.slice(), seen = lv.seen.slice();
    const undo = () => { for (let i = 0; i < tiles.length; i++) { lv.tiles[i] = tiles[i]; lv.lit[i] = lit[i]; lv.seen[i] = seen[i]; } };
    const set = (x, y, t) => { lv.tiles[idx(lv, x, y)] = t; };
    const cells = [];
    for (let y = spot.y; y < spot.y + spot.h; y++) for (let x = spot.x; x < spot.x + spot.w; x++) { set(x, y, T.FLOOR); cells.push([x, y]); }
    for (const [x, y] of spot.neck) set(x, y, T.FLOOR);
    set(spot.door.x, spot.door.y, T.DOOR);
    for (const [x, y] of [...cells, ...spot.neck, [spot.door.x, spot.door.y]]) { const i = idx(lv, x, y); lv.lit[i] = 0; lv.seen[i] = 0; }
    const room = { id: 'secret_vault', district, x: spot.x, y: spot.y, w: spot.w, h: spot.h, door: { ...spot.door }, neck: spot.neck.map((c) => [...c]), found: false };
    const after = this.dressSecretVault(room, spot, def.theme || {});
    // Everything reachable stays reachable, the way down is no shorter, and every
    // walkable cell of the vault is reached through its door.
    const now = distanceMap(lv, start.x, start.y);
    let ok = !stairs || now[idx(lv, stairs.x, stairs.y)] === stairsAt;
    for (let i = 0; i < now.length && ok; i++) if (before[i] >= 0 && now[i] < 0) ok = false;
    for (const [x, y] of cells) if (ok && TILE[lv.tiles[idx(lv, x, y)]]?.walk && now[idx(lv, x, y)] < 0) ok = false;
    if (!ok) { undo(); return null; }
    lv.specials.push(room);
    after();
    this.stockSecretVault(room, def);
    lv.version = (lv.version || 0) + 1;
    this._lmLight = null; // a brazier in the vault is a light (src/landmarks.js)
    this.lightDirty?.();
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
    } else if (th.vents && !th.brazier) {
      const [u, v] = far[0] || corners[0];
      if (lv.tiles[idx(lv, ...spot.at(u, v))] === T.FLOOR) set(u, v, T.BRAZIER);
    }
    // The Chandlers: old tallow on the floor (laid once the vault is kept).
    if (th.grease && this.addSurface) {
      const cells = all.filter(([u, v]) => !isEntry(u, v)).map(([u, v]) => spot.at(u, v));
      later.push(() => { for (const [x, y] of cells) if (lv.tiles[idx(lv, x, y)] === T.FLOOR && rng.chance(th.grease)) this.addSurface(x, y, 'grease'); });
    }
    return () => { for (const f of later) f(); };
  },

  // Guards from the district's own monsters, and the hoard: as the treasure
  // vault (src/data/rooms.js), on top of the level's own loot.
  stockSecretVault(room, def) {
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
    for (let k = 0; k < SECRET.finds; k++) {
      const loot = this.rollLoot(depth + SECRET.findsDeeper, (d) => SECRET.kinds.includes(d.kind));
      if (loot) put(loot.type, loot.extra);
    }
    for (let k = 0; k < SECRET.gold; k++) put('gold', { qty: 20 + depth * rng.int(6, 12) });
    if (rng.chance(SECRET.oil)) put('oil', {});
    if (depth >= SECRET.relicFrom && rng.chance(SECRET.relic)) { const relic = this.rollRelic?.(depth); if (relic) put(relic); }
  },
};
