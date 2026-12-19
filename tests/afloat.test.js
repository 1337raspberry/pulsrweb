import { expect, test } from 'vitest';
import { SPAN, adrift } from '../src/looks/lib/afloat.js';

// A strip of water 9.5 units to each side, between a back and a front that wander.
const lane = {
  half: 9.5,
  backAt: () => 3.6,
  frontAt: (x) => 6.2 + 1.2 * Math.sin(x * 0.3),
};
const moments = Array.from({ length: 2000 }, (_, n) => n * 0.37);

test('a thing adrift keeps to the strip of water it is given', () => {
  for (const clock of moments) {
    for (let i = 0; i < 3; i++) {
      const { x, z } = adrift(i, 3, clock, lane);
      expect(Math.abs(x)).toBeLessThanOrEqual(lane.half * SPAN + 1e-9);
      expect(z).toBeGreaterThanOrEqual(lane.backAt(x) - 1e-9);
      expect(z).toBeLessThanOrEqual(lane.frontAt(x) + 1e-9);
    }
  }
});

test('things adrift together never come within two units of each other', () => {
  for (const count of [2, 3]) {
    for (const clock of moments) {
      const at = Array.from({ length: count }, (_, i) => adrift(i, count, clock, lane));
      for (let a = 0; a < count; a++) {
        for (let b = a + 1; b < count; b++) {
          expect(Math.hypot(at[a].x - at[b].x, at[a].z - at[b].z), `${count} at ${clock}`).toBeGreaterThan(2);
        }
      }
    }
  }
});

test('a thing adrift goes all the way across the strip and back', () => {
  const xs = moments.map((clock) => adrift(0, 1, clock, lane).x);
  expect(Math.max(...xs)).toBeGreaterThan(lane.half * SPAN * 0.98);
  expect(Math.min(...xs)).toBeLessThan(-lane.half * SPAN * 0.98);
});

test('a thing adrift faces the way it is going', () => {
  for (const clock of [0, 11, 47.5, 93, 240]) {
    const here = adrift(1, 3, clock, lane);
    const soon = adrift(1, 3, clock + 0.05, lane);
    // Facing +z at a yaw of 0, and turned about the upright by its yaw.
    const going = Math.atan2(soon.x - here.x, soon.z - here.z);
    const off = Math.atan2(Math.sin(here.yaw - going), Math.cos(here.yaw - going));
    expect(Math.abs(off), `at ${clock}`).toBeLessThan(0.3);
  }
});

test('where the strip closes up, a thing adrift keeps to the middle of what is left', () => {
  const shut = { half: 9.5, backAt: () => 5, frontAt: () => 4 };
  for (const clock of [0, 20, 61]) {
    const { z, yaw } = adrift(0, 1, clock, shut);
    expect(z).toBeCloseTo(4.5, 6);
    expect(Number.isFinite(yaw)).toBe(true);
  }
});

test('a thing adrift moves slowly: under half a unit a second', () => {
  for (const clock of moments.slice(0, 600)) {
    const here = adrift(0, 1, clock, lane);
    const soon = adrift(0, 1, clock + 0.1, lane);
    expect(Math.hypot(soon.x - here.x, soon.z - here.z) / 0.1).toBeLessThan(0.5);
  }
});
