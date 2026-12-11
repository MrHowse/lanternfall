// The Long Night (roadmap group 8): the chapters and the words.
// The engine is src/longnight.js; what has been told lives in the Chronicle as
// chron.flags.longNight = { told: [{ id, night }] }, oldest first.
//
// The Long Night is the story of Emberwell, read a page at a time. The chapel
// bell has counted every night since the city above sank; when the bell has
// counted enough, Sister Ama reads the next page from the Chapel's book, and the
// Night card shows it under the night's news. It moves on Chronicle milestones:
// nights counted, delvers fallen, lines freed, lamps in the Relit City register,
// landmarks found and Lore of Ruin entries. Deaths turn pages as surely as wins
// do, up to the last three chapters, which need won descents or all thirteen
// lamps in the register: every chapter before those also turns on nights alone
// (its last way is a plain night count), so a line that only ever dies still
// reads nine pages, by night 25 at the latest.
//
// Rules:
//  - The chapters are told in order, at most one a night (LONG_NIGHT_PER_NIGHT).
//    A Chronicle that already meets many of them (one from before the Long Night)
//    catches up one page a night.
//  - A chapter's `need` is a list of ways to meet it; each way is an object of
//    minimums over the progress counts (src/longnight.js, longNightProgress):
//      nights     nights the Chronicle has counted (chron.night)
//      deaths     descents that did not end in a win (totals.runs - totals.wins)
//      wins       descents won (totals.wins)
//      freed      lines of the flame freed (flags.freedLines)
//      lamps      lamps in the Relit City register (relit at least once, of 13)
//      landmarks  landmarks found (totals.landmarks)
//      lore       Lore of Ruin entries known (chron.lore)
//      candles    candles on Sister Ama's wall (flags.candles)
//    The chapter is met when every minimum of any one way is reached.
//  - Nothing here changes a descent: it is only a story.
//
// Each chapter: { id, title, need, text }. `id` is what the Chronicle keeps, so
// it must never change once shipped; titles and text may be reworded freely.

export const LONG_NIGHT_PER_NIGHT = 1; // pages told on one night, at most

export const LONG_NIGHT = [
  { id: 'bell', title: 'The Bell', need: [{ nights: 1 }],
    text: 'When Emberwell’s sky went out, the chapel bell kept ringing, because nobody told it to stop. Sister Ama says it is counting. Every delver who goes down is one more night counted, and every night is a line in her book. This is the first page.' },
  { id: 'city', title: 'The City Above', need: [{ nights: 3 }],
    text: 'There was a city once where the Undercroft is now: towers, a square, a sky with a sun in it. On its last evening every lamp was lit for a feast. Then the ground opened, gently, the way a mouth opens, and the city went down still burning.' },
  { id: 'cistern', title: 'One Cistern, One Line', need: [{ lamps: 1 }, { nights: 6 }],
    text: 'The old city’s lamps were all one line, fed from one cistern. The night one of them burned again, the oil in all the others stirred. The lamplighters swear the dark under the square drew back a finger’s width. Ama says they swear a great deal.' },
  { id: 'line', title: 'The Line of the Flame', need: [{ deaths: 3 }, { nights: 8 }],
    text: 'The first delver went down with a borrowed lantern and did not come back. The next lit her wick from where he had fallen. So the line began: each flame lit from the last to go out, each remembering a little of how.' },
  { id: 'streets', title: 'Names in the Soot', need: [{ landmarks: 2 }, { nights: 10 }],
    text: 'Down there the streets still have their names, if you can read soot. The bell tower that sank to its waist. The kilns that never cooled. A place a delver finds and comes home to tell of is a place the dark cannot quite keep.' },
  { id: 'ruin', title: 'The Second Book', need: [{ lore: 6 }, { nights: 13 }],
    text: 'Beside the book of names, Ama keeps a second one. In it go the things the city teaches: what wakes, what burns, what will not cross the light. She writes slowly. “They paid for every word,” she says. “The least I can do is spell it right.”' },
  { id: 'nave', title: 'The Choir in the Glass', need: [{ nights: 12, lamps: 3 }, { nights: 16 }],
    text: 'They built a cathedral to the Dawnstone, the light that hung over the city like a second sun. When the ground opened, the choir sealed its doors from the inside and sang to the stone until their candles ran out. Delvers still hear the last note.' },
  { id: 'warden', title: 'The Hollow Warden', need: [{ nights: 16, landmarks: 4 }, { nights: 16, lamps: 7 }, { nights: 20 }],
    text: 'Something carried the Dawnstone to the bottom of the city and has sat on it ever since. It is hollow because it gave up everything else to hold the stone. Every lamp the line relights, it feels as a draught. Every lantern it takes, it keeps.' },
  { id: 'stubborn', title: 'Stubborn Things', need: [{ nights: 20, lore: 10 }, { nights: 20, candles: 5 }, { nights: 25 }],
    text: 'Ama says the dark is not cruel, only patient, and it has had an age to practise. The line is not patient. It is stubborn, which she says is better: a stubborn thing does not need to be right to keep going down the stairs.' },
  // The last three need won descents, or every lamp in the register.
  { id: 'flinch', title: 'The Dark Flinches', need: [{ wins: 1 }, { lamps: 13 }],
    text: 'One night the line came close enough to the bottom of the city that the dark flinched. In the morning the chapel bell rang a note it had not rung since the city fell. Ama wrote it down, then sat a long while without writing anything at all.' },
  { id: 'thirteen', title: 'Thirteen Lamps', need: [{ lamps: 13 }, { freed: 2 }, { wins: 3 }],
    text: 'Thirteen lamps hang between Emberwell and the Warden’s hall. The lamplighters say that when every one of them has burned, even once, even on different nights, the cistern will remember it is full. Ama says it was never empty. Only forgotten.' },
  { id: 'morning', title: 'Before Morning', need: [{ lamps: 13, wins: 1 }, { wins: 5 }],
    text: 'This is the last page Ama has. The city above will not rise; the earth keeps what it swallows. But light can climb, and every delver who carried it a step further wrote this page. The bell is still counting. Ama leaves the rest of the book blank, for whoever comes next.' },
];

// How a need reads on the Long Night page (the next chapter's "turns when ...").
export const NEED_WORDS = {
  nights: (n) => `the bell has counted ${n} ${n === 1 ? 'night' : 'nights'}`,
  deaths: (n) => `${n} ${n === 1 ? 'delver has' : 'delvers have'} fallen`,
  wins: (n) => `${n === 1 ? 'a descent has' : `${n} descents have`} been won`,
  freed: (n) => (n === 1 ? 'a line of the flame has been freed' : `${n} lines of the flame have been freed`),
  lamps: (n) => (n >= 13 ? 'all thirteen city lamps have burned again' : `${n} of the city lamps ${n === 1 ? 'has' : 'have'} burned again`),
  landmarks: (n) => `${n} ${n === 1 ? 'landmark has' : 'landmarks have'} been found`,
  lore: (n) => `${n} ${n === 1 ? 'thing is' : 'things are'} written in the Lore of Ruin`,
  candles: (n) => `${n} ${n === 1 ? 'candle burns' : 'candles burn'} on Ama’s wall`,
};

export const LONG_NIGHT_TEXT = {
  name: 'The Long Night',
  // The Night card's heading over a new page: "The Long Night · III. One Cistern, One Line".
  cardHead: (n, title) => `The Long Night · ${roman(n)}. ${title}`,
  // The Chronicle tab.
  tabIntro: 'Sister Ama reads from the Chapel’s book when the bell has counted enough. A page turns at most once a night, on the Night card, and stays here to be read again.',
  none: 'No page has been read yet. The first turns when the first night ends.',
  next: (words) => `The next page turns when ${words}.`,
  nextOr: ' or ',
  nextReady: 'The next page is ready. Ama will read it when tonight’s descent is over.',
  done: 'That is every page Ama has. The rest of the book is blank.',
  chapterHead: (n, title, night) => `${roman(n)}. ${title}`,
  // The night a page was read on is the night that had just ended (the Line's and
  // the Chronicle's night); the Night card is headed with the night to come.
  chapterNight: (night) => (night ? `read as night ${night} ended` : ''),
};

export function roman(n) {
  const R = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  let k = Math.max(0, Math.floor(n));
  if (k >= 40) return String(k);
  for (const [v, s] of R) while (k >= v) { out += s; k -= v; }
  return out;
}
