# Lanternfall

An original browser roguelike. The city above sank into the earth and took its
light with it. You go down fifteen depths with a lantern to take back the
Dawnstone from the Hollow Warden.

Classic deep-dungeon play with a modern interface: coloured glyphs on a softly
lit grid, smooth movement, click-to-move, auto-explore, hover info on everything,
floating damage numbers, and permadeath with starting kits you unlock over time.

## Play

Open `index.html` through any static web server (ES modules don't load from
`file://`). For example, from this folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000. Press `?` in the game for the controls.

## What makes it tick

- **The lantern.** It burns oil every turn. A brighter light shows you more, but
  monsters notice you from further away. Shutter it (`f`) to sneak or save oil.
  Lantern wisps drink it; flasks refill it or become firebombs.
- **Unidentified potions and scrolls.** Random looks each run. Bad potions are
  good grenades.
- **Phosphor moss** lights some rooms and caves; gloom shades are visible only
  in its light or right next to you.
- **Sleeping monsters** take double damage from a first strike.
- **Perks** on level-up: choose one of three.
- **Starting kits** unlock from milestones across runs (depth reached, kills,
  potions drunk, wins).
- **Seeds**: every run has one. Replay a seed, or play today's daily descent.

## Project layout

| Path | What it is |
|---|---|
| `index.html`, `css/style.css` | The page. |
| `src/game.js` | The engine. No DOM, so it also runs in Node. |
| `src/mapgen.js`, `src/fov.js`, `src/tiles.js`, `src/rng.js` | Levels, sight, terrain, seeded randomness. |
| `src/render.js` | Canvas renderer: lighting, animation, effects. |
| `src/ui.js`, `src/main.js` | Input, panels, dialogs, saving, sound. |
| `src/data/` | Monsters, items, perks, starting kits. All plain data. |
| `mods/` | Mods. See [MODDING.md](MODDING.md). |
| `tools/test.mjs` | Quick checks (maps connect, saves round-trip, no crashes). |
| `tools/sim.mjs` | A bot plays many games and reports balance numbers. |

## Checks

```bash
node tools/test.mjs
```

```bash
node tools/sim.mjs 200
```

The sim reports win rate, how deep the bot gets, what kills it, and whether it
ever gets stuck. Use it after changing numbers to see the effect.
