# Modding Lanternfall

Everything in the game (monsters, items, perks) is plain data in `src/data/`.
You can change the game in two ways:

1. **Edit the data files directly.** Quickest for tuning numbers.
2. **Write a mod** in `mods/`. Better for anything you want to switch on and off,
   or share, because it leaves the base game untouched.

## Writing a mod

1. Copy `mods/example.js` to a new file, e.g. `mods/my-mod.js`.
2. Import it in `mods/index.js` and add it to the list.
3. Reload the page. The title screen lists the mods that loaded.

A mod is an object with a `name` and a `setup(api)` function:

```js
export default {
  name: 'Fire everywhere',
  setup(api) {
    api.editMonster('rat', { name: 'ember rat', colour: '#ff7b3a',
      onHit: { status: 'burning', turns: 3, chance: 0.3 } });
  },
};
```

If a mod throws an error, the game skips it and logs the error to the browser console.

### The api

| Call | What it does |
|---|---|
| `api.addMonster(def)` | Add a monster, or replace one with the same `id`. |
| `api.editMonster(id, changes)` | Change some fields of an existing monster. |
| `api.removeMonster(id)` | Stop a monster from appearing. |
| `api.addItem(def)` / `api.editItem(id, changes)` | Same for items. |
| `api.addPerk(def)` | Add a level-up perk. |
| `api.on(event, fn)` | Run `fn(game, ...)` when something happens (see Events). |
| `api.T`, `api.TILE` | Terrain codes and info, for mods that change the map. |

## Monster fields

See the comment at the top of `src/data/monsters.js` for the full list. The essentials:

| Field | Meaning |
|---|---|
| `id` | Unique name used in code. |
| `name`, `glyph`, `colour`, `desc` | How it looks and reads. One character for the glyph. |
| `hp`, `atk` | Health and damage dice, e.g. `'2d6'` or `'1d4+1'`. |
| `acc`, `dodge`, `armour` | Hit chance is roughly 35% + (accuracy − dodge)%, between 10% and 95%. Armour blocks 0 to `armour` damage per hit. |
| `speed` | 100 is normal, 200 acts twice per turn, 50 acts every other turn. |
| `xp` | Experience for killing it. |
| `depth: [min, max]`, `freq` | Where it appears and how common it is. `freq: 0` = never spawns by itself. |
| `pack: [min, max]` | Appears in groups. |
| `sleep` | Chance it starts asleep (0 to 1). |
| `erratic`, `flee`, `keepAway` | Movement habits. |
| `ranged: { dmg, range, chance, verb, glyph, colour, element }` | A ranged attack. |
| `onHit: { status, turns, chance }` | Statuses: `poison`, `burning`, `confused`, `haste`. |
| `drainOil`, `splits`, `regen`, `shadow`, `mimic`, `summon` | Special powers. |

## Item fields

Kinds: `weapon` (`dmg`, `acc`), `armour` (`ac`, `dodge`), `charm` (`dmgBonus`, `ac`, `dodge`,
`light`, `regen`, `stealth`), `potion`, `scroll`, `oil`, `gold`.

Potions and scrolls get a random colour or word each run until identified.
Give them behaviour with functions:

```js
api.addItem({
  id: 'p_luck', kind: 'potion', name: 'potion of luck', glyph: '!', freq: 3, depth: [1, 15],
  desc: 'Turns nearby gold into more gold.',
  use(game) {
    for (const it of game.s.items) if (it.type === 'gold') it.qty *= 2;
    game.msg('You feel lucky.', 'good');
  },
  thrown(game, x, y) {            // optional: what happens when it shatters at (x, y)
    game.splash(x, y, 1, (target) => game.addStatus(target, 'confused', 5));
  },
});
```

Return `false` from `use` to cancel without spending a turn.

## Events

| Event | Arguments after `game` |
|---|---|
| `newRun` | |
| `levelStart` | (the new level is `game.level`, depth is `game.s.depth`) |
| `turn` | (once per player turn) |
| `kill` | `monster, source` |
| `pickup` | `item` |
| `death`, `win` | |

## Useful game methods for mods

`game.msg(text, style)` (styles: `good`, `bad`, `warn`, `info`, `loot`, `magic`, `story`),
`game.spawn(typeId, x, y, { asleep, hunting })`, `game.damage(target, n, kind, source)`,
`game.heal(target, n)`, `game.addStatus(target, name, turns)`, `game.splash(x, y, r, fn, colour)`,
`game.makeItem(typeId, { x, y, qty })` (push it to `game.s.items` to place it),
`game.player`, `game.level`, `game.rng` (always use this for randomness so seeds replay).

## Testing your mod

```bash
node tools/test.mjs
```

```bash
node tools/sim.mjs 200
```

The first runs quick checks. The second has a bot play 200 games and reports how
far it gets and what kills it, so you can see whether your new monster is too strong.
