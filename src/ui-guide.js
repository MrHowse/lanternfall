// The new-player experience, in the UI: the guided first run (a lamplighter's
// three lines in Emberwell, then six small objectives through the first two
// depths), contextual hints (the rules live in src/hints.js), the Text and hints
// settings, stat tooltips on the HUD and the character sheet, personal bests on
// the game-over screen, and the title screen's 'Guided descent' button.
// Installed with one line at the bottom of src/ui.js: installGuideUi(UI).
//
// Run state (saved with the run): s.guide = { obj: { id: turn }, lamp: { id,
// said, at, start }, hidden, done, packed? }. The lamplighter is an ordinary townsfolk
// monster held still (status.asleep) so its own turns draw nothing from the
// game's random numbers; the UI walks it over and lets it go when it is done.
import { pickHint, showHint } from './hints.js';
import {
  HINT_TOAST_MS, GUIDE_LINES, GUIDE_SPEAKER, GUIDE_WALK_TURNS, GUIDE_LINE_GAP, GUIDE_NEAR, GUIDE_FAR,
  GUIDE_MAX_DEPTH, OBJECTIVES, GUIDE_DONE, FIRST_BUILD, CHOOSE_WHY, GUIDE_TOWN_ONLY, GUIDE_CALL_DOWN, GUIDE_FAR_ABOVE,
} from './data/hints.js';
import { attrEffects, ATTRS, ATTR_NAMES, MAX_DEPTH, xpNeed } from './game.js';
import { T } from './tiles.js';
import { idx, inside, tileAt } from './mapgen.js';
import { DIAL } from './lantern.js';
import { META_KEY } from './store.js';
import { OIL_FLASK } from './data/items.js';
import { diceRange } from './rng.js';
import { BUBBLE_MS } from './render-bubble.js';
import { loadoutsOf, loadoutOpen, loadoutAt } from './mastery.js';
import { MASTERY_TEXT } from './data/mastery.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));
const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '±0');
const pct = (f) => Math.round(f * 100);
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const FONT_SIZES = { small: 'Small', normal: 'Normal', large: 'Large' };
const GUIDE_DONE_TURNS = 12; // how long the card says GUIDE_DONE before it goes

// What an attribute at value v does, in one line of numbers (creation tooltips, HUD).
export function attrLine(k, v) {
  const A = attrEffects({ might: 10, agility: 10, wits: 10, grit: 10, [k]: v });
  switch (k) {
    case 'might': return `${signed(A.dmg)} melee damage, throws reach ${8 + A.throwRange} tiles${A.throwDmg ? ` for ${signed(A.throwDmg)} damage` : ''}`;
    case 'agility': return `${signed(A.acc)} accuracy, ${signed(A.dodge)} dodge (against arrows too)`;
    case 'wits': return `${A.oilSave ? `${Math.abs(pct(A.oilSave))}% ${A.oilSave > 0 ? 'less' : 'more'} oil burnt` : 'oil burnt as normal'}, ${signed(pct(A.xp - 1))}% experience${A.wandSave ? `, ${pct(A.wandSave)}% free zaps` : ''}${A.identify ? `, ${pct(A.identify)}% chance to recognise a potion or scroll` : ''}${A.trapSense > 0 ? `, senses traps within ${1 + Math.trunc(A.trapSense / 2)} tiles` : A.trapSense < 0 ? ', spots traps only in your own light' : ''}`;
    case 'grit': return `${signed(A.hp)} health, healing ${signed(pct(A.regen - 1))}%, poison lasts ${signed(pct(A.poison - 1))}%${A.levelHp ? `, ${signed(A.levelHp)} health a level` : ''}`;
    default: return '';
  }
}

// Personal bests from the Chronicle's records: { deepest, score, fastest } (each a record or null).
export function personalBests(records = []) {
  let deepest = null, score = null, fastest = null;
  for (const r of records) {
    if (!r) continue;
    if (!deepest || (r.deepest || 0) > (deepest.deepest || 0)) deepest = r;
    if (!score || (r.score || 0) > (score.score || 0)) score = r;
    if (r.won && (!fastest || (r.turn || Infinity) < (fastest.turn || Infinity))) fastest = r;
  }
  return { deepest, score, fastest };
}

const CSS = `
#log p.c-hint{color:#f4e3b8;background:linear-gradient(90deg,#ffb86014,transparent 70%);border-left:2px solid var(--amber);padding:1px 0 1px 8px;margin:2px 0}
#log p.c-hint::before{content:"\\00a4";color:var(--amber);font:800 13px var(--glyph);margin-right:7px}
#log p.c-hint .hk{margin-left:6px}
#log p.c-guide{color:#ffd9a0;font-style:italic}
#hint-toast{position:absolute;left:50%;bottom:16px;transform:translate(-50%,8px);z-index:6;max-width:min(520px,86%);display:flex;gap:10px;align-items:flex-start;
  background:#0d1012f4;border:1px solid #ffb86099;border-radius:10px;padding:9px 12px 9px 10px;box-shadow:0 6px 24px #000a,0 0 16px #ffb8601c;opacity:0;transition:opacity .3s,transform .3s;pointer-events:auto}
#hint-toast.on{opacity:1;transform:translate(-50%,0)}
#hint-toast .lamp{font:800 20px var(--glyph);color:var(--amber);text-shadow:0 0 10px #ffb860aa;line-height:1.1}
#hint-toast p{margin:0;color:#efe6d4;font-size:15px;line-height:1.35}
#hint-toast small kbd{text-transform:none;letter-spacing:0}
#hint-toast small{display:block;color:var(--dim);font-size:12px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:1px}
#hint-toast button{background:none;border:none;color:var(--dim);font-size:18px;line-height:1;padding:0 2px;margin-left:4px;cursor:pointer}
#hint-toast button:hover{color:var(--ink)}
#guide-card{position:absolute;right:12px;top:12px;z-index:5;width:min(300px,46%);background:#0d1012ee;border:1px solid var(--line);border-radius:10px;padding:9px 12px 10px;box-shadow:0 6px 24px #0009;font-size:14px;transition:opacity .4s}
#guide-card h4{margin:0 0 5px;font:400 18px "IM Fell English SC",Georgia,serif;color:var(--amber);display:flex;align-items:center;gap:6px}
#guide-card h4 .x{margin-left:auto;background:none;border:1px solid transparent;border-radius:5px;color:var(--dim);font-size:16px;line-height:1;padding:2px 6px;min-height:0;cursor:pointer}
#guide-card h4 .x:hover{border-color:var(--line);color:var(--ink)}
#guide-card .say{border-left:2px solid #ffcf7a;padding:3px 0 3px 8px;margin:0 0 8px;color:#f3e4c4;font-style:italic}
#guide-card .say b{font-style:normal;color:#ffcf7a;font:800 14px var(--glyph);margin-right:5px}
#guide-card ol{list-style:none;margin:0;padding:0}
#guide-card li{display:flex;gap:8px;align-items:baseline;padding:2px 0;color:var(--dim)}
#guide-card li .box{flex:none;width:14px;height:14px;border:1px solid #6a6458;border-radius:3px;position:relative;top:2px}
#guide-card li.cur{color:var(--ink)}
#guide-card li.cur .box{border-color:var(--amber)}
#guide-card li.done{color:#8fa080;text-decoration:line-through;text-decoration-color:#8fa08088}
#guide-card li.done .box{background:#7ddf6a33;border-color:var(--green)}
#guide-card li.done .box::after{content:"\\2713";position:absolute;left:1px;top:-4px;font-size:13px;color:var(--green);text-decoration:none}
#guide-card li.fresh{animation:guideTick .9s ease-out}
#guide-card li kbd{font-size:11px}
#guide-card .off{display:block;margin-top:7px;background:none;border:none;padding:0;color:var(--dim);font-size:12px;text-decoration:underline;cursor:pointer;min-height:0}
#guide-card .off:hover{color:var(--ink)}
#guide-card .end{color:var(--teal);margin:6px 0 0}
#guide-card .gc-n{display:none}
#guide-card .gc-toggle{display:flex;align-items:center;gap:inherit;align-self:stretch;flex:1;margin:0;padding:0;background:none;border:0;border-radius:5px;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:0}
@keyframes guideTick{0%{background:#7ddf6a40}100%{background:transparent}}
@media (prefers-reduced-motion: reduce){#hint-toast,#guide-card{transition:none}#guide-card li.fresh{animation:none}}
html.reduce-motion #hint-toast,html.reduce-motion #guide-card{transition:none}
html.reduce-motion #guide-card li.fresh{animation:none}
html[data-fs="small"] #log{font-size:13px}
html[data-fs="small"] #side{zoom:.9}
html[data-fs="large"] #log{font-size:18px}
html[data-fs="large"] #side{zoom:1.12}
html[data-fs="large"] #tip{font-size:16px}
html[data-fs="small"] :is(#actions,#banner,#sheet,#hint-toast,#guide-card,#hud-tip){zoom:.9}
html[data-fs="large"] :is(#actions,#banner,#sheet,#hint-toast,#guide-card,#hud-tip,#hud-strip,#where-s){zoom:1.12}
html[data-fs="large"] #sheet{max-height:calc((100vh - 40px) / 1.12)}
html[data-fs="large"] #sheet{max-height:calc((100dvh - 40px) / 1.12)}
/* Large text keeps the action bar on one row on an ordinary laptop: below 1440 px the key chips go (the keys are in Help). */
@media (min-width:901px) and (max-width:1439px){html[data-fs="large"] #actions kbd{display:none}}
@media (min-width:901px){html[data-fs="large"] #play{grid-template-columns:minmax(0,1fr) 340px;grid-template-rows:minmax(0,1fr) auto 180px}
  html[data-fs="small"] #play{grid-template-columns:minmax(0,1fr) 280px;grid-template-rows:minmax(0,1fr) auto 135px}}
#sheet .firstrun{border:1px solid var(--amber);border-radius:12px;background:linear-gradient(135deg,#2a2216,#14181b 70%);padding:16px 18px;margin:8px 0 14px;display:grid;grid-template-columns:auto 1fr;gap:4px 18px;align-items:center}
#sheet .firstrun .glyph{grid-row:span 3;font:800 54px var(--glyph);color:#fff1d6;text-shadow:0 0 22px #ffb860aa;padding:0 6px}
#sheet .firstrun h3{margin:0;font:400 24px "IM Fell English SC",Georgia,serif;color:var(--amber)}
#sheet .firstrun p{margin:0;color:#e0d6c4}
#sheet .firstrun .k{color:var(--dim);font-size:14px}
#sheet .firstrun .btns{grid-column:2;margin-top:8px}
#sheet .attr:is([title],[data-tip]){cursor:help}
#sheet .attr .an small.num{display:block;color:#c9bda6;font-size:12px}
#sheet .cstats td{padding:4px 6px}
#sheet .cstats td.n{text-align:right;font:800 16px var(--glyph);color:var(--ink);white-space:nowrap}
#sheet .cstats td.k{color:var(--dim);font-size:14px}
#sheet .bests{margin:10px 0 4px}
#sheet .bests h3{font-size:18px;color:var(--dim);margin:0 0 4px}
#sheet .bests .new{color:var(--teal);font-size:13px;font-weight:700;margin-left:6px;letter-spacing:.06em}
#sheet .setrow{display:grid;grid-template-columns:10em 1fr;gap:4px 14px;align-items:center;margin:12px 0}
#sheet .setrow small{grid-column:2;color:var(--dim);font-size:14px}
#sheet .seg{display:flex;gap:6px;flex-wrap:wrap}
#sheet .seg .btn[aria-pressed="true"]{border-color:var(--amber);color:#ffe0b0;background:#3a2a14}
#vitals :is([title],[data-tip]),#side .lantern-gauge .bar.oil[data-tip]{cursor:help}
#vitals [tabindex]:focus-visible{outline:1px solid var(--amber);outline-offset:1px}`;

function addCss() {
  if (typeof document === 'undefined' || document.getElementById('guide-css')) return;
  const st = document.createElement('style');
  st.id = 'guide-css'; st.textContent = CSS;
  document.head.appendChild(st);
}

export function installGuideUi(UI) {
  const P = UI.prototype;
  addCss();

  // ---------- settings ----------
  P.applyFontSize = function () {
    if (typeof document === 'undefined') return;
    const fs = FONT_SIZES[this.meta?.fontSize] ? this.meta.fontSize : 'normal';
    document.documentElement.dataset.fs = fs;
    document.documentElement.classList.toggle('reduce-motion', !!this.meta?.reduceMotion);
  };
  const boot = P.boot;
  P.boot = function (...a) { this.applyFontSize(); return boot.apply(this, a); };
  // Sound and motion's Reduce motion toggle: keep the guide's class in step at once.
  const applyMotion = P.applyMotion;
  P.applyMotion = function (...a) { const r = applyMotion?.apply(this, a); this.applyFontSize(); return r; };
  P.saveMeta = function () { this.persist ? this.persist(META_KEY, this.meta) : null; };
  P.guideOff = function () { return !!this.chronicle?.().hints?.guideOff; };
  P.setGuideOff = function (off) {
    const c = this.chronicle?.(); if (!c) return;
    c.hints ||= {};
    if (off) c.hints.guideOff = true; else delete c.hints.guideOff;
    this.storeChronicle?.();
  };

  // 'Show every hint again': forget them in the Chronicle and in the run under way.
  P.resetHints = function () {
    const c = this.chronicle?.(); if (!c) return;
    c.hints = c.hints?.guideOff ? { guideOff: true } : {};
    this.storeChronicle?.();
    const s = this.game?.s;
    if (s?.chron) s.chron.hints = { ...c.hints };
    if (s?.hints) s.hints = { seen: {}, last: null };
    // Hints already noted for the Chronicle this run would come back as seen when it ends.
    if (Array.isArray(s?.chronOut)) s.chronOut = s.chronOut.filter((e) => e?.t !== 'hint');
  };

  // Text and hints: text size, hints on or off, the guide, and a link to Sound and motion.
  P.showReading = function (back) {
    const done = back || (() => this.closeModal());
    const draw = () => {
      const fs = FONT_SIZES[this.meta.fontSize] ? this.meta.fontSize : 'normal';
      const seen = Object.keys(this.chronicle?.().hints || {}).filter((k) => k !== 'guideOff').length;
      $('sheet').innerHTML = `
        <h2>Text and hints</h2>
        <div class="setrow"><span>Text size</span><span class="seg" role="group" aria-label="Text size">${Object.entries(FONT_SIZES).map(([k, n]) => `<button class="btn" data-fs="${k}" aria-pressed="${fs === k}">${n}</button>`).join('')}</span>
          <small>Changes all text: the log, the side panel, the action bar, sheets and hints.</small></div>
        <div class="setrow"><label for="rd-hints">Hints</label><span><button class="btn" id="rd-hints" aria-pressed="${!this.meta.hintsOff}" style="min-width:5em">${this.meta.hintsOff ? 'Off' : 'On'}</button></span>
          <small>A short note the first time you meet something new. Each one shows once, ever.${seen ? ` You have seen ${seen}.` : ''}</small></div>
        <div class="setrow"><label for="rd-guide">The guide</label><span><button class="btn" id="rd-guide" aria-pressed="${!this.guideOff()}" style="min-width:5em">${this.guideOff() ? 'Off' : 'On'}</button></span>
          <small>A lamplighter’s advice and six things to try, on your first descent or a guided one.</small></div>
        ${this.showKeys ? `<div class="setrow"><span>Keys</span><span><button class="btn" id="rd-keys">Change keys</button></span>
          <small>Give any action, or each way of moving, a key of your own.</small></div>` : ''}
        ${this.readingRows?.() || ''}
        <div class="setrow"><span>Start over</span><span><button class="btn" id="rd-reset"${seen ? '' : ' disabled'}>Show every hint again</button></span></div>
        <div class="btns"><button class="btn main" id="rd-done"><kbd>Esc</kbd> Done</button>${this.showSound ? '<button class="btn" id="rd-sound">Sound and motion</button>' : ''}</div>`;
      this.labelSheet?.();
      for (const b of document.querySelectorAll('#sheet [data-fs]')) b.onclick = () => { this.meta.fontSize = b.dataset.fs; this.saveMeta(); this.applyFontSize(); draw(); $('sheet').querySelector(`[data-fs="${b.dataset.fs}"]`)?.focus(); };
      $('rd-hints').onclick = () => { this.meta.hintsOff = !this.meta.hintsOff; this.saveMeta(); draw(); $('rd-hints').focus(); };
      $('rd-guide').onclick = () => { this.setGuideOff(!this.guideOff()); if (this.guideOff()) this.packUpGuide(); else this.unpackGuide(); draw(); $('rd-guide').focus(); };
      $('rd-reset').onclick = () => { this.resetHints(); draw(); $('rd-done').focus(); };
      $('rd-done').onclick = done;
      if ($('rd-sound')) $('rd-sound').onclick = () => this.showSound(() => this.showReading(back));
      if ($('rd-keys')) $('rd-keys').onclick = () => this.showKeys(() => this.showReading(back));
      this.bindReadingRows?.(draw); // map zoom and the move pad (src/ui-touchctl.js)
    };
    this.openModal('', (e) => { if (e.key === 'Escape') { e.preventDefault(); done(); } });
    draw();
    this.focusSheet();
  };

  // ---------- the title screen ----------
  const title = P.showTitle;
  P.showTitle = function (...a) {
    this.wantGuide = false;
    const r = title.apply(this, a);
    const chron = $('t-chron');
    if (chron) { chron.textContent = 'Records and the Chronicle'; chron.title = 'Past descents and personal bests, the Wall of Names, the Line of the Flame, the Long Night, Monsters and the Codex (;)'; }
    const nb = $('t-new');
    // (A first descent is guided anyway, so the button waits until there has been one.)
    const firstEver = (this.chronicle?.().totals?.runs || 0) === 0 && !this.guideOff();
    if (nb && !$('t-guided') && !firstEver) {
      const b = document.createElement('button');
      b.className = 'btn'; b.id = 't-guided'; b.textContent = 'Guided descent';
      b.title = 'A new descent with a lamplighter’s advice and a few things to try on the way down';
      b.onclick = () => { this.wantGuide = true; nb.click(); };
      nb.after(b);
    }
    const btns = document.querySelector('#sheet .btns');
    if (btns && !$('t-read')) {
      const b = document.createElement('button');
      b.className = 'btn'; b.id = 't-read'; b.textContent = 'Text and hints';
      b.onclick = () => this.showReading(() => this.showTitle());
      btns.appendChild(b);
    }
    return r;
  };

  // A guided run: the first descent ever (unless the guide is off), or one chosen on the title screen.
  P.guidedNext = function () {
    return !!this.wantGuide || ((this.chronicle?.().totals?.runs || 0) === 0 && !this.guideOff());
  };
  // Start a guided descent from anywhere (the What's new card calls this): back to the
  // title screen, then New descent with the guide switched on.
  P.startGuided = function () {
    if (!$('t-new')) this.showTitle();
    // A note on the title (a save set aside, one that would not load, an unreadable
    // Chronicle) is read first: the player goes on from there with Guided descent.
    if (this.oldSave || this.loadFailed || this.chronUnreadable) { ($('t-guided') || $('t-new'))?.focus(); return; }
    this.wantGuide = true; // after showTitle, which clears it
    $('t-new')?.click();
  };
  // The recommended first character, if it is there to be had.
  P.firstBuild = function () {
    const reg = this.reg, a = reg.ancestry?.[FIRST_BUILD.ancestry], c = reg.calling?.[FIRST_BUILD.calling];
    if (!a || !c || !this.unlocked(a) || !this.unlocked(c)) return null;
    return { ancestry: a.id, calling: c.id, label: `${a.name} ${c.name}` };
  };
  P.chooseWhy = function (def) { return CHOOSE_WHY[def?.id] || def?.lean || ''; };

  const newRun = P.newRun;
  P.newRun = function (...a) {
    const guided = this.guidedNext();
    this.wantGuide = false;
    this.guideOpen = false; // a new descent's guide chip starts folded on a phone
    const r = newRun.apply(this, a);
    const g = this.game;
    if (guided && g?.s && !g.s.over) {
      g.s.guide = { obj: {}, lamp: { id: null, said: 0, at: null, start: g.s.turn }, hidden: false, done: null };
      this.guideStep([]);
      this.renderGuide();
    }
    return r;
  };

  // ---------- after every action: the guide, then hints ----------
  const command = P.command;
  P.command = function (act) {
    const g = this.game;
    if (g?.s?.guide && !g.s.over) {
      if (act === 'explore') this.tickObjective('explore');
      if (act === 'dialdown' || act === 'dialup') this.tickObjective('dial');
    }
    return command.call(this, act);
  };

  const after = P.after;
  P.after = function (...a) {
    const g = this.game;
    let hint = null;
    if (g?.s && !g.s.over && g.level) {
      const fx = (g.fx || []).slice();
      if (g.s.guide) this.guideStep(fx);
      // Not in the same turn as the lamplighter speaks: one voice at a time.
      if (!this.meta?.hintsOff && this.guideSpoke !== g.s.turn) {
        hint = pickHint(g, fx, { chron: this.chronicle?.() });
        if (hint) {
          showHint(g, hint);
          // Remember it at once too, so an abandoned descent doesn't show it again.
          const c = this.chronicle?.();
          if (c) { (c.hints ||= {})[hint.id] = true; this.storeChronicle?.(); }
        }
      }
    }
    const r = after.apply(this, a);
    if (g?.s) this.renderGuide();
    // A modal open now (or just opened: the shop, the Wick Ledger, a perk) would
    // hide the toast, so it waits until the modal closes.
    if (hint) this.heldHint = hint;
    if (this.heldHint && !this.modalKey && !(g?.s?.over)) { const h = this.heldHint; this.heldHint = null; this.hintToast(h); }
    if (g?.s?.over) this.heldHint = null;
    // A hint that belongs to a moment goes when the moment does (its until()).
    const shown = this.toastHint;
    if (shown?.until && typeof document !== 'undefined') {
      let gone = false;
      try { gone = !g?.s || g.s.over || shown.until(g); } catch { gone = true; }
      if (gone) { this.toastHint = null; clearTimeout(this.hintTimer); const el = $('hint-toast'); if (el) { el.classList.remove('on'); setTimeout(() => el.remove(), 350); } }
    }
    return r;
  };

  // Hint lines in the log carry their key, if they have one.
  const renderLog = P.renderLog;
  P.renderLog = function (...a) {
    const r = renderLog.apply(this, a);
    const log = $('log');
    if (log && this.game) {
      const keys = new Map();
      // (A key the player has changed shows as it is now: src/ui-keys.js.)
      for (const h of this.game._hintList || []) { const k = this.hintKey ? this.hintKey(h.key) : h.key; if (k) keys.set(h.text, k); }
      for (const p of log.querySelectorAll('p.c-hint')) {
        if (p.querySelector('.hk')) continue;
        const key = keys.get(p.firstChild?.textContent);
        if (key) p.insertAdjacentHTML('beforeend', ` <kbd class="hk">${esc(key)}</kbd>`);
      }
    }
    return r;
  };

  P.hintToast = function (h) {
    if (typeof document === 'undefined') return;
    const stage = $('stage'); if (!stage) return;
    $('hint-toast')?.remove();
    clearTimeout(this.hintTimer);
    if (this.phone) this.loreYield?.(); // both sit under the strip: a find's card waits (src/ui-lore.js)
    const el = document.createElement('div');
    el.id = 'hint-toast'; el.setAttribute('role', 'status');
    const hk = this.hintKey ? this.hintKey(h.key) : h.key;
    el.innerHTML = `<span class="lamp" aria-hidden="true">¤</span><p><small>A hint${hk ? ` · <kbd>${esc(hk)}</kbd>` : ''}</small>${esc(h.text)}</p><button aria-label="Dismiss hint" title="Dismiss">×</button>`;
    stage.appendChild(el);
    this.toastHint = h;
    el.querySelector('button').onclick = () => { el.remove(); this.toastHint = null; };
    requestAnimationFrame(() => el.classList.add('on'));
    this.chime('hint');
    this.hintTimer = setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 350); }, HINT_TOAST_MS);
  };

  // A soft chime: a hint (two low notes) or a ticked objective (two high ones).
  P.chime = function (kind) {
    const sfx = this.sfx;
    if (!sfx?.on || !sfx.tone) return;
    try {
      sfx.ensure?.();
      if (!sfx.ctx) return;
      if (kind === 'tick') { sfx.tone(988, 990, 0.35, 'sine', 0.035); sfx.tone(1319, 1320, 0.5, 'sine', 0.03, 0.09); }
      else if (kind === 'done') [659, 784, 988, 1319].forEach((f, i) => sfx.tone(f, f, 0.5, 'sine', 0.03, i * 0.1));
      else { sfx.tone(523, 525, 0.5, 'triangle', 0.03); sfx.tone(784, 786, 0.6, 'sine', 0.02, 0.12); }
    } catch { /* no audio here */ }
  };

  // ---------- the guide ----------
  P.tickObjective = function (id) {
    const g = this.game, G = g?.s?.guide;
    if (!G || G.done != null || G.obj[id] != null) return false;
    if (!OBJECTIVES.some((o) => o.id === id)) return false;
    G.obj[id] = g.s.turn;
    this.guideFresh = id;
    if (OBJECTIVES.every((o) => G.obj[o.id] != null)) {
      G.done = g.s.turn;
      g.msg(GUIDE_DONE, 'guide');
      this.chime('done');
    } else this.chime('tick');
    return true;
  };

  // Called before each redraw with this action's effects.
  P.guideStep = function (fx) {
    const g = this.game, s = g.s, G = s.guide;
    if (!G) return;
    // The objectives.
    if (G.done == null) {
      if (s.depth >= 1) this.tickObjective('descend');
      for (const e of fx) {
        if (e.t === 'bump' && e.id === 0 && s.depth > 0) this.tickObjective('fight');
        if (e.t === 'pickup' && s.depth > 0) this.tickObjective('pickup');
      }
      const lv = g.level;
      if (s.depth >= 1 && lv?.stairs && lv.seen?.[idx(lv, lv.stairs.x, lv.stairs.y)] && G.obj.descend != null && s.turn > (G.obj.descend ?? 0)) this.tickObjective('stairs');
      if (s.depth > GUIDE_MAX_DEPTH && G.done == null) { G.done = s.turn; G.quiet = true; } // past the first two depths: the card just goes
    }
    this.lamplighter();
  };

  // The lamplighter walks over and says three things.
  P.lamplighter = function () {
    const g = this.game, s = g.s, L = s.guide?.lamp;
    if (!L || L.said >= GUIDE_LINES.length) return;
    let speaker = null; // set below in town: the lamplighter standing there, for the bubble
    const say = (i, prefix) => {
      g.msg(`${prefix || `${GUIDE_SPEAKER}:`} “${GUIDE_LINES[i]}”`, 'guide');
      L.said = i + 1; L.at = s.turn;
      this.guideSaid = GUIDE_LINES[i];
      this.guideSpoke = s.turn;
      // A speech bubble over them (src/render-bubble.js), only in town and only
      // from a lamplighter who is there: lines called down the stairs get none.
      if (speaker && s.depth === 0 && this.r) this.r.bubble = { id: speaker.id, text: this.touchWords ? this.touchWords(GUIDE_LINES[i]) : GUIDE_LINES[i], t0: typeof performance !== 'undefined' ? performance.now() : Date.now(), dur: BUBBLE_MS };
    };
    const m = L.id != null ? s.monsters.find((q) => q.id === L.id && q.hp > 0) : null;
    if (s.depth !== 0) {
      // You left before it was done. Town advice is dropped; what still matters
      // below follows you one line at a time: one called down the stairs, the
      // next a little later from far above.
      let next = L.said;
      while (next < GUIDE_LINES.length && GUIDE_TOWN_ONLY.includes(next)) next++;
      if (next >= GUIDE_LINES.length) { L.said = GUIDE_LINES.length; return; }
      if (L.away == null) { L.away = s.turn; say(next, GUIDE_CALL_DOWN); }
      else if (s.turn - (L.at ?? L.away) >= GUIDE_LINE_GAP) say(next, GUIDE_FAR_ABOVE);
      return;
    }
    // Not on a shared seed (today's descent, a walked road): no townsperson is made or held, so it plays as for anyone; the lines still come.
    const lm = (s.daily || s.walk) ? null : (m || this.findLamplighter());
    speaker = lm;
    // Held still (its own turns would wander off) for a while; refreshed each turn, so it never sticks.
    if (lm) { L.id = lm.id; lm.status ||= {}; lm.status.asleep = 40; }
    const p = g.player;
    const near = !lm || cheb(lm.x, lm.y, p.x, p.y) <= GUIDE_NEAR;
    if (lm) this.walkLamplighter(lm, L);
    if (L.said === 0) {
      if (near || s.turn - (L.start ?? 0) >= GUIDE_WALK_TURNS) say(0);
    } else if (s.turn - L.at >= GUIDE_LINE_GAP) say(L.said);
    if (L.said >= GUIDE_LINES.length && lm) delete lm.status.asleep; // back to pottering about
  };

  // A lamplighter in the square, or one stepping out of Tallow & Twine. No random numbers used.
  P.findLamplighter = function () {
    const g = this.game, s = g.s, lv = g.level, p = g.player;
    if (!g.reg.monster?.lamplighter) return null;
    const have = s.monsters.filter((m) => m.type === 'lamplighter' && m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= GUIDE_FAR).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
    if (have.length) return have[0];
    // Out of the nearest shop door, Tallow & Twine if it is close enough.
    const doors = (lv.shops || []).slice().sort((a, b) => (a.id === 'general' ? -4 : 0) + cheb(a.x, a.y, p.x, p.y) - (b.id === 'general' ? -4 : 0) - cheb(b.x, b.y, p.x, p.y));
    const door = doors[0];
    const from = door || { x: p.x + 8, y: p.y };
    let spot = null;
    for (let r = 1; r < 8 && !spot; r++) {
      for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
        const x = from.x + dx, y = from.y + dy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !inside(lv, x, y)) continue;
        if (tileAt(lv, x, y) === T.PAVE && !g.monsterAt(x, y) && !(x === p.x && y === p.y)) spot = { x, y };
      }
    }
    if (!spot) return null;
    const d = g.reg.monster.lamplighter;
    const m = { id: s.nextId++, type: 'lamplighter', x: spot.x, y: spot.y, hp: d.hp, maxHp: d.hp, energy: 0, status: {}, asleep: false, hunting: false, target: null, lost: 0, summoned: 0, disguised: false };
    s.monsters.push(m);
    return m;
  };

  // One step a turn towards you, round anything in the way.
  P.walkLamplighter = function (m, L) {
    const g = this.game, s = g.s;
    if (L.stepped === s.turn) return;
    L.stepped = s.turn;
    // A brisk walk: two steps a turn while far off.
    for (let k = cheb(m.x, m.y, g.player.x, g.player.y) > 6 ? 2 : 1; k > 0; k--) this.stepLamplighter(m, L);
  };
  P.stepLamplighter = function (m, L) {
    const g = this.game, p = g.player;
    if (cheb(m.x, m.y, p.x, p.y) <= GUIDE_NEAR - (L.said ? 0 : 1)) return;
    let best = null, bd = cheb(m.x, m.y, p.x, p.y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = m.x + dx, y = m.y + dy;
      if ((!dx && !dy) || (x === p.x && y === p.y) || g.monsterAt(x, y)) continue;
      const t = tileAt(g.level, x, y);
      if (t === T.SHOP || t === T.STAIRS || !g.walkableAt(x, y, m)) continue;
      const d = cheb(x, y, p.x, p.y) + (dx && dy ? 0.01 : 0);
      if (d < bd) { bd = d; best = { x, y }; }
    }
    if (best) g.moveMonster(m, best.x, best.y);
  };

  // The guide switched off: it stops in this descent too, the card and the lamplighter
  // (who goes back to pottering about). Not by testing guideOff() as it goes, so
  // a Guided descent chosen later still has it.
  // What it was is kept (G.packed), so switching it back On in the same descent undoes it.
  P.packUpGuide = function () {
    const s = this.game?.s, G = s?.guide;
    if (!G || s.over) return;
    const L = G.lamp;
    G.packed ??= { hidden: G.hidden, quiet: G.quiet, done: G.done, said: L?.said };
    G.hidden = true; G.quiet = true; G.done ??= s.turn;
    if (L) {
      L.said = GUIDE_LINES.length;
      const m = L.id != null ? s.monsters.find((q) => q.id === L.id) : null;
      if (m?.status) delete m.status.asleep;
    }
    $('guide-card')?.remove();
    this.guideOpen = false; this.syncInset?.(); // the phone's guide chip goes with it (the sweep)
  };
  // Switched back On: the guide goes on where it was (the lamplighter is held again on its next turn).
  P.unpackGuide = function () {
    const s = this.game?.s, G = s?.guide, was = G?.packed;
    if (!was || s.over) return;
    G.hidden = was.hidden; G.quiet = was.quiet; G.done = was.done;
    if (G.lamp && was.said != null) G.lamp.said = was.said;
    delete G.packed;
  };

  // The objectives card, top right of the map.
  P.renderGuide = function () {
    if (typeof document === 'undefined') return;
    const g = this.game, G = g?.s?.guide, stage = $('stage');
    let el = $('guide-card');
    const over = !G || g.s.over || G.hidden || G.quiet || (G.done != null && g.s.turn - G.done > GUIDE_DONE_TURNS) || (G.done == null && g.s.depth > GUIDE_MAX_DEPTH);
    // Gone with the card: whether it was open (a new descent's chip starts folded) and the room it took.
    if (over) { const had = el || this.guideOpen; el?.remove(); this.guideOpen = false; if (had) this.syncInset?.(); return; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'guide-card'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'The guide');
      stage.appendChild(el);
    }
    const cur = OBJECTIVES.find((o) => G.obj[o.id] == null);
    const okey = (key) => (key && this.hintKey ? this.hintKey(key) : key); // as the player has the keys now
    const said = G.lamp && G.lamp.said > 0 && G.lamp.said <= GUIDE_LINES.length && g.s.turn - G.lamp.at < GUIDE_LINE_GAP + 4 ? GUIDE_LINES[G.lamp.said - 1] : null;
    // On a phone the card folds to its heading, a chip with the count (src/ui-touch.js, css/style.css); a tap on it opens it.
    const n = OBJECTIVES.filter((o) => G.obj[o.id] != null).length;
    // The chip's heading is a real button there: a keyboard, switch or screen reader opens it too.
    const head = `<span>First descent</span><span class="gc-n">${n}/${OBJECTIVES.length}</span>`;
    const html = `<h4>${this.phone ? `<button class="gc-toggle" aria-controls="guide-ol">${head}</button>` : head}<button class="x" id="guide-x" title="Hide the card for this descent" aria-label="Hide the card for this descent">×</button></h4>
      ${said ? `<p class="say"><b>l</b>${esc(this.touchWords ? this.touchWords(said) : said)}</p>` : ''}
      <ol id="guide-ol">${OBJECTIVES.map((o0) => {
        const o = this.touchObjective ? this.touchObjective(o0) : o0; // a finger's words (src/ui-touchctl.js)
        const done = G.obj[o.id] != null;
        return `<li class="${done ? 'done' : o0 === cur ? 'cur' : ''}${this.guideFresh === o.id ? ' fresh' : ''}"><span class="box" aria-hidden="true"></span><span>${esc(o.text)}${okey(o.key) ? ` ${okey(o.key).split(' ').map((k) => `<kbd>${esc(k)}</kbd>`).join(' ')}` : ''}<span class="sr-only">${done ? ' (done)' : ''}</span></span></li>`;
      }).join('')}</ol>
      ${G.done != null ? `<p class="end">${esc(GUIDE_DONE)}</p>` : ''}
      <button class="off" id="guide-off">Hide the guide for good</button>`;
    if (el.dataset.html !== html) {
      const kept = document.activeElement?.classList?.contains('gc-toggle') && el.contains(document.activeElement);
      el.innerHTML = html; el.dataset.html = html;
      $('guide-x').onclick = () => { G.hidden = true; el.remove(); this.guideOpen = false; this.syncInset?.(); };
      const toggle = () => { this.guideOpen = !this.guideOpen; el.classList.toggle('open', this.guideOpen); el.querySelector('.gc-toggle')?.setAttribute('aria-expanded', String(this.guideOpen)); this.syncInset?.(); };
      el.querySelector('h4').onclick = (e) => { if (e.target.closest('.x')) return; toggle(); };
      // Enter or space opens it (space is also Wait: not here).
      const tg = el.querySelector('.gc-toggle');
      if (tg) tg.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggle(); } };
      if (kept) tg?.focus({ preventScroll: true });
      $('guide-off').onclick = () => { this.setGuideOff(true); this.packUpGuide(); this.game?.msg('The guide packs up. You know where the help is (?).', 'dim'); this.renderLog(); };
    }
    el.classList.toggle('open', !!this.guideOpen);
    el.querySelector('.gc-toggle')?.setAttribute('aria-expanded', String(!!this.guideOpen));
    this.guideFresh = null;
  };

  // ---------- creation screen: the stat tooltips ----------
  P.attrTip = function (k, v) { return `${ATTR_NAMES[k]} ${v}: ${attrLine(k, v)}.`; };
  P.ancestryTip = function (a) {
    const mods = ATTRS.filter((k) => a.mods?.[k]).map((k) => `${signed(a.mods[k])} ${ATTR_NAMES[k]}`).join(', ') || 'no attribute changes';
    return `${a.name}: ${mods}. ${a.trait ? `${a.trait.name}: ${a.trait.desc}` : ''} ${this.chooseWhy(a)}`.replace(/\s+/g, ' ').trim();
  };
  P.callingTip = function (c) {
    // Calling mastery: its second kit, open or how to open it.
    const lo = loadoutsOf(c)[0], chron = this.chronicle?.();
    const kit = lo ? MASTERY_TEXT.tip(lo.name, loadoutOpen(chron, c, lo), c.name, loadoutAt(lo)) : '';
    return `${c.name}: ${c.desc || ''} ${c.lean || ''} ${this.chooseWhy(c)} ${kit}`.replace(/\s+/g, ' ').trim();
  };

  // ---------- the HUD: tooltips with the numbers ----------
  const renderSide = P.renderSide;
  P.renderSide = function (...a) {
    const r = renderSide.apply(this, a);
    if (!this.sideStale) try { this.hudTips(); } catch (e) { console.warn('HUD tips', e); } // not into a shut drawer (src/ui-touch.js)
    return r;
  };
  P.hudTips = function () {
    const g = this.game, p = g?.player; if (!p || typeof document === 'undefined') return;
    const st = g.stats(), A = g.attrEffects(), vit = $('vitals');
    if (!vit) return;
    // Custom tooltips (src/ui-tips.js) read data-tip; a screen reader reads aria-description.
    const tipOn = (el, text) => { if (!el) return; el.removeAttribute('title'); el.dataset.tip = text; el.setAttribute('aria-description', text); };
    const set = (sel, text) => tipOn(vit.querySelector(sel), text);
    set('.bar.hp', `Health ${Math.max(0, p.hp)} of ${p.maxHp}. Grit gives ${signed(A.hp)}, and each level adds more. You heal slowly as you go, faster resting (r) with nothing near. Potions of healing are quicker.`);
    const need = xpNeed(p.level);
    set('.bar.xp', `Experience ${p.xp} of ${need}: ${Math.max(0, need - p.xp)} more for level ${p.level + 1}, and a perk. Kills give it; things far beneath your level give less${A.xp !== 1 ? `; your Wits ${A.xp > 1 ? 'add' : 'take'} ${Math.abs(pct(A.xp - 1))}%` : ''}.`);
    const nums = vit.querySelectorAll('.nums > div');
    const [lo, hi] = diceRange(st.dice);
    const tips = [
      `Damage ${lo + st.dmgBonus}-${hi + st.dmgBonus} a blow: your weapon (${st.dice}) plus ${signed(st.dmgBonus)} from Might, its plus and perks.`,
      `Accuracy ${st.acc}. Against a monster’s dodge, it sets your chance to hit (hover over a monster to see it). Agility and your weapon raise it.`,
      `Dodge ${st.dodge}. How hard you are to hit, by blows and shots alike. Agility and light armour raise it.`,
      `Armour ${st.ac}. Every blow that lands on you loses between 0 and ${st.ac} damage. Heavy armour has more, and costs dodge.`,
    ];
    nums.forEach((el, i) => { if (tips[i]) tipOn(el, tips[i]); });
    for (const [i, el] of [...vit.querySelectorAll('.attrs-mini > span')].entries()) {
      const k = ATTRS[i]; if (k) tipOn(el, this.attrTip(k, p.attr?.[k] ?? 10));
    }
    const who = vit.querySelector('.who span');
    if (who) tipOn(who, g.s.depth === 0 ? 'Emberwell, the town at the top. No oil burns here, and nothing hunts you.' : `${g.placeName()}: depth ${g.s.depth} of ${MAX_DEPTH}. Deepest this descent: ${g.s.stats.deepest}.`);
    const where = $('where');
    if (where) tipOn(where, `Turn ${g.s.turn}. Gold to spend: ${p.gold || 0}.`);
    const oil = document.querySelector('#side .lantern-gauge .bar.oil');
    if (oil) {
      const burn = st.dial > 0 ? g.burnAt?.(st.dial, st.oilSave) : 0;
      tipOn(oil, `Oil ${Math.ceil(p.oil)} of ${p.maxOil}. ${g.s.depth === 0 ? 'Nothing burns in town.' : `${DIAL[st.dial]?.name || 'The lantern'} burns ${burn ? Math.round(burn * 100) / 100 : 0} a turn.`} A flask adds about ${OIL_FLASK}. Wits and some charms make it last longer.`);
    }
  };

  // ---------- the character sheet: the numbers explained ----------
  const showCharacter = P.showCharacter;
  P.showCharacter = function (...a) {
    const r = showCharacter.apply(this, a);
    const g = this.game, nums = document.querySelector('#sheet .cols .nums');
    if (!g || !nums) return r;
    const st = g.stats(), [lo, hi] = diceRange(st.dice);
    const rows = [
      ['Damage', `${lo + st.dmgBonus}-${hi + st.dmgBonus}`, 'What a blow does before armour. Weapon dice, plus Might and perks.'],
      ['Accuracy', st.acc, 'Your chance to hit is 35% plus (accuracy − their dodge)%, from 10% to 95%.'],
      ['Dodge', st.dodge, 'Takes away from their accuracy the same way, for blows and shots.'],
      ['Armour', st.ac, `Every blow that lands on you loses between 0 and ${st.ac} damage.`],
      ['Critical', `${Math.round(st.crit * 100)}%`, 'Chance a blow lands as a critical, for double damage. A blow on a sleeper always is.'],
      ['Noticed from', st.notice, `How far off a waking monster can pick you out by your light. Shuttered: ${DIAL[0].notice}, Blaze: ${DIAL[3].notice}.`],
    ];
    const t = document.createElement('table');
    t.className = 'cstats';
    t.innerHTML = `<tbody>${rows.map(([n, v, k]) => `<tr><td>${esc(n)}</td><td class="n">${esc(v)}</td><td class="k">${esc(k)}</td></tr>`).join('')}</tbody>`;
    nums.replaceWith(t);
    return r;
  };

  // ---------- game over: personal bests ----------
  const gameOver = P.showGameOver;
  P.showGameOver = function (...a) {
    const r = gameOver.apply(this, a);
    try { this.addBests(); } catch (e) { console.warn('bests', e); }
    return r;
  };
  P.addBests = function () {
    const g = this.game, recs = this.chronicle?.().records || [];
    if (!g || !recs.length || typeof document === 'undefined' || document.querySelector('#sheet .bests')) return;
    const me = recs[0], rest = recs.slice(1);
    const best = personalBests(recs), before = personalBests(rest);
    const isNew = (k, better) => best[k] === me && rest.length > 0 && (!before[k] || better(me, before[k]));
    const newTag = (on) => (on ? '<span class="new">NEW</span>' : '');
    const row = (label, val, on) => `<tr><td>${esc(label)}</td><td class="n">${val}${newTag(on)}</td></tr>`;
    const d = best.deepest, sc = best.score, f = best.fastest;
    const el = document.createElement('div');
    el.className = 'bests';
    el.innerHTML = `<h3>Personal bests <small style="font-size:14px">over ${recs.length} descent${recs.length === 1 ? '' : 's'}</small></h3><table><tbody>
      ${row('Deepest place', d ? `${esc(d.deepestName || '')}${d.deepestName ? ' · ' : ''}depth ${d.deepest}` : '-', isNew('deepest', (x, y) => (x.deepest || 0) > (y.deepest || 0)))}
      ${row('Best score', sc ? `${sc.score}${sc.name ? ` <small style="color:var(--dim)">(${esc(sc.name)})</small>` : ''}` : '-', isNew('score', (x, y) => (x.score || 0) > (y.score || 0)))}
      ${row('Fastest win', f ? `${f.turn} turn${f.turn === 1 ? '' : 's'}` : '<span style="color:var(--dim)">not yet</span>', !!f && isNew('fastest', (x, y) => (x.turn || Infinity) < (y.turn || Infinity)))}
    </tbody></table>`;
    const at = document.querySelector('#sheet .flameline') || document.querySelector('#sheet .cols');
    if (at) at.after(el);
  };
}
