// The magic pack (Magic and the Chapel, item 1): the Wickwright's nine spells and
// the hooks that make spells work: the lights motes and
// searing glass leave, the wick-ward soaking up blows, learning on level up.
// The engine is src/magic.js; the numbers and words are src/data/magic.js.
// Registered the way any mod would (MODDING.md, "Spells and prayers").
import { SPELLS } from '../data/magic.js';
import { SPELL_ACTS } from '../magic.js';

export default {
  name: 'magic',
  setup(api) {
    // The spells: data from src/data/magic.js, behaviour from SPELL_ACTS.
    for (const id of Object.keys(SPELLS)) api.addSpell?.({ ...SPELLS[id], ...SPELL_ACTS[id] });
    // Motes and searing glass are lights while they last...
    api.filter('lightSources', (g, list) => g.magicLights(list));
    // ...and go out on time; a wick-ward that ran out lets go.
    api.on('turn', (g) => g.magicTurn());
    // A wick-ward takes blows before you do: game.damage() calls g.wardSoak()
    // itself, after the 'playerDamage' filter and resistances.
    // Each level reached may teach the flame a new word.
    api.on('levelUp', (g, level) => g.learnWorkings(level));
    api.addLore?.({ id: 'wickwrights', name: 'Wickwrights', text: 'Some of the Line learnt to speak through the flame. Every word costs oil, and the brighter the wick, the louder it is said.',
      hint: 'A wickwright who reaches level 5 can drink a fire back into the lantern.' });
  },
};
