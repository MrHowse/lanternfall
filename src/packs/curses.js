// The curses pack (the variety sweep, item 2): the Lore of Ruin entries for
// light curses. The engine is src/curses.js and its data src/data/affixes.js.
export const CURSE_LORE = [
  { id: 'cursed', name: 'Clinging', text: 'Some gear found in the dark takes hold once worn, and will not come off again until the curse is lifted.',
    hint: 'Sister Ama has lifted heavier things than a ring.' },
  { id: 'unbound', name: 'Absolution', text: 'A curse lets go under the Chapel’s candle or a scroll of absolution, and what it held is only gear again.',
    hint: 'Untried gear tells the truth once it is worn, or once it is named.' },
];

export default {
  name: 'curses',
  setup(api) {
    for (const e of CURSE_LORE) api.addLore?.(e);
  },
};
