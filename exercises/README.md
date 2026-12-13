# Modding exercises

Four graded exercises, in order. Each folder holds the task (`README.md`), a
`starter` that does not pass yet, a `solution` (read it only when you are stuck)
and `check.mjs`, the grader. MODDING.md, "Exercises", says where to start.

    node tools/exercise.mjs            list them
    node tools/exercise.mjs 1          check exercise 1 against mods/exercise.js
    node tools/exercise.mjs 1 my.js    ...or against any file

1. [A monster](01-monster/README.md): `api.addMonster`, and where it turns up.
2. [A hint](02-hint/README.md): the `'hints'` filter, and saying a thing once.
3. [A landmark](03-landmark/README.md): a room drawn in ASCII, and making it fit.
4. [Tuning](04-tuning/README.md): change one number, and measure what it did.

The grader prints a line for each step it checked, with a hint under each one
that failed. `tools/test-exercises.mjs` keeps every check failing on its starter
and passing on its solution, so the exercises stay gradeable as the game changes.
None of this is part of the published site.
