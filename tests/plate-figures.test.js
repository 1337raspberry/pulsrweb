import { expect, test } from 'vitest';
import { FIGURES, FIGURE_WIDE, SLOTS, slotsOf } from '../src/looks/print/plate-figures.js';
import { FOOT, HEAD, LANES } from '../src/looks/print/livery-lanes.js';

// Whether a point is inside figure `n`, worked out as the shader does.
const inked = (n, x, y) => {
  const { cuts: [a, b, c, d] } = FIGURES[n];
  const [far, top] = [FIGURE_WIDE - x, 1 - y];
  if (x + top < a || far + top < b || far + y < c || x + y < d) return false;
  return slotsOf(n).every(([l, f, r, h]) => x < l || x > r || y < f || y > h);
};

test('there are ten figures, each unlike the others', () => {
  expect(FIGURES.length).toBe(10);
  const drawn = FIGURES.map((_, n) => {
    let out = '';
    for (let y = 0.975; y > 0; y -= 0.05) for (let x = 0.025; x < FIGURE_WIDE; x += 0.05) out += inked(n, x, y) ? '#' : '.';
    return out;
  });
  expect(new Set(drawn).size).toBe(10);
  for (const each of drawn) expect(each).toContain('#');
});

test('every figure has as many slots as the shader reads', () => {
  for (let n = 0; n < 10; n++) {
    expect(FIGURES[n].slots.length).toBeLessThanOrEqual(SLOTS);
    expect(slotsOf(n).length).toBe(SLOTS);
  }
});

test('the livery’s lanes stand one on another inside the picture, the bass the broadest', () => {
  LANES.forEach((lane, i) => {
    if (i) expect(lane.foot).toBeCloseTo(LANES[i - 1].foot + LANES[i - 1].tall, 9);
    if (i) expect(lane.tall).toBeLessThan(LANES[i - 1].tall);
  });
  expect(LANES[0].foot).toBe(FOOT);
  expect(HEAD).toBeLessThan(0.5);
  expect(LANES[0].tall).toBeCloseTo(0.3, 9);
});
