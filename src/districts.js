// The district spine: which quarter of the sunken city each depth belongs to,
// the seeded street names, and the arrival card. Engine side only (no DOM):
// mixed into Game.prototype at the bottom of src/game.js.
import { Rng, hashSeed } from './rng.js';
import { DISTRICTS, NAME_PREFIXES, PREFIX_CHANCE, JOINING_PLACES, JOIN_MAX_WORD, districtAt, districtById } from './data/districts.js';
import { TOWN_NAME } from './data/shops.js';

const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

// One street name from a district's tables, drawn from rng.
function rollName(d, rng) {
  const { words, places } = d.names;
  const word = rng.pick(words), place = rng.pick(places);
  // Run the two together only when it reads cleanly: a short word, no
  // apostrophe, and no doubled letter at the seam ('Tollway', not 'Tolllane').
  const joined = word.length <= JOIN_MAX_WORD && !/[’']/.test(word) && JOINING_PLACES.includes(place)
    && word.slice(-1).toLowerCase() !== place[0];
  const base = joined ? word + place : `${word} ${cap(place)}`;
  const name = rng.chance(PREFIX_CHANCE) ? `${rng.pick(NAME_PREFIXES)} ${base}` : base;
  return { name, word };
}

// The seeded name of a depth: stable for a seed, and never the same as another
// depth of the same district in that run. Draws nothing from the game's rng.
export function depthName(seed, depth, list = DISTRICTS) {
  const d = districtAt(depth, list);
  if (!d) return depth === 0 ? TOWN_NAME : `Depth ${depth}`;
  if (!d.names) return d.fixedName || d.name;
  const taken = [], words = [];
  for (let k = d.depths[0]; k <= depth; k++) {
    const rng = new Rng(hashSeed(`${seed}:name:${k}`));
    let r = rollName(d, rng);
    // Up to a few rerolls from the same stream, so no two depths of a district
    // share a base word ('Far Ferryway' and 'Ferryway' read as the same street).
    // Each district has five words and at most three depths, so a clash twice in
    // a row is rare, and a numbered fallback keeps the promise if it ever happens.
    for (let tries = 0; (words.includes(r.word) || taken.includes(r.name)) && tries < 24; tries++) r = rollName(d, rng);
    let name = r.name;
    if (taken.includes(name)) name = `${name} ${['II', 'III', 'IV', 'V'][taken.length - 1] || taken.length + 1}`;
    taken.push(name); words.push(r.word);
  }
  return taken[taken.length - 1];
}

// Colour helpers for the renderer (pure, so they live here, not in render.js).
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// Scale colour c to the brightness of colour ref, keeping c's hue.
const toLum = (c, ref) => { const k = lum(ref) / Math.max(1, lum(c)); return c.map((v) => Math.min(255, v * k)); };

// Tiles that read as floor or as wall for the district palette. Anything else
// (doors, water, stairs, traps, altars) keeps its colour, so meaning stays readable.
const FLOORISH = new Set([1, 3, 6, 7, 40]); // floor, open door, rubble, pillar, cellar arch
const WALLISH = new Set([0, 41]); // rock, cask
const lookCache = new Map();

// The look of tile t on level lv: the base look ({ bgc, fgc, ... }, RGB arrays)
// blended half and half with the district palette. Cached per district and tile.
export function districtLook(lv, t, look) {
  if (!look || !lv || !(lv.depth > 0) || !lv.district || !(FLOORISH.has(t) || WALLISH.has(t))) return look;
  const d = districtById(lv.district);
  if (!d?.palette) return look;
  const key = `${d.id}:${t}:${look.bg}`;
  let out = lookCache.get(key);
  if (!out) {
    out = { ...look };
    if (WALLISH.has(t) && d.palette.wall) {
      const w = hex(d.palette.wall);
      // Walls: the palette's hue at the wall's own brightness, so rock stays rock-bright.
      out.bgc = mix(look.bgc, toLum(w, look.bgc), 0.5);
      if (t === 0) out.fgc = out.bgc;
      else out.fgc = mix(look.fgc, toLum(w, look.fgc), 0.35);
    } else if (FLOORISH.has(t) && d.palette.floor) {
      const f = hex(d.palette.floor);
      out.fgc = mix(look.fgc, toLum(f, look.fgc), 0.5);
      out.bgc = mix(look.bgc, toLum(f, look.bgc), 0.5);
    }
    lookCache.set(key, out);
  }
  return out;
}

// Moss light for a level as [r, g, b] factors (like render.js's COOL), or null.
export function districtMoss(lv) {
  const d = lv && lv.depth > 0 && lv.district ? districtById(lv.district) : null;
  if (!d?.palette?.moss) return null;
  const c = hex(d.palette.moss), m = Math.max(...c);
  return c.map((v) => (v / m) * 0.95);
}

// The full-screen wash for a level (a CSS colour), or null.
export function districtTint(lv) {
  const d = lv && lv.depth > 0 && lv.district ? districtById(lv.district) : null;
  return d?.palette?.tint || null;
}

export const districtMethods = {
  // The district def for a depth (default: the current one), or null in town.
  districtFor(depth) {
    return depth > 0 ? districtAt(depth) : null;
  },
  // Contracts section 8: the current district def, or null (the town).
  district() {
    const lv = this.s?.level;
    if (lv?.district) return districtById(lv.district) || this.districtFor(this.s.depth);
    return this.districtFor(this.s?.depth ?? 0);
  },
  // The seeded street name of a depth in this run ('Lower Brineway'). With
  // inText, a leading 'The' is lower-cased for use mid-sentence ('the Warden’s Hall').
  depthName(depth = this.s.depth, inText = false) {
    const lv = this.s.level;
    const kept = this.s.levels?.[depth];
    const name = (lv && lv.depth === depth && lv.name) || kept?.level?.name || depthName(this.s.seed, depth);
    return inText ? name.replace(/^The /, 'the ') : name;
  },
  // 'Lower Brineway (depth 7)', or the town's name. Always for use in a sentence.
  placeName(depth = this.s.depth) {
    if (depth === 0) return TOWN_NAME;
    return `${this.depthName(depth, true)} (depth ${depth})`;
  },
  // Stamp a freshly generated level with its district and name.
  nameLevel(lv, depth = this.s.depth) {
    const d = this.districtFor(depth);
    lv.district = d ? d.id : depth === 0 ? 'town' : null;
    lv.name = depth === 0 ? TOWN_NAME : depthName(this.s.seed, depth);
    return lv;
  },
  // The first arrival on a level: the arrival card (an fx the UI shows) and,
  // on the first depth of a district, the district's lore in the log.
  onArrive(lv) {
    if (!lv || lv.arrived || !(lv.depth > 0)) return;
    lv.arrived = true;
    const d = districtById(lv.district) || this.districtFor(lv.depth);
    if (!d) return;
    this.fx.push({ t: 'card', title: d.cardTitle || d.name.toUpperCase(), sub: lv.name || d.name, line: d.lore, depth: lv.depth, district: d.id });
  },
  // The lore line, for the log, when you first reach a district's top depth.
  districtLoreMsg(depth) {
    const d = this.districtFor(depth);
    return d && depth === d.depths[0] ? d.lore : null;
  },
};
