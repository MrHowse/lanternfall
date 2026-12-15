// The balance numbers, all in one place to read. Nothing is defined here: each
// number still lives in the module that uses it, and this file only gathers
// them up (re-exports them) with a line on what each one does. To change one for
// good, edit it where it lives (the comment says where).
//
// Two kinds:
//   TUNING      objects and arrays. Code reads them every time, so changing a
//               field (DIAL[2].burn = 1.2) changes the game at once. The sim can
//               do this for an experiment: node tools/sim.mjs 200 --tune DIAL.2.burn=1.2
//   FIXED       plain numbers (export const X = 5). An ES module cannot change
//               another module's plain constant, so these are listed for
//               reading only: not tunable from the sim. Edit the source file.
//   FILTER_TUNES  a few plain numbers that a filter can stand in for (see
//               applyTune): --tune wanderEvery=300 works through the 'wanderEvery' filter,
//               and wardenBaseHp, wardenPerLamp and wardenMinHp through 'wardenHp'.
//
// Flash and Lance (group 6) are in: FLASH and LANCE; the Inkdark (group 6): INK.
// The Dawn Road (group 7): DAWN and HOLLOW. The Keeper ending (group 9): KEEPER.
// The Warden's long memory (group 10): TIER; the Warden remembers more: WARDEN_DEEDS.
// Surfaces (group 4) are in: FIRE, SURFACES, SPILL, FLASK, TINDER and CONDUCT
// (and GREASE, group 5);
// the weapon arts add SHOVE and HOOK; ice adds ICE; the Wickworks adds WORKS;
// Rootward adds ROOTS.
import * as lantern from '../lantern.js';
import * as works from './works.js';
import * as roots from './roots.js';
import * as game from '../game.js';
import * as tells from './tells.js';
import * as photic from './photic.js';
import * as umbral from './umbral.js';
import * as memories from './memories.js';
import * as flame from '../flame.js';
import * as shops from './shops.js';
import * as items from './items.js';
import * as bounties from '../bounties.js';
import * as lamps from './lamps.js';
import * as surfaces from './surfaces.js';
import * as arts from './arts.js';
import * as ice from './ice.js';
import * as lanternarts from './lanternarts.js';
import * as magic from './magic.js';
import * as faith from './faith.js';
import * as inkdark from './inkdark.js';
import * as dawnroad from './dawnroad.js';
import * as affixes from './affixes.js';
import * as staves from './staves.js';
import * as armsData from './arms.js';
import * as charmsData from './charms.js';
import * as brews from './brews.js';
import * as secrets from './secrets.js';
import * as keeper from './keeper.js';
import * as remnants from './remnants.js';
import * as wardenTiers from './warden-tiers.js';
import * as wardenMemory from './warden-memory.js';
import * as revisit from './revisit.js';
import * as stairs from './stairs.js';
import { WATER } from '../waterways.js';
import { CELLARS } from '../gen/cellarways.js';
import { BELLWATER } from '../gen/bellwater.js';
import { NAVE } from '../gen/nave.js';

export const TUNING = {
  // src/lantern.js: the four dial settings, Shuttered to Blaze: light radius,
  // oil a turn, how far monsters notice you, how strongly the light draws wanderers.
  DIAL: lantern.DIAL,
  // src/lantern.js: how easily sleepers wake at each dial setting (a multiplier).
  WAKE_MULT: lantern.WAKE_MULT,
  // src/lantern.js: how far each kind of noise carries, in tiles.
  NOISE: lantern.NOISE,
  // src/data/tells.js: every telegraphed blow: chance a turn, wind-up, shape, range, damage dice.
  TELLS: tells.TELLS,
  // src/data/tells.js: which monsters wind up which blows.
  MONSTER_TELLS: tells.MONSTER_TELLS,
  // src/waterways.js: swimming: step cost, oil flasks lost, lurkers, the Nave's hush.
  WATER,
  // src/gen/cellarways.js: the Cellarways map: cellar grid, vault, casks.
  CELLARS,
  // src/gen/bellwater.js: Bellwater's canals, bridges and islands.
  BELLWATER,
  // src/gen/nave.js: the Glass Nave: pillars, glass, chapels, dawn shafts.
  NAVE,
  // src/data/umbral.js: the knock's echo sizes (cells, word, loudness).
  ECHO_SIZES: umbral.ECHO_SIZES,
  // src/data/umbral.js: umbral room plans (bridges, caches, shadow stairs).
  UMBRAL_ROOMS: umbral.UMBRAL_ROOMS,
  // src/data/surfaces.js: burning ground. cap (most burning cells a level), onOil
  // (turns burning oil lasts), burning (turns whatever stands in fire burns), smoke
  // (chance fire leaves smoke), light. Try: --tune FIRE.cap=20
  FIRE: surfaces.FIRE,
  // src/data/surfaces.js: oil, fire and smoke: how long each lasts (turns).
  SURFACES: surfaces.SURFACES,
  // src/data/surfaces.js: the player's side. SPILL (oil, tiles), FLASK (r, turns the
  // thrown flask's 3x3 burns), TINDER (bare: turns a tinderstick burns bare floor),
  // CONDUCT (reach in steps through water, frac of the blow). Try: --tune CONDUCT.frac=1
  SPILL: surfaces.SPILL,
  FLASK: surfaces.FLASK,
  TINDER: surfaces.TINDER,
  CONDUCT: surfaces.CONDUCT,
  // src/data/surfaces.js: the Chandlers' Ward's tallow grease (group 5): patches,
  // r, fill, clear, torch (chance a dying goblin lights it). Try: --tune GREASE.torch=0
  GREASE: surfaces.GREASE,
  // src/data/arts.js: weapon arts. SHOVE (wall and collide damage dice, slide:
  // extra steps on oil), HOOK (reach). The shove chances are the weapons' own
  // art.chance in src/data/items.js. Try: --tune SHOVE.wall=1d4
  SHOVE: arts.SHOVE,
  HOOK: arts.HOOK,
  // src/data/ice.js: water frozen by a drake's breath. chill (dice of cold for a
  // swimmer caught in it), push (steps it can be forced out), thin (its last turns:
  // cracks show, travel keeps off). How long it lasts is FREEZE_TURNS (fixed).
  // Try: --tune ICE.push=1
  ICE: ice.ICE,
  // src/data/works.js: the Wickworks foundry (depths 9-10). The layout numbers
  // (hall, chasms, runs, kilns) and the hazards: period (turns between a vent
  // line's blasts), warn (turns it glows first), blast (dice of fire, burning
  // turns), kilnOil (oil a lamp kiln gives). Try: --tune WORKS.kilnOil=100
  WORKS: works.WORKS,
  // src/data/roots.js: Rootward (depths 13-14). The layout numbers (plugs,
  // faces, thickets, curtains, clumps, hollows) and what the roots do:
  // catchWall/catchHanging (chance a turn a root beside burning ground
  // catches), burn (turns a root burns), kindleOil (oil to hold your lantern to
  // a root wall), regrow (turns away before burnt roots grow back).
  // Try: --tune ROOTS.regrow=60
  ROOTS: roots.ROOTS,
  // src/data/lanternarts.js: Flash (key e): oil, cooldown (turns), minRadius,
  // daze / bossDaze (turns dazzled), burn (dice on shy and shadow things), fear
  // (turns they flee), noise. Try: --tune FLASH.oil=80 --tune FLASH.cooldown=30
  FLASH: lanternarts.FLASH,
  // src/data/inkdark.js: the Inkdark: night well depths, when they leak, how fast
  // the ink grows, its cap, how much your lantern pushes back, oil burn in it,
  // inklings, and the wanderer clock on ink levels (e.g. --tune INK.growBy=2).
  INK: inkdark.INK,
  // Lance (key a): oil, range, lightTurns (how long its line stays lit), mark (turns marked).
  LANCE: lanternarts.LANCE,
  // src/data/magic.js (Magic and the Chapel): every spell's numbers (cost, range,
  // dice, power per dial step...) and the cast noise. Try: --tune SPELLS.ember.cost=15
  SPELLS: magic.SPELLS,
  MAGIC: magic.MAGIC,
  // src/data/faith.js (Magic and the Chapel, item 2): every prayer's numbers, devotion
  // (the cap, the discount, what each source gives) and wayside candles. The
  // devotion a calling starts with is its `devotion` (src/data/callings.js), not here.
  // Try: --tune PRAYERS.mercy.cost=3 or --tune FAITH.votive=3
  PRAYERS: faith.PRAYERS,
  FAITH: faith.FAITH,
  VOTIVE: faith.VOTIVE,
  // Sister Ama's blessings (item 3): each one's price and numbers.
  // Try: --tune BLESSINGS.dark.gold=80 or --tune BLESSINGS.steady.oilSave=0.1
  BLESSINGS: faith.BLESSINGS,
  // Reliquaries (item 4): which depths, a level's chance, the devotion to open one.
  // Try: --tune RELIQUARY.chance=0.3 or --tune RELIQUARY.cost=6
  RELIQUARY: faith.RELIQUARY,
  // src/data/dawnroad.js: the Dawn Road home (group 7): the stone's light and
  // notice, the score multiplier, how many hollows follow and when (hollowsFirst,
  // hollowsPerDepth, hollowsEvery, hollowMax, hollowDelay, riseReach), track.
  // Try: node tools/sim.mjs 400 --dawn --tune DAWN.hollowMax=6
  DAWN: dawnroad.DAWN,
  // src/data/dawnroad.js: the hollow (hp, atk, acc, dodge, armour, speed). The
  // pack copies it into the registry when the registry is built, which the sim
  // does after --tune. Try: node tools/sim.mjs 400 --dawn --tune HOLLOW.hp=32
  HOLLOW: dawnroad.HOLLOW,
  // The variety sweep (item 7 put these on --tune). src/data/affixes.js: CURSE
  // (cursed: chance a found piece is cursed; curseEnch, curseAffix; affix and
  // affixJewel: chance of an affix; tones; serviceCost; nameCost). Try: --tune CURSE.cursed=0.04
  CURSE: affixes.CURSE,
  // src/data/staves.js: the staves' numbers. src/data/arms.js: the arms' gifts
  // (burn, chill, dazzle and the rest). src/data/charms.js: the charms' rests and
  // gifts. src/data/brews.js: the potions, scrolls and wands (e.g. BREWS.thirst.oil).
  STAFF: staves.STAFF,
  ARMS: armsData.ARMS,
  CHARMS: charmsData.CHARMS,
  BREWS: brews.BREWS,
  // src/data/secrets.js: district secrets (group 9, item 3): a vault's hoard
  // (finds, findsDeeper, gold, oil, relic, relicFrom), its size and guards' sleep.
  // A/B them on paired seeds: --chronicle veteran --no-secrets --tune SECRET.finds=1
  SECRET: secrets.SECRET,
  // src/data/remnants.js: the Remnants (group 9, item 4): REMNANT (members,
  // the hold's size, idleStep, talkDial) and REMNANT_PEOPLES (each offer's price
  // and stock). The bot never trades, so A/B prices with a human, not the sim.
  // Try: --tune REMNANT_PEOPLES.punt.offers.1.price=300
  REMNANT: remnants.REMNANT,
  REMNANT_PEOPLES: remnants.REMNANT_PEOPLES,
  // src/data/keeper.js: the Keeper ending (group 9, item 5): scoreMult, a keeper
  // win's score as a multiple of an ordinary win's. The bot never takes it.
  KEEPER: keeper.KEEPER,
  // src/data/warden-tiers.js: the Warden's long memory (group 10): opt-in tiers
  // after a win. extra (tier 1's slots), padHp, scoreStep and the deep steps.
  // A/B a tier against the one below on paired seeds: --chronicle veteran --tier 2 --tune TIER.deepShades=1
  TIER: wardenTiers.TIER,
  // src/data/warden-memory.js: the Warden remembers more (group 10): its deeds
  // from the long game (src/deeds.js). hp: health each deed adds; max: deeds at
  // most. Tuned by the long-game budget: --band --tune WARDEN_DEEDS.hp=20
  WARDEN_DEEDS: wardenMemory.WARDEN_DEEDS,
  // src/data/revisit.js: going back up (the sweep): the restock of kept levels
  // (every, base, perDepth, clear, far, goldMin, goldChance), the XP taper
  // (expect, full, half, floor) and the hop between lit lamps (lineHop).
  // Try: --tune REVISIT.half=0.4 (the sim's --grind bot shows what grinding gains)
  REVISIT: revisit.REVISIT,
  // src/data/stairs.js (the sweep, B4): how many follow you on the stairs, and how soon. Try: --tune STAIRS.follow=0
  STAIRS: stairs.STAIRS,
  // Single items: --tune item.<id>.<field>=value (e.g. item.ring_regen.regen=1.5,
  // item.s_thirst.freq=1), and freqKind.<kind>=x multiplies every <kind>'s freq.
};

// name: [value, where it lives, what it does]
export const FIXED = {
  WANDER_EVERY: [game.WANDER_EVERY, 'src/game.js', 'turns between wandering monsters (Open lantern); tunable as wanderEvery'],
  WANDER_MAX: [game.WANDER_MAX, 'src/game.js', 'most wanderers a level'],
  INV_MAX: [game.INV_MAX, 'src/game.js', 'pack slots'],
  BLAZE_MIN_OIL: [lantern.BLAZE_MIN_OIL, 'src/lantern.js', 'below this much oil Blaze drops to Open'],
  UNLIT_NOTICE: [lantern.UNLIT_NOTICE, 'src/lantern.js', 'how far monsters notice you unlit'],
  MOSS_NOTICE: [lantern.MOSS_NOTICE, 'src/lantern.js', 'and standing in moss light'],
  AMBUSH_MULT: [lantern.AMBUSH_MULT, 'src/lantern.js', 'damage striking an unsuspecting monster from the dark'],
  INVESTIGATE_TURNS: [lantern.INVESTIGATE_TURNS, 'src/lantern.js', 'turns a monster looks round a noise'],
  OIL_FLASK: [items.OIL_FLASK, 'src/data/items.js', 'oil in one flask'],
  START_GOLD: [shops.START_GOLD, 'src/data/shops.js', 'gold at the start of a descent'],
  BOUNTY_OFFERS: [bounties.BOUNTY_OFFERS, 'src/bounties.js', 'contracts on the Wick Ledger each trip'],
  TELL_COOLDOWN: [tells.TELL_COOLDOWN, 'src/data/tells.js', 'turns between one monster\'s tells'],
  STAGGER_FRAC: [tells.STAGGER_FRAC, 'src/data/tells.js', 'one hit of this share of max health staggers'],
  STAGGER_FRAC_BOSS: [tells.STAGGER_FRAC_BOSS, 'src/data/tells.js', 'the same for bosses'],
  FREEZE_TURNS: [tells.FREEZE_TURNS, 'src/data/tells.js', 'turns water frozen by a drake\'s breath stays ice'],
  DRAKE_RANGED_KEEP: [tells.DRAKE_RANGED_KEEP, 'src/data/tells.js', 'how often the drake still uses its old breath'],
  MOTH_DMG_MULT: [photic.MOTH_DMG_MULT, 'src/data/photic.js', 'your blows on a circling moth'],
  SHY_PATIENCE: [photic.SHY_PATIENCE, 'src/data/photic.js', 'turns a shy thing waits at the edge of your light'],
  EATER_DRAIN: [photic.EATER_DRAIN, 'src/data/photic.js', 'oil a turn a light-eater drinks from a set-down lantern'],
  BLIND_NOTICE: [photic.BLIND_NOTICE, 'src/data/photic.js', 'how far blind hunters notice you'],
  MAGPIE_STEAL: [photic.MAGPIE_STEAL, 'src/data/photic.js', 'chance a turn a magpie takes your unwatched lantern'],
  GRUDGE_TURNS: [photic.GRUDGE_TURNS, 'src/data/photic.js', 'turns a monster fights whatever hurt it'],
  UMBRAL_LEVEL_CHANCE: [umbral.UMBRAL_LEVEL_CHANCE, 'src/data/umbral.js', 'chance a level (depths 3-13) has umbral ground'],
  FALL_DICE: [umbral.FALL_DICE, 'src/data/umbral.js', 'damage from a fall'],
  KNOCK_RADIUS: [umbral.KNOCK_RADIUS, 'src/data/umbral.js', 'how far the knock maps'],
  GUTTER_NIGHTS: [flame.GUTTER_NIGHTS, 'src/flame.js', 'nights a fallen lantern burns'],
  GUTTER_MIN_OIL: [flame.GUTTER_MIN_OIL, 'src/flame.js', 'the least oil a gutterlight holds'],
  MEMORY_COUNT: [memories.MEMORY_COUNT, 'src/data/memories.js', 'how many recent deaths give a flame memory'],
  WARDEN_BASE_HP: [lamps.WARDEN_BASE_HP, 'src/data/lamps.js', 'the Warden\'s health with no lamps lit; tunable as wardenBaseHp'],
  WARDEN_PER_LAMP: [lamps.WARDEN_PER_LAMP, 'src/data/lamps.js', 'health the Warden loses for each lamp lit; tunable as wardenPerLamp'],
  INK_ENABLED: [inkdark.INK_ENABLED, 'src/data/inkdark.js', 'the Inkdark on or off (the sim has --no-ink for one run)'],
  DAZZLE_ACC: [lanternarts.DAZZLE_ACC, 'src/data/lanternarts.js', 'accuracy a dazzled monster loses'],
  MARK_ACC: [lanternarts.MARK_ACC, 'src/data/lanternarts.js', 'accuracy you gain against a marked monster'],
  WARDEN_MIN_HP: [lamps.WARDEN_MIN_HP, 'src/data/lamps.js', 'the least health lamps can take it down to; tunable as wardenMinHp'],
};

// Plain numbers a filter can stand in for: name -> (game reg, value) installs it.
export const FILTER_TUNES = {
  // Turns between wanderers at Open. The dial still scales it.
  wanderEvery: (reg, v) => addFilter(reg, 'wanderEvery', (g, every) => every * (v / game.WANDER_EVERY)),
  // Multiplies all oil burn.
  oilBurnMult: (reg, v) => addFilter(reg, 'oilBurn', (g, n) => n * v),
  // The Warden's starting health (the balance lever, see roadmap.md): base,
  // minus so much a lamp lit, never below the floor. The three share one
  // 'wardenHp' filter, so tuning one keeps the other two at their values.
  wardenBaseHp: (reg, v) => wardenTune(reg, 'base', v),
  wardenPerLamp: (reg, v) => wardenTune(reg, 'per', v),
  wardenMinHp: (reg, v) => wardenTune(reg, 'min', v),
  // How many of its winners the Warden meets at tier 0 (WARDEN_MEMORY_MAX; the
  // Chronicle keeps WARDEN_MEMORY_KEEP). It adds the difference, so tiers still add theirs.
  wardenMemoryMax: (reg, v) => {
    if (!Number.isInteger(v) || v < 0) throw new Error(`wardenMemoryMax wants a whole number, not ${JSON.stringify(v)}`);
    addFilter(reg, 'wardenMemoryMax', (g, max) => max + v - wardenMemory.WARDEN_MEMORY_MAX);
  },
};

function addFilter(reg, name, fn) { ((reg.filters ||= {})[name] ||= []).push(fn); }

// The Warden's health from the three numbers, any of them tuned (lamps.js wardenHpFor, with overrides).
function wardenTune(reg, k, v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Warden health wants a number, not ${JSON.stringify(v)}`);
  if (!reg.wardenTune) {
    const t = reg.wardenTune = {};
    // Adds the difference between the tuned and the shipped formula to the
    // incoming value, so a mod's own 'wardenHp' filter still counts.
    const hpOf = (base, per, min, n) => Math.max(min, base - per * n);
    addFilter(reg, 'wardenHp', (g, hp, n) => hp
      + hpOf(t.base ?? lamps.WARDEN_BASE_HP, t.per ?? lamps.WARDEN_PER_LAMP, t.min ?? lamps.WARDEN_MIN_HP, n)
      - hpOf(lamps.WARDEN_BASE_HP, lamps.WARDEN_PER_LAMP, lamps.WARDEN_MIN_HP, n));
  }
  reg.wardenTune[k] = v;
}

// Apply one 'path=value' setting. Paths use dots: DIAL.2.burn, WATER.spoil,
// TELLS.smash.dmg. The value is read as JSON when it can be (numbers, true,
// [1,2]), otherwise kept as text ('3d6'). Returns a line saying what changed.
// Throws, with the reason, for a name it doesn't know or a plain constant.
export function applyTune(setting, reg = null) {
  const eq = setting.indexOf('=');
  if (eq < 0) throw new Error(`--tune wants name=value, not "${setting}"`);
  const path = setting.slice(0, eq).trim(), raw = setting.slice(eq + 1).trim();
  let value;
  try { value = JSON.parse(raw); } catch { value = raw; }
  // Variety sweep item 7: one item's field in the registry, e.g. item.ring_regen.freq=1
  // or item.ring_might.dmgBonus=1 (for an A/B of what an item carries; needs the registry).
  // freqKind.<kind>=x multiplies the find chance (freq) of every item of that kind.
  if (path.startsWith('item.') || path.startsWith('freqKind.')) {
    if (!reg) throw new Error(`${path} changes the registry and needs it`);
    const [head, id, field] = path.split('.');
    if (head === 'freqKind') {
      const list = reg.items.filter((d) => d.kind === id);
      if (!list.length) throw new Error(`No items of kind ${id}`);
      if (typeof value !== 'number') throw new Error(`${path} wants a number`);
      for (const d of list) d.freq = (d.freq || 0) * value;
      return `${path}: every ${id}'s freq x ${value}`;
    }
    const d = reg.item?.[id];
    if (!d || !field) throw new Error(`No item ${id} (or no field): use item.<id>.<field>=value`);
    const before = d[field];
    d[field] = value;
    return `${path}: ${JSON.stringify(before)} -> ${JSON.stringify(value)}`;
  }
  if (FILTER_TUNES[path]) {
    if (!reg) throw new Error(`${path} is tuned through a filter and needs the registry`);
    FILTER_TUNES[path](reg, value);
    return `${path} = ${JSON.stringify(value)} (through a filter)`;
  }
  const keys = path.split('.');
  if (FIXED[keys[0]]) throw new Error(`${keys[0]} is a plain constant in ${FIXED[keys[0]][1]}: not tunable from the sim. Edit it there.`);
  let obj = TUNING;
  for (let i = 0; i < keys.length - 1; i++) {
    obj = obj?.[keys[i]];
    if (obj == null || typeof obj !== 'object') throw new Error(`No tunable ${keys.slice(0, i + 1).join('.')} (see src/data/tuning.js)`);
  }
  const last = keys[keys.length - 1];
  if (!(last in obj)) throw new Error(`No tunable ${path} (see src/data/tuning.js)`);
  const before = obj[last];
  if (before !== null && typeof before === 'object') throw new Error(`${path} is a table; tune one of its fields`);
  obj[last] = value;
  return `${path}: ${JSON.stringify(before)} -> ${JSON.stringify(value)}`;
}
