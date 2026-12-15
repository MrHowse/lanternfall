// Monster abilities: plain data fields on a monster definition that this module
// brings to life. Mixed into Game.prototype (see the bottom of game.js), so
// inside these methods `this` is the game. game.js calls three small hooks:
//   abilityAct(m, info)     each turn the monster is awake (before its own act);
//                           returns true if the ability used the turn
//   abilityHit(m, dmg)      after it hits you in melee
//   abilityDeath(m, source) when it dies
// and shotHit(m, target, r) after one of its ranged attacks hits.
//
// Fields (see MODDING.md, "Monster abilities"):
//   steal: { gold: n }      a hit snatches up to n gold (plus 4 a depth), then it flees;
//                           killing it drops what it took
//   leech: f                heals itself by f times the damage its bites do
//   burst: { r, dmg, kind, status, turns, colour, msg }
//                           bursts when it dies, hurting everything within r tiles
//   blink: chance           when you get next to it, it may vanish to a spot 4-7 tiles away
//   snuff: n                its touch shutters your lantern and spills n oil
//   deathLight: r           lights the ground within r tiles for good when it dies
//   ranged.drainOil         a ranged hit spills this much oil from your lantern
import { randomFloor } from './mapgen.js';
import { dist } from './fov.js';

export const bestiaryMethods = {
  abilityAct(m, c) {
    const d = this.mdef(m);
    if (d.blink && c.dd <= 1 && m.hunting && !m.status.afraid && this.rng.chance(d.blink)) {
      const p = this.player;
      const at = randomFloor(this.level, this.rng, (x, y) => {
        const r = dist(x, y, p.x, p.y);
        return r >= 4 && r <= 7 && dist(x, y, m.x, m.y) <= 9 && this.isFree(x, y, m) && !this.trapAt(x, y);
      });
      if (!at) return false;
      if (this.canSee(m)) this.msg(`${this.name(m, true)} folds into the dark and is somewhere else.`, 'warn');
      this.fx.push({ t: 'blink', id: m.id, from: [m.x, m.y], to: [at.x, at.y] });
      m.x = at.x; m.y = at.y;
      return true;
    }
    // A thief with full pockets keeps running.
    if (d.steal && m.stolenGold && c.dd <= 10) { if (this.stepAway(m)) return true; }
    return false;
  },

  abilityHit(m, dmg) {
    const d = this.mdef(m), p = this.player;
    if (d.leech && m.hp < m.maxHp) {
      const n = Math.max(1, Math.round(dmg * d.leech));
      m.hp = Math.min(m.maxHp, m.hp + n);
      if (this.canSee(m)) this.msg(`${this.name(m, true)} swells as it feeds.`, 'bad');
    }
    if (d.steal?.gold && (p.gold || 0) > 0 && !m.stolenGold) {
      const n = Math.min(p.gold, d.steal.gold + this.s.depth * 4);
      p.gold -= n;
      m.stolenGold = n;
      m.status.afraid = 60;
      this.msg(`${this.name(m, true)} snatches ${n} gold from your purse and makes off with it!`, 'bad');
      this.interrupt = 'hurt';
    }
    if (d.snuff && this.onDawnRoad?.()) this.roadSnuff?.(m); // the Dawnstone cannot be put out (src/dawnroad.js)
    else if (d.snuff && p.lanternOn && p.oil > 0 && !this.ask?.('snuffFails', false, m)) {
      const before = p.oil;
      p.oil = Math.max(0, p.oil - d.snuff);
      p.lanternOn = false;
      p.restDim = false;
      this.msg(`${this.name(m, true)} lays a cold hand over your lantern. The flame shrinks to nothing. (Press f to open it again.)`, 'bad');
      this.oilGone?.(before, 'It takes {n} oil with it.');
      this.fx.push({ t: 'drain', x: p.x, y: p.y });
      this.interrupt = 'oil';
    }
  },

  shotHit(m, target, r) {
    if (r.drainOil && target === this.player && target.hp > 0 && target.oil > 0) {
      const before = target.oil;
      target.oil = Math.max(0, target.oil - r.drainOil * (1 - (this.trait('drainResist') || 0)));
      this.oilGone(before, 'Soot clogs your lantern, and the flame gutters ({n} oil).');
      this.fx.push({ t: 'drain', x: target.x, y: target.y });
    }
  },

  abilityDeath(m, source) {
    const d = this.mdef(m);
    // (Mother Wick keeps stolen oil in m.stolen; a thief's gold lives in its own field.)
    if (d.steal?.gold && m.stolenGold) {
      // Marked as recovered, so picking it up again does not count as gold found.
      this.s.items.push(this.makeItem('gold', { x: m.x, y: m.y, qty: m.stolenGold, recovered: true }));
      m.stolenGold = 0;
    }
    if (d.deathLight) {
      this.lightArea(m.x, m.y, d.deathLight);
      if (this.canSee(m)) this.msg('Its glow soaks into the stones around it and stays.', 'info');
    }
    if (d.burst) {
      const b = d.burst;
      // Named only in sight, as die() names a death; close by out of sight it is heard.
      if (this.hush !== m && this.canSee(m)) this.msg(b.msg || `${this.name(m, true)} bursts!`, 'warn');
      else if (this.hush !== m && dist(m.x, m.y, this.player.x, this.player.y) <= 3) this.msg('Something bursts nearby.', 'warn');
      this.splash(m.x, m.y, b.r ?? 1, (t) => {
        if (t === m || t.hp <= 0) return;
        // Bursts the player set off count as theirs (experience, kills).
        this.damage(t, this.rng.roll(b.dmg || '1d4'), b.kind || 'burst', t === this.player ? m : source === this.player ? this.player : null);
        if (t.hp > 0 && b.status && this.addStatus(t, b.status, b.turns || 4)) {
          if (t === this.player) this.msg(this.statusMsg(b.status), 'bad');
          else if (b.status === 'poison' && source === this.player) t.poisonYours = true; // and the poison it leaves
        }
      }, b.colour || '#c8e070');
    }
  },
};
