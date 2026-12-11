// Arms with a gift (the variety sweep, item 4): what a weapon or armour does
// besides its dice and its armour. Numbers and words in src/data/arms.js; the
// fields are worn fields (src/data/affixes.js), summed over game.wornMods() so
// an affix carries them as well as an item. Mixed into Game.prototype by
// src/game.js; wired to the 'hit' event by src/packs/arms.js.
import { ARMS, ARMS_TEXT } from './data/arms.js';
import { FIRE } from './data/surfaces.js';

export const armsMethods = {
  // A numeric worn field summed over what you wear (definitions once each, plus affixes).
  wornSum(k, mods = this.wornMods()) {
    let n = 0;
    for (const d of mods) if (typeof d[k] === 'number') n += d[k];
    return n;
  },
  // Every value of a field over what you wear (for dice and objects).
  wornAll(k, mods = this.wornMods()) { return mods.map((d) => d[k]).filter((v) => v != null); },
  // The share of `kind` damage taken off: the ancestry's resist and every worn
  // resist combined (1 - (1-a)(1-b)...), at most ARMS.resistCap.
  resistOf(kind) {
    let keep = 1 - (this.trait('resist')?.[kind] || 0);
    for (const r of this.wornAll('resist')) keep *= 1 - (r[kind] || 0);
    keep *= 1 - (this.brewResist?.(kind) || 0); // a potion of kiln-heart (src/brews.js)
    return Math.max(0, Math.min(ARMS.resistCap, 1 - keep));
  },

  // The 'hit' event: att landed a blow on def for dmg (src/packs/arms.js).
  armsHit(att, def, dmg) {
    const p = this.player;
    if (this.s.over || !def || !(dmg > 0)) return;
    if (att === p && def !== p) this.armsStrike(def);
    else if (def === p && att && att !== p && att.hp > 0) this.armsThorns(att);
  },

  // Your blow landed on m: a killing blow may feed your lantern; else the
  // weapon's gifts (burn, chill, dazzle, dawnBane), each rolled on its own.
  armsStrike(m) {
    const p = this.player, mods = this.wornMods(), rng = this.rng;
    const seen = this.canSee(m), who = this.name(m), Who = this.cap(this.name(m, true));
    if (m.hp <= 0) {
      const n = Math.round(this.wornSum('oilDrink', mods));
      const gain = Math.min(n, Math.max(0, p.maxOil - p.oil));
      if (gain > 0) {
        p.oil += gain;
        this.msg(ARMS_TEXT.drink(gain), 'good');
        this.fx.push({ t: 'drink', x: p.x, y: p.y, n: gain });
      }
      return;
    }
    const md = this.mdef(m);
    const burn = this.wornSum('burn', mods);
    if (burn > 0 && rng.chance(Math.min(1, burn)) && !m.status.burning) {
      this.addStatus(m, 'burning', FIRE.burning);
      if (seen) this.msg(ARMS_TEXT.burn(Who), 'hit');
      this.fx.push({ t: 'brand', x: m.x, y: m.y });
    }
    const chill = this.wornSum('chill', mods);
    if (chill > 0 && rng.chance(Math.min(1, chill))) {
      if (seen) this.msg(ARMS_TEXT.chill(who), 'hit');
      this.fx.push({ t: 'rime', x: m.x, y: m.y });
      this.chillMonster(m, rng.roll(ARMS.chill), ARMS.chillSlow);
      if (m.hp <= 0) return;
    }
    const dazzle = this.wornSum('dazzle', mods);
    if (dazzle > 0 && rng.chance(Math.min(1, dazzle))) this.dazzleBy(m, ARMS_TEXT.dazzle);
    if (this.flashBurns?.(md)) {
      for (const dice of this.wornAll('dawnBane', mods)) {
        if (m.hp <= 0) break;
        const n = rng.roll(dice);
        if (!(n > 0)) continue;
        if (seen) this.msg(ARMS_TEXT.bane(who), 'hit');
        this.fx.push({ t: 'glint', x: m.x, y: m.y, colour: '#fff1a8' });
        this.damage(m, n, 'light', p);
      }
    }
  },
  // Dazzle m as a Flash would (flashDaze: the blind and noDazzle shrug it off,
  // bosses and uniques reel for a turn). words(Who) is the log line. Returns
  // whether it took.
  dazzleBy(m, words) {
    const turns = this.flashDaze?.(this.mdef(m)) || 0;
    if (!turns || m.hp <= 0) return false;
    this.cancelTell?.(m);
    m.status.dazzled = Math.max(m.status.dazzled || 0, turns + 1);
    if (this.canSee(m)) this.msg(words(this.cap(this.name(m, true))), 'hit');
    this.fx.push({ t: 'glint', x: m.x, y: m.y, colour: '#ffffff' });
    return true;
  },
  // Something hit you hand to hand: barbed armour bites back.
  armsThorns(att) {
    const n = Math.floor(this.wornSum('thorns'));
    if (n < 1) return;
    if (Math.max(Math.abs(att.x - this.player.x), Math.abs(att.y - this.player.y)) > 1) return; // only hand to hand
    const hurt = this.rng.int(1, n);
    if (this.canSee(att)) this.msg(ARMS_TEXT.thorns(this.cap(this.name(att, true))), 'hit');
    this.fx.push({ t: 'barb', x: att.x, y: att.y });
    this.damage(att, hurt, 'melee', this.player);
  },
};
