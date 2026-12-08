// An example mod. It shows the three things a mod can do:
//   1. add new things (monsters, items, perks)
//   2. change existing things
//   3. react to events (levelStart, turn, kill, pickup, death, win, newRun)
// See MODDING.md for every field.

export default {
  name: 'Example: the mossback and the lucky coin',
  setup(api) {
    // 1. A new monster: slow, tough, harmless unless you corner it.
    api.addMonster({
      id: 'mossback', name: 'mossback tortoise', glyph: 't', colour: '#7fbf6a',
      hp: 20, atk: '1d4', acc: 50, dodge: 0, armour: 4, speed: 50, xp: 6,
      depth: [2, 9], freq: 3, sleep: 0.9, flee: 0.5,
      desc: 'Moss grows thick on its shell. It would rather be left alone.',
    });

    // A new item: a charm that makes you luckier at finding gold.
    api.addItem({
      id: 'lucky_coin', kind: 'charm', name: 'lucky coin', glyph: '=', colour: '#ffe066',
      dodge: 4, depth: [1, 15], freq: 1,
      desc: '+4 dodge, and gold piles are bigger while you wear it.',
    });

    // 2. Change something that already exists: bats are now a little sturdier.
    api.editMonster('bat', { hp: 4 });

    // 3. React to an event: the lucky coin doubles each gold pile on a new level
    //    (not the town, and not again when you come back to a level).
    api.on('levelStart', (game, info) => {
      const charm = game.equipped('charm');
      if (!charm || charm.type !== 'lucky_coin' || info.revisit || game.s.depth === 0) return;
      for (const it of game.s.items) if (it.type === 'gold') it.qty *= 2;
      game.msg('Your lucky coin feels warm. There is more gold down here.', 'loot');
    });
  },
};
