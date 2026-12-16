// Browser UI: input, panels, modals, saving, sound. Talks to the Game through
// its public commands and redraws after every one.
import { Game, MAX_DEPTH, INV_MAX, SAVE_VERSION, xpNeed, ATTRS, ATTR_NAMES, ATTR_BASE, ATTR_MAX, attrCost, buildCost, attrPool, recommendedAttr, validateBuild, attrEffects, applyAncestry, NAMES } from './game.js';
import { WORKS } from './data/works.js';
import { packLetters, byLetter } from './letters.js';
import { TOWN_NAME, STASH_MAX } from './data/shops.js';
import { CARRIED_TEXT } from './data/carried.js';
import { Renderer } from './render.js';
import { TILE, T, walkable } from './tiles.js';
import { idx, inside, tileAt } from './mapgen.js';
import { diceRange, blowRange } from './rng.js';
import { sectionsHtml } from './tooltip.js';
import { installLanternUi } from './ui-lantern.js';
import { AMMO_NAMES, FIRE_TEXT } from './archery.js';
import { EQUIP_SLOTS, SLOT_NAMES, slotsFor, lensFacts } from './data/lenses.js';
import { INK_WORDS } from './data/inkdark.js';

// The sweep's Playability batch: Escape and the menu (P7), explore again (P2), the drop question (P3).
const ESC_SWALLOW = 400, ESC_AGAIN = 2000; // ms
const EXPLORE_ANYWAY = 20; // steps a second x explores past things that are not hunting you
// Explore or rest refused for something further off than this many tiles: a
// second press waits a turn (UI.farHold). FAR_RX reads the refusal (game.dangerReason).
export const FAR_HOLD = 5;
export const BUMP_GUARD_MS = 600; // UI.heldBump
export const FAR_RX = /^Not with (.+) in sight \((\d+) tiles? (\S+)\)\./;
const theName = (n) => (/^the /i.test(n) ? n : `the ${n}`);
// Keys for commands (directions are handled separately).
const KEYMAP = { '.': 'wait', ' ': 'wait', Numpad5: 'wait', '5': 'wait', x: 'explore', o: 'explore', r: 'rest', z: 'zap', '>': 'stairs', '<': 'upstairs', g: 'pickup', ',': 'pickup', i: 'inv', t: 'throw', v: 'fire', f: 'lantern', c: 'char', '?': 'help', m: 'sound', '+': 'zoomin', '=': 'zoomin', '-': 'zoomout', Escape: 'menu' };
Object.assign(KEYMAP, { '[': 'dialdown', ']': 'dialup', d: 'setdown' }); // w1-lantern
Object.assign(KEYMAP, { ';': 'chronicle' }); // w1-chronicle
Object.assign(KEYMAP, { q: 'knock' }); // w2-umbral
Object.assign(KEYMAP, { p: 'spill' }); // group 4: spill lantern oil (src/surfaces.js)
Object.assign(KEYMAP, { w: 'lightview' }); // group 6: Lightview overlay, costs no turn (src/ui-lightview.js)
Object.assign(KEYMAP, { e: 'flash', a: 'lance' }); // group 6: lantern arts (src/lanternarts.js, src/ui-lanternarts.js)
Object.assign(KEYMAP, { s: 'rites', S: 'riteagain' }); // Magic and the Chapel: the Rites sheet, the last working again (src/ui-rites.js)
Object.assign(KEYMAP, { M: 'soundsheet' }); // group 11: the Sound and motion sheet (src/audio.js), next to m for mute
Object.assign(KEYMAP, { D: 'describe' }); // group 11h: describe what is round you, in the log and to a screen reader (src/describe.js)
import { installDistrictsUi } from './ui-districts.js';
import { installChronicleUi } from './ui-chronicle.js';
import { unreadableNote, descentRates, DESCENTS_LAST } from './chronicle.js';
import { walkable as canWalkRoad, walkableRoads } from './walkroad.js';
import { installUmbralUi } from './ui-umbral.js';
import { installLoreUi, mergeLog } from './ui-lore.js';
import { installWaterglassUi } from './ui-waterglass.js';
import { installLampsUi } from './ui-lamps.js';
import { installCandlesUi, candleWallHtml } from './ui-candles.js';
import { installLandmarksUi } from './ui-landmarks.js';
import { Audio as Sfx, installSoundUi } from './audio.js';
import { installHelpUi } from './ui-help.js';
import { installGuideUi } from './ui-guide.js';
import { installPaceUi } from './ui-pace.js';
import { installWhatsNewUi } from './ui-whatsnew.js';
import { installVersionUi } from './ui-version.js';
import { installCodexUi } from './ui-codex.js';
import { installSavesUi } from './ui-saves.js';
import { installLightviewUi } from './ui-lightview.js';
import { installLanternArtsUi } from './ui-lanternarts.js';
import { installRitesUi } from './ui-rites.js';
import { installHudTips } from './ui-tips.js';
import { installModsUi, moddedMark } from './ui-mods.js';
import { installTouchUi, SHEET_GUARD_MS } from './ui-touch.js';
import { installTouchControls, defaultAim } from './ui-touchctl.js';

// Every lasting key, and the one way to them (src/store.js).
import { store, SAVE_KEY, OLD_SAVE_KEY, META_KEY } from './store.js';
import { BREW_TEXT } from './data/brews.js';
import { causeName } from './data/memories.js';
import { KEEPER_TEXT } from './data/keeper.js';
import { TIER, TIER_MAX, TIER_TEXT, clampTier, cleanTier } from './data/warden-tiers.js';
import { MASTERY_TEXT } from './data/mastery.js';
import { findLoadout, kitLabel, loadoutAt, loadoutOpen, loadoutsOf, masteryOf, openLoadouts } from './mastery.js';
export { OLD_SAVE_KEY };
// How to get the newest version (README, "Offline, and as an app").
const GET_NEWEST = 'press Reload at the foot of the title screen if it offers one, or close every tab of the game and open it again';
// The title's note on a save that can't be continued: which = 'older' or
// 'newer' (than this game), kept = whether the copy under OLD_SAVE_KEY was written.
// A newer one is taken up again by the newest version's boot (restoreSetAside).
export const oldSaveNote = (which, kept) => which === 'newer'
  ? `Your last descent was saved by a newer version of Lanternfall than this one (your browser may be showing an old copy of the game) and can’t be continued here${kept ? `, so it has been set aside in this browser, not deleted. The newest version takes it up again: to get it, ${GET_NEWEST}. Or start a new one here.` : '. Start a new one.'}`
  : `Your last descent was saved by an older version of Lanternfall and can’t be continued${kept ? ', so it has been set aside in this browser, not deleted' : ''}. Start a new one: some of the city now exists only in the dark, the monsters have opinions about your light, Bellwater has flooded, and the old city lamps are waiting for oil.`;
// A Chronicle written by a newer game is left as it is (chronNewer, src/ui-chronicle.js).
export const NEWER_CHRONICLE_NOTE = `Your Chronicle was written by a newer version of Lanternfall than this one (your browser may be showing an old copy of the game), so this copy leaves it as it is: the nights you play here are not added to it. To get the newest version, ${GET_NEWEST}.`;
const setRaw = (k, v) => store.setRaw(k, v);
// Can this page keep a save at all? (Not in some sandboxed frames.)
const storageWorks = store.works();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
// "a deep ogre", "an ogre", but "the Hollow Warden", "Grubnak", "poison".
const randomName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '\u2212' + -n : '\u00b10');
const pctOf = (f) => Math.round(f * 100);
// What each attribute is for, in a few words.
const ATTR_HINT = { might: 'melee damage, throws', agility: 'accuracy, dodge', wits: 'oil, traps, wands, experience', grit: 'health, healing, poison' };
const withArticle = (n) => (/^(the|an?) /i.test(n) || /^[A-Z]/.test(n) ? n : (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n);
// Bring a box's nodes up to date in place from new HTML, where its shape (tags, in
// order, and what each control is for) is unchanged; else draw it afresh. Used for a
// side-panel block that holds focus, so the focused control stays the same element
// (putHtml). A title the HUD tips moved into data-tip and aria-description
// (src/ui-tips.js) goes back there.
const TIP_ATTRS = ['data-tip', 'aria-description', 'aria-describedby', 'data-tip-by'];
const KEY_ATTRS = ['id', 'data-item', 'data-mon', 'data-dial', 'data-lact', 'data-act'];
const sameKind = (n, m) => n.nodeName === m.nodeName && (n.nodeType !== 1 || KEY_ATTRS.every((k) => n.getAttribute(k) === m.getAttribute(k)));
function patchKids(a, b) {
  const ak = a.childNodes, bk = b.childNodes;
  if (ak.length !== bk.length || [...ak].some((n, i) => !sameKind(n, bk[i]))) { a.replaceChildren(...bk); return; }
  for (let i = 0; i < ak.length; i++) {
    const n = ak[i], m = bk[i];
    if (n.nodeType !== 1) { if (n.nodeValue !== m.nodeValue) n.nodeValue = m.nodeValue; continue; }
    for (const { name } of [...n.attributes]) if (!m.hasAttribute(name) && !TIP_ATTRS.includes(name)) n.removeAttribute(name);
    for (const { name, value } of m.attributes) {
      if (name === 'title' && n.hasAttribute('data-tip')) { n.dataset.tip = value; n.setAttribute('aria-description', value); } else if (n.getAttribute(name) !== value) n.setAttribute(name, value);
    }
    patchKids(n, m);
  }
}

// The direction keys (arrows, h j k l y u b n, numpad), and the player's own
// changes to them and to KEYMAP (group 11f): src/keys.js, the sheet src/ui-keys.js.
import { DIRS, DIR_VECS, effectiveKeymap, effectiveDirs, cleanOverrides, sheetDigit, IGNORED_KEYS } from './keys.js';
import { installKeysUi } from './ui-keys.js';
// ?cvd=deut|prot|trit: see the page as a colour-blind player would (developers only; src/cvd.js).
import { installCvd } from './cvd.js';

// After a scroll event on the log: does it follow the newest line? true at the
// end; false only when a hand scrolled it up within LOG_HAND_MS (a wheel turned
// up, a finger or the mouse on it); null leaves it as it was. The browser scrolls
// the log by itself too (rows dropped off the top, a rotation): one such event
// landing between two quick turns used to read as "scrolled up", and the log
// stopped following for good (the fun test after the sweep). A phone's log is
// never scrolled by hand (a tap opens the whole log).
export const LOG_HAND_MS = 1000;
export function logFollows(gap, phone, sinceHand) {
  if (gap < 30) return true;
  return !phone && sinceHand < LOG_HAND_MS ? false : null;
}

// Where the Throw sheet opens: the first thing made to be thrown (a flask of
// oil, a tinderstick), else a dagger, else the first thing not worn and not a
// potion you know, else fallback. def, worn, known: item -> its def, worn?, identified?
export function throwPick(list, def, worn, known, fallback = 0) {
  const at = (f) => list.findIndex((it) => !worn(it) && f(def(it), it));
  const i = [at((d) => d.kind !== 'potion' && !!d.thrown || !!d.lands), at((d) => d.id === 'dagger'), at((d, it) => !(d.kind === 'potion' && known(it)))].find((n) => n >= 0);
  return i ?? fallback;
}

// What v throws when you wield no launcher and no hook (round ten): an unworn
// dagger, else sling stones. Never a potion, flask, scroll or anything you wear,
// nor other ammunition (arrows thrown by hand are wasted). null when there is neither.
export function quickThrow(list, def, worn) {
  const at = (f) => list.find((it) => !worn(it) && f(def(it)));
  return at((d) => d.id === 'dagger') || at((d) => d.id === 'stones') || null;
}

// What renderLog must do to turn the rows it wrote last time (old) into rows:
// drop that many from the front (the log's window moved on), keep that many
// after them, and write the rest of rows after those. Pure; tools/test-touch.mjs.
export function logPatch(old, rows) {
  let best = { drop: old.length, keep: 0 };
  // The window slides by a few lines a turn; a merged repeat (×2) changes the last line only.
  for (let drop = 0; drop <= Math.min(old.length, 40); drop++) {
    let k = 0;
    while (k < rows.length && drop + k < old.length && old[drop + k] === rows[k]) k++;
    if (k > best.keep) best = { drop, keep: k };
    if (drop + k === old.length) break; // every old row after the dropped ones was kept: the best there is
  }
  return best;
}

// The pack screen's and the shop's kinds, in order: what is not in use is listed
// under these headings. A kind not named here (a mod's own) goes under Other.
export const PACK_GROUPS = [
  { name: 'Potions', kinds: ['potion'] },
  { name: 'Scrolls', kinds: ['scroll'] },
  { name: 'Wands and staves', kinds: ['wand', 'staff'] },
  { name: 'Oil and tools', kinds: ['oil', 'tool'] },
  { name: 'Ammunition', kinds: ['ammo'] },
  { name: 'Weapons', kinds: ['weapon'] },
  { name: 'Armour', kinds: ['armour'] },
  { name: 'Rings', kinds: ['ring'] },
  { name: 'Charms', kinds: ['charm'] },
  { name: 'Lenses', kinds: ['lens'] },
  { name: 'Other', kinds: [] },
];
// A choice's key (showChoice): 1-9, then a, b, c... for a tenth option on (the
// lamp posts list every lit lamp, up to 13). choiceIndex reads a key back, -1 if none.
const CHOICE_KEYS = '123456789abcdefghijklmnopqrstuvwxyz';
export const choiceKey = (i) => CHOICE_KEYS[i] ?? '';
export const choiceIndex = (key) => (typeof key === 'string' && key.length === 1 ? CHOICE_KEYS.indexOf(key.toLowerCase()) : -1);
export const packGroup = (kind) => { const i = PACK_GROUPS.findIndex((x) => x.kinds.includes(kind)); return i < 0 ? PACK_GROUPS.length - 1 : i; };

// The side panel's numbers that differ between two stats() results, each with
// whether the change is for the better (gearCompare).
export function gearRows(now, then) {
  const rows = [];
  const [a0, a1] = blowRange(now), [b0, b1] = blowRange(then);
  if (a0 !== b0 || a1 !== b1) rows.push({ label: 'damage', was: `${a0}-${a1}`, will: `${b0}-${b1}`, better: b0 + b1 > a0 + a1 || (b0 + b1 === a0 + a1 && b0 > a0) });
  const num = (label, k, f = (v) => v) => { if (now[k] !== then[k]) rows.push({ label, was: f(now[k]), will: f(then[k]), better: then[k] > now[k] }); };
  num('accuracy', 'acc');
  num('dodge', 'dodge');
  num('armour', 'ac');
  num('crit', 'crit', (v) => `${Math.round(v * 100)}%`);
  num('sight', 'light');
  return rows;
}

// One gearRows row as HTML. Better or worse shows as ▲ or ▼ as well as green or
// red (the colour-blind audit, group 11g: the two colours look alike with
// red-green colour blindness, and a tie on the damage sum is decided by colour alone).
export const gearRowHtml = (r) => `${r.label} <span class="was">${r.was}</span> → <b class="${r.better ? 'up' : 'down'}">${r.will}<span class="mk" aria-hidden="true">${r.better ? '▲' : '▼'}</span><span class="sr-only"> (${r.better ? 'better' : 'worse'})</span></b>`;

export class UI {
  // Side-panel extras: { id, order, html(game) }, shown in order under the vitals (src/ui-lantern.js).
  static sideBlocks = [];
  constructor(reg) {
    this.reg = reg;
    this.sideBlocks = UI.sideBlocks;
    this.readSettings(); // this.meta: settings only; lifetime data is in the Chronicle (src/ui-saves.js)
    this.sfx = new Sfx(this.meta.sound !== false, this.meta);
    this.r = new Renderer($('map'));
    this.r.zoom = this.meta.zoom || 26;
    this.game = null;
    this.auto = null;
    this.targeting = null;
    this.modalKey = null;
    this.actions = 0;
    this.bind();
    installCvd(); // does nothing without ?cvd= in the address
    this.soundLabel();
    this.installLegendUi();
    this.installSound();
    // Ask for the next frame first, so one frame that throws (a mod's fx, say) does
    // not stop the map redrawing for good. The first error is logged once.
    const loop = () => {
      requestAnimationFrame(loop);
      try { this.r.frame(); } catch (e) { if (!this.frameErr) { this.frameErr = true; console.error('frame', e); } }
    };
    requestAnimationFrame(loop);
  }

  boot(save) {
    // Each boot says only what it found now, not what an earlier one did.
    this.oldSave = null; this.oldSaveKept = false; this.loadFailed = false;
    if (!save) this.restoreSetAside();
    const s = save || store.get(SAVE_KEY, null);
    // A save that isn't even JSON can never load: clear it out.
    if (!save && !s && store.raw(SAVE_KEY)) { store.del(SAVE_KEY); this.loadFailed = true; }
    // Under ?nomods a descent played with mods from files waits, untouched (heldForMods).
    if (s && !s.over && !this.heldForMods(s)) {
      try {
        const g = new Game(this.reg, s);
        g.endRest(); // a save made mid-rest has the lantern shuttered for the rest
        // The stored text this window took the descent from: if another window
        // saves over it or removes it, this one stops saving (src/ui-saves.js).
        this.saveText = save ? undefined : store.raw(SAVE_KEY);
        g.msg('Welcome back. Your descent continues.', 'story');
        // The one restoreSetAside put in its place: the title's note says so too (this.oldSave).
        if (this.oldSave) g.msg(`The descent ${this.oldSave === 'newer' ? 'a newer' : 'an older'} version of Lanternfall saved here has been set aside in this browser, not deleted: this version can’t continue it.`, 'warn');
        // The descent as it stood when taken up: until it is played, this window has
        // nothing of its own to write (save(), so an untouched window that is
        // hidden or closed does not push another window off this descent). Taken
        // once boot's own after() has run (the guide may speak then), with saves
        // held until it is, so its periodic save does not write it now.
        this.booting = true;
        try { this.setGame(g); this.after(); } finally { this.booting = false; }
        this.cleanText = save ? undefined : this.playedText(g.toJSON());
        return;
      }
      catch (e) {
        console.warn('Could not load save', e);
        // Don't leave a half-loaded game behind for 'Continue' to pick up.
        this.game = null; this.r.setGame(null); this.targeting = null;
        const aside = this.oldSave; // set aside by restoreSetAside: still so
        this.loadFailed = !this.setAsideSave(s, save ? JSON.stringify(save) : store.raw(SAVE_KEY));
        if (this.loadFailed && aside) { this.oldSave = aside; this.oldSaveKept = true; }
      }
    }
    this.showTitle();
  }
  // A save from another version can't be continued: set it aside under
  // OLD_SAVE_KEY, as it was (replacing any older copy), for the title's note
  // (this.oldSave). A broken save of this version is cleared. The copy is
  // written first; only if storage is full is the original removed to make
  // room, and the copy tried again. Boot, and Undo import (src/ui-saves.js),
  // which can put such a save back. Returns whether it was of another version.
  setAsideSave(s, raw) {
    const v = s.v ?? 1;
    this.oldSave = v === SAVE_VERSION ? null : v > SAVE_VERSION ? 'newer' : 'older';
    if (!this.oldSave) raw = null;
    if (raw && !(this.oldSaveKept = setRaw(OLD_SAVE_KEY, raw))) {
      store.del(SAVE_KEY); store.del(OLD_SAVE_KEY);
      this.oldSaveKept = setRaw(OLD_SAVE_KEY, raw);
    }
    store.del(SAVE_KEY);
    return !!this.oldSave;
  }

  // A descent another version of the game set aside (an older copy, after this
  // one saved it) comes back to be continued, if this version can play it and
  // no descent it can play is stored now. One of another version stored now is
  // set aside in its place, so neither is lost (and the title's note and the log
  // say so, as setAsideSave's do); if storage has no room for the swap, both stay as they were.
  restoreSetAside() {
    const old = store.get(OLD_SAVE_KEY, null), cur = store.get(SAVE_KEY, null);
    if (!old || typeof old !== 'object' || old.over || old.v !== SAVE_VERSION) return;
    if (cur && !cur.over && (cur.v ?? 1) === SAVE_VERSION) return;
    const oldRaw = store.raw(OLD_SAVE_KEY), curRaw = store.raw(SAVE_KEY), keep = cur && !cur.over ? curRaw : null;
    store.del(SAVE_KEY); store.del(OLD_SAVE_KEY);
    if (setRaw(SAVE_KEY, oldRaw) && (!keep || setRaw(OLD_SAVE_KEY, keep))) {
      if (keep) { this.oldSave = (cur.v ?? 1) > SAVE_VERSION ? 'newer' : 'older'; this.oldSaveKept = true; }
      return;
    }
    store.del(SAVE_KEY);
    if (curRaw != null) setRaw(SAVE_KEY, curRaw);
    setRaw(OLD_SAVE_KEY, oldRaw);
  }

  // Under ?nomods a descent played with mods from files waits, untouched, for
  // them: loaded now it would lose everything they added (Game.dropUnknown),
  // and the next save would make that for good. Only a save this version can
  // play waits; one of another version is set aside by boot as ever. Read from
  // what is stored now, so an abandoned or imported-over descent no longer waits.
  heldForMods(s = store.get(SAVE_KEY, null)) {
    return !!(this.fileModsState?.off && !(this.game && !this.game.s.over) && s && !s.over && s.v === SAVE_VERSION && Array.isArray(s.fileMods) && s.fileMods.length);
  }

  setGame(g) {
    if (this.auto) this.stopAuto(false); // a loop on the old game must not outlive it
    this.game = g;
    this.r.setGame(g);
    this.r.target = null; this.r.hoverPath = null;
    this.targeting = null;
    this.srLast = null; this.logStick = true;
    this.sideHtml = null; // the side panel is drawn afresh
    this.after();
  }

  // What each key does now: the defaults with the player's changes (meta.keys) laid over them.
  get keymap() { return effectiveKeymap(KEYMAP, cleanOverrides(this.meta?.keys)); }
  get dirs() { return effectiveDirs(DIRS, cleanOverrides(this.meta?.keys)); }

  // Lifetime totals that unlock callings and ancestries.
  totals() { return this.chronicle().totals; } // src/ui-chronicle.js
  unlocked(def) { return !def.unlock || (this.totals()[def.unlock.stat] || 0) >= def.unlock.n; }
  kitUnlocked(k) { return this.unlocked(k); }
  chosenKit() { return this.lastBuild().calling; }

  // The character made last time (kept in meta), checked against what is unlocked now.
  lastBuild() {
    const reg = this.reg, b = this.meta.build || {};
    const anc = reg.ancestries.find((a) => a.id === b.ancestry && this.unlocked(a)) || reg.ancestries.find((a) => this.unlocked(a));
    const cal = reg.callings.find((c) => c.id === (b.calling || this.meta.kit) && this.unlocked(c)) || reg.callings.find((c) => this.unlocked(c));
    const v = b.attr && validateBuild(reg, { ancestry: anc?.id, calling: cal?.id, attr: b.attr });
    const attr = v && !v.errors.length ? v.base : recommendedAttr(reg, cal?.id, anc?.id);
    // Calling mastery: the kit last chosen, while it is still this calling's and open.
    const lo = cal && b.loadout && (b.calling || this.meta.kit) === cal.id && findLoadout(cal, b.loadout);
    const loadout = lo && loadoutOpen(this.chronicle(), cal, lo) ? lo.id : null;
    return { ancestry: anc?.id, calling: cal?.id, attr: { ...attr }, name: b.name || randomName(), tier: Math.min(clampTier(b.tier), this.tierOpen()), loadout };
  }
  // The Warden's long memory (src/tiers.js): the highest tier the Chronicle has opened.
  tierOpen() { const c = this.chronicle(); return cleanTier(c.wardenTier, c.totals?.wins).open; }
  // "Human Sapper", or "Human Sapper (Shover)" with an alternate kit (calling mastery).
  buildLabel(b) {
    const a = this.reg.ancestry[b.ancestry], c = this.reg.calling[b.calling];
    const lo = c ? findLoadout(c, b.loadout) : null;
    return [a?.name, c?.name && kitLabel(c.name, lo?.name)].filter(Boolean).join(' ');
  }

  // opts.walk: a death record from the Line of the Flame, to walk their road (src/walkroad.js).
  newRun(seed, build = this.lastBuild(), opts = {}) {
    this.modalReturn = null; // focus does not go back into the last descent's side panel
    this.closeModal();
    // A new descent: the title's notes about the last save are old news.
    this.oldSave = null; this.oldSaveKept = false; this.loadFailed = false;
    // The tier is remembered only from the character sheet (not today's descent, a walked road, the guided
    // sheet, nor a build that names none: 'Same seed and character again' after a walk).
    const tier = opts.walk || build.keepTier || /^daily-/.test(String(seed ?? '')) || build.tier === undefined ? clampTier(this.meta.build?.tier) : clampTier(build.tier);
    this.meta.build = { ancestry: build.ancestry, calling: build.calling, attr: { ...build.attr }, name: build.name, ...(tier ? { tier } : {}), ...(build.loadout ? { loadout: build.loadout } : {}) };
    this.meta.kit = build.calling;
    this.persist(META_KEY, this.meta);
    if (this.chronUnsaved) this.storeChronicle(); // a night that would not fit before: try again
    this.saveText = this.cleanText = undefined; // a new descent takes the save over, whatever another window left there
    const g = new Game(this.reg).newRun(seed, build, { chronicle: this.chronicle(), ...(opts.walk ? { walk: opts.walk } : {}) });
    // Which descent this is, kept in the save: another on the same seed with the same
    // name is still another descent (leaveDescent in src/ui-saves.js). Not used in play.
    g.s.runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.setGame(g);
    this.save(true);
  }

  // ---------- input ----------
  bind() {
    addEventListener('keydown', (e) => this.onKey(e));
    const map = $('map');
    map.addEventListener('pointermove', (e) => this.onHover(e));
    // A finger's hover is a hold (src/ui-touchctl.js): it reads a square, and lifting it leaves the card up.
    map.addEventListener('pointerleave', (e) => { if (e.pointerType === 'touch') return; this.r.hover = null; this.r.hoverPath = null; $('tip').hidden = true; });
    map.addEventListener('click', (e) => this.onClick(e));
    map.addEventListener('contextmenu', (e) => e.preventDefault());
    map.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 2 : -2); } }, { passive: false });
    new ResizeObserver(() => this.r.resize()).observe($('stage'));
    $('actions').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { this.sfx.ensure(); this.command(b.dataset.act); } });
    $('b-help').onclick = () => { this.stopAuto(); if (!this.overNow()) this.showHelp(); };
    $('b-menu').onclick = () => { this.stopAuto(); if (!this.overNow()) this.showTitle(); };
    $('b-sound').onclick = () => this.toggleSound();
    // With no live game behind it, a sheet closed by a click outside would leave an empty page: show the title instead.
    $('modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && this.modalClosable) { if (this.game && !this.game.s.over) this.closeModal(); else this.showTitle(); } });
    $('side').addEventListener('click', (e) => {
      if (e.target.closest('[data-item], [data-mon], #v-attrs')) { this.stopAuto(); if (this.overNow()) return; }
      const b = e.target.closest('[data-item]');
      if (b) this.showInventory('use', Number(b.dataset.item));
      const m = e.target.closest('[data-mon]');
      if (m) this.clickMonster(Number(m.dataset.mon));
      if (e.target.closest('#v-attrs')) this.showCharacter();
    });
    $('side').addEventListener('pointerover', (e) => { const m = e.target.closest('[data-mon]'); this.r.highlight = m ? Number(m.dataset.mon) : null; });
    $('side').addEventListener('pointerleave', () => { this.r.highlight = null; });
    // Whether the log is scrolled to its newest line, kept as you scroll it, so
    // renderLog need not measure the log (a forced layout) on every turn. Only a
    // hand scrolls it up: a scroll event also comes from the browser itself (rows
    // dropped off the top, a rotation), and one landing between two quick turns
    // once read as "scrolled up" and the log stopped following for good. A phone's
    // log cannot be scrolled by hand at all (a tap opens the whole log).
    const log = $('log');
    let hand = 0;
    const up = (e) => { if (!(e.deltaY > 0)) hand = Date.now(); }; // a wheel turned up, or a hand on the scrollbar
    for (const ev of ['wheel', 'pointerdown']) log.addEventListener(ev, up, { passive: true });
    log.addEventListener('scroll', () => {
      const f = logFollows(log.scrollHeight - log.scrollTop - log.clientHeight, this.phone, Date.now() - hand);
      if (f != null) this.logAtBottom = f;
    }, { passive: true });
    // The log's own size changing (a phone turned back upright: two lines again)
    // scrolls nothing by itself: keep the newest line in view if it was following.
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (this.logAtBottom !== false) log.scrollTop = 1e9; }).observe(log);
    const persist = () => { this.save(true); if (this.chronUnsaved) this.storeChronicle(); }; // and a night that would not fit before
    addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
    // Another window of the game wrote the settings, Chronicle or save (src/ui-saves.js);
    // a page back from the browser's cache may have missed those events.
    addEventListener('storage', (e) => this.onStorage(e.key, e.key === null)); // a null key: storage was cleared
    addEventListener('pageshow', (e) => { if (e.persisted) this.onStorage(null); });
  }

  onKey(e) {
    // The key being handled, for closeModal and endTarget: only an Esc that closes a
    // sheet or an aim makes the next Esc one too many (escapeOk).
    this.keyDown = e.key;
    queueMicrotask(() => { this.keyDown = null; });
    // In a text field only Enter and Esc reach the sheet; a slider (the volumes) has no
    // use for letters, so the keys for sound (m) and the Sound and motion sheet (M),
    // whichever keys they are now, still mute and close the sheet there.
    // Tab stays inside an open dialog, from a text field too.
    if (e.key === 'Tab' && this.modalKey) { this.trapTab(e); return; }
    if (e.target.tagName === 'INPUT') {
      const act = this.keymap[e.key];
      const pass = e.key === 'Enter' || e.key === 'Escape' || (e.target.type === 'range' && (act === 'sound' || act === 'soundsheet'));
      // A key that closed the sheet must not also press the control focus went back to.
      if (pass && this.modalKey) { this.modalKey(e); if (!this.modalKey) e.preventDefault(); }
      return;
    }
    this.sfx.ensure();
    if (this.modalKey) {
      // Enter or space on a focused button presses that button (and nothing else).
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('#sheet button')) return;
      this.modalKey(e);
      if (!this.modalKey) e.preventDefault();
      return;
    }
    // Any key stops automatic movement. A held-down key's repeats don't, so
    // holding x doesn't start and stop exploring over and over.
    if (this.auto) { e.preventDefault(); if (!e.repeat) this.stopAuto(); return; }
    const g = this.game; if (!g || g.s.over) return;
    if (this.targeting) { this.targetKey(e); return; }
    // Another key on the map since a sheet or aim closed: an Esc after it is a fresh press, not one too many.
    if (e.key !== 'Escape' && !IGNORED_KEYS.includes(e.key)) this.closedAt = 0;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Numpad keys go by position (so they work with NumLock on or off); letters by
    // character, and Shift and a moving letter runs (its upper case finds it).
    const dirs = this.dirs, keymap = this.keymap;
    const dir = dirs[e.code?.startsWith('Numpad') ? e.code : e.key] || (e.key in keymap ? null : dirs[e.key.toLowerCase?.()]);
    if (dir) {
      e.preventDefault();
      if (e.shiftKey) this.run(dir);
      else if (!this.heldBump(dir, e.repeat)) this.do(() => g.move(dir[0], dir[1]));
      return;
    }
    const act = keymap[e.code === 'Numpad5' ? 'Numpad5' : e.key];
    // A held key repeats only waiting and zooming.
    if (e.repeat && !['wait', 'zoomin', 'zoomout'].includes(act)) return;
    if (act === 'menu' && !this.escapeOk()) { e.preventDefault(); return; }
    if (act) { e.preventDefault(); this.command(act); }
  }

  command(act) {
    const g = this.game; if (!g) return;
    if (this.auto) this.stopAuto();
    // Doing something else puts away a wand or throw you were aiming.
    if (this.targeting && !['help', 'sound', 'soundsheet', 'describe', 'zoomin', 'zoomout', 'menu', 'char', 'lightview'].includes(act)) this.endTarget();
    if (g.s.over && !['help', 'sound', 'soundsheet', 'describe', 'menu', 'char', 'lightview'].includes(act)) return;
    if (g.s.over && ['help', 'soundsheet', 'menu', 'char'].includes(act) && this.overNow()) return;
    switch (act) {
      case 'wait': this.do(() => g.wait()); break;
      case 'explore': this.explore(); break;
      case 'rest': {
        const p = g.player;
        if (p.hp >= p.maxHp && !p.status.poison) { g.msg('You are already rested.', 'dim'); this.after(); break; }
        let waited = this.waitHeld('rest'); // its words ("You wait a turn") on the first step only
        this.runAuto(() => { const r = this.farHold(g.restStep(), 'rest', waited); waited = false; return r; }, 'Resting', () => g.endRest(), ['poison', 'burning']);
        break;
      }
      case 'stairs': this.goStairs(); break;
      case 'upstairs': this.goUpstairs(); break;
      case 'pickup': this.do(() => g.pickup()); break;
      case 'lamp': this.do(() => (g.lampInteract ? g.lampInteract(false, g.player.x, g.player.y) : g.pickup())); break; // the lamp panel's buttons: never the things at your feet
      case 'inv': this.showInventory('use'); break;
      case 'throw': this.showInventory('throw'); break;
      case 'zap': this.showInventory('zap'); break;
      case 'fire': this.startFire(); break;
      case 'lantern': if (g.player.lantern) this.do(() => g.lanternKey()); else { g.toggleShutter(); this.after(); } break;
      case 'dialdown': g.dialDown(); this.after(); break;
      case 'dialup': g.dialUp(); this.after(); break;
      case 'setdown': this.do(() => g.lanternKey()); break;
      case 'spill': g.spillOil(); this.after(); break; // takes a turn; a refusal costs none (src/surfaces.js)
      case 'char': this.showCharacter(); break;
      case 'chronicle': this.showChronicle(); break;
      case 'knock': this.do(() => g.knock()); break; // w2-umbral
      case 'lightview': this.toggleLightview(); break; // no turn passes (src/ui-lightview.js)
      case 'flash': this.doFlash(); break; // takes a turn; a refusal costs none (src/ui-lanternarts.js)
      case 'lance': this.startLance(); break; // aim, then a turn
      case 'rites': this.showRites(); break; // Magic and the Chapel (src/ui-rites.js)
      case 'riteagain': this.castAgain(); break;
      case 'help': this.showHelp(); break;
      case 'sound': this.toggleSound(); break;
      case 'soundsheet': this.showSound?.(() => this.closeModal()); break; // no turn passes
      case 'describe': g.msg(g.describeSurroundings(), 'info'); this.after(); break; // no turn passes (src/describe.js)
      case 'zoomin': this.zoomBy(2); break;
      case 'zoomout': this.zoomBy(-2); break;
      case 'menu': if (this.targeting) this.endTarget(); else this.showTitle(); break;
    }
  }

  zoomBy(d) { this.setZoom(this.r.zoom + d); }
  // One way to set the zoom (keys, Ctrl+wheel, a pinch: src/ui-touchctl.js). chosen:
  // keep it, and mark it chosen (a phone you never zoomed on starts closer).
  setZoom(z, chosen = true) {
    this.r.zoom = Math.max(14, Math.min(44, Math.round(z / 2) * 2));
    if (chosen) { this.meta.zoom = this.r.zoom; this.meta.zoomChosen = true; this.persist(META_KEY, this.meta); }
    // The cells move under the pointer: drop the hover until the pointer moves again.
    this.r.hover = null; this.r.hoverPath = null; const tip = typeof document !== 'undefined' && $('tip'); if (tip) tip.hidden = true;
  }

  soundLabel() {
    const b = $('b-sound');
    b.textContent = this.sfx.on ? 'Sound on' : 'Sound off';
    b.setAttribute('aria-pressed', String(this.sfx.on));
  }

  toggleSound() {
    this.sfx.on = !this.sfx.on;
    this.meta.sound = this.sfx.on; this.persist(META_KEY, this.meta);
    this.soundLabel();
    if (this.sfx.on) this.sfx.play('pickup');
  }

  do(fn) { fn(); this.after(); }

  // Auto-explore. A second x at the spot where it was just refused for things
  // that are not hunting you explores on for EXPLORE_ANYWAY steps (only a hunter
  // stops it then: game.braveLeft, Playability P2).
  explore() {
    const g = this.game, here = () => `${g.s.depth}:${g.player.x},${g.player.y}:${g.s.turn}`;
    if (this.exploreRefused && this.exploreRefused === here()) {
      g.braveLeft = EXPLORE_ANYWAY;
      g.msg('You go on exploring, an eye on it.', 'dim');
    }
    this.exploreRefused = null;
    let waited = this.waitHeld('explore'); // its words ("You wait a turn") on the first step only
    this.runAuto(() => {
      const r = this.farHold(g.exploreStep(), 'explore', waited);
      waited = false;
      if (typeof r === 'string' && / Explore again to go on anyway\.$/.test(r)) this.exploreRefused = here();
      return r;
    }, 'Exploring', () => { g.braveLeft = 0; });
  }

  // A peaceful one your light warned off (the Remnants: "Move into them again to
  // attack"): the bump that would attack must be a fresh press, not a held key's
  // repeat, a run, or a second press within BUMP_GUARD_MS of the warning. A key
  // pressed twice while walking killed a whole boat of punt-folk (the fun test
  // after the sweep). true: the bump is swallowed.
  heldBump(dir, repeat = false) {
    const g = this.game, w = g?.s.parleyWarn;
    if (w == null) return false;
    const m = g.monsterAt(g.player.x + dir[0], g.player.y + dir[1]);
    return !!m && m.id === w && (repeat || Date.now() - (this.warnAt || 0) < BUMP_GUARD_MS);
  }

  // Explore and rest refused for something well off (more than FAR_HOLD tiles)
  // spend no turn, so pressing again changed nothing while a shambler crawled
  // over from 11 tiles (the fun test after the sweep: explore looked broken).
  // The refusal says so, and pressing again on the same turn and spot waits a
  // turn, watching it, then tries again. r: what the step returned.
  farHold(r, act, waited = false) {
    const g = this.game, m = typeof r === 'string' && !/ anyway\.$/.test(r) ? FAR_RX.exec(r) : null;
    if (!m || Number(m[2]) <= FAR_HOLD) return r;
    this.holdAt = `${act}:${g.s.depth}:${g.player.x},${g.player.y}:${g.s.turn}`;
    const again = `${act === 'rest' ? 'Rest' : 'Explore'} again to wait a turn.`;
    return waited ? `You wait a turn. ${m[1][0].toUpperCase()}${m[1].slice(1)} ${/ and \d+ more$/.test(m[1]) ? 'are' : 'is'} still in sight (${m[2]} tile${m[2] === '1' ? '' : 's'} ${m[3]}). ${again}` : `${r} ${again}`;
  }
  // The press after farHold's refusal: wait a turn first (true when it did).
  waitHeld(act) {
    const g = this.game, at = this.holdAt;
    this.holdAt = null;
    if (!g || at !== `${act}:${g.s.depth}:${g.player.x},${g.player.y}:${g.s.turn}`) return false;
    g.wait();
    return true;
  }

  goStairs() {
    const g = this.game, p = g.player, lv = g.level;
    if (g.umbralStairHere?.()) { g.takeUmbralStair(); this.after(); return; } // w2-umbral: the lightless stair
    if (tileAt(lv, p.x, p.y) === T.STAIRS) { g.descend(); this.after(); return; }
    if (!lv.stairs || !lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)]) {
      g.msg(lv.stairs ? 'You haven’t found the stairs down yet.' : 'There is no way further down. The Dawnstone is here somewhere.', 'dim');
      this.after(); return;
    }
    const { x, y } = lv.stairs;
    this.runAuto(() => { g.autoDescend = true; const r = g.travelStep(x, y); g.autoDescend = false; if (r === 'arrived') { g.descend(); return 'done'; } return r; }, 'Heading for the stairs');
  }

  // '<': climb, or walk to the stairs up (every depth has them where you arrived).
  goUpstairs() {
    const g = this.game, p = g.player, lv = g.level;
    if (tileAt(lv, p.x, p.y) === T.UPSTAIRS) { g.ascend(); this.after(); return; }
    if (g.s.depth === 0) { g.msg(`This is as high as anyone goes. Above ${TOWN_NAME} there is only rock.`, 'dim'); this.after(); return; }
    const up = lv.start;
    if (!up || tileAt(lv, up.x, up.y) !== T.UPSTAIRS) { g.msg('There is no way up from here.', 'dim'); this.after(); return; }
    this.runAuto(() => { const r = g.travelStep(up.x, up.y); if (r === 'arrived') { g.ascend(); return 'done'; } return r; }, 'Heading for the stairs up');
  }

  run(dir) {
    const g = this.game;
    const open = () => { const p = g.player; let n = 0; for (const [dx, dy] of Object.values(DIR_VECS)) if (g.walkableAt(p.x + dx, p.y + dy)) n++; return n; };
    let first = true, shape = open(), steps = 0;
    this.runAuto(() => {
      const p = g.player, nx = p.x + dir[0], ny = p.y + dir[1];
      // Stop for an awake monster you can actually see (not ones a potion of clarity lets you sense).
      if (!first && g.threats().some((m) => g.vis[idx(g.level, m.x, m.y)])) return 'stop';
      if (!g.walkableAt(nx, ny) || g.monsterAt(nx, ny) || tileAt(g.level, nx, ny) === T.DOOR) return first && !this.heldBump(dir, true) ? (g.move(dir[0], dir[1]), 'stop') : 'stop';
      g.move(dir[0], dir[1]);
      if (++steps > 60) return 'stop';
      const now = open();
      if (!first && now !== shape) return 'stop';
      if (g.itemsAt(p.x, p.y).length || [T.STAIRS, T.UPSTAIRS, T.SHOP].includes(tileAt(g.level, p.x, p.y))) return 'stop';
      first = false; shape = now;
      return null;
    }, null);
  }

  // Repeats a step function until it returns a value, or something happens.
  // `ignore` lists interrupts that don't stop it: poison ticking away doesn't
  // stop you exploring, and neither poison nor flames stop a rest.
  runAuto(step, label, onEnd, ignore = ['poison']) {
    const g = this.game;
    if (this.auto) this.stopAuto(false); // one loop at a time
    const me = this.auto = { label, onEnd };
    if (label) this.banner(`${label}... press any key to stop`);
    const tick = () => {
      if (this.auto !== me) return;
      g.interrupt = null;
      g.blockAt = null;
      const said = g.msgCount;
      const r = step();
      if (r === 'blocked' && g.msgCount === said) g.msg(this.blockedLine(), 'dim'); // never a silent stop (P8)
      this.after();
      if (r !== null || (g.interrupt && !ignore.includes(g.interrupt)) || g.s.over || g.s.pendingPerks || g.s.pendingChoice?.kind === 'dawnstone') {
        if (typeof r === 'string' && !['arrived', 'rested', 'over', 'blocked', 'done', 'stop'].includes(r)) { g.msg(r, g.blocker && r === g.lastBlock ? 'warn' : 'info'); }
        if (r === 'rested') g.msg('You feel rested.', 'good');
        this.stopAuto();
        return;
      }
      me.timer = setTimeout(tick, this.autoDelay ? this.autoDelay() : this.r.reduced ? 10 : 45); // pace: src/ui-pace.js
    };
    tick();
  }

  // Why a walk stopped when nothing else said: what stands on the next square.
  blockedLine() {
    const g = this.game, at = g.blockAt;
    const m = at && g.monsterAt(at[0], at[1]);
    if (m && g.canSee(m)) return `${g.name(m, true)} is in the way.`;
    return 'Something is in the way.';
  }

  // redraw = false: the caller draws next (a new loop, a new game), so nothing in after() starts one here.
  stopAuto(redraw = true) {
    if (!this.auto) return;
    clearTimeout(this.auto.timer);
    const end = this.auto.onEnd;
    this.auto = null;
    if (end) end();
    this.banner(null);
    if (redraw) this.after();
  }

  banner(text) { const b = $('banner'); b.hidden = !text; if (text) b.textContent = text; }
  // Read a line out to screen readers (the live region #sr-log, outside #app so a sheet does not silence it).
  say(text) { const el = $('sr-log'); if (el && text) el.textContent = text; }

  // ---------- mouse ----------
  cellFromEvent(e) {
    const rect = $('map').getBoundingClientRect();
    return this.r.cellAt(e.clientX - rect.left, e.clientY - rect.top);
  }

  onHover(e) {
    const g = this.game; if (!g || !g.level || e.pointerType === 'touch') return;
    this.pointer = { clientX: e.clientX, clientY: e.clientY, px: g.player.x, py: g.player.y };
    const c = this.cellFromEvent(e); if (!c) return;
    const same = this.r.hover && this.r.hover.x === c.x && this.r.hover.y === c.y;
    this.r.hover = c;
    if (this.targeting) { this.setTarget(c.x, c.y); }
    else if (!same) {
      const lv = g.level;
      const ok = inside(lv, c.x, c.y) && lv.seen[idx(lv, c.x, c.y)] && g.walkableAt(c.x, c.y) && !(c.x === g.player.x && c.y === g.player.y);
      const path = ok ? g.pathTo((x, y) => x === c.x && y === c.y) : null;
      this.r.hoverPath = path && path.length > 1 && path.length < 80 ? path.slice(0, -1) : null;
    }
    this.tooltip(c, e);
  }

  onClick(e) {
    const g = this.game; if (!g || g.s.over || this.modalKey) return;
    this.sfx.ensure();
    if (this.auto) { this.stopAuto(); return; }
    const c = this.cellFromEvent(e); if (!c) return;
    // A finger aims with the first tap and lets fly with a second on the same square (src/ui-touchctl.js).
    if (this.targeting) { if (this.tapAim?.(c)) return; this.setTarget(c.x, c.y); this.fire(); return; }
    const p = g.player, lv = g.level;
    if (c.x === p.x && c.y === p.y) {
      if (g.itemsAt(p.x, p.y).length) this.do(() => g.pickup());
      else if (tileAt(lv, p.x, p.y) === T.STAIRS) this.command('stairs');
      else if (tileAt(lv, p.x, p.y) === T.UPSTAIRS) this.command('upstairs');
      else if (tileAt(lv, p.x, p.y) === T.SHOP) { g.interact(); this.after(); }
      else if (tileAt(lv, p.x, p.y) === T.ALTAR) this.do(() => g.pickup());
      else this.do(() => g.wait());
      return;
    }
    const m = g.monsterAt(c.x, c.y);
    if (m && g.canSee(m) && !m.disguised) { this.clickMonster(m.id); return; } // a disguise is walked to as the item it passes for
    if (cheb(c.x, c.y, p.x, p.y) === 1) { if (!this.heldBump([c.x - p.x, c.y - p.y])) this.do(() => g.move(c.x - p.x, c.y - p.y)); return; }
    if (!inside(lv, c.x, c.y) || !lv.seen[idx(lv, c.x, c.y)]) return;
    this.runAuto(() => g.travelStep(c.x, c.y), 'Travelling');
  }

  // After an action: keep the tooltip up to date (a monster's health, say). Once
  // you have moved, the map has scrolled under the pointer, so hide it until the
  // pointer moves again.
  refreshHover() {
    const g = this.game, c = this.r.hover, at = this.pointer;
    if (!c || !at || this.modalKey) return;
    // Checked before the hidden tip, so the outline over an unseen cell does not ride along with the map.
    if (at.px !== g.player.x || at.py !== g.player.y) {
      $('tip').hidden = true; this.r.hover = null; this.r.hoverPath = null;
      return;
    }
    if ($('tip').hidden) return;
    this.tooltip(c, at);
  }

  clickMonster(id) {
    const g = this.game, p = g.player;
    const m = g.s.monsters.find((q) => q.id === id); if (!m) return;
    if (this.targeting) { this.setTarget(m.x, m.y); return; }
    if (cheb(m.x, m.y, p.x, p.y) === 1) { if (!this.heldBump([m.x - p.x, m.y - p.y])) this.do(() => g.move(m.x - p.x, m.y - p.y)); return; }
    this.runAuto(() => {
      if (m.hp <= 0) return 'done';
      if (cheb(m.x, m.y, p.x, p.y) === 1) { g.move(m.x - p.x, m.y - p.y); return 'done'; }
      const path = g.pathTo((x, y) => cheb(x, y, m.x, m.y) === 1);
      if (!path) return 'You can’t reach it.';
      g.stepAlong(path);
      return null;
    }, null);
  }

  tooltip(c, e) {
    const g = this.game, lv = g.level, tip = $('tip');
    if (!inside(lv, c.x, c.y) || !lv.seen[idx(lv, c.x, c.y)]) { tip.hidden = true; return; }
    const i = idx(lv, c.x, c.y), vis = g.vis[i];
    let html = '';
    const m = g.monsterAt(c.x, c.y);
    if (c.x === g.player.x && c.y === g.player.y) {
      const st = g.stats();
      html = `<h4><span class="g" style="color:#fff1d6">@</span> You</h4><p>${g.player.hp} of ${g.player.maxHp} health. Your lantern lights ${st.light > 2 ? st.light + ' tiles' : 'almost nothing'}.</p>`;
    } else if (m && g.canSee(m) && !m.disguised) {
      const d = g.describeMonster(m);
      html = `<h4><span class="g" style="color:${d.colour}">${esc(d.glyph)}</span> ${esc(d.name)}</h4>
        <p class="k">${esc(d.stateLong || d.state)} · ${d.hp}/${d.maxHp} health · hits ${d.dmg} · armour ${d.armour}</p>
        ${d.traits.length ? `<p class="k">${esc(d.traits.join(', '))}</p>` : ''}
        ${d.habits ? `<p class="k">${d.photicIcon ? `<span title="${esc(d.photicLabel)}" style="color:${d.photicColour};font:800 15px var(--glyph);margin-right:5px">${esc(d.photicIcon)}</span>` : ''}${esc(d.habits)}</p>` : ''}
        ${sectionsHtml(d, esc)}<p>${esc(d.desc)}</p><p class="k">Your chance to hit: ${d.hit}%</p>`;
    }
    const items = g.itemsAt(c.x, c.y).filter((it) => vis || it.seen);
    for (const q of g.guisesShown?.() || []) if (q.x === c.x && q.y === c.y) items.unshift(q.it || { look: q.look }); // a mimic's disguise: the item it passes for (or the fixed look)
    if (!html && items.length) {
      html = items.map((it) => {
        if (it.look) { const d = it.look; return `<h4><span class="g" style="color:${d.colour}">${esc(d.glyph)}</span> ${esc(d.name)}</h4>`; }
        const d = g.idef(it);
        const art = d.art && g.artText?.(d); // a weapon's art (src/arts.js)
        const notes = d.kind === 'staff' ? g.staffFacts(it) : g.gearNotes?.(it); // a staff's charges (src/staves.js); an affix, a downside, untried (src/curses.js)
        return `<h4><span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span> ${esc(g.itemName(it))}</h4><p>${esc(g.isKnown(it) ? d.desc : 'You don’t know what this does yet.')}</p>${art ? `<p class="k">${esc(art)}</p>` : ''}${notes ? `<p class="k">${esc(notes)}</p>` : ''}`;
      }).join('');
    }
    const shop = !html && lv.tiles[i] === T.SHOP && g.shopDef((lv.shops || []).find((q) => q.x === c.x && q.y === c.y)?.id);
    // Long game III: a district stall's wall says whose it is, or what opens it (src/stalls.js).
    const stall = !html && (shop ? shop.stall : lv.tiles[i] === T.HOUSE) && g.stallTip?.(c.x, c.y); // its doorway too
    if (stall) {
      html = `<h4><span class="g" style="color:${stall.colour || '#ffb860'}">${esc(stall.glyph || '+')}</span> ${esc(stall.name)}</h4>
        ${stall.keeper ? `<p class="k">Kept by ${esc(stall.keeper)}</p>` : ''}<p>${esc(stall.text)}</p>`;
    } else if (shop) {
      html = `<h4><span class="g" style="color:${shop.colour}">${esc(shop.glyph)}</span> ${esc(shop.name)}</h4>
        ${shop.keeper ? `<p class="k">Kept by ${esc(shop.keeper)}</p>` : ''}<p>${esc(shop.stash ? 'Your room, and the chest where you can leave things between trips. Step in to open it.' : shop.board ? 'The bounty board. Step into the doorway to read the contracts posted this trip.' : shop.codex ? 'Pages of the city’s history, found below. Step into the doorway to read the Codex.' : 'Step into the doorway to trade.')}</p>`;
    } else if (!html) {
      const t = g.tileLook?.(c.x, c.y) || TILE[lv.tiles[i]]; // w2-umbral: unfound umbral ground looks like what is under it
      const lit = lv.lit[i] && lv.tiles[i] !== T.WALL ? (lv.warm ? '<p class="k">Lit by the town’s lamps.</p>' : '<p class="k">Lit by glowing moss.</p>') : '';
      const kept = g.keptLook?.(c.x, c.y); // a kept lamp (src/kept.js): how many nights the lamplighters keep it
      html = `<h4>${esc(t.name[0].toUpperCase() + t.name.slice(1))}</h4><p>${esc(t.desc)}</p>${kept ? `<p class="k">${esc(kept)}</p>` : ''}${lit}${vis ? '' : '<p class="k">Remembered, not currently seen.</p>'}`;
    }
    // Oil, grease, fire or smoke on this cell (src/surfaces.js), whatever else is here.
    const sl = vis && g.surfaceLook?.(c.x, c.y);
    if (sl) html += `<p class="k"><span class="g" style="color:${sl.colour}">${esc(sl.glyph)}</span> <b>${esc(sl.name[0].toUpperCase() + sl.name.slice(1))}.</b> ${esc(sl.desc)}${sl.turns && !sl.lasting && sl.kind !== 'oil' ? ` ${sl.kind === 'fire' ? 'It burns' : 'It clears in'} ${sl.turns} more turn${sl.turns === 1 ? '' : 's'}.` : ''}</p>`;
    // Ink and night wells (src/inkdark.js): seen or remembered, the ink is on the map.
    const kl = lv.seen[i] && g.inkLook?.(c.x, c.y);
    if (kl?.ink) html += `<p class="k"><b>Ink:</b> ${esc(INK_WORDS.tile.replace(/^Ink:\s*/, ''))}</p>`;
    if (kl?.well) html += `<p class="k">${kl.leakIn > 0 ? `<b>It starts to leak in ${kl.leakIn} turn${kl.leakIn === 1 ? '' : 's'}.</b>` : '<b>It is leaking.</b>'} Ink spreads from it into dark floor.</p>`;
    // Ice (src/ice.js): what is under it, and how long it will hold.
    const il = vis && g.iceLook?.(c.x, c.y);
    if (il) html += `<p class="k"><b>${il.thin ? 'Thin ice' : 'Frozen'} over ${esc(il.under)}.</b> ${il.turns <= 1 ? 'It gives way next turn.' : `It thaws in ${il.turns} turns.`}${il.canal ? (il.thin ? ' Anyone on it then goes into the water.' : ' Things that cannot swim can cross it until then.') : ''} Fire melts it at once.</p>`;
    // A Wickworks bellows vent (src/works.js): its beat, and when it next blasts.
    const vl = vis && g.ventLook?.(c.x, c.y);
    if (vl) html += `<p class="k"><b>${vl.due === 1 ? 'Blasts after your next move.' : `Blasts in ${vl.due} turns.`}</b> This line of vents blasts every ${vl.period} turns; it glows for the last ${WORKS.warn} turns before it does.</p>`;
    html += this.tellTip?.(c) || ''; // a telegraphed blow here (src/ui-lore.js)
    tip.innerHTML = html;
    tip.hidden = false;
    // Beside the pointer, flipped to the other side near the stage's right or bottom edge.
    const st = $('stage').getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX - st.left + 16, y = e.clientY - st.top + 16;
    if (x + w > st.width - 4) x = e.clientX - st.left - w - 12;
    if (y + h > st.height - 4) y = e.clientY - st.top - h - 10;
    tip.style.left = Math.max(4, Math.min(x, st.width - w - 4)) + 'px';
    tip.style.top = Math.max(4, Math.min(y, st.height - h - 4)) + 'px';
  }

  // ---------- throwing and zapping: one targeting mode ----------
  startThrow(itemId) { this.startTarget(itemId, 'throw'); }
  // Shoot the wielded launcher (v): aims with the ammunition it will use.
  startFire() {
    const g = this.game;
    const w = g.launcher();
    // A hooked weapon (the lamphook) reaches two tiles with v instead (src/arts.js).
    if (!w && g.hookReach?.()) { this.startTarget(g.equipped('weapon').id, 'hook'); return; }
    // Round ten: with no launcher, v throws a dagger or sling stones by hand; your weapon stays put.
    if (!w) {
      const it = quickThrow(g.player.inv, (x) => g.idef(x), (x) => g.isEquipped(x));
      if (it) { this.startTarget(it.id, 'throw'); if (this.targeting) this.targeting.via = 'fire'; return; }
      g.msg(FIRE_TEXT.none, 'dim'); this.after(); return;
    }
    const ammo = g.ammoFor(w)[0];
    if (!ammo) { g.msg(g.nothingToShoot(w), 'dim'); this.after(); return; }
    this.startTarget(ammo.id, 'fire');
  }
  startZap(itemId) { this.startTarget(itemId, 'zap'); }

  startTarget(itemId, mode) {
    const g = this.game, p = g.player;
    const it = p.inv.find((x) => x.id === itemId); if (!it) return;
    const d = g.idef(it), kind = d.kind;
    if (mode === 'zap' && g.isKnown(it) && !(it.charges > 0)) { g.msg(kind === 'staff' ? g.staffEmptyText(it) : `Your ${g.itemName(it, false)} is out of charges.`, 'dim'); this.after(); return; }
    const reach = mode === 'zap' ? d.range ?? 8 : mode === 'fire' ? g.shotRange() : mode === 'hook' ? g.hookReach() : g.throwRange();
    const list = g.visibleMonsters().filter((m) => cheb(m.x, m.y, p.x, p.y) <= reach && !m.disguised && !g.harmless(m) && (mode !== 'hook' || !!g.hookPath(m.x, m.y, true).target));
    // A throw goes first at something it can reach: a flask aimed past a sleeper
    // in the line burst on the sleeper (the fun test after the sweep).
    const blocked = new Map(list.map((m) => { const path = mode === 'throw' ? g.throwPath(m.x, m.y, true) : null, e = path?.[path.length - 1]; return [m, path ? +!(e && e[0] === m.x && e[1] === m.y) : 0]; }));
    list.sort((a, b) => (blocked.get(a) - blocked.get(b)) || (a.asleep - b.asleep) || cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
    const shape = mode === 'zap' ? g.zapShape(it) : null;
    this.targeting = { mode, itemId, shape, list, i: 0, radius: mode === 'throw' && (kind === 'potion' || kind === 'oil' || d.aoe) ? d.aoe || 1 : 0 };
    const verb = mode === 'zap' ? 'Zap' : mode === 'fire' ? 'Shoot' : mode === 'hook' ? 'Hook' : 'Throw';
    this.targeting.label = `${verb} ${mode === 'fire' || mode === 'hook' ? `${mode === 'hook' ? 'with ' : ''}your ${g.itemName(it)}` : g.itemName({ ...it, qty: 1 })}: aim with mouse or arrows, Tab cycles targets, Enter ${verb.toLowerCase()}s, Esc cancels`;
    if (mode === 'hook' && !list.length) this.targeting.label = `Hook with your ${g.itemName(it)}: nothing in reach. It reaches ${g.hookReach()} tiles, over open ground. Esc cancels`;
    // With nothing in reach: reach squares off the way you last stepped, or the clearest way (never the square beside you).
    const first = list[0] || defaultAim(g, reach, this.lastStep);
    this.setTarget(first.x, first.y);
  }

  setTarget(x, y) {
    const g = this.game, t = this.targeting; if (!t) return;
    const lv = g.level, p = g.player;
    x = Math.max(0, Math.min(lv.w - 1, x)); y = Math.max(0, Math.min(lv.h - 1, y));
    t.x = x; t.y = y;
    const m = g.monsterAt(x, y);
    // (A mimic still pretending to be an item doesn't get a target box.)
    const id = m && g.canSee(m) && !m.disguised ? m.id : null;
    // Warn when a blast or splash would reach you.
    const hurtsYou = (end, r) => !!(r && end && cheb(end[0], end[1], p.x, p.y) <= r && g.blastReaches(end[0], end[1], p.x, p.y));
    // Where the throw, zap or shot ends, by the path the game uses as far as you know it: a monster
    // you cannot see does not cut it short (said when it is not the aim).
    let ends = null;
    const reaches = (path) => path.some(([a, b]) => a === x && b === y);
    const zapEnd = (z, stops) => (z.path.length ? (stops && z.target ? [z.target.x, z.target.y] : reaches(z.path) ? null : z.end) : []);
    if (t.mode === 'zap') {
      const it = p.inv.find((q) => q.id === t.itemId), d = it && g.idef(it);
      const z = g.zapPath(x, y, t.shape, d?.range ?? 8, d?.radius ?? 1, true); // what you know of: an unseen monster does not show (the zap still hits it)
      ends = zapEnd(z, z.shape === 'bolt' || z.shape === 'ball'); // a bolt or ball stops at the first creature; a beam goes through
      const danger = hurtsYou(z.end, z.radius);
      // Lightning into water you are standing in comes back to you (src/surfaces.js).
      const shock = !danger && d?.shock && it && g.isKnown(it) && g.shockReachesYou?.(z.monsters?.length ? z.monsters : [z.target]);
      this.r.target = { path: z.path, radius: z.radius, id, danger: danger || !!shock };
      this.banner(danger ? 'Careful: the blast will reach you! Enter to zap anyway, Esc cancels' : shock ? 'Careful: you stand in the same water, and the lightning will run through it to you! Enter to zap anyway, Esc cancels' : t.label);
    } else if (t.mode === 'lance') {
      const z = g.lancePath(x, y);
      ends = zapEnd(z, false);
      this.r.target = { path: z.path, radius: 0, id, danger: false };
      this.banner(t.label);
    } else if (t.mode === 'cast') {
      this.castAim(x, y, id); // src/ui-rites.js
      const def = g.spellDef(t.spellId); // where its bolt or beam ends: the path castAim draws
      if (def?.aim === 'bolt' || def?.aim === 'beam') ends = zapEnd(g.spellPath(def, x, y, g.spellPower(), true), def.aim === 'bolt');
    } else if (t.mode === 'fire') {
      const path = g.shotPath(x, y, true);
      ends = path.length ? path[path.length - 1] : [];
      this.r.target = { path, radius: 0, id, danger: false };
      this.banner(t.label);
    } else if (t.mode === 'hook') {
      const h = g.hookPath(x, y, true);
      this.r.target = { path: h.path, radius: 0, id, danger: false };
      this.banner(h.target ? t.label : `${h.why} Esc cancels`);
    } else {
      const path = g.throwPath(x, y, true);
      ends = path.length ? path[path.length - 1] : [];
      const danger = hurtsYou(path[path.length - 1], t.radius);
      this.r.target = { path, radius: t.radius, id, danger };
      this.banner(danger ? 'Careful: the splash will reach you! Enter to throw anyway, Esc cancels' : t.label);
    }
    // Screen readers hear what the aim is on, and the line above the map when it is
    // new (how to aim, at the start) or a warning; not the plain line again.
    const b = $('banner').textContent, news = b !== t.heard && (b !== t.label || !t.told);
    if (x === p.x && y === p.y) ends = null;
    const end = !ends ? '' : !ends.length ? ' Blocked: nothing can go that way.' : ends[0] !== x || ends[1] !== y ? ` It stops at ${g.describeAt(ends[0], ends[1])}.` : '';
    const line = `${news ? `${b.replace(/[.!?]?$/, '.')} ` : ''}Aim: ${g.describeAt(x, y)}.${end}`;
    // Said again whenever the aim moves (to another tile, or what it reaches changes), not only when the words differ.
    const said = `${x},${y}|${line}`;
    if (said !== t.said) this.say(line);
    t.heard = b; t.said = said; t.told ||= b === t.label;
  }

  targetKey(e) {
    const t = this.targeting;
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.key === 'Escape') { this.endTarget(); return; }
    const keymap = this.keymap, dirs = this.dirs;
    // Enter, or the key that started the aim, lets fly.
    // (A throw that v started lets fly on v again: t.via, round ten.)
    if (e.key === 'Enter' || keymap[e.key] === (t.via || { zap: 'zap', fire: 'fire', hook: 'fire', lance: 'lance', cast: 'rites' }[t.mode] || 'throw')) { this.fire(); return; }
    if (e.key === 'Tab' || e.key === ' ') {
      if (!t.list.length) return;
      t.i = (t.i + (e.shiftKey ? -1 : 1) + t.list.length) % t.list.length;
      const m = t.list[t.i]; this.setTarget(m.x, m.y); return;
    }
    const dir = dirs[e.code?.startsWith('Numpad') ? e.code : e.key] || (e.key in keymap ? null : dirs[e.key.toLowerCase?.()]);
    // Shift moves the aim five tiles at a time.
    if (dir) { const k = e.shiftKey ? 5 : 1; this.setTarget(t.x + dir[0] * k, t.y + dir[1] * k); return; }
    // Any other command key: help, sound, zoom and the character sheet keep the
    // aim; anything else only puts the aim away (no turn spent, press it again).
    const act = keymap[e.key];
    if (e.altKey || e.repeat && !['zoomin', 'zoomout'].includes(act)) return;
    // Keys that would act (wait, explore, pick up...) only put the aim away; looking keys keep it.
    if (act) { if (['help', 'sound', 'soundsheet', 'describe', 'zoomin', 'zoomout', 'char', 'lightview'].includes(act)) this.command(act); else this.endTarget(); }
  }

  fire() {
    const g = this.game, t = this.targeting; if (!t) return;
    const ok = t.mode === 'zap' ? g.zapWand(t.itemId, t.x, t.y) : t.mode === 'lance' ? g.lance(t.x, t.y) : t.mode === 'cast' ? g.cast(t.spellId, t.x, t.y) : t.mode === 'fire' ? g.fireAt(t.x, t.y) : t.mode === 'hook' ? g.hookAt(t.x, t.y) : g.throwItem(t.itemId, t.x, t.y);
    if (ok) this.endTarget();
    this.after();
  }

  endTarget() { this.targeting = null; this.r.target = null; this.banner(null); if (this.keyDown === 'Escape') this.closedAt = Date.now(); }

  // ---------- after every action ----------
  after() {
    const g = this.game; if (!g) return;
    // The way you last stepped (the aim's first square, defaultAim).
    const pp = g.player, was = this.stepFrom;
    if (was && was.g === g && was.d === g.s.depth && Math.max(Math.abs(pp.x - was.x), Math.abs(pp.y - was.y)) === 1) this.lastStep = [pp.x - was.x, pp.y - was.y];
    this.stepFrom = { g, d: g.s.depth, x: pp.x, y: pp.y };
    if ((g.s.parleyWarn ?? null) !== (this.warnSeen ?? null)) { this.warnSeen = g.s.parleyWarn ?? null; this.warnAt = Date.now(); } // heldBump
    this.legendHook();
    if (g.fx.some((e) => e.t === 'level')) this.save(true);
    this.sfx.forward(g); // sounds for this action's effects (src/audio.js)
    this.r.consume(g.fx);
    this.renderSide();
    this.renderLog();
    this.refreshHover();
    if (++this.actions % 12 === 0 || this.saveText === null) this.save(true); // and at once while the save is gone since a clear (storageCleared)
    // Putting on or taking off gear can take no turn: save it now, as iOS may close a hidden tab unasked.
    const eq = JSON.stringify(g.player.equip || null);
    // Compared within one game: a new descent starts afresh (its kit may match the last one's).
    if (this.equipGame !== g) { this.equipGame = g; this.equipSeen = eq; } else if (eq !== this.equipSeen) { this.save(true); this.equipSeen = eq; }
    if (g.s.over && !this.overShown) {
      this.overShown = true;
      // The finished save goes first: it can never be continued, and its room
      // may be what the night needs in the Chronicle.
      store.del(SAVE_KEY);
      this.recordRun();
      if (this.auto) this.stopAuto();
      // (Unless a new descent has been started in the meantime.) A win gets time for the dawn.
      this.overTimer = setTimeout(() => { this.overTimer = null; if (this.game === g) this.showGameOver(); }, g.s.won ? 2800 : 1300);
    } else if (!g.s.over) this.overShown = false;
    // A sheet that opens by itself lands where you were tapping: the next
    // SHEET_GUARD_MS of clicks on it are dropped (src/ui-touch.js), so a tap
    // meant for a monster never picks a perk unseen.
    const opens = !g.s.over && !this.modalKey && !this.auto;
    if (opens && (g.s.pendingPerks || g.s.pendingChoice || g.s.shop)) this.sheetGuardUntil = performance.now() + SHEET_GUARD_MS;
    if (g.s.pendingPerks && opens) this.showPerks();
    else if (g.s.pendingChoice && opens) this.showChoice();
    else if (g.s.shop && opens) this.showShop();
  }

  // In the moment before the game-over sheet comes up, a sheet asked for (Menu,
  // Help, the side panel, the action bar) would only be replaced by it: the
  // game-over sheet comes up at once instead. Returns whether it did.
  overNow() {
    if (!this.overTimer) return false;
    clearTimeout(this.overTimer); this.overTimer = null;
    if (!this.game?.s.over) return false;
    this.showGameOver();
    return true;
  }

  save(force) {
    const g = this.game;
    if (!g || g.s.over || this.booting) return;
    if (!force && this.actions % 12 !== 0) return;
    // Another window has saved this descent since, or ended it: write nothing,
    // and leave it once the action under way is done (src/ui-saves.js).
    if (this.saveTaken()) { queueMicrotask(() => this.leaveDescent()); return; }
    // Nothing has happened since this window took the descent up or last stored it: write nothing.
    const data = g.toJSON(), text = this.playedText(data);
    // (Unless the save is gone since storage was cleared: then even an unchanged copy is stored.)
    if (text === this.cleanText && !(this.saveText === null && store.raw(SAVE_KEY) == null)) return;
    if (this.persist(SAVE_KEY, data)) { this.saveText = store.raw(SAVE_KEY); this.cleanText = text; }
  }

  // A save as far as play goes, for that check: the log, hints, the guide and
  // the shop door change without a turn (a look, a refusal, the lamplighter's
  // next line, a shop sheet a boot reopened and closed), and writing for them
  // alone would put this window's older copy over the one played. Hiding the
  // guide card is the player's choice, so that still counts.
  playedText(data) { return JSON.stringify({ ...data, log: null, hints: null, guide: data.guide?.hidden ? true : null, shop: null }); }

  // Write to localStorage, and say so (once) when it fails, rather than letting
  // the game quietly resume from an older save next time.
  persist(key, value) {
    if (key === META_KEY && value === this.meta) value = this.mergeMeta(); // keeps another window's settings changes (src/ui-saves.js)
    const ok = store.set(key, value);
    if (ok) { if (key === META_KEY) this.sawMeta(); this.saveWarned = false; return true; }
    this.warnSaveFailed();
    return false;
  }
  warnSaveFailed() {
    if (storageWorks && !this.saveWarned) {
      this.saveWarned = true;
      const text = 'Your save would not fit. Free some browser storage, or you will lose progress.';
      this.game?.msg(text, 'bad');
      this.banner(text);
      setTimeout(() => { if ($('banner').textContent === text && !this.targeting && !this.auto) this.banner(''); }, 6000);
    }
  }

  recordRun() {
    const unlockable = [...this.reg.callings, ...this.reg.ancestries];
    const before = unlockable.filter((k) => this.unlocked(k));
    const kitsBefore = openLoadouts(this.reg, this.chronicle()).map((o) => o.loadout);
    this.advanceChronicle(this.game); // src/ui-chronicle.js: folds the run into the Chronicle and stores it
    this.newlyUnlocked = unlockable.filter((k) => this.unlocked(k) && !before.includes(k));
    // Calling mastery: kits this night opened (depth 6 with their calling).
    this.newKits = openLoadouts(this.reg, this.chronicle()).filter((o) => !kitsBefore.includes(o.loadout));
  }

  // ---------- panels ----------
  renderSide() {
    const g = this.game, p = g.player, st = g.stats();
    // The rows below are redrawn: a row that had focus gives it to its new copy.
    const keep = $('side').contains(document.activeElement) ? this.openerOf(document.activeElement) : null;
    const [lo, hi] = blowRange(st); // never below 1 (round ten)
    const pct = (a, b) => Math.max(0, Math.min(100, (a / b) * 100)).toFixed(1);
    const prevNeed = p.level > 1 ? xpNeed(p.level - 1) : 0, need = xpNeed(p.level);
    const place = g.s.depth === 0 ? TOWN_NAME : `${g.depthName()} · ${g.s.depth}`;
    $('where').textContent = `${p.name ? p.name + ' · ' : ''}${place} · turn ${g.s.turn} · ${p.gold || 0} gold`;
    // On the Dawn Road the stone cannot be shuttered, so the button does not offer to.
    $('lantern-label').textContent = st.stone ? 'Stone: no shutter' : st.lantern === 'set' ? (g.player.lantern.x === g.player.x && g.player.lantern.y === g.player.y && g.player.lantern.depth === g.s.depth ? 'Pick up lantern' : 'Lantern set down') : st.lantern === 'none' ? 'No lantern' : st.dial > 0 ? 'Shutter lantern' : 'Open lantern';
    // A phone's side panel is a drawer: while it is shut, nothing in it is drawn
    // (src/ui-touch.js draws it when it opens). The HP strip shows the vitals.
    if (this.sideHidden?.()) { this.sideStale = true; return; }
    this.sideStale = false;
    const kin = this.buildLabel({ ancestry: g.s.ancestry, calling: g.s.kit, loadout: g.s.loadout });
    const at = p.attr || {};
    this.putHtml($('vitals'), `
      <div class="who"><h3>${esc(p.name || 'You')}</h3><span>Level ${p.level} · ${g.s.depth === 0 ? TOWN_NAME : `${esc(g.depthName())} · ${g.s.depth}`} · <b class="gold">${p.gold || 0} gold</b></span></div>
      ${kin ? `<div class="kin">${esc(kin)}</div>` : ''}
      <div class="bar hp" tabindex="0"><i style="width:${pct(p.hp, p.maxHp)}%"></i><b><span>Health</span><span>${Math.max(0, p.hp)} / ${p.maxHp}</span></b></div>
      <div class="bar xp" tabindex="0"><i style="width:${pct(p.xp - prevNeed, need - prevNeed)}%"></i><b><span>Experience</span><span>${p.xp} / ${need}</span></b></div>
      <div class="nums">
        <div tabindex="0"><b>${lo}-${hi}</b><small>damage</small></div>
        <div tabindex="0"><b>${st.acc}</b><small>accuracy</small></div>
        <div tabindex="0"><b>${st.dodge}</b><small>dodge</small></div>
        <div tabindex="0"><b>${st.ac}</b><small>armour</small></div>
      </div>
      <button class="attrs-mini" id="v-attrs" title="Character sheet (c)" aria-label="Attributes: ${ATTRS.map((k) => `${ATTR_NAMES[k]} ${at[k] ?? 10}`).join(', ')}. Open the character sheet.">${ATTRS.map((k) => `<span><b>${at[k] ?? 10}</b><small>${ATTR_NAMES[k]}</small></span>`).join('')}</button>`);
    this.putHtml($('statuses'), this.statusChips(st));
    this.renderSideBlocks(); // the lantern gauge and other side-panel extras

    const vm = g.visibleMonsters().sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
    this.putHtml($('sight'), vm.length ? vm.slice(0, 8).map((m) => {
      const d = g.describeMonster(m), f = m.hp / m.maxHp;
      return `<button class="row" data-mon="${m.id}" data-tip-fn="mon"><span class="g" style="color:${d.colour}">${esc(d.glyph)}</span>
        <span class="nm">${esc(d.name)}<span class="sr-only"> (${g.describeHurt(m) || 'unhurt'})</span><div class="mhp"><i style="width:${(f * 100).toFixed(0)}%;background:${f > 0.5 ? '#7ddf6a' : f > 0.25 ? '#ffc24d' : '#ff5a4a'}"></i></div></span>
        <span class="r">${esc(d.state)}</span></button>`;
    }).join('') + (vm.length > 8 ? `<div class="empty">and ${vm.length - 8} more</div>` : '') : '<div class="empty">Nothing you can see.</div>');

    // Worn pieces two to a row, glyph and name (what each does is in the row's
    // tooltip, and damage and armour are in the stats above), so the six slots
    // leave room for the pack (the tidy after the variety sweep). A piece known
    // to be cursed takes a whole row and says "cursed" in the right-hand column,
    // where a long name cannot cut it off, at the top; its name drops the "(cursed)" tag so
    // it is said once. The empty slots share one dim row.
    const free = [];
    const gear = [], cursedGear = [];
    for (const slot of EQUIP_SLOTS) {
      const it = g.equipped(slot);
      if (!it) { free.push(SLOT_NAMES[slot] || slot); continue; }
      const d = g.idef(it);
      const glyph = `<span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span>`;
      if (it.cursed && !it.veiled) {
        cursedGear.push(`<button class="row cur" data-item="${it.id}" data-tip-fn="item" title="${esc(g.itemName(it))}">${glyph}<span class="nm">${esc(g.curseName(it))}</span><span class="r"><b style="color:#b07aff">cursed</b></span></button>`);
        continue;
      }
      const info = d.kind === 'weapon' ? `damage ${diceRange(d.dmg).join('-')}` : d.kind === 'armour' ? `armour ${d.ac + (it.ench || 0)}` : d.kind === 'lens' ? 'on the glass' : SLOT_NAMES[slot] || d.kind;
      gear.push(`<button class="row half" data-item="${it.id}" data-tip-fn="item" title="${esc(g.itemName(it))} (${esc(info)})">${glyph}<span class="nm">${esc(g.itemName(it))}</span></button>`);
    }
    gear.unshift(...cursedGear); // cursed pieces first, so the pairs below keep slot order with no gaps
    if (free.length) gear.push(`<div class="row free" title="Empty slots"><span class="g" style="color:#555">-</span><span class="nm" style="color:var(--dim)">free: ${esc(free.join(', '))}</span><span></span></div>`);
    this.putHtml($('gear'), gear.join(''));
    const pack = p.inv.filter((it) => !g.isEquipped(it));
    $('pack-count').textContent = `${p.inv.length} / ${INV_MAX}`;
    // By kind, under small headings, as the pack screen lists it (PACK_GROUPS); each item keeps its letter (src/letters.js).
    packLetters(p.inv);
    this.putHtml($('pack'), pack.length ? this.groupedRows(this.inUseFirst(pack), (it) => {
      const d = g.idef(it);
      // A staff says when its next charge comes back (src/staves.js).
      const tip = d.kind === 'staff' ? ` title="${esc(g.staffFacts(it))}"` : '';
      return `<button class="row" data-item="${it.id}" data-tip-fn="item"${tip}><span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span><span class="nm">${esc(g.itemName(it))}</span><span class="r">${it.letter}</span></button>`;
    }) : '<div class="empty">Empty.</div>');
    this.r.minimap($('mini'));
    // Focus goes to the new copy of a row redrawn from under it, without its tooltip (src/ui-tips.js).
    if (keep && !keep.el.isConnected) { UI.quietFocus = true; try { this.focusOpener(keep); } finally { UI.quietFocus = false; } }
  }

  // A side-panel block, drawn again after every action: left alone when its HTML is
  // unchanged, and brought up to date in place when it holds focus, so a focused row,
  // bar or dial notch is not replaced each turn (which fired a new focus, tooltip and
  // screen-reader announcement every turn).
  putHtml(el, html) {
    if (!el) return;
    const memo = (this.sideHtml ||= new WeakMap());
    if (memo.get(el) === html && (el.firstChild || !html)) return; // (emptied since: clearPanels)
    memo.set(el, html);
    const a = document.activeElement;
    if (a === el || !el.contains(a)) { el.innerHTML = html; return; }
    const t = document.createElement('template');
    t.innerHTML = html;
    patchKids(el, t.content);
    this.markLegends?.(); // its marks are classes, which the patch set back
  }

  // The status chips (the side panel's, and the phone's HP strip's).
  statusChips(st = this.game.stats()) {
    const g = this.game, p = g.player, chips = [];
    const S = p.status;
    const lab = { haste: ['Hasted', 'good'], mind: ['Sensing life', 'good'], confused: ['Confused', 'bad'], poison: ['Poisoned', 'bad'], burning: ['Burning', 'bad'], asleep: ['Asleep', 'bad'], slow: ['Slowed', 'bad'], invisible: ['Unseen', 'good'], ...BREW_TEXT.chips };
    for (const k of Object.keys(S)) if (lab[k]) chips.push(`<span class="chip ${lab[k][1]}">${lab[k][0]} ${S[k]}</span>`);
    if (st.fury) chips.push('<span class="chip good">Last stand</span>');
    if (g.s.recall) chips.push(`<span class="chip magic">Recall in ${g.s.recall}</span>`);
    if (p.oil <= 0) chips.push('<span class="chip bad">No light</span>');
    else if (p.oil < 200) chips.push('<span class="chip bad">Oil low</span>');
    return chips.join('');
  }

  // The last 80 lines, merged. Only what changed is written (logPatch): most
  // turns add a line or two at the end, and rewriting all 80 cost a phone more
  // than the game itself did (group 14's frame-time check). Whether to follow
  // the newest line comes from the scroll listener in bind(), not a measurement.
  renderLog() {
    const g = this.game, el = $('log'), log = g.s.log;
    const lines = log.slice(-80);
    const t = g.s.turn;
    const rows = mergeLog(lines).map((l) => `<p class="c-${l.cls || 'info'}${t - l.turn > 2 ? ' old' : ''}">${esc(l.text)}${l.n > 1 ? `<span class="n">×${l.n}</span>` : ''}</p>`);
    // Stay at the newest message, unless you have scrolled up to read older ones.
    const stick = this.logStick || this.logAtBottom !== false;
    const old = this.logRows && el.children.length === this.logRows.length ? this.logRows : null;
    const patch = old ? logPatch(old, rows) : { drop: 0, keep: 0 };
    if (!old) el.innerHTML = rows.join('');
    else if (patch.drop || patch.keep < rows.length || patch.keep < old.length - patch.drop) {
      for (let i = 0; i < patch.drop; i++) el.firstElementChild.remove();
      while (el.children.length > patch.keep) el.lastElementChild.remove();
      if (patch.keep < rows.length) el.insertAdjacentHTML('beforeend', rows.slice(patch.keep).join(''));
    }
    this.logRows = rows;
    // The scroll waits for the next frame: setting scrollTop now would force a
    // layout in the middle of the turn, and the frame lays out anyway.
    if (stick && (!old || patch.keep < rows.length || patch.drop) && !this.logScrollQueued) {
      this.logScrollQueued = true;
      const go = () => { this.logScrollQueued = false; $('log').scrollTop = 1e9; }; // the browser stops it at the end
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else go();
    }
    this.logStick = false;
    // Screen readers hear only what is new since last time.
    const last = log[log.length - 1];
    if (last && (last !== this.srLast || last.n !== this.srN)) {
      const from = this.srLast ? log.indexOf(this.srLast) : -1;
      const fresh = from < 0 ? [last] : log.slice(this.srN === this.srLast.n ? from + 1 : from);
      $('sr-log').textContent = fresh.slice(-6).map((l) => (this.touchWords ? this.touchWords(l.text) : l.text)).join(' '); // a finger's words, as the log shows
      this.srLast = last; this.srN = last.n;
    }
  }

  // ---------- modals ----------
  openModal(html, onKey, closable = true) {
    const sheet = $('sheet');
    // Opened from another sheet: the button it was opened from, to go back to (focusSheet).
    // By its id only: a list of choices redrawn from one of its options must not take focus
    // onto the new list's option in that place (focusSheet), so buttons to come back to have ids.
    const from = !$('modal').hidden && sheet.contains(document.activeElement) && document.activeElement.id;
    sheet.className = '';
    this.onModalClose = null;
    sheet.innerHTML = html;
    if ($('modal').hidden) { this.modalReturn = this.openerOf(document.activeElement); this.sheetTrail = []; }
    else if (from) (this.sheetTrail ||= []).push(from);
    $('modal').hidden = false;
    sheet.scrollTop = 0; // #sheet is reused; don't inherit the last dialog's scroll
    // The page behind can't be clicked or tabbed to while a dialog is open.
    $('app').inert = true;
    this.modalKey = onKey;
    this.modalClosable = closable;
    $('tip').hidden = true;
    this.labelSheet();
    this.focusSheet();
  }
  // Name the dialog after its heading, for screen readers.
  labelSheet() {
    const sheet = $('sheet'), h = sheet.querySelector('h2');
    if (h) { h.id = 'sheet-title'; sheet.setAttribute('aria-labelledby', 'sheet-title'); } else sheet.removeAttribute('aria-labelledby');
  }
  focusSheet() {
    let first = $('sheet').querySelector('.main') || $('sheet').querySelector('button:not([disabled]), input');
    // A list of choices (a level's perks, an altar's gifts, the Dawnstone's endings)
    // does not start on its first option, or Space (Wait) or Enter would take it unread:
    // the dialog itself has focus, the number keys pick and Tab reaches the options.
    if (first?.classList?.contains('perk')) { first = $('sheet'); first.tabIndex = -1; }
    if (first && navigator.userActivation?.hasBeenActive !== false) first.focus({ preventScroll: true });
    // Back on a sheet from one it opened: on the button that opened it, once the sheet
    // is drawn (some add buttons after openModal), unless focus was put somewhere else.
    const trail = this.sheetTrail, put = document.activeElement;
    if (trail?.length) queueMicrotask(() => {
      if (this.sheetTrail !== trail || document.activeElement !== put || navigator.userActivation?.hasBeenActive === false) return;
      for (let i = trail.length - 1; i >= 0; i--) {
        const el = document.getElementById(trail[i]);
        if (el && $('sheet').contains(el)) { trail.length = i; el.focus({ preventScroll: true }); return; }
      }
    });
  }
  // Keep Tab inside the open dialog. Only what Tab can really reach counts: not a
  // Help topic tab left out of the order (tabindex -1), a hidden file input or a closed pane.
  trapTab(e) {
    const els = [...$('sheet').querySelectorAll('button, input, select, textarea, a[href], [tabindex]')]
      .filter((el) => el.tabIndex >= 0 && !el.disabled && !el.hidden && el.getClientRects().length);
    if (!els.length) { e.preventDefault(); return; }
    const a = document.activeElement, i = els.indexOf(a);
    // Something else Tab stops on in the sheet (a scrolling box of text): the browser
    // moves on from it, unless nothing of the list lies that way.
    if (i < 0 && a !== $('sheet') && $('sheet').contains(a)) {
      const next = els.findIndex((el) => a.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (e.shiftKey ? next !== 0 : next >= 0) return;
    }
    if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === els.length - 1)) {
      e.preventDefault();
      els[e.shiftKey ? els.length - 1 : 0].focus();
    }
  }
  closeModal() {
    const onClose = this.onModalClose;
    this.onModalClose = null;
    if (onClose) onClose();
    $('sheet').classList.remove('wide');
    $('modal').hidden = true;
    $('app').inert = false;
    this.modalKey = null;
    this.sheetTrail = null;
    const back = this.modalReturn;
    this.modalReturn = null;
    if (this.keyDown === 'Escape') this.closedAt = Date.now(); // closed by Esc: a second press at once is swallowed (escapeOk)
    if (this.game) this.after();
    // Focus goes back to what opened the sheet, unless after() opened the next one (a level-up, a shop).
    if ($('modal').hidden) this.focusOpener(back); else this.modalReturn ||= back;
  }
  // The control a sheet was opened from, found again later by its id, its data-act,
  // data-item, data-mon, data-dial or data-lact, or its place in its panel (a side
  // block is a panel of its own, src/ui-lantern.js): the side panel is
  // redrawn while the sheet is open.
  openerOf(a) {
    const box = a?.parentElement?.closest('[id]');
    if (!box || !$('app').contains(a)) return null;
    const key = ['act', 'item', 'mon', 'dial', 'lact'].find((k) => a.dataset[k] != null);
    const sel = a.id ? '#' + CSS.escape(a.id) : key ? `[data-${key}="${CSS.escape(a.dataset[key])}"]` : null;
    return { el: a, box: box.id, sel, i: [...box.querySelectorAll('button, [tabindex]')].indexOf(a) };
  }
  focusOpener(r) {
    if (!r) return;
    const box = $(r.box);
    const near = () => { const all = box?.querySelectorAll('button, [tabindex]') || []; return r.i >= 0 ? all[Math.min(r.i, all.length - 1)] : null; }; // a row used up or dropped: its neighbour
    // (A dial notch or lantern button is looked for only in its own block: another block has its own.)
    const el = r.el.isConnected ? r.el : (r.sel && (box?.querySelector(r.sel) || (!/^\[data-(dial|lact)=/.test(r.sel) && document.querySelector(r.sel)))) || near();
    // Focus going back is not the keyboard moving it: no tip comes up (src/ui-tips.js reads quietFocus), or
    // "Help (?)" hangs over the screen after Esc. The next Tab shows tips again.
    if (el && !el.disabled && el.getClientRects().length) { const q = UI.quietFocus; UI.quietFocus = true; try { el.focus({ preventScroll: true }); } finally { UI.quietFocus = q; } }
  }

  // Escape on the map (Playability P7): never straight out of a fight. Swallowed
  // just after an Esc closed an aim or a sheet (ESC_SWALLOW ms: the same press, or
  // one too many; another key in between, or a sheet closed some other way, does not count); with a danger in view, the first asks and a second within
  // ESC_AGAIN ms opens the menu. True when the menu may open.
  escapeOk() {
    const g = this.game, now = Date.now();
    if (now - (this.closedAt || -Infinity) < ESC_SWALLOW) return false;
    if (g && !g.s.over && g.dangers().length && !(this.escArm && now - this.escArm < ESC_AGAIN)) {
      this.escArm = now;
      g.msg('Press Esc again for the menu.', 'dim');
      this.after();
      return false;
    }
    this.escArm = 0;
    return true;
  }

  showTitle() {
    if (this.chronUnsaved) this.storeChronicle(); // a night that would not fit before: try again
    const save = store.get(SAVE_KEY, null);
    const hasSave = this.game && !this.game.s.over ? true : !!(save && !save.over && save.v === SAVE_VERSION);
    const held = this.heldForMods(save); // no Continue under ?nomods
    const runs = this.chronicle().records;
    const best = runs.reduce((b, r) => (r.score > (b?.score ?? -1) ? r : b), null);
    const wins = runs.filter((r) => r.won).length;
    const today = new Date();
    const daily = `daily-${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const art = `<span>##########</span>          <span>#########</span>
<span>#</span>········<span>#</span>##########<span>#</span>·······<span>#</span>
<span>#</span>··<b>@</b>·····<i>+</i>··········<i>'</i>···<u>g</u>···<span>#</span>
<span>#</span>······<b>¡</b>·<span>#</span>##########<span>#</span>···<i>&gt;</i>···<span>#</span>
<span>##########</span>          <span>#########</span>`;
    const live = !!(this.game && !this.game.s.over);
    const cont = () => {
      if (live) { this.closeModal(); return; }
      this.modalKey = null; $('modal').hidden = true; $('app').inert = false; this.boot();
    };
    // Starting over abandons the descent in progress: ask first (startOver).
    const start = (seed, build) => this.startOver(() => this.newRun(seed, build));
    const who = (r) => { const kin = this.buildLabel({ ancestry: r.ancestry, calling: r.calling || r.kit, loadout: r.loadout }); return `${esc(r.name || '-')}${kin ? `<small>${esc(kin)}</small>` : ''}`; };
    const rows = runs.slice(0, 6).map((r) => `<tr><td class="char">${who(r)}</td><td>${r.dawn ? 'Won at dawn' : r.keeper ? KEEPER_TEXT.record : r.won ? 'Won' : 'Died'}${r.deathBy ? ' to ' + esc(causeName(r.deathBy)) : ''}${moddedMark(r)}${r.walk?.name ? `<small>${r.walk.passed ? 'avenged' : 'walked'} ${esc(r.walk.name)}’s road</small>` : ''}${clampTier(r.tier) ? `<small class="tier">${TIER_TEXT.record(clampTier(r.tier))}</small>` : ''}</td><td class="depth">${r.deepestName ? `${esc(r.deepestName)}<small>depth ${r.deepest}</small>` : r.deepest != null ? `Depth ${esc(r.deepest)}` : ''}</td><td class="n">${r.level ?? ''}</td><td class="n">${r.score ?? ''}</td><td class="seed">${esc(r.seed ?? '')}</td></tr>`).join('');
    const rates = descentRates(runs, this.chronicle().totals);
    const frac = (o) => (o.runs ? `${o.wins} of ${o.runs} <small>${Math.round((100 * o.wins) / o.runs)}%</small>` : '<small>-</small>');
    const callName = (id) => this.reg.calling?.[id]?.name || id;
    const descents = rates.all.runs ? `<h3 style="margin-top:14px;color:var(--dim)">Your descents</h3>
      <div class="scroll"><table class="runs rates"><thead><tr><th>Calling</th><th>Last ${DESCENTS_LAST}</th><th>All time</th></tr></thead><tbody>
      ${rates.callings.map((c) => `<tr><td>${esc(callName(c.id))}</td><td class="n">${frac(c.last)}</td><td class="n">${frac(c.all)}</td></tr>`).join('')}
      <tr class="sum"><td>Every calling</td><td class="n">${frac(rates.last)}</td><td class="n">${frac(rates.all)}</td></tr></tbody></table></div>
      ${rates.keptAll ? '' : `<p class="k" style="color:var(--dim);font-size:13px">By calling, “all time” counts the last ${runs.length} descents the Chronicle keeps.</p>`}
      ${rates.warn ? `<p class="unlock rates-warn">Your last ${DESCENTS_LAST} nights went well: ${rates.last.wins} won. The city is meant to let about one delver in ten through. It is tuned on a practice delver who forgets everything between nights, so what you carry from one night to the next may be worth more than it thinks. Twenty nights prove very little: this is a note, not a verdict.</p>` : ''}` : '';
    const last = this.meta.build ? this.lastBuild() : null;
    const create = (seed, label) => this.showCreate({ seed, label, begin: (b) => start(seed, b) });
    this.openModal(`
      <h2>Lanternfall</h2>
      <div class="title-art" aria-hidden="true">${art}</div>
      <p>The city above sank into the earth long ago, and took its light with it. Only ${TOWN_NAME}, at the top of the Undercroft, still keeps its lamps burning. Fifteen depths down, the Hollow Warden guards the Dawnstone. Your lantern has oil for now.</p>
      ${this.oldSave ? `<p class="unlock">${oldSaveNote(this.oldSave, this.oldSaveKept)}</p>` : ''}
      ${this.chronUnreadable ? ((n) => `<p class="unlock">${n.head} ${n.tail} <code>${n.key}</code>, ${n.end}</p>`)(unreadableNote(this.chronUnreadable.key)) : ''}
      ${this.chronNewer ? `<p class="unlock">${NEWER_CHRONICLE_NOTE}</p>` : ''}
      ${this.loadFailed ? '<p class="unlock">Your last descent could not be loaded. Something in the save was broken beyond mending. Start a new one.</p>' : ''}
      ${this.fileModsNoteHtml()}
      <div class="btns">
        ${hasSave && !held ? '<button class="btn main" id="t-cont">Continue descent</button>' : ''}
        <button class="btn ${hasSave && !held ? '' : 'main'}" id="t-new">New descent</button>
        ${last ? `<button class="btn" id="t-again" title="Start at once with the character you made last time">Again as ${esc(last.name)}</button>` : ''}
        <button class="btn" id="t-daily">Today’s descent</button>
        ${walkableRoads(this.chronicle()).length ? '<button class="btn" id="t-walk" title="Start a descent on the seed of a recent death, with a mark where they fell">Walk their road</button>' : ''}
        <button class="btn" id="t-help">How to play</button>
        <button class="btn" id="t-chron" title="The Shaft, the Wall of Names, the Line of the Flame, the Long Night, Monsters and the Codex (;)">The Chronicle</button>
      </div>
      ${last ? `<p class="lastchar">Last character: <b>${esc(last.name)}</b>, ${esc(this.buildLabel(last))} · ${ATTRS.map((k) => `${ATTR_NAMES[k]} ${applyAncestry(last.attr, this.reg.ancestry[last.ancestry])[k]}`).join(' · ')}</p>` : ''}
      <div class="field"><label for="t-seed">Seed</label><input id="t-seed" maxlength="40" placeholder="random" autocomplete="off"><button class="btn" id="t-seedgo">Start with this seed</button></div>
      ${runs.length ? `<h3 style="margin-top:18px;color:var(--dim)">Past descents</h3>
      <p class="k" style="color:var(--dim)">${runs.length} played · ${wins} won${best ? ` · best score ${best.score} (depth ${best.deepest})` : ''}</p>
      <div class="scroll"><table class="runs"><thead><tr><th>Character</th><th>Result</th><th>Depth</th><th>Level</th><th>Score</th><th>Seed</th></tr></thead><tbody>${rows}</tbody></table></div>${descents}` : ''}
      ${this.modsLineHtml()}
      ${storageWorks ? '' : '<p style="color:var(--dim);font-size:14px;margin-top:12px">This page can’t save here, so your descent lasts until you close or reload it.</p>'}`,
    (e) => {
      if (e.target.id === 't-seed') {
        if (e.key === 'Enter') { e.preventDefault(); const v = $('t-seed').value.trim() || undefined; create(v, v ? `Seed ${v}` : null); }
        if (e.key === 'Escape') { e.target.blur(); if (live) this.closeModal(); }
        return;
      }
      if (e.key === 'Escape' && live) this.closeModal();
      // preventDefault: the same Enter must not also press the creation sheet's Begin button.
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); (hasSave && !held ? cont() : create()); }
      // n starts a new descent only when there is none to lose (n is also a movement key).
      if (e.key === 'n' && !hasSave) create();
    }, live);
    if ($('t-cont')) $('t-cont').onclick = cont;
    $('t-new').onclick = () => create();
    if ($('t-again')) $('t-again').onclick = () => start(undefined, last);
    $('t-daily').onclick = () => create(daily, 'Today’s descent');
    if ($('t-walk')) $('t-walk').onclick = () => this.showChronicle(() => this.showTitle(), 'line');
    $('t-help').onclick = () => this.showHelp(() => this.showTitle());
    $('t-chron').onclick = () => this.showChronicle(() => this.showTitle());
    $('t-mods').onclick = () => this.showMods();
    $('t-seedgo').onclick = () => { const v = $('t-seed').value.trim() || undefined; create(v, v ? `Seed ${v}` : null); };
  }

  // Walk a fallen delver's road (src/walkroad.js): make a character on their
  // seed, then start (asking first if a descent is in progress).
  walkRoad(rec, back = () => this.showChronicle(() => this.showTitle(), 'line')) {
    if (!canWalkRoad(rec)) return;
    const go = (b) => this.newRun(rec.seed, b, { walk: rec });
    this.showCreate({ seed: rec.seed, label: `${rec.name}’s road`, back, guided: false, tierless: true,
      begin: (b) => this.startOver(() => go(b)) });
  }

  // Start a descent with go(), asking first if that throws one away: this
  // window's, or one stored by another window since this screen was drawn, so
  // what is stored is read when the button is pressed (no confirm() in a sandboxed frame).
  // One stored by another version of the game (another window) is asked about
  // too, and set aside rather than written over.
  startOver(go) {
    const v = store.get(SAVE_KEY, null), save = v && typeof v === 'object' && !v.over ? v : null;
    const at = this.game && !this.game.s.over ? this.game.s : save;
    const other = !!save && (save.v ?? 1) !== SAVE_VERSION;
    const start = () => {
      const s = store.get(SAVE_KEY, null);
      if (s && typeof s === 'object' && !s.over && (s.v ?? 1) !== SAVE_VERSION) this.setAsideSave(s, store.raw(SAVE_KEY));
      go();
    };
    if (at) this.confirmAbandon(start, at.depth, at.player?.level, other && at === save); else start();
  }

  // other: the descent is another version's, which starting again sets aside.
  confirmAbandon(go, depth, level, other = false) {
    const back = () => this.showTitle();
    this.openModal(`
      <h2>Abandon this descent?</h2>
      <p>${other ? 'Another window has a descent going, saved by another version of Lanternfall,' : 'Your current descent is'} ${Number(depth) ? `on depth ${Number(depth)}` : `in ${TOWN_NAME}`}${level ? ` at level ${Number(level)}` : ''}. ${other ? 'Starting again here sets it aside in this browser, not deleted, and this window can’t continue it.' : 'Starting again throws it away for good.'}</p>
      <div class="btns">
        <button class="btn main" id="a-back"><kbd>Esc</kbd> Go back</button>
        <button class="btn" id="a-yes">Abandon it and start again</button>
      </div>`,
    (e) => { if (e.key === 'Escape') { e.preventDefault(); back(); } }, false);
    $('a-back').onclick = back;
    $('a-yes').onclick = go;
  }

  // ---------- making a character ----------
  // One sheet: name, ancestry, calling, attribute point-buy with a live preview.
  // opts: { seed, label, begin(build), back() }. Starts from the last character.
  showCreate(opts = {}) {
    const reg = this.reg;
    const d = this.lastBuild();
    if (!this.meta.build?.name) d.name = randomName();
    let touched = !!this.meta.build; // a spread the player chose themselves isn't replaced when the calling changes
    const back = opts.back || (() => this.showTitle());
    // A first (or guided) descent offers the recommended character in one click (src/ui-guide.js).
    const first = (opts.guided ?? this.guidedNext?.()) ? this.firstBuild?.() : null;
    let simple = !!first;
    // The Warden's long memory: offered after a win, never for today's descent or a walked road.
    const tierOpen = opts.tierless || /^daily-/.test(String(opts.seed ?? '')) ? 0 : this.tierOpen();
    if (!tierOpen) d.tier = 0;
    const tierRow = () => (tierOpen ? `<h3 class="sect">${esc(TIER_TEXT.sheet)}</h3>
        <div class="cards tiers" role="group" aria-label="${esc(TIER_TEXT.sheet)}">${Array.from({ length: TIER_MAX + 1 }, (_, k) => {
          const open = k <= tierOpen, sel = (d.tier || 0) === k;
          return `<button class="kit card${sel ? ' sel' : ''}" id="tier-${k}" data-tier="${k}" aria-pressed="${sel}" ${open ? '' : 'disabled'}><b>${k ? `Tier ${k}` : 'Tier 0'}</b><span>${esc(open ? TIER_TEXT.name[k] : TIER_TEXT.locked(k))}</span>${open ? `<small>${esc(TIER_TEXT.desc[k])}</small>` : ''}</button>`;
        }).join('')}</div>
        <p class="hint tiernote">${esc(TIER_TEXT.sheetNote)}</p>` : '');
    // Calling mastery (src/mastery.js): the chosen calling's kits, the standard one first.
    const kitOpen = (cal, lo) => loadoutOpen(this.chronicle(), cal, lo);
    const kitRow = () => {
      const cal = reg.calling[d.calling], los = loadoutsOf(cal);
      if (!cal || !los.length) return '';
      const kc = (id, sel, open, body) => `<button class="kit card${sel ? ' sel' : ''}" id="loadout-${esc(id || 'standard')}" data-loadout="${esc(id)}" aria-pressed="${sel}" ${open ? '' : 'disabled'}>${body}</button>`;
      const seen = masteryOf(this.chronicle(), cal.id).deepest;
      return `<h3 class="sect">${esc(MASTERY_TEXT.sect)}</h3>
        <div class="cards kits" role="group" aria-label="${esc(MASTERY_TEXT.sect)}">${kc('', !d.loadout, true, `<b>${esc(MASTERY_TEXT.standard)}</b><span>${esc(MASTERY_TEXT.standardDesc)}</span>`)}${los.map((lo) => {
          const open = kitOpen(cal, lo), at = loadoutAt(lo);
          return kc(lo.id, d.loadout === lo.id, open, open ? `<b>${esc(lo.name)}</b><span>${esc(lo.desc || '')}</span>` : `<b>${esc(lo.name)}</b><span>Locked. ${esc(MASTERY_TEXT.locked(cal.name, at))}.</span><small>${Math.min(seen, at)} / ${at}</small>`);
        }).join('')}</div>`;
    };
    const begin = () => {
      if (simple) { d.ancestry = first.ancestry; d.calling = first.calling; d.attr = recommendedAttr(reg, first.calling, first.ancestry); d.loadout = null; }
      const cal = reg.calling[d.calling], lo = findLoadout(cal, d.loadout);
      // A guided descent shows no tier: it plays at tier 0, and the tier chosen last is kept for the next (keepTier, newRun).
      const b = { ...d, attr: { ...d.attr }, name: d.name.trim() || randomName(), tier: tierOpen && !simple ? Math.min(clampTier(d.tier), tierOpen) : 0, loadout: lo && kitOpen(cal, lo) ? lo.id : null, ...(simple ? { keepTier: true } : {}) };
      if (validateBuild(reg, b).errors.length) return;
      (opts.begin || ((x) => this.newRun(opts.seed, x)))(b);
    };
    const pool = () => attrPool(reg, d.ancestry);
    const left = () => pool() - buildCost(d.attr);
    const canUp = (k) => d.attr[k] < ATTR_MAX && attrCost(d.attr[k] + 1) - attrCost(d.attr[k]) <= left();
    const canDown = (k) => d.attr[k] > ATTR_BASE;
    const recommend = () => { d.attr = recommendedAttr(reg, d.calling, d.ancestry); touched = false; };
    const modsText = (a) => ATTRS.filter((k) => a.mods?.[k]).sort((x, y) => a.mods[y] - a.mods[x]).map((k) => `${signed(a.mods[k])}\u00a0${ATTR_NAMES[k]}`).join(' · ') || 'No attribute changes';
    const prog = (k) => (k.unlock ? `${Math.min(this.totals()[k.unlock.stat] || 0, k.unlock.n)} / ${k.unlock.n}` : '');
    const card = (k, kind, body) => {
      const open = this.unlocked(k), sel = d[kind] === k.id;
      const tip = open ? (kind === 'ancestry' ? this.ancestryTip?.(k) : this.callingTip?.(k)) : `Locked. ${k.unlock.text}.`;
      return `<button class="kit card${sel ? ' sel' : ''}" id="${kind}-${esc(k.id)}" data-${kind}="${esc(k.id)}" aria-pressed="${sel}"${tip ? ` title="${esc(tip)}"` : ''} ${open ? '' : 'disabled'}>
        <b>${esc(k.name)}</b>${open ? body : `<span>Locked. ${esc(k.unlock.text)}.</span><small>${prog(k)}</small>`}</button>`;
    };
    const preview = () => {
      const g = new Game(reg).newRun('preview', d, { preview: true }), st = g.stats(), A = attrEffects(g.player.attr);
      const [lo, hi] = blowRange(st); // never below 1 (round ten)
      const extra = [];
      if (A.oilSave) extra.push(`Your lantern burns ${Math.abs(pctOf(A.oilSave))}% ${A.oilSave > 0 ? 'less' : 'more'} oil`);
      if (A.xp !== 1) extra.push(`${Math.abs(pctOf(A.xp - 1))}% ${A.xp > 1 ? 'more' : 'less'} experience from kills`);
      if (A.trapSense > 0) extra.push(`Senses traps within ${1 + Math.trunc(A.trapSense / 2)} tiles, even in the dark`);
      if (A.trapSense < 0) extra.push('Spots traps only in your own lantern light');
      if (A.wandSave) extra.push(`${pctOf(A.wandSave)}% chance a zap spends no charge`);
      if (A.identify) extra.push(`${pctOf(A.identify)}% chance to recognise a potion or scroll`);
      if (A.throwRange || A.throwDmg) extra.push(`Throws: range ${g.throwRange()}${A.throwDmg ? `, ${signed(A.throwDmg)} damage` : ''}`);
      if (A.regen !== 1) extra.push(`Heals ${Math.abs(pctOf(A.regen - 1))}% ${A.regen > 1 ? 'faster' : 'slower'}`);
      if (A.poison !== 1) extra.push(`Poison wears off ${Math.abs(pctOf(A.poison - 1))}% ${A.poison < 1 ? 'sooner' : 'later'}`);
      if (A.levelHp) extra.push(`${signed(A.levelHp)} health each level`);
      return `<div class="nums prev">
          <div><b>${g.player.maxHp}</b><small>health</small></div>
          <div><b>${lo}-${hi}</b><small>damage</small></div>
          <div><b>${st.acc}</b><small>accuracy</small></div>
          <div><b>${st.dodge}</b><small>dodge</small></div>
          <div><b>${st.ac}</b><small>armour</small></div>
          <div><b>${st.light}</b><small>light</small></div>
        </div>
        <ul class="effects">${extra.length ? extra.map((x) => `<li>${esc(x)}</li>`).join('') : '<li>Average in everything: no bonuses, no weaknesses.</li>'}</ul>`;
    };
    // The one-click first character: name, what you get, Begin or Choose for yourself.
    const drawSimple = () => {
      const anc = reg.ancestry[first.ancestry], cal = reg.calling[first.calling];
      const attr = applyAncestry(recommendedAttr(reg, first.calling, first.ancestry), anc);
      $('sheet').innerHTML = `
        <h2>${esc(opts.label || 'Your first descent')}</h2>
        <p class="sub">Everyone starts somewhere. Most start here.${opts.seed ? ` <span class="k">Seed: ${esc(opts.seed)}</span>` : ''}</p>
        <div class="field namefield"><label for="c-name">Name</label><input id="c-name" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(d.name)}"><button class="btn" id="c-rname" title="Pick a random name">Another name</button></div>
        <div class="firstrun">
          <span class="glyph" aria-hidden="true">@</span>
          <h3>${esc(first.label)}, recommended spread</h3>
          <p>${esc(anc.desc || '')} ${esc(cal.desc || '')}</p>
          <p class="k">${ATTRS.map((k) => `${ATTR_NAMES[k]} ${attr[k]}`).join(' · ')}. ${esc(anc.trait ? `${anc.trait.name}: ${anc.trait.desc}` : '')} Steady at everything: the easiest way to learn the dark.</p>
          <div class="btns">
            <button class="btn main" id="c-first"><kbd>Enter</kbd> Begin as recommended</button>
            <button class="btn" id="c-own">Choose for yourself</button>
            <button class="btn" id="c-back"><kbd>Esc</kbd> Back</button>
          </div>
        </div>
        <p class="hint" style="color:var(--dim);font-size:14px">A lamplighter will have a word with you in town, and a short list of things to try will sit at the top right of the map. Hide it whenever you like.</p>`;
      $('sheet').classList.add('wide');
      this.labelSheet();
      const nm = $('c-name');
      nm.oninput = () => { d.name = nm.value; };
      $('c-rname').onclick = () => { d.name = randomName(); nm.value = d.name; };
      $('c-first').onclick = begin;
      $('c-own').onclick = () => { simple = false; draw(); $('c-go').focus({ preventScroll: true }); };
      $('c-back').onclick = back;
    };
    const draw = () => {
      if (simple) { drawSimple(); return; }
      const focus = document.activeElement?.id;
      const anc = reg.ancestry[d.ancestry], cal = reg.calling[d.calling];
      const fin = applyAncestry(d.attr, anc);
      $('sheet').innerHTML = `
        <h2>${esc(opts.label || 'A new descent')}</h2>
        <p class="sub">Who goes down with the lantern this time?${opts.seed ? ` <span class="k">Seed: ${esc(opts.seed)}</span>` : ''}</p>
        <div class="field namefield"><label for="c-name">Name</label><input id="c-name" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(d.name)}"><button class="btn" id="c-rname" title="Pick a random name">Another name</button></div>
        <h3 class="sect">Ancestry</h3>
        <div class="cards anc" role="group" aria-label="Ancestry">${reg.ancestries.map((a) => card(a, 'ancestry',
          `<em>${esc(modsText(a))}</em><span class="trait"><i>${esc(a.trait?.name || '')}.</i> ${esc(a.trait?.desc || '')}</span>`)).join('')}</div>
        <h3 class="sect">Calling</h3>
        <div class="cards cal" role="group" aria-label="Calling">${reg.callings.map((c) => card(c, 'calling',
          `<span>${esc(c.desc || '')}</span>${c.lean ? `<small>${esc(c.lean)}</small>` : ''}`)).join('')}</div>
        ${kitRow()}
        <h3 class="sect">Attributes <span class="pool${left() ? '' : ' spent'}">${left()} of ${pool()} points left</span></h3>
        <div class="create-attrs">
          <div class="attrs">${ATTRS.map((k) => {
            const m = anc?.mods?.[k] || 0;
            return `<div class="attr" title="${esc(this.attrTip?.(k, fin[k]) || '')}"><span class="an"><b>${ATTR_NAMES[k]}</b><small>${ATTR_HINT[k]}</small></span>
              <button class="pm" id="c-dn-${k}" data-dn="${k}" aria-label="Lower ${ATTR_NAMES[k]}" aria-describedby="c-av-${k}" ${canDown(k) ? '' : 'disabled'}>−</button>
              <b class="av" id="c-av-${k}">${d.attr[k]}</b>
              <button class="pm" id="c-up-${k}" data-up="${k}" aria-label="Raise ${ATTR_NAMES[k]}" aria-describedby="c-av-${k}" ${canUp(k) ? '' : 'disabled'}>+</button>
              <span class="fin">${m ? `<span title="${esc(anc.name)}">${signed(m)}</span> = <b>${fin[k]}</b>` : ''}</span></div>`;
          }).join('')}
            <p class="hint">Every attribute starts at ${ATTR_BASE}. Raising one costs 1 point a step up to 14, then 2 for 15. Lowering gives the points back. 10 is average; ten in everything plays like the plain Wanderer. Your ancestry adds its changes on top.</p>
          </div>
          <div class="preview"><h4>${esc(d.name.trim() || 'Your character')}, ${esc(withArticle(this.buildLabel(d)))}</h4>${anc?.desc ? `<p class="flav">${esc(anc.desc)}</p>` : ''}${preview()}</div>
        </div>
        ${tierRow()}
        <div class="btns sticky">
          <button class="btn main" id="c-go"><kbd>Enter</kbd> Begin the descent</button>
          <button class="btn" id="c-rec" title="The spread this calling suggests">Recommended</button>
          <button class="btn" id="c-rand">Randomise</button>
          <button class="btn" id="c-back"><kbd>Esc</kbd> Back</button>
        </div>`;
      $('sheet').classList.add('wide');
      this.labelSheet();
      for (const b of document.querySelectorAll('#sheet [data-ancestry]')) b.onclick = () => {
        d.ancestry = b.dataset.ancestry;
        if (!touched || buildCost(d.attr) > pool()) recommend();
        draw();
      };
      for (const b of document.querySelectorAll('#sheet [data-calling]')) b.onclick = () => { if (d.calling !== b.dataset.calling) d.loadout = null; d.calling = b.dataset.calling; if (!touched) recommend(); draw(); };
      for (const b of document.querySelectorAll('#sheet [data-loadout]')) b.onclick = () => { d.loadout = b.dataset.loadout || null; draw(); };
      for (const b of document.querySelectorAll('#sheet [data-tier]')) b.onclick = () => { d.tier = Number(b.dataset.tier); draw(); };
      // The sheet is drawn afresh, so the new value is read out from #sr-log (outside it).
      const told = (k) => this.say(`${ATTR_NAMES[k]} ${d.attr[k]}, ${left()} of ${pool()} points left.`);
      for (const b of document.querySelectorAll('#sheet [data-up]')) b.onclick = () => { const k = b.dataset.up; if (canUp(k)) { d.attr[k]++; touched = true; draw(); told(k); } };
      for (const b of document.querySelectorAll('#sheet [data-dn]')) b.onclick = () => { const k = b.dataset.dn; if (canDown(k)) { d.attr[k]--; touched = true; draw(); told(k); } };
      const nm = $('c-name');
      nm.oninput = () => { d.name = nm.value; const h = $('sheet').querySelector('.preview h4'); if (h) h.textContent = `${d.name.trim() || 'Your character'}, ${withArticle(this.buildLabel(d))}`; };
      $('c-rname').onclick = () => { d.name = randomName(); draw(); };
      // Recommended hands the focus to Begin, so the Enter that follows begins
      // (it pressed Recommended again before: Playability P10).
      $('c-rec').onclick = () => { recommend(); draw(); $('c-go')?.focus({ preventScroll: true }); };
      $('c-rand').onclick = () => {
        const pick = (list) => { const ok = list.filter((x) => this.unlocked(x)); return ok[Math.floor(Math.random() * ok.length)].id; };
        d.ancestry = pick(reg.ancestries); d.calling = pick(reg.callings); d.name = randomName(); d.loadout = null;
        d.attr = { might: ATTR_BASE, agility: ATTR_BASE, wits: ATTR_BASE, grit: ATTR_BASE };
        for (let guard = 0; guard < 100 && left() > 0; guard++) { const k = ATTRS[Math.floor(Math.random() * 4)]; if (canUp(k)) d.attr[k]++; else if (!ATTRS.some(canUp)) break; }
        touched = true;
        draw();
        $('c-go')?.focus({ preventScroll: true }); // as Recommended does
      };
      $('c-go').onclick = begin;
      $('c-back').onclick = back;
      // A disabled button can't keep focus; fall back to its pair, then Begin.
      const f = focus && ($(focus) && !$(focus).disabled ? $(focus) : $(focus?.replace('-up-', '-dn-')) && !$(focus.replace('-up-', '-dn-')).disabled ? $(focus.replace('-up-', '-dn-')) : $(focus?.replace('-dn-', '-up-')));
      if (f && !f.disabled) f.focus({ preventScroll: true });
      else if (focus) $('c-go').focus({ preventScroll: true });
    };
    this.openModal('', (e) => {
      if (e.target.id === 'c-name') {
        if (e.key === 'Enter') { e.preventDefault(); begin(); }
        if (e.key === 'Escape') { e.preventDefault(); e.target.blur(); }
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); back(); return; }
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); begin(); }
    }, false);
    draw();
    $(simple ? 'c-first' : 'c-go').focus({ preventScroll: true });
  }

  // The character sheet (c): who you are, what your attributes do, what you have learned.
  showCharacter() {
    const g = this.game; if (!g) return;
    const p = g.player, st = g.stats(), A = g.attrEffects(), at = p.attr || {};
    const anc = this.reg.ancestry[g.s.ancestry], cal = this.reg.calling[g.s.kit];
    const kin = this.buildLabel({ ancestry: g.s.ancestry, calling: g.s.kit, loadout: g.s.loadout });
    // An alternate kit's own words, with the calling's ability where the kit's leave it out.
    const kitDef = cal ? findLoadout(cal, g.s.loadout) : null;
    const calDesc = kitDef ? `${cal.ability && !(kitDef.desc || '').includes(cal.ability) ? `${cal.ability} ` : ''}${kitDef.desc || ''}` : cal?.desc;
    const [lo, hi] = blowRange(st); // never below 1 (round ten)
    const what = {
      might: `${signed(A.dmg)} melee damage · throws reach ${g.throwRange()}${A.throwDmg ? `, ${signed(A.throwDmg)} damage` : ''}`,
      agility: `${signed(A.acc)} accuracy · ${signed(A.dodge)} dodge`,
      wits: `oil burnt ${signed(-pctOf(A.oilSave))}% · experience ${signed(pctOf(A.xp - 1))}%${A.wandSave ? ` · ${pctOf(A.wandSave)}% free zaps` : ''}${A.trapSense > 0 ? ` · senses traps within ${1 + Math.trunc(A.trapSense / 2)}` : A.trapSense < 0 ? ' · misses distant traps' : ''}`,
      grit: `${signed(A.hp)} health · healing ${signed(pctOf(A.regen - 1))}% · poison lasts ${signed(pctOf(A.poison - 1))}%`,
    };
    const perks = Object.entries(g.s.perksTaken).map(([id, n]) => { const k = this.reg.perks.find((x) => x.id === id); return k ? `<li><b>${esc(k.name)}</b>${n > 1 ? ` ×${n}` : ''}: ${esc(k.desc)}</li>` : ''; }).join('');
    this.openModal(`
      <h2>${esc(p.name || 'You')}</h2>
      <p>${kin ? esc(withArticle(kin)) + ', ' : ''}level ${p.level}, in ${esc(g.placeName())}. ${p.hp} of ${p.maxHp} health.</p>
      <div class="cols">
        <div>
          <table class="attrtab"><tbody>${ATTRS.map((k) => `<tr><td><b>${ATTR_NAMES[k]}</b></td><td class="n big">${at[k] ?? 10}</td><td class="k">${what[k]}</td></tr>`).join('')}</tbody></table>
          <div class="nums" style="margin-top:12px">
            <div><b>${lo}-${hi}</b><small>damage</small></div>
            <div><b>${st.acc}</b><small>accuracy</small></div>
            <div><b>${st.dodge}</b><small>dodge</small></div>
            <div><b>${st.ac}</b><small>armour</small></div>
          </div>
        </div>
        <div>
          ${anc ? `<h3 class="sect">${esc(anc.name)}</h3><p class="k">${esc(anc.desc || '')}</p>${anc.trait ? `<p><b>${esc(anc.trait.name)}.</b> ${esc(anc.trait.desc)}</p>` : ''}` : ''}
          ${cal ? `<h3 class="sect">${esc(kitLabel(cal.name, kitDef?.name))}</h3><p class="k">${esc(calDesc || '')}</p>` : ''}
          <h3 class="sect">Worn</h3>
          <ul class="effects">${EQUIP_SLOTS.map((slot) => { const it = g.equipped(slot); return `<li><b>${esc(SLOT_NAMES[slot] || slot)}:</b> ${it ? esc(g.itemName(it)) : '<span class="k">nothing</span>'}</li>`; }).join('')}</ul>
          <h3 class="sect">Perks</h3>
          ${perks ? `<ul class="effects">${perks}</ul>` : '<p class="k">None yet. You choose one each level.</p>'}
          ${this.faithSheet?.() || ''}
        </div>
      </div>
      <div class="btns"><button class="btn main" id="ch-close"><kbd>Esc</kbd> Close</button></div>`,
    (e) => { if (e.key === 'Escape' || e.key === 'Enter' || this.keymap[e.key] === 'char') { e.preventDefault(); this.closeModal(); } });
    $('sheet').classList.add('wide');
    $('ch-close').onclick = () => this.closeModal();
    this.loreTabs?.(); // the Lore of Ruin tab (src/ui-lore.js)
  }

  // Help (?) lives in src/ui-help.js: showHelp(back, tab).

  showPerks() {
    const g = this.game;
    const perks = g.s.pendingPerks.map((id) => this.reg.perks.find((k) => k.id === id));
    const pick = (i) => { if (g.choosePerk(i)) { this.closeModal(); } };
    this.openModal(`
      <h2>Level ${g.player.level}</h2>
      <p>You grow stronger. Choose one.</p>
      <div class="perks">${perks.map((k, i) => `<button class="perk" data-i="${i}"><kbd>${i + 1}</kbd><b>${esc(k.name)}</b><span>${esc(k.desc)}</span>${g.s.perksTaken[k.id] ? `<span style="color:var(--dim);font-size:13px">Taken ${g.s.perksTaken[k.id]}×</span>` : ''}</button>`).join('')}</div>`,
    (e) => { const n = sheetDigit(e); if (n >= 1 && n <= perks.length) pick(n - 1); }, false);
    for (const b of document.querySelectorAll('.perk')) b.onclick = () => pick(Number(b.dataset.i));
  }

  // ---------- shrine altars and other one-off choices (game.s.pendingChoice) ----------
  // Number keys pick an option (1-9, then a, b, c... past nine: choiceKey); Esc
  // (or the last button) walks away and leaves it for later.
  showChoice() {
    const g = this.game, c = g.s.pendingChoice;
    if (!c) return;
    // A parley (src/remnants.js) stays open after a trade or a refusal: closing
    // redraws it with the stock as it is now and what was said (c.note).
    const pick = (i) => { g.choose(i); if (!g.s.pendingChoice || g.s.pendingChoice.kind === 'parley') this.closeModal(); };
    const leave = () => { g.declineChoice(); this.closeModal(); };
    // The Dawnstone (group 7): the stone stays lifted, so there is no walking
    // away. Esc takes END HERE, and the button says so.
    const stone = c.kind === 'dawnstone';
    const leaveLabel = stone ? `End here${c.options.length > 1 ? ' (the default)' : ''}` : 'Walk away';
    this.openModal(`
      <h2${stone ? ' class="stone-title"' : ''}>${stone ? '<span class="stone-glyph">✹</span> ' : ''}${esc(c.title || 'Choose')}</h2>
      <p>${esc(c.text || '')}</p>
      ${c.note ? `<p class="c-amber">${esc(c.note)}</p>` : ''}
      ${stone ? '<p class="stone-note">Time stands still until you choose. Whatever you pick, lifting the stone has already won the night.</p>' : ''}
      <div class="perks${stone ? ' stone' : ''}${c.options.length > 4 ? ' list' : ''}">${c.options.map((o, i) => `<button class="perk" data-i="${i}"><kbd>${choiceKey(i)}</kbd><b>${esc(o.name)}</b><span>${esc(o.desc)}</span></button>`).join('')}</div>
      <div class="btns"><button class="btn" id="c-leave"><kbd>Esc</kbd> ${leaveLabel}</button></div>`,
    (e) => {
      if (e.key === 'Escape') { e.preventDefault(); leave(); return; }
      if (/^Numpad/.test(e.code || '')) return; // a numpad key picks nothing in a sheet (as sheetDigit)
      const n = choiceIndex(e.key); if (n >= 0 && n < c.options.length) pick(n);
    }, false);
    for (const b of document.querySelectorAll('.perk')) b.onclick = () => pick(Number(b.dataset.i));
    $('c-leave').onclick = leave;
  }

  // The pack as the pack and shop screens list it: what you are using first, in
  // slot order (weapon, armour, rings, charm, lens), then the rest by kind
  // (PACK_GROUPS), each kind in the order it lies in the pack.
  // Display order only: each item keeps its letter, its place in player.inv.
  inUseFirst(list) {
    const g = this.game, slot = (it) => EQUIP_SLOTS.findIndex((k) => g.player.equip[k] === it.id);
    const worn = list.filter((it) => g.isEquipped(it)).sort((a, b) => slot(a) - slot(b));
    const rest = list.filter((it) => !g.isEquipped(it)), at = (it) => packGroup(g.idef(it).kind);
    return [...worn, ...rest.map((it, i) => [it, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(([it]) => it)];
  }
  // Scroll a chosen row into its list's view, with its kind's heading when it is
  // the first under one (the heading first, so the row stays in view).
  showRow(row) {
    if (!row) return;
    const head = row.previousElementSibling;
    if (head?.classList.contains('grp')) head.scrollIntoView?.({ block: 'nearest' });
    row.scrollIntoView?.({ block: 'nearest' });
  }
  // The slot an item is worn in, as a word ('weapon', 'ring'), or '' if it is not worn.
  slotWord(it) {
    const k = EQUIP_SLOTS.find((s) => this.game.player.equip[s] === it.id);
    return k ? SLOT_NAMES[k] || k : '';
  }
  // Rows under small headings: "In use", then one per kind ("Potions", "Scrolls"...).
  // row(item, i) is one row's HTML; i is its place in `list` (already inUseFirst).
  groupedRows(list, row) {
    const g = this.game;
    let last = null;
    return list.map((it, i) => {
      const head = g.isEquipped(it) ? 'In use' : PACK_GROUPS[packGroup(g.idef(it).kind)].name;
      const out = (head !== last ? `<div class="grp">${esc(head)}</div>` : '') + row(it, i);
      last = head;
      return out;
    }).join('');
  }

  showInventory(mode = 'use', selectId = null) {
    const g = this.game; if (!g || g.s.over) return;
    if (this.targeting) this.endTarget();
    const inv = g.player.inv;
    if (!inv.length) { g.msg('Your pack is empty.', 'dim'); this.after(); return; }
    // Zapping lists only wands and staves; using and throwing list everything.
    // Items keep the letters they have in the side panel.
    const zappy = (it) => ['wand', 'staff'].includes(g.idef(it).kind);
    const list = this.inUseFirst(mode === 'zap' ? inv.filter(zappy) : inv.slice());
    if (mode === 'zap') {
      if (!list.length) { g.msg('You have no wand or staff to zap.', 'dim'); this.after(); return; }
      if (list.length === 1) { this.startZap(list[0].id); return; }
    }
    // Opened from the side panel: that item. Otherwise the first thing you could
    // use, not the weapon in your hand (whose button would be Remove).
    let sel = selectId != null ? Math.max(0, list.findIndex((it) => it.id === selectId)) : Math.max(0, list.findIndex((it) => !g.isEquipped(it)));
    // Throwing opens on something made to be thrown (a flask, a dart), never on a
    // potion you know (Enter would have thrown your healing: the fun test after the sweep).
    if (mode === 'throw' && selectId == null) sel = throwPick(list, (it) => g.idef(it), (it) => g.isEquipped(it), (it) => g.isKnown(it), sel);
    packLetters(inv);
    const letter = (it) => it.letter;
    const verb = (it) => {
      const d = g.idef(it);
      if (slotsFor(d.kind).length) return g.isEquipped(it) ? 'Remove' : d.kind === 'weapon' ? 'Wield' : d.kind === 'lens' ? 'Fit' : 'Wear';
      return { potion: 'Drink', scroll: 'Read', oil: 'Refill lantern', wand: 'Zap', staff: 'Zap', ammo: 'Ready' }[d.kind] || 'Use';
    };
    const draw = () => {
      const it = list[sel], d = it && g.idef(it);
      const known = it && g.isKnown(it);
      const refocus = $('sheet').contains(document.activeElement);
      const facts = it ? this.itemFacts(it, known) : '';
      $('sheet').innerHTML = `
        <h2>${{ throw: 'Throw what?', zap: 'Zap which wand or staff?' }[mode] || 'Your pack'}</h2>
        <div class="inv">
          <div class="list">${this.groupedRows(list, (x, i) => `<button class="row${i === sel ? ' sel' : ''}${g.isEquipped(x) ? ' eq' : ''}" data-i="${i}" data-id="${x.id}"${i === sel ? ' aria-current="true"' : ''}><span class="g" style="color:${g.itemColour(x)}">${esc(g.idef(x).glyph)}</span><span class="nm">${esc(g.itemName(x))}</span><span class="r">${g.isEquipped(x) ? `<span class="tag">${esc(this.slotWord(x))}</span>` : ''}${letter(x)}</span></button>`)}</div>
          <div class="detail">${it ? `
            <h3><span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span><span id="i-sel">${esc(g.itemName(it))}</span></h3>
            ${facts ? `<p class="k">${facts}</p>` : ''}
            ${dropAsk === it.id ? `<p class="drop-ask" role="alert" style="color:var(--amber,#ffb860)">Drop ${esc(theName(g.itemName(it, false)))} you are ${g.idef(it).kind === 'weapon' ? 'wielding' : 'wearing'}? Drop again to let it go.</p>` : ''}
            ${mode === 'use' ? this.compareHtml(it, known) : ''}
            <p>${esc(known ? d.desc : 'You don’t know what this does yet. Use it to find out, or throw it at something.')}</p>
            <div class="btns">
              ${mode === 'throw' ? '<button class="btn main" id="i-throw" aria-describedby="i-sel"><kbd>Enter</kbd> Throw</button>' : `<button class="btn main" id="i-use" aria-describedby="i-sel"><kbd>Enter</kbd> ${verb(it)}</button><button class="btn" id="i-throw"><kbd>T</kbd> Throw</button>`}
              <button class="btn" id="i-drop"><kbd>D</kbd> ${dropAsk === it.id ? 'Yes, drop it' : 'Drop'}</button>
              <button class="btn" id="i-close"><kbd>Esc</kbd> Close</button>
            </div>` : ''}</div>
        </div>
        <p style="color:var(--dim);font-size:14px"><span class="kb-only">Press an item’s letter (or use the arrow keys) to choose it. Esc closes. </span>${inv.length} of ${INV_MAX} slots used.</p>`;
      for (const b of document.querySelectorAll('.inv .row')) b.onclick = () => { sel = Number(b.dataset.i); draw(); };
      const use = $('i-use'), thr = $('i-throw'), drop = $('i-drop');
      if (use) use.onclick = () => doUse();
      if (thr) thr.onclick = () => doThrow();
      if (drop) drop.onclick = () => doDrop();
      $('i-close').onclick = () => this.closeModal();
      this.labelSheet();
      this.showRow(document.querySelector('.inv .row.sel'));
      if (refocus || first) this.focusSheet();
      first = false;
    };
    let first = true;
    const doUse = () => {
      const it = list[sel];
      if (zappy(it)) { this.closeModal(); this.startZap(it.id); return; }
      if (this.askRingSlot(it)) return;
      this.closeModal(); g.useItem(it.id); this.after();
    };
    const doThrow = () => { const it = list[sel]; this.closeModal(); this.startThrow(it.id); };
    // Dropping what you wear or wield asks first (P3): Drop again to let it go.
    let dropAsk = null;
    const doDrop = () => {
      const it = list[sel];
      if (g.isEquipped(it) && dropAsk !== it.id && !g.isStuck?.(it)) { dropAsk = it.id; draw(); return; }
      this.closeModal(); g.drop(it.id); this.after();
    };
    this.openModal('', (e) => {
      // The key that opened the menu (i, z or t, or the key you chose for it) closes it,
      // unless it is also the letter of an item here.
      const own = { use: 'inv', zap: 'zap', throw: 'throw' }[mode];
      const hit = e.key.length === 1 ? byLetter(inv, e.key) : null;
      const byLetterAt = hit ? list.indexOf(hit) : -1;
      if (e.key === 'Escape' || (this.keymap[e.key] === own && byLetterAt < 0)) { e.preventDefault(); this.closeModal(); return; }
      if (e.key === 'Enter') { e.preventDefault(); mode === 'throw' ? doThrow() : doUse(); return; }
      if (e.key === 'T') { doThrow(); return; }
      if (e.key === 'D') { doDrop(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(list.length - 1, sel + 1); draw(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); return; }
      if (byLetterAt >= 0) {
        sel = byLetterAt;
        if (mode === 'throw') doThrow(); else if (mode === 'zap') doUse(); else draw();
      }
    });
    draw();
  }

  // Putting on a ring while both ring slots are full: ask which ring comes off.
  // Returns true when it asked (the choice then does the rest).
  askRingSlot(it) {
    const g = this.game, slots = slotsFor(g.idef(it).kind);
    if (slots.length < 2 || g.isEquipped(it) || slots.some((k) => !g.player.equip[k])) return false;
    const worn = slots.map((k) => g.equipped(k));
    // A cursed ring cannot come off, so it is no choice: with one, the new ring
    // goes on the other hand; with two, toggleEquip says why it cannot.
    if (worn.some((w) => g.isStuck?.(w))) return false;
    const pick = (i) => { this.closeModal(); g.toggleEquip(it.id, slots[i]); this.after(); };
    this.openModal(`
      <h2>Which ring comes off?</h2>
      <p>You wear a ring on each hand. Put on your ${esc(g.itemName(it))} in place of:</p>
      <div class="perks">${worn.map((w, i) => `<button class="perk" data-i="${i}"><kbd>${i + 1}</kbd><b>${esc(g.itemName(w))}</b><span>${esc(g.isKnown(w) ? g.idef(w).desc || '' : '')}</span></button>`).join('')}</div>
      <div class="btns"><button class="btn" id="r-keep"><kbd>Esc</kbd> Keep both</button></div>`,
    (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this.closeModal(); return; }
      const n = sheetDigit(e); if (n >= 1 && n <= worn.length) pick(n - 1);
    });
    for (const b of document.querySelectorAll('.perk')) b.onclick = () => pick(Number(b.dataset.i));
    $('r-keep').onclick = () => this.closeModal();
    return true;
  }

  // ---------- comparing gear (the pack and shop panels) ----------
  // What putting on `it` would do to the numbers on the side panel, in place of
  // what you wear in its slot (or each ring, when both hands are full). Worked
  // out by game.stats() with the piece swapped in for a moment, so every bonus
  // counts as it does when worn. A piece you have not tried (or do not know)
  // counts as its kind alone: no plus, affix or curse is given away.
  // null for what cannot be worn or is worn already; else [{ slot, old, stuck, rows }].
  gearCompare(it, known = true) {
    const g = this.game, p = g.player;
    const slots = slotsFor(g.idef(it).kind).filter((k) => k in p.equip);
    if (!slots.length || g.isEquipped(it)) return null;
    const free = slots.find((k) => !p.equip[k]);
    const probe = { ...it, id: -1 };
    if (it.veiled || !known) { probe.ench = 0; delete probe.affix; delete probe.cursed; delete probe.veiled; } // stats() reads ench as a number
    const now = g.stats(), inv0 = p.inv, eq0 = p.equip;
    return (free ? [free] : slots).map((slot) => {
      const old = g.equipped(slot);
      let then;
      try {
        p.inv = [...inv0.filter((x) => x !== it), probe];
        p.equip = { ...eq0, [slot]: probe.id };
        then = g.stats();
      } finally { p.inv = inv0; p.equip = eq0; }
      return { slot, old, stuck: !!old && !!g.isStuck?.(old), rows: gearRows(now, then) };
    });
  }
  // The comparison as HTML: one line per slot it could go in.
  compareHtml(it, known = true) {
    const g = this.game, cmp = this.gearCompare(it, known);
    if (!cmp) return '';
    return cmp.map(({ slot, old, stuck, rows }) => {
      const where = old ? `In place of your ${esc(g.itemName(old))}` : slot === 'weapon' ? 'In place of your bare hands' : `In your empty ${esc(SLOT_NAMES[slot] || slot)} slot`;
      if (stuck) return `<p class="cmp"><span class="k">${where}:</span> it is cursed and will not come off.</p>`;
      const body = rows.length
        ? rows.map(gearRowHtml).join(' · ')
        : '<span class="k">no change to damage, accuracy, dodge, armour, crit or sight</span>';
      return `<p class="cmp"><span class="k">${where}:</span> ${body}</p>`;
    }).join('');
  }

  // One line of numbers about an item, for the pack and shop panels.
  // The facts line, then what an affix, a downside, an untried piece or a curse
  // adds (src/curses.js gearNotes).
  itemFacts(it, known) {
    const base = this.baseFacts(it, known), notes = this.game.gearNotes?.(it) || '';
    return [base, esc(notes)].filter(Boolean).join(' · ');
  }
  baseFacts(it, known) {
    const d = this.game.idef(it);
    if (d.kind === 'weapon' && d.launcher) return `Shoots ${AMMO_NAMES[d.launcher] || d.launcher} · range ${d.range ?? 8} · shot damage +${(d.shotBonus || 0) + (it.veiled ? 0 : it.ench || 0)}${d.reload ? ' · slow to reload' : ''} · melee ${diceRange(d.dmg).join('-')}`;
    if (d.kind === 'ammo') return `Shot damage ${diceRange(d.dmg).join('-')}${d.fire ? ' · sets things alight' : ''} · about ${Math.round((d.recover ?? 0.5) * 100)}% can be picked up after a miss`;
    const e = it.veiled ? 0 : it.ench || 0; // an untried piece hides its plus
    if (d.kind === 'weapon') return `Damage ${diceRange(d.dmg).map((v) => v + e).join('-')} · accuracy ${d.acc >= 0 ? '+' : ''}${d.acc + e * 3}${d.art ? ` · ${esc(this.game.artText?.(d) || '')}` : ''}`;
    if (d.kind === 'armour') return `Armour ${d.ac + e} · dodge ${d.dodge}`;
    if (d.kind === 'lens') return `Lens: one at a time, over your lantern glass · ${lensFacts(d)}`;
    if (d.kind === 'ring') return 'Ring: you can wear two at once (two of the same count once)';
    if (d.kind === 'charm') return `Charm: one at a time${d.relic ? ' · a relic' : ''}`;
    const shape = () => `${{ bolt: 'bolt', beam: 'beam, passes through', ball: `bursts, radius ${d.radius ?? 1}`, dig: 'digs through rock' }[d.shape || 'bolt'] || d.shape} · range ${d.range ?? 8}`;
    if (d.kind === 'wand' && known) return `${it.charges} charge${it.charges === 1 ? '' : 's'} · ${shape()}`;
    if (d.kind === 'staff') return `Staff: ${esc(this.game.staffFacts(it))} · ${shape()}`;
    return '';
  }

  // ---------- shops and your stash (game.s.shop) ----------
  // Two lists side by side: the shop's shelves (or your chest at home) and your
  // pack. Arrows move, Left/Right (or Tab) switch lists, Enter buys or sells
  // (puts in or takes out), number keys pay for a service, Esc walks out.
  showShop() {
    const g = this.game, id = g.s.shop, shop = g.shopDef(id);
    if (!shop) { g.leaveShop(); return; }
    if (shop.board) { this.showBoard(); return; }
    const home = !!shop.stash, p = g.player;
    const lists = { left: () => (home ? g.stash() : g.shopStock(id)), right: () => this.inUseFirst(p.inv) };
    // What you are using is never sold from under you: take it off first (the
    // Take it off button, or the pack screen). Your chest takes it as before.
    const inUse = (it, s) => !home && s === 'right' && g.isEquipped(it);
    let side = home || !lists.left().length ? 'right' : 'left';
    const sel = { left: 0, right: 0 };
    let note = '', said = '', saidKey = null;
    const noteOf = (v) => { try { return v.note ? v.note(g) : ''; } catch { return ''; } }; // a service's own price text (Ama's blessings)
    const svcs = (shop.services || []).filter((v) => { try { return !v.shown || v.shown(g); } catch { return false; } }); // `shown`: a service not open yet (the candle wall's rites)
    const labelled = (it) => (home ? g.isKnown(it) : g.shelfKnown(it));
    const nameOf = (it, s) => esc(g.itemName(it, true, s === 'left' && !home ? g.shelfKnown(it) : g.isKnown(it)));
    const colourOf = (it, s) => (s === 'left' && !home && !g.isKnown(it) ? '#d8d0c0' : g.itemColour(it));
    const price = (it, s) => {
      if (home) return '';
      if (s === 'left') {
        // Say what the price buys: a bundle of ammunition, or one of a stack.
        const lot = g.buyLot(it), c = g.buyPrice(it, id) * lot;
        const unit = lot > 1 ? `<small>/${lot}</small>` : it.qty > 1 ? '<small> each</small>' : '';
        return `<span class="${c > (p.gold || 0) ? 'dear' : ''}">${c}${unit}</span>`;
      }
      if (inUse(it, s)) return `<span class="tag">${esc(this.slotWord(it))}</span><span class="iu">in use</span>`;
      const c = g.sellPrice(it, id);
      return c ? `+${c}` : '<span class="no">—</span>';
    };
    const rows = (s) => {
      const list = lists[s]();
      if (!list.length) return `<div class="empty">${s === 'left' ? (home ? 'The chest is empty.' : shop.stall ? (shop.trade ? 'No shelf at a stall: they trade like for like (below).' : 'No shelf at a stall: see what they offer below.') : 'Sold out until your next trip down.') : 'Your pack is empty.'}</div>`;
      const row = (it, i) => `<button class="row${s === side && i === sel[s] ? ' sel' : ''}${s === 'right' && g.isEquipped(it) ? ' eq' : ''}" data-side="${s}" data-i="${i}"${s === side && i === sel[s] ? ' aria-current="true"' : ''}><span class="g" style="color:${colourOf(it, s)}">${esc(g.idef(it).glyph)}</span><span class="nm">${nameOf(it, s)}</span><span class="r">${home && s === 'right' && g.isEquipped(it) ? `<span class="tag">${esc(this.slotWord(it))}</span>` : ''}${price(it, s)}</span></button>`;
      return s === 'right' ? this.groupedRows(list, row) : list.map(row).join('');
    };
    const act = () => {
      const list = lists[side](), it = list[sel[side]];
      if (!it) return;
      if (inUse(it, side)) { note = g.isStuck?.(it) ? `${g.cap(g.yourItem(it))} is cursed: it will not come off to be sold.` : `You are using ${g.yourItem(it)}. Take it off first if you mean to sell it.`; draw(); this.say(note); return; }
      const seq = g.msgCount;
      if (home) (side === 'left' ? g.stashTake(it.id) : g.stashPut(it.id));
      else if (side === 'left') g.buy(id, it.id);
      else if (!g.sell(id, it.id)) g.msg(`${shop.keeper || 'The keeper'} won’t buy that.`, 'dim');
      note = g.msgCount !== seq ? g.s.log[g.s.log.length - 1].text : '';
      sel[side] = Math.max(0, Math.min(sel[side], lists[side]().length - 1));
      this.after(); draw();
    };
    // Take off the piece chosen in your pack, and keep it chosen where it moves to.
    const takeOff = () => {
      const it = lists.right()[sel.right];
      if (!it || !inUse(it, 'right') || g.isStuck?.(it)) return;
      const seq = g.msgCount;
      g.toggleEquip(it.id);
      // A turn spent (act) counts as walking out of the shop; we are still in its doorway.
      if (!g.s.shop && g.shopAt(p.x, p.y)?.id === id) g.s.shop = id;
      note = g.msgCount !== seq ? g.s.log[g.s.log.length - 1].text : '';
      sel.right = Math.max(0, lists.right().indexOf(it));
      this.after(); draw();
    };
    const pay = (k) => {
      const svc = svcs[k]; if (!svc) return;
      const seq = g.msgCount;
      if (!g.service(id, svc.id) && svc.cost(g) == null) g.msg(svc.refuse?.(g) || `${shop.keeper} shakes their head: you don’t need that now.`, 'dim');
      // A service that asks you to choose (the candle wall's rites): the choice
      // shows instead, and the shop comes back once it is made or walked away from.
      if (g.s.pendingChoice) { this.onModalClose = null; this.closeModal(); return; }
      note = g.msgCount !== seq ? g.s.log[g.s.log.length - 1].text : '';
      this.after(); draw();
    };
    const draw = () => {
      const refocus = $('sheet').contains(document.activeElement);
      const list = lists[side](), it = list[sel[side]];
      const d = it && g.idef(it), known = it && (side === 'left' ? labelled(it) : g.isKnown(it));
      const facts = it ? this.itemFacts(it, known) : '';
      let verb = '', cost = 0, can = true;
      if (it && home) verb = side === 'left' ? 'Take' : 'Put in the chest';
      else if (it && side === 'left') { const lot = g.buyLot(it); cost = g.buyPrice(it, id) * lot; verb = `Buy ${lot > 1 ? lot + ' ' : ''}for ${cost} gold`; can = cost <= (p.gold || 0); }
      else if (it && inUse(it, side)) { verb = g.isStuck?.(it) ? 'Cursed: it will not come off' : 'In use: take it off first'; can = false; }
      else if (it) { cost = g.sellPrice(it, id); verb = cost ? `Sell for ${cost} gold` : 'Not wanted here'; can = cost > 0; }
      const canTakeOff = it && inUse(it, side) && !g.isStuck?.(it);
      const stashFull = home && side === 'right' && it && !g.stashFits(it);
      // What the arrow keys chose, read out (focus stays on the dialog).
      said = it ? `${g.itemName(it, true, side === 'left' && !home ? g.shelfKnown(it) : g.isKnown(it))}, ${stashFull ? 'the chest is full' : verb}` : 'Nothing here.';
      $('sheet').innerHTML = `
        <div class="shop-head"><h2 style="color:${shop.colour}">${esc(shop.name)}</h2><span class="purse">${p.gold || 0} gold</span></div>
        <p class="greet">${esc(shop.greet || '')}</p>
        ${shop.candles ? candleWallHtml(g) : ''}
        <div class="trade">
          <div><h3>${home ? `Your chest <small>${g.stash().length} / ${STASH_MAX}</small>` : `For sale${shop.keeper ? ` <small>from ${esc(shop.keeper)}</small>` : ''}`}</h3><div class="list">${rows('left')}</div></div>
          <div><h3>Your pack <small>${p.inv.length} / ${INV_MAX}${home ? '' : ' · what they pay'}</small></h3><div class="list">${rows('right')}</div></div>
        </div>
        <div class="detail">${it ? `
          <h3><span class="g" style="color:${colourOf(it, side)}">${esc(d.glyph)}</span>${nameOf(it, side)}</h3>
          ${facts ? `<p class="k">${facts}</p>` : ''}
          ${this.compareHtml(it, known)}
          <p>${esc(known ? d.desc : 'You don’t know what this does yet.')}</p>` : '<p class="k">Nothing chosen.</p>'}
          ${note ? `<p class="note">${esc(note)}</p>` : ''}
        </div>
        <p class="hint"><span class="kb-only">Arrows choose, <kbd>←</kbd> <kbd>→</kbd> switch between ${home ? 'chest' : 'shop'} and pack.</span>${home ? '' : ' Prices in gold.'}</p>
        <div class="btns sticky">
          ${it ? `<button class="btn main" id="s-act"${can && !stashFull ? '' : ' disabled'}><kbd>Enter</kbd> ${esc(stashFull ? 'The chest is full' : verb)}</button>` : ''}
          ${canTakeOff ? '<button class="btn" id="s-off"><kbd>R</kbd> Take it off</button>' : ''}
          ${svcs.map((v, k) => { const c = v.cost(g); return `<button class="btn svc" data-k="${k}" title="${esc(v.desc || '')}"${c == null || c > (p.gold || 0) ? ' disabled' : ''}><kbd>${k + 1}</kbd> ${esc(v.name)}${noteOf(v) ? ` <small>(${esc(noteOf(v))})</small>` : c == null ? ' <small>(not needed)</small>' : c ? ` <small>${c} gold</small>` : ' <small>free</small>'}</button>`; }).join('')}
          <button class="btn" id="s-leave"><kbd>Esc</kbd> Leave</button>
        </div>`;
      for (const b of document.querySelectorAll('.trade .row')) b.onclick = () => { side = b.dataset.side; sel[side] = Number(b.dataset.i); note = ''; draw(); };
      for (const b of document.querySelectorAll('.btn.svc')) b.onclick = () => pay(Number(b.dataset.k));
      if ($('s-act')) $('s-act').onclick = act;
      if ($('s-off')) $('s-off').onclick = takeOff;
      $('s-leave').onclick = () => this.closeModal();
      this.labelSheet();
      this.showRow(document.querySelector('.trade .row.sel'));
      // Keep focus on the dialog itself, so Enter always means buy or sell (not a focused button).
      if (refocus || first) { $('sheet').tabIndex = -1; $('sheet').focus({ preventScroll: true }); }
      // A new choice is read out whatever chose it (walking in, a buy or sale that used
      // the last one up, a click), after the greeting or what just happened.
      const key = `${side}|${it?.id ?? ''}`;
      if (key !== saidKey) { saidKey = key; this.say([first ? $('sr-log').textContent : note, said].filter(Boolean).join(' ')); }
      first = false;
    };
    let first = true;
    this.openModal('', (e) => {
      const list = lists[side]();
      if (e.key === 'Escape') { e.preventDefault(); this.closeModal(); return; }
      if (e.key === 'Enter') { e.preventDefault(); act(); return; }
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); takeOff(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel[side] = Math.max(0, Math.min(list.length - 1, sel[side] + (e.key === 'ArrowDown' ? 1 : -1))); note = ''; draw(); this.say(said); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); side = e.key === 'ArrowLeft' ? 'left' : 'right'; note = ''; draw(); this.say(`${side === 'right' ? 'Your pack' : home ? 'Your chest' : 'For sale'}. ${said}`); return; }
      const n = sheetDigit(e);
      if (n >= 1 && n <= svcs.length) pay(n - 1);
    });
    $('sheet').classList.add('wide');
    this.onModalClose = () => g.leaveShop();
    draw();
  }

  // ---------- the bounty board (src/bounties.js) ----------
  // Number keys take an offer, Enter collects rewards, Esc walks away.
  showBoard() {
    const g = this.game, shop = g.shopDef(g.s.shop);
    let note = '';
    const did = (fn) => {
      // The button pressed is drawn again: focus goes to its new copy (the next offer, when
      // it was taken), else to the dialog, never to the page behind.
      const a = document.activeElement, again = a?.id ? '#' + CSS.escape(a.id) : a?.dataset?.i != null ? `.perk[data-i="${CSS.escape(a.dataset.i)}"]` : null;
      const seq = g.msgCount; fn(); note = g.msgCount !== seq ? g.s.log[g.s.log.length - 1].text : ''; this.boardArmed.clear(); this.after(); draw();
      if (!$('modal').hidden && !$('sheet').contains(document.activeElement)) { const el = again && $('sheet').querySelector(again); (el && !el.disabled ? el : $('sheet')).focus({ preventScroll: true }); }
    };
    // Each posted contract keeps the number it had when the board opened, so
    // taking one does not renumber the rest (Playability P10: "pressed 3 and nothing happened").
    const nums = new Map(g.bounties().offers.map((c, i) => [c, i + 1]));
    const numOf = (c) => nums.get(c) || (nums.set(c, Math.max(0, ...nums.values()) + 1), nums.get(c));
    const draw = () => {
      const B = g.bounties(), p = g.player;
      const full = B.active.length >= 2;
      const standing = g.standingBounties?.() || [];
      const ready = [...B.active, ...standing].filter((c) => g.bountyProgress(c).done).length;
      const led = g.ledgerHead?.(); // long game III: what Odalys calls you (src/ledger.js)
      const offer = (c, i) => `<button class="perk" data-i="${i}"${full ? ' disabled' : ''}><kbd>${numOf(c)}</kbd><b>${esc(g.bountyTitle(c))}</b><span>${esc(c.note || '')}</span><span class="k">Reward: ${esc(g.bountyReward(c))}</span></button>`;
      // Giving up is for good, so it takes two presses: the first arms the button.
      const held = (c) => {
        const pr = g.bountyProgress(c), armed = this.boardArmed.has(c.id);
        const label = armed ? (pr.done ? 'Really? You haven’t collected this one yet' : 'Really give up?') : 'Give up';
        return `<li><b>${esc(g.bountyTitle(c))}</b> <span class="${pr.done ? 'good' : 'k'}">${pr.done ? 'done: collect your reward' : `${pr.have} / ${pr.need}`}</span> <small>(${esc(g.bountyReward(c))})</small> <button class="btn mini${armed ? ' armed' : ''}" data-drop="${esc(c.id)}">${label}</button></li>`;
      };
      $('sheet').innerHTML = `
        <div class="shop-head"><h2 style="color:${shop.colour}">${esc(shop.name)}</h2><span class="purse">${p.gold || 0} gold</span></div>
        <p class="greet">${esc(shop.greet || '')}</p>
        ${led ? `<p class="ledger-standing"><b>${esc(led.head)}</b><br><small class="k">${esc(led.next)}</small></p>` : ''}
        <h3>Posted ${full ? '<small>(you already hold two contracts)</small>' : ''}</h3>
        ${B.offers.length ? `<div class="perks">${B.offers.map(offer).join('')}</div>` : '<p class="k">Nothing new posted. Come back after your next trip down.</p>'}
        ${standing.length ? `<h3>${esc(CARRIED_TEXT.standingHead)}</h3><ul class="effects">${standing.map((c) => { const pr = g.bountyProgress(c); return `<li><b>${esc(g.bountyTitle(c))}</b> <small>(${esc(g.bountyReward(c))})</small> <span class="state ${pr.done ? 'good' : 'k'}">${pr.done ? 'Done: collect your reward' : 'Not yet: the lantern is still carried'}</span><br><small class="k">${esc(c.note || '')}</small></li>`; }).join('')}</ul>` : ''}
        <h3>Your contracts</h3>
        ${B.active.length ? `<ul class="effects">${B.active.map(held).join('')}</ul>` : '<p class="k">None. Take up to two.</p>'}
        <div class="btns">
          <button class="btn main" id="b-claim"${ready ? '' : ' disabled'}><kbd>Enter</kbd> Collect rewards${ready ? ` (${ready})` : ''}</button>
          <button class="btn" id="b-leave"><kbd>Esc</kbd> Leave</button>
        </div>
        ${note ? `<p class="note">${esc(note)}</p>` : ''}`;
      for (const b of document.querySelectorAll('.perk')) b.onclick = () => did(() => g.acceptBounty(Number(b.dataset.i)));
      for (const b of document.querySelectorAll('[data-drop]')) b.onclick = () => {
        const id = b.dataset.drop;
        if (!this.boardArmed.has(id)) { this.boardArmed.add(id); draw(); $('sheet').querySelector(`[data-drop="${CSS.escape(id)}"]`)?.focus(); return; }
        this.boardArmed.delete(id);
        did(() => g.dropBounty(id));
      };
      $('b-claim').onclick = () => did(() => g.claimBounties());
      $('b-leave').onclick = () => this.closeModal();
      this.labelSheet();
    };
    this.openModal('', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this.closeModal(); return; }
      // Enter while a Give up is armed confirms that (even if focus has wandered off the button).
      if (e.key === 'Enter') { e.preventDefault(); const armed = [...this.boardArmed][0]; if (armed) { $('sheet').querySelector(`[data-drop="${CSS.escape(armed)}"]`)?.click(); return; } did(() => g.claimBounties()); return; }
      const n = sheetDigit(e), k = g.bounties().offers.findIndex((c) => numOf(c) === n);
      if (n >= 1 && k >= 0) did(() => g.acceptBounty(k));
    });
    $('sheet').classList.add('wide');
    this.onModalClose = () => g.leaveShop();
    this.boardArmed = new Set();
    draw();
    // Focus the dialog itself, so focus never starts on a button that gives up a contract.
    $('sheet').tabIndex = -1; $('sheet').focus({ preventScroll: true });
  }

  showGameOver() {
    if (this.chronUnsaved) this.storeChronicle(); // the night would not fit: try again
    const g = this.game, s = g.summary();
    const kills = Object.entries(g.s.stats.kills).sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([id, n]) => `<tr><td>${esc(this.reg.monster[id]?.name || id)}</td><td class="n">${n}</td></tr>`).join('');
    const who = s.name || 'You', kin = this.buildLabel({ ancestry: g.s.ancestry, calling: g.s.kit, loadout: g.s.loadout });
    // The Dawn Road (group 7): a dawn win, or a win that fell on the road home.
    const fell = s.ending === 'road' ? g.s.dawn?.fell : null;
    const title = s.dawn ? 'Dawn over Emberwell' : s.keeper ? KEEPER_TEXT.title : s.won ? 'The Dawnstone is yours' : `${esc(who)} died in ${esc(g.depthName(s.depth, true))}`;
    const turns = `${s.turn} turn${s.turn === 1 ? '' : 's'}`;
    const line = (kin ? `${esc(who)}, ${esc(withArticle(kin))}. ` : '') + (s.dawn
      ? `${s.name ? esc(s.name) + ' carried' : 'You carried'} the Dawnstone up every depth to Emberwell after ${turns}, and the city saw its first morning in an age. A dawn win: the score counts double.`
      : s.keeper ? KEEPER_TEXT.line(s.name ? esc(s.name) : '', turns)
      : fell ? `${s.name ? esc(s.name) + ' lifted' : 'You lifted'} the Dawnstone and won the night, then fell on the road home in ${esc(g.depthName(fell.depth, true))}${fell.by ? ` to ${esc(causeName(fell.by))}` : ''}, after ${turns}. The win stands.`
      : s.won
      ? `${s.name ? esc(s.name) + ' carried' : 'You carried'} the light out of the dark after ${turns}.`
      : `Killed by ${esc(s.deathBy ? causeName(s.deathBy) : 'the dark')} after ${s.turn} turn${s.turn === 1 ? '' : 's'}.`);
    // The same character as this run (older saves made before characters: the last one made).
    const b = g.s.build ? { ...g.s.build, attr: { ...g.s.build.attr }, name: g.player.name } : this.lastBuild();
    const fresh = () => this.showNightCard(() => this.showCreate({ begin: (b) => this.startOver(() => this.newRun(undefined, b)), back: () => this.showGameOver() }));
    const same = () => this.startOver(() => this.newRun(s.seed, b)); // another window may have a descent going
    this.openModal(`
      <h2>${title}</h2>
      <p>${line}</p>
      <div class="cols">
        <table><tbody>
          <tr><td>Deepest depth</td><td class="n">${esc(s.deepestName || '')} · ${s.deepest} of ${MAX_DEPTH}</td></tr>
          <tr><td>Character level</td><td class="n">${s.level}</td></tr>
          <tr><td>Monsters slain</td><td class="n">${s.kills}</td></tr>
          <tr><td>Gold found</td><td class="n">${s.gold}</td></tr>
          <tr><td>Damage dealt / taken</td><td class="n">${g.s.stats.dmgDealt} / ${g.s.stats.dmgTaken}</td></tr>
          ${g.lampsLit ? `<tr><td>City lamps relit</td><td class="n">${g.lampsLit()}</td></tr>` : ''}
          ${g.s.landmarks ? `<tr><td>Landmarks found</td><td class="n">${g.s.landmarks.length}</td></tr>` : ''}
          ${g.s.tier ? `<tr><td>${esc(TIER_TEXT.sheet)}</td><td class="n">${TIER_TEXT.record(g.s.tier)} · score +${Math.round(100 * TIER.scoreStep * g.s.tier)}%</td></tr>` : ''}
          <tr><td><b>Score</b></td><td class="n"><b>${s.score}</b></td></tr>
        </tbody></table>
        <table><thead><tr><th>Slain</th><th></th></tr></thead><tbody>${kills || '<tr><td>Nothing.</td><td></td></tr>'}</tbody></table>
      </div>
      ${this.flameLine(g)}
      ${this.newlyUnlocked?.length || this.newKits?.length ? `<p class="unlock">Unlocked: <b>${[...(this.newlyUnlocked || []).map((k) => `${esc(k.name)} (${this.reg.calling[k.id] === k ? 'calling' : 'ancestry'})`), ...(this.newKits || []).map((o) => `${esc(o.loadout.name)} (${esc(o.calling.name.toLowerCase())}’s kit)`)].join(', ')}</b>. Choose ${(this.newlyUnlocked?.length || 0) + (this.newKits?.length || 0) > 1 ? 'one' : 'it'} when you make your next character.</p>` : ''}
      ${this.chronNewer ? `<p class="unlock bad">This night is not added to your Chronicle. ${NEWER_CHRONICLE_NOTE}</p>` : ''}
      ${this.chronUnsaved && storageWorks ? '<p class="unlock bad" role="alert">This night would not fit in the Chronicle: the browser’s storage is full. Free some, and it is tried again when you start a new descent or go back to the title screen.</p>' : ''}
      <p style="color:var(--dim);font-size:14px">Seed: ${esc(s.seed)}</p>
      <div class="btns">
        <button class="btn main" id="o-new"><kbd>Enter</kbd> New descent</button>
        <button class="btn" id="o-same"><kbd>s</kbd> Same seed and character again</button>
        <button class="btn" id="o-chron"><kbd>;</kbd> The Chronicle</button>
        <button class="btn" id="o-title">Title screen</button>
      </div>`,
    (e) => { if (e.key === 'Enter') { e.preventDefault(); fresh(); } if (e.key === 's') same(); if (e.key === ';') this.showChronicle(() => this.showGameOver()); }, false);
    $('o-new').onclick = fresh;
    $('o-same').onclick = same;
    $('o-title').onclick = () => this.showTitle();
    if ($('o-chron')) $('o-chron').onclick = () => this.showChronicle(() => this.showGameOver());
  }

  // ---------- uniques and relics ----------
  // Kept apart from the rest of the UI: a style sheet, an observer that marks
  // unique monsters and relics wherever the panels list them, sounds for the
  // legend effects, and a lifetime "Legends" table on the game-over screen.
  installLegendUi() {
    const style = document.createElement('style');
    style.textContent = `
      .row.relic .nm{color:#ffd98a}
      .row.relic .nm::before{content:"\\2726 ";color:#ffb860}
      .row.unique .nm{color:#ff9db0;font-weight:700}
      .row.unique .nm::before{content:"\\2605 ";color:#ff9db0}
      .inv .detail h3.relic{color:#ffd98a}
      .inv .detail h3.relic::after{content:"relic";font:700 12px var(--glyph);color:#ffb860;border:1px solid #ffb86088;border-radius:4px;padding:0 5px;margin-left:8px;vertical-align:middle}
      #tip.relic h4,#tip.relic h4 .g{color:#ffd98a;text-shadow:0 0 8px #ffb86066}
      #tip.relic h4::after{content:" \\00b7 relic";color:#ffb860;font-size:13px}
      #tip.unique h4{color:#ff9db0;text-shadow:0 0 8px #ff5a7a55}
      #tip.unique h4::after{content:" \\00b7 unique";color:#ff9db0;font-size:13px}
      .legends table td.n{white-space:nowrap}
      .legends .no{color:var(--dim)}`;
    document.head.appendChild(style);
    const mo = new MutationObserver(() => this.markLegends());
    for (const id of ['side', 'sheet', 'tip']) { const el = $(id); if (el) mo.observe(el, { childList: true, subtree: true }); }
  }

  markLegends() {
    const g = this.game; if (!g || !g.s || !g.level) return;
    const inv = g.player.inv;
    const relic = (it) => !!it && g.isRelic(it);
    for (const el of document.querySelectorAll('#side [data-item]')) el.classList.toggle('relic', relic(inv.find((it) => it.id === Number(el.dataset.item))));
    // A pack-sheet row's data-i is its place in the sorted list, not in player.inv: go by data-id.
    const byId = (el) => inv.find((it) => it.id === Number(el.dataset.id));
    for (const el of document.querySelectorAll('#sheet .inv .row[data-i]')) el.classList.toggle('relic', relic(byId(el)));
    const sel = document.querySelector('#sheet .inv .row.sel'), h3 = document.querySelector('#sheet .inv .detail h3');
    if (h3) h3.classList.toggle('relic', !!sel && relic(byId(sel)));
    for (const el of document.querySelectorAll('#side [data-mon]')) {
      const m = g.s.monsters.find((x) => x.id === Number(el.dataset.mon));
      el.classList.toggle('unique', !!m && g.isUnique(m));
    }
    const tip = $('tip'), c = this.r.hover;
    let kind = '';
    if (!tip.hidden && c && inside(g.level, c.x, c.y) && !(c.x === g.player.x && c.y === g.player.y)) {
      const m = g.monsterAt(c.x, c.y), vis = g.vis?.[idx(g.level, c.x, c.y)];
      if (m && !m.disguised && g.canSee(m)) kind = g.isUnique(m) ? 'unique' : '';
      else if (g.itemsAt(c.x, c.y).some((it) => (vis || it.seen) && g.isRelic(it))) kind = 'relic';
    }
    tip.classList.toggle('unique', kind === 'unique');
    tip.classList.toggle('relic', kind === 'relic');
    if (g.s.over && $('o-new') && !$('sheet').querySelector('.legends')) this.addLegendsTable();
  }

  // Called at the start of every after(): the lifetime record once a run ends.
  // (Legend effects sound through the tables in src/data/sounds.js now.)
  legendHook() {
    const g = this.game;
    if (g.s.over && this.legendRecorded !== g) {
      this.legendRecorded = g;
      const L = g.legend(); // lifetime legends live in the Chronicle (schema v2)
      const lay = (c) => { for (const [k, ids] of [['met', L.seen], ['slain', L.slain], ['relics', L.relics]]) for (const id of Object.keys(ids)) c.legends[k][id] = (c.legends[k][id] || 0) + 1; return c; };
      lay(this.chronicle());
      // As persist() does: say so, once. They wait with the night for a store that fits (chronPending).
      if (!this.storeChronicle()) { (this.chronPending ||= []).push(lay); this.warnSaveFailed(); }
    }
  }

  // The game-over screen: which uniques and relics this run met, and over all runs.
  addLegendsTable() {
    const g = this.game, L = g.legend(), rec = this.chronicle().legends;
    const uniques = this.reg.monsters.filter((d) => d.unique), relics = this.reg.items.filter((d) => d.relic);
    if (!uniques.length && !relics.length) return;
    const no = '<span class="no">-</span>';
    const urows = uniques.map((d) => `<tr><td><span style="color:${d.colour}">${esc(d.glyph)}</span> ${L.seen[d.id] || rec.met[d.id] ? esc(d.name) : '<span class="no">???</span>'}</td>
      <td class="n">${L.slain[d.id] != null ? 'slain' : L.seen[d.id] ? 'met' : no}</td><td class="n">${rec.slain[d.id] || 0} / ${rec.met[d.id] || 0}</td></tr>`).join('');
    const rrows = relics.map((d) => `<tr><td><span style="color:${d.colour}">${esc(d.glyph)}</span> ${rec.relics[d.id] ? esc(d.name) : '<span class="no">???</span>'}</td>
      <td class="n">${L.relics[d.id] != null ? 'found' : no}</td><td class="n">${rec.relics[d.id] || 0}</td></tr>`).join('');
    const el = document.createElement('div');
    el.className = 'legends';
    el.innerHTML = `<div class="cols">
      <table><thead><tr><th>Uniques</th><th class="n">This run</th><th class="n">Slain / met, ever</th></tr></thead><tbody>${urows}</tbody></table>
      <table><thead><tr><th>Relics</th><th class="n">This run</th><th class="n">Found, ever</th></tr></thead><tbody>${rrows}</tbody></table></div>`;
    const btns = $('sheet').querySelector('.btns');
    if (btns) btns.before(el); else $('sheet').appendChild(el);
  }
}

// The lantern gauge, side-panel blocks and the set-down lantern's tooltip (src/ui-lantern.js).
installLanternUi(UI);
// District arrival cards (src/ui-districts.js).
installDistrictsUi(UI);
// The Chronicle, the Shaft and the Night card (src/ui-chronicle.js).
installChronicleUi(UI);
// Sound and motion settings and the title tune (src/audio.js).
installSoundUi(UI);
// Export, import and Undo import on the title screen (src/ui-saves.js). Installed
// before What's new, so its buttons go on the title and never on that card.
installSavesUi(UI);
// Umbral ground, chasms and the knock in the side panel (src/ui-umbral.js).
installUmbralUi(UI);
// The Lore of Ruin tab, its toast, the lore unlock count and tell tooltips (src/ui-lore.js).
installLoreUi(UI);
// The swimming note in the side panel (src/ui-waterglass.js).
installWaterglassUi(UI);
// City lamps: kindling, the lamp line and the Shaft's lamp marks (src/ui-lamps.js).
installLampsUi(UI);
installCandlesUi(UI);
// Landmark choices, the landmark side line (src/ui-landmarks.js).
installLandmarksUi(UI);
// Help in tabs, built from the keymap (src/ui-help.js); the guide, hints and stat tooltips (src/ui-guide.js).
// Lightview, key w: the light on every tile and your notice ring (src/ui-lightview.js).
installLightviewUi(UI);
// Lantern arts: e flashes, a aims a lance (src/ui-lanternarts.js).
installLanternArtsUi(UI);
// The Rites sheet: s lists your spells, S casts the last again (src/ui-rites.js).
installRitesUi(UI);
installHelpUi(UI, KEYMAP);
// Keys you can change, from Help and from Text and hints (src/ui-keys.js).
installKeysUi(UI, KEYMAP);
installGuideUi(UI);
export { KEYMAP };
// Auto-explore pace and the Ctrl+Shift+P performance meter (src/ui-pace.js).
installPaceUi(UI);
// The "Lanternfall has changed" card and the title screen's What's new button (src/ui-whatsnew.js).
installWhatsNewUi(UI);
// The version line on the title screen, and the newer-version note (src/ui-version.js).
installVersionUi(UI);
// Echoes of the last night on the map, the Drowned Archive and the Codex (src/ui-codex.js).
installCodexUi(UI);
// Custom HUD tooltips for mouse, keyboard focus and a held finger (src/ui-tips.js).
installHudTips(UI);
// The title screen's Mods sheet: load a mod from a file (src/ui-mods.js, src/filemods.js).
installModsUi(UI);
// The phone layout: the HP strip, the side panel as a drawer, the log sheet, the
// tap guard on sheets that open by themselves, camera insets (src/ui-touch.js). Last,
// so its wrappers see everything the others drew.
installTouchUi(UI);
// Playing with a finger: hold to read, pinch to zoom, the move pad, the Light tray,
// the touch action bar and More, two taps to aim, touch wording (src/ui-touchctl.js). Last of all.
installTouchControls(UI, KEYMAP);
