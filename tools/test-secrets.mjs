#!/usr/bin/env node
// Tests for district secrets (src/secrets.js, src/data/secrets.js,
// src/packs/secrets.js, the Lore tab's progress in src/ui-lore.js).
// Run with: node tools/test-secrets.mjs
import assert from 'node:assert/strict';
import { Game, SAVE_VERSION } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx, distanceMap } from '../src/mapgen.js';
import { emptyChronicle, advanceChronicle } from '../src/chronicle.js';
import { SECRET, SECRET_HOMES, SECRET_UNHOMED, SECRET_VAULTS, SECRET_TEXT } from '../src/data/secrets.js';
import { SECRET_DISTRICTS, secretHome, secretProgress, secretOpenIn, secretDepth, secretDistrictName } from '../src/secrets.js';
import { DISTRICTS } from '../src/data/districts.js';
import { LANDMARKS, STANDARD } from '../src/data/landmarks.js';
import { UMBRAL_FROM, UMBRAL_TO } from '../src/data/umbral.js';
import { INK } from '../src/data/inkdark.js';
import { LAMP_DEPTHS } from '../src/data/lamps.js';
import { ECHO } from '../src/data/echoes.js';
import { HINTS } from '../src/data/hints.js';
import { WHATS_NEW_ID, whatsNewLines } from '../src/ui-whatsnew.js';
import { makeRegistry, BEHAVIOUR_FLAGS, playRun } from './sim.mjs';
import { veteranChronicle } from './chronicle-fixtures.mjs';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { installLoreUi } = await import('../src/ui-lore.js');
const { HELP_TABS, tabText } = await import('../src/ui-help.js');

const reg = makeRegistry();
let failed = 0, passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
}

const D = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));
const ALL = Object.values(SECRET_HOMES).flat();
// A Chronicle that knows these entries (from night 1).
const knowing = (ids = ALL, over = {}) => ({ ...emptyChronicle(), night: 3, lore: Object.fromEntries(ids.map((id) => [id, 1])), ...over });
// A run on `seed` that knows every homed entry, walked down to `depth` one level at a time.
function runTo(seed, depth, opts = {}) {
  const g = new Game(reg);
  if (opts.noSecrets) g.noSecrets = true;
  g.newRun(seed, opts.build || 'wanderer', { chronicle: opts.chronicle || knowing(), ...(opts.daily ? { daily: true } : {}), ...(opts.memories === false ? { memories: false } : {}), ...(opts.walk ? { walk: opts.walk } : {}) });
  for (let d = opts.from || 1; d <= depth; d++) g.enterLevel(d);
  return g;
}
// Walk a district's depths until its vault is dug; the game, or null.
function withVault(district, seed, opts = {}) {
  const d = D[district];
  const g = new Game(reg);
  if (opts.noRemnants) g.noRemnants = true; // the vault keeps clear of the Remnants' hold (placed first), so compare without it
  g.newRun(seed, 'wanderer', { chronicle: opts.chronicle || knowing() });
  for (let k = d.depths[0]; k <= d.depths[1]; k++) { g.enterLevel(k); if (g.secretVault()) return g; }
  return null;
}
// The vault's cells: its floor, its neck and its door.
const vaultCells = (r) => {
  const out = [[r.door.x, r.door.y], ...(r.neck || [])];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push([x, y]);
  return out;
};
const inVault = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

// ---------- the map ----------
test('the map: every homed entry is live, none twice, never the Hall, the rest are the unhomed seven', () => {
  const g = new Game(reg).newRun('sec-map');
  const live = new Set(g.loreLiveList().map((e) => e.id));
  assert.deepEqual(SECRET_DISTRICTS, DISTRICTS.filter((d) => d.id !== 'hall').map((d) => d.id));
  assert.ok(!SECRET_HOMES.hall, 'the Warden’s Hall has no secrets');
  assert.equal(new Set(ALL).size, ALL.length, 'no entry in two districts');
  for (const id of ALL) assert.ok(live.has(id), `${id} is live`);
  for (const id of SECRET_UNHOMED) assert.ok(live.has(id) && !ALL.includes(id), `${id} is live and unhomed`);
  assert.deepEqual([...live].filter((id) => !ALL.includes(id)).sort(), [...SECRET_UNHOMED].sort(), 'every other live entry is homed');
  assert.equal(ALL.length, 46);
  for (const d of SECRET_DISTRICTS) {
    assert.ok(SECRET_HOMES[d].length >= 6 && SECRET_HOMES[d].length <= 8, `${d}: ${SECRET_HOMES[d].length}`);
    assert.ok(Object.isFrozen(SECRET_HOMES[d]));
    for (const id of SECRET_HOMES[d]) assert.equal(secretHome(id), d);
  }
  assert.ok(Object.isFrozen(SECRET_HOMES));
  // Entries still to come, mods' entries and the unhomed belong nowhere.
  for (const id of ['tide', 'parley', 'warden-starved', 'votaries', 'a-mod-entry']) assert.equal(secretHome(id), null, id);
  // The item-gated shove and hook entries are not most of the Cellarways.
  assert.ok(SECRET_HOMES.cellarways.filter((id) => ['hooked', 'collided', 'slammed'].includes(id)).length <= 1);
});

test('the map: each entry is homed where it can really be learnt', () => {
  const span = (id) => reg.monster[id]?.depth || reg.item[id]?.depth;
  const over = (d, r) => !!r && D[d].depths[0] <= r[1] && D[d].depths[1] >= r[0];
  const anyOver = (d, ...rs) => rs.some((r) => over(d, r));
  // The districts with a landmark that lays this tile.
  const landmarkWith = (tile) => LANDMARKS.filter((l) => {
    const chars = Object.entries({ ...STANDARD, ...(l.legend || {}) }).filter(([, v]) => v === tile || v?.tile === tile).map(([c]) => c);
    return l.map.some((row) => chars.some((c) => row.includes(c)));
  }).map((l) => l.district);
  const lm = (id) => LANDMARKS.find((l) => l.id === id)?.district;
  const umbral = [UMBRAL_FROM, UMBRAL_TO];
  const where = {
    swimming: (d) => d === 'bellwater', bell: (d) => d === lm('drowned_belfry'),
    tallow: (d) => D[d].hazard === 'tallow', kiln: (d) => d === lm('great_kiln'),
    first_dawn: (d) => d === lm('first_dawn'), chandelier: (d) => landmarkWith('CHANDELIER_FLOOR').includes(d),
    'root-fire': (d) => d === 'rootward', regrowth: (d) => d === 'rootward',
    barrel: (d) => landmarkWith('BARREL').includes(d),
    umbral: (d) => over(d, umbral), unweave: (d) => over(d, umbral), 'shadow-stair': (d) => over(d, umbral),
    gloam: (d) => D[d].depths[1] >= UMBRAL_FROM, // found in umbral caches, used anywhere after
    fell: (d) => over(d, umbral) || d === 'wickworks' || landmarkWith('CHASM').includes(d),
    dropped: (d) => over(d, umbral) || d === 'wickworks' || landmarkWith('CHASM').includes(d),
    'ink-burnt': (d) => over(d, INK.depth), reliquaries: (d) => over(d, [4, 14]),
    'lamp-lit': (d) => over(d, LAMP_DEPTHS), 'first-light': (d) => over(d, LAMP_DEPTHS),
    staggered: (d) => anyOver(d, span('grisk'), span('hound'), span('ogre'), span('priest'), span('golem')),
    sidestep: (d) => anyOver(d, span('grisk'), span('hound'), span('ogre'), span('priest'), span('golem')),
    'at-bay': (d) => anyOver(d, span('hound'), span('ogre')),
    ferried: (d) => over(d, span('token_ferry')), relit: (d) => over(d, span('amulet_lastlight')),
    distracted: (d) => over(d, span('bat')), 'magpie-lantern': (d) => over(d, span('magpie')),
    'shy-wait': (d) => anyOver(d, span('snuffer'), span('shade'), span('hush')),
    forgot: (d) => over(d, span('p_canal')), swapped: (d) => over(d, span('w_swap')),
    wayside: (d) => over(d, [1, 14]), echo: (d) => over(d, ECHO.depth),
    conduction: (d) => d === 'bellwater' || D[d].conditions.includes('flooded'),
  };
  for (const [d, ids] of Object.entries(SECRET_HOMES)) for (const id of ids) {
    const ok = where[id] ? where[id](d) : true; // the rest can be learnt anywhere
    assert.ok(ok, `${id} cannot be learnt in ${d}`);
  }
});

test('the threshold: all but one of a district’s entries opens it; fewer, or tonight’s finds, do not', () => {
  assert.equal(SECRET.missing, 1);
  for (const d of SECRET_DISTRICTS) {
    const ids = SECRET_HOMES[d];
    assert.equal(secretOpenIn(d, Object.fromEntries(ids.slice(1).map((id) => [id, 2]))), true, `${d}: all but one`);
    assert.equal(secretOpenIn(d, Object.fromEntries(ids.slice(2).map((id) => [id, 2]))), false, `${d}: all but two`);
    assert.deepEqual(secretProgress(d, Object.fromEntries(ids.map((id) => [id, 1]))), { have: ids.length, n: ids.length, need: ids.length - 1, open: true });
  }
  // Entries from other districts or with no home do not help.
  const other = Object.fromEntries([...SECRET_HOMES.chandlers, ...SECRET_UNHOMED, 'tide'].map((id) => [id, 1]));
  assert.equal(secretOpenIn('cellarways', other), false);
  // Only the Chronicle counts: knowing them all tonight opens nothing this descent.
  const g = new Game(reg).newRun('sec-tonight', 'wanderer', { chronicle: emptyChronicle() });
  for (const id of SECRET_HOMES.cellarways) (g.s.loreFound ||= {})[id] = 1;
  assert.equal(g.secretOpen('cellarways'), false);
  g.enterLevel(1); g.enterLevel(2);
  assert.equal(g.secretVault(), null);
  assert.equal(g.s.secrets?.cellarways, undefined);
});

test('a closed district gets no vault on any of its depths', () => {
  const missingTwo = knowing(ALL.filter((id) => !SECRET_HOMES.chandlers.slice(0, 2).includes(id)));
  for (let k = 0; k < 6; k++) {
    const g = new Game(reg).newRun(`sec-closed-${k}`, 'wanderer', { chronicle: missingTwo });
    for (let d = 1; d <= 5; d++) { g.enterLevel(d); if (d >= 3) assert.equal(g.secretVault(), null, `depth ${d}`); }
    assert.equal(g.s.secrets?.chandlers, undefined);
    assert.equal(typeof g.s.secrets?.cellarways, 'number', 'the open Cellarways has its vault');
  }
});

test('never in today’s descent, a walked road or a descent with memories off, nor with noSecrets', () => {
  const dly = runTo('daily-2026-12-12', 2, { daily: true });
  assert.equal(dly.secretsOn(), false);
  for (let d = 1; d <= 2; d++) { dly.enterLevel(d); assert.equal(dly.secretVault(), null); }
  const mem = runTo('sec-mem', 2, { memories: false });
  assert.equal(mem.s.flame.off, true);
  assert.equal(mem.secretVault(), null);
  assert.equal(mem.s.secrets, undefined);
  // A walked road: a death on this seed, walked again.
  const dead = new Game(reg).newRun('sec-walk', 'wanderer', { chronicle: knowing() });
  dead.enterLevel(1);
  dead.flameDeath(null, 'melee'); dead.s.over = true;
  const { chron } = advanceChronicle(knowing(), dead.summary(), dead.s.chronOut);
  const walk = new Game(reg).newRun('sec-walk', 'wanderer', { chronicle: chron, walk: chron.line[0] });
  assert.ok(walk.s.walk && walk.s.flame.off, 'walking their road');
  walk.enterLevel(1); walk.enterLevel(2);
  assert.equal(walk.secretVault(), null);
  const off = runTo('sec-mem', 2, { noSecrets: true });
  assert.equal(off.s.secrets, undefined);
  // The same seed with memories on has one, on the depth picked by seed (or below).
  const on = runTo('sec-mem', 2);
  assert.equal(typeof on.s.secrets.cellarways, 'number');
  assert.ok(on.s.secrets.cellarways >= secretDepth('sec-mem', 'cellarways'));
});

// ---------- placing ----------
test('placing is on its own stream: the level, its monsters, its items and the game rng are the same outside the vault (on its level)', () => {
  let compared = 0;
  for (const [district, seed] of [['cellarways', 'sec-same-1'], ['chandlers', 'sec-same-2'], ['bellwater', 'sec-same-3'], ['wickworks', 'sec-same-4'], ['nave', 'sec-same-5'], ['rootward', 'sec-same-6']]) {
    const a = withVault(district, seed, { noRemnants: true });
    if (!a) continue;
    const r = a.secretVault(), depth = a.s.depth;
    const b = new Game(reg); b.noSecrets = true; b.noRemnants = true;
    b.newRun(seed, 'wanderer', { chronicle: knowing() });
    for (let d = D[district].depths[0]; d <= depth; d++) b.enterLevel(d);
    assert.equal(a.rng.s, b.rng.s, `${district}: the run's rng`);
    const skip = new Set(vaultCells(r).map(([x, y]) => idx(a.level, x, y)));
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) skip.add(idx(a.level, x, y)); // a raised vault's walls
    for (let i = 0; i < a.level.tiles.length; i++) if (!skip.has(i)) assert.equal(a.level.tiles[i], b.level.tiles[i], `${district}: tile ${i}`);
    const mons = (g) => g.s.monsters.filter((m) => !inVault(r, m.x, m.y)).map((m) => `${m.type}@${m.x},${m.y}:${m.asleep}:${m.energy}`).sort();
    const items = (g) => g.s.items.filter((it) => !inVault(r, it.x, it.y)).map((it) => { const c = { ...it }; delete c.id; return JSON.stringify(c); }).sort();
    assert.deepEqual(mons(a), mons(b), `${district}: monsters`);
    // Outside the vault, everything is as without it, but for the finds it
    // gathered in from elsewhere on the level.
    const ia = items(a), ib = items(b), left = ib.slice();
    for (const k of ia) { const j = left.indexOf(k); assert.ok(j >= 0, `${district}: ${k} is where it was`); left.splice(j, 1); }
    assert.equal(left.length, r.gathered, `${district}: only the gathered finds moved`);
    assert.deepEqual(a.level.start, b.level.start); assert.deepEqual(a.level.stairs, b.level.stairs);
    compared++;
  }
  assert.ok(compared >= 5, `${compared} districts compared`);
});

// The one thing a vault changes below it: a relic it holds is made, so a deeper
// treasure vault (src/data/rooms.js) rolls another relic on the same draw (no
// relic twice a run). Tiles, monsters, other items and the rng stay the same.
test('a vault relic: a deeper treasure vault rolls another relic in its place, and nothing else changes', () => {
  const seed = 'rl155', isRelic = (it) => !!reg.item[it.type]?.relic;
  const was = SECRET.relic; SECRET.relic = 1; // a relic in every vault from Bellwater down
  try {
  const a = new Game(reg); a.newRun(seed, 'wanderer', { chronicle: knowing() });
  const b = new Game(reg); b.noSecrets = true; b.newRun(seed, 'wanderer', { chronicle: knowing() });
  let held = null, differed = 0;
  for (let d = 1; d <= 14; d++) {
    a.enterLevel(d); b.enterLevel(d);
    assert.equal(a.rng.s, b.rng.s, `depth ${d}: the run's rng`);
    const r = a.secretVault();
    if (r) { const rel = a.s.items.find((it) => isRelic(it) && inVault(r, it.x, it.y)); if (rel) held = rel.type; continue; }
    if (!held) continue;
    assert.deepEqual([...a.level.tiles], [...b.level.tiles], `depth ${d}: tiles`);
    const key = (it) => { const c = { ...it }; delete c.id; if (isRelic(it)) c.type = 'relic'; return JSON.stringify(c); };
    // (Once every vault relic is made, a deeper treasure vault rolls none.)
    assert.deepEqual(a.s.items.filter((it) => !isRelic(it)).map(key).sort(), b.s.items.filter((it) => !isRelic(it)).map(key).sort(), `depth ${d}: the same items, but which relic`);
    const ra = a.s.items.filter(isRelic).map((it) => it.type).sort(), rb = b.s.items.filter(isRelic).map((it) => it.type).sort();
    assert.ok(!ra.includes(held), `depth ${d}: ${held} is not made twice`);
    if (ra.join() !== rb.join()) differed++;
  }
  assert.ok(held, `${seed}: a vault holds a relic`);
  assert.ok(differed >= 1, `${seed}: a deeper treasure vault rolled another relic`);
  } finally { SECRET.relic = was; }
});

test('every district, many seeds: one door, nothing cut off, the way down no shorter; the carve rate', () => {
  const rates = [];
  for (const district of SECRET_DISTRICTS) {
    let dug = 0, tried = 0;
    const ways = {};
    for (let k = 0; k < 14; k++) {
      const d = D[district];
      const g = new Game(reg);
      g.newRun(`sec-carve-${district}-${k}`, 'wanderer', { chronicle: knowing() });
      // The same levels without the vault, for the distances.
      const h = new Game(reg); h.noSecrets = true;
      h.newRun(`sec-carve-${district}-${k}`, 'wanderer', { chronicle: knowing() });
      let r = null;
      for (let dep = d.depths[0]; dep <= d.depths[1] && !r; dep++) { g.enterLevel(dep); h.enterLevel(dep); r = g.secretVault(); }
      tried++;
      if (!r) { assert.equal(g.s.secrets[district], 'none', `${district} ${k}: told it found no room`); continue; }
      dug++;
      ways[r.way] = (ways[r.way] || 0) + 1;
      assert.equal(g.s.secrets[district], g.s.depth);
      assert.ok(g.s.depth >= secretDepth(g.s.seed, district));
      const lv = g.level, cells = vaultCells(r), mine = new Set(cells.map(([x, y]) => idx(lv, x, y)));
      assert.equal(lv.tiles[idx(lv, r.door.x, r.door.y)], T.DOOR, 'a plain door');
      // One door: nothing walkable touches the vault's floor or neck from outside.
      for (const [x, y] of cells) {
        if (x === r.door.x && y === r.door.y) continue;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const j = idx(lv, x + dx, y + dy);
          if (!mine.has(j)) assert.ok(!TILE[lv.tiles[j]].walk, `${district} ${k}: a second way in at ${x + dx},${y + dy}`);
        }
      }
      // Nothing cut off; the vault reached through its door; the way down no shorter.
      const a = distanceMap(lv, lv.start.x, lv.start.y), b = distanceMap(h.level, lv.start.x, lv.start.y);
      for (let i = 0; i < a.length; i++) if (b[i] >= 0 && TILE[lv.tiles[i]].walk) assert.ok(a[i] >= 0, `${district} ${k}: cell ${i} cut off`);
      for (const [x, y] of cells) if (TILE[lv.tiles[idx(lv, x, y)]].walk) assert.ok(a[idx(lv, x, y)] >= 0, 'every cell of the vault is reached');
      assert.equal(a[idx(lv, lv.stairs.x, lv.stairs.y)], b[idx(lv, lv.stairs.x, lv.stairs.y)], 'the way down');
      assert.ok(!(lv.stairs.x === r.door.x && lv.stairs.y === r.door.y) && !inVault(r, lv.stairs.x, lv.stairs.y) && !inVault(r, lv.start.x, lv.start.y));
      assert.equal(lv.specials.filter((s) => s.id === 'secret_vault').length, 1);
    }
    rates.push(`${district} ${dug}/${tried} (${Object.entries(ways).map(([w, n]) => `${w} ${n}`).join(', ')})`);
    assert.ok(dug / tried >= 0.85, `${district}: ${dug} of ${tried} dug`);
  }
  console.log(`     carve rate: ${rates.join('; ')}`);
});

test('when no room fits, the next depth of the district tries; past its last depth, none', () => {
  const g = new Game(reg);
  g.newRun('sec-fallback', 'wanderer', { chronicle: knowing() });
  const pick = secretDepth('sec-fallback', 'bellwater');
  const dig = g.digSecretVault;
  let tries = [];
  g.digSecretVault = function (d) { tries.push(this.s.depth); return this.s.depth === pick ? null : dig.call(this, d); };
  for (let d = 1; d <= 8; d++) g.enterLevel(d);
  if (pick < 8) {
    assert.deepEqual(tries.filter((d) => d >= 6), [pick, pick + 1]);
    assert.equal(g.s.secrets.bellwater, pick + 1);
  }
  // Never any room: 'none' at the last depth, and no more tries.
  const h = new Game(reg);
  h.newRun('sec-fallback-2', 'wanderer', { chronicle: knowing() });
  tries = [];
  h.digSecretVault = function () { tries.push(this.s.depth); return null; };
  for (let d = 1; d <= 10; d++) h.enterLevel(d);
  assert.equal(h.s.secrets.bellwater, 'none');
  assert.equal(h.s.secrets.wickworks, 'none');
  assert.ok(tries.includes(8) && tries.includes(10));
  assert.ok(!tries.some((d) => d < secretDepth('sec-fallback-2', DISTRICTS.find((x) => x.depths[0] <= d && x.depths[1] >= d))), 'nothing above the picked depth');
});

test('guards from the district’s own monsters, inside, some asleep; loot inside, on top of the level’s', () => {
  for (const district of SECRET_DISTRICTS) {
    let g = null;
    for (let k = 0; k < 10 && !g; k++) g = withVault(district, `sec-stock-${district}-${k}`);
    assert.ok(g, district);
    const r = g.secretVault(), def = SECRET_VAULTS[district];
    for (const id of def.guards) assert.ok(D[district].ecology[id], `${district}: ${id} is one of its own`);
    const inside = g.s.monsters.filter((m) => m.hp > 0 && inVault(r, m.x, m.y));
    assert.equal(inside.length, r.guards, `${district}: the guards are inside`);
    assert.ok(r.guards >= 2 && r.guards <= 4, `${district}: ${r.guards} guards`);
    assert.ok(inside.every((m) => def.guards.includes(m.type)), `${district}: ${inside.map((m) => m.type)}`);
    assert.ok(inside.some((m) => m.asleep), 'some asleep');
    for (const m of inside) assert.ok(TILE[g.level.tiles[idx(g.level, m.x, m.y)]].walk);
    const loot = g.s.items.filter((it) => inVault(r, it.x, it.y));
    assert.ok(loot.filter((it) => it.type === 'gold').length === SECRET.gold, `${district}: gold`);
    assert.ok(loot.filter((it) => it.type !== 'gold' && it.type !== 'oil').length >= 1, `${district}: finds`);
    for (const it of loot) assert.notEqual(g.level.tiles[idx(g.level, it.x, it.y)], T.CANAL, 'nothing sunk in a canal');
    // Its loot is on top of the level's: the same seed without it has the same items outside.
    const h = new Game(reg); h.noSecrets = true;
    h.newRun(g.s.seed, 'wanderer', { chronicle: knowing() });
    for (let d = D[district].depths[0]; d <= g.s.depth; d++) h.enterLevel(d);
    assert.equal(h.s.items.length + loot.length - r.gathered, g.s.items.length, 'new finds on top; gathered ones moved');
    assert.ok(r.gathered <= SECRET.gather);
    assert.equal(g.reg.room.secret_vault.loot, 0);
  }
});

test('the vault looks like its district', () => {
  const look = { cellarways: [T.WATER, T.CASK], bellwater: [T.WATER], wickworks: [T.KILN_COLD], nave: [T.GLASS, T.CHANDELIER_FLOOR], rootward: [T.ROOT_BED, T.ROOTS] };
  for (const [district, want] of Object.entries(look)) {
    let g = null;
    for (let k = 0; k < 20 && !g; k++) { const t = withVault(district, `sec-look-${district}-${k}`); if (t && (district !== 'nave' || t.secretVault().w >= 5 && t.secretVault().h >= 5)) g = t; }
    assert.ok(g, district);
    const r = g.secretVault(), lv = g.level, have = new Set();
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) have.add(lv.tiles[idx(lv, x, y)]);
    for (const t of want) assert.ok(have.has(t), `${district}: ${TILE[t].name}`);
  }
  // The Chandlers: grease and a brazier; the Wickworks: a vent line of its own on the foundry's beat.
  let c = null;
  for (let k = 0; k < 10 && !c; k++) c = withVault('chandlers', `sec-look-ch-${k}`);
  const r = c.secretVault();
  let grease = 0, brazier = 0;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { if (c.surfaceAt(x, y) === 'grease') grease++; if (c.level.tiles[idx(c.level, x, y)] === T.BRAZIER) brazier++; }
  assert.ok(grease > 0 && brazier === 1, `grease ${grease}, brazier ${brazier}`);
  let w = null;
  for (let k = 0; k < 20 && !w; k++) { const t = withVault('wickworks', `sec-look-wk-${k}`); if (t?.level.works) w = t; }
  const run = w.level.works.runs.find((x) => x.vault);
  assert.ok(run && run.cells.every(([x, y]) => inVault(w.secretVault(), x, y) && w.level.tiles[idx(w.level, x, y)] === T.GRATE));
  assert.ok(w.ventDue(run.cells[0][0], run.cells[0][1]) > 0, 'it blasts on a beat');
  // No barrels in a vault, at any depth: every district (the Cellarways is depths 1-2), several seeds.
  for (const district of SECRET_DISTRICTS) for (let k = 0; k < 4; k++) {
    const g = withVault(district, `sec-barrel-${district}-${k}`);
    if (!g) continue;
    const v = g.secretVault();
    for (const [x, y] of vaultCells(v)) assert.notEqual(g.level.tiles[idx(g.level, x, y)], T.BARREL, `${district} ${k}: a barrel at ${x},${y}`);
  }
});

test('the hoard: oil by chance, a vault relic only from Bellwater down', () => {
  const keep = { relic: SECRET.relic, oil: SECRET.oil };
  const hoard = (district, seed) => {
    const g = withVault(district, seed);
    if (!g) return null;
    const r = g.secretVault(), loot = g.s.items.filter((it) => inVault(r, it.x, it.y));
    return { depth: g.s.depth, oil: loot.filter((it) => it.type === 'oil').length, relics: loot.filter((it) => reg.item[it.type]?.relic).map((it) => it.type) };
  };
  try {
    // Every roll a hit: oil everywhere, a relic only from depth SECRET.relicFrom.
    SECRET.relic = 1; SECRET.oil = 1;
    let deep = 0;
    for (const district of SECRET_DISTRICTS) for (let k = 0; k < 3; k++) {
      const h = hoard(district, `sec-hoard-${district}-${k}`);
      if (!h) continue;
      assert.equal(h.oil, 1, `${district} ${k}: oil`);
      if (h.depth < SECRET.relicFrom) assert.deepEqual(h.relics, [], `${district} ${k}: no relic at depth ${h.depth}`);
      else { assert.ok(h.relics.length <= 1, `${district} ${k}: ${h.relics}`); deep += h.relics.length; }
    }
    assert.ok(deep >= 6, `${deep} relics in the deep vaults`);
    // Every roll a miss: neither.
    SECRET.relic = 0; SECRET.oil = 0;
    for (const district of ['bellwater', 'nave']) {
      const h = hoard(district, `sec-hoard-${district}-0`);
      assert.ok(h, district);
      assert.equal(h.oil, 0); assert.deepEqual(h.relics, []);
    }
  } finally { Object.assign(SECRET, keep); }
  // With the shipped chances, over many seeds: no relic above depth 6, and some below.
  let deepRelics = 0;
  for (const district of SECRET_DISTRICTS) for (let k = 0; k < 8; k++) {
    const h = hoard(district, `sec-relic-${district}-${k}`);
    if (!h) continue;
    if (h.depth < SECRET.relicFrom) assert.deepEqual(h.relics, []);
    else deepRelics += h.relics.length;
  }
  assert.ok(deepRelics >= 1, 'some deep vault holds a relic');
});

test('first sight says the district’s words, once; a revisit does not dig again', () => {
  const g = withVault('cellarways', 'sec-see');
  const r = g.secretVault(), p = g.player;
  assert.equal(r.found, false);
  // Step inside (the dark vault is noticed when its middle is in sight, or you are in it).
  const cell = vaultCells(r).find(([x, y]) => inVault(r, x, y) && TILE[g.level.tiles[idx(g.level, x, y)]].walk && !g.monsterAt(x, y));
  p.x = cell[0]; p.y = cell[1];
  g.afterMove();
  assert.equal(r.found, true);
  assert.equal(g.s.log.filter((l) => l.text === SECRET_VAULTS.cellarways.found).length, 1);
  g.afterMove();
  assert.equal(g.s.log.filter((l) => l.text === SECRET_VAULTS.cellarways.found).length, 1, 'once');
  assert.ok(HINTS.find((h) => h.id === 'secret-vault').when(g, { t: 'tick' }), 'the hint');
  // Go down and come back: the same vault, no second one, its depth kept.
  const depth = g.s.depth, tiles = [...g.level.tiles], at = g.s.secrets.cellarways;
  g.enterLevel(depth + 1, { arrive: 'down' });
  g.enterLevel(depth, { arrive: 'up' });
  assert.deepEqual([...g.level.tiles], tiles);
  assert.equal(g.level.specials.filter((s) => s.id === 'secret_vault').length, 1);
  assert.equal(g.s.secrets.cellarways, at);
  // One a descent: the district's other depth has none.
  const other = D.cellarways.depths.find((d) => d !== depth);
  g.enterLevel(other);
  assert.equal(g.secretVault(), null);
});

test('a save keeps the vault and where each went (SAVE_VERSION 13; 14: the Remnants)', () => {
  assert.equal(SAVE_VERSION, 15);
  const g = withVault('nave', 'sec-save') || withVault('nave', 'sec-save-2');
  const r = g.secretVault();
  const g2 = new Game(reg, JSON.parse(JSON.stringify(g)));
  assert.deepEqual(g2.secretVault(), JSON.parse(JSON.stringify(r)));
  assert.deepEqual(g2.s.secrets, g.s.secrets);
  assert.equal(g2.level.secretPlaced, true);
  assert.deepEqual([...g2.level.tiles], [...g.level.tiles]);
  // And it is noticed after loading.
  const cell = vaultCells(r).find(([x, y]) => inVault(r, x, y) && TILE[g2.level.tiles[idx(g2.level, x, y)]].walk && !g2.monsterAt(x, y));
  g2.player.x = cell[0]; g2.player.y = cell[1]; g2.afterMove();
  assert.equal(g2.secretVault().found, true);
  assert.ok(g2.s.log.some((l) => l.text === SECRET_VAULTS.nave.found));
});

test('--no-secrets: a behaviour flag for the A/B, and the bot plays with no vaults', () => {
  assert.ok(BEHAVIOUR_FLAGS.includes('--no-secrets'));
  let seen = null;
  playRun(reg, 'sec-sim', { noSecrets: true, chronicle: knowing(), maxTurns: 300, onGame: (g) => { seen = g; } });
  assert.equal(seen.noSecrets, true);
  assert.equal(seen.s.secrets, undefined);
  let on = null;
  playRun(reg, 'sec-sim', { chronicle: knowing(), maxTurns: 300, onGame: (g) => { on = g; } });
  assert.equal(on.noSecrets, false);
});

test('the Night card says when a night’s finds open a district, once', () => {
  const ids = SECRET_HOMES.chandlers;
  const before = knowing(ids.slice(2), { night: 4 }); // two short
  const r = advanceChronicle(before, { turn: 1, date: 1 }, [{ t: 'lore', id: ids[0], name: 'x' }]);
  assert.ok(r.changes.includes('You know the Chandlers’ Ward well enough now: its vault will be waiting.'), r.changes.join(' | '));
  assert.equal(r.changes.filter((l) => /well enough/.test(l)).length, 1);
  // Already open: nothing more said.
  const r2 = advanceChronicle(r.chron, { turn: 1, date: 2 }, [{ t: 'lore', id: ids[1], name: 'y' }]);
  assert.ok(!r2.changes.some((l) => /well enough/.test(l)));
  // A find with no home opens nothing.
  const r3 = advanceChronicle(knowing([], { night: 1 }), { turn: 1, date: 3 }, [{ t: 'lore', id: 'votaries', name: 'z' }]);
  assert.ok(!r3.changes.some((l) => /well enough/.test(l)));
  assert.equal(secretDistrictName('nave'), 'The Glass Nave');
  assert.equal(secretDistrictName('nave', true), 'the Glass Nave');
  assert.equal(secretDistrictName('bellwater', true), 'Bellwater');
});

test('the Lore tab: each district’s entries (??? until found), how many, and whether its vault is open', () => {
  class Fake { constructor(g) { this.game = g; } }
  installLoreUi(Fake);
  const ids = SECRET_HOMES.cellarways;
  const g = new Game(reg).newRun('sec-tab', 'wanderer', { chronicle: knowing(ids.slice(1)) });
  g.discover(ids[0]); // tonight's find makes 8 of 8; the Chronicle's 7 already open it
  g.discover(SECRET_HOMES.nave[0]);
  const html = new Fake(g).loreHtml();
  assert.match(html, new RegExp(SECRET_TEXT.heading));
  assert.match(html, /<span class="n">8 of 8<\/span><b>The Cellarways<\/b><span class="st">its vault is open<\/span>/);
  assert.match(html, /<span class="n">1 of 7<\/span><b>The Glass Nave<\/b><span class="st">5 more to open its vault<\/span>/);
  assert.ok(html.includes(g.loreEntry(SECRET_HOMES.nave[0]).name), 'a found entry by name');
  assert.ok(!html.includes(g.loreEntry(SECRET_HOMES.nave[1]).name), 'an unfound one is not named');
  assert.match(html, /\?\?\? · \?\?\?/);
  // Opened by tonight's finds: next descent.
  const h = new Game(reg).newRun('sec-tab-2', 'wanderer', { chronicle: knowing(ids.slice(2)) });
  h.discover(ids[0]);
  assert.match(new Fake(h).loreHtml(), /<b>The Cellarways<\/b><span class="st">its vault opens next descent<\/span>/);
  // Nothing found yet: still the district list, and the old ??? chips are untouched.
  const e = new Game(reg).newRun('sec-tab-3', 'wanderer', { chronicle: emptyChronicle() });
  const eh = new Fake(e).loreHtml();
  assert.match(eh, /0 of 8<\/span><b>The Cellarways<\/b><span class="st">7 more to open its vault/);
  assert.equal((eh.match(/<span>\?\?\?<\/span>/g) || []).length, e.loreLiveList().length);
  // A descent with no vaults says so, not 'open'.
  assert.match(SECRET_TEXT.intro, /today’s descent, a walked road or with memories off/);
  for (const opts of [{ daily: true }, { memories: false }]) {
    const o = new Game(reg).newRun('daily-2026-12-12', 'wanderer', { chronicle: knowing(), ...opts });
    assert.equal(o.secretsOn(), false);
    const oh = new Fake(o).loreHtml();
    assert.match(oh, /<b>The Cellarways<\/b><span class="st">open, but no vaults this descent<\/span>/, JSON.stringify(opts));
    assert.ok(!oh.includes(SECRET_TEXT.open) && !oh.includes('<li class="open">'), JSON.stringify(opts));
  }
});

test('teaching: a hint, a Help line, the What’s new line', () => {
  const h = HINTS.find((x) => x.id === 'secret-vault');
  assert.ok(h && h.when({}, { t: 'tick' }) === false);
  const between = tabText(HELP_TABS.find((t) => t.id === 'between'), {});
  assert.match(between, /all but one of a district’s entries/);
  assert.match(between, /no memories, fallen lanterns, vaults( or tiers)?/);
  assert.match(WHATS_NEW_ID, /^((knowledge|access)-\d+|longgame-[6-9]|sweep-\d+|round-\d+)$/); // long game III bumps it on
  assert.ok(whatsNewLines().find((b) => b.id === 'chronicle').text.includes('a guarded vault waits'));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
