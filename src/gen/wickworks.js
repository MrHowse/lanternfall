// The Wickworks generator (depths 9-10): the lamp foundry. One long foundry
// hall runs across the level. Workshops are packed along both its sides, each
// with a door onto the hall or through to a neighbour; behind them is rock.
// Lines of bellows vents (T.GRATE) cross the hall from wall to wall, and the
// bellows still blast flame up through them on a beat (src/works.js). Lamp
// kilns (T.KILN) are set into the hall's walls, each with one filling of oil.
// Here and there the hall floor has fallen into a chasm, and iron catwalks
// (T.CATWALK), one tile wide, carry the way across. Baffles, wall stubs from
// the top and bottom walls in turn, make the hall zigzag, so no row of it sees
// from one end to the other. Off one side is the casting
// floor, a big open room: room enough for the Great Kiln or the Bellows Gallery
// (landmarks, src/data/landmarks.js) if one turns up on this level.
//
// The casting floor is marked `keep: true` on lv.rooms, so special rooms never
// carve over it (src/mapgen.js, addSpecials). The hall is not on lv.rooms at
// all (nothing is carved or stamped into it). lv.works records the hall, the
// casting floor, the chasms, the vent lines (with their beat) and the kilns:
// plain data, fixed when the level is made, saved with it. Registered as
// reg.generators.wickworks by src/packs/works.js; called by generateLevel with
// ctx (see MODDING.md). Numbers in WORKS (src/data/works.js).
import { T, TILE } from '../tiles.js';
import { WORKS } from '../data/works.js';

export function wickworks(rng, depth, ctx) {
  // Now and then the old caves under the foundry instead (the district's cavesChance).
  if (rng.chance(ctx.district?.cavesChance ?? 0)) return ctx.cavesLevel(rng, depth);
  for (let t = 0; t < WORKS.tries; t++) {
    const lv = attempt(rng, depth, ctx);
    if (lv) return lv;
  }
  return null;
}

function attempt(rng, depth, ctx) {
  const W = WORKS;
  const lv = ctx.blank(depth, 'works');
  const theme = ctx.theme || null;
  lv.theme = theme ? theme.id : null;
  const w = lv.w, h = lv.h;
  const I = (x, y) => y * w + x;
  const put = (x, y, t) => { lv.tiles[I(x, y)] = t; };
  const at = (x, y) => lv.tiles[I(x, y)];
  const range = (r) => rng.int(r[0], r[1]);

  // ---- the hall ----
  const HH = range(W.hall.h);
  const X0 = 1 + range(W.hall.margin), X1 = w - 2 - range(W.hall.margin);
  const Y0 = Math.floor((h - HH) / 2) + rng.int(-2, 2), Y1 = Y0 + HH - 1;
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) put(x, y, T.FLOOR);
  const hall = { x: X0, y: Y0, w: X1 - X0 + 1, h: HH };

  // ---- the casting floor, off one side, with a gate three wide ----
  const cw = W.casting.w, ch = W.casting.h;
  const top = rng.chance(0.5);
  const cx0 = rng.int(X0 + 10, X1 - 10 - cw + 1);
  const cy0 = top ? Y0 - 1 - ch : Y1 + 2;
  if (cy0 < 2 || cy0 + ch > h - 2 || cx0 < X0) return null;
  for (let y = cy0; y < cy0 + ch; y++) for (let x = cx0; x < cx0 + cw; x++) put(x, y, T.FLOOR);
  const wallRow = (isTop) => (isTop ? Y0 - 1 : Y1 + 1);
  const gx = cx0 + (cw >> 1) - 1 + rng.int(-3, 3);
  const gate = [[gx, wallRow(top)], [gx + 1, wallRow(top)], [gx + 2, wallRow(top)]];
  for (const [x, y] of gate) put(x, y, T.FLOOR);
  const casting = { x: cx0, y: cy0, w: cw, h: ch, cx: cx0 + (cw >> 1), cy: cy0 + (ch >> 1), keep: true, casting: true };

  // ---- chasms, with catwalks across ----
  // Never near the hall's ends, the casting gate or each other.
  const busy = []; // [x0, x1] stretches of hall that vents and chasms keep clear of
  busy.push([gx - 2, gx + 4]);
  const chasms = [];
  for (let n = range(W.chasms), tries = 0; n > 0 && tries < 40; tries++) {
    const len = range(W.chasmLen);
    const sx0 = rng.int(X0 + 8, X1 - 8 - len + 1), sx1 = sx0 + len - 1;
    if (busy.some(([a, b]) => sx0 <= b + 3 && sx1 >= a - 3)) continue;
    // Catwalk rows: inside the hall, never on its edge rows, two rows apart at least.
    const rows = [];
    for (let k = range(W.catwalks), t2 = 0; k > 0 && t2 < 20; t2++) {
      const r = rng.int(Y0 + 1, Y1 - 1);
      if (rows.some((q) => Math.abs(q - r) < 2)) continue;
      rows.push(r); k--;
    }
    if (!rows.length) continue;
    rows.sort((a, b) => a - b);
    for (let y = Y0; y <= Y1; y++) for (let x = sx0; x <= sx1; x++) put(x, y, rows.includes(y) ? T.CATWALK : T.CHASM);
    chasms.push({ x0: sx0, x1: sx1, y0: Y0, y1: Y1, catwalks: rows });
    busy.push([sx0, sx1]);
    n--;
  }
  if (!chasms.length) return null;

  // ---- lines of bellows vents across the hall ----
  const runs = [];
  for (let n = range(W.runs), tries = 0; n > 0 && tries < 60; tries++) {
    const x = rng.int(X0 + 4, X1 - 4);
    if (busy.some(([a, b]) => x >= a - 2 && x <= b + 2)) continue;
    if (runs.some((r) => Math.abs(r.x - x) < 5)) continue;
    const cells = [];
    for (let y = Y0; y <= Y1; y++) { put(x, y, T.GRATE); cells.push([x, y]); }
    const period = range(W.period);
    runs.push({ x, cells, period, phase: rng.int(0, period - 1) });
    n--;
  }
  if (!runs.length) return null;
  runs.sort((a, b) => a.x - b.x);
  // Neighbouring lines never blast on the same turn as each other, as far as their beats allow.
  for (let k = 1; k < runs.length; k++) if (runs[k].period === runs[k - 1].period && runs[k].phase === runs[k - 1].phase) runs[k].phase = (runs[k].phase + 3) % runs[k].period;

  // ---- workshops packed along both sides ----
  const shops = [];
  const isHallFloor = (x, y) => at(x, y) === T.FLOOR;
  for (const isTop of [true, false]) {
    const wy = wallRow(isTop), front = isTop ? Y0 : Y1;
    let a = X0;
    let prev = null;
    while (a <= X1 - 2) {
      const sw = range(W.shop.w);
      let b = Math.min(X1, a + sw - 1);
      if (b - a + 1 < 3) break;
      // Leave the casting floor (and the wall beside it) alone.
      if (isTop === top && a <= cx0 + cw && b >= cx0 - 1) {
        if (a > cx0 - 4) { a = cx0 + cw + 1; prev = null; continue; }
        b = cx0 - 2; // stop short, so the casting floor's wall is this one's wall too
      }
      const rh = range(W.shop.h);
      const ry0 = isTop ? wy - rh : wy + 1;
      if (ry0 < 2 || ry0 + rh > h - 2 || rng.chance(W.shopGap)) { a = b + 2; prev = null; continue; }
      for (let y = ry0; y < ry0 + rh; y++) for (let x = a; x <= b; x++) put(x, y, T.FLOOR);
      const s = { x: a, y: ry0, w: b - a + 1, h: rh, top: isTop, wy, front, left: prev, doors: 0 };
      if (prev) prev.right = s;
      shops.push(s);
      prev = s;
      a = b + 2;
    }
  }
  const doorTile = () => (rng.chance(W.openDoor) ? T.OPEN : T.DOOR);
  // A door onto the hall where the hall floor in front is plain floor.
  const reached = new Set();
  for (const s of shops) {
    const xs = [];
    for (let x = s.x; x <= s.x + s.w - 1; x++) if (isHallFloor(x, s.front) && at(x, s.wy) === T.WALL && at(x - 1, s.wy) === T.WALL && at(x + 1, s.wy) === T.WALL) xs.push(x);
    if (!xs.length) continue;
    put(rng.pick(xs), s.wy, doorTile());
    s.doors++;
    reached.add(s);
  }
  // Doors between neighbours (in the wall column they share), where both rooms meet it.
  const sideDoor = (s, t) => {
    const x = s.x + s.w, y0 = Math.max(s.y, t.y), y1 = Math.min(s.y + s.h - 1, t.y + t.h - 1);
    if (y1 < y0 || t.x !== x + 1) return false;
    put(x, rng.int(y0, y1), doorTile());
    s.doors++; t.doors++;
    return true;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const s of shops) {
      if (reached.has(s)) continue;
      for (const t of rng.shuffle([s.left, s.right].filter((q) => q && reached.has(q)))) {
        if ((t === s.left ? sideDoor(t, s) : sideDoor(s, t))) { reached.add(s); changed = true; break; }
      }
    }
  }
  for (const s of shops) if (s.right && reached.has(s) && reached.has(s.right) && rng.chance(W.innerDoors)) sideDoor(s, s.right);
  // Workshops nobody can get into stay solid.
  for (const s of shops) if (!reached.has(s)) for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) put(x, y, T.WALL);
  const rooms = shops.filter((s) => reached.has(s)).map((s) => ({ x: s.x, y: s.y, w: s.w, h: s.h, cx: s.x + (s.w >> 1), cy: s.y + (s.h >> 1) }));
  if (rooms.length < 8) return null;

  // ---- pillars along both sides of the hall ----
  const doorAt = (x, y) => [T.DOOR, T.OPEN].includes(at(x, y)) || gate.some(([a, b]) => a === x && b === y);
  if (W.pillars > 0) {
    for (let x = X0 + 2; x <= X1 - 2; x += W.pillars) {
      for (const [y, wy] of [[Y0, Y0 - 1], [Y1, Y1 + 1]]) {
        if (at(x, y) !== T.FLOOR || [x - 1, x, x + 1].some((xx) => doorAt(xx, wy))) continue;
        put(x, y, T.PILLAR);
      }
    }
  }

  // ---- baffles: wall stubs from alternate sides, so the hall zigzags ----
  // Never within a tile of a vent line, a chasm or catwalk stretch or the
  // casting gate, nor in front of a door in the wall the stub runs from (the far
  // wall keeps its gap); where a column is not clear, the baffle moves on to the
  // next one that is.
  const baffles = [], B = W.baffle || {};
  const every = Array.isArray(B.every) ? B.every : [B.every || 0, B.every || 0];
  if (every[0] > 0) {
    const nearVent = (x) => runs.some((r) => Math.abs(r.x - x) <= 1);
    const nearBusy = (x) => busy.some(([a, b]) => x >= a - 1 && x <= b + 1);
    const clear = (x, top) => x > X0 + 1 && x < X1 - 1 && !nearVent(x) && !nearBusy(x) && !doorAt(x, top ? Y0 - 1 : Y1 + 1);
    const len = Math.max(1, HH - (B.gap ?? 3));
    let fromTop = rng.chance(0.5);
    for (let x = X0 + 6; x < X1 - 2;) {
      let bx = x;
      while (bx < X1 - 2 && !clear(bx, fromTop)) bx++;
      if (bx >= X1 - 2) break;
      for (let k = 0; k < len; k++) put(bx, fromTop ? Y0 + k : Y1 - k, T.WALL);
      // A side pillar on the far edge row would narrow the gap: take it out.
      for (let k = len; k < HH; k++) { const y = fromTop ? Y0 + k : Y1 - k; if (at(bx, y) === T.PILLAR) put(bx, y, T.FLOOR); }
      baffles.push({ x: bx, top: fromTop, len });
      fromTop = !fromTop;
      x = bx + range(every);
    }
    // A 2x2 block of pillars mid-hall, halfway between two baffles, on plain floor
    // and kept clear of vents, chasms and the gate as the baffles are.
    const my = Y0 + ((HH - 2) >> 1);
    for (let k = 1; k < baffles.length; k++) {
      if (!rng.chance(B.block ?? 0)) continue;
      // Halfway, or as near it as fits, two tiles at least from either baffle.
      const lo = baffles[k - 1].x + 2, hi = baffles[k].x - 3, mid = (baffles[k - 1].x + baffles[k].x) >> 1;
      const cellsAt = (bx) => [[bx, my], [bx + 1, my], [bx, my + 1], [bx + 1, my + 1]];
      const fits = (bx) => bx >= lo && bx <= hi && cellsAt(bx).every(([x, y]) => at(x, y) === T.FLOOR) && ![bx, bx + 1].some((x) => nearVent(x) || nearBusy(x));
      const bx = [0, -1, 1, -2, 2, -3, 3].map((d) => mid + d).find(fits);
      if (bx != null) for (const [x, y] of cellsAt(bx)) put(x, y, T.PILLAR);
    }
  }

  // ---- lamp kilns in the hall's walls ----
  const kilns = [];
  const kilnSpots = [];
  for (const [wy, fy] of [[Y0 - 1, Y0], [Y1 + 1, Y1]]) {
    for (let x = X0 + 1; x <= X1 - 1; x++) {
      if (at(x, wy) !== T.WALL || at(x, fy) !== T.FLOOR) continue;
      if ([x - 1, x + 1].some((xx) => doorAt(xx, wy) || at(xx, fy) === T.GRATE)) continue;
      kilnSpots.push([x, wy]);
    }
  }
  const kilnN = range(W.kilns);
  for (const [x, y] of rng.shuffle(kilnSpots)) {
    if (kilns.length >= kilnN) break;
    if (kilns.some(([kx]) => Math.abs(kx - x) < 6)) continue;
    put(x, y, T.KILN);
    kilns.push([x, y]);
  }
  if (kilns.length < W.kilns[0]) return null;

  // ---- dressing ----
  const R = W.kilnLight;
  for (const [kx, ky] of kilns) for (let y = ky - R; y <= ky + R; y++) for (let x = kx - R; x <= kx + R; x++) {
    if (x >= 0 && y >= 0 && x < w && y < h && (x - kx) ** 2 + (y - ky) ** 2 <= R * R + 1) lv.lit[I(x, y)] = 1;
  }
  const litChance = Math.max(0.12, 0.7 - depth * 0.04) + (theme?.lit || 0);
  for (const r of rooms) {
    if (!rng.chance(litChance)) continue;
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) lv.lit[I(x, y)] = 1;
  }
  for (const r of rooms) {
    if (!rng.chance(Math.min(0.95, W.rubble * (theme?.rubble ?? 1)))) continue;
    for (let k = rng.int(1, 2); k > 0; k--) {
      const x = rng.int(r.x, r.x + r.w - 1), y = rng.int(r.y, r.y + r.h - 1);
      if (at(x, y) === T.FLOOR && !(x === r.cx && y === r.cy)) put(x, y, T.RUBBLE);
    }
  }

  // ---- the start: the workshop farthest from the workshop farthest from any ----
  const farthestRoom = (from) => {
    const d = ctx.distanceMap(lv, from.cx, from.cy);
    let best = from, bd = -1;
    for (const r of rooms) { const v = d[I(r.cx, r.cy)]; if (v > bd) { bd = v; best = r; } }
    return best;
  };
  const a = farthestRoom(farthestRoom(rooms[0]));
  if (at(a.cx, a.cy) !== T.FLOOR) return null;
  lv.start = { x: a.cx, y: a.cy };
  lv.rooms = [a, ...rooms.filter((r) => r !== a), casting];
  lv.works = {
    hall,
    casting: { x: casting.x, y: casting.y, w: casting.w, h: casting.h, gate: gate.map(([x, y]) => [x, y]) },
    chasms,
    runs,
    kilns,
    baffles,
  };
  if (!ctx.connected(lv)) return null;
  // The catwalks really join the hall up: with the chasm as rock, it is still one piece.
  const solid = ctx.distanceMap(lv, lv.start.x, lv.start.y, (t) => t !== T.CHASM && !!TILE[t]?.walk);
  for (let i = 0; i < lv.tiles.length; i++) if (TILE[lv.tiles[i]]?.walk && lv.tiles[i] !== T.CHASM && solid[i] < 0) return null;
  for (const t of lv.tiles) if (!TILE[t]) return null;
  return lv;
}
