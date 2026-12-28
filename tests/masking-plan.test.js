import { expect, test } from 'vitest';
import { AFTER_WORD, BANDS, coat, madeUp, outline, ran, strips, wordCoat } from '../src/looks/print/masking-plan.js';

const GAP = 0.007;

test('every band has one strip of its own, side by side across the whole wall', () => {
  for (const wide of [0.56, 1.54, 2.4]) {
    const own = strips(wide, GAP).filter((one) => one.first).sort((a, b) => a.band - b.band);
    expect(own.map((one) => one.band)).toEqual(Array.from({ length: BANDS }, (_, i) => i));
    let x = -wide / 2;
    for (const one of own) {
      expect(one.w).toBeGreaterThan(0);
      expect(one.x - one.w / 2).toBeCloseTo(x + GAP / 2, 6);
      expect(one.share).toBe(1);
      x += one.w + GAP;
    }
    expect(x).toBeCloseTo(wide / 2, 6);
  }
});

test('strips come in very different widths, and some lie across others', () => {
  const laid = strips(1.54, GAP);
  const widths = laid.filter((one) => one.first).map((one) => one.w);
  expect(Math.max(...widths) / Math.min(...widths)).toBeGreaterThan(3);
  expect(laid.filter((one) => !one.first).length).toBeGreaterThan(3);
});

test('a drop takes the cans in another order, and words are well apart', () => {
  const inks = (drops) => Array.from({ length: 11 }, (_, n) => coat(n, drops).can).join();
  expect(inks(1)).not.toBe(inks(0));
  expect(inks(6)).toBe(inks(0));
  expect(wordCoat(0, 1).can).not.toBe(wordCoat(0, 0).can);
  for (let n = 0; n < 100; n++) {
    const { can, at } = coat(n, n % 7);
    expect([0, 1, 2, 3]).toContain(can);
    expect(Math.abs(at)).toBeLessThanOrEqual(0.5);
  }
  for (let n = AFTER_WORD; n < AFTER_WORD + 11; n++) expect(coat(n, 0).word).toBe(false);
  expect(coat(AFTER_WORD + 11, 0).word).toBe(true);
});

test('made-up levels are levels, and a drip slows and never overruns', () => {
  for (let i = 0; i < BANDS; i++) for (let n = 0; n < 10; n++) {
    expect(madeUp(i, n)).toBeGreaterThanOrEqual(0);
    expect(madeUp(i, n)).toBeLessThanOrEqual(1);
  }
  expect(ran(0.2, 0)).toBe(0);
  expect(ran(0.2, 0.5) - ran(0.2, 0.25)).toBeLessThan(ran(0.2, 0.25));
  expect(ran(0.2, 60)).toBeLessThanOrEqual(0.2);
});

test('the edge of the mist lies between the lowest strip and the highest', () => {
  const laid = strips(1.54, GAP);
  const level = outline(laid, laid.map(() => 0.1), 1.54, new Array(48).fill(0));
  for (const y of level) expect(y).toBeCloseTo(0.1, 3);
  const tops = laid.map((one) => (one.band < 5 ? 0.3 : -0.4));
  const edge = outline(laid, tops, 1.54, new Array(48).fill(0));
  expect(edge[0]).toBeGreaterThan(0.2);
  expect(edge[47]).toBeLessThan(-0.35);
});
