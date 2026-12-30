import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
const T = '2026-12-30';
const S = (...k) => L.streaks(new Set(k), T);

test('streak counts back from today, across a year end', () => {
  assert.deepEqual(S('2026-12-30', '2026-12-29', '2026-12-28'), { current: 3, best: 3, today: true, missed: false });
  assert.equal(L.streaks(new Set(['2026-12-31', '2027-01-01']), '2027-01-01').current, 2);
});
test('one missed day is forgiven, two in a row end the streak', () => {
  assert.equal(S('2026-12-29', '2026-12-28').current, 2);
  assert.deepEqual(S('2026-12-28', '2026-12-27'), { current: 2, best: 2, today: false, missed: true });
  assert.deepEqual(S('2026-12-27', '2026-12-26'), { current: 0, best: 2, today: false, missed: false });
  assert.equal(S('2026-12-30', '2026-12-28', '2026-12-27').current, 3);
  assert.equal(S('2026-12-30', '2026-12-27').current, 1);
  assert.equal(S().current, 0);
});
test('deadlines', () => {
  assert.equal(L.dueFor('week', T), '2027-01-06');
  assert.equal(L.dueFor('month', T), '2027-01-30');
  assert.equal(L.dueFor('month', '2027-01-31'), '2027-02-28');
  assert.equal(L.dueFor('year', '2028-02-29'), '2029-02-28');
  assert.equal(L.dueText(T, T), 'Due today');
  assert.equal(L.dueText('2026-12-31', T), '1 day left');
  assert.equal(L.dueText('2026-12-28', T), '2 days past');
});
test('deleting a dream keeps its days', () => {
  const s = L.emptyState();
  s.dreams.push({ ...L.newDream('a', 'week', T), steps: ['2026-12-29'], doneOn: T });
  const after = L.removeDream(s, s.dreams[0].id);
  assert.equal(after.dreams.length, 0);
  assert.equal(L.streaks(L.activeDays(after), T).current, 2);
});
test('badges keep the day they were first reached, after the streak ends', () => {
  const days = new Set();
  for (let i = 0; i < 8; i++) days.add(L.addDays('2026-11-01', i));
  for (let i = 0; i < 3; i++) days.add(L.addDays('2026-12-28', i));
  const b = L.badges(days);
  assert.deepEqual(b.slice(0, 3).map((x) => x.earnedOn), ['2026-11-03', '2026-11-07', null]);
  assert.ok(L.badges(new Set()).every((x) => x.earnedOn === null));
});
test('calendar starts on a Monday and includes today', () => {
  for (const t of [T, '2027-01-03', '2027-01-04']) {
    const c = L.calendar(t, 12);
    assert.equal(c.length, 84);
    assert.equal(L.toDate(c[0]).getDay(), 1);
    assert.ok(c.slice(-7).includes(t));
  }
});
test('ticking a plan item counts as one step; unticking leaves the day alone', () => {
  let d = { ...L.newDream('a', 'week', T), plan: [{ text: 'x', on: false }, { text: 'y', on: false }] };
  d = { ...d, ...L.tickPlan(d, 0, T) };
  d = { ...d, ...L.tickPlan(d, 1, T) };
  assert.deepEqual(d.steps, [T]);
  d = { ...d, ...L.tickPlan(d, 0, T) };
  assert.deepEqual([d.plan[0].on, d.plan[1].on, d.steps.length], [false, true, 1]);
  assert.deepEqual(L.clean({ dreams: [{ ...d, plan: [{ text: ' ok ', on: 'yes' }, null, { text: '' }] }] }).dreams[0].plan, [{ text: 'ok', on: false }]);
});
test('next up is the earliest open deadline; only real image data is kept', () => {
  const s = L.clean({ dreams: [
    { title: 'later', horizon: 'week', due: '2027-01-05', photo: 'data:image/jpeg;base64,AAAA' },
    { title: 'first', horizon: 'year', due: '2027-01-02', photo: 'javascript:alert(1)' },
    { title: 'done', horizon: 'week', due: '2027-01-01', doneOn: T },
  ] });
  assert.equal(L.nextUp(s).title, 'first');
  assert.deepEqual(s.dreams.map((d) => !!d.photo), [true, false, false]);
  assert.equal(L.nextUp(L.emptyState()), null);
});
test('older saves gain a name and notes; bad notes are dropped', () => {
  const s = L.clean({ dreams: [], notes: { '2026-12-30': ' calm ', nope: 'x', '2026-12-29': 5 } });
  assert.equal(s.name, 'Ayushman');
  assert.deepEqual(s.notes, { '2026-12-30': 'calm' });
  assert.equal(L.clean({ dreams: [], name: '' }).name, '');
});
test('start here skips dreams already touched today', () => {
  const s = L.clean({ dreams: [{ title: 'a', horizon: 'week', due: '2026-12-31', steps: [T] }, { title: 'b', horizon: 'week', due: '2027-01-05' }] });
  assert.equal(L.startHere(s, T).title, 'b');
});
test('clean rejects foreign data and repairs partial data', () => {
  assert.equal(L.clean(null), null);
  assert.equal(L.clean({ a: 1 }), null);
  const s = L.clean({ tab: 'nope', dreams: [{ title: ' Run ', horizon: 'month', id: '"><b>', steps: ['bad', T, T] }, { title: '' }, { title: 'x', horizon: 'constructor' }] });
  assert.equal(s.tab, 'week');
  assert.equal(s.dreams.length, 1);
  assert.equal(s.dreams[0].title, 'Run');
  assert.match(s.dreams[0].id, /^d[a-z0-9]+$/);
  assert.deepEqual(s.dreams[0].steps, [T]);
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s))), s);
});

test('today share, good days, and moods or stars in a save', () => {
  const s = L.clean({ dreams: [{ id: 'da', title: 'A', horizon: 'week', steps: ['2026-12-30'] }, { id: 'db', title: 'B', horizon: 'week' }, { id: 'dc', title: 'C', horizon: 'week', doneOn: '2026-12-01' }],
    notes: { '2026-12-29': 'x' }, stars: ['2026-12-29', '2026-12-28'], moods: { '2026-12-30': { m: 5, tags: ['Rest', 'Work', 'nope'] }, '2026-12-29': { m: 4, tags: ['Rest'] }, '2026-12-28': { m: 1, tags: ['Work'] }, '2026-12-27': { m: 9 }, bad: { m: 3 } } });
  assert.deepEqual(L.todayShare(s, '2026-12-30'), { touched: 1, of: 2, pct: 50 });
  assert.equal(L.todayShare(L.emptyState(), '2026-12-30').pct, 0);
  assert.deepEqual(s.stars, ['2026-12-29']);
  assert.deepEqual(Object.keys(s.moods).sort(), ['2026-12-28', '2026-12-29', '2026-12-30']);
  assert.deepEqual(s.moods['2026-12-30'].tags, ['Work', 'Rest']);
  assert.deepEqual(L.goodDays(s.moods).map((x) => x.tag), ['Rest', 'Work']);
});
test('a mood or a memory counts towards the streak, once a day', () => {
  const s = L.emptyState();
  s.moods['2026-12-28'] = { m: 1, tags: [] };
  s.notes['2026-12-29'] = 'calm';
  assert.deepEqual(L.streaks(L.activeDays(s), T), { current: 2, best: 2, today: false, missed: false });
  s.moods[T] = { m: 4, tags: [] };
  s.notes[T] = 'a walk';
  s.dreams.push({ ...L.newDream('a', 'week', T), steps: [T] });
  assert.equal(L.streaks(L.activeDays(s), T).current, 3);
  assert.equal(L.dayCount(s, T), 3);
  assert.equal(L.dayCount(s, '2026-12-27'), 0);
});
test('removing a memory keeps its day', () => {
  const s = { ...L.emptyState(), notes: { '2026-12-29': 'x', [T]: 'y' }, stars: ['2026-12-29'] };
  const after = L.removeNote(s, '2026-12-29');
  assert.deepEqual([after.notes, after.stars], [{ [T]: 'y' }, []]);
  assert.equal(L.streaks(L.activeDays(after), T).current, 2);
});
