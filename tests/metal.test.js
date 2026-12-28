import { expect, test } from 'vitest';
import { cut } from '../src/looks/print/metal-hud.js';

test('a box with its corners cut goes round from the top left, with a point for each end of a cut', () => {
  expect(cut(0, 1, 2, 1, [])).toEqual([[0, 1], [2, 1], [2, 0], [0, 0], [0, 1]]);
  const points = cut(0, 1, 2, 1, [0.1, 0.2, 0.3, 0.4]);
  expect(points.length).toBe(8);
  for (const [x, y] of points) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThanOrEqual(2);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y).toBeLessThanOrEqual(1);
  }
  // No corner that is cut is still there.
  for (const corner of [[0, 1], [2, 1], [2, 0], [0, 0]]) expect(points).not.toContainEqual(corner);
});
