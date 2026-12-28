import { describe, expect, it } from 'vitest';
import { dots } from '../src/looks/print/bump-thread.js';
import { CASE, GLASS, MESSAGES, MOTTO, SONGS, VIDEO, planOf } from '../src/looks/print/smallhours-room.js';

const long = (text) => dots(null, text, 0, 0);

describe('the bedroom television', () => {
  it('keeps every caption clear of the edge of the glass', () => {
    for (const text of [...SONGS.flat(), MOTTO]) expect(long(text)).toBeLessThan(VIDEO[0] - 50);
  });

  it('keeps every message clear of the mark in the corner', () => {
    for (const [who, what] of MESSAGES) expect(Math.max(long(`${who}:`), long(what))).toBeLessThan(215);
  });

  it('has a glass as wide for its height as the picture on it', () => {
    expect(GLASS.w / GLASS.h).toBeCloseTo(VIDEO[0] / VIDEO[1], 2);
  });

  it('shows the whole set in a picture of any shape', () => {
    for (const aspect of [0.5, 0.56, 0.75, 1, 1.33, 1.78, 2.4]) {
      const { scale, shift } = planOf(aspect);
      expect(CASE[0] * scale + shift[0]).toBeGreaterThan(-aspect / 2);
      expect(CASE[2] * scale + shift[0]).toBeLessThan(aspect / 2);
    }
  });
});
