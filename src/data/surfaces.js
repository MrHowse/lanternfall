// Surfaces: what lies on the floor over the tile (oil, fire, smoke). Plain data,
// read by src/surfaces.js. A level keeps two per-cell layers: lv.surf (which
// surface, by its code below; 0 is bare) and lv.surfT (turns it has left).
// Both are saved with the level (src/mapgen.js LAYERS).
//
// A surface: { code, name, turns, glyph, colour, bg, desc }
//   code    the number stored in lv.surf (small integer, never reused)
//   turns   how long it lasts: a number or [min, max] (rolled when laid)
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
  none: { oil: 'oil', fire: 'fire', smoke: 'smoke' },
  oil: { oil: 'refresh', fire: 'ignite', smoke: 'keep' },
  fire: { oil: 'ignite', fire: 'refresh', smoke: 'keep' },
  smoke: { oil: 'oil', fire: 'fire', smoke: 'refresh' },
};

// Tiles that take no oil and no fire: water puts flames out and carries oil off.
// (Smoke still drifts over them.) Names from T in src/tiles.js.
export const WET_TILES = ['WATER', 'CANAL'];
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
