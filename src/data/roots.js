// Rootward (depths 13-14, roadmap group 5): where the city is mostly root.
// Numbers for the map (src/gen/rootward.js) and for what the roots still do
// (src/roots.js): root walls that burn, hanging roots you cannot see through,
// root-sealed hollows, and roots that grow back while you are away.
//
// The map: the old caves or rooms under Rootward (the district's cavesChance
// picks which), overgrown. Root walls (T.ROOTS) plug some passages (only ones
// the level can do without: there is always a way round), and root masses grow
// out of the rock faces. Curtains and clumps of hanging roots (T.HANGING_ROOTS)
// block sight but not feet. On the rooms layout (the caves have no rock thick
// enough), one or two hollows dug into the rock hold what the roots have hoarded; their neck is sealed with root on your first arrival.
//
// What burns: fire on the floor (any burning surface, src/surfaces.js) beside a
// root cell catches it, a chance each turn; a fire splash, a flask or a
// tinderstick on a root wall catches it at once; and you can hold your
// lantern's flame to a root wall beside you (g), for oil and a turn. A root cell
// that catches burns as fire on the floor for a few turns and leaves burnt roots
// (T.ROOT_ASH) you can walk on. Leave the level for long enough and the burnt
// roots grow back as they were.

export const ROOTS = {
  // ---- the map ----
  plugs: [3, 6], // root walls across passages the level can do without (fewer if the layout has no such passage)
  plugLen: [1, 2], // how many cells thick a plug is
  faces: [6, 10], // root masses grown out of the rock faces
  faceSize: [3, 8], // cells in each mass (out of the rock, never into the floor)
  thickets: [4, 7], // root thickets standing on open cave floor (solid, like pillars that burn)
  thicketsRooms: [0, 2], // the same on a rooms-and-corridors level
  thicketR: [1, 2], // a thicket's radius
  curtains: [5, 9], // curtains of hanging roots across passages
  clumps: [3, 6], // clumps of hanging roots on open floor
  clumpR: [1, 2], // a clump's radius
  hollows: [1, 2], // root-sealed hollows dug into the rock
  hollowW: [3, 5], // a hollow's inside width
  hollowH: [3, 4], // and height
  hollowFar: 12, // a hollow's neck is at least this many steps from the start
  hollowLoot: [1, 2], // items the roots have hoarded in each hollow (rolled a depth deeper)
  tries: 20,
  // ---- burning ----
  catchWall: 0.35, // chance a turn a root wall beside burning ground catches
  catchHanging: 1, // the same for hanging roots (dry, and they hang into the flames)
  burn: [4, 6], // turns a root cell burns once it has caught
  kindleOil: 30, // oil it costs to hold your lantern's flame to a root wall (g)
  // ---- regrowth ----
  regrow: 150, // turns away from a level before its burnt roots grow back
};

// What the log says.
export const ROOT_WORDS = {
  bump: 'A wall of living root, thick as a body. It would burn: hold your lantern to it (g), or give it oil and a spark.',
  catch: 'The roots catch, crackling.',
  kindle: 'You hold your lantern’s flame to the roots. They smoke, then catch.',
  kindleNoLantern: 'You need your lantern in your hand to set the roots alight.',
  kindleOil: 'There is not enough oil in your lantern to set the roots alight.',
  kindleCap: 'The roots smoulder and will not catch. There is too much burning already.',
  hollow: 'Behind the burnt roots, a hollow. The roots have been keeping things in here.',
  regrow: 'The roots have grown back while you were away.',
};
