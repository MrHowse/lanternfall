// Going back up (the sweep, batch "Revisit"; design in roadmap section 15).
// An engine mixin (no DOM): revisitMethods is mixed into Game.prototype at the
// bottom of game.js and installRevisit() wraps a few methods (after the Keeper,
// so it wraps last). Numbers and words live in src/data/revisit.js.
//
//   The restock     a kept level refills while you are away: restock(away),
//                   called by moveIn (src/town.js). Newcomers come from the
//                   level's own band, weighted as populate weights it, never a
//                   unique, a mimic or the boss; asleep as a fresh level's are;
//                   clear of the stairs, special rooms, you and a lit lamp. A big
//                   restock may leave a gold pile.
//   The XP taper    killXp(m, d): a kill's XP, less when you are far above the
//                   depth's usual level (xpTaper(m), a 'xpTaper' filter for mods).
//                   Never for uniques, the Warden or on the Dawn Road.
//   The line        at a lit lamp's post, besides home: ride to any other lit
//                   lamp for REVISIT.lineHop gold a depth (offerLineHome,
//                   chooseLamp and rideHome are wrapped; src/lamps.js is untouched,
//                   and lineDepths() is the one list of stops).
//   Explore         on a level that restocked this visit, explore walks to the
//                   rooms you have not been near before it says "Explored".
//
// Run state (optional, so no SAVE_VERSION step): s.sweep { depth, pts } while a
// restocked level has rooms left to look in; s.taperSaid, the depth whose visit
// has had the taper's log line; s.lampRide.to, the lamp a hop is bound for.
// game.noRevisit (the sim's --no-revisit) plays as before: the old restock, no
// taper, no hops, no sweep.
//
// The default bot ignores all of it on purpose (tools/sim.mjs): it never rides
// the line, and it only meets restocks on its walks back down from town. The
// --grind bot (Bot.grindStart) climbs back on purpose.
import { REVISIT, REVISIT_TEXT as T } from './data/revisit.js';
import { LAMP_TEXT } from './data/lamps.js';
import { attrEffects } from './game.js';
import { randomFloor, idx, inSpecial } from './mapgen.js';
import { dist } from './fov.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const EXPLORED = /^(Explored\.|Nothing left to explore here\.)/;
const HOP = /^hop:(\d+)$/;

// Chebyshev distance from (x, y) to a rectangle { x, y, w, h } (0 inside it).
const rectDist = (r, x, y) => Math.max(r.x - x, 0, x - (r.x + r.w - 1), r.y - y, y - (r.y + r.h - 1));

// The taper's multiplier for a level gap (pure; tested).
export function taperFor(gap, R = REVISIT) {
  return gap <= R.full ? 1 : Math.max(R.floor, R.half ** (gap - R.full));
}
// The most newcomers a visit brings at this depth.
export const restockCap = (depth, R = REVISIT) => R.base + Math.floor(R.perDepth * depth);

export const revisitMethods = {
  // ---------- the XP taper ----------
  // 1 for full XP, less for a kill far beneath your level, down to REVISIT.floor.
  xpTaper(m) {
    if (this.noRevisit) return 1;
    const d = this.mdef(m), p = this.player;
    if (!d || !p || d.unique || d.boss || this.onDawnRoad?.()) return 1;
    const ref = Math.max(1, Math.min(15, Math.max(this.s.depth, d.depth?.[0] ?? 0)));
    const mult = taperFor(p.level - (REVISIT.expect[ref] ?? REVISIT.expect[REVISIT.expect.length - 1]));
    return this.ask('xpTaper', mult, m);
  },
  // A kill's XP: the monster's worth, your Wits, the taper. seen: the death was
  // in your sight (die()). One out of sight (your poison, a burst round a corner)
  // is tapered the same, but not told: no log line, and its fx is hidden, so
  // neither the hint nor the sound gives the death away.
  killXp(m, d = this.mdef(m), seen = true) {
    const base = (d?.xp || 0) * attrEffects(this.player.attr).xp;
    const mult = base > 0 ? this.xpTaper(m) : 1;
    const xp = Math.max(0, Math.round(base * mult)), lost = Math.round(base) - xp;
    // Told only when the kill really teaches less: a 1-XP rat at half rounds back to 1.
    if (lost > 0) {
      this.fx.push({ t: 'xpTaper', x: m.x, y: m.y, mult, lost, ...(seen ? {} : { hidden: true }) });
      if (seen && this.s.taperSaid !== this.s.depth) { this.s.taperSaid = this.s.depth; this.msg(T.taperLog, 'dim'); }
    }
    return xp;
  },

  // ---------- the restock ----------
  // How many newcomers for `away` turns away (before the room left on the level).
  restockCount(away, depth = this.s.depth) {
    const cap = restockCap(depth);
    const now = this.hostileCount();
    const room = Math.max(0, (this.s.levelPop ?? now) + cap - now);
    return Math.min(cap, room, Math.floor(away / REVISIT.every + this.rng.float()));
  },
  // Is (x, y) a fit place for a newcomer of kind d?
  restockSpot(d, x, y) {
    const lv = this.level, p = this.player, R = REVISIT, l = lv.lamp;
    if (!this.walkableAt(x, y, { type: d.id }) || this.monsterAt(x, y) || this.trapAt(x, y)) return false;
    if (dist(x, y, p.x, p.y) < R.far || (l?.lit && dist(x, y, l.x, l.y) < R.far)) return false;
    for (const st of [lv.start, lv.stairs]) if (st && cheb(x, y, st.x, st.y) < R.clear) return false;
    if (inSpecial(lv, x, y) || (lv.specials || []).some((r) => rectDist(r, x, y) < R.clear)) return false;
    return true;
  },
  // Newcomers on a kept level (moveIn calls this unless noRevisit or the Dawn Road).
  restock(away) {
    const s = this.s, depth = s.depth, lv = this.level;
    if (depth <= 0 || depth >= 15 || away <= 0) return 0;
    const n = this.restockCount(away, depth);
    const made = [];
    const no = (d) => d.mimic || d.boss || d.townsfolk || d.remnant;
    for (let k = 0; k < n; k++) {
      const d = this.pickMonster(depth, no);
      const at = d && randomFloor(lv, this.rng, (x, y) => this.restockSpot(d, x, y));
      if (!at) continue;
      made.push(this.spawn(d.id, at.x, at.y, { asleep: this.rng.chance(d.sleep ?? 0.6) }));
    }
    // A big restock leaves an ordinary gold pile beside one of the sleepers.
    const gold = this.reg.item.gold;
    if (gold && made.length >= REVISIT.goldMin && this.rng.chance(REVISIT.goldChance)) {
      const by = made.find((m) => m.asleep) || made[0];
      // Never on water (a swimmer's spot may be in the canal, and gold sinks there).
      let spot = null;
      for (let k = 0; k < 3; k++) { const at = this.freeNear(by.x, by.y, 2, { type: by.type }); if (!at || !this.inCanal?.(at.x, at.y)) { spot = at; break; } }
      if (spot && !this.itemsAt(spot.x, spot.y).length && !this.trapAt(spot.x, spot.y)) s.items.push(this.makeItem('gold', { x: spot.x, y: spot.y, ...this.rollItemExtras(gold) }));
    }
    if (made.length) {
      s.sweep = { depth, pts: this.sweepPoints() };
      this.fx.push({ t: 'restock', n: made.length });
    }
    return made.length;
  },

  // ---------- explore on a restocked level ----------
  // Where explore looks: the room centres you can walk to and have seen, else
  // REVISIT.sweepCells floor cells spread over what you have seen.
  sweepPoints() {
    const lv = this.level, p = this.player, R = REVISIT;
    const ok = (x, y) => lv.seen?.[idx(lv, x, y)] && this.walkableAt(x, y) && dist(x, y, p.x, p.y) > R.sweepNear;
    let pts = (lv.rooms || []).filter((r) => r.cx != null && ok(r.cx, r.cy)).map((r) => [r.cx, r.cy]);
    if (pts.length < 3) {
      pts = [];
      for (let k = 0; k < R.sweepCells * 3 && pts.length < R.sweepCells; k++) {
        const at = randomFloor(lv, this.rng, (x, y) => ok(x, y) && pts.every(([a, b]) => cheb(a, b, x, y) >= 8));
        if (at) pts.push([at.x, at.y]);
      }
    }
    return pts;
  },
  // Forget the waypoints you are near.
  sweepPrune() {
    const s = this.s, sw = s.sweep, p = this.player;
    if (!sw) return;
    if (sw.depth !== s.depth) { delete s.sweep; return; }
    sw.pts = sw.pts.filter(([x, y]) => dist(x, y, p.x, p.y) > REVISIT.sweepNear);
    if (!sw.pts.length) delete s.sweep;
  },
  // One step towards the nearest room not yet looked in. undefined: nothing left.
  sweepStep() {
    this.sweepPrune();
    const sw = this.s.sweep, lv = this.level;
    if (!sw) return undefined;
    const goal = new Set(sw.pts.map(([x, y]) => idx(lv, x, y)));
    const path = this.pathTo((x, y) => goal.has(idx(lv, x, y)));
    if (!path) { delete this.s.sweep; return undefined; }
    if (this.stepAlong(path)) return null;
    this.blockAt = path[0]; // for the UI's 'blocked' line, as exploreStep
    return 'blocked';
  },

  // ---------- the line between lit lamps ----------
  hopCost(depth) { return REVISIT.lineHop * Math.abs(depth - this.s.depth); },
  // The lit lamps you could ride to from here, shallowest first.
  hopDepths() {
    const s = this.s;
    if (this.noRevisit || s.depth <= 0 || this.onDawnRoad?.()) return [];
    return this.lineDepths().filter((d) => d !== s.depth && d <= (s.stats?.deepest ?? 0));
  },
  hopOptions() {
    const s = this.s, gold = this.player.gold || 0;
    return this.hopDepths().map((d) => {
      const place = this.placeName?.(d) ?? `depth ${d}`, cost = this.hopCost(d);
      return { id: `hop:${d}`, name: d < s.depth ? T.hopUp(place) : T.hopDown(place), desc: T.hopDesc(cost, gold) };
    });
  },
  // Take hold of the post for a hop to `depth`. Uses no turn.
  startHop(depth) {
    const s = this.s, p = this.player;
    if (!this.hopDepths().includes(depth)) { s.pendingChoice = null; return false; }
    const cost = this.hopCost(depth);
    if ((p.gold || 0) < cost) { s.pendingChoice = null; this.msg(LAMP_TEXT.poor(cost), 'warn'); return false; }
    const was = s.lampRide;
    const ok = this.startRide();
    if (ok && s.lampRide) {
      s.lampRide.to = depth;
      if (!was) { const log = s.log, last = log[log.length - 1]; if (last?.text === LAMP_TEXT.rideStart) last.text = T.hopStart(this.placeName?.(depth) ?? `depth ${depth}`); }
    }
    return ok;
  },
  // The hold is done: pay the fare and step out beside the other lamp.
  rideHop(depth) {
    const s = this.s, p = this.player;
    s.lampRide = null;
    s.pendingChoice = null;
    // Any stop on the line: this descent's lamps and the kept ones (lineDepths, src/lamps.js), as hopDepths offered.
    if (s.depth <= 0 || !this.level?.lamp?.lit || !this.lineDepths().includes(depth) || depth === s.depth) return false;
    const cost = this.hopCost(depth);
    if ((p.gold || 0) < cost) { this.msg(LAMP_TEXT.poor(cost), 'warn'); return false; }
    p.gold -= cost;
    this.cancelKindle(true);
    // (A pending recall goes on: a hop stays below, as the stairs do; enterLevel ends one that crosses.)
    this.interrupt = 'recall';
    this.emit('lampLine', depth);
    const mark = this.logMark();
    this.enterLevel(depth, { arrive: 'lamp', land: this.lampLanding });
    // lampArrive tells the ride as a drop down from Emberwell: tell it as a hop.
    // By the line object, not an index: a full log drops its oldest lines.
    const ride = this.logAfter(mark).findLast((e) => e.text === LAMP_TEXT.ride);
    if (ride) ride.text = T.hopRide;
    return true;
  },
};

// ---------- wrapped engine methods ----------
//   enterLevel     a new visit: forget the last level's waypoints and taper line
//   afterMove      waypoints you walk near are done with
//   exploreStep    "Explored" waits until a restocked level's rooms are looked in
//   offerLineHome  the post lists the other lit lamps after home
//   offerKept      ...and so does a kept lamp's (group 10), after its ride home
//   chooseLamp     a hop option takes hold of the post (s.lampRide.to)
//   rideHome       ...and the hold ends at that lamp instead of in Emberwell
//   describeMonster  "little to learn" / "nothing to learn" when the taper bites
export function installRevisit(proto) {
  if (proto._revisitInstalled) return;
  proto._revisitInstalled = true;
  const enter = proto.enterLevel;
  proto.enterLevel = function enterLevelNewVisit(depth, opts) {
    const s = this.s;
    if (s) { delete s.sweep; delete s.taperSaid; }
    return enter.call(this, depth, opts);
  };
  const after = proto.afterMove;
  proto.afterMove = function afterMoveSweep(opts) {
    const r = after.call(this, opts);
    if (this.s?.sweep) this.sweepPrune();
    return r;
  };
  const explore = proto.exploreStep;
  proto.exploreStep = function exploreRestocked(...args) {
    const r = explore.apply(this, args);
    if (typeof r !== 'string' || !EXPLORED.test(r) || !this.s.sweep) return r;
    // The sweep asks before the level's first swim too (src/waterways.js's swimAsking
    // wraps only the explore inside this wrapper).
    const ask = this._swimAsk;
    this._swimAsk = 'Explore'; this._swimSaid = null;
    let step;
    try { step = this.sweepStep(); } finally { this._swimAsk = ask; }
    if (this._swimSaid) { step = this._swimSaid; this._swimSaid = null; }
    return step === undefined ? r : step;
  };
  const offer = proto.offerLineHome;
  proto.offerLineHome = function offerLineHops(...args) {
    const r = offer.apply(this, args);
    const c = this.s.pendingChoice;
    if (c?.kind === 'lamphome') {
      const hops = this.hopOptions();
      if (hops.length) { c.options = [...c.options, ...hops]; c.text += T.hopText(REVISIT.lineHop); }
    }
    return r;
  };
  // A kept lamp not yet topped up (group 10, src/kept.js) offers the ride home too:
  // the hops go after it, as at any lit lamp's post.
  const kept = proto.offerKept;
  if (kept) proto.offerKept = function offerKeptHops(...args) {
    const r = kept.apply(this, args);
    const c = this.s.pendingChoice;
    if (c?.kind === 'lampkept' && c.options.some((o) => o.id === 'home')) {
      const hops = this.hopOptions();
      if (hops.length) { c.options = [...c.options, ...hops]; c.text += T.hopText(REVISIT.lineHop); }
    }
    return r;
  };
  const choose = proto.chooseLamp;
  proto.chooseLamp = function chooseLampHop(c, i) {
    const m = (c?.kind === 'lamphome' || c?.kind === 'lampkept') && HOP.exec(String(c.options?.[i]?.id ?? ''));
    if (m) return this.startHop(Number(m[1]));
    return choose.call(this, c, i);
  };
  const ride = proto.rideHome;
  proto.rideHome = function rideHomeOrHop(...args) {
    const to = this.s.lampRide?.to;
    if (to == null || this.onDawnRoad?.() || this.noRevisit) return ride.apply(this, args);
    return this.rideHop(to);
  };
  const describe = proto.describeMonster;
  proto.describeMonster = function describeTaper(m) {
    const info = describe.call(this, m);
    const d = this.mdef(m);
    if (d?.xp > 0 && !m.peaceful && !d.townsfolk) {
      const mult = this.xpTaper(m), base = d.xp * attrEffects(this.player.attr).xp, got = Math.round(base * mult);
      if (got < Math.round(base)) info.traits.push(got > 0 ? T.little : T.nothing); // as killXp: only when it really gives less
    }
    return info;
  };
}
