// Ice: water frozen by a gloom drake's breath (roadmap group 4, "Frost breath
// freezes water"). Plain data, read by src/ice.js. The breath (the 'freeze'
// effect in src/data/tells.js) emits 'freeze'(cells, turns) with FREEZE_TURNS;
// the ice pack (src/packs/ice.js) turns those cells to T.ICE for that many turns.
//
// A level keeps two per-cell layers while any ice lies on it:
//   lv.ice[i]   the tile the ice is over (T.WATER or T.CANAL), 0 for none
//   lv.iceT[i]  turns until it thaws
// Both are saved with the level (src/mapgen.js LAYERS).

// Tiles that freeze (names from T in src/tiles.js).
export const FREEZABLE = ['WATER', 'CANAL'];

export const ICE = {
  chill: '1d6', // cold damage to anything swimming in canal water when it freezes round it
  push: 2,      // how far (in steps) the ice can force a swimmer out; none free that near: it stands on the ice
  thin: 3,      // its last turns: the ice shows cracks, and travel and auto-explore keep off thin ice over a canal
};
