// The Dawn Road home (roadmap group 7): carry the Dawnstone back up to
// Emberwell. An engine mixin (no DOM): dawnRoadMethods is mixed into
// Game.prototype at the bottom of game.js, and installDawnRoad() wraps a few
// engine methods (listed at the bottom of this file). Numbers and words live in
// src/data/dawnroad.js; the wiring (the ending, the hollow, events) in
// src/packs/dawnroad.js. The rules are listed at the top of src/data/dawnroad.js.
//
// Run state (plain JSON, saved with the run; no per-level state):
//   s.dawn          { carrying, depth, turn } from lifting the stone (src/game.js)
//   s.dawn.road     { from, turn, top, depths, refuge: { depth: true } } once the road is taken:
//                   top is the shallowest depth reached, depths = from - top (depths climbed;
//                   going back down never adds to it)
//   s.dawn.rise     { depth, x, y, turn, hp: [hp, ...] } hollows still to climb out on this depth
//   s.dawn.fell     { by, depth } when you fell on the road (an ordinary win)
//   s.ending        'dawn' when you reached Emberwell; 'road' when you fell on the way
import { idx, randomFloor } from './mapgen.js';
import { T } from './tiles.js';
import { dist } from './fov.js';
import { DAWN, ROAD_TEXT, DAWN_MEMORY } from './data/dawnroad.js';
import { registerChronicleReducer } from './chronicle.js';
import { rememberWin } from './lamps.js';

export const dawnRoadMethods = {
  // ---------- queries ----------
  // Are you on the road home (the stone in your hands, the run going on)?
  onDawnRoad() { return !!(this.s?.dawn?.road && this.s.dawn.carrying && !this.s.over); },
  // Hollows on this level, alive.
  hollowsHere() { return (this.s?.monsters || []).filter((m) => m.hp > 0 && this.mdef(m)?.hollow); },

  // ---------- setting out ----------
  // The Dawnstone's 'road' ending (src/packs/dawnroad.js). The world has stood
  // still since the stone was lifted; this sets it going again.
  takeDawnRoad() {
    const s = this.s, p = this.player;
    if (!s.dawn?.carrying || s.over) return false;
    s.dawn.road = { from: s.depth, turn: s.turn, top: s.depth, depths: 0, refuge: {} };
    this.msg(ROAD_TEXT.start, 'story');
    this.callout?.(p.x, p.y, 'The Dawn Road', '#ffe08a', 3);
    this.fx.push({ t: 'roadStart', x: p.x, y: p.y });
    this.lightDirty?.();
    this.roadWake();
    this.roadRise(p.x, p.y, [], DAWN.hollowsFirst);
    this.interrupt = 'road';
    this.emit('dawnRoad', s.depth);
    this.advance();
    return true;
  },

  // ---------- every depth wakes and hunts ----------
  roadWake() {
    const p = this.player;
    let n = 0;
    for (const m of this.s.monsters) {
      if (m.hp <= 0 || m.disguised || m.peaceful) continue;
      const d = this.mdef(m);
      if (!d || d.townsfolk) continue;
      if (m.asleep || !m.hunting) n++;
      m.asleep = false; m.hunting = true; m.lost = 0; m.target = { x: p.x, y: p.y };
      delete m.investigate;
    }
    return n;
  },

  // ---------- hollows follow you ----------
  // Queue hollows to climb out at (x, y): the ones that followed you (their
  // health in `hp`), and `fresh` new ones, DAWN.hollowMax at most.
  roadRise(x, y, hp = [], fresh = this.roadFresh()) {
    const s = this.s, full = this.reg.monster.hollow?.hp || 1;
    const list = hp.slice(0, DAWN.hollowMax);
    for (let k = 0; k < fresh && list.length < DAWN.hollowMax; k++) list.push(full);
    s.dawn.rise = list.length ? { depth: s.depth, x, y, turn: s.turn + DAWN.hollowDelay, hp: list } : null;
  },
  // New hollows on arriving at a depth: DAWN.hollowsPerDepth, one more for every
  // DAWN.hollowsEvery depths already climbed (the dark wants its stone back more).
  roadFresh() {
    const n = this.s.dawn?.road?.depths || 0;
    return DAWN.hollowsPerDepth + (DAWN.hollowsEvery > 0 ? Math.floor(n / DAWN.hollowsEvery) : 0);
  },
  // 'leaveLevel' on the road: the hollows here come after you.
  roadLeave() {
    const s = this.s;
    if (!this.onDawnRoad()) return;
    const here = this.hollowsHere();
    const waiting = s.dawn.rise && s.dawn.rise.depth === s.depth ? s.dawn.rise.hp : [];
    s.dawn.follow = [...here.map((m) => m.hp), ...waiting];
    for (const m of here) { m.hp = 0; }
    s.monsters = s.monsters.filter((m) => m.hp > 0);
    s.dawn.rise = null;
  },
  // After arriving on a depth (not the town) on the road. Only a new shallowest
  // depth counts as climbed: going back down (allowed) and up again adds nothing.
  roadArrive(from) {
    const s = this.s, p = this.player, road = s.dawn.road;
    const top = Math.min(road.top ?? road.from - (road.depths || 0), s.depth);
    road.top = top;
    road.depths = Math.max(0, road.from - top);
    const woke = this.roadWake();
    if (woke) this.msg(ROAD_TEXT.wake(this.placeName?.(s.depth) ?? `Depth ${s.depth}`), 'warn');
    const follow = s.dawn.follow || [];
    s.dawn.follow = null;
    if (follow.length) this.msg(ROAD_TEXT.follow(follow.length, !(from < s.depth)), 'warn');
    this.roadRise(p.x, p.y, follow);
  },
  // 'turn': whatever hunts you on the road never loses you (the stone's light
  // shows it the way), and one hollow a turn climbs out, once their time has come.
  roadTurn() {
    const s = this.s, r = s.dawn?.rise, p = this.player;
    if (!this.onDawnRoad()) return;
    if (DAWN.track) for (const m of s.monsters) if (m.hunting && m.hp > 0 && !m.asleep) { m.target = { x: p.x, y: p.y }; m.lost = 0; }
    this.roadShelter();
    this.roadRefuge();
    if (!r || r.depth !== s.depth || s.turn < r.turn || !r.hp.length) return;
    const spot = this.roadRiseSpot(r.x, r.y);
    if (!spot) return; // the stairs are crowded: it waits
    const hp = r.hp.shift();
    if (!r.hp.length) s.dawn.rise = null;
    const m = this.spawn('hollow', spot.x, spot.y, { hunting: true });
    m.hp = Math.max(1, Math.min(m.maxHp, hp));
    m.target = { x: this.player.x, y: this.player.y };
    this.fx.push({ t: 'hollow', x: spot.x, y: spot.y });
    const seen = this.vis?.[idx(this.level, spot.x, spot.y)];
    this.msg(seen ? ROAD_TEXT.hollowSeen : ROAD_TEXT.hollowHeard, 'warn');
    if (!seen) this.interrupt = this.interrupt || 'monster';
  },

  // Where the next hollow climbs out: the stairs you came by, or a free tile
  // near them. Never inside a lit lamp's ring: when the stairs lie in one, it
  // climbs out at the nearest free tile outside the ring (DAWN.riseReach at most).
  roadRiseSpot(x, y) {
    const who = { type: 'hollow' }, out = (sx, sy) => !this.lampSheltered?.(sx, sy);
    if (this.isFree(x, y, who) && out(x, y)) return { x, y };
    if (out(x, y)) {
      const n = this.freeNear(x, y, 3, who);
      if (!n || out(n.x, n.y)) return n;
    }
    for (let r = 1; r <= DAWN.riseReach; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const sx = x + dx, sy = y + dy;
        if (this.isFree(sx, sy, who) && out(sx, sy)) return { x: sx, y: sy };
      }
    }
    return null;
  },

  // ---------- relit lamps are refuges ----------
  // canStep: no hollow steps into a lit lamp's ring.
  hollowBarred(m, x, y) { return !!(this.mdef(m)?.hollow && this.lampSheltered?.(x, y)); },
  // A hollow inside a lit ring (the lamp was lit round it, or a save from before
  // this rule) is pushed out to the nearest free tile outside the ring.
  roadShelter() {
    const l = this.level?.lamp;
    if (!l?.lit) return;
    for (const m of this.hollowsHere()) {
      if (!this.lampSheltered(m.x, m.y)) continue;
      const at = this.roadRiseSpot(m.x, m.y);
      if (!at) continue;
      this.fx.push({ t: 'refuse', x: m.x, y: m.y });
      if (this.canSee?.(m)) this.msg(ROAD_TEXT.shrink, 'good');
      m.x = at.x; m.y = at.y;
    }
  },
  // Standing in a lit ring with a hollow close by: said once a depth.
  roadRefuge() {
    const s = this.s, p = this.player, road = s.dawn.road;
    if (road.refuge?.[s.depth] || !this.lampSheltered?.(p.x, p.y)) return;
    const near = this.hollowsHere().filter((m) => dist(m.x, m.y, p.x, p.y) <= 10 && this.vis?.[idx(this.level, m.x, m.y)]);
    if (!near.length) return;
    (road.refuge ||= {})[s.depth] = true;
    this.msg(ROAD_TEXT.refuge, 'good');
    const l = this.level.lamp;
    this.fx.push({ t: 'refuge', x: l?.x ?? p.x, y: l?.y ?? p.y });
    this.discover?.('refuge');
  },

  // The hushwraith's cold hand ('snuff', src/bestiary.js) cannot put out the
  // stone: no oil is lost and nothing goes dark.
  roadSnuff(m) {
    const p = this.player;
    this.msg(ROAD_TEXT.snuff(this.name(m, true)), 'good');
    this.fx.push({ t: 'refuse', x: p.x, y: p.y });
  },
  // Rest (r) in a refuge: hollows held off at the ring's edge do not stop it
  // (one right beside you still does, and so does anything else in sight).
  restHeldOff(m) {
    const p = this.player;
    return !!(this.onDawnRoad() && this.mdef(m)?.hollow && this.lampSheltered?.(p.x, p.y) && !this.lampSheltered(m.x, m.y)
      && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) > 1);
  },

  // ---------- the end of the road ----------
  // Emberwell: a dawn win.
  roadHome() {
    const s = this.s, p = this.player;
    this.msg(ROAD_TEXT.home, 'story');
    this.fx.push({ t: 'dawnHome', x: p.x, y: p.y });
    this.callout?.(p.x, p.y, 'Dawn', '#ffe08a', 3);
    this.discover?.('dawn-road');
    this.winDescent('dawn');
    this.chronEvent?.({ t: 'dawnWin', calling: s.kit || 'wanderer' });
    this.emit('dawnWin');
  },
  // Killed on the road: the night was won when you lifted the stone, so it
  // ends as an ordinary win, not a death (no Line of the Flame, no gutterlight).
  roadFall(source, kind) {
    const s = this.s, p = this.player;
    p.hp = 0;
    const by = source && source !== p ? this.mdef(source)?.name : { poison: 'poison', burning: 'flames', fire: 'flames' }[kind] || kind || null;
    s.dawn.fell = { by: by || null, depth: s.depth };
    this.msg(ROAD_TEXT.fell(this.placeName?.(s.depth) ?? `depth ${s.depth}`), 'story');
    this.fx.push({ t: 'death', x: p.x, y: p.y, player: true });
    this.winDescent('road');
  },
};

// ---------- wrapped engine methods ----------
// Called once at the bottom of game.js, after every other mixin:
//   enterLevel      arriving on a depth wakes it and sends the hollows; Emberwell is a dawn win
//   die             falling on the road is an ordinary win
//   lanternStats    the stone's light: radius DAWN.light, always lit, noticed from DAWN.notice
//   burnOil         ...burns no oil
//   setDial, setLantern     the dial and the shutter do nothing, the lantern stays in hand
//   kindleFeed      kindling a lamp on the road: the stone feeds it as a blaze would
//   offerLineHome, startRide, rideHome   the lamp line will not carry the stone
//   startRecall, tickRecall              nor will a scroll of recall
//   springTrap      a collapsing floor holds
//   teleportPlayer  never lands you in an umbral room (a night cache, a ledge): the stone's light would seal you in
//   dangers, restStep  hollows held off at a refuge's edge do not stop a rest
//   canStep         no hollow steps into a lit lamp's ring
//   summary         s.ending and the road for the records; a dawn win scores DAWN.scoreMult times
export function installDawnRoad(proto) {
  if (proto._dawnRoadInstalled) return;
  proto._dawnRoadInstalled = true;
  const enter = proto.enterLevel;
  proto.enterLevel = function enterLevelOnRoad(depth, opts = {}) {
    const road = this.onDawnRoad?.(), from = this.s?.depth;
    const out = enter.call(this, depth, opts);
    if (road && this.onDawnRoad()) {
      if (this.s.depth === 0) this.roadHome();
      else this.roadArrive(from);
    }
    return out;
  };
  const die = proto.die;
  proto.die = function dieOnRoad(a, source, kind) {
    if (a === this.player && this.onDawnRoad()) return this.roadFall(source, kind);
    return die.call(this, a, source, kind);
  };
  const lanternStats = proto.lanternStats;
  proto.lanternStats = function lanternStatsOnRoad(bonus, hasShroud, noticeAdj) {
    const L = lanternStats.call(this, bonus, hasShroud, noticeAdj);
    if (!this.onDawnRoad()) return L;
    return { ...L, light: DAWN.light, lit: true, dial: 3, notice: DAWN.notice, noticeBase: DAWN.notice, noticeCap: Infinity, noticeLens: 0, unseen: false, unseenWithin: 0, stone: true };
  };
  const burnOil = proto.burnOil;
  proto.burnOil = function burnOilOnRoad(st) { if (this.onDawnRoad()) return; return burnOil.call(this, st); };
  const setDial = proto.setDial;
  proto.setDial = function setDialOnRoad(n, quiet = false) {
    if (this.onDawnRoad()) { if (!quiet) this.msg(ROAD_TEXT.dial, 'dim'); return false; }
    return setDial.call(this, n, quiet);
  };
  const setLantern = proto.setLantern;
  proto.setLantern = function setLanternOnRoad() {
    if (this.onDawnRoad()) { this.msg(ROAD_TEXT.setDown, 'dim'); return false; }
    return setLantern.call(this);
  };
  const kindleFeed = proto.kindleFeed;
  if (kindleFeed) proto.kindleFeed = function kindleFeedOnRoad() { return this.onDawnRoad() ? 3 : kindleFeed.call(this); };
  for (const k of ['offerLineHome', 'startRide', 'rideHome']) {
    const fn = proto[k];
    if (!fn) continue;
    proto[k] = function lineRefusesStone(...args) {
      if (this.onDawnRoad()) {
        this.s.pendingChoice = null; this.s.lampRide = null;
        this.msg(ROAD_TEXT.line, 'warn');
        this.fx.push({ t: 'refuse', x: this.player.x, y: this.player.y });
        return k === 'offerLineHome'; // the bump meant something: it was answered
      }
      return fn.apply(this, args);
    };
  }
  const startRecall = proto.startRecall;
  proto.startRecall = function startRecallOnRoad() {
    if (this.onDawnRoad()) { this.s.recall = null; this.msg(ROAD_TEXT.recall, 'magic'); this.fx.push({ t: 'refuse', x: this.player.x, y: this.player.y }); return; }
    return startRecall.call(this);
  };
  const tickRecall = proto.tickRecall;
  proto.tickRecall = function tickRecallOnRoad() {
    if (this.s.recall && this.onDawnRoad()) { this.s.recall = null; this.msg(ROAD_TEXT.recall, 'magic'); return; }
    return tickRecall.call(this);
  };
  const springTrap = proto.springTrap;
  proto.springTrap = function springTrapOnRoad(tr) {
    if (tr?.kind === 'collapse' && this.carriesDawnstone?.()) {
      const lv = this.level;
      lv.traps.splice(lv.traps.indexOf(tr), 1);
      lv.tiles[idx(lv, tr.x, tr.y)] = T.FLOOR;
      this.fx.push({ t: 'trap', x: tr.x, y: tr.y, kind: tr.kind });
      this.msg(ROAD_TEXT.floor, 'warn');
      this.interrupt = 'trap';
      this.emit('trap', tr);
      return;
    }
    return springTrap.call(this, tr);
  };
  // A teleport on the road (a scroll, a reflected curse) only lands on ordinary
  // ground (umbralSolid): the stone cannot be shuttered, so a lit umbral arch
  // would never open and a sealed night cache or ledge would hold you for good.
  const teleportPlayer = proto.teleportPlayer;
  proto.teleportPlayer = function teleportPlayerOnRoad() {
    if (!this.onDawnRoad() || !this.umbralSolid) return teleportPlayer.call(this);
    const p = this.player;
    const at = randomFloor(this.level, this.rng, (x, y) => this.walkableAt(x, y) && this.umbralSolid(x, y) && !this.monsterAt(x, y) && dist(x, y, p.x, p.y) > 10);
    if (at) { this.fx.push({ t: 'blink', from: [p.x, p.y], to: [at.x, at.y] }); p.x = at.x; p.y = at.y; }
  };
  // Rest (r) in a refuge: dangers() leaves out the hollows the ring holds off
  // while restStep asks (auto-explore still sees them).
  const dangers = proto.dangers, restStep = proto.restStep;
  proto.dangers = function dangersOnRoad() {
    const list = dangers.call(this);
    return this._restCheck ? list.filter((m) => !this.restHeldOff(m)) : list;
  };
  proto.restStep = function restStepOnRoad() {
    if (!this.onDawnRoad()) return restStep.call(this);
    this._restCheck = true;
    try { return restStep.call(this); } finally { this._restCheck = false; }
  };
  const canStep = proto.canStep;
  proto.canStep = function canStepOnRoad(m, x, y) {
    if (this.s.dawn?.road && this.hollowBarred(m, x, y)) return false;
    return canStep.call(this, m, x, y);
  };
  const summary = proto.summary;
  proto.summary = function summaryOnRoad() {
    const out = summary.call(this);
    const s = this.s;
    out.ending = s.ending || null;
    out.dawn = s.ending === 'dawn';
    if (s.dawn?.road) out.road = { from: s.dawn.road.from, depths: s.dawn.road.depths || 0, fell: s.dawn.fell || null };
    if (out.dawn) out.score *= DAWN.scoreMult;
    return out;
  };
}

// ---------- the Chronicle ----------
// A dawn win: counted in chron.totals.dawnWins, and the Warden learns it (not a
// calling: DAWN_MEMORY takes a place in chron.wardenMemory after the winner's calling).
registerChronicleReducer('dawnWin', (c) => {
  c.totals.dawnWins = (c.totals.dawnWins || 0) + 1;
  return rememberWin(c, { calling: DAWN_MEMORY });
});
