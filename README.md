# Lanternfall

An original browser roguelike where light is a verb. The city above sank into
the earth and took its light with it. You go down fifteen depths of what is
left of it, with a lantern and not enough oil, to take back the Dawnstone from
the Hollow Warden. Your lantern is a dial, a lure you can set down, and a key:
parts of the city exist only in the dark. The monsters have opinions about your
light, the big ones wind up their blows where you can see, and the city
remembers every delver who went down before you. Coloured glyphs on a softly
lit grid, click-to-move and auto-explore, permadeath, characters built from
ancestries and callings you unlock over time, and every sound made in code as
it plays.

## New to Lanternfall?

Just press **New descent**. Your first one offers a ready-made delver (a Wickfolk
Wanderer, steady at everything) in one click, a lamplighter in Emberwell has three
things to tell you, and a small card at the top right of the map lists six things
to try on the first two depths. After that, short hints turn up the first time you
meet something new: a sleeping monster, a wind-up, a chasm, low oil. Each shows
once, ever. Press `?` for help in seven short tabs, and hover over any number on the
screen to see where it comes from (hold a finger on it on a phone, or Tab to it).
A danger off the edge of a zoomed-in map gets a red arrow at that edge, and `D`
sums up what is round you, for screen readers. *Text and hints* on the title screen sets the
text size (all of it: log, side panel, action bar, sheets and hints) and turns hints or the guide off; *Guided descent* brings the guide back.

Played before the big update? The title screen's **What's new** button has a
one-page summary. Exploring too slow, or too quick? *Sound and motion* has an
**Auto-explore pace** setting (Calm, Brisk, Instant).

Under *Past descents*, the title screen shows each descent's deepest street, and
*Your descents* counts wins out of runs by calling, for your last 20 nights and for
all time. The game is tuned so about one descent in ten wins (8-12%); if your last
20 win more than 12%, it says so. That is a note, not a gate: the balance bot that
sets the tuning ignores most of what carries over between nights.

**Moving to another computer, or keeping a copy.** Everything Lanternfall keeps
lives in your own browser. On the title screen, **Export** downloads one file
(`lanternfall-YYYY-MM-DD.json`) with your Chronicle (its night count, totals,
lore, legends, unlocks and the records of your last 100 nights), your settings
and the descent in progress, if there is one. (If the Chronicle stored here was
damaged and copied aside, the file holds the fresh one, and the export note says
so.) **Import** takes such a file and, after a confirm that shows both sides
(nights, wins, lore found and any descent in progress, here and in the file),
replaces the Chronicle, the settings and any descent in progress in this browser
with the file's. What was here is kept first, and **Undo import** (on the title
screen until you use it) puts it back. Undo puts back the state from just before
the import, so it also drops anything played since the import: export first if
you want to keep that. A file from an older version of the
game is brought up to date; a descent in it saved by another version can't be
continued, so it is set aside, not deleted. A file that isn't a Lanternfall
export, or is damaged, is refused and nothing changes. Nothing is sent anywhere.

## Play

**Play online:** https://mrhowse.github.io/lanternfall/ (saves stay in your own browser).

The foot of the title screen says which version you are playing: on the site,
`Version <commit> · <date>`, the commit on `main` it was published from. If a
newer version has been published since the page loaded, it says so, with a
button to reload. A copy you run yourself says *Local copy*.

**Offline, and as an app.** Once the site has loaded, it plays with no network:
a service worker (`sw.js`) keeps every file the game needs, fonts included, in
one cache per version. Many browsers can also install it as an app (its manifest
is `manifest.webmanifest`). When a newer version is published, it takes over the
next time the game is opened fresh (every tab of it closed first), or at once
when you press the title screen's **Reload**; reloading the page (F5) keeps the
old one. Either way the whole cache swaps at once, so a page never mixes files
from two versions. Saves and the
Chronicle live in the browser's storage, which the service worker never touches.

**On a phone.** The play screen fits the screen and never scrolls: the map, a
strip pinned over its top with your health, your oil (with about how many turns
it has left at the dial) and the lantern, the last two lines of the log (tap
them for all of it) and one row of actions that scrolls sideways. ☰ at the top,
or a swipe in from the right edge of the map, opens the panel as a drawer: what
is in sight, your gear and pack, and the lantern's dial. Turned sideways, the
map takes the screen and the strip, log and actions stand in a column beside
it. A sheet that opens by itself (a level gained, a choice) ignores taps for
under half a second, so a tap meant for a monster never picks for you. On an
iPhone, **Add to Home Screen** makes it an app, but that app keeps its own saves,
apart from Safari's: Export in one and Import in the other to carry a delver
across (in the app, Export offers the share sheet or text to copy). `?perf` in
the address turns on the performance meter on a phone.

**Playing with a finger.** Hold a finger on anything (a square, a monster, a
row in the panel) to read it, and pinch the map to zoom (a phone starts a
little further out). A move pad sits over the map: tap an arrow to step or
attack, hold it to run; its middle waits, and held it rests (Text and hints
moves it to the left or turns it off). The action bar puts what you can do
where you stand first (ride the lamp line, pick up, take the stairs, knock),
then the rest, and **More** holds every other command. **Light**, or the
lantern on the strip, opens a tray with the dial's four notches, Flash, Lance,
Spill, Set down, Lightview and Knock. To throw, zap, shoot or cast, tap a
target to see the path and any danger, then tap it again (or the verb on the
bar). Hints and the guide say "Tap Explore" instead of "Press x". Every
keyboard command has a touch route, and a test keeps it that way. Only Chromium's phone
sizes have been tried; a real iPhone has not (roadmap group 14 lists what to
check on one).

To run it locally, open `index.html` through any static web server (ES modules
don't load from `file://`). For example, from this folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000. Press `?` in the game for the controls.
A copy you run yourself never registers the service worker, so an edited file
shows on the next reload. (If a published, stamped copy was once served from the
same address, its worker removes itself on the next visit; one more reload and
you see your files.)

## Keys

| Key | Does |
|---|---|
| arrows, numpad, `h j k l y u b n` | Move or attack (click a tile to walk there) |
| `x` / `o` | Explore automatically |
| `>` `<` | Take the stairs down or up (or walk to them) |
| `r` | Rest until healed |
| `.` `space` `5` | Wait a turn |
| `f` | Shutter or open the lantern (it reopens at the last setting); beside a lamp you are kindling, shuttered holds the wick's heat and opening lets it catch |
| `[` `]` | Turn the lantern down or up: Shuttered, Wick, Open, Blaze |
| `d` | Set the lantern down, or pick it up |
| `g` `,` | Pick up, or use what is here or beside you (a gutterlight, your lantern, a city lamp, a lamp post, a landmark's lever, bell or kiln); beside a dark city lamp it goes to the lamp even with your lantern at your feet, so you can kindle by hand (`d` picks the lantern up) |
| `i` `t` `z` `v` | Pack, throw, zap a wand, shoot (or, with a lamphook, strike two tiles off and pull it in) |
| `c` | Character sheet; `→` (or `r`) opens the Lore of Ruin tab |
| `;` | The Chronicle: the Shaft, the Wall of Names, the Line of the Flame, the Long Night, Monsters and the Codex |
| `q` | Knock on the lantern: the echo maps the walls and rings hollow on umbral ground (loud, one turn) |
| `p` | Spill 60 lantern oil onto your tile and the one beside you (takes a turn); a thrown tinderstick or flask lights it |
| `w` | Lightview on or off (no time passes): every tile in sight shaded by its light (0 dark, 1 lasting light, 2 lit), a dashed square for how far off you can be noticed, and the rules in words; hover a tile for why |
| `e` | Flash (60 oil, a turn): everything in your light is dazzled for a few turns, missing more and unable to shoot; shy and shadow things burn and flee. The wick then needs 20 turns |
| `a` | Lance (30 oil, a turn): aim a beam that lights its line for 50 turns and marks what it touches; a marked thing is seen in the dark and easier to hit |
| `m` | Sound on or off |
| `M` | *Sound and motion*: volumes and reduce motion (also on the title screen) |
| `D` | Describe what is round you (no time passes): where you are, health and oil, what is in sight with distance and direction, what is underfoot, the stairs and the city lamp once seen; it goes to the log and to screen readers |
| `+` `-` | Zoom |
| `?` `esc` | Help, menu |
| `Ctrl+Shift+P` | Performance meter (frame and turn times), for tinkerers |

Every key above can be changed, except the arrows, the numpad, Esc, Tab and
Enter: **Change keys** at the foot of Help (or under *Text and hints*). Choose a
row and press the key you want; if another action had it, the sheet says so, and
that action takes your old key when it has none left. A move takes a letter
(Shift and the letter runs). Delete (or Backspace) clears a row, *Reset all*
goes back to the table above. The changes are kept with your settings in this
browser; the action bar, Help's Keys tab and the key on each hint follow them,
but Help's paragraphs still name the usual keys.

Some keys guard you from a slip. In the pack, each item keeps its letter
from the moment you pick it up until it leaves the pack, so using or dropping
one thing never renumbers the rest. Dropping something you wear or wield asks
first: press `D` (or Drop) again. `Esc` with something dangerous in view asks
first too ("Press Esc again for the menu"), and an `Esc` just after you close
an aim or a sheet is ignored, so a second press never drops you out of a fight.
When `x` stops for something that is not hunting you, `x` again explores past
it for 20 steps (only a hunter stops it then); when `x` or `r` stops for a
hunter more than 5 tiles off, pressing it again waits a turn and looks again;
a peaceful one your light warned off is attacked only by a fresh press, not a
held key or a quick double press; the throw list opens on a flask or
tinderstick, never on a potion you know, and the aim goes first to something
the throw can reach; with your lantern dry and a flask
in the pack it stops once to say so; and before its first swim on a level while
you carry flasks it stops once to say a stroke may cost one. What you dropped
stays where you dropped it (`g` takes it back), and with fewer than four free
slots, spare weapons and armour are left lying (`g` takes them). `r` will not
rest on a bellows vent, and resting runs at the Instant pace while nothing is in
view.


## A tour of the systems

<!-- This section replaces the old 'What makes it tick' list. A new feature
     gets a short bold-titled paragraph here, placed where a player first meets
     it, not a bullet at the end. -->

In the order you meet them.

**A friendly door in.** A guided first descent (a recommended delver in one
click, a lamplighter's advice, six small objectives), three dozen one-time hints
that teach by doing, help in seven tabs whose key list is built from the game's own
keymap, tooltips with the real numbers on every stat (for the mouse, a held
finger or the keyboard), personal bests on the game-over screen, a text size
setting, a red arrow at the map's edge for a danger the view can't reach,
`D` to describe your surroundings for screen readers, keys you can change, and
fewer things told by colour alone (traps each have their own shape).

**Making a delver.** Pick a name, an ancestry (Wickfolk, Mirefolk, Gloamling,
and two more to unlock), each with attribute changes and one trait, and a
calling (Wanderer, Lamplighter, Sellsword, Alchemist, Night walker, Veteran,
the Sapper once you know enough of the Lore of Ruin, the Wickwright once you
have relit 4 city lamps, the Votary once you have lit 6 wayside candles, and
the Archivist once you have set the Dawnstone back)
that sets your starting gear. Then spend points on **Might** (melee, throws), **Agility**
(accuracy, dodge), **Wits** (oil, traps, wands, experience) and **Grit**
(health, healing, poison). Ten in everything is the plain average delver.

**Emberwell.** Every descent starts in the last lit street: a general store, a
smith who hones and tempers, an apothecary who names your unknowns, a chapel
that tends wounds, a salvage exchange that buys anything, your lodging with a
24-slot chest, and the **Wick Ledger**, a bounty board with three contracts each
trip home. A **scroll of recall** brings you back up from any depth and takes
you down again to the deepest.

**The lantern.** It burns oil every turn below ground. It is a dial (`[` `]`):
Shuttered, a thrifty Wick, Open, and a Blaze everything can see. Brighter shows
you more and shows *you* to more; the side-panel gauge says how long your oil
lasts at each setting. Set it down (`d`) as bait and watch from the dark while
monsters go to look at it; strike one that hasn't spotted you for double
damage. Doors, rubble, water and fighting make noise, and a `z`, `?` or `!`
over each monster says whether it sleeps, searches or hunts. Press `w` for **Lightview** to see all of it on the map: the light on every
tile, how far off you can be noticed, and why. And it is a weapon: **Flash**
(`e`) dazzles everything in your light and burns the shy and shadowy things,
and a **Lance** (`a`) lights a line for a while and marks whatever it touches.
The Glimmerglass Apothecary in town grinds nine **lenses** that fit over the
glass, one at a time: among them verdant (you are noticed from nearer), amber
(a cheaper, quicker Flash), pale (a longer Lance), bullseye (a cheaper Lance)
and burning-glass (the Lance sets alight what it marks). Fit one from your
pack (`i`).

**Magic and the Chapel.** Two callings play without a sword first. The
**Wickwright** casts spells (`s`, and `S` repeats the last) paid in lantern
oil: Ember Dart, a ward of flame, a veil of soot, fires drunk back into the
lantern, a searing beam and more, learnt as they go up in level. A brighter
dial makes a spell land harder and carry further. The **Votary** prays (`s`)
with **devotion** (✝, up to 20 a descent), which anyone earns by giving light
away: lighting wayside candles (¡), relighting city lamps, tending the fallen
and keeping vigil in Sister Ama's Chapel of the Last Candle, never by killing.
Prayers cost less in the dark and on holy ground. Anyone can buy one of Sister
Ama's seven **blessings** (30-60 gold) for the descent ahead, and pray open the
sealed **reliquaries** (†) below for three holy relics that work only while you
keep enough devotion. Each of the two finds perks of its own when it goes up a
level (Steady wick and Bright working; Deep devotion and Quiet prayer). Help's
*Magic and the Chapel* tab has the rules.

**What you wear and carry.** Six slots: a weapon, armour, a ring on each hand,
a charm (an amulet, talisman or token, some with strange gifts: the ferryman's
token turns one death back) and a lens. Many weapons, armours and rings trade
an upside for a downside (more damage, but noticed from further), and gear
can carry an affix word ("keen", "sooty"). Gear found below comes *untried*:
its plus, affix and any curse show only once you wear it, and a cursed piece
will not come off until a scroll of absolution or Sister Ama lifts it.
**Staves** are wands that never run out: they gather their charges back as you
walk. New potions, scrolls and wands carry the spell-like effects (slipping
away, smoke, a free Flash, changing places), and some are bad, better thrown
than drunk.

**The Inkdark.** The dark comes back for its city. From depth 4, linger on a
level and its night well (`◍`) starts to leak ink. Ink spreads only into the
dark, doubles your lantern's oil burn while you stand in it, stops you resting
and gives up small biting inklings. Your lantern at Open or brighter pushes it
back as you walk at it, fire burns it off the floor, and a scroll of radiance
clears it for good. Leave the level and it draws back while you are away.

**A city, not a stack of levels.** The fifteen depths are six districts, always
in the same order: the Cellarways, the Chandlers' Ward, Bellwater, the
Wickworks, the Glass Nave and Rootward, then the Warden's Hall. Each has its
own palette, monsters, map shape, lore and sound, and every depth a street name
from your seed ("Lower Brineway"). A card names the place when you arrive.
The Chandlers' Ward is crooked streets three wide, packed with shut shops round
a dry fountain and a walled market yard. Its floors are greased with old tallow that
burns like oil, and its goblins carry tallow torches. The Wickworks is one long
foundry hall over a chasm, crossed by catwalks and zigzagged by baffle walls so
nothing sees down its whole length, where lines of bellows vents
glow, then blast flame on a beat you can read, and lamp kilns in the walls
refill your lantern once each. Rootward is overgrown: root walls that burn,
hanging roots you cannot see through, hollows the roots have sealed, and what
you burn grows back while you are away. Every depth has stairs up as well as down, and levels stay as you left them,
but fill up again with sleeping newcomers while you are away, so a trip back up
makes you stronger. Not for ever: things far beneath your level teach you less,
and in the end nothing. Taking the stairs costs a turn, and up to two things
beside you that are hunting you follow you through, a turn behind; the rest of
the level forgets you.

**Monsters that read the light.** Moths circle your lantern instead of biting
you. Shy things wait at the edge of your light until you dim it. Light-eaters go
for a lantern you set down and drink it dry. Blind hounds ignore the brightest
blaze but run at every sound. Magpies steal a lantern left out of your sight.
Hurt one monster with another and they fight it out.

**Tells.** Heavy blows are wound up in plain sight: the ogre raises its club,
the drake draws breath, and the tiles about to be hit are hatched on the floor.
Step out. Hit a monster hard while it winds up and it staggers. What you learn
like this goes into the **Lore of Ruin** (`c`, then `→`), kept from night to
night; learn eight things and the Sapper calling remembers you. Entries for things
the city has not built yet are listed as *still to come*: named, never counted.

**Umbral ground.** From the Chandlers' Ward down, some bridges, arches and stairs
exist only in the dark. Shutter the lantern and knock on it (`q`): the echo maps
the walls and rings hollow on umbral ground. Walk across, and let no light touch
it while you are on it, or you fall a depth.

**Canals and glass.** Bellwater is cut into blocks by deep canals. You can swim,
slowly and shuttered, and most things hunting you cannot follow. The Glass Nave
is a mirrored cathedral with walls of coloured glass you can see through but not
cross.

**The Remnants.** Three peoples never left: the Tallow-Widows in the Chandlers'
Ward, the Punt-folk in Bellwater and the Dimmed Choir in the Glass Nave. Each
keeps one hold a descent, a dead-end room on one of its district's depths. They
are not hunting you (a `~` over their heads). Turn your lantern down to Wick, or
shut it, and walk into one to talk: they trade help for lantern oil, never
gold. The widows sell tallow bombs that slick the floor with grease and set it
burning, the punt-folk eel stew and a ride to the stairs down, the choir a
lullaby scroll, a potion of the unseen and what the Warden is tonight; all
three let you sleep safe among them (none of the healing or the ride while
danger is in sight). Bright, they will not talk, and walking
into one again attacks: then all of them turn on you and the trade is gone.

**Uniques, relics and the Warden.** Six named monsters, each with a trick and a
relic, turn up at most once a run in their own districts. Relics change how you
play: a sword that grows with every kill, a cloak that hides you whenever
your lantern is not lighting you, a lens that shines through doors. The Hollow Warden fights in phases.
Lift the Dawnstone and the light comes back: time stands still and the stone asks
how the night ends. END HERE wins on the spot. THE DAWN ROAD carries the stone
home: up every depth to Emberwell for a dawn win worth double the score. The
stone lights you at radius 9 and cannot be shuttered, every depth wakes and
hunts you, hollows climb the stairs after you (a relit city lamp's ring keeps
them off), and nothing takes you up but the stairs: not the lamp line, not a
scroll of recall, not a fall. The night is already won, so falling on the road
still counts as a win. And once you know every page of the Codex, the stone
also offers SET IT BACK: a keeper's win worth half again, which opens the
Archivist, Tamsin Reed's apprentice, who knows every scroll on sight and sees
echoes by Wick light. Not in today's descent or a walked road.

**Relight the city.** Every depth from 2 to 14 has a dead city lamp `Ψ`.
Pour in oil and kindle it from your own lantern: the brighter the dial, the
sooner it catches, and shuttered it holds its heat. The work is loud and the
street comes to look, so pick your moment: when the lamp catches, its first light
makes everything standing in its ring reel and sears it, and things of the dark
worst of all. Set your lantern down first and you kindle it by hand instead: one
heat a turn, and no holding it back. Then it burns for good: a ring where no wanderer comes, a free ride home on the lamp line (and back
down from any lamp post in Emberwell, for a fare), a hop to any other lit lamp
for 5 gold a depth, and a thinner Warden. Light
eight and it cannot drink its hall dark. And the Warden remembers the callings
that beat it: the next delver meets something that has learnt.

**Landmarks.** Each district has two hand-drawn set pieces that may turn up once
a run: a well-shaft whose bucket hauls your things home, a vault of oil barrels
round the Vintner's last cask, a drowned belfry whose bell brings the whole level
running, a lock you can drain, a kiln that melts two blades into one, a choir loft
over a sleeping knight and a tired chandelier, a throne of roots that mends you
and will not let go. Barrels shove and explode, braziers tip, levers pull.
Modders can draw their own in ASCII (MODDING.md, "Landmarks").

**Living floors.** Oil, fire and smoke lie on the floor (and, in the
Chandlers' Ward, tallow grease that never dries). Fire runs along oil and
grease, sets alight whatever stands in it and dies down to smoke that nothing
sees through. You can lay your own: spill oil from your lantern (`p`, 60 oil
and a turn), step back, and throw a tinderstick (Wenna sells them) or a flask of oil,
whose 3x3 burst now leaves the floor burning for a few turns. Lightning that
strikes something standing in water runs on through the water to everything in
it, at half strength, you included. Some weapons have an **art**: a mace or a
great hammer knocks a foe back a step, into a wall, another monster, a chasm or
the fire, and a lamphook strikes two tiles off (`v`) and drags its catch closer.
A gloom drake's frost breath freezes the water it crosses: for ten turns that
ice is a bridge for anything, swimmer or not, and then it cracks and thaws.
Fire melts it sooner.
Hollow hounds and deep ogres fear fire: they will not step onto or beside
burning ground or a brazier, so a thrown flask between you in a corridor holds them back (in the open they walk round it).

**The Chronicle and the Line of the Flame.** Every descent is a night, and the
game keeps them all (`;`). Your flame is lit from the last delver who died and
remembers how they went: dread of their killer, the way down they found, the
hush that snuffed them. Their lantern burns on where they fell for a few nights:
take its oil, take their heirloom, or tend it for the next one. And every kind
of monster gets a page that fills in as you fight it, kill it and die to it:
its tooltip says more each time, and the Chronicle's Monsters tab keeps them all.
At Open or brighter your light may catch an echo of the last night: step in to
watch it, and it may leave a cache, a warning or a page of the Codex, the
city's history, kept at the Drowned Archive in Emberwell. And what you learn
opens the city up: know all but one of a district's entries in the Lore of
Ruin and, once a descent, a guarded vault waits on one of its depths (not in
today's descent, a walked road or with memories off).

**Sound and atmosphere, made on the spot.** No audio files: every sound is made
in code as it plays. Each district has its own bed (cellar drips, a guttering
chandlery, canal water, forge bellows, a choir that is not quite there, creaking
roots, a heartbeat in the hall). Dust drifts in your light, water shimmers, and
the flame flickers when oil runs low. Volumes, Reduce motion and the
auto-explore pace live under *Sound and motion* on the title screen.

## Project layout

Plain ES modules, no build step. The engine never touches the page, so it runs
in Node too (the tests and the bot use it there).

| Path | What it is |
|---|---|
| `index.html`, `css/style.css` | The page and its styles. |
| `css/fonts.css`, `fonts/` | The three fonts, served from this site: unmodified TTFs and their licence, `fonts/OFL.txt`. |
| `manifest.webmanifest`, `icons/`, `sw.js`, `src/offline.js` | Installable and offline: the web manifest and its lantern icons (the PNGs are drawn from `icons/lantern.svg` by `tools/render-icons.mjs`), the service worker, and its registration (published copies only) and the Reload swap. |
| `src/main.js` | Entry point: builds the registry (data, packs, mods) and starts the UI. |
| `src/game.js` | The engine: turns, combat, items, vision, pathing, saving. No DOM. |
| `src/rng.js`, `src/fov.js`, `src/tiles.js` | Seeded randomness; field of view; terrain types. |
| `src/tooltip.js` | Tooltip sections: the extra paragraphs on a monster's tooltip (a carried lantern, what the Warden remembers). |
| `src/describe.js` | Describe surroundings (`D`): a plain summary of where you are and what is round you, for screen readers. |
| `src/mapgen.js` | Level generation: rooms and corridors, caves, the hall, the town; level layers for saving. |
| `src/lantern.js` | The dial, the set-down lantern, the light map, noise and awareness; `walkableAt` and filters. |
| `src/town.js` | Emberwell: shops, the stash, recall, levels kept as you left them. |
| `src/bestiary.js` | Monster abilities from plain data fields. |
| `src/legends.js` | Uniques, relics and boss phases. |
| `src/archery.js` | Slings, bows and crossbows. |
| `src/bounties.js` | The Wick Ledger. |
| `src/districts.js` | Districts, seeded street names and the arrival card (engine side). |
| `src/umbral.js`, `src/echo.js` | Umbral ground, chasms, falls and gloamglass; the knock. |
| `src/photic.js` | Photic temperaments (moths, shy things, eaters, blind hunters, kindled glow), habits and grudges. |
| `src/tells.js`, `src/lore.js` | Telegraphed blows, stagger and callouts; the Lore of Ruin. |
| `src/waterways.js` | Swimming, canal hunters, glass that stops shots. |
| `src/lamps.js` | Dead city lamps, kindling, the lamp line, the starved Warden and the Warden who remembers. |
| `src/landmarks.js` | Landmarks: stamping the hand-drawn set pieces, first sight, and the props (barrels, braziers, levers, chandeliers). |
| `src/surfaces.js`, `src/data/surfaces.js` | Surfaces: oil, tallow grease, fire and smoke on the floor (a saved layer over the tiles), the Chandlers' Ward's grease patches and the goblins' tallow torches, the reaction table, the fire cap, smoke that blocks sight; spilling lantern oil (`p`), the flask's burning oil, the tinderstick, lightning running through water. |
| `src/roots.js`, `src/data/roots.js`, `src/packs/roots.js` | Rootward's roots: root walls that burn (fire beside them, or your lantern held to them with `g`), hanging roots that block sight and hide what stands in them, hollows sealed on first arrival, and burnt roots that grow back while you are away. |
| `src/works.js`, `src/data/works.js`, `src/packs/works.js` | The Wickworks: bellows vents that blast on a beat you can read (warned, timed for travel and the bot), and lamp kilns that refill your lantern once each. |
| `src/ice.js`, `src/data/ice.js` | Ice: water frozen by a drake's breath (the `'freeze'` event), saved per level; swimmers forced out, the thaw, fire melting it. |
| `src/arts.js`, `src/data/arts.js` | Weapon arts on the `hit` event: the mace's and great hammer's shove (walls, other monsters, chasms, fire, oil) and the lamphook's reach and pull (`v`). |
| `src/chronicle.js`, `src/flame.js` | The Chronicle (the lifetime store, pure) and the Line of the Flame: memories and gutterlights. |
| `src/echoes.js`, `src/ui-codex.js` | Echoes of the last night and the Codex: placing and playing echoes, filing pages; the Archive and the book. |
| `src/keeper.js`, `src/data/keeper.js`, `src/packs/keeper.js` | The Keeper ending: SET IT BACK, offered with every Codex page known; the keeper's win and its score; the Chronicle's `keeperWins` (the Archivist's unlock). |
| `src/remnants.js`, `src/data/remnants.js`, `src/packs/remnants.js` | The Remnants: the three peoples' holds (placed on their own seed stream), the parley and its trades for oil, `game.harmless(m)`. |
| `src/secrets.js`, `src/data/secrets.js`, `src/packs/secrets.js` | District secrets: each Lore of Ruin entry's home district, and the guarded vault an open district gets once a descent (dug, taken over or raised on its own seed stream). |
| `src/monsterpages.js` | Monster pages: what you have learnt about each kind, counted per run, kept in the Chronicle, shown in tooltips. |
| `src/gen/` | District map generators: `cellarways.js`, `chandlers.js` (the Chandlers' Ward), `bellwater.js` (canals), `wickworks.js` (the Wickworks foundry), `nave.js` (the Glass Nave), `rootward.js` (Rootward's roots). |
| `src/packs/` | The game's own content packs (`index.js` lists them), set up through the mod api before any mods: `lantern`, `districts`, `flame`, `umbral`, `photic`, `tells`, `waterglass`, `lamps`, `landmarks`, `surfaces`, `ice`, `arts`, `works`, `roots`. |
| `src/data/` | Plain data: monsters, items, perks, ancestries, callings, rooms, shops, districts, memories, sounds, umbral rooms, photic numbers, tells, lore, lamps, the Warden's memory, landmarks (their ASCII maps), and `tuning.js` (the main balance numbers, gathered in one place). |
| `src/render.js`, `src/atmos.js` | Canvas renderer: lighting, animation, effects, edge arrows for dangers off screen; dust, flicker, shimmer and fog. |
| `src/render-umbral.js`, `src/render-photic.js`, `src/render-tells.js`, `src/render-landmarks.js`, `src/render-surfaces.js`, `src/render-works.js` | Render add-ons: umbral outlines, ripples and echo shapes; photic marks and glows; tell hatching, callouts and hitstop; landmark props and stained glass; oil, grease, burning ground and smoke, and cracks in thin ice; glowing bellows vents, their blasts and the kilns' glow. |
| `src/ui.js`, `src/main.js` | Input, panels, dialogs, saving. |
| `src/store.js`, `src/transfer.js`, `src/ui-saves.js` | The one way to browser storage (every lasting key is listed there); the export file format; Export, Import and Undo import on the title screen. |
| `src/ui-lantern.js`, `src/ui-districts.js`, `src/ui-chronicle.js` | The lantern gauge and side blocks; arrival cards; the Chronicle panel and the Night card. |
| `src/ui-umbral.js`, `src/ui-waterglass.js`, `src/ui-lore.js` | Side blocks for umbral ground and swimming; the Lore of Ruin tab, its toast and tell tooltips. |
| `src/ui-lamps.js`, `src/ui-landmarks.js` | The lamp side block, kindling and riding the line, lamp marks in the Shaft; landmark choices, side line and Shaft marks. |
| `src/ui-pace.js`, `src/ui-whatsnew.js` | Auto-explore pace and the performance meter; the What's new card. |
| `src/ui-touch.js` | The phone layout: the pinned health and oil strip, the panel as a drawer, the log sheet, the camera's clear box, the tap guard on sheets that open by themselves. |
| `src/ui-touchctl.js` | Playing with a finger: hold to read, pinch to zoom, the move pad, the Light tray, the touch action bar and More, two taps to aim, touch wording, and `TOUCH_ROUTES` (every key's action has a touch route). |
| `src/ui-tips.js` | The HUD's own tooltips: shown on hover, keyboard focus or a held finger, in place of the browser's `title` tooltips. |
| `src/keys.js`, `src/ui-keys.js` | Keys you can change: the rules (one meaning a key, swaps, fixed keys, Shift and a moving letter runs) and the Keys sheet; the action bar and hint keys follow the changes. |
| `src/cvd.js` | For developers: `?cvd=deut`, `?cvd=prot` or `?cvd=trit` in the address shows the page as someone with that colour blindness would see it (an SVG colour-matrix filter; nothing links to it). |
| `src/audio.js` | Generated sound: effects, district ambience, the title tune, the Sound and motion sheet. |
| `tools/landmark-kit.mjs` | Check your landmark defs, see placement rates, and test one in an open arena. |
| `mods/` | Mods (`index.js` lists them; `example.js` is a worked example). See [MODDING.md](MODDING.md). |
| `src/filemods.js`, `src/ui-mods.js` | Mods loaded from a file on the live site: the import rewrite, the list kept in the browser, loading through a `blob:` URL, and the title screen's Mods sheet. |
| `exercises/`, `tools/exercise.mjs` | Four graded modding exercises (task, starter, solution, check) and the command that grades one. |
| `tools/test.mjs`, `tools/test-*.mjs` | The checks: one file per feature, plus `test-smoke.mjs` (seeded bot runs with save/load replays, and a few runs saved and loaded before every step) and `test-tools.mjs`. |
| `tools/test-all.mjs` | Runs every test file, each in its own process. |
| `tools/sim.mjs` | A bot plays many games and reports balance numbers. |
| `tools/bench.mjs` | Times the engine: milliseconds per turn and where they go. |

## Checks

```bash
node tools/test-all.mjs          # every test file, one per CPU at a time
node tools/test-all.mjs --jobs 1 # one after another
node tools/test-all.mjs lamps    # only the files whose names contain "lamps"
node tools/test-all.mjs --timeout 300  # kill and fail any file still running after 5 minutes (default 600)
node tools/test-smoke.mjs        # just the smoke test: 30 seeded runs, save/load replays, every-step loads
```

To check how something looks to a colour-blind player, open the game with
`?cvd=deut`, `?cvd=prot` or `?cvd=trit` after the address (for example
`http://localhost:8000/?cvd=deut`): the whole page is drawn through that
colour-vision filter, with a label in the corner. It is a developer's tool;
nothing in the game links to it and it saves nothing.

GitHub Actions runs `node tools/test-all.mjs` on every push and pull request
(`.github/workflows/test.yml`). Every push to `main` is also published to the site by
`.github/workflows/pages.yml`: it copies the committed files, stamps
`src/version.js` and `version.json` with the commit and its date
(`tools/stamp-version.mjs`, only in the copy it publishes), stamps the service
worker's version line in `sw.js` and writes `precache.json` (the files kept for
offline play: everything but `tools/`, `exercises/`, dot files, `*.md`, `package.json` and
the files always fetched fresh), and deploys that.
It needs the repository's Pages source set to *GitHub Actions* (Settings →
Pages). The balance guard below is too slow for that:
run it by hand before a merge.

The sim plays whole descents with a bot and reports what happened: the win rate
with a 95% interval, how deep runs get (quartiles, by district), deaths by cause
and by district, oil-starved deaths, average turns, how many runs that reached
depth 11 ran dry at depth 9 or deeper (`deepDry` of `deepReached`; each `--json`
run record has `oilOutDepth`, where the lantern first ran dry, and `oilOutMax`,
the deepest depth it was dry at), and any stuck runs (with their seeds, which
are usually bugs).

```bash
node tools/sim.mjs 200                        # 200 runs as a Wanderer
node tools/sim.mjs 400 --calling all          # every calling in turn
node tools/sim.mjs 400 --calling all --jobs 4 # the same runs, four at a time
node tools/sim.mjs --seed sim-12 --trace      # one run, every decision printed
node tools/sim.mjs --campaign 50              # 50 runs in a row, carrying the Chronicle
node tools/sim.mjs 200 --tune DIAL.2.burn=1.2 --tune wanderEvery=300   # try a number
node tools/sim.mjs 400 --calling all --json > before.json             # save results
node tools/sim.mjs --compare before.json after.json                   # what changed
```

`--tune` takes any name listed in `src/data/tuning.js` (dots reach inside
tables: `TELLS.smash.dmg=4d8`, `WATER.spoil=0.2`). Plain constants are listed
there too, marked as not tunable from the sim. A few go through a filter
instead: `wanderEvery`, `oilBurnMult`, and the Warden's health,
`wardenBaseHp`, `wardenPerLamp` and `wardenMinHp` (the balance lever in
`roadmap.md`). `--compare` says whether a change in win rate is more than chance.

A run counts as a win, a death, stuck or an error. A step where nothing
happened (a level-up waiting in the middle of a step) no longer ends a run
uncounted, and a run that uses up its step allowance before its turn limit is
stuck (`step limit`). The balance guard fails if any run is none of these.
The bot waits up to `WAIT_FOR_MAX` (8) turns for a hunter two steps away to
come to it (it gets the first swing), then goes to it, so a hunter that cannot
reach it (a jelly on the quay while the bot treads water) no longer holds it
for ever.

**The balance guard** checks the standing rules in one go: the win rate over
1000 runs with every calling must be inside 8-12% (it fails outside, or when
the whole 95% interval is outside), no run may get stuck, and `tools/bench.mjs`
must stay under 2 ms a turn at depth 13. It also reports how many runs had the
lantern run dry (`oilOut`, also in every `--json` run record).

```bash
node tools/balance-guard.mjs                  # 1000 runs, 4 jobs: about 15-20 minutes
node tools/balance-guard.mjs 200 --jobs 2     # a quicker, rougher look
node tools/balance-guard.mjs --tune wardenBaseHp=280   # would this number pass?
```

GitHub Actions runs the full guard every Monday and whenever you press *Run
workflow* on the `balance guard` workflow (`.github/workflows/balance.yml`).

**A/B lines.** A behaviour flag makes the bot do something the default bot
does not. Given one, the sim plays the same seeds twice, default bot and
flagged bot, and ends with one line: both win rates with their intervals, the
change in points, and how many seeds only one side won (a paired sign test, so
it can tell a real 1-2 point change from luck sooner than the intervals can).
`--no-ab` plays the flagged bot only.

```bash
node tools/sim.mjs 400 --calling all --landmarks --jobs 4   # the bot uses landmarks
node tools/sim.mjs 400 --calling all --swim --jobs 4        # the bot swims the canals
```

`--landmarks`: the bot pours at the Great Kiln, sits the Root Throne when hurt,
draws from the Last Cask, pulls the levers at Lock-gate Three, the Old Cistern
and (onto foes) the Bellows Gallery, stands in First Dawn's light, tips
braziers onto foes and throws fire at foes beside oil barrels from outside the
blast. It never rings the Drowned Belfry, uses the well bucket, jumps at Saint
Ivo's Steps or shoves barrels, and it never leaves a lamp it is kindling for a
landmark. Without the flag the bot ignores landmarks, as before. A big gap between the two is a tuning signal: humans use them.

`--swim`: the bot swims a canal whenever that is the shorter way. The default
bot keeps out of the water while it carries a spare oil flask (a canal step is
a double step, the lantern is shuttered in the water and each canal step may
cost a flask from the pack), and swims only when there is no dry way on. The A/B line says what that
caution is worth; the bot totals count `swimTurns`, the bot's moves taken in a
canal (both bots count them).

Three flags take a group 6 feature away, so the A/B line says what it is
worth to the bot: `--no-flash` (the bot never flashes; by default it flashes
a close pack of shy or shadow things when it has over 400 oil), `--no-lens`
(it never buys a lens) and `--no-ink` (no night wells, so no
Inkdark). Two more take the bot's newer habits away: `--old-lens` (only the
verdant lens, no Lance, Flash only at shy or shadow packs) and `--no-ranged`
(it never keeps a launcher and drops every arrow); `--no-rite` (group 8) never
pays for Sister Ama's rite of the chosen flame, which needs a Chronicle with five
candles on her wall and a line of the flame, so measure it with
`--campaign`; `--no-cast` (Magic and the Chapel) never casts a spell or says
a prayer, so a wickwright's or votary's A/B shows what its spells or prayers
are worth; `--no-chapel` takes the wayside candles and all devotion out of the
world (a votary then cannot pray at all); `--no-bless` never buys one of
Sister Ama's blessings; `--no-remnants` takes the Remnants' holds out of the
world (the bot never trades with them and walks round them, so expect about 0); `--calling a,b,c` spreads the
runs over just those callings, as `--calling all` does over every one
(`--calling wanderer,lamplighter,sellsword,alchemist,shade,veteran,sapper` replays
the seven callings from before the Wickwright, seed for seed); `--bot-lens <id>` makes
every bot want that lens. Keep `--no-ink` within a point of the default: the Inkdark is meant
to cost about what the slower wanderers give back.

Going back up (the sweep): `--no-revisit` is the world as it was before kept
levels restocked (at most 3 awake newcomers, no XP taper, no hops between lit
lamps, no explore sweep), so `node tools/sim.mjs 1000 --calling all --no-revisit --jobs 4`
measures all of it on the default bot, which keeps to its normal play and
never rides the line. `--grind` is a second bot that goes back up on purpose:
from depth 4, while it is below the level a delver usually has on the next
depth, it climbs two depths (by a hop when it can), looks round each level on
the way down and carries on; short of oil, it rides home for more first and
takes the town post back down, as a player would. The headline bot keeps the 8-12% band; the grind
bot is measured apart and may win up to about 5 points more (`--tune GRIND.<name>=value`
and `--tune REVISIT.<name>=value` change it; `--tune REVISIT.half=1` switches
the XP taper off). The report adds the median level on first reaching depths
5, 9, 11, 13 and 15 (checked against `REVISIT.expect`) and a Revisits line.
Measured over 1000 runs (roadmap group 15): 10.3% with revisits against 10.7%
without, within chance; the grind bot 17.2%, +6.9 points on the same seeds,
over the 5-point cap for now (lamp lighting alone is +1.2 of that, within
chance).

`--dawn` (group 7): the bot takes THE DAWN ROAD whenever it lifts the
Dawnstone (the default bot takes END HERE) and climbs home: it walks to each
depth's stairs up, exploring first if it never saw them, and rests on the
stairs when hurt and nothing is in sight. It does not use lamp refuges. The
report adds a Dawn Road line: how many took the road, reached Emberwell
(with a 95% interval) and fell, and the depths they fell on. The aim is about
1 in 3 home; the levers are `DAWN` and `HOLLOW` in `src/data/dawnroad.js`, both
on `--tune` (`node tools/sim.mjs 1000 --calling all --dawn --no-ab --jobs 4 --tune HOLLOW.hp=32`).
The headline win rate is the same with or without it: lifting the stone is
the win.

**The long-game budget.** `--chronicle empty|veteran|veteran-magic|veteran-v1|file.json` starts every
run from that Chronicle. The veteran (`tools/chronicle-fixtures.mjs`) is forty
nights in: every Lore of Ruin entry you can find today (not the ones still to
come) and every landmark found, 160 lamps lit, three
wins (the Warden remembers three callings) and three deaths since (a line of
the flame and gutterlights). `--band` plays the same seeds from an empty and
from the veteran Chronicle and prints the A/B line and the budget: a veteran
may win at most 2 points more often. The budget line gives a 95% interval for
the gap itself (paired on the seeds) and says OVER only when all of that interval
is past +2 points, and within only when all of it is at or under; otherwise it
says it is not a verdict yet and waits for more runs. The
full report above the A/B line (deaths by cause and so on) is for the veteran
half only, and says so. `--unlocks` makes `--calling all` (and the
ancestry) pick only from what that Chronicle has unlocked, as the character
screen does; from an empty Chronicle that is the Wanderer alone. So
`--band --unlocks` compares Wanderers against a veteran's mix of callings, and
the budget line says so: leave `--unlocks` off for the budget check. The
veteran's remembered wins are an alchemist, a veteran and a sapper, so `--band`
never meets the Warden's memories of a wickwright (half damage from spells in
its first phase) or a votary (the first prayer each phase swallowed).
`--chronicle veteran-magic` is the same veteran whose last wins were a sapper, a
wickwright and a votary; compare it with `--chronicle empty` on the same seeds
with `--calling wickwright,votary` to measure those two memories.

```bash
node tools/sim.mjs 1000 --calling all --band --jobs 4       # the long-game budget check
node tools/sim.mjs --campaign 50 --campaigns 8 --jobs 4 --calling all --unlocks
```

`--campaign N` plays N nights in a row, carrying the Chronicle; `--campaigns K`
plays K such campaigns (one per job at a time) and pools them into windows of
ten nights, each with its interval, then compares the first window with the last.

```bash
node tools/bench.mjs             # ms per turn at depths 3, 8 and 13
```

In the browser, `Ctrl+Shift+P` (or `?perf` in the address, for a phone) shows frame time, frames a second, turn time and the screen's share of it.
See [CHANGELOG.md](CHANGELOG.md) for what changed and when.

## Modding

Monsters, items, callings, rooms, shops, level generators, sounds and rules are
all plain data or small functions, loaded through the same api the game's own
packs use. [MODDING.md](MODDING.md) starts with a table of contents and a set of
lessons in teaching order.

Four graded exercises in `exercises/` (a monster, a hint, a landmark, a tuning
experiment) each come with a starter and a check: `node tools/exercise.mjs 1`
grades `mods/exercise.js` and says what to try next (MODDING.md, "Exercises").

On the published site, the title screen's **Mods** button loads a mod from a
`.js` file: it is kept in that browser, runs from the next reload, and any
descent played with it is marked *modded* in the Chronicle. A mod is code with
the same access as the game, saves included, so load only files you trust. If
one breaks the game, open the page with `?nomods` (MODDING.md, "Loading a mod
from a file").

## Credits

The fonts are Alegreya Sans (The Alegreya Sans Project Authors), IM FELL English
SC (Igino Marini) and JetBrains Mono (The JetBrains Mono Project Authors), each
under the SIL Open Font License 1.1. They are served from this site as the
unmodified files in `fonts/`; the notices and the licence are in
[`fonts/OFL.txt`](fonts/OFL.txt).
