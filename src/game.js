// The game engine. No DOM here: it runs in the browser and in Node (for the
// test bot in tools/sim.mjs). Everything in `this.s` is plain JSON so a run can
// be saved and resumed. `this.fx` is a queue of visual events for the renderer.
import { Rng, hashSeed, diceRange } from './rng.js';
import { T, TILE, walkable, transparent, trapKind, TRAP_TILE } from './tiles.js';
import { generateLevel, distanceMap, randomFloor, idx, inside, tileAt, inSpecial, packLevel, unpackLevel, MAPPED } from './mapgen.js';
import { computeFov, line, dist, edist } from './fov.js';
import { POTION_LOOKS, SCROLL_WORDS, WAND_WOODS } from './data/items.js';
import { BREW_TEXT } from './data/brews.js';
import { MAGIC_TEXT } from './data/magic.js';
import { FAITH_TEXT } from './data/faith.js';
import { REMNANT_TEXT } from './data/remnants.js';
import { ROOMS, THEMES, BOONS } from './data/rooms.js';
import { legendMethods } from './legends.js';
import { ANCESTRIES } from './data/ancestries.js';
import { townMethods } from './town.js';
import { bestiaryMethods } from './bestiary.js';
import { archeryMethods, AMMO_NAMES } from './archery.js';
import { bountyMethods } from './bounties.js';
import { lanternMethods, NOISE, AMBUSH_MULT, compass } from './lantern.js';
import { flameMethods } from './flame.js';
import { monsterPageMethods } from './monsterpages.js';
import { echoesMethods } from './echoes.js';
import { secretsMethods } from './secrets.js';
import { remnantsMethods } from './remnants.js';
import { describeMethods } from './describe.js';
import { candleMethods } from './candles.js';
import { carriedMethods } from './carried.js';
import './longnight.js'; // the Long Night: turns its pages at night's end (no game methods)
import { waterwaysMethods, guardWater } from './waterways.js';
import { SHOPS, START_GOLD, TOWN_NAME } from './data/shops.js';
import PACKS from './packs/index.js';
import { districtMethods } from './districts.js';
import { photicMethods } from './photic.js';
import { tellMethods } from './tells.js';
import { loreMethods, addLoreFilter } from './lore.js';
import { addWardenDeed } from './data/warden-memory.js';
import { addSection } from './tooltip.js';
import { SURFACES } from './data/surfaces.js';
import { DAZZLE_ACC, MARK_ACC } from './data/lanternarts.js';
import { EQUIP_SLOTS, LENS_TEXT, slotsFor } from './data/lenses.js';
import { INK_WORDS } from './data/inkdark.js';
import { ENDINGS, STONE_TEXT } from './data/endings.js';
import { AFFIXES, CURSE_TEXT, VEIL_KINDS } from './data/affixes.js';
import { curseMethods } from './curses.js';
import { staffMethods } from './staves.js';
import { armsMethods } from './arms.js';
import { REVISIT, REVISIT_TEXT } from './data/revisit.js';
import { packLetters } from './letters.js';
const FIRE_SURF = SURFACES.fire.code, SMOKE_SURF = SURFACES.smoke.code; // lv.surf codes (src/surfaces.js)

export const MAX_DEPTH = 15;
// 2: characters (attributes, ancestry, calling). 3: the town, kept levels, spendable gold.
// 4: the lantern dial, named districts, the Chronicle and gutterlights (wave 1).
// 5: umbral ground, photic habits, tells, canals and glass (wave 2).
// 6: city lamps and landmarks (wave 3). 7: surfaces, lv.surf and lv.surfT (group 4).
// 8: lantern arts (group 6): lv.lance (tiles a Lance lights), m.status.dazzled / marked, p.flashAt.
// 9: the Inkdark (group 6): lv.ink (a layer), lv.inkWells, inkRng, inkTurns, inkCap, inkN, inkLeft, inkSaid.
// 10: two ring slots (variety sweep): player.equip has ring1 and ring2, and rings are
//     their own item kind, so a version 9 save's equip.charm may hold a ring.
// 11: Magic and the Chapel (one bump for the branch): lv.motes and lv.sear (a
//     Wickwright's lights), p.ward and p.status.warded, s.magic (src/magic.js);
//     p.devotion, s.faith, lv.faithPlaced, lv.votives, lv.hallow, tiles 48-49
//     (wayside candles), statuses hallowed, stillflame and vigil (src/faith.js);
//     lv.reliquary and tiles 50-51 (reliquaries), it.warm on a holy relic.
// 12: Long game II (group 9): lv.echoPlaced and lv.lastNight (echoes of the
//     last night, src/echoes.js); s.stats.met, fought, hurtBy and killer
//     (monster pages, src/monsterpages.js: an older save simply lacks them).
// 13: Long game II, item 3: district secrets (src/secrets.js): lv.secretPlaced,
//     a 'secret_vault' entry in lv.specials, and s.secrets (per run: which
//     district's vault went where).
// 14: Long game II, item 4: the Remnants (src/remnants.js): lv.remnantPlaced, a
//     'remnant_hold' entry in lv.specials, m.peaceful and m.remnant on its
//     people, s.remnants (per run: which people's hold went where), s.parleyWarn
//     and s.stats.remnantsAngered.
// 15: Long game III: kept lamps (src/kept.js): lv.lamp.kept on a city lamp the
//     lamplighters kept burning (lit on arrival), lv.lamp.tended once topped up.
export const SAVE_VERSION = 15;
export const INV_MAX = 18; // every check and text reads this; round ten measured 22 and 21 places and kept 18 (roadmap.md, section 16)
export const PACK_SPARE = 4; // P3: fewer free slots than this and spare gear is left lying
// How far a wand reaches unless its definition says otherwise, and the most
// charges a wand can hold after recharging.
export const WAND_RANGE = 8;
export const WAND_MAX_CHARGES = 12;
const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
// The effects a death sets off (die()): marked hidden, and not drawn, when the
// death and the cell are out of your sight (a thrown potion's splash is not one;
// 'ignite' is the grease or oil a dropped torch lights).
const DEATH_FX = new Set(['splash', 'radiance', 'kindle', 'torch', 'gutter', 'ignite']);
// What auto-explore says when it would only go back and forth (exploreStep).
export const EXPLORE_UNSETTLED = 'Explore can’t settle on a way on from here. Pick one yourself.';

// Playability P2: a monster in view that has come no closer for this many turns,
// with no way to you over the ground, no longer stops explore and rest (dangers()).
export const DANGER_STALL = 6;
// A wandering monster turns up about once every WANDER_EVERY turns, at most WANDER_MAX per level.
export const WANDER_EVERY = 260;
export const WANDER_MAX = 8;
// The sweep (B7): before this depth the out-of-depth roll brings no `shadow` monster above its band.
export const OOD_SHADOW_FROM = 6;
// A monster's group size at band depth `dep`: `pack`, or the last `packDeep`
// step ({ from, pack }, or a list of them in depth order) whose `from` is reached.
export function packFor(d, dep) {
  let pack = d.pack;
  for (const step of [].concat(d.packDeep || [])) if (dep >= step.from) pack = step.pack;
  return pack;
}

export const xpNeed = (level) => Math.round(20 * level ** 2.2);

// ---------- character attributes ----------
// Four attributes, 10 is average. A new character buys them: each starts at
// ATTR_BASE and ATTR_POINTS (plus an ancestry's extraPoints) are spent on them,
// 1 point a step up to 14 and 2 a step above that, up to ATTR_MAX. Spending
// evenly gives 10 in everything, which plays exactly like the game before
// attributes. The ancestry's mods are added on top.
export const ATTRS = ['might', 'agility', 'wits', 'grit'];
export const ATTR_BASE = 8;
export const ATTR_POINTS = 8;
export const ATTR_MAX = 15;
export const ATTR_NAMES = { might: 'Might', agility: 'Agility', wits: 'Wits', grit: 'Grit' };
export const BASELINE_ATTR = Object.freeze({ might: 10, agility: 10, wits: 10, grit: 10 });
export const attrCost = (v) => (v <= 14 ? v - ATTR_BASE : 6 + 2 * (v - 14));
export const buildCost = (attr) => ATTRS.reduce((n, k) => n + attrCost(attr[k]), 0);

// What the attributes do, as offsets from an average (10) character. Kept small:
// 14 in one attribute is worth about two perks. The UI previews these too.
export function attrEffects(attr = BASELINE_ATTR) {
  const d = (k) => (attr[k] ?? 10) - 10, t = (x) => Math.trunc(x) || 0;
  const m = d('might'), a = d('agility'), w = d('wits'), g = d('grit');
  return {
    dmg: t(m / 2),                        // melee damage
    throwDmg: t(m / 2),                   // thrown weapons
    throwRange: t(m / 3),                 // tiles added to the throw range of 8
    acc: 2 * a, dodge: 2 * a,             // also ranged dodging
    oilSave: 0.03 * w,                    // fraction of oil saved (or wasted, below 10)
    xp: 1 + 0.03 * w,                     // experience from kills
    wandSave: Math.max(0, 0.05 * w),      // chance a zap spends no charge
    identify: Math.max(0, 0.04 * w),      // chance to recognise an unknown potion or scroll on pickup
    trapSense: w,                         // >0: sense traps nearby even in the dark; <0: only spot them in your own light
    hp: 2 * g,                            // maximum health
    levelHp: t(g / 3),                    // added to the +3 health of each level
    regen: 1 + 0.05 * g,                  // healing speed multiplier
    poison: Math.max(0.3, 1 - 0.05 * g),  // poison duration multiplier
  };
}

// Default character names, picked from the seed.
export const NAMES = ['Wren Tallow', 'Odile', 'Bram Ashby', 'Tamsin', 'Corwick', 'Hesper', 'Ysolde Marr', 'Jory Flint', 'Liesl', 'Anselm Gray', 'Fenna', 'Dace', 'Merrit Coil', 'Sabine', 'Tobiah Wick', 'Calla Rook'];
export const defaultName = (seed) => NAMES[hashSeed(String(seed ?? '')) % NAMES.length];
const cleanName = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) : '');

// An ancestry's attribute mods applied to bought attributes.
export function applyAncestry(attr, anc) {
  const out = {};
  for (const k of ATTRS) out[k] = Math.max(3, attr[k] + (anc?.mods?.[k] || 0));
  return out;
}
export const attrPool = (reg, ancestryId) => ATTR_POINTS + ((reg.ancestry?.[ancestryId] || (reg.ancestries || [])[0])?.trait?.extraPoints || 0);

// A calling's suggested spread, with any extra ancestry points added to its best attribute.
export function recommendedAttr(reg, callingId, ancestryId) {
  const cal = reg.calling?.[callingId] || (reg.callings || [])[0];
  const attr = { ...BASELINE_ATTR, ...(cal?.attr || {}) };
  if (!ATTRS.every((k) => Number.isInteger(attr[k]) && attr[k] >= ATTR_BASE && attr[k] <= ATTR_MAX)) return { ...BASELINE_ATTR };
  const pool = attrPool(reg, ancestryId);
  const order = ATTRS.slice().sort((a, b) => attr[b] - attr[a] || ['grit', 'might', 'agility', 'wits'].indexOf(a) - ['grit', 'might', 'agility', 'wits'].indexOf(b));
  for (let guard = 0; guard < 20 && buildCost(attr) < pool; guard++) {
    const k = order.find((x) => attr[x] < ATTR_MAX && buildCost({ ...attr, [x]: attr[x] + 1 }) <= pool);
    if (!k) break;
    attr[k]++;
  }
  return buildCost(attr) <= pool ? attr : { ...BASELINE_ATTR };
}

// Check a build: { ancestry, calling, attr: { might, agility, wits, grit }, name }.
// A string is a calling id (the old kit argument). Anything unknown or impossible
// falls back to the default (first ancestry, first calling, 10 in everything, a
// name from the seed); `errors` says what was wrong. Unlocks are the UI's business.
export function validateBuild(reg, build, seed = '') {
  if (build == null || typeof build === 'string') build = { calling: build ?? undefined };
  const errors = [];
  const ancs = reg.ancestries || [], cals = reg.callings || reg.kits || [];
  let anc = ancs.find((a) => a.id === build.ancestry);
  if (build.ancestry != null && !anc) errors.push(`unknown ancestry "${build.ancestry}"`);
  anc ||= ancs[0] || null;
  let cal = cals.find((c) => c.id === build.calling);
  if (build.calling != null && !cal) errors.push(`unknown calling "${build.calling}"`);
  cal ||= cals[0] || null;
  const pool = ATTR_POINTS + (anc?.trait?.extraPoints || 0);
  let base = { ...BASELINE_ATTR };
  if (build.attr != null) {
    const a = {};
    let ok = typeof build.attr === 'object';
    for (const k of ATTRS) {
      const v = ok ? build.attr[k] : NaN;
      if (!Number.isInteger(v) || v < ATTR_BASE || v > ATTR_MAX) ok = false;
      a[k] = v;
    }
    if (ok && buildCost(a) > pool) { ok = false; errors.push(`attributes cost ${buildCost(a)} points, only ${pool} to spend`); }
    else if (!ok) errors.push(`attributes must be whole numbers from ${ATTR_BASE} to ${ATTR_MAX}`);
    if (ok) base = a;
  }
  const name = cleanName(build.name) || defaultName(seed);
  // The Warden's long memory (src/tiers.js): a whole number 0..TIER_MAX. What the
  // Chronicle has opened is checked when the descent starts (tierStart).
  const tier = clampTier(build.tier);
  // Calling mastery (src/mastery.js): one of the calling's alternate kits, or null
  // for its standard kit. Whether the Chronicle has opened it is the UI's business.
  let loadout = null;
  if (build.loadout != null && build.loadout !== '') {
    loadout = findLoadout(cal, build.loadout)?.id ?? null;
    if (!loadout) errors.push(`unknown kit "${build.loadout}" for ${cal?.id ?? 'no calling'}`);
  }
  return { ancestry: anc?.id ?? null, calling: cal?.id ?? null, base, attr: applyAncestry(base, anc), name, pool, spent: buildCost(base), tier, loadout, errors };
}

// Bring an older save up to date (version 1 had no attributes, name or ancestry).

// "flask of oil" -> "flasks of oil", "amber potion" -> "amber potions",
// 'scroll titled "X"' -> 'scrolls titled "X"', "short sword" -> "short swords".
export function pluralName(name) {
  const plural = (w) => (/(s|sh|ch|x|z)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's');
  const m = /^(\S+)( (?:of|titled) .*)$/.exec(name);
  if (m) return plural(m[1]) + m[2];
  const words = name.split(' ');
  if (/armour|mail|leather|gold/.test(words[words.length - 1])) return 'suits of ' + name;
  words[words.length - 1] = plural(words[words.length - 1]);
  return words.join(' ');
}

export class Game {
  constructor(registry, save = null) {
    this.reg = registry;
    this.fx = [];
    this.hush = null; // a monster hurt out of your sight, whose death goes unnamed (see die())
    this.interrupt = null;
    if (save) {
      // Saves from before the town (versions 1 and 2) can't be continued: their levels have no way up.
      if ((save.v ?? 1) !== SAVE_VERSION) throw new Error(`Save version ${save.v ?? 1} is not ${SAVE_VERSION}`);
      if (save.level?.packed) save.level = unpackLevel(save.level);
      this.s = save;
      this.rng = new Rng(save.rngS);
      this.dropUnknown();
      // A game whose equip lacks a slot (hand-made or modded state) gets it, empty.
      if (save.player?.equip) for (const k of EQUIP_SLOTS) if (!(k in save.player.equip)) save.player.equip[k] = null;
      // Older saves kept a thief's gold in m.stolen (now only Mother Wick's oil).
      for (const list of [save.monsters, ...Object.values(save.levels || {}).map((k) => k.monsters)]) {
        for (const m of list || []) if (m.stolen && !m.stolenGold && this.mdef(m).steal?.gold) { m.stolenGold = m.stolen; delete m.stolen; }
      }
      if (save.depth === 0 && save.level) { this.fitShops(save.level); this.fitStalls?.(save.level); }
      // Loading must be a no-op: work out what you can see, but notice nothing
      // new (no "You see...", no traps spotted, no lastSeen touched). Which
      // monsters were already in view comes from the save, so the next turn
      // announces exactly what it would have without the save and load.
      this.seenMonsters = new Set(Array.isArray(save.seen) ? save.seen : []);
      delete save.seen;
      // A lamp lit in an older save left holes in its ring (doors, smoke, dug stone): fill them. Only sets light.
      if (save.level?.lamp?.lit) this.markRing?.(save.level.lamp);
      this.afterMove({ quiet: true });
    }
  }

  // A save can name an item or monster the registry no longer has (a mod was
  // removed, or an id renamed). Drop those, with one line in the log, so the run
  // can go on instead of failing somewhere in the middle of the UI.
  dropUnknown() {
    const s = this.s, reg = this.reg, p = s.player;
    let lost = 0;
    const items = (list) => { if (!Array.isArray(list)) return list; const out = list.filter((it) => it && reg.item[it.type]); lost += list.length - out.length; return out; };
    const mons = (list) => { if (!Array.isArray(list)) return list; const out = list.filter((m) => m && reg.monster[m.type]); lost += list.length - out.length; return out; };
    if (p) {
      p.inv = items(p.inv || []);
      for (const k of Object.keys(p.equip || {})) if (p.equip[k] != null && !p.inv.some((it) => it.id === p.equip[k])) p.equip[k] = null;
    }
    s.items = items(s.items || []);
    s.monsters = mons(s.monsters || []);
    for (const kept of Object.values(s.levels || {})) { kept.items = items(kept.items || []); kept.monsters = mons(kept.monsters || []); }
    if (s.stairFollow) { s.stairFollow.list = mons(s.stairFollow.list || []); if (!s.stairFollow.list.length) s.stairFollow = null; } // on the stairs (src/stairs.js)
    if (s.town) {
      s.town.stash = items(s.town.stash || []);
      for (const id of Object.keys(s.town.stock || {})) s.town.stock[id] = items(s.town.stock[id]);
    }
    // A level-up offer naming a perk the registry no longer has keeps the rest;
    // if none is left, a fresh offer is rolled.
    if (Array.isArray(s.pendingPerks)) {
      const kept = s.pendingPerks.filter((id) => reg.perks.some((k) => k.id === id));
      if (kept.length !== s.pendingPerks.length) {
        s.pendingPerks = kept.length ? kept : null;
        if (!kept.length && s.perkQueue > 0) this.offerPerks();
      }
    }
    if (lost) this.msg(`${lost === 1 ? 'Something you remember' : 'A few things you remember'} from your last descent ${lost === 1 ? 'has' : 'have'} gone missing. You shrug and press on.`, 'dim');
    return lost;
  }

  // ---------- setup ----------
  // build: { ancestry, calling, attr, name } (see validateBuild), or just a calling id.
  // opts.preview: set up the character only (no level, no events), for the creation screen.
  newRun(seed, build = 'wanderer', opts = {}) {
    seed = String(seed ?? Math.floor(Math.random() * 1e9));
    const b = validateBuild(this.reg, build, seed);
    this.rng = new Rng(hashSeed(seed));
    const potions = this.reg.items.filter((d) => d.kind === 'potion' && !d.known);
    const scrolls = this.reg.items.filter((d) => d.kind === 'scroll' && !d.known);
    const wands = this.reg.items.filter((d) => d.kind === 'wand' && !d.known);
    const looks = this.rng.shuffle(POTION_LOOKS.slice());
    const words = this.rng.shuffle(SCROLL_WORDS.slice());
    const woods = this.rng.shuffle(WAND_WOODS.slice());
    const flavour = {};
    potions.forEach((d, i) => { flavour[d.id] = looks[i % looks.length]; });
    scrolls.forEach((d, i) => { flavour[d.id] = [words[i % words.length], '#e8dcc0']; });
    wands.forEach((d, i) => { flavour[d.id] = woods[i % woods.length]; });
    this.s = {
      v: SAVE_VERSION, seed, rngS: 0, depth: 0, turn: 0, nextId: 1,
      levelsMade: WALK_LEVELS, // how this descent's levels are made (src/walkroad.js); a save from before has none
      flavour, known: {}, ignore: {}, over: false, won: false, deathBy: null,
      perkQueue: 0, pendingPerks: null, perksTaken: {}, pendingChoice: null, trapWarn: null, parleyWarn: null,
      stats: { kills: {}, gold: 0, deepest: 1, potions: 0, scrolls: 0, zaps: 0, dmgDealt: 0, dmgTaken: 0 },
      log: [], monsters: [], items: [], level: null,
      player: {
        id: 0, name: b.name, attr: { ...b.attr }, x: 0, y: 0, hp: 30, maxHp: 30, level: 1, xp: 0, energy: 100, speed: 100,
        status: {}, inv: [], equip: Object.fromEntries(EQUIP_SLOTS.map((k) => [k, null])),
        oil: 900, maxOil: 1500, lanternOn: true, regenTick: 0, restDim: false, dial: 2, dialLit: 2, lantern: null, noLantern: false,
        bonus: { dmg: 0, acc: 0, dodge: 0, ac: 0, light: 0, oilSave: 0, regen: 0, onKill: 0, fury: 0, stealth: 0, crit: 0, potion: 0 },
      },
    };
    // Starting items stack like picked-up ones (two random potions of the same kind share a slot).
    const give = (type, extra = {}) => {
      const it = this.makeItem(type, extra), inv = this.player.inv;
      const same = (this.idef(it).stack || ['potion', 'scroll', 'oil', 'ammo'].includes(this.idef(it).kind)) && inv.find((x) => x.type === type);
      if (same) { same.qty += it.qty; return same; }
      inv.push(it);
      return it;
    };
    this.chronStart({ ...opts, tier: b.tier }); // the Chronicle, flame memories (src/flame.js), the Warden's tier (src/tiers.js)
    this.player.gold = START_GOLD;
    this.s.levels = {}; this.s.town = null; this.s.shop = null; this.s.recall = null;
    this.s.known.p_heal = true;
    this.setupCharacter(b, give);
    if (opts.preview) return this;
    this.emit('newRun');
    this.enterLevel(0);
    this.msg(`You wake in ${TOWN_NAME}, the last lit street at the top of the Undercroft. Somewhere below lies the Dawnstone. Spend your ${this.player.gold} gold well, then take the steps down.`, 'story');
    return this;
  }

  // The character: attributes (bought, plus ancestry), then the calling's gear and the ancestry's setup.
  setupCharacter(b, give) {
    const p = this.player, s = this.s;
    s.ancestry = b.ancestry;
    s.build = { ancestry: b.ancestry, calling: b.calling, attr: { ...b.base } };
    if (s.tier) s.build.tier = s.tier; // the tier played at, for "Same seed and character again"
    const extra = attrEffects(p.attr).hp;
    p.maxHp += extra; p.hp = p.maxHp;
    const kit = this.reg.calling?.[b.calling] || (this.reg.callings || this.reg.kits || [])[0];
    s.kit = kit ? kit.id : null;
    // Calling mastery (src/mastery.js): an alternate kit's setup replaces the calling's own.
    const lo = kit ? findLoadout(kit, b.loadout) : null;
    delete s.loadout;
    if (lo) { s.loadout = lo.id; s.build.loadout = lo.id; lo.setup(this, give, kit); }
    else if (kit) kit.setup(this, give);
    else { p.equip.weapon = give('dagger').id; p.equip.armour = give('leather').id; give('p_heal', { qty: 2 }); give('oil'); }
    const anc = this.reg.ancestry?.[b.ancestry];
    if (anc?.setup) anc.setup(this, give);
  }

  // A trait of the character's ancestry (or calling): see MODDING.md. Undefined when it has none.
  trait(k) {
    const reg = this.reg;
    const a = reg.ancestry?.[this.s.ancestry]?.trait, c = reg.calling?.[this.s.kit]?.trait;
    return a?.[k] ?? c?.[k];
  }
  attrEffects() { return attrEffects(this.player.attr); }

  // Raise (or lower) an attribute after the character is made; Grit's health follows.
  raiseAttr(k, n = 1) {
    const p = this.player;
    if (!ATTRS.includes(k)) return false;
    p.attr ||= { ...BASELINE_ATTR };
    const before = attrEffects(p.attr).hp;
    p.attr[k] = Math.max(3, p.attr[k] + n);
    const dh = attrEffects(p.attr).hp - before;
    if (dh) { p.maxHp += dh; p.hp = Math.max(1, Math.min(p.maxHp, p.hp + dh)); }
    return true;
  }

  // How long a status lasts on the player: ancestry traits and Grit (for poison) shorten it.
  statusTurns(k, turns) {
    let f = this.trait('statusScale')?.[k] ?? 1;
    if (k === 'poison') f *= this.attrEffects().poison;
    return f === 1 ? turns : Math.max(1, Math.round(turns * f));
  }

  throwRange() { return 8 + this.attrEffects().throwRange; }

  get player() { return this.s.player; }
  get level() { return this.s.level; }
  mdef(m) { return this.reg.monster[m.type]; }
  idef(it) { return this.reg.item[it.type]; }
  emit(event, ...args) { for (const fn of this.reg.hooks[event] || []) fn(this, ...args); }

  // The current level is packed small for saving; levels you are not on already are.
  // seen: the monsters in view at the last afterMove, so a loaded game does not greet them again.
  toJSON() {
    this.s.rngS = this.rng.s;
    const fm = this.fileModsPlayed();
    return { ...this.s, ...(fm.length ? { fileMods: fm } : {}), seen: [...(this.seenMonsters || [])], level: packLevel(this.s.level) };
  }
  // Mods from a file (src/filemods.js) this run has been played with, in any
  // session: what the save remembers plus what is loaded now. [] for most runs.
  fileModsPlayed() {
    const had = Array.isArray(this.s.fileMods) ? this.s.fileMods : [];
    return [...new Set([...had, ...(this.reg.fileMods || [])])];
  }

  makeItem(type, extra = {}) {
    const it = { id: this.s.nextId++, type, qty: 1, ench: 0, ...extra };
    // Wands always carry a charge count. rollItemExtras() rolls a random one;
    // without it (mods, tests) a wand gets the low end of its range.
    const d = this.reg.item[type];
    if (d?.kind === 'wand' && it.charges == null) it.charges = d.charges?.[0] ?? 3;
    // A staff (src/staves.js) is made full unless told otherwise.
    if (d?.kind === 'staff' && it.charges == null) it.charges = this.staffMax(it);
    if (d?.relic) this.legend().made[type] = true;
    return it;
  }

  // Go to a depth (0 is the town). Levels you have been on before come back as
  // you left them (see src/town.js); new ones are generated.
  //   opts.arrive: 'down' (default: you took the stairs down, and stand on the
  //   new level's up-stairs), 'up' (you climbed up, and stand on its stairs down),
  //   'recall' (a scroll of recall: anywhere quiet, or the square in town).
  //   opts.fell: the player dropped in through a collapsed floor and lands
  //   somewhere quiet instead of at the level's start.
  //   opts.land(lv): on a kept level, where you will step out when it is not the
  //   stairs (beside a lamp on the line, beside the stairs down from the shadow
  //   steps). You stand there before the newcomers move in (moveIn), so they keep
  //   their distance from where you really are (town-8).
  enterLevel(depth, opts = {}) {
    const s = this.s;
    s.levels ||= {};
    const from = s.level ? s.depth : null;
    if (s.level && from !== depth) { this.emit('leaveLevel', from); this.keepLevel(); }
    // The renderer drops fx queued before this marker (they belong to the old map, like
    // a fall's damage number) and keeps the new map's arrival fx that come after it.
    this.fx.push({ t: 'level' });
    // A pending recall was read to take you home, or down: crossing between the
    // town and the dark by any other way leaves it nothing to do.
    if (s.recall && from != null && (from === 0) !== (depth === 0)) { s.recall = null; this.msg('The humming fades. The scroll has nothing left to do.', 'magic'); }
    s.depth = depth;
    if (depth > 0) s.stats.deepest = Math.max(s.stats.deepest, depth);
    if (s.pendingChoice?.kind !== 'dawnstone') s.pendingChoice = null; // never drop the stone's choice
    s.trapWarn = null;
    s.parleyWarn = null;
    s.shop = null;
    this.pendingOmen = null;
    const arrive = opts.fell ? 'fell' : opts.arrive || 'down';
    const kept = from !== depth ? s.levels[depth] : null;
    delete s.levels[depth];
    const p = this.player;
    if (kept) { this.restoreLevel(kept); if (s.level.lamp?.lit) this.markRing?.(s.level.lamp); } // (holes from an older save: see the constructor)
    else this.onLevelStream(depth, 'level', () => {
      s.level = depth === 0 ? this.makeTown() : generateLevel(this.rng, depth, MAX_DEPTH, this.reg, this.districtFor(depth));
      this.nameLevel(s.level, depth);
      s.monsters = [];
      s.items = [];
      s.wanderers = 0;
      s.levelPop = null;
      p.x = s.level.start.x; p.y = s.level.start.y;
      if (depth === 0) this.populateTown(); else this.populate();
    });
    const lv = s.level;
    const at = arrive === 'up' && lv.stairs ? lv.stairs : lv.start;
    p.x = at.x; p.y = at.y;
    const landAt = kept && opts.land?.call(this, lv);
    if (landAt) { p.x = landAt.x; p.y = landAt.y; }
    const fall = arrive === 'fell' || (arrive === 'recall' && depth > 0);
    const landing = () => randomFloor(lv, this.rng, (x, y) => this.walkableAt(x, y) && !inSpecial(lv, x, y) && !this.trapAt(x, y) && !this.s.monsters.some((m) => m.hp > 0 && dist(m.x, m.y, x, y) <= 5));
    if (fall) {
      const spot = landing();
      if (spot) { p.x = spot.x; p.y = spot.y; }
    }
    // Something standing on the stairs steps aside.
    const stepAside = () => {
      const blocker = this.monsterAt(p.x, p.y);
      if (blocker) { const spot = this.freeNear(p.x, p.y, 3, blocker); if (spot) { blocker.x = spot.x; blocker.y = spot.y; } else blocker.hp = 0; }
    };
    if (kept) stepAside();
    const movedIn = kept ? this.moveIn(s.turn - (kept.left ?? s.turn)) : 0;
    this.seenMonsters = new Set();
    // On a new level, traps are spotted only after its arrival handlers (below):
    // what you spot depends on where you land and on your light.
    this.holdSpot = !kept;
    this.afterMove();
    if (depth === 0 && from != null && from > 0) this.restockTown();
    if (depth === 0) this.bounties();
    this.checkBounties({ arrive: true }); // (home too: a contract done out of your sight is told now)
    // A new level's arrival (its lamp, landmark, wells, caches) rolls on a stream of its own too.
    if (kept) this.emit('levelStart', { revisit: !!kept, from, arrive });
    else {
      // And it is made the same however you arrive (stairs, a fall, a scroll): its
      // handlers see you at the level's start, then you are put where you came in.
      // They are told where you came in (info.land), and sight worked out while you
      // are held there marks nothing seen (afterMove: this.pinned).
      const land = { x: p.x, y: p.y };
      p.x = lv.start.x; p.y = lv.start.y;
      this.pinned = land.x !== lv.start.x || land.y !== lv.start.y;
      try { this.onLevelStream(depth, 'arrive', () => this.emit('levelStart', { revisit: false, from, arrive, land: { ...land } })); } finally { this.holdSpot = false; this.pinned = false; }
      if (p.x === lv.start.x && p.y === lv.start.y) { p.x = land.x; p.y = land.y; } // a handler that moved you has its way
      if (arrive === 'lamp') this.lampClearLanding?.(); // the line steps you out beside its lamp, now all is placed (src/lamps.js)
      // Something they built may stand where you fell (a lamp, a well, a hold).
      const moved = fall && (!this.walkableAt(p.x, p.y) || inSpecial(lv, p.x, p.y)) && landing();
      if (moved) { p.x = moved.x; p.y = moved.y; }
      stepAside();
      this.greaseLanded?.(p.x, p.y); // laid clear of lv.start: now clear of you (src/surfaces.js)
      // On lv.start (the stairs) sight is worked out again with the handlers' light
      // (a gutterlight, a brazier) as loading a save made now works it out; quietly,
      // so the arrival says and rolls just what it did.
      if (moved || p.x !== lv.start.x || p.y !== lv.start.y) this.afterMove(); else { this.afterMove({ quiet: true }); this.spotTraps(); }
    }
    // levelStart handlers may change tiles (a city lamp, a landmark): rebuild the chase map so it is not one move stale.
    this.playerMap = this.playerDistances(this.level, this.player.x, this.player.y, this.passable());
    if (depth === 0) this.emit('enterTown', { from });
    const theme = lv.theme && this.reg.theme[lv.theme];
    if (depth === 0) {
      if (from != null) this.msg(arrive === 'recall' ? `The world lurches, and you are standing in ${TOWN_NAME}’s square.` : `You climb out into ${TOWN_NAME}. Lamplight, voices, the smell of bread.`, 'story');
    } else if (kept) {
      const here = this.depthName(depth, true);
      this.msg(arrive === 'up' ? `You climb back up to ${here}.` : arrive === 'fell' ? `You crash down into ${here}.` : arrive === 'recall' ? `The scroll sets you down in ${here}.` : `You return to ${here}.`, 'story');
      if (movedIn) this.msg(movedIn >= REVISIT.fillLine && !this.noRevisit ? REVISIT_TEXT.filled : REVISIT_TEXT.movedIn, 'warn'); // src/revisit.js
    } else {
      const here = this.depthName(depth, true), lore = this.districtLoreMsg(depth);
      if (depth === MAX_DEPTH) this.msg('A vast hall. Something enormous waits in the light ahead.', 'story');
      else if (opts.fell) this.msg(`You crash down into ${here}.`, 'story');
      else if (arrive === 'recall') this.msg(`The scroll sets you down in ${here}.`, 'story');
      else if (depth === 1) this.msg(`You take the steps down into the Undercroft. The lamps of ${TOWN_NAME} fade behind you. This is ${here}.`, 'story');
      else this.msg(`You descend to ${here}.`, 'story');
      if (lore) this.msg(lore, 'story');
      if (depth < MAX_DEPTH && theme?.msg) this.msg(theme.msg, 'story');
      else if (depth < MAX_DEPTH && lv.kind === 'caves') this.msg('The worked stone gives way to raw, natural caves.', 'story');
    }
    if (this.pendingOmen) { this.msg(this.pendingOmen, 'warn'); this.pendingOmen = null; }
    this.onArrive(lv);
  }

  // Run fn with this.rng swapped for a stream seeded by the run's seed, the depth
  // and `part` ('level': the map and what is put on it; 'arrive': the first
  // arrival's levelStart handlers). So a depth is made the same whatever was
  // played above it, whichever Chronicle the run began with and whoever plays it:
  // the same seed gives the same levels (the daily descent, Walk their road,
  // src/walkroad.js). Found gear rolls its affixes on a key counted inside the
  // stream (rollItemExtras), not on s.nextId, which play moves on. The run's own
  // stream (the one saved as s.rngS) is put back afterwards, even on a throw.
  onLevelStream(depth, part, fn) {
    const run = this.rng, gear = this.genGear;
    this.rng = new Rng(hashSeed(`${this.s.seed}:${part}:${depth}`));
    this.genGear = { depth, part, n: 0 };
    try { return fn(); } finally { this.rng = run; this.genGear = gear; }
  }

  // A monster for band `dep` on this level: freq x the theme's bias x the
  // district's ecology, never a unique. `no(d)` rules out more (the restock,
  // src/revisit.js, leaves out mimics and the boss). Draws on this.rng.
  pickMonster(dep, no = null) {
    const lv = this.level, theme = (lv?.theme && this.reg.theme[lv.theme]) || {};
    const bias = theme.monsters || {}, eco = this.districtFor(this.s.depth)?.ecology || {};
    const spawnable = this.reg.monsters.filter((d) => d.freq > 0 && !d.unique && !(no && no(d)));
    return this.rng.weighted(spawnable, (d) => (dep >= d.depth[0] && dep <= d.depth[1] ? d.freq * (bias[d.id] ?? 1) * (eco[d.id] ?? 1) : 0));
  }

  populate() {
    const lv = this.level, depth = this.s.depth, rng = this.rng;
    const fromStart = distanceMap(lv, lv.start.x, lv.start.y);
    const farOk = (x, y) => fromStart[idx(lv, x, y)] >= 8 && !this.monsterAt(x, y);
    const theme = (lv.theme && this.reg.theme[lv.theme]) || {};
    const pickMonster = (dep) => this.pickMonster(dep);

    if (lv.boss) this.spawn('warden', lv.boss.x, lv.boss.y, { asleep: false });
    const count = lv.boss ? 8 + rng.int(0, 2) : 6 + depth + rng.int(0, 3) + (theme.extraMonsters || 0);
    for (let i = 0; i < count; i++) {
      const dep = rng.chance(0.12) ? Math.min(MAX_DEPTH - 1, depth + 2) : depth;
      // The sweep (B7): the out-of-depth roll never brings a thing of the
      // shadows (`shadow`, unseen until lit) above its own first depth before
      // depth OOD_SHADOW_FROM: a lightless gaunt on depth 5 killed from the dark in one turn.
      const d = dep > depth && depth < OOD_SHADOW_FROM ? this.pickMonster(dep, (x) => x.shadow && x.depth[0] > depth) : pickMonster(dep);
      const at = randomFloor(lv, rng, farOk);
      if (!d || !at) continue;
      const asleep = rng.chance(d.sleep ?? 0.6);
      const lead = this.spawn(d.id, at.x, at.y, { asleep });
      const pack = packFor(d, dep);
      if (pack) {
        const n = rng.int(pack[0], pack[1]) - 1;
        for (let k = 0; k < n; k++) {
          const spot = this.freeNear(lead.x, lead.y, 3, lead);
          if (spot) this.spawn(d.id, spot.x, spot.y, { asleep });
        }
      }
    }
    this.spawnUniques();
    if (lv.boss) {
      for (const id of ['knight', 'shade', 'knight']) {
        if (!this.reg.monster[id]) continue; // a mod removed it (api.removeMonster)
        const spot = this.freeNear(lv.boss.x - 4, lv.boss.y, 5, { type: id });
        if (spot) this.spawn(id, spot.x, spot.y, { asleep: true });
      }
    }

    const loot = this.reg.items.filter((d) => d.freq > 0);
    // Special rooms hold some of the level's loot rather than adding to it.
    const inRooms = (lv.specials || []).reduce((n, r) => n + (this.reg.room[r.id]?.loot || 0), 0);
    const nItems = Math.max(3, 6 + rng.int(0, 4) + (lv.kind === 'caves' ? 1 : 0) - inRooms);
    const place = (type, extra) => {
      const at = randomFloor(lv, rng, (x, y) => !this.itemsAt(x, y).length && !this.trapAt(x, y));
      if (at) s_items.push(this.makeItem(type, { x: at.x, y: at.y, ...extra }));
    };
    const s_items = this.s.items;
    for (let i = 0; i < nItems; i++) {
      const d = rng.weighted(loot, (x) => (depth >= x.depth[0] && depth <= x.depth[1] ? x.freq : 0));
      if (d) place(d.id, this.rollItemExtras(d));
    }
    place('oil', {});
    if (rng.chance(0.35)) place('oil', {});

    // Special rooms stock themselves.
    for (const room of lv.specials || []) {
      const def = this.reg.room[room.id];
      if (!def?.populate) continue;
      try { def.populate(this, room); } catch (e) { console.error('Room populate failed:', room.id, e); }
    }
  }

  // ---------- helpers for special rooms (also handy for mods) ----------
  // A random free walkable tile inside a room ({ x, y, w, h }), or null.
  spotIn(room, ok = () => true) {
    const lv = this.level;
    for (let k = 0; k < 60; k++) {
      const x = this.rng.int(room.x, room.x + room.w - 1), y = this.rng.int(room.y, room.y + room.h - 1);
      const t = tileAt(lv, x, y);
      if (this.walkableAt(x, y) && t !== T.ALTAR && t !== T.STAIRS && t !== T.UPSTAIRS && t !== T.DOOR && !this.monsterAt(x, y) && !this.trapAt(x, y) && !(this.player.x === x && this.player.y === y) && ok(x, y)) return { x, y };
    }
    return null;
  }
  spawnIn(room, type, opts = {}) {
    const at = this.reg.monster[type] && this.spotIn(room);
    return at ? this.spawn(type, at.x, at.y, opts) : null;
  }
  placeIn(room, type, extra = {}) {
    const at = this.reg.item[type] && this.spotIn(room, (x, y) => !this.itemsAt(x, y).length);
    if (!at) return null;
    const it = this.makeItem(type, { ...extra, x: at.x, y: at.y });
    this.s.items.push(it);
    return it;
  }
  // A random loot item for `depth`: { type, kind, extra } or null. filter(def) narrows the pool.
  rollLoot(depth, filter = () => true) {
    const pool = this.reg.items.filter((d) => d.freq > 0 && filter(d));
    const dep = Math.min(MAX_DEPTH, depth);
    const d = this.rng.weighted(pool, (x) => (dep >= x.depth[0] && dep <= x.depth[1] ? x.freq : 0));
    return d ? { type: d.id, kind: d.kind, extra: this.rollItemExtras(d) } : null;
  }

  rollItemExtras(d, depth = this.s.depth) {
    const rng = this.rng;
    if (d.kind === 'gold') return { qty: rng.int(5, 15) + depth * rng.int(3, 8) };
    if (d.kind === 'wand') { const [lo, hi] = d.charges || [3, 8]; return { charges: rng.int(lo, hi) }; }
    if (d.kind === 'staff') { const [lo, hi] = d.charges || [1, d.max ?? 2]; return { charges: rng.int(lo, hi) }; }
    if (d.kind === 'ammo' || (d.stack && d.bundle)) { const [lo, hi] = d.bundle || [5, 10]; return { qty: rng.int(lo, hi) }; }
    const ex = {};
    if (d.kind === 'weapon' || d.kind === 'armour') {
      const r = rng.float();
      if (r < 0.1) ex.ench = -1;
      else if (r < 0.35) ex.ench = rng.int(1, 1 + Math.floor(depth / 4));
    }
    // Found gear comes untried, maybe cursed, maybe with an affix (src/curses.js),
    // rolled on a stream of its own so its affixes never move the level's draws.
    // Made while a level is generated (onLevelStream), the key is a counter inside
    // that level's stream, so the same seed gives the same gear on the same depth
    // whatever was played above; otherwise it is the run's next id.
    const G = this.genGear, key = G ? `${G.part}${G.depth}:${G.n++}` : this.s.nextId; // inside a level's own stream: counted there (onLevelStream)
    return this.rollGear(d, ex, new Rng(hashSeed(`${this.s.seed}:gear:${key}:${depth}:${d.id}`)));
  }

  spawn(type, x, y, opts = {}) {
    const d = this.reg.monster[type];
    const m = {
      id: this.s.nextId++, type, x, y, hp: d.hp, maxHp: d.hp,
      energy: this.rng.int(0, 99), status: {}, asleep: !!opts.asleep,
      hunting: !!opts.hunting, target: null, lost: 0, summoned: 0,
      disguised: !!d.mimic,
    };
    if (d.mimic) { m.asleep = true; m.guise = this.mimicGuise(d, x, y); }
    this.s.monsters.push(m);
    return m;
  }

  // A mimic's disguise (d.mimic): an item this depth could hold with the
  // disguise's glyph (for the coffer mimic, a potion), named, coloured and told
  // as that item would be, so it looks like the real thing. Picked on a stream of
  // its own (no draw moves), from where it lies. null: nothing fits, and the
  // fixed look (d.mimic's glyph, colour and name) is used.
  mimicGuise(d, x, y) {
    const dep = this.s.depth;
    const pool = this.reg.items.filter((it) => it.freq > 0 && d.mimic && it.glyph === d.mimic.glyph && !it.relic && it.kind !== 'gold' && it.kind !== 'quest');
    const r = new Rng(hashSeed(`${this.s.seed}:guise:${dep}:${x},${y}`));
    return r.weighted(pool, (it) => (dep >= it.depth?.[0] && dep <= it.depth?.[1] ? it.freq : 0))?.id ?? null;
  }
  // The item a disguised mimic passes for ({ type, qty }), or null (the fixed look).
  // A save from before guises picks one from where it lies. It carries what such
  // an item found below always shows (gear untried, ammunition a bundle), with no draw.
  guiseItem(m) {
    if (!m?.disguised) return null;
    return this.guiseLook(m.guise !== undefined ? m.guise : this.mimicGuise(this.mdef(m), m.x, m.y));
  }
  guiseLook(type) {
    const d = type && this.reg.item[type];
    if (!d) return null;
    const it = { type, qty: d.kind === 'ammo' || (d.stack && d.bundle) ? (d.bundle?.[0] ?? 5) : 1 };
    // A wand or staff holds the fewest charges one can be found with (never none).
    if (d.kind === 'wand') it.charges = (d.charges || [3, 8])[0];
    else if (d.kind === 'staff') it.charges = (d.charges || [1, d.max ?? 2])[0];
    if (VEIL_KINDS.includes(d.kind) && !d.relic) it.veiled = true;
    return it;
  }
  // Is a disguised mimic on your map, as an item would be: in view, or seen there before.
  guiseShown(m) {
    if (!m || m.hp <= 0 || !m.disguised || !this.level || !inside(this.level, m.x, m.y)) return false;
    const i = idx(this.level, m.x, m.y);
    return !!this.level.seen[i] && (!!this.vis?.[i] || !!m.guiseSeen);
  }
  // The disguises on your map, as items: each mimic still in one (guiseShown), and
  // each remembered where one was unmasked out of sight (lv.guiseLeft) until you
  // see that cell again. [{ x, y, it: the item it passes for, or null, look: d.mimic }]
  guisesShown() {
    const lv = this.level, out = [];
    if (!lv) return out;
    for (const m of this.s.monsters) if (this.guiseShown(m)) out.push({ x: m.x, y: m.y, it: this.guiseItem(m), look: this.mdef(m).mimic });
    for (const q of lv.guiseLeft || []) {
      const look = this.reg.monster[q.mon]?.mimic;
      if (look && inside(lv, q.x, q.y) && lv.seen[idx(lv, q.x, q.y)] && !this.vis?.[idx(lv, q.x, q.y)]) out.push({ x: q.x, y: q.y, it: this.guiseLook(q.guise), look });
    }
    return out;
  }

  // ---------- queries ----------
  monsterAt(x, y) { return this.s.monsters.find((m) => m.x === x && m.y === y && m.hp > 0) || null; }
  itemsAt(x, y) { return this.s.items.filter((it) => it.x === x && it.y === y); }
  isFree(x, y, who = this.player) {
    return inside(this.level, x, y) && this.walkableAt(x, y, who) && !this.monsterAt(x, y) && !(this.player.x === x && this.player.y === y);
  }
  freeNear(x, y, r, who) { // who: the monster (or a { type } stub) to be placed there
    for (let k = 0; k < 40; k++) {
      const nx = x + this.rng.int(-r, r), ny = y + this.rng.int(-r, r);
      const t = this.isFree(nx, ny, who) && tileAt(this.level, nx, ny);
      if (t && t !== T.STAIRS && t !== T.UPSTAIRS && t !== T.SHOP) return { x: nx, y: ny };
    }
    return null;
  }
  equipped(slot) {
    const id = this.player.equip[slot];
    return id ? this.player.inv.find((it) => it.id === id) || null : null;
  }
  isEquipped(it) { return Object.values(this.player.equip).includes(it.id); }
  // The items worn in the slots that take `kind` ('ring': both ring slots), in slot order.
  wornOf(kind) { return slotsFor(kind).map((slot) => this.equipped(slot)).filter(Boolean); }
  // Every worn item, in EQUIP_SLOTS order.
  wornItems() { return EQUIP_SLOTS.map((slot) => this.equipped(slot)).filter(Boolean); }
  // The definitions of what you wear whose bonuses count: each item kind once,
  // so a second ring of might on the other hand adds nothing (a ring of mending
  // and a ring of might do add up). stats() and gearLight() sum over these.
  wornDefs() {
    const out = [];
    for (const it of this.wornItems()) { const d = this.idef(it); if (d && !out.includes(d)) out.push(d); }
    return out;
  }

  stats() {
    const p = this.player, b = p.bonus;
    const w = this.equipped('weapon'), a = this.equipped('armour');
    const wd = w && this.idef(w);
    const fury = b.fury && p.hp < p.maxHp * 0.4 ? b.fury : 0;
    // Bonus fields any worn item may carry (rings, charms and relics): ac, dodge,
    // light, stealth, dmgBonus, regen (a multiplier), oilSave, plus the relic
    // flags below, and the lens fields (src/data/lenses.js): notice, flashOil,
    // flashCooldown, lanceRange, lanceTurns. Summed over every slot (EQUIP_SLOTS:
    // both rings count).
    // Two of the same ring do not add up: the second of a kind counts for nothing (wornDefs).
    // Affixes on worn items (src/data/affixes.js) add their fields too: wornMods.
    const defs = this.wornDefs(), mods = this.wornMods(defs);
    const sum = (k) => mods.reduce((n, d) => n + (d[k] || 0), 0);
    const has = (k) => defs.find((d) => d[k]);
    const moss = has('mossRegen'), lv = this.level;
    const onMoss = !!moss && !!lv && !!lv.lit[idx(lv, p.x, p.y)];
    const A = attrEffects(p.attr);
    const B = this.brewStats ? this.brewStats(p) : null; // bell-bronze, kiln-heart, glowworm (src/brews.js)
    const L = this.lanternStats(b.light + sum('light') + (B?.light || 0), !!has('shroud'), sum('notice') + (B?.notice || 0)), lit = L.lit; // the dial (src/lantern.js)
    this.photicStats?.(L); // the Lampless Abbess shrinks your light (src/photic.js)
    const bless = (k) => (this.blessBonus ? this.blessBonus(k) : 0); // Sister Ama's blessing (src/faith.js)
    return {
      dice: wd ? wd.dmg : '1d3',
      dmgBonus: b.dmg + (w ? w.ench : 0) + sum('dmgBonus') + fury + A.dmg + (B?.dmg || 0),
      acc: 60 + (wd?.acc || 0) + b.acc + (w ? w.ench * 3 : 0) + A.acc + sum('accMod'),
      dodge: 10 + sum('dodge') + b.dodge + A.dodge,
      ac: sum('ac') + (a ? a.ench : 0) + b.ac + (B?.ac || 0),
      light: L.light,
      lit, dial: L.dial, notice: L.notice, noticeBase: L.noticeBase, noticeCap: L.noticeCap, lantern: L.lantern, unseenWithin: L.unseenWithin,
      stone: !!L.stone, // carrying the Dawnstone on the road home (src/dawnroad.js)
      noticeLens: L.noticeLens, noticeAdj: sum('notice'), noticeBrew: B?.notice || 0, // worn 'notice' (a verdant lens) and a glowworm brew's, and what they did to the lit range
      flashOil: sum('flashOil'), flashCooldown: sum('flashCooldown'), lanceRange: sum('lanceRange'), lanceTurns: sum('lanceTurns'),
      // the variety sweep, item 5 (src/charms.js): the new lenses' fields
      flashRadius: sum('flashRadius'), flashDaze: sum('flashDaze'), lanceOil: sum('lanceOil'), lanceMark: sum('lanceMark'),
      crit: Math.max(0, 0.05 + b.crit + sum('crit')), // a cutpurse's farthing adds to it
      stealth: Math.max(-0.5, b.stealth + sum('stealth') + bless('stealth')), // below -0.5 would wake sleepers too often (1 / (1 + stealth))
      regen: (1 + (b.regen + bless('regen')) * 0.6) * mods.reduce((n, d) => n * (d.regen || 1), 1) * (onMoss ? moss.mossRegen : 1) * A.regen * (this.lampRegen ? this.lampRegen(defs) : 1) * (this.hallowRegen ? this.hallowRegen() : 1), // a lamplighter's amulet in a lit lamp's ring (src/charms.js); a Hallowed Ring (src/faith.js)
      fury: !!fury,
      oilSave: Math.max(-0.5, Math.min(0.8, b.oilSave + sum('oilSave') + A.oilSave + bless('oilSave'))),
      // Relic flags (see MODDING.md).
      doorLight: lit && L.dial >= 2 && !!has('doorLight'),
      unseen: L.unseen,
      deflect: Math.min(0.9, sum('deflect')),
      oilHeal: sum('oilHeal'),
      poisonImmune: !!has('poisonImmune'),
      onMoss,
    };
  }

  combatOf(a) {
    if (a === this.player) {
      const st = this.stats();
      return { acc: st.acc, dodge: st.dodge, ac: st.ac, dice: st.dice, bonus: st.dmgBonus, crit: st.crit };
    }
    const d = this.mdef(a);
    const confused = a.status.confused ? 15 : 0;
    const dazzled = a.status.dazzled ? DAZZLE_ACC : 0; // a Flash (src/lanternarts.js): it hits less, dodges as well as ever
    return { acc: d.acc - confused - dazzled, dodge: d.dodge - confused, ac: d.armour || 0, dice: d.atk, bonus: 0, crit: 0.03 };
  }

  hitChance(att, def) {
    if (def !== this.player && def.asleep) return 1;
    const a = this.combatOf(att), d = this.combatOf(def);
    const mark = att === this.player && def.status?.marked ? MARK_ACC : 0; // a Lance's mark (src/lanternarts.js)
    return Math.max(0.1, Math.min(0.95, 0.35 + (a.acc + mark - d.dodge) / 100));
  }

  canSee(m) { return !!this.player.status.mind || this.inSight(m); }
  // Truly in sight: canSee() without the potion of clarity, which only senses.
  // Effects that reach every monster "in sight" use monstersInSight().
  inSight(m) {
    const p = this.player;
    if (!this.vis) return false;
    const i = idx(this.level, m.x, m.y);
    // Marked by a Lance (src/lanternarts.js): seen anywhere in your line of sight, lit or not.
    if (m.status?.marked && this.los?.[i]) return true;
    if (!this.vis[i]) return false;
    if (this.mdef(m).shadow) return dist(m.x, m.y, p.x, p.y) <= 1 || !!this.level.lit[i];
    return true;
  }
  visibleMonsters() {
    return this.s.monsters.filter((m) => m.hp > 0 && !m.disguised && this.canSee(m));
  }
  monstersInSight() {
    return this.s.monsters.filter((m) => m.hp > 0 && !m.disguised && this.inSight(m));
  }
  threats() { return this.visibleMonsters().filter((m) => !m.asleep && !this.harmless(m)); }
  // The awake monsters in view that should stop auto-explore and resting: ones
  // hunting you, ones close by, and ranged ones that could already shoot you.
  // A bat flitting about on the far side of a lit hall doesn't count.
  //
  // Playability P2: things that will never come do not hold you up. A timid
  // thing that keeps away (flee 1 or more, like a glimmerkin), and one that keeps
  // its distance with nothing to shoot, count only within 2 tiles, where they
  // may be cornered and bite. One that has come no closer for DANGER_STALL turns
  // stops counting if it is running away, or if it has no way to you over the
  // ground (playerMap) and nothing that could shoot you from there. Coming any
  // closer starts the count again (a rallied goblin, a hound round the water).
  // m.near = [closest, turn it got there, turn last seen counted].
  dangers() {
    const p = this.player, turn = this.s.turn, pm = this.playerMap;
    return this.threats().filter((m) => {
      const d = this.mdef(m), dd = dist(m.x, m.y, p.x, p.y);
      // Monsters you only sense (potion of clarity) count once they are close.
      if (!this.vis[idx(this.level, m.x, m.y)] && dd > 3) return false;
      const flees = this.isFleeing(m), shoots = !!d.ranged && dd <= d.ranged.range;
      if (dd > 2 && this.keepsAway(m)) return false;
      const near = m.near;
      if (!near || near[2] < turn - 1 || dd < near[0]) m.near = [dd, turn, turn];
      else near[2] = turn;
      const stalled = dd > 2 && turn - m.near[1] >= DANGER_STALL;
      if (stalled && flees) return false;
      if (stalled && !shoots && pm && pm[idx(this.level, m.x, m.y)] < 0) return false;
      // One running away from you is no danger once it is well off.
      if (flees && dd > 5) return false;
      return m.hunting || dd <= 5 || (d.ranged && dd <= d.ranged.range);
    });
  }
  // Playability P2: a timid thing that keeps away (flee 1 or more, like a
  // glimmerkin), or one that keeps its distance with nothing to shoot. Past 2
  // tiles it never comes: dangers() leaves it out, and so does the bot's walk to
  // a lamp (Bot.relight in tools/sim.mjs).
  keepsAway(m) {
    const d = this.mdef(m);
    return (this.isFleeing(m) && d.flee >= 1) || !!(d.keepAway && !d.ranged);
  }
  isFleeing(m) {
    const d = this.mdef(m);
    // flee: 1 or more is a timid thing (src/photic.js) that keeps away even unhurt.
    return !!(m.status.afraid || (d.flee && (d.flee >= 1 || m.hp < m.maxHp * d.flee))) && !m.status.rallied;
  }
  // Why auto-explore and resting won't go on, naming the nearest danger and where
  // it is (it may be off the edge of the screen): 'Not with the tunnel goblin in
  // sight (18 tiles south).' Returns null when nothing is in the way.
  // explore: auto-explore asks (Playability P2): while this.braveLeft > 0 (a
  // second x at the spot it refused, set by the UI; the bot never sets it) only
  // hunters stop it, and when none of them hunts, the refusal says how to go on.
  dangerReason(explore = false) {
    const p = this.player, brave = explore && this.braveLeft > 0;
    const list = brave ? this.dangers().filter((m) => m.hunting) : this.dangers();
    if (!list.length) return null;
    const m = list.reduce((a, b) => (dist(b.x, b.y, p.x, p.y) < dist(a.x, a.y, p.x, p.y) ? b : a));
    const dd = dist(m.x, m.y, p.x, p.y), more = list.length > 1 ? ` and ${list.length - 1} more` : '';
    const on = explore && !brave && list.every((x) => !x.hunting) ? ' Explore again to go on anyway.' : '';
    return `Not with ${this.name(m)}${more} in sight (${dd} tile${dd === 1 ? '' : 's'} ${compass(m.x - p.x, m.y - p.y)}).${on}`;
  }

  // ---------- vision ----------
  // opts.quiet (used when a save is loaded): only the sight maps; nothing is noticed.
  afterMove(opts) {
    const quiet = !!opts?.quiet;
    this.s.monsters = this.s.monsters.filter((m) => m.hp > 0);
    const lv = this.level, p = this.player;
    const n = lv.w * lv.h;
    this.los = new Uint8Array(n);
    this.vis = new Uint8Array(n);
    const st = this.stats(), light = st.light;
    const seen0 = this.pinned ? lv.seen.slice() : null; // held at lv.start for a new level's handlers (enterLevel): you are not there
    // A doorLight relic lets the lantern's light (and so your sight) pass closed doors within its radius.
    // Smoke (src/surfaces.js) blocks sight as a wall does.
    const sf = lv.surf;
    const opaque = (x, y) => !inside(lv, x, y) || (!transparent(lv.tiles[idx(lv, x, y)]) && !(st.doorLight && lv.tiles[idx(lv, x, y)] === T.DOOR && edist(x, y, p.x, p.y) <= light)) || (sf != null && sf[idx(lv, x, y)] === SMOKE_SURF);
    const reach2 = light + 0.5 < 0 ? -1 : (light + 0.5) * (light + 0.5), los = this.los, vis = this.vis, w = lv.w, h = lv.h, px = p.x, py = p.y; // perf: squared distance, no closures over idx
    computeFov(p.x, p.y, 22, opaque, (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = y * w + x;
      los[i] = 1;
      if ((x - px) * (x - px) + (y - py) * (y - py) <= reach2 || lv.lit[i]) { vis[i] = 1; lv.seen[i] = 1; }
    });
    this.lanternSight(); // the pool of light round a set-down lantern
    if (seen0) for (let i = 0; i < n; i++) lv.seen[i] = seen0[i];
    if (quiet) { this.playerMap = this.playerDistances(lv, p.x, p.y, this.passable()); return; }
    for (const it of this.s.items) if (this.vis[idx(lv, it.x, it.y)]) it.seen = true;
    for (const m of this.s.monsters) if (m.disguised && this.vis[idx(lv, m.x, m.y)]) m.guiseSeen = true; // remembered as an item is
    if (lv.guiseLeft && !(lv.guiseLeft = lv.guiseLeft.filter((q) => !this.vis[idx(lv, q.x, q.y)])).length) delete lv.guiseLeft; // seen again: gone
    if (!this.holdSpot) this.spotTraps(); // held while a new level's arrival handlers run (enterLevel)
    this.noticeRooms();
    this.playerMap = this.playerDistances(lv, p.x, p.y, this.passable());
    // Notice monsters that have just come into view.
    if (!this.seenMonsters) this.seenMonsters = new Set();
    const now = new Set();
    for (const m of this.s.monsters) {
      if (m.hp <= 0 || !this.canSee(m)) continue;
      now.add(m.id);
      if (m.disguised || this.harmless(m)) continue; // townsfolk, and the Remnants at peace (their hold says its words: noticeRooms)
      if (!this.seenMonsters.has(m.id)) {
        const d = this.mdef(m);
        this.pageSeen(m); // monster pages (src/monsterpages.js)
        if (this.announceUnique(m)) { /* first sight of a unique: its arrival message */ } else if (this.s.turn - (m.lastSeen ?? -99) > 8) {
          this.msg(`You see ${d.boss || d.unique ? d.name : (/^[aeiou]/i.test(d.name) ? 'an ' : 'a ') + d.name}${m.asleep ? ' (asleep)' : ''}.`, m.asleep ? 'info' : 'warn');
          if (!m.asleep) this.interrupt = 'monster';
        }
      }
      m.lastSeen = this.s.turn;
      m.seenAt = idx(lv, m.x, m.y);
      m.seenAsleep = !!m.asleep; // as you last saw it (the aim's aimKnows): its waking out of sight is not seen
    }
    this.seenMonsters = now;
    this.lastNightCheck?.(); // an echo of the last night: first sight, and stepping in (src/echoes.js)
  }

  // perf: the distance map monsters chase you by. Waiting, resting and fighting
  // leave you where you were; when you have not moved and no tile has changed
  // (and no 'walkable' filter is in play, which can depend on light), the last
  // map is still right.
  playerDistances(lv, x, y, passable) {
    const c = this._pmCache, tiles = lv.tiles, n = tiles.length;
    if (!passable && c && c.lv === lv && c.x === x && c.y === y && c.tiles.length === n) {
      let same = true;
      for (let i = 0; i < n; i++) if (c.tiles[i] !== tiles[i]) { same = false; break; }
      if (same) return c.map;
    }
    if (passable) {
      // Each wall is asked once, not once per neighbour (filters are not cheap).
      const memo = new Uint8Array(n), ask = passable;
      this._pmCache = null;
      return distanceMap(lv, x, y, (t, j) => (memo[j] ? memo[j] === 1 : (memo[j] = ask(t, j) ? 1 : 2) === 1));
    }
    const map = distanceMap(lv, x, y, null);
    const copy = c && c.tiles.length === n ? c.tiles : new Int32Array(n);
    for (let i = 0; i < n; i++) copy[i] = tiles[i];
    this._pmCache = { lv, x, y, tiles: copy, map };
    return map;
  }

  // ---------- messages ----------
  // The log keeps its last 300 lines, so never tell what was said by its length:
  // msgCount (not saved) counts every line said, a repeat included, and logAfter
  // gives the lines after a mark taken with logMark().
  msg(text, cls = '') {
    this.msgCount = (this.msgCount || 0) + 1; // one count a line said (the sheets' notes, the UI's runAuto: did a stop say why?)
    const log = this.s.log, last = log[log.length - 1];
    if (last && last.text === text && this.s.turn - last.turn < 3) { last.n++; last.turn = this.s.turn; }
    else log.push({ text, cls, turn: this.s.turn, n: 1 });
    if (log.length > 300) log.splice(0, log.length - 300);
  }
  logMark() { return this.s.log[this.s.log.length - 1] || null; }
  logAfter(mark) { const log = this.s.log; return mark ? log.slice(log.lastIndexOf(mark) + 1) : log.slice(); }
  // msg(), and the log entry it went into, so a line can be finished once the
  // numbers are known (Playability P6: "hits you (5)", "It sears 2 things for 14.").
  msgRef(text, cls = '') {
    this.msg(text, cls);
    return this.s.log[this.s.log.length - 1];
  }
  // A status ticking on you (P6): "You burn (2)." and, tick after tick, one line
  // that adds up: "You burn (7 in all)." with the usual ×n count.
  tickLine(kind, n) {
    if (!(n > 0)) return;
    const head = kind === 'burning' ? 'You burn' : 'The poison hurts you';
    const log = this.s.log, turn = this.s.turn;
    for (let k = log.length - 1; k >= Math.max(0, log.length - 3); k--) {
      const e = log[k];
      if (e.tick !== kind || turn - e.turn > 1) continue;
      e.total += n; e.n++; e.turn = turn; this.msgCount = (this.msgCount || 0) + 1; // said again, as msg's repeat
      e.text = `${head} (${e.total} in all).`;
      return;
    }
    Object.assign(this.msgRef(`${head} (${n}).`, 'hurt'), { tick: kind, total: n });
  }
  // A line about your oil going (P6): the amount in the text and a callout.
  oilGone(before, text) {
    const n = Math.round(before - this.player.oil);
    if (!(n > 0)) return;
    this.msg(text.replace('{n}', n), 'bad');
    this.callout?.(this.player.x, this.player.y, `-${n} OIL`, '#ff7b5a', 1);
  }
  name(a, cap = false) {
    if (a === this.player) return cap ? 'You' : 'you';
    const d = this.mdef(a);
    const s = d.boss || d.unique ? d.name : 'the ' + d.name;
    return cap ? s[0].toUpperCase() + s.slice(1) : s;
  }
  // A monster as you know it: its name when you can see it, else "something"
  // (one in the dark, or a mimic still in its disguise). For your own throws, shots,
  // zaps and spells, whose real path still strikes what you cannot see.
  seenName(a, cap = false) {
    if (a === this.player || (this.canSee(a) && !a.disguised)) return this.name(a, cap);
    return cap ? 'Something' : 'something';
  }

  // "your lantern", but "the Lamplighters' Rosary" for a name that already has
  // its article (the holy relics, src/data/faith.js), not "your the ...", and
  // "Bram's leather armour" for an heirloom (src/flame.js), not "your Bram's ...".
  yourItem(it) {
    const n = this.itemName(it);
    return it.heirOf || /^the /i.test(n) ? n : `your ${n}`;
  }

  // `known` overrides whether the player knows what it is (shops label their goods).
  // `tag` false leaves off the "(cursed)" tag, for sentences that already say so.
  itemName(it, withQty = true, known = this.isKnown(it), tag = true) {
    const d = this.idef(it);
    if (d.kind === 'gold') return `${it.qty} gold`;
    let base;
    if (!known) {
      const f = this.s.flavour[d.id] || ['strange', '#ccc'];
      base = d.kind === 'potion' ? `${f[0]} potion` : d.kind === 'wand' ? `${f[0]} wand` : `scroll titled "${f[0]}"`;
    } else base = d.name;
    // Untried gear hides its plus and affix (src/curses.js); a known affix goes in front.
    const veiled = !!it.veiled;
    if (veiled) base = `untried ${base}`;
    else if (it.affix) { const a = this.reg.affix?.[it.affix]; if (a) base = `${a.name} ${base}`; }
    if (it.heirOf) base = `${String(it.heirOf).split(' ')[0]}'s ${base}`;
    const many = withQty && it.qty > 1;
    if (many) base = pluralName(base);
    if (it.ench && !veiled) base += ` ${it.ench > 0 ? '+' : ''}${it.ench}`;
    if (it.cursed && !veiled && tag) base += ' (cursed)';
    if (d.kind === 'wand' && known) base += ` (${it.charges ?? 0})`;
    if (d.kind === 'staff') base += ` (${it.charges ?? 0}/${this.staffMax(it)})`;
    if (d.label) { const l = d.label(this, it); if (l) base += ` ${l}`; }
    return many ? `${it.qty} ${base}` : base;
  }
  // "a dagger", "an amber potion", "3 flasks of oil", "the Dawnstone", "Bram's leather armour" (an heirloom's possessive is its own article).
  aName(it) {
    const n = this.itemName(it);
    if (it.heirOf || /^(\d|the )/i.test(n)) return n;
    if (this.idef(it).relic) return 'the ' + n;
    return (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n;
  }
  itemColour(it) {
    const d = this.idef(it);
    if ((d.kind === 'potion' || d.kind === 'wand') && !d.known) return (this.s.flavour[d.id] || [0, '#ccc'])[1];
    if (d.kind === 'scroll') return '#efe3c2';
    return d.colour || '#ddd';
  }
  isKnown(it) { const d = this.idef(it); return d.known || !!this.s.known[d.id] || (d.kind !== 'potion' && d.kind !== 'scroll' && d.kind !== 'wand'); }
  identify(type) { this.s.known[type] = true; }
  identifyAll() { for (const it of this.player.inv) this.identify(it.type); }

  // ---------- turn engine ----------
  // Every player command goes through here. fn returns true if it used a turn.
  act(fn) {
    // The Dawnstone choice holds the world still until you choose (liftDawnstone).
    if (this.s.over || this.s.pendingPerks || this.s.pendingChoice?.kind === 'dawnstone') return false;
    const choice = this.s.pendingChoice, shop = this.s.shop;
    const used = fn();
    if (!used) return false;
    this.s.trapWarn = null;
    this.s.parleyWarn = null;
    // Doing anything else walks away from an open choice or shop (unless it opened a new one).
    if (choice && this.s.pendingChoice === choice) this.s.pendingChoice = null;
    if (shop && this.s.shop === shop) this.s.shop = null;
    this.player.energy -= this.nextCost ?? 100; // 'stepCost' (move) may change it
    this.nextCost = null;
    // Lifting the Dawnstone stops time: nothing moves until an ending is chosen.
    // (An ending that sets the game going again calls advance() itself.)
    if (this.s.pendingChoice?.kind === 'dawnstone') return true;
    this.advance();
    return true;
  }

  speedOf(a) {
    const base = a === this.player ? a.speed : this.mdef(a).speed;
    return base * (a.status.haste ? 2 : 1) * (a.status.slow ? 0.5 : 1);
  }

  advance() {
    const p = this.player;
    for (let guard = 0; guard < 5000 && !this.s.over; guard++) {
      if (p.energy >= 100) {
        this.playerTurnStart();
        if (this.s.over) break;
        if (p.status.asleep) { p.energy -= 100; continue; }
        break;
      }
      for (const m of this.s.monsters.slice()) {
        if (m.hp <= 0) continue;
        m.energy += this.speedOf(m);
        while (m.energy >= 100 && m.hp > 0 && !this.s.over) {
          m.energy -= 100;
          this.monsterTurn(m);
        }
      }
      this.s.monsters = this.s.monsters.filter((m) => m.hp > 0);
      p.energy += this.speedOf(p);
    }
    this.afterMove();
  }

  playerTurnStart() {
    const p = this.player, st = this.stats();
    this.s.turn++;
    // Lantern oil, by the dial (src/lantern.js). Nothing burns in hand in town.
    this.burnOil(st);
    this.tickStatus(p);
    if (this.s.over) return;
    this.gearHook('onTurn');
    this.maybeWander();
    this.tickRecall();
    if (this.s.over) return;
    this.tickStaves(); // staves gather their charges back (src/staves.js)
    // Regeneration
    if (!p.status.poison && p.hp < p.maxHp) {
      p.regenTick += st.regen;
      const every = Math.max(5, 10 - Math.floor(p.level / 3));
      while (p.regenTick >= every) { p.regenTick -= every; p.hp = Math.min(p.maxHp, p.hp + 1); }
    }
    this.emit('turn');
  }

  // Now and then something new comes out of the dark, drawn by the light. This is
  // what stops resting from being free. A lit lantern draws them a little faster.
  maybeWander() {
    const s = this.s, p = this.player;
    if (s.depth <= 0 || s.depth >= MAX_DEPTH || (s.wanderers || 0) >= WANDER_MAX) return;
    const every = this.wanderEvery(WANDER_EVERY); // brighter draws them sooner
    if (!this.rng.chance(1 / every)) return;
    const lv = this.level, depth = s.depth;
    const d = this.rng.weighted(this.reg.monsters.filter((x) => x.freq > 0 && !x.mimic), (x) => (depth >= x.depth[0] && depth <= x.depth[1] ? x.freq : 0));
    const at = d && randomFloor(lv, this.rng, (x, y) => this.walkableAt(x, y, { type: d.id }) && !this.los[idx(lv, x, y)] && dist(x, y, p.x, p.y) >= 12 && !this.monsterAt(x, y));
    if (!at) return;
    s.wanderers = (s.wanderers || 0) + 1;
    const m = this.spawn(d.id, at.x, at.y, { hunting: true });
    m.target = { x: p.x, y: p.y };
  }

  tickStatus(a) {
    const st = a.status;
    const inWater = tileAt(this.level, a.x, a.y) === T.WATER;
    if (st.burning) {
      if (inWater) { delete st.burning; if (a === this.player) this.msg('The water puts out the flames.', 'good'); }
      else {
        const hp0 = a.hp;
        this.damage(a, this.rng.int(1, 3), 'burning', null);
        if (a === this.player && a.hp > 0) this.tickLine('burning', hp0 - a.hp);
      }
    }
    if (a.hp > 0 && st.poison) {
      const hp0 = a.hp;
      this.damage(a, 1, 'poison', null);
      if (a === this.player && a.hp > 0) this.tickLine('poison', hp0 - a.hp);
    }
    this.brewTick?.(a); // mossmilk heals a little every turn (src/brews.js)
    for (const k of Object.keys(st)) {
      if (--st[k] <= 0) {
        delete st[k];
        if (k === 'burning') delete a.burnNotYours;
        if (k === 'poison') delete a.poisonYours;
        if (a === this.player) {
          const end = { haste: 'You slow back down.', confused: 'Your head clears.', asleep: 'You wake up.', mind: 'Your sense of the other creatures fades.', poison: 'The poison wears off.', slow: 'You speed back up.', invisible: 'You can be seen again.', ...BREW_TEXT.ends, ...MAGIC_TEXT.ends, ...FAITH_TEXT.ends }[k];
          if (end) this.msg(end, 'info');
        }
      }
    }
  }

  // Returns false if the status could not take hold.
  addStatus(a, k, turns) {
    if (a.peaceful) return false; // the Remnants at peace (src/remnants.js)
    if (a === this.player && k === 'poison' && this.stats().poisonImmune) return false;
    if (a === this.player) turns = this.statusTurns(k, turns);
    else if (k === 'burning') turns += (this.player?.bonus?.fireTurns || 0) + Math.max(0, this.wornSum?.('fireTurns') || 0); // the Sapper's Kindler; a tinderbox talisman (src/charms.js)
    if (k === 'burning') delete a.burnNotYours; // lit again, by your fire or the world's: the burn is yours again (a monster's tell sets it back, src/tells.js)
    if (k === 'poison') delete a.poisonYours; // poisoned again: not yours unless you did it (your gall sets it back, src/data/brews.js)
    a.status[k] = Math.max(a.status[k] || 0, turns);
    if (a === this.player) this.interrupt = 'status';
    return true;
  }

  heal(a, n) {
    const before = a.hp;
    a.hp = Math.min(a.maxHp, a.hp + n);
    if (a.hp > before) this.fx.push({ t: 'heal', x: a.x, y: a.y, n: a.hp - before, hidden: a !== this.player && !this.canSee(a) });
  }

  // ---------- combat ----------
  attack(att, def) {
    const rng = this.rng;
    if (def.disguised) this.revealMimic(def);
    const sleeping = def !== this.player && def.asleep;
    this.pageFought(att === this.player ? def : def === this.player ? att : null); // monster pages
    this.fx.push({ t: 'bump', id: att.id, x: att.x, y: att.y, dx: Math.sign(def.x - att.x), dy: Math.sign(def.y - att.y) });
    if (!rng.chance(this.hitChance(att, def))) {
      this.fx.push({ t: 'miss', x: def.x, y: def.y, hidden: def !== this.player && !this.canSee(def) });
      if (att === this.player) this.msg(`You miss ${this.name(def)}.`, 'dim');
      else if (def === this.player) this.msg(`${this.name(att, true)} misses you.`, 'dim');
      if (att === this.player) this.noise(def.x, def.y, NOISE.melee, 'melee');
      this.emit('miss', att, def);
      return;
    }
    const a = this.combatOf(att), d = this.combatOf(def);
    // The sweep (B3): a blow that lands does at least 1 before armour, so a
    // weak arm (Might 8, a dagger) still out-hurts a leech's bite.
    let dmg = Math.max(1, rng.roll(a.dice) + a.bonus);
    let crit = sleeping || rng.chance(a.crit);
    dmg = this.ask('meleeDamage', dmg, att, def, crit);
    const ambush = !sleeping && this.ambushes(att, def); // striking from the dark (src/lantern.js)
    if (crit || ambush) dmg *= Math.max(crit ? 2 : 1, ambush ? AMBUSH_MULT + Math.max(0, this.wornSum('ambush')) : 1); // a gloamsteel dirk adds to it (src/arms.js)
    const blocked = rng.int(0, d.ac);
    dmg = Math.max(0, dmg - blocked);
    if (att === this.player) {
      if (sleeping) this.msg(`You strike ${this.name(def)} in its sleep!`, 'hit');
      else if (ambush) { this.msg('You strike out of the dark.', 'hit'); this.callout?.(def.x, def.y, 'AMBUSH', '#c9a0ff', 2); }
      else this.msg(dmg ? `You ${crit ? 'critically ' : ''}hit ${this.name(def)}.` : `Your blow glances off ${this.name(def)}.`, dmg ? 'hit' : 'dim');
    } else if (def === this.player) {
      if (dmg) this.hurtLine = this.msgRef(`${this.name(att, true)} ${crit ? 'savagely ' : ''}hits you.`, 'hurt');
      else this.msg(`${this.name(att, true)}'s attack glances off your armour.`, 'dim');
    }
    if (dmg > 0) this.damage(def, dmg, 'melee', att, crit);
    this.hurtLine = null;
    if (att === this.player) this.noise(def.x, def.y, NOISE.melee, 'melee');
    this.emit('hit', att, def, dmg, crit);
    // att.hp > 0: thorns (src/arms.js, on 'hit') may have killed it mid-blow,
    // and a dead monster's blow carries nothing more.
    if (dmg > 0 && def === this.player && def.hp > 0 && att !== this.player && att.hp > 0) {
      const md = this.mdef(att);
      if (md.onHit && rng.chance(md.onHit.chance ?? 1)) {
        if (this.addStatus(def, md.onHit.status, md.onHit.turns)) this.msg(md.onHit.msg || this.statusMsg(md.onHit.status), 'bad');
      }
      if (md.drainOil && def.oil > 0) {
        const before = def.oil;
        def.oil = Math.max(0, def.oil - md.drainOil * (1 - (this.trait('drainResist') || 0)));
        this.oilGone(before, `${this.name(att, true)} drinks {n} oil from your lantern.`);
        this.fx.push({ t: 'drain', x: def.x, y: def.y });
        this.oilToHealth(before - def.oil, 8);
      }
      this.abilityHit(att, dmg);
      if (md.onHitPlayer) md.onHitPlayer(this, att, dmg);
    }
  }

  damage(target, n, kind, source, crit = false) {
    if (target.hp <= 0 || target.peaceful) return; // the Remnants at peace take nothing (src/remnants.js)
    const isP = target === this.player;
    if (isP) n = this.ask('playerDamage', n, target, kind, source);
    // Resistances: { fire: 0.5 } takes half from fire. The ancestry's and worn
    // armour's (a kiln apron, src/arms.js) combine.
    const resist = isP && this.resistOf(kind);
    if (resist && n > 0) n = Math.max(1, Math.round(n * (1 - resist)));
    // A wick-ward (src/magic.js) soaks last: it pays only what would reach you.
    if (isP && n > 0 && this.wardSoak) n = this.wardSoak(n, target);
    target.hp -= n;
    // A blow or shot's line, waiting for what it cost you (P6): "hits you (5)."
    if (isP && this.hurtLine) { this.hurtLine.text = this.hurtLine.text.replace(/([.!])$/, ` (${n})$1`); this.hurtLine = null; }
    // hidden: struck out of your sight, so no number is drawn over the dark (src/render.js).
    this.fx.push({ t: 'dmg', x: target.x, y: target.y, n, crit, kind, player: isP, hidden: !isP && !this.canSee(target), ...((kind === 'burning' && target.burnNotYours) || (source && source !== this.player) ? { theirs: 1 } : null) }); // theirs: a monster's fire (its burn, or its own blow), for the barrels it sets off (src/landmarks.js)
    if (isP) {
      this.s.stats.dmgTaken += n;
      // Poison or flames ticking away interrupt as 'poison' / 'burning', so the UI
      // can rest (or keep exploring) through them; anything else is 'hurt'.
      this.interrupt = !source && (kind === 'poison' || kind === 'burning') ? this.interrupt || kind : 'hurt';
      if (source && source !== this.player) { this.s.hurtTurn = this.s.turn; this.pageFought(source); this.pageHurt(source, kind); }
      if (target.status.asleep) delete target.status.asleep;
      // Worn charms that answer a blow (src/charms.js): the ferryman's token turns
      // a killing one back; the soot-cat talisman smokes when one leaves you low.
      // A vigil kept (src/faith.js) holds after the token.
      if (target.hp <= 0 && (this.ferryRescue?.() || this.vigilRescue?.())) return;
      if (target.hp > 0) this.charmHurt?.(n, kind, source);
    } else {
      if (source === this.player) { this.s.stats.dmgDealt += n; this.pageFought(target); }
      target.asleep = false;
      // Only your own blow tells it where you stand. A burn or poison ticking, a
      // trap, the world's fire or another monster only wakes it: the potion of the
      // unseen, a hood and a banishing keep their word (it finds you by noticePlayer, if it can).
      if (source === this.player) { target.hunting = true; target.target = { x: this.player.x, y: this.player.y }; }
      if (target.disguised) this.revealMimic(target);
      this.photicHurt?.(target, source); // grudges, and struck moths (src/photic.js)
      const d = this.mdef(target);
      if (d.splits && target.hp >= 4 && this.s.monsters.filter((m) => m.type === target.type).length < 12) {
        const spot = this.freeNear(target.x, target.y, 1, target);
        if (spot) {
          const half = Math.floor(target.hp / 2);
          target.hp -= half;
          const c = this.spawn(target.type, spot.x, spot.y, { hunting: !!target.hunting }); // knows what its parent knows: a tick's split does not find you
          c.target = target.target ? { ...target.target } : null;
          c.hp = half; c.maxHp = target.maxHp;
          if (this.hush !== target && this.canSee(target)) this.msg(`${this.name(target, true)} splits in two!`, 'warn'); // out of sight, not named
        }
      }
      if (target.hp > 0) this.staggerCheck?.(target, n); // tells (src/tells.js)
      if (d.phases && target.hp > 0) this.checkPhases(target);
    }
    if (target.hp <= 0) this.die(target, source, kind);
  }

  die(a, source, kind) {
    if (a === this.player) {
      a.hp = 0;
      this.s.over = true;
      // source is the player when you catch yourself in your own blast.
      this.s.deathBy = source && source !== this.player ? this.mdef(source).name : { poison: 'poison', burning: 'flames', fire: 'flames' }[kind] || kind;
      this.flameDeath(source, kind); // the Line of the Flame (src/flame.js)
      this.pageDeath(source, kind); // monster pages (src/monsterpages.js)
      this.msg(`You die in ${this.placeName(this.s.depth)}...`, 'bad');
      this.fx.push({ t: 'death', x: a.x, y: a.y, player: true });
      this.emit('death');
      return;
    }
    const d = this.mdef(a), seen = this.canSee(a);
    this.fx.push({ t: 'death', x: a.x, y: a.y, colour: d.colour, hidden: !seen });
    const byPlayer = source === this.player || kind === 'fire' || kind === 'lightning' || (kind === 'burning' && !a.burnNotYours) || (kind === 'poison' && !!a.poisonYours); // a fire a monster set (src/tells.js) is not yours; poison you dealt is
    // A death out of your sight is not named in the log (the Warden's hall shakes
    // all the same); one your own hand dealt is heard. this.hush is a monster hurt
    // out of your sight by first light round a corner (src/lamps.js): not a word.
    if (this.hush !== a && (seen || d.boss)) this.msg(`${this.name(a, true)} ${d.dies || (d.boss ? 'falls, and the hall shudders' : 'dies')}.`, d.boss || d.unique ? 'story' : 'kill');
    else if (this.hush !== a && source === this.player) this.msg('You hear something die.', 'kill');
    if (d.unique) this.legend().slain[a.type] = this.s.depth;
    const fx0 = this.fx.length;
    this.abilityDeath(a, byPlayer ? this.player : source); // a death that is yours: so is what its burst kills
    if (d.onDeath) d.onDeath(this, a, source);
    if (d.carries) this.s.items.push(this.makeItem(d.carries, { x: a.x, y: a.y }));
    else if (d.drops && this.rng.chance(d.drops.chance ?? 1)) {
      const it = this.reg.item[this.rng.pick(d.drops.items)];
      if (it) this.s.items.push(this.makeItem(it.id, { x: a.x, y: a.y, ...this.rollItemExtras(it) }));
    } else if (!d.noLoot && this.rng.chance(0.08)) {
      const loot = this.reg.items.filter((x) => x.freq > 0 && x.kind !== 'gold');
      const it = this.rng.weighted(loot, (x) => x.freq);
      if (it) this.s.items.push(this.makeItem(it.id, { x: a.x, y: a.y, ...this.rollItemExtras(it) }));
    }
    if (byPlayer) this.s.stats.kills[a.type] = (this.s.stats.kills[a.type] || 0) + 1;
    // A death burst (abilityDeath) can kill you too: the dead earn nothing.
    if (byPlayer && !this.s.over) {
      this.gainXp(this.killXp(a, d, seen || !!d.boss)); // the taper (src/revisit.js): less from things far beneath you
      if (this.player.bonus.onKill) this.heal(this.player, this.player.bonus.onKill);
      this.gearHook('onKill', a);
    }
    // A contract a death out of your sight finished is done (the Ledger counts it)
    // but told only on your next arrival: the line would name what died, and when.
    this.checkBounties({ quiet: this.hush === a || !(seen || d.boss) });
    this.emit('kill', a, source);
    // What a death out of sight sets off (a burst's splash, a glow, a dropped
    // torch and the grease it lights, a lantern back in the line) is not drawn where you cannot see it.
    // A splash or a glow has a radius: it is hidden only when none of the cells it reaches is in view.
    const cover = (e) => {
      if (e.cells || !(e.r > 0)) return e.cells || [[e.x, e.y]];
      const out = [];
      for (let y = e.y - e.r; y <= e.y + e.r; y++) for (let x = e.x - e.r; x <= e.x + e.r; x++) {
        if (inside(this.level, x, y) && (e.t === 'splash' ? this.blastReaches(e.x, e.y, x, y) : edist(x, y, e.x, e.y) <= e.r)) out.push([x, y]);
      }
      return out;
    };
    if (!seen) for (const e of this.fx.slice(fx0)) if (DEATH_FX.has(e.t) && !cover(e).some(([x, y]) => this.vis?.[idx(this.level, x, y)])) e.hidden = true;
  }

  gainXp(n) {
    const p = this.player;
    p.xp += n;
    while (p.xp >= xpNeed(p.level)) {
      p.level++;
      const gain = Math.max(1, 3 + attrEffects(p.attr).levelHp);
      p.maxHp += gain; p.hp += gain;
      this.s.perkQueue++;
      this.msg(`You reach level ${p.level}! Choose a perk.`, 'level');
      this.fx.push({ t: 'levelup', x: p.x, y: p.y });
      this.interrupt = 'level';
      this.emit('levelUp', p.level); // Magic and the Chapel: a working may be learnt (src/magic.js)
    }
    if (this.s.perkQueue && !this.s.pendingPerks) this.offerPerks();
  }

  offerPerks() {
    const taken = this.s.perksTaken;
    const school = this.magicSchool?.() || null; // the sweep (B5): a school's perks only for its own casters
    const ok = this.reg.perks.filter((k) => (taken[k.id] || 0) < (k.max ?? 1) && (!k.school || k.school === school));
    this.s.pendingPerks = this.rng.shuffle(ok.slice()).slice(0, 3).map((k) => k.id);
    if (!this.s.pendingPerks.length) { this.s.pendingPerks = null; this.s.perkQueue = 0; }
  }

  // Apply a perk directly (starting kits, shrines, mods).
  grantPerk(id) {
    const perk = this.reg.perks.find((k) => k.id === id);
    if (!perk) return false;
    perk.apply(this.player, this);
    this.s.perksTaken[id] = (this.s.perksTaken[id] || 0) + 1;
    return true;
  }

  // Total experience needed to reach a character level.
  xpForLevel(level) { return level <= 1 ? 0 : xpNeed(level - 1); }

  choosePerk(i) {
    const ids = this.s.pendingPerks;
    if (this.s.over || !ids || !ids[i]) return false;
    const perk = this.reg.perks.find((k) => k.id === ids[i]);
    if (!perk) return false;
    perk.apply(this.player, this);
    this.s.perksTaken[perk.id] = (this.s.perksTaken[perk.id] || 0) + 1;
    this.msg(`You gain ${perk.name}: ${perk.desc}`, 'level');
    this.s.pendingPerks = null;
    this.s.perkQueue--;
    if (this.s.perkQueue > 0) this.offerPerks();
    this.afterMove();
    return true;
  }

  revealMimic(m) {
    if (!m.disguised) return;
    const guise = this.guiseItem(m), shown = this.guiseShown(m), many = guise?.qty > 1; // a bundle is named with its count, as it was shown
    const said = guise ? this.itemName(guise, many) : this.mdef(m).mimic.name.replace(/^an? /, '');
    m.disguised = false; m.asleep = false; m.hunting = true;
    if (this.hush !== m && (this.canSee(m) || dist(m.x, m.y, this.player.x, this.player.y) <= 1)) { this.msg(`The ${said} ${many ? 'were' : 'was'} a ${this.mdef(m).name}!`, 'bad'); this.interrupt = 'monster'; }
    // Unmasked out of sight (fire, a blast): nothing is told and nothing stops you,
    // and your map still shows the item, as it would a real one, till you look again.
    else if (shown) (this.level.guiseLeft ||= []).push({ x: m.x, y: m.y, guise: guise?.type ?? null, mon: m.type });
  }

  // ---------- monsters ----------
  monsterTurn(m) {
    const d = this.mdef(m), p = this.player, rng = this.rng;
    this.tickStatus(m);
    if (m.hp <= 0 || this.s.over) return;
    if (d.regen && m.hp < m.maxHp) m.hp = Math.min(m.maxHp, m.hp + d.regen);
    // A wind-up dies with the monster's attention: put to sleep (a drowse wand, a
    // lullaby) it never reaches tellHold below, so its tell would stay on the floor.
    if (m.tell && (m.asleep || m.status.asleep || m.disguised)) this.cancelTell?.(m);
    if (m.status.asleep) return;
    // The Remnants at peace keep to their hold, on a stream of their own (src/remnants.js).
    if (m.peaceful) { this.remnantIdle?.(m); return; }
    // Townsfolk potter about and never fight.
    if (d.townsfolk) { if (rng.chance(0.3)) this.randomStep(m); return; }
    const st = this.stats();
    const dd = dist(m.x, m.y, p.x, p.y);
    const inLos = !!this.los[idx(this.level, m.x, m.y)];

    if (m.disguised) {
      if (dd <= 1) this.revealMimic(m);
      return;
    }
    if (m.asleep) {
      if (inLos && dd <= 8) {
        let chance = 0.1 / (1 + st.stealth);
        if (!st.lit) chance *= dd > 2 ? 0.2 : 0.6;
        else chance *= this.wakeMult(st); // Wick wakes fewer, Blaze more
        if (st.unseen) chance *= 0.5;
        if (dd <= 2) chance *= 2;
        if (rng.chance(chance)) { m.asleep = false; m.hunting = true; m.target = { x: p.x, y: p.y }; }
      }
      return;
    }

    // How far your light gives you away, the shroud, and a set-down lantern (src/lantern.js).
    const seesPlayer = this.noticePlayer(m, st, dd, inLos);
    if (seesPlayer) { delete m.investigate; m.hunting = true; m.target = { x: p.x, y: p.y }; m.lost = 0; }
    else if (m.hunting && ++m.lost > 25) { m.hunting = false; m.target = null; }
    if (this.tellHold?.(m, { dd, seesPlayer, inLos })) return; // staggered, or a blow being wound up (src/tells.js)

    if (m.status.confused && this.confusedBump?.(m)) return; // stumbling into another monster (src/photic.js)
    if (m.status.confused || (d.erratic && rng.chance(d.erratic))) { this.randomStep(m); return; }
    // Special behaviour (uniques, the Warden): act(game, m, info) returns true when it used the turn.
    if (this.abilityAct(m, { dd, seesPlayer, inLos })) return;
    if (d.act && d.act(this, m, { dd, seesPlayer, inLos }) === true) return;
    if (this.ask('monsterAct', false, m, { dd, seesPlayer, inLos })) return;

    if (d.summon && this.reg.monster[d.summon.id] && m.hunting && seesPlayer && m.summoned < d.summon.max && rng.chance(d.summon.chance)) {
      const spot = this.freeNear(m.x, m.y, 2, { type: d.summon.id });
      if (spot) {
        this.spawn(d.summon.id, spot.x, spot.y, { hunting: true });
        m.summoned++;
        if (this.canSee(m)) this.msg(`${this.name(m, true)} calls forth a ${this.mdef({ type: d.summon.id }).name}!`, 'warn');
        this.fx.push({ t: 'summon', x: spot.x, y: spot.y });
        return;
      }
    }

    if (this.isFleeing(m) && m.hunting) {
      if (this.stepAway(m)) return;
      if (dd === 1) { this.attack(m, p); return; }
      // Nowhere to run (its own pack behind it in a doorway, say): cornered, it
      // comes on like the rest instead of plugging the way for ever.
    }

    if (d.ranged && !m.status.dazzled && seesPlayer && dd > 1 && dd <= d.ranged.range && rng.chance(d.ranged.chance) && this.clearShot(m, p)) {
      this.shoot(m, p, d.ranged);
      return;
    }
    if (d.keepAway && seesPlayer && dd <= d.keepAway && dd > 1 && this.stepAway(m)) return;

    if (dd === 1 && m.hunting) { this.attack(m, p); return; }
    if (m.hunting) { this.stepToward(m); return; }
    if (m.investigate && this.investigateStep(m)) return; // a noise, or your lantern
    if (rng.chance(0.25)) this.randomStep(m);
  }

  clearShot(a, b) {
    const sf = this.level.surf; // smoke spoils the aim (src/surfaces.js)
    for (const [x, y] of line(a.x, a.y, b.x, b.y)) {
      if (x === b.x && y === b.y) return true;
      if (!transparent(tileAt(this.level, x, y)) || this.monsterAt(x, y)) return false;
      if (sf && sf[idx(this.level, x, y)] === SMOKE_SURF) return false;
    }
    return true;
  }

  shoot(m, target, r) {
    this.fx.push({ t: 'proj', from: [m.x, m.y], to: [target.x, target.y], glyph: r.glyph, colour: r.colour });
    // Being shot at stops resting and exploring, even when it misses or does no harm.
    if (target === this.player) { this.interrupt = 'hurt'; this.s.hurtTurn = this.s.turn; }
    if (target === this.player && this.rng.chance(this.stats().deflect)) { this.deflectShot(m, r); return; }
    const visible = this.canSee(m);
    const who = visible ? this.name(m, true) : 'Something';
    const chance = Math.max(0.15, Math.min(0.9, 0.3 + (this.mdef(m).acc - this.combatOf(target).dodge) / 100));
    if (!this.rng.chance(chance)) { this.msg(`${who} ${r.verb} you${visible ? '' : ' out of the dark'}, but misses.`, 'dim'); return; }
    let dmg = this.rng.roll(r.dmg);
    if (r.element !== 'fire') dmg = Math.max(0, dmg - this.rng.int(0, Math.floor(this.combatOf(target).ac / 2)));
    // Stopped by armour: a line of its own, as a blow's is (never a 'hurt' line
    // left waiting for a number, which the next like shot would merge into).
    // A hex or a song still takes hold, so it makes no armour claim.
    if (dmg <= 0) this.msg(`${who} ${r.verb} you${visible ? '' : ' out of the dark'}${r.status ? '.' : ', but it glances off your armour.'}`, 'dim');
    else { const shot = this.msgRef(`${who} ${r.verb} you${visible ? '' : ' out of the dark'}.`, 'hurt'); if (target === this.player) this.hurtLine = shot; }
    if (dmg > 0) this.damage(target, dmg, r.element || 'ranged', m);
    this.hurtLine = null;
    if (dmg > 0) this.shotHit(m, target, r);
    if (r.element === 'fire' && target.hp > 0 && this.rng.chance(0.3)) this.addStatus(target, 'burning', 3);
    if (r.status && target.hp > 0) {
      this.addStatus(target, r.status, r.turns || 5);
      if (target === this.player) this.msg(this.statusMsg(r.status), 'bad');
    }
  }

  // What you read when a status takes hold of you.
  statusMsg(status) {
    return { poison: 'You are poisoned!', burning: 'You catch fire!', confused: 'Your head spins.', slow: 'You feel sluggish.' }[status] || `You are ${status}.`;
  }

  canStep(m, x, y) {
    return this.walkableAt(x, y, m) && !this.monsterAt(x, y) && !(x === this.player.x && y === this.player.y);
  }

  moveMonster(m, x, y) {
    const t = tileAt(this.level, x, y);
    if (t === T.DOOR) { this.level.tiles[idx(this.level, x, y)] = T.OPEN; return; }
    this.fx.push({ t: 'move', id: m.id, from: [m.x, m.y], to: [x, y] });
    const fx0 = m.x, fy0 = m.y;
    m.x = x; m.y = y;
    this.emit('moved', m, fx0, fy0);
  }

  stepToward(m) {
    const lv = this.level, pm = this.playerMap;
    const here = pm[idx(lv, m.x, m.y)];
    let best = null, bestV = here >= 0 ? here : Infinity;
    if (here >= 0 && dist(m.x, m.y, this.player.x, this.player.y) <= 30) {
      for (const [dx, dy] of N8) {
        const x = m.x + dx, y = m.y + dy;
        if (!inside(lv, x, y) || !this.canStep(m, x, y)) continue;
        const v = pm[idx(lv, x, y)];
        if (v >= 0 && v < bestV) { bestV = v; best = [x, y]; }
      }
    }
    if (!best) {
      const tx = m.target ? m.target.x : this.player.x, ty = m.target ? m.target.y : this.player.y;
      let bd = edist(m.x, m.y, tx, ty);
      for (const [dx, dy] of N8) {
        const x = m.x + dx, y = m.y + dy;
        if (!this.canStep(m, x, y)) continue;
        const v = edist(x, y, tx, ty);
        if (v < bd) { bd = v; best = [x, y]; }
      }
    }
    if (best) this.moveMonster(m, best[0], best[1]);
  }

  stepAway(m) {
    const lv = this.level, pm = this.playerMap;
    let best = null, bestV = pm[idx(lv, m.x, m.y)];
    for (const [dx, dy] of N8) {
      const x = m.x + dx, y = m.y + dy;
      if (!inside(lv, x, y) || !this.canStep(m, x, y)) continue;
      const v = pm[idx(lv, x, y)];
      if (v > bestV) { bestV = v; best = [x, y]; }
    }
    if (best) { this.moveMonster(m, best[0], best[1]); return true; }
    return false;
  }

  randomStep(m) {
    const opts = N8.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => this.canStep(m, x, y));
    if (opts.length) { const [x, y] = this.rng.pick(opts); this.moveMonster(m, x, y); }
  }

  summonAround(x, y, n) {
    const depth = this.s.depth;
    const pool = this.reg.monsters.filter((d) => d.freq > 0 && depth >= d.depth[0] && depth <= d.depth[1]);
    let made = 0;
    for (let i = 0; i < n; i++) {
      const d = this.rng.weighted(pool, (q) => q.freq);
      const spot = d && this.freeNear(x, y, 2, { type: d.id });
      if (spot) { this.spawn(d.id, spot.x, spot.y, { hunting: true }); made++; this.fx.push({ t: 'summon', x: spot.x, y: spot.y }); }
    }
    return made;
  }

  // ---------- player commands ----------
  move(dx, dy) {
    return this.act(() => {
      const p = this.player;
      let stumbled = false;
      if (p.status.confused && this.rng.chance(0.5)) { [dx, dy] = this.rng.pick(N8); stumbled = true; }
      const x = p.x + dx, y = p.y + dy;
      const m = this.monsterAt(x, y);
      if (m && this.mdef(m).townsfolk && !stumbled) {
        // Swap places with townsfolk instead of hitting them.
        this.fx.push({ t: 'move', id: m.id, from: [m.x, m.y], to: [p.x, p.y] });
        m.x = p.x; m.y = p.y;
        this.fx.push({ t: 'move', id: 0, from: [p.x, p.y], to: [x, y] });
        p.x = x; p.y = y;
        this.msg(`You squeeze past ${this.name(m)}.`, 'dim');
        if (tileAt(this.level, x, y) === T.SHOP) this.openShop(x, y);
        return true;
      }
      // A confused stumble into a townsperson only jostles them, as with the Remnants.
      if (m && stumbled && this.mdef(m).townsfolk) { this.msg(`You stumble into ${this.name(m)}.`, 'dim'); return true; }
      // The Remnants at peace: talk at Wick or darker; brighter, a warning, and
      // a second bump attacks (src/remnants.js). A stumble only jostles them.
      if (m && m.peaceful) {
        if (stumbled) { this.msg(REMNANT_TEXT.stumble(this.mdef(m).name), 'dim'); return true; }
        return this.bumpRemnant(m);
      }
      if (m) { this.attack(p, m); return true; }
      const t = tileAt(this.level, x, y);
      if (t === T.DOOR) { this.level.tiles[idx(this.level, x, y)] = T.OPEN; this.fx.push({ t: 'door', x, y }); this.noise(x, y, NOISE.door, 'door'); return true; }
      if (this.ask('bump', false, x, y)) return true; // w3-landmarks: the 'bump' filter (shove a barrel, tip a brazier, pull a lever)
      if (!this.walkableAt(x, y)) { if (!p.status.confused) { this.umbralBump?.(x, y) || this.cageBump?.(x, y); return false; } this.msg('You stumble into the wall.', 'dim'); return true; } // w2-umbral: say why
      // A trap you can see: the first move into it only warns (no turn used).
      const i = idx(this.level, x, y);
      if (trapKind(t) && !stumbled && this.s.trapWarn !== i) {
        this.s.trapWarn = i;
        this.msg(TILE[t].warn || `There is a ${TILE[t].name} there. Move into it again to step on it.`, 'warn'); // w2-umbral: a tile's own warning
        this.interrupt = 'trap';
        return false;
      }
      this.fx.push({ t: 'move', id: 0, from: [p.x, p.y], to: [x, y] });
      const fx0 = p.x, fy0 = p.y;
      p.x = x; p.y = y;
      this.nextCost = this.ask('stepCost', 100, p, x, y);
      if (t === T.RUBBLE || t === T.WATER) this.noise(x, y, NOISE[t === T.RUBBLE ? 'rubble' : 'water'], 'step');
      this.emit('moved', p, fx0, fy0);
      const trap = this.trapAt(x, y), depth = this.s.depth;
      if (trap) { this.springTrap(trap); if (this.s.depth !== depth || this.s.over) return true; }
      this.autoPickup();
      // (Not while > walks you there to go down: you are about to. P10)
      if (t === T.STAIRS && !this.autoDescend) this.msg('Stairs lead down from here. Press > to descend.', 'info');
      if (t === T.UPSTAIRS) this.msg(this.s.depth === 1 ? `Stairs lead up to ${TOWN_NAME}. Press < to climb.` : 'Stairs lead up from here. Press < to climb.', 'info');
      if (t === T.SHOP) this.openShop(x, y);
      if (t === T.ALTAR) this.offerAltar(x, y);
      return true;
    });
  }

  wait() { return this.act(() => true); }

  // take: g asked for it (pickup()): take what you dropped and spare gear too.
  autoPickup(take = false) {
    const p = this.player;
    for (const it of this.itemsAt(p.x, p.y)) {
      const d = this.idef(it);
      if (d.kind === 'gold') {
        // Gold a thief dropped was yours already: it is not new gold found.
        if (!it.recovered) this.s.stats.gold += it.qty;
        p.gold = (p.gold || 0) + it.qty;
        this.msg(`You pick up ${it.qty} gold.`, 'loot');
        this.fx.push({ t: 'pickup', x: p.x, y: p.y, colour: d.colour });
        this.s.items.splice(this.s.items.indexOf(it), 1);
        continue;
      }
      if (d.kind === 'quest') {
        this.s.items.splice(this.s.items.indexOf(it), 1);
        this.liftDawnstone();
        return;
      }
      // What you dropped stays dropped: only g (pickup()) takes it back, and then only
      // when nothing else lies with it. Playability P3: with the pack nearly full,
      // spare weapons and armour are left lying (g still takes them).
      if (this.s.ignore[it.id] === true) continue;
      if (!take && this.spareGear(it)) {
        if (this.s.ignore[it.id] !== 'gear') this.msg(`You leave ${this.aName(it)}: your pack is nearly full. Press g to take it.`, 'dim');
        this.s.ignore[it.id] = 'gear';
        continue;
      }
      if (!this.addToInventory(it)) {
        if (d.relic || d.id === 'p_heal') {
          // Stops auto only on the first sighting, the one that says why (later trips pass over it).
          if (this.s.ignore[it.id] !== 'full') { this.msg(`Pack full: drop something to take ${this.aName(it)}.`, 'warn'); this.interrupt = 'pack'; }
        } else if (!this.s.ignore[it.id]) this.msg(`You see ${this.aName(it)} here, but your pack is full.`, 'warn');
        this.s.ignore[it.id] = 'full'; // explore comes back for it once there is room
        continue;
      }
      this.s.items.splice(this.s.items.indexOf(it), 1);
      // Sharp Wits sometimes recognise a potion or scroll at a glance.
      const wasName = this.aName(it), A = attrEffects(this.player.attr);
      if ((d.kind === 'potion' || d.kind === 'scroll') && !this.isKnown(it) && A.identify > 0 && this.rng.chance(A.identify)) {
        this.identify(d.id);
        this.msg(`You pick up ${wasName}. You recognise it: ${this.aName(it)}.`, 'loot');
      } else this.msg(`You pick up ${this.aName(it)}.`, 'loot');
      this.fx.push({ t: 'pickup', x: p.x, y: p.y, colour: this.itemColour(it) });
      if (d.relic) this.foundRelic(it);
      this.emit('pickup', it);
    }
  }

  invMax() { return INV_MAX; } // for mixins that cannot import game.js (src/remnants.js)
  // A weapon or armour (not a relic) lying here while fewer than PACK_SPARE
  // slots are free: auto pickup leaves it and explore does not go for it (P3).
  spareGear(it) {
    const d = this.idef(it);
    return (d.kind === 'weapon' || d.kind === 'armour') && !d.relic && INV_MAX - this.player.inv.length < PACK_SPARE;
  }
  addToInventory(it) {
    const inv = this.player.inv, d = this.idef(it);
    const stacks = !!d.stack || ['potion', 'scroll', 'oil', 'ammo'].includes(d.kind);
    if (stacks) {
      const same = inv.find((x) => x.type === it.type);
      if (same) { same.qty += it.qty; return true; }
    }
    if (inv.length >= INV_MAX) return false;
    delete it.x; delete it.y;
    delete it.letter;
    inv.push(it);
    packLetters(inv); // it keeps this letter until it leaves the pack (P3)
    return true;
  }

  pickup() {
    const here = this.itemsAt(this.player.x, this.player.y);
    if (!here.length && this.interact()) return true;
    if (!here.length) {
      // (interact() has already spoken at an altar, warm or cold.)
      const t = tileAt(this.level, this.player.x, this.player.y);
      if (t !== T.ALTAR_USED && t !== T.ALTAR) this.msg('There is nothing here.', 'dim');
      return false;
    }
    // g takes what you did not drop here first: what you dropped (ignore true)
    // stays dropped while anything else lies with it, so dropping junk to make
    // room for the thing on this tile does not turn the junk into 'full'.
    const fresh = here.filter((it) => this.s.ignore[it.id] !== true);
    for (const it of fresh.length ? fresh : here) delete this.s.ignore[it.id];
    return this.act(() => { this.autoPickup(true); return true; });
  }

  useItem(id) {
    const it = this.player.inv.find((x) => x.id === id);
    if (!it) return false;
    const d = this.idef(it);
    if (slotsFor(d.kind).length) return this.toggleEquip(id);
    if ((d.kind === 'wand' || d.kind === 'staff') && !d.use) { this.msg(`Zap ${this.itemName(it, false)} at something (z).`, 'dim'); return false; }
    if (!d.use) { this.msg(`You can't use ${this.itemName(it, false)}.`, 'dim'); return false; }
    return this.act(() => {
      const wasKnown = this.isKnown(it);
      const r = d.use(this, it);
      if (r === false) return false;
      if (!wasKnown) { this.identify(d.id); this.msg(`It was a ${d.name}.`, 'info'); }
      if (d.kind === 'potion') this.s.stats.potions++;
      if (d.kind === 'scroll') this.s.stats.scrolls++;
      if (!d.keep) this.consume(it);
      return true;
    });
  }

  consume(it) {
    it.qty--;
    if (it.qty <= 0) {
      const inv = this.player.inv;
      inv.splice(inv.indexOf(it), 1);
      for (const k of Object.keys(this.player.equip)) if (this.player.equip[k] === it.id) this.player.equip[k] = null;
    }
  }

  // Wear, wield or fit `id`, or take it off if it is already worn. A ring goes
  // in `want` (one of its slots, 'ring1' or 'ring2') if given, else the first
  // empty ring slot, else in place of the first ring (the UI asks which first).
  toggleEquip(id, want = null) {
    const it = this.player.inv.find((x) => x.id === id);
    if (!it) return false;
    const slots = slotsFor(this.idef(it).kind).filter((k) => k in this.player.equip);
    if (!slots.length) { this.msg(`You can't wear or wield ${this.aName(it)}.`, 'dim'); return false; }
    const worn = slots.find((k) => this.player.equip[k] === id);
    // Cursed gear (src/curses.js) will not come off, nor give up its slot. A ring
    // with no hand chosen and both full goes in place of one that is not cursed.
    if (worn && it.cursed) return this.refuseStuck(it);
    const stuckIn = (k) => this.equipped(k)?.cursed;
    const slot = worn || (slots.includes(want) ? want : slots.find((k) => !this.player.equip[k]) || slots.find((k) => !stuckIn(k)) || slots[0]);
    if (!worn && stuckIn(slot)) return this.refuseStuck(this.equipped(slot));
    if (slots.length > 1) return this.act(() => {
      // Rings: two at once (src/data/lenses.js SLOT_KINDS).
      const eq = this.player.equip;
      if (worn) { eq[slot] = null; this.msg(`You take off ${this.yourItem(it)}.`); this.fx.push({ t: 'ring', x: this.player.x, y: this.player.y, on: false }); return true; }
      const old = this.equipped(slot);
      eq[slot] = id;
      this.fx.push({ t: 'ring', x: this.player.x, y: this.player.y, on: true });
      this.msg(old ? `You slip off ${this.yourItem(old)} and put on ${this.yourItem(it)}.` : `You put on ${this.yourItem(it)}.`, 'info');
      this.wornNow(it);
      this.lightDirty?.();
      return true;
    });
    return this.act(() => {
      if (slot === 'lens') {
        // A lens clicks over (or off) the lantern glass: heard, and the light changes at once.
        const on = this.player.equip.lens !== id;
        this.player.equip.lens = on ? id : null;
        this.msg(on ? LENS_TEXT.fit(this.itemName(it)) : LENS_TEXT.remove(this.itemName(it)), on ? 'info' : undefined);
        this.fx.push({ t: 'lens', x: this.player.x, y: this.player.y, on });
        this.lightDirty?.();
        return true;
      }
      if (this.player.equip[slot] === id) {
        this.player.equip[slot] = null;
        this.msg(`You ${slot === 'weapon' ? 'put away' : 'take off'} ${this.yourItem(it)}.`);
        if (slot === 'charm') this.fx.push({ t: 'charm', x: this.player.x, y: this.player.y, on: false });
      }
      else {
        this.player.equip[slot] = id;
        const d = this.idef(it);
        let hint = '';
        if (d.launcher) hint = this.ammoFor(it).length ? ' Press v to shoot.' : ` It shoots ${AMMO_NAMES[d.launcher] || 'ammunition'}, and you have none.`;
        this.msg(`You ${slot === 'weapon' ? 'wield' : 'put on'} ${this.yourItem(it)}.${hint}`, 'info');
        if (slot === 'charm') this.fx.push({ t: 'charm', x: this.player.x, y: this.player.y, on: true }); // a chain over your head (variety sweep item 5)
        this.wornNow(it);
        this.lightDirty?.(); // an affix may change your light
      }
      return true;
    });
  }

  drop(id) {
    const p = this.player, it = p.inv.find((x) => x.id === id);
    if (!it) return false;
    if (this.isStuck(it)) return this.refuseStuck(it);
    return this.act(() => {
      for (const k of Object.keys(p.equip)) if (p.equip[k] === id) p.equip[k] = null;
      p.inv.splice(p.inv.indexOf(it), 1);
      it.x = p.x; it.y = p.y;
      delete it.letter;
      this.s.items.push(it);
      this.s.ignore[it.id] = true;
      this.msg(`You drop ${this.aName(it)}.`);
      return true;
    });
  }

  // Where a thrown item would land, and what it would hit. `known` (the aim
  // preview) stops only at a monster you know is there (aimKnows): one unseen,
  // or a mimic in its disguise, is not shown by the line; the real throw still hits it.
  throwPath(tx, ty, known = false) {
    const p = this.player, pts = [];
    for (const [x, y] of line(p.x, p.y, tx, ty)) {
      if (dist(x, y, p.x, p.y) > this.throwRange() || !walkable(tileAt(this.level, x, y)) || tileAt(this.level, x, y) === T.DOOR || this.umbralBlocksShot?.(x, y)) break;
      pts.push([x, y]);
      const m = this.monsterAt(x, y);
      if (m && (!known || this.aimKnows(m))) break;
    }
    return pts;
  }

  // Townsfolk are not fair game. Returns true (with a message, and no turn spent)
  // if `m` is one of them and you can see it.
  spareFolk(m, lower) {
    if (!m || m.disguised || !this.harmless(m) || !this.canSee(m)) return false;
    if (m.peaceful) this.msg(REMNANT_TEXT.spare(lower, this.mdef(m).name), 'dim'); // the Remnants (src/remnants.js)
    else this.msg(`${lower} ${this.name(m, true)} has done nothing to deserve that.`, 'dim');
    return true;
  }

  throwItem(id, tx, ty) {
    const p = this.player, it = p.inv.find((x) => x.id === id);
    if (!it || (tx === p.x && ty === p.y)) return false;
    if (this.isStuck(it)) return this.refuseStuck(it);
    const path = this.throwPath(tx, ty);
    if (!path.length) { this.msg('There is no room to throw that way.', 'dim'); return false; }
    if (this.spareFolk(this.monsterAt(...path[path.length - 1]), 'You think better of it.')) return false;
    return this.act(() => {
      const d = this.idef(it);
      const [lx, ly] = path[path.length - 1];
      const target = this.monsterAt(lx, ly);
      this.fx.push({ t: 'proj', from: [p.x, p.y], to: [lx, ly], glyph: d.glyph, colour: this.itemColour(it), spin: true });
      const one = { ...it, qty: 1, id: it.qty > 1 ? this.s.nextId++ : it.id };
      if (this.isEquipped(it) && it.qty <= 1) for (const k of Object.keys(p.equip)) if (p.equip[k] === it.id) p.equip[k] = null;
      this.consume(it);
      if ((d.thrown && !d.lands) || d.kind === 'potion') this.noise(lx, ly, NOISE.shatter, 'shatter');
      if (d.thrown) {
        const wasKnown = this.isKnown(one);
        this.msg(d.lands || `The ${this.itemName(one, false)} shatters!`, 'info');
        d.thrown(this, lx, ly);
        if (!wasKnown && d.kind === 'potion') { this.identify(d.id); this.msg(`It was a ${d.name}.`, 'info'); }
        return true;
      }
      if (d.kind === 'potion') { this.msg(`The ${this.itemName(one, false)} shatters harmlessly.`, 'dim'); return true; }
      if (target) {
        const acc = this.stats().acc + 10;
        const chance = target.asleep ? 1 : Math.max(0.1, Math.min(0.95, 0.35 + (acc - this.combatOf(target).dodge) / 100));
        if (target.disguised) this.revealMimic(target); // unmasked first, so the line can name it (it lay still: a sure hit)
        if (this.rng.chance(chance)) {
          const dmg = d.kind === 'weapon' ? Math.max(1, this.rng.roll(d.dmg) + (one.ench || 0) + (d.id === 'dagger' ? 2 : 0) + attrEffects(p.attr).throwDmg) : this.rng.int(1, 2);
          this.msg(`The ${this.itemName(one, false)} hits ${this.seenName(target)}.`, 'hit');
          this.damage(target, dmg, 'thrown', p);
        } else this.msg(`The ${this.itemName(one, false)} misses ${this.seenName(target)}.`, 'dim');
      }
      one.x = lx; one.y = ly; one.seen = true; // you know where you threw it
      this.s.items.push(one);
      return true;
    });
  }

  // ---------- wands ----------
  // The line a zap would take towards (tx, ty), for a wand of shape `kind`:
  //   'bolt'  stops at the first creature;  'beam' passes through creatures;
  //   'ball'  stops at the target or the first creature, then bursts (radius);
  //   'dig'   bores through rock;  anything else (e.g. 'unknown') previews like a beam.
  // Bolts, beams and digs carry on past the target to their full range.
  // Returns { path, end, target, monsters, radius, shape }. Changes nothing.
  // `known` (the aim preview): only monsters you know are there (aimKnows)
  // stop it or count in target and monsters, as throwPath.
  zapPath(tx, ty, kind = 'bolt', range = WAND_RANGE, radius = 1, known = false) {
    const p = this.player, lv = this.level;
    const res = { path: [], end: null, target: null, monsters: [], radius: kind === 'ball' ? radius : 0, shape: kind };
    if (tx === p.x && ty === p.y) return res;
    const seg = line(p.x, p.y, tx, ty), ddx = tx - p.x, ddy = ty - p.y;
    // Repeat the exact segment so the line passes through the target and on beyond it.
    const pts = [];
    for (let k = 0; k <= range; k++) {
      for (const [x, y] of seg) pts.push([x + ddx * k, y + ddy * k]);
      const [lx, ly] = pts[pts.length - 1];
      if (kind === 'ball' || dist(lx, ly, p.x, p.y) > range) break;
    }
    for (const [x, y] of pts) {
      if (dist(x, y, p.x, p.y) > range) break;
      if (kind === 'dig') {
        // The ray stops short of the map's outer wall, so a level stays sealed.
        if (x <= 0 || y <= 0 || x >= lv.w - 1 || y >= lv.h - 1) break;
      } else if (!inside(lv, x, y) || !transparent(tileAt(lv, x, y))) break;
      res.path.push([x, y]);
      const m = this.monsterAt(x, y);
      if (m && (!known || this.aimKnows(m))) {
        res.monsters.push(m);
        res.target ||= m;
        if (kind === 'bolt' || kind === 'ball') break;
      }
    }
    res.end = res.path.length ? res.path[res.path.length - 1] : null;
    return res;
  }

  // The shape the player believes a wand has: its real one once identified.
  zapShape(it) {
    const d = this.idef(it);
    return this.isKnown(it) ? d.shape || 'bolt' : 'unknown';
  }

  // Zap wand `id` towards (tx, ty). Spends a turn and a charge. Zapping an
  // unknown wand identifies it if its effect was visible.
  zapWand(id, tx, ty) {
    const p = this.player, it = p.inv.find((x) => x.id === id);
    if (!it) return false;
    const d = this.idef(it);
    const staff = d.kind === 'staff'; // a staff zaps like a wand, and gathers its charges back (src/staves.js)
    if ((d.kind !== 'wand' && !staff) || !d.zap) { this.msg(`You can't zap ${this.aName(it)}.`, 'dim'); return false; }
    if (tx === p.x && ty === p.y) { this.msg(`Point the ${staff ? 'staff' : 'wand'} away from yourself.`, 'dim'); return false; }
    const known = this.isKnown(it);
    if (known && !(it.charges > 0)) { this.msg(staff ? this.staffEmptyText(it) : `Your ${this.itemName(it, false)} is out of charges.`, 'dim'); return false; }
    const z = this.zapPath(tx, ty, d.shape || 'bolt', d.range ?? WAND_RANGE, d.radius ?? 1);
    // An unknown wand is refused by the shape you believe it has (zapShape, as the aim preview): a wand of digging is not told by a free refusal.
    if (!(known ? z : this.zapPath(tx, ty, 'unknown', d.range ?? WAND_RANGE)).path.length) { this.msg('There is no room to zap that way.', 'dim'); return false; }
    if (z.monsters.some((m) => this.spareFolk(m, `You lower the ${staff ? 'staff' : 'wand'}.`))) return false;
    return this.act(() => {
      if (!(it.charges > 0)) { this.msg(`You wave the ${this.itemName(it, false)}. Nothing happens.`, 'dim'); return true; }
      // Keen Wits sometimes coax a zap out of a wand without spending the charge.
      const save = attrEffects(p.attr).wandSave;
      if (save > 0 && this.rng.chance(save)) { if (known) this.msg('You coax the zap out without spending a charge.', 'magic'); } else it.charges--;
      this.s.stats.zaps = (this.s.stats.zaps || 0) + 1;
      this.msg(`You zap ${known ? 'your ' + d.name : 'the ' + this.itemName(it, false)}.`, 'info');
      // An unknown wand looks like any other of its wood: a plain bolt in the wood's colour (as a thrown potion).
      this.zapFx(known ? d : { shape: 'bolt', bolt: '*', colour: this.itemColour(it) }, z);
      const shape = d.shape || 'bolt';
      const reflected = (shape === 'bolt' || shape === 'ball') && z.target && this.mdef(z.target).reflect;
      const fx0 = this.fx.length;
      const seen = reflected ? this.reflectZap(d, z) : d.zap(this, z) !== false;
      // Nothing seen, an unknown wand draws nothing of its own (bile, dread, a blink) where you cannot see:
      // its look and sound would name it. Blows, deaths and moves keep the engine's own sight rules.
      if (!known && !seen) this.fx.splice(fx0, Infinity, ...this.fx.slice(fx0).filter((e) => 'hidden' in e || DEATH_FX.has(e.t) || e.t === 'move'));
      if (!known) {
        if (seen) { this.identify(d.id); this.msg(`It is a ${d.name}! ${it.charges} charge${it.charges === 1 ? '' : 's'} left.`, 'info'); }
        else this.msg('Nothing obvious happens.', 'dim');
      } else if (it.charges === 0) this.msg(staff ? `Your ${d.name} is drained. It gathers a charge back every ${this.staffEvery(it)} turns.` : `Your ${d.name} is spent.`, 'warn');
      return true;
    });
  }

  zapFx(d, z) {
    const p = this.player, colour = d.colour || '#fff';
    const shape = d.shape || 'bolt';
    if (shape === 'bolt' || shape === 'ball') this.fx.push({ t: 'proj', from: [p.x, p.y], to: z.end, glyph: d.bolt || '*', colour, trail: true });
    else this.fx.push({ t: 'beam', from: [p.x, p.y], path: z.path, colour, jag: !!d.jag });
  }

  // A monster you've just zapped wakes up and comes for you.
  provoke(m) {
    if (m === this.player || m.hp <= 0) return;
    if (m.disguised) this.revealMimic(m);
    m.asleep = false; m.hunting = true; m.target = { x: this.player.x, y: this.player.y };
  }

  // Send a monster somewhere far from the player. It forgets where you are.
  teleportMonster(m) {
    const p = this.player;
    const free = (min) => (x, y) => this.walkableAt(x, y, m) && !this.monsterAt(x, y) && !(x === p.x && y === p.y) && dist(x, y, p.x, p.y) > min;
    const at = randomFloor(this.level, this.rng, free(14)) || randomFloor(this.level, this.rng, free(6));
    if (!at) return false;
    this.fx.push({ t: 'blink', id: m.id, from: [m.x, m.y], to: [at.x, at.y] });
    this.cancelTell?.(m); // a wind-up's cells were marked beside you: the blow goes with it
    m.x = at.x; m.y = at.y;
    m.asleep = false; m.hunting = false; m.target = null; m.lost = 0;
    return true;
  }

  // Turn rock (and pillars) along a path into rubble. Never touches the outer
  // wall. Every dug tile joins the path back to the player, so the level stays
  // fully connected. Returns how many tiles were dug.
  dig(path) {
    const lv = this.level, dug = [];
    for (const [x, y] of path) {
      if (x <= 0 || y <= 0 || x >= lv.w - 1 || y >= lv.h - 1) break;
      const i = idx(lv, x, y);
      if (lv.tiles[i] === T.WALL || lv.tiles[i] === T.PILLAR) { lv.tiles[i] = T.RUBBLE; dug.push([x, y]); }
      else if (!TILE[lv.tiles[i]]?.walk) break; // w2-waterglass: glass, shelves and casks stop the ray (no sealed pockets beyond)
    }
    if (dug.length) this.fx.push({ t: 'dust', cells: dug });
    // A lit lamp's ring now reaches past the stone that hid part of it (as burnRoot, src/roots.js).
    if (dug.length && lv.lamp?.lit) { this.markRing?.(lv.lamp); lv.version = (lv.version || 0) + 1; this.lightDirty?.(); }
    return dug.length;
  }

  // Light a path, and the tiles either side of it, for good. Umbral ground does
  // not hold it, as with lightArea below: a wand of light zapped past a night
  // cache's arch lit the arch for good and sealed the bot in (sim-799, after the
  // sweep's item 2). Ground you have not found only looks lit (layLight, src/umbral.js).
  lightPath(path) {
    const lv = this.level;
    for (const [x, y] of path) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(lv, x + dx, y + dy)) this.layLight(idx(lv, x + dx, y + dy));
    }
  }

  // Scroll of recharging: 2-4 more charges in every wand carried, and every staff
  // filled (src/staves.js). Returns how many wands and staves took the power.
  rechargeWands() {
    const ws = this.player.inv.filter((it) => this.idef(it).kind === 'wand');
    for (const w of ws) w.charges = Math.min(WAND_MAX_CHARGES, (w.charges || 0) + this.rng.int(2, 4));
    const n = ws.length + this.fillStaves();
    if (n) this.fx.push({ t: 'radiance', x: this.player.x, y: this.player.y, r: 1 });
    return n;
  }

  // Everything within r of (x, y) that the blast can reach: walls and closed
  // doors between the centre and a creature shield it.
  splash(x, y, r, fn, colour = '#9ad') {
    this.fx.push({ t: 'splash', x, y, r, colour });
    const reaches = (a) => dist(a.x, a.y, x, y) <= r && this.blastReaches(x, y, a.x, a.y);
    // Townsfolk step out of the way of a splash (they never fight, and a throw at a rat beside one shouldn't scald them).
    const hit = this.s.monsters.filter((m) => m.hp > 0 && !this.harmless(m) && reaches(m));
    if (reaches(this.player)) hit.push(this.player);
    for (const m of hit) fn(m);
  }
  blastReaches(x, y, tx, ty) {
    for (const [lx, ly] of line(x, y, tx, ty)) {
      if (lx === tx && ly === ty) return true;
      if (!transparent(tileAt(this.level, lx, ly))) return false;
    }
    return true;
  }

  descend() {
    const p = this.player;
    if (tileAt(this.level, p.x, p.y) !== T.STAIRS) { this.msg('There are no stairs here.', 'dim'); return false; }
    if (this.s.over || this.s.pendingPerks) return false;
    this.enterLevel(this.s.depth + 1, { arrive: 'down' });
    return true;
  }

  ascend() {
    const p = this.player;
    if (tileAt(this.level, p.x, p.y) !== T.UPSTAIRS) { this.msg('There are no stairs up here.', 'dim'); return false; }
    if (this.s.over || this.s.pendingPerks) return false;
    this.enterLevel(this.s.depth - 1, { arrive: 'up' });
    return true;
  }

  teleportPlayer() {
    const p = this.player;
    const at = randomFloor(this.level, this.rng, (x, y) => this.walkableAt(x, y) && !this.monsterAt(x, y) && dist(x, y, p.x, p.y) > 10);
    if (at) { this.fx.push({ t: 'blink', from: [p.x, p.y], to: [at.x, at.y] }); p.x = at.x; p.y = at.y; }
  }

  revealMap() {
    const lv = this.level;
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      const i = idx(lv, x, y);
      if (lv.tiles[i] !== T.WALL) { lv.seen[i] ||= MAPPED; continue; }
      for (const [dx, dy] of N8) if (inside(lv, x + dx, y + dy) && lv.tiles[idx(lv, x + dx, y + dy)] !== T.WALL) { lv.seen[i] ||= MAPPED; break; }
    }
  }

  // Lasting light (a scroll of radiance, a beaconstaff). Umbral ground does not
  // hold it (TILE.umbral): lit for good, a night cache's arch would seal you in
  // for ever (sim-296, the variety sweep, item 4). Ground you have not found only
  // looks lit, like the rock or chasm it seems to be (layLight, src/umbral.js).
  lightArea(cx, cy, r) {
    const lv = this.level;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (inside(lv, x, y) && edist(x, y, cx, cy) <= r) this.layLight(idx(lv, x, y));
    }
    this.fx.push({ t: 'radiance', x: cx, y: cy, r });
  }

  // ---------- traps ----------
  // The hidden or spotted trap at (x, y), or null. Traps live in level.traps as
  // { x, y, kind, found }; a spotted trap also shows as its trap tile.
  trapAt(x, y) { return (this.level.traps || []).find((t) => t.x === x && t.y === y) || null; }

  // Traps are spotted as soon as they are in the light: inside your lantern's
  // radius or on a lit tile. Shutter the lantern and you only see the next step.
  // Wits change that: above 10 you sense traps close by even in the dark; below
  // 10 you miss the ones lying in moss light beyond your own lantern's.
  spotTraps() {
    const lv = this.level, p = this.player, sense = attrEffects(p.attr).trapSense + (this.blessBonus?.('trapSense') || 0); // a Blessing of Clear Sight (src/faith.js)
    let own = null;
    for (const tr of lv.traps || []) {
      if (tr.found) continue;
      const i = idx(lv, tr.x, tr.y), e = edist(tr.x, tr.y, p.x, p.y);
      const sensed = sense > 0 && !!this.los[i] && e <= 1 + Math.trunc(sense / 2);
      if (!this.vis[i] && !sensed) continue;
      if (sense < 0 && !sensed && e > (own ??= this.stats().light) + 0.5) continue;
      tr.found = true;
      lv.tiles[i] = TRAP_TILE[tr.kind] ?? T.PLATE;
      this.msg(`You spot a ${TILE[lv.tiles[i]].name}.`, 'warn');
      this.fx.push({ t: 'spot', x: tr.x, y: tr.y });
    }
  }

  // Traps hurt, hinder or relocate you. None of them can kill you outright.
  springTrap(tr) {
    const lv = this.level, p = this.player, rng = this.rng, depth = this.s.depth;
    lv.traps.splice(lv.traps.indexOf(tr), 1);
    lv.tiles[idx(lv, tr.x, tr.y)] = T.FLOOR;
    this.interrupt = 'trap';
    this.fx.push({ t: 'trap', x: tr.x, y: tr.y, kind: tr.kind });
    const hurt = (n, why) => { n = Math.min(n, p.hp - 1); if (n > 0) this.damage(p, n, why, null); };
    if (tr.kind === 'dart') {
      this.msg('Click. Darts hiss out of the walls!', 'bad');
      hurt(rng.int(2, 4) + Math.floor(depth / 3), 'a dart trap');
    } else if (tr.kind === 'alarm') {
      this.msg('Bells clatter in the dark. Things nearby wake and come looking!', 'bad');
      for (const m of this.s.monsters) {
        if (m.hp <= 0 || m.disguised || dist(m.x, m.y, tr.x, tr.y) > 16) continue;
        m.asleep = false; m.hunting = true; m.lost = 0; m.target = { x: tr.x, y: tr.y };
      }
      this.noise(tr.x, tr.y, NOISE.tripwire, 'tripwire');
    } else if (tr.kind === 'gas') {
      this.msg('Sweet gas billows from the vent. The world tilts.', 'bad');
      this.splash(tr.x, tr.y, 1, (a) => this.addStatus(a, 'confused', a === p ? 6 : 8), '#b48cff');
    } else if (tr.kind === 'collapse') {
      if (depth >= MAX_DEPTH - 1) { this.msg('The cracked floor groans, but holds.', 'warn'); return; }
      this.msg('The floor gives way beneath you!', 'bad');
      hurt(rng.int(1, 4) + Math.floor(depth / 4), 'a fall');
      this.enterLevel(depth + 1, { fell: true });
    }
    this.emit('trap', tr);
  }

  // ---------- shrines and other choices ----------
  // Act on the tile you stand on (kneel at an altar). Uses no turn.
  // Returns true if there was something to do.
  interact() {
    const p = this.player, t = tileAt(this.level, p.x, p.y);
    if (this.ask('interact', false, p.x, p.y)) return true;
    if (t === T.ALTAR) return this.offerAltar(p.x, p.y);
    if (t === T.SHOP) return this.openShop(p.x, p.y);
    if (t === T.ALTAR_USED) { this.msg('The altar is cold. It has nothing more to give.', 'dim'); return false; }
    return false;
  }

  // Whether a shrine gift can apply now (its ok(game), which may throw).
  boonOk(b) { if (!b) return false; try { return !b.ok || !!b.ok(this); } catch { return false; } }

  // Sets s.pendingChoice: { kind: 'altar', x, y, title, text, options: [{ id, name, desc }] }.
  // The UI shows it; choose(i) takes an option, declineChoice() walks away.
  // The offer is rolled once per altar, so stepping off and on again changes nothing.
  offerAltar(x, y) {
    const lv = this.level;
    const room = (lv.specials || []).find((r) => r.altar && r.altar.x === x && r.altar.y === y) || null;
    // An altar outside a special room (the Glass Nave's chapel) keeps its roll
    // in lv.altarOffers, by tile.
    const key = idx(lv, x, y);
    let ids = room ? room.offer : lv.altarOffers?.[key];
    if (!ids) {
      const ok = this.reg.boons.filter((b) => this.boonOk(b));
      ids = this.rng.shuffle(ok.slice()).slice(0, 3).map((b) => b.id);
      if (room) room.offer = ids;
      else (lv.altarOffers ||= {})[key] = ids;
    }
    // The roll stays fixed, but a gift that can no longer take hold (the weapon
    // put away, the oil burnt low) is not listed until it can.
    const options = ids.map((id) => this.reg.boon[id]).filter((b) => this.boonOk(b)).map((b) => ({ id: b.id, name: b.name, desc: b.desc }));
    if (!options.length) { if (ids.length) this.msg('You kneel. The altar is warm, but none of its gifts can take hold of you now.', 'dim'); return false; }
    this.s.pendingChoice = {
      kind: 'altar', x, y, title: 'A shrine to the dawn',
      text: 'You kneel. The altar warms under your hands and offers you one gift. Choose, or walk away and come back later.',
      options,
    };
    this.msg('You kneel at the altar. It offers you a gift.', 'magic');
    this.interrupt = 'choice';
    return true;
  }

  // ---------- the Dawnstone (roadmap group 7) ----------
  // Lifting the stone no longer ends the run on the spot. It is in your hands
  // for good (s.dawn.carrying), light floods the level, and a choice of kind
  // 'dawnstone' lists the endings (src/data/endings.js, api.addEnding). The
  // world holds still while it is open: act() refuses every command and runs
  // no monster turns. declineChoice() takes END HERE, so the run always ends.
  liftDawnstone() {
    const s = this.s, p = this.player;
    s.dawn = { carrying: true, depth: s.depth, turn: s.turn };
    this.msg(`You lift the Dawnstone from ${this.placeName(s.depth)}. Warm light fills the Undercroft for the first time in an age.`, 'story');
    delete this.level.lookLit; // the dawn's light holds everywhere, unfound ground too
    this.dawn();
    const options = this.reg.endings.filter((e) => { try { return e.id === 'end' || !e.ok || e.ok(this); } catch { return false; } })
      .map((e) => ({ id: e.id, name: e.name, desc: e.desc }))
      .sort((a, b) => (b.id === 'end') - (a.id === 'end')); // END HERE first: the bot and Esc take it
    s.pendingChoice = { kind: 'dawnstone', x: p.x, y: p.y, title: STONE_TEXT.title, text: STONE_TEXT.text, leave: STONE_TEXT.leave, options };
    this.interrupt = 'choice';
    this.emit('liftDawnstone');
    return true;
  }
  // Take ending i of the stone's choice. Unknown ids (a mod removed since the
  // save) fall back to END HERE.
  chooseEnding(i) {
    const c = this.s.pendingChoice;
    if (!c || c.kind !== 'dawnstone' || this.s.over) return false;
    const id = c.options[i]?.id ?? 'end';
    const e = this.reg.endings.find((x) => x.id === id) || this.reg.endings.find((x) => x.id === 'end');
    this.s.pendingChoice = null;
    if (e?.take) { try { e.take(this, c); } catch (err) { console.error('Ending failed:', e.id, err); } }
    else this.winDescent('end');
    // A road that is not the road's object (a mod's `true`, or `{}` with no
    // `from`) becomes one, as takeDawnRoad builds it: the Dawn Road's code reads
    // its fields. Only the object: this depth is not woken and sends no hollows.
    const road = this.s.dawn?.road, s = this.s;
    if (road && typeof road?.from !== 'number') s.dawn.road = { from: s.depth, turn: s.turn, top: s.depth, depths: 0, refuge: {} };
    // An ending must finish the run or let it go on; never leave it lifted and stuck.
    if (!this.s.over && !this.s.dawn?.road) this.winDescent('end');
    return true;
  }
  // The descent is won (how: the ending's id). Score and records read s.won.
  winDescent(how = 'end') {
    const s = this.s, p = this.player;
    if (s.over) return false;
    s.won = true; s.over = true; s.ending = how;
    this.fx.push({ t: 'win', x: p.x, y: p.y });
    this.emit('win');
    return true;
  }

  // Take option i of the pending choice. Uses no turn. Returns true if taken.
  choose(i) {
    const c = this.s.pendingChoice, p = this.player;
    if (c?.kind === 'dawnstone') return this.chooseEnding(i);
    if (!c || this.s.over || !c.options[i]) return false;
    if (c.kind === 'gutter') return this.chooseGutter(i);
    if (c.kind === 'epitaph') { const ok = this.chooseEpitaph(i); this.afterMove(); return ok; } // Sister Ama's candle wall (src/candles.js)
    if (c.kind === 'rite') { const ok = this.chooseRite(i); this.afterMove(); return ok; }
    if (c.kind === 'blessing') { const ok = this.chooseBlessing(i); this.afterMove(); return ok; } // Sister Ama's blessings (src/faith.js)
    if (c.kind === 'stall') { const ok = this.chooseStall(i); this.afterMove(); return ok; } // a district stall's trade (src/stalls.js)
    if (c.kind === 'parley') { const ok = this.chooseParley(i); this.afterMove(); return ok; } // the Remnants (src/remnants.js)
    if (c.kind === 'reliquary') { const ok = this.chooseReliquary(i); this.afterMove(); return ok; } // a reliquary prayed open (src/faith.js)
    if (c.kind === 'altar') {
      if (p.x !== c.x || p.y !== c.y || tileAt(this.level, c.x, c.y) !== T.ALTAR) { this.s.pendingChoice = null; return false; }
      const boon = this.reg.boon[c.options[i].id];
      if (!boon) return false;
      this.s.pendingChoice = null;
      // Checked again: the offer may have been listed before the weapon was put
      // away or the oil burnt low. The altar is left unspent.
      if (!this.boonOk(boon)) { this.msg("The altar's warmth finds nothing to take hold of. It will wait.", 'dim'); return false; }
      this.msg(`You choose ${boon.name.toLowerCase()}.`, 'magic');
      boon.apply(this);
      this.level.tiles[idx(this.level, c.x, c.y)] = T.ALTAR_USED;
      this.fx.push({ t: 'boon', x: c.x, y: c.y });
      this.emit('boon', boon);
    }
    this.afterMove();
    return true;
  }

  declineChoice() {
    if (!this.s.pendingChoice) return false;
    if (this.s.pendingChoice.kind === 'dawnstone') {
      // The stone stays lifted: walking away takes END HERE.
      this.msg(this.s.pendingChoice.leave || STONE_TEXT.leave, 'story');
      return this.chooseEnding(this.s.pendingChoice.options.findIndex((o) => o.id === 'end'));
    }
    const leave = this.s.pendingChoice.leave;
    this.declineRite?.(); // the rite of the chosen flame gives the gold back (src/candles.js)
    this.s.pendingChoice = null;
    this.msg(leave || 'You rise. The altar will wait.', 'dim');
    return true;
  }

  // First sight of a special room: tell the player what they found.
  noticeRooms() {
    const lv = this.level, p = this.player;
    for (const r of lv.specials || []) {
      if (r.found) continue;
      const cx = r.x + (r.w >> 1), cy = r.y + (r.h >> 1);
      const inside = p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;
      if (!inside && !this.vis[idx(lv, cx, cy)]) continue;
      r.found = true;
      const def = this.reg.room[r.id];
      // `found` is a line, or a function of the room (and the game) giving one.
      const text = typeof def?.found === 'function' ? def.found(r, this) : def?.found;
      if (text) { this.msg(text, 'story'); this.interrupt = 'room'; }
    }
  }

  // ---------- automation: explore, travel, rest ----------
  // Shortest path over tiles the player has seen. Returns [[x,y], ...] excluding the start.
  // Monsters you know about block the path: ones in view, and sleeping ones you
  // have seen (they stay put, so the path doesn't flip-flop as they drop in and
  // out of view). Pass ignoreMonsters to plan straight through them.
  // Known traps and unused altars are walked around when possible.
  pathTo(isGoal, maxLen = 400, ignoreMonsters = false) {
    const lv = this.level;
    // Altars, known traps, burning ground (src/surfaces.js), thin ice over a
    // canal (src/ice.js) and a Wickworks vent about to blast (src/works.js), when
    // there is another way. Round ten: only a vent beside you, the one step it can
    // catch; one further off has blasted before you get there, and dodging it
    // turned explore back and forth on the vent's beat (seed dry-41, depth 9).
    const sf = lv.surf, ice = lv.ice, p = this.player;
    const avoid = (t, j) => t === T.ALTAR || !!trapKind(t) || (sf != null && sf[j] === FIRE_SURF) || (ice != null && this.thinIce(j))
      || (t === T.GRATE && dist(j % lv.w, (j / lv.w) | 0, p.x, p.y) <= 1 && this.ventDue?.(j % lv.w, (j / lv.w) | 0) === 1);
    const path = this.findPath(isGoal, ignoreMonsters, avoid);
    if (path || !lv.tiles.some(avoid)) return path;
    // Never through a chasm, though: one beside you counts as walkable (you may
    // jump), and a path must not use it as a stepping stone (group 5: catwalks).
    return this.findPath(isGoal, ignoreMonsters, T.CHASM != null ? (t) => t === T.CHASM : null);
  }

  findPath(isGoal, ignoreMonsters, avoid) {
    const lv = this.level, p = this.player;
    const blocked = new Set();
    // Townsfolk are not in the way: a step into one swaps places (move()).
    if (!ignoreMonsters) for (const m of this.s.monsters) if (this.knowsMonster(m) && !this.mdef(m).townsfolk) blocked.add(idx(lv, m.x, m.y));
    const w = lv.w, n = lv.w * lv.h, prev = new Int32Array(n).fill(-1), wk = new Uint8Array(n);
    const start = idx(lv, p.x, p.y);
    prev[start] = start;
    const q = [start];
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % lv.w, y = (i / lv.w) | 0;
      if (i !== start && isGoal(x, y, i)) {
        const path = [];
        for (let c = i; c !== start; c = prev[c]) path.push([c % lv.w, (c / lv.w) | 0]);
        return path.reverse();
      }
      if (h > n) break;
      for (let k = 0; k < 8; k++) {
        const nx = x + N8[k][0], ny = y + N8[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= lv.h) continue;
        const j = ny * w + nx;
        if (prev[j] >= 0 || !lv.seen[j]) continue;
        // perf: each wall is asked about once per search, not once per neighbour
        if (wk[j] === 0) wk[j] = this.walkableAt(nx, ny) ? 1 : 2;
        if (wk[j] === 2) continue;
        if (!ignoreMonsters && blocked.has(j)) continue;
        if (avoid && avoid(lv.tiles[j], j)) continue;
        prev[j] = i;
        q.push(j);
      }
    }
    return null;
  }

  // Does the player know a monster is standing here? (Seen now, or seen asleep and still asleep.)
  knowsMonster(m) {
    if (m.hp <= 0 || m.disguised) return false;
    return this.canSee(m) || (m.asleep && m.lastSeen != null && m.seenAt === idx(this.level, m.x, m.y));
  }
  // The aim's knowsMonster (throwPath, shotPath, zapPath, Flicker): seen now, or last
  // seen asleep on this tile, whether or not it has woken since (you did not see it wake).
  // A save from before seenAsleep goes by its sleep, as knowsMonster.
  aimKnows(m) {
    if (m.hp <= 0 || m.disguised) return false;
    return this.canSee(m) || ((m.seenAsleep ?? m.asleep) && m.lastSeen != null && m.seenAt === idx(this.level, m.x, m.y));
  }

  stepAlong(path) {
    if (!path || !path.length) return false;
    const [x, y] = path[0], p = this.player;
    return this.move(x - p.x, y - p.y);
  }

  // One step of auto-explore. Returns a reason string when it stops, or null if it moved.
  exploreStep() {
    if (this.s.over) return 'over';
    const danger = this.dangerReason(true);
    if (danger) return danger;
    const dry = this.dryRefusal?.(); // P5 (src/lantern.js)
    if (dry) return dry;
    if (this.braveLeft > 0) this.braveLeft--;
    const lv = this.level;
    const wanted = new Set();
    const room = this.player.inv.length < INV_MAX;
    // Only what you know lies there (seen, or shown by the magpie): a mapped level
    // hides its items until you walk it, as the map and the tooltip do. Spare gear
    // with the pack nearly full is left lying (P3), a disguise's look as the item.
    for (const it of this.s.items) if (it.seen && ((!this.s.ignore[it.id] && !this.spareGear(it)) || (room && this.s.ignore[it.id] === 'full'))) wanted.add(idx(lv, it.x, it.y));
    for (const q of this.guisesShown()) if (!q.it || !this.spareGear(q.it)) wanted.add(idx(lv, q.x, q.y)); // a mimic's disguise, as the item it passes for
    this._exploreWanted = wanted; // round ten: what explore may swim for (src/waterways.js pathToDryFirst)
    // perf: remembered per cell (0 unknown, 1 yes, 2 no), since a failed explore searches up to four times
    const w = lv.w, h = lv.h, seen = lv.seen, memo = new Uint8Array(w * h);
    // Mapped but never in view counts as unexplored. What stands right beside you
    // is known once you stand there, whatever your light, so explore never paces.
    for (const [dx, dy] of N8) { const x = this.player.x + dx, y = this.player.y + dy; if (inside(lv, x, y) && seen[idx(lv, x, y)] === MAPPED) seen[idx(lv, x, y)] = 1; }
    const frontier = (x, y, i) => {
      if (memo[i]) return memo[i] === 1;
      let yes = wanted.has(i);
      for (let k = 0; k < 8 && !yes; k++) {
        const nx = x + N8[k][0], ny = y + N8[k][1];
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && (!seen[ny * w + nx] || seen[ny * w + nx] === MAPPED)) yes = true;
      }
      memo[i] = yes ? 1 : 2;
      return yes;
    };
    let path;
    this.planAshore = true; // umbral ground judged as from the quay, even in the canal (src/umbral.js)
    try { path = this.pathTo(frontier); } finally { this.planAshore = false; }
    if (!path) {
      const why = this.blockedBy(frontier);
      if (why) {
        // Asleep across the only way on, and still far off (P2): walk on until
        // two tiles short of it, then say so, rather than refusing from afar.
        const b = this.blocker, p = this.player;
        if (b?.asleep && dist(b.x, b.y, p.x, p.y) > 3) {
          const near = this.pathTo(frontier, 400, true);
          if (near?.length && dist(near[0][0], near[0][1], b.x, b.y) >= 3 && !this.monsterAt(near[0][0], near[0][1]) && this.stepAlong(near)) return null;
        }
        return why;
      }
      if (this.s.depth === 0) return `Nothing to explore in ${TOWN_NAME}. Press > for the steps down.`;
      return lv.stairs && lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)] ? 'Explored. Press > to head for the stairs.' : 'Nothing left to explore here.';
    }
    // A safety net: explore that would go back and forth between two tiles
    // (A-B-A-B, then A again) stops, rather than spend turns and oil for ever.
    // The trail is the tiles explore stepped to; a turn spent on anything else starts it afresh.
    const p = this.player, at = `${this.s.depth}:${p.x},${p.y}`, was = this.exploreTrail;
    const trail = was?.turn === this.s.turn && was.at.at(-1) === at ? was.at.slice(-4) : [at];
    this.exploreTrail = { turn: this.s.turn, at: trail };
    if (trail.length === 4 && trail[0] === trail[2] && trail[1] === trail[3] && trail[2] !== trail[3] && `${this.s.depth}:${path[0][0]},${path[0][1]}` === trail[2]) return EXPLORE_UNSETTLED;
    if (!this.stepAlong(path)) { this.blockAt = path[0]; return 'blocked'; } // blockAt: for the UI's 'blocked' line
    trail.push(`${this.s.depth}:${p.x},${p.y}`);
    this.exploreTrail.turn = this.s.turn;
    return null;
  }

  // When pathTo fails only because a known monster is in the way, say which one.
  // The monster is left in this.blocker for the UI (e.g. to highlight it).
  blockedBy(isGoal) {
    this.blocker = null;
    const path = this.pathTo(isGoal, 400, true);
    if (!path) return null;
    for (const [x, y] of path) {
      const m = this.monsterAt(x, y);
      if (m && this.knowsMonster(m) && !this.harmless(m)) { // townsfolk and the Remnants at peace keep out of the way: never named
        this.blocker = m;
        return this.lastBlock = m.asleep
          ? `${this.name(m, true)} is asleep across your path. Hit it while it sleeps (a sleeping monster takes double damage) or find another way round.`
          : `${this.name(m, true)} is in your way. Deal with it, or wait for it to move.`;
      }
    }
    return null;
  }

  travelStep(tx, ty) {
    if (this.s.over) return 'over';
    const p = this.player;
    if (p.x === tx && p.y === ty) return 'arrived';
    // A lamp, a kiln, a wall: something you cannot stand on is reached when you
    // stand beside it (P8).
    const solid = inside(this.level, tx, ty) && !this.walkableAt(tx, ty);
    if (solid && dist(p.x, p.y, tx, ty) === 1) return 'arrived';
    const goal = solid ? (x, y) => dist(x, y, tx, ty) === 1 : (x, y) => x === tx && y === ty;
    const path = this.pathTo(goal);
    if (!path) return this.blockedBy(goal) || 'You don’t know a way there.';
    if (this.stepAlong(path)) return null;
    this.blockAt = path[0]; // for the UI's 'blocked' line
    return 'blocked';
  }

  restStep() {
    const p = this.player;
    const danger = this.dangerReason();
    if (danger) return danger;
    if (this.inInk?.() && (p.hp < p.maxHp || p.status.poison)) return INK_WORDS.noRest; // the Inkdark (src/inkdark.js)
    if (p.hp >= p.maxHp && !p.status.poison && !p.status.burning) return 'rested';
    if (this.s.hurtTurn >= this.s.turn - 1) return 'Something is attacking you!';
    this.syncDial();
    if (p.dial > 0 && !p.restDim && this.carried()) { p.restDial = p.dial; this.setDial(0, true); p.restDim = true; }
    this.wait();
    if (this.s.hurtTurn >= this.s.turn - 1) return 'Something is attacking you!';
    return null;
  }
  endRest() {
    const p = this.player;
    if (p.restDim) { p.restDim = false; this.syncDial(); if (p.oil > 0) this.setDial(p.restDial || p.dialLit || 2, true); this.afterMove(); }
  }

  // ---------- descriptions for the UI ----------
  describeMonster(m) {
    const d = this.mdef(m);
    const [lo, hi] = diceRange(d.atk);
    const traits = [];
    if (d.speed >= 130) traits.push('fast'); else if (d.speed <= 70) traits.push('slow');
    if (d.ranged) traits.push(`ranged ${diceRange(d.ranged.dmg).join('-')}`);
    if (d.pack) traits.push('hunts in packs');
    if (d.erratic) traits.push('erratic');
    if (d.drainOil) traits.push('drains oil');
    if (d.onHit?.status === 'poison') traits.push('poisonous');
    if (d.splits) traits.push('splits');
    if (d.shadow) traits.push('hides in shadow');
    if (d.summon) traits.push('summons');
    if (d.ranged?.status) traits.push(`${d.ranged.status === 'slow' ? 'slowing' : d.ranged.status} hexes`);
    if (d.regen) traits.push('regenerates');
    if (d.armour >= 4) traits.push('heavily armoured');
    if (d.reflect) traits.push('reflects bolts');
    if (d.traits) traits.push(...d.traits);
    if (d.unique) traits.unshift('unique');
    if (d.townsfolk) traits.unshift('harmless');
    if (m.peaceful) traits.unshift('peaceful');
    let state = d.townsfolk ? 'going about their day' : m.peaceful ? 'at peace, talks at Wick or darker' : m.asleep ? 'asleep' : m.status.rallied ? 'rallied' : m.status.afraid || (d.flee && m.hp < m.maxHp * d.flee) ? 'fleeing' : m.status.confused ? 'confused' : m.hunting ? 'hunting you' : m.investigate ? 'looking about' : 'wandering';
    if (m.status.slow) state += ', slowed';
    if (m.status.dazzled) state += ', dazzled'; // src/lanternarts.js
    if (m.status.hooded) state += ', hooded'; // src/staves.js: cannot pick you out from further than a step
    if (m.status.marked) state += ', marked';
    if (m.status.haste) state += ', hasted'; // a wand of quickening (src/data/brews.js)
    if (m.status.mending) state += ', mending'; // mossmilk
    if (m.status.poison) state += ', poisoned';
    const info = { name: d.name, glyph: d.glyph, colour: d.colour, hp: m.hp, maxHp: m.maxHp, dmg: `${lo}-${hi}`, armour: d.armour, traits, state, desc: d.desc, hit: Math.round(this.hitChance(this.player, m) * 100), boss: !!d.boss, unique: !!d.unique, sections: [], ...this.photicInfo?.(m) };
    // A unique that killed one of your line carries their lantern (src/flame.js).
    if (m.grudge) {
      // Name the heirloom only if it will really drop (flameKill skips an item type
      // no longer registered, say from a mod since removed).
      const gr = m.grudge, hi = gr.heirloom, heir = hi?.label && hi.item && this.reg.item[hi.item.type] ? hi.label : null;
      addSection(info, { id: 'lantern', order: 10, title: 'Carries a lantern',
        text: `${gr.name}'s, taken when they fell. Its light goes where this one goes, and it is tougher for it. Kill it to bring the lantern home${heir ? `, and ${gr.name}'s ${heir} with it` : ''}.` });
    }
    // A unique that has taken lanterns over many nights has a title (src/carried.js).
    this.carriedSection?.(m, info, addSection);
    // Monster pages: what fighting, killing and dying to this kind has taught you (src/monsterpages.js).
    this.pageSections(m, info, addSection);
    return info;
  }

  summary() {
    const s = this.s, p = this.player;
    const kills = Object.values(s.stats.kills).reduce((a, b) => a + b, 0);
    // A descent at the Warden's tier k scores TIER.scoreStep * k more (src/tiers.js).
    const score = tierScore(s.stats.gold + s.stats.deepest * 100 + p.xp * 2 + (s.won ? 3000 : 0), s.tier);
    const L = this.legend();
    // monsters: this run's monster pages (src/monsterpages.js), folded into the Chronicle and not kept in its records.
    return { monsters: this.runPages(), uniques: Object.keys(L.slain), relics: Object.keys(L.relics), seed: s.seed, kit: s.kit || 'wanderer', calling: s.kit || 'wanderer', ancestry: s.ancestry || null, name: p.name || '', potions: s.stats.potions, scrolls: s.stats.scrolls, won: s.won, depth: s.depth, deepest: s.stats.deepest, deepestName: this.depthName(s.stats.deepest), place: this.placeName(s.depth), level: p.level, turn: s.turn, kills, gold: s.stats.gold, deathBy: s.deathBy, score, date: Date.now(), ...(s.tier ? { tier: s.tier } : {}), ...(s.loadout ? { loadout: s.loadout } : {}), ...(this.faithTally ? { tally: this.faithTally() } : {}), ...this.modsField() };
  }
  // The run record's `mods` (roadmap 13b): the mods from a file it was played
  // with, only when there were any. A record without it is unmodded; the
  // built-in list in mods/index.js does not count.
  modsField() {
    const fm = this.fileModsPlayed();
    return fm.length ? { mods: fm } : {};
  }
}

// Build the lookup tables the game uses from base data plus mods.
export function buildRegistry(base, mods = []) {
  const reg = {
    monsters: base.monsters.map((d) => ({ ...d })),
    items: base.items.map((d) => ({ ...d })),
    perks: base.perks.map((d) => ({ ...d })),
    callings: (base.callings || base.kits || []).map((d) => ({ ...d })),
    ancestries: (base.ancestries || ANCESTRIES).map((d) => ({ ...d })),
    rooms: (base.rooms || ROOMS).map((d) => ({ ...d })),
    themes: (base.themes || THEMES).map((d) => ({ ...d })),
    boons: (base.boons || BOONS).map((d) => ({ ...d })),
    endings: (base.endings || ENDINGS).map((d) => ({ ...d })), // what lifting the Dawnstone offers (src/data/endings.js)
    shops: (base.shops || SHOPS).map((d) => ({ ...d })),
    affixes: (base.affixes || AFFIXES).map((d) => ({ ...d })), // words on single pieces of gear (src/data/affixes.js)
    spells: (base.spells || []).map((d) => ({ ...d })), // spells and prayers (src/magic.js); the magic pack adds the Wickwright's
    blessings: (base.blessings || []).map((d) => ({ ...d })), // Sister Ama's blessings (src/faith.js); the faith pack adds them
    wardenDeeds: {}, // the Warden's deeds (src/deeds.js); the lamps pack adds the built-in ones
    hooks: {},
    filters: {},
    generators: {},
    modNames: [],
    // Mods loaded from a file on the live site (src/filemods.js, tagged fileMod):
    // the names of those whose setup ran, and { name, file, error } for those whose setup threw.
    fileMods: [],
    fileModFiles: [], // the stored file name of each, in the same order
    fileModsFailed: [],
    builtInModNames: [], // the names of the mods from mods/index.js whose setup ran (the Mods sheet's "Built in")
  };
  const upsert = (list, def) => {
    const i = list.findIndex((x) => x.id === def.id);
    if (i >= 0) list[i] = { ...list[i], ...def }; else list.push(def);
  };
  const api = {
    addMonster: (def) => upsert(reg.monsters, def),
    addItem: (def) => upsert(reg.items, def),
    addPerk: (def) => upsert(reg.perks, def),
    addCalling: (def) => upsert(reg.callings, def),
    addKit: (def) => upsert(reg.callings, def), // the old name for addCalling
    // Calling mastery: an alternate kit { id, name, desc, at, setup(game, give, calling) } for a calling (src/mastery.js, MODDING.md).
    addLoadout: (callingId, def) => {
      const c = reg.callings.find((x) => x.id === callingId);
      if (!c || !def?.id) return;
      const list = Array.isArray(c.loadouts) ? [...c.loadouts] : []; // a copy: the base data is shared between registries
      const i = list.findIndex((x) => x.id === def.id);
      if (i >= 0) list[i] = def; else list.push(def);
      c.loadouts = list;
    },
    addAncestry: (def) => upsert(reg.ancestries, def),
    addRoom: (def) => upsert(reg.rooms, def),
    addTheme: (def) => upsert(reg.themes, def),
    addBoon: (def) => upsert(reg.boons, def),
    // An ending the Dawnstone offers { id, name, desc, ok?(game), take(game) } (src/data/endings.js).
    addEnding: (def) => upsert(reg.endings, def),
    // An affix { id, name, kinds, tone, freq, value, ...worn fields } (src/data/affixes.js).
    addAffix: (def) => upsert(reg.affixes, def),
    // A spell or prayer { id, name, level, school, pays, cost, aim, check?, cast } (src/magic.js, MODDING.md).
    addSpell: (def) => upsert(reg.spells, def),
    // A blessing Sister Ama sells { id, name, short, gold, desc, ...bonus fields } (src/faith.js, MODDING.md).
    addBlessing: (def) => upsert(reg.blessings, def),
    addShop: (def) => upsert(reg.shops, { sells: () => false, services: [], ...def }),
    addStock: (shopId, itemId, qty = 1) => { const s = reg.shops.find((x) => x.id === shopId); if (s) s.always = [...(s.always || []), { id: itemId, qty }]; },
    editMonster: (id, changes) => upsert(reg.monsters, { id, ...changes }),
    editItem: (id, changes) => upsert(reg.items, { id, ...changes }),
    removeMonster: (id) => { reg.monsters = reg.monsters.filter((x) => x.id !== id); },
    on: (event, fn) => { (reg.hooks[event] ||= []).push(fn); },
    filter: (name, fn) => { (reg.filters[name] ||= []).push(fn); },
    addGenerator: (id, fn) => { reg.generators[id] = fn; },
    addLandmark: (def) => upsert(reg.landmarks ||= [], def), // w3-landmarks: a hand-drawn set piece (src/data/landmarks.js)
    // A Lore of Ruin entry { id, name, text, hint } (src/lore.js), for any pack or mod.
    // Registering an id the base list has (one "still to come") makes it live: see addLoreFilter.
    addLore: (entry) => { (reg.filters.lore ||= []).push(addLoreFilter(entry)); },
    // The Warden remembers more: a deed { line, who, when(chron, game), apply? } (src/deeds.js, MODDING.md).
    addWardenDeed: (id, def) => addWardenDeed(id, def, (reg.wardenDeeds ||= {})),
    T, TILE,
  };
  for (const pack of PACKS) {
    try { pack.setup(api); } catch (e) { console.error('Pack failed:', pack.name, e); }
  }
  const broke = [];
  for (const mod of mods) {
    try {
      mod.setup(api); reg.modNames.push(mod.name);
      if (mod.fileMod) { reg.fileMods.push(mod.name); reg.fileModFiles.push(mod.file || mod.name); } else reg.builtInModNames.push(mod.name);
    } catch (e) {
      console.error('Mod failed:', mod.name, e);
      broke.push(mod);
      if (mod.fileMod) reg.fileModsFailed.push({ name: mod.file || mod.name, error: String(e?.message || e).split('\n')[0] });
    }
  }
  // A mod's setup may add content before it throws. Build again without those
  // mods, so a mod the game skips (one the title screen does not list, or
  // calls switched off) is really gone, and nothing from a file is live in a
  // run that is not marked modded.
  if (broke.length) {
    const again = buildRegistry(base, mods.filter((m) => !broke.includes(m)));
    again.fileModsFailed = [...reg.fileModsFailed, ...again.fileModsFailed];
    return again;
  }
  for (const d of reg.monsters) if (d.unique) d.freq = 0; // uniques only arrive through spawnUniques
  reg.monster = Object.fromEntries(reg.monsters.map((d) => [d.id, d]));
  reg.item = Object.fromEntries(reg.items.map((d) => [d.id, d]));
  reg.room = Object.fromEntries(reg.rooms.map((d) => [d.id, d]));
  reg.theme = Object.fromEntries(reg.themes.map((d) => [d.id, d]));
  reg.boon = Object.fromEntries(reg.boons.map((d) => [d.id, d]));
  reg.kits = reg.callings; // the old name
  reg.calling = Object.fromEntries(reg.callings.map((d) => [d.id, d]));
  reg.ancestry = Object.fromEntries(reg.ancestries.map((d) => [d.id, d]));
  reg.shop = Object.fromEntries(reg.shops.map((d) => [d.id, d]));
  reg.affix = Object.fromEntries(reg.affixes.map((d) => [d.id, d]));
  reg.spell = Object.fromEntries(reg.spells.map((d) => [d.id, d]));
  reg.blessing = Object.fromEntries(reg.blessings.map((d) => [d.id, d]));
  noteLoadouts(reg); // the Night card names a mod's kit too (src/mastery.js)
  return reg;
}

// The lantern dial, light, noise and the shared helpers (src/lantern.js).
Object.assign(Game.prototype, lanternMethods);
// Uniques, relics and boss phases (src/legends.js).
Object.assign(Game.prototype, legendMethods);
// The town, shops, recall and kept levels (src/town.js).
Object.assign(Game.prototype, townMethods);
// Affixes, untried gear and light curses (src/curses.js).
Object.assign(Game.prototype, curseMethods);
// Staves (the variety sweep, item 3): wands that never run out.
Object.assign(Game.prototype, staffMethods);
// Arms with a gift (the variety sweep, item 4): burn, chill, dazzle, thorns, resist (src/arms.js).
Object.assign(Game.prototype, armsMethods);
// Monster abilities (src/bestiary.js), shooting (src/archery.js) and the bounty board (src/bounties.js).
Object.assign(Game.prototype, bestiaryMethods, archeryMethods, bountyMethods);
// Districts: which quarter of the city each depth is, street names, arrival cards (src/districts.js).
Object.assign(Game.prototype, districtMethods);
// The Line of the Flame and gutterlights (src/flame.js).
Object.assign(Game.prototype, flameMethods);
// Monster pages: seen, fought, slain and killed-by counts, and the tooltip sections they open (src/monsterpages.js).
Object.assign(Game.prototype, monsterPageMethods);
// Echoes of the last night and the Codex (src/echoes.js).
Object.assign(Game.prototype, echoesMethods);
// District secrets: a guarded vault for a district whose Lore you know (src/secrets.js).
Object.assign(Game.prototype, secretsMethods);
Object.assign(Game.prototype, remnantsMethods);
// Describe surroundings, the D key (group 11h): a summary for screen readers (src/describe.js).
Object.assign(Game.prototype, describeMethods);
// Sister Ama's candle wall: epitaphs and the rite of the chosen flame (src/candles.js).
Object.assign(Game.prototype, candleMethods);
// Carried lanterns: the lifetime tally, titles and the standing grudge contract (src/carried.js).
Object.assign(Game.prototype, carriedMethods);
// The Wick Ledger remembers you (long game III): standing and the contracts it opens (src/ledger.js).
import { ledgerMethods } from './ledger.js';
Object.assign(Game.prototype, ledgerMethods);
// The Warden's long memory (long game III): opt-in tiers after a win.
import { tierMethods, tierScore } from './tiers.js';
import { clampTier } from './data/warden-tiers.js';
Object.assign(Game.prototype, tierMethods);
// Calling mastery (long game III): alternate kits, and the Chronicle's count of each calling.
import { masteryMethods, findLoadout, noteLoadouts } from './mastery.js';
Object.assign(Game.prototype, masteryMethods);
// Long game III: Emberwell brightens with the Relit City register, district stalls (src/stalls.js).
import { stallMethods } from './stalls.js';
Object.assign(Game.prototype, stallMethods);
// Umbral ground, chasms and falls (src/umbral.js); the knock (src/echo.js).
import { umbralMethods } from './umbral.js';
import { echoMethods } from './echo.js';
Object.assign(Game.prototype, umbralMethods, echoMethods);
// Photic temperaments, habits and grudges (src/photic.js).
Object.assign(Game.prototype, photicMethods);
// Tells, stagger and callouts (src/tells.js); the Lore of Ruin (src/lore.js).
Object.assign(Game.prototype, tellMethods);
Object.assign(Game.prototype, loreMethods);
// Swimming the canals of Bellwater (src/waterways.js): the dial stays shut in the water, auto-explore keeps dry.
Object.assign(Game.prototype, waterwaysMethods); guardWater(Game.prototype);
// City lamps, the lamp line and the Warden who remembers (src/lamps.js).
import { lampMethods, guardLamps } from './lamps.js';
Object.assign(Game.prototype, lampMethods); guardLamps(Game.prototype);
// Kept lamps (long game III): relit lamps the lamplighters keep burning for a night or two (src/kept.js).
import { keptMethods } from './kept.js';
Object.assign(Game.prototype, keptMethods);
// The Warden remembers more (long game III): deeds from the long game (src/deeds.js).
import { deedMethods } from './deeds.js';
Object.assign(Game.prototype, deedMethods);
// Landmarks and their props: barrels, braziers, levers, chandeliers (src/landmarks.js).
import { landmarkMethods, installLandmarks } from './landmarks.js';
Object.assign(Game.prototype, landmarkMethods); installLandmarks(Game.prototype);
// Oil, fire and smoke on the floor (src/surfaces.js).
import { surfaceMethods, installSurfaces } from './surfaces.js';
Object.assign(Game.prototype, surfaceMethods); installSurfaces(Game.prototype);
// Weapon arts: the shove and the hook (src/arts.js).
import { artMethods } from './arts.js';
Object.assign(Game.prototype, artMethods);
// Ice: water frozen by a drake's breath, and its thaw (src/ice.js).
import { iceMethods, installIce } from './ice.js';
Object.assign(Game.prototype, iceMethods); installIce(Game.prototype);
// The Wickworks: bellows vents on a beat and lamp kilns (src/works.js).
import { worksMethods, installWorks } from './works.js';
Object.assign(Game.prototype, worksMethods); installWorks(Game.prototype);
// Rootward: root walls that burn, hanging roots, sealed hollows, regrowth (src/roots.js).
import { rootMethods, installRoots } from './roots.js';
Object.assign(Game.prototype, rootMethods); installRoots(Game.prototype);
// Lantern arts: Flash and Lance (src/lanternarts.js).
import { lanternArtMethods } from './lanternarts.js';
Object.assign(Game.prototype, lanternArtMethods);
// The Inkdark (roadmap group 6): night wells, spreading ink, inklings.
import { inkMethods, installInk } from './inkdark.js';
Object.assign(Game.prototype, inkMethods); installInk(Game.prototype);
// Rings, charms and lenses with a stranger gift (the variety sweep, item 5).
import { charmMethods } from './charms.js';
Object.assign(Game.prototype, charmMethods);
// Brews, scrolls and wands (the variety sweep, item 6): their effects (src/brews.js).
import { brewMethods } from './brews.js';
Object.assign(Game.prototype, brewMethods);
// Walk their road (roadmap group 8): a descent on a fallen delver's seed, with a mark where they fell.
import { walkMethods, installWalk } from './walkroad.js';
import { WALK_LEVELS } from './data/walkroad.js';
Object.assign(Game.prototype, walkMethods); installWalk(Game.prototype);
// Magic and the Chapel: spells paid in oil (src/magic.js).
import { magicMethods } from './magic.js';
Object.assign(Game.prototype, magicMethods);
// Magic and the Chapel: prayers, devotion, wayside candles (src/faith.js).
import { faithMethods, installFaith } from './faith.js';
Object.assign(Game.prototype, faithMethods); installFaith(Game.prototype);
// The Dawn Road home (roadmap group 7): the stone carried back up to Emberwell.
// Installed last: it wraps enterLevel, die and the lantern after everything else.
import { dawnRoadMethods, installDawnRoad } from './dawnroad.js';
Object.assign(Game.prototype, dawnRoadMethods); installDawnRoad(Game.prototype);
// The Keeper ending (roadmap group 9): every Codex page known, the stone set back.
// After the Dawn Road, so its summary() wraps last.
import { keeperMethods, installKeeper } from './keeper.js';
Object.assign(Game.prototype, keeperMethods); installKeeper(Game.prototype);

// The sweep, batch "Revisit": kept levels refill, the XP taper, the line between lit lamps (wraps last).
import { revisitMethods, installRevisit } from './revisit.js';
Object.assign(Game.prototype, revisitMethods); installRevisit(Game.prototype);
// The sweep, batch "Balance" (B4): the stairs cost a turn, and what is beside you and hunting you follows.
import { stairsMethods, installStairs } from './stairs.js';
Object.assign(Game.prototype, stairsMethods); installStairs(Game.prototype);
