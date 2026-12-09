// Umbral architecture: the numbers, and the umbral "rooms" the map generator
// can dig. The rule itself (dark only) and falls live in src/umbral.js, the
// knock in src/echo.js, the wiring in src/packs/umbral.js.
//
// An umbral room is an ordinary room def (see src/data/rooms.js) with
// `umbral: true` and `weight: 0` (so the usual special-room picker leaves it
// alone), plus:
//   dig(lv, rng, depth, tools)  make the room in solid rock and return it as
//                               { x, y, w, h, door, ... } (plain data), or null.
//                               tools: { T, wallSpots, solid, set, lit, unlit, rect }.
//   umbralWeight                how often it is picked for an umbral level, or
//   chance                      rolled on its own for every umbral level instead.
//   depth: [from, to], found (shown on first sight), populate(game, room).
// placeUmbral() (called once from src/mapgen.js) checks every room it digs:
// if anything that could be walked to before now needs an umbral tile to reach,
// the room is undone. Umbral tiles never sit on the way to the stairs.
import { T, TILE } from '../tiles.js';
import { BRAZIER_LIGHT } from './landmarks.js';

// From this depth on, this share of levels get umbral features (1 or 2 of the
// weighted ones; the ones with their own `chance` are rolled separately).
export const UMBRAL_FROM = 3;
export const UMBRAL_TO = 13;
export const UMBRAL_LEVEL_CHANCE = 0.45;
export const UMBRAL_TWO_CHANCE = 0.35;
// The glowcap puzzle at a gallery's entrance.
export const GLOWCAP_CHANCE = 0.3;
export const GLOWCAP_RADIUS = 2.3;
// Falls: damage dice, and how deep a fall can still go (falls stop above the Warden's hall).
export const FALL_DICE = '2d4';
// Being spat out of a closing arch.
export const ARCH_DICE = '1d4';
// The knock: how far the echo carries, through closed doors (halved), and the
// quieter knock (Gloamling, Night walker). Sleepers it touches wake this often.
export const KNOCK_RADIUS = 10;
export const KNOCK_QUIET_RADIUS = 7;
export const KNOCK_QUIET_NOISE = 5;
export const KNOCK_WAKE = 0.5;
// Echo silhouettes, by hit points: small < 10, medium < 30, large < 60, else huge.
export const ECHO_SIZES = [[10, 'small', 0.55], [30, 'medium', 0.75], [60, 'large', 0.95], [Infinity, 'huge', 1.2]];
// Gloamglass.
export const GLOAM_TURNS = 20;
export const SHARD_RADIUS = 3;
export const SHARD_TURNS = 10;
// How far monsters notice you while you stand in a shard's dark.
export const SHARD_NOTICE = 4;

// ---------------------------------------------------------------------------
// The rooms.
export const UMBRAL_ROOMS = [
  {
    id: 'chasm_gallery', name: 'chasm gallery', umbral: true, weight: 0, umbralWeight: 3, depth: [UMBRAL_FROM, UMBRAL_TO], loot: 0,
    found: 'A gallery over nothing. A bridge you can’t quite see runs to a ledge with something on it.',
    // Local layout, u away from the door (0..12), v across (0..4):
    //   u 0       a balcony of floor;
    //   u 1..9    the drop, with a bridge along v = 2;
    //   u 10..12  a 3x3 ledge (v 1..3).
    dig(lv, rng, depth, k) {
      const room = k.room(13, 5);
      if (!room) return null;
      const { at } = room;
      for (let u = 0; u < 13; u++) for (let v = 0; v < 5; v++) {
        let t = T.CHASM;
        if (u === 0) t = T.FLOOR;
        else if (u <= 9 && v === 2) t = T.UMBRAL_BRIDGE;
        else if (u >= 10 && v >= 1 && v <= 3) t = T.FLOOR;
        const [x, y] = at(u, v);
        k.set(x, y, t);
      }
      k.set(room.door.x, room.door.y, rng.chance(0.75) ? T.DOOR : T.OPEN);
      k.unlit(room);
      const [lx0, ly0] = at(10, 1), [lx1, ly1] = at(12, 3);
      room.ledge = k.rect(lx0, ly0, lx1, ly1);
      const [bx0, by0] = at(1, 2), [bx1, by1] = at(9, 2);
      room.bridge = k.rect(bx0, by0, bx1, by1);
      // Now and then a glowcap grows on the balcony, and its light reaches the bridge.
      if (rng.chance(GLOWCAP_CHANCE)) {
        const [gx, gy] = at(0, rng.chance(0.5) ? 0 : 4);
        k.set(gx, gy, T.FUNGUS);
        room.glowcap = { x: gx, y: gy, lit: [] };
        for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) {
          if (Math.hypot(x - gx, y - gy) <= GLOWCAP_RADIUS) { k.lit(x, y); room.glowcap.lit.push(y * lv.w + x); }
        }
      }
      return room;
    },
    populate(g, r) {
      g.umbralEvict?.(r);
      const depth = g.s.depth, ledge = r.ledge || r;
      for (let i = 0; i < 2; i++) {
        const loot = g.rollLoot(depth + 2, (d) => d.kind !== 'gold');
        const at = loot && g.spotIn(ledge, (x, y) => !g.itemsAt(x, y).length);
        if (at) g.s.items.push(g.makeItem(loot.type, { ...loot.extra, x: at.x, y: at.y }));
      }
      const at = g.spotIn(ledge, (x, y) => !g.itemsAt(x, y).length);
      if (at) g.s.items.push(g.makeItem('gold', { qty: 20 + depth * g.rng.int(5, 9), x: at.x, y: at.y }));
    },
  },
  {
    id: 'night_door', name: 'night cache', umbral: true, weight: 0, umbralWeight: 2, depth: [UMBRAL_FROM, UMBRAL_TO], loot: 0,
    found: 'A sealed room behind a door that isn’t there. Someone kept things here, out of the light.',
    // A 4x4 cache in solid rock, behind an umbral arch set straight into a wall.
    dig(lv, rng, depth, k) {
      const room = k.room(4, 4, true);
      if (!room) return null;
      for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) k.set(x, y, T.FLOOR);
      k.set(room.door.x, room.door.y, T.UMBRAL_DOOR);
      k.unlit(room);
      return room;
    },
    populate(g, r) {
      g.umbralEvict?.(r);
      const depth = g.s.depth;
      const loot = g.rollLoot(depth + 2, (d) => d.kind !== 'gold');
      if (loot) g.placeIn(r, loot.type, loot.extra);
      g.placeIn(r, g.rng.chance(0.6) ? 'gloam_vial' : 'gloam_shard', {});
      if (g.rng.chance(0.5)) g.placeIn(r, 'gold', { qty: 15 + depth * g.rng.int(3, 7) });
    },
  },
  {
    id: 'lightless_stair', name: 'lightless stair', umbral: true, weight: 0, chance: 0.25, depth: [UMBRAL_FROM, UMBRAL_TO],
    found: 'A passage that stops for no good reason. The end of it is darker than the rest.',
    // A short dead-end passage; its last step is an umbral stair.
    dig(lv, rng, depth, k) {
      const len = rng.int(3, 5);
      const room = k.passage(len);
      if (!room) return null;
      for (const [x, y] of room.cells) k.set(x, y, T.FLOOR);
      const [sx, sy] = room.cells[room.cells.length - 1];
      k.set(sx, sy, T.UMBRAL_STAIR);
      room.stair = { x: sx, y: sy };
      delete room.cells;
      k.unlit(room);
      return room;
    },
    populate(g, r) { g.umbralEvict?.(r); },
  },
];

// ---------------------------------------------------------------------------
// Placement. Called from generateLevel after the special rooms, before the
// stairs are placed (the stairs never go inside a special room, so never onto
// a ledge or into a cache).
//   rooms: the registry's room defs (the umbral ones are picked out here).
//   tools: { connected, distanceMap, inSpecial } from src/mapgen.js.
const WALK = (t) => !!TILE[t]?.walk && !TILE[t]?.umbral && t !== T.CHASM;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function placeUmbral(lv, rng, depth, maxDepth, rooms, tools) {
  if (!lv || !lv.start || depth < UMBRAL_FROM || depth >= maxDepth - 1 || lv.kind === 'hall' || lv.kind === 'town') return;
  const defs = (rooms || []).filter((d) => d.umbral && typeof d.dig === 'function' && depth >= (d.depth?.[0] ?? UMBRAL_FROM) && depth <= (d.depth?.[1] ?? UMBRAL_TO));
  if (!defs.length || !rng.chance(UMBRAL_LEVEL_CHANCE)) return;
  const picked = [];
  const weighted = defs.filter((d) => d.chance == null);
  const n = rng.chance(UMBRAL_TWO_CHANCE) ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const d = rng.weighted(weighted, (x) => (picked.includes(x) ? 0 : x.umbralWeight ?? 1));
    if (d) picked.push(d);
  }
  for (const d of defs) if (d.chance != null && rng.chance(d.chance)) picked.push(d);
  for (const def of picked) {
    const tiles = lv.tiles.slice(), lit = lv.lit.slice();
    // Everything you could walk to before, without stepping on umbral ground.
    const before = tools.distanceMap(lv, lv.start.x, lv.start.y, (t) => WALK(t));
    let room = null;
    try { room = def.dig(lv, rng, depth, kit(lv, rng, tools)); } catch (e) { console.error('Umbral room failed:', def.id, e); room = null; }
    if (room) {
      const after = tools.distanceMap(lv, lv.start.x, lv.start.y, (t) => WALK(t));
      for (let i = 0; i < before.length; i++) if (before[i] >= 0 && after[i] < 0) { room = null; break; }
    }
    // A landmark's braziers and lights (stamped first) would hold an arch or bridge lit from the start.
    if (room && fixedLights(lv).length) {
      const lights = fixedLights(lv);
      for (let i = 0; i < lv.tiles.length && room; i++) {
        if (!TILE[lv.tiles[i]]?.umbral) continue;
        const x = i % lv.w, y = (i / lv.w) | 0;
        if (lights.some((q) => Math.hypot(q.x - x, q.y - y) <= q.r + 0.5)) room = null;
      }
    }
    if (!room || !tools.connected(lv)) { lv.tiles = tiles; lv.lit = lit; continue; }
    delete room.at;
    Object.assign(room, { id: def.id, found: false, umbral: true });
    lv.specials.push(room);
  }
  lv.umbral = umbralCells(lv);
}

// Lights a landmark brings with it, known at generation time: its braziers
// (src/landmarks.js lights them with BRAZIER_LIGHT) and its own light entries.
function fixedLights(lv) {
  const out = (lv.landmark?.lights || []).map((q) => ({ x: q.x, y: q.y, r: q.r }));
  for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.BRAZIER) out.push({ x: i % lv.w, y: (i / lv.w) | 0, r: BRAZIER_LIGHT });
  return out;
}

// Every umbral tile on a level, as tile indices.
export function umbralCells(lv) {
  const out = [];
  for (let i = 0; i < lv.tiles.length; i++) if (TILE[lv.tiles[i]]?.umbral) out.push(i);
  return out;
}

// The tool kit handed to dig().
function kit(lv, rng, tools) {
  const inside = (x, y) => x > 0 && y > 0 && x < lv.w - 1 && y < lv.h - 1;
  const at = (x, y) => (x >= 0 && y >= 0 && x < lv.w && y < lv.h ? lv.tiles[y * lv.w + x] : T.WALL);
  const free = (x, y) => at(x, y) === T.FLOOR && !tools.inSpecial(lv, x, y) && !(lv.start && lv.start.x === x && lv.start.y === y);
  const solid = (x0, y0, w, h) => {
    if (x0 < 1 || y0 < 1 || x0 + w > lv.w - 1 || y0 + h > lv.h - 1) return false;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (at(x, y) !== T.WALL || tools.inSpecial(lv, x, y)) return false;
    return true;
  };
  // Wall tiles with open floor on one side (cardinal), in a random order:
  // [{ x, y, dx, dy }] where (dx, dy) points away from the floor, into the rock.
  const wallSpots = () => {
    const out = [];
    for (let y = 2; y < lv.h - 2; y++) for (let x = 2; x < lv.w - 2; x++) {
      if (at(x, y) !== T.WALL) continue;
      for (const [dx, dy] of N4) if (free(x - dx, y - dy)) out.push({ x, y, dx, dy });
    }
    return rng.shuffle(out);
  };
  const k = {
    T, rng, solid, wallSpots,
    set: (x, y, t) => { if (inside(x, y)) lv.tiles[y * lv.w + x] = t; },
    lit: (x, y) => { if (inside(x, y)) lv.lit[y * lv.w + x] = 1; },
    // Put out any moss light that leaks into the room and its doorway.
    unlit: (r) => {
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (inside(x, y)) lv.lit[y * lv.w + x] = 0;
      if (r.door) lv.lit[r.door.y * lv.w + r.door.x] = 0;
    },
    rect: (x0, y0, x1, y1) => ({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1 }),
    // A room `len` deep and `wide` across, dug behind a wall tile of open floor.
    // The wall tile becomes its door. at(u, v) maps room coordinates (u away
    // from the door, v across) to the map. anyOffset: the door can be anywhere
    // along the near side, not just in the middle.
    room(len, wide, anyOffset = false) {
      for (const s of wallSpots()) {
        const off = anyOffset ? rng.int(0, wide - 1) : wide >> 1;
        // (px, py) is the perpendicular; the room starts one step past the door.
        const px = s.dy ? 1 : 0, py = s.dx ? 1 : 0;
        const ox = s.x + s.dx - px * off, oy = s.y + s.dy - py * off;
        const at = (u, v) => [ox + s.dx * u + px * v, oy + s.dy * u + py * v];
        const [ax, ay] = at(0, 0), [bx, by] = at(len - 1, wide - 1);
        const x = Math.min(ax, bx), y = Math.min(ay, by), w = Math.abs(bx - ax) + 1, h = Math.abs(by - ay) + 1;
        if (!solid(x - 1, y - 1, w + 2, h + 2)) continue;
        // The door's neighbours along the wall must be wall too (a clean opening).
        if (at2(s.x + px, s.y + py) !== T.WALL || at2(s.x - px, s.y - py) !== T.WALL) continue;
        return { x, y, w, h, door: { x: s.x, y: s.y }, at };
      }
      return null;
    },
    // A dead-end passage `len` long, starting at a wall tile next to open floor.
    passage(len) {
      for (const s of wallSpots()) {
        const px = s.dy ? 1 : 0, py = s.dx ? 1 : 0, cells = [];
        let ok = true;
        for (let k2 = 0; k2 < len && ok; k2++) {
          const x = s.x + s.dx * k2, y = s.y + s.dy * k2;
          if (!inside(x, y) || at(x, y) !== T.WALL || tools.inSpecial(lv, x, y)) ok = false;
          // Rock on both sides, so it is a passage and not a window into somewhere else.
          else if (at(x + px, y + py) !== T.WALL || at(x - px, y - py) !== T.WALL) ok = false;
          else cells.push([x, y]);
        }
        const ex = s.x + s.dx * len, ey = s.y + s.dy * len;
        if (!ok || at(ex, ey) !== T.WALL || at(ex + px, ey + py) !== T.WALL || at(ex - px, ey - py) !== T.WALL) continue;
        const [x0, y0] = cells[0], [x1, y1] = cells[cells.length - 1];
        return { ...k.rect(x0, y0, x1, y1), door: null, cells };
      }
      return null;
    },
  };
  const at2 = at;
  return k;
}
