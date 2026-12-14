// The Wick Ledger remembers you (roadmap group 10). An engine mixin (no DOM):
// ledgerMethods is mixed into Game.prototype at the bottom of game.js. The
// board itself is src/bounties.js; numbers and words are src/data/ledger.js.
//
// Every contract you finish sends a { t: 'contract', act: 'done', kind, id }
// event once (src/bounties.js: when checkBounties first marks it done, or when
// the board pays for one that was never marked), and every one paid for sends
// { t: 'contract', act: 'paid', kind, id }. The reducer below counts them into
// chron.ledger when the descent ends, so a contract finished on a descent you
// never came home from still counts.
//
// Standing is chron.ledger.finished as it was when the descent began (the copy
// in s.chron), so it never changes inside a run. At LEDGER_UNLOCK it opens three
// more kinds of contract on the board (never in today's descent or on a walked
// road, where the board is the same for everyone; contracts finished there still count):
//   tend      tend a named gutterlight from your line (a 'gutter' event, act 'tend')
//   landmark  find a landmark in a district (a 'landmark' event at its depths, after taking it)
//   avenge    kill one of the kind of monster that took someone in your line
// They are drawn on the board's own RNG (src/bounties.js), so neither the
// standing nor the new kinds move the dungeon's dice. The bot never opens the
// board (tools/sim.mjs), so its results are the same at any standing.
import { registerChronicleReducer } from './chronicle.js';
import { DISTRICTS } from './data/districts.js';
import { aName } from './data/memories.js';
import { LEDGER_UNLOCK, LEDGER_KINDS, LEDGER_GOLD, LEDGER_TEXT, cleanLedger, ledgerTitleIndex, LEDGER_TITLES } from './data/ledger.js';

const goldFor = (kind, depth) => Math.round(LEDGER_GOLD[kind][0] + LEDGER_GOLD[kind][1] * Math.max(0, depth || 0));
// "The Chandlers’ Ward" reads "the Chandlers’ Ward" inside a sentence.
const inSentence = (name) => String(name || '').replace(/^The /, 'the ');

export const ledgerMethods = {
  // Contracts finished before this descent began (0 with no Chronicle).
  ledgerStanding() { return cleanLedger(this.s?.chron?.ledger).finished; },

  // The new kinds the board may draw this descent, in LEDGER_KINDS order. None in
  // today's descent or on a walked road: the board there is the same for
  // everyone, so it reads nothing from your Chronicle (like gutterlights,
  // secrets, echoes and the Keeper). A descent with memories off keeps them:
  // that is your own choice for your own descent, not a shared one.
  ledgerKinds() {
    if (this.s?.daily || this.s?.walk) return [];
    const n = this.ledgerStanding();
    return LEDGER_KINDS.filter((k) => LEDGER_UNLOCK[k] != null && n >= LEDGER_UNLOCK[k]);
  },

  // An offer of one of the new kinds, drawn on the board's rng, or null when
  // there is nothing to offer. lo/hi: the depths the board posts work for.
  ledgerOffer(kind, rng, lo, hi) {
    const s = this.s;
    if (kind === 'tend') {
      // Gutterlights are set down only outside today's descent and walked roads
      // (src/flame.js placeGutters; ledgerKinds posts nothing new there anyway),
      // never while a unique carries them, and each can be dealt with once a descent.
      if (s.daily || s.walk) return null;
      const done = s.flame?.done || {};
      const pool = (s.chron?.gutters || []).filter((g) => g && g.id != null && !g.holder && g.depth >= 1 && g.depth <= hi && !done[g.id]);
      const g = rng.pick(pool.length ? pool : [null]);
      if (!g) return null;
      return { kind, target: String(g.id), name: String(g.name || 'Someone').split(' ')[0], n: g.depth, gold: goldFor(kind, g.depth) };
    }
    if (kind === 'landmark') {
      // A district wholly within reach, with a depth not yet walked this descent
      // and a landmark of its own not yet set down. Landmarks are chance-placed,
      // so the contract can still come to nothing: it can be given up.
      const used = new Set(s.landmarksUsed || []);
      const walked = new Set(Object.keys(s.levels || {}).map(Number));
      const marks = this.reg.landmarks || [];
      const pool = DISTRICTS.filter((d) => d.depths[0] >= 1 && d.depths[1] <= hi && d.depths[1] < 15
        && marks.some((m) => m.district === d.id && !used.has(m.id))
        && [...Array(d.depths[1] - d.depths[0] + 1).keys()].some((i) => !walked.has(d.depths[0] + i)));
      const d = rng.pick(pool.length ? pool : [null]);
      if (!d) return null;
      return { kind, target: d.id, place: d.name, depths: [d.depths[0], d.depths[1]], n: 1, gold: goldFor(kind, d.depths[1]) };
    }
    if (kind === 'avenge') {
      // Someone in your line, taken by an ordinary monster that still walks these depths.
      const recs = (s.chron?.line || []).filter((r) => {
        const d = r && typeof r.killer === 'string' ? this.reg.monster[r.killer] : null;
        return d && !d.unique && !d.boss && !d.townsfolk && !d.mimic && d.freq > 0 && d.depth[0] <= hi && d.depth[1] > lo;
      });
      const r = rng.pick(recs.length ? recs : [null]);
      if (!r) return null;
      const d = this.reg.monster[r.killer];
      const slay = Math.round(6 + d.xp * 2 + 8 * Math.max(lo, d.depth[0])); // what a one-kill slay contract pays
      return { kind, target: d.id, name: String(r.name || 'Someone').split(' ')[0], n: 1, gold: slay + goldFor(kind, Math.max(lo, d.depth[0])) };
    }
    return null;
  },

  ledgerFlavour(kind, rng) { const list = LEDGER_TEXT.flavour[kind]; return list ? rng.pick(list) : ''; },

  ledgerTitle(c) {
    if (c.kind === 'tend') return LEDGER_TEXT.tendTitle(c.name || 'Someone', c.n);
    if (c.kind === 'landmark') return LEDGER_TEXT.landmarkTitle(inSentence(c.place || DISTRICTS.find((d) => d.id === c.target)?.name || c.target));
    if (c.kind === 'avenge') return LEDGER_TEXT.avengeTitle(c.name || 'Someone', aName(this.reg.monster[c.target]?.name || c.target));
    return null;
  },

  // { have, need } for one of the new kinds, or null for any other kind.
  ledgerProgress(c) {
    const s = this.s, out = s.chronOut || [];
    if (c.kind === 'tend') return { have: out.some((e) => e && e.t === 'gutter' && e.act === 'tend' && String(e.id) === String(c.target)) ? 1 : 0, need: 1 };
    if (c.kind === 'landmark') return { have: Math.max(0, this.landmarksIn(c) - (c.base ?? this.landmarksIn(c))), need: 1 };
    if (c.kind === 'avenge') return { have: Math.max(0, (s.stats.kills[c.target] || 0) - (c.base ?? s.stats.kills[c.target] ?? 0)), need: 1 };
    return null;
  },
  // Landmarks found this descent at a landmark contract's depths.
  landmarksIn(c) {
    const [a, b] = Array.isArray(c.depths) ? c.depths : [0, -1];
    return (this.s.chronOut || []).filter((e) => e && e.t === 'landmark' && e.depth >= a && e.depth <= b).length;
  },
  // When a contract is taken: where its count starts.
  ledgerAccept(c) {
    if (c.kind === 'landmark') c.base = this.landmarksIn(c);
    else if (c.kind === 'avenge') c.base = this.s.stats.kills[c.target] || 0;
  },

  // The board's head: the title, the count, and what the next unlock posts.
  ledgerHead() {
    const n = this.ledgerStanding();
    const title = LEDGER_TITLES[ledgerTitleIndex(n)][1];
    const left = LEDGER_KINDS.filter((k) => LEDGER_UNLOCK[k] > n).sort((a, b) => LEDGER_UNLOCK[a] - LEDGER_UNLOCK[b]);
    const next = this.s?.daily || this.s?.walk ? LEDGER_TEXT.shared
      : left.length ? LEDGER_TEXT.next(left[0], LEDGER_UNLOCK[left[0]] - n) : LEDGER_TEXT.allOpen;
    return { title, n, head: LEDGER_TEXT.head(title, n), next };
  },
};

// Fold the contract events into chron.ledger. A new title is told on the Night card.
registerChronicleReducer('contract', (c, e) => {
  const L = (c.ledger = cleanLedger(c.ledger));
  if (e.act === 'paid') { L.paid++; return null; }
  if (e.act !== 'done') return null;
  L.finished++;
  if (typeof e.kind === 'string' && e.kind) L.kinds[e.kind] = (L.kinds[e.kind] || 0) + 1;
  const i = ledgerTitleIndex(L.finished);
  if (i <= L.title) return null;
  L.title = i;
  return LEDGER_TEXT.titled(LEDGER_TITLES[i][1], L.finished);
});
