import { expect, test } from 'vitest';
import { STROKES, layStroke } from '../src/looks/print/afterimage-strokes.js';
import { evenly, spaced } from '../src/looks/print/runs.js';

const far = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));

test('a run keeps its ends and spaces its points evenly', () => {
  const run = spaced([[0, 0, 5], [3, 0, 5], [3, 1, 5]], 8);
  expect(run).toHaveLength(9);
  expect(run[0]).toEqual([0, 0, 5]);
  expect(run[8]).toEqual([3, 1, 5]);
  expect(run[4][0]).toBeCloseTo(2);
  const curve = evenly([[0, 0], [1, 1], [2, 0], [4, 0]], 40);
  const steps = curve.slice(1).map((p, i) => far(p, curve[i]));
  expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.05);
});

test('a great stroke is laid from its head back, and no corner is not a number', () => {
  for (const stroke of STROKES) {
    const { spots, lies, long, onHead } = layStroke(stroke, 0.6);
    expect(spots.every(Number.isFinite), stroke.name).toBe(true);
    expect(lies.every(Number.isFinite), stroke.name).toBe(true);
    expect(lies[lies.length - 3]).toBeCloseTo(long, 3);
    expect(far(onHead([0, 0]), stroke.path[0].slice(0, 2)), stroke.name).toBeLessThan(0.01);
  }
});
