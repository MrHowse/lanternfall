// A colour-vision check for developers (group 11g): open the game with
// ?cvd=deut, ?cvd=prot or ?cvd=trit and the whole page (the map, the panels,
// the sheets and tooltips) is drawn as someone with deuteranopia, protanopia or
// tritanopia would see it, through an SVG colour-matrix filter. Nothing in the
// game links to it and nothing is saved: without the query it does nothing.
// Used for the colour-blind audit (roadmap, group 11); tools/test-cvd.mjs checks
// it stays off by default.
//
// The matrices are Machado, Oliveira and Fernandes (2009), severity 1.0, which
// act on linear RGB: the SVG filter's default colour space (linearRGB).
export const CVD = {
  prot: { name: 'protanopia', m: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998] },
  deut: { name: 'deuteranopia', m: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881] },
  trit: { name: 'tritanopia', m: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900] },
};

// The kind asked for by a page's query string, or null (anything unknown is ignored).
export function cvdKind(search) {
  const v = new URLSearchParams(search || '').get('cvd');
  return v && Object.hasOwn(CVD, v) ? v : null;
}

// The feColorMatrix values: the 3x3 matrix as a 4x5 with alpha kept.
export const cvdMatrixValues = (kind) => {
  const m = CVD[kind].m;
  return [m[0], m[1], m[2], 0, 0, m[3], m[4], m[5], 0, 0, m[6], m[7], m[8], 0, 0, 0, 0, 0, 1, 0].join(' ');
};

// A colour as it would look: '#rrggbb' in, '#rrggbb' out (for the audit's sums).
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export function cvdColour(hex, kind) {
  const n = parseInt(hex.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLin(v / 255));
  const m = CVD[kind].m;
  const out = [0, 1, 2].map((r) => Math.max(0, Math.min(1, m[r * 3] * rgb[0] + m[r * 3 + 1] * rgb[1] + m[r * 3 + 2] * rgb[2])));
  return '#' + out.map((v) => Math.round(toSrgb(v) * 255).toString(16).padStart(2, '0')).join('');
}

// Lay the filter over the page for ?cvd=..., and say so in a corner. Returns the kind, or null.
export function installCvd(doc = globalThis.document, search = globalThis.location?.search) {
  const kind = cvdKind(search);
  if (!kind || !doc?.body) return null;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0';
  svg.innerHTML = `<filter id="cvd-filter"><feColorMatrix type="matrix" values="${cvdMatrixValues(kind)}"/></filter>`;
  doc.body.appendChild(svg);
  const st = doc.createElement('style');
  st.id = 'cvd-css';
  st.textContent = '#app,#modal,#hud-tip{filter:url(#cvd-filter)}';
  doc.head.appendChild(st);
  const tag = doc.createElement('div');
  tag.id = 'cvd-tag';
  tag.textContent = `Seen as ${CVD[kind].name} (?cvd, for checking)`;
  tag.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:50;font:12px sans-serif;background:#000c;color:#fff;padding:2px 6px;border-radius:4px;pointer-events:none';
  doc.body.appendChild(tag);
  return kind;
}
