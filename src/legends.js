// Uniques, relics and boss phases: the engine side. These methods are mixed
// into Game.prototype (see the bottom of game.js), so inside them `this` is the
// game. The content itself (who the uniques are, what the relics do) is plain
// data in src/data/monsters.js and src/data/items.js; see MODDING.md.
//
// Run-long bookkeeping lives in game.s.legend (plain JSON, saved with the run):
//   seen     { uniqueId: true }     uniques the player has laid eyes on
//   spawned  { uniqueId: depth }    uniques already placed (or passed over) this run
//   slain    { uniqueId: depth }    uniques killed this run
//   made     { relicId: true }      relics that exist this run (each is made once)
//   relics   { relicId: depth }     relics the player has picked up
import { T } from './tiles.js';
import { randomFloor, distanceMap, idx } from './mapgen.js';
import { dist } from './fov.js';

export const legendMethods = {
  legend() {
    return (this.s.legend ||= { seen: {}, spawned: {}, slain: {}, made: {}, relics: {} });
  },
  isUnique(m) { return !!this.reg.monster[m.type]?.unique; },
  isRelic(it) { return !!this.reg.item[it.type]?.relic; },

  // Equipped items with their definitions: [{ it, d }].
  gear() {
    const out = [];
    for (const slot of Object.keys(this.player.equip)) {
      const it = this.equipped(slot);
      if (it) out.push({ it, d: this.idef(it) });
    }
    return out;
  },

  // ---------- uniques ----------
  // Called while a level is being populated. Each unique appears at most once a
  // run, on one depth of its band [min, max], spread evenly over the band.
  spawnUniques() {
    const lv = this.level, depth = this.s.depth, rng = this.rng, L = this.legend();
    if (lv.boss) return;
    const fromStart = distanceMap(lv, lv.start.x, lv.start.y);
    for (const d of this.reg.monsters) {
      if (!d.unique || L.spawned[d.id] != null || L.slain[d.id] != null) continue;
      const [lo, hi] = d.depth;
      if (depth < lo || depth > hi) continue;
      if (!rng.chance(1 / (hi - depth + 1))) continue;
      L.spawned[d.id] = depth;
      if (d.uniqueChance != null && !rng.chance(d.uniqueChance)) continue;
      const far = (min) => (x, y) => fromStart[idx(lv, x, y)] >= min && this.walkableAt(x, y, { type: d.id }) && !this.monsterAt(x, y) && !this.trapAt(x, y);
      const at = randomFloor(lv, rng, far(16)) || randomFloor(lv, rng, far(8));
      if (!at) continue;
      const asleep = rng.chance(d.sleep ?? 0.6);
      const m = this.spawn(d.id, at.x, at.y, { asleep });
      for (const e of d.escortAt?.[depth] || d.escort || []) { // escortAt: { depth: [...] } a band of its own on that depth
        if (!this.reg.monster[e.id]) continue;
        const n = rng.int(e.n?.[0] ?? 1, e.n?.[1] ?? e.n?.[0] ?? 1);
        for (let k = 0; k < n; k++) {
          const spot = this.freeNear(m.x, m.y, 3, { type: e.id });
          if (spot) this.spawn(e.id, spot.x, spot.y, { asleep });
        }
      }
      if (d.omen) this.pendingOmen = d.omen;
    }
  },

  // First sight of a unique: its arrival message instead of "You see ...".
  // Returns true if it was announced.
  announceUnique(m) {
    const d = this.mdef(m), L = this.legend();
    if (!d.unique || L.seen[m.type]) return false;
    L.seen[m.type] = true;
    this.msg(d.arrive || `${d.name} is here.`, 'story');
    this.fx.push({ t: 'unique', x: m.x, y: m.y, id: m.id, colour: d.aura || d.colour, name: d.name });
    this.interrupt = 'monster';
    return true;
  },

  // Monster definitions can have `phases: [{ at, msg, fx, apply(game, m) }]`,
  // ordered by falling `at` (a fraction of max HP). Each fires once, when HP
  // first drops to or below it. m.phase counts how many have fired.
  checkPhases(m) {
    const d = this.mdef(m);
    m.phase ||= 0;
    while (m.hp > 0 && m.phase < d.phases.length && m.hp <= m.maxHp * d.phases[m.phase].at) {
      const ph = d.phases[m.phase++];
      if (ph.msg) this.msg(ph.msg, 'story');
      this.fx.push({ t: 'phase', kind: ph.fx || 'pulse', x: m.x, y: m.y, colour: ph.colour || d.aura || d.colour });
      this.interrupt = 'monster';
      try { ph.apply?.(this, m); } catch (e) { console.error('Phase failed:', d.id, e); }
    }
  },

  // ---------- light ----------
  // Snuff every glowing tile on the level.
  darkenLevel() {
    if (this.wardenDarken?.()) return; // w3-lamps: starved by the city's lamps, or pools round the pillars
    const lit = this.level.lit;
    for (let i = 0; i < lit.length; i++) lit[i] = 0;
  },
  // Light floods the level (the Dawnstone is lifted).
  dawn() {
    const lv = this.level;
    for (let i = 0; i < lv.lit.length; i++) if (lv.tiles[i] !== T.WALL) lv.lit[i] = 1;
    this.fx.push({ t: 'dawn', x: this.player.x, y: this.player.y });
  },

  // Wake and draw every monster within `r` of (x, y) towards the player.
  rouse(x, y, r) {
    const p = this.player;
    let n = 0;
    for (const m of this.s.monsters) {
      if (m.hp <= 0 || m.disguised || dist(m.x, m.y, x, y) > r) continue;
      if (m.asleep) n++;
      m.asleep = false; m.hunting = true; m.lost = 0; m.target = { x: p.x, y: p.y };
    }
    return n;
  },

  // ---------- relics ----------
  // A relic for a vault (or a mod): one not yet made this run whose `vault`
  // weight is set and whose depth band includes `depth`. Returns its id or null.
  rollRelic(depth = this.s.depth, filter = () => true) {
    const made = this.legend().made;
    const pool = this.reg.items.filter((d) => d.relic && d.vault && !made[d.id] && filter(d)
      && depth >= (d.depth?.[0] ?? 1) && depth <= (d.depth?.[1] ?? 99));
    const d = this.rng.weighted(pool, (x) => x.vault);
    return d ? d.id : null;
  },

  foundRelic(it) {
    const d = this.idef(it), L = this.legend();
    if (L.relics[d.id] != null) return;
    L.relics[d.id] = this.s.depth;
    this.msg(`A relic: ${d.name}! ${d.found || ''}`.trim(), 'story');
    this.fx.push({ t: 'relic', x: this.player.x, y: this.player.y, colour: d.colour });
    this.emit('relic', it);
  },

  // Oil burnt (or stolen by a wisp's touch) partly turns into health with an
  // `oilHeal` relic: oilHeal health per point of oil, while you are hurt.
  oilToHealth(n, cap = Infinity) {
    const p = this.player, rate = this.stats().oilHeal;
    if (!rate || n <= 0 || p.hp >= p.maxHp) return;
    p.emberAcc = (p.emberAcc || 0) + Math.min(cap, n * rate);
    const whole = Math.floor(p.emberAcc);
    if (whole > 0) { p.emberAcc -= whole; this.heal(p, whole); }
  },

  // Per-turn and per-kill hooks of equipped items: onTurn(game, item), onKill(game, item, monster).
  gearHook(name, ...args) {
    for (const { it, d } of this.gear()) {
      if (!d[name]) continue;
      try { d[name](this, it, ...args); } catch (e) { console.error(`Item ${name} failed:`, d.id, e); }
    }
  },

  // A bolt or ball wand zapped at a monster with `reflect` comes back at you.
  // The wand's `reflected(game, monster)` says what it does to you; without one
  // you take 2d5 damage. Returns true (the player saw it happen).
  reflectZap(wd, z) {
    const m = z.target, p = this.player;
    this.provoke(m);
    this.msg(`The ${wd.shape === 'ball' ? 'fireball' : 'bolt'} strikes ${this.seenName(m)} and rebounds at you!`, 'bad');
    this.fx.push({ t: 'proj', from: [m.x, m.y], to: [p.x, p.y], glyph: wd.bolt || '*', colour: wd.colour || '#fff', trail: true });
    this.fx.push({ t: 'mirror', x: m.x, y: m.y });
    if (wd.reflected) wd.reflected(this, m);
    else this.damage(p, this.rng.roll('2d5'), 'reflected', m);
    return true;
  },

  // A ranged attack caught by a `deflect` relic flies back at the shooter.
  deflectShot(m, r) {
    const p = this.player;
    this.fx.push({ t: 'proj', from: [p.x, p.y], to: [m.x, m.y], glyph: r.glyph, colour: r.colour });
    this.fx.push({ t: 'mirror', x: p.x, y: p.y });
    this.msg(`Your armour catches the shot and flings it back at ${this.seenName(m)}!`, 'good');
    this.damage(m, this.rng.roll(r.dmg), 'reflected', p);
  },

};
