# Modding Lanternfall

Everything in the game (monsters, uniques, items, relics, perks, ancestries, callings, special
rooms, level themes, shrine gifts, the shops of Emberwell, the districts of the city, flame
memories and sounds) is plain data in `src/data/`.

The game's own newer features are built the same way a mod is: each is a **content pack**
in `src/packs/` (the lantern, the districts, the Line of the Flame), set up through the same
`api` before any mods. So the packs are worked examples too: read `src/packs/flame.js` to see
events and filters doing real work.

You can change the game in two ways:

1. **Edit the data files directly.** Quickest for tuning numbers. The main balance numbers are
   listed in one place, `src/data/tuning.js`, with where each one lives; `node tools/sim.mjs
   --tune name=value` tries a change without editing anything.
2. **Write a mod** in `mods/`. Better for anything you want to switch on and off,
   or share, because it leaves the base game untouched.

## Contents

- [Lessons](#lessons) and [Exercises](#exercises)
- [Writing a mod](#writing-a-mod)
  - [Loading a mod from a file](#loading-a-mod-from-a-file)
- [Characters](#characters)
  - [Alternate kits](#alternate-kits)
- [Monster fields](#monster-fields)
- [Item fields](#item-fields)
- [Events](#events)
- [Monster abilities](#monster-abilities)
- [Launchers and ammunition](#launchers-and-ammunition)
- [Bounties](#bounties)
- [Town and shops](#town-and-shops)
- [Uniques](#uniques)
- [Boss phases](#boss-phases)
- [Relics](#relics)
- [Special rooms](#special-rooms)
- [Level themes](#level-themes)
- [Districts](#districts)
- [Traps](#traps)
- [Shrine gifts](#shrine-gifts)
- [The Dawnstone's endings](#the-dawnstones-endings)
- [The Dawn Road home](#the-dawn-road-home)
- [The Keeper ending](#the-keeper-ending)
- [Useful game methods for mods](#useful-game-methods-for-mods)
- [Testing your mod](#testing-your-mod)
- [Filters and events](#filters-and-events)
- [The lantern dial](#the-lantern-dial)
- [Lightview](#lightview)
- [Lantern arts: Flash and Lance](#lantern-arts-flash-and-lance)
- [Spells and prayers](#spells-and-prayers)
  - [Devotion, wayside candles and prayers](#devotion-wayside-candles-and-prayers)
  - [Sister Ama's blessings](#sister-amas-blessings)
  - [Reliquaries and holy relics](#reliquaries-and-holy-relics)
- [Lenses](#lenses)
- [Trade-offs and curses](#trade-offs-and-curses)
- [Umbral architecture](#umbral-architecture)
- [The knock](#the-knock)
- [Echoes and the Codex](#echoes-and-the-codex)
- [District secrets](#district-secrets)
- [The Remnants](#the-remnants)
- [The Chronicle](#the-chronicle)
- [Flame memories](#flame-memories)
- [Sounds](#sounds)
- [Photic temperaments and habits](#photic-temperaments-and-habits)
- [Tells](#tells)
- [Callouts](#callouts)
- [The Lore of Ruin](#the-lore-of-ruin)
- [Hints](#hints)
- [Writing a level generator](#writing-a-level-generator)
- [City lamps and the lamp line](#city-lamps-and-the-lamp-line)
- [Going back up: restocks, the XP taper and hops](#going-back-up-restocks-the-xp-taper-and-hops)
- [What stops explore and rest, and the pack's letters](#what-stops-explore-and-rest-and-the-packs-letters)
- [The stairs: a turn, and what follows](#the-stairs-a-turn-and-what-follows)
- [The Warden remembers](#the-warden-remembers)
  - [The Warden's long memory: tiers](#the-wardens-long-memory-tiers)
  - [The Warden remembers more: deeds](#the-warden-remembers-more-deeds)
- [Landmarks: draw a room in ASCII](#landmarks-draw-a-room-in-ascii)
- [Surfaces: oil, fire and smoke](#surfaces-oil-fire-and-smoke)
- [Weapon arts: shove and hook](#weapon-arts-shove-and-hook)
- [Arms with a gift](#arms-with-a-gift)
- [Rings, charms and lenses with a stranger gift](#rings-charms-and-lenses-with-a-stranger-gift)
- [Ice: frozen water](#ice-frozen-water)
- [The Wickworks: bellows vents and lamp kilns](#the-wickworks-bellows-vents-and-lamp-kilns)
- [Rootward: root walls, hanging roots and regrowth](#rootward-root-walls-hanging-roots-and-regrowth)
- [Inkdark: night wells and creeping ink](#inkdark-night-wells-and-creeping-ink)
- [The phone layout](#the-phone-layout)
- [Playing with a finger](#playing-with-a-finger)

## Lessons

Some sections are written as short lessons, each with a worked example you can
type in and run. If you are teaching (or learning) with Lanternfall, this is a
sensible order. Each line says what you will learn.

1. [Writing a mod](#writing-a-mod). Your first mod: what `setup(api)` is, and how to switch a mod on and off.
2. [Filters and events](#filters-and-events). How one rule can change the game everywhere: fold a value through filters, react to events.
3. [The lantern dial](#the-lantern-dial). Reading a table of numbers that drives a whole system, and changing it safely.
4. [The Lore of Ruin](#the-lore-of-ruin). Adding a journal entry and deciding the moment a player earns it.
5. [Hints](#hints). Teaching the player once: a condition, a line of text, and the facts a hint can look at.
6. [Tells](#tells). Describing a behaviour as data (a shape, a wind-up, a blow) instead of code.
7. [Photic temperaments and habits](#photic-temperaments-and-habits). Giving monsters a relationship with light using a few data fields.
8. [City lamps and the lamp line](#city-lamps-and-the-lamp-line). Hooking into a system through its events and filters: pay for lamps, reward the ride home.
9. [Landmarks: draw a room in ASCII](#landmarks-draw-a-room-in-ascii). Drawing a set piece in plain text, giving it props, and testing it in an arena.
10. [Writing a level generator](#writing-a-level-generator). Building a map from scratch: carve half, mirror it, connect it, test it.
11. [The Chronicle](#the-chronicle). Keeping something across every descent with a pure reducer.
12. [Flame memories](#flame-memories). Rules that carry from one run to the next, and keeping them deterministic.
13. [Sounds](#sounds). Making sound from numbers: oscillators, noise, envelopes, as plain recipes.
14. [Surfaces: oil, fire and smoke](#surfaces-oil-fire-and-smoke). A second layer over the map, a reaction table as data, and state that has to survive a save.

When a new feature ships with a lesson, it is added here.

After lessons 1, 2, 9 and the sim, try the four graded [Exercises](#exercises).

## Exercises

Four short exercises in `exercises/`, each with a task, a starter that does not
pass yet, a solution, and a check that grades your work and says what to try
when a step fails:

| | Exercise | Practises |
|---|---|---|
| 1 | [A monster](exercises/01-monster/README.md) | `api.addMonster`, monster fields, depth bands (lesson 1) |
| 2 | [A hint](exercises/02-hint/README.md) | the `'hints'` filter, `facts(game)`, once only (lessons 2 and 5) |
| 3 | [A landmark](exercises/03-landmark/README.md) | ASCII maps, legends, props and the landmark kit (lesson 9) |
| 4 | [Tuning](exercises/04-tuning/README.md) | `--tune`, `--json` and `--compare` on the same seeds, and the 8-12% band ([Testing your mod](#testing-your-mod)) |

Copy an exercise's `starter.js` to `mods/exercise.js` (exercise 4: its
`starter/` folder to `exercises/04-tuning/work/`), work on it, then:

```bash
node tools/exercise.mjs        # list them
node tools/exercise.mjs 1      # check exercise 1 against mods/exercise.js
node tools/exercise.mjs 1 f.js # ...or against another file
```

Each step prints `pass` or `FAIL`, with a hint under a failure; the exit code is
0 only when all pass. The check loads your file the way the live site loads a
mod from a file (see below), so `import ... from '../src/...'` works as it does
in `mods/`. Exercise 4's check reads the files you made and never runs the sim.
A teacher can add a fifth: a folder `exercises/05-name/` with `README.md` (its
first line `# Exercise 5: ...`), `starter.js`, `solution.js` and `check.mjs`,
whose `export default async function check(target, kit)` returns
`[{ ok, what, hint }]` (`kit.loadMod(file)` and `kit.registry([mod])` do the
loading). `tools/test-exercises.mjs` then checks that it fails on the starter
and passes on the solution. The exercises are not part of the published site.

## Writing a mod

1. Copy `mods/example.js` to a new file, e.g. `mods/my-mod.js`.
2. Import it in `mods/index.js` and add it to the list.
3. Reload the page. The title screen lists the mods that loaded.

A mod is an object with a `name` and a `setup(api)` function:

```js
export default {
  name: 'Fire everywhere',
  setup(api) {
    api.editMonster('rat', { name: 'ember rat', colour: '#ff7b3a',
      onHit: { status: 'burning', turns: 3, chance: 0.3 } });
  },
};
```

If a mod throws an error, the game skips it and logs the error to the browser console.
Anything its `setup` added before the error is left out too (the registry is built
again without it), and the title screen's *Mods loaded* line does not list it.
Changes it made to shared data directly (pushing onto `DISTRICTS`, say) stay.

### Loading a mod from a file

On the published site there is no `mods/` folder of your own to edit, so the
title screen has a **Mods** button (`src/ui-mods.js`). It lists the built-in mods,
then *Load a mod from a file…* takes a `.js` file written like `mods/example.js`.
The sheet says, in so many words: *A mod is code. It runs with the same access
as the game, including your saves. Only load files you trust.* Each file can be
turned off or on, or removed; *Reload to apply* reloads the page, and the title
screen's *Mods loaded* line names it, marked *(from a file)*. The sheet's
*Built in* list is the mods of `mods/index.js` (`reg.builtInModNames`), so a
file copy of a built-in mod shows as both, with a note that both are running.

- **Where it is kept.** In this browser only, as text, under
  `lanternfall.filemods.v1`: `[{ name, code, on }]` (`FILEMODS_KEY`). An export
  never carries it, so importing someone's export never runs their code.
- **When it runs.** `src/main.js` imports every file that is on before it builds
  the registry, through a `blob:` URL, and adds each after the mods of
  `mods/index.js`. `reg.fileMods` names the ones whose `setup(api)` ran.
- **Imports.** A `blob:` URL has no folder, so first `rewriteImports(code, base)`
  (`src/filemods.js`) turns quoted specifiers that start `./` or `../` into full
  URLs, as if the file sat in the site's `mods/`: `import x from '../src/data/hints.js'`,
  `export ... from './a.js'`, `import './b.js'` and `import('../c.js')`. Nothing
  else is rewritten: a root path (`'/src/x.js'`), a template or a variable in
  `import()` fails, so do not use them. It is a plain text match, so the same
  words in a comment are rewritten too, harmlessly.
- **When it fails.** A file that will not import, has no default export with
  `setup(api)`, or whose `setup` throws is switched off, and the title screen
  names it with the error (more in the browser console). If `setup` added
  things before it threw, `buildRegistry` builds the registry again without
  that file, so none of it is live. If a mod breaks the game
  later, during play, add `?nomods` to the address: the page then loads none of
  them, and you can switch the culprit off; the sheet's button then reads
  *Reload without ?nomods*. A descent played with mods from files is not
  loaded under `?nomods` (it would lose what they added): it waits in the save,
  untouched, and continues once you reload without `?nomods`. Starting a new
  descent there asks first, as it always does with one in progress. (A descent
  saved by another version of the game is set aside as usual, not held.)
- **The Chronicle.** A descent played with one (in any session) gets
  `mods: [names]` in its record, and the title screen and the Wall of Names mark
  it *modded*. It still counts towards totals and unlocks. A record without
  `mods` is unmodded; the built-in `mods/index.js` list never counts. The save
  keeps `s.fileMods` while the run lasts, so it stays marked if you reload
  without the mod. No Chronicle version step: it is an optional field on a record.

The bot ignores all of this (UI only): `tools/sim.mjs` plays with `mods/index.js`.

### The api

| Call | What it does |
|---|---|
| `api.addMonster(def)` | Add a monster, or replace one with the same `id`. |
| `api.editMonster(id, changes)` | Change some fields of an existing monster. |
| `api.removeMonster(id)` | Stop a monster from appearing. |
| `api.addItem(def)` / `api.editItem(id, changes)` | Same for items. |
| `api.addPerk(def)` | Add a level-up perk. |
| `api.addAncestry(def)` | Add an ancestry (or replace one with the same `id`). See Characters. |
| `api.addCalling(def)` | Add a calling. `api.addKit` is the old name and still works. See Characters. |
| `api.addLoadout(callingId, def)` | Add an alternate kit to a calling (or replace one with the same `id`). See Characters, "Alternate kits". |
| `api.addRoom(def)` | Add a special room (or replace one with the same `id`). See Special rooms. |
| `api.addTheme(def)` | Add a level theme. See Level themes. |
| `api.addBoon(def)` | Add a gift that shrine altars can offer. See Shrine gifts. |
| `api.addEnding(def)` | Add an ending the Dawnstone offers when it is lifted. See The Dawnstone's endings. |
| `api.addShop(def)` | Add a shop to Emberwell (or replace one with the same `id`). See Town and shops. |
| `api.addStock(shopId, itemId, qty)` | Keep an item always on a shop's shelves. |
| `api.on(event, fn)` | Run `fn(game, ...)` when something happens (see Events). |
| `api.filter(name, fn)` | Change a value the game is about to use, `fn(game, value, ...) -> value` (see Filters and events). |
| `api.addGenerator(id, fn)` | Register a level generator for a district (see Districts). |
| `api.T`, `api.TILE` | Terrain codes and info, for mods that change the map. |

Lifetime data (across runs) lives in the Chronicle; a mod keeps its own under
`chron.mods.<yourMod>` through a reducer (see The Chronicle). Sounds for a mod's
effects and events go in the sound tables (see Sounds).

## Characters

A character is a name, an ancestry, a calling and four attributes, stored as
`game.player.name`, `game.s.ancestry`, `game.s.kit` (the calling's id) and
`game.player.attr = { might, agility, wits, grit }` (after ancestry changes).
`game.newRun(seed, build)` takes `build = { ancestry, calling, attr, name }`, or
just a calling id as before. The engine checks it with `validateBuild(reg, build)`
and falls back to the defaults (first ancestry, first calling, 10 everywhere, a name
from the seed) for anything unknown or impossible.

**Attributes** start at 8; the player spends 8 points (1 a step up to 14, 2 for 15).
10 in everything is average and plays exactly like the game before attributes.
`attrEffects(attr)` in `src/game.js` says what they do, as offsets from 10:

| Attribute | Effect per point above (or below) 10 |
|---|---|
| Might | +1 melee and thrown damage per 2, +1 throw range per 3 |
| Agility | +2 accuracy, +2 dodge |
| Wits | 3% less oil burnt, 3% more kill experience; above 10, 5% chance a zap is free, 4% chance to recognise a potion or scroll on pickup, and you sense traps within 1 + points/2 tiles even in the dark; below 10, you only spot traps in your own lantern light |
| Grit | +2 maximum health, +1 health per level per 3, 5% faster healing, poison 5% shorter |

`game.raiseAttr(name, n)` changes an attribute mid-run (Grit's health follows). The
perks with an `attr` field (Heavy hand, Light feet, Sharp mind, Hard bones) use it.

A perk with a `school` field (`'wick'` or `'candle'`) is offered only to a calling
of that school (`game.magicSchool()`): Steady wick (`w_steady`, spells 15% less
oil, `p.bonus.spellSave`), Bright working (`w_bright`, aimed spells +1 reach,
`p.bonus.reach`), Deep devotion (`c_deep`, +1 to every devotion gain,
`p.bonus.devout`) and Quiet prayer (`c_quiet`, prayers half as loud,
`p.bonus.quietPrayer`). `api.addPerk({ id, school: 'wick', ... })` does the same
for a mod's perk.

**Ancestries** (`src/data/ancestries.js`):

```js
api.addAncestry({
  id: 'stoneborn', name: 'Stoneborn',
  unlock: { stat: 'kills', n: 100, text: 'Slay 100 monsters' }, // or null: open from the start
  desc: 'Quarry folk, slow and hard to break.',
  mods: { grit: 2, might: 1, agility: -2, wits: -1 },            // keep them adding up to 0
  trait: { name: 'Stone skin', desc: 'Melee hurts you a quarter less.', resist: { melee: 0.25 } },
  setup(game, give) { /* optional: once, when the character is made, after the calling's setup */ },
});
```

Trait fields the engine reads (through `game.trait(name)`):

| Field | Effect |
|---|---|
| `extraPoints: n` | n more attribute points to spend. |
| `statusScale: { poison: 0.5 }` | Statuses on you last this much as long. |
| `resist: { fire: 0.5 }` | Take this much less damage of a kind (`fire`, `burning`, `melee`, `ranged`, `poison`, `lightning`, ...). |
| `darkSight: 2.5` | Sight radius with the lantern shuttered or empty (normally 1.5). |
| `oilGain: 1.5` | Oil flasks refill this many times as much. |
| `drainResist: 0.5` | Wisps drink this much less oil from your lantern. |
| `echoSight: 3` | The light an echo of the last night needs to show (normally `ECHO.sight`, 4). The Archivist's is 3, so Wick shows them. |

A mod can read its own trait fields with `game.trait('myField')` in an event hook.

**Callings** (`src/data/callings.js`, the old starting kits) have `id`, `name`, `desc`,
`unlock`, `setup(game, give)` (gear and perks), a suggested spread `attr` (used by the
Recommended button and the sim bot; must cost no more than 8 points) and `lean` (a few
words about it). A calling may also have a `trait` with the same fields as an ancestry's.
A calling with a **`school`** (`'wick'`: spells paid in lantern oil; `'candle'`:
prayers paid in devotion) learns that school's workings as it levels (see
[Spells and prayers](#spells-and-prayers)); the engine reads the school, never
the calling's id. The Wickwright also sets `maxOil` (1800) in its `setup`. A
calling's **`devotion`** is the devotion it starts each descent with (the
Votary's 6), and the trait field **`devout`** is added to every devotion it
earns (the Votary's 1). An optional **`ability`** is the calling's own power in
a sentence (the Night walker's "Knocks softly (q)."): the character sheet shows
it above an alternate kit's `desc` that leaves it out.

### Alternate kits

Calling mastery (long game III): every calling has a second kit, its
**`loadouts`**: `[{ id, name, desc, at, setup(game, give, calling) }]`. Players
see the word "kit"; the code says `loadout`, because `game.s.kit` already means the
calling's id. A kit opens once the player has taken that calling to depth `at`
(`LOADOUT_DEPTH`, 6, in `src/data/mastery.js`, when `at` is missing; a win
counts as 15) in any descent; `at: 0` opens it from the first descent. `build.loadout` picks one (`validateBuild` refuses an id the calling
does not have, with an error, and the standard kit is played); its `setup`
replaces the calling's own, and gets the calling as its third argument (the
Brand-bearer reads `calling.maxOil`). Whether the kit is open is the UI's
business, as for callings. The once-only "new-kit" hint (`game.unusedOpenKit()`)
names only a kit whose calling is unlocked, by the same totals as the creation
sheet, so an `at: 0` kit on a locked calling waits for its calling.

A kit swaps tools, not power. `tools/test-mastery.mjs` holds every kit, a mod's
too if you add its test, to three rules:

- the same perks, traits, `maxOil`, bonuses, level, school and known items as the
  calling's own `setup` (copy those lines: `grantPerk`, `gainXp`, `identify`,
  `player.bonus`, `player.maxOil`), so a kit's item its calling does not know
  stays unread, under a strange title (the Scout's scroll of mapping): say so on
  the card;
- gear worth within a quarter of the standard kit's (`LOADOUT_VALUE_BAND`, by
  `game.itemValue`);
- no more potions of healing.

Identity stays with the calling: the Warden's memory, unlocks, descent rates and
records are keyed to it. The run keeps `game.s.loadout` (absent with the standard
kit), `game.s.build.loadout` and `summary().loadout`; records show
"Sapper (Shover)". `game.loadoutDef()` is this descent's kit, or null.

```js
api.addLoadout('wanderer', {
  id: 'tinker', name: 'Tinker', at: 4,
  desc: 'A dagger, leather and a pocketful of tinder.',
  setup(game, give) {
    game.player.equip.weapon = give('dagger').id;
    game.player.equip.armour = give('leather').id;
    give('p_heal', { qty: 2 });
    give('tinder', { qty: 6 });
  },
});
```

`src/mastery.js` has the helpers the UI and the sim use: `loadoutsOf(calling)`,
`findLoadout(calling, id)`, `masteryOf(chron, callingId)` (`{ runs, deepest,
wins }`), `loadoutOpen(chron, calling, loadoutOrId)` and `openLoadouts(reg,
chron)`. The Chronicle counts every descent by its calling in `chron.callings`
(see The Chronicle); the Night card says when a kit opens.

## Monster fields

See the comment at the top of `src/data/monsters.js` for the full list. The essentials:

| Field | Meaning |
|---|---|
| `id` | Unique name used in code. |
| `name`, `glyph`, `colour`, `desc` | How it looks and reads. One character for the glyph. |
| `hp`, `atk` | Health and damage dice, e.g. `'2d6'` or `'1d4+1'`. |
| `acc`, `dodge`, `armour` | Hit chance is roughly 35% + (accuracy − dodge)%, between 10% and 95%. Armour blocks 0 to `armour` damage per hit. |
| `speed` | 100 is normal, 200 acts twice per turn, 50 acts every other turn. |
| `xp` | Experience for killing it. |
| `depth: [min, max]`, `freq` | Where it appears and how common it is. `freq: 0` = never spawns by itself. |
| `pack: [min, max]` | Appears in groups. |
| `packDeep: { from, pack }` | Bigger (or smaller) groups from depth `from` on (hollow hounds come 2-3 at first, 3-5 from depth 8). A list of steps in depth order works too: the last one reached counts (tunnel goblins come 1-2 on depth 2, `[{ from: 3, pack: [2, 3] }, { from: 4, pack: [2, 4] }]`). `packFor(def, depth)` in `src/game.js` reads it. |
| `sleep` | Chance it starts asleep (0 to 1). |
| `erratic`, `flee`, `keepAway` | Movement habits. |
| `ranged: { dmg, range, chance, verb, glyph, colour, element }` | A ranged attack. |
| `onHit: { status, turns, chance, msg }` | Statuses: `poison`, `burning`, `confused`, `haste`, `slow`. `msg` (optional) is what the player reads when it takes hold. |
| `ranged.status`, `ranged.turns` | A status the ranged attack puts on you when it hits (the goblin hexer's slowing hex). |
| `drops: { items: [ids], chance }` | May drop one of these items when it dies (wands get random charges). |
| `townsfolk` | Lives in Emberwell: wanders the town, never fights, swaps places with you. (Give it `depth: [0, 0], freq: 0`.) |
| `drainOil`, `splits`, `regen`, `shadow`, `mimic`, `summon` | Special powers. |
| `mimic: { glyph, colour, name }` | Lies still, disguised, until you come beside it or hurt it. It passes for an item that could lie on that depth with the same glyph (the coffer mimic, `!`, passes for a potion). It is named, coloured, described and remembered on the map as that item, and auto-explore walks up to it. The pick is `m.guise`, made by `game.mimicGuise(d, x, y)` on a stream of its own; `game.guiseItem(m)` returns `{ type, qty }`, with what such an item found below always shows (gear `veiled`, ammunition its smallest bundle, a wand or staff the fewest `charges` it can be found with), drawn from no stream. Unmasked, it is named as it was shown ("The 4 arrows were a quiver lurker!"). With no item of that glyph, `glyph`, `colour` and `name` are used. One unmasked out of your sight is kept on your map as the item (`lv.guiseLeft`) till you see its cell again; `game.guisesShown()` lists what is drawn. A potion of clarity does not sense a mimic in its disguise. |
| `reflect` | Wand bolts and fireballs bounce off it and back at the zapper (see Uniques). |
| `noLoot` | Never drops a random item when it dies. |
| `tip` | One sentence of advice for its monster page, shown once it has killed you (see *Monster pages*). Without one, a tip is picked from its traits. |
| `steal`, `leech`, `burst`, `blink`, `snuff`, `deathLight`, `ranged.drainOil` | Abilities; see Monster abilities below. |
| `unique`, `act`, `onHitPlayer`, `onDeath`, `phases`, ... | See Uniques and Boss phases below. |
| `steady` | No weapon art moves it: a shove or a hook leaves it where it stands (every boss is steady already). See *Weapon arts*. |
| `tallow` | Carries a tallow torch. On a level whose district has `hazard: 'tallow'`, dying on or beside oil or grease may light it (`GREASE.torch`). The goblins and Grisk have it. See *Tallow grease*. |

## Item fields

Kinds: `weapon` (`dmg`, `acc`), `armour` (`ac`, `dodge`), `ring` (worn two at once, one on
each hand; same fields as a charm), `charm` (one at a time: `dmgBonus`, `ac`, `dodge`,
`light`, `regen`, `stealth`), `lens` (fits over the lantern glass; see *Lenses*), `potion`, `scroll`, `wand` (see Wands below), `staff` (see Staves below), `oil`, `gold`,
`tool` (a kept, usable thing such as the Drowned Bell; see Relics).

Every item has a `value` in gold. Shops charge about that and pay 30-35% of it (see Town and
shops); a plus raises it, a minus halves it, a wand is worth more with charges left. Items
without one get a default from their kind, stats and depth.

Any item that can be worn (weapon, armour, ring, charm or lens) may also carry `ac`, `dodge`,
`light`, `stealth`, `dmgBonus`, `regen` (a multiplier) and `oilSave` (fraction of lantern oil saved, total
capped at 80%), and the lens fields (`notice`, `flashOil`, `flashCooldown`, `lanceRange`,
`lanceTurns`; see *Lenses*); they add up across everything you wear. `dmgBonus` counts for blows
hand to hand only (shots and throws skip it), and the damage shown never reads below 1, as a landed
blow never does. A `light` bonus counts half at Wick (`Math.floor(light / 2)`, so +1 adds nothing
there). Stealth `s` makes sleepers wake `1 / (1 + s)` as often (1: half as often). The gear notes
(`FIELD_WORDS`, src/data/affixes.js) say all three; say them in a `desc` too (round ten).

`use(game, item)` gets the item as its second argument. Set `keep: true` to stop the
item being used up, and `label(game, item)` to add a word to its name (the bell shows
"(humming)" while it recharges).

Potions and scrolls get a random colour or word each run until identified.
Give them behaviour with functions:

```js
api.addItem({
  id: 'p_luck', kind: 'potion', name: 'potion of luck', glyph: '!', freq: 3, depth: [1, 15],
  desc: 'Turns nearby gold into more gold.',
  use(game) {
    for (const it of game.s.items) if (it.type === 'gold') it.qty *= 2;
    game.msg('You feel lucky.', 'good');
  },
  thrown(game, x, y) {            // optional: what happens when it shatters at (x, y)
    game.splash(x, y, 1, (target) => game.addStatus(target, 'confused', 5));
  },
});
```

Return `false` from `use` to cancel without spending a turn.

More optional item fields:

| Field | Meaning |
|---|---|
| `thrown(game, x, y)` | What happens where it lands when thrown (`t`). Without it a thrown item just lands (and hits whoever is there). |
| `lands` | The log line when a `thrown` item lands, instead of "The X shatters!"; such an item also makes no shatter noise (the tinderstick). |
| `stack: true` | Copies share one pack slot, whatever the kind (potions, scrolls, oil and ammunition always stack). |
| `bundle: [min, max]` | With `stack`, how many are found together (ammunition uses it too). A shop's standing `shopQty` sets the count on its shelves. |
| `art` | A weapon's art: `{ kind: 'shove', chance }` knocks back a foe a blow lands on, `chance` of the time; `{ kind: 'hook', reach }` strikes up to `reach` (default 2) tiles off with `v` and pulls what it hits a step closer. See *Weapon arts*. |
| `shock: true` | It deals lightning. Only a flag for the zap preview and the bot: lightning that strikes something in water runs on through it whoever deals it (see *Surfaces*). |

### Wands

Wands (kind `wand`, glyph `¦`) hold charges and are zapped at a target with `z`.
Like potions they start unidentified each run, disguised by a random material
("oak wand", "bone wand"). Zapping one identifies it, and from then on its name
shows the charges left: "wand of sparks (4)". A scroll of recharging adds 2-4
charges to every wand you carry (up to 12).

A wand is a shape plus a `zap` function. The game works out the path, draws it,
spends the charge and handles identification; `zap` only applies the effect.

```js
api.addItem({
  id: 'w_frost', kind: 'wand', name: 'wand of frost', glyph: '¦', colour: '#aee8ff',
  shape: 'beam',          // 'bolt' | 'beam' | 'ball' | 'dig'  (see below)
  range: 6,               // optional, default 8
  charges: [3, 6],        // charges rolled when one is generated
  freq: 1, depth: [4, 15],
  desc: 'A ray of cold that slows everything in a line.',
  zap(game, z) {
    // z.path: [[x, y], ...] tiles the zap passed through (not your own tile)
    // z.target: the first monster hit, or null
    // z.monsters: every monster on the path
    // z.end: [x, y], the last tile (where a 'ball' bursts)
    for (const m of z.monsters) { game.provoke(m); game.addStatus(m, 'slow', 10); }
    if (!z.monsters.length) return false; // nothing visible happened: stays unidentified
    game.msg('Frost races along the floor.', 'magic');
  },
});
```

| Shape | Path |
|---|---|
| `bolt` | Stops at the first creature. Carries on past the target to full range if nothing is in the way. Drawn as a projectile with a trail. |
| `beam` | Passes through every creature in line, to full range. Drawn as a ray (`jag: true` makes it a crackling lightning ray). |
| `ball` | Flies to the target (or the first creature in the way) and stops there. `radius` (default 1) is the blast the UI previews; your `zap` does the damage, usually with `game.splash(x, y, r, fn, colour)`. The UI warns the player when the blast would reach them. |
| `dig` | Passes through rock (never the map's outer wall). Use `game.dig(z.path)` to turn the rock to rubble. |

Optional: `reflected(game, monster)` says what the wand does to you when its bolt or
ball bounces off a monster with `reflect` (the mirror knight); without it you take 2d5.

Optional: `bolt` (the projectile glyph), `jag`, `radius`. Walls and closed doors
stop everything except `dig`. Return `false` from `zap` when the player could not
have seen what it did (a bolt that hit nobody, or one that struck a creature you
cannot see, `!game.canSee(z.target)`); the charge is still spent and the wand stays
unknown. The real path stops at every creature, seen or not. Name what it struck
with `game.seenName(m, cap)`: its name in sight, else "something" (also for a mimic
in its disguise).

Handy game methods for wand effects: `game.provoke(m)` (wake it, make it hunt you),
`game.teleportMonster(m)`, `game.dig(path)`, `game.lightPath(path)`,
`game.damage(m, n, kind, game.player)`, `game.addStatus(m, 'slow' | 'confused' | 'afraid' | 'burning' | ..., turns)`.
`game.zapPath(x, y, shape, range, radius, known)` returns the same `z` object without doing anything;
the UI's targeting preview passes `known` true, so only monsters the player knows are there
(`game.aimKnows(m)`: in sight, or last seen asleep on that tile, woken since or not) stop it or count in `target` and `monsters` (`throwPath(x, y, known)`,
`shotPath(x, y, known)` and `spellPath(def, x, y, F, known)` take the same flag). `game.zapWand(itemId, x, y)` zaps for real.

### Staves

A staff (kind `staff`, glyph `|`) is a wand that never runs out. It is zapped with `z`
through the same `zapWand`/`zapPath` code and takes every wand field (`shape`, `range`,
`radius`, `bolt`, `colour`, `jag`, `zap`, `reflected`), plus:

| Field | Default | What it does |
|---|---|---|
| `max` | `STAFF.max` (2) | The most charges it holds. A staff is made full; one found below has 1 to `max`. |
| `recharge` | `STAFF.recharge` (60) | Turns you carry it to gather one charge back (`it.gather` counts them; it stops at `max`). |
| `charges` | `[1, max]` | What a found one is rolled with. |

A staff is known on sight (no wood to guess at) and its name shows `(charges/max)`. It
gathers only in your pack, never on the floor. A scroll of recharging fills every staff.
Drained, it refuses with "It gathers its next charge in N turns" and no turn is spent. Each
charge that comes back is logged and pushes the `staff` fx (its own soft hum). Keen Wits'
free zaps work on staves too. The numbers are in `src/data/staves.js`, the engine in
`src/staves.js`. Both `it.charges` and `it.gather` are plain fields on the item, so they
save with the pack.

```js
api.addItem({
  id: 'st_moth', kind: 'staff', name: 'mothstaff', glyph: '|', colour: '#e8d8a0',
  shape: 'bolt', bolt: '•', max: 3, recharge: 50, freq: 1, depth: [4, 15], value: 240,
  desc: 'Hoods the first creature it hits. Holds 3 charges, one back every 50 turns.',
  zap(game, z) {
    if (!z.target) return;
    if (game.hoodMonster(z.target, 6) === true) game.msg('It loses you.', 'magic');
  },
});
```

The spell effects the staves share with the spell scrolls (scrolls of lampblack, the
undertow and hoarfrost) are game methods a mod may use too:

- `game.hoodMonster(m, turns)`: a hood of dark. `m` loses track of you now and, for `turns`
  turns, cannot pick you out unless it is right beside you (`m.status.hooded`, read by
  `noticePlayer`). Returns `'boss'` or `'blind'` (photic `blind`) when it shrugs it off, else `true`.
  Pushes the `hood` fx.
- `game.surgeAway(m, steps)`: knocks `m` straight away from you, a step at a time, with the
  weapon arts' `shove` (walls, other creatures, chasms and oil all count; bosses and `steady`
  things do not budge). Returns the last shove's result.
- `game.chillMonster(m, n, turns)`: `n` cold damage and slowed for `turns` (bosses are not slowed).
- `game.cellsNear(x, y, r)`: every cell within `r`, to hand to `game.freezeWater(cells, turns, what)`
  (`what` names the cold in its log line: 'breath', 'rime', 'frost').
- `game.staffMax(it)`, `game.staffEvery(it)`, `game.staffNextIn(it)`, `game.staffFacts(it)`,
  `game.fillStaves()`, `game.isStaff(it)`.

The `surge` fx (a burst of water, with its own sound) marks the scroll of the undertow.

### Brews, scrolls and wands

The variety sweep's ten potions, ten scrolls and eight wands are data in
`src/data/brews.js` (numbers in `BREWS`, words in `BREW_TEXT`), their effects are
game methods in `src/brews.js`, and `src/packs/brews.js` registers them with
`api.addItem`, as a mod would. They start unknown like every potion, scroll and
wand: there are now 23 potion looks, 37 scroll titles and 20 wand woods
(`POTION_LOOKS`, `SCROLL_WORDS`, `WAND_WOODS` in `src/data/items.js`), so every kind
keeps its own disguise. An unknown wand zaps as a plain bolt (`*`) in its wood's
colour, and is refused at a wall by the shape you believe it has (`zapShape`),
as the aim preview shows it; its own `bolt`, `colour` and `shape` show once known.
Zapped at something you cannot see, so that `zap` returns `false`, an unknown wand
draws nothing its `zap` pushed to `game.fx` but blows, deaths and moves (which keep
their own sight rules): no burst, flash or blink names it. A mod that adds more potions than looks shares a look
between two kinds (the list wraps round); add looks to the arrays if you add many.

Two new item fields:

| Field | Meaning |
|---|---|
| `foul: true` | A potion that does more harm drunk than thrown. The `brews` hint fires when you carry a known one; the bot throws the ones it knows of. The potions of fire, confusion and slumber carry it too. |
| `noShelf: true` | Pellam never stocks it (the scroll of calling is left out by its id). Used for the purely bad ones: tolling, the grasping dark, thirst, quickening, knitting. |

Four new statuses, kept in `p.status` (or `m.status`) and counted down like any other:

| Status | Effect |
|---|---|
| `mending` | heals `BREWS.mend.per` (2) a turn (`game.brewTick`, called by `tickStatus`); works on monsters too |
| `bronzed` | `+BREWS.bronze.ac` (4) armour in `stats()` |
| `kilnheart` | `+BREWS.kiln.dmg` (3) damage, and fire and flames hurt `BREWS.kiln.fire` (50%) less (`game.brewResist`, inside `resistOf`) |
| `aglow` | your lit lantern reaches `BREWS.glow.light` (2) further and you are noticed `BREWS.glow.notice` (2) tiles further (`game.brewStats`, handed to `lanternStats`) |

Game methods a mod may call (each pushes its own fx and says what happened in the log):

- `game.brewMend(a)`: mending on you or a monster.
- `game.brewQuench(x, y)`: puts out fire on the 3x3 (the floor and whoever burns) and
  washes oil away; returns how many fires went out. `game.brewQuenchDrunk()` for the drunk side.
- `game.brewPitch(x, y)`: slows what it splashes and lays oil on the 3x3.
- `game.brewSmoke(x, y)`: smoke on the 3x3 for `BREWS.soot.turns`.
- `game.brewForget()`: you forget this level's map (`lv.seen`, every item's `seen`, a disguised mimic's `guiseSeen` and `lv.guiseLeft`);
  `game.brewForgetThrown(x, y)`: what it splashes stops hunting you.
- `game.brewKnowing()`: one unknown kind you carry becomes known (returns its id).
- `game.brewGlowThrown(x, y)`: marks what it splashes, as a Lance does.
- `game.brewKilnmark()`: a good affix on the wielded weapon (else the armour); a cursed piece refuses.
- `game.brewLullaby()`, `game.brewEye()`, `game.brewSlip()`, `game.brewMagpie()`, `game.brewWary()`,
  `game.brewToll()`, `game.brewGrasp()`, `game.brewThirst()`, `game.brewDawn()`: the scrolls.
- `game.brewOilLine(path)`, `game.brewSwap(m)`, `game.brewBeckon(z)`, `game.brewSiphon(m)`: the wands.

New fx, each with its own sound: `mend`, `bronze`, `gall`, `quench`, `forget`, `mark`,
`lull`, `know`, `temper`, `dread`, `quicken`. The rest reuse a sound of the same kind
(`spill`, `smoke`, `brand`, `radiance`, `blink`, `hook`, `drink`, `drain`, `toll`,
`curse`, `flash`, `spot`; see `FX_SOUNDS` in `src/data/sounds.js`).

```js
api.addItem({
  id: 'p_tar', kind: 'potion', name: 'potion of tar', glyph: '!', freq: 1, depth: [2, 15], foul: true,
  desc: 'Drunk, it slows you. Thrown, it slows what it splashes and leaves a slick that burns.',
  use(game) { game.addStatus(game.player, 'slow', 6); game.msg('Ugh.', 'bad'); },
  thrown(game, x, y) { game.brewPitch(x, y); },
});
```

## Events

| Event | Arguments after `game` |
|---|---|
| `newRun` | |
| `levelStart` | `{ revisit, from, arrive, land }`: the level is `game.level`, depth is `game.s.depth` (0 is the town). `revisit` is true when you come back to a kept level; `arrive` is `'down'`, `'up'`, `'fell'` or `'recall'`. On a first arrival `land` is `{ x, y }`, where the player came in (they stand at `lv.start` while the handlers run); a revisit has none. |
| `enterTown` | `{ from }` (the depth you came from, or null at the start of a run) |
| `buy`, `sell` | `item, price, shopId` |
| `service` | `service, cost, shopId` |
| `turn` | (once per player turn) |
| `hit` | `attacker, defender, damage, crit`: a melee blow landed (by you or a monster; damage may be 0 when armour took it all). The weapon arts hang on it. |
| `miss` | `attacker, defender` |
| `kill` | `monster, source` |
| `pickup` | `item` |
| `trap` | `trap` (`{ x, y, kind }`, just sprung by the player) |
| `boon` | `boon` (the shrine gift just chosen) |
| `relic` | `item` (a relic picked up for the first time) |
| `bountyTaken`, `bountyPaid` | `contract` (see Bounties) |
| `liftDawnstone` | (the stone is lifted and its choice of endings is open; the run is not over yet) |
| `death`, `win` | (`win` comes when an ending is taken, not when the stone is lifted; a fall on the Dawn Road is a `win`, not a `death`) |
| `dawnRoad` | `depth`: THE DAWN ROAD was taken on this depth (see The Dawn Road home) |
| `dawnWin` | (the stone reached Emberwell: after `win`, with `game.s.ending === 'dawn'`) |
| `keeperWin` | (the stone was set back: after `win`, with `game.s.ending === 'keeper'`; see The Keeper ending) |
| `wardenWakes` | `warden`: it has just woken in its hall, with what it remembers applied and said (the tiers speak their line here) |

## Monster abilities

Plain fields on a monster definition, brought to life by `src/bestiary.js`:

| Field | Meaning |
|---|---|
| `steal: { gold: n }` | A hit snatches up to n gold (plus 4 per depth) and it runs. Killing it drops the gold. |
| `leech: f` | Heals itself by f times the damage its bite does. |
| `burst: { r, dmg, kind, status, turns, colour, msg }` | Bursts when it dies, hurting everything within `r` tiles and adding `status`. |
| `blink: chance` | When you get next to it, it may vanish to a spot 4-7 tiles from you. |
| `snuff: n` | Its touch shutters your lantern and spills `n` oil. |
| `deathLight: r` | Lights the ground within `r` tiles for good when it dies. |
| `ranged.drainOil: n` | A ranged hit spills `n` oil from your lantern. |

## Launchers and ammunition

A launcher is a `weapon` with a `launcher` field. You wield it (it takes the weapon slot and
is clumsy in melee) and shoot with `v` (`game.fireAt(x, y)`). Ammunition is its own kind,
`ammo`, and stacks. See `src/archery.js`.

| Field | On | Meaning |
|---|---|---|
| `launcher` | launcher | The ammunition it shoots: `'stone'`, `'arrow'`, `'bolt'` (or your own word). |
| `range`, `shotBonus` | launcher | How far it shoots; damage added to every shot. |
| `reload` | launcher | Extra time each shot takes (100 is a whole turn). |
| `oilShot` | launcher | Lantern oil each shot burns; the shot sets its target alight. |
| `ammo`, `dmg` | ammo | What it is (matches a launcher's `launcher`) and the damage of one shot. |
| `recover` | ammo | Chance the shot can be picked up again (less after a hit). |
| `fire` | ammo | Sets what it hits alight. |
| `bundle: [min, max]` | ammo | How many are found together. Shops sell ammunition in bundles of up to 10. |

Give an ammo item `use(g, it) { return g.setQuiver(it); }` so using it readies it.

**The bot** (`tools/sim.mjs`, since the variety sweep's tidy, item 2) keeps the
best launcher it carries whose shot is worth `SHOT_MIN` (3.5) or more
(`Bot.shotScore`: the plain ammunition's average dice plus `shotBonus` and a
known plus, times `0.8 + acc/100`, slowed by `reload`; a sling is 2.0 and is
not kept, the hunting bow 3.8, the spire longbow 5.2), with the ammunition it
shoots; other ammunition is dropped. An untried launcher is tried once in
Emberwell before the shops, so Sister Ama can lift a curse it turns out to
carry (`Bot.tryBow`), or below only with a known scroll of absolution in the pack. In a fight with nothing beside it, it draws the launcher (a turn) for a
thing `SHOOT_FROM` (4) or more tiles off with danger `DRAW_DANGER` (40) or more,
shoots while nothing is beside it (glass-tipped arrows at a dangerous thing not
yet dazed, tallow ones at a tough thing not burning, else plain ones), and takes
its hand weapon back (a turn) once something is beside it. At the Banked Forge
it buys a better launcher with `LAUNCHER_SPARE` (100) gold over `RESERVE` left,
and ammunition for the kept one up to `AMMO_BUY` (20). `--no-ranged` plays the
old bot (no launcher, every arrow dropped) for an A/B. A mod launcher or ammo
kind needs no bot code: the bot reads `launcher`, `range`, `shotBonus`,
`reload`, `acc`, `dazzle` and `fire` from the data (a new ammunition word needs
an entry in the bot's `AMMO_BASE` for its worth, or counts as 1d4).

## Bounties

**The Wick Ledger** is a shop with `board: true` (`src/data/shops.js`): the UI shows contracts
instead of shelves. Each trip home it posts three offers from its own seeded RNG; you may hold
two (`game.acceptBounty(i)`, `game.dropBounty(id)`), and collect at the board
(`game.claimBounties()`). Contracts are `{ id, kind, target, n, gold, item }` with kind
`'slay'` (kill `n` of monster `target`), `'unique'` (kill the unique `target`), `'depth'`
(reach depth `n`) or `'relight'` (relight the lamp on depth `n`), and with standing the
Ledger's own three (below). State is in `game.s.bounty`; saves from before the board get it on their
next visit to town.

**Standing contracts.** `game.standingBounties()` lists contracts that are always held and
never posted as offers: they take none of the two places, need no accepting and cannot be
given up. Today these are the grudge contracts of carried lanterns (`src/carried.js`, see
"Carried lanterns" under "Flame memories"): kind `'grudge'`, `{ id: 'grudge:<gutter id>',
target, gutter, name, killerName, n: 1, gold, standing: true }`, one for each lantern this
descent's flame remembers a unique carrying (the `grudge-unique` memory). It is done once
this descent's Chronicle events hold that lantern coming home (`game.lanternHome(gutter)`),
and `game.claimBounties()` pays it with the others. `game.s.bounty.grudgePaid` and
`grudgeTold` (`{ contract id: true }`) record what was paid and told this descent. A mod
adds its own standing contracts by wrapping `standingBounties`, and gives their kind a
title in `bountyTitle` and progress in `bountyProgress`.

**The Wick Ledger remembers you** (long game III, `src/ledger.js`, numbers and words in
`src/data/ledger.js`). Every contract finished sends one Chronicle event
`{ t: 'contract', act: 'done', kind, id }`, when `checkBounties` first marks it done (a
standing one: `grudgeTold`; a death out of your sight marks it with
`checkBounties({ quiet: true })`: done, but `c.untold` or `grudgeUntold`, and its line
waits for your next arrival, `checkBounties({ arrive: true })`), or when `claimBounties` pays one that was never marked
(`game.contractDone(c)` does both, once). Every one paid sends
`{ t: 'contract', act: 'paid', kind, id }`. The `'contract'` reducer counts them into
`chron.ledger = { finished, paid, kinds: { kind: n }, title }`: finishing is what counts, so a
contract done on a descent that never comes home still counts. `game.ledgerStanding()` is
`chron.ledger.finished` as the descent began (it never changes inside a run).
`LEDGER_TITLES` names you as it grows (`[[0, 'a stranger'], [3, 'a known hand'], [8,
'a regular'], [15, 'trusted'], [25, 'Ledger-sworn']]`; each new one is told once on the
Night card, and the board's head shows it, from `game.ledgerHead()`). At `LEDGER_UNLOCK`
(`{ tend: 3, landmark: 8, avenge: 15 }`) the board's draw gains, after its own kinds
(`game.ledgerKinds()`; none at all in today's descent or on a walked road, so that board
reads nothing from the Chronicle and is the same for everyone, though contracts finished
there still count):

- `'tend'`: `{ target: gutter id, name, n: depth }`, tend that gutterlight (a `'gutter'`
  event with `act: 'tend'` and that id this descent). Not for a lantern a unique carries or
  one already dealt with.
- `'landmark'`: `{ target: district id, place, depths: [a, b], n: 1 }`, for a district wholly
  within the board's reach, with a depth not yet walked this descent and a landmark of its
  own not yet set down. Taking it keeps `base`, the `'landmark'` events at its depths so far;
  it is done at one more. Landmarks are chance-placed, so it can come to nothing.
- `'avenge'`: `{ target: monster id, name, n: 1 }`, one kill (like slay, from `base`) of the
  ordinary kind that took someone in the Line of the Flame. Uniques are the standing grudge
  contracts' business.

Purses are `LEDGER_GOLD` (`[base, per depth]`: tend by the gutterlight's depth, landmark by
the district's deepest, avenge on top of a one-kill slay's price). `game.ledgerOffer(kind,
rng, lo, hi)` builds an offer on the board's own RNG, so below every unlock the draw is
exactly the old one and no standing moves the dungeon's dice; `ledgerTitle`,
`ledgerProgress` and `ledgerAccept` give the new kinds their title, progress and `base`. A
mod changes the thresholds by editing `LEDGER_UNLOCK`. To add a kind of its own it wraps
all of them: a kind the board does not know is otherwise titled and checked as a depth
contract (*Reach depth n*, done once you have been that deep), so a mod kind needs its own
`ledgerTitle` and `ledgerProgress`, and `ledgerAccept` if it counts from when it was taken. A kind
that asks you to hand something over takes it itself: `claimBounties` only checks progress and pays,
then emits `'bountyPaid'` with the contract. On a game (or
on `Game.prototype` from `src/game.js`, for every game), and the delivery in your mod's `setup`:

```js
const { ledgerKinds, ledgerOffer, ledgerTitle, ledgerProgress, ledgerAccept } = game;
game.ledgerKinds = function () { return [...ledgerKinds.call(this), ...(this.s.daily || this.s.walk ? [] : ['fetch'])]; };
game.ledgerOffer = function (kind, rng, lo, hi) {
  if (kind !== 'fetch') return ledgerOffer.call(this, kind, rng, lo, hi);
  return { kind, target: 'p_heal', n: 2, gold: 40 + 10 * lo };
};
game.ledgerFlavour = ((f) => function (kind, rng) { return kind === 'fetch' ? 'The Chapel is short of draughts.' : f.call(this, kind, rng); })(game.ledgerFlavour);
game.ledgerTitle = function (c) { return c.kind === 'fetch' ? `Bring home ${c.n} healing draughts` : ledgerTitle.call(this, c); };
game.ledgerProgress = function (c) {
  if (c.kind !== 'fetch') return ledgerProgress.call(this, c);
  const have = this.player.inv.filter((i) => i.type === c.target).reduce((a, i) => a + (i.qty || 1), 0);
  return { have: Math.min(have, c.n), need: c.n };
};
game.ledgerAccept = function (c) { if (c.kind !== 'fetch') ledgerAccept.call(this, c); };
api.on('bountyPaid', (game, c) => { // paid: the clerk takes the draughts (they are there, or it was not done)
  if (c.kind === 'fetch') for (let k = 0; k < c.n; k++) game.consume(game.player.inv.find((i) => i.type === c.target));
});
```

## Town and shops

A run starts in **Emberwell**, the town at depth 0. It is lit everywhere, nothing hostile
lives there, and its shops are in `SHOPS` in `src/data/shops.js`. Every depth below has stairs
up (`<`, at `game.level.start`) as well as down; levels you leave are kept as they were
(`game.s.levels[depth]`, packed small) and a few new wanderers move in while you are away.
A scroll of recall (`game.startRecall()`) takes you home after 15-25 turns, or from town back
down to your deepest depth. If you cross between town and the dark another way first (the
stairs, the lamp line), the humming fades and `game.s.recall` is cleared.

```js
api.addShop({
  id: 'tinker', name: 'The Tinker', keeper: 'Bram Coil', glyph: '&', colour: '#9cf',
  greet: 'Bram looks up from a tray of springs.',
  sells: (d) => d.kind === 'wand',     // what it stocks, and buys back
  stock: 3,                            // random items on its shelves (restocked after each trip down)
  always: [{ id: 'oil', qty: 4 }],     // always in stock: a stack topped up, or that many pieces of gear, each rolled
  buyRate: 0.5,                        // pays you half an item's value (default 0.4)
  markup: 1.2,                         // charges 20% over value (default 1)
  services: [{
    id: 'charge', name: 'Recharge your wands', desc: 'Bram fiddles with them.',
    cost: (g) => (g.player.inv.some((it) => g.idef(it).kind === 'wand') ? 90 : null), // null: not on offer now
    apply: (g) => { g.rechargeWands(); return 'Your wands hum.'; },                   // returns a message
  }],
});
api.editItem('w_sparks', { shop: 'tinker', shopQty: 1 }); // an item can ask to be stocked, too
```

| Field | Meaning |
|---|---|
| `plot` | Which of the town's eight building plots it takes (0-7). The base shops use 0-6 and the Drowned Archive 7; a new shop (or one whose plot is already taken) takes the first free plot. Shops beyond eight don't appear. A town kept in a save from before the shop existed gets a door for it on load; a door whose shop is gone (its mod removed) goes to a shop without one, or turns back into a house. |
| `yields` | `true`: the shop gives up its plot to a shop without one when the town is full, or to a shop that asks for the same plot. The Drowned Archive yields (its Codex is also in the Chronicle), so a mod's shop always finds a plot. |
| `enter` | The log line when you walk in (default `You step into <name>.`). |
| `pool(def)` | Narrows the random stock further than `sells`. |
| `buysAll` | Buys anything (the Salvage Exchange). |
| `stash: true` | Your lodging: a chest instead of a counter. |
| `candles: true` | The Chapel: its sheet shows Sister Ama's candle wall (`candleWallHtml` in `src/ui-candles.js`). |

A service is `{ id, name, desc, cost(game), apply(game), shown(game) }`. `cost` returns
the price in gold, `0` for free (the sheet says *free*), or `null` when it is no use now.
`shown(game)` (optional) hides the service from the sheet while it returns false, for a
service that opens later (the candle wall's rites). `note(game)` (optional) is shown on
the sheet in place of the price (Sister Ama's blessings: "30-60 gold", since each
is paid in its own choice). `refuse(game)` (optional) is what the sheet says when the
service is pressed while `cost` is `null` (a stall's trade: nothing to match, or the
fee too high), in place of "you don't need that now". `apply` may set `game.s.pendingChoice`
instead of returning a message: the shop sheet then gives way to the choice, and comes
back once it is made or walked away from.

The shop the player stands in is `game.s.shop`; the UI opens it. Handy methods:
`game.itemValue(it)`, `game.buyPrice(it, shopId)`, `game.sellPrice(it, shopId)`,
`game.shopStock(shopId)` (the item list, which you may change), `game.buy(shopId, stockId)`,
`game.sell(shopId, invId)`, `game.service(shopId, serviceId)`, `game.stash()`,
`game.stashFits(it)` and `game.stashAdd(it)` (into the chest from anywhere, onto a pile
of the same if it stacks), `game.restockShop(def)`. Spendable gold is `game.player.gold`; `game.s.stats.gold` counts all
gold found (the score).

### District stalls

Long game III added a row of market **stalls** in the street, one for each
district whose lamps have all burned again (the Relit City register below). The
building plots are all taken, so a stall is a small 5x2 block on one of
`STALL_PLOTS` in `src/mapgen.js`: eight plots, four above the fountain (door on
the bottom) and four below (door on top). The game's six use plots 0-5; **6 and 7
are spare**, for mods. A stall is an ordinary shop definition with two more fields
(`STALLS` in `src/data/stalls.js`, registered by `src/packs/stalls.js`):

| Field | Meaning |
|---|---|
| `stall` | The district id whose register opens it. **Absent** while none of its lamps is in `chron.flags.lamps`, **shuttered** (a block of wall, no door, a boarded sign and a tooltip that counts the lamps still dark) while some are, **open** once every lamp depth of the district is (a door, and two lamp posts lit in the district's palette colour). |
| `sign` | The short name painted on its roof (`drawSigns` uses `def.sign \|\| def.name`; a 5-wide roof holds about 12 letters). |
| `plot` | An index into `STALL_PLOTS`, not `TOWN_PLOTS`. Taken, it goes on the first free plot no other stall claims. |
| `trade` | Optional: `{ kinds: [...], same }` makes it a trade stall (see below). |

Keep `stock: 0` and no `always`: then restocking the town draws nothing more from
the run's dice, and a veteran's seeds stay comparable with a new player's. The rule
reads only the Chronicle the run began with (`game.s.chron`): lamps relit during the
descent open nothing until the next one. There are no stalls in today's descent, on
a walked road, or with `game.noStalls` (`sim --no-stalls`). With an empty Chronicle
the town is the town as it was, tile for tile (`tools/test-stalls.mjs`). Stalls are
placed without dice after the town's own draws (`generateTown(rng, shops, stalls)`,
`placeStall`); a town kept in a save from before them gets them on load (`fitStalls`,
beside `fitShops`: paving only, never on anyone or anything lying there, a second
call adds none). An open stall whose mod is removed reads as a plain house: no door,
no tooltip, its lamp posts back to paving (a doorway someone stands in stays paving).
Its plot stays its own, and with the mod back its door and lamp posts come back
(a post whose cell someone stands on, or something lies on, comes back at the next
load or trip home once the cell is clear).

```js
// A second Bellwater stall on spare plot 6: opens with Bellwater's three lamps.
api.addShop({
  id: 'stall_ferry', stall: 'bellwater', plot: 6, name: 'The Ferry Stall', sign: 'Ferry',
  keeper: 'Old Peat', glyph: '~', colour: '#7a9aba', greet: 'Ropes, oars and pickled eels.',
  sells: () => false, stock: 0,
  trade: { kinds: ['potion', 'scroll'], same: true },
  services: [{ id: 'trade', name: 'Trade like for like',
    cost: (g) => g.stallTradeCost('stall_ferry'), note: (g) => g.stallTradeNote('stall_ferry'),
    refuse: (g) => g.stallTradeRefusal('stall_ferry'),
    apply: (g) => { g.offerStall('stall_ferry'); return ''; } }],
});
```

**A trade** opens a choice (`s.pendingChoice` of kind `'stall'`) of up to
`STALL_TRADE.offers` (3), drawn on the stall's own stream
(`${seed}:stall:${id}:${trips}`), so the offer is the same however often you look
and never moves the run's dice. Each pairs one identified, tried, uncursed thing in
your pack that is not in use with one of theirs: the same kind (`same: true`) or any
of `kinds`, a bow for a bow and a blade for a blade, never a relic, the stone, a
ring that clings or anything kept off the shelves, no deeper than the shops stock,
worth `STALL_TRADE.lo`-`hi` (0.6-1.25) times as much by definition value, except
that a wand you hand over counts at its charge, as `game.itemValue` prices it (so a
spent wand is no match for a staff, which fills itself again), and a wand or staff
you take for a wand or staff counts at the charge it will arrive with
(`game.stallExtras`). The fee is
`STALL_TRADE.feeRate` (15%) of what you take, at least `feeMin` (5) gold, paid on
choosing. What you take is identified (as shop goods are labelled); a weapon or
armour keeps your old plus (never a minus) and loses the affix; a wand or staff
keeps its share of charge, rounded down, and a staff gives a wand no more charges
than it held. With nothing to match, or every fee more than your gold, the trade's
cost is `null` and its note says which (`game.stallTradeNote(id)`; pressed, it says
`game.stallTradeRefusal(id)`). Each stall serves once a trip home
(`s.stalls.used[id] = trips`). Methods: `game.stallOffers(id)`, `game.offerStall(id)`,
`game.stallTrade(id, invId, itemId)`, `game.townStalls()` (what this run's town holds;
`stallsFor(chron, shops)` in `src/stalls.js` for any Chronicle), and the Cellar
Hatch's `game.buyChalk()`: `CHALK.base` + `CHALK.perDepth` x deepest gold, and the next
new depth you reach has its stairs down on your map (`s.chalk`, a `levelStart` handler;
a depth whose stairs are on your map already, from a Codex chapter, leaves it for the next).
It is not sold once the deepest is 14 or more (`game.chalkSpent()`): the only new
depth left is the Warden's hall, which has no stairs down. A stall without `trade`
(the Cellar Hatch) says "see what they offer" in its tooltip, not "trade".

## Uniques

Uniques are named monsters with a mechanic of their own: Grisk Lampjaw (depths 3-5),
Old Tollan (6-8), Mother Wick (9-10), Sir Hollowglass (11-12), the Lampless Abbess
(11-13) and Velvetcap (13-14). The tests check each one
(a band inside 2-14, `freq: 0`, `arrive`, `omen` and `aura`, and a relic of its own
in `carries`), and the count only against a loose sanity bound (up to 40 uniques and
60 relics), so a seventh or an eighth is fine.
Each appears **at most once a run**, on one depth of its `depth` band (spread evenly
over the band, and always somewhere in it unless `uniqueChance` says otherwise). Once
placed or slain it never comes back, even if the player leaves its level.

```js
api.addMonster({
  id: 'ratking', name: 'the Rat King', glyph: 'R', colour: '#c4a484',
  hp: 30, atk: '1d6', acc: 65, dodge: 10, armour: 1, speed: 100, xp: 25,
  depth: [2, 4],                 // its band
  unique: true,                  // one of a kind (freq is ignored)
  uniqueChance: 0.7,             // optional: turns up in 70% of runs
  aura: '#ffcc88',               // the glow drawn around it
  omen: 'Squeaking, everywhere.',               // shown when you arrive on its level
  arrive: 'The Rat King squeaks a challenge.',  // shown the first time you see it
  dies: 'squeals its last',      // "The Rat King squeals its last."
  traits: ['commands rats'],     // extra words for the info panel
  escort: [{ id: 'rat', n: [3, 5] }],           // followers placed around it
  escortAt: { 2: [{ id: 'rat', n: [1, 2] }] },  // optional: a different escort on that depth (Grisk's is smaller on depths 3 and 4)
  carries: 'r_tooth',            // its guaranteed drop (usually a relic)
  act(game, m, info) {           // each turn it is awake; info = { dd, seesPlayer, inLos }
    if (!info.seesPlayer || game.rng.chance(0.8)) return false; // false: act normally
    game.summonAround(m.x, m.y, 1);
    return true;                 // true: that was its turn
  },
  onHitPlayer(game, m, dmg) { /* after it hits you in melee */ },
  onDeath(game, m, source) { /* when it dies, before `carries` is dropped ('kill' comes after) */ },
});
```

Hooks get the monster object `m`; store any state on it as plain JSON (`m.tolls`,
`m.stolen`, ...) and it is saved with the run. Use `game.rng` for every random choice.

What the game tracks, in `game.s.legend` (plain JSON, saved with the run):
`seen`, `spawned`, `slain` (unique id → depth) and `made`, `relics` (relic id → depth).
`game.legend()` returns it, `game.isUnique(m)` and `game.isRelic(item)` test for them,
`game.summary()` lists `uniques` slain and `relics` found. `describeMonster()` returns
`unique: true` and puts "unique" first in its traits; the UI marks uniques and relics
and keeps a lifetime tally on the game-over screen.

**Tooltip sections.** `describeMonster()` also returns `sections`: short paragraphs
about this one monster, shown under its traits. A unique carrying a lantern from
your line gets `lantern` ("Carries a lantern. Brannoc Peat's, taken when they
fell..."), and the Warden gets `remembers`. Add your own with `addSection(info,
{ id, title, text, order })` from `src/tooltip.js`, for example by wrapping
`describeMonster` the way `src/lamps.js` does; the same id replaces, lower `order`
comes first (default 50), and the UI escapes the text.

## Boss phases

Any monster can have `phases`: things that happen once each as its health drops. The
Hollow Warden snuffs out the hall's moss light at 66% (only your lantern is left) and
at 33% tears its chains loose, calls shades and starts lashing you from range.

```js
api.editMonster('ogre', {
  phases: [
    { at: 0.5, fx: 'pulse', msg: 'The ogre roars and its eyes go red!',
      apply(game, m) { game.addStatus(m, 'haste', 20); } },
  ],
});
```

`at` is a fraction of max health, highest first. `fx` is the screen effect: `'darken'`
(the screen drops to black), `'chains'` (a red shockwave), anything else a flash in
`colour`. `m.phase` counts the phases that have fired. Handy for phases:
`game.darkenLevel()` (all moss light goes out), `game.dawn()` (light floods the level),
`game.rouse(x, y, r)` (wake everything within `r` and send it at you),
`game.shoot(m, game.player, rangedDef)` (a one-off ranged attack, same fields as `ranged`).

## Relics

Relics are one-of-a-kind items: `relic: true` on any item. Each is made at most once a
run; the UI shows them in gold with a ✦, they glow on the floor, and picking one up for
the first time announces it (and fires the `relic` event). Six are carried by the
uniques; the ones with a `vault` weight can also turn up in treasure vaults (about one
vault in five holds one). The tests ask every relic for `found` and `desc`, `freq: 0`,
and a way to be found: a unique that carries it, or a `vault` weight.

```js
api.addItem({
  id: 'r_tooth', kind: 'charm', relic: true, name: 'Ratking Tooth', glyph: '=', colour: '#fff4dc',
  depth: [2, 14], freq: 0,       // depth: where a vault may hold it; freq stays 0
  vault: 1,                      // optional: weight for vault relics
  found: 'It is still sharp.',   // added to the "A relic!" message
  dmgBonus: 2, stealth: 1,       // ordinary bonus fields work on any worn relic
  onKill(game, item, monster) { /* each kill you make while wearing it */ },
  onTurn(game, item) { /* every turn while you wear it */ },
  desc: '+2 damage, and you move like a rat.',
});
```

Relic flags read by `game.stats()` (on anything worn):

| Field | Effect |
|---|---|
| `doorLight: true` | Your lantern's light, and your sight, pass through closed doors within its radius. Monsters behind them can see you too. |
| `shroud: true` | While your lantern is shuttered, empty or set down, monsters cannot see you unless adjacent, and sleepers wake half as often. At Wick nothing awake further than 4 tiles away picks you out (a sleeper can still wake). |
| `deflect: 0.35` | Chance that a ranged attack at you flies back at the shooter. |
| `oilHeal: 0.25` | While hurt, this much health per point of oil your lantern burns (or a wisp drinks). |
| `mossRegen: 3` | Regeneration multiplier while you stand on a tile of lasting light (a lit room, glowing moss, a relit lamp's ring). |
| `poisonImmune: true` | Poison cannot take hold. |
| `oilSave`, `light`, `stealth`, `dmgBonus`, `regen` | As for charms. |

Growing relics keep their state on the item: the Hungering Blade counts `item.fed` and
raises `item.ench` every eighth kill. Vaults use `game.rollRelic(depth, filter)` to pick
an unmade relic; a room or event hook can too.

## Special rooms

Some room-and-corridor levels get one or two special rooms: a guarded treasure
vault, a shrine with an altar, a scriptorium full of scrolls, a flooded room, a
glowing fungus grotto. They live in `ROOMS` in `src/data/rooms.js`. A mod adds one
with `api.addRoom`:

```js
api.addRoom({
  id: 'well', name: 'old well', depth: [2, 10], weight: 2,
  annex: true, size: [[3, 3], [3, 3]], odd: true,   // dig a new 3x3 room behind a door
  loot: 1,                                           // replaces one ordinary item on the level
  found: 'An old well. Something glints at the bottom.',
  carve(lv, room, h) {                               // change tiles
    h.set(room.x + 1, room.y + 1, h.T.WATER);
    for (const [x, y] of h.cells()) h.lit(x, y);
  },
  populate(game, room) {                             // stock it
    const loot = game.rollLoot(game.s.depth + 2, (d) => d.kind === 'charm');
    if (loot) game.placeIn(room, loot.type, loot.extra);
  },
});
```

| Field | Meaning |
|---|---|
| `annex` | `true`: dig a new dead-end room (`size: [[minW, maxW], [minH, maxH]]`) joined to the level by one door. `false`: re-dress an existing room at least `minSize: [w, h]`. |
| `depth`, `weight` | Where it appears and how likely it is (themes can multiply the weight). |
| `loot` | How many of the level's ordinary items its contents replace. |
| `found` | Message shown the first time the player sees inside: a string, or a function `found(room, game)` returning one (the district vaults use this to speak in their district's words). |
| `carve(lv, room, h)` | Change the map. `h` has `rng`, `depth`, `T`, `get(x, y)`, `set(x, y, tile)`, `lit(x, y)` and `cells()` (the room's walkable tiles). If your carving cuts the level in two, or throws, it is undone and the room is skipped, so you can't break a level. |
| `populate(game, room)` | Place things. Use `game.spawnIn(room, type, opts)`, `game.placeIn(room, type, extra)` and `game.rollLoot(depth, filter)`. |

`room` is `{ id, x, y, w, h, door, found }` and is saved with the level, so only
store plain data on it (the shrine stores `altar: { x, y }`).

## Level themes

A room-and-corridor level from depth 2 to 14 sometimes gets a theme (`THEMES` in
`src/data/rooms.js`): flooded depths, fungal depths, a ruined district. The theme's
`msg` is shown on arrival. A district rolls one of its own `conditions` (see
Districts). A theme that no district names, like this one, joins every
district's pick within its `depth`, by its `weight` (the built-in themes weigh 2).
To keep one to a district instead, push its id onto that district's `conditions`.

```js
api.addTheme({
  id: 'bonepit', name: 'bone pits', depth: [6, 14], weight: 2,
  msg: 'Bones crunch underfoot. Something has been feeding here for a long time.',
  rubble: 2,                       // x2 rubble
  lit: -0.2,                       // fewer glowing rooms
  rooms: { vault: 0, library: 2 }, // special room weight multipliers
  traps: { alarm: 3 },             // trap kind weight multipliers
  extraTraps: 1,
  monsters: { skitter: 3, priest: 2 }, // monster weight multipliers
  extraMonsters: 2,                // a busier level
  decorate(lv, h) { /* optional last pass, same helpers as carve */ },
});
```

## Districts

The fifteen depths are one sunken city, split into districts in a fixed order:
the Cellarways (1-2), the Chandlers' Ward (3-5), Bellwater (6-8), the Wickworks
(9-10), the Glass Nave (11-12), Rootward (13-14) and the Warden's Hall (15). Every
run walks the same city, but each depth gets a street name from the run's seed
("Lower Brineway"), so a seed always has the same streets. The first time you set
foot on a depth, a card shows the district, the street and the depth; on the top
depth of each district the log adds a line of lore.

All of it is plain data in `DISTRICTS` in `src/data/districts.js`:

| Field | What it does |
|---|---|
| `id`, `name` | The district's id and the name on its card. |
| `depths: [lo, hi]` | Which depths belong to it. Between them the districts must cover 1 to 15 with no gaps. |
| `ambience` | The key of its background sound. |
| `palette` | `{ floor, wall, tint, moss }`. Floor and wall colours are mixed half and half into the map's own, so a door still looks like a door. `tint` washes the whole screen (keep its alpha low, about 0.1). `moss` (optional) recolours moss light. |
| `gen` | The id of a level generator (see below), or `null` for rooms and corridors. |
| `cavesChance` | When there is no generator, the chance a level is natural caves. A generator may read it too: the Chandlers' Ward's, the Wickworks' and Rootward's do (`ctx.district.cavesChance`). |
| `ecology` | `{ monsterId: multiplier }`. Multiplies how often a monster turns up here. It only works inside the monster's own `depth` range. |
| `conditions` | Theme ids. When a level rolls a theme (about a third of levels from depth 2), it is one of these, or a theme no district names (see Level themes). |
| `lore` | The line on the card and in the log. |
| `names` | `{ words, places }`: the street-name tables. Leave it out and set `fixedName` for a place with one name. |
| `cardTitle` | Optional. The small-caps line on the arrival card, instead of the district's name in capitals. The Warden's Hall uses it so the card doesn't say its name twice. |
| `hazard` | Optional. `'tallow'` (the Chandlers' Ward): grease patches on each level's first arrival, and `tallow` monsters' torches can light them. See *Tallow grease*. |

### Street names

A name is a word and a place from the district's tables, sometimes with Upper,
Lower, Old, Far or Near in front. A short word and a place like `way` or `gate`
run together ("Brineway"); others stay apart ("Tallow Yard"). Two depths in one
district never share a name in a run. To give a district more streets, add words:

```js
// mods/more-streets.js
import { DISTRICTS } from '../src/data/districts.js';
const bell = DISTRICTS.find((d) => d.id === 'bellwater');
bell.names.words.push('Weir', 'Sluice');
bell.names.places.push('cut');
export default { name: 'More streets', setup() {} };
```

In game code, `game.placeName(depth)` gives "Lower Brineway (depth 7)",
`game.depthName(depth)` just the name, and `game.district()` the current district
(or `null` in town). Use these for any text that names a depth.

### Level generators

A generator builds the map for a district. Register one with
`api.addGenerator(id, fn)` and point a district's `gen` at that id. The game calls
`fn(rng, depth, ctx)` and expects a level back (or `null` to say "not this time").

`ctx` has:

- `ctx.blank(depth, kind)`: an empty level, all rock. `kind` is any word you like,
  except two the game reserves: `'caves'` gets no special rooms and no theme
  decoration, and `'hall'` (the Warden's hall) gets no traps either. Use your own
  word, such as `'longhall'`.
- `ctx.connected(lv)`: true if every walkable tile can be reached from `lv.start`.
- `ctx.distanceMap(lv, x, y)`: walking distances from a tile (-1 = unreachable).
- `ctx.roomsLevel(rng, depth)`, `ctx.cavesLevel(rng, depth)`: the usual generators, to build on.
- `ctx.helpers(lv)`: the same helpers special rooms get (`get`, `set`, `lit`, ...).
- `ctx.district`, `ctx.theme`: the district, and the theme rolled for this level (or `null`).

**One seed, one city.** Every new level is made on a random stream of its own,
seeded by the run's seed, the depth and the part (`game.onLevelStream(depth,
part, fn)` in `src/game.js`): `'level'` for the generator, `populate` and the
special rooms, `'arrive'` for the first arrival's `levelStart` handlers (the
lamp, the landmark, the night wells, the caches). Inside it `game.rng` is that
stream, and found gear rolls its affixes on a key counted inside it, not on
`s.nextId`. So the same seed makes the same levels whatever was played above,
whoever plays and whatever the Chronicle holds: the daily descent and *Walk
their road* rely on it. Use the `rng` you are handed (or `game.rng` in a
handler) and the rule holds for your mod too; `Math.random()` breaks it. What
play does on arrival (a lucky coin doubling the gold, an item that fell from
above) is play, and differs. How you came in is not: on a first arrival the
handlers see the player standing at `lv.start` whether they took the stairs,
climbed, fell or read a scroll of recall (they are put where they landed
afterwards, on new floor if a handler built there), and no trap is spotted until
the handlers are done. To keep something away from where the player really came
in, measure from `info.land`, not the drawn cells: what fell in ahead of them
(`umbralArrive`) is set down 3 steps from it, and play may differ from there.
Sight worked out while they are held (`game.afterMove`) marks nothing on the
map, and it is worked out again once they are done, from where they land (on the
stairs too, so light a handler lit is in view at once, as in a save loaded then). Revisits and everything after the arrival roll on the
run's own stream, as before.

Your level must set `lv.start` (where you arrive; it becomes the stairs up) and
`lv.rooms` (a list of `{ x, y, w, h, cx, cy }`, used for special rooms; the first
one is the start room). A room with `keep: true` is never taken for a special
room (no vault or library is carved over it), but it still counts as a room for
landmarks (which can stand on open ground inside a room) and for the city lamp. The game adds the stairs down at the far end, special
rooms and traps. If your generator throws, returns `null` or leaves part of the
map cut off, the game quietly uses rooms and corridors instead, so you cannot
break a level.

A minimal generator: one long hall.

```js
// mods/long-hall.js
export default {
  name: 'Long hall',
  setup(api) {
    api.addGenerator('cellarways', (rng, depth, ctx) => {
      const lv = ctx.blank(depth, 'longhall');
      const r = { x: 4, y: 15, w: 64, h: 9 };
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++) lv.tiles[y * lv.w + x] = api.T.FLOOR;
      lv.rooms = [{ ...r, cx: 36, cy: 19 }];
      lv.start = { x: 6, y: 19 };
      return lv;
    });
  },
};
```

That replaces the Cellarways' own generator (`src/gen/cellarways.js`, a grid of
vaulted cellars joined by low arches), which is a good longer example to read.

### The Chandlers' Ward

`src/gen/chandlers.js` (registered as `chandlers` by `src/packs/districts.js`,
depths 3-5, level kind `'ward'`) lays crooked streets three wide across the map:
three or four running north-south and two east-west, each stepping a tile sideways
now and then. One to three stretches have fallen in, so some streets end at a T
and their blocks run together; a stretch only falls if the streets stay joined
and no stub narrower than three is left. Where two streets cross there is an open
square with a dry fountain in the middle (`T.FOUNTAIN`, tile 42: blocks the way,
not the view). Somewhere else stands a walled market yard (17x11 inside) with a
gate a street wide wherever a street meets its wall over three cells or more. The
rest of every block is cut into building shells that share their walls, each with
a doorway onto a street (a door, an open doorway, or rubble where the wall came
down) or a door through to a neighbour that has one; shells nobody can reach stay
solid. The square and the yard go on `lv.rooms` with `keep: true`, so the Tallow
Exchange (15x9) and Saint Ivo's Steps can always stand in the yard, and the city
lamp can stand in the square. The generator also sets `lv.ward = { square: { x, y,
w, h, fountain: { x, y } }, yard: { x, y, w, h } }` (plain data, saved with the
level). With the district's `cavesChance` (0.1) it builds the old caves instead.

Its numbers are `WARD` in the same file:

| Name | Default | What it is |
|---|---|---|
| `vStreets`, `hStreets` | `[3, 4]`, `[2, 2]` | Streets running north-south and east-west. |
| `street` | `3` | Street width (and gate width). |
| `jogs`, `jogMax` | `[1, 3]`, `2` | Places a street steps a tile sideways, and how far it may wander. |
| `fallen` | `[1, 3]` | Stretches of street that have fallen in. |
| `plaza` | `{ w: [13, 15], h: [9, 9] }` | The square round the fountain (odd sizes). |
| `yard` | `{ w: 17, h: 11 }` | The market yard's open floor. Keep it at least two wider and taller than the biggest Chandlers landmark. |
| `split` | `{ w: 8, h: 6 }` | A building wider or taller inside than this is split in two. |
| `minSide` | `2` | The narrowest building inside. |
| `innerDoors`, `secondDoor`, `breach`, `openDoor` | `0.2`, `0.25`, `0.15`, `0.35` | Extra doors between neighbours, a second street door for a big building, a wall come down to rubble, a doorway with no door left. |
| `rubble`, `streetRubble` | `0.2`, `[2, 6]` | Fallen plaster inside (themes multiply it) and rubble piles in the streets. |
| `tries` | `20` | Layouts tried before giving up (the game then falls back to rooms). |

The bot needs nothing new here: it opens doors and walks streets like any other
corridor (`tools/test-ward.mjs` walks it through depths 3-5).

The ward's floors are also greased: see *Tallow grease* under *Surfaces*.

## Traps

Levels from depth 2 hide a few traps on open floor: pressure plates (darts),
tripwires (wake everything nearby), gas vents (confusion) and cracked floor (drops
you to the next depth). A trap is invisible until it is in the light, either in your
lantern's radius or on a lit tile, so a shuttered lantern means you only see the
next step. Once spotted it becomes its own tile, auto-explore and travel walk around
it, and walking into it asks you to walk into it again before you step on it.
Traps never take your last hit point.

Traps are stored on the level as `game.level.traps` (`[{ x, y, kind, found }]`).
To add one from a mod, push an entry there (for example in a `levelStart` hook);
`kind` is one of `dart`, `alarm`, `gas`, `collapse`. Use the `trap` event to add
effects to existing kinds.

## Shrine gifts

Kneeling at a shrine altar (step onto it, or press `g` on it) offers three gifts
from `BOONS` in `src/data/rooms.js`, and the player takes one. Each altar answers
once. The three are rolled on the first kneel and kept (a shrine room's `offer`,
or `level.altarOffers` by tile for any other altar), so kneeling again shows the
same roll; `ok(game)` is checked again each time and on `choose()`, so a gift
that can no longer apply is left out, and the altar is not spent on it.

```js
api.addBoon({
  id: 'midas', name: 'Gilded hands', desc: 'Every gold pile on this level doubles.',
  ok: (game) => game.s.items.some((it) => it.type === 'gold'),  // optional: only offer when useful
  apply(game) { for (const it of game.s.items) if (it.type === 'gold') it.qty *= 2; },
});
```

### Choices for the UI

While a choice is open, `game.s.pendingChoice` is
`{ kind: 'altar', x, y, title, text, options: [{ id, name, desc }] }` (plain JSON, so it
survives a save). Call `game.choose(i)` to take option `i`, or `game.declineChoice()`
to walk away; neither uses a turn. Any other action also closes it.
`game.interact()` acts on the tile you stand on (it reopens an altar), and `g`
(pickup) calls it when there is nothing to pick up.

## The Dawnstone's endings

Stepping onto the Dawnstone lifts it (`game.liftDawnstone()`): it leaves the
floor for good (`game.s.dawn = { carrying: true, depth, turn }`, so
`game.carriesDawnstone()` is true), light floods the level (`game.dawn()`, with
the `dawn` sound), the `liftDawnstone` event fires, and a choice opens:
`game.s.pendingChoice = { kind: 'dawnstone', x, y, title, text, leave, options }`.
The run is **not** over yet. While this choice is open the world holds still:
`game.act()` refuses every command, no monster moves, and entering a level
keeps the choice.

The options come from the endings list (`ENDINGS` in `src/data/endings.js`,
plus `api.addEnding`), filtered by each ending's `ok`. `end` (END HERE) is
always offered and always first, so the bot and `Esc` take it.

```js
api.addEnding({
  id: 'kneel', name: 'Kneel and give thanks',
  desc: 'The same win, with a line in the log.',
  ok: (game) => game.player.hp === game.player.maxHp, // optional: only offer it sometimes
  take(game) { game.msg('You kneel in the light.', 'story'); game.winDescent('kneel'); },
});
```

| Field | Meaning |
|---|---|
| `id` | Saved in the choice and in `game.s.ending` when it wins. Reusing `end` replaces END HERE. |
| `name`, `desc` | The button. |
| `ok(game)` | Optional. Offer it only when this returns true (an error counts as false). |
| `take(game, choice)` | What choosing it does. It must either end the run with `game.winDescent(id)` (which sets `s.won`, `s.over` and `s.ending`, shows the win and fires `win`), or set the run going again on the Dawn Road with `game.takeDawnRoad()`, which wakes the depth, queues the first hollows and sets the world moving. A road set by hand (`game.s.dawn.road`, then `game.advance()`) must be the object `takeDawnRoad` builds (`{ from, turn, top, depths, refuge }`); one without a numeric `from` (`true`, `{}`) is replaced by it, but the depth you set out on is not woken and sends no hollows. If `take` neither ends the run nor sets a road, including when it throws before doing either, the game ends the run with END HERE, so a broken ending can never leave the stone lifted and the run stuck. |

`game.choose(i)` takes option `i` (`game.chooseEnding(i)` underneath).
`game.declineChoice()` does **not** walk away from this choice: it takes END
HERE. An option whose id is no longer in the list (a mod removed since the
save) also falls back to END HERE. The choice is plain JSON, so a save made
with it open loads with it open. The score is unchanged: lifting the stone and
ending here scores the 3000 a win always has.

## The Dawn Road home

The game's own second ending (`src/packs/dawnroad.js`, engine
`src/dawnroad.js`, numbers and words `src/data/dawnroad.js`). THE DAWN ROAD
(`id: 'road'`, offered whenever the stone is lifted below the town) calls
`game.takeDawnRoad()`: it sets `game.s.dawn.road = { from, turn, top, depths, refuge }`
and sets the world going again. From then until the run ends,
`game.onDawnRoad()` is true and these rules hold. The details were decided when
the road was built (the plan file was not in the repository); each is a named
number in `DAWN`, so a mod can change it, and `DAWN` and `HOLLOW` are both on
`--tune` (`node tools/sim.mjs 400 --dawn --tune HOLLOW.hp=32`; the hollow is
copied into the registry when it is built, which the sim does after `--tune`).

| Rule | How |
|---|---|
| The light is locked at radius 9 | `lanternStats` reports `light: DAWN.light`, `lit: true`, `dial: 3`, `notice: DAWN.notice` (22, Blaze's) and `stone: true`, whatever the dial, the oil or a set-down lantern. No oil burns for the light, though Flash and Lance still spend the lantern's oil. `setDial`, the shutter and `setLantern` refuse ("The stone burns as it will."). Kindling a lamp is fed as a blaze would. Water does not hide it (`waterLight` lets it through in a canal), and a hushwraith's `snuff` does nothing to it (`game.roadSnuff(m)` says so). `game.stats().stone` is true, and the lantern gauge names the stone. |
| Every depth wakes and hunts | On setting out and on every arrival, every monster on the level (not a mimic still pretending, not townsfolk, not a peaceful one) wakes and hunts you (`game.roadWake()`). With `DAWN.track` on, whatever hunts you is told where you are every turn, so it never loses you. |
| Hollows follow you | A new monster, `hollow` (`HOLLOW`, freq 0: only the road brings them). On setting out `DAWN.hollowsFirst` are queued where the stone lay; on each arrival the hollows still alive on the level you left come after you (with the health they had), plus `DAWN.hollowsPerDepth` new ones and one more for every `DAWN.hollowsEvery` depths already climbed, `DAWN.hollowMax` at most. Depths climbed (`s.dawn.road.depths`) is `from - top`, `top` being the shallowest depth reached: going back down, and up again, adds nothing (the hollows still follow you down). They climb out of the stairs you came by, one a turn, from `DAWN.hollowDelay` turns after you arrive (`game.s.dawn.rise`). |
| Relit lamps are refuges | No hollow steps into a lit city lamp's ring (`canStep` asks `game.hollowBarred(m, x, y)`). Standing in one with a hollow close by says so once a depth, with the `refuge` sound, and finds the `refuge` Lore entry. Other monsters may still come in. A hollow never climbs out inside a lit ring: when the stairs lie in one it comes out at the nearest free tile outside (`game.roadRiseSpot(x, y)`, up to `DAWN.riseReach` tiles off), and one inside a ring (the lamp lit round it) is pushed out (`game.roadShelter()`, with the `refuse` sound). While you stand in the ring, hollows held off outside it do not stop a rest (`r`; `game.restHeldOff(m)`), but one right beside you does; auto-explore still counts them. |
| No shortcuts | The lamp line will not carry the stone (`offerLineHome`, `startRide` and `rideHome` refuse, with the `refuse` sound); a scroll of recall is spent and does nothing; a recall already humming stops; a collapsing floor holds; umbral ground and Saint Ivo's Steps already refuse a stone-carrier (`game.carriesDawnstone()`). Going down the stairs is allowed (that depth wakes too). A teleport (`game.teleportPlayer()`, from a scroll or a reflected curse) still works, but on the road it only lands on ordinary ground (`game.umbralSolid(x, y)`): the stone cannot be shuttered, so a lit umbral arch would never open and a night cache or ledge would hold you for good. |
| Emberwell is a dawn win | Arriving in the town on the road calls `game.roadHome()`: `winDescent('dawn')` (so `s.ending === 'dawn'`), the `dawnHome` fx and sound, the `dawn-road` Lore entry, the `dawnWin` event and Chronicle event. `summary()` multiplies the score by `DAWN.scoreMult` (2) and sets `dawn: true`. |
| A fall keeps the win | Dying on the road calls `game.roadFall()` instead of the usual death: `winDescent('road')`, `s.deathBy` stays null, `s.dawn.fell = { by, depth }`, no Line of the Flame record and no gutterlight. It scores what END HERE would have. |

`summary()` also carries `ending` (`'end'`, `'dawn'`, `'road'` or a mod's id),
`dawn` (true only for a dawn win) and, when the road was taken,
`road: { from, depths, fell }`. The Chronicle keeps them in `records`; a
`dawnWin` event adds to `chron.totals.dawnWins` and teaches the Warden
`@dawn` (see The Warden remembers): it takes a place in the same list of
three, after the winner's calling. No new per-level state: everything lives in
`game.s.dawn` (run state, plain JSON), and the hollows are ordinary monsters.

The bot (`tools/sim.mjs`) takes END HERE. With `--dawn` it takes the road and
climbs: `Bot.climb` walks to each depth's stairs up (exploring first if it never
saw them), rests on the stairs below `ROAD_REST` of its health when nothing is in
sight, and goes up. The report then has a Dawn Road line (taken, reached
Emberwell, fell, by depth).

## The Keeper ending

The game's own third ending (`src/packs/keeper.js`, engine `src/keeper.js`,
numbers and words `src/data/keeper.js`), and the plainest example of an ending
with an `ok`:

```js
api.addEnding({ ...KEEPER_ENDING, ok: (g) => !!g.keeperReady?.(), take: (g) => g.takeKeeper() });
```

SET IT BACK (`id: 'keeper'`) is offered when `game.keeperReady()` is true: every
page of the Codex (`CODEX`, all eighteen) is in `chron.codex` or was found
tonight (a `{ t: 'codex' }` event in `game.s.chronOut`), and the descent is not
today's (`s.daily`) or a walked road (`s.walk`), which everyone plays alike.
The packs are applied in order, so the choice reads END HERE, THE DAWN ROAD,
SET IT BACK. `game.takeKeeper()` sets `s.dawn.carrying = false` and
`s.dawn.setBack = true`, puts a `dawnstone` back on the floor where you stand
(for the final map), logs the line, pushes the `keeper` fx (its own sound,
heard everywhere, and a burst), calls `winDescent('keeper')` and then writes
the Chronicle event `{ t: 'keeperWin', calling, name }` and emits `keeperWin`.

`s.won` stays `true` (a boolean, as for every win): the ending is told only by
`s.ending === 'keeper'`. `summary()` carries `ending` and `keeper: true`, and
the score is `Math.round(score * KEEPER.scoreMult)` (1.5, on `--tune` as
`KEEPER.scoreMult`). The endings are exclusive, so a score is never multiplied
by both the Dawn Road's 2 and this. The `keeperWin` reducer adds to
`chron.totals.keeperWins` (the Archivist calling's unlock) and keeps the first
keeper in `chron.flags.keeperFirst = { night, name, calling }`; the Night card
says Tamsin Reed writes the name into the Codex. The ordinary `win` event
already teaches the Warden the calling, so there is no `@keeper` memory. The
Codex's foot (`codexTabHtml(codex, events, flags, barred)` in
`src/ui-codex.js`) counts the pages still to find, or says the stone may be set
back (in today's descent or a walked road, `barred`, it says not here), and
names the first keeper.

The Archivist (`archivist`, unlock `keeperWins` 1) knows every scroll on sight
and has `trait.echoSight: 3`: `game.lastNightShown()` reads
`game.trait('echoSight') ?? ECHO.sight`, so a mod calling or ancestry can lower
(or raise) the light an echo needs the same way. No save change: everything
is run state in `game.s.dawn` and `game.s.ending`. The bot never takes SET IT
BACK (`Bot.pickEnding` takes END HERE, or the road with `--dawn`) and never
collects Codex pages, so there is no sim flag for it.

## Useful game methods for mods

`game.msg(text, style)` (styles: `good`, `bad`, `warn`, `info`, `loot`, `magic`, `story`),
`game.spawn(typeId, x, y, { asleep, hunting })`, `game.damage(target, n, kind, source)`,
`game.heal(target, n)`, `game.addStatus(target, name, turns)`, `game.splash(x, y, r, fn, colour)` (calls `fn` for every
creature within `r` that the blast can reach: walls and closed doors shield whoever is behind them),
`game.makeItem(typeId, { x, y, qty })` (push it to `game.s.items` to place it),
`game.spawnIn(room, type, opts)`, `game.placeIn(room, type, extra)`, `game.rollLoot(depth, filter)`
(see Special rooms), `game.trapAt(x, y)`, `game.rouse(x, y, r)`, `game.rollRelic(depth, filter)`,
`game.darkenLevel()`, `game.dawn()` (see Uniques, Boss phases and Relics),
`game.addSurface(x, y, 'oil' | 'fire' | 'smoke', turns?)`, `game.surfaceAt(x, y)`, `game.clearSurface(x, y)` (see Surfaces),
`game.player`, `game.level`, `game.rng` (always use this for randomness so seeds replay),
`game.enterLevel(depth, { arrive, land })`, `game.ascend()`, `game.descend()`. On a
kept level, `land(lv)` (called as the game) may return where you step out when
it is not the stairs (`game.lampLanding` for a ride on the line, the shadow
steps' spot beside the stairs down): you stand there before newcomers move in,
so they keep their distance from where you really arrive.

**Whose blow.** `damage()`'s `source` is whose blow it is. Only `game.player`
puts a monster on your trail at your place (`m.hunting`, `m.target`); any other
source (`null` for a burn or poison ticking, a trap or the world's fire, or
another monster) only wakes it, and it finds you by sight if it can, so a hood,
the potion of the unseen and `game.teleportMonster(m)` hold (a splitting
monster's new half knows what its parent knows). A death is yours
(experience, kills, contracts) when `source` is `game.player`, the kind is
`'fire'` or `'lightning'`, or it is a `'burning'` or `'poison'` tick whose burn
or poison is yours: `m.burnNotYours` marks a monster's fire (see Tells), and
`m.poisonYours` marks poison you dealt. `addStatus(m, 'poison', turns)` clears
that mark (a monster's poison is not yours), so an item of yours that poisons
sets `m.poisonYours = true` after it, as the potion and wand of gall do. A death
burst (`burst`) of a monster whose death is yours is yours too, and so is the
poison it leaves.

## Testing your mod

```bash
node tools/test.mjs
```

```bash
node tools/sim.mjs 200
```

The first runs quick checks. The second has a bot play 200 games and reports how
far it gets and what kills it, so you can see whether your new monster is too strong.
Save one run before your mod and one after (`--no-mods` leaves every mod out, `--json >
a.json` saves the results) and `--compare a.json b.json` says whether the win rate moved
by more than chance. `node tools/balance-guard.mjs 400 --jobs 4` checks the whole
standing rule: win rate inside 8-12% with every calling, no stuck runs, turns fast enough.

If your mod is something a player chooses to use (a lever, a landmark, a new action),
the default bot will not use it. The bot's behaviour flags (`--landmarks` and `--swim` so far) play
the same seeds with and without the behaviour and print one A/B line; adding a flag for
your own system means a rule in `tools/sim.mjs` (see `Bot.useLandmarks`) and its name
in `BEHAVIOUR_FLAGS`.

**Offline, and your mod.** In the browser, a copy you run yourself has no service
worker, so an edited mod shows on the next reload. A published copy (stamped by
`tools/stamp-version.mjs`, see the README's Checks) keeps every file of the site
for offline play, listed in its `precache.json`: everything but `tools/`, `exercises/`, dot
files, `*.md`, `package.json`, `version.json`, `sw.js` and `precache.json`. So a
mod in `mods/`, and any file it imports or fetches from inside the site, is kept
too, with nothing to register. A file kept that way is served from the cache
until the next published version, so fetch a file that must always be fresh with
`{ cache: 'no-store' }`, as `src/version.js` does for `version.json`; the service
worker sends those to the network. It never touches `localStorage`. The bot
ignores all of this (UI only).

## Filters and events

An **event** tells your mod that something happened. A **filter** lets your mod
change a number (or a yes/no) the game is about to use. Both are registered in
`setup(api)`.

```js
api.on('noise', (game, x, y, r, kind) => { /* something made a noise */ });
api.filter('oilBurn', (game, perTurn) => perTurn * 0.9); // return the new value
```

The game asks a filter with `game.ask(name, value, ...args)`. It hands `value`
to the first function registered under that name, passes what comes back to the
next one, and so on, in the order they were registered (the game's own packs in
`src/packs/` first, then mods). Always return a value, even if you didn't change it.

| Filter | Value, then the extra arguments | Asked when |
|---|---|---|
| `walkable` | `ok` (true/false), `x, y, who` (`who` is the player or a monster; when a monster is about to be placed, a stub `{ type }` with its id) | anything checks whether a tile can be walked on: moving, pathing, auto-explore, spawning. `game.walkableAt(x, y, who)` is the easy way to ask. |
| `lightSources` | the array of `{ x, y, r, kind }` | the light map is worked out. Push your own lights and return the array. |
| `notice` | `range`, `monster` (always a real monster; the side panel shows the range before this filter) | a monster checks whether your light gives you away |
| `oilBurn` | oil burned per turn | the lantern burns |
| `wanderEvery` | turns between wandering monsters (on average) | each turn |
| `wardenHp` | the Warden's starting health, `lampsLit` | the Warden wakes in its hall, before what it remembers adds to it. The sim's `--tune wardenBaseHp=...` (and `wardenPerLamp`, `wardenMinHp`) works through this filter: it adds the difference between the tuned and the shipped numbers to whatever earlier filters gave, so a mod's own change still counts. At tier 3 `lampsLit` is the lamps that thin it (`game.wardenLamps()`). |
| `wardenMemoryMax` | how many of its stored winners the Warden meets (`WARDEN_MEMORY_MAX`, 3) | the Warden wakes (`game.wardenMemoryList()`). The tiers add `TIER.extra` at tier 1 and up; the sim's `--tune wardenMemoryMax=4` adds the difference to whatever earlier filters gave. |
| `wardenMemory` | the ids it remembers, oldest first; `{ max, stored }` (the filtered max, and the Chronicle's whole kept list) | right after `wardenMemoryMax`. The tiers put patience (`'@patience'`) first in any slot nobody fills. Return a new array. |
| `monsterAct` | `false`, `monster, { dd, seesPlayer, inLos }` | a monster's turn, after its own `act`. Return `true` if you used its turn. |
| `playerDamage` | `n`, `target, kind, source` | the player is about to take damage |
| `meleeDamage` | `n`, `attacker, defender, crit` | a melee hit has rolled its damage, before armour |
| `stepCost` | `energy` (100 is one turn), `who, x, y` | the player steps onto a tile |
| `interact` | `false`, `x, y` | `g` (or a click) on your own tile. Return `true` if you handled it. |
| `lore` | the list of Lore of Ruin entries | the journal is read. `api.addLore(entry)` is the easy way in. |
| `xpTaper` | `mult` (1 is full XP), `monster` | a kill's XP is worked out (and a tooltip asks). Return 1 to switch the taper off for that monster; see [Going back up](#going-back-up-restocks-the-xp-taper-and-hops). |
| `bump` | `false`, `x, y` | you walk into a tile that is not a monster or a door, before the walk check. Return `true` if you handled it (a barrel shoved, a lever pulled); the turn is used. |

New events (the older ones are in the Events table above):

| Event | Arguments after `game` |
|---|---|
| `noise` | `x, y, r, kind` (see `game.noise`) |
| `hit` | `attacker, defender, damage, crit` (a melee blow landed) |
| `miss` | `attacker, defender` |
| `moved` | `who, fromX, fromY` (the player or a monster took a step) |
| `leaveLevel` | `depth` (you are about to leave it) |
| `lanternSet` | `x, y` (the lantern was set down) |
| `lanternTaken` | (picked up again) |
| `dial` | `n` (the lantern dial was turned to `n`) |
| `knock` | (you knocked on the lantern; see The knock) |
| `fell` | `who, depth` (the player or a monster dropped through to `depth + 1`) |
| `discover` | `id` (a Lore of Ruin entry was learnt for the first time ever) |
| `freeze` | `cells, turns` (a cold blow landed on water or canal tiles; the ice pack freezes them, see [Ice](#ice-frozen-water)) |
| `lampLit` | `depth, lamp` (a city lamp caught; see City lamps) |
| `firstLight` | `depth, lamp, monsters` (a city lamp's first light, just after `lampLit`; the monsters it caught, perhaps none) |
| `lampLine` | `depth` (you rode the lamp line; 0 is home; from one lit lamp to another, the depth you hop to) |
| `lampTended` | `depth, lamp` (a kept lamp topped up: this descent's now; not `lampLit`, see "Kept lamps") |

A `walkable` filter runs for every tile of every path search, so give it a
`tiles` list of the tile ids it cares about (`fn.tiles = [api.T.CANAL]`). While
every walkable filter has one, levels without those tiles keep the fast path
(see Umbral architecture below).

**Worked example: a cheaper wick.** This mod makes the Wick setting burn half
as much oil, and tells you the first time you use it.

```js
export default {
  name: 'thrifty-wick',
  setup(api) {
    api.filter('oilBurn', (game, perTurn) => (game.player.dial === 1 ? perTurn / 2 : perTurn));
    api.on('turn', (game) => {
      if (game.player.dial === 1 && !game.s.thriftyTold) {
        game.s.thriftyTold = true;
        game.msg('Your wick sips at the oil like a careful aunt.', 'info');
      }
    });
  },
};
```

Two more helpers come with the filters: `game.noise(x, y, r, kind)` makes a
sound (sleepers within `r` may wake, awake monsters come to look; the usual radii
are in `NOISE` in `src/lantern.js`), and `api.addGenerator(id, fn)` registers a
level generator (see the district docs). Content packs, the game's own mods, live
in `src/packs/` and are listed in `src/packs/index.js`. Level layers: a module
that keeps its own per-tile array on the level pushes its name onto `LAYERS`
(from `src/mapgen.js`) so saves keep it. When you change what is walkable while
the game runs, add one to `level.version` so pathing notices. `level.seen` holds
`0` for unknown, `1` for seen (in view, or put on the map cell by cell: a
hold's first sight, the knock echo, chalk, the magpie and the like), and `MAPPED`
(`2`, from `src/mapgen.js`) for on your map but never in view. Mapped cells are
drawn and pathed as seen, but auto-explore treats only `MAPPED` as unexplored and
still walks them, so it finds what lies there by sight. To put cells on the map without showing them, use `lv.seen[i] ||= MAPPED`
or `game.revealMap()` (the whole level). Auto-explore only heads for items you
have seen (`it.seen`), and the sim bot's own frontier search (`Bot.frontierPath`)
judges the same way. Should its plan ever send it back and forth between two
tiles, `game.exploreStep()` stops with `EXPLORE_UNSETTLED` (from `src/game.js`).

## The lantern dial

The lantern has four settings, in `DIAL` in `src/lantern.js`:

| Setting | `p.dial` | Light radius | Oil a turn | Noticed from | Wanderers |
|---|---|---|---|---|---|
| Shuttered | 0 | your dark sight (1.5) | 0 | 4 | x0.67 |
| Wick | 1 | 3 + half your light bonus | 0.4 | 8 | x0.8 |
| Open | 2 | 5 + your light bonus | 1 | 13 | x1 |
| Blaze | 3 | 8 + your light bonus | 3 | 22 | x2 |

Keys: `f` shutters or reopens (at the last lit setting), `[` and `]` turn it down
and up, `d` sets the lantern down or picks it up. Turning the dial takes no time.
Blaze needs 100 oil and drops back to Open below that. Standing in moss light with
Wick or less, you are noticed from at least 7.

Striking an awake monster that is not hunting you, while only your own wick (or
nothing) lights you, does double damage: an **ambush**.

A **set-down lantern** (`game.player.lantern = { x, y, depth, dial }`) keeps
burning your oil. Monsters that can see it go and look at it
(`monster.investigate`), and you can watch its pool of light from the dark.
While it is down, `player.lanternOn` is false (nothing in your hand is lit), so
old snuff and drain code leaves it alone, and `player.dial` is the lantern's
own setting. If the oil runs out it gets `lantern.out = true` and stays dark,
even after a refill, until you pick it up.

Useful methods: `game.setDial(n)`, `game.toggleShutter()`, `game.setLantern()`,
`game.takeLantern()`, `game.stats().dial / .notice / .lit / .lantern`,
`game.lightMap()` (0 dark, 1 moss or lamp light, 2 lit by a lantern or other
source), `game.isLitAt(x, y)`, `game.unlitAt(x, y)`, `game.awarenessOf(monster)`
(`'asleep'`, `'idle'`, `'investigating'` or `'hunting'`). Old code may still set
`player.lanternOn`; the dial follows it.

**Worked example: a lantern that likes the dark.** A charm that adds a light
source of its own, a faint ring round you, whenever you are shuttered:

```js
api.addItem({ id: 'glowworm_jar', name: 'jar of glow-worms', kind: 'charm', glyph: '"', colour: '#bfffb0',
  freq: 2, depth: [2, 10], desc: 'A jar of patient green light. It glows brighter when your lantern is shut.' });
api.filter('lightSources', (game, list) => {
  const p = game.player, charm = game.equipped('charm');
  if (charm?.type === 'glowworm_jar' && p.dial === 0) list.push({ x: p.x, y: p.y, r: 2, kind: 'glowworm' });
  return list;
});
```

Side panel blocks: a UI installer (see `src/ui-lantern.js`) can push
`{ id, order, html(game) }` onto `UI.sideBlocks`; they are drawn in order under
the health bar, each in a box of its own (`<div id="sb-<id>">`). The lantern gauge
is order 0. The panel is redrawn after every action, but a block whose HTML is
unchanged is left alone, and one that holds keyboard focus is brought up to date in
place, so a focused button stays the same element: give a button the same tags
from turn to turn, and a `data-lact` (a command) or `data-dial`, so focus can find
it again after a sheet it opened closes.

## Lightview

`w` turns Lightview on or off (no turn passes). Every tile in sight is washed by
its light level and numbered, at every zoom: **0** dark, **1**
lasting light (moss, glowcaps, a relit lamp: `level.lit`), **2** lit by a source
(`game.lightMap()`). Tiles you remember but cannot see are washed faintly from
what you saw (`level.lit` only, never the live map), with a faint number. A dashed square round you is
your notice ring, `game.stats().notice` (a shard's dark lowers it further): the
square shape is honest, because noticing counts king moves (`dist()` in
`src/fov.js`). With the lantern set down, a second square shows how far it lures
(`DIAL[set.dial].notice`). Found umbral ground is outlined, solid where it holds
you and crossed where light touches it; unfound ground is not shown. A relit
lamp's shelter is a pale circle (`LAMP_RADIUS`). A panel over the map's corner
says each rule in words, and the hover tooltip adds why a tile is lit and whether
something standing there would notice you. On a phone the panel is a one-line
key under the strip (on its side, the top right, clear of the pad), counted in
`renderer.inset`; holding a tile gives the rest.

Every number comes from the live tables (`DIAL`, `UNLIT_NOTICE`, `MOSS_NOTICE`,
`SHROUD_WICK` in `src/lantern.js`, `LAMP_RADIUS`, `SHARD_NOTICE`, `BLIND_NOTICE`),
so a mod or `--tune` that changes them changes the overlay too.

The pure part is `src/lightview.js` (no DOM; it changes nothing and draws no
random numbers):

| Function | Returns |
|---|---|
| `lightview(game)` | `{ cells, memory, ring: { x, y, r, lines, hidden }, bait, lamp, umbral: [{ x, y, holds }] }` |
| `noticeRule(game)` | `{ r, lines, hidden }`: your notice radius and each rule behind it, in words |
| `lightviewRules(game)` | `[{ title, text }]`: the panel's rules |
| `explainTile(game, x, y)` | the tooltip lines for one tile |
| `sourceAt(game, x, y)` | the light source (`{ x, y, r, kind }`) that lights the tile, or null |

A mod that adds a light source with a new `kind` (see the glow-worm jar above)
can name it for the tooltip, or it reads "a light":

```js
import { SOURCE_NAMES } from '../src/lightview.js';
SOURCE_NAMES.glowworm = 'your jar of glow-worms';
```

Drawing is `src/render-lightview.js` (`Renderer.prototype.drawLightview`, called
from `frame()`; the dashed square's label keeps inside `renderer.inset`, below the
phone's strip and key); the key, panel, tooltip and the `lightview` sound are
`src/ui-lightview.js`. The choice is kept in the settings (`meta.lightview`). The
test bot never uses it: it reads the game directly, so the overlay cannot change
the win rate.

## Lantern arts: Flash and Lance

Two things the lantern does besides light the way. The behaviour is
`src/lanternarts.js` (a `Game` mixin, no DOM), the numbers and words
`src/data/lanternarts.js`, the wiring `src/packs/lanternarts.js`, the keys
`src/ui-lanternarts.js`.

| Key | Art | Cost | What it does |
|---|---|---|---|
| `e` | Flash | `FLASH.oil` (60) and a turn; then `FLASH.cooldown` (20) turns before the next | Every hostile monster within your light radius (at least `FLASH.minRadius`, 3) along a clear line is **dazzled** for `FLASH.daze` (3) turns, a boss or unique for `FLASH.bossDaze` (1). Shy and shadow things also take `FLASH.burn` (2d6) light damage and flee for `FLASH.fear` (5) turns. A noise of `FLASH.noise` (6). |
| `a` | Lance | `LANCE.oil` (30) and a turn | A beam `LANCE.range` (8) tiles long, aimed like a wand (`zapPath`'s `'beam'`: through monsters, stopped by walls). Each tile it crosses stays lit for `LANCE.lightTurns` (50) turns; each monster it touches is **marked** for `LANCE.mark` (12) turns. |

Neither works without the lantern in your hand, in town, while swimming, or
with less oil than it costs; a refusal costs no turn.

**Statuses** (counters in `m.status`, saved with the monster):

- `dazzled`: accuracy down `DAZZLE_ACC` (30), no ranged attacks, and no new
  tell (wind-up). A tell already winding up is broken. A def's own `act()` that
  shoots checks it too (the Warden's chain lash does).
- `marked`: `canSee(m)` is true anywhere in your line of sight (`game.los`),
  lit or not, shadows too; your accuracy against it is up `MARK_ACC` (15).

Who is dazzled and burnt reads the monster's data:

| Field | Effect |
|---|---|
| `noDazzle: true` | neither dazzled nor burnt (the Lampless Abbess) |
| `photic: 'blind'` | not dazzled (it never saw the light) |
| `shadow: true` or `photic: 'shy'` | burnt and sent fleeing |
| `boss` or `unique` | dazzled only `FLASH.bossDaze` turns |

**Methods.** `game.flash()`, `game.lance(x, y)` (both return whether a turn
was used), `game.flashReadyIn()` (turns left on the cooldown),
`game.flashRadius()`, `game.flashTargets()`, `game.flashBurns(def)`,
`game.flashDaze(def)`, `game.lancePath(x, y)` and `game.artBlock(what, cost)`
(why not, as a log line, or null).

**Events.** `'flash'` (monsters caught) and `'lance'` (the path, the monsters
marked). A mod can react, for example to make a moth love a flash:

```js
export default {
  name: 'moth-flash',
  setup(api) {
    api.on('flash', (g, caught) => {
      for (const m of caught) if (g.mdef(m).photic === 'moth' && m.hp > 0) m.status.afraid = 4;
    });
  },
};
```

**The lance's light** is per-level state: `level.lance = [[x, y, untilTurn], ...]`,
plain JSON, saved with the level (`SAVE_VERSION` 8) and kept while you are away
(it is timed by the run's turn). The pack adds each live tile as a radius-0
light of kind `'lance'` through the `'lightSources'` filter, and drops spent
tiles on `'turn'`. Lightview calls it "the line your lance lit".

**Tuning.** `FLASH` and `LANCE` are objects, so the sim can try other numbers:
`node tools/sim.mjs 400 --calling all --jobs 4 --tune FLASH.oil=80 --tune FLASH.cooldown=30`.

**The bot** (`tools/sim.mjs`, `Bot.flashPack`) flashes when two or more shy or
shadow things it can see stand within three tiles, in the flash's reach, none
already fleeing, with more than 400 oil (`FLASH_BOT_OIL`) and the wick ready.
It never lances. `--no-flash` turns the flash off and plays the same seeds
with the default bot for an A/B line.

## Spells and prayers

*Magic and the Chapel, item 1.* A calling with a `school` casts. The behaviour
is `src/magic.js` (a `Game` mixin, no DOM), the numbers and words
`src/data/magic.js`, the wiring `src/packs/magic.js`, the Rites sheet and keys
`src/ui-rites.js` (`s` lists your workings, a number casts one, `S` casts the
last again). The Wickwright (`school: 'wick'`) casts **spells paid in lantern
oil**; the Votary (`school: 'candle'`, item 2) says **prayers paid in
devotion**, from the same registry: see [Devotion, wayside candles and
prayers](#devotion-wayside-candles-and-prayers) for what is different.

**Adding a spell.** One registry holds both, `reg.spells`, upserted like
`addBoon` (an existing id is merged):

```js
export default {
  name: 'cinder-hush',
  setup(api) {
    api.addSpell({
      id: 'hush', name: 'Cinder Hush', level: 3, school: 'wick', pays: 'oil', cost: 30, aim: 'self',
      desc: (def, F) => `Every sleeper within ${2 + F} sleeps on, deeper.`,
      check(g, def, x, y, F) { return g.s.monsters.some((m) => m.asleep) ? null : 'Nothing near is asleep.'; },
      cast(g, def, x, y, F) {
        for (const m of g.s.monsters) if (m.asleep && Math.max(Math.abs(m.x - g.player.x), Math.abs(m.y - g.player.y)) <= 2 + F) m.status.slow = 5;
        g.msg('You breathe the flame down to a whisper.', 'magic');
        g.fx.push({ t: 'veil', x: g.player.x, y: g.player.y, r: 2 + F }); // every effect needs a sound: reuse one or add your own
      },
    });
  },
};
```

| Field | Meaning |
|---|---|
| `id`, `name` | key, and the name in the sheet and the log |
| `level` | the character level it is learnt at, automatically (no books, no choice) |
| `school` | `'wick'` (spells) or `'candle'` (prayers): only a calling of that school knows it |
| `pays` | `'oil'` or `'devotion'` |
| `cost` | oil before Wits trims it; 0 is free |
| `aim` | `'self'`, `'bolt'` or `'beam'` (aimed like a wand, through `zapPath`), or `'tile'` |
| `range` or `rangeBase` + `rangePerF` | how far an aimed spell reaches |
| `desc` | a string, or `desc(def, F)`: one line for the sheet at power F |
| `check(game, def, x, y, F)` | optional: a refusal line, or null. Must not change the game. |
| `cast(game, def, x, y, F)` | what it does. The engine has already spent the oil and will make the noise. |

**Power and cost.** F is the dial when you cast (`game.spellPower()`): Wick 1,
Open 2, Blaze 3; Shuttered refuses. The oil a spell costs is
`max(MAGIC.minCost, ceil(cost x (1 - Wits oilSave)))` (`game.spellCost(def)`):
Wits only, not rings, perks or blessings. Every cast takes a turn and makes a
noise of `MAGIC.noiseBase + MAGIC.noisePerF x F` (2 + 2F) where you stood.
`game.castBlock(def)` says why not (no lantern in hand, set down, in town,
swimming, carrying the Dawnstone, shuttered, too little oil, not learnt, not
your school); a refusal costs no turn and makes no sound.

**Methods.** `game.cast(id, x, y)` (true if a turn was used),
`game.knownWorkings()`, `game.spellList()`, `game.spellDef(id)`,
`game.magicSchool()`, `game.spellPower()`, `game.spellCost(def)`,
`game.spellRange(def, F)`, `game.spellPath(def, x, y, F)` (a bolt stops where
you aimed it if it meets nothing first), `game.spellTargets(def)`,
`game.spellStrike(m, n, kind)` (a spell's blow, after the Warden's memory; it
returns the damage dealt, which is what Searing Glass's line adds up) and
`game.spellLightHolds(x, y)` (false on umbral ground).

**Filter and events.** `'spellCost'` (`(game, oil, def) => oil`); `'cast'`
(`def, F, x, y`) after every cast; `'levelUp'` (`level`), emitted by `gainXp` for
every level reached, which is how a calling learns (`game.learnWorkings`).

**State.** `s.magic = { last: { id, x, y, target, depth }, n: { id: casts } }` (S casts at `x, y` or `target` only on that `depth`);
`player.ward` with the status `warded` (Wick-ward's pool, taken last:
`game.damage()` calls `game.wardSoak(n)` after the `'playerDamage'` filter and
resistances, so the ward pays only what would reach you, and a blow it soaks
whole deals 0); per level, `level.motes` and `level.sear`, both
`[[x, y, untilTurn], ...]`, plain JSON saved with the level (`SAVE_VERSION` 11),
added as lights of kind `'mote'` (radius 1) and `'sear'` (radius 0). No spell's
light holds on umbral ground you have found; Searing Glass lights ground you have
not found like the rock or chasm it looks like, and it unweaves for those turns.

**The nine spells** (numbers in `SPELLS`, on `--tune`: `--tune SPELLS.ember.cost=15`):

| Lv | Spell | Oil | Aim | At power F |
|---|---|---|---|---|
| 1 | Ember Dart | 9 | bolt, 6 | 1d6 + 2F fire to the first thing hit; at Blaze it burns 3; oil or grease where it lands catches; a `reflect` monster sends it back |
| 1 | Wick-ward | 25 | self | for 20 turns the next 4 + 3F damage is soaked up |
| 2 | Soot Veil | 25 | self | the dial drops to Shuttered; whatever awake sees you within 5 is hooded 4 + 2F turns (bosses and the blind shrug it off) |
| 3 | Moth-lure | 20 | tile, 8 | a mote of light (radius 1) for 10 + 5F turns, and a noise of 6 + 2F there; an eater beside it drinks it; never beside umbral ground (refused beside ground you have found; beside ground you have not, the mote gutters out and the oil is spent) |
| 4 | Tallow-mend | 60 | self | heal 4 + 4F |
| 5 | Drink the Flame | 0 | self | every fire within 2 on a clear line goes out, 8 oil each, at most 80; puts out your own burning; works from a dry lantern |
| 6 | Ember-strew | 35 | tile, 6 | burning oil on the tile (Wick), a plus (Open), the 3x3 (Blaze); never on a tile beside you |
| 8 | Searing Glass | 50 | beam, 4 + 2F | 1d8 + 2F light to all on it, double for a thing of the dark (not `noDazzle`); its tiles stay lit 10 turns (not umbral ground you have found; ground you have not takes the light and unweaves) |
| 10 | Flicker | 40 | tile, 3 + F | step to a lit floor tile on your map and in your line of sight, reachable on foot within 3 x the range; not onto a monster you know of, water, a chasm, fire, umbral ground or a trap (one you did not know of: the cost is paid and you stay) |

Aimed tile spells take a floor tile on your map along a clear line from you,
lit or not. Umbral ground you have not found (`hollowKnown`) is the rock or chasm
it looks like (`tileLook`) to every aim. The log counts only what you can see
(`canSee`, after the light it lays): Soot Veil and Searing Glass tell of the
rest without a number.

**The Warden remembers a wickwright** (`WARDEN_ADAPT.wickwright`): its
`m.memory.spellWard` (`SPELL_WARD`, 0.5) is the share of a spell's damage it
takes in its first phase. The log says so once a fight (`m.spellWardSaid`, kept
on the Warden so a save keeps it said).

**The bot** (`tools/sim.mjs`, `Bot.castDefend` and `Bot.castAttack`) keeps at
least `CAST_FLOOR` (250) oil after any spell but Drink and Flicker. Before the
emergency potions: Drink when burning or among three fires; Flicker away under
25% health with something beside it and no healing potion; Soot Veil under 35%
with two or more hunters within 4; Tallow-mend under 45% with nothing beside
it and over 300 oil; Wick-ward with something beside it under 80% health and
over 300 oil. After the flash: Searing Glass through two or more (or one thing
of the dark) with over 500 oil, Ember-strew under two or more 3-6 tiles off,
Ember Dart at the most dangerous thing in reach with over 400 oil. It never
sends Ember Dart or Ember-strew within `BARREL_BLAST.r + SPELL_BARREL_GAP` (3)
of an oil barrel (`Bot.barrelNear`). It ignores Moth-lure. `--no-cast` never casts (an A/B with the default bot), and
`--calling a,b,c` spreads runs over just those callings.

### Devotion, wayside candles and prayers

*Magic and the Chapel, item 2.* The engine is `src/faith.js` (a `Game` mixin),
the numbers and words `src/data/faith.js` (`FAITH`, `VOTIVE`, `PRAYERS`,
`PRAYER_DESC`, `FAITH_TEXT`, all on `--tune`), the wiring `src/packs/faith.js`.

**Devotion** is `player.devotion`, 0 to `FAITH.max` (20), for one descent.
`game.addDevotion(n, why)` adds `n` plus the calling's `trait.devout`, through
the `'devotionGain'` filter (`(game, n, why) => n`), capped; it logs a line,
pushes fx `devotion`, adds to `s.faith.earned` and emits `'devotion'` (`n, why`).
The faith pack calls it for: a wayside candle lit (`FAITH.votive`, 2), the
`'lampLit'` event (`FAITH.lamp`, 3), the new `'gutterTend'` event, emitted by
`chooseGutter` when you tend a fallen delver's lantern (`FAITH.gutter`, 3), the
`'boon'` event (a dawn altar's gift, `FAITH.altar`, 2), and the Chapel's free
`vigil` service (`FAITH.vigil`, 1, once a trip home, and only when that trip
reached a new deepest level, so a hop down the stairs and back earns nothing:
`game.vigilOpen()`, `game.keepVigil()`; the first vigil of a run, before any
descent, is always open; a calling of school `'candle'` leaves with at least `FAITH.vigilFloor`, 6). No
devotion from kills or rest. `game.noChapel` (sim `--no-chapel`) turns all of it
off, and places no candles.

**Holy ground** (`game.onHolyGround(x, y)`): beside a lit wayside candle (any
of the 8 tiles round it), on an altar (`T.ALTAR`, `T.ALTAR_USED`), inside a
relit lamp's ring (`lampSheltered`), or inside a Hallowed Ring (`game.inHallow`).

**Prayers** are workings with `school: 'candle'` and `pays: 'devotion'`, added
with `api.addSpell` like spells; `cost` is in devotion. What differs:
`game.spellCost(def)` is `game.prayerCost(def)`: `cost - FAITH.darkDiscount`
(1) when your lantern is not lighting you (`!stats().lit`: shuttered, dry, set
down) or you stand on holy ground (one discount at most), never below
`FAITH.minCost` (1), then the `'prayerCost'` filter (`(game, n, def) => n`).
`game.prayerBlock(def)` refuses in town and when devotion is short; prayers
need no lantern (they work swimming, set down and dry). Every prayer takes a
turn, makes a noise of `FAITH.noise` (3), pushes fx `pray` and emits `'pray'`
(`def, x, y, swallowed`) instead of `'cast'`. Power F is 0 for a prayer. The
learn line is "Ama's book opens at a new prayer: X."

**Wayside candles** are tiles 48 `T.VOTIVE` and 49 `T.VOTIVE_LIT`: wall niches
(a wall with exactly one floor tile beside it orthogonally), not by a special
room or a landmark, at least `VOTIVE.fromStairs` (5) from both stairs,
`VOTIVE.fromUmbral` (3) from umbral ground or a chasm and `VOTIVE.apart` (8)
from each other (never by where you stand, so a fall does not move them), `VOTIVE.perLevel` [1, 2] a level on depths 1-14. They are
placed on `levelStart` for a first arrival on their own seed stream
(`${seed}:votive:${depth}`), never `game.rng`, so every other die on the level
is unchanged; `level.faithPlaced` stops a second placement and `level.votives`
lists where they are. Walking into one (the `'bump'` filter) lights it for
`VOTIVE.oil` (5) oil from a lantern in hand, or one tinderstick; it takes a
turn, pushes fx `votive`, emits `'votive'` (`x, y`), counts `s.faith.votives`
and gives devotion. A lit one is a light of kind `'votive'`, radius 1.

**State.** `player.devotion`; `s.faith = { earned, votives, vigilTrip, vigilDeep }`
(prayers said are counted with the spells in `s.magic.n`);
per level `level.faithPlaced`, `level.votives` `[[x, y]]` and `level.hallow`
`{ x, y, r, until }` (plain JSON, saved with the level, `SAVE_VERSION` 11);
player statuses `hallowed`, `stillflame` and `vigil`. `game.faithTally()` gives
the run's `{ votives, spells, prayers, devotion }`, which `summary().tally` adds
to the Chronicle's lifetime totals (version 3). The Votary unlocks on
`totals.votives` 6.

**The nine prayers** (numbers in `PRAYERS`: `--tune PRAYERS.mercy.cost=3`):

| Lv | Prayer | Devotion | Aim | What it does |
|---|---|---|---|---|
| 1 | Turn the Dark | 2 | self | every thing of the dark (`darkThing`) you can see (`canSee`) within 6 on a clear line drops its tell and is afraid 8 turns (a unique 2; a boss is dazzled 1; `noDazzle` shrugs); refused, at no cost, with none you can see in reach |
| 1 | Small Mercy | 2 | self | heal 4 + three quarters of your level, rounded down (`healBase` + level x `perLevel`, 0.75), cure poison; refused when whole and well |
| 2 | Bless the Blade | 3 | self | status `hallowed` 25 turns: each melee blow that lands adds 2 light damage, 4 to a thing of the dark (the `'hit'` event) |
| 3 | Rebuke | 3 | bolt, 7 | 2d6 + half your level light at the first thing hit; double, and afraid 4, for a thing of the dark that is not a boss (uniques are not frightened) |
| 4 | Hallowed Ring | 4 | self | `level.hallow`, radius 3, 40 turns, one a level: a thing of the dark outside cannot step in (`canStep`), ink cannot spread in, no wanderer turns up while you stand in it, you heal twice as fast (`hallowRegen`), holy ground |
| 5 | Still Flame | 2 | self | status `stillflame` 50 turns: the `'oilBurn'` filter makes Wick and Open burn nothing (it now gets the setting as a third argument) |
| 6 | Candle's Way | 2 | self | the flame leans `tiles` (40) steps to the stairs down (`leanCells`, over ground you know: never through umbral ground you have not found; drawn as the flame memory's trail, 60 turns); the stairs, the lamp, the wayside candles and any reliquary become seen |
| 8 | Vigil | 6 | self | status `vigil` 80 turns: a killing blow leaves you on 30% health and ends it (`vigilRescue`, checked after the ferryman's token) |
| 10 | Hallow the Lamp | 4 | self | a dead city lamp beside you catches at once (`lightLamp` and `firstLight`), no lamp oil; the `'lampLit'` devotion is not paid for it (`game.hallowing`) |

**The Warden remembers a votary** (`WARDEN_ADAPT.votary`): `m.memory.shrugPrayer`;
the first prayer said with the Warden in sight in each of its phases is spent,
takes its turn and does nothing (`game.prayerSwallowed`, fx `prayShrug`).

**The bot** (`Bot.prayDefend`, `prayAttack`, `prayCalm`, `lightVotive`) never
shutters to pray. Before the emergency potions: Vigil on the boss level or
under half health in a fight worth more than 250 danger; Small Mercy under half
health (or poisoned under 70%); Turn the Dark at a hunting thing of the dark
within 6, when hurt or there are two. After the flash: Bless the Blade before a
fight worth more than 150 danger comes within 2, Rebuke at the most dangerous
thing in reach if it is of the dark or worth more than 40. Turn the Dark, Bless
the Blade and Rebuke keep 2 devotion back for Mercy (`Bot.prayKeep`), and from
`VIGIL_KEEP_DEPTH` (14), once Vigil is known, Vigil's cost as well. With nothing
hunting it: Hallow the Lamp beside a dead lamp with 8 devotion, Candle's Way
once a level from depth 3 with 8 and the stairs unseen, a Hallowed Ring under
60% health with `RING_BOT_DEVOTION` (6), Still Flame under 300 oil with 4.
Every bot lights a seen wayside candle within `VOTIVE_STEPS` (12) steps when
nothing hunts it, health is over half and it has over 150 oil or a tinderstick,
and keeps vigil every trip home. `--no-chapel` takes candles and devotion out
of the world.

### Sister Ama's blessings

*Magic and the Chapel, item 3.* The Chapel of the Last Candle has a service
`bless` ("Ask for a blessing"). It opens a choice (kind `'blessing'`) of every
blessing you can afford now, cheapest first; each is paid when you choose it,
so walking away costs nothing. **One at a time**: you carry it until you next
stand in Emberwell (the `'enterTown'` event with a `from` depth), then it ends
("Ama's X settles back into the town.", fx `blessingEnd`). Not below, not with
`game.noChapel`. The data is `BLESSINGS` and `BLESS_TEXT` in
`src/data/faith.js` (on `--tune`: `--tune BLESSINGS.dark.gold=80`), the engine
`src/faith.js`, the wiring `src/packs/faith.js`.

```js
api.addBlessing({
  id: 'ember', name: 'Blessing of the Banked Ember', short: 'Banked Ember', gold: 50,
  stealth: 0.25, oilSave: 0.05,                  // any of the bonus fields below
  desc: 'Quieter feet and a slower wick, a little of each.',
  onBless(game, def) { game.msg('Ama smiles.', 'dim'); }, // optional, when it is laid on
});
// Read your own field anywhere: game.blessBonus('myField') is 0 without it.
```

| Field | Read by | What it does (base blessing) |
|---|---|---|
| `oilSave` | `stats().oilSave` | the lantern burns less (Steady Wick, 45 gold: 0.15). Spells use Wits alone (`spellCost`). |
| `regen` | `stats().regen` | added to the regeneration bonus as a perk's would be (Warm Hands, 40: +1, 60% faster) |
| `stealth` | `stats().stealth` | sleepers wake less (Quiet Feet, 40: +0.5) |
| `trapSense` | `spotTraps` | added to Wits' trap sense (Clear Sight, 30: +4, traps sensed 2 tiles further, even in the dark) |
| `darkBlow` | the `'playerDamage'` filter (`blessDark`) | a `darkThing`'s blows deal this much less, never below 1 (against the Dark, 60: 2) |
| `lampCatch` | `offerKindle` / `chooseLamp` | the next city lamp's choice offers `blessed` first: no oil, kindling starts at `KINDLE_HEAT - lampCatch` heat; then `blessing.used` (the Lit Path, 35: 4) |
| `devotionNow` | `bless` | devotion given at once, raw (not raised by `devout` or the `'devotionGain'` filter) (Candle, 30: 3) |
| `devotionEach` | the `'devotionGain'` filter | added to every devotion earned (Candle: 1) |

Methods: `game.blessing()` (`{ id, used? }` or null), `game.blessingDef()`,
`game.blessBonus(field)`, `game.blessingOffers()`, `game.blessingCost()` (the
service: 0 when one is affordable, else null), `game.blessingNote()`,
`game.offerBlessing()`, `game.chooseBlessing(i)`, `game.bless(id)` (pays and
lays it on; emits `'blessing'` (`def`), fx `blessing`), `game.endBlessing(info)`,
`game.blessLampReady()`, `game.blessLampOption()`, `game.useBlessLamp()`,
`game.blessDark(n, target, kind, source)`. `game.addDevotion(n, why, raw)`
gained the `raw` flag for gifts. **State:** `s.faith.blessing` and
`s.faith.blessings` (how many bought this run), saved with the run (no new
`SAVE_VERSION`: `s.faith` was already saved). The side panel shows "Blessed: X
(until home)" (`UI.sideBlocks` id `blessing`); the shop sheet shows the
service's `note` ("30-60 gold", or what you carry). A once-only hint `blessing`
shows in the Chapel with 30 gold and no blessing.

**The bot** buys the blessing `BLESS_BY_CALLING` names for its calling
(`tools/sim.mjs`: `steady` for the wanderer, alchemist, lamplighter and
wickwright; `dark` for the sellsword and veteran; `hush` for the night walker;
`path` for the sapper; `candle` for the votary) when it has the price +
`RESERVE` + `BLESS_SPARE` (60) gold. The Chapel now comes after the Salvage
Exchange and the Apothecary and before the smith and the general store on
every trip home. It takes the Lit Path first at a lamp, and goes to relight a
lamp with it even without a spare flask. `--no-bless` never buys one.

### Reliquaries and holy relics

*Magic and the Chapel, item 4.* **Reliquaries** are tiles 50 `T.RELIQUARY`
(sealed) and 51 `T.RELIQUARY_OPEN`: wall niches chosen by the wayside candles'
rules (`placeVotives` passes its candidate niches to `game.placeReliquary`),
`VOTIVE.apart` (8) from every candle, with chance `RELIQUARY.chance` (0.15) a
level on depths `RELIQUARY.depth` [4, 14]. Both the chance and the niche come
from their own seed stream (`${seed}:reliquary:${depth}`): the candles, the
level and `game.rng` are exactly as without them. `level.reliquary` is `[x, y]`
(plain JSON, saved with the level; the tile says whether it is open).

Walking into a sealed one (the `'bump'` filter, `game.reliquaryBump`):

- with `RELIQUARY.cost` (4) devotion, a choice of kind `'reliquary'` ("Pray it
  open (4 devotion)"; no turn). `game.chooseReliquary(0)` pays the devotion,
  opens it (fx `reliquary`, event `'reliquary'` (`x, y`), `s.faith.reliquaries`,
  lore `reliquaries`) and makes a holy relic not yet made this run
  (`game.faithRelic(x, y)`, from its own seed stream), which lands at your feet
  and is picked up at once (the usual "A relic!" and `'relic'` event). The cost
  is the same for every calling. Walking away keeps the devotion.
- with less: "The reliquary is sealed with wax and prayer. It wants 4
  devotion; you have N." (no turn).
- with every holy relic already made this run: it opens on "Only dust, and the
  shape of a prayer." and gives `RELIQUARY.dust` (2) devotion (a turn).

The ground before a reliquary (the 8 tiles round it), sealed or open, is **holy
ground** (`game.onHolyGround`), so a votary's prayers cost 1 less there.

**Holy relics** are relics with `holy: true`, `vault: 0`, `freq: 0`: only a
reliquary makes them (`game.faithRelicPool()` lists the unmade ones;
`rollRelic` never picks them). Two new item fields:

| Field | What it means |
|---|---|
| `faith: { cost, votary }` | a use costs `cost` devotion (`votary` for a calling of school `'candle'`); refused with no turn when short |
| `faithAt: { hold, votary }` | the worn relic's gift works only while you hold this much devotion |

`game.faithNeed(def, 'faith' | 'faithAt')` gives the number for you;
`game.holyHeld(id)` is the worn relic's def while its gift is awake (never with
`game.noChapel`). Every turn below (`relicWatch`, on the `'turn'` event) a worn
holy relic whose gift wakes or goes cold says so ("X warms against you" / "X
goes cold. It wants N devotion held.", fx `relicWake` / `relicCold`); the item
keeps `it.warm`. Its name carries "(cold: N devotion)" while you are short
(`game.holyLabel`, its `label`). A once-only hint `reliquary` shows when you see
one, and `holyRelic` when you carry a holy relic.

| Relic | Kind | Needs (votary) | What it does |
|---|---|---|---|
| the Censer of Saint Ivo (`r_censer`) | tool, kept | a use: 4 (3) | `game.swingCenser`: a turn, noise 3; every thing of the dark within 4 on a clear line, seen or not, takes 2d4 light and is afraid 6 (a boss only burns); anything else within 2 is dazzled; the log counts only those you can see (`canSee`); fx `censer`; counts `s.faith.relicUse`. Not in town. |
| the Lamplighters' Rosary (`r_rosary`) | charm | hold 10 (6) | the `'oilBurn'` filter x0.8 (`oilMult`), and the `'devotionGain'` filter +1 (`each`) |
| the Finger of the Tallow Saint (`r_finger`) | charm | hold 6 (4) | the `'hit'` event: a blow that lands on a thing of the dark adds 3 light (`biteLight`, fx `fingerBite`); the `'playerDamage'` filter: a thing of the dark's blows deal 2 less (`ward`), never below 1 |

A mod adds its own the same way: `api.addItem({ id, kind, relic: true, holy:
true, vault: 0, freq: 0, depth, found, desc, faithAt: { hold: 8, votary: 5 } })`,
then read `game.holyHeld(id)` in a filter or hook. Give its own numbers names
that no worn field uses (`light`, `burn`, `ac` and the rest): those are summed
over everything you wear, warm or cold, so a relic carrying one would give it
without the devotion.

**State:** `level.reliquary`, tiles 50-51, `it.warm`, `s.faith.reliquaries`
and `s.faith.relicUse`, all plain JSON (no new `SAVE_VERSION`: the branch's 11
covers them). No Chronicle keys.

**The bot** walks to a seen, sealed reliquary within `RELIQ_STEPS` (24) steps
when nothing hunts it, it is over half health and it holds the devotion (or
every holy relic is made), at most `RELIQ_STEPS x 3` steps a level and one try
a level; it always prays one open. It swings the censer when two things of the
dark are within 2, or one is within 4 and it is under half health. It wears
the Finger and then the Rosary after the ferryman's token (`CHARM_PRIORITY`),
whatever its devotion. `--tune RELIQUARY.chance=0.3` and `RELIQUARY.cost` work.

## Lenses

The sixth equipment slot (`EQUIP_SLOTS`: weapon, armour, two rings, charm, lens): a lens fits over your lantern glass, one at a time,
and changes what your light does. The data is `src/data/lenses.js`, the
wiring `src/packs/lenses.js` (it only adds the items). Pellam Rook's
Glimmerglass Apothecary always has each lens on its shelf (`shop: 'alchemist'`,
and the Apothecary's `sells` takes kind `lens`, so it buys them back); they are
never found below (`freq: 0`).

| Lens | Price | Fields | What it does |
|---|---|---|---|
| verdant lens | 200 | `notice: -2` | Noticed from 2 tiles nearer while your own lantern lights you (Wick 6, Open 11, Blaze 20). |
| amber lens | 240 | `flashOil: -20`, `flashCooldown: -6` | A Flash costs 40 oil and the wick is ready after 14 turns. |
| pale lens | 180 | `lanceRange: 4`, `lanceTurns: 50` | A Lance reaches 12 tiles and its line stays lit 100 turns. |
| lighthouse lens | 220 | `light: 2`, `notice: 2` | 2 tiles more light, and noticed from 2 tiles further while lit. |
| bullseye lens | 200 | `lanceOil: -15`, `lanceMark: 8` | A Lance costs 15 oil and its mark lasts 20 turns. |
| fish-eye lens | 220 | `flashRadius: 2`, `flashOil: 15` | A Flash reaches 2 tiles further and costs 75 oil. |
| smoked lens | 180 | `flashDaze: 2`, `light: -1` | What a Flash dazzles reels 2 turns longer (not bosses or uniques); 1 tile less light. |
| burning-glass | 260 | `lanceBurn: true` | A Lance sets alight what it touches, and oil or grease on its line catches. |
| cinder lens | 240 | `flashScorch: '1d4'`, `flashCooldown: 6` | A Flash deals 1-4 fire to everything it catches; the wick needs 26 turns. |

The last six are the variety sweep's (item 5); their hooks are in `src/charms.js`
(see [Rings, charms and lenses with a stranger gift](#rings-charms-and-lenses-with-a-stranger-gift)).

**Worn fields.** `stats()` sums these over every worn item (so a charm or armour
in a mod may carry them too):

| Field | Meaning |
|---|---|
| `notice` | Added to how far off things notice you while your own lantern lights you; never below the unlit 4 (`UNLIT_NOTICE`). Shuttered, dry or set down, it does nothing, and a set-down lantern's lure is not changed. `stats().noticeAdj` is the sum, `stats().noticeLens` what it did this turn. |
| `flashOil` | Added to a Flash's oil cost, at least `LENS_FLOOR.flashOil` (10). `game.flashCost()`. |
| `flashCooldown` | Added to the turns the wick needs after a Flash, at least `LENS_FLOOR.flashCooldown` (5). `game.flashCooldown()`. |
| `lanceRange` | Added to a Lance's reach. `game.lanceRange()`. |
| `lanceTurns` | Added to how long a Lance's line stays lit. `game.lanceTurns()`. |
| `flashRadius` | Added to how far a Flash reaches. `game.flashRadius()`. |
| `flashDaze` | Turns added to a Flash's dazzle on what it dazzled, after the Flash (not bosses or uniques; the 'flash' event, `game.lensFlash`). |
| `flashScorch` | Dice of fire a Flash deals to everything it caught (the 'flash' event, `game.lensFlash`). Each worn one rolls. |
| `lanceOil` | Added to a Lance's oil cost, at least `LENS_FLOOR.lanceOil` (10). `game.lanceCost()`. |
| `lanceMark` | Added to how long a Lance's mark lasts. `game.lanceMarkTurns(base)`. |
| `lanceBurn` | `true`: a Lance sets alight every monster it marks and oil or grease on its line (the 'lance' event, `game.lensLance`). |

**A lens of your own:**

```js
export default {
  name: 'soot-glass',
  setup(api) {
    api.addItem({ id: 'lens_soot', kind: 'lens', name: 'soot glass', glyph: 'ø', colour: '#777', value: 150,
      notice: -4, light: -1, depth: [1, 15], freq: 0, shop: 'alchemist',
      desc: 'Soot-dark glass: your light is dimmer, and so are you.' });
  },
};
```

**The slots.** `EQUIP_SLOTS` (`src/data/lenses.js`) is the one list of slots,
`['weapon', 'armour', 'ring1', 'ring2', 'charm', 'lens']`; `newRun`, `stats()`,
`gearLight()`, the side panel and the character sheet walk it. `SLOT_KINDS`
says which slots each wearable item kind goes in (`ring: ['ring1', 'ring2']`,
every other kind the slot of its own name), `slotsFor(kind)` reads it, and
`SLOT_NAMES` is what the panel calls a slot ("ring" for both). A kind with no
slots cannot be worn. A game whose `equip` lacks a slot gets it, empty, in the
Game constructor; this is a guard for hand-made or modded state, not a
migration: `SAVE_VERSION` 10 (two ring slots) refuses every older save.
`HEIR_SLOTS` (`src/flame.js`) leaves `lens` out on purpose: a lens has no plus
for the handing down to wear, and every lens is on the shelf anyway.

**Rings and charms.** `game.toggleEquip(id, slot)` wears or takes off an item.
For a ring, `slot` (`'ring1'` or `'ring2'`) picks the hand; without it the ring
goes on a free hand, or in place of the ring in `ring1` (the pack menu asks
which ring comes off first). `game.equipped(slot)` is the item in one slot,
`game.wornOf(kind)` the items worn in a kind's slots (`wornOf('ring')`: both
rings), `game.wornItems()` every worn item, and `game.wornDefs()` the
definitions whose bonuses count. Bonuses add up over everything worn, but
each item kind counts once: a second ring of might on the other hand adds
nothing (a ring of might and a ring of warding both count). To add a ring or a charm, give
it `kind: 'ring'` or `kind: 'charm'` and the worn fields above:

```js
api.addItem({ id: 'ring_tallow', kind: 'ring', name: 'tallow ring', glyph: '=', colour: '#f2e2b0', value: 160,
  oilSave: 0.1, depth: [2, 15], freq: 2, desc: 'A band of hardened tallow. Your lantern burns a tenth less oil.' });
api.addItem({ id: 'charm_wickknot', kind: 'charm', name: 'wick-knot', glyph: '"', colour: '#ffcf7a', value: 200,
  light: 1, oilSave: -0.1, depth: [3, 15], freq: 2, desc: 'A knot of lamp-wick: 1 tile more light, and a tenth more oil burnt.' });
```

To check for your own charm in a hook, `game.equipped('charm')?.type`; for a
ring, `game.wornOf('ring').some((it) => it.type === 'ring_tallow')`. The Banked
Forge sells and buys rings and charms (not relics), like weapons and armour.

**What you see and hear.** Fitting or removing a lens takes a turn, says so in the
log and pushes a `'lens'` fx (`{ t: 'lens', x, y, on }`, sound `lens`, lower when
it comes off). The pack shows what it does (`lensFacts(def)`); Lightview's
ring is the softened range, its first line names the lens, and its panel has a
row for a worn lens. A once-only hint `lens` shows in the Apothecary or while you
carry a lens not fitted.

**The bot** (`tools/sim.mjs`) buys and fits the verdant lens (`BOT_LENS`)
once, on a trip home where it would still have `RESERVE` + `LENS_BOT_SPARE`
(80 + 100) gold left for the smith and the general store (`Bot.wantLens`); it
goes to the Apothecary right after selling, and only on such a trip, so a trip
that buys nothing walks the same way as before lenses. `--no-lens` stops the
purchase for an A/B.

Since the variety sweep's tidy (item 2) the bot buys the lens that suits its
calling instead (`LENS_BY_CALLING`: Wanderer and Alchemist the verdant lens,
Night walker the smoked lens, Lamplighter the bullseye, Sellsword the cinder
lens, Veteran the fish-eye, Sapper the burning-glass), or the lighthouse lens
(`BOW_LENS`) while it keeps an arrow launcher reaching 9 or more
(`BOW_LENS_RANGE`). `Bot.wantedLens()` says which; buying a new one sells the
old back first (a turn closes the shop, and fitting takes a turn). It uses what
the lens changes: through a fish-eye lens its shy-pack Flash counts the extra
reach; through a cinder or smoked lens it also flashes at `LENS_PACK` (2) or
more things of any kind within `LENS_NEAR` (2) tiles (`Bot.flashPack`); through a
bullseye lens or the burning-glass it Lances the most dangerous thing 2 or more
tiles off that is not marked (or burning) yet, with more than `LANCE_BOT_OIL`
(300) oil (`Bot.lanceAt`). It never buys the amber or pale lens. `--old-lens`
plays the old way (only the verdant lens, no Lance, Flash only at shy or shadow
packs); `--bot-lens <id>` makes every bot want lens `<id>` (not an A/B flag).
A mod lens is never bought by the bot unless you name it with `--bot-lens` or
add it to `LENS_BY_CALLING`.

## Trade-offs and curses

Any weapon, armour, ring or charm can carry downsides as well as upsides, and
found gear can be untried and cursed. The data is in `src/data/affixes.js`, the
engine in `src/curses.js`.

**Worn fields, good and bad.** Every field `stats()` sums over what you wear may
be negative (or, for `regen`, below 1): `dmgBonus`, `accMod` (accuracy from any
worn item; a weapon's own `acc` is its base), `ac`, `dodge`, `light`, `stealth`
(below 0 wakes sleepers more often; the sum never goes below -0.5), `oilSave`
(below 0 burns more oil), `regen` (a multiplier: 0.7 heals 30% slower) and
`notice` (tiles further off things notice you while your lantern lights you).
An item definition's *downsides* are listed for the player automatically in the
pack, the shop and the floor tooltip ("Downside: light 1 shorter."); its upsides
belong in its `desc`. For a downside a hook does itself, give the item
`drawback: 'words'` and it is listed the same way:

```js
// Give a mod's item its own id: api.addItem merges into an item that already
// has the id (ring_ember is the game's ember ring), it does not add a second one.
// The drawback is listed as 'Downside: no bonus while you swim.'; the mod's own
// hook that does it (on 'turn' or 'hit') is not shown here.
api.addItem({ id: 'ring_coalband', kind: 'ring', name: 'coal band', glyph: '=', colour: '#ff8a3d', value: 260,
  dmgBonus: 3, oilSave: -0.2, drawback: 'no bonus while you swim', depth: [5, 15], freq: 2,
  desc: 'A band of banked coal. +3 damage on every hit; your lantern feeds it, a fifth more oil.' });
```

**Affixes.** One word in front of a single item's name ("keen short sword",
"sooty chain mail"), kept on the item as `it.affix` (an id). Its fields count
like a definition's, and two items with the same affix both count (unlike a
second ring of a kind). Fields: `id`, `name` (the word), `kinds` (item kinds it
may roll on), `tone` (`'good'`, `'trade'` or `'bad'`: only upsides, both, only
downsides), `freq` (weight within its tone), `value` (multiplies the item's
price), plus any worn fields. Add one with `api.addAffix(def)`; `game.affixDef(it)`
reads an item's, `game.pickAffix(kind, tone)` rolls one, `game.wornMods()` is
`wornDefs()` plus the worn items' affixes (what `stats()` and `gearLight()` sum).

```js
api.addAffix({ id: 'lampblack', name: 'lampblack', kinds: ['armour'], tone: 'trade', freq: 2, value: 1.1,
  stealth: 0.5, light: -1 }); // quieter, darker
```

**Untried and cursed gear.** A weapon, armour, ring or charm found below (from
`rollItemExtras`, never a shop's goods, a relic or a starting kit) comes untried:
`it.veiled = true` hides its plus, affix and any curse in its name ("untried
chain mail"), its facts and its price, until it is worn (`game.unveil(it)`,
called by `toggleEquip`), named by a scroll of naming or Pellam's service
(`game.veiledGear()`). `CURSE.cursed` (5%; it was 8% until the tidy after the variety sweep) of found pieces are cursed:
`it.cursed = true`, a minus on a weapon or armour (`CURSE.curseEnch`) and
usually a bad affix. Once worn, a cursed item will not come off: `toggleEquip`,
`drop`, `throwItem`, `sell` (`shopBuys` is false) and `stashPut` refuse with a
log line and a `'curse'` fx, and `game.isStuck(it)` says so. A new ring goes on
the hand that is not cursed. `game.liftCurses(items?)` lifts curses (the scroll
of absolution `s_absolve`, Sister Ama's `unbind` service at `CURSE.serviceCost`
a piece, only for curses you know of: `game.knownCursed()`). The Great Kiln and
the heirloom's handing down break a curse; the kiln also burns off a bad affix.
The rolls use their own seeded stream, so adding affixes does not move a level's
dice. Sounds: `curse` (taking hold, or refusing to come off) and `uncurse`.
A known cursed piece's name ends in "(cursed)" (`game.itemName(it)`); a log
line that already says the piece is cursed names it with
`game.curseName(it)` (that is `itemName(it, true, known, false)`: the fourth
argument `tag` false leaves the tag off), so it never reads "Your oath ring
(cursed) is cursed". Hints `untried` and `cursed`; Lore of Ruin `cursed` (Clinging) and `unbound`
(Absolution), registered by `src/packs/curses.js`. The bot judges untried gear
by its kind, leaves a cursed slot alone, reads a known scroll of absolution and
pays Sister Ama in town.

## Umbral architecture

Some things in the undercity are only there in the dark. Tiles 21-24 in
`src/tiles.js`:

| Tile | `T.` | What it is |
|---|---|---|
| 21 | `CHASM` | A drop to the next depth. Walk into it twice (like a spotted trap) and you go. |
| 22 | `UMBRAL_BRIDGE` | A bridge over a chasm. Under the hood, a chasm. |
| 23 | `UMBRAL_DOOR` | An arch through solid rock. Under the hood, a wall. |
| 24 | `UMBRAL_STAIR` | Shadow steps down. Under the hood, a wall. `>` on it lands you next to the next depth's down stairs. |

**The rule.** An umbral tile holds only while no light touches it. The check is
`game.umbralLitAt(x, y, who)`:

- for a monster (or `who = null`) it reads `game.lightMap()`: `lv.lit` moss and
  glowcaps, a set-down lantern, gutterlights and every other light source, minus
  whatever a gloamglass shard is drinking;
- for you, while the lantern in your hand burns, every umbral tile counts as
  lit, wherever it is (your light reaches the ground you would step on first),
  unless the tile is inside a shard's dark. Auto-explore plans in canal water
  as if the lantern the water shuttered burned (`game.planAshore`), since it
  relights as you climb out;
- if you are `gloamed`, your own lantern stops counting, but every other light
  still does (a light map built without the `'lantern'` source).

Lasting light (`game.lightArea`, `game.lightPath`, through `game.layLight(i)`)
never holds on umbral ground: a night cache's arch lit for good would seal you
in. On ground you have found it is not laid at all. On ground you have not
found it is laid in `lv.lit`, so the cell looks lit like the chasm or rock
round it, and listed in `level.lookLit` (tile indices, saved with the level),
which `umbralLitAt` and `umbralRefresh` ignore (`game.umbralLight(map, i)`).
Finding the tile (`game.knowHollow`) takes that light off it.

Monsters with `umbral: true` (gloom shades, hushwraiths) walk umbral ground in
any light, and no monster ever steps into a chasm. `game.avoidUmbral = true`
(the sim bot sets it) treats all of it as wall.

The rule is enforced through a `'walkable'` filter in `src/packs/umbral.js`, so
`walkableAt`, `passable` and every path use it. That filter runs for every tile
of every path search, so it says which tiles it is about:

```js
const walkable = (g, ok, x, y, who) => /* ... */ ok;
walkable.tiles = [21, 22, 23, 24];   // only these tiles ask this filter
api.filter('walkable', walkable);
```

When every `'walkable'` filter carries a `tiles` list, other tiles skip the
filters, and a level with none of those tiles keeps the fast tile-only path. One
filter without a list switches that off for everyone, so give yours one.

**When the light arrives.** `game.umbralRefresh()` looks again at the start of
every turn (`'turn'`), whenever the dial turns or the lantern is set down or
picked up (`'dial'`, `'lanternSet'`, `'lanternTaken'`), and after each of your
steps (`'moved'`; then only for monsters and items, so a monster your light
has just reached falls before it can step off). Newly lit umbral tiles play the
`{ t: 'unweave' }` fx and bump `lv.version`. If you stand on a lit bridge you
fall; on a lit arch or stair you are spat back to where you came from (1d4).
Monsters and items on a lit bridge fall too, into `s.pendingFalls[depth + 1]`,
and turn up when anyone next arrives there. Walk into lit umbral ground and
nothing happens but a line saying why (`game.umbralBump(x, y)`).

**Falls** (`game.fallTo(who, why)`) cost 2d4 and never kill (you keep at least
1 HP). Nothing falls past depth 14, and carrying the Dawnstone stops you
falling at all: the bridge just will not let go, and a chasm will not let you
step in (`game.fallRefusal()` gives the reason, and the step costs nothing).
A chasm can carry its own confirm line in its TILE entry (`warn`). Stepping into
a chasm costs no time (the `'stepCost'` filter returns 0), so you are gone
before anything else moves.

**Gloamglass.** Found only in umbral caches. The `gloam_vial` gives the
`gloamed` status for 20 turns: your own lantern no longer counts against umbral
tiles. A `gloam_shard`, thrown or used, adds a dark zone `{ x, y, r: 3, until }` to
`lv.darkZones`. Dark zones are not light sources: `lightSources()` never lists
them, so code looking for lamps won't mistake one for a lamp. Instead
`lightMap()` asks `game.darkSources()` once the real lights are cast, and lets
each zone drink every light inside it for 10 turns. `unlitAt()` is true inside a
zone and on a gloamed player's own tile, and monsters notice you inside a zone
from no further than 4 (`'notice'`).

**Writing an umbral room.** It is an ordinary room def (see Special rooms) with
`umbral: true` and `weight: 0`, so the usual picker leaves it alone, plus a
`dig` function. `placeUmbral()` (one call in `src/mapgen.js`) runs on 45% of
levels from depth 3 to 13, picks one or two defs by `umbralWeight`, and rolls
each def with its own `chance` separately. Each dug room is checked: if any tile
you could reach before now needs umbral ground to reach, it is undone, so umbral
tiles never sit on the way to the stairs. Give it `loot: 0` (its loot is a
reward for the risk, not taken from the level) and call `game.umbralEvict(room)`
first thing in `populate`, so no monster starts the level inside it.

```js
api.addRoom({
  id: 'shadow_shelf', name: 'shadow shelf', umbral: true, weight: 0, umbralWeight: 1, depth: [5, 12],
  found: 'A shelf of rock across a drop. You can only just see where it ought to be.',
  // k: { T, rng, room(len, wide, anyOffset), passage(len), set, lit, unlit, rect, solid, wallSpots }
  dig(lv, rng, depth, k) {
    // A pocket 5 deep and 3 across behind a wall next to open floor; null if none fits.
    // room.at(u, v) maps room coordinates (u away from the door, v across) to the map.
    const room = k.room(5, 3);
    if (!room) return null;
    for (let u = 0; u < 5; u++) for (let v = 0; v < 3; v++) {
      const [x, y] = room.at(u, v);
      k.set(x, y, u === 4 ? k.T.FLOOR : v === 1 ? k.T.UMBRAL_BRIDGE : k.T.CHASM);
    }
    k.set(room.door.x, room.door.y, k.T.OPEN);
    const [lx, ly] = room.at(4, 1);
    room.ledge = { x: lx, y: ly };
    k.unlit(room);                         // umbral rooms are dark, or nothing holds
    delete room.at;                        // the room is saved with the level: plain data only
    return room;
  },
  loot: 0,
  populate(game, room) {
    game.umbralEvict(room);                // nobody waits on the shelf
    game.placeIn({ x: room.ledge.x, y: room.ledge.y, w: 1, h: 1 }, 'gold', { qty: 40 });
  },
});
```

Monsters: add `umbral: true` to a monster def and it walks umbral ground in any
light. Useful methods: `game.umbralLitAt(x, y, who)`, `game.umbralRefresh()`,
`game.fallTo(who, why)`, `game.takeUmbralStair()`, `game.gloamShard(x, y)`,
`game.tileLook(x, y)` (the umbral tile's real name and text, if you know it).

## The knock

`q` raps on the lantern's tin (`game.knock()`, one turn). The echo spreads
through walkable and see-through tiles for 10 steps, at half what is left
through a closed door. Every wall, door and stair it reaches goes into
`lv.seen`; umbral tiles go into `lv.hollow` and are remembered as violet
outlines ("Something in the echo rings hollow."). Monsters it touches show for
one turn as grey `?` shapes sized by hit points (`echoSize(hp)`: small, medium,
large, huge), not as themselves, and sleepers wake half the time. It makes noise
10. A player with the `quietKnock` trait (Gloamlings, Night walkers) knocks at
radius 7 and noise 5.

The ripple fx is `{ t: 'ripple', x, y, cells, r, quiet }`; the event is
`'knock'` (`(game, x, y, r)`), and the first knock ever teaches the Lore entry
`knock` (the id `echo` is kept for the echoes of the dead). Thrown things and
shots stop at an umbral arch or stair you haven't found, or that light touches
(`game.umbralBlocksShot(x, y)`): to them it is rock, as it is to your feet.
The knock needs a lantern in
your hand: with it set down or lost, or in Emberwell, it does nothing and costs
no turn. The numbers live at the top of
`src/data/umbral.js`.

## Echoes and the Codex

Echoes of the last night (roadmap group 9) are pale shimmers left on some levels
from depth 1 to 14. Only your own lantern shows one, and only when its light
reaches `ECHO.sight` (4) tiles: Open or Blaze, or Wick with a lens that adds
enough (or a trait `echoSight` that asks for less: the Archivist's 3). Step into it and a short scene plays: a figure walks a few tiles and
the scene ends in a **cache** (one or two items from `ECHO.cache` where it
stopped), a **warning** (the traps within `ECHO.warnRadius` of the end are
shown; with none, it looks towards the strongest monster on the level) or a
**page** of the Codex. When your Line of the Flame has fallen delvers, the scene
names one of them; in today's descent and a walked road it is "a delver". That
name is drawn last, so the scene and what it leaves are the same either way. The
engine is `src/echoes.js` (not `src/echo.js`, which is the knock), the numbers
and words `src/data/echoes.js`, the wiring `src/packs/echoes.js` and the screens
`src/ui-codex.js`.

Placing happens once, on a first arrival (`levelStart`), on the echoes' own seed
stream (`seed:echo:depth`), so the level and the game's random numbers are the
same with or without it. The level keeps
`lv.lastNight = { x, y, path, scene, end, who, district, shown, played, seed }`
(save version 12). `game.lastNightShown()` says whether it is in your light now,
`game.playLastNight()` plays it, and the engine emits `'lastNight'` (the echo
and how it ended) for a mod to listen to.

The Codex is the city's history by district, `CODEX` in the data file: three
pages each for the six districts, `{ id, district, title, text }`. A page ending
gives the next page of that district you have not found, as a Chronicle event
`{ t: 'codex', id }`; at the night's end the reducer files it in
`chron.codex = { pageId: night }` and the Night card says so. `codex` has been a
reserved Chronicle key since version 1, so this needed no version step. A page's
`id` is what the Chronicle keeps: never change one that has shipped. Read the
Codex at the **Drowned Archive** (town plot 7, a shop with `codex: true` and `yields: true`, so it gives its plot to a mod's shop when the town is full) or in
the Chronicle's sixth tab.

A district whose whole chapter the Chronicle holds has its stairs down marked
on your map when you arrive on its first depth (`game.chapterStairs()`),
except in today's descent and a walked road, which everyone plays alike. That is
the only thing the Codex changes in a descent.

To add scenes to a district, push strings onto `ECHO_SCENES[districtId]`
(`{Who}` and `{who}` are filled in). A mod that adds a district can give it
scenes and pages the same way: pages need a unique `id` and the district's `id`.
The bot ignores echoes: it never goes looking for one, and plays one only if it
happens to walk onto it with its light up. Hints: `echo`, `codex`, `keeper`. Lore: `echo`.
With every page found, lifting the Dawnstone also offers SET IT BACK: see The Keeper ending.

## District secrets

What you know of the city opens its hiding places (roadmap group 9, item 3).
Every live Lore of Ruin entry has a **home district** (`SECRET_HOMES` in
`src/data/secrets.js`): eight in each of the Cellarways, the Chandlers' Ward,
Bellwater and the Wickworks, seven in the Glass Nave and Rootward. The Warden's
Hall has none. Seven live entries are homed nowhere on purpose (`SECRET_UNHOMED`):
`warden-starved` (the Hall), `dawn-road` and `refuge` (the Dawn Road, after a
win), `wickwrights` and `votaries` (one calling each), and `parley` (the
Remnants) and `kept-lamp` (kept lamps), both live after the map was frozen. An entry is homed only
where it can really be learnt (`tools/test-secrets.mjs` checks the depths), and
the hard ones are spread evenly, two or three to a district. The map is frozen data:
an id it does not list (an entry still to come, a mod's entry) belongs nowhere
and never counts, so a district you have opened never closes again. Discovery
still records no place: an entry homed in Rootward counts the same if you learn
it on depth 1.

A district is **open** when the Chronicle knows all but `SECRET.missing` (1) of
its entries. Only `chron.lore` counts, the knowledge you began the descent with:
an entry found tonight counts from the next descent, and the Night card says
when a night's finds open a district (a night's-end hook, `registerNightEnd`, in
`src/secrets.js`; the Chronicle's shape is unchanged).

Once a descent, each open district gets a **vault**: a side room with one plain
door (`T.DOOR`), dressed in its district's tiles (water and casks in the
Cellarways; grease and a lit brazier in the Chandlers' Ward; shallow water and a
canal pool in Bellwater; a line of bellows vents on its own beat and a drawn
kiln in the Wickworks, or a brazier where a level has no vent lines; glass
pillars and a chandelier over a sleeping guard in the Nave; root-matted floor,
root walls and hanging roots in Rootward), guarded by 2-4 of the district's own
monsters (`SECRET_VAULTS[id].guards`, the first always asleep) and stocked like
the level itself: up to `SECRET.gather` (2) loose finds lying out of sight
elsewhere on the level are moved in, then one new find is rolled 2 depths
deeper, with a pile of gold, maybe oil and, from Bellwater down, a 10% chance of
a vault relic. No barrels, ever. So a vault mostly puts the level's best finds
behind guards rather than adding many more (the first tuning, all new loot, cost
about +5 points against the long-game budget; this one measured +0.5). The depth is
picked by seed, `secretDepth(seed, district)`; on the first arrival at that
depth or a deeper one of the district, `game.placeSecretVault()` tries
`SECRET.ways` in turn: dig it into rock behind a wall (`'dig'`), take over a
room of the level with one door and nothing in it (`'room'`), or raise walls
round it on open ground with open ground all round them (`'raise'`, for caves).
Every try is checked: everything reachable before stays reachable, the stairs
are no further, the vault is reached only through its door, and nothing in sight
of the way in changes (a fixed reach, `SECRET.sight`, from `lv.start`, and lit
ground in its line of sight: not your lantern's or where you landed, so the vault
and the finds it gathers are the same however you come in); a try that fails is
undone. When nothing fits, the district's
next depth tries; past its last, `s.secrets[id]` says `'none'`.

**Not in today's descent, a walked road or a descent with memories off.** The
placer checks `s.flame.off`, which covers all three, so the same seed still
makes the same levels whatever Chronicle a memories-off run began with
(`tools/test-walkroad.mjs`). This is the one place where the levels of an
ordinary descent depend on your Chronicle.

State (save version 13): `lv.secretPlaced`; the vault as
`{ id: 'secret_vault', district, way, x, y, w, h, door, neck, guards, found }` in
`lv.specials` (so traps, echoes, stairs and recall keep out of it); per run,
`s.secrets = { districtId: depth | 'none' }`. Placing runs on the vault's own
seed stream (`seed:secret:depth`, `game.onLevelStream(depth, 'secret', ...)`),
never the level's or the arrival's, so the rest of the level and the game's
random numbers are the same with or without it. One thing below it changes: a
relic in the vault is made (no relic twice a run), so a deeper treasure vault
that would have rolled that relic rolls another on the same draw. The pack
(`src/packs/secrets.js`) comes after every earlier pack's `levelStart` (only the
Remnants' hold is placed after it, and keeps clear of the vault), registers
the room with `weight: 0` (never rolled by `addSpecials`) and a `found(room)`
that gives the district's line on first sight. The engine emits
`'secretVault'(room)` when one is dug.

The homes are fixed on purpose, so a mod cannot add to them (a mod's district
has no vault, and its entries count nowhere). A mod can switch vaults off with
`registry.noSecrets = true` or `game.noSecrets = true`, or listen for
`'secretVault'`. The Lore of Ruin tab lists each district's entries (`???` until
found), how many you know and whether its vault is open
(`ui.secretsHtml()`, `src/ui-lore.js`).

The bot has no rule for vaults: the door is a plain door, so its explore step
walks in when it explores that part of the level, and its fight logic meets the
guards. That is not a guarantee: it may take the stairs first (in a sample of
42 veteran runs it stood in about 6 vaults of 7, fewest in the Nave and
Rootward). Measure them alone with
`node tools/sim.mjs N --chronicle veteran --no-secrets` (the veteran knows every
entry, so every district is open; `--no-secrets` is a behaviour flag, so the
same seeds are played with and without). Hint: `secret-vault`. No new Lore entry.

## The Remnants

Three peoples never left the city (roadmap group 9, item 4): the
**Tallow-Widows** in the Chandlers' Ward, the **Punt-folk** in Bellwater and the
**Dimmed Choir** in the Glass Nave. The engine is `src/remnants.js`, the pack
`src/packs/remnants.js` (before the secrets pack), the data
`src/data/remnants.js`.

**The hold.** Each people keeps one hold a descent: a dead-end room with one
plain door, on a depth of its district picked by seed,
`remnantDepth(seed, district)` (`seed:remnant:district`). On the first arrival
at that depth or a deeper one of the district, `game.placeRemnants()` tries
`REMNANT.ways` in turn with the same finders as district secrets (`roomSpot`,
`digSpot`, `raiseSpot`, exported from `src/secrets.js`): take over a room of the
level with one door and nothing in it (`'room'`, first because it changes the
fewest tiles), dig it into rock (`'dig'`), or raise walls on open ground
(`'raise'`). Each try is checked as a vault is (everything reachable stays
reachable, the stairs no further, the hold reached only through its door) and
keeps `REMNANT.fromUmbral` tiles from umbral ground or a chasm. Open ground it
uses is out of sight of the level's start by a fixed reach, `REMNANT.sight` (8,
plus lit ground in line of sight), not by the arriving lantern. Nothing the
Chronicle adds moves it: the pack comes before the secrets pack, so a district
vault is dug after the hold and keeps clear of it, and gutterlights are not
avoided (one the hold, the city lamp or a night well lands on is set down again
afterwards, by its own seed: `game.settleGutters()` in `src/flame.js`). A new player and
a veteran on the same seed meet the same hold in the same spot. The depth is
fixed by the seed alone. The spot is fixed by the seed and the streets, with
one exception from play: the hold keeps clear of whatever lies on the level
when you first arrive, so things that fell there from above (and the lamps,
which today share the arrival's stream with them, `src/umbral.js`) can move it.
When nothing fits, the next depth of the district tries; past its last,
`s.remnants[people]` says `'none'`. Placing runs
on its own stream (`game.onLevelStream(depth, 'remnant', ...)`), so the run's
random numbers and every level above are the same with or without it. It is
not tied to the Chronicle: holds appear in today's descent, walked roads and
memories-off runs too. Switch them off with `game.noRemnants = true` or
`registry.noRemnants = true` (the sim's `--no-remnants`).

**The people** are monsters (`REMNANT_MONSTERS`: `tallow_widow`, `punter`,
`chorister`, all `freq: 0`, `depth: [99, 99]`, `remnant: true`, `noLoot`) with
`m.peaceful = true` and `m.remnant = 'tallow' | 'punt' | 'choir'`. While
peaceful they take no damage and no statuses (`damage` and `addStatus` return
early), never hunt, are not threats (`dangers`, auto-explore and resting carry
on beside them), are spared by splashes and by aimed throws, zaps, shots and
the hook (`spareFolk`), and shift about their hold on a stream of their own
(`seed:remnant-idle:id:turn`), never stepping within a step of the doorway. One
beside you stays put (to talk), and no idle step ends beside you (round ten), so
they never crowd round you. If you are hemmed in anyway (`game.hemmedIn()`: every
cell round you a wall or occupied), one beside you steps back at once, onto any
free hold cell but the doorway cell itself, logs `REMNANT_TEXT.makeRoom(name)`
(dim) and pushes its `'move'` effect with `room: true` (the `remnant-room` hint
keys on it). One moved out (a wand of exchange from the dark) walks home. They have no Monster
page and no Codex weight.

**`game.harmless(m)`** is true for townsfolk and for the Remnants at peace. A mod
that picks targets (an area spell, a rally, a scare) should skip
`g.harmless(m)` rather than only `g.mdef(m).townsfolk`. For "every creature in
sight", use `g.monstersInSight()` (`g.inSight(m)`), not `g.visibleMonsters()`:
the latter also lists what a potion of clarity only senses through walls.

**Talking.** Walk into one with your lantern at Wick or darker
(`REMNANT.talkDial`; shut, set down or dry all count): no turn passes and
`s.pendingChoice` becomes `{ kind: 'parley', people, member, title, text, leave,
options }`; the first time, `discover('parley')`. Brighter, they refuse (no
turn) and `s.parleyWarn` is set to the member's id; a second bump into the same
one, with no turn spent and no parley between (either clears the warning),
attacks: every one of that people on the level
turns hostile for good, the hold is marked `angry`, `s.stats.remnantsAngered`
counts it and `'remnantsAngered'(people, n)` is emitted. A confused stumble into
one only jostles them.

**Trading.** `choose(i)` on a parley runs `chooseParley(i)`: the offer must be in
stock (`hold.sold[offerId]` against `stock`) and you must carry its `price` in
lantern oil (never gold; flasks are not taken). Each trade is a free action,
except a safe rest, which takes one turn; so the rest, the stew and the ride
are refused with danger in sight (no turn-free heal or escape mid-fight). An
offer you have no need of (full health, a map with nothing new for the gossip)
is refused with no oil taken. The parley stays open with the stock as it now
is, unless you were ferried off, and `c.note` holds what the last choice said
(a refusal, or what you got), which the modal shows under the greeting. `'remnantTrade'(people, offerId)` is
emitted. An offer is `{ id, name, desc, price, stock, do, item?, n?, ok? }`, and
`do` is one of `'item'` (gives `item`, identified), `'rest'` (one turn: full
health, poison and burning cured; refused with danger in sight), `'heal'` (half
your health, poison cured), `'rumour'` (the stairs down, the landmark and the
district vault on your map), `'ferry'` (set down within two of the stairs down;
the stairs up on the Dawn Road), `'chart'` (every canal, bridge and quay on
your map), `'devotion'` (`n` devotion through `addDevotion`) or `'warden'` (the
Warden's health tonight and what it remembers). `ok(game)` hides an offer (the
candle-tithe needs the Chapel). Prices and stock live in `REMNANT_PEOPLES` and
are on `--tune` (`--tune REMNANT_PEOPLES.punt.offers.1.price=300`). The
Tallow-Widows' **tallow bomb** (`tallowbomb`, never found or shelved) lays a 3x3
of grease, bursts for 2d4 fire and sets it all burning (`game.tallowBomb`). Its
`aoe: 1` makes the throw's aim show the 3x3 (any thrown item can set it).

State (save version 14): `lv.remnantPlaced`; the hold as
`{ id: 'remnant_hold', people, way, x, y, w, h, door, neck, inner, found, angry,
sold, talks }` in `lv.specials`; `m.peaceful` and `m.remnant`; per run
`s.remnants = { people: depth | 'none' }` and `s.parleyWarn`. The Chronicle is
unchanged (no new key): the only lifetime trace is the `parley` Lore entry,
which the pack turns live.

The bot never trades: it declines a parley, treats a member at peace as a wall
in its own paths, never names one as a blocker, and after a warning bump waits
a turn so it cannot bump twice (`tools/sim.mjs`; `notes.parley` and
`notes.remnantBlock` count both). The one exception is a way out (`Bot.boxedIn`):
boxed in by them with no way to either stairs, it reads a known scroll of recall
(else teleport; `notes.boxedIn`); with neither, sealed in (its own paths, with
the people as walls, reach neither stairs nor anything unexplored) for
`BOXED_WAIT` (100) turns in one spot, it walks into the weakest one beside it
twice, as a player can, and fights its way out (`notes.boxedFight` counts the
fights, not the tries: confused, a stumble on the way lets it try again the next
turn, and a stumble that moves it keeps the turns it has waited). A member
beside you never moves, so a corner of a hold can close round someone resting
in it. Hints: `remnant`, `parley-bright`. Lore: `parley`.

## The Chronicle

The Chronicle is everything Lanternfall remembers between descents. It is one
plain JSON object, kept in the browser under `lanternfall.chronicle.v1`. Each
finished descent is a **night**. If that text cannot be read (not JSON, or not an
object), `readChronicleText` in `src/chronicle.js` says so, the game copies it to
`lanternfall.chronicle.v1.unreadable`, starts a fresh Chronicle and says so on the
title screen. A later break never overwrites an older copy: it goes under
`lanternfall.chronicle.v1.unreadable.2`, `.3` and so on, up to nine
(`backupChronicleText`, `CHRONICLE_BACKUPS_MAX`). If no copy can be kept (storage
full), the title screen says that instead of promising one. To mend it, fix the
JSON in the backup and put it back under the main key.

```js
{
  v: 2, night: 13,  // v: the schema version (CHRONICLE_VERSION); see "Versions and migrations" below
  totals: { runs, kills, deepest, wins, gold, potions, scrolls, turns, dawnWins, keeperWins },  // unlocks read these
  records: [ /* run summaries, newest first, at most 100 */ ],
  line: [ /* the Line of the Flame: death records, newest first, at most 12 */ ],
  gutters: [ /* gutterlights still burning, at most 6 */ ],
  lore: {}, codex: {}, wardenMemory: [], hints: {}, flags: {},  // codex: { pageId: night } (see Echoes and the Codex)
  mods: {},  // yours: keep anything here, under your mod's name
  legends: { met: {}, slain: {}, relics: {} },  // uniques met and slain, relics found: { id: runs }
  monsters: {},  // monster pages (version 4): { kind: { seen, fought, slain, slainBy, how } }
  ledger: { finished, paid, kinds: {}, title },  // the Wick Ledger (version 6): contracts finished, paid, by kind (see Bounties)
  wardenTier: { open, best },  // the Warden's long memory (version 6): the highest tier offered, the highest won at
  callings: { sapper: { runs, deepest, wins } },  // calling mastery (version 6): each calling's descents, deepest (a win as 15) and wins
  keptLamps: { 4: { nights, night, by } },  // kept lamps (version 6): lamps the lamplighters keep burning (see City lamps, "Kept lamps")
}
```

How it flows:

1. At the start of a descent the UI passes the Chronicle to the game:
   `game.newRun(seed, build, { chronicle })`. The game keeps a copy in
   `game.s.chron`. **Treat it as read-only** during the run.
2. While playing, the game writes events with `game.chronEvent({ t: 'myEvent', ... })`.
   They pile up in `game.s.chronOut` (and are saved with the run).
3. When the descent ends, `advanceChronicle(chron, summary, events)` (in
   `src/chronicle.js`) makes a **new** Chronicle: it adds one to `night`, adds
   the summary to `totals` and `records`, and then hands each event to the
   **reducers** registered for its type.

A reducer is a function `(chron, event, summary)` that changes `chron` (a copy
made just for it) and may return a line of text (or a list of lines) for the
Night card. Reducers must be pure: no `Date.now()`, no `Math.random()`, no
storage. That way tests can run the same night twice and get the same answer.

**Worked example: count goblin kills across every descent.**

```js
// mods/goblin-tally.js
import { registerChronicleReducer } from '../src/chronicle.js';

registerChronicleReducer('goblinTally', (chron, e) => {
  const m = (chron.mods.goblinTally ||= { kills: 0 });
  m.kills += e.n;
  if (e.n) return `The goblins have lost ${m.kills} of their own to your line.`;
});

export default {
  name: 'Goblin tally',
  setup(api) {
    // The count lives in the run (game.s), so it is saved with it: a descent
    // continued after a reload keeps it, and a new descent starts from none.
    api.on('kill', (game, m) => { if (m.type === 'goblin') game.s.goblinTally = (game.s.goblinTally || 0) + 1; });
    // Write the event once, when the run ends (death or win).
    api.on('death', (game) => game.chronEvent({ t: 'goblinTally', n: game.s.goblinTally || 0 }));
    api.on('win', (game) => game.chronEvent({ t: 'goblinTally', n: game.s.goblinTally || 0 }));
  },
};
```

To read it back in a later descent: `game.s.chron.mods.goblinTally?.kills`.

Other things to know:
- A summary can carry `tally: { key: n }`; each key is added to `totals`.
- The game's own counters beyond the unlock ones: `totals.falls` (umbral falls),
  `totals.lampsLit` (city lamps ever relit), `totals.landmarks` (landmarks found),
  and `flags.landmarks` (`{ landmarkId: night first seen }`). An unlock can use any
  of them as its `stat`.
- `flags.lamps` is the Relit City register: every city lamp anyone has ever
  relit, by depth (see "The Relit City register" under "City lamps and the lamp
  line"). Read it through `lampRegister(chron)` and `lampEntry(chron, depth)`
  from `src/lamps.js`, which skip junk.
- `flags.candles` is Sister Ama's candle wall: one entry for every gutterlight that
  burnt down, oldest first, at most 60 (`{ name, night, place, depth, by, last }`;
  see "Sister Ama's candle wall" under "Flame memories"). `flags.ama` is still her
  list of names, each name once. Read the wall through `game.candleWall()`.
- `flags.carried` is the tally of lanterns each unique has taken, by monster id:
  `{ name, taken, home, names, first, last }` (see "Carried lanterns" under
  "Flame memories"). Read it through `carriedTally(chron)` and
  `carriedEntry(chron, id)` from `src/carried.js`, which skip junk.
- `flags.roads` is the list of roads walked past (*Walk their road*, under "Flame
  memories"): `{ name, night, depth, by, on }`, oldest first, at most 30. Read it
  through `roadsWalked(chron)` from `src/walkroad.js`, which skips junk.
- `flags.longNight` is the Long Night: `{ told: [{ id, night }] }`, the chapters
  read so far, oldest first (see "The Long Night" below). Read it through
  `longNightTold(chron)` and `longNightPage(chron)` from `src/longnight.js`, which
  skip junk.
- `registerNightEnd(fn)` (from `src/chronicle.js`) adds a night's-end hook:
  `fn(chron, summary)` runs once a night, after every event, the gutters and the
  line have been folded, on the same private copy, and may return a Night card
  line (or a list). The same purity rules as reducers apply. The Long Night turns
  its pages in one. The Night card shows at most four lines (`NIGHT_LINES`,
  `nightCardLines(changes)` in `src/ui-chronicle.js`): it folds lamps relit, kept
  lamps gone out, stalls opened and lore into one line each, puts what the Warden
  learnt tonight (a winner's calling, a deed: every line of the form "The Warden
  will remember ….") first as one line, then a tier opened, then the other news
  told only once (`onceLine(line)`: a new Ledger title, a stall opening, a carried
  lantern's new name, Ama's milestones), then cuts the rest. Those once-only lines
  are never cut: a card with more of them than four grows to show them all. A line
  told only once should not count on surviving the cut unless it is one of those.
  A card that is never shown (Same seed and character again, the Title screen)
  keeps those once-only lines, at most `NIGHT_KEEP` (12), for the next card shown;
  the rest of its news was that night's, and goes. Import and Undo import drop
  them, as they were the replaced Chronicle's.
- The event `'chron'` fires whenever `chronEvent` is called.
- Daily descents (seeds starting `daily-`) still count towards totals and
  records, but give no flame memories.
- Tests and `tools/sim.mjs` use `emptyChronicle()` and never touch storage.
  `node tools/sim.mjs --campaign 50` plays 50 descents in a row with one
  Chronicle carried between them, and prints how the line and the gutterlights went
  (`--campaigns 8 --jobs 4` plays eight such campaigns side by side and pools them).
- `--chronicle veteran` starts every run from a seeded veteran Chronicle
  (`tools/chronicle-fixtures.mjs`: forty nights, all lore and landmarks found, three
  wins remembered by the Warden, a line of three deaths). `--chronicle file.json`
  starts from one you saved. `--chronicle veteran-magic` is the same veteran whose
  last three wins were a sapper, a wickwright and a votary, so the Warden's
  `spellWard` and `shrugPrayer` memories are in play (`MAGIC_VETERAN_WINS`; the
  plain veteran never meets them). `--band` compares empty and veteran on the same seeds:
  if your Chronicle key makes a veteran stronger, this is where it shows. Add your
  key to the veteran there (fold an event through `advanceChronicle`, as it does)
  so the check sees it.

### Versions and migrations

The Chronicle carries its own schema version in `v` (`CHRONICLE_VERSION` in
`src/chronicle.js`, now 6). The storage key keeps its `.v1` for good; only `v`
inside changes. Every way a Chronicle comes in (storage, an imported file, the
sim's `--chronicle file.json`) goes through `migrateChronicle(c, ctx)`, which runs
the steps in `CHRONICLE_MIGRATIONS` one version at a time: `CHRONICLE_MIGRATIONS[1]`
turns a version 1 Chronicle into version 2, and so on. Version 6 (long game III,
step 5 → 6) added `ledger`, the Wick Ledger's book (see Bounties): step 5 starts it at
zero, since no record ever held a contract, keeping only finite counts a hand-edited
file may have put there (`cleanLedger` in `src/data/ledger.js`), and `wardenTier`,
the Warden's long memory: the same step opens tier 1 for anyone with a win
(`totals.wins`), with nothing yet won at a tier (`cleanTier` in
`src/data/warden-tiers.js`; any win keeps tier 1 open whatever a file says),
and `callings`, calling mastery: the same step rebuilds each calling's runs,
deepest and wins from the records kept (`masteryFromRecords` in
`src/data/mastery.js`). Records keep only the newest 100 descents, so older play
is not recovered: a long-time player may find a kit still shut that an older
night had earned. The same step starts `keptLamps` empty (`cleanKept` in
`src/data/kept.js` keeps only sound entries a hand-edited file may hold): no
lamp was kept before. Version 5 (the Keeper
ending) added the totals `keeperWins` and `dawnWins` (`ENDING_TOTAL_KEYS`):
step 4 sets each to 0 unless a finite count of 0 or more is already there.
`dawnWins` had been counted since the Dawn Road without a step; old records
cannot say whether a win was a keeper's, so nothing is guessed, and
`flags.keeperFirst` needs no step (see below). Version 4 (monster pages)
added `monsters`: step 3 starts it empty, keeping only the counts in a stray
`monsters` key a hand-edited file may have. Version 3 (Magic and the
Chapel) added the totals `votives`, `spells`, `prayers` and `devotion`: step 2
sets each to 0 when missing (a finite count already there is kept). Version 2 added `legends`,
which older games kept in the settings (`meta.legends`): step 1 carries them over
(from `ctx.legacyMeta`), and the settings' copy is dropped only once the upgraded
Chronicle is stored. A Chronicle from a newer game is read as far as this game
knows it and never written back (nor exported cut down): nights played on the
older copy are not added to it, and its title screen and game-over sheet say
so, so nothing the newer game wrote is lost or marked as done. Every list's
entries are checked too: a record, line entry or gutter that is not an object,
a Warden memory that is not a string (a calling id), and Ama's names (`flags.ama`) that
are not a list are dropped, so a damaged Chronicle loads. `tools/fixtures/chronicle-v1-veteran.json` is a frozen version 1 veteran;
`tools/test-chronicle.mjs` checks it loads unchanged in meaning, and
`--chronicle veteran-v1` plays from it.

A new key for the game itself means: raise `CHRONICLE_VERSION`, add the step that
fills the key in (and keeps everything else as it was), add the key to
`emptyChronicle()`, and test it against the v1 fixture. A mod does not need a
version of its own: anything under `chron.mods.yourMod` is kept as it is, so check
for what is missing when you read it (`chron.mods.goblinTally?.kills ?? 0`).

One exception, on purpose: `flags` has always been a free-form object, so a new
entry inside it whose absence means "nothing yet" needs no step. The Relit City
register (`flags.lamps`) is one: a Chronicle without it has an empty register,
and its readers check every field. It did not raise `CHRONICLE_VERSION`. Sister
Ama's candle wall (`flags.candles`) is another: a Chronicle without it shows the
names on `flags.ama` as candles with no words kept, and the first lantern that
burns down writes them in as the wall's first entries (`burnOut` in
`src/chronicle.js`). The carried-lantern tally (`flags.carried`) is a third: a
Chronicle without it has no tally yet, and lanterns taken before it existed are
not guessed at. The roads walked (`flags.roads`) are a fourth: none yet. The Long
Night (`flags.longNight`) is a fifth: a Chronicle without it has read no pages,
and an older player catches up one page a night from the next night on. The
first keeper (`flags.keeperFirst`) is a sixth: none yet. The
death records in `line` gained `seed`, `x`, `y` and `levels` the same way: a
record without them is simply not offered as a road.

### The Long Night

A slow story on the Night card (roadmap group 8): Sister Ama reads the Chapel's
book of Emberwell a page at a time. The chapters, their needs and all the words
are in `src/data/longnight.js` (`LONG_NIGHT`, `NEED_WORDS`, `LONG_NIGHT_TEXT`);
the engine is `src/longnight.js`. Each chapter is `{ id, title, need, text }`.
`need` is a list of ways to meet it, each an object of minimums over the counts
`longNightProgress(chron)` gives: `nights` (`chron.night`), `deaths` (runs that
were not won), `wins`, `freed` (`flags.freedLines`), `lamps` (lamps in the Relit
City register, of 13), `landmarks` (`totals.landmarks`), `lore` (entries in
`chron.lore`) and `candles` (Sister Ama's wall). A chapter is met when every
minimum of any one way is reached (`chapterMet(ch, progress)`).

At each night's end (a `registerNightEnd` hook, `turnPages(chron)`) the next
untold chapter, in list order, is told if it is met, and kept as
`{ id, night }` in `flags.longNight.told`. At most `LONG_NIGHT_PER_NIGHT` (1)
a night, so a Chronicle that already meets many (one from before the Long Night)
catches up a page a night. `longNightPage(chron)` is the page told on the latest
night: the UI keeps it as `ui.nightPage` and the Night card shows it under the
news, with the `page` sound (played by the UI, not an fx). The Chronicle's fourth
tab, *The Long Night*, shows every page read, with its night, and what turns the
next (`needWords(chapter)`). Every chapter but the last three has a way that is
nights alone, so a line that only ever dies still reads nine pages, by night 25
at the latest; the last three need won descents, freed lines or the whole
register. Nothing in it changes a descent, and the bot ignores it. Hint:
`long-night`. A chapter's `id` is what the Chronicle keeps: never change one
that has shipped (an unknown id in `told` is kept and skipped, so a page from a
newer game is not lost). Titles and text may be reworded freely. There is no
`api` call for chapters yet; a mod that wants its own story can keep it in
`chron.mods` with a `registerNightEnd` hook of its own.

### Monster pages

Every kind of monster has a page that fills in over many nights (roadmap group
9). The counts are in `chron.monsters` (Chronicle version 4), one
`{ seen, fought, slain, slainBy, how }` per kind: descents you saw one in,
descents you traded blows with one in, how many you have killed, how many times
one killed you, and how the last of those went (`'melee'`, `'ranged'`,
`'poison'`, `'burning'`, `'tell:smash'` and so on). The `codex` key stays free
for Echoes. The engine is `src/monsterpages.js`; every word and the thresholds
are in `src/data/monsterpages.js`.

During a descent the game counts in `s.stats` (`met`, `fought`, `kills`,
`killer`, and `hurtBy` so that poison or flames a monster left in you still name
it). `game.runPages()` turns that into pages, `game.summary()` hands them over as
`summary.monsters`, and `advanceChronicle` adds them in and leaves them out of
the run's record. `game.pageCounts(kind)` is the Chronicle's page plus this
descent so far, so a page opens the moment you earn it.

Each stage adds a tooltip section through `addSection` (order 30 to 32), and only
says what the tooltip does not already show:

| Stage | When | It shows |
| --- | --- | --- |
| `page-fought` | fought it once (`PAGE_FOUGHT`) | its accuracy and dodge, and how often it hits you as you are now |
| `page-ways` | slain 3 (`PAGE_SLAIN`) | its wind-ups (from its `tells`), how to step out of each, the stagger rule, and when it flees; or that it gives no warning |
| `page-killer` | it killed you (`PAGE_KILLER`) | how many times, how the last went, and one tip |

The tip is chosen by how it killed you (`TIP_BY_HOW`), then by the monster's own
`tip`, then by the first of its traits in `TIP_BY_TRAIT`, then `TIP_DEFAULT`. So
a mod's monster can carry its own:

```js
api.addMonster({ id: 'lampmoth', name: 'lamp moth', /* ... */ tip: 'It follows the brightest light: set your lantern down and walk away.' });
```

A tell can carry `dodge: '...'` (one sentence) to replace the words its shape
would get (`TELL_DODGE`). The Chronicle's fifth tab, *Monsters*, lists every kind
but townsfolk, the shallowest first, with its counts and open pages; kinds you
have not met show as ???. It has no hit chance, since there is no descent to
measure against. Nothing in it changes a descent, and the bot ignores it. Hint:
`monster-page`.

### Where lasting data lives, and what an export carries

Everything the game keeps in the browser goes through one module,
`src/store.js`, and every key is listed there in `LASTING_KEYS`
(`tools/test-saves.mjs` fails if the source names any other `lanternfall.` key, or
touches `localStorage` outside that module):

| Key | What | In an export |
| --- | --- | --- |
| `lanternfall.save.v1` | the descent in progress | yes |
| `lanternfall.meta.v1` | settings (sound, zoom, motion, text size, hints, pace, last character) | yes |
| `lanternfall.chronicle.v1` | the Chronicle, `chron.mods` and `legends` included | yes |
| `lanternfall.save.old` | a save from another version, set aside (a version that can play it takes it back at start-up when no descent it can play is stored) | no |
| `lanternfall.chronicle.v1.unreadable` (`.2` to `.9`) | copies of an unreadable Chronicle | no |
| `lanternfall.backup` | what the last import replaced, for *Undo import* | no |
| `lanternfall.probe` | a moment's test that storage works, removed at once | no |

**More than one window.** Two tabs (or the installed app and a tab) share
these keys, and each keeps its own copy in memory, so none is trusted over what
is stored. `ui.chronicle()` reads the Chronicle again whenever another window
has stored it since this one read or wrote it, so a change made through it
(`chron.mods` too: take `ui.chronicle()`, change it, `ui.storeChronicle()` in
one go) lands on the newest copy. Settings go through `ui.persist(META_KEY,
ui.meta)`, which lays only what this window changed over what another stored;
read them with `readMeta()` (always an object). The descent belongs to the
window that last saved it: one whose stored descent was saved on, ended or
replaced elsewhere writes nothing more (`ui.saveTaken()`) and goes back to the
title screen. A window writes the descent only once it has been played since the
window took it up or last stored it, so one merely opened (or taken up again
with *Continue*) and closed again changes nothing. What counts is the save
without its log, hints, guide and shop door (`ui.playedText(data)`), taken once boot's own
`after()` has run: a look (`D`), a refusal, the guide's next line or closing a
shop sheet the window opened in is not play; hiding the guide card is. Each descent carries `game.s.runId`, set by `ui.newRun` (not
by `Game.newRun`, so a seed still makes the same descent), which tells a new
descent from the same one saved on, whatever its seed and name; a save from
before it has none and is told apart by seed and name. A night that did not fit
in the Chronicle, with its legend counts, is kept (`ui.chronPending`) and laid
onto whatever another window stored meanwhile, until a store succeeds; a window
reads the Chronicle again whenever another stores it. The browser's `storage` event
calls `ui.onStorage(key, cleared)`. When the game's storage is cleared (the
browser's clear-site-data, or `localStorage.clear()`), no window is blamed:
each keeps what it has in memory and stores it again (`ui.storageCleared()`;
the settings and Chronicle at once, the descent at once from a window in view
that has changed it since it last stored it or took it up, and otherwise at the
window's next action, hide or close while it is still missing), so to start afresh, clear it with no game
window open. A button that starts a descent goes through `ui.startOver(go)`,
which reads what is stored when it is pressed and asks before throwing a
descent away.

*Export* on the title screen writes one JSON file (`format: 'lanternfall-export'`,
`version: 1`, then `chronicle`, `settings` and `save`; `src/transfer.js`). So a
mod's lasting data travels with the player **if it lives in `chron.mods`**: that
is the place for it. A mod's code does not travel: the other browser needs the
same mods in `mods/index.js`. Without them the Chronicle still imports (your
`chron.mods` entry waits there, untouched), and the run in the file loads with
that mod's monsters and items dropped, as when a mod is removed
(`Game.dropUnknown`); a run that will not load at all is refused and nothing
changes. A mod that writes its own `localStorage`
keys is on its own: they are not in the export, not replaced by an import and not
put back by *Undo import*. Don't; use `chron.mods`. A run's own state for your mod
belongs in `game.s` (saved with the run, so it travels too).

## Flame memories

When a delver dies, their ember lights the next lantern, and the flame
remembers how they died. At the start of a descent the **three most recent
deaths** in the Line of the Flame each pass on one memory: a warning or a small
kindness, never a big stat boost. A win frees the flame and the line starts again.

The rules live in `src/data/memories.js`, in order. For each death the first rule
whose `match` says yes wins (if an earlier, more recent death already gave the
same memory, the next matching rule is tried):

| id | when | what it does |
|---|---|---|
| `grudge-unique` | a unique killed them | that unique carries their lantern: a light of radius 3, a quarter more health, and it drops the heirloom and a flask of oil when killed |
| `hush` | a hushwraith or other snuffer | once per depth, a snuff fails (the `snuffFails` filter) |
| `fall` | died within 40 turns of falling through the floor | falls do half damage (the `playerDamage` filter) |
| `dread` | any other monster | `'Your flame shudders.'` when one is within 10 tiles, once per 20 turns |
| `mire` | poison | bloats and gas vents within 8 tiles show on the minimap |
| `miser` | carrying 300 gold or more | shops pay 10% more (the `sellPrice` filter) |
| `way-down` | died on depth 3 to 14 (the catch-all, so it goes last) | on the depths above, an ember trail shows the first 6 steps to the stairs down |

Filters this uses, which a mod can hook too: `sellPrice` (a multiplier on what
a shop pays, `(game, mult, item, shopId)`), `snuffFails` (`(game, false,
monster)`; return true and a snuffing touch does nothing), `playerDamage` and
`lightSources`.

When you write a name into a sentence, use `aName(n)` and `theName(n)` from
`src/data/memories.js`: some monster names carry their own article ('the
Hollow Warden') and some are proper names ('Old Tollan'), and these leave
those alone. For what took a delver, use `causeName(by)`: a death with no
monster keeps the damage kind (`deathBy` is 'lightning', 'cold', 'shove' and so
on), and `causeName` turns those into words of their own from `CAUSE_WORDS`
('lightning', 'the cold', 'a hard fall'); anything else (a mod's own damage
kind too) goes through `aName`.

A rule is plain data plus three small functions. The death record `rec` has
`name, ancestry, calling, depth, place, killer` (a monster id), `killerName,
killerUnique, killerSnuffs, cause, fell, gold, oil, heirloom, night`.

**Worked example: a memory for deaths by drowning.**

```js
// mods/drowned.js
import { MEMORIES } from '../src/data/memories.js';

// Put it before 'dread' so it wins over the general rule.
MEMORIES.splice(MEMORIES.findIndex((r) => r.id === 'dread'), 0, {
  id: 'drowned',
  match: (rec) => rec.cause === 'drowning',
  name: () => 'Hates the water',
  desc: () => 'You hear deep water before you see it.',
  apply: { range: 6 },
});

export default {
  name: 'Drowned memory',
  setup(api) {
    api.on('turn', (game) => {
      const mem = game.memory('drowned');   // this descent's memory, or null
      if (!mem) return;
      // ... look for water within mem.apply.range and game.msg() about it
    });
  },
};
```

Useful methods: `game.memory(id)` (the first memory with that rule id),
`game.memories(id)` (all of them), `game.s.memories` (the list, each
`{ id, name, desc, from, night, apply, rec }`).

**Gutterlights.** A death below Emberwell also leaves the delver's lantern
burning where they fell, for 4 nights. It is a level object
(`game.level.gutters`, `[{ id, x, y, state }]`) with a radius-3 light (the
`lightSources` filter). Step on it or press `g` for a choice: take its oil (the
gutter goes dark), take the heirloom (their best weapon, armour, ring or charm; a weapon or armour is one
plus worse for the handing down, a ring or charm is as it was; never a relic, and never something already
handed down twice), or tend it (50 of your oil buys it 4 more nights). Each
gutter answers once per descent. The events are `{ t: 'gutter', id, act }`
with `act` `'oil'`, `'heir'`, `'tend'` or `'avenged'` (a unique that carried a
lantern was killed).

### Sister Ama's candle wall

A gutterlight that burns down (its nights run out, or a seventh pushes the oldest
out) goes to Sister Ama: `burnOut(chron, gutter)` in `src/chronicle.js` adds the
name to `flags.ama` (each name once) and a candle to `flags.candles` (one for
every lantern, so a player who always plays the same name still fills the wall):
`{ name, night, place, depth, by, last }`, where `by` is what took them and `last`
the last two lines their lantern heard. At most `WALL_MAX` (60); the oldest go.
When the wall first reaches each of `WALL_MILESTONES` (3, 5, 12, 30, 60) the Night
card says so (`CANDLE_TEXT.milestone`; `flags.amaSaid` is the highest told).
A milestone's words name its count, so it is told only on the candle that makes
exactly that many; when an old Chronicle's names first become candles, the
milestones they already pass count as told.
Numbers and words are in `src/data/candles.js`, the engine in `src/candles.js`.

The Chapel of the Last Candle (`candles: true`) shows the wall, and two services
open as it fills (both `shown` only once open):

| Service | Opens at | Cost | What it does |
|---|---|---|---|
| `epitaph`, *Hear an epitaph* | `EPITAPH_AT` (3) candles | free, no turn | A choice (`kind: 'epitaph'`) of the newest `EPITAPH_CHOICES` (9) candles; Ama tells one. The same candle always gets the same words (`EPITAPHS` and `AMA_AFTER`, picked by a hash of name and night, for candles with no words kept). Changes nothing. |
| `rite`, *The rite of the chosen flame* | `RITE_AT` (5) candles | `RITE_COST` (50) gold | Once a descent, in Emberwell, never in a descent without memories. A choice (`kind: 'rite'`) of deaths in the line: the flame then carries `memoriesFor([chosen, ...the rest of the line])`, so the chosen death's memory comes first and the oldest of the three is let go. Deaths that would change nothing, or the same as a newer one, are not offered. Walking away gives the gold back (`declineRite`). |

Methods: `game.candleWall()` (the candles, junk skipped; an old Chronicle's
`flags.ama` names if the wall was never written), `game.candleNames()`,
`game.candleRites()` (`{ epitaph, rite }`), `game.epitaphFor(candle)`,
`game.riteOptions()` (`[{ i, rec, mems, gain, lose }]`: `i` is the death's index
in `game.s.chron.line`), `game.riteMemories(i)`, `game.riteCost()` (the price, or
null when there is nothing to choose), `game.offerEpitaph()`, `game.offerRite(paid)`,
`game.memoriesOn()`. Run state: `game.s.flame.rite = { name, night, cost }` once
done (saved with the run), and `game.s.flame.off` in a descent without memories.
Effects: `{ t: 'epitaph' }` and `{ t: 'rite' }` (sounds `epitaph` and `rite`).
Events: `'epitaph'` (`(game, name)`) and `'rite'` (`(game, rec, memories)`).
The bot pays for the rite when the best choice is worth `RITE_BOT_GAIN` more by
`BOT_MEMORY_VALUE` (`tools/sim.mjs`, `Bot.pickRite`), keeping `RITE_BOT_KEEP`
gold; `--no-rite` never does. It never hears an epitaph.

### Carried lanterns

A unique that kills a delver below Emberwell takes their lantern (the gutter's
`holder`; the next flames remember it as `grudge-unique`). The lamplighters keep
count in the Chronicle: `flags.carried[monster id] = { name, taken, home, names,
first, last }`. A `'death'` reducer in `src/carried.js` adds one to `taken` (and the
delver's name, at most `CARRIED_NAMES` 8, oldest dropped; `first` and `last` are
nights) for every death record with `killerUnique` and `depth > 0`; a `'gutter'`
reducer adds one to `home` (never more than `taken`) when an `'avenged'` event
carries the `killer` id. Reaching a title in `CARRIED_TITLES` (`src/data/carried.js`:
`[{ at, title }]`, now 1 *Lantern-thief*, 3 *Gatherer of Flames*, 6 *Crown of
Stolen Light*, 10 *Lamplighter of the Deep*) is told on the Night card once
(`CARRIED_TEXT.titled`). The title shows in the unique's tooltip as the section
`carried` (order 11, after `lantern`; `game.carriedSection(m, info, addSection)`,
read from `game.s.chron`, the Chronicle as the run began) and on the Line of the
Flame under *Lantern-takers*. It changes no number on the unique.

Pure helpers: `carriedTitle(n)`, `carriedEntry(chron, id)`, `carriedTally(chron)`
(most lanterns first), `registerTaken(chron, rec, night)`, `registerHome(chron, id)`.
Methods: `game.carriedFor(id)`, `game.grudgeContracts()`, `game.lanternHome(gutter)`.
Bringing a carried lantern home is a standing contract on the Wick Ledger (see
"Standing contracts" under "Bounties"), worth `GRUDGE_GOLD` 40 plus
`GRUDGE_GOLD_DEPTH` 15 for each depth where the lantern was taken. No new effect:
the lantern coming home already has its `gutter` sound. The bot never visits the
board, so it ignores the contract; it fights a titled unique as before.

### Walk their road

A death record in the Line of the Flame keeps its descent's `seed`, the spot where
the delver fell (`x`, `y`) and `levels`: how its levels were made (`WALK_LEVELS`
in `src/data/walkroad.js`, now 1: each depth on its own stream, see "Level
generators"). Records from before that rolled their levels on the run's own
stream, which moved with every step played, so their streets cannot be made
again and they are not offered. The record copies `levels` from the run's
`s.levelsMade`, which `newRun` sets; a descent saved before then and loaded
afterwards has none, so its death records `levels: 0` (some of its depths were
already made the old way). `walkable(rec)` says whether a record can be
walked (a seed that is not a daily one, a depth from 1 to 15, a spot, `levels`
>= `WALK_LEVELS`); `walkableRoads(chron)` lists the line's, newest first.

`game.newRun(rec.seed, build, { chronicle, walk: rec })` walks their road (any
character: the streets do not depend on who walks them). `chronStart` sets
`s.walk = { seed, name, night, depth, x, y, place, by, at, told, seen, stood,
passed }` (only on the record's own seed) and turns the memories off
(`s.flame.off`, as `memories: false` does). On a road, as on the daily descent,
no gutterlights are set down; the Warden remembers no calling; no lamp is kept
lit (see "Kept lamps"); there is no rite
of the chosen flame and no standing grudge contract (both need memories). That
keeps the night as close to theirs as the city can make it. What still differs:
the character, what play does, and the mods loaded (another set of mods, or
another version of the game, can make other streets from the same seed).

On their depth the mark (`game.walkMark()`: `{ x, y }`, the spot itself, or the
nearest floor if a mod has changed the level) is drawn as `†` in a soot ring, on
the minimap and with a tooltip. The first sight of it says so and pushes
`{ t: 'walkmark', x, y }`; standing on it says so once. Arriving on any deeper
depth (stairs, a fall, the line), or lifting the Dawnstone, passes it
(`game.walkPass()`: once a descent, `{ t: 'walkpassed' }`, and the Chronicle
event `{ t: 'walk', name, night, depth, seed }`). Its reducer marks the death in
the line `walked: { by, night }` (not `avenged`, which means a carried lantern
came home and changes the flame's memory), adds the road to `flags.roads` and
tells the Night card. The summary gains `walk: { name, night, depth, passed }`,
so Past descents shows whose road it was. Words: `WALK_TEXT`. Sounds: `walkmark`
and `walkpassed`. Hint: `walk-road`. The UI starts a road from a button on each
walkable death in the Line of the Flame (`ui.walkRoad(rec)`), and the title
screen's *Walk their road* opens that page. The bot never walks a road on its
own; `playRun(reg, seed, { walk: rec })` makes it, for the tests.

## Sounds

Lanternfall has no sound files. Every sound is built by `src/audio.js` from a small
recipe at the moment it plays, and the recipes live in `src/data/sounds.js`. That
means a mod can add a new sound with a few numbers, and hook it to anything the game does.

### Three tables

| Table | Maps | Example |
|---|---|---|
| `SOUNDS` | sound key → recipe | `door: { type: 'noise', filter: 'bandpass', freq: 180, ... }` |
| `FX_SOUNDS` | effect type (`game.fx` entry's `t`) → sound key | `door: 'door'` |
| `EVENT_SOUNDS` | game event (`game.emit`) → sound key | `lanternSet: 'lanternSet'` |
| `NOISE_SOUNDS` | the `kind` of a `game.noise(x, y, r, kind)` → sound key | `bell: 'bell'` |

Effects are the things the engine shows (a hit, a door opening, a bolt). Events are the
things mods can listen to (see Events). Use `FX_SOUNDS` when your feature pushes an effect,
and `EVENT_SOUNDS` when it emits an event. A noise (`game.noise`) is silent unless its
`kind` is in `NOISE_SOUNDS`: that is how an exploding barrel booms and the Drowned Belfry
rings without new effect types. Map each thing in only one table, or it plays twice.

No effect is silent. `node tools/test-sounds.mjs` reads every `fx.push({ t: '...' })`
in `src/` and `mods/` and fails on a type that is neither in `FX_SOUNDS` nor on the
`SILENT_FX` list (empty in the game itself; put a type there only if silence is the
point). Effects in `EVERYWHERE_FX` (a unique arriving, a boss's phase, Old Tollan's
bell, a relic, the dawn, a Lore find) are announcements: heard at any distance, unpanned.

### Recipe fields

Every recipe has a `type`, a `dur` (seconds, at most 3) and a `gain` (peak loudness, at most
0.2; the game's own sounds stay under 0.15, and most sit near 0.05).

| Type | What it is | Its fields |
|---|---|---|
| `tone` | one oscillator, gliding | `wave` (`'sine'`, `'triangle'`, `'square'`, `'sawtooth'`), `freq` → `to` (Hz), `lp` (lowpass, Hz), `wobble` (vibrato speed, Hz) and `depth` (vibrato width, 0.05 is 5%) |
| `noise` | a filtered burst of hiss | `color` (`'white'` bright, `'pink'` softer, `'brown'` rumbly), `filter` (`'lowpass'`, `'bandpass'`, `'highpass'`), `freq` → `to` (the filter sweeps), `q` (how narrow), `stutter` (chops it into a guttering on-off) |
| `chord` | several notes | `freqs: [Hz, ...]`, `gains: [0..1, ...]` (one per note), `step` (seconds between notes; 0 plays them together), `wave`, and `lp`, `wobble`, `depth` as for a tone |
| `pluck` | plucked string notes | `freq` or `freqs`, `step`, `bright` (how bright the attack is, Hz) |

A field the type does not list does nothing: a `stutter` on a tone or a `wobble` on noise is
ignored (layer a tone with `wobble` in `also` to make noise waver). In a `chord` or `pluck`
each note lasts `dur` from its own start, so the whole sound takes `step` × (notes − 1) + `dur`.

All types also take `attack` (fade-in seconds), `delay` (seconds), `rev` (0-1, how much
goes into the shared echo), `pan` (-1 left to 1 right) and `vary` (up to 0.5: each play
shifts the pitch by up to that fraction either way and plays a touch softer; the game uses
it for sounds heard every turn, such as `bump` and `proj`). `also: [recipe, ...]` stacks
more recipes on top: the game's door is a bandpassed noise knock *also* a short low sine.

Sounds that happen somewhere on the map are panned left or right by where they happened and
get quieter with distance. Things further than 14 tiles away are not heard at all.

### Worked example: a bell when you take a bounty

`bountyTaken` is an event (see Bounties). Add a recipe, then map the event to it:

```js
// mods/bounty-bell.js
import { SOUNDS, EVENT_SOUNDS } from '../src/data/sounds.js';

export default {
  name: 'Bounty bell',
  setup() {
    // One bright bell: three inharmonic partials, a slow fade, a little echo.
    SOUNDS.bountyBell = { type: 'chord', wave: 'sine', freqs: [660, 1822, 3564],
      gains: [1, 0.4, 0.15], step: 0, dur: 1.8, gain: 0.06, rev: 0.4 };
    EVENT_SOUNDS.bountyTaken = 'bountyBell';
  },
};
```

To give your own effect a sound, push it from your code with `game.fx.push({ t: 'myFx', x, y })`
and add `FX_SOUNDS.myFx = 'mySound'`. Effects the renderer does not know are simply not drawn,
so this works for sound-only effects too. A `dmg`, `miss`, `heal` or `death` effect marked
`hidden: true` is heard but not drawn: the engine marks those that happen out of your sight,
and so are the `splash`, `radiance`, `kindle`, `torch`, `ignite` and `gutter` effects a death
out of your sight sets off on cells out of view (`die()`; a flask thrown into the dark still splashes).
The log does not name them either: a death, a split or a death burst out of your sight goes
unsaid (a kill of your own reads "You hear something die.", a burst within 3 tiles
"Something bursts nearby."; the Warden's fall is always told).

To try a recipe without playing, open the browser console on the game page and run
`lanternfall.sfx.play('bountyBell')`. `node tools/test-sounds.mjs` checks every recipe's
fields and limits, including ones your mod adds if you import the mod there.

### Ambience and atmosphere

Each district has a quiet background bed, chosen by its ambience key (`drip`, `tallow`,
`canal`, `forge`, `choir`, `roots`, `warden`, and `town`). A district that sets `ambience`
picks one of those; a district's `tint` (a colour like `'#2f8f96'`) colours the dark at the
edge of your light. Both are read by `src/audio.js` and `src/atmos.js` and never by the
engine, so nothing you change here can alter a seed or a sim run.


## Photic temperaments and habits

Monsters have a relationship to light. Give a monster `photic` and it stops
acting like every other monster that walks towards you and hits you. The
behaviour lives in `src/photic.js`, the numbers in `src/data/photic.js` (all
named constants, so you can tune them), and the wiring in `src/packs/photic.js`.

| `photic` | What it does |
|---|---|
| `'moth'` | Goes for the **brightest** light it can see within 15 tiles (your lantern at Open or Blaze, a set-down lantern, a gutterlight, a glowing monster) and circles it at 1-2 tiles instead of attacking. While circling it is `m.status.distracted`: your melee blows hit it for a quarter again as much (`MOTH_DMG_MULT`) (shots, throws and zaps do not), and it only fights back if struck. At most 4 turns per light, then it attacks normally for 30 turns. A wick or a shutter does not draw it. |
| `'shy'` | Will not step onto a lit tile (`lightMap()` 2, or moss light) while you hold your lantern at Open or brighter. It waits at the edge, out of reach. It comes for you if you dim, run dry, set the lantern down or corner it. A Blaze within 6 tiles sends it running for 5 turns. After 10 turns of waiting it loses patience and charges anyway. |
| `'eater'` | Drinks light. It goes for set-down lanterns, gutterlights and lamps before you. Beside your set-down lantern it drinks 30 oil a turn. Moss it walks over goes dark (a relit lamp's ring does not). Add `drainOil` too and its touch drinks from the lantern in your hand. |
| `'blind'` | Ignores light: it notices you from 5 tiles, whatever the dial. But any `noise()` it hears sends it hunting straight to the sound, not to you. |
| `'kindled'` | Carries its own glow (radius 2, through the `lightSources` filter), so you see it in the dark. When it dies it leaves a little light behind (or its own `deathLight`). |

`flee: 1` (or more) means the monster always keeps away from you, not only when hurt. Cornered beside you, with no step away, it bites.

**Habits** go in `habits`:

- `eats: ['rat', 'leech']`. If it sees one of these closer than you, it goes for that instead, then spends 3 turns feeding after the kill. That is your window.
- `fears: ['fire']`. It will not step onto or beside fire: a burning tile (any tile where `game.surfaceAt(x, y)` says `'fire'`; see [Surfaces](#surfaces-oil-fire-and-smoke)) or a standing brazier (`T.BRAZIER`). `game.burningAt(x, y)` is that test and `game.nearFire(x, y)` checks a tile and its eight neighbours. With fire within `FIRE_FEAR_RANGE` (3) tiles it picks its own steps. A hunter walks round the fire to a cell beside you that is clear of it (`game.fireRoute(m)` finds the first step, searching up to `FIRE_ROUTE_MAX` cells); only when there is no such way does it hold back and wait, so a brazier at your side keeps it off that side, not off you; caught in the middle of a fire with no clean step, it walks out through the least of it, and where nowhere nearby is cooler (a hall lined with braziers) it acts as usual rather than freezing in place. A hunter whose way to you the fire really blocks or turns aside says so once while you can see it (a monster merely passing a brazier does not): a log line, a `BALKS` callout (heard as a callout) and the Lore entry *At bay* (`m.fireBalk` remembers that it balked until it is clear of fire again). Its Habits line reads `FEARS_FIRE_TEXT`. Barrel blasts, thrown flasks, tipped braziers and the Bellows Gallery all leave burning ground. The hollow hound and the deep ogre fear fire; the once-only hint `fears-fire` names it when one hunts you and you carry a flask or a tinderstick. The bot does nothing special about it: it fights them as before, and they keep off the fire it makes with its flasks.
- `hoards: ['gold', 'lantern']`. It picks up loose coins before it bothers with you, and drops the pile where it dies. With `'lantern'`, it steals your **set-down** lantern if it stands beside it while you cannot see it (40% a turn). The light then moves with it (`player.lantern.carriedBy` is its id) and it runs. Kill it and the lantern drops on its tile. If it falls a depth (a shove into a chasm), it lets go of the lantern at the edge, on the nearest cell a lantern may lie on, and takes its pile down with it. After 200 turns, or if you leave the level, it drops the lantern somewhere far away.

**Grudges.** Any monster hurt by another monster (a burst, a confused swing, a
blow meant for something else) turns on it for 5 turns: `m.foe = { id, t }`.
A confused monster that stumbles into another one hits it. Monster-on-monster
kills give you no experience. A unique with an escort stops its own kin
quarrelling.

**The Lampless Abbess** (depths 11-13, `antiLight: true`) is shy, comes with
lightless gaunts, and within 4 tiles of her your light reaches no further than 2.
She carries the **Abbess's Veil**, a charm with `veil: true`: while no lantern
of yours burns (shuttered or dry in your hand, or set down and gone dark; a lit
lantern you set down or lost to a magpie does not count), blows against you lose up to 1 point for every 3 levels you have, and
shy things notice you only from 2 tiles.

**Worked example: a lamp-eating slug.** One data entry is enough. It glows, so
you see it coming, and it goes for your set-down lantern first.

```js
export default {
  name: 'oilslug',
  setup(api) {
    api.addMonster({
      id: 'oilslug', name: 'oil slug', glyph: 's', colour: '#c8b060',
      hp: 12, atk: '1d4', acc: 55, dodge: 5, armour: 1, speed: 60, xp: 6,
      depth: [3, 9], freq: 3,
      photic: 'eater',                 // drinks set-down lanterns and moss
      habits: { fears: ['fire'] },     // keeps off burning oil
      drainOil: 25,                    // and sips from your hand lantern when it hits
      desc: 'Slow, shiny and always thirsty.',
    });
  },
};
```

To change how a temperament works for everyone, change the numbers in
`src/data/photic.js` (for example `SHY_PATIENCE` or `MOTH_MAX_TURNS`). To
change it for one monster, give it an `act()` of its own: that runs before the
temperament and can take the turn.

Under the hood, the pack uses the `monsterAct`, `notice`, `lightSources`,
`meleeDamage` and `playerDamage` filters and the `noise`, `moved`, `kill`,
`turn` and `leaveLevel` events. `game.describeMonster(m)` gains `habits` (the
line the info panel shows), `photicIcon` and, while a habit keeps a monster
busy, a short `state` for the side list ("circling", "has your lantern") and
`stateLong`, the full phrase for the tooltip ("circling the light", "fighting
the hollow hound").

## Tells

Heavy blows are **telegraphed**: a monster winds up in plain sight, the tiles
it will hit are hatched on the floor in its colour, a disc in that colour with
the turns left hangs over it (a knight's raised shield shows a small shield), and
the tooltip says what is coming (`Next turn: Overhead smash (3-tile cone, about
14).`). On its next turn (or later, for a longer windup) the blow lands on those
tiles, whoever is standing there now: you, or another monster, who then holds a
grudge against the one that hit it (`monster.foe`). Step out and it lands on
stone. Hit a winding-up monster for 30% of its health in one blow (40% for a
boss) and it is **staggered**: the blow is lost, and so is its next turn.

Two rules keep it fair. A monster only starts a tell while **you can see it**:
a blow you were never shown would be an ambush, not a tell. And once a wind-up
has started, nothing else spends the monster's turn: `tellHold` runs early in
`monsterTurn`, before confusion, a def's own `act` and the `monsterAct` filter,
so a staggered or winding-up boss cannot slip in its usual attack instead.

The rules are in `src/tells.js`; the shipped tells in `src/data/tells.js`. A
monster's def lists its tells, as ids from `TELLS` or as whole objects:

| Field | Meaning |
|---|---|
| `id`, `name` | short id, and the name the tooltip shows |
| `chance` | each turn it could (you are hunted, seen and in reach), the chance it starts this instead of attacking |
| `windup` | turns between warning and blow (default 1) |
| `shape` | `'cone'` (a wedge at you), `'line'` (straight at you), `'ring'` (all tiles within `range`; 0 is the monster itself), `'leap'` (a line it jumps along) |
| `range`, `minRange`, `maxRange` | how far it reaches (`range` default 1); it only starts when you are inside, from `minRange` (default 1) to `maxRange` (default `reach`, else `range`) |
| `reach` | how far off it will start a tell whose cells are centred on you, such as the Bone cage (`at: 'target'`, `range: 1`, `reach: 6`); `maxRange` overrides it |
| `at` | `'target'` centres a ring on you instead of the monster |
| `dmg`, `kind` | dice for everyone in the cells, and the damage kind (colours the numbers: `fire`, `cold`, `poison`, `shove`, `light`) |
| `status`, `turns` | a status everyone hit also gets |
| `start`, `verb`, `hit`, `miss` | the log lines: "The deep ogre *raises its club overhead*." ... "The deep ogre *brings its club down*. *It catches you.*" |
| `colour` | the hatch colour |
| `effect` | a built-in extra: `'rubble'`, `'freeze'` (emits `'freeze'(cells, turns)`), `'leap'`, `'guard'`, `'cage'` |
| `minPhase` | a boss only uses it from this phase on (`monster.phase`) |
| `cooldown` | turns before this monster starts another tell (default 3) |
| `resolve(game, m, cells, tell)` | your own extra when it lands, after the damage |

Monster fields: `noStagger: true` makes it immune to stagger. At run time a
monster winding up has `m.tell = { id, cells, due }`; `game.activeTells()` lists
the ones you can see, `game.tellCellSet()` gives their cells as a Set of indexes
(the sim bot steps out of them), and `game.tellPreview(m)` is the tooltip line.
It hooks in through the `'monsterAct'` filter (src/packs/tells.js), and the
stagger check is one line in `damage()`. A tell with no cells to mark (you stand
on ground it cannot see across, such as hanging roots) does not start, and the
monster does something else with its turn. Other monsters caught in a blow take
it from the monster, never from you: a `kind: 'fire'` blow hurts them as
`'scald'`, and a `'burning'` it leaves on them is not your kill either
(`m.burnNotYours`, cleared when anything else sets them alight, but kept when
the burning monster lights the grease or oil under it and catches again). The
fire such a monster lights is not yours either: the cell is marked in
`lv.surfBy`, the mark runs with the fire across oil and grease, and whatever
catches in a marked cell gets `m.burnNotYours` too, and so do you when a blow
sets you alight (or you catch in a marked cell): the fire your burn lights is not
yours. A tallow monster another monster strikes down drops a torch whose fire
is not yours either (`game.tallowDeath`, see *Tallow grease*). A cell that any
fire of yours (or the world's) lights or relights is
yours again: a flask, a fire burst (`igniteArea`), a tinderstick or a vent's
blast on a burning cell relights it (`game.fireYours(x, y)`). A monster you
banish (`game.teleportMonster(m)`) drops its wind-up.

**Worked example: a tusked boar that charges.**

```js
api.addMonster({ id: 'boar', name: 'tusked boar', glyph: 'q', colour: '#b07a50', hp: 24, atk: '1d8', acc: 60, dodge: 10,
  armour: 1, speed: 110, xp: 9, depth: [4, 9], freq: 3, desc: 'It lowers its head before it comes. Take the hint.',
  tells: [{ id: 'gore', name: 'Charge', chance: 0.35, shape: 'leap', range: 3, minRange: 2, dmg: '2d6', kind: 'melee',
    effect: 'leap', start: 'lowers its head and paws the ground', verb: 'charges', colour: '#d08a50' }] });
// Or give an existing monster a tell of its own:
api.editMonster('crab', { tells: [{ id: 'pinch', name: 'Big pinch', chance: 0.3, shape: 'ring', range: 1, dmg: '2d6',
  status: 'slow', turns: 2, start: 'opens both claws wide', verb: 'snaps both claws shut', colour: '#c8784a' }] });
```

## Callouts

Callouts are short words that pop over the map when something worth noticing
happens: `STAGGERED`, `DODGED`, `NEW: IGNITION`. They are render-only: call
`game.callout(x, y, text, colour, tier)` and it pushes an fx
`{ t: 'callout', x, y, text, colour, tier }`. The renderer draws the text in
capitals, popping in (scale 1.3 to 1) and drifting up over 900 ms.

| Tier | Looks like |
|---|---|
| 1 | small |
| 2 | bigger, and every animation freezes for 60 ms (a "hitstop": the engine is not involved) |
| 3 | as 2, plus a full-screen pulse in the colour at 12% |

Use tier 1 for news, 2 for a hit that should feel heavy, 3 sparingly (a boss
blow landing on you). A callout reading `AMBUSH` also teaches the Ambush lore
entry. Damage numbers are coloured by damage kind (`DMG_COLOURS` in
`src/data/tells.js`), except damage to you, which is always red with the kind's
colour in its outline (`dmgFloatColour` in the same file), and identical log lines in a row merge into one with a
count (`The goblin burns. ×3`).

```js
api.on('kill', (game, m) => { if (game.mdef(m).boss) game.callout(m.x, m.y, 'Felled', '#fff1a8', 3); });
```

## The Lore of Ruin

The Lore of Ruin is a journal of things you have found out about how the city
works, kept between descents in the Chronicle (`chron.lore = { id: night }`).
Press `c` and open the **Lore of Ruin** tab (or press `→`): found entries show
their text and the night you learnt them; the rest are `???`, with a nudge from
your latest find. Eight entries unlock the **Sapper** calling; sixteen earn the
title *Student of Ruin*. The count is the `lore` total for unlocks:
`unlock: { stat: 'lore', n: 8, text: '...' }`.

**Still to come.** An entry with `later: [words]` belongs to a system that is not
built yet (six of the base list today: echoes, inkburn, flash, lance, the tide
and parley; ignition, smoke, spilt oil and conduction went live with
[surfaces](#surfaces-oil-fire-and-smoke), and slammed, collided, dropped and
hooked with the [weapon arts](#weapon-arts-shove-and-hook); the ice pack adds a
whole new entry, frozen, with [ice](#ice-frozen-water), and the photic pack adds
*At bay*, for fear of fire). The tab lists them by name under *Still to come*, they never
count towards the total or a milestone, and `discover()` refuses them. `later`
holds the words player text must not use until then: `tools/test-hints.mjs` and
`tools/test-lore.mjs` build their banned-word lists from it. When the system
arrives, its pack makes the entry live by registering its id:

```js
api.addLore({ id: 'echo' });  // live, with its base name, text and hint
api.addLore({ id: 'flash', text: 'New words.' });  // live, with new text
```

`api.addLore` lays an entry over one with the same id and drops a `later` you do
not repeat. `game.loreLiveList()` and `game.loreLaterList()` split the list;
`loreLive(entry)` in `src/data/lore.js` tests one entry.

An entry is `{ id, name, text, hint }`: `text` is one sentence, `hint` points at
another entry. Which district an entry belongs to is not on the entry: it is the
frozen map `SECRET_HOMES` in `src/data/secrets.js` (see
[District secrets](#district-secrets)); a mod's own entries belong nowhere. The base list is `LORE` in `src/data/lore.js`. Any code finds one
with `game.discover(id)`: the first time ever, it records a `{ t: 'lore', id,
name }` Chronicle event, pops `NEW: <name>` over you, logs `You have learnt
something: <name>.`, shows a toast, and emits `'discover'(id)`. It returns true
only that first time, so call it as often as you like. On the Night card all
of a descent's finds share one line (`foldNightLines` in `src/lore.js`), after
the lines about your death and your lantern. Systems that may not be
loaded call it defensively: `game.discover?.('ignition')`.

`api.addLore(entry)` works in any pack or mod: `buildRegistry` (`src/game.js`)
gives it to every api it builds. Underneath it is the `'lore'`
filter, which you can use directly too:
`api.filter('lore', (g, list) => [...list, entry])`.

**Worked example: a lesson about mushrooms.**

```js
api.addLore({ id: 'spore-pop', name: 'Spore season', text: 'Glowcaps burst when you tread on them, and the dust makes you sneeze.',
  hint: 'Things that glow are not always being friendly.' });
api.on('moved', (game, who) => {
  if (who !== game.player) return;
  if (game.level.tiles[who.y * game.level.w + who.x] === api.T.FUNGUS) game.discover('spore-pop');
});
```

Other useful methods: `game.loreList()` (every entry, mods included, through the
`'lore'` filter), `game.loreKnown(id)`, `game.loreCount()`.


## Hints

Hints are the short notes that turn up the first time a player meets something
new. Each one shows **once per lifetime** (the Chronicle keeps `chron.hints[id]`),
and at most one shows every 40 turns (`HINT_GAP`), so they never pile up. They
appear as a toast at the bottom of the map and as a line in the log with a small
lamp in front. Players can switch them off under *Text and hints*.

A hint is `{ id, when(game, event), text, key?, gap?, until? }`:

- `id`: unique. Prefix it with your mod's name (`'mymod-spores'`).
- `when(game, event)`: return true to show the hint. After every action it is
  called once for each effect the action made (`game.fx` entries: `{ t: 'tell' }`,
  `{ t: 'spot' }` for a trap spotted, `{ t: 'callout', text }`, `{ t: 'pickup' }`
  and so on), then once more with `{ t: 'tick' }`, which is the moment to look at
  the game itself (the player, what is in view). Only read; never change the game
  or draw random numbers here. Write it so a half-built game cannot make it throw
  (`game.level?.`, `game.player?.`).
- `text`: one or two short sentences, second person, British spelling.
- `key`: optional; the key the hint teaches, shown beside it.
- `gap`: optional; how many turns this hint waits after the last one, when that
  should be fewer than `HINT_GAP`. Use it for a moment that will not come round
  again soon: the base `'kindling'` hint has `gap: 1` (never two toasts in one
  turn), because the `'dead-lamp'` hint usually fires only a few turns before you
  start kindling.
- `until(game)`: optional; checked after each action while the hint's toast is on
  screen. Return true to take the toast down early, because the moment it
  describes has passed. The base `'kindling'` hint goes as soon as the lamp
  catches (or you walk off and the wick goes out). The log line stays.

The base list is `HINTS` in `src/data/hints.js`, tried in order (urgent ones
first). Mods add theirs through the `'hints'` filter. `facts(game)` from the same
file gives you what is in view this turn, worked out once and shared:
`{ tiles: Set of tile ids, mons: [monsters], items: [items], at(x, y) }`.

**Worked example: a hint for your own monster.**

```js
import { facts } from '../src/data/hints.js';

api.filter('hints', (game, list) => [...list, {
  id: 'mymod-glowworm',
  when: (g, e) => e.t === 'tick' && facts(g).mons.some((m) => m.type === 'glowworm'),
  text: 'A glowworm. It lights the way for anything following it.',
}]);
```

Your own keys can describe themselves in the help's Keys tab, which is built
from the keymap: `UI.keyHelp.myAction = 'What it does.'` Without that, the row
shows the action's name.

**Keys the player has changed** (`src/keys.js`, the Keys sheet `src/ui-keys.js`).
The player can give any action of the keymap, and each direction's letter, a
key of their own; the changes are kept in the settings as `meta.keys` and laid
over the defaults. Read the keys as they are now from the UI, not from
`KEYMAP`: `ui.keymap` (key → action) and `ui.dirs` (key → `[dx, dy]`). An action
your mod adds to `KEYMAP` gets a row in the Keys sheet too, named by the first
sentence of its `UI.keyHelp` text. A hint's `key` is written as the default key
and shown as the player's: `ui.hintKey('[')` gives the key that turns the
lantern down now (or `null` if nothing does). Prose is not rewritten, so name a
key in a sentence only where the hint's own key chip also shows it.

The guide's lamplighter speaks in a speech bubble over their head while in
town (`src/render-bubble.js`). The renderer draws one bubble at a time from
`renderer.bubble = { id, text, t0, dur }`: the monster's id, the words (wrapped at
`BUBBLE_CHARS`, 28), `performance.now()` when it starts, and how long it lasts
(`BUBBLE_MS`, 6000). It shows only while you can see that monster and goes on a new
level. From the browser console, `lanternfall.r.bubble = { id: m.id, text: 'Hello.',
t0: performance.now(), dur: 4000 }` puts one over any monster `m`. It is drawing
only: the log still carries the words. In today's descent and on a walked road no
lamplighter walks over (one made or held still would change the run's rolls, and a
shared seed plays the same for everyone), so the lines come in the log alone.

**Tooltips on the HUD.** Give any element in the page a `title="..."` (or set
`el.dataset.tip` yourself) and it gets the game's own tooltip
(`src/ui-tips.js`): shown at once on hover, on keyboard focus (give a plain
`<div>` `tabindex="0"` so Tab reaches it), and when a finger is held on it for
`TIP_HOLD_MS` (450 ms) on a phone; Esc hides it. On first use the title moves to
`data-tip` and `aria-description`, so the browser's own tooltip never shows and
screen readers still read it. The map canvas keeps its own tooltip.
`placeTip(rect, tipW, tipH, vw, vh)` is the pure placement, if you want the same
rule for a box of your own.

**Colour is never the only cue.** About one man in twelve sees red and green
alike. Open the game with `?cvd=deut`, `?cvd=prot` or `?cvd=trit` after the
address to see your monsters, tiles and panels as they would (`src/cvd.js`; a
developer's filter, nothing links to it). If two things of yours share a glyph,
make sure they also differ in lightness, or give one its own glyph: the
spotted traps are `TRAP_GLYPHS` in `src/render.js` (`^ ¬ ∞ ╳`), not four colours
of `^`. `tools/test-cvd.mjs` checks the game's own terrains this way (no two that
can meet share a glyph in colours only colour blindness makes alike), and a gear
comparison marks better and worse with ▲ and ▼ as well as green and red.

**Describe surroundings.** `game.describeSurroundings()` (`src/describe.js`) is
the `D` key's text: place, health, oil (and, through `describeLantern(l)`, where
a lantern set down or stolen is), what is in sight (the nearest
`DESCRIBE_MONSTERS`, 5, by name, with distance, compass direction and a state:
asleep, hunting, fleeing, awake or peaceful, then, for one that is hurt,
`describeHurt(m)`: lightly hurt, hurt or badly hurt, as its In sight health bar
is green, yellow or red), what is underfoot, then the stairs
and the city lamp once their tiles are seen. It only reads, so a mod can call it
from anywhere, or wrap it to add a line:
`const d = Game.prototype.describeSurroundings; Game.prototype.describeSurroundings = function () { return d.call(this) + ' Spores drift here.'; };`.
It names only what `visibleMonsters()` and `lv.seen` allow, so a mod's
monster that hides itself stays hidden here too. `game.describeAt(x, y)` names
one tile the same way (`cave rat, 2 east, asleep`, or `2 east`): it is what is
read out while you aim. `ui.say(text)` puts a line in the screen-reader live
region (`#sr-log`, outside `#app` so an open sheet does not silence it). The `'describe'` hint (last in
`HINTS`) teaches the key on arriving at a depth once the guide is done.

**Dangers off screen.** When a danger (`game.dangers()`) is outside the view
after the camera's lean, the renderer draws a red chevron at the map's edge on
the line towards it, with the monster's glyph in its own colour just inside
(`drawEdgeDangers` in `src/render.js`; the pure
`edgePoint(cam, half, target, view)` finds the spot). A danger whose whole cell
is on the canvas gets no arrow, even close to the edge. A mod that changes what counts as a danger changes the arrows
too. They never move the view or the zoom, and do not animate.

## Writing a level generator

The short version is under "Level generators" above. This is the long version: how
the Glass Nave (`src/gen/nave.js`) is built, as a worked example you can copy.

### The idea: build half, mirror it

A cathedral is symmetrical, and a level that is symmetrical reads as *designed*
rather than random. The trick is cheap: draw only the left half of the map, then
copy every column across to its mirror image. Column `x` lands in column
`lv.w - 1 - x`.

```js
// After drawing x = 0 .. half-1, copy it across.
const W = lv.w, half = W >> 1;
for (let y = 0; y < lv.h; y++)
  for (let x = 0; x < half; x++)
    lv.tiles[y * W + (W - 1 - x)] = lv.tiles[y * W + x];
```

Anything random you do *before* the copy (where the glass has gaps, how far apart
the pillars are, where the chapels sit) comes out matching on both sides. Anything
you do *after* it happens once. The Nave keeps a short list of once-only things:
the apse (a half-round of floor at one end, where the stairs down end up), one
altar in one chapel, the start, and a little fallen rubble.

### Step by step

1. **Start from rock.** `const lv = ctx.blank(depth, 'nave');` gives a 72x40
   level, all `T.WALL`. Pick your own `kind` word.
2. **Draw the left half.** The nave is a band of floor across the middle. A row of
   `T.GLASS` runs either side of it (glass has `walk: false, see: true`, so you see
   through it but cannot cross), with a gap every 6-10 tiles. Beyond the glass is a
   3-wide aisle, then rock, then chapels: small rooms with a door in the aisle wall.
   `T.PILLAR`s stand in two rows inside the nave.
3. **Mirror it** (the loop above). Keep any rooms you made in a list, and mirror
   those too: `{ ...r, x: W - r.x - r.w }`.
4. **Do the once-only things.** Carve the apse, place the altar, sprinkle rubble.
   Mark light with `lv.lit[i] = 1` (the Nave lights a "dawn shaft" every 8 tiles
   down the middle; the district's `palette.moss` colours it).
5. **Set `lv.start` and `lv.rooms`.** The first room is where you arrive. Leave
   out rooms you don't want a special room carved into (the Nave leaves out the
   apse and the aisles).
6. **Check, and say no if it went wrong.** `ctx.connected(lv)` must be true. The
   game puts the stairs down on the floor tile farthest from the start, so the Nave
   works that out with `ctx.distanceMap` and returns `null` if it isn't in the apse.
   Wrap the whole thing in a loop of a few tries; if every try fails, return `null`
   and the game uses rooms and corridors instead.

```js
export function nave(rng, depth, ctx) {
  for (let tries = 0; tries < 20; tries++) {
    const lv = attempt(rng, depth, ctx);
    if (lv) return lv;
  }
  return null; // the game falls back to rooms and corridors
}
```

7. **Face both ways.** The Nave builds the apse on the east, then flips the whole
   level left to right half the time (tiles, light, rooms and marks), so you don't
   always walk the same way. A mirrored level flipped is still mirrored.

### Testing it

`tools/test-waterglass.mjs` is a good model: it builds 300 levels, checks every
walkable tile can be reached, checks the stairs both ways, and checks the left half
matches the flipped right half. To test the generator's own output (before the game
adds special rooms and traps), wrap it when building the registry and keep a copy:

```js
const raw = [];
const capReg = { ...reg, generators: { ...reg.generators,
  nave: (rng, depth, ctx) => { const lv = nave(rng, depth, ctx); if (lv) raw.push(lv.tiles.slice()); return lv; } } };
```

### Water, and things that swim

Bellwater (`src/gen/bellwater.js`) is the other example: canals (`T.CANAL`) cross
the map with quays (`T.QUAY`) along both banks and bridges (`T.BRIDGE`) across.
Its checks are stricter: the stairs must be across at least one canal from the
start, and every floor tile must be reachable on foot (canals as walls), so
nothing that cannot swim is ever stranded. Islands are made of quay, not floor, so
no monster or ordinary loot spawns on them; the generator lists them in
`lv.caches` and the game stocks each with two finds from a depth deeper.

The player can swim (src/waterways.js): a canal step costs double (the
`'stepCost'` filter), the lantern is shuttered while you are in the water and
opened again when you climb out, flames go out, and each stroke has a one in ten
chance of losing a flask of oil. Things that sink: everything except oil flasks,
which bob for three turns.

A monster enters a canal only if its def has `swim: true` (the drowned shambler,
gutter leech, lockjaw crab and Old Tollan do). Land-bound hunters walk round by
the bridges. Give your own monster `swim: true` to let it follow you in:

```js
// mods/eel.js
export default {
  name: 'Canal eel',
  setup(api) {
    api.addMonster({ id: 'eel', name: 'canal eel', glyph: 'e', colour: '#5f8fb0', swim: true,
      hp: 12, atk: '1d6', acc: 70, dodge: 20, armour: 0, speed: 120, xp: 6, depth: [6, 8], freq: 3, sleep: 0.5 });
  },
};
```

All the swimming numbers live in `WATER` in `src/waterways.js` (step cost, oil
lost, how long oil floats, lurkers in the canals, and the Nave's `hush` and
`sealed`: how much of its population starts at rest, and how much never got in).
Auto-explore and travel take a dry way when there is one, and land-bound hunters
go round, on any level with canal water: a canals level, or a landmark's canal (the
Drowned Belfry, Lock-gate Three) on any other (`game.hasCanal()`).

Before a path from dry ground takes you into the water while you carry oil flasks
(and no drowned man's amulet), auto-explore, its revisit sweep and travel stop and
ask, with `MSG.askSwim(n, how, k)` in `src/waterways.js`: k is the strokes, the
canal cells on the whole path, and the odds come from `WATER.spoil`. Round ten
made it every trip, not once a level: the same command again at once is the yes,
kept as the transient `game.swimYes = { key, turn }` (never saved; key is the
command, the depth and the path's last cell). It holds while each turn takes a
step of a path to the same cell, so a trip over two canals asks once; any other
turn, command or destination asks afresh, so a declined question is not spent.
(`s.swimAsked`, the old once-a-level mark, is no longer written and old saves'
copies are not read.) Explore, and the sweep, swim only to reach an item explore
wants (its own rule: seen, not left, not spare gear; `game._exploreWanted`) or,
from the water or ground cut off by it, to get back to `game.mainland()`: a mask
of the seen, walkable, dry cells joined to `lv.start` through seen cells (all
the dry floor you know, once you have walked it from the stairs, since the
generator joins every floor cell to the start on foot and islands are quay; after
a fall, a teleport or a lamp ride it can be little more than the start cell, as
the ground between is unseen). In the water with nothing to swim for, explore
climbs out onto it, or, when no known way reaches it, onto the nearest dry
ground you have seen, and goes on from there on foot. Bare ground
across the water is left alone, and "Explored." says so (`MSG.wetLeft`). Travel
is unchanged: a dry way if one is known, else the shortest.

Anything that would rather not swim can set `game.avoidWater = true`: the player
then treats canals as walls unless already in the water (the sim bot does this
while it carries spare oil; `node tools/sim.mjs --swim` plays the same seeds with a
bot that never does, and prints the A/B line). Auto-explore and travel keep dry
whatever `avoidWater` says, so the `--swim` bot also gives its game a `pathTo`
that sets `game.swimFree`, that rule's opt-out, for the length of a search (`Bot`
constructor in `tools/sim.mjs`); the game itself is unchanged.

## City lamps and the lamp line

Every depth from 2 to 14 has one **dead city lamp** (`T.LAMP_DEAD`, `Ψ`), placed
when you first arrive (src/lamps.js, `placeLamp`): in the room farthest from the
stairs up, on floor with at least five open tiles round it, and never where it
would cut the level in two. Press `g` beside it (or walk into it) to kindle it
with 40 lantern oil or a flask. Then the wick takes its flame from your lantern:
each turn beside it adds heat by the dial (`KINDLE_FEED`: Shuttered 0, Wick 1,
Open 2, Blaze 3; `KINDLE_HAND`, 1, when the lantern is set down, dry or missing),
and at `KINDLE_HEAT` (6) it catches. Shuttered, it holds its heat for as long as
you stay. The first turn of work rouses everything within 12 tiles. While it
takes, the lamp is a light source of radius heat (kind `'kindling'`), so you can
see what is coming. Step away and the wick goes out with its heat, but the oil
stays in, so coming back only costs the coaxing.

When it catches, its **first light** (`game.firstLight(lamp)`) hits every
hostile monster in the ring that the lamp can see (`game.firstLightTargets(x,
y)`; never townsfolk, the peaceful or a boss): `FIRST_LIGHT_DICE` (2d6) plus 1 a
depth of `'light'` damage, doubled for things of the dark (`game.darkThing(def)`:
`shadow`, `umbral`, or the `shy` and `eater` temperaments), and `FIRST_LIGHT_DAZE`
(2) lost turns, reeling (its tell broken). Monsters that read the light are
read back (`game.dazzledByFirstLight(def)`): a `'blind'` temperament takes the
sear but is not dazzled, and a def with `noDazzle: true` (the Lampless Abbess)
is neither dazzled nor doubled. The kill is yours. The lamp sees round corners
you can't: what it catches out of your sight is hurt all the same, but with no
damage numbers over the dark, and the log only hears it ("something yelps").
It emits **`firstLight`** `(depth, lamp, monsters)` (every monster it caught,
seen or not; perhaps none) and pushes a `firstLight` fx (sound `firstLight`).

A lit lamp (`T.LAMP_LIT`) is permanent:

- it is a light source of radius 6 (the `'lightSources'` filter, kind
  `'cityLamp'`), and it marks every tile within 6 that no wall hides from it
  in `lv.lit` (a door shut when it catches, or smoke, leaves no hole:
  `game.ringLine`; roots hide what is behind them until they burn, when
  `burnRoot` marks the ring again with `game.markRing(lamp)`), so moss rules,
  gloom shades and umbral ground all treat it as light;
- no wanderer turns up inside its ring (`game.lampSheltered(x, y)` answers for any tile);
- `g` beside it rides the **lamp line** home to Emberwell, free: you hold the
  post for 3 turns (`RIDE_TURNS`; stepping away lets go), and it will not start
  while anything is hunting you. From any lamp post in town you can ride back
  down to any lamp you have lit, for 10 gold a depth;
- every one takes 6 from the Hollow Warden's health (230, never under 170); with
  8 lit it can no longer drink the hall's light, and for every 4 a pool of light
  stays round each of the hall's pillars when it does.

Run state: `s.lamps = { depth: true }`, `s.kindle = { depth, x, y, heat }` while you coax, `s.lampRide`
while you hold a lit lamp's post, and
`level.lamp = { x, y, lit, paid, roused }` (and `kept`, `tended` on a kept lamp,
below). Every number is a named constant in `src/data/lamps.js`.

Events and filters it uses: `levelStart` (placing, the hall, arriving by the
line), `turn` and `moved` (coaxing, holding the post, stepping away), `enterTown` (the square
hears of it), `'interact'`, `'lightSources'`. It emits **`lampLit`** `(depth,
lamp)` when a lamp catches, **`firstLight`** `(depth, lamp, monsters)` straight
after, **`lampLine`** `(depth)` when you ride the line
(0 is home), and a `{ t: 'lampLit', depth }` Chronicle event.

A worked example: a mod that pays you for every lamp you light, and heals you a
little when you ride the line home.

```js
// mods/lamp-bounty.js
export default {
  name: 'Lamplighters pay',
  setup(api) {
    // Ten gold a depth, every time a lamp catches.
    api.on('lampLit', (game, depth) => {
      game.player.gold += 10 * depth;
      game.msg(`The lamplighters' guild will pay you ${10 * depth} gold for that one.`, 'loot');
    });
    // Riding the line home puts you in a good mood.
    api.on('lampLine', (game, depth) => { if (depth === 0) game.heal(game.player, 5); });
  },
};
```

The relight contract on the Wick Ledger (`kind: 'relight'`, "Relight the lamp
on depth N", 30 gold a depth) is done the moment that depth's lamp catches.

### The Relit City register

Emberwell's lamplighters write down every city lamp anyone has ever relit. It
lives in the Chronicle, in `chron.flags.lamps`, keyed by depth (2 to 14):

```js
flags.lamps = {
  7: { relit: 3,            // on how many nights it was relit (once a night at most)
       firstNight: 4, firstBy: 'Ada Fenn',   // the night it first burned again, and who lit it
       lastNight: 19,        // the latest night it was relit
       byName: { 'Ada Fenn': 2, 'Bram Coyle': 1 } },  // who, and how often
}
flags.lampsBefore = 12      // totals.lampsLit when the register was first written:
                            // lamps relit before it was kept (depths unknown)
flags.lampsAll = 31         // the night the last of the 13 burned for the first time
```

The `'lampLit'` reducer in `src/lamps.js` writes it (`registerLamp(chron, depth,
name)`, the name from the run's summary; a run with no name is 'Someone'). It
keeps at most `REGISTER_NAMES` (8) names a lamp: past that the names with the
fewest relights drop off, never the first lighter or tonight's. Read it with
`lampRegister(chron)` (`{ lamps: [entry or null for depths 2..14], ever, total,
unrecorded, allNight }`) and `lampEntry(chron, depth)` (a clean entry with `byName`
as `[[name, n], ...]`, most first, or null). The words are `REGISTER_TEXT` in
`src/data/lamps.js`.

It changes nothing below: every in-run effect (the town glow, the Warden's
health, the line, the relight contract) reads this descent's `s.lamps`, so a
descent's lamps start dark but for the kept ones (`chron.keptLamps`, "Kept
lamps" below, not the register); only Emberwell's stalls read the register, at
the start of a descent (below). Where it shows: the Shaft marks every lamp
(gold if it has ever burned again, with `×n` for its nights, and who lit it in
the tooltip; `lampMarker(game, depth, chron)` in `src/ui-lamps.js`) and adds one
register line under the legend; the Night card tells of a lamp relit for the
first time (several on one night fold into one line, `foldLampLines`) and of the
night all thirteen have burned; and when a lamp catches, the log says whether the
register knew it (from `game.s.chron`, the register as the night began).

One thing does read it at the start of a descent: Emberwell's district stalls
(Town and shops, "District stalls"). A district whose every lamp is in the register
keeps an open stall in the street; one with only some is shuttered. The Night card
says when a district's last lamp comes in (`STALL_TEXT.opens`, folded with
`foldStallLines` when several open on one night), and the Shaft says under each
district's name whether its stall is open or how many of its lamps have burned
(`districtRegister(chron, districtId)` in `src/stalls.js`).

### Kept lamps

A lamp relit on a night stays lit for a night or two: Emberwell's lamplighters
keep it burning (roadmap group 10, "Lamp vigils"; in the game the word is *kept*,
since a vigil is the Votary's). The code is `src/kept.js`, the numbers and words
`src/data/kept.js`.

```js
chron.keptLamps = {
  4: { nights: 2,      // nights it still burns (1..KEEP_MAX); at 0 it is gone from the list
       night: 19,      // the last night it was relit or topped up
       by: 'Ada Fenn' }, // who did it (the run's name), or null
}
```

- **Writing.** A second `'lampLit'` reducer, `keepLamp(chron, event, summary)`:
  a relight sets `nights` to at least `KEEP_NIGHTS` (2); a top-up (`{ t:
  'lampLit', depth, tended: true }`) adds one, up to `KEEP_MAX` (3)
  (`keptTopUp(n)`). `nights` counts the nights after the one it was last
  touched, so a lamp found on a later night with `nights` n burns that night
  and n - 1 more if left alone, and `keptTopUp(n)` more if topped up (spared
  that night's loss as well): usually two nights more.
- **Burning down.** A night's-end hook, `burnKept(chron, summary)`: every kept
  lamp not relit or topped up that night loses a night; on a night not won, the
  Warden dims the deepest of those still burning by one more. At none a lamp goes
  out. The Night card says so (`KEPT_TEXT.out`, `dimmed`, `dimmedOut`; several
  left alone going out on one night read as one line, `KEPT_TEXT.outMany`,
  `foldKeptLines` in `src/kept.js`). There is
  no clock and no rng: the same nights always give the same lamps.
- **A descent.** A kept lamp is lit on first arrival (`game.keepArrive()`, from
  the `enterLevel` wrapper in `src/lamps.js`, after the whole arrival stream, so
  ink wells, landmarks and caches place exactly as they would with it dark). Its
  ring is lit (`game.lightRing(lamp)`, the part of `lightLamp` that lights the
  tile and `lv.lit`), so `lampSheltered` keeps wanderers and ink out and the
  Dawn Road counts it as a refuge, and it offers the ride home (except on the
  Dawn Road, where the line refuses the stone: there it offers only a top-up,
  or the road's refusal with nothing to top it up with). It is
  **not** in `s.lamps`: it does not thin the Warden, pool light round the hall's
  pillars, starve it, widen Emberwell's glow or finish a relight contract
  (`relightOffer` never offers a kept depth). Its level state is
  `level.lamp.kept = true` (`SAVE_VERSION` 15).
- **Topping it up.** `g` beside an unclaimed kept lamp offers a `pendingChoice`
  of kind `'lampkept'`: a flask, `LAMP_OIL` (40) from the lantern, or the ride
  home (not on the Dawn Road). Paid, the lamp is this descent's (`s.lamps[depth]`, `level.lamp.tended`)
  with no kindling, no rousing and no first light. It emits **`lampTended`**
  `(depth, lamp)`, not `lampLit` (the Votary's devotion hears it; the
  lamplighter's amulet does not, so a top-up never pays oil back), and the
  Chronicle event `{ t: 'lampLit', depth, tended: true }`, which the register,
  the Long Night and `totals.lampsLit` count as a relight.
- **The line.** `game.lineDepths()` is this descent's lamps (`game.litDepths()`)
  plus the kept depths no deeper than `s.stats.deepest`, so a first-level
  character cannot ride from the square to depth 9. A depth skipped on the way
  down (a fall through a hole) can still be a stop, and the ride generates it.
  On that first arrival by the line (or a hop) `enterLevel` calls
  `game.lampClearLanding()` once every `levelStart` handler has placed its
  things (they see you at the level's start, so the level is made as the stairs
  make it) and before you look round: you step out beside the lamp, and its own
  monsters within `REVISIT.far` of you go where a newcomer on a kept level may
  stand (`restockSpot`), on a stream of their own, so the post is as safe as on
  a level you come back to. A unique goes with its band (its escorts' kind
  within `LAIR_BAND`, as a landmark lair takes them home). The Warden, a sleeper
  in a special room and a unique the level seats (in a special room, or Sir
  Hollowglass in the Nave's apse), with its band, stay; if one of those is
  within 5 of you, you step out instead at the nearest spot inside the ring
  with none of them within 5. By the stairs or a fall the level is as it would
  be with the lamp dark.
- **Not** in today's descent, on a walked road, with memories off, or with
  `game.noVigils` (`sim --no-vigils`): `game.keptOn()`.

Helpers: `game.keptEntry(depth)`, `game.keptDepths()`, `game.keptUnclaimed()`,
`game.keptLook(x, y)` (the map tooltip's line). Teaching: the hint `kept-lamp`,
the Lore entry `kept-lamp`, a line in Help's Emberwell tab, the What's new lamps
line. Sounds: `lampKept` (a kept lamp found burning) and `lampTend` (topped up).
The Shaft marks a kept lamp with its nights (and its legend names the mark when
any lamp is kept); the lamp post's panel names kept lamps on the line.

## Going back up: restocks, the XP taper and hops

Levels you leave are kept (`keepLevel`, src/town.js) and **fill up again while
you are away**, so climbing back up is a way to grow stronger before going
deeper. Three pieces, all in `src/revisit.js` with their numbers in `REVISIT`
(`src/data/revisit.js`, on `--tune` as `REVISIT.<name>`):

- **The restock.** Arriving on a kept level from depth 1 to 14, `moveIn(away)`
  calls `game.restock(away)`: one newcomer for every `every` (150) turns you were
  away, at most `base + floor(perDepth × depth)` (4 + depth/2) a visit, and never
  more than the level held when you first left it plus that cap. Newcomers come
  from the level's own band, weighted as `populate` weights it
  (`game.pickMonster(depth, no)`: freq × the theme's bias × the district's
  ecology), never a unique, a mimic, the boss, townsfolk or a Remnant, and never
  out of depth. Each is asleep with its own `sleep` chance (0.6 if it has none),
  at least `far` (10) tiles from you (where you step out: beside the lamp on a
  ride, beside the stairs down from the shadow steps; `enterLevel`'s `land`)
  and from a lit lamp, and `clear` (4) from
  either stairs and from special rooms. A restock of `goldMin` (3) or more
  leaves an ordinary gold pile half the time (`goldChance`), beside a sleeper
  and never in a canal (a spot in the water is asked for again, up to three
  tries in all, and then there is no pile). Four or more
  (`fillLine`) and the arrival line says *The level has filled up again while
  you were away*. It pushes a `{ t: 'restock', n }` fx.
- **The XP taper.** A kill's XP is `game.killXp(monster)`: its `xp`, times your
  Wits, times `game.xpTaper(monster)`. The taper compares your level with
  `REVISIT.expect[depth]` (the level a delver usually has on first reaching that
  depth; a monster from deeper than the depth counts at its own band): full XP up
  to `full` (1) level over, then `half` (0.5) for each level past that, down to
  `floor` (0). Uniques, the Warden and the Dawn Road are never tapered. A
  kill that gives less XP for it once rounded (`lost` 1 or more: a 1-XP rat at
  half still gives its 1, and says nothing) pushes `{ t: 'xpTaper', x, y, mult, lost }`, says a dim line once
  a visit (`game.killXp(monster, def, seen)`: a kill out of your sight, such as
  your poison's, is tapered but says nothing, and its fx is `hidden: true`, so
  neither the hint nor the sound gives the death away), and the monster's tooltip says *little to learn* or *nothing to
  learn* before you fight, by the same rounding. Mods have the last word through the `'xpTaper'`
  filter, `(game, mult, monster) => mult`; a mod that counts kills for a reward
  can count only kills worth their full XP by comparing
  `Math.round(xp * k * game.xpTaper(m))` with `Math.round(xp * k)` (`k`: your
  Wits' XP factor), or by the fx: a kill that pushes no `xpTaper` fx gave its
  full XP. (`game.xpTaper(m) === 1` leaves out a 1-XP rat at half, which still
  gives its 1.)
- **Hops along the line.** At a lit lamp's post (a kept lamp's too, before
  you top it up) the choice lists, after home,
  every other lit lamp down to your deepest (`game.hopDepths()`, read from
  `lineDepths()`): *Up to …* or *Down to …*, `lineHop` (5)
  gold a depth between them, paid when the line goes. It is the same 3-turn hold
  as the ride home (`s.lampRide.to` names the lamp, and the lamp block says it:
  `REVISIT_TEXT.hopHold`), refused while anything hunts
  you and on the Dawn Road, and you step out beside the other lamp, inside its
  ring. It emits `lampLine` with that depth. A hop stays below, so a pending
  scroll of recall goes on humming and still takes you home. The hop's line
  replaces the ride's by the log entry (`logMark`/`logAfter`), so a full log
  tells it too.
- **Explore** on a level that restocked this visit walks to the room centres
  you have not been near (`s.sweep`, or `sweepCells` floor cells where there are
  no rooms) before it says *Explored*, and asks before the level's first swim
  as explore always does (Playability P4).

`game.noRevisit = true` plays as before: at most 3 awake newcomers, one for
every 220 turns away (`REVISIT_OLD`), no taper, no hops and no sweep. The sim's
`--no-revisit` sets it, so `node tools/sim.mjs 1000 --calling all --no-revisit`
is the A/B of the whole thing on the default bot, which never rides the line.
`--grind` is a second bot that climbs back on purpose (tools/sim.mjs, `GRIND`,
tunable as `--tune GRIND.<name>=value`): it measures what patience is worth,
and the taper is there to keep that in bounds (`--grind --tune REVISIT.half=1`
shows it without: about 4 points on 400 runs). At 1000 runs on the merged game
the grind bot wins 7.5 points more than the default bot (16.8% to 9.3%, paired
95% +5.0 to +10.0), and about 9 points more is accepted as what patience and
relighting the city are worth: grinding pays (roadmap section 15). Short of oil it rides home for more and takes the town post back down
(`GRIND.supply`); `GRIND.light` is the flasks it wants before relighting a
dead lamp (1; the default bot wants 3, and at 3 the grind bot gains nothing). Every `--json` run record carries `arrive` (your level on
first reaching each depth, to check `REVISIT.expect` against) and `revisit`
(newcomers met, XP the taper kept back, hops, and the grind bot's trips).

Run state, all optional (no `SAVE_VERSION` step): `s.sweep { depth, pts }`,
`s.taperSaid`, `s.lampRide.to`.

## What stops explore and rest, and the pack's letters

`game.dangers()` is the list explore and rest stop for (and the bot fights).
A timid kind (`flee: 1` or more, which `isFleeing` always counts as running)
counts only within 2 tiles, as does one with `keepAway` and no `ranged` attack
(`game.keepsAway(m)`; the bot's walk to a lamp, `Bot.relight`, reads it too).
Past 2 tiles, one that has come no closer for `DANGER_STALL` (6) turns does not
count if it is running away (`isFleeing`), or if it has no way to you over the
ground (`game.playerMap`, the distance map from you) and cannot shoot you from
where it is. Coming any closer starts the count again. Each monster remembers
`m.near = [closest, turn, last turn counted]` for this. `dangerReason(true)` is explore's version: while `game.braveLeft > 0`
(set by the UI on a second `x`; the bot never sets it) only hunters stop it.

Auto pickup (`autoPickup(take)`) skips what you dropped (`s.ignore[id] ===
true`) and, with fewer than `PACK_SPARE` (4) slots free, spare weapons and
armour (`game.spareGear(it)`; marked `'gear'`). `pickup()` (`g`) passes `take`,
so it takes spare gear, and takes back what you dropped only when nothing else
lies there (dropping junk to make room for the thing on the tile leaves the junk). Explore does not walk to either. Pack letters live on the item
(`it.letter`), given out by `packLetters(inv)` in `src/letters.js`: an item
keeps its letter until it leaves the pack, and a save without letters gets
them in pack order. A mod that puts items straight into `player.inv` gets
letters on the next screen update; call `packLetters` to have them at once.

Log lines that need a number the engine only knows later use
`game.msgRef(text, cls)`, which returns the log entry to finish (the blow and
shot lines get " (5)" from `damage()` through `game.hurtLine`; one that armour
stops gets a 'dim' line of its own instead, never a line left unfinished); status ticks
add up in one line with `game.tickLine(kind, n)`; oil lost to a monster goes
through `game.oilGone(before, text)` (text with `{n}`), which also shows the
`-N OIL` callout.

## The stairs: a turn, and what follows

`descend()`, `ascend()` and the shadow steps' `takeUmbralStair()` are actions
(`src/stairs.js` wraps them in `game.act`): taking the stairs costs a turn. On
the Dawn Road the stairs stay free (its hollows have their own rule). Up to
`STAIRS.follow` (2) monsters beside you that are awake and hunting you come too
(`game.stairFollowers(toDepth)`): never into Emberwell, never on the Dawn Road,
never one running from you (`game.isFleeing`: afraid, below its flee line, or a
timid kind), never a unique, the boss, a mimic, townsfolk, the Remnants (at peace or angered)
or a kind with `noFollow: true` (the inkling keeps to its ink). A blow they were winding up stays behind
(`game.stairDepart`). They wait in `s.stairFollow` and step out within `STAIRS.near`
(2) tiles of the stairs you arrived by after `STAIRS.delay` (1) of your turns
(`game.stairArrive()`, from `playerTurnStart`), hunting you, with an fx
`{ t: 'stairFollow' }` (the `stairs-follow` hint). The log names a lone
follower only if you can see it where it steps out, judged from where you stand
then (sight is worked out afresh first; `STAIRS_TEXT.one`), else
*Something follows you down the stairs* (`STAIRS_TEXT.unseen`). Take the stairs again before
they come out and they step out beside you first and each gets its turn (a blow,
if it can), then may follow again. If that turn ends the run, knocks you off the
stairs, or kills one and the experience levels you up, the turn is spent and you
stay (choose the perk, then take the stairs again). Leave the level any other way (recall, a fall,
a lamp's line) and they step out on the level you left and forget you
(`game.stairStrand`, from `enterLevel`). A save that names a follower whose kind
is gone drops it, like any unknown monster. The rest of the level forgets you,
as before. The numbers are on `--tune` (`STAIRS.follow=0` plays
with nothing following, `STAIRS.turn=0` with the old free stairs). The bot takes near stairs to get away when it is below
30% health with no potion of healing and the stairs are nearer than any hunter
(`Bot.stairEscape`).

Two smaller rules from the same batch: a blow that lands does at least 1 damage
before armour (`game.attack`), and the out-of-depth roll in `populate` never
brings a `shadow` monster above its band before depth `OOD_SHADOW_FROM` (6).

## The Warden remembers

When you win, the engine records `{ t: 'win', calling }` for the Chronicle, and
a reducer pushes the calling onto `chron.wardenMemory`: eight at most
(`WARDEN_MEMORY_KEEP`), newest last, the oldest forgotten (winning again with the
same calling moves it to the end). The Warden meets the last three
(`WARDEN_MEMORY_MAX`, through the `wardenMemoryMax` and `wardenMemory` filters:
`game.wardenMemoryList()`); the older ones are for its long memory (below). When
the Warden wakes in its hall, it applies one **adaptation** for each calling it
remembers, and says so: "The Warden turns its empty face towards your
lantern. It remembers a lamplighter." Its tooltip lists them under "It remembers".
On a walked road or Today's descent it remembers nobody
(`game.wardenMemoryNow()` is the list it uses).

The adaptations live in `src/data/warden-memory.js`, in `WARDEN_ADAPT`:

| calling | it says | what it does | deep, at tier 2 (`TIER`) |
|---|---|---|---|
| wanderer | It has learnt patience | +15 health | +15 more (`deepHp`) |
| lamplighter | It remembers a lamplighter | its moss drain also drinks 150 lantern oil | twice the oil (`deepDrain`) |
| sellsword | It remembers a sellsword | +2 armour, and it strikes first when you step next to it | +2 armour more (`deepArmour`), and it strikes first once in every phase |
| alchemist | It remembers an alchemist | ignores the first thrown potion of each phase | two potions a phase (`deepShrugs`) |
| shade (Night walker) | It has learnt to see without light | your shutter does not hide you from it | notices you 4 tiles further (`deepNotice`) |
| veteran | It remembers a veteran | two extra shades, at half health, when its second phase begins | two more (`deepShades`): four |
| sapper | It remembers a sapper | no fire hurts it in its first phase | in every phase |
| wickwright | It remembers a wickwright | spells deal half in its first phase | in every phase |
| votary | It remembers a votary | swallows the first prayer said in its sight each phase | two prayers a phase (`deepShrugs`) |
| archivist | It remembers an archivist, and has read its own history | +10% health | +10% more (`deepHpMult`) |
| `@dawn` (not a calling: a dawn win, see The Dawn Road home) | It remembers the stone carried home, and holds on harder | +`DAWN.wardenHp` (20) health | +20 more |
| `@patience` (not a calling: a tier 1 slot nobody filled) | It has had long nights to learn patience | +15 health (`padHp`) | +8 more (`padDeepHp`) |
| anything else | It remembers a tinker | +10% health | +10% more (`deepHpMult`) |

An adaptation is `{ line, who, apply(game, warden), deep(game, warden) }`. `apply` may change the
Warden's health directly, or set flags on `warden.memory` that src/lamps.js
acts on (`drainOil`, `armour`, `firstStrike`, `shrugPotion`, `seesDark`,
`callShades`, `fireproof`, `spellWard`, `shrugPrayer`). `deep(` is optional: it
runs right after `apply` at tier 2 and up, and may set the deep flags
(`firstStrikeEvery`, `noticePlus`, `fireproofAll`, `spellWardAll`, or a number
for `shrugPotion` and `shrugPrayer`: that many a phase). Without one, the
adaptation is no deeper at tier 2. `apply` and `deep` also run on a stand-in
`{ hp, maxHp, memory }` when the Remnants' cantor tells the Warden's health
tonight (`game.wardenHpTonight()`, which counts the tier and the deeds too), so
change only the warden they are given. To give your own calling an adaptation, add an
entry from your mod's setup:

```js
// mods/tinker.js: a calling, and what the Warden learns from it.
import { WARDEN_ADAPT } from '../src/data/warden-memory.js';

export default {
  name: 'Tinker',
  setup(api) {
    api.addCalling({ id: 'tinker', name: 'Tinker', unlock: null, desc: 'Good with springs.',
      setup(game, give) { game.player.equip.weapon = give('dagger').id; } });
    WARDEN_ADAPT.tinker = {
      line: 'It remembers a tinker',
      who: 'a tinker',
      // It has learnt to keep its distance: more armour, and a little less health.
      apply(game, m) { m.memory.armour = 3; m.maxHp -= 10; m.hp -= 10; },
      // At tier 2: more armour still.
      deep(game, m) { m.memory.armour += 2; },
    };
  },
};
```

Test it without winning by hand: make a chronicle with
`wardenMemory: ['tinker']` and start a run with it (`newRun(seed, build, { chronicle })`),
then `enterLevel(15)`. For tier 2, give the build `tier: 2` and the chronicle
`wardenTier: { open: 2, best: 0 }`.

### The Warden's long memory: tiers

After a win the character sheet offers tiers (`src/tiers.js`, numbers and words
in `src/data/warden-tiers.js`, wiring in `src/packs/warden-tiers.js`). They are
cumulative, and each scores `TIER.scoreStep` (10%) more a tier (`summary().score`,
before an ending's own multiplier; the record keeps `tier`):

1. **It remembers more of you:** `TIER.extra` (2) more adaptations than tier 0
   would meet: older winners from the kept list, and `'@patience'` in any slot
   nobody fills (the pads go first, as the oldest).
2. **Its lessons run deep:** every adaptation it applies also runs its `deep`.
3. **It remembers the lamps you lit last time:** a lamp this descent relights on a
   depth the register (`chron.flags.lamps[d].lastNight === chron.night`) shows
   relit last night does not thin it: not its health, not the hall's pools, not
   starving. Emberwell's glow and the lamp line still count every lamp.

The tier is part of the build: `newRun(seed, { calling, tier }, { chronicle })`.
`validateBuild` clamps it to 0..`TIER_MAX`; the descent then clamps it to
`chron.wardenTier.open`, and today's descent and a walked road are always 0.
Run state: `s.tier` and, at tier 3, `s.tierLamps` (the depths relit last night);
both absent at tier 0, so a tier 0 descent is what it always was. The `win` event
carries `tier`, and a reducer opens the next one (`chron.wardenTier = { open,
best }`). Methods: `game.wardenTier()`, `game.wardenMemoryList()`,
`game.wardenLamps()` (the lamps that thin it) and `game.wardenIgnoredLamps()`.
A mod can change what a tier means through the two filters (`wardenMemoryMax`,
`wardenMemory`) and the `wardenWakes` event, without touching the engine.

### The Warden remembers more: deeds

Long-game feats teach the Warden too (`src/deeds.js`; data and words in
`src/data/warden-memory.js`, `WARDEN_DEED_ADAPT` and `WARDEN_DEEDS`). They are the
long-game budget's counterweight (roadmap.md): what the long game hands a veteran
is paid back in the hall. A deed comes after the callings it remembers, never in
place of one, and each adds `WARDEN_DEEDS.hp` health, up to `WARDEN_DEEDS.max` (3)
deeds:

| deed | when the Chronicle holds it | it says |
|---|---|---|
| `@city` | every one of the thirteen city lamps relit at least once (`chron.flags.lampsAll`, the register) | It remembers the city burning again, and holds the dark closer |
| `@ledger` | the Wick Ledger's top title, Ledger-sworn (`chron.ledger.finished` at least `LEDGER_DEED_AT`, 25) | It knows the name the Ledger gives you |
| `@vigil` | a kept lamp still burning (`chron.keptLamps`), on a descent that keeps lamps (`game.keptOn()`) | It remembers the lamps kept burning for you |

Deeds are derived, not stored: `wardenDeeds(chron, game)` reads the Chronicle as it
stands, so there is no Chronicle version step, and an old Chronicle with every lamp
relit meets the deed at once. The Night card tells each deed once, the first night
it holds ("The Warden will remember the city burning again."), and keeps that night
in `chron.flags.wardenDeeds = { id: night }` (after the kept lamps burn down, so a
lamp that goes out tonight is no deed). On the card the deeds learnt that night
and a winner's calling read as one line, first, so the card's four-line cap never
drops one (`foldWardenLines`; a tier opened comes second). The Remnants' cantor names
the deeds too, after the callings, as the hall will. Not on a walked road or in today's descent (the
Warden remembers nobody there, callings or deeds: the same night for everyone) or
with `game.noDeeds` (sim `--no-deeds`). The
Warden gets `m.deeds` (the ids applied), the tooltip's "It remembers" lists their
`who`, and the hall says each `line`. `WARDEN_DEEDS` is on `--tune`
(`--tune WARDEN_DEEDS.hp=20`; `hp=0` is the health of no deeds).

A deed is `{ line, who, when(chron, game), apply? }`. `when` is asked of the
Chronicle (and the descent, which is absent on the Night card); without `apply` the
deed adds `WARDEN_DEEDS.hp` health. The lamps pack adds the built-in three to each
registry with `api.addWardenDeed`, and a mod adds its own the same way, after them:

```js
export default {
  name: 'Bell ringer',
  setup(api) {
    api.addWardenDeed('@bells', {
      line: 'It has heard the bells of Bellwater',
      who: 'the bells of Bellwater',
      when: (chron) => (chron.totals.bells || 0) >= 10,
      apply(game, m) { m.memory.armour = (m.memory.armour || 0) + 1; },
    });
  },
};
```

The Night card has no registry, so it tells only the built-in deeds (and any added
to that list with `addWardenDeed(id, def)` from `src/data/warden-memory.js`). The
`wardenDeeds` filter may change a descent's list (`game.wardenDeedList()`).

## Landmarks: draw a room in ASCII

A landmark is a set piece you draw by hand: a little map in plain text, a legend
that says what each character is, and (if you like) something that happens when
the player walks into part of it. The game stamps at most one landmark on a level,
and each landmark at most once a run. The twelve that ship are in
`src/data/landmarks.js`; the code that stamps them and runs their props is
`src/landmarks.js`. This lesson builds a small one from scratch.

### 1. Draw it

Use graph paper, or just a text editor in a monospace font. Every row must be the
same width. Keep it between 7 and 15 wide and 5 to 11 tall, so it fits on most
levels. Put walls round the outside and leave at least one way in on the edge:
a door `+` or a floor `.`.

```
#########
#ш.....ш#
#...a...#
+.......+
#0.....0#
####+####
```

These characters mean the same thing on every map, so you never need to put them
in your legend:

| char | tile | char | tile |
|---|---|---|---|
| `#` | rock wall | `.` | floor |
| `+` | door | `~` | shallow water |
| `≈` | canal (swim) | `=` | bridge |
| `_` | quay | `▒` | glass (see through, can't cross) |
| `:` | rubble | `I` | pillar |
| `"` | glowcap fungus | `*` | floor lit by moss |
| `0` | oil barrel (drawn as `ö` in the game) | `ш` | brazier (light 3) |
| `⌐` | lever | `¥` | floor under a chandelier |
| `Θ` | great cask | `░` | chasm (a drop to the next depth) |
| space | leave whatever was there | | |

The props behave on their own: walk into a **barrel** to shove it one tile (never
onto an item, a set-down lantern or a lit gutterlight); any
fire next to it (a fire potion, a burning monster, burning oil) blows it up
(radius 2, 3d6, and its neighbours catch a turn later). A barrel only a
monster's fire set off (a creature burning with `m.burnNotYours`, a monster's own
fiery blow, fire marked in `lv.surfBy`) goes up as theirs: its blast hurts monsters
as `'scald'`, and the burns it leaves, the oil and grease it lights, its slick, the
torches of those it kills and the barrels it sets hissing (`lv.fuses` entries
`[x, y, turn, 1]`) are not yours either. Walk into a **brazier**
twice and it tips over the way you pushed, spilling burning coals in a line of 3.
Anything thrown, shot or zapped across a **chandelier** floor brings the
chandelier down: 4d6 to everything in the 3x3 below, and rubble.

### 2. Give it a legend

Any other character needs a legend entry. The simplest entry is a tile name (a key
of `T` in `src/tiles.js`): `{ a: 'ALTAR' }`. The long form is an object:

| field | what it does |
|---|---|
| `tile` | the tile name (default: the standard tile for that char, else floor) |
| `prop` | a prop drawn on top, with its own name and words: an id from the def's own `props`, or from `PROPS` in `src/data/landmarks.js` |
| `monster` | a monster id to put here when the level is first entered; `asleep: false` to wake it |
| `item` | an item id to leave here |
| `lit` | `true`: moss light on this cell |
| `zone` | a name; the cells are collected in `lm.zones[name]` for your handlers |
| `lair` | `true`: where a unique on this level goes to live (`game.lmLair(lm, id)`) |
| `light` | a light radius for this cell (the kiln's mouth glows) |

### 3. Add an interact

`interact` maps a character to a function `(game, x, y, lm) => boolean`. It runs
when the player walks into that cell (if it is a wall-like tile) or presses `g`
next to it or on it. Return `true` if it took the player's turn. `lm` is the
level's record of your landmark: keep your own state in `lm.state`, which is
saved with the level. `tick(game, lm)` runs every turn you are on the level,
and `arrive(game, lm)` once, the first time the level is entered.

### A complete example

```js
// mods/shrine-of-small-hours.js
export default {
  name: 'shrine-of-small-hours',
  setup(api) {
    api.addLandmark({
      id: 'small_hours', name: 'The Shrine of Small Hours', district: 'chandlers', chance: 0.5,
      map: [
        '#########',
        '#ш.....ш#',
        '#...a...#',
        '+.......+',
        '#0.....0#',
        '####+####',
      ],
      legend: { a: { tile: 'PILLAR', prop: 'handbell' } },
      // Props of your own: what is drawn on the cell, and what the tooltip says.
      props: {
        handbell: { glyph: 'δ', colour: '#ffe2a0', name: 'hand bell',
          desc: 'A little brass bell on a plinth. Walk into it and it will ring, once.' },
      },
      found: 'A tiny shrine, braziers lit, a hand bell on a plinth. Somebody still comes here.',
      interact: {
        a(game, x, y, lm) {
          if (lm.state.rung) { game.msg('The bell has said what it had to say.', 'dim'); return false; }
          lm.state.rung = true;
          game.heal(game.player, 10);
          game.msg('You ring the little bell. Your aches go quiet.', 'good');
          game.callout?.(x, y, 'DING', '#ffe2a0', 1);
          return true;
        },
      },
    });
  },
};
```

Add it to `mods/index.js` and it can turn up on any level of the Chandlers' Ward.

### 4. Test it

Run the landmark kit with your mod:

```
node tools/landmark-kit.mjs mods/shrine-of-small-hours.js --only small_hours
```

It lists any problems with your def (a ragged row, a character with no legend
entry, an interact for a character that is not on the map, no way in), then tries
your landmark on 50 levels of its district and prints how it came out on the first
one. If it finds a home on fewer than about 15 of 50, make it smaller.

For a proper test, `landmarkArena(reg, id)` from the kit builds a game with your
landmark stamped in an open hall and the player standing in it, so you can walk
into things and check what happened (see `tools/test-landmarks.mjs`):

```js
import { landmarkArena } from './landmark-kit.mjs';
const g = landmarkArena(reg, 'small_hours');
const lm = g.level.landmark;
g.player.x = lm.x + 4; g.player.y = lm.y + 3; g.player.hp = 1; g.afterMove();
g.move(0, -1);                       // walk into the bell
assert.ok(g.player.hp >= 11);
```

`checkLandmark(def)` (from `src/landmarks.js`) returns the same list of problems
the kit prints, as an array of sentences: `[]` means it is fine.

Events and filters it uses: `newRun`, `leaveLevel`, `levelStart` and `turn`
events; the `interact`, `lightSources` and `bump` filters. `bump` (value `false`,
then `x, y`) runs when the player walks into a cell, after doors and before the
wall check: return `true` if your thing used the turn, so anything you add can be
shoved, rung or kicked the same way. The pack is
`src/packs/landmarks.js`.

## Surfaces: oil, fire and smoke

A level has a second layer over its tiles: what lies on the floor. There are
four surfaces, all plain data in `src/data/surfaces.js`:

| Surface | Lasts | What it does |
|---|---|---|
| `oil` (oil slick) | 400 turns | Nothing, until a flame finds it. Then it burns longer than bare fire (`FIRE.onOil`, 6-9 turns). |
| `fire` (burning ground) | 3-5 turns | Sets alight whatever stands in it (`FIRE.burning`, 3 turns of burning), lights the oil beside it each turn, gives a little light (radius `FIRE.light`), and when it burns out leaves smoke (chance `FIRE.smoke`, 0.6). |
| `grease` (tallow grease) | for ever (`lasting: true`) | The Chandlers' Ward's old tallow (see *Tallow grease* below). Burns like oil (it is in `FLAMMABLE`) and is gone once it has burnt. |
| `smoke` | 4-7 turns | Blocks sight: yours, light (so your lantern stops at it), and a monster's aim. A creature standing in smoke is hidden from anything more than a step away, and is blind to it too. Bolts, beams and blasts still go through. |

The engine side is `src/surfaces.js`; the pack that switches it on is
`src/packs/surfaces.js` (a `'turn'` event that calls `tickSurfaces`, and a
`'lightSources'` filter for burning cells).

**Laying one.** Any mod can put a surface down and ask what is there:

```js
game.addSurface(x, y, 'oil');          // returns what lies there now ('oil'), or null if refused
game.addSurface(x, y, 'fire', 10);     // a fixed 10 turns instead of the roll
game.surfaceAt(x, y);                  // 'oil' | 'fire' | 'smoke' | 'grease' | null
game.flammable('grease');              // true: fire runs along it (FLAMMABLE)
game.clearSurface(x, y);               // water does this
game.surfaceCount('fire');             // how many cells burn now
```

Oil and fire need walkable, dry floor: water and canals refuse them (smoke still
drifts over), and so do closed doors, chasms and umbral ground. At most
`FIRE.cap` (40) cells burn at once; more fire is refused, and oil at the cap
stays oil until a cell burns out.

**The reaction table.** What happens when a surface is laid on a cell that
already holds one is a table, `REACTIONS[old][new]`, not code:

```js
export const REACTIONS = {
  none: { oil: 'oil', fire: 'fire', smoke: 'smoke', grease: 'grease' },
  oil: { oil: 'refresh', fire: 'ignite', smoke: 'keep', grease: 'grease' },
  fire: { oil: 'ignite', fire: 'refresh', smoke: 'keep', grease: 'keep' },
  smoke: { oil: 'oil', fire: 'fire', smoke: 'refresh', grease: 'grease' },
  grease: { oil: 'keep', fire: 'ignite', smoke: 'keep', grease: 'keep' },
};
```

A name lays that surface fresh; `'keep'` leaves the old one; `'refresh'` tops up
its turns; `'ignite'` turns oil or grease (or fire fed with oil) into fire that burns for
`FIRE.onOil` turns. Which surfaces fire runs along (spreading from a burning
cell, a fire splash, a burning creature, a tinderstick) is the list
`FLAMMABLE` (`['oil', 'grease']`). A surface with `lasting: true` never counts
down; it stays until something replaces it. The table is read every time a surface is laid, so a mod can
change an entry in its `setup` (say, `REACTIONS.smoke.fire = 'keep'` for smoke
that smothers flames). It changes it for every run on the page.

**Fire from elsewhere.** A `game.splash(...)` in a fire colour (a thrown oil
flask, a fireball, a scroll of kindling, a barrel going up) lights any oil it
reaches. So does anything with the `burning` status standing in oil. A thrown flask
also leaves its own 3x3 burning, and a tinderstick lights the tile it lands on
(below).

**Saving.** The layer is two arrays on the level, `lv.surf` (the code of each
cell: 0 bare, 1 oil, 2 fire, 3 smoke, 4 grease) and `lv.surfT` (turns left). They are
listed in `LAYERS` (`src/mapgen.js`), so `packLevel` run-length encodes them
with the tiles, and a kept level carries them. `lv.surfTurn` remembers when they
last ticked: come back to a level later and it has burnt out in the meantime.
A third, `lv.surfBy`, is made only while a fire a monster set is burning
(1 on its cells; see [Tells](#tells)); a save without it simply has none.
All three are dropped when the last surface goes. Adding the first two moved
`SAVE_VERSION` to 7. A mod that adds its own per-cell layer does the same:
`LAYERS.push('myLayer')` at load time, small integers only.

**Effects and sounds.** Oil catching pushes `{ t: 'ignite', x, y, cells }` and
fire burning out to smoke pushes `{ t: 'smoke', x, y, cells }`, once a turn each;
both are in `FX_SOUNDS`. The log line ("The oil catches." / "The grease
catches, and the fire runs across it.") is said once for a fire you can see,
not every turn it spreads: `s.igniteSaid` holds the turn it was last said, and
it is said again only after three quiet turns (the effect and its sound still
come every turn). The Lore of Ruin entries `ignition` (oil catching in
sight) and `smoke` (smoke in sight) are found here.

**Worked example: a lantern-breaker.** A monster that leaves a slick where it
dies, and the slick catches if it died burning:

```js
export default {
  name: 'oilskin',
  setup(api) {
    api.addMonster({ id: 'oilskin', name: 'oilskin', glyph: 'o', colour: '#c8a050', hp: 12, atk: '1d6',
      armour: 1, acc: 50, dodge: 5, speed: 100, xp: 9, depth: [2, 8], freq: 3, desc: 'A sack of lamp oil with ideas.' });
    api.on('kill', (game, m) => {
      if (m.type !== 'oilskin') return;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) game.addSurface(m.x + dx, m.y + dy, 'oil');
      if (m.status.burning) game.addSurface(m.x, m.y, 'fire');
    });
  },
};
```

To test it, lay a surface and wait: `game.wait()` ticks the layer once
(`tools/test-surfaces.mjs` has an open hall to try things in).

### Tallow grease (the Chandlers' Ward)

A district with `hazard: 'tallow'` (the Chandlers' Ward) has grease on its
floors. The surfaces pack listens for `'levelStart'` and calls
`game.tallowArrive(info)`: on the first arrival on such a level (not a revisit,
and only once: `lv.greased` is set, a plain flag saved with the level) it calls
`game.layGrease()`, which lays `GREASE.patches` blobs on room floors (the ward's
building shells, square and yard; any floor on its caves levels), each `r` cells
round its centre (the centre always, the rest each with chance `fill`), none
within `clear` steps of `lv.start` or either stairs. When the handlers are done,
`enterLevel` calls `game.greaseLanded(x, y)`, which clears any grease within
`clear` steps of where you came in (after a fall or a scroll of recall), so the
level is laid the same however you arrive. It also listens for
`'kill'` and calls `game.tallowDeath(m, source)`: a monster with `tallow: true` dying on
such a level, on oil or grease or right beside it, drops its torch in with
chance `torch`. The cell under it (or the first flammable one beside it) catches;
the log says so if you can see it, the effect `{ t: 'torch', x, y, cells }`
sounds (`FX_SOUNDS.torch`) before the usual `'ignite'`, and the Lore of Ruin
entry `tallow` is found. The fire is whose the death was: a monster struck down
by another monster (`source` set and not you) drops a fire that is not yours,
and so does one a monster's fire burnt to death (`m.burnNotYours`, no `source`).
One you strike down, or one the world kills unmarked (a vent's blast, the cold), drops yours.

| Name | Default | What it is |
|---|---|---|
| `GREASE` | `{ patches: [3, 6], r: [1, 2], fill: 0.7, clear: 6, torch: 0.5 }` | See above. About 40 cells of grease a level. |

Teaching: the `grease` hint (grease and a goblin in view), a line on the City
help tab, the What's new districts line, the tooltip text. The bot ignores grease
(it walks over it and steps out of fire as before; `tools/test-ward.mjs` plays
it through depths 3-5). No `SAVE_VERSION` bump: grease is a new code in the
`lv.surf` layer that version 7 already saves, and `lv.greased` is set once and
never changes; a version 7 save from before simply has no grease.

A mod can grease its own district (`hazard: 'tallow'` on its entry), give a
monster a torch (`tallow: true`), or make grease burn longer or spread less by
changing `GREASE` or `FIRE` in its `setup`.

### The player's side: spill, tinderstick, flask, lightning in water

The numbers are in `src/data/surfaces.js` (and on `--tune`):

| Name | Default | What it is |
|---|---|---|
| `SPILL` | `{ oil: 60, tiles: 2 }` | Key `p` (`game.spillOil()`, takes a turn through `game.act`, so monsters move and it cannot be repeated in one turn; a refusal costs no time): `oil` from the lantern makes `tiles` cells of oil, yours first, then the cell beside you nearest the closest monster you can see (the first open one with nothing in sight). Cells already oil, grease or fire are skipped (anything in `FLAMMABLE`, plus fire); each cell costs `oil / tiles`. Refused (nothing spent) in Emberwell, with the lantern set down, while you burn, with too little oil, or with nowhere dry. Returns the cells laid. |
| `FLASK` | `{ r: 1, turns: [3, 4] }` | A thrown flask of oil: its burst is unchanged (2d4 fire and 3 turns of burning on the 3x3, in `src/data/items.js`), then `game.flaskFire(x, y)` sets every cell of the square that a blast reaches burning for `turns` (oil there burns its own `FIRE.onOil`). |
| `TINDER` | `{ bare: 2 }` | A tinderstick (item `tinder`, a stacking `tool`) calls `game.lightTile(x, y)` where it lands: oil catches, bare floor burns `bare` turns, water puts it out with a hiss. |
| `CONDUCT` | `{ reach: 6, frac: 0.5 }` | Lightning in water: see below. |

**Lightning in water.** Any `game.damage(target, n, 'lightning', source)` to a
creature standing in water (`WET_TILES`) runs through the water joined to it, up
to `reach` steps (8 ways), and hurts every other creature standing in that water,
you included, for `frac` of `n`. A creature takes it at most once a turn, and
conducted damage does not conduct again. `game.conductCells(x, y)` gives the
water it would reach (a Set of cell indices, or null on dry ground) and
`game.shockReachesYou(targets)` says whether lightning at any of them would come
back to you; the zap preview warns with it for an item with `shock: true`, and
the bot will not zap or read one then. A mod's own lightning conducts as long as
it deals damage of kind `'lightning'`.

New effects: `{ t: 'spill', x, y, cells }` and `{ t: 'conduct', x, y, cells }`
(only the water you can see), with the sounds `spill` and `conduct`. The Lore of
Ruin entries `spill` (your first spill) and `conduction` (lightning running
through water you can see, and hurting something) are found here.

**The bot** (`tools/sim.mjs`) steps out of fire first thing (`leaveFire`), paths
round burning cells when there is another way, and waits for a monster to come
through fire rather than walk in after it. The player's auto-explore and travel
go round fire the same way, and a step into fire is warned once, like a trap. It
still throws flasks of oil as before (now leaving their 3x3 burning), holds a
shock wand or a storm scroll when the lightning would come back through its
water (`notes.shockHeld`), and ignores spilling and tindersticks.

## Weapon arts: shove and hook

A weapon can do more than hit. Its `art` field (in `src/data/items.js`) names
what, and `src/arts.js` does it on the `hit` event (wired up in
`src/packs/arts.js`), after the blow has landed. Three weapons have one:

| Weapon | `art` | What it does |
|---|---|---|
| mace | `{ kind: 'shove', chance: 0.35 }` | 35% of the blows that do damage knock the foe one step straight back. |
| great hammer | `{ kind: 'shove', chance: 0.6 }` | The same, 60% of the time. |
| lamphook | `{ kind: 'hook' }` | Reaches two tiles with `v`; a hit there pulls the foe one step closer. |

**Shove** (`game.shove(m, dx, dy)`, returns what happened). What lies behind the
foe decides the rest:

| Behind it | Result | Lore |
|---|---|---|
| a wall, a closed door, or anything you cannot walk on | `SHOVE.wall` damage (`'slammed'`); a brazier also sets it burning | Slammed |
| another monster | both take `SHOVE.collide` (`'collided'`); neither moves | Collided |
| a chasm | it steps in and takes the normal one-depth fall, `game.fallTo(m, 'shove')` (`'dropped'`): it turns up on the next depth with its wounds, and gives no experience | Dropped |
| burning ground | it moves in and catches (`FIRE.burning` turns) | |
| oil | it moves in and slides `SHOVE.slide` steps further the same way | |
| open floor | it moves back a step (`'moved'`) | |
| ground it will not stand on (water it cannot swim) | it keeps its feet (`'held'`) | |

A boss, or a monster with `steady: true`, does not budge (`'steady'`). Damage
from a shove counts as yours (it gives experience if it kills).

**Hook.** `game.hookReach()` is how far the wielded weapon reaches (0 without a
hook). `game.hookPath(x, y)` returns `{ path, target }` when a visible monster
two tiles off (up to the reach) can be struck over open, empty, see-through
ground, or `{ path, why }` saying why not. `game.hookPath(x, y, true)` is the
aim's view: only a creature the player knows of (`aimKnows`) stands in the way.
`game.hookAt(x, y)` refuses for free only by that view; a creature the player
did not know of in the way takes the turn (a mimic in disguise is unmasked).
Otherwise it strikes (a normal melee blow, a turn) and, on a hit, `game.hookPull(m)` drags the foe one step
towards you, into the cell between: if that cell is burning, it catches. In the
game, `v` (shoot) aims the hook when you wield one and no launcher.

The numbers are in `src/data/arts.js`, on `--tune`:

| Name | Default | What it is |
|---|---|---|
| `SHOVE` | `{ wall: '2d4', collide: '1d6', slide: 1 }` | Slam damage, collision damage (each), extra steps on oil. |
| `HOOK` | `{ reach: 2 }` | Default reach of a hook (a weapon's `art.reach` overrides it). |

A mod can give any weapon an art:

```js
export default {
  name: 'mighty-club',
  setup(api) {
    api.addItem({ id: 'club', kind: 'weapon', name: 'knotted club', glyph: ')', colour: '#a08060',
      dmg: '1d7', acc: 0, depth: [1, 6], freq: 3, art: { kind: 'shove', chance: 0.25 },
      desc: 'A root with ideas.' });
  },
};
```

The text on the pack panel, the shop and the tooltip comes from `ARTS[kind].text`
(`game.artText(def)`), so a new weapon explains itself. New effects:
`{ t: 'shove', kind: 'knock' | 'slam' | 'collide' | 'drop', x, y }` and
`{ t: 'hook', x, y, from }`, with the sounds `shove` and `hook`. Two once-only
hints (`shove`, `hook`) come up the first time you wield such a weapon below.

**The bot** (`tools/sim.mjs`) fights with whatever weapon scores best, so a mace
or a hammer shoves for it as for you. With a lamphook it hooks a monster two
tiles off instead of waiting for it (`notes.hooked`). It does not try to fight
with a wall or a chasm behind its foe.

## Arms with a gift

Weapons and armour can do something besides their dice and their armour: set a
foe alight, chill it, dazzle it, sear a shadow, feed your lantern, strike harder
from the dark, bite back at what hits you, or turn aside fire. Each is a **worn
field** (like `light` or `dodge`), so it may sit on an item definition, on an
affix (`api.addAffix`) or on a mod's ring, and the values on everything you wear
add up (`game.wornSum(field)`; dice and objects are gathered with
`game.wornAll(field)`). The engine is `src/arms.js`, its numbers and log lines
`src/data/arms.js` (`ARMS`, `ARMS_TEXT`, `ARMS_FIELDS`), wired to the `hit`
event by `src/packs/arms.js`.

| Field | On | What it does |
|---|---|---|
| `burn: 0.25` | a blow of yours that lands (melee) | that chance the foe catches fire (`FIRE.burning` turns) |
| `chill: 0.25` | a blow that lands | that chance of `ARMS.chill` cold damage and `ARMS.chillSlow` turns slowed (`game.chillMonster`; a boss is not slowed) |
| `dazzle: 0.25` | a blow that lands | that chance it is dazzled as a Flash would dazzle it (`game.dazzleBy(m, words)`, `flashDaze`: never the blind or `noDazzle`) |
| `dawnBane: '2d6'` | a blow that lands on a shy or shadow thing (`flashBurns`) | that much more light damage; two worn banes roll twice |
| `oilDrink: 12` | a blow that kills | that much oil back into your lantern, never past full |
| `ambush: 1` | striking from the dark | added to `AMBUSH_MULT` (2), so 3 times the damage |
| `thorns: 4` | something hits you hand to hand (beside you) | it takes 1 to the sum back, as your damage |
| `resist: { fire: 0.5, burning: 0.5 }` | any damage of that kind to you | that share less. Combined with the ancestry's own `resist` as 1 - (1-a)(1-b), at most `ARMS.resistCap` (0.75): `game.resistOf(kind)` |

Ammunition with `dazzle: true` (the glass-tipped arrow) dazzles what a shot
hits. Any other worn field on a weapon or armour works as a trade-off: the
ferryman's pole carries `dodge: 6`, the spire longbow `dodge: -5`, the kiln-blade
`oilSave: -0.2`, the tolling maul `notice: 2`. The downsides show in the pack,
the shop and the tooltip by themselves (`game.gearNotes`); write the upsides in
`desc`. An affix's upsides are worded from `FIELD_WORDS` in `src/data/affixes.js`.

```js
api.addItem({ id: 'emberfork', kind: 'weapon', name: 'ember fork', glyph: '/', colour: '#ff9a3a', value: 150,
  dmg: '2d3', acc: 4, burn: 0.2, chill: 0.2, light: -1, depth: [4, 12], freq: 2,
  desc: 'Two tines, one hot, one frosted. A fifth of the blows that land set the foe alight, a fifth bite with cold. Your lantern shines 1 tile shorter.' });
api.addAffix({ id: 'spiked', name: 'spiked', kinds: ['armour'], tone: 'good', freq: 2, value: 1.2, thorns: 3 });
```

New effects, each with a sound: `brand` (a blow sets a foe alight; the `ignite`
sound), `rime` (frost; `freeze`), `drink` (oil back; `kilnOil`), `glint` (light
off a blade, a thurible or an arrow; its own `glint` recipe) and `barb` (barbs
biting; its own `barb` recipe). The hint `arms` comes up the first time you carry
such a piece. The bot (`tools/sim.mjs`) scores the gifts and the downsides
(`Bot.affixScore`, which now also reads an item definition's extras) and wears
what scores best; it still never wields a launcher.

## Rings, charms and lenses with a stranger gift

The variety sweep's fifth piece: ten rings, eight charms (amulets, talismans and
tokens) and six lenses. Data in `src/data/charms.js` (`JEWELS`, the numbers
`CHARMS`, the log lines `CHARMS_TEXT`) and `src/data/lenses.js`; the hooks in
`src/charms.js` (mixed into the game); the wiring in `src/packs/charms.js`.
Every ring and charm here is found below (`freq` 1) and sold at the Banked Forge,
except the drowned oath ring; like any jewel found below, they come untried and
may be cursed. The lenses are on Pellam's shelf, never found below.

Most are plain worn fields that already add up over what you wear (`resist`,
`thorns`, `chill`, `dazzle`, `oilDrink`, `accMod`, `dmgBonus`, `regen`, `stealth`,
`notice`, `ambush`, `light`, `poisonImmune`). New worn fields:

| Field | Meaning |
|---|---|
| `crit` | Added to the chance a blow of yours is a critical hit (double damage). `stats().crit` (never below 0). |
| `fireTurns` | Turns added whenever a monster catches fire (`addStatus(m, 'burning', n)`), as the Sapper's Kindler does. |

Flags a hook acts on (`CHARM_FLAGS`), each read with `game.wornWith(flag)` (the
first worn item whose definition has it, or null):

| Flag | Item | What it does |
|---|---|---|
| `deathWard` | ferryman's token | When any damage (a blow, flames, poison, a trap, your own fire) leaves you at 0 health, `damage()` calls `game.ferryRescue()`: you are left on `CHARMS.ferryHeal` (a third) of your health, burning and poison are washed off, and the token is gone (out of the pack and the slot). Fx `ferry`, callout TURNED BACK, Lore `ferried`. Works on the Dawn Road too. |
| `smokeWard` | soot-cat talisman | A blow from a monster that leaves you standing under `CHARMS.sootAt` of your health: smoke on the 3 by 3 round you for `CHARMS.sootTurns`, then `CHARMS.sootRest` turns before it can again (`game.charmHurt`, called by `damage()`). |
| `lastLight` | last-light amulet | Your lantern in hand is dry below ground: it pours in `CHARMS.lastOil` oil, then `CHARMS.lastRest` turns to fill again (`game.charmTurn`, on 'turn'). Fx `relight`, Lore `relit`. |
| `lampKeeper` | lamplighter's amulet | Every city lamp you light gives `CHARMS.lampOil` oil ('lampLit', `game.charmLamp`); inside a lit lamp's ring you heal `CHARMS.lampRegen` times as fast (`game.lampRegen`, in `stats()`). |
| `swimmer` | drowned man's amulet | In a canal no oil slips from your pack and you heal as on land (`src/waterways.js`). You still cannot rest in the water. |
| `clings` | drowned oath ring | Always cursed when found (`rollGear`: cursed, no affix). Never sold (the Forge's `gear` shelf skips it, since a shop's goods come uncursed). |

A charm with a rest keeps it on the item (`it.ready`, the turn it is ready again,
and `it.waiting` while it is not), so it saves with the item (an heirloom leaves
both behind: the next delver's charm starts ready); its `label` shows
"(sooting)" or "(filling)" in the pack, and the log says when it is ready again.

**A charm of your own** that uses a flag:

```js
api.addItem({ id: 'token_oarlock', kind: 'charm', name: 'oarlock token', glyph: '"', colour: '#8aa0a8', value: 300,
  swimmer: true, dodge: -4, depth: [4, 15], freq: 1,
  desc: 'A bent oarlock on a cord. In the canals no oil slips from your pack and you heal as you swim; -4 dodge.' });
```

**What you hear.** Putting a charm on or taking it off pushes a `charm` fx (its
own recipe, a run of small links, lower when it comes off). `ferry` has its own
recipe; `relight` plays the lantern's `kindle`; the soot-cat's smoke, the cinder
lens and the burning-glass reuse `smoke`, `ignite` and `brand`.

**The bot** ranks every new ring and charm in `CHARM_PRIORITY` (`tools/sim.mjs`)
and never puts on a ring that clings while it is still cursed. It fits a lens it
carries if it ranks above the one worn (`LENS_PRIORITY`), but still buys only
the verdant lens (`BOT_LENS`).

## Ice: frozen water

The gloom drake's breath is a tell with `effect: 'freeze'` (`src/data/tells.js`).
When it lands, `src/tells.js` emits `'freeze'(cells, turns)` with the water and
canal cells it crossed and `FREEZE_TURNS` (10). The ice pack
(`src/packs/ice.js`) answers with `game.freezeWater(cells, turns)` and ticks the
ice on every `'turn'`. The engine is `src/ice.js`; the numbers are in
`src/data/ice.js`.

A frozen cell becomes tile `T.ICE` (35), which anything can walk on, swimmer or
not. The level remembers what was under it in two layers saved with the level
(`LAYERS` in `src/mapgen.js`): `lv.ice[i]` holds the tile under the ice
(`T.WATER` or `T.CANAL`, 0 for none) and `lv.iceT[i]` holds the turns left. Like
the surface layers, they are made on first use and dropped once the last ice is
gone. `lv.iceTurn` lets a kept level thaw while you are away.

| Name | Default | What it is |
|---|---|---|
| `FREEZE_TURNS` | `10` (in `src/data/tells.js`, fixed) | How long the breath's ice lasts. A mod that emits `'freeze'` itself passes its own `turns`. |
| `ICE.chill` | `'1d6'` | Cold damage to anything swimming in a canal cell when it freezes. |
| `ICE.push` | `2` | How far (in steps over walkable ground) the ice can force that swimmer out. With nothing free that near, it is left standing on the ice. |
| `ICE.thin` | `3` | Its last turns: cracks show, and travel and auto-explore keep off thin ice over a canal when there is another way. |
| `FREEZABLE` | `['WATER', 'CANAL']` | Tile names that freeze. |

`ICE` is on `--tune` (`--tune ICE.push=1`).

**What happens.**

- Freezing: cells that are not in `FREEZABLE` are skipped, and ice already
  there has its turns topped up. You see a `{ t: 'freeze', x, y, cells }` effect
  (sound `freeze`) and a log line, but only for cells you can see. The first
  time, you find the Lore entry `frozen` ("Frozen water"). Anything swimming in a
  canal cell that froze, you included, takes `ICE.chill` cold and is forced out
  (`game.iceForceOut(m, yours)`, `game.iceExit(m)`; the cold is your blow, and
  its kill yours, when your rimestaff or scroll of hoarfrost froze it, `what`
  `'rime'` or `'frost'`). Standing in shallow water is not
  swimming, so only the canal does this.
- Thawing: each turn `game.tickIce()` counts down, and at 0
  `game.thawCells(list, why)` puts the old tile back. You see
  `{ t: 'thaw', x, y, cells, melt }` (sound `thaw`). If you stand on ice over a
  canal when it goes, you go into the water. A monster that cannot swim
  scrambles out to the nearest free cell if one is near.
- Fire melts ice: a fire-coloured `splash` (an oil flask, a fireball, a barrel)
  thaws the ice it reaches (`game.meltArea(x, y, r)`), and so does a tinderstick
  landing on ice.
- Ice takes smoke but no oil and no fire (`COLD_TILES` in
  `src/data/surfaces.js`), and it carries no lightning: it is not in
  `WET_TILES`.

**Reading it.** `game.iceAt(x, y)` gives the turns left (0 for none).
`game.iceUnder(x, y)` gives the tile underneath (0 for none).
`game.thinIce(i)` says whether cell index `i` is thin ice over a canal.
`game.iceLook(x, y)` gives `{ under, turns, thin, canal }`, which the tile tooltip
uses.

**A worked mod: a cold vent.** Any mod can freeze water. In this one, a gas
vent you set off also freezes the water within two steps of it, for six turns:

```js
export default {
  name: 'cold-vent',
  setup(api) {
    api.on('trap', (g, tr) => {
      if (tr.kind !== 'gas') return;
      const cells = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) cells.push([tr.x + dx, tr.y + dy]);
      g.freezeWater(cells, 6); // only the water among them freezes; the rest is skipped
    });
  },
};
```

A mod can also emit the event itself, `g.emit('freeze', cells, turns)`, so that
any other listener hears it too.

**Teaching.** There is a once-only `ice` hint the first time you see ice, a
sentence on the City help tab, the tells line in What's new, the tooltip line,
and the Lore entry.

**The bot** (`tools/sim.mjs`). When it stands on canal ice with two turns or
fewer left, it walks to the nearest dry cell that is not ice (`leaveIce`,
`notes.leftIce`). Its own pathing keeps off canal ice while it is keeping out of
the water (`avoidWater`), keeps off thin ice always, and allows ice only when it
is already standing on some. `notes.iceSteps` counts its steps on canal ice, and
`notes.dunked` counts the times a thaw dropped it into the water anyway. Drakes
live at depths 12-15 and the canals are at 6-8, so in ordinary runs the bot
mostly meets frozen puddles of shallow water.

## The Wickworks: bellows vents and lamp kilns

Depths 9-10 are the Wickworks, an old lamp foundry. The map is
`src/gen/wickworks.js` (registered as `wickworks` by the works pack,
`src/packs/works.js`, with `api.addGenerator`, the same call a mod uses). What
the foundry does is `src/works.js`, mixed into `Game.prototype`, and the numbers
are `WORKS` in `src/data/works.js`. The words are in `WORKS_WORDS`.

**The map.** One long hall runs across the level. Workshops are packed along
both sides, each with a door onto the hall or through to a neighbour.
Workshops that cannot be reached are left as rock. A walled casting floor
(`WORKS.casting`, 19x10, with a gate three wide) sits above or below the hall.
It goes on `lv.rooms` with `keep: true` and `casting: true`, so the Great Kiln
and the Bellows Gallery have room to stand there. The hall itself is not on
`lv.rooms`, so special rooms never carve into it. One or two stretches of chasm
cross the hall from wall to wall, and catwalks span them. Lines of bellows vents
cross it too, and lamp kilns are set in its walls. Baffles break up its sight
lines: wall stubs every 8-12 tiles, from the top and bottom walls in turn, each
leaving a gap of three rows at the far wall (a side pillar standing in it is
taken out), so the hall zigzags. They keep a
tile clear of vent lines, chasms and the casting gate and never stand in front
of a door; between two of them there may be a 2x2 block of pillars mid-hall.
Before them the longest clear line along a row of the hall was the whole hall
(62-66 tiles); now it is under half of it on a typical level. The generator honours the
district's `cavesChance` (now and then the Wickworks is still caves). It checks
that the level is still one piece when the chasm is treated as rock, so you
never need to jump to get anywhere.

| Tile | Id | What it is |
|---|---|---|
| `T.CATWALK` | 36 | An iron walkway over the chasm. Walk and see. |
| `T.KILN` | 37 | A lamp kiln with oil in its trough. It blocks both walking and sight. |
| `T.KILN_COLD` | 38 | A drawn kiln: its oil is gone. |
| `T.GRATE` | 39 | A bellows vent. You can walk on it, until it blasts. |

`lv.works` holds the layout as plain data saved with the level:

```js
{ hall: { x, y, w, h },
  casting: { x, y, w, h, gate: [[x, y], ...] },
  chasms: [{ x0, x1, y0, y1, catwalks: [y, ...] }],
  runs:   [{ x, cells: [[x, y], ...], period, phase }],   // vent lines
  kilns:  [[x, y], ...],
  baffles: [{ x, top, len }, ...] }   // wall stubs: column, from the top wall?, length
```

| Name | Default | What it is |
|---|---|---|
| `WORKS.period` | `[7, 10]` | Turns between one vent line's blasts (rolled per line). |
| `WORKS.warn` | `2` | Turns a line glows (and wheezes) before it blasts. |
| `WORKS.blast` | `{ dice: '3d6', burning: 3 }` | Fire damage to whatever stands on the line, and turns of burning after. |
| `WORKS.kilnOil` | `190` | Oil a kiln gives (times the `oilGain` trait, and never more than your lantern holds). |
| `WORKS.runs`, `chasms`, `catwalks`, `kilns` | ranges | How many of each a level gets. |
| `WORKS.baffle` | `{ every: [8, 12], gap: 3, block: 0.5 }` | Baffles: tiles from one to the next, rows left open at the far wall, and the chance of a pillar block between two. A first `every` of 0 means none. |

`WORKS` is on `--tune` (`--tune WORKS.kilnOil=100`; `--tune WORKS.baffle.every.0=0` leaves the baffles out).

**The beat.** Each line blasts at the start of the turn when
`(turn - phase)` is a whole number of periods. `game.blastIn(run, turn)` gives
the turns until the next blast (0 means this turn). `game.ventDue(x, y)` gives
that count for the grate at (x, y): 1 means it blasts at the start of your next
turn, and `null` means the cell is not a grate. Other readers:

- `game.ventCharged(x, y, within)` says whether the grate is glowing.
- `game.ventDanger(within)` gives a `Set` of the cell indices of every line due
  within that many turns.
- `game.ventLook(x, y)` gives `{ due, period, charged }`, which the tooltip
  uses.

The beat comes from the turn count and `lv.works`, so nothing about it needs
saving. A kept level keeps the same beat.

The works pack wires the foundry in through the shared hooks:

- `'turn'` calls `game.worksTurn()`:
  - A line with `WORKS.warn` turns to go draws breath (fx `bellowsDraw`).
  - A line that is due blasts (`game.ventBlast(run)`, fx `bellows`). It damages
    you or any monster on its grates, sets them burning, and lights any oil or
    grease lying there.
  - Both effects and their log lines happen only when you can see the line.
    The first draw and the first blast each explain themselves once.
- A `'walkable'` filter with `tiles = [T.GRATE]` makes monsters refuse a
  charged grate. A monster may still stand on the grate it already occupies.
  While a level is being made (`game.onLevelStream`) no monster is placed on a
  grate at all, charged or not, so the level does not depend on the turn you arrive.
  Only grates reach the filter, so other path searches keep their fast path.
  (If a mod's filter has no tile list, every cell reaches it; it answers for
  grates alone, so the level is the same.)
- You are warned once before stepping onto a grate that is due next turn. The
  step costs no time, the same as a known trap: move again to go.
- Travel and auto-explore (`stepAlong`) wait a turn instead of stepping onto
  such a grate.
- `pathTo` avoids grates that are due next turn, but only those beside you (the
  one step a blast can catch). A grate further off has blasted before you reach
  it, and dodging it sent auto-explore back and forth on the vent's beat.

**Kilns.** A `'bump'` filter makes walking into a lamp kiln draw its oil
(`game.drawKiln(x, y)`). An `'interact'` filter does the same for `g` beside
one. A draw takes a turn and gives `game.kilnGain()` oil. Then:

- The kiln becomes `T.KILN_COLD`, a tile change saved with the level.
- You see fx `kilnOil` and a callout, and `s.kilnsDrawn` counts the draws.

A full lantern (a gain under 20), a drawn kiln or having no lantern costs no
turn and says why.

**Sounds and drawing.** The three new fx are `bellowsDraw`, `bellows` and
`kilnOil`; each has a recipe of the same name in `src/data/sounds.js`.
`src/render-works.js` draws the glow and a turns-left digit on charged grates,
and a warm glow on kilns that still hold oil.

**Chasms elsewhere.** The foundry made the chasm common, which led to three
general changes:

- `addTraps` never places a trap beside a chasm.
- The `pathTo` fallback never paths through a chasm.
- A landmark's tunnel (`tunnelOut` in `src/landmarks.js`) never ends on chasm,
  so a stamped Great Kiln or Bellows Gallery is never cut off.

**Saving.** There is no `SAVE_VERSION` bump:

- `lv.works` is plain data fixed when the level is made (an old save simply
  lacks it).
- Drawn kilns are ordinary tile changes.
- The beat is worked out from the turn count.

`tools/test-works.mjs` round-trips a foundry level, its drawn kilns and its
beat. An every-step save/load case in `test-smoke.mjs` saves a vent line
mid-blast.

**The bot** (`tools/sim.mjs`):

- It treats grates due within one turn as a tell to step out of (`dangerCells`).
- Its route search times each grate against the step it would arrive on, and
  skips the step if the grate would blast on or next to that turn.
- It draws a kiln it has seen once it would gain at least 100 oil
  (`notes.kilnsDrawn`).
- As everywhere, it treats chasms as walls.

## Rootward: root walls, hanging roots and regrowth

Depths 13-14 are Rootward, where the city is mostly root. The map is
`src/gen/rootward.js` (registered as `rootward` by the roots pack,
`src/packs/roots.js`, with `api.addGenerator`, the same call a mod uses). What
the roots do is `src/roots.js`, mixed into `Game.prototype`, and the numbers are
`ROOTS` in `src/data/roots.js`. The words are in `ROOT_WORDS`.

**The map.** The bones are the old caves or rooms and corridors: the
generator rolls the district's `cavesChance` (0.7) and calls `ctx.cavesLevel` or
`ctx.roomsLevel`, so `lv.kind` stays `'caves'` or `'rooms'`. The roots are laid
over them:

- **Root walls** (`T.ROOTS`) plug passages, floor with rock on two opposite
  sides. A plug is kept only if `ctx.connected(lv)` still holds with it in place.
  Root walls are not walkable, so **every floor tile can be reached without
  burning anything**. Burning is a shortcut, never the only way.
- **Root masses** grow out of rock faces (never into the floor), now and then
  one cell deeper. Burn one and you get an alcove, or a new way through where
  the rock was thin.
- **Thickets** of root wall stand on open cave floor, like pillars that burn.
  Each one is also checked with `ctx.connected`.
- **Hanging roots** (`T.HANGING_ROOTS`) hang in curtains across passages and in
  clumps over open floor. You can walk through them, but not see through them.
- **Hollows** are small rooms (`ROOTS.hollowW` x `hollowH`) dug into solid
  rock, at least `ROOTS.hollowFar` steps from the start, each joined by a neck one
  to three cells long. They need a block of solid rock (the hollow plus a ring of
  rock round it) within a short neck of the floor, which the rooms layout has
  and the caves layout almost never does: measured over 120 levels on depths
  13-14, every rooms level had one or two hollows, and at most 1 cave level in
  about 90 had any. With `cavesChance` 0.7, about a quarter of Rootward levels have hollows. Their floor is `T.ROOT_BED`, not `T.FLOOR`, so nothing
  generated afterwards lands in them: stairs, monsters, loot and traps all look
  for `T.FLOOR`. (If a landmark or special room is stamped over a hollow, the
  hollow is no longer intact and is simply not sealed.)

`lv.rootward` holds the hollows as plain data saved with the level:

```js
{ hollows: [{ x, y, w, h, neck: [[x, y], ...], sealed, open }],
  plugs,        // how many passages got a root wall
  sealedAt }    // set when the hollows were sealed (first arrival)
```

| Tile | Id | What it is |
|---|---|---|
| `T.ROOTS` | 43 | A root wall. It blocks walking and sight, and it burns. |
| `T.HANGING_ROOTS` | 44 | Hanging roots. You can walk through them but not see through them, and they burn. |
| `T.ROOT_ASH` | 45 | Burnt roots: floor that grows back. |
| `T.ROOT_BED` | 46 | A hollow's root-matted floor. |

**Sealing the hollows.** On the first arrival (`'levelStart'`, not a revisit),
`game.sealHollows()` turns each intact hollow's neck into root wall. It does
this only if nothing but the hollows is then cut off from where you stand (a
`distanceMap` check). Then it moves any monster inside the hollow or standing
in its neck to the nearest free cell still joined to where you stand (searched
in rings from the neck's mouth, no dice; with nowhere to go it is taken off the
level rather than shut in or left inside the root wall; `game.outsideSeal`), puts
`ROOTS.hollowLoot` items inside (`game.rollLoot(depth + 1)`), and marks the
hollow's cells unseen. If the check fails, the neck gets hanging roots instead
and the hollow is just a dead end. The reachability checks in `tools/test.mjs`
skip `T.ROOT_BED` for this reason.

**Burning.** Root cells burn through the surface layer (see *Surfaces*):

- `game.burnRoot(x, y, turns)` turns a root cell into `T.ROOT_ASH` and lays fire
  on it (`ROOTS.burn` turns), so the fire walks on into the rest of the mass. It
  respects the fire cap (`FIRE.cap`). It records the cell in `lv.rootBurnt` as
  `[cell index, the tile it was]`. A root inside a lit lamp's ring marks the
  ring again (`game.markRing`), so what it hid joins the lasting light. The cells caught in one turn make one `rootBurn`
  fx and one log line when you can see them.
- On `'turn'`, `game.rootsTurn()` lets every burning cell set the root cells
  beside it alight: a root wall with chance `ROOTS.catchWall` (0.35), hanging
  roots with `ROOTS.catchHanging` (1).
- The roots pack wraps `addSurface`: fire laid straight onto a root cell burns
  it at once. That covers a flask's burning oil, a fire splash, a tinderstick
  (`lightTile`) and fire spreading onto hanging roots. A fire splash reaches the
  wall it hits, because `blastReaches` lets the end cell be opaque.
- An `'interact'` filter makes `g` beside a root wall call
  `game.kindleRoot(x, y)`. It costs `ROOTS.kindleOil` (30) oil and takes a turn
  (`act`, so monsters move). With the lantern set down, or too little oil, it
  says why and costs nothing (`game.kindleRootRefusal()`).
- A `'bump'` filter makes walking into a root wall say what it is (no turn).
- A wand of digging stops at a root wall, as it does at glass.
- When the seal of a hollow burns, the hollow is marked `open` and the log says
  so once.

**Regrowth.** On `'leaveLevel'` the roots pack sets `lv.rootLeft = turn`. When
you come back (`'levelStart'` with `revisit`) after at least `ROOTS.regrow`
(150) turns, `game.regrowRoots()` turns every burnt cell back into the tile it
was, as long as the cell is clear. A cell is not clear if:

- a surface still lies on it (fire and smoke that burnt out while you were away
  do not count),
- a creature or an item is on it,
- your set-down lantern is there (`player.lantern` on this depth; it is not in
  `s.items`, so it is checked on its own), or
- you are standing there.

Root walls only ever stood where the level could do without them, so regrowth
cannot cut you off. It still checks: if the stairs or the start could not be
reached afterwards, the walls stay burnt. A hollow whose seal grew back is shut
again. You hear fx `regrow`, and the log says so after the arrival line (through
`pendingOmen`).

**Sight.** Hanging roots are `see: false`, so they block your view and light
as a wall does. The roots pack also wraps `inSight` and `noticePlayer`: a
creature standing in hanging roots is hidden from anything more than a step
away, both ways (`game.hiddenByRoots(a, b)`), just as smoke hides things.

| Name | Default | What it is |
|---|---|---|
| `ROOTS.plugs`, `faces`, `thickets`, `curtains`, `clumps`, `hollows` | ranges | How many of each a level gets. |
| `ROOTS.catchWall`, `catchHanging` | `0.35`, `1` | Chance a turn that a root beside burning ground catches. |
| `ROOTS.burn` | `[4, 6]` | Turns a root cell burns once caught. |
| `ROOTS.kindleOil` | `30` | Oil it costs to hold your lantern to a root wall. |
| `ROOTS.regrow` | `150` | Turns away before burnt roots grow back. |
| `ROOTS.hollowLoot` | `[1, 2]` | Items in each sealed hollow. |

`ROOTS` is on `--tune` (`--tune ROOTS.regrow=60`).

**Teaching.** There are two hints: `roots` (a root wall in view, key `g`) and
`hanging-roots`. There is a City help line, the What's new districts line
(`WHATS_NEW_ID` `city-maps-4`), the tiles' tooltip text, and two Lore entries
added with `api.addLore`: `root-fire` (found when you see roots catch) and
`regrowth` (found when you see roots that grew back). The fx `rootBurn` and
`regrow` each have a recipe of the same name in `src/data/sounds.js`.
`src/render.js` draws sparks and green dust for them, only on cells in sight.

**Saving.** There is no `SAVE_VERSION` bump:

- The roots are ordinary tiles.
- `lv.rootward`, `lv.rootBurnt` and `lv.rootLeft` are plain data on the level,
  which version 7 already saves whole. An old save simply lacks them, and an old
  Rootward level has no root tiles.

`tools/test-roots.mjs` round-trips a level mid-burn and a kept level through
its regrowth. An every-step save/load case in `test-smoke.mjs`
(`every-roots`) sets fire beside the roots.

**The landmarks.** The Root Throne and the Old Cistern still stand in Rootward
(they fit on at least 75% of levels when forced). The root wall's tooltip uses
the throne's own words for its roots.

**The bot** (`tools/sim.mjs`) has no new rule. It never burns roots and never
opens hollows. It routes round root walls, which is always possible, walks
through hanging roots, and steps out of fire as before. `test-roots.mjs` checks
that it gets through depths 13-14 without getting stuck.

## Inkdark: night wells and creeping ink

The dark comes back for its city. The engine is `src/inkdark.js` (a Game
mixin), the numbers and words `src/data/inkdark.js`, the wiring
`src/packs/inkdark.js`, the drawing `src/render-inkdark.js`.

**Night wells.** On your first arrival on a level of depth `INK.depth` (4-14)
one night well (`T.NIGHT_WELL`, tile 47: `walk: false`, `see: true`, glyph
`◍`) is set on the floor farthest from both stairs, and a second one at least
`INK.wellGap` away `INK.secondWell` of the time. A well only goes where all
eight cells round it can be walked, so it never cuts a way off. Placement and
spreading draw from the level's own rng (`lv.inkRng`, seeded from the run seed
and the depth), never `game.rng`, so the rest of the level plays out the same.

**The ink.** `lv.inkTurns` counts turns you spend on the level. After
`game.leakTurns(depth)` (`INK.leakAt` 350 at depth 4, `INK.leakPerDepth` fewer
each depth deeper, never below `INK.leakMin` 250) the wells leak: every
`INK.growEvery` turns each well's ink grows by up to `INK.growBy` cells into
floor beside it that has no light at all (light level 0, no lasting light, no
fire, not inside a relit lamp's ring), of the kinds in `INKABLE`, up to
`INK.cap` of the level's floor. The cells it grows from are a frontier set
kept on the game and rebuilt from the layer when needed, so a turn never scans
the whole map.

| Field | Default | Meaning |
|---|---|---|
| `depth` | `[4, 14]` | depths with wells |
| `secondWell`, `wellGap` | 0.5, 14 | chance of a second well, and how far apart |
| `leakAt`, `leakPerDepth`, `leakMin` | 350, 10, 250 | turns on a level before the wells leak |
| `growEvery`, `growBy` | 6, 3 | growth: up to `growBy` cells a well every `growEvery` turns |
| `cap` | 0.35 | the most of the level's floor it covers |
| `recedeDial`, `recede` | 2, 3 | your carried lantern at this dial or brighter (2: Open) pushes back this many lit ink cells a turn, nearest first |
| `awayEvery` | 6 | while you are away, one cell from the outer edge recedes per this many turns |
| `burn` | 2 | oil burn multiplier while you stand in ink with the lantern in hand |
| `spawnEvery`, `spawnPer`, `spawnMax`, `lightBite` | 50, 80, 6, 2 | inklings: one per `spawnPer` ink cells every `spawnEvery` turns, at most `spawnMax` alive; `lightBite` damage a turn in full light |
| `wanderEvery` | 300 | the wanderer clock on a level with a well (`WANDER_EVERY` is 260) |
| `nearWarn` | 8 | the first time ink is this near you (and in sight), you are told |

`INK` is on `--tune` (`node tools/sim.mjs 400 --tune INK.growBy=2`).

**Light, fire and lasting light.** Any light stops new ink landing on a cell,
but ink already there still spreads from it into dark floor beside it; only
your own carried lantern at Open or brighter pushes ink back
(`inkPushedAt(x, y)` asks whether it would there). Fire laid on an ink cell
burns it away (a wrapper on `surfSet`, so every fire counts: a flask,
spreading oil, a tinderstick), and so does a fire splash (a wrapper on
`splash` for the `FIRE_SPLASH` colours: a thrown potion of fire, a fireball, a
barrel going up), even where it lays no fire. Lasting light
(`lightArea`, a scroll of radiance; `lightPath`, a wand of dawn) clears what
it lands on. The other writers of lasting light or of tiles are tidied after
they run with `inkTidy(cells?)`: `lightLamp` (no ink stays inside a relit
lamp's ring), Velvetcap's glowcaps, `regrowRoots` and `spotTraps` (ink never
lies on a tile outside `INKABLE`). A mod that writes `lv.lit` or `lv.tiles`
by hand on an ink level should call `game.inkTidy()` after it. Both push an `'inkBurn'` fx; pushing ink back with your lantern
pushes `'inkBack'`; the well leaking and ink growing in sight push `'ink'`.
Each has a sound.

**What it does.** Standing in ink with your lantern in hand burns `INK.burn`
times the oil (the `'oilBurn'` filter), and `restStep()` refuses
(`INK_WORDS.noRest`). Inklings (monster `inkling`, `freq: 0`, added by the
pack) keep to the ink unless they are hunting (their `act`), burn in full
light, and are worth no experience (`xp: 0`, so the endless supply can't be
farmed). A level with a well draws wanderers more slowly (the `'wanderEvery'`
filter, x `INK.wanderEvery / WANDER_EVERY`).

**Saved state** (`SAVE_VERSION` 9), all plain data on the level: `lv.ink`
(a per-cell layer in `LAYERS`, 1 = ink, made at the first leak),
`lv.inkWells` (`[[x, y], ...]`), `lv.inkRng`, `lv.inkTurns`, `lv.inkCap`,
`lv.inkN` (cells of ink), `lv.inkLeft` (the turn you left), `lv.inkSaid` (lines
already said) and `lv.inkPlaced`.

**Methods.** `inkOn()`, `inkLevel()`, `inkAt(x, y)`, `inInk()`,
`leakTurns(depth)`, `inkLeakIn()`, `inkSet(i, on)` (keeps `inkN` and the
frontier right), `inkClear(cells, why)`, `inkTidy(cells?)` (clears ink on
lasting light, in a relit lamp's ring or on a tile outside `INKABLE`; the whole
layer when no list is given), `inkPushedAt(x, y)`, `inkLook(x, y)` (for the
tooltip and Lightview), `placeWells()`.

**Switching it off.** `INK_ENABLED` (`src/data/inkdark.js`) is the switch for
the whole game; `game.noInk = true` (or `reg.noInk`) switches it off for one
game, which is what the sim's `--no-ink` does. A mod can keep a level ink-free
by clearing its wells on arrival:

```js
export default {
  name: 'no-ink-in-bellwater',
  setup(api) {
    api.on('levelStart', (g) => {
      const lv = g.level;
      if (!lv?.inkWells || g.district()?.id !== 'bellwater') return;
      for (const [x, y] of lv.inkWells) lv.tiles[y * lv.w + x] = api.T.FLOOR;
      delete lv.inkWells;
    });
  },
};
```

(Packs run before mods, so the wells are already set when a mod's
`levelStart` runs.)

**Teaching.** A once-only hint `ink` (ink in sight or underfoot), a Basics help
line, the What's new umbral line, the Lore entry `ink-burnt` (Inkburn, found
the first time your light pushes ink back or fire burns it), tooltip lines for
ink and wells, and a Lightview rule and tile lines.

**The bot** (`tools/sim.mjs`) does not rest in ink: wanting a rest while in
it, it steps to the nearest cell with no ink within `INK_BOT_REACH`
(`Bot.leaveInk`). It plays at Open, so it pushes ink back as it walks.
`--no-ink` switches the Inkdark off for the run and plays the paired A/B
against the default.

## The phone layout

The phone layout is UI only (`src/ui-touch.js`, the `@media` blocks at the end
of `css/style.css`); the engine and the bot never see it. A mod that adds to
the screen should know four things.

- **When it is on.** `PHONE_MQ` (600 px wide or less, or a coarse pointer with
  500 px of height or less) sets `ui.phone` and the class `phone` on `<html>`;
  `LANDSCAPE_MQ` sets `ui.landscape`. `game.phoneLayout` mirrors `ui.phone` for
  hints (the `phone-panel` hint's `when` reads it). Both are exported.
- **The panel can be shut.** On a phone `#side` is a drawer. `ui.sideHidden()`
  is true while it is shut, and `renderSide` then writes only `#where` and the
  lantern's label and sets `ui.sideStale`; opening the drawer
  (`ui.setDrawer(true)`) draws it. A side block of your own, added by wrapping
  `renderSide`, should also skip its work while `ui.sideStale` is true. The
  phone's own HUD is `ui.renderStrip()` (`stripModel(g)` and `stripHtml(m,
  chips)`, both pure), with the oil's turns from `oilTurns(g)` in
  `src/ui-lantern.js` and the status chips from `ui.statusChips()`.
- **The camera's clear box.** `renderer.inset = { top, right, bottom, left }` (CSS
  px) is the part of the canvas something covers; `ui.syncInset()` sets it from
  the strip, an open guide card and, on a phone, the Lightview key under the strip
  and an open hint or Lore of Ruin toast (`#hint-toast`, `#lore-toast`: a
  MutationObserver on `#stage` re-measures as either comes or goes). `insetBox(W, H, cs, inset)` in
  `src/render.js` gives the box's centre offset and half size in cells, and
  `camAim` and the edge arrows use it. Something new that covers the map should
  set its edge here. A finger dragging the map looks around:
  `renderer.panBy(dx, dy)` moves the view by cells at once (never further past
  the level's edge than it already is: the clear box can rest the camera past
  it, and a drag there goes the finger's way or not at all) and adds to `renderer.pan`, which `camAim` adds to its aim; the UI
  sets `renderer.pan` back to `{ x: 0, y: 0 }` after the next move, wait or run
  step (`src/ui-touchctl.js`), and a new level or game does too.
- **The log is patched, not rewritten.** `renderLog` writes only what changed
  (`logPatch(old, rows)` in `src/ui.js` returns `{ drop, keep }`), follows the
  newest line from a scroll listener (`ui.logAtBottom`) and scrolls on the next
  frame. A wrapper that adds to log lines (as `src/ui-guide.js` adds hint keys)
  should change the DOM it finds, not the rows. Sheets that open by themselves
  from `after()` set `ui.sheetGuardUntil`; clicks on `#modal` before then are
  dropped (`guardDrops`, `SHEET_GUARD_MS`), keys never.

Large terrain caches are skipped when fewer than `DIRECT_CELLS` (700) cells are
in view (`directTerrain(W, H, cs)`): a phone draws the terrain directly.
`?perf` in the address turns on the performance meter.

## Playing with a finger

The touch controls are UI only too (`src/ui-touchctl.js`, installed last in
`src/ui.js`); the engine and the bot never see them. They turn on where the
main pointer is a finger and there is no mouse or trackpad (`TOUCH_MQ` and not
`FINE_MQ`): `ui.touch` is true, `<html>` has the class `touch`, and
`game.touchControls` mirrors it for hints (the `touch` hint's `when` reads it).
Mouse, pen and keyboard play are unchanged.

- **A new key needs a touch route.** `TOUCH_ROUTES` names, for every action in
  `KEYMAP`, how a finger reaches it: `'bar'` (`TOUCH_ACTIONS`, the touch action
  bar), `'light'` (the Light tray, `TOUCH_LIGHT`), `'more'` (the More sheet,
  `TOUCH_MORE`), `'pad'`, `'map'` or `'header'`. `tools/test-touch.mjs` fails
  when a key's action has none (or an entry in `TOUCH_SKIP` with a reason). A
  mod with a command of its own pushes `{ act, label }` to `TOUCH_MORE` (or
  `{ id, label, run(ui) }` for something that is not a `command()`), or to
  `TOUCH_ACTIONS` with an optional `when(game)`.
- **The words.** `touchText(text, keymap, labels)` says a keyboard's line for a
  finger: "Press x" becomes "Tap Explore", "(r)" goes, "hover over" becomes
  "hold a finger on", "click" becomes "tap" (not a "Click." or "Click!" on its
  own: that is a sound, the dart trap's). `TOUCH_LABELS` names the button for
  each action; add yours there. Hint toasts, hint lines in the log (and the
  screen-reader line `#sr-log` with them), the aiming banner, Lightview's foot
  and the guide's objectives (`TOUCH_OBJECTIVES`) go through it on touch.
  Engine strings are not changed, only what is shown.
- **Holding to read.** A finger held `HOLD_MS` (the panels' `TIP_HOLD_MS`, 450)
  on the map shows the map's tooltip as a card (`ui.inspectAt`, placed by the
  pure `placeInspect`), and the click after it is eaten, however long the hold
  (the swallow is timed from the lift). On the panel, an
  element with `data-tip-fn="name"` builds its held card from
  `UI.tipFns[name](el, ui)` (HTML; `'mon'` and `'item'` are built in); a mouse
  keeps the `title`. The gesture itself is the pure reducer
  `touchGesture(state, ev)`.
- **Zoom and the pad.** `ui.setZoom(z)` is the one way to set the zoom (a pinch,
  the keys, Text and hints); it keeps `meta.zoom` and `meta.zoomChosen`, and a
  phone that never chose starts at `PHONE_ZOOM` (22). The move pad (`#pad`,
  `meta.pad` `'right' | 'left' | 'off'`, `padDefault`, `padHit`) and the Light
  tray (`#lantern-tray`, `lightTrayModel(g)`) sit on the stage and set the
  bottom (or, on a phone on its side, the left) of `renderer.inset`.
- **What you can do here.** `touchContext(g)` lists the chips that lead the
  bar: the lamp's buttons (read from `lampsHtml`, so a lamp's new action shows
  up by itself), Pick up lantern, Pick up, Take stairs and Knock.
- **Aiming.** On touch the first tap on the map aims (`ui.tapAim`) and a second
  on the same square lets fly; the bar leads with the verb, Next and Cancel. On
  every device, a throw, zap or shot with nothing in reach starts `reach`
  squares off the way you last stepped (`defaultAim(g, reach, ui.lastStep)`),
  not beside you; a rite does the same through `castDefaultAim(g, def, F, R,
  lastDir)` (`src/ui-rites.js`), which falls back to the furthest square at
  least two away that the working's `check` accepts. Lance keeps
  `lanceDefaultAim` (beside you, down the longest clear beam).
