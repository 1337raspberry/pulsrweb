import { expect, test } from 'vitest';
import { BANDS, COUNTER, FIRE, INKS, MARQUEE, pageOf } from '../src/looks/print/homepage-art.js';

test('the page is in whole pixels and in order from the title to the fire on any screen', () => {
  for (const [x, y] of [[1512, 982], [3024, 1964], [1600, 900], [1280, 720], [2360, 982], [1000, 1000], [960, 624], [562, 1000], [1179, 2556]]) {
    const { size, W, H, title, tape, marquee, body, counter, works } = pageOf(x, y);
    expect(works, `${x} by ${y}`).toBeGreaterThan(80);
    expect(Number.isInteger(size)).toBe(true);
    expect(W * size).toBeGreaterThanOrEqual(x);
    expect(H * size).toBeGreaterThanOrEqual(y);
    expect(title.y + title.h).toBeLessThan(tape);
    expect(tape).toBeLessThan(marquee);
    expect(marquee + MARQUEE).toBeLessThan(body);
    expect(counter.x + COUNTER[0]).toBeLessThan(W);
    expect(body + 60, `${x} by ${y}`).toBeLessThan(H - FIRE);
  }
});

test('the inks and the bands both fit into the numbers a pixel is painted with', () => {
  expect(Math.max(...Object.values(INKS)) * 16).toBeLessThan(256);
  expect(BANDS * 8).toBeLessThan(256);
  expect(new Set(Object.values(INKS)).size).toBe(Object.keys(INKS).length);
});
