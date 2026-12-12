// Tells, stagger, callouts and the Sapper's perk: wiring. The behaviour is in
// src/tells.js (tellMethods); the numbers are in src/data/tells.js. (The Lore
// of Ruin's api.addLore is buildRegistry's, in src/game.js.)
import { TELLS, MONSTER_TELLS, DRAKE_RANGED_KEEP } from '../data/tells.js';
import { MONSTERS } from '../data/monsters.js';

// The base monsters that get tells here. Others named in MONSTER_TELLS (the
// lamp-deaf ogre, if a pack adds it) pick theirs up by id in tellsOf(), so this
// pack never creates a monster that isn't there.
const BASE = new Set(MONSTERS.map((d) => d.id));

// The drake breathes its old way half as often: the rest is the telegraphed Cold
// breath. This is done once per registry, on the first monster turn, so it reads
// the def as it stands after every pack and mod (an earlier pack's change to the
// drake's ranged attack is kept, and only its chance is scaled).
const RANGED_KEEP = { drake: DRAKE_RANGED_KEEP };
const scaled = new WeakSet();
function keepRanged(reg) {
  if (!reg || scaled.has(reg)) return;
  scaled.add(reg);
  for (const [id, keep] of Object.entries(RANGED_KEEP)) {
    const d = reg.monster?.[id];
    if (d?.ranged && typeof d.ranged.chance === 'number') d.ranged = { ...d.ranged, chance: d.ranged.chance * keep };
  }
}

export default {
  name: 'tells',
  setup(api) {
    // Hand each monster its tells. A copy each, so a mod can change one monster's without the rest.
    for (const [id, list] of Object.entries(MONSTER_TELLS)) {
      if (BASE.has(id)) api.editMonster(id, { tells: list.map((t) => ({ ...TELLS[t] })) });
    }
    // A monster's turn: perhaps start winding up a blow. (Holding and landing it
    // happen earlier in the turn, in tellHold.) The first call also scales the
    // drake's old breath, see keepRanged below.
    api.filter('monsterAct', (g, done, m, info) => { keepRanged(g.reg); return g.tellAct(done, m, info); });
    // The knight's shield wall.
    api.filter('meleeDamage', (g, n, att, def) => g.guardMelee(n, att, def));
    api.on('hit', (g, att, def) => g.guardCounter(att, def));
    api.on('miss', (g, att, def) => g.guardCounter(att, def));
    // Bone cages crumble; nothing carries over to the next visit.
    api.on('turn', (g) => g.cageTurn());
    api.on('leaveLevel', (g) => g.tellsLeave());
    // The Sapper's perk: kept off the level-up list (max 0), granted by the calling.
    api.addPerk({
      id: 'kindler', name: 'Kindler', desc: 'Fires you start burn two turns longer.', max: 0, calling: true,
      apply(p) { p.bonus.fireTurns = (p.bonus.fireTurns || 0) + 2; },
    });
  },
};
