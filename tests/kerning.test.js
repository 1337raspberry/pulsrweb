import { expect, test } from 'vitest';
import { ALPHABET, LETTERS, LONGEST, STROKES, WORDS, heapedTo, setLine } from '../src/looks/print/kerning-type.js';

const line = () => Array.from({ length: LONGEST }, () => ({}));

test('every word is five letters to nine, all of them drawn', () => {
  for (const word of WORDS) {
    expect(word.length, word).toBeGreaterThanOrEqual(5);
    expect(word.length, word).toBeLessThanOrEqual(9);
    for (const letter of word) expect(Object.keys(LETTERS), word).toContain(letter);
  }
  expect(LONGEST).toBe(9);
  expect(STROKES).toBeGreaterThanOrEqual(9);
});

test('there is every letter from A to Z, none of more strokes than the shader goes through', () => {
  expect([...ALPHABET].sort().join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  expect(STROKES).toBeLessThanOrEqual(10);
});

test('a line is exactly full whatever is heard, even where there is hardly room', () => {
  for (const word of WORDS) {
    for (const wide of [0.5, 1.5, 2.4]) {
      for (const level of [() => 0, () => 1, (i) => (i === 2 ? 1 : 0), (i) => i / 9]) {
        const out = line();
        setLine(word, Array.from(word, (_, i) => level(i)), wide, 0.4, out);
        const last = out[word.length - 1];
        expect(last.x + last.w, `${word} ${wide}`).toBeCloseTo(wide, 6);
        for (let i = 0; i < word.length; i++) expect(out[i].w - out[i].hx * 2, `${word} ${i}`).toBeGreaterThan(-1e-9);
      }
    }
  }
});

test('the loudest letter is the widest and the heaviest, and is named; silence names none', () => {
  const out = line();
  const levels = [0.1, 0.2, 0.1, 0.9, 0.3, 0.1, 0.2, 0.1];
  expect(setLine('PRESSURE', levels, 1.5, 0.3, out)).toBe(3);
  for (let i = 0; i < 8; i++) if (i !== 3) expect(out[3].w).toBeGreaterThan(out[i].w);
  for (let i = 0; i < 8; i++) if (i !== 3) expect(out[3].hx).toBeGreaterThan(out[i].hx);
  expect(setLine('PRESSURE', new Array(8).fill(0), 1.5, 0.3, out)).toBe(-1);
});

test('the past fills its room, each row lower than the last', () => {
  expect(heapedTo(0, 0.7)).toBe(0);
  const tops = [1, 2, 3, 4].map((n) => heapedTo(n, 0.7));
  expect(tops[1] - tops[0]).toBeLessThan(tops[0]);
  expect(tops[3]).toBeLessThan(1);
});
