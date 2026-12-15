// City lamps in the interface: a side-panel block (kindling progress, what g
// does beside a lamp, how many lamps burn), the lamp marks on the Shaft, a
// paragraph in the help, and the auto-run that waits beside a lamp while it
// catches. installLampsUi(UI) is called once at the bottom of src/ui.js.
import { T } from './tiles.js';
import { inside, tileAt } from './mapgen.js';
import { SHAFT_MARKERS } from './ui-chronicle.js';
import { KINDLE_HEAT, KINDLE_FEED, LAMP_OIL, LAMP_DEPTHS, STARVE_AT, RIDE_TURNS } from './data/lamps.js';
import { DIAL, BLAZE_MIN_OIL } from './lantern.js';
import { MAX_DEPTH } from './game.js';
import { lampEntry } from './lamps.js';
import { KEPT_TEXT } from './data/kept.js';
import { REVISIT_TEXT } from './data/revisit.js';

const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];

const STYLE = `
.lamps-block{background:linear-gradient(180deg,#1d1a12,#16150f);border:1px solid #4a3f26;border-radius:8px;padding:6px 9px;font-size:13.5px;color:#f0dfb0}
.lamps-block p{margin:2px 0}
.lamps-block b{color:#ffd27a;font-weight:600}
.lamps-block .lk{display:flex;align-items:center;gap:8px;color:var(--dim);font-size:12.5px;margin-top:3px}
.lamps-block .lk button{flex-shrink:0;white-space:nowrap;font-size:12px;padding:1px 8px;border:1px solid #ffd27a66;border-radius:5px;background:#2a2216;color:#ffd27a;cursor:pointer}
.lamps-block .lk button:hover,.lamps-block .lk button:focus-visible{border-color:#ffd27a;outline:none}
.lamps-block .wick{display:flex;gap:3px;margin:4px 0 2px}
.lamps-block .wick i{flex:1;height:7px;border-radius:3px;background:#3a3222}
.lamps-block .wick i.on{background:#ffb860;box-shadow:0 0 6px #ffb86099}
.lamps-block.kindling{border-color:#ffb860aa;box-shadow:0 0 12px #ffb86033 inset}
.lamps-block .count{color:var(--dim);font-size:12.5px}
.lamps-block .held{color:#c9b98a}
.lamps-block .fl{color:#fff0a0}
.lamps-block .dimx{color:var(--dim);font-size:12.5px}
.lamps-block .lk button+button{margin-left:-2px}
.lamps-block .count .g{font:800 14px var(--glyph);color:#ffd27a;margin-right:3px}
.shaft .mk .lampmk{font:800 12px var(--glyph);margin-left:3px}
.shaft .mk .lampmk.lit{color:#ffd27a;font-size:16px;line-height:1;text-shadow:0 0 6px #ffb860,0 0 12px #ffb860aa}
.shaft .mk .lampmk.dark{color:#4a5260}
.shaft .mk .lampmk.ever{color:#c9a85a;font-size:15px;line-height:1}
.shaft .mk .lampmk.kept{color:#e8c070;font-size:15px;line-height:1;text-shadow:0 0 5px #ffb86088}
.shaft .mk .lampreg{font-size:11px;color:#c9b98a;margin-left:1px;vertical-align:1px}
`;

// Is (x, y) next to a tile of type t?
function besideTile(lv, x, y, t) {
  for (const [dx, dy] of N8) if (inside(lv, x + dx, y + dy) && tileAt(lv, x + dx, y + dy) === t) return true;
  return false;
}

export function lampsHtml(g) {
  const s = g?.s, p = g?.player, lv = g?.level;
  if (!s || !p || !lv || s.over) return '';
  const n = g.lampsLit?.() || 0;
  const lines = [];
  let kindling = false, button = '';
  const k = s.kindle, r = s.lampRide;
  if (r && r.depth === s.depth) {
    kindling = true;
    const done = RIDE_TURNS - r.left;
    // A hop (src/revisit.js, s.lampRide.to) goes to another lamp, not home: rideHome's own test.
    if (r.to != null && !g.noRevisit && !g.onDawnRoad?.()) lines.push(REVISIT_TEXT.hopHold(g.placeName?.(r.to) ?? `depth ${r.to}`, r.left));
    else lines.push(`<b>Holding the post.</b> The line takes you home in ${r.left} more turn${r.left === 1 ? '' : 's'}.`);
    lines.push(`<div class="wick" aria-hidden="true">${Array.from({ length: RIDE_TURNS }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</div>`);
    button = '<button data-lact="wait" title="Wait a turn holding the post (. or space)">Wait</button><span>Step away and you let go.</span>';
  } else if (k && k.depth === s.depth) {
    kindling = true;
    const heat = k.heat || 0, feed = g.kindleFeed(), left = KINDLE_HEAT - heat;
    const own = !p.noLantern && !p.lantern && p.oil > 0;
    lines.push(`<b>Kindling the lamp.</b> ${heat} of ${KINDLE_HEAT} heat. Stay beside it.`);
    lines.push(`<div class="wick" aria-hidden="true">${Array.from({ length: KINDLE_HEAT }, (_, i) => `<i class="${i < heat ? 'on' : ''}"></i>`).join('')}</div>`);
    if (!feed) lines.push('<span class="held">Shuttered: the wick holds its heat. Open up when you want it to catch.</span>');
    else {
      const n = Math.ceil(left / feed);
      lines.push(`${own ? `Your lantern at ${DIAL[p.dial]?.name || 'Open'} feeds it ${feed} a turn` : `By hand, ${feed} a turn`}: it catches ${n === 1 ? 'next turn' : `in ${n} turns`}.`);
    }
    const l = lv.lamp;
    const ring = l ? (g.firstLightTargets?.(l.x, l.y) || []).filter((m) => g.canSee?.(m)) : [];
    if (ring.length) lines.push(`<b class="fl">${ring.length} in the ring.</b> When it catches, its first light takes ${ring.length === 1 ? 'it' : 'them'}.`);
    else lines.push('<span class="dimx">When it catches, its first light takes whatever stands in the ring.</span>');
    // Opening up goes back to the last lit setting, as f does: Open if that was a
    // Blaze and there is no longer oil enough for one.
    const open = p.dialLit === 3 && p.oil < BLAZE_MIN_OIL ? 2 : p.dialLit || 2;
    const hold = own && feed ? '<button data-dial="0" title="Shutter the lantern: the wick keeps its heat (f). No time passes.">Hold</button>'
      : own && !feed ? `<button data-dial="${open}" title="Open the lantern again (f): the wick takes your flame. No time passes.">${Math.ceil(left / (KINDLE_FEED[open] || 1)) <= 1 ? 'Let it catch' : 'Open up'}</button>` : '';
    button = `${hold}${feed ? '<button data-lact="wait" title="Wait a turn beside the lamp (. or space)">Wait</button>' : ''}<span>Step away and it goes out.</span>`;
  } else if (s.depth === 0) {
    if (besideTile(lv, p.x, p.y, T.LAMP) && (g.lineDepths?.().length || n)) {
      // Kept lamps (src/kept.js) are on the line too, no deeper than you have been.
      const keptOn = (g.lineDepths?.() || []).some((d) => !s.lamps?.[d]);
      lines.push(`<b>A lamp post.</b> The line runs from here to every lamp you have lit below${keptOn ? ', and every kept lamp no deeper than you have been' : ''}.`);
      button = '<button data-lact="lamp" title="Ride the lamp line (g)">Ride the line</button><span><kbd>g</kbd></span>';
    }
  } else {
    const l = lv.lamp;
    const near = l && Math.max(Math.abs(l.x - p.x), Math.abs(l.y - p.y)) === 1;
    if (near && l.lit && g.onDawnRoad?.()) {
      // The Dawn Road (src/dawnroad.js): no ride home, but a refuge.
      lines.push('<b>A burning city lamp: a refuge.</b> The lamp line will not carry the stone, but no hollow will step into this ring. Rest here (<kbd>r</kbd>) while they wait at its edge.');
      if (g.keptUnclaimed?.()) {
        // A kept lamp on the road (src/kept.js): it can still be topped up, but not ridden.
        lines.push(`<b>A kept lamp.</b> ${KEPT_TEXT.tip(Number(g.keptEntry?.(s.depth)?.nights) || 1)}`);
        button = '<button data-lact="lamp" title="Top it up (g)">Top it up</button><span><kbd>g</kbd></span>';
      }
    } else if (near && l.lit && g.keptUnclaimed?.()) {
      // Kept lamps (src/kept.js): the lamplighters kept it lit; top it up to make it yours.
      lines.push(`<b>A kept lamp.</b> ${KEPT_TEXT.tip(Number(g.keptEntry?.(s.depth)?.nights) || 1)} Or hold its post ${RIDE_TURNS} turns to ride home.`);
      button = '<button data-lact="lamp" title="Top it up, or ride the line home (g)">Top up or ride</button><span><kbd>g</kbd></span>';
    } else if (near && l.lit) {
      lines.push(`<b>A burning city lamp.</b> Hold its post for ${RIDE_TURNS} turns and it carries you home to Emberwell, free. Not with anything hunting you.`);
      button = '<button data-lact="lamp" title="Ride the line home (g)">Ride home</button><span><kbd>g</kbd></span>';
    } else if (near) {
      lines.push(l.paid ? '<b>A dead city lamp, full of your oil.</b> It only wants your flame.' : `<b>A dead city lamp.</b> ${LAMP_OIL} oil or a flask, then your lantern's flame: brighter is quicker, shuttered holds. The work is loud.`);
      button = `<button data-lact="lamp" title="Kindle the lamp (g)">${l.paid ? 'Coax it' : 'Kindle it'}</button><span><kbd>g</kbd></span>`;
    }
  }
  if (!lines.length && !n) return '';
  const count = n ? `<p class="count"><span class="g">Ψ</span>${n} city lamp${n === 1 ? '' : 's'} burning${(g.wardenLamps?.() ?? n) >= STARVE_AT ? '. The Warden is starved.' : ''}${g.wardenIgnoredLamps?.() > 0 ? ` (${g.wardenIgnoredLamps()} relit last night: the Warden takes no notice)` : ''}</p>` : '';
  return `<div class="lamps-block${kindling ? ' kindling' : ''}">${lines.map((l) => (l.startsWith('<div') ? l : `<p>${l}</p>`)).join('')}${button ? `<div class="lk">${button}</div>` : ''}${count}</div>`;
}

// The Shaft: a small lamp on each depth that has one. During a descent it is lit
// or dark for this descent (dark ones only on depths reached); beside it, the
// Relit City register says on how many nights anyone has ever relit it, when
// first and by whom. On the title screen (no descent) every lamp shows, gold if
// it has ever burned again and dim if never.
const escq = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function registerTip(e) {
  if (!e) return 'The register: never relit since the city went dark.';
  const times = e.relit === 1 ? 'on one night' : `on ${e.relit} nights`;
  const names = e.byName.map(([k, n]) => (n > 1 ? `${k} (${n})` : k)).join(', ');
  return `The register: relit ${times}. First by ${e.firstBy || 'someone'}, night ${e.firstNight ?? '?'}; last on night ${e.lastNight ?? '?'}.${names ? ` By ${names}.` : ''}`;
}
export function lampMarker(g, d, chron = null) {
  if (d < LAMP_DEPTHS[0] || d > LAMP_DEPTHS[1] || d >= MAX_DEPTH) return '';
  const e = chron ? lampEntry(chron, d) : null;
  const reg = e ? `<span class="lampreg" title="${escq(registerTip(e))}">×${e.relit}</span>` : '';
  if (!g) {
    if (!chron) return '';
    const k = chron.keptLamps?.[d];
    if (k && Number(k.nights) >= 1) return `<span class="lampmk ever kept" title="${escq(`${KEPT_TEXT.shaftNext(Number(k.nights))} ${registerTip(e)}`)}">Ψ</span>${reg}`;
    return `<span class="lampmk ${e ? 'ever' : 'dark'}" title="${escq(registerTip(e))}">Ψ</span>${reg}`;
  }
  const lit = !!g.s?.lamps?.[d];
  // A descent that has ended is in the Chronicle already: its kept lamps are the Chronicle's now.
  if (g.s?.over) {
    const k = chron?.keptLamps?.[d];
    if (!lit && k && Number(k.nights) >= 1) return `<span class="lampmk ever kept" title="${escq(`${KEPT_TEXT.shaftNext(Number(k.nights))} ${registerTip(e)}`)}">Ψ</span>${reg}`;
  }
  // Kept lamps (src/kept.js): burning for this descent, but not yours until topped up.
  const kept = !lit && !g.s?.over && g.keptEntry?.(d);
  if (kept && d <= (g.s?.stats?.deepest || 0)) return `<span class="lampmk kept" title="${escq(`${KEPT_TEXT.shaft(Number(kept.nights))} Top it up to make it yours. ${registerTip(e)}`)}">Ψ</span>${reg}`;
  // Only depths you have reached this descent: a mark on 'not yet' only reads as noise.
  // Not reached yet: only the register's count, as a small, plain mark.
  if (!lit && d > (g.s?.stats?.deepest || 0)) return e ? `<span class="lampreg solo" title="${escq(`Not reached this descent.${kept ? ` ${KEPT_TEXT.shaft(Number(kept.nights))}` : ''} ${registerTip(e)}`)}">Ψ×${e.relit}</span>` : '';
  const now = lit ? 'Its city lamp burns again' : 'Its city lamp is dark';
  return `<span class="lampmk ${lit ? 'lit' : 'dark'}" title="${escq(`${now}. ${registerTip(e)}`)}">Ψ</span>${reg}`;
}

const HELP = '<p><b>Dead city lamps</b> <span class="hg" style="color:#5a6a7a">Ψ</span> stand on every depth from 2 to 14. Press <kbd>g</kbd> beside one (or walk into it) to kindle it with oil, then stay beside it while your lantern feeds the wick: the brighter the dial, the sooner it catches, and shuttered it holds its heat. The work is loud, and things come. When it catches, its first light dazzles and sears whatever stands in its ring, so you may want to wait for them. A relit lamp <span class="hg" style="color:#ffd27a">Ψ</span> keeps a ring of light where no wanderer turns up, carries you home free if you hold its post a few turns with nothing hunting you, and every one leaves the Warden thinner. From any lamp post in Emberwell you can ride the line back down to the lamps you have lit.</p>';

export function installLampsUi(UI) {
  UI.sideBlocks ||= [];
  UI.sideBlocks.push({ id: 'lamps', order: 15, html: lampsHtml });
  SHAFT_MARKERS.push(lampMarker);
  const P = UI.prototype;
  // After an action: once a lamp starts to catch, wait beside it until it does.
  const after = P.after;
  P.after = function afterWithKindling(...args) {
    const r = after.apply(this, args);
    const g = this.game;
    const job = g?.s?.lampRide?.auto ? g.s.lampRide : g?.s?.kindle?.auto ? g.s.kindle : null;
    if (job && !g.s.over && !this.auto && !this.modalKey && !g.s.pendingChoice && !g.s.pendingPerks) {
      job.auto = false;
      this.runAuto(() => g.kindleStep(), job === g.s.lampRide ? 'Holding the post' : 'Kindling the lamp', null, ['poison', 'burning']);
    }
    return r;
  };
  const help = P.showHelp;
  P.showHelp = function showHelpWithLamps(...args) {
    const r = help.apply(this, args);
    const col = typeof document !== 'undefined' && document.querySelector('#sheet .cols > div');
    if (col) {
      const ps = col.querySelectorAll('p');
      const at = ps[ps.length - 1];
      const tmp = document.createElement('div');
      tmp.innerHTML = HELP;
      if (at) col.insertBefore(tmp.firstChild, at); else col.appendChild(tmp.firstChild);
    }
    return r;
  };
  if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
}
