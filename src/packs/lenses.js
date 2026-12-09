// The lenses pack: the fourth equipment slot's goods (src/data/lenses.js),
// registered the way any mod would. Each lens is always on the shelf at the
// Glimmerglass Apothecary (`shop: 'alchemist'`), never found below.
import { LENSES } from '../data/lenses.js';

export default {
  name: 'lenses',
  setup(api) {
    for (const d of LENSES) api.addItem({ ...d });
  },
};
