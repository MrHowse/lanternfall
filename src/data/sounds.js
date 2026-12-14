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
// 0-1), pan (-1..1), vary (0-0.5: each play picks a pitch up to this fraction
// either way, and a touch softer, so a sound heard a hundred times a descent
// never repeats exactly). `also: [recipe, ...]` layers more recipes on top.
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
  // Lightview (key w, src/ui-lightview.js): a lens clicked over the lantern glass and a
  // soft glassy ring. The UI plays it a little lower when Lightview goes off.
  lightview: { type: 'chord', wave: 'sine', freqs: [1320, 1980], gains: [1, 0.5], step: 0.04, dur: 0.35, gain: 0.03, rev: 0.3,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 3200, dur: 0.015, gain: 0.03 }] },
  // A lens (src/data/lenses.js) fitted over the lantern glass, or taken off: a
  // glassy click and a short bright ring. src/audio.js plays it lower when it comes off.
  lens: { type: 'chord', wave: 'triangle', freqs: [1760, 2640], gains: [1, 0.4], step: 0.03, dur: 0.25, gain: 0.035, rev: 0.25,
    also: [{ type: 'noise', color: 'white', filter: 'bandpass', freq: 4200, q: 3, dur: 0.02, gain: 0.04 }] },
  // A ring slipped onto a finger, or off it (src/game.js toggleEquip, two ring
  // slots): a small dry metal tink, higher and shorter than a lens. Lower when it comes off.
  ring: { type: 'chord', wave: 'sine', freqs: [2349, 3520], gains: [1, 0.3], step: 0.02, dur: 0.16, gain: 0.03, rev: 0.15,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 5000, dur: 0.01, gain: 0.025 }] },
  // A charm's chain drawn over your head, or off it (src/game.js toggleEquip): a
  // soft run of small links, lower and longer than a ring. Lower again when it comes off.
  charm: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 3200, to: 2400, q: 4, dur: 0.18, attack: 0.01, gain: 0.03, stutter: 5, vary: 0.1,
    also: [{ type: 'tone', wave: 'sine', freq: 1568, to: 1480, dur: 0.12, gain: 0.015, rev: 0.1 }] },
  // The ferryman's token turning a killing blow back (src/charms.js): a coin set
  // down on stone, and a long, low swell of dark water closing and letting go.
  ferry: { type: 'chord', wave: 'sine', freqs: [1175, 1760], gains: [1, 0.35], step: 0.04, dur: 0.5, gain: 0.04, rev: 0.6,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 220, to: 700, dur: 1.4, attack: 0.4, delay: 0.15, gain: 0.07 },
      { type: 'tone', wave: 'sine', freq: 55, to: 82, dur: 1.2, attack: 0.3, delay: 0.2, gain: 0.04 }] },
  // Light curses (src/curses.js): cursed gear taking hold (a sour, sinking pair of
  // low notes a semitone apart, with a dry grip of noise; also when it refuses to
  // come off), and a curse lifted (a cold weight letting go: a soft rising pair).
  curse: { type: 'chord', wave: 'triangle', freqs: [196, 207.7], gains: [1, 0.8], step: 0.0, dur: 0.6, gain: 0.05, rev: 0.35, lp: 1400,
    also: [{ type: 'tone', wave: 'sine', freq: 330, to: 150, dur: 0.5, gain: 0.03, delay: 0.05 },
      { type: 'noise', color: 'brown', filter: 'lowpass', freq: 600, dur: 0.12, gain: 0.03 }] },
  uncurse: { type: 'chord', wave: 'sine', freqs: [523, 784], gains: [1, 0.6], step: 0.08, dur: 0.7, gain: 0.035, rev: 0.45,
    also: [{ type: 'tone', wave: 'sine', freq: 300, to: 620, dur: 0.5, gain: 0.02 }] },
  // Staves and spell scrolls (src/staves.js): a staff gathering a charge back (a
  // low woody knock and a soft rising hum), a hood of dark thrown over something
  // (a muffled falling breath), and a surge of water (a rushing wash with a thud).
  staff: { type: 'tone', wave: 'sine', freq: 220, to: 330, dur: 0.45, attack: 0.06, gain: 0.03, rev: 0.3,
    also: [{ type: 'noise', color: 'brown', filter: 'bandpass', freq: 500, q: 3, dur: 0.05, gain: 0.03 }] },
  hood: { type: 'noise', color: 'pink', filter: 'lowpass', freq: 900, to: 200, dur: 0.5, attack: 0.04, gain: 0.04,
    also: [{ type: 'tone', wave: 'sine', freq: 180, to: 90, dur: 0.4, gain: 0.025 }] },
  surge: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 600, to: 1600, q: 0.8, dur: 0.7, attack: 0.08, gain: 0.06,
    also: [{ type: 'tone', wave: 'sine', freq: 90, to: 50, dur: 0.3, gain: 0.04 }] },
  // Brews, scrolls and wands (the variety sweep, item 6, src/brews.js). Mossmilk
  // (a soft warm rising pair), bell-bronze (a small bell struck once), gall (a
  // sour gurgle), quenching (water hissing on flame), canal water (a slow wash
  // that fades out), a lamplit mark (a bright glassy ping), a lullaby (three slow
  // falling notes), knowing (a clear high chime), the kiln-mark (an anvil's ring),
  // fright (a thin rising shriek) and quickening (a fast rising tick).
  mend: { type: 'chord', wave: 'sine', freqs: [392, 494], gains: [1, 0.7], step: 0.12, dur: 0.7, attack: 0.08, gain: 0.03, rev: 0.4 },
  bronze: { type: 'chord', wave: 'triangle', freqs: [440, 1122, 2068], gains: [1, 0.45, 0.2], step: 0, dur: 1.1, gain: 0.04, rev: 0.4 },
  gall: { type: 'noise', color: 'brown', filter: 'bandpass', freq: 400, to: 250, q: 3, dur: 0.35, gain: 0.05, stutter: 6,
    also: [{ type: 'tone', wave: 'triangle', freq: 160, to: 110, dur: 0.3, gain: 0.03 }] },
  quench: { type: 'noise', color: 'white', filter: 'highpass', freq: 2600, to: 1400, dur: 0.6, attack: 0.02, gain: 0.05,
    also: [{ type: 'noise', color: 'pink', filter: 'lowpass', freq: 500, dur: 0.15, gain: 0.03 }] },
  forget: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 800, to: 300, q: 1, dur: 1.2, attack: 0.3, gain: 0.04,
    also: [{ type: 'tone', wave: 'sine', freq: 330, to: 220, dur: 1, attack: 0.2, gain: 0.015 }] },
  mark: { type: 'tone', wave: 'sine', freq: 1760, to: 1700, dur: 0.25, gain: 0.03, rev: 0.3,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 4000, dur: 0.02, gain: 0.02 }] },
  lull: { type: 'chord', wave: 'sine', freqs: [659, 587, 494], step: 0.28, dur: 1, gain: 0.035, rev: 0.5 },
  know: { type: 'chord', wave: 'sine', freqs: [1047, 1568], gains: [1, 0.5], step: 0.06, dur: 0.6, gain: 0.03, rev: 0.4 },
  temper: { type: 'chord', wave: 'triangle', freqs: [880, 1320, 2200], gains: [1, 0.5, 0.25], step: 0, dur: 0.8, gain: 0.04, rev: 0.3,
    also: [{ type: 'noise', color: 'white', filter: 'bandpass', freq: 2500, q: 2, dur: 0.04, gain: 0.05 }] },
  dread: { type: 'tone', wave: 'sawtooth', freq: 600, to: 1400, dur: 0.4, attack: 0.05, gain: 0.03, lp: 2500, wobble: 13, depth: 0.05 },
  quicken: { type: 'pluck', freqs: [500, 750, 1000, 1500], step: 0.04, dur: 0.07, gain: 0.025, bright: 2500 },
  // The Inkdark (src/inkdark.js): ink drawing back from your light (a soft hiss
  // falling away), and ink burning off the floor (a dry crackle over a sigh).
  inkBack: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 1400, to: 500, q: 2, dur: 0.45, attack: 0.05, gain: 0.035 },
  inkBurn: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 1800, to: 300, dur: 0.6, attack: 0.01, gain: 0.07,
    also: [{ type: 'tone', wave: 'sine', freq: 140, to: 60, dur: 0.5, gain: 0.03 }] },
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
  // A city lamp catching all at once: a soft whump of air, then a bright, rising chord.
  firstLight: { type: 'noise', color: 'pink', filter: 'lowpass', freq: 220, to: 2600, dur: 0.6, attack: 0.03, gain: 0.08,
    also: [{ type: 'chord', wave: 'sine', freqs: [392, 494, 587, 784], step: 0.05, dur: 1.8, attack: 0.08, gain: 0.04, rev: 0.6, delay: 0.08 }] },
  // The lamp line taking you: a rising hum along the wire.
  lineHum: { type: 'tone', wave: 'triangle', freq: 110, to: 440, dur: 1.4, attack: 0.4, gain: 0.05, lp: 1600, wobble: 6, depth: 0.03, rev: 0.4 },

  // Small and constant: these come every turn of a fight, so they stay short,
  // quiet and a little different each time.
  // A body meeting a body: the scuff under every melee blow (the hit or miss rings on top).
  // Surfaces (src/surfaces.js): oil catching with a soft whump, fire dying to a hiss of smoke.
  ignite: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 180, to: 1600, dur: 0.55, attack: 0.04, gain: 0.09, vary: 0.1,
    also: [{ type: 'noise', color: 'pink', filter: 'bandpass', freq: 2400, q: 1.2, dur: 0.4, delay: 0.12, gain: 0.025, stutter: 5 }] },
  smoke: { type: 'noise', color: 'pink', filter: 'highpass', freq: 1800, to: 900, dur: 0.7, attack: 0.2, gain: 0.025, vary: 0.12 },
  // Oil tipped out of the lantern (key p): a short glug onto stone.
  spill: { type: 'noise', color: 'brown', filter: 'bandpass', freq: 520, to: 260, q: 2.5, dur: 0.4, attack: 0.02, gain: 0.07, stutter: 4, vary: 0.1,
    also: [{ type: 'tone', wave: 'sine', freq: 320, to: 180, dur: 0.12, gain: 0.02, delay: 0.05 }] },
  // The Wickworks (src/works.js). The bellows drawing breath before a blast: a
  // slow, rising wheeze of air through the grates.
  bellowsDraw: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 260, to: 900, q: 1.6, dur: 1.1, attack: 0.7, gain: 0.06, vary: 0.08,
    also: [{ type: 'tone', wave: 'sawtooth', freq: 55, to: 70, dur: 1.0, attack: 0.6, gain: 0.03, lp: 260 }] },
  // The blast: a hard roar of flame up through the floor that sinks away.
  bellows: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 400, to: 2400, dur: 0.9, attack: 0.02, gain: 0.12, vary: 0.08,
    also: [{ type: 'noise', color: 'pink', filter: 'bandpass', freq: 1800, to: 500, q: 0.9, dur: 0.8, attack: 0.05, gain: 0.05, delay: 0.05 },
      { type: 'tone', wave: 'sine', freq: 62, to: 40, dur: 0.6, gain: 0.08 }] },
  // Warm oil glugging from a kiln's trough into your lantern.
  kilnOil: { type: 'noise', color: 'brown', filter: 'bandpass', freq: 380, to: 220, q: 4, dur: 0.6, attack: 0.03, gain: 0.07, stutter: 5,
    also: [{ type: 'pluck', freqs: [523, 659], step: 0.1, dur: 0.6, gain: 0.025, bright: 2200, rev: 0.3, delay: 0.35 }] },
  // Rootward (src/roots.js). Roots catching: a dry, popping crackle with a soft
  // whoosh under it, like green wood going up.
  rootBurn: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 2200, to: 900, q: 2, dur: 0.7, attack: 0.02, gain: 0.06, stutter: 7, vary: 0.12,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 300, to: 900, dur: 0.6, attack: 0.1, gain: 0.06 }] },
  // Burnt roots grown back while you were away: a slow creak of wood under strain.
  regrow: { type: 'tone', wave: 'sawtooth', freq: 70, to: 95, dur: 1.2, attack: 0.4, gain: 0.03, lp: 420, vary: 0.06,
    also: [{ type: 'noise', color: 'brown', filter: 'bandpass', freq: 500, to: 300, q: 5, dur: 1.0, attack: 0.3, gain: 0.04, stutter: 3, delay: 0.2 }] },
  // A goblin's tallow torch dropping into grease or oil (src/surfaces.js): a wooden
  // clatter on stone and a short gutter of flame (the 'ignite' whump follows).
  torch: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 1400, to: 700, q: 3, dur: 0.18, attack: 0.005, gain: 0.06, stutter: 3, vary: 0.12,
    also: [{ type: 'tone', wave: 'triangle', freq: 260, to: 170, dur: 0.1, gain: 0.03 }, { type: 'noise', color: 'brown', filter: 'lowpass', freq: 400, to: 1200, dur: 0.3, delay: 0.08, gain: 0.03 }] },
  // Lightning running out through water: a wet, buzzing crackle.
  conduct: { type: 'noise', color: 'white', filter: 'highpass', freq: 2200, to: 5200, dur: 0.5, attack: 0.01, gain: 0.06, stutter: 9, vary: 0.1,
    also: [{ type: 'tone', wave: 'sawtooth', freq: 120, to: 90, dur: 0.4, gain: 0.03, lp: 1800 }] },
  // Weapon arts (src/arts.js): a body thrown back onto stone (a heavier thud for a
  // wall or another body); the hook's iron catching and a drag across the floor.
  shove: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 320, to: 90, dur: 0.22, attack: 0.005, gain: 0.08, vary: 0.12,
    also: [{ type: 'tone', wave: 'sine', freq: 90, to: 50, dur: 0.18, gain: 0.04 }] },
  hook: { type: 'tone', wave: 'triangle', freq: 1320, to: 990, dur: 0.12, gain: 0.03, vary: 0.06,
    also: [{ type: 'noise', color: 'pink', filter: 'bandpass', freq: 700, to: 400, q: 1.5, dur: 0.3, delay: 0.06, gain: 0.04 }] },
  // Arms with a gift (src/arms.js): light flaring off a blade or a lampglass arrow
  // (a bright, short shimmer), and barbs tearing at what hit you (a dry rip).
  glint: { type: 'chord', wave: 'sine', freqs: [2637, 3951, 5274], gains: [1, 0.5, 0.25], step: 0.015, dur: 0.22, gain: 0.03, rev: 0.25,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 6000, dur: 0.05, gain: 0.02 }] },
  barb: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 1800, to: 900, q: 2.5, dur: 0.12, attack: 0.003, gain: 0.05, vary: 0.12, stutter: 4,
    also: [{ type: 'tone', wave: 'triangle', freq: 660, to: 440, dur: 0.08, gain: 0.02 }] },
  // Ice (src/ice.js): water freezing with a glassy crackle; ice giving way with a crack and a slop.
  freeze: { type: 'noise', color: 'white', filter: 'highpass', freq: 3200, to: 6000, dur: 0.6, attack: 0.02, gain: 0.04, stutter: 7, vary: 0.1,
    also: [{ type: 'tone', wave: 'sine', freq: 1760, to: 2349, dur: 0.35, gain: 0.025, rev: 0.5 }] },
  thaw: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 900, to: 300, q: 1.8, dur: 0.35, attack: 0.005, gain: 0.06, vary: 0.12,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 500, to: 200, dur: 0.4, delay: 0.1, gain: 0.04 }] },
  bump: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 260, to: 140, dur: 0.05, gain: 0.035, vary: 0.14 },
  // Something thrown or shot past you: a short swish of air.
  proj: { type: 'noise', color: 'white', filter: 'bandpass', freq: 2600, to: 900, q: 1.6, dur: 0.11, attack: 0.03, gain: 0.025, vary: 0.12 },
  // A bolt or a shot turned back: a glassy ping as it changes its mind.
  mirror: { type: 'tone', wave: 'sine', freq: 2093, to: 2637, dur: 0.22, gain: 0.03, rev: 0.4, vary: 0.04,
    also: [{ type: 'tone', wave: 'sine', freq: 3136, to: 3951, dur: 0.16, gain: 0.015, delay: 0.03 }] },
  // A goblin chief's war-cry: a rough horn and a stamp.
  rally: { type: 'tone', wave: 'sawtooth', freq: 147, to: 196, dur: 0.6, attack: 0.08, gain: 0.05, lp: 900, wobble: 5, depth: 0.02, rev: 0.3,
    also: [{ type: 'tone', wave: 'square', freq: 98, to: 98, dur: 0.5, gain: 0.025, lp: 600, delay: 0.05 },
      { type: 'noise', color: 'brown', filter: 'lowpass', freq: 220, dur: 0.12, gain: 0.06 }] },
  // Something written into the Lore of Ruin: a scratch of the pen, two soft notes.
  lore: { type: 'pluck', freqs: [587, 880], step: 0.11, dur: 0.7, gain: 0.035, bright: 2600, rev: 0.45,
    also: [{ type: 'noise', color: 'white', filter: 'bandpass', freq: 4200, q: 2.5, dur: 0.09, gain: 0.012, stutter: 3 }] },

  // Sister Ama's candle wall (src/candles.js). An epitaph: a match struck and a
  // candle taking, then one low, soft note. The rite of the chosen flame: the
  // same candle, your own flame leaning to it (a slow swell), and a chord of three.
  epitaph: { type: 'noise', color: 'white', filter: 'bandpass', freq: 2600, to: 900, q: 1.8, dur: 0.18, gain: 0.025,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 400, to: 900, dur: 0.6, attack: 0.15, gain: 0.04, delay: 0.12 },
      { type: 'tone', wave: 'sine', freq: 330, to: 327, dur: 1.4, gain: 0.03, attack: 0.2, delay: 0.3, rev: 0.5 }] },
  rite: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 250, to: 1200, dur: 1.0, attack: 0.4, gain: 0.05,
    also: [{ type: 'chord', wave: 'sine', freqs: [262, 330, 392], gains: [1, 0.6, 0.4], step: 0.15, dur: 2.2, gain: 0.045, delay: 0.5, rev: 0.6 }] },

  // The Long Night (src/longnight.js): a page turns on the Night card. Played by
  // the UI (ui-chronicle.js showNightCard), not an fx: a dry paper rustle, then
  // the chapel bell far off, one low stroke with its hum.
  page: { type: 'noise', color: 'white', filter: 'bandpass', freq: 3200, to: 1600, q: 1.2, dur: 0.32, attack: 0.05, gain: 0.018, stutter: 2,
    also: [{ type: 'pluck', freqs: [196, 392], step: 0.0, dur: 2.4, gain: 0.03, bright: 900, rev: 0.7, delay: 0.35 }] },

  // Walk their road (src/walkroad.js). Their mark seen: chalk scraped on stone,
  // and one low, hollow note, as if the street remembers. Gone past it: the same
  // note answered a fifth higher, rising, with a breath of flame.
  walkmark: { type: 'noise', color: 'white', filter: 'bandpass', freq: 1800, to: 1200, q: 3, dur: 0.22, gain: 0.02, stutter: 2,
    also: [{ type: 'tone', wave: 'triangle', freq: 196, to: 185, dur: 1.6, gain: 0.04, attack: 0.1, delay: 0.2, rev: 0.6 }] },
  walkpassed: { type: 'tone', wave: 'triangle', freq: 196, to: 196, dur: 0.7, gain: 0.035, attack: 0.05, rev: 0.5,
    also: [{ type: 'tone', wave: 'sine', freq: 294, to: 300, dur: 1.4, gain: 0.04, attack: 0.15, delay: 0.35, rev: 0.6 },
      { type: 'noise', color: 'brown', filter: 'lowpass', freq: 300, to: 900, dur: 0.8, attack: 0.3, gain: 0.03, delay: 0.3 }] },

  // Legends (src/legends.js). These used to be hard-coded tones in src/ui.js.
  // A unique arrives: two falling growls, one under the other.
  unique: { type: 'tone', wave: 'sawtooth', freq: 196, to: 98, dur: 0.7, gain: 0.05, lp: 3000, rev: 0.2,
    also: [{ type: 'tone', wave: 'triangle', freq: 147, to: 73, dur: 0.9, gain: 0.05, delay: 0.15, rev: 0.2 }] },
  // A boss changes phase: one long drop.
  phase: { type: 'tone', wave: 'sawtooth', freq: 110, to: 40, dur: 1.4, gain: 0.09, lp: 3000, rev: 0.2 },
  // Old Tollan's bell (or his bell in your hand): two strokes, half a second apart.
  toll: { type: 'tone', wave: 'sine', freq: 262, to: 255, dur: 1.6, gain: 0.08, rev: 0.2,
    also: [{ type: 'tone', wave: 'sine', freq: 523, to: 510, dur: 1.2, gain: 0.03, rev: 0.2 },
      { type: 'tone', wave: 'sine', freq: 262, to: 255, dur: 1.6, gain: 0.08, delay: 0.5, rev: 0.2 },
      { type: 'tone', wave: 'sine', freq: 523, to: 510, dur: 1.2, gain: 0.03, delay: 0.5, rev: 0.2 }] },
  // A relic in your hands: four quick rising notes.
  relic: { type: 'chord', wave: 'sine', freqs: [784, 988, 1175, 1568], step: 0.07, dur: 0.3, gain: 0.08, rev: 0.2 },
  // The Dawnstone lifted and the level flooded with light: a slow rising chord.
  dawn: { type: 'chord', wave: 'sine', freqs: [262, 330, 392, 523], step: 0.25, dur: 2.2, gain: 0.08, rev: 0.2 },

  // The Dawn Road (src/dawnroad.js). Setting out: a low horn under the stone's chord.
  roadStart: { type: 'tone', wave: 'triangle', freq: 131, to: 196, dur: 1.4, attack: 0.3, gain: 0.06, lp: 1400, rev: 0.4,
    also: [{ type: 'chord', wave: 'sine', freqs: [392, 523, 659], step: 0.18, dur: 1.2, gain: 0.04, delay: 0.3, rev: 0.4 }] },
  // A hollow climbing out of the stairs behind you: a dragging scrape and a breath drawn in.
  hollow: { type: 'noise', color: 'brown', filter: 'bandpass', freq: 380, to: 160, q: 1.5, dur: 0.7, attack: 0.25, gain: 0.07, rev: 0.35,
    also: [{ type: 'tone', wave: 'sawtooth', freq: 87, to: 65, dur: 0.6, gain: 0.03, lp: 700, delay: 0.1, rev: 0.3 }] },
  // Hollows balking at a relit lamp's ring: the lamp hums and they hiss back.
  refuge: { type: 'tone', wave: 'sine', freq: 523, to: 523, dur: 1, attack: 0.15, gain: 0.04, wobble: 4, depth: 0.01, rev: 0.4,
    also: [{ type: 'noise', color: 'pink', filter: 'highpass', freq: 2600, to: 1200, dur: 0.45, gain: 0.02, delay: 0.15 }] },
  // Something will not carry the stone (the lamp line, a scroll of recall): a dull thud.
  refuse: { type: 'tone', wave: 'triangle', freq: 156, to: 110, dur: 0.3, gain: 0.05, lp: 900, rev: 0.2 },
  // Emberwell sees the dawn: a long rising chord in two voices, then a bell.
  dawnHome: { type: 'chord', wave: 'triangle', freqs: [262, 330, 392, 523, 659, 784], step: 0.3, dur: 2.4, gain: 0.07, rev: 0.5,
    also: [{ type: 'tone', wave: 'sine', freq: 1046, to: 1040, dur: 2, gain: 0.03, delay: 1.6, rev: 0.5 }] },
  // The Keeper ending (src/keeper.js): the stone set back in its cradle. A
  // softer, falling cousin of dawnHome, then a low stone settling.
  keeper: { type: 'chord', wave: 'sine', freqs: [784, 659, 523, 392, 330], step: 0.32, dur: 2, attack: 0.1, gain: 0.05, rev: 0.55,
    also: [{ type: 'tone', wave: 'triangle', freq: 131, to: 123, dur: 1.4, gain: 0.03, lp: 600, delay: 1.5, rev: 0.4 }] },

  // Magic and the Chapel, item 1: the Wickwright's spells (src/magic.js). Each
  // has a breath of the flame in it: a soft whoosh under its own colour.
  emberDart: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 700, to: 2200, q: 2, dur: 0.22, gain: 0.06, vary: 0.08,
    also: [{ type: 'tone', wave: 'triangle', freq: 520, to: 260, dur: 0.2, gain: 0.03 }] },
  ward: { type: 'chord', wave: 'sine', freqs: [392, 587, 784], step: 0.03, dur: 0.7, attack: 0.08, gain: 0.04, rev: 0.4,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 500, dur: 0.4, attack: 0.1, gain: 0.04 }] },
  wardBreak: { type: 'noise', color: 'white', filter: 'highpass', freq: 2400, to: 900, dur: 0.3, gain: 0.05,
    also: [{ type: 'tone', wave: 'sine', freq: 784, to: 330, dur: 0.35, gain: 0.03 }] },
  veil: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 1200, to: 180, dur: 0.8, attack: 0.05, gain: 0.07,
    also: [{ type: 'tone', wave: 'sine', freq: 220, to: 110, dur: 0.6, gain: 0.025 }] },
  mote: { type: 'tone', wave: 'sine', freq: 1320, to: 1400, dur: 0.9, attack: 0.1, gain: 0.03, wobble: 6, depth: 0.02, rev: 0.5 },
  tallowMend: { type: 'chord', wave: 'triangle', freqs: [330, 440, 554], step: 0.08, dur: 0.6, gain: 0.04, rev: 0.3,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 400, dur: 0.3, gain: 0.03 }] },
  drinkFlame: { type: 'noise', color: 'pink', filter: 'lowpass', freq: 2400, to: 300, dur: 0.6, attack: 0.05, gain: 0.07,
    also: [{ type: 'tone', wave: 'sine', freq: 300, to: 620, dur: 0.5, gain: 0.03, delay: 0.1 }] },
  strew: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 500, to: 1500, q: 1.2, dur: 0.5, attack: 0.04, gain: 0.08,
    also: [{ type: 'tone', wave: 'sawtooth', freq: 140, to: 90, dur: 0.4, gain: 0.03, lp: 700 }] },
  sear: { type: 'tone', wave: 'sawtooth', freq: 2200, to: 900, dur: 0.45, gain: 0.05, lp: 5200,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 3500, dur: 0.35, gain: 0.04 }] },
  flicker: { type: 'tone', wave: 'sine', freq: 900, to: 1800, dur: 0.18, gain: 0.04, rev: 0.3,
    also: [{ type: 'noise', color: 'white', filter: 'bandpass', freq: 2600, q: 2, dur: 0.12, gain: 0.03 }] },
  // A new word learnt: three soft rising notes, like a wick catching.
  learn: { type: 'pluck', freqs: [523, 659, 988], step: 0.11, dur: 0.6, gain: 0.05, bright: 3600, rev: 0.4 },

  // Magic and the Chapel, item 2: prayers and devotion (src/faith.js). Under each
  // prayer a soft murmur of voices (pray); each prayer then has a bell or a chord.
  pray: { type: 'noise', color: 'brown', filter: 'bandpass', freq: 320, to: 260, q: 3, dur: 0.7, attack: 0.15, gain: 0.04,
    also: [{ type: 'tone', wave: 'triangle', freq: 220, to: 196, dur: 0.7, attack: 0.15, gain: 0.005, lp: 900, wobble: 5, depth: 0.04 }] },
  devotion: { type: 'tone', wave: 'sine', freq: 1568, to: 1560, dur: 1.1, gain: 0.035, rev: 0.6,
    also: [{ type: 'tone', wave: 'sine', freq: 2093, to: 2090, dur: 0.8, gain: 0.015, delay: 0.02, rev: 0.6 }] },
  votive: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 1800, q: 2, dur: 0.15, gain: 0.04,
    also: [{ type: 'tone', wave: 'sine', freq: 660, to: 880, dur: 0.6, attack: 0.1, gain: 0.025, delay: 0.1, rev: 0.4 }] },
  turnDark: { type: 'chord', wave: 'triangle', freqs: [196, 294, 392], step: 0.04, dur: 1, attack: 0.05, gain: 0.05, rev: 0.5,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 3000, to: 1200, dur: 0.5, gain: 0.025 }] },
  mercy: { type: 'chord', wave: 'sine', freqs: [440, 554, 659], step: 0.1, dur: 0.9, attack: 0.1, gain: 0.04, rev: 0.5 },
  blessBlade: { type: 'tone', wave: 'triangle', freq: 1760, to: 1750, dur: 0.6, gain: 0.04, rev: 0.4,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 4000, dur: 0.2, gain: 0.02 }] },
  rebuke: { type: 'tone', wave: 'sawtooth', freq: 880, to: 440, dur: 0.3, gain: 0.045, lp: 3000,
    also: [{ type: 'tone', wave: 'sine', freq: 1320, to: 1310, dur: 0.5, gain: 0.025, delay: 0.05, rev: 0.4 }] },
  hallowRing: { type: 'chord', wave: 'sine', freqs: [262, 392, 523, 784], step: 0.12, dur: 1.4, attack: 0.1, gain: 0.04, rev: 0.6 },
  stillFlame: { type: 'tone', wave: 'sine', freq: 330, to: 330, dur: 1.2, attack: 0.2, gain: 0.035, rev: 0.5,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 300, dur: 0.6, attack: 0.2, gain: 0.02 }] },
  candleWay: { type: 'pluck', freqs: [392, 523, 659, 784], step: 0.09, dur: 0.7, gain: 0.04, bright: 3000, rev: 0.5 },
  vigil: { type: 'tone', wave: 'sine', freq: 523, to: 523, dur: 1.6, attack: 0.3, gain: 0.04, rev: 0.6,
    also: [{ type: 'tone', wave: 'sine', freq: 784, to: 784, dur: 1.4, attack: 0.3, gain: 0.02, delay: 0.2, rev: 0.6 }] },
  vigilSave: { type: 'chord', wave: 'triangle', freqs: [262, 330, 392, 523], step: 0.02, dur: 1.6, gain: 0.07, rev: 0.6,
    also: [{ type: 'noise', color: 'white', filter: 'highpass', freq: 2500, to: 800, dur: 0.4, gain: 0.04 }] },
  hallowLamp: { type: 'chord', wave: 'triangle', freqs: [330, 415, 494, 659], step: 0.15, dur: 1.5, gain: 0.05, rev: 0.5 },
  prayShrug: { type: 'tone', wave: 'sine', freq: 220, to: 55, dur: 1, gain: 0.05, rev: 0.6,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 800, to: 100, dur: 0.8, gain: 0.04 }] },
  vigilKeep: { type: 'tone', wave: 'sine', freq: 392, to: 392, dur: 1.4, attack: 0.3, gain: 0.03, rev: 0.7 },
  // Magic and the Chapel, item 3: Sister Ama's blessing laid on (two bells a fifth
  // apart, over her hand's soft brush), and the blessing settling back into the town
  // (the same two bells, falling, fainter).
  blessing: { type: 'chord', wave: 'sine', freqs: [659, 988, 1319], step: 0.14, dur: 1.3, attack: 0.05, gain: 0.04, rev: 0.6,
    also: [{ type: 'noise', color: 'pink', filter: 'bandpass', freq: 900, q: 1.5, dur: 0.35, attack: 0.1, gain: 0.02 }] },
  blessingEnd: { type: 'chord', wave: 'sine', freqs: [988, 659], step: 0.2, dur: 1.1, attack: 0.05, gain: 0.025, rev: 0.7 },
  // Magic and the Chapel, item 4: a reliquary's wax seal giving way (a soft crack
  // and a low choir chord), the censer's swing (a chain's chink and a rush of
  // smoke), the Finger's light biting, and a held relic waking or going cold.
  reliquary: { type: 'noise', color: 'brown', filter: 'lowpass', freq: 900, to: 300, dur: 0.25, gain: 0.04,
    also: [{ type: 'chord', wave: 'sine', freqs: [220, 330, 440, 554], step: 0.1, dur: 1.6, attack: 0.2, gain: 0.035, delay: 0.15, rev: 0.7 }] },
  censer: { type: 'tone', wave: 'triangle', freq: 2637, to: 2600, dur: 0.12, gain: 0.03,
    also: [{ type: 'noise', color: 'pink', filter: 'bandpass', freq: 700, to: 400, q: 1.2, dur: 0.9, attack: 0.15, gain: 0.035, delay: 0.05, rev: 0.4 }] },
  fingerBite: { type: 'tone', wave: 'sine', freq: 1175, to: 1100, dur: 0.25, gain: 0.03, rev: 0.3 },
  relicWake: { type: 'tone', wave: 'sine', freq: 784, to: 1046, dur: 0.7, attack: 0.1, gain: 0.03, rev: 0.5 },
  relicCold: { type: 'tone', wave: 'sine', freq: 784, to: 523, dur: 0.7, attack: 0.05, gain: 0.02, rev: 0.5 },
  // The Remnants (src/remnants.js): a parley opening (low voices, a hummed
  // note), oil poured into their lamp for a trade, and a people turning on you
  // (a pot dropped, a sour chord).
  parley: { type: 'noise', color: 'brown', filter: 'bandpass', freq: 260, to: 220, q: 3, dur: 0.6, attack: 0.12, gain: 0.035,
    also: [{ type: 'tone', wave: 'sine', freq: 220, to: 220, dur: 0.7, attack: 0.15, gain: 0.02, delay: 0.1, rev: 0.4, wobble: 4, depth: 0.04 }] },
  trade: { type: 'noise', color: 'pink', filter: 'lowpass', freq: 900, to: 400, dur: 0.4, attack: 0.03, gain: 0.04,
    also: [{ type: 'pluck', freqs: [659, 988], step: 0.08, dur: 0.4, gain: 0.03, bright: 2600, delay: 0.25 }] },
  angered: { type: 'noise', color: 'white', filter: 'bandpass', freq: 1400, q: 1.5, dur: 0.18, gain: 0.06,
    also: [{ type: 'chord', wave: 'sawtooth', freqs: [185, 196, 277], step: 0.02, dur: 0.7, gain: 0.03, lp: 1600, delay: 0.08 }] },
  // The Warden's long memory (group 10, src/lamps.js wardenWakes): what your long
  // Chronicle taught it, as it wakes. A slow low fall and a dry breath of dust.
  wardenLearns: { type: 'tone', wave: 'sine', freq: 110, to: 82, dur: 1.4, attack: 0.2, gain: 0.06, rev: 0.4,
    also: [{ type: 'noise', color: 'brown', filter: 'lowpass', freq: 500, to: 180, dur: 1, attack: 0.3, gain: 0.03, delay: 0.2 }] },
  // The Wick Ledger remembers you (group 10, src/ledger.js): a contract finished
  // and written into the Ledger. A pen's quick scratch and a small desk bell.
  ledger: { type: 'noise', color: 'white', filter: 'bandpass', freq: 3200, to: 2400, q: 4, dur: 0.25, gain: 0.03, stutter: 5,
    also: [{ type: 'pluck', freqs: [1319], dur: 0.6, gain: 0.03, bright: 3000, delay: 0.22, rev: 0.3 }] },
  // Emberwell's market stalls (group 10, src/streets.js): a stall's service done.
  // Coins slid over a wooden counter and two bright notes of a stallholder's bell.
  street: { type: 'noise', color: 'pink', filter: 'bandpass', freq: 1800, to: 1200, q: 2, dur: 0.22, gain: 0.035, stutter: 3,
    also: [{ type: 'pluck', freqs: [784, 1175], step: 0.09, dur: 0.5, gain: 0.03, bright: 2800, delay: 0.18, rev: 0.25 }] },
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
  // Echoes and the Codex (src/echoes.js): the shimmer, the scene, a page found.
  echoShimmer: 'echo', echoScene: 'echo', codexPage: 'page',
  // Wave 2: a telegraphed blow landing (src/tells.js).
  tellHit: 'dust',
  // The Chronicle (src/flame.js): a gutterlight choice, a dread shudder, the ember trail.
  gutter: 'gutter', shudder: 'shudder', ember: 'kindle',
  // A city lamp catching (src/lamps.js).
  firstLight: 'firstLight',
  // Every effect has a sound (tools/test-sounds.mjs checks the source for new ones).
  bump: 'bump', proj: 'proj', mirror: 'mirror', rally: 'rally', lore: 'lore',
  unique: 'unique', phase: 'phase', toll: 'toll', relic: 'relic', dawn: 'dawn',
  // Oil catching, and fire burning out to smoke (src/surfaces.js).
  ignite: 'ignite', smoke: 'smoke',
  // Oil spilt from the lantern, and lightning running through water (src/surfaces.js).
  spill: 'spill', conduct: 'conduct',
  // A goblin's tallow torch dropping into the Chandlers' Ward's grease (src/surfaces.js).
  torch: 'torch',
  // The Wickworks (src/works.js): the bellows drawing breath, the blast up through the vents, a kiln's oil.
  bellowsDraw: 'bellowsDraw', bellows: 'bellows', kilnOil: 'kilnOil',
  // Rootward (src/roots.js): roots catching fire, and burnt roots grown back.
  rootBurn: 'rootBurn', regrow: 'regrow',
  // A foe shoved back (into a wall, another monster, a chasm), and the lamphook pulling one in (src/arts.js).
  shove: 'shove', hook: 'hook',
  // Water freezing under a drake's breath, and the ice giving way again (src/ice.js).
  freeze: 'freeze', thaw: 'thaw',
  // A lens clicked over the lantern glass, or off it (src/game.js toggleEquip).
  lens: 'lens',
  // A ring put on or taken off (src/game.js toggleEquip).
  ring: 'ring',
  // Cursed gear taking hold or refusing to come off, and a curse lifted (src/curses.js).
  curse: 'curse', uncurse: 'uncurse',
  // A staff gathering a charge back, a hood of dark, a surge of water (src/staves.js).
  staff: 'staff', hood: 'hood', surge: 'surge',
  // Arms with a gift (src/arms.js): a blow setting the foe alight (the oil catching),
  // biting with frost (the ice), feeding your lantern (a kiln's oil), light off a
  // dawnglass blade, a thurible or a lampglass arrow, and barbed armour biting back.
  brand: 'ignite', rime: 'freeze', drink: 'kilnOil', glint: 'glint', barb: 'barb',
  // Rings, charms and lenses with a stranger gift (src/charms.js): a charm's chain
  // put on or off, the ferryman's token turning death back, and the last-light
  // amulet relighting a dry lantern (a lantern catching: the kindle). The soot-cat's
  // smoke, the cinder lens's scorch and the burning-glass reuse smoke, ignite and brand.
  charm: 'charm', ferry: 'ferry', relight: 'kindle',
  // Brews, scrolls and wands (the variety sweep, item 6, src/brews.js): each has
  // its own recipe above. Their other effects reuse sounds of the same kind: oil
  // laid by pitch or the wand of oilpour is 'spill', soot is 'smoke', kiln-heart
  // is 'brand' (fire catching), glowworm drunk is 'radiance', slipping and
  // exchange are 'blink', beckoning is 'hook', siphoning is 'drink' (oil into the
  // lantern), thirst is 'drain', tolling is 'toll', the grasping dark is 'curse',
  // false dawn is 'flash' and the wary step is 'spot'.
  mend: 'mend', bronze: 'bronze', gall: 'gall', quench: 'quench', forget: 'forget', mark: 'mark',
  lull: 'lull', know: 'know', temper: 'temper', dread: 'dread', quicken: 'quicken',
  // The Inkdark (src/inkdark.js; 'ink' above is the well leaking and the ink growing in sight):
  // ink drawing back from your lantern, and ink burnt away by fire or lasting light.
  inkBack: 'inkBack', inkBurn: 'inkBurn',
  // The Dawn Road (src/dawnroad.js): setting out, a hollow climbing out of the
  // stairs, hollows held off by a relit lamp, the line or a scroll refusing the
  // stone, and Emberwell's first morning.
  roadStart: 'roadStart', hollow: 'hollow', refuge: 'refuge', refuse: 'refuse', dawnHome: 'dawnHome',
  // The Keeper ending (src/keeper.js): the Dawnstone set back.
  keeper: 'keeper',
  // Sister Ama's candle wall (src/candles.js): an epitaph told, the rite of the chosen flame.
  epitaph: 'epitaph', rite: 'rite',
  // Walk their road (src/walkroad.js): their mark seen, and gone past it.
  walkmark: 'walkmark', walkpassed: 'walkpassed',
  // Magic and the Chapel, item 1 (src/magic.js): the nine spells and a word learnt.
  emberDart: 'emberDart', ward: 'ward', wardBreak: 'wardBreak', veil: 'veil', mote: 'mote', tallowMend: 'tallowMend',
  drinkFlame: 'drinkFlame', strew: 'strew', sear: 'sear', flicker: 'flicker', learn: 'learn',
  // Magic and the Chapel, item 2 (src/faith.js): prayers, devotion, wayside candles, the Chapel's vigil.
  pray: 'pray', devotion: 'devotion', votive: 'votive', turnDark: 'turnDark', mercy: 'mercy', blessBlade: 'blessBlade',
  rebuke: 'rebuke', hallowRing: 'hallowRing', stillFlame: 'stillFlame', candleWay: 'candleWay', vigil: 'vigil',
  vigilSave: 'vigilSave', hallowLamp: 'hallowLamp', prayShrug: 'prayShrug', vigilKeep: 'vigilKeep',
  // Magic and the Chapel, item 3 (src/faith.js): a blessing laid on, and its end on coming home.
  blessing: 'blessing', blessingEnd: 'blessingEnd',
  // Magic and the Chapel, item 4 (src/faith.js): a reliquary opened, the censer, the Finger, a held relic waking or cold.
  reliquary: 'reliquary', censer: 'censer', fingerBite: 'fingerBite', relicWake: 'relicWake', relicCold: 'relicCold',
  // The Remnants (src/remnants.js): a parley opened, a trade made, a people turned on you.
  parley: 'parley', trade: 'trade', angered: 'angered',
  // The Warden's long memory (group 10, src/lamps.js): what your long Chronicle taught it.
  wardenLearns: 'wardenLearns',
  // The Wick Ledger remembers you (group 10, src/ledger.js): a contract finished, written down.
  ledger: 'ledger',
  // Emberwell brightens (group 10, src/streets.js): a market stall's service done.
  street: 'street',
};

// Effects that are meant to make no sound. Empty: every effect the game makes
// is heard. An effect type pushed anywhere in src/ or mods/ must be in
// FX_SOUNDS or here, or tools/test-sounds.mjs fails. A mod may push its own.
export const SILENT_FX = [];

// Effects heard wherever they happen, unpanned: announcements, not noises in
// a place (a unique arriving far off, a boss's turn, the dawn).
export const EVERYWHERE_FX = ['unique', 'phase', 'toll', 'relic', 'dawn', 'lore', 'roadStart', 'dawnHome', 'keeper', 'vigilSave'];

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
