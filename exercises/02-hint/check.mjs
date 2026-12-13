// Exercise 2 (a hint): the check. Run it with: node tools/exercise.mjs 2 [file]
import { Game } from '../../src/game.js';
import { HINTS } from '../../src/data/hints.js';
import { hintList, pickHint, showHint } from '../../src/hints.js';
import { emptyChronicle, advanceChronicle } from '../../src/chronicle.js';

const MONSTER = 'bat'; // the dusk bat

export default async function check(file, kit) {
  const steps = [];
  const step = (ok, what, hint) => { steps.push({ ok: !!ok, what, hint }); return !!ok; };
  let mod;
  try { mod = await kit.loadMod(file); } catch (e) { step(false, 'the mod loads', e.message); return steps; }
  step(true, 'the mod loads');
  let reg;
  try { reg = await kit.registry([mod]); } catch (e) { step(false, 'setup(api) runs without an error', String(e?.message || e)); return steps; }
  step(true, 'setup(api) runs without an error');

  // A run on depth 1 with nothing about: every base hint (and any the built-in
  // mods add) already shown, so only a new one can fire.
  const others = new Set((hintList(new Game(await kit.registry([])).newRun('ex2-base'))).map((h) => h.id));
  const fresh = (seed) => {
    const chron = emptyChronicle();
    for (const id of others) chron.hints[id] = true;
    const g = new Game(reg).newRun(seed, 'wanderer', { chronicle: chron });
    g.enterLevel(1);
    g.s.monsters = []; g.s.wanderers = 1e9;
    g.afterMove();
    return { g, chron };
  };
  const { g } = fresh('ex2');
  const mine = hintList(g).filter((h) => !others.has(h.id));
  if (!step(mine.length >= 1, 'it adds a new hint through the \'hints\' filter',
    "api.filter('hints', (game, list) => [...list, { id, when, text }]): return the list with yours on the end. An id the game already uses counts as seen.")) return steps;
  const h = mine[0];
  step(typeof h.text === 'string' && h.text.length >= 10 && h.text.length <= 200 && /[.!?]$/.test(h.text.trim()),
    `${h.id}: its text is a sentence or two (10 to 200 characters, ending in a full stop)`, 'Keep it short: what this is, and what to do about it.');
  let threw = null;
  for (const e of [{ t: 'tick' }, { t: 'spot' }, {}, null]) { try { h.when({}, e); h.when({ s: {} }, e); } catch (err) { threw ||= err; } }
  step(!threw, `${h.id}: when() never throws, even on a half-built game`, `Read with ?. (game.level?.x, game.player?.y). It threw: ${threw?.message}`);

  // It waits for a dusk bat.
  const quiet = pickHint(g, [], { chron: g.s.chron, gap: 0 });
  step(!quiet || quiet.id !== h.id, 'it stays quiet with no dusk bat in sight', 'Show it only when a dusk bat is in view: facts(game).mons lists the monsters you can see.');
  const bat = g.spawn(MONSTER, g.player.x + 1, g.player.y, { asleep: true }) || g.spawn(MONSTER, g.player.x - 1, g.player.y, { asleep: true });
  g.afterMove();
  const seen = g.visibleMonsters?.().some((m) => m === bat || m.id === bat?.id);
  const got = pickHint(g, [], { chron: g.s.chron, gap: 0 });
  step(seen && got?.id === h.id, 'it shows when a dusk bat is in sight', `The hint is asked after every action, with each effect and then { t: 'tick' }. On the tick, look at the game: facts(game).mons.some((m) => m.type === '${MONSTER}').`);
  if (got?.id !== h.id) return steps;

  // Once, and once for good: not again this run, and not on the next night either.
  showHint(g, h);
  g.s.turn += 100;
  const again = pickHint(g, [], { chron: g.s.chron, gap: 0 });
  step(again?.id !== h.id, 'it shows only once a run', 'Leave the once-only rule to the game: an id is remembered when the hint is shown. Use one fixed id.');
  const { chron: next } = advanceChronicle(g.s.chron, { ...g.summary(), date: 1 }, g.s.chronOut || []);
  const g2 = new Game(reg).newRun('ex2-next', 'wanderer', { chronicle: next });
  g2.enterLevel(1); g2.s.monsters = []; g2.s.wanderers = 1e9;
  g2.spawn(MONSTER, g2.player.x + 1, g2.player.y, { asleep: true }) || g2.spawn(MONSTER, g2.player.x - 1, g2.player.y, { asleep: true });
  g2.afterMove();
  step(pickHint(g2, [], { chron: next, gap: 0 })?.id !== h.id, 'it shows only once a lifetime (the Chronicle remembers it)', 'Use one fixed id: a new id each time is a new hint each time.');
  return steps;
}
