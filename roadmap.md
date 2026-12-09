# Lanternfall roadmap

This file lists what is planned for Lanternfall. It is a list to work from, not a promise. When something ships, tick its box and add a line to **Done**. Move items between groups freely, and send an idea to **Parked** when it stops looking worth doing.

## The aim

**Progress for players across many runs, while a single run still wins about 9%.** Every night, won or lost, should move something forward. None of that progress may make one run much easier. The rules below exist to hold both halves of that aim.

## Standing rules for every item

- **Win rate about 9%, band 8-12%.** Measure with `node tools/sim.mjs 1000 --calling all --jobs 4`. Plain `node tools/sim.mjs` plays only the Wanderer (`tools/sim.mjs:15-16`), and the last baseline was taken with `--calling all`. Pass when the point estimate is inside 8-12%. Fail when it is outside, or when the whole 95% interval is outside the band. At 9% over 1000 runs the interval is about 1.8 points either side; over 400 runs it is about 2.8.
- **Long-game budget: at most +2 points for a veteran.** All long-game items together (groups 8-10) may lift a veteran's rate by at most 2 points over a new player's. Measure with the veteran fixture (group 1), 1000 runs, `--calling all`. An item that goes over budget ships with a counterweight. The existing counterweight is the Warden's memory (`src/data/warden-memory.js`): each calling that wins teaches the Warden one thing, three callings at most (`WARDEN_MEMORY_MAX`, line 20).
- **Every change ships with** tests, docs (README or MODDING.md) and a CHANGELOG line.
- **Every new system ships its teaching:** What's new bullets (`src/ui-whatsnew.js`), a once-only hint (`src/data/hints.js`), a Help entry (`src/ui-help.js`), and a bot rule or an explicit "bot ignores it" note. Skipping this is how the game ended up with the What's new fire line, the `hasDawnRoad` regex and 14 lore entries nobody can find.
- **New per-level state** (surfaces, Inkdark, frozen water, Remnants) bumps `SAVE_VERSION` (`src/game.js:34`, now 7: bumped once on r4 for surfaces and ice), is carried by `packLevel`/`unpackLevel` (`src/mapgen.js:470-476`), and gets a case in the save/load round-trip in `tools/test-smoke.mjs`.
- **New Chronicle keys** come with a migration step once Chronicle versioning (group 3) exists. Groups 8-10 wait for it.
- **Performance budget:** `node tools/bench.mjs` stays under 2 ms per player turn at depth 13, and play stays at 60 fps (the w5-polish target, `w5-polish.md`). Slower turns also slow the 1000-run sim.

How to read the items:

- **Size:** S is an afternoon, M a few sessions, L a wave of its own. All sizes are guesses.
- **Win rate:** the expected effect on the bot's rate. Unless it says *measured*, the figure is a guess.
- **Source:** a `file:line` on main at f87abca, a plan file (`w3-surfaces.md` and the like, from the wave planning notes, which are not in this repository), or *idea* (new, no plan yet).
- **(unverified)** marks a claim nobody has checked yet.

**The balance lever.** When a change moves the rate out of the band, retune the Warden's health first. It is `WARDEN_BASE_HP` 300, minus `WARDEN_PER_LAMP` 6 per lamp lit, never below `WARDEN_MIN_HP` 222 (`src/data/lamps.js:25-27`, formula in `wardenHpFor`, `src/lamps.js:56`). Since group 1 they are on `--tune` (`wardenBaseHp`, `wardenPerLamp`, `wardenMinHp`), so try a value with `node tools/balance-guard.mjs 1000 --jobs 4 --tune wardenBaseHp=320` before editing source. Only touch other systems if the Warden is not enough. The last measured figure is commit 40ac95c's "17.3% -> 10.8%" over 400 runs with `--calling all`. The ~9% pooled figure comes from the project notes. Neither has been re-measured on f87abca at 1000 runs. *Measured on r0-merge (r0-tools + r0-lamp + r0-truth, December 2026): `node tools/balance-guard.mjs 1000 --jobs 4` PASS, 105/1000 = 10.5% (95% interval 8.7-12.6%), 0 stuck, 0 errors, 0.254 ms a turn at depth 13; the lantern ran dry at least once in 15.0% of runs. In the band but above the ~9% target, and the interval reaches past 12%, so the Warden was not retuned. (r0-lamp's paired A/B had main at 10.3% on the same seeds.)*

**Sim time.** `node tools/sim.mjs 12 --calling all --json` took 43.6 s in one process on a 4-CPU container, about 3.6 s a run (*measured*; 1 win, 0 stuck). By extrapolation, 1000 runs take about 60 min in one process and 15-20 min with `--jobs 4`. So the full check is a manual or scheduled run, not a per-push one.

---

## Now

- [x] **Kindling a lamp is a moment: your flame feeds the wick, and first light hits what stands in the ring.** Built (r0-lamp): after the oil the wick takes heat from your lantern by the dial (`KINDLE_FEED` 0/1/2/3 for Shuttered/Wick/Open/Blaze, 1 a turn by hand when the lantern is down or dry) and catches at `KINDLE_HEAT` 6, so Blaze takes 2 turns, Open 3, Wick 6; shuttered it holds its heat while you stay beside it. While kindling the lamp glows as wide as its heat and a dashed ring shows its reach. When it catches, first light deals 2d6 + depth to every hostile it can see in the ring (double for things of the dark, not for `noDazzle`) and staggers them for 2 turns (not the blind ones); unseen targets are hurt but only heard. The street still wakes when you start, so you choose: blaze it fast, or hold one breath short and open up when they arrive. Teaching: What's new lamps line, the `kindling` hint (with its own `gap`), a Help City sentence, a Lore entry `first-light`, a `firstLight` sound; the bot holds at the last breath (`kindleHold`). *Measured: paired 1000-run A/B on the branch, main 10.3% against r0-lamp 10.5%, within chance.*
- [x] **Bot `--landmarks` flag.** Built (r0-tools): the flagged bot pours at the Great Kiln, sits the Root Throne when hurt, draws from the Last Cask, pulls the Lock-gate, Cistern and Bellows levers, stands in First Dawn's light, tips braziers and fires barrels from outside the blast; it never rings the Belfry, uses the well, jumps at Saint Ivo's Steps or shoves barrels, and (r0-merge) never leaves a lamp it is kindling. *Measured: 200 runs, default 12.5% against flagged 11.5%, -1.0 pts, p=0.804, within chance.*
- [x] **Sim: every run is a win, a death, stuck or an error.** `playRun` stops only on `g.s.over`; a run that hits the step cap is stuck ('step limit'); `headline()` counts `uncounted` and the balance guard fails on any. *Not reproduced: 0 uncounted runs in sim-0..199 before and after the fix.*
- [x] **"It's asleep" hint waits for quiet.** It now needs a sleeper that is not hunting and no hunter in view (test in `tools/test-hints.mjs`). *Fixed from reading the code; not reproduced in play.*
- [x] **A corrupt Chronicle is kept, not wiped.** `readChronicleText` spots unreadable text; `backupChronicleText` keeps each break under `lanternfall.chronicle.v1.unreadable` (then `.2`... up to 9, never overwriting), and the title screen names the key, or says plainly when the browser would not hold a copy.
- [x] **Loading a save is a no-op.** Saves carry `seen`, and the load runs `afterMove({ quiet: true })`. `tools/test-smoke.mjs` now saves and loads before every step on 5 runs and compares the whole game (it fails on the old constructor at seed tp38). *The repeated unique greeting was not reproduced; `legend.seen` was already saved.*
- [x] **What's new tells the truth about fire.** The line is now "Oil barrels burn" (shove one, let fire find it, its neighbours go up), shown only when barrels and braziers exist. `WHATS_NEW_ID` bumped to `city-of-light-2` at the merge, so returning players see the reworded lamps and fire lines.

---

## 1. The measuring stick

**Why together:** every later group changes the win rate, and the long-game groups carry things across nights. This group makes the band and the long-game budget something a script checks. It is almost all in `tools/`; the one UI item shows the human side of the same numbers. Do it first.

Order and size: M in all (one M item, the rest S).

- [x] **Run the tests on every push (GitHub Actions).** `.github/workflows/test.yml` runs `node tools/test-all.mjs` on push and pull request; runs on the r0 branches pass in 40-58 s.
- [x] **Balance guard.** `tools/balance-guard.mjs [runs] [--jobs N] [--tune ...]` runs the 1000-run sim and the depth-13 bench and fails on the band rule, any stuck, error or uncounted run, or over 2 ms a turn; it warns when the interval pokes out of the band. `oilOut` is in every `--json` record and the report. A weekly run (`.github/workflows/balance.yml`, Mondays 03:17 UTC, plus Run workflow) only registers once it is on main, and has not run on GitHub yet.
- [x] **Put the Warden's health on `--tune`.** `wardenBaseHp`, `wardenPerLamp` and `wardenMinHp` are `FILTER_TUNES` through one `wardenHp` filter (listed in `tuning.js`); a tune adds its difference to any mod's own `wardenHp` filter instead of replacing it.
- [x] **Campaign band check, with a veteran fixture.** Built: `tools/chronicle-fixtures.mjs` folds forty nights into a seeded veteran Chronicle (every findable Lore entry, every landmark, 160 lamps, the Warden remembering three callings, a line of three); `--chronicle empty|veteran|file.json`; `--band` plays the same seeds from both and prints the A/B line and the +2 budget line (OVER only when the 95% interval for the gap lies wholly past +2 points; it notes when `--unlocks` makes the halves play different callings); `--unlocks` respects the Chronicle's unlocks; `--campaigns K` with `--jobs`, one campaign a job, pooled into 10-night windows.

  *Measured, small: 100 runs, empty 15.0% against veteran 4.0%, -11.0 pts, p=0.019. The veteran half's top killer was the Warden, which suggests the three-calling memory is a heavy counterweight (unconfirmed). Needs a 1000-run `--band`.*

- [x] **Records table: your descents and street names.** The depth cell shows the street with "depth N" under it; a "Your descents" table gives wins of runs by calling for the last 20 and all time, with an "Every calling" row, and a note (not a gate) when the last 20 win more than 12% (`descentRates`, `DESCENTS_LAST`, `DESCENTS_WARN`). The note's wording about "a practice delver" may want your eye.
- [x] **Bot blind spots: baseline and A/B format.** The default bot stays the baseline. One A/B line (`abCompare`, `abLine`, `signTest`): both rates with Wilson intervals, the change in points, the seeds only one side won and an exact two-sided sign test. `BEHAVIOUR_FLAGS` lists the flags that use it; `--landmarks` is the first. `--swim` and `--ride` still ship with their systems.
- [x] **Run the tests in parallel.** A pool sized to the CPU count, `--jobs N` and name filters (`node tools/test-all.mjs lamps`); each file's output prints whole. About 25-30 s for 21 files with 3-4 at once (was 57 s). No shared temp state found.

---

## 2. Keep the game's promises

**Why together:** all of these are cases where the game tells the player something untrue or unreachable. They are small and text-heavy, and one pass clears the decks before new systems land. The last item unblocks every content wave.

Order and size: M in all, all S items.

- [x] **Lore of Ruin: the 14 entries nobody can find are shown as still to come** (your answer: show them, labelled). echo, ignition, conduction, slammed, collided, dropped, hooked, spill, smoke, ink-burnt, flash, lance, tide and parley carry `later: [words]`; `discover()` refuses them; the Lore tab lists them by name under *Still to come*, not counted against you, and the count, the Sapper and Student of Ruin use the live entries only (22 with the lamps pack's `first-light`). A pack makes one live with `api.addLore({ id })`, and the banned-words test builds itself from the `later` words, so each later item just registers its id.
- [x] **Gloamcloak text.** *Built (r2): the text now says it hides you whenever the lantern is not lighting you (shuttered, out of oil, set down), sleepers wake half as often again, and at Wick nothing awake past 4 tiles picks you out; README line too; a test covers out of oil and set down. No behaviour change.* The relic says it hides you while the lantern is shuttered or out. It also hides you at Wick beyond 4 tiles, and when the lantern is set down. *Size S. Win rate: none. Source: `src/data/items.js:302-304`, `src/lantern.js:31,193-195`.*
- [x] **A unique's tooltip doesn't say it carries your lantern.** *Built (r2): `src/tooltip.js` (`addSection`, `getSection`, `sectionsHtml`); `describeMonster` adds a `lantern` section from `m.grudge` (whose, tougher, bring it home, the heirloom), the Warden's wrapper moved "It remembers" from a trait to a `remembers` section; checked in a real browser.* `m.grudge` holds the heirloom, but `describeMonster` and the Warden's wrapper never read it. Only the one-time log line ("... wears X's lantern. It burns brighter for it.") and a glow and mark on the map say so; the tooltip never does. Build a small tooltip-sections helper here, because Carried lanterns (group 8) and Monster pages (group 9) restructure the same tooltip. *Size S. Win rate: none. Source: `src/game.js:1898-1921`, `src/lamps.js:668`, `src/flame.js:210-214,238,286`, `src/ui-chronicle.js:470-475`, `src/render-photic.js:3`.*
- [x] **"Older saves are set aside" isn't true.** *Built (r2): `boot()` moves a save of another `SAVE_VERSION` to `lanternfall.save.old` as it was (one copy, replaced by a later one) and the title note says so; a broken save of this version is still cleared; tests in `tools/test-merge.mjs`.* The CHANGELOG says so, but `boot()` deletes the old save. Move it to a `lanternfall.save.old` key instead, or change the wording. *Size S. Win rate: none. Source: `src/ui.js:93-99`, CHANGELOG Wave 3.*
- [x] **MODDING lessons list.** *Built (r2): thirteen lessons (added the Lore of Ruin, Hints, City lamps, Landmarks, the Chronicle), the promise dropped, contents completed, inkdark and burning-ground promises removed; `tools/test-tools.mjs` checks every link.* It stops at Sounds and says later lessons "join this list as they arrive". Add Hints and Landmarks, and drop the promise about unbuilt features. Add each new lesson as its feature lands. *Size S. Win rate: none. Source: `MODDING.md:54-70,1394,1662`.*
- [x] **Loosen the unique and relic caps in the tests.** *Built (r2): `checkLegends()` checks each unique (band, `freq: 0`, arrive/omen/aura, a relic of its own) and each relic (found, desc, a way to be found), with a loose bound of 1-40 uniques and 1-60 relics; a seventh-unique fixture test; a real seventh unique added to the data passed the whole suite and was taken out again.* `tools/test.mjs` allows 4-6 uniques and 5-10 relics. The registry already has 6 uniques and 9 relics, so one more unique breaks the suite. Replace the caps with per-entry checks (band, drop, arrival line) and a loose sanity bound. *Size S. Win rate: none by itself. Source: `tools/test.mjs:908-909,922,929`.*

---

## 3. Saves and the Chronicle

**Why together:** the long-game groups raise what a player stands to lose, and everything lasting lives in one browser's localStorage. Export has to gather every store anyway, so the stray stores and the Chronicle's version go in the same pass. This must ship before group 8. It builds on the corrupt-Chronicle fix in Now.

Order and size: M in all.

- [x] **Chronicle schema versioning.** Built (r3): `CHRONICLE_VERSION` (now 2) inside the Chronicle (the key keeps `.v1`), a `CHRONICLE_MIGRATIONS` chain run by `migrateChronicle` on every way in (storage, import, `--chronicle`); a newer Chronicle keeps its version. `tools/fixtures/chronicle-v1-veteran.json` is a frozen v1 veteran; `tools/test-chronicle.mjs` checks it loads unchanged in meaning (`--chronicle veteran-v1` plays from it). The corrupt-Chronicle backup still works, and an upgrade never writes over an unreadable Chronicle it could not copy. *Was:* `normaliseChronicle` always writes `out.v = 1` and has no migration step (`src/chronicle.js:35-45`); the only upgrade path is the one-off wave 1 carry-over (`chronicleFromMeta`, `src/chronicle.js:47-51`). Add a real version number, a `migrate(v)` chain, and a test that a v1 veteran Chronicle loads unchanged. Old *run* saves do not matter; lifetime unlocks do. *Size S-M. Needs: none. Win rate: none. Source: `src/chronicle.js:35-51`.*
- [x] **Export and import.** Built (r3): *Export*, *Import* and *Undo import* on the title screen (`src/ui-saves.js`, format in `src/transfer.js`): one JSON file (`format: 'lanternfall-export'`, `version: 1`) with the run save, settings and Chronicle. Import confirms with both sides (nights, wins, lore, descent in progress), keeps what was here under `lanternfall.backup` first, and replaces it all; older files walk the migration chain, a descent from another version is set aside to `lanternfall.save.old`; malformed or foreign files are refused and nothing changes. Round trip export, wipe, import tested (same Chronicle, settings and next turns) in `tools/test-saves.mjs`. *Not checked in a real browser in this session.* *Was:* One JSON file with the run save, settings and Chronicle, from the title screen. *Size S. Needs: Chronicle versioning (an import may be older). Win rate: none. Source: `src/ui.js:30-38,66`, `src/chronicle.js:19`.*
- [x] **Gather the stray stores.** Built (r3): `src/store.js` is the one way to storage and lists every lasting key (`LASTING_KEYS`: save, settings, Chronicle, set-aside save, unreadable-Chronicle copies, import backup, the storage probe); a test fails on any other `lanternfall.` key or a direct `localStorage` call. Legends moved into the Chronicle (v2) by migration step 1, which carries `meta.legends` over; the settings' copy goes only once the Chronicle is stored. `audio.js` saves through the UI's `persist`. *Was:* `meta.legends` (uniques met and slain, relics) still sits outside the Chronicle (`src/ui.js:1391,1399`), and `audio.js` writes meta to localStorage directly (`src/audio.js:642`). Move both behind the same store the export uses. *Size S. Needs: Chronicle versioning. Win rate: none.*

---

## 4. Living floors

**Why together:** wave 3 already calls `addSurface` and `surfaceAt` where they exist (barrels, braziers, the Bellows Gallery, fire fear). Building the surface layer switches all of those on at once. The player tools and weapon arts then act on those surfaces. This is the plan's w3-surfaces chunk, split into steps that can ship one at a time.

Order and size: L in all.

- [x] **Surfaces core: oil, fire and smoke.** *Built (r4): `src/surfaces.js` (`addSurface`, `surfaceAt`, `clearSurface`, `tickSurfaces`), data and the reaction table in `src/data/surfaces.js`, the pack `src/packs/surfaces.js`, drawing in `src/render-surfaces.js`. Fire runs along oil a cell a turn, sets alight what stands in it, gives light (radius 1) and leaves smoke 60% of the time; cap 40 burning cells. Smoke blocks `afterMove`'s opaque test, `clearLine` and `clearShot` (not `zapPath` or `blastReaches`: bolts and blasts are not sight) and hides what stands in it beyond a step (a `canSee`/`noticePlayer` wrapper). Fire-coloured splashes and burning creatures light oil. A barrel's slick is lit where the barrel stood and burns outward, so a barrel three tiles off now goes up two turns later. A step into fire is warned once; `pathTo` and the bot's `bfs` go round fire, the bot steps out of it (`leaveFire`). `lv.surf`/`lv.surfT` in `LAYERS`, `SAVE_VERSION` 7, kept levels burn out while you are away; round trips in `tools/test-surfaces.mjs` and two mid-fire every-step cases in `test-smoke.mjs`. Ignition and Smoke are live. Teaching: hint `burning-ground`, a Help line, the What's new fire line, tooltip line; sounds `ignite`, `smoke`. FIRE and SURFACES are on `--tune`. The thrown flask is unchanged (item 2). *Measured: `node tools/sim.mjs 400 --calling all --jobs 4` 38/400 = 9.5% (95% interval 7.0-12.8%), 0 stuck, 0 errors; the bot stepped out of fire 23 times in 400 runs, so the default bot meets little fire. Bench at depth 13 0.26 ms a turn; a stress run with fire held at the cap 0.24 ms a turn (bot included). Checked in a real browser (Chrome, headless): oil, fire, smoke and the tooltip line draw, no console errors.** This is the `lv.surf` and `lv.surfT` layer with `addSurface`, `surfaceAt` and `tickSurfaces`, plus:
  - a reaction table as data
  - a fire cap of 40 cells
  - smoke that blocks sight, with one hook in `afterMove`'s opaque test (`src/game.js:631`) and one in `clearLine`, the line check behind `lightMap` (`src/lantern.js:350-357`). There is no "transparent" filter today, and `src/game.js:1109,1464,1585` also call `transparent()` and may need the smoke check.

  Add fire to the bot's avoid set. Move the ignition and smoke lore entries back in. New per-level state: see the save rule. *Size M. Needs: none. Win rate: probably down 0-1 point; barrel blasts leave burning ground. Retune with Warden HP if it leaves the band. Source: w3-surfaces.md; `src/landmarks.js:427-428,491-495,788`, `src/photic.js:114-118`, `src/mapgen.js:468-469`, `src/game.js:631`, `src/lantern.js:327-357`. (unverified: performance; the bench budget is the check)*
- [x] **Spill, tinderstick and conduction.** *Built (r4, cdc1f2f..660f5a6): spill on `p`, the tinderstick, the flask's 3x3 left burning (burst unchanged), lightning through water; see CHANGELOG. Measured afterwards by the weapon-arts builder on a copy of 660f5a6: `node tools/sim.mjs 400 --calling all --jobs 4` 35/400 = 8.8% (95% interval 6.4-11.9%), 0 stuck, 0 errors.* The player-side pieces:
  - Spill on key `p`: 60 oil makes 2 oil tiles. (Group 5: it now takes a turn, the user's call on the open design question below.)
  - A tinderstick item.
  - Lightning conducting through connected water.

  One change from the plan: today the thrown oil flask deals a 3x3 burst of fire damage (2d4) and 3 turns of burning; no tile burns. The bot relies on throwing flasks at big foes and the Warden. Any new slick from a thrown flask must keep at least this damage, or it becomes a hidden nerf. *Size M. Needs: surfaces core. Win rate: about neutral if the flask keeps its damage; down 1-2 points or more if it doesn't (unmeasured). Conduction is a slight help to storm-scroll users. Source: w3-surfaces.md; `src/data/items.js:139-141,179-184,323-326`, `tools/sim.mjs:335-338`, `src/ui.js:13-16`.*
- [x] **Weapon arts: Shove and Hook.** *Built (r4): `src/arts.js` on the `hit` event (pack `src/packs/arts.js`, numbers `SHOVE`/`HOOK` in `src/data/arts.js`, on `--tune`). An `art` field on the mace (`shove`, 35%), the great hammer (`shove`, 60%) and the lamphook (`hook`). A shove needs a blow that does damage and knocks the foe a step straight back: a wall, closed door or other solid tile slams it (2d4; a brazier also sets it burning), another monster means 1d6 to each (neither moves), a chasm drops it through `fallTo(m, 'shove')` (the normal one-depth fall, no XP), burning ground sets it alight, oil slides it one more step. Bosses and `steady: true` monsters do not budge. The hook is read as reach: `v` with a lamphook (and no launcher) strikes a visible foe two tiles off over open, empty, see-through ground; a hit pulls it into the cell between (it catches if that cell burns). Slammed, Collided, Dropped and Hooked are live (30 live entries, 6 still to come). Teaching: art text in the pack and shop facts and the floor tooltip, hints `shove` and `hook`, a Fighting help line, the Keys-tab and action-bar text for `v`, a What's new `arts` line (after `dawn`; `WHATS_NEW_ID` was bumped later, to `living-floors-1`, with the fire-fear work), CHANGELOG, README, MODDING section *Weapon arts* (plus the `hit`/`miss` events). Sounds `shove`, `hook`. No new saved state. Bot: fights with what its weapon does; with a lamphook it hooks a monster two tiles off (`notes.hooked`). Tests: `tools/test-arts.mjs` (16). *Measured: `node tools/sim.mjs 400 --calling all --jobs 4` 42/400 = 10.5% (95% interval 7.9-13.9%), 0 stuck, 0 errors, against 8.8% at 660f5a6 on the same seeds (+1.7 points, well within chance at 400 runs); the bot hooked 2214 times. Bench depth 13: 0.276 ms a turn. Checked in headless Chrome: hook aiming, the pull, the pack and tooltip art lines, no console errors.* A new `src/arts.js` on the `hit` event, driven by an `art` field on three existing weapons:
  - The mace (35%) and great hammer (60%) knock foes into walls, each other, chasms or fire.
  - The lamphook pulls a foe one step closer.

  Shoving into a chasm can reuse `fallTo`; a shoved monster takes the normal one-depth fall, since Saint Ivo's Steps acts only on the player jumping (`src/landmarks.js:892`). Most of this works without surfaces; only "into fire or oil" needs them. *Size M. Needs: none (surfaces for the fire part). Win rate: up to +1 point (guess); trim proc chances if needed. Source: w3-surfaces.md; `src/data/items.js:33,36,39`, `src/umbral.js:125,164,181-185`, `src/landmarks.js:892`.*
- [x] **Frost breath freezes water.** The gloom drake's breath emits `freeze` on the water cells it crosses, and nothing listens. Turn those cells to walkable ice for `FREEZE_TURNS` (10). Swimmers take cold damage and are pushed out, and non-swimmers can briefly cross. *Size M. Needs: none. Win rate: within 0.5 either way (guess); a slight risk for the bot on canal levels. Source: `src/tells.js:205-207`, `src/data/tells.js:39,54`, `MODDING.md:753`.* *Built (r4, `src/ice.js`, `src/data/ice.js`, `src/packs/ice.js`): the ice pack answers `freeze`. Water and canal cells the breath crossed become `T.ICE` (35) for `FREEZE_TURNS`, which anything can walk on. A swimmer in a canal as it freezes takes `ICE.chill` (1d6) cold and is forced out up to `ICE.push` (2) steps, or is left standing on the ice. On the thaw you go into the canal and non-swimmers scramble ashore. Fire splashes and tindersticks melt ice. Ice takes no oil or fire and does not conduct. Cracks show for the last `ICE.thin` (3) turns, and travel keeps off thin canal ice. The new layers `ice`/`iceT` are saved and kept levels thaw while you are away. Save version stays 7: it was already bumped on r4 for surfaces and has not shipped. Teaching: the `ice` hint, a City help sentence, the What's new tells line, a tooltip line, the new Lore entry *Frozen water*, and the `freeze`/`thaw` sounds. Bot: `leaveIce` walks off canal ice with 2 turns or fewer left; its bfs keeps off canal ice while `avoidWater` is on and off thin ice always. Tests: `tools/test-ice.mjs` (15) and two every-step save/load runs with ice in test-smoke. Measured at 7087a84: 400 runs `--calling all` gave 41/400 = 10.3% (7.6-13.6%), 0 stuck, 0 errors, against 42/400 = 10.5% at d6f1765 on the same seeds. `iceSteps` was 0, so the bot never stood on canal ice: drakes (depths 12-15) and canals (6-8) do not meet in ordinary runs, and the sim cannot measure the canal side. Bench at depth 13: 0.285 ms a turn.*
- [x] **Give one or two monsters `fears: ["fire"]`.** *Built (r4, ad7a2d5..2a30c7f): the hollow hound and the deep ogre fear fire (their descriptions say so, and the Habits line reads `FEARS_FIRE_TEXT`). A standing brazier now counts as fire (`burningAt`), so fear keeps them off burning ground and away from braziers within `FIRE_FEAR_RANGE` (3). One caught inside a fire walks out through the least of it; with nowhere cooler (a brazier-lined hall) it acts as usual, which fixed a corked corridor in sim-153. A hunter held back says so once (log line, `BALKS` callout, the new live Lore entry *At bay*, 32 live). Teaching: hint `fears-fire` (a hunter that fears fire in sight while you carry a flask or tinderstick), a Fighting help sentence, the What's new fire line, and `WHATS_NEW_ID` bumped to `living-floors-1` for all of group 4. The bot does nothing special (MODDING says so). No new saved state (`m.fireBalk` rides on the monster). Tests in `tools/test-photic.mjs` (incl. a check that no two engine mixins define the same method: the first cut's `fireAt` shadowed archery's shot). Measured on the finished branch at 2a30c7f: `node tools/balance-guard.mjs 1000 --jobs 4` PASS, 105/1000 = 10.5% (95% interval 8.7-12.6%), 0 stuck, 0 errors, 0.371 ms a turn at depth 13 in the guard (0.29 ms from bench.mjs alone). Inside the band, so Warden HP was not retuned.* The habit exists, but no monster uses it. With surfaces in place, barrels, braziers and flasks become a way to keep those monsters back. *Size S. Needs: surfaces core. Win rate: slightly up for humans, near zero for the bot; offset with a small stat bump if needed. Source: `src/data/photic.js:7`.*
- [x] **Group 4 review fixes.** *Built (r4, f8344eb): a stale `lv.surfTurn` no longer wipes fire and oil laid after a quiet spell (about a quarter of flasks lost their lasting fire at once); townsfolk never catch fire from burning ground; the bone cage clears surfaces; the hook pulls into the cell it checked; a hunter that fears fire walks round it to you (`fireRoute`, `FIRE_ROUTE_MAX`) and balks only when fire blocks or turns it; spill words read `SPILL`; the spill hint waits for the Spilt oil Lore; plus doc fixes and tests for each. Left as a design call: spill costs no time and can be repeated in one turn, soaking a monster's cell too. *Settled (r5): the user chose that spill takes a turn; `spillOil` runs through `act`, so monsters move and it cannot be repeated in one turn.* Measured: `node tools/sim.mjs 400 --calling all --jobs 4` 33/400 = 8.3% (5.9-11.4%), 0 stuck, 0 errors; `node tools/balance-guard.mjs 1000 --jobs 4` PASS, 91/1000 = 9.1% (7.5-11.0%), 0 stuck, 0 errors, 0.35 ms a turn at depth 13 (it was 10.5% before the fixes; hounds and ogres no longer stand still by a brazier). Inside 8-12%, so Warden HP not retuned.*

---

## 5. Finish the city's maps

**Why together:** two districts and part of a third still use the fallback layout. All are registered the same way (`api.addGenerator`, as cellarways, bellwater and nave are). These are the riskiest items for the band, so do them one district at a time and measure after each.

Order and size: L in all.

- [x] **Chandlers' Ward map.** *Built (r5): `src/gen/chandlers.js`, registered as `chandlers` by `src/packs/districts.js` (`gen: 'chandlers'`; it honours the district's `cavesChance` 0.1 itself). Three or four north-south and two east-west streets, three wide, each stepping sideways one to three times; one to three stretches fall in so streets end at a T (only if the streets stay joined and no stub is under three wide). A square at a crossing with a dry fountain (new tile `T.FOUNTAIN` 42: blocks the way, not the view) and a walled market yard (17x11 inside, gates a street wide). The blocks are packed with wall-sharing building shells, each with a door, open doorway or rubble breach onto a street, or a door through to a neighbour; unreachable shells stay solid. The square and the yard go on `lv.rooms` with the new `keep: true` (addSpecials skips such rooms), so the Tallow Exchange and Saint Ivo's Steps fit on every ward level (forced, 300 seeds each) and a city lamp stands on every ward level (180 checked). `lv.ward` records the square, fountain and yard; it is plain data saved with the level. No `SAVE_VERSION` bump: no new changing per-level state (the layout is fixed at generation, and old saves simply lack `lv.ward`); round trip in `tools/test-ward.mjs` and an every-step save/load on a ward level in `test-smoke.mjs`. Teaching: hint `ward` (back into a doorway), a City help line, the What's new districts line (`WHATS_NEW_ID` `city-maps-1`), the fountain's tooltip text; no new effect, so no new sound. Bot: nothing new; it walks the ward (a 6-run test plays depths 3-5). Tests: `tools/test-ward.mjs` (13). Measured: `node tools/sim.mjs 400 --calling all --jobs 4` 48/400 = 12.0% (9.2-15.6%), 0 stuck, 0 errors, against 33/400 = 8.3% (5.9-11.4%) for the spill commit (bot-identical to main) on the same seeds; deaths on depths 3-5 51 -> 27. A second 400 on `--seed-prefix alt` went the other way: 53/400 = 13.3% -> 47/400 = 11.8%, Chandlers deaths 40 -> 43. Pooled over 800: 10.75% -> 11.9%, within chance, and inside 8-12%, so Warden HP not retuned (but the rate sits near the top of the band: the next builder should watch it). Bench depth 3: 0.77 ms a turn (0.76 before). Checked in headless Chrome: the ward, fountain and Tallow Exchange draw, spill takes a turn, no console errors.* Crooked three-wide streets, packed building shells and a dry fountain plaza for depths 3-5. Apart from the Warden's Hall, Chandlers is the only district with `gen: null`. The Tallow Exchange landmark must still fit. It does not need surfaces, so it can ship before group 4, which gives an early measure of what layout alone does to the rate. *Size M. Needs: none. Win rate: direction unknown; narrow streets change fights on depths where deaths are common. Measure. Source: w5-foundry.md; `src/data/districts.js:43-45,88-90`, `src/data/landmarks.js:108-126`, `src/packs/districts.js:8`.*
- [x] **Chandlers' grease patches.** *Built (r5): a new lasting surface `grease` (code 4, `lasting: true`: never counts down) in `src/data/surfaces.js`, flammable like oil through the new `FLAMMABLE` list (spread, splashes, burning creatures, tinderstick, flask), with reaction rows. The district field `hazard: 'tallow'` on the Chandlers' Ward: on a level's first arrival (`levelStart`, not a revisit; `lv.greased` marks it) `layGrease()` lays `GREASE.patches` 3-6 blobs (radius 1-2, `fill` 0.7) on room floors, none within 6 of the arrival point or either stairs; about 40 cells a level, also on the ward's caves levels. How goblins light it (the decision): a monster with the new field `tallow: true` (tunnel goblin, slinger, hexer, Grisk) carries a tallow torch; when it dies on such a level standing on or right beside oil or grease, it drops its torch in with chance `GREASE.torch` 0.5 and that cell catches (`tallowDeath`, on `kill`). Outside a tallow district goblins light nothing. Explained by the log ('The tunnel goblin drops its tallow torch into the grease.', 'The grease catches.'), the tooltip text, a `grease` hint (grease and a goblin in view), a City help line (trimmed other City lines to stay under 280 words), the What's new districts line (`WHATS_NEW_ID` `city-maps-2`) and a new live Lore entry `tallow` (Tallow torch; added as a `later` entry and made live with `api.addLore`). Sound: a new `torch` fx and recipe (then the usual `ignite`). `GREASE` is on `--tune`. No `SAVE_VERSION` bump: grease is a new code in the `lv.surf` layer that version 7 already saves, and `lv.greased` is set once; round trips in `tools/test-grease.mjs` and an every-step `every-grease` case (grease mid-burn with a goblin) in `test-smoke.mjs`. Bot: no new rule (it walks grease and steps out of fire as before); 0 stuck. Tests: `tools/test-grease.mjs` (9). Measured: `node tools/sim.mjs 400 --calling all --jobs 4` 41/400 = 10.3% (7.6-13.6%), 0 stuck, 0 errors, against 48/400 = 12.0% for the ward commit (0239831, bot-identical to 6f757a0) on the same seeds; flames deaths 9 -> 19, Chandlers deaths 27 -> 42. On `--seed-prefix alt`: 47/400 = 11.8% -> 39/400 = 9.8%, 0 stuck (Chandlers deaths 43 -> 26 there, so the per-district shifts are mostly the dice moving). Pooled over 800: 11.9% -> 10.0% (-1.9 pts, within chance; the guess was about -1), inside 8-12%, so Warden HP not retuned. Bench: depth 4 0.53 ms a turn, depth 13 0.25 ms. Checked in headless Chrome: grease draws as a dull `≈`, the tooltip, a torch dropping and catching, the City help tab, no console errors.* Add 3-6 grease patches that dying goblins can light. *Size S. Needs: Chandlers' Ward map, surfaces core. Win rate: may cost about 1 point (guess). Measure. Source: w3-surfaces.md.*
- [ ] **Wickworks and Rootward maps.** *Wickworks built (r5), Rootward still to do (a later builder's piece), so the box stays open.*
  - [x] Wickworks: a long foundry hall with kilns, catwalks over chasm and timed bellows blasts. *Built (r5): `src/gen/wickworks.js` (registered as `wickworks` by the new works pack `src/packs/works.js`; honours `cavesChance`), behaviour `src/works.js`, numbers `WORKS` in `src/data/works.js` (on `--tune`), drawing `src/render-works.js`. One long hall (7-9 high) with workshops packed along both sides (doors onto the hall or through to a reached neighbour; unreached shells stay rock) and a walled casting floor (19x10, gate 3 wide, `keep: true`) where the Great Kiln and Bellows Gallery stand (forced: 97%+ of foundry levels fit them, 300 seeds each; they reuse wave 3's names). One or two chasms cross the hall wall to wall with one or two catwalks (`T.CATWALK` 36); the level is checked to be one piece with chasm as rock. Two to four lines of bellows vents (`T.GRATE` 39, named 'bellows vent') cross the hall, each with its own beat (period 7-10, a phase): they glow and wheeze for `WORKS.warn` 2 turns (fx `bellowsDraw`), then blast 3d6 fire plus 3 burning on whatever stands there and light oil or grease on them (fx `bellows`). Monsters keep off a glowing grate (a `walkable` filter with `tiles = [T.GRATE]`); you are warned once before stepping onto a grate due next turn (no turn spent); travel waits; `pathTo` avoids them. Two to four lamp kilns (`T.KILN` 37 -> `T.KILN_COLD` 38) in the hall walls fill the lantern once by up to 150 (bump or `g`; fx `kilnOil`). Along the way: no traps beside a chasm, the `pathTo` fallback never crosses chasm, and a landmark's tunnel never ends on chasm (sim-22 was stuck behind a Great Kiln that opened only onto chasm). `lv.works` is plain data fixed at generation and the beat comes from the turn count, so no `SAVE_VERSION` bump; round trip in `tools/test-works.mjs` and an every-step `every-works-2` case in `test-smoke.mjs`. Teaching: hints `bellows` and `kiln`, a City help line, the What's new districts line (`WHATS_NEW_ID` `city-maps-3`), tooltips (vent: turns to the blast and its beat), sounds `bellowsDraw`, `bellows`, `kilnOil`. Bot: grates due within one turn are a tell to leave, its route search times each grate against its arrival turn, it draws a seen kiln when it would gain 100+ oil (`notes.kilnsDrawn`). Tests: `tools/test-works.mjs` (16). Measured at 25b14a3: `node tools/sim.mjs 400 --calling all --jobs 4` 33/400 = 8.3% (5.9-11.4%), 0 stuck, 0 errors, against 41/400 = 10.3% at 88d4341 on the same seeds; `--seed-prefix alt` 30/400 = 7.5% (5.3-10.5%) against 39/400 = 9.8%. Pooled 63/800 = 7.9%, under the band. Wickworks deaths went 34 -> 68 and 35 -> 95: the blasts are not the cause (the bot was burned once in 60 runs, and with the vents switched off by `--tune WORKS.period` the deaths stayed up); it is the open hall (deep ogres and rust knights). Same monster count as before (23.7 a level). So, per the user's call, Warden HP retuned in `src/data/lamps.js`: `WARDEN_BASE_HP` 300 -> 270, `WARDEN_MIN_HP` 222 -> 200 (`--tune wardenBaseHp=270 --tune wardenMinHp=200`: 42/400 = 10.5% (7.9-13.9%) and alt 39/400 = 9.8% (7.2-13.1%), pooled 81/800 = 10.1%, 0 stuck, 0 errors; 250 gave 40/400). Confirmed on the committed retune (95ad8ff): 42/400 = 10.5%, 0 stuck, 0 errors. Bench: depth 9 0.51 ms a turn, depth 13 0.24 ms. Follow-up worth trying: break up the hall's sight lines (bays, more pillars) so the foundry is less deadly instead of leaning on the Warden.*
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

  Tile 35 is now taken by ice (`T.ICE`, group 4); tile 36 is the next free id, `lampSheltered` exists and the `ink` sound exists. To stay level, the plan raises `WANDER_EVERY` (260) to 400 on ink levels. Add a `--no-ink` sim flag (it doesn't exist yet), and require on and off to be within 1 point, not the plan's 2. "Fire burns ink away" needs surfaces. New per-level state: see the save rule. *Size L. Needs: surfaces core for the fire part. Win rate: designed to be neutral; the real risk is down 1-3 points. Source: w3-inkdark.md; `src/tiles.js:39-48`, `src/lamps.js:47-50`, `src/game.js:38-39`, `src/lantern.js:134,417-422`. (unverified: spread speed; the bench budget is the check)*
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

- [x] **Silent effects and stray sounds: no effect stays silent** (your answer). New recipes `bump` (placed and panned at the blow), `proj`, `mirror`, `rally` and `lore`; the `unique`, `phase`, `toll`, `relic` and `dawn` tones moved out of `legendHook` into the tables (`EVERYWHERE_FX`, heard at any range); recipes may `vary`. `tools/test-sounds.mjs` scans `src/` and `mods/` for `fx.push` types and fails on any that is neither mapped nor on `SILENT_FX`, which is empty. Open: a thrown missile landing more than 14 tiles away is still out of earshot; the ui-guide chimes still use `sfx.tone()`.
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
- **r0 (Now, the measuring stick and two promises):** kindling with first light; the sim counts every run; the sleeper hint, the corrupt Chronicle backup, load as a true no-op, the fire line; GitHub Actions tests and a weekly balance guard; the Warden's health on `--tune`; the veteran fixture with `--band`, `--unlocks` and `--campaigns`; the A/B line and `--landmarks`; parallel tests; Your descents and street names on the records table; the Lore's *Still to come*; a sound for every effect. Merge fixes: the `--landmarks` bot stays at a kindling lamp, the veteran fixture finds only live lore, the bot stops waiting for a hunter that cannot reach it (sim-625), `WHATS_NEW_ID` is `city-of-light-2`. Balance guard 10.5% over 1000 runs, 0 stuck.
- **Fixed since the wave reports:** bone-priest cages no longer bury items (`src/tells.js:270`); lit lamps glow; `addLore` lives in `buildRegistry`; help has a Tells section.

---

## Parked

- **Ogre smash shove.** There is no tell-resolve event to hang it on, and the surfaces spec allows skipping it. Revisit only if Weapon arts adds such an event.
- **Bellwater tide clock.** The `tide` lore entry promises it, but nobody has designed it. Hide the entry (group 2) until there is a design.
- **Run save migration chain.** Carrying runs across save versions isn't worth it: you said old saves don't matter (project notes). The wording fix in group 2 is enough. Lifetime data is different: the Chronicle gets its own versioning in group 3.
- **Daily record and weekly seeded rules.** A daily book and a rule of the week are standard in the genre and grow out of nothing in this city. Walk their road (group 8) already gives a shared-seed run in the game's own fiction. Revisit if a weekly rule can come from the city itself, such as the Relit City register.
- **Headless browser smoke test.** It would add Playwright to a no-build, no-dependency project, so it is your call. Keep it parked unless manual browser checks start missing UI breaks.
