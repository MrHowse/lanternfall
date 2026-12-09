// The inkdark pack (roadmap group 6, "Light against dark"): night wells that
// leak spreading ink (src/inkdark.js, numbers in src/data/inkdark.js), wired up
// the way any mod would.
import { INK, INK_ENABLED, INKLING } from '../data/inkdark.js';
import { WANDER_EVERY } from '../game.js';

export default {
  name: 'inkdark',
  setup(api) {
    // The inkling: never placed by the level, only given up by the ink.
    api.addMonster({ ...INKLING, act: (g, m, info) => (g.inklingAct ? g.inklingAct(m, info) : false) });
    // First arrival: set the wells. A return: the ink drew back while you were away.
    api.on('levelStart', (g, info) => g.inkArrive?.(info));
    api.on('leaveLevel', (g) => g.inkLeave?.());
    // Every turn: count the turns here, leak, grow, draw back from your light, give up inklings.
    api.on('turn', (g) => g.inkTurn?.());
    // Stepping into ink with your lantern in hand: said once a level.
    api.on('moved', (g, who) => g.inkStep?.(who));
    // Standing in ink, the lantern in your hand drinks INK.burn times the oil.
    api.filter('oilBurn', (g, v) => (g.inInk?.() && g.carried() ? v * INK.burn : v));
    // A level with a night well draws wanderers more slowly: the ink is the pressure there.
    api.filter('wanderEvery', (g, v) => (g.inkLevel?.() ? (v * INK.wanderEvery) / WANDER_EVERY : v));
    // The Lore of Ruin entry this system makes findable (it was 'still to come').
    if (INK_ENABLED) api.addLore?.({ id: 'ink-burnt', name: 'Inkburn', text: 'Ink from a night well draws back from a lantern at Open or brighter, and fire burns it off the floor. A scroll of radiance clears it for good.',
      hint: 'Linger too long on one level and something comes up the wells.' });
  },
};
