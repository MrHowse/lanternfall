// Field of view by recursive shadowcasting. Calls visit(x, y) for each tile in
// sight within `radius` of (ox, oy). `opaque(x, y)` says what blocks sight.
const OCTANTS = [
  [1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [-1, 0, 0, 1],
  [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, -1, 0], [1, 0, 0, -1],
];

export function computeFov(ox, oy, radius, opaque, visit) {
  visit(ox, oy);
  for (const [xx, xy, yx, yy] of OCTANTS) cast(1, 1.0, 0.0, xx, xy, yx, yy);

  function cast(row, start, end, xx, xy, yx, yy) {
    if (start < end) return;
    const r2 = radius * radius;
    let newStart = 0;
    for (let j = row; j <= radius; j++) {
      let dx = -j - 1;
      const dy = -j;
      let blocked = false;
      while (dx <= 0) {
        dx++;
        const X = ox + dx * xx + dy * xy;
        const Y = oy + dx * yx + dy * yy;
        const lSlope = (dx - 0.5) / (dy + 0.5);
        const rSlope = (dx + 0.5) / (dy - 0.5);
        if (start < rSlope) continue;
        if (end > lSlope) break;
        if (dx * dx + dy * dy <= r2) visit(X, Y);
        if (blocked) {
          if (opaque(X, Y)) { newStart = rSlope; continue; }
          blocked = false;
          start = newStart;
        } else if (opaque(X, Y) && j < radius) {
          blocked = true;
          cast(j + 1, start, lSlope, xx, xy, yx, yy);
          newStart = rSlope;
        }
      }
      if (blocked) break;
    }
  }
}

// Straight line from a to b (Bresenham), excluding the start point.
export function line(ax, ay, bx, by) {
  const pts = [];
  let dx = Math.abs(bx - ax), dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx + dy, x = ax, y = ay;
  while (!(x === bx && y === by)) {
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    pts.push([x, y]);
    if (pts.length > 200) break;
  }
  return pts;
}

export const dist = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const edist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
