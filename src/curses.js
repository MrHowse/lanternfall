// Trade-offs and light curses (the variety sweep, item 2). Data and numbers in
// src/data/affixes.js. Mixed into Game.prototype by src/game.js.
//
// - An affix (it.affix) is a word on one weapon, armour, ring or charm whose
//   fields add to what you wear, good or bad (wornMods).
// - Gear found below comes untried (it.veiled): its plus, affix and curse are
//   hidden until you wear it or have it named.
// - Cursed gear (it.cursed) will not come off once worn (toggleEquip, drop,
//   throw, sell and the stash all refuse) until the curse is lifted by a scroll
//   of absolution or Sister Ama in the Chapel.
import { AFFIXES, CURSE, CURSE_TEXT, FIELD_WORDS, VEIL_KINDS } from './data/affixes.js';

// The worn fields gearEffects() describes, in the order it lists them.
const FIELDS = Object.keys(FIELD_WORDS);

export const curseMethods = {
  affixDef(it) { return (it?.affix && this.reg.affix?.[it.affix]) || null; },
  isVeiled(it) { return !!it?.veiled; },
  // Cursed and worn: it will not come off.
  isStuck(it) { return !!it?.cursed && this.isEquipped(it); },
  // The item definitions whose bonuses count (wornDefs), then the affix on each
  // worn item. Two items with the same affix both count.
  wornMods(defs = this.wornDefs()) {
    const out = defs.slice();
    for (const it of this.wornItems()) { const a = this.affixDef(it); if (a) out.push(a); }
    return out;
  },

  // Extras for a piece of gear found below: untried, maybe cursed, maybe an affix.
  // ex: what rollItemExtras already rolled (a plus). Returns ex.
  rollGear(d, ex, rng = this.rng) {
    if (!VEIL_KINDS.includes(d.kind) || d.relic) return ex;
    const arms = d.kind === 'weapon' || d.kind === 'armour';
    ex.veiled = true;
    // A jewel that `clings` (the drowned oath ring, src/data/charms.js) is always cursed, and nothing more.
    if (d.clings) { ex.cursed = true; return ex; }
    if (rng.chance(CURSE.cursed)) {
      ex.cursed = true;
      if (arms) ex.ench = -rng.int(CURSE.curseEnch[0], CURSE.curseEnch[1]);
      if (!arms || rng.chance(CURSE.curseAffix)) { const a = this.pickAffix(d.kind, 'bad', rng); if (a) ex.affix = a.id; }
    } else if (rng.chance(arms ? CURSE.affix : CURSE.affixJewel)) {
      const tones = Object.entries(CURSE.tones);
      const tone = rng.weighted(tones, ([, w]) => w)?.[0];
      const a = tone && this.pickAffix(d.kind, tone, rng);
      if (a) ex.affix = a.id;
    }
    return ex;
  },
  // A random affix for an item of `kind`, of `tone` (any tone if null).
  pickAffix(kind, tone = null, rng = this.rng) {
    const pool = (this.reg.affixes || AFFIXES).filter((a) => (a.kinds || []).includes(kind) && (!tone || a.tone === tone));
    return pool.length ? rng.weighted(pool, (a) => a.freq ?? 1) : null;
  },

  // The name without its "(cursed)" tag, for log lines that already say it is cursed.
  curseName(it) { return this.itemName(it, true, this.isKnown(it), false); },
  // Show what an untried piece really is. quiet: no log line.
  unveil(it, quiet = false) {
    if (!it?.veiled) return false;
    delete it.veiled;
    if (!quiet) this.msg(CURSE_TEXT.unveiled(this.aName(it)), it.cursed ? 'bad' : 'info');
    return true;
  },
  // Just put on (toggleEquip): untried gear shows what it is, and a curse takes hold.
  wornNow(it) {
    this.unveil(it);
    if (!it.cursed) return;
    this.msg(CURSE_TEXT.clamps(this.curseName(it)), 'bad');
    this.fx.push({ t: 'curse', x: this.player.x, y: this.player.y });
    this.callout?.(this.player.x, this.player.y, 'CURSED', '#b07aff', 2);
    this.discover?.('cursed');
  },
  // Untried gear in your pack.
  veiledGear() { return this.player.inv.filter((it) => it.veiled); },
  // Cursed gear in your pack whose curse you know (it is not untried).
  knownCursed() { return this.player.inv.filter((it) => it.cursed && !it.veiled); },
  // Lift the curse from `items` (default: everything cursed in your pack).
  // Returns how many curses you knew of that lifted.
  liftCurses(items = this.player.inv.filter((it) => it.cursed)) {
    let known = 0;
    for (const it of items) { if (!it.cursed) continue; if (!it.veiled) known++; delete it.cursed; }
    if (known) {
      this.msg(CURSE_TEXT.lifted(known), 'good');
      this.fx.push({ t: 'uncurse', x: this.player.x, y: this.player.y });
      this.discover?.('unbound');
    }
    return known;
  },
  // The log line and refusal when a cursed worn item is asked to come off.
  refuseStuck(it) {
    this.msg(CURSE_TEXT.stuck(this.curseName(it)), 'warn');
    this.fx.push({ t: 'curse', x: this.player.x, y: this.player.y, held: true });
    return false;
  },

  // What a worn item does beyond its plain stats, for the pack, the shop and
  // the floor tooltip: { up: [words], down: [words], notes: [sentences] }.
  // Untried gear shows only what its definition promises.
  gearEffects(it) {
    const d = this.idef(it), up = [], down = [], notes = [];
    if (!d) return { up, down, notes };
    const add = (src, skip = []) => {
      for (const k of FIELDS) {
        if (skip.includes(k) || src[k] == null || src[k] === 0 || (k === 'regen' && src[k] === 1)) continue;
        const [good, words] = FIELD_WORDS[k](src[k]);
        (good ? up : down).push(words);
      }
    };
    // The definition's own downsides (its upsides are in its description);
    // armour's armour and dodge are its plain stats; a lens's notice is in its facts.
    add(d, d.kind === 'armour' ? ['ac', 'dodge'] : d.kind === 'lens' ? ['notice'] : []);
    up.length = 0; // a definition's upsides are already in its description
    if (d.drawback) down.push(d.drawback);
    const a = !it.veiled && this.affixDef(it);
    if (a) add(a);
    if (it.veiled) notes.push(CURSE_TEXT.veiled);
    else if (it.cursed) notes.push(CURSE_TEXT.cursed);
    return { up, down, notes, affix: a ? a.name : null };
  },
  // gearEffects as one line of text ('' when there is nothing to say).
  gearNotes(it) {
    const e = this.gearEffects(it), out = [];
    const cap = (s) => s[0].toUpperCase() + s.slice(1);
    if (e.affix && e.up.length) out.push(`${cap(e.affix)}: ${e.up.join(', ')}.`);
    if (e.down.length) out.push(`Downside${e.down.length > 1 ? 's' : ''}: ${e.down.join(', ')}.`);
    out.push(...e.notes);
    return out.join(' ');
  },
};
