# Round ten, the phone: design (judged)

Base: `/tmp/claude-0/s/159947114261/scratchpad/r10/base` (dev, 2b42edb), read only.
Probes: `/tmp/claude-0/s/159947114261/scratchpad/r10/phone/probes/` (`lib.cjs` and `touchlib.cjs` are the
shared helpers: start a descent, find the drawn @, list the overlays, CDP drags, holds and pinches).
Screenshots and JSON: `/tmp/claude-0/s/159947114261/scratchpad/r10/phone/` (every screenshot at deviceScaleFactor 1).
Every probe ran in Playwright Chromium with Playwright's device descriptors; nothing was tried on a real
iPhone or Android phone (flagged wherever it matters).

JUDGE: how I checked. I copied the probes to `/tmp/claude-0/s/159947114261/scratchpad/r10/judge-phone/probes/`
(pointed at my own server on port 8860, outputs in `judge-phone/out/`) and re-ran, on the base:
`p1-hint.cjs 'iPhone 15' 1`, `p1b.cjs base,V5` on four cases, `p2-helptip.cjs` and `p2-helptip.cjs fix`,
`p3-pan.cjs` and `p3-pan.cjs fix`, `p8-card.cjs`, and `p9-pantap.cjs pan-proto-noswallow.js`. I read every
function, constant and selector the changes name (ui-touch.js, ui-touchctl.js, render.js, ui.js,
ui-tips.js, ui-districts.js, ui-guide.js, ui-lore.js, css/style.css, hints.js, ui-help.js, ui-whatsnew.js,
and the tests in tools/test-touch.mjs, test-hints.mjs, test-tools.mjs). I did not re-run p4-play (320-turn
plays), p6-sheets, p7-small or p10-large; their numbers below are the designer's, and I checked only that
the code agrees with them. Findings that change the plan are marked JUDGE.

| # | Item | Verdict | Size |
|---|------|---------|------|
| 1 | Hint and lore toasts over the @ | do | S |
| 2 | "Help (?)" tip left up after Esc | do | S |
| 3 | Drag the map to look around | do (JUDGE: two code fixes, or the existing tests fail) | M |
| 4a | Arrival card: a finger can't send it away, and it eats pad taps (JUDGE: and drags and holds) | do-small | S |
| 4b | Sheet tabs and three buttons under 44 px on a finger | do-small | S |
| 4c | Character sheet's way out is far below the fold | ask-user (JUDGE: narrowed to A or C) | S |
| 4d | A held square's card can cover the @ | drop | - |
| 4e | The phone's "where" line cuts the turn at Large on 375 px with 5-digit numbers | drop | - |

None of these touch the engine, the save or generation: no SAVE_VERSION bump, levels unchanged for every
seed, bot and balance unaffected (game.js untouched; the one new hint reads `g.touchControls`, which only the
browser sets). Bench: not re-run, because nothing on the turn path changes (render.js gains two additions in
`camAim`; bench measures turns, not frames). JUDGE: agreed; still run `node tools/bench.mjs` once on the
build as the round's guard (cheap), and `node tools/test-all.mjs` in full.

JUDGE build order: 2, 1, 4a, 4b, then 3. 4a goes before 3 because the arrival card's plate swallows a drag
(see 3), and with 4a built a drag under the card both sends it away and pans.

---

## 1. Toasts over the @ (the first "A HINT", and Lore of Ruin finds)

**Problem.** On a phone the hint toast sits under the HP strip (and under the guide chip on a first
descent). The camera centres you in the clear box (`insetBox`), which counts the strip, the Lightview key,
the open guide card, the pad and the aiming banner, but not a toast. A three-line hint drops onto the @ for
its full 7 s (HINT_TOAST_MS). A second cause: the Lore of Ruin find toast has `left:50%` and no
`width:max-content` on a phone, so it shrinks to fit the right half of the stage (197 px wide on a 393 px
iPhone 15) and grows tall (168 px), right over the middle of the map.

**Evidence.**
- `probes/p1-hint.cjs 'iPhone 15' 1` (first descent, the phone-panel hint): toast 8,147 to 385,245 CSS px;
  @ cell 186,230 to 208,252. 15 of the @'s 22 px are under the toast, for all 7 one-second samples. Clear
  box at the time: `inset {top:45, bottom:162}`: the toast is not counted. Screenshot `phone/p1-iPhone15-1.png`.
  JUDGE: re-run, the same numbers exactly (toast 8,147-385,245, @ top 230, inset top 45).
- `probes/p4-play.cjs` (320+ turns by touch per device; see item 4): toast over the @ in 37 per-step checks on
  iPhone 15 portrait (hint), 4 on iPhone 15 landscape (lore toast), 0 on Pixel 7 portrait. (JUDGE: not re-run.)
- `probes/p1b.cjs` (seed `toast-r10`, depth 1, 16 one-second samples, both toasts): samples with a toast over
  the @ / samples with a toast up, by variant:

| phone, Text size | base | V1 inset only | V5 = V1 + lore width (chosen) | V4 = V5 + toast over the chip |
|---|---|---|---|---|
| iPhone 15, Normal | 4/14 (gap -85 px) | 0/14 (+4) | 0/14 (+47) | 0/14 (+80) |
| iPhone 15, Large | 14/14 (-97) | 4/14 (-10) | 0/14 (+25) | - |
| Pixel 7, Normal / Large | 0/14 / 0/14 | 0 / - | 0 (+143) / 0 (+122) | - |
| iPhone SE 3rd gen, Normal / Large | 14/14 / 14/14 | - | 0 (+52) / 0 (+29) | - |
| iPhone SE 1st gen (320 px), Normal | 14/14 (-153) | 4/14 (-65) | 4/14 (-1) | 0/14 (+35) |
| iPhone SE 1st gen, Large | 14/14 (-161) | 14/14 (-79) | 14/14 (-24) | 0/14 (+18) |
| iPhone 15 landscape, Normal / Large | 4/14 / 4/14 | 0 / 0 | 0 (+74) / 0 (+75) | - |
| iPhone SE landscape / SE 3rd landscape | 14/14 / 4/14 | - | 0 (+61) / - (V3: 0) | - |
| Pixel 7 landscape | 0/14 (+2) | 0 | 0 (+94) | - |

  JUDGE: re-ran base and V5 for iPhone 15 Normal and Large, the 1st-gen SE Normal and iPhone 15 landscape
  Normal: every cell matches the table (4/14 -85, 14/14 -97, 14/14 -153, 4/14 -43 base; 0 +47, 0 +25,
  4/14 -1, 0 +75 V5; lore toast 197x168 base, 377x109 V5; camShift 2.36-2.89 cells; 0 errors).
  JUDGE: the prototype (`fix1-proto.js`) measured the toast's box at the moment it was added, while it is
  still 8 px up (`translate(-50%,-8px)`), plus 4. The design adds TOAST_SLIDE on top, so the built inset is
  8 px larger than what was measured: the gaps above are a lower bound for the build, and the 1st-gen SE
  figure on the build is unknown (it may clear at Normal; unmeasured).

**Change (V5).**
1. `src/ui-touch.js`, `P.syncInset`: count an open toast, as round nine counted the Lightview key.
   ```js
   // A hint or a Lore of Ruin find, under the strip (src/ui-guide.js hintToast, src/ui-lore.js): you stay
   // below it while it shows. It slides TOAST_SLIDE px down as it comes in: measured where it will stop.
   let toastH = 0;
   if (this.phone && stage) for (const id of ['hint-toast', 'lore-toast']) {
     const el = $(id);
     if (el) toastH = Math.max(toastH, Math.round(el.getBoundingClientRect().bottom - stage.getBoundingClientRect().top) + TOAST_SLIDE + 4);
   }
   const top = Math.max(stripH, lvH, toastH);
   ```
   with `export const TOAST_SLIDE = 8; // both toasts come in from translateY(-8px)` at the top of the file.
   JUDGE: checked. `stage` is already read in syncInset; ui-touchctl.js wraps syncInset and copies
   `r.inset.top` into `baseInsetTop`, so the pad's inset keeps the toast's top. A re-measure while the
   toast is fully in (the strip's ResizeObserver, renderGuide with the card open) gives 8 px more than at
   its arrival: a nudge of under 0.2 cell, acceptable. A hint hidden while aiming
   (style.css:451, `#stage:has(> #banner.aiming:not([hidden])) #hint-toast{visibility:hidden}`) still counts; harmless, the aiming banner pushes the top anyway.
2. `src/ui-touch.js`, `P.installTouch`, beside the strip's ResizeObserver: one observer catches a toast
   coming and going by every route (its timer, its ×, a hint's `until()`, a lore toast yielding to a hint):
   ```js
   // A toast coming or going (either kind, any way) moves the clear box.
   if (typeof MutationObserver === 'function' && stage) new MutationObserver(() => { if (this.phone) this.syncInset(); }).observe(stage, { childList: true });
   ```
   JUDGE: checked. Both toasts are direct children of `#stage` (`stage.appendChild`), so `childList` without
   `subtree` sees them. Other direct children that come and go are rare (the arrival card once a depth, the
   pad, the tray, the Lightview key and the guide card once), so this adds no layout read per turn; syncInset
   adds or removes no child of the stage, so the observer cannot loop.
3. `css/style.css`, PHONE block: JUDGE: this edits the existing rule at line 358
   (`#stage #lore-toast{top:calc(var(--strip-h, 0px) + 8px);max-width:calc(100% - 16px)}`) by adding
   `;width:max-content`. It is not a new rule.

**Rejected.** The toast moving clear of the @ instead (to the bottom: it would sit on the pad, z 6 over z 3,
and block movement for 7 s). V4, the toasts over the guide chip: clears even the 2016 SE at Large, but
undoes round nine's deliberate review fix (commit 75d402b) for one 4-inch phone. Raising `insetBox`'s
half-the-view cap: changes every inset. A shorter toast on phones: changes the teaching text.

**Teaching.** None new: a fix. CHANGELOG, under the round's Fixes: "On a phone the camera keeps you below a
hint or a Lore of Ruin find while it shows (the first hint sat on you on an iPhone), and a find's card is as
wide as the screen allows instead of a tall half-width column."
JUDGE: MODDING.md is not "none". Its "The camera's clear box" paragraph (MODDING.md about line 5239) lists
what `ui.syncInset()` counts ("the strip, an open guide card and, on a phone, the Lightview key under the
strip"); add "and an open hint or Lore of Ruin toast". The standing docs rule needs it, and a modder adding an
overlay reads that list.

**Bot.** Bot ignores it (UI only).

**Tests (tools/test-touch.mjs; each fails on the base).**
- `fixes10: an open hint or lore toast pushes the clear box below it on a phone`: a fake `document`
  (as the pad test at test-touch.mjs:458 does): `stage` rect top 44, `hud-strip` height 45, `hint-toast`
  rect bottom 245, a `play` with `style.setProperty`, and null for everything else (JUDGE: the wrapped
  syncInset also calls `syncTouchInset`, which asks for `pad`, `lantern-tray` and `banner`; null is fine).
  `ui = Object.create(UI.prototype)`, `phone = true`, `r = { inset: {} }`; `ui.syncInset()` gives
  `r.inset.top === 245 - 44 + 8 + 4` (213; base gives 45); the same with `lore-toast` alone; with neither,
  45; with `phone = false`, 0.
- Source: the MutationObserver line in `installTouch`.
- CSS: the PHONE block has `#stage #lore-toast{...;width:max-content}`.

**Save.** None. **Balance.** None.

**Measure (rule fixed now).** Re-run `p1b.cjs base,<built>` on the 12 cases above and `p4-play.cjs` on the
three devices. Ship if: 0 samples with a toast over the @ on iPhone 15, Pixel 7 and iPhone SE 3rd gen,
portrait and landscape, at Normal and Large; the 1st-gen SE no worse than base; the camera back within
0.1 cell of where it was within 1 s of the toast going; 0 console errors. If the 1st-gen SE at Large stays
covered (-24 px measured with the prototype), say so in the CHANGELOG's tested-on note, not in player text.
JUDGE: the probe patches the prototype in; for the build, run `p1b.cjs base` against a server of the built
tree (no `fix1-*` script tags), and report the 1st-gen SE numbers as measured, not as -1/-24.

**Size** S. **Verdict: do.**

---

## 2. The "Help (?)" tip left up after Esc

**Problem.** Closing a sheet sends focus back to what opened it (`UI.closeModal` then `focusOpener`). After an
Esc, Chromium counts that programmatic focus as `:focus-visible`, so `src/ui-tips.js`'s focusin handler shows
the opener's tip. Nothing moves focus again, so the tip hangs until the next turn, a focus move or a second
Esc.

**Evidence.** `probes/p2-helptip.cjs` (base) and `p2-helptip.cjs fix`; `probes/p2b.cjs` for the
mouse-moved-away case.

| scenario | base: tip | fix: tip | focus after (both) |
|---|---|---|---|
| desktop: click ?, move the mouse off it, Esc (p2b) | "Help (?)", still up after more mouse moves | none | #b-help |
| desktop: Tab to ?, Enter, Esc | "Help (?)" | none (Tab then shows "Title screen" on #b-menu) | #b-help, focus-visible |
| desktop: ? key, Esc | none | none | body |
| desktop: click ?, click "Back to the dark" | none | none | #b-help |
| iPhone 15: tap ?, Esc (a hardware key) | "Help (?)" | none | #b-help |
| iPhone 15: tap ?, tap "Back to the dark" | none | none | #b-help |
| iPhone 15: tap ?, tap the backdrop | none | none | #b-help |

Desktop "click ?, Esc" with the mouse still resting on ? shows the tip in both: the hover tip; not a bug.
JUDGE: re-ran `p2-helptip.cjs` and `p2-helptip.cjs fix`: every p2-helptip row above reproduces, base and
fix, including the Tab-after-close tip and focus staying on #b-help. p2b not re-run.

**Change.** `src/ui.js`, `focusOpener`, its last line:
```js
// Focus going back is not the keyboard moving it: no tip comes up (src/ui-tips.js reads quietFocus), or
// "Help (?)" hangs over the screen after Esc. The next Tab shows tips again.
if (el && !el.disabled && el.getClientRects().length) { const q = UI.quietFocus; UI.quietFocus = true; try { el.focus({ preventScroll: true }); } finally { UI.quietFocus = q; } }
```
JUDGE: checked. `UI.quietFocus` is read only in ui-tips.js's focusin (line 103); the other caller
(ui.js:1154) already sets it around focusOpener and resets it to false, and the nested save/restore keeps
that right.

**Rejected.** Not returning focus on touch; blurring after Esc; hiding tips in `closeModal` (the tip comes
from the focusin after it).

**Teaching.** None (a fix). CHANGELOG: "Closing a sheet no longer leaves the button's tip hanging (Help's
"Help (?)" after Esc); focus still goes back to it, and Tab shows tips as before." Docs: the code comment;
MODDING.md none (no API change).

**Bot.** Bot ignores it (UI only).

**Tests (tools/test-touch.mjs, in the fixes10 group; fails on the base).** `fixes10: focus going back is
quiet`: stub `globalThis.document = { getElementById: () => null }` (restore it in `finally`);
`ui = Object.create(UI.prototype)`;
`r = { el: { isConnected: true, disabled: false, getClientRects: () => [1], focus() { seen = UI.quietFocus; } }, box: 'x', sel: null, i: -1 }`;
`ui.focusOpener(r)` gives `seen === true` (base: false), and `UI.quietFocus === false` afterwards (also when
it was false before and when `focus` throws: wrap that call in `assert.throws`).

**Save / balance.** None.

**Measure (rule fixed now).** Re-run `p2-helptip.cjs` and `p2b.cjs` on the build. JUDGE: the rule, spelled
out: no tip in all seven non-hover scenarios (p2b's mouse-off Esc; Tab, Enter, Esc; ? key, Esc; click
Close; iPhone tap ?, Esc; tap Close; tap backdrop); focus on #b-help in every row except "? key, Esc"
(body); Tab after the Tab-Enter-Esc close shows "Title screen". Any row failing: do not ship.

**Size** S. **Verdict: do.**

---

## 3. Drag the map to look around

**Problem.** On a phone you cannot see past the edge of the view without walking (or pinching out to zoom
14, or opening the drawer's minimap): a one-finger drag is thrown away, because the reducer's `'moved'`
phase outputs `'cancel'` and then nothing. JUDGE: the evidence shows the gesture does nothing; it does not
show players asking for it. It stays "do" because the change lives in a gesture that currently does
nothing, so it cannot break a tap, a hold or a pinch that works today (checked in the tests and the measure),
and drag-to-look is what every map app teaches.

**Evidence.** `probes/p3-pan.cjs` (base): a 120 x 30 px one-finger drag on the map leaves the camera where it
was; no turn passes; a pinch from 80 to 160 px zooms 22 to 44; the right-edge swipe opens the drawer. With a
prototype (`probes/pan-proto.js`): the same drag moves the camera by (-5.45, -1.36) cells (= 120/22, 30/22),
passes no turn; a hold afterwards reads the held square; a pinch keeps the offset; the pad's wait brings the
view back (pan 0); the edge swipe opens the drawer with no pan. `probes/p9-pantap.cjs`, 8 seeds: a drag
never produced a click or a turn; a tap 80 ms after a drag walked 8/8 without a swallow, 0/8 with a 600 ms
swallow. So the design has no swallow after a drag.
JUDGE: re-ran. `p9-pantap.cjs pan-proto-noswallow.js`: 8/8 no turn from the drag, 8/8 the tap walked.
`p3-pan.cjs fix` the first time: the drag moved nothing and the hold showed no card, because the district
arrival card was still up (0.8 s after the sheets closed) and its plate (pointer-events:auto) took the
touches (screenshot `judge-phone/out/p3-fix-dragged.png`). With the card hidden first (I added
`hideDistrictCard(true)` to my copy of the probe), the prototype gives exactly (-5.45, -1.36), the hold
reads "Rock wall", the pinch keeps the pan, the wait recentres (pan 0), the edge swipe opens the drawer with
pan 0. So: the builder's copy of p3-pan.cjs must hide the card before the drag, and this is more evidence
for 4a.

**Change.**
1. `src/ui-touchctl.js`, `touchGesture`, `case 'move'`: a finger that wanders past MOVE_PX pans:
   ```js
   if (s.ph === 'down' && ev.id === s.id && Math.hypot(ev.x - s.x0, ev.y - s.y0) > MOVE_PX) { s.ph = 'moved'; s.lx = ev.x; s.ly = ev.y; return { state: s, out: { pan: [ev.x - s.x0, ev.y - s.y0] } }; }
   if (s.ph === 'moved' && ev.id === s.id) { const d = [ev.x - s.lx, ev.y - s.ly]; s.lx = ev.x; s.ly = ev.y; return { state: s, out: { pan: d } }; }
   ```
   `'up'` from `'moved'` still returns null (no tap, no swallow). A second finger still turns it into a pinch
   (the `n() === 2` branch), and a held finger (`'held'`) never pans. Header comment: `out` may also be
   `{ pan: [dx, dy] }` (pixels since the last one). JUDGE: checked against the reducer; the `'moved'` branch
   must stay before the pinch branch, as written.
2. `feed` in `installTouchControls`: `else if (o && typeof o === 'object' && o.pan) { clearTimeout(timer); timer = 0; if (!edge && this.game?.level) this.r.panBy(-o.pan[0] / this.r.zoom, -o.pan[1] / this.r.zoom); }`
   (it must clear the hold timer: today the `'cancel'` out does that). The map's pointerdown sets
   `edge = !!this.phone && e.clientX >= map.getBoundingClientRect().right - EDGE_PX` for the first finger
   (`import { EDGE_PX } from './ui-touch.js'`). JUDGE: `this.phone &&` added: the edge swipe exists only on
   a phone (ui-touch.js returns early otherwise), so a tablet's edge should pan.
3. `src/render.js`: `this.pan = { x: 0, y: 0 }` in the constructor, `setGame` and the `'level'` event;
   `camAim`'s `out()` adds the pan; and `panBy(dx, dy)`:
   ```js
   // Look around by touch (src/ui-touchctl.js): the view moves dx, dy cells at once, following the finger
   // without the glide, its middle kept on the level. The next move sets pan back to 0 and the camera glides home.
   panBy(dx, dy) {
     const lv = this.g?.level; if (!lv || !this.cam) return;
     const x = Math.max(0, Math.min(lv.w - 1, this.cam.x + dx)) - this.cam.x, y = Math.max(0, Math.min(lv.h - 1, this.cam.y + dy)) - this.cam.y;
     this.cam.x += x; this.cam.y += y; this.pan.x += x; this.pan.y += y;
   }
   ```
   JUDGE: `out()` must read `this.pan?.x || 0` and `this.pan?.y || 0`. The existing test "camAim keeps you
   in the middle of the clear box" (test-touch.mjs:247) calls `Renderer.prototype.camAim.call({ W, H, inset })`
   with no `pan`; a bare `this.pan.x` throws there.
4. `src/ui-touchctl.js`, its `after` wrapper: the next move, wait or run step recentres:
   ```js
   const k = g?.player ? `${g.s.depth}:${g.s.turn}:${g.player.x},${g.player.y}` : '';
   if (k !== this.panKey) { this.panKey = k; if (this.r) this.r.pan = { x: 0, y: 0 }; }
   ```
   (closing a sheet or opening the drawer calls `after()` without a turn: the view stays where you looked.)
Mouse, pen and keyboard play unchanged (`feed` only takes `pointerType === 'touch'`). Inspect, edge arrows,
aiming and tap-to-travel all read `r.cam`, so they follow the panned view (a tap on something you panned to
travels there). JUDGE: checked: the camera glides every frame (ui.js rAF loop, render.js frame), `#map` has
`touch-action:none`, and `cellAt` reads `r.cam`.

**Rejected.** A look-mode button; swallowing the click after a drag (ate the next real tap 8/8); a pan that
springs back on lift; recentring on a timer.

**Teaching.**
- Hint (`src/data/hints.js`, after `'touch'`): `{ id: 'touch-pan', when: (g, e) => tick(e) && (g?.s?.depth || 0) >= 2 && !!g.touchControls, text: 'Drag the map with one finger to look around. Your next step brings the view back to you.' }`.
  JUDGE: the plan's `(g.s.depth || 0)` throws on the stub `{}` that test-hints.mjs ("every when() runs
  against a stub game without throwing") feeds every hint with a tick; use `g?.s?.depth`. The text passes
  the other hint checks (88 characters, ends with a full stop, no key, no American spelling).
- Help, Touch tab: "<b>Pinch</b> the map to zoom." becomes "<b>Pinch</b> the map to zoom, <b>drag</b> it to
  look around." JUDGE: measured with `tabText`: 272 words now, so 277 after (limit < 280; only 2 to spare
  for later rounds).
- What's new, the access line: "With a finger, hold anything to read it, pinch to zoom, drag the map to look
  around, walk with the move pad, ...". JUDGE: the access line belongs to the `sweep-1` card, which returning
  players have already dismissed; without a WHATS_NEW_ID bump this line reaches only people who have not
  seen the card yet. The bump is the round's single call across areas; if the round does not bump, the
  CHANGELOG must say the hint is the in-game teaching. Keep the words the access test checks.
- README, "Playing with a finger" (README.md line 88): "and pinch the map to zoom (a phone starts a little
  further out), or drag it to look around; your next step brings the view back." CHANGELOG: "**Look around
  on a phone.** Drag the map with one finger to see past the edge of the view; your next step, wait or run
  brings it back. A tap, a hold, a pinch, the pad and the edge swipe for the panel work as before." For
  modders: `renderer.pan` and `renderer.panBy(dx, dy)`. JUDGE: MODDING.md does have the place: the "camera's
  clear box" paragraph (about line 5239) that names `camAim`; add a sentence there.

**Bot.** Bot ignores it (UI only; `touchControls` is never set in the sim, so the hint never fires there).

**Tests (tools/test-touch.mjs; each fails on the base).**
- Reducer: a 12 px move now outputs `[{ pan: [12, 0] }]` and nothing on lift (the assertion at line 378
  changes from `['cancel']`); a drag of 10 moves sums its `pan` outputs to the whole displacement; a hold then
  a move outputs no pan; a pan then a second finger outputs `'pinch-start'` and no pan after; 8 px is still a
  tap. The 500-sequence fuzz also asserts no touch both pans and taps or holds.
- `Renderer.prototype.camAim.call({ W, H, inset: {}, pan: { x: 2, y: -1 } }, g, pp, cs)` is the unpanned aim
  plus (2, -1); and the existing 300-case camAim test still passes with no `pan` (JUDGE: guards the `?.`).
  `panBy` on `{ g: { level: { w: 40, h: 20 } }, cam: { x: 38, y: 1 }, pan: { x: 0, y: 0 } }` by (5, -5) stops
  at (39, 0) and pan is (1, -1).
- Source: the `after` wrapper's `panKey` reset; `feed` ignores a pan that started in the EDGE_PX strip on a
  phone.
- The `touch-pan` hint: false without `touchControls`, false at depth 1, true at depth 2 with it; no
  "press/hover/click" in its text; `when({}, { t: 'tick' })` does not throw (test-hints covers it too). The
  Touch tab contains "drag" and stays under 280 words.

**Save.** None (pan is never saved). **Balance.** None.

**Measure (rule fixed now).** On the build, `p3-pan.cjs` (JUDGE: with `hideDistrictCard(true)` before the
first drag, and run once more without it after 4a is built, to see the drag under the card send it away and
pan) and `p9-pantap.cjs` on iPhone 15, Pixel 7 and iPhone 15 landscape. Ship only if all hold: a 100 px drag
moves the camera 100/zoom cells (within 0.1) and passes no turn, 8/8 seeds; a tap 80 ms after a drag walks,
8/8; a hold after a drag reads the held square; a pinch during or after a drag zooms and pans no further;
one pad wait brings the camera within 0.1 cell of the unpanned aim inside 1 s; an edge swipe opens the drawer
with pan 0; a press-and-drag on the pad pans 0; 0 console errors; test-touch's existing camAim test passes.
Real iOS Safari (click after a moved touch, implicit capture) is unverified: say so in the CHANGELOG's
tested-on note.

**Size** M (about 25 lines plus tests and teaching). **Verdict: do.**

---

## 4. Played by touch: what else I reproduced

**How I played.** `probes/p4-play.cjs <device> <tag> 320` drives a descent with touch only and checks every
overlay against the drawn @ after each step. Results: `phone/p4-i15p.json`, `p4-i15l.json`, `p4-px7.json`.

| device (CSS px) | turns | runs (deaths) | deepest | over the @ (per-step checks) | cut off | < 44 px in play | errors |
|---|---|---|---|---|---|---|---|
| iPhone 15 portrait 393x659 | 320 | 1 (0) | 1 | hint toast 37, held card 1 | 0 | 0 | 0 |
| iPhone 15 landscape 734x343 | 366 | 2 (1) | 2 | lore toast 4, held card 4 | 0 | 0 | 0 |
| Pixel 7 portrait 412x839 | 340 | 1 (0) | 2 | 0 | 0 | 0 | 0 |
| (item 1 prototype) same three | 320 / 323 / 340 | | | toasts 0; held card 1 / 4 / 1 | 0 | 0 | 0 |

Caveat: the touch bot stayed on depths 1-2; deeper districts, shops and the Dawn Road were not reached by
touch. JUDGE: not re-run; the town board's "Give up" buttons (see 4b) are one thing it never reached.

### 4a. The arrival card on touch (do-small, S)

**Problem.** The district card covers the @ for about 3 s on every new depth (desktop too, by design). A key
sends it away and still acts (`cardPassKey`), but on touch: a pad tap acts and the card stays; and where the
card's plate (pointer-events:auto) lies over the pad, the tap only dismisses it and the step is lost.
JUDGE: and while it is up, the plate (337 x 218 px on iPhone 15, over the middle of the map) also takes a
hold and a drag on the map: in my first p3-pan run both did nothing.

**Evidence.** `p8-card.cjs`, seed `card-r10`, tapping the pad's middle 0.7 s after arrival:

| device | plate over the pad? | after the pad tap |
|---|---|---|
| iPhone 15 | yes (plate bottom 408, pad top 392) | turn passed, card still up |
| iPhone SE 3rd gen | yes (412 vs 400) | turn passed, card still up |
| Pixel 7 | no | turn passed, card still up |
| iPhone 15 landscape | yes (plate 34-452 x 73-270, pad 10-162 x 181-333) | no turn: the tap only dismissed the card |

JUDGE: re-ran: iPhone 15, Pixel 7 and landscape reproduce exactly (same boxes, same outcomes). The SE 3rd gen
row did not: in my run the card was already gone at 0.7 s (plate null; the turn passed). Probe timing; it does
not change the decision.

**Change.** `src/ui-touchctl.js`, `installTouchControls`:
```js
// The arrival card (src/ui-districts.js) goes at a finger's first touch on the map, the pad or the bar,
// as it goes at a key, and the touch still acts: on touch its plate takes no touches.
for (const el of [stage, actions]) el?.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && this.districtCard) this.hideDistrictCard(); }, true);
```
and `css/style.css` (after the touch rules): `html.touch #district-card .plate{pointer-events:none}` (beats
ui-districts.js's injected `#district-card .plate{pointer-events:auto}` on specificity: 1,2,1 over 1,1,0).
JUDGE: checked: `this.districtCard` and `hideDistrictCard()` exist and mean that; `stage` and `actions`
are in scope there; a capture listener on the stage runs before the map's own capture listeners. The HP
strip is outside `#stage` (index.html), so a tap on it opens its sheet and leaves the card, which is fine.
JUDGE docs: update the header comment of src/ui-districts.js ("Any key or a click sends it away early") to
add "or a finger's first touch (src/ui-touchctl.js)".
**Rejected:** moving the card off the @ on phones. **Teaching:** none (a fix). CHANGELOG: "On a phone the
arrival card goes at your first touch, and the touch still acts (a pad tap under it was lost in
landscape)." **Bot:** ignores it. **Tests (fail on base):** source assertion for the listener; CSS assertion
for the rule. **Save/balance:** none. **Measure:** re-run `p8-card.cjs`: on all four devices the pad tap
passes a turn and the card is gone (JUDGE: a device where the card is already gone at 0.7 s counts as
"not measured", re-run it with a shorter wait); and `p3-pan.cjs` without hiding the card: the drag hides
the card and pans. On desktop a key still passes through (existing districts tests).

### 4b. Controls under 44 px on a finger (do-small, S)

**Evidence.** `p7-small.cjs` (iPhone 15; coarse pointer): the Chronicle's six tabs 36 px tall, the Character
sheet's two tabs (`#sheet .lore-tabs button{min-height:36px}`), the title's **Mods** `.btn.mini` 44x21, and
Text and hints' zoom − and + 42x44. The play screen and drawer: none. JUDGE: not re-run; the CSS agrees
(lore tabs min-height 36 in ui-lore.js; `.btn.mini{min-height:0}` at style.css:196).

**Change.** `css/style.css`, the `@media (pointer:coarse)` block (line 279):
`#modal #sheet .lore-tabs button,.chron .tabs button{min-height:44px}` `.btn.mini{min-height:44px}`
`#rd-zout,#rd-zin{min-width:44px}`. JUDGE: specificity checked: `#modal #sheet` beats the lore sheet's
injected `#sheet .lore-tabs button`; the Chronicle's injected `.chron .tabs button` sets no min-height, so
the plain selector is enough; the coarse block comes after `.btn.mini` at line 196, so it wins.
JUDGE: `.btn.mini` is not only the title's Mods button: it is also the Mods sheet's Turn on/off and Remove,
the town board's "Give up" in each held contract's row (src/ui.js about line 2134) and the title's "Reload to
play it" (src/ui-version.js). All are finger targets, so growing them is right, but they must be looked at.
**Teaching:** none. CHANGELOG: one clause in the fix line. **Bot:** ignores it.
**Tests (fail on base):** add the three selectors to "every control in the play screen is 44 px on a
finger" (test-touch.mjs:82, which reads the coarse block). **Measure:** `p7-small.cjs` lists nothing;
screenshots on iPhone 15 of the title, the Mods sheet with a mod loaded, and the town board with a held
contract (JUDGE: added) show no broken line.

### 4c. The Character sheet's way out (ask-user)

**Evidence.** `p6-sheets.cjs`: on iPhone 15 the Character sheet fills the screen (8,12 to 385,647) and its
only button out, "Close", is at y 1167, about 520 px below the fold; the only other way is a tap on the
12 px backdrop margin (a phone has no Esc, and the app handles no Back). Pixel 7: 1126 (viewport 839).
iPhone 15 landscape: 650 (viewport 343). Help's "Back to the dark" starts at 646 against a sheet bottom of
647 on iPhone 15 (1 px showing) and 375 vs 343 in landscape. JUDGE: not re-run; the backdrop close
(ui.js:400) and the no-Back claim agree with the code.
**Options:** JUDGE: the problem is real; the choice is how it looks, so ask, but narrowed:
(A) leave it: scrolling to the end is a normal phone gesture;
(C, recommended) on a phone, the last button row of the Character sheet and Help sticks to the sheet's
bottom while it scrolls (`position:sticky;bottom:0` with the sheet's background, on the Character sheet's
last `.btns` and `#sheet .help-foot`, inside the PHONE block; `#sheet` is the scroll box, so sticky works).
Weaker, listed for completeness: (B) a × in every sheet's top corner (the hardest reach one-handed, and one
more control on every sheet); (D) a wider top margin (costs every sheet's height).
If the user says "your call": build C. Tests: a CSS assertion in the PHONE block. Measure: `p6-sheets.cjs`
shows the way out in view without scrolling on the three devices for both sheets. CHANGELOG line if built.

### 4d. A held square's card over the @ (drop)

Reproduced 1-4 times per 320 turns: `placeInspect` keeps the card off the held square, not off you. The card
is what you asked for, and the next tap puts it away; keeping two squares clear would squeeze the card on
small phones. No change. JUDGE: agreed.

### 4e. The where line at Large (drop)

`p10-large.cjs` with forced values (depth 3, 12345 gold, turn 12345): the turn is cut with an ellipsis on
iPhone SE 3rd gen at Large and on the 1st-gen SE at both sizes; fine on iPhone 15, Pixel 7 and landscape.
How often real runs reach five-digit gold and turns at once: not measured (unsure). The ellipsis is tidy and
the turn is on the Character sheet. No change. JUDGE: agreed; it needs two forced conditions and a small phone.

---

## Order and totals

JUDGE: build 2, 1, 4a, 4b (all S, fixes, CHANGELOG lines; MODDING.md line for 1; the ui-districts.js
comment for 4a), then 3 (M, with its teaching and the two code fixes above). 4c waits for the user (C if
"your call"). About 12 assertions in `tools/test-touch.mjs`. No SAVE_VERSION change, no sim change, no
balance run needed (engine untouched); run the full test suite and the bench once as the round's guard.
