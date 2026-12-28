import { expect, test } from 'vitest';
import { DISC, PENCILLED, pointsOf } from '../src/looks/print/handwriting.js';

test('the writing on the disc stays between its clear middle and its edge', () => {
  for (const loop of DISC.loops) {
    const points = pointsOf(loop);
    expect(points.length).toBeGreaterThan(3);
    for (const [x, y] of points) {
      expect(Math.hypot(x, y)).toBeGreaterThan(280);
      expect(Math.hypot(x, y)).toBeLessThan(960);
    }
  }
});

test('each line of pencil fills the size it says it is', () => {
  for (const [name, { wide, tall, loops }] of Object.entries(PENCILLED)) {
    const points = loops.flatMap(pointsOf);
    for (const [k, size] of [[0, wide], [1, tall]]) {
      const all = points.map((point) => point[k]);
      expect(Math.min(...all), name).toBeGreaterThanOrEqual(-1);
      expect(Math.max(...all), name).toBeLessThanOrEqual(size + 1);
      expect(Math.max(...all) - Math.min(...all), name).toBeGreaterThan(size * 0.97);
    }
  }
});
