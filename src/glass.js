// Liquid glass: the rim of a pane bends whatever is behind it, like the edge of a thick lens.
// Only Chromium can bend a backdrop; elsewhere the stylesheet's plain blurred glass stays.
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

// Red carries the sideways bend and green the vertical one; mid-grey means "leave alone".
function lens(w, h, r, rim) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2;
    const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
    const depth = r - len - Math.min(Math.max(qx, qy), 0); // distance in from the edge
    let nx = 0, ny = 0;
    if (len > 0) { nx = (ox / len) * Math.sign(px); ny = (oy / len) * Math.sign(py); } else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
    const t = Math.max(0, Math.min(1, 1 - depth / rim)), bend = 1 - Math.sqrt(1 - t * t); // a rounded shoulder
    const i = (y * w + x) * 4;
    img.data[i] = 128 - nx * bend * 127; img.data[i + 1] = 128 - ny * bend * 127; img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

export function liquid(elements) {
  // The highlight on a pane or a glass button follows the pointer.
  addEventListener('pointermove', (p) => {
    for (let e = p.target.closest?.('button, label, .liquid'); e; e = e.parentElement?.closest('.liquid')) e.style.setProperty('--lx', `${p.clientX - e.getBoundingClientRect().left}px`);
  }, { passive: true });
  const chromium = navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium');
  if (!chromium || matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
  const svg = node('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' });
  document.body.append(svg);
  elements.forEach((e, i) => {
    const id = `liquid-${i}`, f = node('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' });
    const map = node('feImage', { x: 0, y: 0, result: 'map', preserveAspectRatio: 'none' });
    f.append(map, node('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: 64, xChannelSelector: 'R', yChannelSelector: 'G' }));
    svg.append(f);
    let was = '', timer = 0;
    const fit = () => {
      const w = Math.round(e.offsetWidth), h = Math.round(e.offsetHeight);
      if (!w || !h || `${w}x${h}` === was) return;
      was = `${w}x${h}`;
      const r = Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, h / 2, w / 2);
      f.setAttribute('width', w); f.setAttribute('height', h); map.setAttribute('width', w); map.setAttribute('height', h);
      map.setAttribute('href', lens(w, h, r, Math.min(26, h / 2)));
      e.style.setProperty('--bend', `url(#${id})`);
    };
    new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(fit, 60); }).observe(e);
  });
}
