// The Wick Ledger: a bounty board in Emberwell. Each trip home it posts three
// contracts (slay some of a kind of monster, bring down a named unique, reach a
// depth). You may hold two at a time; finish one in the dark, then come back to
// the board to be paid. Mixed into Game.prototype (see the bottom of game.js),
// so inside these methods `this` is the game. The board itself is a shop with
// `board: true` in src/data/shops.js; see MODDING.md, "Bounties".
//
// Run state (plain JSON, saved with the run; missing in older saves, which is fine):
//   s.bounty = { offers: [contract], active: [contract], paid: n, posted: trips }
//   contract = { id, kind: 'slay'|'unique'|'depth'|'relight'|'tend'|'landmark'|'avenge', target, n, base, gold, item, done, untold }
//   (tend, landmark and avenge open with your standing: src/ledger.js, "The Wick Ledger remembers you")
//   s.bounty.grudgePaid / grudgeTold = { contract id: true }: the standing grudge
//   contracts (src/carried.js grudgeContracts) paid, and told done, this descent;
//   grudgeUntold the same, for one done out of your sight and not told yet.
//   A standing contract is always held, takes none of the BOUNTY_ACTIVE_MAX
//   places, and is never in offers or active.
//
// Offers are drawn from their own seeded RNG (seed + trip number), so the board
// never shifts the main dungeon RNG.
//
// The Chronicle hears of every contract finished (once, paid or not) and every
// one paid: { t: 'contract', act: 'done'|'paid', kind, id } (src/ledger.js).
import { Rng, hashSeed } from './rng.js';
import { CARRIED_TEXT } from './data/carried.js';

// (game.js has pluralName too; a copy here keeps this module free of a circular import.)
function pluralName(name) {
  const plural = (w) => (/(s|sh|ch|x|z)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's');
  const m = /^(\S+)( (?:of|titled) .*)$/.exec(name);
  if (m) return plural(m[1]) + m[2];
  const words = name.split(' ');
  words[words.length - 1] = plural(words[words.length - 1]);
  return words.join(' ');
}

export const BOUNTY_ACTIVE_MAX = 2;
export const BOUNTY_OFFERS = 3;

const FLAVOUR = {
  slay: ['The drain-wardens want the deeps thinned out.', 'A widow on Lantern Row wants them gone. She is paying.', 'The Salvage Exchange wants safer roads to the scrap.'],
  unique: ['The whole town has a stake in this one.', 'The Chapel has added to the purse. Sister Ama will not say why.'],
  depth: ['The cartographers’ guild pays for proof that someone walked there and back.', 'Someone has to chalk the next mile of the map.'],
  relight: ['The lamplighters’ guild still keeps the old route book. They want a name against this street.', 'The baker on Wick Lane swears her grandmother was born under that lamp.'], // w3-lamps
};

export const bountyMethods = {
  bounties() {
    const B = (this.s.bounty ||= { offers: [], active: [], paid: 0, posted: -1 });
    // A save from before the board, or a fresh town: post the first offers.
    const trips = this.s.town?.trips ?? 0;
    if (this.s.depth === 0 && B.posted !== trips) this.postBounties();
    return B;
  },

  // Post a fresh set of offers (called each time you come home).
  postBounties() {
    const s = this.s, B = (s.bounty ||= { offers: [], active: [], paid: 0, posted: -1 });
    const trips = s.town?.trips ?? 0;
    B.posted = trips;
    const rng = new Rng(hashSeed(`${s.seed}:ledger:${trips}`));
    const deepest = Math.max(1, s.stats.deepest || 1);
    const lo = deepest, hi = Math.min(14, deepest + 3);
    const taken = new Set(B.active.map((c) => `${c.kind}:${c.target}`));
    const offers = [];
    const L = this.legend();
    for (let k = 0; k < 20 && offers.length < BOUNTY_OFFERS; k++) {
      // w3-lamps: relight. Long game III: the kinds your standing has opened go
      // last, so with none open the draw is exactly what it always was.
      const kind = rng.weighted(['slay', 'slay', 'slay', 'unique', 'depth', 'relight', ...(this.ledgerKinds?.() || [])], () => 1);
      let c = null;
      if (kind === 'slay') {
        // Only kinds that can still turn up on a level you have not been to yet.
        const pool = this.reg.monsters.filter((d) => d.freq > 0 && !d.unique && !d.boss && !d.townsfolk && !d.mimic && d.depth[0] <= hi && d.depth[1] > lo);
        const d = rng.weighted(pool, (x) => x.freq);
        if (!d) continue;
        const n = d.pack ? rng.int(5, 8) : rng.int(2, 4);
        c = { kind, target: d.id, n, gold: Math.round(n * (6 + d.xp * 2) + 8 * Math.max(lo, d.depth[0])) };
      } else if (kind === 'unique') {
        const pool = this.reg.monsters.filter((d) => d.unique && L.slain[d.id] == null && d.depth[1] >= deepest && d.depth[0] <= hi + 1);
        const d = rng.pick(pool.length ? pool : [null]);
        if (!d) continue;
        c = { kind, target: d.id, n: 1, gold: 120 + 30 * d.depth[0], item: { type: 'p_heal', qty: 2 } };
      } else if (kind === 'relight') { // w3-lamps: relight the lamp on depth N
        c = this.relightOffer?.(rng, deepest);
        if (!c) continue;
      } else if (kind !== 'depth') { // tend, landmark, avenge (src/ledger.js)
        c = this.ledgerOffer?.(kind, rng, lo, hi);
        if (!c) continue;
      } else {
        if (deepest >= 14) continue;
        const D = Math.min(14, deepest + 2);
        c = { kind, target: String(D), n: D, gold: 40 + 22 * D };
      }
      const key = `${c.kind}:${c.target}`;
      if (taken.has(key)) continue;
      taken.add(key);
      c.id = `b${trips}-${offers.length}`;
      c.note = FLAVOUR[c.kind] ? rng.pick(FLAVOUR[c.kind]) : this.ledgerFlavour?.(c.kind, rng) || '';
      offers.push(c);
    }
    B.offers = offers;
  },

  bountyTitle(c) {
    if (c.kind === 'slay') { const d = this.reg.monster[c.target]; return `Slay ${c.n} ${c.n === 1 ? d?.name : pluralName(d?.name || c.target)}`; }
    if (c.kind === 'relight') return `Relight the lamp on depth ${c.n}`; // w3-lamps
    if (c.kind === 'grudge') return CARRIED_TEXT.contractTitle(c.name, this.reg.monster[c.target]?.name || c.killerName || c.target); // src/carried.js
    if (c.kind === 'unique') return `Bring down ${this.reg.monster[c.target]?.name || c.target}`;
    const own = this.ledgerTitle?.(c); // tend, landmark, avenge (src/ledger.js)
    if (own) return own;
    return `Reach depth ${c.n}`;
  },
  bountyReward(c) { return `${c.gold} gold${c.item ? ` and ${c.item.qty} ${c.item.qty > 1 ? pluralName(this.reg.item[c.item.type]?.name || c.item.type) : this.reg.item[c.item.type]?.name}` : ''}`; },
  // { have, need, done } for a contract you hold (or would hold if you took it now).
  bountyProgress(c) {
    const s = this.s;
    let have = 0, need = c.n;
    if (c.kind === 'slay') have = Math.max(0, (s.stats.kills[c.target] || 0) - (c.base ?? s.stats.kills[c.target] ?? 0));
    else if (c.kind === 'relight') { need = 1; have = s.lamps?.[c.n] ? 1 : 0; } // w3-lamps
    else if (c.kind === 'grudge') { need = 1; have = this.lanternHome?.(c.gutter) ? 1 : 0; } // src/carried.js
    else if (c.kind === 'unique') { need = 1; have = this.legend().slain[c.target] != null ? 1 : 0; }
    else if (this.ledgerProgress?.(c)) ({ have, need } = this.ledgerProgress(c)); // tend, landmark, avenge (src/ledger.js)
    else {
      // stats.deepest starts at 1, so only count it once you have actually been down.
      const been = s.depth > 0 || Object.keys(s.levels || {}).some((d) => +d > 0);
      need = c.n; have = been ? Math.min(c.n, s.stats.deepest || 0) : 0;
    }
    have = Math.min(have, need);
    return { have, need, done: have >= need };
  },

  // Take offer i. Only at the board. Returns true if taken.
  acceptBounty(i) {
    const B = this.bounties();
    if (!this.atBoard()) return false;
    const c = B.offers[i];
    if (!c) return false;
    if (B.active.length >= BOUNTY_ACTIVE_MAX) { this.msg(`You can hold only ${BOUNTY_ACTIVE_MAX} contracts at a time.`, 'warn'); return false; }
    B.offers.splice(i, 1);
    if (c.kind === 'slay') c.base = this.s.stats.kills[c.target] || 0;
    this.ledgerAccept?.(c);
    B.active.push(c);
    this.msg(`You take the contract: ${this.bountyTitle(c)}. Reward: ${this.bountyReward(c)}.`, 'info');
    this.emit('bountyTaken', c);
    return true;
  },

  // Give up a contract you hold. Only at the board.
  dropBounty(id) {
    const B = this.bounties();
    if (!this.atBoard()) return false;
    const i = B.active.findIndex((c) => c.id === id);
    if (i < 0) return false;
    const [c] = B.active.splice(i, 1);
    this.msg(`You strike your name from the contract: ${this.bountyTitle(c)}.`, 'dim');
    return true;
  },

  // Be paid for every finished contract. Only at the board. Returns how many were paid.
  claimBounties() {
    const B = this.bounties();
    if (!this.atBoard()) return 0;
    const p = this.player;
    let n = 0;
    for (const c of [...B.active, ...this.standingBounties()]) {
      if (!this.bountyProgress(c).done) continue;
      this.contractDone(c); // the Ledger counts it once, if it was never told done
      if (c.standing) (B.grudgePaid ||= {})[c.id] = true;
      else B.active.splice(B.active.indexOf(c), 1);
      p.gold = (p.gold || 0) + c.gold;
      this.s.stats.gold += c.gold;
      if (c.item && this.reg.item[c.item.type]) {
        const it = this.makeItem(c.item.type, { qty: c.item.qty });
        this.identify(it.type);
        if (!this.addToInventory(it)) { it.x = p.x; it.y = p.y; this.s.items.push(it); }
      }
      B.paid = (B.paid || 0) + 1;
      this.chronEvent?.({ t: 'contract', act: 'paid', kind: c.kind, id: c.id });
      n++;
      this.msg(`The clerk counts out your reward for "${this.bountyTitle(c)}": ${this.bountyReward(c)}.`, 'loot');
      this.emit('bountyPaid', c);
    }
    if (!n) this.msg('None of your contracts is finished yet.', 'dim');
    return n;
  },

  atBoard() {
    const id = this.s.shop;
    return !!id && !!this.shopDef(id)?.board && this.inShop(id);
  },

  // After a kill or a new level: tell the player when a contract is done.
  // quiet (a death out of your sight finished it): done all the same, and the
  // Ledger counts it, but marked untold (c.untold; a standing one in
  // B.grudgeUntold), and told on your next arrival (arrive), which says nothing
  // of what died, or when.
  checkBounties({ quiet = false, arrive = false } = {}) {
    const B = this.s.bounty;
    const tell = (c) => this.msg(`Contract fulfilled: ${this.bountyTitle(c)}. Claim your reward at the Wick Ledger in Emberwell.`, 'good');
    for (const c of B?.active || []) {
      if (c.done && c.untold && arrive) { delete c.untold; tell(c); }
      if (c.done || !this.bountyProgress(c).done) continue;
      this.contractDone(c);
      if (quiet) c.untold = true; else tell(c);
    }
    // Standing grudge contracts (src/carried.js): told once each.
    for (const c of this.standingBounties()) {
      const untold = this.s.bounty?.grudgeUntold;
      if (untold?.[c.id] && arrive) { delete untold[c.id]; tell(c); }
      if (this.s.bounty?.grudgeTold?.[c.id] || !this.bountyProgress(c).done) continue;
      this.contractDone(c);
      if (quiet) (this.s.bounty.grudgeUntold ||= {})[c.id] = true; else tell(c);
    }
  },

  // Mark a finished contract done (a standing one: told), and tell the
  // Chronicle the first time only. Finishing is what the Ledger counts, so a
  // contract done on a descent you never come home from still counts.
  contractDone(c) {
    if (c.standing) {
      const B = (this.s.bounty ||= { offers: [], active: [], paid: 0, posted: -1 });
      if (B.grudgeTold?.[c.id]) return false;
      (B.grudgeTold ||= {})[c.id] = true;
    } else {
      if (c.done) return false;
      c.done = true;
    }
    this.chronEvent?.({ t: 'contract', act: 'done', kind: c.kind, id: c.id });
    return true;
  },

  // The standing contracts on the board this descent (always held): the grudge
  // contracts of src/carried.js, not yet paid. [] in a descent without memories.
  standingBounties() { return this.grudgeContracts?.() || []; },
};
