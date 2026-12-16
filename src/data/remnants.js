// The Remnants (Long game II, roadmap group 9, item 4): three peoples who never
// left the sunken city. Each keeps one hold a descent, a dead-end room with one
// plain door on one of its district's depths (picked by seed). They are not
// hunting you. Turn your lantern down to Wick, or shut it, and walk into one to
// talk; they trade help for lantern oil, never gold. Brighter, they refuse, and
// a second bump into the same one attacks: then every one of that people on the
// level turns on you and the trade is gone for good.
//
// The engine is src/remnants.js, the pack src/packs/remnants.js. Plain data
// here: the numbers (REMNANT, on --tune), the peoples and their offers
// (REMNANT_PEOPLES), the three monsters, the tallow bomb and every word.
//
// An offer: { id, name, desc, price, stock, do, item?, n?, ok? }
//   price  lantern oil (you start with 900; a flask holds 350)
//   stock  how many the hold has this descent
//   do     'item' (gives `item`, identified), 'rest' (one turn: full health,
//          poison and burning cured; refused with danger in sight), 'heal'
//          (half your health, poison cured), 'rumour' (this level's stairs
//          down, landmark and vault on your map), 'ferry' (set down beside the
//          stairs down), 'chart' (every canal, bridge and quay on your map),
//          'devotion' (n devotion, through addDevotion), 'warden' (what the
//          Warden is tonight: knowledge only)
//   ok     (optional) ok(game): false leaves the offer off the list

export const REMNANT = {
  members: [2, 3], // how many of the people keep the hold
  size: { w: [4, 6], h: [3, 5] }, // the hold's floor, before falling back to smaller
  fallback: [[4, 3], [3, 4], [3, 3]],
  neck: [1, 2], // a dug hold's passage from the door
  // Where it goes, in order: a room of the level with one door and nothing in it
  // ('room', fewest tiles changed), dug into rock ('dig'), walls raised on open
  // ground ('raise'). Each tried `attempts` times.
  ways: ['room', 'dig', 'raise'],
  attempts: 6,
  ground: ['FLOOR', 'RUBBLE', 'QUAY'], // tiles (names in T) a dug hold's door may open onto
  plain: ['FLOOR', 'RUBBLE'], // tiles a hold may take over or be raised on
  fromUmbral: 3, // never this close to umbral ground or a chasm
  sight: 8, // and out of sight of the way in this far (a fixed reach, not your lantern's: the hold stands where it stands whoever arrives)
  idleStep: 0.15, // a member's chance a turn to shift about the hold (on its own stream)
  talkDial: 1, // the brightest dial setting they will talk at (1: Wick)
};

export const REMNANT_PEOPLES = {
  tallow: {
    district: 'chandlers', monster: 'tallow_widow', name: 'the Tallow-Widows', one: 'tallow-widow',
    greet: [
      'The widows look up from their rendering pots. "Keep it low, dear. We trade for oil, not coin."',
      'A widow wipes her hands on a greasy apron. "Wick-light. Good. You may sit."',
      '"The goblins took the shops. We kept the vats." The widows wait to hear what you want.',
    ],
    found: 'A back room of the tallow works, still warm. Women in grease-black aprons stir the vats as though the city never fell.',
    offers: [
      { id: 'bomb', name: 'Tallow bomb', desc: 'A ball of hot tallow round a lit wick. Thrown, it slicks a 3x3 with grease and sets it burning.', price: 150, stock: 2, do: 'item', item: 'tallowbomb' },
      { id: 'rest', name: 'A safe rest', desc: 'Sleep by their vats for a turn: full health, poison and burns seen to.', price: 150, stock: 1, do: 'rest' },
      { id: 'rumour', name: 'Ward gossip', desc: 'Where this level’s stairs down are, and anything hidden here.', price: 40, stock: 1, do: 'rumour' },
    ],
  },
  punt: {
    district: 'bellwater', monster: 'punter', name: 'the Punt-folk', one: 'punter',
    greet: [
      'A punter leans on his pole. "That’s better. Now we can talk. What’ll it be?"',
      '"The canals go where they please. We go with them." The punt-folk eye your lantern.',
      'Wet rope, a stew pot, three flat-bottomed boats. "Oil," says the eldest. "Always oil."',
    ],
    found: 'A boathouse under the street, punts tied up in a row. The punt-folk never left; the water never let them.',
    offers: [
      { id: 'stew', name: 'Eel stew', desc: 'A bowl of something from the canal: half your health back, and poison drawn out.', price: 100, stock: 2, do: 'heal' },
      { id: 'ride', name: 'Ride the punt', desc: 'They pole you through the drains and set you down beside the stairs down.', price: 200, stock: 1, do: 'ferry' },
      { id: 'chart', name: 'Canal chart', desc: 'Every canal, bridge and quay on this level, drawn on your map.', price: 40, stock: 1, do: 'chart' },
      { id: 'rest', name: 'A safe rest', desc: 'Sleep in a moored punt for a turn: full health, poison and burns seen to.', price: 150, stock: 1, do: 'rest' },
    ],
  },
  choir: {
    district: 'nave', monster: 'chorister', name: 'the Dimmed Choir', one: 'chorister',
    greet: [
      'The choir stop mid-note. "You came dim. That is courteous. What do you need of us?"',
      '"We sealed the doors from the inside," says the cantor. "We did not say we would not trade."',
      'Candle-stubs, unlit, on every ledge. The choir hum while they wait.',
    ],
    found: 'A side chapel the choir sealed from the inside. They are still here, and still singing, very quietly.',
    offers: [
      { id: 'hymn', name: 'Hush-hymn scroll', desc: 'A lullaby the choir wrote down: a scroll of lullaby.', price: 120, stock: 1, do: 'item', item: 's_lullaby' },
      { id: 'unseen', name: 'Potion of the unseen', desc: 'What the choir drink to cross the nave: a potion of the unseen.', price: 200, stock: 1, do: 'item', item: 'p_unseen' },
      { id: 'tithe', name: 'Candle-tithe', desc: 'Light one of their candles with your oil: 2 devotion.', price: 80, stock: 1, do: 'devotion', n: 2, ok: (g) => !g.noChapel },
      { id: 'warden', name: 'What the Warden is', desc: 'They have watched the hall for an age: how strong the Warden is tonight, and what it remembers.', price: 40, stock: 1, do: 'warden' },
      { id: 'rest', name: 'A safe rest', desc: 'Sleep under their singing for a turn: full health, poison and burns seen to.', price: 150, stock: 1, do: 'rest' },
    ],
  },
};

// One monster a people: never rolled (freq 0), never on a depth of their own
// (depth 99), mid-depth stats, so turning on them costs something.
export const REMNANT_MONSTERS = [
  { id: 'tallow_widow', name: 'tallow-widow', glyph: 'w', colour: '#e0b870', hp: 22, atk: '1d6', acc: 65, dodge: 12, armour: 1, speed: 100, xp: 6,
    depth: [99, 99], freq: 0, sleep: 0, remnant: true, noLoot: true,
    desc: 'One of the chandlers’ widows, who stayed with the vats when the ward emptied. She trades for oil, and only with someone who keeps their light low.' },
  { id: 'punter', name: 'punter', glyph: 'p', colour: '#9ab0b8', hp: 30, atk: '1d8', acc: 70, dodge: 15, armour: 2, speed: 100, xp: 9,
    depth: [99, 99], freq: 0, sleep: 0, remnant: true, noLoot: true,
    desc: 'One of Bellwater’s punt-folk, who know the canals better than the canals do. They trade for oil, and only with someone who keeps their light low.' },
  { id: 'chorister', name: 'chorister', glyph: 'c', colour: '#d8d8f0', hp: 34, atk: '2d4', acc: 75, dodge: 18, armour: 2, speed: 100, xp: 12,
    depth: [99, 99], freq: 0, sleep: 0, remnant: true, noLoot: true,
    desc: 'One of the Dimmed Choir, who sealed the Nave from the inside and never came out. They trade for oil, and only with someone who keeps their light low.' },
];

// The Tallow-Widows' bomb (never found lying about: freq 0, never on a shelf).
export const TALLOW_BOMB = { burst: '2d4', burning: 3, grease: 1 }; // fire damage, burning turns, the grease square's half-width
export const TALLOW_BOMB_ITEM = {
  id: 'tallowbomb', kind: 'tool', value: 20, name: 'tallow bomb', glyph: '•', colour: '#e0b870', freq: 0, depth: [3, 15], stack: true, known: true, noShelf: true, aoe: 1, // aoe: the aim shows its 3x3
  desc: 'A ball of hot tallow round a lit wick, from the Tallow-Widows. Throw it (t): it slicks the floor round where it lands with grease and sets the lot burning.',
  use(g) { g.msg('Throw it (t) where you want the fire.', 'dim'); return false; },
  thrown(g, x, y) { g.tallowBomb(x, y); },
};

// The words.
export const REMNANT_TEXT = {
  title: (people) => people.name.replace(/^the /, 'The '),
  purse: (oil) => `You have ${oil} oil.`,
  priced: (name, price) => `${name} (${price} oil)`,
  left: (desc, n) => `${desc} ${n > 1 ? `${n} left.` : n === 1 ? 'One left.' : 'None left.'}`,
  leave: 'You nod and step back. They go back to their work.',
  // Bumping one with your lantern at Open or brighter.
  bright: (name) => `The ${name} shields their eyes and will not talk to that light. Turn it down to Wick, or shut it. Move into them again to attack.`,
  // Round ten: hemmed in by them at peace, one steps aside (src/remnants.js remnantIdle).
  makeRoom: (name) => `The ${name} steps back to let you by.`,
  stumble: (name) => `You stumble against the ${name}. They steady you, not kindly.`,
  angered: (people) => `${people.name.replace(/^the /, 'The ')} drop what they are holding. They will not trade with you again.`,
  spare: (lower, name) => `${lower} The ${name} has done nothing to deserve that.`,
  gone: 'They have gone back to their work.',
  soldOut: 'They have none left to give.',
  poor: (price, oil) => `They want ${price} oil; you have ${Math.floor(oil)}.`,
  bought: (name, price) => `You pour ${price} oil into their lamp: ${name}.`,
  noNeed: 'You have no need of that now.',
  noCanal: 'There is no canal, bridge or quay on this level for them to chart.',
  danger: 'Not with danger in sight: they will not let you sleep with that out there.',
  dangerTrade: 'Not with danger in sight: they will not open the door to you with that out there.',
  packFull: 'Your pack is full.',
  restDone: 'You sleep a little, safe among them, and wake mended.',
  stew: 'The stew is hot and tastes of the canal. You feel better.',
  ferry: 'They pole you through dark water and set you down near the stairs down.',
  noFerry: 'There is nowhere near the stairs to set you down.',
  chart: 'They chalk the canals on your map with a wet finger.',
  rumours: [
    'The widows know every stair in the ward. They mark yours.',
    'Gossip over the vats: where the way down is, and what else hides on this level.',
    '"Down’s that way, dear," and a greasy finger on your map.',
  ],
  tithe: 'the choir’s candle',
  warden: (hp, who) => `"The Warden stands at ${hp} tonight," the cantor says. ${who.length ? `"It remembers ${who.join(', ')}."` : '"It remembers nobody."'}`,
  // Teaching.
  hint: 'Those people are not hunting you. Turn your lantern down to Wick (or shut it) and walk into one to talk. They take oil, not gold.',
  hintBright: 'They will not talk to a bright lantern. Turn it down to Wick ([) or shut it (f) first; walking into one again attacks.',
  lore: 'The people who never left will talk to you, but only with your flame turned down to a wick, or out.',
};
