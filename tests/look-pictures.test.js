import { expect, test } from 'vitest';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SETTINGS } from '../src/settings.js';

// The pictures on the look picker's cards, each named after its preset.
const PICTURES = resolve(dirname(fileURLToPath(import.meta.url)), '../public/looks');
// The most one picture may weigh, and all of them together, in bytes. They are fetched only
// once the picker is open, and these keep that quick on a slow connection.
const MOST_ONE = 16_000;
const MOST_ALL = 750_000;

const presets = SETTINGS.find((s) => s.name === 'preset').choices;
const files = readdirSync(PICTURES).filter((file) => !file.startsWith('.'));

test('every listed preset has a picture, and nothing else has', () => {
  expect([...files].sort()).toEqual(presets.map((name) => `${name}.webp`).sort());
});

test('the pictures are light enough to fetch', () => {
  const weights = files.map((file) => [file, statSync(join(PICTURES, file)).size]);
  expect(weights.filter(([, size]) => size > MOST_ONE)).toEqual([]);
  expect(weights.reduce((all, [, size]) => all + size, 0)).toBeLessThan(MOST_ALL);
});
