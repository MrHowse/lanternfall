# Exercise 1: A monster

**You will learn:** what a mod is, `api.addMonster`, the fields every monster
needs, and how the game decides where a monster turns up.

**Read first:** MODDING.md, "Writing a mod" and "Monster fields".

## The task

Add a new monster to the Undercroft. The starter adds a lamp moth, but it never
appears: it has no `depth` band and no `freq`. Finish it (or make your own).

1. Copy `exercises/01-monster/starter.js` to `mods/exercise.js`.
2. Fill in the TODO.
3. Check it: `node tools/exercise.mjs 1`

## What the check looks at

- The mod loads, and `setup(api)` runs without an error.
- It adds a monster with an id the game does not have yet.
- Every field it needs is there and sensible: a name, one glyph, a `#rrggbb`
  colour, hp, attack dice, accuracy, dodge, armour, speed, xp, a `depth: [min, max]`
  band inside 1 to 14, a `freq` above 0 and a description.
- On 50 generated levels inside its band it turns up on at least 5.
- It never turns up three or more depths before its band, or one after it. (A
  level now and then draws a monster from two depths deeper, so up to two early
  is the game's own rule.)

## To go further

Add it to `mods/index.js` and reload the page: the title screen lists it, and
you can meet it. Or load `mods/exercise.js` on the live site with the title
screen's **Mods** button. Then `node tools/sim.mjs 200 --calling all` says whether it
is killing the bot more than you meant.
