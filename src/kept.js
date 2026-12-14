// Kept lamps (long game III, roadmap group 10: "Lamp vigils"). A city lamp
// relit on a night stays lit for a night or two: Emberwell's lamplighters keep
// it burning. The numbers and words are src/data/kept.js.
//
// The Chronicle: chron.keptLamps = { [depth]: { nights, night, by } } (from
// Chronicle v6). The 'lampLit' reducer below writes it (a relight sets at least
// KEEP_NIGHTS, a top-up adds one up to KEEP_MAX, and a lamp touched that night
// is spared its loss, so a top-up is usually two nights), and a night's-end hook burns
// it down: every kept lamp not relit or topped up that night loses a night, and
// on a night not won the Warden dims the deepest untouched one by one more. At
// none a lamp goes out, with a Night card line. No clock, no rng: the same
// nights always give the same lamps.
//
// A descent (keptMethods, mixed into Game.prototype at the bottom of game.js):
// a kept lamp is lit on first arrival, after the whole arrival stream (the
// enterLevel wrapper in src/lamps.js calls keepArrive), so nothing that is
// placed on arrival (ink wells, landmarks, caches) places differently. It keeps
// its ring (no wanderers, no ink, a refuge on the Dawn Road) and offers the
// ride home (not on the Dawn Road, which refuses the line), but it is not in s.lamps: it does not thin the Warden, light
// the hall's pillars, starve it, widen Emberwell's glow, or finish a relight
// contract. Topping it up (g beside it: LAMP_OIL from the lantern, or a flask)
// claims it for this descent: it goes into s.lamps with no kindling, no rousing
// and no first light, and the Chronicle hears a 'lampLit' with tended: true.
// The line rides down to a kept depth no deeper than this descent's deepest.
// Not in today's descent, on a walked road, with memories off, or with
// game.noVigils (sim --no-vigils).
//
// Level state: level.lamp.kept (true on a kept lamp; SAVE_VERSION 15).
import { registerChronicleReducer, registerNightEnd } from './chronicle.js';
import { LAMP_DEPTHS, LAMP_OIL, LAMP_FLASK } from './data/lamps.js';
import { KEEP_NIGHTS, KEPT_TEXT, cleanKept, keptTopUp } from './data/kept.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export const keptMethods = {
  // Are kept lamps on this descent?
  keptOn() {
    const s = this.s;
    return !!s && !s.flame?.off && !s.daily && !s.walk && !this.noVigils && !this.reg?.noVigils;
  },
  // This descent's kept lamp at `depth` ({ nights, night, by }), or null.
  keptEntry(depth = this.s?.depth) {
    if (!this.keptOn()) return null;
    const k = this.s.chron?.keptLamps;
    const e = k && typeof k === 'object' ? k[depth] : null;
    return e && Number(e.nights) >= 1 ? e : null;
  },
  // Every kept depth, shallowest first.
  keptDepths() {
    if (!this.keptOn()) return [];
    return Object.keys(cleanKept(this.s.chron?.keptLamps)).map(Number).sort((a, b) => a - b);
  },
  // A kept lamp on this level that this descent has not claimed (topped up).
  keptUnclaimed(lv = this.level) {
    const l = lv?.lamp;
    return !!(l && l.lit && l.kept && !this.s.lamps?.[this.s.depth]);
  },

  // The enterLevel wrapper (src/lamps.js), after the whole arrival: light this
  // level's lamp if the lamplighters kept it. Only on a lamp not yet lit (a first
  // arrival; a kept lamp stays lit, so a revisit finds nothing to do).
  keepArrive() {
    const s = this.s, l = this.level?.lamp;
    if (!s || s.depth <= 0 || !l || l.lit) return false;
    const e = this.keptEntry(s.depth);
    if (!e) return false;
    this.keepLit(l);
    this.msg(KEPT_TEXT.arrive(e.by), 'story');
    this.fx.push({ t: 'lampKept', x: l.x, y: l.y });
    this.discover?.('kept-lamp');
    this.afterMove();
    return true;
  },
  // Light a kept lamp's ring (the tile and lv.lit, as relighting does) and mark it kept.
  keepLit(l = this.level?.lamp) {
    if (!l) return;
    this.lightRing(l);
    l.kept = true;
  },

  // g beside a kept lamp this descent has not claimed: top it up, or ride home.
  offerKept() {
    const l = this.level.lamp, p = this.player, e = this.keptEntry(this.s.depth);
    const n = e ? Number(e.nights) : 1;
    const options = [];
    if (p.inv.some((it) => it.type === LAMP_FLASK)) options.push({ id: 'flask', name: KEPT_TEXT.flask, desc: KEPT_TEXT.flaskDesc });
    if (!p.noLantern && p.oil >= LAMP_OIL) options.push({ id: 'lantern', name: KEPT_TEXT.lantern, desc: KEPT_TEXT.lanternDesc(p.oil) });
    // The Dawn Road (src/dawnroad.js): the line will not carry the stone, so no
    // ride home; with nothing to top it up with, the refusal an own lamp gives.
    const road = !!this.onDawnRoad?.();
    if (road && !options.length) return this.offerLineHome();
    if (!options.length) this.msg(KEPT_TEXT.needOil, 'dim');
    if (!road) options.push({ id: 'home', name: KEPT_TEXT.home, desc: KEPT_TEXT.homeDesc });
    this.s.pendingChoice = { kind: 'lampkept', x: l.x, y: l.y, title: KEPT_TEXT.title, text: KEPT_TEXT.text(n, !road), leave: KEPT_TEXT.leave, options };
    this.interrupt = 'choice';
    return true;
  },
  // Take option i of the kept lamp's choice. Uses no turn.
  chooseKept(c, i) {
    const o = c.options[i];
    if (!o) return false;
    if (o.id === 'home') return this.startRide();
    this.s.pendingChoice = null;
    const l = this.level?.lamp, p = this.player;
    if (!l || l.x !== c.x || l.y !== c.y || !this.keptUnclaimed() || cheb(p.x, p.y, l.x, l.y) !== 1) return false;
    if (o.id === 'flask') {
      const it = p.inv.find((x) => x.type === LAMP_FLASK);
      if (!it) return false;
      this.consume(it);
    } else if (o.id === 'lantern') {
      if (p.noLantern || p.oil < LAMP_OIL) return false;
      p.oil -= LAMP_OIL;
      this.lightDirty?.();
    } else return false;
    return this.tendLamp(l);
  },
  // Paid for: the kept lamp is this descent's. No kindling, no rousing, no first light.
  tendLamp(l = this.level.lamp) {
    const s = this.s, depth = s.depth, e = this.keptEntry(depth);
    l.paid = true; l.roused = true; l.tended = true;
    (s.lamps ||= {})[depth] = true;
    const n = keptTopUp(e ? Number(e.nights) : 0);
    this.msg(KEPT_TEXT.tended(n), 'story');
    this.fx.push({ t: 'lampTend', x: l.x, y: l.y });
    this.callout?.(l.x, l.y, 'Topped up', '#ffd27a', 1);
    this.chronEvent?.({ t: 'lampLit', depth, tended: true });
    this.emit('lampTended', depth, l);
    this.checkBounties?.();
    this.interrupt = 'kindle';
    this.afterMove();
    return true;
  },

  // A line for the map tooltip on a kept lamp, or null.
  keptLook(x, y) {
    const l = this.level?.lamp;
    if (!l || !l.kept || l.x !== x || l.y !== y || this.s.depth <= 0) return null;
    const e = this.keptEntry(this.s.depth);
    const n = e ? Number(e.nights) : 0;
    return this.s.lamps?.[this.s.depth] ? KEPT_TEXT.tipClaimed(keptTopUp(n)) : KEPT_TEXT.tip(n);
  },
};

// ---------- the Chronicle ----------
// A relight (or a top-up: tended) keeps the lamp burning. c is advanceChronicle's
// private copy; e.depth a lamp depth.
export function keepLamp(c, e, summary) {
  const depth = Number(e?.depth);
  if (!Number.isInteger(depth) || depth < LAMP_DEPTHS[0] || depth > LAMP_DEPTHS[1]) return null;
  const k = (c.keptLamps = cleanKept(c.keptLamps));
  const cur = k[depth]?.nights || 0;
  const nights = e.tended ? keptTopUp(cur) : Math.max(cur, KEEP_NIGHTS);
  k[depth] = { nights, night: c.night, by: (typeof summary?.name === 'string' && summary.name) || k[depth]?.by || null };
  return null;
}
registerChronicleReducer('lampLit', keepLamp);

// Night's end: kept lamps not relit or topped up tonight lose a night; on a night
// not won, the Warden dims the deepest of those still burning by one more. Returns the Night
// card lines for lamps that gutter or go out, shallowest first.
export function burnKept(c, summary = {}) {
  const k = cleanKept(c.keptLamps);
  const lines = [];
  const left = Object.keys(k).map(Number).filter((d) => k[d].night !== c.night).sort((a, b) => a - b);
  for (const d of left) k[d].nights--;
  // The deepest one still burning after that (one already burnt down needs no Warden).
  const dimmed = !summary.won ? left.filter((d) => k[d].nights > 0).pop() : undefined;
  if (dimmed != null) k[dimmed].nights--;
  for (const d of Object.keys(k).map(Number).sort((a, b) => a - b)) {
    const gone = k[d].nights <= 0;
    if (d === dimmed) lines.push(gone ? KEPT_TEXT.dimmedOut(d) : KEPT_TEXT.dimmed(d));
    else if (gone) lines.push(KEPT_TEXT.out(d));
    if (gone) delete k[d];
  }
  c.keptLamps = k;
  return lines;
}
registerNightEnd(burnKept);

// Night card lines: several kept lamps going out on one night (left alone, not
// the one the Warden reached for) read as one line, in place of the first.
export function foldKeptLines(lines = []) {
  const one = /^The lamp at depth (\d+) has gone out\.$/;
  const depths = [];
  let at = -1;
  const out = [];
  for (const l of lines) {
    const m = typeof l === 'string' && l.match(one);
    if (!m) { out.push(l); continue; }
    if (at < 0) { at = out.length; out.push(l); }
    depths.push(Number(m[1]));
  }
  if (depths.length > 1) out[at] = KEPT_TEXT.outMany(depths);
  return out;
}
