// The districts: the fifteen depths below Emberwell are one sunken city, and
// these are its quarters, top to bottom, in a fixed order. Every run walks the
// same city; only the street names change (they come from the run's seed).
//
// Fields (all plain data; see MODDING.md, "Districts"):
//   id, name          the district's id and its name on the arrival card
//   depths: [lo, hi]  which depths belong to it (together they cover 1..15)
//   ambience          the sound bed's key (src/data/sounds.js)
//   palette           { floor, wall, tint, moss? }: floor and wall colours are
//                     blended half and half into the map's own colours; tint is
//                     a wash over the whole screen; moss recolours moss light
//   gen               id of a level generator in reg.generators, or null for the
//                     usual rooms and corridors
//   cavesChance       chance a level here is natural caves instead
//   hazard            optional: 'tallow' lays grease on each level's first arrival
//                     and lets `tallow` monsters' torches light it (src/surfaces.js)
//   ecology           { monsterId: multiplier } on how often a monster turns up
//                     (only inside the monster's own depth range; a test checks
//                     every entry can actually fire)
//   conditions        theme ids (src/data/rooms.js) this district favours
//   lore              the line on the arrival card and in the log
//   names             { words, places } for the seeded street names, or absent
//                     for a single fixed name (`fixedName`, and optionally
//                     `cardTitle` for the card's small caps)

// Every street name may carry one of these in front, about half the time.
export const NAME_PREFIXES = ['Upper', 'Lower', 'Old', 'Far', 'Near'];
export const PREFIX_CHANCE = 0.45;
// A short word and one of these places run together into one word
// ('Brine' + 'way' = 'Brineway'); everything else stays two words ('Tallow Yard').
export const JOINING_PLACES = ['way', 'gate', 'hold', 'yard', 'works', 'run', 'reach', 'row'];
export const JOIN_MAX_WORD = 5;

export const DISTRICTS = [
  {
    id: 'cellarways', name: 'The Cellarways', depths: [1, 2], ambience: 'drip',
    palette: { floor: '#5a4a3a', wall: '#3a2e26', tint: 'rgba(120,90,60,0.10)', moss: '#7fbf9a' },
    gen: 'cellarways', cavesChance: 0.25,
    ecology: { rat: 2, leech: 2, magpie: 1.5, bat: 1.2 },
    conditions: ['flooded'],
    lore: 'Wine vaults and root cellars under Emberwell. The city’s pantry, once. Something has been at the pantry.',
    names: { words: ['Cask', 'Barrel', 'Vintner’s', 'Brine', 'Root'], places: ['row', 'vault', 'cellar', 'steps', 'hold'] },
  },
  {
    id: 'chandlers', name: 'The Chandlers’ Ward', depths: [3, 5], ambience: 'tallow',
    palette: { floor: '#6a5a40', wall: '#40352a', tint: 'rgba(200,150,60,0.10)' },
    gen: 'chandlers', cavesChance: 0.1, // src/gen/chandlers.js (it honours cavesChance itself)
    hazard: 'tallow', // grease patches and goblins' tallow torches (src/surfaces.js, GREASE in src/data/surfaces.js)
    ecology: { goblin: 2, slinger: 1.6, hexer: 1.4, lampback: 1.5, snuffer: 1.5 },
    conditions: ['ruined'],
    lore: 'Narrow streets of tallow works. The goblins moved in after the people moved out, and kept the candles.',
    names: { words: ['Tallow', 'Wick', 'Rush', 'Snuff', 'Taper'], places: ['lane', 'yard', 'street', 'close', 'market'] },
  },
  {
    id: 'bellwater', name: 'Bellwater', depths: [6, 8], ambience: 'canal',
    palette: { floor: '#3e5560', wall: '#26353d', tint: 'rgba(60,120,160,0.12)' },
    gen: 'bellwater', cavesChance: 0,
    ecology: { shambler: 3, crab: 3, bloat: 2, jelly: 2, goblin: 0.3 },
    conditions: ['flooded'],
    lore: 'The canals still run. Nobody knows where to.',
    names: { words: ['Brine', 'Lock', 'Tide', 'Ferry', 'Toll'], places: ['way', 'steps', 'reach', 'gate', 'quay'] },
  },
  {
    id: 'wickworks', name: 'The Wickworks', depths: [9, 10], ambience: 'forge',
    palette: { floor: '#5e3f30', wall: '#3a2620', tint: 'rgba(255,110,40,0.10)' },
    gen: 'wickworks', cavesChance: 0.1,
    ecology: { wisp: 2.5, adder: 2, knight: 1.5, ogre: 1.2 },
    conditions: ['ruined'],
    lore: 'The lamp foundry. The kilns were never banked. Some of them are still warm.',
    names: { words: ['Kiln', 'Bellows', 'Slag', 'Anneal', 'Crucible'], places: ['floor', 'gallery', 'works', 'shop', 'run'] },
  },
  {
    id: 'nave', name: 'The Glass Nave', depths: [11, 12], ambience: 'choir',
    palette: { floor: '#4a4a5e', wall: '#2c2c3c', tint: 'rgba(180,200,255,0.10)', moss: '#e8dcb8' }, // moss: the Nave's dawn shafts (w2-waterglass)
    gen: 'nave', cavesChance: 0,
    ecology: { priest: 2, veil: 2, shade: 1.5, hush: 1.5, knight: 1.3 },
    conditions: ['ruined'],
    lore: 'A cathedral built to the Dawnstone. The choir sealed the doors from the inside.',
    names: { words: ['Chancel', 'Lantern', 'Choir', 'Vigil', 'Dawn'], places: ['aisle', 'transept', 'chapel', 'loft', 'cloister'] },
  },
  {
    id: 'rootward', name: 'Rootward', depths: [13, 14], ambience: 'roots',
    palette: { floor: '#3e4a32', wall: '#28301f', tint: 'rgba(140,200,90,0.10)' },
    gen: 'rootward', cavesChance: 0.7,
    ecology: { drake: 1.5, golem: 1.2, adder: 1.5, mimic: 1.3 },
    conditions: ['fungal'],
    lore: 'Down here the city is mostly root. It holds the stones together, or it is eating them. Possibly both.',
    names: { words: ['Taproot', 'Mould', 'Cellarage', 'Knot', 'Grub'], places: ['hollow', 'tangle', 'deep', 'bed', 'reach'] },
  },
  {
    id: 'hall', name: 'The Warden’s Hall', depths: [15, 15], ambience: 'warden',
    palette: { floor: '#4e3a40', wall: '#2e2226', tint: 'rgba(255,90,122,0.06)' },
    gen: null, cavesChance: 0,
    ecology: {},
    conditions: [],
    lore: 'The bottom of everything. Somewhere ahead, the light they buried.',
    fixedName: 'The Warden’s Hall',
    cardTitle: 'THE BOTTOM OF THE CITY', // the card's small caps, so the name isn't said twice
  },
];

// The district a depth belongs to, or null (the town, or past the bottom).
export function districtAt(depth, list = DISTRICTS) {
  return list.find((d) => depth >= d.depths[0] && depth <= d.depths[1]) || null;
}
export const districtById = (id, list = DISTRICTS) => list.find((d) => d.id === id) || null;
