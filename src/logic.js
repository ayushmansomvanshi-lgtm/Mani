// Pure data rules: dates, streaks, validation. No DOM in here.
export const HORIZONS = {
  week: { label: 'Week', phrase: 'this week' },
  month: { label: 'Month', phrase: 'this month' },
  year: { label: 'Year', phrase: 'this year' },
};
export const MOODS = ['', 'Low', 'Tired', 'Okay', 'Good', 'Great'];
export const TAGS = ['Family', 'Friends', 'Work', 'Learning', 'Movement', 'Rest'];

// How much of today is done: dreams touched today, out of those still open (or finished today).
export function todayShare(state, today) {
  const live = state.dreams.filter((d) => !d.doneOn || d.doneOn === today);
  const touched = live.filter((d) => d.doneOn || d.steps.includes(today)).length;
  return { touched, of: live.length, pct: live.length ? Math.round((touched / live.length) * 100) : 0 };
}
// What you noted on good and great days, most common first, as shares of everything noted on them.
export function goodDays(moods) {
  const n = new Map();
  for (const { m, tags } of Object.values(moods)) if (m >= 4) for (const t of tags) n.set(t, (n.get(t) ?? 0) + 1);
  const all = [...n.values()].reduce((a, b) => a + b, 0);
  return [...n].sort((a, b) => b[1] - a[1] || TAGS.indexOf(a[0]) - TAGS.indexOf(b[0])).map(([tag, c]) => ({ tag, share: c / all }));
}

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parts = (key) => key.split('-').map(Number);
export const toDate = (key) => { const [y, m, d] = parts(key); return new Date(y, m - 1, d); };
export const addDays = (key, n) => { const [y, m, d] = parts(key); return dayKey(new Date(y, m - 1, d + n)); };
// UTC keeps the difference exact across daylight-saving changes.
export const daysBetween = (a, b) => {
  const u = (k) => { const [y, m, d] = parts(k); return Date.UTC(y, m - 1, d); };
  return Math.round((u(b) - u(a)) / 864e5);
};
export const isDay = (k) => typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k) && dayKey(toDate(k)) === k;

export function dueFor(horizon, from) {
  if (horizon === 'week') return addDays(from, 7);
  const [y, m, d] = parts(from);
  const [ty, tm] = horizon === 'month' ? [y, m] : [y + 1, m - 1];
  // Clamp so 31 January plus a month is 28 February, not 3 March.
  const last = new Date(ty, tm + 1, 0).getDate();
  return dayKey(new Date(ty, tm, Math.min(d, last)));
}

export const emptyState = () => ({ version: 1, name: 'Ayushman', identity: '', notes: {}, stars: [], moods: {}, tab: 'week', dreams: [], keptDays: [] });

export function newDream(title, horizon, today) {
  return {
    id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    title: title.trim(), why: '', cue: '', tiny: '', photo: '', plan: [], horizon, created: today, due: dueFor(horizon, today), steps: [], doneOn: null,
  };
}

// A day counts when you took a step, finished a dream, noted a mood or wrote a memory.
export function activeDays(state) {
  const days = new Set([...state.keptDays, ...Object.keys(state.moods), ...Object.keys(state.notes)]);
  for (const d of state.dreams) {
    d.steps.forEach((s) => days.add(s));
    if (d.doneOn) days.add(d.doneOn);
  }
  return days;
}

function runs(days) {
  let run = 0, prev = null;
  return [...days].sort().map((day) => {
    run = prev && daysBetween(prev, day) <= 2 ? run + 1 : 1;
    prev = day;
    return { day, run };
  });
}

export function streaks(days, today) {
  // Never miss twice: one empty day is forgiven, two in a row end the streak.
  // The count is days you showed up, so a forgiven day adds nothing.
  let best = 0, last = null, run = 0;
  for (const r of runs(days)) { best = Math.max(best, r.run); last = r.day; run = r.run; }
  const gap = last ? daysBetween(last, today) : Infinity;
  return { current: gap <= 2 ? run : 0, best, today: gap === 0, missed: gap === 2 };
}

export const BADGES = [
  { days: 3, name: 'First light' },
  { days: 7, name: 'First week' },
  { days: 14, name: 'Fortnight' },
  { days: 30, name: 'Full month' },
  { days: 60, name: 'Two months' },
  { days: 100, name: 'Hundred days' },
  { days: 365, name: 'Full year' },
];
// Worked out from the days themselves, so badges need no storage of their own and
// a badge once earned survives the streak ending. earnedOn is the day it was first reached.
export function badges(days) {
  const on = new Map();
  for (const { day, run } of runs(days)) {
    for (const b of BADGES) if (run === b.days && !on.has(b.days)) on.set(b.days, day);
  }
  return BADGES.map((b) => ({ ...b, earnedOn: on.get(b.days) ?? null }));
}

// Whole weeks, Monday first, ending with the week that holds today.
export function calendar(today, weeks) {
  const back = (toDate(today).getDay() + 6) % 7;
  const start = addDays(today, -back - (weeks - 1) * 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

// Ticking off part of a plan is a step, so it counts towards the streak that day.
export function tickPlan(dream, index, today) {
  const on = !dream.plan[index].on;
  return {
    plan: dream.plan.map((p, i) => (i === index ? { ...p, on } : p)),
    steps: on && !dream.steps.includes(today) ? [...dream.steps, today].sort() : dream.steps,
  };
}

// Deleting a dream keeps the days you worked, so it can't cost you a streak.
export function removeDream(state, id) {
  const d = state.dreams.find((x) => x.id === id);
  if (!d) return state;
  const kept = new Set([...state.keptDays, ...d.steps, ...(d.doneOn ? [d.doneOn] : [])]);
  return { ...state, dreams: state.dreams.filter((x) => x.id !== id), keptDays: [...kept].sort() };
}

// Removing a memory keeps its day too, for the same reason.
export function removeNote(state, day) {
  if (!state.notes[day]) return state;
  const { [day]: _, ...notes } = state.notes;
  return { ...state, notes, stars: state.stars.filter((s) => s !== day), keptDays: [...new Set([...state.keptDays, day])].sort() };
}

// How many things you did on a day: dreams moved forward, plus a mood and a memory.
export const dayCount = (state, day) =>
  state.dreams.filter((d) => d.steps.includes(day) || d.doneOn === day).length + (state.moods[day] ? 1 : 0) + (state.notes[day] ? 1 : 0);

export function dueText(due, today) {
  const n = daysBetween(today, due);
  if (n === 0) return 'Due today';
  const c = Math.abs(n), unit = c === 1 ? 'day' : 'days';
  return n > 0 ? `${c} ${unit} left` : `${c} ${unit} past`;
}

// The line under the greeting.
export function dayLine({ today, missed }, hasDreams) {
  if (today) return 'You showed up today. That is enough.';
  if (!hasDreams) return 'What would you like to come true?';
  if (missed) return 'You missed yesterday, and that is fine. A step, a mood or a memory today keeps your streak.';
  return 'One small step is enough for today.';
}

// The gentlest thing to do next: the nearest deadline you haven't touched today.
export const startHere = (state, today) => nextUp({ dreams: state.dreams.filter((d) => !d.steps.includes(today)) });

// The open dream that's due first, whatever tab it lives in.
export const nextUp = (state) =>
  state.dreams.filter((d) => !d.doneOn).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id))[0] ?? null;

const isPhoto = (p) => typeof p === 'string' && p.length < 600000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p);

// Accepts anything from storage or a backup file; returns clean state, or null if it isn't ours.
export function clean(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.dreams)) return null;
  const days = (a) => (Array.isArray(a) ? [...new Set(a.filter(isDay))].sort() : []);
  const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const seen = new Set();
  const dreams = [];
  for (const d of raw.dreams) {
    if (!d || typeof d.title !== 'string' || !d.title.trim() || !Object.hasOwn(HORIZONS, d.horizon)) continue;
    let id = /^d[a-z0-9]+$/.test(d.id) ? d.id : newDream('x', 'week', '2026-01-01').id;
    if (seen.has(id)) continue;
    seen.add(id);
    const created = isDay(d.created) ? d.created : dayKey();
    dreams.push({
      id, title: d.title.trim().slice(0, 140), why: typeof d.why === 'string' ? d.why.slice(0, 600) : '',
      cue: text(d.cue, 120), tiny: text(d.tiny, 120),
      photo: isPhoto(d.photo) ? d.photo : '',
      plan: (Array.isArray(d.plan) ? d.plan : []).filter((p) => p && typeof p.text === 'string' && p.text.trim())
        .slice(0, 40).map((p) => ({ text: p.text.trim().slice(0, 120), on: p.on === true })),
      horizon: d.horizon, created, due: isDay(d.due) ? d.due : dueFor(d.horizon, created),
      steps: days(d.steps), doneOn: isDay(d.doneOn) ? d.doneOn : null,
    });
  }
  const notes = {};
  if (raw.notes && typeof raw.notes === 'object') for (const [k, v] of Object.entries(raw.notes)) if (isDay(k) && text(v, 600)) notes[k] = text(v, 600);
  const moods = {};
  if (raw.moods && typeof raw.moods === 'object') for (const [k, v] of Object.entries(raw.moods)) {
    if (isDay(k) && Number.isInteger(v?.m) && v.m >= 1 && v.m <= 5) moods[k] = { m: v.m, tags: TAGS.filter((t) => Array.isArray(v.tags) && v.tags.includes(t)) };
  }
  return { version: 1, name: typeof raw.name === 'string' ? text(raw.name, 40) : 'Ayushman', identity: text(raw.identity, 120), notes, stars: days(raw.stars).filter((k) => notes[k]), moods, tab: Object.hasOwn(HORIZONS, raw.tab) ? raw.tab : 'week', dreams, keptDays: days(raw.keptDays) };
}
