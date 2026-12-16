// Monster definitions. To add a monster, copy an entry and change it, or add
// one from a mod with api.addMonster({...}). Fields:
//   id, name, glyph, colour     how it looks
//   hp, atk (dice), acc, dodge, armour, speed (100 = normal, 200 = twice as fast)
//   xp                          experience for the kill
//   depth: [min, max]           which depths it appears on
//   freq                        how common it is (relative weight)
//   pack: [min, max]            appears in groups
//   packDeep: { from, pack }    a different pack size from depth `from` on (or a list of
//                               such steps in depth order: the last one reached counts)
//   steal, leech, burst, blink, snuff, deathLight, ranged.drainOil
//                               abilities: see src/bestiary.js
//   sleep                       chance it starts asleep (default 0.6)
//   erratic                     chance each turn it moves at random
//   flee                        runs away below this fraction of HP
//   keepAway                    ranged monsters back off when you get this close
//   ranged: { dmg, range, chance, verb, glyph, colour, element, status, turns }
//                               (status/turns: applied to you when the shot hits)
//   drops: { items: [ids], chance }  may drop one of these items on death
//   onHit: { status, turns, chance, msg }  status applied to you when it hits (msg: what you read then)
//   drainOil                    oil drained from your lantern when it hits
//   splits                      splits in two when damaged (if HP allows)
//   regen                       HP regained per turn
//   shadow                      unseen unless lit or right next to you
//   mimic: { glyph, colour, name }   looks like an item until you get close
//   summon: { id, chance, max }      calls allies
//   boss, carries               special: the final guardian and what it drops
//   desc                        flavour for the info panel
//   tallow                      carries a tallow torch: on a level whose district has
//                               hazard 'tallow', dying on or beside oil or grease may
//                               light it (GREASE.torch in src/data/surfaces.js)
//
// Uniques and scripted behaviour (see MODDING.md, "Uniques"):
//   unique: true                one of a kind: appears at most once a run, on one
//                               depth of its `depth` band (freq is ignored)
//   uniqueChance                chance it turns up at all in a run (default 1)
//   arrive, omen                message on first sight / on entering its level
//   aura                        colour of the glow drawn around it
//   escort: [{ id, n: [min, max] }]  followers placed around it
//   dies                        "<name> <dies>." replaces "dies" in the kill message
//   traits: [text]              extra words for the info panel
//   reflect                     wand bolts and fireballs bounce back at the zapper
//   noLoot                      never drops a random item
//   act(game, m, { dd, seesPlayer, inLos })   runs each turn it is awake; return
//                               true if it used the turn (otherwise it acts normally)
//   onHitPlayer(game, m, dmg)   after it hits you in melee
//   onDeath(game, m, source)    when it dies
//   phases: [{ at, msg, fx, colour, apply(game, m) }]   fire once each as its HP
//                               falls to `at` (fraction of max HP), highest first
import { T, TILE } from '../tiles.js';

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const GOBLIN_KIN = ['goblin', 'slinger', 'hexer'];
// Grisk Lampjaw's smaller warband (the sweep's B3 on depth 3; round ten, item 4a, depth 4 too): his full escort from depth 5.
const SMALL_BAND = [{ id: 'goblin', n: [2, 3] }, { id: 'slinger', n: [1, 1] }];
// The Hollow Warden's last-phase attack: burning chains that bind you.
const CHAIN_LASH = { dmg: '2d6', range: 7, chance: 1, verb: 'whips a burning chain around', glyph: '§', colour: '#ff5a7a', status: 'slow', turns: 2 };

export const MONSTERS = [
  { id: 'rat', name: 'cave rat', glyph: 'r', colour: '#c4a484', hp: 4, atk: '1d3', acc: 55, dodge: 15, armour: 0, speed: 110, xp: 1, depth: [1, 4], freq: 10,
    desc: 'A fat rat grown bold on whatever the city left behind.' },
  { id: 'bat', name: 'dusk bat', glyph: 'b', colour: '#9d8bb0', hp: 3, atk: '1d2', acc: 60, dodge: 35, armour: 0, speed: 160, xp: 1, depth: [1, 5], freq: 7, photic: 'moth', erratic: 0.5, sleep: 0.3,
    desc: 'Flits in and out of your light. Hard to pin down.' },
  { id: 'goblin', name: 'tunnel goblin', glyph: 'g', colour: '#8fbf5a', hp: 8, atk: '1d6', acc: 60, dodge: 15, armour: 1, speed: 100, xp: 3, depth: [2, 7], freq: 8, pack: [1, 2], packDeep: [{ from: 3, pack: [2, 3] }, { from: 4, pack: [2, 4] }], flee: 0.25, tallow: true,
    desc: 'Scavengers who hunt in packs and scatter when hurt.' },
  { id: 'slinger', name: 'goblin slinger', glyph: 'g', colour: '#d8c25a', hp: 6, atk: '1d3', acc: 55, dodge: 15, armour: 0, speed: 100, xp: 4, depth: [3, 8], freq: 5, keepAway: 2, tallow: true,
    ranged: { dmg: '1d5', range: 6, chance: 0.6, verb: 'slings a stone at', glyph: '•', colour: '#cfc6b0' },
    drops: { items: ['sling', 'stones', 'stones'], chance: 0.3 },
    desc: 'Keeps its distance and pelts you with stones.' },
  { id: 'hexer', name: 'goblin hexer', glyph: 'g', colour: '#c58bff', hp: 9, atk: '1d3', acc: 60, dodge: 20, armour: 0, speed: 100, xp: 7, depth: [4, 10], freq: 3, keepAway: 3, flee: 0.3, tallow: true,
    ranged: { dmg: '1d4', range: 7, chance: 0.45, verb: 'zaps a hex at', glyph: '~', colour: '#c58bff', status: 'slow', turns: 4 },
    drops: { items: ['w_slow', 'w_sparks', 'w_confuse'], chance: 0.3 },
    desc: 'A goblin with a stolen wand and the sense to stay out of reach. Its hexes slow you down.' },
  { id: 'jelly', name: 'glow jelly', glyph: 'j', colour: '#5ee6c8', hp: 16, atk: '1d4', acc: 50, dodge: 0, armour: 0, speed: 50, xp: 4, depth: [2, 7], freq: 5, splits: true, sleep: 0,
    desc: 'A slow, glowing mass. Cutting it only makes more of it.' },
  { id: 'skitter', name: 'bone skitter', glyph: 's', colour: '#e8e0d0', hp: 10, atk: '1d4', acc: 65, dodge: 20, armour: 1, speed: 130, xp: 5, depth: [3, 9], freq: 6,
    onHit: { status: 'poison', turns: 6, chance: 0.5 },
    desc: 'A spider built from scavenged bones. Its bite is poisoned.' },
  { id: 'wisp', name: 'lantern wisp', glyph: 'w', colour: '#ffd27a', hp: 5, atk: '1d2', acc: 70, dodge: 40, armour: 0, speed: 150, xp: 6, depth: [3, 12], freq: 4, erratic: 0.3, photic: 'eater', drainOil: 90, sleep: 0.2,
    desc: 'It feeds on flame. Each touch drinks oil from your lantern.' },
  { id: 'shambler', name: 'drowned shambler', swim: true, glyph: 'z', colour: '#6f9aa8', hp: 28, atk: '1d10', acc: 60, dodge: 0, armour: 1, speed: 70, xp: 8, depth: [4, 10], freq: 6, sleep: 0.8,
    onHit: { status: 'slow', turns: 3, chance: 0.3, msg: 'Cold, wet hands close on your arm and hang on. You feel sluggish.' }, traits: ['grabs and slows'],
    desc: 'A waterlogged corpse that never stopped walking. Slow, but hits hard.' },
  { id: 'mimic', name: 'coffer mimic', glyph: 'm', colour: '#d99a4e', hp: 26, atk: '2d6', acc: 70, dodge: 5, armour: 2, speed: 100, xp: 12, depth: [5, 14], freq: 4, sleep: 1,
    mimic: { glyph: '!', colour: '#e0b04a', name: 'a strange potion' },
    desc: 'It looked like treasure. It was not treasure.' },
  { id: 'hound', name: 'hollow hound', glyph: 'h', colour: '#c46a4a', hp: 15, atk: '1d8', acc: 70, dodge: 20, armour: 1, speed: 130, xp: 8, depth: [6, 12], freq: 6, pack: [2, 3], packDeep: { from: 8, pack: [3, 5] }, photic: 'blind', habits: { eats: ['rat', 'leech'], fears: ['fire'] }, sleep: 0.4,
    desc: 'Lean, eyeless dogs that hunt by the smell of lamp oil. Burning oil is another matter: they feel the heat and will not come near a fire or a brazier.' },
  { id: 'adder', name: 'cinder adder', glyph: 'S', colour: '#ff7b3a', hp: 18, atk: '1d6', acc: 65, dodge: 20, armour: 2, speed: 110, xp: 14, depth: [7, 14], freq: 5, keepAway: 2,
    ranged: { dmg: '2d4', range: 5, chance: 0.5, verb: 'spits fire at', glyph: '*', colour: '#ff8a3d', element: 'fire' },
    desc: 'A snake of ash and embers that spits burning sap.' },
  { id: 'ogre', name: 'deep ogre', glyph: 'O', colour: '#b58b5a', hp: 45, atk: '2d8', acc: 60, dodge: 5, armour: 2, speed: 100, xp: 22, depth: [7, 15], freq: 4, habits: { fears: ['fire'] },
    desc: 'Huge, patient and hungry. Do not trade blows for long. Like most big, dumb things it is afraid of fire: put burning ground between you and it, or stand by a brazier.' },
  { id: 'shade', name: 'gloom shade', glyph: 'n', colour: '#9fb4ff', hp: 22, atk: '2d5', acc: 75, dodge: 30, armour: 0, speed: 110, xp: 18, depth: [8, 15], freq: 4, photic: 'shy', shadow: true, umbral: true, regen: 1, sleep: 0.2,
    desc: 'A shape cut out of darkness. You only see it in the light, or when it is upon you.' },
  { id: 'knight', name: 'rust knight', glyph: 'K', colour: '#c27c52', hp: 40, atk: '2d7', acc: 75, dodge: 10, armour: 5, speed: 90, xp: 26, depth: [9, 15], freq: 4, sleep: 0.7,
    desc: 'An empty suit of armour still guarding a city that is gone.' },
  { id: 'priest', name: 'bone priest', glyph: 'p', colour: '#d9d2ff', hp: 26, atk: '1d6', acc: 60, dodge: 15, armour: 1, speed: 100, xp: 28, depth: [9, 15], freq: 3, keepAway: 3,
    summon: { id: 'skitter', chance: 0.25, max: 4 },
    ranged: { dmg: '2d5', range: 6, chance: 0.4, verb: 'hurls a bone curse at', glyph: '✦', colour: '#b9a8ff' },
    desc: 'Chants the old bones back together and sends them at you.' },
  { id: 'golem', name: 'stone golem', glyph: 'G', colour: '#a7a7a0', hp: 65, atk: '3d6', acc: 60, dodge: 0, armour: 6, speed: 70, xp: 34, depth: [11, 15], freq: 3, sleep: 0.9,
    desc: 'Walking masonry. Slow, nearly unbreakable. Better avoided.' },
  { id: 'drake', name: 'gloom drake', glyph: 'D', colour: '#7fd3ff', hp: 60, atk: '2d9', acc: 70, dodge: 15, armour: 3, speed: 110, xp: 50, depth: [12, 15], freq: 2,
    ranged: { dmg: '3d5', range: 6, chance: 0.35, verb: 'breathes cold fire at', glyph: '≈', colour: '#7fd3ff' },
    desc: 'A young dragon of the deep dark. Its breath burns cold.' },
  // ---- the content pack: new ordinary monsters (abilities in src/bestiary.js) ----
  { id: 'leech', name: 'gutter leech', swim: true, glyph: 'e', colour: '#b08898', hp: 7, atk: '1d3', acc: 60, dodge: 5, armour: 0, speed: 90, xp: 2, depth: [1, 4], freq: 5, sleep: 0.8, leech: 1,
    traits: ['feeds on blood'],
    desc: 'A grey leech as long as your forearm, fattened in the city’s drains. Every bite it takes, it heals.' },
  { id: 'magpie', name: 'soot magpie', glyph: 'v', colour: '#b8b8c8', hp: 6, atk: '1d3', acc: 70, dodge: 30, armour: 0, speed: 140, xp: 4, depth: [1, 6], freq: 4, sleep: 0.4, habits: { hoards: ['gold', 'lantern'] }, steal: { gold: 8 },
    traits: ['steals gold'],
    desc: 'A black-and-white bird with an eye for anything that clinks. It grabs coins from your purse and flies off. Catch it and you get them back.' },
  { id: 'lampback', name: 'lampback beetle', glyph: 'a', colour: '#d8f07a', aura: '#d8f07a', hp: 10, atk: '1d4', acc: 55, dodge: 5, armour: 3, speed: 80, xp: 3, depth: [2, 6], freq: 4, sleep: 0.7, photic: 'kindled', deathLight: 3,
    traits: ['its glow outlives it'],
    desc: 'A slow, armoured beetle with a belly full of cold green light. Crack it open and the light soaks into the floor and stays.' },
  { id: 'snuffer', name: 'soot spitter', glyph: 'q', colour: '#9a8f86', hp: 10, atk: '1d3', acc: 60, dodge: 20, armour: 0, speed: 100, xp: 7, depth: [3, 8], freq: 4, photic: 'shy', keepAway: 3, flee: 0.3,
    ranged: { dmg: '1d4', range: 6, chance: 0.5, verb: 'spits a gob of hot soot at', glyph: '•', colour: '#a89a8a', drainOil: 70 },
    traits: ['spits soot at your lantern'],
    desc: 'A hunched little chimney-dweller that hates light. It keeps its distance and spits soot that chokes your lantern.' },
  { id: 'crab', name: 'lockjaw crab', swim: true, glyph: 'C', colour: '#c8784a', hp: 22, atk: '1d8', acc: 65, dodge: 5, armour: 5, speed: 90, xp: 11, depth: [5, 10], freq: 3, sleep: 0.7,
    onHit: { status: 'slow', turns: 2, chance: 0.25, msg: 'The lockjaw crab’s claw clamps shut on you. You can barely move.' }, traits: ['grips and slows'],
    desc: 'A cistern crab the size of a cartwheel. Blades skate off its shell, and once its claw closes on you, you are not going anywhere fast.' },
  { id: 'bloat', name: 'marsh bloat', glyph: 'B', colour: '#9ac86a', hp: 14, atk: '1d4', acc: 55, dodge: 0, armour: 0, speed: 60, xp: 8, depth: [5, 11], freq: 4, sleep: 0.5, noLoot: true,
    burst: { r: 1, dmg: '1d6', kind: 'poison', status: 'poison', turns: 6, colour: '#9ac86a', msg: 'The marsh bloat bursts in a cloud of choking gas!' },
    traits: ['bursts into poison gas'],
    desc: 'A drifting sac of swamp gas with a mouth. Burst it from a distance: whatever is next to it when it pops will choke.' },
  { id: 'veil', name: 'mourning veil', glyph: 'V', colour: '#c8b8e8', hp: 24, atk: '1d6', acc: 70, dodge: 30, armour: 0, speed: 100, xp: 30, depth: [9, 14], freq: 2, keepAway: 3, blink: 0.35, sleep: 0.5,
    ranged: { dmg: '1d6', range: 6, chance: 0.3, verb: 'sings a grieving note at', glyph: '♪', colour: '#c8b8e8', status: 'confused', turns: 2 },
    traits: ['blinks away', 'its song confuses'],
    desc: 'A drifting shroud that still sings for the drowned. Its song scrambles your wits, and when you close in, it simply is not there any more.' },
  { id: 'hush', name: 'hushwraith', glyph: 'H', colour: '#6a7aa8', hp: 30, atk: '2d5', acc: 75, dodge: 20, armour: 1, speed: 110, xp: 32, depth: [11, 15], freq: 2, photic: 'shy', shadow: true, umbral: true, snuff: 120, sleep: 0.3,
    traits: ['snuffs your lantern'],
    desc: 'Something the dark made to put lights out. It cannot be seen outside the light, and its touch smothers your lantern flame.' },
  { id: 'warden', name: 'the Hollow Warden', glyph: '&', colour: '#ff5a7a', aura: '#ff5a7a', hp: 200, atk: '3d7', acc: 75, dodge: 15, armour: 4, speed: 100, xp: 200, depth: [99, 99], freq: 0, boss: true, sleep: 0,
    summon: { id: 'shade', chance: 0.12, max: 3 },
    ranged: { dmg: '3d6', range: 7, chance: 0.3, verb: 'lashes a chain of light at', glyph: '✦', colour: '#ff5a7a' },
    carries: 'dawnstone',
    phases: [
      { at: 0.66, fx: 'darken', msg: 'The Hollow Warden drinks the moss-light out of the walls. The hall goes black. Only your lantern burns now.',
        apply(g) { g.darkenLevel(); } },
      { at: 0.33, fx: 'chains', msg: 'The Warden tears its chains from the floor and whips them burning through the dark! Shades pour out of the walls.',
        apply(g, m) {
          m.lashing = true;
          for (let i = 0; i < 2 && g.reg.monster.shade; i++) {
            const spot = g.freeNear(m.x, m.y, 3);
            if (spot) { g.spawn('shade', spot.x, spot.y, { hunting: true }); g.fx.push({ t: 'summon', x: spot.x, y: spot.y }); }
          }
        } },
    ],
    // Last phase: lashes you with chains from range, binding (slowing) you.
    act(g, m, c) {
      if (!m.lashing || m.status.dazzled || !c.seesPlayer || c.dd < 2 || c.dd > CHAIN_LASH.range || !g.rng.chance(0.45) || !g.clearShot(m, g.player)) return false;
      g.shoot(m, g.player, CHAIN_LASH);
      return true;
    },
    desc: 'Keeper of the Dawnstone, the light that once hung over the city. It does not want to give it back.' },

  // ---- uniques: one of each per run, in their depth band ----
  { id: 'grisk', name: 'Grisk Lampjaw', glyph: 'g', colour: '#ff9a3a', aura: '#ffb347', hp: 40, atk: '1d10', acc: 70, dodge: 15, armour: 2, speed: 100, xp: 40, depth: [3, 5], freq: 0, unique: true, sleep: 0.5, tallow: true,
    escort: [{ id: 'goblin', n: [3, 5] }, { id: 'slinger', n: [1, 2] }],
    escortAt: { 3: SMALL_BAND, 4: SMALL_BAND }, // the sweep (B3), round ten: a smaller warband on depths 3 and 4
    carries: 'r_blade', traits: ['rallies goblins'],
    omen: 'Goblin drums thud somewhere on this level, slow and proud.',
    arrive: 'Grisk Lampjaw, chieftain of the tunnel goblins, grins at you with teeth filed to points. A stolen lantern swings from his jaw-chain.',
    dies: 'falls, and his warband loses its nerve',
    desc: 'The biggest, meanest tunnel goblin, wearing a dead lamplighter’s lantern as a trophy. While he lives, his goblins do not run.',
    // Rally: fleeing, frightened or sleeping goblins nearby turn back and fight.
    act(g, m) {
      if (!m.hunting || (m.rallyAt || 0) > g.s.turn) return false;
      const kin = g.s.monsters.filter((o) => o !== m && o.hp > 0 && GOBLIN_KIN.includes(o.type) && cheb(o, m) <= 9 && !o.status.rallied
        && (o.asleep || o.status.afraid || o.hp < o.maxHp * (g.mdef(o).flee || 0)));
      if (!kin.length) return false;
      for (const o of kin) {
        delete o.status.afraid;
        o.status.rallied = 20;
        o.asleep = false; o.hunting = true; o.lost = 0; o.target = { x: g.player.x, y: g.player.y };
        o.hp = Math.min(o.maxHp, o.hp + 3);
      }
      m.rallyAt = g.s.turn + 6;
      if (g.canSee(m) || cheb(m, g.player) <= 12) g.msg('Grisk Lampjaw bellows a war-cry! His goblins turn back to the fight.', 'warn');
      g.fx.push({ t: 'rally', x: m.x, y: m.y, colour: '#ffb347' });
      return true;
    },
    onDeath(g, m) {
      for (const o of g.s.monsters) {
        if (o.hp <= 0 || !GOBLIN_KIN.includes(o.type) || cheb(o, m) > 10) continue;
        delete o.status.rallied;
        o.status.afraid = 15;
      }
    } },

  { id: 'tollan', name: 'Old Tollan', swim: true, glyph: 'Z', colour: '#7fc8d8', aura: '#5fb0d8', hp: 60, atk: '2d6', acc: 65, dodge: 5, armour: 2, speed: 75, xp: 55, depth: [6, 8], freq: 0, unique: true, sleep: 0,
    carries: 'r_bell', traits: ['his bell wakes the neighbourhood'],
    omen: 'Far off, under the water, a bell tolls once.',
    arrive: 'Old Tollan, the drowned bell-ringer, wades out of the dark with a green bronze bell on his shoulder. He has rung it for a hundred years, and everything for streets around knows what it means.',
    dies: 'sinks to his knees, and his bell rolls free with one last dull note',
    desc: 'The city’s bell-ringer, drowned when the streets went under. When he sees you he rings, and everything nearby comes to see why.',
    // Toll: wakes every monster on the level and sends them to you. Close by, it rattles your skull.
    act(g, m, c) {
      if (!c.seesPlayer || (m.tolls || 0) >= 2 || (m.tollAt || 0) > g.s.turn) return false;
      m.tolls = (m.tolls || 0) + 1;
      m.tollAt = g.s.turn + 30;
      const woke = g.rouse(m.x, m.y, 16);
      g.msg(`Old Tollan heaves his drowned bell. DOOONG.${woke ? ' Everything nearby stirs, and comes.' : ''}`, 'bad');
      if (cheb(m, g.player) <= 2) { g.addStatus(g.player, 'confused', 3); g.msg('The toll rattles your skull.', 'bad'); }
      g.fx.push({ t: 'toll', x: m.x, y: m.y, colour: '#7fc8d8' });
      return true;
    } },

  { id: 'motherwick', name: 'Mother Wick', glyph: 'W', colour: '#ffe08a', aura: '#ffd27a', hp: 32, atk: '1d8', acc: 85, dodge: 40, armour: 0, speed: 140, xp: 50, depth: [9, 10], freq: 0, unique: true, sleep: 0.2, erratic: 0.1,
    escort: [{ id: 'wisp', n: [2, 3] }],
    carries: 'r_wick', traits: ['steals lantern oil'],
    omen: 'Your flame leans sideways, as if something on this level is breathing it in.',
    arrive: 'Mother Wick, queen of the lantern wisps, drifts towards you: a swollen ball of stolen flame wearing a crown of guttering candles. She is looking at your lantern.',
    dies: 'bursts, and all the oil she stole splashes to the floor',
    desc: 'She steals oil straight out of your lantern, then flees to hoard it. Kill her and you get it back, and more.',
    onHitPlayer(g, m) {
      const p = g.player;
      const n = Math.min(Math.floor(p.oil), 250 + g.s.depth * 15);
      if (n <= 0) return;
      p.oil -= n;
      m.stolen = (m.stolen || 0) + n;
      m.sated = g.s.turn + 30;
      g.msg(`Mother Wick snatches ${n} oil out of your lantern and flits away, cackling!`, 'bad');
      g.callout?.(p.x, p.y, `-${n} OIL`, '#ff7b5a', 1);
      g.fx.push({ t: 'drain', x: p.x, y: p.y });
      g.interrupt = 'oil';
    },
    // With a belly full of your oil she runs, until she gets hungry again.
    act(g, m, c) {
      if (!m.stolen || (m.sated || 0) <= g.s.turn) return false;
      if (c.dd <= 8 && g.stepAway(m)) return true;
      if (c.dd > 8) { if (g.rng.chance(0.3)) g.randomStep(m); return true; }
      return false; // cornered: she fights
    },
    onDeath(g, m) {
      const qty = Math.ceil((m.stolen || 0) / 350) + 1;
      g.s.items.push(g.makeItem('oil', { x: m.x, y: m.y, qty }));
    } },

  { id: 'hollowglass', name: 'Sir Hollowglass', glyph: 'K', colour: '#d8ecff', aura: '#bfe6ff', hp: 75, atk: '2d9', acc: 80, dodge: 10, armour: 6, speed: 100, xp: 80, depth: [11, 12], freq: 0, unique: true, sleep: 0.6, reflect: true,
    carries: 'r_mirror',
    omen: 'Your own light winks back at you from somewhere far down the halls.',
    arrive: 'Sir Hollowglass, the mirror knight, turns to face you. Your lantern burns in every plate of his armour. Bolts and fireballs will only come back at you.',
    dies: 'shatters into a thousand tiny lanterns, and goes dark',
    desc: 'A knight in armour of polished mirror, still on patrol. Wand bolts and fireballs bounce off him and back at whoever sent them. Lightning, fire and steel still work.' },

  { id: 'velvetcap', name: 'Velvetcap', glyph: 'F', colour: '#b6e36a', aura: '#9ae05a', hp: 90, atk: '2d7', acc: 70, dodge: 0, armour: 3, speed: 75, xp: 110, depth: [13, 14], freq: 0, unique: true, sleep: 0, regen: 1,
    carries: 'r_wreath', traits: ['breeds spores'],
    omen: 'A sweet, rotten warmth drifts up the stairs. Something on this level is growing.',
    arrive: 'Velvetcap, the rot matron, heaves her bulk towards you. Glowcaps sprout wherever she has dragged herself, and her skirts are full of spores.',
    dies: 'collapses into a heap of soft grey mould',
    desc: 'A mushroom the size of a cart, and the mother of every glowcap in the deep. She sheds drifting spores that burst into poison when they touch you.',
    // Sheds a spore every few turns, and glowcaps (with their light) sprout around her.
    act(g, m, c) {
      if (!m.hunting || !c.inLos || c.dd > 9 || (m.sporeAt || 0) > g.s.turn) return false;
      const alive = g.s.monsters.filter((o) => o.type === 'sporeling' && o.hp > 0).length;
      if (alive >= 4 || (m.spores || 0) >= 14) return false;
      const spot = g.freeNear(m.x, m.y, 1);
      if (!spot) return false;
      g.spawn('sporeling', spot.x, spot.y, { hunting: true });
      m.spores = (m.spores || 0) + 1;
      m.sporeAt = g.s.turn + 3;
      const lv = g.level;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = m.x + dx, y = m.y + dy;
        if (x <= 0 || y <= 0 || x >= lv.w - 1 || y >= lv.h - 1) continue;
        const i = y * lv.w + x;
        if (lv.tiles[i] === T.FLOOR) lv.tiles[i] = T.FUNGUS;
        // Never umbral ground: lit for good, a shadow arch would seal a room for ever
        // (the sweep, B9: stuck seed sim-331; as lightArea, src/game.js).
        if (!TILE[lv.tiles[i]]?.umbral) lv.lit[i] = 1;
      }
      if (lv.inkN) g.inkTidy?.(); // glowcap light and fungus never keep ink (src/inkdark.js)
      if (g.canSee(m)) g.msg('Velvetcap shudders, and a puffball drifts loose.', 'warn');
      g.fx.push({ t: 'summon', x: spot.x, y: spot.y });
      return true;
    } },
  { id: 'sporeling', name: 'drifting spore', glyph: 'o', colour: '#d4ee8a', hp: 4, atk: '1d2', acc: 60, dodge: 10, armour: 0, speed: 80, xp: 1, depth: [99, 99], freq: 0, sleep: 0, noLoot: true,
    traits: ['bursts into poison'],
    desc: 'A puffball the size of your head, drifting on the draught. It bursts when it touches something warm. Better to pop it from a distance.',
    act(g, m, c) {
      if (c.dd > 1) return false;
      g.damage(m, m.hp, 'burst', null);
      return true;
    },
    onDeath(g, m) {
      g.splash(m.x, m.y, 1, (t) => {
        if (t !== g.player) return;
        g.damage(t, g.rng.int(1, 3), 'spores', null);
        if (t.hp > 0 && g.addStatus(t, 'poison', 5)) g.msg('You choke on a cloud of spores!', 'bad');
      }, '#c8e070');
    } },

  // ---- townsfolk of Emberwell (depth 0): harmless, never spawn below ----
  // `townsfolk: true` monsters wander the town, never fight, and you swap places
  // with them instead of attacking.
  { id: 'lamplighter', name: 'lamplighter', glyph: 'l', colour: '#ffcf7a', hp: 8, atk: '1d1', acc: 0, dodge: 10, armour: 0, speed: 80, xp: 0, depth: [0, 0], freq: 0, townsfolk: true, noLoot: true,
    desc: 'Carries a long pole with a hooked wick and a can of the town’s oil. Every lamp in Emberwell is someone’s job.' },
  { id: 'urchin', name: 'street urchin', glyph: 'u', colour: '#e8c8a0', hp: 5, atk: '1d1', acc: 0, dodge: 30, armour: 0, speed: 120, xp: 0, depth: [0, 0], freq: 0, townsfolk: true, noLoot: true,
    desc: 'Barefoot, sooty and very interested in your pockets. Born up here; has never seen the dark below.' },
  { id: 'cistern_cat', name: 'cistern cat', glyph: 'c', colour: '#b8b0a4', hp: 4, atk: '1d1', acc: 0, dodge: 40, armour: 0, speed: 100, xp: 0, depth: [0, 0], freq: 0, townsfolk: true, noLoot: true,
    desc: 'Lean, grey and smug. Keeps the town’s rats to a respectable number.' },
];
