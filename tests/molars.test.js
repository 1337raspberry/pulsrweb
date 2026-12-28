import { describe, expect, it } from 'vitest';
import { LOWER, REST, TEETH, UPPER, middleOf, reachOf, rimAt, tongueAt } from '../src/looks/print/molars-jaw.js';

describe('the molars look', () => {
  it('has the loudest teeth meet, and the quiet ones stand out of the gum', () => {
    for (let n = 0; n < TEETH; n++) {
      const gap = rimAt(middleOf(n));
      expect(reachOf(n, 1, true) + reachOf(n, 1, false)).toBeCloseTo(gap * (UPPER + LOWER));
      expect(reachOf(n, 0, true)).toBeCloseTo(Math.min(REST, gap / 2));
    }
  });
  it('puts the tongue out at a drop and takes it in again', () => {
    expect(tongueAt(0).out).toBe(0);
    expect(tongueAt(0.2).out).toBeGreaterThan(0.9);
    expect(tongueAt(0.9).out).toBeCloseTo(1, 1);
    expect(tongueAt(1.6).out).toBe(0);
  });
});
