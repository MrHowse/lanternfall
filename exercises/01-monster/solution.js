// Exercise 1: a monster. One solution (there are many).
export default {
  name: 'Exercise 1: a monster',
  setup(api) {
    api.addMonster({
      id: 'lampmoth', name: 'lamp moth', glyph: 'm', colour: '#f0e0a0',
      hp: 3, atk: '1d2', acc: 50, dodge: 30, armour: 0, speed: 130, xp: 1,
      depth: [2, 5], freq: 6, pack: [2, 3], erratic: 0.4, photic: 'moth',
      desc: 'A pale moth as big as your hand, drawn to any flame.',
    });
  },
};
