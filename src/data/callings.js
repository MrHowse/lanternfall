// Callings: what your character did before the descent. A calling sets the
// starting gear (and sometimes a perk), and suggests an attribute spread
// (`attr`, used by the "Recommended" button and the sim bot; it must be a legal
// point-buy, see ATTR_POINTS in game.js). The Wanderer is always available; the
// rest unlock through milestones that carry over between runs (kept in the
// browser, per player). `unlock.stat` reads the lifetime totals the UI keeps:
// runs, kills, potions, scrolls, deepest, wins, gold. `setup(game, give)`
// builds the starting pack; `give(type, extra)` adds an item and returns it.
// (Callings used to be called kits; KITS below is the same list.)
// `school` (Magic and the Chapel): which list of workings the calling learns as
// it levels: 'wick' (spells paid in oil, src/magic.js) or 'candle' (prayers
// paid in devotion, src/faith.js). Engine code reads the school, never the
// calling's id, so a mod's calling can cast or pray too.
// `devotion` (Magic and the Chapel): devotion a calling starts each descent
// with. `trait.devout`: devotion added to every devotion it earns.
export const CALLINGS = [
  {
    id: 'wanderer', name: 'Wanderer', unlock: null,
    attr: { might: 10, agility: 10, wits: 10, grit: 10 }, lean: 'An even hand at everything.',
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
    attr: { might: 9, agility: 10, wits: 12, grit: 9 }, lean: 'Wits, for a lantern that lasts.',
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
    attr: { might: 12, agility: 11, wits: 8, grit: 9 }, lean: 'Might first, then agility.',
    desc: 'A good short sword and studded leather. One potion of healing. No spare oil.',
    setup(g, give) {
      g.player.equip.weapon = give('shortsword', { ench: 1 }).id;
      g.player.equip.armour = give('studded').id;
      give('p_heal');
    },
  },
  {
    id: 'alchemist', name: 'Alchemist', unlock: { stat: 'potions', n: 20, text: 'Drink 20 potions (across all runs)' },
    attr: { might: 8, agility: 10, wits: 12, grit: 10 }, lean: 'Wits and grit.',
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
    attr: { might: 9, agility: 13, wits: 9, grit: 9 }, lean: 'Agility above all.',
    desc: 'Wears a ring of shadows and has the Soft step perk. Light armour, a dagger and two flasks of oil. Knocks softly (q).',
    trait: { quietKnock: true },
    setup(g, give) {
      g.player.equip.weapon = give('dagger', { ench: 1 }).id;
      g.player.equip.armour = give('leather').id;
      g.player.equip.ring1 = give('ring_shadow').id;
      give('oil', { qty: 2 });
      give('p_heal');
      g.grantPerk('quiet');
    },
  },
  {
    id: 'veteran', name: 'Veteran', unlock: { stat: 'wins', n: 1, text: 'Win once' },
    attr: { might: 11, agility: 10, wits: 8, grit: 11 }, lean: 'Might and grit.',
    desc: 'Has been down before. Starts at level 3 with two perks to choose, a mace and chain mail.',
    setup(g, give) {
      g.player.equip.weapon = give('mace').id;
      g.player.equip.armour = give('chain').id;
      give('p_heal', { qty: 2 });
      give('oil');
      g.gainXp(require3(g));
    },
  },
  {
    id: 'sapper', name: 'Sapper', unlock: { stat: 'lore', n: 8, text: 'Discover 8 entries in the Lore of Ruin' },
    attr: { might: 11, agility: 10, wits: 10, grit: 9 }, lean: 'Might, to shove things into other things.',
    desc: 'Starts with a lamphook, three flasks of oil and the Kindler perk: your fires burn two turns longer. Leather armour, and no potions.',
    setup(g, give) {
      g.player.equip.weapon = give('lamphook').id;
      g.player.equip.armour = give('leather').id;
      give('oil', { qty: 3 });
      g.grantPerk('kindler');
    },
  },
  {
    id: 'wickwright', name: 'Wickwright', school: 'wick', unlock: { stat: 'lampsLit', n: 4, text: 'Relight 4 city lamps (across all runs)' },
    attr: { might: 8, agility: 10, wits: 13, grit: 9 }, lean: 'Wits, for oil that goes further.',
    desc: 'A lamplighter of the Line who learnt to speak through the flame. Casts with lantern oil (s): spells land harder at a brighter dial, and are heard further off. A wick-knife, leather, a brass reservoir (1800 oil), two flasks and one potion of healing.',
    maxOil: 1800,
    setup(g, give) {
      g.player.equip.weapon = give('wickknife').id;
      g.player.equip.armour = give('leather').id;
      give('p_heal');
      give('oil', { qty: 2 });
      g.player.maxOil = this.maxOil ?? 1800;
    },
  },
  {
    id: 'votary', name: 'Votary', school: 'candle', unlock: { stat: 'votives', n: 6, text: 'Light 6 wayside candles (across all runs)' },
    attr: { might: 10, agility: 10, wits: 9, grit: 11 }, lean: 'Grit, to stand in the dark and be heard.',
    desc: 'A candle-keeper sworn to Sister Ama’s Chapel of the Last Candle. Prays with devotion (s), earned by lighting wayside candles and city lamps and tending the fallen; prayers come easier in the dark. A dagger, leather, a flask and three tindersticks, and no potions: Small Mercy is their healing. Starts with 6 devotion.',
    trait: { devout: 1 },
    devotion: 6,
    setup(g, give) {
      g.player.equip.weapon = give('dagger').id;
      g.player.equip.armour = give('leather').id;
      give('oil');
      give('tinder', { qty: 3 });
    },
  },
  {
    // The Keeper ending (group 9): the first keeper win opens it (src/keeper.js).
    id: 'archivist', name: 'Archivist', unlock: { stat: 'keeperWins', n: 1, text: 'Find every page of the Codex, then set the Dawnstone back' },
    attr: { might: 9, agility: 10, wits: 12, grit: 9 }, lean: 'Wits, to read what others walk past.',
    desc: 'Tamsin Reed’s apprentice. Knows every scroll on sight, and reads echoes by Wick light as well as Open. A dagger, leather, a scroll of mapping, one potion of healing and a flask of oil.',
    // echoSight: the light an echo of the last night needs to show (src/echoes.js, lastNightShown; ECHO.sight otherwise).
    trait: { echoSight: 3 },
    setup(g, give) {
      g.player.equip.weapon = give('dagger').id;
      g.player.equip.armour = give('leather').id;
      // One potion: the Wanderer's kit trades a potion of healing for the map and the scrolls.
      // The bot wins less with it (roadmap, group 9: a second potion did not close the gap; the
      // bot spends known scrolls worse than it reads unknown ones), so its tuning is parked.
      give('p_heal');
      give('oil');
      give('s_map');
      for (const d of g.reg.items) if (d.kind === 'scroll') g.identify(d.id);
    },
  },
];

export const KITS = CALLINGS;

// XP that takes a new character to level 3.
function require3(g) { return g.xpForLevel(3); }
