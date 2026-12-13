import { describe, expect, it } from 'vitest';
import { DataUtils } from 'three/webgpu';
import { bakeNoise2, bakeNoise3, bakeWorley2, perlin2, perlin3, toHalf, worley2 } from '../src/looks/lib/noise-tables.js';

const fromHalf = (bits) => DataUtils.fromHalfFloat(bits);

describe('half floats', () => {
  it('come back as the nearest half float', () => {
    for (const v of [0, 1, -1, 0.5, -0.25, 0.982, -3.7, 0.1234, 7.5, 0.00731]) expect(Math.abs(fromHalf(toHalf(v)) - v)).toBeLessThanOrEqual(Math.abs(v) * 2 ** -11 + 1e-9);
    expect(Math.abs(fromHalf(toHalf(1e-5)) - 1e-5)).toBeLessThan(2 ** -25);
  });
});

describe('noise tables', () => {
  const small3 = { period: 4, texels: 4 };
  const small2 = { period: 8, texels: 4 };
  it('hold the 3D noise at each texel', () => {
    const t = bakeNoise3(small3);
    const n = 16;
    for (const [i, j, k] of [[0, 0, 0], [3, 7, 11], [15, 15, 15], [5, 0, 9]]) {
      expect(fromHalf(t[i + n * (j + n * k)])).toBeCloseTo(perlin3(i / 4, j / 4, k / 4, 4), 2);
    }
  });
  it('hold the 2D noise at each texel', () => {
    const t = bakeNoise2(small2);
    const n = 32;
    for (const [i, j] of [[0, 0], [3, 7], [31, 31], [17, 2]]) expect(fromHalf(t[i + n * j])).toBeCloseTo(perlin2(i / 4, j / 4, 8), 2);
  });
  it('repeat after their period, so a wrapped read joins up', () => {
    for (const [x, y, z] of [[0.3, 1.7, 2.2], [3.9, 0.1, 3.5]]) expect(perlin3(x + 4, y - 4, z + 8, 4)).toBeCloseTo(perlin3(x, y, z, 4), 10);
    expect(perlin2(1.3 + 8, 6.2, 8)).toBeCloseTo(perlin2(1.3, 6.2, 8), 10);
    expect(worley2(2.5 - 16, 0.25, 16)[0]).toBeCloseTo(worley2(2.5, 0.25, 16)[0], 10);
  });
  it('are zero on the lattice and stay in range between', () => {
    expect(perlin3(2, 3, 1, 4)).toBe(0);
    expect(perlin2(5, 1, 8)).toBe(0);
    for (let i = 0; i < 2000; i++) {
      const a = perlin3(Math.random() * 4, Math.random() * 4, Math.random() * 4, 4);
      expect(Math.abs(a)).toBeLessThanOrEqual(1.05);
    }
  });
  it('hold the Worley distances in order, nearest first', () => {
    const t = bakeWorley2({ period: 4, texels: 8 });
    for (let i = 0; i < t.length; i += 2) expect(fromHalf(t[i])).toBeLessThanOrEqual(fromHalf(t[i + 1]));
    expect(fromHalf(t[2 * (5 + 32 * 9)])).toBeCloseTo(worley2(5 / 8, 9 / 8, 4)[0], 2);
  });
});
