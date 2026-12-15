// How fast things go on screen. Installed into the UI class with one line at
// the bottom of src/ui.js.
//
// 1. Auto-explore pace. Exploring, travelling and resting take one step per
//    tick; this sets the wait between ticks. Three settings, chosen under
//    *Sound and motion* on the title screen (kept in the meta store as autoPace):
//      calm     the old fixed pace, 45 ms a step
//      brisk    (default) 15 ms a step over ground you have already seen, slowing
//               towards 45 ms when a step shows you a lot that is new
//      instant  no wait at all while nothing is in view; brisk otherwise
//    Resting always plays as instant while nothing is in view (Playability P11).
// 2. A performance meter for anyone tuning the renderer: Ctrl+Shift+P shows
//    frame time, frames a second, the time the last turn took and the time the
//    screen took to catch up with it (UI.after: the panels and the log). On a
//    phone, with no keyboard, ?perf in the address turns it on (group 14).

import { Game } from './game.js';

export const PACE = {
  calm: 45, // ms a step
  brisk: 15, // ms a step over seen ground
  briskMax: 45, // ...up to this when a step shows a lot of new ground
  msPerNewTile: 2, // how much each newly seen tile slows the next step
  reduced: 10, // with Reduce motion on (as before)
  instantBatch: 6, // Instant: at most this many steps between screen updates...
  instantBudget: 12, // ...and no more than this many ms of them
};
export const PACE_NAMES = { calm: 'Calm', brisk: 'Brisk', instant: 'Instant' };
const PACE_HINT = {
  calm: 'A steady 45 ms a step, the old way.',
  brisk: 'Quick over ground you know, slower when something new comes into view.',
  instant: 'No waiting at all while nothing is in sight.',
};

// The wait before the next automatic step (pure, so it can be tested).
// newTiles: tiles first seen on the last step; anything: a monster is in view.
// rest: resting, which plays at Instant's pace whatever the setting while
// nothing is in view (Playability P11: a long rest is waiting, not watching).
export function paceDelay(mode, newTiles, anything, reduced = false, rest = false) {
  if (rest && !anything) return 0;
  if (reduced) return PACE.reduced;
  if (mode === 'calm') return PACE.calm;
  if (mode === 'instant' && !anything) return 0;
  return Math.min(PACE.briskMax, PACE.brisk + PACE.msPerNewTile * Math.max(0, newTiles));
}

const METER_CSS = `#perf-meter{position:fixed;top:58px;left:10px;z-index:50;pointer-events:none;padding:6px 9px;border-radius:6px;
  background:#0b0d0fd8;border:1px solid #ffffff22;color:#cfe8c8;font:500 12px/1.45 "JetBrains Mono","DejaVu Sans Mono",monospace;white-space:pre}
#perf-meter .bad{color:#ff8a6a}`;

export function installPaceUi(UI) {
  const P = UI.prototype;

  // ---------- auto pace ----------
  P.autoPace = function () { return PACE_NAMES[this.meta?.autoPace] ? this.meta.autoPace : 'brisk'; };
  P.autoDelay = function () {
    const g = this.game, lv = g?.level;
    if (!lv) return PACE.calm;
    let seen = 0;
    for (let i = 0; i < lv.seen.length; i++) if (lv.seen[i] === 1) seen++; // seen with your own eyes, not only mapped
    const was = this._paceSeen && this._paceSeen.lv === lv ? this._paceSeen.n : seen;
    this._paceSeen = { lv, n: seen };
    const anything = g.visibleMonsters().some((m) => !g.harmless(m));
    return paceDelay(this.autoPace(), seen - was, anything, !!this.r?.reduced, this.auto?.label === 'Resting');
  };

  // Instant, with nothing in view: several steps between screen updates (the
  // browser's own drawing costs more than the steps do). Stops early on anything
  // the auto loop itself would stop for.
  const runAuto = P.runAuto;
  P.runAuto = function (step, ...rest) {
    const resting = rest[0] === 'Resting'; // rest batches as Instant does, whatever the setting (P11)
    const batched = () => {
      const g = this.game;
      let r = step();
      if (this.autoPace() !== 'instant' && !resting) return r;
      const t0 = performance.now();
      for (let k = 1; k < PACE.instantBatch && r === null && performance.now() - t0 < PACE.instantBudget; k++) {
        if (g.interrupt || g.s.over || g.s.pendingPerks || g.s.pendingChoice || g.s.shop || g.fx.some((e) => e.t === 'level' || e.t === 'card')) break;
        if (g.visibleMonsters().some((m) => !g.harmless(m))) break;
        r = step();
      }
      return r;
    };
    return runAuto.call(this, batched, ...rest);
  };

  // The setting, on the Sound and motion sheet (src/audio.js), under its toggles.
  const showSound = P.showSound;
  if (showSound) P.showSound = function (...a) {
    const r = showSound.apply(this, a);
    const btns = document.querySelector('#sheet .btns');
    if (!btns || document.getElementById('snd-pace')) return r;
    const row = document.createElement('div');
    row.className = 'snd';
    row.style.cssText = 'display:grid;grid-template-columns:11em minmax(0,1fr) 3.5em;align-items:center;gap:2px 14px;margin:10px 0';
    const draw = () => {
      const cur = this.autoPace();
      row.innerHTML = `<label id="snd-pace-l">Auto-explore pace</label>
        <span id="snd-pace" role="group" aria-labelledby="snd-pace-l" style="display:flex;gap:6px;flex-wrap:wrap">${Object.entries(PACE_NAMES).map(([k, n]) => `<button class="btn" data-pace="${k}" aria-pressed="${k === cur}" style="min-width:5em${k === cur ? ';border-color:var(--accent,#ffb860);color:var(--accent,#ffb860)' : ''}">${n}</button>`).join('')}</span><span></span>
        <small style="grid-column:2 / 4;color:var(--dim);font-size:14px">${PACE_HINT[cur]} Exploring, travelling and resting.</small>`;
      for (const b of row.querySelectorAll('[data-pace]')) b.onclick = () => {
        this.meta.autoPace = b.dataset.pace;
        this.saveAudioMeta ? this.saveAudioMeta() : null; // writes the whole meta store
        draw();
        row.querySelector(`[data-pace="${b.dataset.pace}"]`)?.focus();
      };
    };
    draw();
    btns.parentNode.insertBefore(row, btns);
    return r;
  };

  // ---------- the performance meter (Ctrl+Shift+P) ----------
  P.togglePerfMeter = function () {
    if (this.perf) {
      clearTimeout(this.perf.raf);
      this.perf.el.remove();
      if (this.perf.frame) this.r.frame = this.perf.frame;
      if (this.perf.act) Game.prototype.act = this.perf.act;
      delete this.after; // the instance's timing wrapper; the class's after shows through again
      this.perf = null;
      return false;
    }
    if (!document.getElementById('perf-meter-css')) {
      const st = document.createElement('style');
      st.id = 'perf-meter-css'; st.textContent = METER_CSS;
      document.head.appendChild(st);
    }
    const el = document.createElement('div');
    el.id = 'perf-meter';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    const perf = this.perf = { el, frames: [], gaps: [], last: 0, turnMs: null, turns: [], frame: this.r.frame };
    // Time the renderer's frame, and the gap between frames (for frames a second).
    const frame = this.r.frame;
    this.r.frame = (...a) => {
      const t0 = performance.now();
      const r = frame.apply(this.r, a);
      const t1 = performance.now();
      perf.frames.push(t1 - t0);
      if (perf.last) perf.gaps.push(t0 - perf.last);
      perf.last = t0;
      if (perf.frames.length > 120) perf.frames.shift();
      if (perf.gaps.length > 120) perf.gaps.shift();
      return r;
    };
    // Turn time: a player action and the world's reply (Game.act), while the meter is up.
    const act = Game.prototype.act;
    perf.act = act;
    Game.prototype.act = function (...a) {
      const t0 = performance.now();
      const r = act.apply(this, a);
      if (r) { perf.turnMs = performance.now() - t0; perf.turns.push(perf.turnMs); if (perf.turns.length > 60) perf.turns.shift(); }
      return r;
    };
    // The screen's part of a turn: everything UI.after redraws.
    perf.ui = [];
    const after = Object.getPrototypeOf(this).after;
    this.after = function (...a) {
      const t0 = performance.now();
      const r = after.apply(this, a);
      perf.ui.push(performance.now() - t0); if (perf.ui.length > 60) perf.ui.shift();
      return r;
    };
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const peak = (a) => (a.length ? Math.max(...a) : 0);
    const show = () => {
      const fps = avg(perf.gaps) ? 1000 / avg(perf.gaps) : 0;
      const ft = avg(perf.frames), turn = avg(perf.turns);
      const g = this.game;
      el.innerHTML = `frame  ${ft.toFixed(2)} ms  (worst ${peak(perf.frames).toFixed(1)})\n`
        + `<span class="${fps && fps < 50 ? 'bad' : ''}">fps    ${fps.toFixed(0)}</span>\n`
        + `turn   ${perf.turnMs == null ? '-' : perf.turnMs.toFixed(2) + ' ms'}  (avg ${turn.toFixed(2)})\n`
        + `screen ${avg(perf.ui).toFixed(2)} ms  (worst ${peak(perf.ui).toFixed(1)})\n`
        + `zoom   ${this.r.zoom}${g ? `   depth ${g.s.depth}   monsters ${g.s.monsters.length}` : ''}`;
      perf.raf = setTimeout(show, 250);
    };
    show();
    return true;
  };
  // The shortcut is listened for from the first boot on (before the UI's own keys).
  const boot = P.boot;
  P.boot = function (...a) {
    if (!this._perfKey && typeof addEventListener === 'function') {
      this._perfKey = (e) => {
        if (!((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'P' || e.key === 'p'))) return;
        e.preventDefault(); e.stopPropagation();
        this.togglePerfMeter();
      };
      addEventListener('keydown', this._perfKey, { capture: true });
      // ?perf in the address: the meter from the start, for a phone with no keyboard.
      if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf') && !this.perf) this.togglePerfMeter();
    }
    return boot.apply(this, a);
  };
}
