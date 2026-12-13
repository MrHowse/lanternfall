// Rootward (depths 13-14, roadmap group 5): what the roots do. Mixed into
// Game.prototype (bottom of game.js); no DOM here. The map is
// src/gen/rootward.js, the numbers ROOTS in src/data/roots.js, and the pack
// that wires it up src/packs/roots.js.
//
// Burning. A root wall (T.ROOTS) or hanging roots (T.HANGING_ROOTS) beside
// burning ground catches, a chance each turn (ROOTS.catchWall, catchHanging);
// fire laid straight onto one (a flask, a fire splash, a tinderstick, fire
// spreading onto hanging roots) catches it at once; and g beside a root wall
// holds your lantern's flame to it, for ROOTS.kindleOil and a turn. A root cell
// that catches turns to burnt roots (T.ROOT_ASH) with fire on it for
// ROOTS.burn turns, so the fire walks on through the rest of the mass. It all
// counts against the fire cap (FIRE.cap) like any other fire.
//
// Hollows. On your first arrival each hollow the map dug (lv.rootward.hollows)
// has its neck sealed with root and the roots' hoard put inside, but only when
// the seal leaves the rest of the level joined up; otherwise the neck gets
// hanging roots. Burn the seal to get in.
//
// Regrowth. Every root cell that burns is listed in lv.rootBurnt ([cell, the
// tile it was]). Leave the level (lv.rootLeft, set on 'leaveLevel') for at least
// ROOTS.regrow turns and, when you come back, each burnt cell that is clear
// (no surface, creature or item on it, not where you stand, not under your
// lantern if you set it down there) grows back as it was. Root walls only ever
// stood where the level could do without them, so
// regrowth never cuts you off (and it checks: if the stairs could not be
// reached, the walls stay burnt).
//
// Sight. Hanging roots block sight and light like a wall, and a creature
// standing in them is hidden from anything more than a step away, both ways
// (the inSight/noticePlayer wrappers below, as smoke does).
//
// Saved state: the tiles, lv.rootward (with each hollow's `sealed`/`open`),
// lv.rootBurnt and lv.rootLeft: plain data on the level, saved with it.
import { T, TILE } from './tiles.js';
import { idx, inside, tileAt, distanceMap } from './mapgen.js';
import { dist } from './fov.js';
import { FIRE, SURFACES, SURFACE_BY_CODE } from './data/surfaces.js';
import { ROOTS, ROOT_WORDS } from './data/roots.js';

const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
const FIRE_CODE = 2; // SURFACES.fire.code (src/data/surfaces.js)
const isRoot = (t) => t === T.ROOTS || t === T.HANGING_ROOTS;

export const rootMethods = {
  // Is this a Rootward level (one the rootward generator made)?
  rootLevel() { return !!this.level?.rootward; },

  // ---------- burning ----------
  // Set the root at (x, y) alight: it becomes burnt roots with fire on it.
  // Returns true if it caught (false: not a root, or the fire cap).
  burnRoot(x, y, turns) {
    const lv = this.level;
    if (!lv || !inside(lv, x, y)) return false;
    const i = idx(lv, x, y), was = lv.tiles[i];
    if (!isRoot(was)) return false;
    if ((lv.fireN || 0) >= FIRE.cap && lv.surf?.[i] !== FIRE_CODE) return false;
    lv.tiles[i] = T.ROOT_ASH;
    const got = this.addSurface(x, y, 'fire', turns ?? this.rng.int(ROOTS.burn[0], ROOTS.burn[1]));
    if (got !== 'fire') { lv.tiles[i] = was; return false; }
    (lv.rootBurnt ||= []).push([i, was]);
    // A root inside a lit lamp's ring hid part of it: the ring reaches there now.
    if (this.lampSheltered?.(x, y)) this.markRing?.(lv.lamp);
    lv.version = (lv.version || 0) + 1;
    this.lightDirty?.();
    (this._rootCaught ||= []).push([x, y]);
    this.rootHollowOpened(x, y);
    return true;
  },
  // A hollow's seal has burnt: say so (once) when you can see it.
  rootHollowOpened(x, y) {
    for (const h of this.level.rootward?.hollows || []) {
      if (!h.sealed || h.open || !h.neck.some(([a, b]) => a === x && b === y)) continue;
      h.open = true;
      if (this.vis?.[idx(this.level, x, y)]) this.msg(ROOT_WORDS.hollow, 'info');
    }
  },
  // The 'turn' event: roots beside burning ground catch.
  rootsTurn() {
    const lv = this.level, s = this.s;
    if (!lv?.rootward || s.over) return;
    if (lv.surf && lv.fireN) {
      const w = lv.w, h = lv.h, sf = lv.surf, catches = [];
      for (let i = 0; i < sf.length; i++) {
        if (sf[i] !== FIRE_CODE) continue;
        const x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const t = lv.tiles[yy * w + xx];
          if (!isRoot(t)) continue;
          if (this.rng.chance(t === T.ROOTS ? ROOTS.catchWall : ROOTS.catchHanging)) catches.push([xx, yy]);
        }
      }
      for (const [x, y] of catches) this.burnRoot(x, y);
    }
    this.rootFx();
  },
  // This turn's roots catching: one effect, and a line when you see it.
  rootFx() {
    const got = this._rootCaught;
    this._rootCaught = null;
    if (!got?.length) return;
    const lv = this.level, seen = got.filter(([x, y]) => this.vis?.[idx(lv, x, y)]);
    this.fx.push({ t: 'rootBurn', x: got[0][0], y: got[0][1], cells: got });
    if (seen.length) {
      // Said once for a fire, not every turn it spreads (s.rootSaid: the turn it was last said).
      const s = this.s;
      if (!this._kindling && !(s.rootSaid != null && s.turn - s.rootSaid <= 3)) this.msg(ROOT_WORDS.catch, 'warn');
      s.rootSaid = s.turn;
      this.discover?.('root-fire');
    }
  },

  // ---------- your lantern to the roots (g) ----------
  // Why holding your flame to the roots would be refused now, or null.
  kindleRootRefusal() {
    const p = this.player;
    if (p.lantern || p.noLantern) return ROOT_WORDS.kindleNoLantern;
    if (p.oil - 1 < ROOTS.kindleOil) return ROOT_WORDS.kindleOil;
    return null;
  },
  // The root wall beside (x, y) that g would set alight, or null.
  rootBeside(x, y) {
    const lv = this.level;
    if (!lv?.rootward) return null;
    for (const [dx, dy] of N8) if (tileAt(lv, x + dx, y + dy) === T.ROOTS) return [x + dx, y + dy];
    return null;
  },
  // The 'interact' filter: g beside a root wall sets it alight. True when handled
  // (a refusal is handled too: it says why, and costs no time).
  rootInteract(done, x, y) {
    if (done) return done;
    const at = this.rootBeside(x, y);
    if (!at) return false;
    return this.kindleRoot(at[0], at[1]) || true;
  },
  // Hold your lantern's flame to the root wall at (x, y). Takes a turn.
  kindleRoot(x, y) {
    const no = this.kindleRootRefusal();
    if (no) { this.msg(no, 'dim'); return false; }
    const p = this.player;
    return this.act(() => {
      this._kindling = true;
      try {
        if (!this.burnRoot(x, y)) { this.msg(ROOT_WORDS.kindleCap, 'dim'); return false; }
        p.oil = Math.max(0, p.oil - ROOTS.kindleOil);
        this.msg(ROOT_WORDS.kindle, 'info');
        this.rootFx();
      } finally { this._kindling = false; }
      this.s.rootsKindled = (this.s.rootsKindled || 0) + 1;
      return true;
    });
  },
  // The 'bump' filter: walking into a root wall says what it is (no turn).
  rootBump(x, y) {
    if (tileAt(this.level, x, y) === T.ROOTS) this.msg(ROOT_WORDS.bump, 'dim');
    return false;
  },

  // ---------- arriving and leaving ----------
  // 'levelStart': seal the hollows on the first arrival; regrow on a return.
  rootArrive(info) {
    const lv = this.level;
    if (!lv?.rootward || !(this.s.depth > 0)) return;
    if (!info?.revisit) { if (!lv.rootward.sealedAt) this.sealHollows(); return; }
    this.regrowRoots();
  },
  // 'leaveLevel': remember when you left, for regrowth.
  rootLeave() {
    const lv = this.level;
    if (lv?.rootward) lv.rootLeft = this.s.turn;
  },
  // Seal each hollow's neck with root and put the hoard inside. Returns the
  // number sealed.
  sealHollows() {
    const lv = this.level, s = this.s, p = this.player;
    lv.rootward.sealedAt = s.turn + 1; // (+1: never 0, so a run's first level counts as done)
    let sealed = 0, redraw = false;
    const done = [];
    for (const h of lv.rootward.hollows || []) {
      const inHollow = (x, y) => x >= h.x && y >= h.y && x < h.x + h.w && y < h.y + h.h;
      const cells = [];
      for (let y = h.y; y < h.y + h.h; y++) for (let x = h.x; x < h.x + h.w; x++) cells.push([x, y]);
      const intact = cells.every(([x, y]) => tileAt(lv, x, y) === T.ROOT_BED) && h.neck.every(([x, y]) => tileAt(lv, x, y) === T.ROOT_BED);
      if (!intact || inHollow(p.x, p.y) || h.neck.some(([x, y]) => x === p.x && y === p.y)) { h.sealed = false; continue; }
      for (const [x, y] of h.neck) lv.tiles[idx(lv, x, y)] = T.ROOTS;
      // Only if nothing but the hollow itself is cut off.
      const d = distanceMap(lv, p.x, p.y);
      // A hollow still reached some other way after its neck is walled (a passage
      // carved beside it later in the build) is no hollow: it is not sealed.
      let ok = !cells.some(([x, y]) => d[idx(lv, x, y)] >= 0);
      for (let i = 0; i < lv.tiles.length && ok; i++) {
        if (d[i] >= 0 || !TILE[lv.tiles[i]]?.walk) continue;
        const x = i % lv.w, y = (i / lv.w) | 0;
        if (!inHollow(x, y) && !done.some((o) => x >= o.x && y >= o.y && x < o.x + o.w && y < o.y + o.h)) ok = false;
      }
      if (!ok) {
        for (const [x, y] of h.neck) lv.tiles[idx(lv, x, y)] = T.HANGING_ROOTS;
        h.sealed = false;
      } else {
        h.sealed = true;
        sealed++;
        done.push(h);
        // Anything that wandered in when the level was stocked (an escort placed
        // round its unique, say), or stands in the neck now walled with root,
        // steps out first: to the nearest free cell on the level's side of the
        // seal. With nowhere to go (never seen) it is taken off the level
        // rather than left in the wall or shut in.
        const onNeck = (x, y) => h.neck.some(([a, b]) => a === x && b === y);
        for (const m of s.monsters) {
          if (m.hp <= 0 || !(inHollow(m.x, m.y) || onNeck(m.x, m.y))) continue;
          const spot = this.outsideSeal(h.neck[h.neck.length - 1], d, m);
          if (spot) { m.x = spot.x; m.y = spot.y; } else m.hp = 0;
        }
        s.monsters = s.monsters.filter((m) => m.hp > 0);
        const free = this.rng.shuffle(cells.slice());
        for (let k = this.rng.int(ROOTS.hollowLoot[0], ROOTS.hollowLoot[1]); k > 0 && free.length; k--) {
          const loot = this.rollLoot(s.depth + 1);
          const [x, y] = free.pop();
          if (loot) s.items.push(this.makeItem(loot.type, { x, y, ...loot.extra }));
        }
      }
      for (const [x, y] of [...cells, ...h.neck]) {
        const i = idx(lv, x, y);
        if (this.vis?.[i] || lv.seen[i]) redraw = true;
        if (h.sealed) lv.seen[i] = 0;
      }
    }
    if (sealed || redraw) { lv.version = (lv.version || 0) + 1; this.lightDirty?.(); }
    if (redraw) this.afterMove?.({ quiet: true });
    return sealed;
  },
  // The free cell nearest (ox, oy) that the player can reach (d: a distance
  // map from the player, -1 where cut off) for monster m, or null. Searched in
  // rings out to 12, the same order every time (no dice).
  outsideSeal([ox, oy], d, m) {
    const lv = this.level;
    for (let r = 1; r <= 12; r++) {
      for (let y = oy - r; y <= oy + r; y++) for (let x = ox - r; x <= ox + r; x++) {
        if (Math.max(Math.abs(x - ox), Math.abs(y - oy)) !== r || !inside(lv, x, y)) continue;
        const t = lv.tiles[idx(lv, x, y)];
        if (d[idx(lv, x, y)] < 0 || t === T.STAIRS || t === T.UPSTAIRS || t === T.SHOP || !this.isFree(x, y, m)) continue;
        return { x, y };
      }
    }
    return null;
  },
  // Burnt roots grow back, if you were away long enough. Returns the cells regrown.
  regrowRoots() {
    const lv = this.level, s = this.s, p = this.player;
    const burnt = lv.rootBurnt;
    if (!burnt?.length || lv.rootLeft == null || s.turn - lv.rootLeft < ROOTS.regrow) return [];
    const grown = [], keep = [];
    // A surface still lying there (oil, grease) keeps the roots off; fire and
    // smoke that burnt out while you were away do not (the surfaces catch up
    // on their next tick, src/surfaces.js).
    const gap = s.turn - (lv.surfTurn ?? lv.rootLeft);
    const lying = (i) => {
      const k = lv.surf?.[i] && SURFACE_BY_CODE[lv.surf[i]];
      return !!k && (!!SURFACES[k]?.lasting || lv.surfT[i] > gap);
    };
    for (const e of burnt) {
      const [i, was] = e, x = i % lv.w, y = (i / lv.w) | 0;
      // Your lantern set down there counts as a thing lying on it (p.lantern is
      // not in s.items), or the roots would grow over it out of your reach.
      const lantern = p.lantern && !p.lantern.carriedBy && p.lantern.depth === s.depth && p.lantern.x === x && p.lantern.y === y;
      const clear = lv.tiles[i] === T.ROOT_ASH && !lying(i) && !lantern && !this.monsterAt(x, y) && !this.itemsAt(x, y).length && !(p.x === x && p.y === y);
      if (clear) { if (lv.surf?.[i]) this.clearSurface(x, y); lv.tiles[i] = was; grown.push(e); } else keep.push(e);
    }
    // Never cut you off from the stairs (root walls only stood where the level
    // could do without them, so this is a guard, not a rule that bites).
    if (grown.some(([, was]) => was === T.ROOTS)) {
      const d = distanceMap(lv, p.x, p.y);
      const ends = [lv.stairs, lv.start].filter(Boolean);
      if (ends.some((e) => d[idx(lv, e.x, e.y)] < 0)) {
        for (let k = grown.length - 1; k >= 0; k--) if (grown[k][1] === T.ROOTS) { lv.tiles[grown[k][0]] = T.ROOT_ASH; keep.push(grown[k]); grown.splice(k, 1); }
      }
    }
    if (keep.length) lv.rootBurnt = keep; else delete lv.rootBurnt;
    if (!grown.length) return [];
    // A hollow whose seal grew back is shut again.
    for (const h of lv.rootward.hollows || []) {
      if (h.open && h.neck.every(([x, y]) => tileAt(lv, x, y) === T.ROOTS)) h.open = false;
    }
    lv.version = (lv.version || 0) + 1;
    this.lightDirty?.();
    const cells = grown.map(([i]) => [i % lv.w, (i / lv.w) | 0]);
    this.afterMove?.({ quiet: true });
    if (cells.some(([x, y]) => lv.seen[idx(lv, x, y)])) {
      // Said after the arrival line (enterLevel shows pendingOmen last).
      if (this.pendingOmen) this.msg(ROOT_WORDS.regrow, 'warn'); else this.pendingOmen = ROOT_WORDS.regrow;
      this.fx.push({ t: 'regrow', x: cells[0][0], y: cells[0][1], cells });
      this.discover?.('regrowth');
    }
    return cells;
  },

  // ---------- sight ----------
  // A creature standing in hanging roots is hidden from anything more than a
  // step away, and so is anything from it.
  hiddenByRoots(a, b) {
    const lv = this.level;
    if (!lv?.rootward || dist(a.x, a.y, b.x, b.y) <= 1) return false;
    return tileAt(lv, a.x, a.y) === T.HANGING_ROOTS || tileAt(lv, b.x, b.y) === T.HANGING_ROOTS;
  },
};

// Wrap a few Game methods: fire laid on a root catches it (addSurface), and
// hanging roots hide what stands in them (inSight, noticePlayer).
export function installRoots(proto) {
  if (proto._rootsInstalled) return;
  proto._rootsInstalled = true;
  const addSurface = proto.addSurface;
  if (addSurface) {
    proto.addSurface = function addSurfaceRoots(x, y, kind, turns) {
      const lv = this.level;
      if (kind === 'fire' && lv?.rootward && inside(lv, x, y) && isRoot(lv.tiles[idx(lv, x, y)])) {
        if (!this.burnRoot(x, y, turns)) return null;
        if (!this._surfBatch) this.rootFx();
        return 'fire';
      }
      return addSurface.call(this, x, y, kind, turns);
    };
  }
  // inSight, not canSee: a potion of clarity (canSee) still senses through roots.
  const inSight = proto.inSight;
  proto.inSight = function inSightRoots(m) {
    if (!inSight.call(this, m)) return false;
    if (!this.level?.rootward) return true;
    return !this.hiddenByRoots(m, this.player);
  };
  const notice = proto.noticePlayer;
  proto.noticePlayer = function noticeRoots(m, st, dd, inLos) {
    if (inLos && this.level?.rootward && this.hiddenByRoots(m, this.player)) inLos = false;
    return notice.call(this, m, st, dd, inLos);
  };
}
