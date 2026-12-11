// Carried lanterns (roadmap group 8): the numbers and the words.
// The engine is src/carried.js; the tally lives in the Chronicle as
// chron.flags.carried, written by its 'death' and 'gutter' reducers.
//
// When a unique kills a delver below Emberwell it takes their lantern
// (src/flame.js). The lamplighters of Emberwell keep count of the lanterns each
// one has taken over every night, and once it has taken enough they give it a
// name of its own: a title, shown in its tooltip and on the Line of the Flame.
// The unique gets no stat change from any of this.
//
// While your flame remembers that a unique carries a lantern from your line
// (the 'grudge-unique' memory), the Wick Ledger keeps a standing contract on
// it: bring the lantern home (kill the unique while it carries it) and come
// back to the board to be paid. A standing contract is always held; it takes
// none of your two places for contracts.

// The titles, from the fewest lanterns taken to the most. A unique holds the
// highest title whose `at` it has reached; reaching a new one is told on the
// Night card.
export const CARRIED_TITLES = [
  { at: 1, title: 'Lantern-thief' },
  { at: 3, title: 'Gatherer of Flames' },
  { at: 6, title: 'Crown of Stolen Light' },
  { at: 10, title: 'Lamplighter of the Deep' },
];
export const CARRIED_NAMES = 8; // names kept for each unique (the oldest drop off first)

// The standing grudge contract's purse: base gold, plus this much for each
// depth below Emberwell where the lantern was taken.
export const GRUDGE_GOLD = 40;
export const GRUDGE_GOLD_DEPTH = 15;

export const CARRIED_TEXT = {
  // The Night card, when a unique reaches a new title.
  titled: (who, title, n) => `The lamplighters have a new name for ${who}: ${title}. It has taken ${n} ${n === 1 ? 'lantern' : 'lanterns'} from the line.`,
  // The tooltip section (src/game.js describeMonster).
  tipTitle: (title) => title,
  tip: (n, names, home) => `The lamplighters' name for it. Over every night it has taken ${n} ${n === 1 ? 'lantern' : 'lanterns'} from your line${names ? ` (${names})` : ''}${home ? `, and ${home} ${home === 1 ? 'has' : 'have'} come home` : ''}. It is no stronger for the name.`,
  // The Line of the Flame page.
  lineHead: 'Lantern-takers',
  lineRow: (who, title, n, home) => `${who}${title ? `, ${title}` : ''}: ${n} ${n === 1 ? 'lantern' : 'lanterns'} taken${home ? `, ${home} brought home` : ''}.`,
  // The bounty board.
  contractTitle: (name, who) => `Bring ${name}'s lantern home from ${who}`,
  contractNote: 'A standing contract, posted by the lamplighters’ guild. Nobody takes it up; it stays on the board until the lantern comes home.',
  standingHead: 'Standing',
  standingNone: 'No lantern from your line is carried tonight.',
};
