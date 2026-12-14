// The Wick Ledger remembers you (roadmap group 10, item 2): the engine side,
// mixed into Game.prototype (see the bottom of game.js), so inside these
// methods `this` is the game. The numbers and words are in src/data/ledger.js.
//
// Standing is the count of contracts you have finished over every night, paid
// or not (a contract finished on the night you died counts: the work was done).
// It lives in the Chronicle as chron.ledger = { finished, paid, kinds }
// (version 6), written by the 'contract' reducer below from this run's events:
//   { t: 'contract', kind, id }               a contract finished (told once)
//   { t: 'contract', act: 'paid', kind, id }  a contract paid at the board
// A run reads its standing as the night began (game.s.chron), so anything it
// opens comes from the next descent.
//
// Standing opens three more contract kinds on the board (LEDGER_RANKS opens):
//   tend      tend a named gutterlight still burning below (src/flame.js);
//             done when this descent's flame has tended it
//   landmark  find any landmark of a district (src/landmarks.js); done when one
//             of its landmarks is found after the contract is taken (c.base is
//             how many landmarks this run had found when you took it)
//   avenge    bring down a unique that has taken lanterns from your line (the
//             lifetime tally of src/carried.js, chron.flags.carried); never one
//             with a standing grudge contract this descent (the lantern is still
//             carried: that contract is already on the board) and never one you
//             have already brought down this descent
// None of them on Today's descent or a walked road (the same for everyone, or
// as close to their night as can be). They are drawn like any other kind, with
// the board's own dice, so an empty Chronicle's board is the same as before.
// No new run state: the contracts live in s.bounty like the rest.
import { registerChronicleReducer, normaliseLedger } from './chronicle.js';
import { districtById, DISTRICTS } from './data/districts.js';
import { carriedTally } from './carried.js';
import {
  LEDGER_RANKS, LEDGER_TEXT as T, TEND_GOLD, TEND_GOLD_DEPTH, LANDMARK_GOLD, LANDMARK_GOLD_DEPTH,
  AVENGE_GOLD, AVENGE_GOLD_DEPTH, AVENGE_ITEM,
} from './data/ledger.js';

const first = (name) => String(name || 'Someone').split(' ')[0];

// The rank for a standing of n: { at, title, opens } or null.
export function ledgerRank(n) {
  let best = null;
  for (const r of LEDGER_RANKS) if (n >= r.at) best = r;
  return best;
}
// The next rank above a standing of n, or null at the top.
export function ledgerNext(n) { return LEDGER_RANKS.find((r) => r.at > n) || null; }
// The kinds a standing of n has opened, in rank order.
export function ledgerOpened(n) { return LEDGER_RANKS.filter((r) => r.opens && n >= r.at).map((r) => r.opens); }

// The words for a standing of n: { text, next } (next: how far to the next
// rank, or '' at the top). The board and the Chronicle's Line of the Flame.
export function ledgerWords(n) {
  const r = ledgerRank(n), nx = ledgerNext(n);
  return { text: T.standing(n, r?.title || null), next: nx ? T.next(nx.at - n, nx) : '' };
}

// Fold one contract event into the Chronicle. Returns the Night card line when
// a new rank is reached, else null.
export function foldContract(c, e) {
  c.ledger = normaliseLedger(c.ledger);
  const L = c.ledger;
  if (e.act === 'paid') { L.paid++; return null; }
  const before = ledgerRank(L.finished);
  L.finished++;
  if (typeof e.kind === 'string' && e.kind) L.kinds[e.kind] = (L.kinds[e.kind] || 0) + 1;
  const now = ledgerRank(L.finished);
  return now && now !== before ? T.rankUp(now.title, now.opens) : null;
}
registerChronicleReducer('contract', (c, e) => foldContract(c, e));

export const ledgerMethods = {
  // Your standing as this night began (0 on a fresh Chronicle).
  ledgerStanding() { return normaliseLedger(this.s?.chron?.ledger).finished; },
  // The kinds the board may post this descent: none on Today's descent or a walked road.
  ledgerKinds() {
    const s = this.s;
    if (!s || s.daily || s.walk) return [];
    return ledgerOpened(this.ledgerStanding());
  },

  // An offer of one of the new kinds, or null when there is none to make.
  // rng: the board's dice; deepest/hi: the board's depth window.
  ledgerOffer(kind, rng, deepest, hi) {
    const s = this.s;
    if (kind === 'tend') {
      const done = this.flameState().done;
      const pool = (s.chron?.gutters || []).filter((g) => g && g.id && g.depth >= 1 && g.depth <= hi && !g.holder && !done[g.id]);
      const g = rng.pick(pool.length ? pool : [null]);
      if (!g) return null;
      return { kind, target: String(g.id), gutter: g.id, name: g.name || 'Someone', n: g.depth, gold: TEND_GOLD + TEND_GOLD_DEPTH * g.depth };
    }
    if (kind === 'landmark') {
      const used = new Set(s.landmarksUsed || []);
      const found = new Set((s.landmarks || []).map((q) => q.id));
      // A district still ahead of you, with a landmark this run has not had yet.
      const pool = DISTRICTS.filter((d) => d.depths[1] > deepest && d.depths[0] <= hi && d.id !== 'hall'
        && (this.reg.landmarks || []).some((l) => l.district === d.id && !used.has(l.id) && !found.has(l.id)));
      const d = rng.pick(pool.length ? pool : [null]);
      if (!d) return null;
      return { kind, target: d.id, n: d.depths[0], gold: LANDMARK_GOLD + LANDMARK_GOLD_DEPTH * d.depths[0] };
    }
    if (kind === 'avenge') {
      const L = this.legend();
      const grudged = new Set((this.standingBounties?.() || []).map((c) => c.target));
      const pool = carriedTally(s.chron).filter((e) => {
        const d = this.reg.monster[e.id];
        return d?.unique && !grudged.has(e.id) && L.slain[e.id] == null && d.depth[1] >= deepest && d.depth[0] <= hi + 1;
      });
      const e = rng.pick(pool.length ? pool : [null]);
      if (!e) return null;
      const d = this.reg.monster[e.id];
      return { kind, target: e.id, n: 1, taken: e.taken, gold: AVENGE_GOLD + AVENGE_GOLD_DEPTH * d.depth[0], item: { ...AVENGE_ITEM } };
    }
    return null;
  },

  // The board's title for a contract of a new kind, or null for any other.
  ledgerTitle(c) {
    if (c.kind === 'tend') return T.tendTitle(c.name || 'Someone', c.n);
    if (c.kind === 'landmark') return T.landmarkTitle(districtById(c.target)?.name || c.target);
    if (c.kind === 'avenge') return T.avengeTitle(this.reg.monster[c.target]?.name || c.target);
    return null;
  },
  // { have, need } for a contract of a new kind, or null for any other.
  ledgerProgress(c) {
    if (c.kind === 'tend') return { have: this.flameState().done[c.gutter] === 'tend' ? 1 : 0, need: 1 };
    if (c.kind === 'landmark') {
      const since = (this.s.landmarks || []).slice(c.base ?? 0);
      return { have: since.some((q) => this.landmarkDef?.(q.id)?.district === c.target) ? 1 : 0, need: 1 };
    }
    if (c.kind === 'avenge') return { have: this.legend().slain[c.target] != null ? 1 : 0, need: 1 };
    return null;
  },
  // Taking a contract of a new kind: what it counts from.
  ledgerAccept(c) {
    if (c.kind === 'landmark') c.base = (this.s.landmarks || []).length;
  },

  // A contract is finished (told once, by checkBounties or at the board): the
  // Ledger writes it down, paid or not.
  ledgerFinished(c) {
    this.chronEvent?.({ t: 'contract', kind: c.kind, id: c.id });
    const p = this.player;
    if (p) this.fx.push({ t: 'ledger', x: p.x, y: p.y });
  },
  // A contract is paid at the board.
  ledgerPaid(c) { this.chronEvent?.({ t: 'contract', act: 'paid', kind: c.kind, id: c.id }); },

  // The board's line about you: { text, next } (next: how far to the next rank, or '').
  ledgerLine() { return ledgerWords(this.ledgerStanding()); },
  // A note for an offer of a new kind (the board's dice pick one).
  ledgerNote(c, rng) {
    const list = T.notes[c.kind];
    if (!list) return null;
    const note = rng.pick(list);
    if (c.kind === 'avenge' && c.taken) return `${note} It has taken ${c.taken} ${c.taken === 1 ? 'lantern' : 'lanterns'} from your line.`;
    if (c.kind === 'tend') return `${note} ${first(c.name)} fell there.`;
    return note;
  },
};
