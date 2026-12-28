import { expect, test } from 'vitest';
import { SONGS, deskOf } from '../src/looks/print/coaster-desk.js';

test('every window stands on the desktop, whatever the shape of the screen', () => {
  for (const [x, y] of [[1512, 982], [3024, 1964], [1600, 900], [2360, 982], [562, 1000], [1179, 2556], [1000, 1000]]) {
    const { size, W, H, disc, ...plan } = deskOf(x, y);
    expect(Number.isInteger(size)).toBe(true);
    expect([W * size, H * size]).toEqual([expect.closeTo(x), expect.closeTo(y)]);
    for (const name of ['app', 'list', 'meter', 'buffer']) {
      const box = plan[name];
      expect(box.x, `${name} ${x}`).toBeGreaterThanOrEqual(0);
      expect(box.y, `${name} ${x}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w, `${name} ${x}`).toBeLessThanOrEqual(W);
      expect(box.y + box.h, `${name} ${x}`).toBeLessThanOrEqual(H);
    }
    expect(disc.r * 2).toBeLessThan(Math.min(W, H));
  }
});

test('no two songs share a name', () => {
  expect(new Set(SONGS.map(([name]) => name)).size).toBe(SONGS.length);
});
