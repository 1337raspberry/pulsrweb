import { expect, test } from 'vitest';
import { turnedOf } from '../src/looks/print/metal-form.js';

test('a cylinder turned from front to back faces outwards all round', () => {
  const geometry = turnedOf([{ points: [[2, 1], [2, -1]] }], 12);
  const [at, out, info] = ['position', 'normal', 'info'].map((name) => geometry.getAttribute(name));
  for (let i = 0; i < at.count; i++) {
    expect(out.getX(i)).toBeCloseTo(at.getX(i) / 2);
    expect(out.getY(i)).toBeCloseTo(at.getY(i) / 2);
  }
  expect(info.getY(at.count - 1)).toBeCloseTo(2);
});

test('a second outline goes on counting where the first ended, unless told where from', () => {
  const tube = { points: [[1, 0], [1, 3]] };
  const wayOf = (geometry) => geometry.getAttribute('info').getY(geometry.getAttribute('info').count - 1);
  expect(wayOf(turnedOf([tube, tube], 6))).toBeCloseTo(6);
  expect(wayOf(turnedOf([tube, { ...tube, from: 1 }], 6))).toBeCloseTo(4);
});
