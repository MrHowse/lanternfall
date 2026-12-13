# Exercise 2: A hint

**You will learn:** filters (folding a value through every mod), the facts a
hint can look at, and why the game, not your hint, decides "only once".

**Read first:** MODDING.md, "Filters and events" and "Hints".

## The task

Teach the player about the dusk bat, the first time one is in sight. The
starter adds a hint through the `'hints'` filter, but its `when` waits for an
effect that never happens.

1. Copy `exercises/02-hint/starter.js` to `mods/exercise.js`. Its import of
   `'../src/data/hints.js'` is right for a file in `mods/`.
2. Fix `when(game, event)`: on the `{ t: 'tick' }` event, look at the game.
   `facts(game).mons` is every monster you can see this turn.
3. Check it: `node tools/exercise.mjs 2`

## What the check looks at

- The mod loads and its setup runs.
- It adds a new hint (an id the game does not use yet).
- Its text is a sentence or two, and `when()` never throws, even on a
  half-built game (read with `?.`).
- In a real run on depth 1, with every other hint already seen: it stays quiet
  with no bat about, and shows when a dusk bat is next to you.
- Once shown it does not show again that run, nor on the next night (the
  Chronicle remembers it).
