import { expect, test } from 'vitest';
import { POSTER_COUNT, drawPoster } from '../src/looks/print/flyposted-art.js';

// A canvas context that draws nothing, and counts what is saved and what is filled.
function blank() {
  const seen = { depth: 0, filled: 0 };
  const own = { save: () => { seen.depth += 1; }, restore: () => { seen.depth -= 1; }, fill: () => { seen.filled += 1; }, fillRect: () => { seen.filled += 1; } };
  const ctx = new Proxy(own, { get: (from, name) => from[name] ?? (() => {}), set: () => true });
  return { ctx, seen };
}

test('the posters fill the sheet they are drawn small on, four across and three down', () => {
  expect(POSTER_COUNT).toBe(12);
});

test('every poster draws at any shape, and leaves the canvas as it found it', () => {
  for (let i = 0; i < POSTER_COUNT; i++) {
    for (const [w, h] of [[1500, 980], [540, 960], [1920, 800]]) {
      const { ctx, seen } = blank();
      drawPoster(ctx, i, 0, 0, w, h);
      expect(seen.depth, `poster ${i}`).toBe(0);
      expect(seen.filled, `poster ${i}`).toBeGreaterThan(20);
    }
  }
});
