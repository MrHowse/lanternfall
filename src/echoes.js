// Echoes of the last night, and the Codex (roadmap group 9). An engine mixin (no
// DOM), registered at the bottom of src/game.js and wired by src/packs/echoes.js;
// the numbers and words are in src/data/echoes.js, the book in src/ui-codex.js.
// (The knock's echo is another thing: src/echo.js.)
//
// Per-level state (plain JSON, saved with the level): lv.echoPlaced, and
// lv.lastNight = { x, y, path: [[x, y], ...], scene, end, who, shown, played }
// when the level has an echo. Per-run state: none beyond the Chronicle events.
// A page found is a Chronicle event { t: 'codex', id }; the reducer below files
// it in chron.codex = { pageId: night } when the night ends.
//
// The bot ignores echoes: it never goes looking for one (it plays one only if
// it walks onto it with its light up), and the Codex is only read by people.
import { ECHO, ECHO_SCENES, ECHO_TEXT, WAYS, CODEX } from './data/echoes.js';
import { T } from './tiles.js';
import { idx, inside, inSpecial } from './mapgen.js';
import { Rng, hashSeed } from './rng.js';
import { registerChronicleReducer } from './chronicle.js';
import { DISTRICTS } from './data/districts.js';

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// ---------- the Codex (pure) ----------
export const codexPage = (id) => CODEX.find((p) => p.id === id) || null;
export const chapterPages = (district) => CODEX.filter((p) => p.district === district);
export const CODEX_DISTRICTS = [...new Set(CODEX.map((p) => p.district))];

// The page ids found: the Chronicle's, plus any Chronicle events not yet folded in.
export function codexFound(codex = {}, events = []) {
  const out = new Set(Object.keys(codex || {}).filter((id) => codexPage(id)));
  for (const e of events || []) if (e?.t === 'codex' && codexPage(e.id)) out.add(e.id);
  return out;
}
// Is a district's whole chapter found?
export function chapterDone(district, found) {
  const pages = chapterPages(district);
  return pages.length > 0 && pages.every((p) => found.has(p.id));
}
// The next page of a chapter not yet found, or null.
export function nextPage(district, found) {
  return chapterPages(district).find((p) => !found.has(p.id)) || null;
}

// A page joins the Codex when its night ends: chron.codex[id] = the night.
registerChronicleReducer('codex', (c, e) => {
  const pg = codexPage(e.id);
  if (!pg || c.codex[e.id]) return null;
  c.codex[e.id] = c.night;
  const lines = [ECHO_TEXT.nightPage(pg.title)];
  if (chapterDone(pg.district, codexFound(c.codex))) lines.push(ECHO_TEXT.nightChapter(districtName(pg.district)));
  return lines;
});

// A district's name ('The Cellarways').
export const districtName = (id) => DISTRICTS.find((d) => d.id === id)?.name || id;

// Fill a scene's {who} / {Who}.
export function sceneText(text, who) {
  const w = who || ECHO_TEXT.delver;
  return text.replace(/\{Who\}/g, w[0].toUpperCase() + w.slice(1)).replace(/\{who\}/g, w);
}

// Which way (x, y) lies from (fx, fy), in words.
export function wayTo(fx, fy, x, y) {
  const a = Math.atan2(y - fy, x - fx);
  return WAYS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

export const echoesMethods = {
  // ---------- placing (levelStart, first arrival) ----------
  // On the echoes' own seed stream (never this.rng), so the level is unchanged.
  placeLastNight() {
    const s = this.s, lv = this.level, p = this.player;
    if (!lv || !s.depth || lv.echoPlaced) return;
    lv.echoPlaced = true;
    if (s.depth < ECHO.depth[0] || s.depth > ECHO.depth[1]) return;
    const district = this.districtFor?.(s.depth)?.id;
    const scenes = ECHO_SCENES[district];
    if (!scenes?.length) return;
    const rng = new Rng(hashSeed(`${s.seed}:echo:${s.depth}`));
    if (!rng.chance(ECHO.chance)) return;
    const start = lv.start || (p ? { x: p.x, y: p.y } : null);
    const floor = (x, y) => inside(lv, x, y) && lv.tiles[idx(lv, x, y)] === T.FLOOR;
    const cands = [];
    for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) {
      if (!floor(x, y) || inSpecial(lv, x, y)) continue;
      if (start && cheb(x, y, start.x, start.y) < ECHO.fromStart) continue;
      if (lv.stairs && x === lv.stairs.x && y === lv.stairs.y) continue;
      cands.push([x, y]);
    }
    if (!cands.length) return;
    const [x, y] = cands[rng.int(0, cands.length - 1)];
    // The walk: a shortest path over floor to a tile a few steps off.
    const want = rng.int(ECHO.walk[0], ECHO.walk[1]);
    const prev = new Map([[idx(lv, x, y), -1]]);
    let q = [[x, y]], ends = [];
    for (let d = 0; d < want && q.length; d++) {
      const nq = [];
      for (const [cx, cy] of q) for (const [dx, dy] of N8) {
        const nx = cx + dx, ny = cy + dy, j = idx(lv, nx, ny);
        if (!floor(nx, ny) || prev.has(j)) continue;
        prev.set(j, idx(lv, cx, cy));
        nq.push([nx, ny]);
      }
      if (nq.length) ends = nq;
      q = nq;
    }
    const path = [];
    if (ends.length) {
      const [ex, ey] = ends[rng.int(0, ends.length - 1)];
      for (let j = idx(lv, ex, ey); j !== -1; j = prev.get(j)) path.unshift([j % lv.w, (j / lv.w) | 0]);
    } else path.push([x, y]);
    const ends3 = Object.entries(ECHO.ends);
    const end = rng.weighted(ends3, ([, w]) => w)[0];
    // A fallen delver of your line, when there is one (none in today's descent or a walked road).
    const line = s.daily || s.walk ? [] : (s.chron?.line || []).filter((r) => r?.name).slice(0, 3);
    // `who` is drawn last, so the scene and the cache's seed do not hang on whether you have a line.
    const scene = rng.int(0, scenes.length - 1), seed = rng.int(0, 1e9);
    const who = line.length ? line[rng.int(0, line.length - 1)].name : null;
    lv.lastNight = { x, y, path, scene, end, who, district, shown: false, played: false, seed };
  },

  // ---------- seeing it ----------
  // The level's echo, if it has one that has not played.
  lastNight() {
    const e = this.level?.lastNight;
    return e && !e.played ? e : null;
  },
  // Is it in your light now? Only your own lantern shows it, at ECHO.sight or more
  // (a calling's trait.echoSight lowers that: the Archivist reads them by Wick light).
  lastNightShown() {
    const e = this.lastNight(), p = this.player;
    if (!e || !this.vis || !this.vis[idx(this.level, e.x, e.y)]) return false;
    const st = this.stats();
    return !!st.lit && st.light >= (this.trait?.('echoSight') ?? ECHO.sight) && Math.hypot(e.x - p.x, e.y - p.y) <= st.light + 0.5;
  },
  // The echo at (x, y), if it shows there now (the tooltip).
  lastNightAt(x, y) {
    const e = this.lastNight();
    return e && e.x === x && e.y === y && this.lastNightShown() ? e : null;
  },
  // After each move: the first sight of it, and stepping into it.
  lastNightCheck() {
    const e = this.lastNight();
    if (!e || this.s.over) return;
    const shown = this.lastNightShown();
    if (shown && !e.shown) {
      e.shown = true;
      this.msg(e.who ? ECHO_TEXT.seen : ECHO_TEXT.seenOld, 'story');
      this.fx.push({ t: 'echoShimmer', x: e.x, y: e.y });
      this.interrupt = this.interrupt || 'echo';
    }
    const p = this.player;
    if (shown && p.x === e.x && p.y === e.y) this.playLastNight();
  },

  // ---------- the scene ----------
  playLastNight() {
    const e = this.lastNight();
    if (!e) return false;
    e.played = true;
    const lv = this.level, rng = new Rng(e.seed >>> 0 || 1);
    const scenes = ECHO_SCENES[e.district] || [];
    this.msg(ECHO_TEXT.start, 'story');
    if (scenes[e.scene]) this.msg(sceneText(scenes[e.scene], e.who), 'story');
    const [ex, ey] = e.path[e.path.length - 1] || [e.x, e.y];
    this.fx.push({ t: 'echoScene', x: e.x, y: e.y, path: e.path.map((c) => [...c]) });
    this.discover?.('echo');
    let ending = e.end;
    if (ending === 'cache') {
      const n = rng.int(ECHO.cacheCount[0], ECHO.cacheCount[1]);
      for (let k = 0; k < n; k++) {
        const [type, , qty] = rng.weighted(ECHO.cache.filter(([id]) => this.reg.item[id]), (c) => c[1]) || [];
        if (!type) continue;
        const it = this.makeItem(type, { x: ex, y: ey, qty: qty || 1 });
        it.seen = true;
        this.s.items.push(it);
      }
      this.msg(ECHO_TEXT.ends.cache, 'good');
    } else if (ending === 'warning') {
      const near = (lv.traps || []).filter((t) => !t.found && cheb(t.x, t.y, ex, ey) <= ECHO.warnRadius);
      if (near.length) {
        for (const t of near) { t.found = true; lv.seen[idx(lv, t.x, t.y)] = 1; }
        this.msg(ECHO_TEXT.ends.warning, 'warn');
        this.msg(ECHO_TEXT.traps(near.length), 'warn');
      } else {
        // No traps: they look towards the strongest thing on the level.
        const m = this.s.monsters.filter((o) => o.hp > 0 && !this.mdef(o).townsfolk && !o.peaceful)
          .sort((a, b) => (this.mdef(b).xp || 0) - (this.mdef(a).xp || 0))[0];
        if (m) this.msg(ECHO_TEXT.ends.warningLooks(`${this.mdef(m).unique || this.mdef(m).boss ? '' : 'a '}${this.mdef(m).name}`, wayTo(ex, ey, m.x, m.y)), 'warn');
        else this.msg(ECHO_TEXT.ends.warning, 'warn');
      }
    } else {
      const found = codexFound(this.s.chron?.codex, this.s.chronOut);
      const pg = nextPage(e.district, found);
      if (pg) {
        this.chronEvent({ t: 'codex', id: pg.id });
        this.msg(ECHO_TEXT.ends.page, 'good');
        this.msg(ECHO_TEXT.pageFound(pg.title), 'story');
        found.add(pg.id);
        if (chapterDone(e.district, found)) this.msg(ECHO_TEXT.chapterDone(districtName(e.district)), 'story');
        this.fx.push({ t: 'codexPage', x: ex, y: ey });
      } else this.msg(ECHO_TEXT.ends.pageKnown, 'dim');
    }
    this.emit('lastNight', e, ending);
    return true;
  },

  // ---------- the chapter's reward ----------
  // On arrival (first or not) at the first depth of a district whose whole
  // chapter the Chronicle holds, that depth's stairs down are on your map.
  // Only the district's first depth: every depth cost a veteran about 2 points.
  // Not in today's descent or a walked road.
  chapterStairs() {
    const s = this.s, lv = this.level;
    if (!lv || !s.depth || s.daily || s.walk || !lv.stairs) return false;
    const dist = this.districtFor?.(s.depth);
    const d = dist?.id;
    if (!d || s.depth !== dist.depths?.[0] || !chapterDone(d, codexFound(s.chron?.codex))) return false;
    const i = idx(lv, lv.stairs.x, lv.stairs.y);
    if (lv.seen[i]) return false;
    lv.seen[i] = 1;
    lv.version = (lv.version || 0) + 1;
    this.msg(ECHO_TEXT.stairsKnown(districtName(d)), 'info');
    return true;
  },
};

