// Entry point: build the content registry (base data + mods) and start the UI.
import { buildRegistry } from './game.js';
import { MONSTERS } from './data/monsters.js';
import { ITEMS } from './data/items.js';
import { PERKS } from './data/perks.js';
import { CALLINGS } from './data/callings.js';
import { ANCESTRIES } from './data/ancestries.js';
import mods from '../mods/index.js';
import { UI } from './ui.js';
import { registerOffline } from './offline.js';

{
  const reg = buildRegistry({ monsters: MONSTERS, items: ITEMS, perks: PERKS, callings: CALLINGS, ancestries: ANCESTRIES }, mods);
  const ui = new UI(reg);
  window.lanternfall = ui; // handy from the browser console when modding
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ save: ui.game && !ui.game.s.over ? ui.game.toJSON() : null }));
  const start = (data) => ui.boot(data?.save || null);
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
  // The published site keeps itself for offline play (src/offline.js); after load, so it never slows the first one.
  if (document.readyState === 'complete') registerOffline(); else addEventListener('load', () => registerOffline(), { once: true });
}
