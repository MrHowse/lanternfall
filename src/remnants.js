// The Remnants (Long game II, roadmap group 9, item 4). An engine mixin (no
// DOM), registered at the bottom of src/game.js and wired by
// src/packs/remnants.js; the numbers, peoples, offers and words are in
// src/data/remnants.js.
//
// Three peoples never left the city: the Tallow-Widows (the Chandlers' Ward),
// the Punt-folk (Bellwater) and the Dimmed Choir (the Glass Nave). Each keeps
// one hold a descent: a dead-end room with one plain door on one of its
// district's depths, picked by seed (remnantDepth). On the first arrival at that
// depth or a deeper one of the district, the hold is placed: a room of the
// level with one door taken over, or dug into rock, or walls raised round it
// on open ground. When nothing fits, the next depth of the district tries.
// Every descent has them (today's descent, a walked road, memories off): they
// are per-run content, never Chronicle power. Not with game.noRemnants (sim
// --no-remnants) or a registry's noRemnants.
//
// Its people are monsters with m.peaceful = true and m.remnant = the people's
// id. While peaceful they take no damage and no statuses from anything, never
// hunt, and shift about their hold on a stream of their own (never this.rng).
// Walk into one with your lantern at Wick or darker (or shut, set down or dry)
// and they talk: a pendingChoice of kind 'parley' (no turn). Brighter, they
// refuse (no turn) and a second bump into the same one attacks (s.parleyWarn,
// as s.trapWarn): every one of that people on the level turns hostile, the
// hold is angry and the trade is gone for good.
//
// Per-level state (plain JSON, saved with the level): lv.remnantPlaced, and
// { id: 'remnant_hold', people, way, x, y, w, h, door, neck, inner, found,
// angry, sold: { offerId: n }, talks } in lv.specials. Per-monster: peaceful,
// remnant. Per-run: s.remnants = { people: depth | 'none' }, s.parleyWarn,
// s.stats.remnantsAngered. The Chronicle is unchanged.
//
// The bot never trades: it declines a parley, treats the people as walls, and
// never bumps one twice (tools/sim.mjs), unless they seal it in with no scroll
// to read: then it fights its way out (Bot.boxedIn).
import { REMNANT, REMNANT_PEOPLES, REMNANT_TEXT, TALLOW_BOMB } from './data/remnants.js';
import { WARDEN_ADAPT, DEFAULT_ADAPT } from './data/warden-memory.js';
import { T, TILE, transparent } from './tiles.js';
import { computeFov } from './fov.js';
import { idx, inside, inSpecial, distanceMap, MAPPED } from './mapgen.js';
import { Rng, hashSeed } from './rng.js';
import { DISTRICTS } from './data/districts.js';
import { FAITH } from './data/faith.js';
import { roomSpot, digSpot, raiseSpot } from './secrets.js';

const N8 = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const inRect = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

// ---------- the map (pure) ----------
// The people who live in a district, or null.
export function remnantPeopleFor(district) {
  const id = typeof district === 'string' ? district : district?.id;
  for (const [k, p] of Object.entries(REMNANT_PEOPLES)) if (p.district === id) return k;
  return null;
}
// The depth a descent on `seed` puts a people's hold on (or below, if that one has no room for it).
export function remnantDepth(seed, district) {
  const d = typeof district === 'string' ? DISTRICTS.find((x) => x.id === district) : district;
  if (!d) return null;
  const [lo, hi] = d.depths;
  return lo + (hashSeed(`${seed}:remnant:${d.id}`) % (hi - lo + 1));
}

export const remnantsMethods = {
  // Are the Remnants in this world?
  remnantsOn() { return !this.noRemnants && !this.reg?.noRemnants; },
  // The hold on this level, if it has one.
  remnantHold(lv = this.level) { return (lv?.specials || []).find((r) => r.id === 'remnant_hold') || null; },
  // Not a foe: townsfolk, and the Remnants while they are at peace.
  harmless(m) { return !!(m && (m.peaceful || this.mdef(m)?.townsfolk)); },
  // Will they talk to you now? At Wick or darker: shut, set down, dry.
  canParley() { const st = this.stats(); return !st.lit || st.dial <= REMNANT.talkDial; },

  // ---------- placing (levelStart, first arrival) ----------
  placeRemnants() {
    const s = this.s, lv = this.level;
    if (!lv || !(s?.depth > 0) || lv.remnantPlaced) return null;
    lv.remnantPlaced = true;
    if (!this.remnantsOn() || !lv.start) return null;
    const d = this.districtFor?.(s.depth), people = d && remnantPeopleFor(d);
    if (!people || !this.reg.monster[REMNANT_PEOPLES[people].monster]) return null;
    if (s.remnants?.[people] != null || s.depth < remnantDepth(s.seed, d)) return null;
    const room = this.onLevelStream(s.depth, 'remnant', () => this.digRemnantHold(people));
    s.remnants ||= {};
    if (room) s.remnants[people] = s.depth;
    else if (s.depth >= d.depths[1]) s.remnants[people] = 'none';
    if (room) {
      // A gutterlight (Chronicle content, set down first) the hold landed on is
      // set down again, by its own seed, now that the hold is there to avoid.
      this.settleGutters?.();
      this.emit('remnantHold', room);
    }
    return room;
  },

  // Find, build and people the hold on this level (this.rng is the hold's own
  // stream here). Tries each of REMNANT.ways in turn. Returns the room, or null
  // with the level as it was.
  digRemnantHold(people) {
    const lv = this.level, rng = this.rng, def = REMNANT_PEOPLES[people];
    const start = lv.start, stairs = lv.stairs, p = this.player;
    const before = distanceMap(lv, start.x, start.y);
    const stairsAt = stairs ? before[idx(lv, stairs.x, stairs.y)] : null;
    const groundT = new Set(REMNANT.ground.map((k) => T[k]).filter((t) => t != null));
    const plainT = new Set(REMNANT.plain.map((k) => T[k]).filter((t) => t != null));
    // Never near umbral ground or a chasm (its light would unmake the way in).
    const near = new Uint8Array(lv.w * lv.h), r = Math.max(0, (REMNANT.fromUmbral || 0) - 1);
    for (let i = 0; i < lv.tiles.length; i++) {
      const t = lv.tiles[i];
      if (!(TILE[t]?.umbral || t === T.CHASM)) continue;
      const x = i % lv.w, y = (i / lv.w) | 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inside(lv, x + dx, y + dy)) near[idx(lv, x + dx, y + dy)] = 1;
    }
    // Out of sight of the way in: a fixed reach from the start (and lit ground in
    // its line of sight), not the lantern's, so the hold does not move with how
    // brightly the one arriving burns.
    const sight = new Uint8Array(lv.w * lv.h), reach2 = (REMNANT.sight + 0.5) ** 2;
    computeFov(start.x, start.y, 22, (x, y) => !inside(lv, x, y) || !transparent(lv.tiles[idx(lv, x, y)]), (x, y) => {
      if (!inside(lv, x, y)) return;
      const i = idx(lv, x, y);
      if ((x - start.x) ** 2 + (y - start.y) ** 2 <= reach2 || lv.lit[i]) sight[i] = 1;
    });
    const taken = new Set();
    for (const [x, y] of lv.lastNight?.path || []) taken.add(idx(lv, x, y));
    if (lv.lastNight) taken.add(idx(lv, lv.lastNight.x, lv.lastNight.y));
    // Gutterlights are left out on purpose: they come from the Chronicle, and the
    // hold must stand in the same place whatever Chronicle the run began with.
    // One the hold lands on is set down again afterwards (placeRemnants). For the
    // same reason the pack comes before the secrets pack: a district vault is dug
    // after the hold. (What fell here from above is play, and is kept clear of:
    // it can move the hold. MODDING.md, "The Remnants".)
    const clear = (x, y, kinds) => {
      if (!inside(lv, x, y)) return false;
      const i = idx(lv, x, y);
      if (!kinds.has(lv.tiles[i]) || near[i] || inSpecial(lv, x, y) || before[i] < 0 || sight[i] || taken.has(i)) return false;
      if ((start.x === x && start.y === y) || (stairs && stairs.x === x && stairs.y === y) || (p && p.x === x && p.y === y)) return false;
      return !this.monsterAt?.(x, y) && !this.itemsAt?.(x, y).length && !this.trapAt?.(x, y) && !this.surfaceAt?.(x, y);
    };
    const ground = (x, y) => clear(x, y, groundT), plain = (x, y) => clear(x, y, plainT);
    const unseen = (x, y) => !sight[idx(lv, x, y)];
    const [w0, h0] = [rng.int(REMNANT.size.w[0], REMNANT.size.w[1]), rng.int(REMNANT.size.h[0], REMNANT.size.h[1])];
    const sizes = [[w0, h0], ...REMNANT.fallback.filter(([w, h]) => w !== w0 || h !== h0)];
    const neck = rng.int(REMNANT.neck[0], REMNANT.neck[1]);
    const finders = {
      room: () => roomSpot(lv, rng, plain),
      dig: () => { for (const [w, h] of sizes) for (let n = neck; n >= 1; n--) { const sp = digSpot(lv, rng, w, h, n, ground, unseen); if (sp) return sp; } return null; },
      raise: () => { for (const [w, h] of sizes) { const sp = raiseSpot(lv, rng, w, h, plain); if (sp) return sp; } return null; },
    };
    const tiles = lv.tiles.slice(), lit = lv.lit.slice(), seen = lv.seen.slice();
    const undo = () => { for (let i = 0; i < tiles.length; i++) { lv.tiles[i] = tiles[i]; lv.lit[i] = lit[i]; lv.seen[i] = seen[i]; } };
    for (const way of REMNANT.ways) {
      for (let attempt = 0; attempt < REMNANT.attempts; attempt++) {
        const spot = finders[way]?.();
        if (!spot) break;
        // Not beside umbral ground (dug rock is checked here, open ground by clear).
        let good = true;
        for (let y = spot.y; y < spot.y + spot.h && good; y++) for (let x = spot.x; x < spot.x + spot.w && good; x++) if (near[idx(lv, x, y)]) good = false;
        if (!good) continue;
        const room = this.buildRemnantHold(people, spot, way);
        // Everything reachable stays reachable, the way down is no shorter, and
        // every walkable cell of the hold is reached through its door.
        const now = distanceMap(lv, start.x, start.y);
        good = !stairs || now[idx(lv, stairs.x, stairs.y)] === stairsAt;
        for (let i = 0; i < now.length && good; i++) if (before[i] >= 0 && now[i] < 0 && TILE[lv.tiles[i]]?.walk) good = false;
        for (let y = room.y; y < room.y + room.h && good; y++) for (let x = room.x; x < room.x + room.w && good; x++) {
          const i = idx(lv, x, y);
          if (TILE[lv.tiles[i]]?.walk && now[i] < 0) good = false;
        }
        const cells = good ? this.remnantCells(room, rng) : null;
        if (!cells) { undo(); continue; }
        lv.specials.push(room);
        for (const [x, y] of cells) {
          const m = this.spawn(def.monster, x, y);
          m.peaceful = true; m.remnant = people; m.hunting = false; m.asleep = false;
        }
        lv.version = (lv.version || 0) + 1;
        this.lightDirty?.();
        return room;
      }
    }
    return null;
  },

  // Lay the hold's tiles on a spot (undone by the caller if it fails the checks).
  buildRemnantHold(people, spot, way) {
    const lv = this.level;
    const set = (x, y, t) => { const i = idx(lv, x, y); lv.tiles[i] = t; lv.lit[i] = 0; lv.seen[i] = 0; };
    for (let y = spot.y; y < spot.y + spot.h; y++) for (let x = spot.x; x < spot.x + spot.w; x++) set(x, y, T.FLOOR);
    for (const [x, y] of spot.neck) set(x, y, T.FLOOR);
    for (const [x, y] of spot.ring) set(x, y, T.WALL);
    set(spot.door.x, spot.door.y, T.DOOR);
    return {
      id: 'remnant_hold', people, way, x: spot.x, y: spot.y, w: spot.w, h: spot.h,
      door: { ...spot.door }, neck: spot.neck.map((c) => [...c]), inner: spot.at(0, spot.off),
      found: false, angry: false, sold: {}, talks: 0,
    };
  },

  // Where the hold's people stand: cells more than a step from the doorway,
  // leaving the rest of the floor joined up. Null if none fit.
  remnantCells(room, rng) {
    const lv = this.level, [ix, iy] = room.inner;
    const floor = (x, y) => inRect(room, x, y) && !!TILE[lv.tiles[idx(lv, x, y)]]?.walk;
    const cands = [];
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (floor(x, y) && cheb(x, y, ix, iy) > 1) cands.push([x, y]);
    const want = rng.int(REMNANT.members[0], REMNANT.members[1]);
    const out = [], used = new Set();
    // The free floor (the doorway's cell among it) stays one piece.
    const joined = () => {
      const all = [];
      for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (floor(x, y) && !used.has(idx(lv, x, y))) all.push(idx(lv, x, y));
      const seen = new Set([idx(lv, ix, iy)]), q = [[ix, iy]];
      while (q.length) {
        const [x, y] = q.pop();
        for (const [dx, dy] of N8) {
          const j = idx(lv, x + dx, y + dy);
          if (floor(x + dx, y + dy) && !used.has(j) && !seen.has(j)) { seen.add(j); q.push([x + dx, y + dy]); }
        }
      }
      return all.every((j) => seen.has(j));
    };
    for (const [x, y] of rng.shuffle(cands)) {
      if (out.length >= want) break;
      used.add(idx(lv, x, y));
      if (joined()) out.push([x, y]); else used.delete(idx(lv, x, y));
    }
    return out.length ? out : null;
  },

  // The hold's first sight: its cells go on your map (nothing hides behind its
  // people), and its words.
  remnantFound(room) {
    const lv = this.level;
    for (let y = room.y - 1; y <= room.y + room.h; y++) for (let x = room.x - 1; x <= room.x + room.w; x++) if (inside(lv, x, y)) lv.seen[idx(lv, x, y)] = 1;
    for (const [x, y] of [[room.door.x, room.door.y], ...(room.neck || [])]) lv.seen[idx(lv, x, y)] = 1;
    return REMNANT_PEOPLES[room.people]?.found || null;
  },

  // ---------- a member's turn while at peace ----------
  // Never draws from this.rng: its own stream, by member and turn.
  remnantIdle(m) {
    const s = this.s, hold = this.remnantHold(), p = this.player;
    if (!hold || hold.people !== m.remnant) return;
    if (!inRect(hold, m.x, m.y)) { this.remnantWalkHome(m, hold); return; }
    // Round ten: one beside you stays to talk, unless you are hemmed in (no free
    // cell round you): then it makes room at once, never onto the doorway cell
    // (the hold is a dead end). No idle step ends beside you, so they never crowd you.
    const beside = cheb(m.x, m.y, p.x, p.y) <= 1, hemmed = beside && this.hemmedIn();
    if (beside && !hemmed) return;
    const rng = new Rng(hashSeed(`${s.seed}:remnant-idle:${m.id}:${s.turn}`));
    if (!hemmed && !rng.chance(REMNANT.idleStep)) return;
    const [ix, iy] = hold.inner || [hold.door.x, hold.door.y];
    const opts = N8.map(([dx, dy]) => [m.x + dx, m.y + dy])
      .filter(([x, y]) => inRect(hold, x, y) && (hemmed ? x !== ix || y !== iy : cheb(x, y, ix, iy) > 1) && cheb(x, y, p.x, p.y) > 1 && this.canStep(m, x, y));
    if (!opts.length) return;
    const [x, y] = opts[rng.int(0, opts.length - 1)];
    this.fx.push({ t: 'move', id: m.id, from: [m.x, m.y], to: [x, y], ...(hemmed ? { room: true } : {}) }); // room: the 'remnant-room' hint
    m.x = x; m.y = y;
    if (hemmed) this.msg(REMNANT_TEXT.makeRoom(this.mdef(m).name), 'dim');
  },
  // Round ten: nowhere round you to step (walls, or anyone standing there)?
  hemmedIn() {
    const p = this.player;
    return N8.every(([dx, dy]) => !this.walkableAt(p.x + dx, p.y + dy) || !!this.monsterAt(p.x + dx, p.y + dy));
  },
  // Moved out of the hold by something (a wand of exchange): walk back in.
  remnantWalkHome(m, hold) {
    const lv = this.level, p = this.player, n = lv.w * lv.h;
    const [ix, iy] = hold.inner || [hold.door.x, hold.door.y];
    const goal = (x, y) => inRect(hold, x, y) && cheb(x, y, ix, iy) > 1 && !this.monsterAt(x, y);
    const prev = new Int32Array(n).fill(-1), start = idx(lv, m.x, m.y);
    prev[start] = start;
    const q = [start];
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % lv.w, y = (i / lv.w) | 0;
      if (i !== start && goal(x, y)) {
        let c = i;
        while (prev[c] !== start) c = prev[c];
        const nx = c % lv.w, ny = (c / lv.w) | 0;
        if (lv.tiles[c] === T.DOOR) { lv.tiles[c] = T.OPEN; lv.version = (lv.version || 0) + 1; return; }
        if (this.monsterAt(nx, ny) || (p.x === nx && p.y === ny)) return; // wait for the way to clear
        this.fx.push({ t: 'move', id: m.id, from: [m.x, m.y], to: [nx, ny] });
        m.x = nx; m.y = ny;
        return;
      }
      for (const [dx, dy] of N8) {
        const x2 = x + dx, y2 = y + dy;
        if (!inside(lv, x2, y2)) continue;
        const j = idx(lv, x2, y2), t = lv.tiles[j];
        if (prev[j] >= 0 || !(t === T.DOOR || this.walkableAt(x2, y2, m))) continue;
        prev[j] = i; q.push(j);
      }
    }
  },

  // ---------- bumping into one (move()) ----------
  // Returns what move()'s act should: false (no turn) for talk or a warning,
  // true once you have attacked.
  bumpRemnant(m) {
    const s = this.s, name = this.mdef(m).name;
    // Talking ends any warning: a later bump at Open warns afresh before it attacks.
    if (this.canParley()) { s.parleyWarn = null; this.parley(m); return false; }
    if (s.parleyWarn === m.id) {
      this.angerRemnants(m.remnant);
      this.attack(this.player, m);
      return true;
    }
    s.parleyWarn = m.id;
    this.msg(REMNANT_TEXT.bright(name), 'warn');
    this.interrupt = 'parley';
    return false;
  },

  // Every one of a people on this level turns on you, for good.
  angerRemnants(people) {
    const s = this.s, p = this.player, def = REMNANT_PEOPLES[people];
    const hold = this.remnantHold();
    let n = 0;
    for (const m of s.monsters) {
      if (m.hp <= 0 || m.remnant !== people || !m.peaceful) continue;
      m.peaceful = false; m.asleep = false; m.hunting = true; m.lost = 0; m.target = { x: p.x, y: p.y };
      n++;
    }
    if (hold && hold.people === people) hold.angry = true;
    if (s.pendingChoice?.kind === 'parley') s.pendingChoice = null;
    s.parleyWarn = null;
    s.stats.remnantsAngered = (s.stats.remnantsAngered || 0) + 1;
    if (def) this.msg(REMNANT_TEXT.angered(def), 'warn');
    this.fx.push({ t: 'angered', x: p.x, y: p.y });
    this.emit('remnantsAngered', people, n);
    return n;
  },

  // ---------- the parley ----------
  // Open the parley with member m: s.pendingChoice of kind 'parley'.
  parley(m) {
    const s = this.s, people = REMNANT_PEOPLES[m.remnant], hold = this.remnantHold();
    if (!people) return false;
    s.parleyWarn = null;
    const talks = hold ? hold.talks || 0 : 0;
    if (hold) hold.talks = talks + 1;
    const greet = people.greet[talks % people.greet.length];
    s.pendingChoice = {
      kind: 'parley', people: m.remnant, member: m.id, title: REMNANT_TEXT.title(people),
      text: greet, leave: REMNANT_TEXT.leave, options: this.parleyOptions(m.remnant, hold),
    };
    this.setParleyPurse();
    this.discover?.('parley');
    this.fx.push({ t: 'parley', x: m.x, y: m.y });
    this.interrupt = 'choice';
    return true;
  },
  // The offers on the table (the ones the game allows), with prices and stock.
  parleyOffers(people) {
    return (REMNANT_PEOPLES[people]?.offers || []).filter((o) => { try { return !o.ok || o.ok(this); } catch { return false; } });
  },
  stockLeft(hold, o) { return Math.max(0, o.stock - (hold?.sold?.[o.id] || 0)); },
  parleyOptions(people, hold) {
    return this.parleyOffers(people).map((o) => ({ id: o.id, name: REMNANT_TEXT.priced(o.name, o.price), desc: REMNANT_TEXT.left(o.desc, this.stockLeft(hold, o)) }));
  },
  setParleyPurse() {
    const c = this.s.pendingChoice;
    if (c?.kind !== 'parley') return;
    const greet = String(c.text).split(' You have ')[0];
    c.text = `${greet} ${REMNANT_TEXT.purse(Math.floor(this.player.oil))}`;
  },

  // Take option i of the parley. A trade is a free action (a safe rest takes
  // one turn). Returns true if a trade was made. What it said (a refusal, or
  // what you got) is kept as c.note, so the table shows it, not only the log.
  chooseParley(i) {
    const s = this.s, c = s.pendingChoice, p = this.player, hold = this.remnantHold();
    const m = s.monsters.find((x) => x.id === c.member && x.hp > 0);
    if (!m || !m.peaceful || cheb(m.x, m.y, p.x, p.y) > 1 || !this.canParley()) { s.pendingChoice = null; this.msg(REMNANT_TEXT.gone, 'dim'); return false; }
    const o = this.parleyOffers(c.people).find((x) => x.id === c.options[i]?.id);
    if (!o) return false;
    const refuse = (why) => { this.msg(why, 'dim'); c.note = why; return false; };
    if (this.stockLeft(hold, o) <= 0) return refuse(REMNANT_TEXT.soldOut);
    if (p.oil < o.price) return refuse(REMNANT_TEXT.poor(o.price, p.oil));
    const why = this.parleyRefusal(o);
    if (why) return refuse(why);
    // The log's last line now, to find what the trade says after it (the log
    // is capped, so not by length; a line said again only counts up its n).
    const mark = s.log[s.log.length - 1], markN = mark?.n;
    p.oil = Math.max(0, p.oil - o.price);
    if (hold) hold.sold[o.id] = (hold.sold[o.id] || 0) + 1;
    this.msg(REMNANT_TEXT.bought(o.name[0].toLowerCase() + o.name.slice(1), o.price), 'info');
    this.fx.push({ t: 'trade', x: m.x, y: m.y });
    const done = this.parleyGive(o, c);
    if (!done) { p.oil += o.price; if (hold) hold.sold[o.id]--; return false; } // (a rest the world would not allow)
    this.emit('remnantTrade', c.people, o.id);
    // Still beside them (not ferried off): the table again, the stock as it is now,
    // with what the trade said under the greeting.
    if (cheb(m.x, m.y, p.x, p.y) <= 1 && m.peaceful && !s.over) {
      const said = s.log.slice(mark ? s.log.lastIndexOf(mark) + 1 : 0).map((e) => e.text);
      if (mark && mark.n !== markN) said.unshift(mark.text);
      s.pendingChoice = { ...c, options: this.parleyOptions(c.people, hold), note: said.join(' ') || null };
      this.setParleyPurse();
    } else if (s.pendingChoice === c) s.pendingChoice = null;
    return true;
  },
  // Why this offer cannot be had right now (null: it can).
  parleyRefusal(o) {
    const p = this.player, lv = this.level, st = p.status;
    if (o.do === 'item' && !this.reg.item[o.item]) return REMNANT_TEXT.soldOut;
    if (o.do === 'item') {
      const d = this.reg.item[o.item], stacks = !!d.stack || ['potion', 'scroll', 'oil', 'ammo'].includes(d.kind);
      if (!(stacks && p.inv.some((x) => x.type === o.item)) && p.inv.length >= this.invMax()) return REMNANT_TEXT.packFull;
    }
    if (o.do === 'rest') {
      if (this.dangers().length) return REMNANT_TEXT.danger;
      if (p.hp >= p.maxHp && !st.poison && !st.burning) return REMNANT_TEXT.noNeed;
    }
    // Stew and the punt are free actions: never with a foe in sight (no turn-free
    // heal or escape mid-fight).
    if ((o.do === 'heal' || o.do === 'ferry') && this.dangers().length) return REMNANT_TEXT.dangerTrade;
    if (o.do === 'heal' && p.hp >= p.maxHp && !st.poison) return REMNANT_TEXT.noNeed;
    if (o.do === 'ferry' && !this.ferrySpot()) return REMNANT_TEXT.noFerry;
    if (o.do === 'rumour' && !this.rumourNews()) return REMNANT_TEXT.noNeed;
    if (o.do === 'chart' && !lv.tiles.some((t) => t === T.CANAL || t === T.BRIDGE || t === T.QUAY)) return REMNANT_TEXT.noCanal;
    if (o.do === 'devotion' && (this.noChapel || !this.addDevotion || (this.devotion?.() ?? 0) >= FAITH.max)) return REMNANT_TEXT.noNeed;
    return null;
  },
  // Would ward gossip tell you anything: the stairs down, the landmark or a
  // secret vault, not all on your map yet?
  rumourNews() {
    const lv = this.level, seen = (x, y) => !inside(lv, x, y) || !!lv.seen[idx(lv, x, y)];
    if (lv.stairs && !seen(lv.stairs.x, lv.stairs.y)) return true;
    const lm = lv.landmark;
    if (lm) for (let y = lm.y; y < lm.y + (lm.h || 1); y++) for (let x = lm.x; x < lm.x + (lm.w || 1); x++) if (!seen(x, y)) return true;
    const v = this.secretVault?.();
    if (v && !seen(v.door.x, v.door.y)) return true;
    if (v) for (let y = v.y; y < v.y + v.h; y++) for (let x = v.x; x < v.x + v.w; x++) if (!seen(x, y)) return true;
    return false;
  },
  // Where the punt sets you down: free ground within 2 of the stairs down (the
  // stairs up on the Dawn Road), reached from them. Null if none.
  ferrySpot() {
    const lv = this.level, road = !!this.onDawnRoad?.(), to = road ? lv.start : lv.stairs;
    if (!to) return null;
    const d = distanceMap(lv, to.x, to.y), out = [];
    for (let y = to.y - 2; y <= to.y + 2; y++) for (let x = to.x - 2; x <= to.x + 2; x++) {
      if (!inside(lv, x, y) || d[idx(lv, x, y)] < 0 || (x === to.x && y === to.y)) continue;
      const t = lv.tiles[idx(lv, x, y)];
      if (t === T.STAIRS || t === T.UPSTAIRS || t === T.DOOR || !this.isFree(x, y) || this.trapAt(x, y) || this.surfaceAt?.(x, y) === 'fire') continue;
      out.push({ x, y });
    }
    return out.length ? { to, spots: out } : null;
  },
  // Hand over what was paid for. Returns false only if it could not be done.
  parleyGive(o, c) {
    const p = this.player, lv = this.level, s = this.s;
    // On your map, not in your sight (MAPPED): explore still walks it.
    const seeAround = (x, y, r = 1) => { for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (inside(lv, xx, yy)) lv.seen[idx(lv, xx, yy)] ||= MAPPED; };
    switch (o.do) {
      case 'item': {
        const it = this.makeItem(o.item);
        this.identify(o.item);
        if (!this.addToInventory(it)) return false;
        this.msg(`They give you ${this.aName(it)}.`, 'loot');
        return true;
      }
      case 'rest':
        return this.act(() => {
          p.hp = p.maxHp; delete p.status.poison; delete p.status.burning;
          this.fx.push({ t: 'heal', x: p.x, y: p.y, n: p.maxHp });
          this.msg(REMNANT_TEXT.restDone, 'good');
          return true;
        });
      case 'heal':
        this.heal(p, Math.ceil(p.maxHp / 2)); delete p.status.poison;
        this.msg(REMNANT_TEXT.stew, 'good');
        return true;
      case 'rumour': {
        if (lv.stairs) seeAround(lv.stairs.x, lv.stairs.y);
        const lm = lv.landmark;
        if (lm) for (let y = lm.y - 1; y <= lm.y + (lm.h || 1); y++) for (let x = lm.x - 1; x <= lm.x + (lm.w || 1); x++) if (inside(lv, x, y)) lv.seen[idx(lv, x, y)] ||= MAPPED;
        const v = this.secretVault?.();
        if (v) { for (let y = v.y - 1; y <= v.y + v.h; y++) for (let x = v.x - 1; x <= v.x + v.w; x++) if (inside(lv, x, y)) lv.seen[idx(lv, x, y)] ||= MAPPED; seeAround(v.door.x, v.door.y); }
        const pool = REMNANT_TEXT.rumours;
        this.msg(pool[hashSeed(`${s.seed}:rumour:${s.depth}`) % pool.length], 'story');
        return true;
      }
      case 'ferry': {
        const f = this.ferrySpot();
        if (!f) return false;
        const at = this.rng.pick(f.spots);
        this.fx.push({ t: 'move', id: 0, from: [p.x, p.y], to: [at.x, at.y] });
        p.x = at.x; p.y = at.y;
        seeAround(f.to.x, f.to.y);
        if (s.pendingChoice === c) s.pendingChoice = null;
        this.msg(REMNANT_TEXT.ferry, 'story');
        return true;
      }
      case 'chart':
        for (let i = 0; i < lv.tiles.length; i++) { const t = lv.tiles[i]; if (t === T.CANAL || t === T.BRIDGE || t === T.QUAY || t === T.WATER) lv.seen[i] ||= MAPPED; }
        this.msg(REMNANT_TEXT.chart, 'info');
        return true;
      case 'devotion':
        return this.addDevotion(o.n || 1, REMNANT_TEXT.tithe) > 0;
      case 'warden': {
        // As the hall will have it (src/lamps.js): its lamps, tier, memory and deeds.
        const hp = this.wardenHpTonight ? this.wardenHpTonight() : 0;
        // The same calling remembered twice (patience, at tier 1) is named once.
        const mem = [...new Set(this.wardenMemoryNow ? this.wardenMemoryNow() : [])];
        const who = mem.map((id) => {
          const a = WARDEN_ADAPT[id];
          if (a) return a.who;
          const name = this.reg.calling?.[id]?.name?.toLowerCase() || String(id);
          return DEFAULT_ADAPT.who(/^[aeiou]/.test(name) ? `an ${name}` : `a ${name}`);
        });
        // Then its deeds, in the order the hall tells them (wardenWakes).
        const defs = this.wardenDeedDefs?.() || {};
        for (const id of this.wardenDeedList?.() || []) if (defs[id]?.who) who.push(defs[id].who);
        this.msg(REMNANT_TEXT.warden(hp, who), 'story');
        return true;
      }
      default: return false;
    }
  },

  // ---------- the Tallow-Widows' bomb ----------
  // Thrown: a square of grease, the burst, then the grease (and the floor) burns.
  tallowBomb(x, y) {
    const lv = this.level, r = TALLOW_BOMB.grease;
    if (this.addSurface) {
      const lay = () => { for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (inside(lv, xx, yy) && this.blastReaches(x, y, xx, yy)) this.addSurface(xx, yy, 'grease'); };
      if (this.surfBatch) this.surfBatch(lay); else lay();
    }
    this.splash(x, y, 1, (m) => { this.damage(m, this.rng.roll(TALLOW_BOMB.burst), 'fire', this.player); if (m.hp > 0) this.addStatus(m, 'burning', TALLOW_BOMB.burning); }, '#e0b870');
    this.flaskFire?.(x, y);
  },
};
