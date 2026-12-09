// Surfaces: what lies on the floor over the tile (oil, fire, smoke). Plain data,
// read by src/surfaces.js. A level keeps two per-cell layers: lv.surf (which
// surface, by its code below; 0 is bare) and lv.surfT (turns it has left).
// Both are saved with the level (src/mapgen.js LAYERS).
//
// A surface: { code, name, turns, lasting, glyph, colour, bg, desc }
//   code    the number stored in lv.surf (small integer, never reused)
//   turns   how long it lasts: a number or [min, max] (rolled when laid)
//   lasting true: it never counts down (it stays until fire or something else clears it)
//   glyph, colour, bg   how the map draws it over the tile (src/render-surfaces.js)
//   desc    the line the tile tooltip adds
// Numbers you might want to tune are named here, not buried in the code.

export const SURFACES = {
  oil: { code: 1, name: 'oil slick', turns: 400, glyph: '∽', colour: '#c8a050', bg: '#2a2214',
    desc: 'Lamp oil soaking into the flagstones. Any flame will find it, and it will burn for a while.' },
  fire: { code: 2, name: 'burning ground', turns: [3, 5], glyph: '∧', colour: '#ff8a3a', bg: '#4a1c0c',
    desc: 'The floor is on fire. Anything that stands in it catches. Walk into it twice to cross anyway.' },
  smoke: { code: 3, name: 'smoke', turns: [4, 7], glyph: '░', colour: '#9a948a', bg: '#26241f',
    desc: 'Thick smoke. Nothing sees through it, and nothing more than a step away sees what is in it.' },
  // The Chandlers' Ward's old tallow (roadmap group 5): laid when the level is
  // first entered (GREASE below), never dries, and burns like oil.
  grease: { code: 4, name: 'tallow grease', turns: 1, lasting: true, glyph: '≈', colour: '#d9c98a', bg: '#2c2818',
    desc: 'Old tallow trodden into the stones. It never dries, and it burns like oil. The ward’s goblins carry tallow torches: one that dies on or beside it may drop its torch in.' },
};

// Codes back to names (0 is bare floor).
export const SURFACE_BY_CODE = Object.fromEntries(Object.entries(SURFACES).map(([k, d]) => [d.code, k]));

// The reaction table: what happens when a surface (`add`) is laid on a cell
// already holding another (`on`). The answer is the surface left there:
//   a name     that surface, freshly laid (its own turns)
//   'keep'     the old one stays as it was
//   'refresh'  the old one stays, its turns topped up to a fresh roll
//   'ignite'   the oil catches: fire that burns for FIRE.onOil turns
// `none` is a bare cell. It is read at the moment a surface is laid, so a mod
// may change an entry in its setup (it changes it for every run on the page).
export const REACTIONS = {
  none: { oil: 'oil', fire: 'fire', smoke: 'smoke', grease: 'grease' },
  oil: { oil: 'refresh', fire: 'ignite', smoke: 'keep', grease: 'grease' },
  fire: { oil: 'ignite', fire: 'refresh', smoke: 'keep', grease: 'keep' },
  smoke: { oil: 'oil', fire: 'fire', smoke: 'refresh', grease: 'grease' },
  grease: { oil: 'keep', fire: 'ignite', smoke: 'keep', grease: 'keep' },
};

// Surfaces fire runs along: burning cells light them, a fire splash, a burning
// creature or a tinderstick sets them alight ('ignite' above), and they burn for
// FIRE.onOil turns.
export const FLAMMABLE = ['oil', 'grease'];

// Tiles that take no oil and no fire: water puts flames out and carries oil off.
// (Smoke still drifts over them.) Names from T in src/tiles.js.
export const WET_TILES = ['WATER', 'CANAL'];
// Tiles that take smoke but no oil and no fire, and carry no lightning: ice
// (src/ice.js). A fire splash melts it instead.
export const COLD_TILES = ['ICE'];
// Tiles that take no surface at all (besides walls and anything you cannot walk on).
export const BARE_TILES = ['DOOR', 'CHASM', 'UMBRAL_BRIDGE', 'UMBRAL_DOOR', 'UMBRAL_STAIR'];

export const FIRE = {
  cap: 40,            // the most burning cells a level holds at once; more fire is refused
  onOil: [6, 9],      // turns a cell of burning oil lasts
  spread: 1,          // burning cells set the oil next to them alight each turn (1 = always)
  burning: 3,         // turns of burning for whatever stands in fire
  smoke: 0.6,         // chance a cell of fire leaves smoke when it burns out
  light: 1,           // radius of the light a burning cell gives
};

// ---- the Chandlers' Ward: tallow grease (roadmap group 5) ----

// On the first arrival on a level of a district with `hazard: 'tallow'`
// (src/data/districts.js), `patches` blobs of grease are laid on room floors:
// each `r` cells around its centre (the centre always, the rest each with
// chance `fill`), no cell within `clear` steps of where you arrive or the stairs.
// A monster with `tallow: true` (the goblins, src/data/monsters.js) that dies
// on such a level, standing on or beside oil or grease, drops its torch in with
// chance `torch`: the cell under it (or the first flammable one beside it) catches.
export const GREASE = { patches: [3, 6], r: [1, 2], fill: 0.7, clear: 6, torch: 0.5 };

// ---- the player's side (roadmap group 4, item 2: spill, tinderstick, conduction) ----

// Spill (key p, takes a turn): tip lantern oil onto the floor. `oil` makes
// `tiles` cells of slick: your own and the one beside you nearest the closest
// monster you can see (or the first open one, with nothing in sight). Each cell
// costs oil / tiles, so a spill with room for only one cell costs half.
export const SPILL = { oil: 60, tiles: 2 };

// A thrown flask of oil: after its burst (2d4 fire and 3 turns of burning, in
// src/data/items.js) the oil it splashed burns on, `turns` on every cell of its
// `r` (1 = the 3x3) that takes fire.
export const FLASK = { r: 1, turns: [3, 4] };

// A tinderstick lights the one tile it lands on: oil catches as oil does, and
// bare floor burns for `bare` turns.
export const TINDER = { bare: 2 };

// Lightning in water: any lightning damage to a creature standing in water
// (WET_TILES) runs through the water joined to it, up to `reach` steps, and
// hurts every other creature standing in that water (you too) for `frac` of the
// blow. A creature takes it at most once a turn.
export const CONDUCT = { reach: 6, frac: 0.5 };
