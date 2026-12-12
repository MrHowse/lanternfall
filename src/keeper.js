// The Keeper ending (roadmap group 9, item 5): with every page of the Codex
// known, lifting the Dawnstone also offers SET IT BACK, a keeper's win. An
// engine mixin (no DOM): keeperMethods is mixed into Game.prototype at the
// bottom of game.js, and installKeeper() wraps summary() (after the Dawn Road,
// so it wraps last). Numbers and words live in src/data/keeper.js; the ending
// is added in src/packs/keeper.js.
//
// Run state: s.dawn.setBack (true once set back) and s.ending === 'keeper'.
// s.won stays true, as for every win (tools/test-dawnroad.mjs checks it is the
// boolean). No per-level state.
// Chronicle: a { t: 'keeperWin', calling, name } event; the reducer below
// counts chron.totals.keeperWins (the Archivist's unlock) and keeps the first
// in chron.flags.keeperFirst = { night, name, calling }.
//
// The bot ignores it: Bot.pickEnding (tools/sim.mjs) takes END HERE, or the
// road with --dawn, and never collects Codex pages.
import { KEEPER, KEEPER_TEXT } from './data/keeper.js';
import { CODEX } from './data/echoes.js';
import { codexFound } from './echoes.js';
import { registerChronicleReducer } from './chronicle.js';

// Is every Codex page in `found` (a Set of page ids)?
export const codexComplete = (found) => CODEX.length > 0 && CODEX.every((p) => found.has(p.id));

export const keeperMethods = {
  // May the stone be set back? Every Codex page known (pages found tonight
  // count), and not in today's descent or a walked road.
  keeperReady() {
    const s = this.s;
    if (!s || s.daily || s.walk) return false;
    return codexComplete(codexFound(s.chron?.codex, s.chronOut));
  },
  // The 'keeper' ending's take (src/packs/keeper.js): the stone back on the
  // floor where you stand, and the descent won.
  takeKeeper() {
    const s = this.s, p = this.player;
    if (s.over) return false;
    s.dawn = { ...(s.dawn || {}), carrying: false, setBack: true };
    s.items.push(this.makeItem('dawnstone', { x: p.x, y: p.y })); // for the final map: it lies where it was lifted
    this.msg(KEEPER_TEXT.setBack, 'story');
    this.fx.push({ t: 'keeper', x: p.x, y: p.y });
    this.winDescent('keeper');
    this.chronEvent?.({ t: 'keeperWin', calling: s.kit || 'wanderer', name: p.name || '' });
    this.emit('keeperWin');
    return true;
  },
};

// ---------- wrapped engine methods ----------
// summary   s.ending for the records; a keeper win scores KEEPER.scoreMult times.
// The endings are exclusive, so the score is never multiplied by both the
// Dawn Road's DAWN.scoreMult and this.
export function installKeeper(proto) {
  if (proto._keeperInstalled) return;
  proto._keeperInstalled = true;
  const summary = proto.summary;
  proto.summary = function summaryKept() {
    const out = summary.call(this);
    out.ending = this.s.ending || null;
    if (this.s.ending === 'keeper') {
      out.keeper = true;
      out.score = Math.round(out.score * KEEPER.scoreMult);
    }
    return out;
  };
}

// ---------- the Chronicle ----------
// A keeper win: counted in totals.keeperWins (opens the Archivist), and the
// first one is kept. The ordinary 'win' event already teaches the Warden the calling.
registerChronicleReducer('keeperWin', (c, e) => {
  c.totals.keeperWins = (c.totals.keeperWins || 0) + 1;
  if (!c.flags.keeperFirst) c.flags.keeperFirst = { night: c.night, name: e?.name || '', calling: e?.calling || null };
  return KEEPER_TEXT.night(e?.name);
});
