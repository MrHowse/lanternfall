# Round ten, area "ways": water, oil and the Remnants (judged)

Base: /tmp/claude-0/s/159947114261/scratchpad/r10/base (dev, head 2b42edb). The designer's plan is
/tmp/claude-0/s/159947114261/scratchpad/r10/plan-ways.md. Its probes and prototype are in
/tmp/claude-0/s/159947114261/scratchpad/r10/ways/ and /tmp/claude-0/s/159947114261/scratchpad/r10/ways/v2/.
The prototype of items 1 and 2 is /tmp/claude-0/s/159947114261/scratchpad/r10/ways/v2/min/, and its diff
against the base is /tmp/claude-0/s/159947114261/scratchpad/r10/ways/v2/min.diff. The judge's re-runs and
probes are in /tmp/claude-0/s/159947114261/scratchpad/r10/judge-ways/.

Changes the judge made are marked **JUDGE:**. Unmarked text is the designer's, checked against the code.

**Verdicts after judging**
1. Do, with two fixes. One question should cover one trip, not each leg of it. The stroke count should cover
   the whole trip.
2. Do-small. Add a log line and a once-only hint instead of asking the user to waive the hint rule. Never
   step onto the doorway cell.
3. **JUDGE: drop as a separate item.** There is nothing to build. Its regression test and its probe re-run
   move into item 2.
4. **JUDGE: ask-user.** This is a taste call about how the headline bot should play. Recommended answer: do
   not adopt the bot rule, and record what was found.

## What the judge re-ran (measured)

Load was about 4-5 on 4 cores. Every run below matched the designer's numbers exactly.

- `node canal-probe.mjs ../base 40` and `node canal-probe.mjs v2/min 40` (from ways/). Output:
  judge-ways/canal-base.txt and judge-ways/canal-min.txt, identical to v2/canal-base.txt and v2/canal-min.txt.
  - Base: 244 swims, 620 strokes, 61 flasks lost, 39 questions.
  - Prototype: 106 swims, 262 strokes, 29 lost, 106 questions.
- `node travel-probe.mjs` on the base and on the prototype (from ways/v2/). Output is identical to
  v2/travel-*.txt.
  - Base: `>` after explore made 41 swims, lost 12 flasks and asked 0 questions. Click-travel after a declined
    question made 111 swims, lost 32 and asked 0.
  - Prototype: 39 swims, 18 lost, 39 questions; and 111 swims, 111 questions.
  - **JUDGE:** with the prototype, explore still ends on cut-off ground in 39 of 39 levels (the base: 38 of
    39). Its last errand is an island cache. The change does not stop explore ending on an island. It makes
    the `>` that follows ask first. The plan's problem statement implied more than that.
- **JUDGE: the "unexplained" 31 bank-to-bank swims are explained** (judge-ways/cp2.mjs and dbg.mjs; run with
  `node --import ../judge-ways/dbg.mjs ../judge-ways/cp2.mjs v2/min 40` from ways/).
  - In all 31, the dry way between where the swim went in and where it came out was already seen and
    walkable when it went in.
  - All 31 were followed at once by another swim question.
  - So each one is the middle leg of a single wet trip to one target. The breadth-first path cuts across the
    water, lands on a spit of the mainland and goes back into the water.
  - The prototype asks again for each leg (31 of its 106 questions), and its stroke count k counts only the
    first leg. This is why item 1 below changes the yes and k.
- **JUDGE: island caches are not stranded.** judge-ways/cp3.mjs counted the 114 cache items on 57 islands
  over 39 levels. After explore, 0 were left in the base and 0 in the prototype. bellwater.js lights a 5x5
  patch round each cache, so explore sees it from the bank.
- `node seal-probe.mjs ../base 20 200`: 34 of 320 sealed, 34 soft-locked. On v2/min: 0 of 320 (judge-ways/seal-*.json).
- seal-one.mjs: base sealed at turn 184 and still sealed after 500 dry turns; v2/min never sealed.
- hemmed.mjs: base still hemmed after a turn; v2/min free after one turn.
- `node tools/sim.mjs --seed sim-284 --verbose`: boxedFight=1 on the base, absent on v2/min.
- `node dry-probe.mjs ../base 1 lit 41`: confirmed. Stuck at depth 9 (48,11) with a lit lantern, with "Explore
  can't settle" 5919 times. This is a side find (see item 3).
- `python3 v2/abcmp.py abA.json abB.json abM.json` and `pass0.json pass1.json`: the item 4 and A/B numbers are
  exactly as stated.
- `python3 ways/oil.py sweepmerge/dev-headline.json s284chk/headline.json`: the oil-signal numbers are exactly
  as stated. **JUDGE:** the same script shows dry rate by run length. At 6000-9000 turns it fell, 34.7% to
  31.4%. The rise is in the long bins (9000-12000: 35.4% to 43.0%; over 12000: 46.0% to 56.9%). So most of
  the signal is longer runs.
- Tests on v2/min: test-hints, test-touch, test-remnants (250 s) and test-waterglass pass.
  - test-playability fails 1 test: the once-a-level test, as intended.
  - test-revisit fails pack-4 on `s.swimAsked`, as intended.
  - test-botkit fails only because the copy has no roadmap.md (a copy artefact, not the change).
  - City Help tab, counted the test's way (v2/hw2.mjs): base 278, v2/min 279 (limit: under 280).

---

## 1. Canal flask loss on routes explore and travel choose — **do**

### Problem (checked against src/waterways.js)
- `swimStep` loses a flask with chance `WATER.spoil` (0.1) on each canal step, while you carry flasks and do
  not wear the drowned man's amulet (`wornWith('swimmer')`).
- `stepAlongAskSwim` asks once a level. `s.swimAsked[depth]` is set when the question is asked, not when you
  say yes. After that, every swim on the level by explore, the sweep (src/revisit.js sets `_swimAsk =
  'Explore'`) or travel is silent, even after you declined.
- Base evidence:
  - Explore made 244 swims and asked 39 times.
  - `>` after explore made 41 swims, lost 12 flasks and asked 0 times.
  - Click-travel after a declined question: 111 swims, 0 questions.
- `pathToDryFirst` already takes a known dry way (39 of 39 for `>` once the stairs were in view).
- Explore swims to any frontier across the water once the dry ground is done.

### The change (src/waterways.js; prototype in v2/min.diff, with the JUDGE fixes below)
1. `MSG.askSwim(n, how, k)` gives the strokes and the odds:
   `The way on is through the canal. It is ${k} stroke${k === 1 ? '' : 's'}, and each has a 1 in ${Math.round(1 / WATER.spoil)} chance to cost ${n === 1 ? 'your only flask' : `one of your ${n} flasks`} of oil. ${how} again to swim.`
   The first sentence is unchanged. tools/test.mjs (lines 439 and 469) still matches `/ again to swim\.$/`.
   **JUDGE:** k is the number of canal cells on the **whole path**, not only the first leg. One canal cell is
   one `swimStep` roll.
2. Explore, the sweep and travel ask before a swim from dry ground, not once a level, and only while you
   carry flasks and no amulet. `s.swimAsked` is no longer written. Old saves carry it and nothing reads it.
   **JUDGE: the yes covers one trip, not one leg.**
   - Keep a transient `game.swimYes = { key, turn }`, not saved, with ``key = `${how}:${depth}:${endX},${endY}` ``,
     where the end is the path's last cell.
   - Asking sets it with the current `s.turn`. A path into the water goes ahead without asking when its key
     matches and `swimYes.turn === s.turn`.
   - After each `stepAlong` under `_swimAsk` whose path ends at the same cell, set `swimYes.turn = s.turn`
     (the trip goes on). When the end differs, clear it.
   - So pressing the same command again at once is the yes, and it holds while you keep following the same
     trip, leg after leg.
   - Any other action (the turn moves on without a step of this trip), a different command or a different
     destination asks afresh. So a declined question is not spent.
   - The designer's per-position key re-asked on each leg (31 of 106 questions) and understated k.
   - Fallback, if this proves fiddly: keep the prototype's key and make only the k change. Record the
     re-asks in the CHANGELOG line.
3. `pathToDryFirst`: travel is unchanged (dry if known, else the shortest way). For explore (`_swimAsk ===
   'Explore'`, which includes the sweep), when no dry frontier is left:
   - It swims only to a seen item.
   - Or, when you are in the water or on ground cut off from `lv.start`, it goes back to the mainland.
   - New `game.mainland()`: a flood fill of the seen, walkable, non-canal cells joined to `lv.start`, run only
     after the dry search fails. The generator guarantees every floor cell joins the start on foot (MODDING,
     "Water, and things that swim"). Islands are quay. So the mainland is the whole floor.
   - **JUDGE (builder check, optional):** if explore is pressed in the water with no item and no mainland
     frontier, the prototype says "Explored..." while you tread water. Prefer climbing out: when wet and
     nothing is found, path to the nearest `mainland()` cell. One line. Test it if you add it.
   - **JUDGE:** in the item set, use explore's own rule for wanted items (not ignored, not spare gear),
     rather than every seen item. Otherwise explore swims for an item you told it to leave.
     Today `wanted` is local to `exploreStep`, so either keep it on `this` for the call (for example
     `this._exploreWanted`), or AND with `isGoal` as the prototype does and accept the edge case. The
     prototype's `isGoal(...) && items.has(i)` already needs the cell to be a frontier or a wanted cell.
     The remaining gap is an ignored item lying at the edge of unseen ground.
   - The sweep's own `pathTo` (sweepStep) gets the same rule. A sweep point that can only be reached by
     swimming makes `pathTo` return null, and `sweepStep` deletes the sweep. That is acceptable.
4. `MSG.wetLeft` (" The rest lies across the water, with nothing seen there worth a swim.") is appended to
   "Explored..." and "Nothing left to explore here." by a thin `exploreStep` wrapper. The wrapper is one
   function, not a loop over one name.

Measured cost: `mainland()` and the extra `basePath` calls run only for a player with flasks on a canal level
once the dry search fails. The bot with more than one flask sets `avoidWater` and skips all of it.
Re-run `node tools/bench.mjs` anyway.

Left out, as the designer proposed: `clickMonster` in src/ui.js still swims without asking (ways/ui.diff has
the 6 lines).

### Teaching
- What's new: one clause in the access line's "And play is smoother: ..." sentence, under the round's card
  id (the round's builder bumps `WHATS_NEW_ID` once for the round). Text: "canals: explore and travel ask
  before each swim, with its strokes and the 1 in 10 chance each costs a flask, and explore no longer swims
  to bare ground".
- Hint `canal-flask` (src/data/hints.js): `when: (g, e) => e?.t === 'callout' && e.text === '-1 FLASK'`.
  This is the only place that callout is made (src/waterways.js:126); `callout()` upper-cases the text, and
  the text is already upper case. Text (121 characters, limit under 160): "The canal took a flask: any stroke
  may. Explore and travel ask before each swim. A drowned man’s amulet keeps flasks dry."
- Help, City tab: "<b>Canals</b> can be swum, slowly, each stroke risking a flask (you are asked); ..."
  - With item 2's words this needs the designer's trims: "Fifteen depths, always in this order"; "Chandlers’
    Ward: fight just inside a shop’s door;"; "burnt roots regrow."; "hover to learn it;". That gives 279 of
    under 280.
  - **JUDGE:** that leaves no room in the City tab for later rounds. Say so in the CHANGELOG line, so the
    next change to the tab knows to trim.
- **JUDGE: docs.**
  - README "Canals and glass": one sentence on the question.
  - MODDING "Water, and things that swim": `MSG.askSwim(n, how, k)`, `game.swimYes` (transient), and
    `game.mainland()`.
  - CHANGELOG: "explore and travel ask before every canal trip, naming its strokes and odds; a declined
    question is no longer spent; explore swims only for seen items or to get home; `s.swimAsked` is no
    longer written."

### Bot rule (tools/sim.mjs)
- `export const SWIM_ASK = /^The way on is through the canal\./;`.
- In the Bot constructor, wrap `game.exploreStep` and `game.travelStep` once (`swimYes` marker, as the
  `--swim` block marks `pathTo` with `swimBot`): a result that matches `SWIM_ASK` is answered by calling the
  step again at once.
- This is needed: without it, a bot with 0 or 1 flask is asked at every water entry. The base bot got past
  the once-a-level question only because the question was spent.
- The bot keeps dry while it carries more than one flask (`avoidWater`, sim.mjs:487). So it meets the question
  only with 0 or 1 flask (no question with 0), or on `--swim` (where `swimFree` skips the dry-first wrapper).
- The explore change reaches a bot with 0 or 1 flask too: it no longer swims to bare islands.
- Measured (designer, re-checked here): 200 fresh seeds, prototype (abM) against the base (abA). Wins 27 vs 28,
  dry 66 vs 66, 0 stuck, 0 errors.

### Tests (each must fail on the base)
tools/test-playability.mjs:
- Rewrite "P4: explore with flasks asks once a level..." (it fails on the prototype, as intended).
- Retitle the landmark-canal test (it still passes).
- Delete the now-meaningless `g.s.swimAsked = ...` line in the lost-flask test.

New tests:
1. Every trip asks: explore asks, yes swims. Out on the far side, the next swim explore chooses, to a
   different destination, asks again.
2. A declined question is not spent: explore asks, then `travelStep` across the water asks.
3. **JUDGE:** a trip over two water legs to one target asks once. Fixture: a target past two canals with a
   strip of floor between, and no other way. Also, waiting a turn between the question and the second press
   asks again.
4. The question names strokes and odds on the fixture's 3-wide canal. **JUDGE:** k counts the whole path:
   `/It is 3 strokes, and each has a 1 in 10 chance to cost one of your 3 flasks of oil\. Explore again to swim\.$/`.
5. Explore leaves bare ground across the water: it ends with the `wetLeft` text and never enters the water.
   With a seen item put there, it asks to swim for it.
6. From an island, explore's swim ends on `mainland()`.
7. tools/test-revisit.mjs pack-4: replace `assert.ok(g.s.swimAsked?.[depth])` with a second swim asking.
8. **JUDGE:** tools/test-touch.mjs line 575 holds the old wording as a literal. Update it to the new text, so
   the touch check still covers the real line.
9. tools/test-botkit.mjs: `SWIM_ASK` matches `MSG.askSwim` (export `MSG` or test through a returned string).
   A Bot with one flask on a canal fixture reaches the water within 20 steps.

### Save
None. `game.swimYes` lives on the game, not on `s`, so it is not saved. `s.swimAsked` stays in old saves,
unread. No SAVE_VERSION bump. Generation is untouched.

### Measure (rules set in advance)
- 200-run A/B (done, designer): 0 stuck, 0 errors, wins within 6 of 200 of the base. Passed, 27 vs 28.
- On the build, run canal-probe and travel-probe.
  - **JUDGE:** "0 silent swims" now means: every water entry from dry ground is either asked or a later leg
    of a trip asked about, with no other action between.
  - Explore's questions should fall from 106 to about 75 (a guess: 106 minus the 31 re-asks).
  - Explore's flask loss must be at most 30 (half the base's 61). The prototype gave 29; the trip rule does
    not change the routes.
- The build's 1000-run guard must PASS (8-12%, 0 stuck). Bench under 2 ms at depth 13.

Size M.

---

## 2. The Remnant corner seal — **do-small**

### Problem (reproduced)
- src/remnants.js `remnantIdle`: a member at peace beside you returns at once (`if (cheb(...) <= 1) return;`).
  An idle step may end beside you. So members gather round a resting player and freeze there.
- seal-probe: 34 of 320 hold corners or pockets sealed within 200 turns (median 61).
- With a dry lantern and no flask, every bump opens the parley (`canParley` is true when unlit), and nothing
  moved in 500 turns: a soft-lock.
- With a lit lantern above Wick, the only way out is to anger the whole people (two bumps).
- The headline bot hit it (sim-284, boxedFight=1).

### The change (src/remnants.js, as in v2/rem-min.diff, plus JUDGE)
- A member beside you stays (to talk) unless `hemmedIn()`. Then it steps at once, with no idle roll.
- No idle step ends beside you: add `cheb(x, y, p.x, p.y) > 1` to the step filter.
- New method `hemmedIn()`: all eight cells round you fail `walkableAt` (which is bounds-safe) or hold a
  `monsterAt`.
- The idle stream stays `new Rng(hashSeed(...remnant-idle:id:turn))`. Nothing is drawn from `this.rng`.
- **JUDGE:**
  - Hemmed, the member may use the cells beside the doorway cell (`hold.inner`), but **not the doorway cell
    itself**. Use `(hemmed ? (x !== ix || y !== iy) : cheb(x, y, ix, iy) > 1)`. The hold is a dead end: a
    member parked on its one doorway cell blocks the way out until its next idle step (chance 0.15 a turn).
  - When it steps aside, log one dim line, REMNANT_TEXT.makeRoom(name): "The {name} steps back to let you by."
    Push the move fx with `room: true`, so the move is explained and a hint can key on it.

### Teaching
- What's new (the chronicle line's Remnants clause): "and at peace they never crowd round you: one makes room
  if you are hemmed in."
- Help, City tab: "<b>Remnants</b> trade for oil at Wick or darker, and never pen you in." (counted in the 279
  words.)
- **JUDGE: a hint, not a waiver.** The standing rule asks for a once-only hint, and the log line gives it an
  event.
  - `{ id: 'remnant-room', when: (g, e) => e?.t === 'move' && e.room === true, text: 'One of the Remnants
    stepped back to let you by: at peace, they never pen you in.' }` (about 80 characters).
  - Check it against test-touch's hint scan (no key words).
  - The hint is rare by design. It costs nothing, and it removes the ask-user item.

### Bot
- The bot ignores it: it never trades and treats members as walls.
- Keep `Bot.boxedIn` (BOXED_WAIT = 100) as a fallback. It also covers sim-277 (hunters behind members) and
  seals made another way.
- **JUDGE:** the guard's boxedFight was 1 in 1000 on the base. Expect 0. A nonzero count is a lead to look
  at, not a failure.

### Tests (tools/test-remnants.mjs; each fails on the base)
1. Rest 300 turns at seal-0's corner (16,20), depth 5: never hemmed (base: sealed at turn 184).
2. Three members round (16,20), one `wait()`: no longer hemmed. The member that moved is not beside you and
   not on `hold.inner` (JUDGE).
3. 500 turns standing in a hold: no member's own idle step ends beside you. Track it per turn, and leave out
   `remnantWalkHome` moves.
4. Dry lantern, no flask, the same corner after resting: a step out succeeds. This is item 3's regression test.
5. **JUDGE:** the make-room line is logged once per step aside, and the `remnant-room` hint fires on it.

### Save
None. No SAVE_VERSION bump. Generation is untouched. Members' later positions differ from the base for the
same seed (the step filter), which is play, not generation.

### Measure (rules set in advance)
- seal-probe on the build: 0 of 320 sealed. hemmed.mjs: free within one turn.
- **JUDGE (moved here from item 3):** `node dry-probe.mjs <build> 60 dry`: 0 stuck.
- The guard: 0 stuck.

Size S.

---

## 3. Other dry-lantern soft-locks — **JUDGE: drop (folded into item 2)**

The investigation is sound as far as it goes, and it found nothing else to build.
- dry-probe: 60 runs, depths 1-14, the engine's own explore and travel with 0 oil and no flask. 840 levels, 0
  stuck. Not re-run by the judge; the lit control was re-run and matched.
- The reading table checks out against the code (`canParley`, `dryRefusal`, umbral ground, the Dawn Road,
  roots, ink, canals).

**JUDGE:** the probe has limits. Say them, so "0 stuck" is not read as more than it is:
- It removes hostile monsters.
- `fix()` clears every pending choice.
- It never rests, never visits town and never takes the Dawn Road.

So it covers the map and the paths, not dialogs. Item 2's test 4 is the regression test, and the dry-probe
re-run is in item 2's measure. Nothing ships under this id.

**Side find (outside this area, for the orchestrator):** seed dry-41, depth 9, (48,11), a Wickworks lamp-kiln
room. Explore returns "Explore can't settle on a way on from here" 5919 times with a lit lantern, monsters
removed and the stairs not reached.
- Reproduce from ways/: `node dry-probe.mjs ../base 1 lit 41` (about 2 minutes).
- The safety net works as designed and tells the player to pick a way, so it is not a soft-lock.
- But an A-B-A-B with nothing in the way is an explore bug worth its own look.

---

## 4. The oil signal — **JUDGE: ask-user** (recommended answer: no bot change; record the finding)

### Finding (all reproduced)
- 1000 paired headlines: dry at least once went 248 to 316 (sign test p < 0.001). Oil-starved deaths went 71
  to 95 (p about 0.07). Turns went 7058 to 8070.
- At the same deepest depth, the dry rate predicts 268, so about 20 of the 68 extra dry runs come from runs
  reaching deeper. At the same run length (6000-9000 turns) the dry rate fell (34.7 to 31.4%). The rise is in
  the long runs.
- About a quarter of the rise is the bot sweeping restocked levels above its deepest on its walk back down
  from town. Those levels took 6.2-7.6% of turns and oil.
- With a pass-through rule:
  - Fresh 200 seeds: dry 66 to 58, paired 12 vs 4, p = 0.077. Wins 28 to 25.
  - Pooled over 400 runs: dry 29 vs 7 discordant, p = 0.0003. Wins 48 to 44.
- The kilns' oil went up (150 to 190). The economy is not short at a given depth.

### Why this is the user's call, not a builder's
- **The dry line is information only.** balance-guard prints it and it fails nothing. The rule makes that
  line look better by changing how the headline bot plays, and the headline bot is the yardstick for the band
  the guard does enforce.
- **"A human going back down presses >" is a guess.** Nobody has measured it. The user decided that revisits
  restock. A player walking back down past restocked levels may well press `x` for the newcomers and items,
  and the sweep exists to serve that player. The user also decided the headline bot "plays normally". Which
  of the two is normal is a taste call.
- **It costs the band margin.**
  - The pooled 400 runs point to about -1.0 point (not significant), so the 9.3% headline would land near
    8.3%.
  - The 1000-run guard's 95% interval is about ±1.8 points, so a real 8.3% fails the 8% floor on noise a
    good share of the time. That is a guess, roughly one run in three.
  - Each guard run takes about 80-95 minutes at `--jobs 2` on this machine (extrapolated from 15-19 minutes
    per 200 runs).
  - Even a PASS at 8.x% leaves every later round with no room to move down.
- The plan's measure rule was set in advance and was applied honestly (dry -8 against a needed -5; wins -3
  against an allowed -3). But it passed on the edge of its wins limit, and the rule does not weigh the band
  margin.

### Question for the user (one line)
"The bot now sweeps restocked levels on its way back down from town, which accounts for about a quarter of
the rise in 'ran dry' runs. Should the headline bot instead go straight to the stairs on levels it has
already passed? That would cost about 1 point of headline wins, so 9.3% would become about 8.3%, near the
8% floor. Recommended: no; keep the bot as it is and note the finding."

### If the answer is no (the default)
- No code change.
- Put a paragraph in the roadmap's sim notes, or the README bot section, saying that the guard's oil line
  rose with the sweep: mostly longer, deeper runs, and about a quarter the bot sweeping restocked levels on
  its way back down.
- CHANGELOG: none needed (no change).

### If the answer is yes (the designer's change, with JUDGE fixes)
- tools/sim.mjs `Bot.explore`: `const passing = stairsKnown && g.s.depth > 0 && g.s.depth <
  (g.s.stats.deepest || 0) && !this.grindTrip;`, and the guard becomes
  `if (!(lowOil && stairsKnown) && !passing)`. All of these names exist (sim.mjs:1717-1719, game.js:452).
- Count `passThrough` levels in REVISIT_NOTES.
- **JUDGE:** what was measured (ways/exp, `SIM_PASS=1`) had no `g.s.depth > 0` and no `!this.grindTrip`.
  The `grindTrip` branch returns earlier, and the headline does not grind. These two terms are not measured;
  the guard re-measures anyway.
- README bot section and CHANGELOG, as the designer wrote them.
- Test (tools/test-botkit.mjs): a Bot on a restocked level above its deepest, with the stairs known, steps
  toward the stairs.
- Measure, rules set in advance:
  - The 1000-run guard PASSES (8-12%) with 0 stuck.
  - **JUDGE:** the veteran budget must also be re-measured: `node tools/sim.mjs 1000 --calling all --band
    --jobs 2` (the `--band` A/B; roadmap line 12). The result must be at most +2.
  - If the win rate is below 8%, drop the rule.

Size S.
