// Walk their road (roadmap group 8): the numbers and the words. The engine side
// is src/walkroad.js; the pages and the map mark are src/ui-walkroad.js.
//
// A death in the Line of the Flame keeps the seed of its descent and the spot
// where the delver fell. Walking their road starts a new descent on that seed:
// the same streets, made the same way (each depth rolls on a stream of its own,
// game.onLevelStream in src/game.js), with a mark where they fell. Go deeper
// than that mark, or win if they fell in the Warden's hall, and they count as
// avenged in the Chronicle. Your flame keeps no memories on another's road, the
// Warden remembers nothing, and no fallen lanterns burn there, so the night is
// as close to theirs as the city can make it.

import { causeName } from './memories.js';

// How the levels of a descent were made. A death record carries this as
// `levels`; only records made the current way (levels >= WALK_LEVELS) can be
// walked, because older descents rolled their levels on the run's own stream,
// which moved with every step taken, so their streets cannot be made again.
export const WALK_LEVELS = 1;
// How many walked roads the Chronicle keeps (chron.flags.roads, newest last).
export const ROADS_MAX = 30;
// The glyph and colour of the mark where they fell (the Shaft already marks
// where your line went out with †).
export const WALK_GLYPH = '†';
export const WALK_COLOUR = '#e8d8b0';

const first = (name) => String(name || 'Someone').split(' ')[0];

export const WALK_TEXT = {
  // The log, in Emberwell, as the descent starts.
  start: (w) => `You walk ${w.name}'s road: their seed, night ${w.night}. They fell on depth ${w.depth}${w.place ? `, ${w.place}` : ''}, and a chalk mark waits there. On another's road your flame keeps no memories of its own.`,
  // Arriving on the depth where they fell.
  arrive: (w) => `${first(w.name)} fell somewhere on this street. Their mark is here.`,
  // The mark seen for the first time.
  seen: (w) => `A chalk mark on the stones, and a lantern's soot ring: this is where ${w.name} fell${w.by ? `, taken by ${causeName(w.by)}` : ''}.`,
  // Standing on it.
  stand: (w) => `You stand where ${first(w.name)} fell. The soot is still warm, or you imagine it is.`,
  // Gone past it: deeper than the mark, or the Dawnstone lifted in their hall.
  passed: (w) => `You have gone further than ${w.name} did. Their road is walked; the Chronicle will count them avenged.`,
  // The mark's tooltip.
  tip: (w) => `Where ${w.name} fell, night ${w.night}${w.by ? `, taken by ${causeName(w.by)}` : ''}. Go deeper than this to avenge them.`,
  tipPassed: (w) => `Where ${w.name} fell, night ${w.night}. You have walked past it: they are avenged.`,
  // The Night card, when the run that walked it ends.
  night: (w, by) => `${by} walked ${w.name}'s road past depth ${w.depth}. ${first(w.name)} is avenged.`,
  // The game-over line, when the road was not walked past.
  short: (w) => `${first(w.name)}'s mark was on depth ${w.depth}. Their road is still unwalked.`,
};
