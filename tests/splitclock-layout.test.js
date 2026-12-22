import { expect, test } from 'vitest';
import { clockBox, createKick, pixelRect } from '../src/splitclock/layout.js';
import { CLOCK_HEIGHT, clockShapes } from '../src/splitclock/clock.js';
import { createDirector, gapsFor } from '../src/splitclock/director.js';

test('a pane falls on whole pixels, and neighbours keep the gap between them whole', () => {
  const width = 1917;
  const height = 1079;
  const director = createDirector({ random: () => 0.37, aspect: width / height });
  director.start();
  for (let n = 0; n < 12; n++) director.tick({ ready: 4 });
  const boxes = director.panes().map(({ rect }) => pixelRect(rect, width, height));
  expect(boxes.length).toBeGreaterThan(1);
  for (const box of boxes) {
    for (const n of Object.values(box)) expect(Number.isInteger(n)).toBe(true);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  // No two panes overlap, and the rows keep at least the gap's pixels apart less one for rounding.
  const gap = gapsFor(width / height).down * height;
  for (const a of boxes) {
    for (const b of boxes) {
      if (a === b) continue;
      const apartAcross = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
      const apartDown = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
      expect(Math.max(apartAcross, apartDown)).toBeGreaterThanOrEqual(Math.floor(gap) - 1);
    }
  }
  // A rect too small for a pixel still has one.
  expect(pixelRect({ x: 0.5, y: 0.5, width: 0, height: 0 }, 100, 100)).toEqual({ x: 50, y: 50, width: 1, height: 1 });
});

test('the clock sits on whole pixels in the middle, its digits CLOCK_HEIGHT of the shorter side', () => {
  const text = '04:39:26';
  const wide = clockBox(1920, 1080, text);
  expect(wide.digit).toBeCloseTo(CLOCK_HEIGHT * 1080);
  const size = clockShapes(text);
  expect(wide.width).toBe(Math.ceil(size.width * wide.digit));
  expect(wide.height).toBe(Math.ceil(size.height * wide.digit));
  for (const n of [wide.x, wide.y, wide.width, wide.height]) expect(Number.isInteger(n)).toBe(true);
  // Centred within half a pixel.
  expect(Math.abs(wide.x + wide.width / 2 - 960)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(wide.y + wide.height / 2 - 540)).toBeLessThanOrEqual(0.5);
  // On a canvas taller than wide the clock still fits across.
  const tall = clockBox(1080, 1920, text);
  expect(tall.digit).toBeCloseTo(CLOCK_HEIGHT * 1080);
  expect(tall.x).toBeGreaterThan(0);
  expect(tall.x + tall.width).toBeLessThan(1080);
  // Every time of day has the same box.
  expect(clockBox(1920, 1080, '11:11:11')).toEqual(wide);
});

test('a strong beat or a drop between two ticks is told once', () => {
  const kick = createKick();
  expect(kick.take()).toBe(false);
  kick.hear({ beat: 0.7, drop: 0 });
  expect(kick.take()).toBe(false);
  kick.hear({ beat: 0.95, drop: 0 });
  kick.hear({ beat: 0.4, drop: 0 });
  expect(kick.take()).toBe(true);
  expect(kick.take()).toBe(false);
  kick.hear({ beat: 0, drop: 1 });
  expect(kick.take()).toBe(true);
});
