import { expect, test } from 'vitest';
import { PLACES, alongAt, createCrests } from '../src/looks/lib/crests.js';

const WIDTH = 400;
const laid = (level) => {
  const row = Float32Array.from({ length: WIDTH }, (_, i) => level(i / (WIDTH - 1)));
  const out = new Float32Array(PLACES);
  createCrests(WIDTH)(row, 0, out, 0);
  return out;
};
// How many places stand within a hundredth of the tallest.
const levelTop = (row) => row.filter((v) => v > Math.max(...row) * 0.99).length;

test('a row runs from its low end at the front to its last level at the back', () => {
  expect(alongAt(0)).toBeCloseTo(0.03);
  expect(alongAt(1)).toBeCloseTo(1);
});

test('a peak keeps its full height', () => {
  for (const height of [0.1, 0.5, 1]) {
    expect(Math.max(...laid((x) => height * Math.exp(-(((x - 0.3) / 0.04) ** 2))))).toBeCloseTo(height, 2);
  }
});

test('a stretch cut off at full comes to a crest, up to half of all that is heard', () => {
  for (const wide of [0.04, 0.1, 0.25]) {
    const row = laid((x) => (Math.abs(x - 0.45) < wide ? 1 : 0));
    const full = Array.from({ length: PLACES }, (_, i) => alongAt(i / (PLACES - 1))).filter((x) => Math.abs(x - 0.45) < wide).length;
    expect(levelTop(row), `${wide}`).toBeLessThan(full * 0.45);
  }
});

test('silence is level, and nothing is ever under it', () => {
  expect(Math.max(...laid(() => 0))).toBe(0);
  const row = laid((x) => Math.max(Math.sin(x * 40), 0));
  expect(Math.min(...row)).toBeGreaterThanOrEqual(0);
  expect(row.every(Number.isFinite)).toBe(true);
});
