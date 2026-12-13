import { describe, expect, it } from 'vitest';
import { pairTaps } from '../src/looks/lib/blur.js';

// A row of texels and the value of a linear read at any point along it.
const row = Array.from({ length: 64 }, (_, i) => Math.sin(i * 1.3) + (i % 7) * 0.2);
const linear = (x) => {
  const i = Math.floor(x);
  const t = x - i;
  return row[i] * (1 - t) + row[i + 1] * t;
};
// The weights three's blur gives a kernel of `size`.
function weights(size) {
  const sigma = size / 3;
  const w = [1];
  let sum = 1;
  for (let i = 1; i < size; i++) {
    w.push(Math.exp((-0.5 * i * i) / (sigma * sigma)));
    sum += 2 * w[i];
  }
  return w.map((c) => c / sum);
}

describe('paired blur taps', () => {
  for (const sigma of [1, 2, 3, 4, 6, 7]) {
    it(`reads the same sum as every tap for sigma ${sigma}, in about half the reads`, () => {
      const w = weights(3 + 2 * sigma);
      const at = 32;
      const each = w.reduce((s, c, i) => s + c * (i === 0 ? row[at] : row[at + i] + row[at - i]), 0);
      const reads = pairTaps(w);
      const paired = reads.reduce((s, [o, c], i) => s + c * (i === 0 ? row[at] : linear(at + o) + linear(at - o)), 0);
      expect(paired).toBeCloseTo(each, 10);
      expect(reads.length).toBe(1 + Math.ceil((w.length - 1) / 2));
      expect(reads.reduce((s, [, c], i) => s + (i === 0 ? c : 2 * c), 0)).toBeCloseTo(1, 10);
    });
  }
});
