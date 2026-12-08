// The Bellwater generator (depths 6-8): a quarter cut into blocks by deep
// canals. Two to four channels cross the whole map, each with a stone quay
// along both banks and humped bridges every so often. Between the canals, each
// block is a little warren of rooms joined to each other and down to the quays.
// The way down is always on the far side of at least one canal from where you
// arrive, so you cross by a bridge or you swim. Here and there a canal widens
// into a pool round a small island, with something left on it.
//
// Half the time the district keeps its old shape instead (rooms, flooded), so
// it isn't canals every time. Registered as reg.generators.bellwater by
// src/packs/waterglass.js; called by generateLevel with ctx (see MODDING.md).
import { T, TILE } from '../tiles.js';
import { THEMES } from '../data/rooms.js';

export const BELLWATER = {
  roomsChance: 0.5, // a level here is flooded rooms and corridors instead
  across: 0.3, // chance the canals run east-west rather than north-south
  canals: [2, 4], // north-south canals (the map is wide)
  canalsAcross: [2, 2], // east-west canals (the map is short that way)
  width: [2, 3], // water width
  quay: [1, 2], // quay width, each bank
  bends: [0, 2], // dog-legs per canal
  bendShift: [1, 3], // how far a dog-leg moves the canal sideways
  bridgeEvery: [12, 20], // tiles between bridges
  gapChance: 0.2, // chance one canal has a long stretch with no bridge
  gapRun: 30, // how long that stretch is
  islands: [1, 2], // islands with a cache on them
  roomsPerBlock: [4, 8],
  roomW: [4, 9], roomH: [3, 6],
  minBlock: 6, // narrowest block (across the canals) worth building in
  quayLinks: [2, 3], // corridors from each block down to each quay it faces
  tries: 20,
};

export function bellwater(rng, depth, ctx) {
  // Half the time: the old Bellwater, rooms and corridors with the water coming in.
  if (rng.chance(BELLWATER.roomsChance)) {
    const flooded = (ctx.theme?.id === 'flooded' && ctx.theme) || THEMES.find((t) => t.id === 'flooded') || null;
    return ctx.roomsLevel(rng, depth, flooded);
  }
  for (let tries = 0; tries < BELLWATER.tries; tries++) {
    const lv = attempt(rng, depth, ctx);
    if (lv) return lv;
  }
  return null;
}

function attempt(rng, depth, ctx) {
  const B = BELLWATER;
  const lv = ctx.blank(depth, 'canals');
  const theme = ctx.theme || null;
  lv.theme = theme ? theme.id : null;
  const across = rng.chance(B.across);
  // (u, v): u runs across the canals, v along them.
  const U = across ? lv.h : lv.w, V = across ? lv.w : lv.h;
  const I = (u, v) => (across ? u * lv.w + v : v * lv.w + u);
  const get = (u, v) => lv.tiles[I(u, v)];
  const put = (u, v, t) => { if (u > 0 && v > 0 && u < U - 1 && v < V - 1) lv.tiles[I(u, v)] = t; };
  const ok = (u, v) => u > 0 && v > 0 && u < U - 1 && v < V - 1;

  // ---- the canals: left water edge c[v], water width wd, quays q ----
  const n = across ? rng.int(B.canalsAcross[0], B.canalsAcross[1]) : rng.int(B.canals[0], B.canals[1]);
  const canals = [];
  for (let i = 0; i < n; i++) {
    const wd = rng.int(B.width[0], B.width[1]), q = rng.int(B.quay[0], B.quay[1]);
    const centre = Math.round((U * (i + 1)) / (n + 1)) + rng.int(-1, 1);
    const c = new Array(V).fill(centre - (wd >> 1));
    // Dog-legs: from row b on, the canal drifts sideways one tile a row.
    for (let k = rng.int(B.bends[0], B.bends[1]); k > 0; k--) {
      const b = rng.int(4, V - 8), shift = rng.int(B.bendShift[0], B.bendShift[1]) * (rng.chance(0.5) ? 1 : -1);
      for (let v = b; v < V; v++) c[v] += Math.max(-Math.abs(shift), Math.min(Math.abs(shift), (v - b + 1) * Math.sign(shift)));
    }
    canals.push({ c, wd, q, lo: new Array(V), hi: new Array(V), pool: null });
  }
  // Each canal's footprint (quay to quay) per row; pools widen it.
  const widen = 3;
  const foot = (k, v) => {
    const cn = canals[k], w = cn.pool && v >= cn.pool.v0 && v <= cn.pool.v1 ? widen : 0;
    return [cn.c[v] - w - cn.q, cn.c[v] + cn.wd - 1 + w + cn.q];
  };
  // Islands: a pool round a stretch of a canal that runs straight.
  const islandsWanted = rng.int(B.islands[0], B.islands[1]);
  for (const k of rng.shuffle(canals.map((_, i) => i))) {
    if (canals.filter((cn) => cn.pool).length >= islandsWanted) break;
    const cn = canals[k], h = rng.int(5, 6);
    for (let t = 0; t < 20; t++) {
      const v0 = rng.int(3, V - h - 3);
      let straight = true;
      for (let v = v0 - 1; v <= v0 + h; v++) if (cn.c[v] !== cn.c[v0]) straight = false;
      if (straight) { cn.pool = { v0, v1: v0 + h - 1 }; break; }
    }
  }
  // The footprints must leave a buildable block between each pair, and at the edges.
  for (let v = 1; v < V - 1; v++) {
    let prev = 0;
    for (let k = 0; k < n; k++) {
      const [a, b] = foot(k, v);
      if (a - prev - 1 < B.minBlock || a < 2) return null;
      prev = b;
    }
    if (U - 1 - prev - 1 < B.minBlock) return null;
  }
  // Lay the water and the quays.
  for (let k = 0; k < n; k++) {
    const cn = canals[k];
    for (let v = 1; v < V - 1; v++) {
      const [a, b] = foot(k, v);
      for (let u = a; u <= b; u++) put(u, v, T.QUAY);
      const w = cn.pool && v >= cn.pool.v0 && v <= cn.pool.v1 ? widen : 0;
      for (let u = cn.c[v] - w; u <= cn.c[v] + cn.wd - 1 + w; u++) put(u, v, T.CANAL);
      cn.lo[v] = a; cn.hi[v] = b;
    }
  }
  // The islands: the canal's own course through the pool, with water all round.
  const caches = [];
  for (const cn of canals) {
    if (!cn.pool) continue;
    const { v0, v1 } = cn.pool, cells = [];
    for (let v = v0 + 1; v <= v1 - 1; v++) for (let u = cn.c[v]; u <= cn.c[v] + cn.wd - 1; u++) { put(u, v, T.QUAY); cells.push([u, v]); }
    const mid = cells[(cells.length >> 1)];
    caches.push(across ? { x: mid[1], y: mid[0] } : { x: mid[0], y: mid[1] });
  }

  // ---- bridges ----
  const gapCanal = rng.chance(B.gapChance) ? rng.int(0, n - 1) : -1;
  for (let k = 0; k < n; k++) {
    const cn = canals[k];
    const inPool = (v) => cn.pool && v >= cn.pool.v0 - 1 && v <= cn.pool.v1 + 1;
    let gap = null;
    if (k === gapCanal) {
      const run = Math.min(B.gapRun, V - 8);
      const g0 = rng.int(1, V - 1 - run);
      gap = [g0, g0 + run - 1];
    }
    const spans = [];
    const can = (v) => v >= 2 && v <= V - 3 && !inPool(v) && !(gap && v >= gap[0] && v <= gap[1]) && cn.c[v] === cn.c[v - 1] && cn.c[v] === cn.c[v + 1];
    for (let v = rng.int(2, 8); v <= V - 3; v += rng.int(B.bridgeEvery[0], B.bridgeEvery[1])) {
      // The nearest row to v where the canal runs straight and a bridge may go.
      let at = -1;
      for (let d = 0; d < 6 && at < 0; d++) at = can(v + d) ? v + d : can(v - d) ? v - d : -1;
      if (at >= 0 && !spans.some((s) => Math.abs(s - at) < 6)) spans.push(at);
    }
    // Every canal has a bridge somewhere: the main route never needs a swim.
    if (!spans.length) {
      const opts = [];
      for (let v = 2; v <= V - 3; v++) if (can(v)) opts.push(v);
      if (!opts.length) return null;
      spans.push(rng.pick(opts));
    }
    for (const v of spans) for (let u = cn.c[v]; u <= cn.c[v] + cn.wd - 1; u++) put(u, v, T.BRIDGE);
    cn.bridges = spans;
  }

  // ---- the blocks between the canals, and their rooms ----
  // A cell is free for a room if it is rock with no canal footprint within a tile.
  const near = (u, v) => {
    for (let k = 0; k < n; k++) {
      for (let dv = -1; dv <= 1; dv++) {
        const vv = Math.max(1, Math.min(V - 2, v + dv));
        if (u >= canals[k].lo[vv] - 1 && u <= canals[k].hi[vv] + 1) return true;
      }
    }
    return false;
  };
  const blockOf = (u, v) => { let b = 0; for (let k = 0; k < n; k++) if (u > canals[k].hi[v]) b = k + 1; return b; };
  const rooms = [];
  const want = (n + 1) * rng.int(B.roomsPerBlock[0], B.roomsPerBlock[1]);
  for (let t = 0; t < 900 && rooms.length < want; t++) {
    const w = rng.int(B.roomW[0], B.roomW[1]), h = rng.int(B.roomH[0], B.roomH[1]);
    // Rooms are laid out in map terms (x, y), whichever way the canals run.
    const rw = across ? h : w, rh = across ? w : h;
    const x = rng.int(2, lv.w - rw - 2), y = rng.int(2, lv.h - rh - 2);
    if (rooms.some((r) => x <= r.x + r.w + 1 && x + rw + 1 >= r.x && y <= r.y + r.h + 1 && y + rh + 1 >= r.y)) continue;
    let clear = true;
    for (let yy = y - 1; yy <= y + rh && clear; yy++) for (let xx = x - 1; xx <= x + rw && clear; xx++) {
      const [u, v] = across ? [yy, xx] : [xx, yy];
      if (near(u, v)) clear = false;
    }
    if (!clear) continue;
    const r = { x, y, w: rw, h: rh, cx: x + (rw >> 1), cy: y + (rh >> 1) };
    const [cu, cv] = across ? [r.cy, r.cx] : [r.cx, r.cy];
    r.block = blockOf(cu, cv); r.u = cu; r.v = cv;
    rooms.push(r);
  }
  const blocks = Array.from({ length: n + 1 }, (_, b) => rooms.filter((r) => r.block === b));
  if (blocks.some((bl) => bl.length < 2)) return null;
  for (const r of rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) lv.tiles[y * lv.w + x] = T.FLOOR;

  // Corridors: rooms in a block joined in order along the canal, plus a loop or two.
  const digXY = (x, y) => { if (x > 0 && y > 0 && x < lv.w - 1 && y < lv.h - 1 && lv.tiles[y * lv.w + x] === T.WALL) lv.tiles[y * lv.w + x] = T.FLOOR; };
  const carve = (a, b) => {
    let x = a.cx, y = a.cy;
    const first = rng.chance(0.5);
    const sx = () => { while (x !== b.cx) { x += Math.sign(b.cx - x); digXY(x, y); } };
    const sy = () => { while (y !== b.cy) { y += Math.sign(b.cy - y); digXY(x, y); } };
    if (first) { sx(); sy(); } else { sy(); sx(); }
  };
  for (const bl of blocks) {
    bl.sort((a, b) => a.v - b.v);
    for (let i = 1; i < bl.length; i++) carve(bl[i - 1], bl[i]);
    if (bl.length > 3 && rng.chance(0.6)) carve(rng.pick(bl), rng.pick(bl));
  }
  // Each block goes down to the quay of every canal it faces, in a few places.
  for (let b = 0; b <= n; b++) {
    for (const k of [b - 1, b]) {
      if (k < 0 || k >= n) continue;
      const dir = k === b ? 1 : -1; // towards canal k: up u on its left bank side
      const bl = blocks[b].slice().sort((r1, r2) => (dir > 0 ? r2.u - r1.u : r1.u - r2.u));
      const links = rng.int(B.quayLinks[0], B.quayLinks[1]);
      let made = 0;
      for (const r of [...bl.slice(0, 3), ...rng.shuffle(bl.slice(3))]) {
        if (made >= links) break;
        // A row (along v) inside the room, then dig across u to the quay.
        const vLo = across ? r.x : r.y, vHi = across ? r.x + r.w - 1 : r.y + r.h - 1;
        const v = rng.int(vLo, vHi);
        let u = dir > 0 ? (across ? r.y + r.h : r.x + r.w) : (across ? r.y - 1 : r.x - 1);
        const path = [];
        let reached = false, joined = false;
        while (ok(u, v)) {
          const t = get(u, v);
          if (t === T.QUAY) { reached = true; break; }
          if (t !== T.WALL) { joined = TILE[t].walk; break; } // ran into another room: that will do too
          path.push(u); u += dir;
        }
        if (!reached && !joined) continue;
        for (const pu of path) put(pu, v, T.FLOOR);
        if (reached) made++;
      }
      if (!made) return null;
    }
  }

  // Doors where a corridor meets a room edge between two walls.
  for (const r of rooms) {
    const edge = [];
    for (let x = r.x; x < r.x + r.w; x++) edge.push([x, r.y - 1], [x, r.y + r.h]);
    for (let y = r.y; y < r.y + r.h; y++) edge.push([r.x - 1, y], [r.x + r.w, y]);
    for (const [ex, ey] of edge) {
      const at = (x, y) => lv.tiles[y * lv.w + x];
      if (at(ex, ey) !== T.FLOOR) continue;
      const lr = at(ex - 1, ey) === T.WALL && at(ex + 1, ey) === T.WALL;
      const ud = at(ex, ey - 1) === T.WALL && at(ex, ey + 1) === T.WALL;
      if ((lr || ud) && rng.chance(0.55)) lv.tiles[ey * lv.w + ex] = rng.chance(0.7) ? T.DOOR : T.OPEN;
    }
  }

  // ---- dressing ----
  const litChance = Math.max(0.12, 0.7 - depth * 0.04) + (theme?.lit || 0);
  for (const r of rooms) {
    if (!rng.chance(litChance)) continue;
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) lv.lit[y * lv.w + x] = 1;
  }
  // The islands glow faintly: something down there has been growing on the stones.
  for (const c of caches) for (let y = c.y - 2; y <= c.y + 2; y++) for (let x = c.x - 2; x <= c.x + 2; x++) if (x > 0 && y > 0 && x < lv.w - 1 && y < lv.h - 1) lv.lit[y * lv.w + x] = 1;
  // Puddles where the canals have seeped in, and a little fallen stone.
  for (const r of rooms) {
    const free = () => { const x = rng.int(r.x, r.x + r.w - 1), y = rng.int(r.y, r.y + r.h - 1); return lv.tiles[y * lv.w + x] === T.FLOOR && !(x === r.cx && y === r.cy) ? [x, y] : null; };
    if (rng.chance(Math.min(0.9, 0.3 * (theme?.puddles ?? 1)))) for (let k = rng.int(2, 5); k > 0; k--) { const c = free(); if (c) lv.tiles[c[1] * lv.w + c[0]] = T.WATER; }
    if (rng.chance(Math.min(0.9, 0.2 * (theme?.rubble ?? 1)))) for (let k = rng.int(1, 3); k > 0; k--) { const c = free(); if (c) lv.tiles[c[1] * lv.w + c[0]] = T.RUBBLE; }
  }
  // ---- checks: the dry route, the start and the far side ----
  const dry = (t) => t !== T.CANAL && TILE[t].walk;
  const startRoom = pickStart(lv, rooms, n, ctx, dry);
  if (!startRoom) return null;
  const { room: a, far } = startRoom;
  lv.start = { x: a.cx, y: a.cy };
  // Every floor tile on foot, without a swim.
  const dd = ctx.distanceMap(lv, a.cx, a.cy, (t) => dry(t));
  for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.FLOOR && dd[i] < 0) return null;
  // The room the stairs will be in is left off the room list, so no special room claims it.
  lv.rooms = [a, ...rooms.filter((r) => r !== a && r !== far)];
  lv.canals = canals.map((cn) => ({ bridges: cn.bridges, across }));
  lv.caches = caches;

  if (!ctx.connected(lv)) return null;
  return lv;
}

// The start: a room on an outer block whose farthest floor tile (where the
// stairs down will go) is on the far side of at least one canal. Returns
// { room, far } or null.
function pickStart(lv, rooms, n, ctx, dry) {
  const region = dryRegions(lv, ctx, dry);
  const cands = rooms.filter((r) => r.block === 0 || r.block === n).sort((a, b) => Math.abs(b.u - a.u) - Math.abs(a.u - b.u));
  for (const r of cands) {
    const d = ctx.distanceMap(lv, r.cx, r.cy);
    let best = -1, at = -1;
    for (let i = 0; i < d.length; i++) if (d[i] > best && lv.tiles[i] === T.FLOOR) { best = d[i]; at = i; }
    if (at < 0) continue;
    const here = region[r.cy * lv.w + r.cx];
    if (region[at] === here) continue;
    // The stairs' room, and the next best floor outside it must also be across the water
    // (a special room might take the farthest tile).
    const x = at % lv.w, y = (at / lv.w) | 0;
    const far = rooms.find((q) => x >= q.x && y >= q.y && x < q.x + q.w && y < q.y + q.h) || null;
    let best2 = -1, at2 = -1;
    for (let i = 0; i < d.length; i++) {
      if (lv.tiles[i] !== T.FLOOR || d[i] <= best2) continue;
      const xi = i % lv.w, yi = (i / lv.w) | 0;
      if (far && xi >= far.x && yi >= far.y && xi < far.x + far.w && yi < far.y + far.h) continue;
      best2 = d[i]; at2 = i;
    }
    if (at2 >= 0 && region[at2] === here) continue;
    return { room: r, far };
  }
  return null;
}

// Label the land in pieces cut apart by the water (bridges count as water here):
// two tiles share a label if you can walk between them without crossing a canal.
export function dryRegions(lv, ctx, dry) {
  const region = new Int32Array(lv.tiles.length).fill(-1);
  let id = 0;
  const land = (t) => dry(t) && t !== T.BRIDGE;
  for (let i = 0; i < lv.tiles.length; i++) {
    if (region[i] >= 0 || !land(lv.tiles[i])) continue;
    const d = ctx.distanceMap(lv, i % lv.w, (i / lv.w) | 0, (t) => land(t));
    for (let j = 0; j < d.length; j++) if (d[j] >= 0) region[j] = id;
    id++;
  }
  return region;
}
