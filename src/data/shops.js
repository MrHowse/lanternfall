// Emberwell, the town at the top of the Undercroft (depth 0), and its shops.
// A mod adds a shop with api.addShop(def) (see MODDING.md, "Town and shops").
//
// Shop fields:
//   id, name, keeper, colour     who and what it is; colour tints its door and sign
//   glyph                        the door's glyph on the map
//   greet                        shown when you walk in
//   enter                        optional: the log line when you walk in (default 'You step into <name>.')
//   plot                         which of the town's eight building plots it takes (0-7)
//   sells(def)                   which item definitions it stocks (and buys back)
//   stock                        how many random items it keeps on its shelves
//   always: [{ id, qty }]        items it always has (topped up after every trip down)
//   pool(def)                    optional: narrows the random stock further than sells()
//   buysAll                      buys anything, not just what it sells
//   buyRate                      fraction of an item's value it pays you (default 0.4)
//   markup                       multiplier on the price it charges you (default 1)
//   stash                        it is your home: no trading, a chest instead
//   board                        it is the bounty board (src/bounties.js): contracts instead of shelves
//   services: [{ id, name, desc, cost(game), apply(game), shown(game) }]
//       cost returns the price in gold (0: free), or null when the service is no use right now.
//       apply does it and returns a message (or '' and sets game.s.pendingChoice for a choice).
//       shown (optional) hides the service from the shop sheet while it returns false.
//       note(game) (optional) the short text shown in place of the price (Ama's blessings: '30-60 gold').
//   candles                      the Chapel: the sheet shows Sister Ama's candle wall (src/ui-candles.js)
// Items can also ask to be stocked: give an item `shop: 'general'` (or a list of shop
// ids) and it is always on that shop's shelves (`shopQty`, default 1).

import { CURSE } from './affixes.js';
import { CANDLE_TEXT, RITE_COST } from './candles.js';
import { FAITH_TEXT, BLESS_TEXT } from './faith.js';

export const TOWN_NAME = 'Emberwell';
export const START_GOLD = 60;
export const STASH_MAX = 24;

const gear = (d) => ['weapon', 'armour', 'ring', 'charm'].includes(d.kind) && !d.relic && !d.clings; // never a ring that clings (it would come uncursed)

export const SHOPS = [
  {
    id: 'general', name: 'Tallow & Twine', keeper: 'Wenna Tallow', plot: 0, glyph: '¡', colour: '#ffb347',
    enter: 'You duck into Tallow & Twine.',
    greet: 'Wenna looks up from a row of brass flasks. "Oil, string, salve, a scroll to bring you home. Everything a body needs to come back up."',
    sells: (d) => ['oil', 'p_heal', 's_recall', 'dagger'].includes(d.id),
    stock: 0,
    always: [{ id: 'oil', qty: 8 }, { id: 'p_heal', qty: 2 }, { id: 's_recall', qty: 2 }, { id: 'dagger', qty: 2 }],
    buyRate: 0.35,
    services: [
      {
        id: 'fill', name: 'Fill your lantern',
        desc: 'Wenna tops your lantern up from the town cistern.',
        cost(g) { const p = g.player; const missing = p.maxOil - p.oil; return missing < 20 ? null : Math.max(2, Math.ceil(missing / 35)); },
        apply(g) { const p = g.player; p.oil = p.maxOil; p.lanternOn = true; return 'Your lantern burns bright and full.'; },
      },
    ],
  },
  {
    id: 'smith', name: 'The Banked Forge', keeper: 'Ossery Vane', plot: 1, glyph: '¥', colour: '#ff8a5a',
    enter: 'You step into the Banked Forge.',
    greet: 'The forge breathes on your face. Ossery Vane sets down a half-beaten blade. "Steel for the dark. Or bring me yours and I\'ll put an edge on it."',
    sells: gear, stock: 8, buyRate: 0.35,
    services: [
      {
        id: 'hone', name: 'Hone your weapon (+1)',
        desc: 'Ossery reworks the edge of the weapon you wield. Up to +4.',
        cost(g) { const w = g.equipped('weapon'); if (!w || (w.ench || 0) >= 4) return null; const e = Math.max(0, w.ench || 0); return 70 * (e + 1) ** 2; },
        apply(g) { const w = g.equipped('weapon'); w.ench = (w.ench || 0) + 1; return `Your ${g.itemName(w)} comes back from the wheel, keener than before.`; },
      },
      {
        id: 'temper', name: 'Temper your armour (+1)',
        desc: 'Ossery hammers out the dents and quenches the armour you wear. Up to +4.',
        cost(g) { const a = g.equipped('armour'); if (!a || (a.ench || 0) >= 4) return null; const e = Math.max(0, a.ench || 0); return 70 * (e + 1) ** 2; },
        apply(g) { const a = g.equipped('armour'); a.ench = (a.ench || 0) + 1; return `Your ${g.itemName(a)} rings like a bell. It is tougher now.`; },
      },
    ],
  },
  {
    id: 'alchemist', name: 'Glimmerglass Apothecary', keeper: 'Pellam Rook', plot: 2, glyph: '!', colour: '#b9a8ff',
    enter: 'You step into the Glimmerglass Apothecary.',
    greet: 'Jars glow on every shelf. Pellam Rook peers at you through three pairs of spectacles. "Labelled, all of it. Mostly correctly. And lenses for your lantern, ground here."',
    // Lenses (src/data/lenses.js) ask to be stocked here with `shop: 'alchemist'`.
    // Never the purely bad ones: the scroll of calling, and anything marked noShelf (src/data/brews.js).
    sells: (d) => ['potion', 'scroll', 'wand', 'staff', 'lens'].includes(d.kind) && d.id !== 's_summon' && !d.noShelf,
    stock: 8, buyRate: 0.35,
    services: [
      {
        id: 'identify', name: 'Name your unknowns',
        desc: `Pellam sniffs, tastes and squints at every unknown potion, scroll and wand in your pack, and tells you what they are, 25 gold a kind. He looks over every untried piece of gear too (its plus, affix and any curse), ${CURSE.nameCost} gold a piece.`,
        cost(g) { const n = g.unknownKinds().length, m = g.veiledGear?.().length || 0; return n || m ? 25 * n + CURSE.nameCost * m : null; },
        apply(g) {
          const kinds = g.unknownKinds(), gear = g.veiledGear?.() || [];
          for (const id of kinds) g.identify(id);
          for (const it of gear) g.unveil(it, true);
          const names = [...kinds.map((id) => g.reg.item[id].name), ...gear.map((it) => g.itemName(it))];
          return `"${names.join('; ')}." Pellam writes you little labels.`;
        },
      },
    ],
  },
  {
    id: 'chapel', name: 'Chapel of the Last Candle', keeper: 'Sister Ama', plot: 3, glyph: '†', colour: '#fff1a8', candles: true,
    enter: 'You step into the Chapel of the Last Candle.',
    greet: 'A single candle burns on the altar. It has never gone out. Sister Ama rises to meet you. "Sit. Let me look at you."',
    sells: () => false, stock: 0,
    services: [
      {
        id: 'tend', name: 'Tend your wounds',
        desc: 'Heals you fully and draws out poison, flame, confusion and sluggishness.',
        cost(g) { const p = g.player, bad = ['poison', 'burning', 'confused', 'slow'].some((k) => p.status[k]); return p.hp < p.maxHp || bad ? 8 : null; },
        apply(g) { const p = g.player; g.heal(p, p.maxHp); for (const k of ['poison', 'burning', 'confused', 'slow']) delete p.status[k]; return 'Warm hands, bitter tea, clean bandages. You feel whole again.'; },
      },
      {
        // Only the minus you can see: untried gear hides its plus (and its curse).
        id: 'cleanse', name: 'Lift the tarnish',
        desc: 'Ama prays over every tarnished (minus) weapon and armour in your pack until it is plain again. 40 gold each.',
        cost(g) { const n = g.player.inv.filter((it) => (it.ench || 0) < 0 && !it.veiled).length; return n ? 40 * n : null; },
        apply(g) { const its = g.player.inv.filter((it) => (it.ench || 0) < 0 && !it.veiled); for (const it of its) it.ench = 0; return `The tarnish lifts from ${its.length === 1 ? 'it' : 'them'} like smoke.`; },
      },
      {
        // Light curses (src/curses.js): only the curses you know of (not on untried gear).
        id: 'unbind', name: 'Lift a curse',
        desc: `Ama holds every cursed piece you wear or carry to the Last Candle until the curse lets go. It can then come off. ${CURSE.serviceCost} gold each.`,
        cost(g) { const n = g.knownCursed?.().length || 0; return n ? CURSE.serviceCost * n : null; },
        apply(g) { const its = g.knownCursed(); g.liftCurses(its); return 'Ama’s candle gutters, then steadies. Whatever held on has let go.'; },
      },
      {
        // Magic and the Chapel (src/faith.js): free, once a trip home, +1 devotion
        // (a votary leaves with at least FAITH.vigilFloor).
        id: 'vigil', name: FAITH_TEXT.vigilName, desc: FAITH_TEXT.vigilDesc,
        shown: (g) => !!g.vigilOpen?.(),
        cost(g) { return g.vigilOpen?.() ? 0 : null; },
        apply(g) { return g.keepVigil(); },
      },
      {
        // Magic and the Chapel, item 3 (src/faith.js): a blessing for the descent,
        // one at a time, until you next come home. Opens a choice of what you can
        // afford; each is paid on choosing, so walking away costs nothing.
        id: 'bless', name: BLESS_TEXT.serviceName, desc: BLESS_TEXT.serviceDesc,
        shown: (g) => !g.noChapel && !!g.blessingOffers,
        note: (g) => g.blessingNote?.() || '',
        cost(g) { return g.blessingCost?.() ?? null; },
        apply(g) { g.offerBlessing(); return ''; },
      },
      {
        // Sister Ama's candle wall (src/candles.js): opens at EPITAPH_AT names on the wall.
        id: 'epitaph', name: CANDLE_TEXT.epitaphName, desc: CANDLE_TEXT.epitaphDesc,
        shown: (g) => !!g.candleRites?.().epitaph,
        cost(g) { return g.candleRites?.().epitaph ? 0 : null; },
        apply(g) { g.offerEpitaph(); return ''; },
      },
      {
        // The rite of the chosen flame: opens at RITE_AT names, once a descent, for town gold.
        id: 'rite', name: CANDLE_TEXT.riteName, desc: CANDLE_TEXT.riteDesc,
        shown: (g) => !!g.candleRites?.().rite,
        cost(g) { return g.riteCost?.() ?? null; },
        apply(g) { g.offerRite(RITE_COST); return ''; },
      },
    ],
  },
  {
    id: 'salvage', name: 'The Salvage Exchange', keeper: 'Mags Ferrow', plot: 4, glyph: '%', colour: '#c9a27a',
    enter: 'You step into the Salvage Exchange.',
    greet: 'Mags Ferrow clears a space on a counter heaped with other people\'s luck. "Whatever you dragged up, I\'ll take it. Whatever I\'ve got, you can have."',
    sells: () => true, buysAll: true, buyRate: 0.3, markup: 1.1,
    pool: (d) => d.kind !== 'gold' && !d.relic && !d.clings, stock: 4, // never a ring that clings (it would come uncursed)
    services: [],
  },
  {
    // The bounty board (src/bounties.js): `board: true` makes the UI show contracts instead of shelves.
    id: 'board', name: 'The Wick Ledger', keeper: 'Clerk Odalys Penn', plot: 6, glyph: '¶', colour: '#e8d8a8', board: true,
    enter: 'You stop at the Wick Ledger and run an eye down the notices.',
    greet: 'A long board of curling notices under a hooded lamp. Odalys Penn licks her pencil. "Work, if you want it. Paid on proof, paid in coin."',
    sells: () => false, stock: 0, services: [],
  },
  {
    id: 'home', name: 'Your Lodging', keeper: null, plot: 5, glyph: '⌂', colour: '#6fe0c0', stash: true,
    greet: 'A narrow room above the bakery, with a cot, a lamp and an iron-bound chest. Nobody else has a key.',
    sells: () => false, stock: 0, services: [],
  },
];
