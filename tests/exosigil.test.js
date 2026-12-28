import { expect, test } from 'vitest';
import { BARBS, POINTS, layOut, thickAt } from '../src/looks/print/exosigil-crest.js';

const laid = (level, peak) => layOut(new Float32Array(BARBS.length).fill(level), new Float32Array(BARBS.length * POINTS * 4), peak);
const long = (data, i) => {
  let sum = 0;
  for (let k = 1; k < POINTS; k++) {
    const at = (i * POINTS + k) * 4;
    sum += Math.hypot(data[at] - data[at - 4], data[at + 1] - data[at - 3]);
  }
  return sum;
};

test('every barb is there in silence and longer when it is loud', () => {
  const [quiet, loud] = [laid(0), laid(1)];
  BARBS.forEach((_, i) => {
    expect(long(quiet, i)).toBeGreaterThan(0.03);
    expect(long(loud, i)).toBeGreaterThan(long(quiet, i) * 1.3);
  });
});

test('a barb is a point at its end, and one that grows on another starts on it', () => {
  expect(thickAt(1)).toBe(0);
  const data = laid(0.5);
  BARBS.forEach((barb, i) => {
    if (barb.on === undefined) return;
    const [x, y] = [data[i * POINTS * 4], data[i * POINTS * 4 + 1]];
    const gaps = Array.from({ length: POINTS }, (_, k) => Math.hypot(data[(barb.on * POINTS + k) * 4] - x, data[(barb.on * POINTS + k) * 4 + 1] - y));
    expect(Math.min(...gaps)).toBeLessThan(0.04);
  });
});
