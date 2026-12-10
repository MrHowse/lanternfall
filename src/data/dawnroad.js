// The Dawn Road home (roadmap group 7): the numbers and the words. The engine
// side is src/dawnroad.js, the wiring src/packs/dawnroad.js. Tune here.
//
// Lift the Dawnstone and the choice offers THE DAWN ROAD as well as END HERE.
// The descent is already won when you lift the stone, so the road is pure
// upside: die on the way and the night still counts as an ordinary win. Climb
// every depth back to Emberwell and it is a dawn win, worth DAWN.scoreMult
// times the score.
//
// The rules of the road (the plan file was not in the repository, so the
// details below were decided when the road was built; see roadmap.md, group 7):
//   - The stone's light replaces your lantern's: radius DAWN.light, always lit,
//     burning no oil. The dial and the shutter do nothing, you cannot set the
//     lantern down, and everything awake picks you out from DAWN.notice tiles.
//   - Every depth wakes and hunts: on each arrival, every monster on the level
//     (not a mimic still pretending, not townsfolk, not a peaceful thing) wakes
//     and comes for you.
//   - Hollows follow you: things of the Warden's dark climb the stairs after
//     you. On each arrival, the hollows still alive on the level you left come
//     after you (going down as well as up), with DAWN.hollowsPerDepth new ones
//     (DAWN.hollowsFirst when you set out) and one more for every
//     DAWN.hollowsEvery depths climbed (a depth counts once, the first time you
//     reach it going up), DAWN.hollowMax at most, one a turn from
//     DAWN.hollowDelay turns after you arrive, out of the stairs you came by.
//   - Relit lamps are refuges: no hollow will step into a lit city lamp's ring,
//     or climb out inside one (it climbs out at the nearest free tile outside the
//     ring); one caught inside when the lamp is lit is pushed out. Hollows held
//     off at the edge do not stop a rest (r); one right beside you does.
//     Water does not hide the stone's light, and a hushwraith cannot snuff it.
//     The stone's light burns no oil, but Flash and Lance still spend the
//     lantern's oil, as they always do.
//   - No shortcuts: the lamp line will not carry the stone, a scroll of recall
//     cannot lift it (the scroll is spent), and the floor will not let it fall
//     (umbral ground, Saint Ivo's Steps and collapsing floors all hold).
//     A teleport still works, but only lands on ordinary ground: never in an
//     umbral room, whose lit arch would never open for the unshuttered stone.
// Tuned (group 7) so that about 1 in 3 who take the road reach town: the --dawn
// bot (node tools/sim.mjs 1000 --calling all --dawn) got home 43 of 94 (46%)
// with hollows at hp 30, and 32 of 94 (34%) at hp 31. See roadmap.md, group 7
// balance guard.
export const DAWN = {
  light: 9, // radius of the stone's light, in tiles
  notice: 22, // how far off anything awake picks you out (Blaze's range)
  scoreMult: 2, // a dawn win's score: this times the ordinary score
  hollowsFirst: 1, // hollows that come after you when you set out from where the stone lay
  hollowsPerDepth: 1, // new hollows that come up after you on each depth
  hollowsEvery: 2, // ...and one more for every this many depths already climbed (0: never more)
  track: 1, // 1: whatever hunts you on the road never loses you (its target is where you are, every turn)
  hollowMax: 8, // the most following you at once
  hollowDelay: 4, // turns after you arrive before the first one climbs out
  riseReach: 12, // when the stairs lie in a lit lamp's ring: how far off (tiles) a hollow looks for a spot outside it
  wardenHp: 20, // health a Warden that remembers the stone carried home gains
};

// The hollow: a thing of the Warden's dark that follows the stone. Never
// placed by a level (freq 0); only the road brings them (src/dawnroad.js).
export const HOLLOW = {
  id: 'hollow', name: 'hollow', glyph: 'Y', colour: '#ff8aa0', aura: '#ff5a7a',
  hp: 31, atk: '2d7', acc: 78, dodge: 15, armour: 1, speed: 120, xp: 6,
  depth: [99, 99], freq: 0, sleep: 0, umbral: true, noLoot: true, hollow: true,
  traits: ['follows the Dawnstone', 'will not enter a lit lamp\'s ring'],
  desc: 'A shape the Warden\'s dark left behind, the colour of the hall. It wants the stone back. It climbs the stairs after you, every depth, and it will not step into the ring of a relit city lamp.',
};

// The Dawnstone's choice: the road's option (api.addEnding in the pack).
export const ROAD_ENDING = {
  id: 'road', name: 'The Dawn Road',
  desc: `Carry it home, up every depth to Emberwell. The night is already won: fall on the way and it still counts. Reach the square and it is a dawn win, worth double. The stone burns at ${DAWN.light} and cannot be shuttered, every depth wakes and hunts you, hollows climb the stairs after you, and only a relit lamp keeps them off.`,
};

export const ROAD_TEXT = {
  start: 'You turn for home with the stone in both hands. Its light will not be shuttered. Far below, something that was the Warden\'s stirs, and starts to follow.',
  wake: (place) => `${place} wakes to the stone's light. Everything here knows where you are.`,
  hollowSeen: 'A hollow climbs out of the stairs behind you.',
  hollowHeard: 'Somewhere behind you, something climbs the stairs.',
  follow: (n, up = true) => (n === 1 ? `A hollow follows you ${up ? 'up' : 'down'}.` : `${n} hollows follow you.`),
  refuge: 'The hollows stop at the edge of the lamplight. They will not come in. You can rest here (r) while they wait.',
  shrink: 'A hollow shrinks out of the lamplight.',
  snuff: (who) => `${who} lays a cold hand over the stone. Its light does not even flicker.`,
  dial: 'The stone burns as it will: the dial and the shutter do nothing while you carry it. (Your lantern\'s wick still answers Flash and Lance, on its oil.)',
  setDown: 'You need both hands for the stone.',
  line: 'The lamp line will not carry the stone. It has to be walked.',
  recall: 'The scroll hums, and the hum slides off the stone. It will not be lifted. The scroll is spent.',
  floor: 'The floor gives way, but the stone holds you up.',
  home: 'You climb out into Emberwell with the Dawnstone, and the sky over the square goes grey, then gold. For the first time in an age, it is morning.',
  fell: (place) => `You fall on the road home, in ${place}. The stone rolls from your hands, still burning. The night was won when you lifted it.`,
};

// The Lore of Ruin entries the road makes findable (api.addLore in the pack).
export const ROAD_LORE = [
  { id: 'dawn-road', name: 'The Dawn Road', text: 'Carry the Dawnstone back up all fifteen depths and Emberwell sees its first morning in an age. Nothing down there sleeps while you do it.',
    hint: 'Lift the stone and take the long way home.' },
  { id: 'refuge', name: 'Refuge', text: 'The things that follow the stone are made of the Warden\'s dark, and a relit city lamp is the one place they will not go. Rest in its ring while they wait at the edge.',
    hint: 'On the road home, stand in a relit lamp\'s ring while something follows you.' },
];

// Chronicle: the Warden's memory of a dawn win. It is not a calling, so it
// sits in chron.wardenMemory under this id (see src/data/warden-memory.js).
export const DAWN_MEMORY = '@dawn';
