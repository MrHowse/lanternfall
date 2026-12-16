# Bot scroll pass: build plan

The parked "Archivist tuning" and the Scout's map. This is a bot-only pass. Every edit is in `tools/sim.mjs`, its tests and the docs, and the human game does not change. Build it after `sweep-work` merges.

All figures below come from 60-run paired probes, so they are directional only. Each gives counts, Wilson 95% intervals, and an exact two-sided sign test on seeds won by one side only.

---

## 1. Verdict

### Scores (0-5, higher is better)

| | minimal | value | reserve |
|---|---|---|---|
| Closes the Archivist gap | 1: 4 -> 3 of 60 (p=1.00); deeper (8.03 -> 8.58), not more wins | 0: 4 -> 2 (p=0.69); pooled 20 -> 12 of 172 (p=0.077) | 1: 4 -> 2 (p=0.69); the escape half took runs deeper (reached 15: 6 -> 12), not to more wins |
| Closes the Scout gap | 2: the depth-1 read is gone; 8 -> 6 (p=0.75) on seeds that do not show the gap | 1: 8 -> 5 (p=0.45) | 2: the depth-1 read is gone; 8 -> 8 |
| Headline-band risk (5 = safe) | 4: `all` 9 -> 10, but the standard Wanderer went 9 -> 7 and reached 15 fell 20 -> 13 | 1: `all` 9 -> 5 (4 vs 0 seeds, p=0.125) | 4: `all` 9 -> 9 |
| Stuck risk (5 = safe) | 5: two gates, no new movement | 3: new walking to the stairs and fleeing down | 4: gates plus a map scan, no new movement |
| Simplicity | 5: two methods, one constant | 1: a cost model of about 100 lines, five constants | 2: three methods, eight constants, a second emergency |
| Reads as a player | 3: keep maps for the deep levels; slip only to drink | 3: the map half (lost, slow or short of oil) yes; a risk-neutral "lost fight" model no | 4: two escapes kept in reserve, none wasted, a map when lost or short of oil |
| **Total** | **20** | **9** | **17** |

### Winner and grafts

**Winner: minimal**, as the chassis. It is the smallest change, it replays main exactly under `--old-scrolls`, and its `firstVisit` is the right guard against reading maps on revisits and `--grind` trips. Its tests are clean.

It does not close the gap on its own. All three designs said the likelier lever is outside their own angle: the four known scrolls the bot never uses (naming, binding, kindling, radiance). None of them built it. This plan grafts it on, together with the smaller parts the runners-up got right:

1. **The dead-scroll rules.** These come from the mapping agent's trial set, unchanged so its measurements still apply. All three designs named them as the next lever. This is the main Archivist lever.
2. **The oil trigger for maps, from value and reserve.** Both designs chose it independently, and minimal suggested it as its own hoarding fix: read a map when the stairs down are unseen and the oil carried (lantern plus 350 a flask) is under 600. The exclusions come from reserve: not while recall hums, not when about to read recall home, not on a `--grind` trip.
3. **No escape scroll at what flees, from reserve, corrected.** Reserve also counted a hooded monster as harmless. It is not: `noticePlayer` (src/lantern.js:419) hides you from a hooded monster only beyond one step (`dd > 1`), so a hooded monster beside the bot still sees it and attacks. Sleeping monsters need no rule, because `g.threats()` drops them (src/game.js:774), so they are never "adjacent" in `fight()`. Also from reserve: no lampblack at what is already hooded (11 of the Archivist's 19 emergency lampblacks came within 5 turns of another escape).
4. **The lamplit eye at a great one, from value's boss clause, alone.** One thing it does *not* bring over: value's risk-neutral escape rule. The eye marks bosses (`brewEye` has no boss check). Today's rule needs 2 or more unmarked threats, so the Warden alone never gets it. Value's trace of sim-4 died to the Warden holding two eyes. Every map-gating variant sent more runs to the hall, where they lost more often (reserve hall wins 4/6 -> 2/8; value's pooled win rate once at depth 15 fell 62.5% -> 37.5%). This is the one place a marking scroll clearly pays.
5. **`slipPays` from minimal, plus recall.** Slipping is read in an emergency only when the turn it buys has a use: a drink that needs nothing beside the bot, or a scroll of recall already humming. The recall clause is new and small.
6. **Rejected.**
   - Value's outlook/budget escape rule: it cut wins in every version (pooled -4.6 points, p=0.077).
   - Reserve's escape reserve, crowd emergency and extras: complex, with depth gains and no win gains. It is the next lever if the Archivist stays below 8%.
   - Value's 'slow' map trigger and reserve's 'lost' map trigger: the designs disagree on them; see section 9.
7. **`BOT_SCROLLS` knob table.** It is tunable with `--tune BOT_SCROLLS.<name>=value`, in the same style as sweep-work's `GRIND`. The 400-run checks can then attribute effects and pick `mapFound` without editing code.

### Numbers checked

**The designs' figures.**
- I recomputed every design's headline figures from its saved JSON with `probes/judge/pair.mjs`. All match as reported:
  - minimal A and B;
  - reserve's three sets and two ablations;
  - value v1, v5 and the map-only and escape-only ablations;
  - the mapping agent's six Archivist and three Wanderer variants.
- All designs used the same main baseline runs: main-arch was identical, seed for seed.

**My one paired 60-run probe.** The task allowed one probe. I spent it on fresh seeds rather than re-running known seeds: on the same seeds the code is deterministic, so a re-run would only repeat itself.
- Setup: the Archivist, seeds `judge-0..59`, `--jobs 1`. It ran in the mapping agent's checkout `try-scrolls`, with `SCROLLTRY=dead,mapfrom11` (the dead-scroll rules plus maps only from depth 11) against `SCROLLTRY=` (main's rules).
- Wins: 1/60 (1.7%, 95% 0.3-8.9%) -> 7/60 (11.7%, 95% 5.8-22.2%). One seed won by the old rules only, 7 by the new only: sign test p=0.070.
- Depth: deepest 7.48 -> 8.20 (28 seeds deeper, 17 shallower, p=0.135). Reached depth 15: 6 -> 12. Runs where the oil ran out: 11 -> 4. Hall deaths: 4 -> 4. Stuck 0, errors 0.
- On the original seeds `sim-0..59` the same variant went 4 -> 6 (3 vs 5, p=0.73), with deepest 8.03 -> 9.48 (30 deeper vs 14 shallower, p=0.023).
- The fresh seeds repeat the direction out of sample. It is still a 60-run result: directional, not proof.

**This plan's exact code.** It is in my own checkout `try-judge`, detached at 6b0c50e, and the diff is `probes/judge/plan.patch`. I did not run a 60-run probe on it. Checks run:
- `--old-scrolls` replays main exactly on `rep-0..2` (Archivist): the run records are byte-identical.
- Smoke: 4 Archivist and 3 Scout runs with the new rules gave 0 stuck and 0 errors. Archivist bot totals: maps read 6 (4 for oil, 2 deep), 13 dead-scroll reads (naming 2, binding 4, kindling 3, radiance 4), eye 5.
- The new and changed tests pass when run alone. The three new test-botkit tests are listed with the map-test replacement in section 7, plus the changed Scout test in test-mastery.

---

## 2. What the bot will do (the rules)

The rules are the same for every calling. No rule reads a calling field.

**Mapping (`Bot.mapWhy`, `firstVisit`).** The bot reads a known scroll of mapping (identified, or the Scout's card map through `Bot.startScrolls`) in three cases:
- **deep:** on its first visit to depth `mapDeep` (11) or deeper;
- **oil:** at any depth, while the stairs down are unseen and the oil it carries (lantern plus `OIL_FLASK` a flask) is under `mapOil` (600). Not while recall hums, not when it is about to read recall home, and not on a `--grind` trip;
- **found** (only with `mapFound`=1): a map picked up on a level's first visit is read there.

It never reads one in Emberwell, on depth 15, on the Dawn Road, or twice on a depth. `explore()`'s fallback is unchanged: when exploring ends with no stairs seen, it reads a map, else teleportation. An unknown map is still read to learn it, like any unknown scroll.

**The four scrolls it had no use for (`dead`).**
- Naming: read when safe (80% health or more), before any potion is drunk or scroll read to learn it, whenever the pack holds an unknown kind or untried gear.
- Binding: read in a big fight, at 2 or more threats that are not great ones and not yet slowed. Kindling, in the same block: with 2 or more beside the bot, not while swimming. The big-fight gate is danger over 250 or 3 or more threats, and both come right after storms.
- Radiance: read once safe below (depth 1 or deeper, 80% health or more).

**Escapes (`tidy`).** In the emergency (below 35% health, or under 10 health with something beside it, or a blow that could kill, with no potion of healing):
- no escape scroll at a thing that flees (`g.isFleeing`: dread, the bell, its own fear);
- no lampblack at what is already hooded;
- slipping only when the hop buys a turn with a use: known mossmilk while not mending, known vigour, an unknown potion to gamble on, or recall already humming.

The order and everything else are as before.

**The eye at a great one (`eyeBoss`).** In any fight, the bot reads a known lamplit eye when a great one (`mdef.boss`, the Warden) within 6 tiles is not yet marked. The other fight-scroll rules are unchanged: the eye at 2 or more unmarked threats in a big fight, false dawn, storms and hoarfrost.

**`--old-scrolls`** plays the rules from before the pass and ignores `BOT_SCROLLS`.

---

## 3. Exact edits: tools/sim.mjs

The full diff, applying to 6b0c50e, is at `/tmp/claude-0/s/159947114261/scratchpad/design/probes/judge/plan.patch`. It is also live in `/tmp/claude-0/s/159947114261/scratchpad/design/try-judge`. After sweep-work merges, the line numbers move, so apply each edit by its anchor text. Line numbers below are main's.

**3.1 Usage line (line 8).** Add `[--old-scrolls]` after `[--no-deeds]`. On the merged file, sweep-work's `[--grind] [--no-revisit]` sits on the same line; keep both.

**3.2 Header comment.** Add after the `--no-deeds` paragraph, which ends at line 143 with "every run plays the same up to the hall.":
```js
//
// The bot scroll pass (roadmap: the parked Archivist tuning, and the Scout's
// map). A known scroll of mapping is read on the bot's first visit to depth
// BOT_SCROLLS.mapDeep (11) or deeper, or with the stairs down unseen and less
// than mapOil (600) oil carried (Bot.mapWhy, firstVisit); explore()'s fallback
// still reads one when no stairs are found. Naming is read before a potion is
// drunk to learn it, binding and kindling in a big fight, radiance once safe
// below (Bot.fightScroll, housekeeping). In an emergency no escape scroll is read
// at what flees, no lampblack at what is hooded, and slipping only when the hop
// buys a drink or recall's last turns (Bot.escapeLive, slipPays); the lamplit eye
// is read at a great one not yet marked. --old-scrolls (a behaviour flag) plays
// the old rules, so the A/B line is what the pass is worth; --tune
// BOT_SCROLLS.<name>=value turns each part (mapDeep=1 maps every new level as
// before; dead, tidy or eyeBoss =0 takes that part out).
```

**3.3 Knobs.** Add after `export const BREW_JUNK = ...` (line 258):
```js
// The bot scroll pass (roadmap: the parked Archivist tuning, and the Scout's map):
// the knobs of the scroll rules (--tune BOT_SCROLLS.<name>=value; --old-scrolls
// plays the rules from before the pass and ignores them all).
//   mapDeep   a known scroll of mapping is read on the bot's first visit to this
//             depth or deeper (Bot.mapWhy); above it the map is kept (1: as before)
//   mapOil    ...and at any depth while the stairs down are unseen and the bot
//             carries less oil than this, lantern plus OIL_FLASK a flask
//   mapFound  1: a map picked up on a level's first visit is read there at once
//             (only the maps carried in wait for mapDeep); 0: every map waits
//   dead      1: naming, binding, kindling and radiance are read when they pay
//             (Bot.fightScroll, housekeeping); 0: carried all run, as before
//   tidy      1: in an emergency no escape scroll at what flees, no
//             lampblack at what is hooded, slipping only when the hop buys a
//             turn with a use (Bot.escapeLive, slipPays)
//   eyeBoss   1: the lamplit eye at a great one not yet marked (fight)
export const BOT_SCROLLS = { mapDeep: 11, mapOil: 600, mapFound: 0, dead: 1, tidy: 1, eyeBoss: 1 };
```

**3.4 Constructor.** Add after `this.ride = !!opts.ride;` (line 391). On the merged file this goes next to `this.grind` and `this.grindTrip`.
```js
    // The bot scroll pass: oldScrolls (--old-scrolls) reads its scrolls as before
    // it (mapWhy, fightScroll, escapeLive, slipPays); visited: the depths stood on (firstVisit).
    this.oldScrolls = !!opts.oldScrolls;
    this.visited = new Set();
```

**3.5 New methods.** Add after `countOil()` (line 408):
```js
  // The bot scroll pass: is this stay the bot's first on the depth it stands on?
  // Levels are kept, so a later one (home and back, up and down the stairs, a
  // --grind trip) is not. step() asks before any early return, so every depth
  // stood on counts; mapsIn is the maps it carried in (BOT_SCROLLS.mapFound).
  firstVisit() {
    const d = this.g.s.depth;
    if (this.visitAt !== d) { this.visitAt = d; this.visitFirst = !this.visited.has(d); this.visited.add(d); this.mapsIn = this.inv('s_map')?.qty || 0; }
    return this.visitFirst;
  }
  // Why read the known scroll of mapping `map` here (housekeeping), or null.
  // Never in Emberwell, on the Warden's depth, on the Dawn Road or twice on a
  // depth. 'deep': the first visit from BOT_SCROLLS.mapDeep down. 'found': one
  // picked up on a first visit (mapFound). 'oil': the stairs down unseen and less
  // than mapOil oil carried, unless recall hums, is about to be read home, or a
  // --grind trip fetches oil its own way. --old-scrolls: on arriving ('arrive').
  mapWhy(map) {
    const g = this.g, s = g.s, lv = g.level, p = g.player, d = s.depth, B = BOT_SCROLLS;
    if (d <= 0 || d >= MAX_DEPTH || this.mapped.has(d)) return null;
    if (this.oldScrolls) return 'arrive';
    if (g.onDawnRoad?.()) return null;
    const first = this.firstVisit();
    if (first && d >= B.mapDeep) return 'deep';
    if (first && B.mapFound && (map.qty || 1) > (this.mapsIn || 0)) return 'found';
    if (lv.stairs && lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)]) return null;
    if (p.oil + OIL_FLASK * this.countOil() < B.mapOil && !s.recall && !this.grindTrip && !(d >= 2 && this.knownInv('s_recall') && this.wantHome())) return 'oil';
    return null;
  }
  // The bot scroll pass (BOT_SCROLLS.tidy): what an escape scroll is read at. Not
  // a thing fleeing (dread, the bell, its own fear): it leaves on its own. (A
  // sleeper is never a threat; a hooded thing beside the bot still sees it,
  // noticePlayer, so it counts.)
  escapeLive(adjacent) {
    if (this.oldScrolls || !BOT_SCROLLS.tidy) return adjacent;
    return adjacent.filter(({ m }) => !this.g.isFleeing(m));
  }
  // The bot scroll pass: slipping hops 3 to 7 tiles and the bot does not run, so
  // what was beside it is back in a turn or two. The hop pays only when that turn
  // has a use: a drink further down the emergency list that needs nothing beside
  // it (mossmilk while not mending, vigour, an unknown potion), or recall humming.
  slipPays() {
    const g = this.g, p = g.player;
    if (this.oldScrolls || !BOT_SCROLLS.tidy || g.s.recall) return true;
    return !!((this.knownInv('p_mossmilk') && !p.status.mending) || this.knownInv('p_vigor') || p.inv.some((it) => g.idef(it).kind === 'potion' && !g.isKnown(it)));
  }
  deadNote(id) { this.notes.deadRead = (this.notes.deadRead || 0) + 1; return this.brewNote(id); }
```

**3.6 `step()`.** Add right after `if (g.s.over) return false;` (line 413), before every early return:
```js
    this.firstVisit(); // the bot scroll pass: a first visit or a revisit (mapWhy)
```

**3.7 `fight()` emergency block (lines 1186-1201).** Add `live` before the teleport line, and use it in the six escape lines:
```js
      const live = this.escapeLive(adjacent); // the bot scroll pass: not at what flees
      const tele = this.knownInv('s_teleport');
      if (tele && live.length) { this.log('teleport'); this.notes.fled++; return g.useItem(tele.id); }
      const fear = this.knownInv('s_fear');
      if (fear && live.length) return g.useItem(fear.id);
      // (comment lines unchanged)
      const tow = this.knownInv('s_undertow');
      if (tow && live.some(({ m }) => !g.mdef(m).boss && !g.mdef(m).steady)) { this.notes.spells = (this.notes.spells || 0) + 1; return g.useItem(tow.id); }
      const black = this.knownInv('s_lampblack');
      if (black && live.some(({ m }) => !g.mdef(m).boss && g.mdef(m).photic !== 'blind' && (this.oldScrolls || !BOT_SCROLLS.tidy || !m.status.hooded))) { this.notes.spells = (this.notes.spells || 0) + 1; return g.useItem(black.id); }
      // (comment lines unchanged)
      const lull = this.knownInv('s_lullaby');
      if (lull && live.some(({ m }) => !g.mdef(m).boss)) { this.brewNote('s_lullaby'); return g.useItem(lull.id); }
      const slip = this.knownInv('s_slip');
      if (slip && live.length && this.slipPays()) { this.brewNote('s_slip'); this.notes.fled++; return g.useItem(slip.id); }
```
Mossmilk, vigour and the unknown-potion and unknown-scroll gambles below these lines are unchanged.

**3.8 Big-fight block.** Add right after the storms line (line 1221), before hoarfrost:
```js
      if (this.fightScroll(threats, adjacent)) return true; // the bot scroll pass: binding, kindling
```

**3.9 The eye at a great one.** Add after the big-fight block's closing `}` (after line 1233), before `// False dawn`:
```js
    // The bot scroll pass (BOT_SCROLLS.eyeBoss): the lamplit eye marks a great one too, for a long fight.
    const eyeB = !this.oldScrolls && BOT_SCROLLS.eyeBoss && this.knownInv('s_eye');
    if (eyeB && threats.some((m) => g.mdef(m).boss && !m.status.marked && cheb(m.x, m.y, p.x, p.y) <= 6)) { this.brewNote('s_eye'); return g.useItem(eyeB.id); }
```

**3.10 `fightScroll`.** Add before `// The Drowned Bell (a relic)` (line 1287):
```js
  // The bot scroll pass (BOT_SCROLLS.dead), in a big fight: binding slows every
  // threat in sight, read at two or more not yet slowed (not the great ones);
  // kindling burns everything within 2, read with two or more beside the bot, out of the water.
  fightScroll(threats, adjacent) {
    const g = this.g, p = g.player;
    if (this.oldScrolls || !BOT_SCROLLS.dead) return false;
    const bind = this.knownInv('s_binding');
    if (bind && threats.filter((m) => !m.status.slow && !g.mdef(m).boss).length >= 2) { this.deadNote('s_binding'); return g.useItem(bind.id); }
    const kin = this.knownInv('s_kindling');
    if (kin && adjacent.length >= 2 && !p.swim) { this.deadNote('s_kindling'); return g.useItem(kin.id); }
    return false;
  }
```

**3.11 `housekeeping()` map read (lines 1503-1506).** Replace with the code below. The counters are flat (`map_deep` and so on) because `report()` adds up note values. On the merged file, sweep-work's P3 gear pickup sits at the top of `housekeeping`, well above this, and does not interact.
```js
    // Mapping, once a depth, never in Emberwell (bot-3): the bot scroll pass reads
    // it when it pays (mapWhy); --old-scrolls on arriving at every new level.
    const map = this.knownInv('s_map');
    const mapWhy = map && this.mapWhy(map);
    if (mapWhy) { this.mapped.add(g.s.depth); this.notes.mapsRead++; this.notes['map_' + mapWhy] = (this.notes['map_' + mapWhy] || 0) + 1; this.log('map', mapWhy); return g.useItem(map.id); }
```

**3.12 Identify block, naming (inside `if (p.hp >= p.maxHp * 0.8)`, before `const unkP`, line 1540):**
```js
      // The bot scroll pass (BOT_SCROLLS.dead): naming names every unknown kind and
      // untried piece of gear carried, before a potion is drunk or a scroll read to learn it.
      const nm = !this.oldScrolls && BOT_SCROLLS.dead && this.knownInv('s_naming');
      if (nm && (g.unknownKinds().some((id) => id !== 's_naming') || g.veiledGear?.().length)) { this.deadNote('s_naming'); return g.useItem(nm.id); }
```

**3.13 Identify block, radiance (after the `if (unkS) {...}` line, line 1543):**
```js
      // ...and radiance lights where it stands for good, read once safe below (it frees the slot).
      const rad = !this.oldScrolls && BOT_SCROLLS.dead && g.s.depth > 0 && this.knownInv('s_radiance');
      if (rad) { this.deadNote('s_radiance'); return g.useItem(rad.id); }
```

**3.14 Flags.**
- `BEHAVIOUR_FLAGS` (line 2507): append `'--old-scrolls'`. On the merged file, put it after `'--grind', '--no-revisit'` and whatever main added.
- `runOptsFrom` (line 2664): add `oldScrolls: f('--old-scrolls'),` after `noDeeds: f('--no-deeds'),`.

**3.15 `--tune BOT_SCROLLS.x`.** On the merged file, widen sweep-work's GRIND loop into one loop over the bot's own tables:
```js
  // The bot's own knobs (this file, not the game): GRIND.<name>=value (the sweep's
  // --grind bot) and BOT_SCROLLS.<name>=value (the bot scroll pass).
  const BOT_TABLES = { GRIND, BOT_SCROLLS }, botTune = (t) => /^(GRIND|BOT_SCROLLS)\./.test(t.trim());
  for (const t of tunes.filter(botTune)) {
    const name = t.trim().split('.')[0], [k, v] = t.trim().slice(name.length + 1).split('='), tbl = BOT_TABLES[name];
    if (!(k in tbl) || !Number.isFinite(Number(v))) { console.error(`--tune ${t}: ${name} has ${Object.keys(tbl).join(', ')}, each a number`); process.exit(2); }
    tuned.push(`${name}.${k}: ${tbl[k]} -> ${Number(v)}`); tbl[k] = Number(v);
  }
  for (const t of tunes.filter((x) => !botTune(x))) { /* sweep-work's existing game-tune line, unchanged */ }
```
`plan.patch` has the pre-merge form with `BOT_SCROLLS` only. It is checked: an unknown name exits 2 and lists the knobs. The README's `--tune` paragraph gains: "`BOT_SCROLLS.<name>` and `GRIND.<name>` are the bot's own knobs in `tools/sim.mjs`, not the game's."

**3.16 Untouched:**
- `explore()`'s no-stairs fallback (map, else teleport);
- the eye at 2 or more unmarked threats, false dawn, storms, hoarfrost;
- absolution, honing, tempering, kiln-mark, recharging, recall, the wary step, the magpie;
- `BREW_JUNK`;
- every `src/` file.

**3.17 Merge notes (sweep-work).**
- Expect text conflicts only: the usage line, the constructor, `BEHAVIOUR_FLAGS`, `runOptsFrom`, and the tunes loop.
- `firstVisit` must stay the first line after `if (g.s.over) return false;`. Then every grind level is a revisit, so no deep map is spent there. `mapWhy`'s `!this.grindTrip` keeps the oil read off grind supply trips.
- sweep-work's explore change (spare gear no longer in the `wanted` set) and its revisit sweep touch neither first visits nor this rule.

---

## 4. README: the bot section

Add this new paragraph after the `--alt-kits` paragraph, before `--no-vigils`:

> `--old-scrolls` (the bot scroll pass: the parked Archivist tuning and the Scout's map) is a behaviour flag: the bot reads its scrolls as it did before the pass, so the A/B line is what the pass is worth. The rules are the same for every calling, and each part has a knob in `BOT_SCROLLS` (`tools/sim.mjs`; `--tune BOT_SCROLLS.mapDeep=9` and so on). A known scroll of mapping is read on the bot's first visit to depth 11 or deeper (`mapDeep`, the Glass Nave down), or, at any depth, while the stairs down are unseen and it carries less than 600 oil, lantern and flasks together (`mapOil`; not while recall hums or when it is about to read recall home). Above depth 11 it keeps its maps. It never reads one in Emberwell, on the Warden's depth, on the Dawn Road, on a level it comes back to, or twice on a depth; when exploring ends with no stairs seen it still reads one (else teleportation). A mapped level is walked item to item and then to the stairs, so its empty rooms, and the fights in them, are left behind: the Archivist and the Scout, whose kits hold a map, read it on arriving at depth 1, which cut that level's turns by about a quarter and its kills by about one. The four scrolls the bot had no rule for it now reads (`dead`): naming when it is safe, before it drinks a potion or reads a scroll to learn it, whenever it carries an unknown kind or untried gear; binding in a big fight at two or more threats not yet slowed; kindling in a big fight with two or more things beside it, out of the water; and radiance as soon as it is safe below. Before, it carried all four the whole run, and the Archivist's pack sat full from depth 7 on, leaving oil and potions on the floor.
>
> In an emergency (low health and no potion of healing) the bot reads no escape scroll at a thing that flees, since dread or the bell has already sent it off (`tidy`). A hooded thing beside it still sees it, so lampblack does not count as an escape, and it reads no lampblack at what is already hooded. It reads slipping only when the turn the hop buys has a use: a drink that needs nothing beside it (mossmilk while not mending, vigour, an unknown potion to gamble on), or a scroll of recall already humming. The bot does not run, so without one, what was beside it is back in a turn or two. It also reads the lamplit eye at a great one not yet marked (`eyeBoss`): the Warden's fight is long, and the mark lasts 30 turns. The eye at two or more unmarked threats, false dawn, storms and hoarfrost are read as before; it reads the eye and dawn at about 90% health and was not dying after them. Measured: `node tools/sim.mjs 800 --calling all --old-scrolls --jobs 4` <new X% (95% a-b) against old Y% (95% c-d), +Z points, n seeds won only by the new bot, m only by the old, p=...>. The Archivist, 400 runs: <...>. The Scout against its old rules, 300 runs (`--calling wanderer --alt-kits --no-ab`, with and without `--old-scrolls`): <...>; against the standard kit, both with the new rules: <...>. The Wanderer, 400 runs: <...>. The veteran, 600 runs: <...>; `--band`, 1000 runs: <budget line>. Before the build, on 60 fresh seeds, the Archivist with the four scrolls read and maps kept for depth 11 won 7 against 1 (directional only, p=0.07).

Change the end of the `--alt-kits` paragraph. Replace:

> "The bot reads a map on arriving; the level then takes it about a quarter fewer turns and about one kill fewer (50 seeds, depth 1), and it still picks up the level's items."

with:

> "Those Scouts read the kit's map on arriving at depth 1 (the rule before the bot scroll pass, below; `--old-scrolls`); the level then took them about a quarter fewer turns and about one kill fewer (50 seeds, depth 1), and they still picked up the level's items."

After the paragraph's last sentence, add: "These figures are from before the bot scroll pass."

---

## 5. Roadmap updates

**Done.** Add a bullet to `## Done`:

> - **Bot scroll pass (December 2026):** the parked Archivist tuning and the Scout's map, in `tools/sim.mjs` only, so humans' game is unchanged. Maps are read on a first visit from depth 11 down or when short of oil with the stairs unseen (`Bot.mapWhy`, `firstVisit`). Naming, binding, kindling and radiance are read when they pay. No escape is read at what flees, and slipping only with a use for the turn. The eye is read at the Warden. Added `--old-scrolls` and `BOT_SCROLLS` on `--tune`. Measured: 800 `--calling all --old-scrolls` <...>; the Archivist, 400 runs, <...> against the Wanderer's <...>; the Scout, 300 runs, <...>; the veteran budget <...>; the guard <...>.

**Parked.**
- If the Archivist reaches 8% or more at 400 runs, delete the Parked **Archivist tuning** entry.
- If it does not, replace the entry with: "**Archivist tuning (after the bot scroll pass).** <X%> against the Wanderer's <Y%> at 400 runs. Next levers: reserve's escape reserve and crowd emergency (they took runs deeper, reached 15 6 -> 12 in 60 runs, but not to more wins), then the attributes (the Lamplighter's spread)."

**Calling mastery (group 10).**
- Replace "Not retuned here; revisit with the bot's mapping rule." with: "The bot scroll pass (Done) keeps the kit's map for depth 11 or a level it cannot find the stairs on as its oil runs short. `--calling wanderer --alt-kits`, 300 runs, standard <a> against Scout <b> (was 40 -> 17). The Scout against its old rules (300 runs, `--alt-kits --no-ab` with and without `--old-scrolls`): <c> -> <d> (p=...)."
- Put "The bot reads a map on arriving; the level then takes it…" into the past tense, as in the README.

**Expected win-rate budget table.** No row is needed (a bot pass). If the measured pooled shift is above 1 point, add a row: "Bot scroll pass | <shift> | `--old-scrolls` A/B; `BOT_SCROLLS` knobs, never game numbers".

---

## 6. CHANGELOG

Add one line under the newest section at build time (after the merge that may be sweep-work's section; otherwise "Fixes (December 2026)"):

> - **The test bot spends its scrolls as a player would.** Nothing changes in the game. The sim's bot read a scroll of mapping on arriving at every new level, so the Archivist and the Scout, whose kits hold one, walked depth 1 item to item and missed its empty rooms. It now keeps a map for depth 11 and deeper, or for a level whose stairs it cannot find as its oil runs short. It reads scrolls of naming, binding, kindling and radiance, which it used to carry all run. It reads no escape scroll at things that flee, and slipping only when the hop buys it a drink or recall's last turns. It reads the lamplit eye at the Warden. The Archivist's figures move most (README, the bot section). *For modders:* the sim's `--old-scrolls` and `BOT_SCROLLS` (`--tune BOT_SCROLLS.mapDeep=9`).

---

## 7. Tests

All of these are in `plan.patch`. Each was run alone (`probes/minimal/onetest.mjs`) in `try-judge` and passes. The docs lines will pass once sections 4-6 are in.

**tools/test-botkit.mjs**
- Import `BOT_SCROLLS` from `./sim.mjs`.
- **Replace the map test** at :170-187 with "the bot scroll pass: a known scroll of mapping is read on a first visit from BOT_SCROLLS.mapDeep down, or short of oil with the stairs down unseen; never in Emberwell or twice on a depth; --old-scrolls: once on each new level (bot-3)". It uses an Archivist with 4 maps.
  - `{ oldScrolls: true }` keeps the old sequence:
    - Emberwell: 0 read;
    - depth 2: 1 read;
    - depth 3: 1 read;
    - home: none;
    - back on depth 3: none.
  - New rules, checked through `mapWhy`:
    - nothing on depth 1 or at `mapDeep-1` with the stairs unseen and oil to spare;
    - short of oil (flasks removed, lantern at `mapOil-50`) with the stairs seen: null;
    - short of oil with the stairs unseen: 'oil';
    - recall humming: null;
    - `grindTrip` set: null.
  - Then through `housekeeping`:
    - read once for oil (`notes.map_oil` 1);
    - read on the first visit to `mapDeep` (`map_deep` 1);
    - not on the trip home, nor back on `mapDeep`;
    - not on `mapDeep+1` once `visited` holds it (a revisit);
    - read on `mapDeep+2`;
    - never on depth 15.
  - `mapFound`=1 (set and restored in a `finally`): the 4 maps carried in are kept on depth 3; a 5th picked up is read (`map_found` 1).
  - `step()` adds the depth to `bot.visited`.
  - `BEHAVIOUR_FLAGS` includes `--old-scrolls`.
- **New test**, "naming before a potion is drunk to learn it, binding and kindling in a big fight, radiance when safe below; --old-scrolls carries all four". For new and old bots on `arena(…, 6, 'archivist')`:
  - **Naming:** with `p_sleep` and `p_haste` unknown, the new bot names and does not drink them. The old bot drinks one and keeps naming.
  - **Binding:** three goblins at 2-3 tiles. The new bot reads binding and all three are slowed; the old bot keeps it.
  - **Kindling:** two goblins beside the bot and one behind. The new bot reads it and the two beside are burned; the old bot keeps it.
  - **Radiance:** the new bot reads it in housekeeping; the old bot keeps it.
- **New test**, "in an emergency no escape scroll at what flees (a hooded thing beside it still sees it), slipping only when the hop buys a turn with a use; the eye at the Warden; --old-scrolls reads them as before". Setup: an Archivist with no potions, at 30% health, an ogre beside it.
  - **Teleport:** read when the ogre is awake or hooded. Not read when it is afraid (new bot); read by the old bot.
  - **Slipping:** kept with nothing to drink. Read with an unknown potion, with known mossmilk, or with recall humming. The old bot slips anyway.
  - **The eye at the Warden** at full health: read, and the Warden is marked. The old bot keeps it.
- **Short sim:** add `'archivist'` to the short-sim list (`a short sim with the kit: no stuck runs, no errors`).
- **Docs test:** `sim.mjs` names `--old-scrolls` and `BOT_SCROLLS`; README names both; CHANGELOG matches `/spends its scrolls/`.

**tools/test-mastery.mjs**
- Import `BOT_SCROLLS`.
- Scout map test (:315-327), renamed "…is not read in town nor on depth 1, and maps the first deep level (Bot.startScrolls, BOT_SCROLLS.mapDeep)":
  - kept on depth 1 (oil to spare);
  - read and identified on the first visit to `mapDeep`, `notes.map_deep` 1;
  - `{ oldScrolls: true }` still reads it on arrival at depth 1;
  - the tail (late bot, mod calling) unchanged.

**At build:**
- `node tools/test-all.mjs botkit`;
- `node tools/test-all.mjs mastery`;
- `node tools/test-smoke.mjs` (fresh bots on both sides of every save/load, so `visited` does not break replays; it covers stuck runs);
- then the whole suite once: `node tools/test-all.mjs`, which I did not run.

---

## 8. Measurement plan (after sweep-work merges, on the merged base)

All commands use default seeds (`sim-*`) and `--jobs 4`. Time estimates assume a free machine. In every A/B line the default bot is the new one and the flagged side is the old.

**M0. Replay (must be exact).**
- On the merged base, before the pass: `node tools/sim.mjs 40 --calling all --json --jobs 4 --seed-prefix rep > base.json`.
- On the pass: `node tools/sim.mjs 40 --calling all --old-scrolls --no-ab --json --jobs 4 --seed-prefix rep > old.json`.
- Then `node tools/sim.mjs --compare base.json old.json`, which must show "different ending: 0 of 40".
- Check `--tune BOT_SCROLLS.nope=1` exits 2.

**M1. Pooled, with its band (about 30 minutes).**
- `node tools/sim.mjs 800 --calling all --old-scrolls --jobs 4 --json --seed-prefix sim > scrolls-all-800.json`
- Read: the A/B line (both win rates with intervals, the change, seeds won by one side only, sign p); the new headline against 8-12%; per-calling rows (`runs` = new, `base.runs` = old, about 80 seeds each); stuck and error counts.

**M2. Archivist (about 15 minutes each).**
- `node tools/sim.mjs 400 --calling archivist --old-scrolls --jobs 4 --json`
- The same with `--tune BOT_SCROLLS.mapFound=1`.
- The target is 8% or more, from about 4%.

**M3. Scout (300 runs, about 25 minutes in all).**
- `node tools/sim.mjs 300 --calling wanderer --alt-kits --jobs 4 --json`: standard against Scout, both new. This is the roadmap's gap now (it was 40 -> 17, 13.3% against 5.7%).
- `node tools/sim.mjs 300 --calling wanderer --alt-kits --no-ab --jobs 4 --json > scout-new.json` and the same with `--old-scrolls > scout-old.json`, then `node tools/sim.mjs --compare scout-old.json scout-new.json`, plus the sign test on seeds won by one side only.
- Never put `--alt-kits` and `--old-scrolls` in one A/B. That would compare "standard + new" against "Scout + old".

**M4. Wanderer no-harm (about 15 minutes each).**
- `node tools/sim.mjs 400 --calling wanderer --old-scrolls --jobs 4 --json`
- The same with `--tune BOT_SCROLLS.mapFound=1`.

**M5. Veteran fixture, for the +2 budget.**
- `node tools/sim.mjs 600 --calling all --chronicle veteran --old-scrolls --jobs 4 --json`: the pass's effect on the veteran, about 22 minutes. The budget moves by (veteran change) minus (empty change on the same seeds, `sim-0..599` taken from M1).
- `node tools/sim.mjs 1000 --calling all --band --jobs 4` with the new bot: the budget line, about 35 minutes.

**M6. sweep-work interplay (stuck check).**
- `node tools/sim.mjs 200 --calling all --grind --no-ab --jobs 4 --json`, with and without `--old-scrolls`, then `--compare`.
- Expect 0 stuck. In "Bot totals", `map_oil` reads are not on grind trips by construction.

**M7. The guard.** `node tools/balance-guard.mjs`: 8-12%, 0 stuck, bench under 2 ms a turn. `mapWhy` scans nothing, so the bench should not move.

**Decision rules, decided in advance.**

- **D1, the `mapFound` setting, before M1.** Compare M2 and M4.
  - Keep the default `mapFound: 0` if the Wanderer's change with 0 is no worse than -1.5 points and its sign test does not lean to the old bot at p<0.2.
  - Otherwise use the setting that leaves the Wanderer within ±1.5 points and the Archivist highest.
  - If neither setting keeps the Wanderer within ±1.5, set `mapDeep: 1`: the map half is off, with maps read on first arrivals as before. Ship `dead`, `tidy` and `eyeBoss` alone, and note it in the README and roadmap.
  - Change the constant in `BOT_SCROLLS` and then run M1.
  - Why it matters: holding found maps is the strongest harm signal in the probes. The standard Wanderer went 9 -> 6 with reached 15 20 -> 12 (mapping agent) and 9 -> 7 with 20 -> 13 (minimal A). Under minimal B, which reads found maps, it went 9 -> 10, with 45 of 60 runs identical.
- **D2, ship condition.** Ship if all of these hold:
  - the M1 change is within ±1.5 points, with no sign test favouring the old bot at p<0.05;
  - the new headline is inside 8-12%;
  - M5's budget line reads "within", or "not a verdict yet" with a point estimate of +2 or less;
  - M7 passes;
  - M0 is exact.
  - The Archivist reaching 8% is the aim, not a gate. If it gains and stays under 8%, ship anyway (the rules are right on mechanism) and keep the reduced Parked entry (section 5).
- **D3, the headline leaves 8-12%.**
  - First find the part that moved it. Run 400-run A/Bs on the Archivist and the Wanderer with one knob off each time (`--tune BOT_SCROLLS.dead=0`, `tidy=0`, `eyeBoss=0`, `mapDeep=1`). Run the 800 again only for the candidate.
  - **Below 8%:** the likely culprit is maps held from Wanderer-like callings. Apply D1's fallback chain (`mapFound=1`, then `mapDeep=1`) and ship the subset that is in band.
  - **Above 12%:** do not weaken a player-like rule to fit the band. Offer the user two choices:
    - (a) ship the in-band subset now;
    - (b) ship the full pass together with a separate, measured game item: the Warden's health with `--tune wardenBaseHp=…`, 1000 runs a step, about 1 point per 5 health on the veteran. That item needs its own approval because it changes humans' game.
  - Never change a game number inside this pass.
- **D4, the Archivist overshoots the pooled rate.** This applies if its 400-run rate is more than 4 points above M1's new pooled rate and its 95% interval lies wholly above that rate.
  - The bot now plays the Archivist's knowledge well. That is a calling-strength signal: record it and open a separate game item (the Archivist's kit or its attribute spread, measured with `--calling archivist` 400).
  - Do not switch bot rules off for one calling. The pooled effect is a tenth of the Archivist's.
  - Check the Courier, which shares the knowledge, with `--calling archivist --alt-kits` at 200 runs if the Archivist moves by more than 6 points.
- **D5, per calling.**
  - If an M1 calling row moves by more than ±5 points with a sign test p below 0.1, re-run that calling at 400 with `--old-scrolls` before deciding.
  - If one is beyond chance against the new bot, look at its traces (`--seed X --trace`) for a rule misfiring. Candidates: the wickwright or votary (slipPays ignores spells) and kindling near fire.

**What I expect** (an estimate, not a measurement):
- Archivist: +3 to +8 points (60-run probes: +3.3 on sim seeds, +10 on fresh seeds);
- Scout against its old rules: 0 to +4;
- standard Wanderer: -2 to +1;
- pooled: 0 to +1.5, which keeps a 10.3%-like base in band.

---

## 9. Where the designs disagree (for the build to test)

1. **Found maps: hold or read.** Minimal A, value and reserve hold them; minimal B reads them at once. The data cut both ways: the Wanderer was hurt by holding them, and the Archivist under B went 4 -> 1. M2 and M4 run both settings, and D1 decides.
2. **Depth threshold.** 11 (minimal, value) against 12 (reserve); the mapping agent also tried "from 11" and "never on arrival". Only if the Archivist result is ambiguous, run the 400 Archivist with `mapDeep=9` and `mapDeep=13`.
3. **Extra map triggers.** Value's 'slow' (600 turns on a level, its 75th percentile for finding the stairs) and reserve's 'lost' (60% of a level of 1500 or more open cells seen, with a map to spare) were not built. Test them only if the Scout stays 4 or more points behind the standard kit in M3.
4. **Escape timing.** The designs pull in opposite directions:
   - Value's model read escapes later, when "lost", and cut wins.
   - Reserve read them earlier, with a crowd emergency at 3 or more adjacent below 60% health, and took runs deeper (Archivist reached 15: 6 -> 12, p=0.07) but not to more wins.
   - Neither is built. Reserve's escape half is the first follow-up if the Archivist stays under 8%. Value also suggested a risk margin and counting at most one healing potion, both untested.
5. **Hooded.** Reserve counted hooded as harmless; this plan does not, following the game code (`noticePlayer`, `dd > 1`). The test pins it.
6. **Slipping.** Three designs, three rules: `slipPays` (minimal), walking to the stairs after a slip (value), last in a ranked reserve (reserve). This plan takes `slipPays` plus recall. The old figures: slips with a drink to follow died within 20 turns 1 of 9 times, slips without one 25 of 50.
7. **Eye and dawn.** Minimal and reserve leave them as they are; value reads them only when the fight is "lost" or a boss is in sight. This plan keeps the old rules and adds only the boss clause. If `eyeBoss=0` changes nothing at 400 runs, keep it anyway: it is a player's move and costs no pack slot.
8. **Value's untested lever:** "below half health, do not chase what flees". Not built.

---

## 10. Report separately (not fixed in this pass)

- **Possible game bug.** In `exploreStep`, the `wanted` set ignores `it.seen` (main src/game.js:2216-2218; sweep-work keeps it, now with `!this.spareGear(it)`). After a scroll of mapping, a human's auto-explore walks straight to items they have never seen, which is the magpie scroll's effect for free. Minor: items.js:193 passes `true` to `revealMap()`, which takes no argument. If this is fixed, a map read makes explore stop at once, and `mapDeep` must be measured again.
- **Bot gap.** Lampblack in an emergency hoods what is beside the bot, but a hooded thing beside it still sees it (src/lantern.js:419). The read buys little unless the bot then moves away; lampblack followed by slipping would be the player's play. This is unmeasured.
- **Bot gap (value's finding).** The w5-polish lethal check counts one blow per adjacent foe and ignores speed and extra actions. Value's sim-17 Scout died at 33 of 90 health to a double Warden turn.
- **Bot gap (mapping agent's finding).** The "hurt by something we can't see" heal (sim.mjs:444-447) fires on any hit taken last turn. It accounts for 236 of 275 Archivist healing potions, so `fight()`'s emergency block almost never sees a known potion of healing.
- **Risk of the new rule.** A cornered afraid monster still bites (src/game.js:1327-1329). Under `tidy` the bot fights it rather than reading an escape. This should be rare, since `dangers()` keeps a fleeing monster only within 5 tiles, and one that can step away does.

---

## 11. Artifacts

- `/tmp/claude-0/s/159947114261/scratchpad/design/probes/judge/plan.patch`: the code and tests of sections 3 and 7, against 6b0c50e.
- `/tmp/claude-0/s/159947114261/scratchpad/design/try-judge`: my own detached checkout with the patch applied (left in place).
- `/tmp/claude-0/s/159947114261/scratchpad/design/probes/judge/`:
  - `pair.mjs`: paired wins, Wilson intervals, sign test, deepest, reached 15;
  - `base-arch-judge.json`, `both-arch-judge.json`: the fresh-seed probe;
  - `rep-main.json`, `rep-old.json`: the replay check.
- Nothing was edited in `/home/user/lanternfall`, the main checkout or other worktrees.
