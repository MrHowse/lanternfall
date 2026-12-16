// The district arrival card: when you first set foot on a depth, a card fades
// in over the map with the district's name, the street's name, the depth and a
// line of lore. Any key or a click sends it away early, or a finger's first
// touch (src/ui-touchctl.js). Installed into the UI class with one line at the
// bottom of src/ui.js.
import { MAX_DEPTH } from './game.js';

export const CARD_FADE_IN = 400; // ms
export const CARD_HOLD = 2200; // ms
export const CARD_FADE_OUT = 600; // ms

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
#district-card{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:5}
#district-card .plate{pointer-events:auto;cursor:pointer;text-align:center;max-width:min(560px,86%);padding:22px 34px 20px;
  background:radial-gradient(ellipse at center,#0b0d0fe8 0%,#0b0d0fc8 55%,#0b0d0f00 100%);border-radius:18px;
  opacity:0;transform:translateY(6px) scale(.985);transition:opacity ${CARD_FADE_IN}ms ease-out,transform ${CARD_FADE_IN}ms ease-out}
#district-card.on .plate{opacity:1;transform:none}
#district-card.off .plate{opacity:0;transform:translateY(-4px);transition:opacity ${CARD_FADE_OUT}ms ease-in,transform ${CARD_FADE_OUT}ms ease-in}
#district-card .dist{font:400 15px "IM Fell English SC",Georgia,serif;letter-spacing:.32em;color:var(--accent,#ffb860);opacity:.9}
#district-card .rule{height:1px;margin:9px auto 10px;width:62%;background:linear-gradient(90deg,transparent,var(--accent,#ffb860),transparent);opacity:.55}
#district-card .place{font:400 clamp(30px,4.4vw,46px)/1.05 "IM Fell English SC",Georgia,serif;color:#f3ead8;text-shadow:0 0 18px #000,0 0 32px var(--glow,#ffb86044)}
#district-card .depth{font:500 13px var(--glyph);color:var(--dim);margin-top:8px;letter-spacing:.12em}
#district-card .lore{font-style:italic;color:#d8cfbf;margin-top:12px;font-size:17px;line-height:1.35;text-shadow:0 1px 6px #000}
@media (prefers-reduced-motion: reduce){#district-card .plate,#district-card.off .plate{transition:none;transform:none}}
html.reduce-motion #district-card .plate,html.reduce-motion #district-card.off .plate{transition:none;transform:none}`;

// Accent colours per district: the card's small caps and rule.
const ACCENT = {
  cellarways: '#d0a070', chandlers: '#ffc260', bellwater: '#7fc4e8', wickworks: '#ff8a4a',
  nave: '#c8d4ff', rootward: '#a8d870', hall: '#ff7a96',
};

// Keys that dismiss the arrival card and still act: moving (and so attacking) and
// waiting; and D, which describes the new place (group 11h, src/describe.js).
// Given the UI's live tables (keymap and dirs, with the player's key changes), it
// goes by what the key does now; PASS_KEYS are the default keys, for callers without them.
const PASS_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'h', 'j', 'k', 'l', 'y', 'u', 'b', 'n', '.', '5', 'D']);
export function cardPassKey(e, keymap, dirs) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (/^Numpad[1-9]$/.test(e.code || '')) return true;
  if (!keymap || !dirs) return PASS_KEYS.has(e.key);
  const act = keymap[e.key];
  return !!dirs[e.key] || act === 'wait' || act === 'describe';
}

export function installDistrictsUi(UI) {
  const P = UI.prototype;
  const after = P.after;
  // Look for a card among this action's effects before the renderer eats them.
  P.after = function (...args) {
    const card = this.game?.fx?.findLast?.((e) => e.t === 'card');
    after.apply(this, args);
    if (card && this.game && !this.game.s.over) this.showDistrictCard(card);
  };

  P.showDistrictCard = function (card) {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('district-card-css')) {
      const st = document.createElement('style');
      st.id = 'district-card-css'; st.textContent = CSS;
      document.head.appendChild(st);
    }
    this.hideDistrictCard(true);
    const stage = document.getElementById('stage');
    if (!stage) return;
    const el = document.createElement('div');
    el.id = 'district-card';
    el.setAttribute('role', 'status');
    const accent = ACCENT[card.district] || '#ffb860';
    el.style.setProperty('--accent', accent);
    el.style.setProperty('--glow', accent + '44');
    el.innerHTML = `<div class="plate">
      <div class="dist">${esc(card.title)}</div>
      <div class="rule"></div>
      <div class="place">${esc(card.sub)}</div>
      <div class="depth">depth ${Number(card.depth)} of ${MAX_DEPTH}</div>
      ${card.line ? `<div class="lore">${esc(card.line)}</div>` : ''}
    </div>`;
    stage.appendChild(el);
    el.querySelector('.plate').addEventListener('click', () => this.hideDistrictCard());
    // Any key sends it away early. Most keys do nothing else, but a move, attack or
    // wait goes through: a fall can land you next to something, and an eaten key
    // there feels like lag.
    this.cardKey = (e) => {
      if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key) || this.modalKey) return;
      const through = cardPassKey(e, this.keymap, this.dirs);
      if (!through) { e.preventDefault(); e.stopImmediatePropagation(); }
      this.hideDistrictCard();
    };
    addEventListener('keydown', this.cardKey, true);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    this.cardTimer = setTimeout(() => this.hideDistrictCard(), CARD_FADE_IN + CARD_HOLD);
    this.districtCard = el;
  };

  // Fade the card out (or remove it at once with now = true).
  P.hideDistrictCard = function (now = false) {
    const el = this.districtCard;
    clearTimeout(this.cardTimer);
    if (this.cardKey) { removeEventListener('keydown', this.cardKey, true); this.cardKey = null; }
    if (!el) return;
    this.districtCard = null;
    if (now || this.r?.reduced) { el.remove(); return; }
    el.classList.remove('on'); el.classList.add('off');
    setTimeout(() => el.remove(), CARD_FADE_OUT);
  };
}
