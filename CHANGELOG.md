# Changelog

## Wave 3: relight the city, draw it in ASCII (December 2026)

- **City lamps.** Every depth from 2 to 14 has a dead city lamp `Ψ`. Kindle it with a
  flask or 40 lantern oil and hold the square for six turns (the first one wakes the
  street). A lit lamp is a radius-6 light that keeps wanderers away for good.
- **The lamp line.** Hold a lit lamp's post for 3 turns and it carries you home, free,
  if nothing is hunting you. Emberwell's lamp posts ride you back down to any lit lamp
  for 10 gold a depth. Emberwell grows brighter for every three lamps you light.
- **A starved Warden.** The Hollow Warden loses 6 health a lamp (200, never under 122);
  with eight lit it cannot drink its hall dark. The Wick Ledger posts relight contracts.
- **The Warden remembers.** It learns from the last three callings that beat it: more
  health, armour and a first strike, an oil drain, a shrug at the first potion, sight
  through the shutter, extra shades, or no fear of fire.
- **Landmarks.** Twelve hand-drawn set pieces, two a district, each at most once a
  run: the Well-shaft of Emberwell, the Vintner's Last Cask, the Tallow Exchange,
  Saint Ivo's Steps, the Drowned Belfry, Lock-gate Three, the Great Kiln, the Bellows
  Gallery, the Window of First Dawn, the Choir Loft, the Root Throne and the Old
  Cistern. Props: oil barrels `ö` (shove them; fire sets them off on a short fuse),
  braziers `ш` (tip them), levers `⌐` and chandeliers `¥` (throw something through).
  Modders draw their own in ASCII (MODDING.md), with `tools/landmark-kit.mjs`.
- **Working together.** Barrels boom, the belfry rings, sluices rush and the lamp
  line hums (new `NOISE_SOUNDS` table); relit lamps glow on the map and minimap;
  the Chronicle counts lamps relit and landmarks found, and the Shaft shows both;
  a `bump` filter for mods. Saves are now version 6; older ones are set aside with a
  note on the title screen.

## Wave 2: the dark has a shape (December 2026)

- **Umbral ground.** From depth 3 some levels hide parts of the city that exist only in the
  dark: bridges over chasms to loot ledges, arches through solid rock into sealed caches,
  and shadow stairs that skip the lit ones. Shutter the lantern and they hold. Light one
  while you stand on it and you fall a depth (2d4, never fatal). Gloamglass makes light
  slide off you for a while.
- **The knock** (`q`). Rap on the lantern: the echo maps walls, doors and stairs within 10
  steps, rings hollow on umbral ground and shows the size of whatever is near. Loud.
- **Monsters read the light.** Moths circle a bright lantern instead of biting (and take
  more from your blows while they do), shy things wait at the edge of your light, eaters
  drink a lantern you set down, blind hounds hunt by sound, lampback beetles glow, magpies
  steal a lantern left out of sight. Monsters hurt by other monsters hold a grudge and
  fight it out. New: the Lampless Abbess and her Veil, tallow moths, candlegrubs, gaunts,
  glimmerkin and the lamp-deaf ogre.
- **Tells.** Ogres, golems, drakes, hounds, knights, priests, the Grisk and the Warden wind
  up their heavy blows in plain sight; the tiles about to be hit are hatched in the
  monster's colour. Step out, or hit it hard enough to stagger it. Callouts (STAGGERED,
  DODGED, AMBUSH) and a short hitstop make the big moments read.
- **The Lore of Ruin.** A journal of how the city works, kept between descents (`c`, then
  `→`). Twenty-nine entries; eight unlock the new **Sapper** calling, sixteen earn a title.
- **Bellwater's canals and the Glass Nave.** Bellwater is cut into blocks by deep canals
  with quays and bridges; you can swim, slowly and shuttered, and most hunters cannot
  follow. The Glass Nave is a mirrored cathedral with walls of coloured glass you can see
  through but not cross, and that stop arrows too.
- **Working together.** Every new find teaches its Lore entry; canal ripples splash while
  the knock rings; telegraphed blows stop at glass and freeze canal water; falls are
  counted in the Chronicle; `api.addLore` works in any pack or mod.
- **Balance.** The new systems together made the sim bot win one run in five, so: moths circle for
  4 turns and take a quarter more, shy things lose patience after 10 turns, blind hounds notice
  you from 5 tiles, grudges last 5 turns; tells are rarer but heavier (the ogre's smash 4d8) and
  stagger needs 30% of a monster's health (40% for a boss); the Nave keeps fewer of its monsters
  asleep or out; the Hollow Warden has 200 health and a rarer, heavier chain sweep. A cornered
  monster that cannot run now fights, and a timid one no longer stops your exploring.
- **Saves.** SAVE_VERSION is 5. A descent saved before wave 2 cannot be continued; the
  title screen says so and starts you fresh.

## Wave 1: the lantern, the city, the memory, the sound (December 2026)

- **The lantern is a dial.** Four settings: Shuttered, Wick, Open and Blaze (`[` `]`, `f`
  toggles the shutter). Each has its own light radius, oil burn and the distance monsters
  notice you from. A side-panel gauge shows the setting, the oil and how long it lasts.
- **Set the lantern down** (`d`) as bait: it keeps burning your oil, monsters that see it go
  to look at it, and you can watch its pool of light from the dark. Strike an unsuspecting
  monster from the dark for double damage.
- **Noise and awareness.** Doors, rubble, water, fighting and breaking glass make noise that
  wakes sleepers and draws the curious. A `z`, `?` or `!` over each monster says whether it
  sleeps, searches or hunts.
- **A city of six districts.** The Cellarways, the Chandlers' Ward, Bellwater, the Wickworks,
  the Glass Nave and Rootward, then the Warden's Hall. Each has a palette, its own monsters,
  conditions and lore, and every depth has a street name from your seed. An arrival card
  names the place. The Cellarways have their own map: vaulted cellars joined by arches.
  Uniques now live in their own districts.
- **The Chronicle.** Every descent is a night and the game keeps them all: the Shaft (a
  cross-section of the city), the Wall of Names and the Line of the Flame (`;`, or the
  title screen). A Night card says what changed between descents.
- **The Line of the Flame.** Your flame is lit from the last delver who died and remembers
  how they went: dread of their killer, the way down, a grudge against a unique, and more.
  Their lantern burns on where they fell for a few nights as a gutterlight: take its oil,
  take their heirloom, or tend it.
- **Generated sound and atmosphere.** Every sound is made in code. Each district has its own
  ambience, the title screen has a daily tune, and there are dust motes, flame flicker,
  water shimmer and depth fog. Volumes and Reduce motion are under *Sound and motion*.
- **For modders:** content packs, filters (`api.filter`), new events, level generators
  (`api.addGenerator`), extra level layers, the Chronicle with reducers, flame memory rules
  and the sound tables. See MODDING.md.
- Saves from before this version can't be continued (save version 4). Your lifetime totals
  and past descents carry over into the Chronicle the first time you load, so nothing you
  had unlocked locks again.
- Auto-explore and resting name the monster that stops them and where it is ("Not with the
  tunnel goblin in sight (18 tiles south)"), ignore monsters fleeing from you well off, and the
  camera leans towards a danger that would be off the edge of the view.
