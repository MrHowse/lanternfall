// The Warden's long memory (long game III, roadmap group 10): opt-in tiers
// after a win. An engine mixin (no DOM): tierMethods is mixed into
// Game.prototype at the bottom of game.js. The numbers and words are
// src/data/warden-tiers.js; the filters that add a tier's slots are
// src/packs/warden-tiers.js; the Warden itself wakes in src/lamps.js.
//
// Run state (plain JSON, saved with the run; both absent at tier 0, so a tier 0
// descent's state is what it always was):
//   s.tier       the tier this descent is played at (1..TIER_MAX)
//   s.tierLamps  at tier 3: the depths whose lamp the register shows relit last
//                night (chron.flags.lamps[d].lastNight === chron.night when the
//                descent began)
//
// Chronicle: chron.wardenTier = { open, best } (src/chronicle.js, version 6).
// The 'win' event carries the tier ({ t: 'win', calling, tier }); registerTierWin
// opens the next tier and keeps the best one won at.
import { registerChronicleReducer } from './chronicle.js';
import { LAMP_DEPTHS } from './data/lamps.js';
import { WARDEN_MEMORY_MAX } from './data/warden-memory.js';
import { TIER, TIER_MAX, TIER_TEXT, clampTier, cleanTier } from './data/warden-tiers.js';

export const tierMethods = {
  // Called at the end of chronStart (src/flame.js), once s.chron is set.
  // opts.tier: the tier asked for (the build's). It is clamped to what the
  // Chronicle has opened; today's descent and a walked road are always 0.
  tierStart(opts = {}) {
    const s = this.s;
    delete s.tier; delete s.tierLamps;
    if (s.daily || s.walk) return;
    const open = cleanTier(s.chron?.wardenTier, s.chron?.totals?.wins).open;
    const tier = Math.min(clampTier(opts.tier), open);
    if (!tier) return;
    s.tier = tier;
    if (tier >= 3) {
      const reg = s.chron?.flags?.lamps, night = s.chron?.night;
      const last = [];
      if (reg && typeof reg === 'object' && night > 0) {
        for (let d = LAMP_DEPTHS[0]; d <= LAMP_DEPTHS[1]; d++) if (reg[d]?.lastNight === night) last.push(d);
      }
      s.tierLamps = last;
    }
  },

  // The tier this descent is played at (0 when none).
  wardenTier() { return this.s?.tier || 0; },

  // The ids the Warden remembers on waking, oldest first: the last
  // 'wardenMemoryMax' winners (WARDEN_MEMORY_MAX at tier 0), through the
  // 'wardenMemory' filter (src/packs/warden-tiers.js pads it at tier 1 and up).
  // On a walked road or Today's descent the Warden remembers nobody: everyone
  // plays that night alike.
  wardenMemoryList() {
    if (this.s?.walk || this.s?.daily) return [];
    const stored = Array.isArray(this.s?.chron?.wardenMemory) ? this.s.chron.wardenMemory : [];
    const max = Math.max(0, Math.floor(Number(this.ask('wardenMemoryMax', WARDEN_MEMORY_MAX)) || 0));
    const list = max ? stored.slice(-max) : [];
    const out = this.ask('wardenMemory', list, { max, stored });
    return Array.isArray(out) ? out : list;
  },

  // Lamps lit this descent that thin the Warden: all of them, but at tier 3 none
  // on a depth relit last night (s.tierLamps). Emberwell's glow and the lamp
  // line still count every lamp (lampsLit).
  wardenLamps() {
    const s = this.s;
    if (!(s?.tier >= 3) || !s.tierLamps?.length) return this.lampsLit();
    return Object.keys(s.lamps || {}).filter((d) => !s.tierLamps.includes(Number(d))).length;
  },

  // How many lamps lit this descent the Warden takes no notice of (tier 3).
  wardenIgnoredLamps() { return this.lampsLit() - this.wardenLamps(); },
};

// The score for a descent at `tier`: TIER.scoreStep more a tier.
export function tierScore(score, tier) {
  const k = clampTier(tier);
  return k ? Math.round(score * (1 + TIER.scoreStep * k)) : score;
}

// ---------- the Chronicle ----------
// A win at tier k opens tier k + 1 (at most TIER_MAX); any win opens tier 1.
// It returns the Night card line when a tier opens.
export function registerTierWin(c, e) {
  const was = cleanTier(c.wardenTier, (c.totals?.wins || 0) - 1);
  const tier = clampTier(e?.tier);
  const open = Math.max(was.open, Math.min(TIER_MAX, tier + 1));
  c.wardenTier = { open, best: Math.max(was.best, tier) };
  return open > was.open ? TIER_TEXT.opens(open) : null;
}
registerChronicleReducer('win', registerTierWin);
