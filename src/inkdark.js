// The Inkdark (roadmap group 6, "Light against dark"): the dark that creeps
// back. Mixed into Game.prototype (bottom of game.js); no DOM here. The numbers
// and words are in src/data/inkdark.js; the pack that wires it up is
// src/packs/inkdark.js.
//
// Wells. On your first arrival on a level of depth INK.depth (4-14), one night
// well (T.NIGHT_WELL) is set on the floor farthest from both stairs, and a
// second one, at least INK.wellGap away, INK.secondWell of the time. A well
// only goes where all eight cells round it can be walked, so it never cuts a
// way off. Placement and spreading draw from the level's own ink rng
// (lv.inkRng), never the game's, so the rest of the level plays out the same.
//
// Spread. lv.inkTurns counts the turns you spend on the level. Once it passes
// leakTurns() (INK.leakAt at depth 4, INK.leakPerDepth fewer each depth deeper,
// never below INK.leakMin) the wells leak: every INK.growEvery turns the ink
// grows by up to INK.growBy cells a well, into unlit floor (INKABLE tiles, no
// fire, no light at all, not a relit lamp's ring) beside the ink, up to INK.cap
// of the level's floor. The cells it can grow from are kept in a frontier set
// (rebuilt from the layer when needed, never a full scan a turn).
//
// Pushing it back. Your carried lantern at Open or brighter pushes back up to
// INK.recede ink cells a turn, nearest first, among those it lights. Fire laid
// on ink burns it away (the surfSet wrapper below); lasting light laid on it
// (a scroll of radiance, a wand of dawn) clears it. While you are away from the
// level it recedes too: one cell from its outer edge per INK.awayEvery turns.
//
// What it does. Standing in ink with your lantern in hand, it burns INK.burn
// times the oil (the 'oilBurn' filter) and you cannot rest. Every
// INK.spawnEvery turns the ink gives up one inkling per INK.spawnPer cells (at
// most INK.spawnMax alive). Inklings keep to the ink unless they are hunting,
// and burn in full light (INK.lightBite a turn). A level with a well draws
// wanderers more slowly (WANDER_EVERY 260 -> INK.wanderEvery 300).
//
// Saved state, all plain data on the level: lv.inkWells, lv.inkRng,
// lv.inkTurns, lv.inkCap, lv.inkN, lv.inkLeft, lv.inkSaid and the per-cell
// layer lv.ink (in LAYERS, made at the first leak, dropped if a level is
// switched off). SAVE_VERSION 9.
import { T, TILE } from './tiles.js';
import { idx, inside, LAYERS, distanceMap, inSpecial } from './mapgen.js';
import { dist, edist } from './fov.js';
import { Rng, hashSeed } from './rng.js';
import { INK, INK_ENABLED, INKABLE, INK_WORDS } from './data/inkdark.js';
import { SURFACES } from './data/surfaces.js';
import { FIRE_SPLASH } from './landmarks.js';

// The ink layer travels with the level when it is saved or kept.
if (!LAYERS.includes('ink')) LAYERS.push('ink');

const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
const FIRE_CODE = SURFACES.fire.code;
let inkable = null;
const inkableTile = (t) => (inkable ||= new Set(INKABLE.map((n) => T[n]).filter((v) => v != null))).has(t);

export const inkMethods = {
  // Is the Inkdark on for this game? (INK_ENABLED, and not switched off for a
  // run with game.noInk, which the sim's --no-ink sets, or reg.noInk.)
  inkOn() { return INK_ENABLED && !this.noInk && !this.reg?.noInk; },
  // Does this level have night wells (and the Inkdark is on)?
  inkLevel(lv = this.level) { return !!lv?.inkWells?.length && this.inkOn(); },
  // Is there ink at (x, y)?
  inkAt(x, y, lv = this.level) {
    return !!lv?.ink && x >= 0 && y >= 0 && x < lv.w && y < lv.h && lv.ink[y * lv.w + x] === 1 && this.inkOn();
  },
  // Are you standing in ink?
  inInk() { const p = this.player; return !!p && this.inkAt(p.x, p.y); },
  // Turns on a level of this depth before its wells leak.
  leakTurns(depth = this.s.depth) {
    return Math.max(INK.leakMin, INK.leakAt - INK.leakPerDepth * Math.max(0, depth - INK.depth[0]));
  },
  // Turns until the wells here leak (0 once leaking), or null on a level without wells.
  inkLeakIn() {
    const lv = this.level;
    if (!this.inkLevel(lv)) return null;
    return Math.max(0, this.leakTurns() - (lv.inkTurns || 0));
  },
  inkRngOf(lv) {
    const r = new Rng(lv.inkRng || 1);
    return { r, done: () => { lv.inkRng = r.s; } };
  },

  // ---------- wells ----------
  // 'levelStart': set the wells on a first arrival; on a return, the ink has
  // drawn back while you were away.
  inkArrive(info) {
    const lv = this.level, s = this.s;
    if (!lv || !(s.depth > 0) || !this.inkOn()) return;
    if (!info?.revisit) { if (!lv.inkPlaced) this.placeWells(); return; }
    this.inkAway();
  },
  // 'leaveLevel': remember when you left, for the ink drawing back.
  inkLeave() {
    const lv = this.level;
    if (lv?.inkWells) lv.inkLeft = this.s.turn;
    this._inkFront = null;
  },
  // Set this level's night wells. Returns how many.
  placeWells() {
    const lv = this.level, s = this.s, p = this.player;
    lv.inkPlaced = 1;
    if (s.depth < INK.depth[0] || s.depth > INK.depth[1]) return 0;
    lv.inkRng = hashSeed(`ink|${s.seed}|${s.depth}`);
    const { r, done } = this.inkRngOf(lv);
    const dS = distanceMap(lv, lv.start.x, lv.start.y), dD = lv.stairs ? distanceMap(lv, lv.stairs.x, lv.stairs.y) : dS;
    const cands = [];
    for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) {
      const i = idx(lv, x, y);
      if (lv.tiles[i] !== T.FLOOR || lv.lit[i] || dS[i] < 0 || dD[i] < 0) continue;
      if (N8.some(([dx, dy]) => { const t = lv.tiles[idx(lv, x + dx, y + dy)]; return !TILE[t]?.walk || t === T.DOOR || t === T.STAIRS || t === T.UPSTAIRS; })) continue;
      if (inSpecial(lv, x, y) || (x === p.x && y === p.y) || this.monsterAt(x, y) || this.trapAt?.(x, y) || this.s.items.some((it) => it.x === x && it.y === y)) continue;
      if (this.lampSheltered?.(x, y) || lv.surf?.[i]) continue;
      cands.push({ x, y, i, score: Math.min(dS[i], dD[i]) + r.float() });
    }
    const wells = [];
    cands.sort((a, b) => b.score - a.score);
    if (cands.length) wells.push(cands[0]);
    if (wells.length && r.chance(INK.secondWell)) {
      const second = cands.find((c) => dist(c.x, c.y, wells[0].x, wells[0].y) >= INK.wellGap);
      if (second) wells.push(second);
    }
    done();
    if (!wells.length) return 0;
    let floor = 0;
    for (let i = 0; i < lv.tiles.length; i++) if (inkableTile(lv.tiles[i])) floor++;
    for (const wl of wells) lv.tiles[wl.i] = T.NIGHT_WELL;
    lv.inkWells = wells.map((wl) => [wl.x, wl.y]);
    lv.inkTurns = 0;
    lv.inkN = 0;
    lv.inkCap = Math.floor(floor * INK.cap);
    lv.inkSaid = {};
    lv.version = (lv.version || 0) + 1;
    this.lightDirty?.();
    return wells.length;
  },

  // ---------- the frontier ----------
  // The cells ink can grow from: the wells and every ink cell with a neighbour
  // that is not ink. Kept between turns on the game (not saved), rebuilt from
  // the layer when the level changes.
  inkFront() {
    const lv = this.level, c = this._inkFront;
    if (c && c.lv === lv) return c.set;
    const set = new Set(), w = lv.w;
    for (const [x, y] of lv.inkWells || []) set.add(idx(lv, x, y));
    if (lv.ink) for (let i = 0; i < lv.ink.length; i++) {
      if (lv.ink[i] !== 1) continue;
      const x = i % w, y = (i / w) | 0;
      if (N8.some(([dx, dy]) => inside(lv, x + dx, y + dy) && lv.ink[(y + dy) * w + x + dx] !== 1)) set.add(i);
    }
    this._inkFront = { lv, set };
    return set;
  },
  // Can ink spread onto cell i now? (Floor of the right kind, no ink yet, no
  // light at all, no fire, not inside a relit lamp's ring.)
  inkCanTake(i, map) {
    const lv = this.level, t = lv.tiles[i];
    if (lv.ink?.[i] === 1 || !inkableTile(t) || lv.lit[i] || map[i] > 0) return false;
    if (lv.surf && lv.surf[i] === FIRE_CODE) return false;
    const x = i % lv.w, y = (i / lv.w) | 0;
    return !this.lampSheltered?.(x, y) && !this.inHallow?.(x, y); // nor into a Hallowed Ring (src/faith.js)
  },
  inkSet(i, v) {
    const lv = this.level;
    if (!lv.ink) lv.ink = new Array(lv.w * lv.h).fill(0);
    if ((lv.ink[i] === 1) === !!v) return false;
    lv.ink[i] = v ? 1 : 0;
    lv.inkN = Math.max(0, (lv.inkN || 0) + (v ? 1 : -1));
    const front = this._inkFront?.lv === lv ? this._inkFront.set : null;
    if (front) {
      const w = lv.w, x = i % w, y = (i / w) | 0;
      if (v) front.add(i);
      else {
        front.delete(i);
        // Its ink neighbours now border clear floor: they can grow again.
        for (const [dx, dy] of N8) {
          const xx = x + dx, yy = y + dy;
          if (inside(lv, xx, yy) && lv.ink[yy * w + xx] === 1) front.add(yy * w + xx);
        }
      }
    }
    lv.inkV = (lv.inkV || 0) + 1;
    return true;
  },

  // ---------- every turn ----------
  // The 'turn' event.
  inkTurn() {
    const lv = this.level, s = this.s;
    if (s.over || !this.inkLevel(lv)) return;
    lv.inkTurns = (lv.inkTurns || 0) + 1;
    const since = lv.inkTurns - this.leakTurns();
    if (since < 0) return;
    if (!lv.inkSaid?.leak) {
      (lv.inkSaid ||= {}).leak = 1;
      this.msg(INK_WORDS.leak, 'warn');
      this.interrupt = 'ink';
      const [wx, wy] = lv.inkWells[0];
      this.fx.push({ t: 'ink', x: wx, y: wy });
      if (!lv.ink) lv.ink = new Array(lv.w * lv.h).fill(0);
    }
    if (since % INK.growEvery === 0) this.inkGrow();
    this.inkRecede();
    if (since > 0 && since % INK.spawnEvery === 0) this.inkSpawn();
    this.inkBurnInklings();
    this.inkNear();
  },
  // Grow every well's ink by up to INK.growBy cells. Returns the cells added.
  inkGrow() {
    const lv = this.level, w = lv.w, map = this.lightMap();
    const room = (lv.inkCap || 0) - (lv.inkN || 0);
    if (room <= 0) return 0;
    const front = this.inkFront(), cand = [], seen = new Set();
    for (const i of [...front]) {
      if (lv.ink?.[i] !== 1 && lv.tiles[i] !== T.NIGHT_WELL) { front.delete(i); continue; }
      const x = i % w, y = (i / w) | 0;
      let inner = true;
      for (const [dx, dy] of N8) {
        const xx = x + dx, yy = y + dy;
        if (!inside(lv, xx, yy)) continue;
        const j = yy * w + xx;
        if (lv.ink?.[j] === 1) continue;
        inner = false;
        if (!seen.has(j) && this.inkCanTake(j, map)) { seen.add(j); cand.push(j); }
      }
      // Ink all round it: it cannot grow until some of that ink goes (inkSet adds it back then).
      if (inner && lv.tiles[i] !== T.NIGHT_WELL) front.delete(i);
    }
    if (!cand.length) return 0;
    // By cell, not by the order the frontier was built in: a loaded game (which
    // rebuilds the frontier from the layer) grows exactly as the one never saved.
    cand.sort((a, b) => a - b);
    const { r, done } = this.inkRngOf(lv);
    const n = Math.min(room, cand.length, INK.growBy * lv.inkWells.length);
    for (let k = 0; k < n; k++) {
      const j = k + Math.floor(r.float() * (cand.length - k));
      [cand[k], cand[j]] = [cand[j], cand[k]];
      this.inkSet(cand[k], 1);
    }
    done();
    const seenNow = cand.slice(0, n).filter((i) => this.vis?.[i]);
    if (seenNow.length) this.fx.push({ t: 'ink', x: seenNow[0] % w, y: (seenNow[0] / w) | 0, cells: seenNow.length });
    return n;
  },
  // Your lantern pushes the ink back: up to INK.recede cells it lights, nearest first.
  inkRecede() {
    const lv = this.level, p = this.player;
    if (!lv.inkN || !this.carried() || !(p.oil > 0)) return 0;
    const st = this.stats();
    if (!st.lit || !(st.dial >= INK.recedeDial) || !(st.light > 0)) return 0;
    const map = this.lightMap(), R = Math.ceil(st.light), got = [];
    for (let y = p.y - R; y <= p.y + R; y++) for (let x = p.x - R; x <= p.x + R; x++) {
      if (!inside(lv, x, y)) continue;
      const i = y * lv.w + x;
      if (lv.ink[i] === 1 && map[i] === 2 && edist(x, y, p.x, p.y) <= st.light + 0.5) got.push([edist(x, y, p.x, p.y), i]);
    }
    if (!got.length) return 0;
    got.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const n = Math.min(INK.recede, got.length);
    for (let k = 0; k < n; k++) this.inkSet(got[k][1], 0);
    if (!lv.inkSaid.recede) { lv.inkSaid.recede = 1; this.msg(INK_WORDS.recede, 'info'); }
    this.discover?.('ink-burnt');
    const s = this.s;
    if (!(this._inkFxTurn != null && s.turn - this._inkFxTurn < 4 && s.turn >= this._inkFxTurn)) {
      this._inkFxTurn = s.turn;
      this.fx.push({ t: 'inkBack', x: got[0][1] % lv.w, y: (got[0][1] / lv.w) | 0, cells: n });
    }
    return n;
  },
  // Clear these cells of ink (fire, lasting light). why: 'fire' or 'light'.
  inkClear(list, why = 'fire') {
    const lv = this.level;
    if (!lv?.ink || !lv.inkN) return 0;
    let n = 0, seen = null;
    for (const i of list) if (this.inkSet(i, 0)) { n++; if (this.vis?.[i] && seen == null) seen = i; }
    if (seen != null) {
      const s = this.s;
      if (!(s.inkBurnSaid != null && s.turn - s.inkBurnSaid <= 3)) this.msg(why === 'fire' ? INK_WORDS.burnt : INK_WORDS.radiance, 'info');
      s.inkBurnSaid = s.turn;
      this.fx.push({ t: 'inkBurn', x: seen % lv.w, y: (seen / lv.w) | 0 });
      this.discover?.('ink-burnt');
    }
    return n;
  },
  // Lasting light (lv.lit) never has ink on it: clear any that lies under it now.
  inkUnderLasting() {
    const lv = this.level;
    if (!lv?.ink || !lv.inkN) return 0;
    const list = [];
    for (let i = 0; i < lv.ink.length; i++) if (lv.ink[i] === 1 && lv.lit[i]) list.push(i);
    return list.length ? this.inkClear(list, 'light') : 0;
  },
  // Tidy the ink after something changed the level under it without going
  // through lightArea/lightPath (a relit lamp's ring, Velvetcap's glowcaps,
  // regrown roots, a trap you spot): ink never lies on lasting light (cleared,
  // with the radiance line when you see it), nor inside a relit lamp's ring
  // (the same), and never on a tile it could not spread onto (cleared
  // quietly). Only cells in list if given, else the whole layer. Returns the
  // cells cleared.
  inkTidy(list = null) {
    const lv = this.level;
    if (!lv?.ink || !lv.inkN) return 0;
    const lit = [], off = [];
    const look = (i) => {
      if (lv.ink[i] !== 1) return;
      if (!inkableTile(lv.tiles[i])) off.push(i);
      else if (lv.lit[i] || this.lampSheltered?.(i % lv.w, (i / lv.w) | 0)) lit.push(i);
    };
    if (list) for (const i of list) look(i);
    else for (let i = 0; i < lv.ink.length; i++) look(i);
    for (const i of off) this.inkSet(i, 0);
    return off.length + (lit.length ? this.inkClear(lit, 'light') : 0);
  },
  // Would your lantern push back the ink on (x, y) this turn? The same test as
  // inkRecede: carried, lit, oil in it, at Open or brighter, (x, y) fully lit
  // and inside your own light's radius. (Lightview reads it.)
  inkPushedAt(x, y) {
    const lv = this.level, p = this.player;
    if (!lv || !p || !this.carried() || !(p.oil > 0)) return false;
    const st = this.stats();
    if (!st.lit || !(st.dial >= INK.recedeDial) || !(st.light > 0)) return false;
    return this.lightMap()[idx(lv, x, y)] === 2 && edist(x, y, p.x, p.y) <= st.light + 0.5;
  },
  // A return to the level: the ink drew back while you were away, from its outer edge.
  inkAway() {
    const lv = this.level, s = this.s;
    this._inkFront = null;
    if (!this.inkLevel(lv) || lv.inkLeft == null) return 0;
    const n = Math.floor(Math.max(0, s.turn - lv.inkLeft) / INK.awayEvery);
    delete lv.inkLeft;
    if (!n || !lv.inkN || !lv.ink) return 0;
    // Distance from the wells through the ink; the farthest goes first (cut-off ink before anything).
    const w = lv.w, far = new Map();
    let ring = lv.inkWells.map(([x, y]) => idx(lv, x, y)), d = 0;
    const seen = new Set(ring);
    while (ring.length) {
      const next = [];
      for (const i of ring) {
        if (lv.ink[i] === 1) far.set(i, d);
        const x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) {
          const xx = x + dx, yy = y + dy;
          if (!inside(lv, xx, yy)) continue;
          const j = yy * w + xx;
          if (seen.has(j) || lv.ink[j] !== 1) continue;
          seen.add(j); next.push(j);
        }
      }
      ring = next; d++;
    }
    const all = [];
    for (let i = 0; i < lv.ink.length; i++) if (lv.ink[i] === 1) all.push([far.has(i) ? far.get(i) : Infinity, i]);
    all.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const take = all.slice(0, n).map((a) => a[1]);
    for (const i of take) this.inkSet(i, 0);
    this._inkFront = null;
    return take.length;
  },

  // ---------- inklings ----------
  inklingsAlive() { return this.s.monsters.filter((m) => m.hp > 0 && m.type === 'inkling').length; },
  // Every INK.spawnEvery turns: one inkling per INK.spawnPer ink cells, out of sight if it can be.
  inkSpawn() {
    const lv = this.level, p = this.player;
    if (!this.reg.monster?.inkling) return 0;
    const want = Math.min(Math.floor((lv.inkN || 0) / INK.spawnPer), INK.spawnMax - this.inklingsAlive());
    if (want <= 0) return 0;
    const map = this.lightMap(), spots = [];
    for (let i = 0; i < lv.ink.length; i++) {
      if (lv.ink[i] !== 1 || map[i] > 0) continue;
      const x = i % lv.w, y = (i / lv.w) | 0;
      if (dist(x, y, p.x, p.y) < 3 || !this.isFree(x, y, { type: 'inkling' })) continue;
      spots.push(i);
    }
    if (!spots.length) return 0;
    const { r, done } = this.inkRngOf(lv);
    let n = 0, seen = false;
    for (; n < want && spots.length; n++) {
      const i = spots.splice(Math.floor(r.float() * spots.length), 1)[0];
      const m = this.spawn('inkling', i % lv.w, (i / lv.w) | 0, { hunting: false });
      m.asleep = false;
      if (this.vis?.[i]) seen = true;
    }
    done();
    if (seen) { this.msg(INK_WORDS.spawn, 'warn'); this.interrupt = 'monster'; }
    return n;
  },
  // An inkling that is not hunting keeps to the ink: now and then a step to
  // another ink cell, never off it. Its def's act() (src/packs/inkdark.js).
  inklingAct(m, info) {
    if (m.hunting || m.investigate || m.status?.afraid) return false;
    if (!this.rng.chance(0.25)) return true;
    const steps = N8.filter(([dx, dy]) => this.inkAt(m.x + dx, m.y + dy) && this.canStep(m, m.x + dx, m.y + dy));
    if (steps.length) { const [dx, dy] = this.rng.pick(steps); this.moveMonster(m, m.x + dx, m.y + dy); }
    return true;
  },
  // Inklings standing in full light burn.
  inkBurnInklings() {
    const s = this.s;
    let map = null;
    for (const m of s.monsters) {
      if (m.hp <= 0 || m.type !== 'inkling') continue;
      map ||= this.lightMap();
      if (map[idx(this.level, m.x, m.y)] !== 2) continue;
      const seen = this.canSee(m);
      this.damage(m, INK.lightBite, 'light', null);
      if (seen && m.hp <= 0) this.msg(`${this.cap(this.name(m, true))} ${INK_WORDS.lightBurn}.`, 'info');
      if (s.over) return;
    }
  },
  // The first time the ink comes within INK.nearWarn of you on a level, you are told.
  inkNear() {
    const lv = this.level, p = this.player;
    if (lv.inkSaid?.near || !lv.inkN) return;
    const R = INK.nearWarn;
    for (let y = p.y - R; y <= p.y + R; y++) for (let x = p.x - R; x <= p.x + R; x++) {
      if (!inside(lv, x, y)) continue;
      const i = y * lv.w + x;
      if (lv.ink[i] === 1 && this.vis?.[i]) {
        lv.inkSaid.near = 1;
        this.msg(INK_WORDS.near, 'warn');
        this.interrupt = 'ink';
        return;
      }
    }
  },
  // The 'moved' event: stepping into ink with your lantern in hand, said once a level.
  inkStep(who) {
    const lv = this.level;
    if (who !== this.player || !this.inInk() || lv.inkSaid?.step || !this.carried()) return;
    lv.inkSaid.step = 1;
    this.msg(INK_WORDS.step, 'warn');
  },

  // ---------- the tooltip ----------
  // { ink, well, leakIn } for (x, y), or null.
  inkLook(x, y) {
    const lv = this.level;
    if (!this.inkLevel(lv) || !inside(lv, x, y)) return null;
    const well = lv.tiles[idx(lv, x, y)] === T.NIGHT_WELL, ink = this.inkAt(x, y);
    if (!well && !ink) return null;
    return { ink, well, leakIn: this.inkLeakIn() };
  },
};

// Fire burns ink away, and lasting light clears it: wrap the surface writer
// (any fire laid on a cell, src/surfaces.js) and the two lasting-light writers
// (lightArea: a scroll of radiance; lightPath: a wand of dawn).
export function installInk(proto) {
  if (proto._inkInstalled) return;
  proto._inkInstalled = true;
  const surfSet = proto.surfSet;
  if (surfSet) proto.surfSet = function surfSetInk(i, code, turns) {
    const out = surfSet.call(this, i, code, turns);
    if (code === FIRE_CODE && this.level?.ink?.[i] === 1) this.inkClear([i], 'fire');
    return out;
  };
  // Fire splashed on ink (a thrown potion of fire, a fireball, a barrel going
  // up: the FIRE_SPLASH colours) burns it away too, though it lays no fire.
  const splash = proto.splash;
  if (splash) proto.splash = function splashInk(x, y, r, fn, colour) {
    const out = splash.call(this, x, y, r, fn, colour);
    const lv = this.level;
    if (FIRE_SPLASH.has(colour) && lv?.ink && lv.inkN) {
      const R = Math.max(0, r | 0), list = [];
      for (let yy = y - R; yy <= y + R; yy++) for (let xx = x - R; xx <= x + R; xx++) {
        if (!inside(lv, xx, yy) || lv.ink[idx(lv, xx, yy)] !== 1) continue;
        if (dist(xx, yy, x, y) <= R && this.blastReaches(x, y, xx, yy)) list.push(idx(lv, xx, yy));
      }
      if (list.length) this.inkClear(list, 'fire');
    }
    return out;
  };
  // Other writers of lasting light or of the tiles: tidy what they leave.
  const lightLamp = proto.lightLamp;
  if (lightLamp) proto.lightLamp = function lightLampInk(...args) {
    const out = lightLamp.apply(this, args);
    if (this.level?.inkN) this.inkTidy();
    return out;
  };
  const regrowRoots = proto.regrowRoots;
  if (regrowRoots) proto.regrowRoots = function regrowRootsInk(...args) {
    const out = regrowRoots.apply(this, args);
    const lv = this.level;
    if (out?.length && lv?.inkN) this.inkTidy(out.map(([x, y]) => idx(lv, x, y)));
    return out;
  };
  const spotTraps = proto.spotTraps;
  if (spotTraps) proto.spotTraps = function spotTrapsInk(...args) {
    const out = spotTraps.apply(this, args);
    const lv = this.level;
    if (lv?.inkN && lv.traps?.length) this.inkTidy(lv.traps.filter((tr) => tr.found).map((tr) => idx(lv, tr.x, tr.y)));
    return out;
  };
  for (const name of ['lightArea', 'lightPath']) {
    const base = proto[name];
    if (!base) continue;
    proto[name] = function inkLasting(...args) {
      const out = base.apply(this, args);
      if (this.level?.inkN) this.inkUnderLasting();
      return out;
    };
  }
}
