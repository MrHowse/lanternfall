// The Keeper ending (roadmap group 9, item 5): the numbers and the words. The
// engine side is src/keeper.js, the wiring src/packs/keeper.js. Tune here.
//
// Know every page of the Codex (all eighteen, src/data/echoes.js) and lifting
// the Dawnstone also offers SET IT BACK: the stone goes back in its cradle for
// the next age to find. It is a win like END HERE (s.won stays true; the
// ending is s.ending === 'keeper'), worth KEEPER.scoreMult times the score.
// Pages found tonight count. Not offered in today's descent or a walked road
// (everyone plays those alike, as with the Codex's chapter stairs).
// The first keeper win opens the Archivist calling (src/data/callings.js,
// unlock totals.keeperWins).
export const KEEPER = {
  scoreMult: 1.5, // a keeper win's score: this times the ordinary score (rounded)
};

// The choice's button (an ending, src/data/endings.js).
export const KEEPER_ENDING = {
  id: 'keeper', name: 'Set it back',
  desc: 'You know the city’s whole history, page by page. Set the stone back in its cradle for the next age to find. The descent is won, and a keeper’s win counts half again.',
};

export const KEEPER_TEXT = {
  // The log, as you set it down.
  setBack: 'You set the Dawnstone back in its cradle. Its light settles, steady and patient, for whoever comes after.',
  // The end screen.
  title: 'The Dawnstone kept',
  line: (who, turns) => `${who ? `${who} set` : 'You set'} the Dawnstone back where it belongs after ${turns}, and the city’s history with it. A keeper’s win: the score counts half again.`,
  // The Chronicle's Wall of Names, and the title screen's records.
  cause: 'Set the Dawnstone back',
  record: 'Kept the stone',
  // The Night card.
  night: (name) => `The Dawnstone is back in its cradle. Tamsin Reed writes ${name || 'a keeper'} into the Codex.`,
  // The Codex's foot.
  codexDone: 'Every page. Lift the Dawnstone and you may set it back.',
  // ...in today's descent or a walked road, where the stone is not offered.
  codexBarred: 'Every page. The Dawnstone may be set back, but not in today’s descent or a walked road.',
  codexLeft: (n) => `${n} more ${n === 1 ? 'page' : 'pages'} and the Dawnstone may be set back.`,
  codexFirst: (f) => `First set back on night ${f.night}${f.name ? ` by ${f.name}` : ''}.`,
  // The once-only hint (src/data/hints.js), when every page is known below the town.
  hint: 'You know every page of the Codex. Lift the Dawnstone and you may set it back: a keeper’s win, worth half again.',
};
