import { expect, test } from 'vitest';
import { BANDS, UP, lengthOf, ribbonOf, rowOf, seamsOf } from '../src/looks/print/nostep-plan.js';

test('the shutters stand side by side across the row, whatever the picture’s width', () => {
  for (const across of [1.32, 1.54, 2.4]) {
    const { left, right, shutters, ribs } = rowOf(across);
    expect(shutters.length).toBe(BANDS);
    expect(right).toBeLessThan(across / 2);
    const all = [...shutters, ...ribs].sort((a, b) => a.x - b.x);
    expect(all[0].x - all[0].w / 2).toBeCloseTo(left);
    all.slice(1).forEach((one, i) => expect(one.x - one.w / 2).toBeCloseTo(all[i].x + all[i].w / 2));
    expect(all.at(-1).x + all.at(-1).w / 2).toBeCloseTo(right);
  }
});

test('no two seams of a bundle cross or change places', () => {
  for (const across of [1.32, 1.54, 2.4]) {
    const seams = seamsOf(across, rowOf(across));
    for (const bundle of [seams.slice(0, UP), seams.slice(UP)]) {
      for (const at of [0, 1, 2]) {
        const xs = bundle.map(({ points }) => points[at][0]);
        expect(xs).toEqual([...xs].sort((a, b) => a - b));
      }
    }
    // Every one ends in the picture, short of the edge.
    for (const { points } of seams) {
      const [x, y] = points.at(-1);
      expect(Math.abs(x)).toBeLessThan(across / 2);
      expect(Math.abs(y)).toBeLessThan(0.5);
    }
  }
});

test('a ribbon is as long as its line and as wide as asked, and its bends meet', () => {
  const line = [[0, 0], [1, 0], [2, 1]];
  const corners = ribbonOf(line, 0.1);
  expect(lengthOf(line)).toBeCloseTo(1 + Math.SQRT2);
  expect(corners.length).toBe(8);
  expect(corners[0]).toEqual([0, -0.1, 0, -0.1]);
  // The two stretches share the bend's corners, and each counts along itself.
  expect(corners[2].slice(0, 2)).toEqual(corners[4].slice(0, 2));
  expect(corners.at(-1)[2]).toBeCloseTo(1 + Math.SQRT2);
});
