// Lantern arts in the UI: Flash (key e) goes straight to the engine; Lance
// (key a) aims first, with the same targeting as a wand (src/ui.js setTarget,
// targetKey and fire know the 'lance' mode). The engine side is src/lanternarts.js.
// Installed into the UI class with one line in src/ui.js.
import { LANCE } from './data/lanternarts.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// With nothing to aim at, where the aim starts: the tile beside you towards the
// longest clear beam (east first on a tie), never a wall, so a lance down a
// corridor needs no fixing first. Reads zapPath only; changes nothing.
const DIRS8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
export function lanceDefaultAim(g) {
  const p = g.player, R = g.lanceRange?.() ?? LANCE.range;
  let best = null, len = -1;
  for (const [dx, dy] of DIRS8) {
    const n = g.lancePath(p.x + dx * R, p.y + dy * R).path.length;
    if (n > len) { len = n; best = { x: p.x + dx, y: p.y + dy }; }
  }
  return best;
}

export function installLanternArtsUi(UI) {
  const P = UI.prototype;
  if (P.startLance) return;

  // e: flash. Takes a turn; a refusal (cooldown, too little oil) costs none.
  P.doFlash = function () { const g = this.game; g.flash(); this.after(); };

  // a: aim a lance. Refusals are said at once, before any aiming.
  P.startLance = function () {
    const g = this.game, p = g.player;
    const why = g.artBlock('A lance', g.lanceCost?.() ?? LANCE.oil);
    if (why) { g.msg(why, 'dim'); this.after(); return; }
    const list = g.visibleMonsters().filter((m) => cheb(m.x, m.y, p.x, p.y) <= (g.lanceRange?.() ?? LANCE.range) && !m.disguised && !g.mdef(m).townsfolk)
      .sort((a, b) => (a.asleep - b.asleep) || cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
    this.targeting = { mode: 'lance', list, i: 0, radius: 0,
      label: `Lance (${g.lanceCost?.() ?? LANCE.oil} oil): aim with mouse or arrows, Tab cycles targets, Enter or a casts the beam, Esc cancels` };
    const first = list[0];
    const at = first || lanceDefaultAim(g);
    this.setTarget(at.x, at.y);
  };
}
