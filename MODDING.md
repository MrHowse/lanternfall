# Modding Lanternfall

Everything in the game (monsters, uniques, items, relics, perks, ancestries, callings, special
rooms, level themes, shrine gifts and the shops of Emberwell) is plain data in `src/data/`.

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
| `api.addAncestry(def)` | Add an ancestry (or replace one with the same `id`). See Characters. |
| `api.addCalling(def)` | Add a calling. `api.addKit` is the old name and still works. See Characters. |
| `api.addRoom(def)` | Add a special room (or replace one with the same `id`). See Special rooms. |
| `api.addTheme(def)` | Add a level theme. See Level themes. |
| `api.addBoon(def)` | Add a gift that shrine altars can offer. See Shrine gifts. |
| `api.addShop(def)` | Add a shop to Emberwell (or replace one with the same `id`). See Town and shops. |
| `api.addStock(shopId, itemId, qty)` | Keep an item always on a shop's shelves. |
| `api.on(event, fn)` | Run `fn(game, ...)` when something happens (see Events). |
| `api.T`, `api.TILE` | Terrain codes and info, for mods that change the map. |

## Characters

A character is a name, an ancestry, a calling and four attributes, stored as
`game.player.name`, `game.s.ancestry`, `game.s.kit` (the calling's id) and
`game.player.attr = { might, agility, wits, grit }` (after ancestry changes).
`game.newRun(seed, build)` takes `build = { ancestry, calling, attr, name }`, or
just a calling id as before. The engine checks it with `validateBuild(reg, build)`
and falls back to the defaults (first ancestry, first calling, 10 everywhere, a name
from the seed) for anything unknown or impossible.

**Attributes** start at 8; the player spends 8 points (1 a step up to 14, 2 for 15).
10 in everything is average and plays exactly like the game before attributes.
`attrEffects(attr)` in `src/game.js` says what they do, as offsets from 10:

| Attribute | Effect per point above (or below) 10 |
|---|---|
| Might | +1 melee and thrown damage per 2, +1 throw range per 3 |
| Agility | +2 accuracy, +2 dodge |
| Wits | 3% less oil burnt, 3% more kill experience; above 10, 5% chance a zap is free, 4% chance to recognise a potion or scroll on pickup, and you sense traps within 1 + points/2 tiles even in the dark; below 10, you only spot traps in your own lantern light |
| Grit | +2 maximum health, +1 health per level per 3, 5% faster healing, poison 5% shorter |

`game.raiseAttr(name, n)` changes an attribute mid-run (Grit's health follows). The
perks with an `attr` field (Heavy hand, Light feet, Sharp mind, Hard bones) use it.

**Ancestries** (`src/data/ancestries.js`):

```js
api.addAncestry({
  id: 'stoneborn', name: 'Stoneborn',
  unlock: { stat: 'kills', n: 100, text: 'Slay 100 monsters' }, // or null: open from the start
  desc: 'Quarry folk, slow and hard to break.',
  mods: { grit: 2, might: 1, agility: -2, wits: -1 },            // keep them adding up to 0
  trait: { name: 'Stone skin', desc: 'Melee hurts you a quarter less.', resist: { melee: 0.25 } },
  setup(game, give) { /* optional: once, when the character is made, after the calling's setup */ },
});
```

Trait fields the engine reads (through `game.trait(name)`):

| Field | Effect |
|---|---|
| `extraPoints: n` | n more attribute points to spend. |
| `statusScale: { poison: 0.5 }` | Statuses on you last this much as long. |
| `resist: { fire: 0.5 }` | Take this much less damage of a kind (`fire`, `burning`, `melee`, `ranged`, `poison`, `lightning`, ...). |
| `darkSight: 2.5` | Sight radius with the lantern shuttered or empty (normally 1.5). |
| `oilGain: 1.5` | Oil flasks refill this many times as much. |
| `drainResist: 0.5` | Wisps drink this much less oil from your lantern. |

A mod can read its own trait fields with `game.trait('myField')` in an event hook.

**Callings** (`src/data/callings.js`, the old starting kits) have `id`, `name`, `desc`,
`unlock`, `setup(game, give)` (gear and perks), a suggested spread `attr` (used by the
Recommended button and the sim bot; must cost no more than 8 points) and `lean` (a few
words about it). A calling may also have a `trait` with the same fields as an ancestry's.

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
| `packDeep: { from, pack }` | Bigger (or smaller) groups from depth `from` on (hollow hounds come 2-3 at first, 3-5 from depth 8). |
| `sleep` | Chance it starts asleep (0 to 1). |
| `erratic`, `flee`, `keepAway` | Movement habits. |
| `ranged: { dmg, range, chance, verb, glyph, colour, element }` | A ranged attack. |
| `onHit: { status, turns, chance }` | Statuses: `poison`, `burning`, `confused`, `haste`, `slow`. |
| `ranged.status`, `ranged.turns` | A status the ranged attack puts on you when it hits (the goblin hexer's slowing hex). |
| `drops: { items: [ids], chance }` | May drop one of these items when it dies (wands get random charges). |
| `townsfolk` | Lives in Emberwell: wanders the town, never fights, swaps places with you. (Give it `depth: [0, 0], freq: 0`.) |
| `drainOil`, `splits`, `regen`, `shadow`, `mimic`, `summon` | Special powers. |
| `reflect` | Wand bolts and fireballs bounce off it and back at the zapper (see Uniques). |
| `noLoot` | Never drops a random item when it dies. |
| `steal`, `leech`, `burst`, `blink`, `snuff`, `deathLight`, `ranged.drainOil` | Abilities; see Monster abilities below. |
| `unique`, `act`, `onHitPlayer`, `onDeath`, `phases`, ... | See Uniques and Boss phases below. |

## Item fields

Kinds: `weapon` (`dmg`, `acc`), `armour` (`ac`, `dodge`), `charm` (`dmgBonus`, `ac`, `dodge`,
`light`, `regen`, `stealth`), `potion`, `scroll`, `wand` (see Wands below), `oil`, `gold`,
`tool` (a kept, usable thing such as the Drowned Bell; see Relics).

Every item has a `value` in gold. Shops charge about that and pay 30-35% of it (see Town and
shops); a plus raises it, a minus halves it, a wand is worth more with charges left. Items
without one get a default from their kind, stats and depth.

Any item that can be worn (weapon, armour or charm) may also carry `light`, `stealth`,
`dmgBonus`, `regen` (a multiplier) and `oilSave` (fraction of lantern oil saved, total
capped at 80%); they add up across everything you wear.

`use(game, item)` gets the item as its second argument. Set `keep: true` to stop the
item being used up, and `label(game, item)` to add a word to its name (the bell shows
"(humming)" while it recharges).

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

Optional: `reflected(game, monster)` says what the wand does to you when its bolt or
ball bounces off a monster with `reflect` (the mirror knight); without it you take 2d5.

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
| `levelStart` | `{ revisit, from, arrive }`: the level is `game.level`, depth is `game.s.depth` (0 is the town). `revisit` is true when you come back to a kept level; `arrive` is `'down'`, `'up'`, `'fell'` or `'recall'`. |
| `enterTown` | `{ from }` (the depth you came from, or null at the start of a run) |
| `buy`, `sell` | `item, price, shopId` |
| `service` | `service, cost, shopId` |
| `turn` | (once per player turn) |
| `kill` | `monster, source` |
| `pickup` | `item` |
| `trap` | `trap` (`{ x, y, kind }`, just sprung by the player) |
| `boon` | `boon` (the shrine gift just chosen) |
| `relic` | `item` (a relic picked up for the first time) |
| `bountyTaken`, `bountyPaid` | `contract` (see Bounties) |
| `death`, `win` | |

## Monster abilities

Plain fields on a monster definition, brought to life by `src/bestiary.js`:

| Field | Meaning |
|---|---|
| `steal: { gold: n }` | A hit snatches up to n gold (plus 4 per depth) and it runs. Killing it drops the gold. |
| `leech: f` | Heals itself by f times the damage its bite does. |
| `burst: { r, dmg, kind, status, turns, colour, msg }` | Bursts when it dies, hurting everything within `r` tiles and adding `status`. |
| `blink: chance` | When you get next to it, it may vanish to a spot 4-7 tiles from you. |
| `snuff: n` | Its touch shutters your lantern and spills `n` oil. |
| `deathLight: r` | Lights the ground within `r` tiles for good when it dies. |
| `ranged.drainOil: n` | A ranged hit spills `n` oil from your lantern. |

## Launchers and ammunition

A launcher is a `weapon` with a `launcher` field. You wield it (it takes the weapon slot and
is clumsy in melee) and shoot with `v` (`game.fireAt(x, y)`). Ammunition is its own kind,
`ammo`, and stacks. See `src/archery.js`.

| Field | On | Meaning |
|---|---|---|
| `launcher` | launcher | The ammunition it shoots: `'stone'`, `'arrow'`, `'bolt'` (or your own word). |
| `range`, `shotBonus` | launcher | How far it shoots; damage added to every shot. |
| `reload` | launcher | Extra time each shot takes (100 is a whole turn). |
| `oilShot` | launcher | Lantern oil each shot burns; the shot sets its target alight. |
| `ammo`, `dmg` | ammo | What it is (matches a launcher's `launcher`) and the damage of one shot. |
| `recover` | ammo | Chance the shot can be picked up again (less after a hit). |
| `fire` | ammo | Sets what it hits alight. |
| `bundle: [min, max]` | ammo | How many are found together. Shops sell ammunition in bundles of up to 10. |

Give an ammo item `use(g, it) { return g.setQuiver(it); }` so using it readies it.

## Bounties

**The Wick Ledger** is a shop with `board: true` (`src/data/shops.js`): the UI shows contracts
instead of shelves. Each trip home it posts three offers from its own seeded RNG; you may hold
two (`game.acceptBounty(i)`, `game.dropBounty(id)`), and collect at the board
(`game.claimBounties()`). Contracts are `{ id, kind, target, n, gold, item }` with kind
`'slay'` (kill `n` of monster `target`), `'unique'` (kill the unique `target`) or `'depth'`
(reach depth `n`). State is in `game.s.bounty`; saves from before the board get it on their
next visit to town.

## Town and shops

A run starts in **Emberwell**, the town at depth 0. It is lit everywhere, nothing hostile
lives there, and its shops are in `SHOPS` in `src/data/shops.js`. Every depth below has stairs
up (`<`, at `game.level.start`) as well as down; levels you leave are kept as they were
(`game.s.levels[depth]`, packed small) and a few new wanderers move in while you are away.
A scroll of recall (`game.startRecall()`) takes you home after 15-25 turns, or from town back
down to your deepest depth.

```js
api.addShop({
  id: 'tinker', name: 'The Tinker', keeper: 'Bram Coil', glyph: '&', colour: '#9cf',
  greet: 'Bram looks up from a tray of springs.',
  sells: (d) => d.kind === 'wand',     // what it stocks, and buys back
  stock: 3,                            // random items on its shelves (restocked after each trip down)
  always: [{ id: 'oil', qty: 4 }],     // always in stock
  buyRate: 0.5,                        // pays you half an item's value (default 0.4)
  markup: 1.2,                         // charges 20% over value (default 1)
  services: [{
    id: 'charge', name: 'Recharge your wands', desc: 'Bram fiddles with them.',
    cost: (g) => (g.player.inv.some((it) => g.idef(it).kind === 'wand') ? 90 : null), // null: not on offer now
    apply: (g) => { g.rechargeWands(); return 'Your wands hum.'; },                   // returns a message
  }],
});
api.editItem('w_sparks', { shop: 'tinker', shopQty: 1 }); // an item can ask to be stocked, too
```

| Field | Meaning |
|---|---|
| `plot` | Which of the town's eight building plots it takes (0-7). The six base shops use 0-5; a new shop takes the first free plot. Shops beyond eight don't appear. |
| `pool(def)` | Narrows the random stock further than `sells`. |
| `buysAll` | Buys anything (the Salvage Exchange). |
| `stash: true` | Your lodging: a chest instead of a counter. |

The shop the player stands in is `game.s.shop`; the UI opens it. Handy methods:
`game.itemValue(it)`, `game.buyPrice(it, shopId)`, `game.sellPrice(it, shopId)`,
`game.shopStock(shopId)` (the item list, which you may change), `game.buy(shopId, stockId)`,
`game.sell(shopId, invId)`, `game.service(shopId, serviceId)`, `game.stash()`,
`game.restockShop(def)`. Spendable gold is `game.player.gold`; `game.s.stats.gold` counts all
gold found (the score).

## Uniques

Uniques are named monsters with a mechanic of their own: Grisk Lampjaw (depths 4-6),
Old Tollan (6-8), Mother Wick (8-10), Sir Hollowglass (10-12) and Velvetcap (12-14).
Each appears **at most once a run**, on one depth of its `depth` band (spread evenly
over the band, and always somewhere in it unless `uniqueChance` says otherwise). Once
placed or slain it never comes back, even if the player leaves its level.

```js
api.addMonster({
  id: 'ratking', name: 'the Rat King', glyph: 'R', colour: '#c4a484',
  hp: 30, atk: '1d6', acc: 65, dodge: 10, armour: 1, speed: 100, xp: 25,
  depth: [2, 4],                 // its band
  unique: true,                  // one of a kind (freq is ignored)
  uniqueChance: 0.7,             // optional: turns up in 70% of runs
  aura: '#ffcc88',               // the glow drawn around it
  omen: 'Squeaking, everywhere.',               // shown when you arrive on its level
  arrive: 'The Rat King squeaks a challenge.',  // shown the first time you see it
  dies: 'squeals its last',      // "The Rat King squeals its last."
  traits: ['commands rats'],     // extra words for the info panel
  escort: [{ id: 'rat', n: [3, 5] }],           // followers placed around it
  carries: 'r_tooth',            // its guaranteed drop (usually a relic)
  act(game, m, info) {           // each turn it is awake; info = { dd, seesPlayer, inLos }
    if (!info.seesPlayer || game.rng.chance(0.8)) return false; // false: act normally
    game.summonAround(m.x, m.y, 1);
    return true;                 // true: that was its turn
  },
  onHitPlayer(game, m, dmg) { /* after it hits you in melee */ },
  onDeath(game, m, source) { /* when it dies (after `carries` is dropped) */ },
});
```

Hooks get the monster object `m`; store any state on it as plain JSON (`m.tolls`,
`m.stolen`, ...) and it is saved with the run. Use `game.rng` for every random choice.

What the game tracks, in `game.s.legend` (plain JSON, saved with the run):
`seen`, `spawned`, `slain` (unique id → depth) and `made`, `relics` (relic id → depth).
`game.legend()` returns it, `game.isUnique(m)` and `game.isRelic(item)` test for them,
`game.summary()` lists `uniques` slain and `relics` found. `describeMonster()` returns
`unique: true` and puts "unique" first in its traits; the UI marks uniques and relics
and keeps a lifetime tally on the game-over screen.

## Boss phases

Any monster can have `phases`: things that happen once each as its health drops. The
Hollow Warden snuffs out the hall's moss light at 66% (only your lantern is left) and
at 33% tears its chains loose, calls shades and starts lashing you from range.

```js
api.editMonster('ogre', {
  phases: [
    { at: 0.5, fx: 'pulse', msg: 'The ogre roars and its eyes go red!',
      apply(game, m) { game.addStatus(m, 'haste', 20); } },
  ],
});
```

`at` is a fraction of max health, highest first. `fx` is the screen effect: `'darken'`
(the screen drops to black), `'chains'` (a red shockwave), anything else a flash in
`colour`. `m.phase` counts the phases that have fired. Handy for phases:
`game.darkenLevel()` (all moss light goes out), `game.dawn()` (light floods the level),
`game.rouse(x, y, r)` (wake everything within `r` and send it at you),
`game.shoot(m, game.player, rangedDef)` (a one-off ranged attack, same fields as `ranged`).

## Relics

Relics are one-of-a-kind items: `relic: true` on any item. Each is made at most once a
run; the UI shows them in gold with a ✦, they glow on the floor, and picking one up for
the first time announces it (and fires the `relic` event). Five are carried by the
uniques; the ones with a `vault` weight can also turn up in treasure vaults (about one
vault in five holds one).

```js
api.addItem({
  id: 'r_tooth', kind: 'charm', relic: true, name: 'Ratking Tooth', glyph: '=', colour: '#fff4dc',
  depth: [2, 14], freq: 0,       // depth: where a vault may hold it; freq stays 0
  vault: 1,                      // optional: weight for vault relics
  found: 'It is still sharp.',   // added to the "A relic!" message
  dmgBonus: 2, stealth: 1,       // ordinary bonus fields work on any worn relic
  onKill(game, item, monster) { /* each kill you make while wearing it */ },
  onTurn(game, item) { /* every turn while you wear it */ },
  desc: '+2 damage, and you move like a rat.',
});
```

Relic flags read by `game.stats()` (on anything worn):

| Field | Effect |
|---|---|
| `doorLight: true` | Your lantern's light, and your sight, pass through closed doors within its radius. Monsters behind them can see you too. |
| `shroud: true` | While your lantern is shuttered or empty, monsters cannot see you unless adjacent, and sleepers wake half as often. |
| `deflect: 0.35` | Chance that a ranged attack at you flies back at the shooter. |
| `oilHeal: 0.25` | While hurt, this much health per point of oil your lantern burns (or a wisp drinks). |
| `mossRegen: 3` | Regeneration multiplier while you stand on a moss-lit tile. |
| `poisonImmune: true` | Poison cannot take hold. |
| `oilSave`, `light`, `stealth`, `dmgBonus`, `regen` | As for charms. |

Growing relics keep their state on the item: the Hungering Blade counts `item.fed` and
raises `item.ench` every eighth kill. Vaults use `game.rollRelic(depth, filter)` to pick
an unmade relic; a room or event hook can too.

## Special rooms

Some room-and-corridor levels get one or two special rooms: a guarded treasure
vault, a shrine with an altar, a scriptorium full of scrolls, a flooded room, a
glowing fungus grotto. They live in `ROOMS` in `src/data/rooms.js`. A mod adds one
with `api.addRoom`:

```js
api.addRoom({
  id: 'well', name: 'old well', depth: [2, 10], weight: 2,
  annex: true, size: [[3, 3], [3, 3]], odd: true,   // dig a new 3x3 room behind a door
  loot: 1,                                           // replaces one ordinary item on the level
  found: 'An old well. Something glints at the bottom.',
  carve(lv, room, h) {                               // change tiles
    h.set(room.x + 1, room.y + 1, h.T.WATER);
    for (const [x, y] of h.cells()) h.lit(x, y);
  },
  populate(game, room) {                             // stock it
    const loot = game.rollLoot(game.s.depth + 2, (d) => d.kind === 'charm');
    if (loot) game.placeIn(room, loot.type, loot.extra);
  },
});
```

| Field | Meaning |
|---|---|
| `annex` | `true`: dig a new dead-end room (`size: [[minW, maxW], [minH, maxH]]`) joined to the level by one door. `false`: re-dress an existing room at least `minSize: [w, h]`. |
| `depth`, `weight` | Where it appears and how likely it is (themes can multiply the weight). |
| `loot` | How many of the level's ordinary items its contents replace. |
| `found` | Message shown the first time the player sees inside. |
| `carve(lv, room, h)` | Change the map. `h` has `rng`, `depth`, `T`, `get(x, y)`, `set(x, y, tile)`, `lit(x, y)` and `cells()` (the room's walkable tiles). If your carving cuts the level in two, or throws, it is undone and the room is skipped, so you can't break a level. |
| `populate(game, room)` | Place things. Use `game.spawnIn(room, type, opts)`, `game.placeIn(room, type, extra)` and `game.rollLoot(depth, filter)`. |

`room` is `{ id, x, y, w, h, door, found }` and is saved with the level, so only
store plain data on it (the shrine stores `altar: { x, y }`).

## Level themes

A room-and-corridor level from depth 2 to 14 sometimes gets a theme (`THEMES` in
`src/data/rooms.js`): flooded depths, fungal depths, a ruined district. The theme's
`msg` is shown on arrival.

```js
api.addTheme({
  id: 'bonepit', name: 'bone pits', depth: [6, 14], weight: 2,
  msg: 'Bones crunch underfoot. Something has been feeding here for a long time.',
  rubble: 2,                       // x2 rubble
  lit: -0.2,                       // fewer glowing rooms
  rooms: { vault: 0, library: 2 }, // special room weight multipliers
  traps: { alarm: 3 },             // trap kind weight multipliers
  extraTraps: 1,
  monsters: { skitter: 3, priest: 2 }, // monster weight multipliers
  extraMonsters: 2,                // a busier level
  decorate(lv, h) { /* optional last pass, same helpers as carve */ },
});
```

## Traps

Levels from depth 2 hide a few traps on open floor: pressure plates (darts),
tripwires (wake everything nearby), gas vents (confusion) and cracked floor (drops
you to the next depth). A trap is invisible until it is in the light, either in your
lantern's radius or on a lit tile, so a shuttered lantern means you only see the
next step. Once spotted it becomes its own tile, auto-explore and travel walk around
it, and walking into it asks you to walk into it again before you step on it.
Traps never take your last hit point.

Traps are stored on the level as `game.level.traps` (`[{ x, y, kind, found }]`).
To add one from a mod, push an entry there (for example in a `levelStart` hook);
`kind` is one of `dart`, `alarm`, `gas`, `collapse`. Use the `trap` event to add
effects to existing kinds.

## Shrine gifts

Kneeling at a shrine altar (step onto it, or press `g` on it) offers three gifts
from `BOONS` in `src/data/rooms.js`, and the player takes one. Each altar answers
once.

```js
api.addBoon({
  id: 'midas', name: 'Gilded hands', desc: 'Every gold pile on this level doubles.',
  ok: (game) => game.s.items.some((it) => it.type === 'gold'),  // optional: only offer when useful
  apply(game) { for (const it of game.s.items) if (it.type === 'gold') it.qty *= 2; },
});
```

### Choices for the UI

While a choice is open, `game.s.pendingChoice` is
`{ kind: 'altar', x, y, title, text, options: [{ id, name, desc }] }` (plain JSON, so it
survives a save). Call `game.choose(i)` to take option `i`, or `game.declineChoice()`
to walk away; neither uses a turn. Any other action also closes it.
`game.interact()` acts on the tile you stand on (it reopens an altar), and `g`
(pickup) calls it when there is nothing to pick up.

## Useful game methods for mods

`game.msg(text, style)` (styles: `good`, `bad`, `warn`, `info`, `loot`, `magic`, `story`),
`game.spawn(typeId, x, y, { asleep, hunting })`, `game.damage(target, n, kind, source)`,
`game.heal(target, n)`, `game.addStatus(target, name, turns)`, `game.splash(x, y, r, fn, colour)` (calls `fn` for every
creature within `r` that the blast can reach: walls and closed doors shield whoever is behind them),
`game.makeItem(typeId, { x, y, qty })` (push it to `game.s.items` to place it),
`game.spawnIn(room, type, opts)`, `game.placeIn(room, type, extra)`, `game.rollLoot(depth, filter)`
(see Special rooms), `game.trapAt(x, y)`, `game.rouse(x, y, r)`, `game.rollRelic(depth, filter)`,
`game.darkenLevel()`, `game.dawn()` (see Uniques, Boss phases and Relics),
`game.player`, `game.level`, `game.rng` (always use this for randomness so seeds replay),
`game.enterLevel(depth, { arrive })`, `game.ascend()`, `game.descend()`.

## Testing your mod

```bash
node tools/test.mjs
```

```bash
node tools/sim.mjs 200
```

The first runs quick checks. The second has a bot play 200 games and reports how
far it gets and what kills it, so you can see whether your new monster is too strong.

## Sounds

Lanternfall has no sound files. Every sound is built by `src/audio.js` from a small
recipe at the moment it plays, and the recipes live in `src/data/sounds.js`. That
means a mod can add a new sound with a few numbers, and hook it to anything the game does.

### Three tables

| Table | Maps | Example |
|---|---|---|
| `SOUNDS` | sound key → recipe | `door: { type: 'noise', filter: 'bandpass', freq: 180, ... }` |
| `FX_SOUNDS` | effect type (`game.fx` entry's `t`) → sound key | `door: 'door'` |
| `EVENT_SOUNDS` | game event (`game.emit`) → sound key | `lanternSet: 'lanternSet'` |

Effects are the things the engine shows (a hit, a door opening, a bolt). Events are the
things mods can listen to (see Events). Use `FX_SOUNDS` when your feature pushes an effect,
and `EVENT_SOUNDS` when it emits an event. Map each thing in only one table, or it plays twice.

### Recipe fields

Every recipe has a `type`, a `dur` (seconds, at most 3) and a `gain` (peak loudness, at most
0.2; the game's own sounds stay under 0.15, and most sit near 0.05).

| Type | What it is | Its fields |
|---|---|---|
| `tone` | one oscillator, gliding | `wave` (`'sine'`, `'triangle'`, `'square'`, `'sawtooth'`), `freq` → `to` (Hz), `lp` (lowpass, Hz), `wobble` (vibrato speed, Hz) and `depth` (vibrato width, 0.05 is 5%) |
| `noise` | a filtered burst of hiss | `color` (`'white'` bright, `'pink'` softer, `'brown'` rumbly), `filter` (`'lowpass'`, `'bandpass'`, `'highpass'`), `freq` → `to` (the filter sweeps), `q` (how narrow), `stutter` (chops it into a guttering on-off) |
| `chord` | several notes | `freqs: [Hz, ...]`, `gains: [0..1, ...]` (one per note), `step` (seconds between notes; 0 plays them together), `wave` |
| `pluck` | plucked string notes | `freq` or `freqs`, `step`, `bright` (how bright the attack is, Hz) |

All types also take `attack` (fade-in seconds), `delay` (seconds), `rev` (0-1, how much
goes into the shared echo) and `pan` (-1 left to 1 right). `also: [recipe, ...]` stacks
more recipes on top: the game's door is a bandpassed noise knock *also* a short low sine.

Sounds that happen somewhere on the map are panned left or right by where they happened and
get quieter with distance. Things further than 14 tiles away are not heard at all.

### Worked example: a bell when you take a bounty

`bountyTaken` is an event (see Bounties). Add a recipe, then map the event to it:

```js
// mods/bounty-bell.js
import { SOUNDS, EVENT_SOUNDS } from '../src/data/sounds.js';

export default {
  name: 'Bounty bell',
  setup() {
    // One bright bell: three inharmonic partials, a slow fade, a little echo.
    SOUNDS.bountyBell = { type: 'chord', wave: 'sine', freqs: [660, 1822, 3564],
      gains: [1, 0.4, 0.15], step: 0, dur: 1.8, gain: 0.06, rev: 0.4 };
    EVENT_SOUNDS.bountyTaken = 'bountyBell';
  },
};
```

To give your own effect a sound, push it from your code with `game.fx.push({ t: 'myFx', x, y })`
and add `FX_SOUNDS.myFx = 'mySound'`. Effects the renderer does not know are simply not drawn,
so this works for sound-only effects too.

To try a recipe without playing, open the browser console on the game page and run
`lanternfall.sfx.play('bountyBell')`. `node tools/test-sounds.mjs` checks every recipe's
fields and limits, including ones your mod adds if you import the mod there.

### Ambience and atmosphere

Each district has a quiet background bed, chosen by its ambience key (`drip`, `tallow`,
`canal`, `forge`, `choir`, `roots`, `warden`, and `town`). A district that sets `ambience`
picks one of those; a district's `tint` (a colour like `'#2f8f96'`) colours the dark at the
edge of your light. Both are read by `src/audio.js` and `src/atmos.js` and never by the
engine, so nothing you change here can alter a seed or a sim run.

