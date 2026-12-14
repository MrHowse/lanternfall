// Emberwell brightens with the Relit City register (roadmap group 10, item 3):
// the engine side, mixed into Game.prototype (see the bottom of game.js), so
// inside these methods `this` is the game. Numbers and words: src/data/streets.js;
// the stalls are shops added by src/packs/streets.js; their places in the square
// are TOWN_STALLS (src/mapgen.js), built by generateTown.
//
// A district is relit when every city lamp in it (src/data/lamps.js LAMP_DEPTHS)
// has an entry in the Relit City register (chron.flags.lamps, src/lamps.js).
// Read from game.s.chron, the Chronicle as the night began, so a district
// relit tonight opens its stall from the next descent. No new Chronicle key:
// the register already holds it.
//
// Run state (plain JSON, saved with the run):
//   s.street   { trip, used: [shopId], charts, said }
//                trip     s.town.trips when `used` was last cleared
//                used     stalls that have served you this trip home
//                charts   true while the Ferry Steps' charts are on your belt
//                         (until you next come home)
//                said     the square's line has been said this descent
//   town level: lv.stalls [{ id, stall, rect, shut }] (src/mapgen.js), packed
//               and saved with the level (SAVE_VERSION 15)
import { T } from './tiles.js';
import { registerChronicleReducer } from './chronicle.js';
import { lampEntry } from './lamps.js';
import { LAMP_DEPTHS } from './data/lamps.js';
import { DISTRICTS, districtById } from './data/districts.js';
import { STREET, STALLS, STREET_TEXT as W } from './data/streets.js';

// The lamp depths of a district (empty for one with no lamps, the Warden's Hall).
export function districtLampDepths(d) {
  const out = [];
  if (!d?.depths) return out;
  for (let k = Math.max(d.depths[0], LAMP_DEPTHS[0]); k <= Math.min(d.depths[1], LAMP_DEPTHS[1]); k++) out.push(k);
  return out;
}
// Has every lamp of district `d` (a def or an id) been relit at some point?
export function districtRelit(chron, d, list = DISTRICTS) {
  const def = typeof d === 'string' ? districtById(d, list) : d;
  const depths = districtLampDepths(def);
  return depths.length > 0 && depths.every((k) => !!lampEntry(chron, k));
}
// The districts relit in a Chronicle, in depth order: [district def].
export function relitDistricts(chron, list = DISTRICTS) { return list.filter((d) => districtRelit(chron, d, list)); }
// The stall for a district, from the data (or null).
export const stallFor = (districtId) => STALLS.find((s) => s.district === districtId) || null;

// Into the pack, or onto the floor at your feet if it is full.
const give = (g, it) => { if (!g.addToInventory(it)) { it.x = g.player.x; it.y = g.player.y; g.s.items.push(it); g.msg('Your pack is full: it goes on the ground.', 'warn'); } };
const fresh = (s, trips) => { if (!s.street || s.street.trip !== trips) s.street = { ...(s.street || {}), trip: trips, used: [] }; return s.street; };

export const streetMethods = {
  // Are the stalls on this descent? Not on Today's descent, a walked road or
  // with memories off (as for district secrets), nor with game.noStreets
  // (sim --no-streets).
  streetsOn() {
    const s = this.s;
    return !!s && !s.flame?.off && !s.daily && !s.walk && !this.noStreets && !this.reg?.noStreets;
  },
  // Is this stall shop open tonight? A stall with a `district` opens when that
  // district is relit; a mod's stall may say with `opens(game)`.
  stallOpen(def) {
    if (!def || def.stall == null) return true;
    if (def.district) return this.streetsOn() && districtRelit(this.s?.chron, def.district, this.reg?.districts || DISTRICTS);
    if (def.opens) { try { return !!def.opens(this); } catch { return false; } }
    return true;
  },
  // The stall whose house tiles or door are at (x, y) in town, or null: { id, stall, rect, shut }.
  stallAt(x, y, lv = this.level) {
    return (lv?.stalls || []).find((st) => x >= st.rect.x && x < st.rect.x + st.rect.w && y >= st.rect.y && y < st.rect.y + st.rect.h) || null;
  },
  // The words for a stall's tooltip: { title, text }.
  stallLook(st) {
    const def = this.shopDef(st.id);
    if (!def) return null;
    const dist = def.district ? districtById(def.district, this.reg?.districts || DISTRICTS) : null;
    if (!st.shut) return { title: def.name, text: W.openTip(def) };
    return { title: W.shutTitle(def), text: dist ? (this.streetsOn() ? W.shut(dist.name) : W.shutOff) : '' };
  },
  // Has this stall served you this trip home?
  stallUsed(shopId) {
    const s = this.s, trips = s.town?.trips || 0;
    return s.street?.trip === trips && (s.street.used || []).includes(shopId);
  },
  stallServed(shopId) {
    const st = fresh(this.s, this.s.town?.trips || 0);
    if (!st.used.includes(shopId)) st.used.push(shopId);
    this.fx.push({ t: 'street', x: this.player.x, y: this.player.y });
    this.emit('streetService', shopId);
  },

  // ---------- the services ----------
  // Each returns its price (cost), or null when it is no use now; `apply` does it.
  streetCost(kind, shopId) {
    if (this.stallUsed(shopId) || !this.inShop(shopId)) return null;
    const p = this.player;
    switch (kind) {
      case 'swap': return this.swapOptions().length && (p.gold || 0) >= STREET.swap ? 0 : null;
      case 'bomb': return this.reg.item.tallowbomb && this.oilFlasks() >= STREET.bombOil ? STREET.bomb : null;
      case 'charts': return this.s.street?.charts ? null : STREET.charts;
      case 'recast': return this.recastOptions().length && (p.gold || 0) >= STREET.recast ? 0 : null;
      case 'regrind': return this.regrindOptions().length && (p.gold || 0) >= STREET.regrind ? 0 : null;
      case 'graft': return this.graftOptions().length && (p.gold || 0) >= STREET.graft ? 0 : null;
      default: return null;
    }
  },
  // The price text on the shop sheet (the choice services charge when you choose).
  streetNote(kind, shopId) {
    if (this.stallUsed(shopId)) return W.used;
    const n = { swap: STREET.swap, recast: STREET.recast, regrind: STREET.regrind, graft: STREET.graft }[kind];
    if (!n) return '';
    // A choice service that has nothing to offer says why, not just its price.
    if (this.inShop(shopId) && !this[`${kind}Options`]?.().length) return W.nothing[kind] || W.used;
    if ((this.player?.gold || 0) < n) return `${n} gold: ${W.short}`;
    return `${n} gold`;
  },
  streetApply(kind, shopId) {
    const s = this.s;
    switch (kind) {
      case 'bomb': {
        this.useOilFlasks(STREET.bombOil);
        const it = this.makeItem('tallowbomb', { qty: 1 });
        give(this, it);
        this.identify?.('tallowbomb');
        this.stallServed(shopId);
        return W.bombDone;
      }
      case 'charts':
        fresh(s, s.town?.trips || 0).charts = true;
        this.stallServed(shopId);
        return W.chartsDone;
      default: {
        const opts = this[`${kind}Options`]?.() || [];
        if (!opts.length) return '';
        const T_ = { swap: [W.swapTitle, W.swapText], recast: [W.recastTitle, W.recastText(this.itemName(this.equipped('weapon')))], regrind: [W.regrindTitle, W.regrindText], graft: [W.graftTitle, W.graftText] }[kind];
        s.pendingChoice = { kind: 'street', service: kind, shop: shopId, title: T_[0], text: `${T_[1]} ${W.price(STREET[kind])}`, leave: W.leave, options: opts.slice(0, STREET.choices) };
        return '';
      }
    }
  },
  chooseStreet(i) {
    const c = this.s.pendingChoice, o = c?.options?.[i], p = this.player;
    if (!c || c.kind !== 'street' || !o) return false;
    this.s.pendingChoice = null;
    const price = STREET[c.service];
    if ((p.gold || 0) < price) { this.msg(`You can't afford that (${price} gold).`, 'warn'); return false; }
    const it = p.inv.find((x) => x.id === o.item);
    if (!it || this.stallUsed(c.shop)) return false;
    let text;
    if (c.service === 'swap') {
      const gave = this.aName({ ...it, qty: 1 });
      const pool = this.swapPool(it);
      const d = pool.length ? this.rng.pick(pool) : null;
      if (!d) return false;
      const one = this.makeItem(d.id, { qty: 1 });
      if (it.qty > 1) it.qty--; else { for (const k of Object.keys(p.equip)) if (p.equip[k] === it.id) p.equip[k] = null; p.inv.splice(p.inv.indexOf(it), 1); }
      give(this, one);
      text = W.swapDone(gave, this.aName(one));
    } else {
      // In place: the same item (its id, plus, affix and where it is worn), another kind.
      const was = this.itemName(it);
      it.found ??= this.idef(it)?.value ?? 0;
      it.type = o.to;
      this.identify?.(o.to);
      const now = this.aName({ ...it, qty: 1 });
      text = { recast: W.recastDone, regrind: W.regrindDone, graft: W.graftDone }[c.service](was, now);
    }
    p.gold -= price;
    this.msg(text, 'good');
    this.stallServed(c.shop);
    return true;
  },

  // ---------- what each service can offer ----------
  // Swap: one option per potion or scroll stack in the pack.
  swapOptions() {
    const out = [];
    for (const it of this.player.inv) {
      const d = this.idef(it);
      if (!d || (d.kind !== 'potion' && d.kind !== 'scroll') || !this.swapPool(it).length) continue;
      out.push({ id: `swap-${it.id}`, item: it.id, name: this.itemName(it), desc: `Hand over one ${this.itemName({ ...it, qty: 1 })} for a different ${d.kind}.` });
    }
    return out;
  },
  // What a swapped potion or scroll may become: another of its kind found below
  // (not a relic, not shelf-shy, not the scroll of calling), worth no more than it
  // (or STREET.swapCap). Priced by what it is, known or not: Bettany knows her stock.
  swapPool(it) {
    const d = this.idef(it), cap = Math.max(d?.value ?? 0, STREET.swapCap);
    return this.reg.items.filter((x) => x.kind === d.kind && x.id !== d.id && x.freq > 0 && !x.relic && !x.noShelf && x.id !== 's_summon' && (x.value ?? 0) <= cap);
  },
  // Recast, regrind, graft: in-place swaps to another kind within STREET.band of its worth.
  sidegrades(it) {
    const d = this.idef(it);
    if (!d || d.relic || d.clings || it.veiled || !this.isKnown(it) || this.isStuck?.(it)) return []; // never an unknown: its options would name it
    // The band is measured from the worth of the thing as it was found (it.found,
    // set at its first rework), so reworking it again and again never climbs:
    // only sideways. And never into something that is only found deeper than
    // both it and the deepest you have been this descent.
    const v = it.found ?? d.value ?? 0, [lo, hi] = STREET.band;
    const deep = Math.max(d.depth?.[0] ?? 1, this.s?.stats?.deepest ?? 1);
    return this.reg.items
      .filter((x) => x.kind === d.kind && x.id !== d.id && !x.relic && !x.clings && !x.noShelf && (x.freq > 0 || x.shop) && !!x.launcher === !!d.launcher && (x.value ?? 0) >= v * lo && (x.value ?? 0) <= v * hi && (x.depth?.[0] ?? 1) <= deep)
      .sort((a, b) => Math.abs((a.value ?? 0) - v) - Math.abs((b.value ?? 0) - v) || (a.value ?? 0) - (b.value ?? 0));
  },
  sideOptions(items) {
    const out = [];
    for (const it of items) for (const x of this.sidegrades(it)) out.push({ id: `${it.id}-${x.id}`, item: it.id, to: x.id, name: `${this.itemName(it)} → ${x.name}`, desc: W.option(x) });
    return out;
  },
  recastOptions() { const w = this.equipped('weapon'); return w ? this.sideOptions([w]) : []; },
  regrindOptions() { return this.sideOptions(this.player.inv.filter((it) => this.idef(it)?.kind === 'lens')); },
  graftOptions() {
    const inv = this.player.inv.filter((it) => ['ring', 'charm'].includes(this.idef(it)?.kind));
    inv.sort((a, b) => (this.isEquipped(b) ? 1 : 0) - (this.isEquipped(a) ? 1 : 0));
    return this.sideOptions(inv);
  },
  oilFlasks() { return this.player.inv.filter((it) => it.type === 'oil').reduce((n, it) => n + (it.qty || 1), 0); },
  useOilFlasks(n) {
    const inv = this.player.inv;
    for (const it of inv.filter((x) => x.type === 'oil')) {
      while (n > 0 && it.qty > 0) { it.qty--; n--; }
      if (it.qty <= 0) inv.splice(inv.indexOf(it), 1);
    }
  },

  // ---------- events ----------
  // 'enterTown': a trip home ends the charts; once a descent, the square's line.
  // (Not as a descent begins: the stalls are there to see, and the wake-up line comes first.)
  streetEnterTown(info = {}) {
    const s = this.s;
    if (s.street?.charts) s.street.charts = false;
    if (info.from == null) return;
    const open = (this.level?.stalls || []).filter((st) => !st.shut).map((st) => this.shopDef(st.id)?.name).filter(Boolean);
    if (!open.length || s.street?.said) return;
    (s.street ||= { trip: s.town?.trips || 0, used: [] }).said = true;
    const names = open.length === 1 ? open[0] : `${open.slice(0, -1).join(', ')} and ${open[open.length - 1]}`;
    this.msg(W.lit(names), 'story');
  },
  // 'levelStart' below, a first arrival: Hobb's charts draw the water.
  streetLevelStart(info = {}) {
    const s = this.s, lv = this.level;
    if (!s.street?.charts || s.depth === 0 || info.revisit || !lv) return;
    let n = 0;
    for (let i = 0; i < lv.tiles.length; i++) { const t = lv.tiles[i]; if (t === T.CANAL || t === T.BRIDGE || t === T.QUAY || t === T.WATER) { if (!lv.seen[i]) n++; lv.seen[i] = 1; } }
    if (n) { this.msg(W.chartsLine, 'info'); lv.version = (lv.version || 0) + 1; }
  },
};

// The Night card: the night a district's last lamp is first relit. A second
// 'lampLit' reducer, after the register's (src/lamps.js registers first, since
// this module imports it): a lamp relit for the first time tonight (relit 1,
// first and last night tonight) that completes its district. `told` keeps one
// line per district per night (c is that night's private copy).
const told = new WeakMap();
export function streetLines(c, depth, list = DISTRICTS) {
  const d = list.find((x) => depth >= x.depths[0] && depth <= x.depths[1]);
  const stall = d && stallFor(d.id), e = lampEntry(c, depth);
  if (!stall || !e || e.relit !== 1 || e.firstNight !== c.night || !districtRelit(c, d, list)) return null;
  const seen = told.get(c) || new Set();
  if (seen.has(d.id)) return null;
  told.set(c, seen.add(d.id));
  return [W.opened(d.name, stall)];
}
registerChronicleReducer('lampLit', (c, e) => streetLines(c, Number(e.depth)));
