#!/usr/bin/env node
// Headless bot + Monte Carlo runner for Lanternfall.
//
//   node tools/sim.mjs [runs] [--seed-prefix x] [--verbose] [--no-mods] [--max-turns N]
//                     [--seed exact-seed] [--trace] [--strict]
//                     [--calling id|all] [--ancestry id|random] [--baseline]
//                     [--tune name=value ...] [--json] [--compare a.json b.json] [--jobs N]
//
// --tune changes a balance number for this run only (repeat it for more), e.g.
// --tune DIAL.2.burn=1.2 or --tune wanderEvery=300. The names are listed in
// src/data/tuning.js. --json prints the results as JSON instead of the report
// (save it with > a.json); --compare a.json b.json prints how two saved results differ.
// --jobs N plays the runs in N processes at once (same seeds, same results, sooner).
//
// The bot makes a character for each run: the calling's recommended attribute
// spread (Wanderer unless --calling says otherwise) and, unless --ancestry names
// one, a random ancestry from those open at the start. --baseline plays the old
// way: default ancestry, 10 in every attribute.
//
// --strict makes the bot use only the engine's pathing (exploreStep, travelStep,
// pathTo) instead of its own monster-ignoring search, to catch places where a
// player using auto-explore would be stuck.
//
// The bot plays through the public Game API only (the same calls the UI makes),
// so anything it gets stuck on is something a player could get stuck on too.
// It prints win rate, depth distribution, causes of death, oil trouble, and a
// list of "stuck" runs (no progress for a long time) with seed and depth, which
// are almost always engine or map bugs worth looking at.
import { Game, buildRegistry, MAX_DEPTH, INV_MAX, recommendedAttr } from '../src/game.js';
import { hashSeed, diceRange } from '../src/rng.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS, OIL_FLASK } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { T, trapKind } from '../src/tiles.js';
import { idx } from '../src/mapgen.js';
import mods from '../mods/index.js';
// What blockedBy() says when a known monster stands in the way (asleep or awake).
const BLOCKED = / is asleep across your path\.| is in your way\./;
import { advanceChronicle, emptyChronicle } from '../src/chronicle.js';
import { DISTRICTS } from '../src/data/districts.js';
import { applyTune } from '../src/data/tuning.js';
import { readFileSync } from 'node:fs';

export function makeRegistry(useMods = true) {
  return buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, useMods ? mods : []);
}

// The character the bot plays for a seed (see the header).
export function botBuild(reg, seed, opts = {}) {
  if (opts.baseline) return opts.calling && opts.calling !== 'all' ? opts.calling : 'wanderer';
  // --calling all: spread the runs over every calling (picked from the seed).
  const calling = opts.calling === 'all' ? reg.callings[hashSeed('calling-' + seed) % reg.callings.length].id : (opts.calling || 'wanderer');
  let ancestry = opts.ancestry && opts.ancestry !== 'random' ? opts.ancestry : null;
  if (!ancestry) {
    const open = reg.ancestries.filter((a) => !a.unlock);
    ancestry = open.length ? open[hashSeed('ancestry-' + seed) % open.length].id : undefined;
  }
  return { calling, ancestry, attr: recommendedAttr(reg, calling, ancestry), name: 'Bot' };
}

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const avgDice = (d) => {
  if (typeof d === 'number') return d;
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(d);
  return m ? (Number(m[1]) * (Number(m[2]) + 1)) / 2 + Number(m[3] || 0) : 0;
};

// r0-lamp: the most turns the bot holds a shuttered wick, waiting for something to step into the ring.
const LAMP_HOLD_MAX = 8;
const PERK_PRIORITY = ['tough', 'brawler', 'keen', 'mend', 'thick', 'a_might', 'nimble', 'a_agility', 'a_grit', 'crit', 'lamp', 'a_wits', 'blood', 'alch', 'fury', 'quiet'];
// Relic charms first: the bot plays with its lantern open, so the oil ones pay every turn.
// Shopping: how many potions of healing to carry, gold kept back for them when
// buying gear, how much gold makes a trip home worth it, gear carried to sell.
const MAX_HEAL = 5, RESERVE = 80, HOME_GOLD = 300, SELL_CARRY = 3;
// SIM_NOSHOP=1: the bot ignores the town (walks straight back down, never recalls) - for comparison.
const NOSHOP = process.env.SIM_NOSHOP === '1';
const CHARM_PRIORITY = ['r_wreath', 'r_ember', 'r_wick', 'ring_might', 'ring_regen', 'brooch_hare', 'ring_ward', 'locket_cinder', 'r_lens', 'ring_shadow', 'lucky_coin', 'ring_light'];
const DANGEROUS = new Set(['ogre', 'knight', 'golem', 'drake', 'warden', 'shambler', 'mimic', 'adder', 'priest', 'shade', 'grisk', 'tollan', 'hollowglass', 'velvetcap', 'crab', 'veil', 'hush']);

// ---------------------------------------------------------------------------
export class Bot {
  constructor(game, opts = {}) {
    this.g = game;
    this.verbose = !!opts.verbose;
    this.trace = !!opts.trace;
    // strict: only use the engine's own pathing (exploreStep/travelStep/pathTo), as a player would.
    this.strict = !!opts.strict;
    this.resting = false;
    this.notes = { trips: 0, recalls: 0, bought: 0, sold: 0, spent: 0, earned: 0, oilOut: 0, oilOutTurns: 0, mapsRead: 0, thrown: 0, quaffedUnknown: 0, readUnknown: 0, rests: 0, fled: 0, forcedExplore: 0, zapped: 0, banished: 0 };
    this.lastReason = '';
    this.chase = 0; this.calm = 0;
    this.mapped = -1;
    game.avoidUmbral = true; // w2-umbral: umbral ground and chasms are walls to the bot (see umbralEscape)
  }

  log(...a) { if (this.trace) console.log(`[t${this.g.s.turn} d${this.g.s.depth} hp${this.g.player.hp}/${this.g.player.maxHp} oil${Math.round(this.g.player.oil)}]`, ...a); }

  inv(type) { return this.g.player.inv.find((it) => it.type === type); }
  knownInv(type) { const it = this.inv(type); return it && this.g.isKnown(it) ? it : null; }
  countOil() { const it = this.inv('oil'); return it ? it.qty : 0; }

  // One decision. Returns false when the game is over.
  step() {
    const g = this.g, p = g.player;
    if (g.s.over) return false;
    this.tellCells = g.tellCellSet ? g.tellCellSet() : null; // w2-tells: fresh every step, before any early return
    if (g.s.pendingPerks) { this.pickPerk(); return true; }
    if (g.s.pendingChoice?.kind === 'gutter') { this.pickGutter(); return true; }
    if (this.lampChoice()) return true; // w3-lamps
    if (g.s.pendingChoice) { this.pickBoon(); return true; }
    g.interrupt = null;
    if (g.s.depth === 0) return this.inTown();
    if (p.oil <= 0) this.notes.oilOutTurns++;
    if (!this.resting) this.tendDial();
    // --- w2-waterglass: keep out of the canals while carrying spare oil, unless there is no dry way on ---
    if (g.level.canals) { if (/^(travel:|no-stairs)/.test(this.lastReason)) this.swimDepth = g.s.depth; g.avoidWater = this.countOil() > 1 && this.swimDepth !== g.s.depth; } else g.avoidWater = false;
    // --- end w2-waterglass ---

    // On the last level, the Dawnstone is the only thing that matters once it is on the floor.
    if (g.s.depth >= MAX_DEPTH && g.s.items.some((it) => it.type === 'dawnstone') && p.hp > p.maxHp * 0.3) {
      if (this.bossLevel()) return true;
    }
    // Hurt by something we can't see (often while resting in the dark): light up, heal if needed.
    if (g.s.hurtTurn >= g.s.turn - 1) {
      if (this.resting) { g.endRest(); this.resting = false; }
      this.tendDial();
      if (p.hp < p.maxHp * 0.35) { const h = this.knownInv('p_heal'); if (h) return g.useItem(h.id); }
    }
    const threats = g.dangers();
    // Something we can't catch (kiting, fleeing): after a while, stop chasing and get on with it.
    const adj = threats.some((m) => cheb(m.x, m.y, p.x, p.y) <= 1);
    if (threats.length && !adj) { this.chase = (this.chase || 0) + 1; this.calm = 0; }
    else if (adj || ++this.calm > 20) this.chase = 0;
    if (this.dodgeTell()) return true; // w2-tells: out of a telegraphed blow first, even when giving up a chase
    if (this.kindleHold(threats)) return true; // r0-lamp: time a lamp's first light
    if (threats.length && !adj && this.shoreStep(threats)) return true; // in the water, with only land-bound things waiting on the quay
    if (threats.length && this.chase > 30 && p.hp > p.maxHp * 0.5) {
      if (this.chase > 80) this.chase = 0;
      this.notes.gaveUpChase = (this.notes.gaveUpChase || 0) + 1;
      return this.explore(true);
    }
    if (threats.length) {
      if (this.resting) { g.endRest(); this.resting = false; }
      return this.fight(threats);
    }
    if (this.resting) {
      const r = g.restStep();
      if (r !== null) { g.endRest(); this.resting = false; this.log('rest end', r); } else return true;
    }
    if (this.relight()) return true; // w3-lamps
    if (this.housekeeping()) return true;
    return this.explore();
  }

  // --- w3-lamps: relight a dead lamp it has seen, with a flask to spare (more than 2) and nothing in sight; never rides the line ---
  lampChoice() {
    const g = this.g, c = g.s.pendingChoice;
    if (!c || !['lamp', 'lampline', 'lamphome'].includes(c.kind)) return false;
    if (c.kind === 'lamp' && (c.options[0]?.id === 'flask' || c.options[0]?.id === 'coax')) g.choose(0);
    else g.declineChoice();
    return true;
  }
  relight() {
    const g = this.g, p = g.player, lv = g.level, s = g.s, l = lv.lamp;
    if (s.kindle) { if (cheb(p.x, p.y, s.kindle.x, s.kindle.y) <= 1) { this.log('coax lamp'); return g.wait(); } return false; }
    if (!l || l.lit || this.lampSkip === s.depth || !lv.seen[idx(lv, l.x, l.y)]) return false;
    if (!l.paid && this.countOil() <= 2) return false;
    if (p.hp < p.maxHp * 0.7 || g.visibleMonsters().some((m) => !g.mdef(m).townsfolk)) return false;
    if (cheb(p.x, p.y, l.x, l.y) === 1) {
      g.interact();
      if (g.s.pendingChoice?.kind === 'lamp') { this.notes.relit = (this.notes.relit || 0) + 1; this.lampChoice(); }
      if (!g.s.kindle) this.lampSkip = s.depth;
      return true;
    }
    const path = g.pathTo((x, y) => cheb(x, y, l.x, l.y) === 1, 200);
    if (!path || !path.length) { this.lampSkip = s.depth; return false; }
    this.log('to lamp');
    return g.stepAlong(path) || ((this.lampSkip = s.depth), false);
  }
  // --- r0-lamp: first light. While kindling (nothing beside it, nothing that
  // shoots, health over half), stay by the lamp; at the last breath of heat,
  // shutter to hold it, since the street was roused and things are coming, and
  // open up once one is in the ring (or after LAMP_HOLD_MAX turns). ---
  kindleHold(threats) {
    const g = this.g, s = g.s, k = s.kindle, p = g.player;
    const release = () => { if (this.lampHold) { this.lampHold = 0; if (p.dial === 0 && p.oil > 0) g.setDial(2, true); } };
    if (!k || k.depth !== s.depth || cheb(p.x, p.y, k.x, k.y) > 1 || p.lantern || p.noLantern || p.oil <= 0) { release(); return false; }
    const adj = threats.some((m) => cheb(m.x, m.y, p.x, p.y) <= 1);
    if (adj || threats.some((m) => g.mdef(m).ranged) || p.hp < p.maxHp * 0.5) { release(); return false; }
    const inRing = threats.length && g.firstLightTargets(k.x, k.y).some((m) => threats.includes(m));
    if (inRing) {
      if (this.lampHold) this.notes.firstLightHeld = (this.notes.firstLightHeld || 0) + 1;
      release();
    } else if (!this.lampHold && g.kindleLeft() <= g.kindleFeed()) {
      // The street was roused when the work began: whatever woke is on its way.
      if (!threats.length && !g.level.lamp?.roused) return false;
      g.setDial(0, true);
      this.lampHold = 1;
    } else if (this.lampHold && ++this.lampHold > LAMP_HOLD_MAX) release();
    this.log(this.lampHold ? 'hold lamp' : 'tend lamp');
    return g.wait();
  }
  // --- end r0-lamp ---
  // --- end w3-lamps ---

  // --- w2-waterglass: swimming, with every threat land-bound (g.canSwim) and none
  // beside us, nothing will come in after us, and fight() would wait for ever (no
  // resting in the water, so health never climbs back). Climb out next to the
  // nearest one and fight it while healthy enough (fight()'s emergency line, or a
  // known healing potion); otherwise swim off and keep exploring. ---
  shoreStep(threats) {
    const g = this.g, p = g.player;
    if (!g.inCanal?.() || threats.some((m) => g.canSwim(m))) return false;
    if (p.hp > p.maxHp * 0.35 || this.knownInv('p_heal')) {
      const near = threats.slice().sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
      for (const m of near) {
        const path = g.pathTo((x, y) => !g.inCanal(x, y) && cheb(x, y, m.x, m.y) <= 1, 60);
        if (path && g.stepAlong(path)) { this.notes.climbedOut = (this.notes.climbedOut || 0) + 1; this.log('climb out at', m.type); return true; }
      }
    }
    const path = this.frontierPath();
    if (path && g.stepAlong(path)) { this.notes.swamOff = (this.notes.swamOff || 0) + 1; this.log('swim off'); return true; }
    return false;
  }
  // --- end w2-waterglass ---

  pickPerk() {
    const g = this.g, ids = g.s.pendingPerks;
    let best = 0, bestR = 1e9;
    ids.forEach((id, i) => { const r = PERK_PRIORITY.indexOf(id); const rr = r < 0 ? 50 : r; if (rr < bestR) { bestR = rr; best = i; } });
    this.log('perk', ids[best]);
    g.choosePerk(best);
  }

  // --- w1-chronicle: gutterlight policy ---
  // Low on oil: take the oil. Otherwise the heirloom if it beats what we wear. Otherwise tend it.
  pickGutter() {
    const g = this.g, p = g.player, c = g.s.pendingChoice, d = g.gutterDef?.(c.id);
    const ids = c.options.map((o) => o.id);
    let pick = 'tend';
    if (p.oil < p.maxOil * 0.4 && ids.includes('oil')) pick = 'oil';
    else if (ids.includes('heir') && d?.heirloom?.item) {
      const it = d.heirloom.item, kind = g.reg.item[it.type]?.kind, cur = kind && g.equipped(kind);
      if (!cur || g.itemValue(it) > g.itemValue(cur)) pick = 'heir';
    }
    if (pick === 'tend' && p.oil < 50 + 100) { g.declineChoice(); this.notes.gutterLeft = (this.notes.gutterLeft || 0) + 1; return; }
    this.notes['gutter_' + pick] = (this.notes['gutter_' + pick] || 0) + 1;
    this.log('gutter', pick);
    g.choose(ids.indexOf(pick));
  }
  // --- end w1-chronicle ---

  // Shrine altars: patch up if hurt, otherwise make the weapon better.
  pickBoon() {
    const g = this.g, p = g.player, opts = g.s.pendingChoice.options.map((o) => o.id);
    const want = [];
    if (p.hp < p.maxHp * 0.5) want.push('mend');
    if (p.oil < 500 && this.countOil() === 0) want.push('oil');
    want.push('bless', 'ward', ...(p.maxHp >= 45 ? ['blood'] : []), 'know', 'oil', 'mend');
    const id = want.find((w) => opts.includes(w));
    const i = id ? opts.indexOf(id) : 0;
    this.notes.boons = (this.notes.boons || 0) + 1;
    this.log('boon', opts[i]);
    if (!g.choose(i)) g.declineChoice();
  }

  // An unused altar we have seen on this level, if any.
  altarTarget() {
    const g = this.g, lv = g.level;
    if (this.altarDone === g.s.depth) return null;
    for (const r of lv.specials || []) {
      if (!r.altar || !lv.seen[idx(lv, r.altar.x, r.altar.y)] || lv.tiles[idx(lv, r.altar.x, r.altar.y)] !== T.ALTAR) continue;
      return r.altar;
    }
    return null;
  }

  // ---- combat ----
  danger(m) {
    const d = this.g.mdef(m);
    return m.hp * avgDice(d.atk) * (d.speed / 100) + (d.ranged ? 20 : 0) + (d.boss ? 1000 : 0);
  }

  fight(threats) {
    const g = this.g, p = g.player;
    const near = threats.map((m) => ({ m, d: cheb(m.x, m.y, p.x, p.y) })).sort((a, b) => a.d - b.d);
    const adjacent = near.filter((x) => x.d <= 1);
    const hpFrac = p.hp / p.maxHp;
    const totalDanger = threats.reduce((s, m) => s + this.danger(m), 0);

    // --- w5-polish: drink before a blow that could kill, not after it ---
    // The two hardest hitters next to us, at their dice's best: if that would
    // finish us, this is the emergency (it used to wait for 35% health, and a
    // Grisk or an ogre can take a third of you in one swing).
    const lethal = adjacent.length && hpFrac < 0.6 && p.hp <= adjacent.map(({ m }) => diceRange(g.mdef(m).atk || 0)[1]).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
    if (lethal) this.notes.lethalHeal = (this.notes.lethalHeal || 0) + 1;
    // --- end w5-polish ---
    // Emergency: low health.
    if (hpFrac < 0.35 || (p.hp < 10 && adjacent.length) || lethal) {
      const heal = this.knownInv('p_heal');
      if (heal) { this.log('quaff heal'); return g.useItem(heal.id); }
      if (hpFrac < 0.2 && adjacent.length && this.umbralEscape()) return true; // w2-umbral
      // Banish the worst thing next to us before running away ourselves.
      if (adjacent.length) {
        const worst = adjacent.slice().sort((a, b) => this.danger(b.m) - this.danger(a.m))[0].m;
        if (!g.mdef(worst).boss && this.zapWith('w_tele', worst)) { this.notes.banished++; return true; }
      }
      if (adjacent.length && adjacent.some(({ m }) => !g.mdef(m).boss) && this.ringBell()) return true;
      const tele = this.knownInv('s_teleport');
      if (tele && adjacent.length) { this.log('teleport'); this.notes.fled++; return g.useItem(tele.id); }
      const fear = this.knownInv('s_fear');
      if (fear && adjacent.length) return g.useItem(fear.id);
      const vig = this.knownInv('p_vigor');
      if (vig) return g.useItem(vig.id);
      // Gamble on an unknown potion: healing is the most common.
      const unk = p.inv.find((it) => g.idef(it).kind === 'potion' && !g.isKnown(it));
      if (unk) { this.notes.quaffedUnknown++; this.log('gamble potion'); return g.useItem(unk.id); }
      const unks = p.inv.find((it) => g.idef(it).kind === 'scroll' && !g.isKnown(it));
      if (unks && adjacent.length) { this.notes.readUnknown++; return g.useItem(unks.id); }
    }

    // Big fights: buffs and area attacks. The bell scatters a crowd.
    if ((totalDanger > 350 || adjacent.length >= 3) && hpFrac < 0.7 && this.ringBell()) return true;
    if (totalDanger > 250 || threats.length >= 3) {
      const storm = this.knownInv('s_lightning');
      if (storm && threats.length >= 2) return g.useItem(storm.id);
      const haste = this.knownInv('p_haste');
      if (haste && !p.status.haste && near[0].d <= 3) return g.useItem(haste.id);
    }

    // Wands first: they don't run out of a stack we need for light or healing.
    if (this.zapAt(near, totalDanger, hpFrac)) return true;

    // Throw something nasty at a dangerous monster that is not yet adjacent.
    if (!adjacent.length || adjacent.every(({ m }) => this.danger(m) < 40)) {
      const tgt = near.filter(({ d }) => d >= 2 && d <= 6).sort((a, b) => this.danger(b.m) - this.danger(a.m))[0];
      if (tgt && this.throwAt(tgt.m, totalDanger)) return true;
    }

    // Melee whatever is adjacent (weakest first, so packs thin out).
    if (adjacent.length) {
      adjacent.sort((a, b) => a.m.hp - b.m.hp);
      const m = adjacent[0].m;
      return g.move(m.x - p.x, m.y - p.y);
    }
    // Approach the nearest threat, unless it is fleeing/out of reach: then carry on exploring.
    // Let monsters come to us if they are hunting and close: we get the first swing.
    const tgt = near[0].m;
    const st = g.describeMonster(tgt).state;
    if (st === 'hunting you' && near[0].d <= 2 && !g.mdef(tgt).ranged) return g.wait();
    for (const { m } of near) {
      const path = g.pathTo((x, y) => cheb(x, y, m.x, m.y) <= 1);
      if (path && this.tellCells?.has(idx(g.level, path[0][0], path[0][1]))) return g.wait(); // w2-tells: don't walk into a blow
      if (path && g.stepAlong(path)) return true;
    }
    return this.explore(true);
  }

  // The Drowned Bell (a relic): everything near flees. Returns true if rung.
  ringBell() {
    const g = this.g, bell = this.inv('r_bell');
    if (!bell || (bell.ready || 0) > g.s.turn) return false;
    this.notes.bells = (this.notes.bells || 0) + 1;
    this.log('ring bell');
    return g.useItem(bell.id);
  }

  throwAt(m, totalDanger) {
    const g = this.g, p = g.player;
    const path = g.throwPath(m.x, m.y);
    if (!path.length) return false;
    const [lx, ly] = path[path.length - 1];
    if (lx !== m.x || ly !== m.y) return false;
    if (cheb(lx, ly, p.x, p.y) < 2) return false;
    const dz = this.danger(m);
    const big = DANGEROUS.has(m.type) || dz > 120 || totalDanger > 200;
    const pick = [];
    const fire = this.knownInv('p_fire'); if (fire && m.hp >= 8) pick.push(fire);
    if (big) {
      const sl = this.knownInv('p_sleep'); if (sl && !g.mdef(m).boss) pick.push(sl);
      const cf = this.knownInv('p_confuse'); if (cf) pick.push(cf);
    }
    const oil = this.inv('oil');
    if (oil && m.hp >= 8 && (big || dz > 60)) {
      const spare = oil.qty >= 3 || (oil.qty >= 2 && p.oil > 600) || (p.oil > 1100 && oil.qty >= 1) || g.mdef(m).boss;
      if (spare) pick.push(oil);
    }
    if (!pick.length) return false;
    this.notes.thrown++;
    this.log('throw', pick[0].type, 'at', m.type);
    return g.throwItem(pick[0].id, m.x, m.y);
  }

  // ---- wands ----
  // Would a zap of this shape at m actually reach it (and not catch us in a blast)?
  zapReaches(shape, m, radius = 1) {
    const g = this.g, p = g.player;
    const z = g.zapPath(m.x, m.y, shape);
    if (shape === 'beam') return z.monsters.includes(m) ? z : null;
    if (z.target !== m) return null;
    if (shape === 'ball' && cheb(z.end[0], z.end[1], p.x, p.y) <= radius) return null;
    return z;
  }

  zapWith(type, m) {
    const g = this.g;
    const it = this.g.player.inv.find((x) => x.type === type && g.isKnown(x) && x.charges > 0);
    if (!it) return false;
    const d = g.idef(it);
    if (g.mdef(m).reflect && ['bolt', 'ball'].includes(d.shape || 'bolt')) return false;
    if (!this.zapReaches(d.shape || 'bolt', m, d.radius ?? 1)) return false;
    this.notes.zapped++;
    this.log('zap', type, 'at', m.type);
    return g.zapWand(it.id, m.x, m.y);
  }

  zapAt(near, totalDanger, hpFrac) {
    const g = this.g, p = g.player;
    const wands = p.inv.filter((it) => g.idef(it).kind === 'wand' && (it.charges > 0 || !g.isKnown(it)));
    if (!wands.length) return false;
    const targets = near.filter(({ d }) => d <= 7).map(({ m, d }) => ({ m, d, dz: this.danger(m) })).sort((a, b) => b.dz - a.dz);
    for (const { m, d, dz } of targets) {
      const md = g.mdef(m);
      const big = DANGEROUS.has(m.type) || dz > 120 || totalDanger > 200;
      // Things that line up behind the target make a beam worth it.
      const lined = this.zapReaches('beam', m)?.monsters.length || 0;
      if (md.shadow && this.zapWith('w_light', m)) return true;
      if (big && d <= 2 && hpFrac < 0.5 && !md.boss && this.zapWith('w_tele', m)) { this.notes.banished++; return true; }
      if (m.hp >= 8 && (big || lined >= 2) && this.zapWith('w_lightning', m)) return true;
      if (m.hp >= 8 && d >= 2 && (big || totalDanger > 150) && this.zapWith('w_fire', m)) return true;
      if (big && m.hp > 15 && !m.status.slow && !md.boss && this.zapWith('w_slow', m)) return true;
      if (big && m.hp > 15 && !m.status.confused && !md.boss && d >= 2 && this.zapWith('w_confuse', m)) return true;
      if (m.hp >= 6 && (big || dz > 40) && this.zapWith('w_sparks', m)) return true;
      // Unknown wand: try it on something worth hitting, from a safe distance.
      if (big && d >= 2 && !md.reflect) {
        const unk = wands.find((it) => !g.isKnown(it));
        if (unk && this.zapReaches('bolt', m)) { this.notes.zapped++; this.log('zap unknown at', m.type); return g.zapWand(unk.id, m.x, m.y); }
      }
    }
    return false;
  }

  // ---- out of combat ----
  housekeeping() {
    const g = this.g, p = g.player;
    const inv = p.inv;
    // Equipment upgrades.
    // A growing relic blade is worth keeping while it still has room to grow.
    const wScore = (it) => { const d = g.idef(it); return (0.8 + ((d.acc || 0) + 3 * (it.ench || 0)) / 100) * (avgDice(d.dmg) + (it.ench || 0) + p.bonus.dmg) + (d.onKill && (it.grown || 0) < 5 ? 1.5 : 0); };
    const aScore = (it) => { const d = g.idef(it); return d.ac + (it.ench || 0) + (d.dodge || 0) / 8 + (d.deflect || 0) * 4 + (d.shroud ? 0.6 : 0); };
    for (const [kind, score] of [['weapon', wScore], ['armour', aScore]]) {
      const cur = g.equipped(kind);
      let best = cur, bs = cur ? score(cur) : -1;
      for (const it of inv) if (g.idef(it).kind === kind && score(it) > bs + 0.01) { best = it; bs = score(it); }
      if (best && best !== cur) { this.log('equip', best.type); return g.toggleEquip(best.id); }
    }
    const charm = g.equipped('charm');
    const crank = (it) => { const r = CHARM_PRIORITY.indexOf(it.type); return r < 0 ? 40 : r; };
    for (const it of inv) if (g.idef(it).kind === 'charm' && (!charm || crank(it) < crank(charm))) return g.toggleEquip(it.id);

    // Drop junk: unequipped gear that is worse than what we wear, known bad scrolls.
    // The most valuable few pieces are carried home to sell while there is room.
    const keep = new Set(inv.filter((it) => ['weapon', 'armour', 'charm'].includes(g.idef(it).kind) && !g.isEquipped(it))
      .sort((a, b) => g.itemValue(b) - g.itemValue(a)).slice(0, inv.length <= INV_MAX - 5 && !NOSHOP ? SELL_CARRY : 0).filter((it) => g.itemValue(it) >= 60).map((it) => it.id));
    for (const it of inv) {
      const d = g.idef(it);
      if ((d.kind === 'weapon' || d.kind === 'armour' || d.kind === 'charm') && !g.isEquipped(it) && !keep.has(it.id)) return g.drop(it.id);
      if (d.id === 's_summon' && g.isKnown(it)) return g.drop(it.id);
      // The bot fights hand to hand: ammunition is dead weight.
      if (d.kind === 'ammo') return g.drop(it.id);
      // The bot has no use for digging, and an empty wand is dead weight without recharging.
      if (d.kind === 'wand' && g.isKnown(it) && (d.id === 'w_dig' || (it.charges <= 0 && !this.knownInv('s_recharge')))) return g.drop(it.id);
    }

    // Use permanently-good consumables.
    for (const id of ['p_vigor', 's_weapon', 's_armour']) { const it = this.knownInv(id); if (it) return g.useItem(it.id); }
    const rc = this.knownInv('s_recharge');
    if (rc && inv.some((it) => g.idef(it).kind === 'wand' && g.isKnown(it) && it.charges <= 1)) return g.useItem(rc.id);
    // Read mapping on arrival on a level.
    const map = this.knownInv('s_map');
    if (map && this.mapped !== g.s.depth && g.s.depth < MAX_DEPTH) { this.mapped = g.s.depth; this.notes.mapsRead++; return g.useItem(map.id); }

    // Heal up. Poison: drink healing if it would kill us.
    if (p.status.poison && p.hp <= p.status.poison + 2) { const h = this.knownInv('p_cleanse') || this.knownInv('p_heal'); if (h) return g.useItem(h.id); }
    if ((p.status.poison > 4 || p.status.slow || p.status.confused) && this.knownInv('p_cleanse')) return g.useItem(this.knownInv('p_cleanse').id);
    if (p.hp < p.maxHp * 0.7 || p.status.poison) {
      this.resting = true; this.notes.rests++;
      const r = g.restStep();
      if (r !== null) { g.endRest(); this.resting = false; } else return true;
    }

    // Supplies gone (or a fat purse): read a scroll of recall and go shopping.
    const rec = this.knownInv('s_recall');
    if (rec && !g.s.recall && g.s.depth >= 2 && g.s.depth < MAX_DEPTH && this.wantHome()) { this.notes.recalls++; this.log('recall home'); return g.useItem(rec.id); }

    // Refuel.
    const oil = this.inv('oil');
    if (oil && p.oil <= p.maxOil - OIL_FLASK) { this.log('refuel'); return g.useItem(oil.id); }
    const lamp = this.knownInv('p_lampblood');
    if (lamp && p.oil <= 300) { this.log('lampblood'); return g.useItem(lamp.id); }
    this.tendDial();

    // Identify unknowns while safe and healthy. Keep one unknown potion as an emergency gamble
    // only if we have no healing at all.
    if (p.hp >= p.maxHp * 0.8) {
      const hasHeal = !!this.knownInv('p_heal');
      const unkP = inv.filter((it) => g.idef(it).kind === 'potion' && !g.isKnown(it));
      if (unkP.length && (hasHeal || unkP.length > 1 || unkP[0].qty > 1)) { this.notes.quaffedUnknown++; this.log('id potion'); return g.useItem(unkP[0].id); }
      const unkS = inv.find((it) => g.idef(it).kind === 'scroll' && !g.isKnown(it));
      if (unkS) { this.notes.readUnknown++; this.log('id scroll'); return g.useItem(unkS.id); }
    }
    return false;
  }

  explore(inFight = false) {
    const g = this.g, p = g.player, lv = g.level;
    // Kill sleeping things that are next to us (free critical hit) unless they are terrifying.
    for (const m of g.visibleMonsters()) {
      if (m.asleep && cheb(m.x, m.y, p.x, p.y) <= 1 && (this.danger(m) < 300 || p.hp > p.maxHp * 0.8)) return g.move(m.x - p.x, m.y - p.y);
    }
    const lowOil = p.oil < 250 && !this.inv('oil');
    const stairsKnown = lv.stairs && lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)];
    if (!(lowOil && stairsKnown)) {
      let r = inFight ? 'fight' : g.exploreStep();
      // The only way on is over a known trap: the engine warned us; step on it.
      if (r === 'blocked' && g.s.trapWarn != null) r = g.exploreStep();
      if (r === null) { this.lastReason = 'explore'; return true; }
      if (r === 'blocked' || r === 'fight' || (typeof r === 'string' && r.startsWith('Not with '))) {
        // Explore by hand, treating visible monsters as passable (we will fight what we bump into).
        const path = this.frontierPath();
        if (path) { this.notes.forcedExplore++; if (g.stepAlong(path)) return true; }
      }
      if (typeof r === 'string' && BLOCKED.test(r) && this.attackBlocker()) return true;
      this.lastReason = r;
    }
    if (lv.depth >= MAX_DEPTH) return this.bossLevel();
    const altar = this.altarTarget();
    if (altar) {
      if (p.x === altar.x && p.y === altar.y) { if (!g.interact()) this.altarDone = g.s.depth; return true; }
      const r = g.travelStep(altar.x, altar.y);
      if (r === null) return true;
      this.altarDone = g.s.depth;
    }
    if (stairsKnown) {
      if (p.x === lv.stairs.x && p.y === lv.stairs.y) {
        if (p.hp < p.maxHp * 0.85 && !p.status.poison) { this.resting = true; const r = g.restStep(); if (r === null) return true; g.endRest(); this.resting = false; }
        this.log('descend');
        return g.descend();
      }
      const r = g.travelStep(lv.stairs.x, lv.stairs.y);
      if (r === null) return true;
      // Something sleeping in the way: path through it and attack.
      if (BLOCKED.test(r) && this.attackBlocker()) return true;
      const path = this.strict ? null : this.pathIgnoringMonsters((x, y) => x === lv.stairs.x && y === lv.stairs.y);
      if (path && g.stepAlong(path)) return true;
      // Stairs seen from afar but no known route yet: keep exploring.
      const fr = this.frontierPath();
      if (fr && g.stepAlong(fr)) return true;
      if (this.umbralUnstick()) return true; // w2-umbral
      this.lastReason = 'travel:' + r;
      return g.wait();
    }
    // Nothing left to explore and no stairs seen: try a map, then teleport, else wait.
    const map = this.knownInv('s_map') || this.knownInv('s_teleport');
    if (map) return g.useItem(map.id);
    const path = this.frontierPath();
    if (path && g.stepAlong(path)) return true;
    if (this.umbralUnstick()) return true; // w2-umbral
    this.lastReason = 'no-stairs:' + this.lastReason;
    return g.wait();
  }

  // ---- Emberwell ----
  wScore(it) { const g = this.g, d = g.idef(it); return (0.8 + ((d.acc || 0) + 3 * (it.ench || 0)) / 100) * (avgDice(d.dmg) + (it.ench || 0) + g.player.bonus.dmg) + (d.onKill && (it.grown || 0) < 5 ? 1.5 : 0); }
  aScore(it) { const d = this.g.idef(it); return d.ac + (it.ench || 0) + (d.dodge || 0) / 8 + (d.deflect || 0) * 4 + (d.shroud ? 0.6 : 0); }
  heals() { return this.knownInv('p_heal')?.qty || 0; }
  wantHome() {
    const g = this.g, p = g.player, heal = this.heals();
    if (NOSHOP) return false;
    if (heal === 0 && this.countOil() === 0 && p.oil < 500) return true;
    if (heal === 0 && p.hp < p.maxHp * 0.5) return true;
    return (p.gold || 0) >= HOME_GOLD && heal <= 1;
  }

  // In town: walk round the shops (sell, then buy), rest up, then head down,
  // by scroll of recall when we have a spare one, else by the stairs.
  inTown() {
    const g = this.g, p = g.player, lv = g.level;
    if (!this.plan || this.plan.trip !== g.s.town.trips) {
      this.plan = { trip: g.s.town.trips, todo: ['salvage', 'smith', 'general', 'chapel'] };
      this.notes.trips++;
    }
    const plan = this.plan;
    if (NOSHOP) plan.todo = [];
    if (g.s.shop) {
      const id = g.s.shop;
      this.trade(id);
      plan.todo = plan.todo.filter((x) => x !== id);
      g.leaveShop();
      return true;
    }
    while (plan.todo.length) {
      const door = lv.shops.find((x) => x.id === plan.todo[0]);
      if (!door) { plan.todo.shift(); continue; }
      if (p.x === door.x && p.y === door.y) { if (g.interact()) return true; plan.todo.shift(); continue; }
      const r = g.travelStep(door.x, door.y);
      if (r === null) return true;
      plan.todo.shift();
    }
    if (this.housekeeping()) return true;
    if (p.hp < p.maxHp || p.status.poison) { const r = g.restStep(); if (r === null) return true; g.endRest(); }
    if (g.s.recall) return g.wait();
    const rec = this.knownInv('s_recall');
    if (rec && rec.qty >= 2 && g.s.stats.deepest >= 3) { this.log('recall down'); return g.useItem(rec.id); }
    if (p.x === lv.stairs.x && p.y === lv.stairs.y) return g.descend();
    const r = g.travelStep(lv.stairs.x, lv.stairs.y);
    return r === null ? true : g.wait();
  }

  trade(id) {
    const g = this.g, p = g.player;
    const pay = (it) => { const c = g.buyPrice(it, id); if (c > (p.gold || 0)) return false; if (!g.buy(id, it.id)) return false; this.notes.bought++; this.notes.spent += c; return true; };
    const stock = () => g.shopStock(id);
    // Sell what we carried home (the smith pays better for gear).
    for (const it of p.inv.slice()) {
      const d = g.idef(it);
      const junk = (['weapon', 'armour', 'charm'].includes(d.kind) && !g.isEquipped(it)) || (d.id === 's_summon' && g.isKnown(it)) || (d.id === 'w_dig' && g.isKnown(it));
      if (!junk || !g.shopBuys(id, it)) continue;
      if (id === 'salvage' && ['weapon', 'armour', 'charm'].includes(d.kind) && g.shopBuys('smith', it)) continue;
      const c = g.sellPrice(it, id);
      if (g.sell(id, it.id)) { this.notes.sold++; this.notes.earned += c; }
    }
    if (id === 'smith') {
      // Better armour or weapon, if it leaves enough for healing potions.
      for (const [kind, score] of [['armour', (x) => this.aScore(x)], ['weapon', (x) => this.wScore(x)]]) {
        const cur = g.equipped(kind), base = cur ? score(cur) : -1;
        const best = stock().filter((it) => g.idef(it).kind === kind && score(it) > base + 0.5 && g.buyPrice(it, id) <= (p.gold || 0) - RESERVE)
          .sort((a, b) => score(b) - score(a))[0];
        if (best && pay(best)) { const it = p.inv.find((x) => x.type === best.type && !g.isEquipped(x)); if (it) g.toggleEquip(it.id); }
      }
    }
    if (id === 'general') {
      const want = [['p_heal', 3], ['oil', 2], ['s_recall', g.s.stats.deepest >= 3 ? 2 : 0], ['p_heal', MAX_HEAL], ['oil', 3]];
      for (const [type, n] of want) {
        for (let k = 0; k < 10; k++) {
          const have = p.inv.find((x) => x.type === type)?.qty || 0;
          const it = stock().find((x) => x.type === type);
          if (have >= n || !it || !pay(it)) break;
        }
      }
      const fill = (g.shopDef(id).services || []).find((v) => v.id === 'fill');
      if (fill && fill.cost(g) != null && fill.cost(g) <= (p.gold || 0)) g.service(id, 'fill');
    }
    if (id === 'chapel' && (p.hp < p.maxHp * 0.7 || p.status.poison)) g.service(id, 'tend');
  }

  // The engine said a known monster blocks the way: go and hit the nearest one.
  attackBlocker() {
    const g = this.g, p = g.player;
    const m = g.blocker;
    if (m && m.hp > 0) {
      if (cheb(m.x, m.y, p.x, p.y) <= 1) return g.move(m.x - p.x, m.y - p.y);
      const path = g.pathTo((x, y) => cheb(x, y, m.x, m.y) <= 1);
      if (path && g.stepAlong(path)) return true;
    }
    return false;
  }

  // --- w2-umbral: a known chasm next to us is the last way out (under 20% health, no healing). ---
  umbralEscape(any = false) {
    const g = this.g, p = g.player, lv = g.level;
    if (g.s.depth <= 0 || g.s.depth >= MAX_DEPTH - 1 || g.carriesDawnstone?.()) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if ((!dx && !dy) || x < 0 || y < 0 || x >= lv.w || y >= lv.h || lv.tiles[idx(lv, x, y)] !== T.CHASM || (!any && !lv.seen[idx(lv, x, y)]) || g.monsterAt(x, y)) continue;
      g.avoidUmbral = false;
      const depth = g.s.depth;
      if (!g.move(dx, dy)) g.move(dx, dy); // the first step only warns
      g.avoidUmbral = true;
      if (g.s.depth !== depth) { this.notes.jumped = (this.notes.jumped || 0) + 1; this.log('jumped into a chasm'); return true; }
    }
    return false;
  }
  // Teleported into an umbral room (a ledge, a sealed cache): shutter, walk out
  // over the umbral ground, and carry on. If the way out is lit, jump instead.
  umbralUnstick() {
    const g = this.g, p = g.player, lv = g.level;
    if (g.s.depth <= 0 || !lv.umbral?.length) return false;
    const room = (lv.specials || []).find((r) => r.umbral && p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h);
    if (!room) return false;
    const inRoom = (x, y) => x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
    const umbral = new Set(lv.umbral), odd = (x, y) => umbral.has(idx(lv, x, y));
    const was = p.dial;
    if (was > 0) g.setDial(0, true);
    g.avoidUmbral = false;
    let moved = false;
    for (let k = 0; k < 40 && !g.s.over; k++) {
      if (g.level !== lv || (!inRoom(p.x, p.y) && !odd(p.x, p.y))) break;
      // Out of the room, or at least into its arch (what lies past it is not on the map yet).
      const onOdd = odd(p.x, p.y);
      const path = g.findPath((x, y) => !inRoom(x, y) && (!odd(x, y) || !onOdd) && lv.tiles[idx(lv, x, y)] !== T.CHASM, false, null);
      if (!path || path.some(([x, y]) => lv.tiles[idx(lv, x, y)] === T.CHASM) || !g.stepAlong(path)) break;
      moved = true;
    }
    g.avoidUmbral = true;
    if (lv === g.level && !inRoom(p.x, p.y) && !odd(p.x, p.y) && was > 0) g.setDial(was, true);
    if (moved) { this.notes.unstuck = (this.notes.unstuck || 0) + 1; this.log('walked out of an umbral room'); return true; }
    // No dark way out: the drop, if there is one.
    const depth = g.s.depth;
    if (this.umbralEscape(true)) return true;
    // --- w5-polish: no drop right beside us either: walk to the nearest edge and jump next time ---
    // (sim-166: teleported onto a ledge whose bridge ran off into the unmapped dark, it waited for ever.)
    const edge = g.findPath((x, y) => lv.tiles[idx(lv, x, y)] !== T.CHASM && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < lv.w && y + dy < lv.h && lv.tiles[idx(lv, x + dx, y + dy)] === T.CHASM), false, (t) => t === T.CHASM);
    if (edge && edge.length && g.stepAlong(edge)) { this.notes.toEdge = (this.notes.toEdge || 0) + 1; return true; }
    // --- end w5-polish ---
    return g.s.depth !== depth;
  }
  // --- end w2-umbral ---
  // --- w2-tells: step out of telegraphed blows, and path around them ---
  // Cells under any tell we can see are kept in this.tellCells for this turn
  // (bfs and the approach in fight() avoid them). Standing in one, step to the
  // free neighbour outside it with the fewest awake monsters next to it.
  dodgeTell() {
    const g = this.g, p = g.player, lv = g.level;
    this.tellCells = g.tellCellSet ? g.tellCellSet() : null;
    const cells = this.tellCells;
    if (!cells || !cells.size || !cells.has(idx(lv, p.x, p.y))) return false;
    let best = null, bestScore = -Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if ((!dx && !dy) || !g.isFree(x, y) || cells.has(idx(lv, x, y)) || trapKind(lv.tiles[idx(lv, x, y)])) continue;
      const score = -g.s.monsters.filter((m) => m.hp > 0 && !m.asleep && cheb(m.x, m.y, x, y) <= 1).length;
      if (score > bestScore) { bestScore = score; best = [dx, dy]; }
    }
    if (!best) return false;
    this.notes.dodged = (this.notes.dodged || 0) + 1;
    this.log('dodge tell');
    return g.move(best[0], best[1]);
  }
  // --- end w2-tells ---

  // --- w1-lantern: the dial. Open, except Blaze beside the Warden with oil to spare. ---
  // (The bot never sets the lantern down. Pathing above uses game.walkableAt and
  // searches afresh every step, so a change to lv.version needs no cache reset.)
  tendDial() {
    const g = this.g, p = g.player;
    if (p.oil <= 0 || p.lantern || p.noLantern || this.lampHold) return;
    const warden = g.s.depth >= MAX_DEPTH && g.s.monsters.some((m) => m.hp > 0 && g.mdef(m).boss && cheb(m.x, m.y, p.x, p.y) <= 1);
    const want = warden && p.oil > 400 ? 3 : 2;
    if (p.dial !== want) g.setDial(want, true);
  }
  // --- end w1-lantern ---

  bossLevel() {
    const g = this.g, p = g.player;
    const stone = g.s.items.find((it) => it.type === 'dawnstone');
    if (stone) {
      const path = this.pathIgnoringMonsters((x, y) => x === stone.x && y === stone.y);
      if (path && g.stepAlong(path)) return true;
    }
    const w = g.s.monsters.find((m) => g.mdef(m).boss);
    if (w) {
      const path = this.pathIgnoringMonsters((x, y) => cheb(x, y, w.x, w.y) <= 1);
      if (path && path.length && g.stepAlong(path)) return true;
      if (cheb(w.x, w.y, p.x, p.y) <= 1) return g.move(w.x - p.x, w.y - p.y);
    }
    this.lastReason = 'boss-level';
    return g.wait();
  }

  // BFS over seen walkable tiles that ignores monsters (we attack whatever we bump).
  // Steers around known traps and altars when there is another way.
  pathIgnoringMonsters(isGoal) {
    return this.bfs(isGoal, true) || this.bfs(isGoal, false);
  }

  bfs(isGoal, avoidTraps) {
    const g = this.g, lv = g.level, p = g.player;
    const n = lv.w * lv.h, prev = new Int32Array(n).fill(-1);
    const start = idx(lv, p.x, p.y); prev[start] = start;
    const q = [start];
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % lv.w, y = (i / lv.w) | 0;
      if (i !== start && isGoal(x, y, i)) {
        const path = [];
        for (let c = i; c !== start; c = prev[c]) path.push([c % lv.w, (c / lv.w) | 0]);
        return path.reverse();
      }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h) continue;
        const j = idx(lv, nx, ny);
        const t = lv.tiles[j];
        if (prev[j] >= 0 || !lv.seen[j] || !g.walkableAt(nx, ny)) continue;
        if (avoidTraps && (trapKind(t) || t === T.ALTAR)) continue;
        if (this.tellCells?.has(j) && !isGoal(nx, ny, j)) continue; // w2-tells
        prev[j] = i; q.push(j);
      }
    }
    return null;
  }

  frontierPath() {
    const g = this.g, lv = g.level;
    const search = this.strict ? (goal) => g.pathTo(goal) : (goal) => this.pathIgnoringMonsters(goal);
    return search((x, y) => {
      if (g.s.items.some((it) => it.x === x && it.y === y && !g.s.ignore[it.id])) return true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < lv.w && ny < lv.h && !lv.seen[idx(lv, nx, ny)]) return true;
      }
      return false;
    });
  }
}

// ---------------------------------------------------------------------------
export function playRun(reg, seed, opts = {}) {
  const maxTurns = opts.maxTurns ?? 60000;
  const stuckTurns = opts.stuckTurns ?? 2000;
  const g = new Game(reg);
  g.ignoreLandmarks = true; // --- w3-landmarks: the bot never shoves, tips, pulls or sits ---
  g.newRun(seed, opts.build ?? botBuild(reg, seed, opts), { chronicle: opts.chronicle }); // w1-chronicle: --campaign carries one
  const bot = new Bot(g, opts);
  // r0-lamp: count lamps whose first light caught something, and what it caught.
  const emit = g.emit;
  g.emit = function emitCounted(e, ...a) {
    if (e === 'firstLight' && a[2]?.length) { bot.notes.firstLight = (bot.notes.firstLight || 0) + 1; bot.notes.firstLightHit = (bot.notes.firstLightHit || 0) + a[2].length; }
    return emit.call(this, e, ...a);
  };
  let lastTurn = -1, noTurn = 0;
  let progressKey = '', progressTurn = 0;
  const depthTurns = {};
  let stuck = null, error = null;
  let oilOutEver = false;
  try {
    for (let iter = 0; iter < maxTurns * 4; iter++) {
      if (!bot.step()) break;
      const s = g.s, p = g.player;
      if (p.oil <= 0 && !oilOutEver) { oilOutEver = true; }
      depthTurns[s.depth] = (depthTurns[s.depth] || 0) + (s.turn !== lastTurn ? 1 : 0);
      if (s.turn === lastTurn) { if (++noTurn > 200) { stuck = { kind: 'no-op loop', reason: bot.lastReason }; break; } }
      else noTurn = 0;
      lastTurn = s.turn;
      const seen = g.level.seen.reduce((a, b) => a + b, 0);
      const key = `${s.depth}|${seen}|${p.xp}|${p.inv.length}|${p.inv.reduce((a, it) => a + it.qty, 0)}|${s.stats.gold}|${p.gold}|${s.stats.deepest}`;
      if (key !== progressKey || bot.resting) { progressKey = key; progressTurn = s.turn; }
      else if (s.turn - progressTurn > stuckTurns) { stuck = { kind: 'no progress', reason: bot.lastReason }; break; }
      if (s.turn > maxTurns) { stuck = { kind: 'turn limit', reason: bot.lastReason }; break; }
    }
  } catch (e) {
    error = e;
  }
  const sum = g.summary();
  return {
    seed, won: g.s.won, over: g.s.over, depth: g.s.depth, level: g.player.level, turn: g.s.turn,
    ancestry: g.s.ancestry, calling: g.s.kit,
    deathBy: g.s.deathBy, stuck: stuck && { ...stuck, depth: g.s.depth, x: g.player.x, y: g.player.y }, error,
    oilOut: oilOutEver, oilOutTurns: bot.notes.oilOutTurns, notes: bot.notes, depthTurns, score: sum.score, kills: sum.kills,
    legend: g.s.legend ? JSON.parse(JSON.stringify(g.s.legend)) : null,
    hp: g.player.hp, maxHp: g.player.maxHp,
    summary: sum, chronOut: g.s.chronOut || [], memories: (g.s.memories || []).map((m) => m.id),
    lamps: Object.keys(g.s.lamps || {}).length, // w3-lamps
    // w5-polish: where it ended, and whether the lantern was dry when it did.
    // oilAtEnd is the raw value: a lantern with 0.4 left was still burning.
    // lampsLit asks w3-lamps' game.lampsLit() (cross-chunk call: null without it).
    district: g.level?.district || districtOf(g.s.depth)?.id || null, oilAtEnd: g.player.oil,
    lampsLit: g.lampsLit?.() ?? null,
  };
}

function pct(n, d) { return d ? `${((100 * n) / d).toFixed(1)}%` : '-'; }
function median(a) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; }

// --- w5-polish: report helpers ---
// The district a depth belongs to (the hall for 15).
export function districtOf(depth) { return DISTRICTS.find((d) => depth >= d.depths[0] && depth <= d.depths[1]) || null; }
const placeOf = (depth) => `${depth} (${districtOf(depth)?.name.replace(/^The /, '') || (depth ? '?' : 'Emberwell')})`;
// Quartile by nearest rank.
export function quantile(a, q) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]; }
// Wilson score interval for k successes in n tries, 95%.
export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 0];
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), r = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - r) / d), Math.min(1, (c + r) / d)];
}
const tally = (list, key) => { const t = {}; for (const r of list) { const k = key(r); if (k != null) t[k] = (t[k] || 0) + 1; } return t; };
// The headline numbers as plain data (what --json prints and --compare reads).
export function headline(results) {
  const n = results.length, wins = results.filter((r) => r.won).length;
  const deaths = results.filter((r) => r.over && !r.won);
  const deepest = results.map((r) => r.summary?.deepest ?? r.depth);
  const [lo, hi] = wilson(wins, n);
  const lamps = results.filter((r) => r.lampsLit != null);
  return {
    runs: n, wins, winRate: n ? wins / n : 0, winLow: lo, winHigh: hi,
    deaths: deaths.length, stuck: results.filter((r) => r.stuck).length, errors: results.filter((r) => r.error).length,
    deepestQ1: quantile(deepest, 0.25), deepestMedian: quantile(deepest, 0.5), deepestQ3: quantile(deepest, 0.75),
    avgTurns: n ? Math.round(results.reduce((a, r) => a + r.turn, 0) / n) : 0,
    oilStarved: deaths.filter((r) => r.oilAtEnd <= 0).length,
    lampsPerRun: lamps.length ? lamps.reduce((a, r) => a + r.lampsLit, 0) / lamps.length : null,
    deathsByCause: tally(deaths, (r) => r.deathBy || 'unknown'),
    deathsByDistrict: tally(deaths, (r) => r.district || 'unknown'),
    byCalling: Object.fromEntries(Object.entries(tally(results, (r) => r.calling || '-')).map(([k, c]) => [k, { runs: c, wins: results.filter((r) => (r.calling || '-') === k && r.won).length }])),
  };
}
const sortDesc = (t) => Object.entries(t).sort((a, b) => b[1] - a[1]);
// --- end w5-polish ---

export function report(results) {
  const n = results.length;
  const wins = results.filter((r) => r.won);
  const deaths = results.filter((r) => r.over && !r.won);
  const stuck = results.filter((r) => r.stuck);
  const errs = results.filter((r) => r.error);
  const out = [];
  // --- w5-polish: headline block ---
  const H = headline(results);
  out.push(`Runs: ${n}   wins: ${wins.length} (${pct(wins.length, n)}, 95% interval ${(100 * H.winLow).toFixed(1)}-${(100 * H.winHigh).toFixed(1)}%)   deaths: ${deaths.length}   stuck: ${stuck.length}   errors: ${errs.length}`);
  out.push(`Deepest reached: quartiles ${placeOf(H.deepestQ1)}, median ${placeOf(H.deepestMedian)}, ${placeOf(H.deepestQ3)}`);
  out.push(`Average turns: ${H.avgTurns}   oil-starved deaths (lantern dry): ${H.oilStarved} (${pct(H.oilStarved, deaths.length)} of deaths)   lamps lit a run: ${H.lampsPerRun == null ? '-' : H.lampsPerRun.toFixed(2)}`);
  out.push('Deaths by district: ' + DISTRICTS.filter((d) => H.deathsByDistrict[d.id]).map((d) => `${d.name.replace(/^The /, '')} ${H.deathsByDistrict[d.id]}`).join(', '));
  out.push('Deaths by cause: ' + sortDesc(H.deathsByCause).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(', '));
  // --- end w5-polish ---
  out.push(`Median turns: ${median(results.map((r) => r.turn))}   median depth: ${median(results.map((r) => r.depth))}   median level: ${median(results.map((r) => r.level))}`);
  const builds = {};
  for (const r of results) { const k = `${r.ancestry || '-'}/${r.calling || '-'}`; (builds[k] ||= [0, 0])[0]++; if (r.won) builds[k][1]++; }
  out.push('Builds (runs/wins): ' + Object.entries(builds).map(([k, [c, w]]) => `${k} ${c}/${w}`).join('  '));
  const byDepth = {};
  for (const r of results) byDepth[r.depth] = (byDepth[r.depth] || 0) + 1;
  out.push('Depth reached (final depth):');
  let cum = n;
  for (let d = 1; d <= MAX_DEPTH; d++) {
    const c = byDepth[d] || 0;
    out.push(`  ${String(d).padStart(2)}: ${String(c).padStart(4)} ${'#'.repeat(Math.round((50 * c) / n))}   reached ${pct(cum, n)}`);
    cum -= c;
  }
  const killers = {};
  for (const r of deaths) killers[r.deathBy] = (killers[r.deathBy] || 0) + 1;
  out.push('Top killers: ' + Object.entries(killers).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v}`).join(', '));
  out.push('Killers by monster (all): ' + Object.entries(killers).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v} (${pct(v, deaths.length)})`).join(', '));
  const lv = {};
  for (const r of results) lv[r.level] = (lv[r.level] || 0) + 1;
  out.push('Character level at end: ' + Object.entries(lv).sort((a, b) => a[0] - b[0]).map(([k, v]) => `L${k}:${v}`).join(' '));
  const oil = results.filter((r) => r.oilOut);
  out.push(`Oil ran out at least once: ${oil.length} (${pct(oil.length, n)}); median turns spent dark (those runs): ${median(oil.map((r) => r.oilOutTurns))}`);
  const tpd = {};
  for (const r of results) for (const [d, t] of Object.entries(r.depthTurns)) (tpd[d] ||= []).push(t);
  out.push('Median turns per depth: ' + Object.entries(tpd).sort((a, b) => a[0] - b[0]).map(([d, a]) => `${d}:${median(a)}`).join(' '));
  // Uniques and relics: how often each turns up, is met, is killed; relics found.
  const uq = {}, rel = {};
  for (const r of results) {
    const L = r.legend || { spawned: {}, seen: {}, slain: {}, relics: {}, made: {} };
    for (const id of Object.keys(L.spawned)) (uq[id] ||= { placed: 0, met: 0, slain: 0, killedYou: 0 }).placed++;
    for (const id of Object.keys(L.seen)) uq[id].met++;
    for (const id of Object.keys(L.slain)) uq[id].slain++;
    for (const id of Object.keys(L.made)) (rel[id] ||= { made: 0, found: 0 }).made++;
    for (const id of Object.keys(L.relics)) (rel[id] ||= { made: 0, found: 0 }).found++;
  }
  out.push('Uniques (placed/met/slain): ' + Object.entries(uq).map(([k, v]) => `${k} ${v.placed}/${v.met}/${v.slain}`).join(', '));
  out.push('Relics (made/found): ' + Object.entries(rel).map(([k, v]) => `${k} ${v.made}/${v.found}`).join(', '));
  const sumNotes = {};
  for (const r of results) for (const [k, v] of Object.entries(r.notes)) sumNotes[k] = (sumNotes[k] || 0) + v;
  out.push('Bot totals: ' + Object.entries(sumNotes).map(([k, v]) => `${k}=${v}`).join(' '));
  // --- w3-lamps: city lamps lit per run, and how runs with many lamps fare ---
  const lampRuns = results.filter((r) => (r.lamps || 0) >= 6);
  out.push(`City lamps lit: mean ${(results.reduce((a, r) => a + (r.lamps || 0), 0) / Math.max(1, n)).toFixed(2)}, max ${Math.max(0, ...results.map((r) => r.lamps || 0))}; runs with 6+ lamps: ${lampRuns.length}, wins ${lampRuns.filter((r) => r.won).length} (${pct(lampRuns.filter((r) => r.won).length, lampRuns.length)})`);
  if (stuck.length) {
    out.push('STUCK runs (possible bugs):');
    for (const r of stuck.slice(0, 20)) out.push(`  seed=${r.seed} depth=${r.stuck.depth} at ${r.stuck.x},${r.stuck.y} turn=${r.turn} ${r.stuck.kind} (last: ${r.stuck.reason})`);
  }
  if (errs.length) {
    out.push('ERRORS:');
    for (const r of errs.slice(0, 10)) out.push(`  seed=${r.seed}: ${r.error.stack.split('\n').slice(0, 3).join(' | ')}`);
  }
  return out.join('\n');
}

// --- w5-polish: --compare a.json b.json ---
// Two saved --json results side by side: the headline numbers, then the causes
// and districts of death that moved, then seeds that ended differently.
export function compareResults(A, B, nameA = 'a', nameB = 'b') {
  const a = A.headline, b = B.headline, out = [];
  const f = (v, k) => (v == null ? '-' : /Rate|Low|High/.test(k) ? `${(100 * v).toFixed(1)}%` : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v));
  const delta = (x, y, k) => (typeof x === 'number' && typeof y === 'number' ? ((d) => (d > 0 ? '+' : '') + (/Rate|Low|High/.test(k) ? `${(100 * d).toFixed(1)} pts` : Number.isInteger(d) ? d : d.toFixed(2)))(y - x) : '');
  out.push(`${''.padEnd(16)}${nameA.slice(-24).padStart(26)}${nameB.slice(-24).padStart(26)}   change`);
  for (const k of ['runs', 'wins', 'winRate', 'winLow', 'winHigh', 'deaths', 'stuck', 'errors', 'deepestQ1', 'deepestMedian', 'deepestQ3', 'avgTurns', 'oilStarved', 'lampsPerRun']) {
    out.push(`${k.padEnd(16)}${f(a[k], k).padStart(26)}${f(b[k], k).padStart(26)}   ${delta(a[k], b[k], k)}`);
  }
  // Win rates whose 95% intervals don't overlap are worth believing.
  if (a.winHigh < b.winLow || b.winHigh < a.winLow) out.push('The win rates differ by more than chance (the 95% intervals do not overlap).');
  else out.push('The win rates are within chance of each other (the 95% intervals overlap).');
  for (const [label, key] of [['Deaths by district', 'deathsByDistrict'], ['Deaths by cause', 'deathsByCause']]) {
    const keys = [...new Set([...Object.keys(a[key] || {}), ...Object.keys(b[key] || {})])];
    const moved = keys.map((k) => [k, (a[key][k] || 0), (b[key][k] || 0)]).filter(([, x, y]) => x !== y).sort((p, q) => Math.abs(q[2] - q[1]) - Math.abs(p[2] - p[1]));
    out.push(`${label}: ` + (moved.length ? moved.slice(0, 12).map(([k, x, y]) => `${k} ${x}->${y}`).join(', ') : 'no change'));
  }
  const bySeed = new Map((A.runs || []).map((r) => [r.seed, r]));
  const diff = (B.runs || []).filter((r) => bySeed.has(r.seed) && (bySeed.get(r.seed).won !== r.won || bySeed.get(r.seed).deepest !== r.deepest));
  const outcome = (r) => (r.won ? 'won' : r.stuck ? 'stuck' : `died at ${r.deepest ?? r.depth} to ${r.deathBy}`);
  out.push(`Same seeds, different ending: ${diff.length} of ${(B.runs || []).filter((r) => bySeed.has(r.seed)).length}`);
  for (const r of diff.slice(0, 10)) out.push(`  ${r.seed}: ${outcome(bySeed.get(r.seed))} -> ${outcome(r)}`);
  return out.join('\n');
}
// --- end w5-polish ---

// ---------------------------------------------------------------------------
const isMain = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sim.mjs');
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
  const flag = (name) => args.includes(name);
  const runs = Number(args.find((a, i) => /^\d+$/.test(a) && !/^--/.test(args[i - 1] || '')) || 100);
  const prefix = opt('--seed-prefix', 'sim');
  const exact = opt('--seed', null);
  // --- w5-polish: --compare, --tune and --json ---
  if (flag('--compare')) { const i = args.indexOf('--compare'); console.log(compareResults(JSON.parse(readFileSync(args[i + 1], 'utf8')), JSON.parse(readFileSync(args[i + 2], 'utf8')), args[i + 1].split('/').pop(), args[i + 2].split('/').pop())); process.exit(0); }
  const tunes = args.flatMap((a, i) => (a === '--tune' ? [args[i + 1]] : []));
  const tuned = [], later = [];
  for (const t of tunes) { try { if (/^(wanderEvery|oilBurnMult)=/.test(t)) later.push(t); else tuned.push(applyTune(t)); } catch (e) { console.error(e.message); process.exit(2); } }
  const reg = makeRegistry(!flag('--no-mods'));
  for (const t of later) tuned.push(applyTune(t, reg));
  if (tuned.length && !flag('--json') && !flag('--slice')) console.log('Tuned: ' + tuned.join('; '));
  // --- end w5-polish ---
  const results = [];
  const t0 = Date.now();
  const seeds = exact ? [exact] : Array.from({ length: runs }, (_, i) => `${prefix}-${i}`);
  // --- w1-chronicle: --campaign N plays N runs in a row, carrying the Chronicle between them ---
  const campaign = Number(opt('--campaign', 0));
  if (campaign > 0) seeds.length = 0, seeds.push(...Array.from({ length: campaign }, (_, i) => `${prefix}-c${i}`));
  let chron = campaign > 0 ? emptyChronicle() : undefined;
  // --- end w1-chronicle ---
  // --- w5-polish: --jobs N plays the runs in N processes at once (not with --campaign) ---
  const jobs = campaign > 0 ? 1 : Math.max(1, Number(opt('--jobs', 1)));
  const slice = opt('--slice', null); // internal: 'i/n' plays every n-th seed from i and prints raw results
  if (slice) { const [i, n] = slice.split('/').map(Number); const mine = seeds.filter((_, k) => k % n === i); seeds.length = 0; seeds.push(...mine); }
  if (jobs > 1 && !slice) {
    const { spawn } = await import('node:child_process');
    const pass = args.filter((a, k) => !['--jobs', '--json'].includes(a) && !['--jobs'].includes(args[k - 1]));
    const parts = await Promise.all(Array.from({ length: jobs }, (_, i) => new Promise((res, rej) => {
      const ch = spawn(process.execPath, [process.argv[1], ...pass, '--slice', `${i}/${jobs}`], { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = '';
      ch.stdout.on('data', (d) => { out += d; });
      ch.on('close', (code) => { try { res(JSON.parse(out.slice(out.indexOf('[')))); } catch (e) { rej(new Error(`job ${i} failed (exit ${code})`)); } });
    })));
    const bySeed = new Map(parts.flat().map((r) => [r.seed, r]));
    for (const seed of seeds) { const r = bySeed.get(seed); if (r.error) r.error = Object.assign(new Error(r.error.message), { stack: r.error.stack }); results.push(r); }
    seeds.length = 0; // played already
  }
  // --- end w5-polish ---
  for (const seed of seeds) {
    const r = playRun(reg, seed, { chronicle: chron, verbose: flag('--verbose'), trace: flag('--trace'), maxTurns: Number(opt('--max-turns', 60000)), strict: flag('--strict'), calling: opt('--calling'), ancestry: opt('--ancestry'), baseline: flag('--baseline') });
    results.push(r);
    if (campaign > 0) chron = advanceChronicle(chron, r.summary, r.chronOut).chron; // w1-chronicle
    if (flag('--verbose') || exact) {
      console.log(`${seed}: ${r.won ? 'WON' : r.stuck ? 'STUCK ' + r.stuck.kind : r.error ? 'ERROR ' + r.error.message : 'died to ' + r.deathBy} depth ${r.depth} L${r.level} turn ${r.turn}${r.oilOut ? ' (oil ran out)' : ''}`);
    }
  }
  // w5-polish: --jobs. A child writes its results and stops (process.exit would cut a long write short).
  if (slice) process.stdout.write(JSON.stringify(results.map((r) => ({ ...r, error: r.error ? { message: r.error.message, stack: r.error.stack } : null }))) + '\n');
  else {
  if (campaign > 0) { // --- w1-chronicle: campaign report ---
    console.log('Campaign windows of 10 (wins, median deepest, memories, gutter choices):');
    for (let i = 0; i < results.length; i += 10) {
      const w = results.slice(i, i + 10), mem = {}, gut = {};
      for (const r of w) { for (const id of r.memories) mem[id] = (mem[id] || 0) + 1; for (const [k, v] of Object.entries(r.notes)) if (k.startsWith('gutter')) gut[k] = (gut[k] || 0) + v; }
      console.log(`  runs ${String(i + 1).padStart(3)}-${String(i + w.length).padEnd(3)} wins ${w.filter((r) => r.won).length}/${w.length}  median deepest ${median(w.map((r) => r.summary.deepest))}  memories ${Object.entries(mem).map(([k, v]) => `${k}:${v}`).join(' ') || '-'}  ${Object.entries(gut).map(([k, v]) => `${k}:${v}`).join(' ')}`);
    }
    console.log(`Chronicle after ${chron.night} nights: line ${chron.line.length}, gutters ${chron.gutters.length}, freed lines ${chron.flags.freedLines || 0}`);
  }
  if (flag('--json')) { // --- w5-polish ---
    const runsOut = results.map((r) => ({ seed: r.seed, calling: r.calling, ancestry: r.ancestry, won: !!r.won, depth: r.depth, deepest: r.summary?.deepest, district: r.district, turn: r.turn, level: r.level, deathBy: r.deathBy || null, oilAtEnd: Math.round(r.oilAtEnd * 10) / 10, lampsLit: r.lampsLit, stuck: r.stuck ? `${r.stuck.kind}: ${r.stuck.reason}` : null, error: r.error ? String(r.error.message) : null }));
    console.log(JSON.stringify({ args: args.filter((a) => a !== '--json'), tuned, seconds: (Date.now() - t0) / 1000, headline: headline(results), runs: runsOut }, null, 1));
  } else {
    console.log(report(results));
    console.log(`(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }
  if (results.some((r) => r.error)) process.exitCode = 1;
  } // w5-polish: end of the not-a---jobs-child part
}
