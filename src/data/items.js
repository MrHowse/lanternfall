// Item definitions. `value` is the item's worth in gold: shops charge about that
// and pay 30-35% of it (see itemValue in src/town.js for the default when it is missing).
// Kinds: weapon, armour, ring, charm, potion, scroll, wand, staff, ammo, oil, gold, quest, tool.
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
// Weapons may carry an `art` (src/data/arts.js, src/arts.js): { kind: 'shove',
// chance } knocks a foe back on a blow that lands; { kind: 'hook', reach? } reaches
// two tiles with v and pulls what it hits a step closer.
//
// Relics (relic: true) are one-of-a-kind items. See MODDING.md, "Relics", for
// their fields (vault, found, label, keep, onKill, onTurn and the stat flags).

import { STAFF } from './staves.js';

// Turns of light in one flask of lamp oil.
export const OIL_FLASK = 350;


export const ITEMS = [
  // ---- weapons: dmg dice, acc bonus ----
  { id: 'dagger', kind: 'weapon', value: 30, name: 'dagger', glyph: ')', colour: '#cfd6dd', dmg: '1d4', acc: 15, depth: [1, 6], freq: 5, desc: 'Quick and accurate. Good for throwing too.' },
  { id: 'shortsword', kind: 'weapon', value: 60, name: 'short sword', glyph: ')', colour: '#dfe6ee', dmg: '1d6', acc: 8, depth: [1, 8], freq: 5, desc: 'A reliable blade.' },
  { id: 'mace', kind: 'weapon', value: 85, name: 'mace', glyph: ')', colour: '#b9a58a', dmg: '1d8', acc: 0, depth: [2, 10], freq: 4, art: { kind: 'shove', chance: 0.35 }, desc: 'A flanged head on an iron haft. A good blow knocks things back.' },
  { id: 'axe', kind: 'weapon', value: 130, name: 'war axe', glyph: ')', colour: '#d0b090', dmg: '1d10', acc: -5, depth: [4, 14], freq: 4, desc: 'Heavy and brutal.' },
  { id: 'spear', kind: 'weapon', value: 115, name: 'long spear', glyph: '/', colour: '#c9b38a', dmg: '2d4', acc: 5, depth: [3, 12], freq: 3, desc: 'Steady damage, easy to aim.' },
  { id: 'hammer', kind: 'weapon', value: 180, name: 'great hammer', glyph: ')', colour: '#a9a9b8', dmg: '2d6', acc: -10, depth: [6, 15], freq: 3, art: { kind: 'shove', chance: 0.6 }, desc: 'Slow to swing, crushing when it lands, and what it lands on usually goes backwards.' },
  { id: 'greatsword', kind: 'weapon', value: 240, name: 'greatsword', glyph: ')', colour: '#e8f0ff', dmg: '2d7', acc: -5, depth: [9, 15], freq: 2, desc: 'A blade taller than a goblin.' },

  { id: 'lamphook', kind: 'weapon', value: 95, name: 'lamphook', glyph: '/', colour: '#e0b870', dmg: '2d3', acc: 6, depth: [2, 9], freq: 2, art: { kind: 'hook' }, desc: 'A lamplighter’s long pole with a hooked iron head. It was made for reaching wicks; it reaches throats just as well, and drags them closer.' },
  { id: 'needle', kind: 'weapon', value: 150, name: 'needle blade', glyph: ')', colour: '#e8f4ff', dmg: '1d5', acc: 22, depth: [3, 12], freq: 2, desc: 'A thin, whippy duelling blade. It rarely misses, and rarely does much when it lands.' },
  { id: 'cleaver', kind: 'weapon', value: 200, name: 'sump cleaver', glyph: ')', colour: '#b8a890', dmg: '1d12', acc: -8, depth: [5, 13], freq: 2, desc: 'A butcher’s blade from the drowned market, heavy as a shovel. Wild, but it can split a shell.' },

  // ---- the variety sweep, item 4: arms with a gift (src/arms.js, src/data/arms.js) ----
  //   burn     chance a blow that lands sets the foe alight     chill   chance it bites with cold (slows)
  //   dazzle   chance it dazzles the foe (the Flash's rules)     dawnBane  extra light damage (dice) to shy and shadow things
  //   oilDrink oil back into your lantern when a blow kills      ambush  added to the from-the-dark multiplier
  //   thorns   (armour) up to this much back to what hits you    resist  (armour) { kind: share } less damage of that kind
  // Any worn field (light, notice, dodge, oilSave...) works on a weapon or armour too: a trade-off.
  { id: 'brand', kind: 'weapon', value: 70, name: 'tallow brand', glyph: ')', colour: '#ffb060', dmg: '1d6', acc: 4, burn: 0.25, notice: 1, depth: [1, 8], freq: 3,
    desc: 'A club with its head wrapped in tallow rag and lit. A quarter of the blows that land set the foe alight. The flame shows you too: things notice you from 1 tile further while your lantern is lit.' },
  { id: 'wickknife', kind: 'weapon', value: 65, name: 'wick-knife', glyph: ')', colour: '#ffd27a', dmg: '1d4', acc: 14, oilDrink: 12, depth: [1, 9], freq: 3,
    desc: 'A lamplighter’s trimming knife, hollow along the spine. Quick and accurate, and a blow that kills runs 12 oil back into your lantern.' },
  { id: 'pole', kind: 'weapon', value: 70, name: 'ferryman’s pole', glyph: '/', colour: '#a89070', dmg: '1d6', acc: 6, dodge: 6, art: { kind: 'shove', chance: 0.25 }, depth: [1, 9], freq: 3,
    desc: 'A long ash pole from the Bellwater ferries. It keeps things at arm’s length: +6 dodge while you hold it, and a blow that lands sometimes pushes the foe back.' },
  { id: 'gaff', kind: 'weapon', value: 140, name: 'canal gaff', glyph: '/', colour: '#9ab0b8', dmg: '1d8', acc: 2, art: { kind: 'hook' }, depth: [4, 13], freq: 2,
    desc: 'A boatman’s iron hook on a stout pole, heavier than a lamphook. It reaches two tiles (v) and drags what it catches closer.' },
  { id: 'thurible', kind: 'weapon', value: 150, name: 'thurible flail', glyph: ')', colour: '#e8d8a0', dmg: '2d4', acc: -4, dazzle: 0.25, depth: [3, 12], freq: 2,
    desc: 'A brass censer on a chain, its coals still glowing. A quarter of the blows that land dazzle the foe, as a Flash would.' },
  { id: 'gloamsteel', kind: 'weapon', value: 160, name: 'gloamsteel dirk', glyph: ')', colour: '#8a7fd8', dmg: '1d6', acc: 10, ambush: 1, light: -1, depth: [3, 13], freq: 2,
    desc: 'A blade blackened in lampsoot. Striking from the dark it deals three times the damage, not twice. It drinks a little of your light: your lantern shines 1 tile shorter.' },
  { id: 'icepick', kind: 'weapon', value: 170, name: 'rime pick', glyph: ')', colour: '#bfe6ff', dmg: '1d7', acc: 4, chill: 0.25, depth: [4, 13], freq: 2,
    desc: 'An ice-cutter’s pick from the cold cisterns, always beaded with frost. A quarter of the blows that land bite with cold: a little more damage, and the foe is slowed.' },
  { id: 'dawnedge', kind: 'weapon', value: 280, name: 'dawnlight sabre', glyph: ')', colour: '#fff1a8', dmg: '1d8', acc: 8, dawnBane: '2d6', depth: [6, 15], freq: 1,
    desc: 'A sabre with a core of lampglass that holds the light. Every blow that lands on a shy or shadow thing sears it for 2d6 more.' },
  { id: 'kilnblade', kind: 'weapon', value: 260, name: 'kiln-blade', glyph: ')', colour: '#ff7a3a', dmg: '2d5', acc: 0, burn: 0.35, oilSave: -0.2, depth: [6, 15], freq: 2,
    desc: 'A broad blade from the Wickworks, kept hot by a channel of lamp oil. A third of the blows that land set the foe alight. It feeds from your lantern: a fifth more oil burnt.' },
  { id: 'bellmaul', kind: 'weapon', value: 300, name: 'tolling maul', glyph: ')', colour: '#c8a860', dmg: '2d8', acc: -15, art: { kind: 'shove', chance: 0.5 }, notice: 2, depth: [9, 15], freq: 1,
    desc: 'A bell-founder’s maul. It hits like a falling bell and half the blows that land knock the foe back, but every swing rings: things notice you from 2 tiles further while your lantern is lit.' },

  // ---- launchers: wield one and shoot (v) its ammunition. Clumsy in melee. ----
  //   launcher   the ammunition it shoots ('stone', 'arrow', 'bolt')
  //   range      how far it shoots;  shotBonus  added to every shot's damage
  //   reload     extra time a shot takes (100 = a whole turn)
  //   oilShot    lantern oil each shot burns; the shot sets its target alight
  { id: 'sling', kind: 'weapon', value: 40, name: 'sling', glyph: '}', colour: '#c9b38a', dmg: '1d2', acc: 0, launcher: 'stone', range: 7, shotBonus: 0, depth: [1, 8], freq: 2,
    desc: 'A leather cup on two cords. Shoots sling stones (v). Light, cheap and better than nothing.' },
  { id: 'shortbow', kind: 'weapon', value: 120, name: 'hunting bow', glyph: '}', colour: '#b98a5a', dmg: '1d2', acc: 5, launcher: 'arrow', range: 9, shotBonus: 1, depth: [2, 12], freq: 1,
    desc: 'A short bow of laminated horn. Shoots arrows (v) a long way.' },
  { id: 'crossbow', kind: 'weapon', value: 230, name: 'latch crossbow', glyph: '}', colour: '#a9b0b8', dmg: '1d3', acc: 10, launcher: 'bolt', range: 8, shotBonus: 3, reload: 50, depth: [5, 15], freq: 1,
    desc: 'A heavy crossbow with a ratchet latch. Shoots bolts (v) that hit very hard, but each shot takes half a turn longer to wind.' },
  { id: 'wickbow', kind: 'weapon', value: 340, name: 'wickbow', glyph: '}', colour: '#ffb347', dmg: '1d3', acc: 5, launcher: 'arrow', range: 9, shotBonus: 2, oilShot: 6, depth: [7, 15], freq: 1,
    desc: 'A lamplighter’s bow with a burning wick in the grip. Every arrow it shoots (v) is lit on the way past, setting what it hits alight, and burns 6 oil from your lantern.' },
  { id: 'latchling', kind: 'weapon', value: 170, name: 'hand latch', glyph: '}', colour: '#b8c0c8', dmg: '1d3', acc: 8, launcher: 'bolt', range: 6, shotBonus: 1, depth: [3, 12], freq: 1,
    desc: 'A crossbow small enough for one hand, wound by a thumb-latch. Shoots crossbow bolts (v) without the big crossbow’s slow winding, though not as far or as hard.' },
  { id: 'spirebow', kind: 'weapon', value: 320, name: 'spire longbow', glyph: '}', colour: '#d8b880', dmg: '1d2', acc: 0, launcher: 'arrow', range: 12, shotBonus: 3, dodge: -5, depth: [8, 15], freq: 1,
    desc: 'A bow as tall as the bell-ringers who used it. Shoots arrows (v) very far and very hard, but you stand braced to draw it: -5 dodge while you hold it.' },

  // ---- armour: ac, dodge penalty ----
  { id: 'leather', kind: 'armour', value: 40, name: 'leather armour', glyph: '[', colour: '#a8784a', ac: 2, dodge: 0, depth: [1, 6], freq: 5, desc: 'Light and quiet.' },
  { id: 'studded', kind: 'armour', value: 85, name: 'studded leather', glyph: '[', colour: '#b98a5a', ac: 3, dodge: -2, depth: [2, 9], freq: 4, desc: 'Leather with iron rivets.' },
  { id: 'chain', kind: 'armour', value: 170, name: 'chain mail', glyph: '[', colour: '#b8c0c8', ac: 4, dodge: -5, depth: [4, 12], freq: 4, desc: 'Good protection, a little heavy.' },
  { id: 'scale', kind: 'armour', value: 250, name: 'scale armour', glyph: '[', colour: '#9fb8a8', ac: 5, dodge: -8, depth: [7, 15], freq: 3, desc: 'Overlapping plates of horn.' },
  { id: 'plate', kind: 'armour', value: 380, name: 'plate armour', glyph: '[', colour: '#e0e6ee', ac: 7, dodge: -15, depth: [10, 15], freq: 2, desc: 'Nearly impervious, very hard to dodge in.' },

  { id: 'oilskin', kind: 'armour', value: 75, name: 'oilskin coat', glyph: '[', colour: '#8a9a6a', ac: 2, dodge: 3, depth: [1, 8], freq: 2, desc: 'A waxed coat that sheds water and the worst of a blade. Light enough to dodge in.' },
  { id: 'brigandine', kind: 'armour', value: 300, name: 'riveted brigandine', glyph: '[', colour: '#a8786a', ac: 5, dodge: -4, depth: [6, 14], freq: 2, desc: 'Steel plates riveted inside canvas. Nearly as tough as scale, and far easier to move in.' },
  // The variety sweep, item 4: armour with a gift or a price (src/arms.js).
  { id: 'lampcoat', kind: 'armour', value: 110, name: 'lamplighter’s coat', glyph: '[', colour: '#e0b870', ac: 2, dodge: 2, light: 1, depth: [1, 8], freq: 2,
    desc: 'A long coat lined with brass foil, the lamplighters’ own. Light armour, and the foil throws your lantern 1 tile further.' },
  { id: 'inkcloak', kind: 'armour', value: 140, name: 'inkweave cloak', glyph: '[', colour: '#5a5a8a', ac: 1, dodge: 6, stealth: 0.5, light: -1, depth: [2, 12], freq: 2,
    desc: 'A cloak dyed in inkdark. Easy to dodge in, and sleeping things wake less often, but it drinks the light: your lantern shines 1 tile shorter.' },
  { id: 'kilnapron', kind: 'armour', value: 160, name: 'kiln apron', glyph: '[', colour: '#b0704a', ac: 3, dodge: -2, resist: { fire: 0.5, burning: 0.5 }, depth: [3, 12], freq: 2,
    desc: 'A thick hide apron from the Wickworks kilns. Fire and flames on you hurt half as much.' },
  { id: 'barbed', kind: 'armour', value: 150, name: 'barbed jerkin', glyph: '[', colour: '#a08060', ac: 3, dodge: -3, thorns: 4, depth: [3, 12], freq: 2,
    desc: 'Leather sewn thick with fish-hooks and nails. Whatever hits you hand to hand takes 1-4 back.' },
  { id: 'bellmail', kind: 'armour', value: 200, name: 'bell-bronze mail', glyph: '[', colour: '#c8a860', ac: 6, dodge: -6, notice: 2, stealth: -0.3, depth: [5, 14], freq: 2,
    desc: 'Mail cast from melted city bells: nearly as tough as plate for a third of the weight, but it chimes. Things notice you from 2 tiles further while your lantern is lit, and sleepers wake more often.' },
  { id: 'mossback', kind: 'armour', value: 300, name: 'mossback hauberk', glyph: '[', colour: '#7ab060', ac: 4, dodge: -6, regen: 1.25, depth: [6, 15], freq: 1,
    desc: 'Chain grown through with living moss from Rootward. It keeps your wounds damp and clean: you heal a quarter faster.' },
  { id: 'glasscale', kind: 'armour', value: 320, name: 'glass-scale coat', glyph: '[', colour: '#d8ecff', ac: 4, dodge: -5, deflect: 0.2, depth: [7, 15], freq: 1,
    desc: 'Scales of thick lampglass on a leather back. Like the Mirrorplate in miniature, it flings a fifth of the stones, spit and bolts aimed at you back at whoever sent them.' },
  { id: 'wardiron', kind: 'armour', value: 460, name: 'warden’s iron', glyph: '[', colour: '#8a9098', ac: 8, dodge: -16, notice: 1, depth: [11, 15], freq: 1,
    desc: 'Black plate from the old Watch, heavier than anything the smiths still make. The best armour in the city, very hard to dodge in, and it scrapes: things notice you from 1 tile further while your lantern is lit.' },

  // ---- rings (two worn at once: kind 'ring') and charms (one at a time) ----
  { id: 'ring_regen', kind: 'ring', value: 280, name: 'ring of mending', glyph: '=', colour: '#ff8fa3', regen: 2, depth: [3, 15], freq: 2, desc: 'You heal twice as fast.' },
  { id: 'ring_light', kind: 'ring', value: 190, name: 'ring of daylight', glyph: '=', colour: '#ffe27a', light: 2, depth: [2, 15], freq: 2, desc: 'Your lantern shines 2 tiles further (1 at Wick).' },
  { id: 'ring_might', kind: 'ring', value: 320, name: 'ring of might', glyph: '=', colour: '#ff9a5a', dmgBonus: 2, depth: [4, 15], freq: 2, desc: '+2 damage on every blow you land hand to hand (not shots or throws).' },
  { id: 'ring_ward', kind: 'ring', value: 230, name: 'ring of warding', glyph: '=', colour: '#8fd0ff', ac: 2, depth: [3, 15], freq: 2, desc: '+2 armour.' },
  { id: 'ring_shadow', kind: 'ring', value: 300, name: 'ring of shadows', glyph: '=', colour: '#b0a0ff', dodge: 12, stealth: 1, depth: [5, 15], freq: 2, desc: '+12 dodge, and sleeping monsters wake half as often.' },

  { id: 'locket_cinder', kind: 'charm', value: 220, name: 'cinder locket', glyph: '"', colour: '#ff9a5a', oilSave: 0.25, light: 1, depth: [2, 15], freq: 2, desc: 'A locket holding a coal that never goes out. Your lantern shines 1 tile further (not at Wick) and burns a quarter less oil.' },
  { id: 'brooch_hare', kind: 'charm', value: 240, name: 'harebone brooch', glyph: '"', colour: '#e8e0d0', dodge: 8, dmgBonus: 1, depth: [4, 15], freq: 2, desc: 'A brooch of tiny bones, worn by the city’s runners. +8 dodge and +1 damage hand to hand.' },

  // ---- potions ----
  // freq 10, oil 8 and gold 19 (were 6, 5 and 12): the variety sweep (item 7) added
  // about 80 items to the loot, which thinned healing, oil and gold to about 60% of
  // their old share of a level's finds; these bring them back near it (roadmap.md).
  { id: 'p_heal', kind: 'potion', value: 80, name: 'potion of healing', glyph: '!', freq: 10, depth: [1, 15],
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
    desc: 'Lets you sense every creature on this level for a while, but not a mimic lying still in its disguise.',
    use(g) { g.addStatus(g.player, 'mind', 40); g.msg('You feel every heartbeat on this level.', 'good'); } },
  { id: 'p_fire', kind: 'potion', foul: true, value: 45, name: 'potion of fire', glyph: '!', freq: 4, depth: [2, 15],
    desc: 'Liquid flame. Far better thrown than drunk.',
    use(g) { g.addStatus(g.player, 'burning', 4); g.msg('You burst into flames!', 'bad'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { g.damage(m, g.rng.roll('2d6'), 'fire', g.player); if (m.hp > 0) g.addStatus(m, 'burning', 4); }, '#ff8a3d'); } },
  { id: 'p_confuse', kind: 'potion', foul: true, value: 25, name: 'potion of confusion', glyph: '!', freq: 4, depth: [2, 15],
    desc: 'Scrambles the senses. Thrown, it confuses everything it splashes.',
    use(g) { g.addStatus(g.player, 'confused', 8); g.msg('The walls swim around you.', 'bad'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { if (m !== g.player && g.mdef(m).boss) { g.msg(`${g.seenName(m, true)} shakes off the spell.`, 'warn'); return; } g.addStatus(m, 'confused', 10); }, '#d48bff'); } },
  { id: 'p_sleep', kind: 'potion', foul: true, value: 25, name: 'potion of slumber', glyph: '!', freq: 3, depth: [3, 15],
    desc: 'Puts the drinker to sleep. Thrown, it does the same to monsters.',
    use(g) { g.addStatus(g.player, 'asleep', 6); g.msg('You collapse into a deep sleep...', 'bad'); },
    thrown(g, x, y) {
      g.splash(x, y, 1, (m) => {
        if (m === g.player) g.addStatus(m, 'asleep', 6);
        else if (g.mdef(m).boss) { g.provoke(m); g.msg(`${g.seenName(m, true)} shrugs off the drowse.`, 'warn'); } // as the wand of drowsing
        else { m.asleep = true; m.hunting = false; m.target = null; }
      }, '#8fb8ff');
    } },

  { id: 'p_lampblood', kind: 'potion', value: 60, name: 'potion of lampblood', glyph: '!', freq: 2, depth: [1, 15],
    desc: 'Thick, glowing and faintly sweet. Drunk, it pours 600 oil back into your lantern and warms you a little. Thrown, it bursts into a pool of light that never fades.',
    use(g) { const p = g.player; p.oil = Math.min(p.maxOil, p.oil + 600); p.lanternOn = true; g.heal(p, 5); g.msg('Light runs down your arm into the lantern. It flares up bright.', 'good'); },
    thrown(g, x, y) { g.lightArea(x, y, 3); } },
  { id: 'p_cleanse', kind: 'potion', value: 45, name: 'potion of cleansing', glyph: '!', freq: 2, depth: [1, 15],
    desc: 'Clear as rainwater. Washes away poison, flames, confusion and sluggishness, and heals a little.',
    use(g) { const p = g.player; for (const k of ['poison', 'burning', 'confused', 'slow']) delete p.status[k]; g.heal(p, 8); g.msg('You feel clean right through.', 'good'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { for (const k of ['poison', 'burning', 'confused', 'slow']) delete m.status[k]; }, '#bfe6ff'); } },
  { id: 'p_unseen', kind: 'potion', value: 110, name: 'potion of the unseen', glyph: '!', freq: 1, depth: [3, 15],
    desc: 'For 20 turns nothing that is not already next to you can see you. Monsters lose track of you.',
    use(g) {
      g.addStatus(g.player, 'invisible', 20);
      const p = g.player;
      // Anything further off than arm's reach loses you at once.
      for (const m of g.s.monsters) if (Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) > 1) { m.hunting = false; m.target = null; m.lost = 0; }
      g.msg('Your hands fade until you can see the floor through them.', 'good');
    } },

  // ---- scrolls ----
  { id: 's_teleport', kind: 'scroll', value: 55, name: 'scroll of teleportation', glyph: '?', freq: 5, depth: [1, 15],
    desc: 'Moves you to a random place on this level.',
    use(g) { g.teleportPlayer(); g.msg('Space folds and you are elsewhere.', 'magic'); } },
  { id: 's_map', kind: 'scroll', value: 45, name: 'scroll of mapping', glyph: '?', freq: 4, depth: [1, 15],
    desc: 'Maps this level, including the stairs.',
    use(g) { g.revealMap(); g.msg('A map of the level etches itself into your memory.', 'magic'); } },
  { id: 's_weapon', kind: 'scroll', value: 160, name: 'scroll of honing', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Permanently improves your wielded weapon by +1.',
    use(g) { const w = g.equipped('weapon'); if (!w) { g.msg('Your fists tingle briefly.', 'magic'); return; } w.ench = (w.ench || 0) + 1; g.msg(`Your ${g.itemName(w)} gleams.`, 'magic'); } },
  { id: 's_armour', kind: 'scroll', value: 160, name: 'scroll of tempering', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Permanently improves your worn armour by +1.',
    use(g) { const a = g.equipped('armour'); if (!a) { g.msg('Your skin hardens, then softens again.', 'magic'); return; } a.ench = (a.ench || 0) + 1; g.msg(`Your ${g.itemName(a)} hardens.`, 'magic'); } },
  { id: 's_fear', kind: 'scroll', value: 60, name: 'scroll of dread', glyph: '?', freq: 3, depth: [2, 15],
    desc: 'Every monster in sight flees in terror.',
    use(g) { for (const m of g.monstersInSight()) if (!g.harmless(m) && !g.mdef(m).boss) g.addStatus(m, 'afraid', 15); g.msg('A terrible shriek echoes from the page.', 'magic'); } },
  { id: 's_lightning', kind: 'scroll', shock: true, value: 90, name: 'scroll of storms', glyph: '?', freq: 3, depth: [3, 15],
    desc: 'Lightning strikes every monster in sight. Anything standing in water passes it on through the water, to you as well if you are in it.',
    use(g) { const ms = g.monstersInSight().filter((m) => !g.harmless(m)); if (!ms.length) g.msg('Lightning crackles harmlessly around you.', 'magic'); for (const m of ms) { g.fx.push({ t: 'bolt', x: m.x, y: m.y }); g.damage(m, g.rng.roll('3d6'), 'lightning', g.player); } } },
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
    desc: 'Puts 2 to 4 charges back into every wand you carry, and fills every staff.',
    use(g) {
      const st = g.player.inv.filter((it) => g.isStaff?.(it) && (it.charges || 0) < g.staffMax(it)).length, w = g.rechargeWands() - st;
      const what = [w ? `your wand${w > 1 ? 's' : ''}` : '', st ? `your ${st > 1 ? 'staves' : 'staff'}` : ''].filter(Boolean).join(' and ');
      g.msg(what ? `Power crackles into ${what}.` : 'The page hums, looking for a wand or a staff to fill. You have none that needs it.', 'magic');
    } },

  { id: 's_binding', kind: 'scroll', value: 70, name: 'scroll of binding', glyph: '?', freq: 2, depth: [2, 15],
    desc: 'Grey threads lash every monster in sight, slowing it for 12 turns.',
    use(g) { const ms = g.monstersInSight().filter((m) => !g.harmless(m)); for (const m of ms) if (!g.mdef(m).boss) g.addStatus(m, 'slow', 12); g.msg(ms.length ? 'Grey threads leap from the page and wind around your foes.' : 'Grey threads leap from the page, find nothing, and fall.', 'magic'); } },
  { id: 's_kindling', kind: 'scroll', value: 80, name: 'scroll of kindling', glyph: '?', freq: 2, depth: [3, 15],
    desc: 'A ring of fire bursts out around you, burning every creature within 2 tiles (but not you).',
    use(g) {
      const p = g.player;
      g.msg('The page catches, and a ring of fire rolls out from you!', 'magic');
      g.splash(p.x, p.y, 2, (m) => { if (m === p) return; g.damage(m, g.rng.roll('2d5'), 'fire', p); if (m.hp > 0) g.addStatus(m, 'burning', 3); }, '#ff8a3d');
    } },
  { id: 's_naming', kind: 'scroll', value: 90, name: 'scroll of naming', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Tells you what every unknown potion, scroll and wand in your pack is, and the truth of every untried piece of gear (its plus, affix and any curse).',
    use(g) {
      const kinds = g.unknownKinds().filter((id) => id !== 's_naming'), gear = g.veiledGear?.() || [];
      for (const id of kinds) g.identify(id);
      for (const it of gear) g.unveil(it, true);
      const names = [...kinds.map((id) => g.reg.item[id].name), ...gear.map((it) => g.itemName(it))];
      g.msg(names.length ? `The page whispers names: ${names.join('; ')}.` : 'The page whispers, but you already know everything you carry.', 'magic');
    } },
  // Light curses (src/curses.js): lifts every curse in your pack.
  { id: 's_absolve', kind: 'scroll', value: 90, name: 'scroll of absolution', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Lifts the curse from every cursed piece of gear you wear or carry, so it can come off.',
    use(g) { if (!g.liftCurses()) g.msg('A white light runs over your gear, finds nothing holding on, and fades.', 'magic'); } },

  // Spell scrolls (the variety sweep, item 3): the staves' effects, once, on everything near.
  { id: 's_lampblack', kind: 'scroll', value: 85, name: 'scroll of lampblack', glyph: '?', freq: 2, depth: [2, 15],
    desc: 'Throws a hood of dark over every creature in sight: each loses track of you, and for 10 turns cannot pick you out unless it is right beside you. Blind hunters and the great ones shrug it off.',
    use(g) {
      const ms = g.monstersInSight().filter((m) => !g.harmless(m));
      let n = 0;
      for (const m of ms) if (g.hoodMonster(m, STAFF.hood) === true) n++;
      g.msg(n ? `Soot pours off the page and folds over ${n === 1 ? 'the eyes of the thing' : `the eyes of ${n} creatures`} watching you. They have lost you.` : 'Soot pours off the page, finds no eyes to cover, and settles.', 'magic');
    } },
  { id: 's_undertow', kind: 'scroll', value: 60, name: 'scroll of the undertow', glyph: '?', freq: 2, depth: [2, 15],
    desc: 'A surge of black water bursts out around you and knocks every creature within 2 tiles two steps away: into walls, into each other, over edges. The great ones keep their feet.',
    use(g) {
      const p = g.player, near = g.s.monsters.filter((m) => m.hp > 0 && !m.disguised && !g.harmless(m) && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 2)
        .sort((a, b) => Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)) - Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)));
      g.fx.push({ t: 'surge', x: p.x, y: p.y, r: 2 });
      g.msg(near.length ? 'Black water bursts from the page and throws everything back!' : 'Black water bursts from the page, slaps the walls and drains away.', 'magic');
      for (const m of near) if (m.hp > 0) { g.provoke(m); g.surgeAway(m, 2); }
    } },
  { id: 's_hoarfrost', kind: 'scroll', value: 80, name: 'scroll of hoarfrost', glyph: '?', freq: 2, depth: [4, 15],
    desc: 'Frost bursts out to 3 tiles around you: every creature it reaches takes 2-8 cold and is slowed for 4 turns, and water there freezes hard for 12 turns (anything swimming in it, you too, is forced out).',
    use(g) {
      const p = g.player, hit = g.s.monsters.filter((m) => m.hp > 0 && !m.disguised && !g.harmless(m) && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 3 && g.blastReaches(p.x, p.y, m.x, m.y));
      g.msg(hit.length ? 'Frost bursts from the page and bites everything near you!' : 'Frost bursts from the page and whitens the floor.', 'magic');
      g.freezeWater?.(g.cellsNear(p.x, p.y, 3).filter(([x, y]) => g.blastReaches(p.x, p.y, x, y)), STAFF.rimeTurns, 'frost');
      if (!g.s.over) for (const m of hit) if (m.hp > 0) { g.provoke(m); g.chillMonster(m, g.rng.roll('2d4')); }
    } },

  // ---- wands: zapped at a target, a turn per charge ----
  { id: 'w_sparks', kind: 'wand', shock: true, value: 120, name: 'wand of sparks', glyph: '¦', shape: 'bolt', bolt: '*', colour: '#ffe27a', charges: [4, 8], freq: 1, depth: [1, 15],
    desc: 'A crackling bolt that strikes the first creature in its path for 2-12 damage. If that creature stands in water, the water carries half of it to everything else in it, you included.',
    zap(g, z) {
      if (!z.target) { g.msg('Sparks crackle away into the dark.', 'magic'); return; }
      g.msg(`Sparks burst over ${g.seenName(z.target)}!`, 'hit'); // sparks light the dark: seen, whatever they strike
      g.damage(z.target, g.rng.roll('2d6'), 'lightning', g.player);
    },
    reflected(g, m) { g.damage(g.player, g.rng.roll('2d6'), 'lightning', m); } },
  { id: 'w_lightning', kind: 'wand', shock: true, value: 260, name: 'wand of lightning', glyph: '¦', shape: 'beam', jag: true, colour: '#bfe6ff', charges: [3, 6], freq: 1, depth: [6, 15],
    desc: 'A bolt of lightning that tears through every creature in a line for 3-18 damage each. Water carries half of it on to everything else standing in it, you included.',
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
      if (g.mdef(m).boss) { if (!g.canSee(m)) return false; g.msg(`${g.name(m, true)} shakes off the spell.`, 'warn'); return; }
      g.addStatus(m, 'slow', 25);
      if (!g.canSee(m)) return false; // out of sight: nothing you saw (the wand stays unknown)
      g.msg(`${g.name(m, true)} slows to a crawl.`, 'magic');
    },
    reflected(g) { g.addStatus(g.player, 'slow', 10); g.msg('You slow to a crawl.', 'bad'); } },
  { id: 'w_confuse', kind: 'wand', value: 130, name: 'wand of bewilderment', glyph: '¦', shape: 'bolt', bolt: '?', colour: '#d48bff', charges: [3, 7], freq: 1, depth: [3, 15],
    desc: 'Leaves the first creature it hits stumbling about in confusion.',
    zap(g, z) {
      const m = z.target; if (!m) return false;
      g.provoke(m);
      if (g.mdef(m).boss) { if (!g.canSee(m)) return false; g.msg(`${g.name(m, true)} shakes off the spell.`, 'warn'); return; }
      g.addStatus(m, 'confused', 12);
      if (!g.canSee(m)) return false;
      g.msg(`${g.name(m, true)} reels, bewildered.`, 'magic');
    },
    reflected(g) { g.addStatus(g.player, 'confused', 6); g.msg('Your own spell scrambles your wits.', 'bad'); } },
  { id: 'w_tele', kind: 'wand', value: 200, name: 'wand of banishing', glyph: '¦', shape: 'bolt', bolt: '◌', colour: '#b9a8ff', charges: [3, 5], freq: 1, depth: [5, 15],
    desc: 'Flings the first creature it hits to some far corner of the level. The best way out of a fight you cannot win.',
    zap(g, z) {
      const m = z.target; if (!m) return false;
      if (m.disguised) g.revealMimic(m); // as the wand of drowsing
      const seen = g.canSee(m);
      if (g.mdef(m).boss) { g.provoke(m); if (!seen) return false; g.msg(`${g.name(m, true)} flickers, but holds its ground.`, 'warn'); return; }
      if (seen) g.msg(`${g.name(m, true)} vanishes!`, 'magic');
      g.teleportMonster(m);
      if (!seen) return false;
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
      g.afterMove({ quiet: true }); // sight again by the new light: what the ray lit is seen
      g.msg('A ray of daylight floods the passage.', 'magic');
      for (const m of z.monsters) {
        if (!g.mdef(m).shadow) continue;
        g.msg(`${g.seenName(m, true)} shrieks in the light!`, 'hit');
        g.damage(m, g.rng.roll('3d6'), 'light', g.player);
      }
    } },
  { id: 'w_drowse', kind: 'wand', value: 150, name: 'wand of drowsing', glyph: '¦', shape: 'bolt', bolt: 'z', colour: '#8fb8ff', charges: [3, 6], freq: 1, depth: [2, 15],
    desc: 'Puts the first creature it hits to sleep. Sleepers take double damage from the next blow.',
    zap(g, z) {
      const m = z.target; if (!m) return false;
      if (g.mdef(m).boss) { g.provoke(m); if (!g.canSee(m)) return false; g.msg(`${g.name(m, true)} shrugs off the drowse.`, 'warn'); return; }
      if (m.disguised) g.revealMimic(m);
      m.asleep = true; m.hunting = false; m.target = null;
      if (!g.canSee(m)) return false;
      g.msg(`${g.name(m, true)} sags and falls asleep.`, 'magic');
    },
    reflected(g) { g.addStatus(g.player, 'asleep', 4); g.msg('Your own spell sends you to sleep!', 'bad'); } },

  // ---- staves (the variety sweep, item 3): wands that never run out ----
  // Zapped with z like a wand. A staff holds at most `max` charges and gathers one
  // back every `recharge` turns you carry it (src/staves.js, numbers in
  // src/data/staves.js). Known on sight. The spell effects (hood, surge, chill)
  // are shared with the spell scrolls above.
  { id: 'st_wick', kind: 'staff', value: 260, name: 'wickstaff', glyph: '|', shape: 'bolt', bolt: '•', colour: '#ffb347', max: 3, recharge: 40, freq: 1, depth: [2, 12],
    desc: 'A lamplighter’s brass taper that keeps a coal alight in its tip. It spits the coal at the first creature in its path for 2-7 fire, and sets it burning. Oil or grease where the coal lands catches. Holds 3 charges and gathers one back every 40 turns you carry it.',
    zap(g, z) {
      const m = z.target, [x, y] = z.end;
      if (m) {
        g.msg(`A coal spits from the wickstaff and bursts over ${g.seenName(m)}!`, 'hit');
        g.damage(m, g.rng.roll('1d6+1'), 'fire', g.player);
        if (m.hp > 0) g.addStatus(m, 'burning', 3);
      } else g.msg('A coal spits from the wickstaff and skips away into the dark.', 'magic');
      if (g.flammable?.(g.surfaceAt?.(x, y))) { g.addSurface(x, y, 'fire'); g.surfFx?.(); }
    },
    reflected(g, m) { g.damage(g.player, g.rng.roll('1d6+1'), 'fire', m); if (g.player.hp > 0) g.addStatus(g.player, 'burning', 3); } },
  { id: 'st_tide', kind: 'staff', value: 280, name: 'tidestaff', glyph: '|', shape: 'beam', colour: '#6fb8d8', max: 3, recharge: 45, freq: 1, depth: [3, 14],
    desc: 'Cut from a sluice gate, the oak still swollen with the canal. A surge rolls down the line and knocks every creature on it two steps away from you: into walls, into each other, over edges, sliding on oil. The great ones keep their feet. Holds 3 charges and gathers one back every 45 turns you carry it.',
    zap(g, z) {
      if (!z.monsters.length) { g.msg('A surge of black water rolls down the passage and drains away.', 'magic'); return; }
      g.msg('A surge of black water rolls down the line!', 'hit');
      const p = g.player, far = z.monsters.slice().sort((a, b) => Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)) - Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)));
      for (const m of far) { if (m.hp > 0) { g.provoke(m); g.surgeAway(m, 2); } }
    } },
  { id: 'st_snuff', kind: 'staff', value: 220, name: 'snuffstaff', glyph: '|', shape: 'ball', radius: 1, bolt: '°', colour: '#9a948a', max: 2, recharge: 60, freq: 1, depth: [3, 15],
    desc: 'A blackened lamp-snuffer on a long pole. It lobs a puff that bursts into thick smoke over the 3 by 3 tiles where it lands, for 8 turns. Nothing sees through smoke, and nothing more than a step away sees what is in it: cover from archers, or a way out. Holds 2 charges and gathers one back every 60 turns you carry it.',
    zap(g, z) {
      const [x, y] = z.end, lv = g.level;
      let n = 0;
      g.surfBatch(() => {
        for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) {
          if (xx < 0 || yy < 0 || xx >= lv.w || yy >= lv.h || !g.blastReaches(x, y, xx, yy)) continue;
          if (g.addSurface(xx, yy, 'smoke', STAFF.snuffTurns) === 'smoke') n++;
        }
      });
      g.surfFx?.();
      g.fx.push({ t: 'smoke', x, y, cells: [[x, y]] });
      g.msg(n ? 'The puff bursts into a choking cloud of lamp smoke.' : 'The puff bursts, but the smoke will not settle here.', 'magic');
    } },
  { id: 'st_rime', kind: 'staff', value: 320, name: 'rimestaff', glyph: '|', shape: 'beam', colour: '#bfe6ff', max: 2, recharge: 60, freq: 1, depth: [5, 15],
    desc: 'Iron gone white with frost, from the cold cellars under the Glass Nave. A line of rime runs out from it: every creature on it takes 3-8 cold and is slowed for 4 turns, and water it crosses freezes hard for 12 turns (anything swimming there is forced out). Holds 2 charges and gathers one back every 60 turns you carry it.',
    zap(g, z) {
      g.msg(z.monsters.length ? 'Rime races down the line!' : 'Rime races across the floor and fades.', z.monsters.length ? 'hit' : 'magic');
      g.freezeWater?.(z.path, STAFF.rimeTurns, 'rime');
      for (const m of z.monsters) if (m.hp > 0) { g.provoke(m); g.chillMonster(m, g.rng.roll('1d6+2')); }
    } },
  { id: 'st_hood', kind: 'staff', value: 300, name: 'gloamstaff', glyph: '|', shape: 'bolt', bolt: '◦', colour: '#7a6aa8', max: 2, recharge: 70, freq: 1, depth: [5, 15],
    desc: 'Black bog-oak wound with lampblack cloth. It throws a hood of dark over the first creature it hits: it loses track of you at once, and for 10 turns it cannot pick you out unless it is right beside you. Blind hunters and the great ones shrug it off. Holds 2 charges and gathers one back every 70 turns you carry it.',
    zap(g, z) {
      const m = z.target;
      if (!m) { g.msg('A scrap of dark flutters off down the passage.', 'magic'); return; }
      const r = g.hoodMonster(m, STAFF.hood);
      if (!g.canSee(m)) return false; // a hood of dark on something you cannot see: nothing to see
      if (r === 'boss') g.msg(`${g.name(m, true)} tears the dark away.`, 'warn');
      else if (r === 'blind') g.msg(`${g.name(m, true)} never hunted by sight. The hood means nothing to it.`, 'warn');
      else g.msg(`Dark folds over ${g.name(m)}'s eyes. It has lost you.`, 'magic');
    } },
  { id: 'st_beacon', kind: 'staff', value: 340, name: 'beaconstaff', glyph: '|', shape: 'ball', radius: 2, bolt: '✶', colour: '#fff1a8', max: 2, recharge: 80, freq: 1, depth: [6, 15],
    desc: 'A lamplighter’s beacon pole, topped with a cage of ground glass. It lobs a ball of lamplight that bursts where it lands: the ground within 2 tiles stays lit for good, everything there is dazzled (it hits less), and shy and shadow things are burned for 2-12. Holds 2 charges and gathers one back every 80 turns you carry it.',
    zap(g, z) {
      const [x, y] = z.end;
      g.lightArea(x, y, STAFF.beaconLight);
      g.afterMove({ quiet: true }); // sight again by the new light, as the wand of dawn
      const hit = g.s.monsters.filter((m) => m.hp > 0 && !m.disguised && !g.harmless(m) && Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= STAFF.beaconLight && g.blastReaches(x, y, m.x, m.y));
      const reel = hit.filter((m) => g.canSee(m) && g.flashDaze?.(g.mdef(m))).length; // counted only if seen in the new light
      g.msg(`The beacon bursts, and lamplight floods the ground${reel ? `. ${reel === 1 ? 'Something reels' : `${reel} creatures reel`} in the glare` : ''}.`, 'magic');
      for (const m of hit) {
        const d = g.mdef(m), daze = g.flashDaze?.(d) || 0;
        if (daze) { g.cancelTell?.(m); m.status.dazzled = Math.max(m.status.dazzled || 0, daze + 1); }
        if (g.flashBurns?.(d) && m.hp > 0) { g.provoke(m); g.damage(m, g.rng.roll('2d6'), 'light', g.player); }
      }
      g.lightDirty?.();
    } },

  // ---- relics: one of a kind, each made at most once a run ----
  // Five are carried by the uniques (see monsters.js); the rest (`vault` weight)
  // can turn up in treasure vaults.
  { id: 'r_blade', kind: 'weapon', value: 700, relic: true, name: 'Hungering Blade', glyph: ')', colour: '#ff6a7a', dmg: '1d8', acc: 8, depth: [4, 15], freq: 0,
    found: 'The black steel is warm, and faintly hungry.',
    desc: 'Grisk Lampjaw’s black sword. It drinks from what it kills: every 8 kills made while you wield it sharpen it by +1, up to +5 from kills (a scroll of honing still adds its +1 on top).',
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
    desc: 'Mother Wick’s crown-candle, threaded through a ring. Your lantern shines 1 tile further (not at Wick) and burns oil 40% slower.' },
  { id: 'r_mirror', kind: 'armour', value: 700, relic: true, name: 'Mirrorplate', glyph: '[', colour: '#d8ecff', ac: 6, dodge: -6, deflect: 0.35, depth: [10, 15], freq: 0,
    found: 'Your lantern looks back at you from every plate.',
    desc: 'Sir Hollowglass’s polished armour. Good protection, and it flings a third of the stones, spit and curses aimed at you back at whoever sent them.' },
  { id: 'r_wreath', kind: 'charm', value: 650, relic: true, name: 'Wreath of Heartmoss', glyph: '=', colour: '#9ae05a', mossRegen: 3, poisonImmune: true, depth: [12, 15], freq: 0,
    found: 'The moss on it is alive, and glows faintly at your touch.',
    desc: 'A circlet of living moss from Velvetcap’s heart. Poison cannot touch you, and you heal three times as fast while you stand in lasting light: a lit room, glowing moss, a relit lamp’s ring.' },
  { id: 'r_lens', kind: 'charm', value: 600, relic: true, vault: 1, name: 'Ninefold Lens', glyph: '=', colour: '#c9f0ff', light: 1, doorLight: true, depth: [3, 14], freq: 0,
    found: 'Nine panes of glass, ground thinner than a breath.',
    desc: 'A lamplighter’s lens. Your lantern shines 1 tile further (not at Wick), and its light passes through closed doors, so you see what waits behind them. (So does what waits.)' },
  { id: 'r_cloak', kind: 'armour', value: 650, relic: true, vault: 1, name: 'Gloamcloak', glyph: '[', colour: '#8a7fd8', ac: 3, dodge: 4, stealth: 1, shroud: true, depth: [3, 14], freq: 0,
    found: 'It is darker than the dark it was lying in.',
    desc: 'A cloak woven from the dark between streetlamps. Light armour, and sleeping monsters wake less often. Whenever your lantern is not lighting you (shuttered, out of oil, or set down) nothing can see you unless it is right beside you, and sleepers wake half as often again. At Wick, nothing awake more than 4 tiles away picks you out.' },
  { id: 'r_ember', kind: 'charm', value: 650, relic: true, vault: 1, name: 'Ember Heart', glyph: '=', colour: '#ff8a3d', oilHeal: 0.25, depth: [5, 14], freq: 0,
    found: 'A coal that never cools, in a cage of brass.',
    desc: 'While you are hurt, a quarter of the oil your lantern burns comes back to you as health, and so does a quarter of what a wisp drinks from it (at most 8 a touch).' },

  // ---- ammunition for launchers (stacks; `bundle` is how many are found together) ----
  //   ammo       what it is ('stone', 'arrow', 'bolt'): launchers with the same `launcher` shoot it
  //   dmg        damage dice of one shot;  recover  chance it can be picked up again
  //   fire       sets what it hits alight
  { id: 'stones', kind: 'ammo', value: 1, name: 'sling stone', glyph: '{', colour: '#cfc6b0', ammo: 'stone', dmg: '1d4', recover: 0.7, bundle: [8, 14], depth: [1, 15], freq: 1, known: true, shop: 'smith', shopQty: 30,
    desc: 'Smooth river stones. Shoot them from a sling (v).', use(g, it) { return g.setQuiver(it); } },
  { id: 'arrows', kind: 'ammo', value: 3, name: 'arrow', glyph: '{', colour: '#d8c8a0', ammo: 'arrow', dmg: '1d6', recover: 0.5, bundle: [6, 12], depth: [2, 15], freq: 1, known: true, shop: 'smith', shopQty: 20,
    desc: 'Goose-fletched arrows. Shoot them from a bow (v).', use(g, it) { return g.setQuiver(it); } },
  { id: 'bolts', kind: 'ammo', value: 4, name: 'crossbow bolt', glyph: '{', colour: '#a9b0b8', ammo: 'bolt', dmg: '1d8', recover: 0.5, bundle: [5, 10], depth: [4, 15], freq: 1, known: true,
    desc: 'Short, heavy quarrels. Shoot them from a crossbow (v).', use(g, it) { return g.setQuiver(it); } },
  { id: 'tallow_arrows', kind: 'ammo', value: 9, name: 'tallow-tipped arrow', glyph: '{', colour: '#ffcf7a', ammo: 'arrow', dmg: '1d6', fire: true, recover: 0.2, bundle: [4, 8], depth: [5, 15], freq: 1, known: true,
    desc: 'Arrows with heads of packed tallow and lamp-cotton, lit as they leave the string. They set what they hit alight.', use(g, it) { return g.setQuiver(it); } },
  { id: 'glass_arrows', kind: 'ammo', value: 8, name: 'glass-tipped arrow', glyph: '{', colour: '#d8ecff', ammo: 'arrow', dmg: '1d5', dazzle: true, recover: 0.1, bundle: [4, 8], depth: [4, 15], freq: 1, known: true,
    desc: 'Arrows tipped with lampglass that bursts in a spray of light. Shoot them from a bow (v): what they hit is dazzled, as by a Flash.', use(g, it) { return g.setQuiver(it); } },

  // ---- other ----
  { id: 'oil', kind: 'oil', value: 12, name: 'flask of oil', glyph: '¡', colour: '#ffb347', freq: 8, depth: [1, 15], stack: true, known: true,
    desc: 'Refills your lantern. Or throw it to set things on fire.',
    use(g) { const p = g.player; if (p.oil >= p.maxOil - 20) { g.msg('Your lantern is already full.'); return false; } p.oil = Math.min(p.maxOil, p.oil + Math.round(OIL_FLASK * (g.trait?.('oilGain') || 1))); p.lanternOn = true; g.msg('You refill your lantern. The light swells.', 'good'); },
    // The burst (2d4 fire and 3 turns of burning on the 3x3), then the splashed oil burns on for a few turns (FLASK in src/data/surfaces.js).
    thrown(g, x, y) { g.splash(x, y, 1, (m) => { g.damage(m, g.rng.roll('2d4'), 'fire', g.player); if (m.hp > 0) g.addStatus(m, 'burning', 3); }, '#ffb347'); g.flaskFire?.(x, y); } },
  { id: 'tinder', kind: 'tool', value: 4, name: 'tinderstick', glyph: '−', colour: '#ffcf7a', freq: 2, depth: [1, 15], stack: true, bundle: [2, 4], known: true, shop: 'general', shopQty: 6,
    lands: 'The tinderstick flares as it lands.',
    desc: 'A sliver of resin-soaked pine that catches as you throw it. Throw it (t) and it lights the tile it lands on: oil there catches and burns, bare floor burns for a moment. Pair it with oil spilt from your lantern (p).',
    use(g) { g.msg('Throw it (t) at the tile you want lit. Oil spilt from your lantern (p) burns best.', 'dim'); return false; },
    thrown(g, x, y) { g.lightTile?.(x, y); } },
  { id: 'gold', kind: 'gold', value: 1, name: 'gold', glyph: '$', colour: '#ffd34d', freq: 19, depth: [1, 15], known: true, desc: 'Old city coins. Spend them in Emberwell; every coin you find also counts towards your score.' },
  { id: 'dawnstone', kind: 'quest', value: 0, name: 'the Dawnstone', glyph: '✹', colour: '#fff1a8', freq: 0, depth: [99, 99], known: true, desc: 'The lost light of the city. Take it, and the descent is won.' },
];

// Used to disguise unidentified potions and scrolls. Shuffled per run.
export const POTION_LOOKS = [
  ['amber', '#e0a040'], ['crimson', '#e0445a'], ['murky', '#7a8a5a'], ['violet', '#a070e0'], ['cerulean', '#4aa0f0'],
  ['bubbling', '#9ae05a'], ['milky', '#e8e4d8'], ['smoky', '#8a8a96'], ['glittering', '#f0e070'], ['inky', '#5a6aa0'],
  ['rust-red', '#c0603a'], ['pearly', '#f0e8f0'], ['silty', '#a89878'],
  // The variety sweep, item 6: more looks for the ten new potions (src/data/brews.js).
  ['golden', '#ffd34d'], ['brackish', '#6a8a7a'], ['fizzing', '#d8f0a0'], ['coppery', '#d08a5a'], ['cloudy', '#c8ccd0'],
  ['speckled', '#b8a8c8'], ['emerald', '#3ac878'], ['rose', '#f0a0b8'], ['ochre', '#c8a040'], ['opaline', '#d8f0f0'],
];
// Used to disguise unidentified wands: [material, colour]. Shuffled per run.
export const WAND_WOODS = [
  ['oak', '#b98a5a'], ['ash', '#d8cfc0'], ['bone', '#efe6d2'], ['yew', '#9a6a3a'], ['iron', '#a9b0b8'],
  ['silver', '#d0dce8'], ['ebony', '#7a6a8a'], ['copper', '#e08a5a'], ['ivory', '#fff4dc'], ['thorn', '#8fbf5a'],
  ['driftwood', '#a8a090'], ['crystal', '#d8c8ff'],
  // The variety sweep, item 6: more woods for the eight new wands (src/data/brews.js).
  ['pewter', '#a0a8a8'], ['jet', '#4a4a5a'], ['cedar', '#c07a4a'], ['horn', '#d8c8a0'], ['rowan', '#c0503a'],
  ['bog-oak', '#5a4a3a'], ['whalebone', '#f0ecd8'], ['tin', '#c8d0d0'],
];
export const SCROLL_WORDS = ['ZUN FEL', 'OKRA VEX', 'MAL THOR', 'IXI DUNE', 'PEL ROAK', 'SOTH AMA', 'VORN EK', 'TALU KIIR', 'ORM BAEL', 'NEX YURA', 'QUA LORN', 'HESK ODUR', 'BRIM TAVEL', 'ELLO VASK', 'GRUN MEPH',
  'KAEL MORU', 'DREN OSSA', 'VIM TALLOR', 'ASK KEROTH', 'LUNE BRASK', 'OTHRA SEL', 'WEN DAKOR', 'IRRO PHEST', 'SAL UMBRE', 'TOK AVENIR',
  // The variety sweep, item 6: more titles for the ten new scrolls (src/data/brews.js).
  'MOR ELLIK', 'TAVA QUEN', 'RHO SENDAL', 'ULM KARVE', 'FEN ADRISH', 'BOR NITHE', 'CALDO VEY', 'ISK MERRA', 'YON TEBRIK', 'HALE ORUM', 'PRIM ZOAKH', 'DUR WELLAN'];
