// Terrain types. `walk`: can be stepped on. `see`: light and sight pass through.
// `trap`: the trap kind for trap tiles. Hidden traps are plain floor plus an
// entry in level.traps; the tile only turns into its trap tile once the player
// has spotted it in the light (see Game.spotTraps).
export const T = {
  WALL: 0,
  FLOOR: 1,
  DOOR: 2,
  OPEN: 3,
  STAIRS: 4,
  WATER: 5,
  RUBBLE: 6,
  PILLAR: 7,
  ALTAR: 8,
  ALTAR_USED: 9,
  SHELF: 10,
  FUNGUS: 11,
  PLATE: 12,
  WIRE: 13,
  VENT: 14,
  CRACK: 15,
  // Up-stairs, and the town at the top of the Undercroft (depth 0).
  UPSTAIRS: 16,
  PAVE: 17,
  HOUSE: 18,
  SHOP: 19,
  LAMP: 20,
  // The Cellarways (src/gen/cellarways.js).
  CELLAR_ARCH: 40,
  CASK: 41,
};

export const TILE = {
  [T.WALL]: { name: 'rock wall', walk: false, see: false, desc: 'Old stone, slick with damp.' },
  [T.FLOOR]: { name: 'floor', walk: true, see: true, desc: 'Worn flagstones.' },
  [T.DOOR]: { name: 'closed door', walk: true, see: false, desc: 'A swollen wooden door. Walk into it to open it.' },
  [T.OPEN]: { name: 'open door', walk: true, see: true, desc: 'An open doorway.' },
  [T.STAIRS]: { name: 'stairs down', walk: true, see: true, desc: 'Steps spiral further into the dark. Press > to descend.' },
  [T.WATER]: { name: 'shallow water', walk: true, see: true, desc: 'Cold, ankle-deep water. Puts out flames.' },
  [T.RUBBLE]: { name: 'rubble', walk: true, see: true, desc: 'Broken masonry from the city above.' },
  [T.PILLAR]: { name: 'pillar', walk: false, see: false, desc: 'A carved pillar holding up the dark.' },
  [T.ALTAR]: { name: 'shrine altar', walk: true, see: true, desc: 'A small altar to the old dawn, still faintly warm. Step onto it, or press g while standing on it, to kneel. It answers once.' },
  [T.ALTAR_USED]: { name: 'cold altar', walk: true, see: true, desc: 'Whatever lived in this altar has given what it had.' },
  [T.SHELF]: { name: 'bookshelf', walk: false, see: false, desc: 'Rotting shelves of the city’s records. Most of it is pulp.' },
  [T.FUNGUS]: { name: 'glowcap fungus', walk: true, see: true, desc: 'Soft, glowing caps that squash underfoot. They light the grotto.' },
  [T.PLATE]: { name: 'pressure plate', walk: true, see: true, trap: 'dart', desc: 'A loose flagstone over a spring. Step on it and darts fly from the walls. Walk into it twice to step on it anyway.' },
  [T.WIRE]: { name: 'tripwire', walk: true, see: true, trap: 'alarm', desc: 'A wire strung with old bells. Trip it and everything nearby comes looking. Walk into it twice to step on it anyway.' },
  [T.VENT]: { name: 'gas vent', walk: true, see: true, trap: 'gas', desc: 'A crack breathing sweet, dizzying fumes. Stepping on it confuses everything nearby. Walk into it twice to step on it anyway.' },
  [T.CRACK]: { name: 'cracked floor', walk: true, see: true, trap: 'collapse', desc: 'The flagstones sag over a hollow. Your weight would send you crashing down to the next depth. Walk into it twice to step on it anyway.' },
  [T.UPSTAIRS]: { name: 'stairs up', walk: true, see: true, desc: 'Worn steps climbing back towards the light. Press < to go up.' },
  [T.PAVE]: { name: 'paving', walk: true, see: true, desc: 'Swept flagstones, kept clean by people who still have somewhere to live.' },
  [T.HOUSE]: { name: 'house wall', walk: false, see: false, desc: 'Timber and patched stone, warm to the touch. Someone lives in there.' },
  [T.SHOP]: { name: 'shop door', walk: true, see: true, desc: 'A lit doorway. Step in to trade.' },
  [T.LAMP]: { name: 'lamp post', walk: false, see: true, desc: 'An iron post with a glass lamp, fed from the town’s last cistern of oil. Emberwell keeps every one of them burning.' },
  [T.CELLAR_ARCH]: { name: 'cellar arch', walk: true, see: true, glyph: '∩', colour: '#8a7258', bg: '#2a221b', bold: true, desc: 'A low brick arch. Mind your head.' },
  [T.CASK]: { name: 'great cask', walk: false, see: false, glyph: 'Θ', colour: '#9a6a3a', bg: '#2a1e14', bold: true, desc: 'A great cask, long since drunk or turned to vinegar. Either way, not for you.' },
};

export const walkable = (t) => TILE[t].walk;
export const transparent = (t) => TILE[t].see;
// The trap kind of a (spotted) trap tile, or undefined.
export const trapKind = (t) => TILE[t].trap;
// Which tile a spotted trap of each kind turns into.
export const TRAP_TILE = { dart: T.PLATE, alarm: T.WIRE, gas: T.VENT, collapse: T.CRACK };
