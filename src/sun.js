// Where the sun is, worked out on this device (the usual low-precision almanac formulas, good to a minute or two).
const RAD = Math.PI / 180;

export function sunAltitude(ms, { lat, lon }) {
  const n = ms / 864e5 - 10957.5; // days since noon UTC on 1 January 2000
  const g = (357.529 + 0.98560028 * n) * RAD, q = 280.459 + 0.98564736 * n;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = (23.439 - 0.00000036 * n) * RAD;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(tilt) * Math.sin(l));
  const hour = (280.46061837 + 360.98564736629 * n + lon) * RAD - ra;
  return Math.asin(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(hour)) / RAD;
}
// Sunrise and sunset are when the top edge touches the horizon, bent light included.
export const sunUp = (ms, place) => sunAltitude(ms, place) > -0.833;

// The next sunrise or sunset within a day, or null near the poles when there is none.
export function nextFlip(ms, place) {
  const now = sunUp(ms, place), STEP = 6e5;
  for (let a = ms; a < ms + 864e5; a += STEP) {
    if (sunUp(a + STEP, place) === now) continue;
    let lo = a, hi = a + STEP;
    while (hi - lo > 1000) { const mid = (lo + hi) / 2; if (sunUp(mid, place) === now) lo = mid; else hi = mid; }
    return Math.round(hi);
  }
  return null;
}
