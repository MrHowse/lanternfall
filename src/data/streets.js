// Emberwell brightens with the Relit City register (roadmap group 10, item 3):
// the numbers and the words. The engine is src/streets.js; the stalls are
// shops (src/data/shops.js fields) added by src/packs/streets.js; the stalls'
// places in the square are TOWN_STALLS in src/mapgen.js.
//
// Each district whose city lamps have all burned again at some point (the
// Relit City register, chron.flags.lamps, group 8) lights its lane in
// Emberwell's square: its people open a stall there, one service each. The
// Warden's Hall has no lamps, so six districts, six stalls. A stall sells
// breadth, never strength: it swaps one thing you carry for another of about
// the same worth, or turns one tool into another, or charts ground. Nothing
// adds health, damage, armour or a plus, and nothing is free: run gold.
//
// A district's stall opens from the descent after its last lamp was first
// relit (the register is read as the night began), and stays open on every
// descent after that, except Today's descent, a walked road, or a descent with
// memories off (the same rule as district secrets). Each stall serves you once
// per trip home.

// The numbers (on --tune: --tune STREET.swap=30).
//   swap      Cask Hatch: gold to swap one potion or scroll for another
//   swapCap   ...for one of its kind worth no more than the one handed in, or
//             this many gold, whichever is more (so junk never becomes a
//             potion of vigour)
//   bomb      Widows' Vats: gold to render flasks of oil into a tallow bomb
//   bombOil   ...and how many flasks of oil it takes
//   charts    Ferry Steps: gold for canal charts until you next come home
//   recast    Annealing Shed: gold to recast the weapon you wield
//   regrind   Choir Loft: gold to regrind a lens
//   graft     Graft-House: gold to rework a ring or a charm
//   band      what a recast, regrind or graft may become: another of its kind
//             worth between band[0] and band[1] times what the piece was worth
//             as found (it.found, kept from its first rework: no ratchet)
//   choices   at most this many options in one stall's choice
export const STREET = {
  swap: 15, swapCap: 90, bomb: 20, bombOil: 2, charts: 40,
  recast: 40, regrind: 30, graft: 40, band: [0.75, 1.34], choices: 12,
};

// The stalls, one per district with lamps. Shop fields as in src/data/shops.js,
// plus `district` (whose register opens it) and `stall` (its place, 0-5, in
// TOWN_STALLS). `sign` is the short name painted on its awning. `service` is
// its one service: an id the engine knows (src/streets.js STREET_SERVICES).
export const STALLS = [
  {
    id: 'stall_cellar', district: 'cellarways', stall: 0, service: 'swap',
    name: 'The Cask Hatch', sign: 'Cask Hatch', keeper: 'Bettany Cask', people: 'the cellar-keepers',
    glyph: 'ō', colour: '#d0a070',
    enter: 'You lean on the Cask Hatch.',
    greet: 'A trapdoor propped open on a barrel, and cool air from the vaults below. Bettany Cask wipes a bottle on her apron. "The cellars are lit again, so we keep shop. Hand me one of yours and I will find you a different one. No dearer, mind."',
  },
  {
    id: 'stall_chandler', district: 'chandlers', stall: 1, service: 'bomb',
    name: 'The Widows’ Vats', sign: 'Widows’ Vats', keeper: 'Mother Ysolde', people: 'the Tallow-Widows',
    glyph: 'ū', colour: '#e0b870',
    enter: 'You step up to the Widows’ Vats.',
    greet: 'Two copper vats on a brazier, and a smell of hot fat. Mother Ysolde does not look up from her stirring. "Our lamps burn in the Ward again, so the Widows sell up here too. Bring oil. We make it into something that throws."',
  },
  {
    id: 'stall_ferry', district: 'bellwater', stall: 2, service: 'charts',
    name: 'The Ferry Steps', sign: 'Ferry Steps', keeper: 'Hobb Lanyard', people: 'the Punt-folk',
    glyph: 'ŵ', colour: '#9ab0b8',
    enter: 'You stop at the Ferry Steps.',
    greet: 'A punt pole leans on a table of rolled charts, weighted with river stones. Hobb Lanyard taps one. "Bellwater’s lamps are lit end to end, so we can see to draw again. Every canal, every bridge, every quay. Pay me and they are on your map."',
  },
  {
    id: 'stall_works', district: 'wickworks', stall: 3, service: 'recast',
    name: 'The Annealing Shed', sign: 'Annealing Shed', keeper: 'Corra Slagg', people: 'the kiln-hands',
    glyph: 'ŧ', colour: '#ff9a4a',
    enter: 'You duck under the Annealing Shed’s awning.',
    greet: 'A little kiln, banked low, and a rack of moulds. Corra Slagg flexes a burnt hand. "The foundry lamps are lit, so the kiln-hands work again. I can melt that blade and pour it as another. Same weight of steel, same edge you put on it. Not better. Different."',
  },
  {
    id: 'stall_choir', district: 'nave', stall: 4, service: 'regrind',
    name: 'The Choir Loft', sign: 'Choir Loft', keeper: 'Precentor Ilse', people: 'the Dimmed Choir',
    glyph: 'ŏ', colour: '#d8d8f0',
    enter: 'You climb the step to the Choir Loft.',
    greet: 'A bench of grinding wheels and coloured glass, and someone humming under their breath. Precentor Ilse holds a lens up to your lantern. "The Nave is lit, so the Choir may grind glass in the open. Bring me a lens. I will sing it into another."',
  },
  {
    id: 'stall_root', district: 'rootward', stall: 5, service: 'graft',
    name: 'The Graft-House', sign: 'Graft-House', keeper: 'Gaffer Knotwell', people: 'the root-tenders',
    glyph: 'ŗ', colour: '#9ac07a',
    enter: 'You push through the roots hung over the Graft-House.',
    greet: 'A hut of woven root, and pots of something growing in the dark. Gaffer Knotwell turns your hand over to look at your rings. "Rootward’s lamps are lit, so we came up for air. A ring or a charm is only a knot of old work. I can untie it and tie it another way."',
  },
];

// What each service is called and says, and the choices' words.
export const STREET_TEXT = {
  // The Night card, the first time a district's last lamp is relit.
  opened: (district, stall) => `Every lamp in ${district} has burned again. ${stall.people[0].toUpperCase()}${stall.people.slice(1)} will open ${stall.name} in Emberwell's square from the next descent.`,
  // Coming home with open stalls, once a descent.
  lit: (names) => `Lamps burn over the market lanes tonight: ${names} ${names.includes(' and ') || names.includes(',') ? 'are' : 'is'} open in the square.`,
  // A shuttered stall's tooltip.
  shutTitle: (stall) => `${stall.name} (shuttered)`,
  shut: (district) => `Its shutters are nailed down. It opens once every city lamp in ${district} has burned again (the Relit City register, in the Chronicle's Shaft).`,
  shutOff: 'Its shutters stay down on this descent: Today’s descent, a walked road and a descent with memories off are the same for everyone.',
  openTip: (stall) => `Kept by ${stall.keeper}, of ${stall.people}. One service, once a trip home.`,
  used: 'Done this trip. Come home again for another.',
  // Why a choice service is greyed out (the note beside its button).
  nothing: {
    swap: 'no potion or scroll it could swap',
    recast: 'nothing to pour it as: no weapon of its kind is near its worth',
    regrind: 'no lens it could grind into another',
    graft: 'no ring or charm it could rework',
  },
  short: 'not enough gold',
  // The services.
  swapName: 'Swap a potion or a scroll',
  swapDesc: (n, cap) => `Hand Bettany one potion or scroll; she gives you a different one of its kind, worth no more than yours (or ${cap} gold). ${n} gold. Unknown kinds stay unknown.`,
  swapTitle: 'The Cask Hatch',
  swapText: 'Which one do you hand over?',
  swapDone: (gave, got) => `Bettany takes ${gave} and hands you ${got} from the vaults.`,
  bombName: 'Render oil into a tallow bomb',
  bombDesc: (n, k) => `The Widows render ${k} flasks of oil from your pack into one tallow bomb (thrown, it slicks a 3x3 with grease and sets it burning). ${n} gold.`,
  bombDone: 'Mother Ysolde pours your oil into the vat, and hands you back a warm ball of tallow round a wick.',
  chartsName: 'Canal charts',
  chartsDesc: (n) => `Until you next come home, every depth you arrive on for the first time has its canals, bridges, quays and water drawn on your map. ${n} gold.`,
  chartsDone: 'Hobb rolls the charts into a tube and ties it to your belt. "Every canal I know of. Mind the ones I don’t."',
  chartsLine: 'Hobb’s charts show the water here.',
  recastName: 'Recast your weapon',
  recastDesc: (n) => `Corra melts the weapon you wield and pours it as another of about the same worth. Its plus and any gift stay. ${n} gold.`,
  recastTitle: 'The Annealing Shed',
  recastText: (name) => `What should your ${name} become?`,
  recastDone: (was, now) => `Corra quenches the new blade with a hiss. Your ${was} is ${now} now.`,
  regrindName: 'Regrind a lens',
  regrindDesc: (n) => `Ilse grinds one lens you carry into another kind of about the same worth. ${n} gold.`,
  regrindTitle: 'The Choir Loft',
  regrindText: 'Which lens, and what should it become?',
  regrindDone: (was, now) => `Ilse sings over the wheel. Your ${was} comes back as ${now}.`,
  graftName: 'Rework a ring or a charm',
  graftDesc: (n) => `Gaffer Knotwell unties a ring or a charm you carry and ties it as another of its kind, of about the same worth. Its plus stays. ${n} gold.`,
  graftTitle: 'The Graft-House',
  graftText: 'Which piece, and what should it become?',
  graftDone: (was, now) => `The Gaffer works the knot loose and ties it again. Your ${was} is ${now} now.`,
  // A choice walked away from: nothing is paid.
  leave: 'You keep what you have. Nothing is paid.',
  price: (n) => `${n} gold, paid when you choose; walk away and you pay nothing.`,
  // A sidegrade's option: what it becomes, in its own words, and its worth.
  option: (d) => `${d.kind === 'weapon' && d.dmg ? `Damage ${d.dmg}, accuracy ${d.acc >= 0 ? '+' : ''}${d.acc ?? 0}. ` : ''}${d.desc || ''} Worth ${d.value ?? 0}.`.trim(),
};
