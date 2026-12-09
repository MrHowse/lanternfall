// The roots pack: Rootward (roadmap group 5). Registers the district's map
// generator (src/gen/rootward.js) and wires what the roots do (src/roots.js,
// numbers in src/data/roots.js) into the shared events and filters, the way
// any mod would.
import { rootward } from '../gen/rootward.js';

export default {
  name: 'roots',
  setup(api) {
    api.addGenerator('rootward', rootward);
    // Every turn: roots beside burning ground catch.
    api.on('turn', (g) => g.rootsTurn?.());
    // First arrival: the hollows are sealed. A return: burnt roots grow back.
    api.on('levelStart', (g, info) => g.rootArrive?.(info));
    api.on('leaveLevel', (g) => g.rootLeave?.());
    // Walking into a root wall says what it is; g beside one sets it alight.
    api.filter('bump', (g, done, x, y) => done || (g.rootBump ? g.rootBump(x, y) : false));
    api.filter('interact', (g, done, x, y) => (g.rootInteract ? g.rootInteract(done, x, y) : done));
    // The Lore of Ruin entries this system makes findable.
    api.addLore?.({ id: 'root-fire', name: 'Root fire', text: 'Rootward’s roots burn. Fire on the floor beside them finds them, and so does your lantern held close, and a burning root wall burns on through the rest of itself.',
      hint: 'Roots are patient. Leave them long enough and they will be as they were.' });
    api.addLore?.({ id: 'regrowth', name: 'Regrowth', text: 'Burnt roots grow back while you are away. A way you burnt open may be shut when you return, and a hollow you emptied sealed again.',
      hint: 'Something has been sealing the best things in Rootward behind its roots.' });
  },
};
