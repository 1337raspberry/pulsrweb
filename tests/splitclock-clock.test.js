import { describe, expect, test } from 'vitest';
import { CLOCK_COLOUR, CLOCK_HEIGHT, clockShapes, clockText, drawClock, litSegments } from '../src/splitclock/clock.js';

const at = (hours, minutes, seconds) => new Date(2026, 11, 21, hours, minutes, seconds);

describe('clockText', () => {
  test('shows hours on the 12-hour clock with a leading zero and no am or pm', () => {
    expect(clockText(at(15, 15, 52))).toBe('03:15:52');
    expect(clockText(at(3, 15, 52))).toBe('03:15:52');
    expect(clockText(at(1, 2, 3))).toBe('01:02:03');
    expect(clockText(at(23, 59, 59))).toBe('11:59:59');
    expect(clockText(at(10, 0, 9))).toBe('10:00:09');
  });

  test('shows midnight and noon as 12', () => {
    expect(clockText(at(0, 0, 0))).toBe('12:00:00');
    expect(clockText(at(12, 30, 0))).toBe('12:30:00');
  });
});

describe('litSegments', () => {
  const expected = {
    0: 'abcdef',
    1: 'bc',
    2: 'abdeg',
    3: 'abcdg',
    4: 'bcfg',
    5: 'acdfg',
    6: 'acdefg',
    7: 'abc',
    8: 'abcdefg',
    9: 'abcdfg',
  };
  for (const [digit, segments] of Object.entries(expected)) {
    test(`${digit} lights ${segments}`, () => {
      const lit = litSegments(digit).filter((name) => name !== 'flag');
      expect(lit.sort().join('')).toBe(segments);
    });
  }

  test('only a 1 has the flag', () => {
    expect(litSegments('1')).toContain('flag');
    for (const digit of '023456789') expect(litSegments(digit)).not.toContain('flag');
  });

  test('every lit segment is drawn, and colons draw two dots', () => {
    for (const digit of '0123456789') {
      const { polygons } = clockShapes(`${digit}${digit}:${digit}${digit}:${digit}${digit}`);
      expect(polygons).toHaveLength(6 * litSegments(digit).length + 4);
    }
  });
});

// Every time with each digit in each place a digit can take, plus the widest and narrowest.
const texts = ['88:88:88', '11:11:11', '12:00:00', '03:15:52', '04:39:26', '10:27:49'];
for (const digit of '0123456789') texts.push(`${digit}${digit}:${digit}${digit}:${digit}${digit}`);

describe('clockShapes', () => {
  test('the box is the same size whatever the digits', () => {
    const { width, height } = clockShapes('88:88:88');
    for (const text of texts) {
      const shapes = clockShapes(text);
      expect(shapes.width).toBeCloseTo(width, 12);
      expect(shapes.height).toBeCloseTo(height, 12);
    }
  });

  test('the box hugs the digits, a little over one digit high', () => {
    const { width, height } = clockShapes('88:88:88');
    expect(height).toBeGreaterThan(1.2);
    expect(height).toBeLessThan(1.4);
    expect(width / height).toBeGreaterThan(4);
    expect(width / height).toBeLessThan(5);
  });

  test('every polygon lies inside the box, clear of its edges', () => {
    for (const text of texts) {
      const { width, height, polygons } = clockShapes(text);
      for (const polygon of polygons) {
        expect(polygon.length).toBeGreaterThanOrEqual(3);
        for (const [x, y] of polygon) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          expect(x).toBeGreaterThan(0.05);
          expect(x).toBeLessThan(width - 0.05);
          expect(y).toBeGreaterThan(0.05);
          expect(y).toBeLessThan(height - 0.05);
        }
      }
    }
  });

  test('the digits fill exactly one digit height', () => {
    const { polygons } = clockShapes('88:88:88');
    const ys = polygons.flat().map(([, y]) => y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1, 9);
  });

  test('no two shapes overlap, so the seams between segments stay open', () => {
    for (const text of texts) {
      const { polygons } = clockShapes(text);
      for (let i = 0; i < polygons.length; i++) {
        for (let j = i + 1; j < polygons.length; j++) {
          expect(overlap(polygons[i], polygons[j])).toBeLessThan(1e-9);
        }
      }
    }
  });

  test('every polygon is convex and wound the same way', () => {
    const turns = new Set();
    for (const polygon of clockShapes('88:88:88').polygons.concat(clockShapes('12:57:11').polygons)) {
      for (let i = 0; i < polygon.length; i++) {
        const [a, b, c] = [0, 1, 2].map((k) => polygon[(i + k) % polygon.length]);
        turns.add(Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])));
      }
    }
    expect(turns.size).toBe(1);
  });
});

describe('drawClock', () => {
  test('fills the box in black, then the digits in the clock colour, at the given scale', () => {
    const calls = [];
    let fill = null;
    const context = {
      save: () => calls.push('save'),
      restore: () => calls.push('restore'),
      set fillStyle(value) {
        fill = value;
      },
      get fillStyle() {
        return fill;
      },
      fillRect: (x, y, w, h) => calls.push(['fillRect', fill, x, y, w, h]),
      beginPath: () => {},
      moveTo: () => calls.push('moveTo'),
      lineTo: () => {},
      closePath: () => {},
      fill: () => calls.push(['fill', fill]),
    };
    const { width, height, polygons } = clockShapes('03:15:52');
    const size = drawClock(context, '03:15:52', 50);
    expect(size.width).toBeCloseTo(width * 50, 9);
    expect(size.height).toBeCloseTo(height * 50, 9);
    expect(calls.find((call) => call[0] === 'fillRect')).toEqual(['fillRect', '#000000', 0, 0, size.width, size.height]);
    expect(calls.filter((call) => call === 'moveTo')).toHaveLength(polygons.length);
    expect(calls.find((call) => call[0] === 'fill')).toEqual(['fill', CLOCK_COLOUR]);
    expect(calls[0]).toBe('save');
    expect(calls.at(-1)).toBe('restore');
  });

  test('the colour and size are the ones measured', () => {
    expect(CLOCK_COLOUR).toBe('#b9b045');
    expect(CLOCK_HEIGHT).toBeGreaterThan(0.11);
    expect(CLOCK_HEIGHT).toBeLessThan(0.125);
  });
});

// How far two convex polygons overlap: the least depth along any of their edges' normals, or
// zero or less where one of those normals separates them (touching counts as zero).
function overlap(p, q) {
  let least = Infinity;
  for (const polygon of [p, q]) {
    for (let i = 0; i < polygon.length; i++) {
      const [ax, ay] = polygon[i];
      const [bx, by] = polygon[(i + 1) % polygon.length];
      const length = Math.hypot(bx - ax, by - ay);
      const [nx, ny] = [(ay - by) / length, (bx - ax) / length];
      const span = (shape) => shape.map(([x, y]) => x * nx + y * ny);
      const a = span(p);
      const b = span(q);
      least = Math.min(least, Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)));
    }
  }
  return least;
}
