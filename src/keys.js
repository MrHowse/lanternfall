// Keyboard remapping (group 11f): the pure part. No DOM, so tools/test-keys.mjs
// runs it in Node. The sheet that uses it is src/ui-keys.js.
//
// Two tables decide what a key does in play:
//   - the keymap (KEYMAP in src/ui.js): key -> action, e.g. { x: 'explore' };
//   - the directions (DIRS here): key -> [dx, dy], e.g. { k: [0, -1] }.
// The player's changes are kept in meta (settings, not the save or the Chronicle):
//   meta.keys = { act: { key: action or null }, dir: { key: [dx, dy] or null } }
// null takes a default key away. effectiveKeymap and effectiveDirs lay the
// changes over the defaults; bindKey makes a change and keeps every key to one
// meaning.
//
// Rules:
//   - Esc, Tab and Enter (RESERVED), the arrows, Home, End, Page Up, Page Down
//     and the numpad are fixed (FIXED): they cannot be given to anything else,
//     and a change never takes them away. Arrows and the numpad always move.
//   - A direction's changeable key is a letter, kept lower case: Shift and that
//     letter runs. So a letter that moves blocks its upper case as an action.
//   - Changing an action's key replaces its changeable keys with the new one.
//     If the new key belonged to something left with no key at all, that thing
//     takes the action's old key instead (a swap).

export const DIR_IDS = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'];
export const DIR_VECS = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0], nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1] };
export const DIR_LABEL = { n: 'Move up', s: 'Move down', w: 'Move left', e: 'Move right', nw: 'Move up-left', ne: 'Move up-right', sw: 'Move down-left', se: 'Move down-right' };
// The default direction keys, by direction: arrow or Home/End/Page key, letter, numpad.
export const DIR_KEYS = {
  n: ['ArrowUp', 'k', 'Numpad8'], s: ['ArrowDown', 'j', 'Numpad2'], w: ['ArrowLeft', 'h', 'Numpad4'], e: ['ArrowRight', 'l', 'Numpad6'],
  nw: ['Home', 'y', 'Numpad7'], ne: ['PageUp', 'u', 'Numpad9'], sw: ['End', 'b', 'Numpad1'], se: ['PageDown', 'n', 'Numpad3'],
};
// key -> [dx, dy], the table play reads (the same keys as before remapping existed).
export const DIRS = {};
for (const id of DIR_IDS) for (const key of DIR_KEYS[id]) DIRS[key] = DIR_VECS[id];

export const RESERVED = ['Escape', 'Tab', 'Enter'];
const NAV = ['Home', 'End', 'PageUp', 'PageDown'];
export const isFixedKey = (key) => RESERVED.includes(key) || NAV.includes(key) || /^Arrow/.test(key) || /^Numpad/.test(key);
// The number a key picks in a sheet of choices (a perk, a gift, a service, a
// contract, a ring's hand), or 0. A numpad key picks nothing: with NumLock on it
// types a digit, but it is the player's next move (the numpad always moves).
export const sheetDigit = (e) => (/^Numpad/.test(e.code || '') ? 0 : Number(e.key));
// Keys a capture waits past rather than binds (pressed on their own).
export const IGNORED_KEYS = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'Dead', 'Unidentified', 'Process', 'OS', 'Fn', 'ContextMenu'];
// A letter in any script: it has an upper and a lower case.
export const isLetter = (key) => typeof key === 'string' && [...key].length === 1 && key.toLowerCase() !== key.toUpperCase();
const sameVec = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];
export const dirOf = (vec) => DIR_IDS.find((id) => sameVec(DIR_VECS[id], vec)) || null;

// The keymap with the player's changes laid over it.
export function effectiveKeymap(keymap, ov) {
  const m = { ...keymap };
  for (const [k, a] of Object.entries(ov?.act || {})) { if (isFixedKey(k)) continue; if (a == null) delete m[k]; else m[k] = a; }
  // A key that moves is not also an action, nor is a moving letter's upper case (Shift runs).
  for (const [k, v] of Object.entries(ov?.dir || {})) if (v && !isFixedKey(k)) { delete m[k]; if (isLetter(k)) delete m[k.toUpperCase()]; }
  return m;
}

// The direction keys with the player's changes laid over them.
export function effectiveDirs(dirs, ov) {
  const d = { ...dirs };
  for (const [k, v] of Object.entries(ov?.dir || {})) { if (isFixedKey(k)) continue; if (v == null) delete d[k]; else d[k] = v; }
  for (const [k, a] of Object.entries(ov?.act || {})) if (a != null && !isFixedKey(k)) delete d[k];
  return d;
}

// The keys an action has now, in keymap order; and the keys a direction has.
export const keysOf = (km, action) => Object.keys(km).filter((k) => km[k] === action);
export const dirKeysOf = (dr, id) => Object.keys(dr).filter((k) => sameVec(dr[k], DIR_VECS[id]));

// The key to show for a default key (a hint's key, an objective's), once the
// player's changes are made: the first key that now does what that key did by
// default, or null when nothing does. Keys that do the same as by default show as
// they are.
export function keyFor(keymap, dirs, km, dr, defaultKey) {
  if (keymap[defaultKey] != null) {
    const act = keymap[defaultKey];
    if (km[defaultKey] === act) return defaultKey;
    return keysOf(km, act)[0] ?? null;
  }
  if (dirs[defaultKey]) {
    const id = dirOf(dirs[defaultKey]);
    if (sameVec(dr[defaultKey], dirs[defaultKey])) return defaultKey;
    return dirKeysOf(dr, id).find((k) => !isFixedKey(k)) ?? dirKeysOf(dr, id)[0] ?? null;
  }
  return defaultKey;
}

// A fresh copy of the overrides, with only entries that differ from the defaults.
const clone = (ov) => ({ act: { ...(ov?.act || {}) }, dir: Object.fromEntries(Object.entries(ov?.dir || {}).map(([k, v]) => [k, v && [...v]])) });
export const isEmpty = (ov) => !Object.keys(ov?.act || {}).length && !Object.keys(ov?.dir || {}).length;

// Give `key` to `target`: an action of the keymap ('explore'), or a direction
// ('dir:n'). Returns { ov, refused, moved, swapped, unbound, freed }:
//   refused: why it was not done ('fixed', 'letter', 'run', 'same'), with ov unchanged;
//   moved:   [{ key, from }] keys taken from something else (from: an action or 'dir:..');
//   swapped: { key, to } the target's old key given to what lost the new one, or null;
//   unbound: actions left with no key at all;
//   freed:   the target's old keys that now do nothing.
export function bindKey(ov, key, target, keymap, dirs = DIRS) {
  const out = { ov, refused: null, moved: [], swapped: null, unbound: [], freed: [] };
  if (typeof key !== 'string' || !key || IGNORED_KEYS.includes(key)) return { ...out, refused: 'ignored' };
  if (isFixedKey(key)) return { ...out, refused: 'fixed' };
  const isDir = target.startsWith('dir:');
  const dirId = isDir ? target.slice(4) : null;
  if (isDir && !DIR_VECS[dirId]) return { ...out, refused: 'unknown' };
  if (isDir && !isLetter(key)) return { ...out, refused: 'letter' };
  if (isDir) key = key.toLowerCase();
  const km = effectiveKeymap(keymap, ov), dr = effectiveDirs(dirs, ov);
  // Shift and a moving letter runs, so its upper case can't be an action.
  if (!isDir && isLetter(key) && key !== key.toLowerCase() && dr[key.toLowerCase()]) return { ...out, refused: 'run' };
  const owner = (k) => (dr[k] ? 'dir:' + dirOf(dr[k]) : km[k] ?? null);
  if (owner(key) === target) return { ...out, refused: 'same' };

  const next = clone(ov);
  // Write one key's meaning, keeping only what differs from the defaults.
  const setAct = (k, a) => { if ((keymap[k] ?? null) === a) delete next.act[k]; else next.act[k] = a; };
  const setDir = (k, v) => { if (sameVec(dirs[k], v) || (!dirs[k] && v == null)) delete next.dir[k]; else next.dir[k] = v ? [...v] : null; };
  const clear = (k) => { setAct(k, null); setDir(k, null); };

  // The target's own changeable keys go.
  const old = (isDir ? dirKeysOf(dr, dirId) : keysOf(km, target)).filter((k) => !isFixedKey(k));
  for (const k of old) clear(k);
  // The new key leaves what had it.
  const prev = owner(key);
  if (prev) out.moved.push({ key, from: prev });
  clear(key);
  if (isDir) {
    setDir(key, DIR_VECS[dirId]);
    // Its upper case now runs: an action there loses it.
    const up = key.toUpperCase(), upAct = km[up];
    if (upAct != null && up !== key) { setAct(up, null); out.moved.push({ key: up, from: upAct }); }
  } else setAct(key, target);

  // Something left with no key at all takes the target's old key, if it can.
  let km2 = effectiveKeymap(keymap, next), dr2 = effectiveDirs(dirs, next);
  if (prev) {
    const empty = prev.startsWith('dir:') ? !dirKeysOf(dr2, prev.slice(4)).some((k) => !isFixedKey(k)) : !keysOf(km2, prev).length;
    const give = old.find((k) => (prev.startsWith('dir:') ? isLetter(k) : !(isLetter(k) && k !== k.toLowerCase() && dr2[k.toLowerCase()])));
    if (empty && give != null) {
      if (prev.startsWith('dir:')) { setDir(give, DIR_VECS[prev.slice(4)]); const up = give.toUpperCase(); if (up !== give && km2[up] != null) { out.moved.push({ key: up, from: km2[up] }); setAct(up, null); } }
      else setAct(give, prev);
      out.swapped = { key: give, to: prev };
      km2 = effectiveKeymap(keymap, next); dr2 = effectiveDirs(dirs, next);
    }
  }
  out.freed = old.filter((k) => !(k in km2) && !(k in dr2));
  for (const { from } of out.moved) if (!from.startsWith('dir:') && !keysOf(km2, from).length && !out.unbound.includes(from)) out.unbound.push(from);
  out.ov = next;
  return out;
}

// Take every changeable key from an action (or a direction's letters).
export function unbindAll(ov, target, keymap, dirs = DIRS) {
  const km = effectiveKeymap(keymap, ov), dr = effectiveDirs(dirs, ov);
  const isDir = target.startsWith('dir:');
  const old = (isDir ? dirKeysOf(dr, target.slice(4)) : keysOf(km, target)).filter((k) => !isFixedKey(k));
  const next = clone(ov);
  for (const k of old) {
    if (keymap[k] != null) next.act[k] = null; else delete next.act[k];
    if (dirs[k]) next.dir[k] = null; else delete next.dir[k];
  }
  return { ov: next, freed: old };
}

// Drop anything malformed from stored overrides (an old or hand-edited meta).
export function cleanOverrides(ov) {
  const out = { act: {}, dir: {} };
  if (!ov || typeof ov !== 'object') return out;
  for (const [k, a] of Object.entries(ov.act || {})) if (!isFixedKey(k) && (a === null || typeof a === 'string')) out.act[k] = a;
  for (const [k, v] of Object.entries(ov.dir || {})) if (!isFixedKey(k) && (v === null || (Array.isArray(v) && dirOf(v)))) out.dir[k] = v && [...v];
  return out;
}
