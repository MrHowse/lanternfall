// Spells (Magic and the Chapel, item 1): the Wickwright casts with lantern oil.
// An engine mixin (no DOM), registered at the bottom of src/game.js and wired by
// src/packs/magic.js. The numbers and words are in src/data/magic.js.
//
// The registry holds every spell (and, later, every prayer) in reg.spells, added
// with api.addSpell(def). A calling's `school` ('wick') decides which list it
// learns; a spell is known once the character's level reaches def.level (a pure
// function, knownWorkings(), so nothing about learning is saved).
//
// Casting (cast(id, x, y)): refusals cost no turn and push no effect (a log line
// only). A cast takes a turn, spends its oil, is heard 2 + 2F tiles off (F is
// the dial: Wick 1, Open 2, Blaze 3) and emits 'cast' (def, F, x, y).
//
// Per-run state: s.magic { last: { id, x, y, target }, n: { id: casts } };
// p.ward (what a wick-ward still soaks up, with the status p.status.warded).
// Per-level state (plain JSON, saved with the level): lv.motes [[x, y, until]]
// (Moth-lure's lights, radius 1) and lv.sear [[x, y, until]] (Searing Glass's
// lit line, radius 0). Neither lights umbral ground you have found (the sim-296 rule;
// ground you have not found takes the sear like the chasm it looks like, magic-2).
import { MAGIC, MAGIC_TEXT } from './data/magic.js';
import { T, TILE } from './tiles.js';
import { idx, inside, tileAt, distanceMap } from './mapgen.js';
import { edist } from './fov.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const magicMethods = {
  // ---------- what you know ----------
  // The calling's school ('wick' for a Wickwright), or null.
  magicSchool() { return this.reg.calling?.[this.s?.kit]?.school || null; },
  spellDef(id) { return this.reg.spell?.[id] || null; },
  // Every working of your school, by level (registry order within a level).
  spellList(school = this.magicSchool()) {
    if (!school) return [];
    return (this.reg.spells || []).filter((d) => d.school === school).sort((a, b) => (a.level || 1) - (b.level || 1));
  },
  // The workings you know now: your school's, up to your level.
  knownWorkings() {
    const lvl = this.player?.level || 1;
    return this.spellList().filter((d) => lvl >= (d.level || 1));
  },
  knowsWorking(id) { return this.knownWorkings().some((d) => d.id === id); },

  // ---------- power, cost, reach ----------
  // F: the dial (Wick 1, Open 2, Blaze 3); 0 when there is no flame in hand.
  spellPower() {
    const p = this.player;
    if (!p) return 0;
    this.syncDial();
    if (p.lantern || p.noLantern || !(p.oil > 0)) return 0;
    return Math.max(0, Math.min(3, p.dial | 0));
  },
  // Oil a spell costs you: its cost trimmed by your Wits (only Wits), at least
  // MAGIC.minCost, then the 'spellCost' filter. A spell that costs 0 stays free.
  spellCost(def) {
    if (def?.pays === 'devotion') return this.prayerCost ? this.prayerCost(def) : def.cost || 0; // src/faith.js
    if (!def || def.pays !== 'oil') return def?.cost || 0;
    const base = def.cost || 0;
    if (base <= 0) return 0;
    const save = Math.max(0, this.attrEffects().oilSave || 0);
    const steady = Math.min(0.9, Math.max(0, this.player?.bonus?.spellSave || 0)); // the Steady wick perk (src/data/perks.js)
    return Math.max(0, Math.round(this.ask('spellCost', Math.max(MAGIC.minCost, Math.ceil(base * (1 - save) * (1 - steady))), def)));
  },
  // How far an aimed spell reaches at power F.
  spellRange(def, F = this.spellPower()) {
    if (!def) return 0;
    const R = def.rangeBase != null ? def.rangeBase + (def.rangePerF || 0) * F : def.range ?? 0;
    return R > 0 && def.pays === 'oil' ? R + (this.player?.bonus?.reach || 0) : R; // the Bright working perk
  },
  // The bolt or beam a spell would follow towards (tx, ty) (zapPath's shapes).
  // A bolt stops where you aimed it if it meets nothing first (a wand's flies on).
  // `known`: the aim preview's path (zapPath's known).
  spellPath(def, tx, ty, F = this.spellPower(), known = false) {
    const z = this.zapPath(tx, ty, def.aim === 'beam' ? 'beam' : 'bolt', this.spellRange(def, F), 1, known);
    if (def.aim !== 'beam' && !z.target) {
      const k = z.path.findIndex(([x, y]) => x === tx && y === ty);
      if (k >= 0 && k < z.path.length - 1) { z.path = z.path.slice(0, k + 1); z.end = z.path[k]; }
    }
    return z;
  },
  // Why this working can't be cast now (a line for the log), or null.
  // Spells: a lantern in hand (the lantern arts' rules: not set down, not in
  // town, not swimming), not while carrying the Dawnstone, not shuttered, and
  // the oil it costs. Drink the Flame (cost 0) still works from a dry lantern.
  castBlock(def) {
    const p = this.player;
    if (!def) return MAGIC_TEXT.notYours;
    if (def.school !== this.magicSchool()) return MAGIC_TEXT.notYours;
    if ((p.level || 1) < (def.level || 1)) return MAGIC_TEXT.notYet(def.name, def.level);
    if (def.pays !== 'oil') return this.prayerBlock ? this.prayerBlock(def) : MAGIC_TEXT.notYours; // prayers: src/faith.js
    const why = this.artBlock(def.name, 0);
    if (why) return why;
    if (this.carriesDawnstone?.()) return MAGIC_TEXT.stone;
    this.syncDial();
    const free = this.spellCost(def) <= 0;
    if (p.dial === 0 && !(free && !(p.oil > 0))) return MAGIC_TEXT.shut;
    return this.artBlock(def.name, this.spellCost(def));
  },
  // Things an aimed spell could be pointed at: hostile, in sight, within reach (nearest first).
  // A bolt or beam needs a clear line to it, as it would fly (Playability P9):
  // one seen round a corner, or behind another, is not offered.
  spellTargets(def, F = this.spellPower()) {
    const p = this.player, R = this.spellRange(def, F);
    const flies = def.aim === 'bolt' || def.aim === 'beam';
    const reaches = (m) => {
      if (!flies) return true;
      const z = this.spellPath(def, m.x, m.y, F, true); // by what you know, as the aim (a hidden one in the line does not stop it)
      return def.aim === 'beam' ? z.monsters.includes(m) : z.target === m;
    };
    return this.visibleMonsters().filter((m) => !m.disguised && !m.peaceful && !this.mdef(m).townsfolk && cheb(m.x, m.y, p.x, p.y) <= R && reaches(m))
      .sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
  },

  // ---------- casting ----------
  // Cast working `id` at (tx, ty) (ignored for 'self'). Returns true if it took a turn.
  cast(id, tx, ty) {
    const s = this.s, p = this.player;
    if (s.over) return false;
    const def = this.spellDef(id);
    const why = this.castBlock(def);
    if (why) { this.msg(why, 'dim'); return false; }
    const F = def.pays === 'oil' ? this.spellPower() : 0;
    if (def.aim === 'self' || tx == null) { tx = tx ?? p.x; ty = ty ?? p.y; }
    const no = def.check ? def.check(this, def, tx, ty, F) : null;
    if (no) { this.msg(no, 'dim'); return false; }
    const cost = this.spellCost(def);
    return this.act(() => {
      const ox = p.x, oy = p.y;
      const prayer = def.pays === 'devotion';
      if (def.pays === 'oil') p.oil = Math.max(0, p.oil - cost);
      else if (prayer) p.devotion = Math.max(0, (p.devotion || 0) - cost); // src/faith.js
      const mg = (s.magic ||= { n: {} });
      const target = def.aim === 'self' ? null : this.monsterAt(tx, ty);
      mg.last = { id: def.id, x: tx, y: ty, target: target ? target.id : null, depth: s.depth };
      mg.n[def.id] = (mg.n[def.id] || 0) + 1;
      if (prayer) this.fx.push({ t: 'pray', x: ox, y: oy, id: def.id });
      // A Warden that remembers a votary swallows the first prayer of each phase (src/faith.js).
      const swallowed = prayer && this.prayerSwallowed?.(def);
      if (!swallowed) def.cast(this, def, tx, ty, F);
      this.noise(ox, oy, prayer ? (this.prayerNoise?.() ?? MAGIC.noiseBase) : MAGIC.noiseBase + MAGIC.noisePerF * F, prayer ? 'prayer' : 'spell');
      this.lightDirty();
      if (def.pays === 'oil') this.discover?.('wickwrights');
      if (prayer) { this.discover?.('votaries'); this.emit('pray', def, tx, ty, !!swallowed); }
      else this.emit('cast', def, F, tx, ty);
      return true;
    });
  },
  // The Warden that remembers a wickwright (src/data/warden-memory.js): spells
  // deal it m.memory.spellWard of their damage in its first phase (in every
  // phase at the Warden's tier 2: m.memory.spellWardAll, src/data/warden-tiers.js).
  spellHurt(m, n) {
    const w = m?.memory?.spellWard;
    if (w == null || (m.phase > 0 && !m.memory.spellWardAll)) return n;
    if (!m.spellWardSaid) { m.spellWardSaid = true; this.msg(MAGIC_TEXT.spellWard, 'warn'); } // kept on it, so a save keeps it said
    return Math.max(1, Math.round(n * w));
  },
  // A spell's blow on m (it wakes and hunts you). Damage kind 'fire' or 'light'.
  // Returns the damage it was dealt (after a ward), for a line that counts it.
  spellStrike(m, n, kind) {
    this.provoke(m);
    const k = this.spellHurt(m, n);
    this.damage(m, k, kind, this.player);
    return k;
  },
  // A new level number has been reached (the 'levelUp' event): what the flame learns.
  learnWorkings(level) {
    const school = this.magicSchool();
    if (!school) return;
    for (const d of this.spellList(school)) {
      if ((d.level || 1) !== level) continue;
      this.msg(d.pays === 'oil' ? MAGIC_TEXT.learn(d.name) : (this.prayerLearnText?.(d) || MAGIC_TEXT.learn(d.name)), 'level');
      this.fx.push({ t: 'learn', x: this.player.x, y: this.player.y, id: d.id });
      this.s.learnt = d.id; // for the once-only hint
    }
  },

  // ---------- the per-level lights ----------
  // 'lightSources': motes (radius 1) and searing-glass tiles (radius 0).
  magicLights(list) {
    const lv = this.level, t = this.s?.turn ?? 0;
    if (lv?.motes?.length) for (const [x, y, until] of lv.motes) if (until > t) list.push({ x, y, r: 1, kind: 'mote' });
    if (lv?.sear?.length) for (const [x, y, until] of lv.sear) if (until > t) list.push({ x, y, r: 0, kind: 'sear' });
    return list;
  },
  // 'turn': lights go out on time; an eater beside a mote drinks it; a wick-ward
  // that ran out of time lets go of what it still held.
  magicTurn() {
    const lv = this.level, s = this.s, p = this.player;
    if (p && p.ward != null && !p.status.warded) delete p.ward;
    if (!lv) return;
    const t = s.turn;
    if (lv.motes?.length) {
      const keep = lv.motes.filter(([x, y, until]) => {
        if (until <= t) return false;
        const eater = s.monsters.find((m) => m.hp > 0 && this.mdef(m)?.photic === 'eater' && cheb(m.x, m.y, x, y) <= 1);
        if (eater) {
          if (this.vis?.[idx(lv, x, y)]) this.msg(MAGIC_TEXT.moteEaten, 'info');
          this.fx.push({ t: 'drain', x, y });
          return false;
        }
        return true;
      });
      if (keep.length !== lv.motes.length) { if (keep.length) lv.motes = keep; else delete lv.motes; this.lightDirty(); }
    }
    if (lv.sear?.length) {
      const keep = lv.sear.filter((e) => e[2] > t);
      if (keep.length !== lv.sear.length) { if (keep.length) lv.sear = keep; else delete lv.sear; this.lightDirty(); }
    }
  },
  // A wick-ward soaks up what it can. Called by game.damage() after the
  // 'playerDamage' filter and resistances, so it pays only what would reach you.
  wardSoak(n, target) {
    const p = this.player;
    if (target !== p || !(n > 0) || !p.status.warded || !(p.ward > 0)) return n;
    const take = Math.min(n, p.ward);
    p.ward -= take;
    if (p.ward <= 0) {
      delete p.ward; delete p.status.warded;
      this.msg(MAGIC_TEXT.wardBreak, 'warn');
      this.fx.push({ t: 'wardBreak', x: p.x, y: p.y });
    } else this.msg(MAGIC_TEXT.wardSoak(take), 'dim');
    return n - take;
  },
  // Can light from a spell hold on (x, y)? Not on umbral ground (sim-296).
  spellLightHolds(x, y) {
    const lv = this.level;
    return inside(lv, x, y) && !TILE[tileAt(lv, x, y)]?.umbral;
  },
  // Is (x, y) a walkable floor tile within r of you (Chebyshev), on your map and
  // along a clear line from you? (It may lie in the dark: you aim where you know
  // the floor is.)
  spellSpot(x, y, r) {
    const lv = this.level, p = this.player;
    if (!inside(lv, x, y)) return MAGIC_TEXT.notFloor;
    if (cheb(x, y, p.x, p.y) > r) return MAGIC_TEXT.tooFar(r);
    if (!lv.seen[idx(lv, x, y)] || !this.clearLine(p.x, p.y, x, y)) return MAGIC_TEXT.unseen;
    // Umbral ground you have not found is the rock or chasm it looks like (tileLook).
    if (!this.walkableAt(x, y) || (TILE[tileAt(lv, x, y)]?.umbral && !this.hollowKnown?.(idx(lv, x, y)))) return MAGIC_TEXT.notFloor;
    return null;
  },
};

// ---------- the nine spells: check (a refusal, or null) and cast ----------
// Each takes (game, def, x, y, F). check() must not change the game.
const roll = (g, dice) => g.rng.roll(dice);
export const SPELL_ACTS = {
  ember: {
    check(g, def, x, y, F) {
      const p = g.player;
      if (x === p.x && y === p.y) return MAGIC_TEXT.self;
      if (!g.spellPath(def, x, y, F).path.length) return MAGIC_TEXT.noRoom;
      return null;
    },
    cast(g, def, x, y, F) {
      const p = g.player, z = g.spellPath(def, x, y, F), m = z.target && !g.harmless(z.target) ? z.target : null; // one at peace takes no harm: as Rebuke
      g.msg(MAGIC_TEXT.ember, 'info');
      g.fx.push({ t: 'proj', from: [p.x, p.y], to: z.end, glyph: def.glyph || '*', colour: def.colour, trail: true });
      g.fx.push({ t: 'emberDart', x: z.end[0], y: z.end[1] });
      if (m && g.mdef(m).reflect) {
        g.reflectZap({ shape: 'bolt', bolt: def.glyph || '*', colour: def.colour, reflected: (gg, src) => gg.damage(p, roll(gg, def.dice) + def.perF * F, 'fire', src) }, z);
      } else if (m) {
        g.msg(`The ember strikes ${g.seenName(m)}.`, 'hit');
        g.spellStrike(m, roll(g, def.dice) + def.perF * F, 'fire');
        if (F >= 3 && m.hp > 0 && def.blazeBurn) g.addStatus(m, 'burning', def.blazeBurn);
      } else g.msg(MAGIC_TEXT.emberMiss, 'dim');
      // Oil or grease where it lands catches.
      const [ex, ey] = z.end;
      if (g.flammable?.(g.surfaceAt?.(ex, ey))) { g.addSurface(ex, ey, 'fire'); g.surfFx?.(); }
    },
  },
  ward: {
    cast(g, def, x, y, F) {
      const p = g.player, n = def.wardBase + def.wardPerF * F;
      p.ward = Math.max(p.ward || 0, n);
      p.status.warded = Math.max(p.status.warded || 0, def.turns + 1);
      g.msg(MAGIC_TEXT.ward(p.ward), 'magic');
      g.fx.push({ t: 'ward', x: p.x, y: p.y });
    },
  },
  veil: {
    cast(g, def, x, y, F) {
      const p = g.player, turns = def.hoodBase + def.hoodPerF * F;
      const near = g.s.monsters.filter((m) => m.hp > 0 && !m.asleep && !m.disguised && !m.peaceful && !g.mdef(m).townsfolk
        && edist(m.x, m.y, p.x, p.y) <= def.reach + 0.5 && g.clearLine(m.x, m.y, p.x, p.y));
      // Every hunter in reach is hooded; only those you saw as the shutter closed are counted (as the Flash).
      const seen = new Set(near.filter((m) => g.canSee(m)));
      g.setDial(0, true);
      let n = 0, shrug = 0, unseen = 0;
      for (const m of near) { const r = g.hoodMonster(m, turns); if (r === true) { if (seen.has(m)) n++; else unseen++; } else if (r === 'boss') shrug++; }
      g.msg(MAGIC_TEXT.veil(n, unseen), n ? 'good' : 'info');
      if (shrug) g.msg(MAGIC_TEXT.veilShrug, 'warn');
      g.fx.push({ t: 'veil', x: p.x, y: p.y, r: def.reach });
    },
  },
  lure: {
    check(g, def, x, y) {
      const no = g.spellSpot(x, y, def.range);
      if (no) return no;
      const lv = g.level;
      // Refused for umbral ground you have found; ground you have not is judged in cast(), at full price (as Flicker).
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(lv, x + dx, y + dy) && !g.spellLightHolds(x + dx, y + dy) && g.hollowKnown?.(idx(lv, x + dx, y + dy)) !== false) return MAGIC_TEXT.umbral;
      return null;
    },
    cast(g, def, x, y, F) {
      const lv = g.level, until = g.s.turn + def.turnsBase + def.turnsPerF * F;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(lv, x + dx, y + dy) && !g.spellLightHolds(x + dx, y + dy)) { g.msg(MAGIC_TEXT.lureGutter, 'warn'); return; }
      lv.motes = [...(lv.motes || []).filter((e) => e[0] !== x || e[1] !== y), [x, y, until]];
      g.msg(MAGIC_TEXT.lure, 'magic');
      g.fx.push({ t: 'mote', x, y });
      g.noise(x, y, def.noiseBase + def.noisePerF * F, 'mote');
    },
  },
  mend: {
    check(g) { const p = g.player; return p.hp >= p.maxHp ? 'You are not hurt.' : null; },
    cast(g, def, x, y, F) {
      const p = g.player, before = p.hp;
      g.heal(p, def.healBase + def.healPerF * F);
      g.msg(MAGIC_TEXT.mend(p.hp - before), 'good');
      g.fx.push({ t: 'tallowMend', x: p.x, y: p.y });
    },
  },
  drink: {
    cells(g, def) {
      const p = g.player, lv = g.level, out = [];
      for (let dy = -def.reach; dy <= def.reach; dy++) for (let dx = -def.reach; dx <= def.reach; dx++) {
        const x = p.x + dx, y = p.y + dy;
        if (!inside(lv, x, y) || g.surfaceAt(x, y) !== 'fire') continue;
        if ((dx || dy) && !g.clearLine(p.x, p.y, x, y)) continue;
        out.push([x, y, cheb(x, y, p.x, p.y)]);
      }
      return out.sort((a, b) => a[2] - b[2]);
    },
    check(g, def) {
      const p = g.player, cells = SPELL_ACTS.drink.cells(g, def);
      if (!cells.length && !p.status.burning) return MAGIC_TEXT.noFire;
      if (cells.length && !p.status.burning && p.oil >= p.maxOil) return MAGIC_TEXT.fullOil;
      return null;
    },
    cast(g, def) {
      const p = g.player, cells = SPELL_ACTS.drink.cells(g, def), took = [];
      const room = Math.min(def.max, Math.max(0, p.maxOil - p.oil));
      // Every fire in reach goes out; only the oil it gives is capped.
      for (const [x, y] of cells) { g.clearSurface(x, y); took.push([x, y]); }
      const gain = Math.min(took.length * def.perTile, room);
      p.oil += gain;
      if (took.length) g.msg(MAGIC_TEXT.drink(took.length, gain), 'good');
      if (p.status.burning) { delete p.status.burning; g.msg(MAGIC_TEXT.drinkSelf, 'good'); }
      g.fx.push({ t: 'drinkFlame', x: p.x, y: p.y, cells: took });
    },
  },
  strew: {
    cells(def, x, y, F) {
      if (F >= 3) { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.push([x + dx, y + dy]); return out; }
      return F === 2 ? [[x, y], ...N4.map(([dx, dy]) => [x + dx, y + dy])] : [[x, y]];
    },
    check(g, def, x, y, F) {
      const p = g.player;
      const no = g.spellSpot(x, y, def.range);
      if (no) return no;
      const cells = SPELL_ACTS.strew.cells(def, x, y, F);
      if (cells.some(([cx, cy]) => cheb(cx, cy, p.x, p.y) <= 1)) return MAGIC_TEXT.nearYou;
      if (!cells.some(([cx, cy]) => g.surfaceFits(cx, cy, 'fire'))) return MAGIC_TEXT.notFloor;
      return null;
    },
    cast(g, def, x, y, F) {
      const cells = SPELL_ACTS.strew.cells(def, x, y, F);
      let n = 0;
      g.surfBatch(() => {
        for (const [cx, cy] of cells) {
          if (!g.surfaceFits(cx, cy, 'fire')) continue;
          if (g.surfaceAt(cx, cy) !== 'fire') g.addSurface(cx, cy, 'oil');
          if (g.addSurface(cx, cy, 'fire') === 'fire') n++;
        }
      });
      g.surfFx();
      // Who stands in it now (P6): the fire does its work on their turns. Only what
      // you know is a thing and the fire will take: not a mimic in its disguise, nor
      // the harmless (townsfolk, the Remnants at peace: the fire passes them by).
      const under = n ? cells.filter(([cx, cy]) => { const m = g.monsterAt(cx, cy); return m && !m.disguised && !g.harmless(m) && g.canSee(m) && g.surfaceAt(cx, cy) === 'fire'; }).length : 0;
      g.msg(n ? (under ? MAGIC_TEXT.strewOn(under) : MAGIC_TEXT.strew) : MAGIC_TEXT.strewFizzle, n ? 'info' : 'dim');
      g.fx.push({ t: 'strew', x, y, cells });
    },
  },
  sear: {
    check(g, def, x, y, F) {
      const p = g.player;
      if (x === p.x && y === p.y) return MAGIC_TEXT.self;
      if (!g.spellPath(def, x, y, F).path.length) return MAGIC_TEXT.noRoom;
      return null;
    },
    cast(g, def, x, y, F) {
      const p = g.player, lv = g.level, s = g.s, z = g.spellPath(def, x, y, F);
      g.msg(MAGIC_TEXT.sear, 'info');
      g.fx.push({ t: 'sear', from: [p.x, p.y], path: z.path.map(([a, b]) => [a, b]), colour: def.colour });
      const until = s.turn + def.lightTurns;
      const keep = (lv.sear || []).filter(([a, b, t]) => t > s.turn && !z.path.some(([c, d]) => c === a && d === b));
      // Umbral ground you have not found takes the light like the chasm it looks like (and unweaves, as under
      // your lantern): a dark gap in the beam would give it away. The light lasts lightTurns, so it seals nothing for good.
      const lit = z.path.filter(([a, b]) => g.spellLightHolds(a, b) || g.hollowKnown?.(idx(lv, a, b)) === false).map(([a, b]) => [a, b, until]);
      if (keep.length || lit.length) lv.sear = [...keep, ...lit];
      const hit = z.monsters.filter((m) => m.hp > 0 && !g.harmless(m));
      // Counted only if you see it in the beam's light: sight again first, as the beaconstaff
      // (the beam passes smoke, sight does not; a shadow is seen only on lasting light or beside you).
      g.lightDirty(); g.afterMove({ quiet: true });
      const seen = new Set(hit.filter((m) => g.canSee(m)));
      const unseen = hit.length - seen.size;
      // The line goes in first (kills follow it), and says what it dealt to what you saw once known (P6).
      const line = hit.length ? g.msgRef(MAGIC_TEXT.searHit(seen.size, unseen), 'hit') : null;
      let dealt = 0;
      for (const m of hit) {
        const d = g.mdef(m);
        let n = roll(g, def.dice) + def.perF * F;
        if (g.darkThing?.(d) && !d.noDazzle) n *= 2;
        // What the beam dealt (no more than it had left), not the hp it has now: a
        // glow jelly hands half of what is left to the half it splits off.
        const before = m.hp, k = m.hp > 0 ? g.spellStrike(m, n, 'light') : 0;
        if (seen.has(m)) dealt += Math.max(0, Math.min(before, k));
      }
      if (line && seen.size) line.text = MAGIC_TEXT.searHit(seen.size, unseen, dealt);
    },
  },
  flicker: {
    check(g, def, x, y, F) {
      const lv = g.level, p = g.player, R = g.spellRange(def, F);
      if (x === p.x && y === p.y) return MAGIC_TEXT.noLight;
      const no = g.spellSpot(x, y, R);
      if (no) return no;
      const t = tileAt(lv, x, y);
      // Only a monster you know is there: one unseen (or a mimic in its disguise) is
      // not told by the aim for nothing; cast() meets it, at the full price.
      const m = g.monsterAt(x, y);
      if ((m && g.aimKnows(m)) || t === T.WATER || t === T.CHASM || g.wetAt?.(x, y) || g.surfaceAt?.(x, y) === 'fire' || TILE[t]?.umbral || TILE[t]?.trap) return MAGIC_TEXT.hurt;
      if (!g.walkableAt(x, y)) return MAGIC_TEXT.notFloor;
      if (!g.isLitAt(x, y)) return MAGIC_TEXT.noLight;
      if (g.roadLanding && !g.roadLanding(x, y)) return MAGIC_TEXT.hurt;
      const dm = distanceMap(lv, p.x, p.y, g.passable());
      const d = dm[idx(lv, x, y)];
      if (d < 0 || d > def.pathMult * R) return MAGIC_TEXT.noPath;
      return null;
    },
    cast(g, def, x, y) {
      const p = g.player, fx0 = p.x, fy0 = p.y, m = g.monsterAt(x, y);
      // Something you did not know of holds the tile: the oil and the turn are spent.
      if (m) { if (m.disguised) g.revealMimic(m); g.fx.push({ t: 'flicker', x, y }); g.msg(MAGIC_TEXT.flickerHeld, 'warn'); return; }
      g.fx.push({ t: 'blink', from: [p.x, p.y], to: [x, y] });
      g.fx.push({ t: 'flicker', x, y });
      p.x = x; p.y = y;
      g.msg(MAGIC_TEXT.flicker, 'magic');
      g.lightDirty();
      g.emit('moved', p, fx0, fy0);
      const trap = g.trapAt(x, y);
      if (trap) g.springTrap(trap);
    },
  },
};
