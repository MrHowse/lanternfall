// Weapon arts (roadmap group 4, item 3): what a few heavy or hooked weapons do
// besides their damage. Plain data, read by src/arts.js; the pack that wires it
// up is src/packs/arts.js.
//
// A weapon carries an art in its `art` field (src/data/items.js):
//   art: { kind: 'shove', chance: 0.35 }   a hit that lands (does damage) knocks
//                                          the foe a step straight back, `chance`
//                                          of the time
//   art: { kind: 'hook' }                  the weapon reaches one tile further
//                                          (key v), and a hit at that reach pulls
//                                          the foe a step towards you
// A mod can give any weapon an art the same way. A monster with `steady: true`
// in its definition (and every boss) is never moved by an art.

export const ARTS = {
  shove: {
    name: 'Shove',
    // The words the pack panel, the shop and the item tooltip show.
    text: (a) => `Shove: ${Math.round((a.chance ?? 1) * 100)}% of the blows that land knock the foe a step back, into a wall, another monster, a chasm or the fire.`,
  },
  hook: {
    name: 'Hook',
    text: (a) => `Hook: reaches ${a.reach ?? HOOK.reach} tiles (press v), and a hit at that reach pulls the foe a step towards you.`,
  },
};

// The numbers. On --tune: node tools/sim.mjs 200 --tune SHOVE.wall=2d6
export const SHOVE = {
  wall: '2d4',    // damage when a shoved foe hits a wall (or anything solid)
  collide: '1d6', // damage to each of two monsters shoved into one another
  slide: 1,       // extra steps a foe shoved onto oil slides on (0 = none)
};

export const HOOK = {
  reach: 2,       // tiles a hooked weapon reaches with v (in a straight or diagonal line)
};
