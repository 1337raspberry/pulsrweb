import { expect, test } from 'vitest';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SETTINGS } from '../src/settings.js';
import { pictureOf } from '../src/ui/looks.js';

const PUBLIC = resolve(dirname(fileURLToPath(import.meta.url)), '../public');
// The pictures on the look picker's cards, each named after its preset.
const PICTURES = join(PUBLIC, 'looks');
// And those of what the parts of a look can be, in a folder for each part.
const PARTS = join(PUBLIC, 'parts');
// The most one picture may weigh, and all of them together, in bytes. They are fetched only
// once the picker is open, and these keep that quick on a slow connection.
const MOST_ONE = 16_000;
const MOST_ALL = 750_000;
const MOST_PART = 18_000;
const MOST_PARTS = 750_000;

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

const filmed = readdirSync(PARTS).filter((folder) => !folder.startsWith('.'))
  .flatMap((folder) => readdirSync(join(PARTS, folder)).filter((file) => !file.startsWith('.')).map((file) => `parts/${folder}/${file}`));

test('everything a part of a look can be has a picture, and nothing else has', () => {
  const wanted = SETTINGS.filter((s) => s.group === 'look').flatMap(({ name, choices }) => choices.map((choice) => [`${name} ${choice}`, pictureOf(name, choice)]));
  const there = new Set([...filmed, ...files.map((file) => `looks/${file}`)]);
  expect(wanted.filter(([, picture]) => !there.has(picture))).toEqual([]);
  const used = new Set(wanted.map(([, picture]) => picture));
  expect(filmed.filter((picture) => !used.has(picture))).toEqual([]);
});

test('the pictures of the parts are light enough to fetch', () => {
  const weights = filmed.map((file) => [file, statSync(join(PUBLIC, file)).size]);
  expect(weights.filter(([, size]) => size > MOST_PART)).toEqual([]);
  expect(weights.reduce((all, [, size]) => all + size, 0)).toBeLessThan(MOST_PARTS);
});
