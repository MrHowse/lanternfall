// Sister Ama's candle wall (roadmap group 8): the numbers and the words.
// The engine is src/candles.js, the wall in the Chapel is src/ui-candles.js,
// and the candles come from src/chronicle.js burnOut (chron.flags.candles).
//
// When a gutterlight burns down for good, Sister Ama writes the name on her
// list and lights a candle for it on the Chapel wall. As the wall fills, she
// opens two rites to whoever sits with her:
//   EPITAPH_AT names: hear an epitaph. Free; a story, nothing more.
//   RITE_AT names:    the rite of the chosen flame. For RITE_COST town gold,
//                     once a descent, your flame carries the memory of a death
//                     you choose from the Line of the Flame, in place of the
//                     oldest of the memories it was lit with.

export const WALL_MAX = 60; // candles on the wall (and names on Ama's list); the oldest are let go
export const EPITAPH_AT = 3; // candles on the wall before Ama will tell an epitaph
export const RITE_AT = 5; // candles on the wall before she will hold the rite of the chosen flame
export const RITE_COST = 50; // town gold, paid to the Chapel (like her other services)
export const EPITAPH_CHOICES = 9; // the newest names offered for an epitaph (number keys 1-9)
// The wall reaching these many candles is told on the Night card, once each.
export const WALL_MILESTONES = [EPITAPH_AT, RITE_AT, 12, 30, WALL_MAX];

export const CANDLE_TEXT = {
  // The shop sheet.
  wallTitle: 'The candle wall',
  wallEmpty: 'The wall behind the altar is bare stone, waiting. When a fallen delver’s lantern burns down below, Ama lights a candle here and writes the name beneath it.',
  wallCount: (n) => `${n} candle${n === 1 ? '' : 's'} for lanterns burnt down below.`,
  wallNext: (n, what) => `At ${n} candles, Ama will ${what}.`,
  epitaphWhat: 'tell you an epitaph',
  riteWhat: 'hold the rite of the chosen flame',
  // The two services.
  epitaphName: 'Hear an epitaph',
  epitaphDesc: 'Sit with Ama before the wall, and she tells you about one of the names on it. Free. It takes no time.',
  riteName: 'The rite of the chosen flame',
  riteDesc: `Ama lifts your lantern to the wall and asks which of the fallen it should remember. Pick a death from the Line of the Flame: your flame carries its memory in place of the oldest one it was lit with. Once a descent; walking away gives your gold back.`,
  // The choices.
  epitaphTitle: 'The candle wall',
  epitaphText: 'Ama sits beside you on the bench. "Which one?"',
  beforeWall: 'From before the wall.',
  epitaphLeave: 'You sit a while in the candlelight, and say nothing.',
  riteTitle: 'The rite of the chosen flame',
  riteText: 'Ama holds your lantern up to the wall, and its flame leans towards one candle, then another. "Whose memory will you carry down tonight?"',
  riteLeave: 'Ama lowers your lantern and presses your coins back into your hand. "Another time, then."',
  // The option's title is the name alone (a narrow card wraps 'night 6' onto a
  // line of its own); the night opens its description (riteWhen).
  riteOption: (rec) => `${rec.name}`,
  riteWhen: (rec) => (rec.night != null ? `Fell on night ${rec.night}.` : ''),
  riteGain: (names) => `Carry: ${names}.`,
  riteLose: (names) => `Let go: ${names}.`,
  riteDone: (from, mem) => `Ama touches your wick to ${from}'s candle. Your flame bends, and remembers: ${mem}.`,
  riteSpent: 'Ama shakes her head. "One rite a descent. The flame cannot carry more than that."',
  // What the flame let go of, after riteDone.
  letGo: (names) => `It lets go of: ${names}.`,
  // The epitaph, when the candle keeps its words (see EPITAPHS for when it does not).
  epitaphKnown: (name, w) => `Ama touches the candle for ${name}. "${w.first} went down on night ${w.night} and came to rest in ${w.place}${w.by ? `, taken by ${w.by}` : ''}.${w.last ? ` The last the lantern heard: ${w.last}` : ''}"`,
  // The milestones on the Night card.
  milestone: {
    [EPITAPH_AT]: 'Sister Ama lights a third candle on the Chapel wall. She will tell their stories now, to anyone who sits with her.',
    [RITE_AT]: 'Five candles burn on the Chapel wall. Sister Ama will hold the rite of the chosen flame: for gold, your lantern may remember whichever of the fallen you choose.',
    12: 'Twelve candles on the Chapel wall. Ama has had to start a second row.',
    30: 'Thirty candles on the Chapel wall. On quiet nights the Chapel is brighter than the square.',
    [WALL_MAX]: 'The Chapel wall is full: sixty candles. From now on, when Ama lights a new one, she lets the oldest burn out.',
  },
};

// What Ama says for a candle whose words were never kept (names from before
// the wall, or from a list a mod filled in). Picked by the name, so the same
// name always gets the same words. `f` is the first name.
export const EPITAPHS = [
  (f) => `${f} went down with a full lantern and a light step. Neither came back up. The flame did, in the end, by a longer road.`,
  (f) => `${f} lit this candle's wick themselves, once, for somebody else. I keep it for them now.`,
  (f) => `${f} never could pass a dark doorway without looking in. Emberwell is full of people like that. It has to be.`,
  (f) => `${f} owed Wenna for two flasks of oil. She has written it off. She says it was the best oil she ever sold.`,
  (f) => `${f} sang on the stairs going down, badly, so the dark would know someone was coming. It knew.`,
  (f) => `${f}'s lantern burnt four nights below for whoever came after. That is the most any of us can ask.`,
  (f) => `${f} asked me once whether the Last Candle ever goes out. I said not while someone is watching it. So I watch.`,
  (f) => `${f} came to me afraid and left less so. That is all the Chapel is for.`,
];
// One more line, after the epitaph proper, by the same pick.
export const AMA_AFTER = [
  'She trims the wick, and it stands up straight.',
  'The candle flickers once, as if it heard.',
  'She is quiet for a while after that.',
  'The Last Candle on the altar does not move at all.',
];
