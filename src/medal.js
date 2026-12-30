// Faceted medals. Each tier is cut with more sides and in a finer metal than the last.
const NS = 'http://www.w3.org/2000/svg';
const CUT = {
  3: [5, '#8b92a8'], 7: [6, '#c47a4c'], 14: [7, '#b08a3e'], 30: [8, '#c3cad9'],
  60: [10, '#e3ae3f'], 100: [12, '#e0787f'], 365: [16, '#93a2ff'],
};
const node = (tag, attrs) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};
export function medal(days, earned) {
  const [sides, metal] = CUT[days], tier = Object.keys(CUT).indexOf(String(days));
  const svg = node('svg', { viewBox: '-50 -50 100 100', class: `medal${earned ? '' : ' locked'}`, 'aria-hidden': 'true' });
  svg.style.setProperty('--m', metal);
  const at = (i, r) => { const a = (i / sides) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const pts = (list) => list.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' ');
  const ring = (r) => pts(Array.from({ length: sides }, (_, i) => at(i, r)));
  // Bevel: each facet catches light from the upper left according to the way it faces.
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * Math.PI * 2 - Math.PI / 2, lit = Math.cos(a + Math.PI * 0.68);
    const f = node('polygon', { points: pts([at(i, 48), at(i + 1, 48), at(i + 1, 37), at(i, 37)]), class: 'facet' });
    f.style.setProperty('--lit', lit > 0 ? '#fff' : '#0b0d1c');
    f.style.setProperty('--amt', `${Math.round(Math.abs(lit) * 58)}%`);
    svg.append(f);
  }
  svg.append(node('polygon', { points: ring(37), class: 'face' }));
  // A crescent that thickens with every tier.
  const s = 2.5 + tier * 0.9;
  svg.append(node('circle', { r: 27, class: 'moon' }), node('circle', { r: 27, cx: -s * 0.8, cy: -s * 0.5, class: 'shade' }));
  const t = node('text', { x: -s * 0.4, y: 8, 'text-anchor': 'middle', 'font-size': days > 99 ? 20 : 25 });
  t.textContent = days;
  svg.append(t);
  return svg;
}
