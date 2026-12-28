import { expect, test } from 'vitest';
import { SHRINKS, windingAt } from '../src/looks/print/conch-winding.js';

test('a turn further back is the same place on a smaller shell', () => {
  for (const u of [0, 0.2, 0.5, 0.9]) {
    const near = windingAt(u, 0.3, 0.2);
    windingAt(u, 1.3, 0.2).forEach((v, k) => expect(v).toBeCloseTo(near[k] * SHRINKS, 6));
  }
});

test('the section closes on itself, and a spine stands outside it', () => {
  windingAt(1, 0).forEach((v, k) => expect(v).toBeCloseTo(windingAt(0, 0)[k], 6));
  const out = ([x, , z]) => Math.hypot(x, z);
  expect(out(windingAt(0.4, 0, 0.5))).toBeGreaterThan(out(windingAt(0.4, 0)));
});
