import { expect, test } from 'vitest';
import { LONG, bodyOf, sectionAt } from '../src/looks/print/porpoisus-body.js';

test('the body runs smoothly from a fine nose to a fine tail', () => {
  let widest = 0;
  for (let i = 0; i <= 200; i++) {
    const [tall, wide] = sectionAt(i / 200);
    expect(tall).toBeGreaterThan(0);
    expect(wide).toBeGreaterThan(0);
    if (i) expect(Math.abs(tall - sectionAt((i - 1) / 200)[0])).toBeLessThan(0.007);
    widest = Math.max(widest, tall);
  }
  expect(sectionAt(0)[0]).toBeLessThan(widest / 5);
  expect(sectionAt(1)[0]).toBeLessThan(widest / 5);
});

test('every corner has a slope one long, and every triangle its corners', () => {
  const { positions, normals, index } = bodyOf();
  expect(normals.length).toBe(positions.length);
  for (let i = 0; i < normals.length; i += 3) expect(Math.hypot(normals[i], normals[i + 1], normals[i + 2])).toBeCloseTo(1, 5);
  expect(Math.max(...index)).toBe(positions.length / 3 - 1);
  for (const at of positions) expect(Math.abs(at)).toBeLessThan(LONG);
});
