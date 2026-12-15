// Echoes of the last night, and the Codex (roadmap group 9). The engine is
// src/echoes.js, the wiring src/packs/echoes.js; the UI is src/ui-codex.js.
//
// An echo is a pale shimmer left on a level: only your own light shows it, and
// only when that light reaches ECHO.sight tiles or more (Open or Blaze; Wick
// with a good lens). Step into it and it plays a short scene: a figure walks a
// few tiles and the scene ends in one of three ways:
//   cache    what they hid is still there (ECHO.cache)
//   warning  they step round danger: the traps near the end are shown, or, with
//            none, they look towards the strongest thing on the level
//   page     they drop a page of the Codex (the next one of this district's
//            chapter you have not found; nothing new once you have them all)
// When your Line of the Flame has fallen delvers, a scene names one of them.
//
// The Codex is the city's history by district: CODEX, three pages a district,
// kept in the Chronicle (chron.codex = { pageId: night }). Read it at the
// Drowned Archive in Emberwell (town plot 7) or in the Chronicle's Codex tab.
// A district's whole chapter marks the stairs down on its first depth when you
// arrive there (not in today's descent or a walked road, which everyone plays
// alike).
//
// A page's `id` is what the Chronicle keeps: never change one that has shipped.

export const ECHO = {
  depth: [1, 14],       // where echoes are left (not town, not the Warden's hall)
  chance: 0.55,         // the chance a level has one
  sight: 4,             // your light must reach this far to show it
  fromStart: 6,         // tiles, at least, from where you arrive
  walk: [3, 7],         // how many tiles the figure walks
  ends: { cache: 0.4, warning: 0.25, page: 0.35 },
  warnRadius: 8,        // traps this close to where the scene ends are shown
  // What a cache holds: one or two of these (item id, weight, quantity).
  cache: [['p_heal', 3, 1], ['oil', 4, 1], ['s_map', 1, 1], ['s_teleport', 1, 1], ['tinder', 2, 2], ['p_clarity', 1, 1]],
  cacheCount: [1, 2],
  colour: '#cfe4ff',    // the shimmer and the figure
  glyph: '@',
};

// The scenes, three for each district. {who} is a fallen delver of your line
// ("a delver" when there is none), {Who} the same with a capital letter.
export const ECHO_SCENES = {
  cellarways: [
    '{Who} backs between the casks, lantern shuttered, listening for something in the dark.',
    '{Who} wades the flooded row, holding a lantern high above the black water.',
    '{Who} counts the vaults under their breath, as if one of them were missing.',
  ],
  chandlers: [
    '{Who} slips down the lane with a stolen candle cupped in both hands.',
    '{Who} stops at a shut door, knocks twice, and waits for an answer that does not come.',
    '{Who} runs, bent low, past a window where something with a torch is watching.',
  ],
  bellwater: [
    '{Who} poles a punt that is not there along a canal that is.',
    '{Who} stands at the water’s edge, reading names off the bridge stones.',
    '{Who} turns at the sound of a bell under the water, and goes towards it.',
  ],
  wickworks: [
    '{Who} edges along the foundry floor, counting the beats between the vents.',
    '{Who} warms both hands at a kiln that has been burning for an age.',
    '{Who} carries a lamp too hot to hold, wrapped in their coat.',
  ],
  nave: [
    '{Who} walks the aisle with their head bowed, as if the choir could see them.',
    '{Who} presses an ear to the glass, and smiles at what they hear.',
    '{Who} lights a candle in the pale light, and shields it from the singing.',
  ],
  rootward: [
    '{Who} climbs through the roots, cutting nothing, touching nothing.',
    '{Who} sits against a root wall to rest, and listens to it grow.',
    '{Who} follows a lantern-glow in the roots that is not their own.',
  ],
};

export const ECHO_TEXT = {
  seen: 'A pale shimmer hangs in your light: an echo of the last night.',
  start: 'The air goes cold and bright. The city remembers.',
  delver: 'a delver',
  ends: {
    cache: 'They kneel, tuck something away, and fade. It is still there.',
    warning: 'They step wide round something on the floor, look back at you, and fade.',
    warningLooks: (what, way) => `They stop and stare ${way}, towards ${what}, and fade.`,
    page: 'A page slips from their coat. It does not fade with them.',
    pageKnown: 'A page slips from their coat, and fades with them. You have read it already.',
  },
  traps: (n) => (n === 1 ? 'You see where the trap is now.' : `You see where ${n} traps are now.`),
  pageFound: (title) => `A page of the Codex: “${title}”. The Drowned Archive in Emberwell will keep it.`,
  chapterDone: (name) => `That is the whole of ${name}’s chapter. From now on its first stairs down are on your map when you arrive.`,
  stairsKnown: (name) => `You know ${name} from the Codex: the stairs down are on your map.`,
  tooltip: 'An echo of the last night. Step into it to watch what it remembers.',
  // With no fallen delver in your line yet (a new player's first descent), the
  // echo is older than anyone you know (Playability P10).
  seenOld: 'A pale shimmer hangs in your light: an echo of a night long before yours.',
  tooltipOld: 'An echo of a night long before yours. Step into it to watch what it remembers.',
  // The Night card.
  nightPage: (title) => `The Drowned Archive files a new page: “${title}”.`,
  nightChapter: (name) => `The Drowned Archive has the whole of ${name}’s chapter now.`,
};

// Directions, for the warning that looks towards something.
export const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

// The Codex: { id, district, title, text }, three to a district, in order.
export const CODEX = [
  { id: 'cellarways-1', district: 'cellarways', title: 'The Pantry of Emberwell',
    text: 'Before the fall, the Cellarways fed the city: wine in the deep vaults, roots and salt fish in the shallow ones. The vintners kept a lamp lit in every vault, because a cellar without a light was a cellar with rats.' },
  { id: 'cellarways-2', district: 'cellarways', title: 'The First Water',
    text: 'When the ground opened, the cisterns cracked first, and the cellars took the water. The vintners went down to save the casks and came up with the news that the dark was not empty.' },
  { id: 'cellarways-3', district: 'cellarways', title: 'Who Ate the Pantry',
    text: 'The rats came first, then the leeches, then the magpies, who wanted only what shone. They have been eating Emberwell’s last supper for an age, and they have not finished it.' },
  { id: 'chandlers-1', district: 'chandlers', title: 'The Ward of Candles',
    text: 'Every candle in the old city was dipped in the Chandlers’ Ward. The lanes were narrow so the tallow carts could not be robbed, and the doors were heavy so the heat stayed in.' },
  { id: 'chandlers-2', district: 'chandlers', title: 'The Goblins’ Inheritance',
    text: 'The goblins did not drive the chandlers out. They found the ward empty and the candles still in their racks, and decided that light, like any treasure, should be kept, not spent.' },
  { id: 'chandlers-3', district: 'chandlers', title: 'Grease in the Gutters',
    text: 'The tallow that runs in the lanes is the chandlers’ last stock, melted when the ground opened. It still burns. The goblins carry torches through it anyway, which tells you most of what you need to know about goblins.' },
  { id: 'bellwater-1', district: 'bellwater', title: 'The Canal Quarter',
    text: 'Bellwater was the city’s best address: houses on the canals, a bell on every bridge. You rang the bridge you wanted, and a punt came for you.' },
  { id: 'bellwater-2', district: 'bellwater', title: 'Where the Water Goes',
    text: 'The canals still run, though there is no river at either end. The punt-folk who stayed say the water goes down to the Warden and comes back up again, a little colder each time.' },
  { id: 'bellwater-3', district: 'bellwater', title: 'The Drowned Bells',
    text: 'The bells fell with their bridges, and lie on the canal beds still. When the water stirs they ring, very softly. Nobody under Bellwater has ever needed a punt since. Nobody has needed anything.' },
  { id: 'wickworks-1', district: 'wickworks', title: 'The Lamp Foundry',
    text: 'Every lamp on the old city’s single line was cast in the Wickworks, in one long hall, by people who were proud that none of them had ever gone out.' },
  { id: 'wickworks-2', district: 'wickworks', title: 'The Kilns Were Never Banked',
    text: 'The foundry hands were told to bank the kilns and run. They ran. Nobody banked the kilns, and the kilns have been burning on nothing ever since, which should not be possible and is.' },
  { id: 'wickworks-3', district: 'wickworks', title: 'The Bellows Keep Time',
    text: 'The vents blast on a beat because the foundry was built to a beat: the hammer-men worked to it, and the bellows kept it for them. The hammer-men are gone. The bellows have not been told.' },
  { id: 'nave-1', district: 'nave', title: 'A Cathedral for the Stone',
    text: 'The Glass Nave was built to hold the Dawnstone’s light, every wall a window so that none of it was wasted. On a clear day, the old books say, it threw no shadows at all.' },
  { id: 'nave-2', district: 'nave', title: 'The Sealed Doors',
    text: 'When the ground opened, the choir barred the doors from inside, so that the stone would not hear the city falling. They sang until their candles ran out. The glass remembers the singing better than the singers did.' },
  { id: 'nave-3', district: 'nave', title: 'What the Glass Keeps',
    text: 'Glass holds light the way a cellar holds cold. The Nave is still giving back the last of the Dawnstone’s daylight, a little every night. When it runs out, the choir will finally stop.' },
  { id: 'rootward-1', district: 'rootward', title: 'The Gardens Under the Square',
    text: 'Rootward was the city’s gardens, terraced under the great square and lit by mirrors. The roots you climb through were orchards once, and somebody’s pride.' },
  { id: 'rootward-2', district: 'rootward', title: 'Roots Like Hands',
    text: 'The trees kept growing in the dark, reaching for a light that was no longer above them. They found the Dawnstone’s glow instead, below, and have been reaching down ever since.' },
  { id: 'rootward-3', district: 'rootward', title: 'Holding the Stones',
    text: 'If the roots let go, the Warden’s hall would fill with the city above it. If they keep holding, they will crack it open in another age or two. The gardeners would have called that a good harvest.' },
];

export const CODEX_TEXT = {
  name: 'The Codex',
  tabName: 'Codex',
  intro: 'The city’s history, one district at a time, dropped by the echoes of the last night. A whole chapter marks the stairs down on that district’s first depth when you arrive.',
  unread: '???',
  done: 'Chapter complete: its first stairs down are on your map when you arrive.',
  left: (n) => `${n} ${n === 1 ? 'page' : 'pages'} still to find.`,
  count: (n, of) => `${n} of ${of} pages found.`,
  none: 'No pages yet. Echoes show only in a light of Open or brighter.',
  thisRun: 'found this descent',
};

// The Drowned Archive (town plot 7): a shop definition with `codex: true`.
export const ARCHIVE = {
  id: 'archive', name: 'The Drowned Archive', keeper: 'Archivist Tamsin Reed', plot: 7, yields: true, glyph: '≡', colour: '#9fc4e8', codex: true,
  enter: 'You step into the Drowned Archive, out of the lamp light and into the damp.',
  greet: 'Shelves of swollen books, and one dry table under a lamp. Tamsin Reed looks up. "Pages come in from below, now and then. I keep them flat."',
  sells: () => false, stock: 0, services: [],
};
