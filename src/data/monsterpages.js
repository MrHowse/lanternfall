// Monster pages: what you learn about a kind of monster by meeting it, night
// after night. The engine is src/monsterpages.js; the counts live in the
// Chronicle (chron.monsters, from version 4). Each page adds only what the
// tooltip does not already show:
//   fought it once   its accuracy and dodge, and how often it hits you
//   slain three      how it fights: its wind-ups and how to step out of them
//   it killed you    what it did, and a tip for next time
// See MODDING.md, "Monster pages". A mod's monster can carry `tip: '...'` (one
// sentence) to say what this file would otherwise guess from its traits.

// How many of each it takes to turn a page.
export const PAGE_FOUGHT = 1;
export const PAGE_SLAIN = 3;
export const PAGE_KILLER = 1;

export const PAGE_TEXT = {
  // Section titles (the tooltip and the Chronicle's Monsters tab).
  fought: 'Fought',
  ways: 'How it fights',
  killer: 'It killed you',
  // Locked lines in the book: what turns the next page.
  lockFought: 'Trade blows with it to learn how well it fights.',
  lockWays: (n) => `Slay ${n} more to learn how it fights.`,
  // The Monsters tab.
  tabName: 'Monsters',
  tabIntro: 'Every kind of monster you have met, and what meeting it taught you. A page fills in as you fight them, kill them, and are killed by them.',
  unmet: '???',
  none: 'You have met nothing yet. Go down.',
  counts: (c) => `Seen in ${c.seen} ${c.seen === 1 ? 'descent' : 'descents'} · fought in ${c.fought} · slain ${c.slain} · killed you ${c.slainBy}`,
  metCount: (n, of) => `${n} of ${of} kinds met.`,
  // The Fought page.
  accuracy: (acc, dodge) => `Accuracy ${acc}, dodge ${dodge}.`,
  hitsYou: (pct) => `As you are now, it hits you ${pct}% of the time.`,
  // The How it fights page.
  noTell: 'It gives no warning before a blow: there is no wind-up to step out of.',
  tell: (t) => `${t.name}: ${t.windup <= 1 ? 'a turn' : `${t.windup} turns`} of warning, then ${t.what}.`,
  stagger: (pct) => `One blow of ${pct}% of its health or more breaks a wind-up.`,
  flees: (pct) => (pct >= 100 ? 'It runs rather than fights.' : `It runs once it is below ${pct}% of its health.`),
  // The It killed you page.
  times: (n) => (n === 1 ? 'Once.' : `${n} times.`),
  tipHead: 'Next time: ',
};

// What a wind-up does, by its shape ({r} is its reach).
export const TELL_SHAPES = {
  cone: 'a {r}-tile wedge towards you',
  line: 'a {r}-tile line towards you',
  ring: 'every tile within {r} of it',
  ringSelf: 'only itself',
  ringAt: 'every tile within {r} of where you stood',
  leap: 'a jump of up to {r} tiles at you',
};

// How to step out of a wind-up, by its shape. A tell can carry its own `dodge`
// (src/data/tells.js) to say something better.
export const TELL_DODGE = {
  cone: 'Step sideways out of the wedge.',
  line: 'Step off the line.',
  ring: 'Step back out of its reach.',
  ringAt: 'Move off the marked tiles before it closes.',
  leap: 'Stand beside it, not in front of it, or close in first.',
};

// How it killed you (the last time), by what the killing blow was.
export const HOW = {
  melee: 'It beat you down hand to hand.',
  ranged: 'It struck you from a distance.',
  poison: 'Its poison finished you.',
  burning: 'You burnt.',
  fire: 'Its fire finished you.',
  cold: 'Its cold finished you.',
  shove: 'It knocked you down and you did not get up.',
  reflected: 'Your own bolt came back at you.',
  tell: (name) => `Its ${name.toLowerCase()} caught you.`,
  other: 'It finished you.',
};

// Tips by how it killed you, then by what the monster is. The first that fits is used.
export const TIP_BY_HOW = {
  poison: 'Carry something against poison, and do not fight it hurt.',
  burning: 'Step into water to put the flames out, and do not fight it next to oil.',
  tell: 'Watch the floor: the marked tiles are where the blow lands. Be somewhere else.',
};
export const TIP_BY_TRAIT = [
  ['drainOil', 'It drinks your lantern. Carry spare oil and kill it quickly, or keep it at arm’s length.'],
  ['ranged', 'Break its line of sight round a corner and make it come to you.'],
  ['splits', 'Each hit splits it. Fight it in a corridor, and finish the halves before they spread.'],
  ['summon', 'It calls for help. Kill it first, before what it calls arrives.'],
  ['pack', 'It hunts in packs. Back into a corridor so only one can reach you.'],
  ['fast', 'It is faster than you: running seldom works. Fight it in a doorway with your health up.'],
  ['shadow', 'It hides in the dark. Light the room, or keep your back to a wall.'],
  ['regen', 'It heals. Once you start on it, do not stop.'],
  ['reflect', 'It turns bolts back. Use your blade.'],
  ['armoured', 'Its armour shrugs off small blows. A heavy weapon does better than a quick one.'],
  ['erratic', 'It moves at random. Let it come to you instead of chasing it.'],
];
export const TIP_DEFAULT = 'Meet it with your health up and a way out behind you.';
