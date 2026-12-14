// The faith pack (Magic and the Chapel, item 2): the Votary's nine prayers,
// devotion and where it comes from, wayside candles, the Hallowed Ring, Still
// Flame, Bless the Blade and Vigil. The engine is src/faith.js; the numbers and
// words are src/data/faith.js. Registered the way any mod would (MODDING.md,
// "Spells and prayers" and "Devotion and wayside candles"), and the reliquaries
// and holy relics of item 4 (MODDING.md, "Reliquaries and holy relics").
import { PRAYERS, PRAYER_DESC, FAITH, FAITH_TEXT, BLESSINGS, FAITH_ITEMS } from '../data/faith.js';
import { PRAYER_ACTS } from '../faith.js';

export default {
  name: 'faith',
  setup(api) {
    // The prayers: data from src/data/faith.js, behaviour from PRAYER_ACTS, words from PRAYER_DESC.
    for (const id of Object.keys(PRAYERS)) api.addSpell?.({ ...PRAYERS[id], ...PRAYER_ACTS[id], desc: (S, F) => PRAYER_DESC[id](S, F) });
    // A calling's starting devotion (the Votary's 6).
    api.on('newRun', (g) => { g.player.devotion = g.noChapel ? 0 : g.reg.calling?.[g.s.kit]?.devotion || 0; });
    // Wayside candles, placed once on a first arrival, on their own seed stream.
    api.on('levelStart', (g, info) => { if (!info?.revisit) g.placeVotives(); });
    // Walking into one lights it.
    api.filter('bump', (g, done, x, y) => done || g.votiveBump(x, y));
    // Lit ones are small lights.
    api.filter('lightSources', (g, list) => g.faithLights(list));
    // Devotion for giving light away.
    // (Not for a lamp lit by Hallow the Lamp: that prayer is spent, not repaid.)
    api.on('lampLit', (g) => { if (!g.hallowing) g.addDevotion(FAITH.lamp, FAITH_TEXT.whyLamp); });
    // A kept lamp topped up (src/kept.js) is a lamp tended: the same devotion. The
    // lamplighter's amulet (src/packs/charms.js) hears only 'lampLit': no oil back for it.
    api.on('lampTended', (g) => g.addDevotion(FAITH.lamp, FAITH_TEXT.whyLamp));
    api.on('gutterTend', (g) => g.addDevotion(FAITH.gutter, FAITH_TEXT.whyGutter));
    api.on('boon', (g) => g.addDevotion(FAITH.altar, FAITH_TEXT.whyAltar));
    // Bless the Blade: light on every blow that lands.
    api.on('hit', (g, att, def, dmg) => g.bladeHit(att, def, dmg));
    // Still Flame: no oil at Wick or Open.
    api.filter('oilBurn', (g, v, n) => g.stillBurn(v, n));
    // A Hallowed Ring fades on time.
    api.on('turn', (g) => g.faithTurn());
    // Sister Ama's blessings (item 3): sold in the Chapel, one at a time, until you next come home.
    for (const id of Object.keys(BLESSINGS)) api.addBlessing?.({ ...BLESSINGS[id] });
    api.on('enterTown', (g, info) => g.endBlessing(info));
    api.filter('devotionGain', (g, n) => n + g.blessBonus('devotionEach'));
    api.filter('playerDamage', (g, n, target, kind, source) => g.blessDark(n, target, kind, source));
    // Item 4: reliquaries and holy relics. Walking into a sealed reliquary asks for a prayer.
    api.filter('bump', (g, done, x, y) => done || g.reliquaryBump(x, y));
    for (const d of FAITH_ITEMS) {
      api.addItem({ ...d, label: (g, it) => g.holyLabel(it), ...(d.id === 'r_censer' ? { use: (g, it) => g.swingCenser(it) } : {}) });
    }
    api.filter('oilBurn', (g, v) => g.rosaryBurn(v));
    api.filter('devotionGain', (g, n) => g.rosaryGain(n));
    api.on('hit', (g, att, def, dmg) => g.fingerHit(att, def, dmg));
    api.filter('playerDamage', (g, n, target, kind, source) => g.fingerWard(n, target, kind, source));
    api.addLore?.({ id: 'reliquaries', name: 'Reliquaries', text: 'Before the Chapel drew back to its last candle, it hid what it could not carry in the walls of the city: saints’ things, sealed with wax and a prayer. The seals still answer to faith.',
      hint: 'Walk into a sealed reliquary († in a wall niche, from depth 4) with 4 devotion.' });
    api.addLore?.({ id: 'votaries', name: 'Votaries', text: 'Sister Ama keeps a book of prayers that only open in the dark. Those sworn to the Chapel give light away all the way down, and are given something back.',
      hint: 'A votary prays (s) with devotion: light wayside candles and city lamps, and tend the lanterns of the fallen.' });
    api.addLore?.({ id: 'wayside', name: 'Wayside candles', text: 'Candle-ends in niches in the walls, left by the Chapel for whoever comes next. Nobody remembers who keeps leaving them.',
      hint: 'Walk into a candle-end in a wall niche below, with oil in your lantern or a tinderstick in your pack.' });
  },
};
