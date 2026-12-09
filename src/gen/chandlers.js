// The Chandlers' Ward generator (depths 3-5): a packed quarter of tallow works.
// Crooked streets three tiles wide cross the map; a few stretches have fallen
// in, so some streets end at a T and their blocks run together. Between the
// streets every block is packed with building shells that share their walls,
// each with a door (or a gap where the wall came down) onto a street, or a
// door through to a neighbour that has one. Where two streets cross there is a
// dry fountain in an open square, and somewhere a walled market yard with
// gates where the streets come in: room enough for the Tallow Exchange (a
// landmark, src/data/landmarks.js) if it turns up on this level.
//
// The square and the yard are marked `keep: true` on lv.rooms, so special
// rooms never carve over them (src/mapgen.js, addSpecials). Registered as
// reg.generators.chandlers by src/packs/districts.js; called by generateLevel
// with ctx (see MODDING.md).
import { T, TILE } from '../tiles.js';

export const WARD = {
  vStreets: [3, 4], // streets running north-south (the map is wide)
  hStreets: [2, 2], // streets running east-west
  street: 3, // street width
  jogs: [1, 3], // places a street steps one tile sideways
  jogMax: 2, // how far a street may wander from its line
  fallen: [1, 3], // stretches of street that have fallen in (their blocks run together)
  plaza: { w: [13, 15], h: [9, 9] }, // the square round the dry fountain (odd sizes)
  yard: { w: 17, h: 11 }, // the market yard's open floor (the Tallow Exchange is 15x9)
  split: { w: 8, h: 6 }, // a building wider or taller inside than this is split in two
  minSide: 2, // the narrowest building inside
  innerDoors: 0.2, // chance each extra pair of neighbouring buildings gets a door between them
  breach: 0.15, // chance a building's street wall has come down in one place (rubble)
  secondDoor: 0.25, // chance a big building has a second street door
  openDoor: 0.35, // chance a doorway has no door left in it
  rubble: 0.2, // chance a building has fallen plaster (themes multiply it)
  streetRubble: [2, 6], // rubble piles in the streets
  tries: 20,
};

export function chandlers(rng, depth, ctx) {
  // Now and then the old caves under the ward instead (the district's cavesChance).
  if (rng.chance(ctx.district?.cavesChance ?? 0)) return ctx.cavesLevel(rng, depth);
  for (let t = 0; t < WARD.tries; t++) {
    const lv = attempt(rng, depth, ctx);
    if (lv) return lv;
  }
  return null;
}

// Cell kinds while laying out (a scratch array, not tiles).
const ROCK = 0, STREET = 1, SQUARE = 2, YARD = 3, YARD_WALL = 4;

function attempt(rng, depth, ctx) {
  const W = WARD;
  const lv = ctx.blank(depth, 'ward');
  const theme = ctx.theme || null;
  lv.theme = theme ? theme.id : null;
  const w = lv.w, h = lv.h, n = w * h;
  const I = (x, y) => y * w + x;
  const inArea = (x, y) => x >= 1 && y >= 1 && x <= w - 2 && y <= h - 2;
  const kind = new Uint8Array(n);

  // ---- the streets: a left (or top) edge per row (column), with jogs ----
  const line = (len, base) => {
    const off = new Array(len).fill(0);
    for (let k = rng.int(W.jogs[0], W.jogs[1]); k > 0; k--) {
      const at = rng.int(4, len - 5), d = rng.chance(0.5) ? 1 : -1;
      for (let i = at; i < len; i++) off[i] = Math.max(-W.jogMax, Math.min(W.jogMax, off[i] + d));
    }
    return off.map((o) => base + o);
  };
  const nv = rng.int(W.vStreets[0], W.vStreets[1]), nh = rng.int(W.hStreets[0], W.hStreets[1]);
  const vs = [], hs = [];
  for (let i = 0; i < nv; i++) vs.push(line(h, Math.round((w * (i + 1)) / (nv + 1)) - 1 + rng.int(-2, 2)));
  for (let j = 0; j < nh; j++) hs.push(line(w, Math.round((h * (j + 1)) / (nh + 1)) - 1 + rng.int(-1, 1)));
  const onV = (i, x, y) => x >= vs[i][y] && x < vs[i][y] + W.street;
  const onH = (j, x, y) => y >= hs[j][x] && y < hs[j][x] + W.street;
  // Which stretch of a street a cell is on: the number of crossing streets before it.
  const bandV = (x, y) => hs.filter((row) => row[x] + W.street <= y).length; // along a north-south street
  const bandH = (x, y) => vs.filter((col) => col[y] + W.street <= x).length; // along an east-west street
  const fallen = new Set();
  const paint = () => {
    kind.fill(ROCK);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      let on = false;
      for (let j = 0; j < nh && !on; j++) if (onH(j, x, y)) on = !fallen.has(`h${j}:${bandH(x, y)}`) || vs.some((_, i) => onV(i, x, y) && !fallen.has(`v${i}:${bandV(x, y)}`));
      for (let i = 0; i < nv && !on; i++) if (onV(i, x, y)) on = !fallen.has(`v${i}:${bandV(x, y)}`) || hs.some((_, j) => onH(j, x, y) && !fallen.has(`h${j}:${bandH(x, y)}`));
      if (on) kind[I(x, y)] = STREET;
    }
  };
  // The yard (placed below) and the gates in its wall.
  let yard = null;
  const gateSet = new Set();
  const open = (i) => kind[i] === STREET || kind[i] === SQUARE || kind[i] === YARD || gateSet.has(i);
  // Are all the street cells (and the square and the yard) joined up?
  const joined = () => {
    let first = -1, total = 0;
    for (let i = 0; i < n; i++) if (open(i)) { total++; if (first < 0) first = i; }
    if (first < 0) return false;
    const seen = new Uint8Array(n), q = [first];
    seen[first] = 1;
    let got = 0;
    while (q.length) {
      const i = q.pop(); got++;
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = I(x + dx, y + dy);
        if (!inArea(x + dx, y + dy) || seen[j] || !open(j)) continue;
        seen[j] = 1; q.push(j);
      }
    }
    return got === total;
  };
  // Is every street cell inside an open 3x3 (so no street is narrower than three)?
  const wide = () => {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (kind[I(x, y)] !== STREET) continue;
      let ok = false;
      for (let oy = -2; oy <= 0 && !ok; oy++) for (let ox = -2; ox <= 0 && !ok; ox++) {
        let all = true;
        for (let dy = 0; dy < 3 && all; dy++) for (let dx = 0; dx < 3 && all; dx++) {
          const X = x + ox + dx, Y = y + oy + dy;
          all = inArea(X, Y) && open(I(X, Y));
        }
        ok = all;
      }
      if (!ok) return false;
    }
    return true;
  };

  // ---- the square: an open place where two streets cross, round a dry fountain ----
  const pw = rng.int(W.plaza.w[0], W.plaza.w[1]) | 1, ph = rng.int(W.plaza.h[0], W.plaza.h[1]) | 1;
  const crossings = [];
  for (let i = 0; i < nv; i++) for (let j = 0; j < nh; j++) {
    // Where the two cross (each wanders a little, so settle it in two steps).
    const cy0 = hs[j][Math.min(w - 1, vs[i][0] + 1)] + 1;
    const cx = vs[i][cy0] + 1, cy = hs[j][cx] + 1;
    const x0 = cx - (pw >> 1), y0 = cy - (ph >> 1);
    if (x0 >= 2 && y0 >= 2 && x0 + pw <= w - 2 && y0 + ph <= h - 2) crossings.push({ i, j, cx, cy, x0, y0 });
  }
  if (!crossings.length) return null;
  const sq = rng.pick(crossings);
  const square = { x: sq.x0, y: sq.y0, w: pw, h: ph, cx: sq.cx, cy: sq.cy, keep: true, square: true };
  const inSquare = (x, y) => x >= square.x && y >= square.y && x < square.x + square.w && y < square.y + square.h;
  const inYard = (x, y, m = 0) => !!yard && x >= yard.x - m && y >= yard.y - m && x < yard.x + yard.w + m && y < yard.y + yard.h + m;
  const lay = () => {
    paint();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (inSquare(x, y)) kind[I(x, y)] = SQUARE;
      else if (inYard(x, y)) kind[I(x, y)] = YARD;
      else if (inYard(x, y, 1)) kind[I(x, y)] = YARD_WALL;
    }
  };

  // Streets, with a few stretches fallen in: never next to the square, never
  // cutting the ward in two, never leaving a stub narrower than three.
  lay();
  if (!joined() || !wide()) return null;
  const stretches = [];
  for (let i = 0; i < nv; i++) for (let b = 0; b <= nh; b++) stretches.push(`v${i}:${b}`);
  for (let j = 0; j < nh; j++) for (let b = 0; b <= nv; b++) stretches.push(`h${j}:${b}`);
  let drop = rng.int(W.fallen[0], W.fallen[1]);
  for (const s of rng.shuffle(stretches)) {
    if (drop <= 0) break;
    const [st, b] = s.slice(1).split(':').map(Number);
    if (s[0] === 'v' && st === sq.i && (b === sq.j || b === sq.j + 1)) continue;
    if (s[0] === 'h' && st === sq.j && (b === sq.i || b === sq.i + 1)) continue;
    fallen.add(s);
    lay();
    if (joined() && wide()) drop--; else fallen.delete(s);
  }

  // ---- the market yard: a walled rectangle with gates where streets meet it ----
  // Its wall may take a bite out of a street, but never leave one narrower than
  // three, and every gate is a street wide: where a street meets the wall over
  // three cells or more, three of them open (a shorter meeting stays wall).
  const yw = W.yard.w + 2, yh = W.yard.h + 2; // with its wall
  const spots = [];
  for (let y0 = 1; y0 + yh <= h - 1; y0++) for (let x0 = 1; x0 + yw <= w - 1; x0++) {
    // Clear of the square by a street's width, so the two never run together.
    if (x0 <= square.x + square.w + W.street && x0 + yw >= square.x - W.street && y0 <= square.y + square.h + W.street && y0 + yh >= square.y - W.street) continue;
    spots.push([x0, y0]);
  }
  const gateOut = (x, y) => {
    const L = x === yard.x - 1, R = x === yard.x + yard.w, U = y === yard.y - 1, D = y === yard.y + yard.h;
    if ((L || R) && (U || D)) return false;
    const [ox, oy] = L ? [x - 1, y] : R ? [x + 1, y] : U ? [x, y - 1] : [x, y + 1];
    return inArea(ox, oy) && (kind[I(ox, oy)] === STREET || kind[I(ox, oy)] === SQUARE);
  };
  const side = (cells) => {
    for (let a = 0; a < cells.length;) {
      if (!gateOut(...cells[a])) { a++; continue; }
      let b = a;
      while (b + 1 < cells.length && gateOut(...cells[b + 1])) b++;
      const len = b - a + 1;
      if (len >= W.street) { const from = a + rng.int(0, len - W.street); for (let k = from; k < from + W.street; k++) gateSet.add(I(...cells[k])); }
      a = b + 1;
    }
  };
  let placed = false;
  for (const [yx0, yy0] of rng.shuffle(spots).slice(0, 80)) {
    yard = { x: yx0 + 1, y: yy0 + 1, w: W.yard.w, h: W.yard.h, keep: true, yard: true };
    yard.cx = yard.x + (yard.w >> 1); yard.cy = yard.y + (yard.h >> 1);
    gateSet.clear();
    lay();
    side(Array.from({ length: yard.w }, (_, k) => [yard.x + k, yard.y - 1]));
    side(Array.from({ length: yard.w }, (_, k) => [yard.x + k, yard.y + yard.h]));
    side(Array.from({ length: yard.h }, (_, k) => [yard.x - 1, yard.y + k]));
    side(Array.from({ length: yard.h }, (_, k) => [yard.x + yard.w, yard.y + k]));
    if (gateSet.size && joined() && wide()) { placed = true; break; }
  }
  if (!placed) return null;
  const gates = [...gateSet].map((i) => [i % w, (i / w) | 0]);

  // ---- the buildings: each block cut into shells that share their walls ----
  const outdoor = (x, y) => inArea(x, y) && (kind[I(x, y)] === STREET || kind[I(x, y)] === SQUARE || kind[I(x, y)] === YARD);
  const block = (x, y) => inArea(x, y) && kind[I(x, y)] === ROCK;
  const inner = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!block(x + dx, y + dy)) return false; return true; };
  const comp = new Int32Array(n).fill(-1);
  const blocks = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (!block(x, y) || comp[I(x, y)] >= 0) continue;
    const id = blocks.length, b = { x0: x, y0: y, x1: x, y1: y };
    const q = [[x, y]];
    comp[I(x, y)] = id;
    while (q.length) {
      const [cx, cy] = q.pop();
      b.x0 = Math.min(b.x0, cx); b.y0 = Math.min(b.y0, cy); b.x1 = Math.max(b.x1, cx); b.y1 = Math.max(b.y1, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (block(nx, ny) && comp[I(nx, ny)] < 0) { comp[I(nx, ny)] = id; q.push([nx, ny]); }
      }
    }
    blocks.push(b);
  }
  const shells = [];
  const leaf = (x0, y0, x1, y1, id) => {
    // The inside of the leaf, trimmed until every cell is inside the block's walls.
    let ax = x0 + 1, ay = y0 + 1, bx = x1 - 1, by = y1 - 1;
    const bad = (x, y) => comp[I(x, y)] !== id || !inner(x, y);
    for (let guard = 0; guard < 40; guard++) {
      if (bx - ax + 1 < W.minSide || by - ay + 1 < W.minSide) return;
      const count = (xa, ya, xb, yb) => { let c = 0; for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (bad(x, y)) c++; return c; };
      if (!count(ax, ay, bx, by)) break;
      const sides = [['l', count(ax, ay, ax, by)], ['r', count(bx, ay, bx, by)], ['t', count(ax, ay, bx, ay)], ['b', count(ax, by, bx, by)]].sort((p, q) => q[1] - p[1]);
      const s = sides[0][1] ? sides[0][0] : 'l';
      if (s === 'l') ax++; else if (s === 'r') bx--; else if (s === 't') ay++; else by--;
    }
    if (bx - ax + 1 < W.minSide || by - ay + 1 < W.minSide || (bx - ax + 1) * (by - ay + 1) < 6) return;
    shells.push({ x: ax, y: ay, w: bx - ax + 1, h: by - ay + 1 });
  };
  const cut = (x0, y0, x1, y1, id) => {
    const iw = x1 - x0 - 1, ih = y1 - y0 - 1;
    const wide = iw > W.split.w, tall = ih > W.split.h;
    if (wide && (!tall || iw / W.split.w >= ih / W.split.h)) {
      const s = rng.int(x0 + 1 + 3, x1 - 1 - 3);
      cut(x0, y0, s, y1, id); cut(s, y0, x1, y1, id);
    } else if (tall) {
      const s = rng.int(y0 + 1 + 2, y1 - 1 - 2);
      cut(x0, y0, x1, s, id); cut(x0, s, x1, y1, id);
    } else leaf(x0, y0, x1, y1, id);
  };
  // The bounding box of a block, one wider all round: its edge cells are walls.
  blocks.forEach((b, id) => { if (b.x1 - b.x0 >= 3 && b.y1 - b.y0 >= 3) cut(b.x0, b.y0, b.x1, b.y1, id); });
  if (shells.length < 12) return null;

  // ---- lay the tiles ----
  const put = (x, y, t) => { lv.tiles[I(x, y)] = t; };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (outdoor(x, y)) put(x, y, T.FLOOR);
  for (const [x, y] of gates) put(x, y, T.FLOOR);
  for (const s of shells) for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) put(x, y, T.FLOOR);
  // The dry fountain: a 3x3 basin in the middle of the square.
  for (let y = sq.cy - 1; y <= sq.cy + 1; y++) for (let x = sq.cx - 1; x <= sq.cx + 1; x++) put(x, y, T.FOUNTAIN);

  // ---- doors ----
  const shellAt = new Int32Array(n).fill(-1);
  shells.forEach((s, k) => { for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) shellAt[I(x, y)] = k; });
  const isWall = (x, y) => inArea(x, y) && lv.tiles[I(x, y)] === T.WALL && shellAt[I(x, y)] < 0;
  // Ways out of a shell: [door cells], ending on a street (out) or in another shell (to).
  const ways = shells.map((s, k) => {
    const out = [], to = [];
    const edge = [];
    for (let x = s.x; x < s.x + s.w; x++) edge.push([x, s.y, 0, -1], [x, s.y + s.h - 1, 0, 1]);
    for (let y = s.y; y < s.y + s.h; y++) edge.push([s.x, y, -1, 0], [s.x + s.w - 1, y, 1, 0]);
    for (const [ex, ey, dx, dy] of edge) {
      const cells = [];
      let x = ex + dx, y = ey + dy;
      for (let d = 0; d < 2 && isWall(x, y); d++) {
        // A doorway is set in a wall: rock on both sides of it.
        if (!(dx ? isWall(x, y - 1) && isWall(x, y + 1) : isWall(x - 1, y) && isWall(x + 1, y))) break;
        cells.push([x, y]); x += dx; y += dy;
      }
      if (!cells.length || cells.length > 2 || !inArea(x, y)) continue;
      if (lv.tiles[I(x, y)] === T.FLOOR && shellAt[I(x, y)] < 0 && outdoor(x, y)) out.push(cells);
      else if (cells.length === 1 && shellAt[I(x, y)] >= 0 && shellAt[I(x, y)] !== k) to.push({ cells, k: shellAt[I(x, y)] });
    }
    return { out, to };
  });
  const doorway = (cells, breach = false) => {
    cells.forEach(([x, y], i) => put(x, y, i === 0 ? (breach ? T.RUBBLE : rng.chance(W.openDoor) ? T.OPEN : T.DOOR) : breach ? T.RUBBLE : T.FLOOR));
  };
  const reached = new Array(shells.length).fill(false);
  shells.forEach((s, k) => {
    const { out } = ways[k];
    if (!out.length) return;
    const pick = rng.shuffle(out.slice());
    doorway(pick[0]);
    reached[k] = true;
    if (pick.length > 4 && s.w * s.h >= 20 && rng.chance(W.secondDoor)) doorway(pick[pick.length - 1]);
    else if (pick.length > 2 && rng.chance(W.breach)) doorway(pick[pick.length - 1], true);
  });
  // Shells with no street wall go through a neighbour that has a way out.
  for (let changed = true; changed;) {
    changed = false;
    shells.forEach((s, k) => {
      if (reached[k]) return;
      const via = rng.shuffle(ways[k].to.filter((t) => reached[t.k]));
      if (!via.length) return;
      doorway(via[0].cells);
      reached[k] = changed = true;
    });
  }
  // A few more doors between neighbours, for ways round.
  shells.forEach((s, k) => {
    for (const t of ways[k].to) if (t.k > k && reached[k] && reached[t.k] && rng.chance(W.innerDoors)) { doorway(t.cells); break; }
  });
  // Shells nobody can get into stay solid.
  shells.forEach((s, k) => {
    if (reached[k]) return;
    for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) put(x, y, T.WALL);
  });
  const rooms = shells.filter((_, k) => reached[k]).map((s) => ({ ...s, cx: s.x + (s.w >> 1), cy: s.y + (s.h >> 1) }));
  if (rooms.length < 10) return null;

  // ---- dressing ----
  const litChance = Math.max(0.12, 0.7 - depth * 0.04) + (theme?.lit || 0);
  for (const r of rooms) {
    if (!rng.chance(litChance)) continue;
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) lv.lit[I(x, y)] = 1;
  }
  // The square still catches a little light from somewhere above.
  for (let y = square.y; y < square.y + square.h; y++) for (let x = square.x; x < square.x + square.w; x++) if (rng.chance(0.85)) lv.lit[I(x, y)] = 1;
  for (const r of rooms) {
    if (!rng.chance(Math.min(0.95, W.rubble * (theme?.rubble ?? 1)))) continue;
    for (let k = rng.int(1, 2); k > 0; k--) {
      const x = rng.int(r.x, r.x + r.w - 1), y = rng.int(r.y, r.y + r.h - 1);
      if (lv.tiles[I(x, y)] === T.FLOOR && !(x === r.cx && y === r.cy)) put(x, y, T.RUBBLE);
    }
  }
  // Rubble in the streets and the yard, never in a gate or a doorway's mouth.
  const nearWay = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = lv.tiles[I(x + dx, y + dy)]; if (t === T.DOOR || t === T.OPEN || gates.some(([gx, gy]) => gx === x + dx && gy === y + dy)) return true; } return false; };
  for (let k = rng.int(W.streetRubble[0], W.streetRubble[1]); k > 0; k--) {
    const x = rng.int(2, w - 3), y = rng.int(2, h - 3);
    if (lv.tiles[I(x, y)] === T.FLOOR && kind[I(x, y)] !== SQUARE && shellAt[I(x, y)] < 0 && !nearWay(x, y)) put(x, y, T.RUBBLE);
  }

  // ---- the start: the building farthest from the building farthest from any ----
  const farthestRoom = (from) => {
    const d = ctx.distanceMap(lv, from.cx, from.cy);
    let best = from, bd = -1;
    for (const r of rooms) { const v = d[I(r.cx, r.cy)]; if (v > bd) { bd = v; best = r; } }
    return best;
  };
  const a = farthestRoom(farthestRoom(rooms[0]));
  if (lv.tiles[I(a.cx, a.cy)] !== T.FLOOR) return null;
  lv.start = { x: a.cx, y: a.cy };
  // The square and the yard go on the list (city lamps and the Tallow Exchange
  // look there) but are kept: no special room is carved over them.
  lv.rooms = [a, ...rooms.filter((r) => r !== a), square, yard];
  lv.ward = { square: { x: square.x, y: square.y, w: square.w, h: square.h, fountain: { x: sq.cx, y: sq.cy } }, yard: { x: yard.x, y: yard.y, w: yard.w, h: yard.h } };
  if (!ctx.connected(lv)) return null;
  // Everything walkable is a real tile.
  for (const t of lv.tiles) if (!TILE[t]) return null;
  return lv;
}
