// Content packs: the game's own additions, set up through the same api mods
// use (see MODDING.md). buildRegistry applies every pack here, in order, before
// any user mods. Add a pack: import it and put it in the list.
import lantern from './lantern.js';
import districts from './districts.js';
import flame from './flame.js';
import umbral from './umbral.js';
import photic from './photic.js';
import tells from './tells.js';
import waterglass from './waterglass.js';
import lamps from './lamps.js';
import landmarks from './landmarks.js';
import surfaces from './surfaces.js';
import ice from './ice.js';
import arts from './arts.js';
import works from './works.js';
import roots from './roots.js';
import lanternarts from './lanternarts.js';
import lenses from './lenses.js';
import inkdark from './inkdark.js';
import dawnroad from './dawnroad.js';
import curses from './curses.js';
import arms from './arms.js';
import charms from './charms.js';
import brews from './brews.js';
import walkroad from './walkroad.js';
import magic from './magic.js';
import faith from './faith.js';
import echoes from './echoes.js';
import remnants from './remnants.js';
import secrets from './secrets.js';
import keeper from './keeper.js';
import stalls from './stalls.js';
import wardenTiers from './warden-tiers.js';

export default [lantern, districts, flame, umbral, photic, tells, waterglass, lamps, landmarks, surfaces, arts, ice, works, roots, lanternarts, lenses, inkdark, dawnroad, curses, arms, charms, brews, walkroad, magic, faith, echoes, remnants, secrets, keeper, stalls, wardenTiers];
