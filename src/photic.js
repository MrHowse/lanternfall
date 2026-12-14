// Photic temperaments and habits: monsters with a relationship to light, plus
// appetites, hoards and grudges, so the dark stops being one army.
// An engine mixin (no DOM). Registered at the bottom of src/game.js; wired to
// the shared filters and events in src/packs/photic.js; numbers and words in
// src/data/photic.js.
//
// Temperaments (def.photic):
//   moth     goes for the brightest light it can see and circles it, distracted
//   shy      will not step into your light while you hold it at Open or brighter
//   eater    drinks light: set-down lanterns, gutterlights, moss
//   blind    notices you only close up, but runs at any sound
//   kindled  glows, and leaves a little light where it dies
// Habits (def.habits): eats [ids], fears ['fire'], hoards ['gold', 'lantern'].
// Grudges: a monster hurt by another monster fights it for a while.
//
// Runtime fields on a monster (all plain JSON): m.status.distracted, m.mothKey,
// m.mothT, m.mothCool, m.shyWait, m.shyBold, m.shyMet, m.heard {x,y,t},
// m.foe {id,t}, m.feeding, m.carrying ('lantern'), m.carryT, m.hoard,
// m.hoardRec, m.eatKey, m.eatT, m.eatCool, m.ph (what it is busy with, for the info panel).
import { idx, inside, randomFloor } from './mapgen.js';
import { T } from './tiles.js';
import { dist } from './fov.js';
import * as P from './data/photic.js';

const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const has = (list, v) => (Array.isArray(list) ? list.includes(v) : list === v);
const plural = (w) => (/(s|sh|ch|x|z)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's');
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
// Light an eater will go for, before you.
const EATS_KINDS = ['setLantern', 'gutter', 'cityLamp', 'lamp'];

export const photicMethods = {
  // ---------- the 'monsterAct' filter ----------
  // Returns true if a temperament or habit used the monster's turn.
  photicAct(m, info) {
    const d = this.mdef(m);
    if (!d || d.townsfolk || m.peaceful || m.disguised) return false;
    delete m.ph;
    if (m.feeding > 0) { m.feeding--; m.ph = 'feeding'; return true; }
    if (has(d.habits?.fears, P.FIRE_FEAR) && this.fearAct(m, info)) return true;
    if (m.foe && this.foeAct(m)) return true;
    if (m.carrying === 'lantern') return this.magpieRun(m, info);
    if (d.habits?.eats && this.preyAct(m, d, info)) return true;
    if (d.habits?.hoards && this.hoardAct(m, d, info)) return true;
    switch (d.photic) {
      case 'moth': if (this.mothAct(m, info)) return true; break;
      case 'shy': if (this.shyAct(m, d, info)) return true; break;
      case 'eater': if (this.eaterAct(m, info)) return true; break;
      case 'blind': if (this.blindAct(m, info)) return true; break;
      default: break;
    }
    if ((d.flee ?? 0) >= 1 && this.timidAct(m, info)) return true;
    return false;
  },

  // One monster hits another, with a line in the log if you can see it.
  monsterStrike(m, o) {
    const before = o.hp;
    this.attack(m, o);
    if (this.canSee(m) || this.canSee(o)) this.msg(`${this.name(m, true)} ${o.hp < before ? 'hits' : 'misses'} ${this.name(o)}.`, 'dim');
  },
  liveMonster(id) { return this.s.monsters.find((o) => o.id === id && o.hp > 0) || null; },

  // ---------- grudges ----------
  // Called from damage() whenever a monster is hurt. A monster hurt by another
  // monster turns on it; one hurt by you stops whatever it was busy with.
  photicHurt(target, source) {
    if (!target || target === this.player || !source || source === target) return;
    if (source === this.player) {
      if (target.status?.distracted) this.endMoth(target);
      delete target.feeding;
      return;
    }
    if (!this.s.monsters.includes(source) || source.hp <= 0) return;
    const td = this.mdef(target);
    if (!td || td.boss || td.townsfolk || target.peaceful) return;
    const fresh = target.foe?.id !== source.id;
    target.foe = { id: source.id, t: P.GRUDGE_TURNS };
    delete target.feeding;
    if (!fresh) return;
    const sd = this.mdef(source);
    if (this.canSee(target) || this.canSee(source)) {
      this.msg(P.PHOTIC_MSG.grudge(this.name(target, true), this.name(source)), 'info');
      this.callout?.(target.x, target.y, 'TURNED ON THE ' + sd.name.replace(/^the /i, '').toUpperCase(), '#ffb070', 2);
      this.discover?.('grudge');
    }
  },
  foeAct(m) {
    const f = m.foe, o = this.liveMonster(f.id);
    if (!o || --f.t < 0) { delete m.foe; return false; }
    m.ph = 'grudge';
    if (cheb(m, o) <= 1) { this.monsterStrike(m, o); return true; }
    if (dist(m.x, m.y, o.x, o.y) > 20 || !this.stepTo(m, o.x, o.y)) { delete m.foe; return false; }
    return true;
  },
  // A confused monster that stumbles into another one lashes out at it.
  // Called from monsterTurn in place of a random step. False: nowhere to go.
  confusedBump(m) {
    const lv = this.level, opts = [];
    for (const [dx, dy] of N8) {
      const x = m.x + dx, y = m.y + dy;
      if (!inside(lv, x, y)) continue;
      const o = this.monsterAt(x, y);
      if (o && o !== m && !this.harmless(o) && !o.disguised) opts.push([x, y, o]);
      else if (this.canStep(m, x, y)) opts.push([x, y, null]);
    }
    if (!opts.length) return false;
    const [x, y, o] = this.rng.pick(opts);
    if (o) this.monsterStrike(m, o);
    else this.moveMonster(m, x, y);
    return true;
  },

  // ---------- habits: fear of fire ----------
  // Is there fire at (x, y)? Burning ground (surfaceAt() says 'fire', when the
  // surfaces module is in) or the coals of a standing brazier.
  burningAt(x, y) {
    if (this.surfaceAt?.(x, y) === P.FIRE_FEAR) return true;
    const lv = this.level;
    return !!lv && inside(lv, x, y) && lv.tiles[idx(lv, x, y)] === T.BRAZIER;
  },
  // Is (x, y) on or beside fire?
  nearFire(x, y) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.burningAt(x + dx, y + dy)) return true;
    return false;
  },
  // The first step of the shortest walk for m to a cell beside you, keeping
  // off and away from fire the whole way (other monsters only block the first
  // step). null: no such walk; undefined: the search gave up (too far to say).
  fireRoute(m) {
    const lv = this.level, p = this.player, w = lv.w;
    const start = idx(lv, m.x, m.y), prev = new Map([[start, -1]]), q = [start];
    const near = new Map();
    const cool = (x, y, j) => { let v = near.get(j); if (v === undefined) { v = !this.nearFire(x, y); near.set(j, v); } return v; };
    for (let h = 0; h < q.length; h++) {
      if (h > P.FIRE_ROUTE_MAX) return undefined;
      const i = q[h], x = i % w, y = (i / w) | 0;
      if (i !== start && Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) === 1) {
        let c = i;
        while (prev.get(c) !== start) c = prev.get(c);
        return [c % w, (c / w) | 0];
      }
      for (const [dx, dy] of N8) {
        const nx = x + dx, ny = y + dy;
        if (!inside(lv, nx, ny)) continue;
        const j = ny * w + nx;
        if (prev.has(j) || (nx === p.x && ny === p.y)) continue;
        if (i === start ? !this.canStep(m, nx, ny) : !this.walkableAt(nx, ny, m)) continue;
        if (!cool(nx, ny, j)) continue;
        prev.set(j, i);
        q.push(j);
      }
    }
    return null;
  },
  // With fire about, a monster that fears it picks its own steps: never onto or
  // next to fire. Returns false when there is no fire nearby (or it can just
  // hit you), so it acts as usual. The first time a hunter you can see is held
  // back, the log says so (m.fireBalk, cleared once it is clear of fire).
  fearAct(m, info) {
    let fire = false;
    for (let dy = -P.FIRE_FEAR_RANGE; dy <= P.FIRE_FEAR_RANGE && !fire; dy++) for (let dx = -P.FIRE_FEAR_RANGE; dx <= P.FIRE_FEAR_RANGE; dx++) if (this.burningAt(m.x + dx, m.y + dy)) { fire = true; break; }
    if (!fire) { delete m.fireBalk; return false; }
    if (info.dd === 1 && m.hunting && !this.nearFire(m.x, m.y)) return false; // it can hit you from where it stands
    const lv = this.level, pm = this.playerMap, here = this.nearFire(m.x, m.y);
    const steps = [];
    for (const [dx, dy] of N8) {
      const x = m.x + dx, y = m.y + dy;
      if (inside(lv, x, y) && this.canStep(m, x, y) && !this.nearFire(x, y)) steps.push([x, y, pm ? pm[idx(lv, x, y)] : 0]);
    }
    m.ph = 'fire';
    if (!steps.length && here) {
      // Deep in it, with no clean step: head for the side with the least fire
      // about it (a burning tile counts heavily, so it leaves those first).
      const heat = (x, y) => { let n = this.burningAt(x, y) ? 9 : 0; for (let ey = -1; ey <= 1; ey++) for (let ex = -1; ex <= 1; ex++) if (this.burningAt(x + ex, y + ey)) n++; return n; };
      let best = null, bh = heat(m.x, m.y);
      for (const [dx, dy] of N8) {
        const x = m.x + dx, y = m.y + dy;
        if (!inside(lv, x, y) || !this.canStep(m, x, y)) continue;
        const h = heat(x, y);
        if (h < bh) { best = [x, y]; bh = h; }
      }
      // Nowhere cooler (a hall lined with braziers): it gets on with its life
      // rather than freezing in place and corking the corridor.
      if (!best) { delete m.ph; return false; }
      this.moveMonster(m, best[0], best[1]);
      return true;
    }
    // A hunter walks round the fire to you if it can; it balks (says so once)
    // only when the fire really stops it: the step it would take is beside fire,
    // or there is no way to you that keeps clear of it.
    let pick = null, balk = false;
    if (m.hunting) {
      const route = this.fireRoute(m);
      const mi = idx(lv, m.x, m.y), reachable = pm && pm[mi] >= 0;
      if (route) {
        pick = route;
        if (reachable) {
          let bestV = pm[mi], best = null;
          for (const [dx, dy] of N8) {
            const x = m.x + dx, y = m.y + dy;
            if (!inside(lv, x, y) || !this.canStep(m, x, y)) continue;
            const v = pm[idx(lv, x, y)];
            if (v >= 0 && v < bestV) { bestV = v; best = [x, y]; }
          }
          if (best && this.nearFire(best[0], best[1])) balk = true;
        }
      } else if (route === null) balk = !!reachable;
      else if (pm) pick = steps.filter((s) => s[2] >= 0 && s[2] < pm[mi]).sort((a, b) => a[2] - b[2])[0]; // too far to plan: edge closer
      if (!pick && here && steps.length) pick = steps.filter((s) => s[2] >= 0).sort((a, b) => a[2] - b[2])[0] || steps[0];
    } else if (here) pick = steps.sort((a, b) => b[2] - a[2])[0]; // get clear of it
    else if (this.rng.chance(0.25)) pick = this.rng.pick(steps);
    if (balk && !m.fireBalk && this.canSee(m)) {
      m.fireBalk = true;
      this.msg(P.PHOTIC_MSG.fireBalk(this.name(m, true)), 'info');
      this.callout?.(m.x, m.y, 'BALKS', '#ff9a4a', 1);
      this.discover?.('at-bay');
    }
    if (pick) this.moveMonster(m, pick[0], pick[1]);
    return true;
  },

  // ---------- habits: eating ----------
  // A monster that sees one of its prey closer than you goes for it instead.
  preyAct(m, d, info) {
    let best = null, bd = Infinity;
    for (const o of this.s.monsters) {
      if (o === m || o.hp <= 0 || o.disguised || !has(d.habits.eats, o.type)) continue;
      const od = dist(m.x, m.y, o.x, o.y);
      if (od > P.PREY_RANGE || od >= bd || (info.seesPlayer && od >= info.dd)) continue;
      if (od > 1 && !this.clearLine(m.x, m.y, o.x, o.y)) continue;
      best = o; bd = od;
    }
    if (!best) return false;
    if (m.preyId !== best.id) {
      m.preyId = best.id;
      if (info.seesPlayer && this.canSee(m)) this.msg(P.PHOTIC_MSG.preyHunt(this.name(m, true), this.name(best)), 'info');
    }
    m.ph = 'prey';
    if (bd <= 1) { this.monsterStrike(m, best); return true; }
    return this.stepTo(m, best.x, best.y);
  },

  // ---------- habits: hoarding ----------
  hoardAct(m, d, info) {
    const h = d.habits.hoards, p = this.player, l = p.lantern;
    // Your lantern, set down out of your sight, right beside a magpie.
    if (has(h, 'lantern') && l && !l.carriedBy && l.depth === this.s.depth && cheb(m, l) <= 1
      && !this.los?.[idx(this.level, m.x, m.y)] && this.rng.chance(P.MAGPIE_STEAL)) {
      this.stealLantern(m);
      return true;
    }
    // Loose coins first, if it isn't already after you.
    if (has(h, 'gold') && !m.hunting && !m.stolenGold) {
      let best = null, bd = Infinity;
      for (const it of this.s.items) {
        if (it.type !== 'gold') continue;
        const gd = dist(m.x, m.y, it.x, it.y);
        if (gd > P.MAGPIE_GOLD_RANGE || gd >= bd || (gd > 0 && !this.clearLine(m.x, m.y, it.x, it.y))) continue;
        best = it; bd = gd;
      }
      if (!best) return false;
      if (bd === 0) {
        this.s.items.splice(this.s.items.indexOf(best), 1);
        if (best.recovered) m.hoardRec = (m.hoardRec || 0) + best.qty; else m.hoard = (m.hoard || 0) + best.qty;
        if (this.canSee(m)) this.msg(P.PHOTIC_MSG.goldGrab(this.name(m, true)), 'warn');
        return true;
      }
      return this.stepTo(m, best.x, best.y);
    }
    return false;
  },
  stealLantern(m) {
    const p = this.player, l = p.lantern;
    p.lantern = { ...l, x: m.x, y: m.y, carriedBy: m.id };
    m.carrying = 'lantern';
    m.carryT = 0;
    m.hunting = false;
    delete m.investigate;
    this.msg(P.PHOTIC_MSG.steal, 'bad');
    this.interrupt = 'oil';
    this.callout?.(m.x, m.y, 'SNATCHED', '#ffd27a', 3);
    this.discover?.('magpie-lantern');
    this.lightDirty();
  },
  // A magpie with your lantern runs from you, and gives up on it in the end.
  magpieRun(m, info) {
    const p = this.player;
    if (p.lantern?.carriedBy !== m.id) { delete m.carrying; delete m.carryT; return false; } // it lost it somewhere (an older save's fall)
    m.ph = 'carrying';
    m.carryT = (m.carryT || 0) + 1;
    if (m.carryT >= P.MAGPIE_CARRY_TURNS) { this.dropLanternFar(m); return true; }
    if (info.dd <= 14 && this.stepAway(m)) { this.syncCarried(); return true; }
    if (info.dd === 1) return false; // cornered: it pecks
    if (this.rng.chance(0.5)) this.randomStep(m);
    this.syncCarried();
    return true;
  },
  // Keep a carried lantern where its carrier is.
  syncCarried() {
    const p = this.player, l = p.lantern;
    if (l && !l.carriedBy && l.depth === this.s.depth && this.level && inside(this.level, l.x, l.y) && this.level.tiles[idx(this.level, l.x, l.y)] === T.CHASM) { // an older save's lantern left on the chasm its magpie fell into
      const at = this.lanternDropNear(l.x, l.y); p.lantern = { ...l, x: at.x, y: at.y }; this.lightDirty(); return;
    }
    if (!l?.carriedBy || l.depth !== this.s.depth) return;
    const m = this.liveMonster(l.carriedBy);
    if (!m) { const at = this.lanternDropNear(l.x, l.y); this.dropLantern(at.x, at.y); return; } // never on the chasm it went into
    if (l.x !== m.x || l.y !== m.y) { l.x = m.x; l.y = m.y; this.lightDirty(); }
  },
  dropLantern(x, y) {
    const p = this.player, l = p.lantern;
    if (!l?.carriedBy) return;
    const m = this.s.monsters.find((o) => o.id === l.carriedBy);
    if (m) { delete m.carrying; delete m.carryT; }
    const { carriedBy, ...rest } = l;
    p.lantern = { ...rest, x, y };
    this.lightDirty();
  },
  // Somewhere a magpie may let go of your lantern: ordinary ground you can walk back
  // to, never umbral ground, a chasm, a canal or the inside of a sealed umbral room
  // (where the lantern's own light would keep the arch shut).
  lanternDropOk(x, y) {
    return this.umbralSolid ? this.umbralSolid(x, y) && this.walkableAt(x, y) && !this.inCanal?.(x, y) : this.walkableAt(x, y);
  },
  // The nearest cell to (x, y) a lantern may lie on (lanternDropOk), else anywhere that is.
  lanternDropNear(x, y) {
    if (this.lanternDropOk(x, y)) return { x, y };
    for (let r = 1; r <= 3; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && inside(this.level, nx, ny) && this.lanternDropOk(nx, ny)) return { x: nx, y: ny };
      }
    }
    return randomFloor(this.level, this.rng, (a, b) => this.lanternDropOk(a, b)) || { x, y };
  },
  // A magpie leaving the level (a fall, src/umbral.js) lets go of your lantern at the edge.
  magpieLetGo(m) {
    const p = this.player;
    if (m.carrying === 'lantern' && p.lantern?.carriedBy === m.id) {
      const at = this.lanternDropNear(m.x, m.y);
      this.dropLantern(at.x, at.y);
      this.msg(p.oil > 0 && !p.lantern.out ? P.PHOTIC_MSG.dropDead : P.PHOTIC_MSG.dropDeadDark, 'good');
    }
    delete m.carrying; delete m.carryT;
  },
  dropLanternFar(m) {
    const p = this.player, lv = this.level;
    const at = randomFloor(lv, this.rng, (x, y) => this.lanternDropOk(x, y) && dist(x, y, p.x, p.y) >= P.MAGPIE_DROP_FAR && !this.monsterAt(x, y)) || { x: m.x, y: m.y };
    this.dropLantern(at.x, at.y);
    this.msg(P.PHOTIC_MSG.dropFar, 'warn');
    this.interrupt = 'oil';
  },

  // The light sources and light map as monsters judge them this turn. Kept for
  // the turn (and while you stand still with the same dial): a moth or a shy
  // thing asks many times a turn, and a kindled thing moving a step mid-turn
  // doesn't change its mind.
  photicView() {
    const p = this.player, l = p.lantern, lv = this.level;
    const key = `${this.s.turn}|${this.s.depth}|${lv.version ?? 0}|${p.x},${p.y}|${p.dial}|${p.oil > 0}|${l ? `${l.x},${l.y},${l.dial},${!!l.out}` : '-'}`;
    const c = this._phView;
    if (c && c.lv === lv && c.key === key) return c;
    this._phView = { lv, key, srcs: this.lightSources(), map: this.lightMap() };
    return this._phView;
  },

  // ---------- moths ----------
  // The brightest light a moth can see: { x, y, r, kind, key } or null.
  mothLight(m) {
    const p = this.player;
    let best = null;
    for (const q of this.photicView().srcs) {
      if (q.kind === 'lantern' && !(p.dial >= 2)) continue; // a wick or a shutter doesn't draw it
      if (q.kind === 'kindled' && q.id === m.id) continue;
      if (!(q.r > 0)) continue;
      const qd = dist(m.x, m.y, q.x, q.y);
      if (qd > P.MOTH_RANGE) continue;
      if (qd > 2 && !this.clearLine(m.x, m.y, q.x, q.y)) continue;
      if (best && (q.r < best.r || (q.r === best.r && qd >= best.d))) continue;
      best = { x: q.x, y: q.y, r: q.r, kind: q.kind, d: qd, key: q.kind === 'lantern' ? 'lantern' : q.kind === 'setLantern' ? 'set' : q.kind === 'kindled' ? `k${q.id}` : `${q.kind}:${q.x},${q.y}` };
    }
    return best;
  },
  mothAct(m) {
    if ((m.mothCool || 0) > this.s.turn) return false;
    const src = this.mothLight(m);
    if (!src) { delete m.status.distracted; m.mothKey = null; return false; }
    if (src.key !== m.mothKey) { m.mothKey = src.key; m.mothT = 0; }
    const dd = cheb(m, src);
    if (dd <= P.MOTH_CIRCLE) {
      if ((m.mothT || 0) >= P.MOTH_MAX_TURNS) {
        this.endMoth(m);
        if (this.canSee(m)) this.msg(P.PHOTIC_MSG.mothDone(this.name(m, true)), 'warn');
        return false;
      }
      if (!m.mothT && this.canSee(m)) {
        this.msg(P.PHOTIC_MSG.mothCircle(this.name(m, true)), 'info');
        this.callout?.(m.x, m.y, 'DISTRACTED', '#f0e0b0', 1);
        this.discover?.('distracted');
      }
      m.mothT = (m.mothT || 0) + 1;
      m.status.distracted = 2;
      m.ph = 'circling';
      const opts = [];
      for (const [dx, dy] of N8) {
        const x = m.x + dx, y = m.y + dy, r = Math.max(Math.abs(x - src.x), Math.abs(y - src.y));
        if (r >= 1 && r <= P.MOTH_CIRCLE && this.canStep(m, x, y)) opts.push([x, y]);
      }
      if (opts.length) { const [x, y] = this.rng.pick(opts); this.moveMonster(m, x, y); }
      return true;
    }
    m.ph = 'circling';
    return this.stepTo(m, src.x, src.y);
  },
  // A moth done with a light (or struck while circling) attacks normally for a while.
  endMoth(m) {
    delete m.status.distracted;
    m.mothKey = null;
    m.mothT = 0;
    m.mothCool = this.s.turn + P.MOTH_COOL;
    m.asleep = false; m.hunting = true; m.lost = 0;
    m.target = { x: this.player.x, y: this.player.y };
  },

  // ---------- shy things ----------
  // Dark enough for a shy thing: not lit by any source, and not moss-lit.
  shyDark(x, y, map = this.photicView().map) {
    const lv = this.level, i = idx(lv, x, y);
    return map[i] !== 2 && !lv.lit[i];
  },
  // Your light keeps shy things off: the lantern in your hand, lit, at Open or Blaze.
  lightHeld() {
    const p = this.player;
    return p.dial >= 2 && p.oil > 0 && !p.lantern && !p.noLantern && !(this.s.depth === 0);
  },
  shyAct(m, d, info) {
    const p = this.player, lv = this.level;
    const veiled = this.veilShuttered();
    if (veiled && m.hunting && info.dd > P.VEIL_SHY_REACH) { m.hunting = false; m.target = null; }
    // A blaze close by sends it running.
    if (p.dial === 3 && this.lightHeld() && info.dd <= P.SHY_BLAZE_RANGE && !d.boss && !m.shyBold && info.inLos) {
      if (!m.status.afraid && this.canSee(m)) this.msg(P.PHOTIC_MSG.shyBlaze(this.name(m, true)), 'info');
      m.status.afraid = Math.max(m.status.afraid || 0, P.SHY_BLAZE_FLEE);
      m.asleep = false; m.hunting = true;
      return false; // the usual flight
    }
    if (!m.hunting) { m.shyWait = 0; m.shyBold = false; }
    if (!this.lightHeld()) return false; // dim, dry or set down: it comes
    if (m.shyBold) return false;
    const map = this.photicView().map;
    const dark = (x, y) => this.shyDark(x, y, map);
    const pm = this.playerMap;
    const here = pm ? pm[idx(lv, m.x, m.y)] : -1;
    const steps = [];
    for (const [dx, dy] of N8) {
      const x = m.x + dx, y = m.y + dy;
      if (inside(lv, x, y) && this.canStep(m, x, y) && dark(x, y)) steps.push([x, y, pm ? pm[idx(lv, x, y)] : 0]);
    }
    if (!m.hunting) {
      // Wandering or looking about: it goes where it likes, so long as it stays dark.
      const inv = m.investigate;
      if (inv) {
        if (dist(m.x, m.y, inv.x, inv.y) <= (inv.lantern ? 1 : 0) || !dark(inv.x, inv.y)) { if (--inv.t <= 0) delete m.investigate; }
        else {
          const best = steps.map(([x, y]) => [x, y, dist(x, y, inv.x, inv.y)]).sort((a, b) => a[2] - b[2])[0];
          if (best && best[2] < dist(m.x, m.y, inv.x, inv.y)) this.moveMonster(m, best[0], best[1]);
          else if (--inv.t <= 0) delete m.investigate;
        }
        return true;
      }
      if (!dark(m.x, m.y) && steps.length) { const s = steps.sort((a, b) => b[2] - a[2])[0]; this.moveMonster(m, s[0], s[1]); return true; }
      if (this.rng.chance(0.25) && steps.length) { const [x, y] = this.rng.pick(steps); this.moveMonster(m, x, y); }
      return true;
    }
    // Hunting you, at the edge of your light.
    if (info.dd <= 1) {
      // Cornered (right beside you with no dark way out): it fights.
      if (!steps.length) { m.shyBold = true; return false; }
      const s = steps.sort((a, b) => b[2] - a[2])[0];
      this.moveMonster(m, s[0], s[1]);
      m.ph = 'waiting';
      return true;
    }
    m.shyWait = (m.shyWait || 0) + 1;
    if (m.shyWait > P.SHY_PATIENCE) {
      m.shyBold = true;
      if (this.canSee(m) || info.dd <= 8) {
        this.msg(this.canSee(m) ? P.PHOTIC_MSG.shyPatience(this.name(m, true)) : 'Something out in the dark loses patience.', 'warn');
        this.callout?.(m.x, m.y, 'LOST PATIENCE', '#ff8a6a', 2);
        this.interrupt = 'monster';
      }
      return false;
    }
    if (m.shyWait === 3 && this.canSee(m)) this.discover?.('shy-wait');
    m.ph = 'waiting';
    // Spitters and singers still use their range from the dark.
    if (d.ranged && !m.status.dazzled && info.seesPlayer && info.dd <= d.ranged.range && this.rng.chance(d.ranged.chance) && this.clearShot(m, p)) {
      this.shoot(m, p, d.ranged);
      return true;
    }
    if (!dark(m.x, m.y)) {
      // Caught in the light: back out of it.
      const s = steps.sort((a, b) => b[2] - a[2])[0];
      if (s) this.moveMonster(m, s[0], s[1]); else this.stepAway(m);
      return true;
    }
    const closer = steps.filter((s) => s[2] >= 0 && s[2] < here).sort((a, b) => a[2] - b[2])[0];
    if (closer) { this.moveMonster(m, closer[0], closer[1]); return true; }
    if (!m.shyMet && info.dd <= 10) {
      m.shyMet = true;
      if (this.canSee(m)) this.msg(P.PHOTIC_MSG.shyEdge(this.name(m, true)), 'warn');
      else if (info.inLos) this.msg(P.PHOTIC_MSG.shyEdgeUnseen, 'warn');
    }
    return true;
  },

  // ---------- eaters ----------
  eaterAct(m) {
    const p = this.player;
    if ((m.eatCool || 0) > this.s.turn) return false;
    let best = null;
    for (const q of this.photicView().srcs) {
      if (!EATS_KINDS.includes(q.kind)) continue;
      // A lantern in a magpie's claws is not on the floor; a 'gutter' light that is not
      // an actual gutterlight (a burning monster, say) is not something to sit and drink.
      if (q.kind === 'setLantern' && p.lantern?.carriedBy) continue;
      if (q.kind === 'gutter' && !this.gutterAt?.(q.x, q.y)) continue;
      const qd = dist(m.x, m.y, q.x, q.y);
      const key = `${q.kind}:${q.x},${q.y}`;
      if (qd > P.EATER_RANGE || (best && qd >= best.d)) continue;
      if (qd > 1 && key !== m.eatKey && !this.clearLine(m.x, m.y, q.x, q.y)) continue;
      best = { ...q, d: qd, key };
    }
    if (!best) { m.eatKey = null; return false; }
    if (best.key !== m.eatKey) { m.eatKey = best.key; m.eatT = 0; }
    if (best.d > 1) { m.ph = 'drinking'; return this.stepTo(m, best.x, best.y); }
    m.ph = 'drinking';
    m.eatT = (m.eatT || 0) + 1;
    if (best.kind === 'setLantern' && p.lantern && !p.lantern.carriedBy && p.oil > 0) {
      const before = p.oil;
      p.oil = Math.max(0, p.oil - P.EATER_DRAIN);
      this.fx.push({ t: 'drain', x: best.x, y: best.y });
      if (m.eatT === 1 || m.eatT % 6 === 0) {
        this.msg(this.vis?.[idx(this.level, m.x, m.y)] && this.canSee(m) ? P.PHOTIC_MSG.eaterDrinks(this.name(m, true)) : P.PHOTIC_MSG.eaterDrinksUnseen, 'bad');
        this.interrupt = 'oil';
      }
      if (p.oil <= 0 && before > 0) { p.lantern.out = true; this.msg('Your lantern gutters out where you left it.', 'bad'); this.lightDirty(); }
      return true;
    }
    if (best.kind === 'setLantern') return false; // dry or stolen: nothing to drink
    // Anything else (a gutterlight, a lamp): it hunches over it a while.
    if (m.eatT === 1 && this.canSee(m)) this.msg((best.kind === 'cityLamp' || best.kind === 'lamp' ? P.PHOTIC_MSG.eaterLamp : P.PHOTIC_MSG.eaterGutter)(this.name(m, true)), 'info');
    if (m.eatT > P.EATER_LINGER) { m.eatCool = this.s.turn + P.EATER_COOL; m.eatKey = null; }
    return true;
  },
  // 'moved': an eater withers the moss it crosses.
  photicMoved(who) {
    if (!who || who === this.player) return;
    const d = this.mdef(who), lv = this.level;
    if (d?.photic === 'eater' && lv && inside(lv, who.x, who.y)) {
      const i = idx(lv, who.x, who.y), l = lv.lamp;
      // A lit lamp's ring is lasting light: an eater drinking there cannot put it out.
      const ring = this.lampSheltered?.(who.x, who.y) && this.ringLine?.(l.x, l.y, who.x, who.y);
      if (lv.lit[i] && !ring) {
        lv.lit[i] = 0;
        this.lightDirty();
        if (!lv.mossDimmed && this.vis?.[i]) { lv.mossDimmed = true; this.msg(P.PHOTIC_MSG.eaterMoss, 'info'); }
      }
    }
    if (who.carrying === 'lantern') this.syncCarried();
  },

  // ---------- blind hunters ----------
  // 'noise': anything blind that hears it goes straight for the sound.
  photicHear(x, y, r) {
    for (const m of this.s.monsters) {
      if (m.hp <= 0 || m.asleep || m.disguised || m.peaceful || this.mdef(m)?.photic !== 'blind') continue;
      if (dist(m.x, m.y, x, y) > r) continue;
      const fresh = !m.heard;
      m.heard = { x, y, t: P.BLIND_HEAR_TURNS };
      m.hunting = true; m.lost = 0; m.target = { x, y };
      delete m.investigate;
      if (fresh && this.canSee(m)) this.msg(P.PHOTIC_MSG.heard(this.name(m, true)), 'warn');
    }
  },
  blindAct(m, info) {
    if (m.investigate?.lantern) delete m.investigate; // it can't see your lantern
    if (info.seesPlayer) { delete m.heard; return false; }
    const h = m.heard;
    if (!h) return false;
    m.ph = 'listening';
    if (--h.t <= 0) { delete m.heard; m.hunting = false; m.target = null; return true; }
    if (m.x === h.x && m.y === h.y) { if (this.rng.chance(0.4)) this.randomStep(m); return true; }
    if (!this.stepTo(m, h.x, h.y)) h.t -= 2;
    return true;
  },

  // ---------- timid things (flee >= 1) ----------
  timidAct(m, info) {
    if (!info.inLos || info.dd > P.TIMID_RANGE) return false;
    m.asleep = false;
    m.hunting = false;
    m.ph = 'fleeing';
    if (this.stepAway(m)) return true;
    if (info.dd > 1) return true;
    m.hunting = true; // cornered beside you: it bites (monsterTurn's fleeing blow needs hunting)
    return false;
  },

  // ---------- kindled things and light ----------
  // 'lightSources': kindled monsters glow. (A magpie with your lantern moves the
  // set-down lantern itself, so lantern.js already lights round it.)
  photicLights(list) {
    for (const m of this.s.monsters || []) {
      if (m.hp > 0 && !m.disguised && this.mdef(m)?.photic === 'kindled') list.push({ x: m.x, y: m.y, r: P.KINDLED_RADIUS, kind: 'kindled', id: m.id });
    }
    return list;
  },
  // The Abbess: near her your light shrinks. Called from stats() with the lantern's part.
  photicStats(L) {
    if (!L.lit || !this.level) return;
    if (this.abbessNear()) L.light = Math.min(L.light, P.ABBESS_CAP);
  },
  abbessNear() {
    const p = this.player, reg = this.reg;
    // stats() asks this often: keep the set of light-shrinking kinds on the registry.
    const kinds = (reg._antiLight ||= new Set(reg.monsters.filter((d) => d.antiLight).map((d) => d.id)));
    if (!kinds.size) return null;
    for (const m of this.s.monsters || []) {
      if (m.hp > 0 && kinds.has(m.type) && cheb(m, p) <= P.ABBESS_RANGE) return m;
    }
    return null;
  },

  // ---------- the Abbess's veil ----------
  veilWorn() {
    const c = this.equipped('charm');
    return !!c && !!this.idef(c)?.veil;
  },
  // Wearing the veil with no lantern of yours burning anywhere: shuttered or dry in
  // your hand, or no lantern at all. A lantern set down (or stolen) that still burns counts as burning.
  veilShuttered() {
    const p = this.player;
    if (!this.veilWorn()) return false;
    if (p.noLantern) return true;
    if (p.lantern) return !(p.lantern.dial > 0 && p.oil > 0 && !p.lantern.out);
    return !(p.dial > 0) || p.oil <= 0;
  },
  // 'playerDamage': the veil turns blows aside while you are dark.
  veilArmour(n, target, kind, source) {
    if (target !== this.player || !source || (kind !== 'melee' && kind !== 'ranged') || !this.veilShuttered()) return n;
    const ac = Math.floor(this.player.level / P.VEIL_LEVELS);
    return ac > 0 ? Math.max(0, n - this.rng.int(0, ac)) : n;
  },

  // ---------- the 'notice' filter ----------
  photicNotice(range, m) {
    const d = this.mdef(m);
    if (d?.photic === 'blind') return P.BLIND_NOTICE;
    if (d?.photic === 'shy' && this.veilShuttered()) return Math.min(range, P.VEIL_SHY_REACH);
    return range;
  },
  // 'meleeDamage': a circling moth is wide open.
  photicMelee(n, att, def) {
    return att === this.player && def?.status?.distracted ? Math.round(n * P.MOTH_DMG_MULT) : n;
  },

  // ---------- events ----------
  photicKill(m, source) {
    const d = this.mdef(m), p = this.player;
    if (!d) return;
    if (m.carrying === 'lantern' && p.lantern?.carriedBy === m.id) {
      this.dropLantern(m.x, m.y);
      this.msg(p.oil > 0 && !p.lantern.out ? P.PHOTIC_MSG.dropDead : P.PHOTIC_MSG.dropDeadDark, 'good');
    }
    if (m.hoard || m.hoardRec) {
      if (m.hoard) this.s.items.push(this.makeItem('gold', { x: m.x, y: m.y, qty: m.hoard }));
      if (m.hoardRec) this.s.items.push(this.makeItem('gold', { x: m.x, y: m.y, qty: m.hoardRec, recovered: true }));
      m.hoard = 0; m.hoardRec = 0;
      if (this.canSee(m) || this.vis?.[idx(this.level, m.x, m.y)]) this.msg(P.PHOTIC_MSG.nest, 'loot');
    }
    if (d.photic === 'kindled' && !d.deathLight) {
      this.lightArea(m.x, m.y, P.KINDLED_DEATH_LIGHT);
      this.fx.push({ t: 'kindle', x: m.x, y: m.y });
      this.lightDirty();
    }
    if (source && source !== p && source.hp > 0 && has(this.mdef(source)?.habits?.eats, m.type)) {
      source.feeding = P.FEED_TURNS;
      delete source.preyId;
      if (this.canSee(source)) {
        this.msg(P.PHOTIC_MSG.feeding(this.name(source, true)), 'info');
        this.callout?.(source.x, source.y, 'FEEDING', '#d8a080', 1);
      }
    }
  },
  photicTurn() {
    const s = this.s, p = this.player;
    if (!s.depth || !this.level) return;
    this.syncCarried();
    // A unique's kin forget their quarrels with one another when it is near.
    for (const u of s.monsters) {
      const ud = u.hp > 0 && this.mdef(u);
      if (!ud?.unique || !ud.escort || u.asleep) continue;
      const kin = new Set([u.type, ...ud.escort.map((e) => e.id)]);
      for (const o of s.monsters) {
        if (!o.foe || o.hp <= 0 || !kin.has(o.type) || cheb(o, u) > P.RALLY_RANGE) continue;
        const f = this.liveMonster(o.foe.id);
        if (!f || kin.has(f.type)) delete o.foe;
      }
    }
    // The Abbess shrinks your light: say so when it starts.
    const near = !!this.abbessNear() && p.dial > 0 && !p.lantern;
    if (near && !p.abbessDim) { this.msg(P.PHOTIC_MSG.abbessDim, 'warn'); this.lightDirty(); }
    if (near !== !!p.abbessDim) this.lightDirty();
    p.abbessDim = near;
  },
  // Going off a level while a magpie has your lantern: it lets go of it there.
  photicLeave(depth) {
    const l = this.player.lantern;
    if (!l?.carriedBy || l.depth !== depth) return;
    const m = this.liveMonster(l.carriedBy);
    const lv = this.level;
    const at = (lv && randomFloor(lv, this.rng, (x, y) => this.lanternDropOk(x, y) && !this.monsterAt(x, y))) || (m ? { x: m.x, y: m.y } : { x: l.x, y: l.y });
    this.dropLantern(at.x, at.y);
  },

  // ---------- describing ----------
  // Extra fields for describeMonster: the Habits line, the photic icon and, when
  // a habit has the monster busy, its state.
  photicInfo(m) {
    const d = this.mdef(m);
    if (!d) return {};
    const parts = [];
    if (d.photic && P.PHOTIC_TEXT[d.photic]) parts.push(P.PHOTIC_TEXT[d.photic]);
    const eats = (Array.isArray(d.habits?.eats) ? d.habits.eats : []).map((id) => this.reg.monster[id]).filter(Boolean);
    if (eats.length) parts.push(`Hunts ${andList([...new Set(eats.map((x) => plural(x.name.split(' ').pop())))])}.`);
    if (has(d.habits?.fears, 'fire')) parts.push(P.FEARS_FIRE_TEXT);
    if (has(d.habits?.fears, 'light')) parts.push('Fears light.');
    if (has(d.habits?.hoards, 'gold')) parts.push('Hoards gold.');
    if (has(d.habits?.hoards, 'lantern')) parts.push('Covets lanterns.');
    if (d.antiLight) parts.push('Your light shrinks near her.');
    if ((d.flee ?? 0) >= 1) parts.push('Keeps away from you.');
    const out = {};
    if (parts.length) out.habits = parts.join(' ');
    const icon = d.photic && P.PHOTIC_ICON[d.photic];
    if (icon) { out.photicIcon = icon[0]; out.photicColour = icon[1]; out.photicLabel = icon[2]; }
    if (!m.asleep) {
      let st = null, long = null;
      if (m.carrying === 'lantern') st = P.STATE_TEXT.carrying;
      else if (m.feeding > 0) st = P.STATE_TEXT.feeding;
      else if (m.foe && this.liveMonster(m.foe.id)) { st = P.STATE_TEXT.fighting; long = `fighting ${this.name(this.liveMonster(m.foe.id))}`; }
      else if (m.status?.distracted) st = P.STATE_TEXT.circling;
      else if (m.ph && P.STATE_TEXT[m.ph]) st = P.STATE_TEXT[m.ph];
      if (st) { out.state = st; out.stateLong = long || P.STATE_LONG[st] || st; }
    }
    return out;
  },
};
