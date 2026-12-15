// City lamps and the lamp line: the numbers and the words. The engine side is
// src/lamps.js, the wiring src/packs/lamps.js. Tune here.

// Which depths have a dead city lamp (one each). Never the Warden's hall.
export const LAMP_DEPTHS = [2, 14];
// What kindling costs: lantern oil, or one flask of oil instead.
export const LAMP_OIL = 40;
export const LAMP_FLASK = 'oil';
// Kindling: the dead wick takes its flame from your lantern. Each turn beside
// it adds heat by the dial (Shuttered holds what it has, Wick 1, Open 2,
// Blaze 3), or KINDLE_HAND when your lantern can't feed it (set down, dry, none).
// At KINDLE_HEAT it catches. The first turn of work rouses the street.
export const KINDLE_HEAT = 6;
export const KINDLE_FEED = [0, 1, 2, 3];
export const KINDLE_HAND = 1;
export const KINDLE_ROUSE = 12;
export const KINDLE_NOISE = 12;
// While it takes, the lamp glows a little: this many tiles of light per heat.
export const KINDLE_GLOW = 1;
// First light: the moment it catches, everything hostile in its ring that the
// lamp can see takes FIRST_LIGHT_DICE + FIRST_LIGHT_PER_DEPTH x depth (things of
// the dark, x FIRST_LIGHT_DARK) and loses FIRST_LIGHT_DAZE turns, reeling.
export const FIRST_LIGHT_DICE = '2d6';
export const FIRST_LIGHT_PER_DEPTH = 1;
export const FIRST_LIGHT_DARK = 2;
export const FIRST_LIGHT_DAZE = 2;
// A lit lamp's light: radius in tiles. No wanderer turns up inside it.
export const LAMP_RADIUS = 6;
// Placement: the least number of open tiles round the lamp.
export const LAMP_MIN_OPEN = 5;

// The lamp line: gold per depth to ride it down from Emberwell. Home is free,
// but you hold the post this many turns first (a scroll of recall takes 15-25),
// and it will not take you with something at your back.
export const LINE_COST = 10;
export const RIDE_TURNS = 3;

// Starving the Warden: max health = base - per lamp x lamps lit, never under min.
export const WARDEN_BASE_HP = 230; // 270 until the variety sweep's balance pass (item 7), 300 until r5's Wickworks (see roadmap.md)
export const WARDEN_PER_LAMP = 6;
export const WARDEN_MIN_HP = 170; // 200 until the variety sweep's balance pass, 222 until r5's Wickworks
// With this many lamps lit, it cannot drink the hall's light.
export const STARVE_AT = 8;
// The hall keeps pools of light round its pillars: +1 radius for each this many lamps.
export const HALL_POOL_EVERY = 4;

// Emberwell's lamps glow wider: +1 radius for each this many lamps lit, up to the max.
export const TOWN_EVERY = 3;
export const TOWN_MAX = 3;
// Extra lamplighters in the square once someone has won (not in today's descent or on a walked road).
export const TOWN_LAMPLIGHTERS = 2;

// The Wick Ledger's relight contract: gold per depth.
export const RELIGHT_GOLD = 30;

// The Relit City register (roadmap group 8): Emberwell's lamplighters write
// down every lamp anyone has ever relit, in the Chronicle (chron.flags.lamps,
// see src/lamps.js). Display and story only: nothing in a run reads it for power.
// How many names each lamp's entry keeps beside the first one (the ones with the
// fewest relights drop off first).
export const REGISTER_NAMES = 8;
export const REGISTER_TEXT = {
  // The Night card, once a night: lamps relit for the first time ever.
  firstOne: (depth) => `The lamp at depth ${depth} burns for the first time since the city went dark. The lamplighters write your name in the register.`,
  firstMany: (depths) => `${depths.length} lamps burn for the first time since the city went dark (depths ${depths.join(', ')}). The lamplighters write your name in the register.`,
  // The night the last of them is relit for the first time.
  all: (n) => `Every one of the city's ${n} lamps has now burned again, at least once. The lamplighters ring the square's bell for it.`,
  // In the log, just after a lamp catches (from the register as it stood when the night began).
  before: (n, first, night) => `The lamplighters' register knows this lamp: relit on ${n === 1 ? 'one night' : `${n} nights`} before, first by ${first} on night ${night}.`,
  never: 'No one in the lamplighters\' register has lit this one before you.',
};

// The words.
export const LAMP_TEXT = {
  needOil: `It needs ${LAMP_OIL} oil from your lantern, or a flask. You have neither to spare.`,
  choiceTitle: 'A dead city lamp',
  choiceText: `Iron and cracked glass, cold for longer than anyone has been alive. It will take ${LAMP_OIL} oil, or a flask, and then the flame from your own lantern: the brighter you burn, the sooner it catches, and shuttered, it holds. The work will not go unnoticed. Whatever is in the street when it catches gets its first light full in the face.`,
  flask: 'Pour in a flask of oil',
  flaskDesc: 'The whole flask goes in. Your lantern keeps what it has.',
  lantern: `Tip in ${LAMP_OIL} from your lantern`,
  lanternDesc: (oil) => `You have ${Math.ceil(oil)}. You will have ${Math.max(0, Math.ceil(oil - LAMP_OIL))}.`,
  paidTitle: 'A dead city lamp, full of oil',
  paidText: 'Your oil is already in it. It only wants your flame: stay beside it while it catches.',
  paidOpt: 'Coax the wick',
  paidDesc: 'Stay beside it while it catches.',
  leave: 'You leave the lamp dark, for now.',
  start: 'You hold your lantern to the wick. It drinks from your flame.',
  startHand: 'Your lantern is not feeding it, so you coax the wick by hand. It will be slow.',
  rouse: 'The glass rings as you work. Somewhere in the dark, things lift their heads.',
  keep: 'You go back to coaxing the wick.',
  // Said as the heat climbs past each sixth of the way (the last one never: it catches).
  coax: ['The wick smokes.', 'A bead of flame, then nothing. Then a bead.', 'The glass fogs and clears.', 'The flame takes hold of one side.', 'Nearly. One more breath of flame and it goes.'],
  lastBreath: 'One more breath of flame and it catches. Wait (.) to let it go, or shutter (f) and hold it for company.',
  lastBreathHand: 'One more breath and it catches. By hand there is no holding it back: wait (.) when you are ready to let it go.',
  hold: 'Shuttered, the wick holds what heat it has. Open the lantern when you want it to catch.',
  hand: 'Your lantern is not feeding it, so you coax it by hand. Slowly.',
  cancel: 'You step away and the wick gutters out. Your oil stays in the lamp, but the heat is gone: come back and coax it again.',
  lit: 'The lamp catches. For the first time in a long time, this street has light.',
  // reel: things you can see that reel; steady: things you can see that it
  // cannot dazzle (the blind, the Abbess) and that live through it; fall: things
  // you can see that it kills; unseen: ones it caught round a corner.
  firstLight: (reel, unseen = 0, steady = 0, fall = 0) => {
    const things = (n) => (n === 1 ? 'the thing standing in it' : `the ${n} things standing in it`);
    let s = 'It catches all at once. Its first light floods the street';
    if (reel && fall) s += `, and of ${things(reel + fall)}, ${reel} ${reel === 1 ? 'reels' : 'reel'} and ${fall} ${fall === 1 ? 'falls where it stands' : 'fall where they stand'}`;
    else if (reel) s += `, and ${things(reel)} ${reel === 1 ? 'reels' : 'reel'}`;
    else if (fall) s += `, and ${things(fall)} ${fall === 1 ? 'falls where it stands' : 'fall where they stand'}`;
    s += '.';
    if (steady) s += ` ${reel || fall ? (steady === 1 ? 'Another' : `${steady} more`) : (steady === 1 ? 'The thing standing in it' : `The ${steady} things standing in it`)} only ${steady === 1 ? 'feels' : 'feel'} the heat.`;
    if (unseen) s += ` Out of your sight, ${unseen === 1 ? 'something yelps' : 'more than one thing yelps'}.`;
    return s;
  },
  bell: 'Far above, a bell in Emberwell rings once.',
  litDesc: 'A city lamp, burning again. Press g beside it to ride the line home.',
  homeTitle: 'The lamp line',
  homeText: `The lamp hums with the warmth of every other lamp on the line. Hold on to the post for ${RIDE_TURNS} turns and it will carry you home to Emberwell, free. It will not go with anything hunting you.`,
  homeOpt: 'Ride the line home',
  homeDesc: 'Up to Emberwell’s square, in a rush of warm air. You can ride back down from any lamp post, for a fare.',
  homeLeave: 'You let go of the post.',
  rideStart: `You take hold of the post. The line hums, gathering itself: hold on for ${RIDE_TURNS} turns.`,
  rideBusy: (name) => `Not with ${name} at your back. The line wants both your hands.`,
  rideHold: ['The post warms under your hands.', 'The hum climbs into your teeth.'],
  rideCancel: 'You let go of the post, and the hum dies away.',
  home: 'You hold on to the post. The line pulls you up through the dark in a rush of warm air, and sets you down in Emberwell.',
  postNone: 'The lamp post hums faintly. If a city lamp were burning somewhere below, you could ride the line down to it.',
  postTitle: 'Ride the lamp line',
  postText: (gold) => `Every lamp you have lit below is on the line, and every kept lamp no deeper than you have been. Hold on to the post and pay the lamplighters' fare: ${LINE_COST} gold a depth. You have ${gold} gold.`,
  postLeave: 'You let go of the post.',
  poor: (cost) => `The fare is ${cost} gold. You don't have it.`,
  ride: 'The line drops you down through the dark in a rush of warm air, and sets you down beside the lamp.',
  bark: (name) => `A voice in the square: “They say a lamp's burning down on ${name} again.”`,
};

// Lore of Ruin entries the lamps teach (src/lore.js).
export const LAMP_LORE = [
  { id: 'lamp-lit', name: 'The city lamps', text: `Every street of the old city had a lamp. They were all one line, fed from one cistern, and the city sank with them lit. Put oil in one and coax it for a while and it burns again: a little ring of street where wanderers do not come, a way home, and one less shadow for the Warden to drink.`, hint: 'Relight a dead city lamp.' },
  { id: 'first-light', name: 'First light', text: `A city lamp catches all at once, and its first light is the worst thing the street has seen in years. Whatever stands in the ring when it goes reels, and things made of the dark come off worst. Shutter your lantern and the wick holds its heat: you choose the moment.`, hint: 'Let a lamp catch with something hunting you inside its ring.' },
  { id: 'warden-starved', name: 'A starved Warden', text: `The Hollow Warden lives on the dark the city left. Each lamp you light upstream is dark it cannot have: it is thinner for every one. Light eight, and when it reaches to drink the light out of its hall, there is none it can take.`, hint: 'Face the Warden with eight city lamps burning.' },
];
