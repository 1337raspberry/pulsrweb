import { expect, test } from 'vitest';
import { CENTRE, FIRE, LANTERNS, LOG, PINES, RADIUS, TENT, groundAt, lanternAt, offWorld, onWorld, standAt, upAt } from '../src/looks/lib/camp-site.js';
import { shellPieces } from '../src/looks/lib/camp-models.js';

const size = (v) => Math.hypot(...v);

test('the flat ground wraps round the ball and comes back', () => {
  for (const at of [[0, 0, 0], [4, 1.5, 6], [-9, 3, -12], [7, 0, 9]]) offWorld(onWorld(...at)).forEach((n, i) => expect(n).toBeCloseTo(at[i], 9));
  expect(size(onWorld(5, 2, -7).map((n, i) => n - CENTRE[i]))).toBeCloseTo(RADIUS + 2, 9);
});
test('the directions at a place are square, and up is off the ground', () => {
  const { up, side, near } = standAt(5, -3, { turn: 0.7, lean: 0.2 });
  const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
  for (const v of [up, side, near]) expect(size(v)).toBeCloseTo(1, 9);
  for (const [a, b] of [[up, side], [side, near], [near, up]]) expect(dot(a, b)).toBeCloseTo(0, 9);
  expect(dot(up, upAt(5, -3))).toBeGreaterThan(0.9);
});
test('the ground is level under the camp and lies under the ridge', () => {
  for (const { x, z } of [FIRE, TENT, LOG]) expect(Math.abs(groundAt(x, z))).toBeLessThan(0.05);
  for (let x = -10; x <= 10; x += 2) for (let z = -34; z <= 0; z += 2) expect(groundAt(x, z)).toBeLessThan(0);
});
test('there is a lantern to each band, off the ground, bass at the left', () => {
  const all = Array.from({ length: LANTERNS }, (_, n) => lanternAt(n));
  for (const at of all) expect(at.y).toBeGreaterThan(1);
  for (let n = 1; n < all.length; n++) expect(all[n].x).toBeGreaterThan(all[n - 1].x);
});
test('no pine stands in the fire', () => {
  for (const pine of PINES) expect(Math.hypot(pine.x - FIRE.x, pine.z - FIRE.z)).toBeGreaterThan(3);
});
test('the cracked shell is whole numbers of triangles with no broken ones', () => {
  const { position, normal, piece } = shellPieces();
  expect(position.length % 9).toBe(0);
  expect(normal).toHaveLength(position.length);
  expect(piece.length * 3).toBe(position.length * 4);
  for (const list of [position, normal, piece]) expect(list.every(Number.isFinite)).toBe(true);
});
