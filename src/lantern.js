// The lantern dial, setting the lantern down, light, noise and awareness, and
// the shared helpers other modules lean on (walkableAt, ask, lightMap, noise).
// An engine mixin: no DOM here. Registered at the bottom of src/game.js.
//
// The dial has four settings. More light shows you more, burns more oil, and
// lets more of the dark notice you. You can also set the lantern down and walk
// away from it: it keeps burning, and whatever comes to look at it finds the
// lantern, not you.
import { TILE, transparent } from './tiles.js';
import { idx, inside, tileAt, distanceMap } from './mapgen.js';
import { line, dist, edist } from './fov.js';
import { EQUIP_SLOTS } from './data/lenses.js';

// radius: how far you see by it (null: your dark sight). Wick gets half of any
// light bonuses (rounded down), Open and Blaze all of them. burn: oil a turn.
// notice: how far away a monster can pick you out. wander: how strongly the
// light draws wandering monsters (a multiplier on how often they turn up).
export const DIAL = [
  { id: 'shuttered', name: 'Shuttered', radius: null, burn: 0, notice: 4, wander: 0.67 },
  { id: 'wick', name: 'Wick', radius: 3, burn: 0.4, notice: 8, wander: 0.8 },
  { id: 'open', name: 'Open', radius: 5, burn: 1, notice: 13, wander: 1 },
  { id: 'blaze', name: 'Blaze', radius: 8, burn: 3, notice: 22, wander: 2 },
];
export const DIAL_DEFAULT = 2;
// Below this much oil a blaze can't be held, and the dial drops to Open.
export const BLAZE_MIN_OIL = 100;
// How far a monster notices you when your own lantern isn't lighting you, and
// the least it notices you from while you stand in moss light with little or no flame.
export const UNLIT_NOTICE = 4;
export const MOSS_NOTICE = 7;
// The shroud relic hides you whenever your lantern is not lighting you (shuttered,
// out of oil or set down); lit at Wick, nothing awake further than this picks you out.
export const SHROUD_WICK = 4;
// Sleepers wake more or less easily depending on the dial (when you are lit).
export const WAKE_MULT = [1, 0.5, 1, 2];
// Striking an awake, unsuspecting monster from the dark.
export const AMBUSH_MULT = 2;
// Turns a monster spends at a noise or a set-down lantern, looking around.
export const INVESTIGATE_TURNS = 6;
export const LANTERN_INVESTIGATE_TURNS = 8;
// How far you can see into the pool of light round a set-down lantern.
export const LANTERN_SIGHT = 20;
// Standard noise radii (see noise()).
export const NOISE = { step: 0, rubble: 2, water: 2, door: 4, melee: 5, shot: 4, shatter: 8, burst: 9, tripwire: 12, knock: 10 };
// The lantern on the map, and the eight compass words for where it is.
export const LANTERN_GLYPH = '¤';
export const LANTERN_COLOUR = '#ffd27a';
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

const DIAL_MSG = [
  'You close the shutter. The dark comes right up to you.',
  'You turn the wick down to a bead of flame. You see a little, and little sees you.',
  'You open the shutter. Light spills out.',
  'You turn the wick right up. The lantern blazes, and so do you, to anything watching.',
];

// Which way (dx, dy) points, in words: "north-west".
export function compass(dx, dy) {
  if (!dx && !dy) return 'here';
  const a = Math.atan2(dy, dx);
  return COMPASS[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}

export const lanternMethods = {
  // ---------- filters ----------
  // Fold `value` through every filter registered under `name`, in order.
  ask(name, value, ...args) {
    const fs = this.reg.filters?.[name];
    if (!fs || !fs.length) return value;
    for (const fn of fs) {
      try { value = fn(this, value, ...args); } catch (e) { console.error(`Filter ${name} failed:`, e); }
    }
    return value;
  },

  // Can `who` (the player, or a monster) stand on (x, y)? The tile's own walk
  // value, then the 'walkable' filter. It ignores who else is standing there.
  walkableAt(x, y, who = this.player) {
    const lv = this.level;
    if (!lv || !inside(lv, x, y)) return false;
    const t = lv.tiles[y * lv.w + x], ok = !!TILE[t]?.walk;
    const fs = this.reg.filters?.walkable;
    if (!fs || !fs.length) return ok;
    const only = this.walkTiles(); // w2-umbral: filters that name their tiles leave the rest alone
    return only && !only[t] ? ok : !!this.ask('walkable', ok, x, y, who);
  },
  // If every 'walkable' filter says which tile ids it is about (fn.tiles = [ids]),
  // a Uint8Array mask of those ids; else null (every tile asks every filter).
  walkTiles() {
    const fs = this.reg.filters?.walkable;
    if (this._walkTiles && this._walkTiles.fs === fs && this._walkTiles.n === fs.length) return this._walkTiles.mask;
    let mask = new Uint8Array(256);
    for (const fn of fs || []) {
      if (!Array.isArray(fn.tiles)) { mask = null; break; }
      for (const k of fn.tiles) mask[k] = 1;
    }
    this._walkTiles = { fs, n: fs?.length || 0, mask };
    return mask;
  },
  // A passable() for distanceMap, or null (the fast tile-only path) when no filter changes walking.
  passable(who = this.player) {
    const lv = this.level, fs = this.reg.filters?.walkable;
    if (!fs || !fs.length) return null;
    const only = this.walkTiles();
    if (only) {
      // w2-umbral: no tile here that a filter cares about: the fast path.
      if (!lv.tiles.some((t) => only[t])) return null;
      return (t, j) => (only[t] ? this.walkableAt(j % lv.w, (j / lv.w) | 0, who) : !!TILE[t]?.walk);
    }
    return (t, j) => this.walkableAt(j % lv.w, (j / lv.w) | 0, who);
  },

  // ---------- the dial ----------
  // Keep p.dial and the older p.lanternOn flag in step. Code that only knows
  // lanternOn (items, shrines, mods, a snuffer's breath) may flip it directly:
  // then lanternOn wins, and the dial goes to 0 or back to the last lit setting.
  syncDial() {
    const p = this.player;
    if (!p) return;
    if (p.dial == null) p.dial = p.lanternOn === false ? 0 : DIAL_DEFAULT;
    if (p.dialLit == null) p.dialLit = p.dial > 0 ? p.dial : DIAL_DEFAULT;
    if (p.lantern === undefined) p.lantern = null;
    // While the lantern is set down, lanternOn is false (nothing in your hand is
    // lit) and the dial is the lantern's own: the two are allowed to disagree.
    if (p.lantern) { p.lanternOn = false; return; }
    if (!!p.lanternOn !== p.dial > 0) {
      if (p.lanternOn) p.dial = p.dialLit || DIAL_DEFAULT;
      else { if (p.dial > 0) p.dialLit = p.dial; p.dial = 0; }
    }
  },
  // Is the lantern in your hand (not set down, not lost)?
  carried() { const p = this.player; return !p.lantern && !p.noLantern; },
  dialStats(n = this.player.dial ?? DIAL_DEFAULT) { return DIAL[Math.max(0, Math.min(3, n))]; },
  // How much oil a turn a setting burns, with oil-saving and the 'oilBurn' filter.
  burnAt(n, oilSave = this.stats().oilSave) {
    return Math.max(0, this.ask('oilBurn', DIAL[n].burn * (1 - oilSave), n)); // n: the setting (Still Flame, src/faith.js)
  },
  // The lantern's light radius at setting n, given the light bonuses.
  dialRadius(n, bonus = 0) {
    const d = DIAL[n];
    if (d.radius == null) return null;
    return n === 1 ? d.radius + Math.floor(bonus / 2) : d.radius + bonus;
  },

  // Turn the dial to n. Costs no turn. quiet: no message. Returns true if it changed.
  setDial(n, quiet = false) {
    const p = this.player;
    this.syncDial();
    n = Math.max(0, Math.min(3, n | 0));
    if (p.noLantern) { if (!quiet) this.msg('You have no lantern to turn.', 'dim'); return false; }
    if (p.lantern) { if (!quiet) this.msg('Your lantern is over there. You can’t reach the wick from here.', 'dim'); return false; }
    if (n === p.dial) return false;
    if (n > 0 && p.oil <= 0) { if (!quiet) this.msg('Your lantern has no oil.', 'warn'); return false; }
    if (n === 3 && p.oil < BLAZE_MIN_OIL) { if (!quiet) this.msg('There isn’t oil enough for a blaze.', 'warn'); return false; }
    p.dial = n;
    if (n > 0) p.dialLit = n;
    p.lanternOn = n > 0;
    p.restDim = false;
    if (!quiet) this.msg(DIAL_MSG[n], 'info');
    this.lightDirty();
    if (this.level) this.emit('dial', n); // w2-umbral: umbral ground under you may go
    if (this.level) this.afterMove();
    return true;
  },
  dialUp() { this.syncDial(); return this.setDial(this.player.dial + 1); },
  dialDown() { this.syncDial(); return this.setDial(this.player.dial - 1); },
  // f: shut the lantern, or open it again at the last lit setting.
  toggleShutter() {
    const p = this.player;
    this.syncDial();
    if (p.dial > 0) return this.setDial(0);
    if (p.oil <= 0 && !p.lantern && !p.noLantern) { this.msg('Your lantern has no oil.', 'warn'); return false; }
    let n = p.dialLit || DIAL_DEFAULT;
    if (n === 3 && p.oil < BLAZE_MIN_OIL) n = 2;
    return this.setDial(n);
  },
  toggleLantern() { return this.toggleShutter(); },

  // The lantern's part of stats(): light, lit, notice and the shroud.
  // b: the light bonus from perks and gear. hasShroud: wearing a shroud relic.
  // noticeAdj: worn gear's 'notice' (a verdant lens: -2), added to the lit range
  // only, never below UNLIT_NOTICE.
  lanternStats(bonus, hasShroud, noticeAdj = 0) {
    this.syncDial();
    const p = this.player, lv = this.level;
    const dial = p.dial;
    const lit = dial > 0 && p.oil > 0 && this.carried();
    const dark = this.trait('darkSight') || 1.5;
    const light = lit ? this.dialRadius(dial, bonus) : dark;
    let notice = lit ? DIAL[dial].notice : UNLIT_NOTICE;
    const noticeLens = lit && noticeAdj ? Math.max(UNLIT_NOTICE, notice + noticeAdj) - notice : 0;
    notice += noticeLens;
    const onLit = !!lv && inside(lv, p.x, p.y) && !!lv.lit[idx(lv, p.x, p.y)];
    if (onLit && (!lit || dial <= 1)) notice = Math.max(notice, MOSS_NOTICE);
    // noticeBase is the range before any per-monster 'notice' filter: the
    // filter is only asked with a real monster (in noticePlayer).
    const noticeBase = notice;
    // The shroud: with no light of your own, only something right beside you can
    // tell you are there. At Wick it keeps you hidden past SHROUD_WICK tiles.
    const unseen = !!hasShroud && !lit;
    const noticeCap = hasShroud && lit && dial === 1 ? SHROUD_WICK : Infinity;
    notice = Math.min(notice, noticeCap);
    return {
      light, lit, dial, notice, noticeBase, noticeCap, noticeLens,
      lantern: p.noLantern ? 'none' : p.lantern ? 'set' : 'carried',
      unseen, unseenWithin: unseen ? Infinity : 0,
    };
  },

  // Burn the turn's oil (called from playerTurnStart). The set-down lantern burns too.
  burnOil(st) {
    const p = this.player, s = this.s;
    this.syncDial();
    const set = p.lantern;
    if (set && p.oil <= 0) set.out = true;
    if (set && set.out) return; // gone dark where you left it, until you pick it up
    const dial = set ? set.dial : p.dial;
    // Emberwell's street lamps do the work in town, so a lantern in your hand burns nothing there.
    if (!(dial > 0) || p.oil <= 0 || p.noLantern || (!set && s.depth === 0)) return;
    const before = p.oil;
    p.oil = Math.max(0, p.oil - this.burnAt(dial, st.oilSave));
    if (st.oilHeal && !set) this.oilToHealth(before - p.oil);
    const away = set && (set.depth !== s.depth);
    if (before > 200 && p.oil <= 200) { this.msg(`Your lantern is running low on oil.${this.flaskNote()}`, 'warn'); this.interrupt = 'oil'; }
    if (before > 60 && p.oil <= 60) { this.msg(`Your lantern flickers. It is nearly empty!${this.flaskNote()}`, 'bad'); this.interrupt = 'oil'; }
    if (p.oil <= 0) {
      if (set) set.out = true;
      this.msg(set ? (away ? 'Somewhere far behind you, your lantern gutters out.' : 'Your lantern gutters out where you left it.') : `Your lantern gutters out. Darkness closes in.${this.flaskNote(true)}`, 'bad');
      this.interrupt = 'oil';
      this.lightDirty();
    } else if (dial === 3 && p.oil < BLAZE_MIN_OIL) {
      if (set) set.dial = 2; else { p.dial = 2; p.dialLit = 2; }
      this.msg('Your lantern can’t hold a blaze on so little oil. It settles back to Open.', 'warn');
      this.interrupt = 'oil';
      this.lightDirty();
    }
  },

  // Playability P5: the oil warnings say what you carry. Flasks in your pack.
  flasks() { return this.player.inv.find((it) => it.type === 'oil')?.qty || 0; },
  // ' You carry 3 flasks of oil: fill the lantern from your pack (i).' and the like.
  flaskNote(dry = false) {
    const n = this.flasks();
    if (!n) return dry ? ' You carry no oil.' : ' You carry no flask of oil.';
    return ` You carry ${n} flask${n === 1 ? '' : 's'} of oil${dry ? ': fill the lantern from your pack (i)' : ''}.`;
  },
  // Auto-explore with the lantern dry and a flask in the pack refuses once (at
  // that spot and turn) and says so; the next press goes on in the dark, and
  // explore does not ask again until the lantern has oil (s.dryAsk).
  dryRefusal() {
    const p = this.player, s = this.s;
    if (p.oil > 0) { if (s.dryAsk) delete s.dryAsk; return null; }
    if (s.dryAsk === 'go' || p.noLantern || p.lantern || s.depth === 0 || this.onDawnRoad?.() || !this.flasks()) return null; // the Dawnstone lights the road
    const here = `${s.depth}:${p.x},${p.y}:${s.turn}`;
    if (s.dryAsk === here) { s.dryAsk = 'go'; return null; } // asked: on in the dark until it is filled
    s.dryAsk = here;
    const n = this.flasks();
    return `Your lantern is dry and you carry ${n} flask${n === 1 ? '' : 's'} of oil. Fill it from your pack (i), or explore again to go on in the dark.`;
  },

  // ---------- setting the lantern down ----------
  // d: set the lantern down here, or pick it up if you are standing on it.
  lanternKey() {
    const p = this.player;
    if (p.lantern) {
      if (p.lantern.depth === this.s.depth && p.lantern.x === p.x && p.lantern.y === p.y) return this.takeLantern();
      this.msg(`Your lantern is ${this.lanternWhere()}. Walk back to it and press d or g to pick it up.`, 'dim');
      return false;
    }
    return this.setLantern();
  },
  setLantern() {
    const p = this.player;
    this.syncDial();
    if (p.noLantern) { this.msg('You have no lantern to set down.', 'dim'); return false; }
    if (p.lantern) { this.msg('Your lantern is already set down.', 'dim'); return false; }
    if (this.s.depth === 0) { this.msg('There’s no call for that here. The street lamps do the work.', 'dim'); return false; }
    if (p.oil <= 0) { this.msg('A lantern with no oil lights nothing, wherever you put it.', 'dim'); return false; }
    if (p.dial <= 0) { this.msg('Open the shutter first (f). A dark lantern on the floor is just a tin box.', 'dim'); return false; }
    return this.act(() => {
      p.lantern = { x: p.x, y: p.y, depth: this.s.depth, dial: p.dial };
      p.lanternOn = false; // nothing in your hand is lit (snuffers and drains leave it be)
      this.msg('You set the lantern down. Its light stays; you step out of it.', 'info');
      this.fx.push({ t: 'kindle', x: p.x, y: p.y, lanternSet: true }); // seen, not heard: the lanternSet event has the sound
      this.lightDirty();
      this.emit('lanternSet', p.x, p.y);
      return true;
    });
  },
  takeLantern() {
    const p = this.player, l = p.lantern;
    if (!l || l.depth !== this.s.depth || l.x !== p.x || l.y !== p.y) return false;
    return this.act(() => {
      p.lantern = null;
      p.dial = p.oil > 0 ? l.dial : 0;
      if (l.dial > 0) p.dialLit = l.dial;
      p.lanternOn = p.dial > 0;
      this.msg(p.oil > 0 ? 'You pick your lantern up again. The handle is warm.' : 'You pick up your lantern. It is cold and dry.', 'info');
      this.lightDirty();
      this.emit('lanternTaken');
      return true;
    });
  },
  // The set-down lantern, if it is on this level: { x, y, dial, r, burning }.
  setLanternHere() {
    const p = this.player, l = p.lantern;
    if (!l) return null;
    if (p.oil <= 0) l.out = true; // a dry lantern stays dark, even if you find oil later
    if (l.depth !== this.s.depth) return null;
    const burning = l.dial > 0 && p.oil > 0 && !l.out;
    const bonus = (p.bonus?.light || 0) + this.gearLight();
    return { x: l.x, y: l.y, dial: l.dial, burning, r: burning ? this.dialRadius(l.dial, bonus) : 0 };
  },
  gearLight() {
    let n = 0;
    for (const d of this.wornMods?.() || this.wornDefs()) n += d.light || 0; // every slot (EQUIP_SLOTS), a ring of a kind once, and worn affixes
    return n;
  },
  // "6 tiles north-west", "here", or "on depth 4".
  lanternWhere() {
    const p = this.player, l = p.lantern;
    if (!l) return 'in your hand';
    if (l.depth !== this.s.depth) return `in ${this.placeName?.(l.depth) ?? (l.depth === 0 ? 'the town' : `depth ${l.depth}`)}`;
    const d = dist(p.x, p.y, l.x, l.y);
    if (!d) return 'at your feet';
    return `${d} tile${d === 1 ? '' : 's'} ${compass(l.x - p.x, l.y - p.y)}`;
  },
  // 'leaveLevel': going off and leaving the lantern burning behind you.
  lanternLeft(depth) {
    const l = this.player.lantern;
    if (l && l.depth === depth && l.dial > 0 && this.player.oil > 0 && !l.out) this.msg('You leave your lantern burning behind you. It will not follow.', 'warn');
  },
  // Is (x, y) next to this level's city lamp while it is still dark? Then g
  // means the lamp, not a lantern at your feet.
  besideDarkLamp(x = this.player?.x, y = this.player?.y) {
    const lamp = this.s?.depth > 0 && this.level?.lamp;
    return !!lamp && !lamp.lit && Math.max(Math.abs(lamp.x - x), Math.abs(lamp.y - y)) === 1;
  },
  // 'interact' filter: g while standing on your lantern picks it up. Beside a
  // city lamp that is still dark, g goes to the lamp instead (you set the
  // lantern down to kindle it by hand); d still picks the lantern up.
  lanternInteract(done, x, y) {
    if (done) return done;
    const l = this.player.lantern;
    if (this.besideDarkLamp(x, y)) return false;
    if (l && l.depth === this.s.depth && l.x === x && l.y === y) return this.takeLantern() || true;
    return false;
  },

  // ---------- light ----------
  // Every light source on this level: [{ x, y, r, kind }].
  lightSources() {
    const p = this.player, out = [];
    if (!p || !this.level) return out;
    const st = this.stats();
    if (st.lit && st.light > 0) out.push({ x: p.x, y: p.y, r: st.light, kind: 'lantern' });
    const set = this.setLanternHere();
    if (set && set.burning) out.push({ x: set.x, y: set.y, r: set.r, kind: 'setLantern' });
    return this.ask('lightSources', out);
  },
  lightDirty() { this._lightCache = null; },
  // A Uint8Array over the level: 0 dark, 1 ambient (moss, glowcaps, lamps), 2 lit
  // by a source within its radius along a clear line. Cached for the turn.
  lightMap() {
    const lv = this.level;
    const srcs = this.lightSources();
    const key = `${this.s.turn}|${this.s.depth}|${lv.version ?? 0}|${srcs.map((q) => `${q.x},${q.y},${q.r}`).join(';')}`;
    const c = this._lightCache;
    if (c && c.lv === lv && c.key === key) return c.map;
    const map = new Uint8Array(lv.w * lv.h);
    for (let i = 0; i < map.length; i++) if (lv.lit[i]) map[i] = 1;
    for (const q of srcs) this.castLight(map, q.x, q.y, q.r);
    for (const q of this.darkSources?.() || []) this.drinkLight(map, q); // w2-umbral: gloamglass drinks light
    this._lightCache = { lv, key, map };
    return map;
  },
  castLight(map, sx, sy, r) {
    const lv = this.level, R = Math.ceil(r);
    for (let y = sy - R; y <= sy + R; y++) for (let x = sx - R; x <= sx + R; x++) {
      if (!inside(lv, x, y) || edist(x, y, sx, sy) > r + 0.5) continue;
      const i = idx(lv, x, y);
      if (map[i] === 2) continue;
      if (this.clearLine(sx, sy, x, y)) map[i] = 2;
    }
  },
  // Does light (or sight) pass from (ax, ay) to (bx, by)? The end tile may be opaque (a lit wall).
  // Smoke (lv.surf code 3, src/surfaces.js) stops it as a wall does.
  clearLine(ax, ay, bx, by) {
    const lv = this.level, sf = lv.surf;
    for (const [x, y] of line(ax, ay, bx, by)) {
      if (x === bx && y === by) return true;
      if (x === ax && y === ay) continue;
      if (!transparent(tileAt(lv, x, y))) return false;
      if (sf && sf[y * lv.w + x] === 3) return false;
    }
    return true;
  },
  isLitAt(x, y) { const lv = this.level; return inside(lv, x, y) && this.lightMap()[idx(lv, x, y)] > 0; },
  // Is (x, y) dark? With ignoreCarried, the lantern in your hand doesn't count
  // (so a bead of flame at Wick still lets you strike from the dark).
  unlitAt(x, y, ignoreCarried = false) {
    const lv = this.level;
    if (!inside(lv, x, y)) return true;
    if (this.inGloam?.(x, y) || this.gloamedAt?.(x, y)) return true; // w2-umbral: a shard's dark; light slides off the gloamed
    const i = idx(lv, x, y);
    if (lv.lit[i]) return false;
    if (!ignoreCarried) return this.lightMap()[i] === 0;
    const p = this.player;
    for (const q of this.lightSources()) {
      if (q.kind === 'lantern' && q.x === p.x && q.y === p.y) continue;
      if (edist(x, y, q.x, q.y) <= q.r + 0.5 && this.clearLine(q.x, q.y, x, y)) return false;
    }
    return true;
  },
  // Called from afterMove: you can see into pools of light other than your own
  // (round a set-down lantern, or any source a mod adds) if you have a line to them.
  lanternSight() {
    const srcs = this.lightSources().filter((q) => q.kind !== 'lantern');
    if (!srcs.length) return;
    const lv = this.level, p = this.player, map = this.lightMap();
    for (const q of srcs) {
      const R = Math.ceil(q.r);
      for (let y = q.y - R; y <= q.y + R; y++) for (let x = q.x - R; x <= q.x + R; x++) {
        if (!inside(lv, x, y)) continue;
        const i = idx(lv, x, y);
        if (map[i] === 2 && this.los[i] && dist(x, y, p.x, p.y) <= LANTERN_SIGHT) { this.vis[i] = 1; lv.seen[i] = 1; }
      }
    }
  },

  // ---------- noticing ----------
  // Does monster m pick you out this turn? Also sends it to look at your
  // set-down lantern if it can see that instead. Returns seesPlayer.
  noticePlayer(m, st, dd, inLos) {
    const p = this.player;
    const fs = this.reg.filters?.notice;
    const range = fs && fs.length ? Math.min(this.ask('notice', st.noticeBase, m), st.noticeCap ?? Infinity) : st.notice;
    // A shroud relic (with no light of your own) or a potion of the unseen hides
    // you outright: only something right next to you can tell.
    // A hooded creature (a gloamstaff or a scroll of lampblack, src/staves.js) is as blind to you.
    const hidden = (p.status.invisible || st.unseen || m.status?.hooded) && dd > 1;
    const sees = inLos && dd <= range && !hidden;
    if (!sees && !m.hunting) {
      const set = this.setLanternHere();
      if (set && set.burning) {
        const lr = DIAL[set.dial].notice, ld = dist(m.x, m.y, set.x, set.y);
        if (ld <= lr && ld > 0 && !(m.investigate && m.investigate.x === set.x && m.investigate.y === set.y) && this.clearLine(m.x, m.y, set.x, set.y)) {
          m.investigate = { x: set.x, y: set.y, t: LANTERN_INVESTIGATE_TURNS, lantern: true };
        }
      }
    }
    return sees;
  },
  // Multiplier on a sleeper's chance to wake from your light.
  wakeMult(st) { return st.lit ? WAKE_MULT[st.dial] ?? 1 : 1; },
  // How often a wanderer turns up, in turns.
  wanderEvery(base) {
    const st = this.stats();
    // A lantern burning on the floor draws them as surely as one in your hand.
    const set = this.setLanternHere();
    const n = Math.max(st.lit ? st.dial : 0, set?.burning ? set.dial : 0);
    return this.ask('wanderEvery', base / DIAL[n].wander);
  },
  // Striking from the dark: an awake monster that isn't hunting you, while
  // nothing but (at most) your own wick lights you.
  ambushes(att, def) {
    if (att !== this.player || def === this.player || def.asleep || def.hunting) return false;
    const d = this.mdef(def);
    if (d.boss || d.townsfolk || def.peaceful) return false;
    const st = this.stats();
    if (st.lit && st.dial > 1) return false;
    return this.unlitAt(att.x, att.y, true);
  },

  // ---------- noise ----------
  // A sound at (x, y) carrying r tiles. Sleepers within r may wake (one in two
  // within half the radius, one in four beyond); awake monsters that aren't
  // hunting come and look.
  noise(x, y, r, kind = 'noise') {
    if (!(r > 0) || !this.level) return;
    for (const m of this.s.monsters) {
      if (m.hp <= 0 || m.disguised) continue;
      const d = this.mdef(m);
      if (d.townsfolk || m.peaceful) continue;
      const dd = dist(m.x, m.y, x, y);
      if (dd > r) continue;
      if (m.asleep) {
        if (!this.rng.chance(dd <= r / 2 ? 0.5 : 0.25)) continue;
        m.asleep = false;
      }
      if (!m.hunting) m.investigate = { x, y, t: INVESTIGATE_TURNS };
    }
    this.fx.push({ t: 'noise', x, y, r, kind });
    this.emit('noise', x, y, r, kind);
  },
  // A non-hunting monster with somewhere to look walks there, then looks round.
  investigateStep(m) {
    const inv = m.investigate;
    if (!inv || m.hunting) { if (m.hunting) delete m.investigate; return false; }
    if (dist(m.x, m.y, inv.x, inv.y) <= (inv.lantern ? 1 : 0)) {
      if (--inv.t <= 0) delete m.investigate;
      else if (this.rng.chance(0.4)) this.randomStep(m);
      return true;
    }
    if (!this.stepTo(m, inv.x, inv.y)) { if (--inv.t <= 0) delete m.investigate; }
    return true;
  },
  // One step along the shortest walk to (tx, ty). False if there is no step.
  stepTo(m, tx, ty) {
    const lv = this.level;
    // Kept for one turn only: doors, digging and collapses change the map
    // without bumping lv.version, and a reload must path the same way.
    // Swimmers and umbral walkers path differently, so they get maps of their own.
    const d = this.mdef(m);
    const key = `${tx},${ty},${lv.version ?? 0},${d?.swim ? 1 : 0}${d?.umbral ? 1 : 0}`;
    if (this._stepMapsTurn !== this.s.turn) { this._stepMaps?.clear(); this._stepMapsTurn = this.s.turn; }
    this._stepMaps ||= new Map();
    if (this._stepMapsLv !== lv) { this._stepMaps.clear(); this._stepMapsLv = lv; }
    let map = this._stepMaps.get(key);
    if (!map) {
      if (this._stepMaps.size > 24) this._stepMaps.clear();
      map = distanceMap(lv, tx, ty, this.passable(m));
      this._stepMaps.set(key, map);
    }
    const here = map[idx(lv, m.x, m.y)];
    let best = null, bestV = here >= 0 ? here : Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = m.x + dx, y = m.y + dy;
      if ((!dx && !dy) || !inside(lv, x, y) || !this.canStep(m, x, y)) continue;
      const v = map[idx(lv, x, y)];
      if (v >= 0 && v < bestV) { bestV = v; best = [x, y]; }
    }
    if (!best) return false;
    this.moveMonster(m, best[0], best[1]);
    return true;
  },
  // 'asleep' | 'idle' | 'investigating' | 'hunting'.
  awarenessOf(m) {
    if (m.asleep || m.status?.asleep) return 'asleep';
    if (m.hunting) return 'hunting';
    if (m.investigate) return 'investigating';
    return 'idle';
  },
};
