// Chronicles for the sim to start runs from (sim.mjs --chronicle, --band).
//
//   empty     a first night: nothing found, nothing unlocked
//   veteran   forty nights in: every Lore of Ruin entry a player can find (none
//             still to come) and every landmark
//             found, lamps lit night after night (every one of the thirteen at
//             least once, so the Relit City register is full), every page of the Codex (one a
//             night, nights 1-18, so every chapter's stairs are known), three
//             wins (so the Warden remembers three callings), the last of them a
//             keeper win (the Dawnstone set back, so every calling is open, the
//             Archivist too), and three deaths since the last win (a line of the
//             flame, flame memories and gutterlights below). So the Warden's
//             memory is full: three callings, and every entry of its long memory
//             (WARDEN_LONG, group 10: the relit city, the opened vaults, the
//             Codex read, the lanterns before yours), and two contracts
//             finished a night on the Wick Ledger (80: every rank, every
//             contract kind open; group 10)
//   veteran-magic  the veteran, but its last two wins were a wickwright and a
//             votary, so the Warden remembers both (Magic and the Chapel: the
//             spellWard and shrugPrayer memories; the plain veteran never meets
//             them). Not part of --band, which stays as it was; measure with
//             --calling wickwright,votary --chronicle veteran-magic against
//             --chronicle empty on the same seeds.
//   veteran-v1  the veteran as the game stored it at Chronicle schema version 1
//             (tools/fixtures/chronicle-v1-veteran.json, frozen: never
//             regenerate it), brought up to date by the migration chain
//   a path    a Chronicle saved as JSON (from a browser's localStorage, or
//             written by hand), run through normaliseChronicle (which migrates)
//
// The veteran is built by folding forty made-up nights through
// advanceChronicle, so it goes through the same reducers a real player's
// Chronicle does and keeps up with them when they change. Nothing in it is
// random: the same registry always gives the same Chronicle.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/game.js';
import { advanceChronicle, emptyChronicle, normaliseChronicle } from '../src/chronicle.js';
import { WARDEN_MEMORY_MAX } from '../src/data/warden-memory.js';
import { CODEX } from '../src/data/echoes.js';
import { LAMP_DEPTHS } from '../src/data/lamps.js';

export const VETERAN_NIGHTS = 40;
// The wins, by night and calling. The last three wins are what the Warden remembers.
export const VETERAN_WINS = { 25: 'alchemist', 31: 'veteran', 37: 'sapper' };
export const MAGIC_VETERAN_WINS = { 25: 'sapper', 31: 'wickwright', 37: 'votary' };
// The night whose win is a keeper win (the Dawnstone set back: it opens the Archivist).
export const VETERAN_KEEPER_NIGHT = 37;
// The deaths after the last win (nights 38-40): the line of the flame. Killers
// are monster ids; any the registry lacks are left out of the record.
const LAST_DEATHS = [
  { night: 38, name: 'Wren Hollis', calling: 'sellsword', depth: 9, killer: 'ogre', oil: 120 },
  { night: 39, name: 'Tamsin Oake', calling: 'lamplighter', depth: 6, killer: 'drake', oil: 0 },
  { night: 40, name: 'Piers Mallow', calling: 'shade', depth: 11, killer: 'knight', oil: 340 },
];
const LAMPS_A_NIGHT = 4;
const LAMP_LAST = LAMP_DEPTHS[1]; // the deepest city lamp
// Magic and the Chapel: wayside candles lit a night (so the Votary is open), and devotion earned.
export const VOTIVES_A_NIGHT = 3;
// Group 10: contracts finished on the Wick Ledger a night (standing).
export const LEDGER_A_NIGHT = 2;

function deathRec(reg, d) {
  const k = reg.monster?.[d.killer];
  return {
    name: d.name, ancestry: null, calling: d.calling, depth: d.depth, place: `Depth ${d.depth}`,
    killer: k ? d.killer : null, killerName: k ? k.name : null, killerUnique: !!k?.unique, killerSnuffs: !!k?.snuff, killerBoss: !!k?.boss,
    cause: 'melee', deathBy: k ? k.name : 'the dark', fell: false, turn: 4000 + 100 * d.depth, gold: 150, oil: d.oil, level: 6 + (d.depth >> 1),
    heirloom: null, night: d.night, epitaph: [],
  };
}

export function veteranChronicle(reg, wins = VETERAN_WINS) {
  const g = new Game(reg);
  const lore = g.loreLiveList().map((e) => e.id); // only what a player can find; "still to come" entries stay unfound
  const landmarks = (reg.landmarks || []).map((d) => d.id);
  const callings = reg.callings.map((c) => c.id);
  let chron = emptyChronicle();
  for (let night = 1; night <= VETERAN_NIGHTS; night++) {
    const won = wins[night] && callings.includes(wins[night]) ? wins[night] : null;
    const death = LAST_DEATHS.find((d) => d.night === night);
    const calling = won || death?.calling || callings[night % callings.length];
    const deepest = won ? 15 : death ? death.depth : 2 + (night % 11);
    const summary = {
      seed: `veteran-${night}`, kit: calling, calling, ancestry: null, name: death?.name || `Night ${night}`,
      potions: 3, scrolls: 2, won: !!won, depth: won ? 0 : deepest, deepest, level: 4 + (deepest >> 1), turn: 3000 + 300 * deepest,
      kills: 25 + deepest * 3, gold: 200 + 40 * deepest, deathBy: won ? null : death ? deathRec(reg, death).deathBy : 'a cave rat', score: 0,
      uniques: [], relics: [], date: Date.UTC(2026, 10, night),
      tally: { votives: VOTIVES_A_NIGHT, devotion: VOTIVES_A_NIGHT * 2 },
      ...(won ? { ending: night === VETERAN_KEEPER_NIGHT ? 'keeper' : 'end' } : {}),
      ...(won && night === VETERAN_KEEPER_NIGHT ? { keeper: true } : {}),
    };
    const events = [];
    // Lore and landmarks come in a few a night, all found by night 20.
    for (let i = night - 1; i < lore.length; i += 20) events.push({ t: 'lore', id: lore[i] });
    for (let i = night - 1; i < landmarks.length; i += 20) events.push({ t: 'landmark', id: landmarks[i], depth: 3 });
    for (let i = 0; i < LAMPS_A_NIGHT; i++) events.push({ t: 'lampLit', depth: 2 + i });
    // And one deeper lamp a night, nights 1-9 (depths 6-14), so the Relit City
    // register is full: the Warden's long memory of a relit city (group 10).
    if (2 + LAMPS_A_NIGHT - 1 + night <= LAMP_LAST) events.push({ t: 'lampLit', depth: 2 + LAMPS_A_NIGHT - 1 + night });
    // The Codex: one page a night, every page by night 18.
    if (CODEX[night - 1]) events.push({ t: 'codex', id: CODEX[night - 1].id });
    // The Wick Ledger (group 10): two contracts finished a night, one of them
    // paid, so by night 40 the Ledger has 80 against the line: every rank, every kind open.
    for (let i = 0; i < LEDGER_A_NIGHT; i++) events.push({ t: 'contract', kind: i ? 'depth' : 'slay', id: `b${night}-${i}` });
    events.push({ t: 'contract', act: 'paid', kind: 'slay', id: `b${night}-0` });
    if (won) events.push({ t: 'win', calling: won });
    if (won && night === VETERAN_KEEPER_NIGHT) events.push({ t: 'keeperWin', calling: won, name: summary.name });
    else if (death) events.push({ t: 'death', rec: deathRec(reg, death) });
    chron = advanceChronicle(chron, summary, events).chron;
  }
  return chron;
}

// The veteran exactly as a version-1 game stored it (made from veteranChronicle
// on the day versioning arrived). Frozen on purpose: it is what an old player's
// browser holds, so the migration chain is tested against the real thing.
export const V1_VETERAN_PATH = fileURLToPath(new URL('./fixtures/chronicle-v1-veteran.json', import.meta.url));
export function v1VeteranText() { return readFileSync(V1_VETERAN_PATH, 'utf8'); }

// 'empty', 'veteran', 'veteran-v1', or a path to a JSON Chronicle.
export function chronicleFor(name, reg) {
  if (!name || name === 'empty') return emptyChronicle();
  if (name === 'veteran') return veteranChronicle(reg);
  if (name === 'veteran-magic') return veteranChronicle(reg, MAGIC_VETERAN_WINS);
  if (name === 'veteran-v1') return normaliseChronicle(JSON.parse(v1VeteranText()));
  return normaliseChronicle(JSON.parse(readFileSync(name, 'utf8')));
}

export { WARDEN_MEMORY_MAX };
