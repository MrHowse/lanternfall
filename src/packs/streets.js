// The streets pack (Long game III, roadmap group 10, item 3): Emberwell
// brightens with the Relit City register. Each district whose city lamps have
// all burned again opens a market stall in the square, run by its people, with
// one service that sells breadth, never strength. The engine is src/streets.js;
// the numbers and words src/data/streets.js; the stalls' places TOWN_STALLS in
// src/mapgen.js. Registered the way any mod would (MODDING.md, "Market stalls").
import { STALLS, STREET_TEXT as W, STREET } from '../data/streets.js';

const NAMES = { swap: 'swapName', bomb: 'bombName', charts: 'chartsName', recast: 'recastName', regrind: 'regrindName', graft: 'graftName' };
const descOf = (kind) => ({
  swap: () => W.swapDesc(STREET.swap, STREET.swapCap),
  bomb: () => W.bombDesc(STREET.bomb, STREET.bombOil),
  charts: () => W.chartsDesc(STREET.charts),
  recast: () => W.recastDesc(STREET.recast),
  regrind: () => W.regrindDesc(STREET.regrind),
  graft: () => W.graftDesc(STREET.graft),
}[kind]());

// A stall's data entry as a shop definition (src/data/shops.js fields).
export function stallShop(st) {
  const kind = st.service;
  return {
    ...st, sells: () => false, stock: 0, street: kind,
    services: [{
      id: kind, name: W[NAMES[kind]], get desc() { return descOf(kind); },
      note: (g) => g.streetNote(kind, st.id),
      cost: (g) => g.streetCost(kind, st.id),
      apply: (g) => g.streetApply(kind, st.id),
    }],
  };
}

export default {
  name: 'streets',
  setup(api) {
    for (const st of STALLS) api.addShop(stallShop(st));
    api.on('enterTown', (g, info) => g.streetEnterTown(info));
    api.on('levelStart', (g, info) => g.streetLevelStart(info));
  },
};
