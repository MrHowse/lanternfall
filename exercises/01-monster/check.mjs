// Exercise 1 (a monster): the check. Run it with: node tools/exercise.mjs 1 [file]
import { Game } from '../../src/game.js';

const LEVELS = 50; // levels generated inside the band
const OUTSIDE = 20; // levels generated on each side of it
const MIN_LEVELS = 5; // it must turn up on at least this many of the LEVELS
const DICE = /^\d+d\d+([+-]\d+)?$/;

export default async function check(file, kit) {
  const steps = [];
  const step = (ok, what, hint) => { steps.push({ ok: !!ok, what, hint }); return !!ok; };
  let mod;
  try { mod = await kit.loadMod(file); } catch (e) { step(false, 'the mod loads', e.message); return steps; }
  step(true, 'the mod loads');
  let reg;
  try { reg = await kit.registry([mod]); } catch (e) { step(false, 'setup(api) runs without an error', String(e?.message || e)); return steps; }
  step(true, 'setup(api) runs without an error');
  const before = await kit.registry([]);
  const added = reg.monsters.filter((d) => !before.monster[d.id]);
  if (!step(added.length >= 1, 'it adds a new monster', 'Call api.addMonster({ id: ..., ... }) with an id the game does not have yet (api.editMonster changes an old one instead).')) return steps;
  const d = added[0];

  // The same sanity checks the game's own monsters pass (tools/test-content.mjs and friends).
  const problems = [];
  if (typeof d.name !== 'string' || !d.name.trim()) problems.push('name: a few words, e.g. "lamp moth"');
  if (typeof d.glyph !== 'string' || [...d.glyph].length !== 1) problems.push('glyph: exactly one character');
  if (!/^#[0-9a-f]{6}$/i.test(d.colour || '')) problems.push('colour: a "#rrggbb" colour');
  if (!(Number.isFinite(d.hp) && d.hp > 0)) problems.push('hp: a number above 0');
  if (!DICE.test(d.atk || '')) problems.push("atk: dice such as '1d4' or '2d6+1'");
  for (const k of ['acc', 'dodge']) if (!Number.isFinite(d[k])) problems.push(`${k}: a number (cave rats have ${k === 'acc' ? 55 : 15})`);
  if (!(Number.isFinite(d.armour) && d.armour >= 0)) problems.push('armour: 0 or more');
  if (!(Number.isFinite(d.speed) && d.speed >= 25 && d.speed <= 300)) problems.push('speed: 100 is normal; between 25 and 300');
  if (!(Number.isFinite(d.xp) && d.xp > 0)) problems.push('xp: a number above 0');
  const band = Array.isArray(d.depth) && d.depth.length === 2 && d.depth.every(Number.isInteger) && d.depth[0] >= 1 && d.depth[0] <= d.depth[1] && d.depth[1] <= 14;
  if (!band) problems.push('depth: [min, max], whole numbers from 1 to 14, min first');
  if (!(Number.isFinite(d.freq) && d.freq > 0)) problems.push('freq: a number above 0 (rats have 10), or it never appears');
  if (typeof d.desc !== 'string' || !d.desc.trim()) problems.push('desc: a sentence for its tooltip');
  if (d.unique || d.boss || d.townsfolk) problems.push('a plain monster: not unique, boss or townsfolk');
  if (!step(!problems.length, `${d.id}: every field it needs is there and sensible`, problems.join('; '))) return steps;

  // Where it turns up: count it on generated levels.
  const count = (depth, seed) => {
    const g = new Game(reg).newRun(seed);
    g.enterLevel(depth);
    return g.s.monsters.filter((m) => m.type === d.id).length;
  };
  const [lo, hi] = d.depth;
  let levels = 0;
  for (let i = 0; i < LEVELS; i++) if (count(lo + (i % (hi - lo + 1)), `ex1-in-${i}`)) levels++;
  step(levels >= MIN_LEVELS, `it turns up inside its band (on ${levels} of ${LEVELS} levels at depths ${lo}-${hi}; at least ${MIN_LEVELS} wanted)`,
    `Raise its freq: a level picks each monster in proportion to freq among everything that fits the depth (rats have 10).`);
  // A level sometimes draws from two depths deeper (src/game.js, populate), so a
  // monster may arrive up to two depths early, never more, and never after its band.
  let early = 0, late = 0;
  for (let i = 0; i < OUTSIDE; i++) {
    if (lo - 3 >= 1) early += count(lo - 3, `ex1-early-${i}`);
    if (hi + 1 <= 14) late += count(hi + 1, `ex1-late-${i}`);
  }
  step(early === 0 && late === 0, `it stays out of depths outside its band (${early} seen too early, ${late} too late, over ${OUTSIDE} levels each)`,
    'Check depth: [min, max]. Is anything else (an escort or a summon) placing it?');
  return steps;
}
