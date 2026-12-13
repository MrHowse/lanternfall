// Monster pages: what you have learnt about each kind of monster, kept between
// descents in the Chronicle (chron.monsters, version 4) and shown as extra
// tooltip sections and in the Chronicle's Monsters tab (src/ui-chronicle.js).
// The words and thresholds are in src/data/monsterpages.js.
//
// A page is { seen, fought, slain, slainBy, how }: descents you saw one in,
// descents you traded blows with one in, how many you have killed, how many
// times one killed you, and how the last of those happened (a HOW key, or
// 'tell:<id>'). During a run the counts are kept in s.stats (met, fought,
// kills, killer) and game.summary() hands them over as summary.monsters;
// advanceChronicle folds that in. The bot ignores pages: they only inform.
import { diceRange } from './rng.js';
import { STAGGER_FRAC, STAGGER_FRAC_BOSS, TELLS, MONSTER_TELLS } from './data/tells.js';
import { PAGE_FOUGHT, PAGE_SLAIN, PAGE_KILLER, PAGE_TEXT as W, TELL_SHAPES, TELL_DODGE, HOW, TIP_BY_HOW, TIP_BY_TRAIT, TIP_DEFAULT } from './data/monsterpages.js';

export const PAGE_KEYS = ['seen', 'fought', 'slain', 'slainBy'];
export const emptyPage = () => ({ seen: 0, fought: 0, slain: 0, slainBy: 0 });
const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

// Add the pages in `from` ({ kind: page }) into `into`; anything that is not a
// count is skipped, and a `how` string replaces the old one. Returns `into`.
export function addPages(into, from) {
  if (!from || typeof from !== 'object' || Array.isArray(from)) return into;
  for (const [kind, p] of Object.entries(from)) {
    // A '__proto__' key (JSON.parse makes it an own key) would write onto Object.prototype.
    if (!p || typeof p !== 'object' || Array.isArray(p) || kind === '__proto__') continue;
    const o = Object.hasOwn(into, kind) ? into[kind] : (into[kind] = emptyPage());
    for (const k of PAGE_KEYS) o[k] = count(o[k]) + count(p[k]);
    if (typeof p.how === 'string' && p.how) o.how = p.how;
  }
  return into;
}

// A monster def's wind-ups as full defs, as game.tellsOf() reads them (for the
// book, which may have no game to ask).
export function tellsOfDef(d) {
  const list = d?.tells ?? MONSTER_TELLS[d?.id];
  if (!Array.isArray(list)) return [];
  return list.map((t) => (typeof t === 'string' ? TELLS[t] : t)).filter((t) => t && t.id && t.shape);
}

// The kinds the book lists, in the order it lists them: the shallowest first,
// the ones that only come of something else (depth 99) last. No townsfolk.
export function bookKinds(monsters) {
  const at = (d) => (Array.isArray(d.depth) ? d.depth[0] : 99);
  return monsters.map((d, i) => ({ d, i })).filter(({ d }) => !d.townsfolk && !d.remnant)
    .sort((a, b) => at(a.d) - at(b.d) || a.i - b.i).map(({ d }) => d);
}

// What turns the next page, in words (the book's locked lines).
export function pageLocks(c) {
  const st = pageStages(c), out = [];
  if (!st.fought) out.push(W.lockFought);
  if (!st.ways) out.push(W.lockWays(PAGE_SLAIN - count(c?.slain)));
  return out;
}

// Which pages are open for these counts.
export function pageStages(c) {
  return { fought: count(c?.fought) >= PAGE_FOUGHT, ways: count(c?.slain) >= PAGE_SLAIN, killer: count(c?.slainBy) >= PAGE_KILLER };
}

// A wind-up in words: { name, windup, what, dodge }.
export function tellWords(t) {
  const r = t.range ?? 1;
  const shape = t.shape === 'ring' ? (r <= 0 ? 'ringSelf' : t.at === 'target' ? 'ringAt' : 'ring') : t.shape;
  let what = (TELL_SHAPES[shape] || t.shape).replace('{r}', r);
  if (t.dmg) { const [lo, hi] = diceRange(t.dmg); what += ` for about ${Math.round((lo + hi) / 2)}`; }
  if (t.effect === 'cage') what += ', walling you in with bone';
  if (t.effect === 'guard') what = 'its shield up: harder to hurt, and it answers the first blow';
  if (t.status) what += ` and leaves you ${t.status === 'slow' ? 'slowed' : t.status}`;
  const dodge = t.dodge || (t.effect === 'guard' ? 'Wait a turn for the shield to come down.' : TELL_DODGE[shape === 'ringSelf' ? 'ring' : shape] || '');
  return { name: t.name, windup: t.windup || 1, what, dodge };
}

// What a monster is, for the tips: the TIP_BY_TRAIT keys it has.
export function tipTraits(d) {
  const out = new Set();
  if (d.drainOil) out.add('drainOil');
  if (d.ranged) out.add('ranged');
  if (d.splits) out.add('splits');
  if (d.summon) out.add('summon');
  if (d.pack) out.add('pack');
  if ((d.speed || 100) >= 130) out.add('fast');
  if (d.shadow) out.add('shadow');
  if (d.regen) out.add('regen');
  if (d.reflect) out.add('reflect');
  if ((d.armour || 0) >= 4) out.add('armoured');
  if (d.erratic) out.add('erratic');
  return out;
}

// One tip for a monster that killed you: by how, then the def's own, then its traits.
export function pageTip(d, how) {
  const h = String(how || '');
  const byHow = h.startsWith('tell:') ? TIP_BY_HOW.tell : TIP_BY_HOW[h];
  if (byHow) return byHow;
  if (typeof d.tip === 'string' && d.tip) return d.tip;
  const traits = tipTraits(d);
  for (const [k, text] of TIP_BY_TRAIT) if (traits.has(k)) return text;
  return TIP_DEFAULT;
}

// How it killed you, in words.
export function howText(how, tells = []) {
  const h = String(how || '');
  if (h.startsWith('tell:')) { const t = tells.find((x) => x.id === h.slice(5)); return t ? HOW.tell(t.name) : HOW.other; }
  return HOW[h] || HOW.other;
}

// The open pages for a monster def and its counts, as tooltip sections
// [{ id, title, text, order }]. tells: its wind-ups (full defs). hitPct: how
// often it hits you now (a number, or null in the book, where there is no you).
export function pageSectionsFor(d, c, tells = [], hitPct = null) {
  const st = pageStages(c), out = [];
  if (st.fought) {
    const text = [W.accuracy(d.acc ?? 0, d.dodge ?? 0)];
    if (hitPct != null) text.push(W.hitsYou(hitPct));
    out.push({ id: 'page-fought', order: 30, title: W.fought, text: text.join(' ') });
  }
  if (st.ways) {
    const lines = [];
    if (tells.length) {
      for (const t of tells) { const w = tellWords(t); lines.push(`${W.tell(w)}${w.dodge ? ` ${w.dodge}` : ''}`); }
      lines.push(W.stagger(Math.round((d.boss ? STAGGER_FRAC_BOSS : STAGGER_FRAC) * 100)));
    } else lines.push(W.noTell);
    if (d.flee) lines.push(W.flees(Math.round(Math.min(1, d.flee) * 100)));
    out.push({ id: 'page-ways', order: 31, title: W.ways, text: lines.join(' ') });
  }
  if (st.killer) {
    const n = count(c.slainBy);
    out.push({ id: 'page-killer', order: 32, title: W.killer, text: `${W.times(n)} ${howText(c.how, tells)} ${W.tipHead}${pageTip(d, c.how)}` });
  }
  return out;
}

// What the killing blow was, as a HOW key.
function howKey(kind, source) {
  if (source?.landing) return `tell:${source.landing}`;
  if (kind === 'melee' || kind === 'shove' || kind === 'poison' || kind === 'burning' || kind === 'fire' || kind === 'cold' || kind === 'reflected') return kind;
  if (kind === 'ranged' || kind === 'shot' || kind === 'thrown') return 'ranged';
  return 'other';
}
// How long a monster's poison or flames still count as its doing.
const LINGER = 30;

export const monsterPageMethods = {
  // ---------- counting, during a run ----------
  // A monster has come into view (game.js, where "You see ..." is said).
  pageSeen(m) {
    const st = this.s.stats, d = this.mdef(m);
    if (!d || d.townsfolk || d.remnant) return;
    (st.met ||= {})[m.type] = 1;
  },
  // Blows traded with a monster, either way (attack and damage in game.js).
  pageFought(m) {
    if (!m || m === this.player || !m.type) return;
    const d = this.mdef(m);
    if (!d || d.townsfolk || d.remnant) return;
    const st = this.s.stats;
    (st.met ||= {})[m.type] = 1;
    (st.fought ||= {})[m.type] = 1;
  },
  // A monster has hurt you: kept so poison or flames that finish you later still name it.
  pageHurt(source, kind) {
    if (!source || source === this.player || !source.type || !this.mdef(source)) return;
    this.s.stats.hurtBy = { type: source.type, how: howKey(kind, source), turn: this.s.turn };
  },
  // You have died (die() in game.js): which kind it was, and how.
  pageDeath(source, kind) {
    const st = this.s.stats;
    if (source && source !== this.player && source.type && this.mdef(source)) st.killer = { type: source.type, how: howKey(kind, source) };
    else if ((kind === 'poison' || kind === 'burning') && st.hurtBy && this.s.turn - st.hurtBy.turn <= LINGER) st.killer = { type: st.hurtBy.type, how: kind };
  },
  // This run's pages, { kind: page }, for summary.monsters.
  runPages() {
    const st = this.s?.stats || {}, out = {};
    const at = (k) => (out[k] ||= emptyPage());
    for (const k of Object.keys(st.met || {})) at(k).seen = 1;
    for (const k of Object.keys(st.fought || {})) { at(k).fought = 1; at(k).seen = 1; }
    for (const [k, n] of Object.entries(st.kills || {})) { if (n > 0) { at(k).slain = n; at(k).seen = 1; } }
    if (st.killer?.type) { const p = at(st.killer.type); p.slainBy = 1; p.seen = 1; p.how = st.killer.how; }
    return out;
  },
  // Everything known of one kind: the Chronicle's page plus this run so far.
  pageCounts(type) {
    const all = addPages(addPages({}, { [type]: this.s?.chron?.monsters?.[type] }), { [type]: this.runPages()[type] });
    return all[type] || emptyPage();
  },
  // describeMonster's hook: the open pages as tooltip sections.
  pageSections(m, info, addSection) {
    const d = this.mdef(m);
    if (!d || d.townsfolk || d.remnant) return;
    const hit = Math.round(this.hitChance(m, this.player) * 100);
    for (const sec of pageSectionsFor(d, this.pageCounts(m.type), this.tellsOf?.(m) || [], hit)) addSection(info, sec);
  },
};
