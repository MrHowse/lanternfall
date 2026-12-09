# Lanternfall roadmap

This file lists what is planned for Lanternfall. It is a list to work from, not a promise. When something ships, tick its box and add a line to **Done**. Move items between groups freely, and send an idea to **Parked** when it stops looking worth doing.

## The aim

**Progress for players across many runs, while a single run still wins about 9%.** Every night, won or lost, should move something forward. None of that progress may make one run much easier. The rules below exist to hold both halves of that aim.

## Standing rules for every item

- **Win rate about 9%, band 8-12%.** Measure with `node tools/sim.mjs 1000 --calling all --jobs 4`. Plain `node tools/sim.mjs` plays only the Wanderer (`tools/sim.mjs:15-16`), and the last baseline was taken with `--calling all`. Pass when the point estimate is inside 8-12%. Fail when it is outside, or when the whole 95% interval is outside the band. At 9% over 1000 runs the interval is about 1.8 points either side; over 400 runs it is about 2.8.
- **Long-game budget: at most +2 points for a veteran.** All long-game items together (groups 8-10) may lift a veteran's rate by at most 2 points over a new player's. Measure with the veteran fixture (group 1), 1000 runs, `--calling all`. An item that goes over budget ships with a counterweight. The existing counterweight is the Warden's memory (`src/data/warden-memory.js`): each calling that wins teaches the Warden one thing, three callings at most (`WARDEN_MEMORY_MAX`, line 20).
- **Every change ships with** tests, docs (README or MODDING.md) and a CHANGELOG line.
- **Every new system ships its teaching:** What's new bullets (`src/ui-whatsnew.js`), a once-only hint (`src/data/hints.js`), a Help entry (`src/ui-help.js`), and a bot rule or an explicit "bot ignores it" note. Skipping this is how the game ended up with the What's new fire line, the `hasDawnRoad` regex and 14 lore entries nobody can find.
- **New per-level state** (surfaces, Inkdark, frozen water, Remnants) bumps `SAVE_VERSION` (`src/game.js:30`, now 6), is carried by `packLevel`/`unpackLevel` (`src/mapgen.js:470-476`), and gets a case in the save/load round-trip in `tools/test-smoke.mjs`.
- **New Chronicle keys** come with a migration step once Chronicle versioning (group 3) exists. Groups 8-10 wait for it.
- **Performance budget:** `node tools/bench.mjs` stays under 2 ms per player turn at depth 13, and play stays at 60 fps (the w5-polish target, `w5-polish.md`). Slower turns also slow the 1000-run sim.

How to read the items:

- **Size:** S is an afternoon, M a few sessions, L a wave of its own. All sizes are guesses.
- **Win rate:** the expected effect on the bot's rate. Unless it says *measured*, the figure is a guess.
- **Source:** a `file:line` on main at f87abca, a plan file (`w3-surfaces.md` and the like, from the wave planning notes, which are not in this repository), or *idea* (new, no plan yet).
- **(unverified)** marks a claim nobody has checked yet.

**The balance lever.** When a change moves the rate out of the band, retune the Warden's health first. It is `WARDEN_BASE_HP` 300, minus `WARDEN_PER_LAMP` 6 per lamp lit, never below `WARDEN_MIN_HP` 222 (`src/data/lamps.js:25-27`, formula in `wardenHpFor`, `src/lamps.js:56`). These are plain constants, so `--tune` cannot reach them (`src/data/tuning.js:10-13`) until group 1 exposes them. Only touch other systems if the Warden is not enough. The last measured figure is commit 40ac95c's "17.3% -> 10.8%" over 400 runs with `--calling all`. The ~9% pooled figure comes from the project notes. Neither has been re-measured on f87abca at 1000 runs.

**Sim time.** `node tools/sim.mjs 12 --calling all --json` took 43.6 s in one process on a 4-CPU container, about 3.6 s a run (*measured*; 1 win, 0 stuck). By extrapolation, 1000 runs take about 60 min in one process and 15-20 min with `--jobs 4`. So the full check is a manual or scheduled run, not a per-push one.

---

## Now

- [ ] **Kindling a lamp never becomes the "short defence" the lamp plan promised.** Kindling wakes everything within 12 tiles, but roused monsters rarely arrive within the 6 turns, so it is just a noisy wait. Decide what it should be first: a shorter wake radius with nearer guards, a longer kindle, or a wave that starts at the lamp. Then measure it, since lamps lower the Warden's health. *Size S-M. Win rate: probably down a little; measure. Source: `src/lamps.js` (`kindleStep`); wave 3 review. Design is your call.*
- [ ] **Bot `--landmarks` flag.** Today `g.ignoreLandmarks = true` means the bot never shoves, tips, pulls or sits. Add `--landmarks` so the bot can use them, and print an A/B line against the default bot (format from group 1). *Size S. Needs: none. Win rate: the default is unchanged; the flagged rate may read 1-3 points higher (guess), and a big gap is a tuning signal. Source: `tools/sim.mjs:774`.*
- [ ] **Sim: a run that stops mid-step counts as neither a win nor a death.** `playRun` stops the first time `bot.step()` returns false. Actions return false while `pendingPerks` is set, so a level-up in the middle of a step ends the run uncounted (about 1 run in 200 per the w2-umbral report). Stop only on `g.s.over`, and let the stuck detector catch the rest. *Size S. Win rate: measurement only, a fraction of a point. Source: `tools/sim.mjs:784`, `src/game.js:739,1593,1601`. (unverified: path read, not reproduced)*
- [ ] **"It's asleep" hint can show while something hunts you.** The sleeper hint matches any seen sleeping monster. A monster put to sleep by a status effect keeps `m.hunting`, and hints are first-match and show only once. Require no visible hunters and `!m.hunting`. *Size S. Win rate: none. Source: `src/data/hints.js:55,76,80-81`, `src/game.js:1040`. (unverified: read, not reproduced)*
- [ ] **A corrupt Chronicle is wiped without a word.** If the stored JSON fails to parse, `chronicle()` passes null to `normaliseChronicle`, which returns a fresh, empty Chronicle (`src/chronicle.js:36-37`). The next save overwrites the damaged copy, taking every unlock with it. Copy the unreadable text to a backup key and show a note, as the run save does with `loadFailed`. Group 3 builds on this. *Size S. Win rate: none. Source: `src/ui-chronicle.js:147-155`, `src/ui.js:85-86`.*
- [ ] **Loading a save is not quite a no-op.** `new Game(reg, save)` ends with `afterMove()` (`src/game.js:172`), which notices monsters again: `lastSeen` and `seenAt` change, so a run saved and loaded every step drifts from one never saved, and a unique placed after arrival may greet you a second time. The ordinary "You see..." line is held back by the 8-turn `lastSeen` check. Run that `afterMove` with notices quiet, or save the notice state, and add the every-step save/load comparison to `tools/test-smoke.mjs`. *Size S. Win rate: none. Source: `src/game.js:160-172,644-660`; wave 3 merge review (fuzz seed tp38). (unverified: the unique greeting repeat was reported, not reproduced here)*
- [ ] **What's new promises fire that isn't there.** The fire line says "Spill it, light it" and "So does most of the Chandlers' Ward". The line shows because barrels exist, but there is no spill key and no tallow hazard. Reword it to what barrels and braziers do today. *Size S. Win rate: none. Source: `src/ui-whatsnew.js:39`.*

---

## 1. The measuring stick

**Why together:** every later group changes the win rate, and the long-game groups carry things across nights. This group makes the band and the long-game budget something a script checks. It is almost all in `tools/`; the one UI item shows the human side of the same numbers. Do it first.

Order and size: M in all (one M item, the rest S).

- [ ] **Run the tests on every push (GitHub Actions).** Pages deploys straight from main, and there is no `.github/` folder. One workflow running `node tools/test-all.mjs` is enough, since `package.json` has no dependencies. *Size S. Needs: none. Win rate: none directly. Source: repo root; test-all passed 20/20 in 57 s on f87abca. (unverified: Actions minutes on the account, and whether its runners are as fast as this container)*
- [ ] **Balance guard.** Add `tools/balance-guard.mjs`. It runs `node tools/sim.mjs 1000 --calling all --jobs 4 --json` and fails on the band rule above or on any stuck run. It also runs `tools/bench.mjs` and fails over 2 ms per turn at depth 13. Add `oilOut` to the `--json` run records (the text report already prints "Oil ran out at least once", `tools/sim.mjs:891-892`, but `runsOut` at line 1018 leaves it out) and report it. The project notes say that share rose from about 11% to 21.5-24.5% in wave 1 with the win rate unaffected (unverified: not in the repository). Run the guard before merges, and on a schedule if CI allows. *Size S. Needs: the sim mid-step fix (Now). Win rate: holds the band. Source: `tools/sim.mjs:4-13,1018`, `tools/bench.mjs`.*
- [ ] **Put the Warden's health on `--tune`.** Expose `WARDEN_BASE_HP`, `WARDEN_PER_LAMP` and `WARDEN_MIN_HP` through a filter, as `wanderEvery` already is (`FILTER_TUNES`), and list them in `tuning.js`, whose header already says lamps "add their numbers here when they arrive". Then the balance lever can be tried without editing source. *Size S. Needs: none. Win rate: none by itself. Source: `src/data/lamps.js:25-27`, `src/lamps.js:56`, `src/data/tuning.js:10-16`.*
- [ ] **Campaign band check, with a veteran fixture.** `--campaign N` carries the Chronicle from run to run but checks nothing, and it forces one process (`tools/sim.mjs:980`). One campaign is too noisy: at 9%, a 10-run window holds 0-3 wins. Instead:
  - Add a seeded "veteran" Chronicle (lore found, lamps lit, landmarks seen, the Warden remembering three callings), and compare it with an empty Chronicle over 1000 runs each, `--calling all`. This is the long-game budget check.
  - Or run 20-40 campaign seeds of about 50 nights each. Sub-item: allow `--jobs` with `--campaign`, one campaign per job.
  - Name the flag `--band` (or similar). `--strict` is taken: it makes the bot use only engine pathing (`tools/sim.mjs:20-22`).
  - Note: `--calling all` ignores unlocks. `botBuild` picks from every calling (`tools/sim.mjs:53`) and only the UI checks unlocks (`src/ui.js:116`), so campaign numbers from an empty Chronicle do not match a real new player. Add an option to respect unlocks.

  *Size M. Needs: balance guard. Win rate: the gate for every long-game item. Source: `tools/sim.mjs:974-1015`, `src/data/callings.js:5-35`.*
- [ ] **Records table: your descents and street names.** Both edit the title-screen records table (`src/ui.js:741`).
  - Add a "Your descents" line: wins out of runs, by calling, last 20 against all time. Records already store their calling (`src/game.js:1928`). Show a warning, not a gate, when your last 20 sit above 12%: 20 runs is too few to prove anything, but the bot ignores most long-game systems, so its numbers understate what humans gain.
  - Show the street name in the depth cell. Today it shows only on hover (`title`, `r.deepestName`), as the Chronicle shows it.

  *Size S. Needs: none. Win rate: measurement only. Source: `src/ui.js:740-741`, `src/game.js:1928`, `src/ui-chronicle.js:296`.*
- [ ] **Bot blind spots: baseline and A/B format.** The default bot stays the baseline. Settle one A/B report line (flagged against default, with intervals) that each behaviour flag reuses. The flags ship with the systems they measure: `--landmarks` (Now), `--swim` (group 5), `--ride` (Lamp vigils, group 10). The bot also never walks umbral ground (`tools/sim.mjs:92`); no flag is planned for that yet. *Size S. Needs: balance guard. Win rate: none. Source: `tools/sim.mjs:92,114-115,152,774`.*
- [ ] **Run the tests in parallel.** test-all runs 20 files one after another (about 57 s). Use a pool sized to the CPU count. *Size S. Needs: none. Win rate: none. Source: `tools/test-all.mjs:12-14`. (unverified: files may share temp state)*

---

## 2. Keep the game's promises

**Why together:** all of these are cases where the game tells the player something untrue or unreachable. They are small and text-heavy, and one pass clears the decks before new systems land. The last item unblocks every content wave.

Order and size: M in all, all S items.

- [ ] **Lore of Ruin: 14 of 35 entries can never be found.** These entries belong to systems that don't exist yet: echo, ignition, conduction, slammed, collided, dropped, hooked, spill, smoke, ink-burnt, flash, lance, tide, parley. Each shows as a "???" chip that never turns over. Either hide them until their system's pack registers them with `api.addLore`, as landmarks already do (`LANDMARK_LORE`, `src/data/landmarks.js:328-337`; the lamp entries are also in the base list, `src/data/lore.js:62-64`), or label them honestly as "still to come". Each later item then moves its entry back in and loosens the banned-words test at `tools/test-hints.mjs:187`. 21 entries have live `discover()` calls. *Size S. Win rate: none. Source: `src/data/lore.js:14,28,46-76`, `src/ui-lore.js:122-130`, `src/packs/lamps.js:31`. Hide or show is your call.*
- [ ] **Gloamcloak text.** The relic says it hides you while the lantern is shuttered or out. It also hides you at Wick beyond 4 tiles, and when the lantern is set down. *Size S. Win rate: none. Source: `src/data/items.js:302-304`, `src/lantern.js:31,193-195`.*
- [ ] **A unique's tooltip doesn't say it carries your lantern.** `m.grudge` holds the heirloom, but `describeMonster` and the Warden's wrapper never read it. Only the one-time log line ("... wears X's lantern. It burns brighter for it.") and a glow and mark on the map say so; the tooltip never does. Build a small tooltip-sections helper here, because Carried lanterns (group 8) and Monster pages (group 9) restructure the same tooltip. *Size S. Win rate: none. Source: `src/game.js:1898-1921`, `src/lamps.js:668`, `src/flame.js:210-214,238,286`, `src/ui-chronicle.js:470-475`, `src/render-photic.js:3`.*
- [ ] **"Older saves are set aside" isn't true.** The CHANGELOG says so, but `boot()` deletes the old save. Move it to a `lanternfall.save.old` key instead, or change the wording. *Size S. Win rate: none. Source: `src/ui.js:93-99`, CHANGELOG Wave 3.*
- [ ] **MODDING lessons list.** It stops at Sounds and says later lessons "join this list as they arrive". Add Hints and Landmarks, and drop the promise about unbuilt features. Add each new lesson as its feature lands. *Size S. Win rate: none. Source: `MODDING.md:54-70,1394,1662`.*
- [ ] **Loosen the unique and relic caps in the tests.** `tools/test.mjs` allows 4-6 uniques and 5-10 relics. The registry already has 6 uniques and 9 relics, so one more unique breaks the suite. Replace the caps with per-entry checks (band, drop, arrival line) and a loose sanity bound. *Size S. Win rate: none by itself. Source: `tools/test.mjs:908-909,922,929`.*

---

## 3. Saves and the Chronicle

**Why together:** the long-game groups raise what a player stands to lose, and everything lasting lives in one browser's localStorage. Export has to gather every store anyway, so the stray stores and the Chronicle's version go in the same pass. This must ship before group 8. It builds on the corrupt-Chronicle fix in Now.

Order and size: M in all.

- [ ] **Chronicle schema versioning.** `normaliseChronicle` always writes `out.v = 1` and has no migration step (`src/chronicle.js:35-45`); the only upgrade path is the one-off wave 1 carry-over (`chronicleFromMeta`, `src/chronicle.js:47-51`). Add a real version number, a `migrate(v)` chain, and a test that a v1 veteran Chronicle loads unchanged. Old *run* saves do not matter; lifetime unlocks do. *Size S-M. Needs: none. Win rate: none. Source: `src/chronicle.js:35-51`.*
- [ ] **Export and import.** One JSON file with the run save, settings and Chronicle, from the title screen. *Size S. Needs: Chronicle versioning (an import may be older). Win rate: none. Source: `src/ui.js:30-38,66`, `src/chronicle.js:19`.*
- [ ] **Gather the stray stores.** `meta.legends` (uniques met and slain, relics) still sits outside the Chronicle (`src/ui.js:1391,1399`), and `audio.js` writes meta to localStorage directly (`src/audio.js:642`). Move both behind the same store the export uses. *Size S. Needs: Chronicle versioning. Win rate: none.*

---

## 4. Living floors

**Why together:** wave 3 already calls `addSurface` and `surfaceAt` where they exist (barrels, braziers, the Bellows Gallery, fire fear). Building the surface layer switches all of those on at once. The player tools and weapon arts then act on those surfaces. This is the plan's w3-surfaces chunk, split into steps that can ship one at a time.

Order and size: L in all.

- [ ] **Surfaces core: oil, fire and smoke.** This is the `lv.surf` and `lv.surfT` layer with `addSurface`, `surfaceAt` and `tickSurfaces`, plus:
  - a reaction table as data
  - a fire cap of 40 cells
  - smoke that blocks sight, with one hook in `afterMove`'s opaque test (`src/game.js:631`) and one in `clearLine`, the line check behind `lightMap` (`src/lantern.js:350-357`). There is no "transparent" filter today, and `src/game.js:1109,1464,1585` also call `transparent()` and may need the smoke check.

  Add fire to the bot's avoid set. Move the ignition and smoke lore entries back in. New per-level state: see the save rule. *Size M. Needs: none. Win rate: probably down 0-1 point; barrel blasts leave burning ground. Retune with Warden HP if it leaves the band. Source: w3-surfaces.md; `src/landmarks.js:427-428,491-495,788`, `src/photic.js:114-118`, `src/mapgen.js:468-469`, `src/game.js:631`, `src/lantern.js:327-357`. (unverified: performance; the bench budget is the check)*
- [ ] **Spill, tinderstick and conduction.** The player-side pieces:
  - Spill on key `p` (free): 60 oil makes 2 oil tiles.
  - A tinderstick item.
  - Lightning conducting through connected water.

  One change from the plan: today the thrown oil flask deals a 3x3 burst of fire damage (2d4) and 3 turns of burning; no tile burns. The bot relies on throwing flasks at big foes and the Warden. Any new slick from a thrown flask must keep at least this damage, or it becomes a hidden nerf. *Size M. Needs: surfaces core. Win rate: about neutral if the flask keeps its damage; down 1-2 points or more if it doesn't (unmeasured). Conduction is a slight help to storm-scroll users. Source: w3-surfaces.md; `src/data/items.js:139-141,179-184,323-326`, `tools/sim.mjs:335-338`, `src/ui.js:13-16`.*
- [ ] **Weapon arts: Shove and Hook.** A new `src/arts.js` on the `hit` event, driven by an `art` field on three existing weapons:
  - The mace (35%) and great hammer (60%) knock foes into walls, each other, chasms or fire.
  - The lamphook pulls a foe one step closer.

  Shoving into a chasm can reuse `fallTo`; a shoved monster takes the normal one-depth fall, since Saint Ivo's Steps acts only on the player jumping (`src/landmarks.js:892`). Most of this works without surfaces; only "into fire or oil" needs them. *Size M. Needs: none (surfaces for the fire part). Win rate: up to +1 point (guess); trim proc chances if needed. Source: w3-surfaces.md; `src/data/items.js:33,36,39`, `src/umbral.js:125,164,181-185`, `src/landmarks.js:892`.*
- [ ] **Frost breath freezes water.** The gloom drake's breath emits `freeze` on the water cells it crosses, and nothing listens. Turn those cells to walkable ice for `FREEZE_TURNS` (10). Swimmers take cold damage and are pushed out, and non-swimmers can briefly cross. *Size M. Needs: none. Win rate: within 0.5 either way (guess); a slight risk for the bot on canal levels. Source: `src/tells.js:205-207`, `src/data/tells.js:39,54`, `MODDING.md:753`.*
- [ ] **Give one or two monsters `fears: ["fire"]`.** The habit exists, but no monster uses it. With surfaces in place, barrels, braziers and flasks become a way to keep those monsters back. *Size S. Needs: surfaces core. Win rate: slightly up for humans, near zero for the bot; offset with a small stat bump if needed. Source: `src/data/photic.js:7`.*

---

## 5. Finish the city's maps

**Why together:** two districts and part of a third still use the fallback layout. All are registered the same way (`api.addGenerator`, as cellarways, bellwater and nave are). These are the riskiest items for the band, so do them one district at a time and measure after each.

Order and size: L in all.

- [ ] **Chandlers' Ward map.** Crooked three-wide streets, packed building shells and a dry fountain plaza for depths 3-5. Apart from the Warden's Hall, Chandlers is the only district with `gen: null`. The Tallow Exchange landmark must still fit. It does not need surfaces, so it can ship before group 4, which gives an early measure of what layout alone does to the rate. *Size M. Needs: none. Win rate: direction unknown; narrow streets change fights on depths where deaths are common. Measure. Source: w5-foundry.md; `src/data/districts.js:43-45,88-90`, `src/data/landmarks.js:108-126`, `src/packs/districts.js:8`.*
- [ ] **Chandlers' grease patches.** Add 3-6 grease patches that dying goblins can light. *Size S. Needs: Chandlers' Ward map, surfaces core. Win rate: may cost about 1 point (guess). Measure. Source: w3-surfaces.md.*
- [ ] **Wickworks and Rootward maps.**
  - Wickworks: a long foundry hall with kilns, catwalks over chasm and timed bellows blasts.
  - Rootward: root walls you burn through, hanging roots that block sight, and regrowth while you are away.

  Tiles 36-39 are free, and the gen ids are already named. Reuse wave 3's Great Kiln, Bellows Gallery and Root Throne names and ideas rather than duplicating them. Add bot avoid rules. *Size L. Needs: surfaces core. Win rate: likely down 0.5-2 points, partly offset by kiln oil refills. Retune after. Source: w5-foundry.md; `src/tiles.js:39-48`, `src/data/districts.js:61-63,79-81`, `src/data/landmarks.js:57-58,185-212,253-266`, `src/landmarks.js:779-793`.*
- [ ] **Bot `--swim` flag.** The bot keeps out of the canals while it carries spare oil. Add `--swim` with the group 1 A/B line, to see what the canals cost the default bot. Pairs with Frost breath (group 4), which also changes canal play. *Size S. Needs: bot A/B format. Win rate: default unchanged. Source: `tools/sim.mjs:114-115`.*

---

## 6. Light against dark

**Why together:** the lantern as a weapon and the dark as a threat. Flash and Lance push the win rate up, and the Inkdark pushes it down. Shipped close together, they can be tuned against each other instead of against the Warden. Lightview explains all of it on screen, and it is good teaching material.

Order and size: L in all.

- [ ] **Lightview overlay (key `w`).** A pure function over game state that shades each tile's light level, draws your notice ring (4/8/13/22, from the live `DIAL` table) and explains each rule in plain words. *Size S-M. Needs: none. Win rate: none. Source: w4-lanternarts.md; `src/lantern.js:17-22`, `src/ui.js:13-16`.*
- [ ] **Flash and Lance.**
  - Flash: key `e`, 60 oil, a 20-turn cooldown. It dazzles everything in your light and burns shy and shadow monsters.
  - Lance: key `a`, 30 oil. A beam that lights tiles for 50 turns and marks monsters.

  The sounds are already mapped, and one monster already has `noDazzle`. Still needed: the dazzled and marked statuses, and bot logic to flash shy or shadow packs when oil is over 400. *Size M. Needs: none. Win rate: +0.5 to +1.5 (guess). Tune with named constants for oil cost and cooldown. Source: w4-lanternarts.md; `src/data/sounds.js:105-107,142`, `src/data/photic.js:110`, `src/ui.js:516-517`.*
- [ ] **Inkdark: the dark that creeps back.** Night wells on depths 4-14 leak spreading darkness after about 250-350 turns on a level:
  - inklings bite
  - standing in ink doubles oil burn
  - light pushes it back

  Tile 35 is free, `lampSheltered` exists and the `ink` sound exists. To stay level, the plan raises `WANDER_EVERY` (260) to 400 on ink levels. Add a `--no-ink` sim flag (it doesn't exist yet), and require on and off to be within 1 point, not the plan's 2. "Fire burns ink away" needs surfaces. New per-level state: see the save rule. *Size L. Needs: surfaces core for the fire part. Win rate: designed to be neutral; the real risk is down 1-3 points. Source: w3-inkdark.md; `src/tiles.js:39-48`, `src/lamps.js:47-50`, `src/game.js:38-39`, `src/lantern.js:134,417-422`. (unverified: spread speed; the bench budget is the check)*
- [ ] **Lenses.** A new equipment slot, stocked at the Glimmerglass Apothecary. The weapon, armour and charm slots are hard-coded in `src/game.js:224,526,1327`, `src/flame.js:28` (`HEIR_SLOTS`), `src/lantern.js:288`, `src/town.js:29` and `src/ui.js:637,1052`; each needs the new slot or a reason to skip it. *Size M. Needs: none (pairs well with Lightview, which can show a lens's effect). Win rate: under +0.5 if the bot equips the verdant lens (guess). Source: w4-lanternarts.md; the lines above, `src/data/shops.js:70`.*

---

## 7. Endings

**Why together:** both later endings need the Dawnstone to offer a choice instead of ending the run on pickup. That small first step unblocks the Dawn Road here and the Keeper ending in group 9.

Order and size: L in all.

- [ ] **Dawnstone choice list.** Today, picking up the Dawnstone sets `s.won = true` and `s.over = true` at once. Replace that with a `pendingChoice` list whose single option is END HERE. `pendingChoice` already serves shrines, lamps and landmarks (`src/game.js:219,1696-1740`). The hook is in `game.js`, not `legends.js` as the plan says. The bot's existing `pickBoon` fallback picks option 0, then `declineChoice` (`tools/sim.mjs:206-216`); make sure `choose()` and `declineChoice()` handle the new kind so declining cannot leave the stone un-lifted, and add a sim test. *Size S. Needs: none. Win rate: none. Source: `src/game.js:1270-1278`, `src/lamps.js:287`, `src/ui.js:1016-1021`.*
- [ ] **The Dawn Road home.** An optional finale: carry the Dawnstone up all 15 depths, with these rules:
  - the light is locked at radius 9
  - every depth wakes and hunts
  - Hollows follow you
  - relit lamps are refuges

  Reaching town is a "dawn" win with double score. `carriesDawnstone` already blocks umbral falls and Saint Ivo's Steps. Still needed:
  - the lamp line must refuse while you carry the stone (it doesn't yet)
  - a `--dawn` sim flag
  - a Warden memory not keyed to a calling
  - narrowing the What's new `hasDawnRoad` regex

  Lamp vigils (group 10) also change the lamp line in `src/lamps.js`; plan whichever ships second with the other in view. *Size L. Needs: Dawnstone choice list. Win rate: headline unchanged (the bot picks END HERE). Report dawn completions separately, aiming for a quarter to a third of wins (about 2-3% of all runs). Source: w5-dawnroad.md; `src/umbral.js:187-190,215-220`, `src/landmarks.js:894`, `src/lamps.js:291-304`, `src/ui-whatsnew.js:22-30,40`, `src/data/warden-memory.js:29-37`. (unverified: climb difficulty)*

---

## 8. Long game I: every night leaves a mark

**Why together:** cheap records in the Chronicle. They are mostly display and story, with no new power, so a losing night still fills something in. They come first because later long-game items read these records. Most follow the existing reducer pattern (`src/lore.js:46-51`, `src/chronicle.js:83`). Needs group 3 (Chronicle versioning).

Order and size: M in all, mostly S items.

- [ ] **The Relit City register.** Add `chron.flags.lamps = { depth: { relit, firstNight, byName } }`, so the Shaft shows which of the 13 lamps have ever been relit, how often and by whom. The `lampLit` event already carries the depth. All in-run effects (town glow, Warden HP, the line) stay per run. *Size S. Needs: none. Win rate: about 0. Source: `src/lamps.js:8-9,54-56,275,677`, `src/data/lamps.js:7`.*
- [ ] **Sister Ama's candle wall.** Burnt-out gutterlight names already go to `flags.ama` (up to 60) but are only listed. Show them as a candle wall in the Chapel of the Last Candle. At name milestones, open a rite: pick which recent death's memory you carry (instead of the newest three), or hear an epitaph. *Size S. Needs: none. Win rate: choosing the memory is maybe +0.5; charge gold or oil for it. Source: `src/chronicle.js:122-127`, `src/data/memories.js:127-134`.*
- [ ] **Carried lanterns.** A unique that has taken lanterns keeps a lifetime tally and earns a title in the Chronicle, shown in its tooltip through the group 2 helper. Bringing a held lantern home becomes a standing grudge contract. The unique gets no stat changes. *Size S. Needs: the tooltip fix (group 2). Win rate: 0. Source: `src/flame.js:338-361`, `src/bounties.js:31`.*
- [ ] **Walk their road.** Start a new run on the seed of a recent death from the Line of the Flame, with a marker where that delver fell. Getting past it counts as avenging them. Memories should probably be off. *Size S. Needs: none. Win rate: 0 for the bot. Source: `src/chronicle.js:86-88`, `src/flame.js:349-355`. (unverified: identical levels when the Chronicle differs)*
- [ ] **The Long Night.** A slow story on the Night card that moves forward on Chronicle milestones (nights, freed lines, the lamp register, landmarks, lore). Deaths still turn pages; the last chapters need wins or a fully relit register. *Size M. Needs: Relit City register. Win rate: 0. Source: `src/chronicle.js:81-120`, `src/lore.js:58-68`. (unverified: Night card space)*

---

## 9. Long game II: knowledge you keep

**Why together:** knowledge that lasts from night to night, turning one night's discoveries into later goals. The Echoes plan and Monster pages both want `chron.codex`, so decide its shape once, here. Suggestion: the Codex keeps Echoes pages, and monster pages go in a separate key. The Keeper ending is the payoff for the whole group. The Remnants share the Echoes' tone and their rumour-and-reward pattern.

Order and size: L in all.

- [ ] **Monster pages.** Each monster kind fills in over nights: seen, fought, killed several times, killed by it. Each stage adds a tooltip section (armour, a tell, what light does to it) through the group 2 helper. This is knowledge, not stats. *Size M. Needs: decide the `chron.codex` shape (see above), the tooltip fix (group 2). Win rate: 0 for the bot; a gain in human skill. Source: `src/chronicle.js:15,28`, idea.*
- [ ] **Echoes of the last night and the Codex.** Shimmering markers (visible at radius 4 or more) replay short scenes that end in a cache, a warning or a Codex page. The Codex is a lifetime book in a Drowned Archive on town plot 7 (free), with small per-district chapter bonuses. Corrections to the plan:
  - There are 6 uniques: 5 in `src/data/monsters.js` plus the Lampless Abbess (`src/data/photic.js:109`). Check the plan's 18 pages against 6.
  - The `echo` lore entry is waiting (group 2); the `echo` sound is already mapped.

  *Size L. Needs: none. Win rate: about +0.5 for the bot (guess). Lifetime bonuses creep up for humans, so keep them small and check with the veteran fixture. Source: w4-echoes.md; `src/chronicle.js:15,29,41`, `src/echo.js:111`, `src/data/shops.js`, `src/mapgen.js:385-388`, `src/data/monsters.js:154,186,204,234,241`, `src/data/photic.js:109`. (unverified: writing effort)*
- [ ] **Lore chapters open district secrets.** Know every entry for a district, and an optional side room or alternate route can appear there, such as a flooded vault in Bellwater. The reward should match the risk. *Size L. Needs: campaign band check, the Lore of Ruin fix (group 2). Win rate: about 0 if reward matches risk; measure with the veteran fixture. Source: `src/lore.js:23-31`, `src/data/lore.js:13-15`, `src/data/districts.js:34-88`. (unverified: entries map cleanly to districts)*
- [ ] **The Remnants.** Three peaceful communities (Tallow-Widows, Punt-folk, the Dimmed Choir), each in a hold room. They talk only at Wick or Shuttered, and trade for oil, not gold. Needed:
  - a bump-to-parley check, with a double-bump confirm before attacking
  - a parley modal
  - the bot treating them as walls

  `m.peaceful` is already skipped in several systems. Keep them inside their room so they never block a corridor. New per-level state: see the save rule. *Size L. Needs: none (the firebomb offer needs surfaces). Win rate: about 0 for the bot; a modest, oil-priced help for humans. Source: w4-remnants.md; `src/tells.js:94,178`, `src/lantern.js:17-22,444`, `src/landmarks.js:679`, `src/photic.js:37`. (unverified: stuck-run risk in corridors)*
- [ ] **The Keeper ending and the Archivist.** With every Codex page, lifting the Dawnstone also offers SET IT BACK. That is a "keeper" win with +50% score and its own text, and it unlocks the Archivist calling. *Size M. Needs: Echoes and the Codex, Dawnstone choice list. Win rate: none for the bot; a new goal for humans, not an easier win. Source: w4-echoes.md; `src/ui.js:1288`, `src/ui-chronicle.js:294`. (unverified: every reader of `s.won` tolerates a string)*

---

## 10. Long game III: the city answers back

**Why together:** lifetime records start to change what a run offers. These items carry the most risk of slow power creep, so they come last, each one is checked against the long-game budget, and the Warden's memory is the counterweight. The rule for all of them: more choices, not stronger characters.

Order and size: L in all.

- [ ] **The Warden remembers more: the counterweight.** The Warden's memory already makes the hall harder after each win by a calling (`chron.wardenMemory`, three at most, `src/data/warden-memory.js:1-4,20,29-37`). Extend it so long-game power teaches the Warden too: for example, a fully relit register or a lamp held on vigil gives it one more thing to remember. Include full Warden memory in the veteran fixture. *Size S-M. Needs: campaign band check. Win rate: holds the band for veterans. Source: `src/data/warden-memory.js`, `src/lamps.js:468,562`.*
- [ ] **The Wick Ledger remembers you.** Lifetime standing counts every contract finished, even ones not paid because you died. Standing unlocks new contract kinds (tend a gutterlight, reach a landmark, avenge a carried lantern) and titles. Payouts stay per run, at today's rates. *Size M. Needs: none. Win rate: 0 to +0.5. Source: `src/bounties.js:1-10`, `src/data/lamps.js:39`.*
- [ ] **Emberwell brightens with the Relit City register.** Each district whose lamps have all been relit at some point lights its street in Emberwell and opens one service run by that district's people. Services sell breadth for run gold, never stats. Plot 7 is the only free plot, and the Drowned Archive wants it, so plan for more plots. *Size L. Needs: Relit City register. Win rate: 0 to +1. Source: `src/town.js:10,92`, `src/lamps.js:404-407`, `src/mapgen.js:385-388`.*
- [ ] **Calling mastery.** Lifetime depth per calling opens alternate starting kits that swap tools rather than add power. *Size M. Needs: campaign band check. Win rate: tune each kit to its calling with `--calling`; aim for 0 pooled. Source: `src/data/callings.js:12-86`, `src/ui.js:116`.*
- [ ] **Lamp vigils.** A relit lamp stays lit for 2-3 nights. It loses a night when left alone; topping it up with oil adds one. A lamp still lit at the start of a run gives a safe ring and a line stop, but it does *not* count towards this run's lamps for the Warden or the town glow. The Warden may dim one each night it is not beaten. Ship the bot's `--ride` flag here (today it never rides the line, `tools/sim.mjs:152`), since vigils make the line worth more. The Dawn Road (group 7) also changes the lamp line; plan whichever ships second with the other in view. *Size M. Needs: Relit City register, campaign band check, bot A/B format. Win rate: +0.5 to +2 (guess), the largest in this group. Keep it short-lived and oil-priced. Source: `src/flame.js:21-24`, `src/chronicle.js:96-103`, `src/lamps.js:46-56`.*
- [ ] **The Warden's long memory: opt-in tiers after a win.** Numbered tiers at character creation, each one something the Warden remembers about you: more than three callings, adaptations that stack, or the lamps you lit last time. Each tier should be about 1-2 points harder; tier 0 stays at about 9%. `WARDEN_MEMORY_MAX` is a plain constant and needs a filter first. *Size M. Needs: campaign band check, the Warden's health on `--tune` (group 1). Win rate: base game unchanged. Source: `src/data/warden-memory.js:20,29-37`, `src/data/tuning.js:1-16`.*

---

## 11. Sound, sight and controls

**Why together:** accessibility and feel, all in the UI layer, with no effect on rules or the bot. Good short-session work between larger waves.

Order and size: L in all, made of small items.

- [ ] **Silent effects and stray sounds.** These effects have no sound: `mirror`, `rally`, `lore`, `proj`, `bump`, plus `unique`, `phase`, `toll`, `relic` and `dawn`, which play only through hard-coded `sfx.tone()` calls in `legendHook`. Add SOUNDS entries and move the legendHook tones in. Add a test that fails on any `fx.push` type that is neither mapped nor on an explicit silent list. `flash`, `lance`, `ink` and `echo` are already mapped for the effects that will use them. *Size S. Win rate: none. Source: `src/audio.js:347-361`, `src/data/sounds.js:105-115,136-157`, `src/ui.js:1375-1385`, `tools/test-sounds.mjs:24-29`. Which effects should stay silent is your call.*
- [ ] **Custom HUD tooltips.** The HUD uses native `title` attributes, which never show on touch or for keyboard users. Reuse the styled `#tip`. *Size M. Source: `src/ui-guide.js:503-526`, `src/ui.js:1338-1341`.*
- [ ] **Text size for the rest of the screen.** The Text size setting (`FONT_SIZES`, saved as `meta.fontSize`) changes only the log, the side panel and the tooltip (`src/ui-guide.js:93-99`). Extend it to the action bar, banner and sheets. *Size S. Source: `src/ui-guide.js:29,93-99,132-137`, `css/style.css:25,67,71`.*
- [ ] **A key for Sound and motion.** The sheet is reachable from Help and from Text and hints, but has no key of its own; `m` only mutes. *Size S. Source: `src/ui.js:13,233`, `src/ui-help.js:200,227`.*
- [ ] **Your damage numbers lose their red.** Fire or cold damage to you shows in the same colour as damage you deal. *Size S. Source: `src/render.js:154`.*
- [ ] **Camera: show a danger that is off screen.** The camera lean is capped at half a view, and sight reaches 22. When an off-screen danger interrupts explore, ease the zoom out briefly or draw an edge arrow. *Size S. Source: `src/render.js:105-121`, `src/game.js:633`. (unverified: not reproduced in a browser)*
- [ ] **Keyboard remapping.** Help already builds from `ctx.keymap`. Direction keys are handled separately and need their own path. *Size M. Source: `src/ui.js:13-16,189-200`, `src/ui-help.js:134`.*
- [ ] **Colour-blind audit.** Find places where colour is the only cue, then add shapes or a palette option. *Size M. Source: `src/render-tells.js:30`, `src/render-photic.js:13`. (unverified: no colour-only case confirmed yet)*
- [ ] **"Describe surroundings" for screen readers.** A key that writes a short summary into the live region: visible monsters with direction and distance, what is underfoot, exits, oil. *Size M. Source: `src/ui.js:663-669`, `index.html:26,34,47-48`.*
- [ ] **Lamplighter speech bubbles.** The guide's lines go only to the log and the card. Draw a bubble over the lamplighter on the map. *Size S. Source: `src/ui-guide.js:374-379`.*

---

## 12. Offline

**Why together:** the offline items share one cache design.

Order and size: M in all.

- [ ] **Self-host the fonts.** Three fonts load from Google Fonts. *Size S. Source: `index.html:8-10`. (unverified: check each licence before copying)*
- [ ] **Cache-busting version stamp.** A returning player could get a mix of old and new modules after a deploy. Show one version string on the title screen. *Size S. Source: `index.html:60`. (unverified: not reported, and Pages cache headers not checked)*
- [ ] **Installable and offline.** A web manifest and a hand-written service worker that swaps its cache whole. *Size M. Needs: version stamp. Source: `index.html:6-13`.*

---

## 13. Modding and teaching

**Why together:** both make the game easier to learn from and to change. The game is meant to be one the owner's students can learn from (`w5-polish.md`), and the MODDING sections are already written as lessons for them (`CONTRACTS.md`).

Order and size: M-L in all.

- [ ] **Graded modding exercises.** A short series, each with a failing test the student makes pass: add a monster, a hint, a landmark, then a tuning experiment that uses `--tune` and `--compare` to stay in the 8-12% band. *Size M. Needs: MODDING lessons list (group 2). Win rate: none; the tuning exercise teaches the band itself. Source: idea; `w5-polish.md`, `MODDING.md`.*
- [ ] **Load a mod from a file on the live site.** Read a `.js` file, keep it in localStorage and import it through a blob URL. Mark modded runs in the Chronicle, and show a plain warning that it runs code. *Size M. Source: `mods/index.js:1-6`, `MODDING.md:72-78`. (unverified: blob import with this mod API)*
- [ ] **Dead `addLore` fallback.** `src/packs/tells.js:47` sets `api.addLore ||=`, which never runs while `buildRegistry` provides it (`src/game.js:1973`). Remove it. *Size S. Source: those lines.*

---

## 14. Phone and touch (on hold)

**Why together:** one gesture model and one layout pass. On hold since 2026-12-08: you chose game features over touch controls for now (from the project notes). Custom HUD tooltips moved to group 11.

Order and size: L in all.

- [ ] **Renderer frame-time check on a slow device.** The engine takes 0.3-0.8 ms a turn (`tools/bench.mjs`); the renderer has not been measured on a phone. *Size S. (unverified: there may be no problem)*
- [ ] **Tap-and-hold to inspect a square.** *Size M. Source: `src/ui.js:147-149,358-378`, `css/style.css:62`.*
- [ ] **Pinch to zoom.** *Size S. Source: `css/style.css:23`, `src/ui.js:151,227-228`.*
- [ ] **On-screen move pad, with wait and run.** *Size M. Source: `src/ui.js:189-195,371`, `index.html:30-42`.*
- [ ] **Phone layout pass.** Pin an HP and oil strip over the map; let the action bar scroll. *Size M. Source: `css/style.css:198-212`. (unverified: not tested on a device)*

---

## Expected win-rate budget

These are guesses, to see where pressure will come from. They are not measurements.

| Group | Pushes the rate | How to keep 8-12% |
|---|---|---|
| 4. Living floors | -1 to +1 | Bot fire avoidance; flask keeps its damage; Warden HP |
| 5. City maps | -0.5 to -3 | One district at a time; bot avoid rules; kiln refills |
| 6. Light against dark | Flash +0.5 to +1.5, Inkdark -1 to -3 | Ship close together; `--no-ink` within 1 point |
| 7. Endings | 0 headline | Bot picks END HERE; dawn wins reported apart |
| 8-10. Long game (veteran) | Item guesses add up to about +4.5 (Ama +0.5, Echoes +0.5, Ledger +0.5, Emberwell +1, vigils +2) | Budget is +2: veteran fixture against an empty Chronicle; the Warden remembers more; breadth, not stats |
| 1-3, 11-14 | 0 | None needed |

The headline sim runs with no Chronicle (`tools/sim.mjs:977`), so it cannot see long-game power; only the veteran fixture can.

---

## Done

- **First editions:** fifteen depths, oil lantern, identify-by-use, shrines, vaults, uniques and relics, a phased Warden, ancestries and callings, Emberwell with shops, the Wick Ledger, missile weapons.
- **Wave 1:** the lantern dial, setting the lantern down, noise and awareness, six districts, the Chronicle, the Line of the Flame and gutterlights, generated sound, content packs and filters for mods.
- **Wave 2:** umbral ground, the knock, monsters that read the light, tells and stagger, the Lore of Ruin, Bellwater canals and the Glass Nave, a rebalance.
- **Polish:** auto-explore pace, What's new, aiming fixes, a faster engine, `src/data/tuning.js` and the sim's `--tune`, `--json`, `--compare` and `--jobs`, bench and smoke tests.
- **New-player experience:** a one-click first delver, the Emberwell lamplighter guide, the first-depths card, once-only hints, six-tab help, Text and hints settings including text size (see README).
- **Wave 3:** city lamps and the lamp line, the starved Warden and its memory, twelve ASCII landmarks with props, `NOISE_SOUNDS`, save version 6, Warden retune to 300 HP (17.3% -> 10.8% over 400 runs, `--calling all`, 40ac95c). Review fixes (ee96d2b): lamps never light umbral ground, braziers can be tipped, the well bucket pages, unseen barrel chains are logged, the death summary counts lamps and landmarks, Shaft marks redone; 10.8% over 400 runs, 0 stuck.
- **Fixed since the wave reports:** bone-priest cages no longer bury items (`src/tells.js:270`); lit lamps glow; `addLore` lives in `buildRegistry`; help has a Tells section.

---

## Parked

- **Ogre smash shove.** There is no tell-resolve event to hang it on, and the surfaces spec allows skipping it. Revisit only if Weapon arts adds such an event.
- **Bellwater tide clock.** The `tide` lore entry promises it, but nobody has designed it. Hide the entry (group 2) until there is a design.
- **Run save migration chain.** Carrying runs across save versions isn't worth it: you said old saves don't matter (project notes). The wording fix in group 2 is enough. Lifetime data is different: the Chronicle gets its own versioning in group 3.
- **Daily record and weekly seeded rules.** A daily book and a rule of the week are standard in the genre and grow out of nothing in this city. Walk their road (group 8) already gives a shared-seed run in the game's own fiction. Revisit if a weekly rule can come from the city itself, such as the Relit City register.
- **Headless browser smoke test.** It would add Playwright to a no-build, no-dependency project, so it is your call. Keep it parked unless manual browser checks start missing UI breaks.
