// Umbral architecture: the parts of the sunken city that exist only in the
// dark. An umbral tile (bridge, arch, stair) can be walked on only while no
// light touches it: not moss, not a lamp, not a set-down lantern, and not the
// lantern in your hand. Light it while you stand on it and it lets go of you.
// Also chasms (step in, deliberately, and drop a depth), falls for monsters and
// items, and gloamglass. An engine mixin (no DOM): registered at the bottom of
// src/game.js, wired up in src/packs/umbral.js. Numbers in src/data/umbral.js.
import { T, TILE, isUmbral } from './tiles.js';
import { idx, inside, tileAt, randomFloor } from './mapgen.js';
import { dist, edist } from './fov.js';
import { registerChronicleReducer } from './chronicle.js';
import { umbralCells, FALL_DICE, ARCH_DICE, GLOAM_TURNS, SHARD_RADIUS, SHARD_TURNS, SHARD_NOTICE } from './data/umbral.js';

// The Warden's hall is depth 15 (MAX_DEPTH in src/game.js, not imported here to
// keep the module graph simple). Nothing falls into it.
const HALL_DEPTH = 15;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const inUmbralRoom = (r, x, y) => (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) || (r.door && r.door.x === x && r.door.y === y);

export const umbralMethods = {
  // ---------- the rule ----------
  // The umbral tiles on this level (tile indices), worked out once and kept on the level.
  umbralList() {
    const lv = this.level;
    if (!lv) return [];
    if (!lv.umbral) lv.umbral = umbralCells(lv);
    return lv.umbral;
  },
  // Is the lantern in your hand burning?
  carriedLit() {
    const p = this.player;
    if (!p) return false;
    this.syncDial();
    return p.dial > 0 && p.oil > 0 && !p.lantern && !p.noLantern && this.s.depth > 0;
  },
  // Does light touch (x, y), as far as umbral ground is concerned?
  // For the player: your own burning lantern lights everything next to you, so
  // umbral ground never holds for you while it burns, unless you are gloamed
  // (then your own lantern doesn't count, but every other light still does).
  umbralLitAt(x, y, who = null) {
    const lv = this.level;
    if (!inside(lv, x, y)) return false;
    const i = idx(lv, x, y);
    // planAshore (auto-explore's plan, src/game.js exploreStep): a lantern the
    // canal shuttered (src/waterways.js) counts as lit, as it will be the moment
    // you climb out, so a plan made in the water matches one made on the quay.
    const ashore = this.planAshore && this.player.swim?.dial > 0 && this.player.oil > 0 && this.carried?.();
    if (who === this.player && (this.carriedLit() || ashore)) {
      // (Inside a shard's dark, even your own light is drunk.)
      if (!this.player.status.gloamed) return !this.inGloam(x, y) || this.umbralLight(this.lightMap(), i);
      return this.umbralLight(this.lightMapWithout('lantern'), i);
    }
    return this.umbralLight(this.lightMap(), i);
  },
  // Does light touch cell i of a light map, for umbral ground? Lasting light laid
  // on ground you have not found (level.lookLit, layLight) only looks lit: it does not.
  umbralLight(map, i) { return map[i] === 2 || (map[i] === 1 && !this.level.lookLit?.includes(i)); },
  // Lay lasting light on cell i (lightArea, lightPath). Umbral ground does not hold
  // it (sim-296: a night cache's arch lit for good would seal you in). Found, it
  // stays dark; not found, it looks lit like the chasm or rock it seems to be (a
  // dark cell in a lit row would give it away), listed in level.lookLit, which the
  // umbral rules ignore and which goes once you find it (knowHollow).
  layLight(i) {
    const lv = this.level;
    if (!TILE[lv.tiles[i]]?.umbral) { lv.lit[i] = 1; return; }
    if (this.hollowKnown(i)) return;
    lv.lit[i] = 1;
    lv.lookLit ||= [];
    if (!lv.lookLit.includes(i)) lv.lookLit.push(i);
  },
  // The 'walkable' filter.
  umbralWalkable(ok, x, y, who) {
    const lv = this.level, t = lv.tiles[y * lv.w + x];
    if (t === T.CHASM) {
      // Nothing walks into a chasm. You can step in, on purpose, one step at a time.
      if (who && who !== this.player) return false;
      if (this.avoidUmbral) return false;
      const p = this.player;
      return ok && Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= 1 && !this.fallRefusal();
    }
    if (!ok || !TILE[t]?.umbral) return ok;
    if (!who || who === this.player) return !this.avoidUmbral && !this.umbralLitAt(x, y, this.player);
    if (this.reg.monster[who.type]?.umbral) return true;
    return !this.umbralLitAt(x, y, null);
  },
  // A light map without one kind of source (for a gloamed player: without the lantern in hand).
  lightMapWithout(kind) {
    const lv = this.level, srcs = this.lightSources().filter((q) => q.kind !== kind);
    const key = `${this.s.turn}|${this.s.depth}|${lv.version ?? 0}|${srcs.map((q) => `${q.x},${q.y},${q.r}`).join(';')}`;
    // (Built afresh whenever the full light map is: lightDirty() clears both.)
    this.lightMap();
    const base = this._lightCache, c = this._umbralLight;
    if (c && c.lv === lv && c.key === key && c.base === base) return c.map;
    const map = new Uint8Array(lv.w * lv.h);
    for (let i = 0; i < map.length; i++) if (lv.lit[i]) map[i] = 1;
    for (const q of srcs) this.castLight(map, q.x, q.y, q.r);
    for (const q of this.darkSources()) this.drinkLight(map, q);
    this._umbralLight = { lv, key, map, base };
    return map;
  },
  // A dark source (gloamglass): every light within its radius goes, moss included.
  drinkLight(map, q) {
    const lv = this.level, R = Math.ceil(q.r);
    for (let y = q.y - R; y <= q.y + R; y++) for (let x = q.x - R; x <= q.x + R; x++) {
      if (inside(lv, x, y) && edist(x, y, q.x, q.y) <= q.r + 0.5) map[idx(lv, x, y)] = 0;
    }
  },
  // Have you found this umbral tile (by knocking, or by standing close in the dark)?
  hollowKnown(i) { return !!this.level.hollow?.includes(i); },
  knowHollow(i) {
    const lv = this.level;
    lv.hollow ||= [];
    // Lasting light that only looked lit on it goes: found, it is umbral ground, and dark.
    const k = lv.lookLit?.indexOf(i) ?? -1;
    if (k >= 0) { lv.lookLit.splice(k, 1); lv.lit[i] = 0; lv.version = (lv.version || 0) + 1; this.lightDirty?.(); }
    if (!lv.hollow.includes(i)) { lv.hollow.push(i); return true; }
    return false;
  },

  // ---------- keeping up with the light ----------
  // Called at safe moments (the start of your turn, a turn of the dial, setting
  // the lantern down or picking it up): umbral tiles that light has just found
  // unweave, and whatever stood on them falls or is pushed out.
  umbralRefresh(withPlayer = true) {
    const s = this.s, lv = this.level, p = this.player;
    if (!lv || s.over || !p) return;
    const list = this.umbralList();
    if (list.length) {
      const map = this.lightMap();
      lv.umbralLit ||= [];
      let changed = false;
      for (let k = 0; k < list.length; k++) {
        const i = list[k], lit = this.umbralLight(map, i) ? 1 : 0, was = lv.umbralLit[k];
        if (lit !== was) {
          lv.umbralLit[k] = lit;
          changed = true;
          // Violet motes where light has just found one you could see.
          if (lit && was != null && (this.los?.[i] || this.hollowKnown(i))) { this.fx.push({ t: 'unweave', x: i % lv.w, y: (i / lv.w) | 0 }); this.discover?.('unweave'); }
        }
        // Close by in the dark, you can make them out (not under lasting light that only looks lit).
        if (!map[i] && this.vis?.[i]) this.knowHollow(i);
      }
      if (changed) lv.version = (lv.version || 0) + 1;
      // Monsters and items on ground that has just gone.
      for (const m of s.monsters.slice()) {
        if (m.hp <= 0) continue;
        const t = tileAt(lv, m.x, m.y);
        if (t === T.CHASM) { this.fallTo(m, 'jump'); continue; }
        if (!TILE[t]?.umbral || this.mdef(m).umbral || !this.umbralLitAt(m.x, m.y, null)) continue;
        if (t === T.UMBRAL_BRIDGE) this.fallTo(m, 'bridge');
        else this.spitOut(m);
      }
    }
    this.itemsFall();
    if (!withPlayer) return;
    // You.
    const t = tileAt(lv, p.x, p.y);
    if (t === T.CHASM) { this.fallTo(p, 'jump'); return; }
    if (TILE[t]?.umbral && this.umbralLitAt(p.x, p.y, p)) {
      if (t === T.UMBRAL_BRIDGE) this.fallTo(p, 'bridge');
      else this.spitOut(p);
    }
  },
  // Items on a chasm, or on a bridge that has gone, drop to the next depth.
  itemsFall() {
    const s = this.s, lv = this.level;
    for (const it of s.items.slice()) {
      const t = tileAt(lv, it.x, it.y);
      if (t !== T.CHASM && !(t === T.UMBRAL_BRIDGE && this.umbralLitAt(it.x, it.y, null))) continue;
      if (this.idef(it)?.kind === 'quest') continue;
      s.items.splice(s.items.indexOf(it), 1);
      if (s.depth > 0 && s.depth + 1 < HALL_DEPTH) {
        const one = { ...it };
        delete one.x; delete one.y;
        (s.pendingFalls ||= {})[s.depth + 1] ||= [];
        s.pendingFalls[s.depth + 1].push({ kind: 'item', item: one });
      }
      if (this.vis?.[idx(lv, it.x, it.y)]) this.msg(`${this.cap(this.aName(it))} drops into the dark.`, 'dim');
    }
  },
  cap(text) { return text ? text[0].toUpperCase() + text.slice(1) : text; },

  // ---------- falls ----------
  // Drop the player or a monster through to the next depth. why: 'jump' (into
  // a chasm), 'bridge' (the bridge went), or anything else a module passes
  // (a shove, say). Returns true if it fell.
  fallTo(who, why = 'jump') {
    const s = this.s, p = this.player, depth = s.depth;
    const tooDeep = depth <= 0 || depth + 1 >= HALL_DEPTH;
    if (who !== p) {
      const d = this.mdef(who);
      if (d.boss) return false;
      const seen = this.canSee(who);
      if (seen) this.msg(`${this.cap(this.name(who, true))} drops into the dark${why === 'bridge' ? ' as the bridge forgets itself' : ''}.`, 'info');
      this.magpieLetGo?.(who); // your lantern stays up here, on the edge (src/photic.js)
      this.fx.push({ t: 'unweave', x: who.x, y: who.y });
      if (!tooDeep) {
        const fall = { kind: 'monster', type: who.type, hp: who.hp, maxHp: who.maxHp };
        if (who.status && Object.keys(who.status).length) fall.status = { ...who.status };
        if (who.stolenGold) fall.stolenGold = who.stolenGold;
        for (const k of ['hoard', 'hoardRec', 'stolen']) if (who[k]) fall[k] = who[k]; // a magpie's nest, Mother Wick's oil
        (s.pendingFalls ||= {})[depth + 1] ||= [];
        s.pendingFalls[depth + 1].push(fall);
      }
      who.hp = 0; who.energy = 0; who.fell = true;
      const i = s.monsters.indexOf(who);
      if (i >= 0) s.monsters.splice(i, 1);
      this.emit('fell', who, depth);
      return true;
    }
    if (this.carriesDawnstone()) {
      this.msg('The stone will not go down again. It holds you up.', 'warn');
      this.umbralPushBack();
      return false;
    }
    if (tooDeep) {
      this.msg('The dark below is shallow here. You scramble back out.', 'warn');
      this.umbralPushBack();
      return false;
    }
    if (why === 'bridge') this.msg('The bridge forgets itself under your light.', 'bad');
    else if (why === 'jump') this.msg('You step off the edge.', 'warn');
    this.fx.push({ t: 'unweave', x: p.x, y: p.y });
    const n = Math.min(this.rng.roll(FALL_DICE), p.hp - 1);
    if (n > 0) this.damage(p, n, 'a fall', null);
    if (s.over) return true;
    const mark = this.logMark();
    this.enterLevel(depth + 1, { fell: true });
    // One line for the landing, not two.
    const line = `You fall through the dark and land hard on ${this.placeName ? this.placeName(depth + 1) : `depth ${depth + 1}`}.`;
    const crash = this.logAfter(mark).findLast((e) => /^You crash down into /.test(e.text));
    if (crash) crash.text = line; else this.msg(line, 'story');
    this.interrupt = 'fall';
    this.discover?.(why === 'jump' ? 'fell' : 'unweave');
    this.chronEvent?.({ t: 'fell', depth: depth + 1 });
    this.emit('fell', p, depth);
    return true;
  },
  // Are you carrying the Dawnstone? (From lifting it until the run ends: while
  // the stone's choice is open, and all the way up the Dawn Road, src/dawnroad.js.)
  carriesDawnstone() {
    const p = this.player;
    return !!(this.s.dawn?.carrying || p.dawnstone || p.inv.some((it) => this.idef(it)?.kind === 'quest'));
  },
  // Back to the last solid ground you stood on, or the nearest free tile that isn't umbral.
  umbralPushBack() {
    const p = this.player, lv = this.level, f = this.s.umbralFrom;
    const solid = (x, y) => inside(lv, x, y) && !TILE[tileAt(lv, x, y)]?.umbral && tileAt(lv, x, y) !== T.CHASM && this.isFree(x, y);
    let spot = f && f.depth === this.s.depth && solid(f.x, f.y) ? { x: f.x, y: f.y } : null;
    for (let r = 1; r <= 4 && !spot; r++) {
      for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && solid(p.x + dx, p.y + dy)) spot = { x: p.x + dx, y: p.y + dy };
      }
    }
    if (!spot) return false;
    this.fx.push({ t: 'move', id: 0, from: [p.x, p.y], to: [spot.x, spot.y] });
    p.x = spot.x; p.y = spot.y;
    this.afterMove();
    return true;
  },
  // A lit arch or stair closes on whoever stands in it.
  spitOut(who) {
    const p = this.player, n = this.rng.roll(ARCH_DICE);
    this.fx.push({ t: 'unweave', x: who.x, y: who.y });
    if (who === p) {
      this.msg('The arch closes round you and spits you out.', 'bad');
      this.umbralPushBack();
      const hurt = Math.min(n, p.hp - 1);
      if (hurt > 0) this.damage(p, hurt, 'a closing arch', null);
      this.interrupt = 'hurt';
      return;
    }
    const lv = this.level;
    const opts = N8.map(([dx, dy]) => [who.x + dx, who.y + dy]).filter(([x, y]) => !TILE[tileAt(lv, x, y)]?.umbral && tileAt(lv, x, y) !== T.CHASM && this.canStep(who, x, y));
    if (this.canSee(who)) this.msg(`The arch closes round ${this.name(who)} and spits it out.`, 'info');
    if (opts.length) { const [x, y] = opts[0]; this.fx.push({ t: 'move', id: who.id, from: [who.x, who.y], to: [x, y] }); who.x = x; who.y = y; }
    this.damage(who, n, 'a closing arch', null);
  },

  // ---------- events (wired in src/packs/umbral.js) ----------
  // 'moved': remember where you stepped from, squash a puzzle glowcap, say so the first time.
  umbralMoved(who, fx, fy) {
    const p = this.player;
    if (who !== p) return;
    const lv = this.level, t = tileAt(lv, p.x, p.y), from = tileAt(lv, fx, fy);
    const odd = (k) => !!TILE[k]?.umbral || k === T.CHASM;
    if (odd(t) && !odd(from)) this.s.umbralFrom = { x: fx, y: fy, depth: this.s.depth };
    if (TILE[t]?.umbral) {
      this.knowHollow(idx(lv, p.x, p.y));
      if (!this.s.umbralWalked) {
        this.s.umbralWalked = true;
        this.msg(t === T.UMBRAL_BRIDGE ? 'The bridge holds. Underfoot it feels like cold air pretending to be stone. Keep the shutter down.' : 'The shadow holds you, for now. Keep the shutter down.', 'story');
        this.discover?.('umbral');
      }
    }
    if (t === T.FUNGUS) this.squashGlowcap(p.x, p.y);
    // Your light has moved with you: whatever stood on umbral ground it now
    // touches goes before it can step off. (You are dealt with at turn start.)
    this.umbralRefresh(false);
  },
  // 'stepCost': stepping into a chasm takes no time at all; you fall before anything else moves.
  // (Only when you really will fall: a step that ends in being pushed back costs a turn.)
  umbralStepCost(cost, who, x, y) {
    return who === this.player && tileAt(this.level, x, y) === T.CHASM && !this.fallRefusal() ? 0 : cost;
  },
  // Why you can't fall from here, as a line to show, or null if you can.
  fallRefusal() {
    const d = this.s.depth;
    if (this.carriesDawnstone()) return 'The stone will not go down again. It holds you up.';
    if (d <= 0 || d + 1 >= HALL_DEPTH) return 'The dark below is shallow here. You scramble back out.';
    return null;
  },
  // A step that umbral ground or a chasm refused (move() found it unwalkable):
  // say why, so the bump isn't silent. Costs no turn.
  umbralBump(x, y) {
    const lv = this.level, p = this.player;
    if (!lv || !inside(lv, x, y) || this.avoidUmbral) return false;
    const t = tileAt(lv, x, y);
    if (t === T.CHASM) {
      const why = this.fallRefusal();
      if (why) { this.msg(why === 'The stone will not go down again. It holds you up.' ? 'The stone will not go down again. It holds you back from the edge.' : 'The drop here ends in rock not far down. Nowhere to go.', 'warn'); return true; }
      return false;
    }
    if (!TILE[t]?.umbral || !this.umbralLitAt(x, y, p)) return false;
    const i = idx(lv, x, y);
    if (t === T.UMBRAL_BRIDGE) this.msg(this.hollowKnown(i) ? 'Your light is on the bridge, so there is no bridge. Shutter the lantern and it comes back.' : 'Your light finds nothing to stand on there. Whatever was there isn’t, while the lantern burns.', 'dim');
    else if (this.hollowKnown(i)) this.msg('The arch is only there in the dark. In your light it is rock.', 'dim');
    else return false; // an arch you haven't found is just a wall
    this.interrupt = 'trap';
    return true;
  },
  // 'turn': shards wear off, the gloam thins, and the light is checked.
  umbralTurn() {
    const s = this.s, p = this.player, lv = this.level;
    if (!lv || s.over) return;
    if (lv.darkZones?.length) {
      const before = lv.darkZones.length;
      lv.darkZones = lv.darkZones.filter((z) => z.until > s.turn);
      if (lv.darkZones.length !== before) {
        lv.version = (lv.version || 0) + 1;
        this.lightDirty();
        this.msg('The gloam lifts. The light comes back.', 'info');
      }
    }
    if (p.status.gloamed === 3) this.msg('The gloam is thinning. Light is starting to stick to you again.', 'warn');
    if (s.gloamWas && !p.status.gloamed) this.msg('The gloam wears off. Light finds you again.', 'info');
    s.gloamWas = !!p.status.gloamed;
    this.umbralRefresh();
  },
  // 'levelStart': things that fell from above arrive; the level's umbral state is read in.
  // On a first arrival you are held at lv.start: info.land is where you really came in.
  umbralArrive(info) {
    const s = this.s, lv = this.level, p = info?.land || this.player;
    if (!lv) return;
    if (s.umbralFrom && s.umbralFrom.depth !== s.depth) s.umbralFrom = null;
    const list = s.pendingFalls?.[s.depth];
    if (list?.length && s.depth > 0) {
      delete s.pendingFalls[s.depth];
      let monsters = 0;
      for (const f of list) {
        if (f.kind === 'item') {
          const at = randomFloor(lv, this.rng, (x, y) => this.umbralSolid(x, y) && !this.itemsAt(x, y).length);
          if (at) s.items.push({ ...f.item, x: at.x, y: at.y });
          continue;
        }
        if (!this.reg.monster[f.type]) continue;
        const at = randomFloor(lv, this.rng, (x, y) => this.isFree(x, y, { type: f.type }) && this.umbralSolid(x, y) && dist(x, y, p.x, p.y) >= 3);
        if (!at) continue;
        const m = this.spawn(f.type, at.x, at.y, { asleep: false });
        m.hp = Math.max(1, Math.min(f.hp, f.maxHp ?? m.maxHp));
        if (f.maxHp) m.maxHp = f.maxHp;
        if (f.status) m.status = { ...f.status };
        if (f.stolenGold) m.stolenGold = f.stolenGold;
        for (const k of ['hoard', 'hoardRec', 'stolen']) if (f[k]) m[k] = f[k];
        m.fellIn = true;
        monsters++;
      }
      if (monsters) this.msg(monsters === 1 ? 'Something heavy came down here before you. You hear it moving.' : 'Things came down here before you. You hear them moving.', 'warn');
    }
    this.umbralRefresh();
  },

  // ---------- for umbral rooms ----------
  // Called from an umbral room's populate: nobody starts the level inside it
  // (a sealed cache is sealed), and nothing starts on umbral ground.
  // The level's ordinary loot that landed in here goes back out where anyone can
  // reach it (the room's own stock is a bonus, not the level's share). Run it
  // before the room stocks itself.
  umbralEvict(room) {
    const s = this.s, lv = this.level;
    const inRoom = (x, y) => inUmbralRoom(room, x, y);
    const odd = (x, y) => !!TILE[tileAt(lv, x, y)]?.umbral || tileAt(lv, x, y) === T.CHASM;
    const solid = (x, y) => this.umbralSolid(x, y) && !this.trapAt(x, y);
    const p = this.player;
    for (const m of s.monsters.slice()) {
      if (!inRoom(m.x, m.y) && !odd(m.x, m.y)) continue;
      const at = randomFloor(lv, this.rng, (x, y) => solid(x, y) && !this.monsterAt(x, y) && dist(x, y, lv.start.x, lv.start.y) >= 8 && !(p.x === x && p.y === y));
      if (at) { m.x = at.x; m.y = at.y; } else m.hp = 0;
    }
    s.monsters = s.monsters.filter((m) => m.hp > 0);
    for (const it of s.items) {
      if (!inRoom(it.x, it.y) && !odd(it.x, it.y)) continue;
      const at = randomFloor(lv, this.rng, (x, y) => solid(x, y) && !this.itemsAt(x, y).length);
      if (at) { it.x = at.x; it.y = at.y; }
    }
  },

  // Does an umbral arch or stair at (x, y) stop a thrown thing or a shot? It is rock
  // while light touches it (as it is for your feet), and an arch you haven't found
  // is just a wall to you, so a throw can't be used to feel for hidden caches.
  umbralBlocksShot(x, y) {
    const lv = this.level, t = tileAt(lv, x, y);
    if (!TILE[t]?.umbral || TILE[t].see) return false;
    return !this.hollowKnown(idx(lv, x, y)) || this.umbralLitAt(x, y, this.player);
  },
  // Ordinary ground anyone can reach: not umbral, not a chasm, not inside an umbral room.
  umbralSolid(x, y) {
    const lv = this.level, t = tileAt(lv, x, y);
    if (TILE[t]?.umbral || t === T.CHASM) return false;
    if ((lv.specials || []).some((r) => r.umbral && inUmbralRoom(r, x, y))) return false;
    return this.walkableAt(x, y, { type: '' });
  },

  // ---------- the glowcap puzzle ----------
  squashGlowcap(x, y) {
    const lv = this.level;
    const room = (lv.specials || []).find((r) => r.glowcap && r.glowcap.x === x && r.glowcap.y === y && !r.glowcap.gone);
    if (!room) return false;
    lv.tiles[idx(lv, x, y)] = T.FLOOR;
    for (const i of room.glowcap.lit) lv.lit[i] = 0;
    room.glowcap.gone = true;
    lv.version = (lv.version || 0) + 1;
    this.lightDirty();
    this.msg('The glowcap squashes under your boot, and its light goes out.', 'info');
    this.fx.push({ t: 'unweave', x, y });
    return true;
  },

  // ---------- the lightless stair ----------
  umbralStairHere() {
    const p = this.player;
    return !!this.level && tileAt(this.level, p.x, p.y) === T.UMBRAL_STAIR;
  },
  // Where the shadow steps let you out: a free spot 1-3 tiles from lv.stairs.
  umbralLanding(lv = this.level) {
    if (!lv?.stairs) return null;
    for (let r = 1; r <= 3; r++) {
      for (const [dx, dy] of this.rng.shuffle(N8.map(([a, b]) => [a * r, b * r]))) {
        const x = lv.stairs.x + dx, y = lv.stairs.y + dy;
        if (this.isFree(x, y) && !TILE[tileAt(lv, x, y)]?.umbral && tileAt(lv, x, y) !== T.CHASM && !this.trapAt(x, y)) return { x, y };
      }
    }
    return null;
  },
  // Take the umbral stair: the next depth, beside its stairs down.
  takeUmbralStair() {
    const s = this.s, p = this.player;
    if (!this.umbralStairHere() || s.over || s.pendingPerks) return false;
    if (this.carriesDawnstone()) { this.msg('The stone will not go down the shadow steps. It wants the light.', 'warn'); return false; }
    if (s.depth + 1 >= HALL_DEPTH) { this.msg('The shadow steps end in solid rock.', 'dim'); return false; }
    this.fx.push({ t: 'unweave', x: p.x, y: p.y });
    // Out beside the stairs down. On a kept level the spot is picked before the
    // newcomers move in (enterLevel's opts.land), so they keep clear of you (town-8).
    let landed = false;
    const land = (lv) => { const spot = this.umbralLanding(lv); landed = !!spot; return spot; };
    this.enterLevel(s.depth + 1, { arrive: 'down', land });
    if (!landed) { const spot = this.umbralLanding(this.level); if (spot) { p.x = spot.x; p.y = spot.y; this.afterMove(); } }
    this.msg('The shadow steps let you out somewhere the lit stairs don’t.', 'story');
    this.fx.push({ t: 'unweave', x: p.x, y: p.y });
    this.discover?.('shadow-stair');
    return true;
  },

  // ---------- gloamglass ----------
  drinkGloam() {
    const p = this.player;
    this.addStatus(p, 'gloamed', GLOAM_TURNS);
    this.s.gloamWas = true;
    this.msg('It tastes of cold slate. Light starts to slide off you, as if you weren’t quite there.', 'good');
    this.fx.push({ t: 'unweave', x: p.x, y: p.y });
    this.discover?.('gloam');
    return true;
  },
  // A shard breaks at (x, y): every light within its reach goes out for a while.
  gloamShard(x, y) {
    const lv = this.level;
    (lv.darkZones ||= []).push({ x, y, r: SHARD_RADIUS, until: this.s.turn + SHARD_TURNS });
    lv.version = (lv.version || 0) + 1;
    this.lightDirty();
    this.msg('The shard drinks every light around it. Lantern, moss, all of it.', 'info');
    this.fx.push({ t: 'unweave', x, y, r: SHARD_RADIUS });
    this.discover?.('gloam');
    return true;
  },
  // The shards' dark: [{ x, y, r, until }]. Kept apart from lightSources() (so
  // nothing that looks for lamps mistakes one for a light); lightMap() asks for
  // these after it has cast the real lights, and drinks them out.
  darkSources() {
    const lv = this.level;
    if (!lv?.darkZones?.length) return [];
    return lv.darkZones.filter((z) => z.until > this.s.turn);
  },
  // Gloamed: light slides off you, so your own tile counts as unlit (unlitAt).
  gloamedAt(x, y) {
    const p = this.player;
    return !!(p?.status?.gloamed && p.x === x && p.y === y);
  },
  // Inside a shard's dark, nothing picks you out from far off.
  inGloam(x, y) {
    const lv = this.level;
    return !!lv?.darkZones?.some((z) => z.until > this.s.turn && edist(x, y, z.x, z.y) <= z.r + 0.5);
  },
  gloamNotice(range) {
    const p = this.player;
    return this.inGloam(p.x, p.y) ? Math.min(range, SHARD_NOTICE) : range;
  },

  // ---------- for the UI ----------
  // The tile to describe at (x, y): umbral ground you haven't found looks like
  // what lies under it (a chasm under a bridge, rock round an arch).
  tileLook(x, y) {
    const lv = this.level;
    if (!lv || !inside(lv, x, y)) return null;
    const i = idx(lv, x, y), t = lv.tiles[i];
    if (!TILE[t]?.umbral) return null;
    if (this.hollowKnown(i) && !this.umbralLitAt(x, y, null)) return TILE[t];
    if (this.hollowKnown(i)) return { ...TILE[t], desc: `${TILE[t].desc} Light is on it now: it isn’t there.` };
    return t === T.UMBRAL_BRIDGE ? TILE[T.CHASM] : TILE[T.WALL];
  },
};

// The Chronicle counts your falls (chron.totals.falls), for the records and for mods.
registerChronicleReducer('fell', (c) => { c.totals.falls = (c.totals.falls || 0) + 1; });
