// Terrain types. `walk`: can be stepped on. `see`: light and sight pass through.
// `trap`: the trap kind for trap tiles. Hidden traps are plain floor plus an
// entry in level.traps; the tile only turns into its trap tile once the player
// has spotted it in the light (see Game.spotTraps).
import { WORKS } from './data/works.js'; // the kiln's words give its oil (the sweep's B6 made it 190)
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
  // Umbral architecture (src/umbral.js): the parts of the city that exist only in the dark.
  CHASM: 21,
  UMBRAL_BRIDGE: 22,
  UMBRAL_DOOR: 23,
  UMBRAL_STAIR: 24,
  // Bellwater and the Glass Nave (src/gen/bellwater.js, src/gen/nave.js).
  CANAL: 25,
  BRIDGE: 26,
  QUAY: 27,
  GLASS: 28,
  // Dead and relit city lamps (src/lamps.js).
  LAMP_DEAD: 29,
  LAMP_LIT: 30,
  // Landmark props (src/landmarks.js): oil barrels, braziers, levers, a floor under a chandelier.
  BARREL: 31,
  BRAZIER: 32,
  LEVER: 33,
  CHANDELIER_FLOOR: 34,
  // Water frozen by a gloom drake's breath (src/ice.js); it thaws back to what it was.
  ICE: 35,
  // The Wickworks (src/gen/wickworks.js, src/works.js): the foundry hall.
  CATWALK: 36,
  KILN: 37,
  KILN_COLD: 38,
  GRATE: 39,
  // The Cellarways (src/gen/cellarways.js).
  CELLAR_ARCH: 40,
  CASK: 41,
  // The Chandlers' Ward (src/gen/chandlers.js).
  FOUNTAIN: 42,
  // Rootward (src/gen/rootward.js, src/roots.js): root walls that burn, hanging
  // roots you cannot see through, burnt roots that grow back, a hollow's floor.
  ROOTS: 43,
  HANGING_ROOTS: 44,
  ROOT_ASH: 45,
  ROOT_BED: 46,
  // The Inkdark (src/inkdark.js): a night well that leaks spreading dark.
  NIGHT_WELL: 47,
  // Magic and the Chapel (src/faith.js): a wayside candle in a wall niche, unlit and lit.
  VOTIVE: 48,
  VOTIVE_LIT: 49,
  // Magic and the Chapel, item 4 (src/faith.js): a reliquary in a wall niche, sealed and opened.
  RELIQUARY: 50,
  RELIQUARY_OPEN: 51,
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
  // Umbral tiles are 'walk: true' here; the 'walkable' filter in src/packs/umbral.js
  // decides (dark only, or any light for an umbral: true monster). A chasm is a trap
  // for the walk-into-it-twice warning; stepping in drops you a depth (src/umbral.js).
  [T.CHASM]: { name: 'chasm', walk: true, see: true, trap: 'chasm', warn: 'That’s a drop to the next depth. Move into it again to jump.', glyph: '░', colour: '#1a1626', bg: '#08070c', desc: 'A drop into the dark. Somewhere below, the next depth. You could go that way. Once.' },
  [T.UMBRAL_BRIDGE]: { name: 'umbral bridge', walk: true, see: true, umbral: true, glyph: '·', colour: '#aa8cff', bg: '#08070c', desc: 'A bridge that is only there when nobody is looking. Light makes it forget itself.' },
  [T.UMBRAL_DOOR]: { name: 'umbral arch', walk: true, see: false, umbral: true, glyph: '∏', colour: '#aa8cff', bg: '#4d453c', desc: 'A shadow arch through solid stone. It holds in the dark.' },
  [T.UMBRAL_STAIR]: { name: 'umbral stair', walk: true, see: false, umbral: true, glyph: '≫', colour: '#aa8cff', bg: '#4d453c', desc: 'Steps of shadow, going down. They lead somewhere the lit stairs don’t.' },
  [T.CANAL]: { name: 'canal', walk: true, see: true, glyph: '≈', colour: '#2a5a8a', bg: '#0b1622', desc: 'Deep, black canal water. You can swim it. Your lantern will not thank you.' },
  [T.BRIDGE]: { name: 'bridge', walk: true, see: true, glyph: '=', colour: '#9a7a50', bg: '#1e1912', bold: true, desc: 'A humped stone bridge. The parapet has gone; the bridge has not, yet.' },
  [T.QUAY]: { name: 'quay', walk: true, see: true, glyph: '_', colour: '#6a7a80', bg: '#1d2326', desc: 'A stone quay along the canal, worn smooth by ten thousand barrels.' },
  [T.GLASS]: { name: 'glass wall', walk: false, see: true, glyph: '▒', colour: '#bfe0f0', bg: '#1a2430', desc: 'A wall of old coloured glass, thick as your hand. You can see through it. You cannot get through it.' },
  [T.LAMP_DEAD]: { name: 'dead city lamp', walk: false, see: true, glyph: 'Ψ', colour: '#5a6a7a', bg: '#1a1d22', bold: true, desc: 'An old city lamp, iron and cracked glass. It has been dark since the city went down. It would take oil, if you had any to spare.' },
  [T.LAMP_LIT]: { name: 'city lamp', walk: false, see: true, glyph: 'Ψ', colour: '#ffd27a', bg: '#3a3020', bold: true, desc: 'A city lamp, burning again. The dark keeps its distance here.' },
  [T.BARREL]: { name: 'oil barrel', walk: false, see: true, glyph: 'ö', colour: '#c8783a', bg: '#24201c', bold: true, desc: 'A barrel of lamp oil, swollen and sweating. It would go up beautifully. Walk into it to shove it along.' },
  [T.BRAZIER]: { name: 'brazier', walk: false, see: true, glyph: 'ш', colour: '#ff9a4a', bg: '#2a1c14', bold: true, desc: 'An iron brazier of coals. Somebody keeps it fed. Knock it over and it will keep the floor fed instead.' },
  [T.LEVER]: { name: 'lever', walk: false, see: true, glyph: '⌐', colour: '#c0c0c0', bg: '#24201c', bold: true, desc: 'An iron lever, rusted but not past it. Walk into it to pull it.' },
  [T.CHANDELIER_FLOOR]: { name: 'floor under a chandelier', walk: true, see: true, glyph: '¥', colour: '#8a7a48', bg: '#24201c', desc: 'High above, a chandelier of black iron hangs by one tired chain. Anything thrown through it would be the last straw.' },
  [T.ICE]: { name: 'ice', walk: true, see: true, glyph: '≡', colour: '#d8f2ff', bg: '#2c4a5e', bold: true, desc: 'Water frozen hard by a drake’s breath. Anything can walk on it, swimmer or not, until it thaws back to water.' },
  [T.CATWALK]: { name: 'catwalk', walk: true, see: true, glyph: '═', colour: '#8a7a6a', bg: '#141016', desc: 'An iron catwalk, one step wide, over a drop into the dark. It rings underfoot. Mind the edge: there is no rail.' },
  [T.KILN]: { name: 'lamp kiln', walk: false, see: false, glyph: '∩', colour: '#ff9a4a', bg: '#3a1c10', bold: true, desc: `One of the foundry’s lamp kilns, still roaring, with a trough of warm oil at its mouth. Walk into it, or press g beside it, to pour about ${WORKS.kilnOil} oil from the trough into your lantern. There is one draw in it.` },
  [T.KILN_COLD]: { name: 'drawn kiln', walk: false, see: false, glyph: '∩', colour: '#8a5a40', bg: '#2a1a14', bold: true, desc: 'A lamp kiln with its oil trough drawn dry. The fire inside it is still going; the oil is in your lantern.' },
  [T.GRATE]: { name: 'bellows vent', walk: true, see: true, glyph: '≋', colour: '#c86a3a', bg: '#241612', desc: 'A grate in the floor, black with old fire. The foundry’s bellows still breathe through it on their own beat: when the grates glow and the bellows wheeze, flame comes up through them. Hover to see when.' },
  [T.CELLAR_ARCH]: { name: 'cellar arch', walk: true, see: true, glyph: '∩', colour: '#8a7258', bg: '#2a221b', bold: true, desc: 'A low brick arch. Mind your head.' },
  [T.FOUNTAIN]: { name: 'dry fountain', walk: false, see: true, glyph: '◊', colour: '#b8a070', bg: '#3a3020', bold: true, desc: 'The ward’s fountain, dry for a hundred years. The chandlers’ saint on top has a candle stub glued to each hand.' },
  [T.ROOTS]: { name: 'root wall', walk: false, see: false, glyph: '§', colour: '#7a9a48', bg: '#1e2414', bold: true, desc: 'Roots as thick as your arm, and patient, grown into a wall. They burn: hold your lantern to them (g), or let fire on the floor beside them find them.' },
  [T.HANGING_ROOTS]: { name: 'hanging roots', walk: true, see: false, glyph: '¦', colour: '#8aa860', bg: '#1c2216', desc: 'A curtain of roots hanging from the roof. You can push through, but you cannot see through, and nothing more than a step away can see what stands in them. Fire takes them in a breath.' },
  [T.ROOT_ASH]: { name: 'burnt roots', walk: true, see: true, glyph: ',', colour: '#6a5a48', bg: '#1a1612', desc: 'Charred root stumps, still warm. Roots grow back: leave this level for long enough and they will be as they were.' },
  [T.ROOT_BED]: { name: 'root-matted floor', walk: true, see: true, glyph: '~', colour: '#5a6a3a', bg: '#1c2014', desc: 'The floor of a hollow the roots sealed off, matted with fine roots. They brought things in here.' },
  [T.NIGHT_WELL]: { name: 'night well', walk: false, see: true, glyph: '◍', colour: '#6a4aa8', bg: '#120c22', bold: true, desc: 'A well that goes down further than wells should. Something dark and slow is coming up it. Light holds it back; fire burns it away.' },
  [T.VOTIVE]: { name: 'wayside candle', walk: false, see: false, glyph: '¡', colour: '#9a8a6a', bg: '#2a241c', bold: true, desc: 'A candle-end in a niche in the wall, left by someone of the Chapel for whoever came next. Walk into it to light it (5 oil, or a tinderstick): it gives devotion, and the ground beside it is holy.' },
  [T.VOTIVE_LIT]: { name: 'lit wayside candle', walk: false, see: false, glyph: '¡', colour: '#fff1a8', bg: '#3a3020', bold: true, desc: 'A wayside candle burning in its niche. The ground beside it is holy: prayers said there cost less.' },
  [T.RELIQUARY]: { name: 'sealed reliquary', walk: false, see: false, glyph: '†', colour: '#d8c890', bg: '#2a241c', bold: true, desc: 'A niche sealed with old wax and the Chapel’s candle-seal. Walk into it and pray it open with 4 devotion: the Chapel hid a holy relic here. The ground before it is holy.' },
  [T.RELIQUARY_OPEN]: { name: 'open reliquary', walk: false, see: false, glyph: '†', colour: '#7a6a4a', bg: '#221e18', desc: 'A reliquary, its seal broken and its niche empty. The ground before it is still holy: prayers said there cost less.' },
  [T.CASK]: { name: 'great cask', walk: false, see: false, glyph: 'Θ', colour: '#9a6a3a', bg: '#2a1e14', bold: true, desc: 'A great cask, long since drunk or turned to vinegar. Either way, not for you.' },
};

export const walkable = (t) => TILE[t].walk;
export const transparent = (t) => TILE[t].see;
// The trap kind of a (spotted) trap tile, or undefined.
export const trapKind = (t) => TILE[t].trap;
// Which tile a spotted trap of each kind turns into.
export const TRAP_TILE = { dart: T.PLATE, alarm: T.WIRE, gas: T.VENT, collapse: T.CRACK };
// Is t one of the umbral tiles (bridge, arch, stair)?
export const isUmbral = (t) => !!TILE[t]?.umbral;
