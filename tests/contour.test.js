import { describe, expect, it } from 'vitest';
import { createField, layWord, placeOf } from '../src/looks/print/survey.js';

describe('the survey of a word', () => {
  it('takes a single letter as well as a word', () => {
    const field = createField(layWord('Q', 0.4, 0.4), 1.6);
    while (!field.work(40));
    expect(field.data.every(Number.isFinite)).toBe(true);
  });
  const letters = layWord('LOUD', 0.4, 0.4);
  const field = createField(letters, 1.6);
  it('is worked out a few rows at a time', () => {
    expect(field.work(10)).toBe(false);
    let turns = 1;
    while (!field.work(10)) turns++;
    expect(turns).toBeGreaterThan(10);
    expect(field.data.every(Number.isFinite)).toBe(true);
  });
  it('lays the letters out in order, as high as they were asked to be', () => {
    expect(letters.map(({ character }) => character).join('')).toBe('LOUD');
    for (let i = 1; i < letters.length; i++) expect(letters[i].x).toBeGreaterThan(letters[i - 1].x);
    const ys = letters.flatMap(({ contours }) => contours.flat().map(([, y]) => y));
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.4, 2);
  });
  it('is below nothing inside a letter and grows by a height for every height outside', () => {
    const left = Math.min(...letters[2].contours[0].map(([x]) => x));
    expect(field.at(left + 0.02, 0, 0)).toBeLessThan(0);
    const o = letters[1];
    expect(field.at(o.x, 0.3, 2) - field.at(o.x, 0.25, 2)).toBeCloseTo(0.05, 2);
  });
  it('runs the bands from a letter’s foot up both its sides to its crown', () => {
    const { x } = letters[1];
    expect(field.at(x, -0.4, 3)).toBeLessThan(0.05);
    expect(field.at(x, 0.4, 3)).toBeGreaterThan(0.95);
    expect(field.at(x + 0.3, 0, 3)).toBeCloseTo(field.at(x - 0.3, 0, 3), 1);
  });
  it('finds the place that lies so far off a letter', () => {
    for (const band of [0.05, 0.3, 0.7, 0.95]) for (const side of [-1, 1]) {
      const at = placeOf(field, letters, 1, band, side, 0.1);
      expect(at).not.toBeNull();
      expect(field.at(at[0], at[1], 2)).toBeCloseTo(0.1, 2);
      expect(field.at(at[0], at[1], 3)).toBeCloseTo(band, 1);
    }
    expect(placeOf(field, letters, 1, 0.5, 1, 5)).toBeNull();
  });
});
