// Contextual hints: the pure part. No DOM here, so tools/test-hints.mjs runs it
// in Node. The UI (src/ui-guide.js) calls pickHint after every action with that
// action's effects, and showHint when it gets one back.
//
// The rules:
//   - each hint shows at most once per lifetime: chron.hints[id] (kept by the
//     reducer below, from a { t: 'hint', id } event) or this run's s.hints.seen
//   - at most one hint every HINT_GAP turns (s.hints.last); a hint with its own
//     gap (gap: 0, say) waits only that long after the last one
//   - hints are tried in list order, so the first one that matches wins
// Run state (saved with the run): s.hints = { seen: { id: turn }, last: turn | null }.
import { registerChronicleReducer } from './chronicle.js';
import { HINTS, HINT_GAP } from './data/hints.js';

// Every hint: the base list, plus whatever packs and mods add through the 'hints' filter.
export function hintList(game) {
  if (!game?.ask) return HINTS;
  if (game._hintList && game._hintReg === game.reg) return game._hintList;
  let list = HINTS.slice();
  try { list = game.ask('hints', list); } catch { list = HINTS.slice(); }
  game._hintReg = game.reg;
  game._hintList = Array.isArray(list) ? list.filter((h) => h && h.id && typeof h.when === 'function' && h.text) : HINTS.slice();
  return game._hintList;
}

export function hintState(game) {
  const s = game.s;
  if (!s.hints || typeof s.hints !== 'object') s.hints = { seen: {}, last: null };
  s.hints.seen ||= {};
  return s.hints;
}

// Has this hint been shown, ever? chron: the lifetime Chronicle (or the run's copy).
export function hintSeen(game, id, chron = game?.s?.chron) {
  return !!(chron?.hints?.[id]) || game?.s?.hints?.seen?.[id] != null;
}

// The next hint to show, or null. events: this action's effects (game.fx
// entries); { t: 'tick' } is added at the end. opts: { chron, gap, off }.
export function pickHint(game, events = [], opts = {}) {
  if (!game?.s || !game.player || opts.off || game.s.over) return null;
  const st = hintState(game), gap = opts.gap ?? HINT_GAP;
  const since = st.last == null ? Infinity : game.s.turn - st.last;
  const chron = opts.chron || game.s.chron;
  const evs = [...(events || []), { t: 'tick' }];
  for (const h of hintList(game)) {
    if (hintSeen(game, h.id, chron)) continue;
    if (since < (typeof h.gap === 'number' ? Math.min(h.gap, gap) : gap)) continue;
    for (const e of evs) {
      let ok = false;
      try { ok = !!h.when(game, e); } catch { ok = false; }
      if (ok) return h;
    }
  }
  return null;
}

// Show a hint: a 'hint' line in the log, and a note for the Chronicle.
export function showHint(game, h) {
  const st = hintState(game);
  st.seen[h.id] = game.s.turn;
  st.last = game.s.turn;
  game.chronEvent?.({ t: 'hint', id: h.id });
  game.msg(h.text, 'hint');
  return h;
}

// Fold a hint into the Chronicle, so it never shows again.
registerChronicleReducer('hint', (c, e) => {
  if (e.id) c.hints[e.id] = true;
  return null;
});
