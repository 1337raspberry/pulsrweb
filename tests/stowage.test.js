import { expect, test } from 'vitest';
import { BANDS, BAY, HANGS, UNIT, lanesOf, loadAt, stackOf, thrown } from '../src/looks/print/stowage-yard.js';

test('the lanes of every bay cover each band once, bass first, and containers fit their bay', () => {
  for (let bay = -7; bay < 14; bay++) {
    let next = 0;
    for (const { band, wide, deep, kind } of lanesOf(bay)) {
      expect(band, `bay ${bay}`).toBe(next);
      expect(BAY % deep, kind).toBe(0);
      next += wide;
    }
    expect(next, `bay ${bay}`).toBe(BANDS);
  }
});

test('every bay has a container in it, and most of it is single boxes', () => {
  for (let bay = 0; bay < 6; bay++) {
    const lanes = lanesOf(bay);
    expect(lanes.some(({ kind }) => kind !== 'box')).toBe(true);
    expect(lanes.filter(({ kind }) => kind === 'box').length).toBeGreaterThan(BANDS / 2);
  }
});

test('a stack is never empty and grows with the sound', () => {
  expect(stackOf(0)).toBe(1);
  expect(stackOf(UNIT * 4.1)).toBe(4);
});

test('a shock reaches what is near first, throws it up, and lets it lie again', () => {
  expect(thrown(-1, 0)).toBe(0);
  expect(thrown(0.1, 0.1)).toBeGreaterThan(0);
  expect(thrown(0.1, 1)).toBe(0);
  expect(Math.max(...Array.from({ length: 100 }, (_, i) => thrown(i / 50, 0.5)))).toBeGreaterThan(0.2);
  expect(thrown(2.5, 2)).toBe(0);
  // Most of the time there has been no drop at all.
  expect(thrown(1000, 1)).toBe(0);
});

test('the crane lets go of its load at once and hoists it again', () => {
  expect(loadAt(0)).toBeCloseTo(HANGS, 9);
  expect(loadAt(0.06)).toBe(0);
  expect(loadAt(0.5)).toBe(0);
  expect(loadAt(1000)).toBeCloseTo(HANGS, 9);
});
