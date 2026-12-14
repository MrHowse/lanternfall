// "Describe surroundings" (group 11h): the D key's summary of where you are,
// for players who use a screen reader or would rather read than look:
//   Depth 4, Lower Brineway, the Chandlers’ Ward. Health 23 of 30. Oil 640, Open.
//   In sight: tunnel goblin, 3 north-east, hunting, badly hurt; rat, 7 west, asleep.
//   Underfoot: tallow grease. Stairs down 12 south-east. City lamp 5 north, dark.
// Only what you can see or have seen is named: monsters you can see now
// (visibleMonsters), the stairs and the city lamp once their tile is seen.
// It reads the game and changes nothing: no turn passes and no dice are rolled.
// The UI writes it to the log as an 'info' line, which also reaches the
// screen-reader live region (#sr-log).
import { TILE, T } from './tiles.js';
import { idx, inside } from './mapgen.js';
import { dist } from './fov.js';
import { compass, DIAL } from './lantern.js';
import { TOWN_NAME } from './data/shops.js';

// At most this many monsters are named; the rest are "and N more".
export const DESCRIBE_MONSTERS = 5;

const where = (p, x, y) => {
  const d = dist(p.x, p.y, x, y);
  return d === 0 ? 'here' : `${d} ${compass(x - p.x, y - p.y)}`;
};

// Where an aimed tile is, exactly: off the eight compass lines it is two steps,
// the longer first ("3 east, 1 south"), so moving the aim always changes what is said.
const aimWhere = (p, x, y) => {
  const dx = x - p.x, dy = y - p.y;
  if (!dx || !dy || Math.abs(dx) === Math.abs(dy)) return where(p, x, y);
  const ew = `${Math.abs(dx)} ${dx > 0 ? 'east' : 'west'}`, ns = `${Math.abs(dy)} ${dy > 0 ? 'south' : 'north'}`;
  return Math.abs(dx) > Math.abs(dy) ? `${ew}, ${ns}` : `${ns}, ${ew}`;
};

export const describeMethods = {
  // A monster's state in a word, as the badge over its head shows it.
  describeState(m) {
    if (this.harmless?.(m)) return 'peaceful';
    if (m.asleep || m.status?.asleep) return 'asleep';
    if (this.isFleeing?.(m)) return 'fleeing';
    if (m.hunting) return 'hunting';
    return 'awake';
  },

  // How hurt a monster is, in words matching its health bar's colour in In sight
  // (more than half green, more than a quarter yellow, else red); '' when unhurt.
  describeHurt(m) {
    const f = m.hp / m.maxHp;
    return f >= 1 ? '' : f > 0.5 ? 'lightly hurt' : f > 0.25 ? 'hurt' : 'badly hurt';
  },

  // Where the lantern is when it is not in your hand: set down (and where), or
  // stolen (and where, only while you can see the thief).
  describeLantern(l) {
    const p = this.player, here = (l.depth ?? this.s.depth) === this.s.depth;
    if (l.carriedBy) {
      const m = here && this.visibleMonsters().find((o) => o.id === l.carriedBy);
      return m ? `lantern stolen, ${where(p, m.x, m.y)}` : 'lantern stolen';
    }
    return here ? `lantern set down ${where(p, l.x, l.y)}` : `lantern set down on depth ${l.depth}`;
  },

  // What an aim is on, read out while you aim a throw, wand, shot or hook: a
  // monster you can see, as In sight names it, or else just where the tile is.
  describeAt(x, y) {
    const p = this.player, m = this.monsterAt(x, y), at = aimWhere(p, x, y);
    return m && this.canSee(m) && !m.disguised ? `${this.name(m).replace(/^the /, '')}, ${at}, ${this.describeState(m)}` : at;
  },

  describeSurroundings() {
    const s = this.s, p = this.player, lv = this.level;
    if (!s || !p || !lv) return '';
    const parts = [];
    if (s.depth === 0) parts.push(`${TOWN_NAME}, the town at the top.`);
    else {
      const street = this.depthName?.(s.depth, true) || 'the dark', dname = this.district?.()?.name?.replace(/^The /, 'the ');
      parts.push(`Depth ${s.depth}, ${street}${dname && dname !== street ? `, ${dname}` : ''}.`);
    }
    parts.push(`Health ${Math.max(0, p.hp)} of ${p.maxHp}.`);
    const st = this.stats();
    const lamp = p.noLantern ? 'no lantern' : p.lantern ? this.describeLantern(p.lantern) : p.oil <= 0 ? 'dry' : DIAL[st.dial]?.name || 'lit';
    parts.push(`Oil ${Math.ceil(Math.max(0, p.oil))}, ${lamp}.`);
    // Monsters in sight, nearest first (then west to east, north to south, so the order never wobbles).
    const mons = this.visibleMonsters()
      .map((m) => ({ m, d: dist(p.x, p.y, m.x, m.y) }))
      .sort((a, b) => a.d - b.d || a.m.y - b.m.y || a.m.x - b.m.x);
    if (!mons.length) parts.push('Nothing in sight.');
    else {
      const named = mons.slice(0, DESCRIBE_MONSTERS).map(({ m }) => `${this.name(m).replace(/^the /, '')}, ${where(p, m.x, m.y)}, ${this.describeState(m)}${this.describeHurt(m) ? `, ${this.describeHurt(m)}` : ''}`);
      const more = mons.length - named.length;
      parts.push(`In sight: ${named.join('; ')}${more > 0 ? `; and ${more} more` : ''}.`);
    }
    // Underfoot: the ground if it is more than floor (stairs are named below, as "here"),
    // a surface, and what lies there.
    const under = [];
    const t = lv.tiles[idx(lv, p.x, p.y)];
    if (![T.FLOOR, T.PAVE, T.STAIRS, T.UPSTAIRS].includes(t) && TILE[t]?.name) under.push(TILE[t].name);
    const sf = this.surfaceAt?.(p.x, p.y);
    if (sf) under.push(this.surfaceDef?.(sf)?.name || sf);
    for (const it of s.items) if (it.x === p.x && it.y === p.y) under.push(this.itemName(it));
    if (under.length) parts.push(`Underfoot: ${under.join(', ')}.`);
    // The ways on, and the city lamp, once seen.
    const seen = (q) => q && inside(lv, q.x, q.y) && !!lv.seen[idx(lv, q.x, q.y)];
    if (seen(lv.stairs)) parts.push(`Stairs down ${where(p, lv.stairs.x, lv.stairs.y)}.`);
    if (s.depth > 0 && seen(lv.start) && lv.tiles[idx(lv, lv.start.x, lv.start.y)] === T.UPSTAIRS) parts.push(`Stairs up ${where(p, lv.start.x, lv.start.y)}.`);
    if (lv.lamp && seen(lv.lamp)) parts.push(`City lamp ${where(p, lv.lamp.x, lv.lamp.y)}, ${lv.lamp.lit ? 'lit' : 'dark'}.`);
    return parts.join(' ');
  },
};
