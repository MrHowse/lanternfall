// Brews, scrolls and wands (the variety sweep, item 6): the effects of the ten
// potions, ten scrolls and eight wands in src/data/brews.js (numbers in BREWS,
// words in BREW_TEXT). Mixed into Game.prototype by src/game.js; the items are
// registered by src/packs/brews.js. Most effects reuse what the game already
// has: statuses, surfaces (oil, fire, smoke), the Lance's mark, the Flash's
// dazzle, curses and affixes, traps and the map you remember.
import { BREWS, BREW_TEXT } from './data/brews.js';
import { T, TRAP_TILE } from './tiles.js';
import { idx, inside, tileAt, randomFloor } from './mapgen.js';
import { dist } from './fov.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export const brewMethods = {
  // ---------- statuses ----------
  // Mossmilk: heal over time, on you or on whatever it splashes.
  brewMend(a) {
    this.addStatus(a, 'mending', BREWS.mend.turns);
    this.fx.push({ t: 'mend', x: a.x, y: a.y });
  },
  // Once a turn for every creature (tickStatus): mending heals. No heal fx a
  // turn (the drink made its sound), so a long mend does not chime fifteen times.
  brewTick(a) {
    if (a.hp > 0 && a.status.mending && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + BREWS.mend.per);
  },
  // What the brew statuses add to stats() (called there; cheap).
  brewStats(p = this.player) {
    const s = p?.status || {};
    return {
      ac: s.bronzed ? BREWS.bronze.ac : 0,
      dmg: s.kilnheart ? BREWS.kiln.dmg : 0,
      light: s.aglow ? BREWS.glow.light : 0,
      notice: s.aglow ? BREWS.glow.notice : 0,
    };
  },
  // Kiln-heart's share off fire and flames (resistOf, src/arms.js).
  brewResist(kind) {
    return this.player?.status?.kilnheart && (kind === 'fire' || kind === 'burning') ? BREWS.kiln.fire : 0;
  },

  // ---------- potions ----------
  // Quenching, drunk: the flames on you go out, and the lantern chokes.
  brewQuenchDrunk() {
    const p = this.player;
    delete p.status.burning;
    const before = p.oil;
    if (!p.noLantern) p.oil = Math.max(0, p.oil - BREWS.quench.oil);
    this.fx.push({ t: 'quench', x: p.x, y: p.y });
    this.msg(before > p.oil ? BREW_TEXT.quenchDrunk : BREW_TEXT.quenchDry, before > p.oil ? 'bad' : 'info');
    if (before > 0 && p.oil <= 0 && !this.onDawnRoad?.()) { this.msg('Your lantern gutters out. Darkness closes in.', 'bad'); this.interrupt = 'oil'; }
    this.lightDirty?.();
  },
  // Quenching, thrown: fire on the 3x3 goes out (the floor and whoever burns),
  // and oil there washes away. Grease, trodden in, stays unless it burns.
  // Returns how many fires it put out.
  brewQuench(x, y) {
    const lv = this.level, r = BREWS.quench.r;
    let n = 0;
    if (lv?.surf) {
      for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
        if (!inside(lv, xx, yy) || !this.blastReaches(x, y, xx, yy)) continue;
        const s = this.surfaceAt?.(xx, yy);
        if (s === 'fire') { this.clearSurface(xx, yy); n++; } else if (s === 'oil') this.clearSurface(xx, yy);
      }
    }
    this.splash(x, y, r, (a) => { if (a.status.burning) { delete a.status.burning; n++; } }, '#bfe6ff');
    this.fx.push({ t: 'quench', x, y });
    this.msg(BREW_TEXT.quenched(n), n ? 'good' : 'info');
    this.lightDirty?.();
    return n;
  },
  // Pitch, thrown: slowed, and a slick that burns like oil (it lands on fire and catches).
  brewPitch(x, y) {
    const lv = this.level, r = BREWS.pitch.r, cells = [];
    this.splash(x, y, r, (a) => {
      if (a === this.player) { this.addStatus(a, 'slow', BREWS.pitch.slow); return; }
      this.provoke(a);
      if (!this.mdef(a).boss) this.addStatus(a, 'slow', BREWS.pitch.monsterSlow);
    }, '#3a3020');
    if (lv) this.surfBatch?.(() => {
      for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
        if (!inside(lv, xx, yy) || !this.blastReaches(x, y, xx, yy)) continue;
        const got = this.addSurface?.(xx, yy, 'oil');
        if (got) cells.push([xx, yy]);
      }
    });
    this.surfFx?.();
    if (cells.length) this.fx.push({ t: 'spill', x, y, cells });
    this.msg(cells.length ? 'Black pitch splatters everywhere, sticky and reeking of oil.' : 'Black pitch splatters, and runs off into the water.', 'info');
  },
  // Canal water, drunk: you forget this level's map. What you see now comes back
  // at once (afterMove), and the floor's light stays where it was.
  brewForget() {
    const lv = this.level;
    // Emberwell's few lit streets are not forgotten (the bot was left lost in the
    // town square, sim-183; a player would only find it silly).
    if (this.s.depth === 0) { this.fx.push({ t: 'forget', x: this.player.x, y: this.player.y }); this.msg(BREW_TEXT.canalTown, 'info'); return false; }
    if (lv?.seen) lv.seen.fill(0);
    for (const it of this.s.items) delete it.seen;
    for (const m of this.s.monsters) delete m.guiseSeen; // a mimic's disguise is forgotten as an item is
    if (lv) delete lv.guiseLeft;
    this.fx.push({ t: 'forget', x: this.player.x, y: this.player.y });
    this.msg(BREW_TEXT.canalDrunk, 'bad');
    this.discover?.('forgot');
  },
  // Canal water, thrown: everything it splashes that was hunting you loses you.
  brewForgetThrown(x, y) {
    let n = 0, unseen = 0; // counted only if you see it; the rest told without a number
    this.splash(x, y, 1, (m) => {
      if (m === this.player) return;
      if (m.hunting || m.target || m.investigate) { if (this.canSee(m)) n++; else unseen++; }
      m.hunting = false; m.target = null; m.lost = 0; m.investigate = null;
    }, '#7a8a5a');
    this.fx.push({ t: 'forget', x, y });
    this.msg(BREW_TEXT.canalThrown(n, unseen), 'info');
    return n + unseen;
  },
  // Knowing: one unknown kind you carry, chosen at random, becomes known.
  brewKnowing() {
    const kinds = this.unknownKinds().filter((id) => id !== 'p_knowing');
    this.fx.push({ t: 'know', x: this.player.x, y: this.player.y });
    if (!kinds.length) { this.msg(BREW_TEXT.knowingNone, 'magic'); return null; }
    const id = kinds[this.rng.int(0, kinds.length - 1)];
    this.identify(id);
    this.msg(BREW_TEXT.knowing(this.reg.item[id].name), 'magic');
    return id;
  },
  // Glowworm, thrown: whatever it splashes is marked (as by a Lance); you glow a while if it is you.
  brewGlowThrown(x, y) {
    let n = 0;
    this.splash(x, y, 1, (m) => {
      if (m === this.player) { this.addStatus(m, 'aglow', BREWS.glow.mark); this.lightDirty?.(); return; }
      m.status.marked = Math.max(m.status.marked || 0, BREWS.glow.mark + 1);
      this.fx.push({ t: 'mark', x: m.x, y: m.y });
      n++;
    }, '#b8ff7a');
    this.msg(n ? `Green light clings to ${n === 1 ? 'the thing it splashed' : `${n} creatures`}: you will see ${n === 1 ? 'it' : 'them'} wherever you can look.` : 'Green light splashes across the floor and fades.', 'magic');
    return n;
  },
  // Soot: smoke over the 3x3 at (x, y) for BREWS.soot.turns (the snuffstaff's cloud).
  brewSmoke(x, y) {
    const lv = this.level;
    let n = 0;
    if (lv) this.surfBatch?.(() => {
      for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) {
        if (!inside(lv, xx, yy) || !this.blastReaches(x, y, xx, yy)) continue;
        if (this.addSurface?.(xx, yy, 'smoke', BREWS.soot.turns) === 'smoke') n++;
      }
    });
    this.surfFx?.();
    this.fx.push({ t: 'smoke', x, y, cells: [[x, y]] });
    this.lightDirty?.();
    return n;
  },

  // ---------- scrolls ----------
  // The kiln-mark: a good affix on the wielded weapon, else the worn armour.
  brewKilnmark() {
    const it = this.equipped('weapon') || this.equipped('armour');
    if (!it) { this.msg(BREW_TEXT.kilnmarkNone, 'magic'); return null; }
    if (it.cursed) { this.fx.push({ t: 'curse', x: this.player.x, y: this.player.y, held: true }); this.msg(BREW_TEXT.kilnmarkCursed(this.curseName(it)), 'warn'); return null; }
    const kind = this.idef(it).kind;
    let a = null;
    for (let k = 0; k < 6; k++) { a = this.pickAffix(kind, 'good'); if (!a || a.id !== it.affix) break; }
    if (!a) { this.msg(BREW_TEXT.kilnmarkNone, 'magic'); return null; }
    const name = this.itemName(it);
    this.unveil?.(it, true);
    it.affix = a.id;
    this.fx.push({ t: 'temper', x: this.player.x, y: this.player.y });
    this.msg(BREW_TEXT.kilnmark(name, a.name), 'magic');
    return a.id;
  },
  // Lullaby: everything within r (walls in the way stop the song) falls asleep.
  brewLullaby() {
    const p = this.player, r = BREWS.lullaby.r;
    let n = 0, unseen = 0;
    for (const m of this.s.monsters) {
      if (m.hp <= 0 || m.disguised || m.asleep) continue;
      const d = this.mdef(m);
      if (d.townsfolk || m.peaceful || d.boss || cheb(m.x, m.y, p.x, p.y) > r || !this.blastReaches(p.x, p.y, m.x, m.y)) continue;
      m.asleep = true; m.hunting = false; m.target = null; m.investigate = null;
      this.cancelTell?.(m);
      if (this.canSee(m)) n++; else unseen++; // counted only if you see it; the rest told without a number
    }
    this.fx.push({ t: 'lull', x: p.x, y: p.y, r });
    this.msg(BREW_TEXT.lullaby(n, unseen), 'magic');
    return n + unseen;
  },
  // The lamplit eye: every creature in sight is marked, as by a Lance.
  brewEye() {
    const ms = this.monstersInSight().filter((m) => !m.disguised && !this.harmless(m));
    for (const m of ms) { m.status.marked = Math.max(m.status.marked || 0, BREWS.eye.turns + 1); this.fx.push({ t: 'mark', x: m.x, y: m.y }); }
    if (!ms.length) this.fx.push({ t: 'mark', x: this.player.x, y: this.player.y });
    this.msg(BREW_TEXT.eye(ms.length), 'magic');
    return ms.length;
  },
  // On the Dawn Road the stone cannot be shuttered, so a spell that moves you
  // lands only on ordinary ground (umbralSolid), as teleportPlayerOnRoad does
  // (src/dawnroad.js): a lit umbral room or ledge would hold you for good.
  roadLanding(x, y) {
    return !this.onDawnRoad?.() || !this.umbralSolid || this.umbralSolid(x, y);
  },
  // Slipping: a free spot min..max tiles off, with nothing awake beside it.
  brewSlip() {
    const p = this.player, { min, max } = BREWS.slip;
    const hostile = this.s.monsters.filter((m) => m.hp > 0 && !m.asleep && !m.disguised && !this.harmless(m));
    const ok = (x, y) => {
      const d = cheb(x, y, p.x, p.y);
      if (d < min || d > max || !this.walkableAt(x, y) || this.monsterAt(x, y)) return false;
      const t = tileAt(this.level, x, y);
      if (t === T.DOOR || t === T.CHASM || this.wetAt?.(x, y) || this.surfaceAt?.(x, y) === 'fire') return false;
      if (!this.roadLanding(x, y)) return false;
      return !hostile.some((m) => cheb(m.x, m.y, x, y) <= 1);
    };
    const at = randomFloor(this.level, this.rng, ok);
    if (!at) { this.msg(BREW_TEXT.slipNone, 'magic'); return false; }
    this.fx.push({ t: 'blink', from: [p.x, p.y], to: [at.x, at.y] });
    p.x = at.x; p.y = at.y;
    this.lightDirty?.();
    this.msg(BREW_TEXT.slip, 'magic');
    return true;
  },
  // The magpie: every item lying on this level is shown on your map.
  brewMagpie() {
    const lv = this.level;
    let n = 0;
    for (const it of this.s.items) {
      if (!inside(lv, it.x, it.y)) continue;
      lv.seen[idx(lv, it.x, it.y)] = 1;
      if (!it.seen) n++;
      it.seen = true;
    }
    // A mimic's disguise shows as the item it passes for: the magpie cannot tell them apart.
    for (const m of this.s.monsters) {
      if (m.hp <= 0 || !m.disguised || !inside(lv, m.x, m.y)) continue;
      lv.seen[idx(lv, m.x, m.y)] = 1;
      if (!m.guiseSeen) n++;
      m.guiseSeen = true;
    }
    this.fx.push({ t: 'know', x: this.player.x, y: this.player.y });
    this.msg(BREW_TEXT.magpie(n), 'magic');
    return n;
  },
  // The wary step: every hidden trap on the level is found.
  brewWary() {
    const lv = this.level;
    let n = 0;
    for (const tr of lv.traps || []) {
      if (tr.found) continue;
      tr.found = true;
      const i = idx(lv, tr.x, tr.y);
      lv.tiles[i] = TRAP_TILE[tr.kind] ?? T.PLATE;
      lv.seen[i] = 1;
      this.fx.push({ t: 'spot', x: tr.x, y: tr.y });
      n++;
    }
    if (!n) this.fx.push({ t: 'spot', x: this.player.x, y: this.player.y });
    if (lv.version != null) lv.version++;
    this.msg(BREW_TEXT.wary(n), 'magic');
    return n;
  },
  // Tolling (bad): everything within r wakes and comes for you.
  brewToll() {
    const p = this.player, r = BREWS.toll.r;
    let n = 0;
    for (const m of this.s.monsters) {
      if (m.hp <= 0 || m.disguised || m.peaceful || this.mdef(m).townsfolk || dist(m.x, m.y, p.x, p.y) > r) continue;
      m.asleep = false; m.hunting = true; m.lost = 0; m.target = { x: p.x, y: p.y };
      n++;
    }
    this.fx.push({ t: 'toll', x: p.x, y: p.y, colour: '#c8b8a0' });
    this.msg(BREW_TEXT.toll, 'bad');
    this.interrupt = 'monster';
    return n;
  },
  // The grasping dark (bad): one worn piece (weapon, armour, ring or charm, not
  // a relic) that is not cursed yet becomes cursed.
  brewGrasp() {
    const pool = this.wornItems().filter((it) => !it.cursed && ['weapon', 'armour', 'ring', 'charm'].includes(this.idef(it).kind) && !this.idef(it).relic);
    if (!pool.length) { this.fx.push({ t: 'curse', x: this.player.x, y: this.player.y, held: true }); this.msg(BREW_TEXT.graspNone, 'magic'); return null; }
    const it = pool[this.rng.int(0, pool.length - 1)];
    this.unveil?.(it, true);
    it.cursed = true;
    this.msg(BREW_TEXT.grasp(this.curseName(it)), 'bad');
    this.fx.push({ t: 'curse', x: this.player.x, y: this.player.y });
    this.callout?.(this.player.x, this.player.y, 'CURSED', '#b07aff', 2);
    this.discover?.('cursed');
    return it;
  },
  // Thirst (bad): oil out of your lantern.
  brewThirst() {
    const p = this.player, n = Math.min(Math.max(0, p.oil), BREWS.thirst.oil);
    p.oil -= n;
    this.fx.push({ t: 'drain', x: p.x, y: p.y });
    this.msg(BREW_TEXT.thirst(n), n ? 'bad' : 'magic');
    if (n && p.oil <= 0 && !this.onDawnRoad?.()) { this.msg('Your lantern gutters out. Darkness closes in.', 'bad'); this.interrupt = 'oil'; }
    this.lightDirty?.();
    return n;
  },
  // False dawn: a Flash with no oil and no cooldown: dazzle by the Flash rules
  // (flashDaze), and light damage to what a Flash burns (flashBurns).
  brewDawn() {
    const p = this.player, ms = this.monstersInSight().filter((m) => !m.disguised && !this.harmless(m));
    let burnt = 0;
    this.fx.push({ t: 'flash', x: p.x, y: p.y, r: Math.max(2, Math.round(this.stats().light)) });
    for (const m of ms) {
      const d = this.mdef(m), daze = this.flashDaze?.(d) || 0;
      if (daze) { this.cancelTell?.(m); m.status.dazzled = Math.max(m.status.dazzled || 0, daze + 1); }
      if (this.flashBurns?.(d) && m.hp > 0) { burnt++; this.provoke(m); this.damage(m, this.rng.roll(BREWS.dawn.dice), 'light', p); }
    }
    this.msg(BREW_TEXT.dawn(burnt), 'magic');
    return burnt;
  },

  // ---------- wands ----------
  // Oilpour: oil on every cell of the line that takes it. True if any did.
  brewOilLine(path) {
    const p = this.player, cells = [];
    this.surfBatch?.(() => {
      for (const [x, y] of path) {
        if (x === p.x && y === p.y) continue;
        const got = this.addSurface?.(x, y, 'oil');
        if (got === 'oil' || got === 'fire') cells.push([x, y]);
      }
    });
    this.surfFx?.();
    if (!cells.length) { this.msg('Oil spatters out of the wand and runs away into the water.', 'magic'); return false; }
    this.fx.push({ t: 'spill', x: cells[0][0], y: cells[0][1], cells });
    this.msg(`A line of lamp oil pours out across ${cells.length} tile${cells.length === 1 ? '' : 's'}, waiting for a spark.`, 'magic');
    this.discover?.('spill');
    return true;
  },
  // Exchange: you and m change places, if each can stand where the other was.
  brewSwap(m) {
    if (!m) return false;
    const p = this.player, d = this.mdef(m);
    this.provoke(m);
    // Out of sight, a swap that fails shows you nothing (an unknown wand stays unknown).
    if (d.boss || d.steady) { if (!this.canSee(m)) return false; this.msg(`${this.cap(this.seenName(m, true))} holds its ground.`, 'warn'); return true; }
    const bad = (x, y) => tileAt(this.level, x, y) === T.DOOR || tileAt(this.level, x, y) === T.CHASM || this.wetAt?.(x, y);
    if (!this.walkableAt(m.x, m.y) || !this.walkableAt(p.x, p.y, m) || bad(m.x, m.y) || bad(p.x, p.y)) {
      if (!this.canSee(m)) return false;
      this.msg(`The spell twists between you and ${this.seenName(m)}, but neither of you can stand where the other is.`, 'dim');
      return true;
    }
    if (!this.roadLanding(m.x, m.y)) {
      if (!this.canSee(m)) return false;
      this.msg(BREW_TEXT.swapRoad(this.seenName(m)), 'dim');
      return true;
    }
    const [px, py, mx, my] = [p.x, p.y, m.x, m.y];
    // Sight as it was before the swap: the sight worked out for your old cell would see m standing on it.
    const seen = this.canSee(m), who = this.seenName(m);
    this.fx.push({ t: 'blink', from: [px, py], to: [mx, my] });
    this.fx.push({ t: 'blink', id: m.id, from: [mx, my], to: [px, py] });
    p.x = mx; p.y = my; m.x = px; m.y = py;
    this.emit('moved', m, mx, my);
    this.lightDirty?.();
    this.afterMove?.({ quiet: true }); // sight again from where you now stand: m seen where it lands (in light, in flames) is named
    const seenNow = seen || this.canSee(m);
    this.artLanded?.(m, seenNow);
    this.msg(`You and ${seenNow ? this.seenName(m) : who} change places!`, 'magic');
    this.discover?.('swapped');
    return true;
  },
  // Beckoning: haul the bolt's target back along its path until it stands beside you.
  brewBeckon(z) {
    const m = z.target;
    if (!m) return false;
    const p = this.player, who = () => this.cap(this.seenName(m, true));
    this.provoke(m);
    const seen0 = this.canSee(m), name0 = who(); // a haul you saw begin, though it ends in the dark, still shows you the wand
    this.fx.push({ t: 'hook', x: m.x, y: m.y, from: [p.x, p.y] });
    // Out of sight, a haul that moves nothing shows you nothing (an unknown wand stays unknown).
    if (this.artSteady?.(m)) { if (!this.canSee(m)) return false; this.msg(`${who()} does not budge.`, 'warn'); return true; }
    const k = z.path.findIndex(([x, y]) => x === m.x && y === m.y);
    let moved = 0;
    for (let j = k - 1; j >= 0 && m.hp > 0; j--) {
      const [x, y] = z.path[j], t = tileAt(this.level, x, y);
      if ((x === p.x && y === p.y) || this.monsterAt(x, y) || !this.walkableAt(x, y, m) || t === T.DOOR || t === T.CHASM) break;
      this.moveMonster(m, x, y);
      moved++;
    }
    if (moved) this.artLanded?.(m, this.canSee(m));
    // Only a haul you saw (begin or end), or one that brought it to your side, shows you anything (an unknown wand stays unknown).
    const beside = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 1, seenNow = this.canSee(m);
    if (moved && beside) this.msg(`${who()} is hauled in to you!`, 'hit');
    else if (!seen0 && !seenNow) return false;
    else if (moved && !seenNow) this.msg(`${name0} is hauled towards you, into the dark.`, 'hit');
    else this.msg(moved ? `${who()} is hauled towards you, but something is in the way.` : `${who()} is tugged, but something is in the way.`, moved ? 'hit' : 'dim');
    return true;
  },
  // Siphoning: damage, and oil for each point into your lantern.
  brewSiphon(m) {
    if (!m) return false;
    const p = this.player, before = m.hp;
    this.provoke(m);
    this.damage(m, this.rng.roll(BREWS.siphon.dice), 'siphon', p);
    const took = Math.max(0, before - Math.max(0, m.hp));
    const gain = Math.min(Math.max(0, p.maxOil - p.oil), took * BREWS.siphon.oil);
    const wasDry = p.oil <= 0;
    p.oil += gain;
    if (!gain && !this.canSee(m)) return false; // no oil, and nothing seen: an unknown wand stays unknown
    this.fx.push({ t: 'drink', x: p.x, y: p.y });
    this.msg(gain ? `Light drains out of ${this.seenName(m)} and runs into your lantern (+${gain} oil).` : `Light drains out of ${this.seenName(m)}, but your lantern is full.`, 'hit');
    if (wasDry && gain) this.lightDirty?.();
    return true;
  },
};
