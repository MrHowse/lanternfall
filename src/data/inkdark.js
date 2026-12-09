// The Inkdark (roadmap group 6, "Light against dark"): the numbers and words.
// The engine is src/inkdark.js; the pack that wires it up is src/packs/inkdark.js.
//
// INK_ENABLED is the switch: false and no level gets a night well, so the game
// plays exactly as it did before the Inkdark (the sim's --no-ink does the same
// for one run, through game.noInk). Every number below is read when it is used,
// so a mod may change them in its setup (see MODDING.md, 'Inkdark').
export const INK_ENABLED = true;

export const INK = {
  // Depths that get night wells (inclusive). One well, and a second one this often.
  depth: [4, 14],
  secondWell: 0.5,
  // The second well stands at least this far (king moves) from the first.
  wellGap: 14,
  // Turns you must spend on a level (counted only while you are on it) before
  // the wells start to leak: leakAt at depth 4, leakPerDepth fewer each depth
  // deeper, never fewer than leakMin.
  leakAt: 350, leakPerDepth: 10, leakMin: 250,
  // Every growEvery turns each well's ink grows by up to growBy cells, into
  // unlit floor beside it.
  growEvery: 6, growBy: 3,
  // Ink never covers more than this share of the level's floor.
  cap: 0.35,
  // Your carried lantern at this dial setting or brighter (2: Open) pushes back
  // up to `recede` ink cells a turn, nearest first, within its light.
  recedeDial: 2, recede: 3,
  // While you are away, one ink cell recedes (from the outer edge) per this many turns.
  awayEvery: 6,
  // Standing in ink, your lantern burns this many times as much oil.
  burn: 2,
  // Inklings: every spawnEvery turns, one per spawnPer ink cells (at least one
  // once there are spawnPer cells), no more than spawnMax alive. They take
  // lightBite damage each turn they stand in full light (light level 2).
  spawnEvery: 50, spawnPer: 80, spawnMax: 6, lightBite: 2,
  // The wanderer clock on a level with a night well: WANDER_EVERY (260 turns)
  // becomes this, so the ink replaces part of the wanderers' pressure.
  wanderEvery: 400,
  // The first time ink comes this near you on a level, you are told.
  nearWarn: 8,
};

// Tiles ink can cover (by name in T, src/tiles.js). Never stairs, water, doors
// that are shut, walls, lamps or anything you cannot walk on.
export const INKABLE = ['FLOOR', 'RUBBLE', 'OPEN', 'QUAY', 'BRIDGE', 'CHANDELIER_FLOOR', 'CATWALK', 'GRATE', 'ROOT_ASH', 'ROOT_BED', 'PAVE'];

// The inkling: a scrap of the ink that bites. Added through the pack (api.addMonster).
export const INKLING = {
  id: 'inkling', name: 'inkling', glyph: 'i', colour: '#6a4aa8', hp: 6, atk: '1d3', acc: 60, dodge: 20, armour: 0,
  speed: 140, xp: 2, depth: [99, 99], freq: 0, umbral: true, sleep: 0, noLoot: true, traits: ['born of the ink', 'burnt by light'],
  desc: 'A scrap of the dark that has learnt to bite. It does not like your lantern. It likes you less.',
};

export const INK_WORDS = {
  leak: 'Somewhere on this level, a night well has started to overflow with dark.',
  near: 'The dark is coming up the corridor. You can watch it come.',
  noRest: 'The ink laps at your boots. Not here.',
  step: 'You step into the ink. Your lantern gutters and drinks oil twice as fast.',
  recede: 'The ink draws back from your light.',
  burnt: 'The fire burns the ink away.',
  radiance: 'The light burns the ink off the floor.',
  spawn: 'The ink heaves, and something small and dark pulls itself out of it.',
  lightBurn: 'shrivels in the light',
  tile: 'Ink: the dark, come up from a night well. Standing in it doubles your lantern’s oil burn and you cannot rest. Your lantern at Open or brighter pushes it back; fire burns it away.',
};
