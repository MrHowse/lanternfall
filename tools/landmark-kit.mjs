#!/usr/bin/env node
// The landmark kit: check and preview landmarks, your own included.
//
//   node tools/landmark-kit.mjs                 every landmark the game knows
//   node tools/landmark-kit.mjs mods/mine.js    ...plus the ones your mod adds
//   node tools/landmark-kit.mjs --only my_id    just one
//
// For each landmark it lists any problems with the def (checkLandmark), tries
// it on 50 levels of its district and says how often it found a home, and
// prints the map as it came out on the first level that took it.
//
// For tests (see tools/test-landmarks.mjs): landmarkArena(reg, id) builds a
// game with the landmark stamped in the middle of a plain open hall, its
// sleepers and loot in place, and you standing inside it.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Game, buildRegistry } from '../src/game.js';
import { T, TILE } from '../src/tiles.js';
import { idx, generateLevel } from '../src/mapgen.js';
import { Rng, hashSeed } from '../src/rng.js';
import { DISTRICTS } from '../src/data/districts.js';
import { checkLandmark, stampLandmarkAt, compileLandmark } from '../src/landmarks.js';
import { PROPS } from '../src/data/landmarks.js';

// A game on the landmark's district, its level replaced by one open hall
// (x 2-69, y 2-37) with the landmark stamped at (20, 12).
// opts.arrive: false leaves its sleepers and loot out (call g.landmarkArrive({}) yourself).
export function landmarkArena(reg, id, seed = `arena-${id}`, opts = {}) {
  const def = reg.landmarks.find((d) => d.id === id);
  if (!def) throw new Error(`No landmark "${id}"`);
  const dist = DISTRICTS.find((d) => d.id === def.district);
  const depth = def.depth?.[0] ?? dist?.depths?.[0] ?? 1;
  const g = new Game(reg).newRun(seed);
  g.enterLevel(depth);
  g.s.monsters = []; g.s.items = []; g.s.wanderers = 1e9;
  const lv = g.level;
  lv.tiles.fill(T.WALL); lv.lit.fill(0); lv.seen.fill(0);
  for (let y = 2; y <= 37; y++) for (let x = 2; x <= 69; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR;
  lv.kind = 'rooms'; lv.rooms = [{ x: 2, y: 2, w: 68, h: 36, cx: 36, cy: 20 }];
  lv.traps = []; lv.specials = []; lv.gutters = []; lv.boss = null;
  delete lv.umbral; delete lv.umbralLit; delete lv.hollow; delete lv.darkZones;
  lv.start = { x: 4, y: 4 }; lv.tiles[idx(lv, 4, 4)] = T.UPSTAIRS;
  lv.stairs = { x: 66, y: 35 }; lv.tiles[idx(lv, 66, 35)] = T.STAIRS;
  const lm = stampLandmarkAt(lv, def, 20, 12);
  if (!lm) throw new Error(`Landmark "${id}" would not stamp`);
  if (opts.arrive !== false) g.landmarkArrive({});
  // Stand inside it, as near the middle as a free floor tile allows.
  const cx = lm.x + (lm.w >> 1), cy = lm.y + (lm.h >> 1);
  let best = null;
  for (let y = lm.y; y < lm.y + lm.h; y++) for (let x = lm.x; x < lm.x + lm.w; x++) {
    const t = lv.tiles[idx(lv, x, y)];
    if (![T.FLOOR, T.RUBBLE].includes(t) || g.monsterAt(x, y) || lm.marks[`${x},${y}`] || lm.props[`${x},${y}`]) continue;
    const d = Math.abs(x - cx) + Math.abs(y - cy);
    if (!best || d < best.d) best = { x, y, d };
  }
  if (best) { g.player.x = best.x; g.player.y = best.y; } else { g.player.x = lm.x + (lm.w >> 1); g.player.y = lm.y + lm.h + 1; }
  lv.version = (lv.version || 0) + 1;
  g.lightDirty(); g.afterMove();
  return g;
}

// How often a landmark finds a home: `n` levels of its district (at the first
// depth of its own band, else the district's), the landmark always offered.
// Returns { placed, n, first }: first is the first level that took it, or null.
// The modding exercise on landmarks (exercises/03-landmark) uses it too.
export function landmarkFit(reg, def, n = 50) {
  const dist = DISTRICTS.find((d) => d.id === def.district);
  if (!dist) return { placed: 0, n, first: null };
  let placed = 0, first = null;
  for (let s = 0; s < n; s++) {
    const depth = def.depth?.[0] ?? dist.depths[0];
    const lv = generateLevel(new Rng(hashSeed(`kit-${def.id}-${s}`)), depth, 15, { ...reg, landmarks: [{ ...def, chance: 1 }], landmarksUsed: [] }, dist);
    if (!lv.landmark) continue;
    placed++;
    first ||= lv;
  }
  return { placed, n, first };
}

// The map of a level around its landmark, as text.
export function landmarkAscii(lv, pad = 3, def = null) {
  const lm = lv.landmark, out = [];
  const G = { [T.WALL]: '#', [T.FLOOR]: '.', [T.DOOR]: '+', [T.OPEN]: "'", [T.STAIRS]: '>', [T.UPSTAIRS]: '<', [T.WATER]: '~', [T.RUBBLE]: ':', [T.PILLAR]: 'I', [T.FUNGUS]: '"', [T.ALTAR]: 'Π', [T.ALTAR_USED]: 'Π', [T.SHELF]: '≡', [T.PLATE]: '^', [T.WIRE]: '^', [T.VENT]: '^', [T.CRACK]: '^' };
  for (let y = Math.max(0, lm.y - pad); y < Math.min(lv.h, lm.y + lm.h + pad); y++) {
    let row = '';
    for (let x = Math.max(0, lm.x - pad * 2); x < Math.min(lv.w, lm.x + lm.w + pad * 2); x++) {
      const t = lv.tiles[idx(lv, x, y)], pid = lm.props?.[`${x},${y}`], prop = def?.props?.[pid] || PROPS[pid];
      row += prop ? prop.glyph : G[t] ?? TILE[t]?.glyph ?? '?';
    }
    out.push(row);
  }
  return out.join('\n');
}

async function main(argv) {
  const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;
  const files = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--only');
  const { MONSTERS } = await import('../src/data/monsters.js');
  const { ITEMS } = await import('../src/data/items.js');
  const { PERKS } = await import('../src/data/perks.js');
  const { CALLINGS } = await import('../src/data/callings.js');
  const mods = [];
  for (const f of files) { const m = await import(pathToFileURL(resolve(f)).href); mods.push(m.default || m); }
  const reg = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS }, mods);
  let bad = 0;
  for (const def of reg.landmarks || []) {
    if (only && def.id !== only) continue;
    const problems = checkLandmark(def);
    const c = compileLandmark(def);
    console.log(`\n${def.id} — ${def.name} (${def.district}${c ? `, ${c.w}x${c.h}` : ''})`);
    if (problems.length) { bad++; for (const p of problems) console.log(`  problem: ${p}`); continue; }
    const dist = DISTRICTS.find((d) => d.id === def.district);
    if (!dist) { bad++; console.log(`  problem: no district "${def.district}"`); continue; }
    const { placed, first } = landmarkFit(reg, def);
    if (first) console.log(landmarkAscii(first, 3, def).split('\n').map((r) => '    ' + r).join('\n'));
    console.log(`  found a home on ${placed} of 50 levels${placed < 15 ? ' (low: a smaller map, or one with fewer walls round the edge, fits more often)' : ''}`);
  }
  if (bad) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main(process.argv.slice(2));
