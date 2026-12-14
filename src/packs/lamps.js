// The lamps pack: wires the city lamps, the lamp line and the Warden who
// remembers (src/lamps.js) into the shared events and filters, the way any mod
// would. Numbers and words live in src/data/lamps.js and src/data/warden-memory.js.
import { LAMP_LORE } from '../data/lamps.js';
import { KEPT_LORE } from '../data/kept.js';
import { WARDEN_DEED_ADAPT } from '../data/warden-memory.js';

export default {
  name: 'lamps',
  setup(api) {
    // A new level gets its dead lamp; the hall wakes its Warden; the lamp line sets you down.
    api.on('levelStart', (g, info) => g.lampsLevelStart(info));
    // Coaxing a lamp: each turn beside it counts, a step away puts it out.
    // Holding a lit lamp's post: a few turns, then the line takes you home.
    api.on('turn', (g) => { g.kindleTurn(); g.rideTurn(); });
    api.on('moved', (g, who) => { g.kindleMoved(who); g.wardenFirstStrike(who); });
    api.on('leaveLevel', (g) => { g.cancelKindle(true); g.cancelRide(true); });
    // Word reaches Emberwell.
    api.on('enterTown', (g) => g.townHearsLamps());
    // The Warden remembers whoever beat it (the reducer is in src/lamps.js), and
    // the tier it was beaten at opens the next one (src/tiers.js registerTierWin).
    api.on('win', (g) => g.chronEvent?.({ t: 'win', calling: g.s.kit || 'wanderer', ...(g.s.tier ? { tier: g.s.tier } : {}) }));
    // A thrown potion shatters just before it splashes: an alchemist's Warden needs
    // to know. A flask of oil also shatters, but it is no potion.
    api.on('noise', (g, x, y, r, kind) => { if (kind === 'shatter' && g._throwKind === 'potion') g._shatter = { x, y, turn: g.s.turn }; });

    // g beside a lamp (or a lamp post in town).
    api.filter('interact', (g, done, x, y) => g.lampInteract(done, x, y));
    // Lit lamps light; Emberwell's posts glow wider for every few lamps lit.
    api.filter('lightSources', (g, list) => (g.s.depth === 0 ? g.townLampLights(list) : g.cityLampLights(list)));
    // A Warden that has learnt to see without light.
    api.filter('notice', (g, range, m) => g.wardenNotice(range, m));

    // The Warden remembers more (src/deeds.js): the long game's deeds, in order
    // (every lamp relit, the Ledger's top title, a kept lamp). A mod adds its own the same way.
    for (const [id, d] of Object.entries(WARDEN_DEED_ADAPT)) api.addWardenDeed?.(id, d);

    for (const e of LAMP_LORE) api.addLore?.(e);
    // Kept lamps (src/kept.js): the lamplighters keep a relit lamp burning a night or two.
    for (const e of KEPT_LORE) api.addLore?.(e);
  },
};
