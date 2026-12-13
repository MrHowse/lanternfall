// Exercise 3: a landmark. One solution.
export default {
  name: 'Exercise 3: a landmark',
  setup(api) {
    api.addLandmark({
      id: 'lamplighters_rest', name: 'The Lamplighters’ Rest', district: 'cellarways', chance: 0.5,
      map: [
        '#########',
        '#ш..b..ш#',
        '+.......+',
        '#.......#',
        '####+####',
      ],
      // The bench is a prop on a pillar tile, so you walk into it (or press g beside it).
      legend: { b: { tile: 'PILLAR', prop: 'bench' } },
      props: {
        bench: { glyph: 'π', colour: '#c8a070', name: 'lamplighters’ bench',
          desc: 'A worn oak bench where the lamplighters rested between rounds.' },
      },
      found: 'A little room with two braziers still lit, and a bench by the wall.',
      interact: {
        b(game, x, y, lm) {
          if (lm.state.rested) { game.msg('The bench has given what rest it had.', 'dim'); return false; }
          lm.state.rested = true;
          game.heal(game.player, 5);
          game.msg('You sit on the lamplighters’ bench for a moment, and feel a little better.', 'good');
          return true;
        },
      },
    });
  },
};
