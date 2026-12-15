// The Chronicle in the browser: loading and storing it, the Shaft panel (;),
// the Night card between descents, the game-over line about the flame, the
// flame side block, and drawing gutterlights, the ember trail and mire marks
// on the map. Installed onto the UI (and the Renderer) by installChronicleUi(UI)
// at the bottom of ui.js. The engine side is src/chronicle.js and src/flame.js.
import { TIER_TEXT, clampTier } from './data/warden-tiers.js';
import { findLoadout, kitLabel } from './mastery.js';
import { Renderer } from './render.js';
import { store, META_KEY } from './store.js';
import { CHRONICLE_KEY, backupChronicleText, readChronicleText, advanceChronicle, chronicleFromMeta, CHRONICLE_VERSION } from './chronicle.js';
import { memoryFor, memoriesFor, aName, causeName } from './data/memories.js';
import { GUTTER_NIGHTS, TEND_NIGHTS } from './flame.js';
import { MAX_DEPTH } from './game.js';
import { foldNightLines } from './lore.js';
import { lampRegister, foldLampLines } from './lamps.js';
import { foldStallLines, districtRegister } from './stalls.js';
import { foldKeptLines } from './kept.js';
import { foldWardenLines, deedLearnLine } from './data/warden-memory.js';
import { STALL_TEXT, STALLS } from './data/stalls.js';
import { carriedTally } from './carried.js';
import { CARRIED_TEXT } from './data/carried.js';
import { CANDLE_TEXT } from './data/candles.js';
import { TOWN_NAME } from './data/shops.js';
import { idx, inside } from './mapgen.js';
import { landmarkMarker } from './ui-landmarks.js';
import { walkable, roadsWalked } from './walkroad.js';
import { WALK_TEXT, WALK_GLYPH, WALK_COLOUR } from './data/walkroad.js';
import { longNightPage, longNightTold, nextChapter, needWords, chapterMet, longNightProgress } from './longnight.js';
import { LONG_NIGHT_TEXT as LN } from './data/longnight.js';
import { addPages, bookKinds, pageSectionsFor, pageLocks, tellsOfDef } from './monsterpages.js';
import { PAGE_TEXT as MP } from './data/monsterpages.js';
import { CODEX_TEXT } from './data/echoes.js';
import { KEEPER_TEXT } from './data/keeper.js';
import { moddedMark } from './ui-mods.js';
import { LEDGER_TEXT, cleanLedger, ledgerTitle } from './data/ledger.js';

// Later chunks add marks to the Shaft: SHAFT_MARKERS.push((game, depth, chron) => html).
// game is the descent in progress (or the one just ended), or null on the title screen.
export const SHAFT_MARKERS = [];
SHAFT_MARKERS.push(landmarkMarker); // w3-landmarks: landmarks found, by depth (src/ui-landmarks.js)

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const first = (name) => String(name || 'Someone').split(' ')[0];
export const NIGHT_LINES = 4; // change lines on the Night card
export const NIGHT_KEEP = 12; // at most this many once-only lines kept from Night cards never shown
// News the Night card tells only once (the Chronicle marks it told): what the
// Warden learnt and a tier opened, a new Ledger title, a stall opening, a
// carried lantern's new name, Ama's milestones.
const headOf = (t) => t.split('\0')[0], tailOf = (t) => t.split('\0').pop();
export function onceLine(l) {
  if (typeof l !== 'string') return false;
  return l.startsWith(headOf(deedLearnLine('\0'))) || l.startsWith(headOf(LEDGER_TEXT.titled('\0', 0)))
    || l.startsWith(headOf(CARRIED_TEXT.titled('\0', '', 0)))
    || (l.startsWith(headOf(STALL_TEXT.opens('\0'))) && (l.endsWith(tailOf(STALL_TEXT.opens('\0'))) || l.endsWith(tailOf(STALL_TEXT.opensMany(['\0', '\0'])))))
    || Object.values(CANDLE_TEXT.milestone).includes(l);
}
// Once-only lines go ahead of the night's other news, so the cap never drops them.
export function foldOnceLines(lines = []) {
  return [...lines.filter(onceLine), ...lines.filter((l) => !onceLine(l))];
}
// The Night card's lines from a night's changes: folded (lamps, kept lamps,
// stalls, lore, once-only news, and what the Warden learnt, which goes first), then
// capped at NIGHT_LINES; once-only lines are never cut (they are told nowhere else).
export function nightCardLines(changes = []) {
  const all = foldWardenLines(foldOnceLines(foldNightLines(foldStallLines(foldLampLines(foldKeptLines(changes || []))))));
  return all.slice(0, Math.max(NIGHT_LINES, all.filter(onceLine).length));
}
// The head's "N won" note: one parenthetical, e.g. " (1 at dawn, 1 kept)".
export function wonHow(t = {}) {
  const parts = [t.dawnWins ? `<b>${t.dawnWins}</b> at dawn` : '', t.keeperWins ? `<b>${t.keeperWins}</b> kept` : ''].filter(Boolean);
  return parts.length ? ` (${parts.join(', ')})` : '';
}

// The head's Wick Ledger note (long game III, src/ledger.js): contracts finished
// and the title Odalys gives you, once there is at least one.
export function ledgerNote(ledger) {
  const n = cleanLedger(ledger).finished;
  if (!n) return '';
  const [k, title] = LEDGER_TEXT.chronHead(ledgerTitle(n), n).split(/ (?=contracts? finished)/);
  return ` · <b>${esc(k)}</b> ${esc(title)}`;
}

// The city's strata, for when the districts module (game.districtFor) is not there.
const BANDS = [
  { id: 'town', name: TOWN_NAME, depths: [0, 0], colour: '#6a5236' },
  { id: 'cellarways', name: 'The Cellarways', depths: [1, 2], colour: '#5a4a3a' },
  { id: 'chandlers', name: 'The Chandlers’ Ward', depths: [3, 5], colour: '#6a5a40' },
  { id: 'bellwater', name: 'Bellwater', depths: [6, 8], colour: '#3e5560' },
  { id: 'wickworks', name: 'The Wickworks', depths: [9, 10], colour: '#5e3f30' },
  { id: 'nave', name: 'The Glass Nave', depths: [11, 12], colour: '#4a4a5e' },
  { id: 'rootward', name: 'Rootward', depths: [13, 14], colour: '#3e4a32' },
  { id: 'hall', name: 'The Warden’s Hall', depths: [15, 15], colour: '#4a2430' },
];
function bandOf(depth, game) {
  const fb = BANDS.find((b) => depth >= b.depths[0] && depth <= b.depths[1]) || BANDS[BANDS.length - 1];
  let d = null;
  try { d = depth > 0 ? game?.districtFor?.(depth) : null; } catch { d = null; }
  if (!d) return fb;
  return { id: d.id || fb.id, name: d.name || fb.name, colour: d.palette?.floor || fb.colour };
}

// The name of a depth this run, if the player has been there.
export function placeThisRun(game, depth) {
  const s = game?.s;
  if (!s) return null;
  if (depth === 0) return TOWN_NAME;
  if (s.depth === depth && s.level) return s.level.name || `Depth ${depth}`;
  const lv = s.levels?.[depth];
  if (lv) return lv.level?.name || lv.name || `Depth ${depth}`; // kept levels are { level, monsters, ... }
  return null;
}

const CSS = `
#sheet.chron{width:min(1000px,100%);padding:20px 24px 18px}
.chron .tabs{display:flex;flex-wrap:wrap;gap:2px 4px;margin:10px 0 12px;border-bottom:1px solid var(--line)}
.chron .tabs button{background:none;border:1px solid transparent;border-bottom:0;border-radius:8px 8px 0 0;padding:7px 11px;color:var(--dim);font:400 17px "IM Fell English SC",serif;margin-bottom:-1px;white-space:nowrap}
.chron .tabs button[aria-selected="true"]{color:var(--amber);border-color:var(--line);background:var(--panel2)}
.chron .tabs button:hover{color:var(--ink)}
.chron .tabs kbd{margin-right:6px}
.chron .head{color:var(--dim);font-size:15px;margin:0}
.chron .head b{color:var(--ink)}
.shaft{display:grid;grid-template-columns:42px minmax(0,1fr) 150px;gap:0 10px;position:relative;margin-top:6px}
.shaft .sky{grid-column:1/4;height:26px;border-radius:10px 10px 0 0;background:radial-gradient(ellipse at 50% 120%,#ffb86055,transparent 70%);text-align:center;color:#ffd9a0;font:13px var(--glyph);letter-spacing:.3em;padding-top:4px}
.shaft .dn{font:700 13px var(--glyph);color:var(--dim);text-align:right;align-self:center}
.shaft .st{position:relative;min-height:27px;border-left:2px solid #0008;border-right:2px solid #0008;padding:2px 12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;
  background:linear-gradient(90deg,#0007,transparent 20%,transparent 80%,#0007),repeating-linear-gradient(-8deg,#ffffff06 0 3px,transparent 3px 9px),var(--band)}
.shaft .st.first{border-top:1px solid #ffffff22}
.shaft .st.town{background:linear-gradient(#ffb86033,#0000),var(--band)}
.shaft .st.hall{background:radial-gradient(ellipse at 50% 100%,#ff5a7a44,transparent 70%),var(--band);border-radius:0 0 12px 12px;min-height:38px}
.shaft .st .pl{font:400 16px "IM Fell English SC",serif;color:#efe3c8;text-shadow:0 1px 2px #000}
.shaft .st .pl.un{color:#efe3c8;font-style:italic;font-family:"Alegreya Sans",sans-serif;font-size:14px}
.shaft .st .here{font:800 15px var(--glyph);color:#fff1d6;text-shadow:0 0 10px #ffb860;animation:chronPulse 1.6s ease-in-out infinite}
.shaft .st .here.dead{color:#ff8a7a;text-shadow:0 0 8px #ff5d5d;animation:none}
.shaft .gut{font:13px "Alegreya Sans",sans-serif;color:#ffd9a0;background:#0006;border:1px solid #ffb86055;border-radius:20px;padding:0 8px 0 6px;white-space:nowrap}
.shaft .gut b{font:800 14px var(--glyph);color:#ffb347;text-shadow:0 0 8px #ffb347}
.shaft .gut.dark{border-color:#ffffff22;color:#9a9488}
.shaft .gut.dark b{color:#6a5a48;text-shadow:none}
.shaft .gut.held{border-color:#ff9db055;color:#ffc4cf}
.shaft .gut.held b{color:#ff9db0;text-shadow:none}
.shaft .dag{font:700 14px var(--glyph);color:#d8cbb8;opacity:.8}
.shaft .side{align-self:center;font-size:13px;color:var(--dim);line-height:1.2}
.shaft .side .dist{color:#d9cdb8;font-family:"IM Fell English SC",serif;font-size:14px}
.shaft .side .stallmk{display:block;font-size:12px;color:var(--dim)}
.shaft .side .stallmk.open{color:#ffd27a}
.shaft .mk{margin-left:auto;display:flex;gap:6px;align-items:center}
.chron .legend{display:flex;flex-wrap:wrap;gap:14px;color:var(--dim);font-size:13px;margin-top:10px}
.chron .register{color:var(--dim);font-size:13px;margin:6px 0 0}
.chron .register b{color:#ffd27a;font-weight:600}
.chron .legend b{font-family:var(--glyph)}
.names{width:100%;border-collapse:collapse;font-size:15px}
.names th{text-align:left;color:var(--dim);font-weight:500;border-bottom:1px solid var(--line);padding:4px 6px}
.names td{padding:4px 6px;border-bottom:1px solid #ffffff0a;vertical-align:top}
.names td.n{text-align:right;font-family:var(--glyph);font-size:13px}
.names td small{display:block;color:var(--dim);font-size:13px}
.names tr.won td{color:#ffe08a}
.names tr.won td:first-child::before{content:"\\2600 ";color:#ffd34d}
.names tr.dawn td{color:#fff1a8}
.names tr.dawn td:first-child::before{content:"\\2739 ";color:#ffe08a}
.names tr.keeper td{color:#cfe4ff}
.names tr.keeper td:first-child::before{content:"\\2261 ";color:#9fc4e8}
.chron .sorts{display:flex;gap:6px;align-items:center;color:var(--dim);font-size:14px;margin-bottom:8px}
.chron .sorts button{background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:2px 10px}
.chron .sorts button[aria-pressed="true"]{border-color:var(--amber);color:var(--amber)}
.chron .scrollbox{max-height:min(56vh,520px);max-height:min(56svh,520px);overflow:auto;padding-right:4px}
.line{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px}
.chain{position:relative;padding-left:34px}
.chain::before{content:"";position:absolute;left:13px;top:10px;bottom:10px;width:2px;background:linear-gradient(#ffb86088,#ffb86011)}
.candle{position:relative;margin:0 0 12px;padding:6px 10px;background:var(--panel2);border:1px solid var(--line);border-radius:8px}
.candle::before{content:"";position:absolute;left:-27px;top:9px;width:10px;height:14px;border-radius:50% 50% 45% 45%/60% 60% 40% 40%;background:radial-gradient(circle at 50% 70%,#fff3c4,#ffb347 45%,#ff7a2a 75%,transparent 80%);box-shadow:0 0 10px #ffb347aa;animation:chronFlick 2.4s ease-in-out infinite}
.candle.old::before{background:radial-gradient(circle at 50% 70%,#c9b8a0,#7a6a58 60%,transparent 75%);box-shadow:none;animation:none}
.candle b{font:400 17px "IM Fell English SC",serif;color:#efe3c8}
.candle small{display:block;color:var(--dim);font-size:13px}
.candle .gives{color:#ffd9a0;font-size:13px;margin-top:2px}
.mems h3{font-size:20px;color:var(--amber);margin:2px 0 8px}
.mem{border-left:3px solid #ffb347;background:#2a221622;padding:6px 10px;margin:0 0 8px;border-radius:0 6px 6px 0}
.mem b{color:#ffe0b0}
.mem p{margin:2px 0 0;color:#cfc8ba;font-size:14px}
.mems .none{color:var(--dim)}
.mems .ama{margin-top:14px;color:var(--dim);font-size:13px;font-style:italic}
#sheet.nightcard{width:min(460px,100%);text-align:center;padding:34px 30px 24px;background:radial-gradient(ellipse at 50% 0%,#ffb86018,transparent 60%),var(--panel)}
.nightcard h2{font-size:46px!important;letter-spacing:.02em}
.nightcard .ch{list-style:none;padding:0;margin:14px 0 6px}
.nightcard .ch li{margin:6px 0;color:#e8dcc4;font-style:italic;opacity:0;animation:chronIn .6s ease forwards}
.nightcard .any{color:var(--dim);font-size:14px;margin-top:16px}
.nightcard .lnpage{margin:14px 0 0;padding:10px 4px 0;border-top:1px solid #ffb86033;opacity:0;animation:chronIn .9s ease forwards}
.lnpage h3,.lnchap h3{margin:0 0 6px;font:400 17px "IM Fell English SC",serif;color:#ffb860;letter-spacing:.02em}
.lnpage p{margin:0;color:#d9cdb4;font-size:14px;line-height:1.45;text-align:left}
.longnight .lnintro{color:var(--dim);font-size:14px;margin:0 0 10px}
.lnchap{margin:0 0 14px;padding:0 0 10px;border-bottom:1px solid var(--line)}
.lnchap h3 small{font:13px var(--ui,inherit);color:var(--dim);margin-left:6px}
.lnchap p{margin:0;color:#d9cdb4;line-height:1.5}
.longnight .lnnext{color:var(--dim);font-style:italic}
.monbook .lnintro{color:var(--dim);font-size:14px;margin:0 0 10px}
.monbook .lnnext{color:var(--dim);font-style:italic}
.monbook .mpage{border-bottom:1px solid var(--line);padding:8px 0}
.monbook .mpage:last-child{border-bottom:0}
.monbook .mpage h3{margin:0 0 4px;font-size:17px}
.monbook .mpage .g{font:800 17px var(--glyph);margin-right:6px}
.monbook .mpage p{margin:3px 0;font-size:14px}
.monbook .mpage .cnt{color:var(--dim);font-size:13px}
.monbook .mpage .lock{color:var(--dim);font-style:italic}
.monbook .unmet{padding:3px 0}
.monbook .unmet h3{color:var(--dim);font-size:15px;margin:0}
.monbook .unmet .g{color:var(--dim)}
.candle .walked{color:#e8d8b0;font-size:13px;margin-top:2px}
.candle .btn.walk{margin-top:6px;padding:2px 10px;font-size:13px;min-height:0;line-height:1.4}
.flameline{border-left:3px solid #ffb347;padding:4px 10px;background:#2a221633;color:#ffe0b0}
.flameblock{background:#1d1812;border:1px solid #3a2e20;border-radius:8px;padding:6px 9px;font-size:14px}
.flameblock h4{margin:0 0 3px;font:400 15px "IM Fell English SC",serif;color:#ffb860;display:flex;gap:6px;align-items:center}
.flameblock h4 i{display:inline-block;width:8px;height:12px;border-radius:50% 50% 45% 45%/60% 60% 40% 40%;background:radial-gradient(circle at 50% 70%,#fff3c4,#ffb347 50%,#ff7a2a 80%);box-shadow:0 0 8px #ffb347}
.flameblock.shudder h4 i{animation:chronShudder .12s linear 6}
.flameblock.shudder{border-color:#ffb347}
.flameblock span{display:inline-block;margin:2px 4px 0 0;padding:0 7px;border-radius:12px;background:#0005;border:1px solid #ffb86040;color:#ffd9a0;font-size:13px}
.bar.oil.shudder i{animation:chronShudder .12s linear 6}
@keyframes chronPulse{50%{opacity:.55}}
@keyframes chronFlick{0%,100%{transform:scale(1)}40%{transform:scale(.9,1.08)}70%{transform:scale(1.05,.95)}}
@keyframes chronShudder{0%{transform:translateX(0);filter:brightness(1)}25%{transform:translateX(-2px);filter:brightness(.6)}75%{transform:translateX(2px);filter:brightness(1.4)}}
@keyframes chronIn{to{opacity:1}}
@media (prefers-reduced-motion:reduce){.candle::before,.shaft .st .here,.flameblock.shudder h4 i,.bar.oil.shudder i{animation:none}.nightcard .ch li,.nightcard .lnpage{animation:none;opacity:1}}
html.reduce-motion .candle::before,html.reduce-motion .shaft .st .here,html.reduce-motion .flameblock.shudder h4 i,html.reduce-motion .bar.oil.shudder i{animation:none}html.reduce-motion .nightcard .ch li,html.reduce-motion .nightcard .lnpage{animation:none;opacity:1}
`;

export function installChronicleUi(UI) {
  if (typeof document !== 'undefined' && !document.getElementById('chronicle-css')) {
    const st = document.createElement('style');
    st.id = 'chronicle-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const P = UI.prototype;

  // ---------- the store ----------
  P.chronicle = function chronicle() {
    // Another window of the game stored the Chronicle since this one read or
    // wrote it: read it again, so what this window adds goes onto that, not over it.
    if (this.chron && this.chronText !== undefined && store.raw(CHRONICLE_KEY) !== this.chronText) this.chron = null;
    if (!this.chron) {
      const stored = store.raw(CHRONICLE_KEY);
      this.chronText = stored;
      // What older games kept in the settings instead (totals and runs before
      // wave 1, legends before Chronicle v2) comes across through the chain.
      const ctx = { legacyMeta: this.meta };
      let upgraded = false, unkept = false;
      this.chronNewer = false;
      if (stored == null && (this.meta?.totals || this.meta?.runs?.length)) {
        // First load since the Chronicle arrived: bring the old lifetime totals and runs across, once.
        this.chron = chronicleFromMeta(this.meta);
        upgraded = true;
      } else {
        const { chron, unreadable, from } = readChronicleText(stored, ctx);
        this.chron = chron;
        // Stored by an older game (or not at all, with legends in the settings):
        // keep the upgraded one, so the chain runs once.
        upgraded = from == null ? !!this.meta?.legends : from < CHRONICLE_VERSION;
        // Written by a newer game: read as far as this one knows it, never written
        // back (storeChronicle), so nothing the newer game keeps is cut down to fit.
        this.chronNewer = from > CHRONICLE_VERSION;
        this.chronNewerText = this.chronNewer ? stored : null; // put back as it was if storage is cleared
        if (unreadable) {
          // Keep the damaged text before the next save overwrites it, and say so on
          // the title screen. Older backups are never overwritten; each new break
          // gets its own key. `key` is null if the copy could not be made, and the
          // title screen then says so instead of promising a copy.
          let key = null;
          try { key = backupChronicleText(store, stored); } catch { key = null; }
          this.chronUnreadable = { key };
          unkept = !key; // no spare copy: writing now would destroy the only one
        }
      }
      // Nights (and their legends) this window could not store yet (no room) go onto
      // what was read, so another window's write meanwhile does not lose them.
      for (const lay of this.chronPending || []) this.chron = lay(this.chron);
      // Legends now live in the Chronicle: once it is stored with them, the
      // settings' old copy goes (never before, so a failed write loses nothing).
      if (upgraded && !unkept && this.storeChronicle() && this.meta?.legends) {
        delete this.meta.legends;
        if (this.persist) this.persist(META_KEY, this.meta); else store.set(META_KEY, this.meta);
      }
    }
    return this.chron;
  };
  // Store the Chronicle. Returns false when the write failed.
  // chronUnsaved: the last write failed (storage full), so it is tried again later.
  // A Chronicle from a newer game is left as it is (chronNewer): what this window
  // adds stays in memory, and the title and game-over sheets say so. If the storage
  // was cleared, the newer game's text is stored again unchanged, never this cut-down copy.
  P.storeChronicle = function storeChronicle() {
    const c = this.chronicle();
    if (this.chronNewer) {
      const text = this.chronNewerText, ok = text == null || store.raw(CHRONICLE_KEY) != null || store.setRaw(CHRONICLE_KEY, text);
      if (ok && text != null && store.raw(CHRONICLE_KEY) === text) this.chronText = text;
      this.chronUnsaved = !ok; this.chronPending = null; return ok;
    }
    const ok = store.set(CHRONICLE_KEY, c);
    if (ok) { this.chronText = store.raw(CHRONICLE_KEY); this.chronPending = null; }
    this.chronUnsaved = !ok;
    return ok;
  };
  // A finished run joins the Chronicle (once).
  P.advanceChronicle = function advance(game) {
    if (!game || this.chronRecorded === game) return null;
    this.chronRecorded = game;
    const summary = game.summary(), events = game.s.chronOut || [];
    const { chron, changes } = advanceChronicle(this.chronicle(), summary, events);
    this.chron = chron;
    this.chronUnreadable = false; // the fresh Chronicle has a night in it now: the title-screen note has said its piece
    // A Night card never shown (Same seed, the Title screen): its once-only news waits for the next one.
    const waiting = (this.nightChanges || []).filter(onceLine).slice(-NIGHT_KEEP);
    this.nightChanges = [...new Set([...waiting, ...changes])];
    this.nightPage = longNightPage(chron) || this.nightPage || null; // the Long Night: the page this night turned, or null
    // The game-over sheet says so too. The night is kept to be laid again onto
    // the Chronicle if another window stores it first (chronicle()).
    if (!this.storeChronicle()) { (this.chronPending ||= []).push((c) => advanceChronicle(c, summary, events).chron); this.warnSaveFailed?.(); }
    return changes;
  };

  // ---------- game over: what the flame will remember ----------
  P.flameLine = function flameLine(g) {
    if (!g?.s) return '';
    if (g.s.won) {
      return this.chronicle().flags.freedLines ? '<p class="flameline">Your flame is freed. The line begins again with whoever comes next.</p>' : '';
    }
    const ev = (g.s.chronOut || []).find((e) => e.t === 'death');
    if (!ev) return '';
    const unwalked = g.s.walk && g.s.walk.passed == null ? ` <span style="color:var(--dim)">${esc(WALK_TEXT.short(g.s.walk))}</span>` : '';
    const rec = ev.rec, mem = memoryFor(rec);
    const parts = [];
    const grudge = mem?.id === 'grudge-unique';
    if (grudge) parts.push(`Your flame will remember: <b>${esc(rec.killerName)}</b> has your lantern now.`);
    else if (mem) parts.push(`Your flame will remember: <b>${esc(mem.name)}</b>.`);
    if (rec.depth > 0 && !(grudge && rec.killerUnique)) parts.push(rec.killerUnique ? `${esc(rec.killerName)} takes your lantern.` : `Your lantern will burn on at depth ${rec.depth} for ${GUTTER_NIGHTS} nights.`);
    if (g.s.daily) parts.push('<span style="color:var(--dim)">(Today’s descent has no memories and no fallen lanterns in it, so everyone plays the same one.)</span>');
    if (unwalked) parts.push(unwalked);
    return parts.length ? `<p class="flameline">${parts.join(' ')}</p>` : '';
  };

  // ---------- the Night card ----------
  P.showNightCard = function showNightCard(then) {
    const c = this.chronicle();
    const lines = nightCardLines(this.nightChanges);
    // The Long Night (src/longnight.js): a page turned tonight is read under the news.
    const page = this.nightPage || null;
    if (!lines.length && !page) lines.push('The chapel bell counts another night. Nobody below is listening.');
    const pageHtml = page ? `<div class="lnpage" style="animation-delay:${0.35 + lines.length * 0.35}s"><h3>${esc(LN.cardHead(page.n, page.title))}${page.night ? ` <small>${esc(LN.chapterNight(page.night))}</small>` : ''}</h3><p>${esc(page.text)}</p></div>` : '';
    let done = false;
    const go = () => { if (done) return; done = true; then(); };
    this.openModal(`
      <h2>Night ${c.night + 1}.</h2>
      ${lines.length ? `<ul class="ch">${lines.map((l, i) => `<li style="animation-delay:${0.25 + i * 0.35}s">${esc(l)}</li>`).join('')}</ul>` : ''}
      ${pageHtml}
      <p class="any">Press any key.</p>
      <div class="btns" style="justify-content:center"><button class="btn main" id="n-go">Go on</button></div>`,
    (e) => { if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return; e.preventDefault(); go(); }, false);
    $('sheet').className = 'nightcard';
    $('n-go').onclick = go;
    if (page) this.sfx?.play?.('page'); // a page of the Long Night turns
    this.nightChanges = null;
    this.nightPage = null;
  };

  // The night the player is in: the descent under way or about to start is night
  // c.night + 1 (as the Night card says); a run that has ended and been folded in is c.night.
  P.nightNow = function nightNow() {
    const c = this.chronicle(), g = this.game;
    return g?.s?.over && this.chronRecorded === g ? c.night : c.night + 1;
  };

  // ---------- the Chronicle panel ----------
  P.showChronicle = function showChronicle(back, tab = this.chronTab || 'shaft') {
    const ui = this;
    back ||= () => this.closeModal();
    const tabs = [['shaft', 'The Shaft'], ['names', 'The Wall of Names'], ['line', 'The Line of the Flame'], ['night', LN.name], ['monsters', MP.tabName], ['codex', CODEX_TEXT.tabName]];
    let sort = this.chronSort || 'night';
    // focus: the tab or sort button that changed what is shown keeps focus on its
    // new copy, so a screen reader says the tab (role tab, selected) as Help does.
    const draw = (focus) => {
      this.chronTab = tab;
      const c = this.chronicle(), t = c.totals;
      const body = tab === 'shaft' ? this.shaftHtml() : tab === 'names' ? this.namesHtml(sort) : tab === 'night' ? this.longNightHtml() : tab === 'monsters' ? this.monsterBookHtml() : tab === 'codex' ? (this.codexHtml?.() || '') : this.lineHtml();
      const sheet = $('sheet');
      const y = sheet.querySelector('.scrollbox')?.scrollTop || 0;
      sheet.innerHTML = `
        <h2>The Chronicle</h2>
        <p class="head">Night <b>${ui.nightNow()}</b> · <b>${t.runs || 0}</b> ${t.runs === 1 ? 'descent' : 'descents'} · <b>${t.wins || 0}</b> won${wonHow(t)} · deepest <b>${t.deepest || 0}</b> · <b>${t.kills || 0}</b> slain${t.lampsLit ? ` · <b>${t.lampsLit}</b> ${t.lampsLit === 1 ? 'lamp' : 'lamps'} relit` : ''}${t.landmarks ? ` · <b>${t.landmarks}</b> ${t.landmarks === 1 ? 'landmark' : 'landmarks'} found` : ''}${ledgerNote(c.ledger)}</p>
        <div class="tabs" role="tablist">${tabs.map(([id, name], i) => `<button role="tab" data-tab="${id}" aria-selected="${tab === id}"><kbd>${i + 1}</kbd>${name}</button>`).join('')}</div>
        <div role="tabpanel">${body}</div>
        <div class="btns"><button class="btn main" id="ch-back"><kbd>Esc</kbd> Back</button></div>`;
      sheet.className = 'chron';
      const box = sheet.querySelector('.scrollbox'); if (box) box.scrollTop = y;
      for (const b of sheet.querySelectorAll('[data-tab]')) b.onclick = () => { tab = b.dataset.tab; draw('tab'); };
      for (const b of sheet.querySelectorAll('[data-sort]')) b.onclick = () => { sort = ui.chronSort = b.dataset.sort; draw('sort'); };
      // Walk their road (src/walkroad.js): Back from making the character returns here.
      for (const b of sheet.querySelectorAll('[data-walk]')) b.onclick = () => { const r = ui.chronicle().line[Number(b.dataset.walk)]; if (r) ui.walkRoad(r, () => ui.showChronicle(back, 'line')); };
      $('ch-back').onclick = back;
      this.labelSheet();
      if (focus) sheet.querySelector(focus === 'sort' ? `[data-sort="${sort}"]` : `[data-tab="${tab}"]`)?.focus({ preventScroll: true });
    };
    this.openModal('<h2>The Chronicle</h2>', (e) => {
      if (e.key === 'Escape' || ui.keymap[e.key] === 'chronicle') { e.preventDefault(); back(); return; }
      const i = ['1', '2', '3', '4', '5', '6'].indexOf(e.key);
      const cur = tabs.findIndex(([id]) => id === tab);
      if (i >= 0) { tab = tabs[i][0]; draw('tab'); return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tab = tabs[(cur + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length][0]; draw('tab'); }
    }, false);
    draw();
    this.focusSheet();
  };

  // (1) The Shaft: the city in cross-section, Emberwell at the top.
  P.shaftHtml = function shaftHtml() {
    const c = this.chronicle(), g = this.game?.s ? this.game : null;
    const rows = [];
    let lastBand = null;
    for (let d = 0; d <= MAX_DEPTH; d++) {
      const band = bandOf(d, g);
      const firstOf = band.id !== lastBand;
      lastBand = band.id;
      const place = placeThisRun(g, d);
      const marks = [];
      for (const gu of c.gutters) {
        if (gu.depth !== d) continue;
        if (gu.holder) marks.push(`<span class="gut held" title="${esc(gu.killerName)} carries it. Kill them to bring it home."><b>¤</b> ${esc(first(gu.name))}, carried</span>`);
        else if (g?.s.flame?.done?.[gu.id] === 'oil') marks.push(`<span class="gut dark" title="You took the last of its oil this descent."><b>¤</b> ${esc(first(gu.name))} · dark</span>`);
        else {
          // Tended this descent: its nights, until the descent is in the Chronicle (which counts them).
          const n = gu.nights + (g && this.chronRecorded !== g && g.s.flame?.done?.[gu.id] === 'tend' ? TEND_NIGHTS : 0);
          marks.push(`<span class="gut" title="${esc(gu.name)}, night ${gu.night}. Taken by ${esc(gu.cause || 'the dark')}. ${n} night${n === 1 ? '' : 's'} of oil left."><b>¤</b> ${esc(first(gu.name))} · ${n} night${n === 1 ? '' : 's'}</span>`);
        }
      }
      const deaths = c.line.filter((r) => r.depth === d);
      if (deaths.length) marks.push(`<span class="dag" title="${esc(deaths.map((r) => `${r.name}, night ${r.night}`).join('; '))}">${'†'.repeat(Math.min(deaths.length, 6))}</span>`);
      const here = g && g.s.depth === d ? `<span class="here${g.s.over && !g.s.won ? ' dead' : ''}" title="${g.s.over ? (g.s.won ? 'Where you won' : 'Where you fell') : 'You are here'}">@</span>` : '';
      let extra = '';
      for (const fn of SHAFT_MARKERS) { try { extra += fn(g, d, c) || ''; } catch { /* a broken marker draws nothing */ } }
      const label = d === 0 ? TOWN_NAME : place || (d === MAX_DEPTH ? 'The Warden’s Hall' : g ? 'not yet' : '');
      const cls = `st${firstOf ? ' first' : ''}${d === 0 ? ' town' : d === MAX_DEPTH ? ' hall' : ''}`;
      rows.push(`<div class="dn">${d === 0 ? '' : d}</div>
        <div class="${cls}" style="--band:${band.colour}">${here}<span class="pl${place || d === 0 || d === MAX_DEPTH ? '' : ' un'}">${esc(label)}</span>${marks.join('')}${extra ? `<span class="mk">${extra}</span>` : ''}</div>
        <div class="side">${firstOf && d > 0 && d < MAX_DEPTH ? `<span class="dist">${esc(band.name)}</span>${stallMark(band, c)}` : ''}</div>`);
    }
    return `<div class="shaft"><div class="sky">· · · the sky · · ·</div>${rows.join('')}</div>
      <div class="legend"><span><b style="color:#fff1d6">@</b> you</span><span><b style="color:#ffb347">¤</b> a gutterlight (nights of oil left)</span><span><b>†</b> where your line went out</span><span><b style="color:#ffd27a">Ψ</b> a city lamp (lit or dark${g ? ' this descent' : ''}; ×n: relit on n nights in all)</span>${Object.keys(c.keptLamps || {}).length ? '<span><b style="color:#e8c070;text-shadow:0 0 5px #ffb86088">Ψ</b> a kept lamp (the lamplighters keep it burning; hover for its nights)</span>' : ''}<span><b style="color:#ffe2a0">◆</b> a landmark you found</span>${c.flags.freedLines ? `<span>Lines freed: ${c.flags.freedLines}</span>` : ''}</div>
      ${registerLine(c)}`;
  };

  // Long game III: under a district's name, its stall in Emberwell (src/stalls.js):
  // open once every lamp there has burned again; how far the register has come before.
  function stallMark(band, c) {
    if (!STALLS.some((st) => st.stall === band.id)) return '';
    const r = districtRegister(c, band.id);
    if (r.open) return `<span class="stallmk open" title="${esc(STALL_TEXT.shaftOpenTip(band.name))}">${esc(STALL_TEXT.shaftOpen)}</span>`;
    if (r.shut) return `<span class="stallmk" title="${esc(STALL_TEXT.shaftShutTip(band.name, r.have, r.total))}">${esc(STALL_TEXT.shaftShut(r.have, r.total))}</span>`;
    return '';
  }

  // The Relit City register, in one line under the Shaft's legend.
  // (The Long Night tab's body is longNightTabHtml below, a plain function for the tests.)
  function registerLine(c) {
    const r = lampRegister(c);
    if (!r.ever && !r.unrecorded) return '';
    const before = r.unrecorded ? ` ${r.unrecorded} ${r.unrecorded === 1 ? 'lamp was' : 'lamps were'} relit before the lamplighters began it.` : '';
    const all = r.allNight ? ` Every lamp has burned again since night ${r.allNight}.` : '';
    return `<p class="register"><b>The Relit City register:</b> ${r.ever} of ${r.total} city lamps have burned again since the city went dark.${all}${before} Hover over a lamp for who lit it.</p>`;
  }

  // (2) The Wall of Names: every descent, newest first.
  P.namesHtml = function namesHtml(sort = 'night') {
    const c = this.chronicle(), reg = this.reg;
    const recs = c.records.slice();
    if (sort === 'depth') recs.sort((a, b) => (b.deepest || 0) - (a.deepest || 0) || (b.night || 0) - (a.night || 0));
    else if (sort === 'score') recs.sort((a, b) => (b.score || 0) - (a.score || 0));
    else recs.sort((a, b) => (b.night || 0) - (a.night || 0));
    const kin = (r) => { const c = reg.calling?.[r.calling || r.kit]; return [reg.ancestry?.[r.ancestry]?.name, c?.name && kitLabel(c.name, findLoadout(c, r.loadout)?.name)].filter(Boolean).join(' '); };
    // group 7: a dawn win (the stone carried to Emberwell), and a win that fell on the road home.
    // group 9: a keeper win (the stone set back, src/keeper.js).
    const cause = (r) => (r.dawn ? 'Carried the Dawnstone home at dawn' : r.keeper ? KEEPER_TEXT.cause : r.ending === 'road' ? `Lifted the Dawnstone, fell on the road home${r.road?.fell?.depth ? ` at depth ${r.road.fell.depth}` : ''}` : r.won ? 'Lifted the Dawnstone' : r.deathBy ? `Taken by ${causeName(r.deathBy)}` : 'Lost in the dark');
    const rows = recs.map((r) => `<tr class="${r.dawn ? 'won dawn' : r.keeper ? 'won keeper' : r.won ? 'won' : ''}"><td>${esc(r.name || 'Someone')}<small>${esc(kin(r))}</small></td><td class="n">${r.night ?? ''}</td>
      <td>${esc(r.deepestName || `Depth ${r.deepest ?? r.depth ?? '?'}`)}<small>depth ${r.deepest ?? '?'} · level ${r.level ?? '?'}</small></td><td>${esc(cause(r))}${moddedMark(r)}${clampTier(r.tier) ? `<small>${TIER_TEXT.record(clampTier(r.tier))}</small>` : ''}</td><td class="n">${r.score ?? 0}</td></tr>`).join('');
    const b = (id, name) => `<button data-sort="${id}" aria-pressed="${sort === id}">${name}</button>`;
    return `<div class="sorts">Sort by ${b('night', 'night')}${b('depth', 'depth')}${b('score', 'score')}</div>
      ${recs.length ? `<div class="scrollbox"><table class="names"><thead><tr><th>Name</th><th>Night</th><th>Reached</th><th>How it ended</th><th>Score</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<p class="k" style="color:var(--dim)">No names yet. The wall is clean, and waiting.</p>'}`;
  };

  // (3) The Line of the Flame: the dead your flame came from, and what it remembers.
  // (4) The Long Night: every page read so far, and what turns the next.
  P.longNightHtml = function longNightHtml() {
    return longNightTabHtml(this.chronicle());
  };

  // (5) Monsters: every kind met, with its page (src/monsterpages.js). A descent
  // under way (not yet folded into the Chronicle) counts too.
  P.monsterBookHtml = function monsterBookHtml() {
    const g = this.game?.s && this.chronRecorded !== this.game ? this.game : null;
    const pages = addPages(addPages({}, this.chronicle().monsters), g?.runPages?.());
    return monsterBookTabHtml(this.reg?.monsters || [], pages);
  };

  P.lineHtml = function lineHtml() {
    const c = this.chronicle(), reg = this.reg, g = this.game?.s ? this.game : null;
    const live = g && !g.s.over;
    const mems = live ? g.s.memories || [] : memoriesFor(c.line);
    const given = new Map(memoriesFor(c.line).map((m) => [m.from + ':' + m.night, m]));
    const kin = (r) => [reg.ancestry?.[r.ancestry]?.name, reg.calling?.[r.calling]?.name].filter(Boolean).join(' ');
    const how = (r) => (r.killerName ? `taken by ${aName(r.killerName)}` : r.deathBy ? `taken by ${causeName(r.deathBy)}` : 'lost');
    const chain = c.line.map((r, i) => {
      const m = given.get(r.name + ':' + r.night);
      const walked = r.walked && typeof r.walked === 'object' ? `<div class="walked">Avenged: ${esc(r.walked.by || 'Someone')} walked their road, night ${esc(r.walked.night ?? '?')}.</div>` : '';
      const road = walkable(r) ? `<button class="btn walk" id="ch-walk-${i}" data-walk="${i}" title="A new descent on ${esc(r.name)}’s seed: the same streets, a mark where they fell (depth ${r.depth}). Go deeper to avenge them. No memories on another’s road.">Walk their road</button>` : '';
      return `<div class="candle${i >= 3 ? ' old' : ''}"><b>${esc(r.name)}</b><small>${esc(kin(r))}${kin(r) ? ' · ' : ''}night ${r.night}</small>
        <small>${esc(r.place || `Depth ${r.depth}`)}, ${esc(how(r))}</small>${m ? `<div class="gives">Gives: ${esc(m.name)}</div>` : ''}${walked}${road}</div>`;
    }).join('');
    const ama = c.flags.ama || [];
    return `<div class="line">
      <div class="scrollbox"><div class="chain">${chain || '<p class="k" style="color:var(--dim)">The line is empty. Your flame was lit fresh at the Chapel of the Last Candle, and remembers nothing.</p>'}</div></div>
      <div class="mems"><h3>${live ? 'Your flame remembers' : 'The next flame will remember'}</h3>
        ${mems.length ? mems.map((m) => `<div class="mem"><b>${esc(m.name)}</b><p>${esc(m.desc)}</p><p style="color:var(--dim)">From ${esc(m.from)}, night ${m.night}.</p></div>`).join('') : `<p class="none">${live && g.s.daily ? 'Nothing. Today’s descent is the same for everyone, so the flame keeps its memories to itself.' : live && g.s.walk ? `Nothing. On ${esc(g.s.walk.name)}’s road the flame keeps its memories to itself.` : 'Nothing yet. Memories come from the three most recent deaths in the line.'}</p>`}
        <p style="color:var(--dim);font-size:14px">Each death passes a warning to the next flame, not a gift. A win frees the flame, and the line starts again.${c.flags.freedLines ? ` Lines freed so far: <b>${c.flags.freedLines}</b>.` : ''}</p>
        ${takersHtml(c)}
        ${roadsHtml(c)}
        ${ama.length ? `<p class="ama">Sister Ama's candle wall, in the Chapel of the Last Candle, for lanterns burnt down: ${esc(ama.slice(-12).join(', '))}${ama.length > 12 ? `, and ${ama.length - 12} more` : ''}.</p>` : ''}
      </div></div>`;
  };

  // Roads walked past, lifetime (src/walkroad.js): the newest few.
  function roadsHtml(c) {
    const all = roadsWalked(c);
    if (!all.length) return '';
    const rows = all.slice(-6).reverse().map((r) => `${esc(r.by)} walked ${esc(r.name)}’s road past depth ${esc(r.depth ?? '?')} (night ${esc(r.on ?? '?')})`);
    return `<p class="roads" style="font-size:14px"><b>Roads walked: ${all.length}.</b> ${rows.join('; ')}${all.length > 6 ? '; and more' : ''}.</p>`;
  }

  // The uniques that have taken lanterns from the line, with their titles (src/carried.js).
  function takersHtml(c) {
    const all = carriedTally(c);
    if (!all.length) return '';
    return `<p class="takers" style="font-size:14px"><b>${esc(CARRIED_TEXT.lineHead)}.</b> ${all.slice(0, 6).map((e) => esc(CARRIED_TEXT.lineRow(e.name, e.title, e.taken, e.home))).join(' ')}</p>`;
  }

  // ---------- the side panel: the flame's memories ----------
  const flameBlock = {
    id: 'flame', order: 30,
    html(g) {
      const mems = g?.s?.memories || [];
      const w = g?.s?.walk;
      if (w) return `<div class="flameblock walkblock" title="${esc(w.passed != null ? WALK_TEXT.tipPassed(w) : WALK_TEXT.tip(w))}"><h4><i></i>${esc(w.name)}’s road</h4><span>${w.passed != null ? 'Walked: avenged' : `Their mark: depth ${w.depth}`}</span></div>`;
      if (!mems.length) return '';
      const shudder = g.player.flameShudder != null && g.s.turn - g.player.flameShudder <= 1;
      return `<div class="flameblock${shudder ? ' shudder' : ''}" title="Press ; for the Line of the Flame"><h4><i></i>The flame remembers</h4>${mems.map((m) => `<span title="${esc(m.desc)}">${esc(m.name)}</span>`).join('')}</div>`;
    },
  };
  const origSide = P.renderSide;
  P.renderSide = function renderSide(...a) {
    if (this.sideBlocks && !this.sideBlocks.includes(flameBlock)) this.sideBlocks.push(flameBlock);
    const r = origSide.apply(this, a);
    const g = this.game;
    if (!this.sideBlocks && g && typeof document !== 'undefined') {
      let el = $('flame-block');
      const vit = $('vitals');
      if (!el && vit) { el = document.createElement('div'); el.id = 'flame-block'; vit.after(el); }
      if (el) el.innerHTML = flameBlock.html(g);
    }
    const oil = document.querySelector('#side .bar.oil');
    if (oil && g) oil.classList.toggle('shudder', g.player.flameShudder != null && g.s.turn - g.player.flameShudder <= 1);
    return r;
  };

  // ---------- hover: a gutterlight ----------
  const origTip = P.tooltip;
  P.tooltip = function tooltip(c, e) {
    origTip.call(this, c, e);
    const g = this.game, lv = g?.level, tip = $('tip');
    if (!lv || !inside(lv, c.x, c.y) || !lv.seen[idx(lv, c.x, c.y)]) return;
    const mk = g.walkMark?.(), w = g.s.walk;
    if (mk && mk.x === c.x && mk.y === c.y && !(c.x === g.player.x && c.y === g.player.y) && !(g.monsterAt(c.x, c.y) && g.canSee(g.monsterAt(c.x, c.y)) && !g.monsterAt(c.x, c.y).disguised)) {
      tip.innerHTML = `<h4><span class="g" style="color:${WALK_COLOUR}">${WALK_GLYPH}</span> ${esc(w.name)}’s mark</h4><p>${esc(w.passed != null ? WALK_TEXT.tipPassed(w) : WALK_TEXT.tip(w))}</p>`;
      tip.hidden = false;
      placeTip(tip, e);
      return;
    }
    const gu = (lv.gutters || []).find((q) => q.x === c.x && q.y === c.y);
    if (!gu || (c.x === g.player.x && c.y === g.player.y)) return;
    const m = g.monsterAt(c.x, c.y);
    if (m && g.canSee(m) && !m.disguised) return;
    const d = g.gutterDef(gu.id), done = g.flameState().done[gu.id];
    if (!d) return;
    tip.innerHTML = gu.state === 'dark'
      ? `<h4><span class="g" style="color:#6a5a48">¤</span> ${esc(d.name)}'s lantern</h4><p>Cold now. You took the last of its oil.</p>`
      : `<h4><span class="g" style="color:#ffb347">¤</span> ${esc(d.name)}'s lantern</h4><p>${esc(g.gutterText(gu))}</p>
        <p class="k">${done ? 'You have done what you came to do here.' : 'Step on it, or press g there, to take its oil, take the heirloom, or tend it.'}${gu.state === 'tended' ? ' You tended it.' : ''}</p>`;
    tip.hidden = false;
    placeTip(tip, e);
  };
  function placeTip(tip, e) {
    const st = $('stage').getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX - st.left + 16, y = e.clientY - st.top + 16;
    if (x + w > st.width - 4) x = e.clientX - st.left - w - 12;
    if (y + h > st.height - 4) y = e.clientY - st.top - h - 10;
    tip.style.left = Math.max(4, Math.min(x, st.width - w - 4)) + 'px';
    tip.style.top = Math.max(4, Math.min(y, st.height - h - 4)) + 'px';
  }

  installChronicleRender(Renderer);
}

// ---------- the map: gutterlights, stolen lanterns, the ember trail, shudders ----------
function hashf(a, b, c) { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

export function installChronicleRender(R) {
  const P = R.prototype;
  if (P.chronicleInstalled) return;
  P.chronicleInstalled = true;

  const origConsume = P.consume;
  P.consume = function consume(fx) {
    // Only what follows the last 'level' marker: the base consume drops the old map's
    // effects there, and would wipe arrival bursts pushed before it reached the marker.
    const fresh = fx.slice(fx.findLastIndex((e) => e.t === 'level') + 1);
    const r = origConsume.call(this, fx);
    const now = performance.now();
    for (const e of fresh) {
      if (e.t === 'shudder') {
        this.flashes.push({ x: e.x, y: e.y, r: 1.6, colour: '#ffb347', t0: now, dur: 450 });
        this.shake = Math.max(this.shake, 2.5);
      } else if (e.t === 'gutter' && !e.hidden) { // (hidden: a lantern back in the line out of your sight)
        const col = e.act === 'oil' ? '#ffd27a' : e.act === 'tend' ? '#fff1a8' : e.act === 'avenged' ? '#ffb347' : '#ffe9c0';
        this.flashes.push({ x: e.x, y: e.y, r: e.act === 'avenged' ? 3 : 2, colour: col, t0: now, dur: 900 });
        this.burst(e.x, e.y, col, e.act === 'oil' ? 16 : 22, now, e.act === 'oil' ? 0.6 : 1.1);
      } else if (e.t === 'walkmark' || e.t === 'walkpassed') {
        this.flashes.push({ x: e.x, y: e.y, r: e.t === 'walkpassed' ? 2.5 : 1.5, colour: WALK_COLOUR, t0: now, dur: 900 });
        if (e.t === 'walkpassed') this.burst(e.x, e.y, '#ffd9a0', 14, now, 0.9);
      } else if (e.t === 'ember') {
        (e.cells || []).forEach(([x, y], i) => this.burst(x, y, '#ffb347', 3, now + i * 90, 0.35));
      }
    }
    return r;
  };

  const origSigns = P.drawSigns;
  P.drawSigns = function drawSigns(g, lv, X, Y, cs) {
    const r = origSigns ? origSigns.call(this, g, lv, X, Y, cs) : undefined;
    try { drawFlame(this, g, lv, X, Y, cs); } catch { /* never break the frame */ }
    return r;
  };

  const origMini = P.minimap;
  P.minimap = function minimap(canvas) {
    const r = origMini.call(this, canvas);
    const g = this.g; if (!g || !g.level) return r;
    const lv = g.level, c = canvas.getContext('2d');
    const s = Math.max(1, Math.floor(canvas.width / lv.w));
    for (const gu of lv.gutters || []) {
      if (!lv.seen[idx(lv, gu.x, gu.y)] || gu.state === 'dark') continue;
      c.fillStyle = '#ffb347'; c.fillRect(gu.x * s - 1, gu.y * s - 1, s + 2, s + 2);
    }
    const mk = g.walkMark?.();
    if (mk && lv.seen[idx(lv, mk.x, mk.y)]) { c.fillStyle = WALK_COLOUR; c.fillRect(mk.x * s - 1, mk.y * s - 1, s + 2, s + 2); }
    for (const m of g.mireMarks?.() || []) {
      c.strokeStyle = m.kind === 'vent' ? '#b48cff' : '#9ac86a';
      c.lineWidth = 1;
      c.strokeRect(m.x * s - 1.5, m.y * s - 1.5, s + 3, s + 3);
    }
    this.minimapMarks(c, s); // the stairs, monsters in sight and you, back on top
    return r;
  };
}

function drawFlame(R, g, lv, X, Y, cs) {
  const ctx = R.ctx, now = performance.now(), s = g.s, F = s.flame;
  const reduced = R.reduced;
  // The ember trail: where the flame leans.
  if (F?.trail && F.trail.depth === s.depth && s.turn < F.trail.until) {
    const life = Math.max(0, Math.min(1, (F.trail.until - s.turn) / 30));
    F.trail.cells.forEach(([x, y], i) => {
      if (!inside(lv, x, y)) return;
      const wave = reduced ? 0.7 : 0.5 + 0.5 * Math.sin(now / 260 - i * 0.9);
      const a = (0.25 + 0.55 * wave) * life * (1 - i * 0.08);
      const px = X(x) + cs / 2, py = Y(y) + cs / 2;
      R.glow(px, py, cs * 0.7, 'rgba(255,160,70,', 0.35 * a);
      ctx.fillStyle = `rgba(255,${190 + Math.round(40 * wave)},120,${a})`;
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, cs * 0.09), 0, 7); ctx.fill();
    });
  }
  // Gutterlights.
  for (const gu of lv.gutters || []) {
    const i = idx(lv, gu.x, gu.y);
    if (!lv.seen[i]) continue;
    const vis = g.vis?.[i];
    const px = X(gu.x) + cs / 2, py = Y(gu.y) + cs / 2;
    if (gu.state === 'dark') {
      ctx.fillStyle = vis ? '#7a6a58' : '#4a4238';
      ctx.font = `700 ${Math.round(cs * 0.78)}px "JetBrains Mono",monospace`;
      ctx.fillText('¤', px, py + 1);
      continue;
    }
    const fl = reduced ? 1 : 0.85 + 0.1 * Math.sin(now / 110 + gu.x) + 0.06 * Math.sin(now / 47 + gu.y);
    if (vis) R.glow(px, py, cs * (gu.state === 'tended' ? 3.6 : 3.1), 'rgba(255,170,80,', 0.2 * fl);
    if (vis) R.glow(px, py, cs * 0.9, 'rgba(255,220,150,', 0.35 * fl);
    ctx.font = `800 ${Math.round(cs * 0.82)}px "JetBrains Mono",monospace`;
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillText('¤', px + 1.5, py + 2.5);
    ctx.fillStyle = vis ? `rgba(255,${Math.round(170 + 40 * fl)},80,1)` : '#8a6a3a';
    ctx.fillText('¤', px, py + 1);
    if (vis && !reduced && hashf(gu.x, gu.y, Math.floor(now / 140)) < 0.18) R.burst(gu.x, gu.y - 0.2, '#ffcf7a', 1, now, 0.25);
  }
  // Walk their road: the mark where they fell, under whatever stands on it.
  const mk = g.walkMark?.();
  if (mk && inside(lv, mk.x, mk.y) && lv.seen[idx(lv, mk.x, mk.y)] && !(mk.x === g.player.x && mk.y === g.player.y)) {
    const vis = g.vis?.[idx(lv, mk.x, mk.y)], px = X(mk.x) + cs / 2, py = Y(mk.y) + cs / 2;
    ctx.strokeStyle = vis ? 'rgba(232,216,176,.55)' : 'rgba(232,216,176,.25)';
    ctx.lineWidth = Math.max(1, cs * 0.06);
    ctx.beginPath(); ctx.arc(px, py, cs * 0.42, 0, 7);
    ctx.fillStyle = 'rgba(16,13,10,.72)'; ctx.fill(); // the soot ring hides the floor's own mark
    ctx.stroke();
    const busy = g.itemsAt?.(mk.x, mk.y)?.length || (vis && g.monsterAt(mk.x, mk.y)); // then the ring alone
    if (!busy) {
      ctx.font = `700 ${Math.round(cs * 0.7)}px "JetBrains Mono",monospace`;
      ctx.fillStyle = vis ? WALK_COLOUR : '#7a705c';
      ctx.fillText(WALK_GLYPH, px, py + 1);
    }
  }
  // A unique carrying a stolen lantern: its light goes with it.
  for (const m of s.monsters || []) {
    if (m.hp <= 0 || !m.grudge || !g.canSee(m)) continue;
    const d = R.disp?.get(m.id) || m;
    R.glow(X(d.x) + cs / 2, Y(d.y) + cs / 2, cs * 3.2, 'rgba(255,170,80,', 0.16 * (reduced ? 1 : 0.9 + 0.1 * Math.sin(now / 130)));
  }
}

// The Long Night tab (pure HTML from a Chronicle, for the tests too).
export function longNightTabHtml(c) {
  const told = longNightTold(c);
  const next = nextChapter(c);
  const pages = told.map((e) => `<div class="lnchap"><h3>${esc(LN.chapterHead(e.n, e.title))}${e.night ? ` <small>${esc(LN.chapterNight(e.night))}</small>` : ''}</h3><p>${esc(e.text)}</p></div>`).join('');
  const ready = next && chapterMet(next.chapter, longNightProgress(c)); // met already: it waits for the next night's end (one page a night)
  const foot = `<p class="lnnext">${esc(!next ? LN.done : ready ? LN.nextReady : LN.next(needWords(next.chapter)))}</p>`;
  return `<div class="longnight"><p class="lnintro">${esc(LN.tabIntro)}</p>
    <div class="scrollbox">${pages || `<p class="lnnext">${esc(LN.none)}</p>`}${told.length ? foot : ''}</div></div>`;
}

// The Monsters tab (pure HTML from the monster defs and the pages, for the tests too).
export function monsterBookTabHtml(monsters, pages) {
  const kinds = bookKinds(monsters);
  const met = (d) => (pages[d.id]?.seen || 0) > 0;
  const n = kinds.filter(met).length;
  const rows = kinds.map((d) => {
    if (!met(d)) return `<div class="mpage unmet"><h3><span class="g">?</span> ${esc(MP.unmet)}</h3></div>`;
    const c = pages[d.id];
    const secs = pageSectionsFor(d, c, tellsOfDef(d)).map((x) => `<p><b>${esc(x.title)}.</b> ${esc(x.text)}</p>`).join('');
    const locks = pageLocks(c).map((t) => `<p class="lock">${esc(t)}</p>`).join('');
    return `<div class="mpage"><h3><span class="g" style="color:${esc(d.colour)}">${esc(d.glyph)}</span> ${esc(d.name)}</h3>
      <p class="cnt">${esc(MP.counts(c))}</p>${secs}${locks}</div>`;
  }).join('');
  return `<div class="monbook"><p class="lnintro">${esc(MP.tabIntro)} ${esc(MP.metCount(n, kinds.length))}</p>
    <div class="scrollbox">${n ? rows : `<p class="lnnext">${esc(MP.none)}</p>${rows}`}</div></div>`;
}
