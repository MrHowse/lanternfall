// Starting kits. The Wanderer is always available; the rest unlock through
// milestones that carry over between runs (kept in the browser, per player).
// `unlock.stat` reads the lifetime totals the UI keeps: runs, kills, potions,
// scrolls, deepest, wins, gold. `setup(game, give)` builds the starting pack;
// `give(type, extra)` adds an item and returns it.
export const KITS = [
  {
    id: 'wanderer', name: 'Wanderer', unlock: null,
    desc: 'A dagger, leather armour, two potions of healing and a spare flask of oil.',
    setup(g, give) {
      g.player.equip.weapon = give('dagger').id;
      g.player.equip.armour = give('leather').id;
      give('p_heal', { qty: 2 });
      give('oil');
    },
  },
  {
    id: 'lamplighter', name: 'Lamplighter', unlock: { stat: 'deepest', n: 4, text: 'Reach depth 4' },
    desc: 'Starts with the Lamplighter perk, three flasks of oil and one potion of healing.',
    setup(g, give) {
      g.player.equip.weapon = give('dagger').id;
      g.player.equip.armour = give('leather').id;
      give('p_heal');
      give('oil', { qty: 3 });
      g.grantPerk('lamp');
    },
  },
  {
    id: 'sellsword', name: 'Sellsword', unlock: { stat: 'kills', n: 60, text: 'Slay 60 monsters (across all runs)' },
    desc: 'A good short sword and studded leather. One potion of healing. No spare oil.',
    setup(g, give) {
      g.player.equip.weapon = give('shortsword', { ench: 1 }).id;
      g.player.equip.armour = give('studded').id;
      give('p_heal');
    },
  },
  {
    id: 'alchemist', name: 'Alchemist', unlock: { stat: 'potions', n: 20, text: 'Drink 20 potions (across all runs)' },
    desc: 'Knows every potion on sight and heals more from them. Starts with four random potions.',
    setup(g, give) {
      g.player.equip.weapon = give('dagger').id;
      g.player.equip.armour = give('leather').id;
      give('oil');
      const potions = g.reg.items.filter((d) => d.kind === 'potion' && d.freq > 0 && d.id !== 'p_vigor');
      for (let i = 0; i < 4; i++) give(g.rng.pick(potions).id);
      for (const d of potions) g.identify(d.id);
      g.identify('p_vigor');
      g.player.bonus.potion = 0.3;
    },
  },
  {
    id: 'shade', name: 'Night walker', unlock: { stat: 'deepest', n: 8, text: 'Reach depth 8' },
    desc: 'Wears a ring of shadows and has the Soft step perk. Light armour, a dagger and two flasks of oil.',
    setup(g, give) {
      g.player.equip.weapon = give('dagger', { ench: 1 }).id;
      g.player.equip.armour = give('leather').id;
      g.player.equip.charm = give('ring_shadow').id;
      give('oil', { qty: 2 });
      give('p_heal');
      g.grantPerk('quiet');
    },
  },
  {
    id: 'veteran', name: 'Veteran', unlock: { stat: 'wins', n: 1, text: 'Win once' },
    desc: 'Has been down before. Starts at level 3 with two perks to choose, a mace and chain mail.',
    setup(g, give) {
      g.player.equip.weapon = give('mace').id;
      g.player.equip.armour = give('chain').id;
      give('p_heal', { qty: 2 });
      give('oil');
      g.gainXp(require3(g));
    },
  },
];

// XP that takes a new character to level 3.
function require3(g) { return g.xpForLevel(3); }
