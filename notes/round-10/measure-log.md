# Round ten Measure log

Worktree: /home/user/lanternfall/.claude/worktrees/wf_992df876-ceb-1 (branch r10-work, head 9034d13 at start).
Base: /tmp/claude-0/s/159947114261/scratchpad/r10/base (2b42edb, read-only).
Ladder: plan-fight-judged.md "Balance, together", with the orchestrator's additions (base re-run here and used for pairing; run B on the full branch; --band N=1000, the N of the roadmap's +1.1 veteran figure, roadmap.md line 562).

## Setup (07:11-07:13)
- `uptime`: load 4.5-5.3 on 4 cores; another workflow runs a 2-process sim. Sims here run one at a time with --jobs 2.
- Base: `cd r10/base && nohup timeout 10800 node tools/sim.mjs 1000 --calling all --jobs 2 --json > m/base.json` (PID 2957), started 07:11:58.
- Run A worktree: `git worktree add --detach m/runA 2b42edb`; `git diff 7ed122e~1 7ed122e -- src/data/monsters.js > m/4a.diff`; `git apply` in runA. Only src/data/monsters.js differs (SMALL_BAND, escortAt {3,4}). No later branch commit touches monsters.js or legends.js. Never committed there.
- chainA.sh waits for PID 2957, then runs A: `node tools/sim.mjs 1000 --calling all --jobs 2 --json > m/runA.json` in m/runA.
- --band N: the roadmap's +1.1 veteran figure (roadmap.md, "Veteran within the long-game budget") used 1000 runs, so --band uses 1000.
- --band's empty half runs with `--chronicle empty`, and a plain run has no Chronicle (sim.mjs startChron returns undefined), so the two can differ: run B is the plain 1000-run headline (gates, pairing) plus a separate `--band` 1000 (veteran budget).
- Hazard = deaths on depth k / runs whose deepest >= k (an.mjs); it reproduces the judge's s284chk figures exactly (1.5/3.8/4.3/6.3/3.4/5.2/3.9/4.7%, Grisk 5/15/5).
## Base (done 08:15, 3834 s)
- 92/1000 = 9.2% (95% 7.6-11.2%), 0 stuck, 0 errors. Hazards d1-8 1.5/3.8/4.3/6.3/3.4/5.2/3.9/4.7%. Grisk kills d3/d4/d5 5/15/5. Shamblers 47, hounds 48, deep ogres 56. Lamps/run 2.162; dry at least once 316; oil-starved deaths 96.
- Sanity check against s284chk/headline.json (93/1000, --jobs 4): 1 seed of 1000 differs in any field, sim-219 (a shade: won on turn 13783 there, died to a gloom shade on depth 15 at turn 15986 here; the two agree up to depth 14's arrival). Paired: only s284chk 1, only base 0. Every later run is paired with base.json.
- Run A started by chainA.sh at 08:15:59.
- s284chk/headline.json was made on 4a152ae (s284chk/snap.rev), an ancestor of 2b42edb; the fixes9 merge between them changes 18 files under src/ and tools/sim.mjs, which explains the one seed that differs.
- 08:20: run B worktree `git worktree add --detach m/runB 9034d13` (r10-work's head: all three batches, INV_MAX 22, 1b, 4a). chainB.sh waits for chainA, then runs `node tools/sim.mjs 1000 --calling all --jobs 2 --json > m/runB.json` and `node tools/sim.mjs 1000 --calling all --band --jobs 2 --json > m/runB-band.json` there. Started early so no time is lost; if run A drops item 4a, B is void and re-run without it.
## Run A: base + item 4a only (done 09:17, 3677 s)
- `node tools/sim.mjs 1000 --calling all --jobs 2 --json` in m/runA: 105/1000 = 10.5% (95% 8.7-12.6%), 0 stuck, 0 errors.
- Hazards d1-8 1.5/3.8/4.3/**4.6**/3.0/4.3/5.4/3.9% (depth 4: 42/907, from 57/907). Grisk's kills d3/d4/d5 5/**12**/5 (from 5/15/5).
- Shamblers 42, hounds 48, deep ogres 71. Lamps/run 2.164; dry at least once 312; oil-starved deaths 96.
- Paired against base: +1.3 pts (paired 95% 0.0 to +2.6), only base 14, only A 27, sign test p=0.060; 320 runs differ in some field.
- **Decision (ladder step 1):** item 4 is kept only if A is in 8-12% (yes), the depth-4 hazard is under 5.5% (yes, 4.6%), Grisk's depth-4 kills are under 10 (**no: 12**), and 0 stuck, 0 errors (yes). One gate fails, so "Otherwise item 4 is dropped": item 4a is dropped.
- 09:18: killed the B run that had started with 4a (chainB.sh 7834 and its sim, PIDs 9276/9277/9284/9290: my own processes). On the branch: `git checkout 2b42edb -- src/data/monsters.js tools/test-balance.mjs` (4a's code and test are the only changes to those files on the branch). In m/runB the same; `diff -r src` and tools/sim.mjs between m/runB and the branch worktree: identical.
- 09:19: run B (items 1 + 1b, all of the canal, Remnant and phone batches, no 4a) restarted by chainB.sh: plain 1000 then `--band` 1000.
## Run B: r10-work without 4a (INV_MAX 22, 1b, the canal, Remnant and phone batches) (done 10:30, 4343 s)
- `node tools/sim.mjs 1000 --calling all --jobs 2 --json` in m/runB: **149/1000 = 14.9% (95% 12.8-17.2%)**, 0 stuck, 0 errors.
- Hazards d1-8 1.5/3.8/4.0/6.9/2.5/3.9/3.8/4.4%. Grisk d3/d4/d5 3/15/5. Shamblers 40, hounds 31, deep ogres 56. Lamps/run 2.209; dry at least once 240; oil-starved deaths 54.
- Against base: +5.7 pts (paired 95% +3.3 to +8.1), only base 47, only B 104, p<0.001. Against A: +4.4 (1.9 to 6.9), only A 58, only B 102, p=0.001.
- **Decision (ladder step 3):** B is over 12%, so it cannot ship: run C with INV_MAX 21, same gates. The `--band` run of B (22 places) was killed at 10:31 (my chainB.sh and its sims) since a 22-place configuration will not ship.
- 10:32: m/runC and m/runD = 9034d13 + the 4a revert, INV_MAX 21 (C) and 18 (D, the teaching-only fallback). chainCD.sh runs C then D (D started at once only to save time; it is used only if C is over 12%).
## Restart (container restart about 10:40; resumed 10:50)
- `uptime` 10:50: up 1 min, load 0.16; no sim.mjs running on the machine (the other workflow's sims were stopped by the restart too). runC.json was empty (cut off).
- Branch worktree: the staged 4a revert (src/data/monsters.js and tools/test-balance.mjs, `git diff --cached 2b42edb` on them empty: back to the base) and the unstaged doc edits (CHANGELOG/README/MODDING lines for 4a removed, roadmap item moved to Parked with run A's figures) checked and committed as bcd0d28. `node tools/test-balance.mjs`: 28 passed, 0 failed.
- runC and runD checked again: `diff -r src` against the branch differs only in INV_MAX (21, 18); tools/sim.mjs identical.
- 10:52: C (chainC2.sh, PID 827) and D (chainD2.sh, PID 828) started side by side, each `node tools/sim.mjs 1000 --calling all --jobs 2 --json` (4 sim processes; the machine was idle after the restart). D is used only if C is over 12% (ladder step 4); started now because B's 14.9% makes that likely and it saves an hour.
## Run D: r10-work with INV_MAX 18 (teaching only), 1b, no 4a (done 13:19, 8839 s under load 9)
- `node tools/sim.mjs 1000 --calling all --jobs 2 --json` in m/runD: **100/1000 = 10.0% (95% 8.3-12.0%)**, 0 stuck, 0 errors.
- Hazards d1-8 1.5/3.8/4.2/6.7/3.4/5.4/4.1/5.7%. Grisk d3/d4/d5 4/14/5. Shamblers 52, hounds 48, deep ogres 65 (lamp-deaf ogres 26). Lamps/run 2.137 (A 2.164: gate >= 2.064 holds); dry at least once 303; oil-starved deaths 78.
- Against base: +0.8 (paired 95% -1.3 to +2.9), only base 56, only D 64, p=0.523. Against A: -0.5, only A 70, only D 65, p=0.731. B (22) against D (18): +4.9 (2.5 to 7.3), only D 52, only B 101, p<0.001 (the pack of 22's own effect, everything else equal).
- Held until C finishes: D ships only if C is over 12% (ladder step 4).
## Run C: r10-work with INV_MAX 21, 1b, no 4a (done 13:22, 9038 s under load 9)
- `node tools/sim.mjs 1000 --calling all --jobs 2 --json` in m/runC: **144/1000 = 14.4% (95% 12.4-16.7%)**, 0 stuck, 0 errors.
- Hazards d1-8 1.5/3.8/4.0/7.3/2.5/4.7/4.1/3.5%. Grisk d3/d4/d5 3/17/5. Shamblers 51, hounds 35, deep ogres 69. Lamps/run 2.174; dry at least once 249; oil-starved deaths 54.
- Against base +5.2 (2.9 to 7.5), only base 46, only C 98, p<0.001. Against A +3.9, p=0.002. Against D (18) +4.4 (1.9 to 6.9), only D 59, only C 103, p=0.001. B (22) against C (21): +0.5, 81 against 86, p=0.757.
- **Decision (ladder step 4):** C is over 12%, so item 1 falls back to teaching only: INV_MAX stays 18, the hint text, the Help line (reads `${INV_MAX}`) and README with 18 ship, 1b is kept. (Step 4's "keep item 4" does not apply: item 4a was dropped at step 1.) Run D (above) is that configuration: 10.0%, in 8-12%, 0 stuck, 0 errors, lamps 2.137 >= 2.064. Its `--band` is next.
- 13:24: D's `--band` as its two halves side by side (chainDband.sh empty, PID 4198; chainDband.sh veteran, PID 4199): `node tools/sim.mjs 1000 --calling all --chronicle empty|veteran --jobs 2 --json` in m/runD. This is exactly what `--band` plays (sim.mjs runs halves[0] = `--chronicle empty` then halves[1] = `--chronicle veteran` with the same args, one after the other); the A/B and budget lines are then computed with runD's own exported `abCompare`, `abLine` and `budgetLine`. Done side by side to halve the wall time under load 9.
## Branch set to the shipping configuration (13:25-13:50, while D's band runs)
- src/game.js: `INV_MAX = 18` (the base line, with a comment pointing to roadmap section 16). tools/test-pack.mjs: asserts 18; the What's new check asks for no pack clause at 18; the CHANGELOG check reads the new bullet. tools/test-a11y.mjs: a full pack of 18. README (Emberwell: 18; the bot section), CHANGELOG (the pack bullet becomes the chest hint, notes), ui-whatsnew.js comment, roadmap (item 1, Parked "A bigger pack" with B/C/D), the oil-signal sentences (9.2% on the base, 10.0% as round ten ships).
- New test-pack tests on a detached 2b42edb copy (removed after): the size test passes on the base at 18 (a guard only), the hint and Help/README/What's new/CHANGELOG tests fail there.
- Preliminary full suite (`node tools/test-all.mjs --jobs 2`, under load 9): 81/81 test files passed in 1117.5s.
## Run D's `--band` (both halves done 15:59; 8460 s and 9412 s side by side under load 7-10)
- Empty half (`--chronicle empty`): 100/1000, identical run for run to run D's plain headline (0 runs differ in any field), as expected.
- Veteran half (`--chronicle veteran`): 126/1000 = 12.6% (95% 10.7-14.8%), 0 stuck, 0 errors.
- band.mjs (runD's own `abLine` and `budgetLine`): `A/B band: empty Chronicle 10.0% (100/1000, 95% 8.3%-12.0%) | veteran Chronicle 12.6% (126/1000, 95% 10.7%-14.8%) | change +2.6 pts | same seeds won by only one side: 66 empty Chronicle, 92 veteran Chronicle (sign test p=0.046)`; `Long-game budget: the veteran wins +2.6 pts more than a new player (budget +2): not a verdict yet (95% interval +0.1 to +5.1 pts, which reaches back inside the budget)`.
- Reading: by the project's own budget rule (README and roadmap: OVER only when the whole 95% interval is past +2) this is not over budget; the point estimate is past +2, so it is flagged. D is the ladder's last step (step 4: INV_MAX 18, teaching only, 1b); there is no further fallback within item 1, and the guidance is to invent no game change. Last measured veteran gap: +1.1 (95% -1.4 to +3.6) after the sweep merge, on other code.
- To tell whether round ten moved the gap, the base's veteran half was started at 16:01 (chainBaseVet.sh: `node tools/sim.mjs 1000 --calling all --chronicle veteran --jobs 2 --json` in r10/base; its empty half is base.json, as D's empty half equals D's plain run). Information for the user; it decides nothing on the ladder.
## Docs, tests, bench, commit (16:00-16:21)
- `node tools/bench.mjs` (branch, load 3.6-4.4): depth 13 1.175 ms, then 0.881 ms a turn; the base alongside 0.98 ms. Under the 2 ms budget.
- roadmap.md section 16: item 1 rewritten (built at 22, measured, kept at 18), the Measure item ticked with every figure; Parked: "A bigger pack" (open for the user). README: "Round ten, measured" (bot section), the pack paragraph, the oil-signal sentence. CHANGELOG: the bullet and a notes line.
- `node tools/test-all.mjs hints pack botkit --jobs 2`: 3/3 test files passed in 55.4s.
- Full suite `node tools/test-all.mjs --jobs 2` (load 6-8): 81/81 test files passed in 1124.9s.
- Committed 20ad053 on r10-work. The base's veteran half is still running; its figure goes in a docs-only commit.
## The base's veteran half (done 17:33, 5576 s)
- `node tools/sim.mjs 1000 --calling all --chronicle veteran --jobs 2 --json` in r10/base: 104/1000 = 10.4% (8.7-12.4%), 0 stuck, 0 errors.
- band.mjs base.json base-band-veteran.json: `A/B band: empty Chronicle 9.2% (92/1000) | veteran Chronicle 10.4% (104/1000) | change +1.2 pts | 72 empty, 84 veteran (p=0.379)`; budget `not a verdict yet (95% interval -1.2 to +3.6 pts)`.
- D's veteran against the base's veteran: +2.2 (paired 95% +0.1 to +4.3), only base 46, only D 68, p=0.049. New player: +0.8, p=0.52.
- **Decision:** ship D (the ladder's last step); nothing in it fails a gate by the project's own budget rule (not OVER), but the point estimate is past +2, so the open question goes to roadmap Parked ("The veteran gap after round ten") with the figures and options; no game change invented. README, CHANGELOG and roadmap updated with the base figure.
## Final (17:34-17:50)
- `node tools/test-all.mjs hints pack botkit --jobs 2`: 3/3 test files passed in 44.2s.
- Full suite `node tools/test-all.mjs --jobs 2`: 81/81 test files passed in 711.2s (2 at once).
- Committed cf14f4e (docs: the base's veteran gap). Branch r10-work: bcd0d28 (4a dropped), 20ad053 (INV_MAX 18, figures), cf14f4e. Not pushed.
- Final INV_MAX: 18. Scratch worktrees m/runA, m/runB, m/runC, m/runD left in place (detached, never committed).
