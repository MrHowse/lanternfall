// Photic temperaments and habits: the numbers, words and new creatures.
// The behaviour lives in src/photic.js; the wiring in src/packs/photic.js.
// Every number here is a named constant so it can be tuned in one place.
//
// A monster definition may carry:
//   photic: 'moth' | 'shy' | 'eater' | 'blind' | 'kindled'
//   habits: { eats: [ids], fears: ['fire'], hoards: ['gold', 'lantern'] }
// See MODDING.md, "Photic temperaments and habits".

// ---- moths: drawn to the brightest light they can see ----
export const MOTH_RANGE = 15;         // how far a moth looks for a light
export const MOTH_CIRCLE = 2;         // it circles at 1 to this many tiles
export const MOTH_MAX_TURNS = 4;      // the most turns it circles one light
export const MOTH_COOL = 30;          // then it attacks normally this long before it can be drawn again
export const MOTH_DMG_MULT = 1.25;     // your melee blows on a circling moth (shots and zaps are unchanged)
// ---- shy things: will not step into your light while you are at Open or brighter ----
export const SHY_PATIENCE = 10;       // turns it waits at the edge before it charges anyway
export const SHY_BLAZE_RANGE = 6;     // a Blaze this close sends it running...
export const SHY_BLAZE_FLEE = 5;      // ...for this many turns
// ---- eaters: drink light ----
export const EATER_RANGE = 14;        // how far an eater goes for a light that isn't you
export const EATER_DRAIN = 30;        // oil a turn it drinks from your set-down lantern
export const EATER_LINGER = 12;       // turns it hunches over a gutterlight before it loses interest
export const EATER_COOL = 40;         // turns before it bothers with a gutterlight again
// ---- blind hunters ----
export const BLIND_NOTICE = 5;        // how far it notices you, whatever the dial
export const BLIND_HEAR_TURNS = 10;   // turns it hunts towards a sound before giving up
// ---- kindled things: carry their own glow ----
export const KINDLED_RADIUS = 2;
export const KINDLED_DEATH_LIGHT = 1; // a kindled thing with no deathLight of its own leaves this much
// ---- timid things (flee: 1 or more): always run from you ----
export const TIMID_RANGE = 8;
// ---- magpies and your lantern ----
export const MAGPIE_STEAL = 0.4;      // chance a turn, next to your set-down lantern, out of your sight
export const MAGPIE_SPEED = 140;
export const MAGPIE_CARRY_TURNS = 200;// it drops it somewhere far after this long
export const MAGPIE_DROP_FAR = 15;    // ...at least this far from you
export const MAGPIE_GOLD_RANGE = 6;   // how far a magpie spots loose coins
// ---- habits ----
export const PREY_RANGE = 8;          // how far a hunter goes for its prey instead of you
export const FEED_TURNS = 3;          // turns it spends feeding after a kill
export const GRUDGE_TURNS = 5;        // turns a monster fights whatever hurt it
export const RALLY_RANGE = 9;         // a unique's kin this close drop their grudges
export const FIRE_FEAR = 'fire';
export const FIRE_FEAR_RANGE = 3;   // fire this close makes a monster that fears it pick its own steps
export const FIRE_ROUTE_MAX = 600;  // cells a hunter that fears fire searches for a way round it to you
export const FEARS_FIRE_TEXT = 'Fears fire: will not step onto or beside burning ground or a brazier.';
// ---- the Lampless Abbess ----
export const ABBESS_RANGE = 4;        // within this many tiles of her...
export const ABBESS_CAP = 2;          // ...your light reaches no further than this
export const VEIL_LEVELS = 3;         // her veil: +1 armour for every this many levels
export const VEIL_SHY_REACH = 2;      // shy things lose you beyond this many tiles

// The small sign for each temperament, shown in the monster info, and its colour.
export const PHOTIC_ICON = {
  moth: ['ʬ', '#f0e0b0', 'moth'],
  shy: ['◡', '#9aa0c8', 'shy'],
  eater: ['ɷ', '#ffd27a', 'light-eater'],
  blind: ['♪', '#c8a090', 'blind'],
  kindled: ['♦', '#bff0ff', 'kindled'],
};
// The Habits line: one plain sentence a temperament.
export const PHOTIC_TEXT = {
  moth: 'Drawn to bright light. Easier to hit hard in melee while it circles.',
  shy: 'Shuns the light. Waits at its edge.',
  eater: 'Eats light.',
  blind: 'Blind. Hunts by sound.',
  kindled: 'Glows.',
};

// What a monster is doing, when a habit has it busy (the info panel's state).
// Short, for the 'In sight' list (the name column needs the room).
export const STATE_TEXT = {
  circling: 'circling',
  waiting: 'waiting',
  feeding: 'feeding',
  drinking: 'drinking',
  listening: 'listening',
  fire: 'wary of fire',
  carrying: 'has your lantern',
  fleeing: 'keeping away',
  fighting: 'fighting',
};
// The full phrase for the hover tooltip, keyed by the short one.
export const STATE_LONG = {
  circling: 'circling the light',
  waiting: 'waiting past your light',
  drinking: 'drinking light',
  listening: 'following a sound',
  'wary of fire': 'keeping clear of the fire',
  'has your lantern': 'running off with your lantern',
};

// ---- new monsters ----
export const PHOTIC_MONSTERS = [
  { id: 'tallowmoth', name: 'tallow moth', glyph: 'ϵ', colour: '#f0e0b0', hp: 4, atk: '1d2', acc: 60, dodge: 40, armour: 0, speed: 140, xp: 2, depth: [2, 8], freq: 5, pack: [3, 5], sleep: 0.2,
    photic: 'moth', noLoot: true,
    desc: 'Soft, fat moths the colour of candle wax. They want your light more than they want you, which is a mercy until it isn’t.' },
  { id: 'candlegrub', name: 'candlegrub', glyph: 'c', colour: '#d8c8a0', aura: '#d8c8a0', hp: 14, atk: '1d4', acc: 55, dodge: 5, armour: 1, speed: 70, xp: 7, depth: [4, 10], freq: 3,
    photic: 'eater', drainOil: 40,
    desc: 'A pale grub as long as your arm, its gut glowing with the last thing it ate. Usually somebody’s light.' },
  { id: 'gaunt', name: 'lightless gaunt', glyph: 'Γ', colour: '#7a7a9a', hp: 26, atk: '3d5', acc: 75, dodge: 25, armour: 0, speed: 110, xp: 20, depth: [6, 13], freq: 3,
    photic: 'shy', shadow: true, sleep: 0.4,
    desc: 'Tall, thin and patient. It never enters the light. It does not need to; you will leave it eventually.' },
  { id: 'glimmerkin', name: 'glimmerkin', glyph: 'k', colour: '#bff0ff', hp: 6, atk: '1d2', acc: 50, dodge: 35, armour: 0, speed: 130, xp: 4, depth: [1, 5], freq: 3,
    photic: 'kindled', flee: 1.0, sleep: 0.5, noLoot: true,
    drops: { items: ['oil'], chance: 0.6 },
    desc: 'A small bright thing that wants nothing to do with you. Catch it and it leaves a little light behind. Rude, but useful.' },
  { id: 'deafogre', name: 'lamp-deaf ogre', glyph: 'O', colour: '#8a9a7a', hp: 55, atk: '2d9', acc: 60, dodge: 5, armour: 3, speed: 95, xp: 28, depth: [9, 14], freq: 2,
    photic: 'blind', sleep: 0.8,
    desc: 'An ogre whose eyes rotted out generations ago. It does not care how bright you are. It cares how loud.' },
  { id: 'abbess', name: 'the Lampless Abbess', glyph: 'A', colour: '#a8a0c8', aura: '#5a5080', hp: 70, atk: '2d7', acc: 80, dodge: 20, armour: 2, speed: 100, xp: 90, depth: [11, 13], freq: 0, unique: true, sleep: 0.3,
    photic: 'shy', antiLight: true, noDazzle: true,
    escort: [{ id: 'gaunt', n: [1, 2] }],
    carries: 'abbess_veil',
    omen: 'Your flame ducks low for a moment, as if something on this level has disapproved of it.',
    arrive: 'A woman in grey, her face hidden. Your lantern shrinks from her as if ashamed.',
    dies: 'folds down into her grey robes, and your lantern stands up straight again',
    desc: 'The last abbess of a house that put out its lamps on purpose. Within four tiles of her your light reaches no further than two. She waits at its edge with the patience of someone who has prayed in the dark for a very long time.' },
];

// ---- her relic ----
export const PHOTIC_ITEMS = [
  { id: 'abbess_veil', kind: 'charm', value: 650, relic: true, name: 'Abbess’s Veil', glyph: '=', colour: '#a8a0c8', depth: [11, 15], freq: 0, veil: true,
    found: 'Grey gauze, cool as a cellar. Your lantern seems to lean away from it.',
    desc: 'While no lantern of yours burns, in your hand or on the floor, you gain +1 armour for every 3 levels you have, and shy things will not hunt you beyond 2 tiles.' },
];

// Messages.
export const PHOTIC_MSG = {
  mothCircle: (n) => `${n} starts circling the light.`,
  mothDone: (n) => `${n} tires of the light and turns on you.`,
  shyEdge: (n) => `${n} stops at the edge of your light.`,
  shyEdgeUnseen: 'Something stops just past the edge of your light.',
  shyPatience: (n) => `${n} loses patience.`,
  shyBlaze: (n) => `${n} recoils from the blaze.`,
  eaterMoss: 'The moss dims where it passed.',
  eaterDrinks: (n) => `${n} drinks from your lantern.`,
  eaterDrinksUnseen: 'Somewhere over there, something is drinking your lantern.',
  eaterGutter: (n) => `${n} hunches over the gutterlight, drinking.`,
  eaterLamp: (n) => `${n} hunches over the old lamp, drinking.`,
  heard: (n) => `${n} turns its blind face towards the sound.`,
  steal: 'A soot magpie snatches up your lantern and makes off with it. The light bobs away into the dark.',
  dropFar: 'Somewhere far off, something drops your lantern with a clatter.',
  dropDead: 'Your lantern drops from the magpie’s claws and rolls to a stop, still lit.',
  dropDeadDark: 'Your lantern drops from the magpie’s claws and rolls to a stop.',
  goldGrab: (n) => `${n} snatches up the coins.`,
  nest: 'The magpie’s hoard spills out where it fell.',
  grudge: (a, b) => `${a} turns on ${b}.`,
  preyHunt: (a, b) => `${a} goes for ${b} instead.`,
  feeding: (n) => `${n} settles down to feed.`,
  fireBalk: (n) => `${n} balks at the fire.`,
  abbessDim: 'Your light shrinks back from the woman in grey.',
};
