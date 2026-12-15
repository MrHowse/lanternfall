// Weapon arts: Shove and Hook (roadmap group 4, item 3). Mixed into
// Game.prototype (bottom of game.js); no DOM here. The data (which art, the
// damage numbers) is in src/data/arts.js and the weapons' `art` field in
// src/data/items.js; the pack that wires it up is src/packs/arts.js.
//
// Both act on the 'hit' event, after your blow has landed:
//   Shove (the mace 35%, the great hammer 60%): the foe is knocked one step
//     straight back from you. What is behind it decides the rest:
//       a wall, or anything solid       it slams into it: SHOVE.wall damage ('slammed')
//       another monster                 both take SHOVE.collide damage ('collided')
//       a chasm                         it drops to the next depth, the normal
//                                       one-depth fall (fallTo) ('dropped')
//       burning ground, or a brazier    it catches fire
//       oil                             it slides SHOVE.slide steps further
//       open floor                      it staggers back a step
//     A foe that cannot stand behind (water it cannot swim, say) keeps its feet.
//   Hook (the lamphook): the weapon reaches HOOK.reach tiles. Press v to strike
//     a foe two tiles off with nothing between you; a hit pulls it a step towards
//     you, over whatever lies between ('hooked').
// Bosses, and monsters with `steady: true`, are never moved.
import { T, TILE, walkable } from './tiles.js';
import { tileAt } from './mapgen.js';
import { line, dist } from './fov.js';
import { ARTS, SHOVE, HOOK } from './data/arts.js';
import { FIRE } from './data/surfaces.js';

export const artMethods = {
  // The art of the weapon you wield (its `art` field), or null.
  weaponArt(w = this.equipped('weapon')) {
    const a = w && this.idef(w)?.art;
    return a && ARTS[a.kind] ? a : null;
  },
  // The words for a weapon's art (pack, shop, tooltip), or ''.
  artText(def) {
    const a = def?.art, k = a && ARTS[a.kind];
    return k ? k.text(a) : '';
  },
  // Too heavy, or too set in its ways, for any art to move.
  artSteady(m) {
    const d = this.mdef(m);
    return !!(d?.boss || d?.steady);
  },

  // The 'hit' event (src/packs/arts.js): att landed a blow on def for dmg.
  artHit(att, def, dmg) {
    const p = this.player;
    if (att !== p || !def || def === p || def.hp <= 0 || def.fell || this.s.over) return;
    const a = this.weaponArt();
    if (!a) return;
    if (a.kind === 'shove') {
      if (dmg > 0 && this.rng.chance(a.chance ?? 1)) this.shove(def, Math.sign(def.x - p.x), Math.sign(def.y - p.y));
    } else if (a.kind === 'hook') {
      if (dist(def.x, def.y, p.x, p.y) >= 2) this.hookPull(def);
    }
  },

  // ---------- Shove ----------
  // Knock m one step along (dx, dy). Returns what happened: 'moved', 'slammed',
  // 'collided', 'dropped', 'held' (kept its feet) or 'steady' (did not budge).
  shove(m, dx, dy, slid = 0) {
    if ((!dx && !dy) || m.hp <= 0) return 'held';
    const p = this.player, seen = this.canSee(m), who = this.cap(this.name(m, true));
    if (this.artSteady(m)) {
      if (seen && !slid) this.msg(`${who} does not budge.`, 'dim');
      return 'steady';
    }
    const lv = this.level, x = m.x + dx, y = m.y + dy, t = tileAt(lv, x, y);
    const other = this.monsterAt(x, y);
    // Into another monster: they both find out what the other weighs.
    if (other && other !== m && other.hp > 0) {
      const a = this.rng.roll(SHOVE.collide), b = this.rng.roll(SHOVE.collide);
      this.fx.push({ t: 'shove', kind: 'collide', x, y, from: [m.x, m.y] });
      if (seen || this.canSee(other)) {
        this.msg(`${who} is knocked into ${this.name(other)}. They collided hard.`, 'hit');
        this.discover?.('collided');
      }
      this.damage(m, a, 'melee', p);
      if (other.hp > 0) this.damage(other, b, 'melee', p);
      return 'collided';
    }
    if (x === p.x && y === p.y) return 'held';
    // Over the edge: the normal one-depth fall.
    if (t === T.CHASM) {
      this.fx.push({ t: 'shove', kind: 'drop', x, y, from: [m.x, m.y] });
      if (seen) this.msg(`${who} staggers back over the edge.`, 'hit');
      this.moveMonster(m, x, y);
      if (this.fallTo(m, 'shove')) {
        if (seen) this.discover?.('dropped');
        return 'dropped';
      }
      return 'moved';
    }
    // Into a wall, a closed door or anything solid: the wall wins.
    if (!TILE[t]?.walk || t === T.DOOR) {
      const n = this.rng.roll(SHOVE.wall);
      this.fx.push({ t: 'shove', kind: 'slam', x: m.x, y: m.y, to: [x, y] });
      if (seen) {
        this.msg(`${who} is slammed into the ${TILE[t]?.name || 'wall'}.`, 'hit');
        this.discover?.('slammed');
      }
      this.damage(m, n, 'melee', p);
      // A brazier is fire: whatever is thrown against it catches.
      if (t === T.BRAZIER && m.hp > 0 && this.addStatus(m, 'burning', FIRE.burning) && seen) this.msg(`${who} catches fire on the coals.`, 'hit');
      return 'slammed';
    }
    // Ground it will not stand on (deep water it cannot swim, say): it keeps its feet.
    if (!this.walkableAt(x, y, m) || !walkable(t)) {
      if (seen && !slid) this.msg(`${who} reels, but keeps its feet.`, 'dim');
      return 'held';
    }
    this.fx.push({ t: 'shove', kind: 'knock', x, y, from: [m.x, m.y] });
    if (seen && !slid) this.msg(`${who} is knocked back.`, 'hit');
    this.moveMonster(m, x, y);
    this.artLanded(m, seen);
    // Oil underfoot: it slides on.
    const sf = this.surfaceAt?.(m.x, m.y);
    if (sf === 'oil' && slid < (SHOVE.slide | 0) && m.hp > 0 && !m.fell) {
      if (seen) this.msg(`${who} slides on the oil.`, 'hit');
      const r = this.shove(m, dx, dy, slid + 1);
      return r === 'held' || r === 'steady' ? 'moved' : r;
    }
    return 'moved';
  },
  // A foe an art has just put down on (m.x, m.y): fire catches it.
  artLanded(m, seen) {
    if (m.hp <= 0 || m.fell || this.surfaceAt?.(m.x, m.y) !== 'fire') return;
    if (this.addStatus(m, 'burning', FIRE.burning) && seen) this.msg(`${this.cap(this.name(m, true))} lands in the flames and catches.`, 'hit');
  },

  // ---------- Hook ----------
  // How far the weapon you wield reaches with v (0 if it has no hook).
  hookReach() {
    const a = this.weaponArt();
    return a?.kind === 'hook' ? a.reach ?? HOOK.reach : 0;
  },
  // The cells from you to (tx, ty) for a hook, if it can reach: a monster at
  // two (up to the reach) tiles, with only open, empty, see-through ground
  // between. Returns { path, target } or { path, why } when it cannot. `known`
  // (the aim): only a creature you know is there (aimKnows) blocks the way.
  hookPath(tx, ty, known = false) {
    const p = this.player, lv = this.level, reach = this.hookReach();
    const path = [];
    if (!reach) return { path, why: 'You need to wield a lamphook (or another hooked weapon) to reach with v.' };
    const d = dist(tx, ty, p.x, p.y);
    if (d < 2) return { path, why: d ? 'That is close enough to hit (move into it).' : 'Aim at something two tiles away.' };
    if (d > reach) return { path, why: `Your hook reaches ${reach} tiles.` };
    for (const [x, y] of line(p.x, p.y, tx, ty)) {
      path.push([x, y]);
      if (x === tx && y === ty) break;
      const t = tileAt(lv, x, y);
      if (!TILE[t]?.walk || !TILE[t]?.see || t === T.DOOR || this.umbralBlocksShot?.(x, y)) return { path, why: 'Something is in the way.' };
      const o = this.monsterAt(x, y);
      if (o && (!known || this.aimKnows(o))) return { path, why: 'Something is in the way.', blocker: o };
    }
    const m = this.monsterAt(tx, ty);
    if (!m || !this.canSee(m) || m.disguised) return { path, why: 'There is nothing there to hook.' };
    return { path, target: m };
  },
  // Strike with the hook at (tx, ty) (key v). Spends a turn. Returns false (no
  // time) when it cannot reach.
  hookAt(tx, ty) {
    const k = this.hookPath(tx, ty, true); // a refusal for nothing goes by what you know
    if (!k.target) { this.msg(k.why, 'dim'); return false; }
    if (this.spareFolk(k.target, 'You lower the hook.')) return false;
    const { target, blocker } = this.hookPath(tx, ty);
    // Something you did not know of stands in the way: the swing is spent on it (as Flicker's).
    if (!target) {
      return this.act(() => {
        if (blocker) this.fx.push({ t: 'hook', x: blocker.x, y: blocker.y, from: [this.player.x, this.player.y] });
        if (blocker?.disguised) this.revealMimic(blocker);
        else this.msg('Your hook catches on something.', 'dim');
        return true;
      });
    }
    return this.act(() => { this.attack(this.player, target); return true; });
  },
  // A hooked hit at reach: pull the foe one step towards you.
  hookPull(m) {
    const p = this.player, seen = this.canSee(m), who = this.cap(this.name(m, true));
    // The cell before m on the line from you: the same cells hookPath checked
    // (lines are not symmetric, so walking it back from m could pick another).
    const ln = line(p.x, p.y, m.x, m.y);
    const [x, y] = ln.length >= 2 ? ln[ln.length - 2] : [];
    this.fx.push({ t: 'hook', x: m.x, y: m.y, from: [p.x, p.y] });
    if (this.artSteady(m)) { if (seen) this.msg(`The hook bites, but ${this.name(m)} does not budge.`, 'dim'); return false; }
    if (x == null || (x === p.x && y === p.y) || this.monsterAt(x, y) || !this.walkableAt(x, y, m) || tileAt(this.level, x, y) === T.DOOR || tileAt(this.level, x, y) === T.CHASM) {
      if (seen) this.msg(`The hook bites, but ${this.name(m)} will not come.`, 'dim');
      return false;
    }
    if (seen) this.msg(`You hooked ${this.name(m)} and haul it in.`, 'hit');
    this.moveMonster(m, x, y);
    this.discover?.('hooked');
    this.artLanded(m, seen);
    return true;
  },
};
