// The side-panel note while you are swimming a canal: what the water is doing
// to you and your things, so the rules are on screen while they apply.
// installWaterglassUi(UI) is called once at the bottom of src/ui.js.
import { DIAL } from './lantern.js';
import { WATER } from './waterways.js';

const STYLE = `
  .swim-note{margin:6px 0 2px;padding:6px 8px 7px;border:1px solid #2a5a8a88;border-radius:7px;background:linear-gradient(180deg,#0e1a26,#0b141d);color:#cfe2f2;font-size:12.5px;line-height:1.35}
  .swim-note b{display:block;color:#8cc4f0;font-size:13.5px;margin-bottom:2px;letter-spacing:.02em}
  .swim-note b .w{color:#2a8ad0;margin-right:5px}
  .swim-note ul{margin:0;padding-left:15px}
  .swim-note li{margin:1px 0}
  .swim-note .warn{color:#ffb347}
  @media (prefers-reduced-motion: no-preference){html:not(.reduce-motion) .swim-note b .w{display:inline-block;animation:swimbob 1.6s ease-in-out infinite}}
  @keyframes swimbob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
`;

function swimHtml(g) {
  if (!g?.level || !g.player || g.s.depth === 0 || !g.inCanal?.()) return '';
  const p = g.player;
  const flasks = p.inv.filter((it) => it.type === 'oil').reduce((n, it) => n + (it.qty || 1), 0);
  const was = p.swim?.dial > 0 ? DIAL[p.swim.dial].name : null;
  const lantern = p.lantern || p.noLantern ? null : `Lantern held up, shuttered.${was ? ` It goes back to ${was} on dry land.` : ''}`;
  const oil = flasks ? `<li class="warn">${flasks} flask${flasks === 1 ? '' : 's'} of oil in your pack. About one stroke in ${Math.round(1 / WATER.spoil)} loses one.</li>` : '';
  return `<div class="swim-note" role="status"><b><span class="w" aria-hidden="true">≈</span>Swimming</b><ul>
    <li>Each stroke takes ${WATER.stepCost === 2 ? 'twice' : `${WATER.stepCost} times`} as long as a step.</li>
    ${lantern ? `<li>${lantern}</li>` : ''}${oil}
    <li>No healing in the water. The cold keeps your wounds open.</li>
    <li>Most things cannot follow you in. Some can.</li></ul></div>`;
}

export function installWaterglassUi(UI) {
  UI.sideBlocks ||= [];
  UI.sideBlocks.push({ id: 'swim', order: 5, html: swimHtml });
  // The lantern button cannot open the shutter in the water, so it does not offer to.
  const baseSide = UI.prototype.renderSide;
  if (baseSide) UI.prototype.renderSide = function renderSideSwimming(...args) {
    const out = baseSide.apply(this, args);
    const g = this.game, label = typeof document !== 'undefined' && document.getElementById('lantern-label');
    if (label && g?.player && g.s?.depth > 0 && g.inCanal?.() && !g.player.lantern && !g.player.noLantern) {
      label.textContent = 'Held up (swimming)';
      label.parentElement?.setAttribute('title', 'You cannot open the shutter in the water.');
      label.dataset.swim = '1';
    } else if (label?.dataset.swim) {
      // The HUD tips (src/ui-tips.js) may have moved the title into data-tip and aria-description,
      // and relabelKeys (src/ui-keys.js) keeps a copy in data-key-title; the button has no title of its own.
      delete label.dataset.swim;
      const b = label.parentElement;
      if (b) { b.removeAttribute('title'); delete b.dataset.tip; b.removeAttribute('aria-description'); delete b.dataset.keyTitle; }
    }
    return out;
  };
  if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
}
