// The Wick Ledger remembers you (roadmap group 10, item 2): the numbers and the
// words. The engine is src/ledger.js; the lifetime count lives in the Chronicle
// as chron.ledger (Chronicle version 6, src/chronicle.js).
//
// Clerk Odalys Penn writes down every contract you finish, paid or not: a
// contract finished on the night you died still counts, because the work was
// done. That count is your standing. As it grows the Ledger trusts you with
// other kinds of work (new contract kinds join the board's draw) and gives you
// a title. Nothing here makes a character stronger: payouts stay per run and at
// the rates the board already pays, and a new kind only takes a turn in the
// draw that a slay, unique, depth or relight contract would otherwise have had.

// The ranks, from the fewest contracts finished to the most. You hold the
// highest rank whose `at` your standing has reached; `opens` (optional) is the
// contract kind that rank adds to the board's draw, from your next descent.
// Reaching a new rank is told on the Night card.
export const LEDGER_RANKS = [
  { at: 3, title: 'Lamp-runner', opens: 'tend' },
  { at: 8, title: 'Chalk-hand', opens: 'landmark' },
  { at: 15, title: 'Wick-sworn', opens: 'avenge' },
  { at: 30, title: 'Friend of the Ledger' },
  { at: 50, title: 'Written in Red' },
];

// The purses, at the board's existing rates (src/bounties.js):
//  tend      as the grudge contract (src/data/carried.js GRUDGE_GOLD and
//            GRUDGE_GOLD_DEPTH): gold + gold a depth where the lantern burns
//  landmark  as the reach-a-depth contract: gold + gold a depth, for the
//            district's first depth
//  avenge    as the bring-down-a-unique contract: gold + gold a depth, for the
//            unique's first depth, and two healing potions
export const TEND_GOLD = 40, TEND_GOLD_DEPTH = 15;
export const LANDMARK_GOLD = 40, LANDMARK_GOLD_DEPTH = 22;
export const AVENGE_GOLD = 120, AVENGE_GOLD_DEPTH = 30;
export const AVENGE_ITEM = { type: 'p_heal', qty: 2 };

export const LEDGER_TEXT = {
  // The board's titles for the new kinds.
  tendTitle: (name, depth) => `Tend ${name}'s lantern on depth ${depth}`,
  landmarkTitle: (district) => `Find a landmark in ${district}`,
  avengeTitle: (who) => `Avenge the lanterns ${who} took`,
  // Their notes (one is picked by the board's own dice).
  notes: {
    tend: ['The lamplighters cannot get down there any more. They would like somebody to.', 'Sister Ama asked for this one herself, and paid for it out of the candle money.'],
    landmark: ['The cartographers’ guild wants the old places back on the map, with a date beside them.', 'An old guidebook says it is worth the walk. Nobody has checked since the city sank.'],
    avenge: ['The lamplighters keep a list of every lantern it has taken. They would like the list to stop growing.', 'No reward for the lanterns: they will not come back. The reward is for the thing that took them.'],
  },
  // The board: your line in the Ledger.
  standing: (n, title) => `${title ? `${title}. ` : ''}The Ledger has ${n} ${n === 1 ? 'contract' : 'contracts'} finished against your line${n ? ', paid or not' : ''}.`,
  next: (need, rank) => `${need} more and the clerk writes you down as ${rank.title}${rank.opens ? `, with new work: ${KIND_WORDS[rank.opens]}` : ''}.`,
  // The Night card, when a new rank is reached.
  rankUp: (title, opens) => `The Wick Ledger writes your line down as ${title}.${opens ? ` From the next descent the board posts new work: ${KIND_WORDS[opens]}.` : ''}`,
};
export const KIND_WORDS = {
  tend: 'tending the lanterns of the fallen',
  landmark: 'finding the city’s landmarks',
  avenge: 'avenging the lanterns a unique has taken',
};
