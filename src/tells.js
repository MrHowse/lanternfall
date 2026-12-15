// Tells, stagger and callouts: the engine side. Mixed into Game.prototype (see
// the bottom of game.js); no DOM here.
//
// A tell is a heavy blow a monster winds up in plain sight. On one turn it picks
// the tiles it will hit (aimed at where you stand now) and the renderer hatches
// them on the floor; on its next turn (or later, for a longer windup) everyone
// still in those tiles, you or monsters, takes the blow. Step out and it lands
// on stone. Hit the monster hard enough while it winds up and it staggers: the
// blow is lost and so is its next turn.
//
// Runtime fields:
//   m.tell   { id, cells: [[x, y]...], due, x, y, aimed: bool }   the blow being wound up
//   m.tellCd the turn before which it will not start another
//   m.guard  { until, countered }   the knight's shield wall
//   s.tellCages [{ depth, until, cells: [[i, tile]...] }]   bone cages waiting to crumble
//
// Callouts are short words that pop over the map ('STAGGERED', 'NEW: ...'):
// game.callout(x, y, text, colour, tier) pushes fx { t: 'callout' }. Render only.
import { T, TILE } from './tiles.js';
import { idx, inside, tileAt } from './mapgen.js';
import { line, dist } from './fov.js';
import { diceRange } from './rng.js';
import {
  TELLS, MONSTER_TELLS, TELL_COOLDOWN, STAGGER_FRAC, STAGGER_FRAC_BOSS, GUARD_ARMOUR, GUARD_COUNTER,
  CAGE_TURNS, FREEZE_TURNS, CONE_HALF_ANGLE,
} from './data/tells.js';

// Tiles a bone cage may grow out of (and gives back afterwards).
const CAGEABLE = new Set([T.FLOOR, T.RUBBLE, T.FUNGUS, T.WATER].filter((t) => t != null));
// Callouts that also teach a Lore of Ruin entry the first time you see them.
const CALLOUT_LORE = { AMBUSH: 'ambush' };
const SHAPE_WORDS = { cone: 'cone', line: 'line', ring: 'ring', leap: 'leap' };

export const tellMethods = {
  // ---------- callouts ----------
  // tier 1: small; 2: bigger, with a short hitstop; 3: also a full-screen pulse.
  callout(x, y, text, colour = '#ffffff', tier = 1) {
    this.fx.push({ t: 'callout', x, y, text: String(text).toUpperCase(), colour, tier: Math.max(1, Math.min(3, tier | 0 || 1)) });
    const lore = CALLOUT_LORE[String(text).toUpperCase()];
    if (lore) this.discover?.(lore);
  },

  // ---------- tell data ----------
  // A monster's tells as full definitions (a def may list ids from TELLS or whole objects).
  tellsOf(m) {
    const d = this.mdef(m);
    const list = d?.tells ?? MONSTER_TELLS[d?.id];
    if (!Array.isArray(list)) return [];
    return list.map((t) => (typeof t === 'string' ? TELLS[t] : t)).filter((t) => t && t.id && t.shape);
  },
  tellDef(m, id = m.tell?.id) { return this.tellsOf(m).find((t) => t.id === id) || TELLS[id] || null; },

  // ---------- geometry ----------
  // The cells a tell covers if `m` aims it at (tx, ty) now.
  tellCells(m, tell, tx, ty) {
    const lv = this.level, cells = [];
    // Open ground only: a blow stops at walls and at things you can see through but not cross (the Nave's glass).
    const see = (x, y) => inside(lv, x, y) && !!TILE[lv.tiles[idx(lv, x, y)]]?.see && !!TILE[lv.tiles[idx(lv, x, y)]]?.walk;
    const clear = (ax, ay, bx, by) => { for (const [x, y] of line(ax, ay, bx, by)) { if (x === bx && y === by) return true; if (!see(x, y)) return false; } return true; };
    const r = tell.range ?? 1;
    if (tell.shape === 'ring') {
      const cx = tell.at === 'target' ? tx : m.x, cy = tell.at === 'target' ? ty : m.y;
      if (r <= 0) return [[cx, cy]];
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        if (!inside(lv, x, y) || (x === m.x && y === m.y)) continue;
        if (tell.at === 'target' ? TILE[lv.tiles[idx(lv, x, y)]]?.walk : see(x, y) && clear(cx, cy, x, y)) cells.push([x, y]);
      }
      return cells;
    }
    if (tell.shape === 'cone') {
      const dx = tx - m.x, dy = ty - m.y, len = Math.hypot(dx, dy) || 1;
      const cos = Math.cos((CONE_HALF_ANGLE * Math.PI) / 180) - 1e-9;
      for (let y = m.y - r; y <= m.y + r; y++) for (let x = m.x - r; x <= m.x + r; x++) {
        if ((x === m.x && y === m.y) || !see(x, y)) continue;
        const ex = x - m.x, ey = y - m.y, el = Math.hypot(ex, ey);
        if ((ex * dx + ey * dy) / (el * len) < cos) continue;
        if (clear(m.x, m.y, x, y)) cells.push([x, y]);
      }
      return cells;
    }
    // line and leap: straight on from the monster through the target, `range` tiles long.
    const d = Math.max(1, dist(m.x, m.y, tx, ty)), k = Math.ceil(r / d) + 1;
    for (const [x, y] of line(m.x, m.y, m.x + (tx - m.x) * k, m.y + (ty - m.y) * k)) {
      if (cells.length >= r || !see(x, y)) break;
      cells.push([x, y]);
    }
    return cells;
  },

  // Would `m` start `tell` against the player this turn (before the dice)?
  tellReady(m, tell, info) {
    const p = this.player;
    // Only in plain sight: a blow you were never shown is not a tell, it is an ambush.
    if (!m.hunting || !info.seesPlayer || !this.canSee(m) || m.status.afraid || m.status.confused || m.peaceful) return false;
    if ((m.tellCd || 0) > this.s.turn) return false;
    if (tell.minPhase && (m.phase || 0) < tell.minPhase) return false;
    const reach = tell.maxRange ?? tell.reach ?? tell.range ?? 1;
    if (info.dd > reach || info.dd < (tell.minRange ?? 1)) return false;
    if (tell.shape === 'line' || tell.shape === 'leap' || tell.at === 'target') { if (!this.clearShot(m, p)) return false; }
    return true;
  },

  // ---------- the turn ----------
  // Called from monsterTurn (one line in game.js) before confusion, abilities, a
  // def's own act() and the 'monsterAct' filter, so nothing else can spend a turn
  // that a stagger took away or that a wind-up has promised. Returns true when
  // it used the turn: staggered, holding a wind-up, or letting the blow land.
  tellHold(m) {
    const s = this.s;
    if (m.status.staggered) {
      if (this.canSee(m)) this.msg(`${this.name(m, true)} reels, off balance.`, 'dim');
      return true;
    }
    if (m.guard && m.guard.until <= s.turn) delete m.guard;
    if (!m.tell) return false;
    const tell = this.tellDef(m);
    // A tell nobody got round to (it slept, it was far away): forget it.
    if (!tell || s.turn > m.tell.due + 2) { this.cancelTell(m); return false; }
    if (s.turn < m.tell.due) return true; // still winding up: holds its pose
    return this.resolveTell(m);
  },

  // The 'monsterAct' filter (src/packs/tells.js): perhaps start a tell. Returns
  // true when it did. (It also holds and resolves, in case tellHold is not wired.)
  tellAct(done, m, info) {
    if (done) return done;
    if (m.status.staggered || m.tell) return this.tellHold(m);
    if (m.status.dazzled) return false; // dazzled by a Flash (src/lanternarts.js): it can't line up a big blow
    for (const tell of this.tellsOf(m)) {
      if (!this.tellReady(m, tell, info)) continue;
      if (!this.rng.chance(tell.chance ?? 0.25)) continue;
      if (this.startTell(m, tell)) return true; // no cells (you in hanging roots): try the next, or the plain blow
    }
    return false;
  },

  startTell(m, tell, tx = this.player.x, ty = this.player.y) {
    const s = this.s, p = this.player;
    const cells = this.tellCells(m, tell, tx, ty);
    if (!cells.length) return false;
    const seen = this.canSee(m);
    m.tell = { id: tell.id, cells, due: s.turn + Math.max(1, tell.windup ?? 1), x: tx, y: ty, aimed: cells.some(([x, y]) => x === p.x && y === p.y), seen };
    if (tell.effect === 'guard') m.guard = { until: m.tell.due, countered: false };
    if (seen) {
      this.msg(`${this.name(m, true)} ${tell.start || 'gathers itself'}.`, 'warn');
      this.interrupt = 'monster';
    }
    this.fx.push({ t: 'tell', id: tell.id, x: m.x, y: m.y, cells, colour: tell.colour || '#ff6a3a', seen });
    return true;
  },

  cancelTell(m) {
    if (m.tell && this.tellDef(m)?.effect === 'guard') delete m.guard;
    delete m.tell;
  },

  // The blow lands. Returns true if it used the monster's turn (a guard does not).
  resolveTell(m) {
    const tell = this.tellDef(m), s = this.s, p = this.player, rng = this.rng;
    const { cells, aimed, seen: shown } = m.tell;
    delete m.tell;
    m.tellCd = s.turn + (tell.cooldown ?? TELL_COOLDOWN);
    if (tell.effect === 'guard') {
      delete m.guard;
      if (this.canSee(m)) this.msg(`${this.name(m, true)} ${tell.verb}.`, 'dim');
      return false;
    }
    const seen = this.canSee(m);
    const Name = seen ? this.name(m, true) : 'Something';
    const has = (x, y) => cells.some(([a, b]) => a === x && b === y);
    // The hound's lunge: it jumps first, as far along as it can.
    if (tell.effect === 'leap') {
      let end = null;
      for (const [x, y] of cells) { if (!this.canStep(m, x, y)) break; end = [x, y]; }
      if (end) this.moveMonster(m, end[0], end[1]);
    }
    const hitP = has(p.x, p.y);
    const victims = s.monsters.filter((o) => o !== m && o.hp > 0 && !o.peaceful && !this.mdef(o).townsfolk && has(o.x, o.y));
    // Words first, so the damage lines follow them.
    if (hitP) this.msg(`${Name} ${tell.verb}. ${tell.hit || (tell.dmg || tell.status ? 'It catches you.' : '')}`.trim(), 'hurt');
    else if (seen || aimed) this.msg(`${Name} ${tell.verb}. ${aimed ? tell.miss || 'You are not there any more.' : ''}`.trim(), aimed ? 'good' : 'warn');
    if (seen || hitP || shown) this.fx.push({ t: 'tellHit', id: tell.id, x: m.x, y: m.y, cells, colour: tell.colour || '#ff6a3a', hitP, seen: seen || shown });
    if (tell.dmg) {
      if (hitP) {
        let n = rng.roll(tell.dmg);
        n = Math.max(1, n - rng.int(0, Math.floor(this.combatOf(p).ac / 2)));
        this.callout(p.x, p.y, (tell.name || 'Hit').split(' ').pop(), tell.colour || '#ff6a3a', this.mdef(m).boss ? 3 : 2);
        m.landing = tell.id; // a death now is this wind-up's doing (monster pages, src/monsterpages.js)
        try { this.damage(p, n, tell.kind || 'melee', m); } finally { delete m.landing; }
        if (p.hp > 0 && tell.status) { if (this.addStatus(p, tell.status, tell.turns || 3)) { this.msg(this.statusMsg(tell.status), 'bad'); if (tell.status === 'burning') p.burnNotYours = true; } } // the fire your burn lights is not yours (src/surfaces.js)
      } else if (aimed && p.hp > 0) {
        this.callout(p.x, p.y, 'DODGED', '#bfe6ff', 1);
        this.discover?.('sidestep');
      }
      for (const o of victims) {
        if (s.over) break;
        const n = rng.roll(tell.dmg);
        const kind = tell.kind === 'fire' ? 'scald' : tell.kind || 'melee'; // monster-set fires don't count as yours
        this.damage(o, n, kind, m);
        if (o.hp > 0 && tell.status && this.addStatus(o, tell.status, tell.turns || 3) && tell.status === 'burning') o.burnNotYours = true; // its burn is not your kill (die)
        if (o.hp > 0 && !o.foe) o.foe = { id: m.id, t: 8 };
        if (this.canSee(o) && this.canSee(m)) { this.msg(`${this.name(o, true)} is caught in it.`, 'info'); this.discover?.('grudge'); }
      }
    }
    if (tell.effect === 'rubble') this.flattenRubble(cells);
    if (tell.effect === 'freeze') {
      const wet = cells.filter(([x, y]) => [T.WATER, T.CANAL].includes(tileAt(this.level, x, y)));
      if (wet.length) this.emit('freeze', wet, FREEZE_TURNS);
    }
    if (tell.effect === 'cage') this.raiseCage(m, cells);
    if (typeof tell.resolve === 'function') { try { tell.resolve(this, m, cells, tell); } catch (e) { console.error('Tell resolve failed:', tell.id, e); } }
    if (!s.over && (tell.noise ?? 5)) this.noise(m.x, m.y, tell.noise ?? 5, 'tell');
    return true;
  },

  // ---------- stagger ----------
  // Called from damage() for every monster hit. A big enough hit cancels a tell
  // being wound up and costs the monster its next turn.
  staggerCheck(m, n) {
    if (!m.tell || m.hp <= 0) return false;
    const tell = this.tellDef(m);
    if (tell?.effect === 'guard') return false; // a shield wall is braced for it
    const d = this.mdef(m);
    if (d.noStagger || n < m.maxHp * (d.boss ? STAGGER_FRAC_BOSS : STAGGER_FRAC)) return false;
    this.cancelTell(m);
    m.status.staggered = 2; // ticks to 1 at the start of its next turn, which it then loses
    if (this.canSee(m)) {
      this.msg(`${this.name(m, true)} staggers, and the blow it was saving goes nowhere.`, 'good');
      this.callout(m.x, m.y, 'STAGGERED', '#ffffff', 2);
      this.discover?.('staggered');
    }
    return true;
  },

  // ---------- the knight's shield wall ----------
  // 'meleeDamage' filter: blows against a raised shield lose 0-6.
  guardMelee(n, att, def) {
    if (!def?.guard || def === this.player || n <= 0) return n;
    return Math.max(0, n - this.rng.int(0, GUARD_ARMOUR));
  },
  // 'hit' and 'miss' events: the first blow you aim at a shield wall is answered.
  guardCounter(att, def) {
    const p = this.player;
    if (att !== p || !def?.guard || def.guard.countered || def.hp <= 0 || p.hp <= 0) return;
    def.guard.countered = true;
    const n = this.rng.roll(GUARD_COUNTER);
    this.msg(`${this.name(def, true)} catches your blow on its shield and drives the rim into you.`, 'hurt');
    this.fx.push({ t: 'bump', id: def.id, x: def.x, y: def.y, dx: Math.sign(p.x - def.x), dy: Math.sign(p.y - def.y) });
    this.callout(p.x, p.y, 'COUNTERED', '#d8c8a8', 1);
    this.damage(p, n, 'shove', def);
  },

  // ---------- the golem's stomp ----------
  flattenRubble(cells) {
    const lv = this.level, done = [];
    for (const [x, y] of cells) {
      const i = idx(lv, x, y);
      if (lv.tiles[i] === T.RUBBLE) { lv.tiles[i] = T.FLOOR; done.push([x, y]); }
    }
    if (done.length) { this.fx.push({ t: 'dust', cells: done }); this.lightDirty?.(); }
    return done.length;
  },

  // ---------- the priest's bone cage ----------
  raiseCage(m, cells) {
    const lv = this.level, s = this.s, p = this.player;
    const cage = { depth: s.depth, until: s.turn + CAGE_TURNS, cells: [] };
    for (const [x, y] of cells) {
      const i = idx(lv, x, y);
      if (!CAGEABLE.has(lv.tiles[i]) || (x === p.x && y === p.y) || this.monsterAt(x, y)) continue;
      if (this.s.items.some((it) => it.x === x && it.y === y)) continue; // w5-polish: never bury an item in a pillar (test-smoke, seed smoke-32)
      if (lv.stairs && lv.stairs.x === x && lv.stairs.y === y) continue;
      // Nothing is buried: items, a set-down lantern and a gutterlight keep their cell.
      const l = p.lantern;
      if (this.itemsAt(x, y).length || (l && !l.carriedBy && l.x === x && l.y === y && (l.depth ?? s.depth) === s.depth) || this.gutterAt?.(x, y)) continue;
      cage.cells.push([i, lv.tiles[i]]);
      lv.tiles[i] = T.PILLAR;
      this.clearSurface?.(x, y); // no oil or fire inside a pillar
    }
    if (!cage.cells.length) return null;
    (s.tellCages ||= []).push(cage);
    lv.version = (lv.version || 0) + 1;
    this.lightDirty?.();
    this.fx.push({ t: 'dust', cells: cage.cells.map(([i]) => [i % lv.w, (i / lv.w) | 0]) });
    return cage;
  },
  // Walking into a cage's bone (P8): say what it is and how long it holds. True if it said.
  cageBump(x, y) {
    const s = this.s, lv = this.level;
    if (!s.tellCages?.length || tileAt(lv, x, y) !== T.PILLAR) return false;
    const i = idx(lv, x, y), c = s.tellCages.find((k) => k.depth === s.depth && k.cells.some(([j]) => j === i));
    if (!c) return false;
    const n = Math.max(1, c.until - s.turn);
    this.msg(`Bone bars the way: the priest’s cage. It crumbles in ${n} turn${n === 1 ? '' : 's'}.`, 'dim');
    return true;
  },
  // 'turn' event: cages whose time is up crumble.
  cageTurn() {
    const s = this.s;
    if (!s.tellCages?.length) return;
    s.tellCages = s.tellCages.filter((c) => {
      if (c.depth !== s.depth || s.turn < c.until) return true;
      this.dropCage(c, true);
      return false;
    });
  },
  dropCage(c, say) {
    const lv = this.level;
    for (const [i, t] of c.cells) if (lv.tiles[i] === T.PILLAR) lv.tiles[i] = t;
    if (lv.lamp?.lit) this.markRing?.(lv.lamp); // a lamp that caught while the pillars stood: only walls stop its ring
    lv.version = (lv.version || 0) + 1;
    this.lightDirty?.();
    if (say) {
      const cells = c.cells.map(([i]) => [i % lv.w, (i / lv.w) | 0]);
      if (cells.some(([x, y]) => this.vis?.[idx(lv, x, y)])) this.msg('The bone cage crumbles back into the floor.', 'info');
      this.fx.push({ t: 'dust', cells });
    }
  },
  // 'leaveLevel' event: nothing carries over to the next visit.
  tellsLeave() {
    const s = this.s;
    for (const c of s.tellCages || []) if (c.depth === s.depth) this.dropCage(c, false);
    s.tellCages = (s.tellCages || []).filter((c) => c.depth !== s.depth);
    for (const m of s.monsters || []) { delete m.tell; delete m.guard; if (m.status) delete m.status.staggered; }
  },

  // ---------- reading tells (renderer, tooltip, bot) ----------
  // Tells you have been shown: [{ m, tell, cells, due }]. A wind-up you saw stays
  // marked even if you step round a corner and lose sight of the monster.
  activeTells(all = false) {
    const out = [];
    for (const m of this.s.monsters || []) {
      if (!m.tell || m.hp <= 0 || (!all && !m.tell.seen && !this.canSee(m))) continue;
      // Asleep, or past the turn tellHold forgets it: no blow is coming.
      if (m.asleep || m.status?.asleep || this.s.turn > m.tell.due + 2) continue;
      const tell = this.tellDef(m);
      if (tell && tell.effect !== 'guard') out.push({ m, tell, cells: m.tell.cells, due: m.tell.due });
    }
    return out;
  },
  // A Set of cell indexes covered by tells you can see.
  tellCellSet(all = false) {
    const lv = this.level, set = new Set();
    for (const t of this.activeTells(all)) for (const [x, y] of t.cells) set.add(idx(lv, x, y));
    return set;
  },
  // The tooltip line: 'Next turn: Overhead smash (3-tile cone, about 13).'
  tellPreview(m) {
    if (!m.tell) return '';
    const tell = this.tellDef(m);
    if (!tell) return '';
    const left = m.tell.due - this.s.turn;
    const when = left <= 1 ? 'Next turn' : `In ${left} turns`;
    if (tell.effect === 'guard') return `Shield raised until its next turn: harder to hurt, and it answers the first blow.`;
    const r = tell.range ?? 1; // as tellCells and tellReady: a tell with no range reaches 1
    const size = tell.shape === 'ring' && r <= 0 ? 'itself' : `${r}-tile ${SHAPE_WORDS[tell.shape] || tell.shape}${tell.at === 'target' ? ' around you' : ''}`;
    let what = '';
    if (tell.dmg) { const [lo, hi] = diceRange(tell.dmg); what = `, about ${Math.round((lo + hi) / 2)}`; }
    else if (tell.effect === 'cage') what = ', walls you in';
    return `${when}: ${tell.name} (${size}${what}).`;
  },
};
