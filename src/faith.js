// Prayers and devotion (Magic and the Chapel, item 2): the Votary prays with
// devotion, and everyone earns devotion by giving light away. An engine mixin
// (no DOM), registered at the bottom of src/game.js and wired by
// src/packs/faith.js. The numbers and words are in src/data/faith.js.
//
// Prayers are workings like spells (src/magic.js): the same registry
// (reg.spells, api.addSpell), the same cast(id, x, y), the same Rites sheet. A
// prayer has school 'candle' and pays 'devotion'. This file adds what is
// different: the cost (prayerCost, with the dark and holy-ground discount), the
// refusals (prayerBlock), and the nine prayers (PRAYER_ACTS).
//
// Devotion (p.devotion, 0..FAITH.max, per run) comes from addDevotion(n, why),
// called by the faith pack on: a wayside candle lit, a city lamp relit
// ('lampLit'), a gutterlight tended ('gutterTend'), a dawn altar's gift ('boon'),
// and the Chapel's free vigil (keepVigil). With game.noChapel (sim --no-chapel)
// there is none, and no wayside candles.
//
// Per-run state: p.devotion; s.faith { earned, votives, vigilTrip, vigilDeep }
// (prayers said are counted in s.magic.n, with the spells).
// Per-level state (plain JSON, saved with the level): lv.faithPlaced (the
// candles are placed once), lv.votives [[x, y]] (where they are; the tile says
// whether one is lit), lv.hallow { x, y, r, until } (a Hallowed Ring),
// lv.reliquary [x, y] (item 4: a reliquary; the tile says whether it is open).
// Holy relics (item 4) keep it.warm on the item (is its gift awake).
// Statuses: hallowed (Bless the Blade), stillflame, vigil.
import { FAITH, VOTIVE, FAITH_TEXT, BLESS_TEXT, RELIQUARY, RELIC_TEXT } from './data/faith.js';
import { KINDLE_HEAT } from './data/lamps.js';
import { T, TILE } from './tiles.js';
import { idx, inside, tileAt, inSpecial } from './mapgen.js';
import { edist } from './fov.js';
import { Rng, hashSeed } from './rng.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const faithMethods = {
  // ---------- devotion ----------
  faithState() { return (this.s.faith ||= { earned: 0, votives: 0, vigilTrip: -1 }); },
  devotion() { return Math.max(0, this.player?.devotion || 0); },
  // Add n devotion for a reason (a FAITH_TEXT.why* line). The calling's devout
  // trait adds to it, then the 'devotionGain' filter. Never past FAITH.max.
  // raw: exactly n (a gift, not a source: the Candle Blessing's +3).
  // Returns what was gained.
  addDevotion(n, why = '', raw = false) {
    const p = this.player;
    if (!p || this.noChapel || !(n > 0)) return 0;
    if (!raw) {
      n += (this.trait?.('devout') || 0) + (p.bonus?.devout || 0); // the Deep devotion perk
      n = Math.round(this.ask('devotionGain', n, why));
    }
    const before = this.devotion();
    const now = Math.min(FAITH.max, before + Math.max(0, n));
    const got = now - before;
    p.devotion = now;
    if (got <= 0) { if (n > 0) this.msg(FAITH_TEXT.full, 'dim'); return 0; }
    this.faithState().earned += got;
    this.msg(FAITH_TEXT.gain(got, why, now), 'magic');
    this.fx.push({ t: 'devotion', x: p.x, y: p.y, n: got });
    this.s.devoted = true; // for the once-only hint
    this.emit('devotion', got, why);
    return got;
  },

  // ---------- Sister Ama's blessings (item 3) ----------
  // s.faith.blessing = { id, used? } while you carry one: bought in the Chapel
  // (the 'bless' service), it ends when you next stand in Emberwell
  // ('enterTown', endBlessing). Its numbers are read through blessBonus(field).
  blessing() {
    const b = this.s?.faith?.blessing;
    return b && this.reg.blessing?.[b.id] ? b : null;
  },
  blessingDef() { const b = this.blessing(); return b ? this.reg.blessing[b.id] : null; },
  // A blessing's number for this field (0 without one). lampCatch counts only
  // until the Lit Path has been used.
  blessBonus(k) {
    const d = this.blessingDef();
    if (!d || !d[k]) return 0;
    if (k === 'lampCatch' && this.blessing().used) return 0;
    return d[k];
  },
  // The blessings Ama offers now, cheapest first, or [] (none below, none
  // without the Chapel, none while you carry one).
  blessingOffers() {
    if (this.noChapel || this.s.depth !== 0 || this.s.over || this.blessing()) return [];
    return (this.reg.blessings || []).slice().sort((a, b) => a.gold - b.gold);
  },
  // The service's price: 0 when there is one you can afford (each is paid on
  // choosing), null otherwise.
  blessingCost() {
    const gold = this.player?.gold || 0;
    return this.blessingOffers().some((d) => d.gold <= gold) ? 0 : null;
  },
  // The service's note on the shop sheet: the price range, or what you carry.
  blessingNote() {
    const d = this.blessingDef();
    if (d) return BLESS_TEXT.noteHave(d.short || d.name);
    const all = (this.reg.blessings || []).map((x) => x.gold);
    return all.length ? BLESS_TEXT.note(Math.min(...all), Math.max(...all)) : '';
  },
  // The choice: what you can afford. Paid on choosing (chooseBlessing).
  offerBlessing() {
    const gold = this.player.gold || 0;
    const offers = this.blessingOffers().filter((d) => d.gold <= gold);
    if (!offers.length) return false;
    this.s.pendingChoice = { kind: 'blessing', title: BLESS_TEXT.title, text: BLESS_TEXT.text, leave: BLESS_TEXT.leave,
      options: offers.map((d) => ({ id: d.id, name: d.name, desc: BLESS_TEXT.option(d) })) };
    return true;
  },
  chooseBlessing(i) {
    const c = this.s.pendingChoice, o = c?.options?.[i];
    if (!c || c.kind !== 'blessing' || !o) return false;
    this.s.pendingChoice = null;
    return this.bless(o.id);
  },
  // Take blessing id now, paying its gold. True if it took.
  bless(id) {
    const d = this.reg.blessing?.[id], p = this.player;
    if (!d || this.noChapel || this.s.depth !== 0 || this.s.over) return false;
    if (this.blessing()) { this.msg(BLESS_TEXT.already, 'dim'); return false; }
    if ((p.gold || 0) < d.gold) { this.msg(BLESS_TEXT.poor(d.gold), 'warn'); return false; }
    p.gold -= d.gold;
    const st = this.faithState();
    st.blessing = { id: d.id };
    st.blessings = (st.blessings || 0) + 1;
    this.msg(BLESS_TEXT.done(d.name), 'magic');
    this.fx.push({ t: 'blessing', x: p.x, y: p.y });
    if (d.devotionNow) this.addDevotion(d.devotionNow, d.name, true);
    d.onBless?.(this, d);
    this.emit('blessing', d);
    return true;
  },
  // 'enterTown': home again, and the blessing settles back into the town.
  endBlessing(info) {
    if (info?.from == null) return false;
    const d = this.blessingDef();
    if (!d) { if (this.s.faith) this.s.faith.blessing = null; return false; }
    this.s.faith.blessing = null;
    this.msg(BLESS_TEXT.ends(d.name), 'dim');
    const p = this.player;
    this.fx.push({ t: 'blessingEnd', x: p.x, y: p.y });
    return true;
  },
  // The Lit Path (src/lamps.js offerKindle and chooseLamp): is it ready, and
  // use it (the lamp then starts with KINDLE_HEAT - lampCatch heat).
  blessLampReady() { return this.blessBonus('lampCatch') > 0; },
  useBlessLamp() {
    const at = this.blessBonus('lampCatch');
    if (!at) return 0;
    this.blessing().used = true;
    this.msg(BLESS_TEXT.path, 'magic');
    const p = this.player;
    this.fx.push({ t: 'blessing', x: p.x, y: p.y });
    return Math.max(0, KINDLE_HEAT - at);
  },
  blessLampOption() {
    const at = this.blessBonus('lampCatch');
    return at ? { id: 'blessed', name: BLESS_TEXT.pathOpt, desc: BLESS_TEXT.pathDesc(at, KINDLE_HEAT) } : null;
  },
  // 'playerDamage': the Blessing against the Dark takes darkBlow off each blow
  // a thing of the dark lands (never below 1).
  blessDark(n, target, kind, source) {
    const k = this.blessBonus('darkBlow');
    if (!k || target !== this.player || !(n > 1) || !source || source === this.player || typeof source !== 'object' || !source.type) return n;
    if (!this.darkThing?.(this.mdef(source))) return n;
    return Math.max(1, n - k);
  },

  // ---------- holy ground ----------
  // Beside a lit wayside candle, on an altar, inside a relit lamp's ring, or
  // inside a Hallowed Ring.
  onHolyGround(x = this.player.x, y = this.player.y) {
    const lv = this.level;
    if (!lv || !inside(lv, x, y)) return false;
    const t = tileAt(lv, x, y);
    if (t === T.ALTAR || t === T.ALTAR_USED) return true;
    if (this.lampSheltered?.(x, y) || this.inHallow(x, y)) return true;
    for (const [vx, vy] of lv.votives || []) if (cheb(vx, vy, x, y) <= 1 && tileAt(lv, vx, vy) === T.VOTIVE_LIT) return true;
    // Item 4: the ground before a reliquary, sealed or open.
    if (lv.reliquary && cheb(lv.reliquary[0], lv.reliquary[1], x, y) <= 1) return true;
    return false;
  },
  inHallow(x, y, lv = this.level) {
    const h = lv?.hallow;
    return !!(h && h.until > (this.s?.turn ?? 0) && edist(x, y, h.x, h.y) <= h.r + 0.5);
  },

  // ---------- what a prayer costs, and why it may not be said ----------
  // Why a prayer costs less now: 'dark' (your lantern is not lighting you),
  // 'holy' (holy ground), or null. At most one discount.
  prayerEase() {
    if (!this.stats().lit) return 'dark';
    if (this.onHolyGround()) return 'holy';
    return null;
  },
  prayerCost(def) {
    const base = def?.cost || 0;
    if (base <= 0) return 0;
    const ease = this.prayerEase() ? FAITH.darkDiscount : 0;
    return Math.max(FAITH.minCost, Math.round(this.ask('prayerCost', Math.max(FAITH.minCost, base - ease), def)));
  },
  // Prayers need no lantern: they work swimming, set down or dry. Not in town,
  // and not without the devotion.
  prayerBlock(def) {
    if (this.s.over) return FAITH_TEXT.over;
    if (!this.s.depth) return FAITH_TEXT.town;
    const n = this.prayerCost(def);
    if (this.devotion() < n) return FAITH_TEXT.short(n, this.devotion());
    return null;
  },
  prayerLearnText(def) { return FAITH_TEXT.learn(def.name); },
  prayerNoise() { return this.player?.bonus?.quietPrayer ? Math.ceil(FAITH.noise / 2) : FAITH.noise; }, // the Quiet prayer perk
  // The Warden that remembers a votary (src/data/warden-memory.js): the first
  // prayer said in its sight in each of its phases falls into its silence (at
  // the Warden's tier 2, shrugPrayer is a count: that many a phase).
  prayerSwallowed() {
    const w = this.warden?.();
    if (!w || !w.memory?.shrugPrayer || !this.canSee?.(w)) return false;
    const ph = w.phase || 0;
    const cap = w.memory.shrugPrayer === true ? 1 : Number(w.memory.shrugPrayer) || 0;
    w.shrugPrayed ||= {};
    if (Number(w.shrugPrayed[ph] || 0) >= cap) return false;
    w.shrugPrayed[ph] = cap > 1 ? Number(w.shrugPrayed[ph] || 0) + 1 : true;
    this.msg(FAITH_TEXT.shrug, 'warn');
    this.fx.push({ t: 'prayShrug', x: w.x, y: w.y });
    return true;
  },

  // ---------- statuses ----------
  // 'hit': a hallowed blade adds light to each blow that lands.
  bladeHit(att, def, dmg) {
    const p = this.player;
    if (att !== p || !(dmg > 0) || !p.status.hallowed || !def || def.hp <= 0 || def === p) return;
    const S = this.spellDef('blade');
    if (!S) return;
    const n = this.darkThing?.(this.mdef(def)) ? S.dark : S.light;
    this.msg(FAITH_TEXT.bladeHit(n), 'hit');
    this.damage(def, n, 'light', p);
  },
  // 'oilBurn': Still Flame. Nothing at Wick or Open; Blaze as ever.
  stillBurn(v, n = this.player?.dial) {
    const p = this.player;
    return p?.status?.stillflame && (n ?? p.dial) <= 2 ? 0 : v;
  },
  // A blow that would kill you, with a vigil kept (after the ferryman's token).
  vigilRescue() {
    const p = this.player, S = this.spellDef('vigil');
    if (!p.status.vigil || !S) return false;
    delete p.status.vigil;
    p.hp = Math.max(1, Math.ceil(p.maxHp * S.keep));
    this.msg(FAITH_TEXT.vigilSave, 'good');
    this.fx.push({ t: 'vigilSave', x: p.x, y: p.y });
    this.callout?.(p.x, p.y, 'VIGIL', '#fff8e0', 2);
    return true;
  },
  // Healing speed inside a Hallowed Ring (a multiplier in stats().regen).
  hallowRegen() {
    const p = this.player, S = this.spellDef('ring');
    return S && this.inHallow(p.x, p.y) ? S.regen : 1;
  },

  // ---------- wayside candles ----------
  // levelStart, first arrival: 1-2 wayside candles in wall niches, on the
  // candles' own seed stream (never this.rng), so the level is unchanged.
  placeVotives() {
    const s = this.s, lv = this.level;
    if (!lv || !s.depth || lv.faithPlaced) return;
    lv.faithPlaced = true;
    if (this.noChapel || s.depth < VOTIVE.depth[0] || s.depth > VOTIVE.depth[1]) return;
    const rng = new Rng(hashSeed(`${s.seed}:votive:${s.depth}`));
    const want = rng.int(VOTIVE.perLevel[0], VOTIVE.perLevel[1]);
    const umbral = [];
    for (let i = 0; i < lv.tiles.length; i++) if (TILE[lv.tiles[i]]?.umbral || lv.tiles[i] === T.CHASM) umbral.push([i % lv.w, (i / lv.w) | 0]);
    const cands = [];
    for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) {
      if (lv.tiles[idx(lv, x, y)] !== T.WALL) continue;
      const open = N4.filter(([dx, dy]) => lv.tiles[idx(lv, x + dx, y + dy)] === T.FLOOR);
      if (open.length !== 1) continue;
      const fx = x + open[0][0], fy = y + open[0][1];
      if (inSpecial(lv, fx, fy) || (lv.landmark && x >= lv.landmark.x - 2 && y >= lv.landmark.y - 2 && x <= lv.landmark.x + (lv.landmark.w || 1) + 1 && y <= lv.landmark.y + (lv.landmark.h || 1) + 1)) continue;
      // Fixed points only, never where you stand: a fall must not move the candles.
      if (lv.start && cheb(x, y, lv.start.x, lv.start.y) < VOTIVE.fromStairs) continue;
      if (lv.stairs && cheb(x, y, lv.stairs.x, lv.stairs.y) < VOTIVE.fromStairs) continue;
      if (umbral.some(([ux, uy]) => cheb(ux, uy, x, y) < VOTIVE.fromUmbral)) continue;
      cands.push([x, y]);
    }
    lv.votives = [];
    for (let k = 0; k < want && cands.length; k++) {
      const ok = cands.filter(([x, y]) => lv.votives.every(([a, b]) => cheb(a, b, x, y) >= VOTIVE.apart));
      if (!ok.length) break;
      const [x, y] = ok[rng.int(0, ok.length - 1)];
      lv.tiles[idx(lv, x, y)] = T.VOTIVE;
      lv.votives.push([x, y]);
    }
    this.placeReliquary(cands);
    if (!lv.votives.length) delete lv.votives; // (no lv.version bump: placed before anything has drawn the level)
  },
  // Item 4: with chance RELIQUARY.chance on depths RELIQUARY.depth, one
  // reliquary in a niche left over (VOTIVE.apart from every candle), on its own
  // seed stream: the candles above are placed exactly as before.
  placeReliquary(cands) {
    const s = this.s, lv = this.level;
    if (s.depth < RELIQUARY.depth[0] || s.depth > RELIQUARY.depth[1]) return;
    const rng = new Rng(hashSeed(`${s.seed}:reliquary:${s.depth}`));
    if (!rng.chance(RELIQUARY.chance)) return;
    const ok = cands.filter(([x, y]) => lv.tiles[idx(lv, x, y)] === T.WALL && (lv.votives || []).every(([a, b]) => cheb(a, b, x, y) >= VOTIVE.apart));
    if (!ok.length) return;
    const [x, y] = ok[rng.int(0, ok.length - 1)];
    lv.tiles[idx(lv, x, y)] = T.RELIQUARY;
    lv.reliquary = [x, y];
  },
  // The 'bump' filter: walking into an unlit wayside candle lights it (a turn).
  votiveBump(x, y) {
    const lv = this.level, p = this.player, t = tileAt(lv, x, y);
    if (t === T.VOTIVE_LIT) { this.msg(FAITH_TEXT.votiveAgain, 'dim'); return false; }
    if (t !== T.VOTIVE) return false;
    const lamp = !p.lantern && !p.noLantern && p.oil >= VOTIVE.oil;
    const tinder = !lamp && p.inv.find((it) => it.type === 'tinder' && (it.qty || 1) > 0);
    if (!lamp && !tinder) { this.msg(FAITH_TEXT.votiveNoFlame, 'dim'); return false; }
    if (lamp) { p.oil -= VOTIVE.oil; this.msg(FAITH_TEXT.votiveLit, 'story'); }
    else { this.consumeOne(tinder); this.msg(FAITH_TEXT.votiveTinder, 'story'); }
    lv.tiles[idx(lv, x, y)] = T.VOTIVE_LIT;
    lv.version = (lv.version || 0) + 1;
    this.lightDirty();
    this.fx.push({ t: 'votive', x, y });
    this.faithState().votives++;
    this.discover?.('wayside');
    this.addDevotion(FAITH.votive, FAITH_TEXT.whyVotive);
    this.emit('votive', x, y);
    return true;
  },
  // ---------- reliquaries and holy relics (item 4) ----------
  // The 'bump' filter: walking into a sealed reliquary asks for a prayer (a
  // choice of kind 'reliquary'; no turn). Short of devotion it says so (no
  // turn). With every holy relic already made it holds only dust (+devotion, a turn).
  reliquaryBump(x, y) {
    const lv = this.level, t = tileAt(lv, x, y);
    if (t === T.RELIQUARY_OPEN) { this.msg(RELIC_TEXT.empty, 'dim'); return false; }
    if (t !== T.RELIQUARY) return false;
    if (!this.faithRelicPool().length) {
      this.openReliquary(x, y);
      this.msg(RELIC_TEXT.dust, 'story');
      this.addDevotion(RELIQUARY.dust, RELIC_TEXT.whyDust);
      return true;
    }
    const n = RELIQUARY.cost, have = this.devotion();
    if (have < n) { this.msg(RELIC_TEXT.sealed(n, have), 'dim'); return false; }
    this.s.pendingChoice = { kind: 'reliquary', x, y, title: RELIC_TEXT.title, text: RELIC_TEXT.text, leave: RELIC_TEXT.leave,
      options: [{ id: 'open', name: RELIC_TEXT.open(n), desc: RELIC_TEXT.openDesc }] };
    return false;
  },
  openReliquary(x, y) {
    const lv = this.level;
    lv.tiles[idx(lv, x, y)] = T.RELIQUARY_OPEN;
    lv.version = (lv.version || 0) + 1;
    this.fx.push({ t: 'reliquary', x, y });
    this.discover?.('reliquaries');
    const F = this.faithState();
    F.reliquaries = (F.reliquaries || 0) + 1;
    this.emit('reliquary', x, y);
  },
  // The holy relics not yet made this run.
  faithRelicPool() {
    const made = this.legend().made;
    return this.reg.items.filter((d) => d.relic && d.holy && !made[d.id]);
  },
  // A holy relic for the reliquary at (x, y), chosen on the reliquary's own
  // stream (the level's dice are not touched). Its id, or null.
  faithRelic(x = 0, y = 0) {
    const pool = this.faithRelicPool();
    if (!pool.length) return null;
    const rng = new Rng(hashSeed(`${this.s.seed}:relic:${this.s.depth}:${x},${y}`));
    return pool[rng.int(0, pool.length - 1)].id;
  },
  // Option 0 of the 'reliquary' choice: pay the devotion, open it, and the relic
  // is yours (it lands at your feet and is picked up at once).
  chooseReliquary(i) {
    const c = this.s.pendingChoice, p = this.player;
    if (!c || c.kind !== 'reliquary' || !c.options[i]) return false;
    this.s.pendingChoice = null;
    if (tileAt(this.level, c.x, c.y) !== T.RELIQUARY || cheb(c.x, c.y, p.x, p.y) > 1) return false;
    if (this.devotion() < RELIQUARY.cost) { this.msg(RELIC_TEXT.sealed(RELIQUARY.cost, this.devotion()), 'dim'); return false; }
    const id = this.faithRelic(c.x, c.y);
    p.devotion -= RELIQUARY.cost;
    this.openReliquary(c.x, c.y);
    this.msg(RELIC_TEXT.opened, 'story');
    if (!id) { this.msg(RELIC_TEXT.dust, 'story'); return true; }
    this.s.items.push(this.makeItem(id, { x: p.x, y: p.y }));
    this.autoPickup();
    return true;
  },
  // The devotion a holy relic asks of you: `faith` (a use) or `faithAt` (to
  // hold), the `votary` number for a votary.
  faithNeed(d, k = 'faithAt') {
    const f = d?.[k];
    if (!f) return 0;
    const n = k === 'faith' ? f.cost : f.hold;
    return this.magicSchool?.() === 'candle' && f.votary != null ? f.votary : n;
  },
  // The worn holy relic `id`, if its gift is awake (you hold enough devotion).
  holyHeld(id) {
    if (this.noChapel) return null;
    const it = this.wornItems?.().find((x) => x.type === id);
    if (!it) return null;
    return this.devotion() >= this.faithNeed(this.idef(it)) ? this.idef(it) : null;
  },
  // 'oilBurn': the Rosary's lighter burn.
  rosaryBurn(v) { const d = this.holyHeld('r_rosary'); return d ? v * d.oilMult : v; },
  // 'devotionGain': the Rosary's +1 a source.
  rosaryGain(n) { const d = this.holyHeld('r_rosary'); return d ? n + d.each : n; },
  // 'hit': the Finger's light on a thing of the dark.
  fingerHit(att, def, dmg) {
    const p = this.player;
    if (att !== p || !(dmg > 0) || !def || def === p || def.hp <= 0) return;
    const d = this.holyHeld('r_finger');
    if (!d || !this.darkThing?.(this.mdef(def))) return;
    this.msg(RELIC_TEXT.fingerBite(d.biteLight), 'hit');
    this.fx.push({ t: 'fingerBite', x: def.x, y: def.y });
    this.damage(def, d.biteLight, 'light', p);
  },
  // 'playerDamage': the Finger takes `ward` off a thing of the dark's blows (never below 1).
  fingerWard(n, target, kind, source) {
    if (target !== this.player || !(n > 1) || !source || source === this.player || typeof source !== 'object' || !source.type) return n;
    const d = this.holyHeld('r_finger');
    if (!d || !this.darkThing?.(this.mdef(source))) return n;
    return Math.max(1, n - d.ward);
  },
  // 'turn': a worn holy relic says when its gift wakes or goes cold
  // (it.warm on the item), so a held threshold is never silent.
  relicWatch() {
    const p = this.player;
    if (!p || this.noChapel || !this.s.depth) return;
    for (const it of this.wornItems?.() || []) {
      const d = this.idef(it);
      if (!d?.holy || !d.faithAt) continue;
      const need = this.faithNeed(d), warm = this.devotion() >= need;
      if (!!it.warm === warm) continue;
      it.warm = warm;
      this.msg(warm ? RELIC_TEXT.wake(d.name) : RELIC_TEXT.cold(d.name, need), warm ? 'magic' : 'dim');
      this.fx.push({ t: warm ? 'relicWake' : 'relicCold', x: p.x, y: p.y });
    }
  },
  // The item label of a holy relic whose gift is cold.
  holyLabel(it) {
    const d = this.idef(it);
    if (!d?.holy || this.noChapel) return '';
    const n = this.faithNeed(d, d.faith ? 'faith' : 'faithAt');
    return this.devotion() < n ? RELIC_TEXT.label(n) : '';
  },
  // Saint Ivo's Censer (its use): devotion, a turn; things of the dark within
  // reach burn and flee (bosses only burn); anything else close is dazzled.
  swingCenser(it) {
    const d = this.idef(it), p = this.player;
    if (this.noChapel || !this.s.depth) { this.msg(RELIC_TEXT.town, 'dim'); return false; }
    const n = this.faithNeed(d, 'faith');
    if (this.devotion() < n) { this.msg(RELIC_TEXT.censerCold(n, this.devotion()), 'dim'); return false; }
    p.devotion -= n;
    let k = 0, u = 0;
    for (const m of this.s.monsters.slice()) {
      if (m.hp <= 0 || m.disguised || m.peaceful) continue;
      const md = this.mdef(m), r = edist(m.x, m.y, p.x, p.y);
      if (md.townsfolk || !this.clearLine(p.x, p.y, m.x, m.y)) continue;
      if (this.darkThing?.(md) && r <= d.reach + 0.5) {
        if (this.canSee(m)) k++; else u++; // counted only if you can see it
        this.provoke?.(m);
        this.damage(m, this.rng.roll(d.dark), 'light', p);
        if (m.hp > 0 && !md.boss) { m.status.afraid = Math.max(m.status.afraid || 0, d.afraid + 1); m.asleep = false; }
      } else if (cheb(m.x, m.y, p.x, p.y) <= d.dazzleReach && !md.noDazzle) {
        this.cancelTell?.(m);
        m.status.dazzled = Math.max(m.status.dazzled || 0, 2);
      }
    }
    this.msg(RELIC_TEXT.censer(k, u), k ? 'good' : 'info');
    this.fx.push({ t: 'censer', x: p.x, y: p.y, r: d.reach });
    this.noise?.(p.x, p.y, FAITH.noise, 'prayer');
    const F = this.faithState();
    F.relicUse = (F.relicUse || 0) + 1;
    return true;
  },
  // One of a stack used up (a tinderstick).
  consumeOne(it) {
    const inv = this.player.inv;
    if ((it.qty || 1) > 1) it.qty--;
    else inv.splice(inv.indexOf(it), 1);
  },
  // 'lightSources': lit wayside candles.
  faithLights(list) {
    const lv = this.level;
    if (lv?.votives) for (const [x, y] of lv.votives) if (tileAt(lv, x, y) === T.VOTIVE_LIT) list.push({ x, y, r: VOTIVE.light, kind: 'votive' });
    return list;
  },
  // 'turn': a Hallowed Ring fades on time. One that faded while you were
  // on another level goes quietly: it is not news on your return.
  faithTurn() {
    this.relicWatch();
    const lv = this.level;
    if (lv?.hallow && lv.hallow.until <= this.s.turn) {
      const now = lv.hallow.until >= this.s.turn - 1;
      delete lv.hallow;
      if (now && this.player && this.s.depth) this.msg(FAITH_TEXT.ringGone, 'info');
    }
  },
  // The Chapel's free vigil: once a trip home, and only after a trip that went
  // deeper than ever before (so a hop down the stairs and back earns nothing).
  // The first vigil of a run, before any descent, is always open.
  // vigilDepth(): the deepest level actually reached (0 before the first descent;
  // stats.deepest starts at 1).
  vigilDepth() {
    const s = this.s;
    const been = s.depth > 0 || Object.keys(s.levels || {}).some((d) => +d > 0);
    return been ? s.stats?.deepest || 0 : 0;
  },
  vigilOpen() {
    const F = this.faithState();
    if (this.noChapel || this.s.depth !== 0 || F.vigilTrip === (this.s.town?.trips ?? 0)) return false;
    return F.vigilDeep == null || this.vigilDepth() > F.vigilDeep;
  },
  keepVigil() {
    if (!this.vigilOpen()) return '';
    const F = this.faithState(), p = this.player;
    F.vigilTrip = this.s.town?.trips ?? 0;
    F.vigilDeep = this.vigilDepth();
    this.fx.push({ t: 'vigilKeep', x: p.x, y: p.y });
    this.msg(FAITH_TEXT.vigilDone, 'good');
    // A votary is topped up to FAITH.vigilFloor (the devout trait counts towards it).
    const floor = this.magicSchool?.() === 'candle' ? FAITH.vigilFloor - this.devotion() - (this.trait?.('devout') || 0) : 0;
    this.addDevotion(Math.max(FAITH.vigil, floor), FAITH_TEXT.whyVigil);
    return '';
  },
  // What a run adds to the Chronicle's totals (summary.tally).
  faithTally() {
    const s = this.s, F = s.faith || {}, n = s.magic?.n || {};
    let spells = 0, prayers = 0;
    for (const [id, k] of Object.entries(n)) { const d = this.spellDef(id); if (d?.pays === 'oil') spells += k; else if (d?.pays === 'devotion') prayers += k; }
    return { votives: F.votives || 0, spells, prayers, devotion: F.earned || 0 };
  },
};

// The Hallowed Ring keeps things of the dark out, and nothing new turns up while
// you stand inside one. Wrapped round canStep and maybeWander (after lamps.js).
export function installFaith(proto) {
  const canStep = proto.canStep;
  proto.canStep = function canStepHallowed(m, x, y) {
    const lv = this.level;
    if (lv?.hallow && m !== this.player && this.inHallow(x, y) && !this.inHallow(m.x, m.y) && this.darkThing?.(this.mdef(m))) return false;
    return canStep.call(this, m, x, y);
  };
  const wander = proto.maybeWander;
  proto.maybeWander = function maybeWanderHallowed(...args) {
    const p = this.player;
    if (this.level?.hallow && p && this.inHallow(p.x, p.y)) return;
    return wander.apply(this, args);
  };
}

// ---------- the nine prayers: check (a refusal, or null) and cast ----------
// Each takes (game, def, x, y). check() must not change the game.
const foes = (g, reach) => {
  const p = g.player;
  return g.s.monsters.filter((m) => m.hp > 0 && !m.disguised && !m.peaceful && !g.mdef(m).townsfolk
    && edist(m.x, m.y, p.x, p.y) <= reach + 0.5 && g.clearLine(p.x, p.y, m.x, m.y));
};
export const PRAYER_ACTS = {
  turn: {
    // Refused, at no cost, with nothing of the dark you can see in reach to hear it.
    // Only things you can see are turned (as its description says): neither the
    // refusal nor the count tells you of one out of your sight.
    check(g, def) { return foes(g, def.reach).some((m) => g.canSee(m) && g.darkThing?.(g.mdef(m))) ? null : FAITH_TEXT.noDark; },
    cast(g, def) {
      const p = g.player;
      let n = 0, great = 0;
      for (const m of foes(g, def.reach)) {
        const d = g.mdef(m);
        if (!g.canSee(m) || !g.darkThing?.(d)) continue;
        g.cancelTell?.(m);
        if (d.boss || d.noDazzle) { if (!d.noDazzle) m.status.dazzled = Math.max(m.status.dazzled || 0, def.bossDazzle + 1); great++; continue; }
        m.status.afraid = Math.max(m.status.afraid || 0, (d.unique ? def.uniqueAfraid : def.afraid) + 1);
        m.asleep = false;
        n++;
      }
      g.msg(FAITH_TEXT.turn(n), n ? 'good' : 'info');
      if (great) g.msg(FAITH_TEXT.turnGreat, 'warn');
      g.fx.push({ t: 'turnDark', x: p.x, y: p.y, r: def.reach });
    },
  },
  mercy: {
    check(g) { const p = g.player; return p.hp >= p.maxHp && !p.status.poison ? FAITH_TEXT.notHurt : null; },
    cast(g, def) {
      const p = g.player, before = p.hp;
      g.heal(p, def.healBase + Math.floor((p.level || 1) * (def.perLevel ?? 1)));
      g.msg(FAITH_TEXT.mercy(p.hp - before), 'good');
      if (p.status.poison) { delete p.status.poison; g.msg(FAITH_TEXT.mercyPoison, 'good'); }
      g.fx.push({ t: 'mercy', x: p.x, y: p.y });
    },
  },
  blade: {
    cast(g, def) {
      const p = g.player;
      p.status.hallowed = Math.max(p.status.hallowed || 0, def.turns + 1);
      g.msg(FAITH_TEXT.blade, 'magic');
      g.fx.push({ t: 'blessBlade', x: p.x, y: p.y });
    },
  },
  rebuke: {
    check(g, def, x, y) {
      const p = g.player;
      if (x === p.x && y === p.y) return 'Aim it away from yourself.';
      if (!g.spellPath(def, x, y, 0).path.length) return 'There is no room for it that way.';
      return null;
    },
    cast(g, def, x, y) {
      const p = g.player, z = g.spellPath(def, x, y, 0), m = z.target;
      g.msg(FAITH_TEXT.rebuke, 'info');
      g.fx.push({ t: 'proj', from: [p.x, p.y], to: z.end, glyph: def.glyph || '†', colour: def.colour, trail: true });
      g.fx.push({ t: 'rebuke', x: z.end[0], y: z.end[1] });
      if (!m || g.harmless(m)) { g.msg(FAITH_TEXT.rebukeMiss, 'dim'); return; }
      const d = g.mdef(m), dark = g.darkThing?.(d) && !d.boss;
      let n = g.rng.roll(def.dice) + Math.floor((p.level || 1) * (def.perLevel ?? 1));
      if (dark) n *= 2;
      g.msg(`The word strikes ${g.seenName(m)}.`, 'hit');
      g.provoke(m);
      g.damage(m, n, 'light', p);
      if (dark && m.hp > 0 && !d.unique) m.status.afraid = Math.max(m.status.afraid || 0, def.afraid + 1);
    },
  },
  ring: {
    cast(g, def) {
      const p = g.player, lv = g.level;
      lv.hallow = { x: p.x, y: p.y, r: def.r, until: g.s.turn + def.turns };
      g.msg(FAITH_TEXT.ring, 'magic');
      g.fx.push({ t: 'hallowRing', x: p.x, y: p.y, r: def.r });
      g.discover?.('votaries');
    },
  },
  still: {
    cast(g, def) {
      const p = g.player;
      p.status.stillflame = Math.max(p.status.stillflame || 0, def.turns + 1);
      g.msg(FAITH_TEXT.still, 'magic');
      g.fx.push({ t: 'stillFlame', x: p.x, y: p.y });
    },
  },
  way: {
    check(g) { return g.level?.stairs ? null : 'There is no way further down from here.'; },
    cast(g, def) {
      const s = g.s, lv = g.level, p = g.player;
      const cells = g.leanCells?.(def.tiles) || [];
      if (cells.length) {
        const F = g.flameState?.();
        if (F) F.trail = { depth: s.depth, cells, until: s.turn + def.turns };
        g.fx.push({ t: 'ember', cells, until: s.turn + def.turns });
      }
      const show = (x, y) => { if (inside(lv, x, y)) lv.seen[idx(lv, x, y)] = 1; };
      if (lv.stairs) show(lv.stairs.x, lv.stairs.y);
      if (lv.lamp) show(lv.lamp.x, lv.lamp.y);
      for (const [x, y] of lv.votives || []) show(x, y);
      if (lv.reliquary) show(lv.reliquary[0], lv.reliquary[1]);
      g.msg(FAITH_TEXT.way, 'magic');
      g.fx.push({ t: 'candleWay', x: p.x, y: p.y });
    },
  },
  vigil: {
    cast(g, def) {
      const p = g.player;
      p.status.vigil = Math.max(p.status.vigil || 0, def.turns + 1);
      g.msg(FAITH_TEXT.vigil, 'magic');
      g.fx.push({ t: 'vigil', x: p.x, y: p.y });
    },
  },
  hallow: {
    lamp(g) {
      const l = g.level?.lamp, p = g.player;
      return l && !l.lit && cheb(l.x, l.y, p.x, p.y) <= 1 ? l : null;
    },
    check(g) { return PRAYER_ACTS.hallow.lamp(g) ? null : FAITH_TEXT.noLamp; },
    cast(g) {
      const l = PRAYER_ACTS.hallow.lamp(g);
      g.msg(FAITH_TEXT.hallow, 'story');
      g.fx.push({ t: 'hallowLamp', x: l.x, y: l.y });
      g.s.kindle = null;
      // A lamp lit by prayer gives no devotion back: the prayer is spent
      // (the faith pack's 'lampLit' handler reads g.hallowing).
      g.hallowing = true;
      try { g.lightLamp(l); } finally { g.hallowing = false; }
      g.firstLight?.(l);
    },
  },
};
