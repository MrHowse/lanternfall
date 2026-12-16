// The stairs (the sweep, batch "Balance", B4). An engine mixin (no DOM):
// installStairs() wraps descend, ascend and the shadow steps (takeUmbralStair)
// at the bottom of game.js.
//
//   A turn     taking the stairs is an action: it costs a turn, and the new
//              level moves once before you do. The Dawn Road keeps its own
//              rule (free stairs; its hollows follow: src/dawnroad.js).
//   Followers  up to STAIRS.follow monsters beside you that are awake and
//              hunting you come after you, and step out of the stairs
//              STAIRS.delay turns later (s.stairFollow). Never into Emberwell,
//              never on the Dawn Road, never a unique, the boss, a mimic,
//              townsfolk or one of the Remnants (at peace or angered).
//              Everything else on the level forgets you, as before. A blow a
//              follower was winding up is lost on the way.
//              Leave again by the stairs before they arrive and they step out
//              beside you and get their turn first (a blow if they can), then
//              may follow you again. Leave the level any other way (recall, a
//              fall, a lamp's line) and they step out there and forget you.
//
// Run state (optional, so no SAVE_VERSION step): s.stairFollow { depth, x, y,
// at, down, list } while followers are on the stairs; an old save has none.
// The bot (tools/sim.mjs, Bot.stairEscape) takes near stairs to get away when
// it is low with no healing, and nothing is beside it.
import { STAIRS, STAIRS_TEXT as TEXT } from './data/stairs.js';
import { tileAt } from './mapgen.js';
import { T } from './tiles.js';

// The shadow steps end above the Warden's hall (src/umbral.js, HALL_DEPTH).
const UMBRAL_LAST = 15;

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export const stairsMethods = {
  // Who comes with you if you take the stairs now (at most STAIRS.follow).
  stairFollowers(toDepth) {
    const p = this.player;
    if (!(STAIRS.follow > 0) || toDepth <= 0 || this.onDawnRoad?.()) return [];
    return this.s.monsters.filter((m) => {
      // Hunting you, not running from you (afraid, below its flee line, or timid: isFleeing).
      if (m.hp <= 0 || m.asleep || !m.hunting || this.isFleeing(m) || m.disguised || m.peaceful || m.remnant || cheb(m.x, m.y, p.x, p.y) > 1) return false;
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
    // Named only if you can see it where it steps out (nothing out of sight is named),
    // judged from where you stand now: mid-turn, sight is still from before your last step.
    if (!force) this.afterMove({ quiet: true });
    const one = out.length === 1 && (this.canSee(out[0]) ? TEXT.one(this.name(out[0], true), f.down) : TEXT.unseen(f.down));
    this.msg(one || TEXT.many(out.length, f.down), 'warn');
    for (const m of out) this.fx.push({ t: 'stairFollow', x: m.x, y: m.y, id: m.id });
    this.s.stairFollowed = true; // the once-only hint (src/data/hints.js, 'stairs-follow')
    this.interrupt = 'monster';
    // Forced: they came out as you went in. Each gets its turn before you go
    // (a blow, if it is beside you), so hopping the stairs is never free.
    if (force) for (const m of out) if (m.hp > 0 && !s.over) this.monsterTurn(m);
    return out.length;
  },
  // Monsters leaving with you: what they were in the middle of stays behind
  // (as 'leaveLevel' does for the rest: src/tells.js tellsLeave).
  stairDepart(list) {
    for (const m of list) {
      this.cancelTell?.(m);
      delete m.tell; delete m.guard; delete m.investigate;
      if (m.status) delete m.status.staggered;
    }
  },
  // You left the level some other way while they were still on the stairs:
  // they step out there anyway, and forget you like the rest of the level.
  stairStrand() {
    const s = this.s, f = s.stairFollow;
    if (!f) return;
    s.stairFollow = null;
    if (f.depth !== s.depth) return;
    for (const m of f.list) {
      const spot = this.freeNear(f.x, f.y, STAIRS.near + 2, m);
      if (!spot) continue;
      m.x = spot.x; m.y = spot.y;
      m.asleep = false; m.hunting = false; m.target = null; m.lost = 0; m.energy = 0;
      s.monsters.push(m);
    }
  },
};

export function installStairs(proto) {
  if (proto._stairsInstalled) return;
  proto._stairsInstalled = true;
  // blocked: a refusal the base action gives (with its own message), checked
  // first so a refused step neither costs a turn nor lets anything out.
  const wrap = (name, tile, delta, blocked = () => false) => {
    const base = proto[name];
    if (!base) return;
    proto[name] = function takeStairs(...args) {
      const p = this.player, s = this.s;
      if (!STAIRS.turn || this.onDawnRoad?.() || tileAt(this.level, p.x, p.y) !== tile || s.over || s.pendingPerks || blocked.call(this)) return base.apply(this, args);
      return this.act(() => {
        // Followers still on these stairs step out first, and get their turn.
        if (s.stairFollow) {
          this.stairArrive(true);
          // Killed, knocked off the stairs, or a level to choose a perk for (a
          // follower died on the way out): the turn is spent all the same.
          if (s.over || s.pendingPerks || tileAt(this.level, p.x, p.y) !== tile) return true;
        }
        const from = s.depth, to = from + delta;
        const list = this.stairFollowers(to);
        const gone = new Set(list);
        if (list.length) s.monsters = s.monsters.filter((m) => !gone.has(m)); // they leave with you, not kept here
        const ok = base.apply(this, args);
        if (!ok) { s.monsters.push(...list); return false; }
        this.stairDepart(list);
        if (list.length) s.stairFollow = { depth: s.depth, x: p.x, y: p.y, at: s.turn + 1 + STAIRS.delay, down: delta > 0, list };
        return true;
      });
    };
  };
  wrap('descend', T.STAIRS, 1);
  wrap('ascend', T.UPSTAIRS, -1);
  // The shadow steps (src/umbral.js) are stairs too: a turn, and followers.
  wrap('takeUmbralStair', T.UMBRAL_STAIR, 1, function () { return !!this.carriesDawnstone?.() || this.s.depth + 1 >= UMBRAL_LAST; });
  // Any other way off the level (recall, a fall, a lamp's line, the Dawn Road):
  // followers still on the stairs step out on the level you are leaving.
  const enter = proto.enterLevel;
  proto.enterLevel = function enterLevelStairs(depth, ...rest) {
    if (this.s?.stairFollow && this.s.level && depth !== this.s.depth) this.stairStrand();
    return enter.call(this, depth, ...rest);
  };
  // At the start of each of your turns: are they out yet?
  const start = proto.playerTurnStart;
  proto.playerTurnStart = function playerTurnStartStairs(...args) {
    const r = start.apply(this, args);
    if (this.s.stairFollow && !this.s.over) this.stairArrive();
    return r;
  };
}
