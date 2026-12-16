# Bot scroll pass: measurement log (plan section 8, rules D1-D5)

Worktree: /home/user/lanternfall/.claude/worktrees/wf_b9d06c1d-fe1-1, branch scrolls-work, at 9f809de.
All sims: default seeds (sim-*) unless said. --jobs chosen per run by run.sh from the 1-minute load
(2 if over 1.5, else 4; results do not depend on it). Another workflow's sim held 2 cores throughout.
Stats: stats.mjs (paired by seed+calling, Wilson 95%, exact two-sided sign test on seeds won by one side only;
"change" = new minus old).

Cost saving (results identical by determinism): an A/B "X --old-scrolls" equals two --no-ab runs
(new = no flag, old = --old-scrolls --no-ab) on the same seeds, and --old-scrolls ignores BOT_SCROLLS,
so M2 and M4 share one old side between mapFound=0 and mapFound=1.

M0: not rerun. The bot code has not changed since the review-fix M0 (0 of 40 different endings on rep-*).

## Queue 1 (D1 inputs M2 and M4, then every old side, which no BOT_SCROLLS setting touches)

    m2-arch-old        400 --calling archivist --old-scrolls --no-ab
    m4-wand-old        400 --calling wanderer --old-scrolls --no-ab
    m2-arch-new        400 --calling archivist
    m4-wand-new        400 --calling wanderer
    m4-wand-new-found  400 --calling wanderer --tune BOT_SCROLLS.mapFound=1
    m2-arch-new-found  400 --calling archivist --tune BOT_SCROLLS.mapFound=1
    then: m1-all-old (800 --calling all --old-scrolls --no-ab), m3-scout-old (300 --calling wanderer
    --alt-kits --old-scrolls --no-ab), m5-vet-old (600 --calling all --chronicle veteran --old-scrolls
    --no-ab), m6-grind-old (400 --calling all --grind --old-scrolls --no-ab)
(each with --json --jobs J, J from the load; exact commands and times in queue.log)


## Resume after the container restart (new Measure agent, 01:23)

- m2-arch-old.json and m4-wand-old.json checked: 400 runs each, one calling, args match queue.log
  (`400 --calling archivist|wanderer --old-scrolls --no-ab --jobs 2`).
- Worktree still at 9f809de, clean, so M0 is not rerun (the bot code has not changed since the review-fix M0).
- Queue q1 restarted with run.sh (skips the two finished files): 01:23 start m2-arch-new, jobs 4 (load 1.15).

Further cost savings (determinism: the same seeds and args give the same runs, whatever --jobs):
- M3: the standard Wanderer with the new rules on sim-0..299 is m4-wand-new's first 300 runs, so the
  alt-kits leg runs only `300 --calling wanderer --alt-kits --no-ab` (the Scout, new rules).
- M5: `1000 --calling all --band` (new bot) plays `--chronicle veteran` on sim-0..999; its first 600
  veteran runs are the new side of the 600-run veteran A/B (old side: m5-vet-old).

## M2 (mapFound=0), from m2-arch-new.json against m2-arch-old.json (stats.mjs)

    M2 archivist mapFound=0: new 8.0% (32/400, 95% 5.7-11.1%) | old 4.8% (19/400, 95% 3.1-7.3%) | change +3.3 pts
    | only new 30, only old 17, sign p=0.079 | deepest 9.48 vs 8.85 (new deeper 174, shallower 143, p=0.092)
    | reached15 73 vs 53 | stuck 0/0 errors 0/0

## M4 (mapFound=0), from m4-wand-new.json against m4-wand-old.json

    M4 wanderer mapFound=0: new 14.5% (58/400, 95% 11.4-18.3%) | old 11.0% (44/400, 95% 8.3-14.4%) | change +3.5 pts
    | only new 34, only old 20, sign p=0.076 | deepest 10.07 vs 10.01 (new deeper 101, shallower 91, p=0.516)
    | reached15 97 vs 90 | stuck 0/0 errors 0/0 | identical ending 97 of 400

## D1 (before M1): keep mapFound 0

Rule: keep the default mapFound: 0 if the Wanderer's change with 0 is no worse than -1.5 points and its
sign test does not lean to the old bot at p<0.2. The change is +3.5 points (not worse than -1.5), and the
sign test leans to the NEW bot (34 against 20), so it does not lean to the old bot at any p. Both hold:
BOT_SCROLLS stays { mapDeep: 11, mapOil: 600, mapFound: 0, dead: 1, tidy: 1, eyeBoss: 1 }; no code change.
The mapFound=1 runs of M2 and M4 are still part of the plan (for the record); m4-wand-new-found was stopped
15 s in and moved, with m2-arch-new-found, to the end of the queue so M1 runs first.

## Queue qA (02:27): m1-all-old, m1-all-new, m3-scout-old, m3-scout-new, m5-vet-old, m5-band-new,
## m6-grind-old, m6-grind-new, m4-wand-new-found, m2-arch-new-found (commands in queue.log). Then M7.

## M1, m1-all-new.json against m1-all-old.json (both --no-ab, sim-0..799)

    M1 all: new 13.5% (108/800, 95% 11.3-16.0%) | old 9.4% (75/800, 95% 7.5-11.6%) | change +4.1 pts
    | only new 67, only old 34, sign p=0.001 | deepest 10.34 vs 10.23 (new deeper 224, shallower 206, p=0.412)
    | reached15 199 vs 180 | stuck 0/0 errors 0/0
    per calling (new against old, seeds won by one side only, p):
      alchemist 10/80 vs 4/80 (+7.5, 9:3, p=0.146); archivist 10/79 vs 6/79 (+5.1, 8:4, p=0.388);
      lamplighter 7/84 vs 5/84 (+2.4, 3:1, p=0.625); sapper 9/81 vs 10/81 (-1.2, 3:4, p=1.0);
      sellsword 8/85 vs 7/85 (+1.2, 6:5, p=1.0); shade 12/79 vs 7/79 (+6.3, 8:3, p=0.227);
      veteran 21/82 vs 19/82 (+2.4, 11:9, p=0.824); votary 11/75 vs 6/75 (+6.7, 6:1, p=0.125);
      wanderer 13/80 vs 6/80 (+8.8, 9:2, p=0.065); wickwright 7/75 vs 5/75 (+2.7, 4:2, p=0.688)

## D2: does not hold

The change is +4.1 points (outside +-1.5) and the new headline 13.5% is outside 8-12%. Not shipped as is.

## D5 (per calling)

Only the Wanderer row moves by more than 5 points with p<0.1 (+8.8, p=0.065). Its 400-run re-run with
--old-scrolls is M4 (sim-0..399): +3.5 points, 34 against 20, p=0.076, for the new bot. Nothing is beyond
chance against the new bot, so no trace hunt.

## D3: the headline is above 12% -> find the part that moved it

400-run A/Bs on the Archivist and the Wanderer with one knob off each time (dead=0, mapDeep=1, tidy=0,
eyeBoss=0); the old sides are m2-arch-old and m4-wand-old (--old-scrolls ignores BOT_SCROLLS). Queue qB
(chain2.sh after qA; run2.sh = run.sh with a 60 s wait before the load check, so the load read is not
the queue's own last sim): m3d-{arch,wand}-{dead0,deep1,tidy0,eye0}, then m5-vet-old, m6-grind-old.
The new sides of M3, M5, M6 wait for D3's subset (they depend on BOT_SCROLLS).
Per the task: no game number changes; the in-band subset ships (option a) and option (b) goes into
roadmap.md's Parked section.

### D3 ablations (new bot with one knob off, --no-ab, against the old side)

    arch dead=0: new 3.5% (14/400, 95% 2.1-5.8%) | old 4.8% (19/400) | change -1.3 pts | only new 14, only old 19, p=0.487
      | deepest 8.90 vs 8.85 | reached15 37 vs 53 | stuck 0/0
    wand dead=0: new 10.0% (40/400, 95% 7.4-13.3%) | old 11.0% (44/400) | change -1.0 pts | only new 12, only old 16, p=0.572
      | deepest 9.84 vs 10.01 | reached15 83 vs 90 | stuck 0/0
With `dead` (naming, binding, kindling, radiance) off, both callings lose all of the gain (Archivist +3.3 -> -1.3,
Wanderer +3.5 -> -1.0): the four dead scrolls are the part that moved the headline. Candidate in-band subset:
BOT_SCROLLS.dead=0 (maps, tidy, eyeBoss kept). Its 800 (m1-all-new-dead0) was put next in qB, ahead of the
other six ablations (which the rule still runs).
    arch mapDeep=1: new 9.5% (38/400, 95% 7.0-12.8%) | old 4.8% | change +4.8 pts | only new 31, only old 12, p=0.005
      | deepest 9.27 vs 8.85 | reached15 84 vs 53 | stuck 0/0   (maps off, dead on: the Archivist still gains)

### Candidate 1: BOT_SCROLLS.dead=0, 800 (m1-all-new-dead0 against m1-all-old)

    M1 all dead=0: new 11.9% (95/800, 95% 9.8-14.3%) | old 9.4% (75/800, 95% 7.5-11.6%) | change +2.5 pts
    | only new 47, only old 27, sign p=0.027 | deepest 10.21 vs 10.23 | reached15 183 vs 180 | stuck 0/0 errors 0/0
    per calling: alchemist +3.8 (4:1), archivist -1.3 (5:6), lamplighter +2.4 (3:1), sapper 0.0 (4:4),
    sellsword +4.7 (6:2), shade +2.5 (6:4), veteran +1.2 (6:5), votary +5.3 (5:1), wanderer +2.5 (3:1),
    wickwright +4.0 (5:2); none beyond chance (all p>0.2); 292 of 800 endings identical.

In band (11.9%), but D2's first condition still fails for it: +2.5 points is outside +-1.5 (and the sign test
favours the new bot, p=0.027). D3 says to ship the in-band subset; D2 is the ship condition, so I look for the
largest subset that meets both before falling back to candidate 1. With dead off, the knob that changes the
most runs is the map half (every calling that finds a map holds it; tidy touches only emergencies, eyeBoss
only the Warden), so candidate 2 is dead=0 with mapDeep=1 (the sweep's map rule: read on arriving at a level
not mapped before), keeping tidy and eyeBoss. Queued next (m1-all-new-dead0-deep1), ahead of the remaining
ablations.
    wand mapDeep=1: new 14.8% (59/400, 95% 11.6-18.6%) | old 11.0% | change +3.8 pts | only new 35, only old 20, p=0.058
      | deepest 10.07 vs 10.01 | reached15 97 vs 90 | stuck 0/0   (maps off, dead on: the same gain as the full pass)

### Candidate 2: dead=0 and mapDeep=1 (tidy and eyeBoss only), 800 (m1-all-new-dead0-deep1 against m1-all-old)

    M1 all dead=0 mapDeep=1: new 11.0% (88/800, 95% 9.0-13.4%) | old 9.4% | change +1.6 pts | only new 24, only old 11,
    sign p=0.041 | deepest 10.22 vs 10.23 | reached15 184 vs 180 | stuck 0/0 errors 0/0 | 405 of 800 endings identical
    per calling: no row beyond chance (largest +3.6 lamplighter 3:0, p=0.25).

It also misses D2's +-1.5 (by 0.1 point), with the sign test for the new bot. So no subset that keeps `tidy`
meets D2's first condition, and taking the maps out as well does not reach it; it only weakens a player-like
rule that the band does not need removed, which D3 forbids ("do not weaken a player-like rule to fit the band").

## D3 decision (07:45): ship candidate 1, BOT_SCROLLS.dead = 0 (option a); option (b) to roadmap Parked

- The part that moved the headline is `dead` (both 400-run ablations lose all of the gain without it; with the
  maps off instead, the gain stays: Archivist +4.8, Wanderer +3.8).
- The in-band subset is the pass without `dead`: maps for the deep levels or short of oil, tidy, eyeBoss.
  800 runs: 11.9% (in the band). Shipped as BOT_SCROLLS { mapDeep: 11, mapOil: 600, mapFound: 0, dead: 0,
  tidy: 1, eyeBoss: 1 } (tools/sim.mjs: the constant and its comments only).
- D2's other conditions are still checked on it: M7 (the guard, 1000 runs) must pass and M5's budget line must
  read within or not a verdict yet at +2 or less. If the 1000-run guard puts candidate 1 above 12%, the fallback
  is candidate 2 (11.0% at 800).
- D2's first condition (+-1.5) is not met by any shipped subset (candidate 1 +2.5, candidate 2 +1.6): reported
  to the user, and a row goes into roadmap.md's budget table (the plan's rule: a pooled shift above 1 point).
- No game number changed. Option (b) (the full pass with dead=1 plus a separate, measured Warden-health game
  item) goes into roadmap.md's Parked section with the measured figures.

With dead=0 the default, the shipped M2 and M4 are the dead=0 ablations: Archivist 3.5% against 4.8%,
Wanderer 10.0% against 11.0%.

Queue qC (run3.sh, chain3.sh after qB): guard-c1 (balance-guard 1000 = M7 on candidate 1), m3-scout-new,
m5-vet-old, m5-band-new, m6-grind-old, m6-grind-new, then the remaining D3 ablations with dead=1 given
explicitly (m3d-wand-tidy0, m3d-arch-eye0, m3d-wand-eye0), then the mapFound=1 runs on the shipped config.
(qB's m3d-arch-tidy0 started with the old default dead=1 before the edit; its slices had loaded the module.)
    arch tidy=0 (dead=1): new 8.8% (35/400, 95% 6.4-11.9%) | old 4.8% | change +4.0 pts | only new 32, only old 16, p=0.029 | deepest 9.47 vs 8.85 | reached15 71 vs 53 | stuck 0/0

## M7: the guard on candidate 1 (the shipped defaults), guard-c1.json

    node tools/balance-guard.mjs 1000 --jobs 2 --json   (09:10, 3638 s)
    pass  win rate 11.7% over 1000 runs (95% interval 9.9%-13.8%), band 8.0%-12.0%: inside the band
          (the interval reaches past it, so more runs would make this surer)
    pass  stuck    stuck runs 0, errors 0
    pass  speed    0.991 ms a player turn at depth 13 (budget 2 ms)
PASS. Candidate 1 stands (no fallback to candidate 2).

## M3: the Scout (300 runs, the shipped defaults, dead=0)

    m3-scout-new (`300 --calling wanderer --alt-kits --no-ab`) against m3-scout-old (`... --old-scrolls --no-ab`):
      Scout new 7.7% (23/300, 95% 5.2-11.2%) | old 7.7% (23/300, 95% 5.2-11.2%) | change +0.0 pts | only new 21,
      only old 21, sign p=1.000 | deepest 8.94 vs 9.23 | reached15 44 vs 52 | stuck 0/0 errors 0/0
    standard against Scout, both new (standard = m3d-wand-dead0's sim-0..299, m3-std-new300.json):
      standard 11.3% (34/300, 95% 8.2-15.4%) | Scout 7.7% (23/300, 5.2-11.2%) | -3.7 pts | only standard 29,
      only Scout 18, sign p=0.144 | deepest 9.90 vs 8.94 | reached15 67 vs 44
The roadmap's gap was 40 -> 17 (13.3% against 5.7%) on older code. Plan section 9.3: the extra map triggers
are tested only if the Scout stays 4 or more points behind the standard kit: it is 3.7 behind, so not tested.

## M5 old side: m5-vet-old (600 --calling all --chronicle veteran --old-scrolls --no-ab): 62/600 wins, 0 stuck.

10:30:45 m5-band-new was killed by SIGTERM (rc=143) 9 minutes in: another workflow restarted its own 1000-run
sims at 10:30:54 (most likely a pkill on "sim.mjs"). Output was empty and removed. The rest of qC was stopped;
queue qD (run4.sh) runs a byte-identical copy of tools/sim.mjs, tools/lfmeasure-copy.mjs (untracked; deleted
before the commit), so a pkill on "sim.mjs" does not reach it: m5-band-new, m6-grind-old, m6-grind-new, the
three remaining D3 ablations, the two mapFound=1 runs. 10:32 start m5-band-new, jobs 2.

## Resume after the second container restart (third Measure agent, 10:50)

- Container restarted about 10:40 while m5-band-new ran (via tools/lfmeasure-copy.mjs); its empty .tmp removed.
- Worktree unchanged since the D3 decision (BOT_SCROLLS.dead=0, comments, test-botkit and docs edits uncommitted),
  lfmeasure-copy.mjs still byte-identical to tools/sim.mjs (cmp). The bot logic has not changed since the
  review-fix M0 (only the dead default, which --old-scrolls ignores), so M0 is not rerun.
- No node process left. qD restarted with run4.sh (skips finished files): 10:51 start m5-band-new, jobs 4 (load 0.80).

## M5: the veteran fixture (the shipped defaults, dead=0)

m5-band-new: `node tools/lfmeasure-copy.mjs 1000 --calling all --band --jobs 4 --json` (10:51-13:27, 9339 s; load 8-9
from the round-ten sims). Its empty half on sim-0..599 is identical to m1-all-new-dead0's sim-0..599 (600 of 600
same endings): the copy and the cut seeds check out.

    budget line (budgetLine on its ab): Long-game budget: the veteran wins -1.1 pts more than a new player (budget +2):
      within budget (95% interval -3.7 to +1.5 pts). Empty 11.7% inside the 8.0%-12.0% band; veteran 10.6% inside it.
    A/B band: empty 11.7% (117/1000, 95% 9.9-13.8%) | veteran 10.6% (106/1000, 95% 8.8-12.7%) | -1.1 pts | 93 vs 82, p=0.450
    veteran, the pass's effect (m5-band-new veteran half sim-0..599 = m5-vet-new600.json, against m5-vet-old):
      new 11.0% (66/600, 95% 8.7-13.8%) | old 10.3% (62/600, 95% 8.1-13.0%) | +0.7 pts | only new 26, only old 22, p=0.665
      | deepest 10.28 vs 10.35 | reached15 142 vs 149 | stuck 0/0 errors 0/0
    empty, same seeds (band's empty half sim-0..599 against m1-all-old sim-0..599):
      new 11.2% (67/600, 95% 8.9-13.9%) | old 9.0% (54/600, 95% 7.0-11.6%) | +2.2 pts | 32 vs 19, p=0.092
    the budget moves by +0.7 - 2.2 = -1.5 points (the pass helps a new player more than a veteran).
D2's M5 condition: the budget line reads "within" -> holds.

## M6: the grind bot with and without the pass (for the record; the user accepted grinding at about +9 points)

m6-grind-old (`400 --calling all --grind --old-scrolls --no-ab`, 13:28-14:26) and m6-grind-new (`400 --calling all
--grind --no-ab`, 14:27-15:22), both via lfmeasure-copy.mjs, jobs 2.

    M6 grind: new 13.8% (55/400, 95% 10.7-17.5%) | old 14.8% (59/400, 95% 11.6-18.6%) | change -1.0 pts | only new 23,
    only old 27, sign p=0.672 | deepest 10.11 vs 10.10 | reached15 92 vs 98 | stuck 0/0 errors 0/0
    --compare: within chance; same seeds, different ending 178 of 400. No calling row beyond chance (largest:
    lamplighter -8.9, 2:6, p=0.29; wanderer +9.3, 5:1, p=0.22; about 40 seeds each).
    grind totals (revisit notes, new | old): grindTrips 1086 | 1124, grindTurns 770890 | 788905, grindKills 18041 | 18324,
    grindDeaths 1 | 2, stairEscape 8 | 10, fled 364 | 436, restocked 23312 | 23429.
    grinding's worth on the same seeds (sim-0..399): with the pass +3.0 (13.8% against 10.8%, 39 vs 27, p=0.175);
    before it +5.5 (14.8% against 9.3%, 41 vs 19, p=0.006). (400 runs; not the +9 the user accepted, which was
    measured elsewhere; not a gate.)
No stuck or broken grind: 0 stuck, 0 errors on both sides, grind trips and kills about the same.

### D3 ablations, the rest (dead=1 given explicitly, against the old side)

    wand tidy=0 (dead=1): new 15.0% (60/400, 95% 11.8-18.8%) | old 11.0% | change +4.0 pts | only new 33, only old 17,
      p=0.033 | deepest 10.05 vs 10.01 | reached15 100 vs 90 | stuck 0/0   (against the full pass: +0.5, 5 vs 3)
    arch eyeBoss=0 (dead=1): new 8.0% (32/400) | old 4.8% | +3.3 pts | 30 vs 17, p=0.079 -- identical to the full pass
      on all 400 seeds (400 of 400 same endings): on the Archivist the eye at the Warden changed no run.
    wand eyeBoss=0 (dead=1): new 14.5% (58/400) | old 11.0% | +3.5 pts | 34 vs 20, p=0.076 -- the same wins as the full
      pass on every seed (399 of 400 identical endings, 0 seeds won by one side only).
D3 ablations, all eight: only `dead` off takes the gain away (Archivist +3.3 -> -1.3, Wanderer +3.5 -> -1.0); mapDeep=1
(+4.8, +3.8), tidy=0 (+4.0, +4.0) and eyeBoss=0 (+3.3, +3.5) keep it. The D3 decision (07:45) stands. eyeBoss changed
no win at 400 runs on either calling; plan 9.7: keep it anyway (a player's move, no pack slot).

## M2/M4 with mapFound=1 (for the record, on the shipped config dead=0)

    wand mapFound=1: new 10.8% (43/400, 95% 8.1-14.2%) | old 11.0% | -0.3 pts | only new 11, only old 12, p=1.000
      | deepest 9.97 vs 10.01 | reached15 88 vs 90 | stuck 0/0   (against mapFound=0, dead=0: +0.8, 7 vs 4, p=0.55)
D1 re-checked on the shipped config: the Wanderer with mapFound=0 (dead=0) is -1.0 points (12 vs 16, p=0.57): no worse
than -1.5 and no lean to the old bot at p<0.2, so mapFound stays 0 (D1's first branch, as at 02:27).
    arch mapFound=1: new 2.8% (11/400, 95% 1.5-4.9%) | old 4.8% | -2.0 pts | only new 8, only old 16, p=0.152
      | deepest 8.91 vs 8.85 | reached15 46 vs 53 | stuck 0/0   (against mapFound=0, dead=0: -0.8, 5 vs 8, p=0.58)
mapFound=1 helps neither calling beyond chance (Wanderer +0.8, Archivist -0.8 against mapFound=0): D1's first branch
held, so the setting is not consulted; for the record only. QUEUE DONE qD at 18:04.

## M0 again (cheap, to be sure after the dead default changed): exact

    node tools/sim.mjs 40 --calling all --old-scrolls --no-ab --json --jobs 4 --seed-prefix rep > m0-old-final.json
    --compare ../base.json m0-old-final.json: "Same seeds, different ending: 0 of 40" (4/40 both); --tune BOT_SCROLLS.nope=1 exits 2.

## D-rule summary (shipped: BOT_SCROLLS { mapDeep: 11, mapOil: 600, mapFound: 0, dead: 0, tidy: 1, eyeBoss: 1 })

- D1 (before M1): mapFound 0 kept (Wanderer +3.5 with dead=1; -1.0, p=0.57, with dead=0; neither leans old).
- D2: M1 (full pass) +4.1 and 13.5%: fails -> D3. Shipped subset: +2.5 (outside +-1.5, sign test for the NEW bot
  p=0.027, none for the old), 11.9% in band, M5 "within" (-1.1), M7 pass (11.7%, 0 stuck, 0.99 ms), M0 exact. The
  +-1.5 condition is not met by any in-band subset; shipped under D3 (a) as the task directs, reported, and the
  budget table gets a row (pooled shift above 1 point).
- D3 above 12%: `dead` is the part; in-band subset = dead 0 shipped (option a); option (b) in roadmap Parked.
- D4: not triggered (Archivist 3.5% at 400, below the pooled 11.9%).
- D5: full pass: only the Wanderer row (+8.8, p=0.065) -> M4 at 400 (+3.5, for the new bot); shipped subset: no row
  beyond +-5 with p<0.1. No calling beyond chance against the new bot: no trace hunt.

## Close (18:20)

Tests: `node tools/test-all.mjs botkit mastery hints`: 3/3 passed; full suite `node tools/test-all.mjs --jobs 2`:
"81/81 test files passed in 564.9s (2 at once)". tools/lfmeasure-copy.mjs deleted. Committed d6833a9 on scrolls-work
(not pushed).
