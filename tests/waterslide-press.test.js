import { expect, test } from 'vitest';
import { BANDS, LOOP, createPress, madeUp } from '../src/looks/print/waterslide-press.js';

// A press that keeps what lies on the sheet.
function trial() {
  const sheet = new Set();
  const press = createPress({
    decals: { ofKind: (kind) => (['emblem', 'word'].includes(kind) ? [`${kind}1`, `${kind}2`, `${kind}3`] : []) },
    lay(mark) {
      sheet.add(mark);
      return mark;
    },
    lift: (mark) => sheet.delete(mark),
  });
  return { sheet, press, of: (sort) => [...sheet].filter((mark) => mark.sort === sort) };
}
const loudAt = (band, level) => Float32Array.from({ length: BANDS }, (_, b) => (b === band ? level : 0));
const quiet = new Float32Array(BANDS);

test('a band that comes in loud is stamped at once, over itself, the louder the bigger', () => {
  const area = (level) => {
    const { press, of } = trial();
    for (let i = 0; i < 9; i++) {
      press.hear(quiet, 0.1);
      press.finish();
    }
    expect(press.hear(loudAt(20, level), 0.016)).toEqual([20]);
    const [mark] = of('stamp');
    expect(Math.abs(mark.x - 20.5)).toBeLessThanOrEqual(mark.w / 2);
    return mark.w * mark.h;
  };
  expect(area(0.3 + 0.2)).toBeLessThan(area(0.7) + 1);
  expect(area(0.7)).toBeLessThan(area(1));
});

test('a held note is stamped once, and nothing is stamped in silence', () => {
  const { press, of } = trial();
  for (let i = 0; i < 9; i++) press.finish();
  expect(press.hear(quiet, 0.016)).toEqual([]);
  expect(press.hear(loudAt(20, 1), 0.016)).toEqual([20]);
  for (let i = 0; i < 60; i++) expect(press.hear(loudAt(20, 1), 0.016)).toEqual([]);
  expect(of('stamp').length).toBe(1);
});

test('no more is kept on the sheet than was asked for', () => {
  const { press, sheet } = trial();
  press.keep(20);
  const levels = new Float32Array(BANDS);
  for (let n = 0; n < LOOP * 2; n++) {
    press.hear(madeUp(n, levels), 0.125);
    press.finish();
  }
  expect(sheet.size).toBeLessThan(21 * BANDS * 1.2);
});

test('stamps never lie over one another, and what has gone round is taken back', () => {
  const { press, sheet, of } = trial();
  const levels = new Float32Array(BANDS);
  let most = 0;
  for (let n = 0; n < LOOP * 4; n++) {
    press.hear(madeUp(n, levels), 0.125);
    press.finish();
    most = Math.max(most, sheet.size);
    if (n !== LOOP + 20) continue;
    const seen = new Set();
    // Rows in the order they were printed, whatever place in the loop they have.
    for (const { x, y, w, h } of of('stamp')) {
      for (let r = 0; r < h; r++) {
        for (let b = 0; b < w; b++) {
          const key = `${Math.round(x - w / 2 + b)} ${(Math.round(y - h / 2 + r) + LOOP) % LOOP}`;
          expect(seen.has(key), key).toBe(false);
          seen.add(key);
        }
      }
    }
  }
  expect(of('stamp').length).toBeGreaterThan(40);
  expect(most).toBeLessThan(LOOP * BANDS * 1.2);
  const all = press.let();
  expect(all.length).toBe(sheet.size);
});
