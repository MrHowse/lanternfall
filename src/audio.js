// Sound for Lanternfall, all of it generated with WebAudio while you play: no
// audio files. Three parts:
//   effects   short sounds made from the recipes in src/data/sounds.js, routed
//             from game effects and events by Audio.forward(game);
//   ambience  a quiet, continuous bed for each district (and the town), which
//             crossfades when you change depth and darkens as you go deeper;
//   music     only on the title screen: a slow plucked tune over a drone,
//             different every day.
// The engine never knows any of this exists, and nothing here touches the game's
// random numbers (variation comes from Math.random). Importing this file in Node
// is safe: nothing reaches for `window` until a sound is first needed.
import { SOUNDS, FX_SOUNDS, EVENT_SOUNDS, NOISE_SOUNDS, EVERYWHERE_FX } from './data/sounds.js';
import { T } from './tiles.js';
import { META_KEY } from './store.js';

// ---------- tunable numbers ----------
export const AUDIO = {
  reverbDecay: 2.2,          // seconds of the generated impulse
  reverbSend: 0.18,          // how much of a recipe's `rev` reaches the reverb
  crossfade: 2,              // seconds between one ambience bed and the next
  ambienceLevel: 0.55,       // the ambience bus under the effects
  musicLevel: 0.5,
  cutoffTop: 8000,           // ambience lowpass at depth 1 ...
  cutoffDeep: 2500,          // ... and at depth 14
  dialAmbience: [1.2, 1, 1, 0.85], // ambience gain by lantern dial: you hear more in the dark
  hearRange: 14,             // effects further than this (in tiles) from you stay silent
  maxSame: 3,                // at most this many of one sound per action
  lowOil: 200, gutter: 60,   // oil thresholds that ring a warning
};
export const DEFAULT_VOLUME = { master: 0.8, sfx: 0.9, amb: 0.7 };

// Which ambience bed plays at each depth when no district says otherwise
// (contracts, section 8).
export function ambienceForDepth(depth) {
  if (!depth) return 'town';
  if (depth <= 2) return 'drip';
  if (depth <= 5) return 'tallow';
  if (depth <= 8) return 'canal';
  if (depth <= 10) return 'forge';
  if (depth <= 12) return 'choir';
  if (depth <= 14) return 'roots';
  return 'warden';
}
// The district's own key when the district module is present.
export function ambienceKey(game) {
  const d = game?.district?.();
  return (d && (d.ambience || d.amb)) || ambienceForDepth(game?.s?.depth ?? 0);
}
// Lowpass on the ambience: 8 kHz at depth 1 down to 2.5 kHz at depth 14.
export function depthCutoff(depth) {
  if (!depth) return AUDIO.cutoffTop;
  const f = Math.min(1, Math.max(0, (depth - 1) / 13));
  return AUDIO.cutoffTop * (AUDIO.cutoffDeep / AUDIO.cutoffTop) ** f;
}

// A small seeded generator, for the daily title tune only.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const MINOR_PENTA = [0, 3, 5, 7, 10];
const ROOTS = [110, 116.54, 123.47, 130.81, 146.83, 98]; // A2, Bb2, B2, C3, D3, G2
// Today's title tune, as plain data (so it can be tested): a root, a tempo and
// a looping pattern of scale steps (null is a rest).
export function dailyTune(date = new Date()) {
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  const r = mulberry(strHash('lanternfall-tune:' + key));
  const root = ROOTS[Math.floor(r() * ROOTS.length)];
  const beat = 0.36 + r() * 0.16; // seconds per step: slow
  const len = 16;
  const pattern = [];
  let deg = Math.floor(r() * 5);
  for (let i = 0; i < len; i++) {
    if (r() < (i % 4 === 0 ? 0.1 : 0.42)) { pattern.push(null); continue; }
    deg = Math.max(0, Math.min(9, deg + [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)]));
    pattern.push(deg);
  }
  return { key, root, beat, pattern };
}
export const scaleFreq = (root, deg) => root * 2 * 2 ** ((MINOR_PENTA[deg % 5] + 12 * Math.floor(deg / 5)) / 12);

const clamp01 = (v, d) => (v != null && Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : d);
const hidden = () => typeof document !== 'undefined' && !!document.hidden;
const poisson = (mean, lo, hi) => Math.max(lo, Math.min(hi, -Math.log(1 - Math.random()) * mean));

export class Audio {
  // on: sound on or off; meta: the UI's settings object (reads meta.audio).
  constructor(on = true, meta = null) {
    this._on = on;
    this.ctx = null;
    // Stored or imported settings are checked like the sliders: a number in 0..1.
    this.vol = { ...DEFAULT_VOLUME };
    for (const k of Object.keys(DEFAULT_VOLUME)) this.vol[k] = clamp01(meta?.audio?.[k], DEFAULT_VOLUME[k]);
    this.bed = null;          // the ambience bed playing now
    this.wantAmb = null;      // { key, depth, dial } the game asks for
    this.wantMusic = false;
    this.musicOn = false;
    this.last = null;         // what forward() saw last time (for oil, dial, gold)
    this.listening = new Set();
    this.game = null;
  }

  get on() { return this._on; }
  set on(v) {
    this._on = !!v;
    if (!this.ctx) { if (v) this.ensure(); return; }
    this.master.gain.setTargetAtTime(this._on ? this.vol.master : 0, this.ctx.currentTime, 0.05);
    if (this._on) { this.resume(); this.syncAmbience(); this.syncMusic(); }
    else { this.stopBed(); this.stopMusic(); }
  }
  toggle() { this.on = !this.on; return this.on; }

  // Make the AudioContext (only from a user gesture, so browsers allow it).
  ensure() {
    if (!this._on) return;
    if (!this.ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) { this._on = false; return; }
      try { this.ctx = new AC(); } catch { this._on = false; return; }
      this.build();
    }
    this.resume();
    this.syncAmbience();
    this.syncMusic();
  }
  // A context waiting for a tap (or put aside by an iPhone call) keeps its clock
  // still: sounds queued now would all ring at once when it starts, and building
  // them cost a slow phone several ms a turn. So none are made.
  stopped() { const st = this.ctx?.state; return st === 'suspended' || st === 'interrupted'; }
  // iOS Safari parks the context as 'interrupted' after a call or an app switch;
  // it comes back the same way as a suspended one. Not while the tab is hidden:
  // the visibilitychange listener suspended it, and resumes it when the tab comes back.
  resume() { if (this.stopped() && !hidden()) this.ctx.resume().catch(() => {}); }

  // master <- sfx bus (lowpass) <- effects; master <- ambience bus (depth lowpass) <- beds;
  // master <- music bus; one shared reverb on all three.
  build() {
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this._on ? this.vol.master : 0;
    // A gentle limiter keeps a busy turn from clipping.
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp).connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.vol.sfx;
    this.sfxLp = c.createBiquadFilter(); this.sfxLp.type = 'lowpass'; this.sfxLp.frequency.value = 14000;
    this.sfxIn = c.createGain();
    this.sfxIn.connect(this.sfxLp).connect(this.sfxBus).connect(this.master);
    this.ambBus = c.createGain(); this.ambBus.gain.value = this.vol.amb * AUDIO.ambienceLevel;
    this.ambLp = c.createBiquadFilter(); this.ambLp.type = 'lowpass'; this.ambLp.frequency.value = AUDIO.cutoffTop; this.ambLp.Q.value = 0.5;
    this.ambIn = c.createGain();
    this.ambIn.connect(this.ambLp).connect(this.ambBus).connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.vol.amb * AUDIO.musicLevel;
    this.musicBus.connect(this.master);
    this.verb = c.createConvolver();
    this.verb.buffer = this.impulse(AUDIO.reverbDecay);
    this.verbIn = c.createGain(); this.verbIn.gain.value = AUDIO.reverbSend;
    this.verbIn.connect(this.verb).connect(this.master);
    // Reverb for each bus goes in after the bus gain, so the sliders cover it too.
    this.sfxVerb = c.createGain(); this.sfxVerb.gain.value = this.vol.sfx; this.sfxVerb.connect(this.verbIn);
    this.ambVerb = c.createGain(); this.ambVerb.gain.value = this.vol.amb * AUDIO.ambienceLevel; this.ambVerb.connect(this.verbIn);
    this.musicVerb = c.createGain(); this.musicVerb.gain.value = this.vol.amb * AUDIO.musicLevel; this.musicVerb.connect(this.verbIn);
    this.buffers = {};
    // Browsers pause audio in a hidden tab anyway; suspending saves the timers' work.
    document?.addEventListener?.('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {}); else if (this._on) this.resume();
    });
  }

  // Volume sliders: master, sfx, amb (0..1).
  setVolume(which, v) {
    this.vol[which] = clamp01(v, DEFAULT_VOLUME[which]);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (which === 'master') this.master.gain.setTargetAtTime(this._on ? this.vol.master : 0, t, 0.05);
    if (which === 'sfx') { this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05); this.sfxVerb.gain.setTargetAtTime(this.vol.sfx, t, 0.05); }
    if (which === 'amb') {
      this.applyAmbGain();
      this.musicBus.gain.setTargetAtTime(this.vol.amb * AUDIO.musicLevel, t, 0.05);
      this.musicVerb.gain.setTargetAtTime(this.vol.amb * AUDIO.musicLevel, t, 0.05);
    }
  }

  // ---------- generated buffers ----------
  impulse(secs) {
    const c = this.ctx, n = Math.floor(c.sampleRate * secs), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2;
    }
    return b;
  }
  noiseBuffer(color) {
    if (this.buffers[color]) return this.buffers[color];
    const c = this.ctx, n = c.sampleRate * 4, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
      else if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (color === 'crackle') d[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * (0.5 + Math.random() * 0.5) : 0;
      else d[i] = w;
    }
    return (this.buffers[color] = b);
  }
  noiseSource(color, loop = true) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer(color); s.loop = loop;
    if (loop) s.loopStart = 0;
    return s;
  }

  // ---------- one-shot effects ----------
  // Play a sound by key. opts: { gain (multiplier), pan (-1..1), rate (pitch
  // multiplier), delay (seconds) }.
  play(key, opts = {}) {
    if (!this._on || hidden()) return;
    this.ensure(); if (!this.ctx || this.stopped()) return;
    const r = SOUNDS[key]; if (!r) return;
    // vary: a little pitch either way and a touch softer, picked each play.
    if (r.vary) { const v = Math.random() * 2 - 1; opts = { ...opts, rate: (opts.rate || 1) * (1 + v * r.vary), gain: (opts.gain ?? 1) * (1 - Math.abs(v) * r.vary) }; }
    try { this.voice(r, opts, this.sfxIn, this.sfxVerb); } catch (e) { console.warn('sound', key, e); }
  }
  voice(r, opts, out, verbOut) {
    const c = this.ctx;
    const t = c.currentTime + 0.005 + (opts.delay || 0) + (r.delay || 0);
    const peak = (r.gain ?? 0.05) * (opts.gain ?? 1);
    for (const extra of r.also || []) this.voice(extra, { ...opts, delay: (opts.delay || 0) }, out, verbOut);
    if (peak <= 0) return;
    const rate = opts.rate || 1, dur = r.dur ?? 0.2, attack = Math.min(dur * 0.8, r.attack ?? 0.004);
    // Envelope -> panner -> bus (and reverb send).
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + attack);
    // A chord or pluck starts its notes step seconds apart: hold the outer
    // envelope until the last one has finished its attack, so it is not born
    // half faded (attack <= 0.8 * dur, so the hold comes before the fade ends).
    const span = r.type === 'chord' || r.type === 'pluck' ? (r.step || 0) * Math.max(0, (r.freqs?.length || 1) - 1) : 0;
    if (span > 0) env.gain.setValueAtTime(peak, t + span + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + span + dur);
    let node = env;
    const pan = Math.max(-1, Math.min(1, (opts.pan || 0) + (r.pan || 0)));
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; env.connect(p); node = p; }
    node.connect(out);
    if (r.rev) { const s = c.createGain(); s.gain.value = r.rev; node.connect(s).connect(verbOut); }
    const end = t + span + dur + 0.05;
    const voices = [];
    if (r.type === 'tone') voices.push(this.osc(r.wave || 'sine', r.freq * rate, (r.to ?? r.freq) * rate, t, dur, r));
    else if (r.type === 'noise') {
      const src = this.noiseSource(r.color || 'white');
      src.start(t, Math.random() * 3); src.stop(end);
      const f = c.createBiquadFilter(); f.type = r.filter || 'lowpass'; f.Q.value = r.q ?? 1;
      f.frequency.setValueAtTime((r.freq || 1000) * rate, t);
      if (r.to) f.frequency.exponentialRampToValueAtTime(r.to * rate, t + dur);
      src.connect(f);
      if (r.stutter) {
        // A guttering flame: the sound cuts in and out, faster towards the end.
        const gate = c.createGain(); gate.gain.setValueAtTime(1, t);
        let at = t;
        for (let i = 0; i < r.stutter; i++) {
          const seg = (dur / r.stutter) * (0.6 + Math.random() * 0.8);
          gate.gain.setValueAtTime(0.15, at + seg * 0.55); gate.gain.setValueAtTime(1, at + seg);
          at += seg;
        }
        f.connect(gate); voices.push(gate);
      } else voices.push(f);
    } else if (r.type === 'chord') {
      (r.freqs || []).forEach((fq, i) => {
        const g = c.createGain(); g.gain.value = (r.gains?.[i] ?? 1) / Math.sqrt(r.freqs.length);
        const at = t + (r.step || 0) * i;
        const e = c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.setValueAtTime(0.0001, at);
        e.gain.linearRampToValueAtTime(1, at + Math.max(0.004, attack)); e.gain.exponentialRampToValueAtTime(0.001, at + dur);
        this.osc(r.wave || 'sine', fq * rate, fq * rate * 1.002, at, dur, r).connect(e).connect(g);
        voices.push(g);
      });
    } else if (r.type === 'pluck') {
      (r.freqs || [r.freq]).forEach((fq, i) => {
        const at = t + (r.step || 0) * i;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
        f.frequency.setValueAtTime(r.bright || 3000, at); f.frequency.exponentialRampToValueAtTime(Math.max(200, fq * 1.5), at + dur * 0.7);
        const e = c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.setValueAtTime(0.0001, at);
        e.gain.linearRampToValueAtTime(1, at + 0.003); e.gain.exponentialRampToValueAtTime(0.001, at + dur);
        this.osc('sawtooth', fq * rate, fq * rate, at, dur, {}).connect(f).connect(e);
        voices.push(e);
      });
    }
    for (const v of voices) v.connect(env);
    // Let the garbage collector have the nodes back.
    setTimeout(() => { try { env.disconnect(); } catch { /* gone */ } }, (end - c.currentTime + 0.3) * 1000);
  }
  osc(wave, from, to, t, dur, r) {
    const c = this.ctx, o = c.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(Math.max(20, from), t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    if (r.wobble) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = r.wobble; lg.gain.value = from * (r.depth || 0.03);
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
    }
    o.start(t); o.stop(t + dur + 0.05);
    if (r.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = r.lp; o.connect(f); return f; }
    return o;
  }

  // The old blip API (the guide's chimes in src/ui-guide.js): a gliding tone into the sfx bus.
  tone(freq, to, dur, type = 'square', vol = 0.06, delay = 0) {
    if (!this.ctx || !this._on || this.stopped()) return;
    this.voice({ type: 'tone', wave: type, freq, to, dur, gain: Math.min(0.12, vol), lp: type === 'square' || type === 'sawtooth' ? 3000 : 0, rev: 0.2 }, { delay }, this.sfxIn, this.sfxVerb);
  }

  // ---------- from the game to the speakers ----------
  // Called after every action with the game: plays the sounds for this action's
  // effects, rings oil and lantern changes, and keeps the ambience right.
  forward(game) {
    if (!game || !game.s) return;
    this.wantMusic = false; this.syncMusic();
    if (this.game !== game) { this.game = game; this.last = null; }
    this.listen(game.reg);
    const p = game.player, s = game.s;
    const now = { depth: s.depth, oil: p.oil, dial: p.dial ?? (p.lanternOn ? 2 : 0), lit: !!(p.lanternOn && p.oil > 0), set: !!p.lantern, gold: p.gold || 0 };
    const was = this.last;
    this.last = now;
    // Ambience follows the depth (and the district), whatever else happens.
    this.wantAmb = { key: ambienceKey(game), depth: s.depth, dial: now.lit ? now.dial : 0 };
    this.syncAmbience();
    if (!this._on) return;
    const counts = {};
    const fire = (key, opts) => {
      if (!key || !SOUNDS[key]) return;
      counts[key] = (counts[key] || 0) + 1;
      if (counts[key] > AUDIO.maxSame) return;
      this.play(key, { ...opts, delay: (opts?.delay || 0) + (counts[key] - 1) * 0.035 });
    };
    const goldUp = was && was.depth === now.depth && now.gold > was.gold;
    let goldRung = false;
    // The turn a lamp catches with company, its first light is the sound: the
    // wick's last breath and the lamp's own chime would only crowd it, and one
    // callout chime and one lore chime are enough for the moment.
    const firstLit = game.fx.some((e) => e.t === 'firstLight' && e.n > 0);
    for (const e of game.fx) {
      if (e.lanternSet) continue; // setting the lantern down has its own sound (EVENT_SOUNDS.lanternSet)
      const key = this.fxKey(e, game, goldUp && !goldRung);
      if (key === 'gold') goldRung = true;
      if (!key) continue;
      if (firstLit && (key === 'kindle' || key === 'boon' || ((e.t === 'callout' || e.t === 'lore') && counts[key]))) continue;
      const where = EVERYWHERE_FX.includes(e.t) ? {} : this.place(e, game);
      if (!where) continue;
      fire(key, { ...where, rate: (e.t === 'lens' || e.t === 'ring' || e.t === 'charm') && e.on === false ? 0.8 : undefined, gain: (where.gain || 1) * (e.t === 'callout' && e.tier >= 3 ? 1.7 : e.t === 'callout' && e.tier === 1 ? 0.7 : 1) }); // a lens coming off rings lower
    }
    if (goldUp && !goldRung && !game.fx.some((e) => e.t === 'level')) fire('gold'); // sold something
    if (was && was.depth === now.depth) {
      // The lantern: shutter, dial, oil.
      // (Setting the lantern down or picking it up changes lit too, but has its own sound.)
      if (was.set !== now.set) { /* the lanternSet / lanternTaken event rings it */ }
      else if (was.lit !== now.lit && (now.oil > 0 || now.lit)) fire('shutter', { rate: now.lit ? 1.06 : 1 });
      else if (now.lit && was.dial !== now.dial) fire('dial', { rate: 2 ** ((now.dial - 1) * 3 / 12) });
      if (was.oil > AUDIO.lowOil && now.oil <= AUDIO.lowOil) fire('lowOil');
      if ((was.oil > AUDIO.gutter && now.oil <= AUDIO.gutter) || (was.oil > 0 && now.oil <= 0)) fire('gutter');
    }
  }

  // The sound key for one fx entry, or null.
  fxKey(e, game, goldUp) {
    const p = game.player;
    switch (e.t) {
      case 'dmg': return e.player ? 'hurt' : e.crit ? 'crit' : 'hit';
      case 'death': return e.player ? 'death' : 'kill';
      case 'pickup': return goldUp && e.x === p.x && e.y === p.y ? 'gold' : 'pickup';
      case 'move': {
        if (e.id !== 0 || !e.to) return null;
        const lv = game.level, t = lv?.tiles?.[e.to[1] * lv.w + e.to[0]];
        return t === T.WATER || t === T.CANAL ? 'splash' : t === T.RUBBLE ? 'step' : null;
      }
      case 'ripple': return e.water ? 'splash' : 'knock'; // canal water (src/waterways.js) or the knock (src/echo.js)
      case 'noise': return NOISE_SOUNDS[e.kind] || FX_SOUNDS.noise; // w3: a barrel, a bell, a sluice
      case 'xpTaper': return e.hidden ? null : FX_SOUNDS.xpTaper; // a kill out of your sight is not heard to teach little
      default: return FX_SOUNDS[e.t] || null;
    }
  }

  // Pan and soften a sound by where it happened. Null if it is out of earshot.
  place(e, game) {
    const p = game.player;
    let x = e.x, y = e.y;
    if (x == null && e.to) [x, y] = e.to;
    if (x == null && e.from) [x, y] = e.from;
    if (x == null && e.cells?.length) [x, y] = Array.isArray(e.cells[0]) ? e.cells[0] : [e.cells[0].x, e.cells[0].y];
    if (x == null || !Number.isFinite(x)) return {};
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d > AUDIO.hearRange) return null;
    return { pan: Math.max(-0.8, Math.min(0.8, dx / 10)), gain: d <= 2 ? 1 : Math.max(0.35, 1 - (d - 2) / 16) };
  }

  // Sounds for game events: hooks on the registry, one per event in
  // EVENT_SOUNDS (new entries are picked up the next time forward runs).
  listen(reg) {
    if (!reg?.hooks) return;
    if (this.listenReg !== reg) { this.listenReg = reg; this.listening = new Set(); }
    for (const ev of Object.keys(EVENT_SOUNDS)) {
      if (this.listening.has(ev)) continue;
      this.listening.add(ev);
      (reg.hooks[ev] ||= []).push((game) => {
        if (game !== this.game || !this._on) return;
        try { this.play(EVENT_SOUNDS[ev]); } catch { /* never let sound break a turn */ }
      });
    }
  }

  // ---------- ambience ----------
  syncAmbience() {
    if (!this.ctx || !this._on || !this.wantAmb || this.musicOn) { if (this.musicOn) this.stopBed(); return; }
    const w = this.wantAmb, t = this.ctx.currentTime;
    this.ambLp.frequency.setTargetAtTime(depthCutoff(w.depth), t, 0.8);
    this.sfxLp.frequency.setTargetAtTime(Math.min(14000, depthCutoff(w.depth) * 1.75), t, 0.8);
    this.applyAmbGain();
    if (this.bed?.key === w.key) return;
    this.stopBed();
    this.bed = this.makeBed(w.key);
  }
  applyAmbGain() {
    if (!this.ctx) return;
    const dial = this.wantAmb?.dial ?? 2;
    const k = this.vol.amb * AUDIO.ambienceLevel * (AUDIO.dialAmbience[dial] ?? 1);
    this.ambBus.gain.setTargetAtTime(k, this.ctx.currentTime, 0.4);
    this.ambVerb.gain.setTargetAtTime(k, this.ctx.currentTime, 0.4);
  }
  stopBed() {
    const b = this.bed; if (!b) return;
    this.bed = null;
    b.dead = true;
    for (const id of b.timers) clearTimeout(id);
    const t = this.ctx.currentTime;
    b.out.gain.cancelScheduledValues(t);
    b.out.gain.setValueAtTime(b.out.gain.value, t);
    b.out.gain.linearRampToValueAtTime(0, t + AUDIO.crossfade);
    setTimeout(() => {
      for (const n of b.nodes) { try { n.stop?.(); } catch { /* already */ } try { n.disconnect(); } catch { /* already */ } }
      try { b.out.disconnect(); } catch { /* already */ }
    }, AUDIO.crossfade * 1000 + 200);
  }

  // One ambience bed: a few looping layers and some scheduled one-offs, all
  // into bed.out (which fades in over the crossfade time).
  makeBed(key) {
    const c = this.ctx, t = c.currentTime;
    const out = c.createGain();
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + AUDIO.crossfade);
    out.connect(this.ambIn);
    const verb = c.createGain(); verb.gain.value = 0.5; out.connect(verb).connect(this.ambVerb);
    const bed = { key, out, nodes: [], timers: [], dead: false };
    const keep = (n) => { bed.nodes.push(n); return n; };
    // A looping noise through a filter at a steady level.
    const room = (color, type, freq, gain, q = 0.7) => {
      const s = keep(this.noiseSource(color)), f = c.createBiquadFilter(), g = keep(c.createGain());
      f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
      s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 3);
      return { src: s, filter: f, gain: g };
    };
    // A slow sine moving an AudioParam around its value.
    const lfo = (param, rate, depth) => {
      const o = keep(c.createOscillator()), g = keep(c.createGain());
      o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(param); o.start(t);
    };
    // Something that happens now and then: fn(time) after a random wait.
    const every = (mean, lo, hi, fn) => {
      const next = () => {
        if (bed.dead) return;
        bed.timers.push(setTimeout(() => {
          if (bed.dead || !this.ctx || this.ctx.state !== 'running') { next(); return; }
          try { fn(this.ctx.currentTime + 0.02); } catch { /* skip one */ }
          if (bed.timers.length > 32) bed.timers.splice(0, bed.timers.length - 8);
          next();
        }, poisson(mean, lo, hi) * 1000));
      };
      next();
    };
    // One-off voices into the bed (so they crossfade with it).
    const blip = (r, opts = {}) => this.voice(r, opts, out, verb);

    switch (key) {
      case 'town': {
        room('brown', 'lowpass', 400, 0.09);
        const m = room('pink', 'bandpass', 520, 0.03, 1.4);
        lfo(m.gain.gain, 0.13, 0.018); lfo(m.filter.frequency, 0.07, 120);
        every(30, 18, 50, () => blip({ type: 'chord', wave: 'sine', freqs: [262, 723, 1415], gains: [1, 0.4, 0.2], step: 0, dur: 2.8, gain: 0.025, rev: 1 }, { pan: Math.random() - 0.5 }));
        break;
      }
      case 'drip': {
        room('brown', 'lowpass', 300, 0.07);
        every(3, 1.5, 5, () => {
          const f = 1200 + Math.random() * 1200;
          blip({ type: 'tone', wave: 'sine', freq: f, to: f * 0.55, dur: 0.09 + Math.random() * 0.05, gain: 0.03 + Math.random() * 0.025, rev: 0.9 }, { pan: Math.random() * 1.6 - 0.8 });
        });
        break;
      }
      case 'tallow': {
        room('brown', 'lowpass', 520, 0.055);
        const cr = room('crackle', 'bandpass', 2600, 0.3, 0.8);
        lfo(cr.gain.gain, 0.09, 0.15);
        break;
      }
      case 'canal': {
        const w = room('pink', 'bandpass', 800, 0.11, 0.8);
        lfo(w.filter.frequency, 0.06, 380);
        const hi = room('white', 'bandpass', 2600, 0.012, 1.5);
        lfo(hi.gain.gain, 0.21, 0.006);
        every(22, 12, 34, () => {
          const r = { type: 'chord', wave: 'sine', freqs: [220, 607, 1188], gains: [1, 0.4, 0.2], step: 0, dur: 2.6, gain: 0.022, rev: 1 };
          const pan = Math.random() * 1.2 - 0.6;
          blip(r, { pan }); blip(r, { pan, delay: 0.9, gain: 0.6 });
        });
        break;
      }
      case 'forge': {
        for (const [f, g] of [[47, 0.035], [41.5, 0.028]]) {
          const o = keep(c.createOscillator()), gg = keep(c.createGain());
          o.frequency.value = f; gg.gain.value = g; o.connect(gg).connect(out); o.start(t);
        }
        room('brown', 'lowpass', 130, 0.06);
        const b = room('pink', 'lowpass', 700, 0.0001);
        // The bellows breathe in and out every six seconds.
        const breathe = (at) => {
          b.gain.gain.cancelScheduledValues(at);
          b.gain.gain.setValueAtTime(0.0001, at);
          b.gain.gain.linearRampToValueAtTime(0.05, at + 1.6);
          b.gain.gain.linearRampToValueAtTime(0.0001, at + 3.6);
        };
        breathe(t + 0.5);
        every(6, 6, 6, breathe);
        every(14, 8, 24, () => {
          const f = 1800 + Math.random() * 1400;
          blip({ type: 'chord', wave: 'sine', freqs: [f, f * 2.41, f * 3.9], gains: [1, 0.3, 0.15], step: 0, dur: 1.4, gain: 0.014, rev: 0.8 }, { pan: Math.random() - 0.5 });
        });
        break;
      }
      case 'choir': {
        const pad = keep(c.createGain()); pad.gain.value = 0.55; pad.connect(out);
        for (const [f, det] of [[220, 0], [220, 7], [329.6, -5]]) {
          const o = keep(c.createOscillator()), g = keep(c.createGain());
          o.frequency.value = f; o.detune.value = det; g.gain.value = 0.009;
          o.connect(g).connect(pad); o.start(t);
        }
        // Breath through three formant filters: an 'ah' that is not quite a voice.
        const src = keep(this.noiseSource('pink')); src.start(t, Math.random() * 3);
        for (const [f, g] of [[730, 0.05], [1090, 0.03], [2440, 0.015]]) {
          const bp = c.createBiquadFilter(), gg = keep(c.createGain());
          bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 14; gg.gain.value = g;
          src.connect(bp).connect(gg).connect(pad);
        }
        lfo(pad.gain, 0.05, 0.42); // rises and falls over twenty seconds
        break;
      }
      case 'roots': {
        room('brown', 'lowpass', 220, 0.05);
        const rust = room('pink', 'highpass', 2000, 0.0001);
        every(4, 2, 6, (at) => {
          rust.gain.gain.cancelScheduledValues(at);
          rust.gain.gain.setValueAtTime(0.0001, at);
          rust.gain.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.01, at + 0.35);
          rust.gain.gain.linearRampToValueAtTime(0.0001, at + 0.9 + Math.random() * 0.6);
        });
        every(8, 5, 12, () => {
          const f = 60 + Math.random() * 30, up = Math.random() < 0.5 ? 1.15 : 0.87;
          blip({ type: 'tone', wave: 'triangle', freq: f, to: f * up, dur: 1.5 + Math.random() * 1.5, attack: 0.4, gain: 0.045, lp: 420, wobble: 6, depth: 0.03 }, { pan: Math.random() * 1.4 - 0.7 });
        });
        break;
      }
      case 'warden': {
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
        const dg = keep(c.createGain()); dg.gain.value = 0.04; lp.connect(dg).connect(out);
        for (const f of [55, 55.4, 82.4]) { const o = keep(c.createOscillator()); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); }
        lfo(lp.frequency, 0.04, 60);
        const beat = (at) => {
          const thump = (dt, g) => blip({ type: 'tone', wave: 'sine', freq: 64, to: 38, dur: 0.22, gain: g }, { delay: at - this.ctx.currentTime + dt });
          thump(0, 0.08); thump(0.26, 0.05);
        };
        every(1.7, 1.6, 1.8, beat);
        break;
      }
      default: room('brown', 'lowpass', 350, 0.05);
    }
    return bed;
  }

  // ---------- title music ----------
  music(want) { this.wantMusic = !!want; this.syncMusic(); }
  syncMusic() {
    if (!this.ctx) return;
    const want = this.wantMusic && this._on;
    if (want && !this.musicOn) this.startMusic();
    else if (!want && this.musicOn) this.stopMusic();
  }
  startMusic() {
    const c = this.ctx, t = c.currentTime, tune = dailyTune();
    this.musicOn = true;
    this.stopBed();
    const out = c.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + 3);
    out.connect(this.musicBus);
    const verb = c.createGain(); verb.gain.value = 0.7; out.connect(verb).connect(this.musicVerb);
    const nodes = [];
    // The drone: root and fifth, low and soft, breathing through a slow filter.
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const dg = c.createGain(); dg.gain.value = 0.035; lp.connect(dg).connect(out);
    for (const [f, w] of [[tune.root / 2, 'sawtooth'], [tune.root * 0.75, 'triangle'], [tune.root / 2 * 1.003, 'sine']]) {
      const o = c.createOscillator(); o.type = w; o.frequency.value = f; o.connect(lp); o.start(t); nodes.push(o);
    }
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.05; lg.gain.value = 250; l.connect(lg).connect(lp.frequency); l.start(t); nodes.push(l);
    // The plucks, scheduled a little ahead of time.
    let step = 0, at = t + 1.5;
    const tick = () => {
      if (!this.musicOn) return;
      while (at < this.ctx.currentTime + 0.6) {
        const deg = tune.pattern[step % tune.pattern.length];
        if (deg != null) {
          const f = scaleFreq(tune.root, deg);
          this.voice({ type: 'pluck', freq: f, dur: 1.6, gain: 0.04, bright: 1800 + deg * 150 }, { delay: Math.max(0, at - this.ctx.currentTime), pan: Math.sin(step * 0.7) * 0.4 }, out, verb);
        }
        // Every fourth bar, the tune rests for a bar.
        step++; at += tune.beat * (step % 64 >= 48 ? 1.5 : 1);
      }
    };
    const iv = setInterval(tick, 150); tick();
    this.musicNodes = { out, nodes, iv };
  }
  stopMusic() {
    this.musicOn = false;
    const m = this.musicNodes; this.musicNodes = null;
    if (!m || !this.ctx) return;
    clearInterval(m.iv);
    const t = this.ctx.currentTime;
    m.out.gain.cancelScheduledValues(t); m.out.gain.setValueAtTime(m.out.gain.value, t); m.out.gain.linearRampToValueAtTime(0, t + 1.2);
    setTimeout(() => { for (const n of m.nodes) { try { n.stop(); } catch { /* done */ } } try { m.out.disconnect(); } catch { /* done */ } }, 1500);
    this.syncAmbience();
  }
}

// ---------- the Sound settings (installed into the UI) ----------
// Settings are kept through the one store (src/store.js), like every lasting key.
export { META_KEY };
// Adds the Sound and motion sheet to the UI, a button for it on the title
// screen, title music, and an AudioContext made on the first click or key.
export function installSoundUi(UI) {
  const P = UI.prototype;
  const origTitle = P.showTitle;
  P.showTitle = function (...a) {
    const r = origTitle.apply(this, a);
    this.sfx.music?.(true);
    const btns = document.querySelector('#sheet .btns');
    if (btns && !document.getElementById('t-sound')) {
      const b = document.createElement('button');
      b.className = 'btn'; b.id = 't-sound'; b.textContent = 'Sound and motion';
      b.onclick = () => this.showSound(() => this.showTitle());
      btns.appendChild(b);
    }
    return r;
  };
  P.saveAudioMeta = function () {
    this.meta.audio = { ...this.sfx.vol };
    this.persist(META_KEY, this.meta); // src/ui.js: through the store, and says so if it fails
  };
  P.applyMotion = function () {
    const reduce = !!this.meta.reduceMotion;
    if (this.r) {
      this.r.reduceMotion = reduce;
      const sys = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.r.reduced = reduce || sys;
    }
  };
  P.showSound = function (back) {
    const done = back || (() => this.closeModal());
    const a = this.sfx, pct = (v) => Math.round(v * 100);
    // Laid out inline: a grid of label, control, value, with the hint underneath.
    const row = 'display:grid;grid-template-columns:11em minmax(0,1fr) 3.5em;align-items:center;gap:2px 14px;margin:10px 0';
    const hintCss = 'grid-column:2 / 4;color:var(--dim);font-size:14px';
    const slider = (id, label, v, hint) => `<div class="snd" style="${row}"><label for="snd-${id}">${label}</label>
      <input type="range" id="snd-${id}" min="0" max="100" step="5" value="${pct(v)}" style="width:100%"><output id="snd-${id}-v" for="snd-${id}">${pct(v)}%</output>
      <small style="${hintCss}">${hint}</small></div>`;
    const toggle = (id, label, on, hint) => `<div class="snd" style="${row}"><label for="snd-${id}">${label}</label>
      <span><button class="btn" id="snd-${id}" aria-pressed="${on}" style="min-width:5em">${on ? 'On' : 'Off'}</button></span><span></span>
      <small style="${hintCss}">${hint}</small></div>`;
    // The keys as the player has them now (Change keys); a clause goes if its key is unbound.
    const kk = (k) => { const n = this.hintKey ? this.hintKey(k) : k; return n && n.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); };
    const km = kk('m'), kM = kk('M');
    const keysHint = km || kM ? `During play, ${[km && `<kbd>${km}</kbd> switches it on and off`, kM && `<kbd>${kM}</kbd> opens this sheet`].filter(Boolean).join(', and ')}.` : '';
    this.openModal(`
      <h2>Sound and motion</h2>
      <p>Everything you hear is made on the spot, as you play. Nothing is recorded, so nothing needs downloading.</p>
      ${toggle('on', 'Sound', a.on, keysHint)}
      ${slider('master', 'Master', a.vol.master, 'All of it.')}
      ${slider('sfx', 'Effects', a.vol.sfx, 'Blows, doors, coins, your lantern.')}
      ${slider('amb', 'Ambience and music', a.vol.amb, 'Each part of the city sounds different. The title tune changes daily.')}
      ${toggle('motion', 'Reduce motion', !!this.meta.reduceMotion, 'No drifting dust, shimmering water, flickering flame or screen shake.')}
      <div class="btns"><button class="btn main" id="snd-done"><kbd>Esc</kbd> Done</button></div>`,
    (e) => { const act = this.keymap[e.key]; if (e.key === 'Escape' || e.key === 'Enter' || act === 'soundsheet') { e.preventDefault(); done(); } else if (act === 'sound') { $('snd-on').click(); } }, true);
    const $ = (id) => document.getElementById(id);
    for (const k of ['master', 'sfx', 'amb']) {
      $(`snd-${k}`).oninput = (e) => {
        a.setVolume(k, e.target.value / 100);
        $(`snd-${k}-v`).textContent = `${e.target.value}%`;
      };
      $(`snd-${k}`).onchange = () => { this.saveAudioMeta(); if (k === 'sfx') a.play('pickup'); };
    }
    $('snd-on').onclick = () => {
      this.toggleSound();
      $('snd-on').textContent = a.on ? 'On' : 'Off'; $('snd-on').setAttribute('aria-pressed', String(a.on));
    };
    $('snd-motion').onclick = () => {
      this.meta.reduceMotion = !this.meta.reduceMotion;
      this.saveAudioMeta(); this.applyMotion();
      $('snd-motion').textContent = this.meta.reduceMotion ? 'On' : 'Off'; $('snd-motion').setAttribute('aria-pressed', String(!!this.meta.reduceMotion));
    };
    $('snd-done').onclick = done;
  };
  // The first click or key anywhere is allowed to start audio.
  P.installSound = function () {
    this.applyMotion();
    // The renderer's own listener sets r.reduced from the system alone; this
    // one is added after it, so your Reduce motion choice survives the change.
    try { matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => this.applyMotion()); } catch { /* no matchMedia here */ }
    const start = () => this.sfx.ensure();
    addEventListener('pointerdown', start, { capture: true });
    addEventListener('keydown', start, { capture: true });
    // On iOS a touch's pointerdown is not a user gesture that may start audio;
    // its touchend and click are (group 14).
    for (const t of ['pointerup', 'touchend', 'click']) addEventListener(t, start, { capture: true, passive: true });
  };
}
