// Item definitions. `value` is the item's worth in gold: shops charge about that
// and pay 30-35% of it (see itemValue in src/town.js for the default when it is missing).
// Kinds: weapon, armour, charm, potion, scroll, wand, oil, gold, quest, tool.
// Potions, scrolls and wands start unidentified each run (random colours /
// words / woods); using one identifies every item of that type.
// `use(game)` runs when you drink or read it; return false to cancel (no turn spent).
// `thrown(game, x, y)` runs when a potion shatters at (x, y).
// Wands (glyph '¦') carry charges and are zapped at a target:
//   shape     'bolt' stops at the first creature, 'beam' passes through every
//             creature in line, 'ball' flies to the target and bursts (radius),
//             'dig' bores through walls. Bolts, beams and digs carry on past
//             the target to their full range.
//   range     how far it reaches (default WAND_RANGE in game.js, 8)
//   radius    blast radius for 'ball' (default 1)
//   charges   [min, max] rolled when the wand is generated
//   zap(game, z)  the effect. z = { path: [[x, y], ...], target: first monster
//             hit or null, monsters: every monster on the path, end: [x, y] }.
//             Return false when nothing visible happened: the wand then stays
//             unidentified (the charge is still spent).
//   reflected(game, monster)  what a bolt or ball does to you when it bounces
//             off a monster with `reflect` (default: 2d5 damage).
//
// Relics (relic: true) are one-of-a-kind items. See MODDING.md, "Relics", for
// their fields (vault, found, label, keep, onKill, onTurn and the stat flags).

// Turns of light in one flask of lamp oil.
export const OIL_FLASK = 350;

export const ITEMS = [
  // ---- weapons: dmg dice, acc bonus ----
  { id: 'dagger', kind: 'weapon', value: 30, name: 'dagger', glyph: ')', colour: '#cfd6dd', dmg: '1d4', acc: 15, depth: [1, 6], freq: 5, desc: 'Quick and accurate. Good for throwing too.' },
  { id: 'shortsword', kind: 'weapon', value: 60, name: 'short sword', glyph: ')', colour: '#dfe6ee', dmg: '1d6', acc: 8, depth: [1, 8], freq: 5, desc: 'A reliable blade.' },
  { id: 'mace', kind: 'weapon', value: 85, name: 'mace', glyph: ')', colour: '#b9a58a', dmg: '1d8', acc: 0, depth: [2, 10], freq: 4, desc: 'A flanged head on an iron haft.' },
  { id: 'axe', kind: 'weapon', value: 130, name: 'war axe', glyph: ')', colour: '#d0b090', dmg: '1d10', acc: -5, depth: [4, 14], freq: 4, desc: 'Heavy and brutal.' },
  { id: 'spear', kind: 'weapon', value: 115, name: 'long spear', glyph: '/', colour: '#c9b38a', dmg: '2d4', acc: 5, depth: [3, 12], freq: 3, desc: 'Steady damage, easy to aim.' },
  { id: 'hammer', kind: 'weapon', value: 180, name: 'great hammer', glyph: ')', colour: '#a9a9b8', dmg: '2d6', acc: -10, depth: [6, 15], freq: 3, desc: 'Slow to swing, crushing when it lands.' },
  { id: 'greatsword', kind: 'weapon', value: 240, name: 'greatsword', glyph: ')', colour: '#e8f0ff', dmg: '2d7', acc: -5, depth: [9, 15], freq: 2, desc: 'A blade taller than a goblin.' },

  // ---- armour: ac, dodge penalty ----
  { id: 'leather', kind: 'armour', value: 40, name: 'leather armour', glyph: '[', colour: '#a8784a', ac: 2, dodge: 0, depth: [1, 6], freq: 5, desc: 'Light and quiet.' },
  { id: 'studded', kind: 'armour', value: 85, name: 'studded leather', glyph: '[', colour: '#b98a5a', ac: 3, dodge: -2, depth: [2, 9], freq: 4, desc: 'Leather with iron rivets.' },
  { id: 'chain', kind: 'armour', value: 170, name: 'chain mail', glyph: '[', colour: '#b8c0c8', ac: 4, dodge: -5, depth: [4, 12], freq: 4, desc: 'Good protection, a little heavy.' },
  { id: 'scale', kind: 'armour', value: 250, name: 'scale armour', glyph: '[', colour: '#9fb8a8', ac: 5, dodge: -8, depth: [7, 15], freq: 3, desc: 'Overlapping plates of horn.' },
  { id: 'plate', kind: 'armour', value: 380, name: 'plate armour', glyph: '[', colour: '#e0e6ee', ac: 7, dodge: -15, depth: [10, 15], freq: 2, desc: 'Nearly impervious, very hard to dodge in.' },

  // ---- charms (one worn at a time) ----
  { id: 'ring_regen', kind: 'charm', value: 280, name: 'ring of mending', glyph: '=', colour: '#ff8fa3', regen: 2, depth: [3, 15], freq: 2, desc: 'You heal twice as fast.' },
  { id: 'ring_light', kind: 'charm', value: 190, name: 'ring of daylight', glyph: '=', colour: '#ffe27a', light: 2, depth: [2, 15], freq: 2, desc: 'Your lantern shines 2 tiles further.' },
  { id: 'ring_might', kind: 'charm', value: 320, name: 'ring of might', glyph: '=', colour: '#ff9a5a', dmgBonus: 2, depth: [4, 15], freq: 2, desc: '+2 damage on every hit.' },
  { id: 'ring_ward', kind: 'charm', value: 230, name: 'ring of warding', glyph: '=', colour: '#8fd0ff', ac: 2, depth: [3, 15], freq: 2, desc: '+2 armour.' },
  { id: 'ring_shadow', kind: 'charm', value: 300, name: 'ring of shadows', glyph: '=', colour: '#b0a0ff', dodge: 12, stealth: 1, depth: [5, 15], freq: 2, desc: '+12 dodge, and sleeping monsters wake less often.' },

  // ---- potions ----
  { id: 'p_heal', kind: 'potion', value: 80, name: 'potion of healing', glyph: '!', freq: 6, depth: [1, 15],
    desc: 'Heals most of your wounds and cures poison.',
    use(g) { const p = g.player; const n = Math.ceil(p.maxHp * 0.6 * (1 + (p.bonus.potion || 0))); g.heal(p, n); delete p.status.poison; g.msg('Warmth floods through you.', 'good'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => g.heal(m, 10)); } },
  { id: 'p_vigor', kind: 'potion', value: 320, name: 'potion of vigour', glyph: '!', freq: 2, depth: [3, 15],
    desc: 'Raises your maximum health by 6 and heals you fully.',
    use(g) { const p = g.player; p.maxHp += 6; g.heal(p, p.maxHp); g.msg('You feel stronger than before.', 'good'); } },
  { id: 'p_haste', kind: 'potion', value: 75, name: 'potion of haste', glyph: '!', freq: 4, depth: [2, 15],
    desc: 'You move and fight twice as fast for a while.',
    use(g) { g.addStatus(g.player, 'haste', 20); g.msg('Everything around you slows down.', 'good'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => g.addStatus(m, 'haste', 10)); } },
  { id: 'p_clarity', kind: 'potion', value: 40, name: 'potion of clarity', glyph: '!', freq: 4, depth: [1, 15],
    desc: 'Lets you sense every creature on this level for a while.',
    use(g) { g.addStatus(g.player, 'mind', 40); g.msg('You feel every heartbeat on this level.', 'good'); } },
  { id: 'p_fire', kind: 'potion', value: 45, name: 'potion of fire', glyph: '!', freq: 4, depth: [2, 15],
    desc: 'Liquid flame. Far better thrown than drunk.',
    use(g) { g.addStatus(g.player, 'burning', 4); g.msg('You burst into flames!', 'bad'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { g.damage(m, g.rng.roll('2d6'), 'fire', g.player); if (m.hp > 0) g.addStatus(m, 'burning', 4); }, '#ff8a3d'); } },
  { id: 'p_confuse', kind: 'potion', value: 25, name: 'potion of confusion', glyph: '!', freq: 4, depth: [2, 15],
    desc: 'Scrambles the senses. Thrown, it confuses everything it splashes.',
    use(g) { g.addStatus(g.player, 'confused', 8); g.msg('The walls swim around you.', 'bad'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => g.addStatus(m, 'confused', 10), '#d48bff'); } },
  { id: 'p_sleep', kind: 'potion', value: 25, name: 'potion of slumber', glyph: '!', freq: 3, depth: [3, 15],
    desc: 'Puts the drinker to sleep. Thrown, it does the same to monsters.',
    use(g) { g.addStatus(g.player, 'asleep', 6); g.msg('You collapse into a deep sleep...', 'bad'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { if (m === g.player) g.addStatus(m, 'asleep', 6); else m.asleep = true; }, '#8fb8ff'); } },

  // ---- scrolls ----
  { id: 's_teleport', kind: 'scroll', value: 55, name: 'scroll of teleportation', glyph: '?', freq: 5, depth: [1, 15],
    desc: 'Moves you to a random place on this level.',
    use(g) { g.teleportPlayer(); g.msg('Space folds and you are elsewhere.', 'magic'); } },
  { id: 's_map', kind: 'scroll', value: 45, name: 'scroll of mapping', glyph: '?', freq: 4, depth: [1, 15],
    desc: 'Maps this level, including the stairs.',
    use(g) { g.revealMap(true); g.msg('A map of the level etches itself into your memory.', 'magic'); } },
  { id: 's_weapon', kind: 'scroll', value: 160, name: 'scroll of honing', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Permanently improves your wielded weapon by +1.',
    use(g) { const w = g.equipped('weapon'); if (!w) { g.msg('Your fists tingle briefly.', 'magic'); return; } w.ench = (w.ench || 0) + 1; g.msg(`Your ${g.itemName(w)} gleams.`, 'magic'); } },
  { id: 's_armour', kind: 'scroll', value: 160, name: 'scroll of tempering', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Permanently improves your worn armour by +1.',
    use(g) { const a = g.equipped('armour'); if (!a) { g.msg('Your skin hardens, then softens again.', 'magic'); return; } a.ench = (a.ench || 0) + 1; g.msg(`Your ${g.itemName(a)} hardens.`, 'magic'); } },
  { id: 's_fear', kind: 'scroll', value: 60, name: 'scroll of dread', glyph: '?', freq: 3, depth: [2, 15],
    desc: 'Every monster in sight flees in terror.',
    use(g) { for (const m of g.visibleMonsters()) if (!g.mdef(m).boss) g.addStatus(m, 'afraid', 15); g.msg('A terrible shriek echoes from the page.', 'magic'); } },
  { id: 's_lightning', kind: 'scroll', value: 90, name: 'scroll of storms', glyph: '?', freq: 3, depth: [3, 15],
    desc: 'Lightning strikes every monster in sight.',
    use(g) { const ms = g.visibleMonsters(); if (!ms.length) g.msg('Lightning crackles harmlessly around you.', 'magic'); for (const m of ms) { g.fx.push({ t: 'bolt', x: m.x, y: m.y }); g.damage(m, g.rng.roll('3d6'), 'lightning', g.player); } } },
  { id: 's_radiance', kind: 'scroll', value: 35, name: 'scroll of radiance', glyph: '?', freq: 3, depth: [2, 15],
    desc: 'Lights up the area around you for good.',
    use(g) { g.lightArea(g.player.x, g.player.y, 7); g.msg('Light pours out of the page and stays.', 'magic'); } },
  { id: 's_summon', kind: 'scroll', value: 10, name: 'scroll of calling', glyph: '?', freq: 2, depth: [3, 15],
    desc: 'Calls monsters to you. Never read it on purpose.',
    use(g) { const n = g.summonAround(g.player.x, g.player.y, g.rng.int(2, 3)); g.msg(n ? 'Something answers the call!' : 'Nothing answers.', 'bad'); } },

  { id: 's_recall', kind: 'scroll', value: 120, name: 'scroll of recall', glyph: '?', freq: 1, depth: [1, 15],
    desc: 'After 15 to 25 turns, carries you home to Emberwell, or from Emberwell back down to the deepest depth you have reached. Read another while it hums to cancel it.',
    use(g) { return g.startRecall(); } },
  { id: 's_recharge', kind: 'scroll', value: 120, name: 'scroll of recharging', glyph: '?', freq: 1, depth: [3, 15],
    desc: 'Puts 2 to 4 charges back into every wand you carry.',
    use(g) { const n = g.rechargeWands(); g.msg(n ? `Power crackles into your wand${n > 1 ? 's' : ''}.` : 'The page hums, looking for a wand to fill. You have none.', 'magic'); } },

  // ---- wands: zapped at a target, a turn per charge ----
  { id: 'w_sparks', kind: 'wand', value: 120, name: 'wand of sparks', glyph: '¦', shape: 'bolt', bolt: '*', colour: '#ffe27a', charges: [4, 8], freq: 1, depth: [1, 15],
    desc: 'A crackling bolt that strikes the first creature in its path for 2-12 damage.',
    zap(g, z) {
      if (!z.target) { g.msg('Sparks crackle away into the dark.', 'magic'); return; }
      g.msg(`Sparks burst over ${g.name(z.target)}!`, 'hit');
      g.damage(z.target, g.rng.roll('2d6'), 'lightning', g.player);
    },
    reflected(g, m) { g.damage(g.player, g.rng.roll('2d6'), 'lightning', m); } },
  { id: 'w_lightning', kind: 'wand', value: 260, name: 'wand of lightning', glyph: '¦', shape: 'beam', jag: true, colour: '#bfe6ff', charges: [3, 6], freq: 1, depth: [6, 15],
    desc: 'A bolt of lightning that tears through every creature in a line for 3-18 damage each.',
    zap(g, z) {
      if (!z.monsters.length) { g.msg('Lightning splits the dark, then is gone.', 'magic'); return; }
      g.msg('Lightning arcs from the wand!', 'hit');
      for (const m of z.monsters) g.damage(m, g.rng.roll('3d6'), 'lightning', g.player);
    } },
  { id: 'w_fire', kind: 'wand', value: 300, name: 'wand of fireballs', glyph: '¦', shape: 'ball', radius: 1, bolt: '●', colour: '#ff8a3d', charges: [3, 5], freq: 1, depth: [7, 15],
    desc: 'Hurls a ball of fire that bursts where it lands, burning everything within 1 tile for 3-15. Don’t stand too close.',
    zap(g, z) {
      const [x, y] = z.end;
      g.msg('A ball of fire roars out and bursts!', 'hit');
      g.splash(x, y, 1, (m) => { g.damage(m, g.rng.roll('3d5'), 'fire', g.player); if (m.hp > 0) g.addStatus(m, 'burning', 3); }, '#ff8a3d');
    },
    reflected(g, src) {
      const p = g.player;
      g.splash(p.x, p.y, 1, (t) => { g.damage(t, g.rng.roll('3d5'), 'fire', t === p ? src : p); if (t.hp > 0) g.addStatus(t, 'burning', 3); }, '#ff8a3d');
    } },
  { id: 'w_slow', kind: 'wand', value: 140, name: 'wand of slowness', glyph: '¦', shape: 'bolt', bolt: '~', colour: '#8fb8ff', charges: [3, 7], freq: 1, depth: [3, 15],
    desc: 'Halves the speed of the first creature it hits for a long while.',
    zap(g, z) {
      const m = z.target; if (!m) return false;
      g.provoke(m);
      if (g.mdef(m).boss) { g.msg(`${g.name(m, true)} shakes off the spell.`, 'warn'); return; }
      g.addStatus(m, 'slow', 25);
      g.msg(`${g.name(m, true)} slows to a crawl.`, 'magic');
    },
    reflected(g) { g.addStatus(g.player, 'slow', 10); g.msg('You slow to a crawl.', 'bad'); } },
  { id: 'w_confuse', kind: 'wand', value: 130, name: 'wand of bewilderment', glyph: '¦', shape: 'bolt', bolt: '?', colour: '#d48bff', charges: [3, 7], freq: 1, depth: [3, 15],
    desc: 'Leaves the first creature it hits stumbling about in confusion.',
    zap(g, z) {
      const m = z.target; if (!m) return false;
      g.provoke(m);
      if (g.mdef(m).boss) { g.msg(`${g.name(m, true)} shakes off the spell.`, 'warn'); return; }
      g.addStatus(m, 'confused', 12);
      g.msg(`${g.name(m, true)} reels, bewildered.`, 'magic');
    },
    reflected(g) { g.addStatus(g.player, 'confused', 6); g.msg('Your own spell scrambles your wits.', 'bad'); } },
  { id: 'w_tele', kind: 'wand', value: 200, name: 'wand of banishing', glyph: '¦', shape: 'bolt', bolt: '◌', colour: '#b9a8ff', charges: [3, 5], freq: 1, depth: [5, 15],
    desc: 'Flings the first creature it hits to some far corner of the level. The best way out of a fight you cannot win.',
    zap(g, z) {
      const m = z.target; if (!m) return false;
      if (g.mdef(m).boss) { g.provoke(m); g.msg(`${g.name(m, true)} flickers, but holds its ground.`, 'warn'); return; }
      g.msg(`${g.name(m, true)} vanishes!`, 'magic');
      g.teleportMonster(m);
    },
    reflected(g) { g.teleportPlayer(); g.msg('You are flung across the level!', 'bad'); } },
  { id: 'w_dig', kind: 'wand', value: 150, name: 'wand of digging', glyph: '¦', shape: 'dig', colour: '#c9a26b', charges: [4, 8], freq: 1, depth: [2, 15],
    desc: 'A grinding ray that turns rock in a straight line to rubble you can walk through.',
    zap(g, z) {
      const n = g.dig(z.path);
      g.msg(n ? 'The rock groans and crumbles away.' : 'The ray finds no rock to bite.', 'magic');
    } },
  { id: 'w_light', kind: 'wand', value: 90, name: 'wand of dawn', glyph: '¦', shape: 'beam', colour: '#fff1a8', charges: [4, 8], freq: 1, depth: [1, 15],
    desc: 'A ray of daylight that leaves its path lit for good, and sears creatures of shadow.',
    zap(g, z) {
      g.lightPath(z.path);
      g.msg('A ray of daylight floods the passage.', 'magic');
      for (const m of z.monsters) {
        if (!g.mdef(m).shadow) continue;
        g.msg(`${g.name(m, true)} shrieks in the light!`, 'hit');
        g.damage(m, g.rng.roll('3d6'), 'light', g.player);
      }
    } },

  // ---- relics: one of a kind, each made at most once a run ----
  // Five are carried by the uniques (see monsters.js); the rest (`vault` weight)
  // can turn up in treasure vaults.
  { id: 'r_blade', kind: 'weapon', value: 700, relic: true, name: 'Hungering Blade', glyph: ')', colour: '#ff6a7a', dmg: '1d8', acc: 8, depth: [4, 15], freq: 0,
    found: 'The black steel is warm, and faintly hungry.',
    desc: 'Grisk Lampjaw’s black sword. It drinks from what it kills: every 8 kills made while you wield it sharpen it by +1, up to +5.',
    onKill(g, it) {
      if (it !== g.equipped('weapon')) return;
      it.fed = (it.fed || 0) + 1;
      if (it.fed % 8 || (it.grown || 0) >= 5) return;
      it.grown = (it.grown || 0) + 1;
      it.ench = (it.ench || 0) + 1;
      g.msg(`The Hungering Blade drinks deep, and grows keener (+${it.ench}).`, 'magic');
      g.fx.push({ t: 'relic', x: g.player.x, y: g.player.y, colour: '#ff6a7a' });
    } },
  { id: 'r_bell', kind: 'tool', value: 600, relic: true, keep: true, name: 'Drowned Bell', glyph: '¤', colour: '#7fc8d8', depth: [6, 15], freq: 0,
    found: 'Green bronze, still dripping. It wants to be rung.',
    desc: 'Old Tollan’s bell. Ring it (use it) and every creature within 8 tiles (even sleepers, rudely woken) flees in terror for 10 turns. The Warden is not impressed. It hums for 200 turns after each ring.',
    label: (g, it) => ((it.ready || 0) > g.s.turn ? '(humming)' : ''),
    use(g, it) {
      if ((it.ready || 0) > g.s.turn) { g.msg(`The bell is still humming. It will be ready in ${it.ready - g.s.turn} turns.`, 'dim'); return false; }
      it.ready = g.s.turn + 200;
      const p = g.player;
      let n = 0;
      for (const m of g.s.monsters) {
        if (m.hp <= 0 || m.disguised) continue;
        const d = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
        if (d > 8 || g.mdef(m).boss) continue;
        delete m.status.rallied;
        g.addStatus(m, 'afraid', 10);
        m.asleep = false; m.hunting = true;
        n++;
      }
      g.msg(n ? 'You ring the Drowned Bell. DOOONG. Everything near you flees from the sound!' : 'You ring the Drowned Bell. DOOONG. The note rolls away into the dark.', 'magic');
      g.fx.push({ t: 'toll', x: p.x, y: p.y, colour: '#7fc8d8' });
    } },
  { id: 'r_wick', kind: 'charm', value: 650, relic: true, name: 'Queen’s Wick', glyph: '=', colour: '#ffe08a', light: 1, oilSave: 0.4, depth: [8, 15], freq: 0,
    found: 'It still remembers every flame it ever stole.',
    desc: 'Mother Wick’s crown-candle, threaded through a ring. Your lantern shines 1 tile further and burns oil 40% slower.' },
  { id: 'r_mirror', kind: 'armour', value: 700, relic: true, name: 'Mirrorplate', glyph: '[', colour: '#d8ecff', ac: 6, dodge: -6, deflect: 0.35, depth: [10, 15], freq: 0,
    found: 'Your lantern looks back at you from every plate.',
    desc: 'Sir Hollowglass’s polished armour. Good protection, and it flings a third of the stones, spit and curses aimed at you back at whoever sent them.' },
  { id: 'r_wreath', kind: 'charm', value: 650, relic: true, name: 'Wreath of Heartmoss', glyph: '=', colour: '#9ae05a', mossRegen: 3, poisonImmune: true, depth: [12, 15], freq: 0,
    found: 'The moss on it is alive, and glows faintly at your touch.',
    desc: 'A circlet of living moss from Velvetcap’s heart. Poison cannot touch you, and you heal three times as fast while you stand on glowing, moss-lit ground.' },
  { id: 'r_lens', kind: 'charm', value: 600, relic: true, vault: 1, name: 'Ninefold Lens', glyph: '=', colour: '#c9f0ff', light: 1, doorLight: true, depth: [3, 14], freq: 0,
    found: 'Nine panes of glass, ground thinner than a breath.',
    desc: 'A lamplighter’s lens. Your lantern shines 1 tile further, and its light passes through closed doors, so you see what waits behind them. (So does what waits.)' },
  { id: 'r_cloak', kind: 'armour', value: 650, relic: true, vault: 1, name: 'Gloamcloak', glyph: '[', colour: '#8a7fd8', ac: 3, dodge: 4, stealth: 1, shroud: true, depth: [3, 14], freq: 0,
    found: 'It is darker than the dark it was lying in.',
    desc: 'A cloak woven from the dark between streetlamps. Light armour; sleeping monsters wake less often, and while your lantern is shuttered (or out) nothing can see you unless it is right beside you.' },
  { id: 'r_ember', kind: 'charm', value: 650, relic: true, vault: 1, name: 'Ember Heart', glyph: '=', colour: '#ff8a3d', oilHeal: 0.25, depth: [5, 14], freq: 0,
    found: 'A coal that never cools, in a cage of brass.',
    desc: 'While you are hurt, a quarter of the oil your lantern burns (or that wisps drink from it) comes back to you as health.' },

  // ---- other ----
  { id: 'oil', kind: 'oil', value: 12, name: 'flask of oil', glyph: '¡', colour: '#ffb347', freq: 5, depth: [1, 15], stack: true, known: true,
    desc: 'Refills your lantern. Or throw it to set things on fire.',
    use(g) { const p = g.player; if (p.oil >= p.maxOil - 20) { g.msg('Your lantern is already full.'); return false; } p.oil = Math.min(p.maxOil, p.oil + Math.round(OIL_FLASK * (g.trait?.('oilGain') || 1))); p.lanternOn = true; g.msg('You refill your lantern. The light swells.', 'good'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { g.damage(m, g.rng.roll('2d4'), 'fire', g.player); if (m.hp > 0) g.addStatus(m, 'burning', 3); }, '#ffb347'); } },
  { id: 'gold', kind: 'gold', value: 1, name: 'gold', glyph: '$', colour: '#ffd34d', freq: 12, depth: [1, 15], known: true, desc: 'Old city coins. Spend them in Emberwell; every coin you find also counts towards your score.' },
  { id: 'dawnstone', kind: 'quest', value: 0, name: 'the Dawnstone', glyph: '✹', colour: '#fff1a8', freq: 0, depth: [99, 99], known: true, desc: 'The lost light of the city. Take it, and the descent is won.' },
];

// Used to disguise unidentified potions and scrolls. Shuffled per run.
export const POTION_LOOKS = [
  ['amber', '#e0a040'], ['crimson', '#e0445a'], ['murky', '#7a8a5a'], ['violet', '#a070e0'], ['cerulean', '#4aa0f0'],
  ['bubbling', '#9ae05a'], ['milky', '#e8e4d8'], ['smoky', '#8a8a96'], ['glittering', '#f0e070'], ['inky', '#5a6aa0'],
];
// Used to disguise unidentified wands: [material, colour]. Shuffled per run.
export const WAND_WOODS = [
  ['oak', '#b98a5a'], ['ash', '#d8cfc0'], ['bone', '#efe6d2'], ['yew', '#9a6a3a'], ['iron', '#a9b0b8'],
  ['silver', '#d0dce8'], ['ebony', '#7a6a8a'], ['copper', '#e08a5a'], ['ivory', '#fff4dc'], ['thorn', '#8fbf5a'],
  ['driftwood', '#a8a090'], ['crystal', '#d8c8ff'],
];
export const SCROLL_WORDS = ['ZUN FEL', 'OKRA VEX', 'MAL THOR', 'IXI DUNE', 'PEL ROAK', 'SOTH AMA', 'VORN EK', 'TALU KIIR', 'ORM BAEL', 'NEX YURA', 'QUA LORN'];
