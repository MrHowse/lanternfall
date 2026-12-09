// Lantern arts in the UI: Flash (key e) goes straight to the engine; Lance
// (key a) aims first, with the same targeting as a wand (src/ui.js setTarget,
// targetKey and fire know the 'lance' mode). The engine side is src/lanternarts.js.
// Installed into the UI class with one line in src/ui.js.
import { LANCE } from './data/lanternarts.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export function installLanternArtsUi(UI) {
  const P = UI.prototype;
  if (P.startLance) return;

  // e: flash. Takes a turn; a refusal (cooldown, too little oil) costs none.
  P.doFlash = function () { const g = this.game; g.flash(); this.after(); };

  // a: aim a lance. Refusals are said at once, before any aiming.
  P.startLance = function () {
    const g = this.game, p = g.player;
    const why = g.artBlock('A lance', LANCE.oil);
    if (why) { g.msg(why, 'dim'); this.after(); return; }
    const list = g.visibleMonsters().filter((m) => cheb(m.x, m.y, p.x, p.y) <= (g.lanceRange?.() ?? LANCE.range) && !m.disguised && !g.mdef(m).townsfolk)
      .sort((a, b) => (a.asleep - b.asleep) || cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
    this.targeting = { mode: 'lance', list, i: 0, radius: 0,
      label: `Lance (${LANCE.oil} oil): aim with mouse or arrows, Tab cycles targets, Enter or a casts the beam, Esc cancels` };
    const first = list[0];
    this.setTarget(first ? first.x : p.x + 1, first ? first.y : p.y);
  };
}
