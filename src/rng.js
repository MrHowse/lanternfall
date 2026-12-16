// Seeded random numbers. The state is one integer so a saved game can resume
// exactly where it left off.

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

export class Rng {
  constructor(state) {
    this.s = state >>> 0 || 1;
  }
  // mulberry32
  float() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(lo, hi) {
    return lo + Math.floor(this.float() * (hi - lo + 1));
  }
  chance(p) {
    return this.float() < p;
  }
  pick(arr) {
    return arr[Math.floor(this.float() * arr.length)];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.float() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  // Pick from a list using a weight function. Returns null when all weights are 0.
  weighted(list, weightOf) {
    let total = 0;
    const w = list.map((x) => {
      const v = Math.max(0, weightOf(x));
      total += v;
      return v;
    });
    if (total <= 0) return null;
    let r = this.float() * total;
    for (let i = 0; i < list.length; i++) {
      r -= w[i];
      if (r < 0) return list[i];
    }
    return list[list.length - 1];
  }
  // Dice strings like "2d6", "1d4+2", or plain numbers.
  roll(dice) {
    if (typeof dice === 'number') return dice;
    const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(dice.trim());
    if (!m) return Number(dice) || 0;
    let total = Number(m[3] || 0);
    for (let i = 0; i < Number(m[1]); i++) total += this.int(1, Number(m[2]));
    return total;
  }
}

export function diceRange(dice) {
  if (typeof dice === 'number') return [dice, dice];
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(dice.trim());
  if (!m) return [0, 0];
  const n = Number(m[1]), s = Number(m[2]), b = Number(m[3] || 0);
  return [n + b, n * s + b];
}

// What a blow does before armour, lowest and highest, as the side panel, the
// character sheet and the pack's compare line show it: the weapon's dice plus
// stats().dmgBonus, never below 1 (attack() floors a landed blow at 1).
export const blowRange = (st) => diceRange(st.dice).map((v) => Math.max(1, v + st.dmgBonus));
