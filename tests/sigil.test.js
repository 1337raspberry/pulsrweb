import { expect, test } from 'vitest';
import { SAMPLES, THORNS, curveOf, drawnTo, heardIn, indexOf, kindTexels, outBy, pathTexels, tipOf } from '../src/looks/lib/sigil-curves.js';

test('every thorn is a whole run of curves, and every barb grows from a thorn that is not one', () => {
  for (const t of THORNS) {
    expect((t.points.length - 1) % 3, t.name).toBe(0);
    expect(t.band[0], t.name).toBeLessThan(t.band[1]);
    if (!t.on) continue;
    expect(THORNS[indexOf(t.on)]?.on, t.name).toBeNull();
  }
  expect(new Set(THORNS.map((t) => t.name)).size).toBe(THORNS.length);
});

test('a curve is kept evenly, and faces the way it runs', () => {
  THORNS.forEach((t, i) => {
    const { samples, length } = curveOf(i);
    expect(samples).toHaveLength(SAMPLES);
    for (let k = 1; k < SAMPLES; k++) {
      const gap = Math.hypot(...samples[k].at.map((v, n) => v - samples[k - 1].at[n]));
      expect(gap / (length / (SAMPLES - 1)), t.name).toBeCloseTo(1, 1);
    }
    for (const s of samples) expect(Math.hypot(...s.along)).toBeCloseTo(1, 6);
  });
  expect([...pathTexels(), ...kindTexels()].every(Number.isFinite)).toBe(true);
});

test('a thorn heard at its loudest stands out whole, and never runs backwards on the way', () => {
  THORNS.forEach((t, i) => {
    expect(outBy(i, 0)).toBe(t.rest);
    expect(outBy(i, 1)).toBe(1);
    expect(drawnTo(1, outBy(i, 0))).toBeCloseTo(t.rest, 9);
    for (let s = 0.02; s <= 1; s += 0.02) expect(drawnTo(s, t.rest), t.name).toBeGreaterThan(drawnTo(s - 0.02, t.rest));
  });
  const wing = indexOf('wing');
  const end = THORNS[wing].points[THORNS[wing].points.length - 1];
  const tip = tipOf(wing, 1);
  expect(tip[0]).toBeCloseTo(end[0], 5);
  expect(tip[1]).toBeCloseTo(end[1], 5);
  expect(tip[2]).toBeCloseTo(end[2] + THORNS[wing].lift, 5);
});

test('a barb goes where its thorn goes', () => {
  const barb = indexOf('wing flick');
  expect(tipOf(barb, 0.5, 1)[0]).toBeGreaterThan(tipOf(barb, 0.5, 0)[0] + 0.5);
});

test('each thorn hears the loudest of its own stretch alone', () => {
  const bands = 64;
  const axis = Float32Array.from({ length: 80 }, (_, j) => (j < 8 || j >= 72 ? -1 : ((j - 8) / 63) * (bands - 1)));
  const heights = new Float32Array(80);
  heights[8] = 0.7;
  heights[75] = 9;
  const out = heardIn(heights, axis, bands, new Float32Array(THORNS.length));
  expect(out[indexOf('wing')]).toBeCloseTo(0.7, 6);
  expect(out[indexOf('crown needle')]).toBe(0);
  expect(Math.max(...out)).toBeLessThan(1);
});
