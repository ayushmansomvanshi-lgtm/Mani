// How buttons feel: a quick press, a soft spring back, and a short buzz where the device can give one.
// Browsers only vibrate from a tap, on phones, and never on iPhone; everywhere else buzz() does nothing.
const BUZZ = { tick: 6, tap: 9, step: [14, 46, 22], done: [16, 50, 16, 50, 42], badge: [18, 60, 18, 60, 60] };
const KEY = 'dreams.nobuzz';
let off = localStorage.getItem(KEY) === '1';

export const canBuzz = 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;
export const buzzing = () => !off;
export function buzz(kind) { if (canBuzz && !off) navigator.vibrate(BUZZ[kind]); }
export function setBuzz(on) { off = !on; try { localStorage.setItem(KEY, on ? '' : '1'); } catch { /* only lasts this visit */ } buzz('step'); }

const PRESS = 'button, .dock a, #feel-tags label, summary';
const HOLD = 110; // ms: even the quickest tap is seen going down before it springs back
export function press() {
  let at = null, since = 0;
  addEventListener('pointerdown', (e) => {
    if (e.button) return;
    at = e.target.closest?.(PRESS); since = performance.now();
    at?.classList.add('down');
  }, true);
  const up = () => {
    const b = at; at = null;
    if (b) setTimeout(() => b.classList.remove('down'), Math.max(0, HOLD - (performance.now() - since)));
  };
  addEventListener('pointerup', up, true);
  addEventListener('pointercancel', up, true);
  // Runs before the button's own handler, so a step or a finished dream can replace this light tap with its own pattern.
  addEventListener('click', (e) => { if (e.target.closest?.('button, .dock a, summary')) buzz('tap'); }, true);
}
