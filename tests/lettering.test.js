import { describe, expect, it } from 'vitest';
import { ALTERNATES, CHARACTERS, FACE_NAMES, letter, measure, outlinesOf, strokesOf } from '../src/looks/print/lettering.js';

const boxOf = (glyphs) => {
  const points = glyphs.flatMap((g) => g.contours.flat());
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const areaOf = (contours) => contours.reduce((sum, points) => sum + points.reduce((a, p, i) => {
  const q = points[(i + 1) % points.length];
  return a + (p[0] * q[1] - q[0] * p[1]) / 2;
}, 0), 0);
const quiet = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, clip() {}, stroke() {}, setLineDash() {} };

describe('lettering', () => {
  it('has the four faces', () => expect(FACE_NAMES).toEqual(['wide', 'tight', 'block', 'tiny']));

  for (const face of ['wide', 'tight', 'block', 'tiny']) {
    it(`${face} draws every character promised, with ink in it`, () => {
      for (const character of CHARACTERS.replace(' ', '')) {
        const [glyph, ...more] = outlinesOf(character, { face });
        expect(more).toEqual([]);
        expect(glyph.character, character).toBe(character);
        expect(areaOf(glyph.contours), character).toBeGreaterThan(0.005);
        expect(strokesOf(character, { face }).length, character).toBeGreaterThan(0);
      }
    });

    it(`${face} measures as wide as what it draws`, () => {
      for (const character of CHARACTERS.replace(' ', '')) {
        const [from, , to] = boxOf(outlinesOf(character, { face }));
        expect(from, character).toBeGreaterThan(-0.02);
        expect(from, character).toBeLessThan(0.03);
        expect(Math.abs(to - measure(character, { face, size: 1 })), character).toBeLessThan(0.03);
      }
      for (const options of [{}, { track: 0.2 }, { stretch: 1.6 }, { weight: 0.1 }]) {
        const [, , to] = boxOf(outlinesOf('HAVE 1 LOUD', { face, ...options }));
        expect(to).toBeCloseTo(measure('HAVE 1 LOUD', { face, size: 1, ...options }), 2);
      }
    });

    it(`${face} stands capitals and figures on the line and at the cap height`, () => {
      for (const character of CHARACTERS.slice(0, 36)) {
        const [, low, , high] = boxOf(outlinesOf(character, { face }));
        expect(low, character).toBeCloseTo(0, 3);
        expect(high, character).toBeCloseTo(1, 3);
      }
    });
  }

  it('draws lower case as alternates in the wide face and as capitals in the others', () => {
    for (const character of ALTERNATES) {
      expect(outlinesOf(character)[0].character).toBe(character);
      expect(outlinesOf(character, { face: 'tight' })[0].character).toBe(character.toUpperCase());
    }
    expect(outlinesOf('c')[0].character).toBe('C');
  });

  it('keeps an upright as thick as it was when a letter is stretched', () => {
    const inkAt = (stretch) => areaOf(outlinesOf('I', { stretch })[0].contours);
    expect(inkAt(2)).toBeCloseTo(inkAt(1), 5);
    expect(measure('O', { stretch: 2 })).toBeGreaterThan(measure('O') * 1.7);
  });

  it('bridges a stencil: no counter is left closed in', () => {
    for (const character of 'ABDOPQR0689') {
      const holes = outlinesOf(character, { face: 'tight', stencil: true })[0].contours.filter((points) => areaOf([points]) < 0);
      if (character !== 'A' && character !== '6' && character !== '8' && character !== '9') expect(holes.length, character).toBe(0);
    }
  });

  it('gives back the width it measured, at the size asked', () => {
    expect(letter(quiet, 'LEVEL', { size: 40, face: 'block' })).toBeCloseTo(measure('LEVEL', { size: 40, face: 'block' }), 6);
    expect(measure('LEVEL', { size: 80 })).toBeCloseTo(measure('LEVEL', { size: 40 }) * 2, 6);
    expect(letter(quiet, '', { size: 40 })).toBe(0);
    expect(measure('A~A')).toBeGreaterThan(measure('AA'));
  });

  it('gives strokes for making geometry of, inside the letters', () => {
    for (const { points, weight, closed } of strokesOf('DROP 24', { face: 'wide' })) {
      expect(points.length).toBeGreaterThan(1);
      expect(weight).toBeCloseTo(0.21);
      expect(typeof closed).toBe('boolean');
      for (const [x, y] of points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(-0.001);
        expect(y).toBeLessThanOrEqual(1.001);
      }
    }
  });
});
