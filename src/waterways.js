// Swimming, and what the water does to you and your things. An engine mixin
// (no DOM): registered at the bottom of src/game.js, and wired into the shared
// filters and events by src/packs/waterglass.js.
//
// You can swim a canal; most things that hunt you cannot. A canal tile takes a
// double step. While you are in the water your lantern is held up, shuttered,
// out of the wet (it opens again when you climb out), flames go out, and now and
// then a flask of oil slips out of your pack. Things that fall in sink, except
// oil flasks, which bob for a few turns first.
import { T, TILE } from './tiles.js';
import { idx, inside, tileAt, distanceMap } from './mapgen.js';
import { NOISE } from './lantern.js';
import { line } from './fov.js';
import { seatApseStairs } from './gen/nave.js';

export const WATER = {
  stepCost: 2, // a canal tile costs this many times a normal step
  spoil: 0.1, // chance a flask of oil slips away, each canal step
  float: 3, // turns a dropped or thrown oil flask bobs before it sinks
  splash: NOISE.water, // how far your splash carries when you go in
  lurkers: [0, 1], // swimmers already in the water on a new canal level
  lurkFar: 12, // and at least this far (walking) from where you arrive
  hush: 0.45, // in the Glass Nave, chance each waking thing is found at rest instead
  sealed: 0.2, // and chance each ordinary monster never got in (the choir sealed the doors)
  regen: 0, // how fast you heal in the water, as a multiplier (the cold keeps wounds open)
};

const MSG = {
  enter: 'You slide into the canal. You hold the lantern up, shuttered, out of the wet.',
  enterDark: 'You slide into the canal. The cold takes your breath.',
  enterStone: 'You slide into the canal with the Dawnstone held high. The water does not touch its light.', // on the Dawn Road (src/dawnroad.js)
  out: 'You haul yourself out of the canal and open the shutter again.',
  outDark: 'You haul yourself out of the canal, streaming.',
  noOpen: 'Not in the water. You keep the shutter closed and the lantern held high.',
  quench: 'The canal puts out the flames. That is one thing it is good for.',
  spoil: 'A flask of oil slips from your pack and is gone.',
  sinks: (name) => `${name} sinks into the canal.`,
  bobs: 'It lands in the canal whole, and bobs there, cork up.',
  floatSinks: 'The flask of oil fills, tips and sinks.',
  hiss: 'The fire hisses out on the black water.',
  washes: (name, onto) => `The current rolls ${name} up onto the ${onto}.`,
  noSet: 'Not while you are swimming. The only place to set it down is the bottom.',
  noRest: 'You cannot rest in the water. The cold keeps your wounds open.',
  // Playability P4: a crossing is one line, a lost flask stops you, and the
  // first swim on a level that would cost flasks asks first.
  crossed: (lit, lost) => `You swim the canal${lit ? ', lantern held up and shuttered,' : ''} and haul yourself out${lost ? `, ${lost} flask${lost === 1 ? '' : 's'} of oil the poorer` : ''}.`,
  askSwim: (n, how) => `The way on is through the canal. Each stroke may cost one of your ${n} flask${n === 1 ? '' : 's'} of oil. ${how} again to swim.`,
};
const ENTER = new Set([MSG.enter, MSG.enterDark, MSG.enterStone]);

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const waterwaysMethods = {
  // Is (x, y) canal water? (Default: where you stand.)
  inCanal(x = this.player?.x, y = this.player?.y) {
    const lv = this.level;
    return !!lv && inside(lv, x, y) && lv.tiles[idx(lv, x, y)] === T.CANAL;
  },
  // Can `who` (the player, a monster, or { type }) swim?
  canSwim(who) {
    if (!who || who === this.player) return true;
    return !!this.reg.monster[who.type]?.swim;
  },
  // Has this level any canal water? A canal level, or any level with a landmark's
  // canal in it (the Drowned Belfry, Lock-gate Three), not only the canals kind.
  hasCanal() {
    const lv = this.level;
    return !!lv && (!!lv.canals || lv.tiles.includes(T.CANAL));
  },

  // ---- filters ----
  // 'walkable': only swimmers enter a canal. avoidWater (set by the sim bot, or
  // anything else that would rather not swim) keeps the player out too, unless
  // already in the water.
  waterWalkable(ok, x, y, who) {
    if (!ok || !this.inCanal(x, y)) return ok;
    if (!who || who === this.player) return !(this.avoidWater && !this.inCanal());
    return this.canSwim(who);
  },
  // 'stepCost': a canal tile is a double step.
  waterStepCost(cost, who, x, y) {
    return who === this.player && this.inCanal(x, y) ? cost * WATER.stepCost : cost;
  },
  // 'lightSources': no light from a lantern held up, shuttered, in the water.
  // The Dawnstone on the road home is not shuttered: its light goes on.
  waterLight(list) {
    if (!this.player || !this.inCanal() || this.onDawnRoad?.()) return list;
    return list.filter((q) => q.kind !== 'lantern');
  },
  // 'oilBurn': a shuttered lantern burns nothing (in case something reopened it).
  waterOilBurn(n) {
    return this.player && this.inCanal() && !this.player.lantern ? 0 : n;
  },

  // ---- events ----
  // 'moved': going in, swimming, and climbing out.
  waterMoved(who, fx, fy) {
    if (who !== this.player) {
      if (this.inCanal(who.x, who.y) && who.status?.burning) delete who.status.burning;
      return;
    }
    const was = this.inCanal(fx, fy), now = this.inCanal();
    if (now && !was) this.enterWater();
    if (now) this.swimStep();
    if (!now && was) this.leaveWater();
  },
  enterWater() {
    const p = this.player;
    const stone = !!this.onDawnRoad?.();
    const lit = !stone && this.carried() && p.dial > 0 && p.oil > 0;
    p.swim = { dial: lit ? p.dial : 0, at: this.s.turn, lost: 0 };
    if (lit) { this.setDialRaw(0); }
    this.msg(stone ? MSG.enterStone : lit ? MSG.enter : MSG.enterDark, 'info');
    if (p.status.burning) { delete p.status.burning; this.msg(MSG.quench, 'good'); }
    this.fx.push({ t: 'ripple', water: true, x: p.x, y: p.y, cells: ring(p.x, p.y) });
    this.noise(p.x, p.y, WATER.splash, 'water');
    this.lightDirty();
    this.discover?.('swimming');
  },
  swimStep() {
    const p = this.player;
    const oil = p.inv.find((it) => it.type === 'oil');
    if (oil && !this.wornWith?.('swimmer') && this.rng.chance(WATER.spoil)) { // a drowned man's amulet keeps it (src/charms.js)
      this.consume(oil);
      this.msg(MSG.spoil, 'bad');
      this.callout?.(p.x, p.y, '-1 FLASK', '#ff7b5a', 1);
      this.interrupt = 'oil'; // stops explore and travel: you choose whether to swim on
      if (p.swim) p.swim.lost = (p.swim.lost || 0) + 1;
    }
    if (p.status.burning) { delete p.status.burning; this.msg(MSG.quench, 'good'); }
  },
  leaveWater() {
    const p = this.player, was = p.swim;
    delete p.swim;
    const lit = !!(was && was.dial > 0 && this.carried() && p.oil > 0 && !(p.dial > 0));
    if (lit) this.setDialRaw(was.dial);
    // One line a crossing: the line you went in with becomes the whole crossing.
    const log = this.s.log;
    let k = log.length - 1;
    while (k >= 0 && !(ENTER.has(log[k].text) && was && log[k].turn >= (was.at ?? Infinity))) k--;
    if (k >= 0) {
      const [e] = log.splice(k, 1);
      log.push({ ...e, text: MSG.crossed(lit, was.lost), cls: was.lost ? 'warn' : 'info', turn: this.s.turn, n: 1 });
    } else this.msg(lit ? MSG.out : MSG.outDark, lit ? 'info' : 'dim');
    this.fx.push({ t: 'ripple', water: true, x: p.x, y: p.y, cells: ring(p.x, p.y) });
    this.lightDirty();
  },
  // Turn the dial past the water guard, quietly.
  setDialRaw(n) {
    this._dialPass = true;
    try { this.setDial(n, true); } finally { this._dialPass = false; }
  },

  // 'turn': keep the shutter closed in the water, put out flames, sink things.
  waterTurn() {
    const p = this.player, lv = this.level;
    if (!lv) return;
    if (this.inCanal()) {
      if (!p.swim) p.swim = { dial: 0 };
      if (this.carried() && p.dial > 0) this.setDialRaw(0);
      if (p.status.burning) { delete p.status.burning; this.msg(MSG.quench, 'good'); }
    } else if (p.swim) this.leaveWater(); // out by some other way (a scroll, a fall)
    for (const m of this.s.monsters) if (m.hp > 0 && m.status?.burning && this.inCanal(m.x, m.y)) delete m.status.burning;
    this.sinkItems();
  },
  // Things in the canal sink; oil flasks bob for a while first.
  sinkItems() {
    const lv = this.level;
    let gone = null;
    for (const it of this.s.items) {
      if (!this.inCanal(it.x, it.y)) continue;
      if (it.type === 'oil') {
        it.float = (it.float ?? WATER.float) - 1;
        if (it.float > 0) continue;
      }
      if (this.precious(it) && this.washUp(it)) continue;
      (gone ||= []).push(it);
    }
    if (!gone) return;
    for (const it of gone) {
      const seen = this.vis?.[idx(lv, it.x, it.y)] || (it.x === this.player.x && it.y === this.player.y);
      if (seen) this.msg(it.type === 'oil' && it.float === 0 ? MSG.floatSinks : MSG.sinks(cap(`the ${this.itemName(it, false)}`)), 'dim');
      if (seen) this.fx.push({ t: 'ripple', water: true, x: it.x, y: it.y, cells: ring(it.x, it.y) });
    }
    this.s.items = this.s.items.filter((it) => !gone.includes(it));
  },
  // Things the canal will not keep: relics, the Dawnstone, an heirloom. They are
  // one of a kind, and a run should not lose them to a lucky kill in the water.
  precious(it) {
    const d = this.idef(it);
    return !!(d?.relic || d?.kind === 'quest' || it.heir || it.heirOf);
  },
  // Move an item to the nearest dry ground (quay, bridge, floor) with nothing on
  // it. Says so if you can see either end. Returns false if there is nowhere.
  washUp(it) {
    const lv = this.level, start = idx(lv, it.x, it.y);
    const seenAt = (x, y) => !!this.vis?.[idx(lv, x, y)] || (x === this.player.x && y === this.player.y);
    const seen = new Uint8Array(lv.tiles.length), queue = [start];
    seen[start] = 1;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q], x = i % lv.w, y = (i / lv.w) | 0, t = lv.tiles[i];
      if (t !== T.CANAL && TILE[t]?.walk && !this.itemsAt(x, y).length) {
        const saw = seenAt(it.x, it.y) || seenAt(x, y);
        const onto = t === T.BRIDGE ? 'bridge' : t === T.QUAY ? 'quay' : 'bank';
        if (saw) this.msg(cap(MSG.washes(`the ${this.itemName(it, false)}`, onto)), 'loot');
        if (saw) this.fx.push({ t: 'ripple', water: true, x: it.x, y: it.y, cells: ring(it.x, it.y) });
        it.x = x; it.y = y;
        return true;
      }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if ((!dx && !dy) || !inside(lv, xx, yy)) continue;
        const j = idx(lv, xx, yy);
        if (!seen[j] && TILE[lv.tiles[j]]?.walk) { seen[j] = 1; queue.push(j); }
      }
    }
    return false;
  },
  // 'levelStart': stock the island caches on a new canal level; on the Glass
  // Nave, Sir Hollowglass waits in the apse if he came to this level.
  waterLevelStart(info) {
    const p = this.player, lv = this.level;
    if (p.swim && !this.inCanal()) { const was = p.swim; delete p.swim; if (was.dial > 0 && this.carried() && p.oil > 0 && !(p.dial > 0)) this.setDialRaw(was.dial); }
    if (info?.revisit || !lv) return;
    if (lv.canals && !lv.lurked) this.addLurkers();
    for (const c of lv.caches || []) {
      if (c.stocked) continue;
      c.stocked = true;
      for (let k = 0; k < 2; k++) {
        const loot = this.rollLoot(this.s.depth + 1, (d) => d.kind !== 'gold');
        const at = this.freeIsland(c.x, c.y);
        if (loot && at) this.s.items.push(this.makeItem(loot.type, { x: at.x, y: at.y, ...loot.extra }));
      }
    }
    if (lv.apse) {
      seatApseStairs(lv, distanceMap);
      // The Nave keeps its hush: much of what lives there is still, as if at prayer.
      // (One long hall with glass for walls would otherwise wake all at once.)
      // Fewer things got in at all: one long hall walled in glass would otherwise
      // bring the whole level down on you at once.
      this.s.monsters = this.s.monsters.filter((q) => this.mdef(q).unique || this.mdef(q).boss || !this.rng.chance(WATER.sealed));
      for (const q of this.s.monsters) {
        if (q.hp > 0 && !q.asleep && !q.hunting && !this.mdef(q).unique && this.rng.chance(WATER.hush)) q.asleep = true;
      }
      const m = this.s.monsters.find((q) => q.hp > 0 && this.mdef(q).id === 'hollowglass');
      const at = m && this.freeNear(lv.apse.x, lv.apse.y, 3, m);
      if (m && at) { m.x = at.x; m.y = at.y; }
    }
  },
  // Something already down in the water: a swimmer or two from this depth, mostly asleep.
  addLurkers() {
    const lv = this.level, depth = this.s.depth, rng = this.rng;
    lv.lurked = true;
    const pool = this.reg.monsters.filter((d) => d.swim && d.freq > 0 && !d.unique && depth >= d.depth[0] && depth <= d.depth[1]);
    if (!pool.length) return;
    const from = distanceMap(lv, lv.start.x, lv.start.y);
    const cells = [];
    for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.CANAL && from[i] >= WATER.lurkFar) cells.push(i);
    for (let k = rng.int(WATER.lurkers[0], WATER.lurkers[1]); k > 0 && cells.length; k--) {
      const d = rng.weighted(pool, (q) => q.freq), i = cells[rng.int(0, cells.length - 1)];
      const x = i % lv.w, y = (i / lv.w) | 0;
      if (d && !this.monsterAt(x, y)) this.spawn(d.id, x, y, { asleep: rng.chance(d.sleep ?? 0.6) });
    }
  },
  // A free spot on the island round (x, y): dry land, no item yet.
  freeIsland(x, y) {
    const lv = this.level;
    for (let r = 0; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (inside(lv, xx, yy) && tileAt(lv, xx, yy) === T.QUAY && !this.itemsAt(xx, yy).length) return { x: xx, y: yy };
    }
    return null;
  },

  // 'monsterAct': on a level with canal water, a hunter that cannot swim goes round by the
  // bridges instead of standing on the bank staring at you.
  waterHunt(done, m, info) {
    if (done || !m.hunting || info.dd <= 1 || this.canSwim(m) || !this.hasCanal()) return done;
    const d = this.mdef(m);
    if (d.ranged && info.seesPlayer && info.dd <= d.ranged.range) return false; // it would rather shoot
    if (m.status?.afraid || (d.flee && m.hp < m.maxHp * d.flee)) return false;
    const map = this.dryMap();
    const lv = this.level, here = map[idx(lv, m.x, m.y)];
    if (here < 0) return false;
    // Only take over when the usual chase would walk into the water.
    const pm = this.playerMap;
    let wet = false, bp = pm ? pm[idx(lv, m.x, m.y)] : -1;
    if (pm && bp >= 0) {
      let best = null, bv = bp;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = m.x + dx, y = m.y + dy;
        if ((!dx && !dy) || !inside(lv, x, y)) continue;
        const v = pm[idx(lv, x, y)];
        if (v >= 0 && v < bv) { bv = v; best = [x, y]; }
      }
      wet = !best || this.inCanal(best[0], best[1]);
      // The usual chase would step away from the dry way round (it follows the
      // swimmer's map): that is the water in the way too. Without this a hunter
      // can rock between two quay tiles for ever.
      if (!wet) {
        let step = null, sv = bp;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = m.x + dx, y = m.y + dy;
          if ((!dx && !dy) || !inside(lv, x, y) || !this.canStep(m, x, y)) continue;
          const v = pm[idx(lv, x, y)];
          if (v >= 0 && v < sv) { sv = v; step = [x, y]; }
        }
        wet = !!step && map[idx(lv, step[0], step[1])] >= here;
      }
    }
    if (!wet) return false;
    let best = null, bv = here;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = m.x + dx, y = m.y + dy;
      if ((!dx && !dy) || !inside(lv, x, y) || !this.canStep(m, x, y)) continue;
      const v = map[idx(lv, x, y)];
      if (v >= 0 && v < bv) { bv = v; best = [x, y]; }
    }
    if (!best) return false;
    this.moveMonster(m, best[0], best[1]);
    return true;
  },
  // 'monsterAct': glass stops a shot as surely as a wall. Something with a ranged
  // attack that only has you through glass comes round to find a clear line instead.
  glassHold(done, m, info) {
    if (done || !info.seesPlayer || info.dd <= 1) return done;
    const d = this.mdef(m), p = this.player;
    if (!d.ranged || info.dd > d.ranged.range || !this.behindGlass(m.x, m.y, p.x, p.y)) return false;
    // Running away, or calling for help, comes first: the usual code does both.
    if ((m.status?.afraid || (d.flee && m.hp < m.maxHp * d.flee)) && !m.status?.rallied) return false;
    if (d.summon && (m.summoned || 0) < d.summon.max) return false;
    if (m.hunting) this.stepToward(m);
    return true;
  },
  // Does the straight line from (ax, ay) to (bx, by) pass through glass?
  behindGlass(ax, ay, bx, by) {
    const lv = this.level;
    for (const [x, y] of line(ax, ay, bx, by)) if (lv.tiles[idx(lv, x, y)] === T.GLASS) return true;
    return false;
  },
  // Distances to you over dry land (bridges, quays, floors), for non-swimmers. Cached for the turn.
  dryMap() {
    const lv = this.level, p = this.player;
    const key = `${this.s.turn}|${this.s.depth}|${p.x},${p.y}|${lv.version ?? 0}`;
    if (this._dryMap?.key === key && this._dryMap.lv === lv) return this._dryMap.map;
    const map = distanceMap(lv, p.x, p.y, (t) => t !== T.CANAL && !!TILE[t]?.walk);
    this._dryMap = { key, lv, map };
    return map;
  },
};

// Wrap a thrown effect so that it behaves in the water: oil floats, fire fizzles.
export function wetThrown(base, kind) {
  return function thrownNearWater(g, x, y) {
    if (!g.inCanal?.(x, y)) return base(g, x, y);
    if (kind === 'oil') {
      g.msg(MSG.bobs, 'dim');
      g.s.items.push(g.makeItem('oil', { x, y, float: WATER.float }));
    } else g.msg(MSG.hiss, 'dim');
    g.fx.push({ t: 'ripple', water: true, x, y, cells: ring(x, y) });
    return undefined;
  };
}

// The water guards, installed once on the Game prototype (src/game.js). Each
// wraps whatever method is there when it is installed, so others can wrap too.
//  - setDial: in a canal, the lantern stays shuttered.
//  - pathTo (auto-explore and travel): take a dry way if there is one, and only
//    swim when there is no other way (or you are already in the water).
export function guardWater(proto) {
  const baseDial = proto.setDial;
  proto.setDial = function setDialInWater(n, quiet = false) {
    if (n > 0 && !this._dialPass && this.level && this.player && !this.player.lantern && this.inCanal()) {
      if (!quiet) this.msg(MSG.noOpen, 'dim');
      return false;
    }
    return baseDial.call(this, n, quiet);
  };
  // - clearShot (monsters), zapPath and blastReaches (your wands, balls and
  //   bursts): glass stops a shot as surely as a wall, whoever fires it.
  const baseShot = proto.clearShot;
  proto.clearShot = function clearShotNotGlass(a, b) {
    if (this.level && this.behindGlass(a.x, a.y, b.x, b.y)) return false;
    return baseShot.call(this, a, b);
  };
  const baseZap = proto.zapPath;
  proto.zapPath = function zapPathNotGlass(tx, ty, kind = 'bolt', ...rest) {
    const res = baseZap.call(this, tx, ty, kind, ...rest);
    const lv = this.level;
    const k = lv ? res.path.findIndex(([x, y]) => inside(lv, x, y) && lv.tiles[idx(lv, x, y)] === T.GLASS) : -1;
    if (k < 0) return res;
    res.path = res.path.slice(0, k);
    const before = new Set(res.path.map(([x, y]) => idx(lv, x, y)));
    res.monsters = res.monsters.filter((m) => before.has(idx(lv, m.x, m.y)));
    res.target = res.monsters[0] || null;
    res.end = res.path.length ? res.path[res.path.length - 1] : null;
    return res;
  };
  const baseBlast = proto.blastReaches;
  proto.blastReaches = function blastReachesNotGlass(x, y, tx, ty) {
    if (this.level && (x !== tx || y !== ty) && this.behindGlass(x, y, tx, ty)) return false;
    return baseBlast.call(this, x, y, tx, ty);
  };
  // - setLantern: there is nowhere to set it down in a canal.
  const baseSet = proto.setLantern;
  if (baseSet) proto.setLantern = function setLanternNotInWater(...args) {
    if (this.level && this.player && !this.player.lantern && !this.player.noLantern && this.inCanal()) {
      this.msg(MSG.noSet, 'dim');
      return false;
    }
    return baseSet.apply(this, args);
  };
  // - stats and restStep: no healing in the water, and so no resting there.
  const baseStats = proto.stats;
  proto.stats = function statsInWater(...args) {
    const st = baseStats.apply(this, args);
    if (st && this.level && this.player && this.s?.depth > 0 && this.inCanal() && !this.wornWith?.('swimmer')) st.regen *= WATER.regen; // not with a drowned man's amulet (src/charms.js)
    return st;
  };
  const baseRest = proto.restStep;
  proto.restStep = function restStepNotInWater(...args) {
    if (this.level && this.player && this.s?.depth > 0 && this.inCanal() && this.player.hp < this.player.maxHp) return MSG.noRest;
    return baseRest.apply(this, args);
  };
  // - exploreStep and travelStep (auto-explore and travel, not the bot's own
  //   steps): once a level, before a path first takes you into a canal while
  //   you carry oil flasks, stop and say what a swim may cost (Playability P4).
  for (const [name, how] of [['exploreStep', 'Explore'], ['travelStep', 'Do the same']]) {
    const base = proto[name];
    proto[name] = function swimAsking(...args) {
      this._swimAsk = how;
      this._swimSaid = null;
      let r;
      try { r = base.apply(this, args); } finally { this._swimAsk = null; }
      if (this._swimSaid) { r = this._swimSaid; this._swimSaid = null; } // the stop says why, as a refusal does
      return r;
    };
  }
  const baseAlong = proto.stepAlong;
  proto.stepAlong = function stepAlongAskSwim(path) {
    const how = this._swimAsk, lv = this.level, s = this.s;
    if (how && lv?.canals && path?.length && !this.inCanal() && this.inCanal(path[0][0], path[0][1])) {
      const n = this.player.inv.find((it) => it.type === 'oil')?.qty || 0;
      if (n > 0 && !this.wornWith?.('swimmer') && !(s.swimAsked ||= {})[s.depth]) {
        s.swimAsked[s.depth] = true;
        this._swimSaid = MSG.askSwim(n, how);
        return false;
      }
    }
    return baseAlong.call(this, path);
  };
  const basePath = proto.pathTo;
  proto.pathTo = function pathToDryFirst(...args) {
    if (this.avoidWater || this.swimFree || !this.hasCanal() || this.inCanal()) return basePath.apply(this, args);
    this.avoidWater = true;
    let path;
    try { path = basePath.apply(this, args); } finally { this.avoidWater = false; }
    return path || basePath.apply(this, args);
  };
}

// The eight tiles round (x, y) and the tile itself, for a ripple.
function ring(x, y) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.push([x + dx, y + dy]);
  return out;
}
