// The lantern in the side panel: a gauge with four flame notches (click one to
// turn the dial), the oil bar and how long the oil lasts at each setting, and
// where you left the lantern if it is set down. Also the side-panel block
// system other modules use, and the tooltip for a set-down lantern.
//
// installLanternUi(UI) is called once at the bottom of src/ui.js.
//   UI.sideBlocks: [{ id, order, html(game) }]. Push to it from an installer
//   (or to ui.sideBlocks at run time, the same array). Blocks are drawn in
//   order, under the health and experience bars; html returns a string, or ''
//   to show nothing.
import { DIAL, LANTERN_GLYPH, LANTERN_COLOUR } from './lantern.js';
import { idx, inside } from './mapgen.js';
import { FLASH, LANCE } from './data/lanternarts.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);

// Flame notches: taller for brighter settings. Shuttered is a closed tin shutter.
const NOTCH_H = [11, 13, 16, 19];
const FLAME = 'M6 0C7 3 11 5.5 11 10.2A5 5 0 0 1 1 10.2C1 7.8 2.6 6.5 3.4 4.6C4.3 6 5.2 6.2 5.4 5.2C5.8 3.6 5.8 1.8 6 0Z';
const CORE = 'M6 7.2C6.7 8.6 8 9.4 8 11A2 2 0 0 1 4 11C4 9.6 5.4 8.8 6 7.2Z';
export const notchSvg = (n) => n === 0
  ? `<svg viewBox="0 0 12 16" width="${(NOTCH_H[0] * 0.75).toFixed(1)}" height="${NOTCH_H[0]}" aria-hidden="true"><rect x="1.5" y="3" width="9" height="12" rx="2" class="tin"/><rect x="3.5" y="8.3" width="5" height="1.6" rx=".8" class="slit"/></svg>`
  : `<svg viewBox="0 0 12 16" width="${(NOTCH_H[n] * 0.75).toFixed(1)}" height="${NOTCH_H[n]}" aria-hidden="true"><path d="${FLAME}" class="fl"/><path d="${CORE}" class="core"/></svg>`;

// What each setting is like, in a few words.
const FEEL = ['Dark. Burns nothing.', 'A bead of flame.', 'Everyday light.', 'Everything sees you.'];

// The lens over the glass, if any (src/data/lenses.js), for the gauge's tooltip.
const lensNote = (g) => { const l = g.equipped?.('lens'); return l ? ` Your ${g.itemName(l)} is fitted over the glass.` : ''; };
const fmtTurns = (n) => (n >= 10000 ? '10000+' : String(Math.round(n)));

// How many turns the oil lasts at dial setting n (Infinity if it burns nothing).
// Held up in a canal the 'oilBurn' filter makes every setting burn nothing; the
// estimate is about after you climb out, so it uses the plain rate there.
function oilEstimate(g, st, n) {
  const p = g.player, swim = !p.lantern && !!g.inCanal?.();
  const b = swim ? DIAL[n].burn * (1 - st.oilSave) : g.burnAt(n, st.oilSave);
  return b > 0 ? p.oil / b : Infinity;
}

// The phone's HP strip (src/ui-touch.js): turns of oil left as the lantern
// burns now, or Infinity when nothing burns (town, shuttered, dry, the stone).
// A set-down lantern burns at its own dial.
export function oilTurns(g) {
  const p = g.player, st = g.stats(), set = p.lantern;
  if (st.stone || p.noLantern || p.oil <= 0 || set?.out || (g.s.depth === 0 && !set)) return Infinity;
  const dial = set ? set.dial : st.dial;
  // Swimming douses a held lantern only; one set down keeps burning.
  return dial > 0 && (set || !g.inCanal?.()) ? oilEstimate(g, st, dial) : Infinity;
}

export function gaugeHtml(g) {
  const p = g.player, st = g.stats();
  const set = p.lantern, here = g.setLanternHere();
  const dial = set ? set.dial : st.dial;
  const dry = p.oil <= 0 || !!set?.out, town = g.s.depth === 0 && !set;
  const swim = !set && !!g.inCanal?.();
  const est = (n) => oilEstimate(g, st, n);
  const title = st.stone ? `The Dawnstone lights you: no oil burns and the dial does nothing. Flash and Lance still spend your ${Math.ceil(p.oil)} oil.` : `How long your ${Math.ceil(p.oil)} oil lasts: ${[1, 2, 3].map((n) => `${DIAL[n].name} ~${fmtTurns(est(n))} turns`).join(', ')}. Shuttered burns nothing.`;
  const notches = DIAL.map((d, n) => {
    const cur = n === dial, lit = cur && !dry && n > 0;
    const cls = ['lg-n', cur ? 'cur' : '', lit ? 'lit' : '', n === 3 ? 'blaze' : ''].filter(Boolean).join(' ');
    const can = !set && !p.noLantern && !st.stone; // the stone has no dial
    return `<button class="${cls}" data-dial="${n}" ${can ? '' : 'disabled'} title="${esc(`${d.name}: ${FEEL[n]}${n ? ` About ${fmtTurns(est(n))} turns of oil.` : ''}`)}" aria-label="Set the lantern to ${d.name}${cur ? ' (current)' : ''}" aria-pressed="${cur}">${notchSvg(n)}</button>`;
  }).join('');
  let name, line;
  if (st.stone) { name = 'The Dawnstone'; line = `On the road home the stone lights you: radius ${st.light}, no oil, no shutter. Everything awake sees you from ${st.notice}.`; }
  else if (p.noLantern) { name = 'No lantern'; line = 'You have lost your lantern. Your eyes will have to do.'; }
  else if (set) {
    name = `Set down · ${DIAL[dial].name}`;
    const where = g.lanternWhere();
    line = here && where === 'at your feet' ? (g.besideDarkLamp?.() ? 'At your feet. Press <kbd>d</kbd> to pick it up (<kbd>g</kbd> is for the lamp).' : 'At your feet. Press <kbd>d</kbd> or <kbd>g</kbd> to pick it up.') : `${where.startsWith('in ') ? 'Left' : 'Set down'} ${esc(where)}.${dry ? ' It has gone out.' : ' It still burns your oil.'}`;
  } else {
    name = DIAL[dial].name;
    if (town) line = 'The street lamps do the work: no oil burns in town.';
    else if (dry) line = 'No oil. Find a flask, or buy one in town.';
    else if (swim) line = `Held up in the water, it burns nothing. ~${fmtTurns(est(p.dialLit || 2))} turns at ${DIAL[p.dialLit || 2].name} once you climb out.`;
    else if (dial === 0) line = `Burns nothing. ~${fmtTurns(est(p.dialLit || 2))} turns at ${DIAL[p.dialLit || 2].name}.`;
    else line = `~${fmtTurns(est(dial))} turns at ${DIAL[dial].name}.`;
  }
  const sight = !st.stone && (set || dial === 0 || dry) ? 'dark sight' : `sight ${Math.floor(st.light)}`;
  // Flash (e): ready, or how long the wick still needs (src/lanternarts.js).
  const cool = g.flashReadyIn?.() || 0;
  const flash = p.noLantern || town ? '' : `<span title="${esc(`Flash (e): ${g.flashCost?.() ?? FLASH.oil} oil, dazzles everything in your light; then the wick needs ${g.flashCooldown?.() ?? FLASH.cooldown} turns. Lance (a): ${g.lanceCost?.() ?? LANCE.oil} oil, a beam ${g.lanceRange?.() ?? LANCE.range} tiles long that lights its line for ${g.lanceTurns?.() ?? LANCE.lightTurns} turns and marks what it touches.${lensNote(g)}`)}">${cool ? `flash in ${cool}` : 'flash ready'}</span>`;
  const facts = p.noLantern ? '' : `<span>${sight}</span><span>seen from ${st.notice}</span>${flash}`;
  const pct = Math.max(0, Math.min(100, (p.oil / p.maxOil) * 100)).toFixed(1);
  return `<div class="lantern-gauge${set ? ' set' : ''}${dry ? ' dry' : ''}" title="${esc(title)}">
    <div class="lg-top"><div class="lg-notches" role="group" aria-label="Lantern dial">${notches}</div>
      <div class="lg-name"><b>${esc(name)}</b><small>${esc(FEEL[dial] && !set && !p.noLantern && !st.stone ? FEEL[dial] : '')}</small></div></div>
    <div class="bar oil"><i style="width:${pct}%"></i><b><span>Oil</span><span>${Math.ceil(p.oil)} / ${p.maxOil}</span></b></div>
    <div class="lg-line">${line}</div>
    <div class="lg-facts">${facts}${st.stone ? '' : `<span class="lg-keys"><kbd>[</kbd><kbd>]</kbd> <kbd>f</kbd> ${setButton(g, here, town, dry)}</span>`}</div>
  </div>`;
}

// A button for d, so touch players can set the lantern down and pick it up.
function setButton(g, here, town, dry) {
  const p = g.player;
  if (p.noLantern) return '';
  if (p.lantern) {
    const atFeet = here && here.x === p.x && here.y === p.y;
    return atFeet ? `<button class="lg-set" data-lact="setdown" title="Pick the lantern up (${g.besideDarkLamp?.() ? 'd' : 'd or g'}). Takes a turn.">Pick up</button>` : '<kbd>d</kbd>';
  }
  if (town || dry || !(p.dial > 0)) return '<kbd>d</kbd>';
  return '<button class="lg-set" data-lact="setdown" title="Set the lantern down here (d). Takes a turn.">Set down</button>';
}

const STYLE = `
  .lantern-gauge{margin-top:6px;padding:7px 8px 6px;border:1px solid var(--line);border-radius:8px;background:linear-gradient(180deg,#1d1a15,#15171a)}
  .lantern-gauge.set{border-color:#ffd27a55}
  .lantern-gauge .lg-top{display:flex;align-items:flex-end;gap:10px}
  .lantern-gauge .lg-notches{display:flex;align-items:flex-end;gap:3px}
  .lantern-gauge .lg-n{display:flex;align-items:flex-end;justify-content:center;width:24px;height:28px;padding:0 0 3px;border:1px solid transparent;border-radius:6px;background:#0005}
  .lantern-gauge .lg-n:hover:not([disabled]),.lantern-gauge .lg-n:focus-visible{border-color:var(--amber);outline:none}
  .lantern-gauge .lg-n[disabled]{cursor:default}
  .lantern-gauge .lg-n.cur{border-color:#ffb86077;background:#2a2216}
  .lantern-gauge .lg-n:focus-visible{border-color:var(--amber);outline:2px solid var(--amber);outline-offset:1px}
  .lantern-gauge .fl{fill:#5a5046}.lantern-gauge .core{fill:#3a342d}
  .lantern-gauge .tin{fill:#5a5046}.lantern-gauge .slit{fill:#1a1714}
  .lantern-gauge .lg-n.cur .tin{fill:#7a6a52}.lantern-gauge .lg-n.cur .slit{fill:#ffb86088}
  .lantern-gauge .lg-n.cur .fl{fill:#8a7356}
  .lantern-gauge .lg-n.lit .fl{fill:#ffb860;filter:drop-shadow(0 0 4px #ff9d3acc)}
  .lantern-gauge .lg-n.lit .core{fill:#fff1c8}
  .lantern-gauge .lg-n.lit.blaze .fl{fill:#ffd27a;filter:drop-shadow(0 0 7px #ffc04dee)}
  .lantern-gauge.dry .lg-n.cur .fl{fill:#55504a;filter:none}
  .lantern-gauge .lg-name{display:flex;flex-direction:column;line-height:1.15;padding-bottom:2px}
  .lantern-gauge .lg-name b{color:var(--amber);font-size:15px}
  .lantern-gauge.set .lg-name b{color:${LANTERN_COLOUR}}
  .lantern-gauge .lg-name small{color:var(--dim);font-size:12.5px}
  .lantern-gauge .lg-line{font-size:13.5px;margin-top:4px;color:var(--ink)}
  .lantern-gauge .lg-facts{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:12.5px;color:var(--dim);margin-top:2px;align-items:center}
  .lantern-gauge .lg-facts>span{white-space:nowrap}
  .lantern-gauge .lg-keys{margin-left:auto;display:flex;gap:2px;align-items:center}
  .lantern-gauge .lg-keys kbd{font-size:10.5px;padding:0 3px}
  .lantern-gauge .lg-set{font-size:11.5px;padding:1px 6px;margin-left:4px;border:1px solid #ffd27a66;border-radius:5px;background:#2a2216;color:${LANTERN_COLOUR};white-space:nowrap}
  .lantern-gauge .lg-set:hover,.lantern-gauge .lg-set:focus-visible{border-color:var(--amber);outline:none}
  @media (prefers-reduced-motion: reduce){.lantern-gauge .lg-n.lit .fl{filter:none}}
  html.reduce-motion .lantern-gauge .lg-n.lit .fl{filter:none}
`;

export function installLanternUi(UI) {
  UI.sideBlocks ||= [];
  UI.sideBlocks.push({ id: 'lantern', order: 0, html: gaugeHtml });

  if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  // Draw every side block, in order, into a box under the vitals.
  UI.prototype.renderSideBlocks = function renderSideBlocks() {
    const g = this.game; if (!g) return;
    let box = $('side-blocks');
    if (!box) {
      box = document.createElement('div');
      box.id = 'side-blocks';
      $('vitals').after(box);
      // Clicks: a notch turns the dial (no turn spent).
      box.addEventListener('click', (e) => {
        const gg = this.game;
        const a = e.target.closest('[data-lact]');
        if (a && gg && !gg.s.over) { if (this.auto) this.stopAuto(); this.command(a.dataset.lact); return; }
        const b = e.target.closest('[data-dial]');
        if (!b || !gg || gg.s.over) return;
        if (this.auto) this.stopAuto();
        gg.setDial(Number(b.dataset.dial));
        this.after();
      });
    }
    const blocks = (this.sideBlocks || UI.sideBlocks).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    let html = '';
    // Each block in a box of its own (sb-<id>), so focus given back after a sheet never
    // lands in another block (the kept lamp's buttons and the dial share data-dial).
    for (const b of blocks) {
      try { const h = b.html(g) || ''; if (h) html += `<div id="sb-${esc(b.id)}">${h}</div>`; } catch (e) { console.error('Side block failed:', b.id, e); }
    }
    if (this.putHtml) this.putHtml(box, html); else if (box.innerHTML !== html) box.innerHTML = html;
  };

  // A set-down lantern you hover over says what it is.
  const tooltip = UI.prototype.tooltip;
  UI.prototype.tooltip = function lanternTooltip(c, e) {
    tooltip.call(this, c, e);
    const g = this.game, lv = g?.level, l = g?.player?.lantern, tip = $('tip');
    if (!l || l.depth !== g.s.depth || l.x !== c.x || l.y !== c.y || !inside(lv, c.x, c.y) || !lv.seen[idx(lv, c.x, c.y)]) return;
    if (c.x === g.player.x && c.y === g.player.y) return;
    const m = g.monsterAt(c.x, c.y);
    if (m && g.canSee(m) && !m.disguised) return;
    const dry = g.player.oil <= 0 || !(l.dial > 0) || l.out;
    const text = dry ? 'Your lantern, dark and dry. Pick it up with g.' : `Your lantern, burning at ${DIAL[l.dial].name}. Pick it up with g.`;
    const items = !tip.hidden && g.itemsAt(c.x, c.y).length ? tip.innerHTML : ''; // keep what lies beside it
    tip.innerHTML = `<h4><span class="g" style="color:${LANTERN_COLOUR}">${LANTERN_GLYPH}</span> Your lantern</h4><p>${esc(text)}</p>${items}`;
    tip.hidden = false;
  };
}
