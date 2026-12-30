import * as L from './logic.js';
import { createScene } from './scene.js';
import { medal } from './medal.js';
import { createMood } from './mood.js';
import { liquid } from './glass.js';
import { startTheme, chooseTheme, themePref, themeNotes } from './theme.js';
import { press, buzz, canBuzz, buzzing, setBuzz } from './press.js';

const KEY = 'dreams.v1';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

let state = load(), today = L.dayKey(), scene = null, editing = null, draftPhoto = '', undoTo = null, toastTimer = 0, shown = null;
let unfolded = null, planDraft = ''; // the row showing its plan, and what's typed there

function load() {
  try { return L.clean(JSON.parse(localStorage.getItem(KEY))) ?? L.emptyState(); } catch { return L.emptyState(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const settled = Promise.resolve();
let moving = null, finish = null;
// Runs a redraw inside a view transition; resolves once it has finished moving.
function transition(type) {
  // Rows scrolled out of the panel would be drawn over it mid-transition, so a long list just updates.
  const crowded = $('scroll').scrollHeight > $('scroll').clientHeight + 1;
  if (!document.startViewTransition || calm.matches || crowded) { render(); return settled; }
  let vt, drawn = false;
  const draw = () => { if (!drawn) { drawn = true; render(); } };
  try { vt = document.startViewTransition({ update: draw, types: [type] }); }
  catch { vt = document.startViewTransition(draw); } // no transition types here
  moving = vt;
  finish = () => { draw(); vt.skipTransition(); };
  vt.ready.catch(() => {}); // skipped transitions reject this
  return vt.finished.catch(() => {}).then(() => { if (moving === vt) moving = null; });
}
// Rows can't be clicked while they move, so a tap mid-transition ends it and is passed on to the row.
// Drawing first matters: otherwise a very fast tap could hit a row from the list being replaced.
let early = false;
addEventListener('pointerdown', () => { early = !!moving; if (moving) finish(); }, true);
addEventListener('click', (e) => {
  if (!early || e.target.closest('button, label, input, summary, dialog')) return;
  early = false;
  document.elementFromPoint(e.clientX, e.clientY)?.closest('.item button, .item label')?.click();
}, true);
function set(next, { message, undo } = {}) {
  const before = state;
  state = next;
  const ok = save();
  const moved = transition('edit');
  if (!ok) toast("Couldn't save. This browser's storage is full or blocked.");
  else if (message) toast(message, undo && before);
  else hideToast(); // an older Undo would now roll back this change too
  return moved;
}
const patch = (id, change) => ({ ...state, dreams: state.dreams.map((d) => (d.id === id ? { ...d, ...change } : d)) });

function toast(text, back = null) {
  clearTimeout(toastTimer);
  undoTo = back;
  $('toast-text').textContent = text;
  $('undo').hidden = !back;
  $('toast').classList.add('on');
  toastTimer = setTimeout(hideToast, back ? 7000 : 4000);
}
function hideToast() { clearTimeout(toastTimer); undoTo = null; $('toast').classList.remove('on'); }

function toggleStep(d) {
  const on = d.steps.includes(today);
  if (!on) buzz('step');
  set(patch(d.id, { steps: on ? d.steps.filter((s) => s !== today) : [...d.steps, today].sort() }));
}
function toggleDone(d) {
  if (d.doneOn) set(patch(d.id, { doneOn: null }), { message: 'Back on your list.', undo: true });
  else { buzz('done'); set(patch(d.id, { doneOn: today }), { message: 'It came true.', undo: true }); }
}

const SVG = 'http://www.w3.org/2000/svg';
function tick() {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', 'M5 10.5l3.4 3.4L15 7');
  s.append(p);
  return s;
}
function row(d) {
  const check = el('button', { type: 'button', className: 'check', onclick() {
    if (d.doneOn || calm.matches) { toggleDone(d); return; }
    // Let the tick draw itself before the row leaves.
    check.disabled = true;
    check.setAttribute('aria-pressed', 'true');
    setTimeout(() => { const now = state.dreams.find((x) => x.id === d.id); if (now && !now.doneOn) toggleDone(now); }, 420);
  } }, tick());
  check.setAttribute('aria-label', `${d.title}: came true`);
  check.setAttribute('aria-pressed', String(!!d.doneOn));
  check.dataset.k = 'c' + d.id;

  const n = d.steps.length;
  const meta = d.doneOn
    ? L.toDate(d.doneOn).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
    : L.dueText(d.due, today) + (d.plan.length ? ` · ${d.plan.filter((p) => p.on).length} of ${d.plan.length} planned` : '') + (n ? ` · ${n} ${n === 1 ? 'step' : 'steps'}` : '');
  const body = el('button', { type: 'button', className: 'body', onclick: () => unfold(d.id) },
    el('span', { className: 'name', textContent: d.title }),
    el('span', { className: 'meta', textContent: meta }));
  body.dataset.k = 'b' + d.id;

  const line = el('div', { className: 'line' }, check, body), li = el('li', { className: 'item' }, line);
  const open = unfolded === d.id;
  body.setAttribute('aria-expanded', String(open));
  if (!d.doneOn && L.daysBetween(today, d.due) < 0) li.classList.add('late');
  if (d.photo) body.before(el('img', { src: d.photo, alt: '', className: 'thumb' }));
  li.dataset.h = d.horizon;
  li.style.viewTransitionName = d.id;
  if (!d.doneOn) {
    const on = d.steps.includes(today);
    const step = el('button', { type: 'button', className: 'step', textContent: 'Step today', onclick: () => toggleStep(d) });
    step.setAttribute('aria-pressed', String(on));
    step.setAttribute('aria-label', `Step today: ${d.title}`);
    if (on) step.prepend(tick());
    step.dataset.k = 's' + d.id;
    line.append(step);
  }
  if (open) li.append(details(d));
  swipe(li, line, d);
  return li;
}
// On a touch screen, drag a row left to uncover Delete. Without touch, Delete is in Edit dream.
function swipe(li, line, d) {
  const bin = el('button', { type: 'button', className: 'bin', tabIndex: -1, onclick: () => set(L.removeDream(state, d.id), { message: 'Dream deleted.', undo: true }) });
  bin.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M5.500 6l.7 10h7.600l.7-10M8.500 9v4.500M11.500 9v4.500" fill="none" stroke="currentColor" stroke-width="1.500"/></svg>';
  bin.setAttribute('aria-label', `Delete: ${d.title}`);
  li.prepend(bin);
  let x0 = null, dx = 0, base = 0;
  const go = (x) => { dx = x; line.style.translate = `${x}px 0`; li.style.setProperty('--out', Math.min(1, -x / 72)); };
  line.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { x0 = e.clientX; base = dx; li.classList.add('drag'); } });
  line.addEventListener('pointermove', (e) => { if (x0 !== null) { const m = e.clientX - x0; if (Math.abs(m) > 8 || dx) go(Math.max(-90, Math.min(0, base + m))); } });
  const end = () => { if (x0 === null) return; x0 = null; li.classList.remove('drag'); go(dx < -40 ? -72 : 0); li.classList.toggle('out', dx < 0); };
  line.addEventListener('pointerup', end); line.addEventListener('pointercancel', end);
}
function unfold(id) { unfolded = unfolded === id ? null : id; planDraft = ''; transition('edit'); }

// What a row shows when opened: why it matters, its plan, and what you can change.
function details(d) {
  const box = el('div', { className: 'more' });
  if (d.tiny) box.append(el('p', { className: 'start', textContent: d.cue ? `After I ${d.cue}, I will ${d.tiny}.` : `Two-minute start: ${d.tiny}` }));
  if (d.why) box.append(el('p', { className: 'why', textContent: d.why }));
  if (d.plan.length) box.append(el('ul', { className: 'plan' }, ...d.plan.map((p, i) => {
    const tickBox = el('input', { type: 'checkbox', checked: p.on, disabled: !!d.doneOn, onchange: () => set(patch(d.id, L.tickPlan(d, i, today))) });
    tickBox.dataset.k = `p${i}${d.id}`;
    const row = el('li', {}, el('label', {}, tickBox, el('span', { textContent: p.text })));
    if (!d.doneOn) {
      const x = el('button', { type: 'button', className: 'drop', textContent: 'Remove', onclick: () => set(patch(d.id, { plan: d.plan.filter((_, j) => j !== i) }), { message: 'Removed from the plan.', undo: true }) });
      x.setAttribute('aria-label', `Remove: ${p.text}`);
      row.append(x);
    }
    return row;
  })));
  if (!d.doneOn && d.plan.length < 40) {
    const input = el('input', { maxLength: 120, value: planDraft, placeholder: d.plan.length ? 'Add another part' : 'Break it into parts', enterKeyHint: 'done', oninput: (e) => { planDraft = e.target.value; } });
    input.setAttribute('aria-label', `Add to the plan for ${d.title}`);
    input.dataset.k = 'n' + d.id;
    box.append(el('form', { className: 'grow', autocomplete: 'off', onsubmit(e) {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      planDraft = '';
      set(patch(d.id, { plan: [...d.plan, { text, on: false }] }));
    } }, input, el('button', { type: 'submit', textContent: 'Add' })));
  }
  const foot = el('div', { className: 'foot' }, el('button', { type: 'button', className: 'link', textContent: 'Edit dream', onclick: () => openEdit(d.id) }));
  if (!d.doneOn && L.daysBetween(today, d.due) < 0) {
    foot.append(el('button', { type: 'button', className: 'link', textContent: 'Give it one more week', onclick: () => set(patch(d.id, { due: L.addDays(today, 7) }), { message: 'Moved to a week from today.', undo: true }) }));
  }
  if (!d.doneOn && !d.tiny) foot.append(el('button', { type: 'button', className: 'link', textContent: 'Make it easy to start', onclick: () => { openEdit(d.id); $('e-cue').focus(); } }));
  box.append(foot);
  return box;
}

function render() {
  const focus = document.activeElement?.dataset?.k;
  const { tab, dreams } = state;
  const open = dreams.filter((d) => !d.doneOn);
  const mine = open.filter((d) => d.horizon === tab).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  const done = dreams.filter((d) => d.doneOn).sort((a, b) => b.doneOn.localeCompare(a.doneOn));

  document.querySelectorAll('[name=tab]').forEach((r) => { r.checked = r.value === tab; });
  document.querySelectorAll('[data-n]').forEach((b) => { b.textContent = open.filter((d) => d.horizon === b.dataset.n).length || ''; });
  $('title').placeholder = `A dream for ${L.HORIZONS[tab].phrase}`;
  $('list').replaceChildren(...mine.map(row));
  $('empty').hidden = mine.length > 0;
  $('empty').textContent = `Nothing set for ${L.HORIZONS[tab].phrase} yet.`;
  $('came').hidden = !done.length;
  $('came-n').textContent = done.length || '';
  $('done').replaceChildren(...done.map(row));

  hello(state.name ? `Hello, ${state.name}` : 'Hello');
  $('becoming').hidden = !state.identity;
  $('becoming').textContent = `Becoming someone who ${state.identity}.`;
  renderToday(open.length);
  mood.render();
  renderMemories();
  renderStart();
  $('date').textContent = L.toDate(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  renderNext();
  scene?.update(dreams, today);
  renderStreak();
  if (focus) document.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
}

// Everything that follows from the days you showed up. Also runs on its own when a mood is noted.
function renderStreak() {
  const days = L.activeDays(state), s = L.streaks(days, today);
  roll(s.current);
  $('unit').textContent = s.current === 1 ? 'day' : 'days';
  $('caption').textContent = L.dayLine(s, state.dreams.some((d) => !d.doneOn));
  $('days').replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const k = L.addDays(today, i - 6), date = L.toDate(k), on = days.has(k);
    const n = L.dayCount(state, k);
    const li = el('li', { className: on ? 'on' : '' }, el('i', { textContent: n || '' }),
      el('span', { className: 'sr', textContent: `${date.toLocaleDateString(undefined, { weekday: 'long' })}: ${on ? 'showed up' : 'nothing noted'}` }));
    const letter = el('span', { textContent: date.toLocaleDateString(undefined, { weekday: 'narrow' }) });
    letter.setAttribute('aria-hidden', 'true');
    li.append(letter);
    li.style.setProperty('--i', i); li.style.setProperty('--n', Math.min(n, 5));
    if (k === today) li.setAttribute('aria-current', 'date');
    return li;
  }));

  const won = L.badges(days);
  renderBadges(won, s);
  if (shown && !shown.today && s.today && s.current > shown.current) celebrate(won.find((b) => b.earnedOn === today && b.days === s.current));
  shown = s;
}

function hello(text) {
  if ($('hello').textContent === text) return;
  $('hello').replaceChildren(...text.split(' ').flatMap((w, i) => {
    const s = el('span', { textContent: w });
    s.style.setProperty('--i', i);
    return i ? [' ', s] : [s];
  }));
}
// Counts a number up or down to its new value.
let pctAt = 0, pctRun = 0;
function renderToday(open) {
  const { touched, of, pct } = L.todayShare(state, today), from = pctAt, t0 = performance.now();
  $('open-n').textContent = open ? `${open} open` : '';
  $('pct-line').textContent = of ? `${touched} of ${of} ${of === 1 ? 'dream' : 'dreams'} moved forward` : 'Add a dream to begin';
  $('ticks').style.setProperty('--p', pct);
  cancelAnimationFrame(pctRun);
  pctAt = pct;
  const step = (now) => {
    const t = Math.max(0, Math.min(1, (now - t0) / 900));
    $('pct').textContent = `${Math.round(from + (pct - from) * (1 - (1 - t) ** 4))}%`;
    if (t < 1) pctRun = requestAnimationFrame(step);
  };
  if (calm.matches || from === pct || document.hidden) $('pct').textContent = `${pct}%`; else pctRun = requestAnimationFrame(step);
}

// The bar under the cards always acts on the card in front.
let front = null, onward = 0, shownStart;
function renderStart() {
  const open = state.dreams.filter((x) => !x.doneOn);
  const d = open.find((x) => x.id === front) ?? L.nextUp(state), b = $('go-step'), on = !!d?.steps.includes(today);
  b.replaceChildren(...(on ? [tick()] : []), !d ? 'Add a dream' : on ? 'Done for today' : 'Step today');
  if (on && !b.classList.contains('done') && d.id === shownStart) { b.classList.add('fresh'); setTimeout(() => b.classList.remove('fresh'), 900); }
  shownStart = d?.id;
  b.classList.toggle('done', on);
  if (d) { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `Step today: ${d.title}`); } else { b.removeAttribute('aria-pressed'); b.removeAttribute('aria-label'); }
  $('go-tiny').hidden = !d?.tiny || on;
  $('go-tiny').textContent = d?.tiny ? (d.cue ? `After I ${d.cue}, I will ${d.tiny}.` : `Start with two minutes: ${d.tiny}.`) : '';
  b.onclick = !d ? toAdd : () => {
    toggleStep(d);
    clearTimeout(onward);
    const next = () => { // then offer the next dream that hasn't had a step
      if (document.querySelector('dialog[open]')) { onward = setTimeout(next, 700); return; }
      const n = L.startHere(state, today);
      if (n && front === d.id && state.dreams.find((x) => x.id === d.id)?.steps.includes(today)) scene?.show(n.id);
    };
    if (!on) onward = setTimeout(next, 1900);
  };
}
function onFront(id, ids) {
  if (front && front !== id && navigator.userActivation?.isActive) buzz('tick'); // a card swiped or tapped forward
  front = id;
  const dots = $('dots');
  dots.hidden = ids.length < 2;
  if (dots.childElementCount !== ids.length) dots.replaceChildren(...ids.map(() => el('button', { type: 'button' })));
  ids.forEach((x, i) => {
    const b = dots.children[i];
    b.setAttribute('aria-label', state.dreams.find((d) => d.id === x)?.title ?? '');
    b.onclick = () => scene.show(x);
    if (x === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  renderStart();
}
function toAdd() { $('title').focus({ preventScroll: true }); $('add').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' }); }
$('dock-add').onclick = toAdd;
// Memories: one entry a day, about what went better.
let writing = false, shownMemories = 6; // writing: there is text not saved yet
function renderMemories() {
  const now = state.notes[today] ?? '', past = Object.keys(state.notes).sort().reverse();
  const long = (k) => (k === today ? 'Today' : L.toDate(k).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: k.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' }));
  if (!writing) $('note').value = now;
  $('mem-day').textContent = L.toDate(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('mem-save').textContent = now ? 'Update' : 'Remember this';
  const q = $('mem-q').value.trim().toLowerCase(), only = $('mem-star').getAttribute('aria-pressed') === 'true';
  const hits = past.filter((k) => (!only || state.stars.includes(k)) && (!q || state.notes[k].toLowerCase().includes(q)));
  $('mem-n').textContent = past.length ? `${past.length} kept` : '';
  $('find').hidden = !past.length;
  $('mem-empty').hidden = hits.length > 0;
  $('mem-empty').textContent = !past.length ? 'The good things you write down will gather here, one for each day.' : only && !q ? 'Star a memory to find it here.' : 'No memory matches that.';
  $('mem-more').hidden = hits.length <= shownMemories;
  let month = '';
  $('mem-list').replaceChildren(...hits.slice(0, shownMemories).flatMap((k) => {
    const star = el('button', { type: 'button', className: 'star', onclick: () => set({ ...state, stars: starred ? state.stars.filter((s) => s !== k) : [...state.stars, k] }) }), starred = state.stars.includes(k);
    star.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M10 2.800l2.200 4.700 5 .6-3.700 3.500 1 5.100L10 14.200l-4.500 2.500 1-5.100L2.800 8.100l5-.6z"/></svg>';
    star.setAttribute('aria-pressed', String(starred));
    star.setAttribute('aria-label', `Star the memory from ${long(k)}`);
    star.dataset.k = 'm' + k;
    const drop = el('button', { type: 'button', className: 'drop', textContent: 'Remove', onclick() {
      if (k === today) writing = false;
      set(L.removeNote(state, k), { message: 'Memory removed.', undo: true });
    } });
    drop.setAttribute('aria-label', `Remove the memory from ${long(k)}`);
    const d = L.toDate(k), name = d.toLocaleDateString(undefined, { month: 'long', year: k.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' });
    const when = el('time', { dateTime: k }, el('b', { textContent: String(d.getDate()).padStart(2, '0') }), el('span', { textContent: k === today ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short' }) }));
    const out = [el('li', { className: `entry${starred ? ' lit' : ''}` }, when, el('p', { textContent: state.notes[k] }), el('div', {}, star, drop))];
    if (name !== month) { month = name; out.unshift(el('li', { className: 'month', textContent: name })); }
    return out;
  }));
}
$('mem-q').oninput = renderMemories;
$('mem-star').onclick = (e) => { e.currentTarget.setAttribute('aria-pressed', String(e.currentTarget.getAttribute('aria-pressed') !== 'true')); renderMemories(); };
$('note').oninput = () => { writing = true; };
$('mem-form').onsubmit = (e) => {
  e.preventDefault();
  const text = $('note').value.trim();
  if (!text) { $('note').focus(); return; }
  writing = false;
  set({ ...state, notes: { ...state.notes, [today]: text } }, { message: 'Kept. You can look back on this any day.' });
};
$('mem-more').onclick = () => { shownMemories += 12; renderMemories(); };

// Mark the section you are in
const mood = createMood({
  get: () => ({ moods: state.moods, today, calm: calm.matches }),
  put(entry) { state = { ...state, moods: { ...state.moods, [today]: entry } }; hideToast(); renderStreak(); if (!save()) toast("Couldn't save. This browser's storage is full or blocked."); },
});
const links = [...document.querySelectorAll('nav a')];
const spy = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) links.forEach((a) => {
    if (a.hash === `#${e.target.id}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });
}, { rootMargin: '-45% 0px -54% 0px' });
links.forEach((a) => spy.observe(document.querySelector(a.hash)));

// The cards keep floating, so there is a switch to hold them still.
let held = localStorage.getItem('dreams.still') === '1';
function holdMotion() { $('motion').textContent = held ? 'Play background motion' : 'Pause background motion'; scene?.pause(held); }
$('motion').onclick = () => { held = !held; try { localStorage.setItem('dreams.still', held ? '1' : ''); } catch { /* only lasts this visit */ } holdMotion(); $('menu').hidePopover(); };
// Theme
const SUN_NOTE = 'Your location is rounded, kept only in this browser, and forgotten when you pick another theme.';
function drawTheme(note) {
  const n = themeNotes(), picked = themePref();
  document.querySelectorAll('#theme input').forEach((r) => { r.checked = r.value === picked; });
  $('theme-auto').textContent = n.auto; $('theme-sun').textContent = n.sun;
  $('theme-note').textContent = note ?? (picked === 'sun' ? SUN_NOTE : '');
}
$('theme-open').onclick = () => { $('menu').hidePopover(); drawTheme(); $('theme').showModal(); };
document.querySelectorAll('#theme input').forEach((r) => { r.onchange = async () => {
  buzz('tap');
  if (r.value === 'sun') $('theme-note').textContent = 'Asking your browser for your location…';
  try { await chooseTheme(r.value); drawTheme(); } catch (e) {
    drawTheme(e.code === 1 ? 'Location is blocked for this page, so your theme stays as it was. You can allow it in your browser’s site settings.' : 'Your location could not be found, so your theme stays as it was.');
  }
}; });
$('buzz').hidden = !canBuzz;
const buzzLabel = () => { $('buzz').textContent = buzzing() ? 'Turn vibration off' : 'Turn vibration on'; };
buzzLabel();
$('buzz').onclick = () => { setBuzz(!buzzing()); buzzLabel(); $('menu').hidePopover(); };

$('rename').onclick = () => { $('menu').hidePopover(); $('name-in').value = state.name; $('identity').value = state.identity; $('name').showModal(); $('name-in').select(); };
$('name-no').onclick = () => $('name').close();
$('name').querySelector('form').onsubmit = () => { set({ ...state, name: $('name-in').value.trim(), identity: $('identity').value.trim().replace(/\.+$/, '') }); };

// One quiet minute: six slow breaths, four seconds in and six out. A light keeps time.
const IN = 4, CYCLE = 10, BREATHS = 6;
let quietFrom = 0, quietTimer = 0;
function breathe() {
  const t = (performance.now() - quietFrom) / 1000;
  if (t < 0 || t >= CYCLE * BREATHS) return 0;
  const p = t % CYCLE, x = p < IN ? p / IN : 1 - (p - IN) / (CYCLE - IN);
  return x * x * (3 - 2 * x);
}
function quietTick() {
  const t = (performance.now() - quietFrom) / 1000, n = Math.floor(t / CYCLE), over = n >= BREATHS;
  const line = t < 0 ? 'Settle in' : over ? 'That was one minute' : t % CYCLE < IN ? 'Breathe in' : 'Breathe out';
  if ($('quiet-text').textContent !== line) {
    $('quiet-text').textContent = line;
    $('quiet-text').animate([{ opacity: 0 }, { opacity: 1 }], 700);
  }
  $('quiet-sub').textContent = t < 0 ? 'Let the light set the pace.' : over ? 'Carry on when you are ready.' : `${n + 1} of ${BREATHS}`;
  $('quiet-end').textContent = over ? 'Done' : 'End';
  if (over) clearInterval(quietTimer);
}
$('quiet-open').onclick = () => {
  quietFrom = performance.now() + 3000;
  hideToast();
  document.documentElement.classList.add('hush');
  $('quiet').showModal();
  scene?.quiet(breathe);
  quietTick();
  quietTimer = setInterval(quietTick, 200);
};
$('quiet-end').onclick = () => $('quiet').close();
$('quiet').addEventListener('close', () => { clearInterval(quietTimer); scene?.quiet(null); document.documentElement.classList.remove('hush'); });

// The number turns over like a counter: old one out, new one in.
function roll(n) {
  const now = $('count'), up = shown && n > shown.current;
  if (!shown || n === shown.current || calm.matches) { now.textContent = n; return; }
  const old = el('span', { className: 'ghost', textContent: now.textContent });
  old.setAttribute('aria-hidden', 'true');
  now.after(old);
  now.textContent = n;
  const y = up ? 70 : -70, t = { duration: 620, easing: 'cubic-bezier(.32,.72,0,1)' };
  old.animate([{ translate: '0 0', opacity: 1 }, { translate: `0 ${-y}%`, opacity: 0, filter: 'blur(6px)' }], { ...t, fill: 'forwards' }).finished.finally(() => old.remove());
  now.animate([{ translate: `0 ${y}%`, opacity: 0, filter: 'blur(6px)' }, { translate: '0 0', opacity: 1, filter: 'blur(0)' }], t);
}
function celebrate(badge) {
  if (badge) buzz('badge');
  scene?.celebrate();
  $('streak').classList.remove('burst');
  void $('streak').offsetWidth; // restart the animation if it is still running
  $('streak').classList.add('burst');
  if (badge) setTimeout(() => {
    if (document.querySelector('dialog[open]')) return;
    message(badge.name, `You earned a badge for a ${badge.days}-day streak.`,
      { art: medal(badge.days, true), more: 'See all badges', run: () => openProgress('badges') });
  }, 1700);
}
$('streak').addEventListener('animationend', (e) => { if (e.animationName === 'sweep') $('streak').classList.remove('burst'); });

function renderBadges(won, s) {
  const last = won.filter((b) => b.earnedOn).at(-1), next = won.find((b) => !b.earnedOn), face = last ?? next;
  $('badge-art').replaceChildren(medal(face.days, !!last));
  $('badge-next').textContent = next ? `${next.name}: ${s.current} of ${next.days} days` : 'Every badge earned';
  const bar = $('badge-bar');
  bar.hidden = !next;
  if (next) {
    bar.setAttribute('aria-valuemax', next.days); bar.setAttribute('aria-valuenow', s.current);
    bar.firstElementChild.style.scale = `${s.current / next.days} 1`;
  }
}
function openProgress(part) {
  const days = L.activeDays(state), s = L.streaks(days, today), done = new Set(state.dreams.map((d) => d.doneOn).filter(Boolean));
  const long = (k) => L.toDate(k).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  $('stats').replaceChildren(...[['Current streak', s.current], ['Best streak', s.best], ['Days you showed up', days.size], ['Dreams come true', state.dreams.filter((d) => d.doneOn).length]]
    .map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  const keys = L.calendar(today, 16);
  $('cal').replaceChildren(...keys.map((k) => {
    const c = el('i', { className: k > today ? 'ahead' : done.has(k) ? 'won' : days.has(k) ? 'on' : '', title: k > today ? '' : long(k) });
    if (k === today) c.classList.add('now');
    return c;
  }));
  $('cal').setAttribute('aria-label', `You showed up on ${keys.filter((k) => days.has(k)).length} days in the last 16 weeks`);
  $('all').replaceChildren(...L.badges(days).map((b) => el('li', { className: b.earnedOn ? '' : 'todo' }, medal(b.days, !!b.earnedOn),
    el('strong', { textContent: b.name }), el('span', { textContent: b.earnedOn ? L.toDate(b.earnedOn).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : `${b.days}-day streak` }))));
  $('progress').showModal();
  $('progress').scrollTop = 0;
  if (part === 'badges') $('all-h').scrollIntoView({ block: 'start' });
}
document.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => openProgress(b.dataset.open); });
$('progress-close').onclick = () => $('progress').close();

function renderNext() {
  const d = L.nextUp(state), img = $('next-photo');
  $('picture').dataset.h = d?.horizon ?? 'week';
  $('next-due').textContent = d ? L.dueText(d.due, today) : 'Next up';
  $('next-title').textContent = d ? d.title : 'Your nearest deadline shows here';
  $('next-why').textContent = d?.why ?? '';
  $('next-open').hidden = !d;
  $('next-open').onclick = () => openEdit(d.id);
  const src = d?.photo ?? '';
  if (src && img.src !== src) {
    img.src = src;
    if (!calm.matches) img.animate([{ clipPath: 'circle(0% at 70% 38%)', scale: 1.15 }, { clipPath: 'circle(120% at 70% 38%)', scale: 1 }], { duration: 900, easing: 'cubic-bezier(.32,.72,0,1)' });
  }
  img.hidden = !src;
  cut();
}
// Masks the picture to a rounded card with a corner scooped out for the round button.
function cut() {
  const p = $('picture'), w = p.clientWidth, h = p.clientHeight, r = 22, n = $('next-open').hidden ? 0 : 66;
  if (!w || !h) return;
  p.parentElement.style.setProperty('--pic', `${h}px`);
  const a = (x, y, inward) => `A${r} ${r} 0 0 ${inward ? 0 : 1} ${x} ${y}`;
  const corner = n
    ? `V${h - n - r}${a(w - r, h - n)}H${w - n + r}${a(w - n, h - n + r, true)}V${h - r}${a(w - n - r, h)}`
    : `V${h - r}${a(w - r, h)}`;
  p.style.clipPath = `path("M${r} 0H${w - r}${a(w, r)}${corner}H${r}${a(0, h - r)}V${r}${a(r, 0)}Z")`;
}
new ResizeObserver(cut).observe($('picture'));

// Message window
const msg = $('msg');
function message(title, text, { art, more, run }) {
  $('msg-h').textContent = title;
  $('msg-text').textContent = text;
  $('msg-art').replaceChildren(art);
  $('msg-more').textContent = more;
  $('msg-more').onclick = () => { msg.close(); run(); };
  msg.showModal();
}

// Editing
const dialog = $('edit');
function openEdit(id, askWhy) {
  const d = state.dreams.find((x) => x.id === id);
  if (!d) return;
  editing = id;
  $('e-title').value = d.title; $('e-why').value = d.why; $('e-cue').value = d.cue; $('e-tiny').value = d.tiny; $('e-horizon').value = d.horizon; $('e-due').value = d.due;
  setPhoto(d.photo);
  dialog.showModal();
  if (askWhy) $('e-why').focus();
}
function setPhoto(src) {
  draftPhoto = src;
  $('e-photo').hidden = $('photo-clear').hidden = !src;
  if (src) $('e-photo').src = src; else $('e-photo').removeAttribute('src');
  $('photo-pick').textContent = src ? 'Change photo' : 'Add a photo';
}
$('photo-pick').onclick = () => $('photo-file').click();
$('photo-clear').onclick = () => { setPhoto(''); $('photo-pick').focus(); };
$('photo-file').onchange = async (e) => {
  const file = e.target.files[0], id = editing;
  e.target.value = '';
  if (!file) return;
  try {
    // Shrunk so dozens of photos fit in the browser's storage.
    const bmp = await createImageBitmap(file), k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
    const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    if (dialog.open && editing === id) setPhoto(c.toDataURL('image/jpeg', 0.8));
  } catch { $('photo-pick').textContent = "Couldn't read that image. Try another"; }
};
$('e-horizon').onchange = (e) => { $('e-due').value = L.dueFor(e.target.value, today); };
$('close').onclick = () => dialog.close();
$('edit-form').onsubmit = (e) => {
  e.preventDefault();
  const title = $('e-title').value.trim(), horizon = $('e-horizon').value, due = $('e-due').value;
  if (!title) { $('e-title').value = ''; $('e-title').reportValidity(); return; }
  dialog.close();
  const done = state.dreams.find((d) => d.id === editing)?.doneOn;
  set({ ...patch(editing, { title, horizon, due, why: $('e-why').value.trim(), cue: $('e-cue').value.trim(), tiny: $('e-tiny').value.trim(), photo: draftPhoto }), tab: done ? state.tab : horizon });
};
$('delete').onclick = () => {
  dialog.close();
  set(L.removeDream(state, editing), { message: 'Dream deleted.', undo: true });
};
// Safari has no closedby yet.
if (!('closedBy' in HTMLDialogElement.prototype)) {
  for (const box of [dialog, msg, $('progress'), $('name'), $('theme')]) box.addEventListener('click', (e) => {
    if (e.target !== box) return;
    const r = box.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) box.close();
  });
}

// Adding and switching
$('add').onsubmit = async (e) => {
  e.preventDefault();
  const title = $('title').value.trim();
  if (!title) { $('title').focus(); return; }
  $('title').value = '';
  const d = L.newDream(title, state.tab, today);
  await set({ ...state, dreams: [...state.dreams, d] });
  if (document.querySelector('dialog[open]')) return;
  const art = el('span', { className: 'orb' });
  art.dataset.h = d.horizon;
  const by = L.toDate(d.due).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  message('Dream added', `“${d.title}” is on your list. Finish it by ${by}.`,
    { art, more: 'Say why it matters', run: () => openEdit(d.id, true) });
};
document.querySelectorAll('[name=tab]').forEach((r) => { r.onchange = () => {
  const order = Object.keys(L.HORIZONS), ahead = order.indexOf(r.value) > order.indexOf(state.tab);
  state = { ...state, tab: r.value };
  save();
  transition(ahead ? 'ahead' : 'back');
}; });
$('undo').onclick = () => { if (undoTo) set({ ...undoTo, tab: state.tab }); };

// Open the menu from its button, and let light on the glass follow the pointer.
$('menu').addEventListener('beforetoggle', () => {
  const r = $('more').getBoundingClientRect();
  $('menu').style.top = `${r.bottom + 8}px`;
  $('menu').style.right = `${document.documentElement.clientWidth - r.right}px`;
});
document.querySelectorAll('.tile').forEach((t) => t.addEventListener('pointermove', (e) => {
  const r = t.getBoundingClientRect();
  t.style.setProperty('--mx', `${e.clientX - r.left}px`);
  t.style.setProperty('--my', `${e.clientY - r.top}px`);
}));

// Backups: a plain file, saved by the browser to this computer.
$('backup').onclick = () => {
  $('menu').hidePopover();
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  el('a', { href: url, download: `dreams-${today}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('restore').onclick = () => { $('menu').hidePopover(); $('file').click(); };
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let next = null;
  try { next = L.clean(JSON.parse(await file.text())); } catch { /* reported below */ }
  if (next) set(next, { message: 'Backup restored.', undo: true });
  else toast("That file isn't a Dreams backup. Nothing was changed.");
};

// Midnight, and edits made in another tab
function rollover() { const k = L.dayKey(); if (k !== today) { today = k; render(); } }
setInterval(rollover, 30000);
document.addEventListener('visibilitychange', rollover);
addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { state = load(); hideToast(); render(); } });

try {
  scene = createScene($('sky'), $('window'), { onFront, onPick: (id) => (id ? openEdit(id, !state.dreams.find((d) => d.id === id)?.why) : toAdd()) });
} catch { document.documentElement.classList.add('no-3d'); }
startTheme((dark) => scene?.night(dark));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if ($('theme').open) drawTheme(); });
holdMotion();
render();
liquid(document.querySelectorAll('.liquid'));
press();
setTimeout(() => document.documentElement.classList.add('settled'), 2500); // entrances play once, not on every change
