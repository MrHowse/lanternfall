// Level-up perks. Each level you choose one of three. `max` caps how many
// times a perk can be taken. Perks only change numbers on the player, which
// the game reads through game.stats(). The last four raise an attribute
// (see game.raiseAttr); that is how attributes grow after the character is made.
// `school` ('wick' or 'candle'): offered only to a calling of that school.
export const PERKS = [
  { id: 'tough', name: 'Tough', desc: '+7 maximum health.', max: 5, apply(p) { p.maxHp += 7; p.hp += 7; } },
  { id: 'brawler', name: 'Brawler', desc: '+1 damage on every hit.', max: 3, apply(p) { p.bonus.dmg += 1; } },
  { id: 'keen', name: 'Keen eye', desc: '+10 accuracy.', max: 3, apply(p) { p.bonus.acc += 10; } },
  { id: 'nimble', name: 'Nimble', desc: '+8 dodge.', max: 4, apply(p) { p.bonus.dodge += 8; } },
  { id: 'thick', name: 'Thick skin', desc: '+1 armour.', max: 3, apply(p) { p.bonus.ac += 1; } },
  { id: 'lamp', name: 'Lamplighter', desc: '+1 light radius and your lantern burns oil 25% slower.', max: 2, apply(p) { p.bonus.light += 1; p.bonus.oilSave += 0.25; } },
  { id: 'mend', name: 'Second wind', desc: 'You heal noticeably faster.', max: 3, apply(p) { p.bonus.regen += 1; } },
  { id: 'blood', name: 'Bloodthirst', desc: 'Heal 3 health whenever you kill something.', max: 2, apply(p) { p.bonus.onKill += 3; } },
  { id: 'fury', name: 'Last stand', desc: '+4 damage while below 40% health.', max: 1, apply(p) { p.bonus.fury = 4; } },
  { id: 'quiet', name: 'Soft step', desc: 'Sleeping monsters wake much less often.', max: 1, apply(p) { p.bonus.stealth += 1; } },
  { id: 'crit', name: 'Killer instinct', desc: '+8% chance to land a critical hit (double damage).', max: 3, apply(p) { p.bonus.crit += 0.08; } },
  { id: 'alch', name: 'Alchemist', desc: 'Identify every potion, scroll and wand you are carrying, and potions heal you 30% more.', max: 1, apply(p, g) { p.bonus.potion = (p.bonus.potion || 0) + 0.3; g.identifyAll(); } },
  { id: 'a_might', attr: 'might', name: 'Heavy hand', desc: '+2 Might: harder blows, longer and harder throws.', max: 2, apply(p, g) { g.raiseAttr('might', 2); } },
  { id: 'a_agility', attr: 'agility', name: 'Light feet', desc: '+2 Agility: +4 accuracy and +4 dodge.', max: 2, apply(p, g) { g.raiseAttr('agility', 2); } },
  { id: 'a_wits', attr: 'wits', name: 'Sharp mind', desc: '+2 Wits: thriftier lantern, sharper eye for traps, more from wands and experience.', max: 2, apply(p, g) { g.raiseAttr('wits', 2); } },
  { id: 'a_grit', attr: 'grit', name: 'Hard bones', desc: '+2 Grit: +4 maximum health, faster healing, shorter poisonings.', max: 2, apply(p, g) { g.raiseAttr('grit', 2); } },
  // The sweep (B5): perks for the two schools. `school` offers a perk only to a
  // calling of that school (game.offerPerks); Wickwrights cast with oil, Votaries pray.
  { id: 'w_steady', school: 'wick', name: 'Steady wick', desc: 'Your spells cost 15% less oil.', max: 2, apply(p) { p.bonus.spellSave = (p.bonus.spellSave || 0) + 0.15; } },
  { id: 'w_bright', school: 'wick', name: 'Bright working', desc: 'Your aimed spells reach 1 tile further.', max: 1, apply(p) { p.bonus.reach = (p.bonus.reach || 0) + 1; } },
  { id: 'c_deep', school: 'candle', name: 'Deep devotion', desc: '+1 devotion every time you earn some.', max: 1, apply(p) { p.bonus.devout = (p.bonus.devout || 0) + 1; } },
  { id: 'c_quiet', school: 'candle', name: 'Quiet prayer', desc: 'Your prayers make half the noise.', max: 1, apply(p) { p.bonus.quietPrayer = 1; } },
];
