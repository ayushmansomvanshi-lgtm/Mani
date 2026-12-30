// The opening view: your open dreams as a slow-turning stack of cards, soonest first.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, MeshBasicMaterial, Shape, ExtrudeGeometry, CanvasTexture, SRGBColorSpace,
  BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, PlaneGeometry, Raycaster, Vector2, Color,
} from 'three';
import { dueText } from './logic.js';

const COLORS = { week: ['#6aa5ff', '#8dbbff'], month: ['#e4e7ed', '#cfd4dd'], year: ['#a3abb9', '#8e97a7'] };
// By day the cards are white glass; by night they fade to black.
const DAY = { week: ['#7db1ff', '#b4d2ff', '#2f74e6'], month: ['#c5cddb', '#e1e6ee', '#768091'], year: ['#8f9aad', '#bcc5d3', '#3f4653'] };
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
const MAX = 7; // cards in the stack
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a, b, t) => a + (b - a) * t;

function lines(g, text, width, max) {
  const out = [''];
  for (const word of text.split(/\s+/)) {
    const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (g.measureText(next).width <= width || !out.at(-1)) out[out.length - 1] = next; else out.push(word);
  }
  const cut = out.length > max, kept = out.slice(0, max);
  return kept.map((l, i) => {
    let s = l, end = cut && i === max - 1 ? '…' : '';
    while (g.measureText(s + end).width > width && s.length > 1) { s = s.slice(0, -1).trimEnd(); end = '…'; }
    return s + end;
  });
}

// Draws one card's face. Everything is sized from the card's shorter side.
function paint(c, d, today, W, H, img, night) {
  const s = 1000 / Math.max(W, H);
  c.width = Math.round(W * s); c.height = Math.round(H * s);
  const g = c.getContext('2d'), w = c.width, h = c.height, wide = W > H, pad = w * (wide ? 0.065 : 0.085);
  const day = !night && !img, [a, b, mark = a] = (day ? DAY : COLORS)[d?.horizon ?? 'week'], base = day ? '255 255 255' : '12 13 15';
  if (img) {
    const k = Math.max(w / img.width, h / img.height);
    g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
    const top = g.createLinearGradient(0, 0, 0, h * 0.3);
    top.addColorStop(0, 'rgb(0 0 0 / .5)'); top.addColorStop(1, 'rgb(0 0 0 / 0)');
    g.fillStyle = top; g.fillRect(0, 0, w, h);
  } else {
    const sky = g.createLinearGradient(0, 0, w, h * 0.7);
    sky.addColorStop(0, a); sky.addColorStop(1, b);
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const lit = g.createRadialGradient(w * 0.78, 0, 0, w * 0.78, 0, w * 0.9);
    lit.addColorStop(0, 'rgb(255 255 255 / .42)'); lit.addColorStop(1, 'rgb(255 255 255 / 0)');
    g.fillStyle = lit; g.fillRect(0, 0, w, h);
  }
  const shade = g.createLinearGradient(0, h * (wide ? 0.12 : 0.26), 0, h * 0.78);
  shade.addColorStop(0, `rgb(${base} / 0)`); shade.addColorStop(0.55, `rgb(${base} / .74)`); shade.addColorStop(1, `rgb(${base} / .97)`);
  g.fillStyle = shade; g.fillRect(0, 0, w, h);

  const gloss = g.createLinearGradient(0, 0, w, h);
  gloss.addColorStop(0, 'rgb(255 255 255 / .95)'); gloss.addColorStop(0.3, 'rgb(255 255 255 / .2)'); gloss.addColorStop(0.72, 'rgb(255 255 255 / .12)'); gloss.addColorStop(1, 'rgb(255 255 255 / .7)');
  const m = s * 0.018;
  g.strokeStyle = gloss; g.lineWidth = s * 0.014;
  g.beginPath(); g.roundRect(m, m, w - m * 2, h - m * 2, s * 0.135); g.stroke();

  const unit = wide ? h / 10.5 : w / 11, room = w - pad * 2;
  g.textBaseline = 'alphabetic';
  g.fillStyle = img ? '#fff' : '#0b0b0b';
  g.font = `500 ${unit * 0.72}px ${FONT}`;
  if (d) g.fillText(dueText(d.due, today), pad, pad + unit * 0.7);

  let y = h - pad;
  if (d) { // one mark for every step taken
    const n = 24, gap = room / n, on = Math.min(d.steps.length, n);
    for (let i = 0; i < n; i++) {
      g.fillStyle = i < on ? mark : day ? 'rgb(20 30 60 / .15)' : 'rgb(255 255 255 / .24)';
      g.fillRect(pad + i * gap, y - unit * 0.8, Math.max(3, gap * 0.28), unit * 0.8);
    }
    y -= unit * 1.75;
  }
  g.letterSpacing = `${-unit * 0.02}px`;
  g.font = `400 ${unit * 0.86}px ${FONT}`;
  g.fillStyle = d && !d.why ? (day ? '#565b66' : '#cfd2d9') : day ? '#23262d' : '#f4f5f7';
  const why = lines(g, d ? d.why || 'Why does this matter to you?' : 'Write it down, and why it matters. It will live here.', room, wide ? 2 : 4);
  for (const l of why.reverse()) { g.fillText(l, pad, y); y -= unit * 1.12; }
  y -= unit * 0.32;
  g.letterSpacing = `${-unit * 0.075}px`;
  g.font = `500 ${unit * 1.5}px ${FONT}`;
  g.fillStyle = day ? '#0b0b0b' : '#fff';
  for (const l of lines(g, d ? d.title : 'What do you dream of?', room, wide ? 2 : 4).reverse()) { g.fillText(l, pad, y); y -= unit * 1.56; }
}

function cardGeometry(W, H) {
  const r = 0.15, x = W / 2, y = H / 2, s = new Shape();
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  const g = new ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 14 });
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
  return g;
}

// `cell` marks where the stack sits. The canvas fills the window so nothing is cropped as cards move.
export function createScene(canvas, cell, { onPick, onFront }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 0.1, 80), deck = new Group();
  scene.add(deck);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let dark = true;

  const round = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (length(gl_PointCoord - 0.5) > 0.5) discard;'); };
  const points = (n, at, opts) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(Float32Array.from({ length: n * 3 }, at), 3));
    const m = new PointsMaterial({ sizeAttenuation: false, transparent: true, depthWrite: false, ...opts });
    m.onBeforeCompile = round;
    const p = new Points(g, m);
    p.frustumCulled = false;
    scene.add(p);
    return p;
  };
  const dpr = renderer.getPixelRatio();
  const stars = points(150, (_, i) => (i % 3 === 0 ? (Math.random() - 0.5) * 36 : i % 3 === 1 ? (Math.random() - 0.15) * 15 : -10 - Math.random() * 4), { size: 1.5 * dpr, color: '#ffffff', opacity: 0.38 });
  const COUNT = 120, sparks = points(COUNT, () => 0, { size: 3.4 * dpr, color: '#6aa5ff' });
  const paths = Array.from({ length: COUNT }, () => ({ a: Math.random() * Math.PI * 2, r: 0.9 + Math.random() * 1.7, d: Math.random() * 0.25 }));
  sparks.visible = false;

  // A soft light that swells and settles with your breath.
  const lc = document.createElement('canvas');
  lc.width = lc.height = 512;
  const lg = lc.getContext('2d'), rg = lg.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [t, c] of [[0, '#ffffff'], [0.22, '#b3d1ff'], [0.5, 'rgb(106 165 255 / .45)'], [0.75, 'rgb(106 165 255 / .12)'], [1, 'rgb(106 165 255 / 0)']]) rg.addColorStop(t, c);
  lg.fillStyle = rg; lg.fillRect(0, 0, 512, 512);
  const lightTex = new CanvasTexture(lc);
  lightTex.colorSpace = SRGBColorSpace;
  const light = new Mesh(new PlaneGeometry(4.6, 4.6), new MeshBasicMaterial({ map: lightTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  light.visible = false;
  scene.add(light);

  // Each card drops a soft shadow, on the page and on the cards behind it. Only used by day.
  const sc = document.createElement('canvas');
  sc.width = sc.height = 256;
  const sg = sc.getContext('2d');
  sg.filter = 'blur(16px)'; sg.fillStyle = '#26365f'; sg.beginPath(); sg.roundRect(44, 40, 168, 176, 14); sg.fill();
  const shadowTex = new CanvasTexture(sc), shadowGeo = new PlaneGeometry(1, 1);
  shadowTex.colorSpace = SRGBColorSpace;
  const shadowMat = new MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.34, depthWrite: false });

  let W = 1.85, H = 2.4, geo = cardGeometry(W, H), width = 1, heightPx = 1, raf = 0, last = 0;
  let cards = [], leaving = [], today = '', turn = 0, from = 0, goal = 0, turning = 1, intro = 0, burst = 1, pulse = 1;
  let paused = false, calmness = 0, breath = null, hovered = null, pointer = null, touched = new Map();
  const lean = { x: 0, y: 0, tx: 0, ty: 0 }, edge = new Color('#ffffff');

  function draw(c) {
    paint(c.canvas, c.dream, today, W, H, c.img, dark);
    c.tex?.dispose(); // the size may have changed
    c.tex = new CanvasTexture(c.canvas);
    c.tex.colorSpace = SRGBColorSpace;
    c.tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    c.face.map = c.tex; c.face.needsUpdate = true;
    kick();
  }
  function make(id) {
    const face = new MeshBasicMaterial(), side = new MeshBasicMaterial({ color: edge });
    const c = { id, face, side, canvas: document.createElement('canvas'), mesh: new Mesh(geo, [face, side]), size: 0, img: null, src: '' };
    c.mesh.userData.card = c;
    c.shadow = new Mesh(shadowGeo, shadowMat);
    c.shadow.raycast = () => {}; c.shadow.visible = !dark;
    c.mesh.add(c.shadow);
    deck.add(c.mesh);
    return c;
  }
  function free(c) { c.mesh.removeFromParent(); c.tex?.dispose(); c.face.dispose(); c.side.dispose(); }
  function photo(c, src) {
    if (c.src === src) return;
    c.src = src; c.img = null;
    if (!src) return;
    const img = new Image();
    img.onload = () => { if (c.src === src) { c.img = img; draw(c); } };
    img.src = src;
  }
  const at0 = () => ((Math.round(goal) % cards.length) + cards.length) % cards.length;
  function tell() { onFront(cards[at0()].id, cards.map((c) => c.id)); }
  function bring(i) { // turn the stack until card i is in front, the short way
    const n = cards.length, now = Math.round(goal);
    let step = (((i - now) % n) + n) % n;
    if (step > n / 2) step -= n;
    if (step) { from = turn; goal = now + step; turning = 0; }
    tell();
    kick();
  }

  function update(dreams, day) {
    today = day;
    const front = cards.length ? cards[at0()].id : null;
    const open = dreams.filter((d) => !d.doneOn).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
    const list = open.length ? open.slice(0, MAX) : [null], had = new Map(cards.map((c) => [c.id, c]));
    let lead = null;
    cards = list.map((d) => {
      const id = d?.id ?? '', c = had.get(id) ?? make(id);
      had.delete(id);
      if (d && touched.size && (!touched.has(id) || d.steps.length > touched.get(id))) lead = id; // new, or just moved forward
      const sig = JSON.stringify([d && [d.title, d.why, d.due, d.horizon, d.steps.length], today, W, dark]);
      c.dream = d;
      photo(c, d?.photo ?? '');
      if (c.sig !== sig) { c.sig = sig; draw(c); } else if (!c.src && c.drawnSrc) draw(c);
      c.drawnSrc = c.src;
      return c;
    });
    const won = new Set(dreams.filter((d) => d.doneOn).map((d) => d.id));
    for (const c of had.values()) { if (still.matches) free(c); else { c.out = 0; c.won = won.has(c.id); leaving.push(c); } }
    touched = new Map(dreams.map((d) => [d.id, d.steps.length]));
    const keep = cards.findIndex((c) => c.id === front);
    turn = from = goal = Math.max(0, keep); turning = 1;
    const i = cards.findIndex((c) => c.id === lead);
    if (i >= 0) { if (i === keep) pulse = 0; bring(i); } else tell();
    kick();
  }

  // s = 0 is the front card, larger is further back; -1 to 0 is the front card slipping round to the back.
  function place(c, s, n) {
    const back = (k) => [k * 0.3, k * 0.15, -k * 0.6];
    let p, spin = 0;
    if (s < 0) {
      const t = -s, a = back(0), b = back(n - 1), arc = Math.sin(t * Math.PI);
      p = [mix(a[0], b[0], t) - arc * 1.25, mix(a[1], b[1], t) - arc * 0.1, mix(a[2], b[2], t) - arc * 0.75];
      spin = arc * 0.55;
    } else p = back(s);
    const off = (n - 1) / 2;
    c.mesh.position.set(p[0] - off * 0.3, p[1] - off * 0.15, p[2]);
    c.mesh.rotation.set(0.02, -0.2 + spin, 0.012);
    const far = Math.min(1, Math.max(0, -p[2] / 3.6)), tone = 1 - far * (dark ? 0.45 : 0.1);
    c.shadow.scale.set(W * 1.42, H * 1.4, 1); c.shadow.position.set(0.03, -0.12, -0.03);
    c.face.color.setScalar(tone); c.side.color.copy(edge).multiplyScalar(tone);
    const bump = pulse < 1 && Math.abs(s) < 0.5 ? Math.sin(pulse * Math.PI) * 0.07 : 0;
    c.mesh.scale.setScalar(Math.max(0.0001, c.size * (1 + bump + (hovered === c ? 0.025 : 0))));
  }

  function resize() {
    width = canvas.clientWidth; heightPx = canvas.clientHeight;
    if (!width || !heightPx) return;
    const r = cell.getBoundingClientRect(), wide = r.width > r.height * 1.25, w = wide ? 2.75 : 1.85, h = wide ? 1.75 : 2.4;
    if (w !== W) {
      W = w; H = h; geo.dispose(); geo = cardGeometry(W, H);
      for (const c of [...cards, ...leaving]) { c.mesh.geometry = geo; if (c.canvas.width) draw(c); }
    }
    renderer.setSize(width, heightPx, false);
    aim();
    renderer.render(scene, camera); // resizing clears the canvas, so draw now rather than next frame
    kick();
  }
  function aim() {
    const c = cell.getBoundingClientRect(), q = ease(calmness), wide = W > H;
    const px = mix(Math.min(c.width / (wide ? 3.6 : cards.length > 3 || width > 640 ? 3.1 : 2.7), c.height / (wide ? 2.15 : 2.85)), Math.min(width, heightPx) / 5.4, q); // pixels to one unit
    const midX = mix(c.left + c.width / 2, width / 2, q), midY = mix(c.top + c.height / 2 + scrollY * 0.12, heightPx * 0.4, q);
    camera.aspect = width / heightPx;
    camera.position.set(0, 0, heightPx / (2 * Math.tan((camera.fov * Math.PI) / 360) * px));
    camera.setViewOffset(width, heightPx, width / 2 - midX, heightPx / 2 - midY, width, heightPx);
    camera.updateProjectionMatrix();
  }

  const ray = new Raycaster(), at = new Vector2();
  function hit() {
    at.set((pointer.x / width) * 2 - 1, 1 - (pointer.y / heightPx) * 2);
    ray.setFromCamera(at, camera);
    return ray.intersectObjects(cards.map((c) => c.mesh))[0]?.object.userData.card ?? null;
  }

  function frame(now) {
    raf = 0;
    const calm = still.matches, dt = Math.min((now - last) / 1000 || 0, 0.05), k = calm ? 1 : 1 - Math.exp(-dt * 4);
    last = now;
    const wanted = breath ? 1 : 0;
    if (calmness !== wanted) { calmness = calm ? wanted : wanted ? Math.min(1, calmness + dt / 1.6) : Math.max(0, calmness - dt / 1.2); aim(); }
    intro = calm ? 1 : Math.min(1, intro + dt / 1.4);
    pulse = calm ? 1 : Math.min(1, pulse + dt / 0.8);
    lean.x += (lean.tx - lean.x) * k; lean.y += (lean.ty - lean.y) * k;

    const n = cards.length;
    if (turning < 1) { turning = calm ? 1 : Math.min(1, turning + dt / 1.15); turn = mix(from, goal, ease(turning)); }
    cards.forEach((c, i) => {
      c.size += (1 - c.size) * (calm ? 1 : 1 - Math.exp(-dt * 5));
      let s = (((i - turn) % n) + n) % n;
      if (n > 1 && s > n - 1) s -= n;
      place(c, n === 1 ? 0 : s, n);
    });
    for (const c of [...leaving]) { // a dream that came true rises away; anything else just shrinks
      c.out = Math.min(1, c.out + dt / (c.won ? 1.3 : 0.35));
      if (c.won) { c.mesh.position.y += dt * (0.6 + c.out * 5); c.mesh.rotation.y += dt * 1.6 * c.out; c.mesh.position.z += dt * 2.6 * (1 - c.out); }
      c.mesh.scale.setScalar(Math.max(0.0001, 1 - (c.won ? c.out ** 4 : c.out)));
      if (c.out === 1) { free(c); leaving.splice(leaving.indexOf(c), 1); }
    }
    deck.visible = calmness < 1;
    deck.scale.setScalar(Math.max(0.0001, (0.86 + 0.14 * (1 - (1 - intro) ** 3)) * (1 - ease(calmness))));
    deck.rotation.set(lean.y * 0.07, lean.x * 0.13 + (1 - intro) ** 3 * -0.5, 0);
    deck.position.y = calm || paused ? 0 : Math.sin(now / 1900) * 0.03;

    light.visible = calmness > 0;
    light.material.opacity = calmness;
    light.scale.setScalar(0.5 + (breath ? breath() * 0.62 : 0));

    if (burst < 1) {
      burst = Math.min(1, burst + dt / 1.6);
      const p = sparks.geometry.attributes.position;
      paths.forEach((s, i) => {
        const e = 1 - (1 - Math.max(0, Math.min(1, (burst - s.d) / (1 - s.d)))) ** 3;
        p.setXYZ(i, Math.cos(s.a) * (W / 2) * (1 + e * s.r * 0.75), Math.sin(s.a) * (H / 2) * (1 + e * s.r * 0.5) - e * e * 0.25, -0.05);
      });
      p.needsUpdate = true;
      sparks.material.opacity = Math.min(1, (1 - burst) * 1.7);
      sparks.visible = burst < 1;
    }
    stars.visible = dark || !!breath;

    if (pointer) { scene.updateMatrixWorld(); hovered = hit(); canvas.style.cursor = hovered ? 'pointer' : ''; }
    renderer.render(scene, camera);
    if (!calm || breath) kick();
  }
  // Nothing to draw once the opening view has scrolled away.
  function kick() { if (!raf && !document.hidden && (breath || calmness || scrollY < heightPx * 1.1)) raf = requestAnimationFrame(frame); }

  const where = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer = where(e);
    if (!still.matches) { lean.tx = (pointer.x / width) * 2 - 1; lean.ty = (pointer.y / heightPx) * 2 - 1; }
    kick();
  });
  canvas.addEventListener('pointerleave', () => { pointer = hovered = null; lean.tx = lean.ty = 0; canvas.style.cursor = ''; kick(); });
  // Drag or swipe sideways to turn the stack.
  let down = null, swiped = false;
  canvas.addEventListener('pointerdown', (e) => { down = e.clientX; swiped = false; });
  const swipe = (e) => {
    const dx = down === null ? 0 : e.clientX - down;
    if (Math.abs(dx) < 36 || cards.length < 2) return;
    down = null; swiped = true;
    bring((at0() + (dx < 0 ? 1 : -1) + cards.length) % cards.length);
  };
  canvas.addEventListener('pointermove', swipe);
  canvas.addEventListener('pointerup', (e) => { swipe(e); down = null; });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('click', (e) => {
    if (swiped) { swiped = false; return; }
    pointer = where(e);
    const c = hit();
    if (e.pointerType === 'touch') pointer = null;
    if (!c) return;
    const i = cards.indexOf(c);
    if (i === at0()) onPick(c.id); else bring(i);
  });
  document.addEventListener('visibilitychange', () => { last = performance.now(); kick(); });
  still.addEventListener('change', kick);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas); ro.observe(cell);
  addEventListener('scroll', () => { aim(); kick(); }, { passive: true });
  resize();
  return {
    update,
    night(on) {
      if (dark === on) return;
      dark = on; edge.set(on ? '#ffffff' : '#d7deea');
      for (const c of [...cards, ...leaving]) { c.shadow.visible = !on; draw(c); }
    },
    show(id) { const i = cards.findIndex((c) => c.id === id); if (i >= 0) bring(i); },
    quiet(fn) { breath = fn; kick(); },
    pause(on) { paused = on; kick(); },
    celebrate() { if (!still.matches) { burst = 0; pulse = 0; kick(); } },
  };
}
