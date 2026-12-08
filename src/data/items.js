// Item definitions. Kinds: weapon, armour, charm, potion, scroll, oil, gold, quest.
// Potions and scrolls start unidentified each run (random colours / words);
// using one identifies every item of that type.
// `use(game)` runs when you drink or read it; return false to cancel (no turn spent).
// `thrown(game, x, y)` runs when a potion shatters at (x, y).

// Turns of light in one flask of lamp oil.
export const OIL_FLASK = 350;

export const ITEMS = [
  // ---- weapons: dmg dice, acc bonus ----
  { id: 'dagger', kind: 'weapon', name: 'dagger', glyph: ')', colour: '#cfd6dd', dmg: '1d4', acc: 15, depth: [1, 6], freq: 5, desc: 'Quick and accurate. Good for throwing too.' },
  { id: 'shortsword', kind: 'weapon', name: 'short sword', glyph: ')', colour: '#dfe6ee', dmg: '1d6', acc: 8, depth: [1, 8], freq: 5, desc: 'A reliable blade.' },
  { id: 'mace', kind: 'weapon', name: 'mace', glyph: ')', colour: '#b9a58a', dmg: '1d8', acc: 0, depth: [2, 10], freq: 4, desc: 'A flanged head on an iron haft.' },
  { id: 'axe', kind: 'weapon', name: 'war axe', glyph: ')', colour: '#d0b090', dmg: '1d10', acc: -5, depth: [4, 14], freq: 4, desc: 'Heavy and brutal.' },
  { id: 'spear', kind: 'weapon', name: 'long spear', glyph: '/', colour: '#c9b38a', dmg: '2d4', acc: 5, depth: [3, 12], freq: 3, desc: 'Steady damage, easy to aim.' },
  { id: 'hammer', kind: 'weapon', name: 'great hammer', glyph: ')', colour: '#a9a9b8', dmg: '2d6', acc: -10, depth: [6, 15], freq: 3, desc: 'Slow to swing, crushing when it lands.' },
  { id: 'greatsword', kind: 'weapon', name: 'greatsword', glyph: ')', colour: '#e8f0ff', dmg: '2d7', acc: -5, depth: [9, 15], freq: 2, desc: 'A blade taller than a goblin.' },

  // ---- armour: ac, dodge penalty ----
  { id: 'leather', kind: 'armour', name: 'leather armour', glyph: '[', colour: '#a8784a', ac: 2, dodge: 0, depth: [1, 6], freq: 5, desc: 'Light and quiet.' },
  { id: 'studded', kind: 'armour', name: 'studded leather', glyph: '[', colour: '#b98a5a', ac: 3, dodge: -2, depth: [2, 9], freq: 4, desc: 'Leather with iron rivets.' },
  { id: 'chain', kind: 'armour', name: 'chain mail', glyph: '[', colour: '#b8c0c8', ac: 4, dodge: -5, depth: [4, 12], freq: 4, desc: 'Good protection, a little heavy.' },
  { id: 'scale', kind: 'armour', name: 'scale armour', glyph: '[', colour: '#9fb8a8', ac: 5, dodge: -8, depth: [7, 15], freq: 3, desc: 'Overlapping plates of horn.' },
  { id: 'plate', kind: 'armour', name: 'plate armour', glyph: '[', colour: '#e0e6ee', ac: 7, dodge: -15, depth: [10, 15], freq: 2, desc: 'Nearly impervious, very hard to dodge in.' },

  // ---- charms (one worn at a time) ----
  { id: 'ring_regen', kind: 'charm', name: 'ring of mending', glyph: '=', colour: '#ff8fa3', regen: 2, depth: [3, 15], freq: 2, desc: 'You heal twice as fast.' },
  { id: 'ring_light', kind: 'charm', name: 'ring of daylight', glyph: '=', colour: '#ffe27a', light: 2, depth: [2, 15], freq: 2, desc: 'Your lantern shines 2 tiles further.' },
  { id: 'ring_might', kind: 'charm', name: 'ring of might', glyph: '=', colour: '#ff9a5a', dmgBonus: 2, depth: [4, 15], freq: 2, desc: '+2 damage on every hit.' },
  { id: 'ring_ward', kind: 'charm', name: 'ring of warding', glyph: '=', colour: '#8fd0ff', ac: 2, depth: [3, 15], freq: 2, desc: '+2 armour.' },
  { id: 'ring_shadow', kind: 'charm', name: 'ring of shadows', glyph: '=', colour: '#b0a0ff', dodge: 12, stealth: 1, depth: [5, 15], freq: 2, desc: '+12 dodge, and sleeping monsters wake less often.' },

  // ---- potions ----
  { id: 'p_heal', kind: 'potion', name: 'potion of healing', glyph: '!', freq: 6, depth: [1, 15],
    desc: 'Heals most of your wounds and cures poison.',
    use(g) { const p = g.player; const n = Math.ceil(p.maxHp * 0.6 * (1 + (p.bonus.potion || 0))); g.heal(p, n); delete p.status.poison; g.msg('Warmth floods through you.', 'good'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => g.heal(m, 10)); } },
  { id: 'p_vigor', kind: 'potion', name: 'potion of vigour', glyph: '!', freq: 2, depth: [3, 15],
    desc: 'Raises your maximum health by 6 and heals you fully.',
    use(g) { const p = g.player; p.maxHp += 6; g.heal(p, p.maxHp); g.msg('You feel stronger than before.', 'good'); } },
  { id: 'p_haste', kind: 'potion', name: 'potion of haste', glyph: '!', freq: 4, depth: [2, 15],
    desc: 'You move and fight twice as fast for a while.',
    use(g) { g.addStatus(g.player, 'haste', 20); g.msg('Everything around you slows down.', 'good'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => g.addStatus(m, 'haste', 10)); } },
  { id: 'p_clarity', kind: 'potion', name: 'potion of clarity', glyph: '!', freq: 4, depth: [1, 15],
    desc: 'Lets you sense every creature on this level for a while.',
    use(g) { g.addStatus(g.player, 'mind', 40); g.msg('You feel every heartbeat on this level.', 'good'); } },
  { id: 'p_fire', kind: 'potion', name: 'potion of fire', glyph: '!', freq: 4, depth: [2, 15],
    desc: 'Liquid flame. Far better thrown than drunk.',
    use(g) { g.addStatus(g.player, 'burning', 4); g.msg('You burst into flames!', 'bad'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { g.damage(m, g.rng.roll('2d6'), 'fire', g.player); if (m.hp > 0) g.addStatus(m, 'burning', 4); }, '#ff8a3d'); } },
  { id: 'p_confuse', kind: 'potion', name: 'potion of confusion', glyph: '!', freq: 4, depth: [2, 15],
    desc: 'Scrambles the senses. Thrown, it confuses everything it splashes.',
    use(g) { g.addStatus(g.player, 'confused', 8); g.msg('The walls swim around you.', 'bad'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => g.addStatus(m, 'confused', 10), '#d48bff'); } },
  { id: 'p_sleep', kind: 'potion', name: 'potion of slumber', glyph: '!', freq: 3, depth: [3, 15],
    desc: 'Puts the drinker to sleep. Thrown, it does the same to monsters.',
    use(g) { g.addStatus(g.player, 'asleep', 6); g.msg('You collapse into a deep sleep...', 'bad'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { if (m === g.player) g.addStatus(m, 'asleep', 6); else m.asleep = true; }, '#8fb8ff'); } },

  // ---- scrolls ----
  { id: 's_teleport', kind: 'scroll', name: 'scroll of teleportation', glyph: '?', freq: 5, depth: [1, 15],
    desc: 'Moves you to a random place on this level.',
    use(g) { g.teleportPlayer(); g.msg('Space folds and you are elsewhere.', 'magic'); } },
  { id: 's_map', kind: 'scroll', name: 'scroll of mapping', glyph: '?', freq: 4, depth: [1, 15],
    desc: 'Maps this level, including the stairs.',
    use(g) { g.revealMap(true); g.msg('A map of the level etches itself into your memory.', 'magic'); } },
  { id: 's_weapon', kind: 'scroll', name: 'scroll of honing', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Permanently improves your wielded weapon by +1.',
    use(g) { const w = g.equipped('weapon'); if (!w) { g.msg('Your fists tingle briefly.', 'magic'); return; } w.ench = (w.ench || 0) + 1; g.msg(`Your ${g.itemName(w)} gleams.`, 'magic'); } },
  { id: 's_armour', kind: 'scroll', name: 'scroll of tempering', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Permanently improves your worn armour by +1.',
    use(g) { const a = g.equipped('armour'); if (!a) { g.msg('Your skin hardens, then softens again.', 'magic'); return; } a.ench = (a.ench || 0) + 1; g.msg(`Your ${g.itemName(a)} hardens.`, 'magic'); } },
  { id: 's_fear', kind: 'scroll', name: 'scroll of dread', glyph: '?', freq: 3, depth: [2, 15],
    desc: 'Every monster in sight flees in terror.',
    use(g) { for (const m of g.visibleMonsters()) if (!g.mdef(m).boss) g.addStatus(m, 'afraid', 15); g.msg('A terrible shriek echoes from the page.', 'magic'); } },
  { id: 's_lightning', kind: 'scroll', name: 'scroll of storms', glyph: '?', freq: 3, depth: [3, 15],
    desc: 'Lightning strikes every monster in sight.',
    use(g) { const ms = g.visibleMonsters(); if (!ms.length) g.msg('Lightning crackles harmlessly around you.', 'magic'); for (const m of ms) { g.fx.push({ t: 'bolt', x: m.x, y: m.y }); g.damage(m, g.rng.roll('3d6'), 'lightning', g.player); } } },
  { id: 's_radiance', kind: 'scroll', name: 'scroll of radiance', glyph: '?', freq: 3, depth: [2, 15],
    desc: 'Lights up the area around you for good.',
    use(g) { g.lightArea(g.player.x, g.player.y, 7); g.msg('Light pours out of the page and stays.', 'magic'); } },
  { id: 's_summon', kind: 'scroll', name: 'scroll of calling', glyph: '?', freq: 2, depth: [3, 15],
    desc: 'Calls monsters to you. Never read it on purpose.',
    use(g) { const n = g.summonAround(g.player.x, g.player.y, g.rng.int(2, 3)); g.msg(n ? 'Something answers the call!' : 'Nothing answers.', 'bad'); } },

  // ---- other ----
  { id: 'oil', kind: 'oil', name: 'flask of oil', glyph: '¡', colour: '#ffb347', freq: 5, depth: [1, 15], stack: true, known: true,
    desc: 'Refills your lantern. Or throw it to set things on fire.',
    use(g) { const p = g.player; if (p.oil >= p.maxOil - 20) { g.msg('Your lantern is already full.'); return false; } p.oil = Math.min(p.maxOil, p.oil + OIL_FLASK); p.lanternOn = true; g.msg('You refill your lantern. The light swells.', 'good'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { g.damage(m, g.rng.roll('2d4'), 'fire', g.player); if (m.hp > 0) g.addStatus(m, 'burning', 3); }, '#ffb347'); } },
  { id: 'gold', kind: 'gold', name: 'gold', glyph: '$', colour: '#ffd34d', freq: 12, depth: [1, 15], known: true, desc: 'Old city coins. Counts towards your score.' },
  { id: 'dawnstone', kind: 'quest', name: 'the Dawnstone', glyph: '✹', colour: '#fff1a8', freq: 0, depth: [99, 99], known: true, desc: 'The lost light of the city. Take it, and the descent is won.' },
];

// Used to disguise unidentified potions and scrolls. Shuffled per run.
export const POTION_LOOKS = [
  ['amber', '#e0a040'], ['crimson', '#e0445a'], ['murky', '#7a8a5a'], ['violet', '#a070e0'], ['cerulean', '#4aa0f0'],
  ['bubbling', '#9ae05a'], ['milky', '#e8e4d8'], ['smoky', '#8a8a96'], ['glittering', '#f0e070'], ['inky', '#5a6aa0'],
];
export const SCROLL_WORDS = ['ZUN FEL', 'OKRA VEX', 'MAL THOR', 'IXI DUNE', 'PEL ROAK', 'SOTH AMA', 'VORN EK', 'TALU KIIR', 'ORM BAEL', 'NEX YURA', 'QUA LORN'];
