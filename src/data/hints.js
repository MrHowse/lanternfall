// Contextual hints and the guided first run: plain data, read by src/hints.js
// (the pure part, tested in Node) and src/ui-guide.js (the toast, the guide card
// and the lamplighter).
//
// A hint: { id, when(game, event) -> bool, text, key? }
//   id     unique; shown at most once per lifetime (chron.hints[id])
//   when   called after each action with every effect of that action (game.fx
//          entries such as { t: 'tell' }, { t: 'spot' }, { t: 'callout', text })
//          and then with { t: 'tick' }. Return true to show the hint. It must not
//          change the game, and it must not throw on a half-built game.
//   text   one or two short sentences, second person, British spelling
//   key    (optional) the key the hint teaches, shown beside it
//   until  (optional) until(game) -> bool, checked after each action while the
//          toast is up: true takes the toast down early, for a hint whose moment
//          has passed (the kindling hint once the lamp has caught)
//   gap    (optional) turns it waits after the last hint, if fewer than HINT_GAP:
//          for a hint that belongs to a moment that will not come round again soon
// Hints are tried in list order, so put the urgent ones first. At most one shows
// every HINT_GAP turns. Mods add their own through the 'hints' filter (MODDING.md, "Hints").
import { ARMS_FIELDS } from './arms.js';
import { KEEPER_TEXT } from './keeper.js';
import { REMNANT_TEXT } from './remnants.js';
import { CHARM_FLAGS } from './charms.js';
import { T, TILE } from '../tiles.js';
import { INV_MAX } from '../game.js';
import { SPILL, SURFACES } from './surfaces.js';
import { ROOTS } from './roots.js';
import { FLASH, LANCE } from './lanternarts.js';
import { INK } from './inkdark.js';
import { RITE_AT } from './candles.js';
import { WORKS } from './works.js';
import { LEDGER_UNLOCK } from './ledger.js';

export const HINT_GAP = 40; // turns between two hints, at least
export const HINT_TOAST_MS = 7000; // how long a hint stays on screen
export const LOW_OIL = 300; // "oil runs low" below this, below ground

// ---------- facts the hints share, worked out once per turn ----------
const cache = new WeakMap();
// What you can see this turn: tile types in view, monsters in view, items in view.
export function facts(g) {
  const lv = g?.level, s = g?.s;
  if (!lv || !s || !g.player) return { tiles: new Set(), mons: [], items: [], umbral: false, at: () => false };
  const key = `${s.turn}:${s.depth}:${lv.version ?? 0}:${g.player.x},${g.player.y}:${s.monsters?.length}:${g.player.dial}`;
  const old = cache.get(g);
  if (old && old.key === key && old.lv === lv) return old.f;
  const vis = g.vis, tiles = new Set();
  let umbral = false;
  if (vis && lv.tiles) {
    for (let i = 0; i < lv.tiles.length; i++) {
      if (!vis[i]) continue;
      const t = lv.tiles[i];
      tiles.add(t);
      // Umbral ground counts once you have found it (it looks like rock or a chasm before that).
      if (TILE[t]?.umbral && (g.hollowKnown ? g.hollowKnown(i) : true)) umbral = true;
    }
  }
  const at = (x, y) => !!vis && x >= 0 && y >= 0 && x < lv.w && y < lv.h && !!vis[y * lv.w + x];
  let mons = [];
  try { mons = g.visibleMonsters ? g.visibleMonsters() : []; } catch { mons = []; }
  const items = (s.items || []).filter((it) => at(it.x, it.y));
  const f = { tiles, mons, items, umbral, at };
  cache.set(g, { key, lv, f });
  return f;
}
const P = (g) => g?.player || {};
const S = (g) => g?.s || {};
const below = (g) => (g?.s?.depth || 0) > 0;
const def = (g, m) => g?.reg?.monster?.[m?.type] || {};
const idef = (g, it) => g?.reg?.item?.[it?.type] || {};
const seesMon = (g, fn) => facts(g).mons.some((m) => !def(g, m).townsfolk && !m.peaceful && fn(m, def(g, m)));
const seesTile = (g, id) => id != null && facts(g).tiles.has(id);
const tick = (e) => e?.t === 'tick';
// Tallow grease in view (src/surfaces.js; its code from the surfaces data).
const seesGrease = (g) => {
  const sf = g?.level?.surf, vis = g?.vis, code = SURFACES.grease?.code;
  if (!sf || !vis || !code) return false;
  for (let i = 0; i < sf.length; i++) if (sf[i] === code && vis[i]) return true;
  return false;
};
// Ink in view (src/inkdark.js).
const seesInk = (g) => {
  const ink = g?.level?.ink, vis = g?.vis;
  if (!ink || !vis) return false;
  for (let i = 0; i < ink.length; i++) if (ink[i] === 1 && vis[i]) return true;
  return false;
};
// A Wickworks vent about to blast, in view (src/works.js).
const seesCharged = (g) => {
  const vis = g?.vis;
  if (!vis || !g.ventDanger) return false;
  for (const i of g.ventDanger()) if (vis[i]) return true;
  return false;
};
// Burning ground in view (src/surfaces.js: lv.surf code 2).
const seesFire = (g) => {
  const sf = g?.level?.surf, vis = g?.vis;
  if (!sf || !vis) return false;
  for (let i = 0; i < sf.length; i++) if (sf[i] === 2 && vis[i]) return true;
  return false;
};
// The definition of the weapon you wield, or null.
const wields = (g) => { const id = g?.player?.equip?.weapon, it = id != null && (g.player.inv || []).find((x) => x.id === id); return it ? idef(g, it) : null; };
const has = (g, fn) => (g?.player?.inv || []).some((it) => fn(idef(g, it), it));

// Has the Votary been unlocked (6 wayside candles across your descents)? Read
// from the run's copy of the Chronicle (src/data/callings.js has the rule).
const votaryOpen = (g) => (g.s?.chron?.totals?.votives || 0) >= 6;
export const HINTS = [
  // ---- urgent: things happening to you right now ----
  { id: 'tell', when: (g, e) => e?.t === 'tell',
    text: 'That hatching is where the blow will land. Step out of it.' },
  // The Dawn Road (src/dawnroad.js): once you set out, the rules of the climb.
  { id: 'dawn-road', when: (g, e) => tick(e) && !!g.onDawnRoad?.(), gap: 1,
    text: 'Home is up the stairs (<), every depth, and everything hunts you. Hollows climb after you; a relit lamp keeps them off. Falling now still wins.', key: '<' },
  { id: 'hp-half', when: (g, e) => tick(e) && below(g) && P(g).hp > 0 && P(g).hp < P(g).maxHp / 2 && !['wick', 'candle'].includes(g.magicSchool?.()), // a caster: hp-half-wick, hp-half-candle
    text: 'Below half. Drink a potion of healing from your pack, or rest (r) when nothing is near.', key: 'r' },
  { id: 'oil-out', when: (g, e) => tick(e) && below(g) && P(g).oil <= 0 && !g.onDawnRoad?.() && !P(g).inv?.some((it) => it.type === 'oil'), // with a flask: oil-out-flask
    text: 'Your lantern is dry. You can still see a step or two. Find oil, or turn back for Emberwell.' },
  { id: 'oil-low', when: (g, e) => tick(e) && below(g) && P(g).oil > 0 && P(g).oil < LOW_OIL,
    text: 'Oil runs low. Flasks fill the lantern; use them from the pack.', key: 'i' },
  { id: 'burning', when: (g, e) => tick(e) && !!P(g).status?.burning,
    text: 'You are on fire. Water puts it out. So does waiting, painfully.' },
  { id: 'burning-ground', when: (g, e) => tick(e) && seesFire(g),
    text: 'Burning ground sets alight whatever stands in it, and runs along any oil. It dies down in a few turns, often to smoke that nothing sees through.' },
  // Lightning comes back through the water you stand in (src/surfaces.js).
  { id: 'conduct', when: (g, e) => tick(e) && below(g) && !!g.wetAt?.(P(g).x, P(g).y) && seesMon(g, (m) => !!m.hunting) && has(g, (d, it) => !!d?.shock && !!g.isKnown?.(it)),
    text: 'You stand in water. Lightning that strikes anything in the same water runs through it to you as well.' },
  // Fear of fire (src/photic.js): a hunter that fears it, and a way to make some.
  { id: 'fears-fire', when: (g, e) => tick(e) && below(g) && seesMon(g, (m, d) => !!m.hunting && (d.habits?.fears || []).includes('fire'))
      && has(g, (d) => d?.id === 'oil' || d?.id === 'tinder'),
    text: 'That one fears fire. It will not step onto or beside burning ground or a brazier: a thrown flask between you holds it back for a few turns.', key: 't' },
  { id: 'poison', when: (g, e) => tick(e) && !!P(g).status?.poison,
    text: 'Poison takes a point of health a turn until it wears off. Grit makes it shorter.' },
  { id: 'stagger', when: (g, e) => e?.t === 'callout' && /STAGGER/.test(e.text || ''),
    text: 'Hit something hard while it winds up and it staggers: the blow is lost, and so is its next turn.' },
  { id: 'hunted', when: (g, e) => tick(e) && below(g) && seesMon(g, (m) => m.hunting),
    text: 'A red ! means it has seen you. A yellow ? means it heard something and has come to look.' },
  // The sweep, batch "Revisit" (src/revisit.js): a kept level filled up again,
  // and the first kill the XP taper cut. Here, after the urgent ones, because
  // their moment passes with the action (a tick hint would otherwise win it).
  { id: 'restock', when: (g, e) => e?.t === 'restock' && e.n >= 3,
    text: 'This level filled up again while you were away. Climbing back up is a way to grow stronger before going deeper; a lit lamp can carry you between depths.', key: '<' },
  { id: 'xp-taper', when: (g, e) => e?.t === 'xpTaper' && !e.hidden, // (not a death out of your sight)
    text: 'Little to learn from that one. Things far beneath your level give less experience, down to none. Deeper foes teach you more.', key: '>' },
  // The sweep, batch "Balance" (B4): the first time something follows you through the stairs.
  // Here with the other event hints: an event hint further down can lose its moment to
  // a once-only tick hint that fires on the same turn.
  { id: 'stairs-follow', when: (g, e) => e?.t === 'stairFollow',
    text: 'It followed you. The stairs cost a turn, and up to two hunters beside you come through after you. Get clear first: the rest of the level forgets you.' },

  // ---- the lantern ----
  // Only when it is quiet: a monster put to sleep by a status effect can still be
  // hunting you, and a hint that shows once must not be wasted mid-fight.
  // Weapon arts (src/arts.js): the weapon in your hand does more than hit.
  { id: 'shove', when: (g, e) => tick(e) && below(g) && wields(g)?.art?.kind === 'shove',
    text: 'Your weapon knocks foes back. Fight with a wall, a chasm, another monster or burning ground behind them, and it does the rest.' },
  { id: 'hook', when: (g, e) => tick(e) && below(g) && wields(g)?.art?.kind === 'hook',
    text: 'A lamphook reaches two tiles. Press v to strike something two steps off and drag it a step closer: out of a pack, or across a fire.', key: 'v' },
  // Spilt oil and a tinderstick: a trap you lay yourself.
  { id: 'spill', when: (g, e) => tick(e) && below(g) && has(g, (d) => d?.id === 'tinder') && P(g).oil > 200 && !seesMon(g, (m) => !!m.hunting)
      && !g.loreKnown?.('spill'), // once you have spilt oil, you know
    get text() { return `Press p to spill ${SPILL.oil} oil where something will walk (it takes a turn), step back, and throw a tinderstick (t) at it.`; }, key: 'p' },
  { id: 'sleeper', when: (g, e) => tick(e) && below(g)
      && seesMon(g, (m) => (m.asleep || m.status?.asleep) && !m.hunting)
      && !seesMon(g, (m) => m.hunting),
    text: 'It’s asleep. Shutter your lantern and you may slip past, or open with an ambush from the dark.', key: 'f' },
  { id: 'blaze', when: (g, e) => tick(e) && below(g) && P(g).dial === 3,
    text: 'Blaze shows you a great deal, and shows you to everything. It drinks oil three times as fast as Open.' },
  { id: 'shuttered', when: (g, e) => tick(e) && below(g) && P(g).dial === 0 && !P(g).lantern,
    text: 'Shuttered, you see almost nothing, and almost nothing sees you. Strike from the dark and you hit twice as hard.' },
  // Lightview (src/ui-lightview.js): the first time something awake is in view that has not found you yet.
  { id: 'lightview', when: (g, e) => tick(e) && below(g) && seesMon(g, (m) => !m.asleep && !m.status?.asleep && !m.hunting && !m.disguised),
    text: 'Will it see you? Press w for Lightview: every tile shaded by its light, and a dashed square for how far off you can be noticed.', key: 'w' },
  // Lantern arts (src/lanternarts.js): Flash when a shy or shadow thing hunts you
  // and you could throw one now; Lance when something hunts you from the dark.
  { id: 'flash', when: (g, e) => tick(e) && below(g) && !P(g).lantern && !P(g).noLantern && (P(g).oil ?? 0) >= FLASH.oil + 100 && !(g.flashReadyIn?.() > 0)
      && seesMon(g, (m, d) => !!m.hunting && (!!d.shadow || d.photic === 'shy') && !d.noDazzle),
    get text() { return `Press e to flash (${FLASH.oil} oil): everything in your light is dazzled for a few turns, and shy and shadow things burn and flee. The wick then needs ${FLASH.cooldown} turns.`; }, key: 'e' },
  // Magic and the Chapel, item 1: a Wickwright's first turn below, and each new spell learnt.
  { id: 'spells', when: (g, e) => tick(e) && below(g) && g.magicSchool?.() === 'wick',
    text: 'You cast with lantern oil. Press s for your spells: the brighter your dial, the harder they land, and the further off they are heard.', key: 's' },
  // Magic and the Chapel, item 2: a Votary's first turn below; a wayside candle in view;
  // the first devotion anyone else earns; a prayer said in your own light.
  { id: 'prayers', when: (g, e) => tick(e) && below(g) && g.magicSchool?.() === 'candle',
    text: 'You pray with devotion (✝ on the right). Press s for your prayers. Light wayside candles and city lamps for more; prayers cost less in the dark.', key: 's' },
  { id: 'votive', when: (g, e) => tick(e) && below(g) && T.VOTIVE != null && seesTile(g, T.VOTIVE),
    text: 'A wayside candle (¡) in a wall niche. Walk into it to light it, for 5 oil or a tinderstick: it gives devotion, and the ground beside it is holy.' },
  { id: 'devotion', when: (g, e) => !!e && e.t === 'devotion' && g.magicSchool?.() !== 'candle' && !votaryOpen(g), // open: devotion-open
    text: 'Devotion (✝) is earned by giving light away. Only a votary prays with it; light 6 wayside candles, across your descents, to unlock the Votary.', gap: 0 },
  { id: 'inTheDark', when: (g, e) => !!e && e.t === 'pray' && !!g.stats?.().lit && !g.onHolyGround?.(),
    text: 'Prayers cost 1 less devotion in the dark: shutter the lantern ([) first, or pray beside a lit candle, on an altar, or in a relit lamp’s ring.', key: '[' },
  // Magic and the Chapel, item 3: in the Chapel with gold for a blessing, and none carried.
  { id: 'blessing', when: (g, e) => tick(e) && S(g).shop === 'chapel' && !g.noChapel && !g.blessing?.() && (P(g).gold || 0) >= 30,
    text: 'Sister Ama blesses you for the descent ahead, for 30 to 60 gold: one blessing at a time, until you next come home. Look under Ask for a blessing.' },
  // Magic and the Chapel, item 4: a sealed reliquary in view; carrying a holy relic.
  { id: 'reliquary', when: (g, e) => tick(e) && below(g) && T.RELIQUARY != null && seesTile(g, T.RELIQUARY),
    text: 'A sealed reliquary († in a wall niche). Walk into it with 4 devotion and pray it open: the Chapel hid a holy relic inside. The ground before it is holy.' },
  { id: 'holyRelic', when: (g, e) => tick(e) && (P(g).inv || []).some((it) => g?.reg?.item?.[it.type]?.holy),
    text: 'A holy relic answers to faith: it works only while you hold enough devotion (✝), and asks less of a votary. Its name says “cold” when your devotion is short.' },
  { id: 'learnt', when: (g, e) => !!e && e.t === 'learn',
    get text() { return 'A new working is learnt. Press s to see what it does; S says your last one again.'; }, key: 's', gap: 0 },
  { id: 'lance', when: (g, e) => tick(e) && below(g) && (S(g).depth || 0) >= 2 && !P(g).lantern && !P(g).noLantern && (P(g).oil ?? 0) >= LANCE.oil + 200
      && seesMon(g, (m) => !!m.hunting && Math.max(Math.abs(m.x - P(g).x), Math.abs(m.y - P(g).y)) >= 4),
    get text() { return `Press a to aim a lance (${LANCE.oil} oil): a beam that lights its line for ${LANCE.lightTurns} turns and marks what it touches. You see a marked thing in the dark, and hit it more often.`; }, key: 'a' },
  { id: 'set-down', when: (g, e) => tick(e) && !!P(g).lantern,
    text: 'Your lantern burns on where you left it. Whatever comes to look finds the lantern, not you. Stand on it and press d to take it back.', key: 'd' },

  // ---- the ground ----
  // The Chandlers' Ward (src/gen/chandlers.js): narrow streets, doors everywhere.
  // Tallow grease in the Chandlers' Ward (src/surfaces.js, GREASE): seen with a goblin in sight.
  { id: 'grease', when: (g, e) => tick(e) && seesGrease(g) && seesMon(g, (m, d) => !!d.tallow),
    text: 'Tallow grease never dries and burns like oil. A goblin dying on or beside it may drop its torch in: kill them away from it, and away from you.' },
  { id: 'ward', when: (g, e) => tick(e) && g?.level?.kind === 'ward' && seesMon(g, (m) => !!m.hunting),
    text: 'In the ward, stand just inside a shop door, not in the doorway: what hunts you must come through the door, so it usually reaches you one at a time.' },
  // The Wickworks (src/works.js): a line of bellows vents glowing in view (it
  // has a gap: the moment is two turns long), and a lamp kiln with oil in it.
  { id: 'bellows', gap: 1, when: (g, e) => tick(e) && !!g?.level?.works && seesCharged(g),
    text: 'The vents are glowing: that line blasts flame when the number runs out. Stay off it till it has, then cross. Hover a vent to see its beat.' },
  { id: 'kiln', when: (g, e) => tick(e) && T.KILN != null && seesTile(g, T.KILN) && (P(g).oil ?? 0) < (P(g).maxOil ?? 0) - 100,
    text: `A lamp kiln with a trough of warm oil. Walk into it, or press g beside it, to pour about ${WORKS.kilnOil} oil into your lantern. Each one gives once.`, key: 'g' },
  // Rootward (src/roots.js): a root wall in view, and hanging roots in view.
  { id: 'roots', when: (g, e) => tick(e) && T.ROOTS != null && !!g?.level?.rootward && seesTile(g, T.ROOTS),
    text: `Root walls burn: press g beside one to hold your lantern to it (${ROOTS.kindleOil} oil, a turn), or let fire find it. Leave the level long and they grow back.`, key: 'g' },
  { id: 'hanging-roots', when: (g, e) => tick(e) && T.HANGING_ROOTS != null && !!g?.level?.rootward && seesTile(g, T.HANGING_ROOTS),
    text: 'You can walk through hanging roots but not see through them, and nothing over a step away sees what stands in them. Fire takes them at once.' },
  { id: 'umbral', when: (g, e) => tick(e) && facts(g).umbral,
    text: 'A dotted outline: something that exists only in the dark. Shutter your lantern to cross.', key: 'f' },
  { id: 'chasm', when: (g, e) => tick(e) && seesTile(g, T.CHASM),
    text: 'A chasm. Walk into it twice and you drop to the next depth: the quick way down, not the gentle one.' },
  { id: 'dead-lamp', when: (g, e) => tick(e) && T.LAMP_DEAD != null && seesTile(g, T.LAMP_DEAD) && !S(g).kindle && !g.level?.lamp?.paid,
    text: 'A city lamp. Feed it oil and it lights this street for good.' },
  { id: 'kindling', when: (g, e) => tick(e) && !!S(g).kindle && S(g).kindle.depth === S(g).depth, gap: 1,
    until: (g) => !S(g).kindle || S(g).kindle.depth !== S(g).depth,
    text: 'Your flame feeds the wick: brighter is sooner, shuttered holds, by hand it creeps. When it catches, whatever stands in its ring reels. Wait for company?', key: 'f' },
  // Group 8: the Relit City register, once a lamp has caught and the moment has passed.
  { id: 'lamp-register', when: (g, e) => tick(e) && Object.keys(S(g).lamps || {}).length > 0 && !S(g).kindle && !S(g).lampRide,
    text: 'Emberwell’s lamplighters register every lamp ever relit. The Shaft (;) shows which have burned again, how often, and who lit them.', key: ';' },
  { id: 'landmark', when: (g, e) => tick(e) && (g.level?.landmarks || []).some((l) => l && facts(g).at(l.x, l.y)),
    text: 'A landmark. Every district has a few. Hover over it to learn what it was.' },
  { id: 'canal', when: (g, e) => tick(e) && seesTile(g, T.CANAL),
    text: 'A canal. You can swim it, slowly, with the lantern held up and shuttered. Most hunters will not follow.' },
  // Round ten: the first flask the water takes (src/waterways.js swimStep's -1 FLASK callout).
  { id: 'canal-flask', when: (g, e) => e?.t === 'callout' && e.text === '-1 FLASK',
    text: 'The canal took a flask: any stroke may. Explore and travel ask before each swim. A drowned man’s amulet keeps flasks dry.' },
  { id: 'ice', when: (g, e) => tick(e) && T.ICE != null && seesTile(g, T.ICE),
    text: 'Ice: frost breath froze the water. Anything can walk on it, swimmer or not, until it thaws. Cracks mean soon; fire means now.' },
  { id: 'glass', when: (g, e) => tick(e) && seesTile(g, T.GLASS),
    text: 'Glass walls let sight and light through, but not you, and not arrows.' },
  { id: 'trap', when: (g, e) => e?.t === 'spot',
    text: 'A trap. Light shows them up. Walk into a known one and you are warned first.' },
  { id: 'altar', when: (g, e) => tick(e) && below(g) && seesTile(g, T.ALTAR),
    text: 'A shrine altar. Step on it and it offers one gift, once.' },
  { id: 'gutter', when: (g, e) => tick(e) && (g.gutters?.() || []).some((q) => q.state !== 'dark' && facts(g).at(q.x, q.y)),
    text: 'A gutterlight: the lantern of someone who died here. Step on it to take its oil or their heirloom, or to tend it.' },

  // ---- what lives down here ----
  { id: 'unique', when: (g, e) => tick(e) && seesMon(g, (m, d) => d.unique),
    text: 'That one has a name. Uniques hit harder and carry relics. Nobody says you must fight it now.' },
  // Echoes of the last night and the Codex (src/echoes.js).
  { id: 'echo', when: (g, e) => tick(e) && typeof g.lastNightShown === 'function' && g.lastNightShown(),
    text: 'That shimmer is an echo of a night in this city. Step into it while your light is up and watch what it remembers.' },
  { id: 'codex', when: (g, e) => tick(e) && (S(g).chronOut || []).some((x) => x?.t === 'codex'),
    text: 'The Drowned Archive in Emberwell keeps that page. Read it there, or in the Chronicle under Codex.', key: ';' },
  // The Keeper ending (src/keeper.js): every Codex page known, below the town.
  { id: 'keeper', when: (g, e) => tick(e) && below(g) && typeof g.keeperReady === 'function' && g.keeperReady(),
    text: KEEPER_TEXT.hint, key: ';' },
  // District secrets (src/secrets.js): the first vault you see.
  { id: 'secret-vault', when: (g, e) => tick(e) && typeof g.secretVault === 'function' && !!g.secretVault()?.found,
    text: 'You knew this vault would be here: know all but one of a district’s Lore of Ruin entries and, each descent, one waits on its depths. Mind its guards.', key: 'c' },
  // The Remnants (src/remnants.js): the first of them you see, and the first time one will not talk to your light.
  // (While the warning stands: s.parleyWarn, which the next turn spent clears; gap 0, the moment is short.)
  { id: 'parley-bright', when: (g, e) => tick(e) && g.s?.parleyWarn != null, text: REMNANT_TEXT.hintBright, key: '[', gap: 0 },
  { id: 'remnant', when: (g, e) => tick(e) && below(g) && facts(g).mons.some((m) => m.peaceful), text: REMNANT_TEXT.hint, key: '[' },
  // Round ten: hemmed in by them, one stepped aside (src/remnants.js remnantIdle, fx room: true).
  { id: 'remnant-room', when: (g, e) => e?.t === 'move' && e.room === true,
    text: 'One of the Remnants stepped back to let you by: at peace, they never pen you in.' },
  // Monster pages (src/monsterpages.js): the first page opens on the first fight.
  { id: 'monster-page', when: (g, e) => tick(e) && typeof g.pageCounts === 'function' && seesMon(g, (m) => (g.pageCounts(m.type).fought || 0) > 0),
    text: 'You know this kind a little now: hover over it to read its page. Every page you fill is kept in the Chronicle, under Monsters.', key: ';' },
  { id: 'moth', when: (g, e) => tick(e) && seesMon(g, (m, d) => d.photic === 'moth'),
    text: 'Moths love a bright lantern and circle it rather than bite. Turn the dial down and they lose interest.', key: '[' },
  { id: 'shy', when: (g, e) => tick(e) && seesMon(g, (m, d) => d.photic === 'shy'),
    text: 'A shy thing. It waits at the edge of your light and comes in when the light goes down.' },
  { id: 'eater', when: (g, e) => tick(e) && seesMon(g, (m, d) => d.photic === 'eater'),
    text: 'That one drinks light. Keep it off your lantern, and never leave the lantern set down near it.' },
  { id: 'blind', when: (g, e) => tick(e) && seesMon(g, (m, d) => d.photic === 'blind'),
    text: 'A blind hunter. Your light means nothing to it; every noise you make does.' },
  { id: 'kindled', when: (g, e) => tick(e) && seesMon(g, (m, d) => d.photic === 'kindled'),
    text: 'It carries its own light. Kill it and the glow lingers where it fell.' },

  // ---- your things ----
  { id: 'relic', when: (g, e) => (tick(e) && facts(g).items.some((it) => idef(g, it).relic)) || (e?.t === 'relic'),
    text: 'A relic: one of a kind, and it changes how you play. Look at it in your pack.', key: 'i' },
  { id: 'unknown-potion', when: (g, e) => tick(e) && below(g) && has(g, (d, it) => d.kind === 'potion' && !g.isKnown?.(it)),
    text: 'An unknown potion is a gamble. Drink it when you are safe, or throw it at something you dislike.', key: 'i' },
  { id: 'wand', when: (g, e) => tick(e) && has(g, (d) => d.kind === 'wand'),
    text: 'A wand. Zap it at something to learn what it does.', key: 'z' },
  // Staves (src/staves.js): carrying one.
  { id: 'staff', when: (g, e) => tick(e) && has(g, (d) => d.kind === 'staff'),
    text: 'A staff. Zap it (z) like a wand: it holds a few charges and gathers them back as you walk, so use it freely.', key: 'z' },
  // Brews (src/data/brews.js, the variety sweep item 6): carrying a known potion
  // that is worse drunk than thrown (foul).
  { id: 'brews', when: (g, e) => tick(e) && has(g, (d, it) => d.foul && g.isKnown?.(it)),
    text: 'Some potions are worse drunk than thrown: pitch, gall, fire, canal water. Throw them (t) at something you dislike instead.', key: 't' },
  // The Inkdark (src/inkdark.js): ink in sight, or you standing in it.
  { id: 'ink', when: (g, e) => tick(e) && !!g.inkLevel?.() && !!g.level?.inkN && (!!g.inInk?.() || seesInk(g)),
    get text() { return `In ink your oil burns ${INK.burn}x and you cannot rest. It spreads only into the dark: walk at it at Open or brighter and it draws back. Fire burns it.`; }, key: ']' },
  // Lenses (src/data/lenses.js): in the Glimmerglass Apothecary, where they are sold, or carrying one not fitted.
  { id: 'lens', when: (g, e) => tick(e) && (S(g).shop === 'alchemist' || has(g, (d, it) => d.kind === 'lens' && !g.isEquipped?.(it))),
    text: 'A lens fits over your lantern glass, one at a time, and changes your light, your Flash or your Lance. Read each one, then fit it from your pack.', key: 'i' },
  // Rings (src/data/lenses.js SLOT_KINDS): carrying one you are not wearing.
  { id: 'rings', when: (g, e) => tick(e) && has(g, (d, it) => d.kind === 'ring' && !g.isEquipped?.(it)),
    text: 'You wear two rings, one a hand, beside a charm; two alike count once. With both hands full, putting one on asks which comes off.', key: 'i' },
  // Light curses (src/curses.js): a cursed piece has taken hold; untried gear in the pack.
  { id: 'cursed', when: (g, e) => tick(e) && has(g, (d, it) => it.cursed && !it.veiled && g.isEquipped?.(it)),
    text: 'Cursed gear will not come off. A scroll of absolution lifts the curse, or Sister Ama in the Chapel will, for gold.', key: 'i' },
  { id: 'untried', when: (g, e) => tick(e) && has(g, (d, it) => it.veiled && !g.isEquipped?.(it)),
    text: 'Gear found below is untried: its plus, any affix and any curse show once you wear it, or once it is named.', key: 'i' },
  // Arms with a gift (src/arms.js): carrying a weapon or armour with one, not worn.
  { id: 'arms', when: (g, e) => tick(e) && has(g, (d, it) => (d.kind === 'weapon' || d.kind === 'armour') && ARMS_FIELDS.some((k) => d[k] != null) && !g.isEquipped?.(it)),
    text: 'Some arms have a gift: blades that burn, chill or dazzle, armour that bites back or shrugs off fire. Many pay for it: read the Downside line.', key: 'i' },
  // Rings and charms that act on their own (src/charms.js): carrying one, not worn.
  { id: 'charms', when: (g, e) => tick(e) && has(g, (d, it) => CHARM_FLAGS.some((k) => d[k]) && !g.isEquipped?.(it)),
    text: 'Some charms act on their own: a ferryman’s token turns one death back, a last-light amulet relights a dry lantern. Read a piece before you wear it.', key: 'i' },
  { id: 'launcher', when: (g, e) => tick(e) && has(g, (d, it) => d.kind === 'weapon' && d.launcher && !g.isEquipped?.(it)),
    text: 'You have something that shoots. Wield it from your pack, then press v to fire.', key: 'v' },
  // Round ten: shot at by a thing that keeps its distance (a slinger, a hexer), sword in hand and no bow.
  { id: 'keep-away', when: (g, e) => e?.t === 'dmg' && e.player && e.kind === 'ranged' && !!g.equipped?.('weapon') && !g.launcher?.() && !g.hookReach?.() && seesMon(g, (m, d) => !!d.keepAway && !!d.ranged),
    text: 'It keeps its distance, but stops to shoot: run it down, or throw at it. With no bow in hand, press v to throw a dagger or stone; your weapon stays put.', key: 'v' },
  { id: 'pack-full', when: (g, e) => tick(e) && (P(g).inv || []).length >= INV_MAX - 1,
    text: 'Your pack is nearly full. Drop what you won’t use, sell it in town, or leave it in the chest at your lodging.' },
  { id: 'perk', when: (g, e) => tick(e) && !!S(g).pendingPerks,
    text: 'Each level you choose a perk. None of them is wrong, though some are wrong for you.' },

  // ---- town and the way down ----
  // Group 8: Sister Ama's candle wall, once it has opened a rite (src/candles.js).
  { id: 'candle-wall', when: (g, e) => tick(e) && S(g).depth === 0 && !!g.candleRites?.().epitaph && !(S(g).flame?.off),
    text: `Sister Ama lights a candle in the Chapel (†) for each lantern burnt down. Hear who they were; at ${RITE_AT}, for gold, your flame may choose whose memory it carries.` },
  // Group 8: the Long Night (src/longnight.js), in town once a page has been read.
  { id: 'long-night', when: (g, e) => tick(e) && S(g).depth === 0 && (S(g).chron?.flags?.longNight?.told?.length || 0) > 0,
    text: 'Some nights end with a page of the Long Night, Sister Ama’s story of the city. Read every page again in the Chronicle.', key: ';' },
  // Group 8: walking a fallen delver's road (src/walkroad.js), as the descent starts.
  { id: 'walk-road', when: (g, e) => tick(e) && !!S(g).walk && S(g).walk.passed == null,
    text: 'These are their streets, made as on their night. Their mark (†) waits where they fell: go deeper than that to avenge them.' },
  // Group 8: carried lanterns, a standing grudge contract on the board (src/carried.js).
  { id: 'grudge-contract', when: (g, e) => tick(e) && !!S(g).shop && !!g.shopDef?.(S(g).shop)?.board && (g.standingBounties?.() || []).length > 0,
    text: 'A lantern from your line is still carried below. Its contract stands: no need to take it. Kill whoever carries it, then come back to be paid.' },
  // Long game III: the Wick Ledger remembers you (src/ledger.js), at the board once your standing opens a new kind.
  { id: 'ledger-standing', when: (g, e) => tick(e) && !!S(g).shop && !!g.shopDef?.(S(g).shop)?.board && (g.ledgerStanding?.() || 0) >= LEDGER_UNLOCK.tend && (g.ledgerKinds?.() || []).length > 0,
    text: 'The Ledger remembers what you finished, paid or not. Finish more and Odalys posts more: lanterns to tend, landmarks to find, your line to avenge.' },
  // Long game III: Emberwell's district stalls (src/stalls.js), in town once one stands, shut or open.
  { id: 'district-stall', when: (g, e) => tick(e) && S(g).depth === 0 && (g.level?.stalls?.length || 0) > 0,
    text: 'Stalls in the street: once every lamp in a district has burned again, its people trade here. Hover a shuttered one to see how many are left.' },
  // Long game III: calling mastery (src/mastery.js), in town before the first step down, once a kit is open that no descent has started with.
  { id: 'new-kit', when: (g, e) => tick(e) && S(g).depth === 0 && (S(g).stats?.deepest || 1) <= 1 && !!g.unusedOpenKit?.(),
    text: 'A second kit is open: the same calling, packed another way. Choose it under Kit on the character sheet next time.' },
  // Long game III: kept lamps (src/kept.js), the first time one is in sight unclaimed (not on the Dawn Road, where the line refuses the stone).
  { id: 'kept-lamp', when: (g, e) => tick(e) && S(g).depth > 0 && !!g.keptUnclaimed?.() && !g.onDawnRoad?.() && !!g.vis?.[g.level.lamp.y * g.level.w + g.level.lamp.x],
    text: 'A kept lamp, burning from an earlier night: a safe ring and a ride home. It thins the Warden only once you top it up (g).' },
  // Long game III: the Warden's long memory (src/tiers.js), in the hall at tier 1 or more.
  { id: 'warden-tier', when: (g, e) => tick(e) && S(g).depth === 15 && (g.wardenTier?.() || 0) >= 1 && !!g.warden?.()?.memory,
    text: 'Tiers stack: tier 1 brings more of the Warden’s winners, tier 2 makes each one deeper, tier 3 ignores lamps relit last night. Each scores 10% more.' },
  // Long game III: the Warden remembers more (src/deeds.js), in the hall when it has learnt a deed.
  { id: 'warden-deed', when: (g, e) => tick(e) && S(g).depth === 15 && !!g.warden?.()?.deeds?.length,
    text: 'The Warden learns your long game too: all thirteen lamps relit, the Ledger’s top title, a kept lamp. Each gives it more health; its tooltip lists them.' },
  { id: 'board', when: (g, e) => tick(e) && !!S(g).shop && !!g.shopDef?.(S(g).shop)?.board,
    text: 'The Wick Ledger posts jobs. Hold two at once, and come back up to be paid.' },
  { id: 'shop', when: (g, e) => tick(e) && !!S(g).shop && !g.shopDef?.(S(g).shop)?.board && !g.shopDef?.(S(g).shop)?.stash,
    text: 'Shops buy as well as sell. Anything you won’t use is worth a little gold here.' },
  { id: 'levels-kept', when: (g, e) => tick(e) && S(g).depth >= 2,
    text: 'Levels stay as you leave them, but fill up again while you are away. The stairs up (<) take you back the way you came.', key: '<' },
  { id: 'memories', when: (g, e) => tick(e) && below(g) && (S(g).memories || []).length > 0,
    text: 'Your flame carries memories of whoever fell before you. Press ; to read them.', key: ';' },
  // Group 11h: Describe surroundings (src/describe.js), on arriving at a new depth
  // once the guide is done with you (or on a descent without it): there is no
  // screen-reader setting to wait for. Last in the list, so anything more pressing goes first.
  { id: 'describe', when: (g, e) => e?.t === 'level' && below(g) && (!S(g).guide || S(g).guide.done != null),
    text: 'Press D to hear what is round you: what is in sight and where, what is underfoot, the stairs and your oil. No time passes.', key: 'D' },
  // Group 14, the phone layout (src/ui-touch.js): on a phone the side panel is a
  // drawer. game.phoneLayout is set by the UI on a phone only, so the bot never sees this.
  { id: 'phone-panel', when: (g, e) => tick(e) && below(g) && !!g.phoneLayout,
    text: 'On a phone, ☰ at the top opens the panel: what is in sight, your gear, your pack and the lantern’s dial. Tap the log to read all of it.' },
  // Group 14, the touch controls (src/ui-touchctl.js): game.touchControls is set by the
  // UI where a finger is the only pointer, so the bot never sees this.
  { id: 'touch', when: (g, e) => tick(e) && below(g) && !!g.touchControls,
    text: 'Hold a finger on anything to read it. Pinch to zoom. The pad moves you: hold an arrow to run; its middle waits. Light holds the lantern’s dial and arts.' },
  // Round ten, the phone: drag the map to look around (src/ui-touchctl.js, renderer.panBy), from depth 2,
  // once the first touch hint has had its turn. Browser only (touchControls), so the bot never sees this.
  { id: 'touch-pan', when: (g, e) => tick(e) && (g?.s?.depth || 0) >= 2 && !!g.touchControls,
    text: 'Drag the map with one finger to look around. Your next step brings the view back to you.' },
  // ---- the sweep, batch Playability (P5, P10): texts that fit who you are ----
  { id: 'oil-out-flask', when: (g, e) => tick(e) && below(g) && P(g).oil <= 0 && !P(g).lantern && !g.onDawnRoad?.() && !!P(g).inv?.some((it) => it.type === 'oil'),
    text: 'Your lantern is dry, but you carry oil. Use a flask from your pack to fill it before you go on.', key: 'i' },
  { id: 'devotion-open', when: (g, e) => !!e && e.t === 'devotion' && g.magicSchool?.() !== 'candle' && votaryOpen(g),
    text: 'Devotion (✝) is earned by giving light away. Only a votary prays with it, and you have unlocked the Votary: choose one on your next descent.', gap: 0 },
  { id: 'hp-half-wick', when: (g, e) => tick(e) && below(g) && P(g).hp > 0 && P(g).hp < P(g).maxHp / 2 && g.magicSchool?.() === 'wick',
    text: 'Below half. Tallow-mend (a rite from level 4) knits you with oil, or rest (r) when nothing is near. A mend will not outpace a heavy hitter: step back first.', key: 'r' },
  { id: 'hp-half-candle', when: (g, e) => tick(e) && below(g) && P(g).hp > 0 && P(g).hp < P(g).maxHp / 2 && g.magicSchool?.() === 'candle',
    text: 'Below half. Small Mercy from your prayers heals you with devotion, or rest (r) when nothing is near.', key: 'r' },
  // The sweep, batch "Balance" (B5): the first time a perk of your own school is offered.
  { id: 'school-perk', when: (g, e) => tick(e) && !!S(g).pendingPerks?.some((id) => g.reg.perks.find((k) => k.id === id)?.school),
    text: 'A perk only casters of your school are offered. Wickwrights and Votaries each have perks of their own to choose as they go up in level.' },
];

// ---------- the guided first run ----------
// The lamplighter in Emberwell: three lines, a few turns apart.
export const GUIDE_LINES = [
  'First time down? Keep your lantern open. Shutter it (f) when you want to be missed.',
  'The stairs down are at the bottom of the square. The Wick Ledger pays for jobs; Wenna sells oil. Buy oil.',
  'And if you see a bridge that isn’t there, don’t light it.',
];
export const GUIDE_SPEAKER = 'The lamplighter';
// Lines that only make sense in town: not called down the stairs after you.
export const GUIDE_TOWN_ONLY = [1];
// If you leave before it is done, what the lamplighter calls after you, and how a later line reaches you.
export const GUIDE_CALL_DOWN = 'The lamplighter calls down the stairs after you:';
export const GUIDE_FAR_ABOVE = 'From somewhere far above, the lamplighter:';
export const GUIDE_WALK_TURNS = 14; // at most this many turns walking over before the first line
export const GUIDE_LINE_GAP = 8; // turns between lines
export const GUIDE_NEAR = 2; // how close the lamplighter comes before speaking
export const GUIDE_FAR = 16; // a lamplighter further off than this stays put, and another steps out of a shop
export const GUIDE_MAX_DEPTH = 2; // the objectives run through the first two depths
// The objectives card: ticked in any order; `key` is shown beside the line.
export const OBJECTIVES = [
  { id: 'descend', text: 'Go down the stairs', key: '>' },
  { id: 'explore', text: 'Explore with', key: 'x' },
  { id: 'fight', text: 'Fight something: walk into it' },
  { id: 'pickup', text: 'Pick something up', key: 'g' },
  { id: 'dial', text: 'Try the lantern dial', key: '[ ]' },
  { id: 'stairs', text: 'Find the stairs down' },
];
export const GUIDE_DONE = 'That’s the lot. The rest you learn the way everyone does.';

// The recommended first character.
export const FIRST_BUILD = { ancestry: 'wickfolk', calling: 'wanderer' };

// Why you might pick each ancestry and calling: the last line of its tooltip on
// the creation screen. Ones a mod adds without an entry here use their `lean`.
export const CHOOSE_WHY = {
  wickfolk: 'Pick it if you are new: no weaknesses, and a spare point to spend.',
  mirefolk: 'Pick it to stand and trade blows. Poison barely bothers you.',
  gloamling: 'Pick it to play in the dark: you hit first and see a little with the shutter down.',
  cinderkin: 'Pick it if you like fire, or keep standing in it.',
  mothkin: 'Pick it to keep a lantern burning for ever, and leave a fight to someone else.',
  wanderer: 'The steady choice. Nothing special, nothing missing.',
  lamplighter: 'Pick it if running out of oil is what kills you.',
  sellsword: 'Pick it to win fights by having the better sword.',
  alchemist: 'Pick it to drink first and ask questions never.',
  shade: 'Pick it to be missed. Fights you choose, not fights that find you.',
  veteran: 'Pick it to skip the easy part. The hard part is still there.',
  sapper: 'Pick it if fire and a long pole sound like a plan.',
  wickwright: 'Pick it to fight from a distance with your oil, and keep an eye on the gauge.',
  votary: 'Pick it to give light away for grace: candles and lamps first, miracles after.',
  archivist: 'Pick it to know your scrolls before you read them, and catch an echo in a dimmer light.',
};
