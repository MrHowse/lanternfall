// The sound table. Every sound in Lanternfall is made in code, at the moment it
// plays, from one of these small recipes: no audio files. src/audio.js reads it.
//
// A recipe is { type, ...params }. The four types:
//   tone   one oscillator gliding from `freq` to `to` (Hz). wave: 'sine' |
//          'triangle' | 'square' | 'sawtooth'. Optional `wobble` (Hz) and `depth`
//          (fraction of pitch) add a slow vibrato, `lp` puts a lowpass on it.
//   noise  a burst of noise. color: 'white' | 'pink' | 'brown'. filter: 'lowpass' |
//          'bandpass' | 'highpass' at `freq` (sweeping to `to` if given), q.
//          `stutter` (count) chops it into a guttering on-off pattern.
//   chord  several sine-ish voices at `freqs` (Hz), started `step` seconds apart
//          (0 = together), each scaled by `gains` if given.
//   pluck  a plucked-string note (or several, `step` apart): a bright attack that
//          darkens as it dies. `bright` is the starting filter cutoff.
// Shared params: dur (seconds, at most 3), gain (peak, at most 0.2; the shipped
// sounds stay under 0.15), attack (seconds), delay (seconds), rev (reverb send,
// 0-1), pan (-1..1). `also: [recipe, ...]` layers more recipes on top.
//
// FX_SOUNDS maps a game effect (an entry the engine pushes to game.fx, by its
// `t`) to a sound key; EVENT_SOUNDS maps a game event (game.emit) to one. Later
// features and mods add their own entries to all three tables.

export const SOUND_TYPES = ['tone', 'noise', 'chord', 'pluck'];
export const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
export const NOISE_COLOURS = ['white', 'pink', 'brown'];
export const FILTERS = ['lowpass', 'bandpass', 'highpass'];
// Hard limits the test holds every recipe to.
export const LIMITS = { gain: 0.2, dur: 3, delay: 2, freqMin: 20, freqMax: 20000 };

export const SOUNDS = {
  // Footsteps: only on rubble (step) and in water (splash).
  step: { type: 'noise', color: 'white', filter: 'bandpass', freq: 1100, q: 1.4, dur: 0.045, gain: 0.05 },
  splash: { type: 'noise', color: 'white', filter: 'bandpass', freq: 1500, to: 600, q: 1.1, dur: 0.2, attack: 0.01, gain: 0.05,
    also: [{ type: 'tone', wave: 'sine', freq: 950, to: 420, dur: 0.07, gain: 0.014, delay: 0.03 }] },

  // Fighting.
  hit: { type: 'noise', color: 'pink', filter: 'lowpass', freq: 1400, to: 300, dur: 0.07, gain: 0.1,
    also: [{ type: 'tone', wave: 'triangle', freq: 190, to: 80, dur: 0.1, gain: 0.08 }] },
  crit: { type: 'noise', color: 'pink', filter: 'lowpass', freq: 2400, to: 300, dur: 0.1, gain: 0.12,
    also: [{ type: 'tone', wave: 'square', freq: 330, to: 70, dur: 0.16, gain: 0.05, lp: 1800 },
      { type: 'tone', wave: 'sine', freq: 1250, to: 1180, dur: 0.18, gain: 0.025, delay: 0.01 }] },
  hurt: { type: 'tone', wave: 'sawtooth', freq: 150, to: 55, dur: 0.2, gain: 0.1, lp: 900,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 500, dur: 0.14, gain: 0.08 }] },
  miss: { type: 'noise', color: 'white', filter: 'highpass', freq: 2600, to: 1100, dur: 0.1, attack: 0.035, gain: 0.04 },
  kill: { type: 'tone', wave: 'triangle', freq: 260, to: 50, dur: 0.34, gain: 0.09,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 700, to: 120, dur: 0.26, gain: 0.07 }] },
  drain: { type: 'tone', wave: 'sine', freq: 620, to: 150, dur: 0.42, gain: 0.05, wobble: 9, depth: 0.04 },

  // Things you find.
  pickup: { type: 'pluck', freqs: [880, 1320], step: 0.05, dur: 0.22, gain: 0.06, bright: 4200 },
  gold: { type: 'pluck', freqs: [1568, 2093], step: 0.07, dur: 0.3, gain: 0.06, bright: 7000, rev: 0.15 },
  level: { type: 'chord', wave: 'triangle', freqs: [523, 659, 784, 1046], step: 0.09, dur: 0.4, gain: 0.09, rev: 0.3 },
  boon: { type: 'chord', wave: 'sine', freqs: [659, 880, 1109], step: 0.12, dur: 1.2, gain: 0.04, rev: 0.5 },
  heal: { type: 'chord', wave: 'sine', freqs: [523, 784], step: 0.1, dur: 0.6, gain: 0.03, rev: 0.3 },

  // The dungeon.
  door: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 180, q: 4, dur: 0.13, gain: 0.14,
    also: [{ type: 'tone', wave: 'sine', freq: 125, to: 88, dur: 0.11, gain: 0.06 }] },
  stairs: { type: 'tone', wave: 'sine', freq: 440, to: 110, dur: 0.85, gain: 0.08, rev: 0.3,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 600, to: 150, dur: 0.7, attack: 0.1, gain: 0.05 }] },
  trap: { type: 'tone', wave: 'square', freq: 1320, to: 1300, dur: 0.18, gain: 0.04, lp: 3000,
    also: [{ type: 'tone', wave: 'square', freq: 990, to: 980, dur: 0.18, gain: 0.04, lp: 3000, delay: 0.12 }] },
  spot: { type: 'tone', wave: 'sine', freq: 1480, to: 1460, dur: 0.18, gain: 0.025 },
  dust: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 500, to: 150, dur: 0.6, attack: 0.02, gain: 0.08 },
  shatter: { type: 'noise', color: 'white', filter: 'highpass', freq: 3000, dur: 0.26, gain: 0.07,
    also: [{ type: 'chord', wave: 'sine', freqs: [2637, 3136, 3951], step: 0.025, dur: 0.22, gain: 0.02 }] },

  // Magic.
  zap: { type: 'tone', wave: 'sawtooth', freq: 1100, to: 140, dur: 0.3, gain: 0.05, lp: 3200,
    also: [{ type: 'noise', color: 'white', filter: 'bandpass', freq: 2000, q: 2, dur: 0.22, gain: 0.03 }] },
  blink: { type: 'tone', wave: 'sine', freq: 300, to: 2200, dur: 0.16, gain: 0.04, rev: 0.3 },
  summon: { type: 'tone', wave: 'sine', freq: 180, to: 520, dur: 0.6, attack: 0.3, gain: 0.04, rev: 0.4 },
  radiance: { type: 'chord', wave: 'sine', freqs: [784, 988, 1175], step: 0, dur: 1.1, attack: 0.2, gain: 0.03, rev: 0.6 },

  // Endings.
  death: { type: 'tone', wave: 'sawtooth', freq: 220, to: 36, dur: 2.4, attack: 0.02, gain: 0.12, lp: 700, rev: 0.4 },
  win: { type: 'chord', wave: 'triangle', freqs: [392, 523, 659, 784, 1046], step: 0.14, dur: 1.4, gain: 0.06, rev: 0.5 },

  // The lantern.
  shutter: { type: 'tone', wave: 'sine', freq: 2400, to: 2385, dur: 0.28, gain: 0.05,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 2800, dur: 0.018, gain: 0.06 },
      { type: 'noise', color: 'pink', filter: 'bandpass', freq: 900, q: 3, dur: 0.03, gain: 0.04, delay: 0.012 }] },
  // Played a little higher for each brighter setting (the rate is worked out in Audio.forward).
  dial: { type: 'tone', wave: 'sine', freq: 1700, to: 1690, dur: 0.16, gain: 0.03,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 3500, dur: 0.012, gain: 0.025 }] },
  lanternSet: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 320, dur: 0.09, gain: 0.13,
    also: [{ type: 'tone', wave: 'triangle', freq: 115, to: 70, dur: 0.12, gain: 0.08 },
      { type: 'noise', color: 'pink', filter: 'bandpass', freq: 1300, q: 0.8, dur: 0.7, attack: 0.28, gain: 0.035, delay: 0.05 }] },
  lowOil: { type: 'chord', wave: 'sine', freqs: [660, 523], step: 0.2, dur: 0.26, gain: 0.06 },
  gutter: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 700, q: 1.5, dur: 0.8, gain: 0.06, stutter: 7 },
  // Your flame shudders when something it remembers is near: a low, trembling breath.
  shudder: { type: 'tone', wave: 'triangle', freq: 98, to: 82, dur: 0.9, attack: 0.15, gain: 0.06, lp: 500, wobble: 11, depth: 0.08,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 380, dur: 0.6, attack: 0.1, gain: 0.04, stutter: 9 }] },
  // A noise the engine makes on purpose (contracts: 'noise' fx). Silent by default:
  // the shapes on screen are enough. Give it a gain to hear it.
  noise: { type: 'noise', color: 'white', filter: 'lowpass', freq: 800, dur: 0.01, gain: 0 },

  // Reserved for later features.
  callout: { type: 'tone', wave: 'triangle', freq: 880, to: 875, dur: 0.14, gain: 0.03, rev: 0.2,
    also: [{ type: 'tone', wave: 'sine', freq: 1320, to: 1315, dur: 0.12, gain: 0.018, delay: 0.05 }] },
  // One low bell: inharmonic partials 1, 2.76 and 5.4 with a long decay.
  card: { type: 'chord', wave: 'sine', freqs: [196, 541, 1058], gains: [1, 0.45, 0.22], step: 0, dur: 2.8, gain: 0.07, rev: 0.5 },
  knock: { type: 'tone', wave: 'sine', freq: 1150, to: 1110, dur: 0.4, gain: 0.07, rev: 0.75,
    also: [{ type: 'noise', color: 'pink', filter: 'bandpass', freq: 900, q: 2, dur: 0.03, gain: 0.06 }] },
  flash: { type: 'noise', color: 'white', filter: 'highpass', freq: 1500, to: 6000, dur: 0.45, attack: 0.02, gain: 0.07,
    also: [{ type: 'tone', wave: 'sine', freq: 1800, to: 3600, dur: 0.3, gain: 0.03, rev: 0.4 }] },
  lance: { type: 'tone', wave: 'sawtooth', freq: 1400, to: 480, dur: 0.38, gain: 0.05, lp: 4000,
    also: [{ type: 'noise', color: 'white', filter: 'bandpass', freq: 3000, q: 1.5, dur: 0.3, gain: 0.04 }] },
  // A rising scrape: something winding up a heavy blow.
  tell: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 380, to: 1900, q: 6, dur: 0.5, attack: 0.32, gain: 0.07 },
  // A low creak, as the dark leans in.
  ink: { type: 'tone', wave: 'sawtooth', freq: 72, to: 56, dur: 1.0, attack: 0.25, gain: 0.06, lp: 320, wobble: 3.5, depth: 0.05 },
  kindle: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 300, to: 1400, dur: 0.7, attack: 0.25, gain: 0.07,
    also: [{ type: 'pluck', freqs: [392, 587], step: 0.12, dur: 0.9, gain: 0.03, bright: 2500, rev: 0.4, delay: 0.25 }] },
  echo: { type: 'chord', wave: 'sine', freqs: [330, 415, 494], step: 0.2, dur: 1.6, attack: 0.3, gain: 0.025, rev: 0.8 },
  unweave: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 2400, to: 300, q: 2, dur: 0.9, attack: 0.6, gain: 0.06, rev: 0.4 },
  // Wave 3: landmarks and lamps.
  // An oil barrel going up (or the bellows): a deep thump under a rush of flame.
  boom: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 900, to: 90, dur: 1.1, attack: 0.005, gain: 0.14,
    also: [{ type: 'tone', wave: 'sine', freq: 70, to: 32, dur: 0.7, gain: 0.12 },
      { type: 'noise', color: 'pink', filter: 'bandpass', freq: 700, to: 2200, q: 0.8, dur: 0.9, attack: 0.15, gain: 0.04, delay: 0.08 }] },
  // The Drowned Belfry's bell: a bigger, lower cousin of the card bell.
  bell: { type: 'chord', wave: 'sine', freqs: [147, 406, 794, 1190], gains: [1, 0.5, 0.25, 0.12], step: 0, dur: 3, gain: 0.09, rev: 0.7 },
  // Water let out or in by a lever.
  sluice: { type: 'noise', color: 'pink', filter: 'lowpass', freq: 1200, to: 400, dur: 2.2, attack: 0.4, gain: 0.07,
    also: [{ type: 'tone', wave: 'square', freq: 110, to: 104, dur: 0.18, gain: 0.03, lp: 900 }] },
  // Iron dragged on stone: a shoved barrel, a rope hauled up a shaft.
  scrape: { type: 'noise', color: 'white', filter: 'bandpass', freq: 520, to: 380, q: 3, dur: 0.35, attack: 0.04, gain: 0.06, stutter: 6 },
  // The lamp line taking you: a rising hum along the wire.
  // A city lamp catching all at once: a soft whump of air, then a bright, rising chord.
  firstLight: { type: 'noise', color: 'pink', filter: 'lowpass', freq: 220, to: 2600, dur: 0.6, attack: 0.03, gain: 0.08,
    also: [{ type: 'chord', wave: 'sine', freqs: [392, 494, 587, 784], step: 0.05, dur: 1.8, attack: 0.08, gain: 0.04, rev: 0.6, delay: 0.08 }] },
  lineHum: { type: 'tone', wave: 'triangle', freq: 110, to: 440, dur: 1.4, attack: 0.4, gain: 0.05, lp: 1600, wobble: 6, depth: 0.03, rev: 0.4 },
};

// game.fx entry type -> sound key. A few types pick a variant in src/audio.js
// (dmg: hit, crit or hurt; death: kill or death; move: only your own steps on
// rubble or water; pickup: gold when your purse grew; callout: louder at tier 3).
export const FX_SOUNDS = {
  dmg: 'hit', miss: 'miss', pickup: 'pickup', levelup: 'level', level: 'stairs', death: 'kill',
  splash: 'shatter', bolt: 'zap', beam: 'zap', door: 'door', win: 'win', move: 'step',
  trap: 'trap', spot: 'spot', drain: 'drain', dust: 'dust', blink: 'blink', summon: 'summon',
  radiance: 'radiance', boon: 'boon', heal: 'heal',
  // Effects later features add (contracts, section 7).
  noise: 'noise', callout: 'callout', card: 'card', flash: 'flash', lance: 'lance', tell: 'tell',
  ripple: 'knock', ink: 'ink', kindle: 'kindle', echo: 'echo', unweave: 'unweave',
  // Wave 2: a telegraphed blow landing (src/tells.js).
  tellHit: 'dust',
  // The Chronicle (src/flame.js): a gutterlight choice, a dread shudder, the ember trail.
  gutter: 'gutter', shudder: 'shudder', ember: 'kindle',
  // A city lamp catching (src/lamps.js).
  firstLight: 'firstLight',
};

// game event -> sound key. Only events with no sounding fx of their own are
// listed, so nothing plays twice (setting the lantern down pushes a kindle fx
// marked lanternSet, which src/audio.js leaves silent).
export const EVENT_SOUNDS = {
  lanternSet: 'lanternSet',
  lanternTaken: 'lanternSet',
  lampLine: 'lineHum', // riding the lamp line, either way (src/lamps.js)
};

// A 'noise' fx is silent unless its kind (game.noise(x, y, r, kind)) is listed
// here. Only kinds with no sounding fx of their own are listed.
export const NOISE_SOUNDS = {
  burst: 'boom', // an oil barrel going up, the Bellows Gallery (src/landmarks.js)
  bell: 'bell', // the Drowned Belfry
  sluice: 'sluice', // Lock-gate Three, the Old Cistern
  shove: 'scrape', rope: 'scrape', // a shoved barrel, the Well-shaft's bucket
};

// Sound keys the code in src/audio.js picks as variants (kept here so the test
// can check they exist).
export const VARIANT_SOUNDS = ['hit', 'crit', 'hurt', 'kill', 'death', 'step', 'splash', 'gold', 'pickup', 'shutter', 'dial', 'lowOil', 'gutter', 'callout'];
