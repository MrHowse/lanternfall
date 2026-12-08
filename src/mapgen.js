// Level generation: room-and-corridor levels, natural caves, and the final hall.
import { T, TILE, walkable } from './tiles.js';

const WALK = Object.fromEntries(Object.entries(TILE).map(([k, v]) => [k, v.walk]));

export const MAP_W = 72;
export const MAP_H = 40;

function blank(depth, kind) {
  const n = MAP_W * MAP_H;
  return {
    w: MAP_W, h: MAP_H, depth, kind,
    tiles: new Array(n).fill(T.WALL),
    seen: new Array(n).fill(0),
    lit: new Array(n).fill(0),
    start: null, stairs: null, rooms: [], boss: null,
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
function roomsLevel(rng, depth) {
  const lv = blank(depth, 'rooms');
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
  const litChance = Math.max(0.12, 0.7 - depth * 0.04);
  for (const r of rooms) {
    if (!rng.chance(litChance)) continue;
    for (let yy = r.y - 1; yy <= r.y + r.h; yy++) for (let xx = r.x - 1; xx <= r.x + r.w; xx++) if (inside(lv, xx, yy)) lv.lit[idx(lv, xx, yy)] = 1;
  }
  // Decoration: rubble and the odd puddle.
  for (const r of rooms) {
    if (rng.chance(0.35)) {
      for (let k = rng.int(2, 6); k > 0; k--) set(lv, rng.int(r.x, r.x + r.w - 1), rng.int(r.y, r.y + r.h - 1), T.RUBBLE);
    }
    if (rng.chance(0.15)) {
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

export function generateLevel(rng, depth, maxDepth) {
  let lv;
  if (depth >= maxDepth) lv = hallLevel(rng, depth);
  else if (depth > 2 && rng.chance(0.3)) lv = cavesLevel(rng, depth);
  else lv = roomsLevel(rng, depth);
  if (depth < maxDepth) {
    const s = farthest(lv, lv.start);
    if (s) { lv.stairs = s; set(lv, s.x, s.y, T.STAIRS); }
  }
  return lv;
}
