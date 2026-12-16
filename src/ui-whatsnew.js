// "Lanternfall has changed." A one-page card for people who played before the
// big update: ten short lines on what is new, then a guided descent or
// straight back to the title. It shows once, the first time the title screen
// comes up after the update (a flag in the meta store), and only for someone
// with descents behind them; after that the title screen has a "What's new"
// button. Installed into the UI class with one line at the bottom of src/ui.js.
//
// The lines are plain data. Each may say what it needs (`needs`: a test on the
// game's code), so a line about a system that isn't in this build is skipped and
// the next one down the list takes its place. The card shows the first ten
// that are available. A mod can push its own: WHATS_NEW.push({ id, title, text }).
import { Game, INV_MAX } from './game.js';
import { T } from './tiles.js';
import { META_KEY } from './store.js';
import { INK_ENABLED } from './data/inkdark.js';
import { LOADOUT_DEPTH } from './data/mastery.js';

// Bump this when the card says something new: everyone sees it once more.
export const WHATS_NEW_ID = 'round-10'; // Round ten (the pack, the canals and the phone), one id for the whole round, each batch adding its clauses. The pack and the fight: v throws with no launcher, in the arts line; rings and charms give their numbers, in the dial line; the pack's size, in the access line (read from INV_MAX: no clause while the pack is 18, as the round's Measure left it). Water and the Remnants: canals ask before every swim (and explore leaves bare ground across the water, and no longer dithers on a far vent's beat), in the access line; the Remnants never pen you in, in the chronicle line. The phone: drag the map to look around, in the access line. Was 'sweep-1': The sweep (revisits, the phone, playability and balance), first batch: Revisit (kept levels refill, the XP taper, hops between lit lamps), in the lamps line. The Phone layout batch added the phone layout (the HP strip, the panel as a drawer, the log sheet) to the access line. The Phone controls batch added hold to read, pinch, the move pad, the Light tray and two taps to throw to the access line. The Playability batch added steady pack letters, Esc in a fight, numbers in the log, explore past things that will not come, no rest on a vent and fast rest to the access line. The Balance batch added the stairs (a turn, and followers) to the lamps line and the school perks to the magic line. Merged with group 10 (long game III) into one card: every line of both is on it. Was 'longgame-6': Long game III (group 10), one id for the whole group, each item adding its clause: the Wick Ledger remembers you, in the chronicle line; Emberwell's district stalls, in the lamps line; the Warden's long memory (tiers), in the chronicle line; calling mastery (a second kit per calling), in the chronicle line; kept lamps (lamp vigils), in the lamps line; the Warden remembers more (deeds), in the lamps line. Not 'longgame-3': that id was carried lanterns' (group 8), and a player who last saw that card would never see this one; 'longgame-6' carries on the long game's own count. Merged after group 11's 'access-1' (players on that card see this one; the access line stays on it): was 'access-1': Sound, sight and controls (group 11), first batch: the access line (M for Sound and motion, text size everywhere, your damage stays red, the lamplighter's bubble); the card shows ten lines now. The Wickworks batch added the baffles to the districts line under the same id; the Screen batch added touch and keyboard tooltips, the edge arrows and D (describe) to the access line. The Offline batch added offline play and installing as an app (group 12) to the access line. The Controls batch added changing keys (11f) and the colour-blind fixes (11g: the trap shapes) to the access line. The Modding batch added loading a mod from a file (13b) to the access line. Was 'knowledge-5': Long game II (group 9), item 4: the Remnants, in the chronicle line. Was 'knowledge-4': item 5: the Keeper ending, in the dawn line. Was 'knowledge-3': item 3: district secrets, in the chronicle line. Was 'knowledge-2': item 2: echoes and the Codex, in the chronicle line. Was 'knowledge-1': item 1: monster pages, in the chronicle line. Was 'chapel-4': Magic and the Chapel, item 4: reliquaries and holy relics, in the magic line. Was 'chapel-3': item 3: Sister Ama's blessings, in the magic line. Was 'chapel-2': item 2: the Votary, prayers and devotion, in the magic line. Was 'chapel-1': item 1: the magic line (the Wickwright's spells), second on the card after the dial; the card shows nine lines now. Was 'longgame-5': group 8 (long game I): the Relit City register, in the lamps line; then Sister Ama's candle wall, then carried lanterns, then walk their road, then the Long Night, in the chronicle line. Was 'longgame-4', before that 'longgame-3', before that 'longgame-2', before that 'longgame-1'. Was 'variety-6': the variety sweep: two ring slots, then untried and cursed gear, then staves, in the dial line; then arms with a gift in the arts line; then stranger rings, charms and lenses in the dial line; then new potions, scrolls and wands in the dial line. Was 'variety-5', before that 'variety-4', before that 'variety-3', before that 'variety-2', before that 'variety-1'. Was 'endings-1': group 7: the Dawn Road line (carry the stone home). Group 6 was 'light-dark-4': group 6: Lightview (w), then Flash (e) and Lance (a), then lenses, in the dial line; the Inkdark in the umbral line. Group 5 was 'city-maps-4'
export const WHATS_NEW_SHOWN = 10; // nine until group 11 added the access line (two full columns of five); eight before Magic and the Chapel

const has = (name) => typeof Game.prototype[name] === 'function';

// The Dawn Road line shows once the engine has the road home: its entry point
// is game.takeDawnRoad (src/dawnroad.js, roadmap group 7). Before group 7 this
// sniffed for any method with 'dawn' or 'road' in its name, because the road's
// builder had not named it yet; now it asks for the one real name.
export const DAWN_METHOD = 'takeDawnRoad';
export const hasDawnRoad = () => typeof Game.prototype[DAWN_METHOD] === 'function';

export const WHATS_NEW = [
  { id: 'dial', title: 'Your lantern is a dial.', text: 'Shuttered, Wick, Open, Blaze (<kbd>[</kbd> <kbd>]</kbd>). Brighter shows you more, and shows you to more. Set it down (<kbd>d</kbd>) and it turns into bait. Press <kbd>w</kbd> for Lightview: the light on every tile, and how far off you can be noticed. And it is a weapon now: flash it (<kbd>e</kbd>) to dazzle everything in your light and burn the shy and shadowy things, or lance it (<kbd>a</kbd>) to light a line and mark whatever stands on it. The Glimmerglass Apothecary grinds nine lenses to fit over its glass, and you wear a ring on each hand beside your charm; some charms act on their own, like a ferryman’s token that turns one death back. Gear found below is untried until worn, and some of it is cursed. Staves zap like wands and never run out, and there are new potions, scrolls and wands to puzzle out: some better thrown than drunk, a few best never read. Rings and charms now give their numbers: what counts only hand to hand, what Wick halves.' },
  { id: 'magic', title: 'Magic burns oil, and the Chapel answers.', text: 'A new calling, the Wickwright, casts spells paid in lantern oil (<kbd>s</kbd>): darts of fire, a ward of flame, a veil of soot, fires drunk back into the lantern, a searing beam. The brighter your dial, the harder a spell lands, and the further off it is heard. A wickwright learns a new spell as they go up in level; relight 4 city lamps to unlock one. And the Chapel answers: anyone earns devotion (✝) by lighting wayside candles (¡) and city lamps and tending the fallen, and the Votary spends it on prayers that come easier in the dark: turning the dark away, small mercies, a hallowed ring, a vigil against death. Light 6 wayside candles to unlock one. And Sister Ama blesses anyone for the descent ahead, for 30 to 60 gold: one blessing at a time, until you come home. Below, sealed reliquaries (†) open to a prayer of 4 devotion and hold holy relics that work only while you keep the faith. Wickwrights and Votaries now find perks of their own when they go up a level.', needs: () => has('cast') },
  { id: 'umbral', title: 'Some of the city only exists in the dark.', text: `Shutter the lantern, knock on it (<kbd>q</kbd>) to hear the shape of things, and cross bridges your own light would unmake.${INK_ENABLED ? ' And the dark comes back for its city: linger on a level from depth 4 and its night well (◍) leaks ink. It doubles your oil burn, breeds inklings and only spreads into the dark; your lantern at Open pushes it back, and fire burns it away.' : ''}`, needs: () => T.UMBRAL_BRIDGE != null },
  { id: 'districts', title: 'Six districts, always in the same order.', text: 'Cellars, chandleries, canals, forges, a glass cathedral, roots. Each has its own streets, monsters and noises, and every depth a name from your seed. New: the Chandlers’ Ward is crooked lanes three wide, shut doors and a dry fountain; stand just inside a shop door and what hunts you must come through it, not from all sides. Its floors are greased with old tallow, and its goblins carry torches. The Wickworks is one long foundry hall, zigzagged by baffles so nothing sees down its length: its vents blast flame on a beat you can read, its kilns top up your lantern, and catwalks cross where the floor fell in. Rootward is overgrown: its root walls burn, its hanging roots hide whoever stands in them, and what you burn grows back while you are away.' },
  { id: 'chronicle', title: 'The city remembers you.', text: 'Every descent is a night (<kbd>;</kbd>). Your flame is lit from the last delver to fall and remembers how they went, and their lantern burns on where they dropped it. When it burns down, Sister Ama lights a candle for them on the Chapel wall; as the wall fills she tells their stories, and for gold lets your flame choose whose memory it carries. A unique that takes lanterns earns a title from the lamplighters, and the Wick Ledger pays whoever brings a carried lantern home. From the Line of the Flame you can walk a fallen delver’s road: their seed, the same streets, a mark where they fell. Go deeper than they did to avenge them. And some nights end with a page of the Long Night, Sister Ama’s story of how the city fell, turned by the nights, lamps, landmarks and lore your line gathers. And every kind of monster gets a page that fills in night after night: fight one, kill three, or fall to one, and its tooltip tells you more. The Chronicle keeps them all, under Monsters. And with your lantern at Open or brighter you may see an echo of the last night: step into it to watch, and it may leave you what someone hid, a warning, or a page of the city’s history for the Drowned Archive, Emberwell’s new building. Find a district’s whole chapter and the stairs on its first depth are on your map from then on. And know all but one of a district’s Lore of Ruin entries and, each descent, a guarded vault waits on one of its depths. And the Remnants: three peoples who never left. Turn your lantern down and talk; they trade for oil, and at peace they never crowd round you: one makes room if you are hemmed in. And the Wick Ledger remembers every contract you finish, paid or not: Odalys gives you a title, and trusts a regular with lanterns to tend, landmarks to find and your line to avenge. And once you have won, the character sheet offers the Warden’s long memory: tiers at which it remembers more of you, each a little harder and worth 10% more. And take a calling to depth ' + LOADOUT_DEPTH + ' and it opens a second kit: the same calling, packed another way.' },
  { id: 'lamps', title: 'Dead lamps can be lit again.', text: 'Spend your oil and your flame on the city’s old lamps, and pick the moment one catches: whatever stands in its ring reels. Every one you light leaves the Warden weaker, and Emberwell’s lamplighters write it in their register: the Shaft (<kbd>;</kbd>) shows which of the thirteen lamps have ever burned again, how often, and who lit them. And once every lamp in a district has burned again, on any nights, its people keep a stall in Emberwell’s street: a chalked way down, or a trade of like for like for a small fee. And a lamp you relight stays lit for a night or two: the lamplighters keep it, and you can top it up to keep it longer. And the Warden learns your long game too: all thirteen lamps relit, a kept lamp and the Ledger’s top title each give it more health. Levels you leave fill up again while you are away, so a trip back up makes you stronger: a lit lamp’s post carries you to any other lit lamp for a few gold. But things far beneath your level teach you little. The stairs take a turn now, and up to two things beside you that are hunting you follow you through.', needs: () => T.LAMP_DEAD != null },
  { id: 'fire', title: 'Oil barrels burn, and so does the floor.', text: 'Shove one where you want it, then let fire find it: something burning, a fireball, or the coals of a tipped brazier. Its neighbours go up a moment later, its oil burns across the floor, and dying fire leaves smoke that nothing sees through. Spill your own oil (<kbd>p</kbd>) and light it with a thrown tinderstick or flask. Hollow hounds and deep ogres will not come near a fire. Lightning runs on through water, to you too.', needs: () => T.BARREL != null && T.BRAZIER != null },
  { id: 'dawn', title: 'Carry it home.', text: 'Lift the Dawnstone and you can choose the Dawn Road: carry it back up all fifteen depths to Emberwell for a dawn win, worth double. The night is already won, so falling on the way costs nothing. Its light cannot be shuttered, every depth wakes, hollows climb the stairs after you, and only a relit lamp keeps them off. Or, with every page of the Codex, set it back for a keeper’s win, worth half again, and a new calling: the Archivist.', needs: hasDawnRoad },
  { id: 'arts', title: 'Some weapons do more than hit.', text: 'A mace or a great hammer knocks foes back: into walls, into each other, over the edge of a chasm or into the fire. A lamphook strikes two tiles off (<kbd>v</kbd>) and drags its catch a step closer. New arms set foes alight, bite with frost or dazzle them, and some armour bites back or shrugs off fire; many a piece pays for its gift with a downside. With no bow in hand, <kbd>v</kbd> throws a dagger or a stone, and your weapon stays where it is.', needs: () => has('artHit') },
  { id: 'access', title: 'Easier to see and hear.', text: 'Press <kbd>M</kbd> for Sound and motion (<kbd>m</kbd> still mutes). Text size, under Text and hints, now changes all the text: the action bar, the banner, sheets and hints too. Damage to you always shows red, with fire, frost or poison in its outline. And on a guided descent the lamplighter speaks in a bubble over their head. Hold a finger on a number, or Tab to it, for its note; a red arrow at the map’s edge points to a danger off screen; <kbd>D</kbd> says what is round you. Most keys can be changed: <b>Change keys</b> in Help. Traps each have their own shape now, not just their own colour. The site now plays offline once loaded, and many browsers can install it as an app. And <b>Mods</b> on the title screen loads a mod from a file. On a phone the screen holds still: health and oil stay pinned over the map, ☰ opens the panel, and a tap on the log shows all of it. With a finger, hold anything to read it, pinch to zoom, drag the map to look around, walk with the move pad, find every lantern art under <b>Light</b>, and tap twice to throw. And play is smoother: pack letters stay put when you use something, <kbd>Esc</kbd> asks before it leaves a fight, the log says how much each blow, shot, burn or theft of oil cost you, explore and rest no longer wait on things that will never come (explore again to go past one), you cannot rest on a bellows vent, and rest goes fast. Canals: explore and travel ask before each swim, naming its strokes and the 1 in 10 chance each costs a flask; explore no longer swims to bare ground, nor turns back and forth on a far bellows vent’s beat.' + (INV_MAX > 18 ? ` Your pack holds ${INV_MAX} things now, not 18.` : '') },
  { id: 'tells', title: 'Big blows are wound up in plain sight.', text: 'The floor about to be hit is hatched in the monster’s colour. Step out of it. Hit hard enough first and it staggers. A drake’s frost breath freezes the water it crosses, and you can walk on that for a while.', needs: () => has('tellHold') },
  // Taken when one of the above isn't in this build.
  { id: 'photic', title: 'Monsters have opinions about your light.', text: 'Moths circle it, shy things wait outside it, light-eaters drink it, and blind hounds could not care less.', needs: () => has('photicAct') },
  { id: 'water', title: 'Bellwater has flooded.', text: 'Swim the canals, slowly and shuttered; most things hunting you can’t follow. The Glass Nave lets you look, not pass.', needs: () => has('inCanal') },
  { id: 'lore', title: 'What you learn the hard way, you keep.', text: 'Tells, temperaments and tricks go into the Lore of Ruin (<kbd>c</kbd>, then <kbd>→</kbd>), from one night to the next.' },
];

// The lines the card shows in this build (pure; tested in tools/test-tools.mjs).
export function whatsNewLines(list = WHATS_NEW, n = WHATS_NEW_SHOWN) {
  const out = [];
  for (const b of list) {
    let ok = true;
    try { ok = !b.needs || !!b.needs(); } catch { ok = false; }
    if (ok) out.push(b);
    if (out.length >= n) break;
  }
  return out;
}

// Should the card come up on its own? Once per WHATS_NEW_ID, and only for
// someone who has played before (a brand-new player has nothing to compare with).
export function shouldShowWhatsNew(meta, runsPlayed) {
  if (!meta || meta.whatsNew === WHATS_NEW_ID) return false;
  return runsPlayed > 0 || !!meta.build;
}

const CSS = `
#sheet.whatsnew{width:min(720px,100%)}
#sheet.whatsnew h2{margin-bottom:2px}
#sheet.whatsnew .lede{color:var(--dim);margin:0 0 12px}
.wn-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:10px 18px}
.wn-list li{padding:9px 12px 10px 34px;position:relative;border-radius:9px;background:#ffffff07;border:1px solid #ffffff10;line-height:1.35}
.wn-list li::before{content:'¤';position:absolute;left:12px;top:8px;color:var(--amber);font:700 15px var(--glyph);opacity:.85}
.wn-list b{display:block;color:#f3ead8;margin-bottom:2px}
.wn-list span{color:#cfc8ba;font-size:15px}
@media (max-width:640px){.wn-list{grid-template-columns:1fr}}`;

export function installWhatsNewUi(UI) {
  const P = UI.prototype;

  P.showWhatsNew = function (back) {
    // Marked seen once it is dismissed, not when shown: a card replaced unread comes back next time.
    const seen = () => { if (this.meta.whatsNew !== WHATS_NEW_ID) { this.meta.whatsNew = WHATS_NEW_ID; this.persist(META_KEY, this.meta); } };
    const done = () => { seen(); (back || (() => this.showTitle()))(); };
    if (!document.getElementById('whatsnew-css')) {
      const st = document.createElement('style');
      st.id = 'whatsnew-css'; st.textContent = CSS;
      document.head.appendChild(st);
    }
    const guided = typeof this.startGuided === 'function';
    const lines = whatsNewLines();
    this.openModal(`
      <h2>Lanternfall has changed.</h2>
      <p class="lede">The city is the same city. It just pays more attention to you now.</p>
      <ul class="wn-list">${lines.map((b) => `<li><b>${b.title}</b><span>${b.text}</span></li>`).join('')}</ul>
      <div class="btns">
        <button class="btn main" id="wn-show">${guided ? 'Show me (guided descent)' : 'Show me (how to play)'}</button>
        <button class="btn" id="wn-play"><kbd>Esc</kbd> Just play</button>
      </div>`,
    (e) => { if (e.key === 'Escape') { e.preventDefault(); done(); } }, false); // clicking outside doesn't strand you on an empty screen
    document.getElementById('sheet').classList.add('whatsnew');
    this.onModalClose = null;
    document.getElementById('wn-show').onclick = () => { seen(); if (guided) this.startGuided(); else this.showHelp(() => this.showTitle()); };
    document.getElementById('wn-play').onclick = done;
  };

  const showTitle = P.showTitle;
  P.showTitle = function (...a) {
    const live = !!(this.game && !this.game.s.over);
    // The first title screen after the update: the card instead (once).
    if (!live && !this._whatsNewChecked) {
      this._whatsNewChecked = true;
      let runs = 0;
      try { runs = this.chronicle?.().records?.length || 0; } catch { runs = 0; }
      if (shouldShowWhatsNew(this.meta, runs)) { this.showWhatsNew(); return; }
      if (this.meta && this.meta.whatsNew !== WHATS_NEW_ID) { this.meta.whatsNew = WHATS_NEW_ID; this.persist(META_KEY, this.meta); }
    }
    const r = showTitle.apply(this, a);
    const btns = document.querySelector('#sheet .btns');
    if (btns && !document.getElementById('t-whatsnew')) {
      const b = document.createElement('button');
      b.className = 'btn'; b.id = 't-whatsnew'; b.textContent = 'What’s new';
      b.title = 'What changed in the big update';
      b.onclick = () => this.showWhatsNew(() => this.showTitle());
      btns.appendChild(b);
    }
    return r;
  };
}
