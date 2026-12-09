// Tooltip sections: the short paragraphs under a monster's tooltip that say
// something particular about this one (it carries a lantern from your line, the
// Warden remembers your callings). DOM-free: the engine adds sections to what
// describeMonster returns, and the UI turns them into HTML with sectionsHtml.
//
// A section is { id, title?, text, order? }:
//   id     short id; adding a section with an id already there replaces it
//   title  optional bold lead-in ("Carries a lantern")
//   text   the plain-text body (escaped when shown)
//   order  where it sits: lower first (default 50)
//
// Add one with addSection(info, section). Features that change the tooltip later
// (carried lanterns, monster pages) add their own sections the same way.

export const SECTION_ORDER = 50;

export function addSection(info, section) {
  if (!info || !section?.id || !section.text) return info;
  const list = (info.sections ||= []);
  const at = list.findIndex((s) => s.id === section.id);
  const s = { order: SECTION_ORDER, ...section };
  if (at >= 0) list[at] = s; else list.push(s);
  list.sort((a, b) => a.order - b.order);
  return info;
}

export function getSection(info, id) {
  return (info?.sections || []).find((s) => s.id === id) || null;
}

// HTML for a tooltip's sections. esc escapes text for HTML.
export function sectionsHtml(info, esc) {
  return (info?.sections || []).map((s) => `<p class="tipsec" data-sec="${esc(s.id)}">${s.title ? `<b>${esc(s.title)}.</b> ` : ''}${esc(s.text)}</p>`).join('');
}
