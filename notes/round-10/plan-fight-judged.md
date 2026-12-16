# Round ten, area "the pack and the fight": judged design

The designer's plan is `/tmp/claude-0/s/159947114261/scratchpad/r10/plan-fight.md`. This is the
corrected version for the builder. Every change the judge made is marked **JUDGE:**. Unmarked text is
the designer's, re-checked where the "Judge's checks" lines say so.

Base: `/tmp/claude-0/s/159947114261/scratchpad/r10/base` (2b42edb, read-only; `git status` was clean
after every probe). The designer's probes are in `.../r10/fight/`. The judge's probes are in
`.../r10/judge-fight/`: `wc.mjs`/`wc3.mjs`/`keys.mjs` count Help words with the test's own
`tabText`, `fields.mjs` dumps the jewel fields, `pack22.cjs` is a Chromium check of a 22-item
pack, `www/` is a scratch copy of the base with `INV_MAX` 22, `s39-*.json` hold the sim-39 replays.

## Judge's checks (re-run, not taken on trust)

- **The 1000-run headline** (`s284chk/headline.json`): 93 wins. Depth hazards 1.5 / 3.8 / 4.3 / **6.3** /
  3.4 / 5.2 / 3.9 / 4.7%. Grisk's kills by depth 3/4/5: 5 / 15 / 5. Shamblers 47, hounds 48, deep ogres 56.
  All as the plan says.
- **sim-39**: `node tools/sim.mjs 1 --seed sim-39 --calling all --json` in `fight/inv22/` gives
  "STUCK no progress depth 3 L9 turn 9602". In `fight/inv22fix2/` it gives "died to stone golem depth 11
  L9 turn 10086". Both as claimed.
- **`node cmpinv.mjs`**: for 22 places alone, 20 → 24 wins, only-base 9 / only-variant 13, p=0.52,
  1 stuck. With the 1b rule: 20 → 24, 8 / 12, p=0.50, 0 stuck, 0 errors. As claimed.
- **`node slinger.mjs 100`**: chase 6.1 turns / 5.6 HP; stones 4.5 / 3.6; daggers 1.9 / 1.0; sling 4.5 / 4.0.
  This matches the 500-trial table to within noise.
- **Help word counts** (`tabText` with the real KEYMAP): basics 278, lantern 277, city 278, fighting 278,
  keys **398** (the limit is 400), faith 261, between 278, emberwell 276, touch 272.
- **Every code claim in items 1, 2, 4 and 5** was re-read at the named lines. Four claims are wrong or
  incomplete, and they are fixed below: the second `v`, the item-4 generation claim, the extra
  damage-display sites, and the test that the new gear-note words break.
- **New measurement (judge)**: on sim-0..199, 22 places plus 1b against the headline changes depth-4
  deaths from 17 to 15 and Grisk's kills at depth 4 or less from 7 to 4. So the pack change moves
  early-depth outcomes too, through divergence, and item 4 has to be judged on a run of its own (see
  "Balance, together"). Lamps lit a run: headline 2.165, 22+1b 2.280 (200 runs).
- **New measurement (judge)**: with `INV_MAX` 22 in a scratch copy and 22 items in the pack, Chromium
  shows 22 rows and "22 of 22 slots used" at desktop 1280x800 and on iPhone 15. The last row scrolls
  into view and there are no page errors (`judge-fight/pack22-*.png`). The pack screen needs no layout
  change.

---

## 1. "A pack full by depths 3-7": a pack of 22 (do-small, S)

### Problem (verified)
`INV_MAX` = 18 (src/game.js:79). Worn gear sits in `player.inv` (EQUIP_SLOTS: weapon, armour, two
rings, charm, lens). Only potions, scrolls, oil, ammunition and `stack: true` items stack
(`addToInventory`, src/game.js:1778). The 24-place chest at Your Lodging (`STASH_MAX`,
src/data/shops.js:34) exists, but the `pack-full` hint (src/data/hints.js:322) does not mention it.
Help Basics does say "Your lodging has a chest."

### Evidence (designer's, spot-checked)
The bot is a strict dropper. 16+ items in 125/200 runs (median first depth 7); full in 90/200 (median
depth 8); 4.8 of the 16 items are worn. A keeper model (an upper bound) is first full at depths 3: 2,
4: 15, 5: 24, 6: 29, 7: 9 of 100 runs. That fits the report "full by 3-7". The keeper model is a guess
about people and overstates by about 2 slots.

### Change
- `src/game.js:79` `export const INV_MAX = 22;`. Every engine and UI check reads the constant (verified:
  :1773 spareGear, :1782 addToInventory, :2473 explore room, invMax(), src/ui.js:1143/1833/2060,
  tuning.js:207). Pack letters go up to 26 (src/letters.js), so 22 fits.
- `src/data/hints.js` `pack-full` text: "Your pack is nearly full. Drop what you won’t use, sell it in
  town, or leave it in the chest at your lodging." (109 characters; the limit is 160.)
- It ships with item 1b.

### Teaching
- What's new, the `access` line: " Your pack holds 22 things now, not 18." Bump `WHATS_NEW_ID` once for
  the round.
- The hint is the text above.
- Help Basics (src/ui-help.js:109): "<b>Pick things up</b> by walking over them, or with `g`. `i` opens
  your pack (N places): wear a <b>ring on each hand</b>, a charm and a lens." **JUDGE:** write N as
  `${INV_MAX}` (import it from game.js), not a literal 22. Test 3 asks for `String(INV_MAX)`, and the
  21 or teaching-only fallbacks then stay true with no edit. Measured: 278 → 279 words. Keep the phrase
  "ring on each hand" (test-rings:187).
- **JUDGE:** the README has no "pack paragraph". In the Emberwell paragraph (README.md:204-207), after
  "your lodging with a 24-slot chest", add: "(your pack holds 22 things, worn gear included)". Or put a
  sentence in the keys/pack area. Either way the number must match `INV_MAX`.
- CHANGELOG: "Your pack holds 22 things, up from 18; the pack-full hint points to the chest at your
  lodging."

### Bot
No pack rule: the bot reads `INV_MAX` (tools/sim.mjs:1622 sell-carry, :1627 holdJunk). With 22 it
carries sell gear home longer. It needs 1b.

### Tests (tools/test-pack.mjs)
1. `INV_MAX === 22`. A fresh wanderer takes exactly `22 - inv.length` single daggers through
   `addToInventory`, and the next one is refused. (On the base the 19th item is refused.)
2. The `pack-full` text matches `/chest/`. Its `when` is false at 20 items and true at 21.
3. Help Basics contains `String(INV_MAX)` and stays under 280 words.
4. **JUDGE (new):** in the Chromium smoke, add 22 items and open the pack at desktop and iPhone 15. Check
   22 rows, the counter "22 of 22", the last row reachable, and no page errors. The judge ran this once
   on a scratch copy and it passed; it guards the UI, since the engine test cannot see it.

### Save
None. `inv` is saved as a list, and an old pack of 18 or fewer fits. No `SAVE_VERSION` bump.
Generation is unchanged (verified: nothing in level generation reads `INV_MAX`).

### Balance risk and measure
200 paired runs: 20 → 24 wins, p=0.50 (noise), 0 stuck with 1b. Guess: the headline rises 1-2 points.
The decision rule is the shared one under "Balance, together" below. **JUDGE:** the designer's clause
"paired change within chance (p > 0.05) or under +1.5 points" is no longer a gate. It would pass a
+3-point change at p=0.06 and fail a +1.6-point change at p=0.04, so it guards nothing the band does
not. The paired sign test is reported, not gated.

---

## 1b. The sim-39 stand-off: a bot rule (do, S)

### Problem (reproduced)
With 22 places, sim-39 makes a two-goal flip on revisited depth 3. A magpie at 54,10 is visible from
56,19-20, so `Bot.fight` steps north. From 56,21 it is hidden, so `Bot.relight` steps south toward the
dead lamp. The sim-297 bail (tools/sim.mjs:987) only counts while something is visible when `relight`
runs, so it never fires. Stuck at turn 9602 (re-run by the judge).

### Change (tools/sim.mjs; this is the exact diff in `fight/inv22fix2/`)
```js
// Bot.step, right after `const threats = g.dangers();` (:502)
if (threats.length) this.threatSeen = { turn: g.s.turn, ids: threats.map((m) => m.id) }; // round ten (sim-39)
// Bot.relight, replacing the sim-297 test's condition (:987)
// Round ten (sim-39): a threat seen on the last two steps that is still alive and now out of
// sight (seen from one tile, not the next) counts as in sight, or the bot steps to and fro.
const flicker = this.threatSeen && this.threatSeen.turn >= s.turn - 2 && s.monsters.some((m) => m.hp > 0 && this.threatSeen.ids.includes(m.id) && !g.canSee(m));
if (flicker || g.visibleMonsters().some((m) => !g.harmless(m) && !(dist(m.x, m.y, p.x, p.y) > 2 && g.keepsAway(m)))) {
```
Checked: `m.id` comes from `s.nextId` (src/game.js:687), and `g.canSee(m)` takes a monster (as at :1313).
After `LAMP_BAIL_MAX` (6) bails the bot leaves the lamp for the level, as it already does.

**JUDGE:** 1b ships even if item 1 falls back to 18 places. It closes a flip that any path can walk
into, and it changes only runs that meet one.

### Tests (tools/test-botkit.mjs)
- Unit test (fails on the base). Use `arena()` with a dead lamp set in sight (`lv.lamp = { x, y, lit: false }`,
  `lv.seen` marked), 3+ oil flasks in the pack, full health, and a live monster behind a wall. A `Bot`
  with `threatSeen = { turn: g.s.turn, ids: [m.id] }` must get `relight() === false` and `lampBails === 1`.
  Kill the monster (`hp = 0`) and use a fresh Bot: `relight()` steps toward the lamp. On the base both
  cases walk.
- Regression test: `playRun(reg, 'sim-39', { calling: 'all' }).stuck === null`. Honest note: this passes
  on the base at 18 places. It is a guard against regressions, not a proof of the fix.

### Measure
**JUDGE:** "lamps lit within 0.05 of 22 places alone" cannot be checked at 1000 runs, because there is
no 1000-run baseline with 22 places alone. 1b's own evidence is the 200-run pairing already done: it
changes 14 of 200 runs against 22 alone, wins stay at 24, lamps go 2.30 → 2.28, 0 stuck. At 1000 runs
the gates are 0 stuck and lamps per run in run B no lower than run A's minus 0.10 (see "Balance,
together").

CHANGELOG (bot/tools notes) line. Save: none. Teaching: none (bot only).

---

## 2. Slingers against a sword: `v` throws when you hold no launcher (do, S)

### Problem (verified in code; arena re-run)
`throwItem` (src/game.js:1930) never unwields your weapon. Thrown daggers do 1d4+2 plus Might's
`throwDmg`; other non-potions do 1-2. The refusal text at src/ui.js:855 says "Arrows and stones are no
use by hand", but the arena shows stones by hand beat chasing (4.5 against 6.1 turns). Slingers cause
1.1% of headline deaths. This is a teaching gap with a missing shortcut, not a balance problem.

### Change (UI only; the engine is untouched)
1. A pure export in src/ui.js beside `throwPick`:
   ```js
   // What v throws when you wield no launcher and no hook: an unworn dagger, else sling stones.
   // Never a potion, flask, scroll or anything you wear. null when there is neither.
   export function quickThrow(list, def, worn) {
     const at = (f) => list.find((it) => !worn(it) && f(def(it)));
     return at((d) => d.id === 'dagger') || at((d) => d.id === 'stones') || null;
   }
   ```
   **JUDGE:** stones only, not "any ammo". Every new text says "a dagger or stone", and other ammo
   (tallow and glass arrows, worth 8-9 gold) would be thrown away by hand for 1-2 damage. `t` still
   throws anything.
2. `startFire` (src/ui.js:850), after the hook line, when `!w`:
   `const it = quickThrow(g.player.inv, (x) => g.idef(x), (x) => g.isEquipped(x)); if (it) { this.startTarget(it.id, 'throw'); if (this.targeting) this.targeting.via = 'fire'; return; }`
3. **JUDGE (bug in the plan):** in `targetKey` (src/ui.js:951), the key that started the aim lets fly.
   That key is looked up from the mode, so a throw expects `t`. A second `v` maps to 'fire', which is
   not a "looking" key, so it calls `endTarget()`: the aim is put away and nothing is thrown. Fix:
   `keymap[e.key] === (t.via || { zap: 'zap', fire: 'fire', hook: 'fire', lance: 'lance', cast: 'rites' }[t.mode] || 'throw')`.
   Without this, the habit "v, v" does nothing on the new path.
4. The refusal becomes a constant: `export const FIRE_TEXT = { none: '…' }`. **JUDGE:** put it in
   src/archery.js beside `AMMO_NAMES` (one place, loads in Node). Text: "You need to wield a sling, bow
   or crossbow to shoot (v), or a lamphook to reach with it. With a dagger or stones in your pack, v
   throws them instead, and your weapon stays in your hand."
5. **JUDGE (new):** `KEY_TEXT.fire` (src/ui-help.js:43) becomes "Shoot your sling or bow, reach with a
   lamphook, or else throw a dagger or stone." Measured: Keys 398 → 399 words, under 400. A longer
   wording measured 405 and fails. It keeps /lamphook/ (test-arts:239).
6. Known effect, accepted: with an unwielded sling in the pack plus stones, `v` now offers a hand throw.
   The old message said "wield it". The aim label reads "Throw sling stone…", so it says what happens,
   and the `launcher` hint still teaches wielding.

### Teaching
- Hint `keep-away` (src/data/hints.js, after `launcher`). Checked: `g.equipped`, `g.launcher`, monster
  shots emitting `{ t: 'dmg', player: true, kind: 'ranged' }` (src/game.js:1577 → :1313) and `seesMon`
  all exist.
  `{ id: 'keep-away', when: (g, e) => e?.t === 'dmg' && e.player && e.kind === 'ranged' && !!g.equipped?.('weapon') && !g.launcher?.() && seesMon(g, (m, d) => !!d.keepAway && !!d.ranged), text: 'It keeps its distance, but stops to shoot: run it down, or throw at it. With no bow in hand, v throws a dagger or stone; your weapon stays put.', key: 'v' }`
  (143 characters).
- Help Fighting: the plan's six edits, measured by the judge with `hw4.mjs`: 278 → 279. They are
  Throwing ("<b>Throwing</b> with `t` keeps your weapon in hand. Daggers hit hardest; pitch and gall are
  for throwing."), Shooting ("<b>Shooting:</b> wield a sling or bow, then `v`; with none, `v` throws a
  dagger or stone."), and the trims to Lightning, Tells, Fire and Running away exactly as in
  plan-fight.md §2. The phrases kept for other tests: test-brews:440, test-arts:386, test-photic:464,
  test-fixes:1746, test-hints:297.
- What's new, `arts` line: " With no bow in hand, <kbd>v</kbd> throws a dagger or a stone, and your
  weapon stays where it is."
- README keys table (README.md:129: "shoot (or, with a lamphook, …; with neither, throw a dagger or
  stone)"). CHANGELOG.

### Bot
The bot ignores it: the change is UI only, and the bot calls `fireAt` and `throwItem` directly.

### Tests (tools/test-playability.mjs and the smoke)
1. `quickThrow`: a dagger before stones; stones with no dagger; never a worn dagger, potion, oil flask,
   scroll or arrows; null with none. (The export is missing on the base.)
2. `FIRE_TEXT.none` does not match /no use by hand/, and it matches /throws/.
3. `keep-away` `when`: true with a short sword and a slinger in view; true for a hexer; false with a
   sling wielded; false with only a bat in view.
4. Help Fighting matches /keeps your weapon in hand/ and is under 280 words. Keys is under 400 words.
5. Chromium (desktop): a sword wielded and a dagger in the pack. `v` opens an aim labelled "Throw
   dagger…". **JUDGE:** a second `v` throws it, Enter throws it too in a separate run, and the sword is
   still wielded. On iPhone 15: Shoot, then the aim bar's fire button, throws.

### Save, balance, measure
Save: none. Levels: unchanged. Balance: none (the bot never uses the UI path). Ship if the tests and the
Chromium check pass, and `node tools/sim.mjs 200 --calling all --json` is identical run for run to the
base.

---

## 3. The Hungering Blade (drop)

Verified: `r_blade.onKill` (src/data/items.js:447) adds +1 for every 8 kills, up to +5. The designer's
boss table shows the same damage per hit as other weapons from Mother Wick on; the blade is ahead only
at Tollan. Slower growth (measured, 100 runs) moves boss fights by 1-4 turns. The reported problem
(bosses fall fast) is not caused by the blade: **drop**. Weapon variety (82% of runs carry the blade
from depth 5) is a separate taste question. If the user wants it, option (b) is
`need = 4*(gr+1)*(gr+2)`, with its test (kills 7/8/23/24/119/120 → +0/+1/+1/+2/+4/+5) and a 1000-run
headline. **JUDGE:** one more fact for the user, not an item here: Mother Wick kills 0.2% of the runs
that reach her. If boss fights feel short, she is the outlier (option (d)).

---

## 4a. Grisk's warband on depth 4: the small band (do-small, S)

### Problem (verified on the 1000-run headline)
Depth 4 hazard is 6.3% against 4.3% on depth 3 and 3.4% on depth 5. Grisk himself kills 5 / 15 / 5 on
depths 3/4/5, though he spawns about equally on each (48/66/74 in the 200-run probe; the per-meeting
rate at 1000 runs is scaled from that and is a guess). The crowd is the cause: 3.2 hostiles within 3
tiles at a band death, against 2.4 for all deaths.

### Change
`src/data/monsters.js` above the list: `const SMALL_BAND = [{ id: 'goblin', n: [2, 3] }, { id: 'slinger', n: [1, 1] }];`
Grisk (:160): `escortAt: { 3: SMALL_BAND, 4: SMALL_BAND }, // the sweep (B3), round ten: a smaller warband on depths 3 and 4`.
Depth 5 keeps the full `escort`. MODDING.md:939's comment becomes "(Grisk's is smaller on depths 3 and 4)".

### Teaching
CHANGELOG (Balance): "Grisk Lampjaw brings two or three goblins and one slinger on depth 4 too (three
to five goblins and up to two slingers from depth 5)." There is no What's new, hint or Help, following
the B3 precedent. **Flagged to the user** as a deliberate exception to "every change ships teaching":
nothing new to learn, and the existing `unique` hint already says you need not fight.

### Bot
The bot ignores it.

### Tests (tools/test-balance.mjs, the B3 test at :84)
1. `reg.monster.grisk.escortAt[4]` deep-equals `escortAt[3]`, and `escortAt[5]` is undefined. This is
   deterministic and fails on the base.
2. `band(3)` and `band(4)`: every placement has 1-3 goblins and at most 1 slinger. On the base, depth 4
   passes six placements with chance (1/6)^6, under 1 in 40,000.
3. The full-band line moves from `band(4)` to `band(5)`: some placement has 4+ goblins or 2 slingers.
   Left at depth 4 it would still pass on 3 goblins and test nothing.

### Save and generation
**JUDGE (the plan's claim corrected):** no `SAVE_VERSION` bump (escorts are saved as monsters). But it
is not true that "maps and items are unchanged". `spawnUniques` (src/legends.js:36) runs inside
`populate` on the level's own stream (`onLevelStream`, src/game.js:463/555). Each escort spawn draws
`energy` (`spawn`, :688) and `freeNear` positions (:753). Loot placement, special-room stock and the
rest of `populate` follow on the same stream. So on a depth-4 level where Grisk spawns, the map tiles
are the same but that level's items and later placements re-roll. Other levels and other seeds are
unchanged: each level has its own stream, and 134/200 runs without Grisk on depth 4 were identical.
This is an intended generation change for those levels only, as B3 made on depth 3. Say so in the
CHANGELOG's modder note.

### Measure
Run A (below): keep it only if (a) the headline is in 8-12%, (b) depth-4 hazard is under 5.5% and
Grisk's own depth-4 kills are under 10 (from 15), and (c) 0 stuck, 0 errors. If (b) fails, drop it.
**JUDGE:** (b) is judged on run A, item 4 alone, not on the combined run. The judge measured that the
pack change by itself moves depth-4 deaths (17 → 15) and Grisk's kills (7 → 4) on 200 seeds.

---

## 4b. Drowned shamblers (drop)
Verified: 47 headline deaths, against hounds 48 and deep ogres 56. They are the top killer on depths
6-8, yet those depths have the lowest hazards. No change. Re-check in the round's headline that
shamblers stay within about 1.5x of hounds and ogres.

---

## 5. Ring and charm text (do, S)

### Problem (verified against the code and `judge-fight/fields.mjs`)
- `dmgBonus` enters melee only: `stats().dmgBonus` → `combatOf` → `attack()`. `fireAt`
  (src/archery.js:95) and `throwItem` (src/game.js:1959) skip it.
- Light counts half at Wick: `dialRadius` (src/lantern.js:139).
- Wake chance is `0.1/(1+stealth)` (src/game.js:1498).
- The wreath heals 3x on any `lv.lit` tile (src/game.js:793).
- Rime: '1d3' cold and 4 turns slowed; bosses are not slowed (src/staves.js:92).
- Glint: 3 turns, 1 for bosses and uniques, 0 for the blind and `noDazzle`; a dazzled monster loses 30
  accuracy and cannot shoot (:834, :1539).
- Farthing: +0.1 crit on blows and shots, not throws.
- Ember Heart: the wisp heal is capped at 8.
- The damage display shows `lo + dmgBonus`, which can read 0, while a landed blow does at least 1 (:1261).

The fields match the new numbers: ring_light 2, ring_shadow stealth 1, ring_felt 0.6 (38%),
token_farthing -0.3 (43%), token_gloam stealth 1 and light -2, ring_hunger regen 0.6.

### Change
- The 19 new `desc` strings exactly as in plan-fight.md §5 ("Exact new text"), in src/data/items.js and
  src/data/charms.js. Optional nit: in ring_glint, "the blind not at all" could read "the blind and a
  few others not at all" (`noDazzle`).
- `FIELD_WORDS` (src/data/affixes.js:112). **JUDGE:** for `dmgBonus`, use
  `` `${sgn(n)} damage hand to hand` `` instead of `` `${sgn(n)} melee damage` ``. The plan's wording
  breaks tools/test-charms.mjs:99 (`/-1 damage/` on the felted ring); the plan only checked :97. "Hand to
  hand" is also the descs' own phrase.
  `light` and `stealth` as in the plan. Checked: test-charms:96/100 and test-curses:160/274 still match,
  because -1 and -2 give "light 1 shorter" with no Wick note and "light 2 shorter (1 at Wick)".
- **JUDGE (missed sites):** the damage floor belongs at six places, not four. The four are src/ui.js:188
  (`gearRows`), :1102, :1536 and :1683. The two missed ones are **src/ui-guide.js:597** (the damage
  tooltip) and **:625** (the guide's Damage row). Add a pure
  `export const blowRange = (st) => diceRange(st.dice).map((v) => Math.max(1, v + st.dmgBonus));` to
  src/rng.js beside `diceRange`. Both UI files already import `diceRange` from there. Use it at all six.
- **JUDGE:** MODDING.md:1021 (`mossRegen`: "on a moss-lit tile") becomes "on a tile of lasting light (a
  lit room, glowing moss, a relit lamp's ring)". Also fix the comment at tools/test.mjs:1221. Plus the
  plan's MODDING note: `dmgBonus` is melee only, and light bonuses count half at Wick.

### Teaching
- What's new, `dial` line: " Rings and charms now give their numbers: what counts only hand to hand,
  what Wick halves."
- Help Lantern: "Flasks of oil fill it from the pack. Wenna in Emberwell sells them." becomes "Wenna in
  Emberwell sells flasks of oil to fill it." Then, after "…changes your light, Flash or Lance.", add
  **"Wick halves light bonuses."** **JUDGE:** use only this four-word sentence. The items list's "A
  light bonus counts half at Wick." measures **281** words and fails test-hints:216. The four-word one
  measures 278 (re-run with `hw4.mjs`).
- No new hint (the `charms` hint already says to read before wearing). CHANGELOG line.

### Bot
The bot ignores it (text and display only).

### Tests (test-charms / test-rings)
1. Every ring or charm with `dmgBonus` says "hand to hand" in its desc.
2. Every one with `stealth` says "half as often" or gives a "%".
3. Every one with a positive odd `light` mentions Wick.
4. r_wreath's desc matches /lasting light/. **JUDGE:** drop the plan's regen pin. tools/test.mjs:1221-1229
   already asserts "triple regen on lit tiles".
5. `FIELD_WORDS.stealth(-0.3)[1]` matches /43%/ and /sleepers wake more/; `stealth(0.5)` matches /33%/;
   `dmgBonus(-1)[1]` matches /-1 damage hand to hand/.
6. `gearRows` with a felted ring on a 1d4 dagger shows "1-3", not "0-3". `blowRange({ dice: '1d4',
   dmgBonus: -1 })` deep-equals [1, 3].

### Save, balance, measure
Save: none. Levels: unchanged. Ship when the tests pass, a Chromium look at the pack screen with a
felted ring and a gloaming token is fine at desktop and iPhone 15, and the 200-run sim is identical run
for run.

---

## Balance, together (JUDGE: one ladder, decided now)

The plan gave conflicting fallbacks. Item 1 said "21, then teaching only"; the summary said "21, then
drop item 4 first". This one replaces both. Items 2 and 5 are sim-neutral: check each with the 200-run
identity test, not here. All runs use `node tools/sim.mjs 1000 --calling all --jobs 2 --json` on
sim-0..999, paired with `s284chk/headline.json`.

1. **Run A: item 4 alone.** Item 4 is kept if A is in 8-12%, depth-4 hazard is under 5.5%, Grisk's
   depth-4 kills are under 10, and there are 0 stuck and 0 errors. Otherwise item 4 is dropped.
2. **Run B: items 1 + 1b + 4 (or 1 + 1b if item 4 was dropped), plus `--band`.** Ship if B is in 8-12%,
   with 0 stuck, 0 errors, the veteran within +2 points, and lamps a run in B ≥ A's − 0.10. Report the
   paired sign test of B against A as item 1's effect (not a gate).
3. **If B is over 12%: Run C with `INV_MAX` 21.** Same gates.
4. **If C is still over 12%:** item 1 falls back to teaching only. `INV_MAX` stays 18; ship the new hint
   text, the Help line (it reads `${INV_MAX}`) and README with 18, and keep 1b. Keep item 4, which passed
   run A on its own. Reason: item 4 removes a measured hazard spike, while item 1 has a teaching fallback
   that still answers part of the complaint. Run D is the final configuration, with `--band`.
5. **If B is under 8%** (not expected): stop and report.

The shipped configuration must be the one whose 1000-run headline and `--band` were measured.

**Cost (a guess):** the 1000-run headline took 2182 s at `--jobs 4`. At `--jobs 2` on a shared 4-core
machine, expect about 1-1.5 h a run; `--band` plays both halves, so about twice that. Runs A and B plus
`--band` come to about 4-6 h. Run each in the background with nohup and a timeout, and poll.
**Unsure:** the run count behind the roadmap's "+1.1" veteran figure. Use the same N for `--band` and
note it.

## Shared constraints
- Help budget, measured per area: Basics 279, Fighting 279, Lantern 278 (each under 280), Keys 399
  (under 400). Other round-ten areas edit the same tabs: recount after merging all areas.
- `WHATS_NEW_ID`: one bump for the round. This area adds clauses to the `access`, `arts` and `dial` lines.
- Never put a model name in any file.

## Summary

| # | item | verdict | size | judge's changes |
|---|---|---|---|---|
| 1 | pack of 22 + chest hint | do-small | S | Help reads `${INV_MAX}`; README sentence placed; UI check added; paired clause no longer a gate; one ladder |
| 1b | sim-39 flicker bail (bot) | do | S | ships even at 18; an unmeasurable lamp gate replaced |
| 2 | `v` throws with no launcher | do | S | second-`v` bug fixed (`targeting.via`); stones only; KEY_TEXT.fire; FIRE_TEXT in archery.js |
| 3 | Hungering Blade | drop | – | Mother Wick noted for the user |
| 4a | small band on depth 4 | do-small | S | generation claim corrected (that level's loot re-rolls); judged on run A alone |
| 4b | shamblers | drop | – | none |
| 5 | ring and charm text | do | S | dmgBonus words keep "-1 damage" (test-charms:99); two missed ui-guide.js sites; `blowRange` in rng.js; Lantern sentence (281 → 278); duplicate pin dropped; MODDING:1021 |
