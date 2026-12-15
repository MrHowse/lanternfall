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
// `ability`: the calling's own power in a sentence, from its desc; the
// character sheet shows it above an alternate kit's desc that leaves it out.
// `loadouts` (Calling mastery, long game III): alternate kits, each
// { id, name, desc, at, setup(game, give, calling) }. One opens once the calling
// has reached depth `at` (LOADOUT_DEPTH; a win counts as 15) in any descent
// (chron.callings, src/mastery.js). Its setup replaces the calling's own: it
// must give the same perks, traits, oil reservoir, bonuses, level and known
// items, gear worth within a quarter of the standard kit's, and no more potions
// of healing (tools/test-mastery.mjs checks every one). Mods add more with
// api.addLoadout(callingId, def). The player sees the word "kit".
import { LOADOUT_DEPTH } from './mastery.js';

export const CALLINGS = [
  {
    id: 'wanderer', name: 'Wanderer', unlock: null,
    attr: { might: 10, agility: 10, wits: 10, grit: 10 }, lean: 'An even hand at everything.',
    desc: 'A dagger, leather armour, two potions of healing and a spare flask of oil.',
    loadouts: [{
      id: 'scout', name: 'Scout', at: LOADOUT_DEPTH,
      desc: 'A dagger, leather armour, a sling and twenty stones, one potion of healing, two flasks of oil and a scroll of mapping not yet read, so the pack shows it by a strange title.',
      setup(g, give) {
        g.player.equip.weapon = give('dagger').id;
        g.player.equip.armour = give('leather').id;
        give('sling');
        give('stones', { qty: 20 });
        give('p_heal');
        give('oil', { qty: 2 });
        give('s_map');
      },
    }],
    setup(g, give) {
      g.player.equip.weapon = give('dagger').id;
      g.player.equip.armour = give('leather').id;
      give('p_heal', { qty: 2 });
      give('oil');
    },
  },
  {
    id: 'lamplighter', name: 'Lamplighter', unlock: { stat: 'deepest', n: 4, text: 'Reach depth 4' },
    attr: { might: 9, agility: 10, wits: 11, grit: 10 }, lean: 'Wits, for a lantern that lasts.',
    desc: 'Starts with the Lamplighter perk, three flasks of oil and two potions of healing.',
    loadouts: [{
      id: 'lampwright', name: 'Lampwright', at: LOADOUT_DEPTH,
      desc: 'The Lamplighter perk and a lamphook instead of a dagger: leather, two flasks of oil, a tinderstick and one potion of healing.',
      // One potion fewer than the standard kit: with as many, the lamphook won the bot 8 of 65 seeds to the dagger's 2
      // (600 pooled runs, sign test p=0.03, when the standard kit had one and this none). The sweep (B1) gave the
      // standard kit a second potion, so this one has one: without it the kit is worth 0.61 of the standard (tools/test-mastery.mjs).
      setup(g, give) {
        g.player.equip.weapon = give('lamphook').id;
        g.player.equip.armour = give('leather').id;
        give('p_heal');
        give('oil', { qty: 2 });
        give('tinder');
        g.grantPerk('lamp');
      },
    }],
    setup(g, give) {
      g.player.equip.weapon = give('dagger').id;
      g.player.equip.armour = give('leather').id;
      give('p_heal', { qty: 2 }); // the sweep (B1): was one
      give('oil', { qty: 3 });
      g.grantPerk('lamp');
    },
  },
  {
    id: 'sellsword', name: 'Sellsword', unlock: { stat: 'kills', n: 60, text: 'Slay 60 monsters (across all runs)' },
    attr: { might: 12, agility: 11, wits: 8, grit: 9 }, lean: 'Might first, then agility.',
    desc: 'A good short sword and studded leather. One potion of healing. No spare oil.',
    loadouts: [{
      id: 'pike', name: 'Pike-for-hire', at: LOADOUT_DEPTH,
      desc: 'A good ferryman’s pole instead of the sword, leather instead of studded, one potion of healing and a flask of oil.',
      setup(g, give) {
        g.player.equip.weapon = give('pole', { ench: 1 }).id;
        g.player.equip.armour = give('leather').id;
        give('p_heal');
        give('oil');
      },
    }],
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
    loadouts: [{
      id: 'bombardier', name: 'Bombardier', at: LOADOUT_DEPTH,
      desc: 'Knows every potion on sight and heals more from them. Instead of four random potions: two of fire, one of confusion and one of slumber, for throwing, and two tindersticks.',
      setup(g, give) {
        g.player.equip.weapon = give('dagger').id;
        g.player.equip.armour = give('leather').id;
        give('oil');
        give('p_fire', { qty: 2 });
        give('p_confuse');
        give('p_sleep');
        give('tinder', { qty: 2 });
        for (const d of g.reg.items) if (d.kind === 'potion' && d.freq > 0 && d.id !== 'p_vigor') g.identify(d.id);
        g.identify('p_vigor');
        g.player.bonus.potion = 0.3;
      },
    }],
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
    ability: 'Knocks softly (q).',
    trait: { quietKnock: true },
    loadouts: [{
      id: 'gloamrunner', name: 'Gloam-runner', at: LOADOUT_DEPTH,
      desc: 'The ring of shadows and Soft step, with an inkweave cloak instead of leather (quieter, harder to hit, a step less light), and one flask of oil.',
      setup(g, give) {
        g.player.equip.weapon = give('dagger', { ench: 1 }).id;
        g.player.equip.armour = give('inkcloak').id;
        g.player.equip.ring1 = give('ring_shadow').id;
        give('oil');
        give('p_heal');
        g.grantPerk('quiet');
      },
    }],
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
    desc: 'Has been down before. Starts at level 2 with a perk to choose, a mace and chain mail.',
    loadouts: [{
      id: 'campaigner', name: 'Old campaigner', at: LOADOUT_DEPTH,
      desc: 'Level 2 with a perk to choose, a war axe instead of the mace and studded leather instead of chain mail. Two potions of healing and a flask of oil, as ever.',
      // One flask, as the standard kit: with two the bot won 50 of 200 veteran seeds to the standard kit's 40 (+5 pts); with one, 35 (-2.5).
      // (Measured at level 3; the sweep's B2 then started the Veteran at level 2, and the old campaigner with it.)
      setup(g, give) {
        g.player.equip.weapon = give('axe').id;
        g.player.equip.armour = give('studded').id;
        give('p_heal', { qty: 2 });
        give('oil');
        g.gainXp(g.xpForLevel(2));
      },
    }],
    setup(g, give) {
      g.player.equip.weapon = give('mace').id;
      g.player.equip.armour = give('chain').id;
      give('p_heal', { qty: 2 });
      give('oil');
      g.gainXp(g.xpForLevel(2)); // the sweep (B2): was level 3 with two perks
    },
  },
  {
    id: 'sapper', name: 'Sapper', unlock: { stat: 'lore', n: 8, text: 'Discover 8 entries in the Lore of Ruin' },
    attr: { might: 11, agility: 10, wits: 10, grit: 9 }, lean: 'Might, to shove things into other things.',
    desc: 'Starts with a lamphook, three flasks of oil and the Kindler perk: your fires burn two turns longer. Leather armour, and no potions.',
    loadouts: [{
      id: 'shover', name: 'Shover', at: LOADOUT_DEPTH,
      desc: 'The Kindler perk, a mace that knocks things back instead of the lamphook, two flasks of oil and three tindersticks. Leather armour, and no potions.',
      setup(g, give) {
        g.player.equip.weapon = give('mace').id;
        g.player.equip.armour = give('leather').id;
        give('oil', { qty: 2 });
        give('tinder', { qty: 3 });
        g.grantPerk('kindler');
      },
    }],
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
    ability: 'Casts with lantern oil (s): spells land harder at a brighter dial, and are heard further off.',
    maxOil: 1800,
    loadouts: [{
      id: 'brandbearer', name: 'Brand-bearer', at: LOADOUT_DEPTH,
      desc: 'The brass reservoir (1800 oil) and a tallow brand instead of the wick-knife: leather, one potion of healing, one flask and three tindersticks.',
      setup(g, give, calling) {
        g.player.equip.weapon = give('brand').id;
        g.player.equip.armour = give('leather').id;
        give('p_heal');
        give('oil');
        give('tinder', { qty: 3 });
        g.player.maxOil = calling?.maxOil ?? 1800;
      },
    }],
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
    ability: 'Prays with devotion (s), earned by lighting wayside candles and city lamps and tending the fallen; prayers come easier in the dark.',
    trait: { devout: 1 },
    devotion: 6,
    loadouts: [{
      id: 'pilgrim', name: 'Pilgrim', at: LOADOUT_DEPTH,
      desc: 'Devotion 6 as ever, with a ferryman’s pole instead of the dagger, leather and one tinderstick. No flask, and no potions.',
      setup(g, give) {
        g.player.equip.weapon = give('pole').id;
        g.player.equip.armour = give('leather').id;
        give('tinder');
      },
    }],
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
    attr: { might: 9, agility: 10, wits: 11, grit: 10 }, lean: 'Wits, to read what others walk past.',
    desc: 'Tamsin Reed’s apprentice. Knows every scroll on sight, and reads echoes by Wick light as well as Open. A dagger, leather, a scroll of mapping, one potion of healing and a flask of oil.',
    ability: 'Reads echoes by Wick light as well as Open.',
    // echoSight: the light an echo of the last night needs to show (src/echoes.js, lastNightShown; ECHO.sight otherwise).
    trait: { echoSight: 3 },
    loadouts: [{
      id: 'courier', name: 'Courier', at: LOADOUT_DEPTH,
      desc: 'Knows every scroll on sight. A scroll of teleportation instead of mapping, and two flasks of oil instead of one: a dagger, leather and one potion of healing.',
      setup(g, give) {
        g.player.equip.weapon = give('dagger').id;
        g.player.equip.armour = give('leather').id;
        give('p_heal');
        give('oil', { qty: 2 });
        give('s_teleport');
        for (const d of g.reg.items) if (d.kind === 'scroll') g.identify(d.id);
      },
    }],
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

