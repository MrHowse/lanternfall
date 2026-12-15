// The Wickworks (depths 9-10, roadmap group 5): what the old lamp foundry still
// does. Mixed into Game.prototype (bottom of game.js); no DOM here. The map is
// src/gen/wickworks.js, the numbers WORKS in src/data/works.js, and the pack
// that wires it up src/packs/works.js.
//
// Bellows vents (T.GRATE) lie in lines across the foundry hall. Each line
// blasts on its own beat: every `period` turns, at the start of the turn when
// (turn - phase) is a whole number of periods. For WORKS.warn turns before a
// blast its grates glow and the bellows wheeze (drawn by src/render-works.js,
// heard as 'bellowsDraw'), and the tooltip says when. A blast deals
// WORKS.blast.dice fire damage to whatever stands on that line's grates, sets it
// burning, and lights any oil or grease lying there. The beat comes from the
// turn count and lv.works (fixed when the level is made), so nothing about it
// needs saving and a level you come back to keeps the same beat.
//
// Monsters will not step onto a grate that is about to blast (the 'walkable'
// filter); you are warned once before you do (the move wrapper below).
//
// Lamp kilns (T.KILN) in the hall's walls each hold one filling of oil: walk
// into one, or press g beside it, and its trough fills your lantern by up to
// WORKS.kilnOil. Either way the draw takes a turn. It becomes a drawn kiln (T.KILN_COLD), a tile change saved with
// the level like any other.
import { T } from './tiles.js';
import { idx, inside, tileAt } from './mapgen.js';
import { WORKS, WORKS_WORDS } from './data/works.js';

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// Which vent line each grate belongs to, worked out once a level (never saved).
const cellRuns = new WeakMap();

export const worksMethods = {
  // ---------- the beat ----------
  // Turns until this vent line next blasts, counted from turn `turn` (0: it
  // blasts at the start of that turn).
  blastIn(run, turn = this.s.turn) {
    const p = run.period;
    return (((run.phase - turn) % p) + p) % p;
  },
  // The vent line a grate at (x, y) belongs to, or null.
  ventRun(x, y) {
    const lv = this.level, runs = lv?.works?.runs;
    if (!runs || !inside(lv, x, y)) return null;
    let map = cellRuns.get(lv);
    if (!map || map.runs !== runs) {
      map = new Map();
      map.runs = runs;
      runs.forEach((r, k) => { for (const [cx, cy] of r.cells) map.set(idx(lv, cx, cy), k); });
      cellRuns.set(lv, map);
    }
    const k = map.get(idx(lv, x, y));
    return k == null ? null : runs[k];
  },
  // Turns until the grate at (x, y) blasts, as you decide what to do now: 1
  // means at the start of your next turn. Null if there is no live grate there.
  ventDue(x, y) {
    if (tileAt(this.level, x, y) !== T.GRATE) return null;
    const run = this.ventRun(x, y);
    if (!run) return null;
    const k = this.blastIn(run);
    return k === 0 ? run.period : k;
  },
  // Is the grate at (x, y) glowing (a blast within WORKS.warn turns)?
  ventCharged(x, y, within = WORKS.warn) {
    const k = this.ventDue(x, y);
    return k != null && k <= within;
  },
  // Every grate cell (as a level index) that blasts within `within` turns: what
  // the bot keeps off (tools/sim.mjs) and the renderer lights up.
  ventDanger(within = WORKS.warn) {
    const lv = this.level, out = new Set();
    for (const run of lv?.works?.runs || []) {
      const k = this.blastIn(run);
      if (k === 0 || k > within) continue;
      for (const [x, y] of run.cells) if (lv.tiles[idx(lv, x, y)] === T.GRATE) out.add(idx(lv, x, y));
    }
    return out;
  },

  // ---------- each turn (the 'turn' event) ----------
  worksTurn() {
    const lv = this.level, s = this.s;
    const runs = lv?.works?.runs;
    if (!runs?.length || s.over) return;
    for (const run of runs) {
      const k = this.blastIn(run);
      if (k === 0) this.ventBlast(run);
      else if (k === WORKS.warn) this.ventDraw(run);
      if (s.over) return;
    }
  },
  // Can you see any of this line's grates?
  ventSeen(run) {
    const lv = this.level, vis = this.vis;
    return !!vis && run.cells.some(([x, y]) => vis[idx(lv, x, y)]);
  },
  // The bellows draw breath: the grates begin to glow.
  ventDraw(run) {
    if (!this.ventSeen(run)) return;
    const [x, y] = run.cells[run.cells.length >> 1];
    this.fx.push({ t: 'bellowsDraw', x, y, cells: run.cells.map(([a, b]) => [a, b]) });
    if (!this.s.ventWarned) { this.s.ventWarned = true; this.msg(WORKS_WORDS.firstDraw, 'warn'); }
  },
  // Flame up through every grate of the line.
  ventBlast(run) {
    const lv = this.level, p = this.player, s = this.s;
    const cells = run.cells.filter(([x, y]) => lv.tiles[idx(lv, x, y)] === T.GRATE);
    if (!cells.length) return;
    const seen = this.ventSeen(run);
    if (seen) {
      const [x, y] = cells[cells.length >> 1];
      this.fx.push({ t: 'bellows', x, y, cells: cells.map(([a, b]) => [a, b]) });
      if (!s.ventBlasted) { s.ventBlasted = true; this.msg(WORKS_WORDS.firstBlast, 'warn'); }
    }
    const on = (a) => cells.some(([x, y]) => a.x === x && a.y === y);
    for (const m of [p, ...s.monsters]) {
      if (m.hp <= 0 || !on(m)) continue;
      if (m === p) this.msg(WORKS_WORDS.hitYou, 'bad');
      else if (this.canSee(m)) this.msg(WORKS_WORDS.hitMon.replace('{name}', this.name(m)), 'info');
      this.damage(m, this.rng.roll(WORKS.blast.dice), 'fire', null);
      if (m.hp > 0) this.addStatus(m, 'burning', WORKS.blast.burning);
      if (s.over) return;
    }
    // Oil or grease lying on the grates catches.
    if (this.addSurface) for (const [x, y] of cells) { this.fireYours?.(x, y); if (this.flammable?.(this.surfaceAt(x, y))) this.addSurface(x, y, 'fire'); } // fire already there is the world's now
  },

  // ---------- monsters keep off a grate about to blast (the 'walkable' filter) ----------
  // (Where it already stands still counts as ground it can stand on.)
  // While a level is being made (onLevelStream) a monster never takes a grate, whatever
  // the turn: the beat comes from the turn count, and the level must not.
  worksWalkable(ok, x, y, who) {
    if (!ok || !who || who === this.player || (who.x === x && who.y === y)) return ok;
    if (tileAt(this.level, x, y) !== T.GRATE) return ok; // a mod's mask-less filter asks about every cell
    if (this.genGear) return false;
    return !this.ventCharged(x, y);
  },

  // ---------- lamp kilns ----------
  // The 'bump' filter: walking into a kiln draws its oil. True if it took your turn.
  kilnBump(x, y) {
    const t = tileAt(this.level, x, y);
    if (t === T.KILN) return this.drawKiln(x, y);
    if (t === T.KILN_COLD) { this.msg(WORKS_WORDS.kilnCold, 'dim'); return false; }
    return false;
  },
  // The 'interact' filter: g beside a kiln with oil in it. The draw takes a
  // turn (through act(), as walking into the kiln does); a refusal (lantern
  // full, no lantern) says why and costs no time. True when handled.
  kilnInteract(done, x, y) {
    if (done) return done;
    const lv = this.level;
    for (const [dx, dy] of N8) {
      if (tileAt(lv, x + dx, y + dy) !== T.KILN) continue;
      this.act(() => this.drawKiln(x + dx, y + dy));
      return true;
    }
    return false;
  },
  // How much oil this kiln would give you now.
  kilnGain() {
    const p = this.player;
    return Math.max(0, Math.min(Math.round(WORKS.kilnOil * (this.trait?.('oilGain') || 1)), p.maxOil - p.oil));
  },
  drawKiln(x, y) {
    const p = this.player, lv = this.level;
    if (tileAt(lv, x, y) !== T.KILN) return false;
    if (p.noLantern) { this.msg(WORKS_WORDS.kilnNoLantern, 'dim'); return false; }
    const gain = this.kilnGain();
    if (gain < 20) { this.msg(WORKS_WORDS.kilnFull, 'dim'); return false; }
    p.oil += gain;
    p.lanternOn = true;
    lv.tiles[idx(lv, x, y)] = T.KILN_COLD;
    lv.version = (lv.version || 0) + 1;
    this.msg(WORKS_WORDS.kiln, 'good');
    this.fx.push({ t: 'kilnOil', x, y, n: gain });
    this.callout?.(p.x, p.y, `+${gain} OIL`, '#ffb347', 1);
    this.s.kilnsDrawn = (this.s.kilnsDrawn || 0) + 1;
    return true;
  },

  // ---------- the tooltip ----------
  // { due, period, charged } for a grate at (x, y), or null.
  ventLook(x, y) {
    const due = this.ventDue(x, y);
    if (due == null) return null;
    return { due, period: this.ventRun(x, y).period, charged: due <= WORKS.warn };
  },
};

// Wrap move() so you are warned once before stepping onto a grate that blasts
// at the start of your next turn (the same 'move into it again' as a trap), and
// stepAlong() (auto-explore and travel) so a path whose next step is such a
// grate waits a turn for the blast to pass instead of stopping.
export function installWorks(proto) {
  if (proto._worksInstalled) return;
  proto._worksInstalled = true;
  const stepAlong = proto.stepAlong;
  proto.stepAlong = function stepAlongWorks(path) {
    const p = this.player, lv = this.level;
    if (lv?.works && p && path?.length && this.ventDue(path[0][0], path[0][1]) === 1 && this.ventDue(p.x, p.y) !== 1 && !this.monsterAt(path[0][0], path[0][1])) {
      this.msg(WORKS_WORDS.waitVent, 'dim');
      return this.wait();
    }
    return stepAlong.call(this, path);
  };
  // Playability P1: resting on a live grate is refused (the blast would come
  // mid-rest, and a blast has no source, so rest would not stop for it), and
  // waiting on a grate that blasts at the start of your next turn warns once,
  // like the step warning below. Neither touches a level without vents.
  const restStep = proto.restStep;
  proto.restStep = function restStepWorks() {
    const p = this.player;
    if (this.level?.works && p && !this.s.over) {
      const due = this.ventDue(p.x, p.y);
      if (due != null) return WORKS_WORDS.noRest.replace('{n}', due).replace('{s}', due === 1 ? '' : 's');
    }
    return restStep.call(this);
  };
  const wait = proto.wait;
  proto.wait = function waitWorks() {
    const p = this.player, s = this.s;
    if (this.level?.works && p && !s.over && this.ventDue(p.x, p.y) === 1 && s.ventWaitWarn !== s.turn) {
      s.ventWaitWarn = s.turn;
      this.msg(WORKS_WORDS.warnWait, 'warn');
      this.interrupt = 'trap';
      return false;
    }
    return wait.call(this);
  };
  const move = proto.move;
  proto.move = function moveWorks(dx, dy) {
    const p = this.player, lv = this.level, s = this.s;
    if (lv?.works && p && !s.over && !s.pendingPerks && !p.status?.confused) {
      const x = p.x + dx, y = p.y + dy;
      if (inside(lv, x, y) && this.ventDue(x, y) === 1 && this.ventDue(p.x, p.y) !== 1 && !this.monsterAt(x, y)) {
        const i = idx(lv, x, y);
        if (s.trapWarn !== i) {
          s.trapWarn = i;
          this.msg(WORKS_WORDS.warnStep, 'warn');
          this.interrupt = 'trap';
          return false;
        }
      }
    }
    return move.call(this, dx, dy);
  };
}
