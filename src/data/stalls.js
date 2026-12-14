// Emberwell brightens with the Relit City register (long game III, item 2): a
// row of market stalls in the street, one for each district whose lamps have
// all burned again at some point (chron.flags.lamps, src/lamps.js). Each is run
// by that district's people and sells breadth for run gold, never stats: a
// chalked way down, or a trade of like for like. The engine is src/stalls.js;
// the plots are STALL_PLOTS in src/mapgen.js. See MODDING.md, "Town and shops".
//
// A stall is an ordinary shop definition (src/data/shops.js) with two more fields:
//   stall: '<districtId>'   whose register opens it (src/data/districts.js)
//   sign: '<short name>'    painted on its roof: a stall is only 5 tiles wide
// and `plot` is an index into STALL_PLOTS, not TOWN_PLOTS. A stall keeps no
// shelf (`stock: 0`, no `always`; the town never restocks it), so restocking the
// town draws nothing more from the run's dice, and a veteran's seeds stay
// comparable with a new player's.
//   trade: { kinds: [...], same }   a trade stall: what it takes and gives back
//       (same: true, one of the same kind; false, any of the listed kinds)

import { districtById } from './districts.js';

// Shuttered once any of a district's lamps is in the register; open once all are.
// Today's descent and a walked road have none (the same town for everyone).
export const STALL_W = 5, STALL_H = 2;

// A trade: the candidates' worth (their definition's value; a wand or staff for a
// wand or staff, as it changes hands, charge and all) lies between lo and hi times
// the worth of what you hand over; the fee is a share of what you take.
export const STALL_TRADE = { lo: 0.6, hi: 1.25, feeRate: 0.15, feeMin: 5, offers: 3 };
// The Cellar Hatch's chalked way: base + perDepth x the deepest you have been.
export const CHALK = { base: 20, perDepth: 3 };

// A district's name inside a sentence: 'the Wickworks', not 'The Wickworks'.
export const inSentence = (name) => String(name || '').replace(/^The /, 'the ');

export const STALL_TEXT = {
  // Night card: a district's last lamp came into the register tonight.
  opens: (name) => `Every lamp in ${inSentence(name)} has burned again. Its people open a stall in Emberwell.`,
  opensMany: (names) => `Every lamp in ${names.slice(0, -1).map(inSentence).join(', ')} and ${inSentence(names[names.length - 1])} has burned again. Their people open stalls in Emberwell.`,
  // The tooltip on a shuttered stall.
  shuttered: (district, have, total) => `Shuttered until every lamp in ${inSentence(district)} has burned again (${have} of ${total} in the register).`,
  openTip: (district) => `Run by the people of ${inSentence(district)}. Every lamp there has burned again.`,
  stepTrade: 'Step into the doorway to trade.',
  stepOffer: 'Step into the doorway to see what they offer.',
  // The trade.
  tradeName: 'Trade like for like',
  tradeNote: (used) => (used ? 'once a trip: done' : `fee ${Math.round(STALL_TRADE.feeRate * 100)}% of what you take`),
  noteNone: 'nothing of yours they could match',
  notePoor: (fee) => `fees from ${fee} gold`,
  tradeTitle: (name) => `${name}: a trade`,
  tradeText: 'One of yours for one of theirs, of the same worth near enough. They name what they will take, and the fee.',
  tradeLeave: 'You keep what you have.',
  option: (give, take) => `${give} for ${take}`,
  optionDesc: (fee, desc) => `Fee ${fee} gold. ${desc}`,
  traded: (give, take, fee) => `You hand over ${give} and take ${take}, for ${fee} gold.`,
  none: 'They look over your pack and shake their heads: nothing of yours they could match today.',
  used: 'They have traded with you once this trip. Come back after your next trip down.',
  poor: (fee) => `You can't afford the fee (${fee} gold).`,
  full: 'Your pack is full.',
  gone: 'That is no longer in your pack.',
  // The chalked way.
  chalkName: 'A chalked way',
  chalkDesc: 'Old cellar hands chalk the way down. The next new depth you reach has its stairs down on your map when you arrive.',
  chalkBought: 'Dunmore chalks a crooked arrow on your sleeve. "Follow it down."',
  chalkFound: 'A chalk arrow on the wall: someone has marked the way down.',
  chalkNone: 'no way down left to chalk',
  // The Shaft.
  shaftOpen: 'stall open',
  shaftOpenTip: (name) => `Every lamp in ${inSentence(name)} has burned again: its people keep a stall in Emberwell.`,
  shaftShut: (have, total) => `${have}/${total} lamps`,
  shaftShutTip: (name, have, total) => `${have} of ${total} lamps in ${inSentence(name)} have burned again. Relight them all and its people open a stall in Emberwell.`,
};

const none = () => false;
const trade = (kinds, same = true) => ({ kinds, same });
// The trade service every trade stall offers: paid on choosing, as Ama's blessings are.
const tradeService = (shopId) => ({
  id: 'trade', name: STALL_TEXT.tradeName,
  desc: 'Hand over one of yours, identified and not in use, for one of theirs of about the same worth. Once a trip.',
  note: (g) => g.stallTradeNote?.(shopId) || '',
  refuse: (g) => g.stallTradeRefusal?.(shopId) || '',
  cost(g) { return g.stallTradeCost?.(shopId) ?? null; },
  apply(g) { g.offerStall(shopId); return ''; },
});

export const STALLS = [
  {
    id: 'stall_cellarways', stall: 'cellarways', plot: 0, name: 'The Cellar Hatch', sign: 'Cellar Hatch', keeper: 'Dunmore Cask', glyph: '▾', colour: '#c8a77a',
    enter: 'You lean over the Cellar Hatch.',
    greet: 'A trapdoor propped open on a barrel, and an old cellarman sitting on it. "I know every way down there is. For a coin, so will you."',
    sells: none, stock: 0,
    services: [
      {
        id: 'chalk', name: STALL_TEXT.chalkName, desc: STALL_TEXT.chalkDesc,
        note: (g) => g.chalkNote?.() || '',
        cost(g) { return g.chalkCost?.() ?? null; },
        apply(g) { return g.buyChalk(); },
      },
    ],
  },
  {
    id: 'stall_chandlers', stall: 'chandlers', plot: 1, name: 'Chandlers’ Stall', sign: 'Chandlers', keeper: 'Hesper Wick', glyph: '?', colour: '#ffcf6a',
    enter: 'You stop at the Chandlers’ stall.',
    greet: 'Tapers in bundles, and scrolls rolled tight in tallow paper. Hesper Wick sniffs. "Paper burns. Words keep. Swap you one for one."',
    sells: none, stock: 0, trade: trade(['scroll']),
    services: [tradeService('stall_chandlers')],
  },
  {
    id: 'stall_bellwater', stall: 'bellwater', plot: 2, name: 'The Lock-keepers', sign: 'Lock-keepers', keeper: 'Ottilie Lock', glyph: '!', colour: '#7fc4e0',
    enter: 'You step up to the Lock-keepers’ stall.',
    greet: 'Bottles in a trough of canal water to keep them cool. Ottilie Lock wipes her hands. "A draught for a draught. Water finds its level."',
    sells: none, stock: 0, trade: trade(['potion']),
    services: [tradeService('stall_bellwater')],
  },
  {
    id: 'stall_wickworks', stall: 'wickworks', plot: 3, name: 'Foundry Stall', sign: 'Foundry', keeper: 'Brannagh Soot', glyph: '/', colour: '#ff9a5a',
    enter: 'You stop at the Foundry stall.',
    greet: 'Wands and staves racked like fire-irons. Brannagh Soot squints along one. "What charge it had, it keeps. Near enough."',
    sells: none, stock: 0, trade: trade(['wand', 'staff'], false),
    services: [tradeService('stall_wickworks')],
  },
  {
    id: 'stall_nave', stall: 'nave', plot: 4, name: 'Choir Stall', sign: 'Choir', keeper: 'Cantor Ylse', glyph: '=', colour: '#c8d4ff',
    enter: 'You stop at the Choir stall.',
    greet: 'Rings on a velvet cloth, and lenses that throw little rainbows. Cantor Ylse hums. "A ring for a ring, a charm for a charm. The glass is honest."',
    sells: none, stock: 0, trade: trade(['ring', 'charm', 'lens']),
    services: [tradeService('stall_nave')],
  },
  {
    id: 'stall_rootward', stall: 'rootward', plot: 5, name: 'The Root-folk', sign: 'Root-folk', keeper: 'Moss Tamsin', glyph: ')', colour: '#a8d880',
    enter: 'You stop at the Root-folk’s stall.',
    greet: 'Blades wrapped in moss, mail hung on a root. Moss Tamsin looks you over. "Steel for steel. What edge yours had, ours will. Nothing worse."',
    sells: none, stock: 0, trade: trade(['weapon', 'armour']),
    services: [tradeService('stall_rootward')],
  },
];

// The district's display name (a stall whose district is gone reads its id).
export const stallDistrictName = (id) => districtById(id)?.name || id;
