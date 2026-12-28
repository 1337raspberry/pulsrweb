import { expect, test } from 'vitest';
import { WORDS, labelScale, wordsIn } from '../src/looks/print/hazard-words.js';

test('a word has two letters to each half', () => {
  for (const word of WORDS) expect(word).toMatch(/^[A-Z]{4}$/);
});

test('both halves are inside the picture and clear of the middle, in every shape of picture', () => {
  for (const aspect of [0.46, 0.5625, 0.75, 1, 1.25, 1.54, 1.78, 2.4, 3.5]) {
    const { at: [x, y], size: [w, h], along } = wordsIn(aspect);
    expect(w, `${aspect}`).toBeGreaterThan(0.15);
    expect(h, `${aspect}`).toBeGreaterThan(0.15);
    expect(Math.abs(x) + w / 2, `${aspect}`).toBeLessThan(aspect / 2);
    expect(Math.abs(y) + h / 2, `${aspect}`).toBeLessThan(0.5);
    // Beside the middle the stripes are counted upwards, above and below it sideways.
    const [near, way] = x ? [Math.abs(x) - w / 2, [0, 1]] : [Math.abs(y) - h / 2, [1, 0]];
    expect(near, `${aspect}`).toBeGreaterThan(0.2);
    expect(along).toEqual(way);
  }
});

test('labels are whole size in a wide picture and shrink in a tall one', () => {
  expect(labelScale(1.78)).toBe(1);
  expect(labelScale(0.5625)).toBeLessThan(0.7);
});
