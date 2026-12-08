// Ancestries: who your character's people are. Each adds `mods` to the
// attributes you buy (they always add up to zero) and has one `trait`. Traits
// are plain data fields the engine reads through game.trait(name) (see
// MODDING.md for the list), plus an optional `setup(game)` run once when the
// character is made. `unlock` works like a calling's: { stat, n, text }, read
// from the lifetime totals the UI keeps.
export const ANCESTRIES = [
  {
    id: 'wickfolk', name: 'Wickfolk', unlock: null,
    desc: 'The city’s own people, raised under the streetlamps before the fall. Adaptable and ordinary.',
    mods: {},
    trait: { name: 'Many-handed', desc: 'One extra attribute point to spend.', extraPoints: 1 },
  },
  {
    id: 'mirefolk', name: 'Mirefolk', unlock: null,
    desc: 'Broad, patient folk from the flooded low wards, who drink the black water and live.',
    mods: { might: 1, grit: 1, agility: -1, wits: -1 },
    trait: { name: 'Bog-blooded', desc: 'Poison wears off twice as fast.', statusScale: { poison: 0.5 } },
  },
  {
    id: 'gloamling', name: 'Gloamling', unlock: null,
    desc: 'Small, pale and quick. Their grandparents were born after the light went out.',
    mods: { agility: 2, wits: 0, might: -1, grit: -1 },
    trait: { name: 'Gloam-eyed', desc: 'With the lantern shuttered or empty you still see 2 tiles around you, not 1. Your knock (q) is soft: it carries 7 tiles and wakes less.', darkSight: 2.5, quietKnock: true },
  },
  {
    id: 'cinderkin', name: 'Cinderkin', unlock: { stat: 'runs', n: 3, text: 'Make 3 descents' },
    desc: 'Descendants of the furnace-keepers who fed the city’s great lamps. Ash in their hair, heat in their blood.',
    mods: { grit: 2, might: 1, agility: -1, wits: -2 },
    trait: { name: 'Ember-blooded', desc: 'Fire hurts you half as much, and flames on you die down twice as fast.', resist: { fire: 0.5, burning: 0.5 }, statusScale: { burning: 0.5 } },
  },
  {
    id: 'mothkin', name: 'Mothkin', unlock: { stat: 'deepest', n: 6, text: 'Reach depth 6' },
    desc: 'Their great-grandmothers struck bargains with the lantern wisps. Dusty-eyed, light-boned, drawn to flame.',
    mods: { wits: 2, agility: 1, might: -1, grit: -2 },
    trait: { name: 'Wisp-sworn', desc: 'Flasks of oil fill your lantern half again as much, and wisps drink only half as much from it.', oilGain: 1.5, drainResist: 0.5 },
  },
];
