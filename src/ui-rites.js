// The Rites sheet (Magic and the Chapel): s opens it, S repeats the last working.
// A Wickwright's spells are listed with what each costs now and what it does at
// the dial you hold; a Votary's prayers with their devotion cost now (and why it
// is less: in the dark, on holy ground); the number keys cast (aimed spells go to the targeting mode
// 'cast', which src/ui.js setTarget, targetKey and fire know). Callings without
// a school see why they cannot cast. The engine side is src/magic.js. Installed
// into the UI class with one line at the bottom of src/ui.js.
import { SPELL_DESC } from './data/magic.js';
import { DIAL } from './lantern.js';
import { FAITH, FAITH_TEXT, BLESS_TEXT } from './data/faith.js';
import { Renderer } from './render.js';
import { defaultAim } from './ui-touchctl.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// With nothing in reach, where a working's aim starts: as for a throw
// (defaultAim: R squares off the way you last stepped, or the clearest way),
// or, if the working refuses that square (a wall, the dark, no room), the
// furthest square at least two away that it takes, so the first thing a
// caster sees is not a refusal from the square beside them. Reads only.
const DIRS8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
export function castDefaultAim(g, def, F, R, lastDir) {
  const p = g.player, lv = g.level, a = defaultAim(g, R, lastDir);
  if (!def.check || !def.check(g, def, a.x, a.y, F)) return a;
  const dirs = lastDir && (lastDir[0] || lastDir[1]) ? [lastDir, ...DIRS8] : DIRS8;
  for (const [dx, dy] of dirs) for (let k = R; k >= 2; k--) {
    const x = p.x + dx * k, y = p.y + dy * k;
    if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) continue;
    if (!def.check(g, def, x, y, F)) return { x, y };
  }
  return a;
}

// What a working does at power F, in one line (its own desc(F) wins, then SPELL_DESC, then its text).
export function workingText(def, F) {
  if (typeof def.desc === 'function') return def.desc(def, F);
  if (SPELL_DESC[def.id]) return SPELL_DESC[def.id](def, F);
  return def.desc || '';
}

// The rows of the sheet (pure, for the tests): every working of your school, in order.
export function riteRows(g) {
  const p = g.player, F = g.spellPower(), lvl = p.level || 1;
  return g.spellList().map((d, i) => {
    const known = lvl >= (d.level || 1);
    const why = known ? g.castBlock(d) : null;
    const ease = d.pays === 'devotion' && g.prayerEase ? g.prayerEase() : null;
    return { n: i + 1, id: d.id, name: d.name, level: d.level || 1, known, cost: g.spellCost(d), pays: d.pays, ease, text: workingText(d, Math.max(1, F)), why };
  });
}

// A working's cost as the sheet and the aiming banner say it.
// withEase false leaves off why a prayer costs less (the Prayers sheet says it once, above the table).
export function costText(g, d, cost = g.spellCost(d), withEase = true) {
  if (d.pays === 'devotion') { const ease = withEase && g.prayerEase?.(); return `${cost} devotion${ease ? ` (${FAITH_TEXT[ease]})` : ''}`; }
  return cost ? `${cost} oil` : 'no oil';
}

const CSS = `
#sheet .rites{width:100%;border-collapse:collapse;margin:6px 0 10px}
#sheet .rites td{padding:5px 8px;border-bottom:1px solid #ffffff10;vertical-align:top}
#sheet .rites td.n{width:1%;white-space:nowrap;text-align:right;color:var(--amber)}
#sheet .rites tr.off td{color:var(--dim)}
#sheet .rites tr.off td.n{color:var(--dim)}
#sheet .rites button.rite{all:unset;cursor:pointer;color:#f3ead8;font-weight:600}
#sheet .rites button.rite:focus-visible{outline:1px solid var(--amber)}
#sheet .rites .k{color:var(--dim);font-size:14px}
.rite-block{font-size:13px;color:#f0dcb8}`;

// The character sheet's (c) "Faith" section: devotion, the blessing you carry,
// the workings you know and each worn holy relic with what it needs. Pure (a
// game in, HTML out; '' when there is nothing to say). Tested in tools/test-holy.mjs.
export function faithSheet(g) {
  if (!g || g.noChapel) return '';
  const school = g.magicSchool?.(), dev = g.devotion?.() || 0, bless = g.blessingDef?.();
  const known = g.knownWorkings?.() || [];
  const relics = (g.wornItems?.() || []).map((it) => g.idef(it)).filter((d) => d?.holy);
  const rows = [];
  if (school === 'candle' || dev > 0 || relics.length) rows.push(`<li><b>Devotion:</b> ${dev} of ${FAITH.max}${school === 'candle' ? ', spent on prayers' : ''}</li>`);
  if (bless) rows.push(`<li><b>Blessed:</b> ${esc(bless.name)}, until you next come home. ${esc(bless.desc || '')}</li>`);
  if (known.length) rows.push(`<li><b>${school === 'candle' ? 'Prayers' : 'Spells'} known:</b> ${known.map((d) => esc(d.name)).join(', ')}</li>`);
  for (const d of relics) {
    const need = g.faithNeed(d, d.faith ? 'faith' : 'faithAt');
    rows.push(`<li><b>${esc(d.name.charAt(0).toUpperCase() + d.name.slice(1))}:</b> ${d.faith ? `a use costs ${need} devotion` : dev >= need ? `awake (needs ${need} devotion held)` : `cold until you hold ${need} devotion`}</li>`);
  }
  return rows.length ? `<h3 class="sect">Faith</h3><ul class="effects">${rows.join('')}</ul>` : '';
}

export function installRitesUi(UI) {
  const P = UI.prototype;
  if (P.showRites) return;
  if (typeof document !== 'undefined' && !document.getElementById('rites-css')) {
    const st = document.createElement('style');
    st.id = 'rites-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  // c: the character sheet's Faith section (src/ui.js showCharacter).
  P.faithSheet = function () { return faithSheet(this.game); };

  // s: the Rites sheet.
  P.showRites = function showRites() {
    const g = this.game; if (!g) return;
    if (this.targeting) this.endTarget();
    const school = g.magicSchool?.();
    if (!school) {
      this.openModal(`<h2>Rites</h2>
        <p>Only a wickwright casts, and only a votary prays. Spells are paid in lantern oil and land harder the brighter your dial. Prayers are paid in devotion, and cost less in the dark or on holy ground. Both are learnt as you go up in level.</p>
        <p>You hold <b>${g.devotion?.() || 0}</b> devotion. Anyone earns it by giving light away: lighting wayside candles, relighting city lamps, tending the lanterns of the fallen, kneeling at altars, keeping vigil in the Chapel.</p>
        <p class="k">Unlock the Wickwright by relighting 4 city lamps, and the Votary by lighting 6 wayside candles, across all your descents.</p>
        <div class="btns"><button class="btn main" id="r-close"><kbd>Esc</kbd> Close</button></div>`,
      (e) => { if (['Escape', 'Enter'].includes(e.key) || this.keymap[e.key] === 'rites') { e.preventDefault(); this.closeModal(); } });
      document.getElementById('r-close').onclick = () => this.closeModal();
      return;
    }
    const F = g.spellPower(), rows = riteRows(g), p = g.player;
    const dial = DIAL[g.player.dial]?.name || '';
    const candle = school === 'candle';
    const lead = candle ? `You hold <b>${g.devotion()}</b> of ${FAITH.max} devotion. Prayers need no lantern. Each costs ${FAITH.darkDiscount} less (never below ${FAITH.minCost}) in the dark or on holy ground: beside a lit wayside candle, on an altar, in a relit lamp’s ring, in a Hallowed Ring, or before a reliquary.${g.prayerEase?.() ? ` <b>Now: 1 less, ${esc(FAITH_TEXT[g.prayerEase()])}.</b>` : ''}` : F > 0 ? `At ${esc(dial)}, your spells land with power ${F} (Wick 1, Open 2, Blaze 3). Turn the dial (<kbd>[</kbd> <kbd>]</kbd>) to change it: costs stay the same.` : 'Your shutter is closed: open it to cast. Brighter is stronger, and louder.';
    const body = rows.map((r) => `<tr class="${r.known ? '' : 'off'}"><td class="n">${r.known && r.n <= 9 ? `<kbd>${r.n}</kbd>` : ''}</td>
      <td>${r.known ? `<button class="rite" data-id="${esc(r.id)}">${esc(r.name)}</button>` : esc(r.name)}<br><span class="k">${r.known ? esc(costText(g, g.spellDef(r.id), r.cost, false)) : `learnt at level ${r.level}`}</span></td>
      <td>${esc(r.text)}${r.known && r.why ? `<br><span class="k">${esc(r.why)}</span>` : ''}</td></tr>`).join('');
    this.openModal(`<h2>${candle ? 'Prayers' : 'Spells'}</h2>
      <p>${lead}${candle ? '' : ` You have ${Math.floor(p.oil)} oil.`}</p>
      <table class="rites"><tbody>${body}</tbody></table>
      <p class="k">${candle ? 'A number prays. Rebuke then aims like a wand: Enter or <kbd>s</kbd> says it, Esc cancels. <kbd>S</kbd> says your last prayer again.' : 'A number casts. Aimed spells then aim like a wand: Enter or <kbd>s</kbd> casts, Esc cancels. <kbd>S</kbd> casts your last spell again.'}</p>
      <div class="btns"><button class="btn main" id="r-close"><kbd>Esc</kbd> Close</button></div>`,
    (e) => {
      if (['Escape', 'Enter'].includes(e.key) || this.keymap[e.key] === 'rites') { e.preventDefault(); this.closeModal(); return; }
      const n = Number(e.key);
      const r = rows.find((x) => x.n === n && x.known);
      if (r) { e.preventDefault(); this.closeModal(); this.startCast(r.id); }
    });
    $sheet().classList.add('wide');
    for (const b of document.querySelectorAll('#sheet button.rite')) b.onclick = () => { this.closeModal(); this.startCast(b.dataset.id); };
    document.getElementById('r-close').onclick = () => this.closeModal();
  };

  // Cast a working: at once if it aims at yourself, else aim first. Refusals are said at once.
  P.startCast = function startCast(id) {
    const g = this.game, def = g.spellDef(id);
    const why = g.castBlock(def);
    if (why) { g.msg(why, 'dim'); this.after(); return; }
    if (def.aim === 'self') { g.cast(id); this.after(); return; }
    const F = g.spellPower(), R = g.spellRange(def, F);
    const list = g.spellTargets(def, F);
    // In sight and in range, but no clear line for the spell (P9): say so rather than aim round a corner.
    const unreachable = !list.length && (def.aim === 'bolt' || def.aim === 'beam') && g.visibleMonsters().some((m) => !m.disguised && !m.peaceful && !g.harmless(m) && Math.max(Math.abs(m.x - g.player.x), Math.abs(m.y - g.player.y)) <= R);
    this.targeting = { mode: 'cast', spellId: id, list, i: 0, radius: 0,
      label: `${unreachable ? 'Nothing your spell can reach. ' : ''}${def.name} (${costText(g, def)}, reaches ${R}): aim with mouse or arrows, Tab cycles targets, Enter or s ${def.pays === 'devotion' ? 'prays' : 'casts'}, Esc cancels` };
    const at = list[0] || castDefaultAim(g, def, F, R, this.lastStep);
    this.setTarget(at.x, at.y);
  };

  // What the aim shows for 'cast' (called from setTarget in src/ui.js).
  P.castAim = function castAim(x, y, id) {
    const g = this.game, t = this.targeting, def = g.spellDef(t.spellId), F = g.spellPower();
    const z = def.aim === 'bolt' || def.aim === 'beam' ? g.spellPath(def, x, y, F, true) : null;
    const path = z ? z.path : [[x, y]];
    const no = def.check ? def.check(g, def, x, y, F) : null;
    const strew = def.id === 'strew' && F >= 2 ? 1 : 0;
    this.r.target = { path, radius: strew, id, danger: false };
    // A beam that runs on into a sleeper says so before it wakes it (Playability P6).
    const sleeper = def.aim === 'beam' && z.monsters.find((m) => m.asleep && g.canSee(m) && !g.harmless(m));
    const wakes = sleeper ? `The beam reaches ${g.name(sleeper)}, asleep. ` : '';
    this.banner(no ? `${no} Esc cancels` : wakes + t.label);
  };

  // S: the last working again, at the same thing if it is still in reach (else the nearest in reach).
  // Only at one in sight that its line reaches: one only sensed (clarity), or past
  // a corner the line clips, opens the aim instead of spending the working on stone.
  // The last cell holds only on the depth it was cast on (an old save has no depth); the last
  // target is the same monster wherever it is (ids are run-wide), so one that came along is still it.
  P.castAgain = function castAgain() {
    const g = this.game, last = g.s.magic?.last;
    const def = last && g.spellDef(last.id);
    const here = last && (last.depth == null || last.depth === g.s.depth);
    if (!def) { g.msg('You have cast nothing yet this descent. Press s for your spells.', 'dim'); this.after(); return; }
    if (def.aim === 'self') { g.cast(def.id); this.after(); return; }
    let at = null;
    if (def.aim === 'bolt' || def.aim === 'beam') {
      const all = g.spellTargets(def); // in reach, fair game and on the line (the sweep's P9), nearest first
      const reaches = (m) => { const z = g.spellPath(def, m.x, m.y, undefined, true); return g.inSight(m) && (def.aim === 'beam' ? z.monsters.includes(m) : z.target === m); };
      const list = all.filter(reaches);
      const m = (last.target != null && list.find((x) => x.id === last.target)) || list[0];
      // Something in range that the line cannot reach (sensed through a wall, past a corner):
      // the aim opens, rather than spending the working on the old cell.
      const R = g.spellRange(def), p = g.player;
      const inRange = () => g.visibleMonsters().some((q) => !q.disguised && !q.peaceful && !g.harmless(q) && Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) <= R);
      if (m) at = [m.x, m.y];
      else if (all.length || inRange()) { this.startCast(def.id); return; }
    }
    if (!at && here && last.x != null && cheb(last.x, last.y, g.player.x, g.player.y) <= g.spellRange(def)) at = [last.x, last.y];
    if (!at) { this.startCast(def.id); return; }
    g.cast(def.id, at[0], at[1]);
    this.after();
  };

  // The side panel: what a spell is worth at the dial you hold.
  UI.sideBlocks ||= [];
  UI.sideBlocks.push({ id: 'rites', order: 27, html: (g) => {
    if (!g || g.s.over) return '';
    // Devotion: always for a votary, for anyone else once they have some.
    const dev = g.devotion?.() || 0, school = g.magicSchool?.();
    if (school === 'candle' || (dev > 0 && school !== 'wick')) {
      const ease = g.s.depth && school === 'candle' ? g.prayerEase?.() : null;
      return `<div class="rite-block" title="Devotion: earned by lighting wayside candles and city lamps, tending the fallen, kneeling at altars and keeping vigil. ${school === 'candle' ? `Spent on prayers (s).${ease ? ` Prayers cost 1 less now (${FAITH_TEXT[ease]}).` : ''}` : 'Only a votary prays with it.'}">✝ Devotion ${dev}/${FAITH.max}${school === 'candle' ? `${ease ? ` · −1 ${FAITH_TEXT[ease]}` : ''} <kbd>s</kbd>` : ''}</div>`;
    }
    if (!school || g.s.depth === 0) return '';
    const F = g.spellPower(), name = DIAL[g.player.dial]?.name || '';
    return `<div class="rite-block">${F > 0 ? `Spells at ${esc(name)}: power ${F}` : 'Spells: open the shutter to cast'} · <kbd>s</kbd></div>`;
  } });
  // Sister Ama's blessing (item 3), while you carry one.
  UI.sideBlocks.push({ id: 'blessing', order: 28, html: (g) => {
    const d = !g || g.s.over ? null : g.blessingDef?.();
    if (!d) return '';
    const note = d.lampCatch && g.blessing()?.used ? ' (used)' : '';
    return `<div class="rite-block" title="${esc(`${d.name}: ${d.desc}`)}">${esc(BLESS_TEXT.panel(d.short || d.name))}${note}</div>`;
  } });
}

// The map: a Hallowed Ring (src/faith.js) shows as a faint gold ring on the
// tiles it covers while it lasts.
function installRitesRender(R) {
  const P = R.prototype;
  if (P._ritesSigns) return;
  P._ritesSigns = true;
  const orig = P.drawSigns;
  P.drawSigns = function drawSigns(g, lv, X, Y, cs) {
    const r = orig ? orig.call(this, g, lv, X, Y, cs) : undefined;
    try {
      const h = lv?.hallow;
      if (h && h.until > g.s.turn) {
        const ctx = this.ctx, life = Math.max(0.3, Math.min(1, (h.until - g.s.turn) / 15));
        ctx.strokeStyle = `rgba(255,241,168,${0.45 * life})`;
        ctx.lineWidth = Math.max(1, cs * 0.06);
        ctx.beginPath(); ctx.arc(X(h.x) + cs / 2, Y(h.y) + cs / 2, (h.r + 0.5) * cs, 0, 7); ctx.stroke();
      }
    } catch { /* never break the frame */ }
    return r;
  };
}
if (typeof document !== 'undefined') installRitesRender(Renderer);

const $sheet = () => document.getElementById('sheet');
