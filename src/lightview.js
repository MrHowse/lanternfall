// Lightview (key w): the light rules, drawn on the map and said in plain words.
// Pure functions over a Game: no DOM, nothing written to the game, no random
// numbers, so Node can test them (tools/test-lightview.mjs) and the bot never
// sees them. src/render-lightview.js draws what lightview() returns and
// src/ui-lightview.js toggles it, lists the rules beside the map and adds
// explainTile() to the hover tooltip.
//
// Every number comes from the live tables, never a copy: DIAL (src/lantern.js)
// for the notice ring, UNLIT_NOTICE / MOSS_NOTICE / SHROUD_WICK beside it,
// LAMP_RADIUS (src/data/lamps.js), SHARD_NOTICE (src/data/umbral.js) and
// BLIND_NOTICE (src/data/photic.js). The ring radius is g.stats().notice, the
// same number noticePlayer() uses. Distances there are counted in king moves
// (dist() in src/fov.js), so the ring is drawn as a square.
import { DIAL, UNLIT_NOTICE, MOSS_NOTICE, SHROUD_WICK, AMBUSH_MULT } from './lantern.js';
import { idx, inside } from './mapgen.js';
import { TILE } from './tiles.js';
import { dist, edist } from './fov.js';
import { LAMP_RADIUS } from './data/lamps.js';
import { SHARD_NOTICE } from './data/umbral.js';
import { BLIND_NOTICE } from './data/photic.js';
import { lensFacts } from './data/lenses.js';
import { INK } from './data/inkdark.js';

// The three light levels, as lightMap() keeps them.
export const LIGHT_DARK = 0, LIGHT_AMBIENT = 1, LIGHT_LIT = 2;
export const LIGHT_NAMES = ['Dark', 'Ambient', 'Lit'];
// One line each for the legend.
export const LIGHT_TEXT = [
  'No light reaches it. Umbral ground holds here.',
  'Lasting light: glowing moss, glowcaps, a relit lamp. It never goes out.',
  'In reach of a burning light, along a clear line.',
];
// What each kind of light source is, in words. Unknown kinds (a mod's) fall back to 'a light'.
export const SOURCE_NAMES = {
  lantern: 'your lantern',
  setLantern: 'your set-down lantern',
  cityLamp: 'a relit city lamp',
  kindling: 'the lamp you are kindling',
  townLamp: 'the town’s street lamps',
  brazier: 'a brazier',
  landmark: 'an old light of the city',
  fire: 'fire on the floor',
  gutter: 'a fallen delver’s lantern',
  kindled: 'a kindled creature’s glow',
  lance: 'the line your lance lit',
  mote: 'a mote of light you cast (Moth-lure)',
  sear: 'the line your searing glass burnt',
  votive: 'a wayside candle you lit',
};
export const sourceName = (kind) => SOURCE_NAMES[kind] || 'a light';

const tiles = (n) => `${n} tile${n === 1 ? '' : 's'}`;

// Why you are seen from as far as you are: { r, lines, hidden }. r is the
// radius of your notice ring (stats().notice, then a shard's dark); lines say
// each rule that set it, in order, ending with what the dial would change.
export function noticeRule(g) {
  const p = g.player, lv = g.level, st = g.stats();
  const lines = [];
  const name = DIAL[st.dial]?.name || 'Shuttered';
  // A worn lens (src/data/lenses.js) and a glowworm brew move the lit range: the same rule as lanternStats().
  const adj = (st.noticeAdj || 0) + (st.noticeBrew || 0), litAt = (n) => (adj ? Math.max(UNLIT_NOTICE, DIAL[n].notice + adj) : DIAL[n].notice);
  const lens = g.equipped?.('lens');
  const gear = `your ${lens && g.idef(lens)?.notice ? g.itemName(lens) : 'gear'}`, brew = 'the glowworm brew';
  const moves = (who, n, s = 's') => `${who} ${n < 0 ? `soften${s} it by ${-n}` : `spread${s} it by ${n}`}`;
  // Gear and brew together: each part, or (where the floor cut it short) the two as one.
  const how = !st.noticeLens ? '' : !(st.noticeBrew && st.noticeAdj) ? moves(st.noticeBrew ? brew : gear, st.noticeLens)
    : st.noticeAdj + st.noticeBrew === st.noticeLens ? `${moves(gear, st.noticeAdj)} and ${moves(brew, st.noticeBrew)}` : moves(`${gear} and ${brew}`, st.noticeLens, '');
  if (st.lit) lines.push(`Seen from ${litAt(st.dial)}: your lantern is at ${name}${how ? `, and ${how}` : ''}.`);
  else {
    const why = p.noLantern ? 'you have no lantern' : p.lantern ? 'your lantern is set down, not in your hand'
      : p.oil <= 0 ? 'your lantern has no oil' : st.dial === 0 ? 'your lantern is shuttered' : 'your lantern is not lighting you';
    lines.push(`Seen from ${UNLIT_NOTICE}: ${why}.`);
  }
  const onLit = !!lv && inside(lv, p.x, p.y) && !!lv.lit[idx(lv, p.x, p.y)];
  if (onLit && (!st.lit || st.dial <= 1) && MOSS_NOTICE > (st.lit ? litAt(st.dial) : UNLIT_NOTICE)) {
    lines.push(`But you stand in lasting light, so you are seen from ${MOSS_NOTICE}.`);
  }
  let r = st.notice;
  if (st.noticeCap < st.noticeBase) lines.push(`Your shroud keeps you hidden past ${SHROUD_WICK} at Wick.`);
  if (g.inGloam?.(p.x, p.y) && SHARD_NOTICE < r) { r = SHARD_NOTICE; lines.push(`A shard’s dark wraps you: nothing picks you out past ${SHARD_NOTICE}.`); }
  const hidden = !!(st.unseen || p.status?.invisible);
  if (st.unseen) lines.push('With no light of your own, your shroud hides you from anything not right beside you.');
  else if (p.status?.invisible) lines.push('You are unseen: only something right beside you can tell you are there.');
  // What turning the dial would do (only when it is yours to turn).
  if (!p.noLantern && !p.lantern && g.s.depth > 0) {
    const shut = onLit ? MOSS_NOTICE : UNLIT_NOTICE;
    if (st.lit) lines.push(`Shutter (f) and you are seen from ${shut}${onLit ? ', the light you stand in still shows you' : ''}.`);
    if (st.lit && st.dial < 3) lines.push(`Turn it up (]) and you are seen from ${litAt(st.dial + 1)}.`);
  }
  lines.push(`A thing must also have a clear line to you. Blind things go by sound: they notice you from ${BLIND_NOTICE}, whatever the dial.`);
  return { r, lines, hidden };
}

// The light source that lights (x, y), the way castLight() decides it, or null.
export function sourceAt(g, x, y) {
  for (const q of g.lightSources()) {
    if (edist(x, y, q.x, q.y) <= q.r + 0.5 && g.clearLine(q.x, q.y, x, y)) return q;
  }
  return null;
}

// Everything the overlay draws, for the current level:
//   cells   a copy of lightMap(): 0 dark, 1 ambient, 2 lit, for the tiles in view (g.vis)
//   memory  for tiles seen before but not in view: 1 where lasting light lies (lv.lit), else 0.
//           Never the live map there, so Lightview shows no light you could not see.
//   ring    { x, y, r, lines, hidden }: your notice ring and why it is that wide
//   bait    { x, y, r } the ring round your set-down lantern, if it burns on this level:
//           a monster that has not seen you comes to look at it from this far
//   lamp    { x, y, r } a relit city lamp's shelter (no wanderers turn up inside), or null
//   umbral  [{ x, y, holds }] umbral ground you have found, and whether it holds you now
export function lightview(g) {
  const lv = g?.level, p = g?.player;
  if (!lv || !p) return null;
  const cells = Uint8Array.from(g.lightMap());
  const memory = Uint8Array.from(lv.lit, (v) => (v ? 1 : 0));
  const rule = noticeRule(g);
  const set = g.setLanternHere?.();
  const bait = set && set.burning ? { x: set.x, y: set.y, r: DIAL[set.dial].notice } : null;
  const l = lv.lamp;
  const lamp = l && l.lit ? { x: l.x, y: l.y, r: LAMP_RADIUS } : null;
  const umbral = [];
  for (const i of g.umbralList?.() || []) {
    if (g.hollowKnown && !g.hollowKnown(i)) continue; // unfound ground stays a secret
    const x = i % lv.w, y = (i / lv.w) | 0;
    if (!TILE[lv.tiles[i]]?.umbral) continue;
    umbral.push({ x, y, holds: !g.umbralLitAt(x, y, p) });
  }
  return { cells, memory, ring: { x: p.x, y: p.y, ...rule }, bait, lamp, umbral };
}

// The legend's rules, for the panel beside the map: [{ title, text }].
export function lightviewRules(g, view = lightview(g)) {
  if (!view) return [];
  // The first line's 'Seen from N: ' is the title already.
  const [first, ...rest] = view.ring.lines;
  const why = first.replace(/^Seen from \d+: /, '');
  const out = [{ title: `Seen from ${view.ring.r}`, text: [why[0].toUpperCase() + why.slice(1), ...rest].join(' ') }];
  if (view.bait) out.push({ title: 'Your set-down lantern', text: `Anything that has not seen you, and has a line to it, comes to look from ${view.bait.r} tiles away.` });
  if (view.lamp) out.push({ title: 'A relit lamp', text: `No wanderer turns up within ${view.lamp.r} tiles of it, and its light never goes out.` });
  const lens = g.equipped?.('lens'), facts = lens && lensFacts(g.idef(lens));
  if (facts) out.push({ title: `Your ${g.itemName(lens)}`, text: `Fitted over the glass: ${facts}.` });
  if (view.umbral.length) out.push({ title: 'Umbral ground', text: 'It holds you only while no light touches it, your own lantern included.' });
  // The Inkdark (src/inkdark.js): only on a level with a night well.
  if (g.inkLevel?.()) {
    const left = g.inkLeakIn();
    out.push({ title: 'The ink', text: `${left > 0 ? `This level’s night well leaks in ${left} turns. ` : ''}Ink spreads only into dark floor: any light stops it. Your lantern at ${DIAL[INK.recedeDial].name} or brighter pushes back ${INK.recede} cells a turn; fire burns it away. In it your oil burns ${INK.burn} times as fast.` });
  }
  out.push({ title: 'From the dark', text: `Strike something awake that is not hunting you, from a tile no other light reaches, at Wick or shuttered: ${AMBUSH_MULT} times the damage.` });
  return out;
}

// Plain-words lines for one tile, for the hover tooltip while Lightview is on.
export function explainTile(g, x, y) {
  const lv = g?.level, p = g?.player;
  if (!lv || !p || !inside(lv, x, y)) return [];
  const i = idx(lv, x, y);
  const lines = [];
  const level = g.lightMap()[i];
  const t = TILE[lv.tiles[i]];
  if (!g.vis?.[i]) {
    // Remembered, not in sight: only what you saw (lasting light), never a light you can't see now.
    lines.push(lv.lit[i] ? 'Remembered (faint 1): lasting light lay here when you saw it.' : 'Remembered (faint 0): out of sight, and dark when you saw it.');
  } else if (level === LIGHT_LIT) {
    const q = sourceAt(g, x, y);
    lines.push(`Lit (2): ${q ? `${sourceName(q.kind)} reaches it (radius ${q.r})` : 'a light reaches it'}.${lv.lit[i] ? ' Lasting light lies under it too.' : ''}`);
  } else if (level === LIGHT_AMBIENT) {
    lines.push(`Ambient (1): ${lv.warm ? 'the town’s lamps' : 'lasting light, from moss, glowcaps or a relit lamp'}.`);
  } else {
    lines.push(g.inGloam?.(x, y) ? 'Dark (0): a shard’s dark drinks the light here.' : 'Dark (0): no light reaches it.');
  }
  // Ink and night wells (src/inkdark.js), whatever the light.
  const il = g.inkLook?.(x, y);
  if (il?.well) lines.push(il.leakIn > 0 ? `A night well: it starts to leak ink in ${il.leakIn} turns.` : 'A night well, leaking ink.');
  else if (il?.ink) {
    // As the engine has it (src/inkdark.js): ink grows from any ink cell into dark
    // floor beside it, lit or not; only your own lantern at Open or brighter, in
    // hand and reaching the cell, pushes it back (inkPushedAt, the inkRecede test).
    const open = DIAL[INK.recedeDial].name;
    if (level > 0 && g.vis?.[i]) {
      lines.push(g.inkPushedAt?.(x, y)
        ? `Ink, in your light: your lantern at ${open} or brighter is pushing it back. Until it goes, it still spreads into dark floor beside it.`
        : `Ink, in light: light stops new ink, but this still spreads into dark floor beside it. Only your own lantern at ${open} or brighter pushes it back; fire burns it away.`);
    } else lines.push('Ink, in the dark: it spreads into the dark floor beside it.');
  }
  if (x === p.x && y === p.y) return lines.concat(noticeRule(g).lines);
  if (t?.umbral && g.vis?.[i] && (!g.hollowKnown || g.hollowKnown(i))) {
    lines.push(g.umbralLitAt(x, y, p) ? 'Umbral ground, and light touches it: it will not hold you.' : 'Umbral ground in the dark: it holds.');
  }
  if (g.lampSheltered?.(x, y)) lines.push(`Inside a relit lamp’s ring: no wanderer turns up within ${LAMP_RADIUS} of it.`);
  if (g.inHallow?.(x, y)) lines.push('Inside a Hallowed Ring: things of the dark cannot step in; no ink, no wanderers; you heal twice as fast.');
  if (g.onHolyGround?.(x, y)) lines.push('Holy ground: prayers said here cost 1 less devotion.');
  if (t?.walk) {
    const d = dist(x, y, p.x, p.y), { r, hidden } = noticeRule(g);
    if (hidden && d > 1) lines.push(`${tiles(d)} from you. Nothing here can tell you are there.`);
    else lines.push(`${tiles(d)} from you. ${d <= r ? `Inside your ${r}: something here with a clear line notices you.` : `Outside your ${r}: something here does not notice you, unless it is blind or already hunting you.`}`);
  }
  return lines;
}
