// The Dawn Road pack (roadmap group 7): the Dawnstone's second ending, the
// hollows that follow it, and the Lore of Ruin entries the road makes findable.
// The engine side is src/dawnroad.js; numbers and words src/data/dawnroad.js.
import { HOLLOW, ROAD_ENDING, ROAD_LORE } from '../data/dawnroad.js';

export default {
  name: 'dawnroad',
  setup(api) {
    // THE DAWN ROAD, after END HERE in the stone's choice. Its take sets
    // s.dawn.road and sets the world going again (the endings contract).
    api.addEnding({ ...ROAD_ENDING, ok: (g) => g.s.depth > 0, take: (g) => g.takeDawnRoad() });
    // The hollow: only the road brings them.
    api.addMonster({ ...HOLLOW });
    // Leaving a depth on the road: the hollows here come after you.
    api.on('leaveLevel', (g) => g.roadLeave?.());
    // Every turn on the road: a hollow climbs out of the stairs, and a relit lamp turns them back.
    api.on('turn', (g) => g.roadTurn?.());
    for (const e of ROAD_LORE) api.addLore?.(e);
  },
};
