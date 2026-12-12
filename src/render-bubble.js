// A speech bubble over the lamplighter on the guided first descent (group 11i).
// The UI sets renderer.bubble = { id, text, t0, dur } when the lamplighter
// speaks in town (src/ui-guide.js, say()); this draws it over that townsperson
// while you can see them, and drops it when it runs out, when they are gone, or
// on a new level. The log and the guide card still carry the words: the bubble
// only shows who is talking. installBubbleRender(Renderer) adds:
//   drawBubble(g, X, Y, cs, now)
// and wrapBubble(text, n) is the pure line-breaker (tested in tools/test-polish.mjs).

const FONT = 'Georgia, "Times New Roman", serif';
export const BUBBLE_MS = 6000;
export const BUBBLE_CHARS = 28;
// Text size (Text and hints) scales the bubble as it does the rest of the screen.
const FS_SCALE = { small: 0.9, normal: 1, large: 1.12 };

// Greedy word wrap to lines of at most n characters. A word longer than n is cut.
export function wrapBubble(text, n = BUBBLE_CHARS) {
  const lines = [];
  let line = '';
  for (let word of String(text || '').split(/\s+/).filter(Boolean)) {
    while (word.length > n) {
      if (line) { lines.push(line); line = ''; }
      lines.push(word.slice(0, n)); word = word.slice(n);
    }
    if (!word) continue;
    if (!line) line = word;
    else if (line.length + 1 + word.length <= n) line += ' ' + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

// How opaque the bubble is at time t into its life: a quick fade in and a
// slower fade out, or simply on with reduced motion. 0 once it is over.
export function bubbleAlpha(t, dur, reduced) {
  if (t < 0 || t >= dur) return 0;
  if (reduced) return 1;
  return Math.max(0, Math.min(1, t / 200, (dur - t) / 600));
}

export function installBubbleRender(Renderer) {
  const P = Renderer.prototype;

  P.drawBubble = function drawBubble(g, X, Y, cs, now) {
    const b = this.bubble;
    if (!b) return;
    const t = now - b.t0, dur = b.dur || BUBBLE_MS;
    if (t >= dur) { this.bubble = null; return; }
    const m = g.s.monsters.find((q) => q.id === b.id && q.hp > 0);
    if (!m) { this.bubble = null; return; }
    if (!g.canSee(m)) return; // out of sight: the words are in the log
    const a = bubbleAlpha(t, dur, this.reduced);
    if (a <= 0) return;
    const fs = FS_SCALE[(typeof document !== 'undefined' && document.documentElement.dataset.fs) || 'normal'] || 1;
    const size = Math.round(Math.max(12, Math.min(17, cs * 0.36)) * fs);
    const lines = b.lines || (b.lines = wrapBubble(b.text));
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `italic ${size}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lh = Math.round(size * 1.25), pad = Math.round(size * 0.55);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width || l.length * size * 0.5)) + pad * 2;
    const h = lines.length * lh + pad * 1.4;
    const q = this.pos(m, 0);
    const mx = X(q.x) + cs / 2, top = Y(q.y) - cs * 0.15;
    // Kept on the canvas sideways; the tail still points at the speaker.
    const vw = this.W || ctx.canvas.width;
    const bx = Math.max(4 + w / 2, Math.min(vw - 4 - w / 2, mx));
    let by = top - 10 - h / 2;
    // Never over you: if you stand where the bubble would be, it goes up above your head.
    const pq = this.pos(g.player, 0), px = X(pq.x), py = Y(pq.y);
    if (px + cs > bx - w / 2 && px < bx + w / 2 && py + cs > by - h / 2 && py < by + h / 2) by = Math.min(by, py - 6 - h / 2);
    by = Math.max(4 + h / 2, by);
    const r = Math.min(10, h / 3);
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(bx - w / 2, by - h / 2, w, h, r) : ctx.rect(bx - w / 2, by - h / 2, w, h);
    ctx.fillStyle = 'rgba(20,16,12,.92)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffcf7a'; ctx.stroke();
    // The tail: from the bubble's bottom edge down towards the speaker's head.
    const tx = Math.max(bx - w / 2 + 8, Math.min(bx + w / 2 - 8, mx));
    ctx.beginPath();
    ctx.moveTo(tx - 6, by + h / 2 - 0.5); ctx.lineTo(mx, Math.max(by + h / 2 + 4, top)); ctx.lineTo(tx + 6, by + h / 2 - 0.5);
    ctx.closePath(); ctx.fillStyle = 'rgba(20,16,12,.92)'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tx - 6, by + h / 2); ctx.lineTo(mx, Math.max(by + h / 2 + 4, top)); ctx.lineTo(tx + 6, by + h / 2);
    ctx.stroke();
    ctx.fillStyle = '#f3e4c4';
    lines.forEach((l, i) => ctx.fillText(l, bx, by - (lines.length - 1) * lh / 2 + i * lh));
    ctx.restore();
  };
}
