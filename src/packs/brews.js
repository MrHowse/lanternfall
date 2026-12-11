// The brews pack (the variety sweep, item 6): ten potions, ten scrolls and eight
// wands (src/data/brews.js), registered the way any mod would, and two Lore
// entries. The effects are in src/brews.js.
import { BREW_ITEMS } from '../data/brews.js';

export const BREW_LORE = [
  { id: 'forgot', name: 'Canal water', text: 'Bellwater’s water carries everything away in the end, even the streets you walked to reach it.',
    hint: 'Some things are better thrown than drunk.' },
  { id: 'swapped', name: 'Exchange', text: 'Two bodies, one wand, and a moment when each stands where the other was.',
    hint: 'Some wands move you as well as what they hit.' },
];

export default {
  name: 'brews',
  setup(api) {
    for (const d of BREW_ITEMS) api.addItem({ ...d });
    for (const e of BREW_LORE) api.addLore?.(e);
  },
};
