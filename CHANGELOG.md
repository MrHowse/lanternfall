# Changelog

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
