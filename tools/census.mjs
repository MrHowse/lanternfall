// The content census (variety sweep, item 7): over a sim, how often each item is
// generated, found, bought, worn and used, which affixes turn up, which effects
// fire (counted by the fx they push), and how often a curse traps the bot.
//
//   node tools/sim.mjs 1000 --calling all --jobs 4 --census
//
// attachCensus(game) hooks one game before its run starts (playRun calls it when
// opts.census is set) and returns the census object the run carries home as
// r.census. It only counts: it wraps a few public Game methods and the game's
// event hook, and changes nothing the game or the bot decides, so a run plays
// the same with or without it (tools/test-census.mjs checks that).
// censusReport(results) prints the totals, with every item of the variety sweep
// (VARIETY_ITEMS) listed even when the bot never met it.

// Every item the variety sweep added, by kind (items 1-6; roadmap.md lists them
// with their names). tools/test-census.mjs checks that each one is in the game.
export const VARIETY_ITEMS = {
  weapon: ['brand', 'wickknife', 'pole', 'gaff', 'thurible', 'gloamsteel', 'icepick', 'dawnedge', 'kilnblade', 'bellmaul', 'latchling', 'spirebow'],
  ammo: ['glass_arrows'],
  armour: ['lampcoat', 'inkcloak', 'kilnapron', 'barbed', 'bellmail', 'mossback', 'glasscale', 'wardiron'],
  ring: ['ring_ember', 'ring_briar', 'ring_rime', 'ring_glint', 'ring_hunger', 'ring_felt', 'ring_sight', 'ring_verdigris', 'ring_drinker', 'ring_oath'],
  charm: ['token_ferry', 'talisman_soot', 'amulet_lastlight', 'amulet_lamplit', 'token_gloam', 'token_farthing', 'talisman_tinder', 'amulet_drowned'],
  lens: ['lens_lighthouse', 'lens_bullseye', 'lens_fisheye', 'lens_smoked', 'lens_burning', 'lens_cinder'],
  staff: ['st_wick', 'st_tide', 'st_snuff', 'st_rime', 'st_hood', 'st_beacon'],
  wand: ['w_oil', 'w_gall', 'w_fright', 'w_swap', 'w_beckon', 'w_siphon', 'w_quicken', 'w_knit'],
  scroll: ['s_absolve', 's_lampblack', 's_undertow', 's_hoarfrost', 's_kilnmark', 's_lullaby', 's_eye', 's_slip', 's_magpie', 's_wary', 's_toll', 's_grasp', 's_thirst', 's_dawn'],
  potion: ['p_mossmilk', 'p_quench', 'p_pitch', 'p_gall', 'p_bronze', 'p_kiln', 'p_canal', 'p_knowing', 'p_glow', 'p_soot'],
};
// After the sweep, item 2: what the census counts as each lens's own effect.
export const LENS_EFFECT = {
  lens_lighthouse: 'turns it lit you 2 further',
  lens_fisheye: 'things a flash caught beyond its unlensed reach',
  lens_smoked: 'things left reeling longer',
  lens_cinder: 'things a flash scorched',
  lens_burning: 'things a lance set alight',
  lens_bullseye: 'things a lance marked longer',
};
// The five rings that were charms before the sweep (item 1 made them rings).
export const OLD_RINGS = ['ring_regen', 'ring_light', 'ring_might', 'ring_ward', 'ring_shadow'];
export const VARIETY_IDS = Object.values(VARIETY_ITEMS).flat();

const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

export function emptyCensus() {
  return {
    gen: {}, stocked: {}, found: {}, bought: {}, worn: {}, used: {}, // item type -> count
    affixGen: {}, affixWorn: {}, // affix id -> count
    fx: {}, // fx type -> count (an effect firing)
    // After the sweep, item 2: each lens worn: { turns worn, flash, lance, effect }
    // (effect: what the lens itself did; LENS_EFFECT says what is counted).
    lens: {},
    shots: {}, // launcher type -> shots fired with it
    cursedGen: 0, cursedWorn: {}, // cursed pieces generated; cursed pieces put on (by type)
    stuckTurns: 0, // turns spent wearing something cursed
    diedCursed: 0, // died while wearing something cursed
  };
}

export function attachCensus(g) {
  const c = emptyCensus();
  const typeOf = (id) => g.player?.inv.find((x) => x.id === id)?.type;
  const seen = new Set(); // item instance ids counted as generated
  const stocked = new Set(); // shop goods counted as stocked
  const foundIds = new Set(); // picked up (once each: the bot drops and picks things up again)
  const genOne = (it) => {
    if (seen.has(it.id)) return;
    seen.add(it.id);
    bump(c.gen, it.type);
    if (it.affix) bump(c.affixGen, it.affix);
    if (it.cursed) c.cursedGen++;
  };
  const emit = g.emit;
  g.emit = function censusEmit(e, ...a) {
    // levelStart: count the floor before and after the hooks, which put more on
    // it (Bellwater's island caches, Rootward's sealed hollows, landmark, vault
    // and echo loot); genOne counts each item once (bot-2).
    if (e === 'levelStart' && !a[0]?.revisit) { for (const it of g.s.items) genOne(it); const r = emit.call(this, e, ...a); for (const it of g.s.items) genOne(it); return r; }
    else if (e === 'pickup' && a[0]) { genOne(a[0]); if (!foundIds.has(a[0].id) && !a[0].fromYou) { foundIds.add(a[0].id); bump(c.found, a[0].type); } }
    else if (e === 'buy' && a[0]) bump(c.bought, a[0].type);
    else if (e === 'enterTown') {
      for (const list of Object.values(g.s.town?.stock || {})) for (const it of list) if (!stocked.has(it.id)) { stocked.add(it.id); bump(c.stocked, it.type); }
    }
    else if (e === 'turn' && g.player) {
      if (g.wornItems().some((it) => it.cursed)) c.stuckTurns++;
      const ln = g.equipped('lens');
      if (ln) {
        const L = lensOf(ln.type);
        L.turns++;
        if (g.idef(ln).light > 0 && g.stats().lit) L.effect++; // the lighthouse lens: turns it lit you further
      }
    }
    else if ((e === 'flash' || e === 'lance') && g.equipped('lens')) lensOf(g.equipped('lens').type)[e]++;
    else if (e === 'death' && g.player && g.wornItems().some((it) => it.cursed)) c.diedCursed++;
    return emit.call(this, e, ...a);
  };
  const wornIds = new Set();
  const toggle = g.toggleEquip;
  g.toggleEquip = function censusToggle(id, ...rest) {
    const r = toggle.call(this, id, ...rest);
    const it = g.player.inv.find((x) => x.id === id);
    if (r && it && g.isEquipped(it) && !wornIds.has(id)) {
      wornIds.add(id);
      bump(c.worn, it.type);
      if (it.affix) bump(c.affixWorn, it.affix);
    }
    return r;
  };
  const wornNow = g.wornNow;
  g.wornNow = function censusWornNow(it, ...rest) {
    if (it?.cursed) bump(c.cursedWorn, it.type);
    return wornNow.call(this, it, ...rest);
  };
  for (const name of ['useItem', 'zapWand', 'throwItem']) {
    const fn = g[name];
    g[name] = function censusUse(id, ...rest) {
      const type = typeOf(id), wear = name === 'useItem' && g.player.inv.find((x) => x.id === id) && g.idef(g.player.inv.find((x) => x.id === id))?.kind;
      const r = fn.call(this, id, ...rest);
      // useItem on gear is toggleEquip, counted there.
      if (r && type && !(name === 'useItem' && ['weapon', 'armour', 'ring', 'charm', 'lens'].includes(wear))) bump(c.used, type);
      return r;
    };
  }
  // After the sweep, item 2: what each lens itself did (LENS_EFFECT), and every shot.
  const lensOf = (type) => (c.lens[type] ||= { turns: 0, flash: 0, lance: 0, effect: 0 });
  const lensFlash = g.lensFlash;
  if (lensFlash) g.lensFlash = function censusLensFlash(hit, ...rest) {
    const ln = g.equipped('lens'), st = g.stats();
    let n = 0;
    if (ln) {
      const live = (hit || []).filter((m) => m.hp > 0);
      if ((st.flashRadius || 0) > 0) { const p = g.player, r = g.flashRadius() - st.flashRadius; n += (hit || []).filter((m) => Math.hypot(m.x - p.x, m.y - p.y) > r + 0.5).length; }
      if ((st.flashDaze || 0) > 0) n += live.filter((m) => m.status.dazzled && !g.mdef(m).boss && !g.mdef(m).unique).length;
      if (g.wornAll?.('flashScorch').length) n += live.length;
    }
    const r = lensFlash.call(this, hit, ...rest);
    if (ln) lensOf(ln.type).effect += n;
    return r;
  };
  const lensLance = g.lensLance;
  if (lensLance) g.lensLance = function censusLensLance(z, marked, ...rest) {
    const ln = g.equipped('lens');
    const r = lensLance.call(this, z, marked, ...rest);
    if (ln && g.wornWith?.('lanceBurn')) lensOf(ln.type).effect += r || 0;
    else if (ln && (g.stats().lanceMark || 0) > 0) lensOf(ln.type).effect += (marked || []).length;
    return r;
  };
  const fireAt = g.fireAt;
  if (fireAt) g.fireAt = function censusFireAt(...a) {
    const w = g.launcher?.(), ammo = w && g.ammoFor(w)[0];
    const r = fireAt.apply(this, a);
    if (r && w) { bump(c.shots, w.type); bump(c.used, w.type); if (ammo) bump(c.used, ammo.type); }
    return r;
  };
  const push = g.fx.push;
  g.fx.push = function censusFx(...a) { for (const f of a) if (f?.t) bump(c.fx, f.t); return push.apply(this, a); };
  return c;
}

// Sum the census of many runs. runsWith[type]: runs in which the item was generated at least once.
export function sumCensus(results) {
  const T = emptyCensus();
  T.runsGen = {}; T.runsTrapped = 0; T.runs = 0;
  for (const r of results) {
    const c = r.census;
    if (!c) continue;
    T.runs++;
    for (const k of ['gen', 'stocked', 'found', 'bought', 'worn', 'used', 'affixGen', 'affixWorn', 'fx', 'cursedWorn', 'shots']) for (const [id, n] of Object.entries(c[k] || {})) bump(T[k], id, n);
    for (const [id, L] of Object.entries(c.lens || {})) { const t = (T.lens[id] ||= { turns: 0, flash: 0, lance: 0, effect: 0, runs: 0 }); t.runs++; for (const k of ['turns', 'flash', 'lance', 'effect']) t[k] += L[k] || 0; }
    for (const id of Object.keys(c.gen || {})) bump(T.runsGen, id);
    T.cursedGen += c.cursedGen || 0;
    T.stuckTurns += c.stuckTurns || 0;
    T.diedCursed += c.diedCursed || 0;
    if (Object.keys(c.cursedWorn || {}).length) T.runsTrapped++;
  }
  return T;
}

// Items of the sweep that were never generated, never found and never bought.
export function neverSeen(T, ids = VARIETY_IDS) {
  return ids.filter((id) => !T.gen[id] && !T.found[id] && !T.bought[id]);
}

export function censusReport(results, reg = null) {
  const T = sumCensus(results);
  if (!T.runs) return 'Census: no census data (run with --census).';
  const out = [`Census over ${T.runs} runs (gen = on the floor of a level the bot entered, or picked up; runs = runs it was generated in; stocked = on a shop shelf when the bot came home; found = picked up; bought; worn = pieces put on; used = drunk, read, zapped or thrown):`];
  const row = (id) => `  ${id.padEnd(18)} gen ${String(T.gen[id] || 0).padStart(5)}  runs ${String(T.runsGen[id] || 0).padStart(4)}  stocked ${String(T.stocked[id] || 0).padStart(4)}  found ${String(T.found[id] || 0).padStart(5)}  bought ${String(T.bought[id] || 0).padStart(4)}  worn ${String(T.worn[id] || 0).padStart(4)}  used ${String(T.used[id] || 0).padStart(5)}${T.cursedWorn[id] ? `  cursed-worn ${T.cursedWorn[id]}` : ''}`;
  for (const [kind, ids] of Object.entries(VARIETY_ITEMS)) { out.push(` ${kind}:`); for (const id of ids) out.push(row(id)); }
  out.push(' rings from before the sweep:');
  for (const id of OLD_RINGS) out.push(row(id));
  const affixes = [...new Set([...Object.keys(T.affixGen), ...(reg?.affixes || []).map((a) => a.id)])].sort();
  out.push(' affixes (gen/worn): ' + affixes.map((a) => `${a} ${T.affixGen[a] || 0}/${T.affixWorn[a] || 0}`).join(', '));
  out.push(` curses: ${T.cursedGen} cursed pieces generated; ${Object.values(T.cursedWorn).reduce((a, b) => a + b, 0)} put on in ${T.runsTrapped} runs (${Object.entries(T.cursedWorn).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || '-'}); ${T.stuckTurns} turns spent wearing a curse (${(T.stuckTurns / T.runs).toFixed(1)} a run); ${T.diedCursed} deaths while wearing one`);
  out.push(' lenses worn (runs, turns worn, flashes and lances through it, and what the lens itself did: ' + Object.entries(LENS_EFFECT).map(([k, v]) => `${k.replace('lens_', '')} ${v}`).join('; ') + '):');
  for (const [id, L] of Object.entries(T.lens).sort((a, b) => b[1].turns - a[1].turns)) out.push(`  ${id.padEnd(18)} runs ${String(L.runs).padStart(4)}  turns ${String(L.turns).padStart(7)}  flashes ${String(L.flash).padStart(4)}  lances ${String(L.lance).padStart(4)}  effect ${String(L.effect).padStart(6)}`);
  out.push(' shots (launcher: shots fired): ' + (Object.entries(T.shots).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || '-'));
  out.push(' effects fired (fx, a run): ' + Object.entries(T.fx).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / T.runs).toFixed(2)}`).join(', '));
  // Everything bought, not only the sweep's items: the bot spends most of its
  // gold on oil and healing, so the table above can read bought 0 throughout.
  // The total here is the census's own count of 'buy' events, and matches the
  // bot's bought= note (tools/test-census.mjs checks that).
  const bought = Object.entries(T.bought).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  out.push(` bought (every item, ${bought.reduce((a, [, n]) => a + n, 0)} in all): ${bought.map(([k, v]) => `${k} ${v}`).join(', ') || '-'}`);
  const never = neverSeen(T);
  out.push(` never seen (not generated, found or bought): ${never.length ? never.join(', ') : 'none'}`);
  return out.join('\n');
}
