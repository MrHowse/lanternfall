// Kept lamps (long game III, roadmap group 10: "Lamp vigils"): the numbers and
// the words. The code is src/kept.js. In-game the word is "kept": "vigil" is
// already the Votary's prayer and the Chapel's free vigil (src/faith.js).
//
// A city lamp relit on a night stays lit for KEEP_NIGHTS more nights: Emberwell's
// lamplighters keep it burning. Topping one up during a descent adds a night, up
// to KEEP_MAX. At each night's end every kept lamp not relit or topped up that
// night loses a night, and on a night the Warden is not beaten it reaches up and
// dims the deepest of them by one more. At none, the lamp goes out.
import { LAMP_DEPTHS, LAMP_OIL } from './lamps.js';

export const KEEP_NIGHTS = 2;
export const KEEP_MAX = 3;

// chron.keptLamps = { [depth]: { nights, night, by } }, cleaned: depths 2-14 only,
// whole nights 1..KEEP_MAX (a lamp with none is gone), `night` the last night it
// was relit or topped up, `by` who did it (or null).
export function cleanKept(k) {
  const out = {};
  if (!k || typeof k !== 'object' || Array.isArray(k)) return out;
  for (const [d, e] of Object.entries(k)) {
    const depth = Number(d);
    if (!Number.isInteger(depth) || depth < LAMP_DEPTHS[0] || depth > LAMP_DEPTHS[1]) continue;
    if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
    const nights = Math.min(KEEP_MAX, Math.floor(Number(e.nights)));
    if (!(nights >= 1)) continue;
    const night = Number(e.night);
    out[depth] = { nights, night: Number.isFinite(night) && night >= 0 ? Math.floor(night) : 0, by: typeof e.by === 'string' && e.by ? e.by : null };
  }
  return out;
}

const nightsWord = (n) => (n === 1 ? 'one more night' : `${n} more nights`);
// A kept lamp's nights once topped up (src/kept.js tendLamp, the reducer keepLamp).
export const keptTopUp = (n) => Math.min(KEEP_MAX, (Number(n) || 0) + 1);
// Left alone, a kept lamp with n nights found on a later night burns tonight and n - 1 more.
// 'a, b and c'
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const leftAlone = (n) => (n <= 1 ? 'tonight, its last night' : `tonight and ${nightsWord(n - 1)}`);

export const KEPT_TEXT = {
  // In the log on arriving at a depth whose lamp is kept.
  arrive: (by) => `The city lamp on this street is burning: Emberwell's lamplighters have kept it lit since ${by || 'someone'} relit it.`,
  // The tile tooltip and the side panel.
  tip: (n) => `Kept burning by Emberwell's lamplighters: left alone, it burns ${leftAlone(n)}. Top it up (g) to claim it for this descent and keep it ${nightsWord(keptTopUp(n))} after this one.`,
  tipClaimed: (n) => `Kept burning by Emberwell's lamplighters, and topped up by you: ${nightsWord(n)} after this one.`,
  // The choice beside a kept lamp.
  title: 'A kept lamp',
  // home: false on the Dawn Road, where the line will not carry the stone.
  text: (n, home = true) => `Emberwell's lamplighters have kept this lamp burning. Left alone, it burns ${leftAlone(n)}. Top it up with ${LAMP_OIL} oil or a flask and it burns ${nightsWord(keptTopUp(n))} after this one, and counts as one of your lamps this descent.${home ? ' Or hold its post and ride the line home.' : ''}`,
  flask: 'Top it up from a flask',
  flaskDesc: 'The whole flask goes in. Your lantern keeps what it has.',
  lantern: `Top it up with ${LAMP_OIL} from your lantern`,
  lanternDesc: (oil) => `You have ${Math.ceil(oil)}. You will have ${Math.max(0, Math.ceil(oil - LAMP_OIL))}.`,
  home: 'Ride the line home',
  homeDesc: 'Hold its post a few turns and the line carries you up to Emberwell, free.',
  leave: 'You leave the lamp to the lamplighters.',
  needOil: `Topping it up takes ${LAMP_OIL} oil from your lantern, or a flask. You have neither to spare.`,
  // Topping one up.
  tended: (n) => `You top up the lamp. It burns brighter, and it is yours this descent: it will burn ${nightsWord(n)} after this one.`,
  // The Night card.
  out: (depth) => `The lamp at depth ${depth} has gone out.`,
  // Several going out on one night read as one line (foldKeptLines, src/kept.js).
  outMany: (depths) => `The lamps at depths ${andList(depths)} have gone out.`,
  dimmed: (depth) => `The Warden reached up through the dark: the lamp at depth ${depth} gutters.`,
  dimmedOut: (depth) => `The Warden reached up through the dark, and the lamp at depth ${depth} has gone out.`,
  // The Shaft: during a descent (the night in play counts), and between descents.
  shaft: (n) => `Kept burning by the lamplighters: left alone, it burns ${leftAlone(n)}.`,
  shaftNext: (n) => `Kept burning by the lamplighters: lit on the next ${n === 1 ? 'night' : `${n} nights`} if nobody tends it.`,
};

// The Lore of Ruin entry (src/lore.js).
export const KEPT_LORE = [
  { id: 'kept-lamp', name: 'Kept lamps', text: `Emberwell's lamplighters go down after you. A lamp relit on a night they keep burning for a night or two more: a lit ring waiting when you come back, and a stop on the line. Their oil is thin. A lamp left alone loses a night, and on a night the Warden is not beaten it reaches up and dims the deepest of them. Top one up and it is yours for the descent, it is spared that night's loss, and it gains a night besides (three at most): usually two more nights than if left alone.`, hint: 'Find a lamp still burning from an earlier night.' },
];
