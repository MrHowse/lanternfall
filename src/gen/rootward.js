// The Rootward generator (depths 13-14): where the city is mostly root. The
// bones of the level are the old caves or rooms and corridors under it (the
// district's cavesChance picks which); the roots are laid over them:
//
//   - root walls (T.ROOTS) plug some passages, but only passages the level can
//     do without: with every root wall counted as rock, every floor tile can
//     still be reached from the start. So you can always walk round; burning
//     through is a shortcut, never the only way.
//   - root masses grow out of the rock faces (never into the floor). Burn one
//     and you have an alcove, or, where the rock was thin, a new way through.
//   - curtains of hanging roots (T.HANGING_ROOTS) hang across passages, and
//     clumps of them over open floor. You walk through them; you cannot see
//     through them.
//   - one or two hollows are dug into solid rock, each joined to the level by a
//     short neck. Only the rooms layout has rock thick enough: the caves leave
//     almost no solid block, so cave levels (most of Rootward) have none. Their floor is root-matted (T.ROOT_BED), not plain floor, so
//     nothing generated later (stairs, monsters, loot, traps, landmarks) lands
//     in them. On your first arrival src/roots.js seals each neck with root and
//     puts the roots' hoard inside (when the seal leaves the rest of the level
//     joined up; otherwise the neck gets hanging roots instead).
//
// lv.rootward records the hollows: plain data, fixed when the level is made,
// saved with it. Registered as reg.generators.rootward by src/packs/roots.js;
// called by generateLevel with ctx (see MODDING.md). Numbers in ROOTS
// (src/data/roots.js).
import { T, TILE } from '../tiles.js';
import { ROOTS } from '../data/roots.js';

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function rootward(rng, depth, ctx) {
  for (let t = 0; t < ROOTS.tries; t++) {
    const lv = attempt(rng, depth, ctx);
    if (lv) return lv;
  }
  return null;
}

function attempt(rng, depth, ctx) {
  const R = ROOTS;
  const caves = rng.chance(ctx.district?.cavesChance ?? 0);
  const lv = caves ? ctx.cavesLevel(rng, depth) : ctx.roomsLevel(rng, depth);
  if (!lv?.start) return null;
  const w = lv.w, h = lv.h;
  const I = (x, y) => y * w + x;
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? lv.tiles[I(x, y)] : T.WALL);
  const put = (x, y, t) => { lv.tiles[I(x, y)] = t; };
  const walk = (x, y) => !!TILE[at(x, y)]?.walk;
  const inner = (x, y) => x >= 2 && y >= 2 && x <= w - 3 && y <= h - 3;
  const range = (r) => rng.int(r[0], r[1]);
  const start = lv.start;
  const isStart = (x, y) => Math.abs(x - start.x) <= 1 && Math.abs(y - start.y) <= 1;
  const fromStart = ctx.distanceMap(lv, start.x, start.y);

  // ---- hollows, dug into solid rock first ----
  const hollows = [];
  const solid = (x0, y0, ww, hh) => {
    if (x0 < 1 || y0 < 1 || x0 + ww > w - 1 || y0 + hh > h - 1) return false;
    for (let y = y0; y < y0 + hh; y++) for (let x = x0; x < x0 + ww; x++) if (lv.tiles[I(x, y)] !== T.WALL) return false;
    return true;
  };
  for (let n = range(R.hollows), tries = 0; n > 0 && tries < 300; tries++) {
    const hw = range(R.hollowW), hh = range(R.hollowH);
    const x = rng.int(2, w - hw - 3), y = rng.int(2, h - hh - 3);
    if (!solid(x - 1, y - 1, hw + 2, hh + 2)) continue;
    if (hollows.some((o) => x <= o.x + o.w + 3 && x + hw + 3 >= o.x && y <= o.y + o.h + 3 && y + hh + 3 >= o.y)) continue;
    let made = null;
    for (const side of rng.shuffle([0, 1, 2, 3])) {
      const [dx, dy, sx, sy] = [
        [0, -1, x + rng.int(0, hw - 1), y - 1], [0, 1, x + rng.int(0, hw - 1), y + hh],
        [-1, 0, x - 1, y + rng.int(0, hh - 1)], [1, 0, x + hw, y + rng.int(0, hh - 1)],
      ][side];
      const neck = [];
      let cx = sx, cy = sy, out = null;
      for (let k = 0; k < 4; k++) {
        if (!inner(cx, cy) && !(cx >= 1 && cy >= 1 && cx <= w - 2 && cy <= h - 2)) break;
        const t = at(cx, cy);
        if (t === T.FLOOR && k > 0) { out = [cx, cy]; break; }
        if (t !== T.WALL) break;
        // The neck runs through rock: walls on both sides of it.
        if (dx === 0 ? (walk(cx - 1, cy) || walk(cx + 1, cy)) : (walk(cx, cy - 1) || walk(cx, cy + 1))) break;
        neck.push([cx, cy]);
        cx += dx; cy += dy;
      }
      if (!out || !neck.length || neck.length > 3) continue;
      const d = fromStart[I(out[0], out[1])];
      if (d < R.hollowFar) continue;
      made = { neck, out };
      break;
    }
    if (!made) continue;
    for (let yy = y; yy < y + hh; yy++) for (let xx = x; xx < x + hw; xx++) { put(xx, yy, T.ROOT_BED); lv.lit[I(xx, yy)] = 0; }
    for (const [nx, ny] of made.neck) { put(nx, ny, T.ROOT_BED); lv.lit[I(nx, ny)] = 0; }
    hollows.push({ x, y, w: hw, h: hh, neck: made.neck });
    n--;
  }
  const nearHollow = (x, y) => hollows.some((o) => x >= o.x - 2 && x <= o.x + o.w + 1 && y >= o.y - 2 && y <= o.y + o.h + 1)
    || hollows.some((o) => o.neck.some(([a, b]) => Math.abs(a - x) <= 2 && Math.abs(b - y) <= 2));

  // ---- root masses out of the rock faces ----
  const faceOk = (x, y) => x >= 1 && y >= 1 && x <= w - 2 && y <= h - 2 && at(x, y) === T.WALL && !nearHollow(x, y);
  const touchesFloor = (x, y) => N8.some(([dx, dy]) => walk(x + dx, y + dy));
  const seeds = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (faceOk(x, y) && N4.some(([dx, dy]) => at(x + dx, y + dy) === T.FLOOR)) seeds.push([x, y]);
  let masses = 0;
  const massN = range(R.faces);
  for (const [sx, sy] of rng.shuffle(seeds)) {
    if (masses >= massN) break;
    if (at(sx, sy) !== T.WALL) continue;
    const want = range(R.faceSize), mass = [[sx, sy]];
    put(sx, sy, T.ROOTS);
    for (let k = 0; k < 40 && mass.length < want; k++) {
      const [mx, my] = rng.pick(mass);
      const [dx, dy] = rng.pick(N4);
      const x = mx + dx, y = my + dy;
      // Along the face, or now and then one deeper into the rock.
      if (!faceOk(x, y) || (!touchesFloor(x, y) && !rng.chance(0.3))) continue;
      put(x, y, T.ROOTS);
      mass.push([x, y]);
    }
    masses++;
  }

  // ---- root thickets standing on open floor (the caves are wide open) ----
  const open = (x, y) => inner(x, y) && at(x, y) === T.FLOOR && N8.every(([dx, dy]) => at(x + dx, y + dy) === T.FLOOR);
  for (let k = range(caves ? R.thickets : R.thicketsRooms), tries = 0; k > 0 && tries < 200; tries++) {
    const x = rng.int(3, w - 4), y = rng.int(3, h - 4);
    if (!open(x, y) || fromStart[I(x, y)] < 5 || nearHollow(x, y)) continue;
    const r = range(R.thicketR), cellsT = [];
    for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
      if (!inner(xx, yy) || at(xx, yy) !== T.FLOOR || isStart(xx, yy)) continue;
      if ((xx - x) ** 2 + (yy - y) ** 2 > r * r + 1 || ((xx !== x || yy !== y) && !rng.chance(0.75))) continue;
      cellsT.push([xx, yy]);
    }
    for (const [a, b] of cellsT) put(a, b, T.ROOTS);
    if (!ctx.connected(lv)) { for (const [a, b] of cellsT) put(a, b, T.FLOOR); continue; }
    k--;
  }

  // ---- passages: floor with rock (or root) on two opposite sides ----
  const blocked = (x, y) => !walk(x, y);
  const passage = (x, y) => inner(x, y) && at(x, y) === T.FLOOR && !isStart(x, y)
    && ((blocked(x - 1, y) && blocked(x + 1, y) && walk(x, y - 1) && walk(x, y + 1))
      || (blocked(x, y - 1) && blocked(x, y + 1) && walk(x - 1, y) && walk(x + 1, y)));
  const cells = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (passage(x, y)) cells.push([x, y]);
  rng.shuffle(cells);

  // ---- root walls across passages the level can do without ----
  const plugs = [], plugN = range(R.plugs);
  for (const [x, y] of cells) {
    if (plugs.length >= plugN) break;
    if (!passage(x, y) || plugs.some(([a, b]) => Math.abs(a - x) < 6 && Math.abs(b - y) < 6)) continue;
    const ns = blocked(x - 1, y); // walls east and west: the passage runs north-south
    const run = [[x, y]];
    if (range(R.plugLen) > 1) { const [nx, ny] = ns ? [x, y + 1] : [x + 1, y]; if (passage(nx, ny)) run.push([nx, ny]); }
    for (const [a, b] of run) put(a, b, T.ROOTS);
    if (!ctx.connected(lv)) { for (const [a, b] of run) put(a, b, T.FLOOR); continue; }
    plugs.push([x, y]);
  }

  // ---- curtains of hanging roots across other passages, clumps on open floor ----
  let curtains = 0;
  const curtainN = range(R.curtains);
  for (const [x, y] of cells) {
    if (curtains >= curtainN) break;
    if (!passage(x, y)) continue;
    put(x, y, T.HANGING_ROOTS);
    curtains++;
  }
  for (let k = range(R.clumps), tries = 0; k > 0 && tries < 200; tries++) {
    const x = rng.int(2, w - 3), y = rng.int(2, h - 3);
    if (at(x, y) !== T.FLOOR || isStart(x, y) || fromStart[I(x, y)] < 4) continue;
    const r = range(R.clumpR);
    for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
      if (!inner(xx, yy) || at(xx, yy) !== T.FLOOR || isStart(xx, yy)) continue;
      if ((xx - x) ** 2 + (yy - y) ** 2 > r * r + 1 || ((xx !== x || yy !== y) && !rng.chance(0.6))) continue;
      put(xx, yy, T.HANGING_ROOTS);
    }
    k--;
  }

  lv.rootward = { hollows: hollows.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h, neck: o.neck.map(([a, b]) => [a, b]) })), plugs: plugs.length };
  if (!ctx.connected(lv)) return null;
  for (const t of lv.tiles) if (!TILE[t]) return null;
  return lv;
}
