// Theme: match the device, stay light or dark, or follow the sun where you are.
// The location is rounded to about 10 km and kept in this browser only. This page never sends it anywhere.
import { sunUp, nextFlip } from './sun.js';

const PREF = 'dreams.theme', PLACE = 'dreams.place', LAST = 'dreams.scheme'; // LAST is what the first paint uses
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* only lasts this visit */ } };
const device = matchMedia('(prefers-color-scheme: dark)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const meta = document.querySelector('meta[name="color-scheme"]'), bars = document.querySelectorAll('meta[name="theme-color"]');

function readPlace() {
  try { const p = JSON.parse(get(PLACE)); return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null; } catch { return null; }
}
let place = readPlace(), pref = get(PREF), shown = null, tell = () => {};
if (!['light', 'dark', 'sun'].includes(pref) || (pref === 'sun' && !place)) pref = 'auto';

const scheme = () => (pref === 'sun' ? (sunUp(Date.now(), place) ? 'light' : 'dark') : pref === 'auto' ? (device.matches ? 'dark' : 'light') : pref);

export function applyTheme() {
  const next = scheme(), pinned = pref === 'auto' ? 'light dark' : next;
  put(LAST, pref === 'auto' ? null : next);
  if (next === shown && meta.content === pinned) return;
  const draw = () => {
    meta.content = pinned;
    bars.forEach((b) => { b.content = (pref === 'auto' ? b.media.includes('dark') : next === 'dark') ? '#000000' : '#ffffff'; });
    tell(next === 'dark');
  };
  const fade = shown && next !== shown && !calm.matches && !document.hidden && document.startViewTransition;
  shown = next;
  if (!fade) { draw(); return; }
  document.documentElement.classList.add('fading');
  const vt = document.startViewTransition(draw);
  vt.ready.catch(() => {});
  vt.finished.catch(() => {}).then(() => document.documentElement.classList.remove('fading'));
}

const locate = () => new Promise((yes, no) => {
  if (!navigator.geolocation) { no(new Error('none')); return; }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => yes({ lat: Math.round(coords.latitude * 10) / 10, lon: Math.round(coords.longitude * 10) / 10 }),
    no, { timeout: 15000, maximumAge: 36e5 });
});

let ask = 0;
export async function chooseTheme(next) {
  const turn = ++ask;
  if (next === 'sun') {
    const found = await locate();
    if (turn !== ask) return; // something else was picked while the browser was asking
    place = found;
  } else place = null; // no longer needed, so it isn't kept
  put(PLACE, place && JSON.stringify(place));
  pref = next;
  put(PREF, next === 'auto' ? null : next);
  applyTheme();
}

export const themePref = () => pref;
export function themeNotes() {
  const flip = pref === 'sun' ? nextFlip(Date.now(), place) : null;
  const at = flip && new Date(flip).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return {
    auto: `Now ${device.matches ? 'dark' : 'light'}`,
    sun: pref !== 'sun' ? 'Light by day, dark by night. Asks for your location.' : at ? `${shown === 'dark' ? 'Dark until sunrise' : 'Light until sunset'} at ${at}` : `The sun ${shown === 'dark' ? 'stays down' : 'stays up'} where you are today`,
  };
}

export function startTheme(onChange) {
  tell = onChange;
  applyTheme();
  device.addEventListener('change', applyTheme);
  document.addEventListener('visibilitychange', applyTheme);
  setInterval(applyTheme, 30000);
  addEventListener('storage', (e) => {
    if (e.key !== PREF && e.key !== PLACE && e.key !== null) return;
    place = readPlace(); pref = get(PREF) ?? 'auto';
    if (pref === 'sun' && !place) pref = 'auto';
    applyTheme();
  });
  // Travelling: if location is already allowed, quietly bring it up to date.
  if (pref === 'sun') navigator.permissions?.query({ name: 'geolocation' }).then(async (p) => {
    if (p.state !== 'granted') return;
    const turn = ask, found = await locate();
    if (turn === ask && pref === 'sun') { place = found; put(PLACE, JSON.stringify(place)); applyTheme(); }
  }).catch(() => {});
}
