// The Wickworks (depths 9-10): the lamp foundry. Numbers for the map
// (src/gen/wickworks.js) and for what the foundry still does (src/works.js):
// bellows that blast flame up through the floor grates on a beat you can read,
// and lamp kilns whose oil troughs fill your lantern once each.
//
// The map: one long foundry hall across the level, with workshops packed along
// both sides, a casting floor off it (a kept room: landmarks such as the Great
// Kiln and the Bellows Gallery have room there, and no special room is carved
// over it), stretches where the floor has fallen into a chasm with iron
// catwalks across, lines of bellows vents across the hall, baffles (wall stubs
// from alternate sides) that break up its sight lines, and lamp kilns in its
// walls.

export const WORKS = {
  hall: { h: [7, 9], margin: [2, 4] }, // the hall's inside height, and how far its ends stay from the map's edge
  pillars: 6, // a pillar every this many tiles along both sides of the hall (0: none)
  // Baffles: wall stubs across the hall, every [lo, hi] tiles, alternately from
  // the top and the bottom wall, each leaving a gap of `gap` rows open, so the
  // hall zigzags and no row sees the whole length of it. Between two baffles, a
  // 2x2 block of pillars mid-hall with chance `block`. every[0] 0: none
  // (--tune WORKS.baffle.every.0=0).
  baffle: { every: [8, 12], gap: 3, block: 0.5 },
  chasms: [1, 2], // stretches of hall fallen into a chasm
  chasmLen: [6, 9], // how long each stretch is
  catwalks: [1, 2], // catwalks across each stretch (one tile wide, a row apart at least)
  runs: [2, 4], // lines of bellows vents across the hall
  period: [7, 10], // turns from one blast of a line to its next
  warn: 2, // turns the grates glow (and the bellows wheeze) before a blast
  blast: { dice: '3d6', burning: 3 }, // what a blast does to whatever stands on its grates
  kilns: [2, 4], // lamp kilns set into the hall's walls
  kilnOil: 190, // oil a kiln's trough holds (once each); oilGain charms count. The sweep (B6): was 150
  kilnLight: 2, // the glow round a kiln (cells lit at generation)
  shop: { w: [5, 9], h: [3, 6] }, // the workshops along the hall
  shopGap: 0.15, // chance a stretch of wall has no workshop behind it (solid rock)
  innerDoors: 0.45, // chance two neighbouring workshops get a door between them
  openDoor: 0.3, // chance a doorway has no door left in it
  casting: { w: 19, h: 10 }, // the casting floor's open floor (the Bellows Gallery is 15x6, the Great Kiln 11x8)
  rubble: 0.25, // chance a workshop has fallen brick (themes multiply it)
  tries: 20,
};

// What the log says. {name} is the monster's name.
export const WORKS_WORDS = {
  firstDraw: 'The grates in the floor begin to glow, and somewhere below the bellows wheeze in a breath. Get off the vents.',
  firstBlast: 'Flame roars up through the bellows vents, the whole width of the hall, and sinks again. It will come again, on the same beat.',
  hitYou: 'The bellows blast catches you!',
  hitMon: 'The bellows blast catches {name}.',
  warnStep: 'That vent is about to blast. Move into it again to step on anyway.',
  noRest: 'The grate under you will blast in {n} turn{s}. Step off it to rest.',
  warnWait: 'The grate under you is about to blast. Wait again to stay on it anyway.',
  waitVent: 'You wait for the vents ahead to blast before going on.',
  kiln: 'You fill your lantern from the kiln’s oil trough. It is warm, and smells of the foundry.',
  kilnFull: 'Your lantern is already full. The kiln’s oil can wait.',
  kilnCold: 'The trough is dry. You drew this kiln’s oil already.',
  kilnNoLantern: 'You have no lantern in hand to fill.',
};
