// The stairs (the sweep, batch "Balance", B4). An engine mixin (no DOM):
// installStairs() wraps descend and ascend at the bottom of game.js.
//
//   A turn     taking the stairs is an action: it costs a turn, and the new
//              level moves once before you do.
//   Followers  up to STAIRS.follow monsters beside you that are awake and
//              hunting you come after you, and step out of the stairs
//              STAIRS.delay turns later (s.stairFollow). Never into Emberwell,
//              never on the Dawn Road (its own hollows follow: src/dawnroad.js),
//              never a unique, the boss, a mimic, townsfolk or the Remnants.
//              Everything else on the level forgets you, as before.
//              Leave again before they arrive and they step out where you
//              stood, then may follow you again if they are beside you.
//
// Run state (optional, so no SAVE_VERSION step): s.stairFollow { depth, x, y,
// at, down, list } while followers are on the stairs; an old save has none.
// The bot (tools/sim.mjs, Bot.stairEscape) takes near stairs to get away when
// it is low with no healing, and nothing is beside it.
import { STAIRS, STAIRS_TEXT as TEXT } from './data/stairs.js';
import { tileAt } from './mapgen.js';
import { T } from './tiles.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export const stairsMethods = {
  // Who comes with you if you take the stairs now (at most STAIRS.follow).
  stairFollowers(toDepth) {
    const p = this.player;
    if (!(STAIRS.follow > 0) || toDepth <= 0 || this.onDawnRoad?.()) return [];
    return this.s.monsters.filter((m) => {
      if (m.hp <= 0 || m.asleep || !m.hunting || m.disguised || m.peaceful || cheb(m.x, m.y, p.x, p.y) > 1) return false;
      const d = this.mdef(m);
      return d && !d.unique && !d.boss && !d.townsfolk && !d.mimic && !d.noFollow;
    }).sort((a, b) => a.id - b.id).slice(0, STAIRS.follow);
  },
  // Followers still on the stairs step out now, near where you arrived.
  stairArrive(force = false) {
    const s = this.s, f = s.stairFollow;
    if (!f) return 0;
    if (!force && (f.depth !== s.depth || s.turn < f.at)) return 0;
    s.stairFollow = null;
    if (f.depth !== s.depth) return 0;
    const p = this.player, out = [];
    for (const m of f.list) {
      // Forced (you are leaving by these stairs as they come up them): right beside you.
      const spot = (force && this.freeNear(f.x, f.y, 1, m)) || this.freeNear(f.x, f.y, STAIRS.near, m) || this.freeNear(f.x, f.y, STAIRS.near + 2, m);
      if (!spot) continue;
      m.x = spot.x; m.y = spot.y;
      m.asleep = false; m.hunting = true; m.target = { x: p.x, y: p.y }; m.lost = 0; m.energy = 0;
      delete m.investigate;
      s.monsters.push(m);
      out.push(m);
    }
    if (!out.length) return 0;
    this.msg(out.length === 1 ? TEXT.one(this.name(out[0], true), f.down) : TEXT.many(out.length, f.down), 'warn');
    for (const m of out) this.fx.push({ t: 'stairFollow', x: m.x, y: m.y, id: m.id });
    this.s.stairFollowed = true; // the once-only hint (src/data/hints.js, 'stairs-follow')
    this.interrupt = 'monster';
    return out.length;
  },
};

export function installStairs(proto) {
  if (proto._stairsInstalled) return;
  proto._stairsInstalled = true;
  const wrap = (name, tile, delta) => {
    const base = proto[name];
    proto[name] = function takeStairs(...args) {
      const p = this.player, s = this.s;
      if (!STAIRS.turn || tileAt(this.level, p.x, p.y) !== tile || s.over || s.pendingPerks) return base.apply(this, args);
      return this.act(() => {
        // Followers still on these stairs step out first (and may come along again).
        if (s.stairFollow) this.stairArrive(true);
        const from = s.depth, to = from + delta;
        const list = this.stairFollowers(to);
        const gone = new Set(list);
        if (list.length) s.monsters = s.monsters.filter((m) => !gone.has(m)); // they leave with you, not kept here
        const ok = base.apply(this, args);
        if (!ok) { s.monsters.push(...list); return false; }
        if (list.length) s.stairFollow = { depth: s.depth, x: p.x, y: p.y, at: s.turn + 1 + STAIRS.delay, down: delta > 0, list };
        return true;
      });
    };
  };
  wrap('descend', T.STAIRS, 1);
  wrap('ascend', T.UPSTAIRS, -1);
  // At the start of each of your turns: are they out yet?
  const start = proto.playerTurnStart;
  proto.playerTurnStart = function playerTurnStartStairs(...args) {
    const r = start.apply(this, args);
    if (this.s.stairFollow && !this.s.over) this.stairArrive();
    return r;
  };
}
