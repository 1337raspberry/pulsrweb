// The hyperbolic plane the doily filter flies about in.
import { describe, expect, test } from 'vitest';
import { mirrorsOf, moved, onward } from '../src/looks/lib/disc.js';

const SIDES = 6;
const mirrors = mirrorsOf(SIDES, 6);

// The point of the first triangle that the tiling's mirrors take `z` to, as the filter's shader
// works it out.
function folded([x, y]) {
  const facing = [Math.sin(Math.PI / SIDES), -Math.cos(Math.PI / SIDES)];
  for (let i = 0; i < 200; i++) {
    for (let k = 0; k < SIDES; k++) {
      y = Math.abs(y);
      const behind = Math.min(x * facing[0] + y * facing[1], 0) * 2;
      x -= facing[0] * behind;
      y -= facing[1] * behind;
    }
    y = Math.abs(y);
    const far = (x - mirrors.from) ** 2 + y ** 2;
    if (far >= mirrors.square) break;
    x = mirrors.from + ((x - mirrors.from) * mirrors.square) / far;
    y = (y * mirrors.square) / far;
  }
  return [x, y];
}

describe('the plane of a hyperbolic tiling', () => {
  test('its round mirror stands square to the rim', () => {
    expect(mirrors.from ** 2).toBeCloseTo(1 + mirrors.square, 10);
  });

  test('a flight across many tiles stays near the middle and never jumps', () => {
    let view = { a: [1, 0], b: [0, 0] };
    const points = [[0, 0], [0.3, 0.2], [-0.5, 0.1], [0.1, -0.6]];
    let before = points.map((z) => folded(moved(view, z)));
    for (let i = 0; i < 3000; i++) {
      view = onward(view, [0.004 * Math.cos(i / 900), 0.004 * Math.sin(i / 900)], SIDES, mirrors);
      expect(Math.hypot(...moved(view, [0, 0]))).toBeLessThan(0.75);
      expect(view.a[0] ** 2 + view.a[1] ** 2 - view.b[0] ** 2 - view.b[1] ** 2).toBeCloseTo(1, 8);
      const now = points.map((z) => folded(moved(view, z)));
      now.forEach(([x, y], k) => expect(Math.hypot(x - before[k][0], y - before[k][1])).toBeLessThan(0.02));
      before = now;
    }
  });
});
