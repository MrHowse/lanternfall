// Shooting: slings, bows and crossbows. A launcher is a weapon you wield (so it
// takes the weapon slot: you trade a good melee weapon for reach), and its
// ammunition is a stack in your pack. Mixed into Game.prototype (see the bottom
// of game.js), so inside these methods `this` is the game.
//
// Item fields (see src/data/items.js and MODDING.md, "Launchers and ammunition"):
//   launcher def: launcher (ammo kind it shoots), range, shotBonus, reload, oilShot
//   ammo def:     kind 'ammo', ammo (its kind), dmg, recover, fire, bundle
// Run state: player.quiver (the id of the ammo stack to shoot first), optional.
import { T, walkable } from './tiles.js';
import { tileAt } from './mapgen.js';
import { line, dist } from './fov.js';
import { ARMS_TEXT } from './data/arms.js';

// What each kind of ammunition is called, in the plural.
export const AMMO_NAMES = { stone: 'sling stones', arrow: 'arrows', bolt: 'crossbow bolts' };
const LAUNCHER_FOR = { stone: 'a sling', arrow: 'a bow', bolt: 'a crossbow' };
// What v says when there is nothing to shoot, reach or throw with (src/ui.js startFire).
// Round ten: with no launcher, v throws a dagger or sling stones by hand instead (quickThrow).
export const FIRE_TEXT = {
  none: 'You need to wield a sling, bow or crossbow to shoot (v), or a lamphook to reach with it. With a dagger or stones in your pack, press v to throw them instead, and your weapon stays in your hand.',
};

export const archeryMethods = {
  // The launcher you are wielding, or null.
  launcher() {
    const w = this.equipped('weapon');
    return w && this.idef(w).launcher ? w : null;
  },
  // Ammunition in your pack that the wielded launcher can shoot: the quivered stack first.
  ammoFor(launcher = this.launcher()) {
    if (!launcher) return [];
    const kind = this.idef(launcher).launcher, p = this.player;
    const list = p.inv.filter((it) => this.idef(it).kind === 'ammo' && this.idef(it).ammo === kind);
    return list.sort((a, b) => (b.id === p.quiver) - (a.id === p.quiver));
  },
  // Choose which ammunition to shoot first. Uses no turn (returns false for useItem).
  setQuiver(it) {
    this.player.quiver = it.id;
    const w = this.launcher();
    const fits = w && this.idef(w).launcher === this.idef(it).ammo;
    const kind = this.idef(it).ammo;
    this.msg(`You ready your ${this.itemName(it)}.${fits ? ' Press v to shoot.' : ` You need ${LAUNCHER_FOR[kind] || 'a launcher'} to shoot ${AMMO_NAMES[kind] || 'them'}.`}`, 'info');
    return false;
  },
  // 'You have nothing your sling can shoot. It takes sling stones.'
  nothingToShoot(w) {
    const wd = this.idef(w), need = AMMO_NAMES[wd.launcher];
    return `You have nothing your ${wd.name} can shoot.${need ? ` It takes ${need}.` : ''}`;
  },
  shotRange(launcher = this.launcher()) { return launcher ? this.idef(launcher).range ?? 8 : 0; },

  // The tiles a shot towards (tx, ty) flies over; it stops at the first creature or wall.
  // `known` (the aim preview): only at a creature you know is there (as throwPath).
  shotPath(tx, ty, known = false) {
    const p = this.player, pts = [], range = this.shotRange();
    if (!range || (tx === p.x && ty === p.y)) return pts;
    for (const [x, y] of line(p.x, p.y, tx, ty)) {
      const t = tileAt(this.level, x, y);
      if (dist(x, y, p.x, p.y) > range || !walkable(t) || t === T.DOOR || this.umbralBlocksShot?.(x, y)) break;
      pts.push([x, y]);
      const m = this.monsterAt(x, y);
      if (m && (!known || this.aimKnows(m))) break;
    }
    return pts;
  },

  // Shoot the wielded launcher at (tx, ty). Spends a turn (more with a crossbow) and one shot.
  fireAt(tx, ty) {
    const p = this.player, w = this.launcher();
    if (!w) { this.msg('You need to wield a sling, bow or crossbow to shoot.', 'dim'); return false; }
    const wd = this.idef(w), ammo = this.ammoFor(w)[0];
    if (!ammo) { this.msg(this.nothingToShoot(w), 'dim'); return false; }
    if (tx === p.x && ty === p.y) { this.msg('Aim away from yourself.', 'dim'); return false; }
    const path = this.shotPath(tx, ty);
    if (!path.length) { this.msg('There is no room to shoot that way.', 'dim'); return false; }
    if (this.spareFolk(this.monsterAt(...path[path.length - 1]), `You lower the ${wd.name}.`)) return false;
    return this.act(() => {
      const ad = this.idef(ammo), st = this.stats();
      const [lx, ly] = path[path.length - 1];
      const target = this.monsterAt(lx, ly);
      const lit = wd.oilShot && p.oil > 0;
      if (lit) p.oil = Math.max(0, p.oil - wd.oilShot);
      const fire = ad.fire || lit;
      this.fx.push({ t: 'proj', from: [p.x, p.y], to: [lx, ly], glyph: ad.ammo === 'stone' ? '•' : '-', colour: fire ? '#ffb347' : ad.colour, trail: !!fire });
      const one = { ...ammo, qty: 1, id: this.s.nextId++ };
      delete one.x; delete one.y; delete one.seen;
      this.consume(ammo);
      if (ammo.qty <= 0 && p.quiver === ammo.id) p.quiver = null;
      const last = ammo.qty <= 0 && !this.ammoFor(w).length;
      if (wd.reload) p.energy -= wd.reload;
      let broke = false;
      if (target) {
        if (target.disguised) this.revealMimic(target);
        const acc = st.acc + (p.bonus.shot || 0) * 10;
        const sleeping = target.asleep;
        const chance = sleeping ? 1 : Math.max(0.1, Math.min(0.95, 0.35 + (acc - this.combatOf(target).dodge) / 100));
        if (this.rng.chance(chance)) {
          const crit = sleeping || this.rng.chance(st.crit);
          let dmg = this.rng.roll(ad.dmg) + (wd.shotBonus || 0) + (w.ench || 0) + (p.bonus.shot || 0) + Math.trunc(((p.attr?.agility ?? 10) - 10) / 3);
          if (crit) dmg *= 2;
          dmg = Math.max(fire ? 1 : 0, dmg - this.rng.int(0, this.combatOf(target).ac));
          this.msg(dmg ? `Your ${ad.name} ${crit ? 'strikes deep into' : 'hits'} ${this.seenName(target)}.` : `Your ${ad.name} glances off ${this.seenName(target)}.`, dmg ? 'hit' : 'dim');
          if (dmg > 0) this.damage(target, dmg, fire ? 'fire' : 'shot', p, crit);
          if (fire && target.hp > 0) this.addStatus(target, 'burning', 3);
          if (ad.dazzle && target.hp > 0) this.dazzleBy?.(target, ARMS_TEXT.shotDazzle); // lampglass arrows (src/arms.js)
          broke = true;
        } else {
          this.msg(`Your ${ad.name} misses ${this.seenName(target)}.`, 'dim');
          this.provoke(target);
        }
      } else this.msg(`Your ${ad.name} clatters away into the dark.`, 'dim');
      // Some shots can be picked up again where they fell (fewer after a hit).
      if (this.rng.chance((ad.recover ?? 0.5) * (broke ? 0.6 : 1))) {
        const pile = this.itemsAt(lx, ly).find((x) => x.type === one.type);
        if (pile) pile.qty += 1;
        else { one.x = lx; one.y = ly; this.s.items.push(one); }
      }
      if (last) this.msg(`That was your last ${ad.name}.`, 'dim');
      return true;
    });
  },
};
