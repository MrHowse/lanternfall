// Landmarks: hand-drawn set pieces, one district at a time (src/landmarks.js
// stamps them; src/packs/landmarks.js registers these with api.addLandmark).
//
// A landmark is a little ASCII drawing plus a legend:
//   { id, name, district, depth: [min, max] (optional), chance,
//     map: [strings, all the same width],
//     legend: { char: 'TILE_NAME' | { tile, prop, item, monster, asleep, lit, zone, lair } },
//     found: 'the line shown the first time you see it',
//     interact: { char: (game, x, y, lm) => true if it took your turn },
//     props: { id: { glyph, colour, name, desc } } (optional, props of its own),
//     tick(game, lm)  (optional, every turn you are on the level),
//     arrive(game, lm) (optional, the first time the level is entered) }
// Chars every map can use without a legend entry are in STANDARD below.
// Numbers you might want to tune are named here, not buried in the code.

// ---------- numbers ----------
export const LANDMARK_TRIES = 30;        // random spots tried before giving up on a level
export const TUNNEL_MAX = 14;            // how far a doorway may dig to find the rest of the level
export const BARREL_BLAST = { r: 2, dice: '3d6', slick: 2 }; // radius, damage, oil slick half-width (5x5)
export const BRAZIER_LIGHT = 3;
export const BRAZIER_SPILL = { len: 3, dice: '1d6', burning: 3 };
export const KILN_LIGHT = 2;
export const LAIR_BAND = 4;             // a unique's escort within this many tiles follows it home
export const KILN_POURS = 1;            // pours the Great Kiln gives a run before it cools
export const CHANDELIER = { dice: '4d6', noise: 8 };
export const BUCKET_LOADS = 3;           // items the well bucket hauls up, once per run
export const BUCKET_PAGE = 7;            // pack items the bucket lists at a time (number keys stop at 9)
export const CASK_VINEGAR = 3;           // turns confused by the vinegar
export const BELL_TURNS = 30;            // how long everything on the level comes to look
export const BELL_RADIUS = 40;           // a bell carries across the whole level
export const LOCK_DRAIN_TURNS = 300;
export const LOCK_BED_ITEMS = [2, 4];
export const GALLERY_BLAST = { dice: '3d6', burning: 4 };
export const WINDOW_TURNS = 3;
export const THRONE_HOLD = 10;
export const CISTERN_TURNS = 200;
export const IVO_DROP = { depths: 2, dice: '1d6' };

// ---------- the standard legend ----------
// Plain tile names (keys of T in src/tiles.js), or a legend object.
export const STANDARD = {
  '#': 'WALL', '.': 'FLOOR', '+': 'DOOR', '~': 'WATER', '≈': 'CANAL', '=': 'BRIDGE', '_': 'QUAY',
  '▒': 'GLASS', ':': 'RUBBLE', 'I': 'PILLAR', '"': 'FUNGUS', '*': { tile: 'FLOOR', lit: true },
  '0': 'BARREL', 'ш': 'BRAZIER', '⌐': 'LEVER', '¥': 'CHANDELIER_FLOOR', 'Θ': 'CASK', '░': 'CHASM',
  ' ': null, // leave whatever is there
};

// ---------- props: things drawn over a tile, with their own name and words ----------
// glyph and colour are what the renderer draws on top; name/desc feed the tooltip.
export const PROPS = {
  bucket: { glyph: 'U', colour: '#c8a878', name: 'well bucket', desc: 'A bucket on a rope that goes up and up into the dark. Walk into it, or press g beside it, to load it. It will make one trip.' },
  winch: { glyph: '╤', colour: '#8a7a68', name: 'well winch', desc: 'An old winch, worn smooth. The rope runs up out of sight.' },
  cask: { glyph: 'Θ', colour: '#c08040', name: 'the Vintner’s Last Cask', desc: 'A great cask with a tap still in it. The last thing the Vintner laid down. Walk into it to draw a cup.' },
  counter: { glyph: '═', colour: '#8a6a44', name: 'trading counter', desc: 'A counter scarred by a thousand bargains. Somebody carved “NO CREDIT” into it, twice.' },
  step: { glyph: '≡', colour: '#9a8a78', name: 'worn steps', desc: 'Saint Ivo’s Steps, hollowed by pilgrims. They go down further than they should.' },
  bell: { glyph: 'Ω', colour: '#d8b860', name: 'drowned bell', desc: 'A great bronze bell, sunk to its lip and green with age. Walk into it to ring it. Everything on this level will hear.' },
  gate: { glyph: '║', colour: '#7a8a90', name: 'lock gate', desc: 'A lock gate, swollen shut. Lock-gate Three, says the plate, unhelpfully.' },
  kilnwall: { glyph: '▓', colour: '#8a3a22', name: 'the Great Kiln', desc: 'Brick, baked by its own fire for longer than anyone has been alive.' },
  kiln: { glyph: '◙', colour: '#ff8a3a', name: 'kiln mouth', desc: 'The mouth of the Great Kiln, still roaring. Feed it two weapons and it pours back one, once. Walk into it, or press g beside it.' },
  vent: { glyph: '≋', colour: '#c86a3a', name: 'bellows vent', desc: 'A grate in the floor, black with old fire. The whole gallery is lined with them.' },
  pane: { glyph: '▒', colour: '#e8c070', name: 'the Window of First Dawn', desc: 'Coloured glass, thick as a hand, lit from somewhere behind. Stand in its light a while.' },
  rail: { glyph: '┬', colour: '#9a8a70', name: 'loft rail', desc: 'A choir loft’s rail, and below it a long drop.' },
  throne: { glyph: '╥', colour: '#9ac070', name: 'the Root Throne', desc: 'A chair grown, not made. Sit in it (g) and it will mend you. It will also want you to stay.' },
  root: { glyph: '§', colour: '#6a8a40', name: 'roots', desc: 'Roots as thick as your arm, and patient.' },
  sluice: { glyph: '⌐', colour: '#a0b0c0', name: 'sluice lever', desc: 'A sluice lever. One way the water goes into the cistern; the other, out of it.' },
};

// Window panes: a few colours, picked by position, so the window reads as stained glass.
export const PANE_COLOURS = ['#e8c070', '#c05050', '#5080c0', '#60a070', '#c080c0', '#f0e0a0'];

const hereName = (g) => (g.placeName ? g.placeName(g.s.depth) : `depth ${g.s.depth}`);

// ---------- the twelve ----------
export const LANDMARKS = [
  // ===== The Cellarways =====
  {
    id: 'well_shaft', name: 'The Well-shaft of Emberwell', district: 'cellarways', chance: 0.5,
    map: [
      '  #######  ',
      ' ##**w**## ',
      '##**~~~**##',
      '#**~~U~~**#',
      '##**~~~**##',
      ' ##**.**## ',
      '  ###+###  ',
    ],
    legend: { U: { tile: 'PILLAR', prop: 'bucket', lit: true }, w: { tile: 'PILLAR', prop: 'winch', lit: true }, '~': { tile: 'WATER', lit: true } },
    found: 'A round shaft opens above you. Far, far up there is a speck of warm light: the lamps of Emberwell. A bucket hangs on a rope, waiting.',
    interact: { U: (g, x, y, lm) => g.lmBucket(lm), w: (g, x, y, lm) => g.lmBucket(lm) },
  },
  {
    id: 'last_cask', name: 'The Vintner’s Last Cask', district: 'cellarways', chance: 0.35,
    map: [
      '###########',
      '#0.0...0.0#',
      '#.........#',
      '#0..ccc..0#',
      '#.........#',
      '#0.0...0.0#',
      '#####+#####',
    ],
    legend: { c: { tile: 'CASK', prop: 'cask' } },
    found: 'A vault of oil barrels stands guard round one great cask. Someone chalked on it: NOT YET.',
    interact: { c: (g, x, y, lm) => g.lmCask(lm) },
  },

  // ===== The Chandlers' Ward =====
  {
    id: 'tallow_exchange', name: 'The Tallow Exchange', district: 'chandlers', chance: 0.4,
    map: [
      '###############',
      '#.ш.........ш.#',
      '#..0.......0..#',
      '#...--...--...#',
      '+......G......+',
      '#...--...--...#',
      '#..0..g.g..0..#',
      '#.ш.........ш.#',
      '#######+#######',
    ],
    legend: {
      '-': { tile: 'PILLAR', prop: 'counter' },
      g: { tile: 'FLOOR', monster: 'goblin', asleep: true },
      G: { tile: 'FLOOR', lair: true },
    },
    found: 'The Tallow Exchange: the old trading floor, braziers still lit, counters still standing. Whoever trades here now prices in teeth.',
    // Grisk Lampjaw keeps his court here if he is on this level.
    arrive: (g, lm) => g.lmLair(lm, 'grisk'),
  },
  {
    id: 'ivo_steps', name: 'Saint Ivo’s Steps', district: 'chandlers', chance: 0.3,
    map: [
      '##########',
      '+..ssss..#',
      '##..ssss.#',
      '###:.sss.#',
      '####..ss.#',
      '#####..s.#',
      '##░░░░░..#',
      '##########',
    ],
    legend: { s: { tile: 'FLOOR', prop: 'step' }, '░': { tile: 'CHASM', zone: 'drop' } },
    found: 'Saint Ivo’s Steps go down, and down, and then stop being steps. At the foot, nothing at all. Pilgrims used to take them the long way.',
  },

  // ===== Bellwater =====
  {
    id: 'drowned_belfry', name: 'The Drowned Belfry', district: 'bellwater', chance: 0.35,
    map: [
      '#############',
      '#~~~~~~~~~~~#',
      '#~≈≈≈≈≈≈≈≈≈~#',
      '#~≈≈:::::≈≈~#',
      '+~==:IbI:≈≈~+',
      '#~≈≈::G::≈≈~#',
      '#~≈≈≈≈≈≈≈≈≈~#',
      '#~~~~~~~~~~~#',
      '######+######',
    ],
    legend: { b: { tile: 'PILLAR', prop: 'bell' }, G: { tile: 'RUBBLE', lair: true } },
    found: 'A bell tower that sank to its waist and kept going. The bell is still up there on its island, just clear of the water. It would ring, if you asked it.',
    interact: { b: (g, x, y, lm) => g.lmBell(lm, x, y) },
    // Old Tollan's home, when he is on this level.
    arrive: (g, lm) => g.lmLair(lm, 'tollan'),
  },
  {
    id: 'lock_gate', name: 'Lock-gate Three', district: 'bellwater', chance: 0.35,
    map: [
      '#######⌐#######',
      '+_____________+',
      '#≈≈≈|≈≈≈≈≈|≈≈≈#',
      '#≈≈≈≈ccccc≈≈≈≈#',
      '#≈≈≈≈ccccc≈≈≈≈#',
      '#≈≈≈|≈≈≈≈≈|≈≈≈#',
      '#_____________#',
      '#######+#######',
    ],
    legend: { '|': { tile: 'PILLAR', prop: 'gate' }, c: { tile: 'CANAL', zone: 'lock' } },
    found: 'Lock-gate Three. The chamber is still full, the lever still on the quay. Whatever sank in there has been waiting a long time to be found.',
    interact: { '⌐': (g, x, y, lm) => g.lmDrain(lm) },
    tick: (g, lm) => g.lmDrainTick(lm),
  },

  // ===== The Wickworks =====
  {
    id: 'great_kiln', name: 'The Great Kiln', district: 'wickworks', chance: 0.4,
    map: [
      '###########',
      '#:..ш.ш..:#',
      '#.........#',
      '#..kkkkk..#',
      '#..kkKkk..#',
      '#.........#',
      '#0.......0#',
      '#####+#####',
    ],
    legend: { k: { tile: 'PILLAR', prop: 'kilnwall' }, K: { tile: 'PILLAR', prop: 'kiln', light: 2 } },
    found: 'The Great Kiln squats in the middle of the room, roaring to itself. Nobody feeds it. It does not seem to need feeding.',
    interact: { K: (g, x, y, lm) => g.lmKiln(lm) },
  },
  {
    id: 'bellows_gallery', name: 'The Bellows Gallery', district: 'wickworks', chance: 0.3,
    map: [
      '###############',
      '##ш#ш#ш#ш#ш####',
      '+.vvvvvvvvvvv.#',
      '#⌐vvvvvvvvvvv.+',
      '##ш#ш#ш#ш#ш####',
      '###############',
    ],
    legend: { v: { tile: 'FLOOR', prop: 'vent', zone: 'blast' } },
    found: 'A long gallery lined with braziers and floor grates, and a lever by the door marked, in a careful hand, DO NOT.',
    interact: { '⌐': (g, x, y, lm) => g.lmBellows(lm) },
  },

  // ===== The Glass Nave =====
  {
    id: 'first_dawn', name: 'The Window of First Dawn', district: 'nave', chance: 0.4,
    map: [
      '#############',
      '#ppppppppppp#',
      '#***********#',
      '#***********#',
      '#..I.....I..#',
      '#...........#',
      '######+######',
    ],
    legend: { p: { tile: 'GLASS', prop: 'pane' }, '*': { tile: 'FLOOR', lit: true, zone: 'dawn' } },
    found: 'A wall of coloured glass, lit from behind by something that is not quite the sun. The floor in front of it is warm.',
    tick: (g, lm) => g.lmWindowTick(lm),
  },
  {
    id: 'choir_loft', name: 'The Choir Loft', district: 'nave', chance: 0.3,
    map: [
      '###############',
      '#....r.......##',
      '#....r........#',
      '#....r...k....+',
      '#....r........#',
      '#s####.......##',
      '#.............#',
      '#######+#######',
    ],
    legend: {
      r: { tile: 'CHASM', prop: 'rail' },
      k: { tile: 'CHANDELIER_FLOOR', monster: 'knight', asleep: true },
      s: { tile: 'FLOOR', prop: 'step' },
    },
    found: 'A choir loft looks out over the nave, reached by one narrow stair. Below, under a great iron chandelier, something in armour has gone to sleep.',
  },

  // ===== Rootward =====
  {
    id: 'root_throne', name: 'The Root Throne', district: 'rootward', chance: 0.4,
    map: [
      '  #########  ',
      ' ##""rrr""## ',
      '##""rr.rr""##',
      '#"""r.t.r"""#',
      '#"""....."""#',
      '##""".:."""##',
      ' ####.+.#### ',
    ],
    legend: { r: { tile: 'PILLAR', prop: 'root' }, t: { tile: 'FLOOR', prop: 'throne' } },
    found: 'Roots have grown into the shape of a chair, and the chair into the shape of a throne. It looks comfortable. That is the worrying part.',
    interact: { t: (g, x, y, lm) => g.lmThrone(lm, x, y) },
    tick: (g, lm) => g.lmThroneTick(lm),
  },
  {
    id: 'old_cistern', name: 'The Old Cistern', district: 'rootward', chance: 0.3,
    map: [
      '###############',
      '#pppppp#ffffff#',
      '#pppppp+ffffff#',
      '#pppppp#ffffff+',
      '#pppppp#ffffff#',
      '###⌐####ffffff#',
      '+.............#',
      '###############',
    ],
    legend: { p: { tile: 'WATER', zone: 'pool' }, f: { tile: 'FLOOR', zone: 'room' }, '⌐': { tile: 'LEVER', prop: 'sluice' } },
    found: 'An old cistern, brim full, roots drinking at its edge. A sluice lever stands by the wall. The room next door is dry, for now.',
    interact: { '⌐': (g, x, y, lm) => g.lmSluice(lm) },
    tick: (g, lm) => g.lmSluiceTick(lm),
  },
];

// Words the handlers use, kept together so they are easy to find and change.
export const WORDS = {
  bucketDone: 'The rope hangs slack. The bucket has made its one trip.',
  bucketSent: 'The rope creaks. Somewhere far above, your things arrive in your lodging, a little damp.',
  bucketEmpty: 'You have nothing to send up.',
  vinegar: 'It has turned. So, briefly, have you.',
  caskDry: 'The tap coughs. The cask is dry.',
  caskGood: (name) => `You draw a cup. It is not wine any more: it is ${name}.`,
  bell: 'You ring the bell. The note goes out across the water and keeps going. Everything on this level heard that.',
  bellHum: 'The bell is still humming. Give it a moment.',
  drain: 'You heave on the lever. Somewhere a gate groans open, and the lock chamber drains in a long, sucking roar.',
  drainBusy: 'The lever will not move. The chamber is still draining, or still filling.',
  refill: 'Water pours back into Lock-gate Three.',
  kilnNone: 'The kiln wants two weapons: the one in your hand and one more from your pack.',
  kiln: 'The kiln takes both and gives back one. It is warmer than it should be.',
  kilnCold: 'The kiln has cooled. It gave you what it had.',
  kilnRelic: 'The kiln will not take that. Some things are not for melting.',
  bellows: 'You throw the lever. The bellows draw one enormous breath, and the gallery fills with fire.',
  bellowsSpent: 'The lever is stuck fast. The bellows have had their one breath.',
  windowStand: 'The light from the window warms your face.',
  window: 'For a heartbeat the whole place is lit as it was meant to be.',
  throne: 'You sit. The roots close round you, gentle and certain. You feel whole again. You also cannot move.',
  throneGone: 'The throne has nothing left for you. The roots look at you sidelong.',
  throneFree: 'The roots let you go, reluctantly.',
  sluiceIn: 'You pull the sluice. The cistern empties into the room next door with a great cold rush.',
  sluiceOut: 'You push the sluice back. The water drains out of the room and back into the cistern.',
  sluiceBack: 'The sluice gate drifts shut, and the water goes back where it came from.',
  ivo: 'You take Saint Ivo’s Steps the quick way.',
  chandelier: 'The chandelier comes down with a sound like the end of the world.',
  barrel: 'The barrel goes up with a roar.',
  barrelUnseen: 'Somewhere out of sight a barrel goes up with a roar.',
  barrelsUnseen: 'Out of sight, {n} barrels go up one after another.',
  shove: 'You shove the barrel. It sloshes along.',
  shoveStuck: 'The barrel will not go that way.',
  brazierRock: 'The brazier rocks on its feet. Push it again and it goes over.',
  brazierTip: 'The brazier goes over with a crash, and burning coals skitter across the floor.',
  brazierWedged: 'The brazier is wedged in. It will not go over.',
  lever: 'The lever moves. Somewhere, nothing happens.',
  hereName,
};

// Lore of Ruin entries for what landmarks teach you. The handlers call
// game.discover?.(id) with these ids; the landmarks pack adds them with api.addLore.
export const LANDMARK_LORE = [
  { id: 'chandelier', name: 'Chandeliers', text: 'A chandelier hangs by one tired chain. Anything thrown through it is the last straw for the chain, and for whatever stands below.',
    hint: 'Oil barrels do not like fire. Nobody near them does either.' },
  { id: 'barrel', name: 'Oil barrels', text: 'A barrel of lamp oil goes up at the first touch of fire, and takes its neighbours with it.',
    hint: 'Some kilns in the Wickworks are older than the city, and still hungry.' },
  { id: 'kiln', name: 'The Great Kiln', text: 'Feed the Great Kiln two blades and it pours back one, better than either, but only once a descent.',
    hint: 'A bell under water still carries.' },
  { id: 'bell', name: 'The drowned bell', text: 'Ring the Drowned Belfry and everything on the level comes to see who did it. Be somewhere else.',
    hint: 'There is a window in the Nave that remembers the first morning.' },
  { id: 'first_dawn', name: 'First Dawn', text: 'Stand in the light of the Window of First Dawn and, for a heartbeat, you can see the whole of the level.',
    hint: 'A chandelier hangs by one tired chain.' },
];
