// The photic pack: monsters with a relationship to light, and their habits.
// New creatures and the Abbess's relic come from src/data/photic.js; the
// behaviour is src/photic.js (photicMethods), wired here through the shared
// filters and events the way any mod would.
import { PHOTIC_MONSTERS, PHOTIC_ITEMS } from '../data/photic.js';

export default {
  name: 'photic',
  setup(api) {
    for (const d of PHOTIC_MONSTERS) api.addMonster({ ...d });
    for (const d of PHOTIC_ITEMS) api.addItem({ ...d });
    // Moths, shy things, eaters, blind hunters, grudges, prey and hoards.
    api.filter('monsterAct', (g, done, m, info) => done || !!g.photicAct?.(m, info));
    // Blind things notice you only close up; the veil keeps shy things off.
    api.filter('notice', (g, range, m) => (g.photicNotice ? g.photicNotice(range, m) : range));
    // Kindled things glow.
    api.filter('lightSources', (g, list) => (g.photicLights ? g.photicLights(list) : list));
    // A circling moth takes half again from your blows.
    api.filter('meleeDamage', (g, n, att, def) => (g.photicMelee ? g.photicMelee(n, att, def) : n));
    // The Abbess's veil, while your lantern is dark.
    api.filter('playerDamage', (g, n, target, kind, source) => (g.veilArmour ? g.veilArmour(n, target, kind, source) : n));
    api.on('noise', (g, x, y, r) => g.photicHear?.(x, y, r));
    api.on('moved', (g, who) => g.photicMoved?.(who));
    api.on('kill', (g, m, source) => g.photicKill?.(m, source));
    api.on('turn', (g) => g.photicTurn?.());
    api.on('leaveLevel', (g, depth) => g.photicLeave?.(depth));
    // A Lore of Ruin entry of its own: you saw fire hold back something that fears it.
    api.addLore?.({ id: 'at-bay', name: 'At bay', text: 'Hollow hounds and deep ogres fear fire. They will not step onto burning ground, or beside it, or beside a brazier’s coals, and a hunter held back by flames waits for them to die down.',
      hint: 'Something big that hates the heat.' });
  },
};
