// Monster definitions. To add a monster, copy an entry and change it, or add
// one from a mod with api.addMonster({...}). Fields:
//   id, name, glyph, colour     how it looks
//   hp, atk (dice), acc, dodge, armour, speed (100 = normal, 200 = twice as fast)
//   xp                          experience for the kill
//   depth: [min, max]           which depths it appears on
//   freq                        how common it is (relative weight)
//   pack: [min, max]            appears in groups
//   sleep                       chance it starts asleep (default 0.6)
//   erratic                     chance each turn it moves at random
//   flee                        runs away below this fraction of HP
//   keepAway                    ranged monsters back off when you get this close
//   ranged: { dmg, range, chance, verb, glyph, colour, element, status, turns }
//                               (status/turns: applied to you when the shot hits)
//   drops: { items: [ids], chance }  may drop one of these items on death
//   onHit: { status, turns, chance }  status applied to you when it hits
//   drainOil                    oil drained from your lantern when it hits
//   splits                      splits in two when damaged (if HP allows)
//   regen                       HP regained per turn
//   shadow                      unseen unless lit or right next to you
//   mimic: { glyph, colour, name }   looks like an item until you get close
//   summon: { id, chance, max }      calls allies
//   boss, carries               special: the final guardian and what it drops
//   desc                        flavour for the info panel
export const MONSTERS = [
  { id: 'rat', name: 'cave rat', glyph: 'r', colour: '#c4a484', hp: 4, atk: '1d3', acc: 55, dodge: 15, armour: 0, speed: 110, xp: 1, depth: [1, 4], freq: 10,
    desc: 'A fat rat grown bold on whatever the city left behind.' },
  { id: 'bat', name: 'dusk bat', glyph: 'b', colour: '#9d8bb0', hp: 3, atk: '1d2', acc: 60, dodge: 35, armour: 0, speed: 160, xp: 1, depth: [1, 5], freq: 7, erratic: 0.5, sleep: 0.3,
    desc: 'Flits in and out of your light. Hard to pin down.' },
  { id: 'goblin', name: 'tunnel goblin', glyph: 'g', colour: '#8fbf5a', hp: 8, atk: '1d6', acc: 60, dodge: 15, armour: 1, speed: 100, xp: 3, depth: [2, 7], freq: 8, pack: [2, 4], flee: 0.25,
    desc: 'Scavengers who hunt in packs and scatter when hurt.' },
  { id: 'slinger', name: 'goblin slinger', glyph: 'g', colour: '#d8c25a', hp: 6, atk: '1d3', acc: 55, dodge: 15, armour: 0, speed: 100, xp: 4, depth: [3, 8], freq: 5, keepAway: 2,
    ranged: { dmg: '1d5', range: 6, chance: 0.6, verb: 'slings a stone at', glyph: '•', colour: '#cfc6b0' },
    desc: 'Keeps its distance and pelts you with stones.' },
  { id: 'hexer', name: 'goblin hexer', glyph: 'g', colour: '#c58bff', hp: 9, atk: '1d3', acc: 60, dodge: 20, armour: 0, speed: 100, xp: 7, depth: [4, 10], freq: 3, keepAway: 3, flee: 0.3,
    ranged: { dmg: '1d4', range: 7, chance: 0.45, verb: 'zaps a hex at', glyph: '~', colour: '#c58bff', status: 'slow', turns: 4 },
    drops: { items: ['w_slow', 'w_sparks', 'w_confuse'], chance: 0.3 },
    desc: 'A goblin with a stolen wand and the sense to stay out of reach. Its hexes slow you down.' },
  { id: 'jelly', name: 'glow jelly', glyph: 'j', colour: '#5ee6c8', hp: 16, atk: '1d4', acc: 50, dodge: 0, armour: 0, speed: 50, xp: 4, depth: [2, 7], freq: 5, splits: true, sleep: 0,
    desc: 'A slow, glowing mass. Cutting it only makes more of it.' },
  { id: 'skitter', name: 'bone skitter', glyph: 's', colour: '#e8e0d0', hp: 10, atk: '1d4', acc: 65, dodge: 20, armour: 1, speed: 130, xp: 5, depth: [3, 9], freq: 6,
    onHit: { status: 'poison', turns: 6, chance: 0.5 },
    desc: 'A spider built from scavenged bones. Its bite is poisoned.' },
  { id: 'wisp', name: 'lantern wisp', glyph: 'w', colour: '#ffd27a', hp: 5, atk: '1d2', acc: 70, dodge: 40, armour: 0, speed: 150, xp: 6, depth: [3, 12], freq: 4, erratic: 0.3, drainOil: 90, sleep: 0.2,
    desc: 'It feeds on flame. Each touch drinks oil from your lantern.' },
  { id: 'shambler', name: 'drowned shambler', glyph: 'z', colour: '#6f9aa8', hp: 28, atk: '1d10', acc: 60, dodge: 0, armour: 1, speed: 60, xp: 8, depth: [4, 10], freq: 6, sleep: 0.8,
    desc: 'A waterlogged corpse that never stopped walking. Slow, but hits hard.' },
  { id: 'mimic', name: 'coffer mimic', glyph: 'm', colour: '#d99a4e', hp: 26, atk: '2d5', acc: 70, dodge: 5, armour: 2, speed: 100, xp: 12, depth: [5, 14], freq: 3, sleep: 1,
    mimic: { glyph: '!', colour: '#e0b04a', name: 'a strange potion' },
    desc: 'It looked like treasure. It was not treasure.' },
  { id: 'hound', name: 'hollow hound', glyph: 'h', colour: '#c46a4a', hp: 15, atk: '1d8', acc: 70, dodge: 20, armour: 1, speed: 130, xp: 8, depth: [6, 12], freq: 6, pack: [3, 5], sleep: 0.4,
    desc: 'Lean, eyeless dogs that hunt by the smell of lamp oil.' },
  { id: 'adder', name: 'cinder adder', glyph: 'S', colour: '#ff7b3a', hp: 18, atk: '1d6', acc: 65, dodge: 20, armour: 2, speed: 110, xp: 14, depth: [7, 14], freq: 5, keepAway: 2,
    ranged: { dmg: '2d4', range: 5, chance: 0.5, verb: 'spits fire at', glyph: '*', colour: '#ff8a3d', element: 'fire' },
    desc: 'A snake of ash and embers that spits burning sap.' },
  { id: 'ogre', name: 'deep ogre', glyph: 'O', colour: '#b58b5a', hp: 45, atk: '2d8', acc: 60, dodge: 5, armour: 2, speed: 100, xp: 22, depth: [7, 15], freq: 4,
    desc: 'Huge, patient and hungry. Do not trade blows for long.' },
  { id: 'shade', name: 'gloom shade', glyph: 'n', colour: '#9fb4ff', hp: 22, atk: '2d5', acc: 75, dodge: 30, armour: 0, speed: 110, xp: 18, depth: [8, 15], freq: 4, shadow: true, regen: 1, sleep: 0.2,
    desc: 'A shape cut out of darkness. You only see it in the light, or when it is upon you.' },
  { id: 'knight', name: 'rust knight', glyph: 'K', colour: '#c27c52', hp: 40, atk: '2d7', acc: 75, dodge: 10, armour: 5, speed: 90, xp: 26, depth: [9, 15], freq: 4, sleep: 0.7,
    desc: 'An empty suit of armour still guarding a city that is gone.' },
  { id: 'priest', name: 'bone priest', glyph: 'p', colour: '#d9d2ff', hp: 26, atk: '1d6', acc: 60, dodge: 15, armour: 1, speed: 100, xp: 28, depth: [10, 15], freq: 3, keepAway: 3,
    summon: { id: 'skitter', chance: 0.18, max: 4 },
    ranged: { dmg: '2d5', range: 6, chance: 0.4, verb: 'hurls a bone curse at', glyph: '✦', colour: '#b9a8ff' },
    desc: 'Chants the old bones back together and sends them at you.' },
  { id: 'golem', name: 'stone golem', glyph: 'G', colour: '#a7a7a0', hp: 65, atk: '3d6', acc: 60, dodge: 0, armour: 6, speed: 70, xp: 34, depth: [11, 15], freq: 3, sleep: 0.9,
    desc: 'Walking masonry. Slow, nearly unbreakable. Better avoided.' },
  { id: 'drake', name: 'gloom drake', glyph: 'D', colour: '#7fd3ff', hp: 60, atk: '2d9', acc: 70, dodge: 15, armour: 3, speed: 110, xp: 50, depth: [12, 15], freq: 2,
    ranged: { dmg: '3d5', range: 6, chance: 0.35, verb: 'breathes cold fire at', glyph: '≈', colour: '#7fd3ff' },
    desc: 'A young dragon of the deep dark. Its breath burns cold.' },
  { id: 'warden', name: 'the Hollow Warden', glyph: '&', colour: '#ff5a7a', hp: 180, atk: '3d7', acc: 75, dodge: 15, armour: 4, speed: 100, xp: 200, depth: [99, 99], freq: 0, boss: true, sleep: 0,
    summon: { id: 'shade', chance: 0.12, max: 3 },
    ranged: { dmg: '3d6', range: 7, chance: 0.3, verb: 'lashes a chain of light at', glyph: '✦', colour: '#ff5a7a' },
    carries: 'dawnstone',
    desc: 'Keeper of the Dawnstone, the light that once hung over the city. It does not want to give it back.' },
];
