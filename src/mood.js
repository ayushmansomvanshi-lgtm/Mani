// Daily mood: the face, the 30-day line, what good days share, and the year grid.
import * as L from './logic.js';
import { buzz } from './press.js';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

// Each mood is a handful of numbers, so the face can pass smoothly through everything between.
// [eye height, eye bend, mouth height, upper lip bend, lower lip bend]
const FACES = [null, [40, 9, 100, -34, -26], [42, 7, 92, -12, -8], [40, 0, 88, 0, 2], [40, -9, 80, 22, 30], [38, -16, 74, 2, 66]];
const blend = (v) => { const a = Math.floor(v), b = Math.min(5, a + 1), t = v - a; return FACES[a].map((n, i) => n + (FACES[b][i] - n) * t); };
function draw(v) {
  const [ey, eb, my, up, low] = blend(v), [l, r, m] = $('face').children;
  l.setAttribute('d', `M42 ${ey}Q60 ${ey + eb} 78 ${ey}`);
  r.setAttribute('d', `M122 ${ey}Q140 ${ey + eb} 158 ${ey}`);
  m.setAttribute('d', `M58 ${my}Q100 ${my + up} 142 ${my}Q100 ${my + low} 58 ${my}Z`);
}

export function createMood({ get, put }) {
  let at = 3, run = 0;
  function face(to, calm) {
    cancelAnimationFrame(run);
    if (calm || document.hidden || to === at) { at = to; draw(at); return; }
    const from = at, t0 = performance.now();
    const step = (now) => {
      const t = Math.max(0, Math.min(1, (now - t0) / 520));
      at = from + (to - from) * (1 - (1 - t) ** 3);
      draw(at);
      if (t < 1) run = requestAnimationFrame(step);
    };
    run = requestAnimationFrame(step);
  }

  const input = $('feel-in'), tags = $('feel-tags');
  const choose = () => { const { moods, today } = get(); put({ m: +input.value, tags: moods[today]?.tags ?? [] }); render(); };
  input.oninput = () => { buzz('tick'); choose(); };
  // The middle is where the handle rests, so picking it sends no input event.
  input.onclick = () => { if (!get().moods[get().today]) choose(); };
  input.onkeydown = (e) => { if (e.key === 'Enter') choose(); };
  tags.append(...L.TAGS.map((t) => el('label', {}, el('input', { type: 'checkbox', value: t, onchange() {
    buzz('tap');
    const { moods, today } = get();
    put({ m: moods[today]?.m ?? +input.value, tags: [...tags.querySelectorAll(':checked')].map((x) => x.value) });
    render();
  } }), el('span', { textContent: t }))));
  $('legend').append(...L.MOODS.slice(1).map((name, i) => { const s = el('i'); s.dataset.m = i + 1; return el('li', {}, s, name); }));

  let lastName = '';
  function render() {
    const { moods, today, calm } = get(), now = moods[today], n = Object.keys(moods).length;
    input.value = now?.m ?? 3;
    input.setAttribute('aria-valuetext', now ? L.MOODS[now.m] : 'Not chosen yet');
    $('feel').dataset.m = now?.m ?? 0;
    const name = now ? L.MOODS[now.m] : 'Slide to say';
    if (name !== lastName) {
      $('feel-name').textContent = name;
      if (lastName && !calm) $('feel-name').animate([{ opacity: 0, filter: 'blur(14px)', scale: .92 }, { opacity: 1, filter: 'blur(0)', scale: 1 }], { duration: 480, easing: 'cubic-bezier(.32,.72,0,1)' });
      lastName = name;
    }
    $('feel-q').textContent = now ? 'Today feels' : 'How does today feel?';
    face(now?.m ?? 3, calm);
    tags.querySelectorAll('input').forEach((x) => { x.checked = !!now?.tags.includes(x.value); });
    $('mood-n').textContent = n ? `${n} ${n === 1 ? 'day' : 'days'} noted` : '';
    line(moods, today); shares(moods); year(moods, today);
  }

  let sig = '';
  function line(moods, today) {
    const pts = Array.from({ length: 30 }, (_, i) => ({ i, k: L.addDays(today, i - 29) })).filter((p) => moods[p.k]).map((p) => ({ ...p, m: moods[p.k].m }));
    $('plot-none').hidden = pts.length > 0;
    $('plot').hidden = !pts.length;
    const next = JSON.stringify(pts);
    if (next === sig) return;
    sig = next;
    if (!pts.length) return;
    // Labels are HTML so they stay readable when the drawing stretches.
    const X = (i) => 1 + (i / 29) * 97, Y = (m) => 8 + ((5 - m) / 4) * 80;
    let d = `M${X(pts[0].i)} ${Y(pts[0].m)}`;
    pts.slice(1).forEach((p, j) => { const q = pts[j], mid = (X(q.i) + X(p.i)) / 2; d += `C${mid} ${Y(q.m)} ${mid} ${Y(p.m)} ${X(p.i)} ${Y(p.m)}`; });
    const s = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      ...[1, 2, 3, 4, 5].map((m) => svg('path', { d: `M0 ${Y(m)}H100`, class: 'gridline' })), svg('path', { d, class: 'trace' }));
    const date = (k) => L.toDate(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const area = el('div', { className: 'area' }, s, ...pts.map((p, j) => {
      const dot = el('span', { className: `pt${j === pts.length - 1 ? ' last' : ''}` });
      dot.style.left = `${X(p.i)}%`; dot.style.top = `${Y(p.m)}%`;
      return dot;
    }));
    const tip = el('p', { className: 'tip', hidden: true });
    area.append(tip);
    area.onpointermove = (e) => {
      const r = area.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 100;
      const p = pts.reduce((a, b) => (Math.abs(X(b.i) - x) < Math.abs(X(a.i) - x) ? b : a));
      tip.hidden = false; tip.textContent = `${date(p.k)} · ${L.MOODS[p.m]}`;
      tip.style.left = `${Math.max(14, Math.min(86, X(p.i)))}%`; tip.style.top = `${Y(p.m)}%`;
    };
    area.onpointerleave = () => { tip.hidden = true; };
    const names = el('ul', { className: 'levels' }, ...[5, 4, 3, 2, 1].map((m) => { const li = el('li', { textContent: L.MOODS[m] }); li.style.top = `${Y(m)}%`; return li; }));
    names.setAttribute('aria-hidden', 'true');
    const span = el('p', { className: 'span' }, el('span', { textContent: date(L.addDays(today, -29)) }), el('span', { textContent: 'Today' }));
    const read = el('ul', { className: 'sr' }, ...pts.map((p) => el('li', { textContent: `${date(p.k)}: ${L.MOODS[p.m]}` })));
    $('plot').replaceChildren(names, area, span, read);
  }

  function shares(moods) {
    const all = L.goodDays(moods);
    $('shapes-none').hidden = all.length > 0;
    $('gauge').hidden = $('shares').hidden = !all.length;
    if (!all.length) return;
    const top = all.slice(0, 2), rest = all.slice(2).reduce((a, b) => a + b.share, 0);
    const parts = [...top.map((x, i) => ({ share: x.share, c: `g${i}` })), ...(rest > 0.001 ? [{ share: rest, c: 'g2' }] : [])];
    let from = 0;
    const g = svg('svg', { viewBox: '0 0 200 108', 'aria-hidden': 'true' });
    for (const p of parts) {
      const gap = parts.length > 1 ? 0.012 : 0, a = Math.PI * (1 + from + gap), b = Math.PI * (1 + from + p.share - gap);
      const P = (t, r) => `${(100 + Math.cos(t) * r).toFixed(2)} ${(100 + Math.sin(t) * r).toFixed(2)}`;
      if (b > a) g.append(svg('path', { class: p.c, d: `M${P(a, 94)}A94 94 0 0 1 ${P(b, 94)}L${P(b, 58)}A58 58 0 0 0 ${P(a, 58)}Z` }));
      from += p.share;
    }
    const pct = (x) => `${Math.round(x * 100)}%`;
    $('gauge').replaceChildren(g, el('p', {}, el('span', { textContent: pct(all[0].share) }), el('b', { textContent: all[0].tag })));
    $('shares').replaceChildren(...all.slice(0, 5).map((x, i) => {
      const bar = el('i');
      bar.style.setProperty('--w', x.share);
      return el('li', { className: `g${Math.min(i, 2)}` }, el('span', { textContent: x.tag }), el('b', { textContent: pct(x.share) }), bar);
    }));
  }

  let yearSig = '';
  function year(moods, today) {
    const y = today.slice(0, 4), mine = Object.keys(moods).filter((k) => k.startsWith(y)), next = today + JSON.stringify(mine.map((k) => moods[k].m));
    if (next === yearSig) return;
    yearSig = next;
    $('year-h').textContent = `${y} in moods`;
    $('year').setAttribute('aria-label', `Moods noted on ${mine.length} days in ${y}. ${L.MOODS.slice(1).map((n, i) => `${n}: ${mine.filter((k) => moods[k].m === i + 1).length}`).join(', ')}.`);
    const cells = [el('span')];
    for (let d = 1; d <= 31; d++) cells.push(el('span', { textContent: d % 5 === 0 || d === 1 ? d : '' }));
    for (let m = 1; m <= 12; m++) {
      cells.push(el('span', { textContent: new Date(+y, m - 1, 1).toLocaleDateString(undefined, { month: 'short' }) }));
      for (let d = 1; d <= 31; d++) {
        const k = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, c = el('i');
        if (!L.isDay(k)) c.className = 'no';
        else {
          if (moods[k]) c.dataset.m = moods[k].m;
          if (k === today) c.className = 'now';
          if (k <= today) c.title = `${L.toDate(k).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}: ${moods[k] ? L.MOODS[moods[k].m] : 'not noted'}`;
        }
        cells.push(c);
      }
    }
    $('year').replaceChildren(...cells);
  }
  return { render };
}
