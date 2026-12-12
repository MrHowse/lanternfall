// The Wick Ledger remembers you (roadmap group 10): the numbers and the words.
// The engine is src/ledger.js (the reducer, standing and the new offers) and
// src/bounties.js (the board itself).
//
// Every contract you finish counts in the Chronicle (chron.ledger), paid or
// not: finishing is what counts, so a contract done on a descent you never
// came home from still goes in the book. Clerk Odalys Penn gives you a title as
// the count grows, and a regular is trusted with three more kinds of work.
//
// Chronicle (from version 6): chron.ledger = { finished, paid, kinds: { kind: n }, title }
//   finished  contracts finished over every night (the standing)
//   paid      contracts paid for at the board
//   kinds     finished, by kind (slay, unique, depth, relight, grudge, tend, landmark, avenge,
//             and any kind a mod adds)
//   title     the index in LEDGER_TITLES of the highest title already told on the Night card

// The titles, from a stranger to Ledger-sworn: [contracts finished, title].
// You hold the highest whose count you have reached.
export const LEDGER_TITLES = [[0, 'a stranger'], [3, 'a known hand'], [8, 'a regular'], [15, 'trusted'], [25, 'Ledger-sworn']];

// The standing (contracts finished, before this descent) at which each new kind
// is posted. Below it the board posts exactly what it always did.
export const LEDGER_UNLOCK = { tend: 3, landmark: 8, avenge: 15 };
// The order the new kinds join the board's draw in (after slay, unique, depth, relight).
export const LEDGER_KINDS = ['tend', 'landmark', 'avenge'];

// The purse for each new kind: [base gold, gold for each depth]. Tend pays by
// the gutterlight's depth, landmark by the district's deepest depth. Avenge pays
// what a one-kill slay contract would, plus its base.
export const LEDGER_GOLD = { tend: [25, 10], landmark: [30, 12], avenge: [20, 0] };

// A count kept if it is a finite number 0 or more, else 0.
const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

export const emptyLedger = () => ({ finished: 0, paid: 0, kinds: {}, title: 0 });

// A clean copy of a stored ledger: every count a finite number 0 or more, kinds
// a plain object of counts, title an index into LEDGER_TITLES. Anything else
// (a hand-edited file, a missing key) becomes 0 or {}.
export function cleanLedger(x) {
  const src = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const out = emptyLedger();
  out.finished = count(src.finished);
  out.paid = count(src.paid);
  const k = src.kinds && typeof src.kinds === 'object' && !Array.isArray(src.kinds) ? src.kinds : {};
  for (const [id, n] of Object.entries(k)) if (count(n) > 0) out.kinds[id] = count(n);
  out.title = Math.min(count(src.title), LEDGER_TITLES.length - 1);
  return out;
}

// The index in LEDGER_TITLES of the title `finished` contracts earn.
export function ledgerTitleIndex(finished) {
  let i = 0;
  for (let k = 0; k < LEDGER_TITLES.length; k++) if ((Number(finished) || 0) >= LEDGER_TITLES[k][0]) i = k;
  return i;
}
export const ledgerTitle = (finished) => LEDGER_TITLES[ledgerTitleIndex(finished)][1];

// The next unlock above `standing`: { kind, at } or null when every kind is open.
export function nextLedgerUnlock(standing, unlock = LEDGER_UNLOCK) {
  const left = Object.entries(unlock).filter(([, at]) => at > (Number(standing) || 0)).sort((a, b) => a[1] - b[1]);
  return left.length ? { kind: left[0][0], at: left[0][1] } : null;
}

export const LEDGER_TEXT = {
  // The board's head: what Odalys calls you, and how many you have finished.
  head: (title, n) => `Odalys calls you ${title} · ${n} ${n === 1 ? 'contract' : 'contracts'} finished`,
  // The line under it: what the next unlock posts.
  next: (kind, left) => `Finish ${left} more and she will post ${LEDGER_TEXT.kindName[kind] || kind}.`,
  allOpen: 'She posts every kind of work she has.',
  // Today's descent or a walked road: the board is the same for everyone.
  shared: 'Today she posts only the common work, the same for everyone. What you finish still counts.',
  kindName: { tend: 'tending a fallen delver’s lantern', landmark: 'finding a landmark', avenge: 'avenging your line' },
  // The Night card, when the count reaches a new title.
  titled: (title, n) => `Odalys Penn writes your name in the Wick Ledger’s margin: ${title}. ${n} contracts finished.`,
  // The Chronicle's head.
  chronHead: (title, n) => `${n} ${n === 1 ? 'contract' : 'contracts'} finished (${title})`,
  // Board flavour for the new kinds.
  flavour: {
    tend: ['The lamplighters’ guild keeps a list of lanterns still burning below. Odalys keeps a copy.', 'Somebody’s mother pays a little every week to keep that lantern lit.'],
    landmark: ['The cartographers want the old city’s bones on their map, not just its streets.', 'A scholar from the Archive pays for any landmark you can name and place.'],
    avenge: ['Odalys knows who took them. She has written it down, and the purse is waiting.', 'The line remembers, and so does the Ledger.'],
  },
  // Contract titles.
  tendTitle: (name, depth) => `Tend ${name}’s lantern at depth ${depth}`,
  landmarkTitle: (place) => `Find a landmark in ${place}`,
  avengeTitle: (name, killer) => `Avenge ${name}: kill ${killer}`,
};
