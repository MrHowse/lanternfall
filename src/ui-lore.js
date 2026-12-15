// The Lore of Ruin in the UI: a tab on the character sheet (c), a toast when
// you learn something new, the lore count for unlocks (the Sapper), and the
// tooltip lines for telegraphed blows. Installed into the UI class with one
// line at the bottom of src/ui.js.
import { LORE_SAPPER, LORE_TITLE, LORE_TITLE_TEXT, loreLive } from './data/lore.js';
import { withLoreTotal } from './lore.js';
import { idx, inside } from './mapgen.js';
import { SECRET_HOMES, SECRET_TEXT } from './data/secrets.js';
import { SECRET_DISTRICTS, secretProgress, secretDistrictName } from './secrets.js';

export const TOAST_MS = 4600;
export const LORE_WAIT_MS = 700; // a find waits this long, again and again, while something hunts you in sight

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
#sheet .lore-tabs{display:flex;gap:6px;margin:6px 0 12px;border-bottom:1px solid var(--line)}
#sheet .lore-tabs button{background:none;border:1px solid transparent;border-bottom:none;border-radius:7px 7px 0 0;padding:6px 14px;color:var(--dim);margin-bottom:-1px;min-height:36px}
#sheet .lore-tabs button[aria-selected="true"]{color:var(--amber);border-color:var(--line);background:var(--panel)}
#sheet .lore-tabs button:focus-visible{outline:1px solid var(--amber)}
#sheet .lore-tabs .n{font-size:13px;color:var(--dim);margin-left:6px}
#sheet .ruin-title{font:400 18px "IM Fell English SC",Georgia,serif;color:var(--teal);margin:-2px 0 4px}
#sheet .lore{max-height:min(56vh,520px);max-height:min(56svh,520px);overflow-y:auto;padding-right:6px}
#sheet .lore .lead{color:var(--dim);margin:0 0 10px}
#sheet .lore .hint{border-left:2px solid var(--amber);padding:4px 10px;margin:0 0 12px;color:#e8dcc4;font-style:italic;background:#ffb8600a}
#sheet .lore ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}
#sheet .lore li{background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:7px 10px}
#sheet .lore li b{color:var(--amber);font-weight:700}
#sheet .lore li .night{float:right;color:var(--dim);font-size:13px}
#sheet .lore li p{margin:3px 0 0;color:#d8d0c0;font-size:15px;line-height:1.35}
#sheet .lore .unknowns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#sheet .lore .unknowns span{font:700 13px var(--glyph);letter-spacing:.18em;color:var(--dim);background:var(--panel2);border:1px dashed var(--line);border-radius:6px;padding:3px 8px;opacity:.7}
#sheet .lore li.fresh{border-color:var(--amber);box-shadow:0 0 12px #ffb86022}
#sheet .lore .miles{color:var(--dim);font-size:14px;margin:12px 0 0}
#sheet .lore .later{margin-top:14px;padding-top:10px;border-top:1px dashed var(--line)}
#sheet .lore .later h4{margin:0 0 2px;font:700 12px var(--glyph);letter-spacing:.18em;text-transform:uppercase;color:var(--dim)}
#sheet .lore .later p{margin:0 0 8px;color:var(--dim);font-size:14px;font-style:italic}
#sheet .lore .later ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
#sheet .lore .later li{font-size:13px;color:#a59c8c;background:none;border:1px dotted #ffffff22;border-radius:6px;padding:2px 8px}
#sheet .lore .secrets{margin-top:14px;padding-top:10px;border-top:1px dashed var(--line)}
#sheet .lore .secrets h4{margin:0 0 2px;font:700 12px var(--glyph);letter-spacing:.18em;text-transform:uppercase;color:var(--dim)}
#sheet .lore .secrets>p{margin:0 0 8px;color:var(--dim);font-size:14px}
#sheet .lore .secrets ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px}
#sheet .lore .secrets li{background:none;border:1px dotted #ffffff22;border-radius:8px;padding:5px 10px;font-size:14px}
#sheet .lore .secrets li.open{border:1px solid var(--teal)}
#sheet .lore .secrets li b{color:#e8dcc4}
#sheet .lore .secrets li .n{float:right;color:var(--dim)}
#sheet .lore .secrets li .st{display:block;color:var(--dim);font-style:italic}
#sheet .lore .secrets li.open .st{color:var(--teal)}
#sheet .lore .secrets li small{display:block;color:#a59c8c;font-size:13px;line-height:1.35}
#lore-toast{position:absolute;left:50%;top:14px;transform:translate(-50%,-8px);z-index:6;pointer-events:none;max-width:min(440px,80%);
  background:#0d1012f2;border:1px solid var(--amber);border-radius:10px;padding:8px 14px 9px;box-shadow:0 6px 24px #000a,0 0 18px #ffb86026;
  opacity:0;transition:opacity .35s ease-out,transform .35s ease-out;text-align:center}
#lore-toast.on{opacity:1;transform:translate(-50%,0)}
#lore-toast .k{font:700 12px var(--glyph);letter-spacing:.18em;color:var(--amber)}
#lore-toast b{display:block;font:400 22px "IM Fell English SC",Georgia,serif;color:#f3ead8;margin:1px 0}
#lore-toast p{margin:0;color:#d8cfbf;font-style:italic;font-size:15px}
#tip .tellnote{color:#ff9a6a;font-weight:700}
@media (prefers-reduced-motion: reduce){#lore-toast{transition:none;transform:translate(-50%,0)}}
html.reduce-motion #lore-toast{transition:none;transform:translate(-50%,0)}`;

// Identical lines in a row merge into one with a count ('The goblin burns. ×3'),
// however far apart their turns. Returns new line objects; the log is unchanged.
export function mergeLog(lines) {
  const out = [];
  for (const l of lines) {
    const last = out[out.length - 1];
    if (last && last.text === l.text && last.cls === l.cls) { last.n += l.n || 1; last.turn = l.turn; }
    else out.push({ ...l, n: l.n || 1 });
  }
  return out;
}

function addCss() {
  if (typeof document === 'undefined' || document.getElementById('lore-css')) return;
  const st = document.createElement('style');
  st.id = 'lore-css'; st.textContent = CSS;
  document.head.appendChild(st);
}

export function installLoreUi(UI) {
  const P = UI.prototype;

  // Lifetime totals with the lore count, for unlock checks ({ stat: 'lore', n: 8 }).
  const totals = P.totals;
  P.totals = function () { return withLoreTotal(totals.call(this), this.chronicle?.(), this.reg); };

  // A toast for each new find, looked for among the action's effects before the renderer eats them.
  const after = P.after;
  P.after = function (...args) {
    const finds = (this.game?.fx || []).filter((e) => e.t === 'lore');
    after.apply(this, args);
    for (const e of finds) this.loreToast(e);
  };

  P.loreToast = function (e) {
    if (typeof document === 'undefined') return;
    addCss();
    const stage = document.getElementById('stage');
    if (!stage) return;
    (this.loreQueue ||= []).push(e);
    if (this.loreToastBusy) return;
    const next = () => {
      document.getElementById('lore-toast')?.remove();
      // Not while something hunts you in sight: the card covered the strip and
      // you mid-fight on a phone (the fun test after the sweep). It waits.
      const g = this.game;
      if (this.loreQueue.length && g?.player && !g.s?.over && g.threats?.().some((m) => m.hunting)) { this.loreToastBusy = true; setTimeout(next, LORE_WAIT_MS); return; }
      // On a phone both cards sit under the strip: it waits while a hint is up, rather than cover it.
      if (this.loreQueue.length && this.phone && document.getElementById('hint-toast')) { this.loreToastBusy = true; setTimeout(next, LORE_WAIT_MS); return; }
      const item = this.loreQueue.shift();
      if (!item) { this.loreToastBusy = false; return; }
      this.loreToastBusy = true;
      const el = document.createElement('div');
      el.id = 'lore-toast';
      el.setAttribute('role', 'status');
      el.innerHTML = `<div class="k">NEW IN THE LORE OF RUIN</div><b>${esc(item.name)}</b><p>${esc(item.text)}</p>`;
      stage.appendChild(el);
      requestAnimationFrame(() => el.classList.add('on'));
      this.loreShown = item;
      this.loreTimer = setTimeout(() => { this.loreShown = null; el.classList.remove('on'); setTimeout(next, 380); }, TOAST_MS);
    };
    this.loreNext = next;
    next();
  };
  // A hint coming up on a phone (src/ui-guide.js hintToast): the card showing
  // goes back to the head of the queue and waits for the hint, whichever came
  // first in an action (the guide's after() runs round this one's).
  P.loreYield = function () {
    const el = typeof document !== 'undefined' && document.getElementById('lore-toast');
    if (!el || !this.loreShown || !this.loreNext) return;
    clearTimeout(this.loreTimer);
    this.loreQueue.unshift(this.loreShown); this.loreShown = null;
    el.remove();
    setTimeout(this.loreNext, LORE_WAIT_MS);
  };

  // ---------- the sheet ----------
  // What the Lore tab needs: every entry with the night it was found (or 'now').
  P.loreState = function () {
    const g = this.game?.s ? this.game : null;
    const chron = g?.s.chron || this.chronicle?.() || { lore: {} };
    const list = g ? g.loreList() : [];
    const found = {};
    // Only live entries are finds (an id kept for a removed mod is not).
    const liveIds = g ? new Set(g.loreLiveList().map((e) => e.id)) : null;
    for (const [id, night] of Object.entries(chron.lore || {})) if (!liveIds || liveIds.has(id)) found[id] = { night };
    for (const [id, turn] of Object.entries(g?.s.loreFound || {})) if (!found[id] && (!liveIds || liveIds.has(id))) found[id] = { now: true, turn };
    // The latest find: this descent's last, else the one from the latest night.
    let latest = null;
    for (const [id, f] of Object.entries(found)) {
      const rank = f.now ? 1e9 + (f.turn || 0) : f.night;
      if (!latest || rank >= latest.rank) latest = { id, rank };
    }
    // Entries still to come (their systems are not built) are listed apart and
    // never counted: `list` is what you can find today, `later` the rest.
    const live = list.filter(loreLive), later = list.filter((e) => !loreLive(e));
    return { list: live, later, found, latest: latest && live.find((e) => e.id === latest.id), count: Object.keys(found).length };
  };

  P.loreHtml = function () {
    const { list, later, found, latest, count } = this.loreState();
    const items = list.filter((e) => found[e.id]).map((e) => {
      const f = found[e.id];
      const when = f.now ? 'tonight' : `night ${f.night}`;
      return `<li class="${f.now ? 'fresh' : ''}"><span class="night">${esc(when)}</span><b>${esc(e.name)}</b><p>${esc(e.text)}</p></li>`;
    }).join('');
    const unknown = list.filter((e) => !found[e.id]).length;
    const chips = unknown ? `<div class="unknowns" aria-label="${unknown} still to learn">${'<span>???</span>'.repeat(unknown)}</div>` : '';
    const hint = latest && unknown ? `<p class="hint">${esc(latest.hint)}</p>` : '';
    const soon = later.length ? `<div class="later"><h4>Still to come</h4><p>Delvers swear to these, but nobody has lived through them yet. The city has not got round to them. They are not counted against you.</p>
      <ul aria-label="${later.length} still to come">${later.map((e) => `<li>${esc(e.name)}</li>`).join('')}</ul></div>` : '';
    const miles = count < LORE_SAPPER ? `At ${LORE_SAPPER}, the Sapper will remember you. At ${LORE_TITLE}, a title.`
      : count < LORE_TITLE ? `The Sapper is yours to choose. At ${LORE_TITLE}, a title.` : `You are a ${LORE_TITLE_TEXT}.`;
    return `<div class="lore">
      <p class="lead">${count ? `${count} of ${list.length} found. What the city has taught you, one way or another.` : 'Nothing yet. The city teaches by example, mostly painful ones.'}</p>
      ${hint}${items ? `<ol>${items}</ol>` : ''}${chips}<p class="miles">${esc(miles)}</p>${this.secretsHtml(list, found)}${soon}</div>`;
  };

  // District secrets (src/secrets.js): each district's entries, found or ???,
  // and whether its vault is open. Open is by the Chronicle (earlier nights):
  // an entry found tonight counts from the next descent.
  P.secretsHtml = function (list = this.loreState().list, found = this.loreState().found) {
    if (!list.length) return '';
    const names = Object.fromEntries(list.map((e) => [e.id, e.name]));
    const chron = this.game?.s?.chron?.lore || this.chronicle?.()?.lore || {};
    // A descent with no vaults (today's, a walked road, memories off) says so.
    const off = !!this.game?.s && this.game.secretsOn?.() === false;
    const rows = SECRET_DISTRICTS.map((d) => {
      const ids = SECRET_HOMES[d].filter((id) => names[id]);
      const all = secretProgress(d, (id) => !!found[id]), old = secretProgress(d, chron);
      const st = old.open ? (off ? SECRET_TEXT.off : SECRET_TEXT.open) : all.open ? SECRET_TEXT.opensNext : SECRET_TEXT.more(all.need - all.have);
      const what = ids.map((id) => (found[id] ? esc(names[id]) : '???')).join(' · ');
      return `<li class="${old.open && !off ? 'open' : ''}"><span class="n">${all.have} of ${all.n}</span><b>${esc(secretDistrictName(d))}</b><span class="st">${esc(st)}</span><small>${what}</small></li>`;
    }).join('');
    return `<div class="secrets"><h4>${esc(SECRET_TEXT.heading)}</h4><p>${esc(SECRET_TEXT.intro)}</p><ul aria-label="${esc(SECRET_TEXT.heading)}">${rows}</ul></div>`;
  };

  // Called by showCharacter once the sheet is open: adds the tabs and the title line.
  P.loreTabs = function (tab = 'char') {
    if (typeof document === 'undefined' || !this.game?.s) return;
    addCss();
    const sheet = document.getElementById('sheet');
    const h2 = sheet?.querySelector('h2'), cols = sheet?.querySelector('.cols');
    if (!h2 || !cols) return;
    const { list, count } = this.loreState();
    const title = this.game.loreTitle?.();
    const kin = h2.nextElementSibling;
    if (title && kin) kin.insertAdjacentHTML('beforebegin', `<p class="ruin-title">${esc(title)}</p>`);
    const bar = document.createElement('div');
    bar.className = 'lore-tabs'; bar.setAttribute('role', 'tablist');
    bar.innerHTML = `<button role="tab" data-tab="char">Character</button><button role="tab" data-tab="lore">Lore of Ruin<span class="n">${count}/${list.length}</span></button>`;
    (sheet.querySelector('.ruin-title') || h2).after(bar);
    const pane = document.createElement('div');
    pane.className = 'lore-pane'; pane.setAttribute('role', 'tabpanel');
    pane.innerHTML = this.loreHtml();
    cols.after(pane);
    const kinLine = bar.nextElementSibling !== cols ? bar.nextElementSibling : null;
    const show = (t) => {
      this.sheetTab = t;
      cols.style.display = t === 'char' ? '' : 'none';
      if (kinLine) kinLine.style.display = t === 'char' ? '' : 'none';
      pane.style.display = t === 'lore' ? '' : 'none';
      for (const b of bar.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.tab === t));
    };
    for (const b of bar.querySelectorAll('button')) b.onclick = () => show(b.dataset.tab);
    // Left and right arrows (or Tab-free: 'r' for the Lore of Ruin) switch tabs.
    // With the Character key moved to r, r closes the sheet as that key does.
    const prev = this.modalKey;
    this.modalKey = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(this.sheetTab === 'lore' ? 'char' : 'lore'); return; }
      if (e.key === 'r' && this.keymap[e.key] !== 'char') { e.preventDefault(); show('lore'); return; }
      return prev?.(e);
    };
    show(tab || this.sheetTab || 'char');
  };

  // ---------- the tooltip ----------
  // Extra lines for the cell under the pointer: a monster's wind-up, or a cell about to be hit.
  P.tellTip = function (c) {
    const g = this.game;
    if (!g?.activeTells || !inside(g.level, c.x, c.y)) return '';
    addCss();
    const m = g.monsterAt(c.x, c.y);
    const out = [];
    if (m && g.canSee(m) && m.tell) { const t = g.tellPreview(m); if (t) out.push(t); }
    const i = idx(g.level, c.x, c.y);
    for (const t of g.activeTells()) {
      if (t.m === m || !t.cells.some(([x, y]) => idx(g.level, x, y) === i)) continue;
      const left = t.due - g.s.turn;
      const when = left <= 1 ? 'next turn' : `in ${left} turns`, what = t.tell.name.toLowerCase();
      out.push(g.canSee(t.m) ? `${g.name(t.m, true)}’s ${what} lands here ${when}.` : `The ${what} you saw coming lands here ${when}.`);
    }
    return out.map((s) => `<p class="tellnote">${esc(s)}</p>`).join('');
  };
}
