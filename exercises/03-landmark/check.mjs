// Exercise 3 (a landmark): the check. Run it with: node tools/exercise.mjs 3 [file]
import { checkLandmark, compileLandmark } from '../../src/landmarks.js';
import { landmarkFit, landmarkArena } from '../../tools/landmark-kit.mjs';

const LEVELS = 50;
const FIT = 0.8; // it must find a home on at least this share of the levels

export default async function check(file, kit) {
  const steps = [];
  const step = (ok, what, hint) => { steps.push({ ok: !!ok, what, hint }); return !!ok; };
  let mod;
  try { mod = await kit.loadMod(file); } catch (e) { step(false, 'the mod loads', e.message); return steps; }
  step(true, 'the mod loads');
  let reg;
  try { reg = await kit.registry([mod]); } catch (e) { step(false, 'setup(api) runs without an error', String(e?.message || e)); return steps; }
  step(true, 'setup(api) runs without an error');
  const before = new Set(((await kit.registry([])).landmarks || []).map((d) => d.id));
  const added = (reg.landmarks || []).filter((d) => !before.has(d.id));
  if (!step(added.length >= 1, 'it adds a new landmark', 'Call api.addLandmark({ id, name, district, map, legend, ... }) with an id of your own.')) return steps;
  const def = added[0];

  const problems = checkLandmark(def);
  if (!step(!problems.length, `${def.id}: checkLandmark finds no problems`, problems.join('; '))) return steps;
  const c = compileLandmark(def);
  step(!!c && c.w >= 7 && c.w <= 15 && c.h >= 5 && c.h <= 11, `${def.id}: it is 7 to 15 wide and 5 to 11 tall (it is ${c?.w}x${c?.h})`, 'A smaller set piece fits on more levels.');

  const { placed } = landmarkFit(reg, def, LEVELS);
  step(placed >= FIT * LEVELS, `it finds a home on at least ${Math.round(FIT * 100)}% of ${LEVELS} levels of its district (${placed} of ${LEVELS})`,
    'Make it smaller, or leave fewer walls round its edge: node tools/landmark-kit.mjs <your file> --only <id> prints it as it came out.');

  let arena = null, err = null;
  try { arena = landmarkArena(reg, def.id); } catch (e) { err = e; }
  const lm = arena?.level?.landmark;
  const inside = lm && arena.player.x >= lm.x && arena.player.x < lm.x + lm.w && arena.player.y >= lm.y && arena.player.y < lm.y + lm.h;
  step(!!lm && inside, 'it loads in an arena (landmarkArena), with you standing inside it', err ? String(err.message) : 'It needs a free floor tile inside it to stand on.');
  if (lm && def.interact) {
    // Every interact runs once without an error (walking into it, or g beside it).
    let threw = null;
    for (const ch of Object.keys(def.interact)) {
      const cells = Object.entries(lm.marks || {}).filter(([, v]) => v === ch).map(([k]) => k.split(',').map(Number));
      for (const [x, y] of cells.slice(0, 1)) { try { def.interact[ch](arena, x, y, lm); } catch (e) { threw ||= `${ch}: ${e.message}`; } }
    }
    step(!threw, 'its interact runs without an error', threw);
  }
  return steps;
}
