// Staves (the variety sweep, item 3): wands that never run out. A staff (kind
// 'staff') is zapped with z like a wand, through the same zapWand/zapPath code,
// but it holds at most `max` charges and gathers one back every `recharge` turns
// while you carry it. It is known on sight (no woods to guess at).
//
// Item fields kept on a staff (plain JSON, saved with the pack):
//   it.charges   charges in it now (0..max)
//   it.gather    turns gathered towards the next charge (0 while full)
//
// Also here: the spell effects the staves and the spell scrolls share (hoodMonster,
// surgeAway, chillMonster). Mixed into Game.prototype by src/game.js.
import { STAFF } from './data/staves.js';

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export const staffMethods = {
  isStaff(it) { return this.idef(it)?.kind === 'staff'; },
  // The most charges this staff holds, and the turns it takes to gather one.
  staffMax(it) { return Math.max(1, this.idef(it)?.max ?? STAFF.max); },
  staffEvery(it) { return Math.max(1, this.idef(it)?.recharge ?? STAFF.recharge); },
  // Turns until the next charge comes back (0 when the staff is full).
  staffNextIn(it) {
    if ((it.charges || 0) >= this.staffMax(it)) return 0;
    return Math.max(1, this.staffEvery(it) - (it.gather || 0));
  },
  // "2 of 3 charges · one back every 40 turns (next in 12)" for the pack and the panel.
  staffFacts(it) {
    const n = it.charges || 0, max = this.staffMax(it), next = this.staffNextIn(it);
    return `${n} of ${max} charge${max === 1 ? '' : 's'} · never runs out: a charge comes back every ${this.staffEvery(it)} turns you carry it${next ? ` (next in ${next})` : ' (full)'}`;
  },
  // Said when you try to zap a drained staff (no turn spent).
  staffEmptyText(it) {
    return `Your ${this.idef(it).name} is drained. It gathers its next charge in ${this.staffNextIn(it)} turn${this.staffNextIn(it) === 1 ? '' : 's'}.`;
  },

  // Once a player turn (playerTurnStart): every staff in the pack that is not
  // full gathers a turn; at `recharge` turns it gains a charge, with a log line
  // and the 'staff' fx (its own soft hum, src/data/sounds.js).
  tickStaves() {
    const p = this.player;
    if (!p?.inv?.length) return;
    for (const it of p.inv) {
      const d = this.reg.item[it.type];
      if (d?.kind !== 'staff') continue;
      const max = this.staffMax(it);
      if ((it.charges || 0) >= max) { if (it.gather) it.gather = 0; continue; }
      it.gather = (it.gather || 0) + 1;
      if (it.gather < this.staffEvery(it)) continue;
      it.gather = 0;
      it.charges = (it.charges || 0) + 1;
      this.msg(`Your ${d.name} gathers a charge (${it.charges}/${max}).`, 'dim');
      this.fx.push({ t: 'staff', x: p.x, y: p.y, colour: d.colour || '#ffd37a', full: it.charges >= max });
    }
  },
  // A scroll of recharging fills every staff. Returns how many it filled.
  fillStaves() {
    let n = 0;
    for (const it of this.player.inv) if (this.isStaff(it) && (it.charges || 0) < this.staffMax(it)) { it.charges = this.staffMax(it); it.gather = 0; n++; }
    return n;
  },

  // ---------- spell effects shared by staves and scrolls ----------
  // Hood m in dark: it loses track of you now, and for `turns` turns it cannot
  // pick you out unless it is right beside you (noticePlayer, src/lantern.js).
  // Returns 'boss' or 'blind' when it shrugs the hood off, else true.
  hoodMonster(m, turns = STAFF.hood) {
    const d = this.mdef(m);
    if (d.boss) { this.provoke(m); return 'boss'; }
    if (d.photic === 'blind') { this.provoke(m); return 'blind'; } // it never hunted by sight
    if (m.disguised) this.revealMimic(m);
    m.status.hooded = Math.max(m.status.hooded || 0, turns);
    m.hunting = false; m.target = null; m.lost = 0; m.investigate = null;
    this.fx.push({ t: 'hood', x: m.x, y: m.y, id: m.id });
    return true;
  },
  // Push m `steps` steps straight away from you (the shove from src/arts.js, so
  // walls, chasms, other creatures and oil underfoot all work as for a mace).
  // Returns the last shove's result.
  surgeAway(m, steps = 1) {
    const p = this.player;
    let r = 'held';
    for (let k = 0; k < steps && m.hp > 0 && !m.fell; k++) {
      const dx = Math.sign(m.x - p.x), dy = Math.sign(m.y - p.y);
      r = this.shove(m, dx, dy);
      if (r !== 'moved') break;
    }
    return r;
  },
  // Cold: n damage, and slowed for `turns` turns (bosses are not slowed).
  chillMonster(m, n, turns = STAFF.chillSlow) {
    this.damage(m, n, 'cold', this.player);
    if (m.hp > 0 && !this.mdef(m).boss) this.addStatus(m, 'slow', turns);
    return true;
  },
  // Every cell within r of (x, y), for a freeze (freezeWater keeps only water).
  cellsNear(x, y, r) {
    const out = [];
    for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (cheb(xx, yy, x, y) <= r) out.push([xx, yy]);
    return out;
  },
};
