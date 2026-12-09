// Export and import: one JSON file with the run save, the settings and the
// Chronicle, for moving a player between browsers or computers. This file is
// pure and Node-safe (no DOM, no storage, no clock); src/ui-saves.js does the
// file picking, the confirm and the writing.
//
// The file:
//   {
//     format:    'lanternfall-export'   (anything else is not ours)
//     version:   EXPORT_VERSION         (the file layout; newer ones are refused)
//     exported:  a time in ms, for the confirm (optional)
//     chronicle: the Chronicle object, with its own `v` (src/chronicle.js)
//     settings:  lanternfall.meta.v1 without the lifetime data older games kept there
//     save:      the run in progress (Game.toJSON(), with its own `v`), or null
//   }
// Mods' lasting data is in the Chronicle (chron.mods), so it travels with it;
// mods themselves (their code, mods/index.js) do not.
import { CHRONICLE_VERSION, chronicleVersion, migrateChronicle } from './chronicle.js';

export const EXPORT_FORMAT = 'lanternfall-export';
export const EXPORT_VERSION = 1;
// No honest export comes near this; a bigger file is not read at all.
export const EXPORT_MAX_BYTES = 20 * 1024 * 1024;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// The settings as they go into a file: a copy without the lifetime data older
// games kept beside them (totals, runs, legends: the Chronicle holds those now).
export function settingsForExport(meta) {
  const out = plain(meta) ? structuredClone(meta) : {};
  delete out.totals; delete out.runs; delete out.legends;
  return out;
}

// Build the export object. `save` is null when no run is in progress (or the
// one there is over).
export function makeExport({ chronicle, settings, save = null, exported = null }) {
  return {
    format: EXPORT_FORMAT, version: EXPORT_VERSION,
    ...(exported != null ? { exported } : {}),
    chronicle: structuredClone(chronicle),
    settings: settingsForExport(settings),
    save: plain(save) && !save.over ? structuredClone(save) : null,
  };
}

// The file name to offer: lanternfall-2026-12-09.json (from a Date).
export function exportFileName(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `lanternfall-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`;
}

const bad = (error) => ({ ok: false, error });

// Read an export file's text. Nothing is written: the caller replaces what is
// stored only after the player confirms.
//   saveVersion  the run-save version this game plays (SAVE_VERSION)
//   checkSave    optional fn(save) that throws if a save of this version will
//                not load (the UI tries `new Game(reg, save)` on a copy)
// Returns { ok: true, data } or { ok: false, error } with a sentence for the
// player. data = { chronicle (brought up to date), chronicleFrom, settings,
// save (null, or one of this version), aside (a save of another version, to be
// set aside under lanternfall.save.old, or null), asideWhich ('older'|'newer'),
// exported }.
export function readExport(text, { saveVersion, checkSave = null } = {}) {
  if (typeof text !== 'string' || !text.trim()) return bad('That file is empty.');
  if (text.length > EXPORT_MAX_BYTES) return bad('That file is far too big to be a Lanternfall export.');
  let raw;
  try { raw = JSON.parse(text); } catch { return bad('That file is not a Lanternfall export: it is not even JSON text.'); }
  if (!plain(raw) || raw.format !== EXPORT_FORMAT) return bad('That file is not a Lanternfall export.');
  const v = raw.version;
  if (!Number.isInteger(v) || v < 1) return bad('That export is damaged: it has no version.');
  if (v > EXPORT_VERSION) return bad('That export was made by a newer version of Lanternfall than this one, so this one cannot read it.');
  if (raw.chronicle == null) return bad('That export is damaged: its Chronicle is missing.');
  if (!plain(raw.chronicle)) return bad('That export is damaged: its Chronicle is not readable.');
  if (raw.settings != null && !plain(raw.settings)) return bad('That export is damaged: its settings are not readable.');
  if (raw.save != null && !plain(raw.save)) return bad('That export is damaged: its descent is not readable.');
  const cv = chronicleVersion(raw.chronicle);
  if (cv > CHRONICLE_VERSION) return bad('That export’s Chronicle was written by a newer version of Lanternfall than this one, so this one cannot read it.');
  const settings = settingsForExport(raw.settings || {});
  let chronicle, chronicleFrom;
  try {
    // Older settings may still hold legends: the migration chain carries them.
    ({ chron: chronicle, from: chronicleFrom } = migrateChronicle(raw.chronicle, { legacyMeta: raw.settings || {} }));
  } catch { return bad('That export is damaged: its Chronicle cannot be read.'); }
  let save = raw.save && !raw.save.over ? structuredClone(raw.save) : null, aside = null, asideWhich = null;
  if (save) {
    const sv = save.v ?? 1;
    if (sv !== saveVersion) { aside = save; asideWhich = sv > saveVersion ? 'newer' : 'older'; save = null; }
    else if (checkSave) {
      try { checkSave(structuredClone(save)); } catch { return bad('That export is damaged: its descent cannot be loaded.'); }
    }
  }
  const exported = Number.isFinite(raw.exported) ? raw.exported : null;
  return { ok: true, data: { chronicle, chronicleFrom, settings, save, aside, asideWhich, exported } };
}

// What one side of the confirm shows: { nights, wins, lore, run } with run
// { name, depth, level } or null. `save` is a run save (or null).
export function sideSummary(chronicle, save) {
  const c = plain(chronicle) ? chronicle : {};
  const run = plain(save) && !save.over ? { name: save.player?.name || null, depth: Number(save.depth) || 0, level: Number(save.player?.level) || null } : null;
  return {
    nights: Number(c.night) || 0,
    wins: Number(c.totals?.wins) || 0,
    lore: plain(c.lore) ? Object.keys(c.lore).length : 0,
    run,
  };
}
