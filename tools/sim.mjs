#!/usr/bin/env node
// Headless bot + Monte Carlo runner for Lanternfall.
//
//   node tools/sim.mjs [runs] [--seed-prefix x] [--verbose] [--no-mods] [--max-turns N]
//                     [--seed exact-seed] [--trace] [--strict]
//                     [--calling id|all] [--ancestry id|random] [--baseline]
//                     [--tune name=value ...] [--json] [--compare a.json b.json] [--jobs N]
//                     [--landmarks] [--swim] [--no-flash] [--no-lens] [--old-lens] [--no-ranged] [--no-rite] [--no-bless] [--bot-lens id] [--no-ink] [--no-secrets] [--no-remnants] [--no-stalls] [--alt-kits] [--no-vigils] [--ride] [--no-deeds] [--grind] [--no-revisit] [--old-scrolls] [--tier K] [--no-ab] [--chronicle empty|veteran|veteran-magic|veteran-v1|file.json] [--band]
//                     [--unlocks] [--campaign N] [--campaigns K] [--dawn] [--census]
//
// --census (variety sweep item 7) adds the content census to the report
// (tools/census.mjs): how often each item is generated, stocked, found, bought,
// worn and used, the affixes, the effects that fired, how often curses trapped
// the bot, and the sweep's items it never saw. It only counts; runs play the same.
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
// Behaviour flags (BEHAVIOUR_FLAGS): --landmarks lets the bot use landmarks
// (Bot.useLandmarks, landmarkFight); --swim lets it swim the canals whenever that
// is the shorter way (the default bot keeps dry while it carries a spare flask:
// Bot.step, avoidWater); --no-flash stops it flashing shy or shadow packs
// (Bot.flashPack, which the default bot does); --no-lens stops it buying and
// fitting the verdant lens at the Glimmerglass Apothecary (Bot.trade; the bot
// walks there only on a trip home that would buy it, Bot.wantLens); --old-lens
// plays the lens as before the sweep's item 2 (only the verdant lens, no lance,
// flashes only at shy or shadow packs); --no-ranged never keeps a launcher and
// drops every arrow (the bot before item 2; Bot.keptLauncher, Bot.shoot);
// --no-rite never pays for Sister Ama's rite of the chosen flame (group 8;
// Bot.pickRite; it only matters when the Chronicle has 5 or more names on the
// candle wall and a line of the flame, so measure it with --campaign);
// --no-bless never buys one of Sister Ama's blessings (Magic and the Chapel,
// item 3; Bot.buyBlessing);
// --bot-lens <id> (not an A/B flag) makes every bot want lens <id>; --no-ink is
// not about the bot but the world: it switches the Inkdark off for the run (no
// night wells, src/inkdark.js; game.noInk), so the A/B measures the Inkdark
// itself; --no-chapel (Magic and the Chapel) is the world too: no wayside
// candles and no devotion (game.noChapel; a votary then cannot pray), and
// --no-cast never casts a spell or says a prayer. --no-secrets (group 9, item 3)
// is the world too: no district vaults (game.noSecrets, src/secrets.js), so
// `--chronicle veteran --no-secrets` A/Bs the vaults alone on paired seeds (the
// bot has no rule for them: a vault's door is a plain door, and exploreStep
// walks in when it explores that part of the level, not always). --no-remnants
// (group 9, item 4) is the world too: no Remnants' holds (game.noRemnants,
// src/remnants.js). The bot never trades with them: it declines a parley, treats
// a member at peace as a wall (bfs) and never bumps one twice (Bot.step), so the
// A/B should come out near 0. The one exception: sealed in by them for
// BOXED_WAIT turns with no scroll to read, it bumps one twice and fights its way
// out (Bot.boxedIn; notes.boxedFight). With one, the same seeds are played with the
// default bot too and the report ends with the A/B line (abLine); --no-ab skips that.
//
// --grind (the sweep, batch "Revisit") is the second bot the user asked for:
// it climbs back up on purpose to grow stronger (Bot.grindStart, grindStep):
// standing on the stairs down at depth GRIND.from or deeper, below the level
// REVISIT.expect gives the next depth plus GRIND.ahead, healthy and oiled, once
// a depth, it goes GRIND.up depths back up (a hop between lit lamps when one
// is there, else the stairs), looks in each room on the way down (GRIND.turns a
// level at most) and stops early on its target level, low oil, low health or
// wanting home. Short of oil (and only that), it goes the way a player would
// (GRIND.supply): the lit lamp's free ride home, the shops, and the town post
// down to a lit lamp above, then the same look round on the way down. The default bot never does: it meets restocks only on its walks
// back down from town, and never rides the line (Bot.lampChoice): that is the
// "bot ignores it" for normal play. Tune it with --tune GRIND.<name>=value.
// --no-revisit is the world: kept levels restock as before (at most 3 awake
// newcomers), no XP taper, no hops and no explore sweep (game.noRevisit), so its
// A/B measures the restock and the taper on the default bot.
//
// --dawn (group 7): when the bot lifts the Dawnstone it takes THE DAWN ROAD
// instead of END HERE and climbs home (Bot.climb). It is not an A/B flag: the
// road starts after the night is already won, so the headline cannot move. The
// report adds a Dawn Road line: how many took the road, reached Emberwell, fell.
//
// --chronicle starts every run from that Chronicle (tools/chronicle-fixtures.mjs).
// --band plays the same seeds from an empty and from the veteran Chronicle and
// prints the A/B line and the long-game budget (a veteran may win at most 2
// points more; budgetVerdict: OVER only when the 95% interval for the gap is
// wholly past the budget). --unlocks: --calling all and the ancestry pick only
// from what the run's Chronicle has unlocked, as the character screen does. With
// --band that makes the two halves play different callings (the empty half only
// the Wanderer), so the budget line carries a caveat: leave --unlocks off to
// measure the carry-over alone.
// --campaign N plays N nights in a row carrying the Chronicle; --campaigns K plays
// K of them (with --jobs, one campaign per job at a time) and pools them by night.
//
// A run ends as a win, a death, or stuck (no-op loop, no progress, turn limit).
// A step that does nothing does not end it.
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
//
// Long game III: the bot ignores the Wick Ledger. It never opens the board
// (Bot.inTown's town plan), so the Wick Ledger's standing (src/ledger.js), its titles
// and the tend, landmark and avenge contracts it opens change nothing it does: a
// run plays the same at any standing (tools/test-ledger.mjs checks it). A standing
// grudge contract it finishes by chance still sends the Chronicle its 'contract' event.
//
// Long game III, item 2: Emberwell's district stalls (src/stalls.js). The bot
// uses one, the Lock-keepers (Bellwater): when that stall is open and it carries
// a known potion it does not keep for itself (STALL_BOT_KEEP), it walks there
// right after the Salvage Exchange and, when the offer has a potion of healing
// for one of those, takes it (Bot.stallTrade). The other stalls it ignores: no
// chalked way, no other trade. --no-stalls (a behaviour flag) is the world, not
// the bot: no stalls stand in town at all (game.noStalls), so
// `--chronicle <every lamp relit> --no-stalls` A/Bs the stalls, layout and all,
// on paired seeds.
//
// Long game III, item 3: the Warden's long memory (src/tiers.js). The bot has no
// rule for it: it plays the tier it is given. --tier K plays every run at tier K
// (the run's Chronicle is given tier K open, as a player who had opened it) and,
// unless --no-ab, A/Bs it against tier K - 1 on the same seeds: one step at a
// time. `--chronicle veteran --tier 1` measures tier 1 against the game as it is.
//
// Long game III, item 4: calling mastery (src/mastery.js). The bot plays the
// standard kit; --alt-kits (a behaviour flag, so it A/Bs against the standard
// kit on the same seeds) starts every run with its calling's alternate kit
// (botBuild). With --unlocks, only a kit the run's Chronicle has opened (depth 6
// with that calling) is taken. The bot plays a kit's gear as it plays found gear
// (foul potions are thrown, a lamphook hooks), with two rules of its own: a
// launcher the run started with is kept, with its ammunition, even below SHOT_MIN
// (Bot.startLaunchers, keptLauncher), while no better one is carried. Without it
// the Scout's sling (worth 2.0) and its stones were sold or dropped in town and
// on depth 1, never shot. Only the Scout starts with a launcher, so the standard
// kits play as before. Likewise an unread scroll the run started with that its
// kit's card names (the Scout's scroll of mapping, whose title a kit does not
// teach) counts as its type and is never read to learn it (Bot.startScrolls,
// knownInv): before, the bot read it in Emberwell on every Scout run and went
// down without it.
//
// Long game III, item 5: kept lamps (src/kept.js). One default rule, always on:
// a kept lamp the descent has not claimed is topped up from a flask under the
// same conditions as a relight (Bot.relight: more than 2 flasks, health at 70%,
// nothing in sight), since an unclaimed kept lamp does not thin the Warden. The
// rest of kept lamps (their ring, the line stop) the default bot meets only as
// the world: it still never rides the line. --no-vigils (a behaviour flag) is the
// world: no kept lamps (game.noVigils), so `--chronicle veteran --no-vigils` A/Bs
// them on paired seeds. --ride (a behaviour flag) rides the line: home from a lit
// lamp within RIDE_REACH steps when it wants home (instead of recall; from depth
// 2 with RESERVE gold to spend), and down
// from a town lamp post to the deepest line depth above its deepest
// (Bot.rideHome, rideDown); with an empty Chronicle it measures the line alone.
//
// Long game III, item 6: the Warden remembers more (deeds, src/deeds.js). The bot
// ignores it: deeds only make the Warden tougher in its hall, and the bot fights
// it as it always has. --no-deeds (a behaviour flag) is the world: the Warden
// learns no deeds (game.noDeeds), so `--chronicle veteran --no-deeds` A/Bs the
// counterweight on paired seeds; every run plays the same up to the hall.
//
// The bot scroll pass (roadmap: the parked Archivist tuning, and the Scout's
// map). A known scroll of mapping is read only on a level the bot has not mapped
// (Bot.mapped, the sweep's B1) whose stairs down it has not seen (so never on a
// trip back up a level it left by its stairs): from depth BOT_SCROLLS.mapDeep
// (11) down, or with less than mapOil (600) oil carried (Bot.mapWhy); explore()'s
// fallback still reads one when no stairs are found. With BOT_SCROLLS.dead=1
// (off by default: it took the headline out of the band) naming is read before a
// potion is drunk to learn it, binding and kindling in a big fight, radiance once
// safe below (Bot.fightScroll, housekeeping). In an emergency no escape scroll is
// read at what flees (teleport still only below 30%, B1), no lampblack at what is
// hooded, and slipping only when the hop buys a drink or recall's last turns
// (Bot.escapeLive, slipPays); the lamplit eye is read at a great one not yet
// marked. --old-scrolls (a behaviour flag) plays the rules from before the pass
// (the sweep's), so the A/B line is what the pass is worth; --tune
// BOT_SCROLLS.<name>=value turns each part (mapDeep=1 maps every new level, as
// before, unless its stairs are in view; tidy or eyeBoss =0 takes that part out,
// dead=1 puts the four scrolls in).
import { runCountArg } from './args.mjs';
import { Game, buildRegistry, MAX_DEPTH, INV_MAX, recommendedAttr, EXPLORE_UNSETTLED } from '../src/game.js';
import { hashSeed, diceRange } from '../src/rng.js';
import { MONSTERS } from '../src/data/monsters.js';
import { ITEMS, OIL_FLASK } from '../src/data/items.js';
import { PERKS } from '../src/data/perks.js';
import { CALLINGS } from '../src/data/callings.js';
import { SPELL_ACTS } from '../src/magic.js';
import { T, trapKind, walkable } from '../src/tiles.js';
import { idx, tileAt, MAPPED } from '../src/mapgen.js';
import { BARREL_BLAST } from '../src/data/landmarks.js';
import { FIRE_CODE } from '../src/surfaces.js';
import { ICE } from '../src/data/ice.js';
import { FLASH } from '../src/data/lanternarts.js';
import { line, dist } from '../src/fov.js';
import mods from '../mods/index.js';
import { SLOT_KINDS } from '../src/data/lenses.js';
import { REVISIT } from '../src/data/revisit.js';
import { STAIRS } from '../src/data/stairs.js';
// What blockedBy() says when a known monster stands in the way (asleep or awake).
const BLOCKED = / is asleep across your path\.| is in your way\./;
import { advanceChronicle, emptyChronicle } from '../src/chronicle.js';
import { withLoreTotal } from '../src/lore.js';
import { loadoutsOf, loadoutOpen } from '../src/mastery.js';
import { chronicleFor } from './chronicle-fixtures.mjs';
import { DISTRICTS } from '../src/data/districts.js';
import { RELIQUARY } from '../src/data/faith.js';
import { applyTune, FILTER_TUNES } from '../src/data/tuning.js';
import { readFileSync } from 'node:fs';
import { attachCensus, censusReport, sumCensus } from './census.mjs';

export function makeRegistry(useMods = true) {
  return buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, useMods ? mods : []);
}

// The character the bot plays for a seed (see the header).
// opts.unlockTotals (--unlocks): lifetime totals, as withLoreTotal gives them;
// then --calling all and the random ancestry pick only from what those unlock,
// as the character screen does. Without it every calling is open (but only the
// ancestries open at the start).
export function botBuild(reg, seed, opts = {}) {
  if (opts.baseline) return opts.calling && opts.calling !== 'all' ? opts.calling : 'wanderer';
  const tier = opts.tier > 0 ? { tier: opts.tier } : {}; // --tier: the Warden's long memory
  const T = opts.unlockTotals;
  const isOpen = (d) => !d.unlock || (!!T && (T[d.unlock.stat] || 0) >= d.unlock.n);
  // --calling all: spread the runs over every calling (picked from the seed).
  // Magic and the Chapel: --calling a,b,c spreads the runs over those callings
  // the same way (so the seven callings before the Wickwright replay main's
  // seed-to-calling mapping with --calling wanderer,lamplighter,...).
  const list = typeof opts.calling === 'string' && opts.calling.includes(',') ? opts.calling.split(',').map((x) => x.trim()).filter(Boolean) : null;
  const pool = list ? reg.callings.filter((d) => list.includes(d.id) && (!T || isOpen(d))) : T ? reg.callings.filter(isOpen) : reg.callings;
  const calling = opts.calling === 'all' || list ? (pool.length ? pool[hashSeed('calling-' + seed) % pool.length].id : 'wanderer') : (opts.calling || 'wanderer');
  let ancestry = opts.ancestry && opts.ancestry !== 'random' ? opts.ancestry : null;
  if (!ancestry) {
    const open = reg.ancestries.filter(isOpen);
    ancestry = open.length ? open[hashSeed('ancestry-' + seed) % open.length].id : undefined;
  }
  // --alt-kits (calling mastery): the calling's first alternate kit; with --unlocks, only one the Chronicle has opened.
  const lo = opts.altKits ? loadoutsOf(reg.calling?.[calling])[0] : null;
  const loadout = lo && (!T || loadoutOpen(opts.chronicle, reg.calling[calling], lo)) ? { loadout: lo.id } : {};
  return { calling, ancestry, attr: recommendedAttr(reg, calling, ancestry), name: 'Bot', ...tier, ...loadout };
}

// --tier K: the run's Chronicle with tier K open (a player who has opened it);
// the Chronicle itself, untouched, at tier 0.
export function chronicleAtTier(chron, tier) {
  if (!(tier > 0)) return chron;
  const c = structuredClone(chron || emptyChronicle());
  const was = c.wardenTier && typeof c.wardenTier === 'object' ? c.wardenTier : {};
  c.wardenTier = { open: Math.max(Number(was.open) || 0, tier), best: Math.max(0, Math.min(Number(was.best) || 0, tier)) };
  return c;
}

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const avgDice = (d) => {
  if (typeof d === 'number') return d;
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(d);
  return m ? (Number(m[1]) * (Number(m[2]) + 1)) / 2 + Number(m[3] || 0) : 0;
};

// r0-lamp: the most turns the bot holds a shuttered wick, waiting for something to step into the ring.
// r0-merge: turns the bot waits for a hunter two steps away before it goes to it.
export const WAIT_FOR_MAX = 8;
// Round ten (water): the engine's swim question (src/waterways.js MSG.askSwim), answered yes at once.
export const SWIM_ASK = /^The way on is through the canal\./;
const LAMP_HOLD_MAX = 8;
// Long game III, item 5 (--ride): the most steps the bot walks to a lit lamp to
// ride the line home instead of reading recall.
export const RIDE_REACH = 40;
// r8 item 8: auto-explore flip-flop guard (Bot.explore; sim-683).
const EXPLORE_FLIP = 16, EXPLORE_COMMIT = 40;
// group 7 (--dawn): on the stairs up, the bot rests first below this share of its health.
export const ROAD_REST = 0.6;
// group 6: the bot flashes (src/lanternarts.js) only with more oil than this,
// at FLASH_PACK or more shy or shadow things within FLASH_NEAR tiles.
export const FLASH_BOT_OIL = 400, FLASH_PACK = 2, FLASH_NEAR = 3;
// Magic and the Chapel, item 1: the oil a wickwright bot keeps after a cast
// (CAST_FLOOR) and must have before each spell (Bot.castDefend, castAttack).
// Magic and the Chapel, item 2: a wayside candle the bot walks to light must be
// within VOTIVE_STEPS steps, with more than VOTIVE_BOT_OIL oil or a tinderstick.
export const VOTIVE_STEPS = 12, VOTIVE_BOT_OIL = 150;
// Magic and the Chapel, item 4: how far the bot walks to a sealed reliquary it has seen, and the most steps a level.
export const RELIQ_STEPS = 24;
// Magic and the Chapel, item 5: how much further than a barrel's blast the bot keeps its fire spells (Bot.barrelNear).
export const SPELL_BARREL_GAP = 1;
// A kiln walk that has not got closer in this many tries is given up for the level (Bot.drawKiln).
const KILN_STALL = 30;
// Item 5: from this depth a votary bot keeps Vigil's cost back (Bot.prayKeep); it says a Hallowed Ring before resting with this much devotion.
export const VIGIL_KEEP_DEPTH = 14, RING_BOT_DEVOTION = 6;
// Item 5: turns the bot waits after something in sight stopped its walk to a lamp (Bot.relight; sim-297).
export const LAMP_BAIL_TURNS = 10, LAMP_BAIL_MAX = 6;
export const CAST_FLOOR = 250, EMBER_BOT_OIL = 400, WARD_BOT_OIL = 300, MEND_BOT_OIL = 300, SEAR_BOT_OIL = 500;
const SPELL_DRINK_CELLS = (g, def) => SPELL_ACTS.drink.cells(g, def);
// group 6: the one lens the bot buys (the verdant lens: noticed from nearer while
// lit, which helps any player) and the gold it must still have left over RESERVE.
// Variety sweep item 6 (src/data/brews.js): known items the bot drops: the bad
// ones, and the ones its play has no use for (oil lines, swaps, pulls, forgetting,
// putting out fires, glowing).
export const BREW_JUNK = new Set(['s_toll', 's_grasp', 's_thirst', 'w_quicken', 'w_knit', 'w_oil', 'w_swap', 'w_beckon', 'p_canal', 'p_quench', 'p_glow', 'p_soot']);
// The bot scroll pass (roadmap: the parked Archivist tuning, and the Scout's map):
// the knobs of the scroll rules (--tune BOT_SCROLLS.<name>=value; --old-scrolls
// plays the rules from before the pass and ignores them all). A map is only ever
// read on a level not yet mapped whose stairs down are unseen (Bot.mapWhy).
//   mapDeep   a known scroll of mapping is read on such a level at this depth or
//             deeper; above it the map is kept (1: on every new level, as before)
//   mapOil    ...and at any depth while the bot carries less oil than this,
//             lantern plus OIL_FLASK a flask
//   mapFound  1: a map picked up on a level is read there at once (only the
//             maps carried in wait for mapDeep); 0: every map waits
//   dead      1: naming, binding, kindling and radiance are read when they pay
//             (Bot.fightScroll, housekeeping; no kindling near an oil barrel);
//             0 (the default): carried all run, as before. With 1 the headline
//             left the 8-12% band (800 runs, 13.5% against 9.4%), so it ships
//             off: README, the bot section; roadmap, Parked
//   tidy      1: in an emergency no escape scroll at what flees, no
//             lampblack at what is hooded, slipping only when the hop buys a
//             turn with a use (Bot.escapeLive, slipPays)
//   eyeBoss   1: the lamplit eye at a great one not yet marked (fight)
export const BOT_SCROLLS = { mapDeep: 11, mapOil: 600, mapFound: 0, dead: 0, tidy: 1, eyeBoss: 1 };
export const BOT_LENS = 'lens_verdant', LENS_BOT_SPARE = 100;
// After the sweep, item 2 (decision b): the lens each calling's bot buys (the
// verdant lens before this; --old-lens plays that way). An invented rule: the
// lens that suits how the calling's bot plays. A bot that keeps a long bow (an
// arrow launcher reaching BOW_LENS_RANGE or more) wants the lighthouse lens
// instead, to see what it could shoot. --bot-lens <id> makes every bot want <id>.
export const LENS_BY_CALLING = { wanderer: 'lens_verdant', alchemist: 'lens_verdant', shade: 'lens_smoked', lamplighter: 'lens_bullseye', sellsword: 'lens_cinder', veteran: 'lens_fisheye', sapper: 'lens_burning', wickwright: 'lens_verdant', votary: 'lens_verdant', archivist: 'lens_verdant' };
export const BOW_LENS = 'lens_lighthouse', BOW_LENS_RANGE = 9;
// With a cinder or smoked lens the bot also flashes at LENS_PACK or more things
// of any kind within LENS_NEAR tiles (Bot.flashPack); with a bullseye or the
// burning-glass it lances the worst thing 2 or more tiles off, with more than
// LANCE_BOT_OIL oil (Bot.lanceAt).
export const LENS_PACK = 2, LENS_NEAR = 2, LANCE_BOT_OIL = 300;
// After the sweep, item 2: launchers (src/archery.js). The bot keeps the best
// launcher it carries whose shot is worth SHOT_MIN or more (Bot.shotScore: a sling
// is not, unless the run started with it: calling mastery), with the ammunition it shoots; it draws it at a threat SHOOT_FROM or
// more tiles off (danger DRAW_DANGER or more), shoots while nothing is beside it,
// and takes its hand weapon back when something is. --no-ranged: the old bot
// (no launcher, every arrow dropped). At the Banked Forge it buys a launcher with
// LAUNCHER_SPARE gold over RESERVE left after it, and ammunition up to AMMO_BUY.
export const SHOT_MIN = 3.5, SHOOT_FROM = 4, DRAW_DANGER = 40, LAUNCHER_SPARE = 100, AMMO_BUY = 20;
// The plain ammunition of each kind, for a launcher's worth (its dice).
const AMMO_BASE = { stone: 'stones', arrow: 'arrows', bolt: 'bolts' };
// group 6: how far the bot walks out of ink to rest (Bot.leaveInk).
export const INK_BOT_REACH = 30;
// The sweep, batch "Revisit": the --grind bot's knobs (--tune GRIND.<name>=value).
//   from, ahead   a trip starts from depth `from` on, while the level is below
//                 REVISIT.expect for the next depth plus `ahead`
//   up            how many depths back up it goes
//   maxTrips      trips a run at most (one a depth)
//   turns         turns it spends looking round each level on the way down
//   oil, oilStop  oil (lantern plus 500 a flask) it needs to start, and to go on
//   hp, heal      health it needs to start (a fraction), and healing potions (or full health)
//   supply        1: short of oil (only), it goes home for more first, once a
//                 depth: this level's lit lamp (free) or a scroll of recall; it
//                 shops, then rides the town post down to the shallowest lit
//                 lamp from `up` depths above to here (the trip goes on from
//                 there), else reads a scroll of recall back down to start the
//                 trip from these stairs. 0: short of oil, no trip (the first rule)
//                 Low on oil part way through a trip, the same: back by the
//                 post to a lit lamp from here to the trip's home, or by recall
//   supplyGold    gold it needs to set out for oil
//   light         flasks it needs to relight a dead lamp it has seen (the
//                 default bot: 3): 1, as a player who means to ride the line
//                 would. At 3 it lights half as many lamps, can seldom fetch
//                 oil and gains nothing; lamp lighting alone (1 with maxTrips
//                 0) is worth +1.2 points, within chance (roadmap 15)
export const GRIND = { from: 4, up: 2, ahead: 1, maxTrips: 8, turns: 400, oil: 700, oilStop: 300, hp: 0.85, heal: 1, supply: 1, supplyGold: 100, light: 1 };
// The sweep (B5): the school perks (w_ wick, c_ candle) are only offered to their own casters.
const PERK_PRIORITY = ['tough', 'w_steady', 'c_deep', 'brawler', 'keen', 'mend', 'w_bright', 'thick', 'a_might', 'nimble', 'a_agility', 'a_grit', 'crit', 'lamp', 'a_wits', 'blood', 'alch', 'fury', 'c_quiet', 'quiet'];
// The sweep (B4): low with no healing, take stairs this close (steps) when they are nearer than any hunter.
const STAIR_ESCAPE = { hp: 0.3, steps: 6 };
// Merge review (sim-284): turns the bot waits, sealed in by the Remnants at peace
// with no scroll to read, before it bumps one twice to fight its way out (Bot.boxedIn).
export const BOXED_WAIT = 100;
// Relic charms first: the bot plays with its lantern open, so the oil ones pay every turn.
// Shopping: how many potions of healing to carry, gold kept back for them when
// buying gear, how much gold makes a trip home worth it, gear carried to sell.
const MAX_HEAL = 5, RESERVE = 80, HOME_GOLD = 300, SELL_CARRY = 3;
// Long game III, item 2: potions the bot never hands over at the Lock-keepers' stall
// (Bot.stallTrade): what heals it. Any other known potion it will trade for healing.
export const STALL_BOT_KEEP = ['p_heal', 'p_vigor', 'p_mossmilk'];
// Magic and the Chapel, item 3: the blessing each calling buys from Sister Ama
// (Bot.buyBlessing), in the Chapel (visited before the smith and the general
// store), when it has the price + RESERVE + BLESS_SPARE gold. Why each: the bot plays at Open and goes home when oil runs
// low, so oil is what most callings run out of (steady); the sellsword and the
// veteran stand and trade blows, and the deep killers are things of the dark
// (dark); the night walker already lives by not waking things (hush); the
// sapper relights lamps (path); the votary prays (candle). Warm Hands and Clear
// Sight are for players: the bot rests anyway and walks round the traps it sees.
export const BLESS_BY_CALLING = { wanderer: 'steady', alchemist: 'steady', lamplighter: 'steady', wickwright: 'steady', sellsword: 'dark', veteran: 'dark', shade: 'hush', sapper: 'path', votary: 'candle', archivist: 'steady' };
export const BLESS_SPARE = 60;
// Group 8, Sister Ama's candle wall: what each flame memory is worth to the bot
// when it chooses at the rite of the chosen flame (Bot.pickRite). A stolen
// lantern makes a unique tougher (bad); a refused snuff and softer falls help;
// the others barely change how the bot plays. It pays for the rite only when
// the best choice is worth RITE_BOT_GAIN more than what it carries, and keeps
// RITE_BOT_KEEP gold after it; on such a trip the Chapel comes right after the
// Salvage Exchange, before the gold goes on oil and steel. (Measured over 100
// campaign nights: the rite was on offer 44 times, and the best choice was worth
// 1 or more only 9 times: most lines hold dread memories, worth 0 to the bot.)
export const BOT_MEMORY_VALUE = { hush: 3, fall: 2, miser: 1, mire: 1, dread: 0, 'way-down': 0, 'grudge-unique': -3 };
export const RITE_BOT_GAIN = 1, RITE_BOT_KEEP = 20;
// Variety sweep item 3: the bot carries at most STAFF_CARRY staves, the best by
// STAFF_PRIORITY (a full pack leaves no room for oil, or for gear to sell at home).
export const STAFF_CARRY = 2, STAFF_PRIORITY = ['st_beacon', 'st_rime', 'st_wick', 'st_hood', 'st_tide', 'st_snuff'];
const staffRank = (it) => { const r = STAFF_PRIORITY.indexOf(it.type); return r < 0 ? STAFF_PRIORITY.length : r; };
// SIM_NOSHOP=1: the bot ignores the town (walks straight back down, never recalls) - for comparison.
const NOSHOP = process.env.SIM_NOSHOP === '1';
// Variety sweep item 5 (src/data/charms.js): the new rings and charms slot in by
// what they are worth to a bot that fights hand to hand with its lantern open and
// rests often: the ferryman's token (one death turned back) near the top, the
// hungry coal under might, the trade-offs that dim the light or wake sleepers at
// the bottom. The drowned oath ring is never put on while it clings (shun).
export const CHARM_PRIORITY = ['r_wreath', 'r_ember', 'r_wick', 'token_ferry', 'r_finger', 'r_rosary', 'ring_might', 'ring_hunger', 'ring_regen', 'brooch_hare', 'ring_ward', 'ring_oath',
  'amulet_lastlight', 'locket_cinder', 'ring_sight', 'ring_rime', 'ring_briar', 'r_lens', 'ring_shadow', 'ring_ember', 'ring_verdigris', 'ring_drinker', 'ring_glint',
  'talisman_soot', 'talisman_tinder', 'lucky_coin', 'ring_light', 'token_farthing', 'amulet_lamplit', 'ring_felt', 'amulet_drowned', 'token_gloam'];
// Lenses the bot will fit, best first (one at a time). It buys only BOT_LENS; a
// lens it already carries (bought or given) goes on if it ranks above the one worn.
export const LENS_PRIORITY = ['lens_verdant', 'lens_amber', 'lens_cinder', 'lens_fisheye', 'lens_smoked', 'lens_lighthouse', 'lens_bullseye', 'lens_pale', 'lens_burning'];
const DANGEROUS = new Set(['ogre', 'knight', 'golem', 'drake', 'warden', 'shambler', 'mimic', 'adder', 'priest', 'shade', 'grisk', 'tollan', 'hollowglass', 'velvetcap', 'crab', 'veil', 'hush']);

// ---------------------------------------------------------------------------
export class Bot {
  constructor(game, opts = {}) {
    this.g = game;
    this.verbose = !!opts.verbose;
    this.trace = !!opts.trace;
    // logErr: trace lines go to stderr, so stdout stays JSON (--json, a --jobs child; bot-4).
    this.logErr = !!opts.logErr;
    // strict: only use the engine's own pathing (exploreStep/travelStep/pathTo), as a player would.
    this.strict = !!opts.strict;
    // landmarks (--landmarks): use landmarks where it pays (see useLandmarks, landmarkFight).
    this.useLm = !!opts.landmarks;
    // swim (--swim): never keep out of the canals; the default bot keeps dry while it carries spare oil.
    this.swim = !!opts.swim;
    // The engine's pathTo (exploreStep, travelStep and the bot's own pathTo calls)
    // goes through src/waterways.js pathToDryFirst, which keeps to a dry way on a
    // level with canal water whenever there is one, whatever avoidWater says. So the
    // --swim bot gives its game a pathTo that sets swimFree (the wrapper's opt-out)
    // for the length of the search: canal tiles stay walkable (the walkable filter
    // reads the tile, and this bot never sets avoidWater), and the search takes
    // the shortest way, wet or dry. The game itself is unchanged (bot-1).
    if (this.swim && !game.pathTo.swimBot) {
      const dryFirst = game.pathTo;
      game.pathTo = Object.assign(function pathToSwim(...args) {
        if (this.avoidWater || this.swimFree) return dryFirst.apply(this, args);
        this.swimFree = true;
        try { return dryFirst.apply(this, args); } finally { this.swimFree = false; }
      }, { swimBot: true });
    }
    // Round ten (water): explore, the sweep and travel ask before every canal trip
    // that could cost a flask (src/waterways.js). The bot says yes at once, as it
    // did to the old once-a-level question (which a first ask spent). It keeps dry
    // with spare flasks (avoidWater) unless it found no dry way on (swimDepth), so it
    // meets the question with one flask, or with more on a swimDepth level; explore's
    // swim rule applies whenever avoidWater is off, with no flask too.
    if (!game.exploreStep.swimYes) {
      for (const name of ['exploreStep', 'travelStep']) {
        const step = game[name];
        game[name] = Object.assign(function swimYes(...args) {
          const r = step.apply(this, args);
          return typeof r === 'string' && SWIM_ASK.test(r) ? step.apply(this, args) : r;
        }, { swimYes: true });
      }
    }
    // noFlash (--no-flash): never flash; the default bot flashes shy or shadow packs (flashPack).
    this.noFlash = !!opts.noFlash;
    // noLens (--no-lens): never buy a lens; the default bot buys and fits the verdant lens (trade).
    this.noLens = !!opts.noLens;
    // After the sweep, item 2: oldLens (--old-lens) buys only the verdant lens and
    // never uses the lens arts below; noRanged (--no-ranged) never keeps a launcher;
    // botLens (--bot-lens id) is the lens every bot wants (wantedLens).
    this.oldLens = !!opts.oldLens;
    this.noRanged = !!opts.noRanged;
    this.botLens = opts.botLens || null;
    // Calling mastery: the launchers the run started with (the Scout's sling), kept
    // below SHOT_MIN while no better one is carried (keptLauncher).
    this.startLaunchers = new Set((game.player?.inv || []).filter((it) => game.idef(it)?.launcher).map((it) => it.id));
    // ...and the unread scrolls it started with that the kit's card names (the
    // Scout's scroll of mapping): they count as their type (knownInv) and are never
    // read to learn what they are; a scroll the card does not name (a mod's) stays
    // unknown. Only on a fresh descent (turn 0), so a bot made for a game already
    // under way never takes a found scroll for one.
    const startCal = game.reg?.calling?.[game.s?.kit];
    const startDesc = loadoutsOf(startCal).find((l) => l.id === game.s?.loadout)?.desc || startCal?.desc || '';
    this.startScrolls = new Set(game.s && !game.s.turn ? (game.player?.inv || []).filter((it) => game.idef(it)?.kind === 'scroll' && !game.isKnown(it) && startDesc.includes(game.idef(it).name)).map((it) => it.id) : []);
    // Group 8: noRite (--no-rite) never pays for the rite of the chosen flame (pickRite).
    this.noRite = !!opts.noRite;
    // Magic and the Chapel, item 3: noBless (--no-bless) never buys a blessing (buyBlessing).
    this.noBless = !!opts.noBless;
    // Magic and the Chapel: noCast (--no-cast) never casts (castDefend, castAttack).
    this.noCast = !!opts.noCast;
    // dawn (--dawn): take THE DAWN ROAD at the stone and climb home (pickEnding, climb).
    this.dawn = !!opts.dawn;
    // Long game III, item 5: ride (--ride) rides the lamp line home and back down (rideHome, rideDown).
    this.ride = !!opts.ride;
    // The sweep, batch "Revisit": grind (--grind) climbs back up to grow stronger (grindStart).
    this.grind = !!opts.grind;
    this.grindTrip = null;
    // The bot scroll pass: oldScrolls (--old-scrolls) reads its scrolls as before
    // it (mapWhy, fightScroll, escapeLive, slipPays).
    this.oldScrolls = !!opts.oldScrolls;
    this.resting = false;
    this.notes = { trips: 0, recalls: 0, bought: 0, sold: 0, spent: 0, earned: 0, oilOut: 0, oilOutTurns: 0, mapsRead: 0, thrown: 0, quaffedUnknown: 0, readUnknown: 0, rests: 0, fled: 0, forcedExplore: 0, zapped: 0, banished: 0 };
    this.lastReason = '';
    this.chase = 0; this.calm = 0;
    this.mapped = new Set(); // depths read a scroll of magic mapping on (housekeeping)
    // The chase map (playerMap) reads that flag: work it out again now, or a game
    // just loaded (made before its bot) keeps a map from before the flag, and the
    // first turn plays differently from the same game never saved (test-smoke,
    // seed every-surf-2, a chasm by a Wickworks catwalk; variety sweep item 6).
    if (!game.avoidUmbral) { game.avoidUmbral = true; if (game.level && game.player && game.playerDistances) game.playerMap = game.playerDistances(game.level, game.player.x, game.player.y, game.passable()); }
  }

  log(...a) { if (this.trace) (this.logErr ? console.error : console.log)(`[t${this.g.s.turn} d${this.g.s.depth} hp${this.g.player.hp}/${this.g.player.maxHp} oil${Math.round(this.g.player.oil)}]`, ...a); }

  inv(type) { return this.g.player.inv.find((it) => it.type === type); }
  knownInv(type) { const it = this.inv(type); return it && (this.g.isKnown(it) || this.startScrolls?.has(it.id)) ? it : null; }
  countOil() { const it = this.inv('oil'); return it ? it.qty : 0; }
  // The bot scroll pass: the maps carried onto the depth it stands on (mapsIn,
  // for BOT_SCROLLS.mapFound), counted when it arrives. step() asks before any
  // early return, so nothing is picked up first.
  arrived() {
    const d = this.g.s.depth;
    if (this.mapsAt !== d) { this.mapsAt = d; this.mapsIn = this.inv('s_map')?.qty || 0; }
  }
  // Why read the known scroll of mapping `map` here (housekeeping), or null.
  // Never in Emberwell, on the Warden's depth or on the Dawn Road; only on a
  // level not mapped before (Bot.mapped, the sweep's B1) whose stairs down are
  // unseen. Levels are kept, so a trip back up to a level the bot left by its
  // stairs down (the stairs, most --grind trips) reads none: those stairs are
  // seen. A deep level left by recall, a fall or its stairs up before its stairs
  // down were seen is read on coming back if it was never mapped. 'deep':
  // from BOT_SCROLLS.mapDeep down. 'found': one picked up here (mapFound). 'oil':
  // less than mapOil oil carried, unless recall hums, is about to be read home,
  // or a --grind trip fetches oil its own way. --old-scrolls: on arriving
  // ('arrive', the sweep's rule).
  mapWhy(map) {
    const g = this.g, s = g.s, lv = g.level, p = g.player, d = s.depth, B = BOT_SCROLLS;
    if (d <= 0 || d >= MAX_DEPTH || this.mapped.has(d)) return null;
    if (this.oldScrolls) return 'arrive';
    if (g.onDawnRoad?.() || (lv.stairs && lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)])) return null;
    if (d >= B.mapDeep) return 'deep';
    if (B.mapFound && (map.qty || 1) > (this.mapsIn || 0)) return 'found';
    if (p.oil + OIL_FLASK * this.countOil() < B.mapOil && !s.recall && !this.grindTrip && !(d >= 2 && this.knownInv('s_recall') && this.wantHome())) return 'oil';
    return null;
  }
  // The bot scroll pass (BOT_SCROLLS.tidy): what an escape scroll is read at. Not
  // a thing fleeing (dread, the bell, its own fear): it leaves on its own. (A
  // sleeper is never a threat; a hooded thing beside the bot still sees it,
  // noticePlayer, so it counts.)
  escapeLive(adjacent) {
    if (this.oldScrolls || !BOT_SCROLLS.tidy) return adjacent;
    return adjacent.filter(({ m }) => !this.g.isFleeing(m));
  }
  // The bot scroll pass: slipping hops 3 to 7 tiles and the bot does not run, so
  // what was beside it is back in a turn or two. The hop pays only when that turn
  // has a use: a drink further down the emergency list that needs nothing beside
  // it (mossmilk while not mending, vigour, an unknown potion), or recall humming.
  slipPays() {
    const g = this.g, p = g.player;
    if (this.oldScrolls || !BOT_SCROLLS.tidy || g.s.recall) return true;
    return !!((this.knownInv('p_mossmilk') && !p.status.mending) || this.knownInv('p_vigor') || p.inv.some((it) => g.idef(it).kind === 'potion' && !g.isKnown(it)));
  }
  deadNote(id) { this.notes.deadRead = (this.notes.deadRead || 0) + 1; return this.brewNote(id); }

  // One decision. Returns false when the game is over.
  step() {
    const g = this.g, p = g.player;
    if (g.s.over) return false;
    this.arrived(); // the bot scroll pass: the maps carried in (mapWhy)
    this.tellCells = this.dangerCells(); // w2-tells: fresh every step, before any early return (group 5: and vents about to blast)
    if (g.s.pendingPerks) { this.pickPerk(); return true; }
    if (g.s.pendingChoice?.kind === 'gutter') { this.pickGutter(); return true; }
    if (g.s.pendingChoice?.kind === 'dawnstone') { this.pickEnding(); return true; } // group 7: END HERE
    if (g.s.pendingChoice?.kind === 'rite' || g.s.pendingChoice?.kind === 'epitaph' || g.s.pendingChoice?.kind === 'blessing') { g.declineChoice(); return true; } // group 8: never left open (pickRite answers its own)
    // The Remnants (group 9, item 4): the bot never trades. A bump at Open warned
    // us (no turn): wait a turn, so the next bump cannot be the attacking one.
    // (Sealed in by them, Bot.boxedIn bumps twice in one step on purpose.)
    if (g.s.pendingChoice?.kind === 'parley') { g.declineChoice(); this.notes.parley = (this.notes.parley || 0) + 1; return true; }
    if (g.interrupt === 'parley' || g.s.parleyWarn != null) { this.notes.remnantBlock = (this.notes.remnantBlock || 0) + 1; g.interrupt = null; return g.wait() || true; }
    if (g.s.pendingChoice?.kind === 'reliquary') { if (g.choose(0)) { this.notes.reliquaries = (this.notes.reliquaries || 0) + 1; this.log('reliquary'); } else g.declineChoice(); return true; } // Magic and the Chapel, item 4: always pray it open
    if (this.lampChoice()) return true; // w3-lamps
    if (g.s.pendingChoice?.lm) { this.lmChoice(); return true; } // r0-tools: the kiln and the bucket (--landmarks)
    if (g.s.pendingChoice) { this.pickBoon(); return true; }
    g.interrupt = null;
    if (g.s.depth === 0) return this.inTown();
    if (p.oil <= 0) this.notes.oilOutTurns++;
    if (!this.resting) this.tendDial();
    // --- w2-waterglass: keep out of the canals while carrying spare oil, unless there is no dry way on ---
    if (g.level.canals) {
      if (/^(travel:|no-stairs)/.test(this.lastReason)) this.swimDepth = g.s.depth;
      g.avoidWater = !this.swim && this.countOil() > 1 && this.swimDepth !== g.s.depth; // group 5: --swim takes the shortest way, wet or dry
      if (g.inCanal?.()) this.notes.swimTurns = (this.notes.swimTurns || 0) + 1; // decisions taken in a canal, either bot
    } else g.avoidWater = false;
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
    if (threats.length) this.threatSeen = { turn: g.s.turn, ids: threats.map((m) => m.id) }; // round ten (sim-39): relight's flicker test
    // Something we can't catch (kiting, fleeing): after a while, stop chasing and get on with it.
    const adj = threats.some((m) => cheb(m.x, m.y, p.x, p.y) <= 1);
    if (threats.length && !adj) { this.chase = (this.chase || 0) + 1; this.calm = 0; }
    else if (adj || ++this.calm > 20) this.chase = 0;
    if (this.dodgeTell()) return true; // w2-tells: out of a telegraphed blow first, even when giving up a chase
    if (this.leaveFire()) return true; // group 4: out of burning ground (src/surfaces.js)
    if (this.leaveIce()) return true; // group 4: off ice over a canal that is about to thaw (src/ice.js)
    if (this.kindleHold(threats)) return true; // r0-lamp: time a lamp's first light
    if (threats.length && this.chase > 30 && p.hp > p.maxHp * 0.5) {
      if (this.chase > 80) this.chase = 0;
      this.notes.gaveUpChase = (this.notes.gaveUpChase || 0) + 1;
      const flask = p.oil <= 0 && this.inv('oil'); // dark with a flask in the pack (a slinger kiting us): refill first
      if (flask) { this.log('refuel'); return g.useItem(flask.id); }
      return this.explore(true);
    }
    if (threats.length) {
      if (this.resting) { g.endRest(); this.resting = false; }
      return this.fight(threats);
    }
    if (this.ride && g.s.lampRide && cheb(p.x, p.y, g.s.lampRide.x, g.s.lampRide.y) <= 1) { this.log('hold the post'); return g.wait(); } // --ride
    if (this.resting) {
      const r = g.restStep();
      if (r !== null) { g.endRest(); this.resting = false; this.log('rest end', r); } else return true;
    }
    if (this.useLm && this.useLandmarks()) return true; // r0-tools: --landmarks
    if (this.prayCalm()) return true; // Magic and the Chapel, item 2: Hallow, Way, Ring, Still Flame
    if (this.relight()) return true; // w3-lamps
    if (this.drawKiln()) return true; // group 5: a Wickworks lamp kiln's oil
    if (this.housekeeping()) return true;
    if (this.lightVotive()) return true; // Magic and the Chapel, item 2: a wayside candle nearby (after housekeeping: refill first)
    if (this.seekReliquary()) return true; // Magic and the Chapel, item 4: a sealed reliquary seen, with the devotion to open it
    return this.explore();
  }

  // --- Magic and the Chapel, item 1: a Wickwright's spells (src/magic.js).
  // One attempt a turn in fight(): a refusal costs no turn and falls through.
  // Never below CAST_FLOOR oil after a cast, except Drink the Flame and Flicker.
  // castDefend runs before the emergency potions: Drink when burning or among
  // fires, Flicker away when nearly dead with no healing potion, Soot Veil when
  // low among a pack, Tallow-mend when hurt with nothing beside it, Wick-ward
  // when something is beside it. castAttack runs after the flash: Searing Glass
  // through two or more (or one thing of the dark), Ember-strew under a crowd
  // three to six tiles off, Ember Dart at the worst thing in reach.
  // The bot ignores Moth-lure: it needs a sneaking plan the bot lacks.
  castOk(id, x, y) {
    const g = this.g, def = g.spellDef?.(id);
    if (!def || this.noCast || g.magicSchool?.() !== def.school || g.castBlock(def)) return false;
    const F = g.spellPower();
    return !(def.check && def.check(g, def, x ?? g.player.x, y ?? g.player.y, F));
  }
  castNow(id, x, y, why = '') {
    const g = this.g;
    if (!g.cast(id, x, y)) return false;
    this.notes['cast_' + id] = (this.notes['cast_' + id] || 0) + 1;
    this.log('cast', id, why);
    return true;
  }
  castAfford(id, floor = CAST_FLOOR) { const g = this.g, def = g.spellDef(id); return g.player.oil - g.spellCost(def) >= floor; }
  castDefend(threats, near, adjacent, hpFrac) {
    const g = this.g, p = g.player;
    if (this.noCast || g.magicSchool?.() !== 'wick') return false;
    // Drink the Flame: burning, or three fires within reach, with room in the lantern.
    if (g.knowsWorking('drink')) {
      const def = g.spellDef('drink'), fires = SPELL_DRINK_CELLS(g, def).length;
      if ((p.status.burning || (fires >= 3 && p.oil < p.maxOil - def.perTile * 3)) && this.castOk('drink')) return this.castNow('drink', null, null, 'fires ' + fires);
    }
    // Flicker: nearly dead, something beside us, no potion of healing: the lit tile farthest from them.
    if (hpFrac < 0.25 && adjacent.length && !this.knownInv('p_heal') && g.knowsWorking('flicker') && this.castOk('flicker')) {
      const at = this.flickerSpot(threats);
      if (at && this.castNow('flicker', at[0], at[1], 'away')) { this.notes.fled++; return true; }
    }
    // Soot Veil: low, with two or more hunters (not great ones) within 4.
    if (hpFrac < 0.35 && g.knowsWorking('veil') && near.filter(({ m, d }) => d <= 4 && !g.mdef(m).boss).length >= 2 && this.castAfford('veil') && this.castOk('veil')) return this.castNow('veil', null, null, 'low');
    // Tallow-mend: hurt, nothing beside us.
    if (hpFrac < 0.45 && !adjacent.length && p.oil > MEND_BOT_OIL && g.knowsWorking('mend') && this.castAfford('mend') && this.castOk('mend')) return this.castNow('mend', null, null, 'hurt');
    // Wick-ward: something beside us and not at full health.
    if (adjacent.length && hpFrac < 0.8 && !p.status.warded && p.oil > WARD_BOT_OIL && g.knowsWorking('ward') && this.castAfford('ward') && this.castOk('ward')) return this.castNow('ward', null, null, 'adjacent');
    return false;
  }
  castAttack(threats, near, adjacent, totalDanger) {
    const g = this.g, p = g.player;
    if (this.noCast || g.magicSchool?.() !== 'wick') return false;
    const F = g.spellPower();
    // Searing Glass: two or more on the beam, or one thing of the dark.
    if (p.oil > SEAR_BOT_OIL && g.knowsWorking('sear') && this.castAfford('sear')) {
      const def = g.spellDef('sear'), R = g.spellRange(def, F);
      let best = null;
      for (const { m, d } of near) {
        if (d > R) continue;
        const z = g.spellPath(def, m.x, m.y, F), on = z.monsters.filter((x) => threats.includes(x));
        const score = on.length + (on.some((x) => g.darkThing?.(g.mdef(x)) && !g.mdef(x).noDazzle) ? 1 : 0);
        if (score >= 2 && (!best || score > best[2])) best = [m.x, m.y, score];
      }
      if (best && this.castOk('sear', best[0], best[1]) && this.castNow('sear', best[0], best[1], 'line ' + best[2])) return true;
    }
    // Ember-strew: two or more within 1 of a tile 3-6 off, with no fire beside us.
    if (threats.length >= 2 && g.knowsWorking('strew') && this.castAfford('strew') && !this.fireBeside()) {
      for (const { m, d } of near) {
        if (d < 3 || d > 6) continue;
        if (threats.filter((x) => cheb(x.x, x.y, m.x, m.y) <= 1).length < 2) continue;
        if (this.barrelNear([[m.x, m.y]])) continue; // item 5: no fire by a barrel
        if (this.castOk('strew', m.x, m.y) && this.castNow('strew', m.x, m.y, 'crowd')) return true;
      }
    }
    // Ember Dart: the worst thing in reach on a clear bolt.
    if (p.oil > EMBER_BOT_OIL && g.knowsWorking('ember') && this.castAfford('ember')) {
      const def = g.spellDef('ember'), R = g.spellRange(def, F);
      const list = near.filter(({ d }) => d <= R).sort((a, b) => this.danger(b.m) - this.danger(a.m));
      for (const { m } of list) {
        const z = g.spellPath(def, m.x, m.y, F);
        if (z.target !== m || g.mdef(m).reflect) continue;
        if (this.barrelNear([z.end])) continue; // item 5: no fire by a barrel; try the next thing
        if (this.castOk('ember', m.x, m.y) && this.castNow('ember', m.x, m.y, m.type)) return true;
        break;
      }
    }
    return false;
  }
  // --- Magic and the Chapel, item 2: a Votary's prayers (src/faith.js).
  // One attempt a turn; a refusal costs no turn and falls through. The bot
  // never shutters to pray (it takes the dark discount only when it is dark
  // anyway). prayDefend runs before the emergency potions: Vigil on the boss
  // level or when hurt in a big fight, Small Mercy when below half, Turn the
  // Dark against a hunting thing of the dark. prayAttack runs after the flash:
  // Rebuke at a thing of the dark or a dangerous foe, Bless the Blade before a
  // big melee. prayCalm, with nothing hunting it: Hallow the Lamp beside a dead
  // lamp, Candle's Way once a level from depth 3, a Hallowed Ring before
  // resting hurt, Still Flame when oil runs low.
  prayOk(id, x, y) {
    const g = this.g, def = g.spellDef?.(id);
    if (!def || this.noCast || g.magicSchool?.() !== 'candle' || !g.knowsWorking(id) || g.castBlock(def)) return false;
    return !(def.check && def.check(g, def, x ?? g.player.x, y ?? g.player.y, 0));
  }
  prayNow(id, x, y, why = '') {
    const g = this.g;
    if (!g.cast(id, x, y)) return false;
    this.notes['pray_' + id] = (this.notes['pray_' + id] || 0) + 1;
    this.log('pray', id, why);
    return true;
  }
  // Devotion left after a prayer of id: keep `keep` back for Mercy.
  praySpare(id, keep = 0) { const g = this.g; return g.devotion() - g.spellCost(g.spellDef(id)) >= keep; }
  // Item 5 (tuning): what the attack prayers and Turn the Dark keep back. Mercy's
  // 2, and from depth VIGIL_KEEP_DEPTH, once Vigil is known and not kept, Vigil's
  // cost as well, so the votary reaches the Warden with a vigil to pray.
  prayKeep() {
    const g = this.g, p = g.player;
    if (g.s.depth >= VIGIL_KEEP_DEPTH && g.knowsWorking('vigil') && !p.status.vigil) return 2 + g.spellCost(g.spellDef('vigil'));
    return 2;
  }
  prayDefend(threats, near, adjacent, hpFrac, totalDanger) {
    const g = this.g, p = g.player;
    if (this.noCast || g.magicSchool?.() !== 'candle') return false;
    // Vigil: on the boss level, or hurt in a big fight; not already kept.
    if (!p.status.vigil && (threats.some((m) => g.mdef(m).boss) || (hpFrac < 0.5 && totalDanger > 250)) && this.prayOk('vigil')) return this.prayNow('vigil', null, null, 'brink');
    // Small Mercy: below half health (before a potion), or poisoned and hurt.
    if ((hpFrac < 0.5 || (p.status.poison && hpFrac < 0.7)) && this.prayOk('mercy')) return this.prayNow('mercy', null, null, 'hurt');
    // Turn the Dark: a hunting thing of the dark within reach, not already afraid, and hurt or outnumbered.
    const dark = near.filter(({ m, d }) => d <= 6 && g.darkThing?.(g.mdef(m)) && !g.mdef(m).boss && !m.status.afraid && g.clearLine(p.x, p.y, m.x, m.y));
    if (dark.length && (hpFrac < 0.7 || dark.length >= 2) && this.praySpare('turn', this.prayKeep()) && this.prayOk('turn')) return this.prayNow('turn', null, null, 'dark ' + dark.length);
    return false;
  }
  prayAttack(threats, near, adjacent, totalDanger) {
    const g = this.g, p = g.player;
    if (this.noCast || g.magicSchool?.() !== 'candle') return false;
    // Bless the Blade: a big fight coming to blows.
    if (!p.status.hallowed && totalDanger > 150 && near[0]?.d <= 2 && this.praySpare('blade', this.prayKeep()) && this.prayOk('blade')) return this.prayNow('blade', null, null, 'danger ' + totalDanger);
    // Rebuke: the worst thing within reach, if it is of the dark or dangerous; keep prayKeep() back.
    if (g.knowsWorking('rebuke') && this.praySpare('rebuke', this.prayKeep())) {
      const def = g.spellDef('rebuke');
      const list = near.filter(({ d }) => d <= def.range).sort((a, b) => this.danger(b.m) - this.danger(a.m));
      for (const { m } of list) {
        if (!(g.darkThing?.(g.mdef(m)) || this.danger(m) > 40)) continue;
        if (g.spellPath(def, m.x, m.y, 0).target !== m) continue;
        if (this.prayOk('rebuke', m.x, m.y) && this.prayNow('rebuke', m.x, m.y, m.type)) return true;
        break;
      }
    }
    return false;
  }
  prayCalm() {
    const g = this.g, p = g.player, lv = g.level, s = g.s;
    if (this.noCast || g.magicSchool?.() !== 'candle' || !s.depth) return false;
    // Hallow the Lamp: beside a dead lamp, with devotion to spare.
    if (lv.lamp && !lv.lamp.lit && cheb(p.x, p.y, lv.lamp.x, lv.lamp.y) <= 1 && g.devotion() >= 8 && this.prayOk('hallow')) return this.prayNow('hallow', null, null, 'lamp');
    // Candle's Way: once a level from depth 3, with 8 devotion.
    if (s.depth >= 3 && this.wayDone !== s.depth && g.devotion() >= 8 && lv.stairs && !lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)]) {
      this.wayDone = s.depth;
      if (this.prayOk('way')) return this.prayNow('way', null, null, 'depth ' + s.depth);
    }
    // A Hallowed Ring before resting hurt.
    if (p.hp < p.maxHp * 0.6 && !g.inHallow(p.x, p.y) && g.devotion() >= RING_BOT_DEVOTION && this.prayOk('ring')) return this.prayNow('ring', null, null, 'rest');
    // Still Flame when oil runs low.
    if (p.oil < 300 && p.oil > 0 && !p.status.stillflame && g.devotion() >= 4 && this.prayOk('still')) return this.prayNow('still', null, null, 'oil ' + Math.round(p.oil));
    return false;
  }
  // Everyone: walk to a seen, unlit wayside candle within VOTIVE_STEPS steps
  // and light it (by walking into it). Gives up on a level when there is no way.
  lightVotive() {
    const g = this.g, p = g.player, lv = g.level, s = g.s;
    if (!lv.votives || this.votiveDone === s.depth) return false;
    const can = (!p.lantern && !p.noLantern && p.oil > VOTIVE_BOT_OIL) || p.inv.some((it) => it.type === 'tinder');
    if (!can || p.hp < p.maxHp * 0.5) return false;
    const todo = lv.votives.filter(([x, y]) => lv.tiles[idx(lv, x, y)] === T.VOTIVE && lv.seen[idx(lv, x, y)] && cheb(x, y, p.x, p.y) <= VOTIVE_STEPS);
    if (!todo.length) return false;
    for (const [x, y] of todo) {
      if (cheb(p.x, p.y, x, y) === 1 && (x === p.x || y === p.y)) {
        if (g.move(x - p.x, y - p.y)) { this.notes.votives = (this.notes.votives || 0) + 1; this.log('votive'); return true; }
      }
    }
    const goal = new Set(todo.flatMap(([x, y]) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => idx(lv, x + dx, y + dy))));
    if (this.votiveWait > s.turn) return false; // a long way round: look again in a few turns
    const path = g.pathTo((x, y) => goal.has(idx(lv, x, y)));
    if (!path || !path.length) { this.votiveDone = s.depth; return false; }
    if (path.length > VOTIVE_STEPS) { this.votiveWait = s.turn + 10; return false; }
    // Never more than VOTIVE_STEPS x 3 steps of detour a level (a path that keeps changing in the dark).
    if (this.votiveDepth !== s.depth) { this.votiveDepth = s.depth; this.votiveWalk = 0; }
    if (++this.votiveWalk > VOTIVE_STEPS * 3) { this.votiveDone = s.depth; return false; }
    this.log('to votive');
    return g.stepAlong(path) || ((this.votiveDone = s.depth), false);
  }
  // Everyone (item 4): walk to a seen, sealed reliquary within RELIQ_STEPS steps
  // when it holds the devotion to open it, and walk into it (the choice is then
  // answered in step()). At most RELIQ_STEPS x 3 steps a level; gives up when
  // there is no way.
  seekReliquary() {
    const g = this.g, p = g.player, lv = g.level, s = g.s;
    const r = lv.reliquary;
    if (!r || g.noChapel || this.reliqDone === s.depth || p.hp < p.maxHp * 0.5) return false;
    const [x, y] = r, i = idx(lv, x, y);
    if (lv.tiles[i] !== T.RELIQUARY || !lv.seen[i]) return false;
    if (g.devotion() < RELIQUARY.cost && g.faithRelicPool().length) return false;
    if (cheb(p.x, p.y, x, y) === 1 && (x === p.x || y === p.y)) {
      this.reliqDone = s.depth; // one try: the bump opens it, or a choice the step loop answers
      g.move(x - p.x, y - p.y);
      return true;
    }
    if (this.reliqWait > s.turn) return false;
    const goal = new Set([[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => idx(lv, x + dx, y + dy)));
    const path = g.pathTo((a, b) => goal.has(idx(lv, a, b)));
    if (!path || !path.length) { this.reliqDone = s.depth; return false; }
    if (path.length > RELIQ_STEPS) { this.reliqWait = s.turn + 10; return false; }
    if (this.reliqDepth !== s.depth) { this.reliqDepth = s.depth; this.reliqWalk = 0; }
    if (++this.reliqWalk > RELIQ_STEPS * 3) { this.reliqDone = s.depth; return false; }
    this.log('to reliquary');
    return g.stepAlong(path) || ((this.reliqDone = s.depth), false);
  }
  // Saint Ivo's Censer (item 4): swung when two or more things of the dark are
  // within 2, or one hunts us within 4 while we are below half health.
  swingCenser(near, hpFrac) {
    const g = this.g, it = this.inv('r_censer');
    if (!it || g.devotion() < g.faithNeed(g.idef(it), 'faith')) return false;
    const p = g.player;
    const dark = near.filter(({ m, d }) => d <= 4 && g.darkThing?.(g.mdef(m)) && g.clearLine(p.x, p.y, m.x, m.y));
    if (!(dark.filter(({ d }) => d <= 2).length >= 2 || (dark.length && hpFrac < 0.5))) return false;
    if (!g.useItem(it.id)) return false;
    this.notes.relicUse = (this.notes.relicUse || 0) + 1;
    this.log('censer', dark.length);
    return true;
  }
  // Magic and the Chapel, item 5 (tuning): an oil barrel within BARREL_BLAST.r +
  // SPELL_BARREL_GAP of any of these cells. The bot never sends fire (Ember Dart,
  // Ember-strew) that close to a barrel: a cellar vault of barrels went up round
  // it in about 7% of wickwright runs, mostly on depths 1-2.
  barrelNear(cells) {
    const g = this.g, lv = g.level, R = BARREL_BLAST.r + SPELL_BARREL_GAP;
    for (const [cx, cy] of cells) for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
      if (x >= 0 && y >= 0 && x < lv.w && y < lv.h && lv.tiles[idx(lv, x, y)] === T.BARREL) return true;
    }
    return false;
  }
  fireBeside() {
    const g = this.g, p = g.player;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g.surfaceAt(p.x + dx, p.y + dy) === 'fire') return true;
    return false;
  }
  // The lit tile Flicker could reach that is farthest from every threat (a few checked, best first).
  flickerSpot(threats) {
    const g = this.g, p = g.player, def = g.spellDef('flicker'), R = g.spellRange(def);
    const spots = [];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if ((!dx && !dy) || !g.walkableAt(x, y) || g.monsterAt(x, y) || !g.isLitAt(x, y)) continue;
      spots.push([x, y, Math.min(...threats.map((m) => cheb(m.x, m.y, x, y)))]);
    }
    spots.sort((a, b) => b[2] - a[2]);
    for (const [x, y, d] of spots.slice(0, 6)) if (d >= 2 && this.castOk('flicker', x, y)) return [x, y];
    return null;
  }

  // --- group 6: lantern arts. Flash when FLASH_PACK or more shy or shadow
  // things it can see stand within FLASH_NEAR tiles and in the flash's reach,
  // none of them already fleeing, with more than FLASH_BOT_OIL oil and the wick
  // ready. After the sweep, item 2: a fish-eye lens's extra reach counts in
  // FLASH_NEAR, and with a cinder lens (the flash scorches) or a smoked lens (it
  // dazes longer) LENS_PACK or more things of any kind within LENS_NEAR do too
  // (for the smoked lens, things it would daze that are not dazed already). ---
  flashPack(threats) {
    const g = this.g, p = g.player;
    if (this.noFlash || !g.flash || p.oil <= FLASH_BOT_OIL || g.flashReadyIn() > 0 || g.artBlock('A flash', this.oldLens ? FLASH.oil : g.flashCost())) return false;
    const reach = g.flashTargets(), st = this.oldLens ? {} : g.stats();
    const nearBy = FLASH_NEAR + Math.max(0, st.flashRadius || 0);
    const pack = threats.filter((m) => cheb(m.x, m.y, p.x, p.y) <= nearBy && g.flashBurns(g.mdef(m)) && !m.status.afraid && reach.includes(m));
    let why = 'flash';
    if (pack.length < FLASH_PACK) {
      const scorch = !this.oldLens && g.wornAll?.('flashScorch').length, daze = (st.flashDaze || 0) > 0;
      if (!scorch && !daze) return false;
      const crowd = reach.filter((m) => threats.includes(m) && cheb(m.x, m.y, p.x, p.y) <= LENS_NEAR && (scorch || (g.flashDaze(g.mdef(m)) > 0 && !m.status.dazzled)));
      if (crowd.length < LENS_PACK) return false;
      why = scorch ? 'flashScorch' : 'flashDaze';
    }
    if (!g.flash()) return false;
    this.notes.flashed = (this.notes.flashed || 0) + 1;
    if (why !== 'flash') this.notes[why] = (this.notes[why] || 0) + 1;
    this.log('flash', why, pack.length);
    return true;
  }
  // After the sweep, item 2: a Lance through a bullseye lens (marked longer and
  // cheaper: your blows land more often) or the burning-glass (what it touches
  // catches fire). The most dangerous thing 2 or more tiles off that the beam
  // reaches, not marked already (bullseye) or burning already (burning-glass, and
  // at least 8 health), with more than LANCE_BOT_OIL oil. Not when the beam would
  // light oil or grease beside the bot.
  lanceAt(near) {
    const g = this.g, p = g.player;
    if (this.oldLens || this.noLens || !g.lance) return false;
    const burn = !!g.wornWith?.('lanceBurn'), mark = (g.stats().lanceMark || 0) > 0;
    if ((!burn && !mark) || p.oil <= LANCE_BOT_OIL || g.artBlock('A lance', g.lanceCost())) return false;
    const reach = g.lanceRange();
    const cands = near.filter(({ m, d }) => d >= 2 && d <= reach && !g.mdef(m).townsfolk && !m.peaceful && (burn ? !m.status.burning && m.hp >= 8 : !m.status.marked && this.danger(m) >= DRAW_DANGER))
      .sort((a, b) => this.danger(b.m) - this.danger(a.m));
    for (const { m } of cands) {
      const z = g.lancePath(m.x, m.y);
      if (!z.monsters.includes(m)) continue;
      if (burn && z.path.some(([x, y]) => cheb(x, y, p.x, p.y) <= 1 && g.surfaceAt(x, y) && g.surfaceAt(x, y) !== 'fire' && g.flammable?.(g.surfaceAt(x, y)))) continue;
      if (!g.lance(m.x, m.y)) return false;
      this.notes.lanced = (this.notes.lanced || 0) + 1;
      this.log('lance', burn ? 'burn' : 'mark', m.type);
      return true;
    }
    return false;
  }
  // --- end group 6 ---

  // --- After the sweep, item 2: launchers (src/archery.js) ---
  // What one shot from launcher `it` is worth: its plain ammunition's dice plus
  // its shot bonus (and a known plus), by its accuracy, slowed by a reload. 0 for a hand weapon.
  shotScore(it) {
    const g = this.g, d = g.idef(it);
    if (!d?.launcher) return 0;
    const ammo = g.reg.item[AMMO_BASE[d.launcher]];
    const e = it.veiled ? 0 : it.ench || 0;
    return (avgDice(ammo?.dmg || '1d4') + (d.shotBonus || 0) + e) * (0.8 + (d.acc || 0) / 100) * (100 / (100 + (d.reload || 0)));
  }
  // The launcher the bot keeps: the best one it carries worth SHOT_MIN or more,
  // not one it knows is cursed (unless it is stuck in its hand already). Null with --no-ranged.
  keptLauncher() {
    const g = this.g;
    if (this.noRanged) return null;
    let best = null, bs = SHOT_MIN - 1e-9;
    for (const it of g.player.inv) {
      const d = g.idef(it);
      if (d.kind !== 'weapon' || !d.launcher) continue;
      if (it.cursed && !it.veiled && !g.isStuck(it)) continue;
      const sc = this.shotScore(it);
      if (sc > bs) { best = it; bs = sc; }
    }
    // Calling mastery: with none worth SHOT_MIN, the launcher the run started
    // with (the Scout's sling) is kept and shot, as a player would.
    if (!best && this.startLaunchers?.size) {
      for (const it of g.player.inv) {
        if (!this.startLaunchers.has(it.id) || (it.cursed && !it.veiled && !g.isStuck(it))) continue;
        const sc = this.shotScore(it);
        if (!best || sc > this.shotScore(best)) best = it;
      }
    }
    return best;
  }
  // The ammunition in the pack that launcher `bow` shoots.
  ammoOf(bow) {
    const g = this.g, kind = bow && g.idef(bow).launcher;
    return kind ? g.player.inv.filter((it) => g.idef(it).kind === 'ammo' && g.idef(it).ammo === kind) : [];
  }
  // Would a shot from (the player) with reach `range` fly clear to m? As shotPath
  // (src/archery.js), which needs the launcher in hand first.
  shotClear(m, range) {
    const g = this.g, p = g.player, lv = g.level;
    let last = null;
    for (const [x, y] of line(p.x, p.y, m.x, m.y)) {
      const t = tileAt(lv, x, y);
      if (dist(x, y, p.x, p.y) > range || !walkable(t) || t === T.DOOR || g.umbralBlocksShot?.(x, y)) break;
      last = [x, y];
      if (g.monsterAt(x, y)) break;
    }
    return !!last && last[0] === m.x && last[1] === m.y && (m.x !== p.x || m.y !== p.y);
  }
  // In a fight with nothing beside us: shoot the nearest thing in a clear line, or
  // draw the launcher (a turn) for one SHOOT_FROM or more tiles off that is worth it.
  // Glass-tipped arrows for a dangerous thing that is not dazed yet, tallow ones
  // for a tough one that is not burning, else the plain ones.
  shoot(near) {
    const g = this.g, p = g.player;
    const bow = this.keptLauncher();
    if (!bow) return false;
    const ammo = this.ammoOf(bow);
    if (!ammo.length) return false;
    const inHand = g.equipped('weapon') === bow;
    if (!inHand && g.isStuck(g.equipped('weapon'))) return false;
    const range = g.idef(bow).range ?? 8;
    for (const { m, d } of near) {
      if (d < 2 || d > range || g.mdef(m).townsfolk || m.peaceful || m.disguised) continue;
      if (!this.shotClear(m, range)) continue;
      if (!inHand) {
        if (d < SHOOT_FROM || this.danger(m) < DRAW_DANGER) continue;
        this.log('draw', bow.type, 'for', m.type);
        this.notes.drew = (this.notes.drew || 0) + 1;
        return g.toggleEquip(bow.id);
      }
      const big = DANGEROUS.has(m.type) || this.danger(m) > 60;
      const kind = (it) => g.idef(it);
      const pick = (big && !m.status.dazzled && g.flashDaze?.(g.mdef(m)) > 0 && ammo.find((it) => kind(it).dazzle))
        || (m.hp >= 10 && !m.status.burning && ammo.find((it) => kind(it).fire))
        || ammo.find((it) => !kind(it).dazzle && !kind(it).fire) || ammo[0];
      if (p.quiver !== pick.id) g.setQuiver(pick);
      if (!g.fireAt(m.x, m.y)) return false;
      this.notes.shots = (this.notes.shots || 0) + 1;
      this.log('shoot', pick.type, 'at', m.type);
      return true;
    }
    return false;
  }
  // Something is beside us and the launcher is in hand: take the best hand weapon back (a turn).
  handWeapon() {
    const g = this.g, w = g.equipped('weapon');
    if (!w || !g.idef(w).launcher || g.isStuck(w)) return false;
    let best = null, bs = -1;
    for (const it of g.player.inv) if (g.idef(it).kind === 'weapon' && !g.idef(it).launcher && !(it.cursed && !it.veiled) && this.wScore(it) > bs) { best = it; bs = this.wScore(it); }
    if (!best) return false;
    this.log('hand weapon', best.type);
    return g.toggleEquip(best.id);
  }
  // --- end item 2 ---

  // --- w3-lamps: relight a dead lamp it has seen, with a flask to spare (more than 2) and nothing in sight; never rides the line ---
  lampChoice() {
    const g = this.g, c = g.s.pendingChoice;
    if (!c || !['lamp', 'lampline', 'lamphome', 'lampkept'].includes(c.kind)) return false;
    const at = (id) => c.options.findIndex((o) => o.id === id);
    // --grind: on the way up, the hop it walked to the post for (grindToPost).
    // (A kept lamp's post, group 10, lists the hops after its ride home too.)
    const post = c.kind === 'lamphome' || c.kind === 'lampkept';
    const hop = post && this.grindTrip?.hop != null ? c.options.findIndex((o) => o.id === `hop:${this.grindTrip.hop}`) : -1;
    if (hop >= 0) { g.choose(hop); return true; }
    // --grind, short of oil (GRIND.supply): the free ride home, then the town post back down.
    const T = this.grindTrip;
    const pick = post && T?.phase === 'supply' ? c.options.findIndex((o) => o.id === 'home')
      : c.kind === 'lampline' && T?.lineTo != null ? c.options.findIndex((o) => o.id === String(T.lineTo)) : -1;
    if (pick >= 0) { g.choose(pick); return true; }
    if (c.kind === 'lamp' && ['blessed', 'flask', 'coax'].includes(c.options[0]?.id)) g.choose(0); // the Lit Path first (item 3)
    // Long game III, item 5: a kept lamp is topped up from a flask (relight), or ridden home from (--ride).
    else if (c.kind === 'lampkept' && this.tendWant && at('flask') >= 0) g.choose(at('flask'));
    else if (c.kind === 'lampkept' && this.rideWant && at('home') >= 0) g.choose(at('home'));
    else if (c.kind === 'lamphome' && this.rideWant) g.choose(0);
    else if (c.kind === 'lampline' && this.rideTo != null && at(String(this.rideTo)) >= 0) g.choose(at(String(this.rideTo)));
    else g.declineChoice();
    return true;
  }
  relight() {
    const g = this.g, p = g.player, lv = g.level, s = g.s, l = lv.lamp;
    if (s.kindle) { if (cheb(p.x, p.y, s.kindle.x, s.kindle.y) <= 1) { this.log('coax lamp'); return g.wait(); } return false; }
    // Long game III, item 5: a kept lamp this descent has not claimed is topped up
    // (a flask, under the same conditions as a relight), or the bot's Warden would
    // be thicker for every lamp the lamplighters kept. --grind: GRIND.light flasks.
    const kept = !!(l && l.lit && g.keptUnclaimed?.()), need = this.grind ? GRIND.light : 3;
    if (!l || (l.lit && !kept) || this.lampSkip === s.depth || !lv.seen[idx(lv, l.x, l.y)]) return false;
    if (kept && this.countOil() < need) return false;
    if (!kept && !l.paid && this.countOil() < need && !g.blessLampReady?.()) return false; // the Lit Path needs no flask
    if (p.hp < p.maxHp * 0.7) return false;
    // Magic and the Chapel, item 5 (sim-297): something in sight stops the walk to
    // the lamp; after that, wait LAMP_BAIL_TURNS before walking there again, or a
    // thing seen from one tile and not the next makes the bot step to and fro.
    // After LAMP_BAIL_MAX such stops on a level, it leaves the lamp for this level.
    // Bot rule (the sweep's P2, merge review): a timid or keep-away thing more than
    // 2 tiles off (g.keepsAway, as dangers() reads it) never comes, so it does not stop the walk.
    // Round ten (sim-39): a threat seen on the last two steps that is still alive and now out of
    // sight (seen from one tile, not the next) counts as in sight, or the bot steps to and fro.
    const flicker = this.threatSeen && this.threatSeen.turn >= s.turn - 2 && s.monsters.some((m) => m.hp > 0 && this.threatSeen.ids.includes(m.id) && !g.canSee(m));
    if (flicker || g.visibleMonsters().some((m) => !g.harmless(m) && !(dist(m.x, m.y, p.x, p.y) > 2 && g.keepsAway(m)))) {
      if (this.lampBail !== s.turn - 1) { if (this.lampBailDepth !== s.depth) { this.lampBailDepth = s.depth; this.lampBails = 0; } if (++this.lampBails >= LAMP_BAIL_MAX) this.lampSkip = s.depth; }
      this.lampBail = s.turn; return false;
    }
    if (this.lampBail != null && s.turn - this.lampBail < LAMP_BAIL_TURNS && cheb(p.x, p.y, l.x, l.y) > 1) return false;
    if (cheb(p.x, p.y, l.x, l.y) === 1) {
      g.interact();
      if (g.s.pendingChoice?.kind === 'lampkept') {
        this.tendWant = true;
        try { this.lampChoice(); } finally { this.tendWant = false; }
        if (s.lamps?.[s.depth]) this.notes.topUps = (this.notes.topUps || 0) + 1;
        this.lampSkip = s.depth;
        return true;
      }
      if (g.s.pendingChoice?.kind === 'lamp') { this.notes.relit = (this.notes.relit || 0) + 1; this.lampChoice(); }
      if (!g.s.kindle) this.lampSkip = s.depth;
      return true;
    }
    const path = g.pathTo((x, y) => cheb(x, y, l.x, l.y) === 1, 200);
    // A kept lamp's ring is seen from afar, before the way there is known: try again later.
    if (!path || !path.length) { if (!kept) this.lampSkip = s.depth; return false; }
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

  // --- r0-tools: landmarks (--landmarks only; the default bot ignores them) ---
  // What the bot does with each landmark, and why:
  //   Great Kiln        pours its weapon with the best other blade it carries
  //   Root Throne       sits when below 60% health and nothing is in sight
  //   Last Cask         draws its one cup when healthy and alone (a potion, or vinegar)
  //   Lock-gate Three   pulls the lever once for the loot in the canal bed
  //   Old Cistern       pulls the lever once for the loot, standing outside the room it floods
  //   First Dawn        stands in the window's light until it shows the level
  //   Bellows Gallery   pulls the lever when foes stand in the blast and it does not
  //   braziers          tips one onto foes worth it, if no barrel would go up beside it
  //   oil barrels       throws fire at a foe beside a barrel, from outside the blast
  // It never rings the Drowned Belfry (it calls the whole level), never uses the
  // well bucket (it does not plan trips home), never jumps at Saint Ivo's Steps,
  // and never shoves a barrel (pathing goes round them; a shove only moves one).
  lmMarks(lm, ch) { return Object.entries(lm.marks || {}).filter(([, c]) => c === ch).map(([k]) => k.split(',').map(Number)); }
  // Goal test for using a mark the way landmarkInteract allows: stand on it, or beside it when it is not floor.
  lmReach(cells, avoid = null) {
    const g = this.g;
    return (x, y) => !(avoid && avoid(x, y)) && cells.some(([mx, my]) => (mx === x && my === y) || (cheb(mx, my, x, y) === 1 && !g.walkableAt(mx, my)));
  }
  // What to go and do on this level, or null: { goal(x, y), act: 'interact' | 'wait', why }.
  lmWant() {
    const g = this.g, p = g.player, h = g.landmarkHere?.();
    if (!h || !h.lm.found) return null;
    const { lm, def } = h, st = lm.state || {};
    const reach = (ch, avoid) => { const c = this.lmMarks(lm, ch); return c.length ? this.lmReach(c, avoid) : null; };
    let goal = null, act = 'interact';
    if (def.id === 'great_kiln' && !g.lmSpent(lm) && g.lmKilnOptions()?.list?.length) goal = reach('K');
    else if (def.id === 'root_throne' && !st.sat && p.hp < p.maxHp * 0.6) { const t = this.lmMarks(lm, 't'); goal = t.length ? (x, y) => t.some(([a, b]) => a === x && b === y) : null; }
    else if (def.id === 'last_cask' && !st.drawn && p.hp >= p.maxHp * 0.5 && !p.status.confused) goal = reach('c');
    else if (def.id === 'lock_gate' && !st.bed && !st.drainUntil) goal = reach('⌐');
    else if (def.id === 'old_cistern' && !st.bed && !st.flooded) goal = reach('⌐', (x, y) => g.zoneHas(lm, 'room', x, y));
    else if (def.id === 'first_dawn' && !st.dawn && lm.zones?.dawn?.length) { goal = (x, y) => g.zoneHas(lm, 'dawn', x, y); act = 'wait'; }
    return goal ? { goal, act, why: def.id } : null;
  }
  useLandmarks() {
    const g = this.g, p = g.player, s = g.s;
    if (this.lmSkip === s.depth) return false;
    if (s.kindle) return false; // r0-merge: never walk off a lamp mid-kindle (stepping away puts it out)
    if (g.visibleMonsters().some((m) => !g.harmless(m) && !m.asleep)) return false;
    const want = this.lmWant();
    if (!want) return false;
    // Give up on this level's landmark after a while (an unreachable lever, a loop).
    this.lmSteps = this.lmDepth === s.depth ? (this.lmSteps || 0) + 1 : 1;
    this.lmDepth = s.depth;
    if (this.lmSteps > 300) { this.lmSkip = s.depth; return false; }
    if (want.goal(p.x, p.y)) {
      this.notes.landmarks = (this.notes.landmarks || 0) + 1;
      this.notes['lm_' + want.why] = (this.notes['lm_' + want.why] || 0) + 1;
      this.log('landmark', want.why);
      if (want.act === 'wait') return g.wait();
      if (!g.interact()) { this.lmSkip = s.depth; return false; }
      return true;
    }
    const path = g.pathTo(want.goal, 300);
    if (!path || !path.length) { this.lmSkip = s.depth; return false; }
    this.log('to landmark', want.why);
    return g.stepAlong(path) || ((this.lmSkip = s.depth), false);
  }
  // The kiln: the other blade that pours best. The bucket: walk away.
  lmChoice() {
    const g = this.g, c = g.s.pendingChoice, p = g.player;
    if (c.kind === 'lm-kiln') {
      const hand = p.inv.find((it) => it.id === p.equip.weapon);
      const worth = (o) => { const it = p.inv.find((x) => x.id === o.id); if (!hand || !it) return -1; const r = g.kilnResult(hand, it); return (g.reg.item[r.type]?.value || 0) + 40 * (r.ench || 0) + (r.affix ? 50 : 0); };
      const best = c.options.map((o, i) => [worth(o), i]).sort((a, b) => b[0] - a[0])[0];
      if (best && best[0] >= 0 && g.choose(best[1])) { this.notes.kiln = (this.notes.kiln || 0) + 1; return; }
    }
    g.declineChoice();
  }
  // In a fight: the bellows, a brazier, a barrel. True if it acted.
  landmarkFight(threats, near) {
    const g = this.g, p = g.player, lv = g.level, s = g.s;
    const foes = threats.filter((m) => !g.harmless(m));
    const worth = (list) => list.length >= 2 || list.reduce((a, m) => a + this.danger(m), 0) >= 40;
    const barrelsNear = (x, y, r) => { const out = []; for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (xx >= 0 && yy >= 0 && xx < lv.w && yy < lv.h && lv.tiles[idx(lv, xx, yy)] === T.BARREL) out.push([xx, yy]); return out; };
    const R = BARREL_BLAST.r;
    // The Bellows Gallery's lever, with foes in the blast and us out of it.
    const h = g.landmarkHere?.();
    if (h?.def.id === 'bellows_gallery' && !h.lm.state?.spent) {
      const zone = h.lm.zones?.blast || [];
      const inZone = (a) => zone.some(([x, y]) => a.x === x && a.y === y);
      const lever = this.lmMarks(h.lm, '⌐');
      if (!inZone(p) && lever.length && this.lmReach(lever)(p.x, p.y) && worth(foes.filter(inZone))) {
        this.notes.bellows = (this.notes.bellows || 0) + 1; this.log('bellows');
        if (g.interact()) return true;
      }
    }
    // A brazier beside us whose coals would land on foes worth it.
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const bx = p.x + dx, by = p.y + dy;
      if ((!dx && !dy) || bx < 0 || by < 0 || bx >= lv.w || by >= lv.h || lv.tiles[idx(lv, bx, by)] !== T.BRAZIER) continue;
      const cells = g.brazierSpill(bx, by, dx, dy);
      const hit = foes.filter((m) => cells.some(([x, y]) => m.x === x && m.y === y));
      if (!hit.length || !worth(hit)) continue;
      if (cells.some(([x, y]) => barrelsNear(x, y, 1).some(([bx2, by2]) => cheb(bx2, by2, p.x, p.y) <= R + 1))) continue; // a barrel would go up beside us
      this.notes.braziers = (this.notes.braziers || 0) + 1; this.log('tip brazier');
      g.move(dx, dy); // the first push only rocks it (s.brazierWarn); the next one tips it
      return true;
    }
    // Fire at a foe standing by a barrel, with every barrel that could catch well away from us.
    const fire = this.knownInv('p_fire') || this.inv('oil');
    if (fire && near.length) {
      for (const { m, d } of near) {
        if (d < 3 || d > 6 || !worth([m])) continue;
        const kegs = barrelsNear(m.x, m.y, 2);
        if (!kegs.length) continue;
        // The chain: barrels within the blast of those, and so on, a few rings out.
        if (barrelsNear(m.x, m.y, 2 + 2 * R).some(([x, y]) => cheb(x, y, p.x, p.y) <= R + 1)) continue;
        const path = g.throwPath(m.x, m.y);
        const end = path[path.length - 1];
        if (!end || end[0] !== m.x || end[1] !== m.y) continue;
        this.notes.barrels = (this.notes.barrels || 0) + 1; this.log('fire at barrel by', m.type);
        return g.throwItem(fire.id, m.x, m.y);
      }
    }
    return false;
  }
  // --- end r0-tools ---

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
      const it = d.heirloom.item, kind = g.reg.item[it.type]?.kind, cur = kind && this.weakestWorn(kind);
      if (!cur || g.itemValue(it) > g.itemValue(cur)) pick = 'heir';
    }
    if (pick === 'tend' && p.oil < 50 + 100) { g.declineChoice(); this.notes.gutterLeft = (this.notes.gutterLeft || 0) + 1; return; }
    this.notes['gutter_' + pick] = (this.notes['gutter_' + pick] || 0) + 1;
    this.log('gutter', pick);
    g.choose(ids.indexOf(pick));
  }
  // --- end w1-chronicle ---

  // Shrine altars: patch up if hurt, otherwise make the weapon better.
  // --- group 7: the Dawnstone's endings. The default bot takes END HERE (the
  // headline win); declineChoice takes it too if choose() ever fails. ---
  pickEnding() {
    const g = this.g, c = g.s.pendingChoice;
    const road = this.dawn ? c.options.findIndex((o) => o.id === 'road') : -1;
    const i = road >= 0 ? road : Math.max(0, c.options.findIndex((o) => o.id === 'end'));
    this.log('ending', c.options[i]?.id);
    if (!g.choose(i)) g.declineChoice();
  }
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
    if (this.castDefend(threats, near, adjacent, hpFrac)) return true; // Magic and the Chapel: a wickwright's spells
    if (this.prayDefend(threats, near, adjacent, hpFrac, totalDanger)) return true; // Magic and the Chapel: a votary's prayers
    if (this.swingCenser(near, hpFrac)) return true; // Magic and the Chapel, item 4: the censer among things of the dark
    // Emergency: low health.
    if (hpFrac < 0.35 || (p.hp < 10 && adjacent.length) || lethal) {
      const heal = this.knownInv('p_heal');
      if (heal) { this.log('quaff heal'); return g.useItem(heal.id); }
      if (hpFrac < STAIR_ESCAPE.hp && this.stairEscape(near)) return true; // the sweep (B4)
      if (hpFrac < 0.2 && adjacent.length && this.umbralEscape()) return true; // w2-umbral
      // Banish the worst thing next to us before running away ourselves.
      if (adjacent.length) {
        const worst = adjacent.slice().sort((a, b) => this.danger(b.m) - this.danger(a.m))[0].m;
        if (!g.mdef(worst).boss && this.zapWith('w_tele', worst)) { this.notes.banished++; return true; }
      }
      if (adjacent.length && adjacent.some(({ m }) => !g.mdef(m).boss) && this.ringBell()) return true;
      // The sweep (B1): a known teleport only when it pays, below 30% (the stairs, a bell or a wand come first).
      const live = this.escapeLive(adjacent); // the bot scroll pass: and not at what flees
      const tele = this.knownInv('s_teleport');
      if (tele && live.length && hpFrac < 0.3) { this.log('teleport'); this.notes.fled++; return g.useItem(tele.id); }
      const fear = this.knownInv('s_fear');
      if (fear && live.length) return g.useItem(fear.id);
      // Variety sweep item 3: the spell scrolls. The undertow throws back what is beside us,
      // lampblack hoods everything in sight (not the blind, not the great ones).
      const tow = this.knownInv('s_undertow');
      if (tow && live.some(({ m }) => !g.mdef(m).boss && !g.mdef(m).steady)) { this.notes.spells = (this.notes.spells || 0) + 1; return g.useItem(tow.id); }
      const black = this.knownInv('s_lampblack');
      if (black && live.some(({ m }) => !g.mdef(m).boss && g.mdef(m).photic !== 'blind' && (this.oldScrolls || !BOT_SCROLLS.tidy || !m.status.hooded))) { this.notes.spells = (this.notes.spells || 0) + 1; return g.useItem(black.id); }
      // Variety sweep item 6: a lullaby sends what is beside us to sleep; slipping
      // hops us a few tiles clear; mossmilk heals over the next turns.
      const lull = this.knownInv('s_lullaby');
      if (lull && live.some(({ m }) => !g.mdef(m).boss)) { this.brewNote('s_lullaby'); return g.useItem(lull.id); }
      const slip = this.knownInv('s_slip');
      if (slip && live.length && this.slipPays()) { this.brewNote('s_slip'); this.notes.fled++; return g.useItem(slip.id); }
      const moss = this.knownInv('p_mossmilk');
      if (moss && !p.status.mending) { this.brewNote('p_mossmilk'); return g.useItem(moss.id); }
      const vig = this.knownInv('p_vigor');
      if (vig) return g.useItem(vig.id);
      // Gamble on an unknown potion: healing is the most common.
      const unk = p.inv.find((it) => g.idef(it).kind === 'potion' && !g.isKnown(it));
      if (unk) { this.notes.quaffedUnknown++; this.log('gamble potion'); return g.useItem(unk.id); }
      const unks = p.inv.find((it) => g.idef(it).kind === 'scroll' && !g.isKnown(it) && !this.startScrolls.has(it.id));
      if (unks && adjacent.length) { this.notes.readUnknown++; return g.useItem(unks.id); }
    }

    if (this.flashPack(threats)) return true; // group 6: lantern arts
    if (this.castAttack(threats, near, adjacent, totalDanger)) return true; // Magic and the Chapel
    if (this.prayAttack(threats, near, adjacent, totalDanger)) return true; // Magic and the Chapel, item 2

    // Big fights: buffs and area attacks. The bell scatters a crowd.
    if ((totalDanger > 350 || adjacent.length >= 3) && hpFrac < 0.7 && this.ringBell()) return true;
    if (totalDanger > 250 || threats.length >= 3) {
      const storm = this.knownInv('s_lightning');
      if (storm && threats.length >= 2 && !this.shockBack(g.visibleMonsters())) return g.useItem(storm.id);
      if (this.fightScroll(threats, adjacent)) return true; // the bot scroll pass: binding, kindling
      const frost = this.knownInv('s_hoarfrost'); // variety sweep item 3: everything within 3
      if (frost && near.filter(({ d }) => d <= 3).length >= 2 && !p.swim) { this.notes.spells = (this.notes.spells || 0) + 1; return g.useItem(frost.id); }
      const haste = this.knownInv('p_haste');
      if (haste && !p.status.haste && near[0].d <= 3) return g.useItem(haste.id);
      // Variety sweep item 6: bell-bronze and kiln-heart before the blows land; the lamplit eye marks them all.
      for (const [id, st] of [['p_bronze', 'bronzed'], ['p_kiln', 'kilnheart']]) {
        const it = this.knownInv(id);
        if (it && !p.status[st] && near[0].d <= 3) { this.brewNote(id); return g.useItem(it.id); }
      }
      const eye = this.knownInv('s_eye');
      if (eye && threats.filter((m) => !m.status.marked).length >= 2) { this.brewNote('s_eye'); return g.useItem(eye.id); }
    }
    // The bot scroll pass (BOT_SCROLLS.eyeBoss): the lamplit eye marks a great one too, for a long fight.
    const eyeB = !this.oldScrolls && BOT_SCROLLS.eyeBoss && this.knownInv('s_eye');
    if (eyeB && threats.some((m) => g.mdef(m).boss && !m.status.marked && cheb(m.x, m.y, p.x, p.y) <= 6)) { this.brewNote('s_eye'); return g.useItem(eyeB.id); }
    // False dawn: free light against shy and shadow things in sight.
    const dawn = this.knownInv('s_dawn');
    if (dawn && threats.some((m) => g.flashBurns?.(g.mdef(m)) && cheb(m.x, m.y, p.x, p.y) <= 6)) { this.brewNote('s_dawn'); return g.useItem(dawn.id); }

    if (this.useLm && this.landmarkFight(threats, near)) return true; // r0-tools: --landmarks
    // Wands first: they don't run out of a stack we need for light or healing.
    if (this.zapAt(near, totalDanger, hpFrac)) return true;

    // Throw something nasty at a dangerous monster that is not yet adjacent.
    if (!adjacent.length || adjacent.every(({ m }) => this.danger(m) < 40)) {
      const tgt = near.filter(({ d }) => d >= 2 && d <= 6).sort((a, b) => this.danger(b.m) - this.danger(a.m))[0];
      if (tgt && this.throwAt(tgt.m, totalDanger)) return true;
    }
    // After the sweep, item 2: a Lance through a bullseye lens or the burning-glass,
    // then the launcher, while nothing is beside us.
    if (!adjacent.length && this.lanceAt(near)) return true;
    if (!adjacent.length && this.shoot(near)) return true;

    // Melee whatever is adjacent (weakest first, so packs thin out).
    if (adjacent.length) {
      if (this.handWeapon()) return true; // item 2: the launcher away first
      this.waitedFor = null; this.waited = 0;
      adjacent.sort((a, b) => a.m.hp - b.m.hp);
      const m = adjacent[0].m;
      return g.move(m.x - p.x, m.y - p.y);
    }
    // Approach the nearest threat, unless it is fleeing/out of reach: then carry on exploring.
    // Let monsters come to us if they are hunting and close: we get the first swing.
    const tgt = near[0].m;
    const st = g.describeMonster(tgt).state;
    // r0-merge: but not for ever. A hunter that cannot reach us (a land-bound
    // jelly on the quay while we tread water) never comes: after WAIT_FOR_MAX
    // turns of waiting for the same one, go to it or get on with the level.
    // Group 4 (weapon arts): with a lamphook, strike it at two tiles and pull it in.
    if (near[0].d === 2 && g.hookReach?.() && g.hookPath(tgt.x, tgt.y).target === tgt && !g.mdef(tgt).townsfolk && g.hookAt(tgt.x, tgt.y)) {
      this.notes.hooked = (this.notes.hooked || 0) + 1;
      return true;
    }
    if (st === 'hunting you' && near[0].d <= 2 && !g.mdef(tgt).ranged) {
      this.waited = this.waitedFor === tgt ? this.waited + 1 : 1;
      this.waitedFor = tgt;
      if (this.waited <= WAIT_FOR_MAX) return g.wait();
      this.notes.gaveUpWaiting = (this.notes.gaveUpWaiting || 0) + 1;
    }
    for (const { m } of near) {
      const path = g.pathTo((x, y) => cheb(x, y, m.x, m.y) <= 1);
      if (path && this.tellCells?.has(idx(g.level, path[0][0], path[0][1]))) return g.wait(); // w2-tells: don't walk into a blow
      if (path && g.surfaceAt(path[0][0], path[0][1]) === 'fire' && g.surfaceAt(p.x, p.y) !== 'fire') return g.wait(); // group 4: let it come through the fire
      if (path && g.stepAlong(path)) return true;
    }
    if (this.boxedIn()) return true; // the sweep (B9): stuck seed sim-277; merge review: sim-284
    return this.explore(true);
  }

  // The sweep (B9; stuck seed sim-277, --calling veteran): boxed into a dead end by
  // the Remnants at peace, with hunters held behind them, nobody could reach anybody
  // and the bot waited for ever in the dark. With one of them beside us and no way to
  // either stairs, read a known scroll of recall (else teleport) instead of waiting.
  // Merge review (stuck seed sim-284, Bellwater): a teleport set the bot down in a
  // corner of the punt-folk's hold, and while it rested there three of them shifted
  // into the cells beside it. A member beside you never moves (remnantIdle), so the
  // corner was sealed for good, with no scroll to read. Sealed in (not even a way
  // past the hunters to either stairs or the unexplored: our own bfs, the people as
  // walls) with no scroll, after BOXED_WAIT turns in that spot it does what a player
  // can: bumps the weakest one beside it twice (the first bump only warns, the
  // second attacks and that whole people turns on us) and fights its way out. Not
  // at Wick or darker, where a bump only talks. explore() asks too, before it waits
  // for want of a way on, so it is not only with a hunter in sight.
  boxedIn() {
    const g = this.g, p = g.player, lv = g.level;
    if (g.s.depth <= 0 || g.onDawnRoad?.()) return false;
    const calm = g.s.monsters.filter((m) => m.peaceful && m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= 1);
    if (!calm.length) return false;
    if ([lv.stairs, lv.start].some((st) => st && g.pathTo((x, y) => x === st.x && y === st.y))) return false;
    if (g.s.recall) return g.wait(); // already read: wait for it
    const esc = this.knownInv('s_recall') || this.knownInv('s_teleport');
    if (esc) {
      this.notes.boxedIn = (this.notes.boxedIn || 0) + 1; this.log(`boxed in: ${esc.type}`);
      return g.useItem(esc.id);
    }
    const stairs = (x, y) => [lv.stairs, lv.start].some((st) => st && x === st.x && y === st.y), out = this.frontierGoal();
    if (g.canParley() || this.bfs((x, y, i) => stairs(x, y) || out(x, y, i), false)) return false;
    const key = `${g.s.depth}:${p.x},${p.y}`, B = this.boxed;
    if (!B || B.key !== key || g.s.turn - B.last > BOXED_WAIT) this.boxed = { key, since: g.s.turn, last: g.s.turn };
    else B.last = g.s.turn;
    if (g.s.turn - this.boxed.since < BOXED_WAIT) return false;
    const m = calm.sort((a, b) => a.hp - b.hp)[0], dx = m.x - p.x, dy = m.y - p.y;
    // Merge review (sim-284, second look): only a bump that turned them counts and
    // ends the wait. Confused, either bump can be a stumble instead (a turn goes,
    // the warning with it, nobody angered): the hold stands, and the next turn
    // tries again rather than waiting BOXED_WAIT afresh (moved by the stumble, it
    // goes with us: still the same seal).
    const depth = g.s.depth;
    const fought = () => {
      if (m.peaceful) { if (this.boxed && g.s.depth === depth) this.boxed.key = `${depth}:${p.x},${p.y}`; return; }
      this.notes.boxedFight = (this.notes.boxedFight || 0) + 1; this.log(`boxed in: fight out past ${m.type}`);
      this.boxed = null;
    };
    if (g.move(dx, dy)) { fought(); return true; } // a turn went (a stumble): no warning to follow up
    if (g.s.parleyWarn !== m.id) return false;
    const hit = g.move(dx, dy); // the second bump attacks (unless it is a stumble)
    g.interrupt = null; // not step()'s wait after a warning: the fight is on (or the warning went with the turn)
    fought();
    return hit;
  }

  // The sweep (B4): low, no healing potion, and stairs (either way) within
  // STAIR_ESCAPE.steps that are nearer than the nearest hunter: take them. What
  // is beside us when we go follows (src/stairs.js); the rest forgets us, so we
  // rest on the other side, and the usual rules bring us back down. Not on the
  // Dawn Road (its own rules) or the last level.
  stairEscape(near) {
    const g = this.g, p = g.player, lv = g.level;
    // Not with the old free stairs (--tune STAIRS.turn=0): it would hop back and forth for ever.
    if (!STAIRS.turn || g.onDawnRoad?.() || g.s.depth <= 0 || g.s.depth >= MAX_DEPTH) return false;
    const hunters = near.filter(({ m }) => m.hunting);
    const closest = hunters.length ? Math.min(...hunters.map(({ d }) => d)) : 99;
    if (closest <= 1) return false;
    const ups = lv.start && tileAt(lv, lv.start.x, lv.start.y) === T.UPSTAIRS ? [lv.start] : [];
    const goals = [...(lv.stairs ? [lv.stairs] : []), ...ups].filter((st) => g.level.seen[idx(lv, st.x, st.y)]);
    for (const st of goals) {
      if (p.x === st.x && p.y === st.y) {
        this.notes.stairEscape = (this.notes.stairEscape || 0) + 1; this.log('stair escape');
        return tileAt(lv, st.x, st.y) === T.UPSTAIRS ? g.ascend() : g.descend();
      }
    }
    let best = null;
    for (const st of goals) {
      const path = g.pathTo((x, y) => x === st.x && y === st.y, STAIR_ESCAPE.steps + 2);
      if (path && path.length <= STAIR_ESCAPE.steps && path.length < closest && (!best || path.length < best.length)) best = path;
    }
    return !!best && g.stepAlong(best);
  }

  // The bot scroll pass (BOT_SCROLLS.dead), in a big fight: binding slows every
  // threat in sight, read at two or more not yet slowed (not the great ones);
  // kindling burns everything within 2, read with two or more beside the bot, out of the water
  // and with no oil barrel near (barrelNear: a burning thing sets one off).
  fightScroll(threats, adjacent) {
    const g = this.g, p = g.player;
    if (this.oldScrolls || !BOT_SCROLLS.dead) return false;
    const bind = this.knownInv('s_binding');
    if (bind && threats.filter((m) => !m.status.slow && !g.mdef(m).boss).length >= 2) { this.deadNote('s_binding'); return g.useItem(bind.id); }
    const kin = this.knownInv('s_kindling');
    if (kin && adjacent.length >= 2 && !p.swim && !this.barrelNear([[p.x, p.y]])) { this.deadNote('s_kindling'); return g.useItem(kin.id); }
    return false;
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
      const cf = this.knownInv('p_confuse'); if (cf && !g.mdef(m).boss) pick.push(cf);
      // Variety sweep item 6: the foul potions are for throwing.
      const gall = this.knownInv('p_gall'); if (gall && m.hp >= 10 && !m.status.poison) pick.push(gall);
      const pitch = this.knownInv('p_pitch'); if (pitch && !m.status.slow && !g.mdef(m).boss) pick.push(pitch);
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
    const z = this.zapReaches(d.shape || 'bolt', m, d.radius ?? 1);
    if (!z) return false;
    if (d.shock && this.shockBack(z.monsters?.length ? z.monsters : [m])) return false; // group 4: lightning would come back through the water
    this.notes.zapped++;
    this.log('zap', type, 'at', m.type);
    return g.zapWand(it.id, m.x, m.y);
  }

  // Staves (variety sweep item 3): which one, if any, for m at distance d.
  zapStaff(m, d, dz, big, lined, hpFrac) {
    const g = this.g, p = g.player, md = g.mdef(m);
    // The beacon burns shy and shadow things and dazzles the rest; from a distance, so the glare is theirs.
    if (d >= 3 && (md.shadow || md.photic === 'shy' || (big && lined >= 2)) && this.zapWith('st_beacon', m)) return this.staffNote('st_beacon');
    // Rime: a line of them, or one worth slowing down before it arrives.
    if (d >= 2 && m.hp >= 8 && (big || lined >= 2) && !m.status.slow && this.zapWith('st_rime', m)) return this.staffNote('st_rime');
    // The wickstaff's coal: not into water (it goes out), not with oil under our own feet.
    if (m.hp >= 6 && (big || dz > 40) && !g.wetAt?.(m.x, m.y) && !g.flammable?.(g.surfaceAt?.(p.x, p.y)) && this.zapWith('st_wick', m)) return this.staffNote('st_wick');
    // Hurt, with something big beside us: the tide knocks it back, the hood loses it.
    if (d <= 1 && big && hpFrac < 0.6 && !md.boss && !md.steady && this.zapWith('st_tide', m)) return this.staffNote('st_tide');
    if (d >= 2 && big && hpFrac < 0.5 && !md.boss && md.photic !== 'blind' && !m.status.hooded && this.zapWith('st_hood', m)) return this.staffNote('st_hood');
    // An archer or a spitter at range while we are hurt: smoke on it.
    if (d >= 3 && md.ranged && hpFrac < 0.6 && this.zapWith('st_snuff', m)) return this.staffNote('st_snuff');
    return false;
  }
  // Variety sweep item 6: count a brew, scroll or wand used on purpose (notes.brew_<id>, and notes.brews in all). Returns true.
  brewNote(id) { this.notes['brew_' + id] = (this.notes['brew_' + id] || 0) + 1; this.notes.brews = (this.notes.brews || 0) + 1; this.log('brew', id); return true; }
  staffNote(type) { this.notes.staffZaps = (this.notes.staffZaps || 0) + 1; this.log('staff', type); return true; }

  zapAt(near, totalDanger, hpFrac) {
    const g = this.g, p = g.player;
    const wands = p.inv.filter((it) => g.idef(it).kind === 'wand' && (it.charges > 0 || !g.isKnown(it)));
    const staves = p.inv.some((it) => g.idef(it).kind === 'staff' && it.charges > 0);
    if (!wands.length && !staves) return false;
    const targets = near.filter(({ d }) => d <= 7).map(({ m, d }) => ({ m, d, dz: this.danger(m) })).sort((a, b) => b.dz - a.dz);
    for (const { m, d, dz } of targets) {
      const md = g.mdef(m);
      const big = DANGEROUS.has(m.type) || dz > 120 || totalDanger > 200;
      // Things that line up behind the target make a beam worth it.
      const lined = this.zapReaches('beam', m)?.monsters.length || 0;
      // Variety sweep item 3: staves first, they gather their charges back (src/staves.js).
      if (staves && this.zapStaff(m, d, dz, big, lined, hpFrac)) return true;
      if (md.shadow && this.zapWith('w_light', m)) return true;
      if (big && d <= 2 && hpFrac < 0.5 && !md.boss && this.zapWith('w_tele', m)) { this.notes.banished++; return true; }
      if (m.hp >= 8 && (big || lined >= 2) && this.zapWith('w_lightning', m)) return true;
      if (m.hp >= 8 && d >= 2 && (big || totalDanger > 150) && this.zapWith('w_fire', m)) return true;
      if (big && m.hp > 15 && !m.status.slow && !md.boss && this.zapWith('w_slow', m)) return true;
      if (big && m.hp > 15 && !m.status.confused && !md.boss && d >= 2 && this.zapWith('w_confuse', m)) return true;
      if (m.hp >= 6 && (big || dz > 40) && this.zapWith('w_sparks', m)) return true;
      // Variety sweep item 6: fright sends a big thing off when we are hurt; gall
      // poisons what will last; siphoning hurts and fills the lantern when it needs it.
      if (big && d <= 2 && hpFrac < 0.5 && !md.boss && !m.status.afraid && this.zapWith('w_fright', m)) return this.brewNote('w_fright');
      if (m.hp >= 10 && (big || dz > 40) && !m.status.poison && this.zapWith('w_gall', m)) return this.brewNote('w_gall');
      if (m.hp >= 6 && (big || dz > 40 || p.oil < 300) && p.oil < p.maxOil - 400 && this.zapWith('w_siphon', m)) return this.brewNote('w_siphon');
      // Unknown wand: try it on something worth hitting, from a safe distance.
      if (big && d >= 2 && !md.reflect) {
        const unk = wands.find((it) => !g.isKnown(it));
        if (unk && this.zapReaches('bolt', m)) { this.notes.zapped++; this.log('zap unknown at', m.type); return g.zapWand(unk.id, m.x, m.y); }
      }
    }
    return false;
  }

  // The worse-valued item worn in `kind`'s slots, or null while one of those
  // slots is empty (a free ring hand: anything beats nothing).
  weakestWorn(kind) {
    const g = this.g, slots = SLOT_KINDS[kind] || [];
    if (!slots.length || slots.some((k) => !g.player.equip[k])) return null;
    return slots.map((k) => g.equipped(k)).reduce((a, b) => (g.itemValue(a) <= g.itemValue(b) ? a : b));
  }

  // ---- out of combat ----
  housekeeping() {
    const g = this.g, p = g.player;
    const inv = p.inv;
    // The sweep, Playability P3: with the pack nearly full, auto pickup leaves
    // spare weapons and armour lying ('gear'); take them with g, as a player
    // would, and the rules below wear the better one or drop the rest.
    if (g.itemsAt(p.x, p.y).some((it) => g.s.ignore[it.id] === 'gear')) { this.notes.gearTaken = (this.notes.gearTaken || 0) + 1; return g.pickup(); }
    // Equipment upgrades.
    // A growing relic blade is worth keeping while it still has room to grow.
    const wScore = (it) => this.wScore(it), aScore = (it) => this.aScore(it);
    // Cursed gear (src/curses.js): a cursed piece worn is lifted by a scroll of
    // absolution if we know one; until then its slot is left alone.
    const abs = this.knownInv('s_absolve');
    if (abs && g.wornItems().some((it) => it.cursed && !it.veiled)) { this.log('absolve'); this.notes.absolved = (this.notes.absolved || 0) + 1; return g.useItem(abs.id); }
    const stuck = (it) => !!it && g.isStuck(it);
    // A curse we know of (named): never put it on. A ring that clings (the drowned
    // oath ring) says on its face that it is cursed when found: the same.
    const shun = (it) => !!it.cursed && (!it.veiled || !!g.idef(it).clings);
    for (const [kind, score] of [['weapon', wScore], ['armour', aScore]]) {
      const cur = g.equipped(kind);
      if (stuck(cur)) continue;
      let best = cur, bs = cur ? score(cur) : -1;
      // A launcher is never taken up here as the hand weapon: drawing one is the
      // shooting code's (shoot, tryBow). A crossbow with a good plus outscored a
      // poor dagger, so in Emberwell this put it in hand and tryBow took the
      // dagger back, every turn for ever (sim-814, the balance guard of 14 December).
      for (const it of inv) if (g.idef(it).kind === kind && !(kind === 'weapon' && g.idef(it).launcher) && !shun(it) && score(it) > bs + 0.01) { best = it; bs = score(it); }
      if (best && best !== cur) { this.log('equip', best.type); return g.toggleEquip(best.id); }
    }
    const charm = g.equipped('charm');
    const crank = (it) => { const r = CHARM_PRIORITY.indexOf(it.type); return r < 0 ? 40 : r; };
    if (!stuck(charm)) for (const it of inv) if (g.idef(it).kind === 'charm' && !shun(it) && (!charm || crank(it) < crank(charm))) return g.toggleEquip(it.id);
    // A lens in the pack that ranks above the one fitted (LENS_PRIORITY) goes on.
    // After the sweep, item 2: the lens the bot wants (wantedLens) ranks above them all.
    const wantL = this.wantedLens();
    const lrank = (it) => { if (it && it.type === wantL) return -1; const r = LENS_PRIORITY.indexOf(it?.type); return r < 0 ? LENS_PRIORITY.length : r; };
    const lens = g.equipped('lens');
    if (!this.noLens) for (const it of inv) if (g.idef(it).kind === 'lens' && it !== lens && lrank(it) < LENS_PRIORITY.length && (!lens || lrank(it) < lrank(lens))) { this.log('lens', it.type); return g.toggleEquip(it.id); }
    // Rings: one on each hand, the two best (CHARM_PRIORITY ranks them too). A
    // free hand takes any ring not already worn (two of a kind do not add up);
    // else a better ring replaces the worse one worn.
    for (const it of inv) {
      if (g.idef(it).kind !== 'ring' || g.isEquipped(it) || shun(it)) continue;
      if (g.wornOf('ring').some((w) => w.type === it.type)) continue; // a second of a kind adds nothing
      const free = ['ring1', 'ring2'].find((k) => !p.equip[k]);
      if (free) { this.log('ring', it.type); return g.toggleEquip(it.id, free); }
      const hands = ['ring1', 'ring2'].filter((k) => !stuck(g.equipped(k))); // a cursed ring stays on
      if (!hands.length) break;
      const worst = hands.reduce((a, b) => (crank(g.equipped(a)) >= crank(g.equipped(b)) ? a : b));
      if (crank(it) < crank(g.equipped(worst))) { this.log('ring', it.type); return g.toggleEquip(it.id, worst); }
    }

    // Drop junk: unequipped gear that is worse than what we wear, known bad scrolls.
    // The most valuable few pieces are carried home to sell while there is room.
    // After the sweep, item 2: the launcher kept (keptLauncher) and what it shoots stay.
    const bow = this.keptLauncher();
    // An untried launcher is tried once (put in hand, then the weapon loop above
    // takes the hand weapon back): below, only out of a fight, in good health and
    // with a known scroll of absolution in the pack (else in Emberwell: tryBow).
    if (bow && bow.veiled && this.knownInv('s_absolve') && !g.isStuck(g.equipped('weapon')) && p.hp >= p.maxHp * 0.8) { this.log('try', bow.type); return g.toggleEquip(bow.id); }
    const keep = new Set(inv.filter((it) => ['weapon', 'armour', 'ring', 'charm'].includes(g.idef(it).kind) && !g.isEquipped(it) && it !== bow)
      .sort((a, b) => g.itemValue(b) - g.itemValue(a)).slice(0, inv.length <= INV_MAX - 5 && !NOSHOP ? SELL_CARRY : 0).filter((it) => g.itemValue(it) >= 60).map((it) => it.id));
    // With the pack full and something else lying here, drop nothing here: the
    // thing left lying waits for room ('full'), so the bot would come back for it,
    // pick up what it dropped with it, drop that, and so on for ever (sim-802,
    // after the sweep's item 2: a kept launcher fills a slot). It drops it on the next tile.
    const holdJunk = inv.length >= INV_MAX && g.itemsAt(p.x, p.y).length > 0;
    if (!holdJunk) for (const it of inv) {
      const d = g.idef(it);
      if (['weapon', 'armour', 'ring', 'charm'].includes(d.kind) && !g.isEquipped(it) && !keep.has(it.id) && it !== bow) return g.drop(it.id);
      if (d.id === 's_summon' && g.isKnown(it)) return g.drop(it.id);
      // Variety sweep item 6: known bad ones, and ones the bot has no use for.
      if (BREW_JUNK.has(d.id) && g.isKnown(it)) return g.drop(it.id);
      // Ammunition the kept launcher cannot shoot is dead weight (all of it without one).
      if (d.kind === 'ammo' && (!bow || g.idef(bow).launcher !== d.ammo)) return g.drop(it.id);
      // The bot has no use for digging, and an empty wand is dead weight without recharging.
      if (d.kind === 'wand' && g.isKnown(it) && (d.id === 'w_dig' || (it.charges <= 0 && !this.knownInv('s_recharge')))) return g.drop(it.id);
      // A second staff of a kind is dead weight that fills the pack (no room for
      // oil, or for gear to sell): keep the fuller one (variety sweep item 3).
      if (d.kind === 'staff' && inv.some((x) => x !== it && x.type === it.type && (x.charges || 0) >= (it.charges || 0))) return g.drop(it.id);
      // And past STAFF_CARRY staves the worst by STAFF_PRIORITY goes.
      if (d.kind === 'staff' && inv.filter((x) => g.idef(x).kind === 'staff' && staffRank(x) < staffRank(it)).length >= STAFF_CARRY) return g.drop(it.id);
    }

    // Use permanently-good consumables.
    for (const id of ['p_vigor', 's_weapon', 's_armour']) { const it = this.knownInv(id); if (it) return g.useItem(it.id); }
    // Variety sweep item 6: the kiln-mark on a weapon (else armour) with no good affix, not cursed.
    const km = this.knownInv('s_kilnmark'), kmOn = g.equipped('weapon') || g.equipped('armour');
    if (km && kmOn && !kmOn.cursed && g.affixDef(kmOn)?.tone !== 'good') { this.brewNote('s_kilnmark'); return g.useItem(km.id); }
    // Knowing names one unknown kind we carry.
    const kn = this.knownInv('p_knowing');
    if (kn && g.unknownKinds().some((id) => id !== 'p_knowing')) { this.brewNote('p_knowing'); return g.useItem(kn.id); }
    const rc = this.knownInv('s_recharge');
    if (rc && inv.some((it) => g.idef(it).kind === 'wand' && g.isKnown(it) && it.charges <= 1)) return g.useItem(rc.id);
    // Mapping, once a depth, never in Emberwell (bot-3; the sweep's B1: Bot.mapped):
    // the bot scroll pass reads it when it pays (mapWhy); --old-scrolls on arriving
    // at every level not yet mapped.
    const map = this.knownInv('s_map');
    const mapWhy = map && this.mapWhy(map);
    if (mapWhy) { this.mapped.add(g.s.depth); this.notes.mapsRead++; if (mapWhy !== 'arrive') { this.notes['map_' + mapWhy] = (this.notes['map_' + mapWhy] || 0) + 1; this.log('map', mapWhy); } return g.useItem(map.id); }
    // Variety sweep item 6: the wary step shows the traps, the magpie the loot, once a level.
    for (const id of ['s_wary', 's_magpie']) {
      const it = this.knownInv(id);
      if (it && (this.brewRead ||= {})[id] !== g.s.depth && g.s.depth > 0 && g.s.depth < MAX_DEPTH) { this.brewRead[id] = g.s.depth; this.brewNote(id); return g.useItem(it.id); }
    }

    // Heal up. Poison: drink healing if it would kill us.
    if (p.status.poison && p.hp <= p.status.poison + 2) { const h = this.knownInv('p_cleanse') || this.knownInv('p_heal'); if (h) return g.useItem(h.id); }
    if ((p.status.poison > 4 || p.status.slow || p.status.confused) && this.knownInv('p_cleanse')) return g.useItem(this.knownInv('p_cleanse').id);
    if ((p.hp < p.maxHp * 0.7 || p.status.poison) && this.leaveInk()) return true; // group 6: no resting in ink
    if (p.hp < p.maxHp * 0.7 || p.status.poison) {
      this.resting = true; this.notes.rests++;
      const r = g.restStep();
      if (r !== null) { g.endRest(); this.resting = false; } else return true;
    }

    // Long game III, item 5 (--ride): a lit lamp within RIDE_REACH steps takes us home instead.
    if (this.ride && this.rideHome()) return true;
    // Supplies gone (or a fat purse): read a scroll of recall and go shopping.
    const rec = this.knownInv('s_recall');
    if (rec && !g.s.recall && g.s.depth >= 2 && g.s.depth < MAX_DEPTH && !g.onDawnRoad?.() && this.wantHome()) { this.notes.recalls++; this.log('recall home'); return g.useItem(rec.id); }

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
      // The bot scroll pass (BOT_SCROLLS.dead): naming names every unknown kind and
      // untried piece of gear carried, before a potion is drunk or a scroll read to learn it.
      const nm = !this.oldScrolls && BOT_SCROLLS.dead && this.knownInv('s_naming');
      if (nm && (g.unknownKinds().some((id) => id !== 's_naming') || g.veiledGear?.().length)) { this.deadNote('s_naming'); return g.useItem(nm.id); }
      const unkP = inv.filter((it) => g.idef(it).kind === 'potion' && !g.isKnown(it));
      if (unkP.length && (hasHeal || unkP.length > 1 || unkP[0].qty > 1)) { this.notes.quaffedUnknown++; this.log('id potion'); return g.useItem(unkP[0].id); }
      const unkS = inv.find((it) => g.idef(it).kind === 'scroll' && !g.isKnown(it) && !this.startScrolls.has(it.id));
      if (unkS) { this.notes.readUnknown++; this.log('id scroll'); return g.useItem(unkS.id); }
      // ...and radiance lights where it stands for good, read once safe below (it frees the slot).
      const rad = !this.oldScrolls && BOT_SCROLLS.dead && g.s.depth > 0 && this.knownInv('s_radiance');
      if (rad) { this.deadNote('s_radiance'); return g.useItem(rad.id); }
    }
    return false;
  }

  // r8 item 8, widened in Magic and the Chapel item 5: the last EXPLORE_FLIP
  // tiles the engine's explore or travel moved us to. A-B-A-B, or three tiles
  // over and over (A-B-C-B, sim-253), starts EXPLORE_COMMIT steps of our own path.
  flipWatch() {
    const g = this.g, p = g.player, lv = g.level, h = (this.exploreAt ||= []);
    h.push(idx(lv, p.x, p.y) + lv.w * lv.h * g.s.depth);
    if (h.length > EXPLORE_FLIP) h.shift();
    if (h.length === EXPLORE_FLIP && h[0] !== h[1] && (h.every((v, i) => v === h[i & 1]) || new Set(h).size <= 3)) { this.flipCommit = EXPLORE_COMMIT; h.length = 0; }
  }
  explore(inFight = false) {
    const g = this.g, p = g.player, lv = g.level;
    if (g.onDawnRoad?.()) return this.climb(inFight); // group 7: --dawn
    if (this.grindTrip) { const r = this.grindStep(inFight); if (r !== undefined) return r; } // the sweep: --grind
    // Kill sleeping things that are next to us (free critical hit) unless they are terrifying.
    for (const m of g.visibleMonsters()) {
      if (m.asleep && !m.peaceful && cheb(m.x, m.y, p.x, p.y) <= 1 && (this.danger(m) < 300 || p.hp > p.maxHp * 0.8)) return g.move(m.x - p.x, m.y - p.y);
    }
    const lowOil = p.oil < 250 && !this.inv('oil');
    const stairsKnown = lv.stairs && lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)];
    if (!(lowOil && stairsKnown)) {
      // r8 item 8 (sim-683): the engine's auto-explore can flip between two
      // tiles for ever when a monster blocking the short way is in sight from
      // one tile and not the other (it only plans around monsters it knows of).
      // After EXPLORE_FLIP steps of A-B-A-B, follow our own frontier path, which
      // walks through monsters, for EXPLORE_COMMIT steps.
      if (this.flipCommit > 0 && !inFight) {
        this.flipCommit--;
        // Item 5 (sim-253): with nothing left to explore, walk through monsters to the stairs instead.
        const fp = this.frontierPath() || (stairsKnown && !this.strict ? this.pathIgnoringMonsters((x, y) => x === lv.stairs.x && y === lv.stairs.y) : null);
        if (fp && g.stepAlong(fp)) { this.notes.exploreFlips = (this.notes.exploreFlips || 0) + (this.flipCommit === EXPLORE_COMMIT - 1 ? 1 : 0); this.lastReason = 'explore'; return true; }
        this.flipCommit = 0;
      }
      let r = inFight ? 'fight' : g.exploreStep();
      // The only way on is over a known trap: the engine warned us; step on it.
      if (r === 'blocked' && g.s.trapWarn != null) r = g.exploreStep();
      if (r === null) { this.flipWatch(); this.lastReason = 'explore'; return true; }
      // The engine's explore stopped its own A-B-A-B: commit to our own path, as flipWatch does.
      if (r === EXPLORE_UNSETTLED && !inFight) this.flipCommit = EXPLORE_COMMIT;
      if (r === 'blocked' || r === 'fight' || r === EXPLORE_UNSETTLED || (typeof r === 'string' && r.startsWith('Not with '))) {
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
        if (this.grind && this.grindStart()) return true; // the sweep: --grind goes back up first
        this.log('descend');
        return g.descend();
      }
      const r = g.travelStep(lv.stairs.x, lv.stairs.y);
      if (r === null) { this.flipWatch(); return true; } // item 5: travel can flip too (sim-253)
      // Something sleeping in the way: path through it and attack.
      if (BLOCKED.test(r) && this.attackBlocker()) return true;
      const path = this.strict ? null : this.pathIgnoringMonsters((x, y) => x === lv.stairs.x && y === lv.stairs.y);
      if (path && g.stepAlong(path)) return true;
      // Stairs seen from afar but no known route yet: keep exploring.
      const fr = this.frontierPath();
      if (fr && g.stepAlong(fr)) return true;
      if (this.strict && this.routeBlocker()) return true;
      // Bot rule (merge review): short of oil it skipped exploring above; with no
      // way to the stairs over known ground, exploring beats waiting in the dark.
      if (lowOil && g.exploreStep() === null) { this.lastReason = 'explore'; return true; }
      if (this.umbralUnstick()) return true; // w2-umbral
      if (this.boxedIn()) return true; // merge review (sim-284): sealed in by the Remnants, no hunter in sight
      this.lastReason = 'travel:' + r;
      return g.wait();
    }
    // Nothing left to explore and no stairs seen: try a map, then teleport, else wait.
    const map = this.knownInv('s_map') || this.knownInv('s_teleport');
    if (map) return g.useItem(map.id);
    const path = this.frontierPath();
    if (path && g.stepAlong(path)) return true;
    if (this.umbralUnstick()) return true; // w2-umbral
    if (this.boxedIn()) return true; // merge review (sim-284): sealed in by the Remnants, no hunter in sight
    this.lastReason = 'no-stairs:' + this.lastReason;
    return g.wait();
  }

  // ---- Emberwell ----
  // Gear scores. An untried piece (src/curses.js) is judged by its kind alone:
  // the bot does not peek at a hidden plus. A known affix counts (affixScore).
  wScore(it) { const g = this.g, d = g.idef(it), e = it.veiled ? 0 : it.ench || 0, a = it.veiled ? null : g.affixDef(it); return (0.8 + ((d.acc || 0) + 3 * e + (a?.accMod || 0)) / 100) * (avgDice(d.dmg) + e + (a?.dmgBonus || 0) + g.player.bonus.dmg) + (d.onKill && (it.grown || 0) < 5 ? 1.5 : 0) + this.affixScore(a, true) + this.affixScore(d, true, true); }
  aScore(it) { const g = this.g, d = g.idef(it), e = it.veiled ? 0 : it.ench || 0, a = it.veiled ? null : g.affixDef(it); return d.ac + e + (a?.ac || 0) + ((d.dodge || 0) + (a?.dodge || 0)) / 8 + (d.deflect || 0) * 4 + (d.shroud ? 0.6 : 0) + this.affixScore(a, false) + this.affixScore(d, false, true); }
  // What an affix's other fields are worth to the bot, in score points (rough).
  // def: an item definition's own extras (its dice, acc, ac and dodge are
  // already counted by wScore / aScore, so only the rest counts here).
  // Variety sweep item 4 (src/arms.js): the gifts and trade-offs on arms count too.
  affixScore(a, weapon, def = false) {
    if (!a) return 0;
    let v = (a.light || 0) * 0.5 + (a.oilSave || 0) * 3 + (a.stealth || 0) * 0.5 - (a.notice || 0) * 0.25 + ((a.regen || 1) - 1) * 2;
    if (weapon) v += ((def ? 0 : a.ac || 0) + (a.dodge || 0) / 8);
    else v += (a.accMod || 0) * 0.05 + (def ? (a.dmgBonus || 0) : 0);
    // a landed blow's gifts (rough damage a swing is worth), and armour's
    v += (a.burn || 0) * 3.5 + (a.chill || 0) * 3 + (a.dazzle || 0) * 2 + (a.dawnBane ? avgDice(a.dawnBane) * 0.15 : 0)
      + (a.oilDrink || 0) * 0.03 + (a.ambush || 0) * 0.2 + (a.thorns || 0) * 0.3 + (a.resist?.fire || 0) * 1.5;
    return v;
  }
  heals() { return this.knownInv('p_heal')?.qty || 0; }
  // --- Long game III, item 5 (--ride): the lamp line. Home: when wantHome() and a
  // lit lamp (one of ours, or a kept one) is within RIDE_REACH steps, walk there
  // and hold its post rather than read recall (held in step(), after the fight).
  // Down: in town, after the shops and when not about to read recall down, ride
  // to the deepest line depth no deeper than our deepest - 1, keeping RESERVE
  // gold after the fare. Counted: rides, rideDowns. Home only from depth 2, as
  // recall, and with RESERVE gold to spend in town: a bot with no
  // oil, no potions and no gold wants home on every step, and a free ride
  // bounced it between the square and depth 2 until the turn limit (sim-33). ---
  rideHome() {
    const g = this.g, s = g.s, p = g.player, l = g.level.lamp;
    if (!l?.lit || s.lampRide || s.depth < 2 || s.depth >= MAX_DEPTH || g.onDawnRoad?.() || this.rideSkip === s.turn) return false;
    if ((p.gold || 0) < RESERVE || !this.wantHome()) return false;
    if (cheb(p.x, p.y, l.x, l.y) === 1) {
      g.interact();
      this.rideWant = true;
      try { this.lampChoice(); } finally { this.rideWant = false; }
      if (s.lampRide) { this.notes.rides = (this.notes.rides || 0) + 1; this.log('ride home'); }
      else this.rideSkip = s.turn; // refused: read recall this turn instead
      return !!s.lampRide;
    }
    const path = g.pathTo((x, y) => cheb(x, y, l.x, l.y) === 1, RIDE_REACH);
    if (!path || !path.length) return false;
    this.log('to lamp, to ride');
    return g.stepAlong(path);
  }
  rideDown() {
    const g = this.g, s = g.s, p = g.player, lv = g.level;
    if (this.rideDownTrip === s.town.trips) return false;
    const depths = (g.lineDepths?.() || []).filter((d) => d <= s.stats.deepest - 1);
    if (!depths.length) return false;
    const d = depths[depths.length - 1];
    if ((p.gold || 0) < RESERVE + g.lineCost(d)) return false;
    const post = (x, y) => [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]].some(([dx, dy]) => tileAt(lv, x + dx, y + dy) === T.LAMP);
    if (post(p.x, p.y)) {
      this.rideDownTrip = s.town.trips; // once a trip: a refusal walks to the stairs
      g.interact();
      this.rideTo = d;
      try { this.lampChoice(); } finally { this.rideTo = null; }
      if (s.depth === d) { this.notes.rideDowns = (this.notes.rideDowns || 0) + 1; this.log('ride down', d); }
      return true;
    }
    const path = g.pathTo((x, y) => post(x, y), 200);
    if (!path || !path.length) { this.rideDownTrip = s.town.trips; return false; }
    this.log('to lamp post');
    return g.stepAlong(path);
  }
  // --- end item 5 ---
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
      // Magic and the Chapel, item 3: the Chapel comes before the smith and the
      // general store, so a blessing is bought from what selling brought in
      // (keeping RESERVE + BLESS_SPARE for them), not from what they leave.
      this.plan = { trip: g.s.town.trips, todo: ['salvage', 'alchemist', 'chapel', 'smith', 'general'] };
      // Group 8: a rite of the chosen flame worth paying for is bought first,
      // after selling (the Salvage Exchange), before the gold goes on oil and steel.
      if (this.wantedRite()) this.plan.todo = ['salvage', 'chapel', 'alchemist', 'smith', 'general'];
      // Long game III, item 2: the Lock-keepers' stall (Bellwater), after selling,
      // only when it stands open and the bot has a potion it would trade.
      if (lv.shops?.some((x) => x.id === 'stall_bellwater') && this.stallGive().length) this.plan.todo.splice(this.plan.todo.indexOf('salvage') + 1, 0, 'stall_bellwater');
      this.notes.trips++;
      this.grindHoldFare(); // the sweep: --grind home for oil keeps the town post's fare back from the shops
    }
    const plan = this.plan;
    if (NOSHOP) plan.todo = [];
    if (!g.s.shop && this.tryBow()) return true; // item 2
    if (g.s.shop) {
      const id = g.s.shop;
      this.trade(id);
      plan.todo = plan.todo.filter((x) => x !== id);
      g.leaveShop();
      return true;
    }
    while (plan.todo.length) {
      // group 6: the Apothecary only when it would buy the verdant lens there
      // (wantLens), so a trip that buys nothing walks the same way as before lenses.
      if (plan.todo[0] === 'alchemist' && !this.wantLens()) { plan.todo.shift(); continue; }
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
    if (this.grindTrip?.phase === 'supply' && this.grindLine()) return true; // the sweep: --grind, back from fetching oil
    const rec = this.knownInv('s_recall');
    if (rec && rec.qty >= 2 && g.s.stats.deepest >= 3) { this.log('recall down'); return g.useItem(rec.id); }
    if (this.ride && this.rideDown()) return true; // Long game III, item 5 (--ride)
    if (p.x === lv.stairs.x && p.y === lv.stairs.y) return g.descend();
    const r = g.travelStep(lv.stairs.x, lv.stairs.y);
    return r === null ? true : g.wait();
  }

  // After the sweep, item 2: in Emberwell, before the shops, an untried launcher
  // is tried (in hand, a turn) and the hand weapon taken back (a turn). Found
  // cursed, Sister Ama (the last stop of the trip) lifts it if the bot can pay;
  // trying it below, with no way to lift a curse, left 39 bots of 1000 fighting
  // with a launcher stuck in their hand.
  tryBow() {
    const g = this.g, bow = this.keptLauncher(), w = g.equipped('weapon');
    if (bow && bow.veiled && !g.isStuck(w)) { this.log('try', bow.type); return g.toggleEquip(bow.id); }
    if (w && g.idef(w).launcher && !g.isStuck(w)) return this.handWeapon();
    return false;
  }
  // After the sweep, item 2: the lens this bot wants: --bot-lens, else the
  // lighthouse lens with a long bow kept, else its calling's (LENS_BY_CALLING).
  // --old-lens: the verdant lens. --no-lens: none.
  wantedLens() {
    const g = this.g;
    if (this.noLens) return null;
    if (this.botLens) return this.botLens;
    if (this.oldLens) return BOT_LENS;
    const bow = this.keptLauncher(), bd = bow && g.idef(bow);
    if (bd && bd.launcher === 'arrow' && (bd.range || 0) >= BOW_LENS_RANGE) return BOW_LENS;
    return LENS_BY_CALLING[g.s.kit] || BOT_LENS;
  }
  // group 6: would the bot buy its lens now? Not with --no-lens, not with that
  // lens already in the pack (--old-lens: any lens), and only with RESERVE +
  // LENS_BOT_SPARE gold left after it.
  wantLens() {
    const g = this.g, p = g.player, want = this.wantedLens();
    if (!want || p.inv.some((x) => (this.oldLens ? g.idef(x).kind === 'lens' : x.type === want))) return false;
    const price = g.reg.item[want]?.value;
    return price != null && price <= (p.gold || 0) - RESERVE - LENS_BOT_SPARE;
  }

  // Long game III, item 2: known potions the bot would hand over at the Lock-keepers' stall.
  stallGive() {
    const g = this.g;
    return g.player.inv.filter((it) => g.idef(it).kind === 'potion' && g.isKnown(it) && !STALL_BOT_KEEP.includes(it.type));
  }
  // At the Lock-keepers: a potion of healing for one it does not keep, when offered.
  stallTrade(id) {
    const g = this.g, p = g.player;
    if (g.stallTradeCost?.(id) == null || !g.service(id, 'trade')) return false;
    const c = g.s.pendingChoice;
    if (c?.kind !== 'stall') return false;
    const give = new Set(this.stallGive().map((it) => it.id));
    const i = c.options.findIndex((o) => o.take === 'p_heal' && give.has(o.give) && o.fee <= (p.gold || 0));
    if (i < 0) { g.declineChoice(); return false; }
    const ok = g.choose(i);
    if (ok) this.notes.stallTrades = (this.notes.stallTrades || 0) + 1;
    return ok;
  }

  trade(id) {
    const g = this.g, p = g.player;
    if (id === 'stall_bellwater') return this.stallTrade(id);
    const pay = (it) => { const c = g.buyPrice(it, id) * (g.buyLot?.(it) || 1); if (c > (p.gold || 0)) return false; if (!g.buy(id, it.id)) return false; this.notes.bought++; this.notes.spent += c; return true; };
    const stock = () => g.shopStock(id);
    // Sell what we carried home (the smith pays better for gear).
    for (const it of p.inv.slice()) {
      const d = g.idef(it);
      const junk = (['weapon', 'armour', 'ring', 'charm'].includes(d.kind) && !g.isEquipped(it) && it !== this.keptLauncher()) || (d.id === 's_summon' && g.isKnown(it)) || (d.id === 'w_dig' && g.isKnown(it));
      if (!junk || !g.shopBuys(id, it)) continue;
      if (id === 'salvage' && ['weapon', 'armour', 'ring', 'charm'].includes(d.kind) && g.shopBuys('smith', it)) continue;
      const c = g.sellPrice(it, id);
      if (g.sell(id, it.id)) { this.notes.sold++; this.notes.earned += c; }
    }
    if (id === 'smith') {
      // Better armour or weapon, if it leaves enough for healing potions.
      for (const [kind, score] of [['armour', (x) => this.aScore(x)], ['weapon', (x) => this.wScore(x)]]) {
        const cur = g.equipped(kind), base = cur ? score(cur) : -1;
        if (cur && g.isStuck(cur)) continue; // cursed on: Sister Ama first (below)
        const best = stock().filter((it) => g.idef(it).kind === kind && score(it) > base + 0.5 && g.buyPrice(it, id) <= (p.gold || 0) - RESERVE)
          .sort((a, b) => score(b) - score(a))[0];
        if (best && pay(best)) { const it = p.inv.find((x) => x.type === best.type && !g.isEquipped(x)); if (it) g.toggleEquip(it.id); }
      }
      // After the sweep, item 2: a launcher better than the one kept (worth
      // SHOT_MIN or more), whose ammunition is on the shelf or in the pack, with
      // LAUNCHER_SPARE over RESERVE left; then its ammunition up to AMMO_BUY.
      if (!this.noRanged) {
        const kept = this.keptLauncher(), base = Math.max(kept ? this.shotScore(kept) : 0, SHOT_MIN - 1e-9);
        const shoots = (b) => stock().some((x) => g.idef(x).kind === 'ammo' && g.idef(x).ammo === g.idef(b).launcher) || this.ammoOf(b).length;
        const bow = stock().filter((it) => g.idef(it).launcher && this.shotScore(it) > base + 0.5 && shoots(it) && g.buyPrice(it, id) <= (p.gold || 0) - RESERVE - LAUNCHER_SPARE)
          .sort((a, b) => this.shotScore(b) - this.shotScore(a))[0];
        if (bow && pay(bow)) this.notes.boughtLauncher = (this.notes.boughtLauncher || 0) + 1;
        const mine = this.keptLauncher();
        if (mine) {
          const kind = g.idef(mine).launcher;
          for (let k = 0; k < 5; k++) {
            const have = this.ammoOf(mine).reduce((a, x) => a + x.qty, 0);
            const it = stock().find((x) => g.idef(x).kind === 'ammo' && g.idef(x).ammo === kind);
            if (have >= AMMO_BUY || !it || g.buyPrice(it, id) * g.buyLot(it) > (p.gold || 0) - RESERVE) break;
            if (!pay(it)) break;
          }
        }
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
    // group 6: the lens it wants (wantedLens; the verdant lens before item 2), and
    // only on a trip home rich enough to leave RESERVE + LENS_BOT_SPARE gold for
    // the smith and the general store after it (the Apothecary is visited right
    // after selling). Item 2: a lens it no longer wants is sold back.
    if (id === 'alchemist' && this.wantLens()) {
      const want = this.wantedLens(), it = stock().find((x) => x.type === want);
      if (it && g.buyPrice(it, id) <= (p.gold || 0) - RESERVE - LENS_BOT_SPARE && pay(it)) {
        const mine = p.inv.find((x) => x.type === want);
        // Sold first: fitting a lens takes a turn, and a turn closes the shop.
        for (const old of p.inv.slice()) if (old !== mine && g.idef(old).kind === 'lens' && g.shopBuys(id, old)) { const c = g.sellPrice(old, id); if (g.sell(id, old.id)) { this.notes.sold++; this.notes.earned += c; } }
        if (mine && !g.isEquipped(mine)) { g.toggleEquip(mine.id); this.notes.lens = (this.notes.lens || 0) + 1; }
      }
    }
    if (id === 'chapel' && (p.hp < p.maxHp * 0.7 || p.status.poison)) g.service(id, 'tend');
    // A curse we wear (src/curses.js): Sister Ama lifts it, if we can pay.
    if (id === 'chapel' && g.wornItems().some((it) => it.cursed && !it.veiled)) {
      const v = (g.shopDef(id).services || []).find((x) => x.id === 'unbind'), c = v?.cost(g);
      if (c != null && c <= (p.gold || 0) && g.service(id, 'unbind')) { this.notes.unbound = (this.notes.unbound || 0) + 1; this.notes.spent += c; }
    }
    if (id === 'chapel') this.pickRite(id); // group 8: the rite of the chosen flame
    // Magic and the Chapel, item 2: keep vigil, every trip (free; devotion).
    if (id === 'chapel' && g.vigilOpen?.() && g.service(id, 'vigil')) this.notes.vigils = (this.notes.vigils || 0) + 1;
    if (id === 'chapel') this.buyBlessing(id); // item 3: after tending, before the smith and the general store
  }

  // Magic and the Chapel, item 3: Sister Ama's blessing for the descent, the one
  // BLESS_BY_CALLING names, with price + RESERVE + BLESS_SPARE gold. Answers the
  // choice at once, so it is never left open.
  buyBlessing(id = 'chapel') {
    const g = this.g, p = g.player;
    if (this.noBless || !g.blessingCost || g.blessing?.()) return false;
    const want = BLESS_BY_CALLING[g.s.kit] || 'steady', d = g.reg.blessing?.[want];
    if (!d || (p.gold || 0) < d.gold + RESERVE + BLESS_SPARE || g.blessingCost() == null) return false;
    if (!g.service(id, 'bless')) return false;
    const c = g.s.pendingChoice, i = c?.kind === 'blessing' ? c.options.findIndex((o) => o.id === want) : -1;
    if (i < 0 || !g.choose(i)) { if (g.s.pendingChoice) g.declineChoice(); return false; }
    this.notes.blessings = (this.notes.blessings || 0) + 1;
    this.notes[`bless_${want}`] = (this.notes[`bless_${want}`] || 0) + 1;
    this.notes.spent += d.gold;
    this.log('blessing', want);
    return true;
  }

  // Group 8, Sister Ama's candle wall: the rite of the chosen flame. Pays only
  // when a death in the line would leave the flame carrying memories worth
  // RITE_BOT_GAIN more (BOT_MEMORY_VALUE), with RITE_BOT_KEEP gold left after.
  // Answers the choice at once, so it is never left open. Never hears an epitaph.
  // The death worth choosing at the rite, or null: { o, v } when the best choice
  // is worth RITE_BOT_GAIN more than what the flame carries (BOT_MEMORY_VALUE).
  wantedRite() {
    const g = this.g;
    if (this.noRite || !g.riteCost || g.riteCost() == null) return null;
    const worth = (mems) => mems.reduce((a, m) => a + (BOT_MEMORY_VALUE[m.id] ?? 0), 0);
    const base = worth(g.s.memories || []);
    const best = g.riteOptions().map((o) => ({ o, v: worth(o.mems) - base })).sort((a, b) => b.v - a.v)[0];
    return best && best.v >= RITE_BOT_GAIN ? best : null;
  }
  pickRite(id) {
    const g = this.g, p = g.player;
    if (this.noRite || !g.riteCost) return false;
    const cost = g.riteCost();
    if (cost == null) return false;
    this.notes.riteOpen = (this.notes.riteOpen || 0) + 1; // on offer, with something to choose
    const best = this.wantedRite();
    if (!best) return false;
    if ((p.gold || 0) < cost + RITE_BOT_KEEP) { this.notes.ritePoor = (this.notes.ritePoor || 0) + 1; return false; }
    if (!g.service(id, 'rite')) return false;
    const c = g.s.pendingChoice, i = c?.kind === 'rite' ? c.options.findIndex((x) => x.i === best.o.i) : -1;
    if (i < 0 || !g.choose(i)) { if (g.s.pendingChoice) g.declineChoice(); return false; }
    this.notes.rite = (this.notes.rite || 0) + 1; this.notes.spent += cost;
    this.log('rite', best.o.rec.name);
    return true;
  }

  // The engine said a known monster blocks the way: go and hit the nearest one.
  attackBlocker() {
    const g = this.g, p = g.player;
    const m = g.blocker;
    if (m && m.hp > 0 && !m.peaceful) { // never the Remnants at peace (group 9, item 4)
      if (cheb(m.x, m.y, p.x, p.y) <= 1) return g.move(m.x - p.x, m.y - p.y);
      const path = g.pathTo((x, y) => cheb(x, y, m.x, m.y) <= 1);
      if (path && g.stepAlong(path)) return true;
    }
    return false;
  }

  // Bot rule (merge review: the --grind --strict run rpg-15 waited 2000 turns): with
  // no way on over known ground (travel says it knows no way, and the frontier is
  // cut off), a monster it knows of (in sight, or seen asleep there) standing on
  // the only route, to ground not yet seen or else to the stairs, is walked up to
  // and attacked, as attackBlocker does when the engine names a blocker. Strict
  // play only: the default bot walks its own route (pathIgnoringMonsters) through it.
  routeBlocker() {
    const g = this.g, p = g.player, lv = g.level;
    const goals = [this.frontierGoal(), lv.stairs && ((x, y) => x === lv.stairs.x && y === lv.stairs.y)];
    for (const goal of goals) {
      const route = goal && this.pathIgnoringMonsters(goal);
      const at = route?.find(([x, y]) => { const m = g.monsterAt(x, y); return m && !m.peaceful && g.knowsMonster(m); });
      if (!at) continue;
      const m = g.monsterAt(at[0], at[1]);
      this.log('route blocker');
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
  // --- group 5: the Wickworks' bellows vents (src/works.js). Grates that blast
  // within WORKS.warn turns join the cells under tells, so the approach in
  // fight() waits rather than step onto one and dodgeTell steps off one we
  // stand on. bfs keeps to the tells alone (this.tellOnly) and times the vents
  // itself, by the turn it would stand on each. ---
  dangerCells() {
    const g = this.g;
    const tells = g.tellCellSet ? g.tellCellSet() : null;
    this.tellOnly = tells; // what bfs keeps off (it times vents itself)
    this.ventCells = g.level?.works && g.ventDanger ? g.ventDanger(1) : null; // blasting at the start of our next turn
    if (!this.ventCells?.size) return tells;
    if (!tells?.size) return new Set(this.ventCells);
    const out = new Set(tells);
    for (const i of this.ventCells) out.add(i);
    return out;
  }
  // A lamp kiln with oil in it that we have seen: draw it when the lantern has
  // room for most of it (kilnsDrawn counts them). step() calls this only with no
  // threat in sight; a sleeper or a passer-by does not put it off, or it would
  // walk up to the kiln, see one, walk away and come back for ever (sim-19).
  drawKiln() {
    const g = this.g, p = g.player, lv = g.level, works = lv.works;
    if (!works?.kilns?.length || p.noLantern || this.kilnSkip === g.s.depth) return false;
    if (g.kilnGain() < 100) return false; // (step() only gets here with no threat in sight)
    const kilns = works.kilns.filter(([x, y]) => lv.tiles[idx(lv, x, y)] === T.KILN && lv.seen[idx(lv, x, y)]);
    if (!kilns.length) return false;
    const next = kilns.find(([x, y]) => cheb(p.x, p.y, x, y) === 1);
    if (next) {
      const ok = g.move(next[0] - p.x, next[1] - p.y);
      if (ok) { this.notes.kilnsDrawn = (this.notes.kilnsDrawn || 0) + 1; this.kilnWalk = null; }
      else this.kilnSkip = g.s.depth;
      return ok;
    }
    const path = this.pathIgnoringMonsters((x, y) => kilns.some(([kx, ky]) => cheb(x, y, kx, ky) === 1));
    if (!path || !path.length || path.length > 60) return false;
    // Give the kiln up on this level if the walk stops getting closer: a path
    // that never shortens over KILN_STALL tries is a loop with something else
    // (rv-188: kiln and explore took turns for 1000 turns).
    const K = (this.kilnWalk ||= {});
    if (K.depth !== g.s.depth || path.length < K.best) { K.depth = g.s.depth; K.best = path.length; K.n = 0; }
    else if (++K.n >= KILN_STALL) { this.kilnSkip = g.s.depth; this.notes.kilnStall = (this.notes.kilnStall || 0) + 1; return false; }
    this.log('to kiln');
    return g.stepAlong(path) || ((this.kilnSkip = g.s.depth), false);
  }
  // --- end group 5 ---
  // --- w2-tells: step out of telegraphed blows, and path around them ---
  // Cells under any tell we can see are kept in this.tellCells for this turn
  // (bfs and the approach in fight() avoid them). Standing in one, step to the
  // free neighbour outside it with the fewest awake monsters next to it.
  dodgeTell() {
    const g = this.g, p = g.player, lv = g.level;
    this.tellCells = this.dangerCells();
    const cells = this.tellCells;
    if (!cells || !cells.size || !cells.has(idx(lv, p.x, p.y))) return false;
    let best = null, bestScore = -Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if ((!dx && !dy) || !g.isFree(x, y) || cells.has(idx(lv, x, y)) || trapKind(lv.tiles[idx(lv, x, y)])) continue;
      const score = -g.s.monsters.filter((m) => m.hp > 0 && !m.asleep && !m.peaceful && cheb(m.x, m.y, x, y) <= 1).length;
      if (score > bestScore) { bestScore = score; best = [dx, dy]; }
    }
    if (!best) return false;
    this.notes.dodged = (this.notes.dodged || 0) + 1;
    this.log('dodge tell');
    return g.move(best[0], best[1]);
  }
  // --- end w2-tells ---
  // --- group 4: burning ground. Standing in fire, step to the free neighbour
  // that is not burning, with the fewest awake monsters next to it. (Pathing
  // above goes round fire when it can; the engine warns before a step into it,
  // and explore() steps on after the warning when that is the only way.) ---
  // Would lightning at these come back to us through the water we stand in? (src/surfaces.js)
  shockBack(targets) {
    const g = this.g;
    if (!g.shockReachesYou?.(targets)) return false;
    this.notes.shockHeld = (this.notes.shockHeld || 0) + 1;
    return true;
  }
  leaveFire() {
    const g = this.g, p = g.player, lv = g.level;
    if (!lv.surf || g.surfaceAt(p.x, p.y) !== 'fire') return false;
    let best = null, bestScore = -Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if ((!dx && !dy) || !g.isFree(x, y) || g.surfaceAt(x, y) === 'fire' || trapKind(lv.tiles[idx(lv, x, y)])) continue;
      const score = -g.s.monsters.filter((m) => m.hp > 0 && !m.asleep && !m.peaceful && cheb(m.x, m.y, x, y) <= 1).length - (this.tellCells?.has(idx(lv, x, y)) ? 5 : 0);
      if (score > bestScore) { bestScore = score; best = [dx, dy]; }
    }
    if (!best) return false;
    this.notes.leftFire = (this.notes.leftFire || 0) + 1;
    this.log('out of the fire');
    return g.move(best[0], best[1]);
  }
  // Ice over a canal (src/ice.js) about to thaw: step off it onto anything that
  // is not ice, so the thaw does not drop us into the water. Counts every step
  // taken on canal ice (iceSteps), and every time a thaw dropped us in (dunked).
  leaveIce() {
    const g = this.g, p = g.player, lv = g.level;
    if (this.iceWas != null && this.iceWas === idx(lv, p.x, p.y) && g.inCanal?.()) this.notes.dunked = (this.notes.dunked || 0) + 1;
    this.iceWas = null;
    if (!lv.ice || lv.ice[idx(lv, p.x, p.y)] !== T.CANAL) return false;
    this.notes.iceSteps = (this.notes.iceSteps || 0) + 1;
    this.iceWas = idx(lv, p.x, p.y);
    if (lv.iceT[idx(lv, p.x, p.y)] > 2) return false;
    // The nearest dry cell that is not ice (bfs lets us over ice while we stand on it).
    const path = this.bfs((x, y, j) => lv.tiles[j] !== T.ICE && !g.inCanal(x, y) && g.isFree(x, y) && !trapKind(lv.tiles[j]), true);
    if (!path || !path.length || path.length > 4) return false;
    this.notes.leftIce = (this.notes.leftIce || 0) + 1;
    this.log('off the thawing ice');
    return g.move(path[0][0] - p.x, path[0][1] - p.y);
  }
  // --- end group 4 ---
  // group 6: the Inkdark (src/inkdark.js). Wanting to rest while standing in ink
  // (which refuses a rest): step towards the nearest free cell with no ink,
  // within INK_BOT_REACH steps. Counts the steps (inkSteps).
  leaveInk() {
    const g = this.g, p = g.player;
    if (!g.inInk?.()) return false;
    const path = this.bfs((x, y) => !g.inkAt(x, y) && g.isFree(x, y), true);
    if (!path || !path.length || path.length > INK_BOT_REACH) return false;
    this.notes.inkSteps = (this.notes.inkSteps || 0) + 1;
    this.log('out of the ink');
    return g.move(path[0][0] - p.x, path[0][1] - p.y);
  }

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

  // --- the sweep, batch "Revisit": --grind. A trip back up to grow stronger. ---
  grindOil() { return this.g.player.oil + 500 * this.countOil(); }
  grindTarget(home) { return (REVISIT.expect[home + 1] ?? REVISIT.expect[REVISIT.expect.length - 1]) + GRIND.ahead; }
  kills() { return Object.values(this.g.s.stats.kills || {}).reduce((a, b) => a + b, 0); }
  // On the stairs down, rested: start a trip back up? True when it acted.
  grindStart() {
    const g = this.g, s = g.s, p = g.player, d = s.depth;
    if (!this.grind || this.grindTrip || d < GRIND.from || d > 14 || g.onDawnRoad?.() || g.inInk?.()) return false;
    if (p.level >= this.grindTarget(d) || (this.grindFrom ||= {})[d] || (this.notes.grindTrips || 0) >= GRIND.maxTrips) return false;
    if (p.hp < p.maxHp * GRIND.hp || (this.heals() < GRIND.heal && p.hp < p.maxHp)) return false;
    const top = Math.max(1, d - GRIND.up), supply = this.grindOil() < GRIND.oil;
    if (supply && !this.grindSupplyOk()) return false;
    this.grindTrip = { home: d, top, phase: supply ? 'supply' : 'up', xp: p.xp, kills: this.kills(), noHop: {} };
    if (supply) { this.grindSupplied[d] = true; this.notes.grindSupply = (this.notes.grindSupply || 0) + 1; this.log('grind: home for oil from', d); }
    else this.grindBegun(d);
    return this.grindStep() !== undefined;
  }
  // The trip is over (done, or given up): count what it brought.
  grindEnd(why) {
    const T = this.grindTrip, p = this.g.player;
    if (!T) return;
    this.grindFare();
    this.grindTrip = null;
    this.notes.grindXp = (this.notes.grindXp || 0) + (p.xp - T.xp);
    this.notes.grindKills = (this.notes.grindKills || 0) + (this.kills() - T.kills);
    this.notes['grindEnd_' + why] = (this.notes['grindEnd_' + why] || 0) + 1;
    this.log('grind trip ends:', why);
  }
  // One decision on a trip, or undefined to play as usual (fights come first in step()).
  grindStep(inFight = false) {
    const g = this.g, s = g.s, p = g.player, T = this.grindTrip, d = s.depth, lv = g.level;
    const end = (why) => { this.grindEnd(why); return undefined; };
    if (d === 0 || g.onDawnRoad?.()) return end('left');
    if (T.phase === 'supply') return inFight ? undefined : this.grindSupplyStep(T) ?? end('nosupply');
    if (p.level >= this.grindTarget(T.home)) return end('level');
    if (this.grindOil() < GRIND.oilStop) {
      if (!this.grindSupplyOk()) return end('oil');
      T.phase = 'supply'; T.top = d; this.grindSupplied[d] = true; this.notes.grindSupply = (this.notes.grindSupply || 0) + 1;
      this.log('grind: home for oil, part way, from', d);
      return inFight ? undefined : this.grindSupplyStep(T) ?? end('oil');
    }
    if (p.hp < p.maxHp * 0.4 && !this.heals()) return end('hurt');
    if (this.wantHome()) return end('home');
    if (T.phase === 'up') {
      if (d > T.top) {
        if (s.lampRide) return g.wait(); // holding the post: the line goes in a turn or two
        const hop = this.grindHopTo(T);
        if (hop != null) { const r = this.grindToPost(T, hop); if (r) return r; }
        return this.climb(inFight);
      }
      T.phase = 'sweep';
    }
    if (d >= T.home) return end('done');
    // Down again from the top: look in every room (its centre) of each level, GRIND.turns at most.
    if (T.at !== d) { T.at = d; T.since = s.turn; T.pts = this.grindPoints(); }
    if (inFight) return undefined;
    T.pts = T.pts.filter(([x, y]) => dist(x, y, p.x, p.y) > REVISIT.sweepNear);
    while (T.pts.length && s.turn - T.since <= GRIND.turns) {
      T.pts.sort((a, b) => dist(a[0], a[1], p.x, p.y) - dist(b[0], b[1], p.x, p.y));
      const [x, y] = T.pts[0];
      const r = g.travelStep(x, y);
      if (r === null) { this.lastReason = 'grind'; return true; }
      if (typeof r === 'string' && BLOCKED.test(r) && this.attackBlocker()) return true;
      const path = this.strict ? null : this.pathIgnoringMonsters((a, b) => a === x && b === y);
      if (path && g.stepAlong(path)) return true;
      T.pts.shift();
    }
    return undefined; // looked round: the usual explore heads for the stairs down
  }
  // A trip proper starts (from the stairs, or off the town post): once a depth.
  grindBegun(d) {
    if ((this.grindFrom ||= {})[d]) return; // back from oil part way: the same trip
    this.grindFrom[d] = true;
    this.notes.grindTrips = (this.notes.grindTrips || 0) + 1;
    this.log('grind trip from', d, 'to', this.grindTrip.top);
  }
  // GRIND.supply: short of oil, can it go home for more (once a depth)? This
  // level's lamp is lit (the ride home is free) or it has a scroll of recall,
  // and GRIND.supplyGold to spend.
  grindSupplyOk() {
    const g = this.g, l = g.level.lamp;
    if (!GRIND.supply || NOSHOP || (this.grindSupplied ||= {})[g.s.depth] || (g.player.gold || 0) < GRIND.supplyGold) return false;
    return !!l?.lit || !!this.knownInv('s_recall');
  }
  // On the way home for oil: hold the post (or wait for the scroll), else walk
  // to the lit lamp and take the ride home (lampChoice picks it), else read a
  // scroll of recall. undefined: none of those.
  grindSupplyStep(T) {
    const g = this.g, s = g.s, p = g.player, l = g.level.lamp, d = s.depth;
    if (s.lampRide || s.recall) return g.wait();
    const rec = this.knownInv('s_recall');
    if (!l?.lit || T.noHop[d]) { if (!rec) return undefined; this.notes.recalls++; this.log('grind: recall home for oil'); return g.useItem(rec.id); }
    if (cheb(p.x, p.y, l.x, l.y) === 1) {
      g.interact();
      if (g.s.pendingChoice) this.lampChoice();
      if (s.lampRide) { this.log('grind: home for oil'); return true; }
      T.noHop[d] = true;
      return undefined;
    }
    const path = g.pathTo((x, y) => cheb(x, y, l.x, l.y) === 1, 300) || this.pathIgnoringMonsters((x, y) => cheb(x, y, l.x, l.y) === 1);
    if (path && path.length && g.stepAlong(path)) return true;
    T.noHop[d] = true;
    return undefined;
  }
  // In Emberwell for oil, shopping done: the town post down to the shallowest
  // lit lamp from the trip's top to its home it can pay for, and the trip goes
  // on from there; else a scroll of recall back down (the trip starts again
  // from the stairs, oiled). False: neither, it plays on as usual.
  grindLine() {
    this.grindFare();
    const g = this.g, s = g.s, p = g.player, lv = g.level, trip = this.grindTrip;
    const gold = p.gold || 0, to = g.lineDepths().find((x) => x >= trip.top && x <= trip.home && g.lineCost(x) <= gold);
    if (to == null) {
      const rec = this.knownInv('s_recall');
      this.grindEnd(rec ? 'supplied' : 'poor');
      if (!rec) return false;
      this.notes.recalls++; this.log('grind: recall down');
      return g.useItem(rec.id);
    }
    const post = (x, y) => [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]].some(([dx, dy]) => tileAt(lv, x + dx, y + dy) === T.LAMP);
    if (post(p.x, p.y)) {
      trip.lineTo = to;
      g.interact();
      if (g.s.pendingChoice) this.lampChoice();
      trip.lineTo = null;
      if (g.s.depth !== to) { this.grindEnd('poor'); return false; }
      this.notes.grindLine = (this.notes.grindLine || 0) + 1;
      this.log('grind: the line down to', to);
      if (to >= trip.home) this.grindEnd('supplied');
      else { trip.phase = 'sweep'; this.grindBegun(trip.home); }
      return true;
    }
    const path = g.pathTo(post, 400);
    if (path && path.length && g.stepAlong(path)) return true;
    this.grindEnd('poor');
    return false;
  }
  // Home for oil: the fare down to the lamp it wants is put aside (out of
  // p.gold, so no shop spends it) until grindLine pays it; grindFare puts it back.
  grindHoldFare() {
    const g = this.g, p = g.player, T = this.grindTrip;
    if (T?.phase !== 'supply' || this.grindPurse) return;
    const to = g.lineDepths().find((x) => x >= T.top && x <= T.home);
    const fare = to == null ? 0 : g.lineCost(to);
    if (fare && (p.gold || 0) >= fare) { this.grindPurse = fare; p.gold -= fare; }
  }
  grindFare() { if (this.grindPurse) { this.g.player.gold = (this.g.player.gold || 0) + this.grindPurse; this.grindPurse = 0; } }
  // The shallowest lit lamp from the trip's top up to here, when this level's lamp is lit and the fare is there.
  grindHopTo(T) {
    const g = this.g, s = g.s, l = g.level.lamp;
    if (!l?.lit || T.noHop[s.depth] || !g.hopDepths) return null;
    const to = g.hopDepths().filter((t) => t >= T.top && t < s.depth);
    return to.length && (g.player.gold || 0) >= g.hopCost(to[0]) ? to[0] : null;
  }
  // Walk to the lamp's post and take the hop (lampChoice picks it). Falls back to the stairs.
  grindToPost(T, hop) {
    const g = this.g, s = g.s, p = g.player, l = g.level.lamp, d = s.depth;
    if (cheb(p.x, p.y, l.x, l.y) === 1) {
      T.hop = hop;
      g.interact();
      if (g.s.pendingChoice) this.lampChoice();
      T.hop = null;
      if (s.lampRide) { this.notes.grindHops = (this.notes.grindHops || 0) + 1; this.log('grind hop to', hop); return true; }
      T.noHop[d] = true; // refused (something hunting us): the stairs then
      return false;
    }
    const path = g.pathTo((x, y) => cheb(x, y, l.x, l.y) === 1, 300) || this.pathIgnoringMonsters((x, y) => cheb(x, y, l.x, l.y) === 1);
    if (path && path.length && g.stepAlong(path)) return true;
    T.noHop[d] = true;
    return false;
  }
  // Where to look on a level: its room centres, else seen floor every 10 tiles or so.
  grindPoints() {
    const g = this.g, lv = g.level, ok = (x, y) => lv.seen[idx(lv, x, y)] && g.walkableAt(x, y);
    let pts = (lv.rooms || []).filter((r) => r.cx != null && ok(r.cx, r.cy)).map((r) => [r.cx, r.cy]);
    if (pts.length >= 3) return pts;
    pts = [];
    for (let y = 5; y < lv.h; y += 10) for (let x = 5; x < lv.w; x += 10) {
      let best = null;
      for (let dy = -3; dy <= 3 && !best; dy++) for (let dx = -3; dx <= 3 && !best; dx++) if (x + dx > 0 && y + dy > 0 && x + dx < lv.w && y + dy < lv.h && ok(x + dx, y + dy)) best = [x + dx, y + dy];
      if (best) pts.push(best);
    }
    return pts;
  }
  // --- end the sweep ---

  // --- group 7: the Dawn Road (--dawn). Up the stairs ('<' at the level's
  // start) on every depth: travel there by the engine's pathing, through what
  // stands in the way, exploring first if the stairs up were never seen (a
  // depth skipped by a fall). Rests first on the stairs when hurt and nothing
  // is in sight; the hollows are coming, so it does not wait for full health. ---
  climb(inFight = false) {
    const g = this.g, p = g.player, lv = g.level, up = lv.start;
    this.notes.climbSteps = (this.notes.climbSteps || 0) + 1;
    if (!up || lv.tiles[idx(lv, up.x, up.y)] !== T.UPSTAIRS) { this.lastReason = 'road: no stairs up'; return g.wait(); }
    if (p.x === up.x && p.y === up.y) {
      if (p.hp < p.maxHp * ROAD_REST && !p.status.poison && !g.dangers().length) {
        this.resting = true; const r = g.restStep(); if (r === null) return true; g.endRest(); this.resting = false;
      }
      this.log('climb', g.s.depth);
      return g.ascend();
    }
    if (!lv.seen[idx(lv, up.x, up.y)] && !inFight) {
      const r = g.exploreStep();
      if (r === null) { this.lastReason = 'road: explore'; return true; }
      const fr = this.frontierPath();
      if (fr && g.stepAlong(fr)) return true;
    }
    const r = inFight ? 'fight' : g.travelStep(up.x, up.y);
    if (r === null) { this.lastReason = 'road: travel'; return true; }
    if (typeof r === 'string' && BLOCKED.test(r) && this.attackBlocker()) return true;
    const path = this.pathIgnoringMonsters((x, y) => x === up.x && y === up.y);
    if (path && g.stepAlong(path)) return true;
    const fr = this.frontierPath();
    if (fr && g.stepAlong(fr)) return true;
    if (this.umbralUnstick()) return true;
    this.lastReason = 'road: ' + r;
    return g.wait();
  }
  // --- end group 7 ---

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
    // The stone lies where the bot has no seen path to (dropped on an unseen
    // tile): explore towards it instead of waiting for ever (group 7 guard).
    if (stone && !w) {
      const fr = this.frontierPath();
      if (fr && g.stepAlong(fr)) return true;
      const r = g.exploreStep();
      if (r === null) return true;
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
    const g = this.g, lv = g.level, p = g.player, fire = lv.surf;
    const n = lv.w * lv.h, prev = new Int32Array(n).fill(-1);
    const start = idx(lv, p.x, p.y); prev[start] = start;
    // group 4: ice over a canal (src/ice.js) is the canal in waiting. Keep off it
    // while keeping out of the water, and off thin ice always, unless already on ice.
    const ice = lv.ice && lv.ice[start] !== T.CANAL ? lv.ice : null, iceT = lv.iceT;
    // group 5: Wickworks vents (src/works.js) by when we would stand on them: a
    // step d turns from now onto a grate whose line blasts d-1, d or d+1 turns
    // from now is skipped, goal or not (the bfs depth is the turn we get there).
    const vents = lv.works?.runs?.length && g.ventDue ? lv.works : null, depth = vents ? new Int16Array(n) : null;
    // The Remnants at peace (group 9, item 4) are walls: walking through one is a
    // bump, and a second bump attacks.
    const calm = new Set();
    for (const m of g.s.monsters) if (m.peaceful && m.hp > 0) calm.add(idx(lv, m.x, m.y));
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
        if (prev[j] >= 0 || !lv.seen[j] || !g.walkableAt(nx, ny) || calm.has(j)) continue;
        if (avoidTraps && (trapKind(t) || t === T.ALTAR)) continue;
        if (avoidTraps && fire && fire[j] === FIRE_CODE && !isGoal(nx, ny, j)) continue; // group 4: round burning ground when there is a way
        if (ice && ice[j] === T.CANAL && (g.avoidWater || iceT[j] <= ICE.thin + 1) && !isGoal(nx, ny, j)) continue;
        if ((this.tellOnly !== undefined ? this.tellOnly : this.tellCells)?.has(j) && !isGoal(nx, ny, j)) continue; // w2-tells
        if (vents && t === T.GRATE) {
          const due = g.ventDue(nx, ny), d = depth[i] + 1;
          if (due != null) { const per = g.ventRun(nx, ny).period, off = (((due - d) % per) + per) % per; if (off <= 1 || off === per - 1) continue; }
        }
        prev[j] = i; q.push(j);
        if (depth) depth[j] = depth[i] + 1;
      }
    }
    return null;
  }

  // As the engine's explore (exploreStep) judges: only items seen, and a mimic's
  // disguise shown; a mapped tile is unexplored, but not one right beside you.
  frontierPath() {
    const g = this.g;
    const search = this.strict ? (goal) => g.pathTo(goal) : (goal) => this.pathIgnoringMonsters(goal);
    return search(this.frontierGoal());
  }
  frontierGoal() {
    const g = this.g, lv = g.level, p = g.player;
    const guises = new Set((g.guisesShown?.() || []).map((q) => idx(lv, q.x, q.y)));
    return ((x, y) => {
      if (g.s.items.some((it) => it.x === x && it.y === y && it.seen && !g.s.ignore[it.id]) || guises.has(idx(lv, x, y))) return true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        const v = nx >= 0 && ny >= 0 && nx < lv.w && ny < lv.h ? lv.seen[idx(lv, nx, ny)] : 1;
        if (!v || (v === MAPPED && cheb(nx, ny, p.x, p.y) > 1)) return true;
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
  opts.onGame?.(g); // tests: watch the game as it is played (tools/test-walkroad.mjs)
  const census = opts.census ? attachCensus(g) : null; // variety sweep item 7: --census (tools/census.mjs)
  // w3-landmarks: the default bot never shoves, tips, pulls or sits; --landmarks lets it (Bot.useLandmarks).
  g.ignoreLandmarks = !opts.landmarks;
  // group 6: --no-ink switches the Inkdark off for the run (no night wells; src/inkdark.js inkOn).
  g.noInk = !!opts.noInk;
  // Magic and the Chapel, item 2: --no-chapel (the world, not the bot): no wayside candles and no devotion (src/faith.js).
  g.noChapel = !!opts.noChapel;
  // Long game II, item 3: --no-secrets (the world): no district vaults (src/secrets.js).
  g.noSecrets = !!opts.noSecrets;
  // Long game II, item 4: --no-remnants (the world): no Remnants' holds (src/remnants.js).
  g.noRemnants = !!opts.noRemnants;
  // Long game III, item 2: --no-stalls (the world): no district stalls in Emberwell (src/stalls.js).
  g.noStalls = !!opts.noStalls;
  // Long game III, item 5: --no-vigils (the world): no kept lamps (src/kept.js).
  g.noVigils = !!opts.noVigils;
  // Long game III, item 6: --no-deeds (the world): the Warden learns no deeds (src/deeds.js).
  g.noDeeds = !!opts.noDeeds;
  // The sweep, batch "Revisit": --no-revisit (the world): the old restock, no XP taper, no hops, no explore sweep (src/revisit.js).
  g.noRevisit = !!opts.noRevisit;
  const unlockTotals = opts.unlocks ? withLoreTotal(opts.chronicle?.totals, opts.chronicle, reg) : null; // --unlocks
  // group 8: opts.walk (a death record) walks a fallen delver's road on its seed (src/walkroad.js); the CLI never does.
  g.newRun(seed, opts.build ?? botBuild(reg, seed, { ...opts, unlockTotals }), { chronicle: chronicleAtTier(opts.chronicle, opts.tier), ...(opts.walk ? { walk: opts.walk } : {}) }); // w1-chronicle: --campaign carries one
  const bot = new Bot(g, opts);
  // r0-lamp: count lamps whose first light caught something, and what it caught.
  const emit = g.emit;
  g.emit = function emitCounted(e, ...a) {
    if (e === 'firstLight' && a[2]?.length) { bot.notes.firstLight = (bot.notes.firstLight || 0) + 1; bot.notes.firstLightHit = (bot.notes.firstLightHit || 0) + a[2].length; }
    if (e === 'lampLine' && a[0] > 0 && g.s.depth > 0) bot.notes.hops = (bot.notes.hops || 0) + 1; // the sweep: a hop between lit lamps
    return emit.call(this, e, ...a);
  };
  // The sweep, batch "Revisit": newcomers met on kept levels, and XP the taper kept back (both bots).
  const moveIn = g.moveIn;
  g.moveIn = function moveInCounted(...a) { const n = moveIn.apply(this, a); bot.notes.restocked = (bot.notes.restocked || 0) + n; return n; };
  const killXp = g.killXp;
  if (killXp) g.killXp = function killXpCounted(...a) { const k = this.fx.length, xp = killXp.apply(this, a); const e = this.fx.slice(k).find((f) => f.t === 'xpTaper'); if (e) bot.notes.xpTapered = (bot.notes.xpTapered || 0) + e.lost; return xp; };
  const arrive = {}; // the character's level on first reaching each depth (the census for REVISIT.expect)
  let lastTurn = -1, noTurn = 0;
  let progressKey = '', progressTurn = 0;
  const depthTurns = {};
  let stuck = null, error = null;
  let oilOutEver = false;
  // group 5 (kiln measurement): the depth where the lantern first ran dry, and
  // the deepest depth where it was dry (the deep dry rate reads that one).
  let oilOutDepth = null, oilOutMax = null;
  try {
    for (let iter = 0; iter < maxTurns * 4; iter++) {
      // A step that did nothing (a level-up or a choice pending mid-step makes
      // actions return false) is not the end of the run: only the game being
      // over is. The no-op and no-progress detectors below catch the rest.
      bot.step();
      if (g.s.over) break;
      const s = g.s, p = g.player;
      if (p.oil <= 0 && !oilOutEver) { oilOutEver = true; }
      if (p.oil <= 0 && s.depth > 0) { oilOutDepth ??= s.depth; oilOutMax = Math.max(oilOutMax || 0, s.depth); }
      depthTurns[s.depth] = (depthTurns[s.depth] || 0) + (s.turn !== lastTurn ? 1 : 0);
      if (s.depth > 0 && arrive[s.depth] == null) arrive[s.depth] = p.level;
      if (bot.grindTrip && s.turn !== lastTurn) bot.notes.grindTurns = (bot.notes.grindTurns || 0) + 1;
      if (s.turn === lastTurn) { if (++noTurn > 200) { stuck = { kind: 'no-op loop', reason: bot.lastReason }; break; } }
      else noTurn = 0;
      lastTurn = s.turn;
      const seen = g.level.seen.reduce((a, b) => a + b, 0);
      const key = `${s.depth}|${seen}|${p.xp}|${p.inv.length}|${p.inv.reduce((a, it) => a + it.qty, 0)}|${s.stats.gold}|${p.gold}|${s.stats.deepest}`;
      if (key !== progressKey || bot.resting) { progressKey = key; progressTurn = s.turn; }
      else if (s.turn - progressTurn > stuckTurns) { stuck = { kind: 'no progress', reason: bot.lastReason }; break; }
      if (s.turn > maxTurns) { stuck = { kind: 'turn limit', reason: bot.lastReason }; break; }
    }
    // The loop cap can come before the turn limit when the bot takes many
    // no-turn steps (town, choices): that run is stuck too, never uncounted.
    if (!g.s.over && !stuck) stuck = { kind: 'step limit', reason: bot.lastReason };
  } catch (e) {
    error = e;
  }
  if (bot.grindTrip) { if (g.s.over && !g.s.won) bot.notes.grindDeaths = (bot.notes.grindDeaths || 0) + 1; bot.grindEnd('over'); }
  const sum = g.summary();
  return {
    seed, won: g.s.won, over: g.s.over, walk: g.s.walk ? { ...g.s.walk } : null, depth: g.s.depth, level: g.player.level, turn: g.s.turn,
    ancestry: g.s.ancestry, calling: g.s.kit,
    deathBy: g.s.deathBy, stuck: stuck && { ...stuck, depth: g.s.depth, x: g.player.x, y: g.player.y }, error,
    oilOut: oilOutEver, oilOutTurns: bot.notes.oilOutTurns, oilOutDepth, oilOutMax, deepest: g.s.stats.deepest, notes: bot.notes, depthTurns, score: sum.score, kills: sum.kills,
    legend: g.s.legend ? JSON.parse(JSON.stringify(g.s.legend)) : null,
    hp: g.player.hp, maxHp: g.player.maxHp,
    summary: sum, chronOut: g.s.chronOut || [], memories: (g.s.memories || []).map((m) => m.id),
    lamps: Object.keys(g.s.lamps || {}).length, // w3-lamps
    // w5-polish: where it ended, and whether the lantern was dry when it did.
    // oilAtEnd is the raw value: a lantern with 0.4 left was still burning.
    // lampsLit asks w3-lamps' game.lampsLit() (cross-chunk call: null without it).
    district: g.level?.district || districtOf(g.s.depth)?.id || null, oilAtEnd: g.player.oil,
    lampsLit: g.lampsLit?.() ?? null,
    arrive, // the sweep: level on first reaching each depth
    ...(census ? { census } : {}),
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
    // Runs that are none of win, death, stuck or error: should always be 0.
    uncounted: results.filter((r) => !r.over && !r.stuck && !r.error).length,
    deepestQ1: quantile(deepest, 0.25), deepestMedian: quantile(deepest, 0.5), deepestQ3: quantile(deepest, 0.75),
    avgTurns: n ? Math.round(results.reduce((a, r) => a + r.turn, 0) / n) : 0,
    oilStarved: deaths.filter((r) => r.oilAtEnd <= 0).length,
    oilOut: results.filter((r) => r.oilOut).length, // runs whose lantern ran dry at least once
    lampsPerRun: lamps.length ? lamps.reduce((a, r) => a + r.lampsLit, 0) / lamps.length : null,
    ...deepDry(results),
    deathsByCause: tally(deaths, (r) => r.deathBy || 'unknown'),
    deathsByDistrict: tally(deaths, (r) => r.district || 'unknown'),
    // group 7: the Dawn Road (only --dawn takes it): runs that set out, reached Emberwell, fell on the way.
    road: roadTally(results),
    byCalling: Object.fromEntries(Object.entries(tally(results, (r) => r.calling || '-')).map(([k, c]) => [k, { runs: c, wins: results.filter((r) => (r.calling || '-') === k && r.won).length }])),
  };
}
// group 5 (kiln measurement): among runs that reached depth 11, how many ran
// dry at depth 9 or deeper (the Wickworks kilns sit at 9-10).
export function deepDry(results) {
  const reached = results.filter((r) => (r.deepest ?? r.summary?.deepest ?? r.depth) >= 11);
  const dry = reached.filter((r) => (r.oilOutMax ?? 0) >= 9).length;
  return { deepReached: reached.length, deepDry: dry, deepDryRate: reached.length ? dry / reached.length : 0 };
}
// The Dawn Road from the run summaries: { taken, home, fell, homeRate, homeLow, homeHigh, ofRuns }.
export function roadTally(results) {
  const taken = results.filter((r) => r.summary?.road);
  const home = taken.filter((r) => r.summary.ending === 'dawn').length, fell = taken.filter((r) => r.summary.ending === 'road').length;
  const [lo, hi] = wilson(home, taken.length);
  return { taken: taken.length, home, fell, homeRate: taken.length ? home / taken.length : 0, homeLow: lo, homeHigh: hi, ofRuns: results.length ? home / results.length : 0,
    fellAt: tally(taken.filter((r) => r.summary.ending === 'road'), (r) => r.summary.road.fell?.depth ?? r.depth) };
}
const sortDesc = (t) => Object.entries(t).sort((a, b) => b[1] - a[1]);
// --- end w5-polish ---

// The sweep, batch "Revisit": the notes the restock, the taper and --grind leave, for --json.
const REVISIT_NOTES = ['restocked', 'xpTapered', 'hops', 'grindTrips', 'grindTurns', 'grindKills', 'grindXp', 'grindHops', 'grindDeaths', 'grindSupply', 'grindLine', 'stairEscape', 'fled', 'boxedIn', 'boxedFight']; // the sweep (B4, B9): stair escapes, flights and boxed-in escapes too (merge review, sim-284: and fights out)
export function revisitNotes(notes = {}) { const o = {}; for (const k of REVISIT_NOTES) if (notes[k]) o[k] = notes[k]; return o; }
// Median character level on first reaching each depth (r.arrive), for the REVISIT.expect check.
export function arriveMedians(results, depths = [5, 9, 11, 13, 15]) {
  const o = {};
  for (const d of depths) { const a = results.map((r) => r.arrive?.[d]).filter((v) => v != null); o[d] = a.length ? median(a) : null; }
  return o;
}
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
  out.push(`Ran dry at depth 9 or deeper, among runs reaching 11: ${H.deepDry}/${H.deepReached} (${pct(H.deepDry, H.deepReached)})`);
  if (H.road.taken) out.push(`Dawn Road: ${H.road.taken} took it, ${H.road.home} reached Emberwell (${pct(H.road.home, H.road.taken)} of those, 95% interval ${(100 * H.road.homeLow).toFixed(1)}-${(100 * H.road.homeHigh).toFixed(1)}%; ${pct(H.road.home, n)} of all runs), ${H.road.fell} fell on the way (by depth: ${Object.entries(H.road.fellAt).sort((a, b) => b[0] - a[0]).map(([d, c]) => `${d}:${c}`).join(' ')})`);
  out.push('Deaths by district: ' + DISTRICTS.filter((d) => H.deathsByDistrict[d.id]).map((d) => `${d.name.replace(/^The /, '')} ${H.deathsByDistrict[d.id]}`).join(', '));
  out.push('Deaths by cause: ' + sortDesc(H.deathsByCause).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(', '));
  // --- end w5-polish ---
  out.push(`Median turns: ${median(results.map((r) => r.turn))}   median depth: ${median(results.map((r) => r.depth))}   median level: ${median(results.map((r) => r.level))}`);
  // The sweep, batch "Revisit": the level on arrival (REVISIT.expect), and what going back up brought.
  const am = arriveMedians(results), sumN = (k) => results.reduce((a, r) => a + (r.notes?.[k] || 0), 0);
  out.push(`Level on first reaching a depth (median): ${Object.entries(am).map(([d, v]) => `${d}:${v ?? '-'}`).join(' ')} (REVISIT.expect ${[5, 9, 11, 13, 15].map((d) => REVISIT.expect[d]).join('/')})`);
  out.push(`Revisits: newcomers met ${(sumN('restocked') / Math.max(1, n)).toFixed(1)} a run, XP the taper kept back ${(sumN('xpTapered') / Math.max(1, n)).toFixed(1)} a run, hops ${sumN('hops')}` + (sumN('grindTrips') ? `; --grind: ${(sumN('grindTrips') / n).toFixed(2)} trips a run (median ${median(results.map((r) => r.notes?.grindTrips || 0))}), ${(sumN('grindTurns') / n).toFixed(0)} turns, ${(sumN('grindKills') / n).toFixed(1)} kills and ${(sumN('grindXp') / n).toFixed(0)} XP a run on trips, ${sumN('grindHops')} hops, ${sumN('grindDeaths')} died on a trip` : ''));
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
  for (const k of ['runs', 'wins', 'winRate', 'winLow', 'winHigh', 'deaths', 'stuck', 'errors', 'deepestQ1', 'deepestMedian', 'deepestQ3', 'avgTurns', 'oilStarved', 'oilOut', 'deepReached', 'deepDry', 'deepDryRate', 'lampsPerRun']) {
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

// --- r0-tools: the A/B report line, the long-game budget, campaign windows ---
// Behaviour flags: each makes the bot do something the default bot does not.
// Given one, the sim plays the same seeds with the default bot as well and
// prints the A/B line (--no-ab plays the flagged bot only). Later flags
// (--ride) join this list.
export const BEHAVIOUR_FLAGS = ['--landmarks', '--swim', '--no-flash', '--no-lens', '--no-ink', '--old-lens', '--no-ranged', '--no-rite', '--no-cast', '--no-chapel', '--no-bless', '--no-secrets', '--no-remnants', '--no-stalls', '--alt-kits', '--no-vigils', '--ride', '--no-deeds', '--grind', '--no-revisit', '--old-scrolls'];
// The long-game budget (roadmap.md): a veteran may win at most this much more often.
export const BUDGET_PTS = 2;
export const BAND = [0.08, 0.12];

// Two-sided exact sign test: the chance of a split at least this uneven if
// either side were as likely to win a seed the other lost.
export function signTest(k1, k2) {
  const n = k1 + k2;
  if (!n) return 1;
  const k = Math.min(k1, k2);
  let logC = 0, sum = 0; // logC = log C(n, i)
  for (let i = 0; i <= k; i++) {
    if (i > 0) logC += Math.log(n - i + 1) - Math.log(i);
    sum += Math.exp(logC - n * Math.LN2);
  }
  return Math.min(1, 2 * sum);
}
const rateOf = (H) => ({ runs: H.runs, wins: H.wins, rate: H.winRate, low: H.winLow, high: H.winHigh });
// Compare two sets of results (A the baseline, B the variant). Runs with the
// same seed are paired: the sign test asks whether B wins the seeds A loses
// more often than the other way round, which is surer than comparing the
// intervals when the seeds are shared. Without shared seeds it falls back to
// the intervals (beyond chance only if they do not overlap).
export function abCompare(A, B) {
  const a = rateOf(headline(A)), b = rateOf(headline(B));
  const bySeed = new Map(A.map((r) => [r.seed, r]));
  let paired = 0, onlyA = 0, onlyB = 0;
  for (const r of B) {
    const q = bySeed.get(r.seed);
    if (!q) continue;
    paired++;
    if (r.won && !q.won) onlyB++;
    else if (q.won && !r.won) onlyA++;
  }
  const p = paired ? signTest(onlyA, onlyB) : null;
  return { a, b, change: b.rate - a.rate, paired, onlyA, onlyB, p, beyondChance: paired ? p < 0.05 : a.high < b.low || b.high < a.low };
}
// The one A/B line every behaviour flag (and --band) prints.
export function abLine(ab, nameA, nameB, label) {
  const pc = (x) => `${(100 * x).toFixed(1)}%`;
  const side = (n, s) => `${n} ${pc(s.rate)} (${s.wins}/${s.runs}, 95% ${pc(s.low)}-${pc(s.high)})`;
  const d = 100 * ab.change;
  const tail = ab.paired
    ? `same seeds won by only one side: ${ab.onlyA} ${nameA}, ${ab.onlyB} ${nameB} (sign test p=${ab.p.toFixed(3)})`
    : 'no shared seeds (intervals compared)';
  return `A/B ${label}: ${side(nameA, ab.a)} | ${side(nameB, ab.b)} | change ${d >= 0 ? '+' : ''}${d.toFixed(1)} pts | ${tail}: ${ab.beyondChance ? 'MORE than chance' : 'within chance'}`;
}
// --band: the long-game budget check on an A/B of empty against veteran.
// The question is not "is there any difference?" (the sign test in abLine) but
// "is the difference more than BUDGET_PTS?", so the verdict comes from a 95%
// interval for the difference itself. Paired seeds: d = (onlyB - onlyA) / n,
// se = sqrt(onlyA + onlyB - n d^2) / n (each seed's difference is -1, 0 or 1).
// Unpaired: the two rates' own standard errors. OVER only when the whole
// interval is above the budget, within only when the whole interval is at or
// under it; anything else is not a verdict yet.
export function budgetVerdict(ab) {
  const lim = BUDGET_PTS / 100;
  let d, se;
  if (ab.paired) {
    const n = ab.paired;
    d = (ab.onlyB - ab.onlyA) / n;
    se = Math.sqrt(Math.max(0, ab.onlyA + ab.onlyB - n * d * d)) / n;
  } else {
    d = ab.change;
    const v = (s) => (s.runs ? (s.rate * (1 - s.rate)) / s.runs : 0);
    se = Math.sqrt(v(ab.a) + v(ab.b));
  }
  const low = d - 1.96 * se, high = d + 1.96 * se;
  const verdict = low > lim ? 'over' : high <= lim ? 'within' : 'unsure';
  return { d, se, low, high, verdict };
}
// opts.unlocks: --unlocks was given, so the two halves play different callings.
export function budgetLine(ab, opts = {}) {
  const pc = (x) => `${(100 * x).toFixed(1)}%`;
  const pts = (x) => `${x >= 0 ? '+' : ''}${(100 * x).toFixed(1)}`;
  const inBand = (s) => s.rate >= BAND[0] && s.rate <= BAND[1];
  const v = budgetVerdict(ab);
  const span = `95% interval ${pts(v.low)} to ${pts(v.high)} pts`;
  const verdict = v.verdict === 'over' ? `OVER budget (${span}, all of it past the budget)`
    : v.verdict === 'within' ? `within budget (${span})`
    : `not a verdict yet (${span}, which reaches ${v.d * 100 > BUDGET_PTS ? 'back inside' : 'past'} the budget): more runs would settle it`;
  return `Long-game budget: the veteran wins ${pts(v.d)} pts more than a new player (budget +${BUDGET_PTS}): ${verdict}`
    + `. Empty ${pc(ab.a.rate)} ${inBand(ab.a) ? 'inside' : 'OUTSIDE'} the ${pc(BAND[0])}-${pc(BAND[1])} band; veteran ${pc(ab.b.rate)} ${inBand(ab.b) ? 'inside' : 'outside'} it.`
    + (opts.unlocks ? ' Caveat: with --unlocks each half plays only the callings its Chronicle has opened (the empty half is all Wanderers), so this gap mixes the calling mix with what the veteran carries. Drop --unlocks to measure the carry-over alone.' : '');
}
// Campaign results (r.campaign, r.night) pooled into windows of `size` nights.
export function campaignWindows(results, campaigns = 1, size = 10) {
  const last = Math.max(0, ...results.map((r) => r.night || 0));
  const out = [];
  for (let from = 1; from <= last; from += size) {
    const w = results.filter((r) => r.night >= from && r.night < from + size);
    const H = headline(w), mem = {}, gut = {};
    for (const r of w) { for (const id of r.memories || []) mem[id] = (mem[id] || 0) + 1; for (const [k, v] of Object.entries(r.notes || {})) if (k.startsWith('gutter')) gut[k] = (gut[k] || 0) + v; }
    out.push({ from, to: Math.min(last, from + size - 1), campaigns, runs: H.runs, wins: H.wins, rate: H.winRate, low: H.winLow, high: H.winHigh, deepestMedian: H.deepestMedian, memories: mem, gutters: gut, callings: Object.keys(H.byCalling).length });
  }
  return out;
}
export function campaignReport(results, campaigns = 1) {
  const pc = (x) => `${(100 * x).toFixed(1)}%`;
  const out = [`Campaign: ${campaigns} campaign${campaigns === 1 ? '' : 's'} of ${Math.max(0, ...results.map((r) => r.night || 0))} nights. Windows of 10 nights, all campaigns pooled (wins, 95% interval, median deepest, callings played, memories, gutter choices):`];
  const W = campaignWindows(results, campaigns);
  for (const w of W) out.push(`  nights ${String(w.from).padStart(3)}-${String(w.to).padEnd(3)} wins ${w.wins}/${w.runs} ${pc(w.rate).padStart(6)} (${pc(w.low)}-${pc(w.high)})  median deepest ${w.deepestMedian}  callings ${w.callings}  memories ${Object.entries(w.memories).map(([k, v]) => `${k}:${v}`).join(' ') || '-'}  ${Object.entries(w.gutters).map(([k, v]) => `${k}:${v}`).join(' ')}`);
  const ends = results.filter((r) => r.chronAfter);
  for (const r of ends.slice(0, 5)) out.push(`  campaign ${r.campaign}: after ${r.chronAfter.night} nights: line ${r.chronAfter.line}, gutters ${r.chronAfter.gutters}, freed lines ${r.chronAfter.freedLines}, candles on Ama's wall ${r.chronAfter.candles ?? 0}, pages of the Long Night ${r.chronAfter.pages ?? 0}, the Warden remembers ${r.chronAfter.wardenMemory.join(', ') || 'nobody'}`);
  if (ends.length > 5) out.push(`  (and ${ends.length - 5} more campaigns)`);
  if (W.length >= 2) {
    const first = results.filter((r) => r.night >= W[0].from && r.night <= W[0].to), lastW = W[W.length - 1];
    const late = results.filter((r) => r.night >= lastW.from && r.night <= lastW.to);
    out.push(abLine(abCompare(first, late), `nights ${W[0].from}-${W[0].to}`, `nights ${lastW.from}-${lastW.to}`, 'campaign'));
  }
  return out.join('\n');
}
// --- end r0-tools ---

// ---------------------------------------------------------------------------
const isMain = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sim.mjs');
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
  const flag = (name) => args.includes(name);
  const runs = runCountArg(args, 100);
  const prefix = opt('--seed-prefix', 'sim');
  const exact = opt('--seed', null);
  // --- w5-polish: --compare, --tune and --json ---
  if (flag('--compare')) { const i = args.indexOf('--compare'); console.log(compareResults(JSON.parse(readFileSync(args[i + 1], 'utf8')), JSON.parse(readFileSync(args[i + 2], 'utf8')), args[i + 1].split('/').pop(), args[i + 2].split('/').pop())); process.exit(0); }
  const tunes = args.flatMap((a, i) => (a === '--tune' ? [args[i + 1]] : []));
  const tuned = [], later = [];
  // The bot's own knobs (this file, not the game): GRIND.<name>=value (the sweep's
  // --grind bot) and BOT_SCROLLS.<name>=value (the bot scroll pass).
  const BOT_TABLES = { GRIND, BOT_SCROLLS }, botTune = (t) => /^(GRIND|BOT_SCROLLS)\./.test(t.trim());
  for (const t of tunes.filter(botTune)) {
    const name = t.trim().split('.')[0], [k, v] = t.trim().slice(name.length + 1).split('='), tbl = BOT_TABLES[name];
    if (!(k in tbl) || !Number.isFinite(Number(v))) { console.error(`--tune ${t}: ${name} has ${Object.keys(tbl).join(', ')}, each a number`); process.exit(2); }
    tuned.push(`${name}.${k}: ${tbl[k]} -> ${Number(v)}`); tbl[k] = Number(v);
  }
  for (const t of tunes.filter((x) => !botTune(x))) { try { if (FILTER_TUNES[t.split('=')[0].trim()] || /^(item|freqKind)\./.test(t.trim())) later.push(t); else tuned.push(applyTune(t)); } catch (e) { console.error(e.message); process.exit(2); } }
  const reg = makeRegistry(!flag('--no-mods'));
  for (const t of later) tuned.push(applyTune(t, reg));
  // An unknown calling, ancestry or lens id would quietly play the default
  // (validateBuild falls back to the first; a list drops it; a lens with no
  // price is never bought): name the known ids and stop, as a bad --tune does (bot-5).
  {
    const bad = [], cal = opt('--calling', null), anc = opt('--ancestry', null), lens = opt('--bot-lens', null);
    if (cal != null && cal !== 'all') for (const id of cal.split(',').map((x) => x.trim()).filter(Boolean)) if (!reg.calling?.[id]) bad.push(`--calling: no calling '${id}' (known: all, ${reg.callings.map((d) => d.id).join(', ')})`);
    if (anc != null && anc !== 'random' && !reg.ancestry?.[anc]) bad.push(`--ancestry: no ancestry '${anc}' (known: random, ${reg.ancestries.map((d) => d.id).join(', ')})`);
    if (lens != null && reg.item[lens]?.kind !== 'lens') bad.push(`--bot-lens: no lens '${lens}' (known: ${Object.values(reg.item).filter((d) => d.kind === 'lens').map((d) => d.id).join(', ')})`);
    if (bad.length) { for (const b of bad) console.error(b); process.exit(2); }
  }
  if (tuned.length && !flag('--json') && !flag('--slice')) console.log('Tuned: ' + tuned.join('; '));
  // --- end w5-polish ---
  // --- r0-tools: one way to play a set of runs, in this process or in --jobs N children ---
  // The run options come from an argument list, so a child (--slice) and each
  // half of an A/B read them the same way.
  const t0 = Date.now();
  const slice = opt('--slice', null); // internal: 'i/n' plays every n-th seed (or campaign) from i and prints raw results
  const jobs = Math.max(1, Number(opt('--jobs', 1)));
  const campaign = Number(opt('--campaign', 0)); // w1-chronicle: N nights in a row, carrying the Chronicle
  const campaigns = campaign > 0 ? Math.max(1, Number(opt('--campaigns', 1))) : 0;
  const runOptsFrom = (list) => {
    const o = (name, def) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : def; };
    const f = (name) => list.includes(name);
    return {
      verbose: f('--verbose') && !slice, trace: f('--trace'), logErr: !!slice || f('--json'), maxTurns: Number(o('--max-turns', 60000)), strict: f('--strict'),
      calling: o('--calling'), ancestry: o('--ancestry'), baseline: f('--baseline'),
      dawn: f('--dawn'), landmarks: f('--landmarks'), swim: f('--swim'), noFlash: f('--no-flash'), noLens: f('--no-lens'), oldLens: f('--old-lens'), noRanged: f('--no-ranged'), noRite: f('--no-rite'), noBless: f('--no-bless'), noCast: f('--no-cast'), botLens: o('--bot-lens', null), noInk: f('--no-ink'), noChapel: f('--no-chapel'), noSecrets: f('--no-secrets'), noRemnants: f('--no-remnants'), noStalls: f('--no-stalls'), altKits: f('--alt-kits'), noVigils: f('--no-vigils'), ride: f('--ride'), noDeeds: f('--no-deeds'), grind: f('--grind'), noRevisit: f('--no-revisit'), oldScrolls: f('--old-scrolls'), tier: Math.max(0, Math.floor(Number(o('--tier', 0)) || 0)), unlocks: f('--unlocks'), census: f('--census'), chronicle: o('--chronicle', null),
    };
  };
  // The units of work: seeds, or campaigns (each N seeds played in order).
  const units = campaign > 0 ? Array.from({ length: campaigns }, (_, k) => k) : exact ? [exact] : Array.from({ length: runs }, (_, i) => `${prefix}-${i}`);
  const campaignSeed = (k, i) => (k === 0 ? `${prefix}-c${i}` : `${prefix}-k${k}-c${i}`); // campaign 0 keeps the old seeds
  const chronCache = {};
  const startChron = (name) => (name || campaign > 0 ? structuredClone(chronCache[name || 'empty'] ||= chronicleFor(name || 'empty', reg)) : undefined);
  function playUnit(u, ro) {
    const say = (r) => { if (ro.verbose || exact) (ro.logErr ? console.error : console.log)(`${r.seed}: ${r.won ? 'WON' : r.stuck ? 'STUCK ' + r.stuck.kind : r.error ? 'ERROR ' + r.error.message : 'died to ' + r.deathBy} depth ${r.depth} L${r.level} turn ${r.turn}${r.oilOut ? ' (oil ran out)' : ''}`); };
    if (!(campaign > 0)) { const r = playRun(reg, u, { ...ro, chronicle: startChron(ro.chronicle) }); say(r); return [r]; }
    let chron = startChron(ro.chronicle);
    const out = [];
    for (let i = 0; i < campaign; i++) {
      const r = playRun(reg, campaignSeed(u, i), { ...ro, chronicle: chron });
      r.campaign = u; r.night = i + 1;
      chron = advanceChronicle(chron, r.summary, r.chronOut).chron;
      say(r); out.push(r);
    }
    out[out.length - 1].chronAfter = { night: chron.night, line: chron.line.length, gutters: chron.gutters.length, freedLines: chron.flags.freedLines || 0, candles: (chron.flags.candles || []).length, pages: (chron.flags.longNight?.told || []).length, wardenMemory: chron.wardenMemory };
    return out;
  }
  async function playAll(list) {
    const ro = runOptsFrom(list);
    if (jobs <= 1 || slice) return units.flatMap((u) => playUnit(u, ro));
    const { spawn } = await import('node:child_process');
    const pass = list.filter((a, k) => !['--jobs', '--json', '--band', '--no-ab'].includes(a) && list[k - 1] !== '--jobs');
    const n = Math.min(jobs, units.length);
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((res, rej) => {
      const ch = spawn(process.execPath, [process.argv[1], ...pass, '--slice', `${i}/${n}`], { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = '';
      ch.stdout.on('data', (d) => { out += d; });
      // The child's results are its last line (any trace or progress line goes to stderr; bot-4).
      ch.on('close', (code) => { try { res(JSON.parse(out.trimEnd().split('\n').pop())); } catch (e) { rej(new Error(`job ${i} failed (exit ${code})`)); } });
    })));
    const all = parts.flat();
    for (const r of all) if (r.error) r.error = Object.assign(new Error(r.error.message), { stack: r.error.stack });
    if (campaign > 0) return all.sort((a, b) => a.campaign - b.campaign || a.night - b.night);
    const bySeed = new Map(all.map((r) => [r.seed, r]));
    return units.map((seed) => bySeed.get(seed));
  }
  if (slice) {
    const [i, n] = slice.split('/').map(Number);
    const mine = units.filter((_, k) => k % n === i);
    const ro = runOptsFrom(args);
    const results = mine.flatMap((u) => playUnit(u, ro));
    // A child writes its results and stops (process.exit would cut a long write short).
    process.stdout.write(JSON.stringify(results.map((r) => ({ ...r, error: r.error ? { message: r.error.message, stack: r.error.stack } : null }))) + '\n');
  } else {
    // What to play: once, or twice for an A/B. --band: the same seeds from an
    // empty and from the veteran Chronicle. A behaviour flag (--landmarks, --swim): the
    // same seeds with the default bot and the flagged one (--no-ab: flagged only).
    const behaviour = BEHAVIOUR_FLAGS.filter((f) => flag(f));
    const without = (list, drop) => list.filter((a, k) => !drop.includes(a) && !(list[k - 1] === '--chronicle' && drop.includes('--chronicle')));
    let halves = null;
    if (flag('--band')) halves = [{ name: 'empty Chronicle', args: [...without(args, ['--band', '--chronicle']), '--chronicle', 'empty'] }, { name: 'veteran Chronicle', args: [...without(args, ['--band', '--chronicle']), '--chronicle', 'veteran'] }];
    else if (behaviour.length && !flag('--no-ab')) halves = [{ name: 'default bot', args: without(args, behaviour) }, { name: behaviour.join(' '), args }];
    else if (Number(opt('--tier', 0)) > 0 && !flag('--no-ab')) {
      // --tier K: the same seeds one tier down (tier 0 is the game as it is).
      const k = Math.floor(Number(opt('--tier', 0))), at = args.indexOf('--tier');
      const down = k - 1 > 0 ? args.map((a, i) => (i === at + 1 ? String(k - 1) : a)) : args.filter((a, i) => i !== at && i !== at + 1);
      halves = [{ name: `tier ${k - 1}`, args: down }, { name: `tier ${k}`, args }];
    }
    const A = halves ? await playAll(halves[0].args) : null;
    const results = await playAll(halves ? halves[1].args : args);
    const ab = halves ? abCompare(A, results) : null;
    const abText = halves ? abLine(ab, halves[0].name, halves[1].name, flag('--band') ? 'band' : behaviour.length ? behaviour.join(' ').replace(/^--/, '') : `tier ${opt('--tier')}`) : null;
    const budget = flag('--band') ? budgetLine(ab, { unlocks: flag('--unlocks') }) : null;
    if (flag('--json')) { // --- w5-polish ---
      const runsOut = (list) => list.map((r) => ({ seed: r.seed, calling: r.calling, ancestry: r.ancestry, won: !!r.won, ending: r.summary?.ending || null, depth: r.depth, deepest: r.summary?.deepest, district: r.district, turn: r.turn, level: r.level, deathBy: r.deathBy || null, oilAtEnd: Math.round(r.oilAtEnd * 10) / 10, oilOut: !!r.oilOut, oilOutDepth: r.oilOutDepth ?? null, oilOutMax: r.oilOutMax ?? null, lampsLit: r.lampsLit, arrive: r.arrive, revisit: revisitNotes(r.notes), stuck: r.stuck ? `${r.stuck.kind}: ${r.stuck.reason}` : null, error: r.error ? String(r.error.message) : null, ...(r.campaign != null ? { campaign: r.campaign, night: r.night } : {}) }));
      const out = { args: args.filter((a) => a !== '--json'), tuned, seconds: (Date.now() - t0) / 1000, headline: headline(results), runs: runsOut(results) };
      if (halves) Object.assign(out, { ab: { ...ab, names: [halves[0].name, halves[1].name], line: abText, budget }, base: { headline: headline(A), runs: runsOut(A) } });
      if (campaign > 0) out.campaign = campaignWindows(results, campaigns);
      if (flag('--census')) out.census = sumCensus(results);
      console.log(JSON.stringify(out, null, 1));
    } else {
      if (campaign > 0) console.log(campaignReport(results, campaigns));
      if (halves) console.log(`Report for the ${halves[1].name} runs only (the ${halves[0].name} runs are summed up in the A/B line below):`);
      console.log(report(results));
      if (flag('--census')) console.log(censusReport(results, reg));
      if (abText) console.log(abText);
      if (budget) console.log(budget);
      console.log(`(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }
    if (results.some((r) => r.error) || A?.some((r) => r.error)) process.exitCode = 1;
  }
  // --- end r0-tools ---
}
