// Brews, scrolls and wands (the variety sweep, item 6): ten potions, ten scrolls
// and eight wands. They start unidentified like every potion, scroll and wand
// (colours, titles and woods in src/data/items.js), and a few are bad ones, as
// potions and scrolls always were. Numbers you might tune are in BREWS; the
// effects live in src/brews.js (mixed into the game) and the items are
// registered by src/packs/brews.js, the way a mod would.
//
// New item fields used here (MODDING.md, "Brews, scrolls and wands"):
//   foul      true: a potion that does more harm drunk than thrown (the 'brews'
//             hint and the bot read it; the three old ones carry it too)
//   noShelf   true: Pellam never stocks it (the purely bad scrolls and wands)
//
// New statuses on you (p.status, saved with the run, counted down by tickStatus):
//   mending   heals BREWS.mend.per a turn (also on a monster splashed with it)
//   bronzed   +BREWS.bronze.ac armour (stats())
//   kilnheart +BREWS.kiln.dmg damage, and fire and flames hurt BREWS.kiln.fire less (resistOf)
//   aglow     your lit lantern reaches BREWS.glow.light further, and you are
//             noticed BREWS.glow.notice tiles further (stats() -> lanternStats)

export const BREWS = {
  mend: { turns: 15, per: 2 },            // mossmilk: 2 health a turn for 15 turns
  bronze: { turns: 30, ac: 4 },           // bell-bronze
  kiln: { turns: 25, dmg: 3, fire: 0.5 }, // kiln-heart
  glow: { turns: 60, light: 2, notice: 2, mark: 20 }, // glowworm (thrown: marked 20 turns)
  quench: { oil: 300, r: 1 },             // quenching: oil lost drunk; thrown, the square it puts out
  pitch: { slow: 8, monsterSlow: 12, r: 1 }, // pitch: slowed drunk; thrown, slowed and a slick of oil
  gall: { poison: 8, monsterPoison: 10 }, // gall
  soot: { turns: 8 },                     // soot: smoke over the 3x3 round you
  lullaby: { r: 5 },                      // lullaby: sleepers within 5
  eye: { turns: 30 },                     // the lamplit eye: marked 30 turns
  slip: { min: 3, max: 7 },               // slipping: 3 to 7 tiles off
  toll: { r: 30 },                        // tolling: everything within 30 wakes and hunts you
  thirst: { oil: 350 },                   // thirst: oil drunk from your lantern
  dawn: { dice: '3d6' },                  // false dawn: light damage to shy and shadow things in sight
  wandGall: { dice: '1d4', poison: 10 },  // wand of gall
  fright: { turns: 15 },                  // wand of fright
  quicken: { turns: 20 },                 // wand of quickening (bad)
  knit: { dice: '3d6' },                  // wand of knitting (bad): heals what it hits
  siphon: { dice: '2d5', oil: 15 },       // wand of siphoning: oil for each point of damage
};

// Words the effects say (kept here so a mod can reword them).
export const BREW_TEXT = {
  mossmilk: 'It tastes of rain on old stone. A slow warmth starts knitting you together.',
  bronze: 'Your skin darkens and rings faintly when you tap it, like a bell.',
  kiln: 'Heat roars up from your belly. Your hands feel like they could bend iron.',
  glow: 'A cold green light seeps out through your skin. You shine, and you will be seen.',
  quenchDrunk: 'Cold water floods your chest and runs down into the lantern. The flame chokes and gutters.',
  quenchDry: 'Cold water floods your chest. You feel very clean, and very wet.',
  quenched: (n) => (n ? 'The water hisses over the flames and puts them out.' : 'Water splashes across the floor.'),
  pitchDrunk: 'Thick black pitch clogs your throat and your limbs. You move like a fly in tar.',
  gallDrunk: 'Bitter, green and wrong. Your stomach knots.',
  canalDrunk: 'Brackish canal water. The streets you walked slip out of your head like silt.',
  canalTown: 'Brackish canal water. Your head swims for a moment, but you know Emberwell’s few lit streets too well to lose them.',
  // n: hunters it splashed that you can see; unseen: any more out of your sight (told without a number).
  canalThrown: (n, unseen = 0) => (n ? `Brackish water splashes over ${n === 1 ? 'something' : `${n} creatures`}. ${n === 1 ? 'It looks' : 'They look'} about, puzzled, as if ${n === 1 ? 'it has' : 'they have'} forgotten you.${unseen ? ' Something more, out of your sight, loses you too.' : ''}` : `Brackish water splashes across the floor.${unseen ? ' Something out of your sight loses you.' : ''}`),
  knowing: (name) => `Your thoughts go very clear. You know at once: it is a ${name}.`,
  knowingNone: 'Your thoughts go very clear, but there is nothing you carry you do not already know.',
  soot: 'You cough up a cloud of black soot. It hangs around you, thick as a cellar.',
  kilnmark: (name, affix) => `The page burns away in your hands, and the mark of the Great Kiln sears itself into your ${name}: it is ${affix} now.`,
  kilnmarkNone: 'The page burns away in your hands, looking for a weapon or armour to mark. You wear none.',
  kilnmarkCursed: (name) => `The mark sears into your ${name}, but the curse on it drinks the heat. Nothing changes.`,
  // n: sleepers you can see; unseen: any more out of your sight (told without a number).
  lullaby: (n, unseen = 0) => (n ? `A slow old song rises off the page. ${n === 1 ? 'Something nearby sags' : `${n} creatures nearby sag`} and fall${n === 1 ? 's' : ''} asleep.${unseen ? ' Something more, out of your sight, goes quiet too.' : ''}` : unseen ? 'A slow old song rises off the page. Something out of your sight goes quiet.' : 'A slow old song rises off the page. Nothing near is listening.'),
  eye: (n) => (n ? `A lamplit eye opens on the page and stares. ${n === 1 ? 'The thing it looks at is' : `The ${n} things it looks at are`} marked: you see ${n === 1 ? 'it' : 'them'} anywhere in your sight, and hit ${n === 1 ? 'it' : 'them'} more often.` : 'A lamplit eye opens on the page, finds nothing to stare at, and closes.'),
  slip: 'The floor slides under you, and you are a few steps away.',
  slipNone: 'The floor shivers, but there is nowhere near to slip to.',
  swapRoad: (who) => `The spell reaches for ${who}, but the Dawnstone's light will not let it set you down in the dark there.`,
  magpie: (n) => (n ? `A magpie’s cry rises from the page. You know where ${n === 1 ? 'one thing lies' : `${n} things lie`} on this level.` : 'A magpie’s cry rises from the page. There is nothing on this level worth its eye.'),
  wary: (n) => (n ? `Every trap on this level glows faintly in your mind: ${n} of them.` : 'You feel very wary, but there are no traps on this level that you have not found.'),
  toll: 'A great bell tolls out of the page. DOOONG. Everything within thirty tiles heard it, and knows where you are.',
  grasp: (name) => `Black fingers reach out of the page and close around your ${name}. It is cursed now.`,
  graspNone: 'Black fingers reach out of the page, find nothing worn to grip, and crumble.',
  thirst: (n) => (n ? `The page drinks. ${n} oil drains out of your lantern into the paper, which crumbles.` : 'The page drinks, but your lantern is dry. It crumbles, disappointed.'),
  dawn: (n) => (n ? `A false dawn breaks off the page. ${n === 1 ? 'Something shrieks' : `${n} creatures shriek`} in the light.` : 'A false dawn breaks off the page and pales away. Nothing in sight fears it.'),
  ends: {
    mending: 'The mossmilk’s warmth fades.', bronzed: 'Your skin softens again.',
    kilnheart: 'The kiln-heat in your chest cools.', aglow: 'Your glow fades.',
  },
  // Side-panel chips: [label, tone].
  chips: { mending: ['Mending', 'good'], bronzed: ['Bronzed', 'good'], kilnheart: ['Kiln-hearted', 'good'], aglow: ['Aglow', 'magic'] },
};

// The statuses above, for the UI and the tests.
export const BREW_STATUSES = ['mending', 'bronzed', 'kilnheart', 'aglow'];

const near = (g, m) => Math.max(Math.abs(m.x - g.player.x), Math.abs(m.y - g.player.y));

// ---- the ten potions ----
// Quenching, canal water, tolling and thirst are freq 1 (were 2 when item 6 made
// them): the balance pass (variety sweep item 7) made the four commonest bad
// kinds rarer, since every one of them is met unknown first (roadmap.md).
export const BREW_POTIONS = [
  { id: 'p_mossmilk', kind: 'potion', value: 70, name: 'potion of mossmilk', glyph: '!', freq: 2, depth: [1, 15],
    desc: `Pale green and faintly glowing, pressed from Rootward moss. Heals ${BREWS.mend.per} a turn for ${BREWS.mend.turns} turns (it keeps working through a fight). Thrown, it does the same for whatever it splashes.`,
    use(g) { g.brewMend(g.player); g.msg(BREW_TEXT.mossmilk, 'good'); },
    thrown(g, x, y) { g.splash(x, y, 1, (m) => g.brewMend(m), '#9ae05a'); } },
  { id: 'p_quench', kind: 'potion', value: 40, name: 'potion of quenching', glyph: '!', freq: 1, depth: [1, 15], foul: true,
    desc: `Cistern water, bottled cold. Drunk, it puts out the flames on you, and chokes your lantern: ${BREWS.quench.oil} oil lost. Thrown, it puts out every fire on the 3 by 3 where it lands (the floor and whatever is burning) and washes the oil away.`,
    use(g) { g.brewQuenchDrunk(); },
    thrown(g, x, y) { g.brewQuench(x, y); } },
  { id: 'p_pitch', kind: 'potion', value: 35, name: 'potion of pitch', glyph: '!', freq: 2, depth: [2, 15], foul: true,
    desc: `Black and sticky. Drunk, it slows you for ${BREWS.pitch.slow} turns. Thrown, it slows everything it splashes for ${BREWS.pitch.monsterSlow} turns and leaves the 3 by 3 slick with something that burns like oil.`,
    use(g) { g.addStatus(g.player, 'slow', BREWS.pitch.slow); g.fx.push({ t: 'spill', x: g.player.x, y: g.player.y, cells: [[g.player.x, g.player.y]] }); g.msg(BREW_TEXT.pitchDrunk, 'bad'); },
    thrown(g, x, y) { g.brewPitch(x, y); } },
  { id: 'p_gall', kind: 'potion', value: 30, name: 'potion of gall', glyph: '!', freq: 2, depth: [2, 15], foul: true,
    desc: `Bitter green bile. Drunk, it poisons you for ${BREWS.gall.poison} turns. Thrown, it poisons everything it splashes for ${BREWS.gall.monsterPoison}.`,
    use(g) { const ok = g.addStatus(g.player, 'poison', BREWS.gall.poison); g.fx.push({ t: 'gall', x: g.player.x, y: g.player.y }); g.msg(ok ? BREW_TEXT.gallDrunk : 'Bitter, green and wrong, but the poison finds no hold on you.', ok ? 'bad' : 'info'); },
    thrown(g, x, y) { g.fx.push({ t: 'gall', x, y }); g.splash(x, y, 1, (m) => { if (m !== g.player) g.provoke(m); if (g.addStatus(m, 'poison', m === g.player ? BREWS.gall.poison : BREWS.gall.monsterPoison) && m !== g.player) m.poisonYours = true; }, '#8fbf3a'); } }, // your poison: its kill is yours (die)
  { id: 'p_bronze', kind: 'potion', value: 90, name: 'potion of bell-bronze', glyph: '!', freq: 1, depth: [3, 15],
    desc: `Tastes of old coins. For ${BREWS.bronze.turns} turns your skin is hard as a bell: +${BREWS.bronze.ac} armour.`,
    use(g) { g.addStatus(g.player, 'bronzed', BREWS.bronze.turns); g.fx.push({ t: 'bronze', x: g.player.x, y: g.player.y }); g.msg(BREW_TEXT.bronze, 'good'); } },
  { id: 'p_kiln', kind: 'potion', value: 90, name: 'potion of kiln-heart', glyph: '!', freq: 1, depth: [4, 15],
    desc: `Hot to hold. For ${BREWS.kiln.turns} turns you deal +${BREWS.kiln.dmg} damage, and fire and flames hurt you ${Math.round(BREWS.kiln.fire * 100)}% less.`,
    use(g) { g.addStatus(g.player, 'kilnheart', BREWS.kiln.turns); g.fx.push({ t: 'brand', x: g.player.x, y: g.player.y }); g.msg(BREW_TEXT.kiln, 'good'); } },
  { id: 'p_canal', kind: 'potion', value: 30, name: 'potion of canal water', glyph: '!', freq: 1, depth: [2, 15], foul: true,
    desc: 'Brackish water from the Bellwater canals. Drunk below, you forget the map of this level (what you see now stays; Emberwell you never forget). Thrown, whatever it splashes forgets you were there and stops hunting you.',
    use(g) { g.brewForget(); },
    thrown(g, x, y) { g.brewForgetThrown(x, y); } },
  { id: 'p_knowing', kind: 'potion', value: 70, name: 'potion of knowing', glyph: '!', freq: 1, depth: [1, 15],
    desc: 'Clear as glass. Tells you what one unknown potion, scroll or wand in your pack is.',
    use(g) { g.brewKnowing(); } },
  { id: 'p_glow', kind: 'potion', value: 50, name: 'potion of glowworm', glyph: '!', freq: 1, depth: [2, 15],
    desc: `Glowworms crushed in gin. For ${BREWS.glow.turns} turns your lit lantern reaches ${BREWS.glow.light} tiles further, but you are noticed ${BREWS.glow.notice} tiles further too. Thrown, everything it splashes glows: it is marked for ${BREWS.glow.mark} turns, so you see it anywhere in your sight and hit it more often.`,
    use(g) { g.addStatus(g.player, 'aglow', BREWS.glow.turns); g.lightDirty?.(); g.fx.push({ t: 'radiance', x: g.player.x, y: g.player.y, r: 1 }); g.msg(BREW_TEXT.glow, 'magic'); },
    thrown(g, x, y) { g.brewGlowThrown(x, y); } },
  { id: 'p_soot', kind: 'potion', value: 45, name: 'potion of soot', glyph: '!', freq: 1, depth: [2, 15],
    desc: `Chimney sweepings in lamp oil. Drunk, you cough up thick smoke over the 3 by 3 around you for ${BREWS.soot.turns} turns: nothing more than a step away sees you in it. Thrown, the smoke rises where it lands.`,
    use(g) { g.brewSmoke(g.player.x, g.player.y); g.msg(BREW_TEXT.soot, 'magic'); },
    thrown(g, x, y) { g.brewSmoke(x, y); } },
];

// ---- the ten scrolls ----
export const BREW_SCROLLS = [
  { id: 's_kilnmark', kind: 'scroll', value: 140, name: 'scroll of the kiln-mark', glyph: '?', freq: 1, depth: [2, 15],
    desc: 'Sears a good affix into the weapon you wield (or, with no weapon, the armour you wear), in place of whatever affix it had. A cursed piece drinks the heat and keeps what it has.',
    use(g) { g.brewKilnmark(); } },
  { id: 's_lullaby', kind: 'scroll', value: 90, name: 'scroll of lullaby', glyph: '?', freq: 1, depth: [3, 15],
    desc: `Sings every creature within ${BREWS.lullaby.r} tiles that can hear you to sleep (sleepers take double damage from the next blow). The great ones do not sleep for a song.`,
    use(g) { g.brewLullaby(); } },
  { id: 's_eye', kind: 'scroll', value: 50, name: 'scroll of the lamplit eye', glyph: '?', freq: 2, depth: [1, 15],
    desc: `Marks every creature in sight for ${BREWS.eye.turns} turns, as a Lance does: you see it anywhere in your line of sight, lit or not, and hit it more often.`,
    use(g) { g.brewEye(); } },
  { id: 's_slip', kind: 'scroll', value: 45, name: 'scroll of slipping', glyph: '?', freq: 2, depth: [1, 15],
    desc: `Slips you to a free spot ${BREWS.slip.min} to ${BREWS.slip.max} tiles away, out of reach of a blow. A short hop, where teleportation is a long one.`,
    use(g) { g.brewSlip(); } },
  { id: 's_magpie', kind: 'scroll', value: 40, name: 'scroll of the magpie', glyph: '?', freq: 1, depth: [1, 15],
    desc: 'Shows you where every item on this level lies (the map around it stays dark).',
    use(g) { g.brewMagpie(); } },
  { id: 's_wary', kind: 'scroll', value: 40, name: 'scroll of the wary step', glyph: '?', freq: 2, depth: [1, 15],
    desc: 'Shows you every hidden trap on this level.',
    use(g) { g.brewWary(); } },
  { id: 's_toll', kind: 'scroll', value: 10, name: 'scroll of tolling', glyph: '?', freq: 1, depth: [2, 15], noShelf: true,
    desc: `A bell tolls out of the page: everything within ${BREWS.toll.r} tiles wakes and comes for you. Never read it on purpose.`,
    use(g) { g.brewToll(); } },
  { id: 's_grasp', kind: 'scroll', value: 10, name: 'scroll of the grasping dark', glyph: '?', freq: 1, depth: [3, 15], noShelf: true,
    desc: 'Curses one piece of gear you wear: it will not come off until the curse is lifted (a scroll of absolution, or Sister Ama). Never read it on purpose.',
    use(g) { g.brewGrasp(); } },
  { id: 's_thirst', kind: 'scroll', value: 10, name: 'scroll of thirst', glyph: '?', freq: 1, depth: [1, 15], noShelf: true,
    desc: `Drinks ${BREWS.thirst.oil} oil out of your lantern. Never read it on purpose.`,
    use(g) { g.brewThirst(); } },
  { id: 's_dawn', kind: 'scroll', value: 70, name: 'scroll of false dawn', glyph: '?', freq: 2, depth: [3, 15],
    desc: `A Flash with no oil and no wait: everything in sight is dazzled by the Flash rules, and shy and shadow things are burned for ${BREWS.dawn.dice}.`,
    use(g) { g.brewDawn(); } },
];

// ---- the eight wands ----
export const BREW_WANDS = [
  { id: 'w_oil', kind: 'wand', value: 110, name: 'wand of oilpour', glyph: '¦', shape: 'beam', colour: '#c8a050', charges: [4, 8], freq: 1, depth: [1, 15],
    desc: 'Pours a line of lamp oil along the floor, slicking every tile it crosses (not water). It does no harm by itself: it waits for a spark, and things knocked onto it slide.',
    zap(g, z) { return g.brewOilLine(z.path); } },
  { id: 'w_gall', kind: 'wand', value: 120, name: 'wand of gall', glyph: '¦', shape: 'bolt', bolt: '•', colour: '#8fbf3a', charges: [4, 8], freq: 1, depth: [2, 15],
    desc: `A spit of green bile at the first creature in its path: ${BREWS.wandGall.dice} damage and poisoned for ${BREWS.wandGall.poison} turns.`,
    zap(g, z) {
      const m = z.target; if (!m) return false;
      g.fx.push({ t: 'gall', x: m.x, y: m.y });
      if (m.disguised) g.revealMimic(m);
      const seen = g.canSee(m); // bile in the dark shows nothing (the wand stays unknown)
      if (seen) g.msg(`Bile splashes over ${g.name(m)}.`, 'hit');
      g.damage(m, g.rng.roll(BREWS.wandGall.dice), 'poison', g.player);
      if (m.hp > 0 && g.addStatus(m, 'poison', BREWS.wandGall.poison)) m.poisonYours = true; // its kill is yours (die)
      if (!seen) return false;
    },
    reflected(g) { g.fx.push({ t: 'gall', x: g.player.x, y: g.player.y }); if (g.addStatus(g.player, 'poison', BREWS.gall.poison)) g.msg('The bile splashes back over you.', 'bad'); } },
  { id: 'w_fright', kind: 'wand', value: 130, name: 'wand of fright', glyph: '¦', shape: 'bolt', bolt: '!', colour: '#e0e0ff', charges: [3, 7], freq: 1, depth: [2, 15],
    desc: `Shows the first creature it hits its worst fear: it flees from you for ${BREWS.fright.turns} turns. The great ones are not frightened.`,
    zap(g, z) {
      const m = z.target; if (!m) return false;
      g.fx.push({ t: 'dread', x: m.x, y: m.y });
      if (m.disguised) g.revealMimic(m); // as the wand of drowsing
      if (g.mdef(m).boss) { g.provoke(m); if (!g.canSee(m)) return false; g.msg(`${g.cap(g.name(m, true))} stares the fear down.`, 'warn'); return; }
      delete m.status.rallied;
      g.addStatus(m, 'afraid', BREWS.fright.turns);
      if (!g.canSee(m)) return false;
      g.msg(`${g.cap(g.name(m, true))} shrieks and flees!`, 'magic');
    },
    reflected(g) { g.fx.push({ t: 'dread', x: g.player.x, y: g.player.y }); g.addStatus(g.player, 'confused', 4); g.msg('Your own fear comes back at you. Your head swims.', 'bad'); } },
  { id: 'w_swap', kind: 'wand', value: 140, name: 'wand of exchange', glyph: '¦', shape: 'bolt', bolt: '⇄', colour: '#b9a8ff', charges: [3, 6], freq: 1, depth: [3, 15],
    desc: 'You and the first creature it hits change places, if each of you can stand where the other was. The great ones hold their ground.',
    zap(g, z) { return g.brewSwap(z.target); } },
  { id: 'w_beckon', kind: 'wand', value: 120, name: 'wand of beckoning', glyph: '¦', shape: 'bolt', bolt: '↩', colour: '#e0b870', charges: [3, 7], freq: 1, depth: [2, 15],
    desc: 'Hauls the first creature it hits along the line to you, until it stands beside you or something is in the way. Archers and spitters hate it. The great ones do not budge.',
    zap(g, z) { return g.brewBeckon(z); } },
  { id: 'w_siphon', kind: 'wand', value: 160, name: 'wand of siphoning', glyph: '¦', shape: 'bolt', bolt: '◦', colour: '#ffd27a', charges: [3, 6], freq: 1, depth: [3, 15],
    desc: `Drinks the light out of the first creature it hits: ${BREWS.siphon.dice} damage, and ${BREWS.siphon.oil} oil into your lantern for each point (never past full).`,
    zap(g, z) { return g.brewSiphon(z.target); } },
  { id: 'w_quicken', kind: 'wand', value: 20, name: 'wand of quickening', glyph: '¦', shape: 'bolt', bolt: '»', colour: '#ffe27a', charges: [3, 6], freq: 1, depth: [2, 15], noShelf: true,
    desc: `Makes the first creature it hits twice as fast for ${BREWS.quicken.turns} turns. A bad wand: never zap it at anything you mean to fight.`,
    zap(g, z) {
      const m = z.target; if (!m) return false;
      g.provoke(m);
      g.fx.push({ t: 'quicken', x: m.x, y: m.y });
      g.addStatus(m, 'haste', BREWS.quicken.turns);
      if (!g.canSee(m)) return false;
      g.msg(`${g.cap(g.name(m, true))} speeds up!`, 'bad');
    },
    reflected(g) { g.fx.push({ t: 'quicken', x: g.player.x, y: g.player.y }); g.addStatus(g.player, 'haste', 10); g.msg('The spell bounces back, and everything slows around you.', 'good'); } },
  { id: 'w_knit', kind: 'wand', value: 20, name: 'wand of knitting', glyph: '¦', shape: 'bolt', bolt: '+', colour: '#7dff9a', charges: [3, 6], freq: 1, depth: [1, 15], noShelf: true,
    desc: `Knits the wounds of the first creature it hits: ${BREWS.knit.dice} health back. A bad wand for a delver, unless the knitting bounces off something back to you.`,
    zap(g, z) {
      const m = z.target; if (!m) return false;
      g.provoke(m);
      g.heal(m, g.rng.roll(BREWS.knit.dice));
      if (!g.canSee(m)) return false;
      g.msg(`${g.cap(g.name(m, true))} looks healthier.`, 'bad');
    },
    reflected(g) { g.heal(g.player, g.rng.roll(BREWS.knit.dice)); g.msg('The spell bounces back and knits your own wounds.', 'good'); } },
];

export const BREW_ITEMS = [...BREW_POTIONS, ...BREW_SCROLLS, ...BREW_WANDS];
// near() is exported for the effects in src/brews.js.
export { near as brewNear };
