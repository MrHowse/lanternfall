// City lamps and the lamp line: the numbers and the words. The engine side is
// src/lamps.js, the wiring src/packs/lamps.js. Tune here.

// Which depths have a dead city lamp (one each). Never the Warden's hall.
export const LAMP_DEPTHS = [2, 14];
// What kindling costs: lantern oil, or one flask of oil instead.
export const LAMP_OIL = 40;
export const LAMP_FLASK = 'oil';
// How many turns of coaxing it takes, and how far the rousing carries.
export const KINDLE_TURNS = 6;
export const KINDLE_ROUSE = 12;
export const KINDLE_NOISE = 12;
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
export const WARDEN_BASE_HP = 180;
export const WARDEN_PER_LAMP = 6;
export const WARDEN_MIN_HP = 102;
// With this many lamps lit, it cannot drink the hall's light.
export const STARVE_AT = 8;
// The hall keeps pools of light round its pillars: +1 radius for each this many lamps.
export const HALL_POOL_EVERY = 4;

// Emberwell's lamps glow wider: +1 radius for each this many lamps lit, up to the max.
export const TOWN_EVERY = 3;
export const TOWN_MAX = 3;
// Extra lamplighters in the square once someone has won.
export const TOWN_LAMPLIGHTERS = 2;

// The Wick Ledger's relight contract: gold per depth.
export const RELIGHT_GOLD = 30;

// The words.
export const LAMP_TEXT = {
  needOil: `It needs ${LAMP_OIL} oil from your lantern, or a flask. You have neither to spare.`,
  choiceTitle: 'A dead city lamp',
  choiceText: `Iron and cracked glass, cold for longer than anyone has been alive. It will take ${LAMP_OIL} oil, or a flask, and ${KINDLE_TURNS} turns of coaxing. Stay beside it while it catches. The light will not go unnoticed.`,
  flask: 'Pour in a flask of oil',
  flaskDesc: 'The whole flask goes in. Your lantern keeps what it has.',
  lantern: `Tip in ${LAMP_OIL} from your lantern`,
  lanternDesc: (oil) => `You have ${Math.ceil(oil)}. You will have ${Math.max(0, Math.ceil(oil - LAMP_OIL))}.`,
  paidTitle: 'A dead city lamp, full of oil',
  paidText: `Your oil is already in it. It only wants ${KINDLE_TURNS} turns of coaxing.`,
  paidOpt: 'Coax the wick',
  paidDesc: 'Stay beside it while it catches.',
  leave: 'You leave the lamp dark, for now.',
  start: 'You coax the wick. It takes time to catch.',
  rouse: 'The glass rings as you work. Somewhere in the dark, things lift their heads.',
  keep: 'You go back to coaxing the wick.',
  coax: ['The wick smokes.', 'A bead of flame, then nothing. Then a bead.', 'The glass fogs and clears.', 'The flame takes hold of one side.', 'Nearly.'],
  cancel: 'You step away and the wick gutters out. Your oil stays in the lamp: come back and coax it again.',
  lit: 'The lamp catches. For the first time in a long time, this street has light.',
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
  postText: (gold) => `Every lamp you have lit below is on the line. Hold on to the post and pay the lamplighters' fare: ${LINE_COST} gold a depth. You have ${gold} gold.`,
  postLeave: 'You let go of the post.',
  poor: (cost) => `The fare is ${cost} gold. You don't have it.`,
  ride: 'The line drops you down through the dark in a rush of warm air, and sets you down beside the lamp.',
  bark: (name) => `A voice in the square: “They say a lamp's burning down on ${name} again.”`,
};

// Lore of Ruin entries the lamps teach (src/lore.js).
export const LAMP_LORE = [
  { id: 'lamp-lit', name: 'The city lamps', text: `Every street of the old city had a lamp. They were all one line, fed from one cistern, and the city sank with them lit. Put oil in one and coax it for a while and it burns again: a little ring of street where wanderers do not come, a way home, and one less shadow for the Warden to drink.`, hint: 'Relight a dead city lamp.' },
  { id: 'warden-starved', name: 'A starved Warden', text: `The Hollow Warden lives on the dark the city left. Each lamp you light upstream is dark it cannot have: it is thinner for every one. Light eight, and when it reaches to drink the light out of its hall, there is none it can take.`, hint: 'Face the Warden with eight city lamps burning.' },
];
