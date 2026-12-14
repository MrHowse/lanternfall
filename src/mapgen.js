// Level generation: room-and-corridor levels, natural caves, and the final hall.
import { T, TILE, walkable } from './tiles.js';
import { ROOMS, THEMES } from './data/rooms.js';
import { DISTRICTS } from './data/districts.js';
import { placeUmbral } from './data/umbral.js';
import { stampLandmark } from './landmarks.js';

const WALK = Object.fromEntries(Object.entries(TILE).map(([k, v]) => [k, v.walk]));

export const MAP_W = 72;
export const MAP_H = 40;

function blank(depth, kind) {
  // traps: hidden until spotted, [{ x, y, kind, found }]. specials: special rooms
  // ({ id, x, y, w, h, door, found, ... }). theme: id of the level theme or null.
  const n = MAP_W * MAP_H;
  return {
    w: MAP_W, h: MAP_H, depth, kind,
    tiles: new Array(n).fill(T.WALL),
    seen: new Array(n).fill(0),
    lit: new Array(n).fill(0),
    start: null, stairs: null, rooms: [], boss: null,
    theme: null, specials: [], traps: [], version: 0,
  };
}

export const idx = (lv, x, y) => y * lv.w + x;
export const inside = (lv, x, y) => x >= 0 && y >= 0 && x < lv.w && y < lv.h;
export const tileAt = (lv, x, y) => (inside(lv, x, y) ? lv.tiles[y * lv.w + x] : T.WALL);
const set = (lv, x, y, t) => { if (inside(lv, x, y)) lv.tiles[y * lv.w + x] = t; };

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Breadth-first distances over walkable tiles from (sx, sy). -1 = unreachable.
export function distanceMap(lv, sx, sy, passable = null) {
  const w = lv.w, h = lv.h, n = w * h, tiles = lv.tiles;
  const dist = new Int32Array(n).fill(-1);
  const q = new Int32Array(n);
  let head = 0, tail = 0;
  q[tail++] = sy * w + sx;
  dist[q[0]] = 0;
  while (head < tail) {
    const i = q[head++], x = i % w, y = (i - x) / w, di = dist[i] + 1;
    for (let k = 0; k < 8; k++) {
      const nx = x + N8[k][0], ny = y + N8[k][1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (dist[j] >= 0) continue;
      const t = tiles[j];
      if (passable ? !passable(t, j) : !WALK[t]) continue;
      dist[j] = di;
      q[tail++] = j;
    }
  }
  return dist;
}

function farthest(lv, from, filter = () => true) {
  const d = distanceMap(lv, from.x, from.y);
  let best = -1, at = null;
  for (let i = 0; i < d.length; i++) {
    if (d[i] > best && lv.tiles[i] === T.FLOOR && filter(i)) { best = d[i]; at = i; }
  }
  return at === null ? null : { x: at % lv.w, y: (at / lv.w) | 0 };
}

// ---------- rooms and corridors ----------
function roomsLevel(rng, depth, theme = null) {
  const lv = blank(depth, 'rooms');
  lv.theme = theme ? theme.id : null;
  const rooms = [];
  for (let tries = 0; tries < 400 && rooms.length < 14; tries++) {
    const w = rng.int(5, 13), h = rng.int(4, 8);
    const x = rng.int(1, MAP_W - w - 2), y = rng.int(1, MAP_H - h - 2);
    const clash = rooms.some((r) => x <= r.x + r.w + 1 && x + w + 1 >= r.x && y <= r.y + r.h + 1 && y + h + 1 >= r.y);
    if (clash) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
  }
  for (const r of rooms) {
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) set(lv, xx, yy, T.FLOOR);
  }
  rooms.sort((a, b) => a.cx - b.cx);
  const carve = (a, b) => {
    let x = a.cx, y = a.cy;
    const horizFirst = rng.chance(0.5);
    const stepX = () => { while (x !== b.cx) { x += Math.sign(b.cx - x); if (tileAt(lv, x, y) === T.WALL) set(lv, x, y, T.FLOOR); } };
    const stepY = () => { while (y !== b.cy) { y += Math.sign(b.cy - y); if (tileAt(lv, x, y) === T.WALL) set(lv, x, y, T.FLOOR); } };
    if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
  };
  for (let i = 1; i < rooms.length; i++) carve(rooms[i - 1], rooms[i]);
  for (let i = 0; i < 3; i++) carve(rng.pick(rooms), rng.pick(rooms));

  // Doors where a corridor meets a room edge and walls frame the gap.
  for (const r of rooms) {
    const edge = [];
    for (let xx = r.x; xx < r.x + r.w; xx++) edge.push([xx, r.y - 1], [xx, r.y + r.h]);
    for (let yy = r.y; yy < r.y + r.h; yy++) edge.push([r.x - 1, yy], [r.x + r.w, yy]);
    for (const [ex, ey] of edge) {
      if (tileAt(lv, ex, ey) !== T.FLOOR) continue;
      const lr = tileAt(lv, ex - 1, ey) === T.WALL && tileAt(lv, ex + 1, ey) === T.WALL;
      const ud = tileAt(lv, ex, ey - 1) === T.WALL && tileAt(lv, ex, ey + 1) === T.WALL;
      if ((lr || ud) && rng.chance(0.6)) set(lv, ex, ey, rng.chance(0.75) ? T.DOOR : T.OPEN);
    }
  }

  // Some rooms glow with phosphor moss. Deeper levels are darker.
  const litChance = Math.max(0.12, 0.7 - depth * 0.04) + (theme?.lit || 0);
  for (const r of rooms) {
    if (!rng.chance(litChance)) continue;
    for (let yy = r.y - 1; yy <= r.y + r.h; yy++) for (let xx = r.x - 1; xx <= r.x + r.w; xx++) if (inside(lv, xx, yy)) lv.lit[idx(lv, xx, yy)] = 1;
  }
  // Decoration: rubble and the odd puddle.
  for (const r of rooms) {
    const rubble = theme?.rubble ?? 1;
    if (rng.chance(Math.min(0.95, 0.35 * rubble))) {
      for (let k = Math.round(rng.int(2, 6) * Math.max(1, rubble * 0.6)); k > 0; k--) set(lv, rng.int(r.x, r.x + r.w - 1), rng.int(r.y, r.y + r.h - 1), T.RUBBLE);
    }
    if (rng.chance(Math.min(0.9, 0.15 * (theme?.puddles ?? 1)))) {
      const px = rng.int(r.x, r.x + r.w - 1), py = rng.int(r.y, r.y + r.h - 1);
      for (const [dx, dy] of [[0, 0], ...N8]) if (rng.chance(0.7) && tileAt(lv, px + dx, py + dy) === T.FLOOR) set(lv, px + dx, py + dy, T.WATER);
    }
  }
  lv.rooms = rooms;
  const r0 = rooms[0];
  lv.start = { x: r0.cx, y: r0.cy };
  set(lv, r0.cx, r0.cy, T.FLOOR);
  return lv;
}

// ---------- caves ----------
function cavesLevel(rng, depth) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const lv = blank(depth, 'caves');
    for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) lv.tiles[idx(lv, x, y)] = rng.chance(0.45) ? T.WALL : T.FLOOR;
    for (let pass = 0; pass < 5; pass++) {
      const next = lv.tiles.slice();
      for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
        let walls = 0;
        for (const [dx, dy] of N8) if (tileAt(lv, x + dx, y + dy) === T.WALL) walls++;
        next[idx(lv, x, y)] = walls >= 5 || (pass < 2 && walls === 0) ? T.WALL : T.FLOOR;
      }
      lv.tiles = next;
    }
    // Keep the largest open region.
    const region = new Int32Array(lv.w * lv.h).fill(-1);
    let best = -1, bestSize = 0, id = 0;
    for (let i = 0; i < lv.tiles.length; i++) {
      if (lv.tiles[i] !== T.FLOOR || region[i] >= 0) continue;
      const d = distanceMap(lv, i % lv.w, (i / lv.w) | 0);
      let size = 0;
      for (let j = 0; j < d.length; j++) if (d[j] >= 0) { region[j] = id; size++; }
      if (size > bestSize) { bestSize = size; best = id; }
      id++;
    }
    if (bestSize < lv.w * lv.h * 0.33) continue;
    for (let i = 0; i < lv.tiles.length; i++) if (region[i] !== best) lv.tiles[i] = T.WALL;

    // Pools of water and glowing fungus patches.
    for (let k = rng.int(2, 5); k > 0; k--) blob(lv, rng, T.WATER, rng.int(2, 4));
    for (let k = rng.int(2, 6); k > 0; k--) {
      const c = randomFloor(lv, rng); if (!c) break;
      const r = rng.int(2, 5);
      for (let y = c.y - r; y <= c.y + r; y++) for (let x = c.x - r; x <= c.x + r; x++) {
        if (inside(lv, x, y) && (x - c.x) ** 2 + (y - c.y) ** 2 <= r * r) lv.lit[idx(lv, x, y)] = 1;
      }
    }
    lv.start = randomFloor(lv, rng);
    return lv;
  }
  return roomsLevel(rng, depth);
}

function blob(lv, rng, tile, r) {
  const c = randomFloor(lv, rng); if (!c) return;
  for (let y = c.y - r; y <= c.y + r; y++) for (let x = c.x - r; x <= c.x + r; x++) {
    if (tileAt(lv, x, y) === T.FLOOR && (x - c.x) ** 2 + (y - c.y) ** 2 <= r * r + rng.int(-1, 1)) set(lv, x, y, tile);
  }
}

export function randomFloor(lv, rng, ok = () => true) {
  for (let t = 0; t < 2000; t++) {
    const x = rng.int(1, lv.w - 2), y = rng.int(1, lv.h - 2);
    if (lv.tiles[idx(lv, x, y)] === T.FLOOR && ok(x, y)) return { x, y };
  }
  return null;
}

// ---------- the final hall ----------
function hallLevel(rng, depth) {
  const lv = blank(depth, 'hall');
  const hx = 22, hy = 8, hw = 44, hh = 24;
  for (let y = hy; y < hy + hh; y++) for (let x = hx; x < hx + hw; x++) set(lv, x, y, T.FLOOR);
  for (let y = hy + 3; y < hy + hh - 2; y += 4) for (let x = hx + 4; x < hx + hw - 3; x += 6) set(lv, x, y, T.PILLAR);
  // Antechamber and corridor.
  for (let y = 16; y < 24; y++) for (let x = 3; x < 12; x++) set(lv, x, y, T.FLOOR);
  for (let x = 12; x < hx; x++) set(lv, x, 20, T.FLOOR);
  set(lv, hx - 1, 20, T.DOOR);
  for (let y = hy - 1; y <= hy + hh; y++) for (let x = hx - 1; x <= hx + hw; x++) lv.lit[idx(lv, x, y)] = 1;
  for (let k = 0; k < 10; k++) blob(lv, rng, T.RUBBLE, 1);
  lv.start = { x: 6, y: 20 };
  lv.boss = { x: hx + hw - 5, y: hy + (hh >> 1) };
  set(lv, lv.boss.x, lv.boss.y, T.FLOOR);
  return lv;
}

// ---------- special rooms ----------
const inRect = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
export const inSpecial = (lv, x, y) => (lv.specials || []).find((r) => inRect(r, x, y)) || null;

// Helpers handed to room and theme functions (see src/data/rooms.js).
function helpers(lv, rng, depth, room = null) {
  return {
    rng, depth, T,
    get: (x, y) => tileAt(lv, x, y),
    set: (x, y, t) => { if (x > 0 && y > 0 && x < lv.w - 1 && y < lv.h - 1) set(lv, x, y, t); },
    lit: (x, y) => { if (inside(lv, x, y)) lv.lit[idx(lv, x, y)] = 1; },
    cells: () => {
      const out = [];
      if (room) for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (walkable(tileAt(lv, x, y))) out.push([x, y]);
      return out;
    },
  };
}

// Is every walkable tile reachable from the start?
function connected(lv) {
  const d = distanceMap(lv, lv.start.x, lv.start.y);
  for (let i = 0; i < lv.tiles.length; i++) if (WALK[lv.tiles[i]] && d[i] < 0) return false;
  return true;
}

// Dig a w x h room out of solid rock, joined to existing floor by a short
// straight corridor and a single door. Returns the room or null.
function digAnnex(lv, rng, w, h) {
  const solid = (x0, y0, ww, hh) => {
    if (x0 < 1 || y0 < 1 || x0 + ww > lv.w - 1 || y0 + hh > lv.h - 1) return false;
    for (let y = y0; y < y0 + hh; y++) for (let x = x0; x < x0 + ww; x++) if (lv.tiles[idx(lv, x, y)] !== T.WALL) return false;
    return true;
  };
  for (let tries = 0; tries < 250; tries++) {
    const x = rng.int(2, lv.w - w - 3), y = rng.int(2, lv.h - h - 3);
    if (!solid(x - 1, y - 1, w + 2, h + 2)) continue;
    for (const side of rng.shuffle([0, 1, 2, 3])) {
      const [dx, dy, doorX, doorY] = [
        [0, -1, x + (w >> 1), y - 1], [0, 1, x + (w >> 1), y + h],
        [-1, 0, x - 1, y + (h >> 1)], [1, 0, x + w, y + (h >> 1)],
      ][side];
      const path = [];
      let cx = doorX + dx, cy = doorY + dy, ok = false;
      for (let k = 0; k < 9; k++) {
        if (cx < 1 || cy < 1 || cx >= lv.w - 1 || cy >= lv.h - 1) break;
        const t = tileAt(lv, cx, cy);
        if (t === T.FLOOR && !inSpecial(lv, cx, cy)) { ok = true; break; }
        if (t !== T.WALL) break;
        path.push([cx, cy]);
        cx += dx; cy += dy;
      }
      if (!ok) continue;
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(lv, xx, yy, T.FLOOR);
      for (const [px, py] of path) set(lv, px, py, T.FLOOR);
      set(lv, doorX, doorY, T.DOOR);
      return { x, y, w, h, door: { x: doorX, y: doorY } };
    }
  }
  return null;
}

function addSpecials(lv, rng, depth, rooms, theme) {
  const fits = (d) => depth >= d.depth[0] && depth <= d.depth[1];
  let n = depth < 2 ? (rng.chance(0.3) ? 1 : 0) : rng.chance(0.6) ? (rng.chance(0.3) ? 2 : 1) : 0;
  const used = new Set();
  for (let k = 0; k < n; k++) {
    const def = rng.weighted(rooms, (d) => (fits(d) && !used.has(d.id) ? (d.weight ?? 1) * (theme?.rooms?.[d.id] ?? 1) : 0));
    if (!def) break;
    used.add(def.id);
    let room = null;
    if (def.annex) {
      const [[w0, w1], [h0, h1]] = def.size || [[4, 6], [4, 5]];
      room = digAnnex(lv, rng, rng.int(w0, w1) | (def.odd ? 1 : 0), rng.int(h0, h1) | (def.odd ? 1 : 0));
    } else {
      const [mw, mh] = def.minSize || [4, 4];
      const pool = lv.rooms.slice(1).filter((r) => !r.keep && r.w >= mw && r.h >= mh && !lv.specials.some((s) => s.x < r.x + r.w + 1 && s.x + s.w + 1 > r.x && s.y < r.y + r.h + 1 && s.y + s.h + 1 > r.y));
      const r = pool.length ? rng.pick(pool) : null;
      if (r) room = { x: r.x, y: r.y, w: r.w, h: r.h, door: null };
    }
    if (!room) continue;
    Object.assign(room, { id: def.id, found: false });
    const tiles = lv.tiles.slice(), lit = lv.lit.slice();
    try {
      if (def.carve) def.carve(lv, room, helpers(lv, rng, depth, room));
    } catch (e) { console.error('Room failed:', def.id, e); lv.tiles = tiles; lv.lit = lit; continue; }
    if (!connected(lv)) { lv.tiles = tiles; lv.lit = lit; continue; }
    lv.specials.push(room);
  }
}

// ---------- traps ----------
// Hidden traps sit on open floor (all eight neighbours walkable, so you can
// always step around one) and stay plain floor until spotted in the light.
const TRAP_WEIGHT = { dart: 4, alarm: 3, gas: 2, collapse: 1 };
function addTraps(lv, rng, depth, maxDepth, theme) {
  if (depth < 2 || lv.kind === 'hall') return;
  const n = rng.int(0, 2) + (depth >= 6 ? 1 : 0) + (theme?.extraTraps || 0);
  const fromStart = distanceMap(lv, lv.start.x, lv.start.y);
  const kinds = Object.keys(TRAP_WEIGHT);
  const weight = (k) => (k === 'collapse' && depth > maxDepth - 2 ? 0 : TRAP_WEIGHT[k] * (theme?.traps?.[k] ?? 1));
  const open = (x, y) => {
    if (fromStart[idx(lv, x, y)] < 8 || inSpecial(lv, x, y)) return false;
    for (const [dx, dy] of N8) {
      const t = tileAt(lv, x + dx, y + dy);
      if (!WALK[t] || t === T.DOOR || t === T.STAIRS || t === T.UPSTAIRS || t === T.CHASM) return false; // (never on a chasm's edge: stepping round it would be a jump)
      if (lv.traps.some((tr) => Math.abs(tr.x - x - dx) <= 1 && Math.abs(tr.y - y - dy) <= 1)) return false;
    }
    return true;
  };
  for (let k = 0; k < n; k++) {
    const kind = rng.weighted(kinds, weight);
    const at = kind && randomFloor(lv, rng, open);
    if (at) lv.traps.push({ x: at.x, y: at.y, kind, found: false });
  }
}

// A level in a district: its own generator if it has one registered (falling
// back to rooms and corridors if that fails), else caves or rooms. A theme, when
// rolled, comes from the district's conditions, joined by any theme no district
// names (a mod's api.addTheme) by its own depth and weight.
function districtLevel(rng, depth, content, district, themes) {
  let theme = null;
  if (depth >= 2 && rng.chance(0.35)) {
    const conds = (district.conditions || []).map((id) => themes.find((t) => t.id === id)).filter(Boolean);
    const named = new Set(DISTRICTS.flatMap((d) => d.conditions || []));
    const extra = themes.filter((t) => !named.has(t.id) && !conds.includes(t) && depth >= t.depth[0] && depth <= t.depth[1]);
    // With no such theme the pick is as it always was (the same seeds, the same levels).
    theme = conds.length && !extra.length ? rng.pick(conds)
      : rng.weighted(conds.length ? [...conds, ...extra] : themes, (t) => (conds.includes(t) || (depth >= t.depth[0] && depth <= t.depth[1]) ? t.weight ?? 1 : 0));
  }
  const gen = district.gen && content.generators?.[district.gen];
  if (gen) {
    const ctx = { district, theme, helpers: (lv, room = null) => helpers(lv, rng, depth, room), connected, blank, distanceMap, roomsLevel: (r, d, th = theme) => roomsLevel(r, d, th), cavesLevel };
    let lv = null;
    try { lv = gen(rng, depth, ctx); } catch (e) { console.error('Generator failed:', district.gen, e); lv = null; }
    if (lv && lv.start && connected(lv)) return lv;
    return roomsLevel(rng, depth, theme);
  }
  if (rng.chance(district.cavesChance ?? 0)) return cavesLevel(rng, depth);
  return roomsLevel(rng, depth, theme);
}

// content: { rooms, themes } from the registry (defaults to the base data).
// district (optional): the district def (src/data/districts.js). It picks the
// level generator from content.generators, the chance of caves, and which
// themes ("conditions") turn up. Without one, the old rules apply.
export function generateLevel(rng, depth, maxDepth, content = {}, district = null) {
  const rooms = content.rooms || ROOMS, themes = content.themes || THEMES;
  let lv, theme = null;
  if (depth >= maxDepth) lv = hallLevel(rng, depth);
  else if (district) lv = districtLevel(rng, depth, content, district, themes);
  else if (depth > 2 && rng.chance(0.3)) lv = cavesLevel(rng, depth);
  else {
    if (depth >= 2 && rng.chance(0.35)) theme = rng.weighted(themes, (t) => (depth >= t.depth[0] && depth <= t.depth[1] ? t.weight ?? 1 : 0));
    lv = roomsLevel(rng, depth, theme);
  }
  if (district) theme = (lv.theme && themes.find((t) => t.id === lv.theme)) || null;
  if (lv.kind !== 'caves' && lv.kind !== 'hall' && lv.rooms?.length) {
    addSpecials(lv, rng, depth, rooms, theme);
    if (theme?.decorate) {
      const tiles = lv.tiles.slice(), lit = lv.lit.slice();
      try { theme.decorate(lv, helpers(lv, rng, depth)); } catch (e) { console.error('Theme failed:', theme.id, e); }
      if (!connected(lv)) { lv.tiles = tiles; lv.lit = lit; }
    }
  }
  if (lv.kind !== 'hall') stampLandmark(lv, rng, depth, district, content, { connected, inSpecial }); // w3-landmarks: one hand-drawn set piece
  placeUmbral(lv, rng, depth, maxDepth, rooms, { connected, distanceMap, inSpecial }); // w2-umbral: chasm galleries, night doors, lightless stairs
  // Every depth has a way back up, where you arrive from above.
  set(lv, lv.start.x, lv.start.y, T.UPSTAIRS);
  if (depth < maxDepth) {
    const s = farthest(lv, lv.start, (i) => !inSpecial(lv, i % lv.w, (i / lv.w) | 0));
    if (s) { lv.stairs = s; set(lv, s.x, s.y, T.STAIRS); }
    addTraps(lv, rng, depth, maxDepth, theme);
  }
  return lv;
}

// ---------- the town: Emberwell, depth 0 ----------
// A fixed layout with a little noise in the cavern walls: a paved street, a
// fountain, glowcap gardens, eight building plots (four facing the street from
// each side), market stalls in the square (TOWN_STALLS, below) and the gate down
// into the Undercroft. `shops` is a list of
// { id, plot? } (the registry's shop definitions); each takes a plot, in order,
// and gets a door (a SHOP tile) facing the street. Plots left over are ordinary
// houses. Everything is lit (lv.warm: lamp light, not moss) and already known.
export const TOWN_PLOTS = [
  { x: 7, y: 5, top: true }, { x: 20, y: 5, top: true }, { x: 43, y: 5, top: true }, { x: 56, y: 5, top: true },
  { x: 7, y: 29, top: false }, { x: 20, y: 29, top: false }, { x: 43, y: 29, top: false }, { x: 56, y: 29, top: false },
];
// Group 10, item 3 (src/streets.js): eight market stalls in the square, 5 wide
// and 3 deep, in two lanes either side of the fountain, each with its door on
// the lane between its row and the next (`face`: 's' for the door on its south
// side, 'n' on its north) and a lamp post at the lane end beside it (`post`).
// Stalls 0-5 are kept for the districts' people (a shop with `stall: n` and a
// `district`), shuttered until that district is relit; 6 and 7 are spare, for a
// mod's shop with `stall: 6` or `7`, or for a shop left with no building plot.
// A stall that nobody asks for is not built: the square stays open paving.
export const TOWN_STALLS = [
  { x: 9, y: 15, face: 's' }, { x: 19, y: 15, face: 's' }, { x: 9, y: 21, face: 'n' },
  { x: 49, y: 15, face: 's' }, { x: 59, y: 15, face: 's' }, { x: 59, y: 21, face: 'n' },
  { x: 19, y: 21, face: 'n' }, { x: 49, y: 21, face: 'n' },
].map((st) => ({ ...st, w: 5, h: 3, door: { x: st.x + 2, y: st.face === 's' ? st.y + 2 : st.y }, post: { x: st.x - 1, y: st.face === 's' ? st.y + 2 : st.y } }));
export const STALL_SPARE = [6, 7];

// `isOpen(shop)` (optional): false for a stall shop that stays shuttered on this
// descent (src/streets.js stallOpen); its stall is built with no door or post.
export function generateTown(rng, shops = [], isOpen = () => true) {
  const lv = blank(0, 'town');
  lv.warm = true;
  lv.shops = [];
  const x0 = 3, x1 = MAP_W - 4, y0 = 2, y1 = MAP_H - 3;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    // Rock bites out of the cavern's edge.
    const edge = Math.min(x - x0, x1 - x, y - y0, y1 - y);
    const corner = Math.min(x - x0, x1 - x) + Math.min(y - y0, y1 - y);
    if ((edge === 0 && rng.chance(0.45)) || (edge === 1 && rng.chance(0.12)) || corner < 3) continue;
    set(lv, x, y, T.FLOOR);
  }
  // The street, and paving round every plot.
  const pave = (ax, ay, bx, by) => { for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) set(lv, x, y, T.PAVE); };
  pave(5, 12, MAP_W - 7, 26);
  for (const pl of TOWN_PLOTS) pave(pl.x - 1, pl.y - 1, pl.x + 9, pl.y + 6);
  // Glowcap gardens between the top rows, the gate below.
  for (let y = 4; y <= 10; y++) for (let x = 31; x <= 40; x++) if (rng.chance(0.75)) set(lv, x, y, T.FUNGUS);
  pave(34, 4, 37, 11);
  // Fountain in the middle of the square.
  for (let y = 18; y <= 20; y++) for (let x = 33; x <= 39; x++) set(lv, x, y, T.WATER);
  // Buildings.
  // A shop that `yields` (the Drowned Archive) gives up its plot when the town
  // has more shops than plots, or when another shop asks for the same plot, so a
  // mod's shop always has somewhere to stand.
  // Stall shops (group 10) take stalls, never a building plot.
  const stallShops = shops.filter((s) => s.stall != null);
  const free = shops.filter((s) => s.stall == null);
  // (Since group 10 it moves to a spare stall in the square, if one is free.)
  const bumped = [];
  for (const y of free.filter((s) => s.yields).reverse()) {
    const clash = y.plot != null && free.some((s) => s !== y && !s.yields && s.plot === y.plot);
    if (clash || free.length > TOWN_PLOTS.length) { free.splice(free.indexOf(y), 1); bumped.unshift(y); }
  }
  // A shop whose plot is already taken counts as plotless and takes the next free one.
  const taken = new Set();
  TOWN_PLOTS.forEach((pl, i) => {
    for (let y = pl.y; y < pl.y + 6; y++) for (let x = pl.x; x < pl.x + 9; x++) set(lv, x, y, T.HOUSE);
    const shop = free.find((s) => s.plot === i) || free.find((s) => s.plot == null || taken.has(s.plot));
    if (!shop) return;
    taken.add(i);
    free.splice(free.indexOf(shop), 1);
    const door = { x: pl.x + 4, y: pl.top ? pl.y + 5 : pl.y };
    set(lv, door.x, door.y, T.SHOP);
    lv.shops.push({ id: shop.id, x: door.x, y: door.y, rect: { x: pl.x, y: pl.y, w: 9, h: 6 } });
  });
  // The stalls: each asked-for stall is built; an open one gets its door and its
  // lamp post. A shop left over with no building plot takes a spare stall.
  lv.stalls = [];
  const byStall = new Map();
  // A stall shop that asks for a stall that does not exist, or one already taken,
  // goes to a spare stall like a shop with no plot (and the mod's author is told).
  const misplaced = [];
  for (const s of stallShops) {
    if (TOWN_STALLS[s.stall] && !byStall.has(s.stall)) { byStall.set(s.stall, s); continue; }
    misplaced.push(s);
    console.warn(`Shop '${s.id}' asks for stall ${s.stall}, which ${TOWN_STALLS[s.stall] ? `is taken by '${byStall.get(s.stall).id}'` : `does not exist (0-${TOWN_STALLS.length - 1})`}: it takes a spare stall if one is free.`);
  }
  for (const s of [...misplaced, ...free, ...bumped]) {
    const i = STALL_SPARE.find((k) => !byStall.has(k));
    if (i == null) { console.warn(`Shop '${s.id}' has nowhere to stand in Emberwell: every plot and spare stall is taken.`); continue; }
    byStall.set(i, s);
  }
  for (const [i, shop] of [...byStall].sort((a, b) => a[0] - b[0])) {
    const st = TOWN_STALLS[i], open = shop.stall == null || isOpen(shop) !== false;
    for (let y = st.y; y < st.y + st.h; y++) for (let x = st.x; x < st.x + st.w; x++) set(lv, x, y, T.HOUSE);
    const rect = { x: st.x, y: st.y, w: st.w, h: st.h };
    lv.stalls.push({ id: shop.id, stall: i, rect, shut: !open });
    if (!open) continue;
    set(lv, st.door.x, st.door.y, T.SHOP);
    set(lv, st.post.x, st.post.y, T.LAMP);
    lv.shops.push({ id: shop.id, x: st.door.x, y: st.door.y, rect, stall: i });
  }
  // The gate: a ring of pillars round the stairs down, open towards the square.
  const sx = 36, sy = 31;
  for (let y = sy - 2; y <= sy + 2; y++) for (let x = sx - 3; x <= sx + 3; x++) set(lv, x, y, T.PAVE);
  for (const [dx, dy] of [[-2, -1], [2, -1], [-2, 0], [2, 0], [-2, 1], [2, 1], [-1, 1], [0, 1], [1, 1]]) set(lv, sx + dx, sy + dy, T.PILLAR);
  pave(sx - 1, 26, sx + 1, sy - 2);
  set(lv, sx, sy, T.STAIRS);
  lv.stairs = { x: sx, y: sy };
  // Lamp posts along the street and round the fountain and the gate.
  const lamps = [[5, 13], [18, 13], [31, 13], [41, 13], [54, 13], [66, 13], [5, 25], [18, 25], [30, 25], [42, 25], [54, 25], [66, 25], [32, 17], [40, 17], [32, 21], [40, 21], [34, 29], [38, 29]];
  for (const [x, y] of lamps) if (tileAt(lv, x, y) !== T.WALL) set(lv, x, y, T.LAMP);
  lv.start = { x: 36, y: 23 };
  // Anything the noise cut off goes back to rock.
  const d = distanceMap(lv, lv.start.x, lv.start.y);
  for (let i = 0; i < lv.tiles.length; i++) if (WALK[lv.tiles[i]] && d[i] < 0) lv.tiles[i] = T.WALL;
  // All lit, all known.
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const i = idx(lv, x, y);
    let near = lv.tiles[i] !== T.WALL;
    for (const [dx, dy] of N8) if (!near && lv.tiles[idx(lv, Math.min(MAP_W - 1, Math.max(0, x + dx)), Math.min(MAP_H - 1, Math.max(0, y + dy)))] !== T.WALL) near = true;
    if (near) { lv.lit[i] = 1; lv.seen[i] = 1; }
  }
  return lv;
}

// ---------- compact storage for levels you are not on ----------
// A level's tiles, seen and lit arrays are run-length encoded into strings
// ("4x12,1,0x3"): a whole 72x40 level packs into a few kilobytes of JSON.
const rle = (a) => {
  const out = [];
  for (let i = 0; i < a.length;) {
    let j = i + 1;
    while (j < a.length && a[j] === a[i]) j++;
    out.push(j - i > 1 ? `${a[i]}x${j - i}` : String(a[i]));
    i = j;
  }
  return out.join(',');
};
const unrle = (s) => {
  const out = [];
  if (!s) return out;
  for (const tok of s.split(',')) {
    const [v, n] = tok.split('x');
    for (let k = Number(n || 1), val = Number(v); k > 0; k--) out.push(val);
  }
  return out;
};
// The per-tile arrays a level carries. A module that adds one pushes its name
// here at load time (LAYERS.push('surf')) and keeps it small integers.
export const LAYERS = ['tiles', 'seen', 'lit'];
export function packLevel(lv) {
  if (!lv || lv.packed) return lv;
  const out = { ...lv, packed: 1 };
  for (const k of LAYERS) if (lv[k]) out[k] = rle(lv[k]);
  return out;
}
export function unpackLevel(lv) {
  if (!lv || !lv.packed) return lv;
  const out = { ...lv };
  for (const k of LAYERS) if (typeof lv[k] === 'string') out[k] = unrle(lv[k]);
  delete out.packed;
  return out;
}
