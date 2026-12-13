# Exercise 3: A landmark

**You will learn:** drawing a set piece in plain text, legends and props, an
interact, and testing it with the landmark kit.

**Read first:** MODDING.md, "Landmarks: draw a room in ASCII".

## The task

Draw a small landmark for the Cellarways (depths 1-2): the Lamplighters' Rest,
a room with two braziers and a bench to sit on. The starter has two mistakes:
one row of its map is too short, and its bench `b` has no legend entry.

1. Copy `exercises/03-landmark/starter.js` to `mods/exercise.js`.
2. Fix the map, and give `b` a legend entry: a tile, and a prop of your own
   (with `props: { bench: { glyph, colour, name, desc } }`).
3. Look at it: `node tools/landmark-kit.mjs mods/exercise.js --only lamplighters_rest`
4. Check it: `node tools/exercise.mjs 3`

## What the check looks at

- The mod loads, its setup runs, and it adds a landmark with a new id.
- `checkLandmark` finds no problems (rows the same width, every character in the
  legend, every interact on the map, a way in).
- It is 7 to 15 wide and 5 to 11 tall.
- It finds a home on at least 80% of 50 levels of its district.
- `landmarkArena` can build a game with it stamped in, and you standing inside.
- Each interact runs once without an error.

## To go further

Make the bench do something once only (keep it in `lm.state`), and write a
test for it with `landmarkArena`, as `tools/test-landmarks.mjs` does.
