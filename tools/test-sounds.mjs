#!/usr/bin/env node
// Tests for sound and atmosphere: the recipe table (src/data/sounds.js), and
// that src/audio.js and src/atmos.js load in Node without a browser.
// Run with: node tools/test-sounds.mjs
import assert from 'node:assert/strict';
import { SOUNDS, FX_SOUNDS, EVENT_SOUNDS, VARIANT_SOUNDS, NOISE_SOUNDS, SOUND_TYPES, WAVES, NOISE_COLOURS, FILTERS, LIMITS, SILENT_FX, EVERYWHERE_FX } from '../src/data/sounds.js';
import { readFileSync, readdirSync } from 'node:fs';

let failed = 0, passed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); passed++; console.log(`ok   ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
}

// Every recipe, and every layer inside one (`also`), with a path for messages.
function* recipes() {
  function* walk(r, path) {
    yield [r, path];
    for (const [i, x] of (r.also || []).entries()) yield* walk(x, `${path}.also[${i}]`); }
  for (const [k, r] of Object.entries(SOUNDS)) yield* walk(r, k);
}
const NUMERIC = ['freq', 'to', 'dur', 'gain', 'attack', 'delay', 'rev', 'pan', 'q', 'step', 'bright', 'lp', 'wobble', 'depth', 'stutter', 'vary'];

await test('every fx and event sound names a recipe', () => {
  for (const [fx, key] of Object.entries(FX_SOUNDS)) assert.ok(SOUNDS[key], `FX_SOUNDS.${fx} -> ${key} is not in SOUNDS`);
  for (const [ev, key] of Object.entries(EVENT_SOUNDS)) assert.ok(SOUNDS[key], `EVENT_SOUNDS.${ev} -> ${key} is not in SOUNDS`);
  for (const key of VARIANT_SOUNDS) assert.ok(SOUNDS[key], `variant ${key} is not in SOUNDS`);
  for (const [kind, key] of Object.entries(NOISE_SOUNDS)) assert.ok(SOUNDS[key], `NOISE_SOUNDS.${kind} -> ${key} is not in SOUNDS`);
});

await test('the recipes the spec lists are all there', () => {
  for (const k of ['step', 'splash', 'hit', 'crit', 'hurt', 'miss', 'kill', 'pickup', 'gold', 'door', 'stairs', 'level', 'shatter', 'zap', 'death', 'win',
    'shutter', 'dial', 'lanternSet', 'lowOil', 'gutter', 'noise', 'callout', 'card', 'knock', 'flash', 'lance', 'tell', 'ink']) assert.ok(SOUNDS[k], k);
  assert.equal(SOUNDS.noise.gain, 0, 'the noise fx is silent by default');
  const card = SOUNDS.card.freqs.map((f) => f / SOUNDS.card.freqs[0]);
  for (const [got, want] of card.map((r, i) => [r, [1, 2.76, 5.4][i]])) assert.ok(Math.abs(got - want) < 0.02, `card partial ${got} vs ${want}`);
});

await test('every recipe has a valid type and numbers in range', () => {
  let n = 0;
  for (const [r, path] of recipes()) {
    n++;
    assert.ok(SOUND_TYPES.includes(r.type), `${path}: type ${r.type}`);
    for (const k of NUMERIC) if (k in r) assert.ok(typeof r[k] === 'number' && Number.isFinite(r[k]), `${path}.${k} is not a number`);
    assert.ok(typeof r.gain === 'number' && r.gain >= 0 && r.gain <= LIMITS.gain, `${path}: gain ${r.gain}`);
    assert.ok(r.gain <= 0.15, `${path}: shipped sounds stay under 0.15 peak (${r.gain})`);
    assert.ok(typeof r.dur === 'number' && r.dur > 0 && r.dur <= LIMITS.dur, `${path}: dur ${r.dur}`);
    if ('delay' in r) assert.ok(r.delay >= 0 && r.delay <= LIMITS.delay, `${path}: delay`);
    if ('attack' in r) assert.ok(r.attack >= 0 && r.attack < r.dur, `${path}: attack must be shorter than dur`);
    if ('rev' in r) assert.ok(r.rev >= 0 && r.rev <= 1, `${path}: rev`);
    if ('pan' in r) assert.ok(r.pan >= -1 && r.pan <= 1, `${path}: pan`);
    if ('vary' in r) assert.ok(r.vary > 0 && r.vary <= 0.5, `${path}: vary`);
    const freqs = [r.freq, r.to, r.lp, r.bright, ...(r.freqs || [])].filter((f) => f !== undefined);
    for (const f of freqs) assert.ok(typeof f === 'number' && f >= LIMITS.freqMin && f <= LIMITS.freqMax, `${path}: frequency ${f}`);
    if (r.type === 'tone') { assert.ok(WAVES.includes(r.wave), `${path}: wave ${r.wave}`); assert.ok(r.freq, `${path}: tone needs freq`); }
    if (r.type === 'noise') {
      assert.ok(NOISE_COLOURS.includes(r.color), `${path}: color ${r.color}`);
      assert.ok(FILTERS.includes(r.filter), `${path}: filter ${r.filter}`);
      assert.ok(r.freq, `${path}: noise needs a filter freq`);
    }
    if (r.type === 'chord') {
      assert.ok(Array.isArray(r.freqs) && r.freqs.length, `${path}: chord needs freqs`);
      assert.ok(WAVES.includes(r.wave || 'sine'), `${path}: wave`);
      if (r.gains) { assert.equal(r.gains.length, r.freqs.length, `${path}: one gain per freq`); for (const g of r.gains) assert.ok(g >= 0 && g <= 1); }
    }
    if (r.type === 'pluck') assert.ok(r.freq || r.freqs?.length, `${path}: pluck needs freq or freqs`);
    // Even with every step of an arpeggio, a sound is over within LIMITS.dur + 1 s.
    assert.ok((r.delay || 0) + (r.step || 0) * ((r.freqs?.length || 1) - 1) + r.dur <= LIMITS.dur + 1, `${path}: too long overall`);
  }
  assert.ok(n > 40);
});

await test('audio.js and atmos.js import in Node without a window', async () => {
  assert.equal(typeof globalThis.window, 'undefined');
  const audio = await import('../src/audio.js');
  const atmos = await import('../src/atmos.js');
  assert.equal(typeof audio.Audio, 'function');
  assert.equal(typeof audio.installSoundUi, 'function');
  assert.equal(typeof atmos.Atmos, 'function');
  // An Audio made in Node stays quiet and harmless: no context, no throw.
  const a = new audio.Audio(true, { audio: { master: 0.5 } });
  a.ensure(); a.play('hit'); a.tone(220, 110, 0.1); a.music(true);
  assert.equal(a.ctx, null);
  assert.equal(a.on, false, 'with no WebAudio it switches itself off');
  assert.equal(a.vol.master, 0.5);
  assert.equal(new audio.Audio(false).toggle(), false, 'toggle in Node: still nothing to play on');
});

await test('ambience keys follow the depth bands, and darken with depth', async () => {
  const { ambienceForDepth, ambienceKey, depthCutoff } = await import('../src/audio.js');
  const want = { 0: 'town', 1: 'drip', 2: 'drip', 3: 'tallow', 5: 'tallow', 6: 'canal', 8: 'canal', 9: 'forge', 10: 'forge', 11: 'choir', 12: 'choir', 13: 'roots', 14: 'roots', 15: 'warden' };
  for (const [d, k] of Object.entries(want)) assert.equal(ambienceForDepth(+d), k, `depth ${d}`);
  assert.equal(ambienceKey({ s: { depth: 7 } }), 'canal');
  assert.equal(ambienceKey({ s: { depth: 7 }, district: () => ({ ambience: 'forge' }) }), 'forge', 'a district wins');
  assert.equal(Math.round(depthCutoff(1)), 8000);
  assert.equal(Math.round(depthCutoff(14)), 2500);
  for (let d = 2; d <= 14; d++) assert.ok(depthCutoff(d) < depthCutoff(d - 1));
});

await test('the title tune is the same all day and changes between days', async () => {
  const { dailyTune, scaleFreq } = await import('../src/audio.js');
  const a = dailyTune(new Date(2026, 11, 8, 9)), b = dailyTune(new Date(2026, 11, 8, 22)), c = dailyTune(new Date(2026, 11, 9, 9));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.pattern.concat(a.root, a.beat), c.pattern.concat(c.root, c.beat));
  assert.equal(a.pattern.length, 16);
  assert.ok(a.pattern.some((x) => x != null));
  for (const d of a.pattern) if (d != null) { const f = scaleFreq(a.root, d); assert.ok(f > 150 && f < 1200, `note ${f}`); }
});

await test('the fx router picks the right variant', async () => {
  const { Audio } = await import('../src/audio.js');
  const a = new Audio(false);
  const { T } = await import('../src/tiles.js');
  const lv = { w: 3, h: 1, tiles: [T.FLOOR, T.WATER, T.RUBBLE] };
  const g = { player: { x: 0, y: 0 }, level: lv };
  assert.equal(a.fxKey({ t: 'dmg', player: true }, g), 'hurt');
  assert.equal(a.fxKey({ t: 'dmg', crit: true }, g), 'crit');
  assert.equal(a.fxKey({ t: 'dmg' }, g), 'hit');
  assert.equal(a.fxKey({ t: 'death', player: true }, g), 'death');
  assert.equal(a.fxKey({ t: 'death' }, g), 'kill');
  assert.equal(a.fxKey({ t: 'move', id: 0, to: [1, 0] }, g), 'splash');
  assert.equal(a.fxKey({ t: 'move', id: 0, to: [2, 0] }, g), 'step');
  assert.equal(a.fxKey({ t: 'move', id: 0, to: [0, 0] }, g), null, 'no footsteps on plain floor');
  assert.equal(a.fxKey({ t: 'move', id: 4, to: [1, 0] }, g), null, 'only your own steps');
  assert.equal(a.fxKey({ t: 'pickup', x: 0, y: 0 }, g, true), 'gold');
  assert.equal(a.fxKey({ t: 'pickup', x: 0, y: 0 }, g, false), 'pickup');
  assert.equal(a.fxKey({ t: 'wibble' }, g), null, 'unknown fx are quiet');
  assert.equal(a.fxKey({ t: 'noise', kind: 'burst' }, g), 'boom', 'a barrel going up booms');
  assert.equal(a.fxKey({ t: 'noise', kind: 'step' }, g), 'noise', 'other noises keep the silent default');
  assert.equal(a.place({ x: 40, y: 0 }, g), null, 'out of earshot');
  assert.ok(a.place({ x: 5, y: 0 }, g).pan > 0, 'to your right is on the right');
});

await test('forward() works through a real turn without a browser', async () => {
  const { Audio } = await import('../src/audio.js');
  const { makeRegistry } = await import('./sim.mjs');
  const { Game } = await import('../src/game.js');
  const reg = makeRegistry();
  const g = new Game(reg).newRun('sound-test');
  const a = new Audio(false);
  a.forward(g);
  g.enterLevel(1); g.wait();
  a.forward(g);
  assert.equal(a.wantAmb.key, 'drip');
  assert.equal(a.wantAmb.depth, 1);
  assert.ok(a.listening.has('lanternSet'), 'event hooks registered');
  const before = JSON.stringify(g.toJSON());
  a.forward(g);
  assert.equal(JSON.stringify(g.toJSON()), before, 'sound never changes the game');
});

await test('the flame flickers within bounds, more when oil is low', async () => {
  const { flickerAt, smoothNoise, tintFor, ATMOS } = await import('../src/atmos.js');
  let maxFull = 0, maxLow = 0, dips = 0;
  for (let ms = 0; ms < 60000; ms += 37) {
    maxFull = Math.max(maxFull, Math.abs(flickerAt(ms, 900) - 1));
    maxLow = Math.max(maxLow, Math.abs(flickerAt(ms, 150) - 1));
    if (flickerAt(ms, 30) < 0.9) dips++;
    const n = smoothNoise(ms / 1000); assert.ok(n >= -1 && n <= 1);
  }
  assert.ok(maxFull <= ATMOS.flicker + 1e-9 && maxFull > 0.01, `full oil wobble ${maxFull}`);
  assert.ok(maxLow > maxFull && maxLow <= ATMOS.flickerLow + 1e-9, `low oil wobble ${maxLow}`);
  assert.ok(dips > 20, 'the gutter stutter happens');
  // Smooth: neighbouring milliseconds barely differ (without the stutter).
  for (let ms = 0; ms < 5000; ms += 16) assert.ok(Math.abs(flickerAt(ms + 16, 900) - flickerAt(ms, 900)) < 0.01);
  assert.equal(tintFor({ s: { depth: 0 } }), null, 'no fog in town');
  assert.ok(/^#/.test(tintFor({ s: { depth: 9 } })));
  assert.equal(tintFor({ s: { depth: 9 }, district: () => ({ tint: '#123456' }) }), '#123456');
});

await test('Reduce motion survives a change to the system setting', async () => {
  const { installSoundUi, META_KEY } = await import('../src/audio.js');
  const fs = await import('node:fs');
  const store = await import('../src/store.js');
  assert.equal(META_KEY, store.META_KEY, 'audio.js saves settings under the store\'s key');
  const audioSrc = fs.readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
  assert.ok(!/localStorage/.test(audioSrc), 'audio.js writes nothing to storage itself');
  const listeners = [];
  let sys = false;
  const saved = { matchMedia: globalThis.matchMedia, addEventListener: globalThis.addEventListener };
  globalThis.matchMedia = () => ({ get matches() { return sys; }, addEventListener: (_, f) => listeners.push(f) });
  globalThis.addEventListener = () => {};
  try {
    class UI { showTitle() {} }
    installSoundUi(UI);
    const u = new UI();
    u.meta = { reduceMotion: true }; u.sfx = { ensure() {} };
    u.r = { reduced: false };
    // The renderer's own listener, registered first, knows only the system flag.
    listeners.push((e) => { u.r.reduced = e.matches; });
    u.installSound();
    assert.equal(u.r.reduced, true);
    for (sys of [true, false]) for (const f of listeners) f({ matches: sys });
    assert.equal(u.r.reduced, true, 'your choice wins over the system going back to normal');
    u.meta.reduceMotion = false; u.applyMotion();
    assert.equal(u.r.reduced, false);
  } finally { Object.assign(globalThis, saved); }
});

// Every fx type the source pushes, read from the code itself: game.fx.push({ t: '...' }).
function pushedFxTypes() {
  const types = new Map();
  const walk = (dir) => {
    for (const f of readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) {
      if (f.isDirectory()) { walk(`${dir}${f.name}/`); continue; }
      if (!/\.m?js$/.test(f.name)) continue;
      const src = readFileSync(new URL(`${dir}${f.name}`, import.meta.url), 'utf8');
      for (const m of src.matchAll(/fx\.push\(\s*\{\s*t:\s*['"]([A-Za-z_-]+)['"]/g)) if (!types.has(m[1])) types.set(m[1], `${dir}${f.name}`);
    }
  };
  walk('../src/'); walk('../mods/');
  return types;
}

await test('no effect is silent: every fx the source pushes has a sound, or is on the (empty) silent list', () => {
  const types = pushedFxTypes();
  assert.ok(types.size >= 40, `found ${types.size} fx types: the scan is reading the source`);
  for (const t of ['dmg', 'bump', 'proj', 'mirror', 'rally', 'lore', 'unique', 'phase', 'toll', 'relic', 'dawn', 'kindle', 'firstLight']) assert.ok(types.has(t), `the scan finds ${t}`);
  assert.ok(Array.isArray(SILENT_FX));
  assert.deepEqual(SILENT_FX, [], 'nothing is meant to be silent today');
  const missing = [...types].filter(([t]) => !FX_SOUNDS[t] && !SILENT_FX.includes(t)).map(([t, f]) => `${t} (${f})`);
  assert.deepEqual(missing, [], `fx with no sound: ${missing.join(', ')}`);
  for (const t of SILENT_FX) assert.ok(!FX_SOUNDS[t], `${t} is both silent and mapped`);
  for (const t of EVERYWHERE_FX) assert.ok(FX_SOUNDS[t], `${t} is heard everywhere, so it needs a sound`);
});

await test('the frequent sounds stay small: bump and proj are short, quiet and vary', () => {
  for (const k of ['bump', 'proj']) {
    const r = SOUNDS[k];
    assert.ok(!r.also, `${k}: one layer`);
    assert.ok(r.dur <= 0.12, `${k}: ${r.dur}s is too long for something heard every turn`);
    assert.ok(r.gain <= 0.04, `${k}: gain ${r.gain} is too loud for something heard every turn`);
    assert.ok(r.vary >= 0.08, `${k}: needs a little variation`);
    assert.ok(!r.rev, `${k}: no reverb tail`);
  }
  // Quieter than the blow it sits under.
  assert.ok(SOUNDS.bump.gain < SOUNDS.hit.gain / 2);
});

await test('legend sounds play through forward(), not hard-coded tones in ui.js', async () => {
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.ok(!/sfx\.tone\(/.test(ui), 'src/ui.js calls no sfx.tone() any more');
  const { Audio } = await import('../src/audio.js');
  const a = new Audio(false);
  const played = [];
  a.play = (k, o) => played.push([k, o]);
  a._on = true;
  const g = { s: { depth: 3 }, player: { x: 0, y: 0, oil: 500, dial: 2, lanternOn: true, gold: 0 }, reg: { hooks: {} }, level: { w: 1, h: 1, tiles: [0] },
    fx: [{ t: 'unique', x: 60, y: 40 }, { t: 'phase', x: 2, y: 0 }, { t: 'toll', x: 1, y: 1 }, { t: 'relic', x: 0, y: 0 }, { t: 'dawn', x: 0, y: 0 }, { t: 'lore', id: 'grudge' },
      { t: 'bump', id: 0, x: 0, y: 0, dx: 1, dy: 0 }, { t: 'proj', from: [0, 0], to: [3, 0] }, { t: 'mirror', x: 2, y: 0 }, { t: 'rally', x: 4, y: 0 }] };
  a.forward(g);
  const keys = played.map(([k]) => k);
  for (const k of ['unique', 'phase', 'toll', 'relic', 'dawn', 'lore', 'bump', 'proj', 'mirror', 'rally']) assert.ok(keys.includes(k), `${k} plays`);
  assert.deepEqual(played.find(([k]) => k === 'unique')[1].pan, undefined, 'a unique far off is still heard, unpanned');
  // At most three of one sound per action, however many blows land.
  played.length = 0;
  g.fx = Array.from({ length: 9 }, () => ({ t: 'bump', id: 0, x: 0, y: 0, dx: 1, dy: 0 }));
  a.forward(g);
  assert.equal(played.filter(([k]) => k === 'bump').length, 3);
});

await test('a blow is heard where it lands: the engine places its bump, and a far one is silent', async () => {
  const { Game } = await import('../src/game.js');
  const { makeRegistry } = await import('./sim.mjs');
  const { Audio } = await import('../src/audio.js');
  const g = new Game(makeRegistry()).newRun('bump-place', 'wanderer');
  const m = g.s.monsters.find((x) => x.hp > 0);
  assert.ok(m, 'the first level has a monster');
  const victim = g.s.monsters.find((x) => x !== m && x.hp > 0) || g.player;
  g.fx = [];
  g.attack(m, victim);
  const bump = g.fx.find((e) => e.t === 'bump');
  assert.ok(bump, 'attack() pushes a bump');
  assert.equal(bump.x, m.x, 'the bump carries the attacker\'s x');
  assert.equal(bump.y, m.y, 'the bump carries the attacker\'s y');
  const a = new Audio(false);
  a._on = true;
  // Far: move the attacker's recorded spot well out of earshot of the player.
  const far = { ...bump, x: g.player.x + 60, y: g.player.y };
  assert.equal(a.place(far, g), null, 'a blow 60 tiles off is out of earshot');
  const near = { ...bump, x: g.player.x + 6, y: g.player.y };
  const pl = a.place(near, g);
  assert.ok(pl && pl.gain < 1 && pl.pan > 0, 'a blow 6 tiles east is softer and panned right');
  const played = [];
  a.play = (k, o) => played.push([k, o]);
  g.fx = [far, { t: 'dmg', x: far.x, y: far.y }];
  a.forward(g);
  assert.ok(!played.some(([k]) => k === 'bump'), 'forward() plays no scuff for a far blow');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
