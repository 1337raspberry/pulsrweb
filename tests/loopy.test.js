import { describe, expect, it } from 'vitest';
import { humAt, sizeOf, slackAt, slideRate } from '../src/looks/print/loopy-line.js';

const ADV = 0.16;
const CUSP = ADV / (Math.PI * 2);

describe('the loopy look', () => {
  it('grows a loop with its level and never makes one that comes to a point', () => {
    let last = 0;
    for (let level = 0; level <= 1; level += 0.01) {
      const size = sizeOf(level, 0.32, ADV);
      expect(size).toBeGreaterThanOrEqual(last);
      expect(Math.abs(size - CUSP)).toBeGreaterThan(CUSP * 0.4);
      last = size;
    }
  });
  it('is pulled straight by a drop, held, and let go past where it was', () => {
    expect(slackAt(0)).toBe(1);
    expect(slackAt(0.3)).toBe(0);
    expect(slackAt(0.7)).toBeGreaterThan(1);
    expect(slackAt(3)).toBeCloseTo(1, 2);
    expect(slackAt(0.1, 3)).toBe(1);
  });
  it('hums only while it is tight', () => {
    expect(humAt(0)).toBe(0);
    expect(Math.abs(humAt(0.1))).toBeGreaterThan(0.1);
    expect(humAt(2)).toBe(0);
  });
  it('shoves its stripes on at a beat', () => {
    expect(slideRate(0)).toBeGreaterThan(slideRate(1) * 5);
  });
});
