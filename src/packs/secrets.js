// The district secrets pack (Long game II, roadmap group 9, item 3): know all
// but one of a district's Lore of Ruin entries and, once a descent, a guarded
// vault is dug into one of its depths. The engine is src/secrets.js; the map,
// numbers and words are src/data/secrets.js; the Lore tab shows the progress
// (src/ui-lore.js). Registered after the echoes pack, the way any mod would
// (MODDING.md, "District secrets").
import { SECRET_VAULTS, SECRET_TEXT } from '../data/secrets.js';

export default {
  name: 'secrets',
  setup(api) {
    // The vault as a special room: never rolled by the level (weight 0), but
    // noticed on first sight with its district's words.
    api.addRoom({
      id: 'secret_vault', name: 'district vault', weight: 0, depth: [1, 14], loot: 0,
      found: (r) => SECRET_VAULTS[r?.district]?.found || SECRET_TEXT.found,
    });
    // Dug on a first arrival only, on its own seed stream, after every earlier
    // pack's levelStart has had its say (the Remnants' hold among them,
    // src/packs/remnants.js: the vault keeps clear of it). A gutterlight one of
    // them built over is set down again first (settleGutters, src/flame.js).
    api.on('levelStart', (g, info) => { if (!info?.revisit) { g.settleGutters?.(); g.placeSecretVault(); } });
  },
};
