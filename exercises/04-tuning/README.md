# Exercise 4: Tuning

**You will learn:** changing a balance number without editing the game, playing
the same seeds twice, and reading what changed. The standing rule for any change
to Lanternfall: the win rate stays inside 8-12%.

**Read first:** MODDING.md, "Testing your mod", and the top of `src/data/tuning.js`.

## The task

Pick one number in `src/data/tuning.js` (or one of the filter tunes such as
`wanderEvery` or `oilBurnMult`) and change it with `--tune`. Measure the game
before and after on the same seeds, and keep the change only if the variant's win
rate is still inside 8-12%.

1. Copy the folder `exercises/04-tuning/starter/` to `exercises/04-tuning/work/`
   and work in there.
2. Write your change in `tune.txt`, one line: `name=value`.
3. Play the game as it ships, then with your change (each takes a few minutes;
   `--jobs 4` uses four cores):

       node tools/sim.mjs 200 --calling all --json > exercises/04-tuning/work/base.json
       node tools/sim.mjs 200 --calling all --tune <name=value> --json > exercises/04-tuning/work/variant.json
       node tools/sim.mjs --compare exercises/04-tuning/work/base.json exercises/04-tuning/work/variant.json > exercises/04-tuning/work/compare.txt

4. Read `compare.txt`: which causes of death moved? Then check it:
   `node tools/exercise.mjs 4`

## What the check looks at

The check never runs the sim (too slow); it checks the files you made:

- `tune.txt` holds one `name=value`.
- `base.json` has no `--tune`; `variant.json` has exactly yours.
- Both played the same seeds with the same settings, at least 200 runs each.
- The variant's win rate is inside 8-12%.
- At least one seed ended differently (your number mattered).
- `compare.txt` is the sim's `--compare` of those two files.

200 runs give a win rate give or take about 4 points, so "inside 8-12%" at 200
is a first look, not proof: `node tools/balance-guard.mjs 1000 --jobs 4` is
what the game's own changes must pass.
