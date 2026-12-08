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
| `onHit: { status, turns, chance }` | Statuses: `poison`, `burning`, `confused`, `haste`, `slow`. |
| `ranged.status`, `ranged.turns` | A status the ranged attack puts on you when it hits (the goblin hexer's slowing hex). |
| `drops: { items: [ids], chance }` | May drop one of these items when it dies (wands get random charges). |
| `drainOil`, `splits`, `regen`, `shadow`, `mimic`, `summon` | Special powers. |

## Item fields

Kinds: `weapon` (`dmg`, `acc`), `armour` (`ac`, `dodge`), `charm` (`dmgBonus`, `ac`, `dodge`,
`light`, `regen`, `stealth`), `potion`, `scroll`, `wand` (see Wands below), `oil`, `gold`.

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

### Wands

Wands (kind `wand`, glyph `¦`) hold charges and are zapped at a target with `z`.
Like potions they start unidentified each run, disguised by a random material
("oak wand", "bone wand"). Zapping one identifies it, and from then on its name
shows the charges left: "wand of sparks (4)". A scroll of recharging adds 2-4
charges to every wand you carry (up to 12).

A wand is a shape plus a `zap` function. The game works out the path, draws it,
spends the charge and handles identification; `zap` only applies the effect.

```js
api.addItem({
  id: 'w_frost', kind: 'wand', name: 'wand of frost', glyph: '¦', colour: '#aee8ff',
  shape: 'beam',          // 'bolt' | 'beam' | 'ball' | 'dig'  (see below)
  range: 6,               // optional, default 8
  charges: [3, 6],        // charges rolled when one is generated
  freq: 1, depth: [4, 15],
  desc: 'A ray of cold that slows everything in a line.',
  zap(game, z) {
    // z.path: [[x, y], ...] tiles the zap passed through (not your own tile)
    // z.target: the first monster hit, or null
    // z.monsters: every monster on the path
    // z.end: [x, y], the last tile (where a 'ball' bursts)
    for (const m of z.monsters) { game.provoke(m); game.addStatus(m, 'slow', 10); }
    if (!z.monsters.length) return false; // nothing visible happened: stays unidentified
    game.msg('Frost races along the floor.', 'magic');
  },
});
```

| Shape | Path |
|---|---|
| `bolt` | Stops at the first creature. Carries on past the target to full range if nothing is in the way. Drawn as a projectile with a trail. |
| `beam` | Passes through every creature in line, to full range. Drawn as a ray (`jag: true` makes it a crackling lightning ray). |
| `ball` | Flies to the target (or the first creature in the way) and stops there. `radius` (default 1) is the blast the UI previews; your `zap` does the damage, usually with `game.splash(x, y, r, fn, colour)`. The UI warns the player when the blast would reach them. |
| `dig` | Passes through rock (never the map's outer wall). Use `game.dig(z.path)` to turn the rock to rubble. |

Optional: `bolt` (the projectile glyph), `jag`, `radius`. Walls and closed doors
stop everything except `dig`. Return `false` from `zap` when the player could not
have seen what it did (a bolt that hit nobody); the charge is still spent.

Handy game methods for wand effects: `game.provoke(m)` (wake it, make it hunt you),
`game.teleportMonster(m)`, `game.dig(path)`, `game.lightPath(path)`,
`game.damage(m, n, kind, game.player)`, `game.addStatus(m, 'slow' | 'confused' | 'afraid' | 'burning' | ..., turns)`.
`game.zapPath(x, y, shape, range)` returns the same `z` object without doing anything,
which the UI uses for its targeting preview. `game.zapWand(itemId, x, y)` zaps for real.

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
