import test from 'node:test';
import assert from 'node:assert/strict';
import { sunUp, nextFlip } from '../src/sun.js';
const near = (ms, iso, min = 4) => assert.ok(Math.abs(ms - Date.parse(iso)) < min * 6e4, `${new Date(ms).toISOString()} should be near ${iso}`);

test('day length is 12 hours and a bit on the equator at the equinox', () => {
  const p = { lat: 0, lon: 0 }, rise = nextFlip(Date.parse('2026-03-20T00:00Z'), p), set = nextFlip(rise + 1000, p);
  near(rise, '2026-03-20T06:04Z'); near(set, '2026-03-20T18:11Z');
});
test('Greenwich at both solstices', () => {
  const p = { lat: 51.48, lon: 0 };
  near(nextFlip(Date.parse('2026-06-21T00:00Z'), p), '2026-06-21T03:43Z'); near(nextFlip(Date.parse('2026-06-21T12:00Z'), p), '2026-06-21T20:21Z');
  near(nextFlip(Date.parse('2026-12-21T00:00Z'), p), '2026-12-21T08:04Z'); near(nextFlip(Date.parse('2026-12-21T12:00Z'), p), '2026-12-21T15:53Z');
});
test('east and west of Greenwich, and polar day and night', () => {
  const noon = Date.parse('2026-06-21T12:00Z');
  assert.equal(sunUp(noon, { lat: 0, lon: 179 }), false);
  assert.equal(sunUp(Date.parse('2026-06-21T06:30Z'), { lat: 20, lon: 77 }), true);
  assert.equal(nextFlip(noon, { lat: 78, lon: 15 }), null); assert.equal(sunUp(noon, { lat: 78, lon: 15 }), true);
  assert.equal(sunUp(Date.parse('2026-12-21T12:00Z'), { lat: 78, lon: 15 }), false);
});
