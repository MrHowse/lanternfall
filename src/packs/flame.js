// The Line of the Flame and gutterlights: wiring. The behaviour is in
// src/flame.js (flameMethods), the rules in src/data/memories.js, and the
// lifetime store in src/chronicle.js.
export default {
  name: 'flame',
  setup(api) {
    api.on('levelStart', (g, info) => g.flameArrive?.(info));
    api.on('turn', (g) => g.flameTurn?.());
    api.on('kill', (g, m) => g.flameKill?.(m));
    const filter = api.filter || (() => {});
    // Gutterlights and stolen lanterns give light.
    filter('lightSources', (g, list) => (g.flameLights ? g.flameLights(list) : list));
    // Pressing g on a gutterlight.
    filter('interact', (g, done, x, y) => {
      if (done) return done;
      const gl = g.gutterAt?.(x, y);
      if (!gl) return done;
      g.offerGutter(gl); // prints its own line even when there is nothing left to do here
      return true;
    });
    // Miser's glow: shops pay more.
    filter('sellPrice', (g, mult) => mult * (g.memory?.('miser')?.apply.sell ?? 1));
    // Remembers the fall: falls hurt less.
    filter('playerDamage', (g, n, target, kind) => {
      const mem = g.memory?.('fall');
      if (!mem || target !== g.player || !/fall|collapse/i.test(String(kind || ''))) return n;
      return Math.max(1, Math.round(n * mem.apply.mult));
    });
    // Hates the hush: once per depth a snuff fails.
    filter('snuffFails', (g, fails) => fails || !!g.hushGuard?.());
  },
};
