// Ice: water frozen by a gloom drake's breath (roadmap group 4, "Frost breath
// freezes water"). Mixed into Game.prototype (bottom of game.js); no DOM here.
// The numbers are in src/data/ice.js; the pack that wires it up is
// src/packs/ice.js, which answers the 'freeze'(cells, turns) event that the
// breath emits (src/tells.js) and ticks the ice every turn.
//
// A frozen cell becomes T.ICE, which anything can walk on. The level remembers
// what was under it in two per-cell layers, made on first use and dropped when
// the last ice is gone:
//   lv.ice[i]   the tile under the ice (T.WATER or T.CANAL), 0 for none
//   lv.iceT[i]  turns until it thaws
// plus lv.iceTurn (the turn it was last ticked, so a level you come back to has
// thawed while you were away). Both layers are saved with the level (LAYERS).
//
// What happens:
//   - freezing: anything swimming in canal water that freezes takes ICE.chill
//     cold and is forced out to the nearest free cell (up to ICE.push steps);
//     with none that near, it is left standing on the ice
//   - every turn the ice counts down; at 0 it turns back to what it was. You,
//     on ice over a canal, go into the water; a monster that cannot swim
//     scrambles out to dry ground if it can
//   - a fire splash (an oil flask, a fireball, a barrel going up) melts the ice
//     it reaches at once
//   - ice takes no oil and no fire (src/surfaces.js), and does not carry lightning
import { T, TILE, trapKind } from './tiles.js';
import { idx, inside, LAYERS } from './mapgen.js';
import { dist } from './fov.js';
import { ICE, FREEZABLE } from './data/ice.js';
import { FREEZE_TURNS } from './data/tells.js';
import { FIRE_SPLASH } from './landmarks.js';

// The two layers travel with the level when it is saved or kept.
for (const k of ['ice', 'iceT']) if (!LAYERS.includes(k)) LAYERS.push(k);

const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
let freezable = null;
const freezes = (t) => (freezable ||= new Set(FREEZABLE.map((n) => T[n]).filter((v) => v != null))).has(t);

export const iceMethods = {
  // Turns until the ice at (x, y) thaws, or 0 when there is none.
  iceAt(x, y) {
    const lv = this.level;
    if (!lv?.ice || !inside(lv, x, y)) return 0;
    const i = idx(lv, x, y);
    return lv.ice[i] ? lv.iceT[i] : 0;
  },
  // The tile under the ice at (x, y) (T.WATER or T.CANAL), or 0.
  iceUnder(x, y) {
    const lv = this.level;
    if (!lv?.ice || !inside(lv, x, y)) return 0;
    return lv.ice[idx(lv, x, y)] || 0;
  },
  // Is cell i thin ice over a canal (its last ICE.thin turns)? Travel and
  // auto-explore keep off it when there is another way (pathTo in game.js).
  thinIce(i) {
    const lv = this.level;
    return !!lv?.ice && lv.ice[i] === T.CANAL && lv.iceT[i] <= ICE.thin;
  },
  iceChanged() {
    const lv = this.level;
    lv.version = (lv.version || 0) + 1;
    this.lightDirty?.();
  },

  // Freeze the water among these cells for `turns` turns. Ice already there is
  // topped up. Returns the number of cells that froze. `what` names the cold in
  // the log line ('breath' for a drake, 'rime' for a staff or scroll).
  freezeWater(cells, turns = FREEZE_TURNS, what = 'breath') {
    const lv = this.level, s = this.s;
    if (!lv || s.over || !cells?.length) return 0;
    const t0 = Math.max(1, turns | 0), done = [], fresh = new Set();
    for (const [x, y] of cells) {
      if (!inside(lv, x, y)) continue;
      const i = idx(lv, x, y), t = lv.tiles[i];
      if (t === T.ICE && lv.ice?.[i]) { lv.iceT[i] = Math.max(lv.iceT[i], t0); done.push([x, y]); continue; }
      if (!freezes(t)) continue;
      if (!lv.ice) { const n = lv.w * lv.h; lv.ice = new Array(n).fill(0); lv.iceT = new Array(n).fill(0); }
      lv.ice[i] = t; lv.iceT[i] = t0; lv.tiles[i] = T.ICE;
      done.push([x, y]); fresh.add(i);
    }
    if (!done.length) return 0;
    if (lv.iceTurn == null) lv.iceTurn = s.turn;
    if (fresh.size) this.iceChanged();
    const seen = done.filter(([x, y]) => this.vis?.[idx(lv, x, y)]);
    if (seen.length) {
      this.fx.push({ t: 'freeze', x: seen[0][0], y: seen[0][1], cells: seen });
      const canal = seen.some(([x, y]) => lv.ice[idx(lv, x, y)] === T.CANAL);
      this.msg(canal ? `The canal freezes over where the ${what} crossed it.` : `The water freezes hard where the ${what} crossed it.`, 'info');
      this.discover?.('frozen');
    }
    // Anything swimming in the canal where it froze is caught in it.
    for (const m of [this.player, ...s.monsters]) {
      if (s.over) break;
      if (m.hp <= 0 || m.fell) continue;
      const i = idx(lv, m.x, m.y);
      if (fresh.has(i) && lv.ice[i] === T.CANAL) this.iceForceOut(m, what === 'rime' || what === 'frost');
    }
    return fresh.size;
  },
  // The canal froze round `m`: cold damage, then out to the nearest free cell.
  // yours: your staff or scroll froze it, so the cold is your blow (its kill is yours).
  iceForceOut(m, yours = false) {
    const p = this.player, isP = m === p, seen = isP || this.canSee(m);
    const who = isP ? null : this.cap(this.name(m, true));
    this.damage(m, this.rng.roll(ICE.chill), 'cold', yours && !isP ? p : null);
    if (m.hp <= 0 || this.s.over) return false;
    const at = this.iceExit(m);
    if (at) {
      const fx0 = m.x, fy0 = m.y;
      if (isP) {
        this.fx.push({ t: 'move', id: 0, from: [fx0, fy0], to: [at.x, at.y] });
        p.x = at.x; p.y = at.y;
        this.emit('moved', p, fx0, fy0);
      } else this.moveMonster(m, at.x, at.y);
    }
    if (isP) {
      this.msg(at ? 'The canal freezes round you, and the ice heaves you out.' : 'The canal freezes round you. You are left standing on the ice.', 'bad');
      if (p.swim && !this.inCanal?.()) this.leaveWater?.();
    } else if (seen) this.msg(at ? `${who} is caught in the freezing canal and forced out.` : `${who} is caught in the freezing canal and left stranded on the ice.`, 'info');
    return !!at;
  },
  // The nearest cell `m` can stand on that is not ice (nor a trap, a chasm or a
  // stair), at most ICE.push steps away over ground it can walk; or null.
  iceExit(m) {
    const lv = this.level, w = lv.w, start = idx(lv, m.x, m.y);
    const seen = new Set([start]);
    let ring = [start];
    for (let step = 0; step < ICE.push && ring.length; step++) {
      const next = [];
      for (const i of ring) {
        const x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) {
          const xx = x + dx, yy = y + dy;
          if (!inside(lv, xx, yy)) continue;
          const j = yy * w + xx;
          if (seen.has(j)) continue;
          seen.add(j);
          const t = lv.tiles[j];
          if (!TILE[t]?.walk) continue;
          if (t !== T.ICE && !trapKind(t) && t !== T.STAIRS && t !== T.UPSTAIRS && this.isFree(xx, yy, m)) return { x: xx, y: yy };
          next.push(j);
        }
      }
      ring = next;
    }
    return null;
  },

  // ---------- every turn ----------
  tickIce() {
    const lv = this.level, s = this.s;
    if (!lv?.ice || s.over) return;
    // Away from the level for a while: it went on thawing without you.
    const gap = lv.iceTurn != null ? Math.max(1, s.turn - lv.iceTurn) : 1;
    lv.iceTurn = s.turn;
    const out = [];
    for (let i = 0; i < lv.ice.length; i++) {
      if (!lv.ice[i]) continue;
      if ((lv.iceT[i] -= gap) <= 0) out.push(i);
    }
    if (out.length) this.thawCells(out, gap > 1 ? 'away' : 'thaw');
    this.iceTidy();
  },
  // All gone: drop the layers, so the save and the hot paths stay lean.
  iceTidy() {
    const lv = this.level;
    if (!lv?.ice || lv.ice.some((v) => v)) return;
    delete lv.ice; delete lv.iceT; delete lv.iceTurn;
  },
  // Turn these cells (indices) back to water. why: 'thaw' (its time is up),
  // 'melt' (fire) or 'away' (it thawed while you were elsewhere: no words).
  thawCells(list, why = 'thaw') {
    const lv = this.level, s = this.s, p = this.player, w = lv.w;
    const back = [];
    for (const i of list) {
      const under = lv.ice?.[i];
      if (!under) continue;
      lv.ice[i] = 0; lv.iceT[i] = 0;
      // Something else may have changed the tile meanwhile (a cage, a lever): then it keeps that.
      if (lv.tiles[i] === T.ICE) { lv.tiles[i] = under; back.push(i); }
    }
    if (!back.length) return 0;
    this.iceChanged();
    const cells = back.map((i) => [i % w, (i / w) | 0]);
    const seen = cells.filter(([x, y]) => this.vis?.[idx(lv, x, y)]);
    if (why !== 'away' && seen.length) {
      this.fx.push({ t: 'thaw', x: seen[0][0], y: seen[0][1], cells: seen, melt: why === 'melt' });
      this.msg(why === 'melt' ? 'The fire melts the ice back to water.' : 'The ice cracks and turns back to water.', 'info');
    }
    // Whatever stood on ice over a canal is in the canal now.
    const set = new Set(back);
    for (const m of [p, ...s.monsters]) {
      if (m.hp <= 0 || m.fell || !set.has(idx(lv, m.x, m.y)) || lv.tiles[idx(lv, m.x, m.y)] !== T.CANAL) continue;
      if (m === p) {
        if (why !== 'away') this.msg('The ice gives way under you, and you go into the canal.', 'bad');
        if (!p.swim) this.enterWater?.();
        this.interrupt = 'hurt';
        continue;
      }
      if (this.canSwim?.(m)) continue;
      const at = this.iceExit(m), saw = why !== 'away' && this.canSee(m);
      if (at) this.moveMonster(m, at.x, at.y);
      if (saw) this.msg(`The ice gives way under ${this.name(m)}${at ? ', and it scrambles out' : ''}.`, 'info');
    }
    return back.length;
  },
  // A fire splash at (x, y), radius r: the ice it reaches melts at once.
  meltArea(x, y, r) {
    const lv = this.level;
    if (!lv?.ice) return 0;
    const list = [];
    for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
      if (!inside(lv, xx, yy) || !lv.ice[idx(lv, xx, yy)]) continue;
      if (dist(xx, yy, x, y) > r || !this.blastReaches(x, y, xx, yy)) continue;
      list.push(idx(lv, xx, yy));
    }
    const n = list.length ? this.thawCells(list, 'melt') : 0;
    this.iceTidy();
    return n;
  },

  // ---------- the tooltip ----------
  // { under, turns, thin } for ice at (x, y), or null.
  iceLook(x, y) {
    const under = this.iceUnder(x, y);
    if (!under) return null;
    const turns = this.iceAt(x, y);
    return { under: TILE[under]?.name || 'water', turns, thin: turns <= ICE.thin, canal: under === T.CANAL };
  },
};

// Fire melts ice: a fire splash melts what it reaches and a tinderstick the cell
// it lands on (wrapping splash and lightTile, as src/surfaces.js wraps splash).
export function installIce(proto) {
  if (proto._iceInstalled) return;
  proto._iceInstalled = true;
  const splash = proto.splash;
  proto.splash = function splashIce(x, y, r, fn, colour) {
    const out = splash.call(this, x, y, r, fn, colour);
    if (FIRE_SPLASH.has(colour) && this.level?.ice) this.meltArea(x, y, Math.max(0, r | 0));
    return out;
  };
  // A tinderstick landing on ice melts that one cell (and goes out in the water).
  const lightTile = proto.lightTile;
  if (lightTile) proto.lightTile = function lightTileIce(x, y) {
    if (!this.iceUnder(x, y)) return lightTile.call(this, x, y);
    const lv = this.level;
    this.thawCells([idx(lv, x, y)], 'melt');
    this.iceTidy();
    this.fx.push({ t: 'smoke', x, y, cells: [[x, y]] });
    return null;
  };
}
