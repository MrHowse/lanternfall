// The Line of the Flame and gutterlights: the engine side (mixed into
// Game.prototype; `this` is the game). The flame in your lantern was lit from the
// ember of the last delver who died, and it remembers how they died. Their own
// lanterns go on burning where they fell, for a few nights.
//
// Run state (plain JSON, saved with the run):
//   s.chron     a copy of the Chronicle as it was when the run began (read-only)
//   s.chronOut  events for the Chronicle, folded in when the run ends
//   s.memories  this run's flame memories (src/data/memories.js)
//   s.flame     { done: {gutterId: act}, shudder, guard: {depth: true}, lean: {depth: true},
//                 trail: {depth, cells, until}, seenGrudge: {monsterId: true}, on }
//   level.gutters  [{ id, x, y, state: 'lit'|'tended'|'dark', seen }]
//
// Wiring (events and filters) lives in src/packs/flame.js; the store itself in src/chronicle.js.
import { Rng, hashSeed } from './rng.js';
import { T, TILE, trapKind } from './tiles.js';
import { randomFloor, distanceMap, idx, inSpecial } from './mapgen.js';
import { dist } from './fov.js';
import { emptyChronicle, normaliseChronicle, registerChronicleReducer, burnOut, LINE_MAX, GUTTERS_MAX } from './chronicle.js';
import { MEMORIES, memoriesFor, memoryFor, aName, theName, causeName, FALL_WINDOW } from './data/memories.js';
import { walkFrom } from './walkroad.js';

export const GUTTER_NIGHTS = 4; // how many nights a fallen lantern burns
export const GUTTER_MIN_OIL = 150; // the least oil a gutterlight holds
export const GUTTER_LIGHT = 3; // its light radius
export const TEND_OIL = 50; // what tending one costs you
export const TEND_NIGHTS = 4; // and what it buys
export const HEIR_MAX = 2; // an item handed down this many times is too worn to hand down again
// The slots an heirloom is picked from. Not 'lens' (src/data/lenses.js): a
// lens has no plus for the handing down to wear (the heirloom's -1), every lens
// is on the Apothecary's shelf for a few hundred gold anyway, and a lens worth
// more than your blade would push the blade out of the Line of the Flame.
export const HEIR_SLOTS = ['weapon', 'armour', 'ring1', 'ring2', 'charm'];

const first = (name) => String(name || 'Someone').split(' ')[0];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
// An heirloom as an item of this run: a charm's rest (a turn of the old run) stays behind.
const heirItem = (item) => { const { ready, waiting, ...rest } = structuredClone(item); return rest; };

export const flameMethods = {
  // Called by newRun once the run state exists. opts.chronicle: the Chronicle (or
  // nothing: an empty one). opts.memories === false turns memories off; daily
  // runs never have them, so everyone plays the same descent.
  chronStart(opts = {}) {
    const s = this.s;
    s.chron = normaliseChronicle(opts.chronicle || emptyChronicle());
    s.chronOut = [];
    s.daily = !!(opts.daily ?? /^daily-/.test(String(s.seed)));
    s.flame = { done: {}, shudder: -999, guard: {}, lean: {}, trail: null, seenGrudge: {}, on: null };
    // Walking a fallen delver's road (src/walkroad.js): their seed, a mark where they fell.
    s.walk = opts.walk ? walkFrom(opts.walk) : null;
    if (s.walk && s.walk.seed !== String(s.seed)) s.walk = null; // only on their own seed
    if (opts.memories === false || s.daily || s.walk) s.flame.off = true; // no memories this descent (and no rite of the chosen flame, src/candles.js)
    s.memories = s.flame.off ? [] : memoriesFor(s.chron.line, MEMORIES);
    this.tierStart?.(opts); // the Warden's long memory: opts.tier, clamped (src/tiers.js)
  },

  // Record something for the Chronicle: { t, ... }. Read when the run ends.
  chronEvent(e) {
    if (!this.s) return;
    (this.s.chronOut ||= []).push(structuredClone(e));
    this.emit('chron', e);
  },

  // This run's memory with that rule id (the first, if several), or null.
  memory(id) { return (this.s.memories || []).find((m) => m.id === id) || null; },
  memories(id) { return (this.s.memories || []).filter((m) => m.id === id); },
  flameState() { return (this.s.flame ||= { done: {}, shudder: -999, guard: {}, lean: {}, trail: null, seenGrudge: {}, on: null }); },

  // ---------- death ----------
  // The best equipped weapon, armour, ring or charm (never a relic), worn a little by
  // the handing down (a weapon or armour a plus worse): { item, label } or null.
  heirloomOf() {
    let best = null, bestV = -1;
    for (const slot of HEIR_SLOTS) {
      const it = this.equipped?.(slot);
      if (!it) continue;
      const d = this.idef(it);
      if (!d || d.relic || d.kind === 'quest') continue;
      const v = this.itemValue ? this.itemValue(it) : (d.value || 1);
      if (v > bestV) { bestV = v; best = it; }
    }
    if (!best || (best.heir || 0) >= HEIR_MAX) return null; // worn out by the handing down
    const item = structuredClone(best);
    delete item.id; delete item.x; delete item.y; delete item.seen; delete item.heirOf; // the label names only the item; heirOf names the new owner
    delete item.cursed; delete item.veiled; // the handing down breaks a curse (src/curses.js)
    delete item.ready; delete item.waiting; // a charm's rest is a turn of this run, not the next (src/charms.js)
    // Worn a plus only where a plus does something: a ring's or a charm's would be a false -1 (stats() reads none).
    if (['weapon', 'armour'].includes(this.idef(best).kind)) item.ench = Math.max(-1, (item.ench || 0) - 1);
    item.heir = (item.heir || 0) + 1;
    item.qty = 1;
    const label = this.itemName(item, false, true);
    item.heirOf = this.player.name || 'Someone';
    return { item, label };
  },

  // The death record this run leaves in the Line of the Flame.
  deathRecord(source, kind) {
    const s = this.s, p = this.player, lv = this.level;
    const killer = source && source !== p && source.type ? source : null;
    const kd = killer ? this.mdef(killer) : null;
    const log = s.log || [];
    return {
      name: p.name || 'Someone', ancestry: s.ancestry || null, calling: s.kit || null,
      depth: s.depth, place: lv?.name || (s.depth ? `Depth ${s.depth}` : 'Emberwell'),
      killer: killer ? killer.type : null, killerName: kd ? kd.name : null,
      killerUnique: !!kd?.unique, killerSnuffs: !!kd?.snuff, killerBoss: !!kd?.boss,
      cause: kind || null, deathBy: s.deathBy || null,
      fell: this.flameState().fellAt != null && s.turn - this.flameState().fellAt <= FALL_WINDOW,
      turn: s.turn, gold: p.gold || 0, oil: Math.round(p.oil || 0), level: p.level,
      heirloom: this.heirloomOf(),
      night: (s.chron?.night || 0) + 1,
      epitaph: log.slice(-2).map((l) => l.text),
      // For walking their road (src/walkroad.js): the seed, where they fell, and how the levels were made.
      // A descent saved before levels had streams of their own has no levelsMade: 0, so it cannot be walked.
      seed: String(s.seed), x: p.x, y: p.y, levels: typeof s.levelsMade === 'number' ? s.levelsMade : 0,
    };
  },

  // Hooked into die(): the player has died (not won).
  flameDeath(source, kind) {
    if (!this.s.chronOut) this.s.chronOut = [];
    this.chronEvent({ t: 'death', rec: this.deathRecord(source, kind) });
  },

  // ---------- gutterlights ----------
  gutters() { return this.level?.gutters || []; },
  gutterAt(x, y) { return this.gutters().find((g) => g.x === x && g.y === y && g.state !== 'dark') || null; },
  gutterDef(id) { return (this.s.chron?.gutters || []).find((g) => g.id === id) || null; },

  // First arrival on a depth: set down the lanterns of the dead who fell here.
  placeGutters() {
    const s = this.s, lv = this.level;
    if (!lv || !s.depth || lv.gutters) return;
    if (s.daily || s.walk) { lv.gutters = []; return; } // the daily descent is the same for everyone; a walked road is as close to their night as can be
    const here = (s.chron?.gutters || []).filter((g) => g.depth === s.depth && !g.holder);
    lv.gutters = [];
    for (const g of here) {
      const rng = new Rng(hashSeed(`${s.seed}:gutter:${g.id}`));
      const far = (min) => (x, y) => !inSpecial(lv, x, y) && !this.trapAt(x, y)
        && !(lv.start && cheb(x, y, lv.start.x, lv.start.y) < min) && !(lv.stairs && cheb(x, y, lv.stairs.x, lv.stairs.y) < min)
        && !lv.gutters.some((o) => cheb(o.x, o.y, x, y) < 3) && !this.monsterAt(x, y);
      const at = randomFloor(lv, rng, far(5)) || randomFloor(lv, rng, far(2));
      if (at) lv.gutters.push({ id: g.id, x: at.x, y: at.y, state: 'lit' });
    }
  },

  // After the first arrival's other placers (a lamp, a night well, a hold) have
  // built where they would, ignoring gutterlights (they come from the Chronicle,
  // and the level must not), one left on what is no longer bare floor is set down
  // again by its own seed. Called by placeRemnants and before the district vault.
  settleGutters() {
    const lv = this.level;
    if ((lv?.gutters || []).some((q) => inSpecial(lv, q.x, q.y) || lv.tiles[idx(lv, q.x, q.y)] !== T.FLOOR || this.monsterAt?.(q.x, q.y))) {
      lv.gutters = null;
      this.placeGutters();
    }
  },

  // Words for a gutterlight: its hover text.
  gutterText(g) {
    const d = this.gutterDef(g.id);
    if (!d) return 'A lantern, burning on its own.';
    const kin = [this.reg.ancestry?.[d.ancestry]?.name, this.reg.calling?.[d.calling]?.name].filter(Boolean).join(' ');
    const by = d.killerName ? `Taken by ${aName(d.killerName)}.` : d.cause ? `Taken by ${causeName(d.cause)}.` : '';
    const ep = (d.epitaph || []).length ? ` "...${d.epitaph.join(' ')}"` : '';
    return `The lantern of ${d.name}${kin ? `, ${kin}` : ''}, night ${d.night}. ${by}${ep}`;
  },

  // Standing on a gutterlight (or pressing g there): the choice.
  offerGutter(g) {
    const d = this.gutterDef(g.id), F = this.flameState(), p = this.player;
    if (!d) return false;
    if (F.done[g.id]) { this.msg(`${first(d.name)}'s lantern burns quietly. You have already done what you came to do here.`, 'dim'); return false; }
    const options = [{ id: 'oil', name: 'Take the oil', desc: `Pour its ${d.oil} oil into your own lantern${p.oil + d.oil > p.maxOil ? ` (you have room for ${Math.max(0, Math.round(p.maxOil - p.oil))})` : ''}. It goes dark for good.` }];
    if (d.heirloom?.item && this.reg.item[d.heirloom.item.type]) options.push({ id: 'heir', name: 'Take the heirloom', desc: `${first(d.name)}'s ${d.heirloom.label}.${['weapon', 'armour'].includes(this.idef(d.heirloom.item)?.kind) ? ' A little worn by the handing down.' : ''} The light stays.` }); // a ring or charm is not worn (heirloomOf)
    options.push({ id: 'tend', name: 'Tend it', desc: `Pour in ${TEND_OIL} of your own oil. It burns ${TEND_NIGHTS} more nights for whoever comes after you.` });
    this.s.pendingChoice = {
      kind: 'gutter', id: g.id, x: g.x, y: g.y,
      title: `${d.name}'s lantern`,
      text: `${this.gutterText(g)} The flame turns towards you, as if it knows you. You may do one thing for it, or with it.`,
      leave: `You leave ${first(d.name)}'s lantern burning.`,
      options,
    };
    this.interrupt = 'choice';
    return true;
  },

  // Take option i of a gutter choice (choose() sends gutter choices here).
  chooseGutter(i) {
    const c = this.s.pendingChoice, p = this.player, lv = this.level;
    const g = (lv.gutters || []).find((q) => q.id === c.id), d = this.gutterDef(c.id), opt = c.options[i];
    if (!g || !d || !opt || p.x !== g.x || p.y !== g.y) { this.s.pendingChoice = null; return false; }
    const F = this.flameState(), who = first(d.name);
    if (opt.id === 'tend' && p.oil < TEND_OIL) { this.msg(`You haven't ${TEND_OIL} oil to spare.`, 'warn'); return false; }
    this.s.pendingChoice = null;
    F.done[g.id] = opt.id;
    if (opt.id === 'oil') {
      const gain = Math.max(0, Math.min(d.oil, p.maxOil - p.oil));
      p.oil += gain;
      g.state = 'dark';
      this.msg(`You tip ${who}'s oil into your own lantern (+${Math.round(gain)}). The other flame goes out with a small sigh.`, 'good');
      this.fx.push({ t: 'gutter', x: g.x, y: g.y, act: 'oil' });
      this.chronEvent({ t: 'gutter', id: g.id, act: 'oil', oil: gain });
    } else if (opt.id === 'heir') {
      const it = this.makeItem(d.heirloom.item.type, { ...heirItem(d.heirloom.item), x: p.x, y: p.y });
      if (this.addToInventory(it)) this.msg(`You take ${who}'s ${d.heirloom.label}. It still remembers the shape of their hand.`, 'loot');
      else { this.s.items.push(it); this.msg(`You lift ${who}'s ${d.heirloom.label}, but your pack is full. You set it down beside the lantern.`, 'warn'); }
      this.fx.push({ t: 'gutter', x: g.x, y: g.y, act: 'heir' });
      this.chronEvent({ t: 'gutter', id: g.id, act: 'heir' });
    } else if (opt.id === 'tend') {
      p.oil -= TEND_OIL;
      g.state = 'tended';
      this.msg(`You trim ${who}'s wick and pour in ${TEND_OIL} of your oil. It will burn a while longer.`, 'story');
      this.fx.push({ t: 'gutter', x: g.x, y: g.y, act: 'tend' });
      this.chronEvent({ t: 'gutter', id: g.id, act: 'tend' });
      this.emit('gutterTend', g); // Magic and the Chapel: tending the fallen gives devotion (src/faith.js)
      this.checkBounties?.(); // a tend contract is done now (src/ledger.js)
    }
    this.lightDirty?.();
    this.afterMove();
    return true;
  },

  // ---------- each turn ----------
  flameTurn() {
    const s = this.s, p = this.player, F = this.flameState();
    if (!s.depth || s.over) return;
    // Dread: a monster that killed one of your line is near.
    const dreads = this.memories('dread');
    if (dreads.length && s.turn - F.shudder >= dreads[0].apply.every) {
      const near = s.monsters.find((m) => m.hp > 0 && !m.disguised && dreads.some((d) => d.rec.killer === m.type) && dist(m.x, m.y, p.x, p.y) <= dreads[0].apply.range);
      if (near) {
        F.shudder = s.turn;
        p.flameShudder = s.turn;
        this.msg('Your flame shudders: something it remembers is near.', 'warn');
        this.interrupt = 'dread';
        this.fx.push({ t: 'shudder', x: p.x, y: p.y });
      }
    }
    // A unique carrying a stolen lantern, seen for the first time.
    for (const m of s.monsters) {
      if (m.hp <= 0 || !m.grudge || F.seenGrudge[m.id] || !this.canSee(m)) continue;
      F.seenGrudge[m.id] = true;
      this.msg(`${this.mdef(m).name} wears ${m.grudge.name}'s lantern. It burns brighter for it.`, 'story');
      this.interrupt = 'grudge';
    }
    // Gutterlights: first sight, and stepping onto one.
    for (const g of this.gutters()) {
      if (g.state === 'dark' || g.seen || !this.vis?.[idx(this.level, g.x, g.y)]) continue;
      g.seen = true;
      const d = this.gutterDef(g.id);
      if (d) { this.msg(`A lantern burns on the floor ahead, all alone. ${d.name}'s, by the look of it.`, 'story'); this.interrupt = 'gutter'; }
    }
    const here = this.gutterAt(p.x, p.y);
    if (here && F.on !== here.id && !F.done[here.id] && !s.pendingChoice) this.offerGutter(here);
    F.on = here ? here.id : null;
  },

  // ---------- arriving on a depth ----------
  flameArrive(info = {}) {
    const s = this.s, lv = this.level, F = this.flameState();
    if (!s.depth || !lv) return;
    if (info.arrive === 'fell') F.fellAt = s.turn; // for 'Remembers the fall'
    if (!info.revisit) this.placeGutters();
    // A unique that took a lantern from your line carries it, and shows it.
    for (const mem of this.memories('grudge-unique')) {
      for (const m of s.monsters) {
        if (m.hp <= 0 || m.type !== mem.rec.killer || m.grudge) continue;
        m.grudge = { name: mem.rec.name, gutter: mem.rec.gutter || null, heirloom: mem.rec.heirloom || null };
        m.maxHp = Math.round(m.maxHp * mem.apply.hp);
        m.hp = m.maxHp;
      }
    }
    // The flame leans towards the stairs down, on the depths above where it last went out.
    const lean = this.memories('way-down').find((m) => s.depth < m.rec.depth);
    if (lean && !F.lean[s.depth] && !info.revisit && lv.stairs) {
      F.lean[s.depth] = true;
      const cells = this.leanCells(lean.apply.tiles);
      if (cells.length) {
        F.trail = { depth: s.depth, cells, until: s.turn + lean.apply.turns };
        this.fx.push({ t: 'ember', cells, until: F.trail.until });
        this.msg('Your flame leans one way, as if it remembers.', 'story');
      }
    }
  },

  // The first n steps of the shortest walk from you to the stairs down.
  leanCells(n) {
    const lv = this.level, p = this.player;
    if (!lv.stairs) return [];
    // Planned over what you know: never through umbral ground you have not found (it is rock or chasm to you),
    // however dark your lantern (shuttered, umbral ground is walkable).
    const pass = this.walkableAt ? (t, j) => this.walkableAt(j % lv.w, (j - (j % lv.w)) / lv.w) && (!TILE[t]?.umbral || this.hollowKnown?.(j) !== false) : null;
    const dm = distanceMap(lv, lv.stairs.x, lv.stairs.y, pass);
    const out = [];
    let x = p.x, y = p.y, d = dm[idx(lv, x, y)];
    if (d < 0) return out;
    while (out.length < n && d > 0) {
      let best = null;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h) continue;
        const v = dm[idx(lv, nx, ny)];
        if (v >= 0 && v < d && (!best || v < best.v || (v === best.v && (dx === 0 || dy === 0)))) best = { x: nx, y: ny, v };
      }
      if (!best) break;
      x = best.x; y = best.y; d = best.v;
      out.push([x, y]);
    }
    return out;
  },

  // ---------- kills ----------
  flameKill(m) {
    if (!m?.grudge) return;
    const s = this.s, gr = m.grudge;
    const drop = (type, extra = {}) => { if (this.reg.item[type]) s.items.push(this.makeItem(type, { x: m.x, y: m.y, ...extra })); };
    if (gr.heirloom?.item) drop(gr.heirloom.item.type, heirItem(gr.heirloom.item));
    drop('oil');
    // Out of your sight not a word: the lantern and its oil lie there to be found
    // (and the lantern's flash is not drawn: die()).
    const seen = this.hush !== m && this.canSee(m);
    if (seen) this.msg(`${gr.name}'s lantern clatters to the floor, still lit. The flame is back in the line.`, 'story');
    this.fx.push({ t: 'gutter', x: m.x, y: m.y, act: 'avenged' });
    if (gr.gutter) this.chronEvent({ t: 'gutter', id: gr.gutter, act: 'avenged', killer: m.type });
    this.checkBounties?.({ quiet: !seen }); // a standing grudge contract is done now (src/carried.js)
  },

  // ---------- filters ----------
  // Light from gutterlights and stolen lanterns ('lightSources').
  flameLights(list) {
    for (const g of this.gutters()) if (g.state !== 'dark') list.push({ x: g.x, y: g.y, r: GUTTER_LIGHT, kind: 'gutter' });
    for (const m of this.s.monsters || []) if (m.hp > 0 && m.grudge) list.push({ x: m.x, y: m.y, r: GUTTER_LIGHT, kind: 'gutter' });
    return list;
  },

  // Bloats and gas vents near you, for the minimap: [{ x, y, kind }].
  mireMarks() {
    const mem = this.memory('mire'), lv = this.level, p = this.player;
    if (!mem || !lv || !this.s.depth) return [];
    const r = mem.apply.range, out = [];
    for (const m of this.s.monsters) if (m.hp > 0 && (m.type === 'bloat' || this.mdef(m)?.burst?.kind === 'poison') && dist(m.x, m.y, p.x, p.y) <= r) out.push({ x: m.x, y: m.y, kind: 'bloat' });
    for (const tr of lv.traps || []) if (tr.kind === 'gas' && dist(tr.x, tr.y, p.x, p.y) <= r) out.push({ x: tr.x, y: tr.y, kind: 'vent' });
    for (let y = Math.max(0, p.y - r); y <= Math.min(lv.h - 1, p.y + r); y++) {
      for (let x = Math.max(0, p.x - r); x <= Math.min(lv.w - 1, p.x + r); x++) {
        if (trapKind(lv.tiles[idx(lv, x, y)]) === 'gas' && dist(x, y, p.x, p.y) <= r && !out.some((o) => o.x === x && o.y === y)) out.push({ x, y, kind: 'vent' });
      }
    }
    return out;
  },

  // A snuffing touch fails once per depth with 'Hates the hush' ('snuffFails').
  hushGuard() {
    const mem = this.memory('hush'), F = this.flameState(), d = this.s.depth;
    if (!mem || (F.guard[d] || 0) >= mem.apply.guard) return false;
    F.guard[d] = (F.guard[d] || 0) + 1;
    this.msg('A cold hand closes over your lantern. Your flame refuses to go out.', 'good');
    this.fx.push({ t: 'shudder', x: this.player.x, y: this.player.y });
    return true;
  },
};

// ---------- the Chronicle's side ----------
// A death joins the line, gives a memory, and (below Emberwell) leaves a gutterlight.
registerChronicleReducer('death', (c, e) => {
  const out = [];
  const rec = { ...(e.rec || {}), night: c.night };
  if (rec.depth > 0) {
    const g = {
      id: `n${c.night}`, depth: rec.depth, place: rec.place, name: rec.name, calling: rec.calling, ancestry: rec.ancestry,
      cause: rec.deathBy || rec.cause, killer: rec.killer, killerName: rec.killerName, night: c.night,
      oil: Math.max(GUTTER_MIN_OIL, rec.oil || 0), heirloom: rec.heirloom || null, nights: GUTTER_NIGHTS, epitaph: rec.epitaph || [],
    };
    if (rec.killerUnique) g.holder = rec.killer;
    rec.gutter = g.id;
    c.gutters.push(g);
    while (c.gutters.length > GUTTERS_MAX) out.push(burnOut(c, c.gutters.shift()));
    out.push(g.holder ? `${rec.killerName} carries ${rec.name}'s lantern now.` : `${rec.name}'s lantern still burns in ${rec.place}${rec.depth ? `, depth ${rec.depth}` : ''}.`);
  }
  c.line.unshift(rec);
  if (c.line.length > LINE_MAX) c.line.length = LINE_MAX;
  const mem = memoryFor(rec);
  // (A unique holding the lantern was said just above: don't say it twice.)
  if (mem && !(mem.id === 'grudge-unique' && out.some((l) => l.includes(`carries ${rec.name}'s lantern`)))) out.push(mem.id === 'dread' ? `The flame remembers ${theName(rec.killerName)}.` : `The flame remembers: ${mem.name}.`);
  return out;
});

// What became of a gutterlight this run.
registerChronicleReducer('gutter', (c, e) => {
  if (e.act === 'avenged') for (const r of c.line) if (r.gutter === e.id) r.avenged = true; // the grudge is settled
  const i = c.gutters.findIndex((g) => g.id === e.id);
  if (i < 0) return null;
  const g = c.gutters[i], who = first(g.name);
  if (e.act === 'oil') { c.gutters.splice(i, 1); return `You burnt the last of ${who}'s oil. Their lantern is dark now.`; }
  if (e.act === 'heir') { const l = g.heirloom?.label; g.heirloom = null; return l ? `You carry ${who}'s ${l}.` : null; }
  if (e.act === 'tend') { g.nights = (g.nights || 0) + TEND_NIGHTS; return `${g.name}'s lantern will burn ${g.nights} more nights.`; }
  if (e.act === 'avenged') {
    c.gutters.splice(i, 1);
    return `${g.killerName || 'Its keeper'} is dead, and ${who}'s lantern has come home.`;
  }
  return null;
});
