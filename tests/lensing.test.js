import { expect, test } from 'vitest';
import { CAPTURE, EXIT_LEAST, EXIT_STEPS, FURTHEST, NEAREST, PHI_STEPS, R_STEPS, TURN, createLensTables, shadowAngle, straight } from '../src/looks/lib/lensing.js';

const FROM = 24;
const tables = createLensTables();
tables.stand(FROM);

// What the image table holds for a point `r` from the hole, `phi` round it.
const seenAt = (r, phi) => {
  const k = Math.round((Math.log(r / NEAREST) / Math.log(FURTHEST / NEAREST)) * (R_STEPS - 1));
  const j = Math.round((phi / TURN) * PHI_STEPS) - 1;
  const on = NEAREST * (FURTHEST / NEAREST) ** (k / (R_STEPS - 1));
  return tables.image[j * R_STEPS + k] + straight(FROM, on, ((j + 1) / PHI_STEPS) * TURN);
};

test('the shadow is as wide as rays that are caught, and all of the sky at the horizon', () => {
  expect(shadowAngle(1000)).toBeCloseTo(CAPTURE / 1000, 5);
  expect(shadowAngle(1.5)).toBeCloseTo(Math.PI / 2, 5);
  expect(shadowAngle(1.0001)).toBeGreaterThan(3);
});

test('every entry of the tables is a number', () => {
  expect(tables.image.every(Number.isFinite)).toBe(true);
  expect(tables.exits.every(Number.isFinite)).toBe(true);
});

test('a point in front of the hole is seen where it is', () => {
  expect(seenAt(6, 0.4)).toBeCloseTo(straight(FROM, 6, 0.4), 1);
});

test('what is right behind the hole is seen as a ring round it, outside the shadow', () => {
  const ring = seenAt(12, Math.PI);
  expect(ring).toBeGreaterThan(shadowAngle(FROM));
  // The ring light makes round a mass, for a weak pull: near enough at this distance.
  const weak = Math.sqrt((2 * 12) / (FROM * (FROM + 12)));
  expect(ring / weak).toBeGreaterThan(0.9);
  expect(ring / weak).toBeLessThan(1.35);
});

test('the second image of a far point hugs the edge of the shadow', () => {
  const edge = shadowAngle(FROM);
  const second = seenAt(8, Math.PI * 1.6);
  expect(second).toBeGreaterThan(edge);
  expect(second).toBeLessThan(edge * 1.15);
});

test('a point is seen further out the further it is from the hole', () => {
  for (const phi of [1, 2.5, 4]) {
    let before = -Infinity;
    for (const r of [1.5, 3, 6, 12, 30]) {
      const here = seenAt(r, phi);
      expect(here).toBeGreaterThan(before);
      before = here;
    }
  }
});

test('a ray that passes far off hardly bends, and by twice the hole over its distance', () => {
  const edge = shadowAngle(FROM);
  const rest = Math.PI - edge;
  const alpha = 1.2;
  const i = Math.round((Math.log((alpha - edge) / EXIT_LEAST) / Math.log(rest / EXIT_LEAST)) * (EXIT_STEPS - 1));
  const at = edge + EXIT_LEAST * (rest / EXIT_LEAST) ** (i / (EXIT_STEPS - 1));
  const bent = tables.exits[i] - (Math.PI - at);
  expect(bent).toBeGreaterThan(0);
  expect(bent).toBeLessThan(2.6 / (FROM * Math.sin(at)));
  // Just outside the shadow it goes more than once round.
  expect(tables.exits[0]).toBeGreaterThan(Math.PI * 2);
});
