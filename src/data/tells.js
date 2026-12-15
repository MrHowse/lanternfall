// Tells: heavy attacks a monster winds up in plain sight, one turn (or more)
// before they land. The engine is src/tells.js; the pack src/packs/tells.js
// hands these to the monsters with api.editMonster(id, { tells: [...] }).
//
// Fields (see MODDING.md, "Tells"):
//   id, name      a short id, and the name the tooltip shows ("Overhead smash")
//   chance        the chance, each turn it could, that the monster starts this tell instead of attacking
//   windup        turns between the warning and the blow (1 = it lands on the monster's next turn)
//   shape         'cone' (a wedge towards you), 'line' (a straight line towards you),
//                 'ring' (every tile within `range` of the monster; 0 = the monster itself),
//                 'leap' (the first `range` tiles of a line towards you; the monster jumps along it)
//   range         how far the shape reaches; the monster only starts it when you are inside
//   minRange      (optional) only start it when you are at least this far away
//   maxRange      (optional) only start it when you are at most this far away (default `reach`, else `range`)
//   reach         (optional) how far off an `at: 'target'` tell starts, its cells centred on you
//   at            'self' (default) or 'target': a ring centred on you instead of the monster
//   dmg           dice for everyone in the cells, friend or foe ('' or absent: no damage)
//   kind          damage kind ('melee', 'fire', 'cold', 'shove', 'light' ...): colours the numbers
//   status, turns a status everyone hit also gets
//   start, verb   "The deep ogre <start>." when it begins; "The deep ogre <verb>." when it lands
//   colour        the colour of the warning hatch on the floor
//   effect        a built-in extra: 'rubble' (rubble in the cells is flattened), 'freeze'
//                 (water in the cells freezes: emits 'freeze', see src/ice.js), 'leap' (the monster jumps first),
//                 'guard' (armour and a counter until its next turn), 'cage' (bone pillars)
//   minPhase      (optional) a boss only uses it from this phase on (m.phase, src/legends.js)
//   cooldown      (optional) turns before the same monster starts another tell (default TELL_COOLDOWN)
//   resolve(game, m, cells, tell)  (optional, for mods) runs when it lands, after the damage

// How long a monster waits after a tell before it may start another one.
export const TELL_COOLDOWN = 3;
// Stagger: one hit of at least this fraction of the monster's maximum health
// cancels the tell it is winding up and costs it its next turn.
export const STAGGER_FRAC = 0.3;
export const STAGGER_FRAC_BOSS = 0.4;
// The knight's shield wall: extra armour (rolled 0..n off each blow) and the counter's dice.
export const GUARD_ARMOUR = 6;
export const GUARD_COUNTER = '1d6';
// The priest's bone cage: how long the pillars stand.
export const CAGE_TURNS = 3;
// The drake's breath: how long water it crosses stays frozen (the ice pack, src/ice.js, handles 'freeze').
export const FREEZE_TURNS = 10;
// Half the angle of a cone, in degrees. 35 makes a wedge you can step out of sideways.
export const CONE_HALF_ANGLE = 35;

export const TELLS = {
  smash: {
    id: 'smash', name: 'Overhead smash', chance: 0.3, windup: 1, shape: 'cone', range: 3, dmg: '4d8', kind: 'melee',
    start: 'raises its club overhead', verb: 'brings its club down', colour: '#ff6a3a', hitsAll: true,
  },
  stomp: {
    id: 'stomp', name: 'Ground stomp', chance: 0.3, windup: 1, shape: 'ring', range: 1, dmg: '3d6', kind: 'shove', status: 'slow', turns: 2,
    start: 'lifts one great stone foot', verb: 'stamps, and the floor jumps', colour: '#c9b89a', effect: 'rubble', hitsAll: true,
  },
  breath: {
    id: 'breath', name: 'Cold breath', chance: 0.3, windup: 1, shape: 'line', range: 6, minRange: 2, dmg: '4d6', kind: 'cold',
    start: 'draws in a long, crackling breath', verb: 'breathes out a sheet of frost', colour: '#8ad8ff', effect: 'freeze', hitsAll: true,
  },
  lunge: {
    id: 'lunge', name: 'Lunge', chance: 0.3, windup: 1, shape: 'leap', range: 2, minRange: 2, dmg: '2d6+2', kind: 'melee',
    start: 'drops low, haunches bunched', verb: 'lunges', colour: '#ff9a6a', effect: 'leap', hitsAll: true,
  },
  shieldwall: {
    id: 'shieldwall', name: 'Shield wall', chance: 0.25, windup: 1, shape: 'ring', range: 0, minRange: 1, maxRange: 2,
    start: 'sets its shield and plants its feet', verb: 'lowers its shield', colour: '#d8c8a8', effect: 'guard', quiet: true,
  },
  cage: {
    id: 'cage', name: 'Bone cage', chance: 0.2, windup: 1, shape: 'ring', range: 1, at: 'target', reach: 6,
    start: 'rattles a fistful of knucklebones at you', verb: 'closes its fist, and bones burst up out of the floor', hit: 'Bone closes round you.', colour: '#d9d2ff', effect: 'cage',
  },
  sweep: {
    id: 'sweep', name: 'Chain sweep', chance: 0.15, windup: 2, shape: 'cone', range: 5, dmg: '5d6', kind: 'melee', minPhase: 1,
    start: 'gathers its burning chains in both fists', verb: 'sweeps its chains through the dark', colour: '#ff5a7a', hitsAll: true,
  },
  fling: {
    id: 'fling', name: 'Tallow fling', chance: 0.3, windup: 1, shape: 'line', range: 5, dmg: '1d6', kind: 'fire', status: 'burning', turns: 3,
    start: 'swings a pot of hot tallow back on its chain', verb: 'flings the hot tallow', colour: '#ffb347', hitsAll: true,
  },
};

// Which monsters get which tells (the pack attaches them; unknown ids are skipped,
// so 'deafogre' only gets one if a pack has added it).
export const MONSTER_TELLS = {
  ogre: ['smash'],
  deafogre: ['smash'],
  golem: ['stomp'],
  drake: ['breath'],
  hound: ['lunge'],
  knight: ['shieldwall'],
  priest: ['cage'],
  warden: ['sweep'],
  grisk: ['fling'],
};

// The drake's old breath attack now happens this often (as a fraction of before);
// the rest of the time it is the telegraphed Cold breath.
export const DRAKE_RANGED_KEEP = 0.5;

// Damage numbers coloured by kind (the renderer reads this).
export const DMG_COLOURS = { fire: '#ff8a3a', burning: '#ff8a3a', scald: '#ff8a3a', poison: '#8fdc5a', cold: '#8ad8ff', shove: '#b0b0b0', light: '#fff0a0' };

// A damage number's colours. Damage to you is always red, so "this hurt me"
// reads at a glance; its kind (fire, poison...) moves to the outline. Damage
// you or anything else deals is coloured by kind, as before. edge is null for
// the plain dark outline; burst is the spark colour (the kind's, if it has one).
export const DMG_PLAYER = '#ff5d5d';
export function dmgFloatColour(e) {
  const kind = DMG_COLOURS[e.kind] || null;
  if (e.player) return { fill: DMG_PLAYER, edge: kind, burst: kind || '#ff4d4d' };
  return { fill: kind || (e.crit ? '#ffe066' : '#fff4e0'), edge: null, burst: kind || '#ffcf99' };
}
