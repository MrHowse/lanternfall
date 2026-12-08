// The Glass Nave generator (depths 11-12): a cathedral built to the Dawnstone,
// and built in mirror image, as cathedrals are. A long nave runs the length of
// the map between rows of pillars, with an aisle on each side behind a wall of
// old coloured glass (you can see through it, not walk through it; the gaps in
// it come every few paces). Chapels open off the aisles, a transept may cross
// the middle, and at the far end an apse curves round the way down. Shafts of
// pale light fall down the middle of the nave.
//
// How it is made, which MODDING.md walks through as its worked example: build
// the left half, copy it across mirrored, then add the few things that only
// happen once (the apse, the altar, the start). Registered as
// reg.generators.nave by src/packs/waterglass.js.
import { T } from '../tiles.js';

export const NAVE = {
  height: [7, 9], // the nave's width (it runs east-west, so this is rows); odd
  aisle: 3, // each side aisle
  end: 9, // solid rock left at each end of the nave (the apse needs room)
  pillarEvery: [3, 4],
  glassGap: [6, 10], // tiles between gaps in the glass
  chapels: [2, 3], // per half (so 4-6 in all)
  chapelW: [4, 7], chapelH: [3, 5],
  transept: 0.6, // chance of a crossing through the middle
  screen: 0.75, // chance of a choir screen across the nave (one each side)
  altar: 0.5, // chance one chapel still has its altar
  shaftEvery: 8, shaftR: 2, // dawn shafts down the nave
  tries: 20,
};

export function nave(rng, depth, ctx) {
  for (let tries = 0; tries < NAVE.tries; tries++) {
    const lv = attempt(rng, depth, ctx);
    if (lv) return lv;
  }
  return null;
}

// Mirror x across the middle of a level w wide.
export const mirrorX = (lv, x) => lv.w - 1 - x;

function attempt(rng, depth, ctx) {
  const N = NAVE;
  const lv = ctx.blank(depth, 'nave');
  lv.theme = ctx.theme ? ctx.theme.id : null;
  const W = lv.w, H = lv.h, half = W >> 1; // the left half is x < half
  const put = (x, y, t) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) lv.tiles[y * W + x] = t; };
  const get = (x, y) => lv.tiles[y * W + x];
  const lit = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) lv.lit[y * W + x] = 1; };

  // ---- the left half ----
  const hgt = rng.pick([N.height[0], N.height[1]]), h = hgt >> 1;
  const C = (H >> 1) - 1 + rng.int(0, 1); // the nave's middle row
  const n0 = C - h, n1 = C + h; // nave rows
  const gTop = n0 - 1, gBot = n1 + 1; // glass rows
  const aTop = [gTop - N.aisle, gTop - 1], aBot = [gBot + 1, gBot + N.aisle]; // aisle rows
  const wTop = aTop[0] - 1, wBot = aBot[1] + 1; // outer walls
  if (wTop < 5 || wBot > H - 6) return null;
  const x0 = N.end; // the nave's west end
  for (let y = n0; y <= n1; y++) for (let x = x0; x < half; x++) put(x, y, T.FLOOR);
  for (let x = x0 + 1; x < half; x++) { put(x, gTop, T.GLASS); put(x, gBot, T.GLASS); }
  for (const [a, b] of [aTop, aBot]) for (let y = a; y <= b; y++) for (let x = x0 + 1; x < half; x++) put(x, y, T.FLOOR);
  // Gaps in the glass, and a door through it at the very end of each aisle.
  const gaps = [];
  for (let x = x0 + 1 + rng.int(2, 5); x < half; x += rng.int(N.glassGap[0], N.glassGap[1])) gaps.push(x);
  for (const x of gaps) { put(x, gTop, T.FLOOR); put(x, gBot, T.FLOOR); }
  // Pillars down both sides of the nave, one in from the glass.
  const every = rng.int(N.pillarEvery[0], N.pillarEvery[1]);
  for (let x = x0 + 2; x < half - 1; x += every) { put(x, n0 + 1, T.PILLAR); put(x, n1 - 1, T.PILLAR); }
  // A choir screen across the nave: stone, with a door in the middle and a
  // squeeze past each end. It breaks the long view down the nave.
  if (rng.chance(N.screen)) {
    const sx = rng.int(x0 + 12, half - 8);
    for (let y = n0 + 1; y <= n1 - 1; y++) put(sx, y, T.WALL);
    put(sx, C, T.DOOR);
  }
  // The transept: a crossing straight through the middle, into two arms.
  const transept = rng.chance(N.transept);
  const tw = rng.int(2, 3); // half-width, so the crossing is 4-6 wide across both halves
  const arms = [];
  if (transept) {
    const tx = half - tw;
    for (let x = tx; x < half; x++) {
      for (let y = 2; y <= H - 3; y++) {
        const t = get(x, y);
        if (y >= n0 && y <= n1) continue;
        if (t === T.WALL || t === T.GLASS || t === T.FLOOR) put(x, y, T.FLOOR);
      }
    }
    // Shape the arms: a short wall across each, with a door, makes them rooms.
    arms.push({ x: tx, y: 2, w: (half - tx) * 2, h: wTop - 2, arm: true }, { x: tx, y: wBot + 1, w: (half - tx) * 2, h: H - 3 - wBot, arm: true });
  }
  // Chapels off the outer walls of the aisles, above and below.
  const chapels = [];
  const limit = transept ? half - tw - 2 : half - 2;
  for (let k = rng.int(N.chapels[0], N.chapels[1]), t = 0; k > 0 && t < 60; t++) {
    const top = chapels.filter((c) => c.top).length <= chapels.filter((c) => !c.top).length ? rng.chance(0.7) : rng.chance(0.3);
    const w = rng.int(N.chapelW[0], N.chapelW[1]), ch = rng.int(N.chapelH[0], N.chapelH[1]);
    const x = rng.int(x0 + 2, limit - w);
    if (x < x0 + 2) continue;
    const y = top ? wTop - ch : wBot + 1;
    if (y < 2 || y + ch > H - 2) continue;
    if (chapels.some((c) => c.top === top && x <= c.x + c.w + 1 && x + w + 1 >= c.x)) continue;
    chapels.push({ x, y, w, h: ch, top });
    k--;
  }
  if (chapels.length < N.chapels[0]) return null;
  for (const c of chapels) {
    for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) put(x, y, T.FLOOR);
    const dx = c.x + rng.int(1, c.w - 2);
    put(dx, c.top ? wTop : wBot, rng.chance(0.5) ? T.OPEN : T.DOOR);
  }
  // A side door from each aisle's west end into the nave's west porch.
  // (The nave's west end is where you come in.)

  // ---- mirror it ----
  for (let y = 0; y < H; y++) for (let x = 0; x < half; x++) lv.tiles[y * W + mirrorX(lv, x)] = lv.tiles[y * W + x];
  const mirrorRoom = (r) => ({ ...r, x: W - r.x - r.w, mirror: true });
  const allChapels = [...chapels, ...chapels.map(mirrorRoom)];

  // ---- things that happen once ----
  // Dawn shafts of pale light down the middle of the nave (mirrored too).
  for (let x = x0 + 4; x < half; x += N.shaftEvery) {
    for (const sx of [x, mirrorX(lv, x)]) {
      for (let y = C - N.shaftR; y <= C + N.shaftR; y++) for (let xx = sx - N.shaftR; xx <= sx + N.shaftR; xx++) {
        if ((xx - sx) ** 2 + (y - C) ** 2 <= N.shaftR * N.shaftR + 1) lit(xx, y);
      }
    }
  }
  // The apse: a half-round of floor beyond the nave's east end. (Built east,
  // then the whole level is flipped half the time so it can face either way.)
  // It is as wide as the nave where they meet and rounds off beyond, with a
  // pillar either side of the step up into it.
  const ex = W - 1 - x0, R = h + 3;
  const apse = [];
  for (let y = C - h; y <= C + h; y++) for (let x = ex + 1; x <= ex + R; x++) {
    if ((x - ex) ** 2 + ((y - C) * R / (h + 0.5)) ** 2 <= R * R + 1 && x < W - 1) { put(x, y, T.FLOOR); apse.push([x, y]); }
  }
  if (apse.some(([x]) => x >= W - 2)) return null;
  put(ex, n0, T.PILLAR); put(ex, n1, T.PILLAR);
  // Light in the apse: the brightest place in the Nave.
  for (const [x, y] of apse) lit(x, y);
  // An altar in one chapel, half the time.
  if (rng.chance(N.altar)) {
    const c = rng.pick(allChapels);
    put(c.x + (c.w >> 1), c.y + (c.h >> 1), T.ALTAR);
    c.altar = true;
  }
  // Candles in a few chapels.
  for (const c of allChapels) if (rng.chance(0.3)) for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) lit(x, y);
  // Fallen glass and plaster in the aisles (walkable, so the halves still match underfoot).
  for (let k = rng.int(3, 8); k > 0; k--) {
    const [a, b] = rng.chance(0.5) ? aTop : aBot;
    const x = rng.int(x0 + 1, W - x0 - 2), y = rng.int(a, b);
    if (get(x, y) === T.FLOOR) put(x, y, T.RUBBLE);
  }

  // Rooms: the nave first (you arrive at its west end), then chapels and the
  // transept arms. The apse and the aisles are left off, so no special room
  // is carved over them.
  const naveRoom = { x: x0, y: n0, w: W - 2 * x0, h: hgt, cx: x0 + 1, cy: C, nave: true };
  const rooms = [naveRoom, ...allChapels.map((c) => ({ ...c, cx: c.x + (c.w >> 1), cy: c.y + (c.h >> 1) }))];
  for (const a of arms) if (a.h >= 3) rooms.push({ ...a, cx: a.x + (a.w >> 1), cy: a.y + (a.h >> 1) });
  lv.rooms = rooms;
  lv.start = { x: x0 + 1, y: C };
  lv.apse = { x: ex + (R >> 1), y: C };
  lv.mirror = { half, apseX: ex };

  // Face west half the time: flip everything left to right.
  if (rng.chance(0.5)) flip(lv);
  if (!ctx.connected(lv)) return null;
  // The way down goes at the floor farthest from the start: make sure that is the apse.
  const d = ctx.distanceMap(lv, lv.start.x, lv.start.y);
  let best = -1, at = -1;
  for (let i = 0; i < d.length; i++) if (d[i] > best && lv.tiles[i] === T.FLOOR) { best = d[i]; at = i; }
  if (at < 0 || Math.abs((at % lv.w) - lv.apse.x) > R || Math.abs(((at / lv.w) | 0) - C) > R) return null;
  return lv;
}

// Flip a level left to right, rooms and marks included.
function flip(lv) {
  const W = lv.w;
  for (const k of ['tiles', 'lit']) {
    const a = lv[k];
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < W >> 1; x++) {
      const i = y * W + x, j = y * W + (W - 1 - x);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
  }
  const fx = (x) => W - 1 - x;
  for (const r of lv.rooms) { r.x = W - r.x - r.w; r.cx = fx(r.cx); }
  lv.start.x = fx(lv.start.x);
  lv.apse.x = fx(lv.apse.x);
  lv.mirror.apseX = fx(lv.mirror.apseX);
  lv.mirror.flipped = true;
}

// The way down belongs in the apse. generateLevel puts the stairs at the floor
// farthest from the start, which the generator makes sure is the apse; but a
// special room dug in later can, now and then, run a passage off the apse that
// ends farther away. This moves the stairs back into the apse (called on the
// first arrival, from src/waterways.js). Returns true if it moved them.
export function seatApseStairs(lv, distanceMap) {
  if (!lv?.apse || !lv.stairs) return false;
  const inApse = (x, y) => Math.abs(x - lv.apse.x) <= NAVE.height[1] && Math.abs(y - lv.apse.y) <= NAVE.height[1] >> 1;
  if (inApse(lv.stairs.x, lv.stairs.y)) return false;
  const d = distanceMap(lv, lv.start.x, lv.start.y);
  let best = -1, at = -1;
  for (let i = 0; i < d.length; i++) {
    const x = i % lv.w, y = (i / lv.w) | 0;
    if (d[i] > best && lv.tiles[i] === T.FLOOR && inApse(x, y)) { best = d[i]; at = i; }
  }
  if (at < 0) return false;
  lv.tiles[lv.stairs.y * lv.w + lv.stairs.x] = T.FLOOR;
  lv.stairs = { x: at % lv.w, y: (at / lv.w) | 0 };
  lv.tiles[at] = T.STAIRS;
  return true;
}
