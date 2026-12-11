// Rings, charms and lenses with a stranger gift (the variety sweep, item 5).
// Numbers and words in src/data/charms.js (rings and charms) and
// src/data/lenses.js (lenses). Mixed into Game.prototype by src/game.js; wired
// to events by src/packs/charms.js. Most of the new jewels are plain worn
// fields (stats() and src/arms.js add them up); this file holds the few that
// act on their own:
//   ferryRescue   the ferryman's token turns a killing blow back (damage(), src/game.js)
//   charmHurt     the soot-cat talisman bursts into smoke when a blow leaves you low
//   charmTurn     the last-light amulet relights a dry lantern; cooldowns come back
//   charmLamp     the lamplighter's amulet: oil for every city lamp you light
//   lensFlash     the smoked lens dazzles longer, the cinder lens scorches
//   lensLance     the bullseye lens marks longer (lanceMarkTurns), the burning-glass sets alight
import { CHARMS, CHARMS_TEXT } from './data/charms.js';
import { FIRE } from './data/surfaces.js';

export const charmMethods = {
  // The first worn item whose definition carries flag `k`, or null.
  wornWith(k) {
    for (const it of this.wornItems()) { if (this.idef(it)?.[k]) return it; }
    return null;
  },
  // Is a worn charm with a rest (it.ready) ready now?
  charmReady(it) { return !!it && (it.ready || 0) <= (this.s?.turn || 0); },

  // ---------- the ferryman's token ----------
  // A blow has just left you at 0 health or less (damage(), before die()).
  // Returns true when the token turned it back: you live on, and it is gone.
  ferryRescue() {
    const p = this.player, it = this.wornWith('deathWard');
    if (!it || this.s.over) return false;
    for (const k of Object.keys(p.equip)) if (p.equip[k] === it.id) p.equip[k] = null;
    const i = p.inv.indexOf(it);
    if (i >= 0) p.inv.splice(i, 1);
    p.hp = Math.max(1, Math.ceil(p.maxHp * CHARMS.ferryHeal));
    delete p.status.burning; delete p.status.poison;
    this.msg(CHARMS_TEXT.ferry, 'story');
    this.fx.push({ t: 'ferry', x: p.x, y: p.y });
    this.callout?.(p.x, p.y, 'TURNED BACK', '#9ab0b8', 3);
    this.discover?.('ferried');
    this.interrupt = 'hurt';
    return true;
  },

  // ---------- the soot-cat talisman ----------
  // You took n damage of `kind` from `source` and still stand (damage()).
  charmHurt(n, kind, source) {
    const p = this.player;
    if (!source || source === p || !this.level || this.s.depth <= 0) return;
    if (p.hp >= p.maxHp * CHARMS.sootAt) return;
    const it = this.wornWith('smokeWard');
    if (!it || !this.charmReady(it)) return;
    it.ready = this.s.turn + CHARMS.sootRest;
    it.waiting = true;
    const lv = this.level;
    let laid = 0;
    this.surfBatch(() => {
      for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) {
        if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) continue;
        if (this.addSurface(x, y, 'smoke', CHARMS.sootTurns) === 'smoke') laid++;
      }
    });
    this.surfFx?.();
    this.msg(CHARMS_TEXT.soot, laid ? 'good' : 'dim');
    this.fx.push({ t: 'smoke', x: p.x, y: p.y, cells: [[p.x, p.y]] });
    this.lightDirty?.();
    this.discover?.('smoke');
  },

  // ---------- every turn ----------
  // The last-light amulet relights a dry lantern in your hand, and a charm with
  // a rest says so when it is ready again.
  charmTurn() {
    const p = this.player, s = this.s;
    if (!p || s.over) return;
    for (const it of this.wornItems()) {
      if (!it.waiting || !this.charmReady(it)) continue;
      delete it.waiting;
      const d = this.idef(it);
      if (d.smokeWard) this.msg(CHARMS_TEXT.sootReady, 'dim');
      else if (d.lastLight) this.msg(CHARMS_TEXT.lastReady, 'dim');
    }
    // A lantern you shuttered is filled but stays shut (you open it when you
    // choose). On the Dawn Road the stone's light never goes out.
    if (p.oil > 0 || p.noLantern || p.lantern || s.depth <= 0 || this.onDawnRoad?.()) return;
    const it = this.wornWith('lastLight');
    if (!it || !this.charmReady(it)) return;
    it.ready = s.turn + CHARMS.lastRest;
    it.waiting = true;
    p.oil = Math.min(p.maxOil, CHARMS.lastOil);
    this.msg(p.lanternOn ? CHARMS_TEXT.relight : CHARMS_TEXT.relightShut, 'good');
    this.fx.push({ t: 'relight', x: p.x, y: p.y });
    this.interrupt = 'oil';
    this.lightDirty?.();
    this.discover?.('relit');
  },

  // ---------- the lamplighter's amulet ----------
  // A city lamp you lit (the 'lampLit' event).
  charmLamp() {
    const p = this.player;
    if (!this.wornWith('lampKeeper') || p.noLantern) return;
    const gain = Math.min(CHARMS.lampOil, Math.max(0, p.maxOil - p.oil));
    if (gain <= 0) return;
    p.oil += gain;
    this.msg(CHARMS_TEXT.lampOil(gain), 'good');
    this.fx.push({ t: 'drink', x: p.x, y: p.y, n: gain });
    this.lightDirty?.();
  },
  // Inside a lit lamp's ring with the amulet on: the healing multiplier (1 otherwise).
  lampRegen(defs) {
    const p = this.player;
    if (!defs.some((d) => d.lampKeeper) || !this.level || this.s?.depth <= 0) return 1;
    return this.lampSheltered?.(p.x, p.y) ? CHARMS.lampRegen : 1;
  },

  // ---------- lenses ----------
  // After a Flash (the 'flash' event) with the smoked lens or the cinder lens.
  lensFlash(hit) {
    const st = this.stats(), p = this.player;
    const more = st.flashDaze || 0;
    if (more > 0) {
      for (const m of hit) {
        const d = this.mdef(m);
        if (m.hp > 0 && m.status.dazzled && !d.boss && !d.unique) m.status.dazzled += more;
      }
    }
    const dice = this.wornAll('flashScorch');
    if (!dice.length) return;
    const burnt = hit.filter((m) => m.hp > 0);
    if (!burnt.length) return;
    const seen = burnt.filter((m) => this.canSee(m)).length;
    if (seen) this.msg(CHARMS_TEXT.scorch(seen), 'hit');
    this.fx.push({ t: 'ignite', x: p.x, y: p.y, cells: burnt.map((m) => [m.x, m.y]) });
    for (const m of burnt) {
      for (const dd of dice) if (m.hp > 0) this.damage(m, this.rng.roll(dd), 'fire', p);
    }
  },
  // How long a Lance's mark lasts with what you wear (the bullseye lens).
  lanceMarkTurns(base) { return Math.max(1, base + (this.stats().lanceMark || 0)); },
  // After a Lance (the 'lance' event) through the burning-glass: what it
  // touched catches fire, and oil or grease on its line catches.
  lensLance(z, marked) {
    if (!this.wornWith('lanceBurn')) return;
    let caught = 0, seen = 0;
    for (const m of marked) {
      if (m.hp <= 0 || m.status.burning) continue;
      if (this.addStatus(m, 'burning', FIRE.burning)) {
        caught++;
        if (this.canSee(m)) seen++;
        this.fx.push({ t: 'brand', x: m.x, y: m.y });
      }
    }
    for (const [x, y] of z.path) {
      const was = this.surfaceAt?.(x, y);
      if (was && was !== 'fire' && this.flammable?.(was)) this.addSurface(x, y, 'fire');
    }
    this.surfFx?.();
    if (seen) this.msg(CHARMS_TEXT.lanceBurn(seen), 'hit');
    return caught;
  },
};
