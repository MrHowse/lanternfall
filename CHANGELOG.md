# Changelog

What changed, newest first, written for players. Each entry ends with a short
*For modders* note on what a mod can now do.

## The pack, the canals and the phone (December 2026)

- **Where to put what you carry.** When your pack is nearly full, the hint now
  points to the chest at your lodging as well as the shops, and Help says how
  many places your pack has: your pack still holds 18 things (what you wear
  counts). A pack of 22 was tried, but it made the game too easy in testing,
  so it stays 18.
- **Throw without letting go of your sword.** With no sling or bow in hand,
  the shoot key (or Shoot on a phone) now aims a spare dagger, or else a sling
  stone, by hand; press it again (or Enter) to throw. Your weapon stays in your
  hand. The old message said stones were no use by hand: they are, and it now
  says so. A new hint comes up the first time something that keeps its distance
  shoots you while you hold no bow, and Help's Fighting tab says throwing keeps
  your weapon in hand and a thrown dagger does 2 more damage.
- **Rings and charms say exactly what they do.** A damage bonus now says it
  counts for blows hand to hand only (not shots or throws); a light bonus says
  what it gives at Wick, where it counts half; quieter and noisier pieces say how
  much less or more often sleepers wake (the felted ring 38% less, the
  cutpurse's farthing 43% more). The Wreath of Heartmoss heals three times as
  fast in any lasting light (a lit room, glowing moss, a relit lamp's ring), as
  it always did; the rime ring, glint ring, Ember Heart and tinderbox talisman
  give their numbers. The damage you see never reads below 1, as a landed blow
  never does (a felted ring on a dagger shows 1-3, not 0-3). Help's Lantern tab
  adds that Wick halves light bonuses.
- **Canals ask before every swim.** Explore, its look round a level that has
  filled up again, and travel now ask before each swim that could cost you a
  flask, not only the first on a level, and the question says how many strokes
  it is and that each has a 1 in 10 chance to take a flask. Press the same key
  again to swim; one question covers the whole trip, even over two canals. Say
  no by doing anything else and the next swim asks again (before, a question
  you turned down was spent for the level). Explore no longer swims out to bare
  ground across the water: it swims for something it has seen, or to bring you
  back to dry ground from an island, says when the rest lies across the water,
  and climbs out if you are in the water with nowhere worth swimming to. A new
  hint comes up the first time the canal takes a flask, and Help's City tab says
  you are asked.
- **The Remnants never pen you in.** At peace they no longer drift into the
  cells round you while you rest, and if you are ever hemmed in, one steps back
  at once to let you by, and says so (with a hint the first time). Before,
  resting in a corner of their hold could wall you in for good, and with a dry
  lantern every bump only opened talk: there was no way out.
- **Explore no longer dithers in the Wickworks.** A vent about to blast far down
  its way made explore turn round for a turn and then back, until it stopped
  with "Explore can't settle". Now only a vent beside you is stepped round (one
  further off has blasted before you get there); travel and explore still wait
  a turn rather than step onto one about to blast.
- **Look around on a phone.** Drag the map with one finger to see past the
  edge of the view; your next step, wait or run brings it back. A tap, a hold,
  a pinch, the pad and the edge swipe for the panel work as before. A new hint
  teaches it from depth 2, and Help's Touch tab and What's new say so.
- **Smaller fixes on a phone.** The camera keeps you below a hint or a Lore of
  Ruin find while it shows (the first hint sat on you on an iPhone), and a
  find's card is as wide as the screen allows instead of a tall half-width
  column. The arrival card goes at your first touch, and the touch still acts
  (a pad tap under it was lost on a phone turned sideways, and a tap on the pad
  left the card up). The Character sheet's Close and Help's last row of buttons
  stay in view while the sheet scrolls (Close was half a screen below the fold;
  Help's row is one row, swiped sideways for the rest). The Chronicle's and the
  Character sheet's tabs, the small buttons (Mods on the title screen, Turn on,
  Turn off and Remove in Mods, Give up on the town board) and the map zoom's −
  and + are now a full finger's size.
- **No tip left hanging.** Closing a sheet no longer leaves its button's tip
  up (Help's "Help (?)" after Esc); focus still goes back to the button, and
  Tab shows tips as before.

### For modders, the bot and tools (round ten)

- `quickThrow(list, def, worn)` in `src/ui.js` picks what `v` throws with no
  launcher; the refusal is `FIRE_TEXT.none` in `src/archery.js`. A throw that
  `v` started records `targeting.via = 'fire'`, so a second `v` lets fly. The
  bot ignores it (it calls `fireAt` and `throwItem` itself). New hint
  `keep-away`.
- `blowRange(stats)` in `src/rng.js`: the damage a blow shows, never below 1.
  `FIELD_WORDS` (`src/data/affixes.js`) now says `dmgBonus` is hand to hand,
  how much a `light` bonus gives at Wick, and stealth as a percentage. MODDING.md's
  item fields say so, and `mossRegen` reads "a tile of lasting light". The bot
  ignores it (text and display only).
- The `200`-run sim (`node tools/sim.mjs 200 --calling all --jobs 2 --json`) is
  identical run for run to the round's base with these two changes.
- The pack is `INV_MAX` (src/game.js), still 18; every check and text reads
  it (Help Basics, the hint's threshold, and a What's new clause that shows
  only while it is above 18). A pack of 22, then 21, was built and measured
  (1000 runs `--calling all`): 14.9% and 14.4% wins, over the 8-12% band, so
  the ladder kept 18 with the teaching only (10.0%; roadmap.md section 16 and
  README's "Round ten, measured" have the figures). No `SAVE_VERSION` change.
- Bot rule (sim-39, which a pack of 22 got stuck on: a magpie seen from one
  tile and not the next pulled the bot between the fight and the walk to a dead
  lamp for ever): a live threat seen on the last two steps and now out of sight
  stops the walk to a lamp as one in sight does (`Bot.threatSeen`, in
  `Bot.relight`), and counts towards leaving the lamp for the level.
- Canals (src/waterways.js): explore and travel ask before every canal trip,
  naming its strokes and odds (`MSG.askSwim(n, how, k)`, k the canal cells on
  the whole path); a declined question is no longer spent; one yes covers one
  trip (`game.swimYes = { key, turn }`, transient, never saved); explore swims
  only for seen items it wants (`game._exploreWanted`) or to get home
  (`game.mainland()`), climbs out of the water when there is nothing to swim
  for (onto the nearest seen dry ground when the mainland is out of known reach,
  as after a fall or a teleport), and says when bare ground is left across the
  water (`MSG.wetLeft`). `s.swimAsked` is no longer written; old saves keep it, unread. No
  `SAVE_VERSION` bump. New hint `canal-flask`. Bot rule: `SWIM_ASK`
  (tools/sim.mjs) answers the question at once, from a wrapper round
  `exploreStep` and `travelStep`.
- The Remnants (src/remnants.js): `game.hemmedIn()`; a member beside a
  hemmed-in player steps back at once (never onto the hold's doorway cell),
  logs `REMNANT_TEXT.makeRoom(name)` and pushes its `'move'` effect with
  `room: true` (new hint `remnant-room`); no idle step ends beside you. The bot
  ignores it; `Bot.boxedIn` stays as a fallback for other seals.
- `pathTo` (src/game.js) dodges a Wickworks vent due next turn only when it is
  beside you (seed dry-41, depth 9: explore turned back and forth on a far
  vent's beat). The bot meets it through the engine's explore and travel.
- Help's City tab is at 279 of its 280 words after this round's trims: the next
  change to it must trim something.
- Measured, 1000 runs `--calling all` paired with the round's base (9.2%): the
  round as it ships is 10.0% (8.3-12.0%), +0.8 points (p=0.52), 0 stuck, 0
  errors; the pack of 22 was 14.9% and 21 places 14.4%, over the band, so the
  pack stays 18; Grisk's smaller band on depth 4 (10.5% alone) was dropped by
  its gate (Grisk still killed 12 on depth 4, the gate was under 10). `--band`:
  veteran 12.6% against 10.0%, +2.6 points (95% +0.1 to +5.1), not over the
  budget by the guard's rule (the base: +1.2, veteran 10.4% against 9.2%). README's "Round ten, measured" and roadmap.md
  section 16 have the figures.
- The plan's A/B (200 fresh seeds, `--seed-prefix oilab --calling all`), this
  batch against the one before: wins 37 to 34 (p=0.73), 0 stuck, 0 errors,
  dry at least once 58 to 42. The oil signal (the guard's dry line rising
  with the sweep) is recorded in README's bot section, with the pass-through
  rule that was measured and not taken (roadmap.md, Parked).
- The phone (UI only; the bot ignores all of it, and the 200-run sim is
  identical run for run before and after): `renderer.panBy(dx, dy)` and
  `renderer.pan` (src/render.js; `camAim` adds the pan, a new level or game
  clears it) and the gesture reducer's new out `{ pan: [dx, dy] }`
  (src/ui-touchctl.js `touchGesture`: a finger past `MOVE_PX` pans instead of
  `'cancel'`; a first finger in the right edge's `EDGE_PX` on a phone does not);
  the UI clears the pan after the next turn or step (`ui.panKey`). New hint
  `touch-pan`. `ui.syncInset()` counts an open `#hint-toast` or `#lore-toast` on
  a phone (`TOAST_SLIDE`, src/ui-touch.js; a MutationObserver on `#stage`
  re-measures). `focusOpener` gives focus back with `UI.quietFocus` set, so no
  tip shows. The arrival card goes at a finger's `pointerdown` on the stage or
  the bar (`html.touch #district-card .plate` takes no touches). CSS: the coarse
  block's 44 px for `.lore-tabs`, `.chron .tabs`, `.btn.mini`, `#rd-zout`,
  `#rd-zin`; the PHONE block's sticky `#sheet .btns:has(> #ch-close)` and
  `#sheet .help-foot` (one sideways row on touch). MODDING.md's camera paragraph
  says so. Tested in Chromium with Playwright's iPhone 15 (both ways up), Pixel
  7 and iPhone SE descriptors only; real iOS Safari (a click after a moved touch,
  implicit pointer capture, sticky inside the sheet) is unverified. On the
  320 px iPhone SE (2016) at Text size Large the first hint still covers you
  (22 px; 161 px before); at Normal it now clears by 1 px.

## Back up the stairs, and on your phone (December 2026)

- **Going back up makes you stronger.** Levels you leave now fill up again while
  you are away: one newcomer for every 150 turns or so, up to 4 plus half the
  depth a visit, from that level's own kinds, asleep as a new level's are, well
  away from you, the stairs and a lit lamp, and now and then with a pile of
  gold. Explore looks in the rooms of a level that filled up before it says
  *Explored*. Things far beneath your level teach you less: full experience up
  to a level past what a delver usually has at that depth, then half for every
  level more, down to nothing (uniques, the Warden and the Dawn Road are never
  cut). Tooltips say *little to learn* or *nothing to learn* before you fight.
  And a lit lamp's post now carries you to any other lit lamp, up or down the
  line, for 5 gold a depth: the same three-turn hold as the free ride home, and
  you step out inside the other lamp's ring (a choice with more than four
  options now shows them as short rows, so a long line fits a phone). Two new
  hints and a line in Help teach it. The default bot keeps its normal play and
  never rides the line; a second bot, `--grind`, goes back up on purpose and is
  measured apart. *For modders:* the `REVISIT` table (`src/data/revisit.js`, on
  `--tune`), the `'xpTaper'` filter, `game.xpTaper(m)`, `game.pickMonster(depth,
  no)`, and the sim's `--grind` and `--no-revisit` (MODDING.md, "Going back
  up").
- **Every lamp on the line has a key.** With ten or more lamps lit, a post's
  list runs past 9: those rows now show and take the letters a, b, c and d
  (in Emberwell's post too). *For modders:* `choiceKey(i)` and
  `choiceIndex(key)` in `src/ui.js` are the one place a choice's keys come from.
- **A play screen made for a phone.** Under 600 px wide, or a phone on its
  side, the play screen fits and no longer scrolls (before: 1600 px of page on
  an iPhone 15, the health bar below the screen). Health, oil with its turns
  left at the dial, and the lantern sit in a strip pinned over the map (a tap
  on health opens the character sheet); the log shows two lines and a tap opens
  all of it; the actions are one row of 44 px buttons that scrolls sideways.
  The side panel is a drawer, opened by ☰ or a swipe in from the right edge,
  shut by a tap beside it or a swipe back. On its side the map takes the
  screen (13 rows on an iPhone 15 against 8) with the strip, log and actions in
  a column. The camera keeps you centred in the part of the map nothing covers.
  Windows 601-900 px wide (an iPad upright) now keep a 240 px side column
  instead of stacking the panel below and scrolling; above 900 px the layout is
  unchanged. Every control is at least 44 px under a finger, the dial's notches
  included, and key labels hide where there is no keyboard. Text size Large
  also enlarges the strip and the depth line, which stays on screen on its side
  too.
- **No more perks picked by accident.** A sheet that opens by itself (a level
  gained, a choice, a shop) ignores clicks and taps for 450 ms; keys are never
  held back.
- **iPhone care.** The page fills the screen past the notch, an opaque 180 px
  Home Screen icon, no double-tap zoom, no page pinch during play on a phone (a tablet keeps it), no zoom when
  a text field takes focus at Text size Small, sheets sized to the visible
  screen, and sound that starts on the first tap and comes back after a call.
  On an iPhone the title screen says the Home Screen app keeps its own saves,
  asks the browser once to keep the Chronicle, and Export in the app offers the
  share sheet or text to copy. Putting on or taking off gear saves at once.
  Real iOS Safari is not yet checked: Chromium's iPhone sizes stand in.
- **Lighter turns.** The log now writes only its new lines and scrolls on the
  next frame, the panel is not drawn while its drawer is shut, a phone draws
  the terrain without the large cache, and no sounds are built while the sound
  is waiting for a first tap. In Chromium at iPhone 15 size with the CPU slowed
  4 times, the screen's share of a turn went from 31-47 ms to 7-10 ms (95th
  percentile, exploring) and a busy fight turn from 62-120 ms to 28-37 ms.
  `?perf` in the address turns on the performance meter, which now also times
  the screen. The Pack opens on the first thing to use, not the weapon in hand.
  A Touch tab in Help, a once-only hint about ☰ and a line in What's new teach
  it. *For modders:* `src/ui-touch.js`, `renderer.inset` and `insetBox`,
  `ui.sideHidden()` and `ui.sideStale`, `logPatch` (MODDING.md, "The phone
  layout").
- **Every command by touch.** Where a finger is the only pointer: hold a finger
  on a square, a monster or a panel row to read it (the lift no longer
  travels, and the next tap only puts the card away); pinch the map to zoom (a
  phone you have never zoomed on starts at 22, about 18 squares across on an
  iPhone 15 instead of 15); a move pad over the map's corner (tap to step or
  attack, hold to run, the middle waits and never takes the stairs, held it
  rests; Text and hints moves it left or turns it off, and on its side it goes left of the
  map). The action bar leads with what you can do where you stand (ride the
  lamp line or ride home, kindle, pick up, take the stairs, pick up the
  lantern, knock), then Explore, Rest, Down, Up, Light, Throw, Zap, Shoot,
  Rites (for a caster), Pack, Char and More (describe, the Chronicle, zoom,
  last rite again, Sound and motion, Text and hints, Help, the speed meter).
  **Light**, or the strip's lantern, opens a tray: the dial's four notches (no
  time passes), Flash (ready, or how long the wick needs), Lance, Spill, Set
  down or Pick up, Lightview and Knock. To throw, zap, shoot or cast, the first
  tap aims and shows the path and any danger, a second on the same square lets
  fly, and the bar leads with the verb, Next and Cancel. Hints, the guide and
  the banner say "Tap Explore", not "Press x". Text and hints also gains a map
  zoom row (− and +) for anyone. A mouse keeps one click and its hover;
  nothing changes on a desktop. Tested in Chromium with iPhone sizes, not on a
  real iPhone. A new hint and Help's Touch tab teach it.
- **The aim starts away from you.** On every device, a throw, zap, shot or
  rite with nothing in reach now starts as far as it reaches the way you last
  stepped (or the clearest way; a rite takes the furthest square it can use),
  not on the square beside you, so the first thing you see is a path and not
  "Careful: the splash will reach you". A Lance still starts beside you, down
  the longest clear line: its beam runs its full length anyway. *For modders:*
  `src/ui-touchctl.js`: `TOUCH_ROUTES` (every key's action needs a touch route,
  checked by `tools/test-touch.mjs`), `TOUCH_ACTIONS`, `TOUCH_MORE`,
  `touchText`, `data-tip-fn` and `UI.tipFns`, `ui.setZoom`, `defaultAim`
  (MODDING.md, "Playing with a finger").
- **Explore and rest wait less.** Things that will never come no longer stop
  them: a timid thing that keeps away (a glimmerkin) counts only within two
  steps, so does one that keeps its distance with nothing to throw; a wounded
  goblin running off stops counting once it has come no closer in six turns,
  and so does one with no way to you and nothing to shoot you with. Anything
  that comes closer counts again. When explore stops for something that is not hunting you,
  explore again goes past it for 20 steps. Asleep across the only way on, a
  sleeper is walked up to, two steps short, before explore says so. Resting
  now runs at the Instant pace while nothing is in view, whatever your pace
  setting. *For modders:* `DANGER_STALL`, `game.braveLeft`, the fifth argument
  of `paceDelay`.
- **Your pack keeps its letters.** An item keeps the letter it got when you
  picked it up until it leaves the pack. What you drop stays where you dropped
  it until you take it with `g`. With fewer than four slots free, spare weapons
  and armour are left lying ("Press g to take it.") and explore no longer walks
  to them; a relic or a potion of healing meeting a full pack stops you once,
  with a line that says why. Dropping
  what you wear or wield asks first. *For modders:* `src/letters.js`
  (`packLetters`, `byLetter`), `PACK_SPARE`, `game.spareGear(it)`.
- **The log gives the numbers.** "The goblin hexer zaps a hex at you (3).",
  "The tunnel goblin hits you (5).", "You burn (7 in all). ×3", "The lantern
  wisp drinks 90 oil from your lantern." with a −90 OIL over you; Searing Glass
  says what it dealt ("It sears 2 things for 14."), Ember-strew how many stand
  in it, and a beam that runs on into a sleeper says so before you cast. Your
  spells are offered only targets they can reach in a straight line ("Nothing
  your spell can reach" otherwise). *For modders:* `game.msgRef`,
  `game.tickLine`, `game.oilGone`.
- **Fewer ways to lose a run by a slip.** `Esc` with a danger in view asks
  ("Press Esc again for the menu"), and one just after an aim or a sheet
  closes is ignored. You cannot rest on a bellows vent ("The grate under you
  will blast in 4 turns"), and waiting on one about to blast asks once. A
  walk that stops always says why ("The tunnel goblin is in the way."); a
  click on a lamp, kiln or wall walks you beside it; townsfolk step aside for
  travel; a bone cage says how long it holds. A lost flask in a canal stops you
  and shows −1 FLASK, the first swim on a level while you carry flasks asks
  once, and a crossing is one line in the log. A dry lantern names the flasks
  you carry, and explore stops once to say so. Small fixes: "You see an
  inkling", the echo on a first descent is "of a night long before yours", the
  devotion and half-health hints fit your calling and what you have unlocked,
  the Wick Ledger's contracts keep their numbers when you take one, and the
  stairs line is not repeated on the way down with `>`. *For modders:*
  `WORKS_WORDS.noRest`/`warnWait`, `s.swimAsked`, `game.flaskNote`,
  `game.dryRefusal`, `game.cageBump`, hints `oil-out-flask`, `devotion-open`,
  `hp-half-wick`, `hp-half-candle`.
- **The stairs are a real escape, not a free one.** Taking the stairs now
  costs a turn, and up to two things beside you that are hunting you follow you
  through and step out a turn later; the rest of the level forgets you, as
  before. The shadow steps count as stairs too. Take the stairs straight back
  and whatever was following gets a swing at you first; a blow it was winding up
  is lost on the way. Nothing follows you into Emberwell, no unique or Remnant
  follows, and the Dawn Road keeps its own rule (free stairs, its hollows). A hint and a line in Help teach it, and the bot now
  takes near stairs to get away when it is low with no potion of healing.
  *For modders:* `src/stairs.js`, the `STAIRS` table on `--tune`
  (`STAIRS.follow`, `STAIRS.delay`, `STAIRS.turn`), `game.stairFollowers`,
  `game.stairDepart`, `game.stairStrand`, `s.stairFollow`, hint `stairs-follow`.
- **Perks for the two schools.** Wickwrights can now take Steady wick (spells
  cost 15% less oil, twice) and Bright working (aimed spells reach a tile
  further); Votaries Deep devotion (+1 every time devotion is earned) and Quiet
  prayer (prayers make half the noise). Nobody else is offered them. The
  Wickworks' lamp kilns now hold 190 oil each (was 150). *For modders:* a
  perk's `school` field; `WORKS.kilnOil`.
- **A gentler start, and fairer callings.** Tunnel goblins come one or two at
  a time on depth 2 and two or three on depth 3 (two to four from depth 4, as
  before), and Grisk Lampjaw brings two or three goblins and one slinger on
  depth 3. A blow that lands always does at least 1 before armour, so a weak
  arm with a dagger still hurts a leech. The out-of-depth roll no longer brings
  a lightless gaunt (or any thing of the shadows) above its depths before depth
  6. The Lamplighter and the Archivist start with Grit 10 and Wits 11 (was 9
  and 12), and the Lamplighter with two potions of healing; the Veteran starts
  at level 2 with one perk to choose (was level 3 and two), in either kit (the
  Old campaigner too). Help's Stagger line
  now gives the right share of health (30%, not "a fifth"). *For modders:*
  `packDeep` takes a list of steps (`packFor(def, depth)`), a unique's
  `escortAt: { depth: [...] }`, `OOD_SHADOW_FROM`.
- **Velvetcap can no longer seal you in.** The glowcaps that sprout round the
  rot matron lit any shadow arch beside her for good, and a room whose only
  way out was that arch became a cell. Umbral ground is now never lit by
  them, as with a scroll of radiance. *For modders:* the bot also reads a
  scroll of recall when the Remnants at peace box it into a dead end
  (`Bot.boxedIn`); both stuck seeds are in `tools/test-balance.mjs`.
- **Fixes from the fun test after the sweep.** The message log could stop
  following new lines for good (stuck near the top) after a few quick turns or
  a turn of the phone: the browser's own scrolling read as you scrolling up.
  Now only your wheel, finger or mouse on the log does that. When explore or
  rest stops for a hunter more than 5 tiles off, it says *Explore again to wait
  a turn*, and the next press waits a turn and looks again (before, pressing
  again did nothing, as no turn passed). Throw opens on a flask or tinderstick,
  not your potions of healing, and aims first at something the throw can
  reach, not at one behind a sleeper in the line. A held key, or a second press
  within about half a second, no longer attacks a peaceful one your light just
  warned off. A Lore of Ruin card waits while something hunts you in sight. A
  shop's buttons stay at the bottom of the sheet on a phone, without the
  arrow-key line. Wording: the punt-folk no longer ask you to dim a light you
  have already dimmed, and say when a level has no canal to chart; the
  Hungering Blade's +5 is from kills (honing adds on top); a shudder of your
  flame says that something it remembers is near. UI only: the bots and the win
  rates are unchanged. *For modders:* `throwPick`, `logFollows`, `FAR_HOLD` and
  `UI.heldBump` in `src/ui.js`; `REMNANT_TEXT.noCanal`.
- **Where the balance stands.** Over 1000 bot runs a new character now wins
  9.3% of the time (on the sweep's own code 9.0%, against 8.2% before these
  changes), and a quarter fewer runs end by depth 5. A bot that climbs back up
  to grind and fetch oil wins 16.8%, 7.5 points more on the same runs (95% +5.0
  to +10.0), mostly from the extra lamps it lights: patience and relighting the
  city pay, and that stays so (about 9 points more was accepted). *For
  modders:* the numbers and commands are in roadmap.md, section 15.
- **The sweep meets the long game.** A kept lamp is a stop on the line like
  your own: hop to one for the usual few gold, and a kept lamp you have not
  topped up lists the hops after its ride home. The Old campaigner starts at
  level 2 with one perk, as the Veteran now does; the Lampwright carries one
  potion of healing, one fewer than the Lamplighter's two. The Searing Glass
  says what it dealt to what you can see, and tells of the rest out of your
  sight without a number. *For modders:* `game.offerKept` lists hops
  (`hop:<depth>`), and `game.rideHop` goes to any stop in `lineDepths()`.
- **Fixes from reviewing the merge.** The first aim of a throw, zap or spell
  no longer turns away from a monster you cannot see or a mimic in disguise
  (it gave away where they were). Newcomers on a level you come back to keep
  their distance from where you really step out, beside a lamp on the line or
  beside the stairs from the shadow steps (some woke two tiles from you). A
  kill far beneath you that you did not see (your poison, a burst round a
  corner) no longer says there is little to learn from it, with its hint and
  sound. Something that follows you through the stairs where you cannot see
  it is *Something*, not named. Explore and travel ask before the first swim
  on a landmark's canal too (the Drowned Belfry, Lock-gate Three). On a phone,
  older lines in the full log keep their contrast, the two-line log shows the
  newest lines again after a turn of the phone, a Lore of Ruin card sits below
  the strip and waits while a hint is up, and a guided descent's card starts
  folded again. Taking off gear in a second descent from the same window is
  saved at once. Bots: the default bot's walk to a lamp no longer gives up
  for a timid thing that keeps away, and a bot short of oil with no known way
  to the stairs explores rather than waits (`--strict` attacks a known sleeper
  on the only way on). A bot sealed into a corner of a Remnants' hold by its
  people at peace (they never step away from someone beside them), with no
  scroll of recall or teleport, no longer waits there for ever (a stuck run on
  the headline's seed sim-284): after 100 turns it walks into one of them
  twice, as you can with your lantern above Wick, and fights its way out
  (confused, a stumble on the way no longer counts as that and starts the
  100 turns again: it tries again the next turn); it now reads such a scroll
  there with no hunter in sight too. *For modders:*
  `enterLevel`'s `land`, `game.lampLanding`, `game.umbralLanding`,
  `game.keepsAway(m)`, `killXp(m, def, seen)`, `STAIRS_TEXT.unseen`,
  `Bot.routeBlocker`, `Bot.boxedIn` (`BOXED_WAIT`, `notes.boxedFight`).
- **The test bot spends its scrolls more as a player would.** Nothing changes
  in the game. The sim's bot read a scroll of mapping on arriving at every new
  level, so the Archivist and the Scout, whose kits hold one, spent it on
  depth 1. It now keeps a map for depth 11 and deeper, or for a level whose
  stairs it cannot find as its oil runs short, and never reads one where it has
  already seen the stairs down. It reads no escape scroll at things that flee,
  and slipping only when the hop buys it a drink or recall's last turns. It
  reads the lamplit eye at the Warden. Reading the scrolls of naming, binding,
  kindling and radiance, which it carries all run, is built but off: it took
  the bot's win rate over the 8-12% band, so it waits for your call (README,
  the bot section; roadmap, Parked). On the same 800 seeds the bot now wins
  11.9% (95% 9.8-14.3%) against 9.4% (7.5-11.6%) before, inside the band.
  *For modders:* the sim's `--old-scrolls` and `BOT_SCROLLS` (`--tune
  BOT_SCROLLS.mapDeep=9`, `BOT_SCROLLS.dead=1`).

## Long game III: answers (December 2026)

- **The Wick Ledger remembers you.** Every contract you finish now counts, over
  every night, paid or not: one you finished on a descent you never came home
  from still goes in the book. Clerk Odalys Penn calls you by what you have
  done (a stranger, a known hand, a regular, trusted, Ledger-sworn), the board
  says how many you have finished, and each new title is told on the Night card.
  A regular is trusted with more work: at 3 contracts finished she posts a
  fallen delver's lantern to tend, at 8 a landmark to find in a district, and at
  15 a kill to avenge someone from your line, on the kind that took them (not
  in today's descent or on a walked road: that board stays the same for
  everyone, though what you finish there still counts). Purses
  are at today's rates; still three offers, still two held. The Chronicle shows
  your count. Help has a new Emberwell tab (the Ledger, carried lanterns and
  Sister Ama's blessings), and a once-only hint at the board. Your Chronicle
  carries over (Chronicle version 6). *For modders:* `chron.ledger`, the
  `'contract'` Chronicle event (`act: 'done'` or `'paid'`), and
  `LEDGER_TITLES`, `LEDGER_UNLOCK` and `LEDGER_GOLD` in `src/data/ledger.js`;
  the new kinds `'tend'`, `'landmark'` and `'avenge'` (MODDING.md, "Bounties").
- **Emberwell brightens with the Relit City register.** Once every city lamp in
  a district has burned again, on any nights, by anyone in your line, its people
  keep a market stall in Emberwell's street, with two lamp posts lit in the
  district's colour. While only some of its lamps have burned, the stall stands
  shuttered, and hovering over it tells you how many are still dark. Each stall
  serves once a trip home and sells breadth, never strength: the Cellarways' hatch
  chalks the way to your next new depth's stairs (20 gold, and 3 more for every
  depth you have reached; not once only the Warden's hall, with no stairs down,
  is left); the Chandlers trade a scroll for a scroll, Bellwater's
  lock-keepers a potion for a potion, the Wickworks' foundry a wand or staff for
  either (its charge kept), the Glass Nave's choir a ring, charm or lens for one of
  the same kind, and the Root-folk a weapon or armour for another (your plus kept,
  never a curse). They offer up to three trades of about the same worth, for a fee
  of 15% of what you take, and only for what you have identified and are not
  using. The Night card says when a district's stall opens, and the Shaft marks it
  under the district's name. Not in today's descent or on a walked road, and a new
  player's town is exactly as it was. *For modders:* a shop with `stall: '<district>'`
  and a short `sign` stands in the street on one of `STALL_PLOTS` (two spare);
  `trade: { kinds, same }` makes it a trade stall (MODDING.md, "District stalls").
- **The Warden's long memory.** Once you have won, the character sheet offers
  tiers: opt in, and the Warden meets you harder, for 10% more score a tier.
  Tier 1, it remembers more of you: two more of the delvers who beat it (the
  Chronicle now keeps eight winners), or patience where it has nobody. Tier 2,
  its lessons run deep: twice the oil drunk, two potions shrugged off a phase,
  four shades, fireproof and spell-warded in every phase, and so on. Tier 3, it
  remembers the lamps you lit last time: a lamp you relit last night does not
  thin it tonight, so light other ones. A win at a tier opens the next, and the
  Night card says so. Tier 0 is the Warden everyone meets, and today's descent
  and a walked road are always tier 0. Records show the tier; a once-only hint
  in the hall says what each tier adds. Your Chronicle carries over (Chronicle
  version 6: anyone who has won starts with tier 1 open). *For modders:* the
  `wardenMemoryMax` and `wardenMemory` filters, the `wardenWakes` event, an
  adaptation's optional `deep(game, warden)`, `TIER` on `--tune`, and the sim's
  `--tier K` (MODDING.md, "The Warden's long memory: tiers").
- **Calling mastery: a second kit.** Take a calling to depth 6 (a win counts)
  and it opens a second kit on the character sheet: the same calling, packed
  another way. Tools change, not power: the same perks, level and knowledge,
  gear of about the same worth, and never more potions of healing. The Wanderer
  can go as a Scout (a sling and stones, a scroll of mapping, one potion
  instead of two), the Lamplighter as a Lampwright (a lamphook), the Sellsword
  as a Pike-for-hire (a good ferryman's pole), the Alchemist as a Bombardier
  (fire, confusion and slumber to throw instead of four random potions), the
  Night walker as a Gloam-runner (an inkweave cloak), the Veteran as an Old
  campaigner (a war axe and studded leather), the Sapper as a Shover (a mace
  that knocks things back), the Wickwright as a Brand-bearer (a tallow brand),
  the Votary as a Pilgrim (a ferryman's pole) and the Archivist as a Courier (a
  scroll of teleportation and a spare flask). The Night card says when a kit
  opens, the end screen names it, records show "Sapper (Shover)", and a
  once-only hint in town tells you when a kit is waiting. The Chronicle now counts
  every calling's descents, deepest depth and wins, rebuilt from the records it
  keeps (Chronicle version 6). *For modders:* a calling's `loadouts`,
  `api.addLoadout(callingId, def)`, `chron.callings`, and the sim's `--alt-kits`
  (MODDING.md, "Alternate kits").
- **Kept lamps.** A city lamp you relight no longer goes dark when the night
  ends: Emberwell's lamplighters keep it burning for two more nights. Each night
  nobody tends it, it loses one, and on a night the Warden is not beaten it
  reaches up and dims the deepest of them. Next descent a kept lamp is already
  lit when you arrive: no wanderers turn up in its ring, ink stays out, it rides
  you home (not on the Dawn Road), and the lamp line can set you down beside it
  (no deeper than you have been this descent). It does not thin the Warden or
  widen the town's glow until you top it up: press g beside it and pour in a
  flask or 40 oil. Then it is yours for the descent, with no kindling and no
  rousing; it is spared that night's loss and gains a night besides (three at
  most), so it usually burns two nights longer than if you had left it. The
  Night card says when one gutters or goes out, the Shaft marks each kept lamp
  and its nights, the lamp post names them on the line, and there is a once-only
  hint, a Lore of Ruin entry and a line in Help's Emberwell tab. Not in today's
  descent or on a walked road. Saved descents from before this cannot be
  continued (save version 15); your Chronicle carries over. *For modders:*
  `chron.keptLamps`, the `'lampTended'` event, `level.lamp.kept`, and the sim's
  `--no-vigils` and `--ride` (MODDING.md, "Kept lamps").
- **The Warden remembers more.** The long game teaches the Warden too. Once
  every one of the thirteen city lamps has burned again, once the Wick Ledger
  calls you Ledger-sworn, and while a kept lamp is still burning, it comes to
  its hall with 10 more health for each, after the callings it remembers
  (never in their place). It says so as you enter ("It remembers the city
  burning again, and holds the dark closer"), its tooltip lists them, and the
  Night card tells you once, the night it learns each, first among the night's
  news, so a busy night never crowds it out (several kept lamps going out on one
  night now read as one line too). This is the long game's counterweight: what
  the city gives a long-time player, the hall takes back. Measured over 1000
  runs, a veteran now wins 11.0% against a new player's 10.3% (+0.7 points;
  without deeds it was +1.9); roadmap.md, the long-game budget. Not on a walked
  road or in today's descent, where the Warden remembers nobody. A once-only
  hint in the hall, a line in Help's Between Runs tab and on the What's new
  card. Your Chronicle carries over (nothing new
  is stored but the nights each was told). *For modders:* `api.addWardenDeed(id,
  { line, who, when(chron, game), apply? })`, `WARDEN_DEEDS` (`hp`, `max`) on
  `--tune`, the `wardenDeeds` filter, and the sim's `--no-deeds` (MODDING.md,
  "The Warden remembers more: deeds").

## Fixes (December 2026)

- **The character sheet names the kit you carry.** With a second kit the
  sheet (c) showed the calling's standard gear; it now heads the section with
  the kit ("Wanderer (Scout)") and gives the kit's own gear, with the calling's
  ability first where the kit's words leave it out (the Gloam-runner's "Knocks
  softly (q)", the Brand-bearer's casting, the Pilgrim's prayers).
  *For modders:* a calling's optional `ability`.
- **The Scout's card says its scroll is unread.** A kit changes tools, not
  knowledge, so the Scout's scroll of mapping is in the pack under a strange
  title; the card said only "a scroll of mapping". It now says the scroll is not
  yet read. The sim bot read that scroll in Emberwell on every Scout run to
  learn what it was, and went down without it: it now counts a scroll the run
  started with that the kit's card names as what the card says, and reads it on
  arriving below. Its Scout measures weaker for it (README, the bot section, has
  the figures).
- **A mod kit with `at: 0` is open from the start.** It was taken as no `at` at
  all and waited for depth 6.
- **News told only once stays on a busy Night card.** A new Wick Ledger title,
  a newly open Warden tier, a district's stall opening, a carried lantern's new
  name and Sister Ama's milestones are said only once, and on a night with a
  lot of news the card's four lines could cut them for good. They now come
  right after what the Warden learnt, ahead of the night's other news, and a
  card with more than four of them grows to show them all.
  *For modders:* `onceLine(line)` and `foldOnceLines` in `src/ui-chronicle.js`.
- **A skipped Night card keeps its news.** Leaving the end screen by "Same seed
  and character again" or the Title screen showed no Night card, so a deed the
  Warden learnt that night (or a new title, a tier, a stall) was never told.
  The next Night card shown now tells it, once. A reload still drops it, and
  so does importing a Chronicle (or Undo import): that news was the old one's.
- **The Remnants' cantor names the Warden's deeds.** Its report on the Warden
  counted the deeds in the health but said "It remembers nobody" when only
  deeds held. It now names them after the callings, as the hall does.
- **The hall's words on last night's lamps make sense on their own.** At tier 3,
  when every lamp you lit was relit last night, the Warden's hall said "Another
  lamp burns above you, relit last night too" with no lamp told before it. It
  now says "A lamp burns above you, relit last night" (or "N lamps").
- **Same seed and character again after a walked road keeps your tier.** The
  replay is still played at tier 0, as the walk was, but the character sheet no
  longer forgets the tier you chose.
- **The Shaft after a descent ends shows the Chronicle as it now stands.** From
  the end screen, or the title screen before a new descent, the Shaft still
  marked kept lamps that had just gone out, with "it burns tonight" words, and
  counted a gutterlight you tended twice. It now reads both from the Chronicle,
  the same as after a reload.
- **The Foundry no longer turns a spent wand into a staff.** A wand handed over
  at the Foundry stall is now worth its charge, as every shop prices it, so an
  empty wand is offered only wands, never a staff that fills itself again. A
  staff traded for a wand gives it no more charges than the staff held, and no
  trade hands back a larger share of charge than you gave. Trading a spent wand
  for a staff and the refilled staff for a full wand was a cheap, endless source
  of wand charges. *For modders:* `stallCandidates` values a wand as
  `itemValue` does; `stallExtras` rounds a share down.
- **A chalked way is not spent on stairs you already know.** Where a finished
  Codex chapter puts a depth's stairs down on your map, the Cellar Hatch's chalk
  now keeps for the next new depth, instead of being used up for nothing.
- **A stall's doorway says what its walls say.** Hovering a district stall's
  door now names whose it is, and the Cellar Hatch's says "see what they offer",
  not "trade".
- **A shut trade says why.** A stall's trade button now says "nothing of yours
  they could match" or "fees from N gold", and pressing it gives that reason
  instead of "you don't need that now". *For modders:* a service may give
  `refuse(game)`, said when it is pressed while its cost is `null`;
  `game.stallTradeRefusal(id)`.
- **A mod stall switched off and on again keeps its door.** With its mod off, a
  district stall from a mod now reads as a plain house, with no tooltip and no
  glowing lamp posts, and nobody is left standing in a wall; switched back on,
  its door and lamp posts come back. Before, it stayed a doorless block for the
  rest of the descent.
- **Stalls never wall in what lies in the street.** A stall stamped into a town
  from an older save, or added by a mod, no longer goes up over an item lying
  on its plot: it takes a free plot instead.
- **A save with a removed mod's perk on offer loads.** A level-up offer that
  named a perk from a mod you have since removed made the save fail to load, and
  the run was deleted. The missing perk is now dropped from the offer (a fresh
  offer is rolled if none is left). *For modders:* `Game.dropUnknown` also
  cleans `s.pendingPerks`.
- **Shrine gifts are checked again when you take them.** A gift listed on your
  first kneel (Bless your weapon, say) could still be chosen after you put the
  weapon away or burnt the oil low: the altar was spent for nothing, or your
  lantern went below empty. A gift that can no longer apply is now left off the
  list, and the altar waits; if none can, kneeling (or `g`) says so, without a
  stray "There is nothing here." *For modders:* a boon's `ok(game)` is checked on
  every kneel and in `choose()`.
- **The Glass Nave's altar keeps its roll.** Its chapel altar offered three new
  gifts on every kneel; it now keeps the first roll, as shrine rooms do.
  *For modders:* `level.altarOffers`, by tile.
- **Bosses shrug off thrown slumber and confusion.** A thrown potion of slumber
  or confusion no longer takes hold of the Hollow Warden or any other boss, as
  the wands of drowsing and bewilderment already did; a slumbering monster also
  stops hunting you. The bot no longer throws confusion at bosses.
- **Clarity senses, it does not see.** With a potion of clarity active, a scroll
  of storms, dread, binding or lampblack, the lamplit eye and false dawn reached
  every monster on the level through the walls. They now reach only what is
  really in sight. *For modders:* `game.monstersInSight()` and
  `game.inSight(m)`; smoke and hanging roots now wrap `inSight`.
- **Storms and dread spare Emberwell.** A scroll of storms read in town no longer
  strikes the townsfolk, and a scroll of dread no longer frightens them.
- **No reward after a fatal burst.** Killing a marsh bloat whose burst then
  killed you still gave its xp, so the dead could reach a new level (and a heal
  on kill). The kill still counts; the rewards do not.
- **A confused stumble never strikes a townsperson.** It jostles them instead,
  as it does the Remnants.
- **Travel passes townsfolk.** A lamplighter on the stairs or in a doorway no
  longer stops travel with "in your way": you squeeze past, as by hand.
- **What you drop stays dropped.** Walking back over an item you dropped no
  longer picks it up again, and a full pack no longer makes auto-explore come
  back for it later. With a full pack, dropping junk where something lies and
  pressing `g` takes that thing and leaves the junk be. `g` on the junk alone
  still picks it up.
- **Alchemist and Clarity say "wand".** Both name wands as well as potions and
  scrolls, since they always identified them.
- **A dagger bought from a pair is the one you paid for.** Buying one of two
  "biting daggers" gave a plain dagger at the biting price; it now keeps the
  affix.
- **Shops no longer copy what you sell them.** The general store's standing
  daggers were topped up by raising the count of the first dagger on the shelf,
  so a +4 dagger you sold came back as two. Standing gear is now shelved one
  piece at a time, each freshly made. *For modders:* `always` and `shopQty` on
  gear give that many separate pieces; stacking goods are still one stack.
- **The Chapel only lifts tarnish you know of.** "Lift the tarnish" priced and
  mended the hidden minus on untried gear, which told you which untried piece
  was cursed. It now skips untried gear, as "Lift a curse" does.
- **Buying back an unknown does not name it.** Selling an unidentified potion or
  scroll and buying it back no longer identifies it for less than Pellam asks.
- **A recall ends when you get there by other means.** A scroll of recall read
  below, then the stairs taken home before it fired, dropped you back at your
  deepest depth a few turns later (and one read in town pulled you home from
  depth 1). Crossing between town and the dark any other way now lets the
  humming fade. Stairs between depths below keep it.
- **A full chest takes more of what it holds.** With all 24 places used, "Put in
  the chest" was greyed out even for potions that stack onto a pile already
  inside, so touch players could not do it. *For modders:* `game.stashFits(it)`.
- **Mod shops always find a door.** A mod shop asking for a plot a base shop
  already had was left out of a new town (and the Drowned Archive with it) until
  the first trip home. It now takes the first free plot. A door left behind by a
  removed mod's shop goes back to the Archive, or becomes a house again.
- **A relit lamp's ring has no holes.** A door that was shut when the lamp
  caught (or smoke drifting past) left a few tiles of its ring out of the
  lasting light for good, though they looked lit once the door opened: a shade
  standing there could not be seen. Only walls stop the ring now, and on
  Rootward a root wall or hanging roots in the ring stop it only until they
  burn. *For modders:* `game.ringLine(ax, ay, bx, by)`, `game.markRing(lamp)`.
- **The cantor tells the Warden's real strength.** "The Warden stands at N
  tonight" left out the health it gains from what it remembers (and an awake
  Warden's own). *For modders:* `game.wardenHpTonight()`.
- **Lightview counts the glowworm brew.** Aglow, the "Seen from" line and its
  "Turn it up" guess were 2 short, and blamed your gear. It now names the brew
  (and your gear's own part beside it).
  *For modders:* `stats().noticeBrew`.
- **Eaters drink from relit lamps.** Light-eaters ignored lit city lamps; they
  now hunch over them as they do gutterlights, and the ring stays lit under them.
- **The lamp panel's ride buttons ride.** "Ride home" beside a lit lamp and
  "Ride the line" at a town lamp post picked up whatever lay at your feet (a
  turn gone) instead. They now always offer the ride.
- **An heirloom charm is ready for its new owner.** A soot-cat talisman or
  last-light amulet handed down kept the dead delver's wait, so it did nothing
  for most of the next run and read "(sooting)". It now starts ready.
- **Cast again (S) stays in reach.** If your last target had backed out of
  reach but was still in sight, S spent the spell on the stone. It now aims at
  that target only while it is in reach, else at the nearest one in reach.
- **A fall does not move the wayside candles.** Where you landed after a fall
  could shift every candle and the reliquary on the level, so Today's descent
  and a walked road were not the same for everyone.
- **Ember Dart leaves the Remnants be.** An ember aimed past (or at) someone at
  peace said it struck them and set them hunting, for no harm. It now spends
  itself on the stone, as Rebuke does.
- **Today's descent's Warden remembers nobody.** On the daily it still used your
  own Chronicle's memory (and so did the cantor's rumour), so two players met
  different Wardens. *For modders:* `game.wardenMemoryNow()`.
- **A crafted Chronicle file cannot upset the page.** A monster page named
  `__proto__` in an imported Chronicle (even one you then cancelled) made hidden
  items, gutterlights and new brews count as already seen until you reloaded.
- **A click stops exploring, resting and travel.** Clicking Help, Menu, the
  attributes, a pack row or a monster in sight while you explored, rested or
  walked to the stairs left the walk going under the sheet (even down the stairs
  under the title screen), and a monster click ran two walks at once. Each now
  stops what was running first, and so does starting a new descent.
- **Clicking beside a title sheet goes back to the title.** With no descent
  going, How to play, Mods, Sound and motion or Text and hints closed on a click
  outside and left an empty page; it now shows the title again.
- **"Show me (guided descent)" is guided.** From the What's new card it started
  an ordinary descent, with no lamplighter and no objectives.
- **The lantern button forgets the canal.** After a swim its tooltip (and
  screen-reader description) still said the shutter could not open in the water.
- **The arrival card follows your keys.** It let the default move keys through,
  so a remapped move key was swallowed and a letter you had given to something
  else (such as setting the lantern down) acted. Space, which waits, now goes
  through it as . and 5 do (it spends a turn) instead of only closing the card.
- **Import updates the key letters.** After Import or Undo import brought in
  other key changes, the action bar and tooltips showed the old keys until you
  reloaded.
- **The character sheet keeps your aim.** Opening it (c) while aiming a throw or
  a wand cancelled the aim; it now keeps it, as Help does.
- **The relic mark is on the relic's row.** In the pack sheet the star and gold
  name landed on whatever row sat at the relic's place in the pack (a flask of
  oil, say), and the relic's own heading was not marked.
- **The map keeps drawing.** Enough darkening gear (the gloaming token, a
  gloaming dirk, a sooty cloak, a smoked lens) took a lit lantern's reach below
  nothing, and the map froze on its last picture until you reloaded. A lantern
  like that now draws as one with no reach, and one bad frame can no longer stop
  the map redrawing. *For modders:* an effect pushed without a radius is skipped,
  not fatal.
- **No numbers over the dark.** Damage numbers, misses and death bursts showed
  for monsters you could not see, at their exact cell, even on ground you had
  never seen (a bellows blast or a burning beast out of sight, say). They now
  show only for what you can see, or sense with a potion of clarity.
  *For modders:* the engine marks such `dmg`, `miss`, `heal` and `death` effects
  `hidden: true`, and the renderer skips them.
- **A unique in view as you arrive gets its full welcome.** Its flare and the
  name over its head were wiped the moment they appeared (only the ring was
  left), and so was the flash of a trap you spotted on arrival, the sparks of
  your flame leaning toward the stairs and an echo's shimmer. *For modders:*
  the `{ t: 'level' }` effect now comes before the new level's arrival effects,
  and a `consume` wrapper should draw only what follows the last such marker,
  after calling the one it wraps (as `src/ui-chronicle.js` does).
- **Waiting is cheaper to draw.** Resting, waiting or fighting in place redrew
  the whole map's terrain every turn even when nothing in sight had changed; it
  is now redrawn only when something has.
- **The minimap shows monsters on ink.** A monster you could see (or sense with
  clarity) standing on ink, an umbral bridge, an arch, a gutterlight or the walk
  mark vanished from the minimap under the overlay, and so did you on a
  gutterlight.
- **The hover outline stays under the pointer.** Pointing at an unseen cell and
  then walking, or zooming with the pointer on the map, left the outline (and
  tooltip and path) on the old cell; it now clears until you move the pointer.
- **No brown square under monsters.** The ground cleared under a monster was the
  plain floor colour, not the district's, so in Bellwater and elsewhere every
  monster stood on a slightly different square.
- **The test bot's `--swim` really swims.** Nothing changes in the game.
  Auto-explore and travel keep to a dry way on a canal level whenever there is
  one, and the `--swim` bot walked by them, so it kept dry almost exactly as
  the default bot did and the A/B line mostly compared two bots that played the
  same. The `--swim` bot now takes the shorter wet way in the engine's searches
  too. On 200 runs `--calling all` it won 20 against the default bot's 21,
  within chance (11 and 12 seeds won by only one side). *For modders:* the `Bot` constructor in `tools/sim.mjs` gives a `--swim`
  game its own `pathTo`.
- **The content census counts cache and hollow loot.** `--census` counted a new
  level's floor before the level's start hooks ran, so Bellwater's island
  caches, Rootward's sealed hollows and other loot placed by a hook were missing
  from the generated counts unless the bot picked them up.
- **The test bot reads a scroll of magic mapping once a level.** It read one in
  Emberwell (every Archivist spent its kit scroll there) and again on a level it
  had mapped before a trip home. It now reads one only on a level below that it
  has not mapped yet. On 200 runs `--calling all` the Archivist won 3 of 22
  against 0 before; the other callings won the same 18 of 178.
- **The test bot keeps its launcher out of its hand in Emberwell.** Nothing
  changes in the game. The weekly balance guard of 14 December failed on one
  stuck run of 1000 (sim-814): a gloamling alchemist's crossbow with a good plus
  outscored its poor dagger, so the bot equipped the crossbow and its Emberwell
  routine took the dagger back, every turn for 2000 turns. Choosing a hand
  weapon now passes over launchers; drawing one stays with the shooting code.
- **Sim output stays readable.** `--trace` with `--jobs` no longer stops the sim
  with "job failed", and `--seed x --json > a.json` gives a file `--compare` can
  read: trace and per-seed lines go to stderr when the output is JSON.
- **The sim stops on an unknown calling, ancestry or lens.** A misspelt
  `--calling`, `--ancestry` or `--bot-lens` id was quietly swapped for the
  default (or dropped from a list); the sim now names the known ids and exits.
- **`bench.mjs --json 500` plays 500 turns.** A turn count after a flag that
  takes no value was ignored; bench now reads it as the other tools do.
- **A cold Rosary sets nothing alight, and a cold Finger lights nothing.** The
  Lamplighters' Rosary kept its oil saving in a field the arms engine reads as
  a weapon's fire, so wearing it set about four blows in five alight, cold or
  warm. The Finger of the Tallow Saint kept its bite in the field your lantern's
  reach is summed from, so it gave +3 light radius, cold or warm. Each now gives
  only what its description says, and only while warm. *For modders:* the
  fields are `oilMult` (the Rosary) and `biteLight` (the Finger); a holy
  relic's own numbers must not use a worn field's name.
- **The Alchemist perk helps an Alchemist.** The perk set your potion bonus to
  30% instead of adding 30%, so the Alchemist calling, which starts with 30%,
  gained nothing from it. It now adds: potions heal an Alchemist who takes it
  60% more.
- **The Combat help gives the stagger share right.** It said "a fifth of its
  health (30%)"; it now says 30%, the share the game reads.
- **Kilns say how much oil they give.** The kiln's hint, log line, tile and the
  City help said it fills your lantern; it gives up to 150 oil (more for the
  Wisp-sworn), once. The words now say so.
- **The end screen and the title name a death in words.** A fall on the Dawn
  Road read "to a cold" or "to a spores", and the title's past descents "Died
  to cold" or "Died to deep ogre"; they now read "to the cold", "to spores" and
  "to a deep ogre", as the Wall of Names does.
- **A mod ending cannot break the road home.** An ending that set
  `s.dawn.road` to `true`, as the endings contract said it could, broke the
  next stairs up with an error; and an ending whose `take` threw left the stone
  lifted with no way to win. *For modders:* `game.takeDawnRoad()` is the way to
  set out (it wakes the depth and queues the first hollows). A road set by hand
  without a numeric `from` (`true`, `{}`) is replaced by the object
  `takeDawnRoad` builds, though the depth you set out on is not woken and sends
  no hollows. A `take` that throws is logged; if it neither ended the run nor
  set a road, the run ends with END HERE.
- **After Today's descent, the Line says the right thing.** Once a daily was
  over, the Line of the Flame still said the flame keeps its memories to itself
  because today's descent is the same for everyone. The next descent is not a
  daily, so it now gives the usual words.
- **A depth is the same however you come into it.** Falling in (a collapse, a
  chasm or a bridge giving way) or being set down by a scroll of recall could
  move its city lamp, night wells, wayside candles, Remnants' hold, echo and even
  its monsters, because the arrival worked around where you landed and around the
  traps you had just spotted. It no longer does, so Today's descent and a walked
  road match for anyone who arrives that way. A depth you skip (Saint Ivo's Steps
  drop you two) or first climb into from below can still differ, because what
  comes once a run (a landmark, the Remnants' hold) is dealt out in the order you
  meet the depths. What fell in ahead of you still lands at least 3 steps from
  you, a Chandlers' Ward depth has no grease within 6 steps of where you land,
  and your sight and map start from where you land. *For modders:* on a first
  arrival the `levelStart` handlers see the player at `lv.start` and are told
  where they really came in (`info.land`); traps are spotted once they are done.
- **A gutterlight is never buried.** A city lamp or a night well could be set
  down on a fallen delver's gutterlight, so you could not stand on it and its
  oil and heirloom were lost. It is now set down again beside them. *For
  modders:* `game.settleGutters()` (src/flame.js) runs before the district vault.
- **The well bucket stacks.** Sending something that stacks (potions, arrows)
  up the Well-shaft made a second pile in your chest, and a full chest refused
  it even with a pile of the same there. It now goes on the pile, as at home.
  *For modders:* `game.stashAdd(it)` (src/town.js).
- **A shop's own potions are labelled.** After you sold a shop a potion you had
  not identified, the shop's own new ones of that kind could be added to your
  unlabelled stack and sold cheap, unnamed. They now never join your stack.
- **Cast again (S) does not waste the spell on stone.** S cast at a monster you
  only sensed (clarity) through a wall, or past a corner the spell's line
  clips, spending oil and a turn on the stone. It now casts only at one in sight
  that the line reaches, and otherwise opens the aim.
- **Digging opens a lamp's ring.** Stone dug out with a wand of digging inside a
  lit lamp's ring stayed dark for good, so a shade there stayed hidden in the
  lamp's own light. The ring now reaches there, and holes kept in an older save
  are filled when it loads.
- **Removing a monster is safe.** A mod that removed the knight or the shade
  (`api.removeMonster`) crashed the game on reaching the Warden's Hall, and one
  that removed the skitter crashed it when a priest called for help. The hall now
  goes without the missing guard, and a monster whose summon is gone fights on.
- **`?nomods` never costs you your descent.** Opening the page with `?nomods`
  went straight back into a run played with mods from files, dropped everything
  they had added (from the healthy mods too) and saved it that way. That run now
  waits, untouched, until you reload without `?nomods`; the title screen says
  so, and New descent asks before it starts over it. A descent saved by
  another version is still set aside as before, and once the waiting descent
  is abandoned or an import replaces it, the title stops saying it waits.
- **A mod's own level theme turns up.** A theme added with `api.addTheme` never
  appeared, because every district rolls only its own conditions. A theme no
  district names now joins the pick within its `depth`, by its `weight`.
  *For modders:* MODDING's Level themes example works as written; push a theme's
  id onto a district's `conditions` to keep it to that district.
- **The exercises pass when your mod is also in mods/index.js.** As the first
  lesson says to do; before, the checker failed a correct solution.
- **A broken mod is wholly skipped.** A mod in `mods/index.js` whose `setup`
  threw partway was left out of *Mods loaded* but kept what it added before the
  error. Now none of it is live, as with a mod from a file.
- **Removing a running mod asks for the reload.** On the Mods sheet, removing a
  file that runs in this page now lists it as running until you reload and
  makes *Reload to apply* the main button, as turning it off does.
- **Every note of a run of notes is heard.** Sounds that play notes one after
  another (the low-oil warning, a level gained, a relic, the dawn, the Keeper,
  pickups and coins) faded every note after the first, some nearly to silence:
  the low-oil warning's second note was 43 dB down, a pickup's or a coin's
  13 dB. Each note now sounds at full strength.
  *For modders:* in a `chord` or `pluck`, each note lasts `dur` from its own
  start.
- **Reduce motion stops the moving page too.** Turned on under *Sound and
  motion*, it stopped the map's motion but not the page's: the Chronicle's
  candles, the Shaft's marker, the oil bar's shake, the swimming wave, the
  district card and Lore slide-ins and the bars' easing still moved unless your
  system asked for less motion. They now stop with the setting as well.
- **A bad volume in a settings file cannot silence the game.** A volume that
  was not a number (say `"80%"` in a hand-edited export) broke sound on the next
  visit, and with it every key and button. Stored volumes are now checked on
  load like the sliders' (0 to 1, the usual value if unreadable).
- **Changed sound keys work on the volume sliders.** With *Sound on or off* or
  *Sound and motion* moved to another key, that key did nothing while a slider
  had focus. The sheet's line about the keys now names them as you have them.
- **A hidden tab stays quiet.** Auto-explore or a rest running in a background
  tab woke the sound again at its first door or pickup. Sound now waits until
  you come back to the tab.
- **Quickening ticks and prayers murmur.** The quickening brew's sound was meant
  to tick and the prayer and parley murmurs to waver, but each used a setting
  its kind of sound ignores. They now use ones that work.
  *For modders:* a recipe field its `type` does not list does nothing; the
  tests now refuse one in the game's own sounds.
- **A banished monster takes its blow with it.** A monster you sent away with
  the wand of banishing while it wound up a blow still landed it on the cells it
  had marked beside you, and a hollow hound banished mid-Lunge leapt straight
  back to bite. Banishing now breaks the wind-up.
- **Dazzled means no shots.** A soot spitter waiting in the dark and the Hollow
  Warden's chain lash still fired while dazzled by a Flash, the Censer or Turn
  the Dark. They now hold their fire like everything else.
  *For modders:* a def's own `act()` that shoots should check
  `m.status.dazzled` too.
- **Kills you did not make are not yours.** A monster set alight by another
  monster's fire (Grisk Lampjaw's tallow fling) and burnt to death by it gave
  you its experience and counted in your kills. Fire a monster starts is now its
  own, as the blow itself already was, even when the burning monster lights the
  grease or oil it stands in and catches again from it; a fire you or the world
  start is still yours. *For modders:* `m.burnNotYours` marks such a burn; any
  other `addStatus(m, 'burning')` clears it, except a monster already so marked
  catching again from the ground it stands on.
- **A cornered glimmerkin bites.** A timid thing trapped beside you with
  nowhere to run stood still forever instead of fighting back.
- **No lost turns to a blow with nowhere to fall.** An ogre beside you while
  you stood in hanging roots tried to wind up a blow that could not mark any
  cells, and lost about a quarter of its turns doing nothing. It now swings
  instead.
- **A falling magpie lets go of your lantern.** A soot magpie knocked into a
  chasm with your lantern left it on the chasm, out of reach for the rest of the
  run, and the magpie below went on "dropping" it far off every turn, stopping
  your rests. It now drops the lantern at the edge, where you can pick it up,
  and a run already hit by this finds its lantern moved to the edge too.
  A magpie's hoard of coins (and Mother Wick's stolen oil) now goes down with
  it and drops where it dies, instead of vanishing.
  *For modders:* a lantern whose carrier is gone lands on the nearest cell
  `game.lanternDropOk` allows (`game.lanternDropNear(x, y)`); a fall no longer
  carries `carrying`, but does carry `hoard`, `hoardRec` and `stolen`.
- **A dry way past every canal.** Travel and auto-explore took the shortest
  way through the Drowned Belfry's and Lock-gate Three's water when there was a
  dry way round, shuttering your lantern and risking your oil, and hunters that
  cannot swim stood on the bank, unless the level was one of Bellwater's canal
  levels. Every level with canal water now keeps you dry, and they go round.
  *For modders:* `game.hasCanal()`; `game.swimFree` lets a search swim.
- **Caught on the lock bed.** When Lock-gate Three refilled round you, you were
  in the water without going in: no splash, the lantern shut without a word,
  and it stayed shut when you climbed out. You now go in as you would by
  walking, and the shutter opens again when you climb out.
- **An echo is the same for everyone.** The echo of the last night showed a
  different scene, and left a different cache, depending on whether your
  Chronicle held fallen delvers, so a walked road did not show the night as it
  was. Only the name in the scene changes now.
- **The Wickworks do not hang on the clock.** Depths 9 and 10 could be made
  with other monsters and other finds depending on the turn you arrived, when a
  monster being placed came to a vent grate that was about to blast. While a
  level is made, no monster stands on a grate at all, so today's descent and a
  walked road are the same for everyone there.
- **A district vault stands where it stands.** Where a district's vault was dug,
  and which finds it gathered, moved with your lantern's reach and with where
  you landed (a fall, a shuttered lantern, the Lamplighter's brighter flame). It
  now keeps out of a fixed reach from the way in, as the Remnants' hold does.
  *For modders:* `SECRET.sight` (5).
- **Two windows, one Chronicle.** With the game open in two tabs (or the
  installed app and a tab), whichever ended a descent or changed a setting last
  wrote its own older copy over the other's: nights, records and unlocks, and
  settings, were lost. Each window now reads the Chronicle again whenever
  another has stored it, takes up the other's settings at once, and keeps them
  when it stores its own.
- **One descent, one window.** A window left open on a descent wrote its older
  copy back over the progress made in another when it was hidden or closed, and
  brought back a character who had died in the other. A window whose descent
  was saved on, or ended, elsewhere now stops, writes nothing, and says why on
  the title screen; *Continue* takes it up from where the other left it.
  Starting a new descent from a title screen or game-over sheet left open in
  one window now asks first when another window has a descent going, as it
  does for this window's own.
  *For modders:* `ui.saveTaken()`, `ui.onStorage(key)`, `ui.startOver(go)`.
- **A full browser is said at the end, too.** When storage was nearly full the
  night just ended could fail to reach the Chronicle without a word, and was
  lost when the tab closed. The finished save is now removed first, which
  usually makes the room; if it still does not fit, the game-over sheet says
  so, and it is stored as soon as you go back to the title screen or start
  again.
- **Damaged settings no longer stop the game.** Settings stored as something
  other than a list of settings (hand-edited, say) left a blank page or made
  *New descent* fail; they now read as the defaults. A zoom out of range (from
  an edited export file) is brought back into 14 to 44.
  *For modders:* `readMeta()` in `src/store.js`.
- **Tab stays in the sheet.** In Help on any topic but the first, on the title
  screen after *Import* was cancelled, and from the name field when making a
  delver, Tab or Shift+Tab could leave the open sheet for the page behind (or
  the browser's own bar), or not go round at all. It now goes round the
  sheet's own buttons and fields, and skips the Help topics that are not
  chosen. A box of text that scrolls (the Chronicle's Monsters and Codex, the
  Lore of Ruin) is a stop on the way round, no longer a jump back to the start
  that left *Back* or *Close* out of reach.
- **Closing a sheet puts you back where you were.** Keyboard focus was left
  nowhere when a sheet closed, so the next Tab started again from the top of
  the page. It now goes back to the button or side-panel row that opened the
  sheet, also when the sheet closed because you drank, wore, removed or
  dropped the item (a row that is gone gives focus to the one beside it). A
  side-panel row keeps focus when the panel is drawn again after a turn.
- **Screen readers hear what happens in a shop.** Buying, selling, paying for a
  service, the stash and the bounty board were silent while the sheet was open,
  and stayed so after it closed. The game's spoken line no longer sits behind
  the open sheet.
- **The arrow keys' choice is read out.** In a shop the item the arrow keys
  choose is now read out with its price (or why it cannot be sold), and in the
  pack the button that Enter presses now names the item it acts on.
- **Aiming is read out.** Aiming a throw, wand, shot or hook said nothing to a
  screen reader, not even "the splash will reach you". The warning, how to
  aim, and what the aim is on (a monster, with how far and which way, or just
  the distance) are now read out as they change.
  *For modders:* `game.describeAt(x, y)`, `ui.say(text)`.
- **The Hints and guide switches have names.** In *Text and hints* they were
  read out only as "On" or "Off"; they are now "Hints" and "The guide".
- **Older log lines are easier to read.** Lines more than two turns old faded so
  far that most fell below the usual 4.5:1 contrast for text (red ones to about
  2.6:1); they fade less now and keep it. In the Chronicle's Shaft, "not yet" for
  a depth you have not reached was barely visible; it is now in the same light
  colour as the places you have reached, still in italics.
- **The lantern dial shows focus on its current notch.** Tabbing to the notch
  the lantern is already set to changed nothing on screen; every notch now gets
  an amber ring when it has keyboard focus.
- **A level-up no longer takes a perk on the Wait key.** The level-up sheet,
  and an altar's gifts, the Dawnstone's endings and other one-off choices,
  opened with focus on the first option, so Space (Wait) or Enter took it at
  once, unread. Focus now starts on the sheet itself: the number keys pick, and
  Tab reaches the options.
- **Enter on the title stops at making your delver.** Enter on the title screen
  (or in its Seed field) opened the sheet for making a delver and then pressed
  its *Begin* button with the same key, so a descent started straight away with
  a random name.
- **Screen readers hear how hurt a monster is.** In sight showed a monster's
  health only as a coloured bar. Each row now also says "unhurt", "lightly
  hurt", "hurt" or "badly hurt" to a screen reader, and `D` adds the word for a
  monster that is hurt. *For modders:* `game.describeHurt(m)`.
- **The title picture is not read out.** Screen readers no longer read the
  title screen's picture as rows of # and · before the introduction.
- **A window that did nothing no longer stops the one you play in.** Opening
  the game in a second tab or window took the descent up there, and hiding or
  closing that window, with nothing done in it, wrote its older copy back: the
  window you were playing in then stopped, said the descent was saved
  elsewhere, and lost the turns since its last save. Taking the descent up
  again with *Continue* could do the same. A window now writes the descent
  only once it has changed since it took it up or last stored it.
- **A night that would not fit is not lost to another window.** When the
  Chronicle was too full for the night just ended, and another window stored
  the Chronicle (turning the guide off, say) before there was room, the night
  was dropped without a word, and so were the uniques and relics it met. It is
  now laid onto the other window's copy, with them, and stored once there is
  room, and closing the window tries too.
- **The same seed and name again is a new descent.** Starting today's descent,
  or the same seed and character again, in one window told another window that
  the descent it was playing had been saved on elsewhere, and *Continue* there
  gave the new one. Each descent now has its own mark in the save, so the
  other window says that a new descent was started. Older saves load as before.
  *For modders:* `game.s.runId`.
- **Clearing the browser's storage blames no other window.** Deleting the
  site's data (to make room, as the warning when a save will not fit asks) made
  an open window drop its descent, its Chronicle and its settings, and say the
  descent had ended in another window. The window now keeps all three, stores
  them again and says so in the log. The Chronicle stored again is the latest
  any window stored, and the descent is the one from the window you are
  playing in, not an older copy in a window left alone. To start afresh, clear the data with no
  game window open. *For modders:* `ui.storageCleared()`.
- **Focus in the side panel stays put.** With keyboard focus on a pack or gear
  row, a bar, a stat or a lantern notch, every turn moved it to a new copy of the
  control: its tooltip came back, a screen reader read it again each step, and
  Esc only hid the tooltip instead of opening the menu. A block that has not
  changed is now left alone, and one that has is brought up to date in place; a
  tooltip shown for focus goes once you act, and one the mouse rests on keeps
  up with the numbers. After a death, *New descent* no longer puts focus on a row in the new
  descent's pack. *For modders:* each side block is drawn in a box of its own,
  `#sb-<id>`.
- **The numpad picks nothing in a sheet.** With NumLock on, the numpad types
  digits, so a move pressed just as the level-up sheet, an altar's gifts, a
  shop, the Ledger or the choice of ring hand opened took a perk, a gift, a
  service or a contract. In these sheets a numpad key is now ignored (it picks
  nothing, and you do not move); the number row still picks.
- **A shop says what is chosen.** Walking in now reads out the chosen item after
  the greeting, and a buy or sale that moves the choice to another item says
  the new one, so Enter never buys something you have not heard named.
- **Aiming says every move, and where it will land.** Moving the aim to a tile
  described the same way as the last one said nothing; a tile off the eight
  compass lines is now said exactly ("3 east, 1 south"). And a throw, zap, shot,
  Lance or bolt spell (Ember Dart, Rebuke) that stops short of the aim (at a nearer monster, or a wall) says
  where it stops, or that nothing can go that way.
- **The Chronicle and the Ledger keep focus.** Changing the Chronicle's tab
  (number keys, arrows or a tab button) or its sort order, or taking a contract
  on the Ledger, dropped focus to the page, so a screen reader said nothing. The
  tab, sort button or offer keeps focus and is read out.
- **Making a delver reads out the attributes.** Pressing + or - beside an
  attribute now says its new value and the points left, and the focused button
  is described by the value.
- **Focus after a lamp's sheet stays in its block.** Riding the line home from a
  kept lamp's buttons put focus on the lantern dial's Blaze notch, so the next
  Enter turned the lantern up. Focus now never moves to a control in another
  block.
- **A mod's walking rule no longer empties the levels.** A mod that added a
  `'walkable'` filter without a tile list made every level with about a third
  fewer monsters (Grisk Lampjaw and Old Tollan never came at all): the Wickworks'
  rule that keeps monsters off vent grates while a level is made answered for
  every cell. It answers for grates only now, so the levels are the same with
  the mod or without it.
- **A monster's fire stays its own as it spreads.** Grisk's tallow set one goblin
  alight on a grease patch; when the fire ran across the grease to a second
  goblin, that one's death counted as your kill (experience, kills, bounties).
  Fire a monster lit is now marked as not yours and keeps the mark as it runs
  across oil and grease, and so does the torch of a goblin it burns to death;
  fire you light, or relight, is yours. If Grisk sets *you* alight, the fire your
  burn lights in the grease is his too; a fire potion or a tinderstick on his
  fire relights it as yours. *For modders:* `lv.surfBy` (see Tells).
- **A shoved barrel buries nothing.** Shoving an oil barrel onto your set-down
  lantern or a lit gutterlight buried it, and the lantern could not be picked up
  again. The barrel will not go that way now, as with an item.
- **Lock-gate Three refilling clears its bed.** A monster that cannot swim left
  standing on the drained bed (a banishing or a wanderer can put one there) was
  stuck in the water for good once the lock refilled, and a lantern set down
  there lay burning in the canal. The monster scrambles out to the quay, and the
  lantern is washed up beside it.
- **A bone cage leaves no holes in a lamp's light.** A lamp that caught while a
  bone priest's cage stood round you lit its ring with gaps behind the pillars,
  and they stayed after the cage fell (until a save and load filled them). The
  ring is whole once the cage crumbles.
- **A guided descent is tier 0.** Choosing *Guided descent* (or *Show me* on the
  What's new card) after a win started the recommended delver at the Warden tier
  you chose last, though the guided sheet shows no tier. It plays at tier 0 now,
  and the tier you chose waits on the full sheet for your next descent.
- **A window you only looked in no longer stops the one you play in.** A second
  tab or window that you only opened still wrote its older copy back when you
  hid or closed it, if anything had been added to its log there: the guide's
  lamplighter speaking as it opened, or a key that takes no time (`D`, `g` with
  nothing there, `<` in town, or `z`, `v` or `S` with nothing to use), or if
  it opened in a shop and you closed the shop. The window you were playing in
  then stopped and lost the turns since its last save. Only a turn taken in a
  window, something done to the world, or hiding the guide card counts now, so
  *Hide the guide for good* is still kept after Continue and closing the tab.
- **A save made as you come down the stairs loads seeing the same.** When a new
  level's arrival lit something near the stairs (a brazier, a gutterlight, a
  kept lamp), you did not see by it until your first move, but a save made at
  that moment did, so reloading there could change how the rest of the descent
  went. You now see by it as you arrive, as the save does.
- **The Warden's swallowed spell is told once.** "The Warden's silence swallows
  half the spell" was said again after every reload; it is now said once a
  fight, reload or not.
- **Auto-explore no longer knows where items are before you do.** After a scroll
  of mapping, the Window of First Dawn or a Remnants rumour, explore (`x`) went
  straight to every item on the level, though the map showed none of them: it
  gave the magpie's scroll away for free. It now heads only for items you have
  seen, and treats ground that is on your map but never in your sight as still
  to explore, so it walks the mapped rooms and you see what lies there as you go.
  A dagger you throw into the dark is still fetched: you know where it went.
  *For modders:* `MAPPED` in `lv.seen`.
- **A coffer mimic looks like the real thing.** Its disguise was "a strange
  potion": no potion of your run looks like that, its tooltip had no "You
  don't know what this does yet", it vanished from the map once out of sight,
  and explore never went near it. It now passes for one of the potions of your
  run, with the same name, colour and tooltip, stays on the map where you saw it,
  and explore walks up to it, as it would to a potion. Then it springs.
  Clicking or tapping it travels to it as to a potion. Unmasked out of your
  sight (by fire, say), it stops nothing and its potion stays on your map until
  you look there again. A potion of clarity does not sense a mimic in its
  disguise, and now says so. A modded mimic posing as gear passes for "untried"
  gear, as every piece found below is.
- **The log no longer names what dies out of your sight.** A monster killed
  out of view (by a bellows blast, fire, poison or another monster) was named
  ("The hollow hound dies."), and so was a jelly splitting where you could not
  see it. Neither is said now. A kill of your own you cannot see reads "You
  hear something die."
- **The aim no longer shows where unseen monsters stand.** Aiming a throw,
  a shot, a wand or a bolt spell, the line stopped at a monster you could not
  see (one in the dark, a gloom shade off lasting light, a coffer mimic passing
  for a potion), and a screen reader said "It stops at" its tile. The line and
  the words now stop only at monsters you can see, or saw asleep there; the
  throw itself still hits whatever really is in the way. *For modders:* the
  preview paths take a `known` flag (`throwPath`, `shotPath`, `zapPath`,
  `spellPath`).
- **Flicker's aim no longer finds hidden monsters for free.** Moving the
  Flicker aim over a lit tile where an unseen shade or a disguised mimic stood
  said "Not onto a monster", at no cost. Only a monster you know of is refused
  now. Cast onto one you did not know of, the oil and the turn are spent, you
  stay where you are, and the log says something is standing in that light (a
  mimic is unmasked).
- **Your own attacks no longer name what you cannot see.** A dagger thrown, a
  shot, a wand, Ember Dart or Rebuke that struck a monster in the dark named it
  ("The dagger hits the tunnel goblin."). It now reads "The dagger hits
  something." A wand you have not identified, zapped at a monster you cannot
  see, is no longer named by an effect you never saw: a slowed, bewildered,
  banished, frightened or sleeping creature out of sight shows nothing, so it
  is "Nothing obvious happens." and the wand stays unknown. Sparks and fire you
  still see. *For modders:* `game.seenName(m)`.
- **The aim no longer tells you that a sleeper out of sight has woken.** A
  monster you saw asleep and then lost from view stopped the aim line (and
  Flicker's aim) only while it really slept: once it woke on its tile, the
  line ran on through it, so a sweep of the aim told you it was awake. The aim
  now goes by what you saw, and stops there either way. *For modders:*
  `game.aimKnows(m)`.
- **More wands keep quiet about what you cannot see.** An unknown wand of
  beckoning, exchange or siphoning zapped at a monster in the dark was named
  even when nothing happened that you could notice (the monster could not be
  hauled, the swap failed, or your lantern was already full). It is now
  "Nothing obvious happens." and the wand stays unknown. Hauled to your side,
  changing places or oil in your lantern still name it.
- **Armour that flings a shot back no longer names a shooter in the dark.**
  It now reads "Your armour catches the shot and flings it back at something!"
- **A tallow goblin another monster kills drops a fire that is not yours.** When
  Grisk Lampjaw's fling (or any monster's blow) killed a tunnel goblin outright,
  the torch it dropped lit a fire counted as yours, so the goblins that burned in
  it gave you their experience and counted in your kills. That fire is now the
  monster's. A goblin you strike down, or one the world kills (a vent's blast,
  the cold), still drops yours.
- **The Foundry weighs a part-spent wand fairly.** Since a wand became worth its
  charge, the Foundry counted the charge twice: a spent wand of fireballs was
  offered a spent wand of bewilderment or digging, worth half of it or less. What
  you take is now weighed as it arrives, with its share of charge, so a spent
  wand of fireballs is offered a spent wand of lightning or teleportation again.
  A spent wand still buys no staff, and a full one still can.
- **The new-kit hint waits for a kit you can take.** A mod's kit open from the
  first descent, on a calling you have not unlocked, used up the once-only "A
  second kit is open" hint in your first visit to town, for a kit the character
  sheet could not offer. The hint now names only a kit on a calling you can choose.
- **A mod stall's lamp posts all come back.** A mod stall switched back on while
  you stood on one of its lamp-post cells, or something lay there, lost that post
  for the rest of the descent. It now comes back at the next load or trip home
  once the cell is clear.
- **A burst in the dark no longer names what burst.** A marsh bloat that died
  out of your sight near you still logged "The marsh bloat bursts in a cloud of
  choking gas!", even straight after "You hear something die." Close by it now
  reads "Something bursts nearby."; further off, nothing is said.
- **A contract finished out of your sight waits to be told.** A hollow hound
  burning to death in the dark, or Grisk Lampjaw brought down by a rat where you
  had never been, logged "Contract fulfilled: ..." at once, naming what had died,
  and when. The contract is still done at once (the Ledger counts it even if you
  never come home); its line now comes when you next arrive on a level or in
  Emberwell. A grudge-holder killed out of your sight no longer says its lantern
  clatters to the floor: the lantern and its oil lie there to be found.
- **Deaths out of sight no longer flash in the dark.** A marsh bloat's burst, a
  lampback's lasting glow, a glimmerkin's last light, a goblin's dropped tallow
  torch and the grease it lit, and a grudge lantern coming home were drawn as a
  flash and sparks on cells you could not see, even ones you had never explored.
  They are not drawn now (the light a glow leaves still lights the ground). A flask you throw into
  the dark still splashes where you see it land. *For modders:* those effects
  are marked `hidden` too.
- **A modded mimic posing as a wand or staff shows its charges.** It read "wand
  of gall (0)" or "rimestaff (0/2)", which no wand or staff found below ever
  shows. It now shows the fewest charges a real one can be found with. One
  passing for a bundle of arrows is unmasked as "The 4 arrows were a ...!", by
  the name it wore.
- **Explore no longer paces at a canal's edge for ever.** Beside an umbral arch
  on a canal level, explore (x) could step between the quay and the water for
  ever, spending turns and oil: in the water your lantern is shuttered, so the
  way through the arch looked open; on the quay it burned again, and the way
  was shut. Explore now plans from the water as it would from the quay. And if
  explore ever starts going back and forth between two tiles, it stops and says
  "Explore can't settle on a way on from here. Pick one yourself."
- **The test bot explores by what it could know.** When the game's explore was
  blocked, the sim bot's own search headed for items it had never seen on a
  mapped level, and took mapped ground as explored. It now judges as explore
  does: items seen, mapped ground still to walk, and a mimic's disguise as the
  item it passes for.
- **An exchange in the dark no longer names what you swapped with.** Zapping an
  unknown wand into the dark at a goblin you never saw logged "You and the
  tunnel goblin change places!". It now reads "You and something change
  places!" (the wand is still known: you moved). One that lands where you can
  see it, in the flames you stood in, say, is still named, and its catching
  fire is told.
- **A wand of beckoning is known only by a haul you notice.** Dragging an
  unseen goblin part of the way, up to a chasm, logged "Something is hauled in
  to you!" and named the wand, though nothing reached you and you saw nothing.
  Now nothing obvious happens; and a creature you see stop short is "hauled
  towards you, but something is in the way". One you saw on a lit tile and
  watched dragged off into the dark is "hauled towards you, into the dark",
  and the wand is known.
- **A mimic no longer blocks your hook for free.** With a lamphook, a "potion"
  between you and a goblin (a coffer mimic) emptied the hook's target list and
  refused the swing without a turn passing, which no real potion does. The aim
  now goes by what you know, as a throw's does; the swing is spent on the
  mimic and unmasks it.
- **The wand of dawn names what its own light shows you.** A gloom shade or a
  hushwraith in the ray was "Something shrieks in the light!", and one killed by
  it was only heard dying, though the ray had lit it in plain view. It is named
  now. The same goes for anything that dies in a beaconstaff's light.
- **A wand of fright unmasks a mimic.** Zapped at a goblin past a "potion" in
  plain view, the bolt stopped on the potion, nothing obvious happened, and the
  hidden mimic fled later for no reason you were told. It is now unmasked and
  shrieks and flees, as other wands unmask one.
- **A shared seed's town is the same for a veteran.** Once you had won, two
  more lamplighters came out in Emberwell's square, in today's descent and on a
  walked road too. They walked about on the run's own dice, so a winner and a
  newcomer on the same seed stopped seeing the same rolls in town, and even the
  smith's restock came out different. They now stay home on a shared seed, and
  that seed plays the same for everyone.
- **The guide no longer changes today's descent.** A first-ever descent that
  was today's descent fetched a lamplighter out of a shop to give its advice and
  held them still, which moved the run's dice: a guided newcomer and anyone else
  on the same seed soon saw different things. On today's descent and a walked
  road the advice now comes in the log alone, with the card of things to try as
  before, so a shared seed plays the same for everyone.
- **Mod writers: four worked examples now say and do what the game does.** A
  monster's `onDeath` runs before its carried item is dropped (the `'kill'`
  event comes after), as MODDING now says. The Ledger's "bring home draughts"
  contract takes the draughts when it pays, instead of paying again and again
  for the ones in your pack. The goblin tally keeps its count in the run, so a
  descent carried on after a reload counts every goblin. And a wind-up with no
  `range` reads "1-tile" in its tooltip instead of "undefined-tile".
- **Undo import keeps an older descent safe.** If what Undo import put back held
  a descent saved by an older (or newer) version of the game, it was left where
  the next New descent saved over it, and the title showed no Continue and no
  note, so that descent was lost for good. Undo import now sets it aside, as a
  page load does and as its confirm promised, and the title says so.
- **The Character sheet closes on its own key.** With Character moved to
  another key, pressing it again left the sheet open, and pressing `c` closed
  it even when `c` now did something else. It closes on its key now, like
  Help, the Chronicle and the pack.
- **Nothing hides the end of a descent.** In the second after a death (or the
  dawn after a win), Menu, Help or a click on the side panel could open a sheet
  that the game-over sheet then replaced, taking a half-typed name with it.
  They now bring the game-over sheet up at once. The What's new card counts as
  seen once you put it away, not as soon as it shows.
- **"Show me" on the What's new card lets you read the title's note first.**
  After an update that set your last descent aside (or a save that would not
  load, or a damaged Chronicle), "Show me (guided descent)" went straight to
  making a character, and the note saying where your descent went was never
  shown. It now stops on the title with the note, Guided descent ready to press.
- **Lightview follows Import, Undo import and your other windows.** Every
  other setting changed at once; Lightview stayed as it was until a reload, and
  a new descent kept it. It now follows too, and the old descent's guide card
  and Lightview panel no longer linger behind the title.
- **Switching the guide off stops it now.** Turning *The guide* off in Text and
  hints, or pressing "Hide the guide for good", left the lamplighter talking
  (and the switch left the card up) for the rest of the descent. Both now pack
  the guide up at once; Guided descent on the title still brings it back.
  Switching it back On in the same descent picks it up where it was.
- **Closing a sheet opened from another puts you back where you were.** Esc
  from Help, the Chronicle, Sound and motion or Text and hints opened from the
  title went back to Continue descent, from Change keys in Help to Help's
  Close button, and from Sound and motion or Change keys in Text and hints to
  Done. Focus now goes back to the button you pressed.
- **A burst you can see part of is drawn again.** A bloat bursting just out of
  sight, beside a goblin you could see, poisoned the goblin with no cloud drawn
  over it. A splash or a glow from a death out of sight is now hidden only when
  none of the ground it covers is in view.
- **Turn the Dark turns only what you can see, as it says.** Said with nothing
  in view, it took your devotion and turned a gloom shade you could not see, or
  was refused for free, which told you no shade was near. It now finds, turns
  and counts only things of the dark you can see.
- **Spells no longer feel out umbral ground you have not found.** Moth-lure's
  aim refused the floor beside a hidden arch or bridge ("the ground is only
  shadow"), so sweeping it along a wall found night caches for nothing, and
  Searing Glass left a dark gap on a hidden bridge. To your aims an arch or
  bridge you have not found is the rock or chasm it looks like: a mote there
  gutters out with its oil spent, and the beam lights the bridge as it would
  the chasm (it fades from under your light, as under the lantern). Lasting
  light (the wand of dawn, the beaconstaff, a scroll of radiance) left the same
  dark cell on a hidden bridge or arch; it now lies there as on the chasm or
  rock round it, though it still never holds the bridge or seals the arch, and
  once you find one it is dark again.
- **Candle's Way never leads through rock.** Said shuttered, its ember trail
  could run through an umbral arch you had not found, straight through what
  your map shows as a wall. It now plans only over ground you know of.
- **Workings count only what you see.** Saint Ivo's Censer, Soot Veil,
  Searing Glass, the beaconstaff, the scroll of lullaby and thrown canal water
  counted monsters out of your sight in the log ("one thing of the dark burns
  in it" with nothing in view, "Brackish water splashes over 2 creatures" in
  the dark). They still reach whatever is there, and now say so without a
  number: "something out of your sight". Searing Glass counts what its light
  really lets you see, so an ogre behind smoke is seared but not counted. The
  Censer's description no longer says "that you can see".
- **An unknown wand no longer gives itself away when zapped.** Each wand drew
  its own bolt and colour even when nothing obvious happened, so one charge
  named it whatever its wood. An unknown wand now zaps as a plain bolt in its
  wood's colour. And at a wall beside you every unknown wand is refused, as the
  aim shows; before, only a wand of digging went through, which told you what
  it was. Zapped at something you cannot see, an unknown wand no longer draws
  or sounds its own effect there either (the bile of gall, the dread of
  fright, the rush of quickening, the flash of banishing).
- **A burning or poisoned monster no longer finds you by its own pain.** Every
  tick of a burn or poison, a trap, the fire on the floor or another monster's
  blow told the monster exactly where you stood. A goblin you had set alight
  walked straight to you through a potion of the unseen, a scroll of lampblack
  or a banishing. Now only your own blows show it where you are; anything else
  just wakes it. A glow jelly split by its burn no longer sends the new half
  straight to you either.
- **An oil barrel a monster set off is not yours.** When Grisk's flung tallow
  set a goblin, or you, alight beside a barrel, the blast counted its dead as
  your kills, the burns it left and the slick it lit as your fire. A barrel a
  monster's fire sets off now goes up as theirs, and so do the grease and oil
  it lights, the torches its dead drop and the barrels it sets hissing.
- **What a bloat you killed takes with it is yours.** A bloat you burnt to
  death counted as your kill, but what its burst killed did not. Now it does,
  and the poison it leaves is yours too.
- **Your poison earns the kill.** A goblin you poisoned with a potion or wand
  of gall died of it for no experience and no kill, though your fire counts.
  Poison you deal now counts the same, until a monster's poison takes over.
  The cold of your rimestaff or scroll of hoarfrost forcing a swimmer out of
  the ice is your blow too.
- **A handed-down ring or charm is not tarnished.** The handing down took a
  plus off any heirloom, so a ring or charm read "-1" that did nothing, sold
  for half and cost 40 gold at the Chapel to clear. Only a weapon or armour
  wears a plus now, and only theirs does the gutterlight call worn.
- **Bram's mace, not "a Bram's mace".** An heirloom's name read "a
  Bram's leather armour" or "your Bram's" in every pickup, drop, sale, bucket
  and stash line. The owner's name now stands on its own.
- **Drink the Flame puts out every fire within reach.** It stopped once your
  lantern had no room for more oil, so with a nearly full lantern it put out
  one fire and left you standing in the rest. Now every fire within 2 goes
  out, as the Rites sheet says; only the oil you get is capped (80, and never
  past a full lantern).
- **S does not cast where you aimed on another level.** Cast again remembered
  only the spot, so on a new depth with nothing in sight it threw an ember at
  bare stone, or spilt burning oil or stepped you onto a spot you never chose.
  On another depth it now opens the aim instead.
- **The hallowed ring fades when it fades.** Coming back to a level where your
  Hallowed Ring had long since gone out told you "The hallowed ring fades." on
  arrival. It is now said only on the turn it goes out.
- **The Votary's starting devotion has one home.** The faith numbers held a
  starting devotion for the Votary that nothing read: the 6 a Votary starts
  with is the calling's own.
  *For modders:* `FAITH.votaryStart` is gone (so `--tune FAITH.votaryStart` is
  refused, where it was taken and did nothing); a calling's `devotion` sets it.
- **Shops, the Chapel and the Wick Ledger show what you just did on a long
  descent.** Once the log was full (300 lines, by about the third depth), a
  buy, a sale, Take it off, a Chapel or forge service and a contract taken
  showed no line on the sheet. They do again, however long the descent.
- **One line for a fall, however long the descent.** With the log full, a
  fall through the dark or down Saint Ivo's Steps said both "You crash down
  into ..." and the fall's own line. It says only the fall's line again.
- **A descent set aside by an old copy of the game comes back.** When your
  browser showed an old copy of Lanternfall for a moment (the first visit after
  an update, or a file imported there), it set your descent aside, and the
  newest version never took it up again: no Continue, no note. It now carries
  on where you left it; if the old copy had started a descent of its own
  meanwhile, that one is set aside in its place, and the log and the title
  screen say so. A New descent in a window left on another version,
  over a descent another window has going, now asks first and sets that one
  aside rather than writing over it, and the old copy's note says how to get
  the newest version back.
- **A Chronicle from a newer version is left whole.** An old copy of the game
  left open cut a newer Chronicle down to what it knew at its next night's
  end, so a Warden tier, a Ledger title or a kept lamp's nights could be lost
  for good. It now leaves that Chronicle as it is, and its title and game-over
  sheets say the nights played there are not added to it. If the browser's
  storage is cleared, it stores that Chronicle again just as it was.
  *For modders:* a Chronicle whose `v` is above `CHRONICLE_VERSION` is never
  stored back, nor exported cut down.
- **Full storage is not taken for no storage.** If the browser's storage was
  full to the last few letters when the game opened, the title said the page
  could not save at all, and every save that failed after that failed in
  silence. It now says your save would not fit, as it does when storage fills
  up during play.
- **A damaged Chronicle loads.** A Chronicle or export file with an empty entry
  in its records, the Line or the gutterlights, or a mangled list of Sister
  Ama's names, left the title screen blank or stopped every night's end. Such
  entries are now dropped as it loads.
- **The Character sheet closes on r when r is its key.** With Character moved
  to r on the Keys sheet, r switched to the Lore of Ruin tab instead of closing
  the sheet. It closes now; the arrow keys still switch tabs.
- **Back from a road you did not walk, you are where you were.** Esc from the
  sheet a "Walk their road" button opens put focus on the Chronicle's Back
  button, not on the button you pressed. It goes back to that button now.
- **A restock's gold is never dropped in the canal.** The pile a big restock
  leaves beside a sleeper could land in the water when that sleeper swims (a
  crab, a drowned shambler), and sank a turn later without a word. It lies on
  dry ground now, or there is no pile.
- **"Little to learn" only when there is less to learn.** A rat or a bat two
  levels beneath you still gives its one XP, but the game said there was
  little left to learn from it, and spent its once-only hint and sound on it.
  The line, the hint, the sound and the tooltip's *little to learn* now come
  only when a kill really gives less.
- **Holding the post for a hop says where you are going.** The lamp panel (the
  drawer on a phone) said the line would take you home while you held the post
  for a hop to another lamp. It names that lamp now. *For modders:*
  `REVISIT_TEXT.hopHold`.
- **A hop along the line keeps your scroll of recall.** Reading a scroll of
  recall and then hopping to another lamp silently cancelled it. A hop stays
  below, as the stairs do, so the scroll still carries you home.
- **A kept lamp's post is safe on a depth you skipped.** Riding or hopping to a
  kept lamp on a depth you fell past could set you down among that level's
  monsters, awake inside the lamp's light, and the ride home was refused
  ("Not with Grisk Lampjaw at your back"). The level's monsters near where you
  step out now keep their distance, as newcomers do on a level you come back
  to, a unique with its whole band. A sleeper in a vault or a landmark, a
  unique in its lair and Sir Hollowglass in the Nave's apse stay where they
  are (if one is close, you step out a little further round the lamp). The
  level is made as the stairs make it, ink wells, vaults and all, and by the
  stairs it is as it always was. *For modders:* `game.lampClearLanding()`.
- **A hop is told as a hop, however long the descent.** With the log full, a
  hop to a kept lamp on a depth you skipped was told as the drop down from
  Emberwell. It says the line carried you from lamp to lamp again.
- **Explore asks before it swims on a level you came back to.** On a level
  that had filled up again, explore's walk round the rooms could swim straight
  into a canal with your flasks of oil. It now asks first, once a level, as it
  does everywhere else.
- **What follows you down the stairs out of your sight is *Something*, even
  after a step.** Its name was judged from where you stood before your step,
  so a goblin stepping out round the corner you had just turned, or just past
  your dimmed lantern, was named. It is judged from where you stand now.
- **Inklings stay with their ink.** One that caught you at the stairs came
  through with you and fought on in full light, unburnt, on a level where the
  ink had not leaked. They no longer follow you through the stairs.
  *For modders:* the inkling has `noFollow: true`.
- **What runs from you does not follow you down the stairs.** A shambler fleeing
  your scroll of dread, a goblin running for its life and a timid glimmerkin
  all came after you, still afraid. Only things hunting you follow now.
  *For modders:* `stairFollowers` leaves out `game.isFleeing(m)`.
- **Taking the stairs straight back never stops half way.** If a follower
  stepping out beside you died on its turn and the kill brought you a level,
  you stayed put, its turn was free, and its body lay there until your next
  move. The turn is spent and the body cleared; choose your perk, then take the
  stairs.
- **A shot your armour stops says so.** It was logged as a hit with no number,
  and the next stone within a turn or two was folded into it: "(3). ×2" for 3
  in all. Now it reads "...slings a stone at you, but it glances off your
  armour.", and each shot that hurts has its own number. A hex or a grieving
  note that does no harm makes no armour claim, as it still takes hold.
- **Searing Glass says what it dealt to a glow jelly.** The half that split off
  was counted as damage, so a beam that did 10 said "for 13". It says 10.
- **"You wait a turn" means this turn.** After the second press of explore or
  rest waited and then went on, a later stop for something far off still began
  "You wait a turn. ... is still in sight", turns after the wait. Only the
  press that has just waited says so.
- **Ember-strew counts only what you could know is there.** A coffer mimic in
  its disguise was counted ("under one thing") and named as it caught fire
  while it still looked like a potion, and a tallow-widow at peace was counted
  though the fire passes her by. Neither is counted now; the mimic shows itself
  when the fire bites.
- **The README says nine Help tabs**, as the game has, in both places.
- **Holding a finger on a panel row only reads it.** Held for longer than about
  a second and a half, the lift also pressed the row: a monster's row in the
  drawer walked you over and hit it. However long you hold now, lifting the
  finger does nothing but put the card away.
- **Lightview on a phone shows a short key, clear of you.** The full panel sat
  under the HP strip and covered half the map and you with it (and the pad, on
  its side). On a phone it is now one line under the strip (on its side, the
  top right), the map keeps you below it, and holding a tile tells you why it
  is lit. On touch its last line says "Hold a finger on a tile", not "Hover".
- **A Lore of Ruin card never lands on a hint.** When one find both added to the
  Lore and brought a hint, the card and the hint opened in the same place under
  the strip, one over the other; so did a hint that came up while a card was
  showing. The card now waits until the hint has gone.
- **Aiming on a phone on its side shows Throw and Next.** With the action column
  scrolled down, starting a throw left the verb, Next and Cancel out of sight;
  the column now scrolls back to them.
- **The folded guide is a real button.** On a phone (or a narrow window) the
  guide's "First descent" chip can be reached with Tab and opened with Enter or
  space, and a screen reader hears it as a button that expands.
- **The log follows again after the window narrows.** If you had scrolled the log
  up to read and the window then took the phone layout (Slide Over or Split
  View on an iPad, a narrow desktop window), the two-line log kept showing those
  old lines for good. It shows the newest again.
- **On a phone on its side, the Light tray and the open guide stay above the Home
  indicator.** Their bottom row sat in the strip where a swipe goes home; they
  now leave room for it, as the pad does.
- **A screen reader on touch hears the touch words.** The log and the hint said
  "Tap More › Describe", but VoiceOver read the log line as "Press D". It reads
  what the log shows.
- **A dart trap still goes "Click." on touch.** On a phone the log, and now
  VoiceOver, read the trap's sound as "Tap. Darts hiss out of the walls!". A
  click you make is still said as a tap; the trap's click is left alone.
- **Aiming with Lightview on, the banner is on top.** On a phone the Lightview
  key sat in the same place as the aiming banner and hid most of "tap a square,
  then again". The banner now shows over the key.
- **Lightview on a phone shows how far off you can be seen.** The dashed square's
  "seen from" number sat under the HP strip upright and under the key on its
  side; it now stays just below them.
- **The Lightview key clears the guide chip at Large text.** The bigger chip ran
  a few pixels over the key's top edge; the key now moves down with it.

## Sound, sight and controls (December 2026)

- **A key for Sound and motion.** `M` (shift and m) opens the Sound and motion
  sheet during play, even while aiming; `m` still mutes, and `M` or Esc closes
  the sheet again. No time passes. The Help Keys tab lists it. *For modders:* the
  keymap action is `soundsheet`.
- **Text size changes all the text.** Small and Large under *Text and hints* now
  scale the action bar, the banner, every sheet, the hint toast and the guide card
  as well as the log and the side panel; under Large a sheet still fits the
  window, and on a laptop-width screen the action bar drops its key letters to
  stay on one row. *For modders:* the selectors are listed in the `html[data-fs]` rules in
  `src/ui-guide.js`.
- **Damage to you stays red.** Fire, frost, poison or a shove hurting you used
  to show in the same colour as the same damage you deal. Damage to you is now
  always red, with the kind's colour in its outline and its sparks; damage you
  deal is coloured by kind as before. *For modders:* `dmgFloatColour(e)` in
  `src/data/tells.js`.
- **The lamplighter speaks in a bubble.** On a guided descent the lamplighter's
  advice in Emberwell now also shows in a speech bubble over their head for a few
  seconds (no fade with reduced motion); lines called down the stairs after you
  stay in the log. The bot ignores it (UI only). *For modders:* `renderer.bubble`
  and `wrapBubble` in `src/render-bubble.js` (MODDING.md, "Hints").
- **The Wickworks hall zigzags.** Baffles, stubs of wall from the top and
  bottom walls in turn every 8-12 tiles, now break up the foundry's long hall,
  with now and then a block of pillars between two of them. Cinder adders and
  other things that shoot can no longer see (or spit) down the whole hall:
  the longest clear line along it is about half the hall where it was all of
  it. Vents, catwalks, kilns, doors and the casting floor are untouched.
  Levels you have already visited keep their old shape. *For modders:*
  `WORKS.baffle` in `src/data/works.js` (`every`, `gap`, `block`; on `--tune`)
  and `lv.works.baffles`.
- **Tooltips for touch and keys.** The numbers and buttons that explained
  themselves only to a mouse resting still now show their note in the game's own
  box: at once on hover, when you Tab to them (health, experience and the four
  stat numbers now take focus), or when you hold a finger on them for half a
  second on a phone; the next tap, or Esc, hides it. Screen readers read the
  same words. Text size scales the box. The bot ignores it (UI only).
  *For modders:* any `title` or `data-tip` gets it; `src/ui-tips.js` (MODDING.md, "Hints").
- **An arrow for a danger off screen.** Zoomed right in, sight reaches further
  than the view: in a headless check at the largest zoom, about one stop for
  danger in 45 on a 1280x800 window (one in 11 on a phone) had a danger the
  camera's lean could not bring on screen. Now a red chevron at the edge of the
  map points to it, with its letter in its colour, for as long as it counts as a
  danger. The view and zoom do not move, and nothing pulses. The bot ignores it
  (UI only). *For modders:* `edgePoint` and `drawEdgeDangers` in `src/render.js`.
- **D describes where you are.** `D` (shift and d) writes a short summary to
  the log and to screen readers: depth and street, health, oil and the dial,
  what is in sight with distance, direction and whether it hunts or sleeps (five
  at most, then "and N more"), what is underfoot, and the stairs and city lamp
  once you have seen them. No time passes; it also sends the arrival card away.
  A hint teaches it once. The bot ignores it (UI only). *For modders:*
  `game.describeSurroundings()` in `src/describe.js`.
- **Tidier code.** The tells pack no longer carries an `api.addLore` fallback
  that could never run: `buildRegistry` always provides it. *For modders:*
  nothing changes; `api.addLore` works in every pack and mod.
- **The fonts come from this site.** Alegreya Sans, IM FELL English SC and
  JetBrains Mono used to load from Google Fonts; the same files, unmodified, now
  come with the game (about 1 MB, in `fonts/`, with their licence), so the page
  asks no other site for anything and the map's glyphs look the same offline.
  The bot ignores it (UI only). *For modders:* `css/fonts.css`; credits in the
  README.
- **Plays offline, and installs as an app.** Once the site has loaded, it plays
  with no network, and many browsers can install it (a lantern icon, its own
  window). A new version takes over the next time the game is opened fresh
  (every tab closed), or at once when you press **Reload** on the title screen;
  reloading the page (F5) keeps the old one. It swaps in all its files at once,
  so a page never mixes two versions. Saves
  and the Chronicle are untouched. A copy you run yourself is unchanged: no
  service worker, edits show on reload. The bot ignores it (UI only).
  *For modders:* everything in `mods/` is kept for offline play with nothing to
  register; fetch what must stay fresh with `cache: 'no-store'` (MODDING.md,
  "Testing your mod").
- **Change your keys.** *Change keys*, at the foot of Help and under *Text and
  hints*, lists every action and each way of moving: choose one and press the
  key you want. If something else had that key it is told in a line ("w was
  Lightview, which takes k instead": it takes your old key when it has none
  left), Delete or Backspace clears a row and *Reset all* puts the usual keys back. A move
  takes a letter, and Shift with it still runs; the arrows, the numpad, Esc, Tab
  and Enter stay as they are. The action bar, Help's Keys tab, the key on each
  hint and the guide's list follow your keys; Help's paragraphs still name the
  usual ones. Kept with your settings, not in the save. The bot ignores it (UI
  only). *For modders:* read `ui.keymap` and `ui.dirs`, not `KEYMAP`;
  `ui.hintKey(key)` maps a default key (MODDING.md, "Hints").
- **Less told by colour alone.** We looked at the map, the
  side panel and the main sheets as players with each common colour blindness
  see them. Spotted traps were four
  colours of `^`, and the dart plate, tripwire and cracked floor looked alike;
  they are now `^` (darts), `¬` (tripwire), `∞` (gas vent) and `╳` (cracked
  floor). A gear comparison marks better and worse with ▲ and ▼ as well as
  green and red, and says so to screen readers. Lightview numbers its tiles at
  every zoom (at the smallest the 1 and 2 washes looked alike), and remembered
  tiles faintly too. The bot ignores it (UI only). *For modders:* `?cvd=deut`,
  `?cvd=prot` or `?cvd=trit` after the address shows the page through that
  colour blindness (MODDING.md, "Hints").
- **Load a mod from a file.** The title screen's new **Mods** button takes a
  `.js` mod from your computer and runs it from the next reload, with no copy
  of the game needed: it is kept in this browser (never in an export), can be
  switched off or removed, and the sheet warns plainly that a mod is code with
  the same access as the game, your saves included. One that fails to load is
  switched off and named on the title screen; `?nomods` after the address starts
  without any. A descent played with one is marked *modded* on the title screen
  and the Wall of Names, and still counts. The bot ignores it (UI only). *For
  modders:* relative imports (`'../src/...'`) work as they do in `mods/`; the
  run record's `mods` and `reg.fileMods` (MODDING.md, "Loading a mod from a
  file").
- **Modding exercises.** Four graded exercises in `exercises/`: a monster, a
  hint, a landmark, and a tuning experiment that keeps the win rate inside
  8-12%. Each has a task, a starter and a solution, and `node tools/exercise.mjs
  <n>` grades your work step by step with a hint for each step that fails.
  *For modders:* MODDING.md, "Exercises"; `landmarkFit` in
  `tools/landmark-kit.mjs`.

## Long game II: knowledge you keep (December 2026)

- **The Remnants.** Three peoples never left the city: the Tallow-Widows in
  the Chandlers' Ward, the Punt-folk in Bellwater and the Dimmed Choir in the
  Glass Nave. Each keeps one hold a descent, behind a plain door. They are not
  hunting you: turn your lantern down to Wick, or shut it, and walk into one to
  talk. They trade for lantern oil, never gold: tallow bombs, eel stew, a punt
  ride to the stairs down, a canal chart, a lullaby scroll, a potion of the
  unseen, a candle-tithe for devotion, word of the Warden, and a safe night's
  rest (the rest, stew and ride never with danger in sight). Bright, they will not talk, and walking into one again attacks: then
  the whole people turns on you for good. Every descent has them, today's
  descent too. Parley is now a Lore of Ruin entry you can find. Saves from
  before this update cannot be continued (save version 14); your Chronicle
  carries over. *For modders:* peoples, offers and prices are
  `REMNANT_PEOPLES` in `src/data/remnants.js` (on `--tune`); a `parley`
  pendingChoice kind; `game.harmless(m)` for target filters;
  `game.noRemnants` and the sim's `--no-remnants` (MODDING.md, "The Remnants").
- **The Keeper ending and the Archivist.** Find every page of the Codex and
  lifting the Dawnstone offers a third ending, SET IT BACK: the stone goes back
  in its cradle for the next age to find. It is a win like END HERE, worth
  half again, with its own end screen, its own line on the Wall of Names and a
  line on the Night card. Pages found that same night count; not in today's
  descent or a walked road. Your first keeper's win opens a new calling, the
  Archivist: Tamsin Reed's apprentice, who knows every scroll on sight and
  reads echoes by Wick light, with a dagger, leather, a scroll of mapping, one
  potion of healing and a flask of oil. The Codex now says how many pages are
  left before the stone may be set back. Your Chronicle is upgraded (version
  5); nothing is lost and old wins stay ordinary wins. *For modders:* the
  ending is an `api.addEnding` with an `ok` (`src/packs/keeper.js`); a
  `keeperWin` event and Chronicle event, `totals.keeperWins`, `totals.dawnWins`
  now filled in by a migration step, and a trait `echoSight` (MODDING.md, "The
  Keeper ending").
- **District secrets.** Every entry in the Lore of Ruin now belongs to a
  district. Know all but one of a district's entries and, once a descent, a
  guarded vault waits on one of its depths, behind a plain door: a flooded wine
  cellar, a tallow strongroom with a brazier still lit, a counting-house the
  canal got into, a pattern store behind its own bellows vent, a vestry under a
  chandelier, a hoard the roots kept. Its guards are the district's own, and
  its hoard is mostly the level's own best finds, gathered in behind them,
  with one more from deeper down, gold, and perhaps a relic from Bellwater on. The Lore of Ruin tab shows each district's
  entries and whether its vault is open, and the Night card says when you open
  one. Not in today's descent, a walked road or a descent with memories off.
  Saves from before this update cannot be continued (save version 13); your
  Chronicle carries over. *For modders:* the map and the vaults are
  `SECRET_HOMES` and `SECRET_VAULTS` in `src/data/secrets.js`; a room's `found`
  may now be a function of the room; `game.noSecrets` and the sim's
  `--no-secrets` switch the vaults off (MODDING.md, "District secrets").
- **Echoes of the last night, and the Codex.** With your lantern at Open or
  brighter you may see a pale shimmer: an echo of the last night. Step into it
  and a figure (one of your own fallen, if your line has any) plays out a short
  scene that ends in what they hid, a warning about traps or something
  waiting, or a page of the city's history. The pages go to the Drowned
  Archive, Emberwell's new building, and to the Chronicle's new Codex tab:
  three for each district, eighteen in all. Find a district's whole chapter and
  the stairs down on its first depth are on your map when you arrive there (not
  in today's descent; at first every depth was marked, which gave a veteran
  about 2 points of wins). Saves from before this update cannot be continued (save version
  12); your Chronicle carries over. *For modders:* `ECHO_SCENES` and `CODEX` in
  `src/data/echoes.js`, the `'lastNight'` event (MODDING.md, "Echoes and the
  Codex"). The Archive stands on the town's last free plot, so it has the new
  shop flag `yields`: a mod's shop with no plot takes the Archive's place.
- **Monster pages.** Every kind of monster now has a page that fills in over
  many nights. Trade blows with one and its tooltip gains its accuracy and
  dodge, and how often it hits you. Kill three and it shows how that kind
  fights: each wind-up, how to step out of it, how hard you must hit to break
  it, and when it runs. Die to one and it says how, with a tip for next time.
  The Chronicle (`;`) has a fifth tab, Monsters, with every kind you have met,
  how often you have seen, fought, slain and died to it, and its pages; the
  rest show as ???. Your Chronicle moves to version 4 and keeps everything; the
  counting starts now. *For modders:* `chron.monsters` (MODDING.md, "Monster
  pages"); a monster can carry `tip`, and a tell `dodge`, to say it better.

## Magic and the Chapel (December 2026)

- **The Wickwright, and spells that burn oil.** A new calling, unlocked by
  relighting 4 city lamps across your descents: a lamplighter of the Line who
  learnt to speak through the flame. Press `s` for your spells (`S` casts the
  last again). Each is paid in lantern oil and lands harder the brighter your
  dial (Wick, Open, Blaze), and is heard further off. A wickwright learns a new
  one at levels 1, 2, 3, 4, 5, 6, 8 and 10: Ember Dart, Wick-ward, Soot Veil,
  Moth-lure, Tallow-mend, Drink the Flame, Ember-strew, Searing Glass and
  Flicker. They start with a wick-knife, a brass reservoir that holds 1800 oil
  and two flasks. Spells need the lantern in your hand, not in town, not
  swimming, and not while you carry the Dawnstone; a Warden that remembers a
  wickwright takes half from spells in its first phase. Help has a new tab,
  Magic and the Chapel. Saves from before this update cannot be continued.
  *For modders:* `api.addSpell(def)` (MODDING.md, "Spells and prayers"), the
  calling field `school`, the `'spellCost'` filter, the `'cast'` and `'levelUp'`
  events, `level.motes` and `level.sear`; sim flags `--no-cast` and
  `--calling a,b,c`.
- **The Votary, devotion and prayers in the dark.** Anyone can now earn
  **devotion** (✝, up to 20, for one descent) by giving light away: lighting a
  wayside candle (¡, a candle-end in a wall niche, one or two a level; walk into
  it, 5 oil or a tinderstick), relighting a city lamp, tending a fallen
  delver's lantern, kneeling at a dawn altar, or keeping vigil in Sister Ama's
  Chapel (free, once each trip home that went deeper than before). Never from
  killing or resting. A new
  calling, the **Votary**, unlocked by lighting 6 wayside candles across your
  descents, spends it on prayers (`s`): Turn the Dark, Small Mercy, Bless the
  Blade, Rebuke, Hallowed Ring, Still Flame, Candle's Way, Vigil and Hallow the
  Lamp, learnt at levels 1, 1, 2, 3, 4, 5, 6, 8 and 10. Prayers need no lantern
  and cost 1 less in the dark or on holy ground (beside a lit candle, on an
  altar, in a relit lamp's ring or a Hallowed Ring). Votaries start with a
  dagger, a flask, three tindersticks and 6 devotion; a Warden that remembers a
  votary swallows the first prayer said in its sight each phase. The Chronicle
  now counts candles lit, spells cast, prayers said and devotion earned.
  *For modders:* prayers are spells with `school: 'candle'` and
  `pays: 'devotion'` (`api.addSpell`); `game.addDevotion(n, why)`,
  `game.onHolyGround(x, y)`, the `'prayerCost'` and `'devotionGain'` filters,
  the `'pray'`, `'devotion'`, `'votive'` and `'gutterTend'` events, the calling
  fields `devotion` and `trait.devout`, tiles 48-49, `level.votives` and
  `level.hallow`; Chronicle version 3; sim flag `--no-chapel`.
- **Sister Ama's blessings.** In the Chapel, "Ask for a blessing": for 30 to
  60 gold Ama lays one blessing on you for the descent ahead, and it lasts
  until you next stand in Emberwell. One at a time; paid when you choose, so
  looking costs nothing. The Steady Wick (your lantern burns 15% less), Warm
  Hands (you heal faster), Quiet Feet (sleepers wake less), against the Dark
  (things of the dark hit 2 less), Clear Sight (traps sensed further off, even
  in the dark), the Lit Path (your next city lamp needs no oil and catches
  sooner) and the Candle (3 devotion now, 1 more from every source). The side
  panel shows what you carry. *For modders:* `api.addBlessing(def)`,
  `game.blessBonus(field)`, the `'blessing'` event, a shop service's `note`
  field; sim flag `--no-bless` (MODDING.md, "Sister Ama's blessings").
- **Reliquaries and holy relics.** From depth 4, some levels hide a sealed
  reliquary (†) in a wall niche. Walk into it and pray it open with 4 devotion
  for a holy relic: the Censer of Saint Ivo (swing it for 4 devotion, a
  votary 3: things of the dark nearby burn and flee), the Lamplighters' Rosary
  (while you hold 10 devotion, a votary 6: your lantern burns 20% less and
  every devotion source gives 1 more) or the Finger of the Tallow Saint (while
  you hold 6, a votary 4: your blows burn things of the dark and theirs land
  softer). A relic tells you when your faith wakes it and when it goes cold.
  The ground before a reliquary is holy. *For modders:* the item fields
  `holy`, `faith` and `faithAt`, `game.holyHeld(id)`, the `'reliquary'` event,
  tiles 50-51 and `level.reliquary` (MODDING.md, "Reliquaries and holy relics").
- **Tuning the two new callings.** Small Mercy now heals 4 + your level (it
  was 4 + half your level), so a votary's prayers carry it the way a potion
  carries everyone else. A wayside candle gives 2 devotion (a votary 3), up
  from 1. *For modders:* the sim's bot keeps Ember Dart and Ember-strew away
  from oil barrels (`Bot.barrelNear`), saves devotion for Vigil from depth 14
  (`Bot.prayKeep`), and its stuck guard also catches three-tile loops and
  stairs travel (`Bot.flipWatch`).
- **Faith on the character sheet.** The character sheet (`c`) has a Faith
  section: the devotion you hold, the blessing you carry, the spells or prayers
  you know, and each worn holy relic with what it needs (awake, or cold until
  you hold enough devotion). *For modders:* `faithSheet(game)` in
  `src/ui-rites.js`.
- **Fixes to magic and the Chapel.** Keeping vigil in the Chapel now needs a
  trip that reached a new depth, so walking down one flight and back no longer
  fills your devotion. A wick-ward now soaks up only what would reach you, after
  resistances, the Finger of the Tallow Saint and the Blessing against the Dark,
  and a blow it soaks whole costs no health. A lamp lit by Hallow the Lamp gives
  no devotion back. Turn the Dark is refused, at no cost, with nothing of the
  dark in reach. Candle's Way now also shows a reliquary. Putting on a holy
  relic no longer reads "your the". The devotion line on the side panel and the
  Prayers sheet are shorter, so neither spills over. Two blessing texts are
  corrected (Warm Hands names the Second wind perk; Clear Sight says what it
  does when you sense no traps yet). Small Mercy now heals 4 + three quarters
  of your level (it was 4 + your level): measured on fresh seeds, the Votary
  was winning clearly more often than the other callings. *For modders:* `game.wardSoak(n)` is now
  called by `game.damage()` after resistances, not through the
  `'playerDamage'` filter; `game.vigilOpen()` reads `s.faith.vigilDeep`;
  `s.faith.prayers` is gone (prayers are counted in `s.magic.n`); the sim has a
  `--chronicle veteran-magic` fixture whose Warden remembers a wickwright and a
  votary.
- **Which version you are playing.** The foot of the title screen names the
  version the site is running (*Version c2f51c2 · 2026-12-12*: the commit and
  its date), or *Local copy* for a copy you run yourself. If a newer version
  has been published since the page loaded, it says so and offers a reload, so
  you never play a mix of old and new files without knowing. *For modders:*
  `VERSION`, `versionText()` and `newerVersion()` in `src/version.js`; the site
  is published by `.github/workflows/pages.yml`, which stamps its copy with
  `tools/stamp-version.mjs` (the repository itself always says `local`).
- **An easier pack to read, and your gear kept safe.** The pack (`i`) and the
  shops list what you are using first, under *In use*, each with a tag for its
  slot (weapon, armour, ring, charm, lens), then the rest by kind, under
  *Potions*, *Scrolls*, *Wands and staves*, *Oil and tools*, *Ammunition*,
  *Weapons*, *Armour*, *Rings*, *Charms* and *Lenses*. Every item keeps its
  letter, and the list scrolls to keep the one you choose in view. The pack
  in the side panel is grouped by kind the same way. A shop will no longer buy what you are using: the
  button says *In use: take it off first*, and *Take it off* (`R`) puts it
  away without leaving the shop, so you can then sell it. Your chest at home
  takes worn gear as before. *For modders:* a kind of your own goes under
  *Other* unless you add it to `PACK_GROUPS` (`src/ui.js`); `ui.inUseFirst(list)`,
  `ui.slotWord(it)` and `ui.groupedRows(list, row)` in `src/ui.js`; the engine's
  `game.sell()` is unchanged (the sim's bot and mods can still sell worn gear).
- **Gear compared with what you wear.** Choose a weapon, armour, ring, charm or
  lens in your pack or on a shop's shelf and it says what wearing it would do to
  the numbers on your side panel, in place of what you have on: *In place of
  your dagger: damage 1-4 → 1-8 · accuracy 75 → 60*, green for better and red
  for worse (damage, accuracy, dodge, armour, crit and sight). A ring is
  compared with each ring you wear when both hands are full; a cursed piece
  says it will not come off. Untried gear is compared as its kind alone, so a
  hidden plus or curse stays hidden. *For modders:* `ui.gearCompare(it, known)`
  and `ui.compareHtml(it, known)` in `src/ui.js`, and `gearRows(now, then)`,
  which compares two `game.stats()` results.
- **A sleeping monster no longer threatens a blow.** A monster put to sleep in
  the middle of a wind-up (a wand of drowse, a lullaby) used to leave its
  hatched tiles on the floor for the rest of the visit, though the blow could
  never come. Now the wind-up is dropped when it falls asleep, and a wind-up long
  past its turn is no longer marked. (In the sim, a bot on a dry lantern kept
  stepping out of a sleeping priest's cage and back in, for 2,000 turns.)
  *For modders:* `activeTells()` and `tellCellSet()` skip sleeping monsters and
  tells more than two turns past `due`; `monsterTurn` calls `cancelTell` on a
  sleeping or disguised monster that still holds a `tell`.

## Long game I: every night leaves a mark (December 2026)

- **The Relit City register.** Emberwell's lamplighters now write down every
  city lamp anyone has ever relit. The Chronicle's Shaft (`;`) shows all thirteen
  lamps: gold if one has ever burned again, with how many nights it has burned,
  and who lit it first and since when you hover over it. The Night card tells you
  when a lamp burns for the first time since the city went dark, and when the
  last of the thirteen does. When a lamp catches, the log says whether anyone has
  lit it before. It is a record only: each descent's lamps still start dark, and
  the Warden, the town's glow and the line count this descent's lamps alone.
  Lamps relit before this update are counted as relit "before the register".
  *For modders:* `chron.flags.lamps` (by depth: `relit`, `firstNight`, `firstBy`,
  `lastNight`, `byName`), read through `lampRegister(chron)` and
  `lampEntry(chron, depth)` in `src/lamps.js`; `lampMarker(game, depth, chron)`.
- **Sister Ama's candle wall.** When a fallen delver's lantern burns down below,
  Sister Ama lights a candle for it on the wall of the Chapel of the Last Candle,
  and the Chapel now shows the wall: every candle with its name, and when and
  where they fell in its tooltip. At three candles Ama will tell you about any of
  the newest nine, free; at five she holds the rite of the chosen flame: for 50
  gold, once a descent, pick a death from the Line of the Flame and your flame
  carries its memory in place of the oldest of the three it was lit with (walk
  away and she gives the gold back). The Night card tells you when the wall
  reaches three, five, twelve, thirty and sixty candles. Every lantern gets a
  candle, even if you always play under the same name; names that burnt down
  before this update are the wall's first candles. The Line of the Flame page
  names the wall too.
  *For modders:* `chron.flags.candles` (`{ name, night, place, depth, by, last }`),
  `game.candleWall()`, `game.riteOptions()`, `game.riteCost()` and the numbers in
  `src/data/candles.js`; a shop service may set `shown(game)` and cost 0 (free),
  and may answer with a choice; the `epitaph` and `rite` effects and events. The
  sim's `--no-rite` flag stops the bot paying for the rite.
- **Carried lanterns.** A unique that kills you below takes your lantern, and now
  Emberwell's lamplighters keep count, night after night. Once one has taken a
  lantern it earns a title from them (Lantern-thief; at three, Gatherer of Flames;
  at six, Crown of Stolen Light; at ten, Lamplighter of the Deep), told on the
  Night card and shown in its tooltip, with whose lanterns it took and how many
  have come home. The Line of the Flame page lists the lantern-takers. A title is
  only a name: the unique is no stronger for it. And while your flame remembers a
  unique carrying a lantern from your line, the Wick Ledger keeps a standing
  contract on it: you need not take it, and it takes neither of your two places.
  Kill the unique while it carries the lantern, then come back to the board to be
  paid (40 gold, and 15 more for each depth down where the lantern was taken).
  *For modders:* `chron.flags.carried` (by monster id: `taken`, `home`, `names`,
  `first`, `last`), read through `carriedTally(chron)` and `carriedEntry(chron,
  id)` in `src/carried.js`; `CARRIED_TITLES` in `src/data/carried.js`; standing
  contracts through `game.standingBounties()` (kind `'grudge'`); the tooltip
  section `carried`.
- **Walk their road.** Every death in the Line of the Flame now keeps its seed
  and the spot where the delver fell. Press *Walk their road* beside a recent
  death (or on the title screen, which takes you to the Line) to start a descent
  on their seed, with any character you like: the same streets, the same things
  waiting in them, and a chalk mark (†) where they fell. Go deeper than they did,
  or lift the Dawnstone if they fell in the Warden's hall, and they count as
  avenged: the Night card says so, the Line of the Flame shows who walked their
  road, and the Chronicle keeps the roads walked for good. On another's road your
  flame keeps no memories, no fallen lanterns burn, and the Warden remembers
  nobody, so the night is as close to theirs as it can be. Deaths from before
  this update cannot be walked.
  **The same seed now always makes the same city.** Each depth is made on a
  random stream of its own, so what you do above no longer changes the levels
  below (before, every step you took reshaped the depths still to come). Today's
  descent really is the same for everyone now. Old seeds make different levels
  than they used to.
  *For modders:* `game.onLevelStream(depth, part, fn)`; `s.walk`,
  `game.walkMark()`, `walkable(rec)`, `walkableRoads(chron)`, `roadsWalked(chron)`
  in `src/walkroad.js`; death records' `seed`, `x`, `y`, `levels`;
  `chron.flags.roads`; the `walkmark` and `walkpassed` effects.
- **The Long Night.** Some nights now end with a page of a story: Sister Ama
  reading from the Chapel's book of how Emberwell's sky went out, how the line
  began and what sits at the bottom of the city. Twelve chapters, read at most
  one a night on the Night card, with the chapel bell far off. Pages turn as the
  Chronicle grows: nights counted, delvers fallen, lamps in the register,
  landmarks found and the Lore of Ruin; dying turns them as surely as winning,
  up to the last three, which need a won descent or all thirteen lamps relit.
  Read every page again on the Chronicle's new fourth tab, *The Long Night*,
  which also says what turns the next. It is a story only and changes nothing
  in a descent. If you have played before, you start at the first page and
  catch up one a night.
  *For modders:* `chron.flags.longNight`; `src/data/longnight.js` (`LONG_NIGHT`,
  chapter `need`s); `longNightTold`, `longNightPage`, `turnPages` in
  `src/longnight.js`; `registerNightEnd(fn)` in `src/chronicle.js`; the `page`
  sound.

- **Small fixes.** The *Walk their road* button on each death in the Line of
  the Flame is now the small button it was meant to be. For the sim: when the
  game's auto-explore steps back and forth between two tiles (a monster blocking
  the short way is in sight from one and not the other), the bot now follows its
  own way to the unexplored instead of standing there for 2,000 turns.
- **Fixes from a review.** A death in a descent you began before this update
  (and loaded afterwards) is no longer offered as a road to walk: its streets
  were made the old way and could not be made again. Ama's epitaphs, the mark on
  a walked road and the death screen say "taken by lightning" or "by the cold",
  not "by a lightning", and the mark gives a monster its article ("taken by a
  tunnel goblin"). The candle wall no longer announces "Five candles" when an old
  list of names has just made eight. A Long Night page says it was read as the
  night it closed ended, on the Night card and the tab alike. The Chronicle button
  on the title screen names the Long Night tab. Standing contracts show their
  state in a small box, and the rite's choices are titled by name, with the night
  they fell underneath.

## After the variety sweep (December 2026)

- **Tidying up.** Fewer curses: about one found piece in twenty is cursed now
  (it was one in twelve). A curse's log line names the piece once ("The drowned
  oath ring tightens on you. It is cursed", no longer "The drowned oath ring
  (cursed) tightens on you"). The Equipped list in the side panel puts two worn
  pieces to a row (a cursed piece gets a row of its own, still marked cursed;
  hover a piece for what it does), and pack rows sit closer, so more of your pack
  shows on a laptop screen. "Fastest win: 1 turn", not "1 turns".
  *For modders:* `game.curseName(it)` and the fourth argument of
  `game.itemName(it, withQty, known, tag)`; `CURSE.cursed` is 0.05. The content
  census (`node tools/sim.mjs N --census`) now lists everything bought, with a
  total that matches the bot's `bought=` note.
- **Fixed:** a wand of light zapped past a night cache's shadow arch no longer
  lights the arch for good (a lit arch will not let you through, so it could
  seal you inside). The scroll of radiance and the beaconstaff already spared it.
- **The test bot shoots and grinds its glass.** Nothing changes in the game
  itself: the bot that measures the win rate now buys the lens that suits its
  calling (or the lighthouse lens with a long bow), lances through the bullseye
  lens and the burning-glass, flashes crowds through the cinder and smoked
  lenses, and keeps a bow or a hand latch with its arrows or bolts: it draws at a
  far threat, shoots (glass-tipped arrows at dangerous things) and takes its
  sword back when something closes in. So the new lenses and launchers are now
  part of the balance it measures.
  *For modders:* sim flags `--old-lens`, `--no-ranged` (A/B) and
  `--bot-lens <id>`; the census adds a lenses-worn table (each lens's own effect)
  and shots per launcher.

## Variety sweep (December 2026)

- **A ring on each hand.** Rings are their own kind now, and you wear two at
  once, beside one charm and one lens: weapon, armour, ring, ring, charm, lens.
  Everything you wear adds up, though two of the same ring count once (a ring of
  might and a ring of warding both count; a second ring of might does nothing). Putting on a
  third ring asks which one comes off. The Night walker starts with the ring of
  shadows on one hand and the other free. The side panel lists what you wear
  (the empty slots share one row), and the character sheet (c) has a Worn list. Saves from before this change
  cannot be continued (save version 10).
  *For modders:* `kind: 'ring'` items, `SLOT_KINDS` and `slotsFor(kind)` in
  `src/data/lenses.js`, `game.toggleEquip(id, slot)`, `game.wornOf(kind)`,
  `game.wornItems()` and `game.wornDefs()` (MODDING.md, Lenses, "The slots" and "Rings and charms").

- **Untried gear, trade-offs and light curses.** Weapons, armour, rings and
  charms found below come untried: their plus, any affix and any curse show
  once you wear them, or once they are named (the scroll of naming now names
  gear too, and Pellam at the Apothecary will, 25 gold a piece). A single piece
  may carry an affix, a word before its name: good (keen, biting, quilted,
  hushed, wick-bright), a trade-off (gloaming: +2 damage, light 1 shorter;
  gilded, tallowed, feverish) or bad (sooty, guttering, clattering, leaden,
  pitted, brittle, sallow). The pack, the shop and the tooltip list every
  upside and downside. About one found piece in twelve is cursed: once worn it
  will not come off (nor be dropped, thrown, sold or stashed) until a new scroll
  of absolution or Sister Ama in the Chapel (90 gold a piece) lifts the curse.
  The Great Kiln burns out curses and bad affixes. Shop goods are never untried
  or cursed. Two new Lore of Ruin entries, two hints, a Fighting help line and
  new sounds for a curse taking hold and letting go.
  *For modders:* worn fields may be negative (`accMod` is new), a `drawback`
  text field, `api.addAffix(def)`, item fields `it.affix`, `it.veiled` and
  `it.cursed`, and `game.wornMods()`, `game.liftCurses()`, `game.isStuck(it)`
  (MODDING.md, "Trade-offs and curses").

- **Staves, and three spell scrolls.** A staff zaps like a wand (z) but never
  runs out: it holds two or three charges and gathers one back every 40 to 80
  turns you carry it. Six turn up below, and on Pellam's shelves: the
  wickstaff (spits a burning coal; oil where it lands catches), the tidestaff
  (a surge knocks everything on the line two steps away), the snuffstaff (a
  3x3 cloud of smoke), the rimestaff (cold and slowing, and water on the line
  freezes), the gloamstaff (a hood of dark: the creature loses you and cannot
  pick you out past a step for 10 turns) and the beaconstaff (lights the ground
  for good, dazzles, burns shadow things). The pack, the side panel and the
  tooltip say how many charges a staff holds and when the next comes back; a
  scroll of recharging fills them. New scrolls carry the same spells once, on
  everything near: lampblack (hoods everything in sight), the undertow (throws
  back everything within 2) and hoarfrost (cold and slowing within 3). New
  sounds for a staff's charge coming back, a hood and a surge; a hint, a help
  line and the zap key's words.
  *For modders:* `kind: 'staff'` with `max` and `recharge`, `game.hoodMonster`,
  `game.surgeAway`, `game.chillMonster`, `game.cellsNear`, and
  `game.freezeWater(cells, turns, what)` (MODDING.md, Wands, "Staves").

- **Arms with a gift.** Twelve new weapons and eight new armours, most with a
  gift and many with a price. The tallow brand and the kiln-blade set foes
  alight; the rime pick bites with frost and slows; the thurible flail dazzles;
  the dawnlight sabre sears shy and shadow things; the wick-knife feeds your
  lantern 12 oil on a kill; the gloamsteel dirk strikes three times as hard from
  the dark, but dims your light. The ferryman's pole keeps foes at arm's length
  (+6 dodge) and shoves, the canal gaff hooks, the tolling maul knocks foes back
  but rings. Two launchers (the one-handed hand latch and the long spire bow)
  and glass-tipped arrows that dazzle. Armour: the lamplighter's coat (more
  light), inkweave cloak (quiet but dark), kiln apron (half damage from fire),
  barbed jerkin (bites back), bell-bronze mail (tough but loud), mossback hauberk
  (faster healing), glass-scale coat (throws back shots) and warden's iron (the
  best, and it scrapes). Ten new affixes: searing, rimed, dawn-forged, thorned
  and kiln-fired; wild, smouldering and heavy; rusted and snagging. All are found
  below and sold at the Banked Forge. A new hint and new sounds for light off a
  blade and barbs biting.
  *For modders:* the worn fields `burn`, `chill`, `dazzle`, `dawnBane`,
  `oilDrink`, `ambush`, `thorns` and `resist`, ammunition `dazzle`, and
  `game.wornSum`, `game.wornAll`, `game.resistOf`, `game.dazzleBy` (MODDING.md,
  "Arms with a gift").

- **Stranger rings, charms and lenses.** Ten new rings: ember (fire hurts less),
  briar (bites back), rime (frost on your blows), glint (dazzles, but catches the
  light), the hungry coal (+3 damage, slower healing), felted (quiet, but a soft
  grip), sighting (+12 accuracy), verdigris (poison cannot touch you),
  wickdrinker's (oil from every kill) and the drowned oath ring (+2 damage and
  armour, more oil burnt, and always cursed when found). Eight charms that do
  stranger things: the ferryman's token turns one death back and crumbles; the
  soot-cat talisman bursts into smoke when a blow leaves you low; the last-light
  amulet relights a dry lantern; the lamplighter's amulet gives oil for every
  lamp you light and faster healing in its ring; the gloaming token dims your
  light for quiet and triple damage from the dark; the cutpurse's farthing makes
  more blows critical but jingles; the tinderbox talisman keeps what you set
  alight burning; the drowned man's amulet keeps your oil and your healing in
  the canals. Six new lenses at the Apothecary: lighthouse, bullseye, fish-eye,
  smoked, the burning-glass (a Lance that sets alight) and cinder (a Flash that
  scorches). A charm now makes a sound going on and off. Two new Lore entries
  and a hint.
  *For modders:* the worn fields `crit` and `fireTurns`, the lens fields
  `flashRadius`, `flashDaze`, `flashScorch`, `lanceOil`, `lanceMark` and
  `lanceBurn`, the flags `deathWard`, `smokeWard`, `lastLight`, `lampKeeper`,
  `swimmer` and `clings`, and `game.wornWith(flag)`, `game.lanceCost()`
  (MODDING.md, "Rings, charms and lenses with a stranger gift").

- **New potions, scrolls and wands.** Ten potions: mossmilk (heals a little
  every turn for a while), bell-bronze (+4 armour), kiln-heart (+3 damage, and
  fire hurts less), knowing (names one unknown thing you carry), glowworm (your
  light reaches further, but so does your notice; thrown, it marks what it
  splashes), soot (a cloud of smoke round you), and four that are worse drunk
  than thrown: quenching (chokes your lantern; thrown, it puts fires out),
  pitch (slows; thrown, it leaves a slick that burns), gall (poison) and canal
  water (you forget the level's map; thrown, what it splashes forgets you). Ten
  scrolls: the kiln-mark (a good affix on your weapon), lullaby (sleep for what
  stands near), the lamplit eye (marks everything in sight), slipping (a short
  hop clear), the magpie (shows the level's loot), the wary step (shows its
  traps), false dawn (a free Flash), and three never to read on purpose:
  tolling, the grasping dark (curses something you wear) and thirst (drinks
  your oil). Eight wands: oilpour, gall, fright, exchange (swap places),
  beckoning (haul something to you), siphoning (damage that fills your lantern),
  and two bad ones, quickening and knitting. More colours, titles and woods to
  hide them. Two new Lore entries and a hint.
  *For modders:* the item fields `foul` and `noShelf`, the statuses `mending`,
  `bronzed`, `kilnheart` and `aglow`, and the `game.brew*` effect methods
  (MODDING.md, "Brews, scrolls and wands").

- **Balance after the sweep.** With about eighty new things in the loot,
  healing potions, oil flasks and gold had become rarer finds (about 60% of
  what they were). They are back near their old share. The four commonest bad
  kinds, quenching, canal water, tolling and thirst, turn up half as often. The
  Hollow Warden is thinner: 230 health, never under 170 (was 270 and 200).
  *For modders:* the sim's `--tune` now reaches one item's field
  (`item.ring_regen.regen=1.5`), every item of a kind (`freqKind.ring=0.5`) and
  the sweep's tables (`CURSE`, `STAFF`, `ARMS`, `CHARMS`, `BREWS`), and
  `node tools/sim.mjs 1000 --census` counts how often each item is generated,
  found, bought, worn and used, and how often curses trap the bot.

- **Fixes after the sweep.** On the Dawn Road, a scroll of slipping and a
  wand of exchange only set you down on ordinary ground, so the stone's light
  can no longer seal you inside an umbral room. A monster your thorns kill in
  the middle of its blow no longer drinks your oil or poisons you. The
  last-light amulet fills a lantern you shuttered but leaves it shut, and does
  nothing on the Dawn Road, where thirst and quenching no longer say your
  light went out. Gear you sell is looked over before it goes on the shelf: no
  untried, cursed, minus or badly made piece is ever for sale, and the Salvage
  Exchange melts down a drowned oath ring rather than shelve it. The side panel
  folds the empty slots into one row so your pack stays in view, and marks a
  cursed piece; the ring choice no longer offers a cursed ring. The scroll of
  tolling's line says thirty tiles, as its description does; the ferryman's
  token says it turns back any death, as it always did.
  *For modders:* `game.roadLanding(x, y)` (is it safe to set the player down
  there on the Dawn Road?), `game.shelfClean(it)`; the MODDING ring example is
  now `ring_coalband` (the old `ring_ember` id merged into the game's ember ring).

## Endings (December 2026)

- **The Dawn Road home.** The stone's choice now offers a second way to end
  the night: carry the Dawnstone back up all fifteen depths to Emberwell. Reach
  the square and it is a dawn win, worth double the score, with the city's first
  morning in an age. The night is already won when you lift the stone, so a fall
  on the road still counts as an ordinary win (no gutterlight, no line). The
  road is hard on purpose: the stone lights you at radius 9 and cannot be
  shuttered (it burns no oil), every depth wakes and hunts you the moment you
  arrive, and hollows, things of the Warden's dark, climb the stairs after you,
  more of them the higher you get. Only a relit city lamp's ring keeps the
  hollows off: they will not step into it or climb out inside it, and you can
  rest there (r) while they wait at the edge. Water does not hide the stone and
  a hushwraith cannot snuff it; Flash and Lance still spend your lantern's oil
  (the lantern button reads "Stone: no shutter" on the road). Nothing carries the stone for you: the lamp line, a scroll of
  recall and a collapsing floor all refuse. A scroll of teleport still works, but
  it never drops you inside a sealed umbral room the stone's light would keep
  shut. The end screen, the title's record table and the Chronicle mark a dawn
  win; the Chronicle counts them, and the Warden remembers the stone carried
  home (a little more health) alongside the winner's calling. A hint, a Help line, a What's new line, two Lore of Ruin
  entries (The Dawn Road, Refuge) and five new sounds teach it.
  *For modders:* see "The Dawn Road home" in MODDING.md: `game.takeDawnRoad()`,
  `game.onDawnRoad()`, the `hollow` monster, the `DAWN` numbers in
  `src/data/dawnroad.js`, the `dawnRoad` and `dawnWin` events, `summary().ending`,
  `.dawn` and `.road` (`road.depths` counts each depth once, the first time you
  climb to it), and `chron.totals.dawnWins`. The bot takes the road with
  `node tools/sim.mjs --dawn`; `DAWN` and `HOLLOW` are on `--tune`.
- **Lifting the Dawnstone asks how the night ends.** Stepping onto the stone
  still lifts it and floods the Warden's hall with light, but the run no
  longer ends on the spot: time stands still and a choice opens. END HERE gives
  the same win and score as before (Esc takes it too); THE DAWN ROAD (above) is
  the second option. A save made with the choice open loads with it open.
  *For modders:* `api.addEnding({ id, name, desc, ok?, take })` adds an
  option; `game.winDescent(id)` ends the run as a win and records
  `game.s.ending`; the new `liftDawnstone` event fires as the stone is lifted,
  and `win` now fires when an ending is taken.

## Light against dark (December 2026)

- **Small fixes from a review of this group.** Ink no longer stays inside a
  relit lamp's ring, on Velvetcap's glowcaps, on roots that grow back or on a
  trap you have just spotted: the lamp's shelter is now safe to rest in. A
  thrown potion of fire (or anything else that splashes fire) burns the ink it
  lands on, as the tile text always said. Lightview's line for lit ink now
  says what it does: it still spreads into dark floor beside it, and only your
  own lantern at Open or brighter pushes it back. The ink tooltip no longer
  says "Ink" twice. A Flash that hits things you can see and things you
  cannot now says both. Aiming a Lance with nothing in view starts down the
  longest clear line instead of always to the east.
  *For modders:* `game.inkTidy(list?)` clears ink from cells a mod has lit or
  changed by hand; `game.inkPushedAt(x, y)` says whether your lantern pushes
  ink back there.

- **The Inkdark: the dark creeps back.** From depth 4 to 14 every level has a
  night well (sometimes two) on the floor farthest from the stairs. Linger
  there (about 350 turns at depth 4, 250 at depth 14) and it starts to
  overflow with ink, which spreads a few cells at a time into dark floor.
  Light stops it: lit floor never takes ink, and your lantern at Open or
  brighter pushes it back as you walk at it. Fire burns it away; a scroll of
  radiance or a wand of dawn clears it for good. Standing in it, your lantern
  drinks oil twice as fast and you cannot rest, and every so often it gives up
  an inkling (a small, fast biter that keeps to the ink, burns in your light
  and is worth no experience). While you are away it draws back. To make up
  for it, wandering monsters turn up more slowly on a level with a well (every
  300 turns or so instead of 260). Ink shows on every tile
  you have seen and on the minimap, so you can watch it come. The Lore entry
  Inkburn is now findable; there is a hint, a Basics help line, a What's new
  line, tooltip and Lightview lines, and three sounds (leaking, drawing back,
  burning). Saves from before the Inkdark cannot be loaded (`SAVE_VERSION` 9).
  *For modders:* `src/data/inkdark.js` (`INK`, on `--tune`; `INK_ENABLED`),
  tile 47 `T.NIGHT_WELL`, the `ink` level layer, the `inkling` monster, and
  `game.noInk`; see MODDING.md, 'Inkdark'. The sim has `--no-ink`.
- **Lenses: a fourth equipment slot.** Pellam Rook's Glimmerglass Apothecary
  now grinds lenses that fit over your lantern glass, one at a time (fit or
  remove one from your pack; it takes a turn and clicks). The verdant lens
  (200 gold) softens your light: while your lantern lights you, things notice
  you from 2 tiles nearer. The amber lens (240) makes a Flash cost 40 oil and
  the wick ready after 14 turns. The pale lens (180) makes a Lance reach 12
  tiles and its line stay lit for 100 turns. The side panel has a lens row,
  Lightview's ring and panel show what a worn lens does, and a hint points
  them out in the Apothecary. (Saves from before this group cannot be loaded
  anyway: see `SAVE_VERSION` 9 above.)
  *For modders:* item kind `lens`, `EQUIP_SLOTS`, and the worn fields
  `notice`, `flashOil`, `flashCooldown`, `lanceRange` and `lanceTurns` (any
  worn item may carry them); the bot buys the verdant lens (`--no-lens` for an
  A/B). See MODDING.md, "Lenses".

- **Flash (`e`) and Lance (`a`): the lantern is a weapon.** Flash throws
  the shutter wide for 60 oil and a turn: everything standing in your light
  is dazzled for 3 turns (a boss or a unique for 1), so it misses more, cannot
  shoot and cannot wind up a big blow, and shy and shadow things burn in it
  and flee. The wick then needs 20 turns; the lantern gauge counts them down.
  The blind and the Lampless Abbess do not care. Lance pinches the flame to
  one beam for 30 oil: the line it draws stays lit for 50 turns, and whatever
  it touches is marked for 12, seen anywhere in your line of sight even in
  the dark, and easier to hit. A white bang and a falling, cutting whine; the
  Lore entries Flash and Lance can now be found. Saves from before this can't
  be continued (they are set aside, not deleted).
  *For modders:* `game.flash()`, `game.lance(x, y)`, the `dazzled` and
  `marked` statuses, `level.lance`, the `'flash'` and `'lance'` events, and
  `FLASH`/`LANCE` on `--tune`; see MODDING.md, "Lantern arts: Flash and Lance".

- **Lightview (`w`).** Press `w` to see the light as the dark sees it: every
  tile in sight shaded and numbered by its light (0 dark, 1 lasting light such
  as moss or a relit lamp, 2 lit), a dashed square for how far off you can be
  noticed (4, 8, 13 or 22 by the dial; 7 on moss when shuttered or unlit), found
  umbral ground outlined, a relit lamp's shelter and, with the lantern set
  down, how far it lures. A panel says each rule in words, and hovering a tile
  says why it is lit and whether something there would notice you. It costs no
  time and stays on until you press `w` again. A soft glassy click when it
  turns on, a lower one when it turns off.
  *For modders:* `src/lightview.js` has the pure functions (`lightview`,
  `noticeRule`, `explainTile`, `lightviewRules`, `sourceAt`) and
  `SOURCE_NAMES`, where a mod names its own light sources; see MODDING.md,
  "Lightview".

## Finish the city's maps (December 2026)

- **Small fixes from a review of the new maps.** Drawing a lamp kiln's oil
  with `g` now takes a turn, as walking into the kiln always did. Burnt roots
  no longer grow back over your lantern if you set it down there. A creature
  standing in a hollow's neck when the roots seal it steps out first instead of
  ending up inside the root wall. A fire running across a big grease or oil
  patch is announced once, not every turn it spreads. The vent tooltip says
  "turns".
  *For modders:* `kilnInteract` goes through `game.act`; `game.outsideSeal`
  finds where a monster in a sealed hollow goes; `s.igniteSaid` is the turn the
  catch line was last said.

- **The test bot can swim.** Nothing changes in the game. The bot that
  measures the win rate keeps out of the canals while it carries a spare oil
  flask; `node tools/sim.mjs --swim` plays the same seeds with a bot that swims
  whenever that is the shorter way, and prints one A/B line. Over 400 runs the
  swimming bot won 37 against 35 (9.3% against 8.8%), within chance: the canals'
  cost (double steps, a shuttered lantern, flasks slipping away) roughly evens
  out with the shorter routes.
  *For modders:* `--swim` is in `BEHAVIOUR_FLAGS` in `tools/sim.mjs`; the bot
  totals count `swimTurns`.

- **Rootward is overgrown.** Depths 13 and 14 are still old caves or rooms,
  but now the roots have them. Root walls (`§`) plug some passages and grow out
  of the rock; there is always a way round, but they burn. Press `g` beside one
  to hold your lantern to it (30 oil and a turn), or let fire on the floor find
  it (a flask, a tinderstick, spilt oil and a spark), and the fire walks on
  through the rest of the wall. Curtains and clumps of hanging roots (`¦`) can be
  walked through but not seen through, and nothing more than a step away sees
  whoever stands in them, you included. Where Rootward is built on the old
  rooms (about one level in four), one or two hollows dug into the rock are
  sealed with root, with something the roots have hoarded inside: burn your way
  in. The old caves have no rock thick enough to dig a hollow in, so cave
  levels have none. Leave a level for 150 turns or more and what you burnt grows back, hollow
  seals too. Two hints, the City help tab, the tooltips, the What's new card
  (shown again once) and two new Lore entries (*Root fire*, *Regrowth*) explain
  it, and roots catching and roots grown back each have a sound.
  *For modders:* tiles `T.ROOTS` 43, `T.HANGING_ROOTS` 44, `T.ROOT_ASH` 45 and
  `T.ROOT_BED` 46; `ROOTS` in `src/data/roots.js` (on `--tune`); `lv.rootward`,
  `lv.rootBurnt`, `lv.rootLeft`; `game.burnRoot`, `kindleRoot`, `sealHollows`,
  `regrowRoots`, `hiddenByRoots`; the `rootBurn` and `regrow` effects. See
  MODDING, *Rootward*.

- **The Wickworks is a foundry.** Depths 9 and 10 are now one long foundry
  hall, with workshops packed along both sides and a walled casting floor
  (where the Great Kiln and the Bellows Gallery stand when they turn up). One or
  two chasms cross the hall, spanned by iron catwalks (`═`). Lines of bellows
  vents (`≋`) cross it too. Each line blasts flame on its own beat, every 7 to 10
  turns, for 3d6 fire and burning. For two turns first its grates glow, with a
  count on them, and the bellows wheeze. Hover a vent to see when it blasts.
  Monsters keep off glowing vents, you are warned once before you step onto one
  about to blast, and travel waits for the blast to pass. Oil or grease on the
  grates catches. Lamp kilns (`∩`) in the hall's walls each refill your lantern
  once, by up to 150 oil: walk into one, or press `g` beside it (either takes
  a turn). A hint, the City
  help tab, the tooltips and the What's new card (shown again once) say so, and
  the blast, the wheeze and the kiln each have a sound. Now and then the
  Wickworks is still caves.
  *For modders:* tiles `T.CATWALK` 36, `T.KILN` 37, `T.KILN_COLD` 38 and
  `T.GRATE` 39; `WORKS` in `src/data/works.js` (on `--tune`); `lv.works`;
  `game.blastIn`, `ventDue`, `ventCharged`, `ventDanger`, `ventLook`,
  `drawKiln`; the `bellows`, `bellowsDraw` and `kilnOil` effects. See MODDING,
  *The Wickworks*.

- **The Hollow Warden is a little thinner.** The foundry's open hall makes
  depths 9 and 10 harder going, so the Warden starts at 270 health instead of
  300 and never drops under 200 (it was 222). Each lamp you light still takes 6.
  *For modders:* `WARDEN_BASE_HP` and `WARDEN_MIN_HP` in `src/data/lamps.js`.

- **The Chandlers' Ward is greased.** Every level of the ward now has three to
  six patches of old tallow grease on its floors (shown as a dull waxy `≈`). It
  never dries, and it burns like oil. The ward's goblins carry tallow torches:
  one that dies on or beside grease or oil drops its torch in about half the
  time, and the fire runs along the grease. Kill them away from it, or lure them
  onto it and step back. A hint, the City help tab, the tooltip and the What's
  new card (shown again once) say so, a torch falling has its own sound, and the
  Lore of Ruin has a new entry, Tallow torch.
  *For modders:* a lasting `grease` surface (`lasting: true`, in `FLAMMABLE`),
  `GREASE` in `src/data/surfaces.js`, the district field `hazard: 'tallow'`, the
  monster field `tallow: true`, `game.layGrease()`, `game.tallowDeath(m)` and the
  `torch` effect.

- **The Chandlers' Ward has streets.** Depths 3 to 5 are no longer the old rooms
  and corridors. Crooked lanes three wide cross the ward, a few of them fallen in
  so the street ends at a T. Every block is packed with old tallow shops that
  share their walls, behind doors you cannot see through (some stand open, some
  walls have come down). Where two streets cross there is a square with a dry
  fountain you can see across but not walk over, and somewhere a walled market
  yard, where the Tallow Exchange stands when it turns up. Stand just inside a
  shop door and what hunts you has to come through it, so it usually reaches
  you one at a time (in the doorway itself the street side is still
  open): a hint says so the first time something hunts you there, and so do the City help tab and the What's new
  card (shown again once). Now and then the ward is still the old caves.
  *For modders:* `src/gen/chandlers.js` (numbers in `WARD`), registered with
  `api.addGenerator('chandlers', ...)`; tile `T.FOUNTAIN` (42); a room on
  `lv.rooms` with `keep: true` is never taken for a special room; `lv.ward`
  says where the square, fountain and yard are.

- **Spilling oil takes a turn.** Pressing `p` now costs a turn like any other
  action, so whatever is coming gets its step while you pour, and you can no
  longer lay slick after slick in a single breath. A spill that is refused
  (no lantern in hand, too little oil, nowhere dry) still costs nothing.
  *For modders:* `game.spillOil()` now runs through `game.act`.

## Living floors (December 2026)

- **Living floors, tidied.** Fire and oil laid on a level where the last fire
  had long gone out no longer vanish on their first turn (this hit about a
  quarter of thrown flasks, and spills and barrels too). Townsfolk in Emberwell
  step round burning ground instead of catching fire. A priest's bone cage puts
  out the oil and fire on the cells it fills. The lamphook pulls a foe into the
  cell its aim checked, on a knight's move too. A spill with just over a cell's
  oil left now says there is too little oil. A tinderstick no longer "flares"
  twice in the log, and the spill hint no longer shows once you have spilt oil.
  Hounds and ogres that fear fire now walk round a brazier at your side instead
  of standing still, and only balk when the fire really blocks or turns them.
  *For modders:* the spill words read `SPILL`, so `--tune SPILL.oil=...` and
  mods change them too.
- **Some things fear fire.** Hollow hounds and deep ogres will not step onto
  or beside burning ground, or beside a brazier's coals. A flask thrown between
  you in a corridor holds them back for as long as it burns (in the open they
  walk round it); one caught in the fire walks out
  of it rather than through to you; stand by a brazier and they will not close
  in on that side (they walk round to another side if there is one). Their descriptions and the Habits line in the tooltip say so,
  the log tells you when one balks, a hint names it the first time one hunts
  you while you carry a flask or a tinderstick, and finding it out is a new Lore
  of Ruin entry, *At bay*. The What's new card mentions it and shows again once
  for returning players.
- *For modders:* `game.burningAt(x, y)` (burning ground or a brazier);
  `habits.fears: ['fire']` now counts braziers; `game.fireRoute(m)`;
  `FIRE_FEAR_RANGE`, `FIRE_ROUTE_MAX` and
  `FEARS_FIRE_TEXT` in `src/data/photic.js`; runtime field `m.fireBalk`. See
  MODDING.md, *Photic temperaments and habits*.
- **Frost breath freezes water.** When a gloom drake's breath crosses water
  or a canal, that water turns to **ice** for 10 turns. Anything can walk on
  it, including things that cannot swim. Anything swimming in a canal as it
  freezes takes 1d6 cold and is forced out, you included. When the ice thaws,
  you go into the canal if you are standing on it, and monsters that cannot
  swim scramble ashore. Cracks show for its last 3 turns, and travel and
  auto-explore keep off cracked ice over a canal. Fire melts ice at once (a
  flask, a fireball or a tinderstick), ice takes no oil or fire, and lightning
  does not run through it. You get a hint the first time you see ice, a new
  Lore of Ruin entry, *Frozen water*, the hover tooltip shows how long ice will
  hold, and freezing and thawing have their own sounds. The bot walks off ice
  that is about to thaw and keeps off canal ice while it is keeping dry.
- *For modders:* tile `T.ICE` (35); `game.freezeWater(cells, turns)`,
  `game.iceAt(x, y)`, `game.iceUnder(x, y)`, `game.iceLook(x, y)` and
  `game.thawCells(list)`; the `'freeze'` event now has a listener (the ice pack);
  the numbers are `ICE` in `src/data/ice.js` (on `--tune`). The new level layers
  `ice` and `iceT` are saved; saves stay at version 7, the version this release
  already brings. New effects `freeze` and `thaw`. See MODDING.md, *Ice: frozen
  water*.
- **Weapon arts.** A **mace** (35% of the blows that land) and a **great
  hammer** (60%) knock the foe a step straight back. Behind it is where the fun
  is: a wall (or a door, a pillar, a barrel) hurts it for 2d4, another monster
  hurts both for 1d6, a chasm drops it to the next depth, burning ground or a
  brazier sets it alight, and oil sends it sliding a step further. A
  **lamphook** reaches two tiles: press `v` to strike something two steps off
  over open ground, and a hit drags it a step closer (across a fire, if one lies
  between). The Warden does not budge. A weapon's art is shown in your pack, at
  the shop and in its tooltip. Four more Lore of Ruin entries can be found:
  *Slammed*, *Collided*, *Dropped* and *Hooked*. The bot hooks hunters two tiles
  off with a lamphook, and fights with whatever its weapon does.
- *For modders:* item field `art` (`{ kind: 'shove', chance }` or
  `{ kind: 'hook', reach }`), monster field `steady`; `game.shove(m, dx, dy)`,
  `game.hookAt(x, y)`, `game.hookPath(x, y)`, `game.weaponArt()`; the numbers
  `SHOVE` and `HOOK` in `src/data/arts.js` (on `--tune`). New effects `shove`
  and `hook`. See MODDING.md, *Weapon arts: shove and hook*.
- **Lay your own fire.** Press `p` to spill 60 oil from your lantern onto
  your tile and the one beside you nearest the closest monster you can see. It
  costs no time, and it waits for a spark. The new **tinderstick** (Wenna sells
  six at a time, and they turn up below) lights the one tile it lands on: oil
  catches, bare floor burns for a moment. A thrown **flask of oil** still bursts
  over a 3x3 for 2d4 and sets what it hits burning for 3 turns, and now its oil
  goes on burning on that 3x3 for 3-4 turns. **Lightning runs through water:**
  strike something standing in water with a storm scroll or a wand of sparks or
  lightning and everything else in the water joined to it (up to 6 steps) takes
  half, you included; the zap preview warns you when you stand in it. Two more
  Lore of Ruin entries, *Spilt oil* and *Conduction*, can be found. The bot
  still throws flasks, never spills, and holds its lightning when it would come
  back through the water.
- *For modders:* `game.spillOil()`, `game.flaskFire(x, y)`,
  `game.lightTile(x, y)`, `game.conductCells(x, y)`,
  `game.shockReachesYou(targets)`; the numbers `SPILL`, `FLASK`, `TINDER` and
  `CONDUCT` in `src/data/surfaces.js` (all on `--tune`); item fields `stack`
  (with `bundle`), `lands` and `shock`. New effects `spill` and `conduct`.
- **The floor can burn.** Oil, fire and smoke now lie on the floor. A barrel
  that goes up leaves its oil burning outward from where it stood, a tipped
  brazier's coals and the Bellows Gallery's breath leave burning ground, and
  any fire that touches oil sets it going. Burning ground sets alight whatever
  stands in it, glows in the dark, and dies down in a few turns, often to
  smoke. Nothing sees into or through smoke: not you, not your lantern's light,
  not a monster taking aim. Walking into fire asks you twice, like a trap, and
  auto-explore goes round it. Monsters that fear fire now have something to
  fear. Two Lore of Ruin entries, *Ignition* and *Smoke*, can be found. Saves
  from before this change are set aside (save version 7).
- *For modders:* `game.addSurface(x, y, 'oil' | 'fire' | 'smoke')`,
  `game.surfaceAt`, `game.clearSurface`; the reaction table, fire cap and
  timings are data in `src/data/surfaces.js`; the layers `lv.surf`/`lv.surfT`
  are saved through `LAYERS`. New effects `ignite` and `smoke`. See MODDING.md,
  *Surfaces: oil, fire and smoke*.

## Saves you can carry (December 2026)

- **Export and import.** The title screen has **Export**: one file with your
  Chronicle, your settings and the descent in progress, to keep or to take to
  another computer. **Import** reads such a file and shows both sides first
  (nights, wins, lore found, any descent in progress: here, and in the file);
  only when you say so does it replace the Chronicle, settings and descent here.
  What was here is kept, and **Undo import** puts it back (dropping whatever was
  played since the import, so export first if you want to keep that). Files from older versions are brought up to
  date; a descent saved by another version is set aside, not deleted. A file
  that isn't an export, or is damaged, changes nothing and says why.
- **Your legends live in the Chronicle.** The uniques you have met and slain and
  the relics you have found used to sit with the settings. They move into the
  Chronicle the first time this version loads, counts and all, so they travel
  with an export. Nothing is lost.
- **The Chronicle has a version.** It now says which shape it is in and is
  brought up to date one step at a time, so later updates can add to it without
  risking what you have. A damaged Chronicle is still copied aside, as before.
- *For modders:* `src/store.js` is the only way to browser storage and lists
  every key (`LASTING_KEYS`); `CHRONICLE_VERSION`, `CHRONICLE_MIGRATIONS` and
  `migrateChronicle` in `src/chronicle.js`; `chron.legends`. Keep lasting mod
  data in `chron.mods`: it is exported with the Chronicle. Anything a mod writes
  to storage itself is not. See MODDING.md, *The Chronicle*.

## Keeping the game's promises (December 2026)

- **The Gloamcloak says what it does.** It hides you whenever your lantern is
  not lighting you: shuttered, out of oil, or set down. Then nothing can see you
  unless it is right beside you, and sleepers wake half as often again. At Wick,
  nothing awake more than 4 tiles away picks you out (a sleeper can still wake).
  The cloak worked like this before; only its text was short of the truth.
- **A unique carrying a lantern says so.** When a unique killed one of your line
  and carries their lantern, its tooltip now has a *Carries a lantern* line:
  whose it was, that it makes the unique tougher, and that killing it brings the
  lantern home (with the heirloom, if there was one). The Warden's memories
  moved to their own *It remembers* line in the same way.
- **Older saves really are set aside.** A save from another version of the game
  (older, or newer if your browser served an old copy of the game) still can't
  be continued, but it is no longer deleted: it is kept, as it was, under
  `lanternfall.save.old` in your browser's storage, where your browser's storage
  allows (one copy; a later one replaces it), and the title screen says so. (The
  Wave 3 notes said older saves were set aside; until now they were deleted.)
- **MODDING.md.** The lessons list now runs to thirteen: the Lore of Ruin,
  Hints, City lamps, Landmarks and the Chronicle joined it, and it no longer
  promises lessons for features that are not built. The contents list every
  section, the unique bands match the game, and the notes on inkdark and burning
  ground no longer describe things that do not exist yet.
- *For modders:* `src/tooltip.js` gives
  `addSection(info, { id, title, text, order })`, `getSection` and `sectionsHtml`;
  `describeMonster()` returns `sections` (`lantern` for a unique carrying one,
  `remembers` for the Warden).
  The tests no longer hold uniques to 4-6 or relics to 5-10, only to a loose
  sanity bound (40 and 60): each one is checked for a band, a relic of its own,
  `arrive`, `omen` and `aura`, and each relic for a way to be found, so a mod or
  a content wave can add a seventh unique.

## Kindling, with a moment in it (December 2026)

- **Your flame kindles the lamp.** A dead city lamp no longer wants six turns of
  waiting. After the oil, the wick takes its flame from your lantern: 1 heat a
  turn at Wick, 2 at Open, 3 at Blaze, and it catches at 6. Shuttered, it holds
  its heat for as long as you stay beside it. The lamp glows wider as it takes,
  and a dashed ring on the map shows how far its light will reach.
- **First light.** The moment a lamp catches, everything hostile standing in its
  ring that it can see takes 2d6 plus the depth (double for shades and other
  things of the dark) and reels for two turns. The street still wakes when you
  start, so the choice is yours: blaze it quickly and meet them after, or hold
  the wick shuttered and open up when they are in the ring. A new Lore of Ruin
  entry, a once-only hint, a sound and a side-panel block (Hold / Let it catch)
  teach it. The sim bot holds at the last breath and opens up for company.
- **The light-readers read it back.** Blind things (the hollow hound, the
  lamp-deaf ogre) feel the heat of first light but are not dazzled by it, and the
  Lampless Abbess is neither dazzled nor hurt the worse for it. What the lamp
  catches round a corner you can't see is hurt all the same, but you only hear
  it. "Let it catch" after a Blaze opens at Open when the oil has dropped too low
  for a Blaze, as `f` does, and the kindling hint comes with your first lamp.
- **Fixes from the merge review.** With your lantern set down beside a dark lamp,
  `g` and the panel's *Kindle it* button now go to the lamp, not the lantern (`d`
  still picks the lantern up). Kindling by hand no longer tells you to shutter at
  the last breath, since shuttering holds nothing then. First light says which
  things reel and which fall where they stand, counts a disguised mimic in plain
  view as seen (and shows its damage), and no longer names what it kills out of
  your sight. Its Lore entry now needs something that was hunting you. The
  side-panel button reads *Open up* until one more turn would catch it. The
  dead-lamp hint waits if your oil is already in, the kindling hint leaves the
  screen when the lamp catches, and the catch plays one first-light sound instead
  of a pile of chimes. Older records show "Depth 9" rather than a bare 9, and the
  Lore count only counts entries you can find. A kindle in progress in a save from
  before this change starts again from cold (its old `left` is not read).
- *For tool users:* `--band`'s budget verdict comes from a 95% interval for the gap
  (OVER only when all of it is past +2 points), and warns when `--unlocks` makes the
  halves play different callings. A run count after a flag that takes no value
  (`balance-guard.mjs --no-bench 20`) is the run count again. `test-all.mjs` names
  each file as it starts and kills a file after `--timeout` seconds (600 by default).
- *For modders:* a `firstLight` event `(depth, lamp, monsters)`; `game.kindleFeed()`, `game.kindleByHand()`,
  `game.firstLightTargets(x, y)`, `game.darkThing(def)`, `game.dazzledByFirstLight(def)`
  (honours `noDazzle` and the `'blind'` temperament); a hint may carry its own
  `gap`, and an `until(game)` that takes its toast down early; `withLoreTotal(totals,
  chron, reg)` counts live entries only when given the registry; the numbers are
  `KINDLE_HEAT`, `KINDLE_FEED`, `KINDLE_HAND`, `KINDLE_GLOW` and `FIRST_LIGHT_*` in
  `src/data/lamps.js` (`KINDLE_TURNS` is gone). `s.kindle` holds `heat`, not `left`.

## The measuring stick (December 2026)

- **Nothing changes in play.** This one is for whoever keeps the game fair: the tests
  run on every push (GitHub Actions) and run side by side, a balance guard checks the
  win rate, stuck runs and turn speed in one go (`tools/balance-guard.mjs`, weekly on
  GitHub Actions too), the bot can use landmarks (`--landmarks`, with an A/B line
  against the plain bot), and `--band` checks what forty nights of progress are worth
  against a first night. Runs that stopped mid-step used to go uncounted; now every run
  is a win, a death, stuck or an error, and the guard fails if one is not. *For
  modders:* `--tune wardenBaseHp=280` (and `wardenPerLamp`, `wardenMinHp`) tries the
  Warden's health without editing source; `--chronicle file.json` starts runs from your
  own Chronicle. The veteran Chronicle has found only the Lore entries a player can
  find, and the `--landmarks` bot never walks off a lamp it is kindling.
  The bot no longer waits for ever for a hunter that cannot reach it (a jelly on the
  quay while it treads water): after `WAIT_FOR_MAX` turns it goes to it.

## Truth pass: the game keeps its word (December 2026)

- **The sleeper hint waits for quiet.** "It's asleep" no longer shows while something
  in view is hunting you, or for a monster sent to sleep mid-chase.
- **A broken Chronicle is no longer lost in silence.** If your Chronicle cannot be
  read, the damaged copy is kept in the browser and the title screen tells you where,
  instead of the next save quietly overwriting every unlock. A second break gets its
  own copy rather than being lost behind the first, and if the browser will not keep
  a copy at all, the note says so instead of promising one.
- **Loading a save changes nothing.** A loaded descent no longer re-notices the
  monsters already in view, so the "You see..." lines and a unique's greeting come
  exactly when they would have without the save.
- **What's new tells the truth about fire.** The fire line no longer promises spilt
  oil or a burning Chandlers' Ward; it says what barrels and braziers really do.
- **Your descents.** The title screen counts your wins out of runs by calling, for
  the last 20 nights and all time, and says so if the last 20 win more than 12%. The
  records table names the street of your deepest depth instead of hiding it in a
  tooltip.
- **The Lore of Ruin owns up.** The fourteen entries for things the city has not
  built yet no longer sit as `???` chips that never turn over. They are listed by
  name under *Still to come*, and the count, the Sapper and *Student of Ruin* reckon
  only with the 22 entries you can find today. Two hints that pointed at them now
  point at entries you can find.
- **Nothing happens in silence.** Every effect now has a sound: a soft scuff under
  each blow, a swish for anything thrown or shot, a glassy ping when a bolt is turned
  back, a goblin chief's war-horn, a pen-scratch and two notes for a Lore find. The
  frequent ones are short, quiet and never quite the same twice. A unique's arrival,
  a boss's turn, Old Tollan's bell, a relic and the dawn moved into the sound tables
  with everything else, so a mod can retune or replace them and the no-silence test
  covers them. Each blow's scuff comes from where the blow lands: a fight across the
  level is out of earshot, and a near one pans with its hit.

### For modders

- `readChronicleText(text)` in `src/chronicle.js` reads a stored Chronicle and
  reports `unreadable`; `backupChronicleText(store, text)` keeps it under
  `CHRONICLE_BACKUP_KEY` (later breaks under `.2`, `.3`...) and returns the key, or
  null; `unreadableNote(key)` words the title-screen note to match.
- `afterMove({ quiet: true })` works out sight without noticing anything; saves carry
  `seen` (the monsters already in view). `tools/test-smoke.mjs` now also saves and
  loads before every step and compares the whole game.
- `descentRates(records, totals)` in `src/chronicle.js` gives the title screen's wins
  by calling (`DESCENTS_LAST`, `DESCENTS_WARN`).
- A Lore of Ruin entry with `later: [words]` is still to come. A pack makes it live
  with `api.addLore({ id })`, which now lays an entry over one with the same id.
- New sounds `bump`, `proj`, `mirror`, `rally`, `lore`, `unique`, `phase`, `toll`,
  `relic`, `dawn`; a recipe's `vary` field; `SILENT_FX` and `EVERYWHERE_FX` in
  `src/data/sounds.js`. `tools/test-sounds.mjs` fails on any effect with no sound.
  A `bump` effect now carries the attacker's `x`, `y` so its sound is placed.

## Wave 3: relight the city, draw it in ASCII (December 2026)

- **City lamps.** Every depth from 2 to 14 has a dead city lamp `Ψ`. Kindle it with a
  flask or 40 lantern oil and hold the square for six turns (the first one wakes the
  street). A lit lamp is a radius-6 light that keeps wanderers away for good.
- **The lamp line.** Hold a lit lamp's post for 3 turns and it carries you home, free,
  if nothing is hunting you. Emberwell's lamp posts ride you back down to any lit lamp
  for 10 gold a depth. Emberwell grows brighter for every three lamps you light.
- **A starved Warden.** The Hollow Warden loses 6 health a lamp (300, never under 222);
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
- **Fixes from playtesting the merge.** A lit lamp is never placed where its ring would
  reach an umbral arch, bridge or stair (it used to seal night-door rooms for the rest
  of the run), and umbral rooms keep clear of landmark braziers. Braziers against a
  wall topple the open way, the Tallow Exchange braziers stand clear of the corners,
  and a brazier with nowhere to fall says so straight away. The well bucket pages
  through your whole pack. Barrels that go up out of sight get a line in the log. The
  run summary lists lamps relit and landmarks found; the Shaft marks dark lamps only
  on depths you have reached, and lit ones larger.

### For modders

- Lamp events (`lampLit`, `lampLine`), a `bump` filter, `NOISE_SOUNDS` in `src/data/sounds.js`, and landmark defs drawn in ASCII (MODDING.md, "Landmarks"); `tools/landmark-kit.mjs` checks them.

## Polish: quicker, clearer, easier to tune (December 2026)

- **Auto-explore pace.** Exploring, travelling and resting no longer plod at a
  fixed pace. *Sound and motion* has three settings: Calm (the old pace), Brisk
  (the new default: quick over ground you know, slower when something new comes
  into view) and Instant (no waiting at all while nothing is in sight).
- **What's new.** If you played before the big update, the title screen greets
  you once with a one-page summary of how the city has changed, and keeps a
  *What's new* button for later.
- **Aiming.** While you aim a throw, a wand or a shot, keys that would do
  something else (wait, explore, pick up) now just put the aim away. You no
  longer lose a turn by pressing `.` to back out.
- **The Wick Ledger.** With *Give up* armed, Enter confirms it, even if you
  clicked somewhere else on the board in between. It used to collect your
  rewards instead.
- **Townsfolk** no longer get splashed when you throw a potion at something
  standing next to them.
- **Faster.** Path searches, auto-explore and the map monsters chase you by do
  less repeated work. A turn on a deep level takes about a quarter less time.
  `Ctrl+Shift+P` shows a small performance meter.

### For modders

- `src/data/tuning.js` lists the main balance numbers in one place (re-exported
  from where they live, with a line each). `node tools/sim.mjs --tune
  DIAL.2.burn=1.2` tries a change without editing a file; `--json` and
  `--compare a.json b.json` save and compare results, `--jobs N` plays runs N at a
  time; the report now has a 95%
  interval on the win rate, deepest-depth quartiles, deaths by cause and by
  district, and oil-starved deaths.
- `tools/bench.mjs` times the engine per turn; `tools/test-smoke.mjs` plays 30
  seeded runs with every pack and checks save/load replays turn by turn.
- `WHATS_NEW` in `src/ui-whatsnew.js` is a plain list: push a line for your mod.
- MODDING.md starts with a table of contents and a *Lessons* list in teaching order.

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
  the knock rings; telegraphed blows stop at glass (a cold breath over water emits a
  `freeze` event for mods; nothing freezes yet); falls are counted in the Chronicle; `api.addLore` works in any pack or mod.
- **Balance.** The new systems together made the sim bot win one run in five, so: moths circle for
  4 turns and take a quarter more, shy things lose patience after 10 turns, blind hounds notice
  you from 5 tiles, grudges last 5 turns; tells are rarer but heavier (the ogre's smash 4d8) and
  stagger needs 30% of a monster's health (40% for a boss); the Nave keeps fewer of its monsters
  asleep or out; the Hollow Warden has 200 health and a rarer, heavier chain sweep. A cornered
  monster that cannot run now fights, and a timid one no longer stops your exploring.
- **Saves.** SAVE_VERSION is 5. A descent saved before wave 2 cannot be continued; the
  title screen says so and starts you fresh.

### For modders

- Monster fields `photic` ('moth', 'shy', 'eater', 'blind', 'kindled'), `habits`
  (`eats`, `fears`, `hoards`), `swim: true` and `umbral: true`; `tells` from
  `MONSTER_TELLS` and the `TELLS` table in `src/data/tells.js`.
- Umbral tiles 21-24, umbral rooms as data in `src/data/umbral.js`, and a
  `'walkable'` filter that names its tiles (`fn.tiles = [...]`) so other tiles
  stay fast.
- Generators for Bellwater (`src/gen/bellwater.js`) and the Glass Nave
  (`src/gen/nave.js`), with their numbers in plain objects (`BELLWATER`, `NAVE`,
  `WATER`); `api.addLore` works in any pack or mod.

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
- Saves from before this version can't be continued (save version 4). Your lifetime totals
  and past descents carry over into the Chronicle the first time you load, so nothing you
  had unlocked locks again.
- Auto-explore and resting name the monster that stops them and where it is ("Not with the
  tunnel goblin in sight (18 tiles south)"), ignore monsters fleeing from you well off, and the
  camera leans towards a danger that would be off the edge of the view.

### For modders

- Content packs in `src/packs/`, set up through the same api as mods, before them.
- Filters (`api.filter`) and new events (`noise`, `hit`, `miss`, `moved`,
  `leaveLevel`, `lanternSet`, `lanternTaken`, `discover`, `chron`).
- Level generators (`api.addGenerator`), extra level layers (`LAYERS.push`), the
  Chronicle with reducers, flame memory rules and the sound tables. See MODDING.md.

## Before the waves: the first editions (December 2026)

- **The first descent.** Fifteen depths, a lantern that burns oil, unidentified
  potions and scrolls, wands, traps you only see in the light, shrines with altars,
  treasure vaults, level themes and a final boss. Starting kits unlocked by lifetime
  milestones.
- **Legends.** Named uniques with tricks of their own and a relic each, eight relics in
  all, and a Hollow Warden that fights in phases.
- **Characters and Emberwell.** Ancestries, callings and point-buy attributes; a town at
  the top with shops, selling, services and a stash; stairs up as well as down, with
  levels kept as you left them; the scroll of recall.
- **The content pack.** Eight new monsters, slings, bows and crossbows with ammunition,
  arms with affixes, more consumables and dungeon features, and the Wick Ledger, a bounty
  board in Emberwell.
- **Polish.** Auto-explore and resting name what stops them, a camera that leans towards
  danger off the edge of the view, and many small fixes.

### For modders

- Every monster, item, perk, ancestry, calling, room, theme, shrine gift and shop is
  plain data in `src/data/`, and `mods/` loads mods through `setup(api)` with
  `addMonster`, `editMonster`, `addItem`, `addRoom`, `addShop`, `on` and the rest.
