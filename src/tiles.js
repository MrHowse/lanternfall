// Terrain types. `walk`: can be stepped on. `see`: light and sight pass through.
export const T = {
  WALL: 0,
  FLOOR: 1,
  DOOR: 2,
  OPEN: 3,
  STAIRS: 4,
  WATER: 5,
  RUBBLE: 6,
  PILLAR: 7,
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
};

export const walkable = (t) => TILE[t].walk;
export const transparent = (t) => TILE[t].see;
