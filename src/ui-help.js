// Help (?): nine short tabs instead of one long page. Basics, The Lantern, The
// City, Fighting, Keys, Magic and the Chapel, Between Runs, Emberwell, and Touch
// (group 14, last so the others keep their numbers). The Keys tab is built from the UI's own
// keymap, so it never goes stale: an action nobody has described yet still gets
// a row. It shows the keys as the player has changed them (src/keys.js, the Keys
// sheet src/ui-keys.js, reached from the footer here). Installed with one line at the bottom of src/ui.js:
//   installHelpUi(UI, KEYMAP);
// Other modules describe their own keys with UI.keyHelp.myAction = 'What it does.'
//
// The tab texts are plain functions of a small context, so tools/test-hints.mjs
// can check them in Node (length, spelling, keys coverage).
import { EPITAPH_AT, RITE_AT, RITE_COST } from './data/candles.js';
import { DAWN } from './data/dawnroad.js';
import { DIAL } from './lantern.js';
import { INK, INK_ENABLED } from './data/inkdark.js';
import { DISTRICTS } from './data/districts.js';
import { TOWN_NAME } from './data/shops.js';
import { T } from './tiles.js';
import { STAGGER_FRAC, FREEZE_TURNS } from './data/tells.js';
import { SPILL } from './data/surfaces.js';
import { WORKS } from './data/works.js';
import { FLASH, LANCE } from './data/lanternarts.js';
import { DIRS, dirKeysOf, isLetter } from './keys.js';
import { LEDGER_UNLOCK, LEDGER_TITLES } from './data/ledger.js';
import { LOADOUT_DEPTH } from './data/mastery.js';
import { KEEP_NIGHTS } from './data/kept.js';
import { INV_MAX } from './game.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const k = (s) => `<kbd>${esc(s)}</kbd>`;

// What each keymap action does, in a few words. Actions missing here fall back
// to UI.keyHelp[action], then to the action's own name.
export const KEY_TEXT = {
  wait: 'Wait a turn.',
  explore: 'Explore until something turns up.',
  rest: 'Rest until healed. The lantern is shuttered while you rest.',
  stairs: 'Go down the stairs, or walk to them if you know where they are.',
  upstairs: 'Go up the stairs, or walk back to them.',
  pickup: 'Pick up, kneel at an altar, or use what you stand on.',
  inv: 'Your pack: use, wear, throw or drop things.',
  throw: 'Throw something. Tab picks a target.',
  zap: 'Zap a wand or a staff. Tab picks a target.', // staves recharging: the Fighting tab
  fire: 'Shoot your sling or bow, reach with a lamphook, or else throw a dagger or stone.', // round ten: v throws with no launcher
  lantern: 'Shutter or open the lantern. It reopens at the setting you left.',
  dialdown: 'Turn the lantern down a setting. Costs no time.',
  dialup: 'Turn the lantern up a setting. Costs no time.',
  setdown: 'Set the lantern down here, or pick it up again.',
  // A getter, so --tune and mods that change SPILL are read when the Keys tab is drawn.
  get spill() { return `Spill ${SPILL.oil} oil from the lantern onto your tile${SPILL.tiles > 1 ? ' and the floor beside you' : ''}. Takes a turn.`; },
  get flash() { return `Flash: throw the shutter wide (${FLASH.oil} oil, a turn). Everything in your light is dazzled; shy and shadow things burn and flee. The wick then needs ${FLASH.cooldown} turns.`; },
  get lance() { return `Lance: aim a beam (${LANCE.oil} oil, a turn). Its line stays lit for ${LANCE.lightTurns} turns, and what it touches is marked: seen in the dark, easier to hit.`; },
  rites: 'Your spells or prayers. A number casts one.',
  riteagain: 'Your last spell or prayer again.',
  lightview: 'Lightview: shade each tile by its light and show how far off you are noticed. Again to hide. Costs no time.',
  knock: 'Knock on the lantern’s tin. The sound maps the walls round you, and rings hollow on umbral ground. Loud.',
  char: 'Your character sheet, and the Lore of Ruin.',
  chronicle: 'The Chronicle: past nights, the fallen and the flame.',
  help: 'This help.',
  sound: 'Sound on or off.',
  soundsheet: 'Sound and motion: volumes, and reduce motion.',
  describe: 'Say what is round you, for screen readers. Costs no time.',
  zoomin: 'Zoom the map in.',
  zoomout: 'Zoom the map out.',
  menu: 'The title screen (or cancel aiming).',
};
// Keys that move you are handled apart from the keymap; they get their own rows,
// with the letters the player has now (dirs: key -> [dx, dy], src/keys.js).
const letters = (dirs, ids) => ids.map((id) => dirKeysOf(dirs, id).find(isLetter)).filter(Boolean).join(' ');
export function moveRows(dirs = DIRS) {
  const straight = letters(dirs, ['w', 's', 'n', 'e']), diag = letters(dirs, ['nw', 'ne', 'sw', 'se']);
  return [
    [['arrows', straight].filter(Boolean), 'Move, or attack whatever is in the way.'],
    [[diag, 'numpad'].filter(Boolean), 'Move diagonally.'],
    [['shift + move'], 'Run until something changes. Any key stops a run, an explore or a rest.'],
    [['click'], 'Walk there, attack a monster, or act on your own tile.'],
  ];
}
export const MOVE_ROWS = moveRows();
const KEY_NAMES = { ' ': 'space', Escape: 'Esc', Numpad5: 'numpad 5', Enter: 'Enter', Tab: 'Tab' };
export const keyName = (key) => KEY_NAMES[key] || key;
const nice = (a) => String(a).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()) + '.';

// One row per action in the keymap, in the order the keymap lists them:
// [{ action, keys: [display names], text }].
export function keyRows(keymap, extra = {}) {
  const rows = [], byAct = new Map();
  for (const [key, action] of Object.entries(keymap || {})) {
    if (!byAct.has(action)) { const r = { action, keys: [], text: KEY_TEXT[action] || extra[action] || nice(action) }; byAct.set(action, r); rows.push(r); }
    const name = keyName(key);
    if (!byAct.get(action).keys.includes(name)) byAct.get(action).keys.push(name);
  }
  return rows;
}

// Landmarks are another chunk's feature: mention them only once they exist (their
// prop tiles are in T, or the registry carries landmark data).
export const hasLandmarks = (ctx = {}) => T.BARREL != null || Object.keys(ctx.reg?.landmarks || {}).length > 0;

// ---------- the tabs ----------
// ctx: { keymap, keyHelp, reg } (the UI supplies them; tests pass their own).
export const HELP_TABS = [
  {
    id: 'basics', name: 'Basics',
    html: () => `
      <p>You start in <b>${TOWN_NAME}</b>, the last lit street. Fifteen depths below lies the Dawnstone. Lift it and the night is won.</p>
      <ul class="help-list">
        <li><b>Move</b> with the arrow keys, ${k('h j k l')}, ${k('y u b n')} or the numpad, or click a tile.</li>
        <li><b>Fight</b> by walking into a monster. Hover over anything to learn about it; hold a finger on a number, or Tab to it.</li>
        <li><b>Pick things up</b> by walking over them, or with ${k('g')}. ${k('i')} opens your pack (${INV_MAX} places): wear a <b>ring on each hand</b>, a charm and a lens.</li>
        <li><b>Explore</b> with ${k('x')}. It stops when something turns up. A red arrow at the edge points to a danger off screen. ${k('D')} says what is round you.</li>
        <li><b>Stairs:</b> ${k('>')} goes down, or walks you to stairs you have seen; ${k('<')} goes back up. Levels stay as you left them, but refill while you are away; foes far beneath you teach little.</li>
        <li><b>Rest</b> with ${k('r')} to heal when nothing is near.</li>
        ${INK_ENABLED ? `<li><b>Don’t linger.</b> From depth ${INK.depth[0]}, a level’s night well (◍) starts to leak <b>ink</b> after a few hundred turns. In it your oil burns ${INK.burn}x, you cannot rest, and inklings crawl out. It spreads only into the dark: Open or brighter pushes it back, fire burns it.</li>` : ''}
        <li><b>The Dawn Road:</b> carry the stone up every ${k('<')} to town: double score. It burns at ${DAWN.light}, everything hunts you, hollows follow; relit lamps bar them. Falling still wins.</li>
        <li><b>Shops</b> in ${TOWN_NAME}: walk into a doorway to buy, sell or pay for services. Your lodging has a chest.</li>
        <li><b>A scroll of recall</b> takes you home, and back down again.</li>
      </ul>
      <p>Death is for good. The game saves as you go.</p>`,
  },
  {
    id: 'lantern', name: 'The Lantern',
    html: () => `
      <p>Your lantern is how far you see and how far you are seen. It burns oil every turn below ground (none in town). The dial has four settings, ${k('[')} and ${k(']')}; changing it costs no time.</p>
      <table class="help-dial"><thead><tr><th>Setting</th><th class="n">Sight</th><th class="n">Oil a turn</th><th class="n">Noticed from</th></tr></thead><tbody>
        ${DIAL.map((d) => `<tr><td>${esc(d.name)}</td><td class="n">${d.radius == null ? 'a step' : d.radius}</td><td class="n">${d.burn}</td><td class="n">${d.notice}</td></tr>`).join('')}
      </tbody></table>
      <ul class="help-list">
        <li>${k('f')} shutters it, and opens it again at the setting you left.</li>
        <li>${k('d')} sets it down. It burns on, and whatever comes to look finds the lantern, not you.</li>
        <li>${k('q')} knocks on the tin. You hear the shape of the walls round you, and umbral ground rings hollow. Everything near hears it too.</li>
        <li>Wenna in ${TOWN_NAME} sells flasks of oil to fill it.</li>
        <li>${k('p')} spills ${SPILL.oil} oil (a turn): a slick on your tile${SPILL.tiles > 1 ? ' and beside you, toward the nearest monster in sight' : ''}. Any flame lights it: a thrown tinderstick or flask, a fireball.</li>
        <li>Monsters care about light: some are drawn to it, some wait at its edge, some drink it, some cannot see it.</li>
        <li>${k('e')} flashes (${FLASH.oil} oil): all in your light is dazzled; shy and shadow things burn. ${k('a')} lances (${LANCE.oil} oil): a lit line that marks what it touches.</li>
        <li>A <b>lens</b> from the Apothecary changes your light, Flash or Lance. Wick halves light bonuses. Some <b>charms</b> act alone: one relights a dry lantern.</li>
        <li>${k('w')} turns Lightview on or off: every tile in sight shaded 0 dark, 1 lasting light, 2 lit, and a dashed square for how far off you are noticed. Hover a tile for why.</li>
        <li>At Open or brighter your light shows <b>echoes</b> of the last night: step into one to watch.</li>
      </ul>`,
  },
  {
    id: 'city', name: 'The City',
    html: (ctx = {}) => `
      <p>Fifteen depths, always in this order; only street names change.</p>
      <dl class="help-districts">${DISTRICTS.map((d) => `<dt>${esc(d.name)} <small>${d.depths[0] === d.depths[1] ? `depth ${d.depths[0]}` : `depths ${d.depths[0]}-${d.depths[1]}`}</small></dt><dd>${esc(d.lore || '')}</dd>`).join('')}</dl>
      <p><b>Umbral ground</b> (bridges, arches, stairs) exists only in the dark: shuttered, it holds you; lit, it lets go.</p>
      <p>Chandlers’ Ward: fight just inside a shop’s <b>door</b>; <b>grease</b> burns like oil; dying goblins drop torches.</p>
      <p>Wickworks: glowing <b>vents</b> blast ${WORKS.warn} turns later; <b>kilns</b> give ${WORKS.kilnOil} oil, once; <b>baffles</b> block sight.</p>
      <p>Rootward: <b>root walls</b> burn (g beside one); <b>hanging roots</b> hide anyone in them; burnt roots regrow.</p>
      <p><b>Canals</b> can be swum, slowly, each stroke risking a flask (you are asked); frost breath freezes them to <b>ice</b> for ${FREEZE_TURNS} turns. <b>Glass</b> passes light, not you.${T.LAMP_DEAD != null ? ' <b>Dead city lamps</b> take oil, then your flame; first light staggers anything near.' : ''}</p>
      <p><b>Remnants</b> trade for oil at Wick or darker, and never pen you in.</p>
      ${hasLandmarks(ctx) ? '<p><b>Landmarks.</b> At most one set piece of the old city a level: hover to learn it; walk into its odd parts.</p>' : ''}`,
  },
  {
    id: 'fighting', name: 'Fighting',
    html: () => `
      <ul class="help-list">
        <li><b>Marks over heads:</b> <span style="color:#bcd">z</span> asleep, <span style="color:#ffc24d">?</span> searching, <span style="color:#ff5a4a">!</span> hunting you.</li>
        <li><b>Sleepers</b> take double damage from your first blow. So does anything awake that hasn’t spotted you while you stand in the dark, at Wick or shuttered: an ambush.</li>
        <li><b>Tells.</b> Heavy blows are wound up openly: a countdown overhead, the tiles it will hit hatched in its colour. Step out.</li>
        <li><b>Stagger.</b> Hit a monster for ${Math.round(STAGGER_FRAC * 100)}% of its health while it winds up: it loses the blow and its next turn.</li>
        <li><b>Fire</b> burns a few turns. Water puts it out. <b>Burning ground</b> lights whatever stands in it and runs along oil; walk into it twice to cross. It often leaves <b>smoke</b> nothing sees through. Hollow hounds and deep ogres fear fire, burning ground and braziers.</li>
        <li><b>Oil and lightning.</b> A thrown flask bursts over a 3x3 and burns; a tinderstick lights one tile. Lightning that strikes something standing in water reaches all in it at half strength, you too.</li>
        <li><b>Throwing</b> with ${k('t')} keeps your weapon in hand. Thrown daggers get +2; pitch and gall are for throwing.</li>
        <li><b>Shooting:</b> wield a sling or bow, then ${k('v')}; with none, ${k('v')} throws a dagger or stone.</li>
        <li><b>Staves</b> zap like wands (${k('z')}) and recharge as you walk.</li>
        <li><b>Arts.</b> Maces and hammers knock foes into walls, monsters, chasms or fire. A lamphook strikes two tiles off with ${k('v')} and pulls. Some blades burn, chill or dazzle.</li>
        <li><b>Untried gear</b> shows its plus, affix and any curse once worn. <b>Cursed</b> gear stays on until a scroll of absolution or Sister Ama lifts it.</li>
        <li><b>Running away</b> is fine: hunters give up once they lose you. <b>Stairs</b> cost a turn; up to two hunters beside you follow.</li>
      </ul>`,
  },
  {
    id: 'keys', name: 'Keys',
    html: (ctx = {}) => `
      <table class="help-keys"><tbody>
        ${moveRows(ctx.dirs || DIRS).map(([keys, text]) => `<tr><td>${keys.map(k).join(' ')}</td><td>${esc(text)}</td></tr>`).join('')}
        ${keyRows(ctx.keymap, ctx.keyHelp).map((r) => `<tr data-action="${esc(r.action)}"><td>${r.keys.map(k).join(' ')}</td><td>${esc(r.text)}</td></tr>`).join('')}
      </tbody></table>`,
  },
  {
    id: 'faith', name: 'Magic and the Chapel',
    html: () => `
      <p>Melee trades health for kills. Magic trades <b>light</b>. ${k('s')} lists your spells or prayers, with what each costs now; a number casts it, ${k('S')} repeats the last.</p>
      <ul class="help-list">
        <li><b>The Wickwright</b> casts with lantern oil. The dial is the power: Wick 1, Open 2, Blaze 3, harder and louder; the cost stays the same. Shuttered, there is no flame. Spells need the lantern in hand: not set down, swimming, in town or carrying the Dawnstone. Wits trim the oil.</li>
        <li>New spells come at levels 1-6, 8 and 10. Go home for oil often.</li>
        <li><b>Devotion</b> (✝, up to 20, one descent) is earned by giving light away: light a wayside candle (¡: walk into it, 5 oil or a tinderstick), relight a city lamp, tend a fallen delver’s lantern, kneel at an altar, keep vigil in the Chapel (free after a new depth). Never from killing or resting.</li>
        <li><b>The Votary</b> prays with it. Prayers need no lantern, and cost 1 less in the dark or on <b>holy ground</b>: beside a lit candle, on an altar, in a relit lamp’s ring or a Hallowed Ring, or before a reliquary. New prayers come at levels 1-6, 8 and 10: turn the dark, small mercy, a blessed blade, rebuke, a hallowed ring, a still flame, the way down, a vigil against death, a lamp lit by prayer. Each school has <b>perks</b> of its own.</li>
        <li><b>Reliquaries</b> (†, from depth 4): pray one open with 4 devotion for a holy relic. A holy relic works only while you hold enough devotion, and asks less of a votary.</li>
      </ul>`,
  },
  {
    id: 'between', name: 'Between Runs',
    html: () => `
      <p>Every descent is a night. ${k(';')} opens the Chronicle.</p>
      <ul class="help-list">
        <li><b>The Chronicle</b> keeps descents, records, the fallen, a page on each monster, and the <b>Codex</b>: know every page and the Dawnstone offers <b>Set it back</b>.</li>
        <li><b>The Long Night:</b> nights, lamps, landmarks and lore turn its pages on the Night card.</li>
        <li><b>The Relit City register:</b> the Shaft shows every lamp ever relit, how often, by whom.</li>
        <li><b>The flame remembers.</b> Your lantern is lit from the last delver who died, and carries up to three memories of how it went.</li>
        <li><b>Gutterlights.</b> Where someone died, their lantern burns on a few nights: step on it for oil or heirloom, or to tend it.</li>
        <li><b>Sister Ama’s candle wall.</b> A burnt-down gutterlight gets a candle. At ${EPITAPH_AT} candles she tells of the fallen (free); at ${RITE_AT}, for ${RITE_COST} gold once a descent, your flame can carry a death you pick.</li>
        <li><b>The Lore of Ruin.</b> What you learn of the city is kept for good: ${k('c')}, then its tab. Know all but one of a district’s entries and a guarded <b>vault</b> waits there each descent.</li>
        <li><b>Walk their road:</b> from the Line of the Flame, a recent death’s seed and streets, no memories. Get past their mark to avenge them.</li>
        <li><b>The Warden remembers</b> its last three winners’ callings, and deeds: all thirteen lamps relit, the Ledger’s top title, a kept lamp. <b>Tiers.</b> On the character sheet after a win: more winners remembered, then harder, then last night’s lamps ignored; +10% score each.</li>
        <li><b>Unlocks</b> open over many descents. A calling taken to depth ${LOADOUT_DEPTH} opens a second <b>kit</b>. <b>Today’s descent</b> is the same for everyone, with no memories, fallen lanterns, vaults or tiers.</li>
      </ul>`,
  },
  {
    id: 'emberwell', name: TOWN_NAME,
    html: () => `
      <p>${TOWN_NAME} is the last lit street, and it remembers you too. Its shops buy and sell; walk into a doorway.</p>
      <ul class="help-list">
        <li><b>The Wick Ledger</b> (¶) posts three contracts each time you come home: slay a kind of monster, bring down a unique, reach a depth, relight a lamp. Hold two at once; finish one below, then come back to the board to be paid.</li>
        <li><b>Standing.</b> The Ledger counts every contract you finish, paid or not, over every night. Odalys Penn gives you a title as the count grows (${LEDGER_TITLES.map(([, t]) => t).join(', ')}), and trusts you with more: at ${LEDGER_UNLOCK.tend} she posts a fallen delver’s lantern to tend, at ${LEDGER_UNLOCK.landmark} a landmark to find in a district, at ${LEDGER_UNLOCK.avenge} a kill to avenge someone in your line. Not in today’s descent or on a walked road.</li>
        <li><b>Carried lanterns.</b> A unique that takes lanterns earns a title. While one carries yours, the Wick Ledger pays to bring it home.</li>
        <li><b>Blessings:</b> Sister Ama blesses anyone for 30-60 gold, one at a time, until you next come home.</li>
        <li><b>District stalls.</b> Once every lamp in a district has burned again, on any nights, its people keep a stall in the street, once a trip: a chalked way to your next new depth’s stairs (the Cellarways), or a trade of like for like, for a small fee. A shuttered stall counts the lamps still dark.</li>
        <li><b>Kept lamps.</b> A lamp you relight stays lit up to ${KEEP_NIGHTS} more nights; the Warden dims the deepest after a night you lose. Its ring is safe and it rides you home; top it up (${k('g')}) to count it as yours.</li>
      </ul>`,
  },
  // Group 14 (src/ui-touch.js): playing with a finger. Last, so the other tabs keep their numbers.
  {
    id: 'touch', name: 'Touch',
    html: () => `
      <p>On a phone the screen holds still: the map, two lines of the log, and the actions along the bottom (swipe them sideways for more).</p>
      <ul class="help-list">
        <li><b>Tap</b> a square to walk there, a monster to fight it, yourself to wait or take what is underfoot. <b>Hold</b> a finger on anything (a square, a monster, a panel row) to read it; the next tap puts the card away. <b>Pinch</b> the map to zoom, <b>drag</b> it to look around.</li>
        <li><b>The pad</b> over the map: tap an arrow to step or attack, hold it to run. Its middle waits (never the stairs); hold it to rest. Text and hints moves it left or turns it off.</li>
        <li><b>The bar</b> puts what you can do here first: ride the lamp line, pick up, take the stairs. <b>More</b> holds the rest: describe, the Chronicle, zoom, Sound and motion.</li>
        <li><b>Light</b>, or the lantern on the strip, opens the tray: the dial’s four notches (no time passes), Flash, Lance, Spill, Set down, Lightview, Knock.</li>
        <li><b>Throwing or zapping:</b> tap a target to see the path and any danger, then tap it again, or the verb at the front of the bar, beside Next and Cancel.</li>
        <li><b>The strip</b> shows health, oil and about how many turns it lasts; it pulses red when low. Tap health for your character.</li>
        <li><b>The panel:</b> ☰, or a swipe in from the right edge. <b>The log:</b> tap it to read all of it.</li>
        <li><b>Bigger text:</b> Text size, under Text and hints. A sheet that opens by itself ignores taps for a moment.</li>
        <li><b>On an iPhone</b> a Home Screen app keeps its own saves: Export on the title screen first, then Import there.</li>
      </ul>`,
  },
];

// Plain words of a tab (for the tests: length and spelling).
export const tabText = (tab, ctx) => tab.html(ctx).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();

const CSS = `
#sheet.help{width:min(860px,100%)}
#sheet .help-tabs{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 14px;border-bottom:1px solid var(--line)}
#sheet .help-tabs button{background:none;border:1px solid transparent;border-bottom:none;border-radius:7px 7px 0 0;padding:6px 12px;color:var(--dim);margin-bottom:-1px;min-height:38px;font-size:16px}
#sheet .help-tabs button:hover{color:var(--ink)}
#sheet .help-tabs button[aria-selected="true"]{color:var(--amber);border-color:var(--line);background:var(--panel2)}
#sheet .help-tabs button:focus-visible{outline:1px solid var(--amber)}
#sheet .help-tabs kbd{margin-right:5px;font-size:11px;opacity:.75}
#sheet .help-pane{height:min(56vh,470px);height:min(56svh,470px);overflow-y:auto;padding-right:6px;font-size:16px;line-height:1.45}
#sheet .help-pane p{margin:0 0 10px}
#sheet .help-list{margin:0 0 10px;padding-left:18px}
#sheet .help-list li{margin:0 0 6px}
#sheet .help-dial{margin:4px 0 12px;width:auto;min-width:60%}
#sheet .help-dial td.n,#sheet .help-dial th.n{text-align:right}
#sheet .help-districts{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;margin:0 0 12px}
#sheet .help-districts dt{color:var(--amber);white-space:nowrap}
#sheet .help-districts dt small{color:var(--dim);margin-left:4px}
#sheet .help-districts dd{margin:0;color:#d8d0c0}
#sheet .help-keys td:first-child{white-space:nowrap;width:1%;padding-right:14px}
#sheet .help-keys kbd{margin-right:3px}
#sheet .help-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
#sheet .help-foot .spacer{flex:1}`;

export function installHelpUi(UI, keymap) {
  UI.keyHelp ||= {};
  if (typeof document !== 'undefined' && !document.getElementById('help-css')) {
    const st = document.createElement('style');
    st.id = 'help-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const P = UI.prototype;
  // back: what Esc and the close button do (the title screen, when opened from there).
  P.showHelp = function showHelp(back, tab = this.helpTab || 'basics') {
    const done = () => (back ? back() : this.closeModal());
    // The keys as the player has them now (src/keys.js), not only the defaults.
    const ctx = { keymap: this.keymap || keymap, dirs: this.dirs || DIRS, keyHelp: UI.keyHelp, reg: this.reg };
    let cur = HELP_TABS.findIndex((t) => t.id === tab);
    if (cur < 0) cur = 0;
    this.openModal(`
      <h2>How to play</h2>
      <div class="help-tabs" role="tablist" aria-label="Help topics">${HELP_TABS.map((t, i) => `<button role="tab" id="help-tab-${t.id}" data-i="${i}" aria-controls="help-pane"><kbd>${i + 1}</kbd>${esc(t.name)}</button>`).join('')}</div>
      <div class="help-pane" id="help-pane" role="tabpanel" tabindex="0"></div>
      <div class="help-foot">
        <button class="btn main" id="h-close"><kbd>Esc</kbd> Back to the dark</button>
        <span class="spacer"></span>
        ${this.showReading ? '<button class="btn" id="h-read">Text and hints</button>' : ''}
        ${this.showSound ? '<button class="btn" id="h-sound">Sound and motion</button>' : ''}
        ${this.showKeys ? '<button class="btn" id="h-keys">Change keys</button>' : ''}
      </div>
      <p class="k" style="color:var(--dim);font-size:14px;margin-top:8px">${k('←')} ${k('→')} or the numbers switch topics.</p>`,
    (e) => {
      if (['Escape', 'Enter'].includes(e.key) || this.keymap[e.key] === 'help') { e.preventDefault(); done(); return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show((cur + (e.key === 'ArrowRight' ? 1 : -1) + HELP_TABS.length) % HELP_TABS.length, true); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= HELP_TABS.length) { e.preventDefault(); show(n - 1, true); }
    });
    const sheet = document.getElementById('sheet');
    sheet.classList.add('help');
    const show = (i, focus) => {
      cur = i; this.helpTab = HELP_TABS[i].id;
      const pane = document.getElementById('help-pane');
      pane.innerHTML = HELP_TABS[i].html(ctx);
      pane.scrollTop = 0;
      pane.setAttribute('aria-labelledby', `help-tab-${HELP_TABS[i].id}`);
      for (const b of sheet.querySelectorAll('.help-tabs button')) {
        const on = Number(b.dataset.i) === i;
        b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
        if (on && focus) b.focus({ preventScroll: true });
      }
    };
    for (const b of sheet.querySelectorAll('.help-tabs button')) b.onclick = () => show(Number(b.dataset.i));
    document.getElementById('h-close').onclick = done;
    const again = () => this.showHelp(back, HELP_TABS[cur].id);
    if (document.getElementById('h-read')) document.getElementById('h-read').onclick = () => this.showReading(again);
    if (document.getElementById('h-sound')) document.getElementById('h-sound').onclick = () => this.showSound(again);
    if (document.getElementById('h-keys')) document.getElementById('h-keys').onclick = () => this.showKeys(again);
    show(cur);
  };
}
