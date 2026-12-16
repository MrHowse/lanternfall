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
once, ever. Press `?` for help in nine short tabs, and hover over any number on the
screen to see where it comes from (hold a finger on it on a phone, or Tab to it).
A danger off the edge of a zoomed-in map gets a red arrow at that edge, and `D`
sums up what is round you, for screen readers. *Text and hints* on the title screen sets the
text size (all of it: log, side panel, action bar, sheets and hints) and turns hints or the guide off (at once, in the descent under way too); *Guided descent* brings the guide back.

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
continued, so it is set aside, not deleted (and so is one that Undo import puts back);
one a newer version saved is taken up again by that version. A file that isn't a Lanternfall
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
little further out), or drag it to look around; your next step brings the
view back. A move pad sits over the map: tap an arrow to step or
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
| `i` `t` `z` `v` | Pack, throw, zap a wand, shoot (or, with a lamphook, strike two tiles off and pull it in; with neither, throw a dagger or stone, your weapon staying in your hand) |
| `c` | Character sheet; `→` (or `r`) opens the Lore of Ruin tab |
| `;` | The Chronicle: the Shaft, the Wall of Names, the Line of the Flame, the Long Night, Monsters and the Codex |
| `q` | Knock on the lantern: the echo maps the walls and rings hollow on umbral ground (loud, one turn) |
| `p` | Spill 60 lantern oil onto your tile and the one beside you (takes a turn); a thrown tinderstick or flask lights it |
| `w` | Lightview on or off (no time passes): every tile in sight shaded by its light (0 dark, 1 lasting light, 2 lit), a dashed square for how far off you can be noticed, and the rules in words; hover a tile for why |
| `e` | Flash (60 oil, a turn): everything in your light is dazzled for a few turns, missing more and unable to shoot; shy and shadow things burn and flee. The wick then needs 20 turns |
| `a` | Lance (30 oil, a turn): aim a beam that lights its line for 50 turns and marks what it touches; a marked thing is seen in the dark and easier to hit |
| `m` | Sound on or off |
| `M` | *Sound and motion*: volumes and reduce motion (also on the title screen) |
| `D` | Describe what is round you (no time passes): where you are, health and oil, what is in sight with distance, direction and how hurt it is, what is underfoot, the stairs and the city lamp once seen; it goes to the log and to screen readers |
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

In a sheet of choices (a level's perks, an altar's gifts, a shop's services, the
Ledger's contracts, the hand for a third ring) the number row picks; the numpad
never does, even with NumLock on, so a move pressed as the sheet opens takes nothing.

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
that teach by doing, help in nine tabs whose key list is built from the game's own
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
24-slot chest (your pack holds 18 things, worn gear included), and the
**Wick Ledger**, a bounty board with three contracts each trip home. The Ledger remembers every contract you finish, paid or not, over every
night: Clerk Odalys Penn gives you a title as the count grows, and trusts a
regular with more work (a fallen delver's lantern to tend at 3, a landmark to find
at 8, someone from your line to avenge at 15; not in today's descent or on a walked
road, where the board is the same for everyone). And the street brightens with
the city below: once every lamp in a district has burned again, on any nights, its
people keep a market stall there, once a trip home: the Cellarways chalk the way to
your next new depth's stairs, and the others trade one of your identified scrolls,
potions, wands and staves, rings, charms and lenses, weapons or armour for one of
theirs of the same kind and about the same worth, for a small fee. A **scroll of recall** brings you back up from any depth and takes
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
Rings and charms give their numbers: a damage bonus counts for blows hand to
hand only (not shots or throws), a light bonus counts half at Wick, and quieter
or noisier pieces say how much more or less often sleepers wake.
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
give up to 150 oil once each. Rootward is overgrown: root walls that burn,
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
slowly and shuttered, and most things hunting you cannot follow. Each stroke may
cost a flask of oil from your pack, so explore and travel ask before every swim,
naming its strokes and the odds (press again to swim), and explore swims only for
something it has seen or to bring you back to dry ground. The Glass Nave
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
At peace they never crowd round you; if you are ever hemmed in, one steps back to
let you by.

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
that beat it: the next delver meets something that has learnt. The long game
teaches it too: once every city lamp has burned again, once the Wick Ledger
calls you Ledger-sworn, and while a kept lamp burns, it comes to the hall with
more health for each (its tooltip lists them).

**Kept lamps.** A lamp you relight stays lit for two more nights: Emberwell's
lamplighters keep it burning. Each night nobody tends it, it loses one, and
after a night the Warden is not beaten it dims the deepest of them. Next
descent it is already lit when you arrive, a safe ring and a ride home (not on
the Dawn Road), and the line stops there once you have been that deep; but it
thins the Warden only if you top it up (`g`, a flask or 40 oil), which makes it
yours, spares it that night's loss and adds a night (three at most): usually
two nights more than leaving it.

**The Warden's long memory.** After your first win the character sheet offers
tiers, each a little harder and worth 10% more score. At tier 1 the Warden
brings two more of the delvers who beat it (patience, more health, where it
has nobody); at tier 2 everything it remembers goes deeper (twice the oil
drunk, two potions shrugged a phase, four shades, fireproof in every phase and
so on); at tier 3 a lamp you relit last night does not thin it again tonight.
A win at a tier opens the next. Today's descent, a walked road and a guided
descent are always tier 0, the Warden as everyone meets it; the tier you chose
last waits on the sheet for your next descent.

**Calling mastery.** Take a calling to depth 6 (a win counts) and the character
sheet opens its second kit: the same calling packed another way, tools swapped
and not power. A Wanderer can go as a Scout with a sling, a Sapper as a Shover
with a mace, a Votary as a Pilgrim with a ferryman's pole, and so on, one for
every calling. The same perks, level and knowledge, gear of about the same worth
and never more potions of healing; the Chronicle counts each calling's
descents, deepest and wins.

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
| `src/ledger.js` | The Wick Ledger remembers you: standing, titles and the contracts it opens. |
| `src/tiers.js`, `src/data/warden-tiers.js`, `src/packs/warden-tiers.js` | The Warden's long memory: opt-in tiers after a win (more winners remembered, deep steps, last night's lamps ignored). |
| `src/mastery.js`, `src/data/mastery.js` | Calling mastery: each calling's second kit (`loadouts` in `src/data/callings.js`), opened at depth 6, and the Chronicle's count of each calling. |
| `src/stalls.js`, `src/data/stalls.js`, `src/packs/stalls.js`, `src/render-stalls.js` | Emberwell's district stalls: shut or open by the Relit City register, the chalked way and trades of like for like. |
| `src/districts.js` | Districts, seeded street names and the arrival card (engine side). |
| `src/umbral.js`, `src/echo.js` | Umbral ground, chasms, falls and gloamglass; the knock. |
| `src/photic.js` | Photic temperaments (moths, shy things, eaters, blind hunters, kindled glow), habits and grudges. |
| `src/tells.js`, `src/lore.js` | Telegraphed blows, stagger and callouts; the Lore of Ruin. |
| `src/waterways.js` | Swimming, canal hunters, glass that stops shots. |
| `src/lamps.js` | Dead city lamps, kindling, the lamp line, the starved Warden and the Warden who remembers. |
| `src/kept.js`, `src/data/kept.js` | Kept lamps: relit lamps the lamplighters keep burning between descents (`chron.keptLamps`), topping one up, the night's-end burn-down. |
| `src/deeds.js` | The Warden remembers more: long-game deeds (all thirteen lamps relit, Ledger-sworn, a kept lamp) that give the Warden more health, told once on the Night card (`chron.flags.wardenDeeds`). The deeds and `WARDEN_DEEDS` are in `src/data/warden-memory.js`. |
| `src/landmarks.js` | Landmarks: stamping the hand-drawn set pieces, first sight, and the props (barrels, braziers, levers, chandeliers). |
| `src/surfaces.js`, `src/data/surfaces.js` | Surfaces: oil, tallow grease, fire and smoke on the floor (a saved layer over the tiles), the Chandlers' Ward's grease patches and the goblins' tallow torches, the reaction table, the fire cap, smoke that blocks sight; spilling lantern oil (`p`), the flask's burning oil, the tinderstick, lightning running through water. |
| `src/roots.js`, `src/data/roots.js`, `src/packs/roots.js` | Rootward's roots: root walls that burn (fire beside them, or your lantern held to them with `g`), hanging roots that block sight and hide what stands in them, hollows sealed on first arrival, and burnt roots that grow back while you are away. |
| `src/works.js`, `src/data/works.js`, `src/packs/works.js` | The Wickworks: bellows vents that blast on a beat you can read (warned, timed for travel and the bot), and lamp kilns that give up to 150 oil once each. |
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
| `src/store.js`, `src/transfer.js`, `src/ui-saves.js` | The one way to browser storage (every lasting key is listed there); the export file format; Export, Import and Undo import on the title screen; two windows of the game sharing that storage. |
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
| `tools/test.mjs`, `tools/test-*.mjs` | The checks: one file per feature, plus `test-smoke.mjs` (seeded bot runs with save/load replays, and a few runs saved and loaded before every step), `test-tabs.mjs` (two tabs of the game in a headless Chromium; it passes with a note when Playwright is not installed), `test-a11y.mjs` (keyboard focus and what screen readers are told, in the same way) and `test-tools.mjs`. |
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
instead: `wanderEvery`, `oilBurnMult`, the Warden's health,
`wardenBaseHp`, `wardenPerLamp` and `wardenMinHp` (the balance lever in
`roadmap.md`), and `wardenMemoryMax`, how many of its winners the Warden
meets at tier 0 (3). The tiers' numbers are `TIER` (`TIER.extra=1`,
`TIER.deepShades=1` and so on). `--compare` says whether a change in win rate is more than chance.
With `--json` the per-seed lines (`--seed`) and `--trace` go to stderr, so the
saved file stays JSON. An unknown `--calling`, `--ancestry` or `--bot-lens` id
stops the sim (exit 2) with the known ids, instead of quietly playing the default.
`BOT_SCROLLS.<name>` and `GRIND.<name>` are the bot's own knobs in `tools/sim.mjs`, not the game's.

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

`--swim`: the bot swims a canal whenever that is the shorter way (fewer steps),
in its own search and in the engine's explore and travel alike. The default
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
bot is measured apart, and grinding pays (`--tune GRIND.<name>=value`
and `--tune REVISIT.<name>=value` change it; `--tune REVISIT.half=1` switches
the XP taper off). The report adds the median level on first reaching depths
5, 9, 11, 13 and 15 (checked against `REVISIT.expect`) and a Revisits line.
Measured over 1000 runs (roadmap group 15): 10.3% with revisits against 10.7%
without, within chance. On the merged game the grind bot wins 16.8% to the
default bot's 9.3%, 7.5 points more on the same seeds (paired 95%: +5.0 to +10.0),
mostly from the extra lamps it lights; about 9 points more is accepted as what
patience and relighting the city are worth.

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

`--tier K` (long game III): every run is played at the Warden's tier K, with
tier K opened on its Chronicle (as for a player who had won there), and the
same seeds are played one tier down too, so the A/B line is what that one step
costs (`--no-ab` plays tier K only). The bot has no rule for tiers: it plays
the tier it is given. Everything is the same until the hall, so only runs that
reach the Warden can change. Aim for 1 to 2 points a step on the veteran:
`node tools/sim.mjs 400 --calling all --chronicle veteran --tier 2 --jobs 2`.
Not every step meets it for the bot: tier 3 measured -0.5 points against tier
2, within chance, because the bot lights about 2.6 lamps a run and the
veteran's register shows only depths 2-5 relit last night. Played as if every
lamp had been relit last night (a player who relights the same depths night
after night), it is -1.25 points. Tier 1 is -1.0 points but not beyond chance;
only tiers 2 and 3 against tier 0 are (roadmap.md, the Warden's long memory).

`--alt-kits` (long game III, calling mastery) is a behaviour flag: every run
starts with its calling's alternate kit, and the same seeds are played with the
standard kit for the A/B line. With `--unlocks` only a kit the run's Chronicle has
opened is taken. The bot plays a kit's gear as it plays found gear, with two
rules of its own. A launcher the run started with (the Scout's sling) is kept and
shot, with its stones, though a sling is worth less than the bot's usual floor
for a launcher; without that rule it sold the stones in town, dropped the sling
on depth 1 and never shot. Likewise an unread scroll the run started with that
the kit's card names (the Scout's scroll of mapping, which the kit does not
teach) counts as what the card says and is never read to learn it; a scroll the
card does not name stays unknown. Without that the bot read it in Emberwell
on every Scout run and went down without it. Aim for within 1 point pooled,
and within chance:
`node tools/sim.mjs 600 --calling all --alt-kits --jobs 2`; then
`--calling sapper` and so on, 200 runs, for any kit that looks off.
Measured (600 runs, default seeds): the standard kits 65 wins, the alternates
69 (+0.7 points; 43 seeds won only by the standard kit, 47 only by the
alternate, sign test p=0.75); that run's Scouts played without the sling, and
the Scout re-measured with it at 200 runs was 14 -> 12 wins (-1.0 points,
p=0.82). That bot also read the Scout's unread scroll of mapping in Emberwell;
kept for below, `--calling wanderer --alt-kits`, 300 runs: 40 -> 17 wins
(13.3%, 95% 9.9-17.6%, against 5.7%, 95% 3.6-8.9%; -7.7 points, paired 95%
-12.0 to -3.4; 34 seeds won only by the standard kit, 11 only by the Scout,
p=0.001), beyond chance. The same seeds before that fix: 40 -> 28 (9.3%, 95%
6.5-13.2%; -4.0 points, p=0.13). The Scout before the fix against after is 25
seeds to 14 (p=0.11), within chance. Those Scouts read the kit's map on arriving at
depth 1 (the rule before the bot scroll pass, below; `--old-scrolls`). Since the sixth bug
hunt auto-explore walks mapped ground as it would unmapped ground, so a map no
longer shortens the bot's level (49 seeds, depth 1: 382 turns and 10.0 kills
without it, 407 turns and 10.2 kills with it; before, a quarter fewer turns). How a player's Scout fares
is unmeasured. At 200 runs each, the three kits that looked off are within chance:
the Lampwright -0.5 points, the Old campaigner -2.5 and the Gloam-runner +0.5.
On the veteran fixture (`--chronicle veteran`, 600 runs) the alternates are
+1.2 points (69 -> 76, p=0.52), and the kits that looked off there are within
chance at 200 runs (the Old campaigner -1.0, the Pilgrim 0, the Lampwright -0.5,
the Gloam-runner -3.5). A veteran who picks each calling's better kit gains at
most about +0.8 points on these numbers, none of it beyond chance; the campaign
band was not checked (roadmap.md, calling mastery). These kits were measured before the sweep's
balance batch: the Veteran's two kits now both start at level 2 with one perk
(the Old campaigner too), and the Lamplighter's standard kit carries two potions
of healing (the Lampwright one, to stay within a quarter of its worth), so these
figures are not re-measured. These figures are from before the bot scroll pass.

`--old-scrolls` (the bot scroll pass: the parked Archivist tuning and the
Scout's map) is a behaviour flag: the bot reads its scrolls as it did before
the pass (the sweep's rules), so the A/B line is what the pass is worth. The
rules are the same for every calling, and each part has a knob in `BOT_SCROLLS`
(`tools/sim.mjs`; `--tune BOT_SCROLLS.mapDeep=9` and so on). A known scroll of
mapping is read only on a level the bot has not mapped before (the sweep's
rule) whose stairs down it has not seen: on depth 11 or deeper (`mapDeep`, the
Glass Nave down), or, at any depth, when it carries less than 600 oil, lantern
and flasks together (`mapOil`; not while recall hums or when it is about to
read recall home, nor on a `--grind` trip, which fetches oil its own way). Above depth 11 it keeps its maps. It never reads one in
Emberwell, on the Warden's depth or on the Dawn Road, and never on a trip back
up a level it left by its stairs; when exploring ends with no stairs seen it
still reads one (else teleportation). Before the pass it read a map on every
new level, so the Archivist and the Scout, whose kits hold one, spent it on
depth 1. Since the sixth bug hunt a map no longer shortens a level (exploring
still walks the mapped ground), so what a map buys is the stairs down: once
its oil is under 250 with no flask left the bot stops exploring and walks
straight to them, and below 30% health with no potion of healing it can take
them to get away when they are near (the sweep's stair escape). With `--tune
BOT_SCROLLS.dead=1` it also reads the four scrolls it has no other rule for (`dead`): naming when it
is safe, before it drinks a potion or reads a scroll to learn it, whenever it
carries an unknown kind or untried gear; binding in a big fight at two or more
threats not yet slowed; kindling in a big fight with two or more things beside
it, out of the water and with no oil barrel near (a burning thing sets one
off); and radiance as soon as it is safe below. That part is off by default
(`dead: 0`), so the bot still carries all four the whole run, as before: it
was what moved the headline, and it took it out of the 8-12% band (below;
roadmap.md, Parked, holds the choice).

In an emergency (low health and no potion of healing) the bot reads no escape
scroll at a thing that flees, since dread or the bell has already sent it off
(`tidy`); a scroll of teleport is still read only below 30% health, after the
stairs, a bell or a wand (the sweep's rule). A hooded thing beside it still
sees it, so a hood is no escape: it still counts when the bot weighs an escape,
and the bot reads no lampblack at what is already hooded. It reads slipping only when the turn the hop buys has a
use: a drink that needs nothing beside it (mossmilk while not mending, vigour,
an unknown potion to gamble on), or a scroll of recall already humming. The bot
does not run, so without one, what was beside it is back in a turn or two. It
also reads the lamplit eye at a great one not yet marked (`eyeBoss`): the
Warden's fight is long, and the mark lasts 30 turns. The eye at two or more
unmarked threats, false dawn, storms and hoarfrost are read as before.
Measured, as shipped (`dead: 0`): `node tools/sim.mjs 800 --calling all
--old-scrolls --jobs 4` gives 11.9% (95/800, 95% 9.8-14.3%) against 9.4%
before the pass (75/800, 95% 7.5-11.6%), +2.5 points, 47 seeds won only by the
new bot and 27 only by the old (sign test p=0.027), 0 stuck; the balance guard
on it 11.7% over 1000 runs (95% 9.9-13.8%), inside the band. With `dead=1` the
same 800 seeds gave 13.5% (108/800, 95% 11.3-16.0%), +4.1 points (67 against
34, p=0.001), over the band, and with one part off at a time (400 runs each,
the Archivist and the Wanderer) all of that gain went with `dead`: with the
maps, `tidy` or `eyeBoss` off instead it stayed (+3.3 to +4.8 points), and
with `eyeBoss` off not one win changed on either calling. The
Archivist, 400 runs (`--calling archivist --old-scrolls`): 3.5% (14/400, 95% 2.1-5.8%)
against 4.8% (19/400, 95% 3.1-7.3%), -1.3 points, 14 against 19 (p=0.49); with
`dead=1` 8.0% (32/400, 95% 5.7-11.1%), +3.3 (30 against 17, p=0.079). The
Wanderer, 400 runs: 10.0% (40/400, 95% 7.4-13.3%) against 11.0% (44/400, 95%
8.3-14.4%), -1.0 points, 12 against 16 (p=0.57); with `dead=1` 14.5% (58/400,
95% 11.4-18.3%), +3.5 (34 against 20, p=0.076). The Scout against its old
rules, 300 runs (`--calling wanderer --alt-kits --no-ab`, with and without
`--old-scrolls`): 7.7% (23/300, 95% 5.2-11.2%) both ways, 21 seeds won by each
side only (p=1.0); against the standard kit, both with the new rules, 11.3%
(34/300, 95% 8.2-15.4%) for the standard kit and 7.7% for the Scout, -3.7
points, 29 seeds won only by the standard kit and 18 only by the Scout
(p=0.14). The veteran, 600
runs (`--calling all --chronicle veteran --old-scrolls`): 11.0% (66/600, 95%
8.7-13.8%) against 10.3% (62/600, 95% 8.1-13.0%), +0.7 points, 26 seeds won
only by the new bot and 22 only by the old (p=0.67), against +2.2 for a new
player on the same seeds, so the long-game budget moves by about -1.5;
`--band`, 1000 runs: the veteran wins -1.1 points more than a new player
(10.6% against 11.7%, 95% interval -3.7 to +1.5), within the +2 budget, both
inside the band. The
grind bot with and without the pass, 400 runs (`--grind --no-ab`): 13.8%
(55/400, 95% 10.7-17.5%) against 14.8% (59/400, 95% 11.6-18.6%), -1.0 points,
23 seeds won only by the new bot and 27 only by the old (p=0.67), 0 stuck and 0
errors on both sides.
Before the build, on 60 fresh seeds and the code before the sweep and the
sixth bug hunt, the Archivist with the four scrolls read and maps kept for
depth 11 won 7 against 1 (directional only, p=0.07).

`--no-vigils` (long game III, kept lamps) is a behaviour flag for the world: no
lamp is kept lit (`game.noVigils`), so `--chronicle veteran --no-vigils` A/Bs
kept lamps on paired seeds (the veteran keeps depths 2-5). The default bot tops
up a kept lamp it finds under the same conditions as a relight, and otherwise
meets them only as the world; it never rides the line. `--ride` (also a
behaviour flag) rides it: home from a lit lamp within 40 steps when it wants to
go home (from depth 2, with 80 gold to spend), instead of reading recall, and
back down from a lamp post to the deepest line depth above its own deepest. With an empty Chronicle there are no
kept lamps, and every run plays as before. Measured (600 veteran runs,
`--calling all --chronicle veteran --no-vigils`, paired seeds): with kept lamps
12.5% (75/600), without 11.5% (69/600), +1.0 pts for kept lamps, within chance
(46 seeds won only with them, 40 only without, p=0.590). With everything in
(1000 veteran runs against the empty Chronicle, paired seeds), the veteran was
12.8% against 10.3%, +2.5 points: over the +2 long-game budget, which the
Warden's counterweight (`--no-deeds`, below) and the fuller veteran fixture
brought back to +0.7. `--ride` on the
veteran (300 runs): 12.3% to 14.3%, +2.0 pts, within chance (p=0.109).

`--no-deeds` (long game III, the Warden remembers more) is a behaviour flag for
the world: the Warden learns no deeds (`game.noDeeds`), so `--chronicle veteran
--no-deeds` A/Bs the counterweight on paired seeds. The bot ignores deeds (they
only make the Warden tougher in its hall), so every run plays the same until the
hall. `--tune WARDEN_DEEDS.hp=N` sets the health each deed adds; `hp=0` plays as
`--no-deeds`. Measured on the veteran (1000 runs, `--calling all`, default
seeds; every run plays the same until the hall, so the 253 runs that reached it
were replayed at each health): no deeds 12.2%, 5 a deed 12.3%, 10 a deed 11.0%,
15 a deed 10.1%, 30 a deed 8.1%, against 10.3% from an empty Chronicle. The
default is 10, by the design's rule: the smallest health that leaves the
veteran at most 1 point over an empty Chronicle, never under 8%. With it the
veteran is +0.7 points (95% -1.7 to +3.1, p=0.626, within chance), inside the
+2 budget and the 8-12% band. With no deeds it was +1.9, and at 5 a deed +2.0
(`node tools/sim.mjs 1000 --calling all --band --jobs 2`: empty 10.3%, veteran
12.3%, outside the band). Each 5 health is roughly a point off the veteran's
rate (roadmap.md). Confirmed at 10, and the stalls alone on the same veteran:
`node tools/sim.mjs 1000 --calling all --chronicle veteran --no-stalls --jobs 2`
gives 11.0% with the stalls (the sweep's hp 10 run for run) against 10.2%
without, +0.8 points for the stalls (45 seeds won only with them, 37 only
without, p=0.440, within chance).

**Round ten (the pack and the fight).** The bot ignores `v`'s throw by hand: it
calls `fireAt` and `throwItem` itself and never throws daggers or stones (slingers
kill about 1% of its runs). It ignores the ring and charm texts and the damage
floor in the display too (text only; no rule reads them). The bot reads the
pack's size (`INV_MAX`) where it decides what to carry home to sell and when to
leave junk lying. A pack of 22 was built and measured, and it moved the bot's
rate more than the band allows, so the pack stays at 18 (the figures are under
"Round ten, measured" below). One new rule came with the bigger pack and stays
with 18: on seed sim-39 a magpie seen from one tile
and not the next pulled the bot between fighting it and walking to a dead lamp
for ever, so a live threat seen on the last two steps and now out of sight
stops the walk to a lamp as one in sight does (`Bot.threatSeen`, read in
`Bot.relight`; it counts towards `LAMP_BAIL_MAX`, after which the bot leaves the
lamp for that level). Measured on 200 paired runs against the pack of 22 alone:
it changes 14 runs, wins stay 24, lamps lit a run 2.30 to 2.28, and no run is
stuck (sim-39 now dies to a stone golem on depth 11).

**Round ten (water and the Remnants).** Explore, its sweep and travel now ask
before every canal trip that could cost a flask. The bot answers yes at once: the
Bot constructor wraps `exploreStep` and `travelStep` once, and a result that
matches `SWIM_ASK` is answered by calling the step again on the same turn, as the
bot got past the old once-a-level question. It keeps dry while it carries more
than one flask (`avoidWater`), unless it found no dry way to the stairs on that
level (`swimDepth`, set by a `travel:` or `no-stairs` stall). So it meets the
question with one flask, or with any number on such a level. Explore's new rule
(it swims only for a seen item or back to dry ground, never to bare ground across
the water) reaches it whenever `avoidWater` is off: with one flask or none, and
on such a level. It ignores the
Remnants' new manners (it never trades and treats them as walls). `Bot.boxedIn`
stays, as a fallback: the game now frees only a seal of all eight cells round
you (`game.hemmedIn()`), while `boxedIn` acts on any way out the people cut off
(one walked home into the hold's neck, hunters held behind them, as on sim-277);
it fired in no run of the A/B below, nor on sim-284, where it once fought out. The
vent rule in `pathTo` (only a vent beside you is dodged) reaches the bot through
the engine's explore and travel; its own searches keep their own vent rule
(`ventDanger`). Measured on 200 fresh seeds (`node tools/sim.mjs 200 --calling all
--jobs 2 --json --seed-prefix oilab`), this batch against the commit before it:
wins 37 to 34 (18 seeds won only before, 15 only after, p=0.73), 0 stuck, 0
errors, dry at least once 58 to 42 (23 against 7, p=0.005), average turns 8468
to 8070. A third run with the vent rule alone splits it: the vent rule 58 to 51
dry (p=0.25) with wins unchanged, the canal and Remnant changes 51 to 42 (p=0.12)
with wins 37 to 34 (p=0.72); neither alone is clearly real.

**The oil signal (round ten: recorded, no change).** The guard's "ran dry" line
rose with the sweep (the 1000-run headlines before and after it, same seeds):
dry at least once 248 to 316 (sign test p < 0.001), deaths with the lantern dry
71 to 95 (p about 0.07, not clearly real), average turns 7058 to 8070. About 20
of the 68 extra dry runs come from runs reaching deeper (at each deepest depth's
old dry rate, 268 would be dry). At the same run length the dry rate did not
rise (6000-9000 turns: 34.7% to 31.4%); the rise is in the long runs (9000-12000
turns: 35.4% to 43.0%; over 12000: 46.0% to 56.9%). About a quarter of it is the
bot sweeping restocked levels above its deepest on its walk back down from
town: those levels took 6.2-7.6% of its turns and oil. A pass-through rule (on a
level above its deepest with the stairs known, go straight to them) was
measured: on 200 fresh seeds dry 66 to 58 (12 against 4, p=0.077) and wins 28 to
25; pooled over 400 runs dry 29 against 7 (p=0.0003) and wins 48 to 44 (about -1
point, not shown to be real). It was not taken: the dry line is information
only, a player walking back down past restocked levels may well explore them,
and the headline sat at 9.2% on the round's base (10.0% as round ten ships),
low in the 8-12% band, where a point of wins matters more than the dry line. The kilns' oil went up (150 to 190 a kiln), so
the economy is not short at a given depth. The rule is in roadmap.md's Parked
section.

**Round ten (the phone).** The bot ignores all of it (UI only): dragging the map
to look around (`renderer.panBy`, `renderer.pan`), the clear box counting a hint
or Lore of Ruin toast, the arrival card going at a finger's first touch, the
quiet focus after a sheet closes, the 44 px controls and the sticky way out of
the Character sheet and Help. The new hint (`touch-pan`) reads
`game.touchControls`, which only the browser sets, so the bot never sees it.
The 200-run sim (`node tools/sim.mjs 200 --calling all --jobs 2 --json`) is
identical run for run before and after this batch.

**Round ten, measured.** Every run is `node tools/sim.mjs 1000 --calling all
--jobs 2 --json` on sim-0..999, paired seed by seed with the round's base
(2b42edb: 9.2%, 92/1000, 95% 7.6-11.2%). The pack of 22 with all of round ten:
14.9% (149/1000, 12.8-17.2%), +5.7 points (104 seeds won only with it, 47 only
on the base, sign test p<0.001); 21 places: 14.4% (12.4-16.7%). Both are over
the 8-12% band, so the pack stays 18 and the round ships with the hint, Help and
README teaching only: 10.0% (100/1000, 8.3-12.0%), +0.8 points against the
base (paired 95% -1.3 to +2.9; 64 seeds against 56, p=0.52), 0 stuck, 0
errors, lamps lit a run 2.137 (the base 2.162). Against 18 places on the same
seeds, the pack of 22 is worth +4.9 points (101 against 52, p<0.001), much more than
the designer's 200-run guess of 1-2. Grisk's smaller band on depth 4 was measured
on the base alone (10.5%, +1.3 points, p=0.060; depth 4's hazard 6.3% to 4.6%)
but Grisk himself still killed 12 there, over the plan's gate of 10, so it was
dropped. `--band` on what ships: empty 10.0%, veteran 12.6% (10.7-14.8%), +2.6
points (95% +0.1 to +5.1, p=0.046), not over the +2 budget by the rule below
(the interval reaches back inside it) but past it as a point estimate. The
base measured the same way is +1.2 (veteran 10.4% against 9.2%, 95% -1.2 to
+3.6), so round ten lifts the veteran 2.2 points (p=0.049) and a new player 0.8
(p=0.52); it was not split by item, and roadmap.md's Parked section has it. Drowned shamblers killed 52 runs, hollow
hounds 48 and deep ogres 65 (within the 1.5x the shamblers were watched for).

**The long-game budget.** `--chronicle empty|veteran|veteran-magic|veteran-v1|file.json` starts every
run from that Chronicle. The veteran (`tools/chronicle-fixtures.mjs`) is forty
nights in: every Lore of Ruin entry you can find today (not the ones still to
come) and every landmark found, 160 lamps lit (four a night in turn round all
thirteen, so every district stall is open and the last nights' lamps are still
kept), a contract finished every night (Ledger-sworn), every calling past depth
6 (every second kit open), every Codex page, three
wins (the Warden remembers three callings, and every deed) and three deaths since (a line of
the flame and gutterlights). Before long game III's last item the veteran lit
the same four lamps (depths 2-5) every night and finished no contracts, so
`--band` figures from before it are not comparable with later ones. `--band` plays the same seeds from an empty and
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
