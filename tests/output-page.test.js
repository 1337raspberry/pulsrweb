import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { frozenDraw } from '../src/output/views.js';

// While frozen the output page must send the same frame, pixel for pixel, every frame: its
// look is drawn once into a held copy, which is all that is shown from then on. Drawing the
// look again would move feedback filters and the camera on. The single window draws nothing
// while frozen, unless a resize has wiped the canvas.
test('while frozen the output page shows its held copy and never draws the look again', () => {
  expect(frozenDraw({ output: true, held: false, resized: false })).toBe('capture');
  expect(frozenDraw({ output: true, held: true, resized: true })).toBe('capture');
  for (let frame = 0; frame < 600; frame++) expect(frozenDraw({ output: true, held: true, resized: false })).toBe('show');
  expect(frozenDraw({ output: false, held: false, resized: false })).toBe('nothing');
  expect(frozenDraw({ output: false, held: false, resized: true })).toBe('redraw');
});

// Chromium stops compositing a canvas that is fully transparent, so a page that blacked its
// picture out with opacity would stop painting, and nothing would go out. On the output page
// blackout is a filter instead; the single window keeps its own rule.
test('the output page blacks out with a filter, so it keeps painting', () => {
  const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  expect(main).toMatch(/if \(OUTPUT\) document\.documentElement\.dataset\.page = 'output';/);
  expect(styles).toMatch(/\[data-page="output"\] body\.blackout canvas \{ opacity: 1; filter: brightness\(0\); \}/);
  expect(styles).toMatch(/\nbody\.blackout canvas \{ opacity: 0; \}/);
});
