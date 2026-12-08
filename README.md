# Lanternfall

An original browser roguelike. The city above sank into the earth and took its
light with it. You go down fifteen depths with a lantern to take back the
Dawnstone from the Hollow Warden.

Classic deep-dungeon play with a modern interface: coloured glyphs on a softly
lit grid, smooth movement, click-to-move, auto-explore, hover info on everything,
floating damage numbers, and permadeath with characters you build from
ancestries and callings you unlock over time.

Every descent starts in **Emberwell**, the last lit street at the top of the
Undercroft: spend your gold, sell what you drag back up, and stash what you
want to keep.

## A short tour

1. **Make a delver** (ancestry, calling, four attributes) and wake in Emberwell.
   Buy oil. You will want oil.
2. **Go down into the Cellarways.** A card names the street you have reached.
   Every depth has a name from your seed, and every district (six of them, then
   the Warden's Hall) has its own colours, monsters, map shape and sound.
3. **Turn the lantern.** `[` and `]` move it between Shuttered, Wick, Open and
   Blaze. Brighter shows you more and shows *you* to more. The gauge in the side
   panel says how long your oil lasts at each setting.
4. **Use it as bait.** Press `d` to set the lantern down, step out of its light and
   watch: whatever notices it goes to look at it, not at you. Hit something that
   hasn't spotted you from the dark and you strike for double. The `z`, `?` and `!`
   over each monster tell you whether it sleeps, searches or hunts.
5. **Go dark on purpose.** From the Chandlers' Ward down, some bridges, arches and
   stairs exist only in the dark. Shutter the lantern and knock on it (`q`): the
   echo maps the walls and rings hollow on umbral ground. Then walk across, and do
   not let any light touch it while you are on it.
6. **Watch for the wind-up.** When an ogre raises its club, the tiles it will hit
   are hatched on the floor. Step out. Hit it hard enough first and it staggers.
   What you learn like this goes into the Lore of Ruin (`c`, then `→`).
7. **Swim.** Bellwater is cut up by canals. You can swim them, shuttered and slow,
   and most things hunting you cannot follow.
8. **Relight a lamp.** From depth 2 every street has a dead city lamp. Press `g`
   beside it and pay a flask (or 40 of your lantern's oil), then hold the square
   for six loud turns. A lit lamp keeps wanderers off, carries you home free on the
   lamp line, and leaves the Warden a little thinner.
9. **Look for landmarks.** A well-shaft, a kiln, a drowned belfry: each district
   hides two hand-drawn set pieces. Walk into the odd thing in one. Mind the oil
   barrels.
10. **Die, probably.** Your flame passes on. The next delver's lantern is lit from
   yours and remembers how you went, and your own lantern burns on where you fell
   for a few nights: a gutterlight the next delver can take oil or an heirloom
   from, or tend. Press `;` for the Chronicle.

## Play

**Play online:** https://mrhowse.github.io/lanternfall/ (saves stay in your own browser).

To run it locally, open `index.html` through any static web server (ES modules don't load from
`file://`). For example, from this folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000. Press `?` in the game for the controls.

## What makes it tick

- **Emberwell.** A lamplit town at the top with a general store, a smith (who
  also hones and tempers), an apothecary (who names your unknowns), a chapel
  that tends wounds, a salvage exchange that buys anything, and your lodging with
  a 24-slot chest. Shops restock a little after every trip down.
- **A city, not a stack of levels.** The fifteen depths are six districts of the
  sunken city, always in the same order: the Cellarways, the Chandlers' Ward,
  Bellwater, the Wickworks, the Glass Nave and Rootward, then the Warden's Hall.
  Each has its own colours, its own monsters and its own lore, and every depth a
  street name from your seed ("Lower Brineway"). The Cellarways are a maze of
  vaulted cellars joined by low arches. A card names the place when you arrive.
- **Canals and glass.** Bellwater is cut into blocks by deep canals with quays
  and humped bridges; the way down is always across the water. You can swim
  (slowly, lantern held up and shuttered, oil slipping out of your pack), and most
  things hunting you cannot, though crabs and the drowned can. Islands hold
  caches only a swimmer reaches. The Glass Nave is a mirrored cathedral: pillars,
  walls of coloured glass you see through but cannot cross, side chapels, shafts of
  dawn light, and an apse at the far end where the way down is.
- **Landmarks.** Each district has two hand-drawn set pieces that may turn up once
  a run: a well-shaft whose bucket hauls your things home, a vault of oil barrels
  round the Vintner's last cask, a drowned belfry whose bell brings the whole level
  running, a lock you can drain, a kiln that melts two blades into one, a choir loft
  over a sleeping knight and a tired chandelier, a throne of roots that mends you and
  will not let go. Barrels shove and explode, braziers tip, levers pull. Modders can
  draw their own in ASCII (MODDING.md, "Landmarks").
- **Up and down.** Every depth has stairs up (`<`) as well as down. Levels stay as
  you left them, dead monsters and dropped items included, though new things
  move in while you are away. A **scroll of recall** takes you home from any
  depth, and back down to the deepest one.
- **The lantern.** It burns oil every turn below ground. A brighter light shows you more, but
  monsters notice you from further away. Shutter it (`f`) to sneak or save oil.
  Lantern wisps drink it; flasks refill it or become firebombs.
- **Light is a dial.** Four settings (`[` `]`): Shuttered, a thrifty Wick, Open,
  and a Blaze everything can see. Set the lantern down (`d`) as bait and watch from
  the dark while monsters go to look at it; strike an unsuspecting one from the
  shadows for double damage. Doors, rubble, water and fighting make noise, and a
  mark over each monster says whether it sleeps, searches or hunts.
- **Umbral ground.** From depth 3 some levels hide things that only exist in the
  dark: bridges over chasms to loot ledges, arches through solid rock into
  sealed caches, shadow stairs that skip the lit ones. Shutter the lantern and
  they hold; let light touch one while you are on it and you fall a depth.
  Knock on the lantern (`q`) to hear the shape of the dark: walls, hollow
  places and the size of whatever is near. Gloamglass makes the light slide off.
- **Monsters that read the light.** Moths circle your lantern instead of biting
  you (hit them while they do). Shy things wait at the edge of your light until
  you dim it, and lose patience in the end. Light-eaters go for the lantern you
  set down and drink it dry. Blind hounds ignore the brightest blaze but run at
  every sound. Magpies steal a lantern left out of your sight. Hurt one monster
  with another and they fight it out; hounds stop to eat rats.
- **Unidentified potions and scrolls.** Random looks each run. Bad potions are
  good grenades.
- **Phosphor moss** lights some rooms and caves; gloom shades are visible only
  in its light or right next to you.
- **Uniques.** Six named monsters, from the Chandlers' Ward down, each with a
  trick of its own: a goblin chieftain who rallies his warband, a drowned
  bell-ringer whose toll wakes the whole level, a wisp queen who steals your oil
  and runs, a mirror knight who sends wand bolts back, a fungal matron who sheds
  bursting spores, and the Lampless Abbess, who shrinks your light around her.
  Each appears at most once a run and carries a relic.
- **Relics.** One-of-a-kind items that change how you play: a sword that grows
  with every kill, a cloak that hides you while the lantern is shuttered, a lens
  that shines through doors, and more. Some lie in treasure vaults.
- **The Hollow Warden** fights in phases: it drinks the hall's moss light, then
  tears its chains loose. Lift the Dawnstone and the light comes back.
- **Relight the city.** Every depth from 2 to 14 has a dead city lamp. Kindle it
  with oil and hold the square for six loud turns, and it burns for good: a ring
  where no wanderer comes, a free ride home on the lamp line (and back down from
  any lamp post in Emberwell, for a fare), and a thinner Warden. Light eight and
  it cannot drink its hall dark. And the Warden remembers the callings that beat
  it: the next delver meets something that has learnt.
- **Slings, bows and crossbows.** Wield one and shoot (`v`) stones, arrows or bolts;
  some can be picked up again. The wickbow lights every arrow from your lantern.
- **The Wick Ledger**, a bounty board in Emberwell: three contracts each trip home (slay a
  kind of monster, bring down a unique, reach a depth), paid in gold when you come back.
- **Monsters with tricks**: soot magpies steal your gold, marsh bloats burst into poison,
  mourning veils sing you dizzy and blink away, hushwraiths snuff your lantern.
- **Sleeping monsters** take double damage from a first strike.
- **Tells.** Heavy blows are wound up in plain sight: the ogre raises its club,
  the drake draws breath, and the tiles about to be hit are hatched on the floor.
  Step out and it lands on stone, or on whatever else was standing there. Hit a
  monster hard while it winds up and it staggers. Things you find out this way
  go into the **Lore of Ruin** (`c`, then `→`), kept from night to night; learn
  eight and the Sapper calling remembers you.
- **The Chronicle and the Line of the Flame.** Every descent is a night, and the
  game remembers them. Your flame was lit from the last delver who died, and it
  remembers how: dread of what killed them, the way down they found, the hush that
  snuffed them. Their lantern burns on where they fell for a few nights, so you can
  take its oil, take their heirloom, or tend it for the next one. Press `;` for the
  Shaft, the Wall of Names and the Line.
- **Characters.** Name your delver, pick an ancestry (Wickfolk, Mirefolk,
  Gloamling, and two more to unlock), each with attribute changes and one trait,
  and a calling (Wanderer, Lamplighter, Sellsword, Alchemist, Night walker,
  Veteran, and the Sapper once you know enough of the Lore of Ruin) that sets your starting gear. Then spend points on four attributes:
  **Might** (melee damage, throws), **Agility** (accuracy, dodge), **Wits**
  (lantern oil, traps, wands, experience) and **Grit** (health, healing,
  poison). Ten in everything is the plain average delver. Press `c` in a run
  for your character sheet.
- **Perks** on level-up: choose one of three. Some raise an attribute.
- **Unlocks**: callings and ancestries open up from milestones across runs
  (depth reached, kills, potions drunk, runs made, wins).
- **Seeds**: every run has one. Replay a seed, or play today's daily descent.
- **Sound and atmosphere, made on the spot.** Every sound is generated in code as
  it plays: no audio files. Each part of the city has its own quiet bed (cellar
  drips, a guttering chandlery, canal water, forge bellows, a choir that is not
  quite there, creaking roots, a heartbeat in the hall), darker the deeper you go
  and louder when your lantern is shuttered. Dust drifts in your light, water
  shimmers and the flame flickers when oil runs low. The title tune changes daily.
  Volumes and a Reduce motion switch live under *Sound and motion* on the title screen.

## Keys

| Key | Does |
|---|---|
| arrows, numpad, `h j k l y u b n` | Move or attack (click a tile to walk there) |
| `x` / `o` | Explore automatically |
| `>` `<` | Take the stairs down or up (or walk to them) |
| `r` | Rest until healed |
| `.` `space` `5` | Wait a turn |
| `f` | Shutter or open the lantern (it reopens at the last setting) |
| `[` `]` | Turn the lantern down or up: Shuttered, Wick, Open, Blaze |
| `d` | Set the lantern down, or pick it up |
| `g` `,` | Pick up, or use what is here or beside you (a gutterlight, your lantern, a city lamp, a lamp post, a landmark's lever, bell or kiln) |
| `i` `t` `z` `v` | Pack, throw, zap a wand, shoot |
| `c` | Character sheet; `→` (or `r`) opens the Lore of Ruin tab |
| `;` | The Chronicle: the Shaft, the Wall of Names, the Line of the Flame |
| `q` | Knock on the lantern: the echo maps the walls and rings hollow on umbral ground (loud, one turn) |
| `m` | Sound on or off (volumes: *Sound and motion* on the title screen) |
| `+` `-` | Zoom |
| `?` `esc` | Help, menu |

## Project layout

| Path | What it is |
|---|---|
| `index.html`, `css/style.css` | The page. |
| `src/game.js` | The engine. No DOM, so it also runs in Node. |
| `src/town.js`, `src/legends.js` | Engine parts: the town, shops, recall and kept levels; uniques, relics and boss phases. |
| `src/bestiary.js`, `src/archery.js`, `src/bounties.js` | Monster abilities; slings, bows and crossbows; the bounty board. |
| `src/lantern.js` | The lantern dial, the set-down lantern, the light map, noise and awareness. |
| `src/districts.js`, `src/gen/` | Districts and street names; district map generators (the Cellarways, Bellwater's canals, the Glass Nave). |
| `src/umbral.js`, `src/echo.js` | Umbral ground, chasms, falls and gloamglass; the knock. |
| `src/photic.js` | Photic temperaments (moths, shy things, eaters, blind hunters, kindled glow), habits and grudges. |
| `src/tells.js`, `src/lore.js` | Telegraphed blows, stagger and callouts; the Lore of Ruin. |
| `src/waterways.js` | Swimming, canal hunters, glass that stops shots. |
| `src/lamps.js` | Dead city lamps, kindling, the lamp line, the starved Warden and the Warden who remembers. |
| `src/landmarks.js` | Landmarks: stamping the hand-drawn set pieces, first sight, and the props (barrels, braziers, levers, chandeliers). |
| `src/chronicle.js`, `src/flame.js` | The Chronicle (the lifetime store, pure) and the Line of the Flame: memories and gutterlights. |
| `src/packs/` | The game's own content packs, set up through the mod api before any mods. |
| `src/mapgen.js`, `src/fov.js`, `src/tiles.js`, `src/rng.js` | Levels, sight, terrain, seeded randomness. |
| `src/render.js`, `src/atmos.js` | Canvas renderer: lighting, animation, effects; dust, flicker, shimmer and fog. |
| `src/render-umbral.js`, `src/render-photic.js`, `src/render-tells.js`, `src/render-landmarks.js` | Render add-ons: umbral outlines, ripples and echo shapes; photic marks and glows; tell hatching, callouts and hitstop; landmark props and stained glass. |
| `src/ui.js`, `src/main.js` | Input, panels, dialogs, saving. |
| `src/ui-lantern.js`, `src/ui-districts.js`, `src/ui-chronicle.js` | The lantern gauge and side blocks; arrival cards; the Chronicle panel and the Night card. |
| `src/ui-umbral.js`, `src/ui-waterglass.js`, `src/ui-lore.js` | Side blocks for umbral ground and swimming; the Lore of Ruin tab, its toast and tell tooltips. |
| `src/ui-lamps.js`, `src/ui-landmarks.js` | The lamp side block, kindling and riding the line, lamp marks in the Shaft; landmark choices, side line and Shaft marks. |
| `src/audio.js` | Generated sound: effects, district ambience, the title tune, the Sound and motion sheet. |
| `src/data/` | Monsters, items, perks, ancestries, callings, rooms, shops, districts, flame memories, sounds, umbral rooms, photic numbers, tells, lore, lamps, the Warden's memory, landmarks (their ASCII maps). All plain data. |
| `mods/` | Mods. See [MODDING.md](MODDING.md). |
| `tools/test.mjs` | Quick checks (maps connect, saves round-trip, no crashes). |
| `tools/test-*.mjs` | One file per feature: content, polish, lantern, districts, chronicle, sounds, umbral, echo, photic, tells, lore, waterglass, lamps, landmarks. |
| `tools/landmark-kit.mjs` | Check your landmark defs, see placement rates, and test one in an open arena. |
| `tools/test-all.mjs` | Runs `tools/test.mjs` plus every `tools/test-*.mjs`. |
| `tools/sim.mjs` | A bot plays many games and reports balance numbers. |

## Checks

```bash
node tools/test.mjs
```

To run the main checks plus any `tools/test-*.mjs` files (put a feature's own tests in a file named this way) in one go:

```bash
node tools/test-all.mjs
```

```bash
node tools/sim.mjs 200
node tools/sim.mjs 400 --calling all   # every calling in turn
node tools/sim.mjs --campaign 50        # 50 runs in a row, carrying the Chronicle
```

The sim reports win rate, how deep the bot gets, what kills it, and whether it
ever gets stuck. Use it after changing numbers to see the effect. See
[CHANGELOG.md](CHANGELOG.md) for what changed and when.
