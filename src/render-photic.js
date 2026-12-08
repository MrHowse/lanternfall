// Small marks for photic monsters, drawn over their glyphs: the glow a kindled
// thing carries, a pale wing over a moth that is circling a light, a dot for
// one busy feeding, and an orange mark over one with a grudge. Render-only:
// reads the game, never changes it. Called from the monster loop in render.js.
const hexRgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return h.length === 4 ? [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// The glow round a kindled monster: drawn under its glyph.
export function photicGlow(r, g, m, d, px, py, cs, now) {
  if (d.photic !== 'kindled' || m.disguised) return;
  const c = hexRgb(d.colour || '#bff0ff').join(',');
  const pulse = r.reduced ? 1 : 0.85 + 0.15 * Math.sin(now / 260 + m.id);
  r.glow(px, py, cs * 2.1, `rgba(${c},`, 0.34 * pulse);
}

// The little mark at the top left of the cell.
export function photicMark(r, g, m, d, px, py, cs, now) {
  if (m.disguised || m.asleep) return;
  let mark = null;
  if (m.status?.distracted) mark = ['ʬ', '#f0e0b0'];
  else if (m.feeding > 0) mark = ['•', '#d8a080'];
  else if (m.foe) mark = ['×', '#ffb070'];
  else if (m.carrying === 'lantern') mark = ['¤', '#ffd27a'];
  if (!mark) return;
  const ctx = r.ctx, font = ctx.font;
  const flutter = mark[0] === 'ʬ' && !r.reduced ? Math.sin(now / 90 + m.id) * 1.5 : 0;
  const bx = px - cs * 0.36, by = py - cs * 0.34 + flutter;
  ctx.font = `800 ${Math.round(cs * 0.48)}px "JetBrains Mono", "DejaVu Sans Mono", monospace`;
  ctx.fillStyle = 'rgba(8,10,12,.7)';
  ctx.beginPath(); ctx.arc(bx, by, cs * 0.21, 0, 7); ctx.fill();
  ctx.fillStyle = mark[1];
  ctx.fillText(mark[0], bx, by + 1);
  ctx.font = font;
}
