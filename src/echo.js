// The knock (q): rap your knuckle on the lantern's tin and listen. The echo
// runs out through open space (half as far past a closed door), and what it
// touches you learn: the walls, doors and stairs it reaches go on your map,
// umbral ground rings hollow (and stays marked), and anything standing in it
// shows for a moment as a shape of its size, nothing more. It is loud.
// An engine mixin (no DOM); numbers in src/data/umbral.js.
import { T, TILE } from './tiles.js';
import { idx, inside } from './mapgen.js';
import { KNOCK_RADIUS, KNOCK_QUIET_RADIUS, KNOCK_QUIET_NOISE, KNOCK_WAKE, ECHO_SIZES } from './data/umbral.js';
import { NOISE } from './lantern.js';

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

// What size of shape a monster's echo makes: { size, scale }.
export function echoSize(hp) {
  for (const [lim, size, scale] of ECHO_SIZES) if (hp < lim) return { size, scale };
  const last = ECHO_SIZES[ECHO_SIZES.length - 1];
  return { size: last[1], scale: last[2] };
}

export const echoMethods = {
  // How far your knock carries, and how loud it is.
  knockReach() {
    return this.trait('quietKnock') ? { r: KNOCK_QUIET_RADIUS, noise: KNOCK_QUIET_NOISE, quiet: true } : { r: KNOCK_RADIUS, noise: NOISE.knock, quiet: false };
  },
  // The echo from (sx, sy) with strength r: a Map of tile index -> steps from
  // the start, for every tile it reaches (walls included; it stops at them).
  // Each step costs 1; passing a closed door halves what is left.
  echoField(sx, sy, r) {
    const lv = this.level, n = lv.w * lv.h;
    const left = new Int16Array(n).fill(-1), steps = new Map();
    const start = idx(lv, sx, sy);
    left[start] = r; steps.set(start, 0);
    // Buckets by strength left: always carry on from the strongest.
    const buckets = Array.from({ length: r + 1 }, () => []);
    buckets[r].push(start);
    for (let b = r; b >= 0; b--) {
      for (let h = 0; h < buckets[b].length; h++) {
        const i = buckets[b][h];
        if (left[i] !== b || b === 0) continue;
        const x = i % lv.w, y = (i / lv.w) | 0, t = lv.tiles[i];
        // The echo carries on through open ground; it stops at what it hits.
        if (i !== start && !this.echoCarries(t)) continue;
        for (const [dx, dy] of N8) {
          const nx = x + dx, ny = y + dy;
          if (!inside(lv, nx, ny)) continue;
          const j = idx(lv, nx, ny), nt = lv.tiles[j];
          let s = b - 1;
          if (nt === T.DOOR) s = Math.floor(s / 2);
          if (s < 0 || s <= left[j]) continue;
          left[j] = s;
          const st = steps.get(i) + 1;
          if (!steps.has(j) || steps.get(j) > st) steps.set(j, st);
          buckets[s].push(j);
        }
      }
    }
    return steps;
  },
  // Does the echo travel on through tile t? Open ground, water, doors (closed
  // ones at half strength), chasms and umbral ground (they are hollow) do.
  echoCarries(t) {
    const d = TILE[t];
    return !!d && (d.walk || d.see || d.umbral);
  },
  // What the knock puts on your map: walls and other solid things, doors, stairs.
  echoMarks(t) {
    const d = TILE[t];
    if (!d) return false;
    return !d.walk || t === T.DOOR || t === T.OPEN || t === T.STAIRS || t === T.UPSTAIRS;
  },

  // q: knock. Costs a turn.
  knock() {
    const p = this.player, s = this.s;
    if (!this.level || s.over) return false;
    if (s.depth === 0) { this.msg('You rap on the lantern. In town, all it brings is a few curious looks.', 'dim'); return false; }
    if (p.noLantern) { this.msg('You have no lantern to knock on. Your knuckles on the wall don’t carry.', 'dim'); return false; }
    if (p.lantern) { this.msg('Your lantern is over there. Knocking on the wall doesn’t carry.', 'dim'); return false; }
    return this.act(() => {
      const lv = this.level, reach = this.knockReach();
      const field = this.echoField(p.x, p.y, reach.r);
      const cells = [];
      let hollow = 0;
      const shapes = [];
      const seenNow = new Set(this.visibleMonsters().map((m) => m.id));
      for (const [i, d] of field) {
        const x = i % lv.w, y = (i / lv.w) | 0, t = lv.tiles[i];
        cells.push([x, y, d]);
        if (TILE[t]?.umbral) { if (this.knowHollow(i)) hollow++; if (t !== T.UMBRAL_BRIDGE) lv.seen[i] = 1; }
        else if (this.echoMarks(t)) lv.seen[i] = 1;
      }
      // Whatever stands in the echo.
      for (const m of s.monsters) {
        if (m.hp <= 0 || this.mdef(m).townsfolk || !field.has(idx(lv, m.x, m.y)) || (m.x === p.x && m.y === p.y)) continue;
        if (m.asleep && this.rng.chance(KNOCK_WAKE)) m.asleep = false;
        if (seenNow.has(m.id)) continue;
        shapes.push({ x: m.x, y: m.y, ...echoSize(m.hp) });
      }
      this.echo = { depth: s.depth, until: s.turn + 1, shapes };
      this.msg(reach.quiet ? 'You tap the lantern softly. The dark answers in echoes.' : 'You rap on the lantern. The dark answers in echoes.', 'info');
      if (shapes.length) this.msg(this.echoWords(shapes), 'warn');
      if (hollow) this.msg('Something in the echo rings hollow.', 'story');
      this.fx.push({ t: 'ripple', x: p.x, y: p.y, cells, r: reach.r, quiet: reach.quiet });
      // The knock is loud. (The ripple is its picture, so the plain noise ring is dropped.)
      const k = this.fx.length;
      this.noise(p.x, p.y, reach.noise, 'knock');
      if (this.fx[k]?.t === 'noise') this.fx.splice(k, 1);
      this.emit('knock', p.x, p.y, reach.r);
      this.discover?.('knock'); // ('echo' is kept for the echoes of the dead, a later wave)
      return true;
    });
  },
  // "The echo breaks round two small shapes and something huge."
  echoWords(shapes) {
    const order = ['small', 'medium', 'large', 'huge'];
    const count = {};
    for (const q of shapes) count[q.size] = (count[q.size] || 0) + 1;
    const parts = order.filter((k) => count[k]).map((k) => (count[k] === 1 ? `something ${k}` : `${WORDS[count[k]] || 'many'} ${k} shapes`));
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
    return `The echo breaks round ${list}.`;
  },
  // The silhouettes from your last knock, while they last.
  echoShapes() {
    const e = this.echo;
    return e && e.depth === this.s.depth && this.s.turn <= e.until ? e.shapes : [];
  },
};
