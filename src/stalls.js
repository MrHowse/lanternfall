// Emberwell brightens with the Relit City register (long game III, roadmap
// group 10, item 2): each district whose lamps have all burned again at some
// point keeps a market stall in Emberwell's street, run by its people. A stall
// sells breadth for run gold, never stats: a chalked way down (the Cellarways)
// or a trade of like for like (scrolls, potions, wands and staves, rings charms
// and lenses, weapons and armour). The stalls are shop definitions with `stall`
// (src/data/stalls.js, registered by src/packs/stalls.js); their plots are
// STALL_PLOTS in src/mapgen.js.
//
// The rule reads the Chronicle the run began with (s.chron) and nothing else:
//   absent      none of the district's lamps is in the register
//   shuttered   some are: the stall stands, shut (no door, no lamps)
//   open        all are: a door, and two lamp posts lit in the district's colour
// Not in today's descent or on a walked road (the same town for everyone), and
// not with game.noStalls (sim --no-stalls). An empty Chronicle's town is the
// town as it was, tile for tile. In-run lamps (s.lamps, the town's glow, the
// Warden) are not touched.
//
// Run state (plain JSON, saved with the run):
//   s.stalls = { used: { shopId: trip } }   each stall serves once a trip home
//   s.chalk  = true                          the next new depth's stairs are chalked
// Level fields (plain JSON, no new layer, so no save version step):
//   lv.stalls = [{ id, district, plot, open, x, y, rect }], lv.stallLamps = [{ x, y, district }]
// Old saves: fitStalls(lv) stamps the stalls in a town kept from before them
// (rng-free, on paving only, never on anyone or anything), beside fitShops. An
// open stall whose mod is off is a plain house until the mod is back.
//
// A trade is a choice (s.pendingChoice of kind 'stall', chooseStall) of up to
// STALL_TRADE.offers: each pairs one identified, unworn, uncursed thing in your
// pack with one of theirs of the same kind (a wand or staff for either, at the
// Foundry) worth STALL_TRADE.lo-hi times as much, drawn on a stream of its own
// (`${seed}:stall:${id}:${trips}`), so the offer is the same however often you
// look and never moves the run's dice. The fee is STALL_TRADE.feeRate of what
// you take (at least feeMin), paid on choosing. What you take is identified, as
// shop goods are labelled; nothing unknown can be handed over, so a trade is
// never a free identify. A weapon or armour keeps your old plus (never a minus),
// loses its affix, and is never cursed; a wand or staff keeps its share of charge
// (never more), and a wand is worth its charge, so a spent one buys no staff.
import { Rng, hashSeed } from './rng.js';
import { idx, placeStall, stallSpots, STALL_PLOTS } from './mapgen.js';
import { T } from './tiles.js';
import { lampEntry } from './lamps.js';
import { LAMP_DEPTHS } from './data/lamps.js';
import { districtById } from './data/districts.js';
import { STALL_TEXT, STALL_TRADE, CHALK, stallDistrictName } from './data/stalls.js';
import { defaultValue } from './town.js';

const MAX_DEPTH = 15; // as src/game.js (not imported: game.js imports this file)

// The lamp depths of a district: [lo..hi] within the city's lamps.
export function districtLampDepths(districtId) {
  const d = districtById(districtId);
  if (!d) return [];
  const out = [];
  for (let k = Math.max(d.depths[0], LAMP_DEPTHS[0]); k <= Math.min(d.depths[1], LAMP_DEPTHS[1]); k++) out.push(k);
  return out;
}
// How far a district's register has come: { have, total, open, shut }.
export function districtRegister(chron, districtId) {
  const depths = districtLampDepths(districtId);
  const have = depths.filter((d) => lampEntry(chron, d)).length;
  return { have, total: depths.length, open: depths.length > 0 && have === depths.length, shut: have > 0 && have < depths.length };
}
// The stalls a town should have for this Chronicle: [{ id, district, open, plot }]
// (absent ones left out), in the registry's order.
export function stallsFor(chron, shops = []) {
  const out = [];
  for (const def of shops) {
    if (!def?.stall) continue;
    const r = districtRegister(chron, def.stall);
    if (r.open || r.shut) out.push({ id: def.id, district: def.stall, open: r.open, plot: def.plot });
  }
  return out;
}
const valueOf = (d) => d?.value ?? defaultValue(d);

export const stallMethods = {
  // Stalls this run: not with sim --no-stalls, not in today's descent or on a walked road.
  stallsOn() {
    const s = this.s;
    return !!s && !this.noStalls && !this.reg?.noStalls && !s.daily && !s.walk;
  },
  // What the town should hold (makeTown and fitStalls).
  townStalls() { return this.stallsOn() ? stallsFor(this.s.chron, this.reg.shops || []) : []; },
  // The stall whose rect holds (x, y) in town, or null.
  stallAt(x, y, lv = this.level) {
    return (lv?.stalls || []).find((e) => x >= e.rect.x && x < e.rect.x + e.rect.w && y >= e.rect.y && y < e.rect.y + e.rect.h) || null;
  },
  // The tooltip for a stall's wall: { name, colour, glyph, text } or null.
  stallTip(x, y) {
    const e = this.s?.depth === 0 && this.stallAt(x, y);
    if (!e || !this.shopDef(e.id)) return null; // its mod is off: a plain house (fitStalls)
    const def = this.shopDef(e.id), name = stallDistrictName(e.district);
    if (e.open) return { name: def?.name || name, colour: def?.colour, glyph: def?.glyph, keeper: def?.keeper, text: `${STALL_TEXT.openTip(name)} ${def?.trade ? STALL_TEXT.stepTrade : STALL_TEXT.stepOffer}` };
    const r = districtRegister(this.s.chron, e.district);
    return { name: def?.name || name, colour: '#8a7a68', glyph: def?.glyph, keeper: def?.keeper, text: STALL_TEXT.shuttered(name, r.have, r.total) };
  },
  // A town kept from before the stalls (an older save): stamp what the Chronicle
  // wants and is missing. No randomness; only on paving; never on anyone.
  // Returns how many it added; a second call adds none.
  fitStalls(lv) {
    if (!lv || lv.depth !== 0 || lv.kind !== 'town') return 0;
    const p = this.player;
    // Never on anyone, and never over anything lying in the street (it would be walled in).
    const blocked = (x, y) => (p && p.x === x && p.y === y) || (this.s.monsters || []).some((m) => m.hp > 0 && m.x === x && m.y === y)
      || (this.s.items || []).some((it) => it.x === x && it.y === y);
    // An open stall whose mod is off (fitShops has walled up its door): a plain house,
    // its lamp posts back to paving. Its entry stays, so the plot is its own again
    // when the mod comes back. A doorway someone stands in is left as paving.
    let changed = false;
    for (const e of lv.stalls || []) {
      if (!e.open || this.shopDef(e.id)) continue;
      for (const l of stallSpots(STALL_PLOTS[e.plot] || {}).lamps) {
        const k = (lv.stallLamps || []).findIndex((q) => q.x === l.x && q.y === l.y);
        if (k < 0) continue;
        lv.stallLamps.splice(k, 1);
        if (lv.tiles[idx(lv, l.x, l.y)] === T.LAMP) lv.tiles[idx(lv, l.x, l.y)] = T.PAVE;
        changed = true;
      }
      if (blocked(e.x, e.y) && lv.tiles[idx(lv, e.x, e.y)] === T.HOUSE) { lv.tiles[idx(lv, e.x, e.y)] = T.PAVE; changed = true; }
    }
    const want = this.townStalls();
    let added = 0;
    for (const st of want) {
      const had = (lv.stalls || []).find((e) => e.id === st.id);
      // Its mod back on: the door and the shop entry come back (the lamp posts below).
      if (had && had.open && !(lv.shops || []).some((sh) => sh.id === st.id)) {
        const t = lv.tiles[idx(lv, had.x, had.y)];
        if (t !== T.HOUSE && t !== T.PAVE && t !== T.SHOP) continue;
        lv.tiles[idx(lv, had.x, had.y)] = T.SHOP;
        (lv.shops ||= []).push({ id: st.id, x: had.x, y: had.y, rect: had.rect, stall: true });
        added++;
        continue;
      }
      if (had) continue;
      const e = placeStall(lv, st, blocked, want.map((x) => x.plot));
      if (!e) continue;
      added++;
      const i = idx(lv, e.x, e.y);
      if (lv.lit) lv.lit[i] = 1;
      if (lv.seen) lv.seen[i] = 1;
    }
    // An open stall with its door: any lamp post missing on clear paving comes
    // back (one blocked when its mod came back, or when the stall was stamped in).
    for (const e of lv.stalls || []) {
      if (!e.open || !this.shopDef(e.id) || !(lv.shops || []).some((sh) => sh.id === e.id)) continue;
      for (const l of stallSpots(STALL_PLOTS[e.plot] || {}).lamps) {
        if (lv.tiles[idx(lv, l.x, l.y)] !== T.PAVE || blocked(l.x, l.y) || (lv.stallLamps || []).some((q) => q.x === l.x && q.y === l.y)) continue;
        lv.tiles[idx(lv, l.x, l.y)] = T.LAMP;
        (lv.stallLamps ||= []).push({ x: l.x, y: l.y, district: e.district });
        changed = true;
      }
    }
    if (added || changed) { lv.version = (lv.version || 0) + 1; this._townLamps = null; }
    return added;
  },

  // ---------- once a trip ----------
  stallState() { return (this.s.stalls ||= { used: {} }); },
  stallUsed(id) { const u = this.s.stalls?.used?.[id]; return u != null && u === (this.s.town?.trips || 0); },
  markStall(id) { this.stallState().used[id] = this.s.town?.trips || 0; },

  // ---------- the Cellar Hatch: a chalked way ----------
  chalkPrice() { return CHALK.base + CHALK.perDepth * (this.s.stats?.deepest || 1); },
  // No way down left to chalk: the only new depth left is the Warden's hall,
  // which has no stairs down.
  chalkSpent() { return (this.s.stats?.deepest || 0) >= MAX_DEPTH - 1; },
  chalkCost() {
    if (this.s.depth !== 0 || this.s.chalk || this.stallUsed('stall_cellarways') || this.chalkSpent()) return null;
    return this.chalkPrice();
  },
  chalkNote() { return this.s.chalk ? 'chalked: your next new depth' : this.chalkSpent() ? STALL_TEXT.chalkNone : this.stallUsed('stall_cellarways') ? 'once a trip: done' : ''; },
  buyChalk() {
    this.s.chalk = true;
    this.markStall('stall_cellarways');
    return STALL_TEXT.chalkBought;
  },
  // 'levelStart' on a first arrival: the chalk shows the stairs down.
  chalkArrive(info) {
    const s = this.s, lv = this.level;
    if (!s.chalk || info?.revisit || !s.depth || !lv?.stairs) return false;
    const i = idx(lv, lv.stairs.x, lv.stairs.y);
    // Stairs already on your map (a Codex chapter you know): the chalk keeps for the next new depth.
    if (lv.seen[i]) return false;
    s.chalk = false;
    lv.seen[i] = 1; lv.version = (lv.version || 0) + 1;
    this.msg(STALL_TEXT.chalkFound, 'info');
    return true;
  },

  // ---------- trades ----------
  // Can `it` be handed over at this stall? Identified, not untried, not cursed,
  // not in use, not a relic or the stone, and of a kind the stall takes.
  stallGives(def, it) {
    const d = this.idef(it), t = def?.trade;
    if (!t || !d || !t.kinds.includes(d.kind) || d.relic || d.kind === 'quest' || d.clings) return false;
    if (!this.isKnown(it) || it.veiled || it.cursed || this.isEquipped(it)) return false;
    return valueOf(d) > 0;
  },
  // What they could give for `it`: item definitions, by the trade's rule.
  stallCandidates(def, it) {
    const t = def.trade, g = this.idef(it), depth = this.stockDepth();
    // A wand is worth its share of charge, as itemValue prices it: a spent wand
    // is no match for a staff, which fills itself again.
    const v = valueOf(g) * (g.kind === 'wand' ? 0.4 + 0.6 * Math.min(1, (it.charges || 0) / (g.charges?.[1] || 6)) : 1);
    // And a wand or staff you would take is worth it as it changes hands, with the
    // share of charge stallExtras gives it, so both sides are measured alike.
    const charged = (k) => k === 'wand' || k === 'staff';
    const worth = (d) => (charged(g.kind) && charged(d.kind) ? this.itemValue({ type: d.id, qty: 1, ench: 0, ...this.stallExtras(it, d.id) }) : valueOf(d));
    return this.reg.items.filter((d) => (t.same ? d.kind === g.kind : t.kinds.includes(d.kind))
      && d.id !== g.id && !d.relic && d.kind !== 'quest' && !d.clings && !d.noShelf && d.id !== 's_summon'
      && (d.freq > 0 || [].concat(d.shop || []).length > 0) // lenses are never found, only stocked (src/data/lenses.js)
      && (d.depth?.[0] ?? 1) <= depth
      && !!d.launcher === !!g.launcher // a bow for a bow, a blade for a blade
      && worth(d) >= STALL_TRADE.lo * v && worth(d) <= STALL_TRADE.hi * v);
  },
  // The extras of what you take for `it`: your plus, your share of charge.
  stallExtras(it, toId) {
    const g = this.idef(it), d = this.reg.item[toId], ex = {};
    if ((d.kind === 'weapon' || d.kind === 'armour') && (g.kind === 'weapon' || g.kind === 'armour')) { const e = Math.max(0, it.ench || 0); if (e) ex.ench = e; }
    const maxOf = (def, x) => (def.kind === 'wand' ? def.charges?.[1] || 6 : def.kind === 'staff' ? this.staffMax(x) : 0);
    if (d.kind === 'wand' || d.kind === 'staff') {
      const was = maxOf(g, it), now = maxOf(d, { type: toId });
      const share = was ? Math.max(0, Math.min(1, (it.charges || 0) / was)) : 1;
      // Never more share than you handed over, and a staff gives a wand no more charges than it held.
      ex.charges = Math.max(0, Math.min(now, Math.floor(share * now + 1e-9), d.kind === 'wand' && g.kind === 'staff' ? it.charges || 0 : Infinity));
    }
    return ex;
  },
  stallFee(it, toId) {
    const probe = { type: toId, qty: 1, ench: 0, ...this.stallExtras(it, toId) };
    return Math.max(STALL_TRADE.feeMin, Math.round(STALL_TRADE.feeRate * this.itemValue(probe)));
  },
  // The offer as it stands: [{ give (inv id), take (item id), fee }], at most
  // STALL_TRADE.offers, drawn on the stall's own stream for this trip.
  stallOffers(shopId) {
    const def = this.shopDef(shopId);
    if (!def?.trade || !this.s.town) return [];
    const rng = new Rng(hashSeed(`${this.s.seed}:stall:${shopId}:${this.s.town.trips || 0}`));
    const mine = this.player.inv.filter((it) => this.stallGives(def, it));
    // What you carry, in pack order, shuffled on the stream.
    const out = [];
    for (const it of rng.shuffle(mine.slice())) {
      if (out.length >= STALL_TRADE.offers) break;
      const pool = this.stallCandidates(def, it);
      const d = pool.length ? rng.weighted(pool, (x) => Math.max(1, x.freq || 0)) : null;
      if (d) out.push({ give: it.id, take: d.id, fee: this.stallFee(it, d.id) });
    }
    return out;
  },
  stallTradeCost(shopId) {
    if (this.s.depth !== 0 || this.stallUsed(shopId)) return null;
    const gold = this.player.gold || 0;
    return this.stallOffers(shopId).some((o) => o.fee <= gold) ? 0 : null;
  },
  // The note on the trade button says why it is shut: nothing to match, or the fees too high.
  stallTradeNote(shopId) {
    if (this.stallUsed(shopId) || this.s.depth !== 0) return STALL_TEXT.tradeNote(this.stallUsed(shopId));
    const offers = this.stallOffers(shopId);
    if (!offers.length) return STALL_TEXT.noteNone;
    const fee = Math.min(...offers.map((o) => o.fee));
    return fee > (this.player.gold || 0) ? STALL_TEXT.notePoor(fee) : STALL_TEXT.tradeNote(false);
  },
  // What the keeper says when the trade is pressed but shut (the shop sheet's refuse).
  stallTradeRefusal(shopId) {
    if (this.stallUsed(shopId)) return STALL_TEXT.used;
    const offers = this.stallOffers(shopId);
    return offers.length ? STALL_TEXT.poor(Math.min(...offers.map((o) => o.fee))) : STALL_TEXT.none;
  },
  // The service: open the choice. False (with a word why) when there is nothing to offer.
  offerStall(shopId) {
    const def = this.shopDef(shopId);
    if (!def) return false;
    if (this.stallUsed(shopId)) { this.msg(STALL_TEXT.used, 'dim'); return false; }
    const offers = this.stallOffers(shopId);
    if (!offers.length) { this.msg(STALL_TEXT.none, 'dim'); return false; }
    const options = offers.map((o) => {
      const it = this.player.inv.find((x) => x.id === o.give), d = this.reg.item[o.take];
      const take = { type: o.take, qty: 1, ench: 0, ...this.stallExtras(it, o.take) };
      return { id: `${o.give}:${o.take}`, give: o.give, take: o.take, fee: o.fee,
        name: STALL_TEXT.option(this.itemName({ ...it, qty: 1 }), this.itemName(take, true, true)),
        desc: STALL_TEXT.optionDesc(o.fee, d.desc || '') };
    });
    this.s.pendingChoice = { kind: 'stall', shop: shopId, title: STALL_TEXT.tradeTitle(def.name), text: STALL_TEXT.tradeText, leave: STALL_TEXT.tradeLeave, options };
    return true;
  },
  chooseStall(i) {
    const c = this.s.pendingChoice, o = c?.options?.[i];
    if (!c || c.kind !== 'stall' || !o) return false;
    this.s.pendingChoice = null;
    return this.stallTrade(c.shop, o.give, o.take);
  },
  // Hand over one of inv item `giveId` for a new `takeId`, paying the fee. True if done.
  stallTrade(shopId, giveId, takeId) {
    const s = this.s, p = this.player, def = this.shopDef(shopId);
    const at = this.shopAt(p.x, p.y);
    if (!def?.trade || s.depth !== 0 || s.over || !at || at.id !== shopId) return false;
    if (this.stallUsed(shopId)) { this.msg(STALL_TEXT.used, 'dim'); return false; }
    const it = p.inv.find((x) => x.id === giveId);
    if (!it || !this.stallGives(def, it)) { this.msg(STALL_TEXT.gone, 'dim'); return false; }
    // Only what the stall's own stream offered for it (a hand-made call cannot pick).
    if (!this.stallOffers(shopId).some((o) => o.give === giveId && o.take === takeId)) return false;
    const fee = this.stallFee(it, takeId);
    if ((p.gold || 0) < fee) { this.msg(STALL_TEXT.poor(fee), 'warn'); return false; }
    const label = this.aName({ ...it, qty: 1 });
    const extras = this.stallExtras(it, takeId);
    // Room in the pack: one of a stack handed over frees no slot.
    const d = this.reg.item[takeId], stacks = !!d.stack || ['potion', 'scroll', 'oil', 'ammo'].includes(d.kind);
    const frees = (it.qty || 1) <= 1;
    if (!frees && !(stacks && p.inv.some((x) => x.type === takeId)) && p.inv.length >= this.invMax()) { this.msg(STALL_TEXT.full, 'warn'); return false; }
    if ((it.qty || 1) > 1) it.qty--;
    else p.inv.splice(p.inv.indexOf(it), 1);
    const got = this.makeItem(takeId, extras);
    this.identify(takeId);
    this.addToInventory(got);
    p.gold -= fee;
    this.markStall(shopId);
    this.msg(STALL_TEXT.traded(label, this.aName(got), fee), 'loot');
    this.emit('stallTrade', { shop: shopId, gave: it.type, took: takeId, fee });
    return true;
  },
};

// Night card: several districts opened on one night read as one line.
export function foldStallLines(lines = []) {
  const one = /^Every lamp in (.+) has burned again\. Its people open a stall in Emberwell\.$/;
  const names = [];
  let at = -1;
  const out = [];
  for (const l of lines) {
    const m = typeof l === 'string' && l.match(one);
    if (!m) { out.push(l); continue; }
    if (at < 0) { at = out.length; out.push(l); }
    names.push(m[1]);
  }
  if (names.length > 1) out[at] = STALL_TEXT.opensMany(names);
  return out;
}
