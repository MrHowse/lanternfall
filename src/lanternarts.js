// Lantern arts: the lantern as a weapon. An engine mixin (no DOM), registered
// at the bottom of src/game.js and wired by src/packs/lanternarts.js. The
// numbers and words are in src/data/lanternarts.js.
//
//   Flash (key e)  FLASH.oil oil and a turn, then FLASH.cooldown turns before
//                  the next. Everything standing in your light is dazzled for
//                  FLASH.daze turns (bosses and uniques FLASH.bossDaze; never
//                  what is blind or marked noDazzle). Shy and shadow things are
//                  burnt (FLASH.burn) and flee (FLASH.fear turns).
//   Lance (key a)  LANCE.oil oil and a turn. A beam LANCE.range tiles long that
//                  passes through monsters and stops at walls. Each tile it
//                  crosses stays lit for LANCE.lightTurns turns (a light source
//                  of kind 'lance'), and each monster it touches is marked for
//                  LANCE.mark turns.
//
// A worn lens (src/data/lenses.js) changes the numbers: an amber lens makes a
// flash cheaper and the wick quicker (flashCost, flashCooldown), a pale lens
// makes a lance reach further and its line last longer (lanceRange, lanceTurns).
//
// Statuses (plain counters in m.status, saved with the monster; tickStatus
// counts them down at the start of the monster's turn, so they are set one
// higher than the turns they last):
//   dazzled  accuracy down DAZZLE_ACC, no ranged attacks, no new tells
//   marked   you see it anywhere in your line of sight, even in the dark, and
//            your accuracy against it is up MARK_ACC
// Per-level state: lv.lance = [[x, y, untilTurn], ...] (plain JSON, saved with
// the level; expired entries are dropped each turn).
import { FLASH, LANCE, ARTS_TEXT } from './data/lanternarts.js';
import { edist } from './fov.js';
import { LENS_FLOOR } from './data/lenses.js';

export const lanternArtMethods = {
  // Why an art can't be used now (a line for the log), or null.
  artBlock(what, cost) {
    const p = this.player;
    if (p.noLantern) return ARTS_TEXT.noLantern;
    if (p.lantern) return ARTS_TEXT.setDown;
    if (this.s.depth === 0) return ARTS_TEXT.town;
    if (this.inCanal?.()) return ARTS_TEXT.swim;
    if (p.oil < cost) return ARTS_TEXT.noOil(what, cost);
    return null;
  },

  // ---------- what worn lenses change (src/data/lenses.js) ----------
  // Oil a flash costs now: FLASH.oil plus worn flashOil (an amber lens), at least LENS_FLOOR.flashOil.
  flashCost() { return Math.max(LENS_FLOOR.flashOil, FLASH.oil + (this.stats().flashOil || 0)); },
  // Turns the wick needs after a flash: FLASH.cooldown plus worn flashCooldown.
  flashCooldown() { return Math.max(LENS_FLOOR.flashCooldown, FLASH.cooldown + (this.stats().flashCooldown || 0)); },
  // A lance's reach and how long its line stays lit, with worn lanceRange and lanceTurns (a pale lens).
  lanceRange() { return Math.max(1, LANCE.range + (this.stats().lanceRange || 0)); },
  lanceTurns() { return Math.max(1, LANCE.lightTurns + (this.stats().lanceTurns || 0)); },
  // Oil a lance costs now: LANCE.oil plus worn lanceOil (a bullseye lens), at least LENS_FLOOR.lanceOil.
  lanceCost() { return Math.max(Math.min(LANCE.oil, LENS_FLOOR.lanceOil), LANCE.oil + (this.stats().lanceOil || 0)); },

  // ---------- Flash ----------
  // Turns until the wick will flare again (0: ready).
  flashReadyIn() { return Math.max(0, (this.player?.flashAt || 0) - (this.s?.turn || 0)); },
  // How far a flash reaches: your light radius, or FLASH.minRadius if that is
  // less, plus worn flashRadius (a fish-eye lens).
  flashRadius() {
    const st = this.stats();
    return Math.max(FLASH.minRadius, st.lit ? Math.floor(st.light) : 0) + Math.max(0, st.flashRadius || 0);
  },
  // Every monster a flash would catch now: hostile, not hiding as an item, in
  // reach and along a clear line from you. Changes nothing.
  flashTargets() {
    const p = this.player, r = this.flashRadius();
    if (!p || !this.level) return [];
    return this.s.monsters.filter((m) => m.hp > 0 && !m.disguised && !m.peaceful && !this.mdef(m).townsfolk
      && edist(m.x, m.y, p.x, p.y) <= r + 0.5 && this.clearLine(p.x, p.y, m.x, m.y));
  },
  // Does a flash burn this kind of thing? Shy and shadow things, not noDazzle.
  flashBurns(d) { return !!d && !d.noDazzle && (!!d.shadow || d.photic === 'shy'); },
  // How many turns a flash dazzles this kind of thing (0: not at all).
  flashDaze(d) {
    if (!this.dazzledByFirstLight(d)) return 0; // the blind, and noDazzle (src/lamps.js)
    return d.boss || d.unique ? FLASH.bossDaze : FLASH.daze;
  },
  // e: throw the shutter wide. Takes a turn; a refusal costs none.
  flash() {
    const p = this.player, s = this.s;
    if (s.over) return false;
    this.syncDial();
    const cost = this.flashCost();
    const why = this.artBlock('A flash', cost);
    if (why) { this.msg(why, 'dim'); return false; }
    const wait = this.flashReadyIn();
    if (wait > 0) { this.msg(ARTS_TEXT.cooling(wait), 'dim'); return false; }
    return this.act(() => {
      p.oil = Math.max(0, p.oil - cost);
      p.flashAt = s.turn + this.flashCooldown();
      const r = this.flashRadius(), hit = this.flashTargets();
      this.msg(ARTS_TEXT.flash, 'info');
      this.fx.push({ t: 'flash', x: p.x, y: p.y, r, n: hit.length });
      // Roll every burn first, so the log says what happened before any death is told.
      const rolls = hit.map((m) => (this.flashBurns(this.mdef(m)) ? this.rng.roll(FLASH.burn) : 0));
      let reel = 0, burnt = 0, unseen = 0;
      hit.forEach((m, i) => {
        const d = this.mdef(m);
        if (!this.canSee(m)) { if (rolls[i] || this.flashDaze(d)) unseen++; return; }
        if (rolls[i]) burnt++;
        else if (this.flashDaze(d)) reel++;
      });
      this.msg(ARTS_TEXT.flashResult(reel, burnt, unseen), reel || burnt ? 'good' : 'dim');
      let dazzled = 0;
      hit.forEach((m, i) => {
        const d = this.mdef(m), shown = this.canSee(m), daze = this.flashDaze(d);
        if (daze) {
          this.cancelTell?.(m);
          m.status.dazzled = Math.max(m.status.dazzled || 0, daze + 1);
          dazzled++;
        }
        if (rolls[i]) {
          const mark = this.fx.length;
          if (!shown) this.hush = m; // heard, not named
          try { this.damage(m, rolls[i], 'light', p); } finally { this.hush = null; }
          if (!shown) this.fx.splice(mark, this.fx.length - mark, ...this.fx.slice(mark).filter((f) => f.t !== 'dmg' && f.t !== 'death'));
          if (m.hp > 0) { m.status.afraid = Math.max(m.status.afraid || 0, FLASH.fear + 1); m.asleep = false; m.hunting = true; m.target = { x: p.x, y: p.y }; }
        }
      });
      this.callout?.(p.x, p.y, 'Flash', '#ffffff', 2);
      this.noise(p.x, p.y, FLASH.noise, 'flash');
      if (dazzled) this.discover?.('flash');
      this.lightDirty();
      this.emit('flash', hit);
      return true;
    });
  },

  // ---------- Lance ----------
  // The beam towards (tx, ty): zapPath's 'beam' shape (through monsters, stops at walls).
  lancePath(tx, ty) { return this.zapPath(tx, ty, 'beam', this.lanceRange()); },
  // a, then aim: the beam. Takes a turn; a refusal costs none.
  lance(tx, ty) {
    const p = this.player, s = this.s, lv = this.level;
    if (s.over) return false;
    this.syncDial();
    const cost = this.lanceCost();
    const why = this.artBlock('A lance', cost);
    if (why) { this.msg(why, 'dim'); return false; }
    if (tx === p.x && ty === p.y) { this.msg(ARTS_TEXT.self, 'dim'); return false; }
    const z = this.lancePath(tx, ty);
    if (!z.path.length) { this.msg(ARTS_TEXT.noRoom, 'dim'); return false; }
    return this.act(() => {
      p.oil = Math.max(0, p.oil - cost);
      const until = s.turn + this.lanceTurns();
      const keep = (lv.lance || []).filter(([x, y, t]) => t > s.turn && !z.path.some(([a, b]) => a === x && b === y));
      lv.lance = [...keep, ...z.path.map(([x, y]) => [x, y, until])];
      this.msg(ARTS_TEXT.lance, 'info');
      this.fx.push({ t: 'lance', from: [p.x, p.y], path: z.path.map(([x, y]) => [x, y]), colour: '#fff4c8' });
      const marked = z.monsters.filter((m) => m.hp > 0 && !m.disguised && !this.mdef(m).townsfolk);
      const mark = this.lanceMarkTurns ? this.lanceMarkTurns(LANCE.mark) : LANCE.mark; // a bullseye lens (src/charms.js)
      for (const m of marked) m.status.marked = Math.max(m.status.marked || 0, mark + 1);
      this.lightDirty();
      // A marked thing in your line of sight is seen at once, lit or not (canSee).
      const seen = marked.filter((m) => this.canSee(m));
      if (seen.length) {
        this.msg(ARTS_TEXT.lanceMarks(seen.length), 'good');
        for (const m of seen) this.callout?.(m.x, m.y, 'Marked', '#fff4c8', 1);
        this.discover?.('lance');
      }
      this.emit('lance', z, marked);
      return true;
    });
  },
  // 'lightSources' filter: every tile a lance still lights, as a radius-0 light.
  lanceLights(list) {
    const lv = this.level, t = this.s?.turn ?? 0;
    if (!lv?.lance?.length) return list;
    for (const [x, y, until] of lv.lance) if (until > t) list.push({ x, y, r: 0, kind: 'lance' });
    return list;
  },
  // 'turn': drop the tiles whose light has gone.
  lanceTurn() {
    const lv = this.level;
    if (!lv?.lance?.length) return;
    const t = this.s.turn, keep = lv.lance.filter((e) => e[2] > t);
    if (keep.length === lv.lance.length) return;
    if (keep.length) lv.lance = keep; else delete lv.lance;
    this.lightDirty();
  },
};
