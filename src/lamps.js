// Dead lamps of the old city, the lamp line, and the Warden who remembers.
// An engine mixin (no DOM): lampMethods is mixed into Game.prototype at the
// bottom of game.js, so inside these methods `this` is the game. guardLamps()
// wraps a few engine methods (listed at the bottom of this file). The numbers
// and words live in src/data/lamps.js and src/data/warden-memory.js; the
// wiring (events and filters) in src/packs/lamps.js.
//
// Run state (plain JSON, saved with the run):
//   s.lamps        { depth: true }   depths whose city lamp you have relit
//   s.kindle       { depth, x, y, heat, auto, held, hand, asked } while you coax a lamp, else null
//   s.lampRide     { depth, x, y, left, auto } while you hold a lit lamp's post to ride home
//   s.lampBark     how many lamps the town had heard of last time you came home
//   level.lamp     { x, y, lit, paid, roused, kept, tended }   the level's city lamp (or null);
//                  kept: lit on arrival because the lamplighters kept it (src/kept.js),
//                  tended: topped up, so this descent's own
//   level.hallPool radius of the light pools kept round the hall's pillars
// Monster fields (the Warden): m.memory { flags, see warden-memory.js },
//   m.remembers [who], m.shrugged { phase: true, or a count at tier 2 }, m.struckFirst
//   (and m.struckPhase at tier 2), m.calledShades, m.deeds [deed ids applied] (src/deeds.js)
// The Warden's long memory (src/tiers.js): what it remembers comes from
// wardenMemoryList(), the lamps that thin it from wardenLamps(), and at tier 2
// each adaptation's `deep` step follows its apply.
import { T, TILE, transparent } from './tiles.js';
import { idx, inside, tileAt, distanceMap, inSpecial, randomFloor } from './mapgen.js';
import { dist, edist, line } from './fov.js';
import { registerChronicleReducer } from './chronicle.js';
import { districtAt } from './data/districts.js';
import { STALLS, STALL_TEXT } from './data/stalls.js';
import { DIAL, DIAL_DEFAULT } from './lantern.js';
import { addSection } from './tooltip.js';
import * as L from './data/lamps.js';
import { REVISIT } from './data/revisit.js';
import { LAIR_BAND } from './data/landmarks.js';
import { WARDEN_ADAPT, DEFAULT_ADAPT, HALL_GREETING, WARDEN_MEMORY_KEEP, learnLine, applyDeed } from './data/warden-memory.js';

const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
// Ground the lamp may stand beside: real floor, not umbral ground or a drop.
const solidGround = (t) => !!TILE[t]?.walk && !TILE[t].umbral && t !== T.CHASM;
// Fire, for a Warden that remembers a sapper.
const FIRE_KINDS = new Set(['fire', 'burning', 'scald', 'oil', 'flame', 'flames']);
const LAMP_TILES = new Set([T.LAMP_DEAD, T.LAMP_LIT]);
const CHOICES = new Set(['lamp', 'lampline', 'lamphome', 'lampkept']);

export const lampMethods = {
  // A line written while a level is arriving waits until enterLevel has told
  // you where you are (see the enterLevel wrapper in guardLamps).
  lampSay(text, cls = '') {
    if (this._lampSay) this._lampSay.push([text, cls]);
    else this.msg(text, cls);
  },

  // ---------- queries ----------
  lampsLit() { return Object.keys(this.s?.lamps || {}).length; },
  // The current level's city lamp, or null.
  cityLamp(lv = this.level) { return lv?.lamp || null; },
  // Inside a lit lamp's ring (no wanderers; W3-D's inkdark stays out too).
  lampSheltered(x, y, lv = this.level) {
    const l = lv?.lamp;
    return !!(l && l.lit && edist(x, y, l.x, l.y) <= L.LAMP_RADIUS + 0.5);
  },
  // The Warden on this level, alive, or null.
  warden() { return this.s?.monsters?.find((m) => m.hp > 0 && this.mdef(m)?.boss) || null; },
  // Emberwell's extra lamp radius for the lamps lit this run (0..TOWN_MAX).
  townGlow() { return Math.min(L.TOWN_MAX, Math.floor(this.lampsLit() / L.TOWN_EVERY)); },
  // The Warden's starting health for the lamps lit (before what it remembers).
  wardenHpFor(lamps = this.lampsLit()) { return Math.max(L.WARDEN_MIN_HP, L.WARDEN_BASE_HP - L.WARDEN_PER_LAMP * lamps); },

  // ---------- placing the lamp ----------
  // 'levelStart' on a new level: one dead lamp on depths 2-14, in the room
  // farthest from the stairs up, on floor with at least LAMP_MIN_OPEN open tiles
  // round it, never cutting the level in two. Uses the level rng.
  placeLamp() {
    const lv = this.level, depth = this.s.depth;
    if (!lv || lv.lamp !== undefined) return lv?.lamp || null;
    lv.lamp = null;
    if (depth < L.LAMP_DEPTHS[0] || depth > L.LAMP_DEPTHS[1] || lv.boss || !lv.start) return null;
    const pass = (t) => solidGround(t);
    const from = distanceMap(lv, lv.start.x, lv.start.y, pass);
    const open = (x, y) => { let n = 0; for (const [dx, dy] of N8) { const t = tileAt(lv, x + dx, y + dy); if (solidGround(t) && t !== T.DOOR && t !== T.OPEN) n++; } return n; };
    const nearStairs = (x, y) => [lv.start, lv.stairs].some((s) => s && cheb(s.x, s.y, x, y) <= 1);
    const p = this.player;
    // A lit lamp never goes out, so its ring must not reach an umbral tile: that
    // arch or bridge would stay lit, and shut, for the rest of the run.
    const R = L.LAMP_RADIUS + 0.5, Rc = Math.ceil(R);
    const umbral = [];
    for (let i = 0; i < lv.tiles.length; i++) if (TILE[lv.tiles[i]]?.umbral) umbral.push([i % lv.w, (i / lv.w) | 0]);
    const lightsUmbral = (x, y) => umbral.some(([ux, uy]) => Math.abs(ux - x) <= Rc && Math.abs(uy - y) <= Rc
      && edist(ux, uy, x, y) <= R && this.ringLine(x, y, ux, uy));
    const ok = (x, y) => {
      const i = idx(lv, x, y);
      return lv.tiles[i] === T.FLOOR && from[i] > 0 && !inSpecial(lv, x, y) && !nearStairs(x, y) && !(p.x === x && p.y === y)
        && !this.monsterAt(x, y) && !this.itemsAt(x, y).length && !this.trapAt?.(x, y) && open(x, y) >= L.LAMP_MIN_OPEN
        && !lightsUmbral(x, y);
    };
    // Every tile reachable now must stay reachable with the lamp in place.
    let reach = 0;
    for (let i = 0; i < from.length; i++) if (from[i] >= 0) reach++;
    const keepsWay = (x, y) => {
      const i = idx(lv, x, y), t0 = lv.tiles[i];
      lv.tiles[i] = T.LAMP_DEAD;
      const d = distanceMap(lv, lv.start.x, lv.start.y, pass);
      lv.tiles[i] = t0;
      let n = 0;
      for (let j = 0; j < d.length; j++) if (d[j] >= 0) n++;
      return n === reach - 1;
    };
    const tryCells = (cells, tries) => {
      this.rng.shuffle(cells);
      for (const [x, y] of cells.slice(0, tries)) if (keepsWay(x, y)) return { x, y };
      return null;
    };
    let at = null;
    const rooms = (lv.rooms || []).filter((r) => r.w > 0 && r.h > 0).map((r) => {
      let far = -1;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (inside(lv, x, y)) far = Math.max(far, from[idx(lv, x, y)]);
      return { r, far };
    }).filter((o) => o.far > 0).sort((a, b) => b.far - a.far);
    for (const { r } of rooms) {
      const cells = [];
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (inside(lv, x, y) && ok(x, y)) cells.push([x, y]);
      if (cells.length && (at = tryCells(cells, 8))) break;
    }
    if (!at) {
      // Caves and other shapes with no rooms: the far part of the level.
      let max = 0;
      for (let i = 0; i < from.length; i++) max = Math.max(max, from[i]);
      for (const frac of [0.6, 0.3, 0]) {
        const cells = [];
        for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) if (from[idx(lv, x, y)] >= max * frac && ok(x, y)) cells.push([x, y]);
        if (cells.length && (at = tryCells(cells, 16))) break;
      }
    }
    if (!at) return null;
    lv.tiles[idx(lv, at.x, at.y)] = T.LAMP_DEAD;
    lv.lamp = { x: at.x, y: at.y, lit: false, paid: false, roused: false };
    lv.version = (lv.version || 0) + 1;
    return lv.lamp;
  },

  // ---------- touching a lamp (g beside it, or walking into it) ----------
  // 'interact' filter: (x, y) is where you stand.
  lampInteract(done, x, y) {
    if (done || !this.level) return done;
    const lv = this.level;
    if (this.s.depth === 0) {
      for (const [dx, dy] of N8) if (tileAt(lv, x + dx, y + dy) === T.LAMP) return this.offerLampLine();
      return false;
    }
    const l = lv.lamp;
    if (l && cheb(l.x, l.y, x, y) === 1) return this.touchLamp();
    return false;
  },
  // Walking into a lamp (or a lamp post in town). True if it meant something.
  lampBump(x, y) {
    const lv = this.level;
    if (!lv || !inside(lv, x, y)) return false;
    const t = tileAt(lv, x, y);
    if (this.s.depth === 0 && t === T.LAMP) return this.offerLampLine();
    if (LAMP_TILES.has(t) && lv.lamp && lv.lamp.x === x && lv.lamp.y === y) return this.touchLamp();
    return false;
  },
  touchLamp() {
    const l = this.level?.lamp, s = this.s, p = this.player;
    if (!l || !p || cheb(l.x, l.y, p.x, p.y) !== 1) return false;
    if (l.lit && s.lampRide && s.lampRide.depth === s.depth) { s.lampRide.auto = true; return true; }
    if (l.lit && this.keptUnclaimed?.()) return this.offerKept(); // a kept lamp: top it up, or ride home (src/kept.js)
    if (l.lit) return this.offerLineHome();
    if (s.kindle && s.kindle.depth === s.depth && s.kindle.x === l.x && s.kindle.y === l.y) {
      s.kindle.auto = true;
      this.msg(L.LAMP_TEXT.keep, 'info');
      return true;
    }
    return this.offerKindle();
  },

  offerKindle() {
    const l = this.level.lamp, p = this.player, T_ = L.LAMP_TEXT;
    const c = { kind: 'lamp', x: l.x, y: l.y, leave: T_.leave };
    if (l.paid) Object.assign(c, { title: T_.paidTitle, text: T_.paidText, options: [{ id: 'coax', name: T_.paidOpt, desc: T_.paidDesc }] });
    else {
      const options = [];
      const blessed = this.blessLampOption?.(); // the Blessing of the Lit Path (src/faith.js): no oil, and sooner
      if (blessed) options.push(blessed);
      if (p.inv.some((it) => it.type === L.LAMP_FLASK)) options.push({ id: 'flask', name: T_.flask, desc: T_.flaskDesc });
      if (!p.noLantern && p.oil >= L.LAMP_OIL) options.push({ id: 'lantern', name: T_.lantern, desc: T_.lanternDesc(p.oil) });
      if (!options.length) { this.msg(T_.needOil, 'dim'); this.interrupt = 'choice'; return true; }
      Object.assign(c, { title: T_.choiceTitle, text: T_.choiceText, options });
    }
    this.s.pendingChoice = c;
    this.interrupt = 'choice';
    return true;
  },

  // Take option i of a lamp choice. Uses no turn.
  chooseLamp(c, i) {
    const o = c.options[i];
    if (!o) return false;
    if (c.kind === 'lampline') return this.rideLine(Number(o.id));
    if (c.kind === 'lamphome') return this.startRide();
    if (c.kind === 'lampkept') return this.chooseKept(c, i);
    const lv = this.level, l = lv.lamp, p = this.player;
    let heat = 0;
    this.s.pendingChoice = null;
    if (!l || l.lit || l.x !== c.x || l.y !== c.y || cheb(p.x, p.y, l.x, l.y) !== 1) return false;
    if (o.id === 'flask') {
      const it = p.inv.find((x) => x.type === L.LAMP_FLASK);
      if (!it) return false;
      this.consume(it);
    } else if (o.id === 'lantern') {
      if (p.oil < L.LAMP_OIL) return false;
      p.oil -= L.LAMP_OIL;
    } else if (o.id === 'blessed') {
      heat = this.useBlessLamp?.() || 0;
      if (!this.s.faith?.blessing?.used) return false;
    } else if (o.id !== 'coax' || !l.paid) return false;
    l.paid = true;
    this.startKindle(l);
    if (heat && this.s.kindle) this.s.kindle.heat = heat;
    this.afterMove();
    return true;
  },

  // ---------- kindling: the design ----------
  // Kindling used to be a fixed six-turn wait whose rousing rarely arrived in
  // time: a noisy chore. What it is now came out of these options:
  //   1. Feed it from your own flame. The dial sets how fast it takes; shuttered,
  //      it holds its heat. Good on its own, but on its own it is only faster
  //      or slower waiting.
  //   2. First light. The moment a lamp catches, its light floods the ring and
  //      everything standing in it reels and is seared. A reward for having
  //      company when it goes, so the rousing becomes the point.
  //   3. The dark comes to snuff it: a shade climbs out at the ring's edge and
  //      makes for the wick. A sure fight, but more monsters for every lamp,
  //      and a defence the player only reacts to.
  //   4. A cistern tap: a lit lamp refills your lantern once. Useful, but it
  //      asks nothing of you and makes oil, the scarce thing, less scarce.
  //   5. Dedicate it: when it catches, choose the line, the street or the
  //      Warden. A menu, not a moment.
  // Chosen: 1 and 2 together. The first turn of work rouses the street, as it
  // always did; your lantern feeds the wick (Wick 1 heat a turn, Open 2,
  // Blaze 3; shuttered holds; KINDLE_HAND when your lantern can't feed it);
  // the lamp glows brighter as the heat climbs, so you can see who is coming;
  // and when it catches, its first light dazzles and sears every hostile thing
  // in its ring that it can see, and things of the dark worst. So the choice
  // is yours: blaze it in two turns and meet what comes afterwards in the
  // open, or shutter at the last breath, wait in the half-dark beside a wick
  // that will not go out, and open up when they are in the ring. The numbers
  // are in src/data/lamps.js.
  startKindle(l) {
    const s = this.s;
    const hand = this.kindleByHand();
    s.kindle = { depth: s.depth, x: l.x, y: l.y, heat: 0, auto: true, ...(hand ? { hand: true } : {}) };
    this.msg(hand ? L.LAMP_TEXT.startHand : L.LAMP_TEXT.start, 'info');
    this.fx.push({ t: 'kindle', x: l.x, y: l.y });
    if (!l.roused) {
      l.roused = true;
      this.rouse(l.x, l.y, L.KINDLE_ROUSE);
      this.noise(l.x, l.y, L.KINDLE_NOISE, 'kindle');
      this.msg(L.LAMP_TEXT.rouse, 'warn');
    }
  },
  // Heat your lantern gives the wick this turn: by the dial, or by hand when the
  // lantern can't feed it (set down, dry, or you have none). 0 while shuttered.
  kindleFeed() {
    const p = this.player;
    if (this.kindleByHand()) return L.KINDLE_HAND;
    this.syncDial?.();
    return L.KINDLE_FEED[p.dial] ?? L.KINDLE_HAND;
  },
  // True when your lantern can't feed the wick: set down, dry, or none at all.
  // Then the dial, and shuttering, change nothing.
  kindleByHand() {
    const p = this.player;
    return !!(p.noLantern || p.lantern || p.oil <= 0);
  },
  // Heat still wanted before the lamp catches (null when not kindling here).
  kindleLeft() {
    const k = this.s.kindle;
    if (!k || k.depth !== this.s.depth) return null;
    return Math.max(0, L.KINDLE_HEAT - (k.heat || 0));
  },
  // Is (x, y) inside the ring a lamp at (lx, ly) lights?
  inLampRing(x, y, lx, ly) { return edist(x, y, lx, ly) <= L.LAMP_RADIUS + 0.5; },
  // Things made of the dark take first light worst.
  darkThing(d) { return !!(d && (d.shadow || d.umbral || d.photic === 'shy' || d.photic === 'eater')); },
  // Hostile things a lamp at (lx, ly) would catch in its first light, now.
  firstLightTargets(lx, ly) {
    const out = [];
    for (const m of this.s.monsters) {
      if (m.hp <= 0) continue;
      const d = this.mdef(m);
      if (!d || d.townsfolk || d.boss || m.peaceful) continue;
      if (!this.inLampRing(m.x, m.y, lx, ly) || !this.clearLine(lx, ly, m.x, m.y)) continue;
      out.push(m);
    }
    return out;
  },

  // One turn's coaxing for the UI's auto-run: wait a turn beside the lamp.
  // Returns null to carry on, 'done' when it is lit (or nothing to do), or a
  // reason to stop.
  // Also serves the ride home (s.lampRide), which waits the same way.
  kindleStep() {
    const k = this.s.kindle || this.s.lampRide;
    if (!k) return 'done';
    const riding = k === this.s.lampRide;
    k.auto = false;
    const foes = this.dangers?.() || [];
    if (foes.length) {
      const p = this.player, m = foes.reduce((a, b) => (dist(b.x, b.y, p.x, p.y) < dist(a.x, a.y, p.x, p.y) ? b : a));
      return `${this.name(m, true)} is coming${foes.length > 1 ? `, and ${foes.length - 1} more` : ''}. ${riding ? 'Hold the post: the line still counts every turn.' : 'Hold the lamp: every turn beside it still counts.'}`;
    }
    // Shuttered, waiting would only wait: the wick holds and nothing changes.
    if (!riding && !this.kindleFeed()) return L.LAMP_TEXT.hold;
    // One step short, the auto-run stops once and leaves the moment to you.
    // By hand (lantern down, dry or none) shuttering changes nothing, so the
    // line offers no hold: only the wait, or walking off.
    if (!riding && !k.asked && this.kindleLeft() <= this.kindleFeed()) { k.asked = true; return this.kindleByHand() ? L.LAMP_TEXT.lastBreathHand : L.LAMP_TEXT.lastBreath; }
    const depth = this.s.depth;
    this.wait();
    return (riding ? this.s.lampRide && this.s.depth === depth : this.s.kindle) ? null : 'done';
  },

  // 'turn': a turn spent beside the lamp feeds it your flame.
  kindleTurn() {
    const s = this.s, k = s.kindle, p = this.player;
    if (!k) return;
    const l = this.level?.lamp;
    if (k.depth !== s.depth || !l || l.lit || l.x !== k.x || l.y !== k.y) { s.kindle = null; return; }
    if (cheb(p.x, p.y, k.x, k.y) > 1) { this.cancelKindle(); return; }
    const feed = this.kindleFeed();
    if (!feed) {
      if (!k.held) { k.held = true; this.msg(L.LAMP_TEXT.hold, 'dim'); }
      return;
    }
    k.held = false;
    if (feed === L.KINDLE_HAND && this.kindleByHand() && !k.hand) { k.hand = true; this.msg(L.LAMP_TEXT.hand, 'dim'); }
    k.heat = Math.min(L.KINDLE_HEAT, (k.heat || 0) + feed);
    this.fx.push({ t: 'kindle', x: k.x, y: k.y });
    this.lightDirty();
    if (k.heat >= L.KINDLE_HEAT) { this.lightLamp(l); this.firstLight(l); return; }
    const line = L.LAMP_TEXT.coax[Math.min(L.LAMP_TEXT.coax.length, Math.round(k.heat * 5 / L.KINDLE_HEAT)) - 1];
    if (line) this.msg(line, 'dim');
  },
  // The lamp has just caught: its first light dazzles and sears every hostile
  // thing in the ring it can see. Returns how many it caught.
  // Monsters that read the light are read back: a 'blind' thing feels the heat
  // but cannot be dazzled, and one marked noDazzle (the Lampless Abbess) is
  // neither dazzled nor hurt the worse for being of the dark.
  // The lamp sees round corners you can't. What it catches out of your sight
  // is seared all the same, but quietly: no numbers over the dark, and the log
  // only hears it.
  firstLight(l = this.level?.lamp) {
    if (!l) return 0;
    const depth = this.s.depth;
    const hit = this.firstLightTargets(l.x, l.y);
    this.fx.push({ t: 'firstLight', x: l.x, y: l.y, r: L.LAMP_RADIUS, n: hit.length });
    if (hit.length) {
      // lightLamp has just rebuilt your sight with the ring lit, so canSee is
      // fresh. A disguised thing in plain view counts as seen: the light
      // unmasks it this very turn.
      const seen = hit.filter((m) => this.canSee(m));
      // The Lore entry is for catching something that was hunting you.
      const hunted = hit.some((m) => m.hunting && !m.disguised);
      // Roll every target first, so the log can say who reels and who falls
      // before the deaths are told.
      const rolls = hit.map((m) => {
        const d = this.mdef(m);
        let n = this.rng.roll(L.FIRST_LIGHT_DICE) + L.FIRST_LIGHT_PER_DEPTH * depth;
        if (this.darkThing(d) && !d.noDazzle) n *= L.FIRST_LIGHT_DARK;
        return n;
      });
      let reel = 0, steady = 0, fall = 0;
      hit.forEach((m, i) => {
        if (!seen.includes(m)) return;
        if (rolls[i] >= m.hp) fall++;
        else if (this.dazzledByFirstLight(this.mdef(m))) reel++;
        else steady++;
      });
      this.msg(L.LAMP_TEXT.firstLight(reel, hit.length - seen.length, steady, fall), 'good');
      hit.forEach((m, i) => {
        const d = this.mdef(m), shown = seen.includes(m), mark = this.fx.length;
        const dazzled = this.dazzledByFirstLight(d);
        if (dazzled) this.cancelTell?.(m);
        // Out of your sight it is heard, not named: no death line, no unmasking.
        if (!shown) this.hush = m;
        try { this.damage(m, rolls[i], 'light', this.player); } finally { this.hush = null; }
        if (!shown) this.fx.splice(mark, this.fx.length - mark, ...this.fx.slice(mark).filter((f) => f.t !== 'dmg' && f.t !== 'death'));
        if (m.hp > 0 && dazzled) m.status.staggered = Math.max(m.status.staggered || 0, L.FIRST_LIGHT_DAZE + 1);
      });
      if (seen.length) {
        // One word over the lamp, not two: the catch becomes the first light.
        const c = this.fx.findLast?.((f) => f.t === 'callout' && f.text === 'LAMP LIT' && f.x === l.x && f.y === l.y);
        if (c) Object.assign(c, { text: 'FIRST LIGHT', colour: '#fff0a0', tier: 3 });
        else this.callout?.(l.x, l.y, 'First light', '#fff0a0', 3);
      }
      if (hunted) this.discover?.('first-light');
    }
    this.emit('firstLight', depth, l, hit);
    return hit.length;
  },
  // Does first light dazzle this kind of thing (stagger it, break its tell)?
  // Not what cannot see light, nor what is marked never to be dazzled.
  dazzledByFirstLight(d) { return !!d && !d.noDazzle && d.photic !== 'blind'; },
  // 'moved': stepping away from the lamp lets the wick go out.
  kindleMoved(who) {
    const k = this.s.kindle, p = this.player;
    if (who !== p) return;
    const r = this.s.lampRide;
    if (r && (r.depth !== this.s.depth || cheb(p.x, p.y, r.x, r.y) > 1)) this.cancelRide();
    if (!k || k.depth !== this.s.depth) return;
    if (cheb(p.x, p.y, k.x, k.y) > 1) this.cancelKindle();
  },
  cancelKindle(quiet = false) {
    if (!this.s.kindle) return;
    this.s.kindle = null;
    this.lightDirty?.();
    if (!quiet) { this.msg(L.LAMP_TEXT.cancel, 'warn'); this.interrupt = 'kindle'; }
  },

  // The ring's lasting light reaches what only walls hide: a shut door only
  // ever opens and smoke clears, so neither may leave a hole in it for the run.
  ringLine(ax, ay, bx, by) {
    const lv = this.level;
    for (const [x, y] of line(ax, ay, bx, by)) {
      if (x === bx && y === by) return true;
      if (x === ax && y === ay) continue;
      const t = tileAt(lv, x, y);
      if (t !== T.DOOR && !transparent(t)) return false;
    }
    return true;
  },

  // Lay a lit lamp's lasting ring into lv.lit (moss rules, shade reveal and
  // umbral ground all read it). Also called when a root in the ring burns
  // (src/roots.js burnRoot), so what it hid is lit from then on.
  markRing(l = this.level.lamp) {
    const lv = this.level;
    const R = Math.ceil(L.LAMP_RADIUS);
    for (let y = l.y - R; y <= l.y + R; y++) for (let x = l.x - R; x <= l.x + R; x++) {
      if (!inside(lv, x, y) || edist(x, y, l.x, l.y) > L.LAMP_RADIUS + 0.5) continue;
      // (Never umbral ground: placeLamp keeps it out of reach, but a lamp placed in an older save may not have.)
      if (this.ringLine(l.x, l.y, x, y) && !TILE[tileAt(lv, x, y)]?.umbral) lv.lit[idx(lv, x, y)] = 1;
    }
  },

  // A lamp's ring of light: the tile, and lv.lit round it. Kept lamps (src/kept.js) light only this.
  lightRing(l = this.level.lamp) {
    const lv = this.level;
    l.lit = true;
    lv.tiles[idx(lv, l.x, l.y)] = T.LAMP_LIT;
    this.markRing(l);
    lv.version = (lv.version || 0) + 1;
    this.lightDirty();
  },
  // The lamp catches: a permanent ring of light, a way home, one less shadow for the Warden.
  lightLamp(l = this.level.lamp) {
    const s = this.s, depth = s.depth;
    s.kindle = null;
    this.lightRing(l);
    (s.lamps ||= {})[depth] = true;
    this.msg(L.LAMP_TEXT.lit, 'story');
    // The register as it stood when the night began (s.chron is that copy).
    if (s.chron) {
      const was = lampEntry(s.chron, depth);
      this.msg(was ? L.REGISTER_TEXT.before(was.relit, was.firstBy || 'someone', was.firstNight ?? '?') : L.REGISTER_TEXT.never);
    }
    if (this.lampsLit() >= 2) this.msg(L.LAMP_TEXT.bell, 'story');
    this.fx.push({ t: 'kindle', x: l.x, y: l.y, big: true });
    this.fx.push({ t: 'boon', x: l.x, y: l.y });
    this.callout?.(l.x, l.y, 'Lamp lit', '#ffd27a', 2);
    this.chronEvent?.({ t: 'lampLit', depth });
    this.discover?.('lamp-lit');
    this.emit('lampLit', depth, l);
    this.checkBounties?.();
    this.interrupt = 'kindle';
    this.afterMove();
  },

  // ---------- the lamp line ----------
  // From a lit lamp below: home to Emberwell, free.
  offerLineHome() {
    const T_ = L.LAMP_TEXT, p = this.player;
    this.s.pendingChoice = { kind: 'lamphome', x: p.x, y: p.y, title: T_.homeTitle, text: T_.homeText, leave: T_.homeLeave, options: [{ id: 'home', name: T_.homeOpt, desc: T_.homeDesc }] };
    this.interrupt = 'choice';
    return true;
  },
  // Take hold of the post: the ride goes after RIDE_TURNS turns beside the lamp
  // (stepping away lets go). Not while anything is hunting you.
  startRide() {
    const s = this.s, l = this.level?.lamp, p = this.player;
    s.pendingChoice = null;
    if (s.depth <= 0 || !l?.lit || cheb(p.x, p.y, l.x, l.y) !== 1) return false;
    const foes = this.dangers?.() || [];
    if (foes.length) {
      const m = foes.reduce((a, b) => (dist(b.x, b.y, p.x, p.y) < dist(a.x, a.y, p.x, p.y) ? b : a));
      this.msg(L.LAMP_TEXT.rideBusy(this.name(m)), 'warn');
      return false;
    }
    if (s.lampRide) return true;
    s.lampRide = { depth: s.depth, x: l.x, y: l.y, left: L.RIDE_TURNS, auto: true };
    this.msg(L.LAMP_TEXT.rideStart, 'info');
    this.fx.push({ t: 'kindle', x: l.x, y: l.y });
    return true;
  },
  // 'turn': one more turn holding the post.
  rideTurn() {
    const s = this.s, r = s.lampRide, p = this.player;
    if (!r || s.over) return;
    const l = this.level?.lamp;
    if (r.depth !== s.depth || !l?.lit || cheb(p.x, p.y, r.x, r.y) > 1) { this.cancelRide(); return; }
    r.left--;
    this.fx.push({ t: 'kindle', x: r.x, y: r.y });
    if (r.left <= 0) { this.rideHome(); return; }
    const line = L.LAMP_TEXT.rideHold[L.RIDE_TURNS - r.left - 1];
    if (line) this.msg(line, 'dim');
  },
  cancelRide(quiet = false) {
    if (!this.s.lampRide) return;
    this.s.lampRide = null;
    if (!quiet) { this.msg(L.LAMP_TEXT.rideCancel, 'warn'); this.interrupt = 'kindle'; }
  },
  // The line carries you home. The square's own arrival line is told as the ride.
  rideHome() {
    const s = this.s;
    s.lampRide = null;
    s.pendingChoice = null;
    if (s.depth <= 0 || !this.level?.lamp?.lit) return false;
    this.cancelKindle(true);
    s.recall = null;
    this.interrupt = 'recall';
    this.emit('lampLine', 0);
    this.enterLevel(0, { arrive: 'recall', lampHome: true });
    return true;
  },
  // Depths whose lamp you have lit (or topped up) this descent, deepest last.
  litDepths() { return Object.keys(this.s.lamps || {}).map(Number).filter((d) => d > 0).sort((a, b) => a - b); },
  // Depths you can ride to from Emberwell, deepest last: your own lamps, and the
  // kept ones (src/kept.js) no deeper than this descent's deepest.
  lineDepths() {
    const deepest = this.s.stats?.deepest || 0;
    const kept = (this.keptDepths?.() || []).filter((d) => d <= deepest);
    return [...new Set([...this.litDepths(), ...kept])].sort((a, b) => a - b);
  },
  lineCost(depth) { return L.LINE_COST * depth; },
  offerLampLine() {
    const T_ = L.LAMP_TEXT, p = this.player, depths = this.lineDepths();
    if (!depths.length) { this.msg(T_.postNone, 'dim'); return true; }
    const gold = p.gold || 0;
    const options = depths.map((d) => {
      const cost = this.lineCost(d);
      return { id: String(d), name: this.placeName?.(d) ?? `Depth ${d}`, desc: `${cost} gold${cost > gold ? ' (more than you have)' : ''}. You step out beside the lamp.` };
    });
    this.s.pendingChoice = { kind: 'lampline', x: p.x, y: p.y, title: T_.postTitle, text: T_.postText(gold), leave: T_.postLeave, options };
    this.interrupt = 'choice';
    return true;
  },
  rideLine(depth) {
    const s = this.s, p = this.player;
    s.pendingChoice = null;
    if (s.depth !== 0 || !this.lineDepths().includes(depth)) return false;
    const cost = this.lineCost(depth);
    if ((p.gold || 0) < cost) { this.msg(L.LAMP_TEXT.poor(cost), 'warn'); return false; }
    p.gold -= cost;
    s.recall = null;
    this.emit('lampLine', depth);
    this.enterLevel(depth, { arrive: 'lamp', land: this.lampLanding });
    return true;
  },
  // Where a ride on the line steps out: beside the lamp. Also enterLevel's
  // opts.land for a kept level (rideLine, rideHop), so its newcomers keep clear of it.
  lampLanding() {
    const l = this.level?.lamp;
    if (!l) return null;
    for (const [dx, dy] of N8) {
      const x = l.x + dx, y = l.y + dy;
      if (this.walkableAt(x, y) && !this.monsterAt(x, y) && !this.trapAt?.(x, y)) return { x, y };
    }
    return this.freeNear(l.x, l.y, 3);
  },
  // A level the line makes as you arrive (a kept lamp on a depth you skipped on
  // the way down). enterLevel calls this once every arrival handler has placed
  // its things (they see you at the level's start, as on any first arrival, so
  // the level is made the same however you come) and before you look round. You
  // step out beside the lamp, and its own monsters within REVISIT.far of you go
  // where a newcomer on a kept level may stand (restockSpot: REVISIT.far from
  // you, clear of the stairs and special rooms), on a stream of their own: the
  // post is as safe as on a level you come back to. A unique goes with its band
  // (its escorts' kind within LAIR_BAND, as lmLair takes them home). Some stay:
  // the Warden, a sleeper in a special room, and a unique the level seats (in a
  // special room, or the Nave's apse) with its band; if one of those stands
  // within 5 of you, you step out instead at the nearest spot inside the ring
  // with none of them within 5 (a fall's landing test).
  lampClearLanding() {
    const s = this.s, lv = this.level, p = this.player, l = lv?.lamp;
    if (!l) return;
    const spot = this.lampLanding();
    if (spot) { p.x = spot.x; p.y = spot.y; }
    if (!this.restockSpot) return;
    const hostile = (m) => { const d = this.mdef(m); return m.hp > 0 && !m.peaceful && d && !d.townsfolk; };
    const groups = [], grouped = new Set();
    for (const u of s.monsters) {
      const d = hostile(u) && this.mdef(u);
      if (!d || !d.unique || d.boss || grouped.has(u)) continue;
      const kin = new Set((d.escort || []).map((e) => e.id));
      const band = s.monsters.filter((q) => q !== u && !grouped.has(q) && hostile(q) && kin.has(q.type) && !this.mdef(q).unique && dist(q.x, q.y, u.x, u.y) <= LAIR_BAND);
      groups.push([u, ...band]);
      for (const q of [u, ...band]) grouped.add(q);
    }
    for (const m of s.monsters) if (hostile(m) && !grouped.has(m)) groups.push([m]);
    const seated = ([m]) => {
      const d = this.mdef(m);
      if (d.boss) return true;
      if (!d.unique) return !!(m.asleep && inSpecial(lv, m.x, m.y));
      return !!(inSpecial(lv, m.x, m.y) || (lv.apse && dist(m.x, m.y, lv.apse.x, lv.apse.y) <= 3));
    };
    const stay = groups.filter(seated).flat();
    const clear = (x, y) => !stay.some((m) => dist(m.x, m.y, x, y) <= 5);
    if (!clear(p.x, p.y)) {
      const from = distanceMap(lv, l.x, l.y);
      let best = -1;
      for (let i = 0; i < from.length; i++) {
        const x = i % lv.w, y = (i - x) / lv.w;
        if (from[i] < 1 || (best >= 0 && from[i] >= from[best]) || edist(x, y, l.x, l.y) > L.LAMP_RADIUS + 0.5) continue;
        if (this.walkableAt(x, y) && !this.monsterAt(x, y) && !this.trapAt?.(x, y) && !inSpecial(lv, x, y) && clear(x, y)) best = i;
      }
      if (best >= 0) { p.x = best % lv.w; p.y = (best - p.x) / lv.w; }
    }
    this.onLevelStream(s.depth, 'line', () => {
      for (const g of groups) {
        if (seated(g) || !g.some((m) => m.hp > 0 && dist(m.x, m.y, p.x, p.y) < REVISIT.far)) continue;
        const [m, ...band] = g, d = this.mdef(m), wide = band.length ? LAIR_BAND + 2 : 0;
        const at = randomFloor(lv, this.rng, (x, y) => this.restockSpot(d, x, y) && dist(x, y, p.x, p.y) >= REVISIT.far + wide);
        if (!at) continue;
        m.x = at.x; m.y = at.y;
        for (const q of band) {
          const to = this.freeNear(at.x, at.y, LAIR_BAND, q) || this.freeNear(at.x, at.y, wide, q);
          if (to) { q.x = to.x; q.y = to.y; }
        }
      }
    });
  },
  // 'levelStart' with arrive 'lamp': the ride's line, and on a level you come
  // back to, step out beside the lamp (on a new one, lampClearLanding does).
  lampArrive(info = {}) {
    const l = this.level?.lamp, p = this.player;
    if (!l) return;
    if (info.revisit) {
      const spot = this.lampLanding();
      if (spot) { p.x = spot.x; p.y = spot.y; }
    }
    this.lampSay(L.LAMP_TEXT.ride, 'story');
    if (info.revisit) this.afterMove();
  },

  // ---------- Emberwell ----------
  // 'lightSources' in town: the lamp posts glow wider for every few lamps lit below.
  townLampLights(list) {
    const k = this.townGlow(), lv = this.level;
    if (!k || this.s.depth !== 0 || !lv) return list;
    if (this._townLamps?.lv !== lv) {
      const cells = [];
      for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.LAMP) cells.push([i % lv.w, (i / lv.w) | 0]);
      this._townLamps = { lv, cells };
    }
    for (const [x, y] of this._townLamps.cells) list.push({ x, y, r: k, kind: 'townLamp' });
    return list;
  },
  // 'enterTown': word of a newly lit lamp has reached the square.
  townHearsLamps() {
    const s = this.s, n = this.lampsLit();
    if (n <= (s.lampBark || 0)) return;
    const depths = this.litDepths();
    const d = depths.find((x) => !s.lampHeard?.[x]) ?? depths[depths.length - 1];
    s.lampBark = n;
    s.lampHeard = { ...(s.lampHeard || {}), ...Object.fromEntries(depths.map((x) => [x, true])) };
    if (d != null) this.lampSay(L.LAMP_TEXT.bark(this.depthName?.(d, true) ?? `depth ${d}`), 'story');
  },
  // A new town, once someone has won: lamplighters come out. Not in today's
  // descent or on a walked road: a shared seed's town is the same for everyone.
  townLamplighters() {
    if (this.s.daily || this.s.walk) return;
    if ((this.s.chron?.totals?.wins || 0) < 1 || !this.reg.monster.lamplighter) return;
    for (let k = 0; k < L.TOWN_LAMPLIGHTERS; k++) {
      const at = this.paveSpot?.();
      if (at) this.spawn('lamplighter', at.x, at.y, {});
    }
  },

  // ---------- the Wick Ledger ----------
  // A relight contract for bounties.js: a dark lamp between depth 2 and three
  // below the deepest you have been. Drawn from the ledger's own rng. Not a
  // kept lamp's depth (src/kept.js): the contract is for a dark lamp.
  relightOffer(rng, deepest) {
    const lo = L.LAMP_DEPTHS[0], hi = Math.min(L.LAMP_DEPTHS[1], deepest + 3);
    const pool = [];
    const kept = new Set(this.keptDepths?.() || []);
    for (let d = lo; d <= hi; d++) if (!this.s.lamps?.[d] && !kept.has(d)) pool.push(d);
    if (!pool.length) return null;
    const n = rng.pick(pool);
    return { kind: 'relight', target: String(n), n, gold: L.RELIGHT_GOLD * n };
  },

  // ---------- a level arrives ----------
  lampsLevelStart(info = {}) {
    const s = this.s;
    if (s.kindle && s.kindle.depth !== s.depth) s.kindle = null;
    if (s.depth === 0) { if (!info.revisit) this.townLamplighters(); return; }
    if (!info.revisit) this.placeLamp();
    if (s.depth >= 15 && this.level?.boss && !info.revisit) this.wardenWakes();
    if (info.arrive === 'lamp') this.lampArrive(info);
  },

  // 'lightSources' below: a lit city lamp.
  // While it takes, a lamp glows a tile wider for every point of heat.
  cityLampLights(list) {
    const l = this.level?.lamp;
    if (l && l.lit) list.push({ x: l.x, y: l.y, r: L.LAMP_RADIUS, kind: 'cityLamp' });
    else if (l) {
      const k = this.s?.kindle, r = Math.min(L.LAMP_RADIUS - 1, Math.floor((k?.heat || 0) * L.KINDLE_GLOW));
      if (k && k.depth === this.s.depth && k.x === l.x && k.y === l.y && r >= 1) list.push({ x: l.x, y: l.y, r, kind: 'kindling' });
    }
    return list;
  },

  // ---------- wanderers stay out of the lamplight ----------
  // A wanderer (or a newcomer on a kept level) that turned up inside a lamp's
  // ring moves somewhere out of sight and out of the light, or does not come.
  shelterFrom(before) {
    const s = this.s, lv = this.level, l = lv?.lamp;
    if (!l || !l.lit || s.monsters.length <= before) return;
    const p = this.player;
    for (const m of s.monsters.slice(before)) {
      if (!this.lampSheltered(m.x, m.y)) continue;
      const at = randomFloor(lv, this.rng, (x, y) => this.walkableAt(x, y, m) && !this.lampSheltered(x, y) && !this.los?.[idx(lv, x, y)] && dist(x, y, p.x, p.y) >= 10 && !this.monsterAt(x, y));
      if (at) { m.x = at.x; m.y = at.y; }
      else { m.hp = 0; s.monsters.splice(s.monsters.indexOf(m), 1); if (s.wanderers) s.wanderers--; }
    }
  },

  // ---------- the Warden ----------
  // The callings the Warden remembers tonight. On a walked road (src/walkroad.js)
  // or Today's descent it remembers nobody: everyone plays that night alike.
  // (The list, with its tiers and filters, is src/tiers.js wardenMemoryList.)
  wardenMemoryNow() { return this.wardenMemoryList(); },
  // Its health tonight, as wardenWakes sets it (an awake Warden's own, once it has
  // woken): the lamps that thin it, what it remembers (deep at tier 2) and its deeds.
  wardenHpTonight(n = this.wardenLamps()) {
    for (const lv of [{ monsters: this.s.monsters }, ...Object.values(this.s.levels || {})]) {
      const w = (lv.monsters || []).find((m) => m.memory && m.hp > 0 && this.mdef(m)?.boss);
      if (w) return w.maxHp;
    }
    const m = { hp: 0, maxHp: 0, memory: {} };
    m.maxHp = m.hp = Math.round(this.ask('wardenHp', this.wardenHpFor(n), n));
    const deep = this.wardenTier() >= 2;
    for (const id of this.wardenMemoryNow()) {
      const a = WARDEN_ADAPT[id] || DEFAULT_ADAPT;
      try { a.apply(this, m); if (deep) a.deep?.(this, m); } catch (e) { /* told when it wakes */ }
    }
    const deeds = this.wardenDeedDefs?.() || {};
    for (const id of this.wardenDeedList?.() || []) {
      try { if (deeds[id]) applyDeed(this, m, deeds[id]); } catch (e) { /* told when it wakes */ }
    }
    return m.maxHp;
  },
  // On first arrival in the hall: health for the lamps lit, then what it remembers.
  wardenWakes() {
    const m = this.warden(), lv = this.level;
    const n = this.wardenLamps();
    lv.hallPool = Math.floor(n / L.HALL_POOL_EVERY);
    if (!m || m.memory) return;
    m.maxHp = m.hp = Math.round(this.ask('wardenHp', this.wardenHpFor(n), n)); // 'wardenHp' filter: --tune wardenBaseHp etc.
    m.memory = {}; m.remembers = []; m.shrugged = {};
    if (n === 1) this.lampSay('Somewhere above you, one of the city\'s lamps is burning. The Warden is a little thinner for it.', 'story');
    else if (n > 1) this.lampSay(`Somewhere above you, ${n} of the city's lamps are burning. The Warden is thinner for every one.`, 'story');
    // On a walked road (src/walkroad.js) or Today's descent it remembers nobody (wardenMemoryNow).
    // At tier 1 and up the list is longer (src/tiers.js); at tier 2 every step goes deep.
    const mem = this.wardenMemoryNow();
    const deep = this.wardenTier() >= 2, said = new Set();
    mem.forEach((id, k) => {
      const a = WARDEN_ADAPT[id];
      const name = this.reg.calling?.[id]?.name?.toLowerCase() || String(id);
      const who = a ? a.who : DEFAULT_ADAPT.who(/^[aeiou]/.test(name) ? `an ${name}` : `a ${name}`);
      const line = a ? a.line : DEFAULT_ADAPT.line(who);
      try {
        (a || DEFAULT_ADAPT).apply(this, m);
        if (deep) (a || DEFAULT_ADAPT).deep?.(this, m);
      } catch (e) { console.error('Warden memory failed:', id, e); }
      // The same thing remembered twice (patience, at tier 1) is said and listed once.
      if (said.has(id)) return;
      said.add(id);
      m.remembers.push(who);
      this.lampSay(k === 0 ? `${HALL_GREETING} ${line}.` : `${line}.`, 'warn');
    });
    // Deeds (long game III, src/deeds.js): what the long game taught it, after
    // the callings. None on a walked road, in Today's descent, or with
    // game.noDeeds (sim --no-deeds).
    const deeds = this.wardenDeedDefs?.() || {};
    for (const id of this.wardenDeedList?.() || []) {
      const d = deeds[id];
      if (!d) continue;
      try { applyDeed(this, m, d); } catch (e) { console.error('Warden deed failed:', id, e); }
      const first = !m.remembers.length;
      m.remembers.push(d.who);
      (m.deeds ||= []).push(id);
      this.lampSay(first ? `${HALL_GREETING} ${d.line}.` : `${d.line}.`, 'warn');
    }
    this.emit('wardenWakes', m);
  },

  // Hook at the top of legends.darkenLevel(). Returns true if it handled the darkening.
  wardenDarken() {
    const lv = this.level, m = this.warden(), p = this.player;
    if (!lv?.boss || !m) return false;
    const starved = this.wardenLamps() >= L.STARVE_AT;
    if (starved) {
      // The phase has just been told as a black-out: tell it as it happens
      // instead, and let the screen keep its light.
      const log = this.s.log;
      for (let i = log.length - 1; i >= Math.max(0, log.length - 6); i--) {
        if (/drinks the moss-light/.test(log[i].text)) { log[i].text = 'The Hollow Warden reaches for the moss-light in the walls.'; break; }
      }
      for (let i = this.fx.length - 1; i >= 0; i--) {
        const f = this.fx[i];
        if (f.t === 'phase' && f.kind === 'darken') { f.kind = 'pulse'; break; }
      }
    }
    if (m.memory?.drainOil && p.oil > 0) {
      const before = p.oil;
      p.oil = Math.max(0, p.oil - m.memory.drainOil);
      this.oilGone(before, 'It remembers a lamplighter. It drinks {n} oil from your lantern as well.');
      this.fx.push({ t: 'drain', x: p.x, y: p.y });
      this.oilToHealth?.(before - p.oil, 8);
    }
    if (starved) {
      this.msg('It reaches for the dark and finds the city\'s lamps burning. The hall stays lit.', 'good');
      this.callout?.(m.x, m.y, 'Starved', '#ffd27a', 2);
      this.discover?.('warden-starved');
      return true;
    }
    const k = lv.hallPool || 0;
    if (!k) return false;
    for (let i = 0; i < lv.lit.length; i++) lv.lit[i] = 0;
    for (let i = 0; i < lv.tiles.length; i++) {
      if (lv.tiles[i] !== T.PILLAR) continue;
      const px = i % lv.w, py = (i / lv.w) | 0;
      for (let y = py - k; y <= py + k; y++) for (let x = px - k; x <= px + k; x++) if (inside(lv, x, y) && edist(x, y, px, py) <= k + 0.5) lv.lit[idx(lv, x, y)] = 1;
    }
    this.lightDirty();
    this.msg('A little light clings round each pillar: the city\'s lamps, holding.', 'good');
    return true;
  },

  // 'moved': a Warden that remembers a sellsword strikes first (at tier 2, once in each phase).
  wardenFirstStrike(who) {
    const p = this.player;
    if (who !== p || this.s.depth < 15) return;
    const m = this.warden();
    if (!m || !m.memory?.firstStrike || m.asleep || cheb(m.x, m.y, p.x, p.y) !== 1) return;
    const ph = m.phase || 0;
    if (m.struckFirst && !(m.memory.firstStrikeEvery && m.struckPhase !== ph)) return;
    m.struckFirst = true;
    if (m.memory.firstStrikeEvery) m.struckPhase = ph;
    this.msg('It remembers a sellsword. It strikes before you can.', 'bad');
    this.attack(m, p);
  },
  // 'notice' filter: a Warden that has learnt to see without light (at tier 2, from further).
  wardenNotice(range, m) {
    if (!m?.memory?.seesDark) return range;
    return Math.max(range, DIAL[DIAL_DEFAULT].notice) + (m.memory.noticePlus || 0);
  },
  // Its second phase has begun: a Warden that remembers a veteran calls more shades.
  wardenPhaseCheck(m) {
    if (!m?.memory?.callShades || m.calledShades || (m.phase || 0) < 2 || m.hp <= 0 || !this.reg.monster.shade) return;
    m.calledShades = true;
    let n = 0;
    for (let k = 0; k < m.memory.callShades; k++) {
      const spot = this.freeNear(m.x, m.y, 3, { type: 'shade' });
      if (!spot) continue;
      const sh = this.spawn('shade', spot.x, spot.y, { hunting: true });
      sh.hp = Math.max(1, Math.ceil(sh.maxHp / 2));
      this.fx.push({ t: 'summon', x: spot.x, y: spot.y });
      n++;
    }
    if (n) this.msg('It remembers a veteran. It calls more shades out of the walls, thin and hungry.', 'bad');
  },
};

// ---------- the Chronicle: the Warden remembers who beat it ----------
// chronEvent({ t: 'win', calling }) when a run is won; the newest goes last.
export function rememberWin(chron, e) {
  const id = e?.calling;
  if (!id) return null;
  const list = (Array.isArray(chron.wardenMemory) ? chron.wardenMemory : []).filter((x) => x !== id);
  list.push(id);
  while (list.length > WARDEN_MEMORY_KEEP) list.shift();
  chron.wardenMemory = list;
  return learnLine(id);
}
registerChronicleReducer('win', rememberWin);

// ---------- wrapped engine methods ----------
// Called once at the bottom of game.js, after every other mixin:
//   enterLevel    lines from a level's arrival (the Warden, the line, the bark)
//                 come after enterLevel's own; the ride home is told as the ride;
//                 then a kept lamp is lit (src/kept.js keepArrive)
//   throwItem     notes what was thrown, so only a potion counts for an alchemist's Warden
//   umbralBump    walking into a city lamp or a town lamp post touches it
//   choose        lamp, lamp-line and line-home choices
//   maybeWander, moveIn   newcomers never turn up inside a lit lamp's ring
//   splash        a Warden that remembers an alchemist shrugs off one thrown potion a phase
//   damage, addStatus     ...one that remembers a sapper ignores fire in its first phase;
//                 and a veteran's shades come when its second phase begins
//   combatOf      ...one that remembers a sellsword wears more armour
//   describeMonster       its tooltip says what it remembers
export function guardLamps(proto) {
  const enter = proto.enterLevel;
  proto.enterLevel = function enterLevelThenLamps(depth, opts = {}) {
    const outer = this._lampSay, said = [];
    this._lampSay = said;
    const mark = this.logMark();
    try { enter.call(this, depth, opts); } finally { this._lampSay = outer; }
    if (opts.lampHome) {
      // Not a scroll: the line. Tell the square's arrival as the ride.
      const lines = this.logAfter(mark);
      if (mark) lines.unshift(mark);
      const ride = lines.findLast((e) => /world lurches/.test(e.text));
      if (ride) ride.text = L.LAMP_TEXT.home;
    }
    for (const [text, cls] of said) this.msg(text, cls);
    // A kept lamp (src/kept.js) is lit after the whole arrival stream, so nothing
    // placed on arrival places differently for it.
    this.keepArrive?.();
  };
  const throwIt = proto.throwItem;
  proto.throwItem = function throwItemNoted(id, ...rest) {
    const it = this.player?.inv.find((x) => x.id === id);
    const outer = this._throwKind;
    this._throwKind = it ? this.idef(it)?.kind : null;
    try { return throwIt.call(this, id, ...rest); } finally { this._throwKind = outer; }
  };
  const bump = proto.umbralBump;
  proto.umbralBump = function umbralOrLampBump(x, y) {
    if (this.lampBump(x, y)) return true;
    return bump ? bump.call(this, x, y) : false;
  };
  const choose = proto.choose;
  proto.choose = function chooseWithLamps(i) {
    const c = this.s.pendingChoice;
    if (c && CHOICES.has(c.kind) && !this.s.over) { const r = this.chooseLamp(c, i); this.afterMove(); return r; }
    return choose.call(this, i);
  };
  const wander = proto.maybeWander;
  proto.maybeWander = function maybeWanderOutOfLamplight(...args) {
    const before = this.s.monsters.length;
    const r = wander.apply(this, args);
    this.shelterFrom(before);
    return r;
  };
  const moveIn = proto.moveIn;
  proto.moveIn = function moveInOutOfLamplight(...args) {
    const before = this.s.monsters.length;
    const r = moveIn.apply(this, args);
    this.shelterFrom(before);
    return r;
  };
  const splash = proto.splash;
  proto.splash = function splashPastWarden(x, y, r, fn, colour) {
    const sh = this._shatter;
    this._shatter = null;
    if (sh && sh.x === x && sh.y === y && sh.turn === this.s.turn) {
      const m = this.warden();
      const ph = m?.phase || 0;
      const cap = m?.memory?.shrugPotion === true ? 1 : Number(m?.memory?.shrugPotion) || 0; // a count at tier 2
      if (m && cap > 0 && Number(m.shrugged?.[ph] || 0) < cap && dist(m.x, m.y, x, y) <= r && this.blastReaches(x, y, m.x, m.y)) {
        (m.shrugged ||= {})[ph] = cap > 1 ? Number(m.shrugged[ph] || 0) + 1 : true;
        const f = fn;
        fn = (a) => (a === m ? undefined : f(a));
        this.msg('It remembers an alchemist. The potion runs off it like rain off slate.', 'warn');
        this.callout?.(m.x, m.y, 'Shrugged', '#c58bff', 1);
      }
    }
    return splash.call(this, x, y, r, fn, colour);
  };
  const damage = proto.damage;
  proto.damage = function damageWarden(target, n, kind, source, crit) {
    if (target !== this.player && target.memory?.fireproof && (!(target.phase > 0) || target.memory.fireproofAll) && FIRE_KINDS.has(kind)) {
      if (target._fireTurn !== this.s.turn) { target._fireTurn = this.s.turn; this.msg('It remembers a sapper. The fire finds nothing in it to burn.', 'warn'); }
      return;
    }
    const r = damage.call(this, target, n, kind, source, crit);
    if (target.memory?.callShades) this.wardenPhaseCheck(target);
    return r;
  };
  const addStatus = proto.addStatus;
  proto.addStatus = function addStatusWarden(a, k, turns) {
    if (a !== this.player && k === 'burning' && a.memory?.fireproof && (!(a.phase > 0) || a.memory.fireproofAll)) return false;
    return addStatus.call(this, a, k, turns);
  };
  const combatOf = proto.combatOf;
  proto.combatOf = function combatOfWarden(a) {
    const c = combatOf.call(this, a);
    if (a !== this.player && a.memory?.armour) c.ac += a.memory.armour;
    return c;
  };
  const describe = proto.describeMonster;
  proto.describeMonster = function describeWarden(m) {
    const d = describe.call(this, m);
    if (m.memory?.armour) d.armour += m.memory.armour;
    if (m.remembers?.length) {
      const t = m.remembers.join(', ');
      addSection(d, { id: 'remembers', order: 20, title: 'It remembers', text: `${t[0].toUpperCase()}${t.slice(1)}.` });
    }
    return d;
  };
}

// ---------- the Relit City register (roadmap group 8) ----------
// chron.flags.lamps = { [depth]: { relit, firstNight, firstBy, lastNight, byName: { name: n } } }
//   relit       on how many nights this lamp has been relit (once a night at most)
//   firstNight  the night it first burned again; firstBy who lit it then
//   lastNight   the latest night it was relit
//   byName      who has relit it and how often (at most L.REGISTER_NAMES names;
//               the ones with the fewest relights drop off first, firstBy never does)
// Display and story only: the Shaft, the Night card and a log line read it. The
// in-run effects (town glow, the Warden's health, the line) stay per run, on s.lamps.
// No Chronicle version step: `flags` has always been a free-form object, and a
// Chronicle without the key simply has an empty register. Lamps relit before the
// register was kept are only in totals.lampsLit: when the register is first
// written, flags.lampsBefore keeps that count (see lampRegister().unrecorded).
export const LAMP_COUNT = L.LAMP_DEPTHS[1] - L.LAMP_DEPTHS[0] + 1;
const plainObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const lampDepth = (d) => Number.isInteger(d) && d >= L.LAMP_DEPTHS[0] && d <= L.LAMP_DEPTHS[1];
const count = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Math.floor(Number(n)) : 0);

// One lamp's entry, cleaned up (junk dropped), or null if it was never relit.
export function lampEntry(chron, depth) {
  const reg = chron?.flags?.lamps;
  const e = plainObj(reg) ? reg[depth] : null;
  if (!plainObj(e) || !count(e.relit)) return null;
  const byName = plainObj(e.byName) ? Object.entries(e.byName).filter(([k, n]) => k && count(n)).map(([k, n]) => [k, count(n)]) : [];
  byName.sort((a, b) => b[1] - a[1]);
  return { depth, relit: count(e.relit), firstNight: count(e.firstNight) || null, firstBy: typeof e.firstBy === 'string' && e.firstBy ? e.firstBy : null, lastNight: count(e.lastNight) || null, byName };
}

// The whole register, for the Shaft: { lamps: [entry or null, by depth], ever, total, unrecorded, allNight }.
export function lampRegister(chron) {
  const lamps = [];
  let ever = 0;
  for (let d = L.LAMP_DEPTHS[0]; d <= L.LAMP_DEPTHS[1]; d++) {
    const e = lampEntry(chron, d);
    lamps.push(e);
    if (e) ever++;
  }
  const unrecorded = plainObj(chron?.flags?.lamps) ? count(chron.flags.lampsBefore) : count(chron?.totals?.lampsLit);
  return { lamps, ever, total: LAMP_COUNT, unrecorded, allNight: count(chron?.flags?.lampsAll) || null };
}

// Fold one 'lampLit' event into the register (c is advanceChronicle's private copy).
export function registerLamp(c, depth, name) {
  if (!lampDepth(depth)) return null;
  if (!plainObj(c.flags.lamps)) {
    c.flags.lamps = {};
    const before = count(c.totals.lampsLit);
    if (before) c.flags.lampsBefore = before; else delete c.flags.lampsBefore;
  }
  const reg = c.flags.lamps, night = c.night;
  const was = plainObj(reg[depth]) ? reg[depth] : null;
  if (was && was.lastNight === night) return null; // once a night
  const who = String(name || '').trim() || 'Someone';
  const e = reg[depth] = was && count(was.relit) ? was : { relit: 0, firstNight: night, firstBy: who, lastNight: null, byName: {} };
  if (!plainObj(e.byName)) e.byName = {};
  const first = !count(e.relit);
  e.relit = count(e.relit) + 1;
  e.lastNight = night;
  e.byName[who] = count(e.byName[who]) + 1;
  const names = Object.keys(e.byName);
  if (names.length > L.REGISTER_NAMES) {
    // Drop the names with the fewest relights (the earliest written first), never the first lighter or tonight's.
    const drop = names.filter((k) => k !== e.firstBy && k !== who).sort((a, b) => count(e.byName[a]) - count(e.byName[b]));
    for (const k of drop.slice(0, names.length - L.REGISTER_NAMES)) delete e.byName[k];
  }
  if (!first) return null;
  const lines = [L.REGISTER_TEXT.firstOne(depth)];
  // Long game III: the district's last lamp came in, and its people open a stall
  // in Emberwell (src/stalls.js; folded on the Night card by foldStallLines).
  const district = districtAt(depth);
  if (district && STALLS.some((st) => st.stall === district.id)) {
    const depths = [];
    for (let d = Math.max(district.depths[0], L.LAMP_DEPTHS[0]); d <= Math.min(district.depths[1], L.LAMP_DEPTHS[1]); d++) depths.push(d);
    if (depths.every((d) => d === depth || lampEntry(c, d))) lines.push(STALL_TEXT.opens(district.name));
  }
  if (!c.flags.lampsAll && lampRegister(c).ever >= LAMP_COUNT) {
    c.flags.lampsAll = night;
    lines.push(L.REGISTER_TEXT.all(LAMP_COUNT));
  }
  return lines;
}
// One reducer for both: the register is written before the lifetime count goes up,
// so flags.lampsBefore is the count from before the register.
// The Chronicle counts every lamp you have ever relit (chron.totals.lampsLit).
registerChronicleReducer('lampLit', (c, e, summary) => {
  const lines = registerLamp(c, Number(e.depth), summary?.name);
  c.totals.lampsLit = (c.totals.lampsLit || 0) + 1;
  return lines;
});

// Night card lines: several lamps relit for the first time on one night read as
// one line (in place of the first of them).
export function foldLampLines(lines = []) {
  const depths = [];
  const one = /^The lamp at depth (\d+) burns for the first time since the city went dark\./;
  let at = -1;
  const out = [];
  for (const l of lines) {
    const m = typeof l === 'string' && l.match(one);
    if (!m) { out.push(l); continue; }
    if (at < 0) { at = out.length; out.push(l); }
    depths.push(Number(m[1]));
  }
  if (depths.length > 1) out[at] = L.REGISTER_TEXT.firstMany(depths);
  return out;
}
