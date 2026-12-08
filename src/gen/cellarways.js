// The Cellarways generator (depths 1-2): a block of barrel-vaulted cellars
// laid out on a grid, each one a small room separated from its neighbours by a
// single brick wall with a low arch through it. The arches form a spanning tree
// (so everything joins up) plus some extra ones (so there are loops to run
// round). Somewhere in the block, a few cellars were knocked through into one
// great vault, the only open floor down here. A few cellars were bricked up long
// ago, and great casks stand against the walls. Registered as reg.generators.cellarways by
// src/packs/districts.js; called by generateLevel with ctx (see MODDING.md).
import { T } from '../tiles.js';

export const CELLARS = {
  rows: [3, 4], cols: [5, 7], // how many cellars down and across
  w: [4, 6], h: [3, 5], // inner size of a cellar (a column's width, a row's height)
  extraArches: 0.3, // chance each leftover neighbour pair gets an arch anyway
  bricked: 0.1, // chance a cellar is bricked up (missing from the grid)
  vault: [3, 2], // the great vault: this many cellars across and down knocked into one hall
  outlying: [1, 3], // lone cellars out in the rock, each down its own brick passage
  casks: [0, 3], // great casks per cellar, against its walls
  rubble: 0.25, // chance a cellar has a little fallen brick
  puddle: 0.15, // chance a cellar has a puddle (themes multiply it)
};

export function cellarways(rng, depth, ctx) {
  const lv = ctx.blank(depth, 'cellars');
  const theme = ctx.theme || null;
  lv.theme = theme ? theme.id : null;
  const rows = rng.int(CELLARS.rows[0], CELLARS.rows[1]), cols = rng.int(CELLARS.cols[0], CELLARS.cols[1]);
  const colW = Array.from({ length: cols }, () => rng.int(CELLARS.w[0], CELLARS.w[1]));
  const rowH = Array.from({ length: rows }, () => rng.int(CELLARS.h[0], CELLARS.h[1]));
  const W = colW.reduce((a, b) => a + b, 0) + cols + 1, H = rowH.reduce((a, b) => a + b, 0) + rows + 1;
  if (W > lv.w - 2 || H > lv.h - 2) return null;
  const x0 = rng.int(1, lv.w - W - 1), y0 = rng.int(1, lv.h - H - 1);
  const colX = [], rowY = [];
  for (let c = 0, x = x0 + 1; c < cols; x += colW[c] + 1, c++) colX.push(x);
  for (let r = 0, y = y0 + 1; r < rows; y += rowH[r] + 1, r++) rowY.push(y);
  const at = (x, y) => lv.tiles[y * lv.w + x];
  const put = (x, y, t) => { lv.tiles[y * lv.w + x] = t; };

  // The cellars, with a few bricked up (never so many that the block falls apart).
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    cells.push({ r, c, x: colX[c], y: rowY[r], w: colW[c], h: rowH[r], open: true });
  }
  const id = (r, c) => r * cols + c;
  // The great vault.
  const [vw, vh] = CELLARS.vault;
  const vr = rng.int(0, rows - vh), vc = rng.int(0, cols - vw);
  for (let r = vr; r < vr + vh; r++) for (let c = vc; c < vc + vw; c++) cells[id(r, c)].vault = true;
  for (const cell of rng.shuffle(cells.slice())) {
    if (cell.vault || !rng.chance(CELLARS.bricked)) continue;
    if (cells.filter((k) => k.open).length <= rows * cols * 0.8) break;
    cell.open = false;
    if (!gridConnected(cells, rows, cols)) cell.open = true;
  }
  const open = cells.filter((k) => k.open);
  for (const k of open) for (let y = k.y; y < k.y + k.h; y++) for (let x = k.x; x < k.x + k.w; x++) put(x, y, T.FLOOR);
  const tl = cells[id(vr, vc)], br = cells[id(vr + vh - 1, vc + vw - 1)];
  const vault = { x: tl.x, y: tl.y, w: br.x + br.w - tl.x, h: br.y + br.h - tl.y, vault: true };
  for (let y = vault.y; y < vault.y + vault.h; y++) for (let x = vault.x; x < vault.x + vault.w; x++) put(x, y, T.FLOOR);

  // Arches: a random spanning tree over the open cellars (Kruskal's, with a
  // tiny union-find), then extra arches for loops.
  const edges = [];
  for (const k of open) {
    const right = k.c + 1 < cols && cells[id(k.r, k.c + 1)];
    const down = k.r + 1 < rows && cells[id(k.r + 1, k.c)];
    if (right?.open) edges.push([k, right, 'h']);
    if (down?.open) edges.push([k, down, 'v']);
  }
  const parent = cells.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (const k of cells) if (k.vault) parent[find(id(k.r, k.c))] = find(id(vr, vc));
  const arches = [];
  const arch = (a, b, dir) => {
    let x, y;
    if (dir === 'h') { x = a.x + a.w; y = rng.int(a.y, a.y + a.h - 1); }
    else { y = a.y + a.h; x = rng.int(a.x, a.x + a.w - 1); }
    put(x, y, T.CELLAR_ARCH);
    arches.push({ x, y });
  };
  for (const [a, b, dir] of rng.shuffle(edges)) {
    if (a.vault && b.vault) continue;
    const ra = find(id(a.r, a.c)), rb = find(id(b.r, b.c));
    if (ra !== rb) { parent[ra] = rb; arch(a, b, dir); }
    else if (rng.chance(CELLARS.extraArches)) arch(a, b, dir);
  }

  // Rooms, for special rooms, populate and the minimap: one per cellar.
  const room = (k) => ({ x: k.x, y: k.y, w: k.w, h: k.h, cx: k.x + (k.w >> 1), cy: k.y + (k.h >> 1), vault: !!k.vault });
  const all = [room(vault), ...open.filter((k) => !k.vault).map(room)];

  // Outlying cellars: a lone cellar out in the rock on one side of the block,
  // reached by a brick passage that comes in through an arch in the outer wall.
  const block = { x0, y0, x1: x0 + W - 1, y1: y0 + H - 1 };
  const clear = (x, y, w, h) => x >= 2 && y >= 2 && x + w <= lv.w - 2 && y + h <= lv.h - 2
    && ![block, ...all.filter((r) => r.lone).map((r) => ({ x0: r.x - 1, y0: r.y - 1, x1: r.x + r.w, y1: r.y + r.h }))]
      .some((b) => x - 2 <= b.x1 && x + w + 1 >= b.x0 && y - 2 <= b.y1 && y + h + 1 >= b.y0);
  for (let n = rng.int(CELLARS.outlying[0], CELLARS.outlying[1]), tries = 0; n > 0 && tries < 60; tries++) {
    const w = rng.int(CELLARS.w[0], CELLARS.w[1] + 1), h = rng.int(CELLARS.h[0], CELLARS.h[1]);
    const x = rng.int(2, lv.w - w - 2), y = rng.int(2, lv.h - h - 2);
    if (!clear(x, y, w, h)) continue;
    const cx = x + (w >> 1), cy = y + (h >> 1);
    // Which side of the block it lies on (decided once, in the same order the
    // arch is placed below, so a cellar lying off a corner can't pick a cell on
    // one side and an arch on the other), then an open cellar along that side.
    const side = x + w < x0 ? 'left' : x > block.x1 ? 'right' : y + h < y0 ? 'top' : 'bottom';
    const onSide = { left: (k) => k.c === 0, right: (k) => k.c === cols - 1, top: (k) => k.r === 0, bottom: (k) => k.r === rows - 1 }[side];
    const edge = cells.filter((k) => k.open && onSide(k));
    if (!edge.length) continue;
    const k = rng.pick(edge);
    let ax, ay, ox, oy; // the arch, and the passage's last cell just outside it
    if (side === 'left') { ay = rng.int(k.y, k.y + k.h - 1); ax = x0; ox = x0 - 1; oy = ay; }
    else if (side === 'right') { ay = rng.int(k.y, k.y + k.h - 1); ax = block.x1; ox = ax + 1; oy = ay; }
    else if (side === 'top') { ax = rng.int(k.x, k.x + k.w - 1); ay = y0; oy = y0 - 1; ox = ax; }
    else { ax = rng.int(k.x, k.x + k.w - 1); ay = block.y1; oy = ay + 1; ox = ax; }
    if (arches.some((q) => Math.abs(q.x - ax) <= 1 && Math.abs(q.y - ay) <= 1)) continue;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, T.FLOOR);
    // Along the block's side first (outside it), then straight in.
    const sideways = side === 'left' || side === 'right';
    let px = cx, py = cy;
    const dig = () => { if (at(px, py) === T.WALL) put(px, py, T.FLOOR); };
    if (sideways) { while (py !== oy) { py += Math.sign(oy - py); dig(); } while (px !== ox) { px += Math.sign(ox - px); dig(); } }
    else { while (px !== ox) { px += Math.sign(ox - px); dig(); } while (py !== oy) { py += Math.sign(oy - py); dig(); } }
    put(ax, ay, T.CELLAR_ARCH);
    arches.push({ x: ax, y: ay });
    all.push({ x, y, w, h, cx, cy, lone: true });
    n--;
  }
  // Start and stairs as far apart as the arches allow: walk from any cellar to
  // the one farthest from it, and start there (generateLevel then puts the
  // stairs down at the floor farthest from the start, in the opposite corner).
  const farthestRoom = (from) => {
    const d = ctx.distanceMap(lv, from.cx, from.cy);
    let best = from, bd = -1;
    for (const r of all) { const v = d[r.cy * lv.w + r.cx]; if (v > bd) { bd = v; best = r; } }
    return best;
  };
  const a = farthestRoom(farthestRoom(all[0]));
  // The start cellar comes first; the great vault is left off the list unless
  // you start in it, so no special room is carved over the one open hall.
  lv.rooms = [a, ...all.filter((r) => r !== a && !r.vault)];
  lv.start = { x: a.cx, y: a.cy };

  // Moss in some cellars; deeper is darker, as everywhere.
  const litChance = Math.max(0.12, 0.7 - depth * 0.04) + (theme?.lit || 0);
  for (const r of all) {
    if (!rng.chance(litChance)) continue;
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) lv.lit[y * lv.w + x] = 1;
  }

  // Casks against the walls, never in front of an arch, never cutting anything off.
  const nearArch = (x, y) => arches.some((q) => Math.abs(q.x - x) <= 1 && Math.abs(q.y - y) <= 1);
  for (const r of all) {
    const spots = [];
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      // In the great vault, only along the long walls, so the hall stays open.
      if (r.vault && x !== r.x && x !== r.x + r.w - 1) continue;
      const edge = x === r.x || x === r.x + r.w - 1 || y === r.y || y === r.y + r.h - 1;
      if (edge && !nearArch(x, y) && !(x === r.cx && y === r.cy)) spots.push([x, y]);
    }
    let n = rng.int(CELLARS.casks[0], CELLARS.casks[1]) + (r.vault ? 2 : 0);
    for (const [x, y] of rng.shuffle(spots)) {
      if (n <= 0) break;
      put(x, y, T.CASK);
      if (ctx.connected(lv)) n--; else put(x, y, T.FLOOR);
    }
  }

  // Fallen brick and puddles.
  for (const r of all) {
    if (r.vault) continue;
    const free = () => { const x = rng.int(r.x, r.x + r.w - 1), y = rng.int(r.y, r.y + r.h - 1); return at(x, y) === T.FLOOR && !(x === r.cx && y === r.cy) ? [x, y] : null; };
    if (rng.chance(Math.min(0.95, CELLARS.rubble * (theme?.rubble ?? 1)))) {
      for (let k = rng.int(1, 3); k > 0; k--) { const c = free(); if (c) put(c[0], c[1], T.RUBBLE); }
    }
    if (rng.chance(Math.min(0.9, CELLARS.puddle * (theme?.puddles ?? 1)))) {
      for (let k = rng.int(2, 5); k > 0; k--) { const c = free(); if (c) put(c[0], c[1], T.WATER); }
    }
  }
  return lv;
}

// Are the open cells of the grid all joined up through their neighbours?
function gridConnected(cells, rows, cols) {
  const open = cells.filter((k) => k.open);
  if (!open.length) return false;
  const seen = new Set([open[0]]), q = [open[0]];
  while (q.length) {
    const k = q.pop();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = k.r + dr, c = k.c + dc;
      if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
      const n = cells[r * cols + c];
      if (n.open && !seen.has(n)) { seen.add(n); q.push(n); }
    }
  }
  return seen.size === open.length;
}
