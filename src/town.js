// Emberwell and the trip up and down: the engine side of the town, its shops,
// your stash, the scroll of recall and levels that stay as you left them.
// These methods are mixed into Game.prototype (see the bottom of game.js), so
// inside them `this` is the game. The shops themselves are data in
// src/data/shops.js; see MODDING.md, "Town and shops".
//
// Run state (plain JSON, saved with the run):
//   s.player.gold          gold you can spend (s.stats.gold still counts all gold found, for the score)
//   s.levels[depth]        levels you are not on: { level (packed), monsters, items, wanderers, left }
//   s.town                 { stock: { shopId: [item] }, stash: [item], trips }
//   s.shop                 id of the shop whose door you stand in (the UI shows it), or null
//   s.recall               turns until a scroll of recall pulls you away, or null
import { T } from './tiles.js';
import { generateTown, randomFloor, tileAt, packLevel, unpackLevel, TOWN_PLOTS } from './mapgen.js';
import { dist } from './fov.js';
import { TOWN_NAME, STASH_MAX } from './data/shops.js';
import { WANDER_MAX } from './game.js';
import { REVISIT_OLD } from './data/revisit.js';

const STACKS = ['potion', 'scroll', 'oil', 'ammo'];
const stacks = (d) => !!d?.stack || STACKS.includes(d?.kind);
// What a shop pays for something you haven't identified: one price per kind, so
// prices can't be used to tell potions apart.
const UNKNOWN_SELL = { potion: 6, scroll: 8, wand: 25 };
// Average of a dice string ('2d6+1' -> 8).
const avg = (d) => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(d || ''); return m ? (Number(m[1]) * (Number(m[2]) + 1)) / 2 + Number(m[3] || 0) : 0; };

// Worth of an item definition with no `value` field (mod items, mostly).
export function defaultValue(d) {
  const deep = 1 + ((d.depth?.[0] ?? 1) - 1) / 8;
  let v = { weapon: avg(d.dmg) * 18 + (d.acc || 0), armour: (d.ac || 0) * 42 + (d.dodge || 0), ring: 200, charm: 200, lens: 200, potion: 40, scroll: 50, wand: 150, staff: 300, oil: 12, tool: 250 }[d.kind] ?? 20;
  if (d.relic) v = Math.max(v, 600);
  return Math.max(1, Math.round(v * deep));
}

export const townMethods = {
  // ---------- prices ----------
  // The worth of one of `it` in gold: its definition's value, raised by a plus
  // (and lowered by a minus), and for wands, by the charges left.
  itemValue(it) {
    const d = this.idef(it);
    if (!d || d.kind === 'gold' || d.kind === 'quest') return 0;
    let v = d.value ?? defaultValue(d);
    // Untried gear is priced as it looks (src/curses.js): its plus and affix are hidden.
    if (it.veiled) return Math.max(1, Math.round(v));
    const e = it.ench || 0;
    const af = this.affixDef?.(it);
    if (af) v *= af.value ?? 1;
    if (e > 0) v = v * (1 + 0.3 * e) + 40 * e;
    else if (e < 0) v *= 0.5;
    if (d.kind === 'wand') v *= 0.4 + 0.6 * Math.min(1, (it.charges || 0) / (d.charges?.[1] || 6));
    return Math.max(1, Math.round(v));
  },
  shopDef(id) { return this.reg.shop?.[id] || null; },
  // What a shop charges you for one of `it`.
  buyPrice(it, shopId) {
    const shop = this.shopDef(shopId);
    // Something you sold them unidentified: they price it by kind, as they paid for it.
    if (!this.shelfKnown(it)) return (UNKNOWN_SELL[this.idef(it)?.kind] ?? 5) * 3;
    return Math.max(1, Math.round(this.itemValue(it) * (shop?.markup ?? 1)));
  },
  // Is a shop's shelf item shown by its true name? The shop's own goods are
  // labelled; something you sold them unidentified stays a mystery until you
  // learn what it is (otherwise selling one would name it for free).
  shelfKnown(it) { return !it.fromYou || this.isKnown(it); },
  // Will this shop take `it` off your hands?
  shopBuys(shopId, it) {
    const shop = this.shopDef(shopId), d = this.idef(it);
    if (!shop || shop.stash || !d || d.kind === 'gold' || d.kind === 'quest') return false;
    if (this.isStuck?.(it)) return false; // cursed and worn: it will not come off to be sold
    if (shop.buysAll) return true;
    // Something unidentified is judged by its kind alone, so which unknowns a
    // shop will take can't give away what they are.
    if (!this.isKnown(it)) return this.reg.items.some((x) => x.kind === d.kind && !x.relic && shop.sells(x));
    return !!shop.sells(d);
  },
  // What a shop pays you for one of `it` (0 if it won't buy it).
  sellPrice(it, shopId) {
    if (!this.shopBuys(shopId, it)) return 0;
    const d = this.idef(it);
    if (!this.isKnown(it)) return UNKNOWN_SELL[d.kind] ?? 5;
    return Math.max(1, Math.floor(this.itemValue(it) * (this.shopDef(shopId).buyRate ?? 0.4) * (this.ask?.('sellPrice', 1, it, shopId) ?? 1)));
  },
  // Unidentified potion, scroll and wand kinds in your pack.
  unknownKinds() {
    const out = [];
    for (const it of this.player.inv) if (!this.isKnown(it) && !out.includes(it.type)) out.push(it.type);
    return out;
  },

  // ---------- the town ----------
  makeTown() {
    const shops = this.reg.shops || [];
    // Long game III: the district stalls the Chronicle has opened (src/stalls.js).
    // Placed without dice, after the town's own draws: with none, the town is as it was.
    const lv = generateTown(this.rng, shops, this.townStalls?.() || []);
    if (!this.s.town) this.initTown();
    return lv;
  },
  initTown() {
    this.s.town = { stock: {}, stash: [], trips: 0 };
    for (const shop of this.reg.shops || []) { if (shop.stall) continue; this.s.town.stock[shop.id] = []; this.restockShop(shop, true); } // a district stall keeps no shelf (src/stalls.js)
  },
  // The depth whose goods the shops carry: a little deeper than you have been.
  stockDepth() { return Math.min(14, Math.max(2, this.s.stats.deepest + 1)); },
  // Top up the shop's standing items, retire some of the rest, fill the shelves again.
  restockShop(shop, fresh = false) {
    const stock = (this.s.town.stock[shop.id] ||= []);
    const always = [...(shop.always || []), ...this.reg.items.filter((d) => [].concat(d.shop || []).includes(shop.id)).map((d) => ({ id: d.id, qty: d.shopQty || 1 }))];
    const standing = new Set(always.map((a) => a.id));
    if (!fresh) for (let i = stock.length - 1; i >= 0; i--) if (!standing.has(stock[i].type) && this.rng.chance(0.35)) stock.splice(i, 1);
    for (const a of always) {
      if (!this.reg.item[a.id]) continue;
      const d = this.reg.item[a.id];
      if (stacks(d)) {
        // Only the shop's own stack is topped up, never one you sold it unidentified.
        const have = stock.find((it) => it.type === a.id && !it.fromYou);
        if (have) have.qty = Math.max(have.qty, a.qty);
        // (A stacking item's extras are only its count, which a.qty sets, so it rolls nothing.)
        else stock.push(this.makeItem(a.id, { ...(d.stack ? {} : this.shopExtras(d)), qty: a.qty }));
      } else {
        // Gear is shelved one piece at a time, each rolled fresh: topping up the
        // first one found would copy a piece you sold (its plus and all).
        let n = stock.reduce((k, it) => k + (it.type === a.id ? it.qty || 1 : 0), 0);
        for (; n < a.qty; n++) stock.push(this.makeItem(a.id, this.shopExtras(d)));
      }
    }
    const depth = this.stockDepth();
    const pool = this.reg.items.filter((d) => d.freq > 0 && !d.relic && d.kind !== 'gold' && d.kind !== 'quest' && shop.sells(d) && (!shop.pool || shop.pool(d)) && d.depth[0] <= depth);
    const random = () => stock.filter((it) => !standing.has(it.type)).length;
    for (let k = 0; k < 40 && random() < (shop.stock || 0); k++) {
      const d = this.rng.weighted(pool, (x) => x.freq);
      if (!d) break;
      const same = stock.find((x) => x.type === d.id);
      // Only the shop's own stack grows: one you sold it unidentified stays yours, unlabelled.
      const own = stacks(d) && stock.find((x) => x.type === d.id && !x.fromYou);
      if (own) { own.qty++; continue; }
      if (same && k < 30) continue; // a varied shelf: one of each, mostly
      stock.push(this.makeItem(d.id, this.shopExtras(d, depth)));
    }
  },
  // Random extras for shop goods: never tarnished, never untried or cursed, and
  // never with a bad affix (src/data/affixes.js).
  shopExtras(d, depth = this.stockDepth()) {
    const ex = this.rollItemExtras(d, depth);
    if (ex.ench < 0) delete ex.ench;
    delete ex.veiled; delete ex.cursed;
    if (ex.affix && this.reg.affix?.[ex.affix]?.tone === 'bad') delete ex.affix;
    return ex;
  },
  restockTown() {
    const t = this.s.town;
    t.trips = (t.trips || 0) + 1;
    for (const shop of this.reg.shops || []) if (!shop.stall) this.restockShop(shop);
  },
  // A town kept from before a shop existed (an older save, or a mod added since)
  // has no door for it. Give it one on its plot, or failing that on any plot with
  // no shop yet, by turning the middle of the building's front into a doorway.
  // Uses no randomness, so loading a save never shifts the dungeon.
  fitShops(lv) {
    if (!lv || !lv.shops) return 0;
    let added = 0;
    // A door whose shop is gone (a mod removed since) frees its plot: its doorway
    // stays for a missing shop to take, or turns back into a house below.
    const orphans = lv.shops.filter((sh) => !this.shopDef(sh.id));
    if (orphans.length) lv.shops = lv.shops.filter((sh) => this.shopDef(sh.id));
    const used = (pl) => lv.shops.some((sh) => sh.rect && sh.rect.x === pl.x && sh.rect.y === pl.y);
    for (const shop of this.reg.shops || []) {
      if (shop.stall) continue; // a district stall stands in the street (fitStalls), not on a plot
      if (lv.shops.some((sh) => sh.id === shop.id)) continue;
      if (this.s.town) (this.s.town.stock ||= {})[shop.id] ||= []; // filled at the next restock
      const plots = [TOWN_PLOTS[shop.plot], ...TOWN_PLOTS].filter((pl) => pl && !used(pl));
      let placed = false;
      for (const pl of plots) {
        const door = { x: pl.x + 4, y: pl.top ? pl.y + 5 : pl.y };
        // A plain building, or a doorway whose shop is gone.
        const t = tileAt(lv, door.x, door.y);
        if (t !== T.HOUSE && t !== T.SHOP) continue;
        lv.tiles[door.y * lv.w + door.x] = T.SHOP;
        lv.shops.push({ id: shop.id, x: door.x, y: door.y, rect: { x: pl.x, y: pl.y, w: 9, h: 6 } });
        added++;
        placed = true;
        break;
      }
      // No plot left: a shop that yields (the Drowned Archive) hands over its door.
      if (!placed && !shop.yields) {
        const y = lv.shops.find((sh) => this.reg.shops.find((d) => d.id === sh.id)?.yields);
        if (y) { y.id = shop.id; added++; }
      }
    }
    for (const o of orphans) if (!lv.shops.some((sh) => sh.x === o.x && sh.y === o.y)) lv.tiles[o.y * lv.w + o.x] = T.HOUSE;
    return added;
  },
  shopStock(shopId) { return this.s.town?.stock?.[shopId] || []; },
  stash() { return this.s.town?.stash || []; },
  // A few harmless townsfolk wander the square.
  populateTown() {
    const folk = this.reg.monsters.filter((d) => d.townsfolk);
    if (!folk.length) return;
    for (let k = this.rng.int(3, 5); k > 0; k--) {
      const d = this.rng.pick(folk);
      const at = this.paveSpot();
      if (at) this.spawn(d.id, at.x, at.y, {});
    }
  },
  paveSpot() {
    const lv = this.level, p = this.player;
    for (let k = 0; k < 400; k++) {
      const x = this.rng.int(1, lv.w - 2), y = this.rng.int(1, lv.h - 2);
      if (tileAt(lv, x, y) === T.PAVE && !this.monsterAt(x, y) && !(p.x === x && p.y === y) && dist(x, y, lv.start.x, lv.start.y) > 2) return { x, y };
    }
    return null;
  },

  // ---------- shops ----------
  shopAt(x, y) { return (this.level.shops || []).find((s) => s.x === x && s.y === y) || null; },
  // Walk in: s.shop is set and the UI opens the shop. Uses no turn.
  openShop(x, y) {
    const at = this.shopAt(x, y), shop = at && this.shopDef(at.id);
    if (!shop) return false;
    this.s.shop = shop.id;
    this.msg(shop.stash ? 'You let yourself in.' : shop.enter || `You step into ${shop.name}.`, 'info');
    this.interrupt = 'shop';
    return true;
  },
  leaveShop() { if (!this.s.shop) return false; this.s.shop = null; return true; },
  // Are we standing in this shop's doorway?
  inShop(shopId) {
    if (this.s.shop !== shopId || this.s.over) return false;
    const at = this.shopAt(this.player.x, this.player.y);
    return !!at && at.id === shopId;
  },

  // How many of `it` one purchase buys: ammunition comes in bundles of up to 10.
  buyLot(it) { return this.idef(it)?.kind === 'ammo' ? Math.max(1, Math.min(it.qty, 10)) : 1; },
  // Buy one of the stock item `stockId` (a bundle, for ammunition). Returns true if bought.
  buy(shopId, stockId) {
    if (!this.inShop(shopId)) return false;
    const stock = this.shopStock(shopId), it = stock.find((x) => x.id === stockId);
    if (!it) return false;
    const n = this.buyLot(it);
    const p = this.player, price = this.buyPrice(it, shopId) * n;
    if ((p.gold || 0) < price) { this.msg(`You can't afford that (${price} gold).`, 'warn'); return false; }
    // Split the lot off as sell() does, so it keeps everything you paid for (an affix too).
    const labelled = this.shelfKnown(it);
    const one = it.qty > n ? { ...it, id: this.s.nextId++, qty: n } : it;
    if (!this.addToInventory(one)) { this.msg('Your pack is full.', 'warn'); if (one !== it) this.s.nextId--; return false; }
    if (one === it) stock.splice(stock.indexOf(it), 1); else it.qty -= n;
    p.gold -= price;
    delete one.fromYou;
    // The shop's own goods are labelled; buying back something you sold it
    // unidentified does not name it (shelfKnown).
    if (labelled) this.identify(one.type);
    this.msg(`You buy ${this.aName({ ...one, qty: n })} for ${price} gold.`, 'loot');
    this.emit('buy', one, price, shopId);
    return true;
  },

  // Sell one of the pack item `invId`. It goes onto the shop's shelves.
  sell(shopId, invId) {
    if (!this.inShop(shopId)) return false;
    const p = this.player, it = p.inv.find((x) => x.id === invId);
    if (!it || !this.shopBuys(shopId, it)) return false;
    const price = this.sellPrice(it, shopId);
    let one = it;
    if (it.qty > 1) { one = { ...it, id: this.s.nextId++, qty: 1 }; it.qty--; }
    else {
      for (const k of Object.keys(p.equip)) if (p.equip[k] === it.id) p.equip[k] = null;
      p.inv.splice(p.inv.indexOf(it), 1);
    }
    const stock = this.shopStock(shopId);
    // Gear you sell is looked over before it goes on the shelf (shelfClean), so
    // shop goods are never untried or cursed. A jewel that clings (the drowned
    // oath ring) is melted down instead: the shelf never shows one.
    const label = this.aName({ ...one, qty: 1 }); // as you knew it, before the shop looks it over
    if (this.idef(one).clings) { this.payForSale(one, price, shopId, label); return true; }
    this.shelfClean(one);
    if (!this.isKnown(one)) one.fromYou = true;
    const same = stacks(this.idef(one)) && stock.find((x) => x.type === one.type && !!x.fromYou === !!one.fromYou);
    if (same) same.qty++; else stock.push(one);
    this.payForSale(one, price, shopId, label);
    return true;
  },
  payForSale(one, price, shopId, label) {
    const p = this.player;
    p.gold = (p.gold || 0) + price;
    this.msg(`You sell ${label} for ${price} gold.`, 'loot');
    this.emit('sell', one, price, shopId);
  },
  // Gear a shop takes from you is set right before it is shelved, by the same
  // rule as its own goods (shopExtras): no longer untried, the curse lifted, a
  // minus beaten out and a bad affix ground off. The shop pays what it looked
  // like (itemValue), so selling untried gear is a gamble for the shopkeeper.
  shelfClean(it) {
    delete it.veiled; delete it.cursed;
    if ((it.ench || 0) < 0) delete it.ench;
    if (it.affix && this.reg.affix?.[it.affix]?.tone === 'bad') delete it.affix;
    return it;
  },

  // Pay for a shop's service. Returns true if done.
  service(shopId, serviceId) {
    if (!this.inShop(shopId)) return false;
    const svc = (this.shopDef(shopId).services || []).find((x) => x.id === serviceId);
    const cost = svc && svc.cost(this);
    if (cost == null) return false;
    const p = this.player;
    if ((p.gold || 0) < cost) { this.msg(`You can't afford that (${cost} gold).`, 'warn'); return false; }
    p.gold -= cost;
    const text = svc.apply(this);
    if (text) this.msg(text, 'good');
    this.emit('service', svc, cost, shopId);
    this.afterMove();
    return true;
  },

  // ---------- your stash at home ----------
  // Is there room in the chest for `it`? A full chest still takes more of
  // something that stacks onto what it holds.
  stashFits(it) {
    const st = this.stash();
    return st.length < STASH_MAX || (stacks(this.idef(it)) && st.some((x) => x.type === it.type));
  },
  stashPut(invId) {
    const home = (this.reg.shops || []).find((s) => s.stash);
    if (!home || !this.inShop(home.id)) return false;
    const p = this.player, it = p.inv.find((x) => x.id === invId), st = this.s.town.stash;
    if (!it) return false;
    if (this.isStuck?.(it)) return this.refuseStuck(it);
    if (!this.stashFits(it)) { this.msg('Your chest is full.', 'warn'); return false; }
    for (const k of Object.keys(p.equip)) if (p.equip[k] === it.id) p.equip[k] = null;
    p.inv.splice(p.inv.indexOf(it), 1);
    this.stashAdd(it);
    return true;
  },
  // Into the chest, onto a pile of the same thing if it stacks (also the Well-shaft's bucket, src/landmarks.js).
  stashAdd(it) {
    const st = (this.s.town ||= { stock: {}, stash: [], trips: 0 }).stash;
    const same = stacks(this.idef(it)) && st.find((x) => x.type === it.type);
    if (same) same.qty += it.qty; else st.push(it);
  },
  stashTake(stashId) {
    const home = (this.reg.shops || []).find((s) => s.stash);
    if (!home || !this.inShop(home.id)) return false;
    const st = this.s.town.stash, it = st.find((x) => x.id === stashId);
    if (!it) return false;
    if (!this.addToInventory(it)) { this.msg('Your pack is full.', 'warn'); return false; }
    st.splice(st.indexOf(it), 1);
    return true;
  },

  // ---------- the scroll of recall ----------
  // Returns undefined (the scroll is used up) after starting or cancelling.
  startRecall() {
    const s = this.s;
    if (s.recall) { s.recall = null; this.msg('The humming stops. You stay where you are.', 'magic'); return; }
    s.recall = this.rng.int(15, 25);
    this.msg(s.depth === 0 ? 'The air hums. Soon the scroll will pull you down into the dark.' : 'The air around you begins to hum. Soon the scroll will pull you home.', 'magic');
  },
  tickRecall() {
    const s = this.s;
    if (!s.recall || s.over) return;
    if (--s.recall > 0) return;
    s.recall = null;
    this.interrupt = 'recall';
    if (s.depth > 0) this.enterLevel(0, { arrive: 'recall' });
    else this.enterLevel(Math.max(1, Math.min(s.stats.deepest, 15)), { arrive: 'recall' });
  },

  // ---------- levels that stay as you left them ----------
  // Put the current level away in s.levels (packed small).
  keepLevel() {
    const s = this.s;
    (s.levels ||= {})[s.depth] = {
      level: packLevel(s.level), monsters: s.monsters.filter((m) => m.hp > 0), items: s.items, wanderers: s.wanderers || 0, left: s.turn,
      // How many creatures it held the first time you left it: newcomers are capped from this.
      pop: s.levelPop ?? this.hostileCount(),
    };
  },
  // Bring back a kept level. Monsters have forgotten you; a few new wanderers
  // have moved in, more the longer you were away.
  restoreLevel(kept) {
    const s = this.s;
    s.level = unpackLevel(kept.level);
    if (s.depth === 0) this.fitShops(s.level);
    s.monsters = kept.monsters; s.items = kept.items; s.wanderers = kept.wanderers || 0;
    if (s.depth === 0) this.fitStalls?.(s.level); // after the monsters: never on a townsperson
    // (Older saves have no pop: count what is there now.)
    s.levelPop = kept.pop ?? this.hostileCount();
    for (const m of s.monsters) { m.hunting = false; m.target = null; m.lost = 0; }
  },
  hostileCount() { return this.s.monsters.filter((m) => m.hp > 0 && !this.mdef(m)?.townsfolk && !m.peaceful).length; }, // not the Remnants at peace (src/remnants.js)
  // After the player has been placed on a revisited level. The restock
  // (src/revisit.js) fills it up again, asleep and in the level's own mix; under
  // game.noRevisit (the sim's --no-revisit) and on the Dawn Road it is as before:
  // a few awake newcomers, one for every 220 turns away, at most 3.
  moveIn(away) {
    if (!this.noRevisit && !this.onDawnRoad?.() && this.restock) return this.restock(away);
    const s = this.s, depth = s.depth, lv = this.level, p = this.player;
    if (depth <= 0 || depth >= 15 || away <= 0) return 0;
    // No more than WANDER_MAX over what the level held when you first left it.
    const room = Math.max(0, (s.levelPop ?? this.hostileCount()) + WANDER_MAX - this.hostileCount());
    const n = Math.min(REVISIT_OLD.cap, room, Math.floor(away / REVISIT_OLD.every + this.rng.float()));
    const pool = this.reg.monsters.filter((x) => x.freq > 0 && !x.mimic && !x.unique);
    let made = 0;
    for (let k = 0; k < n; k++) {
      const d = this.rng.weighted(pool, (x) => (depth >= x.depth[0] && depth <= x.depth[1] ? x.freq : 0));
      const at = d && randomFloor(lv, this.rng, (x, y) => this.walkableAt(x, y, { type: d.id }) && dist(x, y, p.x, p.y) >= 10 && !this.monsterAt(x, y) && !this.trapAt(x, y));
      if (at) { this.spawn(d.id, at.x, at.y, {}); made++; }
    }
    return made;
  },
};
