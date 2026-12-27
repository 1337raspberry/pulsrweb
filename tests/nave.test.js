import { expect, test } from 'vitest';
import { BANDS, CROWN, FALLS, INNER, NAVE, OUTER, READ, RIM, RING, ROSE, archAt, bandOf, bandsOf, climbOf, standsTo, vaultAt, webAt } from '../src/looks/lib/nave-plan.js';
import { naveGlass, naveStone, roseBars } from '../src/looks/lib/nave-stone.js';

test('each band of the rose reads its own stretch of the row, the first from the bass end', () => {
  const row = new Float32Array(161);
  row[82] = 0.9;
  const loud = Array.from({ length: BANDS }, (_, i) => bandOf(row, row.length, i, READ));
  expect(loud.filter((x) => x > 0)).toHaveLength(1);
  expect(Math.max(...loud)).toBeCloseTo(0.9);
  const all = bandsOf(row, row.length, READ, new Float32Array(BANDS));
  // A loud band brings up the petals either side of it, and no others.
  expect([...all].filter((x) => x > 0)).toHaveLength(3);
  // The ends of the row, which are eased down to level, are left out.
  row.fill(0);
  row[2] = 1;
  expect(Math.max(...bandsOf(row, row.length, READ, new Float32Array(BANDS)))).toBe(0);
});

test('a petal is dark in silence, and climbs with its band to past its last pane', () => {
  expect(climbOf(0)).toBe(0);
  let last = 0;
  for (let level = 0.02; level < 1; level += 0.02) {
    expect(climbOf(level)).toBeGreaterThan(last);
    last = climbOf(level);
  }
  expect(climbOf(1.2)).toBeGreaterThan(1);
});

test('the rose fits in its wall, and its rings do not meet', () => {
  expect(INNER.head + INNER.round).toBeLessThan(RING.at - RING.bar);
  expect(OUTER.foot).toBeGreaterThan(RING.at + RING.bar - 1e-9);
  expect(OUTER.between.at + OUTER.between.radius).toBeLessThan(RIM.at - RIM.bar);
  // Under the pointed vault, frame and all.
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const [x, y] = [Math.sin(a) * 12.7, ROSE.y + Math.cos(a) * 12.7];
    expect(Math.abs(x)).toBeLessThan(NAVE.half);
    expect(y).toBeLessThan(NAVE.spring + archAt(Math.min(Math.abs(x), NAVE.half), NAVE.half) + 0.5);
  }
  // The middle of the window is thrown on the floor in front of the camera.
  expect(NAVE.west + ROSE.y / FALLS.y).toBeLessThan(0);
});

test('the vault meets its springing at the piers and its crown down the middle', () => {
  expect(vaultAt(0, NAVE.first - 3)).toBeCloseTo(CROWN);
  expect(vaultAt(NAVE.half, NAVE.first)).toBeCloseTo(NAVE.spring);
  expect(standsTo(-1, -15)).toBeGreaterThan(CROWN);
  expect(standsTo(1, -15)).toBeLessThan(CROWN - 8);
  expect(webAt(0, -50)).toBe(true);
  expect(webAt(8, -15)).toBe(false);
});

test('the stone is sound: every number is one, every triangle is of points there are and faces out', () => {
  const { position, facing, course, index } = naveStone();
  const points = position.length / 3;
  expect(facing.length).toBe(points * 4);
  expect(course.length).toBe(points * 2);
  expect(position.every(Number.isFinite)).toBe(true);
  let least = Infinity;
  let most = 0;
  let inwards = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    least = Math.min(least, a, b, c);
    most = Math.max(most, a, b, c);
    const u = [0, 1, 2].map((k) => position[b + k] - position[a + k]);
    const v = [0, 1, 2].map((k) => position[c + k] - position[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...n);
    const out = [0, 1, 2].reduce((sum, k) => sum + n[k] * (facing[index[i] * 4 + k] + facing[index[i + 1] * 4 + k] + facing[index[i + 2] * 4 + k]), 0);
    if (size > 1e-6 && out < -size * 4) inwards++;
  }
  expect(least).toBeGreaterThanOrEqual(0);
  expect(most / 3).toBeLessThan(points);
  expect(inwards).toBe(0);
});

test('the bars and the lancets are all there', () => {
  expect(roseBars().filter((bar) => bar.shaft !== undefined)).toHaveLength(INNER.count + OUTER.count);
  const { position, pane, bay } = naveGlass();
  expect(position.length / 3).toBe(bay.length);
  expect(pane.length / 2).toBe(bay.length);
  expect(Math.max(...bay)).toBe(NAVE.piers * 2 - 1);
});
