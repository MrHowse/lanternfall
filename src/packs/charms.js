// The charms pack (the variety sweep, item 5): ten rings and eight charms with
// a stranger gift (src/data/charms.js), registered the way any mod would, and
// the hooks that make the stranger ones and the new lenses work (src/charms.js).
// The six new lenses are registered with the first three by src/packs/lenses.js.
import { JEWELS } from '../data/charms.js';

export const CHARM_LORE = [
  { id: 'ferried', name: 'Turned back', text: 'The drowned ferry takes no fare it was not owed. A coin of its own, worn close, buys one more crossing back.',
    hint: 'Some tokens are worth more than their weight in gold, once.' },
  { id: 'relit', name: 'Last light', text: 'A lantern can be made to carry its own last breath, sealed in glass, against the moment it runs dry.',
    hint: 'Run dry wearing the right amulet.' },
];

export default {
  name: 'charms',
  setup(api) {
    for (const d of JEWELS) api.addItem({ ...d });
    for (const e of CHARM_LORE) api.addLore?.(e);
    // The last-light amulet relights a dry lantern; rested charms say they are ready.
    api.on('turn', (g) => g.charmTurn?.());
    // The lamplighter's amulet: oil for every city lamp you light.
    api.on('lampLit', (g) => g.charmLamp?.());
    // The smoked lens and the cinder lens, after a Flash; the burning-glass after a Lance.
    api.on('flash', (g, hit) => g.lensFlash?.(hit || []));
    api.on('lance', (g, z, marked) => g.lensLance?.(z, marked || []));
  },
};
